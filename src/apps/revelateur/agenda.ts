import type { FormuleRapide } from '../../shared/reservation-express';
import {
  carteDesPlaces, creneauxLibres, depassementDeLaFermeture, dureeDesPrestations, estUnSinsin, MAITRE_DES_SINSIN, minutesDeHhmm, occupesDuJour, ouvertureDuJour, placesDuJour, plagesBloquees,
  type CarteDesPlaces, type CreneauOccupe, type ExceptionDHoraire, type HeureDeLaSemaine, type MurPose,
} from '../../shared/agenda-pur';
import { estUneConsultation, type MasquesDuSite } from '../../shared/catalogue-pur';
import { porteDuBesoin, type Besoin } from '../../shared/qualification';
import { ATELIERS_RESERVABLES, CONSULTATION_PAR_PARCOURS, finDeLaReservation, minutesDeCotonou, reservableSurLeSite } from '../../shared/place-du-serveur';
import { famillesDeLaPorteDuSite } from '../../shared/rendez-vous-en-attente-pur';
import type { Bande } from './prix-calibre';
import { client } from './maison';
import { litToutesLesPages } from '../../shared/lecture-entiere';
import { assembleLAgenda, type LigneLue } from './agenda-assemble';
import { estUnGesteDeLaCouleur, titreDeLaFamille } from './couleur-pure';
import { carteDesRemises, type CarteDesRemises } from './places-du-site-pur';

/* LE CALENDRIER DU SITE, SANS COMPTE — 17 septembre 2026.

   « Est-ce possible de réserver directement sans passer par WhatsApp ? »
   (Yéman). Oui : tout ce qu'il faut pour dessiner un calendrier honnête est
   déjà lisible par la clé publique, et rien de plus.

     • le catalogue et ses durées      `catalog_services` (0006)
     • la Maison et ses maîtres        `branches` (0006)
     • les heures et les fermetures    `mnd_settings`, `mnd_horaires_exceptions`
     • les murs posés à la main        `blocages` (0042)
     • les créneaux déjà pris          `creneaux_occupes` (0079)

   La dernière est une fonction faite exprès : elle rend un jour, un maître,
   une heure et une durée. Aucun nom, aucune prestation, aucun montant. On
   dessine le mur, jamais ce qu'il y a derrière.

   ÉCRIRE, EN REVANCHE, NE SE FAIT PAS D'ICI : `appointments` n'accepte aucune
   écriture anonyme, et c'est juste. C'est la fonction Edge `demande-submit`
   qui pose le rendez-vous, avec la clé de service, après avoir REVÉRIFIÉ le
   créneau. Cet écran propose ; le serveur dispose. */

export type PrestationPublique = {
  id: string;
  name: string;
  categoryId: string;
  durationMin?: number;
  /* CE QUI FAIT LE PRIX SELON LE CALIBRE — 28 septembre 2026 : les mêmes
     champs que le Trône, lus tels quels dans la ligne du catalogue. Voir
     `prix-calibre.ts`, qui les lit. */
  scalesWithModel?: boolean;
  priceFloors?: Record<string, number>;
  bandId?: string;
  bandIds?: string[];
  /** LA FENÊTRE APRÈS LA DERNIÈRE VENUE (7 novembre 2026) : un pack qui la
      porte (GBÈJÍ™ Fidélité, de 4 à 6 semaines) ne se propose pas sur le site
      public, qui ne sait pas situer la visiteuse. Le serveur le refuse aussi. */
  fenetreApresVenue?: { deSemaines: number; aSemaines: number };
  ratePerLock?: number;
  tarifMode?: 'lock' | 'calibre';
  prixParLongueur?: Partial<Record<string, number>>;
  paliersDeLocks?: { auDela: number; prixXof: number }[];
  /** LE PRIX VIENT DU CATALOGUE, JAMAIS D'ICI — 17 septembre 2026. « Il faut
      mettre les prix pour que le client comprenne d'entrée de jeu » (Yéman).
      Un prix corrigé au Trône se corrige donc sur le site, le jour même. */
  priceXof?: number;
  priceMode?: 'fixe' | 'variable' | 'devis';
  hidePrice?: boolean;
  consultationAvant?: boolean;
  enabled?: boolean;
  archived?: boolean;
  master?: string;
  /** AUCUNE REMISE, D'AUCUNE SORTE — 4 novembre 2026 (le Rituel Sówà™) : la
      ligne garde son prix sous tout code et toute place (`gesteSansRemise`). */
  sansRemise?: boolean;
};

