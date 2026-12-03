import {
  bloqueLaVenue, creneauxLibres, depassementDeLaFermeture, DEUX_TETES_AU_PLUS, dureeDesPrestations, estUnSinsin, MAITRE_DES_SINSIN, minutesDeHhmm, occupesDuJour, ouvertureDuJour, plagesBloquees, PLACES_EN_LIGNE,
  placesPrises, PREMIER_RENDEZ_VOUS_MIN,
  type CreneauOccupe, type ExceptionDHoraire, type HeureDeLaSemaine, type MurPose,
} from './agenda-pur';
import { dansLaFenetreDeVenue, estUneConsultation, fenetreEnJours, masquePourLeSite, priceModeOf, racineOf, type FenetreApresVenue, type MasquesDuSite, type PriceMode } from './catalogue-pur';
import { exigeConsultation, type Besoin } from './qualification';

/* ══ LA PLACE, JUGÉE PAR LE SERVEUR · 9 octobre 2026 ═══════════════════════
   « Quand une cliente écrit, la Maison lui répond seule, lui propose de vraies
   places libres du calendrier et pose le rendez-vous dans le Trône » (maquette
   « Réserver sur WhatsApp », validée le 9 octobre 2026). Deux portes posent
   désormais un rendez-vous sans qu'une main du Trône le voie : le site
   (`demande-submit`) et WhatsApp (`whatsapp-automate`). Elles jugent la place
   par CE module, recopié tel quel entre ses repères.

   CE QUE LE JUGE DU SITE NE VOYAIT PAS (relevé du 9 octobre 2026) :
     · les FAUTEUILS. Le site les comptait (le samedi plein du 17 septembre),
       le serveur non : un appel direct remplissait une Maison pleine ;
     · la CONSULTATION PRÉALABLE. Une création VÈKPÈ™, une restauration
       FÍNFÍN™, un devis ou une prestation « consultation avant » se
       réservaient d'un appel direct. Désormais : `consultation_requise` ;
     · le MAÎTRE LIBRE. Il prenait `maitres[0]` sans regarder. Désormais la
       liste des maîtres LIBRES à cette heure, dans l'ordre de la Maison ; le
       verrou (`pose_si_libre`, migration 0125) prend le premier encore libre ;
     · le JOUR DE COTONOU. « Jamais le jour même » se comptait sur l'horloge
       UTC du serveur : entre minuit et une heure à Cotonou, le jour même
       passait. Le jour se compte ici à UTC+1 (le Bénin n'a pas d'heure d'été) ;
     · la DURÉE FIGÉE. Un rendez-vous posé porte `dureeMin` depuis le
       1er septembre 2026 ; les créneaux occupés se lisent désormais par
       `creneaux_occupes`, qui la lit d'abord (`duree_du_rdv`, 0125).

   CE QUI SE RÉSERVE EN LIGNE vit ici aussi (`reservableSurLeSite`, les deux
   ateliers, la consultation de chaque parcours) : le site public, qui le
   tenait dans `revelateur/agenda.ts`, le ré-exporte. L'écran propose, le
   serveur dispose, et les deux lisent la même règle.

   LES PLACES LIBRES (`placesLibres`) sont celles que le site montre
   (`heuresLibres`), jour par jour : le même `creneauxLibres`, maître par
   maître, fauteuils, plafonds et murs compris. Le harnais le vérifie.

   PUR : ni magasin, ni réseau, ni horloge (l'instant entre par la porte).
   Le bloc entre les repères ⟨place-du-serveur⟩ n'a ni `import` ni `export` :
   dans une fonction Edge, il s'appuie PAR LEUR NOM sur les blocs ⟨agenda-pur⟩,
   ⟨catalogue-pur⟩ et ⟨qualification⟩, recopiés juste avant lui. La règle R8
   de `verifie-les-douze-lunes` confronte chaque copie caractère pour
   caractère ; `verifie-la-place-du-serveur` les fait tourner sur les mêmes
   cas que l'original. */

