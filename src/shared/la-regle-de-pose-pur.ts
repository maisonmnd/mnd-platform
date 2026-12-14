/* ══ UNE SEULE RÈGLE DE POSE AU COMPTOIR — 1er décembre 2026 ════════════
   « Plus de double réservation depuis le comptoir » (audit du Trône, A5,
   validé par Yéman). La base juge la place pour Ma Couronne, le site et
   Opale (`pose_si_libre`, le garde `une_place_en_ligne`) ; elle laisse
   passer tout ce que l'équipe écrit. Au Trône, trois juges se
   contredisaient :
   - la fenêtre du rendez-vous proposait une heure libre (`placesDuJour`,
     un petit service et son voisin comptés pour une place) puis disait
     « les fauteuils sont occupés » (`raisonDeLHeure`, qui comptait chaque
     rendez-vous) ; la règle des deux têtes chez Team (moins de 150 locks)
     n'y était pas ;
   - le glisser-déposer du Calendrier ne regardait que le même maître, ni
     les fauteuils, ni l'ouverture, ni 08:30, ni les jours fermés ;
   - la fenêtre du foyer avait ses propres heures (08:30–21:30 tous les
     jours), refusait deux têtes chez Team, et comptait une heure pour un
     rendez-vous sans durée écrite.

   UNE SEULE RÈGLE, celle des places libres du site (`creneauxLibres`,
   agenda-pur), aux fauteuils de la branche (le comptoir n'a pas le plafond
   des places en ligne : les deux fauteuils sont à lui) :
   - l'ouverture du jour, exceptions et fermetures annoncées comprises
     (`ouvertureDuJour`) ; aucun rendez-vous avant son heure d'ouverture, ni
     avant 08:30 (`PREMIER_RENDEZ_VOUS_MIN`) : ces deux-là n'ont pas de
     « Poser quand même » ;
   - le rituel finit avant la fermeture, ou dans la grâce de la fermeture
     (`depassementMin`, 14 décembre 2026 : « la même grâce au comptoir »,
     Yéman — une heure après, le jour même et tout décembre, celle du juge
     du serveur et du site, `depassementDeLaFermeture`) ; il commence
     toujours avant la fermeture ; aucun mur posé (blocage) ;
   - les fauteuils : un petit service partage UNE place avec un seul voisin
     (`placesPrises`, 0242) ;
   - le maître choisi : une cliente à la fois chez une personne ; chez Team,
     deux au plus, jamais deux têtes de 150 locks ou plus ensemble sauf un
     petit service (`bloqueLaVenue`, 0238 et 0240).
   Le passé n'est pas un motif de place : la fenêtre ne propose pas une
   heure passée, et dit à part qu'un rendez-vous posé après son heure ne
   part vers personne.

   UNE HEURE N'EST PROPOSÉE QUE SI LE JUGE LA DIT LIBRE, ET LE JUGE NE SE
   TAIT QUE SUR UNE HEURE PROPOSÉE : `placesDuJour` (rdv-fluide-pur) est la
   grille de `creneauxLibres` filtrée par `jugeLaPlace`, `raisonDeLHeure`
   en est le texte. Le banc `verifie-une-seule-regle-de-pose` le prouve sur
   des journées tirées au hasard, et confronte la grille à `creneauxLibres`.

   CE MODULE EST PUR : ni magasin, ni réseau, ni React. La lecture de la
   base vit dans `la-place-a-la-base.ts`. */

import {
  DEUX_TETES_AU_PLUS, MAITRE_QUI_PARTAGE, PREMIER_RENDEZ_VOUS_MIN, SEUIL_TETE_LOURDE, bloqueLaVenue, hhmmDeMinutes, minutesDeHhmm,
  placesPrises, teteLourde, type CreneauOccupe, type FenetreDuJour,
} from './agenda-pur';

/** Ce qui occupe un fauteuil ce jour-là : un rendez-vous non annulé, autre
    que celui qu'on pose ou qu'on déplace. `lourde` : sa tête a 150 locks ou
    plus ; `qui` sert seulement à dire la raison. */
export type Occupant = { maitre: string; debutMin: number; dureeMin: number; lourde?: boolean; qui?: string };
export type Plage = readonly [number, number];

