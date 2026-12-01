/* ═══════════════════════════════════════════════════════════════════
   POURQUOI ON ANNULE, ET LES ABSENCES — 1er décembre 2026 (audit du Trône,
   B4, « construis »).

   L'audit : vingt-trois rendez-vous de novembre annulés, contre zéro à deux
   par mois jusqu'en octobre ; vingt et un ne disaient ni qui avait annulé ni
   pourquoi. Le toucher « Annulé » du Carnet n'écrivait que le statut ; le
   risque d'absence comptait les reports et les annulations de la Maison
   comme des absences. La proposition validée : un motif en un toucher
   (elle, la Maison, absente, reportée), le taux et les francs au Bilan, un
   acompte proposé d'office après deux absences.

   AUCUN CHAMP NEUF. Les traces existent depuis le 20 octobre 2026 et la
   garde SQL des clés les protège déjà d'une écriture de la cliente (0138,
   0172, 0174) :
     · `annuleePar` « cliente » ou « maison », et `annuleeLe` (l'instant) ;
     · `absente` { le : le jour du salon, par : la main qui l'a noté } ;
     · `aReprogrammerDepuis` (shared/a-reprogrammer-pur) : reportée.
   Ma Couronne écrit déjà « cliente » par la base ; le site aussi quand elle
   demande un autre moment ; Opale ne fait que reporter. Le motif se LIT
   donc sur ces marques, et ce module dit lesquelles écrire.

   « Pris en ligne, jamais confirmé » (`placeLibereeLe` sans auteur) : la
   place tenue s'est rendue seule faute de son oui (0222). Ce n'est ni elle
   ni la Maison qui a annulé : il a sa ligne au Bilan.

   PUR : ni magasin, ni horloge, ni écran. Éprouvé par
   `scripts/verifie-pourquoi-on-annule.mjs`. */

/* ── LES MOTIFS ─────────────────────────────────────────────────────── */

/** Les quatre motifs qu'on choisit, en un toucher. */
export type MotifDAnnulation = 'elle' | 'maison' | 'absente' | 'reportee';
/** Ce qu'on lit d'un rendez-vous annulé : les quatre, plus deux constats. */
export type MotifLu = MotifDAnnulation | 'sans-reponse' | 'non-dit';

export const MOTIFS: readonly { cle: MotifDAnnulation; dit: string; explique: string }[] = [
  { cle: 'elle', dit: 'Elle a annulé', explique: 'Elle a prévenu : sa place se rend.' },
  { cle: 'maison', dit: 'La Maison a annulé', explique: 'Un empêchement de la Maison : rien ne lui est reproché.' },
  { cle: 'absente', dit: 'Absente', explique: 'Elle n’est pas venue, sans prévenir.' },
  { cle: 'reportee', dit: 'Reportée', explique: 'À reprogrammer : sa place se rend, il attend sa nouvelle date.' },
];

/** Le nom d'un motif lu, tel que le Bilan et le Carnet le disent. */
export const NOM_DU_MOTIF: Readonly<Record<MotifLu, string>> = {
  elle: 'Elle a annulé',
  maison: 'La Maison a annulé',
  absente: 'Absente',
  reportee: 'Reportée',
  'sans-reponse': 'Pris en ligne, jamais confirmé',
  'non-dit': 'Sans motif dit',
};

/** Ce que le toast dit après le geste (« Mme F. · 10:00 : annulé par la Maison »). */
export const GESTE_DIT: Readonly<Record<Exclude<MotifDAnnulation, 'reportee'>, string>> = {
  elle: 'annulé, elle a prévenu',
  maison: 'annulé par la Maison',
  absente: 'absente, le rendez-vous est clos',
};

/** Ce que les règles lisent d'un rendez-vous, sans rien croire. */
export type MarquesDeLAnnulation = {
  status?: unknown;
  annuleePar?: unknown;
  annuleeLe?: unknown;
  absente?: unknown;
  aReprogrammerDepuis?: unknown;
  placeLibereeLe?: unknown;
};

