import { createStore, useStore } from '../../../../shared/store';
import type { Origine } from './variables-du-mois';
import { bindCollection, bindDocument } from '../../../../shared/sync';
import type { Expense } from '../../../../shared/finance';
import type { NomMtnVu } from '../../../../shared/paie-par-mtn-pur';
import type {
  AccordDuPlafond, ConfirmationDeLaLigne, DepotDeLaLigne, FraisParEnvoi, PaieDu5DuRun, ValidationDeLaLigne,
} from '../../../../shared/paie-du-5-pur';

/* ═══════════════════════════════════════════════════════════════════════════
   Paie · moteur de calcul (règles béninoises) — LA SOURCE DE VÉRITÉ.

   La spec vise Postgres côté serveur ; Le Trône est une app cliente (Vite, sans
   serveur). Le calcul vit donc ici, en TypeScript, et CE module est la seule
   source de vérité : le run de paie ET le lien du bulletin s'en servent, aucun
   recalcul ailleurs. Montants en FCFA ENTIERS (jamais de flottant persisté).

   Barèmes et taux ne sont JAMAIS codés en dur dans le calcul : ils vivent dans
   `payrollParametersStore`, versionnés par date d'effet, éditables à l'écran
   « Paramètres de paie » — « à faire valider par votre comptable avant le premier
   run réel ». Les valeurs de départ ci-dessous viennent de la spec.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Une tranche du barème ITS. `upTo` = plafond mensuel FCFA ; null = au-delà. */
export type ItsBracket = { upTo: number | null; rate: number };

export type PayrollParameters = {
  /** Date d'effet (ISO AAAA-MM-JJ) — le run choisit la version applicable au mois. */
  effectiveFrom: string;
  cnssSalarialePct: number;          // pension, part salariale (départ 3,6 %)
  cnssPatronalePensionPct: number;   // pension, part patronale (départ 6,4 %)
  cnssPatronaleFamillePct: number;   // prestations familiales (départ 9 %)
  cnssPatronaleRisquePct: number;    // risques professionnels (1–4 % selon activité)
  /** LA CNSS S'ÉTEINT TANT QUE PERSONNE N'EST DÉCLARÉ. Retenir une cotisation
      sur un salaire qu'aucune caisse ne reçoit, c'est prélever pour rien : le
      bulletin annoncerait un net inférieur à ce que l'employé touche vraiment.
      Éteinte, les DEUX parts tombent à zéro — on ne déclare pas à moitié.
      ABSENT = ALLUMÉE : c'est l'état dans lequel le moteur est né, et une
      cotisation ne doit jamais disparaître par l'effet d'un champ manquant.
      Les taux, eux, restent saisis : les rallumer les retrouve intacts. */
  cnssActive?: boolean;
  /** L'ITS S'ÉTEINT SÉPARÉMENT. C'est un IMPÔT, pas une cotisation : rien ne
      lie son sort à celui de la CNSS, et confondre les deux dans un seul
      interrupteur ferait tomber l'un en croyant éteindre l'autre. Le barème
      reste saisi ; ABSENT = APPLIQUÉ, comme pour la CNSS. */
  itsActive?: boolean;
  /** Congés payés : jours ouvrables acquis par mois de service (référence Bénin : 2). */
  congesJoursParMois: number;
  its: ItsBracket[];                 // barème progressif ITS (mensuel)
  /** LE PLAFOND DES RETENUES DE PRÊT, en % du net du mois — 18 septembre
      2026, arbitrage de Yéman : « sur le net, fixé avec le comptable ».
      ABSENT = PAS ENCORE FIXÉ, et le Trône le dit au lieu d'en inventer un :
      le droit du travail encadre les retenues sur salaire, et le taux qui
      s'applique à la Maison n'est écrit nulle part ici. */
  plafondRetenuePretPct?: number;
  /** LES FRAIS D'ENVOI MOBILE MONEY, par envoi et par voie — 5 novembre
      2026, la paie du 5. « La Maison MND ne supporte pas les frais Momo » :
      ils sont retirés du montant envoyé et le bulletin les montre. Le tarif
      n'est pas connu : ABSENT = « à renseigner », et le montant envoyé reste
      le net. Zéro est un tarif renseigné. Voir `shared/paie-du-5-pur`. */
  fraisParEnvoiXof?: FraisParEnvoi;
};

/* Valeurs de départ (spec) — PROVISOIRES, à faire valider par le comptable. */
export const PAYROLL_PARAMETERS_SEED: PayrollParameters = {
  effectiveFrom: '2026-01-01',
  cnssSalarialePct: 3.6,
  cnssPatronalePensionPct: 6.4,
  cnssPatronaleFamillePct: 9,
  cnssPatronaleRisquePct: 2, // médiane de la fourchette 1–4, à préciser selon l'activité
  congesJoursParMois: 2,
  its: [
    { upTo: 60000, rate: 0 },
    { upTo: 150000, rate: 10 },
    { upTo: 250000, rate: 15 },
    { upTo: 500000, rate: 19 },
    { upTo: null, rate: 30 },
  ],
};

/* Garde-fou transversal du module. Toute valeur de magasin lue ici est censée
   être un TABLEAU, mais une clé localStorage héritée d'une forme antérieure, ou
   une ligne distante abîmée, peut renvoyer autre chose (objet, null, nombre).
   `.filter`/`.map`/`.reduce` casseraient alors la page (« v.filter is not a
   function »). On retombe systématiquement sur un tableau plutôt que de casser.
   Les hooks du module renvoient déjà des tableaux — mais on garde aussi les
   fonctions pures (runTotals, congeBalance, parametersFor) défensives, car elles
   reçoivent des valeurs de magasin directement. */
export const asArray = <T,>(v: T[]): T[] => (Array.isArray(v) ? v : []);

/* Le magasin porte l'historique des versions (au moins une). Doc singleton
   synchronisé — lecture/écriture réservées au personnel par la RLS `documents`. */
export const payrollParametersStore = createStore<PayrollParameters[]>('mnd_payroll_params', [PAYROLL_PARAMETERS_SEED]);
export const usePayrollParameters = (): [PayrollParameters[], typeof payrollParametersStore.set] => {
  const [v, set] = useStore(payrollParametersStore);
  return [normalizeParams(v), set];
};
bindDocument(payrollParametersStore, 'mnd_payroll_params');

/** Normalise la valeur du magasin en TABLEAU de versions. Le magasin porte un
    tableau, mais une ligne `documents` héritée d'une version antérieure du module
    a pu y stocker un OBJET seul (non tableau) — et cette table survit aux
    déploiements comme au reset localStorage. Sans cette normalisation, tout
    lecteur qui fait `.filter`/`.length` casse (« x.filter is not a function »). */