export type CategoriePublique = { id: string; label: string; fon?: string; parentId?: string; enabled?: boolean };

export type AgendaDeLaMaison = {
  branchId: string;
  maitres: string[];
  services: PrestationPublique[];
  categories: CategoriePublique[];
  semaine: HeureDeLaSemaine[];
  exceptions: ExceptionDHoraire[];
  murs: MurPose[];
  capMaison: number;
  capMaitre: number;
  /** Les fauteuils de la Maison : au-delà, plus d'heure, quel que soit le
      maître. C'est ce qui manquait au samedi plein (17 septembre 2026). */
  sieges: number;
  /** Ce que la Maison a décoché pour le site (régie de la Vitrine). */
  masques: MasquesDuSite;
  /** LE BARÈME DES CALIBRES — 28 septembre 2026 : les tranches de la Maison
      (`mnd_model_bands`), celles propres à une famille (`mnd_model_band_sets`)
      et l'interrupteur qui suspend le barème. Lisibles par la clé publique
      depuis la migration 0011 : c'est une grille tarifaire, rien de privé. */
  bandes: Bande[];
  bandSets: Record<string, Bande[]>;
  baremeSuspendu: boolean;
  /** LES FORMULES RAPIDES — 29 septembre 2026 : les venues que les clientes
      réservent le plus, posées par le Trône (useFormulesRapides). Absentes
      d'un agenda mis en cache avant ce jour : on les lit donc `?? []`. */
  formules?: FormuleRapide[];
  /** LA SAISON DU RETOUR AU PAYS (26 novembre 2026) : `mnd_settings.saisonDuRetour`,
      lue par la page /retour-au-pays/ (shared/retour-au-pays-pur). */
  saisonDuRetour?: unknown;
};

type Doc<T> = { key: string; data: T };

let promesse: Promise<AgendaDeLaMaison | null> | null = null;

/** Tout ce que le calendrier a besoin de savoir, lu une seule fois. */
/* SANS BRANCHE DONNÉE, LA BRANCHE VEDETTE — 28 septembre 2026. Les
   branches arrivent déjà dans le même lot que le reste : attendre `maison()`
   avant de lancer ce lot ajoutait un aller-retour entier à la base. La règle
   est celle de `maison()` : la vedette active, sinon la première. */
/* UNE LECTURE EN PANNE N'EST PAS UNE TABLE VIDE — 10 octobre 2026 (revue de
   code). Les cinq lectures ne regardaient jamais `error` : des réglages en
   panne fermaient chaque jour, des murs en panne rouvraient des heures
   bloquées, des branches en panne rendaient « La réservation en ligne n'est
   pas disponible », et ce faux agenda était gardé pour la vie de la page et
   mis en cache. Désormais une panne REJETTE, la promesse s'oublie (le
   prochain appel relit), et rien de faux n'entre au cache.

   LES MURS SE LISENT PAR PAGES, DEPUIS HIER À COTONOU : au-delà de mille
   lignes, un seul select rend une tranche sans le dire (voir
   lecture-entiere.ts) ; les murs passés ne servent à rien ici. */
export function agendaDeLaMaison(branchIdDonne?: string): Promise<AgendaDeLaMaison | null> {
  if (promesse) return promesse;
  const p = (async () => {
    const supabase = await client();
    if (!supabase) return null;
    const depuis = jourDeCotonou(Date.now() - 86_400_000);
    const [services, categories, docs, blocages, branches] = await Promise.all([
      supabase.from('catalog_services').select('id,data'),
      supabase.from('catalog_categories').select('id,data'),
      supabase.from('documents').select('key,data').in('key', ['mnd_settings', 'mnd_horaires_exceptions', 'mnd_vitrine_config', 'mnd_model_bands', 'mnd_model_band_sets']),
      litToutesLesPages<{ id: string; data: unknown }>((apres, taille) => {
        const q = supabase.from('blocages').select('id,data').gte('data->>date', depuis).order('id', { ascending: true }).limit(taille);
        return apres === null ? q : q.gt('id', apres);
      }),
      supabase.from('branches').select('id,data'),
    ]);
    const panne = services.error ?? categories.error ?? docs.error ?? blocages.error ?? branches.error;
    if (panne) throw new Error(`agenda illisible : ${panne.message}`);
    /* L'ASSEMBLAGE VIT DANS agenda-assemble.ts (11 octobre 2026) : la même règle
       sert à la construction, qui écrit l'agenda dans la page. */
    return assembleLAgenda({
      services: (services.data ?? []) as LigneLue[],
      categories: (categories.data ?? []) as LigneLue[],
      docs: (docs.data ?? []) as LigneLue[],
      blocages: (blocages.data ?? []) as LigneLue[],
      branches: (branches.data ?? []) as LigneLue[],
    }, branchIdDonne);
  })();
  promesse = p;
  p.catch(() => { if (promesse === p) promesse = null; });
  return p;
}

