/* ═══════════════════════════════════════════════════════════════════
   RAPPELS-J1 — la fonction planifiée qui rappelle la veille.

   Réveillée par le cron (voir docs/BRANCHER-ENVOIS.md), elle :
     ① lit les rendez-vous de DEMAIN (au fuseau du salon, non annulés) ;
     ② LE PUSH N'EST PLUS ICI — 14 septembre 2026. Le job horaire
        `mnd-push-rappels` fait déjà ce balayage (fenêtres 22-24 h et 2 h
        avant, journal `push_reminders`), et chacun tenait SON journal sans
        voir l'autre : une cliente abonnée aurait reçu le rappel du soir
        DEUX fois, et trois avec celui de la dernière heure. Personne n'en a
        souffert — aucun abonnement n'était actif — mais le premier
        abonnement l'aurait révélé. Ici, WhatsApp et SMS ; le push, au job ;
     ③ envoie le WhatsApp par l'API Meta SI les secrets sont posés
        (WA_TOKEN, WA_PHONE_ID, WA_TEMPLATE) — sinon elle passe, sans bruit :
        la « tournée du matin » du Trône prend le relais à la main ;
     ④ envoie le SMS SI les secrets sont posés (SMS_TWILIO_SID,
        SMS_TWILIO_TOKEN, SMS_FROM) — même règle ;
     ⑤ consigne CHAQUE tentative dans la table `envois` (0043) — une ligne
        par rendez-vous et par canal, à identifiant DÉTERMINISTE : le cron
        peut se réveiller dix fois, un rappel ne part qu'une.

   AUCUN SECRET ICI. Tout vient de l'environnement de la fonction
   (supabase secrets set …) — ce fichier vit dans un dépôt public.

   Déploiement : Supabase → Edge Functions → New function « rappels-j1 »
   → coller CE FICHIER ENTIER → Deploy. Puis poser le cron (voir le guide).
   ═══════════════════════════════════════════════════════════════════ */

import { createClient } from 'npm:@supabase/supabase-js@2';

/* ⟨en-clair⟩ */
/* LA PRESTATION EN CLAIR (25 novembre 2026, shared/en-clair-pur) : quelques
   mots simples à côté du nom, « Rituel Sówà™ (traitement anti-poux) ». */
const sansAccentsEnClair = (t: string): string =>
  String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Les mots en clair d'une prestation, propres : un espace entre chaque mot,
    rien autour. Vide quand la prestation n'en porte pas. */
const enClairDe = (s: { enClair?: unknown } | null | undefined): string =>
  typeof s?.enClair === 'string' ? s.enClair.replace(/\s+/g, ' ').trim() : '';

/** Le nom, puis ses mots en clair entre parenthèses. Le nom seul quand il n'y
    en a pas, ou quand le nom les dit déjà (« … · lavage et retouche »). */
const nomEtEnClair = (nom: string, enClair?: string | null): string => {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const e = String(enClair ?? '').replace(/\s+/g, ' ').trim();
  if (!e || !n) return n;
  return sansAccentsEnClair(n).includes(sansAccentsEnClair(e)) ? n : `${n} (${e})`;
};

/** Les mots en clair de la prestation qui porte CE nom au catalogue : une
    ligne de facture ne garde que le nom écrit le jour de la pièce. Vide quand
    aucune prestation de ce nom n'en porte. */
const enClairDuLibelle = (libelle: string, services: readonly { name?: unknown; enClair?: unknown }[]): string => {
  const l = String(libelle ?? '').replace(/\s+/g, ' ').trim();
  if (!l) return '';
  const s = services.find((x) => typeof x?.name === 'string' && x.name.replace(/\s+/g, ' ').trim() === l && enClairDe(x) !== '');
  return s ? enClairDe(s) : '';
};
/* ⟨/en-clair⟩ */

const TZ = 'Africa/Porto-Novo'; // le fuseau du salon — pas celui du serveur

/** La version de ce fichier, rendue dans chaque réponse : dire ce qui tourne
    vraiment évite de chercher une panne dans un fichier qui n'est pas celui
    qu'on croit déployé. 10 octobre 2026 : le passage du soir ne dépose plus
    un rappel que les heures calmes retiendraient jusqu'au jour même. */
const VERSION = '2026-12-21-a · les points d’étape ne partent plus après une consultation seule (KÒKÒ™, ÐÓTÓ™) : une consultation n’est pas une séance de locks ; 2026-12-18-b · la copie de l’arrêt d’avance : une confirmation déplacée a sa propre clé ; rien ne change ici ; 2026-12-18-a · la copie de la porte (peutOnLuiEcrire) connaît le genre relance-devis (Rubis, lot 2b), un service comme la relance d’une facture : rien ne change à ce qui part ; 2026-12-09-a · l’Étoile de l’Avent : la copie de la porte (peutOnLuiEcrire) connaît le genre etoile-de-l-avent, une nouvelle (STOP, accord des nouvelles, plafond) ; 2026-12-08-a · Maison MND at your home : relu pour un rendez-vous chez elle, rien ne change dans ses mots : le rappel de la veille (rappel_rdv, modèle Meta au texte fixe) ne nomme pas le lieu et cette fonction ne porte aucun plan pour venir ; la relance et le point d’après séance ne nomment que le dernier rituel ; 2026-12-01-b · un plafond de messages par cliente (audit B11) : le facteur muet, la relance trois jours avant et le point d’après séance relisent ce qui est parti à ce numéro ces sept jours : au-delà d’un message par jour ou de trois par semaine, déposés pour le premier jour libre tant qu’ils gardent leur sens, sinon écartés, la raison dite ; 2026-12-01-a · un STOP qui tient sa promesse (audit A9) : la relance trois jours avant et le point d’après séance ne partent plus à qui a dit STOP (sa fiche ou son numéro), ni à une fiche archivée, déposés comme envoyés seuls : écartés, la raison dite (peutOnLuiEcrire) ; le facteur muet, le rappel de la veille passe la même porte et prend sa clé au fil avant de parler (rappel-j1:<rdv>:<jour>), la même que le facteur : un rappel par rendez-vous, une seule fois, le double du 2 novembre ne peut plus revenir ; 2026-11-25-a · les prestations en clair dans reprise_proposee ; 2026-11-18-a · une place prise en ligne qui attend son « Je confirme » n’est pas une suggestion : ni la relance trois jours avant, ni le comptoir prévenu la veille · 2026-11-15-b · la proposition finit par « Cette date vous convient-elle ? », comme le modèle approuvé chez Meta · 2026-11-15-a · le rendez-vous suggéré : la relance trois jours avant ne vise que les suggestions sans réponse (posées à partir du 15 novembre 2026), sur le modèle reprise_proposee (« Notre proposition du … vous convient-elle ? ») ; une suggestion sans oui n’a pas de rappel de la veille ; la veille à 10 h, le comptoir est prévenu des suggestions de demain sans réponse · 2026-11-11-b · la veille d’une séance de formule dit « Une attention vous y attend » quand son panier est validé et que le modèle rappel_rdv_attention est posé (WA_TEMPLATE_RAPPEL_ATTENTION), sinon le rappel d’hier mot pour mot ; ce qui va partir : un rappel, une reprise ou un point arrêtés d’avance, ou d’un modèle en pause, ne se déposent pas ; un rappel par foyer, qui nomme chaque tête ; la porte d’Opale : un rappel retenu par Opale ne se redépose pas ; même modèle au fil de ce numéro depuis 20 h, il ne repart pas';

type Rdv = {
  id: string;
  branchId?: string;
  clientId: string;
  clientName?: string;
  /** Le numéro du parent qui a pris le rendez-vous (fiche à deux numéros). */
  numeroAPrevenir?: string;
  date: string;
  time: string;
  status: string;
  /** Le foyer qui vient ensemble : un rappel pour tous (4 novembre 2026). */
  foyerId?: string;
  /** Une séance de formule (8 novembre 2026) : la veille peut dire l'attention. */
  coveredBySub?: boolean;
  coverKind?: string;
  /** Posé sans confirmation : le rappel d'hier, mot pour mot, jamais l'attention (11 novembre 2026). */
  sansConfirmation?: boolean;
  /** LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : posé par la Maison, son oui attendu. */
  suggereLe?: string;
  confirmeeParLaClienteLe?: string;
};

/* LE RENDEZ-VOUS SUGGÉRÉ — 15 novembre 2026. Bloc RECOPIÉ tel quel de
   `src/shared/rendez-vous-suggere-pur.ts` (ses choix y sont écrits) ;
   `verifie-les-douze-lunes` confronte les copies. NE RIEN RETOUCHER ENTRE
   LES REPÈRES. */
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

type Fiche = { id: string; name?: string; prenomUsage?: string; phone?: string };

/** Numéro béninois → format international sans « + » (exigé par Meta/Twilio).
    Les fiches portent le numéro comme il a été tapé : on nettoie, puis
    229… reste tel quel · 01XXXXXXXX (10 chiffres) se préfixe 229 ·
    XXXXXXXX (8 chiffres, ancien plan) se préfixe 22901. Autre forme :
    on la laisse — mieux vaut un échec consigné qu'une correction muette. */
/* LE PARENT QUI A PRIS LE RENDEZ-VOUS — 27 octobre 2026 (« la personne qui a
   pris le RDV reçoit la confirmation et le rappel », Yéman). Une fiche à deux
   numéros (papa, maman) : le rendez-vous retient celui à prévenir. Copie
   conforme de `telDuRdv` (src/shared/numero-a-prevenir-pur.ts). */
const telDuRdv = (a: { numeroAPrevenir?: string }, fiche?: { phone?: string }): string =>
  (a.numeroAPrevenir ?? '').trim() || (fiche?.phone ?? '').trim();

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

/** « 8 h 30 », « 14 h » — l'heure telle qu'on la DIT, pas telle qu'on la tape.
    « 09:00 » est un horaire de train : on l'écrit pour une machine. La cliente
    lit « neuf heures » de toute façon, autant l'écrire ainsi — et c'est déjà
    la règle des rappels du Trône (`heureLisible`, shared/rappel.ts). Recopiée
    ici parce qu'une fonction Edge ne peut rien importer du dépôt.

    UNE HEURE ABSENTE N'EST PAS MINUIT : `Number('')` vaut zéro, et « 0 h »
    annoncé à une cliente est pire qu'un blanc, elle y croit. */
const heureLisible = (hhmm: string | undefined): string => {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm ?? '')) return hhmm ?? '';
  const [h, m] = (hhmm as string).split(':');
  const minutes = Number(m);
  return Number.isFinite(minutes) && minutes > 0
    ? `${Number(h)} h ${String(minutes).padStart(2, '0')}`
    : `${Number(h)} h`;
};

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

/* ══ LES HEURES DES RAPPELS — 29 octobre 2026 ═══════════════════════════
   « Redonne-moi là où je dois aller pour régler les paramètres des relances
   de rendez-vous » (Yéman). Les heures se règlent désormais au Trône
   (Marketing › Automatisations), dans `mnd_auto_config` : `rappelPremier`,
   `rappelSecond` (0 = aucun). Le cron réveille cette fonction CHAQUE HEURE
   (0143) ; elle ne fait son passage qu'aux heures choisies, et se tait aux
   autres sans rien lire de plus. Le passage de 21 h n'envoyait rien depuis
   le 10 octobre (heures calmes) : sans réglage, le second passage est à 19 h.

   RECOPIÉ À L'IDENTIQUE de `src/shared/heures-des-rappels-pur.ts` ; le banc
   `verifie-les-heures-des-rappels` tient les deux ensemble. */
/* ══ COPIE DANS rappels-j1 : DÉBUT ══ */
/** Les heures du rappel de la veille, à l'heure du salon. `second` : null
    quand il n'y a pas de second passage. */
type HeuresDesRappels = { premier: number; second: number | null };
/** Sans réglage : 18 h comme avant, et le second passage à 19 h, avant les
    heures calmes, au lieu de 21 h qui n'envoyait rien. */
const HEURES_DES_RAPPELS_PAR_DEFAUT: HeuresDesRappels = { premier: 18, second: 19 };
/** De 9 h à 19 h : à 20 h commencent les heures calmes, rien ne part. */
const PREMIERE_HEURE_DES_RAPPELS = 9;
const DERNIERE_HEURE_DES_RAPPELS = 19;

/** Les heures lues dans `mnd_auto_config`. Une valeur absente prend le
    défaut ; une valeur hors de 9 h à 19 h aussi, pour le premier envoi ; un
    second passage à 0, hors bornes, ou pas après le premier, n'existe pas. */
function heuresDesRappels(cfg: { rappelPremier?: unknown; rappelSecond?: unknown } | null | undefined): HeuresDesRappels {
  const heure = (v: unknown): number | null => {
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    const x = Number(v);
    return v !== '' && Number.isInteger(x) && x >= PREMIERE_HEURE_DES_RAPPELS && x <= DERNIERE_HEURE_DES_RAPPELS ? x : null;
  };
  const premier = heure(cfg?.rappelPremier) ?? HEURES_DES_RAPPELS_PAR_DEFAUT.premier;
  const brut = cfg?.rappelSecond;
  const second = brut === undefined || brut === null ? HEURES_DES_RAPPELS_PAR_DEFAUT.second : heure(brut);
  return { premier, second: second !== null && second > premier ? second : null };
}

/** Le passage de cette heure du salon : le premier, le second, ou aucun. */
function passageDeLHeure(heure: number, h: HeuresDesRappels): 'premier' | 'second' | null {
  if (heure === h.premier) return 'premier';
  if (h.second !== null && heure === h.second) return 'second';
  return null;
}
/* ⟨rappel-se-tait⟩ */
/** LE RAPPEL DE LA VEILLE SE TAIT QUAND ELLE A DÉJÀ CONFIRMÉ — 2 novembre
    2026, Yéman : « la cliente a confirmé Garder ton RDV à J-2, le rappel de
    la veille ne part plus ». La marque est posée par le bouton « Oui, je
    viens » du message de Perle ou par un « oui » écrit (reception-wa). Le
    WhatsApp de la veille (rappels-j1) et la notification « Rappel · demain »
    de Ma Couronne (push-notify) se taisent ; celle de deux heures avant reste. */