/** La durée qu'un juge retient : un quart d'heure au moins, en minutes rondes. */
export const dureeJugee = (dureeMin: number): number => Math.max(15, Math.round(Number.isFinite(dureeMin) ? dureeMin : 0));

/** La grâce de la fermeture qu'un juge retient : des minutes rondes, jamais
    négatives ; absente, 0 (le rituel finit avant la fermeture). */
export const graceJugee = (depassementMin: number | undefined): number => Math.max(0, Math.round(Number(depassementMin) || 0));

/** POURQUOI UNE HEURE N'EST PAS LIBRE. */
export type MotifDeLaPlace =
  | { genre: 'avant-ouverture'; ouvreMin: number }
  | { genre: 'avant-le-premier' }
  | { genre: 'ferme' }
  | { genre: 'apres-la-fermeture'; ouvreMin: number; fermeMin: number; finMin: number; /** La fin au plus tard, grâce comprise (= `fermeMin` sans grâce). */ finAuPlusMin: number }
  | { genre: 'bloque' }
  | { genre: 'fauteuils'; sieges: number }
  | { genre: 'maitre'; maitre: string; pourquoi: 'une-a-la-fois' | 'deux-au-plus' | 'deux-lourdes'; premier: Occupant; autres: number };

export type VerdictDeLaPlace = {
  libre: boolean;
  motifs: MotifDeLaPlace[];
  /** L'heure d'ouverture et 08:30 : la main du Trône ne passe jamais outre. */
  sansPasseDroit: boolean;
};

const SANS_PASSE_DROIT: ReadonlySet<MotifDeLaPlace['genre']> = new Set(['avant-ouverture', 'avant-le-premier']);

/** CE QUI OCCUPE L'HEURE : les fauteuils et le maître, rien d'autre. C'est
    la part du juge que la base peut contredire (un rendez-vous posé
    ailleurs pendant qu'on choisissait). */
export function motifsDOccupation(o: {
  debutMin: number;
  dureeMin: number;
  occupes: readonly Occupant[];
  sieges: number;
  maitre?: string;
  lourde?: boolean;
}): MotifDeLaPlace[] {
  const duree = dureeJugee(o.dureeMin);
  const fin = o.debutMin + duree;
  const ensemble = o.occupes.filter((a) => o.debutMin < a.debutMin + a.dureeMin && fin > a.debutMin);
  const motifs: MotifDeLaPlace[] = [];
  const sieges = Math.max(0, Math.floor(Number.isFinite(o.sieges) ? o.sieges : 0));
  /* LES FAUTEUILS (0 = non comptés) : un petit service et un seul voisin ne
     prennent qu'une place, le compte de `creneauxLibres` et de la base. */
  if (sieges > 0 && placesPrises(duree, ensemble) > sieges) motifs.push({ genre: 'fauteuils', sieges });
  /* LE MAÎTRE CHOISI. Sans maître, rien à juger ici : un ancien rendez-vous
     sans maître ne passe pas pour le sien. */
  if (o.maitre) {
    const m = o.maitre;
    const chezLui = ensemble.filter((a) => a.maitre === m).sort((a, b) => a.debutMin - b.debutMin);
    const genants = chezLui.filter((a) => bloqueLaVenue(m, o.lourde, a, duree));
    if (genants.length) {
      motifs.push({ genre: 'maitre', maitre: m, pourquoi: m === MAITRE_QUI_PARTAGE ? 'deux-lourdes' : 'une-a-la-fois', premier: genants[0], autres: chezLui.length - 1 });
    } else if (chezLui.length >= DEUX_TETES_AU_PLUS) {
      motifs.push({ genre: 'maitre', maitre: m, pourquoi: 'deux-au-plus', premier: chezLui[0], autres: chezLui.length - 1 });
    }
  }
  return motifs;
}

/** LE JUGE D'UNE HEURE, au comptoir. Une heure est libre quand aucun motif
    ne la retient. */