const ecrit = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;

/** LE MOTIF D'UN RENDEZ-VOUS ANNULÉ, lu sur ses marques ; `null` quand il
    n'est pas annulé. L'ordre compte : un report n'est jamais une annulation
    (19 novembre 2026), une absente est un fait avant d'être un auteur. */
export function motifDeLAnnulation(a: MarquesDeLAnnulation | null | undefined): MotifLu | null {
  if (!a || a.status !== 'annulé') return null;
  if (ecrit(a.aReprogrammerDepuis)) return 'reportee';
  if (a.absente && typeof a.absente === 'object') return 'absente';
  if (a.annuleePar === 'maison') return 'maison';
  if (a.annuleePar === 'cliente') return 'elle';
  if (ecrit(a.placeLibereeLe)) return 'sans-reponse';
  return 'non-dit';
}

/** Une vraie absence : elle n'est pas venue, et rien d'autre. */
export const estUneAbsence = (a: MarquesDeLAnnulation | null | undefined): boolean => motifDeLAnnulation(a) === 'absente';

/** L'instant d'un rendez-vous à Cotonou (UTC+1, sans heure d'été) ; sans
    heure lisible, la fin du jour. Le même juge que `momentDuRdv` (agenda). */
const instantDuRdv = (a: { date?: unknown; time?: unknown }): number => {
  const jour = typeof a.date === 'string' ? a.date.slice(0, 10) : '';
  const h = typeof a.time === 'string' && /^\d{1,2}:\d{2}$/.test(a.time) ? a.time.padStart(5, '0') : '23:59';
  return /^\d{4}-\d{2}-\d{2}$/.test(jour) ? Date.parse(`${jour}T${h}:00+01:00`) : NaN;
};

/** LES MOTIFS PROPOSÉS pour ce rendez-vous, à cet instant.
    · « Absente » : seulement quand son heure est passée (on n'est pas
      absente d'un rendez-vous à venir), jamais sur un rituel honoré ;
    · « Reportée » : un confirmé ou un en attente, la règle de
      `metsAReprogrammer` ;
    · elle et la Maison : toujours. */
export function motifsPossibles(a: { status?: unknown; date?: unknown; time?: unknown }, maintenantMs: number): MotifDAnnulation[] {
  const out: MotifDAnnulation[] = ['elle', 'maison'];
  const t = instantDuRdv(a);
  if (a.status !== 'honoré' && Number.isFinite(t) && Number.isFinite(maintenantMs) && t <= maintenantMs) out.push('absente');
  if (a.status === 'confirmé' || a.status === 'en attente') out.push('reportee');
  return out;
}

/** CE QUE LE MOTIF ÉCRIT (hors « reportée », qui passe par
    `marquesDuReport`). L'instant est celui du geste, en ISO ; le jour d'une
    absente est celui du salon, donné par l'appelant (`momentDuSalon`), jamais
    l'horloge du poste. `par` : la main qui l'a noté, quand elle est connue.
    Les marques d'un autre motif tombent : un rendez-vous n'a qu'un motif. */
export function marquesDuMotif(
  motif: Exclude<MotifDAnnulation, 'reportee'>,
  o: { maintenantMs: number; jourDuSalon: string; par?: string },
): { status: 'annulé'; annuleeLe: string; annuleePar: 'cliente' | 'maison' | undefined; absente: { le: string; par?: string } | undefined } {
  const annuleeLe = new Date(o.maintenantMs).toISOString();
  if (motif === 'absente') {
    return { status: 'annulé', annuleeLe, annuleePar: undefined, absente: { le: o.jourDuSalon, ...(o.par ? { par: o.par } : {}) } };
  }
  return { status: 'annulé', annuleeLe, annuleePar: motif === 'maison' ? 'maison' : 'cliente', absente: undefined };
}

/** LE MOTIF DIT APRÈS COUP, sur un rendez-vous déjà annulé « sans motif
    dit » (les vingt et un de novembre) : l'auteur ou l'absence seulement.
    L'instant de l'annulation n'est pas celui du geste : il reste ce qu'il
    était, absent le plus souvent ; on n'en invente pas. */
