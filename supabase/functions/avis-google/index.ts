/* ═══════════════════════════════════════════════════════════════════
   AVIS-GOOGLE — la fonction planifiée qui demande un avis à la première venue.

   « Je veux l'envoi sans main » (Yéman, 19 août 2026). Réveillée par le cron
   toutes les heures d'ouverture, elle :
     ① ne fait RIEN tant que l'interrupteur « avis sans main » des Paramètres
        est éteint (`mnd_auto_config.avisAuto`) — c'est la Maison qui allume,
        pas une clé posée en douce ;
     ② lit les factures SOLDÉES des deux derniers jours (fuseau du salon) ;
     ③ décide pour chaque tête QUAND REDEMANDER (26 octobre 2026, Yéman) :
        sa première venue réglée ; puis une fois tous les six mois (après la
        dernière demande partie ou le dernier avis relié) ; et à CHAQUE
        passage pour celle qui a laissé 1 à 3 étoiles (on la reconquiert).
        Copie de `demandeDAvisPermise` (src/shared/avis-fiches-pur.ts) ;
        verifie-les-avis-relies tient la copie ;
     ④ envoie le modèle WhatsApp approuvé ({{1}} prénom, {{2}} lien d'avis)
        par l'API Meta SI les clés sont posées (WA_TOKEN, WA_PHONE_ID,
        WA_TEMPLATE_AVIS) — sinon elle passe, sans bruit : le comptoir garde
        son geste d'un tap ;
     ⑤ consigne CHAQUE tentative dans la table `envois` (0043), identifiant
        DÉTERMINISTE `env-<facture>-wa-avis` : le cron peut se réveiller dix
        fois, une cliente n'est jamais écrite deux fois ;
     ⑥ ce qu'elle a laissé se lit dans `mnd_avis_fiches` (le lien avis ↔
        fiche, « C'est elle ») et `mnd_avis_google` (le relevé, avec la
        note) ; ce qu'on lui a demandé, dans `envois`. Une pièce refusée est
        consignée « sans-envoi » avec son pourquoi.
   Un GET sans clé rend la version (405) : c'est le contrôle de santé.

   AUCUN SECRET ICI. Tout vient de l'environnement de la fonction
   (supabase secrets set …) — ce fichier vit dans un dépôt public.

   Déploiement : Supabase → Edge Functions → New function « avis-google »
   → coller CE FICHIER ENTIER → Deploy. Puis le cron et le modèle Meta
   (voir docs/BRANCHER-ENVOIS.md, étape 5).
   ═══════════════════════════════════════════════════════════════════ */

import { createClient } from 'npm:@supabase/supabase-js@2';

const TZ = 'Africa/Porto-Novo'; // le fuseau du salon — pas celui du serveur

/* Le lien d'avis de la Maison — public par nature (c'est celui qu'on DONNE).
   La valeur vivante est dans Paramètres (`mnd_auto_config.reviewLink`) ;
   ceci n'est que le repli, identique au défaut du Trône. */
const REVIEW_LINK_DEFAUT = 'https://g.page/r/CYEt1s4BqvZDEBE/review';

type Ligne = { qty: number; unitXof: number; discountPct?: number; discountXof?: number };
type Versement = { date?: string; amountXof: number };
/* ══ UNE VENUE SAISIE APRÈS COUP NE REÇOIT RIEN — 13 septembre 2026 ══════
   « Chaque fois que je pose un rendez-vous dans le passé, n'envoie aucun
   WhatsApp, aucun rappel, rien à la cliente par l'API » (Yéman).

   La facture d'un rituel posé APRÈS son heure (un carnet rattrapé, une venue
   notée le soir) ne déclenche pas la demande d'avis. Le juge est le même que
   dans confirmation-rdv et `shared/agenda.ts` : l'instant du rendez-vous,
   comparé à l'instant de sa pose, signé par la base (0092) sinon `creeLe`. */
const momentDuRdv = (a: { date: string; time?: string }): number => {
  const h = /^\d{1,2}:\d{2}$/.test(a.time ?? '') ? (a.time as string).padStart(5, '0') : '23:59';
  return new Date(`${a.date}T${h}:00+01:00`).getTime();
};

const poseApresSonHeure = (a: { date: string; time?: string; creeLe?: string }, poseLe?: string): boolean => {
  const quand = Date.parse(poseLe ?? a.creeLe ?? '');
  return Number.isFinite(quand) && momentDuRdv(a) <= quand;
};

// deno-lint-ignore no-explicit-any
const posesSignees = async (sb: any, ids: string[]): Promise<Map<string, string>> => {
  const m = new Map<string, string>();
  if (ids.length === 0) return m;
  const { data, error } = await sb.from('traces').select('piece_id, fait_le')
    .eq('table_name', 'appointments').eq('operation', 'pose').in('piece_id', ids);
  if (error) return m;
  for (const r of (data ?? []) as { piece_id: string; fait_le: string }[]) {
    if (!m.has(r.piece_id)) m.set(r.piece_id, r.fait_le);
  }
  return m;
};

type RdvLie = {
  id: string;
  date: string;
  time?: string;
  creeLe?: string;
  invoiceId?: string;
  payments?: { invoiceId?: string }[];
};

type Piece = {
  id: string;
  branchId?: string;
  apptId?: string;
  kind: string;
  clientId?: string;
  clientName?: string;
  date: string;
  lines?: Ligne[];
  globalDiscountPct?: number;
  globalDiscountXof?: number;
  status?: string;
  payments?: Versement[];
};
/* ══ LE PRÉNOM COMPOSÉ — 7 novembre 2026 ══════════════════════════════════
   « Quand on leur écrit, on écrive toujours, dans leur rendez-vous et dans
   leur messagerie WhatsApp, tout le prénom composé » (Yéman) : le prénom
   d'usage de la fiche, sinon celui que le Trône devine du nom. Recopié de
   `src/shared/civilite.ts` entre ses repères ; verifie-le-prenom-d-usage
   et le banc des douze lunes tiennent la copie. */
/* ⟨prenom-d-usage⟩ */
/** LES PRÉNOMS QUI SE COMPOSENT (liste du 7 novembre 2026) : en tête d'un nom
    de trois mots ou plus sans NOM en capitales, ils prennent le mot suivant. */
