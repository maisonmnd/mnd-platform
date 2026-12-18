/* ═══════════════════════════════════════════════════════════════════
   RELANCES-FACTURES — la tournée du matin des factures à régler.

   « Comment je fais des messages de relance tant que la cliente n'a pas
   payé ? » (Yéman, 18 octobre 2026). Maquette « Les relances » validée le
   même jour (public/maquette-les-relances.html, choix en base
   `maquette/relances`).

   Réveillée chaque matin à 10 h (heure du salon) par le cron, elle :
     ① lit les réglages : relances allumées (Paramètres › Relances), MND PAY
        et Tap & Go ouverts (le bouton « Régler » en a besoin) ;
     ② lit les factures du lancement et après, plus celles du rattrapage
        validé ; garde celles qui restent à régler, sans pause ;
     ③ décide la relance du jour (J+1, J+3, J+7, J+14, comptés depuis la
        facture, ou depuis la validation pour une facture rattrapée) ;
     ④ s'arrête pour une cliente qui a écrit à la Maison depuis la première
        relance, ou qui a déjà payé par un lien (même si aucun Trône n'est
        ouvert pour l'inscrire) ;
     ⑤ pose l'attente Tap & Go du reste (une par facture, comme mnd-pay) pour
        que le paiement revienne seul sur la facture ;
     ⑥ DÉPOSE le message dans la salle d'attente des envois (le facteur
        `envois-partent` le porte, jamais pendant les heures calmes), une
        ligne par facture et par rang, à identifiant déterministe : le cron
        peut se réveiller dix fois, une relance ne part qu'une.

   JAMAIS DEUX RELANCES LE MÊME JOUR À LA MÊME CLIENTE, même pour deux
   factures. Une borne par passage : quarante messages au plus.

   LA PIÈCE D'UNE FORMULE NE SE RELANCE PLUS SUR SON RESTE (20 octobre 2026,
   parcours de l'abonnée, décision 6 : le contrat fait foi, la pièce suit).
   Elle porte le prix entier dès le premier versement : la relancer à J+1
   réclamait la deuxième échéance un mois avant son jour. Désormais elle se
   relance sur l'ÉCHÉANCIER du contrat, lu par une copie bornée du juge
   unique (`abonnee-pur.ts`) :
     · jamais avant l'échéance : la première relance part le LENDEMAIN du
       jour dû, et une échéance écrite un dimanche se juge le lundi ;
     · le montant réclamé est l'échu en retard, jamais l'à venir ;
     · une formule Chaque Lune ne se relance JAMAIS : une lune non réglée met
       la formule en pause, ce n'est pas une dette ;
     · une formule retenue (rien de dû), effacée ou résiliée : rien ;
     · chaque échéance a sa propre suite J+1, J+3, J+7, J+14 ;
     · la tête portée n'a pas de numéro : on écrit à celle qui paie pour son
       foyer.
   La veille d'une échéance, c'est `rappels-d-echeance` qui écrit.

   RIEN NE PART SANS SON MODÈLE : le secret WA_TEMPLATE_RELANCE nomme le
   modèle approuvé par Meta (`rappel_de_reglement`). Variables : {{1}} son
   appel, {{2}} le jour de la facture avec l'année, {{3}} le reste ; bouton
   URL dynamique « Régler » (payer.html?tg={{1}}). Jamais le numéro de la
   pièce dans le texte : WhatsApp le prend pour un téléphone.

   UN SEUL RAPPEL PAR PAYEUR (28 octobre 2026) : quand le secret
   WA_TEMPLATE_RAPPEL_DU_POINT nomme son modèle (`rappel_du_point`), les
   factures d'un même payeur, dès deux, partent en un seul rappel.
   Variables : {{1}} son appel, {{2}} le total des restes, {{3}} ce qu'il
   couvre (« vos 2 rituels, du 18 au 20 octobre 2026 ») ; même bouton.
   Sans ce secret (son choix au sélecteur, 28 octobre 2026), les factures
   d'un même payeur et du même jour partent en un seul rappel avec le modèle
   `rappel_de_reglement` (« votre facture du 27 octobre 2026 attend encore son
   règlement, reste 40 000 F ») ; des jours différents attendent le modèle.

   AU PARENT (28 octobre 2026, « les messages de relance doivent partir au
   parent ») : une facture va au payeur du compte famille de l'une de ses
   fiches s'il a un numéro, modèle ou pas (`destinataireDeLaRelance`). Un
   enfant hors du compte mais au numéro d'un frère qui y est le suit.

   UN RYTHME PAR TYPE (28 octobre 2026) : Paramètres › Relances dit les jours
   d'une cliente seule (J+1, J+3, J+7, J+14 d'origine) et ceux d'un compte
   famille (J+7, J+14, J+30 d'origine) ; « Décaler la prochaine relance » sur
   la facture fixe le jour de la suivante, les autres gardent leurs écarts.
   Une suite se compte sur toutes ses factures, seules ou groupées
   (`partiesDuCycle`) : entrer dans un rappel groupé ou en sortir ne la
   recommence jamais.

   LES RELANCES PROGRAMMÉES (21 novembre 2026, « Le point ») : la direction
   coche une ou plusieurs factures et choisit leurs jours ; chacune porte le
   même plan (`relanceProgrammee`). Elles partent MÊME LA SUITE AUTOMATIQUE
   ÉTEINTE (le dimanche, Tap & Go et le facteur gardent leurs portes), avant
   elle, par le même chemin (l'attente, la porte « ce qui va partir », la
   salle ou l'envoi direct, le fil) : une facture, la relance d'une facture ;
   plusieurs du même plan et du même numéro, un seul rappel. Rien ne part si
   le plan est arrêté, le jour sauté, la facture réglée ou en pause, ou si
   elle a écrit à la Maison depuis la programmation. Une facture d'un plan
   vivant sort de la suite automatique.

   AUCUN SECRET ICI. Tout vient de l'environnement de la fonction.
   Déploiement : Supabase → Edge Functions → New function
   « relances-factures » → coller CE FICHIER ENTIER → Deploy. Puis le cron
   (Integrations → Cron), `0 9 * * *` : 9 h à Greenwich, 10 h au salon.
   ═══════════════════════════════════════════════════════════════════ */

import { createClient } from 'npm:@supabase/supabase-js@2';

// ── DEBUT tournee (tout le juge et la tournée : scripts/verifie-les-relances les rejoue contre une base simulée)

const TZ = 'Africa/Porto-Novo'; // le fuseau du salon, pas celui du serveur

/** La version de ce fichier, rendue dans chaque réponse. */
const VERSION = '2026-12-18-b · le lien « Régler » dans la relance d’une facture (les Portes du paiement, vague E, L02) : quand le secret WA_TEMPLATE_RELANCE_REGLER nomme son modèle approuvé, une facture seule part avec le bouton « Régler » de SA page (r-<jeton>, demandé à terminer-et-regler, action lien), Tap & Go noté à côté sur la page ; sans ce modèle, ou sans lien, l’ancien bouton Tap & Go, comme avant ; Tap & Go éteint ne retient plus une relance qui porte son lien ; une cliente qui a payé par une page Régler (le registre, reg-lien- ou reg-<rdv>) n’est pas relancée ; 2026-12-18-a · la copie de l’arrêt d’avance : une confirmation déplacée a sa propre clé ; rien ne change ici ; 2026-11-21-b · le Trône lit le contrôle de santé (en-têtes CORS, pré-requête OPTIONS) ; les relances programmées partent aux jours que la direction a choisis, même la suite automatique éteinte ; ce qui va partir : une relance arrêtée d’avance, ou d’un modèle en pause, ne se dépose pas ; jamais une relance le dimanche, elle passe au lundi ; une séance manquée ne se perd pas : le prorata ne compte que les faites';

