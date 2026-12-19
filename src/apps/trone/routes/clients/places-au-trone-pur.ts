/* ══ LES PLACES LIMITÉES AU TRÔNE — 4 novembre 2026 ═══════════════════════
   La décision de Yéman (maquette « Places limitées » AhFRNqiggFoaiR725iKSQe,
   « construis ») : −15 % sur les shampoings, lavages et soins, du mardi au
   vendredi, jamais le samedi, seulement un jour vide, trois places par jour
   décomptées (« Remise : il reste 3 places », « il reste 2 places », « il
   reste une place »), une réservation au plein tarif ce jour-là ferme les
   places restantes, une place prise est gardée. Une seule remise : jamais de
   place pour une tête aux prix convenus, abonnée, ni qui a déjà une remise
   (famille, code, remise de la main). Les jours, les places, l'horizon, le
   pourcentage et l'allumage se règlent dans Système › Paramètres.

   La règle elle-même vit dans `shared/offres-pur.ts` (`offreDuJourDeLaVenue`,
   `occupationDuJour`, `placesRestantes`), lue aussi par le site et Ma
   Couronne. CE MODULE NE LA RÉÉCRIT PAS : il dit seulement comment les trois
   portes du Trône (la fenêtre du rendez-vous, la Caisse, Son prochain rituel)
   la nourrissent depuis le carnet, et comment la carte des Paramètres écrit
   l'offre. Il est PUR (aucun magasin, aucun React) pour s'éprouver sans écran :
   `node scripts/verifie-les-places-au-trone.mjs --prouve`.

   LES HEURES DE LA VENUE — 18 décembre 2026. « Change l'offre de saison de
   mardi à vendredi à 2 jours le mercredi et le samedi de 16h à 18h »
   (Yéman). La règle commune (`heuresDeLaVenue`, `lHeureTombeBien`,
   offres-pur) borne l'heure où le rendez-vous COMMENCE ; les places restent
   comptées par jour. Ce module y ajoute ce que les portes du Trône disent
   quand l'heure tombe hors de la plage (« Places limitées : remise de 16 h à
   18 h. »), et le réglage de la plage dans la carte des Paramètres. Chaque
   porte passe l'heure du rendez-vous (`heure` de la venue) : sans elle, une
   offre bornée ne remise rien. Et une place ne survit pas à un déplacement
   hors de ses jours ou de sa plage (`sansLaPlaceQuiNeTientPlus`), quelle
   que soit la porte du Trône qui déplace. */
import { remiseEnFrancsArrondie } from '../../../../shared/arrondi-des-remises-pur';
import {
  codeNormalise, ditLesPlaces, estAPlaces, isoDuJour, joursEntre, laPlageDite, laVenueTombeBien, lesJoursDits, lHeureTombeBien, minutesDeLHeure,
  occupationDuJour, offreDuJourDeLaVenue, placesRestantes, plageDeLaVenue, porteSurLeJourDeLaVenue, porteSurLHeureDeLaVenue, remiseFamilleDeLaTete,
  remisesDeLaMainSeules, JOURS_DES_OFFRES,
  type HeuresDeLaVenue, type OccupationDuJour, type OffreCodee, type RdvACompter, type VenueAJuger,
} from '../../../../shared/offres-pur';

/** L'offre que règle la carte des Paramètres, posée en base par un réglage SQL. */
export const ID_DES_PLACES = 'of-places-limitees';
export const CODE_DES_PLACES = 'PLACES15';
export const TITRE_DES_PLACES = 'Places limitées';
/** L'ancienne offre du mercredi, éteinte : seule sa liste de gestes sert encore,
    quand la carte crée l'offre des places avant le réglage SQL. */
export const ID_DU_MERCREDI = 'of-mercredi15';

type OffreAuTrone = OffreCodee & { id?: string; branchId?: string; title?: string };

/* ── LE COMPTE, VU D'UN RENDEZ-VOUS ─────────────────────────────────────── */

/** Un rendez-vous qu'on relit (la fenêtre, le ticket de la Caisse). */
export type RdvRelu = { id: string; date?: string; status?: string; offreId?: string; codeOffre?: string };

/** L'offre à places dont ce rendez-vous porte la marque (son identifiant, ou
    à défaut son code), quelle que soit sa date. */
export function offreDesPlacesDuRdv<T extends OffreAuTrone>(rdv: Pick<RdvRelu, 'offreId' | 'codeOffre'> | null | undefined, offres: readonly T[]): T | undefined {
  if (!rdv) return undefined;
  return offres.find((o) => estAPlaces(o)
    && ((!!o.id && rdv.offreId === o.id) || (!!codeNormalise(o.code) && codeNormalise(rdv.codeOffre) === codeNormalise(o.code))));
}

/** LA PLACE QU'IL TIENT À CETTE DATE : l'identifiant de l'offre. Rien si la
    date relue n'est plus la sienne (déplacé, il redemande une place au jour
    neuf) ni s'il est annulé. C'est `offreTenue` d'`offreDuJourDeLaVenue`. */
export function placeTenue(rdv: RdvRelu | null | undefined, dateIso: string | null | undefined, offres: readonly OffreAuTrone[]): string | undefined {
  if (!rdv || rdv.status === 'annulé' || !dateIso) return undefined;
  if (String(rdv.date ?? '').slice(0, 10) !== String(dateIso).slice(0, 10)) return undefined;
  return offreDesPlacesDuRdv(rdv, offres)?.id;
}

/** Une pièce du comptoir, telle que le compte la lit. */
export type PieceACompter = { branchId?: string; date?: string; kind?: string; discountLabel?: string };

/** LES PLACES PRISES PAR UNE CLIENTE DE PASSAGE. Un ticket sans rendez-vous ne
    laisse rien au carnet : sa place se lit sur la pièce, dont le libellé de
    remise commence par le code de l'offre (« PLACES15 · 15 % hors gamme »,
    `libelleDuCode`). Sans ce compte, chaque passage d'un jour vide aurait
    trouvé ses trois places intactes. */
