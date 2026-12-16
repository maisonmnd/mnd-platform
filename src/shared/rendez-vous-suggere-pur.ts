/* ══ LE RENDEZ-VOUS SUGGÉRÉ · 15 novembre 2026 ══════════════════════════
   « The way you make automatic appointments is not good » ; « call it
   suggested appointment » ; « après avoir terminé un RDV, il y a une
   ambiguïté car on ne comprend pas qu'une nouvelle transaction commence avec
   un futur RDV, il faut revoir la transition » ; « l'option de cocher 3, 4,
   5, 6, 8 et 12 semaines, ou choisir une date » (Yéman, 14 novembre 2026,
   après Mme F. : « je n'avais pas pris de rdv pour demain », et l'assistant
   qui lui répondait « vous avez bien un rendez-vous confirmé »).

   Maquette `public/maquette-le-rendez-vous-suggere.html`
   (PeiD4o4yfCY4GajdGJ52Ez), quatre arbitrages tranchés au sélecteur le
   14 novembre 2026, « construis » le 15 :
   A · sans réponse, la place reste tenue ; relance trois jours avant ; la
       veille à 10 h le comptoir est prévenu (l'appeler ou libérer la place) ;
       rien ne s'efface seul ;
   B · les rendez-vous posés AVANT ce jour restent « Confirmé », sans
       message : seul celui que la seconde étape pose porte la marque ;
   C · la proposition part en fermant la fenêtre, une seule fois ;
   D · les semaines aussi dans « Nouveau rendez-vous » › Quand, comptées
       depuis sa dernière venue.

   UNE MARQUE STOCKÉE, PAS UNE DÉDUCTION. `repriseDe` dit d'où vient un
   rendez-vous ; il ne dit pas si elle a dit oui (B : 45 reprises d'avant
   restent confirmées). La seconde étape pose `suggereLe` ; « Je confirme »
   (WhatsApp, Ma Couronne) ou « Elle a dit oui » (le comptoir) posent
   `confirmeeParLaClienteLe`. Le statut reste « confirmé » : la place est
   tenue au Carnet, dans les places du « + RDV », dans les comptes.

   Pur, sans magasin ni React. Le bloc ⟨rendez-vous-suggere⟩ est RECOPIÉ dans
   confirmation-rdv et rappels-j1 (une fonction Edge n'importe rien du
   dépôt) ; `verifie-les-douze-lunes` garde les copies identiques.
   `scripts/verifie-le-rendez-vous-suggere.mjs` l'éprouve (et `--prouve`). */

/* ⟨rendez-vous-suggere⟩ */
/** Les marques que lit le juge : le statut, la pose par la Maison, son oui. */
export type MarquesDeLaSuggestion = {
  status?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown; autreMomentDemandeLe?: unknown;
};
const marquePosee = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;

/** SUGGÉRÉ : posé par la Maison (`suggereLe`), tenu, et pas encore de oui. */
export function estSuggere(a: MarquesDeLaSuggestion | null | undefined): boolean {
  return !!a && a.status === 'confirmé' && marquePosee(a.suggereLe) && !marquePosee(a.confirmeeParLaClienteLe);
}

/** Trois jours avant : la relance d'une suggestion sans réponse. */
export const JOURS_AVANT_LA_RELANCE = 3;

/** « Bonjour Mme F., merci pour votre visite… » : le message de la
    proposition, en fermant la fenêtre (le modèle `proposition_rituel`,
    {{1}} l'appel, {{2}} le moment, {{3}} les gestes). Mot pour mot le corps
    approuvé chez Meta le 15 novembre 2026 : Meta refuse un corps qui finit
    par une variable, la question finale y a été ajoutée. */
