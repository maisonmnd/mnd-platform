/* ══ MESURER OPALE — 2 décembre 2026 (audit du Trône B10, « construis ») ══

   « Depuis septembre, l'assistante a posé 13 rendez-vous, contre 23 pour Ma
   Couronne, 6 pour le site et 225 pour le comptoir. Rien ne dit combien de
   conversations deviennent un rendez-vous, combien passent à la main, ni ce
   que coûte un rendez-vous obtenu par Opale. » Proposé et validé : un
   tableau des demandes, des rendez-vous posés, du délai, des mains passées
   et de leurs motifs, du coût par rendez-vous obtenu.

   OPALE, ICI, C'EST CELLE DU WHATSAPP DE LA MAISON : la fonction
   `whatsapp-automate`, Claude par la clé d'API, depuis le 4 novembre 2026.
   L'Opale de l'ordinateur de Yéman (fonction `assistants-maison`, rendez-vous
   `source: 'assistant'`) tourne dans l'abonnement : elle n'entre ni dans les
   demandes ni dans le coût, seulement dans la ligne « par porte ».

   CE QUE LA BASE GARDE, ET QUE CE MODULE LIT (en lecture seule) :
     · `messages_wa` : chaque message d'Opale signé `parQui: 'Opale'`, avec
       l'étape où son tour laisse le fil (`main` : la main passe ;
       `confirme` : un rendez-vous posé ou déplacé) ; l'automate en réserve
       signe `auto: 'automate'` ; l'équipe signe de son nom ;
     · `fils_automate` (`fil-<numéro>`) : l'état du fil, SA DERNIÈRE main
       passée et son motif (`mainPasseeLe`, `motifMain`), et `opale` quand
       elle l'a tenu. Le fil ne garde que la dernière : une conversation
       passée deux fois à la main dit le motif de la seconde ;
     · `appointments` : `poseePar: 'Opale'` et `source: 'whatsapp'`
       (identifiant `rdv-wa-…`), `creeLe` ;
     · `mnd_opale_compte` : son compte du mois (appels, dollars), celui du
       livre des crédits (Pilotage › Les assistants).

   LES DÉFINITIONS (dites aussi à l'écran) :
     · une CONVERSATION est un numéro qui a écrit sur la période (hors
       équipe, hors demandes venues du site) ; une DEMANDE, une conversation
       à laquelle Opale a répondu sur la période ;
     · CONCLUE : Opale y a confirmé un rendez-vous (posé ou déplacé) ;
     · le TAUX : les rendez-vous qu'elle a posés, sur ses demandes ;
     · la RÉPONSE d'Opale : de son premier message resté sans réponse à sa
       réponse (médiane) ; JUSQU'AU RENDEZ-VOUS : du premier message de
       l'échange (sans silence de plus de 24 heures) à sa confirmation ;
     · une MAIN PASSÉE : un tour d'Opale qui laisse le fil à l'équipe (son
       message, ou sans un mot : un vocal pas compris) ; REPRISE par
       l'équipe, par Opale (dix minutes sans personne, elle reprend), ou par
       personne dans les 24 heures ;
     · le COÛT se tient AU MOIS (le compteur n'a pas de jour) : la dépense
       du mois sur les rendez-vous qu'elle a posés ce mois-là.

   SES PRIX : Opale a toujours été comptée aux prix d'Opus 5.5 (4 $ et 20 $
   par million de jetons, cache relu 0,20 $, cache écrit 5 $), par sa table
   à elle jusqu'au 1er décembre 2026, par la table unique ensuite
   (ia-budget-pur, audit A8). Les deux disent les mêmes prix : novembre se
   compare à décembre, et l'écran le dit.

   MODULE PUR : aucune lecture, aucune horloge. Le jour se compte au salon
   (`momentDuSalon`) ; l'instant présent vient de l'écran. Éprouvé par
   `node scripts/verifie-mesurer-opale.mjs` (et `--prouve`). */
import { cleWa, MOTIF_DIT, type MotifDeLaMain } from './automate-wa';
import { OPALE } from './opale-pur';
import { momentDuSalon, jourDuSalonPlus } from './calendrier';

