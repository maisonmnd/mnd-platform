import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Field, Input, Modal, Segs, Select, refus, toast } from '../../../../ds/components';
import { appointmentsStore, useAppointments, type Appointment } from '../../../../shared/agenda';
import { useBranch } from '../../../../shared/branches';
import { useProducts, useServices } from '../../../../shared/catalog';
import { useClients } from '../../../../shared/clients';
import { fmtMoney } from '../../../../shared/currency';
import { maisonNom } from '../../../../shared/identite';
import { VERS } from '../../../../shared/prochaine-action-pur';
import {
  basculeLArticle, ecrisLesReglages, enregistreLArticle, laListeEstPartie, useReglagesDesRepas, type SaisieDUnArticle,
} from '../../../../shared/repas';
import {
  duAuTraiteurXof, heureDe, heureDite, lignesDeRepas, lisLeRepas, messageAuTraiteur, minutesDe,
  type LectureDuRepas, type SourceDuRepas,
} from '../../../../shared/repas-pur';
import { PageHead } from '../_ui';
import { useEstDirection } from '../_vie';
import { useDroitsDeLaCaisse } from '../vente/caisse/usePeutEncaisser';
import { addDaysISO, apptDurationMin } from './_shared';
import { EcrireAuTraiteur, SuiteDuRepas, jourDit, useMaintenant } from './LeRepas';
import './repas.css';

/* ══ REPAS ET BOISSONS — 21 décembre 2026 ══════════════════════════════════
   Onglet de Rendez-vous : tout ce que les rendez-vous commandent, jour par
   jour, un geste à la fois jusqu'au service. La liste d'un jour part au
   traiteur en un message. Le menu, les prix et les heures se règlent à côté,
   par la direction. La règle vit dans shared/repas-pur.ts. */

const FINIES: readonly LectureDuRepas['etape'][] = ['rien', 'servi', 'rembourse', 'garde'];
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
        actions={estDirection && <Segs value={vue} onChange={setVue} options={[{ value: 'commandes', label: 'Les commandes' }, { value: 'menu', label: 'Le menu et les règles' }]} />}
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
      const lu = lisLeRepas({ jour: a.date, statut: a.status, heure, gamme: a.gamme, suivi: a.repas, maintenant, reglages });
      if (lu.etape === 'rien' || (a.date < maintenant.jour && FINIES.includes(lu.etape))) return [];
      return [{ a, fin, heure, lu }];
    });
    const parJour = new Map<string, typeof lus>();
    for (const x of lus) parJour.set(x.a.date, [...(parJour.get(x.a.date) ?? []), x]);
    return [...parJour.entries()].sort(([x], [y]) => x.localeCompare(y))
      .map(([jour, l]) => ({ jour, l: l.sort((x, y) => x.heure.localeCompare(y.heure)) }));
  }, [appts, services, branch.id, maintenant, reglages]);

  const mois = maintenant.jour.slice(0, 7);
  const duCeMois = duAuTraiteurXof(
    appts.filter((a) => a.branchId === branch.id && a.date.startsWith(mois)).map((a) => ({ plats: lignesDeRepas(a.gamme, reglages.menu).plats, suivi: a.repas })),
    reglages.menu,
  );
  const platsDuMenu = new Set(reglages.menu.filter((m) => m.source === 'traiteur').map((m) => m.id));
  const nom = (id: string) => produits.find((p) => p.id === id)?.name ?? 'Article';

  return (
    <>
      {voitLesPrix && duCeMois > 0 && (
        <p className="trc-rep__dit" style={{ marginBottom: 18 }}>
          Plats reçus du traiteur ce mois : <b>{fmtMoney(duCeMois, currency)}</b> au coût du menu.
        </p>
      )}
      {jours.length === 0 && (
        <Card><div className="mnd-card__body">
          <p className="trc-rep__dit">Aucune commande en cours. Un repas ou une boisson s’ajoute dans le rendez-vous, sous « Repas et boissons ».</p>
        </div></Card>
      )}
      {jours.map(({ jour, l }) => {
        /* LA LISTE DU JOUR : ce qui est payé et pas encore parti. Une commande
           corrigée se renvoie seule, pour que le traiteur sache laquelle. */
        const aEnvoyer = l.filter((x) => x.lu.etape === 'a-envoyer');
        const texte = messageAuTraiteur({
          maison: maisonNom(), jourDit: jourDit(jour), demande: 'preparer',
          commandes: aEnvoyer.map((x) => ({ heure: x.heure, note: x.a.repas?.note, plats: lignesDeRepas(x.a.gamme, reglages.menu).plats.map((p) => ({ nom: nom(p.id), qty: p.qty })) })),
        });
        return (
          <section key={jour} className="trc-rep__jour" data-jour={jour}>
            <div className="trc-rep__jour-t">
              <h3>{jour === maintenant.jour ? 'Aujourd’hui' : jourDit(jour)}</h3>
              {aEnvoyer.length > 1 && (
                <div className="trc-rep__gestes">
                  <EcrireAuTraiteur tel={reglages.traiteurTel} texte={texte} label={`Envoyer la liste (${aEnvoyer.length})`} />
                  <Button size="sm" onClick={() => { aEnvoyer.forEach((x) => laListeEstPartie(x.a.id, x.heure)); toast('Liste envoyée.'); }}>Toute la liste est envoyée</Button>
                </div>
              )}
            </div>
            {l.map(({ a, fin, heure }) => (
              <SuiteDuRepas
                key={a.id} apptId={a.id} heureDeFin={fin} onRetireLesPlats={(x) => retireLesPlats(x, platsDuMenu)}
                tete={<span>{heureDite(heure)} · <button type="button" className="trc-rep__qui" onClick={() => navigate(VERS.rendezVous(a.id))}>{clients.find((c) => c.id === a.clientId)?.name ?? 'Cliente'}</button></span>}
              />
            ))}
          </section>
        );
      })}
    </>
  );
}

