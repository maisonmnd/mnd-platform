import { asset } from '../../shared/asset';
import { prixApresRemisePct } from '../../shared/arrondi-des-remises-pur';
import FermetureAnnoncee from './FermetureAnnoncee';
import PrevenezMoi from './PrevenezMoi';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useBranch } from '../../shared/branches';
import { fmtMoney } from '../../shared/currency';
import { depositForServices, depositPctFor, useSettings, useExceptionsHoraires, joursFermesParmi, horairesDescendus } from '../../shared/settings';
import { useBlocages } from '../../shared/blocages';
import { prochainesPlaces } from '../../shared/reservation-express';
import { appointmentsStore, useAppointments, venuesHonorees, type Appointment, estampilleLesPoses } from '../../shared/agenda';
import { derniereVenueAvant, dansLaFenetreDeVenue } from '../../shared/catalogue-pur';
import { estUnSinsin, MAITRE_DES_SINSIN, teteLourde } from '../../shared/agenda-pur';
import { sesRituelsPasses, longueurDeSaDerniereVenue } from '../../shared/ses-rituels-pur';
import { SUCCESSEURS } from '../../shared/bascule-de-janvier-pur';
import { fondeLaCouronne } from '../../shared/catalogue-pur';
import { litLaPhrase, departage } from '../../shared/phrase-de-rendez-vous-pur';
import { useSubscribers } from '../../shared/abonnements';
import { useOffers } from '../../shared/offers';
import { ditLesPlaces, gesteSansRemise, laPlageDite, porteSurLHeureDeLaVenue, poseLOffreDuJour, remiseFamilleDeLaTete } from '../../shared/offres-pur';
import { laPlaceDuJour, laPlaceEstPartie, leChiffreDuPanier, lesPlacesAvecLaRemise, pctDeLaLigne, placesLues, type LigneDuPanier } from './places-pure';
import { REGLES_DE_LA_MAISON } from '../../shared/abonnee-pur';
import { useReleve } from './releve';
import { askNotifyPermission, downloadIcs, notifyLocal, type IcsEvent } from '../../shared/ics';
import { enablePush, pushNotify, pushNotifyStaff } from '../../shared/push';
import { uid, useStore } from '../../shared/store';
import { vitrineConfigStore } from '../../shared/bridges';
import { clientsStore, useClients, useFamilies, usePersonas, remiseFamillePct, remiseFamillePourTetes } from '../../shared/clients';
import { ageDe, estKids, tetesPortees } from '../../shared/accounts';
import { catalogueDuCheveu, masqueesParLeCheveu, verdictCheveu, type Cheveu } from '../../shared/cheveu-libre-pur';
import { catalogueDeLaTete, masqueesParLAge } from '../../shared/kids';
import { ENVIES, QUIZ_POOL, envieLabel, type ElanKey, type EnvieKey } from '../../shared/quiz';
import { recoPourEnvie, type RecoContexte } from '../../shared/reco';
import { kkiapayEnabled, payWithKkiapay, verifyDeposit } from '../../shared/kkiapay';
import { useAuth } from '../../shared/auth';
import { useCategories, useProducts, useServices, priceModeOf, longueurLabel, catsDansLOrdre, mondeDeCat, mondeLabel, type Service } from '../../shared/catalog';
import { useModelBands, useBandSets, pricingOf, personalPriceXof, prixDansPanier, remiseGestePct, remiseGesteXof, unGesteDansLePanier, personalDurationMin, isPersonalized, prixFerme, estProposable, scalesWithModel, sortedBands, bandOf, bandRange, regimeTarifaire, type ModelBand } from '../../shared/pricing';
import { fourchetteDuModele } from './fourchette';
import {
  DOW_LETTERS,
  MONTHS,
  QUATRE_TEMPS,
  dateOfIso,
  dayLabelIso,
  ensureClient,
  fermeLaPlaceIci,
  fmtDuration,
  freeSlots,
  grilleDuJour,
  placesDeLaRemiseDe,
  useCreneauxOccupesCharges,
  pad2,
  todayIso,
  useClient,
  useLaTeteALaRemise,
  useTetesDuFoyer,
  useClientId,
  useVisibleCatalog,
  type BookingPrefill,
} from './lib';
import { t, locale, langue, prix } from './i18n';
import {
  CHOIX_DE_LA_REPRISE, CHOIX_DES_RESIDUS, CHOIX_DU_LAVAGE, SEMAINES_AVANT_LA_MAJORATION, SEMAINES_AVANT_LE_DETOX, SUPPLEMENT_REPRISE_ID, SUPPLEMENT_REPRISE_XOF,
  ceQuElleADit, depuisQuandRepondu, detoxAProposer, detoxConseille, estUneReprise, majorationDeLaReprise, noteDuTemps, questionsAPoser, type DepuisQuand,
} from '../../shared/depuis-quand-pur';
import { heureHabituelle, issueDeLaPlace, naitConfirme, relisLesMurs, verdictDeLEcriture } from './reservation-pure';
import { supabase } from '../../shared/supabase';
import { reserveALaMaison } from './reservation-serveur';
import { prenomDUsage } from '../../shared/civilite';
import { jourDuSalonPlus, momentDuSalon, moisDuSalon } from '../../shared/calendrier';
import HeuresDeCotonou from './HeuresDeCotonou';

/* LE JOUR DIT DANS SA LANGUE : « Sam. 5 juil » en français (le libellé de
   toujours), « Sat 5 Jul » en anglais. Ce qui part au Trône garde
   `dayLabelIso`, en français. */
const jourDit = (iso: string): string =>
  langue() === 'en'
    ? dateOfIso(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : dayLabelIso(iso);

/* Le jour d'un de ses rituels passés : « 10 octobre 2026 », l'année toujours. */
const jourDuRituel = (iso: string): string =>
  dateOfIso(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

/* Le mois du calendrier : « Octobre 2026 » / « October 2026 ». */
const moisDit = (y: number, m: number): string =>
  langue() === 'en'
    ? new Date(y, m, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })
    : `${MONTHS[m]} ${y}`;

/* Les initiales des jours, dimanche d'abord (le 4 janvier 2026 est un dimanche). */
const lettresDesJours = (): string[] =>
  langue() === 'en'
    ? Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + i).toLocaleDateString(locale(), { weekday: 'narrow' }))
    : DOW_LETTERS;

/* RÉSERVER EN 6 TEMPS
   objectif → prestations → créneau → récapitulatif → acompte → confirmé

   LE PALIER A QUITTÉ LE PARCOURS — 6 août 2026. Fondation, Élévation et
   Souveraineté ne commandent qu'une chose : le taux de commission du maître
   qui exécute le rituel. C'est une affaire interne à la Maison. On demandait
   donc à la cliente de trancher entre trois mots qui ne décrivent rien de ce
   qu'elle vient chercher, et dont la réponse ne changeait ni son prix ni son
   rendez-vous.

   Le champ demeure au Catalogue, où il paie l'équipe. L'étape reste indexée
   à 1 dans les tableaux ci-dessous : renuméroter six écrans pour supprimer le
   deuxième, c'est six occasions de se tromper d'un cran. Elle n'est plus
   jamais atteinte — l'objectif mène directement aux prestations.

   L'acompte suit le taux de la Maison (Paramètres du Trône), non figé.

   LE QUIZ OUVRE LE TUNNEL — 7 août 2026. Les deux questions du miroir du salon
   se posent désormais ici, au seuil : « qu'est-ce qui compte le plus pour vous »,
   puis la prestation que la Maison propose à cette envie — la VRAIE, prise au
   catalogue et affichée à SON prix. Elle est contournable d'un mot (« Je sais
   déjà ce que je veux »), et ne s'ouvre pas du tout si la Régie n'a rien à
   proposer.

   Il porte l'index QUIZ (−1) et non 0 : le tunnel garde ses sept index, dont
   l'orphelin. Renuméroter six écrans pour en ajouter un devant, c'était six
   occasions de se tromper d'un cran — la même raison qui a laissé le palier
   vide à l'index 1. */

/* LE RITUEL EN UN ÉCRAN — 15 août 2026, maquette validée par Yéman
   (« Le rituel en un écran »). L'objectif et les prestations ne font plus
   qu'un ACCORDÉON À SECTION UNIQUE : les ateliers restent listés du haut en
   bas, celui qu'on ouvre déplie ses prestations et referme le précédent. On
   coche, on descend, on coche encore — sans jamais quitter la page.

   Ce qui cassait : une prestation d'un AUTRE atelier coûtait un retour en
   arrière, donc deux gestes par ajout — six allers-retours pour un panier de
   trois prestations, c'est-à-dire un péage sur les paniers les plus élevés.

   Une seule section ouverte à la fois, et non plusieurs : sur téléphone, deux
   ateliers dépliés font défiler l'écran sur trois hauteurs et l'on perd de vue
   ce qu'on a coché. La ligne de l'atelier REFERMÉ porte le compte
   (« 2 · 35 000 F ») — rien ne se perd en se repliant.

   LE RITUEL SE RELIT AVANT SON MOMENT (écran 2 de la même maquette) : le
   récapitulatif n'a plus d'écran à lui — il OUVRE celui du moment, prestations,
   remises et total au-dessus du jour et de l'heure. Le prix ne se découvre
   donc plus tout à la fin, et le geste se scelle depuis le panier collant.

   VOTRE RITUEL · LE MOMENT · LA CONFIRMATION : trois temps, plus l'acompte
   quand la Maison en demande un. Les index 1, 2 et 4 sont des orphelins — les
   écrans gardent leurs numéros. Renuméroter pour combler un trou du milieu,
   c'est autant d'occasions de se tromper d'un cran. */

/* L'écran d'envie précède tout le reste, et les tableaux de titres ne le
   connaissent pas : il porte ses mots lui-même. */
const QUIZ = -1;

/* LA RÉSERVATION EN TRENTE SECONDES, DANS MA COURONNE — 7 octobre 2026
   (maquette « Le rendez-vous s'ouvre partout », validée : « construis »). Le
   premier écran est celui du site, en mieux puisqu'elle est connue :
   « Comme la dernière fois » (SA dernière venue), puis les formules les plus
   réservées de la Maison (`formulesRapides`, le même document que le site),
   puis les six prochaines places libres pour CES gestes. « Composer
   moi-même » rouvre le quiz et l'accordéon d'avant ; « Un autre jour », le
   calendrier. Rien ne s'ouvre ici quand il n'y a ni venue ni formule. */
const EXPRESS = -2;
/* Les places se cherchent sur quatre semaines : au-delà, le calendrier. */
const JOURS_DES_PLACES = 28;
/* L'HEURE QUI COMPTE POUR UNE PLACE LIMITÉE (18 décembre 2026) : celle d'un
   créneau (« 16:00 »), `null` quand elle n'est pas encore choisie, ou les
   heures libres d'un jour pour le calendrier, qui n'a pas encore d'heure. */
type QuandDeLaVenue = string | null | readonly string[];
import { lesPartsDuGeste, leTitreEnClair } from './formule-pure';
import { nomEtEnClair } from '../../shared/en-clair-pur';

const cleDesGestes = (ids: readonly string[]) => [...new Set(ids)].sort().join('|');

const TITLES = ['Votre rituel.', '—', '—', 'Le moment.', '—', 'L’acompte.', 'Confirmé.'];
const EYEBROWS = [
  'Réserver · votre rituel',
  '—',
  '—',
  'Réserver · le moment',
  '—',
  'Réserver · Mobile Money',
  'Réserver · scellé',
];

const PAY_METHODS = [
  { k: 'mtn', n: 'MTN MoMo' },
  { k: 'moov', n: 'Moov Money' },
] as const;
type PayKey = (typeof PAY_METHODS)[number]['k'];

type Props = {
  prefill?: BookingPrefill;
  onClose: () => void;
  toast: (msg: string) => void;
  /** « Voir mon rendez-vous » après la confirmation (7 octobre 2026). */
  onVoirRdv?: (id: string) => void;
};