/** Le premier mois d'Opale sur le WhatsApp de la Maison (4 novembre 2026). */
export const PREMIER_MOIS_D_OPALE = '2026-11';
/** Le premier mois compté par la table unique des prix (audit A8). */
export const PREMIER_MOIS_DE_LA_TABLE_UNIQUE = '2026-12';
/** La période par défaut : les trente derniers jours, aujourd'hui compris. */
export const JOURS_PAR_DEFAUT = 30;
/** Un silence plus long clôt un échange (le délai jusqu'au rendez-vous). */
export const SILENCE_QUI_CLOT_UN_ECHANGE_MS = 24 * 3_600_000;
/** Une main que personne ne reprend en 24 heures est « sans reprise ». */
export const REPRISE_AU_PLUS_MS = 24 * 3_600_000;
/** Les messages d'un même tour d'Opale partent en quelques secondes. */
export const MEME_TOUR_MS = 2 * 60_000;
/** Les signatures des messages partis tout seuls (ni Opale, ni l'automate,
    ni une personne) : celles que `whatsapp-automate` reconnaît. */
export const SIGNATURES_AUTOMATIQUES: readonly string[] = ['Le Trône', 'Assistant Maison', 'Gérard', 'la Maison, automatiquement'];

/* ── CE QUE L'ÉCRAN LUI DONNE ─────────────────────────────────────────── */

/** Un message de `messages_wa`, tel que le Trône le garde. */
export type MessageLu = {
  numero?: string; sens?: string; quand?: string; parQui?: string; auto?: string;
  modele?: string; etape?: string; branchId?: string; canal?: string;
};
/** Une ligne de `fils_automate` (seules les `fil-` servent). */
export type FilLu = {
  id?: string; numero?: string; etape?: string; motifMain?: string; mainPasseeLe?: string;
  mainDeLaReception?: boolean; opale?: { dernierTourLe?: string } | null; branchId?: string;
};
/** Un rendez-vous, et sa valeur au catalogue du jour (calculée par l'écran). */
export type RdvLu = { source?: string; poseePar?: string; creeLe?: string; status?: string; valeurXof?: number };
/** Une ligne du compte d'Opale (`mnd_opale_compte`, une clé par mois). */
export type LigneDuCompte = { usd?: unknown; appels?: unknown };

export type Auteur = 'cliente' | 'opale' | 'automate' | 'equipe' | 'automatique';

/** QUI A ÉCRIT : la règle de `quiDuMessageWa` (whatsapp-automate), à ceci près
    qu'un modèle de Meta envoyé à la main par une personne reste une réponse
    de l'équipe. Une sonde, une demande venue du site : personne. */
export function auteurDuMessage(m: MessageLu): Auteur | null {
  if (m.canal === 'site') return null;
  if (m.sens === 'entrant') return 'cliente';
  if (m.sens !== 'sortant') return null;
  const par = String(m.parQui ?? '').trim();
  if (par === OPALE) return 'opale';
  if (m.auto === 'automate') return 'automate';
  if (m.auto) return 'automatique';
  if (!par || SIGNATURES_AUTOMATIQUES.includes(par) || par.startsWith('Perle')) return 'automatique';
  return 'equipe';
}

/* ── LA PÉRIODE ───────────────────────────────────────────────────────── */

export type Periode = { genre: '30-jours' | 'mois'; du: string; au: string; mois?: string };

const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « novembre 2026 » */
export const moisDit = (mois: string): string => {
  const [a, m] = mois.split('-').map(Number);
  return a && m >= 1 && m <= 12 ? `${MOIS_LONGS[m - 1]} ${a}` : mois;
};

/** Les trente derniers jours, aujourd'hui (au salon) compris. */
export const periodeDes30Jours = (aujourdhui: string): Periode =>
  ({ genre: '30-jours', du: jourDuSalonPlus(aujourdhui, -(JOURS_PAR_DEFAUT - 1)), au: aujourdhui });

/** Un mois (« 2026-11 »), jusqu'à aujourd'hui s'il est en cours. */
export function periodeDuMois(mois: string, aujourdhui: string): Periode {
  const du = `${mois}-01`;
  const fin = jourDuSalonPlus(`${jourDuSalonPlus(du, 32).slice(0, 7)}-01`, -1);
  return { genre: 'mois', du, au: fin < aujourdhui ? fin : aujourdhui, mois };
}

/** Les mois d'Opale, du plus récent au premier (novembre 2026). */
export function moisDOpale(aujourdhui: string): string[] {
  const out: string[] = [];
  let m = aujourdhui.slice(0, 7);
  while (m >= PREMIER_MOIS_D_OPALE && out.length < 120) {
    out.push(m);
    m = jourDuSalonPlus(`${m}-01`, -1).slice(0, 7);
  }
  return out;
}

