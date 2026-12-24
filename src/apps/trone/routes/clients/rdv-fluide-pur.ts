/* ══ LE « + RDV » EN TROIS QUESTIONS — 24 octobre 2026 ═══════════════
   « Create a smart and intelligent system to make appointments. There are
   too many info and it must be easy to navigate and smart ready » (Yéman).
   Maquette https://claude.ai/artifact/X5FzkB4mZN57y83JdS3DUJ
   (`public/maquette-prendre-un-rendez-vous.html`), ses arbitrages :

   1. QUI, QUOI, QUAND, puis « Plus d'options » : une rangée ouverte à la
      fois, chaque rangée fermée garde son résumé, une barre collante en bas.
   2. LA SEMAINE DIRECTEMENT : « Quand » ouvre la semaine de son jour de
      reprise, ses places libres jour par jour, pour la durée de sa tête.
   3. UNE HEURE PRISE SE POSE QUAND MÊME, la raison dite en cuivre ; seul le
      plafond des fauteuils bloque, comme sur le site.
   4. CRÉER ET MODIFIER ensemble : un rendez-vous relu s'ouvre replié.
   5. UNE SEULE CASE en tête : un nom, un numéro ou une prestation.

   LES PLACES SE COMPTENT AUX FAUTEUILS. Le maître d'un rendez-vous est
   souvent un calendrier commun (« Team ») qui tient plusieurs fauteuils à la
   fois : le juger pris dès qu'il reçoit une cliente fermerait la Maison au
   premier rendez-vous du jour. Le maître pris se DIT, il ne ferme rien, et
   le Trône ne change jamais de maître tout seul.

   Le moteur est celui du site et de Ma Couronne (`creneauxLibres`), sans les
   plafonds du jour : le comptoir n'est pas bridé. Sans magasin ni React :
   `scripts/verifie-le-rdv-fluide` l'éprouve.

   UNE SEULE RÈGLE DE POSE — 1er décembre 2026 (audit du Trône, A5, validé
   par Yéman). La fenêtre proposait une heure (`placesDuJour`, un petit
   service et son voisin pour une place) puis la disait pleine
   (`raisonDeLHeure`, chaque rendez-vous pour une place), et la règle des
   deux têtes chez Team n'y était pas. Les deux viennent désormais du même
   juge, `jugeLaPlace` (shared/la-regle-de-pose-pur.ts) : une heure n'est
   proposée que s'il la dit libre, et il ne se tait que sur une heure
   proposée. Le maître choisi se juge aussi (une cliente à la fois chez une
   personne ; deux au plus chez Team, jamais deux têtes de 150 locks ou plus
   ensemble sauf un petit service) ; sans maître donné, les fauteuils seuls,
   comme avant. TOUT motif arrête la pose jusqu'à « Poser quand même » ;
   l'heure d'ouverture et 08:30 n'en ont pas. Le Trône ne change toujours
   jamais de maître tout seul : la raison dit quel autre maître est libre. */

import { depassementDeLaFermeture, minutesDeHhmm, type FenetreDuJour } from '../../../../shared/agenda-pur';
import {
  ditLaPlace, grilleDuJour, jugeLaPlace, type Occupant as OccupantDeLaRegle, type Plage as PlageDeLaRegle, type RaisonDite,
} from '../../../../shared/la-regle-de-pose-pur';

/** Ce qui occupe un fauteuil ce jour-là : un rendez-vous non annulé, autre que
    celui qu'on relit. `lourde` : sa tête a 150 locks ou plus ; `qui` sert
    seulement à dire la raison. */
export type Occupant = OccupantDeLaRegle;
export type Plage = PlageDeLaRegle;

/** La grille des places : la demi-heure, comme la liste des heures du Trône. */
export const PAS_DES_PLACES_MIN = 30;

const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const ajouteJours = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDe(d);
};
export const lundiDe = (iso: string): string => ajouteJours(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));
export const septJours = (debut: string): string[] => Array.from({ length: 7 }, (_, i) => ajouteJours(debut, i));

