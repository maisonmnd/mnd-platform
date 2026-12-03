/* LE CALENDRIER, SA PART PURE — 17 septembre 2026.

   « Est-ce possible de tomber directement sur les consultations et réserver
   directement, sans passer par un message WhatsApp ? » (Yéman). Oui, et tout
   ce qu'un calendrier honnête demande était déjà là : les heures d'ouverture,
   les exceptions, les murs posés à la main, et les créneaux occupés que la
   fonction `creneaux_occupes` (0079) rend SANS dire qui les occupe.

   CE MODULE N'IMPORTE RIEN. Ni magasin, ni synchronisation, ni Supabase :
   `settings.ts` et `blocages.ts` se terminent par un `bindDocument` qui tire
   toute la couche de données, et une page publique doit se charger en un
   instant sur réseau faible. Le Trône, Ma Couronne et le site public lisent
   donc le MÊME calcul, chacun lui passant ses murs par la porte.

   Les fonctions qui vivaient dans `couronne/lib.ts`, `settings.ts` et
   `blocages.ts` sont ici ; leurs anciens domiciles les ré-exportent, rien
   n'a changé d'adresse pour le reste du code. */

/* ENTRE SES REPÈRES ⟨agenda-pur⟩, CE MODULE SE RECOPIE TEL QUEL — 9 octobre 2026.
   Une fonction Edge ne lit rien du dépôt : celles qui jugent une place
   (`demande-submit`, `whatsapp-automate`) portent la copie entre les mêmes
   repères. La règle R8 de `verifie-les-douze-lunes` les confronte caractère
   pour caractère, `verifie-la-place-du-serveur` les fait tourner. Rien
   n'entre entre les repères qui ne puisse vivre dans une fonction Edge. */
/* ⟨agenda-pur⟩ */
export const pad2 = (n: number): string => (n < 10 ? `0${n}` : `${n}`);

/** '09h30' → minutes depuis minuit. La graphie de la Maison, au Trône. */
export const hourToMin = (h: string): number => {
  const m = /^(\d{1,2})h(\d{2})?$/.exec(h.trim());
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 9 * 60;
};

/** '09:30' → minutes depuis minuit. La graphie d'un rendez-vous. */
export const minutesDeHhmm = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const hhmmDeMinutes = (min: number): string => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;

export type FenetreDuJour = { closed: boolean; openMin: number; closeMin: number };
export type HeureDeLaSemaine = { key: string; open: string; close: string; closed: boolean };
export type ExceptionDHoraire = { date: string; staffId?: string; open?: string; close?: string; closed?: boolean };
export type MurPose = { branchId: string; date: string; master?: string; debut?: string; fin?: string };

const JOURS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

/** La fenêtre d'ouverture d'une date, EXCEPTIONS COMPRISES : une fermeture
    exceptionnelle saisie pour la paie ferme aussi la réservation en ligne
    (celle de la Maison ; celles d'une personne restent l'affaire du
    pointage). Sans semaine connue, la journée est tenue pour FERMÉE : mieux
    vaut ne rien proposer que d'ouvrir un lundi que la Maison ferme.

    L'OUVERTURE EXCEPTIONNELLE — 29 novembre 2026. « Tous les lundis du mois
    de décembre seront ouverts exceptionnellement » (Yéman). Une journée de la
    Maison posée « Ouvert » (`closed: false`, explicitement) OUVRE un jour que
    la semaine ferme, à ses heures, sinon à celles notées pour ce jour dans la
    semaine. C'était déjà la règle de la paie (`horaireEffectif`) ; la
    réservation l'ignorait. Une journée sans `closed` n'ouvre rien. */