export function prisesAuComptoir(
  offre: { code?: string },
  pieces: readonly PieceACompter[],
  dateIso: string,
  branchId?: string,
): number {
  const code = codeNormalise(offre.code);
  if (!code) return 0;
  return pieces.filter((p) => !!p && p.kind !== 'devis'
    && String(p.date ?? '').slice(0, 10) === dateIso
    && (!branchId || !p.branchId || p.branchId === branchId)
    && codeNormalise(String(p.discountLabel ?? '').split('·')[0]) === code).length;
}

/** Ce que le Trône sait d'une venue : ce que lit `offreDuJourDeLaVenue`, plus
    le carnet d'où l'occupation se tire. */
export type VenueDuTrone = Omit<VenueAJuger, 'occupation' | 'offreTenue' | 'placesConnues'> & {
  /** Le carnet (le compte écarte les autres maisons et les annulés). */
  rdvs: readonly RdvACompter[];
  /** Le rendez-vous qu'on relit, s'il existe déjà. */
  relu?: RdvRelu | null;
  /** Les pièces du comptoir, pour une cliente de passage (ticket sans rendez-vous). */
  pieces?: readonly PieceACompter[];
};

export type JugementDuTrone<T> = {
  offre: T;
  /** Une offre à places (sinon, une offre du jour d'hier, sans compte). */
  aPlaces: boolean;
  /** Ce rendez-vous tient déjà sa place à cette date : elle est gardée. */
  tenue: boolean;
  /** Les places qui restent ce jour-là pour les autres, AVANT qu'il n'en prenne. */
  restantes: number | null;
};

/** L'OCCUPATION QUE VOIT CE RENDEZ-VOUS. Le rendez-vous relu est ôté du compte
    (`saufId`) quand il tient sa place : il ne la prend pas deux fois. S'il est
    déjà posé ce jour-là AU PLEIN TARIF, il reste compté parmi les autres : il
    a fermé le jour en le prenant (« une réservation au plein tarif ce jour-là
    ferme les places restantes »), et le rouvrir n'y change rien. Sans quoi
    rouvrir une réservation faite au plein tarif sur un jour vide lui aurait
    offert la remise et rendu au site des places que la base tient fermées.
    Déplacé à un autre jour, il n'est pas de ce jour : le compte est celui des
    autres. */
export function occupationPourLeRdv(
  offre: OffreAuTrone,
  rdvs: readonly RdvACompter[],
  dateIso: string,
  e: { branchId?: string; relu?: RdvRelu | null; pieces?: readonly PieceACompter[] } = {},
): OccupationDuJour {
  const tenue = placeTenue(e.relu, dateIso, [offre]);
  const occ = occupationDuJour(offre, rdvs, dateIso, { branchId: e.branchId, saufId: tenue ? e.relu?.id : undefined });
  return e.pieces ? { ...occ, prises: occ.prises + prisesAuComptoir(offre, e.pieces, dateIso, e.branchId) } : occ;
}

/** L'OFFRE DU JOUR QUI VAUT POUR CE RENDEZ-VOUS AU TRÔNE, ou `null`. Chaque
    offre à places se juge sur SON compte (l'occupation est propre à l'offre),
    les autres comme avant ; à plusieurs, la plus forte remise, comme
    `offreDuJourDeLaVenue`.

    `heure` (18 décembre 2026) : l'heure où le rendez-vous commence, que
    chaque porte passe (la fenêtre, son heure choisie ; la Caisse, celle du
    rendez-vous soldé, ou l'heure qu'il est pour une cliente de passage).
    Elle va telle quelle à `offreDuJourDeLaVenue` : une offre bornée en heures
    ne vaut que dans sa plage, une offre sans plage ne la lit pas. */
export function lOffreDuJourAuTrone<T extends OffreAuTrone>(offres: readonly T[], v: VenueDuTrone): JugementDuTrone<T> | null {
  const { rdvs, relu, pieces, ...venue } = v;
  const date = venue.dateIso ? String(venue.dateIso).slice(0, 10) : null;
  const aujourdhui = venue.aujourdhui ?? isoDuJour(new Date());
  let mieux: JugementDuTrone<T> | null = null;
  for (const o of offres) {
    let j: JugementDuTrone<T> | null = null;
    if (estAPlaces(o)) {
      if (!date) continue;
      const tenue = placeTenue(relu, date, [o]);
      const occupation = occupationPourLeRdv(o, rdvs, date, { branchId: venue.branchId, relu, pieces });
      const r = offreDuJourDeLaVenue([o], { ...venue, aujourdhui, occupation, offreTenue: tenue });
      if (r) j = { offre: r, aPlaces: true, tenue: !!tenue, restantes: placesRestantes(o, date, occupation, aujourdhui) };
    } else {
      const r = offreDuJourDeLaVenue([o], venue);
      if (r) j = { offre: r, aPlaces: false, tenue: false, restantes: null };
    }
    if (j && (!mieux || (j.offre.discountPct ?? 0) > (mieux.offre.discountPct ?? 0))) mieux = j;
  }
  return mieux;
}

/** CE QUE LE BANDEAU ET LE PANIER DISENT : « Places limitées · Remise : il
    reste 2 places » avant la pose (les places restantes), « Places limitées ·
    place tenue » après (le rendez-vous la garde). Une offre sans places dit
    son seul titre. */
export function ditLaPlaceDuRdv(j: Pick<JugementDuTrone<{ title?: string }>, 'offre' | 'aPlaces' | 'tenue' | 'restantes'>): string {
  const titre = String(j.offre.title ?? '').trim() || TITRE_DES_PLACES;
  if (!j.aPlaces) return titre;
  if (j.tenue) return `${titre} · place tenue`;
  return (j.restantes ?? 0) > 0 ? `${titre} · ${ditLesPlaces(j.restantes as number)}` : titre;
}