/** LE JOUR AUTOUR DUQUEL LA SEMAINE S'OUVRE : celui du rendez-vous (relu, ou
    la case de l'agenda d'où l'on vient), sinon AUJOURD'HUI.

    24 octobre 2026 : « la date d'aujourd'hui doit être proposée
    automatiquement quand on ouvre Quand ? » (Yéman). La semaine s'ouvrait sur
    son jour de reprise ; il reste dit (et marqué quand il tombe dans la
    semaine montrée), il n'ouvre plus la semaine. */
export function ancreDeLaSemaine(e: { dateDuRdv?: string; reprise?: string | null; aujourdhui: string }): string {
  return e.dateDuRdv || e.aujourdhui;
}

/** LE PREMIER JOUR MONTRÉ : le lundi de la semaine de l'ancre. À la création,
    jamais avant aujourd'hui (on ne propose pas un jour passé) ; un rendez-vous
    relu montre sa semaine entière, même ancienne. */
export function debutDeLaSemaine(ancre: string, aujourdhui: string, edition: boolean): string {
  const lundi = lundiDe(ancre);
  return !edition && lundi < aujourdhui ? aujourdhui : lundi;
}

export type JourDesPlaces = { iso: string; ferme: boolean; passe: boolean; heures: string[] };

/** LES PLACES D'UN JOUR : les heures de départ de la grille du site
    (`grilleDuJour`, celle de `creneauxLibres`) que le juge dit libres, et
    pas déjà passées. Le maître et la tête de la venue entrent depuis le
    1er décembre 2026 ; sans maître, les fauteuils seuls. */
export function placesDuJour(o: {
  iso: string;
  aujourdhui: string;
  maintenantMin: number;
  ouverture: FenetreDuJour;
  durationMin: number;
  occupes: readonly Occupant[];
  bloques: readonly Plage[];
  sieges: number;
  pasMin?: number;
  /** Le maître choisi : une cliente à la fois chez une personne, deux têtes au plus chez Team. */
  maitre?: string;
  /** Sa tête : 150 locks ou plus. */
  lourde?: boolean;
}): JourDesPlaces {
  const passe = o.iso < o.aujourdhui;
  if (o.ouverture.closed || passe) return { iso: o.iso, ferme: o.ouverture.closed, passe, heures: [] };
  /* La grâce de la fermeture (14 décembre 2026) : le jour même et tout
     décembre, un rituel peut finir une heure après — celle du site. */
  const depassementMin = depassementDeLaFermeture(o.iso, o.aujourdhui);
  const heures = grilleDuJour(o.ouverture, o.durationMin, o.pasMin ?? PAS_DES_PLACES_MIN, depassementMin)
    .filter((h) => !(o.iso === o.aujourdhui && minutesDeHhmm(h) <= o.maintenantMin))
    .filter((h) => jugeLaPlace({
      heure: h, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre: o.maitre, lourde: o.lourde, depassementMin,
    }).libre);
  return { iso: o.iso, ferme: false, passe: false, heures };
}

/** AVANT L'OUVERTURE — 6 novembre 2026 : « Personne n'a le droit d'avoir
    dans son calendrier 8 h 30 un samedi » (Yéman). `sansPasseDroit` : ce
    blocage-là n'a pas de « Poser quand même », ni celui de 08:30 (1er
    décembre 2026) ; la main du Trône passe outre le reste. */
export type Raison = RaisonDite;

/** CE QUE L'HEURE CHOISIE DOIT DIRE : le texte du même juge que les places.
    Une heure libre : `null`. Sinon la pose s'arrête jusqu'à « Poser quand
    même » (`bloqueLaPose`) : fauteuils pleins, maître qui ne la reçoit pas,
    jour fermé, hors des heures, créneau bloqué (1er décembre 2026 : ces
    trois derniers se disaient et se posaient seuls). Le maître pris dit
    quel autre maître permis la recevrait (`autresMaitres`). */
