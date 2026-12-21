import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Field, Input, Modal, Segs, refus, toast } from '../../../../ds/components';
import { appointmentsStore, useAppointments, type Appointment } from '../../../../shared/agenda';
import { useBranch } from '../../../../shared/branches';
import { useProducts, useServices } from '../../../../shared/catalog';
import { useClients } from '../../../../shared/clients';
import { numeroWa } from '../../../../shared/numero-wa-pur';
import { fmtMoney } from '../../../../shared/currency';
import { maisonNom } from '../../../../shared/identite';
import { VERS } from '../../../../shared/prochaine-action-pur';
import {
  basculeLArticle, basculeLeTraiteur, enregistreLArticle, enregistreLeTraiteur, laListeEstPartie, useReglagesDesRepas, type SaisieDUnArticle,
} from '../../../../shared/repas';
import {
  HEURES_PAR_DEFAUT, duAuxTraiteursXof, heureDe, heureDite, lisLeRepas, messageAuTraiteur, minutesDe, nomDuTraiteur,
  type LectureDUnePart, type Traiteur,
} from '../../../../shared/repas-pur';
import { PageHead } from '../_ui';
import { useEstDirection } from '../_vie';
import { useDroitsDeLaCaisse } from '../vente/caisse/usePeutEncaisser';
import { addDaysISO, apptDurationMin } from './_shared';
import { EcrireAuTraiteur, SuiteDuRepas, jourDit, useMaintenant } from './LeRepas';
import './repas.css';

/* ══ REPAS ET BOISSONS — 21 décembre 2026 ══════════════════════════════════
   Onglet de Rendez-vous : tout ce que les rendez-vous commandent, jour par
   jour, un geste à la fois jusqu'au service. La liste d'un jour part à
   chaque traiteur en un message, avec ses plats seulement. Les traiteurs,
   leurs menus et leurs heures se règlent à côté, par la direction. La règle vit dans shared/repas-pur.ts. */

const FINIES: readonly LectureDUnePart['etape'][] = ['servi', 'rembourse', 'garde'];
/** Ce qui est resté en suspens se montre encore quatorze jours. */
const EN_ARRIERE = 14;

const retireLesPlats = (a: Appointment, plats: ReadonlySet<string>): void =>
  appointmentsStore.set((prev) => prev.map((x) => {
    if (x.id !== a.id) return x;
    const reste = (x.gamme ?? []).filter((l) => !plats.has(l.id) || !!l.regleeAt);
    return { ...x, gamme: reste.length ? reste : undefined };
  }));

export default function Repas() {
  const estDirection = useEstDirection();
  const [vue, setVue] = useState<'commandes' | 'menu'>('commandes');
  return (
    <>
      <PageHead
        eyebrow="Rendez-vous"
        title="Repas et boissons"
        sub="Ce que chaque rendez-vous commande, de la commande au service."
        actions={estDirection && <Segs value={vue} onChange={setVue} options={[{ value: 'commandes', label: 'Les commandes' }, { value: 'menu', label: 'Traiteurs et menus' }]} />}
      />
      {vue === 'menu' && estDirection ? <LeMenu /> : <LesCommandes />}
    </>
  );
}

/* ── LES COMMANDES ───────────────────────────────────────────────────── */