const PRENOMS_QUI_SE_COMPOSENT: readonly string[] = ['Marie', 'Anne', 'Jean', 'Paul', 'Pierre', 'Louis'];
/** Les particules d'un nom de famille : « de », « da », « d'Agbo »… */
const PARTICULE_DU_NOM = /^(?:de|da|do|dos|das|du|des|di|del|della|van|von|le|la|d['’]\S*)$/i;
/** Un mot tout en capitales : au moins deux lettres, accents compris, l'apostrophe et le trait d'union admis. */
const motEnCapitales = (m: string): boolean => /^[\p{Lu}'’-]+$/u.test(m) && (m.match(/\p{Lu}/gu) ?? []).length >= 2;
/** La capitale d'un second prénom écrit en minuscules ; rien d'autre ne bouge. */
const capitaleDuSecond = (m: string): string => (/^\p{Ll}/u.test(m) ? `${m.charAt(0).toUpperCase()}${m.slice(1)}` : m);

/** LE PRÉNOM QUE LE TRÔNE DEVINE d'un nom complet (les règles 2 à 5). Le
    trait d'union se recolle dans le prénom, jamais vers un NOM en capitales
    (« Awa - KOSSI » reste deux mots). */
const prenomDevine = (nom: unknown): string => {
  const mots = String(nom ?? '').trim().replace(/\s+/g, ' ')
    .replace(/(\S+) ?- ?(?=(\S+))/g, (tout: string, g: string, d: string) => (motEnCapitales(g) || motEnCapitales(d) ? tout : `${g}-`))
    .split(' ').filter(Boolean);
  if (mots.length === 0) return '';
  const nomDeFamille = mots.findIndex((m, i) => i > 0 && motEnCapitales(m));
  if (nomDeFamille > 0) {
    const fin = mots.findIndex((m, i) => i > 0 && (i >= nomDeFamille || !/^\p{L}/u.test(m)));
    const prenoms = mots.slice(0, fin);
    while (prenoms.length > 1 && PARTICULE_DU_NOM.test(prenoms[prenoms.length - 1])) prenoms.pop();
    return prenoms.map((m, i) => (i > 0 && !PARTICULE_DU_NOM.test(m) ? capitaleDuSecond(m) : m)).join(' ');
  }
  const premier = mots[0].toLowerCase();
  const second = mots[1] ?? '';
  if (mots.length >= 3 && PRENOMS_QUI_SE_COMPOSENT.some((p) => p.toLowerCase() === premier) && /^\p{L}/u.test(second) && !PARTICULE_DU_NOM.test(second)) {
    return `${mots[0]} ${capitaleDuSecond(second)}`;
  }
  return mots[0];
};

/** LE PRÉNOM D'USAGE d'une cliente : celui de sa fiche, sinon celui que le
    Trône devine de son nom. `repli` sert quand la fiche manque mais qu'un nom
    est connu ailleurs (le rendez-vous, la demande du site). */
const prenomDUsage = (c: { name?: unknown; prenomUsage?: unknown } | null | undefined, repli?: unknown): string => {
  const note = String(c?.prenomUsage ?? '').trim().replace(/\s+/g, ' ');
  return note || prenomDevine(c?.name ?? repli);
};
/* ⟨/prenom-d-usage⟩ */
/* ══ MADAME NAFFI — 2 octobre 2026 ═════════════════════════════════════
   La Maison écrit « Madame Naffi » : la civilité de la fiche, puis le prénom.
   Une fiche qui ne dit rien est une dame ; une fiche au masculin d'avant ce
   jour est « Monsieur ». Recopié de `src/shared/civilite.ts` (une fonction
   Edge ne lit rien du dépôt) ; `verifie-civilite` tient la copie. */
const appelDe = (d: { name?: unknown; prenomUsage?: unknown; civilite?: unknown; auMasculin?: unknown } | null | undefined, repli?: unknown): string => {
  const civ = d?.civilite === 'monsieur' || d?.civilite === 'mademoiselle' || d?.civilite === 'madame'
    ? d.civilite : d?.auMasculin === true ? 'monsieur' : '';
  /* Tout le prénom composé (7 novembre 2026) : « Mme Anne Marie », jamais « Mme Anne ». */
  const prenom = prenomDUsage(d, repli);
  /* La civilité inconnue ne se suppose plus (13 octobre 2026) : le prénom seul. */
  if (!civ) return prenom || 'Madame, Monsieur';
  /* Abrégée devant le prénom (28 octobre 2026) : « M. Jean-Luc », « Mme Shadé » ; seule, en entier. */
  if (prenom) return `${civ === 'monsieur' ? 'M.' : civ === 'mademoiselle' ? 'Mlle' : 'Mme'} ${prenom}`;
  return civ === 'monsieur' ? 'Monsieur' : civ === 'mademoiselle' ? 'Mademoiselle' : 'Madame';
};

type Fiche = { id: string; name?: string; phone?: string };

/* ══ LA SALLE D'ATTENTE — 2 octobre 2026 ═══════════════════════════════
   « Est-ce possible d'intercepter un message qui part vers chez un client ?
   D'arrêter l'envoi à cause de l'heure tardive ou autre raison, erreur… »
   (Yéman). Cette fonction ne s'adresse plus à la cliente : elle DÉPOSE son
   message dans le journal des envois, statut « en-attente », avec son heure
   de départ (dix minutes de salle, jamais pendant les heures calmes) et son
   colis. Le facteur `envois-partent`, réveillé chaque minute, le porte, sauf
   si une main l'a retenu depuis le Trône.

   SI LE FACTEUR SE TAIT depuis plus de cinq minutes, on envoie comme avant :
   mieux vaut un message parti sans salle qu'un message déposé que personne ne
   porterait.

   LE CALCUL EST RECOPIÉ de `src/shared/salle-des-envois.ts` ; le harnais
   `verifie-la-salle-des-envois` tient les deux ensemble. */
const DECALAGE_DU_SALON_H = 1;
type ReglesDeLaSalle = { salleMin: number; calmeDe: number; calmeA: number };
const REGLES_PAR_DEFAUT: ReglesDeLaSalle = { salleMin: 10, calmeDe: 20, calmeA: 8 };
const FACTEUR_VIVANT_MS = 5 * 60_000;
function reglesDepuis(cfg: { salleMin?: unknown; calmeDe?: unknown; calmeA?: unknown } | null | undefined): ReglesDeLaSalle {
  const n = (v: unknown, min: number, max: number, defaut: number): number => {
    const x = Number(v);
    return Number.isFinite(x) && x >= min && x <= max ? Math.round(x) : defaut;
  };
  return {
    salleMin: n(cfg?.salleMin, 1, 120, REGLES_PAR_DEFAUT.salleMin),
    calmeDe: n(cfg?.calmeDe, 0, 23, REGLES_PAR_DEFAUT.calmeDe),
    calmeA: n(cfg?.calmeA, 0, 23, REGLES_PAR_DEFAUT.calmeA),
  };
}
const heureDuSalon = (ms: number): number => {
  const d = new Date(ms + DECALAGE_DU_SALON_H * 3_600_000);
  return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
};
function dansLesHeuresCalmes(ms: number, r: ReglesDeLaSalle): boolean {
  if (r.calmeDe === r.calmeA) return false;
  const h = heureDuSalon(ms);
  return r.calmeDe < r.calmeA ? (h >= r.calmeDe && h < r.calmeA) : (h >= r.calmeDe || h < r.calmeA);
}
function finDesHeuresCalmes(ms: number, r: ReglesDeLaSalle): number {
  const local = new Date(ms + DECALAGE_DU_SALON_H * 3_600_000);
  const fin = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), r.calmeA, 0, 0) - DECALAGE_DU_SALON_H * 3_600_000;
  return fin > ms ? fin : fin + 86_400_000;
}
function heureDeDepart(maintenantMs: number, r: ReglesDeLaSalle): { partA: number; calme: boolean } {
  const apresLaSalle = maintenantMs + r.salleMin * 60_000;
  if (!dansLesHeuresCalmes(apresLaSalle, r)) return { partA: apresLaSalle, calme: false };
  return { partA: finDesHeuresCalmes(apresLaSalle, r), calme: true };
}
const facteurVivant = (vuLe: string | undefined | null, maintenantMs: number): boolean => {
  const t = Date.parse(vuLe ?? '');
  return Number.isFinite(t) && maintenantMs - t <= FACTEUR_VIVANT_MS && t - maintenantMs <= FACTEUR_VIVANT_MS;
};
/* ── fin du calcul recopié ── */

/** Ce qu'une ligne déposée porte en plus de son identité : quand elle part,
    à qui (le prénom, pour l'écran de la salle) et de quoi l'envoyer. */
const depot = (maintenantMs: number, r: ReglesDeLaSalle, colis: Record<string, unknown>, prenom?: string, partAChoisi?: number): Record<string, unknown> => {
  /* `partAChoisi` (vos étoiles, 22 novembre 2026) : l'heure que la règle a déjà posée hors des heures calmes. */
  const { partA, calme } = partAChoisi !== undefined ? { partA: partAChoisi, calme: false } : heureDeDepart(maintenantMs, r);
  return {
    deposeLe: new Date(maintenantMs).toISOString(), partA: new Date(partA).toISOString(),
    ...(calme ? { calme: true } : {}), ...(prenom ? { prenom } : {}), colis,
  };
};
/** Les verdicts qui ne verrouillent pas : un raté se retente, un message
    périmé (rendez-vous déplacé pendant l'attente) peut se redéposer. */
const SE_RETENTE = new Set(['échec', 'périmé']);

/** Ce que la pièce a reçu — le journal des versements, sinon la pièce payée
    entière (les pièces d'avant le 17 août n'ont pas de journal). */
const regleXof = (p: Piece): number =>
  p.payments && p.payments.length > 0
    ? p.payments.reduce((s, v) => s + (v.amountXof || 0), 0)
    : (p.status === 'payée' ? totalXof(p) : 0);

const totalXof = (p: Piece): number => {
  const sub = (p.lines ?? []).reduce((s, l) =>
    s + Math.max(0, l.qty * l.unitXof * (1 - (l.discountPct ?? 0) / 100) - (l.discountXof ?? 0)), 0);
  return Math.max(0, Math.round(sub * (1 - (p.globalDiscountPct ?? 0) / 100)) - (p.globalDiscountXof ?? 0));
};

/** Le jour du DERNIER argent entré — c'est lui qui date le solde. */
const jourDuSolde = (p: Piece): string =>
  (p.payments && p.payments.length > 0
    ? p.payments.map((v) => v.date ?? '').sort().at(-1) ?? p.date
    : p.date);

/** Numéro béninois → format international sans « + » (exigé par Meta) —
    même règle que rappels-j1. */
const numeroIntl = (brut: string | undefined): string | null => {
  const d = (brut ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};

/* 2026-11-22-a · VOS ÉTOILES (« easy, rapide et sans prise de tête. Laissez-nous
   vos étoiles, beauté. Stratégique, ça vient au bon moment ! », Yéman). La
   demande part à l'heure des étoiles (le soir même à 19 h par défaut,
   `mnd_auto_config.etoiles`), avec le modèle `vos_etoiles` et son bouton dès
   que Meta l'a approuvé (WA_TEMPLATE_ETOILES ; sinon l'ancien, à la nouvelle
   heure). Le bouton porte un jeton : `{ action: 'etoiles', jeton }`, sans clé,
   note le toucher et rend le lien de Google. Un seul rappel le lendemain
   (WA_TEMPLATE_ETOILES_RAPPEL) pour celle qui n'a pas touché ; jamais touché,
   la Maison redemande à sa prochaine venue, un mois plus tard au plus tôt.
   La règle est dans src/shared/etoiles-pur.ts (bloc ⟨etoiles⟩). */
const VERSION = '2026-12-01-a · un STOP qui tient sa promesse (audit A9) : la demande d’étoiles et son rappel ne partent plus à qui a dit STOP (sa fiche ou son numéro), ni à une fiche archivée : écrites telles qu’elles partiraient, mais « écarté », la raison dite (peutOnLuiEcrire), au dépôt comme quand le facteur se tait ; 2026-11-22-a · vos étoiles : à leur heure, un bouton, un seul rappel si elle ne l’a pas touché';
/* ══ ARRÊTÉ D'AVANCE, MODÈLE EN PAUSE — 5 novembre 2026 (ce qui va partir) ══
   « Ne pas envoyer » (la direction, depuis l'onglet « À venir ») et
   l'interrupteur « En service / En pause » d'un modèle. Recopié À
   L'IDENTIQUE de `src/shared/arret-d-avance-pur.ts` ; le banc des douze
   lunes (R8) compare la copie. NE RIEN RETOUCHER ENTRE LES REPÈRES. ══ */
/* ⟨arret-d-avance⟩ */
/** Un message arrêté d'avance : sa clé, qui l'a arrêté et quand ; « Remettre » pose `remisLe`. */
type ArretDAvance = { id?: string; cle?: string; arreteLe?: string; arretePar?: string; remisLe?: string; remisPar?: string; [k: string]: unknown };
/** Un modèle Meta en pause chez nous : `enPause` vrai, qui, quand, pourquoi ; « Reprendre » le remet à faux. */
type PauseDuModele = { id?: string; modele?: string; enPause?: boolean; par?: string; le?: string; motif?: string; parOpale?: boolean; [k: string]: unknown };
/** Ce que la porte d'avance décide d'une ligne. `repli` : le modèle est en pause, son repli part à sa place. */
type VerdictDAvance =
  | { verdict: 'arrete'; cle: string; par: string; le: string; motif: string }
  | { verdict: 'en-pause'; modele: string; motif: string }
  | { verdict: 'repli'; modele: string; motif: string };
/** Ce qu'une ligne d'envoi porte et que la clé lit. */
type LigneDAvance = {
  id?: unknown; type?: unknown; genre?: unknown; apptId?: unknown; seanceId?: unknown; invoiceId?: unknown; rang?: unknown;
  clientId?: unknown; teteId?: unknown; subId?: unknown; campagneId?: unknown; dateRdv?: unknown; anniversaire?: unknown;
  colis?: { genre?: unknown; modele?: unknown; repli?: { modele?: unknown } | null } | null;
  [k: string]: unknown;
};

/** Le mot qui ouvre le détail d'une ligne arrêtée d'avance : le Trône le lit. */
const MARQUE_DE_L_ARRET = 'arrêté d’avance';
/** Opale signale un modèle au deuxième « non remis » de suite, le met en pause au cinquième. */
const NON_REMIS_SIGNALE_AU = 2;
const NON_REMIS_EN_PAUSE_AU = 5;

const motDAvance = (v: unknown): string => String(v ?? '').trim();

/** LA CLÉ D'UN MESSAGE : la même pour la prévision, la ligne en salle et la
    ligne prise par le facteur. Une ligne que rien ne décrit n'est qu'elle-même. */
function cleDuMessage(l: LigneDAvance | null | undefined): string {
  const type = motDAvance(l?.type);
  const id = motDAvance(l?.id);
  const rdv = motDAvance(l?.apptId);
  if ((type === 'rappel-j1' || type === 'confirmation' || type === 'reprise-j3') && rdv) return `${type}:${rdv}`;
  if (type === 'point-apres' || type === 'point-avant') {
    const seance = motDAvance(l?.seanceId) || rdv;
    if (seance) return `${type}:${seance}`;
  }
  if (type === 'relance-facture') {
    const m = /^rl-(.+)-(\d+)-whatsapp$/.exec(id);
    if (m) return `relance:${m[1]}:${m[2]}`;
    if (motDAvance(l?.invoiceId) && motDAvance(l?.rang)) return `relance:${motDAvance(l?.invoiceId)}:${motDAvance(l?.rang)}`;
  }
  if (type === 'rappel-echeance' || type === 'prix-revu') {
    const m = /^(?:rv|pr)-(.+)-whatsapp$/.exec(id);
    if (m) return `${type === 'prix-revu' ? 'prix-revu' : 'echeance'}:${m[1]}`;
  }
  if (type === 'fete-de-couronne') {
    const m = /^fc-(.+)-(\d{4})-whatsapp$/.exec(id);
    if (m) return `fete:${m[1]}:${m[2]}`;
  }
  if (type === 'avis-google' && motDAvance(l?.invoiceId)) return `avis:${motDAvance(l?.invoiceId)}`;
  if (type === 'papier-de-la-piece' && motDAvance(l?.invoiceId)) return `papier:${motDAvance(l?.invoiceId)}`;
  if (type === 'campagne' && motDAvance(l?.campagneId)) return `campagne:${motDAvance(l?.campagneId)}:${motDAvance(l?.clientId)}`;
  if (type === 'gerard') {
    const genre = motDAvance(l?.genre);
    const jour = /^gerard-(\d{4}-\d{2}-\d{2})-/.exec(id)?.[1] ?? '';
    if (genre === 'garder' && rdv) return `garder:${rdv}`;
    if (genre === 'anniversaire' && motDAvance(l?.clientId) && jour) return `anniv:${motDAvance(l?.clientId)}:${jour.slice(0, 4)}`;
    if (genre && motDAvance(l?.clientId) && jour) return `perle:${genre}:${motDAvance(l?.clientId)}:${jour}`;
  }
  return `ligne:${id}`;
}

/** L'ARRÊT EN VIGUEUR pour cette clé, ou null. Remis après le dernier arrêt : plus d'arrêt. */
function arretEnVigueur(cle: string, arrets: readonly (ArretDAvance | null | undefined)[] | null | undefined): ArretDAvance | null {
  if (!cle) return null;
  for (const a of arrets ?? []) {
    if (!a || motDAvance(a.cle ?? a.id) !== cle || !motDAvance(a.arreteLe)) continue;
    if (motDAvance(a.remisLe) && motDAvance(a.remisLe) >= motDAvance(a.arreteLe)) continue;
    return a;
  }
  return null;
}

/** LE MODÈLE EST-IL EN PAUSE ? La pause en vigueur, ou null. */
function modeleEnPause(modele: unknown, pauses: readonly (PauseDuModele | null | undefined)[] | null | undefined): PauseDuModele | null {
  const m = motDAvance(modele);
  if (!m) return null;
  for (const p of pauses ?? []) if (p && motDAvance(p.modele ?? p.id) === m && p.enPause === true) return p;
  return null;
}

/** « mercredi 4 novembre 2026 à 21 h 40 », à l'heure de Cotonou (UTC + 1, sans heure d'été). */
function momentDAvance(iso: unknown): string {
  const t = Date.parse(motDAvance(iso));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + 3_600_000);
  const JOURS_DITS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const j = d.getUTCDate();
  const mi = d.getUTCMinutes();
  return `${JOURS_DITS[d.getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS_DITS[d.getUTCMonth()]} ${d.getUTCFullYear()} à ${d.getUTCHours()} h${mi ? ` ${String(mi).padStart(2, '0')}` : ''}`;
}

/** LA PORTE D'AVANCE : l'arrêt de la direction d'abord, quel que soit le
    canal (le SMS d'un rappel arrêté ne part pas non plus) ; puis, pour un
    modèle WhatsApp, la pause : son repli part s'il en a un qui n'est pas en
    pause, sinon rien. `null` : rien ne l'arrête ici. */
function laPorteDAvance(
  l: LigneDAvance | null | undefined,
  o: { arrets?: readonly (ArretDAvance | null | undefined)[] | null; pauses?: readonly (PauseDuModele | null | undefined)[] | null },
): VerdictDAvance | null {
  const cle = cleDuMessage(l);
  const arret = arretEnVigueur(cle, o.arrets);
  if (arret) {
    const par = motDAvance(arret.arretePar) || 'la direction';
    const le = motDAvance(arret.arreteLe);
    const quand = momentDAvance(le);
    return { verdict: 'arrete', cle, par, le, motif: `${MARQUE_DE_L_ARRET} par ${par}${quand ? `, ${quand}` : ''}` };
  }
  if (motDAvance(l?.colis?.genre) !== 'whatsapp') return null;
  const modele = motDAvance(l?.colis?.modele);
  const pause = modeleEnPause(modele, o.pauses);
  if (!pause) return null;
  const repli = motDAvance(l?.colis?.repli?.modele);
  if (repli && repli !== modele && !modeleEnPause(repli, o.pauses)) {
    return { verdict: 'repli', modele: repli, motif: `le modèle ${modele} est en pause : ${repli} part à sa place` };
  }
  const par = motDAvance(pause.par);
  return { verdict: 'en-pause', modele, motif: `le modèle ${modele} est en pause${par ? ` (${par === 'Opale' ? 'mis en pause par Opale' : `par ${par}`})` : ''}` };
}

/** CE QUE LA LIGNE DEVIENT quand elle ne part pas. Arrêtée : « écarté », par
    qui l'a arrêtée ; le colis reste, « Remettre » peut la rendre tant que
    son heure n'est pas passée. En pause : « périmé », marqué par Opale (les
    fonctions ne la redéposent pas). Un repli n'écrit rien : la ligne part. */
function ligneRetenueDAvance(v: VerdictDAvance, maintenantIso: string): Record<string, unknown> | null {
  if (v.verdict === 'arrete') {
    return { statut: 'écarté', ecartePar: v.par, ecarteLe: maintenantIso, detail: v.motif, arretDAvance: { cle: v.cle, par: v.par, le: v.le } };
  }
  if (v.verdict === 'en-pause') return { statut: 'périmé', detail: `retenu par Opale : ${v.motif}`, modeleEnPause: v.modele };
  return null;
}

/** LA SÉRIE DES « NON REMIS » d'un modèle : du plus récent au plus ancien, les
    messages sortants que WhatsApp a jugés, comptés tant qu'ils sont « non
    remis ». Un message encore en route ne compte ni pour ni contre. */
function serieDeNonRemis(messages: readonly ({ sens?: unknown; etat?: unknown; quand?: unknown } | null | undefined)[]): number {
  const juges = messages
    .filter((m): m is { sens?: unknown; etat?: unknown; quand?: unknown } => !!m && motDAvance(m.sens) === 'sortant'
      && ['non-remis', 'remis', 'lu'].includes(motDAvance(m.etat)) && Number.isFinite(Date.parse(motDAvance(m.quand))))
    .sort((a, b) => Date.parse(motDAvance(b.quand)) - Date.parse(motDAvance(a.quand)));
  let n = 0;
  for (const m of juges) {
    if (motDAvance(m.etat) !== 'non-remis') break;
    n += 1;
  }
  return n;
}

/** CE QU'OPALE FAIT D'UNE SÉRIE : rien, le signaler, ou mettre le modèle en pause. */
function veilleDuModele(serie: number): 'rien' | 'signale' | 'pause' {
  if (serie >= NON_REMIS_EN_PAUSE_AU) return 'pause';
  if (serie >= NON_REMIS_SIGNALE_AU) return 'signale';
  return 'rien';
}

/** Ce qu'une fonction donne pour lire : la base, telle que le client Supabase la présente. */
type BaseDAvance = { from(t: string): { select(c: string): { range(de: number, a: number): PromiseLike<{ data: unknown[] | null; error: unknown }> } } };
/** LA LECTURE AU DÉPÔT : une fonction qui dépose lit les arrêts et les pauses
    une fois par passage. Une lecture qui échoue n'arrête rien ici : le
    facteur, lui, ne laisse rien partir sans les avoir lus. */
async function litLesArretsEtLesPauses(sb: BaseDAvance): Promise<{ arrets: ArretDAvance[]; pauses: PauseDuModele[] }> {
  const lis = async (t: string): Promise<Record<string, unknown>[]> => {
    try {
      const { data, error } = await sb.from(t).select('id, data').range(0, 4999);
      if (error) return [];
      return ((data ?? []) as { id?: unknown; data?: Record<string, unknown> | null }[]).map((r) => ({ ...(r?.data ?? {}), id: String(r?.id ?? '') }));
    } catch {
      return [];
    }
  };
  const [arrets, pauses] = await Promise.all([lis('envois_arretes'), lis('modeles_en_pause')]);
  return { arrets: arrets as ArretDAvance[], pauses: pauses as PauseDuModele[] };
}
/* ⟨/arret-d-avance⟩ */
/* ══ PEUT-ON LUI ÉCRIRE ? — 1er décembre 2026 (audit du Trône, A9) ══
   « Un STOP qui tient sa promesse » : une seule question avant chaque envoi,
   service ou sollicitation, STOP, fiche archivée, accord des nouvelles ; et
   la clé du rappel de la veille, une fois par rendez-vous. Recopié À
   L'IDENTIQUE de `src/shared/peut-on-lui-ecrire-pur.ts`
   (`node scripts/terminer-copie-serveur.mjs`) ; verifie-le-stop-qui-tient
   et le banc des douze lunes (R8) comparent la copie. NE RIEN RETOUCHER
   ENTRE LES REPÈRES. ══ */
/* ⟨peut-on-lui-ecrire⟩ */
/** Ce qu'est un message pour celle qui le reçoit. */
type NatureDuMessage = 'service' | 'sollicitation' | 'nouvelle' | 'equipe';
/** Pourquoi la Maison ne lui écrit pas. */
type RaisonDeSeTaire = 'stop' | 'archivee' | 'sans-fiche' | 'sans-accord' | 'plafond';

/** LA NATURE DE CHAQUE GENRE D'ENVOI (le `type` d'une ligne d'envoi). Les
    services sont les sortes « rdv » et « argent » de ce-qui-va-partir ; les
    sollicitations, ses sortes « avis » et « fidelite ». Trois décisions, à
    valider par Yéman : la proposition du prochain rituel (« rdv » à l'écran)
    et sa relance trois jours avant sont des sollicitations, comme l'audit l'a
    dit ; la fin de paquet suit sa sorte « fidelite ». */
const NATURE_DES_ENVOIS: Readonly<Record<string, NatureDuMessage>> = {
  'rappel-j1': 'service',
  'veille-attention': 'service',
  confirmation: 'service',
  'point-avant': 'service',
  'relance-facture': 'service',
  'rappel-echeance': 'service',
  'prix-revu': 'service',
  'papier-de-la-piece': 'service',
  accuse: 'service',
  visio: 'service',
  plan: 'service',
  proposition: 'sollicitation',
  'reprise-j3': 'sollicitation',
  'point-apres': 'sollicitation',
  'avis-google': 'sollicitation',
  'fete-de-couronne': 'sollicitation',
  'merci-marraine': 'sollicitation',
  parrainage: 'sollicitation',
  'fin-de-paquet': 'sollicitation',
  'apres-seance': 'sollicitation',
  gerard: 'sollicitation',
  campagne: 'nouvelle',
  'retour-au-pays': 'nouvelle',
  programme: 'equipe',
  'equipe-du-matin': 'equipe',
  'paie-recue': 'equipe',
};

/** Ce que la cliente lit au Trône, après la marque. */
const MOTIF_DU_SILENCE: Readonly<Record<RaisonDeSeTaire, string>> = {
  stop: 'elle a dit STOP, seuls ses rendez-vous et son argent lui sont écrits',
  archivee: 'sa fiche est archivée',
  'sans-fiche': 'sa fiche n’existe plus',
  'sans-accord': 'pas d’accord pour les nouvelles de la Maison',
  plafond: 'deux nouvelles lui sont déjà parties ces trente jours',
};
/** Le mot qui ouvre le détail d'une ligne tue : le Trône le lit. */
const MARQUE_DU_SILENCE = 'la Maison ne lui écrit pas';
/** La promesse de l'accord (PLAFOND_DES_NOUVELLES_PAR_MOIS, accord-whatsapp-pur). */
const NOUVELLES_AU_PLUS_PAR_MOIS = 2;

/** LA NATURE D'UN MESSAGE : son genre, et pour Perle son genre à elle
    (« garder » est son seul service). Un genre inconnu est un service. */
function natureDuMessage(type: unknown, genre?: unknown): NatureDuMessage {
  const t = String(type ?? '').trim();
  if (t === 'gerard') return String(genre ?? '').trim() === 'garder' ? 'service' : 'sollicitation';
  return NATURE_DES_ENVOIS[t] ?? 'service';
}

/** Ce qu'on lit d'une fiche pour savoir si l'on peut lui écrire. */
type FicheAEcrire = { archived?: unknown; nouvelles?: { oui?: unknown; par?: unknown } | null; phone?: unknown; phone2?: unknown; [k: string]: unknown };

/** Elle a dit STOP : l'accord porte `par: 'stop'` et n'a pas été rendu (un
    STOP levé au comptoir devient `{ oui: true, par: 'comptoir' }`). */
function aDitStop(f: FicheAEcrire | null | undefined): boolean {
  const n = f?.nouvelles;
  return !!n && typeof n === 'object' && n.par === 'stop' && n.oui !== true;
}

/** La clé d'un numéro : 229 et ses huit chiffres, comme `cle_du_numero_wa`
    en base et `cleDuNumeroWa` de la porte des modèles (« +229 01 97 … » et
    « 22997… » sont le même numéro). */
function cleDuNumeroAEcrire(brut: unknown): string {
  let d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) d = d.slice(2);
  else if (d.startsWith('229')) d = `${d}`;
  else if (d.length === 10 && d.startsWith('01')) d = `229${d}`;
  else if (d.length === 8) d = `22901${d}`;
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
}