export function raisonDeLHeure(o: {
  heure: string;
  durationMin: number;
  maitre: string;
  ouverture: FenetreDuJour;
  occupes: readonly Occupant[];
  bloques: readonly Plage[];
  sieges: number;
  /** « mercredi 28 octobre 2026 » : la date se dit avec son année. */
  jourDit: string;
  /** La première place libre de ce jour, pour proposer une issue. */
  premiereLibre?: string | null;
  /** Sa tête : 150 locks ou plus. */
  lourde?: boolean;
  /** Les maîtres permis pour ce rituel : un autre qui la reçoit se dit. */
  autresMaitres?: readonly string[];
  /** La grâce de la fermeture de ce jour (`depassementDeLaFermeture`), la même
      qu'aux places. Absente : 0. */
  depassementMin?: number;
}): Raison | null {
  const juge = (maitre: string) => jugeLaPlace({
    heure: o.heure, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre, lourde: o.lourde, depassementMin: o.depassementMin,
  });
  const v = juge(o.maitre);
  if (v.libre) return null;
  const autre = o.maitre && v.motifs.some((m) => m.genre === 'maitre')
    ? (o.autresMaitres ?? []).find((m) => !!m && m !== o.maitre && juge(m).libre) ?? null
    : null;
  return ditLaPlace(v, { heure: o.heure, maitre: o.maitre, jourDit: o.jourDit, premiereLibre: o.premiereLibre, autreMaitreLibre: autre });
}

/** LE BLOCAGE NE VAUT QUE POUR CE QUI BOUGE. Un rendez-vous relu qui garde
    son jour, son heure et sa durée s'enregistre toujours : corriger une note
    ne bute pas sur un plafond. Un rendez-vous annulé ne prend aucun fauteuil.

    LA MAIN DU TRÔNE PASSE OUTRE — 24 octobre 2026 : « même s'il n'y a pas de
    place à une heure donnée, au Trône on peut réserver cette heure et pouvoir
    overwrite l'horaire » (Yéman). « Poser quand même » (`force`) lève le
    blocage ; les portes en ligne, elles, n'ont pas cette main
    (`PLACES_EN_LIGNE`). Depuis le 1er décembre 2026, tout motif du juge
    bloque ainsi (une seule règle) ; l'ouverture et 08:30 ne se forcent pas. */
export function bloqueLaPose(e: {
  raison: Raison | null;
  statut: string;
  date: string;
  time: string;
  dureeMin: number;
  /** Le maître choisi : passer chez un autre maître, c'est bouger (1er décembre 2026). */
  maitre?: string;
  relu?: { date: string; time: string; dureeMin: number; maitre?: string };
  force?: boolean;
}): boolean {
  /* UN RITUEL HONORÉ A EU LIEU — 24 octobre 2026. « Les règlements ne
     s'ouvrent pas dans le rendez-vous » (Yéman, sur un SÍNSIN du 28 mars
     2025) : relu, sa durée recalculée dépassait celle d'alors, les deux
     fauteuils de ce matin-là se déclaraient pleins, et l'enregistrement qui
     précède l'ouverture des règlements était refusé. Les fauteuils d'un
     rituel passé ne se rejugent pas. */
  if ((e.force && !e.raison?.sansPasseDroit) || !e.raison?.bloque || e.statut === 'annulé' || e.statut === 'honoré') return false;
  if (!e.relu) return true;
  return e.relu.date !== e.date || e.relu.time !== e.time || e.dureeMin > e.relu.dureeMin
    || (e.maitre !== undefined && e.relu.maitre !== undefined && e.relu.maitre !== e.maitre);
}

export type Rangee = 'qui' | 'quoi' | 'quand' | 'repas' | 'plus' | '';

/** LA RANGÉE À OUVRIR : la première question sans réponse. Tout est répondu,
    tout se replie et la barre dit le rendez-vous. */
export function rangeeSuivante(e: { qui: boolean; quoi: boolean; quand: boolean }): Rangee {
  if (!e.qui) return 'qui';
  if (!e.quoi) return 'quoi';
  if (!e.quand) return 'quand';
  return '';
}

/** CE QUI RESTE À DIRE, dans la barre. Rien ne manque : `null`. */
export function ceQuiReste(e: { qui: boolean; quoi: boolean; quand: boolean }): string | null {
  const manque = [!e.qui && 'la cliente', !e.quoi && 'les prestations', !e.quand && 'le moment']
    .filter((x): x is string => !!x);
  if (!manque.length) return null;
  if (manque.length === 1) return `Reste : ${manque[0]}.`;
  return `Reste : ${manque.slice(0, -1).join(', ')}, puis ${manque[manque.length - 1]}.`;
}

/** LA CASE UNIQUE TROUVE AUSSI LES PRESTATIONS : deux lettres au moins, pas
    un numéro (des chiffres cherchent une cliente), au plus six réponses. */
