import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Field, Input, demande, toast } from '../../../../ds/components';
import { useAppointments, type Appointment } from '../../../../shared/agenda';
import { useProducts } from '../../../../shared/catalog';
import { lienWaMe } from '../../../../shared/conversations';
import { ligneNetteXof, poseUnProduit, retireUnProduit, type LigneGamme } from '../../../../shared/gamme';
import { maisonNom } from '../../../../shared/identite';
import { VERS } from '../../../../shared/prochaine-action-pur';
import {
  laListeEstPartie, leRepasEstRecu, leRepasEstRembourse, leRepasEstServi, leTraiteurAFaitDefaut, leTraiteurAccepte, leTraiteurRefuse,
  maintenantIci, useReglagesDesRepas,
} from '../../../../shared/repas';
import {
  ETAPES_DITES, heureDite, lignesDeRepas, lisLeRepas, messageAuTraiteur, voieDesPlats,
  type CommandeAuTraiteur, type EtapeDuRepas, type Maintenant,
} from '../../../../shared/repas-pur';
import { usePeutEncaisser } from '../vente/caisse/usePeutEncaisser';
import './repas.css';

/* ══ LE REPAS DU RENDEZ-VOUS — 21 décembre 2026 ════════════════════════════
   Deux morceaux : LE CHOIX, dans la fenêtre du rendez-vous (il s'enregistre
   avec lui), et LA SUITE, un geste à la fois jusqu'au service, lue sur le
   rendez-vous ENREGISTRÉ. La règle vit dans shared/repas-pur.ts. */