/** Les créneaux déjà pris d'une période. ELLE ÉCHOUE OUVERT, comme Ma
    Couronne : si la fonction n'est pas posée ou si le réseau tombe, on rend
    une liste vide. Mieux vaut proposer une heure déjà prise, que le serveur
    refusera à l'écriture, que de fermer le salon tout entier. */
/* LE CALENDRIER DU SITE, EN UN SEUL ALLER-RETOUR — 28 septembre 2026. « Sur
   le site le calendrier prend du temps pour se charger » (Yéman). Il
   attendait trois réponses l'une après l'autre (la Maison, puis l'agenda,
   puis les créneaux pris), chacune d'environ six dixièmes de seconde depuis
   la base, davantage depuis Cotonou. Désormais :
     · l'agenda part seul, sans attendre la Maison (il lit la branche lui-même) ;
     · les créneaux pris partent EN MÊME TEMPS quand la branche est déjà
       connue de la visite précédente ;
     · l'agenda de la dernière visite s'affiche TOUT DE SUITE, puis se
       remplace par le frais. Le serveur revérifie de toute façon l'heure
       et le prix à l'envoi : un agenda d'hier ne peut rien réserver de faux ;
     · la page lance tout cela dès son ouverture (main.ts), pendant que le
       code du calendrier se télécharge encore. */
const CLE_AGENDA = 'mnd_site_agenda_v1';
const CLE_BRANCHE = 'mnd_site_branche';

export function agendaEnCache(): AgendaDeLaMaison | null {
  try {
    const brut = localStorage.getItem(CLE_AGENDA);
    return brut ? (JSON.parse(brut) as AgendaDeLaMaison) : null;
  } catch { return null; }
}

/* LES CRÉNEAUX PRIS PARTENT DÈS L'OUVERTURE — 11 octobre 2026 (vitesse). La
   page de réservation écrit sa branche (agenda-assemble, dans la page) :
   main.ts lance cette lecture avant tout le reste, par un simple fetch, et
   calendrierDuSite la retrouve ici au lieu de la refaire. */
let occupesEnRoute: { cle: string; promesse: Promise<CreneauOccupe[]> } | null = null;
export function prechargeLesOccupes(branchId: string, du: string, au: string): Promise<CreneauOccupe[]> {
  const cle = `${branchId}|${du}|${au}`;
  if (occupesEnRoute?.cle === cle) return occupesEnRoute.promesse;
  const promesse = creneauxOccupes(branchId, du, au);
  occupesEnRoute = { cle, promesse };
  promesse.catch(() => { if (occupesEnRoute?.promesse === promesse) occupesEnRoute = null; });
  return promesse;
}