/** LES NUMÉROS QUI ONT DIT STOP : le webhook écrit le STOP sur chaque fiche du
    numéro qui l'a écrit ; une fiche née après (un enfant au numéro du parent),
    ou le rendez-vous d'un enfant qui part au parent, se taisent aussi. */
function numerosEnStopDe(fiches: readonly (FicheAEcrire | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const f of fiches) {
    if (!aDitStop(f)) continue;
    for (const n of [f?.phone, f?.phone2]) {
      const cle = cleDuNumeroAEcrire(n);
      if (cle) out.add(cle);
    }
  }
  return out;
}

/** Ce qu'on demande avant d'écrire. */
type DemandeDEcrire = {
  /** Le genre de l'envoi : le `type` de sa ligne (« avis-google », « fete-de-couronne »…). */
  type: unknown;
  /** Pour Perle, son genre (« garder » est un service). */
  genre?: unknown;
  /** Par où : « whatsapp », « sms », « push »… L'accord des nouvelles ne se lit que pour WhatsApp et le SMS. */
  canal?: unknown;
  /** La fiche dont parle le message (la cliente, l'enfant fêté). `null` : cherchée et introuvable. */
  fiche?: FicheAEcrire | null;
  /** La fiche qui le reçoit quand ce n'est pas elle (le parent qui paie). `null` : cherchée et introuvable. */
  destinataire?: FicheAEcrire | null;
  /** Le numéro où il part. */
  numero?: unknown;
  /** Les numéros qui ont dit STOP (`litLesNumerosEnStop`). */
  numerosEnStop?: ReadonlySet<string> | null;
  /** Ses nouvelles parties ces trente jours, quand on les a comptées. */
  nouvellesCeMois?: number;
};
type VerdictDEcrire =
  | { oui: true; nature: NatureDuMessage }
  | { oui: false; nature: NatureDuMessage; raison: RaisonDeSeTaire; motif: string };