/** L'offre à places qui POURRAIT valoir ce jour-là pour ces gestes : active, de
    la maison, un de ses jours, dans sa saison, sur un geste qu'elle couvre.
    Sert à dire pourquoi elle ne se pose pas ; elle ne remise rien. Elle ne
    regarde pas l'heure (18 décembre 2026) : une heure hors de la plage est
    justement un « pourquoi » à dire (`pourquoiSansPlace`). */
export function offreAPlacesDuJour<T extends OffreAuTrone>(
  offres: readonly T[],
  v: { branchId?: string; dateIso: string | null | undefined; serviceIds: readonly string[] },
): T | null {
  if (!v.dateIso) return null;
  const gestes = new Set(v.serviceIds);
  return offres.find((o) => !!o && o.active && estAPlaces(o) && !!codeNormalise(o.code)
    && !(o.branchId && v.branchId && o.branchId !== v.branchId)
    && laVenueTombeBien(o, v.dateIso)
    && (o.serviceIds ?? []).some((id) => gestes.has(id))) ?? null;
}

/** POURQUOI LA PLACE NE SE POSE PAS, dit à l'équipe : une remise qui ne vient
    pas sans raison passe pour une panne. Rien quand il n'y a rien à dire (un
    jour passé, une offre éteinte). Le premier motif l'emporte, dans l'ordre de
    la règle « une seule remise ». `jour` : le motif tient au jour (déjà pris,
    complet, trop loin), et non à la cliente ; l'écran le dit plus bas.

    L'HEURE (18 décembre 2026) : un rendez-vous qui commence hors de la plage
    de l'offre (« de 16 h à 18 h ») le dit, en peu de mots (« Places
    limitées : remise de 16 h à 18 h. »), avec `heure` à vrai. Après les
    motifs de la cliente, et après ceux du jour : un jour complet ne s'ouvre
    pas à 16 h non plus. Sauf pour un rendez-vous qui tient déjà sa place
    (`tenue`) : elle l'attend dans la plage, c'est le seul motif à dire. */
export function pourquoiSansPlace(
  o: OffreAuTrone & { title?: string },
  v: {
    dateIso: string; aujourdhui: string; occupation: OccupationDuJour;
    prixConvenus?: boolean; abonnee?: boolean; famille?: boolean; autreRemise?: boolean;
    dejaUnCode?: string | boolean; couvert?: boolean; forfait?: boolean;
    /** L'heure où le rendez-vous commence, `HH:MM`. */
    heure?: string | null;
    /** Il tient déjà sa place à cette date (`placeTenue`). */
    tenue?: boolean;
  },
): { texte: string; jour: boolean; heure?: boolean } | null {
  const titre = String(o.title ?? '').trim() || TITRE_DES_PLACES;
  const pct = Math.round(o.discountPct ?? 0);
  const non = (raison: string) => ({ texte: `${titre} ne s’applique pas : ${raison}.`, jour: false });
  if (v.prixConvenus) return non('ses prix convenus s’appliquent (une seule remise)');
  if (v.abonnee) return non('elle a une formule à cette date (une seule remise)');
  if (v.famille) return non('la remise famille de son foyer s’applique (une seule remise)');
  if (v.dejaUnCode) return non(typeof v.dejaUnCode === 'string' ? `ce rendez-vous porte déjà le code ${v.dejaUnCode}` : 'un autre code est déjà posé');
  if (v.couvert) return non('le rituel est couvert par l’abonnement');
  if (v.forfait) return non('un forfait est posé');
  if (v.autreRemise) return non('une remise est déjà posée (une seule remise)');
  const j = String(v.dateIso).slice(0, 10);
  if (j < v.aujourdhui) return null;
  const horsDeLaPlage = porteSurLHeureDeLaVenue(o) && !lHeureTombeBien(o, v.heure);
  const laPlage = { texte: ditLaPlageDeLOffre({ ...o, title: titre }), jour: true, heure: true };
  if (horsDeLaPlage && v.tenue) return laPlage;
  const horizon = Math.floor(o.horizonJours ?? 0);
  if (horizon > 0 && joursEntre(v.aujourdhui, j) > horizon) return { texte: `${titre} : les places s’ouvrent ${horizon} jours à l’avance.`, jour: true };
  if (o.jourVideSeulement && v.occupation.autres > 0) return { texte: `${titre} : le jour a déjà des rendez-vous, aucune place à −${pct} %.`, jour: true };
  if (placesRestantes(o, j, v.occupation, v.aujourdhui) === 0) return { texte: `${titre} : plus de place à −${pct} % ce jour-là.`, jour: true };
  if (horsDeLaPlage) return laPlage;
  return null;
}

/* ── L'HEURE HORS DE LA PLAGE — 18 décembre 2026 ────────────────────────── */

/** « 16:00 » depuis des minutes. */
const heureDesMinutes = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** CE QUE L'ÉCRAN DIT D'UNE HEURE HORS DE LA PLAGE, court et direct (« des
    libellés courts », Yéman) : « Places limitées : remise de 16 h à 18 h. ».
    Une plage illisible ne prend aucune heure (offres-pur), et l'écran le dit
    plutôt que de laisser croire à une panne. */
export function ditLaPlageDeLOffre(o: { title?: string; heuresDeLaVenue?: HeuresDeLaVenue | null }): string {
  const titre = String(o.title ?? '').trim() || TITRE_DES_PLACES;
  const plage = laPlageDite(o);
  return plage ? `${titre} : remise ${plage}.` : `${titre} : plage d’heures illisible, aucune remise.`;
}