export default function Booking({ prefill, onClose, toast, onVoirRdv }: Props) {
  const { branch, currency } = useBranch();
  /* Ses abonnements, pour la porte du paiement (voir plus bas). */
  const [mesAbonnements] = useSubscribers();
  /* CE QU'ELLE PEUT RÉSERVER — la carte élaguée à sa mesure. Seules les
     PRESTATIONS en sortent : les catégories réservables se déduisent d'elles
     (voir `bookableCats`), donc rien d'invisible ne peut fuir par ce chemin. */
  const { services } = useVisibleCatalog();
  /* L'ARBRE ENTIER, à côté. La carte élaguée ne porte que ce que CETTE cliente
     peut voir — bon pour AFFICHER, faux pour JUGER : le monde d'une prestation
     se lit en remontant à sa racine, et une racine élaguée fait retomber sa
     famille sur « le plateau technique ». Le Juste Prix personnel, lui, ne
     s'applique qu'à l'Atelier (`coefJustePrix`) : jugé sur la carte élaguée il
     s'ÉTEIGNAIT ici, alors que le comptoir — qui a l'arbre entier —
     l'appliquait ; les deux surfaces se seraient contredites sur le prix, ce
     que Ma Couronne ne peut pas se permettre. On affiche la carte, on juge sur
     l'arbre. */
  const [tousCats] = useCategories();
  /* LE CATALOGUE ENTIER, pour les mêmes raisons — et pour deux JUGES précis :
     ① LE PRIX D'UN FORFAIT est la somme de sa composition ; résolue sur la
     carte élaguée, une prestation masquée sortait de la somme EN SILENCE.
     Constaté le 16 août, en ligne : le « Forfait VÈKPÈ™ Initiation » s'annonçait
     17 600 F quand la caisse en encaisse 176 000 — dix fois moins, sur cinq
     forfaits, 490 400 F d'écart cumulé. Elle achète le pack ENTIER ; son prix
     ne dépend pas de ce qu'on lui montre.
     ② LES CRÉNEAUX LIBRES se calculent sur la durée des rituels DÉJÀ pris —
     ceux des autres clientes, qui peuvent porter une prestation masquée à
     celle-ci. Sur la carte élaguée, ces rituels comptaient pour moins de temps
     qu'ils n'en prennent, et le calendrier promettait des heures occupées.
     `services` (élagué) reste ce qu'elle peut CHOISIR ; `tousServices` est ce
     avec quoi on CALCULE. */
  const [tousServices] = useServices();
  /* Les produits de la Gamme — une composition de forfait peut en porter. */
  const [produits] = useProducts();
  const [appts] = useAppointments();
  const clientId = useClientId();
  const client = useClient();
  /* LES TÊTES QU'ELLE PORTE — réserver POUR un enfant (TEMPS 2 des comptes
     enfants, 0036). Le sélecteur ne paraît que si la Maison a validé des
     mineurs sur son compte famille. Le prix de l'enfant se calcule comme le
     sien : il hérite de son coefficient à la validation et n'a pas de modèle
     au dossier — mêmes chiffres, honnêtement. */
  const [tousClients] = useClients();
  const [familles] = useFamilies();
  const tetes = client ? tetesPortees(client, tousClients, familles, todayIso()) : [];
  /* « Réserver pour Mahoussi » (accueil, tête regardée) arrive déjà posé. */
  const [pourId, setPourId] = useState(prefill?.pourId ?? '');
  const beneficiaire = tetes.find((t) => t.id === pourId);
  /* LA TÊTE POUR QUI L'ON RÉSERVE (12 août) : tout — seuil de venues, tarif,
     longueur, durée, acompte — se calcule sur ELLE, pas sur le compte
     connecté. Avant, une mère à 2 venues ouvrait le forfait « dès la 3ᵉ » à
     la PREMIÈRE venue de sa fille, et le rendez-vous de l'enfant se figeait
     au barème et à la longueur de la mère. */
  const cible = beneficiaire ?? client;
  /* Sa tête (deux têtes chez Team, 18 novembre 2026) : le compte que le serveur juge, celui de sa fiche ou celui qu'elle a déclaré. */
  const teteDeLaCible = teteLourde(Number(cible?.lockCount) || Number(cible?.lockCountDeclare) || 0);
  const { session } = useAuth();
  /* LE COMPTE FAMILLE DE LA TÊTE (14 août) : sa remise se VOIT ici — prix
     famille au récapitulatif — et se fige en francs sur le rendez-vous, pour
     que le Trône encaisse exactement ce que l'écran a promis. Le juge est
     celui de la maison : taux posé = personnalisé ; compte muet = barème du
     foyer (1 enfant → 10 %, 2 et plus → 15 %). Jamais sur les forfaits. */
  const familleDeLaTete = cible?.familyId ? familles.find((f) => f.id === cible.familyId) : undefined;
  /* LE COMPTE DU SERVEUR (0127) : la règle du foyer, comme au comptoir ; sans
     lui, la règle des mineurs (voir `remiseFamillePct`). */
  const tetesDuFoyer = useTetesDuFoyer();
  const famPctCompte = tetesDuFoyer !== null && familleDeLaTete && familleDeLaTete.id === client?.familyId
    ? remiseFamillePourTetes(familleDeLaTete, tetesDuFoyer)
    : remiseFamillePct(familleDeLaTete, tousClients, todayIso(), 'mineurs');
  /* ══ UNE SEULE REMISE — 4 novembre 2026 ═════════════════════════════
     « Quand il y a déjà des prix convenus, des abonnements ou des remises,
     il ne faut pas refaire une remise, quelle que soit sa nature » (Yéman).
     Le compte connecté ET la tête pour qui elle réserve : qu'une des deux
     soit aux prix convenus ou abonnée, et rien ne se montre, rien ne se
     retire, la remise famille comprise (`remiseFamilleDeLaTete`). */
  const teteALaRemise = useLaTeteALaRemise(cible?.id);
  const aucuneRemise = !!teteALaRemise.prixConvenus || !!teteALaRemise.abonnee;
  const famPctTete = remiseFamilleDeLaTete(famPctCompte, teteALaRemise);

  const prefService = prefill ? services.find((s) => s.id === (prefill.serviceId ?? prefill.serviceIds?.[0])) ?? null : null;
  /* La venue entière, dans l'ordre du catalogue, sans les gestes retirés. */
  const prefIds = prefill?.serviceIds?.filter((id) => services.some((s) => s.id === id)) ?? [];

  /* LE CRÉNEAU PRÉDIT ARRIVE PRÉ-CHOISI (maquette accueil, repère 2) :
     « Réserver ce créneau » porte la date de la cadence — la grille s'ouvre
     sur ce jour, l'heure reste à choisir. Une date passée, ou au-delà des deux
     mois que le calendrier montre, est simplement ignorée. */
  const prefIso = (() => {
    const d = prefill?.dateIso;
    if (!prefService || !d || d < todayIso()) return null;
    /* Le mois du salon, pas celui du téléphone (26 novembre 2026). */
    const [ici] = moisDuSalon(1);
    const decalage = (Number(d.slice(0, 4)) - ici.y) * 12 + (Number(d.slice(5, 7)) - 1 - ici.m);
    return decalage === 0 || decalage === 1 ? { iso: d, mois: decalage } : null;
  })();

  /* Une prestation déjà désignée (offre instantanée, re-réservation) saute le
     quiz ET l'objectif : on ne demande pas son envie à une cliente qui vient de
     toucher « Réserver ce rituel ». */
  const [step, setStep] = useState(prefService ? 3 : EXPRESS);
  /* Le parcours express a-t-il été pris ? Le retour et le compte le suivent. */
  const [viaExpress, setViaExpress] = useState(false);
  /* Le rendez-vous qui vient de naître : « Voir mon rendez-vous » l'ouvre. */
  const [rdvCree, setRdvCree] = useState<string | null>(null);
  /* Le rendez-vous écrit est-il né confirmé ? L'écran de fin le dit tel
     qu'il est parti, jamais d'après le seul acompte (10 octobre 2026). */
  const [neTenu, setNeTenu] = useState(true);
  /* Le quiz du seuil : la variante de questions posée, l'envie et l'élan dits. */
  const [cfg] = useStore(vitrineConfigStore);
  const [variante, setVariante] = useState(0);
  const [envie, setEnvie] = useState<EnvieKey | null>(null);
  const [elan, setElan] = useState<ElanKey | null>(null);
  /* L'ATELIER OUVERT — un seul à la fois (accordéon à section unique).
     `null` = tout est replié ; une prestation déjà désignée ouvre le sien. */
  const [catId, setCatId] = useState<string | null>(prefService?.categoryId ?? null);
  /* Une poignée de choix à la fois (Zenoti : 5–10 idéal) — au-delà de dix, le
     pli se coupe à huit et « Voir les N autres » le rouvre d'un geste. Se
     remet à zéro à chaque atelier ouvert : la coupe est celle du pli courant. */
  const [voirTout, setVoirTout] = useState(false);
  /* Sélection multiple : une réservation peut réunir plusieurs prestations. */
  const [selectedIds, setSelectedIds] = useState<string[]>(prefIds.length ? prefIds : prefService ? [prefService.id] : []);
  /* DEPUIS QUAND ? (23 décembre 2026) : ses réponses, le temps de cette réservation. */
  const [depuisQuand, setDepuisQuand] = useState<DepuisQuand>({});
  const [monthIdx, setMonthIdx] = useState(prefIso?.mois ?? 0);
  const [selIso, setSelIso] = useState<string | null>(prefIso?.iso ?? null);
  const [time, setTime] = useState<string | null>(null);
  /* Séries multi-séances : chaque séance choisie (date + heure), dans l'ordre. */
  const [sessionDates, setSessionDates] = useState<{ iso: string; time: string }[]>([]);
  /* La place touchée dans « Les prochaines places » (parcours express). Montée
     ici le 2 novembre 2026 : le prix du rituel en dépend désormais (le
     mercredi de la Maison), et il se calcule plus haut que la liste. */
  const [placeExpress, setPlaceExpress] = useState<{ iso: string; heure: string } | null>(null);
  const [pay, setPay] = useState<PayKey | null>(null);
  const [paying, setPaying] = useState(false);
  /* Voie choisie à l'écran d'acompte : régler en ligne (défaut quand les rails
     KkiaPay sont branchés) ou envoyer soi-même le Mobile Money. */
  const [manualDeposit, setManualDeposit] = useState(false);
  /* Identifiant de la séance 1 réservé avant le paiement (voir payOnline). */
  const onlineApptId = useRef<string | null>(null);
  /* Issue du règlement en ligne, pour que l'écran de confirmation dise la
     vérité : reçu (vérifié par le serveur), payé mais pas encore vérifié, ou
     rien du tout (voie manuelle). */
  const [onlinePaid, setOnlinePaid] = useState<{ ok: boolean; ref: string } | null>(null);

  /* L'offre de saison touchée au rail. Aux prix convenus ou abonnée, aucune :
     le rail ne la lui montre pas, et une prérempli venue d'ailleurs ne vaut
     rien (une seule remise). */
  const discountPct = aucuneRemise ? 0 : (prefill?.discountPct ?? 0);
  const offerLabel = prefill?.offerLabel;

  /* ══ LES PLACES LIMITÉES — 4 novembre 2026 ══════════════════════════
     Maquette « Places limitées » (AhFRNqiggFoaiR725iKSQe), « construis » de
     Yéman : −15 % sur les shampoings, lavages et soins, du mardi au
     vendredi, seulement un jour vide, trois places par jour décomptées, les
     jours vides des 14 jours à venir. Plus de code à taper : la remise se
     pose d'elle-même avec la place. Les jours, les places, l'horizon et le
     pourcentage sont des réglages de l'offre, jamais des constantes ici.

     MA COURONNE NE COMPTE PAS LES PLACES, ELLE LES LIT : la base les dit
     (`places_de_la_remise`, lues avec les murs), et la règle est celle de
     `offres-pur`, la même au Trône et au site (places-pure, `laPlaceDuJour`).

     LE JOUR QUI COMPTE EST CELUI DE SA VENUE : la première séance (c'est
     elle qui porte le prix), sinon le jour touché au calendrier, sinon la
     place touchée dans « Les prochaines places ». Jamais aujourd'hui.

     L'ANCIEN MERCREDI DE LA MAISON (of-mercredi15, éteint le 4 novembre
     2026) NE REVIENT PAS PAR ICI : seule une offre à places se pose. */
  const [offresDeLaMaison] = useOffers();
  const jourDeLaVenue = sessionDates[0]?.iso ?? selIso ?? (step === EXPRESS ? placeExpress?.iso : undefined) ?? null;
  /* ══ L'HEURE DE LA VENUE — 18 décembre 2026 ═════════════════════════
     « Change l'offre de saison de mardi à vendredi à 2 jours le mercredi et
     le samedi de 16h à 18h » (Yéman). Une offre bornée en heures ne se pose
     qu'à une heure de sa plage : l'heure qui compte est celle de la MÊME
     venue que le jour (la première séance, ou la place touchée dans « Les
     prochaines places »). Un jour touché sans heure n'en a pas encore : la
     remise attend l'heure, et le prix lu reste le plein tarif jusque-là. Une
     offre sans plage ne la lit pas : rien ne change pour elle. */
  const heureDeLaVenue = sessionDates[0]?.time ?? (selIso ? null : (step === EXPRESS ? placeExpress?.heure : undefined)) ?? null;
  /* LA PLACE PARTIE À L'ÉCRITURE : elle a choisi le tarif de la Maison ce
     jour-là, et la place ne s'y repose plus. */
  const [renonceLe, setRenonceLe] = useState<string | null>(null);
  /* `horsDeLaPlage` (18 décembre 2026) : la base a refusé la remise À CETTE
     HEURE, pas parce que la dernière place est partie ; `plage` est celle de
     la place (« de 16 h à 18 h »), vide quand elle ne se lit pas. */
  const [placePartie, setPlacePartie] = useState<{ iso: string; pct: number; horsDeLaPlage?: { plage: string }; online?: { apptId: string; transactionId: string; confirmed: boolean } } | null>(null);

  /* ---- Prestations retenues (dans l'ordre du catalogue) et agrégats ---- */
  const selected = useMemo(
    () => services.filter((s) => selectedIds.includes(s.id)),
    [services, selectedIds]
  );
  /* DEPUIS QUAND ? — 23 décembre 2026, les mêmes questions que sur /reserver/
     (Yéman : « ajoute les mêmes questions sur Ma Couronne »). Un lavage choisi
     appelle « Votre dernier lavage » et « Des résidus ? » : plus de six
     semaines, ou des résidus, l'écran PROPOSE le détox d'un toucher. Une
     reprise choisie appelle « Votre dernière reprise » : plus de huit
     semaines, la reprise coûte la ligne « Repousse de plus de 8 semaines » du
     catalogue de plus (son prix, repli 10 000 F), fondue dans le prix de la
     reprise : la cliente ne lit jamais « supplément ». Le jour ne se montre
     qu'une fois les questions posées répondues. C'est le SERVEUR
     (demande-submit) qui pose la ligne ; l'écran l'envoie seulement dans
     `depuisQuand`. Règles : shared/depuis-quand-pur. */
  const questionsDuTemps = useMemo(() => questionsAPoser(selected), [selected]);
  const leDetox = useMemo(() => detoxAProposer(services), [services]);
  const detoxPris = !!leDetox && selectedIds.includes(leDetox.id);
  const conseilleLeDetox = questionsDuTemps.lavage && detoxConseille(depuisQuand);
  const majore = majorationDeLaReprise(questionsDuTemps.reprise, depuisQuand);
  const ficheDeLaRepousse = tousServices.find((s) => s.id === SUPPLEMENT_REPRISE_ID);
  const repousseXof = Math.max(0, Math.round(Number(ficheDeLaRepousse?.priceXof) || 0)) || SUPPLEMENT_REPRISE_XOF;
  const leTempsRepondu = depuisQuandRepondu(questionsDuTemps, depuisQuand);
  const lignesDuTemps = useMemo(() => ceQuElleADit({ questions: questionsDuTemps, dit: depuisQuand, detoxPris, majore }), [questionsDuTemps, depuisQuand, detoxPris, majore]);
  /* SON prix, SA durée : le modèle de la cliente (nombre de locks, barème par
     tranches) et son Juste Prix personnalisent le tarif ET le créneau. */
  const [bands] = useModelBands();
  /* Les barèmes par atelier : VÈKPÈ™ a les siens, la création ne progresse pas
     comme le resserrage. */
  const [sets] = useBandSets();
  /* Sa fiche sans longueur : celle de sa dernière venue (`ses-rituels-pur`). */
  const longueurVue = cible && !cible.longueur ? longueurDeSaDerniereVenue(appts, cible.id, todayIso()) : undefined;
  const cibleTarifee = cible && longueurVue ? { ...cible, longueur: longueurVue } : cible;
  const pricing = pricingOf(cibleTarifee ?? undefined, bands, sets, tousCats);
  const personalized = isPersonalized(pricing);
  /* LA DURÉE PEUT CROIRE LA CLIENTE, LE PRIX JAMAIS. Tant que la Maison n'a
     pas compté ses locks, la densité qu'elle déclare au tunnel (chips
     ci-dessous, `lockCountDeclare`) affine le CRÉNEAU — une Micro demande des
     heures qu'une Jumbo ne demande pas, et sans elles le calendrier promettait
     un créneau intenable. Le PRIX, lui, reste sur `pricing` : une cliente ne
     peut pas s'auto-tarifer, et le comptage de la Maison l'emportera. */
  const pricingDuree = cibleTarifee && !cibleTarifee.lockCount && cibleTarifee.lockCountDeclare
    ? pricingOf({ ...cibleTarifee, lockCount: cibleTarifee.lockCountDeclare }, bands, sets, tousCats)
    : pricing;
  /* LE CHIFFRE D'UN PANIER — 7 octobre 2026. Une seule fonction pour la barre
     du bas ET pour chaque carte de « Que fait-on ? » : une carte qui annonce
     un prix, la barre doit dire le même une fois la carte choisie. Mêmes
     règles qu'avant, dans le même ordre : `prixDansPanier` (le geste offert
     dépend du panier), la remise famille hors forfaits sauf geste au panier,
     l'offre en % puis la famille en francs (apptNetXof). */
  /* LES LIGNES D'UN PANIER, telles que le chiffre les lit (places-pure) : son
     prix ici (`prixDansPanier`, le geste offert dépend du panier), ferme ou
     non, au forfait ou non, et sans aucune remise (le Rituel Sówà™, marqué
     `sansRemise` au catalogue, `gesteSansRemise`). */
  const lignesDe = (panier: Service[]): LigneDuPanier[] => panier.map((s) => ({
    id: s.id,
    prixXof: s.hidePrice ? 0 : prixDansPanier(s, pricing, panier, tousServices, produits),
    masque: !!s.hidePrice,
    ferme: priceModeOf(s) !== 'devis' && prixFerme(s, pricing),
    forfait: regimeTarifaire(s, tousCats).k === 'forfait',
    sansRemise: gesteSansRemise(s),
  }));
  /* LA PLACE LIMITÉE D'UN JOUR POUR CE PANIER (places-pure, `laPlaceDuJour`) :
     les places lues de la base, jamais pour les prix convenus ni une abonnée,
     jamais par-dessus une offre de saison, la remise famille ou un geste de
     la Maison (une seule remise). `quand` (18 décembre 2026) : l'heure du
     créneau jugé, ou les heures libres du jour pour le calendrier ; jamais
     sous-entendue, pour qu'aucun jour ne se juge à l'heure d'un autre. */
  const laPlacePour = (iso: string | null | undefined, quand: QuandDeLaVenue, panier: Service[] = selected) => laPlaceDuJour(offresDeLaMaison, {
    branchId: branch.id,
    dateIso: iso,
    serviceIds: panier.map((s) => s.id),
    carte: placesDeLaRemiseDe(branch.id),
    aujourdhui: todayIso(),
    ...(quand === null || typeof quand === 'string' ? { heure: quand } : { heuresDuJour: quand }),
    aucuneRemise,
    dejaUnCode: discountPct > 0,
    autreRemise: unGesteDansLePanier(panier, pricing)
      || leChiffreDuPanier({ lignes: lignesDe(panier), famillePct: famPctTete }).remiseFamille > 0,
    renonceLe,
  });
  /* LE CHIFFRE D'UN PANIER — 7 octobre 2026, sous UNE SEULE REMISE depuis le
     4 novembre 2026 (places-pure, `leChiffreDuPanier`) : un geste de la
     Maison, la remise famille, l'offre de saison ou la place, jamais deux.
     « La plus forte des deux » n'est plus : une remise famille présente
     ferme la place. `place` : celle du jour ET de l'heure de la venue, par
     défaut (18 décembre 2026) ; le calendrier passe celle d'un autre jour
     pour savoir s'il le marque. Le prix lu, l'acompte et ce qui s'écrit
     (`settle`) partent tous de ce chiffre : ils disent la même chose à
     chaque heure. */
  const chiffreDe = (panier: Service[], place = laPlacePour(jourDeLaVenue, heureDeLaVenue, panier)) => {
    const c = leChiffreDuPanier({
      /* LA REPOUSSE (23 décembre 2026) : une ligne de plus, ferme, sans remise, quand la reprise se majore. */
      lignes: [...lignesDe(panier), ...(majore && panier.some((s) => estUneReprise(s)) ? [{ id: SUPPLEMENT_REPRISE_ID, prixXof: repousseXof, ferme: true, sansRemise: true }] : [])],
      famillePct: famPctTete,
      offreDeSaisonPct: discountPct,
      place,
      aucuneRemise,
      geste: unGesteDansLePanier(panier, pricing),
    });
    return {
      ...c,
      /* La place retenue, seulement si elle retire vraiment quelque chose. */
      place: c.retenue === 'place' ? place ?? null : null,
      variable: panier.some((s) => priceModeOf(s) === 'variable' && !prixFerme(s, pricing)),
      masque: panier.length > 0 && panier.every((s) => s.hidePrice),
      duree: panier.reduce((n, s) => n + personalDurationMin(s, pricingDuree), 0),
    };
  };
  const chiffre = chiffreDe(selected);
  /* LA PLACE QUI COMPTE POUR CE RITUEL, un jour donné : celle que l'offre
     couvre ET qui retire vraiment. C'est elle seule que le calendrier et les
     places marquent en cuivre. Un créneau se juge à SON heure ; un jour du
     calendrier, à ses heures libres (18 décembre 2026). */
  const laPlaceQuiCompte = (iso: string | null | undefined, quand: QuandDeLaVenue) => {
    const o = laPlacePour(iso, quand);
    return o && chiffreDe(selected, o).retenue === 'place' ? o : null;
  };
  /* LA REMISE EST À D'AUTRES HEURES — 18 décembre 2026. Elle a choisi une
     heure hors de la plage un jour qui a des places : on le lui dit en trois
     mots, « Remise de 16 h à 18 h ». Le prix qu'elle lit est déjà le plein
     tarif. Rien pour une offre sans plage, ni un jour sans place. */
  const laRemiseEstAilleurs = (iso: string | null | undefined, heure: string | null | undefined, heuresLibres: readonly string[]): string | null => {
    if (!iso || !heure || laPlaceQuiCompte(iso, heure)) return null;
    const o = laPlaceQuiCompte(iso, heuresLibres);
    const plage = o ? laPlageDite(o) : '';
    return plage ? t('Remise {plage}', { plage }) : null;
  };
  /* LE DÉCOMPTE D'UN JOUR, tel que la base l'a dit : « Remise : il reste
     2 places » (`ditLesPlaces`, la phrase de partout). */
  const placesDit = (o: { id?: string; code?: string }, iso: string): string | null => {
    const n = placesLues(placesDeLaRemiseDe(branch.id), o, iso);
    return n !== null && n > 0 ? t(ditLesPlaces(n)) : null;
  };
  const totalDuration = chiffre.duree;
  /* Nombre de séances à programmer : le maximum parmi les prestations retenues. */
  const totalSessions = selected.reduce((n, s) => Math.max(n, s.sessions), 1);
  /* `services` + `produits` en arguments : sans eux, un FORFAIT COMPOSÉ ne
     résolvait jamais sa composition ici — Ma Couronne annonçait son priceXof
     stocké (souvent 0 F) au lieu du prix réel de la tête (12 août). */
  /* LE GESTE OFFERT (15 août) — le prix d'une prestation peut dépendre du
     PANIER (shampoing offert aux Pico et Galaxy qui viennent pour une
     Reprise). `prixIci` est le seul juge de prix de ce tunnel : Ma Couronne
     doit annoncer très exactement ce que le comptoir encaissera. */
  const prixIci = (s: Service) => prixDansPanier(s, pricing, selected, tousServices, produits);
  const knownTotal = chiffre.connu;
  /* La remise famille, en francs, sur la part HORS FORFAITS du panier. */
  /* UNE SEULE FAVEUR À LA FOIS (16 août, décision de Yéman) : quand la Maison
     offre déjà un geste dans ce rituel, la remise du compte famille ne s'y
     ajoute pas. Deux cadeaux pour une venue coûtent trop cher, et le geste est
     le plus généreux des deux. */
  const gesteAuPanier = unGesteDansLePanier(selected, pricing);
  const famPct = chiffre.pctFamille;
  const famForfaitXof = chiffre.forfaits;
  const famRemiseXof = chiffre.remiseFamille;
  const anyHidden = selected.some((s) => s.hidePrice);
  const allHidden = chiffre.masque;
  /* Maître : commun si toutes le partagent, sinon celui de la première prestation. */
  /* LES SÍNSIN CHEZ TEAM — 24 octobre 2026 (« la couronne doit toujours
     proposer un seul maître Team pour les SÍNSIN », Yéman). */
  const avecUnSinsin = selected.some((s) => estUnSinsin(s.name));
  const master = avecUnSinsin ? MAITRE_DES_SINSIN : (selected[0]?.master ?? '');
  const masterVaries = !avecUnSinsin && selected.length > 1 && !selected.every((s) => s.master === master);
  /* `summaryLabel` part au Trône (alerte du personnel) : il reste en français.
     `summaryDit` est celui que la cliente lit, dans sa langue. */
  const summaryLabel = selected.length === 1 ? selected[0].name : `${selected.length} prestations`;
  const summaryDit = selected.length === 1 ? selected[0].name : t('{n} prestations', { n: selected.length });
  /* « 2 prestations · 3 h », jamais un pluriel bâti à la main. */
  const prestationsEtDuree = (n: number, duree: string) =>
    n > 1 ? t('{n} prestations · {duree}', { n, duree }) : t('{n} prestation · {duree}', { n, duree });

  /* Prix effectif (offre appliquée sur le total). */
  useSettings(); // re-rend quand les taux d'acompte OU la capacité du jour changent au Trône
  /* Les murs du calendrier : `freeSlots` les lit dans les registres, mais c'est
     l'abonnement d'ICI qui re-rend la grille quand un blocage tombe. */
  const [blocages] = useBlocages();
  const [exceptions] = useExceptionsHoraires();
  /* L'offre en % d'abord, puis la remise famille en francs — le même ordre
     que le juge d'encaissement du Trône (apptNetXof). */
  const price = chiffre.prix;
  /* Acompte UNIQUEMENT sur les prestations qui l'exigent, CHACUNE à son propre
     taux (Paramètres du Trône). Aucune → pas d'étape acompte, réservation directe. */
  const priced = selected.filter((s) => !s.hidePrice);
  /* L'acompte se calcule sur les prix PERSONNALISÉS — le pourcentage de la
     maison s'applique à ce que la cliente paiera vraiment. */
  /* LA REMISE RETENUE ALLÈGE AUSSI L'ACOMPTE : il se compte sur le prix
     qu'elle paiera, ligne à ligne (la place ou l'offre de saison, jamais sur
     une ligne sans remise). La remise famille, en francs, ne le touche pas,
     comme avant. */
  const lignesChoisies = lignesDe(selected);
  const pctDe = (s: Service): number => {
    const l = lignesChoisies.find((x) => x.id === s.id);
    return l ? pctDeLaLigne(chiffre, l, chiffre.place) : 0;
  };
  const prixNetIci = (s: Service): number => Math.round(prixIci(s) * (1 - pctDe(s) / 100));
  const deposit = depositForServices(priced.map((s) => ({ id: s.id, priceXof: prixNetIci(s) })));
  const hasDeposit = deposit > 0;
  /* Les taux pouvant différer d'une prestation à l'autre, on n'annonce un
     pourcentage que s'il est unique — sinon le montant parle seul. */
  const depositRates = [...new Set(priced.map((s) => depositPctFor(s.id)).filter((p) => p > 0))];
  const depositPct = depositRates.length === 1 ? depositRates[0] : null;
  /* Base réellement soumise à l'acompte (≠ total : seules certaines prestations). */
  const depositBase = Math.round(
    priced.filter((s) => depositPctFor(s.id) > 0).reduce((n, s) => n + prixNetIci(s), 0),
  );

  /* CE QUI LA CONCERNE, ELLE. Les créations existent en cinq versions, une par
     calibre : montrer les cinq à une cliente dont on connaît le modèle ne lui
     donne pas le choix, ça lui donne l'occasion de réserver le mauvais. On ne
     retient donc que les prestations de SON calibre — et tant qu'elle n'a pas
     de modèle au dossier, `servesBand` laisse tout passer, comme avant.

     `selected` (plus haut) lit toujours le catalogue entier : une prestation
     déjà choisie ne doit pas s'évaporer d'un panier parce que le modèle a
     changé entre-temps.

     LES PRESTATIONS À SEUIL DE VENUES s'ouvrent ici comme au comptoir : le
     forfait GBÈJÍ™ Fidélité paraît à la 3ᵉ venue honorée, pas avant. Sous
     RLS, la cliente ne lit que SES rendez-vous (et ceux de ses mineurs) —
     c'est précisément ce que le compteur regarde : les venues de la tête
     pour qui l'on réserve, celle dont `pricing` porte déjà le tarif. */
  const venuesTete = cible ? venuesHonorees(appts, cible.id) : 0;
  /* MND KIDS — la mère qui réserve pour sa fille voit la section ; sur son
     propre rituel, elle ne la voit pas. */
  /* LA TÊTE SERVIE COMMANDE LE CATALOGUE : la mère qui réserve pour sa fille
     ne voit que MND Kids ; pour elle-même, elle ne le voit pas du tout. */
  const verdictKids = estKids(beneficiaire ?? client ?? undefined, todayIso());
  /* ══ UNE PRIORITÉ, PLUS UNE PRISON — 11 septembre 2026 ═══════════
     Une date de naissance fausse enfermait une adulte dans la section
     enfants, et ici PERSONNE N'EST LÀ POUR LA DÉLIVRER : sur Ma Couronne il
     n'y a pas de maître au comptoir pour lever la garde. C'était donc un
     cul-de-sac complet, et la cliente n'avait aucun moyen de comprendre.
     La porte s'ouvre d'un mot, et le geste reste délibéré : une mère qui
     réserve pour sa fille ne la pousse pas par mégarde. */
  const [toutLeCatalogue, setToutLeCatalogue] = useState(false);
  /* LA FENÊTRE APRÈS LA DERNIÈRE VENUE — 7 novembre 2026 : GBÈJÍ™ Fidélité
     ne paraît que pour une cliente dont le rendez-vous tombe de 4 à 6 semaines
     après sa dernière venue honorée. La date n'est pas toujours choisie quand
     on compose le panier : sans date, le pack paraît tant que sa fenêtre est
     encore à venir ; avec la date, le juge est strict. Le dernier mot est au
     moment d'écrire (plus bas). */
  const derniereVenueTete = cible ? derniereVenueAvant(appts, cible.id, jourDeLaVenue ?? '9999-12-31') : null;
  const offrables = services.filter((s) => estProposable(s, pricing, venuesTete, !!familleDeLaTete, verdictKids,
    { derniereVenue: derniereVenueTete, dateRdv: jourDeLaVenue, aujourdhui: todayIso() }));
  /* SA COURONNE — 7 décembre 2026. « Les clientes qui n'ont pas de locks
     devraient juste voir des services du cheveu afro, pas de locks » (Yéman).
     La tête servie dit si elle porte des locks ; sans locks, l'Atelier se
     tait et il reste le Studio et le plateau. Rien dit = rien retiré, et la
     question se pose ici même, une fois (`laQuestionDuCheveu`). */
  const verdictCheveuServie = verdictCheveu(cible ?? undefined);
  const offre = catalogueDeLaTete(catalogueDuCheveu(offrables, tousCats, verdictCheveuServie, toutLeCatalogue), verdictKids, toutLeCatalogue);
  const misesDeCote = masqueesParLAge(offrables, verdictKids);
  const misesDeCoteCheveu = masqueesParLeCheveu(offrables, tousCats, verdictCheveuServie);
  const ditSaCouronne = (k: Cheveu) => {
    if (!cible) return;
    clientsStore.set((prev) => prev.map((c) => (c.id === cible.id ? { ...c, cheveu: k } : c)));
  };
  const ageServie = ageDe((beneficiaire ?? client ?? undefined)?.birthday, todayIso());

  /* Catégories réservables : au moins une prestation visible. */
  /* DANS L'ORDRE DU CATALOGUE (12 août) : objectifs et prestations suivent
     les champs `order` du Trône — le tunnel doit dérouler la carte dans le
     même ordre que la Maison la pense.

     L'ORDRE SE PREND SUR L'ARBRE ENTIER (15 août) — jamais sur la liste
     visible. `useVisibleCatalog` ÉLAGUE : une cliente à qui rien de GBÈJÍ™ ne
     s'adresse ne reçoit pas GBÈJÍ™, mais reçoit toujours ses familles
     (KLƆKLƆ™, LES SOINS, SÍNSIN™, Styling). Ranger CETTE liste-là, c'était
     ranger un arbre sans ses branches : les familles orphelines de leur
     atelier perdaient leur place et fermaient la marche, pendant qu'un
     atelier resté entier — YÈKPÈ™, la coloration — remontait en tête. La
     Maison pense KLƆKLƆ · les soins · SÍNSIN · les coiffures, PUIS YÈKPÈ ;
     l'écran disait le contraire. Le monde se lit sur le même arbre, sinon
     une famille sans son atelier tombe au « plateau technique ». */
  const ordreCatalogue = useMemo(() => catsDansLOrdre(tousCats), [tousCats]);
  const bookableCats = ordreCatalogue.filter((c) => offre.some((s) => s.categoryId === c.id));
  /* Le corps d'un pli : les prestations de CET atelier, dans l'ordre du Trône.
     Le palier ne les trie plus — toutes celles qu'elle peut réserver y sont. */
  const servicesDe = (id: string) => offre.filter((s) => s.categoryId === id).sort((a, b) => a.order - b.order);

  const toggleService = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  /* ---- Le quiz du seuil ----
     LE JUGE EST AILLEURS (`shared/reco.ts`) : son persona, son histoire si la
     Maison l'a voulu, le repli commun — le miroir du salon et cet écran doivent
     répondre la même chose. Ici on ne fournit que le contexte.

     `offre` (et non le catalogue entier) : une prestation désignée mais masquée
     à la Vitrine, ou taillée pour un autre modèle, ne se propose pas — mieux
     vaut ne rien promettre que promettre ce qu'elle ne pourra pas réserver deux
     écrans plus loin. `services` reste le catalogue visible ENTIER, pour relire
     son histoire. */
  const [personas] = usePersonas();
  const ctxReco: RecoContexte = {
    offre,
    catalogue: services,
    personas,
    maison: cfg.recoParEnvie,
    appointments: appts,
    auto: cfg.recoAuto,
  };
  const recoDe = (k: EnvieKey) => recoPourEnvie(client, k, ctxReco)?.service;
  const recoSvc = envie ? recoDe(envie) : undefined;
  const motEnvie = ENVIES.find((e) => e.k === envie);
  const pool = QUIZ_POOL[variante % QUIZ_POOL.length];
  /* Le quiz ne s'ouvre que s'il a quelque chose à proposer : l'interrupteur DE
     MA COURONNE allumé au Trône (`quizCouronne`, distinct de celui du miroir du
     salon — la cliente est seule devant son téléphone, la maîtresse n'est pas
     là pour expliquer), et au moins une envie pourvue d'une prestation qu'elle
     peut vraiment réserver. Rien à proposer = pas d'écran, plutôt que deux
     questions pour rien. Réglage absent = allumé, comme à sa naissance. */
  const quizActif = cfg.quizCouronne !== false && !prefService && ENVIES.some((e) => !!recoDe(e.k));
  /* L'écran qu'on REGARDE. Le quiz s'efface s'il n'a rien à dire — l'objectif
     prend alors sa place, sans qu'aucune navigation n'ait à le savoir (le
     catalogue peut arriver du serveur après le premier rendu). */
  /* ── LES CHOIX DU PREMIER ÉCRAN ── SES derniers rituels différents (honorés,
     ou passés et restés confirmés), un geste fermé lu sous son successeur
     (`ses-rituels-pur`, 2 novembre 2026) ; puis les formules de la Maison. */
  const sesRituels = useMemo(() => {
    if (!cible) return [];
    const parId = new Map(tousServices.map((s) => [s.id, s]));
    return sesRituelsPasses({
      rdvs: appts, clientId: cible.id, aujourdhui: todayIso(),
      proposable: (id) => offre.some((x) => x.id === id),
      successeur: (id) => SUCCESSEURS[id],
      estCreation: (id) => { const sv = parId.get(id); return !!sv && fondeLaCouronne(sv); },
    });
  }, [cible, appts, offre, tousServices]);
  const derniereVenue = sesRituels[0]?.ids ?? null;
  const formulesExpress = useMemo(() => (cfg.formulesRapides ?? [])
    .map((f) => [...new Set(f.serviceIds)])
    .filter((ids) => ids.length > 0 && ids.every((id) => offre.some((x) => x.id === id)))
    .filter((ids) => !sesRituels.some((r) => cleDesGestes(r.ids) === cleDesGestes(ids)))
    .slice(0, Math.max(1, 4 - sesRituels.length)), [cfg.formulesRapides, offre, sesRituels]);
  const expressDispo = !prefService && (!!derniereVenue || formulesExpress.length > 0);
  const vue = step === EXPRESS
    ? (expressDispo ? EXPRESS : quizActif ? QUIZ : 0)
    : step === QUIZ && !quizActif ? 0 : step;
  const premierEcran = expressDispo ? EXPRESS : quizActif ? QUIZ : 0;
  /* LE COMPTE DIT LA VÉRITÉ DE CE PARCOURS-CI : votre rituel · le moment · la
     confirmation, plus le quiz s'il s'ouvre et l'acompte si la Maison en
     demande un sur ces prestations. Il bouge donc pendant qu'elle compose —
     c'est le prix de l'honnêteté : annoncer trois écrans puis en imposer un
     quatrième vaut moins qu'un dénominateur qui suit la vérité. */
  /* Le parcours express : ses choix · (le moment) · (l'acompte) · confirmé. */
  const express = vue === EXPRESS || viaExpress;
  const total = express ? 3 + (hasDeposit ? 1 : 0) : 3 + (quizActif ? 1 : 0) + (hasDeposit ? 1 : 0);
  const rang = (s: number) => {
    if (s === EXPRESS) return 1;
    if (express) return s === 3 ? 2 : s === 5 ? 3 : total;
    if (s === QUIZ) return 1;
    const q = quizActif ? 1 : 0;
    if (s === 0) return 1 + q;
    if (s === 3) return 2 + q;
    if (s === 5) return 3 + q;
    return total; // 6 · confirmé — toujours le dernier
  };

  /* SON ENVIE S'INSCRIT AU DOSSIER dès qu'elle la dit — la Maison la lit au
     Trône même si la réservation n'aboutit pas. La dernière seulement : une
     envie est du jour, pas une étiquette qu'on empile. */
  const declareEnvie = (k: EnvieKey) => {
    setEnvie(k);
    if (!clientId || clientId === 'c-local') return;
    clientsStore.set((prev) =>
      prev.map((c) => (c.id === clientId ? { ...c, envie: k, envieAt: todayIso() } : c)),
    );
  };

  /* La reco acceptée : retenue comme si elle l'avait cochée à l'écran des
     prestations — même sélection, même suite. */
  const prendreReco = () => {
    if (!recoSvc) return;
    setCatId(recoSvc.categoryId);
    setSelectedIds([recoSvc.id]);
    setSessionDates([]); setSelIso(null); setTime(null); setMonthIdx(0);
    setStep(3);
  };

  /* ---- Calendrier : mois courant + TROIS suivants, disponibilité sur la durée TOTALE ----
     « Les clients de Ma Couronne n'arrivent pas à prendre RDV au-delà du
     30 septembre. Allow 2 months ahead » (Yéman, 31 août 2026), puis
     « sur Ma Couronne ouvrir le calendrier sur 4 mois pour le client »
     (6 septembre 2026).

     LE 31 AOÛT, DEUX MOIS N'EN FONT QU'UN. Le calendrier ouvrait le mois
     courant et le suivant : le dernier jour d'août, cela ne laissait qu'un
     mois et un jour devant soi, et la cliente qui prépare sa reprise de
     rentrée butait sur un mur.

     UNE FENÊTRE N'EST PAS UN MOIS PLEIN. Le mois courant ne compte que ses
     jours restants — le 30, il ne vaut rien. Quatre fenêtres garantissent donc
     TROIS mois pleins devant soi, quel que soit le jour où l'on regarde, et
     quatre quand on regarde le 1er.

     Rien d'autre à toucher : la fenêtre interrogée à Supabase se déduit des
     mois affichés, et les flèches se bornent à leur nombre. */
  /* À PARTIR DU MOIS DU SALON (26 novembre 2026) : le 31 décembre au soir à
     Cotonou, un téléphone à Shanghai est déjà en janvier. */
  const months = useMemo(() => moisDuSalon(4), []);

  /* LA PAGE RETENUE PEUT DÉSIGNER UN MOIS QUI N'EXISTE PLUS — une préférence
     gardée d'une visite précédente, ou le jour où la Maison réduira la
     fenêtre. Sans cette borne, `month` vaut `undefined` et l'écran de
     réservation devient blanc chez la cliente, sans un mot. */
  const month = months[Math.min(Math.max(0, monthIdx), months.length - 1)];

  /* ── CE QUE LE SALON A DÉJÀ PRIS — 31 août 2026 ────────────────────
     La RLS ne laisse lire à une cliente que SES rendez-vous ; le calendrier
     se dessinait donc contre un agenda vide. `creneaux_occupes` (0079) rend
     la forme des murs sans dire qui les occupe. On demande la fenêtre
     entière d'un coup : trois mois, une requête, et plus rien à faire quand
     elle tourne les pages. */
  const fenetre = useMemo(() => {
    const p = months[0];
    const d = months[months.length - 1];
    return {
      du: `${p.y}-${pad2(p.m + 1)}-01`,
      au: `${d.y}-${pad2(d.m + 1)}-${pad2(new Date(d.y, d.m + 1, 0).getDate())}`,
    };
  }, [months]);
  const { occupes, charge: occupesCharges } = useCreneauxOccupesCharges(branch.id, fenetre.du, fenetre.au);

  /* LES RÉGLAGES ENTRENT DANS LES DÉPENDANCES — 31 août 2026. « Le calendrier
     est libre le lundi 31 août pourtant le salon est fermé. »

     `freeSlots` lit les heures d'ouverture dans le magasin, MAIS ce calcul est
     mémorisé : au premier rendu le document n'est pas encore descendu du
     serveur, et le repli dit lundi ouvert de 9 h à 19 h. La vérité arrivait un
     instant plus tard, le composant se redessinait — et la grille, elle,
     gardait sa réponse d'avant, faute d'une dépendance qui ait changé. Un
     abonnement sans dépendance ne rafraîchit rien. */
  const [reglages] = useSettings();

  const calCells = useMemo(() => {
    if (!selected.length) return [];
    const first = new Date(month.y, month.m, 1);
    const daysIn = new Date(month.y, month.m + 1, 0).getDate();
    const today = todayIso();
    /* SES HEURES LIBRES VOYAGENT AVEC LE JOUR (18 décembre 2026) : une
       place bornée en heures ne marque un jour que si l'une d'elles tombe
       dans sa plage (`laPlaceQuiCompte(c.iso, c.heures)`). */
    const cells: { key: string; day: number | null; iso?: string; free: boolean; heures: string[] }[] = [];
    for (let i = 0; i < first.getDay(); i++) cells.push({ key: `b${i}`, day: null, free: false, heures: [] });
    for (let d = 1; d <= daysIn; d++) {
      const iso = `${month.y}-${pad2(month.m + 1)}-${pad2(d)}`;
      const past = iso < today;
      const heures = past ? [] : freeSlots(iso, master, totalDuration, appts, tousServices, branch.id, occupes, teteDeLaCible);
      cells.push({ key: iso, day: d, iso, free: heures.length > 0, heures });
    }
    return cells;
  }, [month, selected.length, master, totalDuration, appts, services, branch.id, blocages, exceptions, occupes, reglages, teteDeLaCible]);

  const dayTimes = selIso && selected.length
    ? freeSlots(selIso, master, totalDuration, appts, tousServices, branch.id, occupes, teteDeLaCible)
    : [];
  /* Les heures libres d'un jour, pour dire où est la remise (18 décembre 2026). */
  const heuresLibresDe = (iso: string): string[] => freeSlots(iso, master, totalDuration, appts, tousServices, branch.id, occupes, teteDeLaCible);

  /* LE MOMENT EST POSÉ quand toutes les séances ont le leur — c'est lui qui
     arme le bouton du panier collant (l'écran ne se quitte plus tout seul en
     touchant une heure). */
  const momentComplet = sessionDates.length >= totalSessions;
  const dernierMoment = sessionDates[sessionDates.length - 1];

  /* SON HEURE HABITUELLE, POSÉE D'OFFICE — 29 septembre 2026. « Réserver ce
     moment » arrive avec le jour prédit ET l'heure de sa dernière venue : si
     elle est libre, le moment est posé et le bouton « Réserver » est armé,
     une touche. Une seule fois : si la cliente change d'heure, on ne la lui
     remet pas. Jamais pour une série (chaque séance se choisit). */
  const heurePosee = useRef(false);
  useEffect(() => {
    if (heurePosee.current || !prefill?.time || !prefIso || totalSessions > 1) return;
    /* Les murs d'abord : un agenda encore vide dirait libre un moment pris. */
    if (!occupesCharges) return;
    if (selIso !== prefIso.iso || sessionDates.length > 0) return;
    if (!dayTimes.includes(prefill.time)) return;
    heurePosee.current = true;
    setSessionDates([{ iso: prefIso.iso, time: prefill.time }]);
    setTime(prefill.time);
  }, [prefill, prefIso, totalSessions, selIso, sessionDates.length, dayTimes, occupesCharges]);

  /* ---- Densité déclarée (12 août) — la question ne se pose qu'au créneau,
     et seulement quand elle compte : tête jamais comptée par la Maison, et au
     moins une prestation qui suit le modèle. Elle règle la DURÉE, pas le prix. */
  const besoinDensite = !!cible && !cible.lockCount && selected.some((s) => scalesWithModel(s));
  const bandesDensite = sortedBands(bands);
  const bandeDeclaree = besoinDensite ? bandOf(cible?.lockCountDeclare, bands) : undefined;
  const declarerDensite = (b: ModelBand) => {
    if (!cible) return;
    /* On stocke un NOMBRE (le plafond de la tranche) et non l'id : les tranches
       du Juste Prix peuvent être recalibrées sans invalider les déclarations. */
    const i = bandesDensite.findIndex((x) => x.id === b.id);
    const n = b.maxLocks ?? (bandesDensite[i - 1]?.maxLocks ?? 0) + 1;
    clientsStore.set((prev) => prev.map((c) => (c.id === cible.id ? { ...c, lockCountDeclare: n } : c)));
  };

  /* ---- Navigation ---- */
  const back = () => {
    if (paying) return;
    if (vue === EXPRESS) { onClose(); return; }
    if (step === QUIZ || (step === EXPRESS && vue === QUIZ)) { if (expressDispo && vue === QUIZ && step === QUIZ) setStep(EXPRESS); else onClose(); return; }
    /* Depuis son rituel : on retourne à l'envie quand le quiz existe — elle a pu
       l'enjamber d'un mot, elle doit pouvoir y revenir du même geste. */
    if (step === 0) { if (quizActif) setStep(QUIZ); else if (expressDispo) setStep(EXPRESS); else onClose(); return; }
    if (step === EXPRESS) { onClose(); return; }
    /* Depuis l'acompte : revenir au moment — ses séances restent posées, elle
       les corrige sur place si elle le veut. */
    if (step === 5) { setStep(3); return; }
    if (step === 3) {
      /* Séance déjà posée dans la série : dépiler pour la reprendre. */
      if (sessionDates.length > 0) {
        setSessionDates((prev) => prev.slice(0, -1));
        setSelIso(null); setTime(null);
        return;
      }
      setSelIso(null); setTime(null);
      /* Les étapes 1 et 2 n'existent plus : depuis le créneau, on remonte à
         l'accordéon — son atelier ouvert et ses cases cochées intacts. Venue
         du premier écran express, elle y retourne. */
      setStep(viaExpress && expressDispo ? EXPRESS : 0);
      return;
    }
    setStep(step - 1);
  };

  /* ---- Écriture dans l'agenda partagé ----
     `online` n'est renseigné que si l'acompte vient d'être RÉGLÉ par KkiaPay et
     VÉRIFIÉ par le serveur : `confirmed` est alors le reflet d'un verdict
     serveur, jamais une décision de cet écran. La preuve, elle, vit dans la
     table `payments` (écrite par la fonction Edge) — c'est elle que le comptoir
     doit croire en cas de doute. */
  const ecritureEnCours = useRef(false);
  /* L'acompte annoncé ou payé à la première tentative (voir `finalize`). */
  const acompteDeLaTentative = useRef<number | null>(null);
  const settle = (online?: { apptId: string; transactionId: string; confirmed: boolean }) => {
    if (hasDeposit && !online && !pay) { toast(t('Choisissez votre moyen d’envoi.')); return; }
    if (!selected.length || sessionDates.length < totalSessions) return;
    const finalize = async () => {
      /* L'ACOMPTE DE LA PREMIÈRE TENTATIVE : envoyé ou payé, il ne change plus
         si la place part et qu'elle confirme au tarif de la Maison. */
      const acompte = acompteDeLaTentative.current ?? deposit;
      acompteDeLaTentative.current = null;
      const baseNotes: string[] = [];
      /* Une seule remise : l'offre de saison ne se note que si elle s'applique. */
      if (offerLabel && chiffre.retenue === 'offre') baseNotes.push(`Offre de saison · ${offerLabel}`);
      /* CE QU'ELLE EST VENUE CHERCHER, porté par le rituel : le maître le lit au
         Calendrier avant qu'elle ne s'assoie. */
      if (envie) baseNotes.push(`Envie · ${envieLabel(envie)}`);
      if (masterVaries) baseNotes.push(`Maîtres multiples · ${selected.map((s) => s.master).join(', ')}`);
      /* Le comptoir doit savoir COMMENT la cliente annonce avoir envoyé l'acompte —
         il le vérifiera avant de le créditer (depositConfirmed). */
      if (hasDeposit && online) {
        baseNotes.push(`Acompte ${fmtMoney(acompte, currency)} réglé en ligne · KkiaPay · réf. ${online.transactionId}`);
      } else if (hasDeposit) {
        baseNotes.push(`Acompte ${fmtMoney(acompte, currency)} annoncé · ${payMethodName}`);
      }
      /* Garantit la fiche cliente sur LA MÊME branche que le RDV, sous la session
         authentifiée (l'écriture Supabase passe alors le RLS et remonte au Trône). */
      ensureClient(clientId, session?.user?.email, branch.id);
      const clientName =
        client?.name ??
        (session?.user?.email ? session.user.email.split('@')[0] : undefined) ??
        'Cliente Ma Couronne';
      /* POUR QUI : le rendez-vous se pose au nom de la TÊTE choisie — c'est
         son parcours qui le porte (TEMPS 2 : la RLS accepte l'écriture du
         parent payeur pour ses mineurs). */
      const cibleId = beneficiaire?.id ?? clientId;
      const cibleNom = beneficiaire?.name ?? clientName;
      /* ══ LE DERNIER MOT AVANT D'ÉCRIRE — 5 septembre 2026 ═══════════
         « Je ne sais pas comment il a pu prendre RDV le lundi 12 octobre
         puisque le salon est fermé » (Yéman).

         LE CALENDRIER JUGEAIT, RIEN N'EMPÊCHAIT. Entre le clic et l'écriture,
         tout peut arriver : des horaires pas encore descendus, une date
         pré-remplie qui n'est jamais passée par le calendrier, un retour en
         arrière du navigateur. Un écran qui propose bien et n'empêche rien
         finit toujours par laisser passer.

         LES HORAIRES D'ABORD. Sans eux, on raisonne sur ceux de naissance, où
         le lundi est OUVERT : le garde bénirait le jour fermé en toute bonne
         foi. Mieux vaut faire patienter cinq secondes que poser un rituel un
         jour où personne n'ouvrira la porte. */
      if (!horairesDescendus()) {
        setPaying(false);
        toast(t('Les horaires de la Maison se chargent, réessayez dans un instant.'));
        return;
      }
      const fermes = joursFermesParmi(sessionDates.map((sd) => sd.iso));
      if (fermes.length > 0) {
        setPaying(false);
        toast(fermes.length > 1
          ? t('La Maison est fermée ces jours-là, choisissez d’autres dates.')
          : t('La Maison est fermée le {jour}, choisissez un autre jour.', { jour: jourDit(fermes[0]) }));
        return;
      }
      /* LA FENÊTRE APRÈS LA DERNIÈRE VENUE, AU DERNIER MOT — 7 novembre 2026.
         Un pack qui porte `fenetreApresVenue` (GBÈJÍ™ Fidélité : de 4 à 6
         semaines après la dernière venue) ne s'écrit jamais hors de sa
         fenêtre, même s'il était déjà dans le panier quand la date a changé.
         Jugé séance par séance, à la date de CHAQUE séance. */
      const horsFenetre = selected.find((sv) => sv.fenetreApresVenue
        && sessionDates.some((sd) => !dansLaFenetreDeVenue(sv.fenetreApresVenue, sd.iso, derniereVenueAvant(appts, cibleId, sd.iso))));
      if (horsFenetre?.fenetreApresVenue) {
        setPaying(false);
        toast(t('Disponible entre {de} et {a} semaines après votre dernière venue', { de: horsFenetre.fenetreApresVenue.deSemaines, a: horsFenetre.fenetreApresVenue.aSemaines }));
        return;
      }
      /* Série liée : un identifiant commun quand il y a plusieurs séances. */
      const seriesId = totalSessions > 1 ? uid() : undefined;
      /* LES MURS ET LA PLACE, RELUS AU DERNIER MOT — 10 octobre 2026 (revue
         de code). Une place ne naît confirmée que si l'agenda du serveur est
         arrivé ET que chaque séance y est encore libre : un agenda pas encore
         chargé, ou en erreur, est une grille vide, et la confirmation
         WhatsApp partirait sur une heure déjà prise. Sinon le rendez-vous
         part quand même, « en attente », et la Maison confirme.

         RELUS AU SERVEUR, PAS DANS L'AGENDA DU MONTAGE (reprise du même
         jour) : `occupes` est lu une fois par fenêtre de trois mois, et une
         autre cliente a pu prendre l'heure depuis. Les murs des jours des
         séances se redemandent ici (`relisLesMurs`) ; un échec les laisse
         inconnus. Seule une place qui PEUT naître confirmée les attend : un
         acompte, vérifié ou seulement annoncé, décide sans eux. */
      const joursDesSeances = sessionDates.map((sd) => sd.iso).sort();
      const sb = supabase;
      /* UNE PLACE EN LIGNE À LA FOIS — 24 octobre 2026. Les murs se relisent
         désormais TOUJOURS, acompte ou non : une place qui n'est plus libre ne
         naît plus « en attente » par-dessus un rituel déjà inscrit. */
      const mursFrais = await relisLesMurs(sb ? () => sb.rpc('creneaux_occupes', {
        p_branch: branch.id, p_du: joursDesSeances[0], p_au: joursDesSeances[joursDesSeances.length - 1],
      }) : null);
      const seancesToujoursLibres = mursFrais !== null && sessionDates.every((sd) =>
        freeSlots(sd.iso, master, totalDuration, appts, tousServices, branch.id, mursFrais, teteDeLaCible).includes(sd.time));
      const laPlacePrise = () => {
        setPaying(false);
        toast(t('Ce moment vient d’être pris. Choisissez une autre heure.'));
        setSessionDates([]); setTime(null); setStep(3);
      };
      /* L'ACOMPTE EST ENCAISSÉ, L'HEURE EST PRISE : on n'écrit rien par-dessus
         un autre rituel. La Maison est prévenue tout de suite et rappelle. */
      const acompteSansPlace = () => {
        setPaying(false);
        void pushNotifyStaff('Acompte reçu, heure déjà prise · Ma Couronne',
          `${cibleNom} · ${summaryLabel} · ${sessionDates.map((sd) => `${sd.iso} ${sd.time}`).join(', ')} · réf. ${online?.transactionId ?? ''} · à rappeler pour fixer l’heure`,
          '/trone/#/calendrier');
        toast(t('Votre acompte est bien reçu, mais ce moment vient d’être pris : la Maison vous appelle pour fixer l’heure.'));
      };
      const issue = issueDeLaPlace({ mursConnus: mursFrais !== null, seancesToujoursLibres, acompteVerifie: !!online?.confirmed });
      if (issue === 'prise') { laPlacePrise(); return; }
      if (issue === 'prise-acompte-recu') { acompteSansPlace(); return; }
      if (issue === 'inconnue') {
        setPaying(false);
        toast(t('La Maison n’a pas pu vérifier ce moment. Vérifiez votre connexion, puis réessayez.'));
        return;
      }
      const tenu = naitConfirme({
        acompteVerifie: !!online?.confirmed,
        acompteDemande: hasDeposit,
        mursConnus: mursFrais !== null,
        seancesToujoursLibres,
      });
      setNeTenu(tenu);
      /* LA PLACE LIMITÉE SE POSE SUR LA PREMIÈRE SÉANCE (4 novembre 2026),
         celle qui porte le prix : son code, son identifiant et ses remises de
         ligne, comme le site les pose (`poseLOffreDuJour`). Le Trône l'arrondit
         au millier à la lecture, et la Caisse ne la remet pas une seconde
         fois. Rien quand une autre remise est retenue, ou quand l'arrondi
         reprend tout ; jamais sur une ligne sans remise. */
      const laPlace = chiffre.retenue === 'place' ? chiffre.place : null;
      const poseDeLaPlace = !laPlace ? null : poseLOffreDuJour(laPlace, selectedIds.map((id) => {
        const s = tousServices.find((x) => x.id === id);
        const p = s && !s.hidePrice ? prixIci(s) : 0;
        return { id, prixXof: p, ferme: !!s && p > 0 && priceModeOf(s) !== 'devis' && prixFerme(s, pricing) && !gesteSansRemise(s) };
      }));
      const newAppts: Appointment[] = sessionDates.map((sd, i) => {
        const notes = [...baseNotes];
        if (totalSessions > 1) notes.push(`Séance ${i + 1}/${totalSessions}`);
        if (i === 0 && poseDeLaPlace && laPlace) notes.push(`${laPlace.title} · code ${poseDeLaPlace.codeOffre}`);
        return {
          /* La séance 1 porte l'identifiant RÉSERVÉ avant l'ouverture du widget :
             c'est lui qui a voyagé chez KkiaPay en `partnerId`, et par lui que le
             serveur relie le paiement à cette réservation. */
          id: i === 0 && online ? online.apptId : uid(),
          branchId: branch.id,
          clientId: cibleId,
          clientName: cibleNom,
          serviceIds: majore ? [...selectedIds, SUPPLEMENT_REPRISE_ID] : [...selectedIds],
          date: sd.iso,
          time: sd.time,
          master,
          /* LA DURÉE SE FIGE À LA POSE (règle du 1er septembre 2026, appliquée
             ici le 24 octobre) : celle de SA tête, calibre compris. Sans elle,
             le Trône et le serveur relisaient la durée du catalogue, et une
             tête de 500 locks paraissait finir bien plus tôt qu'elle ne finit. */
          dureeMin: totalDuration,
          /* UNE PLACE LIBRE SE TIENT TOUT DE SUITE — 29 septembre 2026 (« Tout
             de suite », Yéman, maquette « La réservation en 30 secondes ») :
             sans acompte demandé, le rendez-vous naît confirmé, et la
             confirmation WhatsApp part au balayage suivant. Un acompte
             ENCAISSÉ ET VÉRIFIÉ tient aussi le créneau. Seul un acompte
             annoncé mais pas prouvé laisse « en attente » : la Maison vérifie. */
          status: tenu ? 'confirmé' : 'en attente',
          /* L'acompte ne s'applique qu'à la première séance (et seulement s'il y en a un). */
          depositXof: i === 0 && hasDeposit ? acompte : undefined,
          /* Un acompte n'est « reçu » que sur verdict serveur — sinon il reste
             annoncé, et le comptoir le vérifie comme aujourd'hui. */
          ...(i === 0 && online?.confirmed ? { depositConfirmed: true } : {}),
          /* PRIX PERSONNALISÉ FIGÉ dès la réservation (modèle + Juste Prix) : le
             comptoir facturera EXACTEMENT ce que la cliente a vu — le barème
             pourra bouger, pas son prix. Porté par la séance 1 (les suivantes
             valent 0, règle des séries) ; jamais figé si un prix est masqué ou
             variable (le montant se fixe au fauteuil). L'offre éventuelle est
             portée par discountPct — le net retombe sur le total annoncé. */
          ...(i === 0 && personalized && !anyHidden && !anyVariable
            /* Le prix figé est celui qu'elle a vu : la place déduite et
               arrondie au millier (4 novembre 2026). L'offre de saison suit
               en pour cent, ou en francs quand une ligne ne prend aucune
               remise (le pour cent du rendez-vous mordrait sur elle). */
            ? {
              priceXof: knownTotal - (poseDeLaPlace ? chiffre.remisePlace : 0),
              ...(chiffre.retenue === 'offre'
                ? { discountXof: chiffre.remiseOffre }
                : {}),
            }
            : {}),
          ...(i === 0 && poseDeLaPlace ? {
            codeOffre: poseDeLaPlace.codeOffre,
            ...(poseDeLaPlace.offreId ? { offreId: poseDeLaPlace.offreId } : {}),
            remisesLignes: poseDeLaPlace.remisesLignes,
          } : {}),
          /* LA REMISE FAMILLE VOYAGE AVEC LE RENDEZ-VOUS — figée en francs
             (part hors forfaits × taux) : l'encaissement du Trône retranche
             ce montant exact, et la facture le nommera « Remise famille ».
             La part famille s'écrit AUSSI à part (`remiseFamilleXof`, 10
             octobre 2026, revue de code) : le comptoir ajoutera peut-être à
             `discountXof` la remise d'un code, et seule la part famille doit
             suivre à la visite suivante (`remiseFamilleQuiSuit`). */
          ...(i === 0 && famRemiseXof > 0 ? { discountXof: famRemiseXof, remiseFamille: true, remiseFamilleXof: famRemiseXof } : {}),
          /* LA LONGUEUR QUI A FAIT CE PRIX se fige avec lui (11 août) : c'est
             celle de la fiche, héritée par `pricingOf`. Sans elle, le comptoir
             rouvrirait le rituel à SA longueur du jour et retarifierait ce que
             la cliente a vu. Si la fiche est muette, rien ne se fige — le
             fauteuil constatera. */
          ...(pricing.longueur ? { longueur: pricing.longueur } : {}),
          source: 'couronne',
          /* L'HEURE DE LA DEMANDE, pour que le comptoir sache son âge : une
             demande de ce matin s'appelle, une demande de la semaine passée
             jamais reçue est un manquement de la Maison. */
          creeLe: new Date().toISOString(),
          note: [...notes, noteDuTemps(lignesDuTemps)].filter(Boolean).join(' · ') || undefined,
          ...(totalSessions > 1 ? { seriesId, seriesIndex: i + 1, seriesTotal: totalSessions } : {}),
        };
      });
      const poses = estampilleLesPoses(newAppts);
      /* LA MAISON POSE, PAS LE NAVIGATEUR — 17 novembre 2026. Ma Couronne dit
         ce qu'elle veut (la tête, les gestes, les séances, le maître vu) ; la
         fonction décide du statut, de la durée, de l'acompte et de la remise
         des places, et pose sous le verrou des places. Ce qu'elle rend est ce
         qui est écrit : c'est cela, et non le calcul de cet écran, qui entre
         dans son téléphone. Le prix ne se fige plus d'ici : ce qu'elle a vu
         part pour la note du comptoir. Si la fonction ne répond pas (panne, ou
         version d'avant), l'ancien chemin sert encore, et la base ramène
         l'écriture à « en attente » (0224) : la Maison confirme. */
      let ecrits: Appointment[] = poses;
      let ferme = tenu;
      const parLaMaison = sb ? await reserveALaMaison(sb, {
        pour: cibleId, nom: cibleNom, branchId: branch.id, serviceIds: [...selectedIds],
        seances: sessionDates.map((sd, i) => ({ date: sd.iso, time: sd.time, ...(i === 0 && online ? { id: online.apptId } : {}) })),
        maitre: master, notes: baseNotes, placeAttendue: !!laPlace, tarifDeLaMaison: !laPlace,
        vu: {
          totalXof: Math.max(0, knownTotal - (poseDeLaPlace ? chiffre.remisePlace : 0) - famRemiseXof - (chiffre.retenue === 'offre' ? chiffre.remiseOffre : 0)),
          remiseXof: (poseDeLaPlace ? chiffre.remisePlace : 0) + famRemiseXof + (chiffre.retenue === 'offre' ? chiffre.remiseOffre : 0),
          dureeMin: totalDuration,
        },
        ...(questionsDuTemps.lavage || questionsDuTemps.reprise ? { depuisQuand } : {}),
        ...(online ? { transactionId: online.transactionId } : {}),
      }) : null;
      if (parLaMaison?.etat === 'pose') {
        ecrits = parLaMaison.rdvs;
        ferme = parLaMaison.ferme;
        setNeTenu(ferme);
      } else if (parLaMaison?.etat === 'refus') {
        if (parLaMaison.raison === 'prise') { if (online?.confirmed) acompteSansPlace(); else laPlacePrise(); return; }
        if (parLaMaison.raison === 'place-partie' && laPlace) {
          setPaying(false);
          acompteDeLaTentative.current = acompte;
          const jour = sessionDates[0]?.iso ?? '';
          fermeLaPlaceIci(branch.id, laPlaceEstPartie(placesDeLaRemiseDe(branch.id), laPlace, jour));
          setPlacePartie({ iso: jour, pct: Math.max(0, Math.round(laPlace.discountPct ?? 0)), ...(online ? { online } : {}) });
          return;
        }
        /* HORS DE LA PLAGE, dit par le serveur (18 décembre 2026) : comme
           l'écriture directe plus bas, le jour garde ses places. */
        if (parLaMaison.raison === 'hors-plage' && laPlace) {
          setPaying(false);
          acompteDeLaTentative.current = acompte;
          setPlacePartie({
            iso: sessionDates[0]?.iso ?? '', pct: Math.max(0, Math.round(laPlace.discountPct ?? 0)),
            horsDeLaPlage: { plage: laPlageDite(laPlace) }, ...(online ? { online } : {}),
          });
          return;
        }
        setPaying(false);
        toast(t('La réservation n’est pas partie. Vérifiez votre connexion, puis réessayez.'));
        return;
      }
      /* LA BASE DIT LE DERNIER MOT — 24 octobre 2026. Le rendez-vous s'écrit
         directement, et l'on attend sa réponse : entre la relecture des murs
         et cette ligne, une autre a pu prendre l'heure, et le garde de la base
         (`une_place_en_ligne`, 0140) la refuse. Avant, l'écriture partait plus
         tard avec la synchronisation, et un refus laissait sur son téléphone
         un rendez-vous que la Maison n'avait pas. Un acompte déjà encaissé
         garde l'ancien chemin si la base ne répond pas : on ne perd pas une
         cliente qui a payé. */
      if (sb && parLaMaison?.etat === 'injoignable') {
        /* LE REPLI (17 novembre 2026) : la base ne laisse plus une cliente se
           confirmer ni figer un prix (0224) ; l'écran dit donc « la Maison
           confirmera », ce qui sera vrai. */
        ecrits = poses.map((a) => ({ ...a, status: 'en attente' as const }));
        ferme = false;
        setNeTenu(false);
        const { error } = await sb.from('appointments').insert(ecrits.map((a) => ({ id: a.id, branch_id: a.branchId ?? null, data: a })));
        const verdict = verdictDeLEcriture(error ? error.message : null);
        if (verdict === 'prise') { if (online?.confirmed) acompteSansPlace(); else laPlacePrise(); return; }
        /* LA DERNIÈRE PLACE VIENT DE PARTIR — 4 novembre 2026. Le garde des
           places (0154) refuse la remise ; l'heure reste libre. Rien ne
           s'écrit, aucun prix ne change en silence : elle choisit de
           confirmer au tarif de la Maison, ou un autre jour. Le jour se
           ferme ici aussitôt, sans attendre la relecture. */
        if (verdict === 'place-partie' && laPlace) {
          setPaying(false);
          acompteDeLaTentative.current = acompte;
          const jour = sessionDates[0]?.iso ?? '';
          fermeLaPlaceIci(branch.id, laPlaceEstPartie(placesDeLaRemiseDe(branch.id), laPlace, jour));
          setPlacePartie({ iso: jour, pct: Math.max(0, Math.round(laPlace.discountPct ?? 0)), ...(online ? { online } : {}) });
          return;
        }
        /* HORS DE LA PLAGE — 18 décembre 2026. La garde refuse la remise À
           CETTE HEURE (l'offre a changé depuis l'écran) : le jour garde ses
           places, rien ne se ferme ici. Elle choisit, comme pour la place
           partie : le tarif de la Maison, ou une autre heure. */
        if (verdict === 'hors-plage' && laPlace) {
          setPaying(false);
          acompteDeLaTentative.current = acompte;
          setPlacePartie({
            iso: sessionDates[0]?.iso ?? '', pct: Math.max(0, Math.round(laPlace.discountPct ?? 0)),
            horsDeLaPlage: { plage: laPlageDite(laPlace) }, ...(online ? { online } : {}),
          });
          return;
        }
        if ((verdict === 'echec' || verdict === 'place-partie' || verdict === 'hors-plage') && !online?.confirmed) {
          console.warn('[mnd-couronne] réservation refusée :', error?.message);
          setPaying(false);
          toast(t('La réservation n’est pas partie. Vérifiez votre connexion, puis réessayez.'));
          return;
        }
      }
      appointmentsStore.set((prev) => [...prev.filter((x) => !ecrits.some((e) => e.id === x.id)), ...ecrits]);
      setRdvCree(ecrits[0]?.id ?? newAppts[0]?.id ?? null);
      /* Alerte le personnel du Trône (Web Push), même Le Trône fermé. */
      void pushNotifyStaff(
        online?.confirmed ? 'Réservation payée · Ma Couronne' : ferme ? 'Réservé · Ma Couronne' : 'Nouvelle réservation · Ma Couronne',
        `${beneficiaire ? `${cibleNom} · par ${clientName}` : clientName} · ${summaryLabel}${online?.confirmed ? ` · acompte ${fmtMoney(acompte, currency)} reçu` : ''}`,
        '/trone/#/calendrier',
      );
      setPaying(false);
      setStep(6);
      /* Le bon moment pour proposer les notifications : juste après une réservation
         réussie. Web Push si possible (arrive même app fermée) ; sinon notif locale. */
      const first = sessionDates[0];
      /* La notification ouvre la fiche de CE rendez-vous (7 octobre 2026). */
      const url = `${import.meta.env.BASE_URL}#/rdv/${ecrits[0]?.id ?? newAppts[0]?.id ?? ''}`;
      void enablePush(clientId).then((subbed) => {
        if (!first) return;
        /* Cette notification est la SIENNE (son téléphone) : elle lui parle
           dans sa langue. L'alerte du personnel, plus haut, reste française. */
        const vars = { quoi: summaryDit, jour: jourDit(first.iso), heure: first.time };
        const body = ferme
          ? t('{quoi} · {jour} à {heure}. La Maison vous attend.', vars)
          : t('{quoi} · {jour} à {heure}, la maison confirmera.', vars);
        const titre = ferme ? t('C’est réservé') : t('Réservation transmise');
        if (subbed) void pushNotify(clientId, titre, body, url);
        else void askNotifyPermission().then((ok) => { if (ok) notifyLocal(titre, body); });
      });
    };

    /* Voie MANUELLE : rien n'est débité ici. La cliente envoie elle-même son
       Mobile Money et l'annonce ; l'acompte reste « annoncé » jusqu'à
       vérification au salon. Aucun théâtre de paiement — jamais. */
    /* L'écriture attend désormais la relecture des murs : un second appui
       pendant ce temps ne pose pas un second rendez-vous. */
    if (ecritureEnCours.current) return;
    ecritureEnCours.current = true;
    setPaying(true);
    void finalize()
      .catch((e: unknown) => { console.warn('[mnd-couronne] réservation :', e); setPaying(false); })
      .finally(() => { ecritureEnCours.current = false; });
  };

  /* ══ LA PLACE PARTIE : SON CHOIX, JAMAIS UN PRIX CHANGÉ EN SILENCE ══════
     « Confirmer au tarif de la Maison » : la place ne se repose plus ce
     jour-là (`renonceLe`), le chiffre se refait au tarif de la Maison, et la
     réservation repart au rendu suivant, avec le même acompte. « Choisir un
     autre jour » : rien ne part, le moment se rouvre. */
  const relanceAuTarif = useRef<{ online?: { apptId: string; transactionId: string; confirmed: boolean } } | null>(null);
  const confirmerAuTarif = () => {
    if (!placePartie) return;
    relanceAuTarif.current = { online: placePartie.online };
    setRenonceLe(placePartie.iso);
    setPlacePartie(null);
  };
  useEffect(() => {
    const r = relanceAuTarif.current;
    if (!r || !renonceLe) return;
    relanceAuTarif.current = null;
    settle(r.online);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renonceLe]);
  const choisirUnAutreJour = () => {
    acompteDeLaTentative.current = null;
    setPlacePartie(null);
    setSessionDates([]); setSelIso(null); setTime(null); setPlaceExpress(null);
    if (step === 5) setStep(3);
  };

  /* ══ UNE TOUCHE QUI RÉSERVE — 7 octobre 2026 ═════════════════════════
     « Réserver ce moment » arrive avec `express` : quand son heure habituelle
     est posée, que les murs du serveur sont connus, que le moment est
     toujours libre, qu'aucun acompte n'est demandé et qu'il n'y a qu'une
     séance, la réservation s'écrit d'elle-même. Sinon, rien ne se fait seul :
     le tunnel reste ouvert sur le moment, comme avant. Une seule fois. */
  const expressFait = useRef(false);
  useEffect(() => {
    if (!prefill?.express || expressFait.current || step !== 3 || paying) return;
    if (!occupesCharges || !horairesDescendus() || selected.length === 0 || !leTempsRepondu) return;
    if (totalSessions > 1 || hasDeposit) { expressFait.current = true; return; }
    const voulu = prefill.time;
    if (!prefIso || !voulu || selIso !== prefIso.iso) return;
    const pose = sessionDates.length === 1 && sessionDates[0].iso === prefIso.iso && sessionDates[0].time === voulu;
    if (pose && dayTimes.includes(voulu)) {
      expressFait.current = true;
      settle();
      return;
    }
    /* « PRIS » SEULEMENT SI LA GRILLE LE PORTAIT — 10 octobre 2026. Une
       heure habituelle à la demi-heure n'est jamais sur la grille d'une
       heure : on ne dit rien de faux, le tunnel reste ouvert sur le jour. */
    if (!pose && heureHabituelle(voulu, dayTimes, grilleDuJour(prefIso.iso, totalDuration)) === 'prise') {
      expressFait.current = true;
      toast(t('Ce moment vient d’être pris, choisissez-en un autre.'));
    } else if (!pose && !dayTimes.includes(voulu)) {
      expressFait.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, step, paying, occupesCharges, selected.length, totalSessions, hasDeposit, prefIso, selIso, sessionDates, dayTimes]);

  /* ── LES SIX PROCHAINES PLACES pour les gestes choisis (écran express) ── */
  const lesProchaines = useMemo((): { jours: { iso: string; heures: { heure: string }[] }[]; places: { iso: string; place: { heure: string } }[] } => {
    if (vue !== EXPRESS || !selected.length || totalSessions > 1 || !occupesCharges) return { jours: [], places: [] };
    /* Les jours comptés depuis aujourd'hui À COTONOU (26 novembre 2026). */
    const d0 = todayIso();
    const jours: { iso: string; heures: { heure: string }[] }[] = [];
    for (let k = 0; k < JOURS_DES_PLACES; k++) {
      const iso = jourDuSalonPlus(d0, k);
      const heures = freeSlots(iso, master, totalDuration, appts, tousServices, branch.id, occupes, teteDeLaCible);
      if (heures.length) jours.push({ iso, heures: heures.map((heure) => ({ heure })) });
    }
    return { jours, places: prochainesPlaces(jours, 6) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vue, selected.length, totalSessions, occupesCharges, master, totalDuration, appts, tousServices, branch.id, occupes, blocages, exceptions, reglages, teteDeLaCible]);
  /* LA REMISE DANS LES PROCHAINES PLACES — 18 décembre 2026 (places-pure,
     `lesPlacesAvecLaRemise`). Un jour proposé qui a une place à la remise à
     d'autres heures (« de 16 h à 18 h ») montre la première heure libre de
     sa plage, marquée « −15 % », au lieu de son après-midi : la cliente
     pressée ne réserve plus 08:30 au plein tarif faute de voir 16:00. Jugé
     au rendu, comme le cuivre de chaque pastille : les places lues de la
     base arrivent après les murs. */
  const placesExpress = lesPlacesAvecLaRemise(lesProchaines.places, lesProchaines.jours, (iso, heure) => !!laPlaceQuiCompte(iso, heure));
  const choisisLesGestes = (ids: string[]) => {
    setSelectedIds(ids);
    setSessionDates([]); setSelIso(null); setTime(null); setPlaceExpress(null);
  };
  /* Le premier choix est posé d'office : elle n'a plus qu'à toucher une place. */
  useEffect(() => {
    if (vue !== EXPRESS || selectedIds.length > 0) return;
    const premier = derniereVenue ?? formulesExpress[0];
    if (premier) setSelectedIds(premier);
  }, [vue, selectedIds.length, derniereVenue, formulesExpress]);
  const reserveLaPlace = () => {
    if (!placeExpress) return;
    /* La place a pu partir entre l'affichage et la touche : on la relit. */
    if (!placesExpress.some((p) => p.iso === placeExpress.iso && p.place.heure === placeExpress.heure)) {
      setPlaceExpress(null);
      toast(t('Ce moment vient d’être pris, choisissez-en un autre.'));
      return;
    }
    setViaExpress(true);
    setSessionDates([{ iso: placeExpress.iso, time: placeExpress.heure }]);
    setSelIso(placeExpress.iso);
    setTime(placeExpress.heure);
    if (hasDeposit) setStep(5);
    else expressAPoser.current = true;
  };
  /* settle lit les séances posées : on attend le rendu qui les porte. */
  const expressAPoser = useRef(false);
  useEffect(() => {
    if (!expressAPoser.current || sessionDates.length === 0) return;
    expressAPoser.current = false;
    settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionDates]);
  const unAutreJour = () => {
    setViaExpress(true);
    setSessionDates([]); setSelIso(null); setTime(null); setMonthIdx(0);
    setStep(3);
  };
  /* ══ LA PHRASE ENTIÈRE — 24 octobre 2026 ════════════════════════════
     « Taper une phrase entière (« Mireille retwist mercredi à 10h ») sur le
     Trône, le site et Ma Couronne » (Yéman). La lecture est celle du Trône
     (shared/phrase-de-rendez-vous-pur.ts), sans cliente : ici, c'est elle.
     Ses gestes se posent ; un jour dit ouvre le calendrier sur ce jour, et
     l'heure se pose si elle est libre, quand les murs du salon sont lus. Rien
     ne se réserve sans son toucher. */
  const [voulu, setVoulu] = useState<{ iso: string; time: string } | null>(null);
  /* Le moment dit, quand la phrase n'a laissé qu'un doute : il attend le geste choisi. */
  const [momentDit, setMomentDit] = useState<{ jour: string; heure: string | null } | null>(null);
  /* LE JOUR DIT OUVRE LE CALENDRIER sur ce jour ; l'heure attend les murs. */
  const ouvreLeJourDit = (jour: string, heure: string | null): boolean => {
    const i = months.findIndex((mo) => mo.y === Number(jour.slice(0, 4)) && mo.m === Number(jour.slice(5, 7)) - 1);
    if (i < 0 || jour < todayIso()) return false;
    setViaExpress(true);
    setSessionDates([]); setSelIso(jour); setTime(null); setMonthIdx(i);
    setStep(3);
    setVoulu(heure ? { iso: jour, time: heure } : null);
    return true;
  };
  const [luPhrase, setLuPhrase] = useState<{ texte: string; doutes: { mot: string; ids: string[] }[] } | null>(null);
  const lisLaPhrase = (phrase: string) => {
    const salon = momentDuSalon();
    /* Ses venues lèvent un doute : « retwist » chez une habituée d'un SÍNSIN™. */
    const lecture = departage(litLaPhrase(phrase, {
      aujourdhui: salon.jour,
      minutes: salon.minutes,
      prestations: offre.map((s) => ({ id: s.id, name: s.name })),
    }), appts.filter((a) => a.status !== 'annulé' && !!cible && a.clientId === cible.id).flatMap((a) => a.serviceIds ?? []));
    if (lecture.vide) { setLuPhrase({ texte: t('Nous n’avons pas compris. Essayez par exemple : « retwist mercredi à 10 h ».'), doutes: [] }); return; }
    const ids = lecture.prestations;
    if (ids.length) choisisLesGestes(ids);
    const noms = ids.map((id) => services.find((x) => x.id === id)?.name).filter(Boolean).join(', ');
    const jour = lecture.jour ?? (lecture.heure ? todayIso() : null);
    const moment = jour ? `${jourDit(jour)}${lecture.heure ? ` · ${lecture.heure}` : ''}` : '';
    const compris = [noms, moment].filter(Boolean).join(', ');
    let texte = compris ? `${t('Compris : {gestes}', { gestes: compris })}.` : t('Quel geste souhaitez-vous ?');
    setMomentDit(null);
    if (jour && ids.length && !ouvreLeJourDit(jour, lecture.heure)) {
      texte = `${texte} ${t('Ce jour est au-delà de nos quatre mois : choisissez-en un plus proche.')}`;
    } else if (jour && !ids.length && lecture.doutes.length) {
      setMomentDit({ jour, heure: lecture.heure });
    }
    setLuPhrase({ texte, doutes: lecture.doutes });
  };
  /* L'HEURE DITE, QUAND LES MURS SONT LUS : libre, elle se pose comme son
     heure habituelle ; prise, on le dit, et la journée reste ouverte. */
  useEffect(() => {
    if (!voulu || !occupesCharges || selIso !== voulu.iso || totalSessions > 1 || selected.length === 0) return;
    setVoulu(null);
    if (dayTimes.includes(voulu.time)) {
      setSessionDates([{ iso: voulu.iso, time: voulu.time }]);
      setTime(voulu.time);
    } else {
      setLuPhrase((l) => l && { ...l, texte: `${l.texte} ${t('Cette heure n’est pas libre ce jour-là : choisissez-en une autre.')}` });
    }
  }, [voulu, occupesCharges, selIso, dayTimes, totalSessions, selected.length]);
  const ajouteDuDoute = (id: string) => {
    if (!selectedIds.includes(id)) choisisLesGestes([...selectedIds, id]);
    setLuPhrase((l) => l && { ...l, doutes: l.doutes.filter((x) => !x.ids.includes(id)) });
    if (momentDit) {
      setMomentDit(null);
      if (!ouvreLeJourDit(momentDit.jour, momentDit.heure)) {
        setLuPhrase((l) => l && { ...l, texte: `${l.texte} ${t('Ce jour est au-delà de nos quatre mois : choisissez-en un plus proche.')}` });
      }
    }
  };
  const composerMoiMeme = () => {
    setViaExpress(false);
    setSelectedIds([]); setSessionDates([]); setSelIso(null); setTime(null); setPlaceExpress(null); setDepuisQuand({});
    setStep(quizActif ? QUIZ : 0);
  };
  const nomsDe = (ids: string[]) => ids.map((id) => services.find((x) => x.id === id)?.name).filter(Boolean).join(' · ');
  /* Une formule se lit geste par geste (formule-pure) : le titre en clair, puis
     chaque geste sur sa ligne, dans l'ordre du catalogue ; prix et durée par
     `chiffreDe`, comme la barre. */
  const laFormule = (ids: string[], titre?: string, note?: string) => {
    const gestes = services.filter((x) => ids.includes(x.id));
    const c = chiffreDe(gestes);
    const parts = gestes.map((g) => ({ ...lesPartsDuGeste(g.name), repli: tousCats.find((k) => k.id === g.categoryId)?.label }));
    const on = cleDesGestes(selectedIds) === cleDesGestes(ids);
    return (
      <button key={cleDesGestes(ids)} type="button" className={`mc-formule ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => choisisLesGestes(ids)}>
        <span className="mc-formule__haut">
          <span className="mc-formule__t">{titre ?? (leTitreEnClair(parts) || nomsDe(ids))}</span>
          <span className="mc-formule__prix">
            <span>{ditLeChiffre(c)}</span>
            <span className="mc-formule__duree">{fmtDuration(c.duree)}</span>
          </span>
        </span>
        <span className="mc-formule__gestes">
          {parts.map((p, i) => (
            <span key={i} className="mc-formule__geste">
              {p.famille && <span className="mc-formule__fam">{p.famille}{p.niveau && <b> {p.niveau}</b>}</span>}
              <span className="mc-formule__nom">{p.geste}</span>
            </span>
          ))}
        </span>
        {note && <span className="mc-formule__s">{note}</span>}
      </button>
    );
  };

  /* ---- Acompte réglé EN LIGNE (KkiaPay) ----
     Trois temps, dans cet ordre précis : on paie, le serveur vérifie, PUIS la
     réservation s'écrit. Vérifier avant d'écrire garantit qu'un paiement abouti
     est déjà au registre (avec sa référence) même si la cliente ferme l'app à
     la seconde suivante — la Maison peut alors le rapprocher, plutôt que de
     découvrir un virement sans réservation. */
  const payOnline = async () => {
    if (paying) return;
    if (!selected.length || sessionDates.length < totalSessions) return;
    /* Identifiant réservé AVANT l'ouverture du widget : il part chez KkiaPay en
       `partnerId` et deviendra celui de la séance 1. Conservé d'une tentative à
       l'autre pour qu'un second essai retombe sur la même réservation. */
    const apptId = onlineApptId.current ?? `rdv-${uid()}`;
    onlineApptId.current = apptId;
    setPaying(true);
    try {
      const { transactionId } = await payWithKkiapay({
        amountXof: deposit,
        partnerId: apptId,
        branchId: branch.id,
        clientId,
        phone: client?.phone,
        name: client?.name,
        email: session?.user?.email ?? undefined,
      });
      let confirmed = false;
      try {
        const v = await verifyDeposit({ transactionId, apptId, expectedXof: deposit, branchId: branch.id, clientId });
        confirmed = v.ok;
      } catch (e) {
        /* Le paiement a eu lieu ; seule la vérification a échoué. On réserve
           quand même, acompte « annoncé » — on ne perd ni la cliente ni sa
           référence. */
        /* Les messages de shared/kkiapay sont un petit jeu fixe : traduits ici. */
        toast(e instanceof Error ? t(e.message) : t('Vérification impossible, la Maison vérifiera.'));
      }
      setOnlinePaid({ ok: confirmed, ref: transactionId });
      settle({ apptId, transactionId, confirmed });
    } catch (e) {
      setPaying(false);
      toast(e instanceof Error ? t(e.message) : t('Le paiement n’a pas abouti.'));
    }
  };

  /* ---- Rappel fiable : le calendrier natif du téléphone (un événement par séance) ---- */
  const addToCalendar = () => {
    /* Son calendrier à elle : dans sa langue. */
    const names = selected.map((s) => s.name).join(' + ') || t('Rituel de la maison');
    const events: IcsEvent[] = sessionDates.map((sd, i) => ({
      title: `Maison MND · ${names}`,
      description:
        /* Les mains sont l'affaire de la maison — le calendrier de la cliente
           dit le rituel, pas qui le donne (décision du 10 août). */
        totalSessions > 1
          ? t('Séance {n}/{total} · Maison MND', { n: i + 1, total: totalSessions })
          : t('Maison MND, la maison vous attend.'),
      location: branch.name,
      dateIso: sd.iso,
      time: sd.time,
      durationMin: totalDuration,
      alarmMin: 120,
    }));
    downloadIcs(events, 'rituel-maison-mnd.ics');
    toast(t('Fichier calendrier téléchargé, votre téléphone vous rappellera 2 h avant.'));
  };

  const priceLabel = (s: Service, pct = 0) => {
    const mode = priceModeOf(s);
    if (mode === 'devis') return t('Prix à la Maison');
    /* Le geste de la maison se DIT, dans la liste comme au récapitulatif —
       c'est ce qui donne envie de l'ajouter au rituel. */
    const geste = remiseGestePct(s, pricing, selected);
    if (geste >= 100) return t('Offert');
    if (geste > 0) {
      const francs = remiseGesteXof(s, pricing, selected);
      return `${prix(prixIci(s), currency)} · −${francs > 0 ? prix(francs, currency) : `${geste} %`}`;
    }
    /* Le prix affiché est LE SIEN — modèle + Juste Prix — pas celui du catalogue. */
    const amount = prix(prixApresRemisePct(personalPriceXof(s, pricing, tousServices, produits), pct), currency);
    return mode === 'variable' ? t('à partir de {montant}', { montant: amount }) : amount;
  };

  /* Total lisible : « Prix en salon » si tout est masqué, sinon montant (+ salon si mixte). */
  /* Un rituel à prix VARIABLE ne peut pas annoncer un total ferme : chaque ligne
     dit « à partir de », le total doit le dire aussi. */
  /* « A partir de » ne s'affiche QUE si le prix est reellement indetermine.
     Avant, tout tarif au lock etait dit variable — donc le resserrage, coeur du
     chiffre, s'annoncait « a partir de » alors que la caisse affichait un
     montant ferme. Les deux surfaces se contredisaient sur la meme prestation. */
  const anyVariable = chiffre.variable;
  const ditLeChiffre = (c: ReturnType<typeof chiffreDe>) => c.masque
    ? t('Prix à la Maison')
    : c.variable
      ? t('à partir de {montant}', { montant: prix(c.prix, currency) })
      : prix(c.prix, currency);
  const totalLabel = ditLeChiffre(chiffre);

  const payMethodName = PAY_METHODS.find((p) => p.k === pay)?.n ?? 'Mobile Money';

  /* ── LA PORTE SE FERME SUR UNE ÉCHÉANCE OUBLIÉE — 28 août 2026 ──────
     « Quand une cliente ne paie pas selon l'échéance, elle ne peut pas prendre
     RDV sur la plateforme. Les paiements aux dates respectées sont requis pour
     bénéficier du RDV suivant » (Yéman).

     C'est la contrepartie honnête du paiement en plusieurs fois : la Maison
     avance un service contre une promesse, et la promesse tenue ouvre la porte
     suivante. Sans cette règle, découper le paiement revenait à offrir le pack
     et espérer.

     ELLE SE FERME ICI, PAS AU COMPTOIR. Une cliente peut toujours venir,
     appeler, régler et repartir avec son rendez-vous — c'est Yéman qui tient
     le comptoir. L'écran cesse seulement de servir en libre accès celle qui
     doit ; il ne la chasse pas, et il lui dit exactement quoi faire. */
  /* LE JUGE UNIQUE DE L'ABONNÉE (20 octobre 2026) : la porte lit le relevé,
     toutes ses formules réunies, et non plus le premier contrat trouvé. Le
     retard se compte dès le lendemain de l'échéance ; la porte se ferme
     au-delà de la grâce de la Maison, comme avant. */
  const releveDeLaPorte = useReleve(clientId && clientId !== 'c-local' ? clientId : undefined);
  const verdictReservation = useMemo(() => {
    if (!releveDeLaPorte) return null;
    const enRetard = [...releveDeLaPorte.contrats, ...releveDeLaPorte.anciens]
      .find((c) => c.argent.retardJours > REGLES_DE_LA_MAISON.graceJours);
    if (!enRetard) return null;
    const n = enRetard.argent.retardJours;
    return {
      retardXof: enRetard.argent.enRetardXof,
      retardJours: n,
      dit: `Une échéance de votre formule attend depuis ${n} jours. Réglez-la et votre prochain rendez-vous se rouvre aussitôt.`,
    };
  }, [releveDeLaPorte]);

  if (verdictReservation) {
    const numero = (branch.phone ?? '').replace(/\D/g, '');
    return (
      <div className="mc-overlayscreen mc-slide">
        <div className="mc-flowhead">
          <div className="mc-flowhead__row">
            <span />
            <button className="mc-x" aria-label={t('Fermer')} onClick={onClose}>✕</button>
          </div>
          <div className="mc-flowhead__titles">
            <div>
              <div className="mc-micro-eyebrow">{t('Réserver')}</div>
              <h1 className="mc-flowhead__h1">{t('Une échéance vous attend.')}</h1>
            </div>
          </div>
        </div>
        <div className="mc-flowbody">
          <div className="cma-attente">
            <div className="cma-attente__tag">{t('Réservation suspendue')}</div>
            <p className="cma-attente__nom">{prix(verdictReservation.retardXof, currency)}</p>
            {/* La phrase vient de shared/echeancier (française) ; en anglais on
                la redit ici, avec le même nombre de jours. */}
            <p className="cma-attente__dit">
              {langue() === 'en'
                ? t('Une échéance de votre formule attend depuis {n} jours. Réglez-la et votre prochain rendez-vous se rouvre aussitôt.', { n: verdictReservation.retardJours })
                : verdictReservation.dit}
            </p>
            {numero && (
              <a
                className="cma-btn cma-btn--sm"
                href={`https://wa.me/${numero}?text=${encodeURIComponent(
                  `Bonjour, je souhaite régler ${fmtMoney(verdictReservation.retardXof, currency)} sur mon abonnement et reprendre rendez-vous.`)}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('Régler {montant}', { montant: prix(verdictReservation.retardXof, currency) })}
              </a>
            )}
            <p className="cma-note">
              {t('Vous pouvez aussi passer à la Maison : elle encaisse et rouvre votre rendez-vous sur-le-champ.')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mc-overlayscreen mc-slide">
      {/* -------- entête + progression -------- */}
      <div className="mc-flowhead">
        <div className="mc-flowhead__row">
          {vue < 6 ? (
            <button className="mc-linkback" onClick={back}>{vue === premierEcran ? t('← Annuler') : t('← Retour')}</button>
          ) : <span />}
          <button className="mc-x" aria-label={t('Fermer')} onClick={onClose}>✕</button>
        </div>
        {/* L'etape 1 n'est jamais atteinte et le quiz n'est pas toujours la :
            `rang` compte les ecrans REELLEMENT traverses, pour que la barre et
            le compteur disent la meme verite. */}
        <div className="mc-progress"><div style={{ width: `${(rang(vue) / total) * 100}%` }} /></div>
        <div className="mc-flowhead__titles">
          <div>
            <div className="mc-micro-eyebrow">{vue === EXPRESS ? t('Réserver · en trente secondes') : vue === QUIZ ? t('Réserver · une question pour vous') : t(EYEBROWS[vue])}</div>
            <h1 className="mc-flowhead__h1">{vue === EXPRESS ? t('Que fait-on ?') : vue === QUIZ ? t('Dites-nous, en deux gestes.') : t(TITLES[vue])}</h1>
          </div>
          <span className="mc-flowhead__count">{rang(vue)} / {total}</span>
        </div>
      </div>

      <div className="mc-scroll mc-flowbody">
        {/* LA FERMETURE ANNONCÉE (6 novembre 2026), avant le choix du jour. */}
        {vue < 6 && <FermetureAnnoncee />}
        {/* LA DERNIÈRE PLACE VIENT DE PARTIR (4 novembre 2026) : la base a
            refusé la remise, rien n'est parti. Elle choisit : le tarif de la
            Maison, ou un autre jour. Jamais un prix changé en silence. */}
        {placePartie && (
          <div className="mc-nontransmis" role="alert">
            {/* HORS DE LA PLAGE (18 décembre 2026) : la remise ne vaut pas à
                cette heure ; ce n'est pas la dernière place qui est partie. */}
            <b>{placePartie.horsDeLaPlage
              ? (placePartie.horsDeLaPlage.plage
                ? t('Votre remise vaut {plage} : choisissez l’une de ces heures, ou écrivez à la Maison.', { plage: placePartie.horsDeLaPlage.plage })
                : t('Votre remise ne vaut pas à cette heure : choisissez-en une autre, ou écrivez à la Maison.'))
              : t('La dernière place à −{pct} % vient de partir.', { pct: placePartie.pct })}</b>
            <span>
              {t('Au tarif de la Maison, votre rituel est à {montant}.', { montant: ditLeChiffre(chiffreDe(selected, null)) })}
              {placePartie.online?.confirmed ? ` ${t('Votre acompte est bien reçu.')}` : ''}
            </span>
            <button type="button" className="mc-cta mc-cta--copper" onClick={confirmerAuTarif} disabled={paying}>
              {t('Confirmer au tarif de la Maison')}
            </button>
            {!placePartie.online && (
              <button type="button" className="mc-textbtn" onClick={choisirUnAutreJour} disabled={paying}>
                {placePartie.horsDeLaPlage ? t('Choisir une autre heure') : t('Choisir un autre jour')}
              </button>
            )}
          </div>
        )}
        {luPhrase && (
          <div className="mc-phrase__lu" role="status">
            <div>{luPhrase.texte}</div>
            {luPhrase.doutes.map((x) => (
              <div key={x.mot} className="mc-phrase__doute">
                {t('« {mot} » : lequel ?', { mot: x.mot })}{' '}
                {x.ids.map((id) => {
                  const s = services.find((q) => q.id === id);
                  return s ? <button key={id} type="button" className="mc-textbtn" onClick={() => ajouteDuDoute(id)}>{s.name}</button> : null;
                })}
              </div>
            ))}
          </div>
        )}

        {/* POUR QUI ? — le sélecteur de tête (TEMPS 2). Ne paraît que si la
            Maison a validé des mineurs sur son compte : réserver pour Keli est
            un geste, pas un détour. */}
        {tetes.length > 0 && (vue === 0 || vue === EXPRESS) && (
          <div className="mc-pourqui">
            <span className="mc-pourqui__lb">{t('Pour')}</span>
            <button type="button" className={`mc-pourqui__chip ${!pourId ? 'is-on' : ''}`} onClick={() => { setPourId(''); if (vue === EXPRESS) choisisLesGestes([]); }}>
              {t('Moi')}
            </button>
            {tetes.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`mc-pourqui__chip ${pourId === t.id ? 'is-on' : ''}`}
                onClick={() => { setPourId(t.id); if (vue === EXPRESS) choisisLesGestes([]); }}
              >
                {prenomDUsage(t)}
              </button>
            ))}
          </div>
        )}

        {/* -------- −2 · en trente secondes : quoi, puis quand -------- */}
        {vue === EXPRESS && (
          <div className="mc-fade mc-express">
            <div className="mc-stack" style={{ gap: 8 }} role="group" aria-label={t('Que fait-on ?')}>
              {sesRituels.map((r, i) => laFormule(r.ids, i === 0 ? t('Comme la dernière fois') : t('Comme le {date}', { date: jourDuRituel(r.date) })))}
              {formulesExpress.map((ids, i) => (
                laFormule(ids, undefined, i === 0 ? t('La plus réservée à la Maison') : undefined)
              ))}
              <button type="button" className="mc-textbtn" style={{ justifySelf: 'start' }} onClick={composerMoiMeme}>{t('Composer moi-même →')}</button>
            </div>
            <PhraseDeLaCouronne onLire={lisLaPhrase} />

            {selected.length > 0 && (
              <>
                <div className="mc-sectionlabel" style={{ margin: '22px 0 10px' }}>{t('Les prochaines places')}</div>
                {totalSessions > 1 ? (
                  <button type="button" className="mc-cta mc-cta--outline" onClick={unAutreJour}>{t('Choisir les séances')}</button>
                ) : !occupesCharges ? (
                  <div className="mc-emptyline">{t('Les places se chargent…')}</div>
                ) : (
                  <div className="mc-places" role="group" aria-label={t('Les prochaines places')}>
                    {placesExpress.map(({ iso, place }) => {
                      const on = placeExpress?.iso === iso && placeExpress.heure === place.heure;
                      /* La place limitée se lit sur le moment (4 novembre 2026),
                         à SON heure (18 décembre 2026) : un mercredi à 10 h
                         reste au plein tarif, à 16 h il prend la remise. */
                      const duJour = laPlaceQuiCompte(iso, place.heure);
                      const decompte = duJour ? placesDit(duJour, iso) : null;
                      return (
                        <button key={`${iso}-${place.heure}`} type="button" className={`mc-place ${on ? 'is-on' : ''}${duJour ? ' is-offre' : ''}`} aria-pressed={on}
                          aria-label={duJour ? t('{jour} à {heure}, Places limitées, −{pct} %{decompte}', { jour: jourDit(iso), heure: place.heure, pct: duJour.discountPct ?? 0, decompte: decompte ? `, ${decompte}` : '' }) : undefined}
                          onClick={() => setPlaceExpress({ iso, heure: place.heure })}>
                          {jourDit(iso)} · {place.heure}
                          {duJour && <small className="mc-place__offre">−{duJour.discountPct ?? 0} %</small>}
                        </button>
                      );
                    })}
                    {placesExpress.length === 0 && <div className="mc-emptyline">{t('Aucune place libre ces quatre semaines.')}</div>}
                    <button type="button" className="mc-place mc-place--autre" onClick={unAutreJour}>{t('Un autre jour')}</button>
                  </div>
                )}
                {occupesCharges && totalSessions <= 1 && <HeuresDeCotonou />}
                {/* LE DÉCOMPTE DU JOUR CHOISI : « Places limitées · Remise : il
                    reste 2 places ». Il faut vite réserver, et elle le lit. */}
                {placeExpress && chiffre.place && placesDit(chiffre.place, placeExpress.iso) && (
                  <div className="mc-callegend mc-callegend--offre">
                    <span />{t('Places limitées · {decompte}', { decompte: placesDit(chiffre.place, placeExpress.iso) ?? '' })}
                  </div>
                )}
                {/* UNE HEURE HORS DE LA PLAGE, UN JOUR À PLACES (18 décembre
                    2026) : « Remise de 16 h à 18 h », et rien de plus. */}
                {(() => {
                  const ailleurs = placeExpress ? laRemiseEstAilleurs(placeExpress.iso, placeExpress.heure, heuresLibresDe(placeExpress.iso)) : null;
                  return ailleurs ? (
                    <div className="mc-callegend mc-callegend--offre">
                      <span />{ailleurs}
                    </div>
                  ) : null;
                })()}
                <div className="mc-multibar">
                  <div className="mc-multibar__info">
                    <span className="mc-multibar__count">{totalLabel}</span>
                    <span className="mc-multibar__meta">{fmtDuration(totalDuration)}</span>
                  </div>
                  <button className="mc-cta mc-cta--copper mc-multibar__cta" disabled={!placeExpress || paying} onClick={reserveLaPlace}>
                    {placeExpress
                      ? hasDeposit
                        ? t('Continuer · acompte')
                        : t('Réserver · {jour} à {heure}', { jour: jourDit(placeExpress.iso), heure: placeExpress.heure })
                      : t('Choisissez une place')}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* -------- 0 · l'envie · le quiz de la Maison --------
            LES MÊMES MOTS QU'AU MIROIR (shared/quiz.ts), dans l'adresse de
            l'application. Ce qui se propose au bout est une prestation RÉELLE du
            catalogue, à SON prix — jamais un rituel inventé pour la circonstance.
            Deux questions, contournables d'un mot. */}
        {/* SANS ÉCRAN EXPRESS (une nouvelle venue, aucune formule rapide), la
            phrase se tape sur le premier écran, quiz ou ateliers. */}
        {!expressDispo && vue === premierEcran && <PhraseDeLaCouronne onLire={lisLaPhrase} enTete />}
        {vue === QUIZ && (
          <div className="mc-fade">
            <div className="mc-quizintro">
              <span>{t('Deux réponses, et votre prochaine couronne s’écrit déjà.')}</span>
              <button
                className="mc-quizother"
                onClick={() => { setVariante((v) => v + 1); setEnvie(null); setElan(null); }}
              >
                {t('↻ Autres questions')}
              </button>
            </div>

            {/* Les mots du quiz viennent de shared/quiz (un petit jeu fixe) :
                traduits à l'affichage, jamais dans le module partagé. */}
            <QuizRow label={t(pool.q1.vous)} opts={pool.q1opts} value={envie} onPick={(k) => declareEnvie(k as EnvieKey)} />
            <QuizRow label={t(pool.q2.vous)} opts={pool.q2opts} value={elan} onPick={(k) => setElan(k as ElanKey)} />

            {envie && elan && (
              <div className="mc-quizreco mc-rise">
                <div className="mc-quizreco__eyebrow">
                  {client?.name ? t('Pour vous, {prenom}', { prenom: prenomDUsage(client) }) : t('Pour vous')}
                </div>
                {recoSvc && motEnvie ? (
                  <>
                    <div className="mc-quizreco__name">{recoSvc.name}</div>
                    <div className="mc-quizreco__line">{t(motEnvie.line.vous)}</div>
                    <div className="mc-quizreco__meta">
                      {priceLabel(recoSvc)} · {fmtDuration(personalDurationMin(recoSvc, pricing))}
                      {/* « Votre tarif » ne se dit QUE si son prix diffère vraiment
                          du catalogue — sinon c'est une flatterie, et la Maison
                          n'en fait pas. */}
                      {priceModeOf(recoSvc) !== 'devis' && personalPriceXof(recoSvc, pricing, tousServices, produits) !== recoSvc.priceXof
                        ? t(' · votre tarif')
                        : ''}
                    </div>
                    <button className="mc-cta mc-cta--copper" onClick={prendreReco}>{t('Réserver ce rituel')}</button>
                    <button className="mc-textbtn" onClick={() => setStep(0)}>{t('Voir toutes les prestations →')}</button>
                  </>
                ) : (
                  /* Envie entendue, rien à proposer en face : on le dit, et on
                     ouvre le catalogue. Une envie sans rituel désigné ne justifie
                     pas d'inventer une recommandation. */
                  <>
                    <div className="mc-quizreco__line">
                      {t('Votre envie est notée, la maison la lira avant votre venue. Parcourez ses rituels : nous ferons le reste au fauteuil.')}
                    </div>
                    <button className="mc-cta mc-cta--indigo" onClick={() => setStep(0)}>{t('Voir les rituels')}</button>
                  </>
                )}
              </div>
            )}

            {!(envie && elan) && (
              <button className="mc-textbtn mc-quizskip" onClick={() => setStep(0)}>
                {t('Je sais déjà ce que je veux →')}
              </button>
            )}
          </div>
        )}

        {/* -------- 1 · votre rituel · l'accordéon des ateliers -------- */}
        {vue === 0 && (
          bookableCats.length > 0 ? (
            <div className="mc-fade">
              {/* LA RÈGLE SE NOMME, ICI AUSSI. Un catalogue qui rétrécit sans
                  un mot ne se comprend pas, et ne se corrige jamais. */}
              {verdictKids === 'oui' && misesDeCote > 0 && (
                <div className="mc-kidsporte">
                  <span>
                    {toutLeCatalogue
                      ? t('Toute la carte de la Maison est ouverte.')
                      : ageServie !== undefined
                        ? t('Vous voyez la carte MND Kids, pour les têtes de {age} ans.', { age: ageServie })
                        : t('Vous voyez la carte MND Kids.')}
                  </span>
                  <button type="button" onClick={() => setToutLeCatalogue((v) => !v)}>
                    {toutLeCatalogue ? t('Revenir à MND Kids') : t('Voir toute la carte')}
                  </button>
                </div>
              )}
              {/* LA QUESTION DU CHEVEU, UNE FOIS (7 décembre 2026) : la Maison
                  ne sait pas encore si cette tête porte des locks. Deux mots, et
                  la carte se range d'elle-même. */}
              {verdictCheveuServie === 'inconnu' && (
                <div className="mc-kidsporte">
                  <span>{beneficiaire ? t('{prenom} porte-t-elle des locks ?', { prenom: prenomDUsage(beneficiaire) }) : t('Portez-vous des locks ?')}</span>
                  <span style={{ display: 'flex', gap: 6 }}>
                    <button type="button" onClick={() => ditSaCouronne('locks')}>{t('Oui, des locks')}</button>
                    <button type="button" onClick={() => ditSaCouronne('libre')}>{t('Non, cheveu libre')}</button>
                  </span>
                </div>
              )}
              {/* LE CHEVEU LIBRE SE NOMME, LUI AUSSI : l'Atelier des locks est de
                  côté, et la carte entière s'ouvre d'un mot. */}
              {verdictCheveuServie === 'libre' && misesDeCoteCheveu > 0 && (
                <div className="mc-kidsporte">
                  <span>
                    {toutLeCatalogue
                      ? t('Toute la carte de la Maison est ouverte.')
                      : t('Vous voyez la carte du cheveu libre, sans les soins des locks.')}
                  </span>
                  <button type="button" onClick={() => setToutLeCatalogue((v) => !v)}>
                    {toutLeCatalogue ? t('Revenir au cheveu libre') : t('Voir toute la carte')}
                  </button>
                </div>
              )}
              <div className="mc-acclist">
                {/* LES MONDES SE DISENT (12 août) : un intertitre quand on passe
                    de l'Atelier au plateau, puis au Studio. */}
                {bookableCats.map((c, ci) => {
                  const monde = mondeDeCat(c, tousCats);
                  const prec = ci > 0 ? mondeDeCat(bookableCats[ci - 1], tousCats) : null;
                  const ouvert = catId === c.id;
                  const svcs = servicesDe(c.id);
                  /* CE QU'ON Y A PRIS, dit sur la ligne même de l'atelier — c'est
                     ce qui autorise le pli à se refermer sans rien perdre. Les
                     prestations à prix de salon ne s'additionnent pas. */
                  const prisIci = svcs.filter((s) => selectedIds.includes(s.id));
                  const sommeIci = prisIci
                    .filter((s) => !s.hidePrice)
                    .reduce((n, s) => n + prixIci(s), 0);
                  const montres = ouvert && !voirTout && svcs.length > 10 ? svcs.slice(0, 8) : svcs;
                  return (
                    <Fragment key={c.id}>
                      {(ci === 0 || monde !== prec) && (
                        <div className="mc-mondelabel">{t(mondeLabel(monde))}</div>
                      )}
                      <div className={`mc-acc ${ouvert ? 'is-open' : ''}`}>
                        <button
                          type="button"
                          className="mc-acc__head"
                          aria-expanded={ouvert}
                          onClick={() => {
                            /* Section unique : ouvrir referme le précédent, et
                               retoucher la même ligne replie tout. */
                            setCatId(ouvert ? null : c.id);
                            setVoirTout(false);
                          }}
                        >
                          <span className="mc-acc__id">
                            <span className="mc-acc__fon">{c.fon}</span>
                            <span className="mc-acc__sub">{c.label}</span>
                          </span>
                          {prisIci.length > 0 && (
                            <span className="mc-acc__count">
                              {prisIci.length} · {sommeIci > 0 ? prix(sommeIci, currency) : t('à la Maison')}
                            </span>
                          )}
                          <span className="mc-acc__chev" aria-hidden="true">›</span>
                        </button>

                        {ouvert && (
                          <div className="mc-acc__body">
                            {montres.map((s) => {
                              const on = selectedIds.includes(s.id);
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  className={`mc-presta ${on ? 'is-on' : ''}`}
                                  aria-pressed={on}
                                  onClick={() => toggleService(s.id)}
                                >
                                  <span className="mc-presta__box" aria-hidden="true" />
                                  <span className="mc-presta__body">
                                    <span className="mc-presta__name">{nomEtEnClair(s.name, s.enClair)}</span>
                                    {/* LA MAÎTRESSE NE SE DIT PAS ICI — décision du
                                        10 août : les mains sont l'affaire de la
                                        maison, la cliente choisit un rituel. La
                                        description tient sur UNE ligne (~20 % du
                                        texte est lu) — le poème vit ailleurs. */}
                                    <span className="mc-presta__meta">
                                      {priceLabel(s)} · {fmtDuration(s.durationMin)}
                                    </span>
                                    {s.description && (
                                      <span className="mc-presta__meta mc-presta__desc">{s.description}</span>
                                    )}
                                    {s.sessions > 1 && (
                                      <span className="mc-pillseal">{t('Série · {n} séances · prix unique', { n: s.sessions })}</span>
                                    )}
                                    {s.fenetreApresVenue && (
                                      <span className="mc-presta__meta">
                                        {t('Disponible entre {de} et {a} semaines après votre dernière venue', { de: s.fenetreApresVenue.deSemaines, a: s.fenetreApresVenue.aSemaines })}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                            {/* Une poignée à la fois : au-delà de dix, huit d'abord —
                                celles déjà choisies hors de la coupe restent comptées
                                sur la ligne de l'atelier comme au panier. */}
                            {!voirTout && svcs.length > 10 && (
                              <button
                                type="button"
                                className="mc-textbtn mc-acc__more"
                                onClick={() => setVoirTout(true)}
                              >
                                {t('Voir les {n} autres prestations →', { n: svcs.length - 8 })}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </Fragment>
                  );
                })}
              </div>

              {/* LE PANIER COLLANT : total, compte et durée sous les yeux, et
                  « Continuer » en zone du pouce. Vide, il dit le geste qui
                  manque plutôt qu'un zéro. */}
              <div className={`mc-multibar ${selectedIds.length ? '' : 'mc-multibar--empty'}`}>
                <div className="mc-multibar__info">
                  <span className="mc-multibar__count">
                    {selectedIds.length ? totalLabel : t('Aucune prestation choisie')}
                  </span>
                  <span className="mc-multibar__meta">
                    {selectedIds.length
                      ? prestationsEtDuree(selectedIds.length, fmtDuration(totalDuration))
                      : t('Ouvrez un atelier pour commencer')}
                  </span>
                </div>
                <button
                  className="mc-cta mc-cta--copper mc-multibar__cta"
                  disabled={selectedIds.length === 0}
                  onClick={() => { setSessionDates([]); setSelIso(null); setTime(null); setMonthIdx(0); setStep(3); }}
                >
                  {t('Continuer')}
                </button>
              </div>
            </div>
          ) : (
            <div className="mc-emptyzone">
              <div className="mc-emptyzone__glyph">✦</div>
              <div className="mc-emptyzone__t">{t('L’offre se prépare.')}</div>
              <div className="mc-emptyzone__s">
                {t('La maison compose en ce moment ses rituels. Revenez très bientôt, votre couronne sera reçue comme il se doit.')}
              </div>
              <button className="mc-cta mc-cta--outline" style={{ marginTop: 22 }} onClick={onClose}>
                {t('Revenir à l’accueil')}
              </button>
            </div>
          )
        )}

        {/* -------- 2 · orphelin — les prestations vivent dans l'accordéon -------- */}

        {/* -------- 3 · le moment -------- */}
        {vue === 3 && selected.length > 0 && (
          <div className="mc-fade">
            {/* LE RITUEL SE RELIT EN ENTIER AVANT SON MOMENT (maquette écran 2,
                validée le 15 août) : le récapitulatif n'a plus d'écran à lui —
                il ouvre celui-ci. Elle relit ce qu'elle a composé, avec son
                total, AVANT de choisir son jour ; le parcours tient en trois
                temps — votre rituel · le moment · la confirmation. */}
            <div className="mc-recapcard mc-recapcard--tete">
              <div className="mc-micro-eyebrow mc-recapcard__et">{t('Votre rituel')}</div>
              {selected.map((s) => {
                /* LA LIGNE DIT SA REMISE (4 novembre 2026) : à −15 % avec
                   « place limitée », ou « sans remise » quand le rituel en
                   porte une qui ne la touche pas (le Rituel Sówà™). */
                const pct = pctDe(s);
                const enPlace = chiffre.retenue === 'place' && pct > 0;
                const sansRemiseIci = gesteSansRemise(s) && chiffre.retenue !== 'aucune' && chiffre.retenue !== 'geste';
                return (
                  <div key={s.id} className="mc-recapcard__svcline">
                    <div>
                      <div className="mc-recapcard__svcname">{nomEtEnClair(s.name, s.enClair)}</div>
                      <div className="mc-recapcard__svcsub">
                        {fmtDuration(s.durationMin)}
                        {enPlace ? ` · ${t('place limitée')}` : ''}
                        {sansRemiseIci ? ` · ${t('sans remise')}` : ''}
                        {majore && estUneReprise(s) ? ` · ${t('repousse de plus de {n} semaines', { n: SEMAINES_AVANT_LA_MAJORATION })}` : ''}
                      </div>
                    </div>
                    <div className="mc-recapcard__svcprice">{majore && estUneReprise(s) && pct === 0 && prixIci(s) > 0 ? prix(prixIci(s) + repousseXof, currency) : priceLabel(s, pct)}</div>
                  </div>
                );
              })}
              {chiffre.retenue === 'offre' && knownTotal > 0 && (
                <div className="mc-recapcard__deal">
                  {offerLabel ?? t('Offre de saison')} · −{chiffre.pctOffre} % <s>{prix(knownTotal, currency)}</s>
                </div>
              )}
              {/* UNE SEULE REMISE SE DIT (4 novembre 2026) : la carte d'offre
                  touchée ne s'ajoute pas à la remise famille ni au geste de la
                  Maison, et la cliente le lit avant de réserver. */}
              {discountPct > 0 && (chiffre.retenue === 'famille' || chiffre.retenue === 'geste') && (
                <div className="mc-recapcard__meta">
                  {t('{offre} ne s’ajoute pas : une seule remise par rituel.', { offre: offerLabel ?? t('L’offre de saison') })}
                </div>
              )}
              {/* LA PLACE LIMITÉE SE LIT (4 novembre 2026) : son nom, son taux,
                  ce qu'elle retire, et le plein barré. */}
              {chiffre.retenue === 'place' && chiffre.place && knownTotal > 0 && (
                <div className="mc-recapcard__deal mc-recapcard__deal--jour">
                  {t('Places limitées · −{pct} % · −{montant}', { pct: chiffre.place.discountPct ?? 0, montant: prix(chiffre.remisePlace, currency) })}
                  {' '}<s>{prix(knownTotal, currency)}</s>
                </div>
              )}
              {/* LE PRIX FAMILLE SE LIT (14 août) : la remise du compte, dite
                  avec son taux et ses francs — hors forfaits, déjà réduits. */}
              {famRemiseXof > 0 && (
                <div className="mc-recapcard__deal">
                  {famForfaitXof > 0
                    ? t('Remise famille · −{pct} % (hors forfaits) · −{montant}', { pct: famPct, montant: prix(famRemiseXof, currency) })
                    : t('Remise famille · −{pct} % · −{montant}', { pct: famPct, montant: prix(famRemiseXof, currency) })}
                </div>
              )}
              <div className="mc-hairline" />
              <div className="mc-recapcard__total">
                <span>{anyHidden && !allHidden ? t('Total connu') : t('Total')}</span>
                <span>{totalLabel}</span>
              </div>
              <div className="mc-recapcard__meta">
                {/* LA MAISON ATTRIBUE, LA CLIENTE NE CHOISIT PAS (Yéman, 29
                    septembre) : on ne lui annonce donc pas un nom qui pourrait
                    changer au planning du jour. */}
                {prestationsEtDuree(selected.length, fmtDuration(totalDuration))}
              </div>
              {(personalized && pricing.band && cible?.lockCount) || pricing.longueur ? (
                /* Une phrase qui dit D'OÙ viennent ces prix — locks et longueur
                   de fiche (11 août) : personnaliser en silence, c'est laisser
                   la cliente croire à une erreur quand le tarif diffère. La
                   couronne décrite est celle de la TÊTE servie (12 août). */
                <div className="mc-recapcard__meta" style={{ color: 'var(--copper-700, #7C4C2C)' }}>
                  {beneficiaire ? t('Ses prix, établis pour la couronne de {nom}', { nom: beneficiaire.name }) : t('Vos prix, établis pour votre couronne')}
                  {/* Le calibre et sa fourchette, jamais le compte exact (16 octobre 2026). */}
                  {personalized && pricing.band && cible?.lockCount ? t(' {calibre} ({fourchette})', { calibre: pricing.band.name?.trim() ?? '', fourchette: fourchetteDuModele(pricing.band, bands) }) : ''}
                  {/* Les trois longueurs viennent de shared/catalog : traduites ici. */}
                  {pricing.longueur ? t(' · longueur {longueur}', { longueur: t(longueurLabel(pricing.longueur)) }) : ''}.
                </div>
              ) : null}
              {anyHidden && !allHidden && (
                <div className="mc-recapcard__meta">{t('Une prestation se règle à la Maison.')}</div>
              )}
              <div className="mc-recapcard__meta">Maison · {branch.name}</div>
            </div>

            {totalSessions > 1 && (
              <div className="mc-sessionhead">
                <div className="mc-sessionhead__row">
                  <span className="mc-sessionhead__k">{t('Séance {n} sur {total}', { n: sessionDates.length + 1, total: totalSessions })}</span>
                  <span className="mc-sessionhead__steps" aria-hidden="true">
                    {Array.from({ length: totalSessions }, (_, i) => (
                      <i key={i} className={i < sessionDates.length ? 'is-done' : i === sessionDates.length ? 'is-now' : ''} />
                    ))}
                  </span>
                </div>
                <span className="mc-sessionhead__s">{t('Choisissez la date et l’heure de cette séance.')}</span>
                {sessionDates.length > 0 && (
                  <div className="mc-sessionchips">
                    {sessionDates.map((sd, i) => (
                      <button
                        key={i}
                        className="mc-sessionchip mc-sessionchip--btn"
                        aria-label={t('Reprendre la séance {n}, {jour} à {heure}', { n: i + 1, jour: jourDit(sd.iso), heure: sd.time })}
                        onClick={() => {
                          setSessionDates((prev) => prev.filter((_, k) => k !== i));
                          setSelIso(null);
                          setTime(null);
                        }}
                      >
                        S{i + 1} · {jourDit(sd.iso)} · {sd.time}
                        <span className="mc-sessionchip__x" aria-hidden="true">✕</span>
                      </button>
                    ))}
                  </div>
                )}
                {sessionDates.length > 0 && (
                  <span className="mc-sessionhead__hint">{t('Touchez une séance pour la reprendre.')}</span>
                )}
                <span className="mc-sessionhead__note">
                  {hasDeposit
                    ? t('La prestation est réglée une fois, les séances suivantes sont incluses · acompte sur la 1ʳᵉ.')
                    : t('La prestation est réglée une fois, les séances suivantes sont incluses.')}
                </span>
              </div>
            )}
            {/* LA DENSITÉ DE SA COURONNE, dite par elle — le calendrier a besoin
                de savoir combien d'heures réserver, et des Nano ne se resserrent
                pas dans le temps d'une Jumbo. Sa réponse règle la DURÉE du
                créneau ; le prix, lui, attend le comptage de la Maison. */}
            {besoinDensite && (
              <div className="mc-pourqui" style={{ paddingTop: 22, paddingBottom: 18 }}>
                <span className="mc-pourqui__lb" style={{ width: '100%' }}>
                  {t('Vos locks, pour réserver le bon nombre d’heures')}
                </span>
                {bandesDensite.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`mc-pourqui__chip ${bandeDeclaree?.id === b.id ? 'is-on' : ''}`}
                    onClick={() => declarerDensite(b)}
                  >
                    {b.name}
                    <span style={{ display: 'block', fontFamily: 'var(--font-sans)', fontSize: 10.5, opacity: 0.75 }}>
                      {bandRange(b, bandesDensite)}
                    </span>
                  </button>
                ))}
                <span className="mnd-muted" style={{ width: '100%', fontSize: 11.5, lineHeight: 1.5 }}>
                  {t('Au plus près, la Maison comptera précisément au fauteuil.')}
                  {bandeDeclaree ? ` ${t('Durée prévue : {duree}.', { duree: fmtDuration(totalDuration) })}` : ''}
                </span>
              </div>
            )}
            {/* DEPUIS QUAND ? (23 décembre 2026) : les mêmes questions que sur
                /reserver/, en pastilles comme la densité ; le détox se propose
                d'un toucher ; la repousse monte le prix de la reprise. */}
            {(questionsDuTemps.lavage || questionsDuTemps.reprise) && (
              <div className="mc-pourqui mc-depuis-quand" style={{ paddingTop: 22, paddingBottom: 18 }}>
                <span className="mc-pourqui__lb" style={{ width: '100%' }}>{t('Depuis quand ?')}</span>
                {questionsDuTemps.lavage && (
                  <>
                    <span className="mc-depuis-quand__q">{t('Votre dernier lavage')}</span>
                    <div className="mc-depuis-quand__choix" role="group">
                      {CHOIX_DU_LAVAGE.map(([v, lib]) => (
                        <button key={v} type="button" className={`mc-pourqui__chip ${depuisQuand.lavage === v ? 'is-on' : ''}`} aria-pressed={depuisQuand.lavage === v} onClick={() => setDepuisQuand((d) => ({ ...d, lavage: v }))}>{t(lib)}</button>
                      ))}
                    </div>
                    <span className="mc-depuis-quand__q">{t('Des résidus dans vos locks ?')}</span>
                    <div className="mc-depuis-quand__choix" role="group">
                      {CHOIX_DES_RESIDUS.map(([v, lib]) => (
                        <button key={v} type="button" className={`mc-pourqui__chip ${depuisQuand.residus === v ? 'is-on' : ''}`} aria-pressed={depuisQuand.residus === v} onClick={() => setDepuisQuand((d) => ({ ...d, residus: v }))}>{t(lib)}</button>
                      ))}
                    </div>
                    {conseilleLeDetox && leDetox && (
                      <div className="mc-conseil" role="note">
                        <b>{t('Un détox d’abord')}</b>
                        <small>{t('Plus de {n} semaines sans lavage, ou des résidus : la Maison purifie avant de laver.', { n: SEMAINES_AVANT_LE_DETOX })}</small>
                        {detoxPris
                          ? <small>{t('Détox ajouté à votre venue')} · <button type="button" className="mc-conseil__lien" onClick={() => toggleService(leDetox.id)}>{t('retirer')}</button></small>
                          : <button type="button" className="mc-pourqui__chip is-on" onClick={() => toggleService(leDetox.id)}>{prixIci(leDetox) > 0 ? t('Ajouter {nom} · {prix}', { nom: leDetox.name, prix: prix(prixIci(leDetox), currency) }) : t('Ajouter {nom}', { nom: leDetox.name })}</button>}
                      </div>
                    )}
                    {conseilleLeDetox && !leDetox && <span className="mc-recapcard__meta" style={{ width: '100%' }}>{t('Un détox est conseillé : la Maison vous le proposera au fauteuil.')}</span>}
                  </>
                )}
                {questionsDuTemps.reprise && (
                  <>
                    <span className="mc-depuis-quand__q">{t('Votre dernière reprise de racines')}</span>
                    <div className="mc-depuis-quand__choix" role="group">
                      {CHOIX_DE_LA_REPRISE.map(([v, lib]) => (
                        <button key={v} type="button" className={`mc-pourqui__chip ${depuisQuand.reprise === v ? 'is-on' : ''}`} aria-pressed={depuisQuand.reprise === v} onClick={() => setDepuisQuand((d) => ({ ...d, reprise: v }))}>{t(lib)}</button>
                      ))}
                    </div>
                    {majore && <span className="mc-depuis-quand__avis">{t('Plus de {n} semaines de repousse : la reprise demande plus de travail, {montant} de plus.', { n: SEMAINES_AVANT_LA_MAJORATION, montant: prix(repousseXof, currency) })}</span>}
                    {depuisQuand.reprise === 'ne-sait-plus' && <span className="mc-recapcard__meta" style={{ width: '100%' }}>{t('La Maison regarde vos racines au fauteuil : au-delà de {n} semaines de repousse, la reprise coûte {montant} de plus.', { n: SEMAINES_AVANT_LA_MAJORATION, montant: prix(repousseXof, currency) })}</span>}
                  </>
                )}
                {!leTempsRepondu && <span className="mc-recapcard__meta" style={{ width: '100%' }}>{t('Répondez, et les jours libres s’affichent.')}</span>}
              </div>
            )}
            {leTempsRepondu && (<>
            <div className="mc-micro-eyebrow mc-stepkicker">{t('Le jour')}</div>
            <div className="mc-calnav">
              <button onClick={() => setMonthIdx(Math.max(0, monthIdx - 1))} disabled={monthIdx === 0}>‹</button>
              <span>{moisDit(month.y, month.m)}</span>
              <button onClick={() => setMonthIdx(Math.min(months.length - 1, monthIdx + 1))} disabled={monthIdx === months.length - 1}>›</button>
            </div>
            <div className="mc-calgrid mc-calgrid--dows">
              {lettresDesJours().map((d, i) => <div key={i}>{d}</div>)}
            </div>
            <div className="mc-calgrid">
              {calCells.map((c) => {
                if (c.day === null) return <span key={c.key} />;
                /* LES JOURS QUI ONT DES PLACES, EN CUIVRE, « −15 % » (4 novembre
                   2026, maquette « Places limitées ») : seulement les jours où
                   la place vaudrait pour CE rituel. Pour une série, le jour de
                   la première séance seul compte (elle porte le prix) : les
                   suivantes ne se marquent pas. Une place bornée en heures
                   (18 décembre 2026) ne marque que le jour où une heure
                   libre tombe dans sa plage. */
                const duJour = c.free && (totalSessions === 1 || sessionDates.length === 0) ? laPlaceQuiCompte(c.iso, c.heures) : null;
                const decompte = duJour && c.iso ? placesDit(duJour, c.iso) : null;
                return (
                  <button
                    key={c.key}
                    className={`mc-calday ${c.iso === selIso ? 'is-sel' : ''} ${c.free ? 'is-free' : 'is-off'}${duJour ? ' is-offre' : ''}`}
                    aria-label={duJour ? t('{jour}, Places limitées, −{pct} %{decompte}', { jour: jourDit(c.iso!), pct: duJour.discountPct ?? 0, decompte: decompte ? `, ${decompte}` : '' }) : undefined}
                    onClick={() => {
                      if (!c.free) { toast(t('Aucune disponibilité ce jour.')); return; }
                      setSelIso(c.iso!); setTime(null);
                    }}
                  >
                    {c.day}
                    {duJour && <small className="mc-calday__offre">−{duJour.discountPct ?? 0} %</small>}
                    {c.free && c.iso !== selIso && !duJour && <i />}
                  </button>
                );
              })}
            </div>
            <div className="mc-callegend">
              <span />{t('Jours avec créneaux libres · {duree}', { duree: fmtDuration(totalDuration) })}
            </div>
            {(() => {
              const enCuivre = calCells.map((c) => (c.free && c.iso ? laPlaceQuiCompte(c.iso, c.heures) : null)).find(Boolean);
              /* LA PLAGE SE DIT AVEC LE CUIVRE (18 décembre 2026) : le jour
                 en cuivre ne vaut pas à toute heure. */
              const plage = enCuivre ? laPlageDite(enCuivre) : '';
              return enCuivre ? (
                <div className="mc-callegend mc-callegend--offre">
                  <span />{plage
                    ? t('En cuivre : Places limitées, −{pct} % sur les shampoings, lavages et soins, {plage}.', { pct: enCuivre.discountPct ?? 0, plage })
                    : t('En cuivre : Places limitées, −{pct} % sur les shampoings, lavages et soins.', { pct: enCuivre.discountPct ?? 0 })}
                </div>
              ) : null;
            })()}
            <PrevenezMoi actif={totalSessions === 1 && occupesCharges} cellules={calCells} pour={beneficiaire ? null : clientId} branchId={branch.id} serviceIds={selectedIds} dureeMin={totalDuration} lourde={teteDeLaCible} />

            {selIso && (
              <div className="mc-fade">
                <div className="mc-micro-eyebrow mc-stepkicker">{t('L’heure · {jour}', { jour: jourDit(selIso) })}</div>
                {/* LE DÉCOMPTE DU JOUR CHOISI (4 novembre 2026) : « Places
                    limitées · Remise : il reste une place ». */}
                {(totalSessions === 1 || sessionDates.length === 0 || sessionDates[0]?.iso === selIso) && (() => {
                  const o = laPlaceQuiCompte(selIso, dayTimes);
                  const decompte = o ? placesDit(o, selIso) : null;
                  return decompte ? (
                    <div className="mc-callegend mc-callegend--offre" style={{ margin: '0 0 10px' }}>
                      <span />{t('Places limitées · {decompte}', { decompte })}
                    </div>
                  ) : null;
                })()}
                <div className="mc-stack">
                  {dayTimes.map((h) => {
                    const choisi = time === h && sessionDates.some((sd) => sd.iso === selIso && sd.time === h);
                    /* LA REMISE SE LIT SUR L'HEURE (18 décembre 2026) : seules
                       les heures de la plage disent « −15 % », et seulement
                       pour la séance qui porte le prix. Une offre sans plage
                       vaut toute la journée : ses heures restent comme avant. */
                    const aLaRemise = totalSessions === 1 || sessionDates.length === 0 ? laPlaceQuiCompte(selIso, h) : null;
                    const remiseDeLHeure = aLaRemise && porteSurLHeureDeLaVenue(aLaRemise) ? aLaRemise : null;
                    return (
                      <button
                        key={h}
                        className={`mc-slotcard ${choisi ? 'is-sel' : ''}`}
                        aria-pressed={choisi}
                        onClick={() => {
                          if (!selIso) return;
                          /* ON NE QUITTE PLUS L'ÉCRAN EN CHOISISSANT SON HEURE
                             (maquette écran 2) : un second toucher CORRIGE la
                             dernière séance au lieu d'en empiler une de trop. */
                          const choix = { iso: selIso, time: h };
                          const next = sessionDates.length >= totalSessions
                            ? [...sessionDates.slice(0, totalSessions - 1), choix]
                            : [...sessionDates, choix];
                          setSessionDates(next);
                          setTime(h);
                          if (next.length < totalSessions) {
                            setSelIso(null); setTime(null); setMonthIdx(0);
                          }
                        }}
                      >
                        <div>
                          <div className="mc-slotcard__time">{h}</div>
                          <div className="mc-slotcard__who">{fmtDuration(totalDuration)}</div>
                        </div>
                        <span className="mc-slotcard__free">{choisi ? t('Votre heure') : t('Libre')}{remiseDeLHeure ? ` · −${remiseDeLHeure.discountPct ?? 0} %` : ''}</span>
                      </button>
                    );
                  })}
                  {dayTimes.length === 0 && <div className="mc-emptyline">{t('Plus de créneau ce jour, choisissez un autre jour.')}</div>}
                </div>
                {/* UNE HEURE HORS DE LA PLAGE, UN JOUR À PLACES (18 décembre
                    2026) : « Remise de 16 h à 18 h », et rien de plus. */}
                {(() => {
                  const ailleurs = sessionDates[0]?.iso === selIso ? laRemiseEstAilleurs(selIso, sessionDates[0]?.time, dayTimes) : null;
                  return ailleurs ? (
                    <div className="mc-callegend mc-callegend--offre" style={{ margin: '10px 0 0' }}>
                      <span />{ailleurs}
                    </div>
                  ) : null;
                })()}
                {dayTimes.length > 0 && <HeuresDeCotonou />}
              </div>
            )}

            </>)}

            {/* LES QUATRE TEMPS de la venue — ils vivaient sur l'écran du
                récapitulatif ; ils se lisent maintenant une fois le moment
                posé, juste avant de sceller. */}
            {momentComplet && (
              <div className="mc-fade">
                {/* Les quatre temps viennent de ./lib, traduits à l'affichage. */}
                <div className="mc-sectionlabel">{t('Les quatre temps')}</div>
                {QUATRE_TEMPS.map((q) => (
                  <div key={q.no} className="mc-temps">
                    <span className="mc-temps__no">{q.no}</span>
                    <div>
                      <div className="mc-temps__n">{t(q.n)}</div>
                      <div className="mc-temps__g">{t(q.g)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* LE PANIER SUIT LA CLIENTE (maquette écran 4) : au moment aussi,
                total et durée restent sous les yeux — le prix découvert tard
                fait fuir, le prix qui accompagne rassure. Il porte désormais LE
                GESTE : le moment choisi s'y inscrit, et le bouton scelle. */}
            <div className="mc-multibar">
              <div className="mc-multibar__info">
                <span className="mc-multibar__count">{totalLabel}</span>
                <span className="mc-multibar__meta">
                  {momentComplet && dernierMoment
                    ? `${jourDit(dernierMoment.iso)} · ${dernierMoment.time} · ${fmtDuration(totalDuration)}`
                    : !leTempsRepondu
                      ? t('Répondez, et les jours libres s’affichent.')
                      : totalSessions > 1
                        ? t('Séance {n} sur {total}, choisissez son moment', { n: sessionDates.length + 1, total: totalSessions })
                        : t('Choisissez le jour, puis l’heure')}
                </span>
              </div>
              <button
                className="mc-cta mc-cta--copper mc-multibar__cta"
                disabled={!momentComplet || paying || !leTempsRepondu}
                onClick={() => (hasDeposit ? setStep(5) : settle())}
              >
                {hasDeposit ? t('Continuer · acompte') : t('Réserver')}
              </button>
            </div>
          </div>
        )}

        {/* -------- 4 · orphelin — le récapitulatif ouvre l'écran du moment -------- */}

        {/* -------- 5 · acompte (taux de la Maison) --------
            DIRE VRAI, dans les deux voies. Rails KkiaPay branchés : la cliente
            paie POUR DE BON, et l'acompte n'est réputé reçu qu'après vérification
            serveur. Rails éteints (pas de clé publique au build) : elle envoie
            elle-même son Mobile Money et l'annonce, le salon vérifie avant de
            créditer. L'écran d'origine, lui, SIMULAIT un paiement (« paiement
            sécurisé », fausse demande poussée au téléphone) : trahison de
            confiance assurée au premier passage en salon. Ne jamais le remettre —
            un écran de paiement ne s'affiche que s'il débite vraiment. */}
        {vue === 5 && selected.length > 0 && (
          <div className="mc-fade">
            <div className="mc-depositcard">
              <div className="mc-depositcard__label">{depositPct !== null && depositPct >= 100 ? t('Prestation à régler d’avance') : t('Acompte à envoyer')}</div>
              <div className="mc-depositcard__amount">{allHidden ? t('À la Maison') : prix(deposit, currency)}</div>
              <div className="mc-depositcard__sub">
                {allHidden
                  ? t('Acompte réglé à la Maison')
                  : depositPct !== null && depositPct >= 100
                    ? t('Montant intégral de la prestation')
                    : `${depositPct !== null
                      ? t('{pct} % de {montant}', { pct: depositPct, montant: prix(depositBase, currency) })
                      : t('Acompte des prestations concernées')} · ${anyHidden ? t('reste à la Maison') : t('solde à la Maison')}`}
              </div>
              {/* L'ACOMPTE DIT SON POURQUOI (maquette écran 4) : sans cette
                  ligne, le prélèvement se lit comme un péage. Une promesse,
                  pas une caution. */}
              {!allHidden && !(depositPct !== null && depositPct >= 100) && (
                <div className="mc-depositcard__why">{t('Il tient votre créneau, et se déduit le jour même.')}</div>
              )}
            </div>
            {/* VOIE EN LIGNE — n'apparaît que si les rails KkiaPay sont branchés
                (clé publique au build). Sans eux, l'écran reste exactement celui
                d'avant : le mode d'emploi Mobile Money, honnête. */}
            {!allHidden && kkiapayEnabled() && !manualDeposit ? (
              <>
                <div className="mc-sectionlabel">{t('Régler maintenant')}</div>
                <div className="mc-recapcard" style={{ textAlign: 'left' }}>
                  <div className="mc-recapcard__line"><span>{t('Mobile Money · carte')}</span><span>{prix(deposit, currency)}</span></div>
                  <div className="mc-recapcard__line"><span>{t('Reste à la Maison')}</span><span>{anyHidden ? t('à convenir') : prix(Math.max(0, price - deposit), currency)}</span></div>
                </div>
                <button className="mc-cta mc-cta--copper" style={{ marginTop: 22 }} onClick={payOnline} disabled={paying}>
                  {paying ? t('Paiement en cours…') : t('Payer l’acompte · {montant}', { montant: prix(deposit, currency) })}
                </button>
                <button
                  className="mc-textbtn"
                  style={{ marginTop: 12 }}
                  onClick={() => setManualDeposit(true)}
                  disabled={paying}
                >
                  {t('J’enverrai l’acompte moi-même')}
                </button>
                <div className="mc-footnote">{t('Votre acompte est crédité dès la confirmation du paiement.')}</div>
              </>
            ) : (
              <>
                {!allHidden && (
                  <>
                    <div className="mc-sectionlabel">{t('Comment faire')}</div>
                    <div className="mc-recapcard" style={{ textAlign: 'left' }}>
                      <div className="mc-recapcard__line"><span>{t('1 · Envoyez')}</span><span>{prix(deposit, currency)}</span></div>
                      <div className="mc-recapcard__line"><span>{t('2 · Au numéro de la Maison')}</span><span>{branch.phone || t('communiqué sur WhatsApp')}</span></div>
                      <div className="mc-recapcard__line"><span>{t('3 · Puis annoncez l’envoi')}</span><span>{t('bouton ci-dessous')}</span></div>
                    </div>
                  </>
                )}
                <div className="mc-sectionlabel">{t('Envoyé par')}</div>
                <div className="mc-stack">
                  {PAY_METHODS.map((pm) => (
                    <button
                      key={pm.k}
                      className={`mc-paycard ${pay === pm.k ? 'is-on' : ''}`}
                      onClick={() => setPay(pm.k)}
                    >
                      <span>{pm.n}</span>
                      <span className="mc-paycard__dot" />
                    </button>
                  ))}
                </div>
                <button className="mc-cta mc-cta--copper" style={{ marginTop: 22 }} onClick={() => settle()} disabled={paying}>
                  {allHidden ? t('Confirmer la réservation') : t('J’ai envoyé l’acompte · {montant}', { montant: prix(deposit, currency) })}
                </button>
                {!allHidden && kkiapayEnabled() && (
                  <button className="mc-textbtn" style={{ marginTop: 12 }} onClick={() => setManualDeposit(false)} disabled={paying}>
                    {t('← Régler en ligne plutôt')}
                  </button>
                )}
                <div className="mc-footnote">{t('La Maison vérifie la réception avant votre passage.')}</div>
              </>
            )}
          </div>
        )}

        {/* -------- 7 · confirmé -------- */}
        {vue === 6 && selected.length > 0 && selIso && time && (
          <div className="mc-confirm mc-rise">
            <div className="mc-confirm__seal"><img src={asset("/assets/monograms/mono-copper.png")} alt="" /></div>
            <h2>{t('Votre rituel est scellé.')}</h2>
            <p>
              {onlinePaid?.ok
                ? t('Votre acompte est reçu, votre créneau est tenu.')
                : !hasDeposit && neTenu
                  ? t('Votre créneau est tenu, la confirmation arrive sur WhatsApp.')
                  : !hasDeposit
                    ? t('La Maison confirme votre créneau très vite, sur WhatsApp.')
                    : t('La Maison vérifie votre acompte et confirme votre créneau très vite.')}
              {' '}
              {t('Ajoutez le rituel à votre calendrier : c’est lui qui vous rappellera sur votre téléphone, même l’app fermée.')}
            </p>
            <div className="mc-recapcard" style={{ textAlign: 'left' }}>
              <div className="mc-recapcard__name">{summaryDit}</div>
              <div className="mc-recapcard__meta">
                {totalSessions > 1 ? t('{n} séances liées', { n: totalSessions }) : `${jourDit(selIso)} · ${time}`} · {fmtDuration(totalDuration)}
              </div>
              <div className="mc-hairline" />
              {totalSessions > 1 &&
                sessionDates.map((sd, i) => (
                  <div key={i} className="mc-recapcard__line">
                    <span>{t('Séance {n}/{total}', { n: i + 1, total: totalSessions })}</span>
                    <span>{jourDit(sd.iso)} · {sd.time}</span>
                  </div>
                ))}
              {/* DIRE VRAI ici aussi : annoncer « à vérifier » à une cliente qui
                  vient de payer en ligne détruit exactement la confiance que le
                  paiement venait d'acheter. Trois issues, trois phrases. */}
              <div className="mc-recapcard__line">
                <span>{t('Acompte')}</span>
                <span>
                  {!hasDeposit
                    ? t('À la Maison')
                    : onlinePaid?.ok
                      ? t('{montant} · reçu', { montant: prix(deposit, currency) })
                      : onlinePaid
                        ? t('{montant} · payé · vérification en cours', { montant: prix(deposit, currency) })
                        : t('{montant} · à vérifier par la Maison', { montant: prix(deposit, currency) })}
                </span>
              </div>
              {onlinePaid && (
                <div className="mc-recapcard__line"><span>{t('Référence')}</span><span>{onlinePaid.ref}</span></div>
              )}
              <div className="mc-recapcard__line">
                <span>{t('Statut')}</span>
                <span>{onlinePaid?.ok || (!hasDeposit && neTenu) ? t('Confirmé') : t('En attente de la maison')}</span>
              </div>
            </div>
            {onVoirRdv && rdvCree && (
              <button className="mc-cta mc-cta--copper" style={{ marginTop: 20 }} onClick={() => onVoirRdv(rdvCree)}>
                {t('Voir mon rendez-vous')}
              </button>
            )}
            <button className="mc-cta mc-cta--indigo" style={{ marginTop: onVoirRdv && rdvCree ? 10 : 20 }} onClick={addToCalendar}>
              {t('Ajouter au calendrier')}
            </button>
            <button className="mc-quietbtn" onClick={onClose}>{t('Revenir à l’accueil')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/* Une question, ses réponses en pastilles — la même mécanique qu'au miroir du
   salon, aux dimensions du pouce. */
/* LA CASE DE LA PHRASE : « Retwist mercredi à 10 h », lue sans IA payante. */
function PhraseDeLaCouronne({ onLire, enTete = false }: { onLire: (phrase: string) => void; enTete?: boolean }) {
  const [phrase, setPhrase] = useState('');
  return (
    <form className={`mc-phrase${enTete ? ' mc-phrase--entete' : ''}`} onSubmit={(e) => { e.preventDefault(); if (phrase.trim()) onLire(phrase); }}>
      <label className="mc-sectionlabel" htmlFor="mc-phrase">{enTete ? t('Dites-le en une phrase') : t('Ou dites-le en une phrase')}</label>
      <div className="mc-phrase__ligne">
        <input id="mc-phrase" className="mc-input" value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder={t('Retwist mercredi à 10 h')} autoComplete="off" enterKeyHint="go" />
        <button type="submit" className="mc-cta mc-cta--indigo">{t('Lire')}</button>
      </div>
    </form>
  );
}

function QuizRow({ label, opts, value, onPick }: {
  label: string;
  opts: [string, string][];
  value: string | null;
  onPick: (k: string) => void;
}) {
  return (
    <div className="mc-quizq">
      <div className="mc-quizq__label">{label}</div>
      <div className="mc-envies">
        {opts.map(([k, l]) => (
          <button
            key={k}
            className={`mc-envie ${value === k ? 'is-on' : ''}`}
            aria-pressed={value === k}
            onClick={() => onPick(k)}
          >
            {t(l)}
          </button>
        ))}
      </div>
    </div>
  );
}