export function normalizeParams(v: unknown): PayrollParameters[] {
  if (Array.isArray(v)) return v as PayrollParameters[];
  if (v && typeof v === 'object' && 'cnssSalarialePct' in v) return [v as PayrollParameters];
  return [PAYROLL_PARAMETERS_SEED];
}

/* ── LES TAUX DE COMMISSION — barème par palier + produits ──────────
   Partagés (déplacés depuis Personnel) : le calcul détaillé `commissionDetaillee`
   (clients/_shared) s'en sert, et le tableau Personnel COMME le run de Paie
   passent désormais par lui — un seul moteur de commission, une seule vérité. */
export type CommRates = { fondation: number; elevation: number; souverainete: number; produits: number };
export const DEFAULT_COMM: CommRates = { fondation: 0, elevation: 0, souverainete: 0, produits: 0 };
export const commRatesStore = createStore<CommRates>('mnd_commission_rates', DEFAULT_COMM);
bindDocument(commRatesStore, 'mnd_commission_rates');
export const useCommRates = () => useStore(commRatesStore);

/** Un barème RÉELLEMENT exploitable par le calcul : sans tranches `its` ni taux
    numérique, `computePay` casserait (`p.its` non itérable). On l'exige avant de
    retourner une version — sinon on retombe sur la graine. */
const isPayrollParameters = (v: unknown): v is PayrollParameters =>
  !!v && typeof v === 'object'
  && typeof (v as PayrollParameters).cnssSalarialePct === 'number'
  && Array.isArray((v as PayrollParameters).its)
  && typeof (v as PayrollParameters).effectiveFrom === 'string';

/** La version applicable à un mois « AAAA-MM » : la plus récente dont la date
    d'effet précède ou égale le 1er du mois. GARANTIT un barème valide (ou la
    graine) — le calcul en aval ne peut donc jamais casser sur des barèmes abîmés. */
export function parametersFor(period: string, versions: PayrollParameters[] = payrollParametersStore.get()): PayrollParameters {
  const list = normalizeParams(versions).filter(isPayrollParameters);
  const firstOfMonth = `${period}-01`;
  const applicable = list
    .filter((v) => v.effectiveFrom <= firstOfMonth)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  return applicable ?? list[0] ?? PAYROLL_PARAMETERS_SEED;
}

/* ---------- Le calcul ---------- */
const round = Math.round; // FCFA entiers

/** Gains du mois d'un·e employé·e. Le brut = leur somme. */
export type PayGains = {
  base: number;         // salaire de base
  heuresSup: number;    // heures supplémentaires
  prime: number;        // primes du mois
  pourboires: number;   // part collectée à redistribuer
  commission: number;   // depuis les prestations encaissées, au taux du dossier
  indemnites: number;   // indemnités
};
export type PayDeductions = {
  avance: number;        // avances sur salaire du mois
  autresRetenues: number;// autres retenues libellées
  /** LE REMBOURSEMENT DE PRÊT, SUR SA PROPRE LIGNE — 18 septembre 2026.
      Il vivait dans « autres retenues » : le bulletin ne pouvait pas dire
      ce qui remboursait un prêt. ABSENT sur les runs d'avant, dont la
      retenue de prêt reste lue dans `autresRetenues` (inscrireLesRetenues). */
  retenuePret?: number;
  /** LA RETENUE DU COMPTE COURANT D'ASSOCIÉ — 27 septembre 2026 au soir. Ce
      que l'associé rend à la Maison par son bulletin, posé depuis le relevé
      (Finances → Compte courant) et lu à la création du run. Distinct du
      prêt : le bulletin le nomme, et le relevé le compte au règlement. */
  retenueCompteCourant?: number;
};

export type PayResult = {
  brut: number;
  cnssSalariale: number;   // part salariale (pension)
  its: number;             // impôt sur les traitements et salaires
  retenues: number;        // avances + autres
  net: number;             // net à payer
  cnssPatronale: number;   // part patronale (pension + famille + risque)
  coutEmployeur: number;   // brut + part patronale
};

/** ITS progressif par tranches, appliqué au BRUT (conforme au moteur de référence
    du bulletin : base 333 000 → 39 770). Chaque tranche taxe sa part du brut. */
export function computeIts(brut: number, brackets: ItsBracket[]): number {
  let tax = 0;
  let prev = 0;
  for (const b of brackets) {
    const ceiling = b.upTo ?? Infinity;
    if (brut > prev) tax += (Math.min(brut, ceiling) - prev) * (b.rate / 100);
    prev = ceiling;
    if (brut <= ceiling) break;
  }
  return round(tax);
}

/** La CNSS est-elle appliquée ? Absent = OUI (l'état d'origine du moteur). */
export const cnssEstActive = (p: PayrollParameters): boolean => p.cnssActive !== false;

/** Le taux salarial RÉELLEMENT appliqué — zéro quand la CNSS est éteinte.
    C'est ce taux-là que le bulletin doit recevoir, sinon la page refait le
    calcul avec 3,6 % et imprime un net que personne n'a versé. */
export const tauxCnssSalarial = (p: PayrollParameters): number =>
  cnssEstActive(p) ? p.cnssSalarialePct : 0;

/** L'ITS est-il appliqué ? Absent = OUI (l'état d'origine du moteur). */
export const itsEstActif = (p: PayrollParameters): boolean => p.itsActive !== false;

/** LA CLÉ DE LA CHARGE « SALAIRES » DANS LES DÉPENSES — une par personne et
    par mois. DEUX chemins l'écrivent : « Confirmer le règlement » (Personnel &
    paie) et le run marqué payé (Paie). Elle vit ICI, à un seul endroit : deux
    copies de cette formule auraient fini par diverger, et chaque divergence
    aurait compté un salaire deux fois dans le résultat du salon. */
export const chargeSalaireId = (mois: string, employeeId: string): string =>
  `exp-paie-${mois}-${employeeId}`;

/** LE JOUR LOCAL d'un horodatage — jamais `toISOString().slice(0,10)` : à
    Cotonou (UTC+1), 00 h 20 locales le 1ᵉʳ du mois sont encore la veille en
    UTC, et la masse salariale entière basculait dans le mois précédent des
    Dépenses, de la Synthèse et du Partage (« jamais UTC », doctrine cadence). */
