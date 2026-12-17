import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBranch } from '../../../../shared/branches';
import { useStaff as useMaFiche } from '../../../../shared/auth';
import { momentDuSalon } from '../../../../shared/calendrier';
import { rateToXof } from '../../../../shared/currency';
import { supabase } from '../../../../shared/supabase';
import {
  aValider, caisseDiscrete, cashboxCurrency, echeancesDeLEmprunt, expenseTotal, gardeToutSonPasse, invoiceReglements, soldeDuCoffre,
  useCoffre, useEmprunts, useExpenses, useDepensesComptees, useCredits, useEntreesHorsActivite,
} from '../../../../shared/finance';
import { useSettings } from '../../../../shared/settings';
import { useClotures } from '../../../../shared/caisse-du-soir';
import { lignesAvancees, soldesDesPorteurs, totalDuXof, useRemboursements } from '../../../../shared/avances';
import { useMouvementsCaisse } from '../../../../shared/foyer';
import { useEngagementsDuMois } from '../../../../shared/engagements-du-mois';
import { useEngagements, useVersementsEngagement } from '../../../../shared/engagements';
import { comptesAbonnement, usePlans, useSubscribers } from '../../../../shared/abonnements';
import { usePiecesDeLaMaison, useRdvsDeLaMaison } from '../../../../shared/essai';
import { estAReprogrammer } from '../../../../shared/a-reprogrammer-pur';
import { useLesEspeces } from '../../../../shared/tpe-de-poche';
import { CAISSE_MTN_COLLECTION } from '../../../../shared/collecte-mtn-pur';
import {
  ECRANS, estLeTiroirMtnCollection, pocheDuTiroir, positionDeLaMaison,
  type APart, type LectureDuCompte, type Poche, type Position, type TiroirLu,
} from '../../../../shared/position-de-la-maison-pur';
import { rapprochementMtn, type CollecteVue, type EnvoiVu, type RapprochementMtn } from '../../../../shared/rapprochement-mtn-pur';
import { etatDuRapprochement, lesCollectesDuRapprochement } from '../vente/caisse/ce-que-savait-la-fenetre-pur';
import {
  JOURS_DE_LA_REPARTITION, JOURS_DE_LA_TRESORERIE, entreesDesAbonnements, entreesDesRendezVous, horsDuTotal, jourPlus, repartitionDesEncaissements,
  sortieDesAvances, sortiesAValider, sortiesDeLaPaie, sortiesDesCharges, sortiesDesEmprunts, sortiesDesEngagements, tresorerieDes30Jours,
  type EcheanceVue, type Mouvement, type RunVu, type Tresorerie,
} from '../../../../shared/tresorerie-30-jours-pur';
import { apptDueXof, useBranchAppointments, useServicesById } from '../clients/_shared';
import { usePayrollRuns } from '../equipe/payroll';
import { useStaff as useLesFiches } from '../equipe/data';
import { useRegistreDesPaiements } from '../equipe/les-paiements';
import { lisChezMtn } from '../equipe/paie-par-mtn';
import { lisLeCompteDeCollecte } from './collecte-mtn';
import { monthKey, useRegistreEncaissements } from './_shared';
import { useCaisses, useCaissesOuvertes, coffreOuvert } from './tiroirs';

/* ══ LA TRÉSORERIE, CE QUE L'ÉCRAN LIT — 1er décembre 2026 ═════════════════
   Audit B8. Les règles vivent dans `shared/position-de-la-maison-pur`,
   `shared/rapprochement-mtn-pur` et `shared/tresorerie-30-jours-pur` ; ici,
   seulement les lectures, chacune par la porte de l'écran qui la tient déjà :
   les tiroirs par `useCaisses` (le solde que la carte des Caisses affiche),
   le coffre par `soldeDuCoffre`, les deux comptes MTN par les fonctions que
   la page MTN MoMo appelle (`collecte-mtn`, `paie-mtn`), le registre des
   règlements MTN et celui des envois (RLS direction), la paie par ses runs
   (le souverain seul les lit), les rendez-vous par les juges de la Maison
   (`apptDueXof`). Rien n'est écrit. */