/** PEUT-ON LUI ÉCRIRE ? Un service et un message de l'équipe : toujours.
    Une sollicitation : ni après un STOP (le sien, celui de qui reçoit, celui
    du numéro), ni à une fiche archivée ou disparue. Une nouvelle : en plus,
    son accord sur WhatsApp, et pas au-delà de deux en trente jours. */
function peutOnLuiEcrire(d: DemandeDEcrire): VerdictDEcrire {
  const nature = natureDuMessage(d.type, d.genre);
  if (nature === 'service' || nature === 'equipe') return { oui: true, nature };
  const non = (raison: RaisonDeSeTaire): VerdictDEcrire => ({ oui: false, nature, raison, motif: MOTIF_DU_SILENCE[raison] });
  const numero = cleDuNumeroAEcrire(d.numero);
  if (aDitStop(d.fiche) || aDitStop(d.destinataire) || (!!numero && !!d.numerosEnStop && d.numerosEnStop.has(numero))) return non('stop');
  if (d.fiche === null || d.destinataire === null) return non('sans-fiche');
  if (d.fiche?.archived === true || d.destinataire?.archived === true) return non('archivee');
  if (nature === 'nouvelle') {
    const canal = String(d.canal ?? 'whatsapp');
    const qui = d.destinataire ?? d.fiche;
    if ((canal === 'whatsapp' || canal === 'sms' || canal === 'wa-main') && qui?.nouvelles?.oui !== true) return non('sans-accord');
    if (typeof d.nouvellesCeMois === 'number' && d.nouvellesCeMois >= NOUVELLES_AU_PLUS_PAR_MOIS) return non('plafond');
  }
  return { oui: true, nature };
}

/** CE QUE LA LIGNE DEVIENT quand la Maison se tait : « écarté », jamais
    retentée, la raison dite. Elle garde le reste de la ligne (le colis
    compris) : le Trône montre ce qui serait parti. */
function ligneEcarteeParLeSilence(v: VerdictDEcrire, maintenantIso: string): Record<string, unknown> {
  if (v.oui) return {};
  return {
    statut: 'écarté', ecartePar: 'la Maison', ecarteLe: maintenantIso,
    detail: `${MARQUE_DU_SILENCE} : ${v.motif}`, silence: { raison: v.raison, nature: v.nature },
  };
}

/** La base, telle que le client Supabase la présente (une fonction Edge la donne). */
// deno-lint-ignore no-explicit-any
type BaseDuSilence = { from(t: string): any };

/** LES NUMÉROS EN STOP, lus une fois par passage. `null` : la lecture a
    échoué, et rien de ce qui n'est pas un service ne part sans elle. */
async function litLesNumerosEnStop(sb: BaseDuSilence): Promise<Set<string> | null> {
  try {
    const { data, error } = await sb.from('clients').select('id, data').eq('data->nouvelles->>par', 'stop').range(0, 4999);
    if (error) return null;
    return numerosEnStopDe(((data ?? []) as { data?: FicheAEcrire | null }[]).map((r) => r?.data ?? null));
  } catch {
    return null;
  }
}

