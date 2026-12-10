/* LES DEMANDES DE L'ÉQUIPE À OPALE — 3 décembre 2026.

   « Je veux avoir la possibilité de faire des demandes à Opale depuis nos
   numéros WhatsApp, du style : change le RDV de X du vendredi 4 décembre au
   samedi 5 décembre à 16 h » (Yéman).

   Un numéro de l'équipe (le tiroir « équipe » de `tete_du_numero`) écrit au
   numéro de la Maison. Opale lit la demande (Claude, un seul outil, rien
   d'autre que le texte et le calendrier) ; la Maison retrouve le rendez-vous
   DANS LE CODE, jamais la liste des clientes chez Claude ; elle juge la place
   avec l'agenda du serveur, puis répond par un récapitulatif à deux boutons.
   RIEN NE BOUGE AVANT « CONFIRMER ».

   Lot 1 : déplacer un rendez-vous (le jour, l'heure, ou les deux).
   Lot 2 (à venir) : poser le prochain rendez-vous (le geste `poser` est déjà
   lu, pas encore joué).

   Qui demande : un membre de l'équipe, ni agent d'entretien ni stagiaire
   (`peutDemanderAOpale`). Un autre message de l'équipe (une conversation, une
   question, « mon rendez-vous » d'un numéro d'essai) suit son chemin
   d'avant : l'alerte au Trône, ou Opale pour les numéros d'essai.

   Les boutons sont SANS ÉTAT : leur identifiant porte le rendez-vous, le jour,
   l'heure et l'instant de la dernière écriture lue (`vuMs`). Au toucher, le
   rendez-vous est relu : s'il a bougé entre-temps, rien n'est déplacé, la
   Maison redemande.

   Ce bloc est recopié dans whatsapp-automate entre ses repères par
   `node scripts/terminer-copie-serveur.mjs` ; le banc
   verifie-les-demandes-de-l-equipe et les douze lunes (R8) les comparent. */

/* LOT 1b (3 décembre 2026) : LA CLIENTE D'UN RENDEZ-VOUS DÉPLACÉ PAR L'ÉQUIPE
   reçoit sa confirmation à la nouvelle place, par confirmation-rdv et son
   modèle déjà approuvé ; une proposition de la Maison (le rendez-vous
   suggéré) reçoit sa proposition (`proposition_retour` à froid) ; un
   rendez-vous en attente, rien (confirmation-rdv ne confirme qu'un rendez-vous
   confirmé). La clé de l'envoi porte le jour et l'heure : la confirmation
   d'avant ne la tait pas, et la même place ne se redit jamais. Ce bloc est
   recopié dans confirmation-rdv. */
/* ⟨confirmation-du-deplacement⟩ */
/** UN DÉPLACEMENT DE L'ÉQUIPE, RÉCENT : signé « equipe », il y a moins de
    `fenetreMs` (une horloge en avance de cinq minutes au plus). */
export function deplaceParLEquipeRecemment(
  a: { deplacePar?: unknown; deplaceLe?: unknown } | null | undefined, maintenantMs: number, fenetreMs: number,
): boolean {
  if (a?.deplacePar !== 'equipe' || typeof a.deplaceLe !== 'string') return false;
  const t = Date.parse(a.deplaceLe);
  return Number.isFinite(t) && maintenantMs - t <= fenetreMs && t - maintenantMs <= 5 * 60_000;
}

/** DÉPLACÉ PAR ELLE (10 décembre 2026) : Ma Couronne (`deplacer_une_seance`,
    ou l'écriture de repli) garde l'ancien créneau dans `deplaceeDe` et
    repasse le rendez-vous « en attente ». */
export function deplaceParElle(a: { deplaceeDe?: unknown } | null | undefined): boolean {
  const d = a?.deplaceeDe as { date?: unknown } | null | undefined;
  return !!d && typeof d === 'object' && typeof d.date === 'string' && d.date !== '';
}

/** RECONFIRMÉ PAR LA MAISON, RÉCEMMENT : la base a tracé son passage à
    « confirmé » (`traces`, l'heure du serveur) il y a moins de `fenetreMs`.
    Un rendez-vous qu'elle a déplacé se confirme alors de nouveau, à la
    nouvelle place. Avant, la confirmation de sa première place verrouillait
    la clé : la cliente ne recevait rien pour la date qu'elle avait choisie. */
export function reconfirmeApresSonDeplacement(
  a: { deplaceeDe?: unknown } | null | undefined, confirmeLe: string | undefined, maintenantMs: number, fenetreMs: number,
): boolean {
  if (!deplaceParElle(a) || !confirmeLe) return false;
  const t = Date.parse(confirmeLe);
  return Number.isFinite(t) && maintenantMs - t <= fenetreMs && t - maintenantMs <= 5 * 60_000;
}

/** LA CLÉ DE SA CONFIRMATION : le rendez-vous ; un rendez-vous que l'équipe,
    ou elle-même, a déplacé : le rendez-vous, son jour et son heure
    (« <rdv>-202612111500 »). */
export function cleDeLaConfirmation(a: { id: string; date?: unknown; time?: unknown; deplacePar?: unknown; deplaceeDe?: unknown }): string {
  if (a.deplacePar !== 'equipe' && !deplaceParElle(a)) return a.id;
  const jour = String(a.date ?? '').replace(/-/g, '');
  const heure = String(a.time ?? '').replace(':', '');
  return /^\d{8}$/.test(jour) && /^\d{4}$/.test(heure) ? `${a.id}-${jour}${heure}` : a.id;
}
/* ⟨/confirmation-du-deplacement⟩ */

/* ⟨demandes-de-l-equipe⟩ */
/** Le préfixe des boutons des demandes de l'équipe : « MND:EQ|… ». */
export const PREFIXE_DE_LA_DEMANDE = 'MND:EQ|';

/** Le modèle qui lit la demande : court et sûr, une seule lecture. */
export const MODELE_DE_LA_DEMANDE = 'claude-haiku-5-5';

/** Combien de jours le calendrier donné à Claude couvre. */
export const JOURS_DU_CALENDRIER_DEM = 120;

/** Sans accents, en minuscules ; les lettres fon se lisent comme leurs
    sœurs latines (ɔ → o, ɛ → e, ɖ → d). */
export const sansAccentsDem = (s: unknown): string => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[ɔƆ]/g, 'o').replace(/[ɛƐ]/g, 'e').replace(/[ɖƉ]/g, 'd')
  .toLowerCase();