export function texteDeLaProposition(o: { appel: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, merci pour votre visite. Pour garder le rythme de vos locks, nous vous proposons votre prochain rituel le ${o.quand} : ${o.gestes}. Cette date vous convient-elle ?`;
}

/** La relance, trois jours avant, quand elle n'a pas répondu (le modèle
    `reprise_proposee`, mêmes variables). Elle ne dit jamais « votre
    rendez-vous » : elle n'a rien réservé. */
export function texteDeLaRelance(o: { appel: string; quand: string; gestes: string }): string {
  return `Bonjour ${o.appel}, notre proposition du ${o.quand} pour votre prochain rituel (${o.gestes}) vous convient-elle ?`;
}

/** Les deux réponses, dans cet ordre : ce que chaque bouton rapporte au
    webhook (REPRISE_OK / REPRISE_AUTRE, lus depuis le 29 septembre 2026). */
export function composantsDeLaProposition(o: { appel: string; quand: string; gestes: string; apptId: string }): unknown[] {
  return [
    { type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_OK:${o.apptId}` }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `REPRISE_AUTRE:${o.apptId}` }] },
  ];
}
/* ⟨/rendez-vous-suggere⟩ */

/* ── CE QUE LE TRÔNE EN DIT ────────────────────────────────────────────── */

export type EtatDeLaSuggestion = 'sans-reponse' | 'autre-moment' | 'confirmee';

/** Où en est une suggestion. `null` : ce n'en est pas une (prise par elle,
    posée avant le 15 novembre 2026, ou annulée). */
export function etatDeLaSuggestion(a: MarquesDeLaSuggestion | null | undefined): EtatDeLaSuggestion | null {
  if (!a || !marquePosee(a.suggereLe) || a.status === 'annulé') return null;
  if (marquePosee(a.confirmeeParLaClienteLe)) return 'confirmee';
  return marquePosee(a.autreMomentDemandeLe) ? 'autre-moment' : 'sans-reponse';
}

const plusJours = (iso: string, n: number): string => {
  const t = Date.parse(`${iso}T12:00:00Z`);
  return Number.isFinite(t) ? new Date(t + n * 86_400_000).toISOString().slice(0, 10) : iso;
};

/** Le jour de sa relance (trois jours avant). */
export const jourDeLaRelance = (dateIso: string): string => plusJours(dateIso, -JOURS_AVANT_LA_RELANCE);

/** LA TUILE DU CARNET : « Proposé le 14 nov. 2026 · sans réponse · relance le
    23 déc. », « … · elle demande un autre moment », « Suggéré le 7 nov. 2026,
    confirmé par elle le 8 nov. ». `court` : « 14 nov. 2026 ». */
export function ceQueDitLaSuggestion(
  a: MarquesDeLaSuggestion & { date?: string },
  o: { court: (iso: string) => string; aujourdhui: string },
): string {
  const etat = etatDeLaSuggestion(a);
  if (!etat) return '';
  const le = o.court(String(a.suggereLe).slice(0, 10));
  if (etat === 'confirmee') return `Suggéré le ${le}, confirmé par elle le ${o.court(String(a.confirmeeParLaClienteLe).slice(0, 10))}`;
  if (etat === 'autre-moment') return `Proposé le ${le} · elle demande un autre moment`;
  const relance = a.date ? jourDeLaRelance(a.date) : '';
  return relance && relance >= o.aujourdhui
    ? `Proposé le ${le} · sans réponse · relance le ${o.court(relance)}`
    : `Proposé le ${le} · sans réponse`;
}

/** LA SUGGESTION EN BREF (16 décembre 2026, Yéman : « supprime les longs
    textes sur Suggéré par la Maison, mets de l'ordre ») : ce que la fenêtre
    du rendez-vous dit à côté de sa pastille « Suggéré ». « Sans réponse ·
    relance le 24 janv. 2027 », « Elle demande un autre moment ». La phrase
    entière (`ceQueDitLaSuggestion`) reste au survol. `''` : pas une suggestion. */
export function laSuggestionEnBref(
  a: MarquesDeLaSuggestion & { date?: string },
  o: { court: (iso: string) => string; aujourdhui: string },
): string {
  const etat = etatDeLaSuggestion(a);
  if (!etat) return '';
  if (etat === 'confirmee') return `Confirmé par elle le ${o.court(String(a.confirmeeParLaClienteLe).slice(0, 10))}`;
  if (etat === 'autre-moment') return 'Elle demande un autre moment';
  const relance = a.date ? jourDeLaRelance(a.date) : '';
  return relance && relance >= o.aujourdhui ? `Sans réponse · relance le ${o.court(relance)}` : 'Sans réponse';
}