/* ⟨place-du-serveur⟩ */
/* ── 1. CE QUI SE RÉSERVE EN LIGNE ──────────────────────────────────────
   Trois ateliers, et c'est délibéré : l'Entretien (lavages, soins, reprises
   de racines, sorties signature), la Coloration, et La Transformation, la
   décoloration, rangée dans un atelier à elle depuis la nouvelle grille du
   10 octobre 2026 (« la décoloration fait partie du process de la
   coloration, ça se réserve directement », Yéman, 17 novembre 2026). Une
   création et une restauration passent par la consultation, les formations
   sont des candidatures, les mèches et les fournitures ne sont pas des
   rendez-vous. Les masques de la Vitrine (comptoir, Ma Couronne) ne comptent
   pas ici : seuls ceux du site public (`siteMasques`). */
const ATELIERS_RESERVABLES: readonly string[] = ['atl-ii-gbeji', 'atl-iii-yekpe', 'cat-transformation'];

/* LA CONSULTATION DE CHAQUE PORTE (la Maison, 17 septembre 2026) : le KÒKÒ
   Origine pour une première couronne, le KÒKÒ Suivi pour une réparation, le
   Conseil et diagnostic pour un enfant. Un identifiant disparu ne ferme
   jamais la porte : l'écran propose alors toutes les consultations. */
const CONSULTATION_PAR_PARCOURS: Readonly<Partial<Record<Besoin, string>>> = {
  creation: 'sv-koko-ori',
  reparation: 'sv-koko-sui',
  enfant: 'svc-doto-conseil',
};

const UN_JOUR_MS = 86_400_000;

type PrestationDuServeur = {
  id: string;
  name?: string;
  categoryId: string;
  durationMin?: number;
  priceMode?: PriceMode;
  hidePrice?: boolean;
  consultationAvant?: boolean;
  enabled?: boolean;
  archived?: boolean;
  /** Le maître que la prestation désigne, quand elle en désigne un. */
  master?: string;
  /** LA FENÊTRE APRÈS LA DERNIÈRE VENUE (7 novembre 2026) : GBÈJÍ™ Fidélité,
      de 4 à 6 semaines. Absent = aucune règle. */
  fenetreApresVenue?: FenetreApresVenue;
};

type CategorieDuServeur = { id: string; parentId?: string };

/** UNE PRESTATION SE RÉSERVE-T-ELLE EN LIGNE ? Active, non décochée pour le
    site, et soit une consultation, soit un geste d'un atelier réservable qui
    n'exige pas de consultation et n'est pas sur devis. */
function reservableSurLeSite(
  s: {
    id: string; categoryId: string; name?: string; priceMode?: PriceMode; hidePrice?: boolean;
    consultationAvant?: boolean; enabled?: boolean; archived?: boolean;
  },
  cats: { id: string; parentId?: string }[],
  masques: MasquesDuSite | undefined,
): boolean {
  if (s.enabled === false || s.archived) return false;
  if (masquePourLeSite(s, masques, cats)) return false;
  if (estUneConsultation(s, cats)) return true;
  if (exigeConsultation(s, cats) || priceModeOf(s) === 'devis') return false;
  const racine = racineOf(cats, s.categoryId)?.id ?? s.categoryId;
  return ATELIERS_RESERVABLES.includes(racine);
}

/* ── 2. L'AGENDA DU SERVEUR ─────────────────────────────────────────────
   Tout ce que le juge lit, mis en forme depuis les lignes que la fonction
   vient de lire en base : la branche (maîtres, fauteuils), `mnd_settings`
   (semaine, plafonds), `mnd_horaires_exceptions`, `mnd_vitrine_config`
   (masques du site, formules rapides), le catalogue et ses familles, les
   blocages, et les créneaux occupés (`creneaux_occupes`). Une valeur mal
   écrite en base se lit comme vide, jamais comme une panne. */
