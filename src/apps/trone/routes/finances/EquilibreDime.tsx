import { useMemo, useState } from 'react';
import { Button, Field, Input, Select } from '../../../../ds/components';
import { useCoffre, type CoffreMovement } from '../../../../shared/finance';
import { usePrelevements, type Prelevement } from '../../../../shared/foyer';
import type { EquilibreDuDirigeant, OrdreDeRepartition } from '../../../../shared/equilibre-du-dirigeant-pur';
import {
  auCoffrePourLeMois, dimeArretee, estUneDime, estUneOffrande, etatDeLaDime, ETAT_DE_LA_DIME_DIT, idDeLaMiseDeCote, idDeLaSortieDuCoffre,
  idDuVersementDeLaDime, jourDeLArret, moisAcquitte, moisDit, moisPrecedent, sortieDuCoffre, verseePourLeMois, versementDeLaDime, type DimeGardee,
} from '../../../../shared/la-dime-pur';
import { monthTitle, todayISO } from './_shared';

/* ══ LA DÎME, DE L'ESTIMÉE À LA VERSÉE — 15 décembre 2026 (lot 2) ══════════
   Le panneau de Finances › L'équilibre, LE SOUVERAIN SEUL (l'écran le garde,
   0291 et 0040 le gardent au serveur). Les règles : shared/la-dime-pur.ts.
   Pour le mois choisi, une ligne par état (estimée, arrêtée, au Coffre,
   versée, reste) et le seul geste qui fait avancer : Arrêter, Mettre de côté
   au Coffre, Noter versée (paroisse, moyen, pièce). Chaque écriture a son
   identifiant du mois : la rejouer, ou toucher « Versée » sur WhatsApp
   après l'écran, ne compte jamais deux fois. Puis l'historique, et les
   offrandes, à part, jamais mêlées à la dîme. */

const MOYENS = ['Espèces', 'Mobile Money', 'Virement', 'Chèque'];

type Versement = { date: string; montant: string; paroisse: string; moyen: string; piece: string };