/* ── REPASSER EN SUGGESTION · 26 novembre 2026 ─────────────────────────
   « Oui, ajoute Repasser en suggestion, sans message » (Yéman, 26 novembre
   2026). Le geste inverse de « Elle a dit oui » : un rendez-vous confirmé
   redevient une suggestion de la Maison.
   RIEN NE PART AU GESTE : ni la proposition, ni « c'est confirmé ».
   `sansConfirmation` se pose, et confirmation-rdv ne regarde plus ce
   rendez-vous (sans lui, une confirmation ratée ou une place prise sur
   WhatsApp se serait rattrapée en proposition au passage suivant).
   Ensuite il vit comme toute suggestion : la place reste tenue, rien ne
   s'efface seul, aucun rappel ne part tant qu'elle n'a pas dit oui, et la
   relance part trois jours avant si ce jour n'est pas passé.
   JAMAIS SUR UNE PLACE PRISE EN LIGNE (`attenduJusquAu`) : son oui retiré,
   la base la libérerait dans les cinq minutes (libere_les_places_en_attente,
   0222). Ni sur un rendez-vous passé, ni sans fiche, ni déjà suggéré.
   `scripts/verifie-repasser-en-suggestion.mjs` l'éprouve (et `--prouve`). */

/** La minute de Cotonou (UTC+1, sans heure d'été), « 2026-11-26 14:05 ». */
const minuteACotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

/** Ce que le geste lit d'un rendez-vous. */
export type RendezVousARepasser = MarquesDeLaSuggestion & {
  clientId?: unknown; date?: unknown; time?: unknown; attenduJusquAu?: unknown;
};

/** Le bouton se montre : confirmé, à venir (à l'heure de Cotonou), avec sa
    fiche, pas déjà suggéré, pas pris en ligne. */
export function peutRepasserEnSuggestion(a: RendezVousARepasser | null | undefined, maintenantMs: number): boolean {
  if (!a || a.status !== 'confirmé' || estSuggere(a)) return false;
  if (typeof a.clientId !== 'string' || a.clientId.trim() === '') return false;
  if (marquePosee(a.attenduJusquAu)) return false;
  const jour = typeof a.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : '';
  const heure = typeof a.time === 'string' && /^\d{2}:\d{2}$/.test(a.time) ? a.time : '';
  if (!jour || !heure || !Number.isFinite(maintenantMs)) return false;
  return `${jour} ${heure}` > minuteACotonou(maintenantMs);
}

/** Ce que le geste écrit : la marque de la Maison (datée de maintenant), le
    drapeau qui tait la confirmation ; son oui, celui du comptoir et « un autre
    moment » tombent. Rien d'autre ne bouge. */
export function enSuggestion<A extends RendezVousARepasser & { sansConfirmation?: boolean; ouiNoteParLeComptoir?: boolean; suggereLe?: string }>(
  a: A,
  maintenantIso: string,
): A {
  const { confirmeeParLaClienteLe: _oui, ouiNoteParLeComptoir: _comptoir, autreMomentDemandeLe: _autre, ...reste } = a;
  return { ...reste, suggereLe: maintenantIso, sansConfirmation: true } as A;
}

/** Ce que le Trône dit après le geste. `court` : « 3 déc. 2026 ». */
export function ceQueDitLeRetourEnSuggestion(a: { date?: unknown }, o: { court: (iso: string) => string; aujourdhui: string }): string {
  const jour = typeof a.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : '';
  const relance = jour ? jourDeLaRelance(jour) : '';
  const suite = relance && relance >= o.aujourdhui
    ? `la relance part le ${o.court(relance)}`
    : 'trop proche pour la relance de trois jours avant';
  return `Repassé en suggestion, sans message. Aucun rappel tant qu’elle n’a pas dit oui ; ${suite}.`;
}

/* ── LES SEMAINES DE LA SUITE ──────────────────────────────────────────── */

/** « 3, 4, 5, 6, 8 et 12 semaines » (Yéman). */
export const SEMAINES_DE_LA_SUITE: readonly number[] = [3, 4, 5, 6, 8, 12];

/** LA PUCE DE SON RYTHME : la plus proche de son rythme, en semaines (à
    égalité, la plus courte). `null` : pas de rythme lisible. */