/** QUI PEUT DEMANDER : un rôle de l'équipe qui tient les rendez-vous
    (praticien, maître, gérant, direction, fondateur, accueil). Jamais
    l'entretien ni un stage ; un rôle inconnu non plus. */
export function peutDemanderAOpale(role: unknown): boolean {
  const r = sansAccentsDem(role).trim();
  if (!r) return false;
  if (/entretien|stagi|menage|gardien|securite|chauffeur/.test(r)) return false;
  return /praticien|maitre|gerant|direct|fondat|souverain|accueil/.test(r);
}

/** LE TRI D'AVANT CLAUDE : un message qui parle d'un rendez-vous, ou qui
    porte un verbe, un jour et une heure. Le reste ne coûte aucun appel et
    suit son chemin d'avant. Claude juge ensuite. */
export function ressembleAUneDemande(texte: unknown): boolean {
  const t = sansAccentsDem(texte).replace(/[’']/g, ' ');
  if (t.replace(/\s+/g, '').length < 6) return false;
  const rdv = /\b(rdv|rendez[\s-]?vous|seance|rituel)\b/.test(t);
  const verbe = /\b(deplac|decal|chang|report|avanc|recul|boug|pass|mets?\b|reprogramm|pos|reserv|prochain)/.test(t);
  const heure = /\b\d{1,2}\s?(h|:)\s?\d{0,2}/.test(t);
  const jour = /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|aujourd|janv(ier)?|fevr?(ier)?|mars|avr(il)?|mai|juin|juil(let)?|aout|sept(embre)?|oct(obre)?|nov(embre)?|dec(embre)?)\b/.test(t)
    || /\b\d{1,2}[/.-]\d{1,2}\b/.test(t);
  return (rdv && (verbe || heure || jour)) || (verbe && heure && jour);
}

export type GesteDeLaDemande = 'deplacer' | 'poser' | 'encaisser' | 'aucune';
export type DemandeLue = {
  geste: GesteDeLaDemande;
  /** Le nom tel qu'écrit, sans civilité ; vide quand le message ne le dit pas. */
  cliente: string;
  /** Le jour et l'heure ACTUELS du rendez-vous, quand le message les dit. */
  depuisDate?: string;
  depuisHeure?: string;
  /** Le nouveau jour et la nouvelle heure. */
  versDate?: string;
  versHeure?: string;
  /** Le rituel nommé (lot 2), tel qu'écrit. */
  rituel?: string;
};

const DATE_DEM = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_DEM = /^\d{2}:\d{2}$/;

/** Une date AAAA-MM-JJ qui existe, ou rien. */
export function dateValideDem(s: unknown): string | undefined {
  const t = String(s ?? '').trim();
  if (!DATE_DEM.test(t)) return undefined;
  const d = new Date(`${t}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : undefined;
}

/** Une heure HH:MM (« 9:30 », « 16h », « 16h30 » se lisent), ou rien. */
export function heureValideDem(s: unknown): string | undefined {
  const m = /^(\d{1,2})\s?(?::|h)\s?(\d{2})?$/i.exec(String(s ?? '').trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? '0');
  if (h > 23 || mi > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

/** CE QUE CLAUDE A LU, relu par le code : un geste connu, des dates qui
    existent, des heures sur 24 h. Ce qui ne se relit pas tombe. */
export function demandeLue(brut: unknown): DemandeLue | null {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const b = brut as Record<string, unknown>;
  const geste: GesteDeLaDemande = b.geste === 'deplacer' || b.geste === 'poser' || b.geste === 'encaisser' ? b.geste : 'aucune';
  const cliente = String(b.cliente ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const out: DemandeLue = { geste, cliente };
  const dd = dateValideDem(b.depuisDate);
  const dh = heureValideDem(b.depuisHeure);
  const vd = dateValideDem(b.versDate);
  const vh = heureValideDem(b.versHeure);
  if (dd) out.depuisDate = dd;
  if (dh) out.depuisHeure = dh;
  if (vd) out.versDate = vd;
  if (vh) out.versHeure = vh;
  const rituel = String(b.rituel ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (rituel) out.rituel = rituel;
  return out;
}

/** Les minutes d'une heure HH:MM, ou -1. */
export const minutesDem = (hhmm: unknown): number => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};

/** Le jour à Cotonou (UTC+1, sans heure d'été). */
export const jourDeCotonouDem = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);
/** Les minutes écoulées du jour à Cotonou. */
export const minutesDeCotonouDem = (ms: number): number => {
  const d = new Date(ms + 3_600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

const JOURS_LONGS_DEM = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURTS_DEM = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS_LONGS_DEM = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS_DEM = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 16 h », « 9 h 30 ». */
export function heureDeLaDemande(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? ''));
  if (!m) return String(hhmm ?? '');
  return Number(m[2]) > 0 ? `${Number(m[1])} h ${m[2]}` : `${Number(m[1])} h`;
}

/** « vendredi 4 décembre 2026 », « mardi 1er décembre 2026 ». */
export function jourLongDeLaDemande(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const n = d.getUTCDate();
  return `${JOURS_LONGS_DEM[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS_LONGS_DEM[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « ven. 4 déc. », l'année seulement quand elle n'est pas celle d'aujourd'hui. */
export function jourCourtDeLaDemande(iso: string, aujourdhui: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const annee = d.getUTCFullYear();
  return `${JOURS_COURTS_DEM[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_COURTS_DEM[d.getUTCMonth()]}${String(annee) !== aujourdhui.slice(0, 4) ? ` ${annee}` : ''}`;
}

/** « ven. 4 déc. 16 h » : une place dans le corps d'un message. */
export const placeCourteDem = (p: { date: string; time: string }, aujourdhui: string): string =>
  `${jourCourtDeLaDemande(p.date, aujourdhui)} ${heureDeLaDemande(p.time)}`;

/** « vendredi 4 décembre 2026 à 16 h ». */
export const placeLongueDem = (p: { date: string; time: string }): string =>
  `${jourLongDeLaDemande(p.date)} à ${heureDeLaDemande(p.time)}`;

/** LE TITRE D'UN BOUTON, 20 signes au plus (la limite de Meta) :
    « ven. 4 déc. 16 h 30 », sinon « 04/12 16 h 30 ». */
export function titreDePlaceDem(p: { date: string; time: string }): string {
  const d = new Date(`${p.date}T12:00:00Z`);
  const h = heureDeLaDemande(p.time);
  if (!Number.isFinite(d.getTime())) return `${p.date} ${h}`.slice(0, 20);
  const long = `${JOURS_COURTS_DEM[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_COURTS_DEM[d.getUTCMonth()]} ${h}`;
  if (long.length <= 20) return long;
  return `${p.date.slice(8, 10)}/${p.date.slice(5, 7)} ${h}`.slice(0, 20);
}

/** Le calendrier que Claude lit : une ligne par jour, d'aujourd'hui à
    `jours`, pour qu'un « vendredi 4 décembre » se résolve en date sans
    calcul. */
export function calendrierDeLaDemande(ms: number, jours = JOURS_DU_CALENDRIER_DEM): string {
  const aujourdhui = jourDeCotonouDem(ms);
  const base = new Date(`${aujourdhui}T12:00:00Z`).getTime();
  const lignes: string[] = [];
  for (let i = 0; i <= jours; i += 1) {
    const d = new Date(base + i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const n = d.getUTCDate();
    const dit = `${JOURS_LONGS_DEM[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS_LONGS_DEM[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    lignes.push(`${iso} : ${dit}${i === 0 ? ' (aujourd’hui)' : i === 1 ? ' (demain)' : ''}`);
  }
  return lignes.join('\n');
}

/** LA CONSIGNE : lire, jamais répondre. Le texte part tel quel. */
export const CONSIGNE_DE_LA_DEMANDE = [
  'Tu lis le message qu’une personne de l’équipe de la Maison MND (soin de locks, Cotonou) envoie à l’assistant de la Maison. Tu ne réponds rien : tu appelles l’outil `lire_la_demande`, une seule fois.',
  'geste « deplacer » : elle demande de changer le jour ou l’heure (ou les deux) d’un rendez-vous existant d’une cliente.',
  'geste « poser » : elle demande de poser un NOUVEAU rendez-vous pour une cliente (le prochain rendez-vous, un rendez-vous à réserver). Un message qui dit aussi un paiement (« 20000F Momo ») et un prochain rendez-vous est « poser » : lis seulement la partie du prochain rendez-vous.',
  'geste « encaisser » : elle dit qu’une cliente a réglé son rendez-vous d’aujourd’hui (un montant, et souvent un moyen : espèces, MoMo, le lien). S’il dit aussi un prochain rendez-vous, c’est « poser ».',
  'Pour « encaisser » : montantXof, tout l’argent reçu, pourboire compris, en francs (« 22000F », « 22 000 », « 22k » → 22000) ; pourboireXof, le pourboire dit ; remiseXof (en francs) ou remisePct (en pourcentage), la remise dite ; finHeure, l’heure de fin dite (« fini à 11h15 » → 11:15) ; depuisHeure, l’heure du rendez-vous si elle est dite (« le RDV de 8h30 ») ; reference, la référence de la transaction MTN ou le nom de l’expéditrice, s’ils sont dits.',
  'moyen : « especes » (espèces, cash, liquide) ; « momo » (MoMo, MTN, mobile money, sur le MoMoPay ou le compte de la Maison) ; « momo-employe » (envoyé sur le numéro personnel de qui écrit : « sur mon numéro », « sur mon MoMo ») ; « lien » (payé par le lien de règlement ou la demande de paiement de la Maison) ; « inconnu » si rien n’est dit. compte : « momopay » (MoMoPay, le code marchand) ou « momo-prive » (MoMo Privé), vide sinon.',
  'geste « aucune » : tout le reste. Une conversation, une question, un message sans demande. Un rendez-vous de la personne elle-même (« mon rendez-vous », « je voudrais venir ») est « aucune ».',
  'cliente : le nom de la cliente tel qu’il est écrit (prénom, nom, ou les deux), sans civilité (ni Mme, ni M.). Vide si le message ne nomme personne.',
  'depuisDate et depuisHeure : le jour et l’heure ACTUELS du rendez-vous à déplacer, seulement si le message les dit (« le RDV de vendredi 10 h »).',
  'versDate et versHeure : le NOUVEAU jour et la NOUVELLE heure. Une heure seule (« le RDV de 15 h passe à 16 h 30 ») : versHeure seul. Un jour seul (« même heure, mais le 9 ») : versDate seul.',
  'Les dates au format AAAA-MM-JJ, prises dans le calendrier ci-dessous : « vendredi 4 décembre », « samedi », « demain » s’y lisent. Une date sans année est la prochaine à venir. N’invente aucune date : sans jour dit, laisse vide.',
  'Les heures au format HH:MM sur 24 h : « 16h » → 16:00, « 9h30 » → 09:30, « 2h de l’après-midi » → 14:00.',
  'rituel : la prestation nommée pour un nouveau rendez-vous (« reprise », « resserrage »), telle qu’écrite ; vide sinon.',
].join('\n');

/** L'OUTIL, à sortie structurée. */
export const OUTIL_DE_LA_DEMANDE = {
  name: 'lire_la_demande',
  description: 'Ce que demande le message de l’équipe, lu tel quel.',
  input_schema: {
    type: 'object',
    properties: {
      geste: { type: 'string', enum: ['deplacer', 'poser', 'encaisser', 'aucune'] },
      cliente: { type: 'string', description: 'Le nom de la cliente tel qu’écrit, sans civilité ; vide si personne n’est nommé.' },
      depuisDate: { type: 'string', description: 'AAAA-MM-JJ : le jour actuel du rendez-vous, s’il est dit.' },
      depuisHeure: { type: 'string', description: 'HH:MM : l’heure actuelle du rendez-vous, si elle est dite.' },
      versDate: { type: 'string', description: 'AAAA-MM-JJ : le nouveau jour.' },
      versHeure: { type: 'string', description: 'HH:MM : la nouvelle heure.' },
      rituel: { type: 'string', description: 'La prestation nommée pour un nouveau rendez-vous, telle qu’écrite.' },
      montantXof: { type: 'number', description: 'Encaisser : tout l’argent reçu, pourboire compris, en francs.' },
      moyen: { type: 'string', enum: ['especes', 'momo', 'momo-employe', 'lien', 'inconnu'] },
      compte: { type: 'string', enum: ['momopay', 'momo-prive', ''] },
      pourboireXof: { type: 'number', description: 'Encaisser : le pourboire dit, compris dans le montant.' },
      remiseXof: { type: 'number', description: 'Encaisser : la remise dite en francs.' },
      remisePct: { type: 'number', description: 'Encaisser : la remise dite en pourcentage.' },
      reference: { type: 'string', description: 'Encaisser : la référence MTN, ou le nom de l’expéditrice.' },
      finHeure: { type: 'string', description: 'Encaisser : HH:MM, l’heure de fin dite.' },
    },
    required: ['geste', 'cliente'],
  },
} as const;

/** Un rendez-vous tel que la demande le voit : ses champs, et le nom de sa fiche. */
export type RdvDeLaDemande = {
  id: string; date: string; time: string; status: string; clientId: string;
  nom: string; prenomUsage?: string; updatedAt: string; master: string; serviceIds: string[];
  /** Une proposition de la Maison (« suggéré »), pas encore acceptée par elle. */
  suggere?: boolean;
};

/** Les mots d'un nom, sans accents, de deux lettres au moins, sans civilité. */
export const motsDuNomDem = (s: unknown): string[] => sansAccentsDem(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .filter((m) => m.length >= 2 && !['mme', 'madame', 'mlle', 'mademoiselle', 'monsieur', 'mr'].includes(m));

/** La distance d'édition (insertion, suppression, substitution, deux
    lettres voisines échangées). */
export function ecartDeLettresDem(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cout);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** UN MOT CHERCHÉ FACE À UN MOT DU NOM : 3 le même, 2 son début (trois
    lettres au moins), 1 à une lettre près (deux à partir de huit lettres),
    0 non. Une faute de frappe ne perd pas la cliente ; le récapitulatif la
    montre avant que rien ne bouge. */
export function accordDuMotDem(cherche: string, mot: string): number {
  if (cherche === mot) return 3;
  if (cherche.length >= 3 && mot.startsWith(cherche)) return 2;
  const tolere = cherche.length >= 8 ? 2 : cherche.length >= 4 ? 1 : 0;
  return tolere > 0 && Math.abs(cherche.length - mot.length) <= tolere && ecartDeLettresDem(cherche, mot) <= tolere ? 1 : 0;
}

/** LE NOM CHERCHÉ FACE À UNE FICHE : chaque mot cherché doit trouver un mot
    de son nom ou de son prénom d'usage ; la note est la plus faible. 0 : ce
    n'est pas elle. */
export function accordDuNomDem(cherche: unknown, nom: unknown, prenomUsage?: unknown): number {
  const voulus = motsDuNomDem(cherche);
  if (voulus.length === 0) return 0;
  const siens = [...motsDuNomDem(nom), ...motsDuNomDem(prenomUsage)];
  if (siens.length === 0) return 0;
  let note = 3;
  for (const v of voulus) {
    const n = Math.max(0, ...siens.map((s) => accordDuMotDem(v, s)));
    if (n === 0) return 0;
    note = Math.min(note, n);
  }
  return note;
}

/** « Awa K. » : le prénom d'usage (sinon le premier mot), et l'initiale du dernier mot. */
export function nomCourtDem(nom: unknown, prenomUsage?: unknown): string {
  const mots = String(nom ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const prenom = String(prenomUsage ?? '').replace(/\s+/g, ' ').trim() || mots[0] || 'la cliente';
  const dernier = mots.length > 1 ? mots[mots.length - 1] : '';
  return dernier && !prenom.includes(dernier) ? `${prenom} ${dernier.charAt(0).toUpperCase()}.` : prenom;
}

const parDateDem = (a: { date: string; time: string }, b: { date: string; time: string }): number =>
  (a.date < b.date ? -1 : a.date > b.date ? 1 : minutesDem(a.time) - minutesDem(b.time));

/** Un rendez-vous encore à venir : confirmé ou en attente, d'un jour à venir,
    ou d'aujourd'hui à une heure pas encore commencée. */
export const encoreAVenirDem = (r: { status: string; date: string; time: string }, aujourdhui: string, maintenantMin: number): boolean =>
  ['confirmé', 'en attente'].includes(r.status) && DATE_DEM.test(r.date) && HEURE_DEM.test(r.time)
  && (r.date > aujourdhui || (r.date === aujourdhui && minutesDem(r.time) > maintenantMin));

export type RendezVousDeLaDemande =
  | { genre: 'introuvable' }
  | { genre: 'plusieurs'; rdvs: RdvDeLaDemande[] }
  | { genre: 'un'; rdv: RdvDeLaDemande };

/** LE RENDEZ-VOUS DÉSIGNÉ : la cliente par son nom (la meilleure note
    seulement), au jour dit s'il l'est, à l'heure dite si une seule y répond ;
    sans jour dit, le prochain de chaque fiche. Sans nom, un jour ET une heure
    désignent le rendez-vous de cette place. Trois au plus à choisir. */
export function leRendezVousDeLaDemande(o: {
  lue: DemandeLue; rdvs: readonly RdvDeLaDemande[]; aujourdhui: string; maintenantMin: number;
}): RendezVousDeLaDemande {
  let vus = o.rdvs.filter((r) => encoreAVenirDem(r, o.aujourdhui, o.maintenantMin));
  if (o.lue.cliente && motsDuNomDem(o.lue.cliente).length > 0) {
    const notes = vus.map((r) => ({ r, n: accordDuNomDem(o.lue.cliente, r.nom, r.prenomUsage) })).filter((x) => x.n > 0);
    const meilleure = Math.max(0, ...notes.map((x) => x.n));
    vus = notes.filter((x) => x.n === meilleure).map((x) => x.r);
  } else if (!(o.lue.depuisDate && o.lue.depuisHeure)) {
    return { genre: 'introuvable' };
  }
  if (o.lue.depuisDate) vus = vus.filter((r) => r.date === o.lue.depuisDate);
  if (o.lue.depuisHeure) {
    const aLHeure = vus.filter((r) => r.time === o.lue.depuisHeure);
    if (aLHeure.length > 0 || !o.lue.cliente) vus = aLHeure;
  }
  vus = [...vus].sort(parDateDem);
  if (!o.lue.depuisDate) {
    const fiches = new Set<string>();
    vus = vus.filter((r) => {
      if (fiches.has(r.clientId)) return false;
      fiches.add(r.clientId);
      return true;
    });
  }
  if (vus.length === 0) return { genre: 'introuvable' };
  if (vus.length === 1) return { genre: 'un', rdv: vus[0] };
  return { genre: 'plusieurs', rdvs: vus.slice(0, 3) };
}

export type CibleDuDeplacement =
  | { ok: true; date: string; time: string }
  | { ok: false; pourquoi: 'sans-cible' | 'meme-place' | 'passee' };

/** OÙ LE DÉPLACER : le jour dit (sinon le sien), l'heure dite (sinon la
    sienne). Rien de dit, la même place, ou une place passée : pas de cible. */
export function cibleDuDeplacement(
  rdv: { date: string; time: string }, lue: DemandeLue, aujourdhui: string, maintenantMin: number,
): CibleDuDeplacement {
  if (!lue.versDate && !lue.versHeure) return { ok: false, pourquoi: 'sans-cible' };
  const date = lue.versDate ?? rdv.date;
  const time = lue.versHeure ?? rdv.time;
  if (date === rdv.date && time === rdv.time) return { ok: false, pourquoi: 'meme-place' };
  if (date < aujourdhui || (date === aujourdhui && minutesDem(time) <= maintenantMin)) return { ok: false, pourquoi: 'passee' };
  return { ok: true, date, time };
}

/** LES PLACES LES PLUS PROCHES de la place voulue : le même jour d'abord
    (l'heure la plus proche), puis les jours les plus proches (après avant
    avant à égalité), l'heure la plus proche de la voulue. */
export function placesLesPlusProchesDem(
  places: readonly { iso: string; heure: string }[], voulue: { date: string; time: string }, auPlus = 3,
): { iso: string; heure: string }[] {
  const jour = (iso: string): number => Math.round(new Date(`${iso}T12:00:00Z`).getTime() / 86_400_000);
  const v = minutesDem(voulue.time);
  const jv = jour(voulue.date);
  const cle = (p: { iso: string; heure: string }): number => {
    const ecartJ = jour(p.iso) - jv;
    return (ecartJ === 0 ? 0 : 1) * 1e9 + Math.abs(ecartJ) * 1e6 + (ecartJ < 0 ? 5e5 : 0) + Math.abs(minutesDem(p.heure) - v) * 2 + (minutesDem(p.heure) < v ? 1 : 0);
  };
  const vus = new Set<string>();
  return [...places]
    .filter((p) => DATE_DEM.test(p.iso) && HEURE_DEM.test(p.heure))
    .sort((a, b) => cle(a) - cle(b))
    .filter((p) => {
      const k = `${p.iso} ${p.heure}`;
      if (vus.has(k)) return false;
      vus.add(k);
      return true;
    })
    .slice(0, auPlus);
}

export type BoutonDeLaDemande =
  | { geste: 'deplacer'; rdvId: string; date: string; time: string; vuMs: number }
  | { geste: 'choisir'; rdvId: string; date?: string; time?: string }
  | { geste: 'annuler' };

const ID_DU_RDV_DEM = /^[A-Za-z0-9_.:-]{1,120}$/;

/** L'identifiant d'un bouton, sans état : « MND:EQ|D|<rdv>|<jour>|<heure>|<vu> »,
    « MND:EQ|C|<rdv>|<jour ou ->|<heure ou -> », « MND:EQ|X ». */
export function idDuBoutonDeLaDemande(b: BoutonDeLaDemande): string {
  if (b.geste === 'annuler') return `${PREFIXE_DE_LA_DEMANDE}X`;
  if (b.geste === 'choisir') return `${PREFIXE_DE_LA_DEMANDE}C|${b.rdvId}|${b.date ?? '-'}|${b.time ?? '-'}`;
  return `${PREFIXE_DE_LA_DEMANDE}D|${b.rdvId}|${b.date}|${b.time}|${Math.round(b.vuMs)}`;
}

/** Un bouton des demandes, relu ; `null` pour tout autre identifiant ou un
    identifiant abîmé. */
export function lisLeBoutonDeLaDemande(id: unknown): BoutonDeLaDemande | null {
  const s = String(id ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p[0] === 'X' && p.length === 1) return { geste: 'annuler' };
  if (p[0] === 'C' && p.length === 4 && ID_DU_RDV_DEM.test(p[1])) {
    const date = p[2] === '-' ? undefined : dateValideDem(p[2]);
    const time = p[3] === '-' ? undefined : heureValideDem(p[3]);
    if ((p[2] !== '-' && !date) || (p[3] !== '-' && !time)) return null;
    return { geste: 'choisir', rdvId: p[1], ...(date ? { date } : {}), ...(time ? { time } : {}) };
  }
  if (p[0] === 'D' && p.length === 5 && ID_DU_RDV_DEM.test(p[1]) && /^\d{10,15}$/.test(p[4])) {
    const date = dateValideDem(p[2]);
    const time = heureValideDem(p[3]);
    if (!date || !time || p[3] !== time) return null;
    return { geste: 'deplacer', rdvId: p[1], date, time, vuMs: Number(p[4]) };
  }
  return null;
}

export const estUnBoutonDeLaDemande = (id: unknown): boolean => String(id ?? '').startsWith(PREFIXE_DE_LA_DEMANDE);

/** Pourquoi une place ne tient pas, en mots. */
export function raisonDeLaPlaceDem(raison: string): string {
  switch (raison) {
    case 'creneau_pris': return 'la place est prise';
    case 'creneau_plafond': return 'la journée est pleine';
    case 'creneau_hors_ouverture': return 'c’est hors des heures d’ouverture (jamais avant 8 h 30)';
    case 'creneau_ferme': return 'la Maison est fermée ce jour-là';
    case 'creneau_hors_fenetre': return 'ce jour est trop loin, ou déjà passé';
    case 'creneau_invalide': return 'ce jour ou cette heure ne se lit pas';
    default: return 'la place n’est pas libre';
  }
}

/** LE RÉCAPITULATIF, avant « Confirmer ». */
export function texteDuRecapitulatifDem(o: {
  qui: string; rituel: string; de: { date: string; time: string }; vers: { date: string; time: string };
  aujourdhui: string; enAttente?: boolean; suggere?: boolean;
}): string {
  const etat = o.suggere ? ' (une proposition de la Maison, pas encore acceptée)' : o.enAttente ? ' (encore en attente de son oui)' : '';
  return [
    `Déplacer le rendez-vous de ${o.qui}${o.rituel ? ` · ${o.rituel}` : ''}${etat} :`,
    `${placeCourteDem(o.de, o.aujourdhui)} → ${placeCourteDem(o.vers, o.aujourdhui)}.`,
    'La place est libre. Touchez « Confirmer » pour le déplacer.',
  ].join('\n');
}

/** La place voulue ne tient pas : les plus proches, en boutons. */
export function texteDesPlacesProchesDem(o: { qui: string; voulue: { date: string; time: string }; raison: string; places: number }): string {
  const tete = `Le ${placeLongueDem(o.voulue)} n’est pas possible pour le rendez-vous de ${o.qui} : ${raisonDeLaPlaceDem(o.raison)}.`;
  return o.places > 0
    ? `${tete}\nVoici les places libres les plus proches : touchez-en une pour le déplacer.`
    : `${tete}\nAucune place libre tout près : écrivez un autre jour ou une autre heure.`;
}

/** Plusieurs rendez-vous répondent : lequel ? */
export function texteDesRendezVousTrouvesDem(o: { cherche: string; rdvs: readonly RdvDeLaDemande[]; aujourdhui: string }): string {
  const lignes = o.rdvs.map((r, i) => `${i + 1}. ${nomCourtDem(r.nom, r.prenomUsage)}, ${placeCourteDem(r, o.aujourdhui)}`);
  return [`Plusieurs rendez-vous répondent à « ${o.cherche || 'cette place'} ». Lequel ?`, ...lignes].join('\n');
}

/** Le titre du bouton d'un rendez-vous à choisir : « 1 · ven. 4 déc. 10 h ». */
export const titreDuRendezVousDem = (r: { date: string; time: string }, rang: number): string =>
  `${rang} · ${titreDePlaceDem(r)}`.slice(0, 20);

/** Aucun rendez-vous ne répond. */
export function texteIntrouvableDem(o: { cherche: string; depuisDate?: string }): string {
  const qui = o.cherche ? `de « ${o.cherche} »` : 'à cette place';
  return `Je ne trouve aucun rendez-vous à venir ${qui}${o.depuisDate ? ` le ${jourLongDeLaDemande(o.depuisDate)}` : ''}. Écrivez son prénom et son nom comme sur sa fiche, et le jour de son rendez-vous.`;
}

/** Le rendez-vous est trouvé, mais rien ne dit où le déplacer. */
export function texteSansCibleDem(o: { qui: string; de: { date: string; time: string }; pourquoi: 'sans-cible' | 'meme-place' | 'passee'; aujourdhui: string }): string {
  const ici = `le rendez-vous de ${o.qui} (${placeCourteDem(o.de, o.aujourdhui)})`;
  if (o.pourquoi === 'meme-place') return `C’est déjà la place du rendez-vous de ${o.qui} : rien n’a changé.`;
  if (o.pourquoi === 'passee') return `Ce jour ou cette heure est déjà passé. À quel jour et à quelle heure déplacer ${ici} ?`;
  return `À quel jour et à quelle heure déplacer ${ici} ?`;
}

/** CE QUE REÇOIT LA CLIENTE d'un rendez-vous déplacé par l'équipe (lot 1b) :
    sa confirmation à la nouvelle place (confirmé), la proposition à la
    nouvelle place (une proposition de la Maison), rien (en attente de son
    oui, ou la Maison la prévient elle-même). */
export type CeQueRecoitLaClienteDem = 'confirmation' | 'proposition' | 'en-attente' | 'sans-confirmation';
export function ceQueRecoitLaClienteDem(d: { status?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown; sansConfirmation?: unknown }): CeQueRecoitLaClienteDem {
  if (d.status !== 'confirmé') return 'en-attente';
  if (d.sansConfirmation === true) return 'sans-confirmation';
  return estUneSuggestionDem(d) ? 'proposition' : 'confirmation';
}

/** C'est fait, et ce que la cliente reçoit. */
export function texteCestFaitDem(o: { qui: string; vers: { date: string; time: string }; cliente: CeQueRecoitLaClienteDem }): string {
  const fait = `C’est fait : le rendez-vous de ${o.qui} est déplacé au ${placeLongueDem(o.vers)}.`;
  if (o.cliente === 'confirmation') return `${fait}\nLa Maison lui envoie sa confirmation à la nouvelle date sur WhatsApp.`;
  if (o.cliente === 'proposition') return `${fait}\nC’était une proposition de la Maison : elle reçoit la proposition à la nouvelle date.`;
  if (o.cliente === 'en-attente') return `${fait}\nIl attend encore son oui : rien ne lui est envoyé. Prévenez-la si ce n’est pas déjà fait.`;
  return `${fait}\nSa fiche dit que la Maison la prévient elle-même : rien ne lui est envoyé. Prévenez-la si ce n’est pas déjà fait.`;
}

/** Le rendez-vous a bougé entre le récapitulatif et le toucher. */
export const TEXTE_MODIFIE_ENTRE_TEMPS_DEM = 'Ce rendez-vous a changé depuis mon message : rien n’est déplacé. Voici où il en est.';
/** Annuler. */
export const TEXTE_ANNULE_DEM = 'Rien n’a changé.';
/** Le rendez-vous n'est plus à déplacer (annulé, honoré, passé). */
export const TEXTE_PLUS_A_DEPLACER_DEM = 'Ce rendez-vous n’est plus à venir (annulé, tenu ou passé) : rien n’est déplacé.';
/** La Maison n'a pas pu lire ou écrire. */
export const TEXTE_EN_PANNE_DEM = 'Je n’arrive pas à lire le Carnet pour l’instant : rien n’est déplacé. Réessayez dans un moment, ou faites-le au Trône.';

/** UNE PROPOSITION DE LA MAISON (le rendez-vous suggéré, mnd-platform-d6) :
    confirmé et suggéré, sans le oui de la cliente. On la déplace ; on ne lui
    écrit pas « votre rendez-vous est déplacé ». */
export const estUneSuggestionDem = (d: { status?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown } | null | undefined): boolean =>
  d?.status === 'confirmé' && typeof d?.suggereLe === 'string' && d.suggereLe.trim() !== ''
  && !(typeof d?.confirmeeParLaClienteLe === 'string' && d.confirmeeParLaClienteLe.trim() !== '');

/** L'ALERTE À LA DIRECTION : le prénom de qui a demandé, le prénom de la
    cliente, la nouvelle place. Jamais le texte du message. */
export const alerteDuDeplacementDem = (o: { parQui: string; prenom: string; vers: { date: string; time: string } }): { titre: string; corps: string; url: string } => ({
  titre: `Rendez-vous déplacé par ${o.parQui || 'l’équipe'}`,
  corps: `${o.prenom || 'Une cliente'}, ${placeLongueDem(o.vers)}`,
  url: '/trone/#/calendrier',
});

/* ── LOT 2 : POSER LE PROCHAIN RENDEZ-VOUS (3 décembre 2026) ─────────────
   « Awa prochain RDV 7 janvier 14h » : la fiche se retrouve par son nom, le
   rituel est celui de son rendez-vous du jour, sinon de son dernier rendez-
   vous, sauf si le message en nomme un autre ; le jour et l'heure sont ceux
   qu'il donne. Un jour sans heure : les heures libres de ce jour. Posé sous
   `pose_si_libre`, sur Team, confirmé, signé de qui l'a demandé ; la cliente
   reçoit la confirmation habituelle de confirmation-rdv (source « trone » :
   c'est la Maison qui pose, comme au Trône). */

/** Une fiche telle que la demande la voit. */
export type FicheDeLaDemande = { id: string; nom: string; prenomUsage?: string };

/** LES FICHES NOMMÉES : la meilleure note seulement, trois au plus. */
export function lesFichesNommeesDem(cherche: string, fiches: readonly FicheDeLaDemande[]): FicheDeLaDemande[] {
  if (motsDuNomDem(cherche).length === 0) return [];
  const notes = fiches.map((f) => ({ f, n: accordDuNomDem(cherche, f.nom, f.prenomUsage) })).filter((x) => x.n > 0);
  const meilleure = Math.max(0, ...notes.map((x) => x.n));
  return notes.filter((x) => x.n === meilleure).map((x) => x.f).slice(0, 4);
}

/** Une prestation du catalogue, telle que la demande la cherche. */
export type PrestationDeLaDemande = { id: string; name?: string; enClair?: string; enabled?: boolean; archived?: boolean };

/** LE RITUEL NOMMÉ, au catalogue : chaque mot nommé trouve un mot de son
    nom ou de ses mots en clair ; la meilleure note, une seule prestation.
    Deux à égalité : on ne devine pas. */
export function leRituelNommeDem(
  nomme: string, services: readonly PrestationDeLaDemande[],
): { ok: true; id: string } | { ok: false; pourquoi: 'inconnu' | 'plusieurs'; noms: string[] } {
  const actives = services.filter((s) => s.enabled !== false && !s.archived);
  const notes = actives.map((s) => ({ s, n: accordDuNomDem(nomme, s.name ?? '', s.enClair ?? '') })).filter((x) => x.n > 0);
  if (notes.length === 0) return { ok: false, pourquoi: 'inconnu', noms: [] };
  const meilleure = Math.max(...notes.map((x) => x.n));
  const tetes = notes.filter((x) => x.n === meilleure);
  if (tetes.length === 1) return { ok: true, id: tetes[0].s.id };
  return { ok: false, pourquoi: 'plusieurs', noms: tetes.slice(0, 4).map((x) => String(x.s.name ?? '').split(' · ')[0] || x.s.id) };
}

/** SON RITUEL HABITUEL : celui de son rendez-vous d'aujourd'hui (pas annulé),
    sinon celui de son dernier rendez-vous passé (pas annulé). Rien : on ne
    devine pas. */
export function leRituelHabituelDem(
  rdvs: readonly { date: string; time?: string; status: string; serviceIds: readonly string[] }[], aujourdhui: string,
): string[] {
  const vivants = rdvs.filter((r) => r.status !== 'annulé' && DATE_DEM.test(r.date) && r.serviceIds.length > 0);
  const duJour = vivants.filter((r) => r.date === aujourdhui).sort((a, b) => minutesDem(b.time) - minutesDem(a.time))[0];
  if (duJour) return [...duJour.serviceIds];
  const passes = vivants.filter((r) => r.date < aujourdhui).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : minutesDem(b.time) - minutesDem(a.time)));
  return passes[0] ? [...passes[0].serviceIds] : [];
}

export type CibleDeLaPose =
  | { ok: true; date: string; time: string }
  | { ok: false; pourquoi: 'sans-jour' | 'sans-heure' | 'passee' | 'aujourdhui'; date?: string };

/** OÙ LE POSER : le jour et l'heure dits. Un jour sans heure : on propose les
    heures libres de ce jour. Aujourd'hui se pose au Trône (le verrou ne pose
    le jour même que pour le site, Ma Couronne et Opale). */
export function cibleDeLaPoseDem(lue: DemandeLue, aujourdhui: string): CibleDeLaPose {
  if (!lue.versDate) return { ok: false, pourquoi: 'sans-jour' };
  if (lue.versDate < aujourdhui) return { ok: false, pourquoi: 'passee', date: lue.versDate };
  if (lue.versDate === aujourdhui) return { ok: false, pourquoi: 'aujourdhui', date: lue.versDate };
  if (!lue.versHeure) return { ok: false, pourquoi: 'sans-heure', date: lue.versDate };
  return { ok: true, date: lue.versDate, time: lue.versHeure };
}

const ID_DE_PRESTATION_DEM = /^[A-Za-z0-9_.:-]{1,80}$/;

export type BoutonDeLaPose =
  | { geste: 'poser'; clientId: string; date: string; time: string; serviceIds: string[] }
  | { geste: 'fiche'; clientId: string; date?: string; time?: string; serviceIds?: string[] };

/** « MND:EQ|P|<fiche>|<jour>|<heure>|<s1,s2> » (poser) ;
    « MND:EQ|F|<fiche>|<jour ou ->|<heure ou ->|<s1,s2 ou -> » (la fiche choisie). */
export function idDuBoutonDeLaPose(b: BoutonDeLaPose): string {
  if (b.geste === 'poser') return `${PREFIXE_DE_LA_DEMANDE}P|${b.clientId}|${b.date}|${b.time}|${b.serviceIds.join(',')}`;
  return `${PREFIXE_DE_LA_DEMANDE}F|${b.clientId}|${b.date ?? '-'}|${b.time ?? '-'}|${b.serviceIds?.length ? b.serviceIds.join(',') : '-'}`;
}

/** Un bouton de pose, relu ; `null` pour tout autre identifiant ou un
    identifiant abîmé. */
export function lisLeBoutonDeLaPose(id: unknown): BoutonDeLaPose | null {
  const s = String(id ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if ((p[0] !== 'P' && p[0] !== 'F') || p.length !== 5 || !ID_DU_RDV_DEM.test(p[1])) return null;
  const services = p[4] === '-' ? [] : p[4].split(',');
  if (services.some((x) => !ID_DE_PRESTATION_DEM.test(x)) || services.length > 4) return null;
  if (p[0] === 'P') {
    const date = dateValideDem(p[2]);
    const time = heureValideDem(p[3]);
    if (!date || !time || p[3] !== time || services.length === 0) return null;
    return { geste: 'poser', clientId: p[1], date, time, serviceIds: services };
  }
  const date = p[2] === '-' ? undefined : dateValideDem(p[2]);
  const time = p[3] === '-' ? undefined : heureValideDem(p[3]);
  if ((p[2] !== '-' && !date) || (p[3] !== '-' && (!time || p[3] !== time))) return null;
  return { geste: 'fiche', clientId: p[1], ...(date ? { date } : {}), ...(time ? { time } : {}), ...(services.length ? { serviceIds: services } : {}) };
}

/** L'identifiant du rendez-vous posé : le même pour la même demande (une
    seconde livraison, un double toucher ne posent rien de plus). */
export function idDuRendezVousPoseDem(o: { clientId: string; date: string; time: string; serviceIds: readonly string[] }): string {
  const s = `${o.clientId}|${o.date}|${o.time}|${[...o.serviceIds].sort().join(',')}`;
  let a = 0x811c9dc5;
  let b = 0x050c5d1f;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193) >>> 0;
  }
  return `rdv-wa-eq-${a.toString(36)}${b.toString(36)}`;
}

/** Le récapitulatif d'une pose. */
export function texteDuRecapitulatifDeLaPoseDem(o: { qui: string; rituel: string; vers: { date: string; time: string }; aujourdhui: string; habituel: boolean }): string {
  return [
    `Poser un rendez-vous pour ${o.qui} : ${o.rituel || 'son rituel'}${o.habituel ? ' (son rituel habituel)' : ''},`,
    `${placeCourteDem(o.vers, o.aujourdhui)}, avec l’équipe.`,
    'La place est libre. Touchez « Confirmer » pour le poser : elle recevra sa confirmation sur WhatsApp.',
  ].join('\n');
}

/** La place voulue ne tient pas, pour une pose. */
export function texteDesPlacesProchesDeLaPoseDem(o: { qui: string; voulue: { date: string; time: string }; raison: string; places: number }): string {
  const tete = `Le ${placeLongueDem(o.voulue)} n’est pas possible pour ${o.qui} : ${raisonDeLaPlaceDem(o.raison)}.`;
  return o.places > 0
    ? `${tete}\nVoici les places libres les plus proches : touchez-en une pour la poser.`
    : `${tete}\nAucune place libre tout près : écrivez un autre jour ou une autre heure.`;
}

/** Un jour sans heure : ses heures libres, à choisir. */
export function texteDesHeuresDuJourDem(o: { qui: string; date: string; heures: number }): string {
  return o.heures > 0
    ? `Pour ${o.qui}, le ${jourLongDeLaDemande(o.date)} : à quelle heure ? Voici les heures libres.`
    : `Le ${jourLongDeLaDemande(o.date)} n’a plus d’heure libre pour ${o.qui}. Écrivez un autre jour.`;
}

/** Ce qui manque pour poser. */
export function texteDeLaPoseImpossibleDem(o: { qui: string; pourquoi: 'sans-jour' | 'passee' | 'aujourdhui' | 'sans-rituel' }): string {
  if (o.pourquoi === 'sans-jour') return `Pour ${o.qui}, quel jour et à quelle heure poser le prochain rendez-vous ?`;
  if (o.pourquoi === 'passee') return `Ce jour est déjà passé. Pour ${o.qui}, quel jour et à quelle heure ?`;
  if (o.pourquoi === 'aujourdhui') return `Un rendez-vous pour aujourd’hui se pose au Trône. Pour un autre jour, écrivez-le-moi.`;
  return `Je ne connais pas encore le rituel de ${o.qui}. Écrivez-le avec la demande, par exemple « prochain RDV 7 janvier 14h, reprise ».`;
}

/** Le rituel nommé ne se retrouve pas au catalogue. */
export function texteDuRituelIntrouvableDem(o: { nomme: string; noms: readonly string[] }): string {
  return o.noms.length > 1
    ? `« ${o.nomme} » répond à plusieurs rituels (${o.noms.join(', ')}). Écrivez lequel.`
    : `Je ne trouve pas « ${o.nomme} » au catalogue. Écrivez le rituel comme au Catalogue, ou rien pour garder son rituel habituel.`;
}

/** Plusieurs fiches répondent. */
export function texteDesFichesTrouveesDem(o: { cherche: string; fiches: readonly FicheDeLaDemande[] }): string {
  const lignes = o.fiches.map((f, i) => `${i + 1}. ${f.nom || f.prenomUsage || 'Sans nom'}`);
  return [`Plusieurs fiches répondent à « ${o.cherche} ». Laquelle ?`, ...lignes].join('\n');
}

/** La fiche d'un bouton n'existe plus. */
export const TEXTE_FICHE_DISPARUE_DEM = 'Cette fiche n’existe plus : rien n’est posé.';

/** Aucune fiche ne répond. */
export const texteFicheIntrouvableDem = (cherche: string): string =>
  `Je ne trouve aucune fiche « ${cherche} ». Écrivez son prénom et son nom comme sur sa fiche.`;

/** Le titre du bouton d'une fiche à choisir : « 1 · Awa Kossou ». */
export const titreDeLaFicheDem = (f: FicheDeLaDemande, rang: number): string =>
  `${rang} · ${nomCourtDem(f.nom, f.prenomUsage)}`.slice(0, 20);

/** C'est posé. */
export function texteCestPoseDem(o: { qui: string; vers: { date: string; time: string } }): string {
  return `C’est fait : rendez-vous posé pour ${o.qui} le ${placeLongueDem(o.vers)}, avec l’équipe. Elle reçoit sa confirmation sur WhatsApp.`;
}

/** Déjà posé (un double toucher, ou la même place déjà prise par elle). */
export const texteDejaPoseDem = (o: { qui: string; vers: { date: string; time: string } }): string =>
  `${o.qui} a déjà un rendez-vous le ${placeLongueDem(o.vers)} : rien de plus n’est posé.`;

/** L'alerte à la direction pour une pose. */
export const alerteDeLaPoseDem = (o: { parQui: string; prenom: string; vers: { date: string; time: string } }): { titre: string; corps: string; url: string } => ({
  titre: `Rendez-vous posé par ${o.parQui || 'l’équipe'}`,
  corps: `${o.prenom || 'Une cliente'}, ${placeLongueDem(o.vers)}`,
  url: '/trone/#/calendrier',
});
/* ⟨/demandes-de-l-equipe⟩ */
