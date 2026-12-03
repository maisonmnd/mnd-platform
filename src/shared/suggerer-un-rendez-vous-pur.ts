/* ══ SUGGÉRER UN RENDEZ-VOUS · 2 décembre 2026 ═══════════════════════════════
   « Comment suggérer un RDV à un client qui n'en a pas ? En précisant que la
   dernière date de son RDV date de tel nombre de semaines », puis « je veux
   que Opale lui propose un RDV » (Yéman, 2 décembre 2026, « oui construire »
   le soir même).

   LA SUGGESTION « À FROID ». Le rendez-vous suggéré du 15 novembre naît
   après une séance (la carte « Son prochain rituel », « C'est réglé ») ; celui-
   ci naît sans séance, depuis la fiche (le cinquième geste) ou depuis
   Aujourd'hui (les clientes qui ont dépassé leur rythme). C'est la même
   suggestion : confirmée au Carnet, `suggereLe`, la place tenue, « Je
   confirme » et « Un autre moment » sur WhatsApp, Opale qui répond. Deux
   choses changent seulement :
   · le point de départ est AUJOURD'HUI, pas une séance : les puces disent
     1, 2 ou 3 semaines, ou une date ; le jour d'office est celui de son
     rythme s'il n'est pas passé, sinon dans une semaine ; jamais le jour
     même (premier jour possible : demain ; un rendez-vous du jour qui
     devient « confirmé » réveille l'équipe du matin, 0270) ; jamais avant
     08:30 ; son heure chez son maître par `laPlaceDeLaPuce` ;
   · le message est un modèle à part, `proposition_retour` : « Bonjour {{1}},
     votre dernier rituel à la Maison MND date de {{2}}. Pour garder le rythme
     de vos locks, nous vous proposons le {{3}} : {{4}}. Cette date vous
     convient-elle ? » [Je confirme] [Un autre moment]. Le modèle d'après la
     séance (`proposition_rituel`, « merci pour votre visite ») ne part
     JAMAIS pour une suggestion à froid : huit semaines après, il serait faux.
     Sans le secret `WA_TEMPLATE_RETOUR`, rien ne part sur WhatsApp et la
     ligne `conf-<rdv>-whatsapp` le dit (« écarté »).

   LA MARQUE : `suggereAFroid: true` sur le rendez-vous, posée par la carte en
   mode « depuis aujourd'hui ». Elle seule fait choisir le modèle du retour ;
   un rendez-vous sans elle garde le chemin du 15 novembre, inchangé.

   UNE SEULE VOIX EN QUATORZE JOURS. Perle, les dix du lundi (audit B2) et la
   suggestion parlent aux mêmes clientes : jamais deux à la fois. Aujourd'hui
   ne propose pas une cliente à qui la Maison a écrit (envoi hors service, ou
   WhatsApp sortant) depuis moins de quatorze jours, ni une cliente des dix du
   lundi de la semaine (ou écartée par elles : « plus tard », « pas
   joignable », déjà écrite) ; la fiche se grise après un envoi hors service
   de moins de quatorze jours et après « plus tard ». Dans l'autre sens, la
   suggestion posée est un rendez-vous à venir : les dix du lundi ne la
   prennent plus (`aGlisse`) et sa ligne de la semaine se tait (« Suggestion
   posée ») ; la proposition partie compte dans les quatorze jours de Perle.

   Pur. Le bloc ⟨suggestion-a-froid⟩ est RECOPIÉ dans confirmation-rdv (une
   fonction Edge n'importe rien du dépôt) ; `verifie-les-douze-lunes` garde
   la copie identique. `scripts/verifie-suggerer-un-rendez-vous.mjs`
   l'éprouve (et `--prouve`). */