export function jugeLaPlace(o: {
  heure: string;
  durationMin: number;
  ouverture: FenetreDuJour;
  occupes: readonly Occupant[];
  bloques: readonly Plage[];
  sieges: number;
  /** Le maître choisi ; vide ou absent : les fauteuils seuls. */
  maitre?: string;
  /** La tête de la venue : 150 locks ou plus. */
  lourde?: boolean;
  /** Les minutes qu'un rituel peut finir après la fermeture
      (`depassementDeLaFermeture`, 14 décembre 2026). Absent : 0. */
  depassementMin?: number;
}): VerdictDeLaPlace {
  const debut = minutesDeHhmm(o.heure);
  const duree = dureeJugee(o.durationMin);
  const fin = debut + duree;
  const grace = graceJugee(o.depassementMin);
  const motifs: MotifDeLaPlace[] = [];
  /* L'OUVERTURE DU JOUR. Un jour fermé n'a pas d'heures ; 08:30 vaut tous
     les jours (16 novembre 2026). */
  if (o.ouverture.closed) {
    motifs.push({ genre: 'ferme' });
    if (debut < PREMIER_RENDEZ_VOUS_MIN) motifs.push({ genre: 'avant-le-premier' });
  } else {
    if (debut < o.ouverture.openMin) motifs.push({ genre: 'avant-ouverture', ouvreMin: o.ouverture.openMin });
    else if (debut < PREMIER_RENDEZ_VOUS_MIN) motifs.push({ genre: 'avant-le-premier' });
    /* Il commence avant la fermeture, et finit au plus tard dans sa grâce. */
    if (debut >= o.ouverture.closeMin || fin > o.ouverture.closeMin + grace) {
      motifs.push({ genre: 'apres-la-fermeture', ouvreMin: o.ouverture.openMin, fermeMin: o.ouverture.closeMin, finMin: fin, finAuPlusMin: o.ouverture.closeMin + grace });
    }
  }
  if (o.bloques.some(([s, e]) => debut < e && fin > s)) motifs.push({ genre: 'bloque' });
  motifs.push(...motifsDOccupation({ debutMin: debut, dureeMin: duree, occupes: o.occupes, sieges: o.sieges, maitre: o.maitre, lourde: o.lourde }));
  return { libre: motifs.length === 0, motifs, sansPasseDroit: motifs.some((x) => SANS_PASSE_DROIT.has(x.genre)) };
}

/** LA GRILLE D'UN JOUR, celle de `creneauxLibres` : de l'ouverture, au pas
    donné, un point avant 08:30 posé à 08:30 une seule fois, jusqu'à ce que
    le rituel ne tienne plus avant la fermeture — ou sa grâce
    (`depassementMin`, 14 décembre 2026). Un jour fermé n'en a pas. */
export function grilleDuJour(ouverture: FenetreDuJour, dureeMin: number, pasMin = 30, depassementMin = 0): string[] {
  if (ouverture.closed) return [];
  const duree = dureeJugee(dureeMin);
  const pas = Math.max(5, Math.round(pasMin));
  const finAuPlus = ouverture.closeMin + graceJugee(depassementMin);
  const out: string[] = [];
  let dernier = -1;
  for (let g = ouverture.openMin; g < ouverture.closeMin; g += pas) {
    const m = Math.max(g, PREMIER_RENDEZ_VOUS_MIN);
    if (m + duree > finAuPlus) break;
    if (m <= dernier) continue;
    dernier = m;
    out.push(hhmmDeMinutes(m));
  }
  return out;
}

/** LES HEURES D'UN JOUR QU'UN MENU PROPOSE, sans juger la place : de
    l'ouverture (jamais avant 08:30) à la dernière demi-heure avant la
    fermeture. Un jour fermé (ouvert exprès au comptoir) : `defaut`. */
export function heuresDuMenu(ouverture: FenetreDuJour, defaut: readonly string[], pasMin = 30): string[] {
  if (ouverture.closed) return [...defaut];
  const out: string[] = [];
  const pas = Math.max(5, Math.round(pasMin));
  let dernier = -1;
  for (let g = ouverture.openMin; g < ouverture.closeMin; g += pas) {
    const m = Math.max(g, PREMIER_RENDEZ_VOUS_MIN);
    if (m >= ouverture.closeMin) break;
    if (m <= dernier) continue;
    dernier = m;
    out.push(hhmmDeMinutes(m));
  }
  return out.length ? out : [...defaut];
}

/* ══ LA RAISON, DITE ══════════════════════════════════════════════════ */