export function marquesDuMotifApresCoup(
  motif: Exclude<MotifDAnnulation, 'reportee'>,
  o: { jourDuSalon: string; par?: string },
): { annuleePar: 'cliente' | 'maison' | undefined; absente: { le: string; par?: string } | undefined } {
  if (motif === 'absente') return { annuleePar: undefined, absente: { le: o.jourDuSalon, ...(o.par ? { par: o.par } : {}) } };
  return { annuleePar: motif === 'maison' ? 'maison' : 'cliente', absente: undefined };
}

/** CE QUE « RÉTABLIR » EFFACE : la trace d'une annulation qui n'a pas eu
    lieu. Sans cela, une absente rétablie puis honorée restait « absente »
    pour le juge des formules (`etatDeLaSeance` lit `absente` avant le
    statut). Un rendez-vous à reprogrammer a sa propre reprise
    (`marquesDeLaRepriseAuTrone`) : rien ici. */
export function marquesDuRetablissement(a: MarquesDeLAnnulation): { annuleeLe?: undefined; annuleePar?: undefined; absente?: undefined } {
  if (a.status !== 'annulé' || ecrit(a.aReprogrammerDepuis)) return {};
  return { annuleeLe: undefined, annuleePar: undefined, absente: undefined };
}

/** « DÉFAIRE » : le rendez-vous rendu à ce qu'il était avant le motif
    (statut, auteur, absence, report). */
export function retourAvantLeMotif<T extends Record<string, unknown>>(maintenant: T, avant: Record<string, unknown>): T {
  return {
    ...maintenant,
    status: avant.status,
    annuleeLe: avant.annuleeLe,
    annuleePar: avant.annuleePar,
    absente: avant.absente,
    aReprogrammerDepuis: avant.aReprogrammerDepuis,
    aReprogrammerPar: avant.aReprogrammerPar,
  } as T;
}

/* ── LES ABSENCES ───────────────────────────────────────────────────── */

/** LE RÉGLAGE DES ABSENCES (Paramètres › Le rendez-vous & l'acompte).
    `fenetreMois` : sur combien de mois on compte (12 par défaut) ; `seuil` :
    à partir de combien d'absences (2, la proposition validée) ;
    `acomptePct` : le taux proposé d'office ensuite. LE TAUX EST SA
    DÉCISION : il n'a PAS de valeur par défaut. Absent, seules les
    prestations qui portent déjà un taux de la Maison (`depositPctByService`)
    demandent un acompte, et la fenêtre le dit. */
export type ReglageDesAbsences = {
  fenetreMois?: number;
  seuil?: number;
  acomptePct?: number;
  modifieLe?: string;
  modifiePar?: string;
};

export const FENETRE_DES_ABSENCES_MOIS = 12;
export const SEUIL_DES_ABSENCES = 2;

const entier = (v: unknown, min: number, max: number): number | null => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Le réglage tel qu'il s'applique : bornes tenues, aucun taux inventé. */
export function reglageDesAbsences(r?: ReglageDesAbsences | null): { fenetreMois: number; seuil: number; acomptePct: number | null } {
  return {
    fenetreMois: entier(r?.fenetreMois, 1, 36) ?? FENETRE_DES_ABSENCES_MOIS,
    seuil: entier(r?.seuil, 1, 10) ?? SEUIL_DES_ABSENCES,
    acomptePct: entier(r?.acomptePct, 1, 100),
  };
}

/** Le premier jour de la fenêtre : le même quantième, `mois` mois plus tôt
    (le 31 mars se ramène au dernier jour de février). Calendrier pur. */
export function debutDeLaFenetre(aujourdhui: string, mois: number): string {
  const [a, m, j] = aujourdhui.slice(0, 10).split('-').map(Number);
  const total = a * 12 + (m - 1) - mois;
  const an = Math.floor(total / 12);
  const mo = total - an * 12;
  const fin = new Date(Date.UTC(an, mo + 1, 0)).getUTCDate();
  return `${an}-${String(mo + 1).padStart(2, '0')}-${String(Math.min(j, fin)).padStart(2, '0')}`;
}

