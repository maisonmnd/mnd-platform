/* LE PONT DES ASSISTANTS · 15 décembre 2026.

   Demande de Yéman : « un système où Opale et Onyx s'échangent des
   informations, pour que tous les changements, modifications, instructions
   qu'Onyx a pour Opale y parviennent ; une sorte de pont qui les relie ; un
   pont d'échange ou de transfert d'information et d'exécution. »

   Ce qui existait : les relais (section 9 de la charte), un genre fermé et
   cent caractères passés au filtre des faits ; et les consignes, de la
   direction vers un assistant. Rien d'un assistant à l'autre qui porte une
   vraie instruction, un changement de règle, une question, et sa réponse.

   LE PONT : une table `assistants_pont` (0290). Un message va d'un assistant
   à un autre, avec un GENRE (information, changement, instruction, question),
   un OBJET (une ligne), un CONTENU (jusqu'à deux mille caractères), des FAITS
   structurés (le numéro, la fiche, le rendez-vous, un jour, une heure), une
   PRIORITÉ, et un fil (`repondA`). Il est LIVRÉ EXACTEMENT UNE FOIS dans les
   deux sens : à celui qui le reçoit (« déposé » devient « reçu » à sa
   lecture), puis à celui qui l'a déposé (le retour : en cours, fait, refusé,
   une question, un oui attendu), par `pont.lire` à chaque passage et par le
   guetteur toutes les 60 secondes.

   L'EXÉCUTION suit les trois niveaux de la charte (section 0) : ce qui est
   sûr se fait seul (un rendez-vous, une note, une recherche, un réglage de
   son propre tour), ce qui est un message, de l'argent ou un effacement passe
   en carte au porteur de celui qui exécute (« oui attendu »), et ce qui est
   hors de son domaine ou contraire à la charte se refuse, avec le pourquoi.

   CE QU'UN MESSAGE DU PONT NE PORTE JAMAIS : la phrase d'un message privé
   (pas de guillemets : un pont ne cite pas), un numéro de téléphone dans le
   texte (il a son champ), le texte d'une conversation d'un proche ou de la
   famille (section 5). La direction lit tout le pont dans Les assistants.

   Ce module est PUR (ni Supabase, ni DOM) : il est partagé par la fonction
   `assistants-maison` (pont.deposer, pont.lire, pont.repondre), l'écran « Les
   assistants » (le panneau « Le pont »), la ligne de commande, le guetteur
   et le banc `verifie-le-pont`. */

import { momentDit } from './consignes-pur';

/* ── Les genres ─────────────────────────────────────────────────────── */

/* ⟨genres-du-pont⟩ La contrainte `assistants_pont_genre` de 0290 porte
   exactement cette liste : le banc tient les deux ensemble. */
export const GENRES_DU_PONT = ['information', 'changement', 'instruction', 'question'] as const;
export type GenreDuPont = typeof GENRES_DU_PONT[number];

export const GENRE_DU_PONT_DIT: Record<GenreDuPont, string> = {
  information: 'Information', changement: 'Changement', instruction: 'Instruction', question: 'Question',
};

/** Ce que le genre attend de celui qui reçoit. */
export const GENRE_ATTEND: Record<GenreDuPont, string> = {
  information: 'à prendre en compte, puis le dire',
  changement: 'à appliquer dès maintenant à ton tour, puis le dire',
  instruction: 'à exécuter dans ton domaine, seul ou en carte, puis le dire',
  question: 'à répondre, en faits',
};

export const estGenreDuPont = (g: unknown): g is GenreDuPont => typeof g === 'string' && (GENRES_DU_PONT as readonly string[]).includes(g);

/* ── Les statuts ────────────────────────────────────────────────────── */

/* ⟨statuts-du-pont⟩ La contrainte `assistants_pont_statut` de 0290 porte
   exactement cette liste. */
export const STATUTS_DU_PONT = ['depose', 'recu', 'en-cours', 'fait', 'refuse', 'question', 'oui-attendu'] as const;
export type StatutDuPont = typeof STATUTS_DU_PONT[number];

