import { useEffect, useMemo, useState } from 'react';
import { Button, Field, Input, Select } from '../../../../ds/components';
import { useMaTete } from '../../../../shared/auth';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { expenseOccurrences, expenseTotal, useCoffre, useDepensesComptees, useExpenses, useToutesLesCaisses, type Expense } from '../../../../shared/finance';
import {
  partageDe, partageNormalise, prelevesDuMois, revenuPartageDuMois, useMotifsFoyer, usePartageConfigs, usePrelevements, type Prelevement,
} from '../../../../shared/foyer';
import { useEquilibre } from '../../../../shared/equilibre-du-dirigeant';
import {
  avancesPersonnelles, avecLaDime, avecLaRegle, besoinObserve, chargesReelles, cheminDuConfort, classementDe, classementTranche, CLE_DE_L_EQUILIBRE,
  dimeEstimee, estUnMiroir, idDuMiroir, ligneAClasser, moisClosAvant, moisDeLHorizon, motifObserveDuPrelevement, niveauDeSeparation, niveauxDesEnveloppes,
  ordreDeRepartition, partMaison, partMaisonRetenue, partSure, prevision, prisParLeFoyer, regleApprise, tauxDeLaDime,
  type BesoinObserve, type CaisseLue, type Classement, type ContexteDuClassement, type DepenseDuMois, type Destination, type LigneAClasser, type Niveau,
} from '../../../../shared/equilibre-du-dirigeant-pur';
import { auCoffrePourLeMois, estUneDime, etatDeLaDime, moisDit, moisPrecedent, verseePourLeMois } from '../../../../shared/la-dime-pur';
import { LaDime } from './EquilibreDime';
import { EnveloppesDuFoyer } from './EquilibreEnveloppes';
import { uid } from '../../../../shared/store';
import { documentDescendu, quandDocumentDescendu, quandTablePrete, tablePrete } from '../../../../shared/sync';
import { PageHead } from '../_ui';
import { MonthNav, monthKey, monthTitle, todayISO, useRegistreEncaissements } from './_shared';
import './finances.css';
import './equilibre.css';

/* ══ L'ÉQUILIBRE DU DIRIGEANT — 15 décembre 2026 ═══════════════════════════
   Cahier des charges de Yéman du 10 décembre 2026, maquette `public/maquette-
   l-equilibre-du-dirigeant.html` (section 3), six arbitrages tranchés le même
   jour, « construis » le 15. Finances › L'équilibre, LE SOUVERAIN SEUL
   (ROUTES_SOUVERAIN) : l'écran parle du foyer et d'un engagement spirituel.
   Il réunit en onglets Le foyer (Maison & Foyer) et Le compte courant
   (arbitrage 4).

   UN RELEVÉ, PAS UN RAPPORT : six chiffres, l'ordre de répartition en pont,
   une ligne par écart avec son geste. Les règles : `shared/equilibre-du-
   dirigeant-pur.ts` ; l'écran lit les registres par les portes qui existent
   (le revenu du Partage, les dépenses comptées, les prélèvements du foyer, le
   document de l'équilibre) et n'écrit que sur un geste de la direction :
   trancher un classement (et la règle qu'on en apprend), poser le taux de la
   dîme, retirer une règle. La dîme estimée du mois qui court s'inscrit au
   document quand elle change : c'est une lecture gardée, pas une décision. */

const NIVEAU_DIT: Record<Niveau, string> = { essentielle: 'Essentielle', equilibre: 'Équilibre', confort: 'Confort' };
const DESTINATION_DITE: Record<Destination, string> = { maison: 'la Maison', foyer: 'le foyer', mixte: 'mixte' };
const PROVENANCE_DITE = { maison: 'caisse de la Maison', perso: 'argent personnel', foyer: 'Caisse du foyer' } as const;

const ecartDit = (x: number, fmt: (n: number) => string): string => (x > 0 ? `+${fmt(x)}` : x < 0 ? `−${fmt(-x)}` : fmt(0));

/** Ce que dit un classement, en une ligne courte. */
const classementDit = (c: Classement): string => {
  const ou = c.destination === 'mixte'
    ? `mixte · ${(c.parts ?? []).map((p) => `${p.destination === 'maison' ? 'Maison' : 'foyer'} ${p.pct} %`).join(' · ')}`
    : `${DESTINATION_DITE[c.destination]}${c.motif ? ` · ${c.motif}` : ''}${c.sousMotif ? ` (${c.sousMotif})` : ''}`;
  return `${PROVENANCE_DITE[c.provenance]} · ${ou} · ${c.parQui} ${c.confiance} %`;
};