/** « du 3 novembre au 2 décembre 2026 », « novembre 2026 ». */
export function periodeDite(p: Periode): string {
  if (p.genre === 'mois' && p.mois) return moisDit(p.mois);
  const jour = (iso: string, an: boolean) => {
    const [a, m, j] = iso.split('-').map(Number);
    return `${j === 1 ? '1er' : j} ${MOIS_LONGS[m - 1] ?? ''}${an ? ` ${a}` : ''}`;
  };
  return `du ${jour(p.du, p.du.slice(0, 4) !== p.au.slice(0, 4))} au ${jour(p.au, true)}`;
}

/** Le jour au salon d'un instant ISO ; vide s'il ne se lit pas. */
export function jourDeLInstant(iso: string | undefined): string {
  const t = Date.parse(String(iso ?? ''));
  return Number.isFinite(t) ? momentDuSalon(t).jour : '';
}
const dans = (jour: string, p: Periode): boolean => !!jour && jour >= p.du && jour <= p.au;

/* ── LES PORTES D'UN RENDEZ-VOUS ──────────────────────────────────────── */

export type Porte = 'opale' | 'automate' | 'perle' | 'assistants' | 'couronne' | 'site' | 'comptoir' | 'autre';
export const PORTE_DITE: Record<Porte, string> = {
  opale: 'Opale, sur le WhatsApp de la Maison',
  automate: 'L’automate en réserve',
  perle: 'Perle, d’un toucher sur WhatsApp',
  assistants: 'Les assistants d’ordinateur (Opale, Onyx)',
  couronne: 'Ma Couronne',
  site: 'Le site',
  comptoir: 'Le comptoir',
  autre: 'Une autre porte',
};
export const ORDRE_DES_PORTES: readonly Porte[] = ['opale', 'automate', 'perle', 'assistants', 'couronne', 'site', 'comptoir', 'autre'];

/** Par où un rendez-vous est entré. Opale sur WhatsApp : `source` whatsapp ET
    `poseePar` Opale ; l'Opale de l'ordinateur pose en `source` assistant. */
export function porteDuRdv(r: RdvLu): Porte {
  const s = String(r.source ?? '');
  const par = String(r.poseePar ?? '');
  if (s === 'whatsapp') return par === OPALE ? 'opale' : par === 'Perle' ? 'perle' : 'automate';
  if (s === 'assistant') return 'assistants';
  if (s === 'couronne') return 'couronne';
  if (s === 'site') return 'site';
  if (s === 'trone' || s === '') return 'comptoir';
  return 'autre';
}

/* ── LES FAITS, PRÉPARÉS UNE FOIS ─────────────────────────────────────── */

type Msg = { cle: string; auteur: Auteur; ms: number; jour: string; etape: string };
type Fil = { cle: string; motif: string; mainMs: number; mainJour: string; deLOpale: boolean };
type Rdv = { porte: Porte; jour: string; mois: string; status: string; valeurXof: number };

export type Faits = { conversations: Map<string, Msg[]>; fils: Map<string, Fil>; rdvs: Rdv[] };

export type EntreesDeLaMesure = {
  messages: readonly MessageLu[];
  fils: readonly FilLu[];
  rdvs: readonly RdvLu[];
  /** La branche : un message ou un fil d'une autre branche ne compte pas ;
      sans branche dite, il compte (la règle des Conversations). */
  branchId?: string;
  /** Les numéros à écarter (l'équipe, ses essais), en clés `cleWa`. */
  ecartes?: ReadonlySet<string>;
};

const deLaBranche = (b: string | undefined, branchId: string | undefined): boolean => !branchId || !b || b === branchId;