export type RaisonDite = {
  bloque: boolean;
  texte: string;
  sansPasseDroit?: boolean;
};

/** CE QUE L'HEURE CHOISIE DOIT DIRE, d'un verdict. Libre : `null`. Une
    phrase par motif, le plus fort d'abord ; l'heure d'ouverture et 08:30
    se disent seuls (rien d'autre ne compte, la main n'y passe pas). */
export function ditLaPlace(v: VerdictDeLaPlace, o: {
  heure: string;
  maitre?: string;
  /** « mercredi 28 octobre 2026 » : la date se dit avec son année. */
  jourDit: string;
  /** La première place libre de ce jour, pour proposer une issue. */
  premiereLibre?: string | null;
  /** Un autre maître qui la recevrait à cette heure, pour le dire. */
  autreMaitreLibre?: string | null;
  /** Ne pas dire la première place libre (la base ne connaît que cette heure). */
  sansIssue?: boolean;
}): RaisonDite | null {
  if (v.libre) return null;
  const ouvre = v.motifs.find((x): x is Extract<MotifDeLaPlace, { genre: 'avant-ouverture' }> => x.genre === 'avant-ouverture');
  if (ouvre) {
    const h = hhmmDeMinutes(ouvre.ouvreMin);
    return { bloque: true, sansPasseDroit: true, texte: `La Maison ouvre à ${h} le ${o.jourDit} : aucun rendez-vous n’y commence avant ${h}. Choisissez ${h} ou plus tard.` };
  }
  if (v.motifs.some((x) => x.genre === 'avant-le-premier')) {
    const h = hhmmDeMinutes(PREMIER_RENDEZ_VOUS_MIN);
    return { bloque: true, sansPasseDroit: true, texte: `Avant ${h} : le premier rendez-vous de la journée est à ${h}. Choisissez ${h} ou plus tard.` };
  }
  const dits: string[] = [];
  let avecIssue = false;
  const fauteuils = v.motifs.find((x): x is Extract<MotifDeLaPlace, { genre: 'fauteuils' }> => x.genre === 'fauteuils');
  if (v.motifs.some((x) => x.genre === 'ferme')) dits.push(`La Maison est fermée le ${o.jourDit}.`);
  const apres = v.motifs.find((x): x is Extract<MotifDeLaPlace, { genre: 'apres-la-fermeture' }> => x.genre === 'apres-la-fermeture');
  if (apres) {
    /* Avec la grâce de la fermeture (décembre, le jour même), la fin au plus
       tard se dit : « peut finir jusqu'à 21:30 ». */
    const grace = apres.finAuPlusMin > apres.fermeMin ? ` et un rituel commencé peut finir jusqu’à ${hhmmDeMinutes(apres.finAuPlusMin)} ce jour-là` : '';
    dits.push(`Hors des heures d’ouverture : la Maison ouvre de ${hhmmDeMinutes(apres.ouvreMin)} à ${hhmmDeMinutes(apres.fermeMin)}${grace}, le rituel irait de ${o.heure} à ${hhmmDeMinutes(apres.finMin)}.`);
    avecIssue = true;
  }
  if (fauteuils) {
    const plein = fauteuils.sieges === 1 ? 'Le fauteuil est occupé' : `Les ${fauteuils.sieges} fauteuils sont occupés`;
    dits.push(`${plein} le ${o.jourDit} à ${o.heure} : cette heure est pleine.`);
    avecIssue = true;
  }
  /* LE MAÎTRE, quand les fauteuils ne sont pas déjà pleins (sinon, rien de
     plus à apprendre). */
  const chezLui = v.motifs.find((x): x is Extract<MotifDeLaPlace, { genre: 'maitre' }> => x.genre === 'maitre');
  if (chezLui && !fauteuils) {
    const a = chezLui.premier;
    const qui = a.qui || 'une cliente';
    const de = `de ${hhmmDeMinutes(a.debutMin)} à ${hhmmDeMinutes(a.debutMin + a.dureeMin)}`;
    if (chezLui.pourquoi === 'deux-au-plus') {
      dits.push(`${chezLui.maitre} reçoit déjà deux clientes à cette heure : deux au plus chez ${chezLui.maitre}.`);
    } else if (chezLui.pourquoi === 'deux-lourdes') {
      dits.push(`${chezLui.maitre} reçoit déjà ${qui} ${de}, une tête de plus de ${SEUIL_TETE_LOURDE} locks : jamais deux têtes lourdes ensemble chez ${chezLui.maitre}.`);
    } else {
      dits.push(`${chezLui.maitre} reçoit déjà ${qui} ${de}${chezLui.autres > 0 ? `, et ${chezLui.autres} autre${chezLui.autres > 1 ? 's' : ''}` : ''} : une cliente à la fois chez ${chezLui.maitre}.`);
    }
    if (o.autreMaitreLibre) dits.push(`${o.autreMaitreLibre} est libre à cette heure.`);
    avecIssue = true;
  }
  if (v.motifs.some((x) => x.genre === 'bloque')) {
    dits.push(`Un créneau est bloqué au planning à cette heure${o.maitre ? ` pour ${o.maitre}` : ''}.`);
    avecIssue = true;
  }
  if (avecIssue && !o.sansIssue) dits.push(o.premiereLibre ? `Première place libre ce jour-là : ${o.premiereLibre}.` : 'Plus aucune place ce jour-là.');
  return { bloque: true, texte: dits.join(' ') };
}