/* ── TOUT EST-IL DESCENDU ? ────────────────────────────────────────────────
   La dîme estimée s'écrit au document : jamais avant que le document, les
   pièces et les dépenses soient descendus. Écrire plus tôt, c'est écrire sur
   un document vide (les règles apprises perdues) ou une dîme de zéro. */
const TABLES_LUES = ['invoices', 'expenses', 'cashboxes', 'prelevements'] as const;
function useToutEstDescendu(): boolean {
  const lu = () => TABLES_LUES.every((t) => tablePrete(t)) && documentDescendu(CLE_DE_L_EQUILIBRE);
  const [pret, setPret] = useState(lu);
  useEffect(() => {
    if (pret) return undefined;
    let vivant = true;
    const relis = () => { if (vivant && lu()) setPret(true); };
    for (const t of TABLES_LUES) quandTablePrete(t, relis);
    void quandDocumentDescendu(CLE_DE_L_EQUILIBRE).then(relis);
    return () => { vivant = false; };
  }, [pret]);
  return pret;
}

/* ── LE BESOIN DU FOYER, OBSERVÉ sur des mois clos ─────────────────────────
   Les prélèvements (hors les miroirs, que la dépense compte déjà, et hors la
   dîme, réservée avant la rémunération), nommés : l'argent de poche de leur
   bénéficiaire (lot 2) ; et la part foyer retenue des dépenses classées. */
function besoinSur(mois: string[], o: { prelevements: readonly Prelevement[]; comptees: readonly Expense[]; branchId: string; ctx: ContexteDuClassement }): BesoinObserve {
  const lignes: { mois: string; motif?: string; amountXof: number }[] = [];
  for (const p of o.prelevements) {
    if (p.branchId !== o.branchId || estUnMiroir(p.id) || estUneDime(p)) continue;
    const m = p.date.slice(0, 7);
    if (mois.includes(m)) lignes.push({ mois: m, motif: motifObserveDuPrelevement(p), amountXof: p.amountXof });
  }
  for (const e of o.comptees) {
    if (e.branchId !== o.branchId || e.stopped) continue;
    const c = classementDe(e, o.ctx);
    const part = 1 - partMaisonRetenue(c);
    if (part <= 0) continue;
    for (const m of mois) {
      const occ = expenseOccurrences(e, m);
      if (occ > 0) lignes.push({ mois: m, motif: c.motif, amountXof: expenseTotal(e) * occ * part });
    }
  }
  return besoinObserve(mois, lignes);
}

/* ── LE PANNEAU D'UNE LIGNE À RÉGLER ───────────────────────────────────── */
type Choix = { destination: Destination; motif: string; sousMotif: string; pctMaison: string };