type AgendaDuServeur = {
  branchId: string;
  maitres: string[];
  /** Les fauteuils de la Maison. 0 = sans limite. */
  sieges: number;
  /** LES PLACES DE CHAQUE JOUR (18 novembre 2026), quand la fonction les a
      lues (`places_en_ligne_du`) : un jour absent garde `sieges`. */
  siegesDuJour?: Readonly<Record<string, number>>;
  capMaison: number;
  capMaitre: number;
  semaine: HeureDeLaSemaine[];
  exceptions: ExceptionDHoraire[];
  murs: MurPose[];
  occupes: CreneauOccupe[];
  /** Tout le catalogue, prestations éteintes comprises : le juge dit pourquoi. */
  services: PrestationDuServeur[];
  categories: CategorieDuServeur[];
  masques: MasquesDuSite;
  formules: { serviceIds: string[] }[];
};

type LignesDeLAgenda = {
  branche: { id: string; data?: unknown } | null | undefined;
  /** `mnd_settings.data` */
  reglages?: unknown;
  /** `mnd_horaires_exceptions.data` */
  exceptions?: unknown;
  /** `mnd_vitrine_config.data` */
  vitrine?: unknown;
  services?: readonly { id: string; data?: unknown }[] | null;
  categories?: readonly { id: string; data?: unknown }[] | null;
  blocages?: readonly { id?: string; data?: unknown }[] | null;
  /** Les lignes de `creneaux_occupes` : jour, maître, début, durée, lourde. */
  occupes?: readonly unknown[] | null;
  /** Les lignes de `places_en_ligne_du` (jour, places), quand la fonction
      les lit (WhatsApp, 18 novembre 2026). Absentes : `PLACES_EN_LIGNE`. */
  places?: readonly unknown[] | null;
};