/** SES ABSENCES DANS LA FENÊTRE : les rendez-vous où elle n'est pas venue,
    de `debutDeLaFenetre` à aujourd'hui compris, la plus récente d'abord. */
export function absencesDe(
  rdvs: readonly (MarquesDeLAnnulation & { clientId?: unknown; date?: unknown })[],
  clientId: string,
  aujourdhui: string,
  fenetreMois: number,
): { n: number; dates: string[] } {
  if (!clientId) return { n: 0, dates: [] };
  const debut = debutDeLaFenetre(aujourdhui, fenetreMois);
  const dates = rdvs
    .filter((a) => a.clientId === clientId && typeof a.date === 'string' && a.date >= debut && a.date.slice(0, 10) <= aujourdhui && estUneAbsence(a))
    .map((a) => (a.date as string).slice(0, 10))
    .sort((x, y) => y.localeCompare(x));
  return { n: dates.length, dates };
}

const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const jourCourt = (iso: string): string => {
  const [, m, j] = iso.split('-').map(Number);
  return `${j === 1 ? '1er' : j} ${MOIS_COURTS[(m || 1) - 1]}`;
};
const enLettres = (n: number): string => ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'][n] ?? String(n);

/** L'ACOMPTE APRÈS LES ABSENCES : `null` sous le seuil. Sinon ce que la
    fenêtre du rendez-vous dit et propose. `applique` : un taux est réglé et
    le comptoir ne l'a pas retiré pour cette fois (`sansCetteFois`). */
export type AcompteDesAbsences = {
  absences: number;
  dates: string[];
  pct: number | null;
  applique: boolean;
  dit: string;
};
export function acompteApresAbsences(o: {
  absences: { n: number; dates: string[] };
  reglage: { fenetreMois: number; seuil: number; acomptePct: number | null };
  sansCetteFois?: boolean;
}): AcompteDesAbsences | null {
  const { n, dates } = o.absences;
  if (n < o.reglage.seuil) return null;
  const quand = dates.slice(0, 3).map(jourCourt).join(', ');
  const constat = `${enLettres(n)[0].toUpperCase()}${enLettres(n).slice(1)} absence${n > 1 ? 's' : ''} en ${o.reglage.fenetreMois} mois (${quand}${dates.length > 3 ? '…' : ''})`;
  const pct = o.reglage.acomptePct;
  if (pct === null) {
    return { absences: n, dates, pct: null, applique: false,
      dit: `${constat} : la Maison demande un acompte après ${enLettres(o.reglage.seuil)} absence${o.reglage.seuil > 1 ? 's' : ''}, mais son taux n’est pas encore réglé (Paramètres › Le rendez-vous & l’acompte). Seules les prestations qui portent déjà un acompte en demandent un.` };
  }
  if (o.sansCetteFois) {
    return { absences: n, dates, pct, applique: false, dit: `${constat} : l’acompte de ${pct} % n’est pas demandé cette fois.` };
  }
  return { absences: n, dates, pct, applique: true, dit: `${constat} : un acompte de ${pct} % est demandé d’office sur ce rendez-vous.` };
}

/** Le taux d'une prestation, avec la règle des absences : jamais moins que
    celui de la Maison. */
export const pctAvecLesAbsences = (pctDeLaMaison: number, a: AcompteDesAbsences | null): number =>
  (a?.applique && a.pct !== null ? Math.max(pctDeLaMaison, a.pct) : pctDeLaMaison);

/** L'acompte d'un panier, chaque prestation à son taux, la remise en %
    répercutée : la formule de `depositForServices` (shared/settings), le
    taux donné par l'appelant. */
export function acompteDuPanier(items: readonly { id: string; priceXof: number }[], discountPct: number, pctDe: (id: string) => number): number {
  const f = 1 - (discountPct || 0) / 100;
  return Math.round(items.reduce((n, s) => n + s.priceXof * f * (Math.max(0, Math.min(100, pctDe(s.id))) / 100), 0));
}