export function prepareLesFaits(o: EntreesDeLaMesure): Faits {
  const ecartes = o.ecartes ?? new Set<string>();
  const conversations = new Map<string, Msg[]>();
  for (const m of o.messages ?? []) {
    if (!m || !deLaBranche(m.branchId, o.branchId)) continue;
    const auteur = auteurDuMessage(m);
    const cle = cleWa(m.numero);
    const ms = Date.parse(String(m.quand ?? ''));
    if (!auteur || !cle || !Number.isFinite(ms) || ecartes.has(cle)) continue;
    const l = conversations.get(cle) ?? [];
    l.push({ cle, auteur, ms, jour: momentDuSalon(ms).jour, etape: String(m.etape ?? '') });
    conversations.set(cle, l);
  }
  for (const l of conversations.values()) l.sort((a, b) => a.ms - b.ms);
  const fils = new Map<string, Fil>();
  for (const f of o.fils ?? []) {
    if (!f || (f.id && !String(f.id).startsWith('fil-')) || !deLaBranche(f.branchId, o.branchId)) continue;
    const cle = cleWa(f.numero ?? String(f.id ?? '').replace(/^fil-/, ''));
    const mainMs = Date.parse(String(f.mainPasseeLe ?? ''));
    if (!cle || ecartes.has(cle) || !Number.isFinite(mainMs)) continue;
    const tour = Date.parse(String(f.opale?.dernierTourLe ?? ''));
    /* LA MAIN QU'OPALE A PASSÉE : son tour l'a écrite (la marque de la
       réception) et aucun tour de l'automate ne l'a suivie. */
    const deLOpale = !!f.opale && f.mainDeLaReception === true && Number.isFinite(tour) && mainMs <= tour + 60_000;
    fils.set(cle, { cle, motif: String(f.motifMain ?? ''), mainMs, mainJour: momentDuSalon(mainMs).jour, deLOpale });
  }
  const rdvs: Rdv[] = [];
  for (const r of o.rdvs ?? []) {
    if (!r) continue;
    const jour = jourDeLInstant(r.creeLe);
    if (!jour) continue;
    const v = Number(r.valeurXof);
    rdvs.push({ porte: porteDuRdv(r), jour, mois: jour.slice(0, 7), status: String(r.status ?? ''), valeurXof: Number.isFinite(v) && v > 0 ? Math.round(v) : 0 });
  }
  return { conversations, fils, rdvs };
}

/* ── LA MESURE D'UNE PÉRIODE ──────────────────────────────────────────── */

export type MotifCompte = { motif: string; dit: string; n: number };

export type MesureDOpale = {
  periode: Periode;
  /** Les numéros qui ont écrit sur la période (hors équipe, hors site). */
  ontEcrit: number;
  /** Les conversations auxquelles Opale a répondu. */
  demandes: number;
  /** Les demandes qu'elle a conclues par une confirmation (posé ou déplacé). */
  conclues: number;
  /** Les demandes passées à la main, non conclues. */
  aLaMain: number;
  /** Les demandes ni conclues ni passées : en cours, ou sans suite. */
  sansSuite: number;
  rdv: { poses: number; honores: number; annules: number; enCours: number; valeurXof: number };
  /** Les rendez-vous qu'elle a posés, sur ses demandes. */
  taux: number | null;
  mains: {
    /** Les tours qui ont laissé le fil à l'équipe, dont sans un mot. */
    passages: number; silencieuses: number;
    /** Les demandes passées au moins une fois à la main. */
    conversations: number;
    /** Le motif de la dernière main de chaque demande (le fil ne garde qu'elle). */
    parMotif: MotifCompte[]; motifNonGarde: number;
    repriseEquipe: number; repriseOpale: number; sansReprise: number; enAttente: number;
    delaiDeRepriseMs: number | null;
  };
  delais: { reponseMs: number | null; reponses: number; jusquAuRdvMs: number | null; echanges: number };
  /** L'automate en réserve : quand Opale est au plafond, freinée, ou éteinte. */
  automate: { conversations: number; mains: number; rdv: number };
  /** Les conversations où une personne de l'équipe a écrit. */
  equipe: number;
  parPorte: { porte: Porte; dit: string; n: number }[];
};

export function mediane(valeurs: readonly number[]): number | null {
  const v = valeurs.filter((x) => Number.isFinite(x)).slice().sort((a, b) => a - b);
  if (v.length === 0) return null;
  const k = Math.floor(v.length / 2);
  return v.length % 2 ? v[k] : Math.round((v[k - 1] + v[k]) / 2);
}

const motifDit = (m: string): string => (MOTIF_DIT as Record<string, string>)[m] ?? 'un autre motif';