/* ══ CE QUI OCCUPE UN JOUR, LU DU CARNET ═════════════════════════════ */

/** Un rendez-vous tel que le juge le lit. `locksAnnonces` : le nombre dit
    au site ou à Opale, écrit sur le rendez-vous par la base (0238). */
export type RdvAJuger = {
  id: string;
  date: string;
  time?: string;
  status?: string;
  master?: string;
  clientId?: string;
  locksAnnonces?: unknown;
};

/** LES OCCUPANTS D'UN JOUR : tout rendez-vous non annulé qui a une heure,
    sauf ceux qu'on pose ou qu'on déplace (`sauf`). Sa tête est lourde par
    ses locks annoncés ou ceux de sa fiche, comme `tete_lourde` (0238). */
export function occupantsDuJour<T extends RdvAJuger>(rdvs: readonly T[], iso: string, o: {
  sauf?: readonly string[];
  dureeDe: (a: T) => number;
  locksDe?: (clientId: string) => unknown;
  quiDe?: (a: T) => string | undefined;
}): Occupant[] {
  const sauf = new Set(o.sauf ?? []);
  return rdvs
    .filter((a) => a.date === iso && a.status !== 'annulé' && !!a.time && /^\d{1,2}:\d{2}$/.test(a.time) && !sauf.has(a.id))
    .map((a) => ({
      maitre: a.master ?? '',
      debutMin: minutesDeHhmm(a.time as string),
      dureeMin: o.dureeDe(a),
      lourde: teteLourde(a.locksAnnonces) || (!!a.clientId && !!o.locksDe && teteLourde(o.locksDe(a.clientId))),
      qui: o.quiDe?.(a),
    }));
}

/* ══ LA PLACE, RELUE À LA BASE ════════════════════════════════════════ */

/** LA BASE A-T-ELLE VU LA PLACE SE REMPLIR ? Les créneaux que rend
    `creneaux_occupes` pour ce jour (jamais qui), moins la place que tient
    encore à la base chaque rendez-vous qu'on déplace (`retirer`, sa
    position d'avant, une fois chacun), plus ce qu'on pose dans le même
    geste avant celui-ci (`avec`). Seuls les fauteuils et le maître se
    rejugent : l'ouverture et les murs sont ceux du poste, déjà jugés. */
export function laPlaceALaBase(o: {
  creneaux: readonly CreneauOccupe[];
  iso: string;
  heure: string;
  durationMin: number;
  sieges: number;
  maitre?: string;
  lourde?: boolean;
  retirer?: readonly { jour: string; maitre: string; debut: string }[];
  avec?: readonly Occupant[];
}): VerdictDeLaPlace {
  const restants = o.creneaux.filter((c) => c && c.jour === o.iso && typeof c.debut === 'string' && /^\d{1,2}:\d{2}$/.test(c.debut));
  for (const r of o.retirer ?? []) {
    if (r.jour !== o.iso) continue;
    const i = restants.findIndex((c) => (c.maitre ?? '') === (r.maitre ?? '') && minutesDeHhmm(c.debut) === minutesDeHhmm(r.debut));
    if (i >= 0) restants.splice(i, 1);
  }
  const occupes: Occupant[] = [
    ...restants.map((c) => ({ maitre: c.maitre ?? '', debutMin: minutesDeHhmm(c.debut), dureeMin: Number(c.duree) || 60, ...(c.lourde ? { lourde: true } : {}) })),
    ...(o.avec ?? []),
  ];
  const motifs = motifsDOccupation({ debutMin: minutesDeHhmm(o.heure), dureeMin: o.durationMin, occupes, sieges: o.sieges, maitre: o.maitre, lourde: o.lourde });
  return { libre: motifs.length === 0, motifs, sansPasseDroit: false };
}