/* ── LE BILAN DU MOIS ───────────────────────────────────────────────── */

/** Un rendez-vous tel que le Bilan le lit : ses marques, et son prix calculé
    par l'écran comme la Maison le calcule (`apptNetXof`, le catalogue
    courant). `couvert` : une séance de formule, déjà payée, ne perd rien. */
export type RdvDuBilan = MarquesDeLAnnulation & {
  date: string;
  netXof: number;
  couvert?: boolean;
  reprogrammeDe?: { date?: string } | null;
};

export type LigneDuMotif = { motif: MotifLu; n: number; xof: number };
export type AnnulationsDuMois = {
  /** Les rendez-vous du mois qui comptent : tout, sauf les reports en attente. */
  rdv: number;
  annules: number;
  absentes: number;
  /** Reportés : en attente d'une date, ou repris ailleurs depuis ce mois. */
  reportes: number;
  tauxAnnulation: number | null;
  tauxAbsence: number | null;
  /** Le prix des rituels annulés ou manqués, hors formule. */
  perduXof: number;
  parMotif: LigneDuMotif[];
};

const ORDRE_DES_MOTIFS: readonly MotifLu[] = ['elle', 'maison', 'absente', 'sans-reponse', 'non-dit', 'reportee'];

/** LES ANNULATIONS D'UN MOIS (« AAAA-MM »), par la date du rendez-vous.
    `borne` (jour compris) arrête le mois en cours à aujourd'hui, comme les
    tuiles du Bilan. Les taux se rapportent aux rendez-vous du mois ; un
    report n'y entre pas (il n'est pas perdu), il se compte à part. */
export function annulationsDuMois(rdvs: readonly RdvDuBilan[], mois: string, borne?: string): AnnulationsDuMois {
  const dedans = (iso: unknown): boolean =>
    typeof iso === 'string' && iso.slice(0, 7) === mois && (!borne || iso.slice(0, 10) <= borne);
  const lignes = new Map<MotifLu, LigneDuMotif>();
  const ajoute = (motif: MotifLu, xof: number) => {
    const l = lignes.get(motif) ?? { motif, n: 0, xof: 0 };
    l.n += 1; l.xof += xof;
    lignes.set(motif, l);
  };
  let rdv = 0; let annules = 0; let absentes = 0; let reportes = 0; let perduXof = 0;
  for (const a of rdvs) {
    const motif = motifDeLAnnulation(a);
    /* Repris à une autre date : son report reste un fait du mois où il
       devait avoir lieu, même si la nouvelle date tombe dans le même mois. */
    if (motif !== 'reportee' && a.reprogrammeDe && dedans(a.reprogrammeDe.date)) { reportes += 1; ajoute('reportee', 0); }
    if (!dedans(a.date)) continue;
    if (motif === 'reportee') { reportes += 1; ajoute('reportee', 0); continue; }
    rdv += 1;
    if (!motif) continue;
    const xof = a.couvert ? 0 : Math.max(0, Math.round(a.netXof || 0));
    perduXof += xof;
    if (motif === 'absente') absentes += 1; else annules += 1;
    ajoute(motif, xof);
  }
  const taux = (n: number): number | null => (rdv > 0 ? n / rdv : null);
  return {
    rdv, annules, absentes, reportes,
    tauxAnnulation: taux(annules), tauxAbsence: taux(absentes),
    perduXof,
    parMotif: ORDRE_DES_MOTIFS.map((m) => lignes.get(m)).filter((l): l is LigneDuMotif => !!l),
  };
}

/** Un taux dit en pour cent, à une décimale sous 10 % (« 4,2 % »). */
export const tauxDit = (t: number | null): string => {
  if (t === null) return '—';
  const p = t * 100;
  return `${(p < 10 && p > 0 ? Math.round(p * 10) / 10 : Math.round(p)).toString().replace('.', ',')} %`;
};