export function mesureSurLesFaits(f: Faits, p: Periode, maintenantMs: number): MesureDOpale {
  let ontEcrit = 0;
  let demandes = 0;
  let conclues = 0;
  let aLaMain = 0;
  let equipe = 0;
  let autoConv = 0;
  let autoMains = 0;
  let passages = 0;
  let silencieuses = 0;
  let convMains = 0;
  let motifNonGarde = 0;
  const motifs = new Map<string, number>();
  const reprises = { equipe: 0, opale: 0, personne: 0, attente: 0 };
  const delaisDeReprise: number[] = [];
  const reponses: number[] = [];
  const jusquAuRdv: number[] = [];

  /* La main passée à `t` : qui la reprend le premier, dans les 24 heures.
     Ce qu'Opale envoie dans le même tour (le plan, son lien) n'est pas une
     reprise : elle ne reprend qu'à un message d'elle, dix minutes après. */
  const reprise = (l: readonly Msg[], t: number) => {
    const suite = l.find((m) => m.ms > t && (m.auteur === 'equipe' || ((m.auteur === 'opale' || m.auteur === 'automate') && m.ms - t > MEME_TOUR_MS)));
    if (suite && suite.ms - t <= REPRISE_AU_PLUS_MS) {
      if (suite.auteur === 'equipe') { reprises.equipe += 1; delaisDeReprise.push(suite.ms - t); } else reprises.opale += 1;
    } else if (maintenantMs - t < REPRISE_AU_PLUS_MS) reprises.attente += 1;
    else reprises.personne += 1;
  };

  for (const [cle, l] of f.conversations) {
    const ici = l.filter((m) => dans(m.jour, p));
    if (!ici.some((m) => m.auteur === 'cliente')) continue;
    ontEcrit += 1;
    if (ici.some((m) => m.auteur === 'equipe')) equipe += 1;
    if (ici.some((m) => m.auteur === 'automate')) {
      autoConv += 1;
      autoMains += ici.filter((m) => m.auteur === 'automate' && m.etape === 'main').length;
    }

    /* LES RÉPONSES : un message d'elle attend jusqu'à la première réponse
       d'Opale, de l'automate ou d'une personne ; un message parti tout seul
       (un rappel, une confirmation) ne répond pas. */
    let attendDepuis: number | null = null;
    for (const m of l) {
      if (m.auteur === 'cliente') { if (attendDepuis === null) attendDepuis = m.ms; continue; }
      if (m.auteur === 'automatique') continue;
      if (attendDepuis !== null && m.auteur === 'opale' && dans(m.jour, p)) reponses.push(m.ms - attendDepuis);
      attendDepuis = null;
    }

    const opale = ici.filter((m) => m.auteur === 'opale');
    if (opale.length === 0) continue;
    demandes += 1;

    /* CONCLUE : le premier « confirme » de chaque échange ; l'échange remonte
       jusqu'au premier message d'elle sans silence de plus de 24 heures. */
    const confirmes = opale.filter((m) => m.etape === 'confirme');
    if (confirmes.length) conclues += 1;
    let debutVu = -1;
    for (const c of confirmes) {
      const i = l.indexOf(c);
      let debut: number | null = null;
      for (let k = i; k >= 0; k -= 1) {
        if (k < i && l[k + 1].ms - l[k].ms > SILENCE_QUI_CLOT_UN_ECHANGE_MS) break;
        if (l[k].auteur === 'cliente') debut = l[k].ms;
      }
      if (debut === null || debut === debutVu) continue;
      debutVu = debut;
      jusquAuRdv.push(c.ms - debut);
    }

    /* LES MAINS : ses tours qui laissent le fil à l'équipe, et la main sans
       un mot que seul le fil a gardée. */
    const mains = opale.filter((m) => m.etape === 'main');
    const fil = f.fils.get(cle);
    const filIci = !!fil && fil.deLOpale && dans(fil.mainJour, p);
    const silencieuse = filIci && !l.some((m) => m.auteur === 'opale' && m.etape === 'main' && Math.abs(m.ms - fil!.mainMs) <= 5 * 60_000);
    for (const m of mains) { passages += 1; reprise(l, m.ms); }
    if (silencieuse) { passages += 1; silencieuses += 1; reprise(l, fil!.mainMs); }
    if (mains.length || silencieuse) {
      convMains += 1;
      if (!confirmes.length) aLaMain += 1;
      if (filIci && fil!.motif) motifs.set(fil!.motif, (motifs.get(fil!.motif) ?? 0) + 1);
      else motifNonGarde += 1;
    }
  }

  const ici = f.rdvs.filter((r) => dans(r.jour, p));
  const d_opale = ici.filter((r) => r.porte === 'opale');
  const rdv = {
    poses: d_opale.length,
    honores: d_opale.filter((r) => r.status === 'honoré').length,
    annules: d_opale.filter((r) => r.status === 'annulé').length,
    enCours: d_opale.filter((r) => r.status !== 'honoré' && r.status !== 'annulé').length,
    valeurXof: d_opale.filter((r) => r.status !== 'annulé').reduce((s, r) => s + r.valeurXof, 0),
  };
  const parPorte = ORDRE_DES_PORTES.map((porte) => ({ porte, dit: PORTE_DITE[porte], n: ici.filter((r) => r.porte === porte).length }));
  return {
    periode: p,
    ontEcrit, demandes, conclues, aLaMain, sansSuite: Math.max(0, demandes - conclues - aLaMain),
    rdv,
    taux: demandes > 0 ? Math.round((rdv.poses / demandes) * 1000) / 1000 : null,
    mains: {
      passages, silencieuses, conversations: convMains,
      parMotif: [...motifs.entries()].map(([motif, n]) => ({ motif, dit: motifDit(motif), n }))
        .sort((a, b) => b.n - a.n || a.motif.localeCompare(b.motif)),
      motifNonGarde,
      repriseEquipe: reprises.equipe, repriseOpale: reprises.opale, sansReprise: reprises.personne, enAttente: reprises.attente,
      delaiDeRepriseMs: mediane(delaisDeReprise),
    },
    delais: { reponseMs: mediane(reponses), reponses: reponses.length, jusquAuRdvMs: mediane(jusquAuRdv), echanges: jusquAuRdv.length },
    automate: { conversations: autoConv, mains: autoMains, rdv: ici.filter((r) => r.porte === 'automate').length },
    equipe,
    parPorte,
  };
}