import { aDitStop, cleDuNumeroAEcrire } from './peut-on-lui-ecrire-pur';
import { estDiaspora, dortDepuisLongtemps } from './clients-pur';
import { estAReprogrammer } from './a-reprogrammer-pur';
import { PREMIER_RENDEZ_VOUS_MIN } from './agenda-pur';
import { dansNSemaines, laPlaceDeLaPuce, type PlaceDeLaPuce } from './rendez-vous-suggere-pur';
import { cleDeLaListe, ecarteesParLesListes, semaineIso, type DocumentDuLundi } from './les-dix-du-lundi-pur';
import { dureeDite } from './prochain-rituel-pur';

/* ⟨suggestion-a-froid⟩ */
/** Le modèle Meta de la suggestion à froid, et le secret qui le nomme. */
export const MODELE_DU_RETOUR = 'proposition_retour';
export const SECRET_DU_RETOUR = 'WA_TEMPLATE_RETOUR';

/** Les jours entre deux dates (AAAA-MM-JJ), à midi : jamais coupés par l'heure. */
const joursEntreLesDates = (depuis: string, jusqua: string): number => {
  const a = Date.parse(`${String(depuis).slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${String(jusqua).slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86_400_000) : NaN;
};

/** {{2}} : DEPUIS QUAND, AVEC SON UNITÉ. « 3 jours », « 1 semaine »,
    « 8 semaines » (semaines pleines, jusqu'à douze), « 3 mois » au-delà de
    douze semaines (au mois le plus proche, jamais moins de trois), « 1 an ».
    `null` : pas de dernière venue lisible, ou venue aujourd'hui (rien de
    « froid » à dire). */
export function derniereVenueDite(derniereIso: string | null | undefined, aujourdhui: string): string | null {
  if (!derniereIso || !/^\d{4}-\d{2}-\d{2}/.test(derniereIso)) return null;
  const j = joursEntreLesDates(derniereIso, aujourdhui);
  if (!Number.isFinite(j) || j < 1) return null;
  if (j < 7) return j === 1 ? '1 jour' : `${j} jours`;
  if (j <= 84) {
    const s = Math.floor(j / 7);
    return s === 1 ? '1 semaine' : `${s} semaines`;
  }
  if (j < 365) return `${Math.max(3, Math.round(j / 30.4375))} mois`;
  const ans = Math.floor(j / 365);
  return ans === 1 ? '1 an' : `${ans} ans`;
}

/** La proposition à froid, mot pour mot le corps déposé chez Meta. */
export function texteDuRetour(o: { appel: string; depuis: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, votre dernier rituel à la Maison MND date de ${o.depuis}. Pour garder le rythme de vos locks, nous vous proposons le ${o.quand} : ${o.gestes}. Cette date vous convient-elle ?`;
}

/** Les quatre variables et les deux boutons, dans cet ordre : « Je confirme »
    et « Un autre moment » rapportent au webhook les MÊMES charges que la
    proposition d'après la séance (REPRISE_OK / REPRISE_AUTRE) : il les lit
    déjà, rien n'y change. */
export function composantsDuRetour(o: { appel: string; depuis: string; quand: string; gestes: string; apptId: string }): unknown[] {
  return [
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.depuis }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_OK:${o.apptId}` }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `REPRISE_AUTRE:${o.apptId}` }] },
  ];
}

/** Une suggestion à froid : posée depuis la fiche ou Aujourd'hui, sans séance. */
export const estUneSuggestionAFroid = (a: { suggereAFroid?: unknown } | null | undefined): boolean => !!a && a.suggereAFroid === true;

/** SA DERNIÈRE VENUE HONORÉE, aujourd'hui compris, par fiche (AAAA-MM-JJ). */
export function dernieresVenuesDe(rdvs: readonly ({ clientId?: unknown; date?: unknown; status?: unknown } | null | undefined)[], aujourdhui: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of rdvs) {
    if (!a || a.status !== 'honoré' || typeof a.clientId !== 'string' || !a.clientId) continue;
    const d = typeof a.date === 'string' ? a.date.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > aujourdhui) continue;
    const avant = out.get(a.clientId);
    if (!avant || d > avant) out.set(a.clientId, d);
  }
  return out;
}

/** QUEL MODÈLE POUR LA PROPOSITION D'UNE SUGGESTION. À froid : le retour
    seul, son secret posé et sa dernière venue lisible, JAMAIS le modèle
    d'après la séance. Sinon : celui d'après la séance, comme le 15 novembre. */
export type ModeleDeLaProposition =
  | { part: true; modele: string; aFroid: boolean; depuis?: string }
  | { part: false; aFroid: boolean; pourquoi: 'sans-modele' | 'sans-derniere-venue' };
export function leModeleDeLaProposition(
  a: { suggereAFroid?: unknown } | null | undefined,
  o: { rituel: string; retour: string; derniereVenue?: string | null; aujourdhui: string },
): ModeleDeLaProposition {
  if (!estUneSuggestionAFroid(a)) return o.rituel ? { part: true, modele: o.rituel, aFroid: false } : { part: false, aFroid: false, pourquoi: 'sans-modele' };
  const depuis = derniereVenueDite(o.derniereVenue, o.aujourdhui);
  if (!depuis) return { part: false, aFroid: true, pourquoi: 'sans-derniere-venue' };
  if (!o.retour) return { part: false, aFroid: true, pourquoi: 'sans-modele' };
  return { part: true, modele: o.retour, aFroid: true, depuis };
}

/** Le détail de la ligne « écarté » d'une suggestion à froid restée sans
    WhatsApp : la Maison voit pourquoi, la ligne ne se retente pas. */
export function detailDuRetourTu(pourquoi: 'sans-modele' | 'sans-derniere-venue'): string {
  return pourquoi === 'sans-modele'
    ? 'suggestion à froid : le modèle proposition_retour n’est pas encore approuvé chez Meta (secret WA_TEMPLATE_RETOUR absent), rien ne part sur WhatsApp'
    : 'suggestion à froid : sa dernière venue ne se dit pas (aucune venue honorée, ou venue aujourd’hui), rien ne part sur WhatsApp';
}
/* ⟨/suggestion-a-froid⟩ */

/* ── LES RÈGLES CHOISIES ─────────────────────────────────────────────── */

/** « Dans 1, 2 ou 3 semaines, ou une date » (la carte, depuis aujourd'hui). */
export const SEMAINES_A_FROID: readonly number[] = [1, 2, 3];
/** Sans rythme lisible (ou son rythme passé) : dans une semaine. */
export const JOURS_PAR_DEFAUT_A_FROID = 7;
/** Une seule voix par cliente en quatorze jours (celle de Perle, `ECART_MIN`). */
export const SILENCE_AVANT_SUGGESTION_JOURS = 14;
/** Aujourd'hui : sa prochaine venue estimée passée d'au moins sept jours. */
export const RETARD_POUR_AUJOURDHUI_JOURS = 7;
/** Aujourd'hui : dix au plus par jour, les plus en retard d'abord. */
export const SUGGESTIONS_PAR_JOUR = 10;

const plusJoursIso = (iso: string, n: number): string => {
  const t = Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(t) ? new Date(t + n * 86_400_000).toISOString().slice(0, 10) : iso;
};
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 6 octobre », « 1er décembre » ; l'année quand ce n'est pas celle d'aujourd'hui. */
export function jourDuMoisDit(iso: string, aujourdhui: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const n = Number(m[3]);
  return `${n === 1 ? '1er' : n} ${MOIS[Number(m[2]) - 1] ?? ''}${m[1] !== aujourdhui.slice(0, 4) ? ` ${m[1]}` : ''}`;
}
/** « 9 déc. » ; l'année quand ce n'est pas celle d'aujourd'hui. */
export function jourCourtDit(iso: string, aujourdhui: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  const n = Number(m[3]);
  return `${n === 1 ? '1er' : n} ${MOIS_COURTS[Number(m[2]) - 1] ?? ''}${m[1] !== aujourdhui.slice(0, 4) ? ` ${m[1]}` : ''}`;
}

/** Le point final d'une phrase, jamais deux (« le 9 déc. » finit déjà par un point). */
const phrase = (s: string): string => (s.endsWith('.') ? s : `${s}.`);

/** EN TÊTE DE LA CARTE : « Dernière venue : il y a 8 semaines (6 octobre) ». */
export function derniereVenueEnTete(derniereIso: string, aujourdhui: string): string {
  const depuis = derniereVenueDite(derniereIso, aujourdhui);
  return depuis ? `Dernière venue : il y a ${depuis} (${jourDuMoisDit(derniereIso, aujourdhui)})` : `Dernière venue : le ${jourDuMoisDit(derniereIso, aujourdhui)}`;
}

/* ── QUI PEUT EN RECEVOIR UNE ─────────────────────────────────────────── */

/** Ce qu'on lit d'une fiche. */
export type FicheASuggerer = {
  id: string; archived?: unknown; essai?: unknown; passagePose?: unknown; diaspora?: boolean; segments?: readonly string[];
  locksDefaits?: unknown; nouvelles?: { oui?: unknown; par?: unknown } | null; phone?: unknown; phone2?: unknown;
};
/** Ce qu'on lit d'un rendez-vous. */
export type RdvASuggerer = {
  id: string; clientId?: string; date: string; time?: string; status: string; serviceIds?: readonly string[]; master?: string;
  aReprogrammerDepuis?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown;
};
/** Ce que les dix du lundi disent d'elle (`voixDesDixDuLundi`). */
export type VoixDuLundi = { raison: 'dans-la-liste' | 'plus-tard' | 'injoignable' | 'recemment'; jusquau?: string };

export type RaisonSansSuggestion =
  | 'archivee' | 'stop' | 'diaspora' | 'de-passage' | 'sans-locks' | 'essai'
  | 'deja-un-rdv' | 'a-reprogrammer' | 'jamais-venue' | 'venue-aujourdhui' | 'plus-tard' | 'recemment' | 'dix-du-lundi';
export type VerdictDeLaSuggestion =
  | { oui: true; derniere: RdvASuggerer }
  | { oui: false; raison: RaisonSansSuggestion; dit: string };

/** Un rendez-vous à venir qui tient sa place : confirmé (suggéré compris) ou
    en attente, aujourd'hui ou après. */
const tientUnePlace = (a: RdvASuggerer, aujourdhui: string): boolean =>
  a.date >= aujourdhui && (a.status === 'confirmé' || a.status === 'en attente');

/** SA DERNIÈRE VENUE HONORÉE (aujourd'hui compris), la plus tardive au jour et à l'heure. */
export function laDerniereVenue<R extends RdvASuggerer>(rdvs: readonly R[], clientId: string, aujourdhui: string): R | null {
  let mieux: R | null = null;
  for (const a of rdvs) {
    if (a.clientId !== clientId || a.status !== 'honoré' || a.date > aujourdhui) continue;
    if (!mieux || `${a.date} ${a.time ?? ''}` > `${mieux.date} ${mieux.time ?? ''}`) mieux = a;
  }
  return mieux;
}

/** PEUT-ELLE RECEVOIR UNE SUGGESTION ? Une venue honorée (avant aujourd'hui),
    aucun rendez-vous à venir (confirmé, en attente ou déjà suggéré), aucun
    à reprogrammer ; jamais après un STOP (le sien ou celui de son numéro),
    jamais une fiche archivée, de la diaspora, « de passage » posé à la main,
    sans locks ; jamais une fiche d'essai dans Aujourd'hui (la fiche, elle,
    la laisse : c'est la chaîne d'essai). Une seule voix en quatorze jours :
    le dernier envoi hors service (`dernierMessage`), « plus tard » des dix du
    lundi ; dans Aujourd'hui, toute voix des dix du lundi. `dit` : la ligne
    que la fiche montre sous le geste grisé. */
export function peutRecevoirUneSuggestion(o: {
  fiche: FicheASuggerer | null | undefined;
  rdvs: readonly RdvASuggerer[];
  aujourdhui: string;
  numerosEnStop?: ReadonlySet<string>;
  /** Le jour du dernier message hors service qu'elle a reçu (AAAA-MM-JJ). */
  dernierMessage?: string | null;
  voixDuLundi?: VoixDuLundi | null;
  depuis: 'fiche' | 'aujourdhui';
}): VerdictDeLaSuggestion {
  const A = o.aujourdhui;
  const non = (raison: RaisonSansSuggestion, dit: string): VerdictDeLaSuggestion => ({ oui: false, raison, dit });
  const f = o.fiche;
  if (!f || f.archived === true) return non('archivee', 'Fiche archivée.');
  const enStop = !!o.numerosEnStop && [f.phone, f.phone2].some((n) => { const k = cleDuNumeroAEcrire(n); return !!k && o.numerosEnStop!.has(k); });
  if (aDitStop(f) || enStop) return non('stop', 'Elle a dit STOP : la Maison ne lui propose rien.');
  if (estDiaspora(f)) return non('diaspora', 'De la diaspora : elle vient quand elle est au pays.');
  if (f.passagePose === true) return non('de-passage', '« De passage », posé à la main.');
  if (f.locksDefaits === true) return non('sans-locks', 'Locks défaits.');
  if (o.depuis === 'aujourdhui' && f.essai === true) return non('essai', 'Fiche d’essai.');
  const siens = o.rdvs.filter((a) => a.clientId === f.id);
  const aVenir = siens.filter((a) => tientUnePlace(a, A)).sort((a, b) => `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`))[0];
  if (aVenir) {
    const quoi = aVenir.status === 'en attente' ? 'Déjà un rendez-vous en attente'
      : typeof aVenir.suggereLe === 'string' && aVenir.suggereLe && !aVenir.confirmeeParLaClienteLe ? 'Déjà une suggestion' : 'Déjà un rendez-vous';
    return non('deja-un-rdv', phrase(`${quoi} le ${jourCourtDit(aVenir.date, A)}`));
  }
  if (siens.some((a) => estAReprogrammer(a))) return non('a-reprogrammer', 'Un rendez-vous à reprogrammer l’attend : Opale la suit.');
  const derniere = laDerniereVenue(siens, f.id, A);
  if (!derniere) return non('jamais-venue', 'Jamais venue : aucune séance honorée.');
  if (derniere.date >= A) return non('venue-aujourdhui', 'Venue aujourd’hui : sa prochaine date se pose depuis sa séance.');
  const voix = o.voixDuLundi ?? null;
  if (voix?.raison === 'plus-tard') return non('plus-tard', phrase(`Elle a dit « plus tard » aux dix du lundi${voix.jusquau ? `, jusqu’au ${jourCourtDit(voix.jusquau, A)}` : ''}`));
  const dm = o.dernierMessage && /^\d{4}-\d{2}-\d{2}/.test(o.dernierMessage) ? o.dernierMessage.slice(0, 10) : '';
  if (dm && joursEntreLesDates(dm, A) < SILENCE_AVANT_SUGGESTION_JOURS) {
    return non('recemment', phrase(`La Maison lui a écrit le ${jourCourtDit(dm, A)} : une seule voix en quatorze jours, une suggestion à partir du ${jourCourtDit(plusJoursIso(dm, SILENCE_AVANT_SUGGESTION_JOURS), A)}`));
  }
  if (o.depuis === 'aujourdhui' && voix) return non('dix-du-lundi', 'Les dix du lundi s’occupent d’elle.');
  return { oui: true, derniere };
}

/* ── LE JOUR ET L'HEURE ───────────────────────────────────────────────── */

/** LE JOUR D'OFFICE : celui de son rythme depuis sa dernière venue, s'il
    n'est pas passé ; sinon dans une semaine. Jamais avant demain. */
export function leJourProposeAFroid(o: { derniere: string; rythmeJours: number | null | undefined; aujourdhui: string }): { vise: string; selon: 'rythme' | 'une-semaine' } {
  const demain = plusJoursIso(o.aujourdhui, 1);
  if (o.rythmeJours && Number.isFinite(o.rythmeJours) && o.rythmeJours > 0) {
    const r = plusJoursIso(o.derniere, Math.round(o.rythmeJours));
    if (r >= demain) return { vise: r, selon: 'rythme' };
  }
  return { vise: plusJoursIso(o.aujourdhui, JOURS_PAR_DEFAUT_A_FROID), selon: 'une-semaine' };
}

/** UN JOUR PERMIS : jamais aujourd'hui ni avant (premier jour possible : demain). */
export const estUnJourPermisAFroid = (iso: string, aujourdhui: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso > aujourdhui;
/** UNE HEURE PERMISE : jamais avant 08:30 (`PREMIER_RENDEZ_VOUS_MIN`). */
export const estUneHeurePermiseAFroid = (h: string): boolean => {
  const m = /^(\d{2}):(\d{2})$/.exec(h);
  return !!m && Number(m[1]) * 60 + Number(m[2]) >= PREMIER_RENDEZ_VOUS_MIN;
};

/** LES PLACES D'UN JOUR, GARDÉES : ni le jour même, ni avant 08:30. */
export const placesPermisesAFroid = (aujourdhui: string, placesDe: (iso: string) => { ferme: boolean; heures: readonly string[] }) =>
  (iso: string): { ferme: boolean; heures: readonly string[] } => {
    if (!estUnJourPermisAFroid(iso, aujourdhui)) return { ferme: false, heures: [] };
    const p = placesDe(iso);
    return { ferme: p.ferme, heures: p.heures.filter(estUneHeurePermiseAFroid) };
  };

/** LA PLACE À FROID : le jour visé (jamais avant demain), à son heure chez son
    maître si elle est libre, sinon la plus proche (`laPlaceDeLaPuce`). */
export function laPlaceAFroid(o: {
  vise: string; aujourdhui: string; placesDe: (iso: string) => { ferme: boolean; heures: readonly string[] }; heureHabituelle?: string | null;
}): PlaceDeLaPuce | null {
  return laPlaceDeLaPuce({ vise: o.vise, aujourdhui: o.aujourdhui, placesDe: placesPermisesAFroid(o.aujourdhui, o.placesDe), heureHabituelle: o.heureHabituelle });
}

/** LES TROIS PUCES : dans 1, 2 et 3 semaines depuis aujourd'hui. */
export function lesPucesAFroid(o: {
  aujourdhui: string; placesDe: (iso: string) => { ferme: boolean; heures: readonly string[] }; heureHabituelle?: string | null;
}): { n: number; vise: string; place: PlaceDeLaPuce | null }[] {
  return SEMAINES_A_FROID.map((n) => {
    const vise = dansNSemaines(o.aujourdhui, n);
    return { n, vise, place: laPlaceAFroid({ vise, aujourdhui: o.aujourdhui, placesDe: o.placesDe, heureHabituelle: o.heureHabituelle }) };
  });
}

/** POURQUOI CETTE DATE, pour l'équipe. */
export function raisonAFroid(o: {
  selon: 'rythme' | 'une-semaine'; rythmeJours: number | null | undefined; vise: string; jourDit: (iso: string) => string;
  /** Le jour que la place a pris, quand le jour visé était fermé ou plein. */
  iso?: string;
}): string {
  const r = o.rythmeJours && o.rythmeJours > 0 ? dureeDite(Math.round(o.rythmeJours)) : '';
  const base = o.selon === 'rythme' ? `Son rythme (${r}) la ramène le ${o.jourDit(o.vise)}.`
    : r ? `Dans une semaine : son rythme (${r}) est déjà passé.` : 'Dans une semaine : son rythme ne se lit pas encore.';
  return o.iso && o.iso !== o.vise ? `${base} Le ${o.jourDit(o.vise)} n’a pas de place pour sa durée : le ${o.jourDit(o.iso)}, la première qui suit.` : base;
}

/* ── LES DIX DU LUNDI ─────────────────────────────────────────────────── */

/** CE QUE LES DIX DU LUNDI DISENT DE CHAQUE CLIENTE : écartée par une liste
    (« plus tard » jusqu'à sa date, « pas joignable », déjà écrite : la règle
    de `ecarteesParLesListes`), ou dans la liste de cette semaine. */
export function voixDesDixDuLundi(doc: DocumentDuLundi, branchId: string, aujourdhui: string): Map<string, VoixDuLundi> {
  const out = new Map<string, VoixDuLundi>();
  for (const [id, r] of ecarteesParLesListes(doc, branchId, aujourdhui)) {
    if (r === 'plus-tard' || r === 'injoignable' || r === 'recemment') out.set(id, { raison: r });
  }
  for (const l of Object.values(doc.listes)) {
    if (l.branchId !== branchId) continue;
    for (const x of l.lignes) {
      if (x.geste?.quoi === 'plus-tard' && out.get(x.clientId)?.raison === 'plus-tard') out.set(x.clientId, { raison: 'plus-tard', jusquau: x.geste.jusquau });
    }
  }
  for (const x of doc.listes[cleDeLaListe(branchId, semaineIso(aujourdhui))]?.lignes ?? []) {
    if (!out.has(x.clientId)) out.set(x.clientId, { raison: 'dans-la-liste' });
  }
  return out;
}

/* ── AUJOURD'HUI : LES CLIENTES À QUI SUGGÉRER ───────────────────────── */

export type ASuggerer = { clientId: string; derniere: string; retardJours: number };

/** LES DIX DU JOUR : les clientes qui peuvent recevoir une suggestion, dont
    la prochaine venue estimée (`retardDe`, l'`overdueDays` de la Cadence) est
    passée d'au moins sept jours, venues il y a moins de cinq mois (hors
    Inactives), sans message de la Maison ni de Perle depuis quatorze jours,
    hors des dix du lundi. Dix au plus, les plus en retard d'abord ; une
    cliente une fois. */
export function lesClientesASuggerer(o: {
  fiches: readonly FicheASuggerer[];
  rdvs: readonly RdvASuggerer[];
  aujourdhui: string;
  /** Son retard sur sa prochaine venue estimée, en jours ; `null` : pas d'estimation. */
  retardDe: (clientId: string) => number | null;
  numerosEnStop?: ReadonlySet<string>;
  /** Le dernier message hors service ou WhatsApp sortant, par fiche (AAAA-MM-JJ). */
  derniersMessages?: ReadonlyMap<string, string>;
  voixDuLundi?: ReadonlyMap<string, VoixDuLundi>;
}): ASuggerer[] {
  const parCliente = new Map<string, RdvASuggerer[]>();
  for (const a of o.rdvs) {
    if (!a.clientId) continue;
    const l = parCliente.get(a.clientId);
    if (l) l.push(a); else parCliente.set(a.clientId, [a]);
  }
  const vues = new Set<string>();
  const out: ASuggerer[] = [];
  for (const f of o.fiches) {
    if (!f?.id || vues.has(f.id)) continue;
    vues.add(f.id);
    const v = peutRecevoirUneSuggestion({
      fiche: f, rdvs: parCliente.get(f.id) ?? [], aujourdhui: o.aujourdhui, numerosEnStop: o.numerosEnStop,
      dernierMessage: o.derniersMessages?.get(f.id) ?? null, voixDuLundi: o.voixDuLundi?.get(f.id) ?? null, depuis: 'aujourdhui',
    });
    if (!v.oui) continue;
    if (dortDepuisLongtemps(f, v.derniere.date, o.aujourdhui)) continue;
    const retard = o.retardDe(f.id);
    if (retard === null || !Number.isFinite(retard) || retard < RETARD_POUR_AUJOURDHUI_JOURS) continue;
    out.push({ clientId: f.id, derniere: v.derniere.date, retardJours: retard });
  }
  return out
    .sort((a, b) => b.retardJours - a.retardJours || a.clientId.localeCompare(b.clientId))
    .slice(0, SUGGESTIONS_PAR_JOUR);
}
