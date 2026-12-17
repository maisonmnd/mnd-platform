/* ══ LE JOURNAL DES ENVOIS — 18 septembre 2026 ═══════════════════════════
   « Comment retrouver toutes les confirmations de RDV WhatsApp qui partent
   chez la cliente ? » (Yéman). Maquette `maquette-le-journal-des-envois.html`,
   arbitrages tranchés : un onglet « Envois automatiques » dans Conversations,
   et chaque message dans le fil de la cliente.

   Les fonctions planifiées écrivent déjà tout dans la table `envois` : une
   ligne par message, par personne et par canal. Personne ne la lisait, sauf
   la tournée du matin pour les rappels. CE FICHIER EST LE LECTEUR : il dit
   ce qu'un envoi est devenu, pourquoi un échec a échoué, en français, et ce
   qu'un jour compte. Pur, éprouvé par `verifie-journal-des-envois`. */

import { attendEncore, ECARTE, PERIME } from './salle-des-envois';
/* Les deux marques de src/shared/peut-on-lui-ecrire-pur.ts (audit A9), écrites
   ici telles quelles : des bancs recopient ce fichier seul ; verifie-le-stop-qui-tient
   les compare à leur source. */
const MARQUE_DU_SILENCE = 'la Maison ne lui écrit pas';
const MARQUE_DE_L_INCERTAIN = 'incertain, Meta n’a pas répondu ; la clé du rappel reste prise, il ne repart pas seul';

export type TypeDEnvoi = 'accuse' | 'confirmation' | 'rappel-j1' | 'avis-google' | 'fin-de-paquet' | 'reprise-j3' | 'point-apres' | 'point-avant' | 'relance-facture'
  | 'rappel-echeance' | 'prix-revu' | 'parrainage' | 'merci-marraine' | 'campagne' | 'gerard'
  /* La fête de couronne (`supabase/functions/fete-de-couronne`, 21 octobre
     2026) écrivait ce type sans qu'il soit déclaré : le journal le nomme
     depuis le 27 octobre 2026 (lot 3 de l'Assistant Maison). */
  | 'fete-de-couronne'
  /* Le papier d'une pièce que Grenat envoie seul, par la salle (4 novembre 2026). */
  | 'papier-de-la-piece'
  /* La prochaine séance proposée à l'abonnée, déposée par le Trône quand sa
     séance de formule est marquée faite (8 novembre 2026, lot 4 de
     l'abonnement refait). La veille avec l'attention reste un `rappel-j1`,
     de genre `veille-attention`. */
  | 'apres-seance'
  /* Les envois programmés (13 novembre 2026) : « Programmer un WhatsApp ». */
  | 'programme'
  /* La proposition du rendez-vous suggéré, en fermant « C'est réglé »
     (15 novembre 2026, confirmation-rdv). */
  | 'proposition'
  /* L'équipe du matin (21 novembre 2026, `equipe-du-matin`) : la journée à
     l'équipe à 6 h, la question de 9 h ou 10 h à la direction, l'heure
     d'arrivée choisie. Son `genre` dit lequel (planning, accord, arrivee). */
  | 'equipe-du-matin'
  /* Le retour au pays (26 novembre 2026) : le message de la saison, envoyé à
     la main depuis le Trône (shared/retour-au-pays-pur), une fois par saison. */
  | 'retour-au-pays'
  /* Le plan pour venir, après la confirmation d'une nouvelle cliente
     (1er décembre 2026, confirmation-rdv) : une ligne par numéro. */
  | 'plan'
  /* L'Étoile de l'Avent (9 décembre 2026) : le cadeau à son nom, par WhatsApp,
     déposé en salle par le Trône (shared/etoile-de-l-avent-pur). */
  | 'etoile-de-l-avent'
  /* La relance du devis à trois jours (18 décembre 2026, Rubis, lot 2b),
     déposée en salle par le Trône (shared/relance-du-devis-pur). */
  | 'relance-devis';