/** L'OFFRE QUE L'HEURE SEULE ÉCARTE : celle qui vaudrait pour ce rendez-vous à
    une heure de sa plage, et ne vaut pas à la sienne. La Caisse (et la
    fenêtre, pour une offre du jour sans places) le disent d'une ligne. Rien
    quand une offre vaut déjà, ni quand autre chose l'écarte aussi (une seule
    remise, le jour complet, l'offre écartée) : ce n'est plus l'heure. */
export function horsDeSaPlage<T extends OffreAuTrone>(offres: readonly T[], v: VenueDuTrone): { offre: T; texte: string } | null {
  if (lOffreDuJourAuTrone(offres, v)) return null;
  for (const o of offres) {
    if (!o || !porteSurLHeureDeLaVenue(o) || lHeureTombeBien(o, v.heure)) continue;
    const p = plageDeLaVenue(o);
    if (!p || p.de >= p.a) continue;
    const dedans = lOffreDuJourAuTrone([o], { ...v, heure: heureDesMinutes(p.de) });
    if (dedans) return { offre: dedans.offre, texte: ditLaPlageDeLOffre(dedans.offre) };
  }
  return null;
}

/** L'HEURE DE LA VENUE AU COMPTOIR (18 décembre 2026) : celle du rendez-vous
    soldé ; pour une cliente de passage aujourd'hui, son heure d'arrivée,
    figée à l'ouverture de la vente (`arrivee`), à défaut l'heure qu'il est ;
    un ticket d'un autre jour sans rendez-vous n'en a pas. */
export function lHeureDuTicket(o: {
  rituel: { time?: string } | null; venue: string; aujourdhui: string; arrivee: string | null; maintenant: string;
}): string | null {
  if (o.rituel) return o.rituel.time || null;
  if (o.venue !== o.aujourdhui) return null;
  return o.arrivee || o.maintenant;
}

/* ══ UNE PLACE NE SURVIT PAS À SON DÉPLACEMENT — 18 décembre 2026 ═════════
   « Change l'offre de saison de mardi à vendredi à 2 jours le mercredi et le
   samedi de 16h à 18h » (Yéman). DÉCISION DE LA SESSION : une place tenue ne
   survit pas à une heure sortie de la plage, ni à un jour sorti de ses jours,
   sans exception pour une place prise avant la plage. Le glisser du
   calendrier, Perle, « Proposer une autre date », la carte « Son prochain
   rituel » et le foyer qui suit la fenêtre déplaçaient le rendez-vous en lui
   laissant son code, son offre et ses lignes à −15 %.

   AU TRÔNE, ON DÉPLACE, ET LA MARQUE S'EN VA : le code et l'offre du jour de
   la venue, l'écart « Ne pas l'appliquer », les lignes de la place
   (`remisesDeLaMainDuRdv`), comme `sansLaPlaceDuJour` (actions.tsx). Une
   remise posée à la main reste ; un code nominatif, ou le code d'une offre
   sans jours de la venue (ROSE15), n'est pas une place. Un rendez-vous qui
   reste dans ses jours et dans sa plage garde la sienne.

   LE PRIX FIGÉ SUIT : il portait la remise. `lePrix` lit un rendez-vous sans
   prix figé (l'écran passe `apptTotalXof`, que ce module ne voit pas) ; ce
   que la place retirait, lu avec elle puis sans elle, se rend au prix figé.
   Le montant convenu d'une prestation à prix libre ne bouge donc pas.

   NE BOUGENT PAS : un rendez-vous annulé ou honoré (le passé), ni celui qui
   a déjà sa pièce (son prix est écrit sur elle). */

/** Un rendez-vous tel qu'un déplacement le réécrit. */
export type RdvQuiBouge = {
  id: string; date?: string; time?: string; status?: string; branchId?: string; invoiceId?: string;
  serviceIds: readonly string[];
  codeOffre?: string; offreId?: string; horsOffreDuJour?: boolean;
  remisesLignes?: readonly ({ pct?: number; xof?: number } | null | undefined)[];
  priceXof?: number;
};

/** L'OFFRE DU JOUR DE LA VENUE DONT CE RENDEZ-VOUS PORTE LA MARQUE, à sa
    maison : son identifiant d'offre d'abord, sinon son code. Avec ou sans
    places : l'offre du mercredi d'hier se juge comme les places limitées. */
export function offreDuJourDuRdv<T extends OffreAuTrone>(
  rdv: { offreId?: string; codeOffre?: string; branchId?: string } | null | undefined,
  offres: readonly T[],
): T | undefined {
  if (!rdv) return undefined;
  const siennes = offres.filter((o) => !!o && porteSurLeJourDeLaVenue(o) && (!o.branchId || !rdv.branchId || o.branchId === rdv.branchId));
  const c = codeNormalise(rdv.codeOffre);
  return siennes.find((o) => !!o.id && rdv.offreId === o.id) ?? (c ? siennes.find((o) => codeNormalise(o.code) === c) : undefined);
}

/** SA PLACE TIENT-ELLE À SA DATE ET À SON HEURE ? Un de ses jours, dans sa
    saison, à une heure de sa plage. Toujours vrai sans marque. */
export function laPlaceTientIci(
  rdv: { date?: string; time?: string; offreId?: string; codeOffre?: string; branchId?: string },
  offres: readonly OffreAuTrone[],
): boolean {
  const o = offreDuJourDuRdv(rdv, offres);
  return !o || (laVenueTombeBien(o, rdv.date) && lHeureTombeBien(o, rdv.time));
}

/** CE QUE L'ÉCRAN DIT QUAND LA PLACE TOMBE, court et direct : « Places
    limitées : remise ôtée, elle vaut le mercredi ou le samedi, de 16 h à
    18 h. » */