export function ouvertureDuJour(
  dateIso: string,
  semaine: readonly HeureDeLaSemaine[],
  exceptions: readonly ExceptionDHoraire[] = [],
): FenetreDuJour {
  const FERME: FenetreDuJour = { closed: true, openMin: 0, closeMin: 0 };
  const dow = new Date(`${dateIso}T00:00:00`).getDay();
  const jour = semaine.find((h) => h.key === JOURS[dow]);
  const ex = exceptions.find((e) => e.date === dateIso && !e.staffId);
  if (!jour) return FERME;
  if (jour.closed) {
    if (!ex || ex.closed !== false) return FERME;
    const openMin = hourToMin(ex.open?.trim() ? ex.open : jour.open);
    const closeMin = hourToMin(ex.close?.trim() ? ex.close : jour.close);
    return Number.isFinite(openMin) && Number.isFinite(closeMin) && closeMin > openMin ? { closed: false, openMin, closeMin } : FERME;
  }
  const base: FenetreDuJour = { closed: false, openMin: hourToMin(jour.open), closeMin: hourToMin(jour.close) };
  if (!ex) return base;
  if (ex.closed) return FERME;
  return {
    closed: false,
    openMin: ex.open?.trim() ? hourToMin(ex.open) : base.openMin,
    closeMin: ex.close?.trim() ? hourToMin(ex.close) : base.closeMin,
  };
}

/** Les murs d'une date pour UN maître, en minutes depuis minuit. Un blocage
    sans bornes couvre la journée entière ; un blocage sans maître vaut pour
    tous. */
export function plagesBloquees(
  murs: readonly MurPose[],
  branchId: string,
  dateIso: string,
  master: string,
): Array<[number, number]> {
  return murs
    .filter((b) => b.branchId === branchId && b.date === dateIso && (!b.master || b.master === master))
    .map((b): [number, number] => [
      b.debut?.trim() ? hourToMin(b.debut) : 0,
      b.fin?.trim() ? hourToMin(b.fin) : 24 * 60,
    ])
    .filter(([s, e]) => e > s);
}

/** LE PREMIER RENDEZ-VOUS DU JOUR, 08:30 — 16 novembre 2026.
    « Sur le Trône, Ma Couronne et le site, ne pas mettre de RDV avant 8h30.
    Plus de RDV à 8h » (Yéman). La Maison ouvre à 08:00 du mardi au vendredi
    (`mnd_settings.hours`), et l'ouverture reste 08:00 : elle sert aussi au
    pointage et à la fiche publique. Seul le premier rendez-vous recule. La
    grille garde son pas : à l'heure, 08:00 devient 08:30, puis 09:00, 10:00… */
export const PREMIER_RENDEZ_VOUS_MIN = 8 * 60 + 30;

/** UN CRÉNEAU DÉJÀ PRIS, dit sans dire par qui — voir la migration 0079.
    C'est tout ce que le serveur consent à donner à une inconnue, et tout ce
    qu'un calendrier honnête demande. */
export type CreneauOccupe = { jour: string; maitre: string; debut: string; duree: number; lourde?: boolean };

/** DEUX TÊTES CHEZ TEAM — 18 novembre 2026. « On peut mettre deux personnes
    aux mêmes horaires… tant qu'une personne a moins de 150 locks et l'autre
    a 400 locks. Mais on ne peut pas prendre deux personnes qui ont 400 locks
    simultanément » (Yéman). Au sélecteur, le même jour : l'une des deux sous
    150 locks ; une fiche sans nombre de locks compte comme une PETITE tête ;
    tous les rituels de Team ; deux au plus en même temps (les fauteuils).
    Un autre maître (une personne) ne reçoit toujours qu'une cliente à la
    fois. La base (`creneaux_occupes`) ne dit d'un créneau pris que « lourde »
    (150 locks ou plus), jamais le nombre ; le verrou (`pose_si_libre`,
    `deplace_si_libre`) et le garde (`une_place_en_ligne`) tiennent la même
    règle.

    LE SEUIL MONTE À 300 — 3 décembre 2026. « Accepter 2 RDV simultanément
    tant que ce n'est pas 2 modèles de plus de 300 locks simultanément »
    (Yéman, après un client perdu à la dernière minute). Une tête lourde a
    désormais PLUS DE 300 locks ; la base dit la même chose (`locks_lourds`,
    0283). */
