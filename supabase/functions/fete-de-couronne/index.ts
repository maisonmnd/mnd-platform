/* ═══════════════════════════════════════════════════════════════════
   FETE-DE-COURONNE — l'anniversaire de la couronne d'un enfant, chaque année.

   Le Club des Petites Couronnes (MND Kids), programme validé par Yéman le
   21 octobre 2026 au sélecteur, lot 5 « la fête de couronne » : « Chaque
   année, l'anniversaire de ta couronne : une photo, un diplôme, et une
   coiffure de fête si tu veux. » Côté parents : « Au jour anniversaire de sa
   Première Couronne, un mot sur WhatsApp. »

   L'ANNIVERSAIRE (contrat commun du Club) : le jour et le mois du PREMIER
   rendez-vous honoré qui porte la Première Couronne Kids (`sv-kids-vekpe`,
   ou le pack `sv-kids-naissance`), chaque année à partir d'un an. Sans
   Première Couronne Kids à la Maison, pas d'anniversaire. Un 29 février se
   fête le 28 les années communes.

   Réveillée par le cron plusieurs fois par jour, elle :
     ① lit les rendez-vous honorés qui portent une Première Couronne Kids ;
     ② à partir de 10 h, heure de Cotonou, pour chaque enfant dont la
        couronne a son anniversaire aujourd'hui (ou l'a eu dans les trois
        jours : un cron manqué se rattrape, une vieille fête ne ressort
        pas), écrit aux parents ;
     ③ DÉPOSE chaque message dans la salle d'attente des envois (le facteur
        `envois-partent` le porte, jamais pendant les heures calmes), à
        identifiant déterministe : un enfant, une année, un message. Le cron
        peut se réveiller vingt fois.

   À QUI : celle qui paie pour le foyer de l'enfant (la tête portée de son
   compte), appelée comme partout (`appelDe`, aucune civilité supposée) ;
   sinon le numéro de la fiche de l'enfant, à « Madame, Monsieur ». Jamais
   un numéro de pièce, jamais une date sans son année.

   RIEN NE PART SANS SON MODÈLE : le secret WA_TEMPLATE_FETE_DE_COURONNE
   nomme le modèle approuvé par Meta (`fete_de_couronne`). Sans lui, rien.

   AUCUN SECRET ICI. Tout vient de l'environnement de la fonction.
   Déploiement : Supabase → Edge Functions → New function
   « fete-de-couronne » → coller CE FICHIER ENTIER → Deploy, « Verify JWT »
   désactivé. Puis le cron (Integrations → Cron), `0 9,11,13,15,17 * * *`
   (10 h, 12 h, 14 h, 16 h et 18 h à Cotonou), SQL Snippet :
   select public.appelle_fonction_edge('fete-de-couronne');
   ═══════════════════════════════════════════════════════════════════ */

import { createClient } from 'npm:@supabase/supabase-js@2';

// ── DEBUT tournee (tout le juge et la tournée : scripts/verifie-la-fete-de-couronne les rejoue contre une base simulée)

const TZ = 'Africa/Porto-Novo'; // le fuseau de la Maison, pas celui du serveur

/** La version de ce fichier, rendue dans chaque réponse. */
const VERSION = '2026-12-26-a · l’interrupteur du Trône (mnd_settings.feteDeCouronne.actif, Conversations › Réglages › La fête de couronne) : fermée tant que la direction ne l’ouvre pas ; les quatre variables du modèle dans l’ordre du texte (appel, années, jour, prénom) ; 2026-12-18-b · la copie de l’arrêt d’avance : une confirmation déplacée a sa propre clé ; rien ne change ici ; 2026-12-18-a · la copie de la porte (peutOnLuiEcrire) connaît le genre relance-devis (Rubis, lot 2b), un service comme la relance d’une facture : rien ne change à ce qui part ; 2026-12-09-a · l’Étoile de l’Avent : la copie de la porte (peutOnLuiEcrire) connaît le genre etoile-de-l-avent, une nouvelle (STOP, accord des nouvelles, plafond) ; 2026-12-01-b · un plafond de messages par cliente (audit B11) : la copie de la porte (peutOnLuiEcrire) porte le plafond du jour et de la semaine ; la fête en salle est jugée par le facteur ; 2026-12-01-a · un STOP qui tient sa promesse (audit A9) : la fête de couronne ne part plus quand le parent qui la reçoit, l’enfant ou leur numéro ont dit STOP, ni à une fiche archivée : écrite telle qu’elle partirait, mais « écarté », la raison dite (peutOnLuiEcrire) ; 2026-11-11-a · ce qui va partir : une fête arrêtée d’avance, ou d’un modèle en pause, ne se dépose pas ; M. et Mme devant le prénom';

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