export const STATUT_DU_PONT_DIT: Record<StatutDuPont, string> = {
  depose: 'Déposé', recu: 'Reçu', 'en-cours': 'En cours', fait: 'Fait', refuse: 'Refusé', question: 'Une question', 'oui-attendu': 'Oui attendu',
};

/** Pas encore lu par celui qui le reçoit : ce que le guetteur signale. */
export const STATUTS_NOUVEAUX_DU_PONT: readonly StatutDuPont[] = ['depose'];
/** Ce que `pont.lire` rend à celui qui reçoit : tout ce qui n'est pas clos. */
export const STATUTS_OUVERTS_DU_PONT: readonly StatutDuPont[] = ['depose', 'recu', 'en-cours', 'question', 'oui-attendu'];
/** Clos : plus rien à faire de ce côté. */
export const STATUTS_CLOS_DU_PONT: readonly StatutDuPont[] = ['fait', 'refuse'];
/** Ce que celui qui reçoit répond par `pont.repondre` (« reçu » se pose seul, à la lecture). */
export const STATUTS_DE_LA_REPONSE_DU_PONT: readonly StatutDuPont[] = ['en-cours', 'fait', 'refuse', 'question', 'oui-attendu'];

export const estStatutDuPont = (s: unknown): s is StatutDuPont => typeof s === 'string' && (STATUTS_DU_PONT as readonly string[]).includes(s);
export const estNouveauSurLePont = (statut: string | null | undefined): boolean => (STATUTS_NOUVEAUX_DU_PONT as readonly string[]).includes(String(statut ?? ''));
export const estClosSurLePont = (statut: string | null | undefined): boolean => (STATUTS_CLOS_DU_PONT as readonly string[]).includes(String(statut ?? ''));

/** Les mots de la ligne de commande, et leurs synonymes. */
export function statutDeLaReponseDuPont(mot: unknown): StatutDuPont | null {
  const m = String(mot ?? '').trim().toLowerCase();
  if (m === 'en-cours' || m === 'encours' || m === 'cours') return 'en-cours';
  if (m === 'fait' || m === 'faite' || m === 'pris-en-compte') return 'fait';
  if (m === 'refuse' || m === 'refusé' || m === 'refusee' || m === 'refusée') return 'refuse';
  if (m === 'question') return 'question';
  if (m === 'oui-attendu' || m === 'oui') return 'oui-attendu';
  return null;
}

/* ── Les priorités ──────────────────────────────────────────────────── */

export const PRIORITES_DU_PONT = ['normale', 'pressee'] as const;
export type PrioriteDuPont = typeof PRIORITES_DU_PONT[number];
export const estPrioriteDuPont = (p: unknown): p is PrioriteDuPont => typeof p === 'string' && (PRIORITES_DU_PONT as readonly string[]).includes(p);

/* ── Les bornes ─────────────────────────────────────────────────────── */

export const OBJET_AU_PLUS = 120;
export const CONTENU_AU_PLUS = 2000;
export const COMPTE_RENDU_AU_PLUS = 1000;
export const FAITS_AU_PLUS = 1500;
export const CLES_DE_FAITS_AU_PLUS = 12;
export const MESSAGES_LUS_AU_PLUS = 50;
/** Un message périme au plus quatorze jours après son dépôt, s'il demande à périmer. */
export const PERIME_AU_PLUS_MIN = 14 * 24 * 60;
/** Le guetteur regarde toutes les 60 secondes : la ligne qu'il écrit porte le début de l'objet. */
export const DEBUT_DE_L_OBJET = 60;

const sansControle = (t: string) => t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

/** Un numéro de téléphone dans un texte : huit chiffres de suite, une fois
    ôtés les espaces, points et tirets. Une date écrite 2026-12-18 (ou
    2026-12-18T10:00) n'en est pas un : elle est ôtée avant. */
export const aUnNumero = (t: string): boolean =>
  /\d{8,}/.test(t.replace(/\b\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?\b/g, ' ').replace(/[\s.-]/g, ''));

/** Un texte du pont : détouré, borné, sans guillemets (un pont ne cite
    jamais un message), sans numéro de téléphone (il a son champ). */