export function ditLaPlaceOtee(o: { title?: string; joursDeLaVenue?: readonly string[]; heuresDeLaVenue?: HeuresDeLaVenue | null }): string {
  const titre = String(o.title ?? '').trim() || TITRE_DES_PLACES;
  if (porteSurLHeureDeLaVenue(o) && !laPlageDite(o)) return `${titre} : remise ôtée, plage d’heures illisible.`;
  const quand = [lesJoursDits(o.joursDeLaVenue ?? []), laPlageDite(o)].filter(Boolean).join(', ');
  return quand ? `${titre} : remise ôtée, elle vaut ${quand}.` : `${titre} : remise ôtée.`;
}

/** LE RENDEZ-VOUS, À SA NOUVELLE DATE ET SA NOUVELLE HEURE, SANS LA PLACE QUI
    NE TIENT PLUS. Rendu tel quel (le même objet) quand rien ne tombe. */
export function sansLaPlaceQuiNeTientPlus<T extends RdvQuiBouge>(
  rdv: T,
  offres: readonly OffreAuTrone[],
  lePrix: ((r: T) => number | undefined) | null,
): T {
  if (!rdv || rdv.status === 'annulé' || rdv.status === 'honoré' || rdv.invoiceId) return rdv;
  if (laPlaceTientIci(rdv, offres)) return rdv;
  const main = remisesDeLaMainDuRdv(rdv, offres);
  const reste = main.some((r) => !!r && ((r.pct ?? 0) > 0 || (r.xof ?? 0) > 0));
  const sans = {
    ...rdv,
    codeOffre: undefined, offreId: undefined, horsOffreDuJour: undefined,
    remisesLignes: reste ? rdv.serviceIds.map((_, k) => main[k] ?? null) : undefined,
  } as T;
  if (typeof rdv.priceXof !== 'number' || !lePrix) return sans;
  /* Lus SANS L'ARGENT : l'arrondi du code ne se lit plus dès qu'un versement
     est reçu, alors qu'il est dans le prix figé ; le lire avec les versements
     ferait payer l'arrondi deux fois (9 000 + 1 500 = 10 500 pour 10 000). */
  const sansLArgent = (r: T): T => ({ ...r, priceXof: undefined, payments: undefined, paidXof: undefined } as T);
  const avec = lePrix(sansLArgent(rdv));
  const sansElle = lePrix(sansLArgent(sans));
  if (typeof avec !== 'number' || typeof sansElle !== 'number' || !Number.isFinite(avec) || !Number.isFinite(sansElle)) return sans;
  return { ...sans, priceXof: Math.max(0, Math.round(rdv.priceXof + Math.max(0, sansElle - avec))) };
}

/** LES RENDEZ-VOUS DÉPLACÉS (`ids`), chacun sans la place qui ne tient plus ;
    les autres tels quels. Ce que le Trône écrit après `appliqueLeDeplacement`. */
export function sansLesPlacesQuiNeTiennentPlus<T extends RdvQuiBouge>(
  rdvs: readonly T[],
  ids: readonly string[],
  offres: readonly OffreAuTrone[],
  lePrix: ((r: T) => number | undefined) | null,
): T[] {
  const bougent = new Set(ids);
  return rdvs.map((a) => (bougent.has(a.id) ? sansLaPlaceQuiNeTientPlus(a, offres, lePrix) : a));
}

/** CE QUE « DÉFAIRE » REND À LA PLACE : la marque et le prix d'avant, pour
    les rendez-vous qui la portaient. */
export type MarqueDeLaPlace = Pick<RdvQuiBouge, 'id' | 'codeOffre' | 'offreId' | 'horsOffreDuJour' | 'remisesLignes' | 'priceXof'>;

export function lesMarquesDeLaPlace(rdvs: readonly RdvQuiBouge[], ids: readonly string[], offres: readonly OffreAuTrone[]): MarqueDeLaPlace[] {
  return ids
    .map((id) => rdvs.find((a) => a.id === id))
    .filter((a): a is RdvQuiBouge => !!a && !!offreDuJourDuRdv(a, offres))
    .map((a) => ({
      id: a.id, codeOffre: a.codeOffre, offreId: a.offreId, horsOffreDuJour: a.horsOffreDuJour,
      remisesLignes: a.remisesLignes ? a.remisesLignes.map((r) => (r ? { ...r } : null)) : undefined, priceXof: a.priceXof,
    }));
}

/** « DÉFAIRE » : chaque rendez-vous dont le déplacement a ôté la place la
    retrouve, avec son prix d'avant. Celui qui la porte encore n'est pas
    touché. */
export function remetsLesMarquesDeLaPlace<T extends RdvQuiBouge>(rdvs: readonly T[], marques: readonly MarqueDeLaPlace[]): T[] {
  const parId = new Map(marques.map((m) => [m.id, m]));
  return rdvs.map((a) => {
    const m = parId.get(a.id);
    if (!m || codeNormalise(a.codeOffre) || a.offreId) return a;
    return {
      ...a, codeOffre: m.codeOffre, offreId: m.offreId, horsOffreDuJour: m.horsOffreDuJour,
      remisesLignes: m.remisesLignes ? m.remisesLignes.map((r) => (r ? { ...r } : null)) : undefined, priceXof: m.priceXof,
    } as T;
  });
}

/** CE QUE LE DÉPLACEMENT A ÔTÉ, DIT : la phrase de la première place tombée
    (`ditLaPlaceOtee`), vide quand chacun garde la sienne. */
export function ditLesPlacesOtees(apres: readonly RdvQuiBouge[], marques: readonly MarqueDeLaPlace[], offres: readonly OffreAuTrone[]): string {
  for (const m of marques) {
    const r = apres.find((a) => a.id === m.id);
    if (!r || codeNormalise(r.codeOffre) || r.offreId) continue;
    const o = offreDuJourDuRdv({ offreId: m.offreId, codeOffre: m.codeOffre, branchId: r.branchId }, offres);
    if (o) return ditLaPlaceOtee(o);
  }
  return '';
}