/** LA CLÉ DU RAPPEL DE LA VEILLE : un rendez-vous, son jour. Déplacé à un
    autre jour, il a droit à son rappel ; le même jour, jamais deux. */
function cleDuRappelDeLaVeille(apptId: unknown, dateRdv: unknown): string {
  return `rappel-j1:${String(apptId ?? '').trim()}:${String(dateRdv ?? '').trim()}`;
}
/** L'identifiant de la clé au fil : celui que `whatsapp-envoi` et la clé
    d'une pièce dérivent (SHA-256, seize octets). */
async function idDuRappelAuFil(cle: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cle)));
  return `wa-cle-${[...h.slice(0, 16)].map((o) => o.toString(16).padStart(2, '0')).join('')}`;
}
/** Le mot qui ouvre le détail d'un rappel dont Meta n'a pas répondu, sa clé
    prise : le Trône ne dit pas « retenté au prochain passage ». */
const MARQUE_DE_L_INCERTAIN = 'incertain, Meta n’a pas répondu ; la clé du rappel reste prise, il ne repart pas seul';
/** Une clé prise ne se reprend que si Meta a dit « non remis ». Partie, en
    route, ou prise sans réponse de Meta : elle reste à qui l'a prise. */
function cleDuRappelReprenable(avant: { etat?: unknown } | null | undefined): boolean {
  return String(avant?.etat ?? '') === 'non-remis';
}

type CleDuRappel = { id: string; data: Record<string, unknown> } | { refus: string } | { panne: string };

/** PRENDRE LA CLÉ DU RAPPEL AU FIL, AVANT DE PARLER. La ligne du fil naît
    « en route », au texte du rappel : rappels-j1 et la porte la lisent comme
    un rappel parti. Prise par un autre : `refus` (ne pas parler). La base ne
    répond pas : `panne` (ne pas parler, retenter plus tard). */
async function reserveLeRappelDeLaVeille(sb: BaseDuSilence, o: {
  apptId: unknown; dateRdv: unknown; branchId?: unknown; numero: string; clientId?: unknown; clientIds?: unknown;
  texte?: unknown; modele: string; parQui: string; maintenantIso: string;
}): Promise<CleDuRappel> {
  const cleUnique = cleDuRappelDeLaVeille(o.apptId, o.dateRdv);
  const id = await idDuRappelAuFil(cleUnique);
  const fiches = Array.isArray(o.clientIds) ? o.clientIds.map(String).filter(Boolean) : [];
  const data: Record<string, unknown> = {
    id, branchId: o.branchId ?? null, sens: 'sortant', numero: o.numero, clientId: String(o.clientId ?? ''),
    ...(fiches.length > 1 ? { clientIds: fiches } : {}),
    texte: String(o.texte ?? '') || `Modèle « ${o.modele} »`, type: 'text', quand: o.maintenantIso, etat: 'en-route',
    modele: o.modele, parQui: o.parQui, cleUnique,
  };
  try {
    const { data: prise, error } = await sb.from('messages_wa')
      .upsert({ id, branch_id: o.branchId ?? null, data }, { onConflict: 'id', ignoreDuplicates: true }).select('id');
    if (error) return { panne: `la clé du rappel n’a pas pu être prise : ${String(error.message ?? '').slice(0, 80)}` };
    if ((prise ?? []).length) return { id, data };
    const { data: lu, error: errLu } = await sb.from('messages_wa').select('id, data').eq('id', id).limit(1);
    if (errLu) return { panne: 'la clé du rappel n’a pas pu être relue' };
    const avant = (((lu ?? [])[0] as { data?: Record<string, unknown> } | undefined)?.data ?? null) as { etat?: unknown; quand?: unknown } | null;
    if (!avant || !cleDuRappelReprenable(avant)) return { refus: 'déjà parti : la clé de ce rappel de la veille est prise au fil' };
    const { data: reprise } = await sb.from('messages_wa').update({ data })
      .eq('id', id).eq('data->>etat', 'non-remis').eq('data->>quand', String(avant.quand ?? '')).select('id');
    return (reprise ?? []).length ? { id, data } : { refus: 'déjà parti : la clé de ce rappel de la veille est prise au fil' };
  } catch (e) {
    return { panne: `la clé du rappel n’a pas pu être prise : ${String(e).slice(0, 80)}` };
  }
}
/* ⟨/peut-on-lui-ecrire⟩ */


/* ⟨etoiles⟩ */
/** Quand part la demande : le soir même à `heure` (à Cotonou), ou aussitôt réglé. */
type ReglagesDesEtoiles = { moment: 'soir' | 'aussitot'; heure: number; rappel: boolean };
const ETOILES_PAR_DEFAUT: ReglagesDesEtoiles = { moment: 'soir', heure: 19, rappel: true };
/** Ce qui ne peut plus partir avant les heures calmes part le lendemain à 12 h 30. */
const HEURE_DU_LENDEMAIN_DES_ETOILES = 12.5;
/** Le rappel ne part que vingt heures (et dix minutes) après la demande : la
    porte des modèles retient le même événement pendant vingt heures. */
const RAPPEL_DES_ETOILES_AU_PLUS_TOT_MS = 20 * 3_600_000 + 10 * 60_000;
/** Le cron passe chaque heure : le rappel se dépose dans l'heure qui précède son départ. */
const RAPPEL_DES_ETOILES_AVANCE_MS = 65 * 60_000;
/** Six heures après son heure, le rappel ne part plus. */
const RAPPEL_DES_ETOILES_TROP_TARD_MS = 6 * 3_600_000;
const DECALAGE_DE_COTONOU_MS = 3_600_000;
/** Le jeton du bouton : quatorze signes, sans voyelle trompeuse ni chiffre ambigu. */
const ALPHABET_DES_ETOILES = '23456789abcdefghjkmnpqrstuvwxyz';
const FORME_DU_JETON_DES_ETOILES = /^[23456789abcdefghjkmnpqrstuvwxyz]{14}$/;
/** Ce que porte le bouton : « e-<jeton> », après la base écrite dans le modèle. */
const PREFIXE_DES_ETOILES = 'e-';
const MODELE_DES_ETOILES = 'vos_etoiles';
const MODELE_DU_RAPPEL_DES_ETOILES = 'vos_etoiles_rappel';

/** Les réglages de la Maison (`mnd_auto_config.etoiles`), ou ceux d'avant. */
function reglagesDesEtoiles(cfg: unknown): ReglagesDesEtoiles {
  const e = (cfg && typeof cfg === 'object' ? (cfg as { etoiles?: unknown }).etoiles : null) as
    { moment?: unknown; heure?: unknown; rappel?: unknown } | null | undefined;
  const h = Number(e?.heure);
  return {
    moment: e?.moment === 'aussitot' ? 'aussitot' : 'soir',
    heure: e?.heure !== undefined && e?.heure !== null && Number.isFinite(h) && h >= 9 && h <= 19.5 ? Math.round(h * 2) / 2 : ETOILES_PAR_DEFAUT.heure,
    rappel: e?.rappel !== false,
  };
}
/** L'instant où il est `heure` à Cotonou, le jour (de Cotonou) de `ms`. */
function ceJourALHeureDeCotonou(heure: number, ms: number): number {
  const local = new Date(ms + DECALAGE_DE_COTONOU_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, 0, 0) + Math.round(heure * 3_600_000) - DECALAGE_DE_COTONOU_MS;
}
/** Le premier instant, à partir de `apresMs`, où il est `heure` à Cotonou. */
function prochaineHeureDeCotonou(heure: number, apresMs: number): number {
  const ceJour = ceJourALHeureDeCotonou(heure, apresMs);
  return ceJour >= apresMs ? ceJour : ceJour + 86_400_000;
}
/** Les heures calmes de la salle (20 h à 8 h par défaut) : rien n'y part. */
function calmeDesEtoiles(ms: number, salle: { calmeDe: number; calmeA: number }): boolean {
  if (salle.calmeDe === salle.calmeA) return false;
  const d = new Date(ms + DECALAGE_DE_COTONOU_MS);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  return salle.calmeDe < salle.calmeA ? (h >= salle.calmeDe && h < salle.calmeA) : (h >= salle.calmeDe || h < salle.calmeA);
}
/** QUAND PART LA DEMANDE. Le soir : à son heure si elle n'est pas passée,
    sinon après la salle d'attente. Aussitôt : après la salle. Ce qui tomberait
    dans les heures calmes part le lendemain à 12 h 30. */
function departDesEtoiles(maintenantMs: number, r: ReglagesDesEtoiles, salle: { salleMin: number; calmeDe: number; calmeA: number }): number {
  const apresLaSalle = maintenantMs + salle.salleMin * 60_000;
  const ceSoir = ceJourALHeureDeCotonou(r.heure, maintenantMs);
  const depart = r.moment === 'soir' && apresLaSalle <= ceSoir ? ceSoir : apresLaSalle;
  return calmeDesEtoiles(depart, salle) ? prochaineHeureDeCotonou(HEURE_DU_LENDEMAIN_DES_ETOILES, depart) : depart;
}
/** QUAND PART LE RAPPEL : le lendemain de la demande, à l'heure des étoiles,
    et jamais moins de vingt heures après elle. */
function departDuRappelDesEtoiles(envoyeMs: number, r: ReglagesDesEtoiles): number {
  return Math.max(ceJourALHeureDeCotonou(r.heure, envoyeMs + 86_400_000), envoyeMs + RAPPEL_DES_ETOILES_AU_PLUS_TOT_MS);
}
/** LE RAPPEL EST-IL À DÉPOSER MAINTENANT ? Son heure de départ, ou `null` :
    éteint, déjà déposé, la demande pas partie, sans jeton (l'ancien modèle),
    son bouton déjà touché, pas encore l'heure, ou l'heure passée depuis trop
    longtemps. */