/** LA PHRASE DE LA BASE, quand elle voit la place prise. */
export function ditLaBase(v: VerdictDeLaPlace, o: { heure: string; maitre?: string; jourDit: string }): string | null {
  /* L'issue (« première place libre ») ne se sait pas d'ici : la base ne
     dit que cette heure. */
  const r = ditLaPlace(v, { heure: o.heure, maitre: o.maitre, jourDit: o.jourDit, sansIssue: true });
  if (!r) return null;
  return `La base voit cette place prise : un autre poste ou une porte en ligne vient de la remplir. ${r.texte}`;
}

/* ══ PLUSIEURS POSES D'UN GESTE (un foyer, un déplacement) ════════════ */

/** Un rendez-vous qu'on pose ou qu'on déplace, à sa nouvelle place. */
export type PoseAJuger = { id: string; iso: string; heure: string; dureeMin: number; maitre: string; lourde: boolean; qui?: string };

const enOccupant = (p: PoseAJuger): Occupant => ({ maitre: p.maitre, debutMin: minutesDeHhmm(p.heure), dureeMin: dureeJugee(p.dureeMin), lourde: p.lourde, qui: p.qui });

/** LES POSES D'UN MÊME GESTE, AU POSTE : chacune jugée avec ce qui occupe
    son jour (sans les rendez-vous du geste, `occupantsDe` les retire) et les
    poses du geste qui la précèdent. La première qui ne tient pas, ou rien. */
export function jugeLesPoses(o: {
  poses: readonly PoseAJuger[];
  occupantsDe: (iso: string) => readonly Occupant[];
  ouvertureDe: (iso: string) => FenetreDuJour;
  bloquesDe: (iso: string, maitre: string) => readonly Plage[];
  sieges: number;
  /** La grâce de la fermeture de ce jour (`depassementDeLaFermeture`). Absente : 0. */
  depassementDe?: (iso: string) => number;
}): { indice: number; verdict: VerdictDeLaPlace } | null {
  for (const [i, p] of o.poses.entries()) {
    const avant = o.poses.slice(0, i).filter((x) => x.iso === p.iso).map(enOccupant);
    const verdict = jugeLaPlace({
      heure: p.heure, durationMin: p.dureeMin, ouverture: o.ouvertureDe(p.iso), occupes: [...o.occupantsDe(p.iso), ...avant],
      bloques: o.bloquesDe(p.iso, p.maitre), sieges: o.sieges, maitre: p.maitre, lourde: p.lourde, depassementMin: o.depassementDe?.(p.iso) ?? 0,
    });
    if (!verdict.libre) return { indice: i, verdict };
  }
  return null;
}

/** LES MÊMES POSES, À LA BASE : les fauteuils et les maîtres que la base
    tient maintenant, moins la place d'avant des rendez-vous qu'on déplace. */
export function laBaseVoitLesPoses(o: {
  creneaux: readonly CreneauOccupe[];
  poses: readonly PoseAJuger[];
  retirer?: readonly { jour: string; maitre: string; debut: string }[];
  sieges: number;
}): { indice: number; verdict: VerdictDeLaPlace } | null {
  for (const [i, p] of o.poses.entries()) {
    const verdict = laPlaceALaBase({
      creneaux: o.creneaux, iso: p.iso, heure: p.heure, durationMin: p.dureeMin, sieges: o.sieges, maitre: p.maitre, lourde: p.lourde,
      retirer: o.retirer, avec: o.poses.slice(0, i).filter((x) => x.iso === p.iso).map(enOccupant),
    });
    if (!verdict.libre) return { indice: i, verdict };
  }
  return null;
}