export function LaDime({ mk, moisCourant, ordre, taux, branchId, doc, setDoc, descendu, fmt, caisses, onMois }: {
  mk: string;
  moisCourant: string;
  /** L'ordre de répartition du mois choisi, sur les chiffres du jour. */
  ordre: OrdreDeRepartition;
  taux: number;
  branchId: string;
  doc: EquilibreDuDirigeant;
  setDoc: (f: (prev: EquilibreDuDirigeant) => EquilibreDuDirigeant) => void;
  descendu: boolean;
  fmt: (n: number) => string;
  /** Les caisses de la Maison d'où la mise de côté peut se prendre (ni foyer, ni hors bilan). */
  caisses: readonly string[];
  onMois: (mk: string) => void;
}) {
  const [coffre, setCoffre] = useCoffre();
  const [prelevements, setPrelevements] = usePrelevements();
  const dimes = (doc.dimes ?? []) as DimeGardee[];
  const dime = dimes.find((d) => d.mois === mk) ?? null;
  const auCoffre = auCoffrePourLeMois(coffre, branchId, mk);
  const verse = verseePourLeMois(prelevements, branchId, mk);
  const e = etatDeLaDime({ mois: mk, moisCourant, dime, auCoffreXof: auCoffre, verseXof: verse });
  const ligneDuMois = prelevements.find((p) => p.id === idDuVersementDeLaDime(branchId, mk));
  const aBouge = dime?.etat === 'arretee' && (dime.dimeXof !== ordre.dimeXof || dime.resultatReelXof !== ordre.resultatReelXof);
  const [caisse, setCaisse] = useState<string>('');
  const [ouvert, setOuvert] = useState<'versee' | 'piece' | null>(null);
  const [v, setV] = useState<Versement>({ date: todayISO(), montant: '', paroisse: '', moyen: '', piece: '' });

  /* ── LES GESTES ── */
  const arreter = () => {
    if (!descendu || mk >= moisCourant) return;
    setDoc((prev) => {
      const avant = ((prev.dimes ?? []) as DimeGardee[]).find((d) => d.mois === mk);
      const d = dimeArretee(avant, {
        mois: mk, resultatReelXof: ordre.resultatReelXof, dimeXof: ordre.dimeXof, taux, maintenant: new Date().toISOString(), par: 'direction', branchId,
      });
      return { ...prev, dimes: [...(prev.dimes ?? []).filter((x) => x.mois !== mk), d].sort((a, b) => a.mois.localeCompare(b.mois)) };
    });
  };

  /** METTRE DE CÔTÉ : la ligne du mois au Coffre, enveloppe « Dîme », grossie de
      ce qui manque. Nommer la caisse la débite (la règle du Coffre). */
  const mettreDeCote = () => {
    if (!descendu || !(e.aMettreDeCoteXof > 0)) return;
    const id = idDeLaMiseDeCote(branchId, mk);
    setCoffre((prev) => {
      const deja = prev.find((m) => m.id === id);
      const ligne: CoffreMovement = {
        id, branchId, kind: 'depot', amountXof: Math.round((deja?.amountXof ?? 0) + e.aMettreDeCoteXof), date: todayISO(),
        note: `Réserve · Dîme · ${moisDit(mk)}`, origine: 'reserve', enveloppe: 'dime',
        ...(caisse ? { cashbox: caisse } : deja?.cashbox ? { cashbox: deja.cashbox } : {}),
      };
      return [...prev.filter((m) => m.id !== id), ligne];
    });
  };

  const ouvreLeVersement = (mode: 'versee' | 'piece') => {
    const l = ligneDuMois?.dime;
    setV({
      date: mode === 'piece' && ligneDuMois ? ligneDuMois.date : todayISO(),
      montant: String(mode === 'piece' ? (ligneDuMois?.amountXof ?? 0) : e.resteXof),
      paroisse: l?.paroisse ?? doc.paroisse ?? '',
      moyen: l?.moyen ?? doc.moyen ?? MOYENS[0],
      piece: l?.piece ?? '',
    });
    setOuvert(mode);
  };

  /** NOTER VERSÉE (ou compléter la pièce) : la ligne « Dîme » du mois, puis la
      sortie du Coffre pour ce qu'il portait, pas plus. */
  const montantSaisi = Math.round(Number(v.montant.replace(/\s/g, '')));
  const montantValide = Number.isFinite(montantSaisi) && montantSaisi > 0;
  const noter = () => {
    if (!descendu || !ouvert || !montantValide) return;
    const mode = ouvert;
    const avant = ligneDuMois?.amountXof ?? 0;
    const total = mode === 'piece' ? montantSaisi : avant + montantSaisi;
    const ligne = versementDeLaDime({
      branchId, mois: mk, dimeXof: total, date: v.date || todayISO(),
      paroisse: v.paroisse, moyen: v.moyen, piece: v.piece, par: 'direction', le: new Date().toISOString(),
    });
    setPrelevements((prev) => [...prev.filter((p) => p.id !== ligne.id), ligne as Prelevement]);
    const dot = coffre.find((m) => m.id === idDeLaMiseDeCote(branchId, mk) && m.kind === 'depot');
    const sortie = sortieDuCoffre({ branchId, mois: mk, montantXof: Math.min(dot?.amountXof ?? 0, total), date: v.date || todayISO(), paroisse: v.paroisse });
    const idSortie = idDeLaSortieDuCoffre(branchId, mk);
    setCoffre((prev) => [...prev.filter((m) => m.id !== idSortie), ...(sortie ? [sortie as CoffreMovement] : [])]);
    setDoc((prev) => ({
      ...prev,
      ...(v.paroisse.trim() ? { paroisse: v.paroisse.trim().slice(0, 80) } : {}),
      ...(v.moyen.trim() ? { moyen: v.moyen.trim().slice(0, 80) } : {}),
    }));
    setOuvert(null);
  };

  /* ── L'HISTORIQUE : chaque mois gardé, et ce qui l'a acquitté. ── */
  const historique = useMemo(() => {
    const parMois = new Map<string, { dime?: DimeGardee; versements: Prelevement[] }>();
    for (const d of dimes) parMois.set(d.mois, { dime: d, versements: [] });
    for (const p of prelevements) {
      if (p.branchId !== branchId || !estUneDime(p)) continue;
      const m = moisAcquitte(p);
      const x = parMois.get(m) ?? { versements: [] };
      x.versements.push(p);
      parMois.set(m, x);
    }
    return [...parMois.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 24);
  }, [dimes, prelevements, branchId]);
  const annee = moisCourant.slice(0, 4);
  const verseeCetteAnnee = prelevements.filter((p) => p.branchId === branchId && estUneDime(p) && p.date.startsWith(annee)).reduce((s, p) => s + p.amountXof, 0);
  const offrandes = prelevements.filter((p) => p.branchId === branchId && estUneOffrande(p) && p.date.startsWith(annee)).sort((a, b) => b.date.localeCompare(a.date));
  const moisAvant = moisPrecedent(moisCourant);

  const ligneDEtat = (quoi: string, montant: number | null, etat: string) => (
    <tr><td>{quoi}</td><td className="eqd-num">{montant === null ? '' : fmt(montant)}</td><td>{etat}</td></tr>
  );

  return (
    <div className="eqd-bloc" data-dime-etat={e.etat}>
      <div className="eqd-table">
        <table>
          <thead><tr><th>{monthTitle(mk)}</th><th className="eqd-num">Montant</th><th>État</th></tr></thead>
          <tbody>
            {e.etat === 'en-cours' && ligneDEtat(`Estimée au fil du mois, ${taux} % du résultat réel`, ordre.dimeXof, 'Le mois court ; arrêtée le 1er au matin')}
            {e.etat === 'a-arreter' && ligneDEtat('Sur les chiffres du jour', ordre.dimeXof, dime ? 'Estimée, à arrêter' : 'Jamais estimée, à arrêter')}
            {dime?.etat === 'arretee' && ligneDEtat(
              `Arrêtée${dime.arreteePar === 'Grenat' ? ' par Grenat' : ''}, sur ${fmt(dime.resultatReelXof)} de résultat réel`,
              dime.dimeXof,
              dime.arreteeLe ? `Le ${jourDeLArret(dime.arreteeLe).slice(8, 10)}/${jourDeLArret(dime.arreteeLe).slice(5, 7)}` : 'Arrêtée',
            )}
            {dime?.etat === 'arretee' && dime.avant && ligneDEtat('L’arrêt d’avant', dime.avant.dimeXof, 'Remplacé')}
            {dime?.etat === 'arretee' && e.etat !== 'sans-dime' && ligneDEtat('Au Coffre, enveloppe Dîme', auCoffre, auCoffre > 0 ? 'Réservée' : 'Pas encore mise de côté')}
            {dime?.etat === 'arretee' && e.etat !== 'sans-dime' && ligneDEtat('Versée', verse, verse > 0 ? (ligneDuMois?.dime?.par === 'WhatsApp' ? 'Notée depuis WhatsApp' : 'Notée') : 'À verser')}
            {dime?.etat === 'arretee' && e.etat !== 'sans-dime' && ligneDEtat('Reste à verser', e.resteXof, ETAT_DE_LA_DIME_DIT[e.etat])}
            {e.etat === 'sans-dime' && ligneDEtat('Résultat nul ou négatif', 0, 'Sans dîme ; rien ne se reporte')}
          </tbody>
        </table>
      </div>

      {aBouge && (
        <p className="eqd-note">Les chiffres de {moisDit(mk)} ont bougé depuis l’arrêt : {fmt(ordre.dimeXof)} aujourd’hui, {fmt(dime?.dimeXof ?? 0)} arrêtée.</p>
      )}

      <div className="eqd-actes">
        {(e.etat === 'a-arreter' || aBouge) && (
          <Button size="sm" disabled={!descendu} onClick={arreter}>{aBouge ? 'Arrêter de nouveau' : `Arrêter à ${fmt(ordre.dimeXof)}`}</Button>
        )}
        {e.etat === 'arretee' && (
          <>
            <Field label="Prise sur">
              <Select value={caisse} onChange={(x) => setCaisse(x.target.value)} aria-label="La caisse d’où sort la mise de côté">
                <option value="">Aucune caisse (déjà de côté)</option>
                {caisses.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Button size="sm" disabled={!descendu} onClick={mettreDeCote}>Mettre de côté · {fmt(e.aMettreDeCoteXof)}</Button>
          </>
        )}
        {(e.etat === 'arretee' || e.etat === 'au-coffre') && (
          <Button size="sm" variant={e.etat === 'au-coffre' ? 'indigo' : 'ghost'} disabled={!descendu} onClick={() => ouvreLeVersement('versee')}>Noter versée</Button>
        )}
        {ligneDuMois && (
          <Button size="sm" variant="ghost" disabled={!descendu} onClick={() => ouvreLeVersement('piece')}>
            {ligneDuMois.dime?.piece ? 'Revoir la pièce' : 'Compléter la pièce'}
          </Button>
        )}
        {mk === moisCourant && moisAvant && (
          <button type="button" className="eqd-geste" onClick={() => onMois(moisAvant)}>Voir {moisDit(moisAvant)}</button>
        )}
      </div>

      {ouvert && (
        <div className="eqd-panneau">
          <div className="eqd-champs">
            <Field label="Date"><Input type="date" value={v.date} onChange={(x) => setV({ ...v, date: x.target.value })} /></Field>
            <Field label={ouvert === 'piece' ? 'Montant versé' : 'Montant'}>
              <Input inputMode="numeric" value={v.montant} onChange={(x) => setV({ ...v, montant: x.target.value })} aria-invalid={!montantValide} />
            </Field>
            <Field label="Paroisse"><Input value={v.paroisse} onChange={(x) => setV({ ...v, paroisse: x.target.value })} placeholder="La paroisse" /></Field>
            <Field label="Moyen">
              <Select value={v.moyen} onChange={(x) => setV({ ...v, moyen: x.target.value })}>
                {[...new Set([...MOYENS, v.moyen].filter(Boolean))].map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </Field>
            <Field label="Pièce"><Input value={v.piece} onChange={(x) => setV({ ...v, piece: x.target.value })} placeholder="N° du reçu" /></Field>
          </div>
          <div className="eqd-actes">
            <Button size="sm" disabled={!montantValide || !descendu} onClick={noter}>{ouvert === 'piece' ? 'Enregistrer' : 'Noter versée'}</Button>
            <Button size="sm" variant="ghost" onClick={() => setOuvert(null)}>Fermer</Button>
            <span className="eqd-note">Un prélèvement « Dîme », jamais une charge ; il sort de l’enveloppe du Coffre ce qu’elle porte.</span>
          </div>
        </div>
      )}

      <div className="eqd-table">
        <table>
          <thead><tr><th>Période</th><th className="eqd-num">Résultat réel</th><th className="eqd-num">Dîme</th><th>Versée</th><th>État</th></tr></thead>
          <tbody>
            {historique.length === 0 && <tr><td colSpan={5}>Aucun mois gardé encore.</td></tr>}
            {historique.map(([m, x]) => {
              const s = etatDeLaDime({ mois: m, moisCourant, dime: x.dime ?? null, auCoffreXof: auCoffrePourLeMois(coffre, branchId, m), verseXof: verseePourLeMois(x.versements, branchId, m) });
              const vu = x.versements[0];
              return (
                <tr key={m}>
                  <td><button type="button" className="eqd-lien" onClick={() => onMois(m)}><b>{monthTitle(m)}</b></button></td>
                  <td className="eqd-num">{x.dime ? fmt(x.dime.resultatReelXof) : ''}</td>
                  <td className="eqd-num">{x.dime ? fmt(x.dime.dimeXof) : ''}</td>
                  <td>{vu ? [`le ${vu.date.slice(8, 10)}/${vu.date.slice(5, 7)}`, vu.dime?.paroisse, vu.dime?.moyen, vu.dime?.piece ? 'pièce' : ''].filter(Boolean).join(' · ') : ''}</td>
                  <td>{ETAT_DE_LA_DIME_DIT[s.etat]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="eqd-note">Versé en {annee} : {fmt(verseeCetteAnnee)}. Un mois nul ou négatif ne porte pas de dîme ; rien ne se reporte. Le 1er au matin, Opale la rappelle sur votre WhatsApp avec un toucher « Versée ».</p>

      <div className="eqd-table">
        <table>
          <thead><tr><th>Offrandes, dons, intentions · {annee}</th><th className="eqd-num">Montant</th></tr></thead>
          <tbody>
            {offrandes.length === 0 && <tr><td colSpan={2}>Aucune. Un prélèvement au motif Offrande, Don ou Intention de messe s’inscrit ici, à part de la dîme.</td></tr>}
            {offrandes.slice(0, 6).map((p) => <tr key={p.id}><td>{p.date.slice(8, 10)}/{p.date.slice(5, 7)} · {p.motif}</td><td className="eqd-num">{fmt(p.amountXof)}</td></tr>)}
            {offrandes.length > 0 && <tr className="eqd-total"><td>Total {annee}</td><td className="eqd-num">{fmt(offrandes.reduce((s, p) => s + p.amountXof, 0))}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