/** Ce que le journal lit d'une ligne `envois`. Les champs viennent de
    fonctions différentes, écrites à des dates différentes : tous facultatifs
    sauf l'identité et l'instant. */
export type EnvoiLu = {
  id: string;
  type: string;
  canal: string;
  statut: string;
  quand: string;
  branchId?: string;
  apptId?: string;
  clientId?: string;
  /** Le numéro, quand il n'y a pas encore de fiche (l'accusé du site). */
  numero?: string;
  prenom?: string;
  dateRdv?: string;
  heure?: string;
  /** Ce que Meta a rapporté ensuite : en route, remis, lu, non remis. */
  etat?: string;
  detail?: string;
  /** Le code d'erreur de Meta, quand il y en a un. */
  codeMeta?: number;
};

export type DevenuDeLEnvoi = 'lu' | 'remis' | 'en-route' | 'non-remis' | 'echec' | 'personne' | 'a-la-main' | 'en-cours' | 'ecarte' | 'perime';

/** CE QUE LE MESSAGE EST DEVENU. L'accusé de Meta l'emporte sur le statut
    d'envoi : « envoyé » dit seulement que Meta a accepté la requête. */
export const devenuDe = (e: Pick<EnvoiLu, 'statut' | 'etat'>): DevenuDeLEnvoi => {
  /* LA SALLE D'ATTENTE (2 octobre 2026) : ce qu'une main a écarté, et ce que
     le facteur n'a pas porté parce que le rendez-vous avait bougé. Ni l'un
     ni l'autre n'est parti. */
  if (e.statut === ECARTE) return 'ecarte';
  if (e.statut === PERIME) return 'perime';
  /* GRENAT L'A DÉPOSÉ, LE TRÔNE LE PRÉPARE (4 novembre 2026) : pas encore en
     salle, pas encore parti. */
  if (e.statut === 'à-préparer') return 'en-cours';
  /* UN ENVOI PROGRAMMÉ QUI ATTEND (13 novembre 2026) : un oui, sa réponse au
     modèle d'ouverture, Opale, une main par l'app. Pas encore parti. */
  if (e.statut === 'à-valider' || e.statut === 'attend-sa-réponse' || e.statut === 'confié-à-opale' || e.statut === 'par-l-app') return 'en-cours';
  if (e.etat === 'lu') return 'lu';
  if (e.etat === 'remis') return 'remis';
  if (e.etat === 'non-remis') return 'non-remis';
  if (e.statut === 'échec') return 'echec';
  if (e.statut === 'sans-abonnement' || e.statut === 'sans-numero') return 'personne';
  if (e.statut === 'à-la-main') return 'a-la-main';
  if (e.statut === 'en cours') return 'en-cours';
  return 'en-route';
};

export const DEVENU_DIT: Record<DevenuDeLEnvoi, string> = {
  lu: 'lu', remis: 'remis', 'en-route': 'en route', 'non-remis': 'non remis', echec: 'échec',
  /* « À un toucher » (27 octobre 2026, spec §11) : le message s'ouvre déjà
     écrit dans WhatsApp, une main l'envoie. Rien n'a été tapé « à la main ». */
  personne: 'personne à joindre', 'a-la-main': 'WhatsApp, à un toucher', 'en-cours': 'en cours',
  ecarte: 'écarté, pas envoyé', perime: 'pas envoyé',
};

/** Ce qui demande un regard : ce qui n'est pas arrivé. */
export const estARegarder = (d: DevenuDeLEnvoi): boolean => d === 'echec' || d === 'non-remis';