export const MAITRE_QUI_PARTAGE = 'Team';
export const SEUIL_TETE_LOURDE = 300;
export const DEUX_TETES_AU_PLUS = 2;
/** Une tête lourde : plus de 300 locks. Un nombre inconnu n'en fait pas une.
    Le texte se lit comme la base (`locks_lourds`, 0238 puis 0283) : des
    chiffres, un point décimal au plus, rien d'autre. */
export const teteLourde = (locks: unknown): boolean => {
  const n = typeof locks === 'number' ? locks
    : typeof locks === 'string' && /^\d+(\.\d+)?$/.test(locks.trim()) ? Number(locks.trim()) : Number.NaN;
  return Number.isFinite(n) && n > SEUIL_TETE_LOURDE;
};

/** FINIR APRÈS LA FERMETURE — 3 décembre 2026. Au choix de Yéman (page « La
    dernière minute ») : un rituel pris LE JOUR MÊME peut finir jusqu'à une
    heure après la fermeture, et en DÉCEMBRE, tout rituel peut le faire
    (« pendant le mois de décembre, accepter que les services de 18 h
    finissent un peu après les horaires de fermeture, jusqu'à 1 h après
    l'heure normale »). Il commence toujours avant la fermeture. Les portes
    qui proposent des heures le passent à `creneauxLibres` ; le juge du
    serveur (`laPlaceTient`) l'applique de lui-même. `aujourdhui` : le jour
    de Cotonou, AAAA-MM-JJ. */
export const DEPASSEMENT_FERMETURE_MIN = 60;
export function depassementDeLaFermeture(iso: string, aujourdhui: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso ?? ''))) return 0;
  return iso === aujourdhui || iso.slice(5, 7) === '12' ? DEPASSEMENT_FERMETURE_MIN : 0;
}
/** LE PETIT SERVICE PARTAGE L'HEURE — 20 novembre 2026. « Si valider deux
    rendez-vous à la même heure est possible il faut le faire, tant que c'est
    un petit service » (Yéman). Opale venait de refuser 16 h à une cliente en
    retard (un lavage et une reprise, 30 000 F) : un lavage et une coiffure
    d'une heure, à 17 h, fermaient l'heure, deux têtes lourdes et une seule
    place en ligne ce jour-là.

    Un rendez-vous d'UNE HEURE OU MOINS est un petit service (une durée n'est
    jamais sous une heure : `dureeDesPrestations`, `duree_du_rdv`). Chez Team,
    il partage l'heure avec n'importe quelle tête, lourde ou non ; et l'un à
    côté de l'autre, ils ne prennent qu'une place en ligne (les fauteuils).
    Deux au plus chez Team en même temps, toujours (`DEUX_TETES_AU_PLUS`).
    Un autre maître, une cliente à la fois, comme avant. La base tient la
    même règle (0240 : `pose_si_libre`, `deplace_si_libre`,
    `reprend_si_libre`, le garde `une_place_en_ligne`). Une durée inconnue
    n'en fait pas un petit service. */
export const PETIT_SERVICE_MIN = 60;
export const petitService = (dureeMin: unknown): boolean =>
  typeof dureeMin === 'number' && Number.isFinite(dureeMin) && dureeMin >= 1 && dureeMin <= PETIT_SERVICE_MIN;
/** Deux rendez-vous qui se chevauchent tiennent-ils dans la même place en
    ligne ? Oui quand l'un des deux est un petit service. */
export const partagentLaPlace = (dureeA: unknown, dureeB: unknown): boolean => petitService(dureeA) || petitService(dureeB);
/** LES PLACES QUE PRENNENT ENSEMBLE une venue et les rendez-vous qui la
    chevauchent (20 novembre 2026, second passage) : chacun la sienne, sauf
    qu'un petit service en partage UNE avec un seul voisin. Une paire par
    petit service, chacun dans une paire au plus. Avant, un petit service ne
    comptait pour aucune place, et trois clientes passaient dans deux
    fauteuils (le banc du prochain rituel l'a vu). La base tient le même
    compte (`places_prises`, 0242). */
