/* LES PLACES LIMITEES A MA COURONNE, EPROUVEES — 4 novembre 2026.
   `node scripts/verifie-les-places-a-la-couronne.mjs` (et `--prouve`).

   La decision (Yeman, maquette « Places limitees » AhFRNqiggFoaiR725iKSQe,
   « construis ») : −15 % sur les shampoings, lavages et soins ; du mardi au
   vendredi, jamais le samedi ; seulement un jour vide ; trois places par jour,
   decomptees (« Remise : il reste 3 places », « il reste 2 places », « il
   reste une place ») ; une reservation au plein tarif ce jour-la ferme les
   places restantes ; une place prise est gardee ; les jours vides des 14 jours
   a venir. Une seule remise : jamais pour une tete aux prix convenus, abonnee,
   ni qui a deja une remise, et sur Ma Couronne de ces clientes-la « EN AUCUNE
   CIRCONSTANCE. Ni les autres remises » ; le Rituel Sowa sans aucune remise,
   famille comprise. Plus de code a taper.

   CE QUE CE BANC TIENT, POUR MA COURONNE SEULE :
     1. les places lues de la base (`places_de_la_remise`), sans confiance ;
     2. la place d'un jour pour son rituel (places-pure, `laPlaceDuJour`) ;
     3. le panier sous une seule remise (`leChiffreDuPanier`) ;
     4. le refus de la base (`PLACES_LIMITEES:`) et le choix du tarif ;
     5. une journee entiere contre une BASE SIMULEE (la fonction des places et
        le garde de la 0154, rejoues ici avec la regle pure partagee) ;
     6. le branchement des ecrans (Reserver, l'accueil, le profil, le
        deplacement), lu dans leur source.

   LES HEURES DE LA VENUE — 18 decembre 2026 : « Change l'offre de saison de
   mardi a vendredi a 2 jours le mercredi et le samedi de 16h a 18h »
   (Yeman). Le reglage, pose en base apres la mise en ligne : le mercredi et
   le samedi, de 16:00 a 18:00 (16:00 comprise, 18:00 exclue), plus de jour
   vide seulement. La remise se juge a l'heure ou le rendez-vous COMMENCE ;
   une offre sans plage ne lit pas l'heure (section 2 bis, et le branchement
   en 7).

   TOUS LES ATTENDUS SONT ECRITS EN DUR, tires de ces phrases. */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import {
  ditLesPlaces, laPlageDite, occupationDuJour, placesRestantes, poseLOffreDuJour, remiseFamilleDeLaTete,
  type OffreCodee, type RdvACompter,
} from '../src/shared/offres-pur';
import {
  aucuneRemisePour, avantageDuSurMesure, carteDesPlacesDeLaRemise, estHorsDeLaPlage, estLaPlacePartie, fondsLaFenetre, formulesQuiCourent, laPlaceDuJour,
  laPlaceEstPartie, leChiffreDuPanier, lesPlacesAvecLaRemise, lesTetesReunies, paraitAuRail, pctDeLaLigne, placesLues, rangDuFoyerPourElle,
  soinsOffertsPourElle,
  type LigneDuPanier,
} from '../src/apps/couronne/places-pure';
import { prixPourLaTete } from '../src/shared/abonnee-pur';
import { prochainesPlaces } from '../src/shared/reservation-express';
import { verdictDeLEcriture } from '../src/apps/couronne/reservation-pure';

declare const __PANNE__: { fichier: string; avant: string; apres: string } | null;