export function rappelDeLaVeilleSeTait(a: { date?: unknown; confirmeeParLaClienteLe?: unknown; suggereLe?: unknown }): boolean {
  const oui = typeof a.confirmeeParLaClienteLe === 'string' && a.confirmeeParLaClienteLe.trim().length > 0;
  const suggere = typeof a.suggereLe === 'string' && a.suggereLe.trim().length > 0;
  if (!suggere) return oui;
  /* LE RENDEZ-VOUS SUGGÉRÉ — 15 novembre 2026 : sans son oui, aucun « votre
     rendez-vous est demain », elle n'a rien réservé (la veille à 10 h, le
     comptoir est prévenu). Son oui donné à la proposition, des semaines
     avant, ne fait pas taire la veille : seul un oui des trois derniers
     jours (la relance) le fait, comme le « Oui, je viens » de J-2. */
  if (!oui) return true;
  const t = Date.parse(`${String(a.date ?? '')}T12:00:00Z`);
  if (!Number.isFinite(t)) return true;
  return String(a.confirmeeParLaClienteLe).slice(0, 10) >= new Date(t - 3 * 86_400_000).toISOString().slice(0, 10);
}
/** Une suggestion sans son oui ne reçoit aucun rappel, ni la veille, ni deux heures avant. */
export function suggestionSansOui(a: { status?: unknown; confirmeeParLaClienteLe?: unknown; suggereLe?: unknown }): boolean {
  return typeof a.suggereLe === 'string' && a.suggereLe.trim().length > 0
    && !(typeof a.confirmeeParLaClienteLe === 'string' && a.confirmeeParLaClienteLe.trim().length > 0);
}
/* ⟨/rappel-se-tait⟩ */
/* ══ COPIE DANS rappels-j1 : FIN ══ */

/** Ce qu'une ligne déposée porte en plus de son identité : quand elle part,
    à qui (le prénom, pour l'écran de la salle) et de quoi l'envoyer. */
const depot = (maintenantMs: number, r: ReglesDeLaSalle, colis: Record<string, unknown>, prenom?: string): Record<string, unknown> => {
  const { partA, calme } = heureDeDepart(maintenantMs, r);
  return {
    deposeLe: new Date(maintenantMs).toISOString(), partA: new Date(partA).toISOString(),
    ...(calme ? { calme: true } : {}), ...(prenom ? { prenom } : {}), colis,
  };
};
/** Les verdicts qui ne verrouillent pas : un raté se retente, un message
    périmé (rendez-vous déplacé pendant l'attente) peut se redéposer. */
const SE_RETENTE = new Set(['échec', 'périmé']);
/* ══ CE QU'OPALE A RETENU NE SE REDÉPOSE PAS — 4 novembre 2026 ══════════
   La porte d'Opale (envois-partent, src/shared/porte-des-modeles-pur.ts)
   rend « périmé » le message qu'elle retient, avec le détail « retenu par
   Opale : <motif> » : déjà parti, elle vient de confirmer, elle a écrit, le
   rendez-vous ne tient plus. Le redéposer au passage suivant le ferait
   repartir ou le ferait retenir encore : il verrouille comme un envoi. Les
   trois aides sont celles de la porte, mot pour mot (le banc de la porte
   les compare). */
const retenuParOpale = (d: { detail?: unknown } | null | undefined): boolean => String(d?.detail ?? '').startsWith('retenu par Opale');
const cleDuNumero = (brut: unknown): string => {
  const d = numeroIntl(String(brut ?? '')) ?? '';
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
};
const texteSansCivilite = (t: unknown): string => String(t ?? '').replace(/(^|[\s,;:(«"'])(?:M\.|Mme|Mlle|Monsieur|Madame|Mademoiselle)(?= )\s*/g, '$1').replace(/\s+/g, ' ').trim();

/* ══ LE FOYER, UN SEUL RAPPEL · 4 novembre 2026 ═══════════════════════════
   « Un seul message par foyer, au numéro du foyer, qui nomme toutes les
   têtes » (maquette du parcours du foyer, arbitrage 3, validée par Yéman).
   Deux sœurs du même foyer, demain, au même numéro : « Bonjour Jade et
   Faith, petit rappel de la maison : votre rendez-vous est prévu demain à
   10 h. » une fois, au lieu d'une fois par tête. Bloc RECOPIÉ tel quel de
   `src/shared/message-du-foyer-pur.ts` ; `verifie-les-douze-lunes` confronte
   les copies. NE RIEN RETOUCHER ENTRE LES REPÈRES. */
/* ⟨message-du-foyer⟩ */
/** Une tête à prévenir : son rendez-vous, et le numéro où on la prévient. */
export type TeteAPrevenir = { id: string; clientId?: string; foyerId?: string; date: string; time?: string; status?: string; numero?: string | null };
/** Un foyer à prévenir : la tête qui porte le message (la plus tôt), puis toutes, dans l'ordre. */
export type FoyerAPrevenir<T extends TeteAPrevenir> = { cle: string; porteur: T; tetes: T[] };

/** Le prénom d'une fiche, jamais le nom de famille. TOUT LE PRÉNOM COMPOSÉ
    (7 novembre 2026) : son prénom d'usage (`usage`), sinon celui que le Trône
    devine du nom (`prenomDUsage`, la copie ⟨prenom-d-usage⟩ des fonctions). */
export const prenomDeLaTete = (nom: unknown, usage?: unknown): string => prenomDUsage({ name: nom, prenomUsage: usage });

/** Les prénoms dits en français : « Jade », « Jade et Faith », « Jade, Faith et Maëlle ». */
export function prenomsDits(prenoms: readonly string[]): string {
  const p = prenoms.map((x) => String(x ?? '').trim()).filter(Boolean);
  if (p.length <= 1) return p[0] ?? '';
  return `${p.slice(0, -1).join(', ')} et ${p[p.length - 1]}`;
}

/** La clé du numéro : 229 et huit chiffres, que Meta et la fiche l'écrivent avec ou sans le 01. */
export const cleDuNumeroDuFoyer = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  const n = !d ? '' : d.startsWith('00229') ? d.slice(2) : d.startsWith('229') ? d : d.length === 10 && d.startsWith('01') ? `229${d}` : d.length === 8 ? `22901${d}` : d;
  return n.length === 13 && n.startsWith('22901') ? `229${n.slice(5)}` : n;
};

const heureDuFoyer = (t?: string): string => (/^\d{1,2}:\d{2}$/.test(t ?? '') ? (t as string).padStart(5, '0') : '23:59');
const plusTot = (a: TeteAPrevenir, b: TeteAPrevenir): number =>
  `${a.date} ${heureDuFoyer(a.time)} ${a.id}`.localeCompare(`${b.date} ${heureDuFoyer(b.time)} ${b.id}`);

/** Le foyer d'une tête : son `foyerId`, son jour, la clé de son numéro. Sans foyer ou sans numéro, elle est seule. */
export const cleDuFoyer = (t: TeteAPrevenir): string => {
  const numero = cleDuNumeroDuFoyer(t.numero);
  return t.foyerId && t.date && numero ? `foyer|${t.foyerId}|${t.date.slice(0, 10)}|${numero}` : `seule|${t.id}`;
};

/** LES FOYERS À PRÉVENIR : un groupe par foyer, par jour et par numéro, jamais un rendez-vous annulé ; la tête la plus tôt porte le message. */
export function foyersAPrevenir<T extends TeteAPrevenir>(tetes: readonly T[]): FoyerAPrevenir<T>[] {
  const groupes = new Map<string, T[]>();
  const vus = new Set<string>();
  for (const t of tetes) {
    if (!t || !t.id || t.status === 'annulé' || vus.has(t.id)) continue;
    vus.add(t.id);
    const cle = cleDuFoyer(t);
    groupes.set(cle, [...(groupes.get(cle) ?? []), t]);
  }
  return [...groupes.entries()]
    .map(([cle, g]) => { const tries = [...g].sort(plusTot); return { cle, porteur: tries[0], tetes: tries }; })
    .sort((a, b) => plusTot(a.porteur, b.porteur));
}

/** Les têtes du foyer, une fois par fiche. */
const unesParFiche = <T extends TeteAPrevenir>(f: FoyerAPrevenir<T>): T[] => {
  const vues = new Set<string>();
  return f.tetes.filter((t) => { const k = t.clientId || t.id; if (vues.has(k)) return false; vues.add(k); return true; });
};

/** L'APPEL DU MESSAGE : une fiche seule garde son appel (sa civilité) ; dès deux fiches, leurs prénoms. */
export function appelDuFoyer<T extends TeteAPrevenir>(f: FoyerAPrevenir<T>, appelSeule: (t: T) => string, prenomDe: (t: T) => string): string {
  const fiches = unesParFiche(f);
  return fiches.length <= 1 ? appelSeule(f.porteur) : prenomsDits(fiches.map(prenomDe));
}

/** Ce que la ligne d'envoi porte en plus pour un foyer de deux rendez-vous ou plus ; rien pour une tête seule. */
export function champsDuFoyer<T extends TeteAPrevenir>(f: FoyerAPrevenir<T>): { foyerId?: string; apptIds?: string[]; clientIds?: string[] } {
  if (f.tetes.length < 2) return {};
  return {
    ...(f.porteur.foyerId ? { foyerId: f.porteur.foyerId } : {}),
    apptIds: f.tetes.map((t) => t.id),
    clientIds: [...new Set(f.tetes.map((t) => t.clientId).filter((c): c is string => !!c))],
  };
}

const listeDuFoyer = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x ?? '')).filter(Boolean) : []);
/** Les rendez-vous qu'une ligne nomme : le sien, et ceux de son foyer. */
export const tetesNommees = (l: { apptId?: unknown; apptIds?: unknown } | null | undefined): string[] =>
  [...new Set([String(l?.apptId ?? ''), ...listeDuFoyer(l?.apptIds)].filter(Boolean))];
/** Les fiches qu'une ligne ou un message du fil nomme : la sienne, et celles de son foyer. */
export const fichesNommees = (l: { clientId?: unknown; clientIds?: unknown } | null | undefined): string[] =>
  [...new Set([String(l?.clientId ?? ''), ...listeDuFoyer(l?.clientIds)].filter(Boolean))];
/** Une ligne nomme-t-elle ce rendez-vous ? Le Trône lit ainsi la tournée de chaque tête. */
export const nommeLeRendezVous = (l: { apptId?: unknown; apptIds?: unknown } | null | undefined, apptId: string): boolean =>
  !!apptId && tetesNommees(l).includes(apptId);

/** LES TÊTES COUVERTES : les rendez-vous que nomme une ligne de ce type et de ce canal qui verrouille. */
export function tetesCouvertes<L extends { type?: unknown; canal?: unknown; apptId?: unknown; apptIds?: unknown }>(
  lignes: readonly (L | null | undefined)[], o: { type: string; canal: string; verrouille: (l: L) => boolean },
): Set<string> {
  const couvertes = new Set<string>();
  for (const l of lignes) {
    if (!l || String(l.type ?? '') !== o.type || String(l.canal ?? '') !== o.canal || !o.verrouille(l)) continue;
    for (const id of tetesNommees(l)) couvertes.add(id);
  }
  return couvertes;
}

/** UN FOYER QUI NE TIENT PLUS, relu avant l'envoi : une autre tête nommée a
    disparu, est annulée ou a changé de jour. Le message ne part pas
    (« périmé », sans la marque d'Opale) : la fonction qui l'a déposé le
    refait avec les têtes qui restent. `rdvs` : les rendez-vous relus. */
export function foyerQuiNeTientPlus(
  l: { apptId?: unknown; apptIds?: unknown; dateRdv?: unknown },
  rdvs: ReadonlyMap<string, { date?: string; status?: string } | null | undefined>,
): string | null {
  const jour = String(l.dateRdv ?? '').slice(0, 10);
  for (const id of tetesNommees(l)) {
    if (id === String(l.apptId ?? '')) continue;
    const r = rdvs.get(id);
    if (!r) return 'un rendez-vous du foyer n’existe plus : le message se refait sans lui';
    if (r.status === 'annulé') return 'un rendez-vous du foyer a été annulé : le message se refait sans lui';
    if (String(r.date ?? '').slice(0, 10) !== jour) return 'un rendez-vous du foyer a changé de jour : le message se refait sans lui';
  }
  return null;
}
/* ⟨/message-du-foyer⟩ */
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
type RaisonDeSeTaire = 'stop' | 'archivee' | 'sans-fiche' | 'sans-accord' | 'plafond' | 'plafond-du-jour' | 'plafond-de-la-semaine';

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
  /* La relance du devis (18 décembre 2026, Rubis, lot 2b) : le devis qu'elle a
     demandé en consultation, comme la relance d'une facture. */
  'relance-devis': 'service',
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
  /* L'Étoile de l'Avent (9 décembre 2026) : un cadeau, mais un message de la
     Maison hors service : l'accord des nouvelles, comme une campagne. */
  'etoile-de-l-avent': 'nouvelle',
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
  'plafond-du-jour': 'plafond du jour, un message de la Maison lui est déjà parti aujourd’hui',
  'plafond-de-la-semaine': 'plafond de la semaine, trois messages de la Maison lui sont déjà partis ces sept jours',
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

/* ── LE PLAFOND DE MESSAGES PAR CLIENTE (3 décembre 2026, audit B11) ── */
/** Au plus une sollicitation par jour du salon, à un même numéro. */
const SOLLICITATIONS_PAR_JOUR = 1;
/** Au plus trois en sept jours du salon, aujourd'hui compris. */
const SOLLICITATIONS_PAR_SEMAINE = 3;
const JOURS_D_UNE_SEMAINE = 7;
/** Ce qui compte comme reçu : parti chez Meta (ou en notification, en SMS),
    parti à la main, ou en route à cet instant (pris par un autre réveil). */
const STATUTS_QUI_COMPTENT: readonly string[] = ['envoyé', 'à-la-main', 'en-envoi'];
/** COMBIEN DE JOURS UNE SOLLICITATION REPOUSSÉE GARDE SON SENS, comptés
    depuis son premier départ prévu. Zéro : elle ne se repousse pas, elle
    s'écarte (la fête du jour, une campagne datée, une place qui se libère).
    Choix par défaut, à valider par Yéman ; le banc exige que chaque
    sollicitation et chaque nouvelle ait le sien. */
