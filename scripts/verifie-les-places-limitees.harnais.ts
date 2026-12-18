/* LES PLACES LIMITEES, EPROUVEES — 4 novembre 2026.
   `node scripts/verifie-les-places-limitees.mjs` (et `--prouve`).

   La decision (Yeman, maquette « Places limitees » AhFRNqiggFoaiR725iKSQe,
   « construis ») : −15 % sur les shampoings, lavages et soins ; du mardi au
   vendredi, jamais le samedi ; seulement un jour vide ; trois places par
   jour, decomptees (« Remise : il reste 3 places », « il reste 2 places »,
   « il reste une place »), puis plus rien ; une reservation au plein tarif
   ce jour-la ferme les places restantes ; une place prise est gardee ; les
   jours des 14 jours a venir ; jamais pour une tete aux prix convenus,
   abonnee, ni qui a deja une remise. Les jours, les places et l'horizon sont
   des reglages : changes, la regle suit.

   TOUS LES ATTENDUS SONT ECRITS EN DUR, tires de ces phrases. */
import {
  ditLesPlaces, estAPlaces, gesteSansRemise, occupationDuJour, offreDuJourDeLaVenue, placesRestantes, remiseFamilleDeLaTete,
  type OccupationDuJour,
  courtPourLaVenue, laPlageDite, lHeureTombeBien, minutesDeLHeure, offreDuCode, offreDuCodePassee, plageDeLaVenue,
  porteSurLHeureDeLaVenue, pourquoiLOffreNeCourtPas,
} from '../src/shared/offres-pur';