export const jourLocalDe = (stamp?: string): string => {
  const d = stamp ? new Date(stamp) : new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const SALAIRES_CATEGORIE = 'Salaires';

/** Période lisible d'une clé de mois — « juillet 2026 ». UN formateur : Paie
    et Personnel écrivaient chacun le leur (juillet/Juillet) sur la même ligne. */
export const periodeLisible = (mois: string): string =>
  new Date(`${mois}-01T00:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** LA LIGNE DE CHARGE SALAIRE — un SEUL constructeur pour les deux chemins.
    Chacun bâtissait la sienne : libellés différents, dates UTC, et surtout
    `cashbox: l.paiement` — les coordonnées MoMo PERSONNELLES de l'employé
    devenaient un nom de caisse (fantôme, jamais débitée, numéro dans le CSV
    d'un dépôt déjà victime d'une fuite). Sans caisse, la ligne va à « Sans
    caisse · Autres » ; le souverain l'affecte en l'éditant s'il le veut.
    `source` dit qui a écrit en dernier — voir `Expense.source`. */
export const chargeSalaire = (o: {
  mois: string; employeeId: string; branchId: string; nom: string;
  netXof: number; stamp?: string; source: 'run' | 'confirm';
}): Expense => ({
  id: chargeSalaireId(o.mois, o.employeeId),
  branchId: o.branchId,
  label: `Salaire · ${o.nom}, ${periodeLisible(o.mois)}`,
  amountXof: o.netXof,
  date: jourLocalDe(o.stamp),
  cashbox: '',
  category: SALAIRES_CATEGORIE,
  source: o.source,
});

/* ── LA CONTREPARTIE D’UNE AVANCE — 23 août 2026 ───────────────────
   « Comment régulariser les avances sur salaire avec leur contrepartie ? »
   Elles n’en avaient AUCUNE : ni caisse débitée le jour où les billets sont
   tendus, ni charge aux Dépenses. Le tiroir ignorait le décaissement, et la
   Synthèse ignorait la dépense.

   UNE AVANCE EST UNE CHARGE DE SALAIRE PAYÉE D’AVANCE. Elle s’inscrit donc
   comme telle, en catégorie Salaires, le jour de sa remise — et la paie la
   déduit du net, si bien que la charge du jour de paie ne porte que le RESTE.
   Les deux additionnées font exactement ce qui a été versé : rien n’est
   compté deux fois, rien n’est oublié.

   IDENTIFIANT DÉTERMINISTE : rejouer la même avance ne crée pas deux charges,
   et retirer l’avance retire la sienne. */
export const chargeAvanceId = (avanceId: string): string => `exp-av-${avanceId}`;

export const chargeAvance = (o: {
  avanceId: string; employeeId: string; branchId: string; nom: string;
  montantXof: number; date: string; cashbox?: string; note?: string;
}): Expense => ({
  id: chargeAvanceId(o.avanceId),
  branchId: o.branchId,
  label: `Avance sur salaire · ${o.nom}`,
  amountXof: o.montantXof,
  date: o.date,
  cashbox: o.cashbox ?? '',
  category: SALAIRES_CATEGORIE,
  subcategory: 'Avance sur salaire',
  ...(o.note ? { } : {}),
});

/** Le calcul complet d'une ligne de paie, dans l'ordre de la spec. */
export function computePay(gains: PayGains, ded: PayDeductions, p: PayrollParameters): PayResult {
  const brut = round(gains.base + gains.heuresSup + gains.prime + gains.pourboires + gains.commission + gains.indemnites);
  const actif = cnssEstActive(p);
  const cnssSalariale = actif ? round(brut * p.cnssSalarialePct / 100) : 0;
  const its = itsEstActif(p) ? computeIts(brut, p.its) : 0;
  const retenues = round(ded.avance + ded.autresRetenues + (ded.retenuePret ?? 0) + (ded.retenueCompteCourant ?? 0));
  const net = brut - cnssSalariale - its - retenues;
  /* Éteinte, la part patronale tombe aussi : sans déclaration, l'employeur ne
     doit rien non plus, et un coût employeur gonflé fausserait la décision. */
  const cnssPatronale = actif
    ? round(brut * (p.cnssPatronalePensionPct + p.cnssPatronaleFamillePct + p.cnssPatronaleRisquePct) / 100)
    : 0;
  const coutEmployeur = brut + cnssPatronale;
  return { brut, cnssSalariale, its, retenues, net, cnssPatronale, coutEmployeur };
}

/** CE QU'UN MOIS PEUT RETENIR POUR LES PRÊTS, au plus : la part du net du
    mois AVANT la retenue du prêt que fixe le plafond, arrondie au franc
    inférieur. `null` tant que le plafond n'est pas fixé : aucune borne n'est
    inventée, l'écran le dit. */
export function plafondDeLaRetenue(netAvantXof: number, p: PayrollParameters): number | null {
  const pct = p.plafondRetenuePretPct;
  if (pct == null || !Number.isFinite(pct) || pct <= 0) return null;
  return Math.max(0, Math.floor((Math.max(0, netAvantXof) * pct) / 100));
}

/** Numéro de bulletin MND-BP-AAAA-MM-NNN — NNN = suffixe du matricule MND-EMP-NNN. */
export function bulletinNumber(period: string, matricule: string): string {
  const nnn = (matricule.match(/(\d+)\s*$/)?.[1] ?? '').padStart(3, '0').slice(-3) || '000';
  return `MND-BP-${period}-${nnn}`;
}

/* ---------- Avances sur salaire (retenues au run suivant) ---------- */
export type SalaryAdvance = {
  id: string;
  employeeId: string;
  period: string;   // AAAA-MM auquel l'avance se rattache (déduite à ce run)
  amountXof: number;
  date: string;     // JJ/MM/AAAA
  note?: string;
  branchId?: string;
  /** LA CAISSE D’OÙ SORT L’ARGENT — 23 août 2026. Une avance, ce sont des
      billets qui quittent un tiroir le jour où on les tend. Sans elle, la
      caisse ignorait un décaissement réel jusqu’à la paie. */
  cashbox?: string;
};
/* CLE DISTINCTE DE CELLE DE Personnel.tsx. Les deux magasins reclamaient
   'mnd_salary_advances' avec des formes incompatibles — un tableau ici, un
   dictionnaire par employee la-bas — et `createStore` lit directement
   localStorage : ils ecrivaient donc dans la MEME case, chacun ecrasant l'autre.
   Des avances versees pouvaient disparaitre. C'est ce conflit que `asArray`
   ci-dessus et `healPayrollStores()` plus bas rafistolaient.
   On renomme ce cote-ci : il pousse vers la table `salary_advances`, qui n'a
   jamais existe en base, donc il n'a aucune donnee serveur a preserver. */
export const advancesStore = createStore<SalaryAdvance[]>('mnd_payroll_advances', []);
export const useAdvances = (): [SalaryAdvance[], typeof advancesStore.set] => {
  const [v, set] = useStore(advancesStore);
  return [asArray<SalaryAdvance>(v), set];
};
bindCollection(advancesStore, 'salary_advances');

/* ---------- Temps & absences ---------- */
export type AttendanceStatus = 'present' | 'retard' | 'absent' | 'absent_justifie' | 'maladie';
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  present: 'Présent', retard: 'Retard', absent: 'Absent', absent_justifie: 'Absent justifié', maladie: 'Maladie',
};
export type Attendance = {
  id: string; employeeId: string; date: string; status: AttendanceStatus; note?: string; branchId?: string;
  /** L'HEURE D'ARRIVÉE ET DE DÉPART, en HH:mm. Le statut du jour disait déjà
      présent ou en retard ; il ne disait pas de combien, ni jusqu'à quand.
      Sans ces deux heures, un dépassement ne se mesure pas — et c'est lui
      qu'on veut récompenser. Chacun les inscrit depuis son propre compte. */
  arrivee?: string;
  depart?: string;
  /** TRACE DE CORRECTION. Le gérant peut rectifier un oubli ou une heure
      fantaisiste, jamais en silence : on garde qui a corrigé, quand, et ce
      qui était inscrit avant. Une correction qui s'efface elle-même vaut
      moins qu'une absence de correction. */
  corrigePar?: string;
  corrigeAt?: string;
  avant?: { arrivee?: string; depart?: string };
};
export const attendanceStore = createStore<Attendance[]>('mnd_attendance', []);
export const useAttendance = (): [Attendance[], typeof attendanceStore.set] => {
  const [v, set] = useStore(attendanceStore);
  return [asArray<Attendance>(v), set];
};
bindCollection(attendanceStore, 'attendance');

/* ── LE BARÈME DE POINTS ────────────────────────────────────────────────
   Ce qui rend le personnel autonome : chacun pointe, et voit ses points
   grandir. Celui qui ne pointe pas ne marque rien — la règle est la même
   pour tous et ne demande à personne d'aller réclamer son dû.

   Trois sources, et rien d'autre : avoir pointé, être arrivé à l'heure, être
   resté au-delà. La production a déjà ses primes de seuil ; mêler les deux
   ferait payer deux fois le même mérite.

   LA PRIME SE GAGNE SUR UN SEUIL, PAS SUR UN RANG — décision du 6 août. Qui
   dépasse le seuil la touche, fussent-ils trois : on récompense d'avoir bien
   tenu son mois, pas d'avoir fait mieux que le voisin. Personne ne perd sa
   prime parce qu'un collègue a fait plus fort. */
export type BaremePoints = {
  /** Minutes de grâce sur l'ouverture — arriver à 09h03 pour 09h00 n'est pas un retard. */
  toleranceMin: number;
  ptsPointage: number;      // avoir inscrit son arrivée ET son départ
  ptsPonctualite: number;   // arrivé dans la tolérance
  ptsParHeureSup: number;   // par heure entière au-delà de la fermeture
  seuilPrime: number;       // points à dépasser
  primeXof: number;
};
export const BAREME_POINTS_DEFAUT: BaremePoints = {
  toleranceMin: 5, ptsPointage: 1, ptsPonctualite: 3, ptsParHeureSup: 2,
  seuilPrime: 60, primeXof: 10000,
};
export const baremePointsStore = createStore<BaremePoints>('mnd_bareme_points', BAREME_POINTS_DEFAUT);
export const useBaremePoints = () => useStore(baremePointsStore);
bindDocument(baremePointsStore, 'mnd_bareme_points');

/* ── LA PREUVE DE PRÉSENCE ──────────────────────────────────────────────
   Sans elle, le pointage n'est pas un pointage : c'est une déclaration, et
   rien n'empêche de l'écrire depuis son lit. La trace de correction permet au
   gérant de rectifier après coup — c'est une réparation, jamais une preuve.

   DEUX VOIES, décidées le 6 août. La POSITION d'abord : le téléphone doit se
   trouver dans un rayon réglé autour du salon, et personne n'a de geste
   quotidien à faire. Le CODE ensuite, en secours : le GPS hésite en intérieur,
   se refuse quand la permission n'est pas donnée, et une journée de travail ne
   peut pas dépendre d'un satellite.

   Le code n'est pas un secret cryptographique — qui sait interroger la base le
   lira. Il demande seulement d'avoir été AU COMPTOIR pour le voir, ce qui est
   exactement ce qu'on veut prouver. Comme le reste de cette application, il
   protège de la négligence, pas d'une volonté de tricher. */
export type PointageConfig = {
  /** Le pointage exige-t-il une preuve ? Faux tant que rien n'est réglé. */
  exigerPreuve: boolean;
  lat?: number;
  lng?: number;
  rayonM: number;
  /** Le code du jour, et le jour qu'il couvre. */
  codeValeur?: string;
  codeDate?: string;
};
export const POINTAGE_DEFAUT: PointageConfig = { exigerPreuve: false, rayonM: 150 };
export const pointageConfigStore = createStore<PointageConfig>('mnd_pointage_config', POINTAGE_DEFAUT);
export const usePointageConfig = () => useStore(pointageConfigStore);
bindDocument(pointageConfigStore, 'mnd_pointage_config');

/** Distance en mètres entre deux points — formule de la corde (haversine).
    Le rayon de la Terre suffit à la précision qu'on cherche : on compare des
    dizaines de mètres, pas des centimètres. */
export const distanceM = (aLat: number, aLng: number, bLat: number, bLng: number): number => {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
};

/** Le code du jour — quatre chiffres, renouvelés au premier regard d'un jour
    nouveau. On ne le calcule pas depuis la date : un code déductible se
    devinerait à l'avance, et l'on veut qu'il faille être passé au comptoir. */
export const codeDuJour = (cfg: PointageConfig, aujourdhui: string): string => {
  if (cfg.codeDate === aujourdhui && cfg.codeValeur) return cfg.codeValeur;
  return '';
};

/* LE CODE SE RENOUVELLE SEUL — décidé le 6 août. Il y avait un bouton
   « Générer le code d'aujourd'hui » à presser chaque matin : une corvée
   quotidienne, donc une corvée qu'on oublie, et le jour où on l'oublie
   personne ne peut plus pointer sans GPS. Une vérification qui dépend d'un
   geste humain répété finit toujours par céder.

   IL RESTE INVISIBLE À CELUI QUI POINTE. Un code que l'application montre au
   téléphone qui s'en sert ne prouve plus rien : on le lirait depuis son lit.
   Il ne s'affiche qu'au comptoir et dans les Paramètres — là où il faut être,
   ou être responsable, pour le voir. */
export const codeAleatoire = (): string => String(Math.floor(1000 + Math.random() * 9000));

/** Le code d'aujourd'hui, créé s'il manque. `ecrire` n'est appelé que par les
    écrans qui ont le droit de l'afficher ; deux écrans ouverts le même jour
    convergent d'eux-mêmes, la synchro tranchant au dernier écrivant. */
export const assurerCodeDuJour = (
  cfg: PointageConfig,
  aujourdhui: string,
  ecrire: (c: PointageConfig) => void,
): string => {
  const existant = codeDuJour(cfg, aujourdhui);
  if (existant) return existant;
  const neuf = codeAleatoire();
  ecrire({ ...cfg, codeValeur: neuf, codeDate: aujourdhui });
  return neuf;
};

/* ── LES JOURNÉES QUI NE SUIVENT PAS LA SEMAINE ─────────────────────────
   Un inventaire, une fermeture exceptionnelle, une personne à qui l'on a
   demandé de venir plus tard : la semaine type ne sait pas dire ces jours-là.
   Sans elles, le pointage jugeait en retard quelqu'un qui faisait exactement
   ce qu'on lui avait demandé — et une prime se perdait sur un malentendu.

   Une exception SANS `staffId` vaut pour toute la Maison ; avec, elle ne vaut
   que pour cette personne, et l'emporte alors sur celle du salon. Le plus
   précis gagne : c'est la règle habituelle, et c'est celle qu'on attend.

   TOUT VIT DÉSORMAIS DANS `shared/settings` (12 août) : le calendrier de
   réservation ferme la Maison sur ces mêmes exceptions, et Ma Couronne ne
   peut pas importer un module du Trône. Ici, on re-exporte seulement — les
   écrans de paie n'ont pas bougé. */
export {
  exceptionsHorairesStore,
  useExceptionsHoraires,
  horaireEffectif,
} from '../../../../shared/settings';
export type { HoraireException } from '../../../../shared/settings';

/** Minutes depuis minuit. Accepte « 09h00 » comme « 09:00 » — les horaires du
    salon s'écrivent avec un h, le pointage avec deux points. */
export const minutesDe = (h: string | undefined): number | undefined => {
  const m = /^(\d{1,2})\s*[h:]\s*(\d{2})$/.exec((h ?? '').trim());
  if (!m) return undefined;
  return Number(m[1]) * 60 + Number(m[2]);
};

/** Les points d'UNE journée. Rend le détail plutôt qu'un total : un point qui
    ne s'explique pas se conteste, et une contestation coûte plus cher que la
    prime. */
export const pointsDuJour = (
  a: Pick<Attendance, 'arrivee' | 'depart'>,
  horaire: { open: string; close: string; closed: boolean } | undefined,
  b: BaremePoints,
): { total: number; pointage: number; ponctualite: number; heuresSup: number; ptsSup: number } => {
  const vide = { total: 0, pointage: 0, ponctualite: 0, heuresSup: 0, ptsSup: 0 };
  const arr = minutesDe(a.arrivee);
  const dep = minutesDe(a.depart);
  if (arr === undefined || dep === undefined) return vide; // qui ne pointe pas ne marque rien
  const pointage = b.ptsPointage;
  const ouverture = minutesDe(horaire?.open);
  const fermeture = minutesDe(horaire?.close);
  const ponctualite = ouverture !== undefined && arr <= ouverture + b.toleranceMin ? b.ptsPonctualite : 0;
  /* Heures ENTIERES au-dela de la fermeture : une demi-heure de rangement
     n'est pas une heure supplementaire, et arrondir au superieur ferait
     payer chaque soir. */
  const heuresSup = fermeture !== undefined && dep > fermeture ? Math.floor((dep - fermeture) / 60) : 0;
  const ptsSup = heuresSup * b.ptsParHeureSup;
  return { total: pointage + ponctualite + ptsSup, pointage, ponctualite, heuresSup, ptsSup };
};

/** LES POINTS D'UN MOIS, ET LA PRIME QU'ILS OUVRENT — 14 octobre 2026. Le
    même calcul que « Mon mois » (pointsDuJour, horaire du jour), repris par
    le run de paie : une prime acquise à l'écran arrive sur le bulletin. */
export function primeDePointsDuMois(o: {
  pointages: readonly Attendance[];
  staffId: string;
  period: string;
  horaireDe: (date: string) => { open: string; close: string; closed: boolean } | undefined;
  bareme: BaremePoints;
}): { total: number; primeXof: number } {
  const total = o.pointages
    .filter((a) => a && a.employeeId === o.staffId && (a.date ?? '').slice(0, 7) === o.period)
    .reduce((n, a) => n + pointsDuJour(a, o.horaireDe(a.date), o.bareme).total, 0);
  const acquise = o.bareme.seuilPrime > 0 && total >= o.bareme.seuilPrime;
  return { total, primeXof: acquise ? o.bareme.primeXof : 0 };
}

/** `vacances` (6 novembre 2026) : les vacances annuelles, calées d'avance par la
    direction (Temps et congés › Vacances annuelles). Elles se décomptent du même
    solde que les congés (son choix). */
export type LeaveType = 'conge' | 'maladie' | 'vacances';
export type LeaveStatus = 'demande' | 'approuve' | 'refuse';
export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = { demande: 'En attente', approuve: 'Approuvé', refuse: 'Refusé' };
export type LeaveRequest = {
  id: string; employeeId: string; type: LeaveType;
  startDate: string; endDate: string; days: number;
  reason?: string; justificatif?: string; // note/pièce du justificatif (maladie)
  status: LeaveStatus; decidedBy?: string; decidedAt?: string; branchId?: string;
  /* ══ L'ÉQUIPE SUR WHATSAPP — 15 septembre 2026 ═════════════════════
     Une demande peut ARRIVER par WhatsApp (le formulaire, posé par le
     webhook) et la décision REPART par WhatsApp (Temps & absences). */
  /** D'où vient la demande. Absent = saisie par la direction. */
  source?: 'whatsapp';
  waId?: string;
  recueLe?: string;
  /** Quand la décision lui a été envoyée sur WhatsApp, et par quel chemin
      (« texte » dans la fenêtre, ou le modèle). Absent = pas prévenue. */
  preventeLe?: string;
  preventeParModele?: boolean;
  /** Ce qui a empêché de la prévenir, pour le dire à l'écran. */
  preventeRefus?: string;
  /** LA FERMETURE DE LA MAISON (6 novembre 2026) : les vacances de chacun nées
      d'une même fermeture portent son identifiant. */
  fermeture?: string;
  /** La fiche PDF rangée au dossier, et quand. */
  ficheLe?: string;
};
export const leaveStore = createStore<LeaveRequest[]>('mnd_leave_requests', []);
export const useLeave = (): [LeaveRequest[], typeof leaveStore.set] => {
  const [v, set] = useStore(leaveStore);
  return [asArray<LeaveRequest>(v), set];
};
bindCollection(leaveStore, 'leave_requests');

/** Nombre de mois de service révolus entre `since` et aujourd'hui. */
export function monthsOfService(since: string, until: string = new Date().toISOString().slice(0, 10)): number {
  const s = since.slice(0, 10).split('-').map(Number);
  const u = until.slice(0, 10).split('-').map(Number);
  if (s.length < 3 || u.length < 3) return 0;
  let months = (u[0] - s[0]) * 12 + (u[1] - s[1]);
  if (u[2] < s[2]) months -= 1; // le jour du mois n'est pas encore atteint
  return Math.max(0, months);
}

/** Jours calendaires inclus entre deux dates ISO (bornes comprises). */
export function daysInclusive(start: string, end: string): number {
  const a = new Date(`${start}T12:00:00`).getTime();
  const b = new Date(`${end}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

/** Solde de congés payés : acquis (mois de service × taux) − pris (congés approuvés). */
export function congeBalance(since: string, leaves: LeaveRequest[], employeeId: string, joursParMois: number): { acquis: number; pris: number; solde: number } {
  const acquis = monthsOfService(since) * joursParMois;
  const pris = asArray<LeaveRequest>(leaves)
    .filter((l) => l.employeeId === employeeId && (l.type === 'conge' || l.type === 'vacances') && l.status === 'approuve')
    .reduce((s, l) => s + l.days, 0);
  return { acquis, pris, solde: acquis - pris };
}

/* ---------- Runs de paie (un par mois × atelier) ---------- */
export type RunStatus = 'brouillon' | 'valide' | 'paye' | 'cloture';
export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  brouillon: 'Brouillon', valide: 'Validé', paye: 'Payé', cloture: 'Clôturé',
};

/** Une ligne de paie figée du run : entrées (gains/retenues) + résultat calculé.
    Le résultat est STOCKÉ (non recalculé au rendu) pour qu'un run clôturé reste
    immuable même si les barèmes changent ensuite. */
export type PayrollLine = {
  employeeId: string;
  name: string;
  poste?: string;
  matricule?: string;
  cnssNum?: string;
  paiement?: string; // Mobile Money / banque
  gains: PayGains;
  deductions: PayDeductions;
  result: PayResult;

  /* ══ LE POINTAGE DU VERSEMENT — 1er septembre 2026 ═══════════════════
     « Comment je gère les paiements de masse et je reçois juste des push à
     valider » (Yéman). Il paie ses sept salaires à la main, un par un.

     « PAYÉ » ÉTAIT UN CLIC QUI AFFIRMAIT SANS VÉRIFIER. Le run entier basculait
     d'un geste, et rien ne disait qui avait réellement reçu son argent : au
     sixième virement, on ne savait plus si le cinquième était parti. Le
     pointage se fait donc LIGNE PAR LIGNE, et « payé » devient un constat,
     sept sur sept.

     IL VIT SUR LA LIGNE DU RUN, à côté du net figé, comme le prix et la durée
     vivent sur un rendez-vous : un run clôturé garde son histoire de paiement
     même si un numéro change l'année suivante. */
  payeLe?: string;      // AAAA-MM-JJ
  payeMoyen?: string;   // MTN, Moov, espèces, virement…
  /** Ce qui a échoué se décoche AVEC un mot : un virement refusé qui
      disparaîtrait dans un total ferait un total qui a l'air juste. */
  payeNote?: string;

  /** UNE PRESTATAIRE N'A PAS DE BULLETIN, ELLE A UNE FACTURE — 13 septembre
      2026. « La paie verse le montant facturé » (Yéman) : sa ligne porte le
      total de sa facture acceptée, sans CNSS ni ITS retenus. Voir
      `ligneDePrestataire` et `equipe/facture.ts`. */
  prestataire?: boolean;
  factureId?: string;

  /* ══ LE BULLETIN PART SUR WHATSAPP — 15 septembre 2026 ══════════════
     Maquette `maquette-lequipe-sur-whatsapp.html`. Il vit sur la ligne du
     run, comme le pointage : on sait qui a reçu son bulletin, quand, et par
     quel chemin. Le montant ne s'écrit jamais dans le message, il vit dans
     le PDF (décision du 15 septembre). */
  bulletinEnvoyeLe?: string;
  bulletinParModele?: boolean;
  bulletinRefus?: string;

  /** LE PRÊT DE LA LIGNE — 18 septembre 2026. Ce que la part du salaire
      demandait ce mois, le plafond du mois quand il est fixé, et ce qui
      restait dû avant ce bulletin. Figé à la création du run, comme le
      reste de la ligne : de quoi dire « reste dû après » et « écart reporté
      à la fin » sans rien recalculer d'un prêt qui a pu bouger depuis. */
  /** `choisieXof` : la retenue corrigée à la main sur le brouillon (15 décembre
      2026). Quand la facture d'une prestataire remplace sa base, la retenue
      se refait à partir d'elle, sinon à partir de `prevuXof`. */
  pret?: { prevuXof: number; resteAvantXof: number; plafondXof?: number; partPct?: number; choisieXof?: number };

  /** D'OÙ VIENNENT LES CHIFFRES — 14 octobre 2026. Les primes inscrites, la
      prime de points, les pourboires et les retenues du mois arrivent seuls
      dans le run ; chacun garde ici sa provenance, que l'écran montre. */
  origines?: Origine[];

  /* ══ LA PAIE DU 5 — 5 novembre 2026, lot 1 (maquette VomoheW35…) ══════
     Le bulletin déposé dans Mon espace (la voie et les frais de ce jour-là,
     et sa clé), la réponse de la personne, la validation de la direction
     (qui, quand, pour quel bulletin), l'accord au-delà du plafond, et le
     lot MTN qui l'a payée. Le pointage d'au-dessus reste le juge : une ligne
     payée par un lot reçoit `payeLe`, `payeMoyen: 'MTN'` comme une autre.
     Les règles vivent dans `shared/paie-du-5-pur`. */
  depot?: DepotDeLaLigne;
  confirmation?: ConfirmationDeLaLigne;
  validation?: ValidationDeLaLigne;
  accordPlafond?: AccordDuPlafond;
  /** Le numéro de lot (batch ID) du portail MTN qui l'a payée. */
  lotMtn?: string;
  /** Les frais d'envoi retenus sur le net, et ce qui est parti. */
  fraisEnvoiXof?: number;
  envoyeXof?: number;
  /* ══ LA PAIE PAR MTN — 5 novembre 2026, lot 2 (maquette 6bNGeh7nyABot…) ══
     « C’est bien son numéro » quand le nom chez MTN diffère de la fiche ;
     puis, à la réponse de MTN, la transaction et la référence de l’envoi.
     Voir `shared/paie-par-mtn-pur`. */
  nomMtnVu?: NomMtnVu;
  transactionMtn?: string;
  referenceMtn?: string;
};
export type PayrollRun = {
  id: string;
  period: string; // AAAA-MM
  atelier?: string;
  status: RunStatus;
  lines: PayrollLine[];
  createdAt: string;
  validatedAt?: string;
  paidAt?: string;
  closedAt?: string;
  branchId?: string;
  /** La paie du 5 sur ce run : les validations, le fichier MTN en attente
      de son numéro de lot, et les lots déposés. */
  paieDu5?: PaieDu5DuRun;
};
export const payrollRunsStore = createStore<PayrollRun[]>('mnd_payroll_runs', []);
export const usePayrollRuns = (): [PayrollRun[], typeof payrollRunsStore.set] => {
  const [v, set] = useStore(payrollRunsStore);
  return [asArray<PayrollRun>(v), set];
};
bindCollection(payrollRunsStore, 'payroll_runs');

/** Répare DURABLEMENT les magasins de paie dont la valeur persistée n'est pas un
    tableau — forme héritée d'une version antérieure du module (localStorage) ou
    ligne `documents` des barèmes revenue en objet seul. À appeler une fois au
    montage de l'écran Paie : réécrit la bonne forme (localStorage + Supabase via
    la synchro), pour que la corruption ne revienne pas à la session suivante. */
export function healPayrollStores(): void {
  if (!Array.isArray(payrollParametersStore.get())) payrollParametersStore.set(normalizeParams(payrollParametersStore.get()));
  if (!Array.isArray(advancesStore.get())) advancesStore.set([]);
  if (!Array.isArray(payrollRunsStore.get())) payrollRunsStore.set([]);
  if (!Array.isArray(attendanceStore.get())) attendanceStore.set([]);
  if (!Array.isArray(leaveStore.get())) leaveStore.set([]);
}

/** Recalcule une ligne (brouillon uniquement) : rejoue computePay sur ses entrées. */
export const recomputeLine = (line: PayrollLine, p: PayrollParameters): PayrollLine =>
  ({ ...line, result: computePay(line.gains, line.deductions, parametresDeLaLigne(line, p)) });

/* ══ LA LIGNE D'UNE PRESTATAIRE — 13 septembre 2026 ═══════════════════
   Une prestataire facture : ce qu'elle reçoit est le total de sa facture,
   et la Maison ne retient ni CNSS ni ITS sur une facture. Le barème du mois
   reste celui de tout le monde ; on éteint seulement, POUR ELLE, les deux
   interrupteurs. Les avances et les retenues, elles, restent déduites :
   l'argent déjà remis ne se paie pas deux fois. */
export const sansChargesSociales = (p: PayrollParameters): PayrollParameters =>
  ({ ...p, cnssActive: false, itsActive: false });

export const parametresDeLaLigne = (l: Pick<PayrollLine, 'prestataire'>, p: PayrollParameters): PayrollParameters =>
  (l.prestataire ? sansChargesSociales(p) : p);

/** Pose le total d'une facture acceptée sur la ligne : il en devient la
    base, la commission tombe (la facture la remplace), et le net se recalcule
    sans charges sociales. LE BONUS RESTE À PART, SUR LA LIGNE — « hors bonus
    et augmentation » (Yéman, 13 septembre) : le forfait de la facture ne le
    porte pas, la paie le verse en plus. */
export const ligneDePrestataire = (
  l: PayrollLine, totalXof: number, factureId?: string, p: PayrollParameters = PAYROLL_PARAMETERS_SEED,
): PayrollLine => {
  const pp = sansChargesSociales(p);
  const gains: PayGains = { ...l.gains, base: Math.max(0, Math.round(totalXof)), commission: 0 };
  /* LA RETENUE DU PRÊT SE REFAIT SUR CE QUI EST VERSÉ — 15 décembre 2026.
     Elle était calculée sur la base de la fiche, puis restait telle quelle
     quand la facture remplaçait cette base : une base à zéro donnait un net
     de moins 30 000 F. Elle se refait comme le run la fait : ce que le prêt
     demande, ou ce que la direction a choisi à la main, jamais plus que le
     plafond sur le net d'avant elle, jamais plus que ce net. */
  let deductions = l.deductions;
  let pret = l.pret;
  if (l.pret) {
    const voulu = Math.max(0, l.pret.choisieXof ?? l.pret.prevuXof ?? 0);
    const netAvant = Math.max(0, computePay(gains, { avance: l.deductions.avance, autresRetenues: l.deductions.autresRetenues }, pp).net);
    const plafond = plafondDeLaRetenue(netAvant, pp);
    deductions = { ...l.deductions, retenuePret: Math.min(voulu, plafond ?? voulu, netAvant) };
    pret = { ...l.pret, ...(plafond != null ? { plafondXof: plafond } : {}) };
  }
  return { ...l, prestataire: true, factureId, gains, deductions, ...(pret ? { pret } : {}), result: computePay(gains, deductions, pp) };
};

/* ══ LE BORDEREAU — CE QUI RESTE À VERSER ═══════════════════════════════
   Ces fonctions sont le SEUL juge de ce qui est payé : l'écran, la
   notification et le passage du run à « payé » les interrogent toutes les
   trois. Deux comptes du même reste finiraient par diverger, et c'est celui
   qu'on ne regarde pas qui aurait tort. */

/** Une ligne est-elle versée ? La DATE fait foi, pas une case à part : un
    booléen et une date se contredisent le jour où l'un est écrit sans l'autre. */
export const ligneEstPayee = (l: Pick<PayrollLine, 'payeLe'>): boolean =>
  !!(l.payeLe ?? '').trim();

/** Ce qui reste à verser sur un run, en francs. */
export const resteAVerserXof = (run: PayrollRun): number =>
  asArray<PayrollLine>(run.lines)
    .filter((l) => !ligneEstPayee(l))
    .reduce((n, l) => n + (l.result?.net ?? 0), 0);

/** Ce qui a déjà été versé. */
export const dejaVerseXof = (run: PayrollRun): number =>
  asArray<PayrollLine>(run.lines)
    .filter(ligneEstPayee)
    .reduce((n, l) => n + (l.result?.net ?? 0), 0);

/** Combien de lignes sont versées, sur combien. */
export const avancementDuRun = (run: PayrollRun): { payees: number; total: number } => {
  const l = asArray<PayrollLine>(run.lines);
  return { payees: l.filter(ligneEstPayee).length, total: l.length };
};

/** TOUT EST VERSÉ ? C'est ce qui autorise le passage à « payé ».

    UN RUN SANS LIGNE N'EST PAS UN RUN PAYÉ : sans cette garde, un brouillon
    vide se serait clôturé tout seul, et la Maison aurait cru avoir réglé un
    mois qu'elle n'a jamais préparé. */
export const runEntierementVerse = (run: PayrollRun): boolean => {
  const l = asArray<PayrollLine>(run.lines);
  return l.length > 0 && l.every(ligneEstPayee);
};

/** Totaux d'un run — masse salariale (brut), net, cotisations, coût employeur. */
export type RunTotals = { brut: number; net: number; cnssSalariale: number; cnssPatronale: number; its: number; cout: number };
export function runTotals(run: PayrollRun): RunTotals {
  // `?.` + `?? 0` sur chaque champ : une ligne malformée (donnée distante abîmée)
  // ne fausse pas le total et ne casse pas le rendu.
  return asArray<PayrollLine>(run.lines).reduce<RunTotals>((t, l) => ({
    brut: t.brut + (l?.result?.brut ?? 0),
    net: t.net + (l?.result?.net ?? 0),
    cnssSalariale: t.cnssSalariale + (l?.result?.cnssSalariale ?? 0),
    cnssPatronale: t.cnssPatronale + (l?.result?.cnssPatronale ?? 0),
    its: t.its + (l?.result?.its ?? 0),
    cout: t.cout + (l?.result?.coutEmployeur ?? 0),
  }), { brut: 0, net: 0, cnssSalariale: 0, cnssPatronale: 0, its: 0, cout: 0 });
}

/** Identité + montants d'un bulletin, pour pré-remplir bulletin.html. */
export type BulletinLink = {
  nom: string; poste?: string; matricule?: string; cnssnum?: string;
  periode: string; // AAAA-MM
  base: number; hs?: number; prime?: number; pourboires?: number; commission?: number; indemnites?: number;
  avance?: number; retenue?: number; paiement?: string;
  /** Le remboursement de prêt du mois, et ce qui reste dû après lui. */
  pret?: number; pretReste?: number;
  /** LA RETENUE DU COMPTE COURANT D'ASSOCIÉ — 10 octobre 2026 (revue). Le
      run la déduit du net ; sans elle, la page imprimait un net plus haut
      que celui versé. Les indemnités, même raison, côté gains. */
  cc?: number;
  /** Taux salarial CNSS à appliquer — 0 quand la cotisation est éteinte.
      SANS LUI, LA PAGE RETOMBE SUR SES 3,6 % PAR DÉFAUT et imprime un net
      inférieur à celui que l'ERP a calculé et que l'employé a reçu. */
  cnssPct?: number;
  /** L'ITS est-il appliqué ? Même raison que `cnssPct` : la page porte son
      propre barème et le déroulerait quoi qu'il arrive. */
  itsActif?: boolean;
};

/** Lien vers bulletin.html pré-rempli — noms de paramètres EXACTS attendus par la
    page (nom, poste, matricule, cnssnum, periode, base, hs, prime, pourboires,
    commission, avance, retenue, paiement, cnss). L'ERP passe les ENTRÉES ; la
    page réaffiche le calcul, qui retombe sur le même net que computePay. */
export function bulletinHref(base: string, b: BulletinLink): string {
  const q = new URLSearchParams();
  q.set('nom', b.nom);
  if (b.poste) q.set('poste', b.poste);
  if (b.matricule) q.set('matricule', b.matricule);
  if (b.cnssnum) q.set('cnssnum', b.cnssnum);
  q.set('periode', b.periode);
  q.set('base', String(b.base));
  if (b.hs) q.set('hs', String(b.hs));
  if (b.prime) q.set('prime', String(b.prime));
  if (b.pourboires) q.set('pourboires', String(b.pourboires));
  if (b.commission) q.set('commission', String(b.commission));
  if (b.indemnites) q.set('indemnites', String(b.indemnites));
  if (b.avance) q.set('avance', String(b.avance));
  if (b.retenue) q.set('retenue', String(b.retenue));
  if (b.pret) {
    q.set('pret', String(b.pret));
    if (b.pretReste != null) q.set('pretreste', String(b.pretReste));
  }
  if (b.cc) q.set('cc', String(b.cc));
  if (b.paiement) q.set('paiement', b.paiement);
  /* `!= null` et non `if (b.cnssPct)` : zéro est précisément la valeur qu'il
     faut transmettre — c'est elle qui éteint la retenue sur le bulletin. */
  if (b.cnssPct != null) q.set('cnss', String(b.cnssPct));
  if (b.itsActif != null) q.set('its', b.itsActif ? '1' : '0');
  return `${base}?${q.toString()}`;
}

/* ══ LE BULLETIN S'OUVRE SANS SES MONTANTS DANS L'ADRESSE — 14 octobre 2026
   L'adresse d'une page reste dans l'historique du navigateur, et le poste de
   l'accueil est partagé. Les montants se déposent sur l'appareil, la page
   s'ouvre avec la seule clé du dépôt et les lit (bulletin.html) ; un dépôt
   de plus d'un jour s'efface à l'ouverture suivante. */
export const DEPOT_DU_BULLETIN = 'mnd_bulletin_';
export function ouvreLeBulletin(base: string, b: BulletinLink): void {
  const q = bulletinHref('', b).replace(/^\?/, '');
  const cle = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  try {
    localStorage.setItem(DEPOT_DU_BULLETIN + cle, JSON.stringify({ at: Date.now(), q }));
    window.open(`${base}?b=${cle}`, '_blank', 'noopener');
  } catch {
    /* Un navigateur qui refuse son stockage : l'adresse porte les montants,
       comme avant, plutôt que pas de bulletin du tout. */
    window.open(`${base}?${q}`, '_blank', 'noopener');
  }
}

/** Échéance de règlement : le 5 du mois suivant la période « AAAA-MM ». */
export function echeanceReglement(period: string): string {
  const m = period.match(/^(\d{4})-(\d{2})$/);
  if (!m) return period;
  let year = Number(m[1]);
  let month = Number(m[2]) + 1;
  if (month > 12) { month = 1; year += 1; }
  return `${year}-${String(month).padStart(2, '0')}-05`;
}