export function placesPrises(venueDureeMin: unknown, voisins: readonly { dureeMin?: number }[]): number {
  const n = voisins.length + 1;
  const petits = voisins.filter((a) => petitService(a.dureeMin)).length + (petitService(venueDureeMin) ? 1 : 0);
  return n - Math.min(petits, Math.floor(n / 2));
}
/** Ce rendez-vous déjà pris chez ce maître empêche-t-il une nouvelle venue à la
    même heure ? Toujours, sauf chez Team quand l'une des deux têtes est petite,
    ou que l'un des deux est un petit service (`nouvelleDureeMin` : la durée de
    la venue ; absente, elle n'en est pas un). */
export const bloqueLaVenue = (maitre: string, nouvelleLourde: boolean | undefined, deja: { lourde?: boolean; dureeMin?: number }, nouvelleDureeMin?: number): boolean =>
  maitre !== MAITRE_QUI_PARTAGE || (!!nouvelleLourde && !!deja.lourde && !partagentLaPlace(nouvelleDureeMin, deja.dureeMin));

/** LE CŒUR DU CALCUL, SANS AUCUN MAGASIN — pour qu'il soit jugeable.

    Les murs entrent par la porte : le harnais peut poser n'importe quelle
    journée, et les trois surfaces obtiennent la même réponse. */
export function creneauxLibres(o: {
  opening: FenetreDuJour;
  durationMin: number;
  /** Tout ce qui occupe la journée, tous maîtres confondus. */
  occupes: readonly { maitre: string; debutMin: number; dureeMin: number; lourde?: boolean }[];
  /** La tête de la nouvelle venue : plus de 300 locks (deux têtes chez Team,
      18 novembre 2026 ; le seuil du 3 décembre 2026). Absent : une petite tête. */
  lourde?: boolean;
  /** Murs posés à la main (pause, absence), déjà résolus en minutes. */
  bloques?: readonly (readonly [number, number])[];
  master: string;
  capMaison?: number;
  capMaitre?: number;
  /** LE SALON N'A QU'UN NOMBRE DE FAUTEUILS — 17 septembre 2026.
      « Pourquoi toutes les heures sont disponibles sur le site pourtant il
      n'y a pas de place la journée du samedi ? » (Yéman).

      LA CAUSE ÉTAIT L'UNION PAR MAÎTRE : le site demandait les heures libres
      de CHAQUE maître et gardait leur union. La branche porte deux libellés,
      « Team » et « Expert » ; le second ne reçoit jamais, donc toutes ses
      heures étaient libres, et un libellé inoccupé rouvrait un salon plein.

      Ce plafond compte les rituels qui SE CHEVAUCHENT, tous maîtres
      confondus : c'est la contrainte réelle d'un salon, ses fauteuils
      (`Branch.seats`). 0 ou absent = pas de limite, le comportement d'avant,
      celui que Ma Couronne garde. */
  capSimultane?: number;
  /** Minutes depuis minuit si la date est aujourd'hui ; sinon `null`. */
  maintenantMin?: number | null;
  /** Le pas de la grille. Une heure, comme au comptoir. */
  pasMin?: number;
  /** Les minutes qu'un rituel peut finir après la fermeture
      (`depassementDeLaFermeture`, 3 décembre 2026). Absent : 0. */
  depassementMin?: number;
}): string[] {
  if (o.opening.closed) return [];

  /* LE PLAFOND D'ABORD : au-delà, plus aucun créneau, même si des heures
     restent. La maison choisit son souffle ; le comptoir, lui, n'est pas
     bridé (poser un rendez-vous à la main reste un geste du personnel).
     0 = illimité. */
  const capMaison = o.capMaison ?? 0;
  const capMaitre = o.capMaitre ?? 0;
  if (capMaison > 0 && o.occupes.length >= capMaison) return [];
  const duMaitre = o.occupes.filter((a) => a.maitre === o.master);
  if (capMaitre > 0 && duMaitre.length >= capMaitre) return [];

  /* Chez Team, un rendez-vous qu'une petite tête, ou un petit service, rend
     partageable ne bloque pas l'heure ; deux au plus chez lui en même temps
     (plus bas). */
  const busy: Array<readonly [number, number]> = duMaitre
    .filter((a) => bloqueLaVenue(o.master, o.lourde, a, o.durationMin))
    .map((a) => [a.debutMin, a.debutMin + a.dureeMin] as const);
  if (o.bloques) busy.push(...o.bloques);

  const pas = o.pasMin ?? 60;
  const cap = o.capSimultane ?? 0;
  const out: string[] = [];
  /* Un point de la grille avant 08:30 se pose à 08:30, une seule fois. */
  let dernier = -1;
  const finAuPlus = o.opening.closeMin + Math.max(0, Math.round(Number(o.depassementMin) || 0));
  for (let g = o.opening.openMin; g < o.opening.closeMin; g += pas) {
    const m = Math.max(g, PREMIER_RENDEZ_VOUS_MIN);
    if (m + o.durationMin > finAuPlus) break;
    if (m <= dernier) continue;
    dernier = m;
    if (o.maintenantMin != null && m <= o.maintenantMin) continue;
    const overlaps = busy.some(([s, e]) => m < e && m + o.durationMin > s);
    if (overlaps) continue;
    if (duMaitre.filter((a) => m < a.debutMin + a.dureeMin && m + o.durationMin > a.debutMin).length >= DEUX_TETES_AU_PLUS) continue;
    /* LES FAUTEUILS : le maître est libre, mais la Maison peut être pleine.
       Un petit service et un seul voisin ne prennent qu'une place. */
    if (cap > 0) {
      const voisins = o.occupes.filter((a) => m < a.debutMin + a.dureeMin && m + o.durationMin > a.debutMin);
      if (placesPrises(o.durationMin, voisins) > cap) continue;
    }
    out.push(hhmmDeMinutes(m));
  }
  return out;
}