let ko = 0;
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)?.slice(0, 200)}`));
};

const AUJ = '2026-11-05'; // un jeudi
const PLACES = {
  id: 'of-places', active: true, code: 'PLACES15', discountPct: 15,
  serviceIds: ['sv-shampoing', 'sv-soin'], joursDeLaVenue: ['Mar', 'Mer', 'Jeu', 'Ven'],
  placesParJour: 3, jourVideSeulement: true, horizonJours: 14, du: '2026-11-05', au: '2026-12-31',
};
const vide: OccupationDuJour = { prises: 0, autres: 0 };
const occ = (prises: number, autres: number): OccupationDuJour => ({ prises, autres });
const juge = (dateIso: string, o: OccupationDuJour | undefined, plus: Record<string, unknown> = {}) =>
  offreDuJourDeLaVenue([PLACES], { dateIso, serviceIds: ['sv-reprise', 'sv-shampoing'], occupation: o, aujourdhui: AUJ, ...plus })?.id ?? null;

/* ── 1. Le decompte ── */
dit('un mardi vide : trois places', 3, placesRestantes(PLACES, '2026-11-10', vide, AUJ));
dit('... il se dit « Remise : il reste 3 places »', 'Remise : il reste 3 places', ditLesPlaces(3));
dit('une place prise : deux', 2, placesRestantes(PLACES, '2026-11-10', occ(1, 0), AUJ));
dit('... « Remise : il reste 2 places »', 'Remise : il reste 2 places', ditLesPlaces(2));
dit('deux prises : une', 1, placesRestantes(PLACES, '2026-11-10', occ(2, 0), AUJ));
dit('... « Remise : il reste une place »', 'Remise : il reste une place', ditLesPlaces(1));
dit('trois prises : plus rien', 0, placesRestantes(PLACES, '2026-11-10', occ(3, 0), AUJ));
dit('... et la remise ne se pose plus', null, juge('2026-11-10', occ(3, 0)));
dit('une place libre : la remise se pose', 'of-places', juge('2026-11-10', occ(2, 0)));

/* ── 2. Les jours ── */
dit('le mercredi, le jeudi, le vendredi aussi', [3, 3, 3], ['2026-11-11', '2026-11-12', '2026-11-13'].map((d) => placesRestantes(PLACES, d, vide, AUJ)));
dit('jamais le samedi', null, placesRestantes(PLACES, '2026-11-14', vide, AUJ));
dit('... ni la remise le samedi', null, juge('2026-11-14', vide));
dit('le samedi coche au reglage : il s ouvre', 3, placesRestantes({ ...PLACES, joursDeLaVenue: ['Mar', 'Mer', 'Jeu', 'Ven', 'Sam'] }, '2026-11-14', vide, AUJ));
dit('cinq places au reglage : cinq', 5, placesRestantes({ ...PLACES, placesParJour: 5 }, '2026-11-10', vide, AUJ));
dit('un jour passe (mardi 3 novembre 2026, offre sans saison) : rien', null, placesRestantes({ ...PLACES, du: undefined }, '2026-11-03', vide, AUJ));

/* ── 3. Seulement un jour vide ── */
dit('un jour qui a deja un rendez-vous : aucune place', 0, placesRestantes(PLACES, '2026-11-10', occ(0, 1), AUJ));
dit('... et aucune remise', null, juge('2026-11-10', occ(0, 1)));
dit('une reservation au plein tarif apres une place : les restantes se ferment', 0, placesRestantes(PLACES, '2026-11-10', occ(1, 1), AUJ));
dit('une place prise est gardee, meme jour rempli', 'of-places', juge('2026-11-10', occ(2, 1), { offreTenue: 'of-places' }));
dit('... et meme les trois places prises par d autres', 'of-places', juge('2026-11-10', occ(3, 0), { offreTenue: 'of-places' }));

/* ── 4. Les 14 jours a venir ── */
dit('le quatorzieme jour : ouvert', 3, placesRestantes(PLACES, '2026-11-19', vide, AUJ));
dit('le quinzieme : pas encore', null, placesRestantes(PLACES, '2026-11-20', vide, AUJ));
dit('l horizon au reglage (21 jours) : le quinzieme s ouvre', 3, placesRestantes({ ...PLACES, horizonJours: 21 }, '2026-11-20', vide, AUJ));

/* ── 5. Une seule remise ── */
dit('jamais un jour qu on n a pas compte', null, juge('2026-11-10', undefined));
dit('jamais pour une tete aux prix convenus', null, juge('2026-11-10', vide, { prixConvenus: true }));
dit('jamais par-dessus une autre remise (famille, la main)', null, juge('2026-11-10', vide, { autreRemise: true }));
dit('jamais pour une abonnee (rituel couvert)', null, juge('2026-11-10', vide, { couvertParAbonnement: true }));
dit('jamais par-dessus un autre code', null, juge('2026-11-10', vide, { dejaUnCode: true }));
dit('jamais sur un rituel sans geste couvert', null,
  offreDuJourDeLaVenue([PLACES], { dateIso: '2026-11-10', serviceIds: ['sv-reprise'], occupation: vide, aujourdhui: AUJ })?.id ?? null);
dit('eteinte : rien', null, placesRestantes({ ...PLACES, active: false }, '2026-11-10', vide, AUJ));

/* ── 5 bis. Les places lues de la base (le site, Ma Couronne) ── */
dit('le site lit deux places : la remise se pose', 'of-places', juge('2026-11-10', undefined, { placesConnues: 2 }));
dit('le site lit zero place : rien', null, juge('2026-11-10', undefined, { placesConnues: 0 }));
dit('le site ne lit rien pour ce jour : rien', null, juge('2026-11-10', undefined, { placesConnues: null }));
dit('meme lues, jamais le samedi', null, juge('2026-11-14', undefined, { placesConnues: 3 }));
dit('meme lues, jamais pour les prix convenus', null, juge('2026-11-10', undefined, { placesConnues: 3, prixConvenus: true }));

/* ── 5 ter. Une seule remise, pour la famille aussi ; le Sowa sans remise ── */
dit('la remise famille d une tete aux prix convenus : 0', 0, remiseFamilleDeLaTete(15, { prixConvenus: true }));
dit('... d une abonnee : 0', 0, remiseFamilleDeLaTete(10, { abonnee: true }));
dit('... d une autre tete : la sienne', 15, remiseFamilleDeLaTete(15, {}));
dit('le Rituel Sowa marque sansRemise ne prend rien', [true, false], [gesteSansRemise({ sansRemise: true }), gesteSansRemise({})]);

/* ── 6. Le compte d un jour ── */
const RDVS = [
  { id: 'a', date: '2026-11-10', status: 'confirmé', branchId: 'br', offreId: 'of-places' },
  { id: 'b', date: '2026-11-10', status: 'confirmé', branchId: 'br', codeOffre: 'places15' },
  { id: 'c', date: '2026-11-10', status: 'annulé', branchId: 'br', offreId: 'of-places' },
  { id: 'd', date: '2026-11-10', status: 'confirmé', branchId: 'autre' },
  { id: 'e', date: '2026-11-11', status: 'confirmé', branchId: 'br' },
  { id: 'f', date: '2026-11-10', status: 'en attente', branchId: 'br' },
];
dit('le compte : deux places prises (par l offre ou son code), une autre, l annule et l autre maison ecartes',
  { prises: 2, autres: 1 }, occupationDuJour(PLACES, RDVS, '2026-11-10', { branchId: 'br' }));
dit('le rendez-vous relu ne se compte pas lui-meme', { prises: 1, autres: 1 }, occupationDuJour(PLACES, RDVS, '2026-11-10', { branchId: 'br', saufId: 'a' }));

/* ── 7. Les offres d hier ne bougent pas ── */
const MERCREDI = { id: 'of-m', active: true, code: 'OLD', discountPct: 10, serviceIds: ['sv-shampoing'], joursDeLaVenue: ['Mer'] };
dit('une offre sans places court comme avant, sans compte', 'of-m',
  offreDuJourDeLaVenue([MERCREDI], { dateIso: '2026-11-11', serviceIds: ['sv-shampoing'] })?.id ?? null);
dit('une offre sans places n est pas une offre a places', [false, true], [estAPlaces(MERCREDI), estAPlaces(PLACES)]);

/* ── 8. Les heures de la venue (18 decembre 2026) ──
   Yeman : « Change l'offre de saison de mardi a Vendredi a 2 jours le
   mercredi et le samedi de 16h a 18h ». La regle commune (offres-pur) : la
   plage borne l'heure ou le rendez-vous COMMENCE, 16:00 comprise, 18:00
   exclue ; absente, rien ne change ; illisible, elle ne prend aucune heure ;
   une heure inconnue ne prend pas la remise ; les places restent par jour. */
const SOIR = {
  ...PLACES, joursDeLaVenue: ['Mer', 'Sam'], placesParJour: 2, jourVideSeulement: false,
  heuresDeLaVenue: { de: '16:00', a: '18:00' } as { de?: string; a?: string },
};
dit('les heures se lisent : 16:00, 16h, 16 h 30, 9:05, 24:00', [960, 960, 990, 545, 1440],
  ['16:00', '16h', '16 h 30', '9:05', '24:00'].map((h) => minutesDeLHeure(h)));
dit('... et jamais devinees : 24:30, 16:75, midi, vide, nul, absent', [null, null, null, null, null, null],
  ['24:30', '16:75', 'midi', '', null, undefined].map((h) => minutesDeLHeure(h)));
dit('la plage porte-t-elle ? ni absente ni nulle ; un objet, oui', [false, false, true, true],
  [porteSurLHeureDeLaVenue({}), porteSurLHeureDeLaVenue({ heuresDeLaVenue: null }), porteSurLHeureDeLaVenue({ heuresDeLaVenue: {} }), porteSurLHeureDeLaVenue(SOIR)]);
dit('la plage en minutes ; sans plage, rien ; illisible, VIDE (de = a = 0)', [{ de: 960, a: 1080 }, null, { de: 0, a: 0 }, { de: 0, a: 0 }, { de: 0, a: 0 }, { de: 0, a: 0 }], [
  plageDeLaVenue(SOIR), plageDeLaVenue(PLACES), plageDeLaVenue({ heuresDeLaVenue: { de: '18:00', a: '16:00' } }),
  plageDeLaVenue({ heuresDeLaVenue: { de: '16:00', a: '16:00' } }), plageDeLaVenue({ heuresDeLaVenue: { de: 'midi', a: '18:00' } }),
  plageDeLaVenue({ heuresDeLaVenue: { de: '16:00' } })]);
const grille = ['15:30', '15:59', '16:00', '16:30', '17:30', '17:59', '18:00', '10:00'];
dit('l heure tombe bien : 16:00 comprise, 18:00 exclue', [false, false, true, true, true, true, false, false], grille.map((h) => lHeureTombeBien(SOIR, h)));
dit('... une heure absente, nulle ou illisible : non', [false, false, false], [lHeureTombeBien(SOIR, undefined), lHeureTombeBien(SOIR, null), lHeureTombeBien(SOIR, 'bientot')]);
dit('... sans plage : toujours, meme sans heure', [true, true, true], [lHeureTombeBien(PLACES, undefined), lHeureTombeBien(PLACES, '03:00'), lHeureTombeBien({}, null)]);
dit('... une plage illisible ne prend aucune heure', [false, false], [
  lHeureTombeBien({ heuresDeLaVenue: { de: '18:00', a: '16:00' } }, '17:00'), lHeureTombeBien({ heuresDeLaVenue: { de: 'midi', a: '18:00' } }, '16:00')]);
dit('la plage dite : « de 16 h a 18 h », « de 16 h 30 a 18 h », rien sans plage ou illisible', ['de 16 h à 18 h', 'de 16 h 30 à 18 h', '', ''], [
  laPlageDite(SOIR), laPlageDite({ heuresDeLaVenue: { de: '16:30', a: '18:00' } }), laPlageDite(PLACES), laPlageDite({ heuresDeLaVenue: { de: '18:00', a: '16:00' } })]);

/* courtPourLaVenue : l'heure donnee, sinon l'heure qu'il est quand la venue
   est aujourd'hui, sinon aucune. Le mercredi 11 novembre 2026, a l'heure de
   l'appareil. */
const MER_1630 = new Date(2026, 10, 11, 16, 30);
const MER_1000 = new Date(2026, 10, 11, 10, 0);
dit('court pour la venue : mercredi 16:00 oui, 10:00 non, samedi 17:30 oui, mardi 16:00 non', [true, false, true, false], [
  courtPourLaVenue(SOIR, MER_1000, '2026-11-11', '16:00'), courtPourLaVenue(SOIR, MER_1630, '2026-11-11', '10:00'),
  courtPourLaVenue(SOIR, MER_1000, '2026-11-14', '17:30'), courtPourLaVenue(SOIR, MER_1630, '2026-11-10', '16:00')]);
dit('... la venue donnee sans heure : aucune heure, pas de remise', false, courtPourLaVenue(SOIR, MER_1630, '2026-11-11'));
dit('... ni venue ni heure : l heure qu il est (16:30 oui, 10:00 non)', [true, false], [courtPourLaVenue(SOIR, MER_1630), courtPourLaVenue(SOIR, MER_1000)]);
dit('... une offre sans plage ne lit pas l heure', [true, true, true], [
  courtPourLaVenue(PLACES, MER_1000, '2026-11-11', '10:00'), courtPourLaVenue(PLACES, MER_1000, '2026-11-11'), courtPourLaVenue(PLACES, MER_1000, '2026-11-11', null)]);
const ROSE = { id: 'of-rose', active: true, code: 'ROSE15', discountPct: 15, serviceIds: ['sv-soin'], du: '2026-11-01', au: '2026-12-31' };
const ROSE_DU_SOIR = { ...ROSE, id: 'of-rose-soir', code: 'SOIR15', heuresDeLaVenue: { de: '16:00', a: '18:00' } };
dit('... une offre de saison sans jours, bornee en heures : l heure seule decide', [true, false, true], [
  courtPourLaVenue(ROSE_DU_SOIR, MER_1630), courtPourLaVenue(ROSE_DU_SOIR, MER_1000), courtPourLaVenue(ROSE_DU_SOIR, MER_1000, undefined, '17:00')]);

const AVEC_SOIR = [ROSE, ROSE_DU_SOIR, { ...SOIR, code: 'PLACES15' }];
dit('le code : vaut a 16:30, pas a 10:00 ni sans heure (venue donnee)', ['of-places', null, null], [
  offreDuCode(AVEC_SOIR, 'places15', MER_1000, '2026-11-11', '16:30')?.id ?? null,
  offreDuCode(AVEC_SOIR, 'PLACES15', MER_1630, '2026-11-11', '10:00')?.id ?? null,
  offreDuCode(AVEC_SOIR, 'PLACES15', MER_1630, '2026-11-11')?.id ?? null]);
dit('... un code sans plage vaut a toute heure, comme avant', ['of-rose', 'of-rose', 'of-rose'], [
  offreDuCode(AVEC_SOIR, 'ROSE15', MER_1000, '2026-11-11', '07:00')?.id ?? null,
  offreDuCode(AVEC_SOIR, 'ROSE15', MER_1000, '2026-11-11', null)?.id ?? null, offreDuCode(AVEC_SOIR, 'ROSE15', MER_1000)?.id ?? null]);
dit('... hors de la plage, le code se retrouve « passe », pour le dire', ['of-places', null], [
  offreDuCodePassee(AVEC_SOIR, 'PLACES15', MER_1630, '2026-11-11', '10:00')?.id ?? null,
  offreDuCodePassee(AVEC_SOIR, 'PLACES15', MER_1000, '2026-11-11', '16:00')?.id ?? null]);
const SOIR_SANS_SAISON = { ...SOIR, du: undefined, au: undefined };
dit('pourquoi le code ne court pas : ses jours et sa plage', [
  'Ce code vaut pour un rendez-vous le mercredi ou le samedi, de 16 h à 18 h.',
  'Ce code vaut pour un rendez-vous le mercredi ou le samedi, de 16 h à 18 h, jusqu’au 31 décembre 2026.',
  'Ce code vaut pour un rendez-vous de 16 h à 18 h.',
], [
  pourquoiLOffreNeCourtPas(SOIR_SANS_SAISON, MER_1000, '2026-11-11'), pourquoiLOffreNeCourtPas(SOIR, MER_1000, '2026-11-11'),
  pourquoiLOffreNeCourtPas(ROSE_DU_SOIR, MER_1000)]);
dit('... une offre sans plage se dit comme avant', 'Ce code vaut pour un rendez-vous le mercredi ou le samedi.',
  pourquoiLOffreNeCourtPas({ ...SOIR_SANS_SAISON, heuresDeLaVenue: undefined }, MER_1000, '2026-12-01'));

const jugeLeSoir = (heure: string | null | undefined, plus: Record<string, unknown> = {}, o: typeof SOIR | typeof PLACES = SOIR) =>
  offreDuJourDeLaVenue([o], {
    dateIso: '2026-11-11', serviceIds: ['sv-shampoing'], occupation: vide, aujourdhui: AUJ, ...(heure === undefined ? {} : { heure }), ...plus,
  })?.id ?? null;
dit('l offre du jour a 16:00 et 17:30 : la remise', ['of-places', 'of-places'], [jugeLeSoir('16:00'), jugeLeSoir('17:30')]);
dit('... a 15:30, 18:00, 10:00, sans heure, heure nulle : rien', [null, null, null, null, null],
  [jugeLeSoir('15:30'), jugeLeSoir('18:00'), jugeLeSoir('10:00'), jugeLeSoir(undefined), jugeLeSoir(null)]);
dit('... une place tenue a 10:00 ne vaut pas non plus (l heure se juge avant la place)', [null, 'of-places'],
  [jugeLeSoir('10:00', { offreTenue: 'of-places', occupation: occ(2, 0) }), jugeLeSoir('16:30', { offreTenue: 'of-places', occupation: occ(2, 0) })]);
dit('... les places lues de la base (le site) suivent la meme heure', [null, 'of-places'],
  [jugeLeSoir('10:00', { occupation: undefined, placesConnues: 2 }), jugeLeSoir('16:00', { occupation: undefined, placesConnues: 2 })]);
dit('... une offre a places sans plage, sans heure : la remise, comme avant', 'of-places', jugeLeSoir(undefined, { dateIso: '2026-11-10' }, PLACES));
dit('... une offre du jour sans places ni plage, sans heure : comme avant', 'of-m',
  offreDuJourDeLaVenue([MERCREDI], { dateIso: '2026-11-11', serviceIds: ['sv-shampoing'] })?.id ?? null);
dit('... une offre du jour sans places, bornee : sans heure rien, a 16:00 oui', [null, 'of-m'], [
  offreDuJourDeLaVenue([{ ...MERCREDI, heuresDeLaVenue: { de: '16:00', a: '18:00' } }], { dateIso: '2026-11-11', serviceIds: ['sv-shampoing'] })?.id ?? null,
  offreDuJourDeLaVenue([{ ...MERCREDI, heuresDeLaVenue: { de: '16:00', a: '18:00' } }], { dateIso: '2026-11-11', serviceIds: ['sv-shampoing'], heure: '16:00' })?.id ?? null]);
dit('les places restent par jour : deux le mercredi, un plein tarif ne ferme pas (jour vide eteint), le samedi aussi, jamais le mardi',
  [2, 2, 2, null], [placesRestantes(SOIR, '2026-11-11', vide, AUJ), placesRestantes(SOIR, '2026-11-11', occ(0, 3), AUJ),
    placesRestantes(SOIR, '2026-11-14', vide, AUJ), placesRestantes(SOIR, '2026-11-10', vide, AUJ)]);

console.log(ko === 0 ? '\nLes places limitees tiennent.' : `\n${ko} controle(s) en echec.`);