/** Les remises de la main d'un rendez-vous relu, celles de sa place ôtées. Une
    place se repose à chaque rendu (son pourcentage du jour) ; ses lignes ne
    sont donc jamais « de la main ». `remisesDeLaMainSeules` les reconnaît à
    leur pourcentage : si le réglage a changé depuis la pose (15 % devenu
    20 %), la ligne de la place passerait pour une remise de la main, et la
    place se perdrait sous « une seule remise ». Sur un rendez-vous qui porte
    la marque d'une offre à places, une ligne en pour cent seul sur un geste
    couvert est la sienne. */
export function remisesDeLaMainDuRdv(
  rdv: { codeOffre?: string; offreId?: string; serviceIds: readonly string[]; remisesLignes?: readonly ({ pct?: number; xof?: number } | null | undefined)[] },
  offres: readonly OffreAuTrone[],
): ({ pct?: number; xof?: number } | null)[] {
  const seules = remisesDeLaMainSeules(rdv, offres);
  const o = offreDesPlacesDuRdv(rdv, offres);
  if (!o) return seules;
  const couvre = new Set(o.serviceIds ?? []);
  return seules.map((r, i) => (r && !r.xof && (r.pct ?? 0) > 0 && couvre.has(rdv.serviceIds[i]) ? null : r));
}

/* ── LA REMISE FAMILLE D'UNE TÊTE ───────────────────────────────────────── */

/** LE TAUX FAMILLE QUI VAUT POUR CETTE TÊTE. Une seule remise : aux prix
    convenus ou abonnée, rien (`remiseFamilleDeLaTete`) ; un geste offert au
    panier, rien non plus (une seule faveur, 16 août 2026). */
export const famPctDeLaTete = (pctDuCompte: number, t: { prixConvenus?: boolean; abonnee?: boolean; gesteAuPanier?: boolean }): number =>
  t.gesteAuPanier ? 0 : remiseFamilleDeLaTete(pctDuCompte, t);

/** LA PART QUI PREND LA REMISE FAMILLE : ni un forfait (déjà réduit), ni un
    geste sans remise (le Rituel Sówà™, « aucune remise », 4 novembre 2026). */
export const baseDeLaRemiseFamille = (lignes: readonly { net: number; forfait?: boolean; sansRemise?: boolean }[]): number =>
  Math.max(0, lignes.reduce((n, l) => n + (l.forfait || l.sansRemise ? 0 : Math.max(0, Math.round(l.net))), 0));

/** La remise famille en francs exacts, sur cette part. */
export const remiseFamilleEnFrancs = (lignes: readonly { net: number; forfait?: boolean; sansRemise?: boolean }[], pct: number): number =>
  pct > 0 ? remiseEnFrancsArrondie(baseDeLaRemiseFamille(lignes), pct) : 0;

/* ── LA REMISE SUR TOUT, JAMAIS SUR LE RITUEL SÓWÀ™ ─────────────────────
   4 novembre 2026, au sélecteur (Yéman) : « Le Rituel Sówà™ ne prend AUCUNE
   remise, même posée à la main ». La remise sur tout du rendez-vous, en pour
   cent comme en francs, porte sur le reste ; la ligne du Sówà garde son prix.
   Un rendez-vous sans geste sans remise se calcule exactement comme hier. */

export type RemiseSurTout = {
  /** Ce que le pourcentage retire, en francs. */
  pctXof: number;
  /** Les francs de la main, arrêtés où commence la part sans remise. */
  xof: number;
  /** Le total après la remise sur tout. */
  netXof: number;
  /** Le pourcentage s'écrit en francs : `apptNetXof` l'appliquerait sinon au
      rendez-vous entier, Sówà compris. */
  enFrancs: boolean;
};

export function laRemiseSurTout(e: {
  /** Le total du rendez-vous, remises de ligne déduites. */
  brutXof: number;
  /** La part des gestes sans remise (`gesteSansRemise`). */
  sansRemiseXof: number;
  pct: number;
  xof: number;
  /** La part que prend le pourcentage, quand elle est plus petite que « tout
      sauf le Sówà » (la remise famille épargne aussi les forfaits). */
  basePctXof?: number;
  /** L'ARRONDI DES REMISES EN % (7 novembre 2026) : le pourcentage qu'on
      POSE maintenant monte au 500 F supérieur et s'écrit en francs. Faux
      pour un pourcentage déjà enregistré, laissé tel quel à la réouverture
      (le passé ne bouge pas). Absent : faux. */
  arrondi?: boolean;
}): RemiseSurTout {
  const brut = Math.max(0, Math.round(e.brutXof));
  const sans = Math.min(brut, Math.max(0, Math.round(e.sansRemiseXof)));
  const base = Math.min(brut - sans, Math.max(0, Math.round(e.basePctXof ?? brut - sans)));
  const pct = Math.max(0, Math.min(100, e.pct || 0));
  const pctXof = e.arrondi ? remiseEnFrancsArrondie(base, pct) : Math.round(base * (pct / 100));
  const saisi = Math.max(0, Math.round(e.xof || 0));
  const xof = sans > 0 ? Math.min(saisi, Math.max(0, brut - sans - pctXof)) : saisi;
  return { pctXof, xof, netXof: Math.max(0, brut - pctXof - xof), enFrancs: (sans > 0 || !!e.arrondi) && pctXof > 0 };
}

/** LES REMISES DE LIGNE, CELLE D'UN GESTE SANS REMISE ÔTÉE : posée avant le
    4 novembre 2026 sur le Rituel Sówà™, elle ne revient pas à la réouverture
    d'un rendez-vous qui n'est pas figé. Tableau parallèle aux gestes. */
export function remisesHorsDuGesteSansRemise<R>(
  remises: readonly (R | null | undefined)[],
  serviceIds: readonly string[],
  sansRemise: (serviceId: string) => boolean,
): (R | null)[] {
  return remises.map((r, i) => (r && !sansRemise(serviceIds[i]) ? r : null));
}