function LesCommandes() {
  const { branch, currency } = useBranch();
  const reglages = useReglagesDesRepas(branch.id);
  const [appts] = useAppointments();
  const [clients] = useClients();
  const [services] = useServices();
  const [produits] = useProducts();
  const { voitLesPrix } = useDroitsDeLaCaisse();
  const maintenant = useMaintenant();
  const navigate = useNavigate();

  const jours = useMemo(() => {
    const byId = new Map(services.map((s) => [s.id, s]));
    const depuis = addDaysISO(maintenant.jour, -EN_ARRIERE);
    const lus = appts.filter((a) => a.branchId === branch.id && a.date >= depuis && (a.gamme?.length ?? 0) > 0).flatMap((a) => {
      const fin = heureDe(minutesDe(a.time) + apptDurationMin(a, byId));
      const heure = a.repas?.heure ?? fin;
      const parts = lisLeRepas({ jour: a.date, statut: a.status, heure, gamme: a.gamme, suivi: a.repas, maintenant, reglages });
      if (parts.length === 0 || (a.date < maintenant.jour && parts.every((p) => FINIES.includes(p.etape)))) return [];
      return [{ a, fin, heure, parts }];
    });
    const parJour = new Map<string, typeof lus>();
    for (const x of lus) parJour.set(x.a.date, [...(parJour.get(x.a.date) ?? []), x]);
    return [...parJour.entries()].sort(([x], [y]) => x.localeCompare(y))
      .map(([jour, l]) => ({ jour, l: l.sort((x, y) => x.heure.localeCompare(y.heure)) }));
  }, [appts, services, branch.id, maintenant, reglages]);

  const mois = maintenant.jour.slice(0, 7);
  const duCeMois = Object.entries(duAuxTraiteursXof(
    appts.filter((a) => a.branchId === branch.id && a.date.startsWith(mois)).map((a) => ({ gamme: a.gamme, suivi: a.repas })),
    reglages.menu,
  ));
  const nom = (id: string) => produits.find((p) => p.id === id)?.name ?? 'Article';

  return (
    <>
      {voitLesPrix && duCeMois.length > 0 && (
        <p className="trc-rep__dit" style={{ marginBottom: 18 }}>
          Plats reçus ce mois, au coût du menu : {duCeMois.map(([id, xof], i) => <span key={id}>{i ? ', ' : ''}{nomDuTraiteur(reglages, id)} <b>{fmtMoney(xof, currency)}</b></span>)}.
        </p>
      )}
      {jours.length === 0 && (
        <Card><div className="mnd-card__body">
          <p className="trc-rep__dit">Aucune commande en cours. Un repas ou une boisson s’ajoute dans le rendez-vous, sous « Repas et boissons ».</p>
        </div></Card>
      )}
      {jours.map(({ jour, l }) => {
        /* LA LISTE DU JOUR, TRAITEUR PAR TRAITEUR : ce qui est payé et pas encore
           parti chez lui. Une commande corrigée se renvoie seule, pour qu'il
           sache laquelle. */
        const listes = reglages.traiteurs.flatMap((t) => {
          const aEnvoyer = l.flatMap((x) => x.parts.filter((p) => p.cle === t.id && p.etape === 'a-envoyer').map((p) => ({ x, p })));
          return aEnvoyer.length > 1 ? [{ t, aEnvoyer }] : [];
        });
        return (
          <section key={jour} className="trc-rep__jour" data-jour={jour}>
            <div className="trc-rep__jour-t"><h3>{jour === maintenant.jour ? 'Aujourd’hui' : jourDit(jour)}</h3></div>
            {listes.map(({ t, aEnvoyer }) => (
              <div key={t.id} className="trc-rep__gestes" data-liste={t.id}>
                <EcrireAuTraiteur
                  tel={t.tel} label={`Envoyer la liste à ${t.nom || 'ce traiteur'} (${aEnvoyer.length})`}
                  texte={messageAuTraiteur({
                    maison: maisonNom(), jourDit: jourDit(jour), demande: 'preparer',
                    commandes: aEnvoyer.map(({ x, p }) => ({ heure: x.heure, note: x.a.repas?.note, plats: p.lignes.map((y) => ({ nom: nom(y.id), qty: y.qty })) })),
                  })}
                />
                <Button size="sm" onClick={() => { aEnvoyer.forEach(({ x }) => laListeEstPartie(x.a.id, t.id, x.heure)); toast('Liste envoyée.'); }}>Toute sa liste est envoyée</Button>
              </div>
            ))}
            {l.map(({ a, fin, heure }) => (
              <SuiteDuRepas
                key={a.id} apptId={a.id} heureDeFin={fin} onRetireLesPlats={retireLesPlats}
                tete={<span>{heureDite(heure)} · <button type="button" className="trc-rep__qui" onClick={() => navigate(VERS.rendezVous(a.id))}>{clients.find((c) => c.id === a.clientId)?.name ?? 'Cliente'}</button></span>}
              />
            ))}
          </section>
        );
      })}
    </>
  );
}

/* ── LES TRAITEURS ET LEURS MENUS (la direction) ─────────────────────── */

const entier = (s: string): number => Math.max(0, Math.round(Number(s.replace(/[^\d]/g, '')) || 0));
type SaisieDuTraiteur = Omit<Traiteur, 'id' | 'actif'> & { id?: string };