/* ── LE MENU ET LES RÈGLES (la direction) ────────────────────────────── */

const entier = (s: string): number => Math.max(0, Math.round(Number(s.replace(/[^\d]/g, '')) || 0));

function LeMenu() {
  const { branch, currency } = useBranch();
  const reglages = useReglagesDesRepas(branch.id);
  const [produits] = useProducts();
  const [article, setArticle] = useState<SaisieDUnArticle | null>(null);
  const lignes = reglages.menu.flatMap((m) => { const p = produits.find((x) => x.id === m.id); return p ? [{ m, p }] : []; });
  const pose = (patch: Parameters<typeof ecrisLesReglages>[1]) => ecrisLesReglages(branch.id, patch);
  const groupe = (source: SourceDuRepas, titre: string, sous: string) => (
    <section className="trc-rep__jour" data-menu={source}>
      <div className="trc-rep__jour-t">
        <h3>{titre}</h3>
        <Button size="sm" onClick={() => setArticle({ nom: '', source, prixXof: 0, coutXof: 0, reserve: 0 })}>Ajouter</Button>
      </div>
      <p className="trc-rep__dit">{sous}</p>
      <div>
        {lignes.filter((x) => x.m.source === source).map(({ m, p }) => (
          <div key={m.id} className={`trc-rep__menu${m.actif ? '' : ' est-retire'}`}>
            <span>{p.name}
              <small>
                Vendu {fmtMoney(p.priceXof, currency)} · coûte {fmtMoney(m.coutXof, currency)} · reste {fmtMoney(p.priceXof - m.coutXof, currency)}
                {source === 'place' ? ` · réserve ${p.stock}` : ''}{m.actif ? '' : ' · retiré du menu'}
              </small>
            </span>
            <Button size="sm" variant="ghost" onClick={() => setArticle({ id: m.id, nom: p.name, source, prixXof: p.priceXof, coutXof: m.coutXof, reserve: p.stock })}>Modifier</Button>
            <Button size="sm" variant="ghost" onClick={() => basculeLArticle(branch.id, m.id)}>{m.actif ? 'Retirer' : 'Remettre'}</Button>
          </div>
        ))}
      </div>
    </section>
  );
  return (
    <>
      {groupe('traiteur', 'Du traiteur', 'Livré sur commande. Il est payé après la livraison.')}
      {groupe('place', 'Sur place', 'Boissons et en-cas. La réserve baisse à chaque vente de la Caisse ; à zéro, l’article ne se propose plus.')}
      <section className="trc-rep__jour">
        <div className="trc-rep__jour-t"><h3>Les règles</h3></div>
        <div className="trc-rep__regles">
          <Field label="Le traiteur"><Input value={reglages.traiteurNom} onChange={(e) => pose({ traiteurNom: e.target.value })} /></Field>
          <Field label="Son WhatsApp"><Input type="tel" value={reglages.traiteurTel} placeholder="Avec l’indicatif du pays" onChange={(e) => pose({ traiteurTel: e.target.value })} /></Field>
          <Field label="Précommande, la veille jusqu’à"><Input type="time" value={reglages.limiteVeille} onChange={(e) => { if (e.target.value) pose({ limiteVeille: e.target.value }); }} /></Field>
          <Field label="Plat du jour même, jusqu’à"><Input type="time" value={reglages.limiteJour} onChange={(e) => { if (e.target.value) pose({ limiteJour: e.target.value }); }} /></Field>
          <Field label="Préparation et livraison, en minutes"><Input inputMode="numeric" value={String(reglages.delaiMin)} onChange={(e) => pose({ delaiMin: Math.min(600, entier(e.target.value)) })} /></Field>
        </div>
      </section>
      {article && <FicheDeLArticle depart={article} onFerme={() => setArticle(null)} onGarde={(x) => { enregistreLArticle(branch.id, x); setArticle(null); toast('Menu enregistré.'); }} />}
    </>
  );
}

function FicheDeLArticle({ depart, onFerme, onGarde }: { depart: SaisieDUnArticle; onFerme: () => void; onGarde: (x: SaisieDUnArticle) => void }) {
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
    <Modal title={depart.id ? 'Modifier l’article' : 'Un article de plus'} onClose={onFerme}>
      <div className="trc-rep">
        <Field label="Le nom"><Input value={x.nom} maxLength={60} autoFocus onChange={(e) => setX({ ...x, nom: e.target.value })} /></Field>
        <Field label="D’où il vient">
          <Select value={x.source} onChange={(e) => setX({ ...x, source: e.target.value as SourceDuRepas })}>
            <option value="traiteur">Du traiteur, sur commande</option>
            <option value="place">Sur place, de la réserve</option>
          </Select>
        </Field>
        <div className="trc-rep__regles">
          {nombre('prixXof', 'Prix de vente (F)')}
          {nombre('coutXof', 'Ce qu’il coûte (F)')}
          {x.source === 'place' && nombre('reserve', 'En réserve')}
        </div>
        <div className="trc-rep__gestes"><Button onClick={garde}>Enregistrer</Button><Button variant="ghost" onClick={onFerme}>Annuler</Button></div>
      </div>
    </Modal>
  );
}