function agendaDepuisLesLignes(l: LignesDeLAgenda): AgendaDuServeur | null {
  const objet = (v: unknown): Record<string, unknown> =>
    (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
  const chaine = (v: unknown): string =>
    (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
  const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const ids = (v: unknown): string[] => liste(v).filter((x): x is string => typeof x === 'string' && x !== '');
  /* Un entier écrit en nombre ou en texte, comme le lit le verrou (0125) ;
     illisible ou négatif : 0, c'est-à-dire sans limite. */
  const entier = (v: unknown): number => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d{1,4}(\.\d+)?\s*$/.test(v) ? Number(v) : Number.NaN;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  const MODES: readonly string[] = ['fixe', 'variable', 'devis'];

  const brancheId = chaine(l.branche?.id);
  if (!l.branche || !brancheId) return null;
  const branche = objet(l.branche.data);
  const reglages = objet(l.reglages);
  const vitrine = objet(l.vitrine);
  const masques = objet(vitrine.siteMasques);

  const semaine: HeureDeLaSemaine[] = liste(reglages.hours).map(objet)
    .filter((h) => chaine(h.key) !== '')
    .map((h) => ({ key: chaine(h.key), open: chaine(h.open), close: chaine(h.close), closed: !!h.closed }));
  const exceptions: ExceptionDHoraire[] = liste(l.exceptions).map(objet)
    .filter((e) => chaine(e.date) !== '')
    .map((e) => ({
      date: chaine(e.date),
      ...(chaine(e.staffId) ? { staffId: chaine(e.staffId) } : {}),
      ...(chaine(e.open) ? { open: chaine(e.open) } : {}),
      ...(chaine(e.close) ? { close: chaine(e.close) } : {}),
      closed: !!e.closed,
    }));
  const murs: MurPose[] = (l.blocages ?? []).map((b) => objet(objet(b).data))
    .filter((b) => chaine(b.branchId) !== '' && chaine(b.date) !== '')
    .map((b) => ({
      branchId: chaine(b.branchId),
      date: chaine(b.date),
      ...(chaine(b.master) ? { master: chaine(b.master) } : {}),
      ...(chaine(b.debut) ? { debut: chaine(b.debut) } : {}),
      ...(chaine(b.fin) ? { fin: chaine(b.fin) } : {}),
    }));
  const occupes: CreneauOccupe[] = (l.occupes ?? []).map(objet)
    .filter((c) => chaine(c.jour) !== '' && /^\d{1,2}:\d{2}/.test(chaine(c.debut)))
    .map((c) => {
      const d = Number(c.duree);
      /* « lourde » : plus de 300 locks (creneaux_occupes, deux têtes chez Team, 0283). */
      return { jour: chaine(c.jour), maitre: chaine(c.maitre), debut: chaine(c.debut), duree: Number.isFinite(d) && d >= 1 ? d : 60, ...(c.lourde === true ? { lourde: true } : {}) };
    });
  /* LES PLACES DE CHAQUE JOUR (18 novembre 2026) : un jour ISO et un entier
     d'au moins 1, rien d'autre ; la base (`places_en_ligne`) les borne déjà
     aux fauteuils, et son verrou relit les mêmes. */
  const siegesDuJour: Record<string, number> = {};
  for (const r of (l.places ?? []).map(objet)) {
    const n = Number(r.places);
    if (/^\d{4}-\d{2}-\d{2}$/.test(chaine(r.jour)) && Number.isInteger(n) && n >= 1) siegesDuJour[chaine(r.jour)] = n;
  }
  const services: PrestationDuServeur[] = (l.services ?? []).map((r) => {
    const d = objet(r.data);
    const duree = Number(d.durationMin);
    const mode = chaine(d.priceMode);
    return {
      id: chaine(r.id) || chaine(d.id),
      name: chaine(d.name),
      categoryId: chaine(d.categoryId),
      ...(d.durationMin !== undefined && d.durationMin !== null && d.durationMin !== '' && Number.isFinite(duree) && duree >= 0 ? { durationMin: duree } : {}),
      ...(MODES.includes(mode) ? { priceMode: mode as PriceMode } : {}),
      ...(d.hidePrice ? { hidePrice: true } : {}),
      ...(d.consultationAvant === true ? { consultationAvant: true } : {}),
      ...(d.enabled === false ? { enabled: false } : {}),
      ...(d.archived ? { archived: true } : {}),
      ...(chaine(d.master) ? { master: chaine(d.master) } : {}),
      ...(fenetreEnJours(objet(d.fenetreApresVenue) as FenetreApresVenue)
        ? { fenetreApresVenue: { deSemaines: Number(objet(d.fenetreApresVenue).deSemaines), aSemaines: Number(objet(d.fenetreApresVenue).aSemaines) } }
        : {}),
    };
  }).filter((s) => s.id !== '');
  const categories: CategorieDuServeur[] = (l.categories ?? []).map((r) => {
    const d = objet(r.data);
    return { id: chaine(r.id), ...(chaine(d.parentId) ? { parentId: chaine(d.parentId) } : {}) };
  }).filter((c) => c.id !== '');

  return {
    branchId: brancheId,
    maitres: ids(branche.masters),
    /* LES PLACES EN LIGNE, PAS LES FAUTEUILS — 24 octobre 2026 : cet agenda
       ne juge que les portes en ligne (le site, WhatsApp), et en ligne un
       rituel ne chevauche jamais un autre (`PLACES_EN_LIGNE`). Les fauteuils
       de la branche restent au comptoir. */
    sieges: PLACES_EN_LIGNE,
    ...(Object.keys(siegesDuJour).length > 0 ? { siegesDuJour } : {}),
    capMaison: entier(reglages.maxRdvParJourMaison),
    capMaitre: entier(reglages.maxRdvParJourMaitre),
    semaine,
    exceptions,
    murs,
    occupes,
    services,
    categories,
    masques: { services: ids(masques.services), categories: ids(masques.categories) },
    formules: liste(vitrine.formulesRapides).map(objet)
      .map((f) => ({ serviceIds: ids(f.serviceIds) }))
      .filter((f) => f.serviceIds.length > 0),
  };
}

/* ── 3. LE JOUR, À L'HEURE DE COTONOU ───────────────────────────────────
   UTC+1, toute l'année. Jamais l'horloge du serveur (UTC) : entre minuit et
   une heure à Cotonou, elle croit encore être la veille. */
const jourDeCotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);

/** Le jour `n` jours après `iso` (AAAA-MM-JJ). Illisible : chaîne vide. */
function isoApresJours(iso: string, n: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) ? new Date(t + n * UN_JOUR_MS).toISOString().slice(0, 10) : '';
}