function rappelDesEtoilesADeposer(o: {
  statut?: unknown; envoyeLe?: unknown; toucheLe?: unknown; jeton?: unknown;
  rappelDepose: boolean; maintenantMs: number; reglages: ReglagesDesEtoiles; salleMin: number;
}): number | null {
  if (!o.reglages.rappel || o.rappelDepose || o.statut !== 'envoyé' || o.toucheLe) return null;
  if (!FORME_DU_JETON_DES_ETOILES.test(String(o.jeton ?? ''))) return null;
  const envoye = Date.parse(String(o.envoyeLe ?? ''));
  if (!Number.isFinite(envoye)) return null;
  const t = departDuRappelDesEtoiles(envoye, o.reglages);
  if (o.maintenantMs < t - RAPPEL_DES_ETOILES_AVANCE_MS || o.maintenantMs > t + RAPPEL_DES_ETOILES_TROP_TARD_MS) return null;
  return Math.max(t, o.maintenantMs + o.salleMin * 60_000);
}
/** Un jeton tiré de quatorze octets du hasard. */
function jetonDesEtoiles(octets: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < 14; i++) s += ALPHABET_DES_ETOILES[(Number(octets[i]) || 0) % ALPHABET_DES_ETOILES.length];
  return s;
}
/** Les composants du modèle : {{1}} l'appel, puis le bouton à adresse, qui porte le jeton. */
function composantsDesEtoiles(appel: string, jeton: string): unknown[] {
  return [
    { type: 'body', parameters: [{ type: 'text', text: appel }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: `${PREFIXE_DES_ETOILES}${jeton}` }] },
  ];
}
/** Ce que le fil de la Maison montre de la demande, et de son rappel. */
const texteDesEtoiles = (appel: string): string => `Bonjour ${appel}, laissez-nous vos étoiles, beauté. Un toucher suffit, rien à écrire.`;
const texteDuRappelDesEtoiles = (appel: string): string => `Bonjour ${appel}, il reste vos étoiles, beauté. Un toucher suffit, rien à écrire.`;
/* ⟨/etoiles⟩ */