/** Numéro béninois → format international sans « + » (copie de rappels-j1). */
const numeroIntl = (brut: string | undefined): string | null => {
  const d = (brut ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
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
/* La Maison écrit « Madame Naffi ». Recopié de `src/shared/civilite.ts` ;
   `verifie-civilite` tient la copie. */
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

/** « 18 octobre 2026 » : le jour de la facture, L'ANNÉE DITE (règle de la Maison). */
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateDite = (iso: string): string => {
  const [a, m, j] = (iso ?? '').slice(0, 10).split('-').map(Number);
  return a && m && j ? `${j} ${MOIS[m - 1]} ${a}` : iso;
};

/** « 2 000 F ». */
const enFrancs = (xof: number): string => `${Math.round(xof).toLocaleString('fr-FR')} F`;

/* ══ LA SALLE D'ATTENTE — recopiée de rappels-j1 (src/shared/salle-des-envois.ts) ══ */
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

const depot = (maintenantMs: number, r: ReglesDeLaSalle, colis: Record<string, unknown>, prenom?: string): Record<string, unknown> => {
  const { partA, calme } = heureDeDepart(maintenantMs, r);
  return {
    deposeLe: new Date(maintenantMs).toISOString(), partA: new Date(partA).toISOString(),
    ...(calme ? { calme: true } : {}), ...(prenom ? { prenom } : {}), colis,
  };
};

// ── DEBUT relances (copie de src/shared/relances-pur.ts, éprouvée par scripts/verifie-les-relances)
export type ReglagesRelances = {
  /** Allumées par la direction (Paramètres › Relances). */
  actives?: boolean;
  /** Le jour du lancement : les factures datées de ce jour ou après se relancent d'office. */
  depuis?: string;
  /** Les trente jours d'avant le lancement, validés une fois, facture par facture. */
  rattrapage?: { valideLe: string; par?: string; ids: string[] };
  /** LES RYTHMES — 28 octobre 2026, « comment je réajuste les dates de relances
      pour les particuliers, les comptes famille » (Yéman) : les jours des
      relances, comptés depuis le départ, réglés dans Paramètres. Absents ou
      malformés, ceux d'origine. */
  rythmes?: { seule?: number[]; famille?: number[] };
  /** Ce que « Vérifier » a vu : le modèle du rappel du point est nommé au
      serveur. Le Trône le lit pour dire juste ; le serveur, lui, lit son secret. */
  modelePoint?: boolean;
};

/** J+1, J+3, J+7, J+14 : les jours des quatre relances d'une cliente seule, comptés depuis le départ. */
export const CADENCE_DES_RELANCES: readonly number[] = [1, 3, 7, 14];
/** Le rythme d'un compte famille, son choix au sélecteur le 28 octobre 2026 :
    une semaine, deux semaines, un mois. Trois relances. */
export const CADENCE_DES_FAMILLES: readonly number[] = [7, 14, 30];
/** Au plus six relances, la dernière au plus quatre-vingt-dix jours après le départ. */
export const RELANCES_AU_PLUS = 6;
export const JOURS_AU_PLUS = 90;
/** Ce que le rattrapage peut reprendre avant le lancement. */
export const JOURS_DE_RATTRAPAGE = 30;

/** Un rythme sain : des jours entiers, croissants, de 1 à 90, six au plus ; sinon `null`. */
export function rythmeValide(xs: unknown): number[] | null {
  if (!Array.isArray(xs) || xs.length === 0 || xs.length > RELANCES_AU_PLUS) return null;
  let avant = 0;
  for (const x of xs) {
    if (typeof x !== 'number' || !Number.isInteger(x) || x <= avant || x > JOURS_AU_PLUS) return null;
    avant = x;
  }
  return [...xs] as number[];
}

/** LE RYTHME D'UNE RELANCE : celui des comptes famille quand elle part à une
    fiche d'un compte famille, sinon celui des clientes seules. */
export const rythmeDe = (r: ReglagesRelances | undefined, famille: boolean): number[] =>
  famille ? rythmeValide(r?.rythmes?.famille) ?? [...CADENCE_DES_FAMILLES] : rythmeValide(r?.rythmes?.seule) ?? [...CADENCE_DES_RELANCES];

/** UNE RELANCE DÉCALÉE AU COMPTOIR (« il paie le 5 ») : la relance de rang
    `rang` part le jour `au`, et les suivantes gardent leurs écarts depuis elle. */
export type DecalageDesRelances = { au: string; rang: number; le: string; par?: string };

/** LE JOUR DE LA RELANCE n (1 à la longueur du rythme), décalage compris. */
export function jourDeLaRelance(depart: string, cadence: readonly number[], n: number, decalage?: DecalageDesRelances | null): string | null {
  if (!(n >= 1 && n <= cadence.length)) return null;
  const d = decalage && /^\d{4}-\d{2}-\d{2}$/.test(decalage.au) && decalage.rang >= 1 && decalage.rang <= cadence.length ? decalage : null;
  if (!d || n < d.rang) return horsDuDimanche(jourPlusR(depart, cadence[n - 1]));
  return horsDuDimanche(jourPlusR(d.au, cadence[n - 1] - cadence[d.rang - 1]));
}

/** Le décalage d'un rappel qui porte plusieurs factures : le plus récent posé sur l'une d'elles. */
export const decalageDe = (pieces: readonly { relancesDecalage?: DecalageDesRelances }[]): DecalageDesRelances | null =>
  pieces.map((p) => p.relancesDecalage).filter((x): x is DecalageDesRelances => !!x?.le).sort((a, b) => a.le.localeCompare(b.le)).pop() ?? null;

export const jourPlusR = (iso: string, j: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + j);
  return d.toISOString().slice(0, 10);
};

/** JAMAIS LE DIMANCHE — 29 octobre 2026, « jamais une relance de facture le
    dimanche. Il faut toujours aller le jour suivant » (Yéman). Un jour de
    relance qui tombe un dimanche passe au lundi, et la tournée du dimanche
    ne relance rien : celle du lundi reprend ce qui tombait la veille. */
export const estUnDimanche = (iso: string): boolean => new Date(`${iso}T12:00:00Z`).getUTCDay() === 0;
export const horsDuDimanche = (iso: string): string => (estUnDimanche(iso) ? jourPlusR(iso, 1) : iso);

/** L'identifiant d'une relance au journal des envois : une par facture et par rang. */
export const idDeLaRelance = (factureId: string, n: number): string => `rl-${factureId}-${n}-whatsapp`;

/** Une facture (jamais un devis, jamais un brouillon). */
export const seRelance = (f: { kind?: string; status?: string }): boolean =>
  f.kind === 'facture' && f.status !== 'brouillon';

/** LE JOUR D'OÙ SE COMPTENT SES RELANCES, ou null si elle n'en a pas.
    18 OCTOBRE 2026, « ne pas faire voir mon retard aux clients » (Yéman) :
    une pièce écrite APRÈS son jour (le rituel d'hier saisi ce matin) ne se
    relance pas seule ; la cliente a peut-être payé ce jour-là, et la
    relancer ferait voir le retard. Seules se relancent seules les pièces
    écrites le jour même (ou avant, un rituel prépayé), et celles que la
    direction a cochées au rattrapage. `jourDe` rend le jour local d'un instant. */
export function departDesRelances(f: { id: string; date: string; creeeLe?: string }, r: ReglagesRelances | undefined, jourDe: (iso: string) => string): string | null {
  const depuis = r?.depuis ?? '';
  if (!r?.actives || !/^\d{4}-\d{2}-\d{2}$/.test(depuis)) return null;
  const rt = r.rattrapage;
  if (rt && /^\d{4}-\d{2}-\d{2}$/.test(rt.valideLe) && rt.ids.includes(f.id) && f.date >= jourPlusR(depuis, -JOURS_DE_RATTRAPAGE)) {
    return rt.valideLe > f.date ? rt.valideLe : f.date;
  }
  if (f.date >= depuis && !!f.creeeLe && jourDe(f.creeeLe) <= f.date) return f.date;
  return null;
}

/** LA RELANCE À POSER AUJOURD'HUI (1 à la longueur du rythme), ou null.
    `parties` : les relances déjà déposées (un échec ne compte pas, il se
    retente) ; `derniereLe` : le jour de la dernière, pour qu'aucune cliente
    n'en reçoive deux le même jour. Sans rythme dit, celui d'une cliente seule. */
export function relanceDuJour(o: {
  depart: string | null; parties: number; derniereLe?: string; aujourdhui: string;
  resteXof: number; enPause: boolean; aRepondu: boolean;
  cadence?: readonly number[]; decalage?: DecalageDesRelances | null;
}): number | null {
  const cadence = o.cadence ?? CADENCE_DES_RELANCES;
  if (estUnDimanche(o.aujourdhui)) return null;
  if (!o.depart || !(o.resteXof > 0) || o.enPause || o.aRepondu) return null;
  if (o.parties >= cadence.length) return null;
  if (o.derniereLe && o.derniereLe >= o.aujourdhui) return null;
  const jour = jourDeLaRelance(o.depart, cadence, o.parties + 1, o.decalage);
  return jour !== null && jour <= o.aujourdhui ? o.parties + 1 : null;
}

/** Elle a écrit à la Maison depuis la première relance : tout s'arrête. */
export const aReponduDepuis = (messages: readonly { sens?: string; quand?: string }[], depuisIso: string | undefined): boolean =>
  !!depuisIso && messages.some((m) => m.sens === 'entrant' && (m.quand ?? '') > depuisIso);

/** Les verdicts du journal qui ne comptent pas comme une relance partie. */
export const RELANCE_A_RETENTER = new Set(['échec', 'périmé']);

export type LigneDeRelance = { id: string; statut?: string; quand?: string; numero?: string; invoiceIds?: readonly string[] };

/** LES RELANCES DÉJÀ PARTIES D'UN CYCLE — 28 octobre 2026. Celles de ses
    factures (leurs suites à elles, et les rappels groupés qui les portent),
    parties depuis son départ À CE NUMÉRO. Passer d'une facture seule à un
    rappel groupé, ou l'inverse, ne recommence jamais la suite : sinon un
    payeur dont les relances étaient faites en recevrait une par jour, quatre
    jours de suite (le trou vu par le-trone-15 au lot 3). Une relance partie
    à quelqu'un d'autre (l'enfant, avant que la règle du parent ne tienne) ne
    compte pas pour le payeur. Un échec ne compte pas, il se retente. */
export function partiesDuCycle(o: {
  factureIds: readonly string[]; depart: string; journal: readonly LigneDeRelance[]; jourDe: (iso: string) => string; numero?: string | null;
}): { parties: number; derniereLe?: string; premiereQuand?: string } {
  const chiffres = (t?: string | null) => (t ?? '').replace(/\D/g, '');
  const leNumero = chiffres(o.numero);
  const portees = new Set(o.factureIds);
  const siennes = new Set(o.factureIds.flatMap((id) => Array.from({ length: RELANCES_AU_PLUS }, (_, k) => idDeLaRelance(id, k + 1))));
  const vues = new Set<string>();
  let derniereLe: string | undefined;
  let premiereQuand: string | undefined;
  for (const l of o.journal) {
    if (vues.has(l.id) || !l.quand || RELANCE_A_RETENTER.has(l.statut ?? '')) continue;
    if (!siennes.has(l.id) && !(l.id.startsWith('rl-pt-') && (l.invoiceIds ?? []).some((x) => portees.has(x)))) continue;
    if (leNumero && l.numero && chiffres(l.numero) !== leNumero) continue;
    const jour = o.jourDe(l.quand);
    if (!jour || jour < o.depart) continue;
    vues.add(l.id);
    if (!derniereLe || jour > derniereLe) derniereLe = jour;
    if (!premiereQuand || l.quand < premiereQuand) premiereQuand = l.quand;
  }
  return { parties: vues.size, ...(derniereLe ? { derniereLe } : {}), ...(premiereQuand ? { premiereQuand } : {}) };
}

/** Numéro béninois → format international sans « + » (copie de numeroIntl des fonctions). */
export const numeroDeRelance = (brut: string | null | undefined): string | null => {
  const d = (brut ?? '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};

export type TeteDeRelance = { id: string; name?: string; phone?: string; familyId?: string; archived?: boolean };

/** LES COMPTES FAMILLE PAR NUMÉRO : deux frères inscrits au numéro du parent,
    l'un dans le compte famille, l'autre pas encore. Un numéro qui désigne
    deux comptes ne désigne personne. */
export function foyersParNumero(fiches: Iterable<TeteDeRelance>): Map<string, string> {
  const vus = new Map<string, string | null>();
  for (const f of fiches) {
    const n = numeroDeRelance(f.phone);
    if (!n || n.length < 8 || !f.familyId) continue;
    const avant = vus.get(n);
    vus.set(n, avant === undefined || avant === f.familyId ? f.familyId : null);
  }
  const m = new Map<string, string>();
  for (const [n, foyer] of vus) if (foyer) m.set(n, foyer);
  return m;
}

/** Le compte famille d'une fiche : le sien, sinon celui de son numéro. */
export const foyerDeLaFiche = (f: TeteDeRelance | undefined, parNumero: ReadonlyMap<string, string>): string | undefined =>
  f?.familyId ?? parNumero.get(numeroDeRelance(f?.phone) ?? '');

/** À QUI VA UNE RELANCE — 28 octobre 2026, « les messages de relance doivent
    partir au parent » (Yéman, après un rappel parti à l'enfant). Au payeur du
    compte famille de l'une de ses fiches, s'il a un numéro ; sinon la première
    de ses fiches qui a un numéro ; sinon la dernière. `ids` : la payeuse de la
    pièce, puis celle qu'elle concerne. `famille` : l'une d'elles est d'un
    compte famille qui a son payeur (le rythme des familles s'applique). */
export function destinataireDeLaRelance(
  ids: readonly (string | undefined)[], fiches: ReadonlyMap<string, TeteDeRelance>,
  payeurDuFoyer: ReadonlyMap<string, string>, parNumero: ReadonlyMap<string, string>,
): { fiche?: TeteDeRelance; famille: boolean } {
  const connues = ids.filter((x): x is string => !!x).map((id) => fiches.get(id)).filter((x): x is TeteDeRelance => !!x);
  let famille = false;
  for (const f of connues) {
    const payeurId = payeurDuFoyer.get(foyerDeLaFiche(f, parNumero) ?? '');
    if (!payeurId) continue;
    famille = true;
    const payeur = fiches.get(payeurId);
    if (payeur && numeroDeRelance(payeur.phone)) return { fiche: payeur, famille };
  }
  return { fiche: connues.find((f) => !!numeroDeRelance(f.phone)) ?? connues[connues.length - 1], famille };
}

/** UN RAPPEL POUR PLUSIEURS FACTURES D'UN MÊME PAYEUR (28 octobre 2026, son
    choix au sélecteur) : avec le modèle du point, toujours ; sans lui,
    seulement si toutes sont du même jour, avec le modèle déjà approuvé
    (« votre facture du 27 octobre 2026 attend encore son règlement, reste
    40 000 F ») ; des jours différents attendent le modèle du point. */
export const formeDuRappel = (jours: readonly string[], modelePoint: boolean): 'point' | 'jour' | 'attend' =>
  modelePoint ? 'point' : new Set(jours).size === 1 ? 'jour' : 'attend';

/** LE RAPPEL DU POINT — 28 octobre 2026, « un seul rappel par payeur »
    (maquette du point du compte VZ7F7MNJ…) : les factures ordinaires d'un
    même payeur se rappellent ensemble dès deux, en un message et un total.
    Leur suite J+1, J+3, J+7, J+14 se compte depuis la plus récente : une
    nouvelle visite relance le cycle, sous un identifiant neuf. */
export const idDuRappelDuPoint = (payeurId: string, depart: string, n: number): string => `rl-pt-${payeurId}-${depart}-${n}-whatsapp`;
/** Le départ du rappel du point : celui de sa facture la plus récente. */
export const departDuPoint = (departs: readonly (string | null)[]): string | null =>
  departs.filter((d): d is string => !!d).sort().pop() ?? null;

/* ══ LES RELANCES PROGRAMMÉES — 21 novembre 2026 ═══════════════════════════
   « Le point financier que nous pouvons ensuite suivre : l'état, payé ou
   réglé ; envoyé par WhatsApp ; relance (skip next) ; programmer une relance
   sur une ou plusieurs factures combinées » (Yéman), puis « construis » sur
   la maquette GqBogAWn… (choix par défaut : seules partent les relances
   programmées, la tournée automatique reste éteinte).

   UN PLAN, PORTÉ PAR CHACUNE DE SES FACTURES. La direction coche une ou
   plusieurs factures, choisit le premier jour et le pas (une fois, tous les
   7 ou 14 jours, quatre au plus) : chaque facture reçoit le même
   `relanceProgrammee`, même `plan`, mêmes `jours`. La tournée de 10 h les
   réunit par plan : une facture seule part avec le modèle de la relance ;
   plusieurs, en un seul rappel (le modèle du point, ou le modèle de la
   relance quand toutes sont du même jour). Les factures d'un plan sortent de
   la suite automatique : la direction a choisi leurs jours.

   CE QUI L'ARRÊTE, sans qu'on y touche : le reste à zéro (réglée), un message
   d'elle depuis la programmation (la conversation passe à l'équipe), le plan
   arrêté. Sauter la prochaine la retire de la liste ; la décaler la remplace
   par un autre jour. Jamais un dimanche : un jour qui tombe le dimanche part
   le lundi, comme la tournée automatique. */
export type RelanceProgrammee = {
  /** L'identifiant du plan, commun aux factures relancées ensemble. */
  plan: string;
  /** Les jours prévus, AAAA-MM-JJ, triés, sans dimanche. */
  jours: string[];
  /** Les jours sautés (« Sauter la prochaine »). */
  sautes?: string[];
  /** Quand et par qui il a été programmé ; une réponse d'elle après `le` l'arrête. */
  le: string;
  par?: string;
  /** « Arrêter les relances » : plus rien ne part. */
  arreteLe?: string;
};

/** Au plus quatre relances programmées, la dernière au plus 90 jours après la première. */
export const RELANCES_PROGRAMMEES_AU_PLUS = 4;
/** Les pas qu'on peut choisir : une fois (0), une semaine, deux semaines. */
export const PAS_DES_RELANCES_PROGRAMMEES: readonly number[] = [0, 7, 14];

/** LES JOURS D'UN PLAN : le premier jour (hors dimanche), puis tous les `pas` jours, quatre au plus. */
export function joursDuPlan(debut: string, pas: number): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(debut)) return [];
  const p = PAS_DES_RELANCES_PROGRAMMEES.includes(pas) ? pas : 0;
  const n = p > 0 ? RELANCES_PROGRAMMEES_AU_PLUS : 1;
  const jours: string[] = [];
  for (let k = 0; k < n; k += 1) {
    const j = horsDuDimanche(jourPlusR(debut, k * p));
    if (jourPlusR(debut, JOURS_AU_PLUS) < j) break;
    if (!jours.includes(j)) jours.push(j);
  }
  return jours;
}

/** Un plan bien formé, ou null : un objet lu en base ne se croit pas sur parole. */
export function planLu(brut: unknown): RelanceProgrammee | null {
  const r = (brut && typeof brut === 'object' ? brut : null) as Record<string, unknown> | null;
  if (!r || typeof r.plan !== 'string' || !r.plan.trim() || typeof r.le !== 'string') return null;
  const jourOk = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const jours = Array.isArray(r.jours) ? [...new Set(r.jours.filter(jourOk).map(horsDuDimanche))].sort().slice(0, RELANCES_PROGRAMMEES_AU_PLUS) : [];
  if (!jours.length) return null;
  return {
    plan: r.plan.trim().slice(0, 60), jours, le: r.le,
    ...(Array.isArray(r.sautes) ? { sautes: r.sautes.filter(jourOk) } : {}),
    ...(typeof r.par === 'string' ? { par: r.par } : {}),
    ...(typeof r.arreteLe === 'string' ? { arreteLe: r.arreteLe } : {}),
  };
}

/** Les jours qui partiront encore : après `aujourdhui` (ou aujourd'hui compris), ni sautés, plan vivant. */
export function joursAVenirDuPlan(p: RelanceProgrammee | null | undefined, aujourdhui: string, aujourdhuiCompris = false): string[] {
  if (!p || p.arreteLe) return [];
  const sautes = new Set(p.sautes ?? []);
  return p.jours.filter((j) => !sautes.has(j) && (aujourdhuiCompris ? j >= aujourdhui : j > aujourdhui));
}

/** LA RELANCE PROGRAMMÉE PART-ELLE AUJOURD'HUI ? Un jour du plan, pas sauté, plan vivant, jamais le dimanche. */
export const relanceProgrammeeDuJour = (p: RelanceProgrammee | null | undefined, aujourdhui: string): boolean =>
  !!p && !p.arreteLe && !estUnDimanche(aujourdhui) && p.jours.includes(aujourdhui) && !(p.sautes ?? []).includes(aujourdhui);

/** L'identifiant d'une relance programmée au journal : une par plan et par jour. */
export const idDeLaRelanceProgrammee = (plan: string, jour: string): string => `rl-pg-${plan}-${jour}-whatsapp`;
// ── FIN relances

// ── DEBUT point (copie de src/shared/point-du-compte-pur.ts, éprouvée par scripts/verifie-les-relances)
export type PieceDuPoint = { id: string; kind?: string; clientId?: string; forClientId?: string; branchId?: string; date: string; apptId?: string };
const MOIS_DU_POINT = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const jourEtMois = (iso: string): string => {
  const j = Number(iso.slice(8, 10));
  return `${j === 1 ? '1er' : j} ${MOIS_DU_POINT[Number(iso.slice(5, 7)) - 1] ?? ''}`;
};

/** L'ÉTENDUE DES JOURS, avec l'année (règle de la Maison sur toute date
    qu'une cliente lit) : « du 13 juin au 1er septembre 2026 », « du 20
    décembre 2025 au 5 janvier 2026 », « du 5 septembre 2026 ». */
export function etendueDite(jours: readonly string[]): string {
  const tries = [...jours].filter((j) => /^\d{4}-\d{2}-\d{2}/.test(j)).sort();
  if (tries.length === 0) return '';
  const a = tries[0]; const b = tries[tries.length - 1];
  if (a.slice(0, 10) === b.slice(0, 10)) return `du ${jourEtMois(a)} ${a.slice(0, 4)}`;
  /* Le même mois ne se dit qu'une fois : « du 18 au 20 octobre 2026 ». */
  if (a.slice(0, 7) === b.slice(0, 7)) return `du ${jourEtMois(a).split(' ')[0]} au ${jourEtMois(b)} ${b.slice(0, 4)}`;
  return a.slice(0, 4) === b.slice(0, 4)
    ? `du ${jourEtMois(a)} au ${jourEtMois(b)} ${b.slice(0, 4)}`
    : `du ${jourEtMois(a)} ${a.slice(0, 4)} au ${jourEtMois(b)} ${b.slice(0, 4)}`;
}

/** CE QUE LE POINT COUVRE, pour le {{3}} du modèle et le message : « 6
    rituels, du 13 juin au 1er septembre 2026 ». « Factures » quand l'une
    n'est pas un rituel (une vente de produits). */
export function phraseDuPoint(pieces: readonly PieceDuPoint[]): string {
  const n = pieces.length;
  const mot = pieces.every((p) => !!p.apptId) ? (n > 1 ? 'rituels' : 'rituel') : (n > 1 ? 'factures' : 'facture');
  return `${n} ${mot}, ${etendueDite(pieces.map((p) => p.date))}`;
}
// ── FIN point

// ── DEBUT resteDeLaFacture (copie de src/shared/finance.ts, éprouvée par scripts/verifie-les-relances)
type LigneLue = { qty: number; unitXof: number; discountPct: number; discountXof?: number };
type FactureLue = {
  id: string; kind?: string; status?: string; date: string; number?: string; branchId?: string;
  clientId: string; forClientId?: string; clientName?: string;
  lines: LigneLue[]; globalDiscountPct: number; globalDiscountXof?: number;
  payments?: { id: string; amountXof: number; date: string }[];
  relancesPause?: { le: string; par?: string };
  relancesDecalage?: DecalageDesRelances;
  /** Le plan des relances programmées (21 novembre 2026) : lu par `planLu`, jamais cru sur parole. */
  relanceProgrammee?: unknown;
  creeeLe?: string;
  apptId?: string;
  note?: string;
};
const ligneNetXof = (l: LigneLue): number =>
  Math.max(0, l.qty * l.unitXof * (1 - l.discountPct / 100) - (l.discountXof ?? 0));
const totalDeLaFacture = (inv: FactureLue): number => {
  const sub = (inv.lines ?? []).reduce((s, l) => s + ligneNetXof(l), 0);
  return Math.max(0, Math.round(sub * (1 - (inv.globalDiscountPct ?? 0) / 100)) - (inv.globalDiscountXof ?? 0));
};
const regleDeLaFacture = (inv: FactureLue): number => {
  if (inv.payments && inv.payments.length > 0) return inv.payments.reduce((s, p) => s + p.amountXof, 0);
  return inv.status === 'payée' ? totalDeLaFacture(inv) : 0;
};
const resteDeLaFacture = (inv: FactureLue): number => Math.max(0, totalDeLaFacture(inv) - regleDeLaFacture(inv));
// ── FIN resteDeLaFacture

// ── DEBUT fraisTapGo (même calcul que compteDeLaDemande, src/shared/mnd-pay-pur.ts)
type ReglagesTapGo = { actif?: boolean; tapgo?: { actif?: boolean; code?: string; tauxPct?: number } };
const TAUX_TAPGO_DEFAUT = 1.6;
const CODE_TAPGO_DEFAUT = '51166';
const fraisTapGo = (baseXof: number, r: ReglagesTapGo | undefined): number => {
  const base = Math.max(0, Math.round(Number.isFinite(baseXof) ? baseXof : 0));
  if (base <= 0) return 0;
  const t = Number(r?.tapgo?.tauxPct ?? TAUX_TAPGO_DEFAUT);
  const pct = Number.isFinite(t) && t >= 0 ? t : TAUX_TAPGO_DEFAUT;
  return pct > 0 ? Math.ceil((base * pct) / 100 - 1e-9) : 0;
};
const codeTapGo = (r: ReglagesTapGo | undefined): string => String(r?.tapgo?.code ?? '').replace(/\D/g, '') || CODE_TAPGO_DEFAUT;
// ── FIN fraisTapGo

// ── DEBUT echeances (copie bornée de src/shared/abonnee-pur.ts, avec etatDesEcheances de echeancier.ts et decaleLeJour de ia-faits-pur.ts : l'argent d'un contrat ; scripts/verifie-les-messages-de-l-abonnee la rejoue contre l'original)
type EcheanceEcrite = { numero: number; dueIso: string; amountXof: number };
type VersementEcrit = { id: string; date: string; amountXof: number; method?: string };
type ContratEcrit = {
  id: string; clientId?: string; branchId?: string; name?: string; planId?: string; reference?: string; status?: string;
  cycle?: string; nextIso?: string; sinceIso?: string; startIso?: string; expiresIso?: string | null;
  priceXof?: number; prixConvenuXof?: number; echeances?: EcheanceEcrite[]; payments?: VersementEcrit[]; invoiceId?: string;
  calibreVendu?: string; origine?: string; resilieeLe?: string; renonceeLe?: string;
  suspendue?: { du: string; au: string; motif?: string };
  inclusPropres?: { serviceId: string; qty: number | null }[];
  prixRevu?: { le: string; ancienXof: number; nouveauXof: number; calibre?: string };
};
type FormuleEcrite = {
  id: string; name?: string; mode?: string; priceXof?: number;
  included?: { serviceId: string; qty: number | null }[]; soinsDeLaLune?: string[];
};
type PieceEcrite = { id: string; payments?: VersementEcrit[] };

const estIso = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
function decaleLeJour(jour: string, n: number): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const joursEntre = (de: string, a: string): number =>
  Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
/** LE DIMANCHE PASSE AU LUNDI : la porte de la Maison est close le dimanche. */
const jourOuvre = (iso: string): string =>
  (estIso(iso) && new Date(`${iso}T12:00:00Z`).getUTCDay() === 0 ? decaleLeJour(iso, 1) : iso);
const estUnPaquet = (plan: FormuleEcrite | undefined): boolean => plan?.mode === 'pack';
const debutDuContratLu = (sub: ContratEcrit): string =>
  (estIso(sub.startIso) ? sub.startIso : sub.sinceIso) ?? '0000-01-01';
const finDuContratLu = (sub: ContratEcrit): string | null => (estIso(sub.expiresIso) ? sub.expiresIso : null);

/** LE VERSÉ D'UN CONTRAT : ses versements et ceux de sa pièce, réunis par identifiant. */
type VersementLu = { id: string; date: string; montantXof: number };
function versementsDuContrat(sub: ContratEcrit, invoices: readonly PieceEcrite[]): VersementLu[] {
  const parId = new Map<string, VersementLu>();
  for (const p of sub.payments ?? []) {
    if (!p?.id) continue;
    parId.set(p.id, { id: p.id, date: p.date, montantXof: p.amountXof });
  }
  const piece = sub.invoiceId ? invoices.find((i) => i.id === sub.invoiceId) : undefined;
  for (const p of piece?.payments ?? []) {
    if (!p?.id || parId.has(p.id)) continue;
    parId.set(p.id, { id: p.id, date: p.date, montantXof: p.amountXof });
  }
  return [...parId.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Les versements s'imputent dans l'ordre, la plus vieille échéance d'abord. */
type EcheanceImputee = EcheanceEcrite & { regleXof: number; resteXof: number; soldee: boolean };
function etatDesEcheances(echeances: readonly EcheanceEcrite[], verseXof: number): EcheanceImputee[] {
  let reserve = Math.max(0, verseXof);
  return [...echeances].sort((a, b) => a.numero - b.numero).map((e) => {
    const pris = Math.min(reserve, e.amountXof);
    reserve -= pris;
    const reste = e.amountXof - pris;
    return { ...e, regleXof: pris, resteXof: reste, soldee: reste === 0 };
  });
}

const prixParDefaut = (sub: ContratEcrit, plan: FormuleEcrite | undefined): number =>
  sub.prixConvenuXof ?? (estUnPaquet(plan) ? sub.priceXof : undefined) ?? plan?.priceXof ?? 0;
/** L'échéancier qui fait foi : celui du contrat, et lui seul. Un paquet sans
    échéancier n'a aucune date due : son reste est « à convenir avec la
    Maison », jamais en retard, jamais rappelé ni relancé. */
const echeancesDeBase = (sub: ContratEcrit): EcheanceEcrite[] =>
  (sub.echeances?.length ? [...sub.echeances].sort((a, b) => a.numero - b.numero).map((e) => ({ ...e })) : []);

/** L'ÉTAT QUI DÉCIDE DE L'ARGENT : le début de `etatDeLaFormule`, dans le même
    ordre (résiliée, effacée, retenue, terminée, en pause). Épuisée ne change
    rien à l'argent : elle se lit ici « en-cours », sauf le carnet que
    l'ancien ERP a dit épuisé (`exhausted`), épuisé pour de bon. */
function etatPourLArgent(
  sub: ContratEcrit, plan: FormuleEcrite | undefined, jour: string, regleXof: number, retenueJours = 7,
): { etat: string; retenueJusquau?: string } {
  if (sub.resilieeLe ? sub.resilieeLe <= jour : sub.status === 'churn') return { etat: 'resiliee' };
  if (sub.origine === 'couronne' && regleXof <= 0) {
    if (sub.renonceeLe && sub.renonceeLe <= jour) return { etat: 'effacee' };
    const jusquau = jourOuvre(decaleLeJour(debutDuContratLu(sub), retenueJours));
    if (jour > jusquau) return { etat: 'effacee', retenueJusquau: jusquau };
    return { etat: 'retenue', retenueJusquau: jusquau };
  }
  const fin = finDuContratLu(sub);
  if (fin && fin < jour) return { etat: 'terminee' };
  if (sub.suspendue && sub.suspendue.du <= jour && jour <= sub.suspendue.au) return { etat: 'en-pause' };
  if (!estUnPaquet(plan) && estIso(sub.nextIso) && jour >= jourOuvre(sub.nextIso)) return { etat: 'en-pause' };
  if (sub.status === 'exhausted') return { etat: 'epuisee' };
  return { etat: 'en-cours' };
}

type EcheanceJugee = {
  numero: number; amountXof: number; dueIso: string; dueEcriteIso: string; resteXof: number;
  statut: 'reglee' | 'a-regler-aujourdhui' | 'en-retard' | 'a-venir' | 'retenue' | 'annulee'; retardJours: number;
};
type ArgentLu = {
  regleXof: number; resteXof: number; aRegleAujourdhuiXof: number; enRetardXof: number; retardJours: number;
  aVenir: { dueIso: string; montantXof: number; numero?: number; genre: 'echeance' | 'lune' }[];
  echeances: EcheanceJugee[]; prochaine?: { dueIso: string; montantXof: number }; avoirXof: number;
  echeancierAPoser?: true; aConvenirXof?: number;
};
/** L'ARGENT D'UN CONTRAT : l'échu, le retard (le LENDEMAIN de l'échéance), l'à
    venir et l'avoir. Une lune n'est jamais une dette ; un paquet sans
    échéancier non plus (« à convenir avec la Maison »). La résiliation au
    prorata n'est pas recopiée ici : seul son reste se relance (bloc
    `resiliation` de relances-factures). */
function argentDuContrat(
  sub: ContratEcrit, plan: FormuleEcrite | undefined, invoices: readonly PieceEcrite[], jour: string,
  o: { prixXof?: number; etat?: string } = {},
): ArgentLu {
  const prix = o.prixXof ?? prixParDefaut(sub, plan);
  const regle = versementsDuContrat(sub, invoices).reduce((s, v) => s + v.montantXof, 0);
  const base = echeancesDeBase(sub);
  const etat = o.etat;
  const sansDette = etat === 'resiliee' || etat === 'effacee' || etat === 'retenue';
  const sansEcheancier = estUnPaquet(plan) && !base.length && prix > 0;
  const echeances: EcheanceJugee[] = etatDesEcheances(base, regle).map((e) => {
    const dueIso = jourOuvre(e.dueIso);
    let statut: EcheanceJugee['statut'];
    if (e.soldee) statut = 'reglee';
    else if (etat === 'retenue') statut = 'retenue';
    else if (sansDette) statut = 'annulee';
    else if (dueIso < jour) statut = 'en-retard';
    else if (dueIso === jour) statut = 'a-regler-aujourdhui';
    else statut = 'a-venir';
    return {
      numero: e.numero, amountXof: e.amountXof, dueIso, dueEcriteIso: e.dueIso, resteXof: e.resteXof, statut,
      retardJours: statut === 'en-retard' ? joursEntre(dueIso, jour) : 0,
    };
  });
  const ouvertes = echeances.filter((e) => e.statut === 'a-regler-aujourdhui' || e.statut === 'en-retard' || e.statut === 'a-venir');
  const aVenir: ArgentLu['aVenir'] = echeances
    .filter((e) => e.statut === 'a-venir').map((e) => ({ dueIso: e.dueIso, montantXof: e.resteXof, numero: e.numero, genre: 'echeance' as const }));
  const totalEcheancier = sansEcheancier ? prix : base.reduce((s, e) => s + e.amountXof, 0);
  const out: ArgentLu = {
    regleXof: regle,
    resteXof: ouvertes.reduce((s, e) => s + e.resteXof, 0),
    aRegleAujourdhuiXof: echeances.filter((e) => e.statut === 'a-regler-aujourdhui' || e.statut === 'en-retard').reduce((s, e) => s + e.resteXof, 0),
    enRetardXof: echeances.filter((e) => e.statut === 'en-retard').reduce((s, e) => s + e.resteXof, 0),
    retardJours: echeances.reduce((m, e) => Math.max(m, e.retardJours), 0),
    aVenir, echeances,
    avoirXof: (base.length || sansEcheancier) && etat !== 'effacee' ? Math.max(0, regle - totalEcheancier) : 0,
  };
  if (sansEcheancier && !sansDette) {
    out.echeancierAPoser = true;
    out.aConvenirXof = Math.max(0, prix - regle);
    out.resteXof = out.aConvenirXof;
  }
  if (!estUnPaquet(plan) && !sansDette && estIso(sub.nextIso) && !base.length && etat !== 'en-pause') {
    out.aVenir.push({ dueIso: jourOuvre(sub.nextIso), montantXof: prix, genre: 'lune' });
  }
  const prochaine = ouvertes[0];
  if (prochaine) out.prochaine = { dueIso: prochaine.dueIso, montantXof: prochaine.resteXof };
  else if (out.aVenir.length) out.prochaine = { dueIso: out.aVenir[0].dueIso, montantXof: out.aVenir[0].montantXof };
  return out;
}

const JOURS_DITS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « lundi 2 novembre 2026 », « dimanche 1er novembre 2026 » : l'année toujours. */
const jourDitAvecLAnnee = (iso: string): string => {
  if (!estIso(iso)) return iso;
  const [a, m, j] = iso.split('-').map(Number);
  return `${JOURS_DITS[new Date(`${iso}T12:00:00Z`).getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS_DITS[m - 1]} ${a}`;
};
/** « 70 000 F », espaces insécables. */
const francs = (n: number): string =>
  `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
// ── FIN echeances

// ── DEBUT resiliation (copie bornée de src/shared/abonnee-pur.ts : etatDeLaSeance, contratDeLaSeance, porteeParLeContrat et le prorata d'argentDuContrat ; scripts/verifie-les-messages-de-l-abonnee la rejoue contre l'original)
/* LA RÉSILIATION AU PRORATA (décision 9, tranché au sélecteur le 20 octobre
   2026) : ce qui a été CONSOMMÉ au-delà du réglé est dû le jour de la
   résiliation (le lundi si c'est un dimanche), et se relance comme une
   échéance. C'est la seule chose d'un contrat résilié qui se relance. */
type SeanceEcrite = {
  id: string; clientId: string; date: string; time: string; status?: string; serviceIds?: string[];
  coveredBySub?: boolean; coverKind?: string; subId?: string;
  annuleeLe?: string; annuleePar?: string; absente?: { le: string }; rendue?: { le: string };
  proposeeLe?: string; confirmeeParLaClienteLe?: string;
};
/** L'état d'une séance, lu sur les faits. UNE SÉANCE MANQUÉE NE SE PERD PAS
    (6 novembre 2026, Yéman : « On ne perd pas les séances qu'on a manquées,
    donc je préfère ne même pas comptabiliser ») : absente ou annulée, par qui
    que ce soit et à n'importe quelle heure, elle revient à la formule. */
function etatDeLaSeance(a: SeanceEcrite, jour: string): string {
  if (a.status === 'honoré') return 'faite';
  if (a.absente || a.status === 'annulé') return 'annulee';
  if (a.date < jour) return 'a-cloturer';
  if (a.proposeeLe && a.status === 'en attente' && !a.confirmeeParLaClienteLe) return 'proposee';
  return a.status === 'en attente' ? 'a-confirmer' : 'confirmee';
}
const dansLaVie = (sub: ContratEcrit, dateIso: string): boolean => {
  if (dateIso < debutDuContratLu(sub)) return false;
  const fin = finDuContratLu(sub);
  return !fin || dateIso <= fin;
};
function soinDeLaLune(plan: FormuleEcrite, depuisIso: string | undefined, dateIso: string): string | undefined {
  const soins = plan.soinsDeLaLune ?? [];
  if (soins.length === 0) return undefined;
  if (!depuisIso || dateIso < depuisIso) return soins[0];
  const jours = Math.floor((Date.parse(`${dateIso}T12:00:00Z`) - Date.parse(`${depuisIso}T12:00:00Z`)) / 86_400_000);
  return soins[Math.floor(jours / 30) % soins.length];
}
const inclusALaDate = (sub: ContratEcrit, plan: FormuleEcrite | undefined, dateIso: string): { serviceId: string; qty: number | null }[] => {
  const base = sub.inclusPropres ?? plan?.included ?? [];
  const soin = plan ? soinDeLaLune(plan, sub.sinceIso ?? sub.startIso ?? undefined, dateIso) : undefined;
  return soin && !base.some((i) => i.serviceId === soin) ? [...base, { serviceId: soin, qty: 1 }] : base;
};
const seancesVendues = (inclus: readonly { qty: number | null }[]): number | null => {
  const bornees = inclus.filter((i) => i.qty !== null).map((i) => i.qty as number);
  return bornees.length ? Math.max(...bornees) : null;
};
/** À quel contrat appartient cette séance : celui que nomme `subId`, sinon le
    plus récent en vie ce jour-là qui porte l'une de ses prestations. */
function contratDeLaSeance(a: SeanceEcrite, subsDeLaTete: readonly ContratEcrit[], plans: readonly FormuleEcrite[]): ContratEcrit | undefined {
  if (a.subId) return subsDeLaTete.find((s) => s.id === a.subId);
  const vivants = subsDeLaTete
    .filter((s) => s.clientId === a.clientId && dansLaVie(s, a.date))
    .sort((x, y) => (debutDuContratLu(x) < debutDuContratLu(y) ? 1 : -1));
  const porte = (s: ContratEcrit) => inclusALaDate(s, plans.find((p) => p.id === s.planId), a.date)
    .some((i) => (a.serviceIds ?? []).includes(i.serviceId));
  return vivants.find(porte) ?? vivants[0];
}
function porteeParLeContrat(a: SeanceEcrite, sub: ContratEcrit, subsDeLaTete: readonly ContratEcrit[], plans: readonly FormuleEcrite[]): boolean {
  if (!a.coveredBySub || a.coverKind === 'forfait' || !dansLaVie(sub, a.date)) return false;
  return contratDeLaSeance(a, subsDeLaTete, plans)?.id === sub.id;
}
/** LE PRORATA D'UN PAQUET RÉSILIÉ : les séances comptées au jour de la
    résiliation (les faites), le consommé au franc, l'avoir et le reste dû. */
function prorataDeLaResiliation(
  sub: ContratEcrit, plan: FormuleEcrite | undefined, invoices: readonly PieceEcrite[],
  subsDeLaTete: readonly ContratEcrit[], plans: readonly FormuleEcrite[], seances: readonly SeanceEcrite[], jour: string,
): { seances: number; comptees: number; consommeXof: number; avoirXof: number; resteXof: number; dueIso: string } | null {
  if (!estUnPaquet(plan) || !estIso(sub.resilieeLe) || sub.resilieeLe > jour) return null;
  const le = sub.resilieeLe;
  const vendues = seancesVendues(inclusALaDate(sub, plan, le)) ?? 0;
  if (!(vendues > 0)) return null;
  const comptees = seances.filter((a) => {
    if (a.clientId !== sub.clientId || a.date > le || !porteeParLeContrat(a, sub, subsDeLaTete, plans)) return false;
    return etatDeLaSeance(a, jour) === 'faite';
  }).length;
  const prix = prixParDefaut(sub, plan);
  const regle = versementsDuContrat(sub, invoices).reduce((s, v) => s + v.montantXof, 0);
  const consommeXof = Math.round((prix * Math.min(comptees, vendues)) / vendues);
  return {
    seances: vendues, comptees, consommeXof,
    avoirXof: Math.max(0, regle - consommeXof), resteXof: Math.max(0, consommeXof - regle), dueIso: jourOuvre(le),
  };
}
/** CE QUE LA RELANCE D'UNE RÉSILIATION RÉCLAME AUJOURD'HUI : le consommé
    au-delà du réglé, à partir du lendemain du jour dû ; rien d'autre. */
function resteDeResiliationARelancer(
  c: ContratEcrit, plan: FormuleEcrite | undefined, piece: PieceEcrite, subsDeLaTete: readonly ContratEcrit[],
  plans: readonly FormuleEcrite[], seances: readonly SeanceEcrite[], aujourdhui: string, plancher: string,
): { depart: string; resteXof: number } | null {
  const p = prorataDeLaResiliation(c, plan, [piece], subsDeLaTete, plans, seances, aujourdhui);
  if (!p || p.resteXof <= 0 || p.dueIso >= aujourdhui || p.dueIso < plancher) return null;
  return { depart: p.dueIso, resteXof: p.resteXof };
}
// ── FIN resiliation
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
  clientId?: unknown; teteId?: unknown; subId?: unknown; campagneId?: unknown; dateRdv?: unknown; heure?: unknown; anniversaire?: unknown;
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
  /* DÉPLACÉ, UN AUTRE MESSAGE (18 décembre 2026, après l'essai réel du
     15 décembre). Un rendez-vous déplacé (par l'équipe, Opale au Trône ou
     elle-même) reçoit sa confirmation sous une ligne neuve qui porte sa
     place : `conf-<rdv>-AAAAMMJJHHMM-<canal>` (cleDeLaConfirmation,
     confirmation-rdv). Sa clé la porte aussi : « Ne pas envoyer » posé sur
     la confirmation de 9 h ne tait plus celle de 11 h, et l'arrêt d'une
     confirmation déplacée ne vaut que pour sa place. Une confirmation jamais
     déplacée garde sa clé d'avant. La place dite par la ligne (`dateRdv`,
     `heure`) l'emporte sur celle de son identifiant : le facteur recolle à
     la nouvelle heure une ligne qui attend encore (deux déplacements en
     dix minutes), et la clé suit ce que le message dira. */
  if (type === 'confirmation' && rdv) {
    const prefixe = `conf-${rdv}-`;
    const place = id.startsWith(prefixe) ? /^(\d{12})-[a-z]+$/.exec(id.slice(prefixe.length))?.[1] : undefined;
    if (!place) return `confirmation:${rdv}`;
    const jour = motDAvance(l?.dateRdv);
    const heure = motDAvance(l?.heure);
    const dite = /^\d{4}-\d{2}-\d{2}$/.test(jour) && /^\d{2}:\d{2}$/.test(heure) ? `${jour.replace(/-/g, '')}${heure.replace(':', '')}` : place;
    return `confirmation:${rdv}:${dite}`;
  }
  if ((type === 'rappel-j1' || type === 'reprise-j3') && rdv) return `${type}:${rdv}`;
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


/** L'identifiant d'une relance d'ÉCHÉANCE : une suite par échéance du contrat. */
const idDeLaRelanceDEcheance = (factureId: string, numero: number, n: number): string => `rl-${factureId}-e${numero}-${n}-whatsapp`;
/** L'identifiant d'une relance du RESTE D'UNE RÉSILIATION : sa propre suite. */
const idDeLaRelanceDeResiliation = (factureId: string, n: number): string => `rl-${factureId}-r-${n}-whatsapp`;

/** LA PIÈCE D'UNE FORMULE : un contrat la nomme, ou sa note le dit. */
const estUnePieceDeFormule = (f: { id: string; note?: string }, piecesDesContrats: ReadonlySet<string>): boolean =>
  piecesDesContrats.has(f.id) || /^Abonnement\b/.test(f.note ?? '');

/** CE QUE LA RELANCE D'UNE FORMULE RÉCLAME AUJOURD'HUI : la plus vieille
    échéance en retard et tout l'échu en retard, ou null. Jamais une lune,
    jamais une formule retenue, effacée ou résiliée, jamais avant le lendemain
    du jour dû. `plancher` : rien de plus vieux que la marge du cron. */
function echeanceARelancer(
  c: ContratEcrit, plan: FormuleEcrite | undefined, piece: PieceEcrite, aujourdhui: string, plancher: string,
): { numero: number; depart: string; resteXof: number } | null {
  if (!estUnPaquet(plan)) return null;
  const regle = versementsDuContrat(c, [piece]).reduce((s, v) => s + v.montantXof, 0);
  const { etat } = etatPourLArgent(c, plan, aujourdhui, regle);
  if (etat === 'resiliee' || etat === 'effacee' || etat === 'retenue') return null;
  const argent = argentDuContrat(c, plan, [piece], aujourdhui, { etat });
  const premiere = argent.echeances.find((e) => e.statut === 'en-retard');
  if (!premiere || premiere.dueIso < plancher) return null;
  return { numero: premiere.numero, depart: premiere.dueIso, resteXof: argent.enRetardXof };
}

type FicheLue = { id: string; name?: string; phone?: string; civilite?: string; auMasculin?: boolean; archived?: boolean; familyId?: string };

/** Les verdicts du journal qui ne comptent pas comme une relance partie. */
const SE_RETENTE = new Set(['échec', 'périmé']);
const BORNE_DES_RELANCES = 40;
/** Une attente plus vieille ne survivrait pas aux quarante-cinq jours : on la refait. */
const ATTENTE_RAFRAICHIE_MS = 30 * 86_400_000;

/* LE NAVIGATEUR (21 novembre 2026) : « Vérifier » dans Paramètres › Relances et la page « Le point » lisent
   le contrôle de santé (GET) depuis le Trône. Sans ces en-têtes, ni réponse à la pré-requête OPTIONS, le
   navigateur bloquait la lecture : le réglage du modèle du point n'avait jamais pu se poser. */
const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'content-type': 'application/json' } });

/** Le jour LOCAL d'un instant ISO. */
const jourDuSalon = (iso: string): string => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });

/** LA TOURNÉE : lit, juge, pose les attentes, dépose. `sb` est le client
    service ; le banc lui passe une base simulée, et un faux `envoie`. */
// deno-lint-ignore no-explicit-any
async function tournee(sb: any, o: {
  maintenantMs: number; MODELE: string; MODELE_POINT?: string; WA_TOKEN: string; WA_PHONE_ID: string; envoie?: typeof fetch;
  /** LE LIEN « RÉGLER » (17 décembre 2026, vague E) : le modèle approuvé qui le porte (`WA_TEMPLATE_RELANCE_REGLER`), et
      la demande du lien d'une pièce (terminer-et-regler, action `lien`). Sans l'un ou l'autre, l'ancien bouton Tap & Go. */
  MODELE_REGLER?: string;
  demandeLeLien?: (pieceId: string, tapgo: { resteXof: number; parametre: string; totalXof: number } | null) => Promise<{ jeton: string } | null>;
}): Promise<Record<string, unknown>> {
  const { maintenantMs, MODELE, WA_TOKEN, WA_PHONE_ID } = o;
  const MODELE_REGLER = (o.MODELE_REGLER ?? '').trim();
  const reglerPossible = !!MODELE_REGLER && typeof o.demandeLeLien === 'function';
  /* Le modèle du rappel du point (28 octobre 2026) : sans lui, rien ne se regroupe. */
  const MODELE_POINT = (o.MODELE_POINT ?? '').trim();
  const envoie = o.envoie ?? fetch;
  const aujourdhui = new Date(maintenantMs).toLocaleDateString('en-CA', { timeZone: TZ });
  /* JAMAIS LE DIMANCHE (29 octobre 2026, Yéman) : la tournée du dimanche ne
     lit rien, ne pose rien, ne dépose rien ; celle du lundi reprend tout. */
  if (estUnDimanche(aujourdhui)) return { version: VERSION, relances: 'dimanche', jour: aujourdhui };

  const { data: docs } = await sb.from('documents').select('key, data')
    .in('key', ['mnd_settings', 'mnd_auto_config', 'mnd_facteur']);
  const reglages = (docs?.find((d) => d.key === 'mnd_settings')?.data ?? {}) as { relances?: ReglagesRelances; mndPay?: ReglagesTapGo };
  const r = reglages.relances;
  /* LA SUITE AUTOMATIQUE (Paramètres › Relances) : allumée, et son lancement dit. Éteinte, rien ne part seul. */
  const automatique = !!r?.actives && !!r.depuis;

  /* ①bis LES RELANCES PROGRAMMÉES — 21 novembre 2026, « Le point » : la
     direction a choisi les jours d'une facture, ou de plusieurs ensemble (le
     même `relanceProgrammee` sur chacune). Elles partent MÊME LA SUITE
     AUTOMATIQUE ÉTEINTE ; le dimanche, Tap & Go et le facteur gardent leurs
     portes. Toutes les factures qui portent un plan, quelle que soit leur
     date, par pages. */
  const programmees: FactureLue[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from('invoices').select('id, data')
      .eq('data->>kind', 'facture').gte('data->relanceProgrammee->>le', '0').range(de, de + 999);
    if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
    programmees.push(...(data ?? []).map((l) => ({ ...(l.data as FactureLue), id: l.id as string })));
    if ((data ?? []).length < 1000) break;
  }
  /* Les factures d'un plan portent le même objet ; un geste resté sur l'une
     seule (arrêter, sauter aujourd'hui) vaut pour tout le plan, comme au Trône. */
  const planDe = (f: FactureLue): RelanceProgrammee | null => planLu(f.relanceProgrammee);
  const lesPlans = programmees.map(planDe).filter((p): p is RelanceProgrammee => !!p);
  const plansArretes = new Set(lesPlans.filter((p) => !!p.arreteLe).map((p) => p.plan));
  const plansSautesAujourdhui = new Set(lesPlans.filter((p) => (p.sautes ?? []).includes(aujourdhui)).map((p) => p.plan));
  /* Un plan vivant sort sa facture de la suite automatique : la direction a choisi ses jours. */
  const planVivant = (f: FactureLue): boolean => { const p = planDe(f); return !!p && !p.arreteLe && !plansArretes.has(p.plan); };
  const programmeesDuJour = programmees.filter((f) => {
    const p = planDe(f);
    return !!p && !plansArretes.has(p.plan) && !plansSautesAujourdhui.has(p.plan) && relanceProgrammeeDuJour(p, aujourdhui);
  });
  if (!automatique && programmeesDuJour.length === 0) return { version: VERSION, relances: 'eteintes', programmees: 0 };
  /* Le bouton « Régler » composait Tap & Go : sans lui, une relance ne faisait pas payer. Depuis le
     17 décembre 2026 (vague E), le lien de SA page suffit à une facture seule : Tap & Go éteint ne
     retient plus la tournée quand le modèle du lien est là (une relance qui ne peut pas le porter se saute). */
  const tapgoOuvert = reglages.mndPay?.actif === true && reglages.mndPay?.tapgo?.actif !== false;
  if (!tapgoOuvert && !reglerPossible) return { version: VERSION, relances: 'tapgo-eteint' };
  const regles = reglesDepuis(docs?.find((d) => d.key === 'mnd_auto_config')?.data as Record<string, unknown> | undefined);
  const salleOuverte = facteurVivant((docs?.find((d) => d.key === 'mnd_facteur')?.data as { vuLe?: string } | undefined)?.vuLe, maintenantMs);
  if (!salleOuverte && (!WA_TOKEN || !WA_PHONE_ID)) return { version: VERSION, relances: 'sans-facteur' };
  /* Ce qui va partir (5 novembre 2026) : les relances arrêtées d'avance et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);

  /* LES DOSSIERS DU JOUR : une facture ordinaire, sa suite à elle ; une
     échéance de formule en retard, la sienne. */
  type Dossier = { f: FactureLue; depart: string | null; resteXof: number; idDe: (n: number) => string; subId?: string; echeance?: number; resiliation?: true; tete?: string;
    /* Le rappel groupé : ses factures, sa fiche, son numéro, sa forme (`formeDuRappel`) et son rythme, déjà choisis. */
    membres?: Dossier[]; fiche?: FicheLue; tel?: string; forme?: 'point' | 'jour'; famille?: boolean };
  const factures: FactureLue[] = [];
  const dossiers: Dossier[] = [];
  /* LA SUITE AUTOMATIQUE, allumée seulement : éteinte, elle ne lit rien, et
     rien ne part seul (ni une facture, ni une échéance de formule). */
  if (automatique) {
    /* ② LES FACTURES. Une relance part au plus tard à J+14 : on lit les vingt
       derniers jours (la marge d'un cron qui aurait manqué un matin), jamais
       avant le lancement ; et, tant qu'il court, le rattrapage validé. */
    const depuis = r?.depuis ?? '';
    const plancher = (() => { const p = jourPlusR(aujourdhui, -20); return p > depuis ? p : depuis; })();
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('invoices').select('id, data')
        .eq('data->>kind', 'facture').gte('data->>date', plancher).range(de, de + 999);
      if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
      factures.push(...(data ?? []).map((l) => ({ ...(l.data as FactureLue), id: l.id as string })));
      if ((data ?? []).length < 1000) break;
    }
    const rt = r?.rattrapage;
    if (rt?.ids?.length && /^\d{4}-\d{2}-\d{2}$/.test(rt.valideLe) && jourPlusR(rt.valideLe, 20) >= aujourdhui) {
      const connues = new Set(factures.map((f) => f.id));
      const manquent = rt.ids.filter((id) => !connues.has(id));
      for (let i = 0; i < manquent.length; i += 200) {
        const { data } = await sb.from('invoices').select('id, data').in('id', manquent.slice(i, i + 200));
        factures.push(...(data ?? []).map((l) => ({ ...(l.data as FactureLue), id: l.id as string })));
      }
    }
    /* ③bis LES FORMULES. Leur pièce porte le prix entier dès le premier
       versement : elle ne se relance pas sur son reste, mais sur l'échéancier
       de son contrat (le contrat fait foi, la pièce suit). */
    const contrats: ContratEcrit[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('subscribers').select('id, data').range(de, de + 999);
      if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
      contrats.push(...(data ?? []).map((l) => ({ ...(l.data as ContratEcrit), id: l.id as string })));
      if ((data ?? []).length < 1000) break;
    }
    const { data: lignesDesFormules } = await sb.from('plans').select('id, data');
    const formules = ((lignesDesFormules ?? []) as { id: string; data: FormuleEcrite }[]).map((l) => ({ ...l.data, id: l.id }));
    const piecesDesContrats = new Set(contrats.map((c) => c.invoiceId).filter((x): x is string => !!x));
    const pieces = new Map(factures.map((f) => [f.id, f]));
    const manquantes = [...piecesDesContrats].filter((id) => !pieces.has(id));
    for (let i = 0; i < manquantes.length; i += 200) {
      const { data } = await sb.from('invoices').select('id, data').in('id', manquantes.slice(i, i + 200));
      for (const l of data ?? []) pieces.set(l.id as string, { ...(l.data as FactureLue), id: l.id as string });
    }

    for (const f of factures) {
      if (estUnePieceDeFormule(f, piecesDesContrats)) continue;
      /* Elle porte un plan vivant : ses relances sont celles que la direction a programmées. */
      if (planVivant(f)) continue;
      /* En pause, elle reste lue (28 octobre 2026) : le rappel groupé qui la porterait se tait avec elle. */
      if (!seRelance(f) || departDesRelances(f, r, jourDuSalon) === null || !(resteDeLaFacture(f) > 0)) continue;
      dossiers.push({ f, depart: departDesRelances(f, r, jourDuSalon), resteXof: resteDeLaFacture(f), idDe: (n) => idDeLaRelance(f.id, n) });
    }
    for (const c of contrats) {
      const f = c.invoiceId ? pieces.get(c.invoiceId) : undefined;
      if (!f || !seRelance(f) || f.relancesPause) continue;
      const e = echeanceARelancer(c, formules.find((p) => p.id === c.planId), f, aujourdhui, plancher);
      if (!e) continue;
      dossiers.push({ f, depart: e.depart, resteXof: e.resteXof, idDe: (n) => idDeLaRelanceDEcheance(f.id, e.numero, n), subId: c.id, echeance: e.numero, tete: c.clientId });
    }
    /* LE RESTE D'UNE RÉSILIATION : un paquet résilié dont le consommé dépasse
       le réglé. Ses séances se lisent par pages, pour ses seules clientes. */
    const resilies = contrats.filter((c) => estIso(c.resilieeLe) && c.resilieeLe <= aujourdhui && jourOuvre(c.resilieeLe) >= plancher
      && estUnPaquet(formules.find((p) => p.id === c.planId)) && !!c.invoiceId && !!c.clientId);
    if (resilies.length) {
      const clientes = [...new Set(resilies.map((c) => c.clientId as string))];
      const seances: SeanceEcrite[] = [];
      for (let i = 0; i < clientes.length; i += 200) {
        for (let de = 0; ; de += 1000) {
          const { data, error } = await sb.from('appointments').select('id, data').in('data->>clientId', clientes.slice(i, i + 200)).range(de, de + 999);
          if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
          seances.push(...(data ?? []).map((l) => ({ ...(l.data as SeanceEcrite), id: l.id as string })));
          if ((data ?? []).length < 1000) break;
        }
      }
      for (const c of resilies) {
        const f = pieces.get(c.invoiceId as string);
        if (!f || !seRelance(f) || f.relancesPause) continue;
        const r = resteDeResiliationARelancer(c, formules.find((p) => p.id === c.planId), f,
          contrats.filter((s) => s.clientId === c.clientId), formules, seances, aujourdhui, plancher);
        if (!r) continue;
        dossiers.push({ f, depart: r.depart, resteXof: r.resteXof, idDe: (n) => idDeLaRelanceDeResiliation(f.id, n), subId: c.id, resiliation: true, tete: c.clientId });
      }
    }
  }
  if (dossiers.length === 0 && programmeesDuJour.length === 0) return { version: VERSION, relances: 0, programmees: 0, jour: aujourdhui, lues: factures.length };

  /* ④ LES LIENS DÉJÀ PAYÉS que personne n'a encore inscrits (aucun Trône
     ouvert) : ils comptent. Une cliente qui vient de payer n'est pas relancée. */
  const lesPieces = new Map<string, FactureLue>([...dossiers.map((d) => [d.f.id, d.f] as const), ...programmeesDuJour.map((f) => [f.id, f] as const)]);
  const { data: payees } = await sb.from('mnd_pay').select('id, data')
    .in('data->>pieceId', [...lesPieces.keys()]).eq('data->>statut', 'payee');
  const payeParPiece = new Map<string, number>();
  for (const l of (payees ?? []) as { id: string; data: { pieceId?: string; genre?: string; montantXof?: number } }[]) {
    const f = lesPieces.get(l.data?.pieceId ?? '');
    if (!f || l.data?.genre !== 'lien' || (f.payments ?? []).some((p) => p.id === l.id)) continue;
    payeParPiece.set(f.id, (payeParPiece.get(f.id) ?? 0) + Math.round(Number(l.data?.montantXof) || 0));
  }
  /* ④bis LE REGISTRE DES PAGES « RÉGLER » (17 décembre 2026, vague E) : un paiement KkiaPay reçu par le
     lien d'une pièce (`reg-lien-<jeton>`), ou par le lien du rendez-vous dont elle est la seule pièce en lice
     (`reg-<rdv>`), depuis quatorze jours, que la pièce ne porte pas encore (la relève le posera) : il compte,
     moins ce que la porte a rangé « à rapprocher ». La table des liens absente (avant 0301) : seul le
     rendez-vous se lit.
     LA CONTRE-RELECTURE DU 18 DÉCEMBRE (M2) : le lien du rendez-vous règle SA pièce (la première qui doit),
     pas forcément celle qu'on relance. `reg-<rdv>` ne compte donc pour une pièce que si le rendez-vous n'a
     qu'UNE facture vivante en base (toutes relues, pas seulement celles en lice) ; une ligne déjà posée
     (`kkia-<T>`) sur une autre facture du rendez-vous ne compte pas ; la pièce que la ligne nomme
     (`pieceId`, écrit par la porte du lien d'une pièce) fait foi. Les factures des rendez-vous illisibles :
     `reg-<rdv>` ne compte pas (la relance part avec le reste de la pièce, comme avant la vague E). */
  type FactureDuRdv = { id: string; kind?: string; status?: string; apptId?: string; payments?: { id: string }[] };
  const pieceDeLaReference = new Map<string, string>();
  const facturesDuRdv = new Map<string, FactureDuRdv[]>();
  const rdvsEnLice = [...new Set([...lesPieces.values()].map((f) => String(f.apptId ?? '')).filter((x) => x !== ''))];
  let rdvsLus = true;
  for (let i = 0; i < rdvsEnLice.length && rdvsLus; i += 200) {
    const { data, error } = await sb.from('invoices').select('id, data').in('data->>apptId', rdvsEnLice.slice(i, i + 200));
    if (error) { rdvsLus = false; break; }
    for (const l of (data ?? []) as { id: string; data: FactureDuRdv }[]) {
      const f: FactureDuRdv = { ...(l.data ?? {}), id: l.id };
      if (f.apptId) facturesDuRdv.set(f.apptId, [...(facturesDuRdv.get(f.apptId) ?? []), f]);
    }
  }
  const vivante = (f: FactureDuRdv) => (f.kind ?? 'facture') === 'facture' && f.status !== 'annulée';
  if (rdvsLus) {
    for (const rdvId of rdvsEnLice) {
      const vivantes = (facturesDuRdv.get(rdvId) ?? []).filter(vivante);
      if (vivantes.length === 1 && lesPieces.has(vivantes[0].id)) pieceDeLaReference.set(`reg-${rdvId}`, vivantes[0].id);
    }
  }
  const idsEnLice = [...lesPieces.keys()];
  for (let i = 0; i < idsEnLice.length; i += 200) {
    const { data: liens, error } = await sb.from('liens_de_reglement').select('jeton, cible, anciens').eq('porte', 'piece').in('cible', idsEnLice.slice(i, i + 200));
    if (error) break;
    for (const l of (liens ?? []) as { jeton: string; cible: string; anciens?: string[] | null }[]) {
      for (const j of [l.jeton, ...(Array.isArray(l.anciens) ? l.anciens : [])]) pieceDeLaReference.set(`reg-lien-${j}`, l.cible);
    }
  }
  const references = [...pieceDeLaReference.keys()];
  const depuisQuatorzeJours = new Date(maintenantMs - 14 * 86_400_000).toISOString();
  for (let i = 0; i < references.length; i += 200) {
    const { data: recus, error } = await sb.from('payments').select('id, data').in('data->>partnerId', references.slice(i, i + 200)).gte('updated_at', depuisQuatorzeJours);
    if (error) break;
    for (const l of (recus ?? []) as { id: string; data: { partnerId?: string; pieceId?: string; status?: string; amountXof?: number; aRapprocherXof?: number } }[]) {
      if (String(l.data?.status ?? '') !== 'success') continue;
      const nommee = String(l.data?.pieceId ?? '').trim();
      const f = lesPieces.get(nommee || (pieceDeLaReference.get(String(l.data?.partnerId ?? '')) ?? ''));
      const posee = (p: { id?: string }) => p.id === `kkia-${l.id}` || String(p.id ?? '').startsWith(`kkia-${l.id}-`);
      if (!f || (f.payments ?? []).some(posee)) continue;
      if ((facturesDuRdv.get(String(f.apptId ?? '')) ?? []).some((s) => s.id !== f.id && (s.payments ?? []).some(posee))) continue;
      const montant = Math.max(0, Math.round(Number(l.data?.amountXof) || 0) - Math.round(Number(l.data?.aRapprocherXof) || 0));
      if (montant > 0) payeParPiece.set(f.id, (payeParPiece.get(f.id) ?? 0) + montant);
    }
  }

  /* LES FICHES, ET LES COMPTES FAMILLE TOUJOURS LUS — 28 octobre 2026, « les
     messages de relance doivent partir au parent » (Yéman, après un rappel
     parti à l'enfant d'un compte famille). Une facture va au payeur du compte
     famille de l'une de ses fiches s'il a un numéro, sinon où elle allait :
     la payeuse si elle a un numéro, sinon la cliente soignée ; une échéance
     de formule, sa tête portée (`destinataireDeLaRelance`). */
  const idsFiches = [...new Set([...dossiers.flatMap((d) => [d.f.clientId, d.f.forClientId, d.tete]), ...programmeesDuJour.flatMap((f) => [f.clientId, f.forClientId])]
    .filter((x): x is string => !!x))];
  const fiches = new Map<string, FicheLue>();
  const litLesFiches = async (ids: string[]) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await sb.from('clients').select('id, data').in('id', ids.slice(i, i + 200));
      for (const l of data ?? []) fiches.set(l.id as string, { id: l.id as string, ...(l.data as object) });
    }
  };
  await litLesFiches(idsFiches);
  const parNumero = foyersParNumero(fiches.values());
  const foyers = [...new Set([...fiches.values()].map((x) => foyerDeLaFiche(x, parNumero)).filter((x): x is string => !!x))];
  const payeurDuFoyer = new Map<string, string>();
  for (let i = 0; i < foyers.length; i += 200) {
    const { data: lignesDesFoyers } = await sb.from('families').select('id, data').in('id', foyers.slice(i, i + 200));
    for (const l of (lignesDesFoyers ?? []) as { id: string; data: { payerClientId?: string } }[]) {
      if (l.data?.payerClientId) payeurDuFoyer.set(l.id, l.data.payerClientId);
    }
  }
  await litLesFiches([...payeurDuFoyer.values()].filter((id) => !fiches.has(id)));
  const destinationDe = (d: Dossier): { fiche?: FicheLue; famille: boolean } => destinataireDeLaRelance(
    d.subId ? [d.f.clientId, d.f.forClientId ?? d.tete ?? d.f.clientId] : [d.f.clientId, d.f.forClientId ?? d.f.clientId],
    fiches, payeurDuFoyer, parNumero,
  ) as { fiche?: FicheLue; famille: boolean };

  let parties = 0;
  let bornee = false;
  const sautes: Record<string, number> = {};
  const saute = (pourquoi: string) => { sautes[pourquoi] = (sautes[pourquoi] ?? 0) + 1; };

  /* ⑤bis UN SEUL RAPPEL PAR PAYEUR — 28 octobre 2026 (maquette du point du
     compte, et ses choix au sélecteur le même jour) : les factures ordinaires
     d'un même numéro, dès deux, ne font qu'un rappel, au total de leurs restes.
     Avec le modèle du point, toujours ; sans lui, seulement quand toutes sont
     du même jour, avec le modèle déjà approuvé ; des jours différents
     attendent le modèle du point (`formeDuRappel`). Une seule en pause, et le
     rappel se tait. */
  const points: Dossier[] = [];
  const attendLeModele = new Set<string>();
  const parNumeroDuPayeur = new Map<string, Dossier[]>();
  for (const d of dossiers) {
    if (d.subId) continue;
    const { fiche, famille } = destinationDe(d);
    const tel = numeroIntl(fiche?.phone);
    if (!fiche || !tel || fiche.archived) continue;
    if (!(Math.max(0, d.resteXof - (payeParPiece.get(d.f.id) ?? 0)) > 0)) continue;
    parNumeroDuPayeur.set(tel, [...(parNumeroDuPayeur.get(tel) ?? []), { ...d, fiche, tel, famille }]);
  }
  for (const [tel, membres] of parNumeroDuPayeur) {
    if (membres.length < 2) continue;
    const depart = departDuPoint(membres.map((m) => m.depart));
    if (!depart) continue;
    const forme = formeDuRappel(membres.map((m) => m.f.date), !!MODELE_POINT);
    if (forme === 'attend') { for (const m of membres) attendLeModele.add(m.f.id); saute('attend-le-modele-du-point'); continue; }
    /* La fiche du rappel : la même d'un passage à l'autre, pour que son identifiant ne change pas. */
    const fiche = membres.map((m) => m.fiche as FicheLue).sort((a, b) => a.id.localeCompare(b.id))[0];
    points.push({
      f: membres[0].f, depart, membres, fiche, tel, forme, famille: membres.some((m) => !!m.famille),
      resteXof: membres.reduce((s, m) => s + Math.max(0, m.resteXof - (payeParPiece.get(m.f.id) ?? 0)), 0),
      idDe: (n) => idDuRappelDuPoint(fiche.id, depart, n),
    });
  }
  const dansUnPoint = new Set(points.flatMap((p) => (p.membres ?? []).map((m) => m.f.id)));
  const aTraiter: Dossier[] = [...points, ...dossiers.filter((d) => !!d.subId || (!dansUnPoint.has(d.f.id) && !attendLeModele.has(d.f.id)))];

  /* Le journal : toutes les relances posées depuis le plus ancien départ (une
     suite se compte sur toutes ses factures, `partiesDuCycle`), par pages ; et
     celles d'aujourd'hui (une cliente, une relance par jour). */
  const lesDeparts = aTraiter.map((d) => d.depart).filter((x): x is string => !!x).sort();
  const lignesDuJournal: LigneDeRelance[] = [];
  if (lesDeparts.length) {
    const depuisLe = new Date(Date.parse(`${lesDeparts[0]}T00:00:00Z`) - DECALAGE_DU_SALON_H * 3_600_000).toISOString();
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('envois').select('id, data').eq('data->>type', 'relance-facture').gte('data->>quand', depuisLe).range(de, de + 999);
      if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
      lignesDuJournal.push(...((data ?? []) as { id: string; data: Omit<LigneDeRelance, 'id'> }[]).map((l) => ({ ...l.data, id: l.id })));
      if ((data ?? []).length < 1000) break;
    }
  }
  const journal = new Map(lignesDuJournal.map((l) => [l.id, l]));
  const debutDuJour = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) - DECALAGE_DU_SALON_H * 3_600_000).toISOString();
  const { data: duJour } = await sb.from('envois').select('id, data').eq('data->>type', 'relance-facture').gte('data->>quand', debutDuJour);
  const relanceesAujourdhui = new Set(((duJour ?? []) as { data: { numero?: string; statut?: string } }[])
    .filter((l) => !SE_RETENTE.has(l.data?.statut ?? '')).map((l) => l.data?.numero ?? '').filter(Boolean));

  /* UN RANG DÉJÀ POSÉ NE S'ÉCRASE JAMAIS (une ligne partie garde son
     histoire) ; un échec, lui, se retente. */
  const prise = (id: string) => { const l = journal.get(id); return !!l && !SE_RETENTE.has(l.statut ?? ''); };

  /* LE CHEMIN D'UNE RELANCE, le même pour la suite automatique et pour les
     relances programmées (21 novembre 2026) : l'attente Tap & Go du reste, le
     message, la porte « ce qui va partir », le dépôt en salle ou l'envoi
     direct quand le facteur se tait, le fil. Vrai quand elle part (déposée ou
     envoyée) ; sinon la raison est comptée (`saute`). `marques` : ce que la
     ligne du journal porte en plus (le point, le contrat, le plan). */
  type Relance = {
    idEnvoi: string; f: FactureLue; membres?: FactureLue[]; fiche: FicheLue; tel: string; reste: number; n: number;
    forme: 'seule' | 'point' | 'jour'; dateFacture: string; subId?: string; marques: Record<string, unknown>;
  };
  const faisPartir = async (e: Relance): Promise<boolean> => {
    const { idEnvoi, f, fiche, tel, reste, n } = e;
    /* ⑤ L'ATTENTE TAP & GO DU RESTE, comme mnd-pay : la même facture au même
       total, c'est la même attente ; un reste qui a changé la remplace ; une
       attente trop vieille pour finir sa fenêtre se refait. */
    const fraisXof = fraisTapGo(reste, reglages.mndPay);
    const totalXof = reste + fraisXof;
    const parametreTapGo = `${codeTapGo(reglages.mndPay)}-${totalXof}`;
    /* LE LIEN « RÉGLER » DE SA PAGE (17 décembre 2026, vague E, L02) : une facture seule, hors
       formule (son reste porte des échéances à venir, le contrat la relance), quand le modèle du lien
       est approuvé. Tap & Go se note à côté sur la page quand il est ouvert. Sans lien : l'ancien bouton. */
    let jetonDuLien = '';
    if (reglerPossible && e.forme === 'seule' && !e.membres && !e.subId) {
      try {
        const lien = await o.demandeLeLien!(f.id, tapgoOuvert ? { resteXof: reste, parametre: parametreTapGo, totalXof } : null);
        if (lien && /^[23456789abcdefghjkmnpqrstuvwxyz]{14}$/.test(lien.jeton)) jetonDuLien = lien.jeton;
      } catch { /* le lien manque : l'ancien bouton, s'il est ouvert */ }
    }
    if (!jetonDuLien && !tapgoOuvert) { saute('sans-lien'); return false; }
    /* UN POINT N'A PAS D'ATTENTE : elle se pose pièce par pièce ; payé par son bouton, l'argent
       arrive à rapprocher au comptoir, et se pointe facture par facture. Tap & Go éteint : aucune. */
    const { data: attentes } = !tapgoOuvert ? { data: [{ id: '', data: { totalXof, creeLe: new Date(maintenantMs).toISOString() } }] } : e.membres
      ? { data: [{ id: '', data: { totalXof, creeLe: new Date(maintenantMs).toISOString() } }] }
      : await sb.from('mnd_pay').select('id, data')
        .eq('data->>moyen', 'tapgo').eq('data->>statut', 'en_attente').eq('data->>pieceId', f.id).limit(20);
    const meme = ((attentes ?? []) as { id: string; data: { totalXof?: number; creeLe?: string } }[])
      .find((l) => Math.round(Number(l.data?.totalXof ?? 0)) === totalXof && maintenantMs - Date.parse(l.data?.creeLe ?? '') < ATTENTE_RAFRAICHIE_MS);
    if (!meme) {
      for (const l of (attentes ?? []) as { id: string; data: Record<string, unknown> }[]) {
        await sb.from('mnd_pay').update({ data: { ...l.data, statut: 'annulee', raison: 'remplacée par la relance : reste changé ou attente trop vieille' } }).eq('id', l.id);
      }
      const idAttente = `mp-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      const { error: errAttente } = await sb.from('mnd_pay').insert({
        id: idAttente, branch_id: f.branchId ?? null,
        data: {
          id: idAttente, branchId: f.branchId, genre: 'lien', moyen: 'tapgo', montantXof: reste, fraisXof, totalXof,
          pieceId: f.id, ...(f.number ? { pieceNumero: String(f.number).slice(0, 40) } : {}), ...(e.subId ? { subId: e.subId } : {}), clientId: fiche.id,
          libelle: 'Maison MND · relance', statut: 'en_attente', creeLe: new Date(maintenantMs).toISOString(), creePar: 'la Maison, automatiquement',
        },
      });
      if (errAttente) { saute('attente-refusee'); return false; }
    }

    /* ⑥ LE MESSAGE. */
    const appel = appelDe(fiche, f.clientName);
    const jour = dateDite(f.date);
    const resteDit = enFrancs(reste);
    const parametre = jetonDuLien ? `r-${jetonDuLien}` : parametreTapGo;
    /* LE RAPPEL DU POINT : {{1}} l'appel, {{2}} le total, {{3}} ce qu'il couvre (« vos 6 rituels, du
       13 juin au 1er septembre 2026 », l'année dite) ; jamais un numéro de pièce. */
    /* LES FACTURES D'UN MÊME JOUR, sans le modèle du point : l'ancien modèle,
       leur jour, leur total (son choix au sélecteur, 28 octobre 2026). */
    const auPoint = e.forme === 'point';
    const pour = auPoint && e.membres ? `vos ${phraseDuPoint(e.membres.map((m) => ({ id: m.id, date: m.date, apptId: m.apptId })))}` : '';
    const modele = auPoint ? MODELE_POINT : jetonDuLien ? MODELE_REGLER : MODELE;
    const composants = [
      { type: 'body', parameters: auPoint
        ? [{ type: 'text', text: appel }, { type: 'text', text: resteDit }, { type: 'text', text: pour }]
        : [{ type: 'text', text: appel }, { type: 'text', text: jour }, { type: 'text', text: resteDit }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: parametre }] },
    ];
    const texteDuFil = auPoint
      ? `Bonjour ${appel}, petit rappel de la Maison MND : ${resteDit} restent à régler pour ${pour}. Touchez « Régler » pour payer en une fois. Si c'est déjà fait, merci, et ne tenez pas compte de ce message. [Régler]`
      : jetonDuLien
        ? `Bonjour ${appel}, un petit rappel de la Maison MND : votre facture du ${jour} attend encore son règlement, reste ${resteDit}. Touchez « Régler » pour la payer en ligne, par Mobile Money ou par carte. Si c'est déjà fait, merci, et ne tenez pas compte de ce message. [Régler]`
        : `Bonjour ${appel}, un petit rappel de la Maison MND : votre facture du ${jour} attend encore son règlement, reste ${resteDit}. Touchez « Régler » : votre téléphone compose le numéro de paiement, frais compris. Si c'est déjà fait, merci, et ne tenez pas compte de ce message. [Régler]`;
    const maintenant = new Date(maintenantMs).toISOString();
    const commun = {
      id: idEnvoi, branchId: f.branchId, type: 'relance-facture', canal: 'whatsapp', apptId: '', dateRdv: '', invoiceId: e.membres ? '' : f.id, rang: n,
      ...e.marques, clientId: fiche.id, numero: tel, dateFacture: e.dateFacture, quand: maintenant,
      ...(jetonDuLien ? { lienRegler: jetonDuLien } : {}),
    };
    /* ARRÊTÉE D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
       partir) : la ligne s'écrit telle qu'elle partirait, mais « écarté »
       (par qui l'a arrêtée) ou « périmé » (retenue par Opale). Un arrêt ne
       touche que ce rang : la suite garde ses jours. */
    const aDeposer = {
      ...commun, statut: 'en-attente',
      ...depot(maintenantMs, regles, { genre: 'whatsapp', numero: tel, modele, parQui: 'la Maison, automatiquement', texteAuFil: texteDuFil, composants }, appel),
    };
    const dAvance = laPorteDAvance(aDeposer, avanceDuDepot);
    if (dAvance && dAvance.verdict !== 'repli') {
      await sb.from('envois').upsert({ id: idEnvoi, branch_id: f.branchId ?? null, data: { ...aDeposer, ...ligneRetenueDAvance(dAvance, maintenant) } }, { onConflict: 'id' });
      saute(dAvance.verdict === 'arrete' ? 'arretee-d-avance' : 'modele-en-pause');
      return false;
    }
    if (salleOuverte) {
      await sb.from('envois').upsert({
        id: idEnvoi, branch_id: f.branchId ?? null,
        data: {
          ...commun, statut: 'en-attente',
          ...depot(maintenantMs, regles, { genre: 'whatsapp', numero: tel, modele, parQui: 'la Maison, automatiquement', texteAuFil: texteDuFil, composants }, appel),
        },
      }, { onConflict: 'id' });
    } else if (dansLesHeuresCalmes(maintenantMs, regles)) {
      /* Le facteur se tait : on envoie comme les rappels, hors des heures calmes seulement. */
      saute('heures-calmes');
      return false;
    } else {
      let statut = 'échec';
      let detail: string | undefined;
      let waId = '';
      try {
        const rep = await envoie(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: tel, type: 'template', template: { name: modele, language: { code: 'fr' }, components: composants } }),
          signal: AbortSignal.timeout(10_000),
        });
        const corps = await rep.json().catch(() => ({}));
        waId = String(corps?.messages?.[0]?.id ?? '');
        if (rep.ok) { statut = 'envoyé'; if (!waId) detail = 'accepté sans identifiant Meta'; }
        else detail = String(corps?.error?.message ?? `HTTP ${rep.status}`);
      } catch (err) {
        detail = String(err);
      }
      await sb.from('envois').upsert({
        id: idEnvoi, branch_id: f.branchId ?? null,
        data: { ...commun, statut, ...(detail ? { detail: detail.slice(0, 300) } : {}), ...(waId ? { waMessageId: waId } : {}) },
      }, { onConflict: 'id' });
      if (statut !== 'envoyé') { saute('refus-meta'); return false; }
      if (waId) {
        const idFil = `wa-${waId}`;
        await sb.from('messages_wa').upsert({
          id: idFil, branch_id: f.branchId ?? null,
          data: {
            id: idFil, waId, branchId: f.branchId, sens: 'sortant', numero: tel, clientId: fiche.id, texte: texteDuFil,
            type: 'text', quand: maintenant, etat: 'en-route', modele, parQui: 'la Maison, automatiquement',
          },
        }, { onConflict: 'id' });
      }
    }
    relanceesAujourdhui.add(tel);
    parties++;
    return true;
  };

  /* ⑤ter LES RELANCES PROGRAMMÉES DU JOUR, AVANT LA SUITE AUTOMATIQUE : le
     jour que la direction a choisi passe d'abord, et un numéro ne reçoit
     qu'une relance par jour. Chaque facture du plan qui reste à régler (net
     de ce que ses liens ont payé), sans pause, rejoint les autres du même
     plan et du même numéro : une facture, la relance d'une facture ;
     plusieurs, un seul rappel (`formeDuRappel`). Jamais la pièce d'une
     formule : son reste porte des échéances à venir, son contrat la relance. */
  let programmeesParties = 0;
  const piecesDeFormule = new Set<string>();
  const idsProgrammes = [...new Set(programmeesDuJour.map((f) => f.id))];
  for (let i = 0; i < idsProgrammes.length; i += 200) {
    const { data, error } = await sb.from('subscribers').select('id, data').in('data->>invoiceId', idsProgrammes.slice(i, i + 200));
    if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
    for (const l of (data ?? []) as { data: { invoiceId?: string } }[]) if (l.data?.invoiceId) piecesDeFormule.add(l.data.invoiceId);
  }
  type Programme = { plan: RelanceProgrammee; fiche: FicheLue; tel: string; membres: { f: FactureLue; reste: number }[] };
  const programmes = new Map<string, Programme>();
  /* Les numéros d'un plan, toutes ses factures du jour comptées : un plan qui écrit à deux numéros fait deux messages. */
  const numerosDuPlan = new Map<string, Set<string>>();
  for (const f of [...programmeesDuJour].sort((a, b) => a.id.localeCompare(b.id))) {
    const plan = planDe(f) as RelanceProgrammee;
    const { fiche } = destinataireDeLaRelance([f.clientId, f.forClientId ?? f.clientId], fiches, payeurDuFoyer, parNumero) as { fiche?: FicheLue; famille: boolean };
    const tel = numeroIntl(fiche?.phone);
    if (tel) numerosDuPlan.set(plan.plan, new Set([...(numerosDuPlan.get(plan.plan) ?? []), tel]));
    if (!seRelance(f)) { saute('programmee-brouillon'); continue; }
    if (estUnePieceDeFormule(f, piecesDeFormule)) { saute('programmee-piece-de-formule'); continue; }
    if (f.relancesPause) { saute('programmee-en-pause'); continue; }
    const reste = Math.max(0, resteDeLaFacture(f) - (payeParPiece.get(f.id) ?? 0));
    if (!(reste > 0)) { saute('programmee-reglee'); continue; }
    if (!fiche || !tel) { saute('programmee-sans-numero'); continue; }
    if (fiche.archived) { saute('programmee-archivee'); continue; }
    const cle = `${plan.plan}|${tel}`;
    const g = programmes.get(cle);
    if (!g) { programmes.set(cle, { plan, fiche, tel, membres: [{ f, reste }] }); continue; }
    g.membres.push({ f, reste });
    /* La programmation la plus récente fait foi (sa date, son rang) ; la fiche est la même d'un passage à l'autre. */
    if (plan.le > g.plan.le) g.plan = plan;
    if (fiche.id < g.fiche.id) g.fiche = fiche;
  }
  /* L'IDENTIFIANT D'UN JOUR DU PLAN, déterministe : un par plan et par jour
     (`idDeLaRelanceProgrammee`) ; un plan qui écrit à deux numéros nomme
     aussi la fiche. Une ligne déjà posée (hors échec) ne s'écrase pas : on
     les relit par leur identifiant. */
  const idDuProgramme = (g: Programme): string =>
    idDeLaRelanceProgrammee((numerosDuPlan.get(g.plan.plan)?.size ?? 1) > 1 ? `${g.plan.plan}-${g.fiche.id}` : g.plan.plan, aujourdhui);
  const idsDuJour = [...programmes.values()].map(idDuProgramme);
  for (let i = 0; i < idsDuJour.length; i += 200) {
    const { data, error } = await sb.from('envois').select('id, data').in('id', idsDuJour.slice(i, i + 200));
    if (error) return { version: VERSION, relances: 'lecture-refusee', motif: error.message.slice(0, 120) };
    for (const l of (data ?? []) as { id: string; data: Omit<LigneDeRelance, 'id'> }[]) journal.set(l.id, { ...l.data, id: l.id });
  }
  for (const g of programmes.values()) {
    if (parties >= BORNE_DES_RELANCES) { bornee = true; break; }
    const { plan, fiche, tel, membres } = g;
    if (relanceesAujourdhui.has(tel)) { saute('programmee-deja-relancee-aujourdhui'); continue; }
    /* Elle a écrit à la Maison depuis la programmation : rien ne part, la conversation passe à l'équipe. */
    const { data: msgs } = await sb.from('messages_wa').select('id, data')
      .eq('data->>numero', tel).eq('data->>sens', 'entrant').gt('data->>quand', plan.le).limit(1);
    if (aReponduDepuis(((msgs ?? []) as { data: { sens?: string; quand?: string } }[]).map((m) => m.data), plan.le)) { saute('programmee-a-repondu'); continue; }
    const groupe = membres.length > 1;
    const forme = groupe ? formeDuRappel(membres.map((m) => m.f.date), !!MODELE_POINT) : 'seule';
    if (forme === 'attend') { saute('programmee-attend-le-modele'); continue; }
    const idEnvoi = idDuProgramme(g);
    if (prise(idEnvoi)) { saute('programmee-deja-posee'); continue; }
    const partie = await faisPartir({
      idEnvoi, f: membres[0].f, ...(groupe ? { membres: membres.map((m) => m.f) } : {}), fiche, tel,
      reste: membres.reduce((s, m) => s + m.reste, 0), n: plan.jours.indexOf(aujourdhui) + 1, forme,
      dateFacture: groupe ? [...membres.map((m) => m.f.date)].sort()[membres.length - 1] : membres[0].f.date,
      marques: { ...(groupe ? { point: true, invoiceIds: membres.map((m) => m.f.id) } : {}), programmee: plan.plan },
    });
    if (partie) programmeesParties++;
  }

  /* ⑤quater LA SUITE AUTOMATIQUE (éteinte, rien n'est en lice). */
  for (const d of aTraiter) {
    if (parties >= BORNE_DES_RELANCES) { bornee = true; break; }
    const { f, depart } = d;
    /* Le reste d'un point est déjà net de ce que ses liens ont payé. */
    const reste = d.membres ? d.resteXof : Math.max(0, d.resteXof - (payeParPiece.get(f.id) ?? 0));
    /* À QUI : le payeur du compte famille d'abord (`destinataireDeLaRelance`) ; le rythme suit. */
    const dest = d.fiche ? { fiche: d.fiche, famille: !!d.famille } : destinationDe(d);
    const fiche = dest.fiche;
    const tel = numeroIntl(fiche?.phone);
    if (!fiche || !tel) { saute('sans-numero'); continue; }
    if (fiche.archived) { saute('archivee'); continue; }
    /* Une échéance de formule garde le rythme de son échéancier (le parcours de l'abonnée) ; les réglages de Paramètres sont ceux des factures. */
    const cadence = d.subId ? [...CADENCE_DES_RELANCES] : rythmeDe(r, dest.famille);
    const lesSiennes = d.membres ? d.membres.map((m) => m.f) : [f];

    /* LA SUITE : une échéance de formule, la sienne ; une facture ordinaire,
       seule ou groupée, celle de toutes ses factures (`partiesDuCycle`). */
    let partiesDeLaFacture = 0;
    let derniereLe: string | undefined;
    let premiereQuand: string | undefined;
    if (d.subId) {
      for (let n = 1; n <= cadence.length; n++) {
        const l = journal.get(d.idDe(n));
        if (!l || SE_RETENTE.has(l.statut ?? '')) break;
        partiesDeLaFacture = n;
        if (l.quand) { derniereLe = jourDuSalon(l.quand); if (n === 1) premiereQuand = l.quand; }
      }
    } else if (depart) {
      const c = partiesDuCycle({ factureIds: lesSiennes.map((x) => x.id), depart, journal: lignesDuJournal, jourDe: jourDuSalon, numero: tel });
      partiesDeLaFacture = c.parties; derniereLe = c.derniereLe; premiereQuand = c.premiereQuand;
    }
    let aRepondu = false;
    if (premiereQuand) {
      const { data: msgs } = await sb.from('messages_wa').select('id, data')
        .eq('data->>numero', tel).eq('data->>sens', 'entrant').gt('data->>quand', premiereQuand).limit(1);
      aRepondu = aReponduDepuis(((msgs ?? []) as { data: { sens?: string; quand?: string } }[]).map((m) => m.data), premiereQuand);
    }
    const enPause = lesSiennes.some((x) => !!x.relancesPause);
    const n = relanceDuJour({
      depart, parties: partiesDeLaFacture, derniereLe, aujourdhui, resteXof: reste, enPause, aRepondu,
      cadence, decalage: d.subId ? null : decalageDe(lesSiennes),
    });
    if (n === null) { saute(enPause ? 'en-pause' : aRepondu ? 'a-repondu' : reste <= 0 ? 'payee' : 'pas-aujourdhui'); continue; }
    if (relanceesAujourdhui.has(tel)) { saute('deja-relancee-aujourdhui'); continue; }
    /* Le rang d'une facture seule, parti à un autre numéro (l'enfant, avant la
       règle du parent), cède la place à une ligne au nom du payeur, qui porte
       la facture (`invoiceIds`). */
    let idEnvoi = d.idDe(n);
    let auNomDuPayeur = false;
    if (prise(idEnvoi)) {
      if (d.subId || d.membres || !depart || prise(idDuRappelDuPoint(fiche.id, depart, n))) { saute('rang-deja-pose'); continue; }
      idEnvoi = idDuRappelDuPoint(fiche.id, depart, n);
      auNomDuPayeur = true;
    }
    await faisPartir({
      idEnvoi, f, ...(d.membres ? { membres: d.membres.map((m) => m.f) } : {}), fiche, tel, reste, n,
      forme: d.membres ? d.forme ?? 'jour' : 'seule', dateFacture: d.membres ? (depart ?? f.date) : f.date,
      ...(d.subId ? { subId: d.subId } : {}),
      marques: {
        ...(d.membres ? { point: true, invoiceIds: d.membres.map((m) => m.f.id) } : auNomDuPayeur ? { invoiceIds: [f.id] } : {}),
        ...(d.subId ? { subId: d.subId, ...(d.resiliation ? { resiliation: true } : { echeance: d.echeance }) } : {}),
      },
    });
  }

  /* LE BILAN : `relances`, toutes celles parties (déposées ou envoyées) ;
     `programmees`, celles des plans de la direction parmi elles. */
  return {
    version: VERSION, jour: aujourdhui, relances: parties, programmees: programmeesParties, automatique,
    enLice: aTraiter.length, points: points.length, attendLeModele: attendLeModele.size, salle: salleOuverte, sautes,
    ...(bornee ? { borne: BORNE_DES_RELANCES } : {}),
  };
}
// ── FIN tournee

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