/** Combien de jours d'ici (Cotonou) à `dateIso` : 1 = demain, 0 = aujourd'hui.
    Une date qui n'existe pas (le 31 février) rend NaN. */
function joursDEcart(dateIso: string, ms: number): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || isoApresJours(dateIso, 0) !== dateIso) return Number.NaN;
  return Math.round((Date.parse(`${dateIso}T00:00:00Z`) - Date.parse(`${jourDeCotonou(ms)}T00:00:00Z`)) / UN_JOUR_MS);
}

/* LA BORNE DE LA RÉSERVATION — 6 novembre 2026 (« Le calendrier du site »,
   maquette validée, « construis »). Elle était de quatre-vingt-dix jours
   glissants : le 6 novembre, février restait hors d'atteinte. Elle est
   désormais LE DERNIER JOUR DU TROISIÈME MOIS QUI SUIT le mois de Cotonou :
   ce mois et les trois suivants, la borne de Ma Couronne. Le 6 novembre 2026,
   le 28 février 2027 ; le 1er décembre, le 31 mars ; elle avance seule chaque
   mois. Le site la lit pour dessiner son calendrier, ce juge pour refuser, et
   `pose_si_libre` (0168) porte la même, comptée à Porto-Novo. */
/** Le dernier jour qui se réserve, vu d'`aujourdhuiIso` (le jour de Cotonou,
    AAAA-MM-JJ). Illisible : chaîne vide. */
function finDeLaReservation(aujourdhuiIso: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(aujourdhuiIso ?? ''));
  if (!m) return '';
  /* Le jour zéro du quatrième mois qui suit est le dernier du troisième. */
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + 4, 0)).toISOString().slice(0, 10);
}

/** Les jours d'ici (Cotonou) à la borne : de 89 à 122 selon le mois. */
function joursDeLaFenetre(ms: number): number {
  const n = joursDEcart(finDeLaReservation(jourDeCotonou(ms)), ms);
  return Number.isFinite(n) ? n : 0;
}

/* ── 4. LE JUGE ─────────────────────────────────────────────────────────
   Les codes sont ceux que le site sait déjà dire (`creneau_*`, `prestation_*`),
   plus `consultation_requise`. */
type RefusDeLaPlace =
  | 'creneau_invalide' | 'creneau_hors_fenetre' | 'creneau_ferme'
  | 'prestation_inconnue' | 'prestation_retiree' | 'consultation_requise'
  | 'creneau_hors_ouverture' | 'creneau_plafond' | 'creneau_pris'
  | 'prestation_hors_fenetre';

/** `derniereVenue` : le jour du rendez-vous honoré le plus récent de la cliente
    avant `date` (`derniereVenueAvant`), `null` si elle n'en a aucun. LE JUGE NE
    LA LIT PAS : l'appelant la lit en base. Un geste à fenêtre
    (`fenetreApresVenue`) sans cette valeur est refusé : une cliente qu'on ne
    sait pas situer n'a pas de venue à compter. */
/** Les places en ligne d'un jour : celles lues pour ce jour, sinon celles de l'agenda. */
function siegesDe(agenda: AgendaDuServeur, iso: string): number {
  const lu = agenda.siegesDuJour?.[iso];
  return typeof lu === 'number' && Number.isInteger(lu) && lu >= 0 ? lu : agenda.sieges;
}

/** `lourde` : la tête de la nouvelle venue, plus de 300 locks (deux têtes chez Team, 18 novembre 2026 ; 300 depuis le 3 décembre 2026). Absent : une petite tête. */
type DemandeDePlace = { date: string; time: string; serviceIds: readonly string[]; derniereVenue?: string | null; lourde?: boolean };

/** La place tient : sa durée, et les maîtres LIBRES à cette heure, dans
    l'ordre de la Maison (le verrou prend le premier encore libre). */
type VerdictDeLaPlace =
  | { ok: true; dureeMin: number; maitres: string[] }
  | { ok: false; erreur: RefusDeLaPlace };