export function texteDuPont(t: unknown, auPlus: number, quoi: string): { ok: true; texte: string } | { ok: false; motif: string; detail: string } {
  const x = sansControle(String(t ?? '')).replace(/\r\n/g, '\n').trim();
  if (!x) return { ok: false, motif: `${quoi}-vide`, detail: `${quoi} est vide` };
  if (x.length > auPlus) return { ok: false, motif: `${quoi}-trop-long`, detail: `${quoi} : ${auPlus} caractères au plus` };
  if (/[«»"“”„]/.test(x)) return { ok: false, motif: `${quoi}-cite`, detail: `${quoi} : des guillemets ; un pont ne cite jamais un message` };
  if (aUnNumero(x)) return { ok: false, motif: `${quoi}-numero`, detail: `${quoi} : un numéro ; la clé du numéro a son champ` };
  return { ok: true, texte: x };
}

export const objetDuPont = (t: unknown) => texteDuPont(t, OBJET_AU_PLUS, 'objet');
export const contenuDuPont = (t: unknown) => texteDuPont(t, CONTENU_AU_PLUS, 'contenu');
export const compteRenduDuPont = (t: unknown) => texteDuPont(t, COMPTE_RENDU_AU_PLUS, 'compte-rendu');

/* ── Les faits : ce que l'autre exécute, jamais une phrase ───────────── */

export type FaitsDuPont = Record<string, string | number | boolean | string[]>;

const CLE_SAINE = /^[a-zA-Z][a-zA-Z0-9]{0,30}$/;
/** Les clés qui portent un numéro de téléphone, et peuvent donc porter huit chiffres. */
const CLES_DE_NUMERO = new Set(['numeroCle', 'prevenir', 'numero']);

/** Les faits d'un message : un objet plat, douze clés au plus, des valeurs
    courtes (texte, nombre, oui/non, liste de textes), sans guillemets, sans
    numéro hors des clés de numéro, mille cinq cents caractères en tout. */
export function faitsDuPont(f: unknown): { ok: true; faits: FaitsDuPont | null } | { ok: false; motif: string; detail: string } {
  if (f === undefined || f === null) return { ok: true, faits: null };
  if (typeof f !== 'object' || Array.isArray(f)) return { ok: false, motif: 'faits-illisibles', detail: 'les faits sont un objet' };
  const entrees = Object.entries(f as Record<string, unknown>);
  if (entrees.length === 0) return { ok: true, faits: null };
  if (entrees.length > CLES_DE_FAITS_AU_PLUS) return { ok: false, motif: 'faits-trop-nombreux', detail: `${CLES_DE_FAITS_AU_PLUS} clés au plus` };
  const faits: FaitsDuPont = {};
  const valeurSaine = (cle: string, v: unknown): string | null => {
    if (typeof v !== 'string') return 'une valeur qui n est ni un texte, ni un nombre, ni oui/non';
    const t = sansControle(v).trim();
    if (!t) return null;
    if (t.length > 200) return `${cle} : 200 caractères au plus`;
    if (/[«»"“”„]/.test(t)) return `${cle} : des guillemets`;
    if (!CLES_DE_NUMERO.has(cle) && aUnNumero(t)) return `${cle} : un numéro hors de son champ`;
    return null;
  };
  for (const [cle, v] of entrees) {
    if (!CLE_SAINE.test(cle)) return { ok: false, motif: 'faits-cle', detail: `une clé illisible : ${cle.slice(0, 20)}` };
    if (typeof v === 'number') { if (!Number.isFinite(v)) return { ok: false, motif: 'faits-valeur', detail: `${cle} : un nombre illisible` }; faits[cle] = v; continue; }
    if (typeof v === 'boolean') { faits[cle] = v; continue; }
    if (Array.isArray(v)) {
      if (v.length > 20) return { ok: false, motif: 'faits-valeur', detail: `${cle} : vingt éléments au plus` };
      const liste: string[] = [];
      for (const x of v) { const m = valeurSaine(cle, x); if (m) return { ok: false, motif: 'faits-valeur', detail: m }; liste.push(sansControle(String(x)).trim()); }
      faits[cle] = liste; continue;
    }
    const m = valeurSaine(cle, v);
    if (m) return { ok: false, motif: 'faits-valeur', detail: m };
    faits[cle] = sansControle(String(v)).trim();
  }
  if (JSON.stringify(faits).length > FAITS_AU_PLUS) return { ok: false, motif: 'faits-trop-longs', detail: `${FAITS_AU_PLUS} caractères en tout` };
  return { ok: true, faits };
}

/* ── Le message, tel que la table le garde et l'écran le lit ────────── */

export type MessageDuPont = {
  id: string;
  de: string;
  pour: string;
  genre: GenreDuPont;
  objet: string;
  contenu: string;
  faits?: FaitsDuPont | null;
  numeroCle?: string | null;
  clientId?: string | null;
  rdvId?: string | null;
  priorite: PrioriteDuPont;
  repondA?: string | null;
  statut: StatutDuPont;
  compteRendu?: string | null;
  decisionId?: string | null;
  quand: string;
  recuLe?: string | null;
  traiteLe?: string | null;
  perimeLe?: string | null;
  /** Le dernier changement d'état à porter à celui qui a déposé, et quand il l'a vu. */
  retourLe?: string | null;
  retourVuLe?: string | null;
  notifieLe?: string | null;
};

export const pontPerime = (m: Pick<MessageDuPont, 'perimeLe'>, maintenantMs: number): boolean => {
  const p = Date.parse(m.perimeLe ?? '');
  return Number.isFinite(p) && p <= maintenantMs;
};

/* ── Le dépôt ───────────────────────────────────────────────────────── */

export type DepotLu = {
  pour: string; genre: GenreDuPont; objet: string; contenu: string; faits: FaitsDuPont | null;
  numeroCle: string | null; clientId: string | null; rdvId: string | null; priorite: PrioriteDuPont; repondA: string | null; perimeDansMin: number | null;
};

/** Ce qu'un assistant dépose, relu champ par champ. `numeroCle` est déjà
    passé par `numeroCle()` du contrat (8 à 15 chiffres) ou null. */
export function depotDuPont(o: {
  moi: string; pour: unknown; genre: unknown; objet: unknown; contenu: unknown; faits?: unknown;
  numeroCle?: string | null; clientId?: unknown; rdvId?: unknown; priorite?: unknown; repondA?: unknown; perimeDansMin?: unknown;
}): { ok: true; d: DepotLu } | { ok: false; motif: string; detail?: string } {
  const pour = String(o.pour ?? '').trim().toLowerCase();
  if (!pour) return { ok: false, motif: 'pour-invalide', detail: 'à quel assistant' };
  if (pour === o.moi) return { ok: false, motif: 'pour-invalide', detail: 'un pont ne se tend pas vers soi-même' };
  if (!estGenreDuPont(o.genre)) return { ok: false, motif: 'genre-inconnu', detail: GENRES_DU_PONT.join(', ') };
  const objet = objetDuPont(o.objet);
  if (!objet.ok) return { ok: false, motif: objet.motif, detail: objet.detail };
  const contenu = contenuDuPont(o.contenu);
  if (!contenu.ok) return { ok: false, motif: contenu.motif, detail: contenu.detail };
  const faits = faitsDuPont(o.faits);
  if (!faits.ok) return { ok: false, motif: faits.motif, detail: faits.detail };
  const priorite = o.priorite === undefined || o.priorite === null || o.priorite === '' ? 'normale' : o.priorite;
  if (!estPrioriteDuPont(priorite)) return { ok: false, motif: 'priorite-inconnue', detail: PRIORITES_DU_PONT.join(', ') };
  const idSain = (v: unknown): string | null => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(v.trim()) ? v.trim() : null);
  const repondA = o.repondA === undefined || o.repondA === null || o.repondA === '' ? null : idSain(o.repondA);
  if (o.repondA && !repondA) return { ok: false, motif: 'repond-a-invalide' };
  let perimeDansMin: number | null = null;
  if (o.perimeDansMin !== undefined && o.perimeDansMin !== null) {
    const n = Number(o.perimeDansMin);
    if (!Number.isFinite(n) || n < 1) return { ok: false, motif: 'perime-invalide', detail: 'des minutes, au moins une' };
    perimeDansMin = Math.min(Math.round(n), PERIME_AU_PLUS_MIN);
  }
  return {
    ok: true,
    d: {
      pour, genre: o.genre, objet: objet.texte, contenu: contenu.texte, faits: faits.faits,
      numeroCle: o.numeroCle ?? null, clientId: idSain(o.clientId), rdvId: idSain(o.rdvId), priorite, repondA, perimeDansMin,
    },
  };
}

/* ── La réponse de celui qui reçoit ─────────────────────────────────── */

export type ReponseDuPontLue = { statut: StatutDuPont; compteRendu: string | null; decisionId: string | null };

/** `pont.repondre` : qui passe à quoi, avec quoi.
    - d'un message ouvert (déposé, reçu, en cours, une question posée) : en
      cours, fait, refusé, question, oui attendu ;
    - d'un « oui attendu » (la carte est tranchée) : fait ou refusé seulement ;
    - un compte rendu est exigé pour fait, refusé, question, oui attendu ;
      pour « en cours », il est libre ;
    - « oui attendu » exige la carte (`decision`), déposée avant SANS --notifier. */
export function reponseDuPont(o: { actuel: string; statut: unknown; compteRendu?: unknown; decision?: unknown })
  : { ok: true; r: ReponseDuPontLue } | { ok: false; motif: string; detail?: string } {
  const statut = statutDeLaReponseDuPont(o.statut);
  if (!statut) return { ok: false, motif: 'statut-inconnu', detail: STATUTS_DE_LA_REPONSE_DU_PONT.join(', ') };
  if (estClosSurLePont(o.actuel)) return { ok: false, motif: 'deja-clos', detail: `le message est ${STATUT_DU_PONT_DIT[o.actuel as StatutDuPont] ?? o.actuel}` };
  if (!(STATUTS_OUVERTS_DU_PONT as readonly string[]).includes(o.actuel)) return { ok: false, motif: 'statut-inconnu', detail: `état actuel illisible : ${String(o.actuel).slice(0, 20)}` };
  if (o.actuel === 'oui-attendu' && statut !== 'fait' && statut !== 'refuse') {
    return { ok: false, motif: 'apres-le-oui', detail: 'après la carte, on clôt : fait ou refusé' };
  }
  if (statut === 'oui-attendu' && o.actuel === 'oui-attendu') return { ok: false, motif: 'apres-le-oui', detail: 'jamais un second oui' };
  const brut = String(o.compteRendu ?? '').trim();
  let compteRendu: string | null = null;
  if (brut) {
    const cr = compteRenduDuPont(brut);
    if (!cr.ok) return { ok: false, motif: cr.motif, detail: cr.detail };
    compteRendu = cr.texte;
  } else if (statut !== 'en-cours') {
    return { ok: false, motif: 'compte-rendu-vide', detail: `${STATUT_DU_PONT_DIT[statut]} : dis ce qui est fait, pourquoi, ou ta question` };
  }
  const decisionId = typeof o.decision === 'string' && o.decision.trim() ? o.decision.trim() : null;
  if (statut === 'oui-attendu' && !decisionId) return { ok: false, motif: 'decision-manquante', detail: 'la carte déposée par decision deposer' };
  if (statut !== 'oui-attendu' && decisionId) return { ok: false, motif: 'decision-hors-oui', detail: 'la carte ne se donne qu avec oui-attendu' };
  return { ok: true, r: { statut, compteRendu, decisionId } };
}

/* ── Ce que dit l'écran ─────────────────────────────────────────────── */

export type LigneDuPont = { pastille: string; ton: 'fait' | 'attente' | 'alerte' | 'refus'; ligne: string; attend: string | null };

/** La pastille d'un message : « Pris en compte » pour une information ou un
    changement fait, « Répondu » pour une question faite, « Fait » pour une
    instruction. */
export function pastilleDuPont(m: Pick<MessageDuPont, 'genre' | 'statut'>): { pastille: string; ton: LigneDuPont['ton'] } {
  switch (m.statut) {
    case 'fait':
      if (m.genre === 'information' || m.genre === 'changement') return { pastille: 'Pris en compte', ton: 'fait' };
      if (m.genre === 'question') return { pastille: 'Répondu', ton: 'fait' };
      return { pastille: 'Fait', ton: 'fait' };
    case 'refuse': return { pastille: 'Refusé', ton: 'refus' };
    case 'oui-attendu': return { pastille: 'Oui attendu', ton: 'alerte' };
    case 'question': return { pastille: 'Une question', ton: 'attente' };
    case 'en-cours': return { pastille: 'En cours', ton: 'attente' };
    case 'recu': return { pastille: 'Reçu', ton: 'attente' };
    default: return { pastille: 'Déposé', ton: 'attente' };
  }
}

/** La pastille, la petite ligne des heures, et ce qui attend. */
export function ligneDuPont(m: MessageDuPont, ctx: { nomDe: (id: string) => string; dortDit: ((id: string) => string | null) | null }, maintenantMs: number): LigneDuPont {
  const { pastille, ton } = pastilleDuPont(m);
  const morceaux = [`${ctx.nomDe(m.de)} pour ${ctx.nomDe(m.pour)}`, `déposé ${momentDit(m.quand, maintenantMs)}`];
  if (m.priorite === 'pressee') morceaux.push('pressé');
  if (m.recuLe) morceaux.push(`reçu ${momentDit(m.recuLe, maintenantMs)}`);
  if (m.traiteLe && estClosSurLePont(m.statut)) morceaux.push(`${m.statut === 'refuse' ? 'refusé' : 'fait'} ${momentDit(m.traiteLe, maintenantMs)}`);
  if (pontPerime(m, maintenantMs) && !estClosSurLePont(m.statut)) morceaux.push('périmé');
  const attend = m.statut === 'depose' && ctx.dortDit ? ctx.dortDit(m.pour) : null;
  return { pastille: pontPerime(m, maintenantMs) && !estClosSurLePont(m.statut) ? 'Périmé' : pastille, ton, ligne: morceaux.join(' · '), attend };
}

/** Les faits, en lignes « clé : valeur » pour l'écran ; les listes jointes par une virgule. */
export const faitsDits = (f: FaitsDuPont | null | undefined): { cle: string; valeur: string }[] =>
  Object.entries(f ?? {}).map(([cle, v]) => ({ cle, valeur: Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'oui' : 'non') : String(v) }));

/* ── Le guetteur et la notification ─────────────────────────────────── */

/** Le début d'un texte sur une ligne. */
export const debutDeLObjet = (t: string, auPlus = DEBUT_DE_L_OBJET): string => {
  const x = String(t ?? '').replace(/\s+/g, ' ').trim();
  return x.length > auPlus ? `${x.slice(0, auPlus - 1).trimEnd()}…` : x;
};
/** UNE ligne par message nouveau pour moi (le guetteur la recopie, le banc les compare). */
export const ligneDuGuetteurDuPont = (m: { id: string; de: string; genre: string; objet: string }): string =>
  `pont ${m.id} de ${m.de} : ${m.genre} · ${debutDeLObjet(m.objet)}`;
/** UNE ligne par retour sur un message que j'ai déposé. */
export const ligneDuRetourDuPont = (m: { id: string; pour: string; statut: string; objet: string }): string =>
  `retour ${m.id} de ${m.pour} : ${m.statut} · ${debutDeLObjet(m.objet)}`;

/** La notification au porteur de celui qui reçoit, quand un message pressé
    arrive et qu'il dort : jamais un nom de cliente, jamais l'objet. */
export const notificationDuPont = (nomDe: string, nomPour: string): { titre: string; corps: string } =>
  ({ titre: `Un message pressé attend ${nomPour}`, corps: `${nomDe} a déposé un message sur le pont ; ${nomPour} dort. Relancez-le d'un clic.` });

/** Le passage dit combien attendent : des nombres seulement. */
export type PontAuPassage = { nouveaux: number; ouverts: number; retours: number };