let ko = 0;
const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)?.slice(0, 200)}`));
  if (!ok) console.log(ascii(`       attendu ${JSON.stringify(attendu)?.slice(0, 200)}`));
};

const racine = process.cwd();
const brut = (rel: string): string => {
  let s = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (__PANNE__ && __PANNE__.fichier === rel) s = s.split(__PANNE__.avant).join(__PANNE__.apres);
  return s;
};
const sansCommentaires = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const source = (rel: string): string => sansCommentaires(brut(rel));

/* ── Les fixtures ─────────────────────────────────────────────────── */
const LA_MAISON = 'br-maison';
const AUJ = '2026-11-05'; // un jeudi
const MAR = '2026-11-10';
const MER = '2026-11-11';
const JEU = '2026-11-12';
const VEN = '2026-11-13';
const SAM = '2026-11-14';
const J14 = '2026-11-19'; // le quatorzieme jour
const J15 = '2026-11-20'; // le quinzieme
const PASSE = '2026-11-03'; // un mardi passe

const PLACES = {
  id: 'of-places-limitees', branchId: LA_MAISON, title: 'Places limitées', active: true, code: 'PLACES15', discountPct: 15,
  serviceIds: ['sv-shampoing', 'sv-lavage', 'sv-soin'], joursDeLaVenue: ['Mar', 'Mer', 'Jeu', 'Ven'],
  placesParJour: 3, jourVideSeulement: true, horizonJours: 14,
};
/* L'ancien mercredi de la Maison : eteint le 4 novembre 2026, sans places.
   Rallume par megarde, il ne doit pas revenir par Ma Couronne. */
const MERCREDI_ANCIEN = {
  id: 'of-mercredi15', branchId: LA_MAISON, title: 'Le mercredi de la Maison', active: true, code: 'MERCREDI15', discountPct: 15,
  serviceIds: ['sv-shampoing'], joursDeLaVenue: ['Mer'],
};
/* Une offre qui couvrirait le Sowa par erreur : le Sowa ne prend rien quand meme. */
const PLACES_AVEC_SOWA = { ...PLACES, serviceIds: [...PLACES.serviceIds, 'sv-sowa'] };

const PRIX: Record<string, number> = {
  'sv-shampoing': 10_000, 'sv-soin': 12_000, 'sv-coloration': 30_000, 'sv-sowa': 15_000, 'sv-forfait': 50_000,
};
const ligne = (id: string, plus: Partial<LigneDuPanier> = {}): LigneDuPanier => ({
  id, prixXof: PRIX[id], ferme: true, forfait: id === 'sv-forfait', sansRemise: id === 'sv-sowa', ...plus,
});
const carteDe = (jour: string, places: number, offre = PLACES.id) => carteDesPlacesDeLaRemise([{ jour, offre, places }]);
const juge = (dateIso: string, carte: ReturnType<typeof carteDesPlacesDeLaRemise>, plus: Record<string, unknown> = {}, offres: OffreCodee[] = [PLACES]) =>
  laPlaceDuJour(offres, { branchId: LA_MAISON, dateIso, serviceIds: ['sv-shampoing'], carte, aujourdhui: AUJ, ...plus })?.id ?? null;

/* ══ 1. Les places lues de la base, sans confiance ══ */
dit('une ligne lue : le jour, l offre, les places', { [MAR]: { [PLACES.id]: 3 } }, carteDe(MAR, 3));
dit('... une ligne illisible ne dit rien, une liste qui n en est pas une non plus', [{}, {}, {}], [
  carteDesPlacesDeLaRemise([{ jour: 'mardi', offre: 'x', places: 2 }, { jour: MAR, offre: '', places: 2 }, { jour: MAR, offre: 'x', places: 'deux' }, null]),
  carteDesPlacesDeLaRemise(null),
  carteDesPlacesDeLaRemise({ jour: MAR, offre: 'x', places: 2 }),
]);
dit('... jamais negatif, jamais decimal, un nombre ecrit se lit', { [MAR]: { a: 0, b: 2, c: 1 } },
  carteDesPlacesDeLaRemise([{ jour: `${MAR}T00:00:00`, offre: 'a', places: -2 }, { jour: MAR, offre: 'b', places: 2.7 }, { jour: MAR, offre: 'c', places: '1' }]));
dit('les places se lisent par l identifiant de l offre, ou par son code', [2, 1, null, null], [
  placesLues(carteDe(MAR, 2), PLACES, MAR),
  placesLues(carteDe(MAR, 1, 'places15'), PLACES, MAR),
  placesLues(carteDe(MAR, 2), PLACES, MER),
  placesLues(carteDe(MAR, 2, 'autre'), PLACES, MAR),
]);
{
  const avant = { [MAR]: { [PLACES.id]: 3 }, [MER]: { [PLACES.id]: 3 }, '2026-12-01': { [PLACES.id]: 2 } };
  dit('une fenetre relue remplace ses jours : un jour que la base ne dit plus s efface, hors fenetre rien ne bouge',
    { [MAR]: { [PLACES.id]: 1 }, '2026-12-01': { [PLACES.id]: 2 } },
    fondsLaFenetre(avant, [MAR, MER], carteDe(MAR, 1)));
  dit('... une panne efface la fenetre entiere : jamais de remise sur un jour qu on ne sait plus',
    { '2026-12-01': { [PLACES.id]: 2 } }, fondsLaFenetre(avant, [MAR, MER], null));
}
dit('la place partie ferme le jour ici, aussitot', 0, placesLues(laPlaceEstPartie(carteDe(MAR, 1), PLACES, MAR), PLACES, MAR));

/* ══ 2. La place d un jour, pour son rituel ══ */
dit('un mardi vide, trois places : la remise se pose', PLACES.id, juge(MAR, carteDe(MAR, 3)));
dit('... et le decompte se dit « Remise : il reste 3 places », puis 2, puis une',
  ['Remise : il reste 3 places', 'Remise : il reste 2 places', 'Remise : il reste une place'], [3, 2, 1].map((n) => ditLesPlaces(n)));
dit('zero place : plus rien ce jour-la', null, juge(MAR, carteDe(MAR, 0)));
dit('un jour que la base n a pas dit : rien (jamais un jour qu on n a pas compte)', null, juge(MAR, {}));
dit('jamais le samedi, meme si la base disait des places', null, juge(SAM, carteDe(SAM, 3)));
dit('du mardi au vendredi', [PLACES.id, PLACES.id, PLACES.id, PLACES.id],
  [MAR, MER, JEU, VEN].map((d) => juge(d, carteDe(d, 3))));
dit('le quatorzieme jour s ouvre, le quinzieme non, sur le reglage de l offre', [PLACES.id, null],
  [juge(J14, carteDe(J14, 3)), juge(J15, carteDe(J15, 3))]);
dit('... l horizon change au reglage (21 jours) : le quinzieme s ouvre', PLACES.id,
  juge(J15, carteDe(J15, 3), {}, [{ ...PLACES, horizonJours: 21 }]));
dit('un jour passe : rien', null, juge(PASSE, carteDe(PASSE, 3)));
dit('jamais pour une tete aux prix convenus ou abonnee', null, juge(MAR, carteDe(MAR, 3), { aucuneRemise: true }));
dit('jamais par-dessus une autre remise (famille, geste de la Maison)', null, juge(MAR, carteDe(MAR, 3), { autreRemise: true }));
dit('jamais par-dessus une offre de saison deja choisie', null, juge(MAR, carteDe(MAR, 3), { dejaUnCode: true }));
dit('jamais sur un rituel sans geste couvert', null,
  laPlaceDuJour([PLACES], { dateIso: MAR, serviceIds: ['sv-coloration'], carte: carteDe(MAR, 3), aujourdhui: AUJ })?.id ?? null);
dit('elle a choisi le tarif de la Maison ce jour-la : la place ne s y repose plus ; un autre jour, si', [null, PLACES.id],
  [juge(MAR, carteDe(MAR, 1), { renonceLe: MAR }), juge(MER, carteDe(MER, 1), { renonceLe: MAR })]);
dit('une place prise est gardee a sa date, meme le jour rempli depuis', PLACES.id,
  juge(MAR, carteDe(MAR, 0), { offreTenue: PLACES.id }));
dit('l ancien mercredi de la Maison, rallume, ne revient pas par Ma Couronne', null,
  juge(MER, carteDe(MER, 3, MERCREDI_ANCIEN.id), {}, [MERCREDI_ANCIEN as OffreCodee]));
dit('eteinte, l offre a places ne se pose plus', null, juge(MAR, carteDe(MAR, 3), {}, [{ ...PLACES, active: false }]));

/* ══ 2 bis. Les heures de la venue (18 decembre 2026) ══
   Le reglage d'apres la mise en ligne : le mercredi et le samedi, de 16:00 a
   18:00, deux places par jour, plus de jour vide seulement. */
const SAISON = {
  ...PLACES, joursDeLaVenue: ['Mer', 'Sam'], heuresDeLaVenue: { de: '16:00', a: '18:00' }, jourVideSeulement: false, placesParJour: 2,
};
const jugeA = (dateIso: string, heure: string | null | undefined, plus: Record<string, unknown> = {}, offre: OffreCodee = SAISON) =>
  laPlaceDuJour([offre], { branchId: LA_MAISON, dateIso, serviceIds: ['sv-shampoing'], carte: carteDe(dateIso, 2), aujourdhui: AUJ, heure, ...plus })?.id ?? null;
dit('le mercredi et le samedi, de 16 h a 18 h : 16:00, 16:30, 17:00 et 17:30 prennent la remise',
  [SAISON.id, SAISON.id, SAISON.id, SAISON.id, SAISON.id, SAISON.id],
  [jugeA(MER, '16:00'), jugeA(MER, '16:30'), jugeA(MER, '17:00'), jugeA(MER, '17:30'), jugeA(SAM, '16:00'), jugeA(SAM, '17:30')]);
dit('... ni 15:30, ni 18:00, ni 10:00, ni sans heure, ni une heure illisible', [null, null, null, null, null, null],
  [jugeA(MER, '15:30'), jugeA(MER, '18:00'), jugeA(MER, '10:00'), jugeA(MER, null), jugeA(MER, undefined), jugeA(MER, '16h75')]);
dit('... ni le mardi ni le vendredi, meme a 16:00', [null, null], [jugeA(MAR, '16:00'), jugeA(VEN, '16:00')]);
dit('le calendrier, sans heure : le jour se marque si une de ses heures libres tombe dans la plage ; ses heures remplacent l heure',
  [SAISON.id, null, null],
  [jugeA(MER, null, { heuresDuJour: ['08:30', '10:00', '16:30'] }), jugeA(MER, null, { heuresDuJour: ['10:00', '15:30', '18:00'] }),
    jugeA(MER, '16:00', { heuresDuJour: [] })]);
dit('une plage illisible ne prend aucune heure, pas meme au calendrier', [null, null], [
  jugeA(MER, '17:00', {}, { ...SAISON, heuresDeLaVenue: { de: '18:00', a: '16:00' } }),
  jugeA(MER, null, { heuresDuJour: ['16:00', '17:00'] }, { ...SAISON, heuresDeLaVenue: { de: 'seize', a: '18:00' } }),
]);
dit('une place tenue tient a 16:00 le jour rempli, mais ne survit pas a 10:00', [SAISON.id, null], [
  jugeA(MER, '16:00', { carte: carteDe(MER, 0), offreTenue: SAISON.id }),
  jugeA(MER, '10:00', { carte: carteDe(MER, 0), offreTenue: SAISON.id }),
]);
dit('une offre sans plage ne lit pas l heure : 10:00, 18:00, sans heure, un calendrier sans heure libre, comme avant',
  [PLACES.id, PLACES.id, PLACES.id, PLACES.id, PLACES.id], [
    juge(MAR, carteDe(MAR, 3), { heure: '10:00' }), juge(MAR, carteDe(MAR, 3), { heure: '18:00' }), juge(MAR, carteDe(MAR, 3), { heure: null }),
    juge(MAR, carteDe(MAR, 3)), juge(MAR, carteDe(MAR, 3), { heuresDuJour: [] }),
  ]);
dit('la plage se dit « de 16 h a 18 h » (pour « Remise de 16 h a 18 h ») ; sans plage, rien', ['de 16 h à 18 h', ''],
  [laPlageDite(SAISON), laPlageDite(PLACES)]);
{
  /* LE PRIX LU ET LE PRIX POSE, A CHAQUE HEURE : Reserver les tire du meme
     chiffre (`chiffreDe` a l'heure de la venue, puis `settle`). */
  const lignes = [ligne('sv-shampoing'), ligne('sv-coloration')];
  const aLHeure = (heure: string) => {
    const place = laPlaceDuJour([SAISON], {
      branchId: LA_MAISON, dateIso: MER, serviceIds: ['sv-shampoing', 'sv-coloration'], carte: carteDe(MER, 2), aujourdhui: AUJ, heure,
    });
    const c = leChiffreDuPanier({ lignes, famillePct: 0, place });
    const laPlace = c.retenue === 'place' ? place : null;
    const pose = laPlace ? poseLOffreDuJour(laPlace, lignes) : null;
    return [c.prix, pose?.codeOffre ?? null, c.connu - (pose ? c.remisePlace : 0)];
  };
  dit('le prix lu et le prix pose disent la meme chose a chaque heure : 39 000 F a 16:00 et 17:30, 40 000 F a 15:30, 18:00 et 10:00',
    [[39_000, 'PLACES15', 39_000], [39_000, 'PLACES15', 39_000], [40_000, null, 40_000], [40_000, null, 40_000], [40_000, null, 40_000]],
    ['16:00', '17:30', '15:30', '18:00', '10:00'].map(aLHeure));
}
{
  /* UN MERCREDI ENTIER : les places restent comptees par jour. */
  const jour: (RdvACompter & { priceXof: number })[] = [];
  const prends = (heure: string) => {
    const carte = carteDesPlacesDeLaRemise([{ jour: MER, offre: SAISON.id,
      places: placesRestantes(SAISON, MER, occupationDuJour(SAISON, jour, MER, { branchId: LA_MAISON }), AUJ) }]);
    const place = laPlaceDuJour([SAISON], { branchId: LA_MAISON, dateIso: MER, serviceIds: ['sv-shampoing'], carte, aujourdhui: AUJ, heure });
    const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing')], famillePct: 0, place });
    const pose = c.retenue === 'place' && place ? poseLOffreDuJour(place, [ligne('sv-shampoing')]) : null;
    jour.push({ id: `mer-${jour.length}`, date: MER, status: 'confirmé', branchId: LA_MAISON, priceXof: c.prix,
      ...(pose ? { codeOffre: pose.codeOffre, offreId: pose.offreId } : {}) });
    return [c.prix, placesLues(carte, SAISON, MER)];
  };
  dit('un mercredi, deux places : 10 h au plein tarif n en prend pas, 16 h et 17 h 30 les prennent, 16 h 30 arrive trop tard',
    [[10_000, 2], [9_000, 2], [9_000, 1], [10_000, 0]], ['10:00', '16:00', '17:30', '16:30'].map(prends));
}
/* LA REGLE COMMUNE, LUE PAR MA COURONNE (18 decembre 2026) : toute valeur
   posee autre que null est une plage ; ce qui n'est pas un objet { de, a }
   lisible est une plage VIDE, qui ne prend aucune heure. Ma Couronne n'en a
   pas de copie : places-pure passe par `lHeureTombeBien` (offres-pur). */
dit('toute valeur posee est une plage : un texte, une liste, un nombre ne prennent aucune heure, pas meme au calendrier ; null vaut toute la journee',
  [null, null, null, null, SAISON.id, SAISON.id], [
    jugeA(MER, '17:00', {}, { ...SAISON, heuresDeLaVenue: '16:00-18:00' } as unknown as OffreCodee),
    jugeA(MER, '17:00', {}, { ...SAISON, heuresDeLaVenue: ['16:00', '18:00'] } as unknown as OffreCodee),
    jugeA(MER, '17:00', {}, { ...SAISON, heuresDeLaVenue: 960 } as unknown as OffreCodee),
    jugeA(MER, null, { heuresDuJour: ['16:00', '17:00'] }, { ...SAISON, heuresDeLaVenue: '16:00-18:00' } as unknown as OffreCodee),
    jugeA(MER, '10:00', {}, { ...SAISON, heuresDeLaVenue: null }),
    jugeA(MER, null, {}, { ...SAISON, heuresDeLaVenue: null }),
  ]);
{
  /* LE DEPLACEMENT NE PROPOSE QUE LES MOMENTS OU SA PLACE LA SUIT (18
     decembre 2026, decision de la session : une place tenue ne survit ni a
     une heure sortie de la plage, ni a un jour sorti de ses jours).
     `deplacer_une_seance` garde la marque et la garde ne rejuge pas une place
     tenue le meme jour : MesRendezVous filtre donc ses jours et ses heures
     par `laPlaceLaSuit`, c'est-a-dire `laPlaceDuJour` sur la place tenue,
     sans la tete. Son rendez-vous du mercredi a 16 h tient une place ; le
     mercredi est plein depuis. */
  const libres = ['08:30', '10:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00'];
  const suit = (iso: string, quand: string | string[], carte = carteDe(iso, 0)) => laPlaceDuJour([SAISON], {
    branchId: LA_MAISON, dateIso: iso, serviceIds: ['sv-shampoing'], carte, aujourdhui: AUJ,
    ...(typeof quand === 'string' ? { heure: quand } : { heuresDuJour: quand }),
    offreTenue: iso === MER ? SAISON.id : undefined,
  })?.id ?? null;
  dit('deplacer : le meme mercredi, seules 16:00, 16:30, 17:00 et 17:30 se proposent ; ni 10:00, ni 15:30, ni 18:00',
    ['16:00', '16:30', '17:00', '17:30'], libres.filter((h) => suit(MER, h)));
  dit('... un jeudi (hors de ses jours) ne se propose pas ; un samedi a places, dans sa plage seulement ; un samedi plein, non',
    [null, ['16:00', '16:30', '17:00', '17:30'], null], [
      suit(JEU, libres, carteDe(JEU, 2)),
      libres.filter((h) => suit(SAM, h, carteDe(SAM, 2))),
      suit(SAM, libres, carteDe(SAM, 0)),
    ]);
}
{
  /* LES PROCHAINES PLACES MONTRENT LA REMISE (18 decembre 2026) : l'ecran
     express propose le matin et l'apres-midi de chaque jour
     (`prochainesPlaces`, intouchee) ; un jour a places montre la premiere
     heure de sa plage au lieu de son apres-midi. */
  const jours = [
    { iso: MER, heures: ['08:30', '10:00', '13:00', '14:00', '16:00', '17:00'].map((heure) => ({ heure })) },
    { iso: JEU, heures: ['08:30', '13:00'].map((heure) => ({ heure })) },
    { iso: SAM, heures: ['08:30', '16:30'].map((heure) => ({ heure })) },
  ];
  const aLaRemise = (offre: OffreCodee) => (iso: string, heure: string) => !!laPlaceDuJour([offre], {
    branchId: LA_MAISON, dateIso: iso, serviceIds: ['sv-shampoing'], carte: carteDe(iso, 2), aujourdhui: AUJ, heure,
  });
  const dites = (l: { iso: string; place: { heure: string } }[]) => l.map((p) => `${p.iso} ${p.place.heure}`);
  dit('les prochaines places : le mercredi a places montre 16:00 au lieu de 13:00 ; le jeudi ne bouge pas ; le samedi a deja 16:30',
    [`${MER} 08:30`, `${MER} 16:00`, `${JEU} 08:30`, `${JEU} 13:00`, `${SAM} 08:30`, `${SAM} 16:30`],
    dites(lesPlacesAvecLaRemise(prochainesPlaces(jours, 6), jours, aLaRemise(SAISON))));
  dit('... un jour qui n en proposait qu une heure la garde, et la plage s y ajoute',
    [`${MER} 08:30`, `${MER} 16:00`, `${JEU} 08:30`, `${JEU} 13:00`, `${SAM} 08:30`, `${SAM} 16:30`],
    dites(lesPlacesAvecLaRemise(prochainesPlaces(jours, 5), jours, aLaRemise(SAISON))));
  dit('... une offre sans plage ne change rien (chaque heure d un jour a places la prend deja), ni des jours sans place',
    [dites(prochainesPlaces(jours, 6)), dites(prochainesPlaces(jours, 6))], [
      dites(lesPlacesAvecLaRemise(prochainesPlaces(jours, 6), jours, aLaRemise(PLACES))),
      dites(lesPlacesAvecLaRemise(prochainesPlaces(jours, 6), jours, () => false)),
    ]);
}
dit('le rail de l accueil : sans plage, ou bornee en jours (Places limitees), l offre parait ; bornee en heures sans jours, non, meme mal ecrite',
  [true, true, true, true, false, false], [
    paraitAuRail({}), paraitAuRail(SAISON), paraitAuRail(PLACES), paraitAuRail({ heuresDeLaVenue: null }),
    paraitAuRail({ heuresDeLaVenue: { de: '16:00', a: '18:00' } }),
    paraitAuRail({ heuresDeLaVenue: '16:00-18:00' } as unknown as { heuresDeLaVenue: { de: string; a: string } }),
  ]);

/* ══ 3. Une seule remise : la tete ══ */
dit('aux prix convenus ou abonnee, une seule des tetes suffit', [true, true, true, false], [
  aucuneRemisePour([{ prixConvenus: true }]),
  aucuneRemisePour([{ abonnee: true }]),
  aucuneRemisePour([{}, { abonnee: true }]),
  aucuneRemisePour([{}, null]),
]);
dit('les tetes reunies : la mere et la fille', { prixConvenus: false, abonnee: true }, lesTetesReunies([{}, { abonnee: true }]));
dit('abonnee : une formule qui court au releve ; une formule finie, non', [true, false, false],
  [formulesQuiCourent({ contrats: [{}] }), formulesQuiCourent({ contrats: [] }), formulesQuiCourent(null)]);
dit('la remise famille d une tete aux prix convenus ou abonnee : 0 ; d une autre : la sienne', [0, 0, 10],
  [remiseFamilleDeLaTete(10, lesTetesReunies([{ prixConvenus: true }])), remiseFamilleDeLaTete(10, lesTetesReunies([{}, { abonnee: true }])), remiseFamilleDeLaTete(10, lesTetesReunies([{}]))]);

/* ══ 4. Le panier, sous une seule remise ══ */
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing')], famillePct: 0, place: PLACES });
  dit('un shampoing a 10 000 F, une place : 8 500 F, monte au millier, 9 000 F', ['place', 1_000, 9_000], [c.retenue, c.remisePlace, c.prix]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing'), ligne('sv-coloration')], famillePct: 0, place: PLACES });
  dit('... avec une coloration non couverte : seule la ligne du shampoing bouge', ['place', 1_000, 39_000], [c.retenue, c.remisePlace, c.prix]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing')], famillePct: 10, place: PLACES });
  dit('une remise famille presente : pas de place, quel que soit le chiffre (plus de « la plus forte des deux »)',
    ['famille', 1_000, 0, 9_000], [c.retenue, c.remiseFamille, c.remisePlace, c.prix]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing'), ligne('sv-sowa'), ligne('sv-forfait')], famillePct: 10 });
  dit('la remise famille ne touche ni le forfait ni le Rituel Sowa', [1_000, 74_000], [c.remiseFamille, c.prix]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing')], famillePct: 15, offreDeSaisonPct: 20, place: PLACES, aucuneRemise: true });
  dit('aux prix convenus ou abonnee : ni famille, ni offre, ni place, le prix de la carte',
    ['aucune', 0, 0, 0, 10_000], [c.retenue, c.remiseFamille, c.remiseOffre, c.remisePlace, c.prix]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing')], famillePct: 10, offreDeSaisonPct: 20, place: PLACES, geste: true });
  dit('un geste offert par la Maison est deja la remise du rituel', ['geste', 0, 10_000], [c.retenue, c.remiseFamille, c.prix]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing'), ligne('sv-sowa')], famillePct: 0, offreDeSaisonPct: 20, place: PLACES });
  dit('une offre de saison choisie : elle seule, et jamais sur le Sowa', ['offre', 2_000, 0, 23_000], [c.retenue, c.remiseOffre, c.remisePlace, c.prix]);
  dit('... la ligne dit son pour cent, le Sowa aucun', [20, 0],
    [pctDeLaLigne(c, ligne('sv-shampoing'), PLACES), pctDeLaLigne(c, ligne('sv-sowa'), PLACES)]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-sowa')], famillePct: 0, place: PLACES_AVEC_SOWA });
  dit('le Sowa ne prend pas la place, meme couvert par erreur', ['aucune', 0, 15_000], [c.retenue, c.remisePlace, c.prix]);
  const d = leChiffreDuPanier({ lignes: [ligne('sv-shampoing'), ligne('sv-sowa')], famillePct: 0, place: PLACES_AVEC_SOWA });
  dit('... a cote d un shampoing, seul le shampoing bouge', [1_000, 24_000, 15, 0],
    [d.remisePlace, d.prix, pctDeLaLigne(d, ligne('sv-shampoing'), PLACES_AVEC_SOWA), pctDeLaLigne(d, ligne('sv-sowa'), PLACES_AVEC_SOWA)]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing'), ligne('sv-coloration')], famillePct: 0, place: PLACES });
  dit('la ligne d une place dit −15 %, la coloration rien', [15, 0],
    [pctDeLaLigne(c, ligne('sv-shampoing'), PLACES), pctDeLaLigne(c, ligne('sv-coloration'), PLACES)]);
}
{
  const c = leChiffreDuPanier({ lignes: [ligne('sv-shampoing', { masque: true })], famillePct: 10, place: PLACES });
  dit('un prix a la Maison ne se remise pas', ['aucune', 0], [c.retenue, c.prix]);
}

/* ══ 5. Le refus de la base ══ */
dit('le garde des places dit PLACES_LIMITEES: ; l heure prise reste « prise »', ['posee', 'prise', 'place-partie', 'place-partie', 'echec'], [
  verdictDeLEcriture(null),
  verdictDeLEcriture('creneau_pris'),
  verdictDeLEcriture('PLACES_LIMITEES: la derniere place de ce jour vient de partir'),
  verdictDeLEcriture('ERROR: PLACES_LIMITEES: plus de place'),
  verdictDeLEcriture('Failed to fetch'),
]);
dit('... et rien d autre ne passe pour une place partie', [true, false, false],
  [estLaPlacePartie('PLACES_LIMITEES: x'), estLaPlacePartie('places limitees'), estLaPlacePartie(undefined)]);
dit('la remise refusee a cette heure (0304) n est pas une place partie : le jour garde ses places',
  ['hors-plage', 'hors-plage', 'place-partie', true, false, false, true], [
    verdictDeLEcriture('PLACES_LIMITEES: la remise ne vaut pas à cette heure le 2026-11-11'),
    verdictDeLEcriture('ERROR: PLACES_LIMITEES: la remise ne vaut pas a cette heure le 2026-11-11'),
    verdictDeLEcriture('PLACES_LIMITEES: plus aucune place à la remise le 2026-11-11'),
    estHorsDeLaPlage('PLACES_LIMITEES: la remise ne vaut pas à cette heure le 2026-11-11'),
    estHorsDeLaPlage('PLACES_LIMITEES: plus aucune place à la remise le 2026-11-11'),
    estHorsDeLaPlage('la remise ne vaut pas à cette heure'),
    estLaPlacePartie('PLACES_LIMITEES: la remise ne vaut pas à cette heure le 2026-11-11'),
  ]);

/* ══ 6. Une journee contre une base simulee ══
   La base de la 0154, rejouee ici avec la regle pure partagee : la fonction
   `places_de_la_remise` rend une ligne par jour concerne ; le garde refuse
   une ecriture qui prend une place quand il n en reste plus. */
type Rdv = RdvACompter & { serviceIds: string[]; clientId: string; priceXof: number };
const base: Rdv[] = [];
const OFFRES = [PLACES];
const placesDeLaRemiseSimulee = (debut: string, fin: string) => {
  const lignes: { jour: string; offre: string; places: number }[] = [];
  for (let t = Date.parse(`${debut}T12:00:00Z`); t <= Date.parse(`${fin}T12:00:00Z`); t += 86_400_000) {
    const jour = new Date(t).toISOString().slice(0, 10);
    for (const o of OFFRES) {
      const n = placesRestantes(o, jour, occupationDuJour(o, base, jour, { branchId: LA_MAISON }), AUJ);
      if (n !== null) lignes.push({ jour, offre: o.id, places: n });
    }
  }
  return lignes;
};
const ecrisSimulee = (r: Rdv): { error: { message: string } | null } => {
  const o = OFFRES.find((x) => x.id === r.offreId);
  if (o) {
    const n = placesRestantes(o, r.date as string, occupationDuJour(o, base, r.date as string, { branchId: LA_MAISON, saufId: r.id }), AUJ);
    if (!((n ?? 0) > 0)) return { error: { message: 'PLACES_LIMITEES: la derniere place de ce jour vient de partir' } };
  }
  base.push(r);
  return { error: null };
};
let n = 0;
/* MA COURONNE, telle que Reserver la mene : lire les places, juger, compter,
   poser, ecrire ; a la place partie, la cliente choisit le tarif de la Maison. */
const reserve = (cliente: { prixConvenus?: boolean; abonnee?: boolean; famillePct?: number }, jour: string, ids: string[],
  carteLue = carteDesPlacesDeLaRemise(placesDeLaRemiseSimulee(AUJ, J14))) => {
  let carte = carteLue;
  let renonceLe: string | null = null;
  const lignes = ids.map((id) => ligne(id));
  const tete = lesTetesReunies([cliente]);
  const aucune = aucuneRemisePour([tete]);
  const famillePct = remiseFamilleDeLaTete(cliente.famillePct ?? 0, tete);
  const essaie = () => {
    const place = laPlaceDuJour(OFFRES, {
      branchId: LA_MAISON, dateIso: jour, serviceIds: ids, carte, aujourdhui: AUJ, aucuneRemise: aucune, renonceLe,
      autreRemise: leChiffreDuPanier({ lignes, famillePct }).remiseFamille > 0,
    });
    const c = leChiffreDuPanier({ lignes, famillePct, place, aucuneRemise: aucune });
    const pose = c.retenue === 'place' && place ? poseLOffreDuJour(place, lignes) : null;
    const decompte = place ? placesLues(carte, place, jour) : null;
    const r: Rdv = {
      id: `rdv-${++n}`, date: jour, status: 'confirmé', branchId: LA_MAISON, clientId: `c-${n}`, serviceIds: ids,
      priceXof: c.connu - (pose ? c.remisePlace : 0), ...(pose ? { codeOffre: pose.codeOffre, offreId: pose.offreId } : {}),
    };
    return { c, r, decompte, verdict: verdictDeLEcriture(ecrisSimulee(r).error?.message ?? null) };
  };
  const premier = essaie();
  if (premier.verdict !== 'place-partie') return { ...premier, partie: false };
  /* « La derniere place a −15 % vient de partir. » : le jour se ferme ici,
     elle confirme au tarif de la Maison, et la reservation repart. */
  carte = laPlaceEstPartie(carte, PLACES, jour);
  renonceLe = jour;
  /* Le decompte rendu est celui qu'elle a LU, avant le refus. */
  return { ...essaie(), partie: true, avant: premier.c.prix, decompte: premier.decompte };
};

{
  const a = reserve({}, MAR, ['sv-shampoing']);
  const b = reserve({}, MAR, ['sv-shampoing']);
  const c = reserve({}, MAR, ['sv-soin']);
  const d = reserve({}, MAR, ['sv-shampoing']);
  dit('mardi vide : trois places decomptees, 3, 2, une, puis plus rien', [3, 2, 1, null], [a.decompte, b.decompte, c.decompte, d.decompte]);
  dit('... les trois premieres a −15 %, posees avec le code, sans rien taper', [9_000, 9_000, 11_000, 10_000], [a.c.prix, b.c.prix, c.c.prix, d.c.prix]);
  dit('... la base garde le code sur les trois, et la quatrieme au plein tarif', ['PLACES15', 'PLACES15', 'PLACES15', undefined],
    base.filter((r) => r.date === MAR).map((r) => r.codeOffre));
}
{
  const plein = reserve({}, MER, ['sv-coloration']);
  const apres = reserve({}, MER, ['sv-shampoing']);
  dit('mercredi : une reservation au plein tarif ferme les places restantes (seulement un jour vide)',
    ['aucune', 10_000, null], [plein.c.retenue, apres.c.prix, apres.decompte]);
}
{
  reserve({}, JEU, ['sv-shampoing']);
  reserve({}, JEU, ['sv-shampoing']);
  /* Deux clientes lisent « il reste une place » au meme instant. */
  const lue = carteDesPlacesDeLaRemise(placesDeLaRemiseSimulee(AUJ, J14));
  const g = reserve({}, JEU, ['sv-shampoing'], lue);
  const h = reserve({}, JEU, ['sv-shampoing'], lue);
  dit('jeudi, la course a la derniere place : les deux lisent « il reste une place »', [1, 1], [g.decompte, h.decompte]);
  dit('... la premiere l a, la seconde est refusee par la base, puis confirme au tarif de la Maison',
    [false, 9_000, true, 9_000, 10_000, 'posee'], [g.partie, g.c.prix, h.partie, (h as { avant?: number }).avant, h.c.prix, h.verdict]);
  dit('... jamais un prix change en silence : la seconde part sans code ni remise', [undefined, 10_000],
    [base[base.length - 1].codeOffre, base[base.length - 1].priceXof]);
  dit('... et le jeudi ne compte jamais plus de trois places', 3, base.filter((r) => r.date === JEU && r.offreId === PLACES.id).length);
}
{
  /* Trois jours vides, trois places chacun : aucune de ces tetes n en prend. */
  const convenu = reserve({ prixConvenus: true, famillePct: 15 }, VEN, ['sv-shampoing']);
  const abonnee = reserve({ abonnee: true, famillePct: 10 }, '2026-11-17', ['sv-shampoing']);
  const famille = reserve({ famillePct: 10 }, '2026-11-18', ['sv-shampoing', 'sv-sowa']);
  dit('un jour vide : aux prix convenus ni place ni famille ; abonnee non plus ; la famille sans place et jamais sur le Sowa',
    [['aucune', 10_000], ['aucune', 10_000], ['famille', 24_000]],
    [[convenu.c.retenue, convenu.c.prix], [abonnee.c.retenue, abonnee.c.prix], [famille.c.retenue, famille.c.prix]]);
  dit('... aucune des trois n a pris de place ce jour-la', 0,
    base.filter((r) => [VEN, '2026-11-17', '2026-11-18'].includes(r.date as string) && r.offreId).length);
}
{
  /* LE DEPLACEMENT : son rendez-vous du mardi tient une place ; le mardi est
     plein depuis. A la meme date, sa place est gardee ; un autre jour sans
     place, elle ne suit pas. */
  const carte = carteDesPlacesDeLaRemise(placesDeLaRemiseSimulee(AUJ, J14));
  const tient = (iso: string, sienne: string) => laPlaceDuJour([PLACES], {
    branchId: LA_MAISON, dateIso: iso, serviceIds: ['sv-shampoing'], carte, aujourdhui: AUJ,
    offreTenue: iso === sienne ? PLACES.id : undefined,
  })?.id ?? null;
  dit('deplacer a la meme date garde la place ; vers le mercredi ferme, non', [PLACES.id, null], [tient(MAR, MAR), tient(MER, MAR)]);
}

/* ══ 7. Le branchement des ecrans ══ */
const B = source('src/apps/couronne/Booking.tsx');
const T = source('src/apps/couronne/Tabs.tsx');
const L = source('src/apps/couronne/lib.ts');
const M = source('src/apps/couronne/MesRendezVous.tsx');
dit('Reserver : la tete juge la remise famille (une seule remise, prix convenus, abonnee)', [true, true], [
  /const teteALaRemise = useLaTeteALaRemise\(cible\?\.id\);/.test(B),
  /const famPctTete = remiseFamilleDeLaTete\(famPctCompte, teteALaRemise\);/.test(B),
]);
dit('... une offre de saison ne vaut rien aux prix convenus ni pour une abonnee', true,
  /const discountPct = aucuneRemise \? 0 : \(prefill\?\.discountPct \?\? 0\);/.test(B));
dit('... la place se juge sur les places lues, sans code, jamais par-dessus une autre remise', [true, true, true, true, true], [
  /carte: placesDeLaRemiseDe\(branch\.id\),/.test(B),
  /\n\s+aucuneRemise,\n\s+dejaUnCode: discountPct > 0,/.test(B),
  /autreRemise: unGesteDansLePanier\(panier, pricing\)\s*\|\| leChiffreDuPanier\(\{ lignes: lignesDe\(panier\), famillePct: famPctTete \}\)\.remiseFamille > 0,/.test(B),
  /\n\s+renonceLe,\n\s+\}\);/.test(B),
  !/offreDuJourDeLaVenue\(/.test(B),
]);
dit('... le panier se compte sous une seule remise, la famille jugee, aucune remise aux prix convenus', true,
  /leChiffreDuPanier\(\{\s*lignes: \[\.\.\.lignesDe\(panier\), \.\.\.\(majore && panier\.some\(\(s\) => estUneReprise\(s\)\) \? \[\{ id: SUPPLEMENT_REPRISE_ID, prixXof: repousseXof, ferme: true, sansRemise: true \}\] : \[\]\)\],\s*famillePct: famPctTete,\s*offreDeSaisonPct: discountPct,\s*place,\s*aucuneRemise,\s*geste: unGesteDansLePanier\(panier, pricing\),\s*\}\)/.test(B));
dit('... « la plus forte des deux » n est plus', false, /laPlusForteDesDeux/.test(B));
dit('... la place se pose avec son code, jamais sur une ligne sans remise', [true, true, true], [
  /const laPlace = chiffre\.retenue === 'place' \? chiffre\.place : null;/.test(B),
  /ferme: !!s && p > 0 && priceModeOf\(s\) !== 'devis' && prixFerme\(s, pricing\) && !gesteSansRemise\(s\)/.test(B),
  /\.\.\.\(i === 0 && poseDeLaPlace \? \{\s*codeOffre: poseDeLaPlace\.codeOffre,/.test(B),
]);
dit('... la place partie : rien ne s ecrit, le jour se ferme, elle choisit', [true, true, true], [
  /if \(verdict === 'place-partie' && laPlace\) \{[^}]*fermeLaPlaceIci\(branch\.id, laPlaceEstPartie\([\s\S]{0,200}setPlacePartie\(\{[\s\S]{0,120}\n\s+return;\n\s+\}/.test(B),
  /t\('La dernière place à −\{pct\} % vient de partir\.', \{ pct: placePartie\.pct \}\)/.test(B),
  /onClick=\{confirmerAuTarif\}[\s\S]{0,80}t\('Confirmer au tarif de la Maison'\)/.test(B),
]);
dit('... confirmer au tarif de la Maison : la place ne se repose plus ce jour-la, et la reservation repart', [true, true], [
  /setRenonceLe\(placePartie\.iso\);/.test(B),
  /relanceAuTarif\.current = null;\s*settle\(r\.online\);/.test(B),
]);
dit('... les jours qui ont des places se disent : le cuivre, le decompte, la ligne « place limitee »', [true, true, true, true], [
  /const duJour = c\.free && \(totalSessions === 1 \|\| sessionDates\.length === 0\) \? laPlaceQuiCompte\(c\.iso, c\.heures\) : null;/.test(B),
  /return n !== null && n > 0 \? t\(ditLesPlaces\(n\)\) : null;/.test(B),
  /t\('place limitée'\)/.test(B),
  /t\('Places limitées · −\{pct\} % · −\{montant\}'/.test(B),
]);
/* LES HEURES DE LA VENUE (18 decembre 2026), dans Reserver. */
dit('Reserver : l heure de la venue est celle de la meme venue que le jour, et le prix se juge a elle', [true, true, true, true], [
  /const heureDeLaVenue = sessionDates\[0\]\?\.time \?\? \(selIso \? null : \(step === EXPRESS \? placeExpress\?\.heure : undefined\)\) \?\? null;/.test(B),
  /const chiffreDe = \(panier: Service\[\], place = laPlacePour\(jourDeLaVenue, heureDeLaVenue, panier\)\) =>/.test(B),
  /const laPlacePour = \(iso: string \| null \| undefined, quand: QuandDeLaVenue, panier: Service\[\] = selected\) => laPlaceDuJour\(offresDeLaMaison, \{/.test(B),
  /\.\.\.\(quand === null \|\| typeof quand === 'string' \? \{ heure: quand \} : \{ heuresDuJour: quand \}\),/.test(B),
]);
dit('... chaque creneau se juge a SON heure, le calendrier a ses heures libres, et la place posee vient du meme chiffre', [true, true, true, true, true, true, true], [
  /const duJour = laPlaceQuiCompte\(iso, place\.heure\);/.test(B),
  /const aLaRemise = totalSessions === 1 \|\| sessionDates\.length === 0 \? laPlaceQuiCompte\(selIso, h\) : null;/.test(B),
  /const remiseDeLHeure = aLaRemise && porteSurLHeureDeLaVenue\(aLaRemise\) \? aLaRemise : null;/.test(B),
  /const o = laPlaceQuiCompte\(selIso, dayTimes\);/.test(B),
  /calCells\.map\(\(c\) => \(c\.free && c\.iso \? laPlaceQuiCompte\(c\.iso, c\.heures\) : null\)\)\.find\(Boolean\)/.test(B),
  /const heures = past \? \[\] : freeSlots\(iso, master, totalDuration, appts, tousServices, branch\.id, occupes, teteDeLaCible\);\s*cells\.push\(\{ key: iso, day: d, iso, free: heures\.length > 0, heures \}\);/.test(B),
  /const laPlace = chiffre\.retenue === 'place' \? chiffre\.place : null;/.test(B) && !/laPlaceQuiCompte\([^,)]*\)/.test(B),
]);
dit('... une heure hors de la plage, un jour a places, se dit en trois mots', [true, true, true, true], [
  /return plage \? t\('Remise \{plage\}', \{ plage \}\) : null;/.test(B),
  /if \(!iso \|\| !heure \|\| laPlaceQuiCompte\(iso, heure\)\) return null;\s*const o = laPlaceQuiCompte\(iso, heuresLibres\);/.test(B),
  /laRemiseEstAilleurs\(selIso, sessionDates\[0\]\?\.time, dayTimes\)/.test(B),
  /laRemiseEstAilleurs\(placeExpress\.iso, placeExpress\.heure, heuresLibresDe\(placeExpress\.iso\)\)/.test(B),
]);
dit('... le cuivre du calendrier dit sa plage', true,
  /t\('En cuivre : Places limitées, −\{pct\} % sur les shampoings, lavages et soins, \{plage\}\.', \{ pct: enCuivre\.discountPct \?\? 0, plage \}\)/.test(B));
dit('Reserver : les prochaines places montrent la plage, et la remise refusee a cette heure se dit avec elle', [true, true, true, true, true, true], [
  /return \{ jours, places: prochainesPlaces\(jours, 6\) \};/.test(B),
  /const placesExpress = lesPlacesAvecLaRemise\(lesProchaines\.places, lesProchaines\.jours, \(iso, heure\) => !!laPlaceQuiCompte\(iso, heure\)\);/.test(B),
  /if \(verdict === 'hors-plage' && laPlace\) \{\s*setPaying\(false\);\s*acompteDeLaTentative\.current = acompte;\s*setPlacePartie\(\{[\s\S]{0,140}horsDeLaPlage: \{ plage: laPlageDite\(laPlace\) \}/.test(B),
  !/if \(verdict === 'hors-plage' && laPlace\) \{[^}]*fermeLaPlaceIci/.test(B),
  /<b>\{placePartie\.horsDeLaPlage\s*\? \(placePartie\.horsDeLaPlage\.plage\s*\? t\('Votre remise vaut \{plage\} : choisissez l’une de ces heures, ou écrivez à la Maison\.'/.test(B),
  /verdict === 'echec' \|\| verdict === 'place-partie' \|\| verdict === 'hors-plage'\) && !online\?\.confirmed/.test(B),
]);
dit('Accueil : une offre bornee en heures sans jours de la venue ne parait pas au rail, ni dans son compte a rebours', [true, false], [
  /const live = all\.filter\(\(o\) => o\.branchId === branch\.id && offerLiveNow\(o, now\) && paraitAuRail\(o\)\);\s*const offers = live\.map\(\(o, i\): Offer => \(\{/.test(L),
  /sansRemiseHorsPlage/.test(L),
]);
dit('Accueil : aucune offre aux prix convenus ni pour une abonnee', [true, true], [
  /const aucuneRemise = useAucuneRemise\(\);/.test(L),
  /if \(aucuneRemise\) return \{ offers: \[\], endMin: null \};/.test(L),
]);
dit('... la tete se juge par le predicat de la Maison et le releve, elle et la tete pour qui elle reserve', [true, true], [
  /me \? \{ prixConvenus: aUnPrixConvenu\(me\), abonnee: formulesQuiCourent\(releveMoi\) \} : null,/.test(L),
  /autre \? \{ prixConvenus: aUnPrixConvenu\(autre\), abonnee: formulesQuiCourent\(releveTete\) \} : null,/.test(L),
]);
dit('... les places se lisent avec les murs, une panne n en retient aucune, et elles se retiennent', [true, true, true], [
  /sb\.rpc\('places_de_la_remise', \{ p_branch: branchId, p_debut: du, p_fin: au \}\)\)\s*\.then\(\(lue\) => \(lue\.error \? null : lue\.data as unknown\), \(\) => null\);/.test(L),
  /retiensLesPlacesDeLaRemise\(branchId, du, au, laRemise\);/.test(L),
  /lignes === null \? null : carteDesPlacesDeLaRemise\(lignes\),/.test(L),
]);
dit('Profil : la remise famille ne se dit pas aux prix convenus ni a une abonnee', [true, true], [
  /const famPctDit = remiseFamilleDeLaTete\(famPctProfil, useLaTeteALaRemise\(\)\);/.test(T),
  /\{famPctDit > 0 && \(/.test(T) && !/\{famPctProfil > 0 && \(/.test(T),
]);
dit('Deplacer : la place gardee a sa date, le refus dit, rien aux prix convenus', [true, true, true, true], [
  /offreTenue: iso === editing\.date \? placeTenue\.id : undefined,/.test(M),
  /: estLaPlacePartie\(parLaMaison\.raison\)/.test(M),
  /\n\s+aucuneRemise: sansRemiseDeLaTete,\n\s+offreTenue:/.test(M),
  /const laPlaceTientLe = \(iso: string \| undefined, quand: string \| readonly string\[\]\): boolean => laPlaceVautLe\(iso, quand, aucuneRemise\);/.test(M),
]);
dit('Deplacer : sa place tient a son heure, le calendrier a ses heures libres, la plage dite avant le toucher', [true, true, true, true, true], [
  /\.\.\.\(typeof quand === 'string' \? \{ heure: quand \} : \{ heuresDuJour: quand \}\),/.test(M),
  /const tient = c\.free && laPlaceTientLe\(c\.iso, c\.heures\);/.test(M),
  /const tientIci = porteSurLHeureDeLaVenue\(placeTenue\) && laPlaceTientLe\(selIso, heure\);/.test(M),
  /\{placeTenue && !aucuneRemise && laPlageDite\(placeTenue\) && heuresProposees\.length > 0 && \(\s*<div className="mc-callegend mc-callegend--offre"[^>]*>\s*<span \/>\{laRemiseVautA\(\)\}/.test(M)
    && /\? t\('Votre remise vaut \{plage\} : choisissez l’une de ces heures, ou écrivez à la Maison\.', \{ plage \}\)/.test(M),
  !/laPlaceTientLe\([^,)]*\)/.test(M),
]);
/* SA PLACE NE SURVIT PAS AU DEPLACEMENT (18 decembre 2026) : seuls les jours
   et les heures ou elle la suit se proposent, jugés par la regle de l'offre
   sans la tete ; le refus a l'heure se dit avec la plage. */
dit('Deplacer : seuls les jours et les heures ou sa place la suit se proposent, et rien d autre ne part', [true, true, true, true, true, true, true], [
  /const laPlaceLaSuit = \(iso: string \| undefined, quand: string \| readonly string\[\]\): boolean => laPlaceVautLe\(iso, quand, false\);/.test(M),
  /const heuresProposees = placeTenue \? dayTimes\.filter\(\(h\) => laPlaceLaSuit\(selIso \?\? undefined, h\)\) : dayTimes;/.test(M),
  /\{heuresProposees\.map\(\(heure\) => \{/.test(M) && !/\{dayTimes\.map\(/.test(M),
  /const horsDeSaPlace = c\.free && !!placeTenue && !laPlaceLaSuit\(c\.iso, c\.heures\);\s*const libre = c\.free && !horsDeSaPlace;/.test(M)
    && /\$\{libre \? 'is-free' : 'is-off'\}/.test(M),
  /if \(horsDeSaPlace\) \{\s*toast\([^;]*\);\s*return;\s*\}\s*setSelIso\(c\.iso!\);/.test(M),
  /if \(!editing \|\| !selIso\) return;\s*if \(placeTenue && !laPlaceLaSuit\(selIso, heure\)\) \{\s*toast\([^;]*\);\s*return;\s*\}/.test(M),
  /t\('Places limitées : votre remise de \{pct\} % tient les jours en cuivre, \{plage\}\. Pour un autre moment, écrivez à la Maison\.'/.test(M)
    && !/la Maison vous redit le prix en confirmant/.test(M),
]);
dit('Deplacer : la remise refusee a cette heure n est pas une place partie', true,
  /: estHorsDeLaPlage\(parLaMaison\.raison\)\s*\? \(aucuneRemise \? t\('La Maison n’a pas pu déplacer cette séance\. Écrivez-lui\.'\) : laRemiseVautA\(\)\)\s*: estLaPlacePartie\(parLaMaison\.raison\)/.test(M));
{
  const ecrans = readdirSync(path.join(racine, 'src/apps/couronne')).filter((f) => /\.(ts|tsx)$/.test(f));
  const revenants = ecrans.filter((f) => /of-mercredi15|MERCREDI15/.test(source(`src/apps/couronne/${f}`)));
  dit('l ancien mercredi (of-mercredi15) ne revient nulle part dans Ma Couronne', [], revenants);
}

/* ══ 8. NI LES AUTRES REMISES, EN AUCUNE CIRCONSTANCE ══
   Yeman, au selecteur, 4 novembre 2026 : a une cliente aux prix convenus ou
   abonnee (le juge de `useAucuneRemise`), Ma Couronne retire aussi l'avantage
   abonne du sur-mesure (Compose), la remise Foyer a l'achat d'une formule
   (AchatFormule, et le serveur, 0155) et les soins offerts du Cercle ; aucun
   avantage chiffre nulle part. */
{
  const convenu = aucuneRemisePour([lesTetesReunies([{ prixConvenus: true }])]);
  const abonnee = aucuneRemisePour([lesTetesReunies([{ abonnee: true }])]);
  const libre = aucuneRemisePour([lesTetesReunies([{}])]);
  dit('sur-mesure : l avantage abonne (-15 %) pour une cliente libre, rien aux prix convenus ni pour une abonnee', [15, 0, 0],
    [avantageDuSurMesure(15, libre), avantageDuSurMesure(15, convenu), avantageDuSurMesure(15, abonnee)]);
  /* Le Carnet de Six a 140 000 F pour sa tete, 168 000 F a la carte, deuxieme tete du foyer. */
  const foyer = (aucune: boolean) => prixPourLaTete({ prixTeteXof: 140_000, valeurCarteXof: 168_000, rangDansLeFoyer: rangDuFoyerPourElle(2, aucune) });
  dit('achat d une formule, deuxieme tete : la remise Foyer pour une cliente libre (126 000 F)', [true, 126_000], [foyer(false).foyerJoue, foyer(false).prixXof]);
  dit('... aux prix convenus ou abonnee : ni remise Foyer ni prix barre, 140 000 F', [false, 0, 140_000], [foyer(true).foyerJoue, foyer(true).foyerXof, foyer(true).prixXof]);
  dit('... une premiere tete reste une premiere tete', 1, rangDuFoyerPourElle(1, false));
  const soins = [{ id: 'so-1' }, { id: 'so-2' }];
  dit('les soins offerts du Cercle : les siens pour une cliente libre, aucun aux prix convenus ni pour une abonnee', [2, 0, 0, 0],
    [soinsOffertsPourElle(soins, libre).length, soinsOffertsPourElle(soins, convenu).length, soinsOffertsPourElle(soins, abonnee).length,
      soinsOffertsPourElle(undefined, false).length]);
}
{
  const C = source('src/apps/couronne/Compose.tsx');
  const A = source('src/apps/couronne/AchatFormule.tsx');
  const K = source('src/apps/couronne/MaCarte.tsx');
  const F = source('src/apps/couronne/MaFormule.tsx');
  dit('Compose : la tete juge, l avantage abonne ni affiche ni transmis au Trone', [true, true, true, true], [
    /const aucuneRemise = useAucuneRemise\(\);/.test(C),
    /const discountPct = avantageDuSurMesure\(sm\.aboPct, aucuneRemise\);/.test(C),
    /\n\s+discountPct,\n\s+items: lines\.map/.test(C) && /totalXof: total,/.test(C),
    /\{count > 0 && discountPct > 0 && \(/.test(C),
  ]);
  dit('... ni « −15 % · des 3 soins », ni « −x % a y % de remise », ni le gain des formules, ni l avantage a activer', [true, true, true, true, true], [
    /\{discountPct > 0 \? t\('−\{pct\} % · dès \{min\} soins', \{ pct: discountPct, min: sm\.aboMin \}\) : t\('dès \{min\} soins', \{ min: sm\.aboMin \}\)\}/.test(C),
    /\{remises && !aucuneRemise \? t\('−\{min\} % à \{max\} % de remise'/.test(C),
    /const gainDit = aucuneRemise \? 0 : g\.gainXof;/.test(C) && !/\{g\.gainXof > 0 &&/.test(C) && /\{gainDit > 0 && <span className="cma-offre__gain">/.test(C),
    /\{discountPct > 0\s*\? t\('Abonnement · \{min\} prestations minimum \(\{n\}\/\{min\}\), complétez vos soins pour activer l’avantage −\{pct\} %\.'/.test(C),
    !/sm\.aboPct, min/.test(C),
  ]);
  dit('AchatFormule : la remise Foyer ne s affiche ni ne s applique a elle', [true, true], [
    /const aucuneRemise = useAucuneRemise\(\);/.test(A),
    /rangDansLeFoyer: rangDuFoyerPourElle\(rang, aucuneRemise\)/.test(A),
  ]);
  dit('Accueil et Cercle : ni recompense qui attend, ni sceaux du Foyer', [true, true, true], [
    /const soinsQuiAttendent = soinsOffertsPourElle\(soinsEnAttente\(client\?\.soinsOfferts\), aucuneRemise\);/.test(T),
    /const foyerTiers = soinsOffertsPourElle\(foyerTiersLus, aucuneRemise\);/.test(T),
    /cercle\.foyer && !cercle\.dependant && cercle\.foyerOuvert && !aucuneRemise && \(/.test(T),
  ]);
  dit('Mon ambassade : ses soins offerts ni montres ni gardes, et la regle ne lui promet rien', [true, true, true, 1, true, true], [
    /const aucuneRemise = useAucuneRemise\(\);/.test(K),
    /const sesSoins = soinsOffertsPourElle\(client\?\.soinsOfferts, aucuneRemise\);/.test(K),
    /const attente = soinsEnAttente\(sesSoins, aujourdhui\);/.test(K),
    K.split('client?.soinsOfferts').length - 1,
    /\{aucuneRemise \? t\('une branche chacune'\) : t\('une récompense chacune'\)\}/.test(K),
    /\{aucuneRemise\s*\? t\('Une amie compte quand elle est venue\. Les amies de vos amies grandissent votre arbre\./.test(K),
  ]);
  dit('Ma formule : ni « vous gagnez », ni « −x % sur la carte », ni « X F de moins » pour elle', [true, true, true, true], [
    /const aucuneRemise = useAucuneRemise\(\);/.test(F),
    /const gainDe = \(p: Plan\): number \| null => \{\s*if \(aucuneRemise\) return null;/.test(F),
    /p\.discountPct && !aucuneRemise \? <span className="cma-offre__gain">/.test(F),
    /if \(!client \|\| aucuneRemise\) return null;/.test(F),
  ]);
  /* LE SERVEUR, A LA LETTRE (le vrai SQL se joue dans verifie-le-serveur-de-l-abonnee, BANC_PGLITE). */
  const SQL = brut('supabase/migrations/0155_le_foyer_sous_une_seule_remise.sql').replace(/--[^\n]*/g, '');
  dit('0155 : le juge de la tete (prix convenus de plus de zero franc, formule qui court, lune reglee d une resiliee)', [true, true, true, true], [
    SQL.includes('create or replace function public.abo_foyer_sans_remise(p_tete text, p_jour date) returns boolean'),
    SQL.includes("and jsonb_typeof(e.value) = 'number' and (e.value #>> '{}')::numeric > 0)"),
    SQL.includes("and (f.etat in ('retenue', 'en-cours', 'en-pause', 'epuisee')"),
    SQL.includes("or (f.etat = 'resiliee' and f.dernier is not null\n                       and f.dernier > public.abo_date(s.data->>'resilieeLe') and f.dernier >= p_jour)"),
  ]);
  dit('0155 : le rang du foyer passe par le juge, ferme aux clientes', [true, true, true], [
    SQL.includes('select case when public.abo_foyer_sans_remise(p_tete, p_jour) then 1 else ('),
    SQL.includes('revoke all on function public.abo_foyer_sans_remise(text, date) from public, anon, authenticated;'),
    SQL.includes('revoke all on function public.abo_rang_dans_le_foyer(text, date) from public, anon, authenticated;'),
  ]);
  const nouvelles = ['dès {min} soins', 'Abonnement · {min} prestations minimum ({n}/{min}), complétez vos soins pour composer.', 'une branche chacune',
    'Une amie compte quand elle est venue. Les amies de vos amies grandissent votre arbre. Rien à payer, jamais d’argent.'];
  dit('les phrases neuves : ni tiret long, ni « salon », ni chiffre de remise', [], nouvelles.filter((p) => /—|\bsalon|−|%/.test(p)));
}

console.log(ko === 0 ? '\nLes places limitees tiennent a Ma Couronne.' : `\n${ko} controle(s) en echec.`);