/* ── QUAND REDEMANDER UN AVIS — copie de src/shared/avis-fiches-pur.ts ── */
const JOURS_ENTRE_DEUX_DEMANDES = 182;
const NOTE_A_RECONQUERIR = 3;
const JOURS_SI_JAMAIS_TOUCHEE = 30;
const jourDecaleDe = (jour: string, n: number): string => {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
type DemandeDAvis = { permise: boolean; pourquoi: 'premiere' | 'reconquete' | 'six-mois' | 'jamais-touchee' | 'trop-tot'; des?: string };
function demandeDAvisPermise(o: {
  premiereVenue: boolean;
  derniereDemande?: string | null;
  dernierAvis?: { jour: string | null; note: number } | null;
  jamaisTouchee?: boolean;
  aujourdhui: string;
}): DemandeDAvis {
  if (o.dernierAvis && o.dernierAvis.note > 0 && o.dernierAvis.note <= NOTE_A_RECONQUERIR) return { permise: true, pourquoi: 'reconquete' };
  const jours = [o.derniereDemande, o.dernierAvis?.jour].filter((j): j is string => !!j).sort();
  const dernier = jours[jours.length - 1];
  if (!dernier) return { permise: true, pourquoi: o.premiereVenue ? 'premiere' : 'six-mois' };
  if (o.jamaisTouchee && o.derniereDemande === dernier && jourDecaleDe(dernier, JOURS_SI_JAMAIS_TOUCHEE) <= o.aujourdhui) return { permise: true, pourquoi: 'jamais-touchee' };
  const des = jourDecaleDe(dernier, JOURS_ENTRE_DEUX_DEMANDES);
  return des <= o.aujourdhui ? { permise: true, pourquoi: 'six-mois' } : { permise: false, pourquoi: 'trop-tot', des };
}
/* La clé d'un avis, recopiée de src/shared/avis-google-pur.ts (FNV-1a de
   l'auteur et du texte) : c'est elle qui relie un lien à son avis. */
const netAvis = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();
function cleDeLAvis(a: { auteur?: unknown; texte?: unknown }): string {
  const s = `${netAvis(a.auteur)}\u241e${netAvis(a.texte)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `av-${h.toString(36)}`;
}

/* ⟨cle-du-cron⟩ */
/** Deux clés sont-elles la même ? À TEMPS CONSTANT : `===` s'arrête au
    premier caractère qui diffère, et ce temps-là se mesure de l'extérieur,
    caractère après caractère. Une clé vide ne vaut jamais : un secret qui
    n'est pas posé n'ouvre rien. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/** Une clé refusée se dit AU JOURNAL de la fonction, en longueurs seules
    (sb_secret ≈ 40 à 50 signes · legacy eyJ… ≈ 200 et plus · 0 = rien de
    posé de ce côté-là) : elles suffisent à situer la panne. Jamais dans la
    réponse : celui qui frappe sans la clé n'a pas à les lire. */
const noteLeRefus = (porte: string, attendue: string, recue: string): void => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};
/* ⟨/cle-du-cron⟩ */

/* ══ LE TOUCHER DE SON BOUTON — 22 novembre 2026 ═════════════════════════
   Le bouton « Donner mes étoiles » ouvre la page de la Maison, qui pose ici
   `{ action: 'etoiles', jeton }`, SANS clé (elle n'a pas de compte). La
   fonction ne rend qu'UNE adresse, celle du lien d'avis de la Maison
   (Paramètres) : ce n'est pas une redirection ouverte. Elle note le toucher
   sur la demande, écarte le rappel qui attendrait encore, et se freine à
   trente appels par dix minutes et par adresse. Un jeton faux, forgé ou
   inconnu ne rend rien. */
const ENTETES_DES_ETOILES: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'content-type': 'application/json',
};
async function leToucherDesEtoiles(req: Request, recu: unknown): Promise<Response> {
  const rend = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: ENTETES_DES_ETOILES });
  const jeton = String(recu ?? '');
  if (!FORME_DU_JETON_DES_ETOILES.test(jeton)) return rend({ erreur: 'lien' }, 400);
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';
  if (!service || !urlBase) return rend({ erreur: 'indisponible' }, 503);
  const sb = createClient(urlBase, service);
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const depuis = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count, error: errFrein } = await sb.from('edge_rate_limits').select('*', { count: 'exact', head: true })
    .eq('bucket', 'etoiles').eq('ip', ip).gte('at', depuis);
  if (!errFrein && (count ?? 0) >= 30) return rend({ erreur: 'trop' }, 429);
  if (!errFrein) await sb.from('edge_rate_limits').insert({ bucket: 'etoiles', ip });
  const { data: lignes, error } = await sb.from('envois').select('id, data')
    .eq('data->>jeton', jeton).eq('data->>type', 'avis-google').limit(4);
  if (error) return rend({ erreur: 'indisponible' }, 503);
  if (!lignes || lignes.length === 0) return rend({ erreur: 'lien' }, 404);
  const { data: docs } = await sb.from('documents').select('data').eq('key', 'mnd_auto_config').limit(1);
  const lien = String((docs?.[0]?.data as { reviewLink?: unknown } | undefined)?.reviewLink ?? '').trim() || REVIEW_LINK_DEFAUT;
  const le = new Date().toISOString();
  for (const l of lignes) {
    const d = (l.data ?? {}) as Record<string, unknown>;
    if (d.toucheLe) continue;
    /* Un rappel encore en salle n'a plus lieu d'être. */
    const suite = d.statut === 'en-attente' && d.rappelDe
      ? { ...d, statut: 'écarté', ecartePar: 'la Maison, automatiquement', ecarteLe: le, detail: 'elle a touché son bouton avant le rappel' }
      : { ...d, toucheLe: le };
    await sb.from('envois').update({ data: suite }).eq('id', l.id);
  }
  console.log('[avis-google] étoiles touchées', { lignes: lignes.length });
  return rend({ ok: true, lien });
}

Deno.serve(async (req) => {
  if (req.method === 'GET') {
    return new Response(JSON.stringify({ fonction: 'avis-google', version: VERSION }), { status: 405, headers: { 'content-type': 'application/json' } });
  }
  /* VOS ÉTOILES : le toucher de son bouton passe avant la porte du cron (voir `leToucherDesEtoiles`). */
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES_DES_ETOILES });
  let demande: { action?: unknown; jeton?: unknown } = {};
  try { demande = (await req.clone().json()) ?? {}; } catch { /* le cron n'envoie pas toujours un corps */ }
  if (demande && typeof demande === 'object' && demande.action === 'etoiles') return await leToucherDesEtoiles(req, demande.jeton);
  /* ══ LA CLÉ SERVICE, NOUVELLE FAMILLE — 7 septembre 2026 ═══════════
     Depuis la rotation des clés (fuite du 2 août), le projet vit sur les
     clés « sb_… » : la legacy service_role (eyJ…) injectée par la
     plateforme ne prouve plus rien, et cette garde répondait 401 chaque
     soir, en silence. La Maison pose le secret de fonction CLE_SERVICE
     (la clé secrète sb_secret_…) ; la même valeur vit au Vault
     (« service_role_key »), c'est elle que `appelle_fonction_edge`
     envoie. Sans CLE_SERVICE posée, l'ancien monde continue tel quel. */
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';

  /* Seul le cron (armé de la clé service) réveille l'envoi : cette fonction
     lit des téléphones et écrit au journal. */
  const cleRecue = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!service || !memeCle(cleRecue, service)) {
    /* Les longueurs vont AU JOURNAL, plus dans la réponse (17 novembre 2026). */
    noteLeRefus('avis-google', service, cleRecue);
    return new Response(JSON.stringify({ erreur: 'réservé au cron' }), { status: 401 });
  }

  const sb = createClient(urlBase, service);

  /* ── ① L'interrupteur de la Maison ──────────────────────────────── */
  const { data: docs } = await sb.from('documents').select('key, data')
    .in('key', ['mnd_auto_config', 'mnd_house_identity', 'mnd_facteur', 'mnd_avis_fiches', 'mnd_avis_google']);
  const cfg = (docs?.find((d) => d.key === 'mnd_auto_config')?.data ?? {}) as
    { reviewLink?: string; avisAuto?: boolean; salleMin?: unknown; calmeDe?: unknown; calmeA?: unknown };
  /* LA SALLE EST OUVERTE si le facteur a donné signe de vie dans les cinq minutes. */
  const regles = reglesDepuis(cfg);
  const salleOuverte = facteurVivant((docs?.find((d) => d.key === 'mnd_facteur')?.data as { vuLe?: string } | undefined)?.vuLe, Date.now());
  if (cfg.avisAuto !== true) {
    return new Response(JSON.stringify({ actif: false }), { status: 200 });
  }
  const lien = (cfg.reviewLink ?? '').trim() || REVIEW_LINK_DEFAUT;
  /* ⑥ Son dernier avis relié : le lien (fiche) et le relevé (la note, le jour). */
  const liens = (docs?.find((d) => d.key === 'mnd_avis_fiches')?.data ?? {}) as Record<string, { clientId?: string; le?: string } | null | undefined>;
  const releve = (docs?.find((d) => d.key === 'mnd_avis_google')?.data ?? {}) as { avis?: { auteur?: string; texte?: string; note?: number; publieLe?: string; cle?: string }[] };
  const avisParCle = new Map<string, { note: number; jour: string | null }>();
  for (const a of Array.isArray(releve.avis) ? releve.avis : []) {
    const cle = typeof a?.cle === 'string' && a.cle ? a.cle : cleDeLAvis(a ?? {});
    avisParCle.set(cle, { note: Number(a?.note) || 0, jour: String(a?.publieLe ?? '').slice(0, 10) || null });
  }
  const dernierAvisDe = new Map<string, { jour: string | null; note: number }>();
  for (const [cle, l] of Object.entries(liens)) {
    if (!l?.clientId) continue;
    const a = avisParCle.get(cle);
    const jour = a?.jour ?? String(l.le ?? '').slice(0, 10) ?? null;
    const avant = dernierAvisDe.get(l.clientId);
    if (!avant || String(jour ?? '') > String(avant.jour ?? '')) dernierAvisDe.set(l.clientId, { jour: jour || null, note: a?.note ?? 0 });
  }
  const nomMaison: string =
    ((docs?.find((d) => d.key === 'mnd_house_identity')?.data as { nom?: string })?.nom ?? '').trim() || 'Maison MND';

  /* ── ④ (tôt) Les clés Meta — sans elles, on passe sans bruit ────── */
  const WA_TOKEN = Deno.env.get('WA_TOKEN');
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID');
  const WA_TEMPLATE = Deno.env.get('WA_TEMPLATE_AVIS') ?? 'avis_google';
  if (!WA_TOKEN || !WA_PHONE_ID) {
    return new Response(JSON.stringify({ actif: true, cles: false }), { status: 200 });
  }
  /* Ce qui va partir (5 novembre 2026) : les demandes arrêtées d'avance et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);
  /* LES NUMÉROS QUI ONT DIT STOP (1er décembre 2026, audit A9) : une demande
     d'étoiles n'est pas un service. Sans eux, rien ne se demande à ce
     réveil-ci ; le suivant reprend (rien n'est écrit). */
  const numerosEnStop = await litLesNumerosEnStop(sb);
  if (!numerosEnStop) {
    return new Response(JSON.stringify({ actif: true, version: VERSION, stop: 'illisible' }), { status: 200 });
  }
  let nTuesParLeStop = 0;

  /* ── VOS ÉTOILES : l'heure, le modèle neuf, et LE RAPPEL ───────────
     Un seul rappel, le lendemain à l'heure des étoiles, pour la demande
     partie (avec son jeton) dont le bouton n'a pas été touché. Il se dépose
     dans l'heure qui précède son départ : le facteur ne relit pas le toucher,
     c'est le toucher qui écarte le rappel encore en salle. Sans le modèle du
     rappel approuvé (WA_TEMPLATE_ETOILES_RAPPEL), sans la salle, ou éteint
     dans Paramètres : aucun rappel. */
  const etoiles = reglagesDesEtoiles(cfg);
  const WA_TEMPLATE_ETOILES = (Deno.env.get('WA_TEMPLATE_ETOILES') ?? '').trim();
  const WA_TEMPLATE_RAPPEL = (Deno.env.get('WA_TEMPLATE_ETOILES_RAPPEL') ?? '').trim();
  let nRappels = 0;
  if (WA_TEMPLATE_RAPPEL && etoiles.rappel && salleOuverte) {
    const depuis = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const { data: parties } = await sb.from('envois').select('id, branch_id, data')
      .eq('data->>type', 'avis-google').eq('data->>statut', 'envoyé').gte('updated_at', depuis).limit(500);
    const demandes = (parties ?? []).filter((r) => String(r.id).endsWith('-wa-avis'));
    const { data: dejaR } = demandes.length > 0
      ? await sb.from('envois').select('id').in('id', demandes.map((r) => `${r.id}-2`))
      : { data: [] as { id: string }[] };
    const rappelDepose = new Set((dejaR ?? []).map((r) => r.id as string));
    type DemandePartie = { statut?: string; quand?: string; toucheLe?: string; jeton?: string; clientId?: string; invoiceId?: string; branchId?: string; dateRdv?: string };
    const aRappeler: { id: string; branche: string | null; d: DemandePartie; partA: number }[] = [];
    for (const r of demandes) {
      const d = (r.data ?? {}) as DemandePartie;
      const partA = rappelDesEtoilesADeposer({
        statut: d.statut, envoyeLe: d.quand, toucheLe: d.toucheLe, jeton: d.jeton,
        rappelDepose: rappelDepose.has(`${r.id}-2`), maintenantMs: Date.now(), reglages: etoiles, salleMin: regles.salleMin,
      });
      if (partA !== null) aRappeler.push({ id: r.id as string, branche: (r.branch_id as string | null) ?? null, d, partA });
    }
    if (aRappeler.length > 0) {
      const { data: fichesR } = await sb.from('clients').select('id, data')
        .in('id', [...new Set(aRappeler.map((x) => String(x.d.clientId ?? '')).filter(Boolean))]);
      const ficheDe = new Map<string, Fiche>((fichesR ?? []).map((f) => [f.id as string, { id: f.id, ...(f.data as object) } as Fiche]));
      const lignesDuRappel: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
      for (const x of aRappeler) {
        const tete = String(x.d.clientId ?? '');
        /* Un avis relié à sa fiche depuis cette venue : plus rien à rappeler. */
        const laisse = dernierAvisDe.get(tete);
        if (laisse && String(laisse.jour ?? '') >= String(x.d.dateRdv ?? '9999')) continue;
        const fiche = ficheDe.get(tete);
        const tel = numeroIntl(fiche?.phone);
        if (!tel) continue;
        const prenom = appelDe(fiche);
        const id = `${x.id}-2`;
        const colis = {
          genre: 'whatsapp', numero: tel, modele: WA_TEMPLATE_RAPPEL, parQui: 'la Maison, automatiquement',
          texteAuFil: texteDuRappelDesEtoiles(prenom), composants: composantsDesEtoiles(prenom, String(x.d.jeton)),
        };
        const ligne = {
          id, branchId: x.d.branchId, type: 'avis-google', canal: 'whatsapp', apptId: '', invoiceId: x.d.invoiceId, clientId: x.d.clientId,
          dateRdv: x.d.dateRdv, quand: new Date().toISOString(), rappelDe: x.id, jeton: x.d.jeton, ...depot(Date.now(), regles, colis, prenom, x.partA),
        };
        /* ELLE A DIT STOP (1er décembre 2026, audit A9) : le rappel des étoiles se tait, « écarté ». */
        const silenceR = peutOnLuiEcrire({ type: 'avis-google', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop });
        if (!silenceR.oui) {
          lignesDuRappel.push({ id, branch_id: x.branche, data: { ...ligne, ...ligneEcarteeParLeSilence(silenceR, new Date().toISOString()) } });
          nTuesParLeStop++;
          continue;
        }
        const dAvanceR = laPorteDAvance({ id, type: 'avis-google', invoiceId: x.d.invoiceId, colis }, avanceDuDepot);
        const retenueR = dAvanceR && dAvanceR.verdict !== 'repli' ? (ligneRetenueDAvance(dAvanceR, new Date().toISOString()) ?? {}) : null;
        lignesDuRappel.push({ id, branch_id: x.branche, data: retenueR ? { ...ligne, ...retenueR } : { ...ligne, statut: 'en-attente' } });
        if (!retenueR) nRappels++;
      }
      if (lignesDuRappel.length > 0) await sb.from('envois').upsert(lignesDuRappel, { onConflict: 'id' });
    }
  }

  /* ── ② Les factures soldées des deux derniers jours ──────────────
     Deux jours, pas un : un rituel soldé après le dernier réveil du soir
     doit être rattrapé le lendemain matin, pas oublié. L'idempotence du
     journal rend la fenêtre large sans risque de doublon. */
  const aujourdhui = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const hier = new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA', { timeZone: TZ });

  /* TOUTES LES FACTURES SOLDÉES, PAGE PAR PAGE — 1er octobre 2026. Supabase
     plafonne chaque réponse à mille lignes. « La première pièce réglée de la
     tête » se juge sur TOUTES ses pièces : au-delà de mille factures, une
     tranche ferait passer une habituée pour une nouvelle venue, et lui
     redemanderait un avis. On lit donc à la suite du dernier id lu. */
  // deno-lint-ignore no-explicit-any
  const invRows: any[] = [];
  {
    let apres: string | null = null;
    for (let tour = 0; tour < 2000; tour += 1) {
      let q = sb.from('invoices')
        .select('id, branch_id, data')
        .eq('data->>kind', 'facture')
        .eq('data->>status', 'payée')
        .order('id', { ascending: true })
        .limit(1000);
      if (apres !== null) q = q.gt('id', apres);
      const { data: page, error: errI } = await q;
      if (errI) return new Response(JSON.stringify({ erreur: errI.message }), { status: 500 });
      invRows.push(...(page ?? []));
      if ((page ?? []).length < 1000) break;
      apres = page![page!.length - 1].id as string;
    }
  }

  const toutes: Piece[] = invRows.map((r) => r.data as Piece);
  const fraiches = toutes.filter((p) => {
    const j = jourDuSolde(p);
    /* LE PASSAGE AUSSI DOIT ÊTRE FRAIS — 18 octobre 2026 : « ne pas faire voir
       mon retard aux clients » (Yéman). Un rituel d'un jour passé réglé ce
       matin ne reçoit pas de « merci pour votre passage » : la pièce elle-même
       doit dater d'aujourd'hui ou d'hier. */
    return (j === aujourdhui || j === hier) && (p.date === aujourdhui || p.date === hier) && (p.clientId ?? '') !== '' && regleXof(p) > 0;
  });
  if (fraiches.length === 0) {
    return new Response(JSON.stringify({ actif: true, jour: aujourdhui, candidates: 0 }), { status: 200 });
  }

  /* ── ③ Chaque pièce fraîche se juge : première venue, six mois, reconquête ── */
  const estPremiere = (p: Piece): boolean =>
    !toutes.some((autre) => autre.id !== p.id
      && (autre.clientId ?? '') === p.clientId
      && regleXof(autre) > 0
      && jourDuSolde(autre) < jourDuSolde(p));
  const premieres = fraiches;

  /* ── Le journal — l'idempotence avant tout envoi ────────────────── */
  const cles = premieres.map((p) => `env-${p.id}-wa-avis`);
  const { data: dejaRows } = await sb.from('envois').select('id').in('id', cles);
  const deja = new Set((dejaRows ?? []).map((r) => r.id as string));
  const aFaire = premieres.filter((p) => !deja.has(`env-${p.id}-wa-avis`));
  if (aFaire.length === 0) {
    return new Response(JSON.stringify({ actif: true, jour: aujourdhui, deja: premieres.length }), { status: 200 });
  }

  /* ── Les fiches (prénom + téléphone), en une lecture ────────────── */
  const ids = [...new Set(aFaire.map((p) => p.clientId!).filter(Boolean))];
  /* ── Ce qu'on leur a déjà demandé : la dernière demande partie ───── */
  const { data: demandesRows } = await sb.from('envois').select('data')
    .eq('data->>type', 'avis-google').in('data->>clientId', ids);
  const derniereDemandeDe = new Map<string, string>();
  /* VOS ÉTOILES : sa dernière demande portait-elle un bouton resté sans toucher ? */
  const jamaisToucheeDe = new Map<string, boolean>();
  for (const r of demandesRows ?? []) {
    const e = r.data as { clientId?: string; statut?: string; quand?: string; jeton?: string; toucheLe?: string };
    if (!e?.clientId || !(e.statut === 'envoyé' || e.statut === 'à-la-main')) continue;
    const j = new Date(String(e.quand ?? '')).toLocaleDateString('en-CA', { timeZone: TZ });
    if (!j || j === 'Invalid Date') continue;
    const sansToucher = typeof e.jeton === 'string' && e.jeton !== '' && !e.toucheLe;
    const avant = derniereDemandeDe.get(e.clientId) ?? '';
    if (avant < j) { derniereDemandeDe.set(e.clientId, j); jamaisToucheeDe.set(e.clientId, sansToucher); }
    else if (avant === j) jamaisToucheeDe.set(e.clientId, (jamaisToucheeDe.get(e.clientId) ?? true) && sansToucher);
  }
  const { data: cliRows } = await sb.from('clients').select('id, data').in('id', ids);
  const fiches = new Map<string, Fiche>(
    (cliRows ?? []).map((r) => [r.id as string, { id: r.id, ...(r.data as object) } as Fiche]),
  );

  const aInserer: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
  const consigne = (p: Piece, statut: string, detail?: string, plus?: Record<string, unknown>) => {
    const id = `env-${p.id}-wa-avis`;
    aInserer.push({
      id,
      branch_id: p.branchId ?? null,
      data: {
        id, branchId: p.branchId, type: 'avis-google', canal: 'whatsapp',
        apptId: '', invoiceId: p.id, clientId: p.clientId, dateRdv: jourDuSolde(p),
        statut, ...(detail ? { detail: detail.slice(0, 300) } : {}),
        quand: new Date().toISOString(),
        ...(plus ?? {}),
      },
    });
  };

  /* ── Les venues saisies après coup : consignées, jamais écrites ────
     Le verdict « sans-envoi » verrouille : une venue passée ne redevient
     jamais une première venue à fêter. */
  const tetes = [...new Set(aFaire.map((p) => p.clientId!).filter(Boolean))];
  const { data: rdvRows } = await sb.from('appointments').select('id, data').in('data->>clientId', tetes);
  const rdvsLies: RdvLie[] = (rdvRows ?? []).map((r) => ({ ...(r.data as RdvLie), id: r.id as string }));
  const poses = await posesSignees(sb, rdvsLies.map((a) => a.id));
  const apresCoup = (p: Piece): boolean => rdvsLies.some((a) =>
    (a.id === p.apptId || a.invoiceId === p.id || (a.payments ?? []).some((v) => v.invoiceId === p.id))
    && poseApresSonHeure(a, poses.get(a.id)));

  let nWa = 0;
  let nEcartes = 0;
  let nDeposes = 0;
  let nTropTot = 0;
  for (const p of aFaire) {
    const regle = demandeDAvisPermise({
      premiereVenue: estPremiere(p),
      derniereDemande: derniereDemandeDe.get(p.clientId!) ?? null,
      dernierAvis: dernierAvisDe.get(p.clientId!) ?? null,
      jamaisTouchee: jamaisToucheeDe.get(p.clientId!) === true,
      aujourdhui,
    });
    if (!regle.permise) {
      consigne(p, 'sans-envoi', `trop tôt : une demande d’avis au plus tôt le ${regle.des ?? ''}`);
      nTropTot++;
      continue;
    }
    if (apresCoup(p)) {
      consigne(p, 'sans-envoi', 'rendez-vous posé après son heure');
      nEcartes++;
      continue;
    }
    const fiche = fiches.get(p.clientId!);
    const tel = numeroIntl(fiche?.phone);
    if (!tel) { consigne(p, 'sans-abonnement', 'fiche sans téléphone'); continue; }
    const prenom = appelDe(fiche, p.clientName);
    /* ARRÊTÉE D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
       partir) : consignée telle qu'elle partirait, mais « écarté » ou « périmé ». */
    /* VOS ÉTOILES (22 novembre 2026) : le modèle neuf, son bouton et son jeton,
       dès que Meta l'a approuvé (WA_TEMPLATE_ETOILES) ; sinon l'ancien, tel
       quel. L'ancien reste le repli du neuf, si Meta le refusait au départ. */
    const jeton = jetonDesEtoiles(crypto.getRandomValues(new Uint8Array(14)));
    const ancienModele = {
      modele: WA_TEMPLATE,
      texteAuFil: `Bonjour ${prenom}, merci de votre visite. Votre avis nous aide : ${lien}`,
      composants: [{ type: 'body', parameters: [{ type: 'text', text: prenom }, { type: 'text', text: lien }] }] as unknown[],
    };
    const colisDeLAvis: { genre: string; numero: string; modele: string; parQui: string; texteAuFil: string; composants: unknown[]; repli?: typeof ancienModele } = WA_TEMPLATE_ETOILES
      ? { genre: 'whatsapp', numero: tel, modele: WA_TEMPLATE_ETOILES, parQui: 'la Maison, automatiquement', texteAuFil: texteDesEtoiles(prenom), composants: composantsDesEtoiles(prenom, jeton), repli: ancienModele }
      : { genre: 'whatsapp', numero: tel, parQui: 'la Maison, automatiquement', ...ancienModele };
    const plusDesEtoiles: Record<string, unknown> = WA_TEMPLATE_ETOILES ? { jeton } : {};
    /* AU BON MOMENT : le soir même à l'heure des étoiles, ou aussitôt ; jamais dans les heures calmes. */
    const partDesEtoiles = departDesEtoiles(Date.now(), etoiles, regles);
    /* ELLE A DIT STOP (1er décembre 2026, audit A9) : une demande d'étoiles
       n'est pas un service. Consignée telle qu'elle partirait, mais
       « écarté », la raison dite ; elle verrouille la pièce. */
    const silence = peutOnLuiEcrire({ type: 'avis-google', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop });
    if (!silence.oui) {
      const tue = ligneEcarteeParLeSilence(silence, new Date().toISOString());
      consigne(p, String(tue.statut), String(tue.detail ?? ''), { ...depot(Date.now(), regles, colisDeLAvis, prenom, partDesEtoiles), ...tue });
      nTuesParLeStop++;
      continue;
    }
    const dAvance = laPorteDAvance({ id: `env-${p.id}-wa-avis`, type: 'avis-google', invoiceId: p.id, colis: colisDeLAvis }, avanceDuDepot);
    if (dAvance && dAvance.verdict !== 'repli') {
      const retenue = ligneRetenueDAvance(dAvance, new Date().toISOString()) ?? {};
      consigne(p, String(retenue.statut), String(retenue.detail ?? ''), { ...depot(Date.now(), regles, colisDeLAvis, prenom, partDesEtoiles), ...plusDesEtoiles, ...retenue });
      continue;
    }
    /* EN SALLE : le facteur portera, à son heure, sauf si une main le retient. */
    if (salleOuverte) {
      consigne(p, 'en-attente', undefined, { ...depot(Date.now(), regles, colisDeLAvis, prenom, partDesEtoiles), ...plusDesEtoiles });
      nDeposes++;
      continue;
    }
    try {
      const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: tel,
          type: 'template',
          template: { name: colisDeLAvis.modele, language: { code: 'fr' }, components: colisDeLAvis.composants },
        }),
      });
      if (r.ok) { consigne(p, 'envoyé', undefined, plusDesEtoiles); nWa++; }
      else consigne(p, 'échec', await r.text());
    } catch (e) {
      consigne(p, 'échec', String(e));
    }
  }

  /* ── Le journal s'écrit en un geste (upsert : re-réveil sans doublon) ── */
  if (aInserer.length > 0) {
    const { error: errE } = await sb.from('envois').upsert(aInserer, { onConflict: 'id' });
    if (errE) return new Response(JSON.stringify({ erreur: errE.message }), { status: 500 });
  }

  return new Response(
    JSON.stringify({ actif: true, version: VERSION, maison: nomMaison, jour: aujourdhui, premieres: aFaire.length, ecartes: nEcartes, tropTot: nTropTot, salle: salleOuverte, deposes: nDeposes, envoyes: nWa, rappels: nRappels, tusParLeStop: nTuesParLeStop, etoiles: { moment: etoiles.moment, heure: etoiles.heure, modele: !!WA_TEMPLATE_ETOILES } }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
});