/** La durée d'un rituel : la somme de ses prestations, une heure au moins.
    Une prestation inconnue du catalogue vaut une heure, comme au comptoir. */
export function dureeDesPrestations(
  ids: readonly string[],
  services: readonly { id: string; durationMin?: number }[],
): number {
  const total = ids.reduce((s, id) => s + (services.find((x) => x.id === id)?.durationMin ?? 60), 0);
  return Math.max(60, total);
}

/** Les créneaux occupés d'un jour, mis en la forme que le calcul attend. */
export const occupesDuJour = (
  occupes: readonly CreneauOccupe[],
  dateIso: string,
): { maitre: string; debutMin: number; dureeMin: number; lourde?: boolean }[] =>
  occupes
    .filter((c) => c.jour === dateIso && c.debut)
    .map((c) => ({ maitre: c.maitre, debutMin: minutesDeHhmm(c.debut), dureeMin: c.duree, ...(c.lourde ? { lourde: true } : {}) }));

/** UNE SEULE RÉSERVATION EN LIGNE À LA FOIS — 24 octobre 2026.

    Deux têtes de 500 locks posées à 14 h le même samedi (P. L. au Trône,
    C. O. depuis Ma Couronne) : Ma Couronne ne comptait que les rituels de
    SON maître (« Team » d'un côté, aucun de l'autre), et pas les fauteuils.
    Au sélecteur, Yéman : en ligne (Ma Couronne, le site, WhatsApp), un
    rituel ne chevauche JAMAIS un rituel déjà inscrit, quel qu'en soit le
    maître. Le second fauteuil reste au comptoir, posé à la main.

    C'est le plafond des rituels simultanés de `creneauxLibres`
    (`capSimultane`) pour toute porte en ligne ; la base tient la même règle
    (migration 0140 : `pose_si_libre` et le garde `une_place_en_ligne`). */
