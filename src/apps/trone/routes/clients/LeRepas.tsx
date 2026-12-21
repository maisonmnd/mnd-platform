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
  ETAPES_DITES, PLACE, heureDite, laPartQuiRetient, leTraiteur, lignesDeRepas, lisLeRepas, messageAuTraiteur, nomDuTraiteur, voieDesPlats,
  type EtapeDuRepas, type LectureDUnePart, type Maintenant, type Traiteur,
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
        () => toast('Message copié. Le WhatsApp de ce traiteur se pose dans Repas et boissons.'),
        () => toast('Copie impossible sur ce poste : posez le WhatsApp de ce traiteur dans Repas et boissons.'),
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
  const { toutes } = lignesDeRepas(gamme, reglages.menu);
  const offre = reglages.menu.filter((a) => a.actif && !toutes.some((l) => l.id === a.id)).flatMap((a) => {
    const p = nomDe(a.id);
    return p ? [{ ...a, p }] : [];
  });
  const surPlace = offre.filter((a) => a.source === 'place');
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
        {reglages.traiteurs.map((t) => (
          <LeMenuDuTraiteur
            key={t.id} t={t}
            voie={voieDesPlats({ jour: date, heure: heure || heureDeFin, maintenant, heures: t })}
            /* Mis de côté, il ne se propose plus ; sa commande en cours garde sa phrase. */
            offre={t.actif ? offre.filter((a) => a.source === 'traiteur' && a.traiteurId === t.id) : []}
            commande={toutes.some((l) => reglages.menu.some((a) => a.id === l.id && a.traiteurId === t.id))}
            bouton={bouton}
          />
        ))}
        {toutes.length > 0 && (
          <div className="trc-rep__champs">
            <Field label="À servir à"><Input type="time" value={heure || heureDeFin} onChange={(e) => setHeure(e.target.value)} /></Field>
            <Field label="Pour la cuisine"><Input value={note} maxLength={160} placeholder="Allergie, sans piment…" onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
        )}
      </div>
  );
}