export function semaineDuRythme(rythmeJours: number | null | undefined): number | null {
  if (!rythmeJours || !Number.isFinite(rythmeJours) || rythmeJours <= 0) return null;
  const s = rythmeJours / 7;
  let meilleure: number | null = null;
  let ecart = Infinity;
  for (const n of SEMAINES_DE_LA_SUITE) {
    const e = Math.abs(n - s);
    if (e < ecart - 1e-9) { ecart = e; meilleure = n; }
  }
  return meilleure;
}

/** Le jour visé par une puce, depuis sa venue. */
export const dansNSemaines = (depuisIso: string, n: number): string => plusJours(depuisIso, n * 7);

const enMinutes = (h: string): number => { const [hh, mm] = h.split(':').map(Number); return (hh || 0) * 60 + (mm || 0); };

export type PlaceDeLaPuce = {
  iso: string;
  heure: string;
  /** Le jour que la puce visait. */
  vise: string;
  /** 'aucun' : le jour visé, à son heure ; 'heure' : le jour visé, une
      autre heure ; 'jour' : le jour visé est fermé ou plein, le suivant. */
  ecart: 'aucun' | 'heure' | 'jour';
};

/** LA PLACE D'UNE PUCE : le jour visé (jamais avant demain), à son heure
    habituelle si elle est libre, sinon l'heure libre la plus proche ; un jour
    fermé ou plein passe au jour ouvert suivant qui a une place pour sa durée.
    `null` : rien dans l'horizon. */
export function laPlaceDeLaPuce(o: {
  vise: string;
  aujourdhui: string;
  placesDe: (iso: string) => { ferme: boolean; heures: readonly string[] };
  heureHabituelle?: string | null;
  horizon?: number;
}): PlaceDeLaPuce | null {
  const demain = plusJours(o.aujourdhui, 1);
  const depart = o.vise < demain ? demain : o.vise;
  const horizon = o.horizon ?? 28;
  for (let i = 0; i <= horizon; i += 1) {
    const iso = plusJours(depart, i);
    const p = o.placesDe(iso);
    if (p.ferme || p.heures.length === 0) continue;
    const sienne = o.heureHabituelle ?? null;
    const heure = lHeureDuJour(p.heures, sienne);
    const ecart: PlaceDeLaPuce['ecart'] = iso !== o.vise ? 'jour' : sienne && heure !== sienne ? 'heure' : 'aucun';
    return { iso, heure, vise: o.vise, ecart };
  }
  return null;
}

/** L'HEURE D'UN JOUR QUI A DES PLACES : son heure habituelle si elle est
    libre, sinon l'heure libre la plus proche (à égalité, la plus tôt) ;
    sans heure habituelle, la première. */
function lHeureDuJour(heures: readonly string[], sienne: string | null): string {
  if (!sienne) return heures[0];
  if (heures.includes(sienne)) return sienne;
  return [...heures].sort((a, b) => Math.abs(enMinutes(a) - enMinutes(sienne)) - Math.abs(enMinutes(b) - enMinutes(sienne)) || enMinutes(a) - enMinutes(b))[0];
}

/* ══ LE JOUR CHOISI À LA MAIN — 20 novembre 2026 ════════════════════════
   « Ekoundayo a fini son rendez-vous, j'ai pris rendez-vous pour lui le
   22 décembre ; maintenant je vois le 25. Je n'ai jamais confirmé un
   rendez-vous pour le 25 » (Yéman). Le jour touché dans « Une autre date »
   ne faisait que s'allumer, et « Ou choisir une date » passait sans bruit
   au jour suivant quand le jour choisi était fermé ou plein : le geste
   plein posait alors une date que personne n'avait choisie.

   UNE DATE CHOISIE À LA MAIN EST CELLE-LÀ, JAMAIS UNE AUTRE. À son heure si
   elle est libre, sinon l'heure libre la plus proche, le même jour. Fermé,
   plein ou passé : la carte ne bouge pas, l'écran le dit, et le jour
   suivant ne se prend que d'un toucher. Les puces « dans n semaines »,
   elles, visent une distance, pas un jour : elles gardent `laPlaceDeLaPuce`,
   et leur étiquette dit le jour qu'elles prennent. */