export const PLACES_EN_LIGNE = 1;

/** LES SÍNSIN CHEZ TEAM — 24 octobre 2026.

    « La couronne doit toujours proposer un seul maître Team pour les SÍNSIN.
    L'expert n'est proposé que pour les autres services » (Yéman), et au
    sélecteur : PARTOUT (le Trône, Ma Couronne, le site, WhatsApp). Les trois
    SÍNSIN du catalogue (Kids, Essentiel, Signature) n'avaient aucun maître :
    le Trône reprenait celui de ses habitudes (« Expert »). Un rendez-vous qui
    contient un SÍNSIN va chez Team ; les autres prestations gardent tous les
    maîtres de la branche. Un SÍNSIN se reconnaît à son nom. */
export const MAITRE_DES_SINSIN = 'Team';
export const estUnSinsin = (nom: string | null | undefined): boolean =>
  (nom ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().includes('sinsin');
/** Les maîtres qu'un rituel peut recevoir : avec un SÍNSIN, Team seul (si la
    branche le porte) ; sinon ceux de la branche, tels quels. */
export function maitresPermis(noms: readonly (string | null | undefined)[], maitres: readonly string[]): string[] {
  return noms.some(estUnSinsin) && maitres.includes(MAITRE_DES_SINSIN) ? [MAITRE_DES_SINSIN] : [...maitres];
}
/* ⟨/agenda-pur⟩ */

/* ══ LE SECOND FAUTEUIL EN LIGNE, DU MARDI AU VENDREDI — 2 novembre 2026 ══

   « Remplir les fauteuils » (maquette validée, « construis ») : sur huit
   semaines, les fauteuils sont vides les trois quarts du temps sauf le
   samedi, et en ligne un rituel posé à 14 h fermait 14 h même quand le
   second fauteuil était libre (`PLACES_EN_LIGNE`, 24 octobre 2026).
   L'arbitrage de Yéman, le 2 novembre 2026 : du mardi au vendredi, les jours
   où le planning de l'équipe met DEUX personnes au fauteuil, une porte en
   ligne peut prendre le second fauteuil. Le samedi garde un fauteuil en
   ligne (le second reste au comptoir), et sans planning à deux, la règle du
   24 octobre revient seule.

   LA BASE EST SEULE JUGE : `places_en_ligne(branche, jour)` (migration 0152)
   lit le planning (`mnd_planning`) et les fauteuils de la branche ; le
   verrou `pose_si_libre` et le garde `une_place_en_ligne` la lisent du jour
   du rendez-vous. Les portes clientes ne lisent pas le planning (il est au
   personnel, 0130) : elles reçoivent par `places_en_ligne_du` un nombre par
   jour, rien d'autre, et le passent à `creneauxLibres` (`capSimultane`).

   HORS DES REPÈRES ⟨agenda-pur⟩, ET C'EST VOULU : les fonctions Edge
   recopient ce bloc-là caractère pour caractère, et WhatsApp garde ses
   propositions à une place. Rien d'ici n'a à vivre dans une fonction Edge.

   `placesEnLigneDuJour` est le MIROIR de la fonction SQL : le banc
   `verifie-le-second-fauteuil` la confronte au texte de la migration et à
   `statutDuJour` (rh-pur), qui dessine le planning au Trône. */

/** Le second fauteuil, pas davantage : un troisième serait un autre arbitrage. */
export const PLACES_EN_LIGNE_AU_PLUS = 2;

/** Mardi à samedi (lundi = 0, comme le planning). Le samedi depuis le 18
    novembre 2026 (« comme en semaine », Yéman ; 0237). */
export const JOURS_DU_SECOND_FAUTEUIL: readonly number[] = [1, 2, 3, 4, 5];

/** Ce que le miroir lit du planning : la forme de `Planning` (rh-pur), une
    semaine étant sept cases, lundi d'abord. */
export type PlanningDesFauteuils = {
  modele?: Readonly<Record<string, readonly (string | null | undefined)[] | undefined>>;
  semaines?: Readonly<Record<string, Readonly<Record<string, readonly (string | null | undefined)[] | undefined>> | undefined>>;
};

/** Une fiche de l'équipe, telle que la base la lit dans `team`. */
export type FicheDuFauteuil = { id: string; branchId?: string; archiveeLe?: string };

const enUtcDuJour = (iso: string): number => {
  const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(a, (m || 1) - 1, j || 1);
};
/** Lundi = 0 … dimanche = 6, en UTC (jamais l'heure de la machine). */
const rangDuJour = (iso: string): number => (new Date(enUtcDuJour(iso)).getUTCDay() + 6) % 7;
const lundiDuJour = (iso: string): string => new Date(enUtcDuJour(iso) - rangDuJour(iso) * 86_400_000).toISOString().slice(0, 10);

/** LE STATUT D'UNE FICHE CE JOUR-LÀ : la semaine qui s'écarte du modèle, sinon
    le modèle (la règle de `statutDuJour`) ; une case vide passe au modèle.
    Ce qui n'est pas une liste ne se lit pas (la base fait de même). */
function statutDuFauteuil(p: PlanningDesFauteuils | undefined, staffId: string, iso: string): string {
  const i = rangDuJour(iso);
  const semaine = p?.semaines?.[lundiDuJour(iso)]?.[staffId];
  const modele = p?.modele?.[staffId];
  const dans = (l: unknown): string => (Array.isArray(l) && typeof l[i] === 'string' ? l[i] as string : '');
  return dans(semaine) || dans(modele);
}

/** LES PLACES EN LIGNE D'UN JOUR, LE MIROIR DE `places_en_ligne` (0152).
    2 si : c'est un mardi, un mercredi, un jeudi ou un vendredi ; au moins
    deux fiches de la branche, présentes ce jour-là (pas parties), sont
    « fauteuil » au planning ; et la branche a au moins deux fauteuils.
    Sinon 1, la règle du 24 octobre 2026. Jamais plus que les fauteuils. */
export function placesEnLigneDuJour(
  iso: string,
  planning: PlanningDesFauteuils | undefined,
  sieges: number,
  equipe: readonly FicheDuFauteuil[],
  branchId: string,
): number {
  /* Une date qui n'existe pas (le 31 février) : la base ne la lit pas et
     garde une place ; le miroir aussi, au lieu de la glisser au 3 mars. */
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || new Date(enUtcDuJour(iso)).toISOString().slice(0, 10) !== iso) return PLACES_EN_LIGNE;
  if (!JOURS_DU_SECOND_FAUTEUIL.includes(rangDuJour(iso))) return PLACES_EN_LIGNE;
  const fauteuils = Number.isFinite(sieges) ? Math.floor(sieges) : 0;
  if (fauteuils < PLACES_EN_LIGNE_AU_PLUS) return PLACES_EN_LIGNE;
  const auFauteuil = equipe.filter((f) => (f.branchId ?? '') === branchId
    && (!f.archiveeLe || f.archiveeLe > iso)
    && statutDuFauteuil(planning, f.id, iso) === 'fauteuil').length;
  return auFauteuil >= 2 ? PLACES_EN_LIGNE_AU_PLUS : PLACES_EN_LIGNE;
}