export const TYPE_DIT: Record<string, string> = {
  accuse: 'Accusé de demande',
  confirmation: 'Confirmation',
  'rappel-j1': 'Rappel de la veille',
  'avis-google': 'Demande d’avis',
  'fin-de-paquet': 'Fin de paquet',
  'reprise-j3': 'Relance de la proposition',
  /* Le rendez-vous suggéré (15 novembre 2026). */
  proposition: 'Proposition du prochain rituel',
  /* Entre deux séances, sur WhatsApp (17 octobre 2026). */
  'point-apres': 'Point d’après séance',
  'point-avant': 'Point d’avant séance',
  /* Les relances des factures à régler (18 octobre 2026). */
  'relance-facture': 'Relance de facture',
  /* Le parcours de l'abonnée (20 octobre 2026) : la veille d'une échéance, et
     le prix revu après le comptage du calibre. */
  'rappel-echeance': 'Rappel d’échéance',
  'prix-revu': 'Prix revu',
  /* La marraine prévenue (demande-submit l'écrivait sans qu'on le nomme), et
     les campagnes du Marketing (21 octobre 2026). */
  parrainage: 'Marraine prévenue',
  /* Le merci à la marraine, par la salle d'attente depuis le 29 octobre 2026. */
  'merci-marraine': 'Merci à la marraine',
  campagne: 'Campagne',
  /* L'assistant des clientes (26 octobre 2026), nommé « Assistant Maison »
     depuis la spécification du 27 octobre 2026 (§11) : la valeur `gerard`
     écrite dans la table ne change pas, seul le mot à l'écran. */
  gerard: 'Assistant Maison',
  'fete-de-couronne': 'Fête de couronne',
  /* La clôture de Grenat (4 novembre 2026) : le reçu ou la facture pas encore partis. */
  'papier-de-la-piece': 'Papier de la pièce, par Grenat',
  /* Les messages de l'abonnée (8 novembre 2026) : « Merci, Awa. Votre prochaine séance : … ? » */
  'apres-seance': 'Prochaine séance proposée',
  /* « Programmer un WhatsApp » (13 novembre 2026). */
  programme: 'Envoi programmé',
  /* L'équipe du matin (21 novembre 2026). */
  'equipe-du-matin': 'L’équipe du matin',
  /* Le retour au pays (26 novembre 2026). */
  'retour-au-pays': 'Le retour au pays',
  /* Le plan pour venir, à une nouvelle cliente, après sa confirmation (1er décembre 2026). */
  plan: 'Le plan pour venir',
  /* L'Étoile de l'Avent (9 décembre 2026). */
  'etoile-de-l-avent': 'L’Étoile de l’Avent',
  /* La relance du devis (18 décembre 2026, Rubis, lot 2b). */
  'relance-devis': 'Relance du devis',
};
export const typeDit = (t: string): string => TYPE_DIT[t] ?? t;

export const CANAL_DIT: Record<string, string> = {
  /* `push` = la notification Ma Couronne : un seul mot pour le même canal dans
     toute la rubrique de l'Assistant (Aujourd'hui disait « Ma Couronne », le
     journal « Notification » ; relecture du 27 octobre 2026). */
  whatsapp: 'WhatsApp', push: 'Ma Couronne', sms: 'SMS', 'wa-main': 'WhatsApp, à un toucher',
  /* Le colis d'un envoi programmé (13 novembre 2026) : un WhatsApp. */
  programme: 'WhatsApp',
};
export const canalDit = (c: string): string => CANAL_DIT[c] ?? c;

/* ── LE MOTIF, EN FRANÇAIS ───────────────────────────────────────────────
   Meta répond en anglais, par un code et un titre ; les fonctions en gardent
   ce qu'elles reçoivent. L'écran dit ce qu'il faut FAIRE, pas le code : « ce
   numéro n'a pas WhatsApp » se règle en appelant, « modèle en attente »
   en patientant. Le code d'abord, le texte à défaut : les fonctions d'avant
   le 18 septembre ne gardaient que le texte. Un motif inconnu se montre tel
   quel, jamais remplacé par une supposition. */