/** Une place proposée : un jour et une heure, jamais un maître. */
type PlaceDuServeur = { iso: string; heure: string };

/** Les minutes écoulées depuis minuit, à Cotonou (UTC+1, sans heure d'été). */
const minutesDeCotonou = (ms: number): number => Math.floor((((ms + 3_600_000) % UN_JOUR_MS) + UN_JOUR_MS) % UN_JOUR_MS / 60_000);

/** LA FORME ET LA FENÊTRE, avant toute lecture : un appel mal formé ne coûte
    rien à la base. Jamais après la borne (`finDeLaReservation`).

    LE JOUR MÊME, SUR LE SITE SEULEMENT (12 novembre 2026, Yéman au
    sélecteur : « Ouvrir le jour même », « Aucun délai ») : le site propose
    aujourd'hui les heures pas encore commencées à Cotonou, et `jourMeme` les
    laisse passer. Sans lui (WhatsApp, l'Assistant Maison), jamais le jour
    même : la Maison prépare la venue. */
function laPlaceEstRecevable(p: { date: string; time: string }, ms: number, jourMeme = false): RefusDeLaPlace | null {
  const m = /^(\d{2}):(\d{2})$/.exec(String(p.time ?? ''));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return 'creneau_invalide';
  const ecart = joursDEcart(String(p.date ?? ''), ms);
  if (Number.isNaN(ecart)) return 'creneau_invalide';
  const aujourdhuiPasEncoreCommence = jourMeme && ecart === 0 && Number(m[1]) * 60 + Number(m[2]) > minutesDeCotonou(ms);
  if ((ecart < 1 && !aujourdhuiPasEncoreCommence) || ecart > joursDeLaFenetre(ms)) return 'creneau_hors_fenetre';
  return null;
}

/** LES GESTES : tous connus et actifs, aucun qui exige une consultation
    (sauf la consultation elle-même), tous ouverts à la réservation en ligne. */
function lesGestesSeReservent(
  agenda: AgendaDuServeur, serviceIds: readonly string[],
  /* LA FENÊTRE (7 novembre 2026) : le jour du rendez-vous et la dernière venue
     de la cliente. Sans eux, un geste à fenêtre ne se réserve pas. */
  quand?: { date?: string; derniereVenue?: string | null },
): RefusDeLaPlace | null {
  if (serviceIds.length === 0) return 'prestation_inconnue';
  const gestes = serviceIds.map((id) => agenda.services.find((s) => s.id === id));
  const connus = gestes.filter((s): s is PrestationDuServeur => !!s && s.enabled !== false && !s.archived);
  if (connus.length !== serviceIds.length) return 'prestation_inconnue';
  const cats = agenda.categories;
  if (connus.some((s) => !estUneConsultation(s, cats) && exigeConsultation(s, cats))) return 'consultation_requise';
  if (connus.some((s) => !reservableSurLeSite(s, cats, agenda.masques))) return 'prestation_retiree';
  if (connus.some((s) => s.fenetreApresVenue && !dansLaFenetreDeVenue(s.fenetreApresVenue, quand?.date, quand?.derniereVenue))) return 'prestation_hors_fenetre';
  return null;
}

/** LES MAÎTRES À ESSAYER, comme le site (`heuresLibres`) : celui que désigne
    une prestation s'il y en a un, sinon ceux de la Maison, sinon le libellé
    vide d'une branche qui n'en déclare aucun. */
function maitresDuRituel(agenda: AgendaDuServeur, serviceIds: readonly string[]): string[] {
  /* LES SÍNSIN CHEZ TEAM (24 octobre 2026) : un SÍNSIN dans la venue, et
     c'est Team, seul. */
  if (serviceIds.some((id) => estUnSinsin(agenda.services.find((s) => s.id === id)?.name))) return [MAITRE_DES_SINSIN];
  const designes = serviceIds
    .map((id) => agenda.services.find((s) => s.id === id)?.master)
    .filter((m): m is string => !!m);
  if (designes.length > 0) return [...new Set(designes)];
  return agenda.maitres.length > 0 ? [...agenda.maitres] : [''];
}

