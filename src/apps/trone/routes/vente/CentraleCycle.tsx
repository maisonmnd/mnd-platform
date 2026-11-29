/* ══ LA CENTRALE D'ACHAT — Comparer, et le cycle — 29 novembre 2026 ══════
   Maquette HomPkSn9ikP45nGriLZjLm (écrans 2 et 5). CET ÉCRAN NE CALCULE
   RIEN : les stratégies viennent de `proposeLesStrategies`, le plan pris de
   `prendreLePlan`, les paiements, la réception contrôlée et l'envoi des
   gestes de `centrale.ts`, qui passent par les portes du stock. */
import { useDeferredValue, useMemo, useState } from 'react';
import { Button, Field, Input, Modal, Select, refus, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { useStaff } from '../../../../shared/auth';
import { useStore } from '../../../../shared/store';
import {
  useProduitsStock, useFournisseurs, useLignesAchat, useCommandesAchat, lignesDe, COMMANDE_NOMS,
  type ProduitStock, type CommandeFournisseur, type LigneCommande,
} from '../../../../shared/stock';
import {
  calculeScenario, proposeLesStrategies, fiabiliteLue, unitesDites, coutAuReel, NATURES_FRAIS,
  type Besoin, type Strategie, type ModeTransport, type NatureFrais, type FraisReel,
} from '../../../../shared/centrale-d-achat-pur';
import {
  useScenariosAchat, useOffresAchat, useEnvoisAchat, majScenario, contexteDuScenario, prendreLePlan, PARAMETRES_DE_DEPART,
  payerLeBon, payeSurLeBon, echeancesDuBon, recevoirAvecControle, categorieDuBon, CATEGORIE_DU_FRAIS, fraisEstimesEtReels,
  poserEnvoi, noterEnvoi, lignesDuFournisseur, recalculerAuReel,
  type ScenarioAchat, type ParametresImport, type EnvoiAchat,
} from '../../../../shared/centrale';
import { useCashboxes, cashboxCurrency, expenseCategoriesStore } from '../../../../shared/finance';
import { todayISO } from '../clients/_shared';
import { maintenant, DEVISES_OFFRE, lit, parUniteDit, CaseNombre, CaseTexte, Titre, Section, useFiabilites } from './centrale-ui';

/* ═══════════ COMPARER ═══════════ */

type PoidsDesCurseurs = { cout: number; tresorerie: number; delai: number; qualite: number; fiabilite: number };
const CURSEURS: [keyof PoidsDesCurseurs, string][] = [
  ['cout', 'Le prix arrivé'], ['tresorerie', 'L’argent à la commande'], ['delai', 'Le délai'], ['qualite', 'La qualité'], ['fiabilite', 'La fiabilité'],
];
const signe = (x: Strategie) => `${x.affectations.map((a) => a.offre.id).sort().join(',')}|${x.mode?.id ?? ''}`;

export function Comparer({ onVoirLePanier }: { onVoirLePanier: () => void }) {
  const { branch, currency } = useBranch();
  const [scenarios] = useScenariosAchat();
  const [offres] = useOffresAchat();
  const [fournisseurs] = useFournisseurs();
  const [produits] = useProduitsStock();
  const fiabilites = useFiabilites();
  const brouillons = useMemo(() => scenarios.filter((s) => s.branchId === branch.id && s.statut === 'brouillon').sort((a, b) => b.majLe.localeCompare(a.majLe)), [scenarios, branch.id]);
  const [sid, setSid] = useState('');
  const [poids, setPoids] = useState<PoidsDesCurseurs>({ cout: 45, tresorerie: 15, delai: 15, qualite: 15, fiabilite: 10 });
  const [voulu, setVoulu] = useState<Record<string, number>>({});
  const poidsDiffere = useDeferredValue(poids);
  const s = brouillons.find((x) => x.id === sid) ?? brouillons[0];
  const mesFournisseurs = useMemo(() => fournisseurs.filter((f) => f.branchId === branch.id), [fournisseurs, branch.id]);
  const besoins: Besoin[] = useMemo(() => {
    if (!s) return [];
    const r = calculeScenario(s);
    const parP = new Map<string, Besoin>();
    for (const l of s.lignes) {
      if (!l.produitId) continue;
      const fiche = produits.find((p) => p.id === l.produitId);
      if (!fiche) continue;
      const c = r.lignes.find((x) => x.id === l.id);
      const unites = (parP.get(l.produitId)?.unites ?? 0) + (c?.unites ?? 0);
      parP.set(l.produitId, {
        produitId: fiche.id, libelle: fiche.nom, uniteStock: fiche.unite, unites, usage: l.usage,
        ...(fiche.prixAchatXof > 0 ? { prixHabituelXof: fiche.prixAchatXof } : {}),
        ...(l.prixVenteUnitaireXof ? { prixVenteUnitaireXof: l.prixVenteUnitaireXof } : {}),
      });
    }
    return [...parP.values()].map((b) => ({ ...b, unites: voulu[b.produitId] ?? b.unites }));
  }, [s, produits, voulu]);
  const ctx = useMemo(() => (s ? contexteDuScenario(s, mesFournisseurs, fiabilites, todayISO()) : null), [s, mesFournisseurs, fiabilites]);
  const actives = useMemo(() => offres.filter((o) => o.active && o.branchId === branch.id), [offres, branch.id]);
  const strategies: Strategie[] = useMemo(() => {
    if (!ctx || !besoins.length) return [];
    const total = Object.values(poidsDiffere).reduce((a, b) => a + b, 0) || 1;
    return proposeLesStrategies(besoins, actives, ctx, {
      cout: poidsDiffere.cout / total, tresorerie: poidsDiffere.tresorerie / total, delai: poidsDiffere.delai / total,
      qualite: poidsDiffere.qualite / total, fiabilite: poidsDiffere.fiabilite / total,
    });
  }, [besoins, actives, ctx, poidsDiffere]);

  if (!s) {
    return <div className="mnd-muted" style={{ fontSize: 13, marginTop: 16, maxWidth: '64ch' }}>Comparer part d’un scénario au brouillon : ses articles sont les besoins, et chaque offre posée sur leurs fiches entre dans la comparaison. Créez un scénario dans « Le panier ».</div>;
  }
  const parametres: ParametresImport = s.parametres ?? PARAMETRES_DE_DEPART();
  const majParam = (champs: Partial<ParametresImport>) => { const r = majScenario(s.id, maintenant(), (x) => ({ ...x, parametres: { ...parametres, ...champs } })); if (!r.ok) refus(r.erreur); };
  const majMode = (id: string, champs: Partial<ModeTransport>) => majParam({ modes: parametres.modes.map((m) => (m.id === id ? { ...m, ...champs } : m)) });
  const meilleur = strategies.filter((x) => x.couvert).sort((a, b) => b.score - a.score)[0];
  const rangs = strategies.filter((x) => x.couvert && (!meilleur || x === meilleur || signe(x) !== signe(meilleur))).sort((a, b) => b.score - a.score);
  const libres = s.lignes.filter((l) => !l.produitId).length;
  const totalPoids = Object.values(poids).reduce((a, b) => a + b, 0) || 1;
  const prendre = (st: Strategie) => {
    const r = majScenario(s.id, maintenant(), (x) => prendreLePlan(x, st, mesFournisseurs, produits));
    if (!r.ok) { refus(r.erreur); return; }
    toast(`« ${st.nom} » posé dans « ${s.nom} », avec ses frais estimés.`);
    onVoirLePanier();
  };
  return (
    <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {brouillons.length > 1 && (
        <Field label="Le scénario comparé">
          <Select value={s.id} onChange={(e) => { setSid(e.target.value); setVoulu({}); }}>{brouillons.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</Select>
        </Field>
      )}
      <div className="trv-cen-grille">
        <div className="trv-mag-bloc">
          <div className="trv-mag-bloc__t">Ce qu’il faut acheter</div>
          <div className="trv-mag-bloc__c">
            {besoins.length === 0 ? <span className="trv-cen-petit">Aucun article tiré du stock dans ce scénario : rien à comparer.</span> : (
              <div className="trv-cen-defile"><table className="trv-cen-table">
                <thead><tr><th>Produit</th><th className="n">Voulu</th><th className="n">Prix habituel</th></tr></thead>
                <tbody>{besoins.map((b) => (
                  <tr key={b.produitId}><td>{b.libelle}</td>
                    <td className="n"><CaseNombre valeur={b.unites} ariaLabel={`Quantité voulue de ${b.libelle}`} largeur={80} onValide={(v) => setVoulu((m) => ({ ...m, [b.produitId]: v ?? 0 }))} /> <span className="trv-cen-petit">{b.uniteStock}</span></td>
                    <td className="n">{b.prixHabituelXof != null ? parUniteDit(b.prixHabituelXof, b.uniteStock, currency) : <span className="trv-cen-petit">jamais acheté</span>}</td></tr>
                ))}</tbody>
              </table></div>
            )}
            {libres > 0 && <span className="trv-cen-petit">{libres === 1 ? 'Un article libre, sans offre, reste tel quel dans le panier.' : `${libres} articles libres, sans offre, restent tels quels dans le panier.`}</span>}
            <span className="trv-cen-petit">Le prix habituel est le prix d’achat moyen de la fiche : c’est contre lui que se mesure l’économie.</span>
          </div>
        </div>
        <div className="trv-mag-bloc">
          <div className="trv-mag-bloc__t">Ce qui compte pour cet achat</div>
          <div className="trv-mag-bloc__c">
            {CURSEURS.map(([k, nom]) => (
              <label key={k} style={{ display: 'grid', gap: 2, fontSize: 12 }}>
                <span>{nom} · {Math.round((poids[k] / totalPoids) * 100)} %</span>
                <input type="range" min={0} max={100} value={poids[k]} aria-label={nom} style={{ accentColor: 'var(--color-copper)' }} onChange={(e) => setPoids((p) => ({ ...p, [k]: Number(e.target.value) }))} />
              </label>
            ))}
            <div className="trv-cen-niveau">L’argent prévu pour cet achat <CaseNombre valeur={parametres.tresorerieXof} vide largeur={110} ariaLabel="Argent prévu" onValide={(v) => majParam({ tresorerieXof: v })} /> F</div>
            <span className="trv-cen-petit">Les curseurs ne changent que « L’équilibré » et le classement.</span>
          </div>
        </div>
        <div className="trv-mag-bloc">
          <div className="trv-mag-bloc__t">L’international, pour ce scénario</div>
          <div className="trv-mag-bloc__c">
            <div className="trv-cen-niveau">Douane <CaseNombre valeur={parametres.douanePct} ariaLabel="Douane en pour cent de la CAF" largeur={56} onValide={(v) => majParam({ douanePct: v ?? 0 })} /> % de la CAF</div>
            <div className="trv-cen-niveau">Transitaire <CaseNombre valeur={parametres.transitXof} ariaLabel="Transitaire" onValide={(v) => majParam({ transitXof: v ?? 0 })} /> F par envoi</div>
            <div className="trv-cen-niveau">Groupage <CaseNombre valeur={parametres.groupageParFournisseurXof} ariaLabel="Groupage par fournisseur de plus" onValide={(v) => majParam({ groupageParFournisseurXof: v ?? 0 })} /> F par fournisseur de plus</div>
            <div className="trv-cen-niveau">Banque <CaseNombre valeur={parametres.banquePct} ariaLabel="Frais bancaires en pour cent" largeur={56} onValide={(v) => majParam({ banquePct: v ?? 0 })} /> % du payé à l’étranger</div>
            {parametres.modes.map((m) => (
              <div key={m.id} className="trv-cen-niveau"><b style={{ fontWeight: 500, minWidth: 70 }}>{m.nom}</b>
                <CaseNombre valeur={m.fixeXof} ariaLabel={`${m.nom}, fixe`} largeur={72} onValide={(v) => majMode(m.id, { fixeXof: v ?? 0 })} /> F +
                <CaseNombre valeur={m.parKgXof} ariaLabel={`${m.nom}, par kilo`} largeur={64} onValide={(v) => majMode(m.id, { parKgXof: v ?? 0 })} /> F/kg ·
                <CaseNombre valeur={m.delaiJours} ariaLabel={`${m.nom}, délai`} largeur={48} onValide={(v) => majMode(m.id, { delaiJours: Math.round(v ?? 0) })} /> j</div>
            ))}
            <span className="trv-cen-petit">Ces valeurs de départ sont des exemples : posez celles de votre transitaire. Aucune n’est écrite dans le code.</span>
          </div>
        </div>
      </div>
      {besoins.length > 0 && strategies.length === 0 && <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucune offre ne couvre ces besoins : posez des offres dans « Les produits et leurs offres ».</span>}
      <div className="trv-cen-strategies">
        {strategies.map((st) => {
          const tete = !!meilleur && st === meilleur;
          return (
            <article key={st.cle} className={`trv-cen-strategie${tete ? ' trv-cen-strategie--tete' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 18 }}>{st.nom}</span>
                {tete ? <span className="trv-mag-etat trv-mag-etat--famille">le mieux classé</span>
                  : !st.couvert ? <span className="trv-mag-etat trv-mag-etat--sous_seuil">ne couvre pas tout</span>
                    : meilleur && signe(st) === signe(meilleur) ? <span className="trv-mag-etat trv-mag-etat--famille">même panier</span>
                      : <span className="trv-cen-petit">{rangs.indexOf(st) + 1}e selon vos curseurs</span>}
              </div>
              <div className="trv-cen-gros" style={{ fontSize: 28 }}>{fmtMoney(st.totalXof, currency)}</div>
              <div className="trv-cen-chiffres">
                <div><small>Économie</small><b style={{ color: st.economieXof == null ? undefined : st.economieXof >= 0 ? '#4A6B52' : '#96412E' }}>{st.economieXof == null ? '—' : fmtMoney(st.economieXof, currency)}</b></div>
                <div><small>Délai</small><b>{st.delaiJours} j</b></div>
                <div><small>À la commande</small><b>{fmtMoney(st.aLaCommandeXof, currency)}</b></div>
                <div><small>Marchandise</small><b>{fmtMoney(st.marchandiseXof, currency)}</b></div>
                <div><small>Transport</small><b>{fmtMoney(st.transportXof, currency)}</b></div>
                <div><small>Douane et autres</small><b>{fmtMoney(st.douaneXof + st.autresFraisXof, currency)}</b></div>
              </div>
              <ul className="trv-cen-liste">{st.affectations.map((a) => (
                <li key={a.besoin.produitId}>{a.besoin.libelle} : {mesFournisseurs.find((f) => f.id === a.offre.fournisseurId)?.nom ?? '?'}, {unitesDites(a.colis, a.offre.emballage.unite)} ({unitesDites(a.unites, a.besoin.uniteStock)})</li>
              ))}</ul>
              {st.manque.length > 0 && <span className="trv-cen-petit">Sans offre ici : {st.manque.join(', ')}.</span>}
              {st.raisons.length > 0 && <div><Titre>Pourquoi</Titre><ul className="trv-cen-liste">{st.raisons.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
              {st.risques.length > 0 && <div><Titre>Les risques</Titre><ul className="trv-cen-liste">{st.risques.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
              {st.couvert && <div><Button size="sm" variant={tete ? 'copper' : 'ghost'} onClick={() => prendre(st)}>Prendre ce plan dans le panier</Button></div>}
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════ LE CYCLE ═══════════ */

type APayer = { commande: CommandeFournisseur; quoi: string; xof: number; nature?: NatureFrais };

export function LeCycle({ onVoirLesAchats }: { onVoirLesAchats: () => void }) {
  const { branch, currency } = useBranch();
  const [scenarios] = useScenariosAchat();
  const [commandes] = useCommandesAchat();
  const [lignes] = useLignesAchat();
  const [produits] = useProduitsStock();
  const [fournisseurs] = useFournisseurs();
  const [envois] = useEnvoisAchat();
  const approuves = useMemo(() => scenarios.filter((s) => s.branchId === branch.id && s.statut === 'approuve').sort((a, b) => (b.approuveLe ?? '').localeCompare(a.approuveLe ?? '')), [scenarios, branch.id]);
  const [sid, setSid] = useState('');
  const [paie, setPaie] = useState<APayer | null>(null);
  const [recoit, setRecoit] = useState<string | null>(null);
  const s = approuves.find((x) => x.id === sid) ?? approuves[0];
  if (!s) return <div className="mnd-muted" style={{ fontSize: 13, marginTop: 16, maxWidth: '64ch' }}>Aucun scénario approuvé encore. Un scénario approuvé fait ses bons ; ici se suivent leurs paiements, l’envoi, la réception contrôlée, et l’estimé contre le réel.</div>;

  const bons = commandes.filter((c) => c.scenarioId === s.id).sort((a, b) => a.numero.localeCompare(b.numero));
  const four = (id: string) => fournisseurs.find((f) => f.id === id);
  const marchandiseDu = (c: CommandeFournisseur) => lignesDe(lignes, c.id).reduce((t, l) => t + l.quantiteCommandee * l.prixAchatUnitaireXof, 0);
  const inter = bons.filter((c) => four(c.fournisseurId)?.origine === 'internationale');
  const envoi = envois.find((e) => e.scenarioId === s.id);
  const etapes: [string, boolean][] = [
    ['Approuvé', true],
    ['Commandé', bons.length > 0 && bons.every((c) => c.statut !== 'brouillon')],
    ['Payé', bons.length > 0 && bons.every((c) => payeSurLeBon(c) >= Math.round(marchandiseDu(c)) - 1)],
    ['Expédié', !inter.length || envoi?.statut === 'parti' || envoi?.statut === 'arrive'],
    ['Reçu', bons.length > 0 && bons.every((c) => c.statut === 'recue' || c.statut === 'annulee')],
    ['Contrôlé', bons.length > 0 && bons.every((c) => lignesDe(lignes, c.id).every((l) => l.quantiteRecue + (l.defectueux ?? 0) >= l.quantiteCommandee))],
  ];
  const fraisER = fraisEstimesEtReels(s, bons);
  const bonDesFrais = inter[0] ?? bons[0];
  return (
    <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {approuves.length > 1 && (
        <Field label="Le scénario suivi"><Select value={s.id} onChange={(e) => setSid(e.target.value)}>{approuves.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</Select></Field>
      )}
      <div className="trv-mag-etapes" aria-label="Où en est l’achat">
        {etapes.map(([nom, fait], i) => {
          const la = !fait && etapes.slice(0, i).every(([, f]) => f);
          return <span key={nom} className={`trv-mag-etape${fait ? ' trv-mag-etape--fait' : la ? ' trv-mag-etape--la' : ''}`}>{nom}</span>;
        })}
      </div>
      <span className="trv-cen-petit">« {s.nom} », approuvé{s.approuvePar ? ` par ${s.approuvePar}` : ''}{s.approuveLe ? ` le ${new Date(s.approuveLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ''} · coût de revient figé {fmtMoney(s.fige?.totalXof ?? 0, currency)}.</span>

      <Section titre="Ses bons" droite={<button type="button" className="trv-minibtn" onClick={onVoirLesAchats}>Ouvrir les Achats</button>}>
        <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 840 }}>
          <thead><tr><th>Bon</th><th>Fournisseur</th><th>Statut</th><th className="n">Marchandise</th><th className="n">Payé</th><th className="n">Reste</th><th>Fiabilité lue</th><th /></tr></thead>
          <tbody>{bons.map((c) => {
            const m = Math.round(marchandiseDu(c)); const paye = payeSurLeBon(c); const reste = Math.max(0, m - paye);
            const f = four(c.fournisseurId);
            const fiab = fiabiliteLue(lignesDuFournisseur(c.fournisseurId));
            let cumul = 0; let prochaine: { quoi: string; xof: number } | null = null;
            for (const e of echeancesDuBon(m, f?.acomptePct)) { cumul += e.xof; if (!prochaine && paye < cumul - 1) prochaine = { quoi: e.quoi, xof: Math.min(e.xof, cumul - paye) }; }
            const recevable = c.statut === 'envoyee' || c.statut === 'partielle';
            return (
              <tr key={c.id}>
                <td><b style={{ fontWeight: 400 }}>{c.numero}</b></td>
                <td>{f?.nom ?? '?'}{f?.origine === 'internationale' ? <span className="trv-cen-petit"> · {f.pays ?? 'international'}</span> : null}</td>
                <td><span className="trv-mag-etat trv-mag-etat--famille">{COMMANDE_NOMS[c.statut]}</span></td>
                <td className="n">{fmtMoney(m, currency)}</td>
                <td className="n">{fmtMoney(paye, currency)}</td>
                <td className="n">{reste ? fmtMoney(reste, currency) : <span className="trv-cen-petit">soldé</span>}</td>
                <td className="trv-cen-petit">{fiab == null ? 'pas encore de réception' : `${Math.round(fiab * 100)} % conforme`}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {prochaine && c.statut !== 'annulee' && <button type="button" className="trv-minibtn" onClick={() => setPaie({ commande: c, quoi: prochaine!.quoi, xof: prochaine!.xof })}>Payer : {prochaine.quoi.toLowerCase()}</button>}
                  {recevable && <button type="button" className="trv-minibtn" onClick={() => setRecoit(recoit === c.id ? null : c.id)}>{recoit === c.id ? 'Fermer' : 'Recevoir et contrôler'}</button>}
                  {c.statut === 'brouillon' && <span className="trv-cen-petit">à envoyer depuis les Achats</span>}
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
        {recoit && bons.find((x) => x.id === recoit) && (
          <ReceptionControlee commande={bons.find((x) => x.id === recoit)!} lignes={lignesDe(lignes, recoit)} produits={produits} onFini={() => setRecoit(null)} />
        )}
      </Section>

      <Section titre="Les frais : l’estimé, puis le réel" droite={bonDesFrais ? <Button size="sm" variant="ghost" onClick={() => setPaie({ commande: bonDesFrais, quoi: 'Fret', xof: 0, nature: 'transport_international' })}>Payer un frais</Button> : undefined}>
        {fraisER.length === 0 ? <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun frais estimé ni payé.</span> : (
          <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 540 }}>
            <thead><tr><th>Nature</th><th className="n">Estimé</th><th className="n">Payé</th><th className="n">Écart</th><th /></tr></thead>
            <tbody>{fraisER.map((x) => {
              const ecart = x.reelXof - x.estimeXof;
              return (
                <tr key={x.nature}><td>{NATURES_FRAIS[x.nature]}</td><td className="n">{fmtMoney(x.estimeXof, currency)}</td><td className="n">{fmtMoney(x.reelXof, currency)}</td>
                  <td className="n" style={{ color: x.reelXof && ecart > 0 ? '#96412E' : undefined }}>{x.reelXof ? `${ecart > 0 ? '+' : ''}${fmtMoney(ecart, currency)}` : '—'}</td>
                  <td>{bonDesFrais && <button type="button" className="trv-minibtn" onClick={() => setPaie({ commande: bonDesFrais, quoi: NATURES_FRAIS[x.nature], xof: Math.max(0, x.estimeXof - x.reelXof), nature: x.nature })}>Payer</button>}</td></tr>
              );
            })}</tbody>
          </table></div>
        )}
        <span className="trv-cen-petit">Le scénario garde l’estimé du jour de l’approbation ; chaque paiement est une dépense liée au bon, dans sa catégorie.</span>
      </Section>

      <CoutAuReelDuScenario s={s} bons={bons} lignes={lignes} />

      {inter.length > 0 && <SuiviDeLEnvoi s={s} envoi={envoi} />}

      {paie && <PayerLeBon s={s} {...paie} onClose={() => setPaie(null)} />}
    </div>
  );
}

/* LE COÛT DE REVIENT AU RÉEL : l'estimé du jour du oui, le réel des frais
   payés, et ce que le stock en a déjà repris. Le recalcul se fait seul à
   chaque frais payé ; le bouton le relance (sans effet s'il n'y a rien de
   neuf : la valeur entrée de chaque ligne retient ce qui est corrigé). */
function CoutAuReelDuScenario({ s, bons, lignes }: { s: ScenarioAchat; bons: CommandeFournisseur[]; lignes: LigneCommande[] }) {
  const { currency } = useBranch();
  const [produits] = useProduitsStock();
  const reels: FraisReel[] = bons.flatMap((c) => (c.paiements ?? []).filter((p) => p.nature).map((p) => ({ nature: p.nature as NatureFrais, xof: p.xof, fournisseurId: c.fournisseurId })));
  const au = coutAuReel(s, reels);
  const paye = reels.length > 0;
  return (
    <Section titre="Le coût de revient au réel" droite={paye ? <Button size="sm" variant="ghost" onClick={() => { const r = recalculerAuReel(s.id, maintenant()); if (!r.ok) refus(r.erreur); else toast(r.dit, 8000); }}>Recalculer au réel</Button> : undefined}>
      {!paye ? <span className="mnd-muted" style={{ fontSize: 12.5 }}>Aucun frais réel payé encore : le coût de revient est celui estimé à l’approbation. Dès qu’une facture (fret, douane, transit…) est payée ci-dessus, son écart se répartit sur les lignes et le prix d’achat des fiches suit.</span> : (
        <>
          <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 760 }}>
            <thead><tr><th>Article</th><th className="n">Unités</th><th className="n">Estimé · l’unité</th><th className="n">Réel · l’unité</th><th className="n">Écart sur la ligne</th><th>Au stock</th></tr></thead>
            <tbody>{s.lignes.map((l) => {
              const c = au.lignes.find((x) => x.id === l.id);
              if (!c) return null;
              const bon = bons.find((b) => b.fournisseurId === l.fournisseurId);
              const bl = bon ? lignes.find((x) => x.commandeId === bon.id && x.produitId === l.produitId) : undefined;
              const fiche = produits.find((p) => p.id === l.produitId);
              const aJour = bl && c.parUniteReelXof != null && Math.abs((bl.coutRevientUnitaireXof ?? bl.prixAchatUnitaireXof) - c.parUniteReelXof) < 0.01;
              return (
                <tr key={l.id}>
                  <td>{l.libelle}</td>
                  <td className="n">{unitesDites(c.unites, l.uniteStock)}</td>
                  <td className="n">{parUniteDit(c.parUniteEstimeXof, l.uniteStock, currency)}</td>
                  <td className="n"><b style={{ fontWeight: 500 }}>{parUniteDit(c.parUniteReelXof, l.uniteStock, currency)}</b></td>
                  <td className="n" style={{ color: c.ecartXof > 0 ? '#96412E' : c.ecartXof < 0 ? '#4A6B52' : undefined }}>{c.ecartXof ? `${c.ecartXof > 0 ? '+' : ''}${fmtMoney(c.ecartXof, currency)}` : '—'}</td>
                  <td className="trv-cen-petit">{!bl ? '—' : aJour
                    ? (bl.quantiteRecue > 0 ? `corrigé ; la fiche est à ${parUniteDit(fiche?.prixAchatXof, l.uniteStock, currency)} en moyenne` : 'entrera au réel à la réception')
                    : 'à recalculer'}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
          <div className="trv-cen-ligne" style={{ marginTop: 6 }}><span>Estimé à l’approbation</span><span>{fmtMoney(au.estimeXof, currency)}</span></div>
          <div className="trv-cen-ligne"><span><b style={{ fontWeight: 500 }}>Au réel, frais payés compris</b></span><span><b style={{ fontWeight: 500 }}>{fmtMoney(au.reelXof, currency)}</b></span></div>
          <span className="trv-cen-petit">Un frais pas encore payé reste à son estimé. L’écart se répartit avec la règle de l’estimé (le fret au poids, l’assurance à la valeur…) ; un frais imprévu, à la valeur, sur les lignes du fournisseur qui l’a payé. Ce qui est déjà reçu corrige le prix moyen de la fiche sur ce qui est encore en rayon.{(s.auReel?.nonAbsorbeXof ?? 0) !== 0 ? ` ${fmtMoney(s.auReel!.nonAbsorbeXof, currency)} d’écart portaient sur des unités déjà parties : il n’a plus d’unité où se poser.` : ''}</span>
        </>
      )}
    </Section>
  );
}

function ReceptionControlee({ commande, lignes, produits, onFini }: { commande: CommandeFournisseur; lignes: LigneCommande[]; produits: ProduitStock[]; onFini: () => void }) {
  const [saisie, setSaisie] = useState<Record<string, { ok: string; ko: string }>>({});
  const reste = (l: LigneCommande) => Math.max(0, l.quantiteCommandee - l.quantiteRecue - (l.defectueux ?? 0));
  const ecrire = () => {
    let n = 0;
    for (const l of lignes) {
      const x = saisie[l.id] ?? { ok: String(reste(l)), ko: '0' };
      const ok = lit(x.ok); const ko = lit(x.ko);
      if (!(ok > 0) && !(ko > 0)) continue;
      const r = recevoirAvecControle(l, ok > 0 ? ok : 0, ko > 0 ? ko : 0, todayISO());
      if (!r.ok) { refus(r.erreur); return; }
      n++;
    }
    toast(n ? `Reçu sur ${commande.numero} : les conformes entrent au stock, au coût moyen.` : 'Rien à recevoir.');
    onFini();
  };
  return (
    <div className="trv-mag-bloc" style={{ marginTop: 10 }}>
      <div className="trv-mag-bloc__t">Recevoir {commande.numero} · ce qui est arrivé, et dans quel état</div>
      <div className="trv-mag-bloc__c">
        <div className="trv-cen-defile"><table className="trv-cen-table" style={{ minWidth: 560 }}>
          <thead><tr><th>Produit</th><th className="n">Attendu</th><th className="n">Conformes</th><th className="n">Abîmés ou faux</th></tr></thead>
          <tbody>{lignes.map((l) => {
            const p = produits.find((x) => x.id === l.produitId);
            const x = saisie[l.id] ?? { ok: String(reste(l)), ko: '0' };
            return (
              <tr key={l.id}><td>{p?.nom ?? '?'}<br /><span className="trv-cen-petit">{l.colis ? `${unitesDites(l.colis, l.uniteColis ?? 'colis')} · ` : ''}déjà reçu {l.quantiteRecue}{l.defectueux ? `, ${l.defectueux} écartés` : ''}</span></td>
                <td className="n">{unitesDites(reste(l), p?.unite ?? '')}</td>
                <td className="n"><Input inputMode="decimal" aria-label={`Conformes de ${p?.nom ?? ''}`} value={x.ok} style={{ width: 80 }} onChange={(e) => setSaisie((m) => ({ ...m, [l.id]: { ...x, ok: e.target.value } }))} /></td>
                <td className="n"><Input inputMode="decimal" aria-label={`Abîmés de ${p?.nom ?? ''}`} value={x.ko} style={{ width: 70 }} onChange={(e) => setSaisie((m) => ({ ...m, [l.id]: { ...x, ko: e.target.value } }))} /></td></tr>
            );
          })}</tbody>
        </table></div>
        <span className="trv-cen-petit">Seuls les conformes entrent au stock. Les autres se comptent sur la ligne : ils font la fiabilité lue du fournisseur, et ce qu’il reste à lui réclamer.</span>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}><Button variant="ghost" onClick={onFini}>Annuler</Button><Button onClick={ecrire}>Écrire la réception</Button></div>
      </div>
    </div>
  );
}

function PayerLeBon({ s, commande, quoi, xof, nature, onClose }: APayer & { s: ScenarioAchat; onClose: () => void }) {
  const { branch, currency } = useBranch();
  const moi = useStaff();
  const [caisses] = useCashboxes();
  const [categoriesDepense] = useStore(expenseCategoriesStore);
  const [commandes] = useCommandesAchat();
  const [fournisseurs] = useFournisseurs();
  const bons = commandes.filter((c) => c.scenarioId === s.id);
  const mesCaisses = caisses.filter((c) => c.branchId === branch.id && !c.archiveeLe);
  const [f, setF] = useState({
    bon: commande.id, quoi, montant: xof ? String(xof) : '', date: todayISO(),
    caisse: mesCaisses.find((c) => cashboxCurrency(c) === currency)?.name ?? '', nature: (nature ?? '') as NatureFrais | '',
    categorie: nature ? CATEGORIE_DU_FRAIS[nature] : categorieDuBon(s, commande), porteur: '', avancee: false, devise: '', montantDevise: '',
  });
  const payer = () => {
    const c = bons.find((x) => x.id === f.bon) ?? commande;
    const montant = lit(f.montant);
    const enDevise = lit(f.montantDevise);
    const fx = f.devise && enDevise > 0 && montant > 0 ? { code: f.devise, rate: Math.round((montant / enDevise) * 10000) / 10000, amount: enDevise } : undefined;
    const r = payerLeBon(c.id, {
      quoi: f.quoi.trim() || quoi, xof: montant, date: f.date, caisse: f.avancee ? '' : f.caisse, categorie: f.categorie,
      porteur: f.porteur, avancee: f.avancee, ...(fx ? { fx } : {}), ...(f.nature ? { nature: f.nature } : {}),
    }, { parNom: moi?.name ?? '', role: moi?.role });
    if (!r.ok) { refus(r.erreur); return; }
    toast(`Payé : une dépense « ${f.categorie} » liée à ${c.numero}.${r.dit ? ` ${r.dit}` : ''}`, r.dit ? 8000 : undefined);
    onClose();
  };
  return (
    <Modal title={f.nature ? 'Payer un frais.' : 'Payer le bon.'} onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="tr-grid tr-grid--2">
          <Field label="Le bon"><Select value={f.bon} onChange={(e) => setF({ ...f, bon: e.target.value })}>
            {bons.map((c) => <option key={c.id} value={c.id}>{c.numero} · {fournisseurs.find((x) => x.id === c.fournisseurId)?.nom ?? '?'}</option>)}
          </Select></Field>
          <Field label="Ce que l’on paie"><Input value={f.quoi} onChange={(e) => setF({ ...f, quoi: e.target.value })} /></Field>
        </div>
        {f.nature !== '' && (
          <Field label="Nature du frais"><Select value={f.nature} onChange={(e) => { const n = e.target.value as NatureFrais; setF({ ...f, nature: n, categorie: CATEGORIE_DU_FRAIS[n] }); }}>
            {(Object.keys(NATURES_FRAIS) as NatureFrais[]).map((k) => <option key={k} value={k}>{NATURES_FRAIS[k]}</option>)}
          </Select></Field>
        )}
        <div className="tr-grid tr-grid--2">
          <Field label="Montant (F)"><Input inputMode="decimal" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} /></Field>
          <Field label="Le jour"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        <div className="tr-grid tr-grid--2">
          <Field label="La caisse"><Select value={f.avancee ? '__avance' : f.caisse} onChange={(e) => setF({ ...f, avancee: e.target.value === '__avance', caisse: e.target.value === '__avance' ? '' : e.target.value })}>
            <option value="">Choisir…</option>{mesCaisses.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}<option value="__avance">Avancé de sa poche</option>
          </Select></Field>
          <Field label="Catégorie"><Select value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>
            {[...new Set([f.categorie, ...categoriesDepense.map((c) => c.name)])].map((n) => <option key={n} value={n}>{n}</option>)}
          </Select></Field>
        </div>
        <div className="tr-grid tr-grid--2">
          <Field label="Payé en devise (facultatif)"><Select value={f.devise} onChange={(e) => setF({ ...f, devise: e.target.value })}><option value="">Non, en francs</option>{DEVISES_OFFRE.filter((d) => d !== 'XOF').map((d) => <option key={d} value={d}>{d}</option>)}</Select></Field>
          {f.devise && <Field label={`Montant en ${f.devise}`}><Input inputMode="decimal" value={f.montantDevise} onChange={(e) => setF({ ...f, montantDevise: e.target.value })} /></Field>}
        </div>
        <Field label="Qui a payé (facultatif)"><Input value={f.porteur} onChange={(e) => setF({ ...f, porteur: e.target.value })} /></Field>
        <span className="trv-cen-petit">Une dépense naît, liée au bon et au fournisseur ; le tiroir bouge ce jour-là, jamais à la simulation.</span>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}><Button variant="ghost" onClick={onClose}>Annuler</Button><Button variant="copper" onClick={payer}>Payer{f.montant && lit(f.montant) > 0 ? ` ${fmtMoney(lit(f.montant), currency)}` : ''}</Button></div>
      </div>
    </Modal>
  );
}

function SuiviDeLEnvoi({ s, envoi }: { s: ScenarioAchat; envoi: EnvoiAchat | undefined }) {
  const { branch } = useBranch();
  const [etape, setEtape] = useState('');
  if (!envoi) {
    return (
      <Section titre="L’envoi international">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="mnd-muted" style={{ fontSize: 12.5 }}>Le suivi de l’envoi (transporteur, numéro, arrivée prévue, étapes) s’ouvre ici.</span>
          <Button size="sm" variant="ghost" onClick={() => { const r = poserEnvoi(branch.id, s.id, (s.envois ?? [])[0]?.nom ?? 'L’envoi international', (s.envois ?? [])[0]?.mode); if (!r.ok) refus(r.erreur); }}>Suivre l’envoi</Button>
        </div>
      </Section>
    );
  }
  const STATUTS: { v: EnvoiAchat['statut']; nom: string }[] = [{ v: 'prepare', nom: 'En préparation' }, { v: 'parti', nom: 'Parti' }, { v: 'arrive', nom: 'Arrivé' }];
  return (
    <Section titre={`L’envoi : ${envoi.nom}`}>
      <div className="tr-grid tr-grid--2">
        <Field label="Mode"><CaseTexte valeur={envoi.mode ?? ''} ariaLabel="Mode" largeur={200} placeholder="Avion, bateau…" onValide={(v) => noterEnvoi(envoi.id, { mode: v || undefined })} /></Field>
        <Field label="Transporteur"><CaseTexte valeur={envoi.transporteur ?? ''} ariaLabel="Transporteur" largeur={200} onValide={(v) => noterEnvoi(envoi.id, { transporteur: v || undefined })} /></Field>
      </div>
      <div className="tr-grid tr-grid--2" style={{ marginTop: 8 }}>
        <Field label="Numéro de suivi"><CaseTexte valeur={envoi.suivi ?? ''} ariaLabel="Numéro de suivi" largeur={200} onValide={(v) => noterEnvoi(envoi.id, { suivi: v || undefined })} /></Field>
        <Field label="Arrivée prévue"><Input type="date" value={envoi.arriveePrevue ?? ''} onChange={(e) => noterEnvoi(envoi.id, { arriveePrevue: e.target.value || undefined })} /></Field>
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
        {STATUTS.map((st) => (
          <button key={st.v} type="button" className={`trv-cen-scenario${envoi.statut === st.v ? ' is-on' : ''}`} style={{ minWidth: 0 }}
            onClick={() => { if (envoi.statut !== st.v) noterEnvoi(envoi.id, { statut: st.v }, { date: todayISO(), texte: st.nom }); }}>{st.nom}</button>
        ))}
      </div>
      {envoi.etapes.length > 0 && <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>{envoi.etapes.map((e, i) => <div key={i} className="trv-cen-ligne"><span>{e.texte}</span><span>{e.date}</span></div>)}</div>}
      <div className="trv-cen-niveau" style={{ marginTop: 8 }}>
        <Input value={etape} placeholder="Une étape : au port de Cotonou, dédouané…" aria-label="Une étape de l’envoi" style={{ width: 300 }} onChange={(e) => setEtape(e.target.value)} />
        <Button size="sm" variant="ghost" onClick={() => { if (!etape.trim()) return; noterEnvoi(envoi.id, {}, { date: todayISO(), texte: etape }); setEtape(''); }}>Noter</Button>
      </div>
    </Section>
  );
}