/** L'heure qu'il est, relue chaque demi-minute : à 11 h, les plats ferment. */
export function useMaintenant(): Maintenant {
  const [m, setM] = useState(maintenantIci);
  useEffect(() => {
    const t = window.setInterval(() => setM((avant) => {
      const neuf = maintenantIci();
      return neuf.jour === avant.jour && neuf.heure === avant.heure ? avant : neuf;
    }), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return m;
}

export const jourDit = (iso: string): string =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, ' 1er ');

/** Écrire au traiteur : son WhatsApp quand le numéro est posé, la copie sinon. */
export function EcrireAuTraiteur({ tel, texte, label }: { tel: string; texte: string; label: string }) {
  const lien = lienWaMe(tel, texte);
  if (lien) return <a className="mnd-btn mnd-btn--ghost mnd-btn--sm" href={lien} target="_blank" rel="noreferrer">{label}</a>;
  return (
    <Button size="sm" variant="ghost" onClick={() => {
      navigator.clipboard?.writeText(texte).then(
        () => toast('Message copié. Le numéro du traiteur se pose dans Repas et boissons.'),
        () => toast('Copie impossible sur ce poste : posez le numéro du traiteur dans Repas et boissons.'),
      );
    }}>Copier le message</Button>
  );
}

/* ── LE CHOIX ────────────────────────────────────────────────────────── */

export function ChoixDuRepas({ branchId, date, gamme, setGamme, heure, setHeure, heureDeFin, note, setNote, argent }: {
  branchId: string; date: string;
  gamme: LigneGamme[]; setGamme: (f: (g: LigneGamme[]) => LigneGamme[]) => void;
  heure: string; setHeure: (h: string) => void; heureDeFin: string;
  note: string; setNote: (n: string) => void;
  argent: (xof: number) => string;
}) {
  const reglages = useReglagesDesRepas(branchId);
  const [produits] = useProducts();
  const maintenant = useMaintenant();
  const nomDe = (id: string) => produits.find((p) => p.id === id);
  const { toutes, plats } = lignesDeRepas(gamme, reglages.menu);
  const voie = voieDesPlats({ jour: date, heure: heure || heureDeFin, maintenant, reglages });
  const offre = reglages.menu.filter((a) => a.actif && !toutes.some((l) => l.id === a.id)).flatMap((a) => {
    const p = nomDe(a.id);
    return p ? [{ ...a, p }] : [];
  });
  const surPlace = offre.filter((a) => a.source === 'place');
  const duTraiteur = offre.filter((a) => a.source === 'traiteur');
  const bouton = (a: (typeof offre)[number], ferme: boolean) => (
    <button key={a.id} type="button" className="trc-rep__article" disabled={ferme} onClick={() => setGamme((g) => poseUnProduit(g, a.p, 1))}>
      {a.p.name} <small>· {argent(a.p.priceXof)}{a.source === 'place' ? ` · ${a.p.stock > 0 ? `reste ${a.p.stock}` : 'épuisé'}` : ''}</small>
    </button>
  );
  return (
    /* Un `div`, pas un `Field` : c'est une étiquette, et toucher son titre
       ajouterait le premier article. */
      <div className="trc-rep" data-repas="choix" role="group" aria-label="Repas et boissons">
        <p className="trc-rep__dit">À manger ou à boire, juste après son rituel.</p>
        {toutes.length > 0 && (
          <div>
            {toutes.map((l) => (
              <div key={l.id} className="trc-rep__ligne">
                <span>{nomDe(l.id)?.name ?? 'Article retiré du catalogue'}</span>
                {l.regleeAt ? <span className="trc-rep__qte">{l.qty} · réglé</span> : (
                  <span className="trc-rep__qte">
                    <button type="button" aria-label="Un de moins" onClick={() => setGamme((g) => poseUnProduit(g, { id: l.id, priceXof: l.prixXof }, -1))}>−</button>
                    {l.qty}
                    <button type="button" aria-label="Un de plus" onClick={() => setGamme((g) => poseUnProduit(g, { id: l.id, priceXof: l.prixXof }, 1))}>+</button>
                  </span>
                )}
                <b>{argent(ligneNetteXof(l))}</b>
              </div>
            ))}
            {toutes.some((l) => l.regleeAt) && <p className="trc-rep__dit">Un article réglé ne change plus ici. Un de plus du même se vend à la Caisse.</p>}
          </div>
        )}
        {reglages.menu.length === 0 && <p className="trc-rep__dit">Le menu est vide. Il se compose dans Rendez-vous, onglet Repas et boissons.</p>}
        {surPlace.length > 0 && (
          <div className="trc-rep__groupe">
            <span className="trc-rep__t">Sur place, à toute heure</span>
            <div className="trc-rep__choix">{surPlace.map((a) => bouton(a, a.p.stock <= 0))}</div>
          </div>
        )}
        {duTraiteur.length > 0 && (
          <div className="trc-rep__groupe">
            <span className="trc-rep__t">Du traiteur</span>
            <div className="trc-rep__choix">{duTraiteur.map((a) => bouton(a, voie.voie === 'ferme'))}</div>
          </div>
        )}
        {(duTraiteur.length > 0 || plats.length > 0) && (
          <p className="trc-rep__dit" role="status">
            {voie.voie === 'ferme' ? voie.dit
              : voie.voie === 'minute' ? 'Dernière minute : le traiteur confirme d’abord, elle paie ensuite.'
                : `Précommande : jusqu’à la veille ${heureDite(reglages.limiteVeille)}. Elle paie, puis la liste part au traiteur.`}
          </p>
        )}
        {toutes.length > 0 && (
          <div className="trc-rep__champs">
            <Field label="À servir à"><Input type="time" value={heure || heureDeFin} onChange={(e) => setHeure(e.target.value)} /></Field>
            <Field label="Pour la cuisine"><Input value={note} maxLength={160} placeholder="Allergie, sans piment…" onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
        )}
      </div>
  );
}

/* ── LA SUITE ────────────────────────────────────────────────────────── */

const URGENTES: readonly EtapeDuRepas[] = ['a-demander', 'change', 'refuse', 'trop-tard', 'a-rembourser', 'a-envoyer'];

export function SuiteDuRepas({ apptId, heureDeFin, tete, aEnregistrer, onRetireLesPlats, avantDePartir }: {
  apptId: string; heureDeFin: string;
  /** Ce qui précède l'état : l'heure et le nom, sur l'écran du jour. */
  tete?: React.ReactNode;
  /** La fenêtre porte un choix pas encore enregistré : la suite attend. */
  aEnregistrer?: boolean;
  onRetireLesPlats: (a: Appointment) => void;
  /** Avant de quitter l'écran (fermer la fenêtre). */
  avantDePartir?: () => void;
}) {
  const [appts] = useAppointments();
  const a = appts.find((x) => x.id === apptId);
  const reglages = useReglagesDesRepas(a?.branchId ?? '');
  const [produits] = useProducts();
  const maintenant = useMaintenant();
  const peutEncaisser = usePeutEncaisser();
  const navigate = useNavigate();
  const lieu = useLocation();
  if (!a) return null;
  const heure = a.repas?.heure ?? heureDeFin;
  const lu = lisLeRepas({ jour: a.date, statut: a.status, heure, gamme: a.gamme, suivi: a.repas, maintenant, reglages });
  if (lu.etape === 'rien') return null;
  const { plats, place, toutes } = lignesDeRepas(a.gamme, reglages.menu);
  const nom = (id: string) => produits.find((p) => p.id === id)?.name ?? 'Article';
  const commande: CommandeAuTraiteur = { heure, plats: plats.map((l) => ({ nom: nom(l.id), qty: l.qty })), note: a.repas?.note };
  const message = (d: 'confirmer' | 'preparer' | 'corriger') => messageAuTraiteur({ maison: maisonNom(), jourDit: jourDit(a.date), commandes: [commande], demande: d });
  const va = (chemin: string) => { avantDePartir?.(); navigate(chemin, { state: { retour: `${lieu.pathname}${lieu.search}` } }); };
  const encaisser = peutEncaisser && <Button size="sm" onClick={() => va(VERS.encaisserLeRepas(a.id))}>Encaisser le repas</Button>;
  const servi = (label = 'Servi') => <Button size="sm" onClick={() => { leRepasEstServi(a.id); toast('Servi.'); }}>{label}</Button>;
  const piece = toutes.find((l) => l.pieceId)?.pieceId ?? a.invoiceId;
  const e = lu.etape;
  return (
    <div className={`trc-rep__suite${URGENTES.includes(e) ? ' est-urgent' : ''}`} data-repas="suite" data-etape={e}>
      <div className="trc-rep__tete">
        {tete ?? <span className="trc-rep__t">Son repas, {heureDite(heure)}</span>}
        <b>{ETAPES_DITES[e]}</b>
      </div>
      <p className="trc-rep__dit">
        {toutes.map((l) => `${l.qty} × ${nom(l.id)}`).join(', ')}{a.repas?.note ? ` · ${a.repas.note}` : ''}
      </p>
      {lu.dit && <p className="trc-rep__dit">{lu.dit}</p>}
      {e === 'a-rembourser' && <p className="trc-rep__dit">Rendez-lui son argent depuis la pièce, puis notez-le ici.</p>}
      {aEnregistrer ? <p className="trc-rep__dit">Enregistrez le rendez-vous : la suite se fera sur la commande changée.</p> : (
        <div className="trc-rep__gestes">
          {e === 'a-demander' && <>
            <EcrireAuTraiteur tel={reglages.traiteurTel} texte={message('confirmer')} label="Demander au traiteur" />
            <Button size="sm" onClick={() => { leTraiteurAccepte(a.id, heure); toast('Confirmé : elle peut payer.'); }}>Il confirme</Button>
            <Button size="sm" variant="ghost" onClick={() => { leTraiteurRefuse(a.id, heure); toast('Refus noté.'); }}>Il refuse</Button>
          </>}
          {(e === 'refuse' || e === 'trop-tard') && <Button size="sm" variant="ghost" onClick={() => onRetireLesPlats(a)}>Retirer les plats</Button>}
          {e === 'a-encaisser' && <>
            {encaisser}
            {plats.length === 0 && servi('Servi, elle règle avec son rituel')}
            {plats.length > 0 && a.repas?.recuLe && servi()}
          </>}
          {(e === 'a-envoyer' || e === 'change') && <>
            <EcrireAuTraiteur tel={reglages.traiteurTel} texte={message(e === 'change' ? 'corriger' : 'preparer')} label="Écrire au traiteur" />
            <Button size="sm" onClick={() => { laListeEstPartie(a.id, heure); toast('Commande envoyée.'); }}>C’est envoyé</Button>
          </>}
          {e === 'attendu' && <>
            <Button size="sm" onClick={() => { leRepasEstRecu(a.id); toast('Reçu : il reste à servir.'); }}>Reçu du traiteur</Button>
            <Button size="sm" variant="ghost" onClick={async () => {
              if (await demande({ quoi: 'Livraison du traiteur', titre: 'Noter ce plat non livré ?', dit: 'Le plat payé passe « à rembourser », et la Maison ne le doit pas au traiteur.', accepter: 'Noter non livré', refuser: 'Revenir' })) leTraiteurAFaitDefaut(a.id);
            }}>Pas livré</Button>
          </>}
          {e === 'a-servir' && servi()}
          {e === 'a-rembourser' && <>
            {piece && peutEncaisser && <Button size="sm" variant="ghost" onClick={() => va(`/factures?id=${encodeURIComponent(piece)}`)}>Voir la pièce</Button>}
            <Button size="sm" onClick={() => { leRepasEstRembourse(a.id); toast('Remboursement noté.'); }}>Elle est remboursée</Button>
          </>}
          {lu.resteAPayer && ['attendu', 'a-servir', 'a-envoyer', 'servi'].includes(e) && a.status !== 'annulé' && encaisser}
          {place.length > 0 && plats.length > 0 && e === 'attendu' && <span className="trc-rep__dit">Les boissons se servent avec le plat.</span>}
        </div>
      )}
    </div>
  );
}