type CalendrierDuSite = { agenda: AgendaDeLaMaison | null; occupes: CreneauOccupe[]; places: CarteDesPlaces; remises: CarteDesRemises };
let calendrier: Promise<CalendrierDuSite> | null = null;
export function calendrierDuSite(du: string, au: string, brancheConnue?: string): Promise<CalendrierDuSite> {
  if (calendrier) return calendrier;
  const c = (async () => {
    let devine = brancheConnue ?? '';
    if (!devine) { try { devine = localStorage.getItem(CLE_BRANCHE) ?? ''; } catch { /* pas de stockage */ } }
    const pris = devine ? prechargeLesOccupes(devine, du, au) : null;
    /* Les places du jour partent en même temps que les murs (2 novembre 2026). */
    const lesPlaces = devine ? placesEnLigne(devine, du, au) : null;
    /* Les places limitées de la remise aussi (4 novembre 2026). */
    const lesRemises = devine ? placesDeLaRemise(devine, du, au) : null;
    const agenda = await agendaDeLaMaison();
    if (!agenda) return { agenda: null, occupes: [], places: {}, remises: {} };
    try {
      localStorage.setItem(CLE_AGENDA, JSON.stringify(agenda));
      localStorage.setItem(CLE_BRANCHE, agenda.branchId);
    } catch { /* tant pis */ }
    const [occupes, places, remises] = await Promise.all([
      pris && devine === agenda.branchId ? pris : creneauxOccupes(agenda.branchId, du, au),
      lesPlaces && devine === agenda.branchId ? lesPlaces : placesEnLigne(agenda.branchId, du, au),
      lesRemises && devine === agenda.branchId ? lesRemises : placesDeLaRemise(agenda.branchId, du, au),
    ]);
    return { agenda, occupes, places, remises };
  })();
  /* Un échec s'oublie : l'îlot qui rappelle relit, au lieu de recevoir la
     même promesse rejetée pour la vie de la page (10 octobre 2026). */
  calendrier = c;
  c.catch(() => { if (calendrier === c) calendrier = null; });
  return c;
}

/* L'HORIZON DU SITE — 6 novembre 2026 (« Le calendrier du site », maquette
   validée, « construis »). Vingt et un jours en bande devenaient ce mois et
   les trois suivants, en grille, comme Ma Couronne : de DEMAIN à Cotonou
   (jamais le jour même) jusqu'au dernier jour du troisième mois qui suit. Le
   6 novembre 2026, du 7 novembre au 28 février 2027 ; l'horizon avance seul
   chaque mois.

   LA BORNE EST CELLE DU SERVEUR (`finDeLaReservation`, place-du-serveur) :
   un jour que le site propose, le juge l'accepte, et `pose_si_libre` (0168)
   aussi. Et c'est LA MÊME FONCTION qu'appellent main.ts, qui précharge les
   créneaux pris dès l'ouverture, et l'îlot : la clé du préchargement
   (`branche|du|au`) est la même des deux côtés, rien ne se lit deux fois.

   TOUT L'HORIZON D'UN COUP, comme les vingt et un jours d'avant : quatre mois
   de créneaux pris tiennent en quelques dizaines de lignes (mesuré le
   6 novembre 2026, loin du plafond de mille), un jour par ligne pour les
   places. Changer de mois n'attend rien.

   LE JOUR MÊME (12 novembre 2026, Yéman au sélecteur : « Ouvrir le jour
   même », « Aucun délai ») : l'horizon commence AUJOURD'HUI à Cotonou. Ses
   heures déjà commencées tombent dans `heuresLibres` ; le juge du serveur
   (`laPlaceEstRecevable`, `jourMeme`) et `pose_si_libre` (0203) acceptent
   les autres, pour le site seulement. */
export function horizonDuSite(maintenant: Date = new Date()): { du: string; au: string; jours: string[] } {
  const aujourdhui = jourDeCotonou(maintenant.getTime());
  const au = finDeLaReservation(aujourdhui);
  const jours: string[] = [];
  const d = new Date(`${aujourdhui}T12:00:00Z`);
  for (let i = 0; i < 130; i += 1) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > au) break;
    jours.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return { du: jours[0] ?? au, au, jours };
}

/** Le jour est-il fermé à la Maison (dimanche, lundi, journée fermée des
    Paramètres) ? La règle du juge (`ouvertureDuJour`). */
export const jourFermeALaMaison = (agenda: Pick<AgendaDeLaMaison, 'semaine' | 'exceptions'>, iso: string): boolean =>
  ouvertureDuJour(iso, agenda.semaine, agenda.exceptions).closed;

/* PAR UN SIMPLE FETCH — 11 octobre 2026 (vitesse) : un appel de fonction
   anonyme n'a pas besoin de la bibliothèque Supabase (210 Ko), qui arrivait
   après tout le reste sur un téléphone lent. La même adresse, la même clef
   publique. ET ELLE ÉCHOUE FERMÉ désormais : une liste vide sur une panne
   montrait toutes les heures libres (un faux affichage, que le serveur
   refusait ensuite) ; une panne REJETTE, et l'écran dit que les places ne
   se chargent pas, WhatsApp à côté. Sans adresse connue, le client, comme
   avant. */