/** LA PLACE TIENT-ELLE ? Tout ce que le site montrait, revérifié sur
    l'instantané que la fonction vient de lire. Le verrou (`pose_si_libre`)
    rejoue le plafond, les fauteuils et les maîtres sous verrou. `jourMeme` :
    le site seul (`laPlaceEstRecevable`). */
function laPlaceTient(agenda: AgendaDuServeur, p: DemandeDePlace, ms: number, jourMeme = false): VerdictDeLaPlace {
  const recevable = laPlaceEstRecevable(p, ms, jourMeme);
  if (recevable) return { ok: false, erreur: recevable };
  /* Sans semaine connue, le jour est fermé : mieux vaut un rappel qu'un
     lundi ouvert que la Maison ferme. */
  const fenetre = ouvertureDuJour(p.date, agenda.semaine, agenda.exceptions);
  if (fenetre.closed) return { ok: false, erreur: 'creneau_ferme' };
  const gestes = lesGestesSeReservent(agenda, p.serviceIds, { date: p.date, derniereVenue: p.derniereVenue });
  if (gestes) return { ok: false, erreur: gestes };

  const dureeMin = dureeDesPrestations(p.serviceIds, agenda.services);
  const debut = minutesDeHhmm(p.time);
  const fin = debut + dureeMin;
  /* LE PREMIER RENDEZ-VOUS, 08:30 (17 novembre 2026) : la liste des heures
     (`creneauxLibres`) commençait déjà à 08:30, mais ce juge, lui, acceptait
     encore 08:00 un jour ouvert à 08:00. Une page du site restée en cache,
     Ma Couronne installée ou un envoi direct passait donc. La règle se juge
     ICI, là où le rendez-vous est accepté.
     FINIR APRÈS LA FERMETURE (3 décembre 2026) : le jour même, et en
     décembre, un rituel qui commence avant la fermeture peut finir jusqu'à
     une heure après (`depassementDeLaFermeture`). */
  const finAuPlus = fenetre.closeMin + depassementDeLaFermeture(p.date, jourDeCotonou(ms));
  if (debut < Math.max(fenetre.openMin, PREMIER_RENDEZ_VOUS_MIN) || debut >= fenetre.closeMin || fin > finAuPlus) return { ok: false, erreur: 'creneau_hors_ouverture' };

  const duJour = occupesDuJour(agenda.occupes, p.date);
  /* Le plafond de la Maison : ses rendez-vous du jour, tous maîtres confondus. */
  if (agenda.capMaison > 0 && duJour.length >= agenda.capMaison) return { ok: false, erreur: 'creneau_plafond' };
  /* LES FAUTEUILS : le maître peut être libre, la Maison pleine. Un petit
     service et un seul voisin ne prennent qu'une place (20 novembre 2026). */
  const sieges = siegesDe(agenda, p.date);
  if (sieges > 0
    && placesPrises(dureeMin, duJour.filter((a) => debut < a.debutMin + a.dureeMin && fin > a.debutMin)) > sieges) {
    return { ok: false, erreur: 'creneau_pris' };
  }

  /* LES MAÎTRES LIBRES, tous, dans l'ordre : jamais le premier sans regarder. */
  const candidats = maitresDuRituel(agenda, p.serviceIds);
  const libres: string[] = [];
  /* Un maître seul à cette heure passe avant Team qui partage. */
  const partages: string[] = [];
  let plafonnes = 0;
  for (const m of candidats) {
    const siens = duJour.filter((a) => a.maitre === m);
    if (agenda.capMaitre > 0 && siens.length >= agenda.capMaitre) {
      plafonnes += 1;
      continue;
    }
    /* DEUX TÊTES CHEZ TEAM (18 novembre 2026) : un rendez-vous de Team que
       l'une des deux petites têtes rend partageable ne bloque pas ; deux au
       plus chez lui à la même heure. Un autre maître, une cliente à la fois.
       Un petit service partage aussi l'heure (20 novembre 2026). */
    const chevauchent = siens.filter((a) => debut < a.debutMin + a.dureeMin && fin > a.debutMin);
    const occupe = chevauchent.some((a) => bloqueLaVenue(m, p.lourde, a, dureeMin))
      || chevauchent.length >= DEUX_TETES_AU_PLUS
      || plagesBloquees(agenda.murs, agenda.branchId, p.date, m).some(([s, e]) => debut < e && fin > s);
    if (!occupe) (chevauchent.length === 0 ? libres : partages).push(m);
  }
  if (libres.length + partages.length === 0) return { ok: false, erreur: plafonnes === candidats.length ? 'creneau_plafond' : 'creneau_pris' };
  return { ok: true, dureeMin, maitres: [...libres, ...partages] };
}