function PanneauDeClassement({ ligne, motifs, onPoser, onJuste }: {
  ligne: LigneAClasser;
  motifs: readonly { name: string; subs: string[] }[];
  onPoser: (choix: Choix) => void;
  onJuste: () => void;
}) {
  const c = ligne.classement;
  const [choix, setChoix] = useState<Choix>({
    destination: c.destination,
    motif: c.motif ?? motifs[0]?.name ?? 'Divers',
    sousMotif: c.sousMotif ?? '',
    pctMaison: String((c.parts ?? []).find((p) => p.destination === 'maison')?.pct ?? 50),
  });
  const pct = Number(choix.pctMaison);
  const pctValide = Number.isInteger(pct) && pct >= 0 && pct <= 100;
  const sousMotifs = motifs.find((m) => m.name === choix.motif)?.subs ?? [];
  return (
    <div className="eqd-panneau">
      <div className="eqd-choix" role="group" aria-label="Où va vraiment cette dépense">
        {(['maison', 'foyer', 'mixte'] as Destination[]).map((d) => (
          <button key={d} type="button" aria-pressed={choix.destination === d} onClick={() => setChoix((x) => ({ ...x, destination: d }))}>
            {d === 'maison' ? 'La Maison' : d === 'foyer' ? 'Le foyer' : 'Mixte'}
          </button>
        ))}
      </div>
      {choix.destination !== 'maison' && (
        <div className="eqd-champs">
          <Field label="Motif du foyer">
            <Select value={choix.motif} onChange={(e) => setChoix((x) => ({ ...x, motif: e.target.value, sousMotif: '' }))}>
              {motifs.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
            </Select>
          </Field>
          <Field label="Détail">
            <Input list={`eqd-sous-${ligne.id}`} value={choix.sousMotif} onChange={(e) => setChoix((x) => ({ ...x, sousMotif: e.target.value }))} placeholder="Scolarité, Pharmacie…" />
            <datalist id={`eqd-sous-${ligne.id}`}>{sousMotifs.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          {choix.destination === 'mixte' && (
            <Field label="Part de la Maison, en %">
              <Input inputMode="numeric" value={choix.pctMaison} onChange={(e) => setChoix((x) => ({ ...x, pctMaison: e.target.value }))} aria-invalid={!pctValide} />
            </Field>
          )}
        </div>
      )}
      <div className="eqd-actes">
        <Button size="sm" disabled={choix.destination === 'mixte' && !pctValide} onClick={() => onPoser(choix)}>Poser</Button>
        <Button size="sm" variant="ghost" onClick={onJuste}>Tout est juste</Button>
        <span className="eqd-note">Proposé : {classementDit(c)}.</span>
      </div>
    </div>
  );
}

/* ── L'ÉCRAN ──────────────────────────────────────────────────────────── */
export default function Equilibre() {
  const { tete } = useMaTete();
  const souverain = tete?.role === 'souverain';
  const { branch, currency } = useBranch();
  const fmt = (n: number) => fmtMoney(n, currency);
  const aujourdhui = todayISO();
  const [mk, setMk] = useState(monthKey(aujourdhui));
  const moisEnCours = mk === monthKey(aujourdhui);

  /* Les lectures, par les portes qui existent. */
  const receipts = useRegistreEncaissements();
  const [configs] = usePartageConfigs();
  const cfg = partageDe(configs, branch.id);
  const parts = partageNormalise(cfg);
  const comptees = useDepensesComptees();
  const [, setExpenses] = useExpenses();
  const [toutesLesCaisses] = useToutesLesCaisses();
  const [prelevements, setPrelevements] = usePrelevements();
  const [motifs] = useMotifsFoyer();
  const [coffre] = useCoffre();
  const [doc, setDoc] = useEquilibre();
  const descendu = useToutEstDescendu();
  const [ouverte, setOuverte] = useState<string | null>(null);

  const caisses = useMemo<CaisseLue[]>(
    () => toutesLesCaisses.filter((c) => c.branchId === branch.id).map((c) => ({ name: c.name, ...(c.role ? { role: c.role } : {}), ...(c.horsBilan ? { horsBilan: true } : {}) })),
    [toutesLesCaisses, branch.id],
  );
  const ctx = useMemo<ContexteDuClassement>(
    () => ({ caisses, regles: doc.regles ?? [], maintenant: `${aujourdhui}T12:00:00.000Z` }),
    [caisses, doc.regles, aujourdhui],
  );
  const taux = tauxDeLaDime(doc);

  const encaisse = useMemo(() => revenuPartageDuMois(receipts, mk, cfg.debut), [receipts, mk, cfg.debut]);
  /* Chaque dépense du mois avec ce qu'elle pèse ce mois, comme `depensesDuMois`. */
  const duMois = useMemo<(DepenseDuMois & { e: Expense })[]>(
    () => comptees
      .filter((e) => e.branchId === branch.id && !e.stopped)
      .map((e) => ({ ...e, e, montantDuMoisXof: expenseTotal(e) * expenseOccurrences(e, mk) }))
      .filter((x) => x.montantDuMoisXof > 0),
    [comptees, branch.id, mk],
  );
  const prelsDuMois = useMemo(() => prelevesDuMois(prelevements, branch.id, mk, cfg.debut), [prelevements, branch.id, mk, cfg.debut]);

  const charges = useMemo(() => chargesReelles(duMois, ctx), [duMois, ctx]);
  const pris = useMemo(() => prisParLeFoyer(duMois, prelsDuMois, ctx), [duMois, prelsDuMois, ctx]);
  const separation = useMemo(() => niveauDeSeparation(duMois, prelsDuMois, ctx), [duMois, prelsDuMois, ctx]);
  const avances = useMemo(() => avancesPersonnelles(duMois, ctx), [duMois, ctx]);
  const aRegler = useMemo(
    () => duMois.map((x) => ligneAClasser({ ...x, montantXof: x.montantDuMoisXof }, ctx)).filter((l): l is LigneAClasser => l !== null),
    [duMois, ctx],
  );
  const ordre = useMemo(
    () => ordreDeRepartition({ encaisseXof: encaisse, chargesReellesXof: charges, tauxDime: taux, pctReinvest: parts.reinvest, pctReserve: parts.reserve }),
    [encaisse, charges, taux, parts.reinvest, parts.reserve],
  );

  /* LE BESOIN DU FOYER, OBSERVÉ sur les trois mois clos (`besoinSur`). */
  const besoin = useMemo(() => besoinSur(moisClosAvant(mk, 3), { prelevements, comptees, branchId: branch.id, ctx }), [mk, prelevements, comptees, branch.id, ctx]);

  /* ── LOT 2 · LA PRÉVISION, lue depuis aujourd'hui : les trois mois clos
     avant le mois qui court, leur soutenable et leur dîme ; le besoin des
     enveloppes réglées (sinon l'observé). ── */
  const moisDuJour = monthKey(aujourdhui);
  const besoinDuJour = useMemo(() => besoinSur(moisClosAvant(moisDuJour, 3), { prelevements, comptees, branchId: branch.id, ctx }), [moisDuJour, prelevements, comptees, branch.id, ctx]);
  const passes = useMemo(() => moisClosAvant(moisDuJour, 3).map((m) => {
    const deps = comptees
      .filter((e) => e.branchId === branch.id && !e.stopped)
      .map((e) => ({ ...e, montantDuMoisXof: expenseTotal(e) * expenseOccurrences(e, m) }))
      .filter((x) => x.montantDuMoisXof > 0);
    const enc = revenuPartageDuMois(receipts, m, cfg.debut);
    const o = ordreDeRepartition({ encaisseXof: enc, chargesReellesXof: chargesReelles(deps, ctx), tauxDime: taux, pctReinvest: parts.reinvest, pctReserve: parts.reserve });
    return { mois: m, lu: enc > 0, ordre: o, sure: partSure(deps, ctx) };
  }), [moisDuJour, comptees, branch.id, receipts, cfg.debut, ctx, taux, parts.reinvest, parts.reserve]);
  const enveloppes = useMemo(() => doc.enveloppes ?? [], [doc.enveloppes]);
  const niveauxPrevus = useMemo(() => (enveloppes.length > 0 ? niveauxDesEnveloppes(enveloppes) : null), [enveloppes]);
  const prevue = useMemo(() => {
    const lus = passes.filter((x) => x.lu);
    const moyenne = (f: (x: (typeof lus)[number]) => number) => (lus.length ? Math.round(lus.reduce((s, x) => s + f(x), 0) / lus.length) : 0);
    return prevision({
      depart: moisDeLHorizon(moisDuJour, 2)[1] ?? moisDuJour,
      besoinParMoisXof: niveauxPrevus ? niveauxPrevus.equilibreXof : besoinDuJour.equilibreXof,
      enveloppes,
      soutenableParMoisXof: moyenne((x) => x.ordre.soutenableXof),
      dimeParMoisXof: moyenne((x) => x.ordre.dimeXof),
      moisLus: lus.length,
      partSure: lus.length ? lus.reduce((s, x) => s + x.sure, 0) / lus.length : 1,
    });
  }, [passes, moisDuJour, niveauxPrevus, besoinDuJour.equilibreXof, enveloppes]);

  /* LA DÎME DU MOIS CLOS, à régler : à arrêter, à mettre de côté, à verser. */
  const moisClos = moisPrecedent(moisDuJour);
  const dimeClose = useMemo(() => etatDeLaDime({
    mois: moisClos, moisCourant: moisDuJour, dime: (doc.dimes ?? []).find((d) => d.mois === moisClos) ?? null,
    auCoffreXof: auCoffrePourLeMois(coffre, branch.id, moisClos), verseXof: verseePourLeMois(prelevements, branch.id, moisClos),
  }), [moisClos, moisDuJour, doc.dimes, coffre, branch.id, prelevements]);
  const dimeARegler = dimeClose.etat === 'a-arreter' || dimeClose.etat === 'arretee' || dimeClose.etat === 'au-coffre';
  const sure = useMemo(() => Math.round(partSure(duMois, ctx) * 100), [duMois, ctx]);

  /* LA DÎME ESTIMÉE DU MOIS QUI COURT, gardée au document quand elle change ;
     rien pour un mois passé (il s'arrête à la clôture, lot 2). */
  const dimeDuMois = doc.dimes?.find((d) => d.mois === mk);
  useEffect(() => {
    if (!souverain || !moisEnCours || !descendu) return;
    const d = { ...dimeEstimee(mk, ordre.resultatReelXof, taux, new Date().toISOString(), 'direction'), branchId: branch.id };
    if (dimeDuMois && dimeDuMois.etat === 'arretee') return;
    if (dimeDuMois && dimeDuMois.dimeXof === d.dimeXof && dimeDuMois.resultatReelXof === d.resultatReelXof && dimeDuMois.taux === d.taux && dimeDuMois.branchId === d.branchId) return;
    setDoc((prev) => ({ ...prev, dimes: avecLaDime(prev.dimes ?? [], d) }));
  }, [souverain, moisEnCours, descendu, mk, ordre.resultatReelXof, taux, dimeDuMois, setDoc, branch.id]);

  const [tauxSaisi, setTauxSaisi] = useState<string | null>(null);
  const poseLeTaux = () => {
    if (tauxSaisi === null || !descendu) return;
    const t = Number(tauxSaisi.replace(',', '.'));
    if (Number.isFinite(t) && t >= 0 && t <= 100) setDoc((prev) => ({ ...prev, tauxDime: t }));
    setTauxSaisi(null);
  };

  /* ── LES GESTES : trancher un classement ── */
  const ecrisLeClassement = (ligne: LigneAClasser, c: Classement) => {
    const x = duMois.find((d) => d.id === ligne.id);
    if (!x || !descendu) return;
    const e = x.e;
    const partFoyer = 1 - partMaison(c);
    setExpenses((prev) => prev.map((d) => (d.id === e.id
      /* « Hors Maison » suit le classement : vrai pour le foyer entier, retiré
         pour la Maison et pour une part (la part Maison reste une charge). */
      ? { ...d, classement: c, ...(c.destination === 'foyer' ? { horsMaison: true } : d.horsMaison ? { horsMaison: false } : {}) }
      : d)));
    /* Un prélèvement du foyer par dépense classée, idempotent : le même id
       se remplace, et disparaît si la direction rend tout à la Maison. C'est
       un MIROIR (`idDuMiroir`) : les chiffres d'ici le sautent. */
    const idPlv = idDuMiroir(e.id);
    setPrelevements((prev) => {
      const sans = prev.filter((p) => p.id !== idPlv);
      if (partFoyer <= 0) return sans;
      return [...sans, {
        id: idPlv, branchId: branch.id, date: e.date, beneficiaire: 'Foyer',
        motif: c.motif ?? 'Divers', ...(c.sousMotif ? { sousMotif: c.sousMotif } : {}),
        note: e.label, amountXof: Math.round(expenseTotal(e) * partFoyer), provenance: c.provenance,
      }];
    });
    const r = regleApprise(e.label, c, `reg-${uid()}`);
    if (r) setDoc((prev) => ({ ...prev, regles: avecLaRegle(prev.regles ?? [], r) }));
    setOuverte(null);
  };
  const poser = (ligne: LigneAClasser, choix: Choix) => {
    const avant = ligne.classement;
    const pct = Math.round(Number(choix.pctMaison));
    const c = classementTranche(avant, choix.destination === 'mixte'
      ? { destination: 'mixte', motif: choix.motif, parts: [{ destination: 'maison', pct }, { destination: 'foyer', pct: 100 - pct, motif: choix.motif }] }
      : choix.destination === 'foyer'
        ? { destination: 'foyer', motif: choix.motif, ...(choix.sousMotif.trim() ? { sousMotif: choix.sousMotif.trim() } : {}) }
        : { destination: 'maison' }, new Date().toISOString());
    ecrisLeClassement(ligne, c);
  };
  const toutEstJuste = (ligne: LigneAClasser) => {
    const a = ligne.classement;
    const c = classementTranche(a, {
      provenance: a.provenance, destination: a.destination,
      ...(a.motif ? { motif: a.motif } : {}), ...(a.sousMotif ? { sousMotif: a.sousMotif } : {}), ...(a.parts ? { parts: a.parts } : {}),
    }, new Date().toISOString());
    ecrisLeClassement(ligne, c);
  };

  if (!souverain) {
    return (
      <div className="mnd-rise">
        <PageHead eyebrow="Finances · l’équilibre" title="L’équilibre." />
        <p style={{ fontSize: 14, color: 'var(--ink-soft)' }}>Cette page est réservée au souverain.</p>
      </div>
    );
  }

  /* Les quatre niveaux : les enveloppes réglées, sinon l'observé. */
  const base = niveauxPrevus ?? besoin;
  const niveaux: { niveau: Niveau; xof: number }[] = [
    { niveau: 'essentielle', xof: base.essentielleXof },
    { niveau: 'equilibre', xof: base.equilibreXof },
    { niveau: 'confort', xof: base.confortXof },
  ];
  const chemin = base.confortXof > ordre.soutenableXof
    ? cheminDuConfort({ manqueXof: base.confortXof - ordre.soutenableXof, encaisseXof: ordre.encaisseXof, chargesXof: ordre.chargesReellesXof, repereCharges: cfg.pctCharges })
    : null;
  const motifsLus = motifs.map((m) => ({ name: m.name, subs: m.subs }));
  const caissesDeLaMaison = caisses.filter((c) => c.role !== 'foyer' && !c.horsBilan).map((c) => c.name);

  return (
    <div className="mnd-rise eqd">
      <PageHead
        eyebrow="Finances · l’équilibre"
        title="L’équilibre."
        sub="D’où vient l’argent, où il va vraiment, et ce que la Maison peut verser."
        actions={<MonthNav month={mk} onChange={setMk} />}
      />

      {/* ① LE STATUT ET LES SIX CHIFFRES */}
      <section className="eqd-tete" aria-label="Le relevé du mois">
        <div className="eqd-statut">
          <b>{monthTitle(mk)} · {moisEnCours ? 'en cours' : 'passé'}</b>
          <span className="eqd-pastille">{separation === null ? 'Séparation · à lire' : `Séparation ${separation} %`}</span>
          <span>{descendu ? 'Phase 1 · Observation' : 'Lecture des registres…'}</span>
          <span data-sure={sure}>Destination sûre {sure} %</span>
          <span data-a-classer={aRegler.length}>{aRegler.length === 0 ? 'Rien à classer' : `${aRegler.length} écriture${aRegler.length > 1 ? 's' : ''} à classer`}</span>
        </div>
        <div className="eqd-tuiles">
          <div className="eqd-tuile"><small>Encaissé</small><b>{fmt(ordre.encaisseXof)}</b></div>
          <div className="eqd-tuile"><small>Charges réelles</small><b>{fmt(ordre.chargesReellesXof)}</b></div>
          <div className="eqd-tuile"><small>Résultat réel</small><b>{fmt(ordre.resultatReelXof)}</b></div>
          <div className="eqd-tuile"><small>Dîme · {taux} %</small><b>{fmt(ordre.dimeXof)}</b></div>
          <div className="eqd-tuile"><small>Pris par le foyer</small><b>{fmt(pris)}</b></div>
          <div className="eqd-tuile eqd-tuile--vive"><small>Soutenable</small><b data-soutenable={ordre.soutenableXof}>{fmt(ordre.soutenableXof)}</b></div>
        </div>
      </section>

      <div className="eqd-deux">
        {/* ② L'ORDRE DE RÉPARTITION */}
        <section className="trf-panel eqd-bloc" aria-label="L’ordre de répartition">
          <div className="trf-panel__title">L’ordre de répartition</div>
          <div className="eqd-pont">
            <div className="eqd-pont__r"><i /><span>Encaissé du mois</span><span className="eqd-m">{fmt(ordre.encaisseXof)}</span></div>
            <div className="eqd-pont__r"><i>−</i><span>Charges réelles de la Maison</span><span className="eqd-m">{fmt(ordre.chargesReellesXof)}</span></div>
            <div className="eqd-pont__r eqd-pont__r--somme"><i>=</i><span>Résultat réel</span><span className="eqd-m">{fmt(ordre.resultatReelXof)}</span></div>
            <div className="eqd-pont__r"><i>−</i><span>Dîme, {taux} % du résultat réel</span><span className="eqd-m">{fmt(ordre.dimeXof)}</span></div>
            <div className="eqd-pont__r eqd-pont__r--somme"><i>=</i><span>Solde à répartir</span><span className="eqd-m">{fmt(ordre.soldeARepartirXof)}</span></div>
            <div className="eqd-pont__r"><i>−</i><span>Réinvestissement, La Cour ({parts.reinvest} %)</span><span className="eqd-m">{fmt(ordre.courXof)}</span></div>
            <div className="eqd-pont__r"><i>−</i><span>Réserve fiscale et imprévus, Le Grenier ({parts.reserve} %)</span><span className="eqd-m">{fmt(ordre.grenierXof)}</span></div>
            <div className="eqd-pont__r eqd-pont__r--somme"><i>=</i><span>Rémunération soutenable</span><span className="eqd-m">{fmt(ordre.soutenableXof)}</span></div>
          </div>
          <p className="eqd-note">Pris par le foyer ce mois : {fmt(pris)} · {ecartDit(ordre.soutenableXof - pris, fmt)} face au soutenable.</p>
        </section>

        {/* ③ À RÉGLER */}
        <section className="trf-panel eqd-bloc" aria-label="À régler">
          <div className="trf-panel__title">À régler · {aRegler.length + (avances > 0 ? 1 : 0) + (dimeARegler ? 1 : 0)}</div>
          {aRegler.length === 0 && avances === 0 && !dimeARegler && <p className="eqd-note">Rien à régler : chaque écriture du mois sait d’où elle vient et où elle va.</p>}
          <div className="eqd-lignes">
            {dimeARegler && (
              <div className="eqd-ligne" data-dime-a-regler={dimeClose.etat}>
                <span className="eqd-ligne__quoi">
                  <b>La dîme de {moisDit(moisClos)}</b>
                  <small>{dimeClose.etat === 'a-arreter' ? 'à arrêter sur les chiffres du mois' : dimeClose.etat === 'arretee' ? 'arrêtée, à mettre de côté au Coffre' : 'au Coffre, à verser'}</small>
                </span>
                <span className="eqd-ligne__montant">{dimeClose.etat === 'a-arreter' ? '' : fmt(dimeClose.resteXof)}</span>
                <button type="button" className="eqd-geste" onClick={() => setMk(moisClos)}>
                  {dimeClose.etat === 'a-arreter' ? 'Arrêter' : dimeClose.etat === 'arretee' ? 'Mettre de côté' : 'Verser'}
                </button>
              </div>
            )}
            {aRegler.map((l) => {
              const x = duMois.find((d) => d.id === l.id);
              return (
                <div key={l.id} className="eqd-ligne">
                  <span className="eqd-ligne__quoi">
                    <b>{x?.label || x?.category || 'Sans libellé'}</b>
                    <small>{x?.e.date} · {x?.cashbox || 'sans caisse'} · {classementDit(l.classement)}</small>
                  </span>
                  <span className="eqd-ligne__montant">{fmt(l.montantXof)}</span>
                  <button type="button" className="eqd-geste" aria-expanded={ouverte === l.id} onClick={() => setOuverte(ouverte === l.id ? null : l.id)}>{l.geste}</button>
                  {ouverte === l.id && (
                    <PanneauDeClassement key={`${l.id}-${l.classement.le}`} ligne={l} motifs={motifsLus} onPoser={(choix) => poser(l, choix)} onJuste={() => toutEstJuste(l)} />
                  )}
                </div>
              );
            })}
            {avances > 0 && (
              <div className="eqd-ligne">
                <span className="eqd-ligne__quoi"><b>Avances personnelles pour la Maison</b><small>payées de sa poche, à rembourser · le geste se fait aux Dépenses</small></span>
                <span className="eqd-ligne__montant">{fmt(avances)}</span>
                <span className="eqd-geste" aria-hidden="true">Rembourser</span>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="eqd-deux">
        {/* ④ LE BESOIN DU FOYER, OBSERVÉ */}
        <section className="trf-panel eqd-bloc" aria-label="Le besoin du foyer, observé">
          <div className="trf-panel__title">Le besoin du foyer, observé · {besoin.mois.length} mois clos</div>
          {besoin.parMotif.length === 0 ? (
            <p className="eqd-note">Rien d’observé encore : les mois clos nourriront ce tableau.</p>
          ) : (
            <div className="eqd-table">
              <table>
                <thead><tr><th>Motif</th><th>Niveau</th><th className="eqd-num">Par mois</th></tr></thead>
                <tbody>
                  {besoin.parMotif.map((m) => (
                    <tr key={m.motif}><td><b>{m.motif}</b></td><td>{NIVEAU_DIT[m.niveau]}</td><td className="eqd-num">{fmt(m.parMoisXof)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="eqd-table">
            <table>
              <thead><tr><th>Niveau</th><th className="eqd-num">Besoin par mois</th><th className="eqd-num">Face au soutenable</th></tr></thead>
              <tbody>
                {niveaux.map((n) => (
                  <tr key={n.niveau}>
                    <td><b>{NIVEAU_DIT[n.niveau]}</b></td>
                    <td className="eqd-num">{fmt(n.xof)}</td>
                    <td className={`eqd-num ${ordre.soutenableXof - n.xof < 0 ? 'eqd-moins' : 'eqd-plus'}`}>{ecartDit(ordre.soutenableXof - n.xof, fmt)}</td>
                  </tr>
                ))}
                <tr className="eqd-total"><td>Soutenable</td><td className="eqd-num">{fmt(ordre.soutenableXof)}</td><td /></tr>
              </tbody>
            </table>
          </div>
          <p className="eqd-note">{niveauxPrevus ? 'Le besoin : les enveloppes réglées, ci-dessous.' : `Le besoin : l’observé sur ${besoin.mois.length} mois clos, tant qu’aucune enveloppe n’est réglée.`}</p>
          {chemin && (
            <p className="eqd-note" data-chemin={chemin.manqueXof}>
              Le confort manque de {fmt(chemin.manqueXof)}.
              {chemin.chargesPct !== null && chemin.rendXof > 0
                ? ` Les charges pèsent ${chemin.chargesPct} % de l’encaissé, pour un repère de ${chemin.repere} % : les y ramener rendrait ${fmt(chemin.rendXof)} par mois.`
                : ' Les charges tiennent leur repère : le chemin passe par l’encaissé.'}
            </p>
          )}
        </section>

        {/* ⑤ LA DÎME : le taux, puis sa vie, mois après mois (lot 2, EquilibreDime). */}
        <section className="trf-panel eqd-bloc" aria-label="La dîme">
          <div className="trf-panel__title">La dîme · réservée avant la rémunération</div>
          <div className="eqd-taux">
            <span>Taux</span>
            <Input inputMode="decimal" value={tauxSaisi ?? String(taux)} onChange={(e) => setTauxSaisi(e.target.value)} onBlur={poseLeTaux} onKeyDown={(e) => { if (e.key === 'Enter') poseLeTaux(); }} disabled={!descendu} aria-label="Taux de la dîme, en pour cent" />
            <span>% du résultat réel · un mois nul ou négatif n’en porte pas</span>
          </div>
          <LaDime mk={mk} moisCourant={moisDuJour} ordre={ordre} taux={taux} branchId={branch.id} doc={doc} setDoc={setDoc}
            descendu={descendu} fmt={fmt} caisses={caissesDeLaMaison} onMois={setMk} />
        </section>
      </div>

      <div className="eqd-deux">
        {/* ⑦ LES ENVELOPPES DU FOYER, MENSUALISÉES (lot 2, EquilibreEnveloppes). */}
        <section className="trf-panel eqd-bloc" aria-label="Les enveloppes du foyer">
          <div className="trf-panel__title">Les enveloppes du foyer, mensualisées · {enveloppes.length}</div>
          <EnveloppesDuFoyer doc={doc} setDoc={setDoc} descendu={descendu} besoin={besoinDuJour} fmt={fmt} />
        </section>

        {/* ⑧ LA PRÉVISION DU BESOIN DU FOYER (lot 2). */}
        <section className="trf-panel eqd-bloc" aria-label="La prévision du besoin du foyer">
          <div className="trf-panel__title">La prévision du besoin du foyer</div>
          <div className="eqd-table">
            <table>
              <thead><tr><th>Horizon</th><th className="eqd-num">Besoin</th><th className="eqd-num">Soutenable</th><th className="eqd-num">Écart</th><th className="eqd-num">Fiabilité</th><th>Ce qui pèse</th></tr></thead>
              <tbody>
                {prevue.map((h) => (
                  <tr key={h.cle} data-horizon={h.cle}>
                    <td><b>{h.dit}</b></td>
                    <td className="eqd-num">{fmt(h.besoinXof)}</td>
                    <td className="eqd-num">{fmt(h.soutenableXof)}</td>
                    <td className={`eqd-num ${h.ecartXof < 0 ? 'eqd-moins' : 'eqd-plus'}`}>{ecartDit(h.ecartXof, fmt)}</td>
                    <td className="eqd-num" data-fiabilite={h.fiabilite}>{h.fiabilite} %</td>
                    <td>{[...h.gros.slice(0, 2).map((g) => `${g.nom} ${fmt(g.montantXof)} en ${moisDit(g.mois).split(' ')[0]}`), `dîme ${fmt(h.dimeXof)} réservée`].join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="eqd-note">
            Lue sur {passes.filter((x) => x.lu).length} mois clos sur 3. La fiabilité tombe avec l’horizon et remonte à mesure que les mois se closent et se classent ;
            la dîme est dans le soutenable, jamais ajoutée après.
          </p>
        </section>
      </div>

      {/* ⑥ LES RÈGLES APPRISES */}
      <section className="trf-panel eqd-bloc" aria-label="Les règles apprises">
        <div className="trf-panel__title">Les règles apprises · {(doc.regles ?? []).length}</div>
        {(doc.regles ?? []).length === 0 && <p className="eqd-note">Aucune règle encore : chaque classement tranché vers le foyer ou mixte en apprend une.</p>}
        <div>
          {(doc.regles ?? []).map((r) => (
            <div key={r.id} className="eqd-regle">
              <span>
                <b>{r.mots.join(' · ')}</b>
                <small>{DESTINATION_DITE[r.destination]}{r.motif ? ` · ${r.motif}` : ''}{r.parts ? ` · ${r.parts.map((p) => `${p.destination === 'maison' ? 'Maison' : 'foyer'} ${p.pct} %`).join(', ')}` : ''}</small>
              </span>
              <Button size="sm" variant="ghost" disabled={!descendu} onClick={() => setDoc((prev) => ({ ...prev, regles: (prev.regles ?? []).filter((x) => x.id !== r.id) }))}>Retirer</Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