export type JourSansPlace = { iso: string; manque: 'ferme' | 'plein' | 'passe' };

export function laPlaceDuJourChoisi(o: {
  iso: string;
  aujourdhui: string;
  placesDe: (iso: string) => { ferme: boolean; heures: readonly string[] };
  heureHabituelle?: string | null;
}): PlaceDeLaPuce | JourSansPlace {
  if (o.iso < plusJours(o.aujourdhui, 1)) return { iso: o.iso, manque: 'passe' };
  const p = o.placesDe(o.iso);
  if (p.ferme) return { iso: o.iso, manque: 'ferme' };
  if (p.heures.length === 0) return { iso: o.iso, manque: 'plein' };
  const sienne = o.heureHabituelle ?? null;
  const heure = lHeureDuJour(p.heures, sienne);
  return { iso: o.iso, heure, vise: o.iso, ecart: sienne && heure !== sienne ? 'heure' : 'aucun' };
}

export const estUnJourSansPlace = (x: PlaceDeLaPuce | JourSansPlace): x is JourSansPlace => 'manque' in x;

/* ── QUI A CHOISI LA DATE ──────────────────────────────────────────────── */

/** « Suggéré par la Maison » (le défaut) ou « Elle l'a choisi avec nous ». */
export type QuiAChoisi = 'suggere' | 'choisi';

/** Les champs qu'écrit la seconde étape : la marque d'une suggestion, ou
    rien (elle a dit oui au comptoir : un rendez-vous ordinaire, confirmé). */
export const marqueDeLaPose = (qui: QuiAChoisi, maintenantIso: string): { suggereLe?: string } =>
  (qui === 'suggere' ? { suggereLe: maintenantIso } : {});

/* ── LES COMPTES À VENIR ───────────────────────────────────────────────── */

/** « Les chiffres à venir le comptent à part : « à confirmer » » : les
    rendez-vous à venir qu'elle a pris ou confirmés, et les suggestions
    qui attendent son oui. */
export function comptesAVenir(
  appts: readonly (MarquesDeLaSuggestion & { date: string; status: string })[],
  aujourdhui: string,
): { confirmes: number; aConfirmer: number } {
  let confirmes = 0;
  let aConfirmer = 0;
  for (const a of appts) {
    if (a.date < aujourdhui || a.status !== 'confirmé') continue;
    if (estSuggere(a)) aConfirmer += 1; else confirmes += 1;
  }
  return { confirmes, aConfirmer };
}

/* ── LA VEILLE À 10 H : LE COMPTOIR PRÉVENU (arbitrage A) ──────────────── */

/** L'heure du salon où le comptoir apprend les suggestions de demain restées sans réponse. */
export const HEURE_DU_COMPTOIR_LA_VEILLE = 10;

/** Celles de demain qui attendent encore son oui : à appeler, ou la place à libérer. */
export const suggestionsSansReponse = <T extends MarquesDeLaSuggestion & { date?: string }>(appts: readonly T[], demain: string): T[] =>
  appts.filter((a) => a.date === demain && estSuggere(a));

/** La notification du comptoir : des initiales et des heures, jamais un nom. */
export function noteDuComptoir(lignes: readonly { initiales: string; heure: string }[]): { titre: string; corps: string } | null {
  if (lignes.length === 0) return null;
  const n = lignes.length;
  const qui = lignes.map((l) => `${l.initiales} à ${l.heure}`).join(', ');
  return {
    titre: n > 1 ? `${n} suggestions de demain sans réponse` : 'Une suggestion de demain sans réponse',
    corps: `${qui}. Appelez-la pour confirmer, ou libérez la place au Carnet.`,
  };
}

/** « Mme F. » → « F. » ; « Floriane Adjovi » → « F. A. ». */
export function initialesDe(nom: string | null | undefined): string {
  const mots = String(nom ?? '').replace(/(^|\s)(?:M\.|Mme|Mlle|Monsieur|Madame|Mademoiselle)(?=\s)/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return 'Une cliente';
  return mots.slice(0, 2).map((m) => `${m.charAt(0).toUpperCase()}.`).join(' ');
}