/** Les plats d'un traiteur, et ce que l'heure permet encore chez lui. */
function LeMenuDuTraiteur<A extends { id: string }>({ t, voie, offre, commande, bouton }: {
  t: Traiteur; voie: ReturnType<typeof voieDesPlats>; offre: A[]; commande: boolean; bouton: (a: A, ferme: boolean) => React.ReactNode;
}) {
  if (offre.length === 0 && !commande) return null;
  return (
    <div className="trc-rep__groupe" data-traiteur={t.id}>
      <span className="trc-rep__t">{t.nom || 'Le traiteur'}</span>
      {offre.length > 0 && <div className="trc-rep__choix">{offre.map((a) => bouton(a, voie.voie === 'ferme'))}</div>}
      <p className="trc-rep__dit" role="status">
        {voie.voie === 'ferme' ? voie.dit
          : voie.voie === 'minute' ? 'Dernière minute : ce traiteur confirme d’abord, elle paie ensuite.'
            : `Précommande : jusqu’à la veille ${heureDite(t.limiteVeille)}. Elle paie, puis la liste lui part.`}
      </p>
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
  /** Retirer les plats d'un traiteur qui ne viendra pas (`ids` : ses articles). */
  onRetireLesPlats: (a: Appointment, ids: ReadonlySet<string>) => void;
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
  const parts = lisLeRepas({ jour: a.date, statut: a.status, heure, gamme: a.gamme, suivi: a.repas, maintenant, reglages });
  if (parts.length === 0) return null;
  const nom = (id: string) => produits.find((p) => p.id === id)?.name ?? 'Article';
  const va = (chemin: string) => { avantDePartir?.(); navigate(chemin, { state: { retour: `${lieu.pathname}${lieu.search}` } }); };
  const retenue = laPartQuiRetient(parts);
  const aPayer = a.status !== 'annulé' && parts.some((p) => p.resteAPayer);
  const toutAServir = parts.length > 1 && parts.every((p) => p.etape === 'a-servir');
  const gestes = (p: LectureDUnePart) => {
    const { cle, etape: e, lignes } = p;
    const t = leTraiteur(reglages, cle);
    const ecrire = (demandeAuTraiteur: 'confirmer' | 'preparer' | 'corriger', label: string) => (
      <EcrireAuTraiteur tel={t?.tel ?? ''} label={label} texte={messageAuTraiteur({
        maison: maisonNom(), jourDit: jourDit(a.date), demande: demandeAuTraiteur,
        commandes: [{ heure, plats: lignes.map((l) => ({ nom: nom(l.id), qty: l.qty })), note: a.repas?.note }],
      })} />
    );
    const servi = (label = 'Servi') => <Button size="sm" onClick={() => { leRepasEstServi(a.id, cle); toast('Servi.'); }}>{label}</Button>;
    const piece = lignes.find((l) => l.pieceId)?.pieceId ?? a.invoiceId;
    return (
      <div className="trc-rep__gestes">
        {e === 'a-demander' && <>
          {ecrire('confirmer', 'Demander au traiteur')}
          <Button size="sm" onClick={() => { leTraiteurAccepte(a.id, cle, heure); toast('Accord noté.'); }}>Il confirme</Button>
          <Button size="sm" variant="ghost" onClick={() => { leTraiteurRefuse(a.id, cle, heure); toast('Refus noté.'); }}>Il refuse</Button>
        </>}
        {(e === 'refuse' || e === 'trop-tard') && <Button size="sm" variant="ghost" onClick={() => onRetireLesPlats(a, new Set(lignes.map((l) => l.id)))}>Retirer ces plats</Button>}
        {e === 'a-encaisser' && cle === PLACE && servi('Servi, elle règle avec son rituel')}
        {e === 'a-encaisser' && cle !== PLACE && a.repas?.parts?.[cle]?.recuLe && servi()}
        {(e === 'a-envoyer' || e === 'change') && <>
          {ecrire(e === 'change' ? 'corriger' : 'preparer', 'Écrire au traiteur')}
          <Button size="sm" onClick={() => { laListeEstPartie(a.id, cle, heure); toast('Commande envoyée.'); }}>C’est envoyé</Button>
        </>}
        {e === 'attendu' && <>
          <Button size="sm" onClick={() => { leRepasEstRecu(a.id, cle); toast('Reçu : il reste à servir.'); }}>Reçu du traiteur</Button>
          <Button size="sm" variant="ghost" onClick={async () => {
            if (await demande({ quoi: 'Livraison du traiteur', titre: 'Noter ces plats non livrés ?', dit: `Les plats payés passent « à rembourser », et la Maison ne les doit pas (${nomDuTraiteur(reglages, cle)}).`, accepter: 'Noter non livré', refuser: 'Revenir' })) leTraiteurAFaitDefaut(a.id, cle);
          }}>Pas livré</Button>
        </>}
        {e === 'a-servir' && !toutAServir && servi()}
        {e === 'a-rembourser' && <>
          {piece && peutEncaisser && <Button size="sm" variant="ghost" onClick={() => va(`/factures?id=${encodeURIComponent(piece)}`)}>Voir la pièce</Button>}
          <Button size="sm" onClick={() => { leRepasEstRembourse(a.id, cle); toast('Remboursement noté.'); }}>Elle est remboursée</Button>
        </>}
      </div>
    );
  };
  return (
    <div className={`trc-rep__suite${parts.some((p) => URGENTES.includes(p.etape)) ? ' est-urgent' : ''}`} data-repas="suite">
      <div className="trc-rep__tete">{tete ?? <span className="trc-rep__t">Son repas, {heureDite(heure)}</span>}</div>
      {a.repas?.note && <p className="trc-rep__dit">Pour la cuisine : {a.repas.note}</p>}
      {parts.map((p) => (
        <div key={p.cle} className="trc-rep__part" data-part={p.cle} data-etape={p.etape}>
          <div className="trc-rep__tete">
            <span>{p.cle === PLACE ? 'Sur place' : nomDuTraiteur(reglages, p.cle)}</span>
            <b>{ETAPES_DITES[p.etape]}</b>
          </div>
          <p className="trc-rep__dit">{p.lignes.map((l) => `${l.qty} × ${nom(l.id)}`).join(', ')}</p>
          {p.dit && <p className="trc-rep__dit">{p.dit}</p>}
          {p.etape === 'a-rembourser' && <p className="trc-rep__dit">Rendez-lui l’argent de ces articles depuis la pièce, puis notez-le ici.</p>}
          {!aEnregistrer && gestes(p)}
        </div>
      ))}
      {aEnregistrer ? <p className="trc-rep__dit">Enregistrez le rendez-vous : la suite se fera sur la commande changée.</p> : <>
        {aPayer && retenue && (
          <p className="trc-rep__dit">
            {retenue.etape === 'a-demander' ? `Elle paie quand ${nomDuTraiteur(reglages, retenue.cle)} a répondu.` : `Retirez d’abord les plats de ${nomDuTraiteur(reglages, retenue.cle)} : elle paiera le reste.`}
          </p>
        )}
        <div className="trc-rep__gestes">
          {aPayer && !retenue && peutEncaisser && <Button size="sm" onClick={() => va(VERS.encaisserLeRepas(a.id))}>Encaisser le repas</Button>}
          {toutAServir && <Button size="sm" onClick={() => { parts.forEach((p) => leRepasEstServi(a.id, p.cle)); toast('Servi.'); }}>Tout est servi</Button>}
        </div>
      </>}
    </div>
  );
}