export function prestationsDeLaCase<T extends { id: string; name: string }>(
  q: string,
  proposables: readonly T[],
  repond: (sv: T, q: string) => boolean,
  dejaPosees: readonly string[],
): T[] {
  const t = q.trim();
  if (t.length < 2 || /^[\d\s+().-]+$/.test(t)) return [];
  return proposables.filter((sv) => !dejaPosees.includes(sv.id) && repond(sv, t)).slice(0, 6);
}

/* ══ LA MAISON PROPOSE — 28 octobre 2026 ═══════════════════════════════
   « La prise de RDV qui, quoi, quand ne nous convient toujours pas »,
   « simplifié, interactif », « et toujours smart ready » (Yéman). Maquette
   https://claude.ai/artifact/HAgAvCcszQjS1CK8CLPbHN, ses arbitrages : trois
   propositions en tête, la fenêtre au centre, la confirmation WhatsApp
   cochée d'office, le même écran pour modifier.

   Trois rendez-vous tout prêts, chacun sur une place libre aux fauteuils :
   À SA DATE (sa reprise ; un jour fermé ou complet passe au suivant), LE
   PLUS TÔT, SON JOUR (celui où elle vient le plus souvent). Une heure
   habituelle prend la place la plus proche. Deux propositions au même
   moment n'en font qu'une ; une nouvelle venue reçoit les jours suivants. */
export type Proposition = { cle: 'date' | 'tot' | 'jour' | 'autre'; titre: string; iso: string; heure: string; pourquoi: string };

/** Le jour de la semaine d'une date, 0 = dimanche. */
export const jourDeLaSemaine = (iso: string): number => new Date(`${iso}T12:00:00`).getDay();

/** Son heure se lit sur ses cinq dernières venues. */
export const VENUES_POUR_SON_HEURE = 5;

/** SON HEURE : lue sur ses CINQ DERNIÈRES venues, les plus récentes comptant
    davantage (5 pour la dernière, puis 4, 3, 2, 1) ; à poids égal, la plus
    récente. Aucune venue : `null`.
    AVANT LE 24 DÉCEMBRE 2026, c'était l'heure la plus fréquente de TOUTES ses
    venues. Une tête de vingt venues, dont dix à 9 h (presque toutes de
    l'année d'avant), se voyait proposer 9 h alors qu'elle venait depuis des
    mois à 15 h, 18 h, 17 h 30 : « des horaires qui n'appartiennent pas aux
    horaires préférés de la cliente » (Yéman). Le jour habituel, lui, pesait
    déjà les venues récentes (`jourFavoriDe`). Cinq venues et un poids par
    rang : une heure d'exception ne renverse pas une habitude (9 h quatre fois
    puis 18 h : 9 h), deux venues de suite à une nouvelle heure la posent. */
export function heureHabituelle(venues: readonly { date: string; time?: string }[]): string | null {
  const lues = venues
    .filter((v): v is { date: string; time: string } => !!v.time && /^\d{2}:\d{2}$/.test(v.time))
    .map((v) => ({ heure: v.time, moment: `${v.date.slice(0, 10)} ${v.time}` }))
    .sort((a, b) => b.moment.localeCompare(a.moment))
    .slice(0, VENUES_POUR_SON_HEURE);
  /* `lues` va de la plus récente à la plus ancienne : la première heure qui
     atteint le meilleur poids est aussi la plus récente. */
  const poids = new Map<string, number>();
  lues.forEach((v, rang) => poids.set(v.heure, (poids.get(v.heure) ?? 0) + (VENUES_POUR_SON_HEURE - rang)));
  let mieux: string | null = null;
  for (const v of lues) {
    if (mieux === null || (poids.get(v.heure) ?? 0) > (poids.get(mieux) ?? 0)) mieux = v.heure;
  }
  return mieux;
}

/** La place la plus proche d'une heure voulue ; sans heure, la première. */
export function placeLaPlusProche(heures: readonly string[], voulue?: string | null): string | null {
  if (!heures.length) return null;
  if (!voulue) return heures[0];
  const cible = minutesDeHhmm(voulue);
  return [...heures].sort((a, b) => Math.abs(minutesDeHhmm(a) - cible) - Math.abs(minutesDeHhmm(b) - cible) || minutesDeHhmm(a) - minutesDeHhmm(b))[0];
}