const PAGE = 1000;
const PAGES_MAX = 20;

/** Une table du registre MTN, lue entière par pages (direction, RLS 0163 et 0200). */
async function litLeRegistre<T>(table: 'collectes_mtn' | 'paie_envois_mtn', colonnes: string, depuisIso?: string, colonneDate?: string): Promise<{ lignes: T[]; erreur?: string }> {
  if (!supabase) return { lignes: [], erreur: 'Le Trône n’est pas relié au serveur.' };
  const lignes: T[] = [];
  for (let p = 0; p < PAGES_MAX; p += 1) {
    let q = supabase.from(table).select(colonnes).eq('etat', 'recu');
    if (depuisIso && colonneDate) q = q.gte(colonneDate, depuisIso);
    const { data, error } = await q.range(p * PAGE, p * PAGE + PAGE - 1);
    if (error) return { lignes, erreur: 'Le registre MTN n’a pas pu être lu.' };
    lignes.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return { lignes };
}

export type DonneesDeLaTresorerie = {
  direction: boolean;
  souverain: boolean;
  aujourdhui: string;
  currency: string;
  position: Position;
  rapprochement: RapprochementMtn;
  tresorerie: Tresorerie;
  repartition: Partial<Record<Poche, number>>;
  /** Ce qui n'est pas dans la courbe, dit. */
  notes: string[];
  /** Les sorties d'une caisse hors du total : nommées, pas dans la courbe. */
  ecartes: Mouvement[];
  lectureMtn: { enCours: boolean; luLeMs: number | null; relire: () => void; erreurDuRegistre?: string };
};

export function useLaTresorerie(): DonneesDeLaTresorerie {
  const moi = useMaFiche();
  const direction = moi?.role === 'souverain' || moi?.role === 'gerant';
  const souverain = moi?.role === 'souverain';
  const { branch, currency } = useBranch();
  /* Le jour du salon, jamais celui du poste (`momentDuSalon`). */
  const aujourdhui = momentDuSalon().jour;
  const au = jourPlus(aujourdhui, JOURS_DE_LA_TRESORERIE - 1);
  const { branchBoxes, boxBalance, boxMoves, ouvertes } = useCaisses(monthKey(aujourdhui));
  const seance = useCaissesOuvertes();
  const [reglages] = useSettings();
  const [coffre] = useCoffre();
  const [clotures] = useClotures();
  const [toutesLesDepenses] = useExpenses();
  const depensesComptees = useDepensesComptees();
  const [remboursements] = useRemboursements();
  const [mouvementsDuFoyer] = useMouvementsCaisse();
  const [engagementsDuMois] = useEngagementsDuMois();
  const [dossiers] = useEngagements();
  const [versements] = useVersementsEngagement();
  const [emprunts] = useEmprunts();
  const [subs] = useSubscribers();
  const [plans] = usePlans();
  const [rdvsDeLaMaison] = useRdvsDeLaMaison();
  const [pieces] = usePiecesDeLaMaison();
  const appts = useBranchAppointments();
  const byId = useServicesById();
  const [runs] = usePayrollRuns();
  const [fiches] = useLesFiches();
  const [registreDesPaiements] = useRegistreDesPaiements();
  const registre = useRegistreEncaissements();
  const { lignes: especesDesTpe } = useLesEspeces(direction ? branch.id : '');

  /* ── LES DEUX COMPTES MTN, LUS CHEZ MTN (la direction seule) ── */
  const [collecte, setCollecte] = useState<LectureDuCompte | null>(null);
  const [paie, setPaie] = useState<LectureDuCompte | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [luLeMs, setLuLeMs] = useState<number | null>(null);
  const vivant = useRef(true);
  useEffect(() => () => { vivant.current = false; }, []);
  const relire = useCallback(() => {
    if (!direction) return;
    setEnCours(true);
    void Promise.all([lisLeCompteDeCollecte(), lisChezMtn([])]).then(([c, p]) => {
      if (!vivant.current) return;
      const ms = Date.now();
      setCollecte({ soldeXof: typeof c.soldeXof === 'number' ? c.soldeXof : null, luLeMs: ms, souci: c.souci ?? c.erreur ?? null });
      setPaie({ soldeXof: typeof p.soldeXof === 'number' ? p.soldeXof : null, luLeMs: ms, souci: p.erreur ?? null });
      setLuLeMs(ms);
      setEnCours(false);
    });
  }, [direction]);
  useEffect(() => { relire(); }, [relire]);

  /* ── LES REGISTRES MTN (tout ce qui a été reçu ; les envois du mois) ── */
  const [collectes, setCollectes] = useState<CollecteVue[]>([]);
  const [envois, setEnvois] = useState<EnvoiVu[]>([]);
  const [erreurDuRegistre, setErreurDuRegistre] = useState<string | undefined>();
  const debutDuMois = `${aujourdhui.slice(0, 7)}-01`;
  useEffect(() => {
    if (!direction) return;
    let ici = true;
    void (async () => {
      const [c, e] = await Promise.all([
        litLeRegistre<CollecteVue & { branch_id?: string | null; frais_ajoutes_xof?: number | null }>('collectes_mtn', 'reference,genre,etat,montant_xof,pourboire_xof,frais_xof,frais_ajoutes_xof,a_rapprocher,repondu_le,demande_le,branch_id'),
        /* Un jour de marge avant le 1er : le filtre fin se fait au jour de Cotonou. */
        litLeRegistre<EnvoiVu>('paie_envois_mtn', 'genre,etat,montant_xof,repondu_le,programme_le', new Date(Date.parse(`${debutDuMois}T00:00:00Z`) - 86_400_000).toISOString(), 'updated_at'),
      ]);
      if (!ici) return;
      setCollectes(c.lignes.filter((x) => !x.branch_id || x.branch_id === branch.id));
      setEnvois(e.lignes);
      setErreurDuRegistre(c.erreur ?? e.erreur);
    })();
    return () => { ici = false; };
  }, [direction, branch.id, debutDuMois, luLeMs]);

  /* ── L'EXCÉDENT MTN DÉJÀ TRANCHÉ (Portes, vague D, M5) : rendu (sa sortie
     `rendu-mtn-<réf>-sortie`) ou mis en avoir (`avoir-mtn-<réf>`) ; il est
     dans une caisse, plus à part. Lu sur les écritures mêmes, pas sur la
     colonne `rapprochee` (la trésorerie ne dépend pas de 0300). ── */
  const [horsActivite] = useEntreesHorsActivite();
  const [credits] = useCredits();
  const excedentsTranches = useMemo(() => {
    const s = new Set<string>();
    for (const m of horsActivite) { const x = /^rendu-mtn-(.+)-sortie$/.exec(m.id); if (x) s.add(x[1]); }
    for (const m of credits) { const x = /^avoir-mtn-(.+)$/.exec(m.id); if (x) s.add(x[1]); }
    return s;
  }, [horsActivite, credits]);

  /* ── LA POCHE D'UNE CAISSE NOMMÉE ── */
  const pocheDe = useCallback((nom: string): Poche | null => {
    if (!nom) return null;
    const b = branchBoxes.find((x) => x.name === nom);
    if (b && cashboxCurrency(b) !== currency) return null;
    return pocheDuTiroir({ nom, role: b?.role, sub: b?.sub });
  }, [branchBoxes, currency]);

  /* ── LA POSITION ── */
  const position = useMemo(() => {
    const dernierComptage = new Map<string, string>();
    for (const c of clotures) {
      if (c.branchId !== branch.id) continue;
      const d = String(c.date ?? '').slice(0, 10);
      if (d > (dernierComptage.get(c.cashbox) ?? '')) dernierComptage.set(c.cashbox, d);
    }
    const tiroirs: TiroirLu[] = branchBoxes.map((b) => {
      const moves = boxMoves(b.name).moves;
      return {
        id: b.id, nom: b.name, role: b.role, sub: b.sub, devise: cashboxCurrency(b), solde: boxBalance(b.name),
        discrete: caisseDiscrete(b), ouverte: ouvertes.has(b.id), horsBilan: !!b.horsBilan, ancienne: gardeToutSonPasse(b),
        ...(dernierComptage.get(b.name) ? { compteLe: dernierComptage.get(b.name) } : {}),
        ...(moves.length ? { dernierMouvement: moves[moves.length - 1].date.slice(0, 10) } : {}),
      };
    });
    const sesMouvements = coffre.filter((m) => m.branchId === branch.id);
    const aPart: APart[] = [];
    /* L'argent reçu par MTN que rien ne porte (`a_rapprocher`, 0200). Une
       collecte que la direction a rapprochée dans la vente (Portes, V7) : son
       versement `mtn-<référence>` est sur une pièce, le tiroir le porte ; seul
       ce qu'elle porte de plus que ce qui a été posé reste à part. */
    for (const c of collectes) {
      if (!c.a_rapprocher) continue;
      const rapp = etatDuRapprochement(c, pieces);
      if (rapp.rapprochee && rapp.resteXof <= 0) continue;
      if (rapp.rapprochee && excedentsTranches.has(String(c.reference).toLowerCase())) continue;
      aPart.push({
        cle: `mtn:${c.reference}`,
        libelle: rapp.rapprochee ? `Règlement MTN rapproché en partie (réf. ${c.reference.slice(0, 8)})` : `Règlement MTN à rapprocher (réf. ${c.reference.slice(0, 8)})`,
        montantXof: rapp.rapprochee ? rapp.resteXof : Number(c.montant_xof) || 0,
        jour: String(c.repondu_le ?? c.demande_le ?? '').slice(0, 10), genre: 'a-rapprocher', source: ECRANS.mtn,
      });
    }
    /* L'argent « à rapprocher » du registre des encaissements (la porte
       unique, audit A6 : un trop-perçu, un paiement sur aucune pièce). Le
       genre n'existe qu'une fois A6 en ligne ; avant, rien ne se lit ici. */
    for (const r of registre) {
      if ((r.kind as string) !== 'a-rapprocher') continue;
      aPart.push({ cle: `reg:${r.id}`, libelle: r.label, montantXof: r.amountXof, jour: r.date, genre: 'a-rapprocher', source: ECRANS.encaissements });
    }
    /* Les espèces qu'une employée doit encore remettre (TPE de poche, 0247). */
    for (const e of especesDesTpe) {
      if (e.statut !== 'a-remettre') continue;
      aPart.push({ cle: `tpe:${e.id}`, libelle: `Espèces à remettre, TPE de ${e.prenom || e.nom}`, montantXof: Number(e.montant_xof) || 0,
        jour: String(e.declare_le ?? '').slice(0, 10), genre: 'en-route', source: ECRANS.tpe });
    }
    return positionDeLaMaison({
      devise: currency,
      tiroirs,
      coffre: {
        solde: soldeDuCoffre(sesMouvements, reglages),
        ouvert: coffreOuvert(reglages.codeCoffreHash, seance),
        ...(sesMouvements.length ? { dernierMouvement: sesMouvements.map((m) => m.date.slice(0, 10)).sort().at(-1) } : {}),
      },
      mtnCollecte: direction ? (collecte ?? { soldeXof: null, luLeMs: null, souci: enCours ? 'Lecture chez MTN…' : null }) : null,
      mtnPaie: direction ? (paie ?? { soldeXof: null, luLeMs: null, souci: enCours ? 'Lecture chez MTN…' : null }) : null,
      aPart,
      maintenantMs: luLeMs ?? Date.now(),
    });
  }, [clotures, branch.id, branchBoxes, boxMoves, boxBalance, ouvertes, coffre, collectes, pieces, registre, especesDesTpe, currency, reglages, seance, direction, collecte, paie, enCours, luLeMs, excedentsTranches]);

  /* ── LE RAPPROCHEMENT MTN ── */
  const rapprochement = useMemo(() => {
    const tiroir = branchBoxes.find((b) => estLeTiroirMtnCollection(b.name));
    const moves = tiroir ? boxMoves(tiroir.name).moves : [];
    return rapprochementMtn({
      collecte,
      livre: tiroir ? { soldeXof: boxBalance(CAISSE_MTN_COLLECTION), ...(moves.length ? { dernierMouvement: moves[moves.length - 1].date.slice(0, 10) } : {}) } : null,
      /* Une collecte rapprochée par la direction se lit réglée : le tiroir la porte (contre-relecture V7, A3). */
      collectes: lesCollectesDuRapprochement(collectes, pieces), paie, envois, envoisDepuis: debutDuMois, maintenantMs: luLeMs ?? Date.now(),
    });
  }, [branchBoxes, boxMoves, boxBalance, collecte, collectes, pieces, paie, envois, debutDuMois, luLeMs]);

  /* ── LES MOUVEMENTS DES 30 JOURS ── */
  const { mouvements, repartition, notes } = useMemo(() => {
    const notes: string[] = [];
    /* Où arrive l'argent d'une cliente : les encaissements des 90 derniers jours. */
    const depuis = jourPlus(aujourdhui, -JOURS_DE_LA_REPARTITION);
    const encaisses: { poche: Poche | null; xof: number }[] = [];
    for (const i of pieces) {
      if (i.branchId !== branch.id || i.kind !== 'facture') continue;
      for (const p of invoiceReglements(i)) {
        const d = String(p.date ?? '').slice(0, 10);
        if (!p.cashbox || p.fx || p.method === 'Avoir' || p.method === 'Acompte' || d < depuis || d > aujourdhui) continue;
        encaisses.push({ poche: pocheDe(p.cashbox), xof: p.amountXof });
      }
    }
    const repartition = repartitionDesEncaissements(encaisses);

    /* Les rendez-vous posés, et les venues des douze derniers mois. */
    const ilYAUnAn = jourPlus(aujourdhui, -365);
    const passes = appts.filter((a) => a.date >= ilYAUnAn && a.date < aujourdhui);
    const rdvs = appts
      .filter((a) => a.status !== 'annulé' && a.status !== 'honoré' && a.date >= aujourdhui && a.date <= au)
      .map((a) => ({ date: a.date, duXof: apptDueXof(a, byId) }));
    const honneur = { honores: passes.filter((a) => a.status === 'honoré').length, annules: passes.filter((a) => a.status === 'annulé' && !estAReprogrammer(a)).length };

    /* Les échéances des abonnements, par le juge des abonnements. */
    const echeances: EcheanceVue[] = [];
    const comptes = comptesAbonnement({ subs: subs.filter((s) => s.branchId === branch.id), plans, appts: rdvsDeLaMaison, aujourdhui, invoices: pieces });
    for (const compte of comptes) {
      for (const c of compte.contrats) {
        if (c.etat === 'effacee') continue;
        const ech = c.releve.argent.echeances;
        for (const e of ech) echeances.push({ cle: c.sub.id, dueIso: e.dueIso, resteXof: e.resteXof, statut: e.statut, numero: e.numero, total: ech.length, formule: c.plan?.name ?? 'formule retirée' });
      }
    }

    /* La paie : le souverain seul lit les runs. */
    const parFiche = new Map(fiches.map((f) => [f.id, f]));
    const jours = registreDesPaiements?.jours ?? {};
    const paie = sortiesDeLaPaie({
      runs: souverain ? (runs as readonly RunVu[]) : null, branchId: branch.id,
      voieDe: (id) => parFiche.get(id)?.mobileMoney?.operateur,
      jourDuPrestataire: (cle) => jours[cle],
      du: aujourdhui, au,
    });
    if (paie.note) notes.push(paie.note);

    const reprises = new Set(engagementsDuMois.map((e) => e.reprisDe).filter((x): x is string => !!x));
    const recurrentes = depensesComptees.filter((d) => !!d.recurring);
    const charges = sortiesDesCharges({ engagements: engagementsDuMois, recurrentes, reprises, branchId: branch.id, pocheDe, du: aujourdhui, au });

    const echeancesDesEmprunts = sortiesDesEmprunts({
      emprunts: emprunts.map((e) => ({ id: e.id, branchId: e.branchId, preteur: e.preteur, nombre: e.nombre, cashbox: e.cashbox, echeances: echeancesDeLEmprunt(e) })),
      branchId: branch.id, pocheDe, du: aujourdhui, au,
    });
    const engagements = sortiesDesEngagements({
      dossiers, versements, branchId: branch.id, pocheDe, du: aujourdhui, au,
      enFrancs: (montant, devise) => montant * rateToXof(devise),
    });
    if (engagements.sansTaux) notes.push(`${engagements.sansTaux} versement${engagements.sansTaux > 1 ? 's' : ''} promis en devise sans taux connu : hors de la courbe.`);

    const enAttente = aValider(toutesLesDepenses, branch.id).filter((d) => !d.avancee).map((d) => ({ amountXof: expenseTotal(d), cashbox: d.cashbox }));
    const soldes = soldesDesPorteurs(lignesAvancees({ expenses: toutesLesDepenses, mouvements: mouvementsDuFoyer, branchId: branch.id }), remboursements, branch.id);

    const mouvements: Mouvement[] = [
      ...entreesDesRendezVous({ rdvs, honneur, du: aujourdhui, au, repartition }),
      ...entreesDesAbonnements({ echeances, du: aujourdhui, au, repartition }),
      ...paie.mouvements,
      ...charges,
      ...echeancesDesEmprunts,
      ...engagements.mouvements,
      ...sortiesAValider({ depenses: enAttente, pocheDe, du: aujourdhui }),
      ...sortieDesAvances({ resteXof: totalDuXof(soldes), personnes: soldes.filter((s) => s.resteXof > 0).length, du: aujourdhui }),
    ];
    return { mouvements, repartition, notes };
  }, [aujourdhui, au, pieces, branch.id, pocheDe, appts, byId, subs, plans, rdvsDeLaMaison, fiches, registreDesPaiements, souverain, runs,
    engagementsDuMois, depensesComptees, emprunts, dossiers, versements, toutesLesDepenses, mouvementsDuFoyer, remboursements]);

  /* ── LA TRÉSORERIE DES 30 JOURS, depuis la position du jour ── */
  /* Les caisses que la position compte : une sortie d'une autre caisse ne
     pèse pas sur la courbe (son argent n'est pas dans le départ). Le tiroir
     « MTN Collection » est compté par son compte lu chez MTN. */
  const comptees = position.lignes
    .filter((l) => l.cle.startsWith('caisse:') && (l.compte || (estLeTiroirMtnCollection(l.nom) && position.lignes.some((x) => x.cle === 'mtn-collecte' && x.compte))))
    .map((l) => l.nom);
  const departCle = JSON.stringify([position.totalXof, position.parPoche, comptees]);
  const { tresorerie, ecartes } = useMemo(() => {
    const garde = new Set(comptees);
    const { gardes, ecartes } = horsDuTotal(mouvements, (nom) => garde.has(nom));
    return { tresorerie: tresorerieDes30Jours({ aujourdhui, depart: { totalXof: position.totalXof, parPoche: position.parPoche }, mouvements: gardes }), ecartes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aujourdhui, departCle, mouvements]);

  return {
    direction, souverain, aujourdhui, currency, position, rapprochement, tresorerie, repartition, notes, ecartes,
    lectureMtn: { enCours, luLeMs, relire, ...(erreurDuRegistre ? { erreurDuRegistre } : {}) },
  };
}