/** LA PHRASE DE L'ÉCRAN, sur la ligne et sous la remise sur tout : « Le
    Rituel Sówà™ ne prend aucune remise. » Le nom vient du catalogue. */
export function ditLeGesteSansRemise(nom?: string | null): string {
  const n = String(nom ?? '').trim() || 'Rituel Sówà™';
  return /^rituel\b/i.test(n) ? `Le ${n} ne prend aucune remise.` : `${n} ne prend aucune remise.`;
}

/** LA REMISE FAMILLE QUI SUIT À LA VISITE SUIVANTE (`remiseFamilleQuiSuit`,
    la reprise, « Reprogrammé depuis l'encaissement ») : plus rien pour une
    tête passée aux prix convenus ou abonnée à la date de la suite. */
export const laFamilleSuitElle = (t: { prixConvenus?: boolean; abonnee?: boolean }): boolean => !t.prixConvenus && !t.abonnee;

/* ── LE RÉGLAGE (Système › Paramètres › Places limitées) ────────────────── */

/** Les jours qu'on coche : du mardi au samedi (la Maison ferme le lundi et le dimanche). */
export const JOURS_REGLABLES = ['Mar', 'Mer', 'Jeu', 'Ven', 'Sam'] as const;
export const DEFAUTS_DES_PLACES = { jours: ['Mar', 'Mer', 'Jeu', 'Ven'], places: 3, horizon: 14, pct: 15, jourVide: true } as const;
export const BORNES_DES_PLACES = {
  places: { min: 1, max: 10 },
  horizon: { min: 1, max: 60 },
  pct: { min: 5, max: 50 },
} as const;

/** Une plage d'heures telle que la carte l'écrit, en `HH:MM` : `de` comprise,
    `a` exclue (18 décembre 2026). */
export type PlageReglee = { de: string; a: string };

/** LE RÉGLAGE. `heures` (18 décembre 2026) : la plage où le rendez-vous doit
    commencer, `null` pour toute la journée ; lue telle quelle sur l'offre
    (une plage illisible se montre illisible). `jourVide` : « seulement un
    jour vide », tel que l'offre le porte. */
export type ReglageDesPlaces = {
  active: boolean; jours: string[]; places: number; horizon: number; pct: number;
  heures: PlageReglee | null; jourVide: boolean;
};

/** LES HEURES DES DEUX MENUS DE LA CARTE, de 08:00 à 21:00 par demi-heure :
    la Maison ouvre à 8 h et reçoit jusqu'au soir. */
export const HEURES_DE_LA_PLAGE: readonly string[] = Array.from({ length: 27 }, (_, i) => heureDesMinutes(8 * 60 + i * 30));

/** LA PLAGE REMISE AU PROPRE, en `HH:MM`, ou `null` quand une heure ne se lit
    pas ou que le début n'est pas avant la fin. */
export function plageReglee(v: { de?: unknown; a?: unknown } | null | undefined): PlageReglee | null {
  const de = minutesDeLHeure(v?.de);
  const a = minutesDeLHeure(v?.a);
  if (de === null || a === null || de >= a) return null;
  return { de: heureDesMinutes(de), a: heureDesMinutes(a) };
}

/** Une heure remise en `HH:MM` (« 16h » devient « 16:00 »), ou rien quand
    elle ne se lit pas : ce que montrent les deux menus de la carte. */
export const heureReglee = (v: unknown): string => {
  const m = minutesDeLHeure(v);
  return m === null ? '' : heureDesMinutes(m);
};

/** LA FIN PROPOSÉE quand on choisit un début sans plage posée : deux heures
    plus tard, jamais après la dernière heure des menus. */
export function finParDefaut(de: string): string {
  const m = minutesDeLHeure(de);
  const derniere = minutesDeLHeure(HEURES_DE_LA_PLAGE[HEURES_DE_LA_PLAGE.length - 1]) as number;
  return m === null ? '' : heureDesMinutes(Math.min(m + 120, derniere));
}

/** POURQUOI LA CARTE REFUSE UNE PLAGE, ou `null` quand elle se pose. Un début
    qui n'est pas avant la fin ne s'écrit jamais : la règle commune lirait une
    plage vide, et la remise disparaîtrait de partout sans un mot. */
export function refusDeLaPlage(v: { de?: unknown; a?: unknown }): string | null {
  const de = minutesDeLHeure(v.de);
  const a = minutesDeLHeure(v.a);
  if (de === null || a === null) return 'Choisissez l’heure du début et celle de la fin.';
  if (de >= a) return 'Le début doit venir avant la fin.';
  return null;
}

/** Un nombre tenu dans ses bornes ; illisible, le défaut. */
export function borne(v: unknown, b: { min: number; max: number }, defaut: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return defaut;
  return Math.max(b.min, Math.min(b.max, n));
}

/** Les jours dans l'ordre de la semaine, les seuls réglables. */
export const joursRanges = (jours: readonly string[]): string[] =>
  JOURS_DES_OFFRES.filter((j) => (JOURS_REGLABLES as readonly string[]).includes(j) && jours.includes(j));

/** LE RÉGLAGE TEL QU'IL EST : lu sur l'offre, les défauts quand elle n'existe
    pas encore (le premier enregistrement la crée). */