/** La mesure d'une période, faits préparés compris. */
export const mesureDOpale = (o: EntreesDeLaMesure & { periode: Periode; maintenantMs: number }): MesureDOpale =>
  mesureSurLesFaits(prepareLesFaits(o), o.periode, o.maintenantMs);

/* ── LE COÛT, MOIS PAR MOIS ───────────────────────────────────────────── */

export type CoutDuMois = {
  mois: string;
  usd: number;
  appels: number;
  demandes: number;
  rdv: number;
  /** La dépense du mois sur ses rendez-vous posés ce mois-là ; sans rendez-vous, rien. */
  parRendezVous: number | null;
  parDemande: number | null;
  enCours: boolean;
  /** Comment le mois a été compté : sa table à elle (avant le 1er décembre
      2026), ou la table unique. Les prix d'Opus 5.5 sont les mêmes. */
  prix: 'table-d-opale' | 'table-unique';
};

const positif = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const auCentimeDeCent = (v: number): number => Math.round(v * 10_000) / 10_000;

export function coutDuMois(f: Faits, compte: unknown, mois: string, aujourdhui: string, maintenantMs: number): CoutDuMois {
  const l = (compte && typeof compte === 'object' && !Array.isArray(compte) ? (compte as Record<string, LigneDuCompte | undefined>)[mois] : undefined) ?? {};
  const usd = auCentimeDeCent(positif(l.usd));
  const m = mesureSurLesFaits(f, periodeDuMois(mois, aujourdhui), maintenantMs);
  return {
    mois, usd, appels: Math.round(positif(l.appels)), demandes: m.demandes, rdv: m.rdv.poses,
    parRendezVous: m.rdv.poses > 0 ? auCentimeDeCent(usd / m.rdv.poses) : null,
    parDemande: m.demandes > 0 ? auCentimeDeCent(usd / m.demandes) : null,
    enCours: mois === aujourdhui.slice(0, 7),
    prix: mois < PREMIER_MOIS_DE_LA_TABLE_UNIQUE ? 'table-d-opale' : 'table-unique',
  };
}

/** Le coût de chaque mois d'Opale, du plus récent au premier. */
export const coutsDOpale = (f: Faits, compte: unknown, aujourdhui: string, maintenantMs: number): CoutDuMois[] =>
  moisDOpale(aujourdhui).map((mois) => coutDuMois(f, compte, mois, aujourdhui, maintenantMs));

/* ── LES MOTS ─────────────────────────────────────────────────────────── */

/** « 40 s », « 3 min », « 1 h 05 », « 2 j 4 h ». */
export function dureeDite(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '—';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${String(min % 60).padStart(2, '0')}`;
  return `${Math.floor(h / 24)} j ${h % 24} h`;
}

/** « 12 % » ; rien à diviser : un tiret. */
export const tauxDit = (t: number | null): string => (t === null ? '—' : `${Math.round(t * 100)} %`);

export const NOTE_DES_PRIX: Record<CoutDuMois['prix'], string> = {
  'table-d-opale': 'compté par la table d’Opale, aux prix d’Opus 5.5 que la table unique a repris le 1er décembre 2026 : il se compare',
  'table-unique': 'compté par la table unique des prix (livre des crédits)',
};

/** Les motifs du Trône, pour le banc. */
export type { MotifDeLaMain };