/** Les places en ligne par jour, telles que `places_en_ligne_du` les rend
    (« AAAA-MM-JJ » → nombre). Un jour absent vaut `PLACES_EN_LIGNE`. */
export type CarteDesPlaces = Readonly<Record<string, number>>;

/** LES LIGNES DE `places_en_ligne_du`, LUES SANS RIEN CROIRE : un jour ISO et
    un entier d'au moins 1 ; tout le reste s'écarte. Une réponse qui n'est pas
    une liste (une panne, une fonction pas encore posée) rend une carte vide :
    chaque jour retombe alors sur une place. */
export function carteDesPlaces(lignes: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!Array.isArray(lignes)) return out;
  for (const l of lignes) {
    if (!l || typeof l !== 'object') continue;
    const { jour, places } = l as { jour?: unknown; places?: unknown };
    const n = typeof places === 'number' ? places : typeof places === 'string' && /^\d{1,2}$/.test(places) ? Number(places) : Number.NaN;
    if (typeof jour !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || !Number.isInteger(n) || n < 1) continue;
    out[jour] = n;
  }
  return out;
}

/** LE PLAFOND D'UN JOUR POUR `creneauxLibres` (`capSimultane`), côté porte.
    La carte vient de la base ; sans elle, ou pour un jour qu'elle ne porte
    pas, UNE place : ne jamais promettre une place que la base refuserait.
    Jamais au-delà du second fauteuil, ni des fauteuils de la branche quand la
    porte les connaît (0 ou absent = inconnus : une place). */