const JOURS_DE_REPORT: Readonly<Record<string, number>> = {
  'avis-google': 2,
  proposition: 2,
  'reprise-j3': 1,
  'point-apres': 3,
  'fete-de-couronne': 0,
  'merci-marraine': 3,
  parrainage: 3,
  'fin-de-paquet': 3,
  'apres-seance': 2,
  gerard: 2,
  campagne: 0,
  'retour-au-pays': 0,
  'etoile-de-l-avent': 0,
};
/** Perle, genre par genre : l'anniversaire est du jour, une place qui se
    libère ne se garde pas, les fêtes passent vite ; une endormie attend. */
const JOURS_DE_REPORT_DE_PERLE: Readonly<Record<string, number>> = {
  anniversaire: 0, retard: 0, 'une-venue': 0, noel: 1, endormie: 3,
};
/** Le mot qui ouvre le détail d'une ligne repoussée : le Trône le lit. */
const MARQUE_DU_REPORT = 'repoussé par la Maison';
const DECALAGE_DU_SALON_MS = 3_600_000;
const JOURS_DITS_DU_PLAFOND = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS_DITS_DU_PLAFOND = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Le jour du salon (Cotonou, UTC+1) d'un instant : « 2026-12-03 ». */
function jourDuSalonDe(ms: number): string {
  return new Date(ms + DECALAGE_DU_SALON_MS).toISOString().slice(0, 10);
}
/** Le jour `n` jours après (ou avant) `jour`. */
function jourPlusN(jour: string, n: number): string {
  return new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
/** « jeudi 4 décembre à 19 h », « vendredi 5 décembre à 12 h 30 ». */
function momentDitDuPlafond(ms: number): string {
  const d = new Date(ms + DECALAGE_DU_SALON_MS);
  const m = d.getUTCMinutes();
  return `${JOURS_DITS_DU_PLAFOND[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_DITS_DU_PLAFOND[d.getUTCMonth()]} à ${d.getUTCHours()} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
}

/** Combien de jours ce genre d'envoi peut attendre (0 : il s'écarte). */
function joursDeReport(type: unknown, genre?: unknown): number {
  const t = String(type ?? '').trim();
  if (t === 'gerard') {
    const g = String(genre ?? '').trim();
    return JOURS_DE_REPORT_DE_PERLE[g] ?? JOURS_DE_REPORT.gerard;
  }
  return JOURS_DE_REPORT[t] ?? 0;
}

/** Une ligne du journal des envois, telle qu'on la relit pour le plafond. */
type EnvoiDejaParti = {
  id?: unknown; type?: unknown; genre?: unknown; canal?: unknown; statut?: unknown; quand?: unknown; prisLe?: unknown;
  numeroCle?: unknown; numero?: unknown; clientId?: unknown; pourId?: unknown; teteId?: unknown;
  apptId?: unknown; invoiceId?: unknown; seanceId?: unknown; campagneId?: unknown; subId?: unknown;
  [k: string]: unknown;
};
/** Une sollicitation reçue : son jour au salon, son événement, son canal. */
type SollicitationRecue = { jour: string; cle: string; canal: string };

/** L'ÉVÉNEMENT d'un envoi : son genre et ce dont il parle (le rendez-vous, la
    pièce, la séance, la campagne, l'enfant, la formule), sinon la ligne
    elle-même sans son canal. La proposition partie sur WhatsApp et en
    notification est un seul événement. */
function cleDeLaSollicitation(e: EnvoiDejaParti): string {
  const sujet = [e.apptId, e.invoiceId, e.seanceId, e.campagneId, e.teteId, e.subId]
    .map((x) => String(x ?? '').trim()).find((x) => x !== '')
    ?? String(e.id ?? '').trim().replace(/-(?:whatsapp|push|wa-main|sms)$/, '');
  return `${String(e.type ?? '').trim()}|${String(e.genre ?? '').trim()}|${sujet}`;
}

/** L'envoi est-il parti à ce numéro ? Sa clé de numéro quand la ligne la
    porte (le facteur l'écrit depuis le 3 décembre 2026), sinon la fiche qui
    l'a reçu (celle de `pourId`, sinon `clientId`) parmi les fiches dont parle
    la demande. */
function recuParCeNumero(e: EnvoiDejaParti, numero: string, fiches: ReadonlySet<string>): boolean {
  const k = cleDuNumeroAEcrire(e.numeroCle) || cleDuNumeroAEcrire(e.numero);
  if (k && numero) return k === numero;
  const qui = String(e.pourId ?? '').trim() || String(e.clientId ?? '').trim();
  return qui !== '' && fiches.has(qui);
}

/** LES SOLLICITATIONS DÉJÀ REÇUES À CE NUMÉRO, relues au journal : ni un
    service, ni un message de l'équipe, ni ce qui n'est pas parti (écarté,
    périmé, raté, sans abonnement, en salle). `sauf` : la ligne qu'on juge. */
function sollicitationsRecues(envois: readonly (EnvoiDejaParti | null | undefined)[], o: {
  numero?: unknown; fiches?: readonly unknown[]; sauf?: unknown;
}): SollicitationRecue[] {
  const numero = cleDuNumeroAEcrire(o.numero);
  const fiches = new Set((o.fiches ?? []).map((x) => String(x ?? '').trim()).filter((x) => x !== ''));
  const sauf = String(o.sauf ?? '').trim();
  const out: SollicitationRecue[] = [];
  for (const e of envois) {
    if (!e || (sauf !== '' && String(e.id ?? '').trim() === sauf)) continue;
    const nature = natureDuMessage(e.type, e.genre);
    if (nature !== 'sollicitation' && nature !== 'nouvelle') continue;
    if (!STATUTS_QUI_COMPTENT.includes(String(e.statut ?? ''))) continue;
    if (!recuParCeNumero(e, numero, fiches)) continue;
    const t = Date.parse(String((e.statut === 'en-envoi' && e.prisLe ? e.prisLe : e.quand) ?? ''));
    if (!Number.isFinite(t)) continue;
    out.push({ jour: jourDuSalonDe(t), cle: cleDeLaSollicitation(e), canal: String(e.canal ?? '') });
  }
  return out;
}

/** Les événements reçus, jour par jour (un événement compte une fois par jour). */
function evenementsParJour(recues: readonly SollicitationRecue[], jusquA: string): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const r of recues) {
    if (!r || r.jour > jusquA) continue;
    const s = m.get(r.jour);
    if (s) s.add(r.cle); else m.set(r.jour, new Set([r.cle]));
  }
  return m;
}
/** Combien d'événements dans les sept jours qui finissent à `jour`. */
function dansLaSemaineQuiFinit(parJour: ReadonlyMap<string, ReadonlySet<string>>, jour: string): number {
  let n = 0;
  for (let i = 0; i < JOURS_D_UNE_SEMAINE; i++) n += parJour.get(jourPlusN(jour, -i))?.size ?? 0;
  return n;
}

/** LE PLAFOND EST-IL ATTEINT ? Un même événement déjà reçu aujourd'hui (un
    autre canal) passe sans compter ; sinon une sollicitation déjà reçue
    aujourd'hui, ou trois ces sept jours, et celle-ci attend. */
function plafondAtteint(recues: readonly SollicitationRecue[], cle: string, maintenantMs: number): 'plafond-du-jour' | 'plafond-de-la-semaine' | null {
  const aujourdhui = jourDuSalonDe(maintenantMs);
  const parJour = evenementsParJour(recues, aujourdhui);
  const ceJour = parJour.get(aujourdhui);
  if (cle !== '' && ceJour?.has(cle)) return null;
  if ((ceJour?.size ?? 0) >= SOLLICITATIONS_PAR_JOUR) return 'plafond-du-jour';
  if (dansLaSemaineQuiFinit(parJour, aujourdhui) >= SOLLICITATIONS_PAR_SEMAINE) return 'plafond-de-la-semaine';
  return null;
}

/** LE PREMIER JOUR LIBRE après aujourd'hui, au plus tard `auPlusTard` : un
    jour où rien n'est encore parti, et dont la semaine a de la place. */
function prochainJourLibre(recues: readonly SollicitationRecue[], maintenantMs: number, auPlusTard: string): string | null {
  const aujourdhui = jourDuSalonDe(maintenantMs);
  const parJour = evenementsParJour(recues, aujourdhui);
  for (let d = 1; d <= JOURS_D_UNE_SEMAINE + 1; d++) {
    const jour = jourPlusN(aujourdhui, d);
    if (jour > auPlusTard) return null;
    if ((parJour.get(jour)?.size ?? 0) < SOLLICITATIONS_PAR_JOUR && dansLaSemaineQuiFinit(parJour, jour) < SOLLICITATIONS_PAR_SEMAINE) return jour;
  }
  return null;
}

/** Ce qu'on sait de la ligne au plafond pour la repousser. */
type LigneAuPlafond = { type?: unknown; genre?: unknown; partA?: unknown; partAOrigine?: unknown; dateRdv?: unknown };

/** CE QUE LA LIGNE DEVIENT AU PLAFOND : repoussée au premier jour libre, à
    la même heure du salon que son premier départ prévu, tant qu'elle garde
    son sens (`joursDeReport`, et jamais au jour de son rendez-vous ni après) ;
    sinon écartée, la raison dite. Une autre raison de se taire : écartée,
    comme avant. Le colis reste à qui écrit la ligne. */
function ligneAuPlafond(v: VerdictDEcrire, l: LigneAuPlafond, recues: readonly SollicitationRecue[], maintenantMs: number): Record<string, unknown> {
  if (v.oui) return {};
  const maintenantIso = new Date(maintenantMs).toISOString();
  if (v.raison !== 'plafond-du-jour' && v.raison !== 'plafond-de-la-semaine') return ligneEcarteeParLeSilence(v, maintenantIso);
  const lu = Date.parse(String(l.partAOrigine ?? l.partA ?? ''));
  const origineMs = Number.isFinite(lu) ? lu : maintenantMs;
  let auPlusTard = jourPlusN(jourDuSalonDe(origineMs), joursDeReport(l.type, l.genre));
  const rdv = String(l.dateRdv ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rdv) && rdv > jourDuSalonDe(maintenantMs)) {
    const veille = jourPlusN(rdv, -1);
    if (veille < auPlusTard) auPlusTard = veille;
  }
  const jour = prochainJourLibre(recues, maintenantMs, auPlusTard);
  if (!jour) return ligneEcarteeParLeSilence(v, maintenantIso);
  const heureMs = ((origineMs + DECALAGE_DU_SALON_MS) % 86_400_000 + 86_400_000) % 86_400_000;
  const partA = Date.parse(`${jour}T00:00:00Z`) - DECALAGE_DU_SALON_MS + heureMs;
  return {
    statut: 'en-attente', partA: new Date(partA).toISOString(), partAOrigine: new Date(origineMs).toISOString(),
    annonceLe: undefined, repousseLe: maintenantIso, repoussePar: 'la Maison',
    detail: `${MARQUE_DU_REPORT} au ${momentDitDuPlafond(partA)} : ${v.motif}`,
    plafond: { raison: v.raison, nature: v.nature, jour },
  };
}
/** Le verdict dit-il le plafond du jour ou de la semaine ? */
function estAuPlafond(v: VerdictDEcrire): boolean {
  return !v.oui && (v.raison === 'plafond-du-jour' || v.raison === 'plafond-de-la-semaine');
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
  /** Les sollicitations déjà reçues à ce numéro ces sept jours (`sollicitationsRecues`) :
      le plafond du jour et de la semaine ne se juge qu'avec elles. */
  recues?: readonly SollicitationRecue[];
  /** L'événement de cet envoi (`cleDeLaSollicitation`) : reçu aujourd'hui par un autre canal, il ne compte pas deux fois. */
  cle?: string;
  /** L'instant du jugement : le jour du salon en dépend. */
  maintenantMs?: number;
};
type VerdictDEcrire =
  | { oui: true; nature: NatureDuMessage }
  | { oui: false; nature: NatureDuMessage; raison: RaisonDeSeTaire; motif: string };

/** PEUT-ON LUI ÉCRIRE ? Un service et un message de l'équipe : toujours.
    Une sollicitation : ni après un STOP (le sien, celui de qui reçoit, celui
    du numéro), ni à une fiche archivée ou disparue. Une nouvelle : en plus,
    son accord sur WhatsApp, et pas au-delà de deux en trente jours. L'une
    et l'autre, quand on a relu ce qu'elle a reçu (`recues`) : pas au-delà
    d'une par jour et de trois par semaine (audit B11). */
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
  if (d.recues) {
    const plafond = plafondAtteint(d.recues, String(d.cle ?? ''), typeof d.maintenantMs === 'number' ? d.maintenantMs : Date.now());
    if (plafond) return non(plafond);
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

/** CE QUI EST PARTI CES SEPT JOURS DU SALON (le plafond, audit B11), lu une
    fois par passage : les lignes du journal parties, à la main ou en route.
    `null` : la lecture a échoué, et rien de ce qui n'est pas un service ne
    part sans elle. */
async function litLesEnvoisDeLaSemaine(sb: BaseDuSilence, maintenantMs: number): Promise<EnvoiDejaParti[] | null> {
  const premierJour = jourPlusN(jourDuSalonDe(maintenantMs), -(JOURS_D_UNE_SEMAINE - 1));
  const depuis = new Date(Date.parse(`${premierJour}T00:00:00Z`) - DECALAGE_DU_SALON_MS).toISOString();
  try {
    const { data, error } = await sb.from('envois').select('id, data')
      .in('data->>statut', [...STATUTS_QUI_COMPTENT]).gte('data->>quand', depuis).range(0, 4999);
    if (error) return null;
    return ((data ?? []) as { id?: unknown; data?: Record<string, unknown> | null }[]).map((r) => ({ ...(r?.data ?? {}), id: r?.id }));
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


/* ══ L'ATTENTION DE LA VEILLE — 8 novembre 2026 (lot 4 de l'abonnement refait) ══
   « Bonjour Awa, votre rendez-vous est prévu demain à 9 h à la Maison MND.
   Une attention vous y attend. » : le rappel d'aujourd'hui, avec une phrase
   de plus, quand la séance du lendemain est une séance de formule et que son
   panier d'attention est VALIDÉ (« une petite surprise à chaque fois »,
   Yéman). C'est un modèle Meta neuf, `rappel_rdv_attention`, posé par le
   secret WA_TEMPLATE_RAPPEL_ATTENTION : tant qu'il n'est pas approuvé et
   posé, le rappel d'hier part exactement tel qu'il est, sans bruit (la règle
   de WA_TEMPLATE_REPRISE). Le rappel d'un foyer ne dit l'attention que si
   chaque tête qu'il nomme a la sienne. Bloc RECOPIÉ tel quel de
   `src/shared/messages-de-l-abonnee-pur.ts` (`node scripts/terminer-copie-
   serveur.mjs` le réécrit ; verifie-les-douze-lunes R8 et
   verifie-les-messages-de-la-seance le comparent). NE RIEN RETOUCHER ENTRE
   LES REPÈRES. */
/* ⟨veille-attention⟩ */
/** Le modèle Meta de la veille avec l'attention. Son nom est FIXE ; le secret
    WA_TEMPLATE_RAPPEL_ATTENTION de `rappels-j1` le pose, et rien ne part tant
    qu'il n'est pas posé. */
const MODELE_RAPPEL_ATTENTION = 'rappel_rdv_attention';
/** Le genre de la ligne d'envoi, pour « Ce qui va partir » et le journal. */
const GENRE_VEILLE_ATTENTION = 'veille-attention';

type RdvDeLaVeille = { id: string; clientId?: string; date?: string; status?: string; coveredBySub?: boolean; coverKind?: string; sansConfirmation?: boolean };
/** Un panier d'attention tel que la table `attention_paniers` le porte (son
    identifiant est celui du rendez-vous ; `apptId` le redit). */
type PanierDeLaVeille = { id?: unknown; apptId?: unknown; clientId?: unknown; date?: unknown; etat?: unknown; remiseLe?: unknown };

/** LES RENDEZ-VOUS QU'UNE ATTENTION ATTEND. Une séance de formule (couverte,
    pas par un forfait), non annulée, dont le panier est VALIDÉ et pas encore
    remis, à sa tête et à sa date. C'est ce que `ceQuElleLit`
    (attentions-pur) montre à l'abonnée comme « scellée » ou « à venir » : un
    panier seulement proposé, remis, ou d'une séance annulée ne compte pas.
    UN RENDEZ-VOUS POSÉ SANS CONFIRMATION (`sansConfirmation`) garde le rappel
    d'hier, mot pour mot : ce lot ne change rien à ce qu'il reçoit (garde
    demandée le 11 novembre 2026). */
function attentionsAttendues(rdvs: readonly RdvDeLaVeille[], paniers: readonly PanierDeLaVeille[]): Set<string> {
  const out = new Set<string>();
  for (const a of rdvs) {
    if (!a || !a.id || a.status === 'annulé' || a.coveredBySub !== true || a.coverKind === 'forfait' || a.sansConfirmation === true) continue;
    const p = paniers.find((x) => !!x && String(x.apptId ?? x.id ?? '') === a.id);
    if (!p || p.etat !== 'valide' || p.remiseLe) continue;
    if (a.clientId && p.clientId && String(p.clientId) !== a.clientId) continue;
    if (a.date && p.date && String(p.date) !== a.date) continue;
    out.add(a.id);
  }
  return out;
}

/** La phrase de la veille avec l'attention : les mots du modèle approuvé,
    variables posées. « à la Maison MND », jamais un montant. */
const phraseDeLaVeilleAvecAttention = (appel: string, heure: string): string =>
  `Bonjour ${appel}, votre rendez-vous est prévu demain à ${heure} à la Maison MND. Une attention vous y attend.`;
/** Le rappel d'hier, mot pour mot (le texte que `rappels-j1` écrit au fil). */
const phraseDeLaVeille = (appel: string, heure: string): string => `${appel}, votre rendez-vous est demain à ${heure}.`;

type RappelChoisi = {
  modele: string; texteAuFil: string; composants: unknown[]; attention: boolean; genre?: string;
  repli?: { modele: string; composants: unknown[]; texteAuFil: string };
};

/** LE RAPPEL DE LA VEILLE, CHOISI : la phrase de l'attention seulement si le
    modèle est posé ET que chaque tête que le message nomme a son attention
    (le rappel d'un foyer nomme plusieurs têtes) ; sinon le rappel d'hier,
    exactement tel qu'il est. Les deux portent les mêmes deux variables.
    AVEC L'ATTENTION, LE RAPPEL D'HIER VOYAGE EN REPLI : si Meta refuse le
    modèle neuf (pas approuvé, en pause), le facteur le fait partir à sa
    place dans la même minute (la règle du 3 novembre 2026). */
function rappelDeLaVeille(o: {
  modeleDuRappel: string; modeleAttention: string; appel: string; heure: string;
  tetes: readonly string[]; attendues: ReadonlySet<string>;
}): RappelChoisi {
  const corps = (): unknown[] => [{ type: 'body', parameters: [{ type: 'text', text: o.appel }, { type: 'text', text: o.heure }] }];
  const avecAttention = !!o.modeleAttention && o.tetes.length > 0 && o.tetes.every((id) => o.attendues.has(id));
  if (!avecAttention) return { modele: o.modeleDuRappel, texteAuFil: phraseDeLaVeille(o.appel, o.heure), composants: corps(), attention: false };
  return {
    modele: o.modeleAttention, texteAuFil: phraseDeLaVeilleAvecAttention(o.appel, o.heure), composants: corps(), attention: true, genre: GENRE_VEILLE_ATTENTION,
    repli: { modele: o.modeleDuRappel, composants: corps(), texteAuFil: phraseDeLaVeille(o.appel, o.heure) },
  };
}
/* ⟨/veille-attention⟩ */

/* ══ LA REPRISE PROPOSÉE, TROIS JOURS AVANT — 29 septembre 2026 ═══════════
   « And for renewal appointments even faster » (Yéman), maquette « La
   réservation en 30 secondes » validée. À la caisse, la Maison pose d'office
   le rendez-vous suivant (`repriseDe`). Trois jours avant, un WhatsApp le
   propose avec DEUX BOUTONS : « Je confirme » et « Un autre moment ». Le
   webhook lit la réponse (REPRISE_OK / REPRISE_AUTRE) et l'écrit sur le
   rendez-vous. Rien fait ? À faire garde la ligne : la Maison appelle.

   LE JUGE EST RECOPIÉ de `reprisesAProposer` (src/shared/reservation-
   express.ts), éprouvé par scripts/verifie-reservation-express : les deux
   changent ensemble.

   RIEN NE PART SANS LE MODÈLE : le secret WA_TEMPLATE_REPRISE nomme le
   modèle approuvé par Meta (docs/BRANCHER-ENVOIS.md). Absent, la fonction
   passe sans bruit, et les rappels de la veille continuent comme avant.
   Variables : {{1}} le prénom, {{2}} le moment, {{3}} les gestes ; deux
   réponses rapides, dans cet ordre : « Je confirme », « Un autre moment ». */
type Reprise = {
  id: string; branchId?: string; clientId: string; clientName?: string;
  date: string; time: string; status: string; serviceIds?: string[];
  repriseDe?: string; confirmeeParLaClienteLe?: string; autreMomentDemandeLe?: string;
  repriseProposeeLe?: string;
  /** LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : seule une suggestion se relance. */
  suggereLe?: string;
  /** Une place prise en ligne qui attend son oui (18 novembre 2026) : ce n'est pas une suggestion. */
  attenduJusquAu?: string;
};

const JOURS_AVANT_LA_REPRISE = 3;

const reprisesAProposer = (appts: readonly Reprise[], dansTroisJours: string): Reprise[] =>
  appts.filter((a) => a.date === dansTroisJours && a.status === 'confirmé' && !!a.clientId && !!a.suggereLe
    && !a.confirmeeParLaClienteLe && !a.autreMomentDemandeLe && !a.attenduJusquAu);

/** « mardi 14 octobre 2026 ». Recopiée de confirmation-rdv. L'ANNÉE SE DIT
    (9 octobre 2026) : la reprise proposée trois jours avant est une date
    lue par la cliente, et la copie avait gardé la forme d'avant, sans
    l'année. verifie-calendrier lit désormais toutes les fonctions. */
const jourEnClair = (iso: string): string => {
  try {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ,
    });
  } catch { return iso; }
};

async function proposeLesReprises(sb: ReturnType<typeof createClient>, salleOuverte: boolean, regles: ReglesDeLaSalle): Promise<Record<string, unknown>> {
  const MODELE = (Deno.env.get('WA_TEMPLATE_REPRISE') ?? '').trim();
  const WA_TOKEN = Deno.env.get('WA_TOKEN');
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID');
  if (!MODELE || !WA_TOKEN || !WA_PHONE_ID) return { reprises: 'sans-modele' };
  /* Ce qui va partir (5 novembre 2026) : les reprises arrêtées d'avance et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);
  /* Les numéros qui ont dit STOP (1er décembre 2026, audit A9) : sans eux, aucune relance ce passage-ci. */
  const numerosEnStop = await litLesNumerosEnStop(sb);
  if (!numerosEnStop) return { reprises: 'stop-illisible' };
  /* Le plafond, le facteur muet (3 décembre 2026, audit B11) : lu au premier besoin. */
  let envoisDeLaSemaine: EnvoiDejaParti[] | null | undefined;

  const jour = new Date(Date.now() + JOURS_AVANT_LA_REPRISE * 86_400_000).toLocaleDateString('en-CA', { timeZone: TZ });
  const { data: lignes, error } = await sb.from('appointments').select('id, branch_id, data')
    .eq('data->>date', jour).eq('data->>status', 'confirmé');
  if (error) return { reprises: 'lecture-refusee', motif: error.message.slice(0, 120) };
  const aProposer = reprisesAProposer((lignes ?? []).map((r) => r.data as Reprise), jour);
  if (aProposer.length === 0) return { reprises: 0, jour };

  /* L'idempotence, comme les rappels : seul un échec se retente. */
  const attendus = aProposer.map((a) => `rep3-${a.id}-whatsapp`);
  const { data: dejaRows } = await sb.from('envois').select('id, data').in('id', attendus);
  const deja = new Set(
    (dejaRows ?? [])
      .filter((r) => !SE_RETENTE.has((r.data as { statut?: string } | null)?.statut ?? '') || retenuParOpale(r.data as { detail?: unknown } | null))
      .map((r) => r.id as string),
  );

  const ids = [...new Set(aProposer.map((a) => a.clientId))];
  const { data: cliRows } = await sb.from('clients').select('id, data').in('id', ids);
  const fiches = new Map<string, Fiche>(
    (cliRows ?? []).map((r) => [r.id as string, { id: r.id, ...(r.data as object) } as Fiche]),
  );
  const gestesIds = [...new Set(aProposer.flatMap((a) => a.serviceIds ?? []))];
  const { data: svcRows } = gestesIds.length
    ? await sb.from('catalog_services').select('id, data').in('id', gestesIds)
    : { data: [] as { id: string; data: { name?: string } }[] };
  /* Le nom court et ses mots en clair (25 novembre 2026), comme la
     proposition de confirmation-rdv : « KLƆKLƆ™ Essentiel (lavage doux) ». */
  const nomDe = new Map<string, string>(
    ((svcRows ?? []) as { id: string; data: { name?: string; enClair?: string } }[])
      .map((r) => [r.id, nomEtEnClair(String(r.data?.name ?? '').split(' · ')[0], r.data?.enClair)]),
  );

  let parties = 0;
  for (const a of aProposer) {
    const idEnvoi = `rep3-${a.id}-whatsapp`;
    if (deja.has(idEnvoi)) continue;
    const fiche = fiches.get(a.clientId);
    const tel = numeroIntl(telDuRdv(a, fiche));
    const prenom = appelDe(fiche, a.clientName);
    const quand = `${jourEnClair(a.date)} à ${heureLisible(a.time)}`;
    const gestes = (a.serviceIds ?? []).map((id) => nomDe.get(id) ?? '').filter(Boolean).join(', ') || 'votre rituel';
    const maintenant = new Date().toISOString();
    let statut = 'échec';
    let detail: string | undefined;
    let waId = '';
    /* Ce que chaque bouton rapporte au webhook : le rendez-vous visé (REPRISE_OK / REPRISE_AUTRE). */
    const composants = composantsDeLaProposition({ appel: prenom, quand, gestes, apptId: a.id });
    /* UNE SUGGESTION SE DIT COMME UNE SUGGESTION (15 novembre 2026) : jamais « votre rendez-vous ». */
    const texteDuFil = `${texteDeLaRelance({ appel: prenom, quand, gestes })} [Je confirme] [Un autre moment]`;
    /* ARRÊTÉE D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
       partir) : écrite telle qu'elle partirait, mais « écarté » ou « périmé ». */
    if (tel) {
      const aDeposer = {
        id: idEnvoi, branchId: a.branchId, type: 'reprise-j3', canal: 'whatsapp',
        apptId: a.id, clientId: a.clientId, dateRdv: a.date, heure: a.time, statut: 'en-attente', quand: maintenant,
        ...depot(Date.now(), regles, { genre: 'whatsapp', numero: tel, modele: MODELE, parQui: 'la Maison, automatiquement', texteAuFil: texteDuFil, composants, rdvChampApres: 'repriseProposeeLe' }, prenom),
      };
      /* ELLE A DIT STOP (1er décembre 2026, audit A9) : la relance d'une
         proposition n'est pas un service ; écrite telle qu'elle partirait,
         mais « écarté », la raison dite. */
      const silence = peutOnLuiEcrire({ type: 'reprise-j3', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop });
      if (!silence.oui) {
        await sb.from('envois').upsert({ id: idEnvoi, branch_id: a.branchId ?? null, data: { ...aDeposer, ...ligneEcarteeParLeSilence(silence, maintenant) } }, { onConflict: 'id' });
        continue;
      }
      const dAvance = laPorteDAvance(aDeposer, avanceDuDepot);
      if (dAvance && dAvance.verdict !== 'repli') {
        await sb.from('envois').upsert({ id: idEnvoi, branch_id: a.branchId ?? null, data: { ...aDeposer, ...ligneRetenueDAvance(dAvance, maintenant) } }, { onConflict: 'id' });
        continue;
      }
      /* LE PLAFOND, LE FACTEUR MUET (3 décembre 2026, audit B11) : ce qui est
         parti à ce numéro ces sept jours ; au-delà d'un message par jour ou
         de trois par semaine, la relance se dépose pour le premier jour libre
         (le facteur la portera), ou s'écarte, la raison dite. Sans la
         lecture, rien n'est écrit : le passage suivant reprend. */
      if (!salleOuverte) {
        if (envoisDeLaSemaine === undefined) envoisDeLaSemaine = await litLesEnvoisDeLaSemaine(sb, Date.now());
        if (!envoisDeLaSemaine) continue;
        const recues = sollicitationsRecues(envoisDeLaSemaine, { numero: tel, fiches: [a.clientId], sauf: idEnvoi });
        const auPlafond = peutOnLuiEcrire({ type: 'reprise-j3', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop, recues, cle: cleDeLaSollicitation(aDeposer), maintenantMs: Date.now() });
        if (!auPlafond.oui) {
          await sb.from('envois').upsert({ id: idEnvoi, branch_id: a.branchId ?? null, data: { ...aDeposer, ...ligneAuPlafond(auPlafond, aDeposer, recues, Date.now()) } }, { onConflict: 'id' });
          continue;
        }
      }
    }
    /* EN SALLE : le facteur portera, et inscrira la proposition sur le rendez-vous. */
    if (salleOuverte && tel) {
      await sb.from('envois').upsert({
        id: idEnvoi,
        branch_id: a.branchId ?? null,
        data: {
          id: idEnvoi, branchId: a.branchId, type: 'reprise-j3', canal: 'whatsapp',
          apptId: a.id, clientId: a.clientId, dateRdv: a.date, heure: a.time, statut: 'en-attente', quand: maintenant,
          ...depot(Date.now(), regles, {
            genre: 'whatsapp', numero: tel, modele: MODELE, parQui: 'la Maison, automatiquement', texteAuFil: texteDuFil,
            composants, rdvChampApres: 'repriseProposeeLe',
          }, prenom),
        },
      }, { onConflict: 'id' });
      parties++;
      continue;
    }
    if (!tel) {
      statut = 'sans-numero';
    } else {
      try {
        const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: tel,
            type: 'template',
            template: {
              name: MODELE,
              language: { code: 'fr' },
              components: composants,
            },
          }),
        });
        const rep = await r.json().catch(() => ({}));
        waId = String(rep?.messages?.[0]?.id ?? '');
        if (r.ok) { statut = 'envoyé'; if (!waId) detail = 'accepté sans identifiant Meta'; }
        else detail = String(rep?.error?.message ?? `HTTP ${r.status}`);
      } catch (e) {
        detail = String(e);
      }
    }
    await sb.from('envois').upsert({
      id: idEnvoi,
      branch_id: a.branchId ?? null,
      data: {
        id: idEnvoi, branchId: a.branchId, type: 'reprise-j3', canal: 'whatsapp',
        apptId: a.id, clientId: a.clientId, dateRdv: a.date, heure: a.time, statut,
        ...(detail ? { detail: detail.slice(0, 300) } : {}),
        ...(waId ? { waMessageId: waId } : {}),
        quand: maintenant,
      },
    }, { onConflict: 'id' });
    if (statut !== 'envoyé') continue;
    parties++;
    /* Partie à ce passage : elle compte aussitôt pour la suivante du même numéro (le plafond). */
    envoisDeLaSemaine?.push({ id: idEnvoi, type: 'reprise-j3', canal: 'whatsapp', statut: 'envoyé', quand: maintenant, apptId: a.id, clientId: a.clientId, numeroCle: cleDuNumeroAEcrire(tel) });
    /* Le rendez-vous le sait : À faire dit « proposée sur WhatsApp ». */
    const ligne = (lignes ?? []).find((l) => l.id === a.id);
    if (ligne) {
      await sb.from('appointments').update({
        data: { ...(ligne.data as object), repriseProposeeLe: maintenant },
      }).eq('id', a.id);
    }
    if (waId && tel) {
      const idFil = `wa-${waId}`;
      await sb.from('messages_wa').upsert({
        id: idFil,
        branch_id: a.branchId ?? null,
        data: {
          id: idFil, waId, branchId: a.branchId, sens: 'sortant', numero: tel, clientId: a.clientId,
          texte: texteDuFil,
          type: 'text', quand: maintenant, etat: 'en-route', modele: MODELE, parQui: 'la Maison, automatiquement',
        },
      }, { onConflict: 'id' });
    }
  }
  return { reprises: parties, jour, candidates: aProposer.length };
}

/* ══ LE COMPTOIR PRÉVENU LA VEILLE — 15 novembre 2026 ═══════════════════
   Arbitrage A du rendez-vous suggéré : « La place reste tenue. Relance trois
   jours avant. La veille à 10 h, si toujours rien, le comptoir est prévenu
   pour l'appeler ou libérer la place. » Rien ne s'efface ici ; la fonction
   lit, prévient (push du personnel, des initiales et des heures), et garde
   sa marque dans `documents` : un second réveil de la même heure se tait. */
const HEURE_DU_COMPTOIR_LA_VEILLE = 10;

const initialesDuNom = (nom: unknown): string => {
  const mots = String(nom ?? '').replace(/(^|\s)(?:M\.|Mme|Mlle|Monsieur|Madame|Mademoiselle)(?=\s)/g, ' ').trim().split(/\s+/).filter(Boolean);
  return mots.length ? mots.slice(0, 2).map((m) => `${m.charAt(0).toUpperCase()}.`).join(' ') : 'Une cliente';
};

async function previensLeComptoirDesSuggestions(sb: ReturnType<typeof createClient>, urlBase: string, service: string): Promise<Record<string, unknown>> {
  const demain = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: TZ });
  const cle = `suggestions-sans-reponse:${demain}`;
  const { data: deja } = await sb.from('documents').select('key').eq('key', cle).maybeSingle();
  if (deja) return { comptoir: 'deja-prevenu', jour: demain };
  const { data: lignes, error } = await sb.from('appointments').select('id, data')
    .eq('data->>date', demain).eq('data->>status', 'confirmé');
  if (error) return { comptoir: 'lecture-refusee', motif: error.message.slice(0, 120) };
  const sans = ((lignes ?? []) as { id: string; data: Rdv & { suggereLe?: string; confirmeeParLaClienteLe?: string; attenduJusquAu?: string } }[])
    .map((l) => ({ ...l.data, id: l.id }))
    /* Une place prise en ligne qui attend son oui n'est pas une suggestion (18 novembre 2026) :
       elle se libère seule, le comptoir n'a rien à faire. */
    .filter((a) => estSuggere(a) && !a.attenduJusquAu)
    .sort((a, b) => String(a.time ?? '').localeCompare(String(b.time ?? '')));
  /* La marque d'abord : un second réveil ne prévient jamais deux fois. */
  await sb.from('documents').upsert({ key: cle, data: { jour: demain, n: sans.length, apptIds: sans.map((a) => a.id), le: new Date().toISOString() } }, { onConflict: 'key' });
  if (sans.length === 0) return { comptoir: 0, jour: demain };
  const qui = sans.map((a) => `${initialesDuNom(a.clientName)} à ${heureLisible(a.time)}`).join(', ');
  const titre = sans.length > 1 ? `${sans.length} suggestions de demain sans réponse` : 'Une suggestion de demain sans réponse';
  const corps = `${qui}. Appelez-la pour confirmer, ou libérez la place au Carnet.`;
  try {
    const r = await fetch(`${urlBase}/functions/v1/push-notify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${service}` },
      body: JSON.stringify({ mode: 'staff', title: titre, body: corps, url: '/trone/#/clients/carnet' }),
    });
    const envoyes = Number(((await r.json().catch(() => ({}))) as { sent?: number }).sent ?? 0) || 0;
    return { comptoir: sans.length, prevenus: envoyes, jour: demain };
  } catch (e) {
    return { comptoir: sans.length, prevenus: 0, motif: String(e).slice(0, 120), jour: demain };
  }
}

/* ══ LES POINTS D'ÉTAPE, SUR WHATSAPP — 17 octobre 2026 ══════════════════
   « Entre deux séances », lot 2. Une semaine après une séance honorée,
   `point_apres_seance` (« comment vont vos locks ? », Tout va bien · J'ai un
   souci) ; une semaine avant la suivante, `point_avant_seance` (« un soin,
   une coloration, une coiffure pour une occasion, ou autre chose ? »). Pour
   les seules clientes sans Ma Couronne : l'app pose déjà la question aux
   autres. Le webhook lit les réponses (POINT_BIEN, POINT_SOUCI, POINT_LISTE,
   POINT_AVANT).

   LE JUGE EST RECOPIÉ de `pointsDEtape` et `recoitLePointSurWhatsApp`
   (src/shared/entre-deux-pur.ts) ; scripts/verifie-points-d-etape confronte
   les copies aux originaux.

   RIEN NE PART SANS SON MODÈLE : WA_TEMPLATE_POINT_APRES et
   WA_TEMPLATE_POINT_AVANT nomment les modèles approuvés. Chacun se pose seul.

   LA DATE QUI JUGE EST CELLE DE LA SÉANCE, jamais une écriture : aujourd'hui
   moins sept jours, aujourd'hui plus sept jours, au fuseau du salon. Et une
   borne par passage : quarante messages au plus. */
type SeancePoint = { id: string; date: string; status: string; clientId?: string; time?: string; branchId?: string; clientName?: string; master?: string; serviceIds?: string[] };
type FichePoint = Fiche & { authUserId?: string | null; archived?: boolean; familyId?: string };

const BORNE_DES_POINTS = 40;

// ── DEBUT pointsDEtape (copie de src/shared/entre-deux-pur.ts, éprouvée par scripts/verifie-points-d-etape)
const JOURS_APRES = 7;
const JOURS_AVANT = 7;
const jourPlus = (iso: string, j: number): string => {
  const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + j); return d.toISOString().slice(0, 10);
};
const ecartJours = (a: string, b: string): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
function pointsDEtape(seances: readonly SeancePoint[], aujourdhui: string): { cle: string; type: 'apres' | 'avant'; date: string; apptId: string; seance: string }[] {
  const derniere = seances.filter((s) => s.status === 'honoré' && s.date <= aujourdhui).sort((a, b) => b.date.localeCompare(a.date))[0];
  const prochaine = seances.filter((s) => (s.status === 'confirmé' || s.status === 'en attente') && s.date > aujourdhui).sort((a, b) => a.date.localeCompare(b.date))[0];
  const out: { cle: string; type: 'apres' | 'avant'; date: string; apptId: string; seance: string }[] = [];
  if (derniere) out.push({ cle: `pe-${derniere.id}-apres`, type: 'apres', date: jourPlus(derniere.date, JOURS_APRES), apptId: derniere.id, seance: derniere.date });
  if (prochaine && (!derniere || ecartJours(derniere.date, prochaine.date) >= JOURS_APRES + JOURS_AVANT)) {
    out.push({ cle: `pe-${prochaine.id}-avant`, type: 'avant', date: jourPlus(prochaine.date, -JOURS_AVANT), apptId: prochaine.id, seance: prochaine.date });
  }
  return out;
}
function recoitLePointSurWhatsApp(c: { id: string; authUserId?: string | null; archived?: boolean; phone?: string; familyId?: string }, familles: readonly { id: string; payerClientId?: string }[]): boolean {
  if (c.authUserId || c.archived || !String(c.phone ?? '').replace(/\D/g, '')) return false;
  const fam = c.familyId ? familles.find((f) => f.id === c.familyId) : undefined;
  return !fam?.payerClientId || fam.payerClientId === c.id;
}
// ── FIN pointsDEtape

/** Un rendez-vous dont toutes les prestations sont des consultations n'est
    pas une séance de locks (21 décembre 2026) : il ne reçoit ni le point
    « Comment vont vos locks ? » une semaine après, ni celui d'avant la
    séance suivante. Une consultation suivie d'un vrai soin reste une séance. */
const nEstQueConsultation = (serviceIds: readonly string[] | undefined, estConsultation: (id: string) => boolean): boolean => {
  const ids = serviceIds ?? [];
  return ids.length > 0 && ids.every((id) => estConsultation(id));
};

async function poseLesPointsDEtape(sb: ReturnType<typeof createClient>, salleOuverte: boolean, regles: ReglesDeLaSalle): Promise<Record<string, unknown>> {
  const APRES = (Deno.env.get('WA_TEMPLATE_POINT_APRES') ?? '').trim();
  const AVANT = (Deno.env.get('WA_TEMPLATE_POINT_AVANT') ?? '').trim();
  const WA_TOKEN = Deno.env.get('WA_TOKEN');
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID');
  if ((!APRES && !AVANT) || !WA_TOKEN || !WA_PHONE_ID) return { points: 'sans-modele' };
  /* Ce qui va partir (5 novembre 2026) : les points arrêtés d'avance et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);
  /* Les numéros qui ont dit STOP (1er décembre 2026, audit A9) : sans eux, aucun point ce passage-ci. */
  const numerosEnStop = await litLesNumerosEnStop(sb);
  if (!numerosEnStop) return { points: 'stop-illisible' };
  /* Le plafond, le facteur muet (3 décembre 2026, audit B11) : lu au premier besoin. */
  let envoisDeLaSemaine: EnvoiDejaParti[] | null | undefined;

  const aujourdhui = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  /* Les séances qui ouvrent un point AUJOURD'HUI : honorées il y a sept jours,
     à venir dans sept jours. Le juge recopié tranche ensuite, tête par tête. */
  const candidates: SeancePoint[] = [];
  if (APRES) {
    const { data, error } = await sb.from('appointments').select('id, data')
      .eq('data->>date', jourPlus(aujourdhui, -JOURS_APRES)).eq('data->>status', 'honoré');
    if (error) return { points: 'lecture-refusee', motif: error.message.slice(0, 120) };
    candidates.push(...(data ?? []).map((r) => r.data as SeancePoint));
  }
  if (AVANT) {
    const { data, error } = await sb.from('appointments').select('id, data')
      .eq('data->>date', jourPlus(aujourdhui, JOURS_AVANT)).in('data->>status', ['confirmé', 'en attente']);
    if (error) return { points: 'lecture-refusee', motif: error.message.slice(0, 120) };
    candidates.push(...(data ?? []).map((r) => r.data as SeancePoint));
  }
  const ids = [...new Set(candidates.map((a) => a.clientId).filter((x): x is string => !!x))];
  if (ids.length === 0) return { points: 0, jour: aujourdhui };

  /* TOUTES leurs séances, par pages (une lecture plafonne à mille lignes) :
     « la dernière » et « la prochaine » se jugent sur l'histoire entière. */
  const seances: SeancePoint[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from('appointments').select('id, data').in('data->>clientId', ids).range(de, de + 999);
    if (error) return { points: 'lecture-refusee', motif: error.message.slice(0, 120) };
    seances.push(...(data ?? []).map((r) => r.data as SeancePoint));
    if ((data ?? []).length < 1000) break;
  }

  /* LES CONSULTATIONS NE SONT PAS DES SÉANCES DE LOCKS — 21 décembre 2026 :
     « Il ne faut jamais demander comment vont vos locks quand la personne n'a
     choisi de faire qu'une consultation. » Un rendez-vous dont toutes les
     prestations relèvent des consultations (KÒKÒ™, ÐÓTÓ™, ou un nom qui dit
     consultation ou diagnostic) est donc retiré des séances qui portent le
     point d'étape. Une consultation suivie d'un soin reste une séance. */
  const idsDeService = [...new Set(seances.flatMap((s) => s.serviceIds ?? []))];
  let servicesDeConsultation = new Set<string>();
  if (idsDeService.length > 0) {
    const { data: serviceRows, error: serviceError } = await sb.from('catalog_services').select('id, data').in('id', idsDeService);
    if (serviceError) return { points: 'services-illisibles', motif: serviceError.message.slice(0, 120) };
    servicesDeConsultation = new Set((serviceRows ?? []).filter((r) => {
      const s = r.data as { categoryId?: unknown; name?: unknown };
      const categorie = String(s.categoryId ?? '').toLowerCase();
      return categorie === 'koko' || categorie === 'doto' || /consultation|diagnostic/i.test(String(s.name ?? ''));
    }).map((r) => String(r.id)));
  }
  const estConsultation = (id: string): boolean => servicesDeConsultation.has(id);
  const seancesDeLocks = seances.filter((s) => !nEstQueConsultation(s.serviceIds, estConsultation));
  const { data: cliRows } = await sb.from('clients').select('id, data').in('id', ids);
  const fiches = new Map<string, FichePoint>((cliRows ?? []).map((r) => [r.id as string, { id: r.id, ...(r.data as object) } as FichePoint]));
  const famIds = [...new Set([...fiches.values()].map((f) => f.familyId).filter((x): x is string => !!x))];
  const { data: famRows } = famIds.length ? await sb.from('families').select('id, data').in('id', famIds) : { data: [] as { id: string; data: { payerClientId?: string } }[] };
  const familles = ((famRows ?? []) as { id: string; data: { payerClientId?: string } }[]).map((r) => ({ id: r.id, payerClientId: r.data?.payerClientId }));

  type APoser = { type: 'apres' | 'avant'; seance: SeancePoint; fiche: FichePoint };
  const aPoser: APoser[] = [];
  for (const id of ids) {
    const fiche = fiches.get(id);
    if (!fiche || !recoitLePointSurWhatsApp(fiche, familles)) continue;
    for (const p of pointsDEtape(seancesDeLocks.filter((s) => s.clientId === id), aujourdhui)) {
      if (p.date !== aujourdhui) continue;
      if ((p.type === 'apres' && !APRES) || (p.type === 'avant' && !AVANT)) continue;
      const seance = seancesDeLocks.find((s) => s.id === p.apptId);
      if (seance) aPoser.push({ type: p.type, seance, fiche });
    }
  }
  if (aPoser.length === 0) return { points: 0, jour: aujourdhui, candidates: candidates.length };

  /* L'idempotence, comme les reprises : seul un échec se retente. */
  const idDe = (p: APoser) => `pe-${p.seance.id}-${p.type}-whatsapp`;
  const { data: dejaRows } = await sb.from('envois').select('id, data').in('id', aPoser.map(idDe));
  const deja = new Set(
    (dejaRows ?? [])
      .filter((r) => !SE_RETENTE.has((r.data as { statut?: string } | null)?.statut ?? '') || retenuParOpale(r.data as { detail?: unknown } | null))
      .map((r) => r.id as string),
  );

  let parties = 0;
  let bornee = false;
  for (const p of aPoser) {
    const idEnvoi = idDe(p);
    if (deja.has(idEnvoi)) continue;
    if (parties >= BORNE_DES_POINTS) { bornee = true; break; }
    const a = p.seance;
    const fiche = p.fiche;
    const tel = numeroIntl(fiche.phone);
    const prenom = appelDe(fiche, a.clientName);
    const jour = jourEnClair(a.date);
    const modele = p.type === 'apres' ? APRES : AVANT;
    const maintenant = new Date().toISOString();
    let statut = 'échec';
    let detail: string | undefined;
    let waId = '';
    /* Ce que chaque bouton rapporte au webhook : la séance visée et le geste. */
    const composants = p.type === 'apres'
      ? [
        { type: 'body', parameters: [{ type: 'text', text: prenom }, { type: 'text', text: jour }] },
        { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `POINT_BIEN:${a.id}` }] },
        { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `POINT_SOUCI:${a.id}` }] },
      ]
      : [
        { type: 'body', parameters: [{ type: 'text', text: prenom }, { type: 'text', text: jour }] },
        { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `POINT_AVANT:${a.id}:soin` }] },
        { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: `POINT_AVANT:${a.id}:coloration` }] },
        { type: 'button', sub_type: 'quick_reply', index: '2', parameters: [{ type: 'payload', payload: `POINT_AVANT:${a.id}:coiffure` }] },
        { type: 'button', sub_type: 'quick_reply', index: '3', parameters: [{ type: 'payload', payload: `POINT_AVANT:${a.id}:autre` }] },
      ];
    const texteDuFil = p.type === 'apres'
      ? `Bonjour ${prenom}, une semaine après votre séance du ${jour}, comment vont vos locks ? [Tout va bien] [J'ai un souci]`
      : `Bonjour ${prenom}, votre prochaine séance est le ${jour}. Un soin, une coloration, une coiffure pour une occasion, ou autre chose ? [Un soin] [Une coloration] [Une coiffure spéciale] [Autre chose]`;
    /* LE POINT D'APRÈS NE NOMME PAS SA SÉANCE COMME RENDEZ-VOUS : le facteur
       jugerait « l'heure du rendez-vous est passée » et le jetterait. Elle
       voyage sous `seanceId`. Celui d'avant garde son rendez-vous : déplacé
       ou annulé pendant l'attente, il ne part plus. */
    const rdvDuPoint = p.type === 'avant' ? { apptId: a.id, heure: a.time } : { apptId: '' };
    /* ARRÊTÉ D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
       partir) : écrit tel qu'il partirait, mais « écarté » ou « périmé ». */
    if (tel) {
      const aDeposer = {
        id: idEnvoi, branchId: a.branchId, type: `point-${p.type}`, canal: 'whatsapp', ...rdvDuPoint, seanceId: a.id,
        clientId: fiche.id, dateRdv: a.date, statut: 'en-attente', quand: maintenant,
        ...depot(Date.now(), regles, { genre: 'whatsapp', numero: tel, modele, parQui: 'la Maison, automatiquement', texteAuFil: texteDuFil, composants }, prenom),
      };
      /* ELLE A DIT STOP (1er décembre 2026, audit A9) : le point d'après
         séance n'est pas un service (celui d'avant, lié à son rendez-vous,
         en est un) ; écrit tel qu'il partirait, mais « écarté ». */
      const silence = peutOnLuiEcrire({ type: `point-${p.type}`, canal: 'whatsapp', fiche, numero: tel, numerosEnStop });
      if (!silence.oui) {
        await sb.from('envois').upsert({ id: idEnvoi, branch_id: a.branchId ?? null, data: { ...aDeposer, ...ligneEcarteeParLeSilence(silence, maintenant) } }, { onConflict: 'id' });
        continue;
      }
      const dAvance = laPorteDAvance(aDeposer, avanceDuDepot);
      if (dAvance && dAvance.verdict !== 'repli') {
        await sb.from('envois').upsert({ id: idEnvoi, branch_id: a.branchId ?? null, data: { ...aDeposer, ...ligneRetenueDAvance(dAvance, maintenant) } }, { onConflict: 'id' });
        continue;
      }
      /* LE PLAFOND, LE FACTEUR MUET (3 décembre 2026, audit B11) : le point
         d'après séance (une sollicitation ; celui d'avant est un service)
         relit ce qui est parti à ce numéro ces sept jours ; au-delà, il se
         dépose pour le premier jour libre, ou s'écarte, la raison dite. */
      if (!salleOuverte && natureDuMessage(`point-${p.type}`) !== 'service') {
        if (envoisDeLaSemaine === undefined) envoisDeLaSemaine = await litLesEnvoisDeLaSemaine(sb, Date.now());
        if (!envoisDeLaSemaine) continue;
        const recues = sollicitationsRecues(envoisDeLaSemaine, { numero: tel, fiches: [fiche.id], sauf: idEnvoi });
        const auPlafond = peutOnLuiEcrire({ type: `point-${p.type}`, canal: 'whatsapp', fiche, numero: tel, numerosEnStop, recues, cle: cleDeLaSollicitation(aDeposer), maintenantMs: Date.now() });
        if (!auPlafond.oui) {
          await sb.from('envois').upsert({ id: idEnvoi, branch_id: a.branchId ?? null, data: { ...aDeposer, ...ligneAuPlafond(auPlafond, aDeposer, recues, Date.now()) } }, { onConflict: 'id' });
          continue;
        }
      }
    }
    /* EN SALLE : le facteur portera. */
    if (salleOuverte && tel) {
      await sb.from('envois').upsert({
        id: idEnvoi,
        branch_id: a.branchId ?? null,
        data: {
          id: idEnvoi, branchId: a.branchId, type: `point-${p.type}`, canal: 'whatsapp', ...rdvDuPoint, seanceId: a.id,
          clientId: fiche.id, dateRdv: a.date, statut: 'en-attente', quand: maintenant,
          ...depot(Date.now(), regles, {
            genre: 'whatsapp', numero: tel, modele, parQui: 'la Maison, automatiquement', texteAuFil: texteDuFil, composants,
          }, prenom),
        },
      }, { onConflict: 'id' });
      parties++;
      continue;
    }
    if (!tel) {
      statut = 'sans-numero';
    } else {
      try {
        const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
          body: JSON.stringify({
            messaging_product: 'whatsapp', to: tel, type: 'template',
            template: { name: modele, language: { code: 'fr' }, components: composants },
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const rep = await r.json().catch(() => ({}));
        waId = String(rep?.messages?.[0]?.id ?? '');
        if (r.ok) { statut = 'envoyé'; if (!waId) detail = 'accepté sans identifiant Meta'; }
        else detail = String(rep?.error?.message ?? `HTTP ${r.status}`);
      } catch (e) {
        detail = String(e);
      }
    }
    await sb.from('envois').upsert({
      id: idEnvoi,
      branch_id: a.branchId ?? null,
      data: {
        id: idEnvoi, branchId: a.branchId, type: `point-${p.type}`, canal: 'whatsapp', ...rdvDuPoint, seanceId: a.id,
        clientId: fiche.id, dateRdv: a.date, statut,
        ...(detail ? { detail: detail.slice(0, 300) } : {}),
        ...(waId ? { waMessageId: waId } : {}),
        quand: maintenant,
      },
    }, { onConflict: 'id' });
    if (statut !== 'envoyé') continue;
    parties++;
    /* Parti à ce passage : il compte aussitôt pour le suivant du même numéro (le plafond). */
    envoisDeLaSemaine?.push({ id: idEnvoi, type: `point-${p.type}`, canal: 'whatsapp', statut: 'envoyé', quand: maintenant, seanceId: a.id, clientId: fiche.id, numeroCle: cleDuNumeroAEcrire(tel) });
    if (waId && tel) {
      const idFil = `wa-${waId}`;
      await sb.from('messages_wa').upsert({
        id: idFil,
        branch_id: a.branchId ?? null,
        data: {
          id: idFil, waId, branchId: a.branchId, sens: 'sortant', numero: tel, clientId: fiche.id,
          texte: texteDuFil,
          type: 'text', quand: maintenant, etat: 'en-route', modele, parQui: 'la Maison, automatiquement',
        },
      }, { onConflict: 'id' });
    }
  }
  return { points: parties, jour: aujourdhui, aPoser: aPoser.length, ...(bornee ? { borne: BORNE_DES_POINTS } : {}) };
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

Deno.serve(async (req) => {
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

  /* Seul le cron (armé de la clé service) a le droit de réveiller l'envoi :
     cette fonction lit des téléphones et écrit au journal. */
  const cleRecue = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!service || !memeCle(cleRecue, service)) {
    /* Les longueurs vont AU JOURNAL, plus dans la réponse (17 novembre 2026). */
    noteLeRefus('rappels-j1', service, cleRecue);
    return new Response(JSON.stringify({ erreur: 'réservé au cron' }), { status: 401 });
  }

  const sb = createClient(urlBase, service);

  /* ── L'heure du passage : réveillée chaque heure, elle ne passe qu'aux
     heures choisies au Trône. Aux autres, elle le dit et s'arrête. ── */
  const { data: reglage } = await sb.from('documents').select('data').eq('key', 'mnd_auto_config').maybeSingle();
  const heures = heuresDesRappels(reglage?.data as { rappelPremier?: unknown; rappelSecond?: unknown } | undefined);
  const heureDeCePassage = Math.floor(heureDuSalon(Date.now()));
  /* ══ LA VEILLE À 10 H, LE COMPTOIR — 15 novembre 2026 (le rendez-vous
     suggéré, arbitrage A) : les suggestions de demain restées sans réponse
     ne s'effacent jamais seules ; le comptoir les apprend, pour l'appeler ou
     libérer la place. Une fois par jour (`documents`, clé
     `suggestions-sans-reponse:<demain>`), des initiales et des heures. */
  const comptoir = heureDeCePassage === HEURE_DU_COMPTOIR_LA_VEILLE
    ? await previensLeComptoirDesSuggestions(sb, urlBase, service).catch((e) => ({ comptoir: 'echec', motif: String(e).slice(0, 120) }))
    : null;
  const passage = passageDeLHeure(heureDeCePassage, heures);
  if (!passage) {
    return new Response(JSON.stringify({ version: VERSION, passage: null, heure: heureDeCePassage, heures, ...(comptoir ?? {}) }), { status: 200 });
  }

  /* ── Demain, au fuseau du salon ─────────────────────────────────── */
  const demain = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: TZ });

  /* ── La voix de la Maison (son nom) ──────────────────────────────
     L'itinéraire vivait ici pour le push ; il est parti avec lui, au job
     horaire, qui le lit de son côté. */
  const { data: docs } = await sb.from('documents').select('key, data')
    .in('key', ['mnd_house_identity', 'mnd_auto_config', 'mnd_facteur']);
  const nomMaison: string =
    (docs?.find((d) => d.key === 'mnd_house_identity')?.data?.nom ?? '').trim() || 'Maison MND';

  /* ── Les reprises de dans trois jours, d'abord : elles ne dépendent pas
     des rendez-vous de demain, et un soir sans rappel ne doit pas les taire. */
  /* LA SALLE EST OUVERTE si le facteur a donné signe de vie dans les cinq minutes. */
  const regles = reglesDepuis(docs?.find((d) => d.key === 'mnd_auto_config')?.data as Record<string, unknown> | undefined);
  const salleOuverte = facteurVivant((docs?.find((d) => d.key === 'mnd_facteur')?.data as { vuLe?: string } | undefined)?.vuLe, Date.now());

  const reprises = await proposeLesReprises(sb, salleOuverte, regles).catch((e) => ({ reprises: 'echec', motif: String(e).slice(0, 120) }));
  /* Les points d'étape d'Entre deux séances (17 octobre 2026) : ils ne
     dépendent pas non plus des rendez-vous de demain. */
  const points = await poseLesPointsDEtape(sb, salleOuverte, regles).catch((e) => ({ points: 'echec', motifPoints: String(e).slice(0, 120) }));

  /* ══ LE PASSAGE DU SOIR ET LES HEURES CALMES — 10 octobre 2026 (revue de nuit) ══
     Le second passage tourne à 21 h. Déposé à cette heure, un rappel attend la
     fin des heures calmes (8 h), c'est-à-dire LE MATIN DU RENDEZ-VOUS, et le
     facteur le déclare alors « trop tard pour un rappel de la veille » : salle
     ouverte, aucun rappel du soir ne partait plus. La règle de la Maison est
     que rien ne part la nuit ; on ne la contourne pas. On ne dépose donc pas
     ce qui partirait le jour même : le journal le dit « pas envoyé », avec son
     motif, pour que la Maison voie la cliente à appeler. Envoyer quand même à
     21 h serait une règle nouvelle, qui revient à la direction. */
  const partiraitLeJourMeme = salleOuverte
    && new Date(heureDeDepart(Date.now(), regles).partA + DECALAGE_DU_SALON_H * 3_600_000).toISOString().slice(0, 10) >= demain;

  /* ── Les rendez-vous de demain, non annulés ─────────────────────── */
  const { data: apptRows, error: errA } = await sb.from('appointments')
    .select('id, branch_id, data')
    .eq('data->>date', demain)
    .neq('data->>status', 'annulé');
  if (errA) return new Response(JSON.stringify({ erreur: errA.message }), { status: 500 });

  const tousDemain: Rdv[] = (apptRows ?? []).map((r) => r.data as Rdv);
  /* Elle a déjà confirmé sa venue (« Oui, je viens » à J-2) : rien de plus la veille. */
  const rdvs: Rdv[] = tousDemain.filter((a) => !rappelDeLaVeilleSeTait(a));
  const confirmeesTues = tousDemain.length - rdvs.length;
  if (rdvs.length === 0) {
    return new Response(JSON.stringify({ version: VERSION, jour: demain, rdv: 0, confirmeesTues, ...reprises, ...points }), { status: 200 });
  }

  /* ── Les fiches (nom + téléphone), en une lecture ───────────────── */
  const ids = [...new Set(rdvs.map((a) => a.clientId).filter(Boolean))];
  const { data: cliRows } = await sb.from('clients').select('id, data').in('id', ids);
  const fiches = new Map<string, Fiche>(
    (cliRows ?? []).map((r) => [r.id as string, { id: r.id, ...(r.data as object) } as Fiche]),
  );

  /* ── L'ATTENTION DE LA VEILLE (8 novembre 2026) : les paniers validés des
     séances de formule de demain, lus seulement si le modèle est posé. Sans
     secret, aucune lecture de plus et le rappel d'hier part tel quel. ── */
  const MODELE_ATTENTION = (Deno.env.get('WA_TEMPLATE_RAPPEL_ATTENTION') ?? '').trim();
  let attendues = new Set<string>();
  if (MODELE_ATTENTION) {
    const { data: paniers } = await sb.from('attention_paniers').select('id, data').in('id', rdvs.map((a) => a.id));
    attendues = attentionsAttendues(rdvs, ((paniers ?? []) as { id: string; data: PanierDeLaVeille }[]).map((p) => ({ ...(p.data ?? {}), id: p.id })));
  }

  /* ── Le journal du jour — l'idempotence ─────────────────────────── */
  /* ══ UN RATÉ SE RETENTE, UN ENVOI RÉUSSI JAMAIS — 11 septembre 2026 ══
     Le journal servait de verrou SANS REGARDER LE VERDICT : une tentative
     échouée bloquait le rappel pour toujours, exactement comme un envoi
     réussi. Vu le soir où les modèles étaient encore en revue — les trois
     clientes du lendemain seraient restées sans WhatsApp alors que
     l'approbation allait tomber dans la nuit. Une coupure réseau d'un soir
     aurait fait le même dégât, en silence.

     Seuls les verdicts DÉFINITIFS verrouillent : « envoyé » (c'est parti,
     le refaire écrirait deux fois à la même tête) et « sans-abonnement »
     (elle n'a pas l'appli, réessayer chaque heure ne la lui installera
     pas). Un « échec » laisse la porte ouverte, et c'est tout le sens du
     SECOND PASSAGE DU SOIR ajouté le 11 septembre : le premier tourne en
     fin d'après-midi, le second en fin de soirée, et il rattrape à la fois
     les rendez-vous posés dans l'intervalle et les envois qui ont cassé.
     DEUX PASSAGES NE FONT PAS UNE RAFALE : un envoi réussi et un
     « sans-abonnement » verrouillent définitivement, donc personne ne
     reçoit deux fois le même message, et un canal en panne est retenté
     deux fois par jour, pas davantage. */
  const { data: dejaRows } = await sb.from('envois').select('id, data').eq('data->>dateRdv', demain);
  const deja = new Set(
    (dejaRows ?? [])
      .filter((r) => !SE_RETENTE.has((r.data as { statut?: string } | null)?.statut ?? '') || retenuParOpale(r.data as { detail?: unknown } | null))
      .map((r) => r.id as string),
  );
  /* UNE TÊTE NOMMÉE PAR LE RAPPEL DE SON FOYER EST RAPPELÉE (4 novembre
     2026). Le rappel d'un foyer vit sous la ligne de sa première tête et
     nomme les autres (`apptIds`) : une tête nommée par une ligne qui
     verrouille (partie, déposée, retenue par une main ou par Opale) compte
     comme posée, sur ce canal. Un rappel retenu par Opale ne se redépose
     donc pour aucune des têtes qu'il nommait. */
  const verrouille = (d: { statut?: string; detail?: unknown }): boolean => !SE_RETENTE.has(d.statut ?? '') || retenuParOpale(d);
  for (const canal of ['whatsapp', 'sms']) {
    const lignesDuJour = ((dejaRows ?? []) as { data: { type?: string; canal?: string; apptId?: string; apptIds?: unknown; statut?: string; detail?: unknown } }[]).map((r) => r.data);
    for (const id of tetesCouvertes(lignesDuJour, { type: 'rappel-j1', canal, verrouille })) deja.add(`env-${id}-${canal}`);
  }

  /* Ce qui va partir (5 novembre 2026) : les rappels arrêtés d'avance (le SMS
     avec le WhatsApp, une seule clé) et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);

  /* ── Les canaux configurés ──────────────────────────────────────── */
  const WA_TOKEN = Deno.env.get('WA_TOKEN');
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID');
  const WA_TEMPLATE = Deno.env.get('WA_TEMPLATE') ?? 'rappel_rdv';
  const SMS_SID = Deno.env.get('SMS_TWILIO_SID');
  const SMS_TOKEN = Deno.env.get('SMS_TWILIO_TOKEN');
  const SMS_FROM = Deno.env.get('SMS_FROM');

  /* ══ UN RAPPEL DÉJÀ REMIS NE REPART JAMAIS — 2 novembre 2026 ══════════
     Ce soir-là, une cliente a reçu deux fois « votre rendez-vous est demain
     à 17 h 30 », au premier passage puis au second : sa ligne du journal
     avait été remise en « échec » entre les deux (une copie ancienne de la
     ligne, réécrite par un poste), et le second passage l'a retentée,
     comme il retente tout échec. Le journal des envois ne suffit donc pas :
     on relit aussi le fil. Un rappel au même numéro, au même texte, depuis
     vingt heures, que WhatsApp n'a pas dit « non remis », ne repart pas,
     quel que soit l'état de sa ligne.

     SANS EXIGER LE MÊME TEXTE — 4 novembre 2026 (la porte d'Opale). Le
     numéro se compare par sa clé (229 et huit chiffres : Meta et la fiche ne
     l'écrivent pas pareil), et le même modèle depuis vingt heures suffit
     pour la même fiche, même si le texte a changé entre deux passages (la
     civilité corrigée, l'heure dite autrement, un second rendez-vous). Pour
     une autre fiche au même numéro, le texte décide, civilités ôtées : deux
     enfants d'un même parent reçoivent chacun leur rappel.

     SAUF S'ILS SONT DU MÊME FOYER (4 novembre 2026). Deux enfants du même
     foyer (`foyerId`), le même jour, au même numéro, sont nommés par UN
     rappel ; son message au fil dit chaque fiche qu'il nomme (`clientIds`),
     et chacune compte comme rappelée. Hors d'un foyer, rien ne change. */
  const depuisVingtHeures = new Date(Date.now() - 20 * 3_600_000).toISOString();
  const { data: dejaAuFil } = await sb.from('messages_wa').select('data')
    .eq('data->>modele', WA_TEMPLATE).eq('data->>sens', 'sortant').gte('data->>quand', depuisVingtHeures).limit(1000);
  /* Le rappel avec l'attention (8 novembre 2026) est un autre modèle : le fil
     se relit aussi sous son nom, pour la même garde. */
  const { data: dejaAuFilAttention } = MODELE_ATTENTION
    ? await sb.from('messages_wa').select('data')
      .eq('data->>modele', MODELE_ATTENTION).eq('data->>sens', 'sortant').gte('data->>quand', depuisVingtHeures).limit(1000)
    : { data: [] as { data?: Record<string, unknown> }[] };
  const dejaRemis = new Set(([...(dejaAuFil ?? []), ...(dejaAuFilAttention ?? [])] as { data?: { numero?: string; texte?: string; etat?: string; clientId?: string; clientIds?: unknown } }[])
    .filter((r) => r.data?.etat !== 'non-remis')
    .filter((r) => !!cleDuNumero(r.data?.numero))
    .flatMap((r) => [
      ...(r.data?.clientId ? [`${cleDuNumero(r.data?.numero)}|tete|${r.data.clientId}`] : []),
      ...fichesNommees({ clientIds: r.data?.clientIds }).map((c) => `${cleDuNumero(r.data?.numero)}|tete|${c}`),
      ...(r.data?.texte ? [`${cleDuNumero(r.data?.numero)}|texte|${texteSansCivilite(r.data.texte)}`] : []),
    ]));
  let dejaRemisTus = 0;

  const aInserer: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
  /* ══ L'IDENTIFIANT META SE GARDE — 11 septembre 2026 ═══════════════
     Le journal écrivait « envoyé » dès que Meta ACCEPTAIT la requête, et
     s'arrêtait là : un message jamais remis se lisait comme parti. Meta
     rappelle pourtant, minutes plus tard, ce qu'il est devenu — mais son
     accusé ne porte que l'identifiant DU MESSAGE, et nous ne le gardions
     nulle part. Impossible de rapprocher, donc impossible de savoir.
     `waMessageId` est le fil qui relie l'envoi à son accusé. */
  /* LE FOYER : ce que la ligne d'un foyer porte en plus (`foyerId`,
     `apptIds`, `clientIds`), rangé sous l'identifiant de sa ligne. */
  const champsParLigne = new Map<string, Record<string, unknown>>();
  const consigne = (canal: string, a: Rdv, statut: string, detail?: string, waMessageId?: string, plus?: Record<string, unknown>) => {
    aInserer.push({
      id: `env-${a.id}-${canal}`,
      branch_id: a.branchId ?? null,
      data: {
        id: `env-${a.id}-${canal}`, branchId: a.branchId, type: 'rappel-j1', canal,
        apptId: a.id, clientId: a.clientId, dateRdv: a.date, heure: a.time,
        statut, ...(detail ? { detail: detail.slice(0, 300) } : {}),
        ...(waMessageId ? { waMessageId } : {}),
        quand: new Date().toISOString(),
        ...(champsParLigne.get(`env-${a.id}-${canal}`) ?? {}),
        ...(plus ?? {}),
      },
    });
  };

  /* ══ LE RAPPEL PARAÎT DANS LE FIL — 11 septembre 2026 ══════════════
     Sans cela, on répondrait à côté : une cliente écrit « je peux décaler ? »
     et le maître ne voit pas qu'un rappel est parti vers elle une heure plus
     tôt. Le fil doit porter TOUT ce qui s'est dit, y compris ce que la Maison
     a écrit toute seule. Identifiant déduit de celui de Meta, pour que
     l'accusé du webhook retrouve sa ligne. Le rappel d'un foyer y dit chaque
     fiche qu'il nomme (`clientIds`, 4 novembre 2026). */
  const auFil: { id: string; branch_id: string | null; data: Record<string, unknown> }[] = [];
  const consigneAuFil = (a: Rdv, numero: string, waId: string, texte: string, modele: string) => {
    const id = `wa-${waId}`;
    const duFoyer = champsParLigne.get(`env-${a.id}-whatsapp`)?.clientIds;
    auFil.push({
      id,
      branch_id: a.branchId ?? null,
      data: {
        id, waId, branchId: a.branchId, sens: 'sortant', numero, clientId: a.clientId,
        ...(Array.isArray(duFoyer) ? { clientIds: duFoyer } : {}),
        texte, type: 'text', quand: new Date().toISOString(), etat: 'en-route',
        modele, parQui: 'la Maison, automatiquement',
      },
    });
  };

  let nWa = 0, nSms = 0, nDeposes = 0, foyersReunis = 0, nAttentions = 0;

  /* ① LES TÊTES À RAPPELER, une à une : la garde du fil d'abord. */
  type TeteDuRappel = Rdv & { numero: string | null; appel: string; prenomSeul: string };
  const aRappeler: TeteDuRappel[] = [];
  for (const a of rdvs) {
    const fiche = fiches.get(a.clientId);
    const prenom = appelDe(fiche, a.clientName);

    /* ② WHATSAPP — seulement si la Maison a posé ses clés Meta.
       Le modèle approuvé attend deux variables : {{1}} le prénom,
       {{2}} l'heure (voir docs/BRANCHER-ENVOIS.md). */
    const tel = numeroIntl(telDuRdv(a, fiche));
    if (tel && (dejaRemis.has(`${cleDuNumero(tel)}|tete|${a.clientId}`)
      || dejaRemis.has(`${cleDuNumero(tel)}|texte|${texteSansCivilite(`${prenom}, votre rendez-vous est demain à ${heureLisible(a.time)}.`)}`))) { dejaRemisTus++; continue; }
    aRappeler.push({ ...a, numero: tel, appel: prenom, prenomSeul: prenomDeLaTete(fiche?.name ?? a.clientName, fiche?.prenomUsage) });
  }

  /* ② PAR FOYER, UN SEUL RAPPEL (4 novembre 2026). Les têtes d'un même
     foyer, demain, au même numéro, ne font qu'un message : la plus tôt le
     porte, à son heure, et il les nomme toutes (« Jade et Faith »). Sur
     chaque canal, seules les têtes que rien ne couvre encore sont nommées.
     Une tête seule part comme avant, avec sa civilité. */
  for (const foyer of foyersAPrevenir(aRappeler)) {
    const surLeCanal = (canal: string): FoyerAPrevenir<TeteDuRappel> | null => {
      const tetes = foyer.tetes.filter((t) => !deja.has(`env-${t.id}-${canal}`));
      if (tetes.length === 0) return null;
      const f = { cle: foyer.cle, porteur: tetes[0], tetes };
      champsParLigne.set(`env-${f.porteur.id}-${canal}`, champsDuFoyer(f));
      return f;
    };
    const fWa = surLeCanal('whatsapp');
    const fSms = surLeCanal('sms');
    if ((fWa?.tetes.length ?? 0) > 1 || (fSms?.tetes.length ?? 0) > 1) foyersReunis++;
    const motif = 'heures calmes : déposé ce soir, il partirait le jour même du rendez-vous';

    if (fWa) {
      const a = fWa.porteur;
      const prenom = appelDuFoyer(fWa, (t) => t.appel, (t) => t.prenomSeul);
      const tel = a.numero;
      /* L'ATTENTION DE LA VEILLE (8 novembre 2026), POUR LA SALLE D'ATTENTE
         SEULEMENT : le modèle et les mots choisis par la règle recopiée ;
         sans modèle posé ou sans panier validé pour chaque tête nommée,
         c'est le rappel d'hier, mot pour mot. Avec l'attention, le rappel
         d'hier voyage en repli (Meta refuse le neuf, ou il est en pause : le
         facteur fait partir l'ancien). La ligne dit son genre
         (« veille-attention ») pour « Ce qui va partir ». L'envoi direct
         d'en dessous (le facteur muet depuis cinq minutes, la règle du
         2 octobre 2026) ne connaît pas l'attention : il part comme avant,
         et rien de ce lot ne quitte la salle d'attente (11 novembre 2026). */
      const rappel = rappelDeLaVeille({
        modeleDuRappel: WA_TEMPLATE, modeleAttention: MODELE_ATTENTION, appel: prenom, heure: heureLisible(a.time),
        tetes: fWa.tetes.map((t) => t.id), attendues,
      });
      const ditSonGenre = () => {
        if (rappel.genre) champsParLigne.set(`env-${a.id}-whatsapp`, { ...(champsParLigne.get(`env-${a.id}-whatsapp`) ?? {}), genre: rappel.genre });
      };
      /* ARRÊTÉ D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
         partir) : consigné tel qu'il partirait, mais « écarté » ou « périmé ».
         Le colis jugé est celui que la salle recevrait (11 novembre 2026). */
      const colisDuRappel = {
        genre: 'whatsapp', numero: tel ?? '', modele: rappel.modele, parQui: 'la Maison, automatiquement',
        texteAuFil: rappel.texteAuFil,
        composants: rappel.composants,
        ...(rappel.repli ? { repli: rappel.repli } : {}),
      };
      const dAvanceWa = !partiraitLeJourMeme && WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`env-${a.id}-whatsapp`)
        ? laPorteDAvance({ id: `env-${a.id}-whatsapp`, type: 'rappel-j1', apptId: a.id, colis: colisDuRappel }, avanceDuDepot) : null;
      if (dAvanceWa && dAvanceWa.verdict !== 'repli') {
        const retenue = ligneRetenueDAvance(dAvanceWa, new Date().toISOString()) ?? {};
        ditSonGenre();
        consigne('whatsapp', a, String(retenue.statut), String(retenue.detail ?? ''), undefined, { ...depot(Date.now(), regles, colisDuRappel, prenom), ...retenue });
      } else if (partiraitLeJourMeme) {
        if (WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`env-${a.id}-whatsapp`)) consigne('whatsapp', a, 'périmé', motif);
      } else if (salleOuverte && WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`env-${a.id}-whatsapp`)) {
        ditSonGenre();
        consigne('whatsapp', a, 'en-attente', undefined, undefined, depot(Date.now(), regles, colisDuRappel, prenom));
        nDeposes++;
        if (rappel.attention) nAttentions++;
      } else if (WA_TOKEN && WA_PHONE_ID && tel && !deja.has(`env-${a.id}-whatsapp`)) {
        /* LE FACTEUR SE TAIT : LA MÊME GARDE QUE LA SALLE (1er décembre 2026,
           audit A9). La porte de l'écriture d'abord (le rappel est un service :
           un STOP ne le tait pas, la question se pose quand même), puis la clé
           du rappel de la veille au fil, LA MÊME que le facteur prend avant de
           parler : le premier qui la prend parle, l'autre se tait. Un rappel
           par rendez-vous et par jour, une seule fois, quel que soit le chemin :
           le double du 2 novembre 2026 (une ligne rendue « échec » alors que
           Meta avait dit oui, puis retentée) ne peut plus revenir. Parti, la
           clé devient le message du fil ; refusé par Meta, elle est rendue ;
           Meta muet, elle reste prise (au plus une fois) et la ligne le dit. */
        const texteDuRappel = `${prenom}, votre rendez-vous est demain à ${heureLisible(a.time)}.`;
        const ecrire = peutOnLuiEcrire({ type: 'rappel-j1', canal: 'whatsapp', fiche: fiches.get(a.clientId) ?? null, numero: tel });
        const cle = ecrire.oui ? await reserveLeRappelDeLaVeille(sb, {
          apptId: a.id, dateRdv: a.date, branchId: a.branchId, numero: tel, clientId: a.clientId,
          clientIds: champsParLigne.get(`env-${a.id}-whatsapp`)?.clientIds, texte: texteDuRappel, modele: WA_TEMPLATE,
          parQui: 'la Maison, automatiquement', maintenantIso: new Date().toISOString(),
        }) : null;
        if (!ecrire.oui) {
          consigne('whatsapp', a, 'écarté', undefined, undefined, ligneEcarteeParLeSilence(ecrire, new Date().toISOString()));
        } else if (!cle || 'panne' in cle) {
          consigne('whatsapp', a, 'échec', cle && 'panne' in cle ? cle.panne : 'la clé du rappel n’a pas pu être prise');
        } else if ('refus' in cle) {
          consigne('whatsapp', a, 'périmé', `retenu par Opale : ${cle.refus}`);
        } else {
          try {
            const r = await fetch(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: tel,
                type: 'template',
                template: {
                  name: WA_TEMPLATE,
                  language: { code: 'fr' },
                  components: [{
                    type: 'body',
                    parameters: [{ type: 'text', text: prenom }, { type: 'text', text: heureLisible(a.time) }],
                  }],
                },
              }),
            });
            const rep = await r.json().catch(() => ({}));
            const waId = String(rep?.messages?.[0]?.id ?? '');
            if (r.ok) {
              /* La clé devient le message du fil. ACCEPTÉ SANS IDENTIFIANT : Meta
                 a dit oui mais ne nomme pas le message ; on ne saura jamais ce
                 qu'il devient, et le journal le dit. */
              await sb.from('messages_wa').update({ data: { ...cle.data, ...(waId ? { waId } : {}) } }).eq('id', cle.id);
              consigne('whatsapp', a, 'envoyé', waId ? undefined : 'accepté sans identifiant Meta', waId || undefined);
              nWa++;
            } else {
              const motifMeta = String(rep?.error?.message ?? `HTTP ${r.status}`);
              await sb.from('messages_wa').update({ data: { ...cle.data, etat: 'non-remis', detail: motifMeta.slice(0, 300) } }).eq('id', cle.id);
              consigne('whatsapp', a, 'échec', motifMeta);
            }
          } catch (e) {
            consigne('whatsapp', a, 'échec', `${MARQUE_DE_L_INCERTAIN} : ${String(e)}`);
          }
        }
      }
    }

    /* ③ SMS — seulement si la Maison a posé ses clés (forme Twilio ;
       autre fournisseur = adapter ce bloc, le reste ne bouge pas). Le SMS
       d'un foyer nomme ses têtes, sans genre (« le rendez-vous de Jade et
       Faith ») ; celui d'une tête seule ne change pas. */
    if (fSms) {
      const a = fSms.porteur;
      const tel = a.numero;
      const noms = appelDuFoyer(fSms, () => '', (t) => t.prenomSeul);
      const texteDuSms = noms
        ? `${nomMaison}, rappel : le rendez-vous de ${noms} est demain à ${heureLisible(a.time)}. Merci de nous prévenir en cas d'empêchement.`
        : `${nomMaison}, rappel : votre rendez-vous est demain à ${heureLisible(a.time)}. Merci de nous prévenir en cas d'empêchement.`;
      const dAvanceSms = !partiraitLeJourMeme && SMS_SID && SMS_TOKEN && SMS_FROM && tel && !deja.has(`env-${a.id}-sms`)
        ? laPorteDAvance({ id: `env-${a.id}-sms`, type: 'rappel-j1', apptId: a.id, colis: { genre: 'sms' } }, avanceDuDepot) : null;
      if (dAvanceSms && dAvanceSms.verdict !== 'repli') {
        const retenue = ligneRetenueDAvance(dAvanceSms, new Date().toISOString()) ?? {};
        consigne('sms', a, String(retenue.statut), String(retenue.detail ?? ''), undefined, retenue);
      } else if (partiraitLeJourMeme) {
        if (SMS_SID && SMS_TOKEN && SMS_FROM && tel && !deja.has(`env-${a.id}-sms`)) consigne('sms', a, 'périmé', motif);
      } else if (salleOuverte && SMS_SID && SMS_TOKEN && SMS_FROM && tel && !deja.has(`env-${a.id}-sms`)) {
        consigne('sms', a, 'en-attente', undefined, undefined, depot(Date.now(), regles, {
          genre: 'sms', numero: tel,
          texte: texteDuSms,
        }, appelDuFoyer(fSms, (t) => t.appel, (t) => t.prenomSeul)));
        nDeposes++;
      } else if (SMS_SID && SMS_TOKEN && SMS_FROM && tel && !deja.has(`env-${a.id}-sms`)) {
        try {
          const corps = new URLSearchParams({
            From: SMS_FROM,
            To: `+${tel}`,
            Body: texteDuSms,
          });
          const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SMS_SID}/Messages.json`, {
            method: 'POST',
            headers: {
              'content-type': 'application/x-www-form-urlencoded',
              authorization: `Basic ${btoa(`${SMS_SID}:${SMS_TOKEN}`)}`,
            },
            body: corps.toString(),
          });
          if (r.ok) { consigne('sms', a, 'envoyé'); nSms++; }
          else consigne('sms', a, 'échec', await r.text());
        } catch (e) {
          consigne('sms', a, 'échec', String(e));
        }
      }
    }
  }
  /* ── Le journal s'écrit en un geste (upsert : re-réveil sans doublon) ── */
  if (aInserer.length > 0) {
    const { error: errE } = await sb.from('envois').upsert(aInserer, { onConflict: 'id' });
    if (errE) return new Response(JSON.stringify({ version: VERSION, erreur: errE.message }), { status: 500 });
  }

  /* LE FIL, S'IL Y A QUELQUE CHOSE À Y METTRE. Une table absente ne doit pas
     faire tomber la tournée : le rappel est parti, c'est l'essentiel, et une
     erreur d'écriture au fil se lit au journal des fonctions. */
  if (auFil.length > 0) {
    const { error } = await sb.from('messages_wa').upsert(auFil, { onConflict: 'id' });
    if (error) console.error('rappels-j1: fil', error.message);
  }

  return new Response(
    JSON.stringify({ version: VERSION, jour: demain, rdv: rdvs.length, confirmeesTues, dejaRemisTus, push: 'au job mnd-push-rappels', salle: salleOuverte, partiraitLeJourMeme, deposes: nDeposes, foyersReunis, whatsapp: nWa, sms: nSms, attentions: MODELE_ATTENTION ? nAttentions : 'sans-modele', ...reprises, ...points }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
});