Deno.serve(async (req) => {
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';
  const MODELE = (Deno.env.get('WA_TEMPLATE_RELANCE') ?? '').trim();
  /* Le modèle du rappel du point (28 octobre 2026) : absent, les relances restent facture par facture. */
  const MODELE_POINT = (Deno.env.get('WA_TEMPLATE_RAPPEL_DU_POINT') ?? '').trim();
  /* Le modèle du lien « Régler » (17 décembre 2026, vague E) : posé APRÈS l'approbation de Meta. Absent, l'ancien bouton Tap & Go. */
  const MODELE_REGLER = (Deno.env.get('WA_TEMPLATE_RELANCE_REGLER') ?? '').trim();
  const WA_TOKEN = Deno.env.get('WA_TOKEN') ?? '';
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID') ?? '';

  /* La pré-requête du navigateur : rien n'est lu, rien n'est lancé. */
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  /* ⓪ LE CONTRÔLE DE SANTÉ — ouvrir l'adresse dans un navigateur ne lance
     RIEN : on dit la version et ce qui est posé, en longueurs seules. */
  if (req.method === 'GET') {
    return json({
      fonction: 'relances-factures', version: VERSION,
      secrets: { WA_TEMPLATE_RELANCE: MODELE.length, WA_TEMPLATE_RAPPEL_DU_POINT: MODELE_POINT.length, WA_TEMPLATE_RELANCE_REGLER: MODELE_REGLER.length, CLE_SERVICE: service.length, WA_TOKEN: WA_TOKEN.length, WA_PHONE_ID: WA_PHONE_ID.length },
    });
  }

  /* Seul le cron (armé de la clé service) réveille la tournée. */
  const cleRecue = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!service || !memeCle(cleRecue, service)) {
    /* Les longueurs vont AU JOURNAL, plus dans la réponse (17 novembre 2026). */
    noteLeRefus('relances-factures', service, cleRecue);
    return json({ erreur: 'réservé au cron' }, 401);
  }
  if (!MODELE) return json({ version: VERSION, relances: 'sans-modele' });

  const sb = createClient(urlBase, service);
  try {
    /* LE LIEN D'UNE PIÈCE, demandé au seul endroit qui tire un jeton (terminer-et-regler, action `lien`), par la clé de service. */
    const demandeLeLien = async (pieceId: string, tapgo: { resteXof: number; parametre: string; totalXof: number } | null): Promise<{ jeton: string } | null> => {
      const rep = await fetch(`${urlBase.replace(/\/$/, '')}/functions/v1/terminer-et-regler`, {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Bearer ${service}`, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'lien', pieceId, ...(tapgo ? { tapgo } : {}) }),
      });
      // deno-lint-ignore no-explicit-any
      const corps: any = await rep.json().catch(() => null);
      return corps?.ok === true && corps?.etat === 'a-regler' && typeof corps?.jeton === 'string' ? { jeton: corps.jeton } : null;
    };
    const r = await tournee(sb, { maintenantMs: Date.now(), MODELE, MODELE_POINT, WA_TOKEN, WA_PHONE_ID, MODELE_REGLER, demandeLeLien });
    return json(r, r.relances === 'lecture-refusee' ? 500 : 200);
  } catch (e) {
    return json({ version: VERSION, relances: 'echec', motif: String(e).slice(0, 200) }, 500);
  }
});