const ADRESSE_DE_LA_BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
const CLEF_PUBLIQUE = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export async function creneauxOccupes(branchId: string, du: string, au: string): Promise<CreneauOccupe[]> {
  if (ADRESSE_DE_LA_BASE && CLEF_PUBLIQUE) {
    const r = await fetch(`${ADRESSE_DE_LA_BASE}/rest/v1/rpc/creneaux_occupes`, {
      method: 'POST',
      headers: { apikey: CLEF_PUBLIQUE, Authorization: `Bearer ${CLEF_PUBLIQUE}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_branch: branchId, p_du: du, p_au: au }),
    });
    if (!r.ok) throw new Error(`creneaux_occupes : HTTP ${r.status}`);
    const data: unknown = await r.json();
    return Array.isArray(data) ? (data as CreneauOccupe[]) : [];
  }
  const supabase = await client();
  if (!supabase) throw new Error('creneaux_occupes : sans client');
  const { data, error } = await supabase.rpc('creneaux_occupes', { p_branch: branchId, p_du: du, p_au: au });
  if (error) throw new Error(`creneaux_occupes : ${error.message}`);
  return (data ?? []) as CreneauOccupe[];
}

/** LES PLACES EN LIGNE DE CHAQUE JOUR — 2 novembre 2026 (le second fauteuil,
    du mardi au vendredi). `places_en_ligne_du` (0152) rend un nombre par
    jour, rien d'autre : ni nom, ni planning.

    ELLE NE REJETTE JAMAIS : une panne, ou la fonction pas encore posée,
    rend une carte vide, et chaque jour garde UNE place (la règle du 24
    octobre 2026). Le calendrier ne se ferme pas pour autant, et il ne promet
    jamais une seconde place que la base refuserait. */
export async function placesEnLigne(branchId: string, du: string, au: string): Promise<CarteDesPlaces> {
  try {
    if (ADRESSE_DE_LA_BASE && CLEF_PUBLIQUE) {
      const r = await fetch(`${ADRESSE_DE_LA_BASE}/rest/v1/rpc/places_en_ligne_du`, {
        method: 'POST',
        headers: { apikey: CLEF_PUBLIQUE, Authorization: `Bearer ${CLEF_PUBLIQUE}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_branch: branchId, p_debut: du, p_fin: au }),
      });
      return r.ok ? carteDesPlaces(await r.json()) : {};
    }
    const supabase = await client();
    if (!supabase) return {};
    const { data, error } = await supabase.rpc('places_en_ligne_du', { p_branch: branchId, p_debut: du, p_fin: au });
    return error ? {} : carteDesPlaces(data);
  } catch {
    return {};
  }
}

/** LES PLACES LIMITÉES DE LA REMISE — 4 novembre 2026 (`places_de_la_remise`,
    0154) : par jour et par offre à places, le nombre de places qui restent,
    rien d'autre (ni nom, ni rendez-vous). Lue comme `placesEnLigne`, sur la
    même fenêtre ; la base borne elle-même l'horizon de l'offre.

    ELLE NE REJETTE JAMAIS, ET ÉCHOUE FERMÉ : une panne, ou la fonction pas
    encore posée, rend une carte vide, et une carte vide ne remise aucun jour.
    Le calendrier, lui, reste entier : seules les places de la remise
    manquent. */