function LeMenu() {
  const { branch, currency } = useBranch();
  const reglages = useReglagesDesRepas(branch.id);
  const [produits] = useProducts();
  const [article, setArticle] = useState<SaisieDUnArticle | null>(null);
  const [traiteur, setTraiteur] = useState<SaisieDuTraiteur | null>(null);
  const lignes = reglages.menu.flatMap((m) => { const p = produits.find((x) => x.id === m.id); return p ? [{ m, p }] : []; });
  const neuf = (traiteurId?: string) => setArticle({ nom: '', traiteurId, prixXof: 0, coutXof: 0, reserve: 0 });
  /** Le menu d'un traiteur, ou celui de la réserve. */
  const menuDe = (traiteurId?: string) => (
    <div>
      {lignes.filter((x) => (traiteurId ? x.m.traiteurId === traiteurId : x.m.source === 'place')).map(({ m, p }) => (
        <div key={m.id} className={`trc-rep__menu${m.actif ? '' : ' est-retire'}`}>
          <span>{p.name}
            <small>
              Vendu {fmtMoney(p.priceXof, currency)} · coûte {fmtMoney(m.coutXof, currency)} · reste {fmtMoney(p.priceXof - m.coutXof, currency)}
              {traiteurId ? '' : ` · réserve ${p.stock}`}{m.actif ? '' : ' · retiré du menu'}
            </small>
          </span>
          <Button size="sm" variant="ghost" onClick={() => setArticle({ id: m.id, nom: p.name, traiteurId, prixXof: p.priceXof, coutXof: m.coutXof, reserve: p.stock })}>Modifier</Button>
          <Button size="sm" variant="ghost" onClick={() => basculeLArticle(branch.id, m.id)}>{m.actif ? 'Retirer' : 'Remettre'}</Button>
        </div>
      ))}
    </div>
  );
  return (
    <>
      <div className="trc-rep__gestes" style={{ marginBottom: 18 }}>
        <Button onClick={() => setTraiteur({ nom: '', tel: '', ...HEURES_PAR_DEFAUT })}>Ajouter un traiteur</Button>
      </div>
      {reglages.traiteurs.length === 0 && <p className="trc-rep__dit" style={{ marginBottom: 18 }}>Aucun traiteur. Chacun aura son WhatsApp, son menu et ses heures.</p>}
      {reglages.traiteurs.map((t) => (
        <section key={t.id} className="trc-rep__jour" data-menu={t.id}>
          <div className="trc-rep__jour-t">
            <h3>{t.nom}</h3>
            <div className="trc-rep__gestes">
              <Button size="sm" onClick={() => neuf(t.id)}>Ajouter un plat</Button>
              <Button size="sm" variant="ghost" onClick={() => setTraiteur(t)}>Sa fiche</Button>
              <Button size="sm" variant="ghost" onClick={() => basculeLeTraiteur(branch.id, t.id)}>{t.actif ? 'Mettre de côté' : 'Reprendre'}</Button>
            </div>
          </div>
          <p className="trc-rep__dit">
            {t.actif ? '' : 'Mis de côté : ses plats ne se proposent plus. '}
            {t.tel ? `WhatsApp ${t.tel}` : 'WhatsApp à poser'} · précommande la veille jusqu’à {heureDite(t.limiteVeille)} · jour même jusqu’à {heureDite(t.limiteJour)}, {t.delaiMin} minutes à l’avance
          </p>
          {menuDe(t.id)}
        </section>
      ))}
      <section className="trc-rep__jour" data-menu="place">
        <div className="trc-rep__jour-t"><h3>Sur place</h3><Button size="sm" onClick={() => neuf()}>Ajouter un article</Button></div>
        <p className="trc-rep__dit">Boissons et en-cas. La réserve baisse à chaque vente de la Caisse ; à zéro, l’article ne se propose plus.</p>
        {menuDe()}
      </section>
      {article && (
        <FicheDeLArticle
          depart={article} chez={article.traiteurId ? nomDuTraiteur(reglages, article.traiteurId) : 'Sur place'}
          onFerme={() => setArticle(null)} onGarde={(x) => { enregistreLArticle(branch.id, x); setArticle(null); toast('Menu enregistré.'); }}
        />
      )}
      {traiteur && (
        <FicheDuTraiteur
          depart={traiteur} onFerme={() => setTraiteur(null)}
          onGarde={(x) => { enregistreLeTraiteur(branch.id, x); setTraiteur(null); toast('Traiteur enregistré.'); }}
        />
      )}
    </>
  );
}