/** LES PLACES LIBRES, de demain (à Cotonou) à l'horizon, rangées dans le
    temps : les heures que le site montrerait, jour par jour (le même
    `creneauxLibres`, maître par maître, fauteuils, plafonds et murs compris).
    Des gestes qui ne se réservent pas en ligne n'ont aucune place. */
function placesLibres(
  agenda: AgendaDuServeur, serviceIds: readonly string[], ms: number, horizonJours = 14,
  /* La dernière venue de la cliente (7 novembre 2026) : un geste à fenêtre ne
     propose que les jours qui tombent dedans. */
  derniereVenue?: string | null,
  /* Sa tête : plus de 300 locks (deux têtes chez Team, 18 novembre 2026 ; 300 depuis le 3 décembre). */
  lourde?: boolean,
): PlaceDuServeur[] {
  const sansFenetre = lesGestesSeReservent(agenda, serviceIds, { derniereVenue, date: 'avant' });
  if (sansFenetre && sansFenetre !== 'prestation_hors_fenetre') return [];
  const voulu = Math.round(Number(horizonJours));
  const n = Math.max(1, Math.min(joursDeLaFenetre(ms), Number.isFinite(voulu) && voulu > 0 ? voulu : 14));
  const durationMin = dureeDesPrestations(serviceIds, agenda.services);
  const maitres = maitresDuRituel(agenda, serviceIds);
  const aujourdhui = jourDeCotonou(ms);
  const out: PlaceDuServeur[] = [];
  for (let i = 1; i <= n; i += 1) {
    const iso = isoApresJours(aujourdhui, i);
    if (lesGestesSeReservent(agenda, serviceIds, { date: iso, derniereVenue })) continue;
    const opening = ouvertureDuJour(iso, agenda.semaine, agenda.exceptions);
    if (opening.closed) continue;
    const occupes = occupesDuJour(agenda.occupes, iso);
    const heures = new Set<string>();
    for (const master of maitres) {
      const libres = creneauxLibres({
        opening,
        durationMin,
        occupes,
        bloques: plagesBloquees(agenda.murs, agenda.branchId, iso, master),
        master,
        capMaison: agenda.capMaison,
        capMaitre: agenda.capMaitre,
        capSimultane: siegesDe(agenda, iso),
        maintenantMin: null,
        depassementMin: depassementDeLaFermeture(iso, aujourdhui),
        ...(lourde ? { lourde: true } : {}),
      });
      for (const h of libres) heures.add(h);
    }
    for (const heure of [...heures].sort()) out.push({ iso, heure });
  }
  return out;
}
/* ⟨/place-du-serveur⟩ */

export {
  ATELIERS_RESERVABLES, CONSULTATION_PAR_PARCOURS,
  reservableSurLeSite, agendaDepuisLesLignes, jourDeCotonou, minutesDeCotonou, isoApresJours, joursDEcart, finDeLaReservation, joursDeLaFenetre,
  laPlaceEstRecevable, lesGestesSeReservent, maitresDuRituel, laPlaceTient, placesLibres, siegesDe,
};
export type {
  PrestationDuServeur, CategorieDuServeur, AgendaDuServeur, LignesDeLAgenda,
  RefusDeLaPlace, DemandeDePlace, VerdictDeLaPlace, PlaceDuServeur,
};