export function reglageDesPlaces(offres: readonly OffreAuTrone[]): ReglageDesPlaces & { existe: boolean; gestes: number } {
  const o = offres.find((x) => x?.id === ID_DES_PLACES);
  const mercredi = offres.find((x) => x?.id === ID_DU_MERCREDI);
  if (!o) {
    return {
      existe: false, active: false, jours: [...DEFAUTS_DES_PLACES.jours], places: DEFAUTS_DES_PLACES.places,
      horizon: DEFAUTS_DES_PLACES.horizon, pct: DEFAUTS_DES_PLACES.pct, heures: null, jourVide: DEFAUTS_DES_PLACES.jourVide,
      gestes: (mercredi?.serviceIds ?? []).length,
    };
  }
  return {
    existe: true,
    active: !!o.active,
    jours: joursRanges(o.joursDeLaVenue ?? []),
    places: borne(o.placesParJour, BORNES_DES_PLACES.places, DEFAUTS_DES_PLACES.places),
    horizon: borne(o.horizonJours, BORNES_DES_PLACES.horizon, DEFAUTS_DES_PLACES.horizon),
    pct: borne(o.discountPct, BORNES_DES_PLACES.pct, DEFAUTS_DES_PLACES.pct),
    heures: porteSurLHeureDeLaVenue(o) ? { de: String(o.heuresDeLaVenue?.de ?? ''), a: String(o.heuresDeLaVenue?.a ?? '') } : null,
    /* Absent, il vaut vrai : la carte l'écrivait toujours ainsi avant le 18 décembre 2026. */
    jourVide: o.jourVideSeulement !== false,
    gestes: (o.serviceIds ?? []).length,
  };
}

/** Les champs d'affichage qu'une offre neuve reprend de l'ancienne offre du
    mercredi, et leurs replis. */
type OffreEcrite = OffreAuTrone & Record<string, unknown>;

/** LES OFFRES APRÈS LE RÉGLAGE. L'offre des places reçoit les jours (dans
    l'ordre de la semaine), les places, l'horizon, le pourcentage (et son
    « −15 % » affiché) et l'allumage, bornés. Son code ne change pas : il
    marque les places déjà prises. ABSENTE, elle naît des défauts et des
    gestes de l'ancienne offre du mercredi, à la maison de la carte. Les
    autres offres ne bougent pas.

    18 décembre 2026 (« le mercredi et le samedi de 16h à 18h », Yéman) :
    · LA PLAGE (`heures`) : absente du changement, elle ne bouge pas ; `null`,
      l'offre vaut toute la journée et le champ s'en va ; posée, elle s'écrit
      en `HH:MM` si le début vient avant la fin, et sinon rien ne change (la
      carte la refuse avant, `refusDeLaPlage`).
    · « SEULEMENT UN JOUR VIDE » N'EST PLUS FORCÉ : la carte l'écrivait à vrai
      à chaque réglage, et aurait rallumé ce que le réglage du jour éteint en
      base. Il reste tel que l'offre le porte (vrai pour une offre neuve). */
export function offresApresLeReglage<T extends OffreEcrite>(
  offres: readonly T[],
  changes: Partial<ReglageDesPlaces>,
  e: { branchId: string },
): T[] {
  /* Absente, l'offre se lit éteinte : régler un nombre ne l'allume pas dans
     le dos de la direction, seul l'interrupteur le fait. */
  const lu = reglageDesPlaces(offres);
  const r: Omit<ReglageDesPlaces, 'heures'> = {
    active: changes.active ?? lu.active,
    jours: joursRanges(changes.jours ?? lu.jours),
    places: borne(changes.places ?? lu.places, BORNES_DES_PLACES.places, DEFAUTS_DES_PLACES.places),
    horizon: borne(changes.horizon ?? lu.horizon, BORNES_DES_PLACES.horizon, DEFAUTS_DES_PLACES.horizon),
    pct: borne(changes.pct ?? lu.pct, BORNES_DES_PLACES.pct, DEFAUTS_DES_PLACES.pct),
    jourVide: changes.jourVide ?? lu.jourVide,
  };
  /* `undefined` : la plage ne bouge pas ; `null` : toute la journée. */
  const plage: PlageReglee | null | undefined = changes.heures === undefined ? undefined
    : changes.heures === null ? null
      : plageReglee(changes.heures) ?? undefined;
  const champs = {
    active: r.active,
    joursDeLaVenue: r.jours,
    placesParJour: r.places,
    jourVideSeulement: r.jourVide,
    horizonJours: r.horizon,
    discountPct: r.pct,
    deal: `−${r.pct} %`,
  };
  const avecLaPlage = (o: T): T => {
    if (plage === undefined) return o;
    if (plage !== null) return { ...o, heuresDeLaVenue: { ...plage } };
    const sans: Record<string, unknown> = { ...o };
    delete sans.heuresDeLaVenue;
    return sans as T;
  };
  if (offres.some((o) => o?.id === ID_DES_PLACES)) {
    return offres.map((o) => (o?.id === ID_DES_PLACES ? avecLaPlage({ ...o, ...champs }) : o));
  }
  const mercredi = offres.find((o) => o?.id === ID_DU_MERCREDI) as OffreEcrite | undefined;
  const neuve = {
    title: TITRE_DES_PLACES,
    tag: TITRE_DES_PLACES,
    sub: 'sur les shampoings, lavages et soins, un jour encore vide',
    audience: typeof mercredi?.audience === 'string' ? mercredi.audience : 'Tous',
    days: Array.isArray(mercredi?.days) ? [...(mercredi.days as string[])] : [...JOURS_DES_OFFRES],
    heureDebut: typeof mercredi?.heureDebut === 'string' ? mercredi.heureDebut : '08h',
    heureFin: typeof mercredi?.heureFin === 'string' ? mercredi.heureFin : '20h',
    ...(typeof mercredi?.parcours === 'string' && mercredi.parcours ? { parcours: mercredi.parcours } : {}),
    vitrine: true,
    id: ID_DES_PLACES,
    branchId: e.branchId,
    code: CODE_DES_PLACES,
    serviceIds: [...(mercredi?.serviceIds ?? [])],
    ...champs,
    ...(plage ? { heuresDeLaVenue: { ...plage } } : {}),
  } as unknown as T;
  return [...offres, neuve];
}