function FicheDuTraiteur({ depart, onFerme, onGarde }: { depart: SaisieDuTraiteur; onFerme: () => void; onGarde: (x: SaisieDuTraiteur) => void }) {
  const [x, setX] = useState(depart);
  const garde = () => {
    if (!x.nom.trim()) { refus('Donnez un nom à ce traiteur.'); return; }
    /* Dix à quinze chiffres une fois l'indicatif posé : ailleurs, WhatsApp n'ouvre rien. */
    if (x.tel.trim() && !/^\d{10,15}$/.test(numeroWa(x.tel))) { refus('Ce numéro WhatsApp ne se lit pas : écrivez-le avec l’indicatif du pays.'); return; }
    onGarde(x);
  };
  return (
    <Modal title={depart.id ? 'Sa fiche' : 'Un traiteur de plus'} onClose={onFerme}>
      <div className="trc-rep">
        <Field label="Son nom"><Input value={x.nom} maxLength={60} autoFocus onChange={(e) => setX({ ...x, nom: e.target.value })} /></Field>
        <Field label="Son WhatsApp"><Input type="tel" value={x.tel} placeholder="Avec l’indicatif du pays" onChange={(e) => setX({ ...x, tel: e.target.value })} /></Field>
        <div className="trc-rep__regles">
          <Field label="Précommande, la veille jusqu’à"><Input type="time" value={x.limiteVeille} onChange={(e) => { if (e.target.value) setX({ ...x, limiteVeille: e.target.value }); }} /></Field>
          <Field label="Plat du jour même, jusqu’à"><Input type="time" value={x.limiteJour} onChange={(e) => { if (e.target.value) setX({ ...x, limiteJour: e.target.value }); }} /></Field>
          <Field label="Préparation et livraison, en minutes"><Input inputMode="numeric" value={String(x.delaiMin)} onChange={(e) => setX({ ...x, delaiMin: Math.min(600, entier(e.target.value)) })} /></Field>
        </div>
        <div className="trc-rep__gestes"><Button onClick={garde}>Enregistrer</Button><Button variant="ghost" onClick={onFerme}>Annuler</Button></div>
      </div>
    </Modal>
  );
}

/** L'article ne change pas de traiteur : ses commandes en cours le suivraient
    chez un autre. Le même plat ailleurs est un autre article. */
function FicheDeLArticle({ depart, chez, onFerme, onGarde }: { depart: SaisieDUnArticle; chez: string; onFerme: () => void; onGarde: (x: SaisieDUnArticle) => void }) {
  const [x, setX] = useState(depart);
  const garde = () => {
    if (!x.nom.trim()) { refus('Donnez un nom à cet article.'); return; }
    if (x.prixXof <= 0) { refus('Donnez un prix de vente.'); return; }
    onGarde(x);
  };
  const nombre = (cle: 'prixXof' | 'coutXof' | 'reserve', label: string) => (
    <Field label={label}><Input inputMode="numeric" value={x[cle] ? String(x[cle]) : ''} placeholder="0" onChange={(e) => setX({ ...x, [cle]: entier(e.target.value) })} /></Field>
  );
  return (
    <Modal title={depart.id ? 'Modifier l’article' : `Un article de plus · ${chez}`} onClose={onFerme}>
      <div className="trc-rep">
        <Field label="Le nom"><Input value={x.nom} maxLength={60} autoFocus onChange={(e) => setX({ ...x, nom: e.target.value })} /></Field>
        <div className="trc-rep__regles">
          {nombre('prixXof', 'Prix de vente (F)')}
          {nombre('coutXof', 'Ce qu’il coûte (F)')}
          {!x.traiteurId && nombre('reserve', 'En réserve')}
        </div>
        <div className="trc-rep__gestes"><Button onClick={garde}>Enregistrer</Button><Button variant="ghost" onClick={onFerme}>Annuler</Button></div>
      </div>
    </Modal>
  );
}