// ── DEBUT anniversaire (copie bornée de la règle du Club, src/shared/club-pur.ts ; scripts/verifie-la-fete-de-couronne la rejoue contre l'original)

/** Les prestations qui posent la Première Couronne d'un enfant (src/shared/kids.ts). */
const PREMIERE_COURONNE_KIDS: readonly string[] = ['sv-kids-vekpe', 'sv-kids-naissance'];

/** Ce qu'on lit d'un rendez-vous. */
type RdvLu = { id?: string; clientId?: string; date?: string; status?: string; serviceIds?: string[] };

const estIso = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** LE JOUR DE LA PREMIÈRE COURONNE D'UN ENFANT : le premier rendez-vous
    honoré qui la porte. Aucun : null (pas d'anniversaire). */
function premiereCouronneKids(rdvs: readonly RdvLu[], clientId: string): string | null {
  let premier: string | null = null;
  for (const a of rdvs) {
    if (a.clientId !== clientId || a.status !== 'honoré' || !estIso(a.date)) continue;
    if (!(a.serviceIds ?? []).some((s) => PREMIERE_COURONNE_KIDS.includes(s))) continue;
    if (premier === null || a.date < premier) premier = a.date;
  }
  return premier;
}

/** L'ANNIVERSAIRE D'UNE ANNÉE DONNÉE : même jour, même mois ; un 29 février
    se fête le 28 les années communes. */
function anniversaireEn(premiereLe: string, annee: number): string {
  const [, m, j] = premiereLe.split('-').map(Number);
  const bissextile = (annee % 4 === 0 && annee % 100 !== 0) || annee % 400 === 0;
  const jour = m === 2 && j === 29 && !bissextile ? 28 : j;
  return `${String(annee).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
}

/** LA COURONNE A-T-ELLE SON ANNIVERSAIRE CE JOUR-LÀ ? Le nombre d'années
    (un et plus), sinon 0 : le jour même de la Première Couronne n'en est pas un. */
function anneesDeCouronne(premiereLe: string, jour: string): number {
  if (!estIso(premiereLe) || !estIso(jour)) return 0;
  const annee = Number(jour.slice(0, 4));
  const annees = annee - Number(premiereLe.slice(0, 4));
  if (annees < 1) return 0;
  return anniversaireEn(premiereLe, annee) === jour ? annees : 0;
}
// ── FIN anniversaire

// ── DEBUT phrases (ce que les parents lisent : l'année toujours, aucun numéro de pièce, aucune civilité supposée)

/** La fête ne part qu'à partir de 10 h, heure de Cotonou. */
const HEURE_DE_LA_FETE = 10;
/** Un cron manqué se rattrape dans les trois jours ; une vieille fête ne ressort pas. */
const JOURS_DE_RATTRAPAGE = 3;
/** Une borne par passage. */
const BORNE_DES_MESSAGES = 40;

const JOURS_DITS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « mardi 21 octobre 2025 » : la date dite, toujours avec son année. */
const jourDitAvecLAnnee = (iso: string): string => {
  const [a, m, j] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return `${JOURS_DITS[d.getUTCDay()]} ${j === 1 ? '1er' : j} ${MOIS_DITS[m - 1]} ${a}`;
};
function decaleLeJour(jour: string, n: number): string {
  const [a, m, j] = jour.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}

const ANNEES_DITES = ['un an', 'deux ans', 'trois ans', 'quatre ans', 'cinq ans', 'six ans', 'sept ans', 'huit ans', 'neuf ans', 'dix ans',
  'onze ans', 'douze ans', 'treize ans', 'quatorze ans', 'quinze ans'];
/** « un an », « deux ans »… en lettres jusqu'à quinze, en chiffres au-delà. */
const anneesDites = (n: number): string => ANNEES_DITES[n - 1] ?? `${n} ans`;

/** Le prénom de l'enfant, tel qu'on le nomme à ses parents. */
const prenomDe = (fiche: { name?: unknown } | undefined): string =>
  prenomDUsage(fiche);

/** LES QUATRE VARIABLES DU MODÈLE `fete_de_couronne`, DANS L'ORDRE DU TEXTE
    (Meta veut {{1}}, {{2}}, {{3}}, {{4}} à la suite — 26 décembre 2026) :
    l'appel des parents, les années de couronne, le jour de la Première
    Couronne avec l'année, le prénom de l'enfant. */
const variablesDeLaFete = (o: { appel: string; enfant: string; annees: number; premiereLe: string }): string[] => [
  o.appel,
  anneesDites(o.annees),
  jourDitAvecLAnnee(o.premiereLe),
  o.enfant,
];
/** Ce qu'ils lisent, tel que le fil du Trône le garde : le texte du modèle, variables posées. */
const texteDeLaFete = (v: readonly string[]): string =>
  `Bonjour ${v[0]},\nIl y a ${v[1]}, le ${v[2]}, la couronne de ${v[3]} est née à la Maison MND. Joyeux anniversaire de couronne !\nÀ sa prochaine visite, une photo pour son carnet, un diplôme, et une coiffure de fête si le cœur lui en dit.`;
// ── FIN phrases

// ── DEBUT juge (qui reçoit quoi aujourd'hui ; pur, éprouvé par le banc)

/** Une fête à écrire : l'enfant, le jour de l'anniversaire, ses années. */
type Fete = { enfantId: string; premiereLe: string; leJour: string; annees: number };

/** LES FÊTES DU JOUR : chaque enfant dont la couronne a son anniversaire
    aujourd'hui, ou l'a eu dans les trois jours. */
function fetesDuJour(rdvs: readonly RdvLu[], aujourdhui: string): Fete[] {
  const enfants = [...new Set(rdvs.map((a) => a.clientId).filter((x): x is string => !!x))];
  const out: Fete[] = [];
  for (const enfantId of enfants) {
    const premiereLe = premiereCouronneKids(rdvs, enfantId);
    if (!premiereLe) continue;
    for (let d = 0; d <= JOURS_DE_RATTRAPAGE; d++) {
      const jour = decaleLeJour(aujourdhui, -d);
      const annees = anneesDeCouronne(premiereLe, jour);
      if (annees > 0) { out.push({ enfantId, premiereLe, leJour: jour, annees }); break; }
    }
  }
  return out;
}

/** L'identifiant au journal des envois : un enfant, une année, un message. */
const idDeLaFete = (f: Fete): string => `fc-${f.enfantId}-${f.leJour.slice(0, 4)}-whatsapp`;

/** À QUI ÉCRIRE : celle qui paie pour le foyer de l'enfant, si elle a un
    numéro ; sinon le numéro de la fiche de l'enfant, adressé à ses parents. */
type FicheLue = { id: string; name?: string; phone?: string; civilite?: string; auMasculin?: boolean; archived?: boolean; familyId?: string };
function destinataireDeLaFete(
  enfant: FicheLue | undefined, fiches: ReadonlyMap<string, FicheLue>, payeurDuFoyer: ReadonlyMap<string, string>,
): { fiche: FicheLue; appel: string } | null {
  if (!enfant || enfant.archived) return null;
  const payeur = enfant.familyId ? fiches.get(payeurDuFoyer.get(enfant.familyId) ?? '') : undefined;
  if (payeur && payeur.id !== enfant.id && !payeur.archived && numeroIntl(payeur.phone)) return { fiche: payeur, appel: appelDe(payeur) };
  if (numeroIntl(enfant.phone)) return { fiche: enfant, appel: appelDe(null) };
  return null;
}
// ── FIN juge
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


/** Les verdicts du journal qui ne comptent pas comme un message parti. */
const SE_RETENTE = new Set(['échec', 'périmé']);

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'content-type': 'application/json' } });

/** LA TOURNÉE : lit, juge, dépose. `sb` est le client service ; le banc lui
    passe une base simulée, et un faux `envoie`. */
// deno-lint-ignore no-explicit-any
/** L'INTERRUPTEUR D'UNE TOURNÉE, dans `mnd_settings` (26 décembre 2026) :
    `actif` à vrai, et rien d'autre, l'ouvre. Absent, d'une autre forme,
    illisible : fermée. Le Trône l'écrit (Conversations › Réglages). Pur,
    éprouvé par le banc ; relu par le serveur avant chaque passage. */
const estOuverte = (reglages: unknown, cle: string): boolean => {
  const r = reglages && typeof reglages === 'object' ? (reglages as Record<string, unknown>)[cle] : undefined;
  return !!r && typeof r === 'object' && (r as { actif?: unknown }).actif === true;
};

async function tournee(sb: any, o: { maintenantMs: number; MODELE_FETE: string; WA_TOKEN: string; WA_PHONE_ID: string; envoie?: typeof fetch }): Promise<Record<string, unknown>> {
  const { maintenantMs, MODELE_FETE, WA_TOKEN, WA_PHONE_ID } = o;
  const envoie = o.envoie ?? fetch;
  const aujourdhui = new Date(maintenantMs).toLocaleDateString('en-CA', { timeZone: TZ });
  if (!MODELE_FETE) return { version: VERSION, jour: aujourdhui, messages: 'sans-modele' };
  if (heureDuSalon(maintenantMs) < HEURE_DE_LA_FETE) return { version: VERSION, jour: aujourdhui, messages: 'pas-encore' };

  const { data: docs } = await sb.from('documents').select('key, data')
    .in('key', ['mnd_auto_config', 'mnd_facteur']);
  const regles = reglesDepuis(docs?.find((d) => d.key === 'mnd_auto_config')?.data as Record<string, unknown> | undefined);
  const salleOuverte = facteurVivant((docs?.find((d) => d.key === 'mnd_facteur')?.data as { vuLe?: string } | undefined)?.vuLe, maintenantMs);
  if (!salleOuverte && (!WA_TOKEN || !WA_PHONE_ID)) return { version: VERSION, messages: 'sans-facteur' };
  /* Ce qui va partir (5 novembre 2026) : les fêtes arrêtées d'avance et les modèles en pause. */
  const avanceDuDepot = await litLesArretsEtLesPauses(sb);
  /* Les numéros qui ont dit STOP (1er décembre 2026, audit A9) : sans eux, aucune fête à ce passage. */
  const numerosEnStop = await litLesNumerosEnStop(sb);
  if (!numerosEnStop) return { version: VERSION, jour: aujourdhui, messages: 'stop-illisible' };
  /* Le plafond, le facteur muet (3 décembre 2026, audit B11) : lu au premier besoin. */
  let envoisDeLaSemaine: EnvoiDejaParti[] | null | undefined;

  /* ① LES PREMIÈRES COURONNES KIDS HONORÉES, par pages (une lecture plafonne à mille lignes). */
  const rdvs: RdvLu[] = [];
  const vus = new Set<string>();
  for (const sv of PREMIERE_COURONNE_KIDS) {
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('appointments').select('id, data')
        .eq('data->>status', 'honoré').contains('data', { serviceIds: [sv] }).range(de, de + 999);
      if (error) return { version: VERSION, messages: 'lecture-refusee', motif: String(error.message ?? '').slice(0, 120) };
      for (const l of (data ?? []) as { id: string; data: RdvLu }[]) {
        if (vus.has(l.id)) continue;
        vus.add(l.id);
        rdvs.push({ ...l.data, id: l.id });
      }
      if ((data ?? []).length < 1000) break;
    }
  }

  /* ② LES FÊTES DU JOUR. */
  const fetes = fetesDuJour(rdvs, aujourdhui);
  if (fetes.length === 0) return { version: VERSION, jour: aujourdhui, messages: 0, couronnes: rdvs.length };

  /* Le journal : un message déjà posé ne se repose pas ; seul un échec se retente. */
  const deja = new Set<string>();
  for (let i = 0; i < fetes.length; i += 200) {
    const { data } = await sb.from('envois').select('id, data').in('id', fetes.slice(i, i + 200).map(idDeLaFete));
    for (const l of (data ?? []) as { id: string; data: { statut?: string } }[]) {
      if (!SE_RETENTE.has(l.data?.statut ?? '')) deja.add(l.id);
    }
  }
  const restent = fetes.filter((f) => !deja.has(idDeLaFete(f)));
  if (restent.length === 0) return { version: VERSION, jour: aujourdhui, messages: 0, deja: deja.size };

  /* Les fiches : l'enfant, et celle qui paie pour son foyer. */
  const fiches = new Map<string, FicheLue>();
  const litLesFiches = async (ids: string[]) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await sb.from('clients').select('id, data').in('id', ids.slice(i, i + 200));
      for (const l of data ?? []) fiches.set(l.id as string, { id: l.id as string, ...(l.data as object) });
    }
  };
  await litLesFiches([...new Set(restent.map((f) => f.enfantId))]);
  const foyers = [...new Set([...fiches.values()].filter((x) => x.familyId).map((x) => x.familyId as string))];
  const payeurDuFoyer = new Map<string, string>();
  if (foyers.length) {
    const { data: lignesDesFoyers } = await sb.from('families').select('id, data').in('id', foyers);
    for (const l of (lignesDesFoyers ?? []) as { id: string; data: { payerClientId?: string } }[]) {
      if (l.data?.payerClientId) payeurDuFoyer.set(l.id, l.data.payerClientId);
    }
    await litLesFiches([...payeurDuFoyer.values()].filter((id) => !fiches.has(id)));
  }

  let parties = 0;
  let bornee = false;
  const sautes: Record<string, number> = {};
  const saute = (pourquoi: string) => { sautes[pourquoi] = (sautes[pourquoi] ?? 0) + 1; };

  for (const f of restent) {
    if (parties >= BORNE_DES_MESSAGES) { bornee = true; break; }
    const enfant = fiches.get(f.enfantId);
    if (!enfant) { saute('sans-fiche'); continue; }
    if (enfant.archived) { saute('archivee'); continue; }
    const dest = destinataireDeLaFete(enfant, fiches, payeurDuFoyer);
    const tel = numeroIntl(dest?.fiche.phone);
    if (!dest || !tel) { saute('sans-numero'); continue; }
    const prenom = prenomDe(enfant);
    if (!prenom) { saute('sans-prenom'); continue; }

    const id = idDeLaFete(f);
    const variables = variablesDeLaFete({ appel: dest.appel, enfant: prenom, annees: f.annees, premiereLe: f.premiereLe });
    const texteAuFil = texteDeLaFete(variables);
    const composants = [{ type: 'body', parameters: variables.map((text) => ({ type: 'text', text })) }];
    const maintenant = new Date(maintenantMs).toISOString();
    const branchId = (enfant as { branchId?: string }).branchId ?? null;
    const commun = {
      id, branchId, type: 'fete-de-couronne', canal: 'whatsapp', apptId: '', dateRdv: '',
      clientId: dest.fiche.id, teteId: enfant.id, numero: tel, quand: maintenant,
      anniversaire: f.leJour, premiereCouronneLe: f.premiereLe, annees: f.annees,
    };
    /* ARRÊTÉE D'AVANCE, OU SON MODÈLE EN PAUSE (5 novembre 2026, ce qui va
       partir) : la ligne s'écrit telle qu'elle partirait, mais « écarté »
       (par qui l'a arrêtée) ou « périmé » (retenue par Opale). */
    const aDeposer = {
      ...commun, statut: 'en-attente',
      ...depot(maintenantMs, regles, { genre: 'whatsapp', numero: tel, modele: MODELE_FETE, parQui: 'la Maison, automatiquement', texteAuFil, composants }, dest.appel),
    };
    /* ELLE A DIT STOP (1er décembre 2026, audit A9) : une fête de couronne est
       un vœu, pas un service. Le STOP de qui la reçoit, de l'enfant ou de leur
       numéro la tait : écrite telle qu'elle partirait, mais « écarté ». */
    const silence = peutOnLuiEcrire({
      type: 'fete-de-couronne', canal: 'whatsapp', fiche: enfant, destinataire: dest.fiche.id !== enfant.id ? dest.fiche : undefined, numero: tel, numerosEnStop,
    });
    if (!silence.oui) {
      await sb.from('envois').upsert({ id, branch_id: branchId, data: { ...aDeposer, ...ligneEcarteeParLeSilence(silence, maintenant) } }, { onConflict: 'id' });
      saute(`silence-${silence.raison}`);
      continue;
    }
    const dAvance = laPorteDAvance(aDeposer, avanceDuDepot);
    if (dAvance && dAvance.verdict !== 'repli') {
      await sb.from('envois').upsert({ id, branch_id: branchId, data: { ...aDeposer, ...ligneRetenueDAvance(dAvance, maintenant) } }, { onConflict: 'id' });
      saute(dAvance.verdict === 'arrete' ? 'arretee-d-avance' : 'modele-en-pause');
      continue;
    }
    if (salleOuverte) {
      await sb.from('envois').upsert({
        id, branch_id: branchId,
        data: {
          ...commun, statut: 'en-attente',
          ...depot(maintenantMs, regles, { genre: 'whatsapp', numero: tel, modele: MODELE_FETE, parQui: 'la Maison, automatiquement', texteAuFil, composants }, dest.appel),
        },
      }, { onConflict: 'id' });
      parties++;
      continue;
    }
    /* Le facteur se tait : on envoie comme les rappels, hors des heures calmes seulement. */
    if (dansLesHeuresCalmes(maintenantMs, regles)) { saute('heures-calmes'); continue; }
    /* LE PLAFOND, LE FACTEUR MUET (3 décembre 2026, audit B11) : au-delà
       d'un message par jour ou de trois par semaine à ce numéro, la fête (du
       jour, elle ne se repousse pas) s'écarte, la raison dite. Sans la
       lecture, rien n'est écrit : le passage suivant reprend. */
    if (envoisDeLaSemaine === undefined) envoisDeLaSemaine = await litLesEnvoisDeLaSemaine(sb, maintenantMs);
    if (!envoisDeLaSemaine) { saute('plafond-illisible'); continue; }
    const recues = sollicitationsRecues(envoisDeLaSemaine, { numero: tel, fiches: [dest.fiche.id, enfant.id], sauf: id });
    const auPlafond = peutOnLuiEcrire({
      canal: 'whatsapp', type: 'fete-de-couronne', fiche: enfant, destinataire: dest.fiche.id !== enfant.id ? dest.fiche : undefined, numero: tel, numerosEnStop,
      recues, cle: cleDeLaSollicitation(aDeposer), maintenantMs,
    });
    if (!auPlafond.oui) {
      await sb.from('envois').upsert({ id, branch_id: branchId, data: { ...aDeposer, ...ligneAuPlafond(auPlafond, aDeposer, recues, maintenantMs) } }, { onConflict: 'id' });
      saute(`silence-${auPlafond.raison}`);
      continue;
    }
    let statut = 'échec';
    let detail: string | undefined;
    let waId = '';
    try {
      const rep = await envoie(`https://graph.facebook.com/v20.0/${WA_PHONE_ID}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${WA_TOKEN}` },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: tel, type: 'template', template: { name: MODELE_FETE, language: { code: 'fr' }, components: composants } }),
        signal: AbortSignal.timeout(10_000),
      });
      const corps = await rep.json().catch(() => ({}));
      waId = String(corps?.messages?.[0]?.id ?? '');
      if (rep.ok) { statut = 'envoyé'; if (!waId) detail = 'accepté sans identifiant Meta'; }
      else detail = String(corps?.error?.message ?? `HTTP ${rep.status}`);
    } catch (e) {
      detail = String(e);
    }
    await sb.from('envois').upsert({
      id, branch_id: branchId,
      data: { ...commun, statut, ...(detail ? { detail: detail.slice(0, 300) } : {}), ...(waId ? { waMessageId: waId } : {}) },
    }, { onConflict: 'id' });
    if (statut !== 'envoyé') { saute('refus-meta'); continue; }
    parties++;
    /* Partie à ce passage : elle compte aussitôt pour le même numéro (le plafond). */
    envoisDeLaSemaine.push({ ...commun, statut: 'envoyé' });
    if (waId) {
      const idFil = `wa-${waId}`;
      await sb.from('messages_wa').upsert({
        id: idFil, branch_id: branchId,
        data: {
          id: idFil, waId, branchId, sens: 'sortant', numero: tel, clientId: dest.fiche.id, texte: texteAuFil,
          type: 'text', quand: maintenant, etat: 'en-route', modele: MODELE_FETE, parQui: 'la Maison, automatiquement',
        },
      }, { onConflict: 'id' });
    }
  }

  return {
    version: VERSION, jour: aujourdhui, messages: parties, aEcrire: restent.length, salle: salleOuverte, sautes,
    ...(bornee ? { borne: BORNE_DES_MESSAGES } : {}),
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

/** L'INTERRUPTEUR LU EN BASE (26 décembre 2026) : `mnd_settings`, jugé par `estOuverte` (bloc tournee). */
async function tourneeOuverte(sb: any, cle: string): Promise<boolean> {
  try {
    const { data } = await sb.from('documents').select('key, data').eq('key', 'mnd_settings');
    return estOuverte((data ?? [])[0]?.data, cle);
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';
  const MODELE_FETE = (Deno.env.get('WA_TEMPLATE_FETE_DE_COURONNE') ?? '').trim();
  const WA_TOKEN = Deno.env.get('WA_TOKEN') ?? '';
  const WA_PHONE_ID = Deno.env.get('WA_PHONE_ID') ?? '';

  /* ⓪ LE CONTRÔLE DE SANTÉ : ouvrir l'adresse dans un navigateur ne lance
     RIEN. On dit la version et ce qui est posé, en longueurs seules. */
  if (req.method === 'GET') {
    return json({
      fonction: 'fete-de-couronne', version: VERSION,
      secrets: {
        WA_TEMPLATE_FETE_DE_COURONNE: MODELE_FETE.length,
        CLE_SERVICE: service.length, WA_TOKEN: WA_TOKEN.length, WA_PHONE_ID: WA_PHONE_ID.length,
      },
    });
  }

  /* Seul le cron (armé de la clé service) réveille la tournée. */
  const cleRecue = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!service || !memeCle(cleRecue, service)) {
    /* Les longueurs vont AU JOURNAL, plus dans la réponse (17 novembre 2026). */
    noteLeRefus('fete-de-couronne', service, cleRecue);
    return json({ erreur: 'réservé au cron' }, 401);
  }
  if (!MODELE_FETE) return json({ version: VERSION, messages: 'sans-modele' });

  const sb = createClient(urlBase, service);
  /* L'INTERRUPTEUR DU TRÔNE (26 décembre 2026) : la fête reste FERMÉE tant que
     la direction ne l'ouvre pas (Conversations › Réglages › La fête de
     couronne). Relu à chaque passage, avant la tournée : la fermer au Trône
     arrête le passage suivant. */
  if (!(await tourneeOuverte(sb, 'feteDeCouronne'))) return json({ version: VERSION, messages: 'fermee' });
  try {
    const r = await tournee(sb, { maintenantMs: Date.now(), MODELE_FETE, WA_TOKEN, WA_PHONE_ID });
    return json(r, r.messages === 'lecture-refusee' ? 500 : 200);
  } catch (e) {
    return json({ version: VERSION, messages: 'echec', motif: String(e).slice(0, 200) }, 500);
  }
});