const MOTIFS: { codes: number[]; texte?: RegExp; dit: string }[] = [
  { codes: [131026], texte: /undeliverable|incapable of receiving|not a valid whatsapp/i, dit: 'ce numéro n’a pas WhatsApp, ou ne peut pas recevoir ce message' },
  { codes: [132001], texte: /template name does not exist|does not exist in the translation|template.*not found/i, dit: 'modèle pas encore approuvé chez Meta, ou nom de modèle inconnu' },
  { codes: [132000], texte: /number of parameters/i, dit: 'le modèle attend d’autres variables : à vérifier chez Meta' },
  { codes: [132015], texte: /template is paused/i, dit: 'modèle mis en pause par Meta' },
  { codes: [132016], texte: /template is disabled/i, dit: 'modèle désactivé par Meta' },
  { codes: [131047], texte: /re-?engagement/i, dit: 'hors de la fenêtre de 24 heures : il faut un modèle' },
  { codes: [131049], texte: /healthy ecosystem/i, dit: 'Meta a retenu le message pour ne pas lasser la cliente' },
  { codes: [131050], texte: /stopped marketing|user has stopped/i, dit: 'la cliente a refusé les messages de la Maison' },
  { codes: [131030], texte: /allowed list/i, dit: 'numéro hors de la liste de test de Meta' },
  { codes: [190], texte: /access token|session has expired/i, dit: 'jeton Meta expiré : à renouveler dans les secrets' },
  { codes: [131056], texte: /pair rate limit/i, dit: 'trop de messages vers ce numéro en peu de temps' },
  { codes: [130429, 80007], texte: /rate limit/i, dit: 'trop d’envois d’un coup : Meta a freiné' },
  { codes: [131042], texte: /payment/i, dit: 'moyen de paiement Meta à régulariser' },
  { codes: [131031], texte: /account has been locked|account.*(restricted|locked)/i, dit: 'compte WhatsApp de la Maison bloqué par Meta' },
  { codes: [], texte: /fetch failed|network|timed? ?out|aborted|econnreset/i, dit: 'coupure réseau : retenté au prochain passage' },
  { codes: [], texte: /accepté sans identifiant/i, dit: 'accepté par Meta, sans suivi possible' },
];

export function motifEnClair(e: Pick<EnvoiLu, 'statut' | 'detail' | 'codeMeta' | 'canal' | 'etat'>): string {
  /* La Maison s'est tue d'elle-même (un STOP, une fiche archivée, 1er décembre 2026, audit A9) : la raison telle qu'elle est écrite. */
  if (e.statut === ECARTE && (e.detail ?? '').startsWith(MARQUE_DU_SILENCE)) return (e.detail ?? '').trim();
  if (e.statut === ECARTE) return 'retenu puis écarté à la main';
  if (e.statut === 'sans-numero') return 'pas de numéro sur la fiche';
  if (e.statut === 'sans-abonnement') return e.canal === 'push' ? 'pas d’application Ma Couronne' : 'personne à joindre';
  const detail = (e.detail ?? '').trim();
  /* Un rappel de la veille dont Meta n'a pas répondu, sa clé prise : peut-être parti, jamais retenté seul (même audit). */
  if (detail.startsWith(MARQUE_DE_L_INCERTAIN)) return 'Meta n’a pas répondu : peut-être parti, il ne repart pas seul (voir son fil)';
  if (e.codeMeta != null) {
    const parCode = MOTIFS.find((m) => m.codes.includes(Number(e.codeMeta)));
    if (parCode) return parCode.dit;
  }
  if (detail) {
    const parTexte = MOTIFS.find((m) => m.texte?.test(detail));
    if (parTexte) return parTexte.dit;
    return detail.length > 120 ? `${detail.slice(0, 117)}…` : detail;
  }
  return devenuDe(e) === 'echec' || devenuDe(e) === 'non-remis' ? 'motif non précisé par Meta' : '';
}

/* ── LE JOUR, À L'HEURE DU SALON ─────────────────────────────────────────
   `quand` est un instant UTC. À 00 h 30 à Cotonou, il est encore 23 h 30 la
   veille en UTC : lire la date brute rangerait l'envoi du matin dans hier.

   UN SEUL FORMATEUR PAR FUSEAU — 15 novembre 2026. « Quand j'appuie le
   bouton Retenir ou Envoyer quand même, rien ne se passe » (Yéman). Mesuré
   en ligne sur Perle › Conversations : la page gelait de 20 à 52 secondes.
   `toLocaleDateString` avec un fuseau fabrique un formateur Intl à chaque
   appel (0,1 à 0,3 ms), et le journal en faisait quatre par envoi à chaque
   rendu : 48 000 appels en 50 secondes, près de dix secondes de calcul,
   pendant lesquelles aucun clic ne passe. Le formateur se garde, et le jour
   d'un instant déjà lu se retient (le journal relit les mêmes envois à
   chaque rendu) : même texte, bien moins cher (`verifie-la-salle-qui-repond`). */