export async function placesDeLaRemise(branchId: string, du: string, au: string): Promise<CarteDesRemises> {
  try {
    if (ADRESSE_DE_LA_BASE && CLEF_PUBLIQUE) {
      const r = await fetch(`${ADRESSE_DE_LA_BASE}/rest/v1/rpc/places_de_la_remise`, {
        method: 'POST',
        headers: { apikey: CLEF_PUBLIQUE, Authorization: `Bearer ${CLEF_PUBLIQUE}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_branch: branchId, p_debut: du, p_fin: au }),
      });
      return r.ok ? carteDesRemises(await r.json()) : {};
    }
    const supabase = await client();
    if (!supabase) return {};
    const { data, error } = await supabase.rpc('places_de_la_remise', { p_branch: branchId, p_debut: du, p_fin: au });
    return error ? {} : carteDesRemises(data);
  } catch {
    return {};
  }
}

/** Les heures libres d'un jour, pour un rituel donné. Le maître est celui de
    la prestation quand elle en désigne un, sinon chacun de ceux de la Maison :
    une heure libre chez l'un suffit à la proposer. */
export function heuresLibres(o: {
  agenda: AgendaDeLaMaison;
  dateIso: string;
  serviceIds: string[];
  occupes: readonly CreneauOccupe[];
  /** Les places en ligne par jour (`placesEnLigne`) ; absentes, une place. */
  places?: CarteDesPlaces;
  maintenant?: Date;
  /** Sa tête, d'après le calibre annoncé : 150 locks ou plus (deux têtes chez
      Team, 18 novembre 2026). Le serveur juge le même compte. */
  lourde?: boolean;
}): { heure: string; maitre: string }[] {
  const { agenda, dateIso, serviceIds } = o;
  const opening = ouvertureDuJour(dateIso, agenda.semaine, agenda.exceptions);
  if (opening.closed) return [];
  const durationMin = dureeDesPrestations(serviceIds, agenda.services);
  const occupes = occupesDuJour(o.occupes, dateIso);
  /* AUJOURD'HUI ET L'HEURE, À COTONOU (12 novembre 2026) : le jour même
     s'ouvre, et ses heures déjà commencées tombent. L'horloge de la visiteuse
     ne compte pas : à Paris ou à Abidjan, le salon garde son heure. Une heure
     qui commence à l'instant même est déjà passée (`creneauxLibres`). */
  const maintenant = o.maintenant ?? new Date();
  const aujourdHui = dateIso === jourDeCotonou(maintenant.getTime());
  const maintenantMin = aujourdHui ? minutesDeCotonou(maintenant.getTime()) : null;

  const demandes = serviceIds.map((id) => agenda.services.find((s) => s.id === id)?.master).filter(Boolean) as string[];
  /* Les SÍNSIN chez Team, seul (24 octobre 2026). */
  const sinsin = serviceIds.some((id) => estUnSinsin(agenda.services.find((s) => s.id === id)?.name));
  const maitres = sinsin ? [MAITRE_DES_SINSIN]
    : demandes.length > 0 ? [...new Set(demandes)] : (agenda.maitres.length > 0 ? agenda.maitres : ['']);

  /* En ligne, un seul rituel à la fois (24 octobre 2026) ; du mardi au
     vendredi, le second fauteuil quand la base le laisse (2 novembre 2026),
     jamais plus que les fauteuils de la branche. Les maîtres restent jugés un
     par un : un SÍNSIN ne cherche que Team, et Team déjà au fauteuil n'ouvre
     rien ; un autre geste prend alors le second fauteuil, côté Expert. */
  const places = placesDuJour(o.places, dateIso, agenda.sieges);
  const seulA = (maitre: string, h: string): boolean => {
    const d = minutesDeHhmm(h);
    return !occupes.some((a) => a.maitre === maitre && d < a.debutMin + a.dureeMin && d + durationMin > a.debutMin);
  };
  const parHeure = new Map<string, string>();
  for (const maitre of maitres) {
    const heures = creneauxLibres({
      opening,
      durationMin,
      occupes,
      bloques: plagesBloquees(agenda.murs, agenda.branchId, dateIso, maitre),
      master: maitre,
      capMaison: agenda.capMaison,
      capMaitre: agenda.capMaitre,
      capSimultane: places,
      maintenantMin,
      /* Finir apres la fermeture, le jour meme et en decembre (3 decembre 2026) : la meme regle que le juge du serveur. */
      depassementMin: depassementDeLaFermeture(dateIso, jourDeCotonou(maintenant.getTime())),
      ...(o.lourde ? { lourde: true } : {}),
    });
    /* Un maître seul à cette heure passe avant Team qui partage (deux têtes
       chez Team, 18 novembre 2026), comme le juge et le verrou. */
    for (const h of heures) {
      const deja = parHeure.get(h);
      if (!deja || (!seulA(deja, h) && seulA(maitre, h))) parHeure.set(h, maitre);
    }
  }
  return [...parHeure.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([heure, maitre]) => ({ heure, maitre }));
}

export const isoDuJour = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Les `n` prochains jours à partir de demain : on ne propose pas le jour
    même, la Maison a besoin de préparer la venue.

    DEMAIN À COTONOU, PAS CHEZ LA VISITEUSE — 10 octobre 2026 (revue de
    code). Le serveur juge l'écart en jours de Cotonou (UTC+1, sans heure
    d'été, `jourDeCotonou` de place-du-serveur) : à 23 h 30 à Londres, il est
    déjà 0 h 30 le lendemain au Bénin, et le « demain » de la visiteuse était
    refusé, heure après heure. */
export function prochainsJours(n: number, maintenant: Date = new Date()): string[] {
  const aujourdhui = jourDeCotonou(maintenant.getTime());
  const out: string[] = [];
  for (let i = 1; i <= n; i += 1) {
    const d = new Date(`${aujourdhui}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Le jour qu'il est à Cotonou à cet instant (UTC+1 toute l'année). */
const jourDeCotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);

const JOURS_DITS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS_DITS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/* L'ANNÉE TOUJOURS — 10 octobre 2026. Une date de rendez-vous montrée à une
   cliente porte son année (demandé trois fois) : à l'écran « C'est réservé »,
   au-dessus des heures, et dans le message WhatsApp qu'elle envoie. */
export function jourDit(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return `${JOURS_DITS[d.getDay()]} ${d.getDate()} ${MOIS_DITS[d.getMonth()]} ${d.getFullYear()}`;
}

export const jourCourt = (iso: string): { lettre: string; chiffre: string } => {
  const d = new Date(`${iso}T00:00:00`);
  return { lettre: JOURS_DITS[d.getDay()].slice(0, 3), chiffre: String(d.getDate()) };
};


/* ══ CE QUE LE SITE OUVRE À LA RÉSERVATION ═════════════════════════
   Trois ateliers (l'Entretien, la Coloration, la décoloration), le défaisage
   pour cette porte seule (`famillesDeLaPorteDuSite`, 18 novembre 2026), et la
   consultation de chaque porte (le KÒKÒ Origine, le KÒKÒ Suivi, le Conseil et
   diagnostic). DEPUIS LE
   9 OCTOBRE 2026, LA RÈGLE VIT DANS `shared/place-du-serveur` : la même
   ligne sert à cet écran pour proposer, et au serveur (`demande-submit`,
   `whatsapp-automate`) pour refuser. Une règle tenue à deux endroits finit
   toujours par diverger, et c'est au comptoir qu'on l'apprend. Les deux
   constantes se ré-exportent ici : rien n'a changé d'adresse pour le site.

   POURQUOI PAS LES MASQUES DE LA VITRINE, qui sont pourtant lisibles ici :
   ils règlent la carte du comptoir et Ma Couronne, deux surfaces où la
   Maison a choisi de cacher le Diagnostic, la Création et la Renaissance.
   Les suivre aurait caché exactement ce que ce site doit faire réserver. */
export { ATELIERS_RESERVABLES, CONSULTATION_PAR_PARCOURS };

/** Les prestations que CETTE porte autorise à réserver. Vide = l'écran
    retombe sur la demande de rappel, jamais sur une page morte. */
export function prestationsReservables(agenda: AgendaDeLaMaison, besoin: Besoin): PrestationPublique[] {
  const cats = agenda.categories;
  /* CE QUE LA MAISON A DÉCOCHÉ NE SE PROPOSE PLUS (17 septembre 2026). Le
     même juge sert à `demande-submit`, qui REFUSE : sans lui, décocher ne
     serait qu'un décor. */
  /* Les familles que le serveur lit pour CETTE porte : le défaisage s'y réserve (18 novembre 2026). */
  const familles = famillesDeLaPorteDuSite(cats);
  const offert = (s: PrestationPublique) => reservableSurLeSite(s, familles, agenda.masques) && !s.fenetreApresVenue;
  if (porteDuBesoin(besoin) === 'consultation') {
    const consultations = agenda.services.filter((s) => estUneConsultation(s, cats) && offert(s));
    const sienne = CONSULTATION_PAR_PARCOURS[besoin];
    const laSienne = sienne ? consultations.filter((s) => s.id === sienne) : [];
    /* Sa consultation si elle existe encore, sinon toutes : on ne ferme
       jamais la porte sur un identifiant qui a changé de nom. */
    return laSienne.length > 0 ? laSienne : consultations;
  }
  /* Un geste d'un atelier réservable, sans consultation exigée, ni devis
     (`reservableSurLeSite`) ; une consultation n'est pas un entretien. */
  return agenda.services.filter((s) => !estUneConsultation(s, cats) && offert(s));
}

/* SIX GESTES AU PLUS DANS UNE MÊME VENUE — 18 septembre 2026.

   Ce n’est pas une idée d’écran : `demande-submit` applique déjà ce plafond
   par un `slice(0, 6)` avant d’écrire. Le dire ici, et le dire à la visiteuse,
   vaut mieux que de la laisser cocher un septième geste que le serveur
   retirerait sans un mot. Les deux chiffres doivent bouger ensemble. */
export const PLAFOND_GESTES = 6;

/* CE QUE LA PORTE OUVRE D’ABORD — 18 septembre 2026.

   « Quand je réserve un entretien je veux les lavage et la reprise de
   racines. Si je choisis faire un soin donc je vois les aqua locks ritual,
   dàndàn » (Yéman). Les familles existaient déjà et portaient leurs noms ;
   ce qui manquait, c’était leur ORDRE. Elles étaient rangées de la plus
   fournie à la plus maigre, si bien que les huit soins et les huit couleurs
   passaient devant les quatre lavages et les quatre reprises. Une visiteuse
   venue pour un entretien devait faire défiler pour trouver ce pour quoi
   elle était venue.

   ON RANGE DONC PAR INTENTION. La porte ouvre ses familles, le reste se plie
   sans jamais disparaître : « tout ce que la porte propose » (Yéman, au
   sélecteur). ON RECONNAÎT PAR LE NOM, pas par l’identifiant : la leçon du
   17 septembre, où le site cherchait une catégorie que la Maison avait
   renommée et rendait une page vide. Un nom qui change fait perdre la
   priorité, jamais la famille. */
const FAMILLES_DABORD: Readonly<Partial<Record<Besoin, readonly RegExp[]>>> = {
  entretien: [/lavage|shampoing/i, /racine|reprise/i],
};

export type GroupeDeGestes = {
  id: string;
  titre: string;
  items: PrestationPublique[];
  /** La porte l’ouvre d’emblée : c’est ce pour quoi la visiteuse est venue. */
  deLaPorte: boolean;
  /** La famille de la couleur (YÈKPÈ™), reconnue à sa marque (30 octobre 2026). */
  couleur: boolean;
};

/** Les mêmes, rangées par famille : une liste de trente gestes à plat ne se
    lit pas, la même par familles se parcourt d'un regard. */
export function groupesDePrestations(
  agenda: AgendaDeLaMaison,
  prestations: readonly PrestationPublique[],
  besoin: Besoin = 'inconnu',
): GroupeDeGestes[] {
  const nom = (id: string): string =>
    agenda.categories.find((c) => c.id === id)?.label ?? 'Les autres gestes';
  const par = new Map<string, PrestationPublique[]>();
  for (const s of prestations) {
    const cle = s.categoryId;
    par.set(cle, [...(par.get(cle) ?? []), s]);
  }
  const dabord = FAMILLES_DABORD[besoin] ?? [];
  /* Le rang d’une famille : sa place dans l’intention de la porte, et
     `dabord.length` pour toutes celles qui n’y figurent pas. */
  const rang = (titre: string): number => {
    const i = dabord.findIndex((r) => r.test(titre));
    return i < 0 ? dabord.length : i;
  };
  return [...par.entries()]
    /* La couleur se dit couleur, quel que soit le nom de sa famille (30 octobre 2026). */
    .map(([cle, items]) => ({ cle, titre: titreDeLaFamille(nom(cle), items), items }))
    .map(({ cle, titre, items }) => ({ id: cle, titre, items, deLaPorte: rang(titre) < dabord.length, couleur: items.some(estUnGesteDeLaCouleur) }))
    /* À intention égale, la famille la plus fournie d’abord : c’est l’ordre
       qui valait pour toutes avant le 18 septembre, et il reste bon ici. */
    .sort((a, b) => (rang(a.titre) - rang(b.titre)) || (b.items.length - a.items.length));
}