/* ══ LE CALENDRIER : GLISSER, DÉPOSER, DÉFAIRE ════════════════════════ */

/** UN RITUEL HONORÉ RESTE À SA DATE. Il a eu lieu : le glisser changerait le
    mois de son chiffre. Pour le corriger, on l'ouvre. */
export const RAISON_DU_RITUEL_HONORE = 'Ce rituel est honoré : il reste à sa date, et son chiffre dans son mois. Pour le corriger, ouvrez-le.';
export const peutGlisser = (a: { status?: string }): boolean => a.status !== 'honoré';

/** L'HEURE D'UNE DÉPOSE : calée sur la grille, jamais avant l'ouverture du
    jour ni avant 08:30, et commençant au plus tard une demi-heure avant la
    fermeture. Un jour fermé garde l'amplitude de la grille (le juge le dira
    fermé). */
export function heureDeLaDepose(o: { brutMin: number; pasMin: number; ouverture: FenetreDuJour; grilleDeMin: number; grilleAMin: number }): string {
  const pas = Math.max(5, Math.round(o.pasMin));
  const cale = Math.round(o.brutMin / pas) * pas;
  const de = Math.max(o.ouverture.closed ? o.grilleDeMin : o.ouverture.openMin, PREMIER_RENDEZ_VOUS_MIN);
  const a = Math.max(de, (o.ouverture.closed ? o.grilleAMin : o.ouverture.closeMin) - pas);
  return hhmmDeMinutes(Math.max(de, Math.min(a, cale)));
}

/** Ce que le déplacement change sur un rendez-vous, gardé pour « Défaire ». */
export type AvantLeDeplacement = { id: string; date: string; time: string; master: string; foyerId?: string };

/** LA PHOTO D'AVANT : la date, l'heure, le maître et le foyer de chaque
    rendez-vous que le geste va toucher. */
export function avantLeDeplacement(rdvs: readonly { id: string; date: string; time: string; master: string; foyerId?: string }[], ids: readonly string[]): AvantLeDeplacement[] {
  return ids
    .map((id) => rdvs.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => !!a)
    .map((a) => ({ id: a.id, date: a.date, time: a.time, master: a.master, ...(a.foyerId ? { foyerId: a.foyerId } : {}) }));
}

/** « DÉFAIRE » : chaque rendez-vous retrouve sa date, son heure, son maître
    et son foyer d'avant, PAR UNE MODIFICATION. Aucun rendez-vous ne sort de
    la liste ni n'y entre (jamais effacer puis recréer : la base réserve
    l'effacement à la direction, 0264), et ce qui a changé d'autre entre-temps
    (un règlement, une note) reste. */
export function defaisLeDeplacement<T extends { id: string; date: string; time: string; master: string; foyerId?: string }>(rdvs: readonly T[], avant: readonly AvantLeDeplacement[]): T[] {
  const parId = new Map(avant.map((x) => [x.id, x]));
  return rdvs.map((a) => {
    const x = parId.get(a.id);
    if (!x) return a;
    const { foyerId: _sans, ...sansFoyer } = a;
    return (x.foyerId ? { ...a, date: x.date, time: x.time, master: x.master, foyerId: x.foyerId } : { ...sansFoyer, date: x.date, time: x.time, master: x.master }) as T;
  });
}

/** Le temps de « Défaire », après un déplacement. */
export const DUREE_DU_DEFAIRE_MS = 15_000;

/* ══ LE FOYER, À LA MÊME RÈGLE ════════════════════════════════════════ */

export type TeteAPlacer = { clientId: string; dureeMin: number; lourde: boolean; permis: readonly string[] };
export type PlaceJugee = { clientId: string; time: string; master: string; aLaSuite: boolean; verdict: VerdictDeLaPlace };