export function placesDuJour(carte: CarteDesPlaces | null | undefined, iso: string, sieges?: number | string | null): number {
  const lue = carte?.[iso];
  const n = typeof lue === 'number' && Number.isInteger(lue) && lue >= 1 ? lue : PLACES_EN_LIGNE;
  /* Les fauteuils s'écrivent parfois en texte dans la base : on les lit en nombre. */
  const f = sieges === undefined ? PLACES_EN_LIGNE_AU_PLUS : Number(sieges);
  const plafond = Math.max(PLACES_EN_LIGNE, Math.min(PLACES_EN_LIGNE_AU_PLUS, Number.isFinite(f) ? Math.floor(f) : 0));
  return Math.min(n, plafond);
}

/** Les jours d'une fenêtre, bornes comprises (« AAAA-MM-JJ »), au plus 400. */
export function joursDeLaFenetre(du: string, au: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(du) || !/^\d{4}-\d{2}-\d{2}$/.test(au)) return [];
  const out: string[] = [];
  for (let t = enUtcDuJour(du), fin = enUtcDuJour(au); t <= fin && out.length < 400; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/* ══ L'ARGENT ET LA DURÉE D'UN RENDEZ-VOUS, PURS — 27 octobre 2026 ══════
   Sortis d'agenda.ts et du Trône (`_shared.tsx`) pour la fonction serveur
   de l'Assistant Maison ; les deux fichiers les réexportent ou les
   appellent : un seul juge. */

/** Total réellement encaissé au salon sur un rendez-vous. Le journal fait foi dès
    qu'il existe ; sinon on retombe sur `paidXof` — les rendez-vous d'avant le
    journal n'ont que lui, et les ignorer effacerait leur règlement. */
export const apptPaidXof = (a: { payments?: readonly { amountXof?: number | string }[]; paidXof?: number | string }): number =>
  a.payments?.length ? a.payments.reduce((s, p) => s + (Number(p.amountXof) || 0), 0) : Number(a.paidXof) || 0;

/** Ce que la durée lit d'une prestation du catalogue. */
export type PrestationDuree = { durationMin: number; dureeParLongueur?: Partial<Record<string, number>> };

/** LA DURÉE D'UN RENDEZ-VOUS. ① Ce qui est écrit sur le rendez-vous fait foi
    (1er septembre 2026, `Appointment.dureeMin` : le passé ne se recalcule
    pas) ; ② ③ sinon la grille par longueur, sinon le catalogue ; une heure
    si rien ne se lit. */
export const dureeDuRendezVous = (
  a: { dureeMin?: number; serviceIds?: readonly string[]; longueur?: string },
  byId: ReadonlyMap<string, PrestationDuree>,
): number =>
  a.dureeMin
  || (a.serviceIds ?? []).map((id) => byId.get(id)).filter((s): s is PrestationDuree => !!s).reduce(
    (sum, s) => sum + ((a.longueur ? s.dureeParLongueur?.[a.longueur] : undefined) ?? s.durationMin),
    0,
  ) || 60;