export function propositionsDuRdv(o: {
  aujourdhui: string;
  /** Les places libres d'un jour pour la durée de sa tête ; vide quand il est fermé, complet ou passé. */
  placesDe: (iso: string) => { ferme: boolean; heures: readonly string[] };
  reprise?: string | null;
  heureHabituelle?: string | null;
  /** Son jour, 0 = dimanche ; `null` quand ses venues ne le disent pas. */
  jourHabituel?: number | null;
  /** « lundi 2 novembre 2026 » */
  jourDit: (iso: string) => string;
  /** « samedi » */
  nomDuJour: (jour: number) => string;
  horizonJours?: number;
}): Proposition[] {
  const horizon = o.horizonJours ?? 42;
  const lues = new Map<string, { ferme: boolean; heures: readonly string[] }>();
  const places = (iso: string) => { let p = lues.get(iso); if (!p) { p = o.placesDe(iso); lues.set(iso, p); } return p; };
  const premierJour = (debut: string, garde: (iso: string) => boolean = () => true): string | null => {
    for (let i = 0; i <= horizon; i += 1) {
      const iso = ajouteJours(debut, i);
      if (iso < o.aujourdhui) continue;
      if (places(iso).heures.length > 0 && garde(iso)) return iso;
    }
    return null;
  };
  const props: Proposition[] = [];
  const pose = (p: Omit<Proposition, 'heure'> & { heure: string | null }) => {
    if (!p.heure || props.length >= 3) return;
    if (props.some((x) => x.iso === p.iso && x.heure === p.heure)) return;
    props.push({ ...p, heure: p.heure });
  };
  const sonHeure = (iso: string) => placeLaPlusProche(places(iso).heures, o.heureHabituelle);

  const reprise = o.reprise && /^\d{4}-\d{2}-\d{2}$/.test(o.reprise) ? o.reprise : null;
  if (reprise && reprise >= o.aujourdhui) {
    const iso = premierJour(reprise);
    if (iso) {
      const pourquoi = iso === reprise
        ? (o.heureHabituelle ? 'Le jour de sa reprise, à son heure.' : 'Le jour de sa reprise.')
        : `Sa reprise tombe le ${o.jourDit(reprise)}, ${places(reprise).ferme ? 'jour de fermeture' : 'complet'} : la place suivante.`;
      pose({ cle: 'date', titre: 'À sa date', iso, heure: sonHeure(iso), pourquoi });
    }
  }
  const tot = premierJour(o.aujourdhui);
  /* Sa date est déjà le premier jour libre : elle dit aussi « le plus tôt ». */
  if (tot && !props.some((p) => p.iso === tot)) {
    pose({
      cle: 'tot', titre: 'Le plus tôt', iso: tot, heure: places(tot).heures[0] ?? null,
      pourquoi: reprise && reprise < o.aujourdhui ? `Sa reprise était due le ${o.jourDit(reprise)} : la première place libre.` : 'La première place libre.',
    });
  }
  if (o.jourHabituel !== null && o.jourHabituel !== undefined) {
    const j = o.jourHabituel;
    const iso = premierJour(o.aujourdhui, (x) => jourDeLaSemaine(x) === j && !props.some((p) => p.iso === x));
    if (iso) pose({ cle: 'jour', titre: `Son ${o.nomDuJour(j)}`, iso, heure: sonHeure(iso), pourquoi: `Elle vient le plus souvent le ${o.nomDuJour(j)}.` });
  }
  /* Une nouvelle venue, ou des habitudes qui ne donnent qu'une place : les
     jours suivants, chacun à sa première place. */
  let depuis = props.length ? [...props].sort((a, b) => b.iso.localeCompare(a.iso))[0].iso : o.aujourdhui;
  while (props.length < 3) {
    const iso = premierJour(ajouteJours(depuis, 1), (x) => !props.some((p) => p.iso === x));
    if (!iso) break;
    pose({ cle: 'autre', titre: 'Un autre jour', iso, heure: sonHeure(iso), pourquoi: 'Si les autres dates ne lui vont pas.' });
    depuis = iso;
  }
  return props;
}