/** OÙ S'ASSEOIT CHAQUE TÊTE DU FOYER, à la règle de la Maison.

    ENSEMBLE : chacune à l'heure dite, chez le premier maître qui la reçoit.
    Comme la base (`pose_si_libre`, 0238) : un maître seul à cette heure
    d'abord, sinon Team qui partage (deux têtes chez Team quand l'une a moins
    de 150 locks, ou un petit service). Une tête qu'aucun maître ne reçoit
    passe à la suite, après celle d'avant, chez son maître.

    À LA SUITE : chez un seul maître, l'une après l'autre ; une tête que ce
    maître ne reçoit pas va chez un autre qui la reçoit, à son heure.

    Chaque tête est jugée avec ce qui occupe déjà le jour ET les têtes déjà
    placées : son verdict se lit à côté de sa place. */
export function placeLeFoyerALaRegle(o: {
  tetes: readonly TeteAPlacer[];
  heure: string;
  ensemble: boolean;
  /** Les maîtres de la branche, le maître par défaut d'abord. */
  maitres: readonly string[];
  ouverture: FenetreDuJour;
  occupes: readonly Occupant[];
  bloquesDe: (maitre: string) => readonly Plage[];
  sieges: number;
  /** La grâce de la fermeture de ce jour (`depassementDeLaFermeture`). Absente : 0. */
  depassementMin?: number;
}): PlaceJugee[] {
  const placees: PlaceJugee[] = [];
  const poses: Occupant[] = [];
  const juge = (t: TeteAPlacer, heure: string, maitre: string) => jugeLaPlace({
    heure, durationMin: t.dureeMin, ouverture: o.ouverture, occupes: [...o.occupes, ...poses], bloques: o.bloquesDe(maitre), sieges: o.sieges, maitre, lourde: t.lourde,
    depassementMin: o.depassementMin,
  });
  const seulALHeure = (heure: string, duree: number, m: string) => {
    const d = minutesDeHhmm(heure);
    const f = d + dureeJugee(duree);
    return ![...o.occupes, ...poses].some((a) => a.maitre === m && d < a.debutMin + a.dureeMin && f > a.debutMin);
  };
  /* Le maître qui la reçoit à cette heure : seul d'abord, puis qui partage. */
  const quiLaRecoit = (t: TeteAPlacer, heure: string, dAbord?: string): string | null => {
    const candidats = (t.permis.length ? t.permis : o.maitres).filter((m) => !!m);
    const ordre = dAbord && candidats.includes(dAbord) ? [dAbord, ...candidats.filter((m) => m !== dAbord)] : candidats;
    return ordre.find((m) => seulALHeure(heure, t.dureeMin, m) && juge(t, heure, m).libre)
      ?? ordre.find((m) => juge(t, heure, m).libre)
      ?? null;
  };
  const place = (t: TeteAPlacer, heure: string, maitre: string, aLaSuite: boolean) => {
    const verdict = juge(t, heure, maitre);
    placees.push({ clientId: t.clientId, time: heure, master: maitre, aLaSuite, verdict });
    poses.push({ maitre, debutMin: minutesDeHhmm(heure), dureeMin: dureeJugee(t.dureeMin), lourde: t.lourde });
  };
  const defaut = (t: TeteAPlacer, prefere?: string): string => {
    const permis = (t.permis.length ? t.permis : o.maitres).filter((m) => !!m);
    if (prefere && permis.includes(prefere)) return prefere;
    return permis[0] ?? prefere ?? o.maitres[0] ?? '';
  };
  let curseur = minutesDeHhmm(o.heure);
  for (const [i, t] of o.tetes.entries()) {
    if (o.ensemble) {
      const m = quiLaRecoit(t, o.heure);
      if (m) { place(t, o.heure, m, false); continue; }
      /* Personne ne la reçoit à l'heure dite : à la suite de la précédente.
         La première tête reste à l'heure dite, son verdict le dira. */
      const avant = placees[placees.length - 1];
      if (!avant) { place(t, o.heure, defaut(t), false); continue; }
      const h = hhmmDeMinutes(minutesDeHhmm(avant.time) + dureeJugee(o.tetes[i - 1]?.dureeMin ?? 60));
      place(t, h, quiLaRecoit(t, h, avant.master) ?? defaut(t, avant.master), true);
      continue;
    }
    const h = hhmmDeMinutes(curseur);
    const avant = placees[placees.length - 1];
    place(t, h, quiLaRecoit(t, h, avant?.master) ?? defaut(t, avant?.master), i > 0);
    curseur += dureeJugee(t.dureeMin);
  }
  return placees;
}