const formateursDuJour = new Map<string, Intl.DateTimeFormat>();
const joursDejaLus = new Map<string, string>();
export const jourDuSalon = (iso: string, fuseau = 'Africa/Porto-Novo'): string => {
  const cle = `${fuseau}|${iso}`;
  const deja = joursDejaLus.get(cle);
  if (deja !== undefined) return deja;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  let f = formateursDuJour.get(fuseau);
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone: fuseau }); formateursDuJour.set(fuseau, f); }
  const jour = f.format(t);
  /* Une mémoire bornée : vingt mille instants, puis on repart de zéro. */
  if (joursDejaLus.size >= 20_000) joursDejaLus.clear();
  joursDejaLus.set(cle, jour);
  return jour;
};

/* ── UNE DATE DITE, SANS REFAIRE LE FORMATEUR — 17 novembre 2026 (revue) ──
   Même cause que `jourDuSalon` : `toLocaleDateString` et `toLocaleTimeString`
   fabriquent un formateur Intl à chaque appel. Les « Partis » sur trente jours
   en faisaient deux ou trois par ligne et par rendu, près de sept cents
   lignes : une à une seconde et demie de calcul à chaque battement de la
   page. Un formateur par jeu d'options, gardé ; même texte (le banc
   `verifie-la-salle-qui-repond` le compare à l'ancien). Un instant illisible
   rend une chaîne vide au lieu de « Invalid Date » (et `format(NaN)`, lui,
   lèverait une erreur et ferait tomber l'onglet). */
const formateursDeDate = new Map<string, Intl.DateTimeFormat>();
export const dateDite = (ms: number, options: Intl.DateTimeFormatOptions): string => {
  if (!Number.isFinite(ms)) return '';
  const cle = JSON.stringify(options);
  let f = formateursDeDate.get(cle);
  if (!f) { f = new Intl.DateTimeFormat('fr-FR', options); formateursDeDate.set(cle, f); }
  return f.format(ms);
};
/** « jeu. 8 oct. 2026 » : le jour d'un rendez-vous ou d'une ligne du journal. */
export const JOUR_COURT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };

/** Le jour « AAAA-MM-JJ » décalé de `n` jours. */
export const jourDecale = (jour: string, n: number): string => {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export type FiltreDuJournal = {
  /** `30-jours` : le compte de « Ce que ça rapporte » (27 octobre 2026), trente jours glissants, aujourd'hui compris. */
  jour: 'aujourdhui' | 'hier' | 'semaine' | '30-jours';
  type: 'tout' | TypeDEnvoi;
  seulementARegarder: boolean;
};

/** Les envois d'une période, sans autre filtre : c'est sur eux que se font
    les comptes, pour qu'un filtre de type ne fasse pas mentir le total. */
export function envoisDeLaPeriode<T extends EnvoiLu>(envois: readonly T[], jour: FiltreDuJournal['jour'], aujourdhui: string): T[] {
  const depuis = jour === '30-jours' ? jourDecale(aujourdhui, -29) : jour === 'semaine' ? jourDecale(aujourdhui, -6) : jour === 'hier' ? jourDecale(aujourdhui, -1) : aujourdhui;
  const jusqua = jour === 'hier' ? jourDecale(aujourdhui, -1) : aujourdhui;
  return envois.filter((e) => {
    /* Ce qui attend en salle n'est pas encore un envoi : il a son écran. */
    if (attendEncore(e)) return false;
    const j = jourDuSalon(e.quand);
    return !!j && j >= depuis && j <= jusqua;
  });
}

/** LES LIGNES MONTRÉES : la période, le type, les échecs si on le demande.
    Du plus récent au plus ancien. */
export function lignesDuJournal<T extends EnvoiLu>(envois: readonly T[], f: FiltreDuJournal, aujourdhui: string): T[] {
  return envoisDeLaPeriode(envois, f.jour, aujourdhui)
    .filter((e) => f.type === 'tout' || e.type === f.type)
    .filter((e) => !f.seulementARegarder || estARegarder(devenuDe(e)))
    .sort((a, b) => b.quand.localeCompare(a.quand));
}

export type CompteDuJournal = { partis: number; remis: number; lus: number; enRoute: number; aRegarder: number };

/** CE QU'UNE PÉRIODE COMPTE. « Partis » : ce que Meta a accepté, ou ce qui
    est parti à la main. Un message sans personne à joindre n'est pas parti. */
export function compteDuJournal(envois: readonly EnvoiLu[]): CompteDuJournal {
  const c: CompteDuJournal = { partis: 0, remis: 0, lus: 0, enRoute: 0, aRegarder: 0 };
  for (const e of envois) {
    const d = devenuDe(e);
    if (d === 'lu' || d === 'remis' || d === 'en-route' || d === 'non-remis' || d === 'a-la-main') c.partis += 1;
    if (d === 'lu' || d === 'remis') c.remis += 1;
    if (d === 'lu') c.lus += 1;
    if (d === 'en-route') c.enRoute += 1;
    if (estARegarder(d)) c.aRegarder += 1;
  }
  return c;
}

/* ── LE MESSAGE AUTOMATIQUE DANS LE FIL ──────────────────────────────────
   Les rappels s'y écrivent depuis le 11 septembre avec la signature « la
   Maison, automatiquement », les confirmations et les accusés depuis le 18
   avec « Le Trône ». Les deux se lisent de la même façon. Depuis le 26
   octobre 2026, l'Assistant Maison aussi (« Assistant Maison », et
   « Gérard » sur les lignes d'avant) : un modèle qu'il envoie n'est pas une
   réponse de l'équipe. */
export const estEnvoiAutomatique = (parQui?: string): boolean =>
  parQui === 'Le Trône' || /automatiquement/i.test(parQui ?? '') || /^(assistant maison|g[ée]rard)$/i.test((parQui ?? '').trim());

/** Le nom d'un modèle Meta, dit en français dans le fil. */
const MODELE_DIT: Record<string, string> = {
  rappel_rdv: 'rappel de la veille',
  confirmation_rdv: 'confirmation',
  reprise_proposee: 'relance de la proposition',
  proposition_rituel: 'proposition du prochain rituel',
  proposition_retour: 'proposition de retour',
  demande_recue: 'accusé de demande',
  avis_google: 'demande d’avis',
  vos_etoiles: 'demande d’étoiles',
  vos_etoiles_rappel: 'rappel des étoiles',
  bulletin_du_mois: 'bulletin de paie',
  point_apres_seance: 'point d’après séance',
  point_avant_seance: 'point d’avant séance',
  recu_de_paiement: 'reçu de paiement',
  rappel_de_reglement: 'relance de facture',
  rappel_de_reglement_en_ligne: 'relance de facture, en ligne',
  rappel_du_point: 'rappel du point',
  point_du_compte: 'point du compte',
  /* Les messages de l'abonnée (8 novembre 2026, lot 4 de l'abonnement refait). */
  rappel_rdv_attention: 'rappel de la veille, avec l’attention',
  prochaine_seance: 'prochaine séance proposée',
  /* L'Étoile de l'Avent (9 décembre 2026). */
  etoile_de_l_avent: 'l’Étoile de l’Avent',
  /* Ses propositions, le lien et la relance du devis (18 décembre 2026, Rubis, lot 2b). */
  devis_pret: 'vos propositions',
};
export const modeleDit = (nom: string): string => MODELE_DIT[nom] ?? nom;
