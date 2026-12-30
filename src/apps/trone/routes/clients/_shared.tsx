import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { remiseEnFrancsArrondie } from '../../../../shared/arrondi-des-remises-pur';
import { ENVIES_AVANT } from '../../../../shared/entre-deux-pur';
import { Link, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { rangeSesRendezVous, totauxDeSesRendezVous, parAnnee } from './ses-rendez-vous-pur';
import { numerosDeLaFiche, numeroAPrevenirDuRdv } from '../../../../shared/numero-a-prevenir-pur';
import { Bell, BellOff, Check } from 'lucide-react';
import { Button, Field, Input, Modal, Select, toast, demande, demandeUnTexte } from '../../../../ds/components';
import { clefDeRecherche, prestationRepond } from '../../../../shared/recherche';
import { useBranch, maitreParDefaut } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { COTE_VIGNETTE, QUALITE_VIGNETTE } from '../../../../shared/photo';
import { maisonNom, houseSignature } from '../../../../shared/identite';
import { momentCourt, texteDuRappel } from '../../../../shared/rappel';
import {
  clientsStore, clienteDePassage, ensureInitiePersona, estDePassage, useClients, useFamilies,
  remiseFamillePct, tetesRegulieres, aUnPrixConvenu, joursDeLaTete, type Client,
} from '../../../../shared/clients';
import { apptPaidXof,
  appointmentsStore, useAppointments, useRemindersSent, markReminderSent, reminderKey, venuesHonorees,
  attacheSeance, detacheSeance,
} from '../../../../shared/agenda';
import { LIBELLE_PAR_DEFAUT, lignesLibresDifferent, lignesLibresPropres, lignesLibresXof, prixDeLaLigneLibre, type LigneLibre } from '../../../../shared/ligne-libre-pur';
import { fermerLeSalonPour, rouvrirLeSalonDe, useBlocages, plagesBloquees } from '../../../../shared/blocages';
import {
  type Appointment, type ReminderKind,
} from '../../../../shared/agenda';
import { categoriesStore, servicesStore, productsStore, sousArbreOf, useServices, useCategories, useProducts, priceModeOf, catsDansLOrdre, mondeDeCat, mondeLabel, LONGUEURS, suitLongueur, fondeLaCouronne, type LongueurId, type Service } from '../../../../shared/catalog';
import { RANG_DU_PALIER, plusHautDes, avertissementDHabilitation, type Palier } from '../../../../shared/paliers';
import { depositForServices, depositPctFor, useSettings, settingsStore, openingForIso, useExceptionsHoraires } from '../../../../shared/settings';
import { BarreDeSaut, FilDesSemaines } from './AllerA';
import { distanceDeLaSemaine, filDesSemaines, lundiDe as lundiDuFil, remplissageDuJour } from './aller-a-pur';
import { createStore, uid, useStore } from '../../../../shared/store';
import { consommerPourRituel, rembobinerRituel } from '../../../../shared/stock';
import { locksComptes } from '../../../../shared/achats-simples-pur';
import { ageDe, estKids, AGE_MND_KIDS } from '../../../../shared/accounts';
import { jourAn, jourCourtAn, jourEnLettres, momentDuSalon } from '../../../../shared/calendrier';
import { ChampDeDate } from '../../../../ds/dates';
import { catalogueDeLaTete, masqueesParLAge, compositionDuForfait, gainDuForfait, detailDuForfait, pourQui } from '../../../../shared/kids';
import { CHEVEU_AU_TRONE, catalogueDuCheveu, masqueesParLeCheveu, verdictCheveu, type Cheveu } from '../../../../shared/cheveu-libre-pur';
import { useSubscribers, usePlans, activeSubscriberOf, contratPourLaDate, coveredRemaining, inclusVendus, useStaff, ordonneEquipe, type StaffMember } from '../equipe/data';
import { avertissementDeLaGrille, avertissementDuPlanning } from '../../../../shared/rh-pur';
import { usePlanning } from '../../../../shared/rh';
import { familleDe } from '../equipe/rh/familles';
import { enPause } from '../../../../shared/formules-en-lunes-pur';
import { regardADeduire, remiseAvecLeRegard, type RegardADeduire } from '../../../../shared/regard-deduit-pur';
import { useEstDirection, useVieDuRendezVous, TamponDeNaissance, SaVie, nombreDeGestes } from '../_vie';
import { SaDemandeDuRdv } from '../../prochaine-action/SaDemande';
import { referenceDuRendezVous } from '../../../../shared/lien-du-rdv-pur';
import { ceQueDitLaSuggestion, ceQueDitLeRetourEnSuggestion, estSuggere, laSuggestionEnBref, peutRepasserEnSuggestion } from '../../../../shared/rendez-vous-suggere-pur';
import { ceQueDitLAttente, etatDeLAttente, motDuStatut, seLibereraSansReponse } from '../../../../shared/rendez-vous-en-attente-pur';
import { estAReprogrammer } from '../../../../shared/a-reprogrammer-pur';
import { annuleLeReport, etatDuReportDit, marquesDeLaRepriseAuTrone, metsAReprogrammer } from './a-reprogrammer';
import { noteSonOui, repasseEnSuggestion } from '../../../../shared/carte-du-prochain-rituel';
import { useStaff as useMaTeteDuRdv } from '../../../../shared/auth';
/* La pièce d'un rendez-vous (« Réglé · voir les règlements », les Portes du paiement, V6, M11). */
import { pieceDuRendezVous as pieceDuRdvDeLaFiche } from '../vente/journee-de-caisse-pur';
import { useDroitsDeLaCaisse } from '../vente/caisse/usePeutEncaisser';
import { DIT_DE_L_ARGENT_EN_LIGNE, porteUnArgentEnLigne } from '../vente/caisse/les-entrees-de-la-vente-pur';
import { momentDuRdv, poseUnRendezVous } from '../../../../shared/agenda';
import { useRdvsDeLaMaison } from '../../../../shared/essai';
import { derniereVenueAvant } from '../../../../shared/catalogue-pur';
import { modelBandsStore, bandSetsStore, prixFerme, prixFixeDe, useModelBands, useBandSets, pricingOf, personalPriceXof, prixDansPanier, remiseGestePct, remiseGesteXof, francsDuGeste, type JugeDuGeste, tauxPermis, plafondDeRemisePct, plafondDeRemiseXof, unGesteDansLePanier, prixDeBase, isPersonalized, bandLabel, personalDurationMin, servesBand, bandForService, estProposable, avertissementDeFenetre, regimeTarifaire, splitByWeights, type ModelBand } from '../../../../shared/pricing';
import { sameName } from '../../../../shared/text';
import { gammeNetteXof, gammeBruteXof, ligneNetteXof, ligneBruteXof, poseUnProduit, retireUnProduit, remiseDeLaLigne, ecartsDeTarif, manqueALEtagere, type LigneGamme } from '../../../../shared/gamme';
import type { CommRates } from '../equipe/payroll';
import { invoicesStore, invoiceTotal, caissesHorsBilan, quiEncaisse, type Invoice, type InvoiceLine, type Cashbox, totalProduitsXof } from '../../../../shared/finance';
import { attenduDuMois, encaisseDuMois, type DonneesDesChiffres, type PorteurDeReglements } from '../../../../shared/chiffres-du-mois-pur';
import { estLigneDeFraisDeCarte } from '../../../../shared/frais-de-carte-pur';
import { releveDeLAbonnee, formuleProposeePourReserver, dansLaVie } from '../../../../shared/abonnee-pur';
import { jourDeCotonou } from '../../../../shared/ia-faits-pur';
import { PALIER_DU_CODE_XOF } from '../vente/encaissement-pur';
import { VoirLeProtocole } from '../vente/FicheDeProcedure';
import { useOffers } from '../../../../shared/offers';
import { arrondiDuNet, ceQueRetireLeMercredi, estAPlaces, estUnCodeDuJour, gesteSansRemise, poseLOffreDuJour } from '../../../../shared/offres-pur';
import {
  ditLaPlaceDuRdv, ditLeGesteSansRemise, ditLesPlacesOtees, famPctDeLaTete, horsDeSaPlage, laRemiseSurTout, lesMarquesDeLaPlace, lOffreDuJourAuTrone,
  occupationPourLeRdv, offreAPlacesDuJour, placeTenue, pourquoiSansPlace, remisesDeLaMainDuRdv, remisesHorsDuGesteSansRemise, sansLesPlacesQuiNeTiennentPlus,
} from './places-au-trone-pur';
import { SeanceDeLaFormule } from './SeanceDeLaFormule';
import { ChoixDuRepas, SuiteDuRepas } from './LeRepas';
import { useReglagesDesRepas } from '../../../../shared/repas';
import { heureDe, lignesDeRepas, suiviAEcrire } from '../../../../shared/repas-pur';
import { PiecesDuRendezVous } from './PiecesDuRendezVous';
import type { PieceEnvoyee } from '../../../../shared/avant-le-fauteuil-pur';
import { SignalDuClub } from './CarteDuClub';
import { ceQueLEquipeAFaitSurLaFiche } from '../../../../shared/perle-pur';
import { encaisseParLEquipeAvantDEffacer } from '../../../../shared/encaissement-de-l-equipe-pur';
import './clients.css';
import { cheminDeLaConversation, lienDuFil, lienWaMe } from '../../../../shared/conversations';
import { appelDe } from '../../../../shared/civilite';
import {
  SERVICE_LE_MOMENT, VENUES_DU_MOMENT_CUIR_CHEVELU, venuesDuMomentPour, serviceDesVenuesSuivantes, PLAFOND_PAR_VENUE_CUIR_CHEVELU_XOF, tiersPlafonnes, enLettres, enNVenues, contientLeMoment, datesDuPlanValides, forfaitDuTiers, momentEnTroisDuRang, phraseEncaisserLeTiers,
  tiersAEncaisser, tiersDuMoment, venueDEntretienDuMoment,
} from '../../../../shared/le-moment-en-trois-pur';
import { MomentEnTroisChoix, type VenueChoisie } from './MomentEnTroisChoix';
import { DetailDuMoment } from './DetailDuMoment';
import { delaisDesVenues, phraseMomentEnCours, planOuvertDeLaCliente, proposeLesDatesDesVenues, venueDuPlan } from '../../../../shared/le-moment-seances-pur';
import { detailDuService, detailParVenue } from '../../../../shared/le-moment-detail-pur';
import { rituelDeLaRepriseEffacee } from '../../../../shared/reprise-nue';
import { LeBilanDeLaSeance } from './LeBilanDeLaSeance';
import { FicheDuJour } from './FicheDuJour';
import { AccordAuComptoir } from './AccordDesNouvelles';
import { predictNextVisit, cadenceLabel, jourFavoriDe } from '../../../../shared/cadence';
import { litLaPhrase, estUnePhrase, departage, type LectureDeLaPhrase } from '../../../../shared/phrase-de-rendez-vous-pur';
import {
  ajouteJours, ancreDeLaSemaine, bloqueLaPose, ceQuiReste, debutDeLaSemaine, heureHabituelle, placesDuJour, prestationsDeLaCase, propositionsDuRdv,
  raisonDeLHeure, rangeeSuivante, septJours, type Occupant, type Rangee,
} from './rdv-fluide-pur';
import { depassementDeLaFermeture, dureeDuRendezVous, estUnSinsin, hhmmDeMinutes, maitresPermis, MAITRE_DES_SINSIN, PREMIER_RENDEZ_VOUS_MIN, teteLourde } from '../../../../shared/agenda-pur';
import { maitresLibres } from '../../../../shared/agenda';
import { ditLaBase, laPlaceALaBase } from '../../../../shared/la-regle-de-pose-pur';
import { litLesPlacesALaBase } from '../../../../shared/la-place-a-la-base';
import { PlacePriseALaBase, useLaBaseAvantDEcrire, type ReponseDeLaBase } from './LaPlaceALaBase';
import {
  aLierAvec, appliqueLeDeplacement, autresDuFoyer, compagnesAPoser, deplacementDuFoyer, lienDesRdvs, maitresDesCompagnes,
  prenomDe, prenomsDits, questionDAnnulation, type RdvDuFoyer,
} from '../../../../shared/foyer-pur';
import { lieLeFoyer, quiAnnuler } from './foyer-gestes';
import { acompteApresAbsences, absencesDe, acompteDuPanier, marquesDuRetablissement, pctAvecLesAbsences, reglageDesAbsences, type MotifDAnnulation } from '../../../../shared/annulations-pur';
import { demandeLeMotif, ecrisLeMotif, marquesDuMotifIci, motifsAuComptoir } from './pourquoi-annuler';
import { OptionsPrestations } from '../_ui';
import { enClairDe, nomEtEnClair, nomDuSoinDit, nomCourtDuSoinDit, libelleDit } from '../../../../shared/en-clair-pur';
import { refusAvantDEffacer } from '../../../../shared/effacement-de-la-direction-pur';
import { ConnueParDUnToucher, reponseDuComptoir } from './ConnueParDUnToucher';
import type { ConnuePar } from '../../../../shared/connue-par-pur';
import { NOM_DE_L_OFFRE, SERVICE_DEPLACEMENT_ID, adresseDuDomicile, avecLeDeplacement, estADomicile, raisonHorsDomicile, sansLeDeplacement } from '../../../../shared/at-your-home-pur';
import { CHOIX_DE_LA_REPRISE, CHOIX_DES_RESIDUS, CHOIX_DU_LAVAGE, SEMAINES_AVANT_LA_MAJORATION, SEMAINES_AVANT_LE_DETOX, SUPPLEMENT_REPRISE_ID, detoxAProposer, detoxConseille, estUnDetox, estUnLavage, estUneReprise, gestesAvecLeSupplement, type DepuisQuand, type DerniereReprise, type DernierLavage, type Residus } from '../../../../shared/depuis-quand-pur';

export { ChampDeDate };
/* Les mots en clair à l'écran (1er décembre 2026), pour les écrans voisins. */
export { nomDuSoinDit, nomCourtDuSoinDit, libelleDit };

/* Outils communs du domaine Clients & Agenda — dates, pastilles, tiroir, modale RDV. */

/* ---------- Dates ---------- */
export const pad2 = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const todayISO = () => toISO(new Date());

/** Le JOUR d'une valeur de date, ou '' si elle est illisible.
    `fromISO` construit la date en collant l'heure au jour (`${iso}T12:00:00`) :
    toute valeur qui n'est pas un jour ISO nu produit une date invalide, et les
    formateurs écrivaient « Invalid Date » en clair à l'écran. C'est arrivé pour
    de bon — une date déjà formatée repassée dans `frShort` (voir Catalogue.tsx,
    le point d'usage). Ce garde-fou coupe au jour, tolère un horodatage complet,
    et refuse le reste plutôt que de deviner. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const dayOf = (v?: string | null): string => {
  const s = String(v ?? '').slice(0, 10);
  return ISO_DAY.test(s) ? s : '';
};
export const fromISO = (iso: string) => new Date(`${dayOf(iso)}T12:00:00`);
export const addDaysISO = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* Une date illisible s'écrit « — », JAMAIS « Invalid Date » : au comptoir,
   un tiret se comprend, un message d'erreur anglais inquiète la cliente. */

/** « Lun. 13 juil. » */
export const frShort = (iso: string) =>
  dayOf(iso) ? cap(fromISO(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })) : '—';

/** « Lundi 13 juillet » */
export const frLong = (iso: string) =>
  dayOf(iso) ? cap(fromISO(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) : '—';

/** « Lundi 31 août 2026 » — LA DATE LONGUE QUI PORTE SON ANNÉE.

    `frLong` s'en passe, et c'est juste là où on le lit : l'en-tête du jour. Sur
    une FICHE, « cliente depuis lundi 31 août » ne dit pas de quelle année elle
    vient — et une ancienneté sans année ne se compare à rien.

    ELLE SERT AUSSI DE RELECTURE AU CHAMP DE DATE (12 septembre 2026), et c'est
    là qu'elle compte le plus : une cliente dit samedi, l'écran dit mercredi,
    et la faute saute aux yeux avant d'être écrite. Le jour de la semaine est
    la meilleure alarme qui soit, parce qu'on le connaît sans le calculer. */
export const frLongAn = (iso: string) => jourEnLettres(iso);

/** LE TEMPS ÉCOULÉ, EN CLAIR — 6 septembre 2026.

    « Quand je remplis la couronne manuellement il y a un bug au niveau du
    calcul du temps. 21 juillet 2015 à aujourd'hui ne fait pas 21 » (Yéman).

    LA CASE MONTRAIT LE QUANTIÈME DU MOIS, lu par accident du premier mot de la
    date : « 21 juil. 2020 » donnait « 21 ». Deux cases voisines annoncent une
    durée — « à la Maison », « couronne » — et l'œil lit la seconde comme la
    première. Elles disent donc la même chose, de la même façon.

    ON ARRONDIT AU PLUS PARLANT : des jours sous un mois, des mois sous deux
    ans, des ans au-delà. « 137 mois » ne se lit pas ; « 11 ans » se voit. */
export const dureeEnClair = (iso: string, aujourdhui: string): string => {
  const j = Math.round((Date.parse(`${aujourdhui}T00:00:00`) - Date.parse(`${iso}T00:00:00`)) / 86400000);
  if (!Number.isFinite(j)) return '—';
  if (j < 0) return 'à venir';
  if (j < 31) return `${j} j`;
  const mois = Math.round(j / 30.4);
  if (mois < 24) return `${mois} mois`;
  const ans = Math.floor(mois / 12);
  return `${ans} an${ans > 1 ? 's' : ''}`;
};

/** « 13 juil. » */
export const frDay = (iso: string) =>
  dayOf(iso) ? fromISO(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—';

/** « Ven. 19 févr. 2025 » — le jour de la semaine ET l'année.

    « Rajoute toujours les années sur les RDV à venir qu'on puisse bien se
    repérer dans le temps » (Yéman, 5 septembre 2026).

    UNE CADENCE POSÉE COURT SUR DEUX ANS. Cinq rendez-vous d'octobre à juin :
    sans l'année, le dernier se lit comme s'il était dans deux mois. Le jour de
    la semaine reste — c'est par lui qu'on juge si le créneau convient. */
export const frShortAn = (iso: string) => jourCourtAn(iso);

/** « 19 févr. 2025 » — LA DATE QUI PORTE SON ANNÉE, 5 septembre 2026.

    « Il faut rajouter l'année sur la note du carnet. 19 févr… incomplet »
    (Yéman).

    UNE FICHE SE LIT EN ANNÉES. Le carnet du jour peut se contenter du mois :
    on sait quel mois on vit. Une fiche cliente, elle, montre février 2025 à
    côté de septembre 2026, et un « 19 févr. » nu se lit comme celui de cette
    année — l'observation vieillit d'un an et demi sans qu'on le voie. */
/* Ces trois écritures lisent `shared/calendrier` depuis le 13 septembre 2026 :
   le Certificat et Ma Couronne écrivent désormais le jour de la même façon. */
export const frJourAn = (iso: string) => jourAn(iso);

/** LES JOURS OÙ LA MAISON EST FERMÉE, lundi = 0 — lus des horaires du salon.

    Les clés des réglages sont dans l'ordre français (lundi d'abord), qui est
    justement celui du calendrier : aucune conversion, donc aucune occasion de
    se tromper d'un jour. */
export function useJoursFermes(): number[] {
  const [reglages] = useSettings();
  return useMemo(() => {
    const cles = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
    return cles
      .map((k, i) => (reglages.hours.find((h) => h.key === k)?.closed ? i : -1))
      .filter((i) => i >= 0);
  }, [reglages]);
}

/* LE CHAMP DE DATE vit dans `ds/dates` depuis le 13 septembre 2026 : les
   Finances, l'Équipe, le Certificat et Ma Couronne en avaient besoin, et ce
   fichier n'est atteignable que du domaine Clients. Il reste exporté d'ici pour
   les écrans qui le lisaient déjà. */

export const timeToMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};

/* ---------- La cadence d'une tête ----------
   Le juge vit dans `shared/cadence.ts` — Ma Couronne le lit aussi (l'accueil
   prédit la prochaine séance). Ré-exporté ici pour les écrans du domaine. */
export { predictNextVisit, cadenceLabel, type Cadence } from '../../../../shared/cadence';

/** Écart relatif éditorial : « aujourd'hui », « il y a 4 j », « il y a 2 mois ». */
export function relDays(iso: string): string {
  const diff = Math.round((Date.now() - fromISO(iso).getTime()) / 86400000);
  if (diff <= 0) return 'aujourd’hui';
  if (diff === 1) return 'hier';
  if (diff < 30) return `il y a ${diff} j`;
  const months = Math.round(diff / 30);
  return `il y a ${months} mois`;
}

/* ---------- Rendez-vous ---------- */
export const apptServices = (a: Pick<Appointment, 'serviceIds'>, byId: Map<string, Service>): Service[] =>
  a.serviceIds.map((id) => byId.get(id)).filter((s): s is Service => !!s);

/** Le prix d'une prestation POUR CE RENDEZ-VOUS : celui de la longueur
    travaillée quand le rituel en porte une, son prix catalogue sinon.

    Le rendez-vous connaît sa longueur — elle est inscrite dessus. Aucun contexte
    cliente n'est donc nécessaire ici, et ces totaux restent lisibles partout
    (carnet, synthèse, impayés) sans que chaque écran ait à retrouver la fiche. */
export const svcPriceForAppt = (a: Appointment, s: Service): number =>
  (a.longueur ? s.prixParLongueur?.[a.longueur] : undefined) ?? s.priceXof;

export const apptDurationMin = (a: Appointment, byId: Map<string, Service>) =>
  /* ① CE QUI EST ÉCRIT SUR LE RENDEZ-VOUS fait foi — 1er septembre 2026. Il
     porte la durée qu'on lui a donnée à la pose, calibre compris. Voir
     `Appointment.dureeMin` : le passé ne se recalcule pas.
     ② ③ Sinon la grille par longueur, sinon le catalogue : c'est le calcul
     d'avant, mot pour mot, et c'est lui que lisent tous les rendez-vous
     posés avant cette règle. Le calcul vit dans `agenda-pur.ts` depuis le
     27 octobre 2026 : la fonction serveur de l'Assistant le lit aussi. */
  dureeDuRendezVous(a, byId);

/* Série multi-séances : la prestation n'est facturée qu'UNE fois.
   Le montant est porté par la séance 1 ; les séances suivantes valent 0
   (partout : tableau de bord, carnet, synthèse, fidélité, impayés). */
/** LE PRIX D'UNE LIGNE APRÈS SA PROPRE REMISE — pourcentage d'abord, francs
    ensuite, jamais négatif. `i` est la position dans `serviceIds`, PAS dans la
    liste des prestations retrouvées : `apptServices` écarte les fiches
    disparues du catalogue, et les deux index divergent dès qu'un rituel ancien
    en porte une. Prendre le mauvais index appliquerait la remise au geste
    voisin — en silence. */
/** Échange deux positions d'un tableau, ou en retire une quand `vers` vaut
    `null`. TOUS LES TABLEAUX PARALLÈLES À `serviceIds` PASSENT PAR ICI.

    Les prestations d'un rituel sont tenues dans plusieurs tableaux alignés :
    les identifiants, les mains qui exécutent, les remises de ligne. Déplacer
    l'un sans les autres donne le travail d'une personne — ou la remise
    consentie à une cliente — à la prestation voisine. C'est arrivé : les
    boutons Monter, Descendre et Retirer déplaçaient les identifiants et les
    mains, mais pas les remises, arrivées après. Yéman l'a vu sur le Trône,
    « la remise est figée à la ligne et non au service ». Le déplacement était
    écrit quatre fois ; il ne l'est plus qu'une. */
export function rangeeBougee<T>(t: T[], de: number, vers: number | null): T[] {
  if (de < 0 || de >= t.length) return t;
  if (vers === null) return t.filter((_, k) => k !== de);
  if (vers < 0 || vers >= t.length) return t;
  const n = [...t];
  [n[de], n[vers]] = [n[vers], n[de]];
  return n;
}

export const remiseDeLigne = (a: Pick<Appointment, 'remisesLignes'>, i: number): { pct: number; xof: number } => {
  const r = a.remisesLignes?.[i];
  return { pct: Math.max(0, Math.min(100, r?.pct ?? 0)), xof: Math.max(0, r?.xof ?? 0) };
};

/** LE PRIX D'UNE LIGNE DU RITUEL : son prix plein, moins le geste de la
    Maison, moins sa remise de ligne (le % puis les francs), jamais négatif.

    9 octobre 2026 : c'était le `prixDe` de la fenêtre du rendez-vous, écrit
    là-bas et nulle part ailleurs. Le Carnet, la caisse et la facture lisaient
    une autre formule, au prix de vitrine, et une même reprise valait 40 000 F
    dans la fenêtre et 28 000 F au Carnet (le cas du 9 octobre 2026, K. K.).
    Une seule formule, et ils ne peuvent plus se contredire. */
export const netDeLaLigne = (plein: number, gestePct: number, r: { pct: number; xof: number }): number => {
  const apresGeste = Math.round(plein * (1 - gestePct / 100));
  return Math.max(0, Math.round(apresGeste * (1 - r.pct / 100)) - r.xof);
};

/** Ce que vaut la prestation à la position `i` une fois sa remise appliquée. */
export const svcNetForAppt = (a: Appointment, s: Service, i: number): number => {
  const { pct, xof } = remiseDeLigne(a, i);
  return Math.max(0, Math.round(svcPriceForAppt(a, s) * (1 - pct / 100)) - xof);
};

export const apptTotalXof = (a: Appointment, byId: Map<string, Service>) => {
  if (a.seriesIndex && a.seriesIndex > 1) return 0;
  /* Un prix figé l'emporte sur le catalogue : le rituel a été facturé À CE
     PRIX-LÀ, et le catalogue a bougé depuis. Le relire au tarif du jour
     réécrirait l'histoire — c'est ce que faisaient les RDV repris de l'ancien
     ERP, à 3 M F près. La règle des séries reste au-dessus : une séance 2+ ne
     vaut rien, prix figé ou non. */
  if (typeof a.priceXof === 'number') return a.priceXof;
  const lu = totalLuXof(a, byId);
  return lu + arrondiDuCodeAuRdv(a, byId, lu);
};

/** Le total des gestes tel qu'il se lit sans prix figé, avant l'arrondi du code. */
const totalLuXof = (a: Appointment, byId: Map<string, Service>): number => {
  /* SANS PRIX ENREGISTRÉ, UN RENDEZ-VOUS PAS ENCORE HONORÉ SE LIT AU TARIF DE
     SA TÊTE — 9 octobre 2026, décision de la direction. Par le calcul de la
     fenêtre, mot pour mot (`tarifDeLaTeteXof`) : son calibre ou son comptage,
     son Juste Prix, ses prix fermes, sa longueur, le geste offert. Le Carnet,
     l'encaissement, la facture et les impayés suivent d'ici sans être touchés
     un par un. Le passé ne bouge pas : un rituel honoré sans prix, une vente
     sans fiche, un annulé gardent la lecture d'avant, ci-dessous. */
  const tete = tarifDeLaTeteXof(a, byId);
  if (tete !== undefined) return tete;
  /* Les remises de LIGNE se retranchent ici — avant la remise globale, qui les
     trouvera donc déjà déduites. On parcourt `serviceIds` et non la liste des
     prestations, pour que l'index de la remise soit le bon même si une fiche a
     disparu du catalogue. */
  return a.serviceIds.reduce((sum, id, i) => {
    const s = byId.get(id);
    return s ? sum + svcNetForAppt(a, s, i) : sum;
  }, 0) + lignesLibresXof(a);
};

/** L'ARRONDI DU CODE AU RENDEZ-VOUS — 23 octobre 2026. « Quand les codes
    promos sont mis, calculés et arrondis au franc suivant. Pas de monnaie »,
    puis, au sélecteur, « partout » : un rendez-vous réservé avec un code
    (`codeOffre`, ROSE15 sur le site) dont les remises de ligne mordent monte
    au millier supérieur, comme le code tapé à la Caisse (`leTicket`). Le code
    rend la différence, jamais plus qu'il ne retire.

    LE PASSÉ NE BOUGE PAS. Un rendez-vous honoré, ou qui a déjà reçu un
    versement, garde sa lecture d'avant : une pièce réglée au franc près ne
    se met pas à réclamer 250 F. Au premier geste d'argent, `prixAFiger`
    fige `apptTotalXof`, l'arrondi compris, et le prix figé fait foi ensuite. */
export const arrondiDuCodeAuRdv = (a: Appointment, byId: Map<string, Service>, lu = totalLuXof(a, byId)): number => {
  if (!a.codeOffre || !(a.remisesLignes ?? []).some((r) => (r?.pct ?? 0) > 0 || (r?.xof ?? 0) > 0)) return 0;
  if (a.status === 'honoré' || apptPaidXof(a) > 0) return 0;
  const remise = Math.max(0, totalLuXof({ ...a, remisesLignes: undefined }, byId) - lu);
  const reste = Math.round(lu) % PALIER_DU_CODE_XOF;
  return Math.min(remise, reste === 0 ? 0 : PALIER_DU_CODE_XOF - reste);
};

/** Total après remise du RDV : le pourcentage d'abord, puis la remise en CFA.
    Jamais négatif — une remise en CFA supérieure au reste rend le rituel offert.

    UN FORFAIT PONCTUEL FAIT FOI et remplace tout le calcul : c'est le total que
    la Maison a promis pour l'ensemble des gestes. Rien ne s'y ajoute — on ne
    remise pas un prix déjà négocié. Tout ce qui ventile par prestation (mains,
    production, seuils, commissions, Bilan) répartit ce net au prorata et suit
    donc sans rien savoir du forfait. */
export const apptNetXof = (a: Appointment, byId: Map<string, Service>) => {
  /* La règle des séries passe avant tout : une séance 2+ ne vaut rien, forfait
     ou non — sinon un forfait se compterait une fois par séance. */
  if (a.seriesIndex && a.seriesIndex > 1) return 0;
  if (a.forfait) return Math.max(0, Math.round(a.forfait.totalXof));
  return Math.max(0, Math.round(apptTotalXof(a, byId) * (1 - (a.discountPct ?? 0) / 100)) - (a.discountXof ?? 0));
};

/** ══ CE QU'ELLE EMPORTE — la Gamme du rendez-vous ═════════════════════

    ELLE SE LIT À PART, ET C'EST LE POINT. `apptNetXof` ne la compte pas : y
    verser la Gamme la ferait entrer dans la production des maîtres, les primes,
    les commissions et la ventilation par maison. Un flacon vendu ne fait pas
    une prime de fauteuil.

    LE POURCENTAGE DU RENDEZ-VOUS PORTE SUR TOUT — arbitrage du 5 septembre
    2026 : un compte famille à −15 % est à −15 % partout, et c'est ce que la
    Maison dit à sa cliente. LES FRANCS, NON : la remise manuelle en CFA est
    déjà retranchée du net des gestes, la reprendre ici la donnerait deux fois.

    UN FORFAIT N'ABSORBE PAS LA GAMME (même arbitrage) : le forfait éteint le
    pourcentage, la Gamme s'ajoute alors à son net de ligne. */
export const apptGammeXof = (a: Appointment): number =>
  gammeNetteXof(a.gamme, a.forfait ? 0 : (a.discountPct ?? 0));

/** CE QUE LA CLIENTE DOIT EN TOUT — les gestes et ce qu'elle emporte.
    À n'employer QUE là où l'on parle à la cliente : le comptoir, la pièce, le
    récapitulatif. Jamais dans un chiffre d'affaires de rituels. */
export const apptDuTotalXof = (a: Appointment, byId: Map<string, Service>): number =>
  apptNetXof(a, byId) + apptGammeXof(a);

/** LA COMMISSION DÉTAILLÉE D'UN MAÎTRE POUR UN MOIS — une seule porte.

    Extraite du tableau Personnel pour que le RUN de Paie l'utilise AUSSI
    (décision : le moteur détaillé fait foi, pas le forfait `commissionPct`). Le
    net de chaque rituel honoré est réparti entre ses prestations au prorata de
    ce que chacune vaut pour cette tête ; la part d'une prestation se divise entre
    ses mains ; le taux vient du barème par palier (ou du taux négocié du maître),
    et zéro pour qui n'est pas commissionné. La commission produits : les factures
    « produit » attribuées à ce maître × le taux produits. */
export function commissionDetaillee(
  m: StaffMember,
  month: string,
  args: {
    appts: readonly Appointment[];
    invoices: readonly Invoice[];
    byId: Map<string, Service>;
    team: readonly StaffMember[];
    branchId: string;
    rates: CommRates;
  },
): { presta: number; produit: number } {
  const { appts, invoices, byId, team, branchId, rates } = args;
  const paletteRate = (p: string) =>
    (p === 'Fondation' ? rates.fondation : p === 'Élévation' ? rates.elevation : rates.souverainete) / 100;
  const tauxDe = (x: StaffMember, palier: string) =>
    x.commissionne === true
      ? (x.commissionTauxPct !== undefined ? x.commissionTauxPct / 100 : paletteRate(palier))
      : 0;
  const linkedInv = new Set<string>();
  for (const a of appts) if (a.invoiceId) linkedInv.add(a.invoiceId);

  let presta = 0;
  let produit = 0;
  for (const a of appts) {
    if (a.branchId !== branchId || a.status !== 'honoré') continue;
    if (a.date.slice(0, 7) !== month || (a.seriesIndex && a.seriesIndex > 1)) continue;
    const net = apptNetXof(a, byId);
    const poids = a.serviceIds.map((id) => { const sv = byId.get(id); return sv ? svcPriceForAppt(a, sv) : 0; });
    const parts = splitByWeights(net, poids);
    a.serviceIds.forEach((id, i) => {
      const sv = byId.get(id);
      if (!sv) return;
      const mains = a.mains?.[i]?.length ? a.mains[i] : team.filter((x) => sameName(x.name, a.master)).map((x) => x.id);
      if (!mains.includes(m.id)) return;
      presta += Math.round((parts[i] / mains.length) * tauxDe(m, sv.palier));
    });
  }
  for (const i of invoices) {
    if (i.branchId !== branchId || i.kind !== 'facture' || i.status !== 'payée' || i.master !== m.name) continue;
    if (i.date.slice(0, 7) !== month) continue;
    if (i.lines.some((l) => l.label.startsWith('Règlement ·'))) continue;
    /* ── LE PRODUIT PAIE SA COMMISSION, MÊME AVEC UN RITUEL — 31 août 2026 ──
       « Le même shampooing rapporte la même chose, qu'il soit vendu pendant le
       rituel ou séparément » (Yéman).

       La règle sautait TOUTE facture liée à un rendez-vous, pour ne pas payer
       deux fois ce que la boucle des rituels a déjà compté. Elle emportait les
       produits avec elle : un shampooing vendu sur le ticket du rituel ne
       rapportait rien, le même vendu au comptoir si.

       On ne saute plus la pièce, on n'en compte que ce qui n'a pas déjà été
       payé : sur une facture liée, les seules LIGNES DE PRODUIT
       (`InvoiceLine.produitId`) ; sur une vente libre, la pièce entière comme
       avant — ses prestations n'ont aucun rendez-vous pour les compter.

       Les pièces d'AVANT ce jour n'ont pas de `produitId` : une facture liée
       en rend donc zéro, exactement ce qu'elle rendait hier. Rien ne bouge
       rétroactivement dans une paie déjà versée. */
    const assiette = linkedInv.has(i.id) ? totalProduitsXof(i) : invoiceTotal(i);
    if (assiette <= 0) continue;
    produit += Math.round(assiette * (rates.produits / 100));
  }
  return { presta, produit };
}

/* Les règlements de formation et d'abonnement (jj/mm/aaaa OU ISO) se lisent
   par `jourDuReglement` (shared/chiffres-du-mois-pur). */

/** LE CHIFFRE D'AFFAIRES D'UN MOIS — une seule porte pour TOUS les écrans.

    L'histoire : le même mois affichait des CA différents selon l'écran — la
    Synthèse comptait les abonnements (décidé le 3 août), le Dashboard, Analytics
    et le Bilan les oubliaient ; le Bilan seul écartait les caisses hors bilan.
    La composition vit donc ICI, appelée partout : factures (versement par
    versement, à leur mois) + rituels honorés non encore facturés + règlements de
    formation + règlements d'abonnement.

    `cut` (aaaa-mm-jj) borne au jour, pour la comparaison mois-à-date des KPI.
    `exclureHorsBilan` écarte les versements tombés dans une caisse hors bilan —
    c'est le CA des livres officiels (le Bilan mensuel), pas la trésorerie réelle
    des écrans opérationnels. */
export function revenuDuMois(
  args: {
    invoices: readonly Invoice[];
    appts: readonly Appointment[];
    byId: Map<string, Service>;
    apprenants: readonly PorteurDeReglements[];
    abonnes: readonly PorteurDeReglements[];
    branchId: string;
    cashboxes?: readonly Cashbox[];
  },
  mk: string,
  opts: { cut?: string; exclureHorsBilan?: boolean } = {},
): number {
  /* LE CALCUL VIT DANS `shared/chiffres-du-mois-pur.ts` (1er décembre 2026,
     audit A10) : `encaisseDuMois`. Un rituel honoré sans pièce n'y apporte
     que ce qu'il a reçu ; pas payé, il est dans les Impayés. */
  const exclues = opts.exclureHorsBilan ? caissesHorsBilan(args.cashboxes ?? [], args.branchId) : undefined;
  return encaisseDuMois(donneesDesChiffres(args), mk, { jusquAu: opts.cut, exclues });
}

/** Les données des chiffres du mois (`shared/chiffres-du-mois-pur`), avec les
    juges de la Maison pour le net et le reste d'un rendez-vous. */
export function donneesDesChiffres<A extends PorteurDeReglements, B extends PorteurDeReglements>(args: {
  invoices: readonly Invoice[]; appts: readonly Appointment[]; byId: Map<string, Service>;
  apprenants: readonly A[]; abonnes: readonly B[]; branchId: string | null;
}): DonneesDesChiffres<Appointment, A | B> {
  const { invoices, appts, byId, apprenants, abonnes, branchId } = args;
  return {
    branchId, rdvs: appts, pieces: invoices, apprenants, abonnes,
    prix: { netDe: (a) => apptNetXof(a, byId), duDe: (a) => apptDueXof(a, byId) },
  };
}

/** CE QUI EST ATTENDU D'ICI LA FIN DU MOIS, ET QUI N'EST PAS ENCORE ENTRÉ — 1er octobre 2026.

    « Revenus du mois est calculé avec tous les RDV à venir. J'ai besoin que ce
    soit les revenus actuels, payés. Il peut y avoir une case à part pour les
    projected revenues » (Yéman). Une facture soldée d'avance porte un
    versement daté du jour du rendez-vous : le 1er, le mois affichait déjà
    l'argent du 15, du 16 et du 29.

    Le revenu du mois s'arrête donc à AUJOURD'HUI (`revenuDuMois` avec `cut`),
    et ce qui est daté d'après se lit ICI, à part : les versements datés plus
    tard dans le mois, et le reste dû des rendez-vous à venir du mois, ni
    annulés ni déjà honorés. Rien de tout cela n'est acquis. Encaissé à ce
    jour + projeté = ce que le mois vaudra si tout le monde vient. */
export function revenusProjetesDuMois(
  args: Parameters<typeof revenuDuMois>[0],
  mk: string,
  aujourdhui: string,
): { versements: number; rendezVous: number; nombre: number; attendus: number; total: number } {
  /* « Revenus projetés montre 17 RDV, le Carnet montre 22 rituels. Que se passe-t-il ? »
     (Yéman, 1er octobre 2026). Les deux disaient vrai : le Carnet compte TOUS les
     rendez-vous à venir du mois, à leur valeur entière ; ici on ne compte que ce qui
     RESTE à régler. On rend donc les deux nombres, `attendus` (ceux du Carnet) et
     `nombre` (ceux qui doivent encore). Le calcul : `attenduDuMois`
     (shared/chiffres-du-mois-pur, 1er décembre 2026). */
  return attenduDuMois(donneesDesChiffres(args), mk, aujourdhui);
}

/* ---------- Les factures suivent le rituel ----------

   MODIFIER UN RITUEL DÉJÀ ENCAISSÉ laissait sa facture telle qu'elle était
   née : les lignes disaient les prestations du jour de l'encaissement, le
   Carnet disait celles d'aujourd'hui — deux documents pour la même séance,
   qui ne racontaient plus la même histoire (demande de Yéman, 11 août).

   LA RÈGLE D'OR : L'ARGENT REÇU NE BOUGE PAS. La pièce atteste un paiement ;
   son TOTAL est intouchable — c'est ce qui est entré dans la caisse, et le
   chiffre d'affaires le lit. Seules les LIGNES se reconforment : chaque
   prestation d'aujourd'hui à son PRIX PLEIN, l'écart en remise visible (ou en
   ligne d'ajustement s'il joue dans l'autre sens). Si le nouveau net dépasse
   ce qui a été payé, la différence vit où elle a toujours vécu : au RESTE dû
   du rituel, pas dans une facture réécrite.

   Une pièce de règlement PARTIEL (une seule ligne « Règlement · … ») ne se
   détaille pas après coup — un argent qui n'a couvert qu'une part ne se
   ventile pas ; seul son libellé suit les prestations du jour. */
const LIGNE_AJUSTEMENT = 'Ajustement · prix consenti ce jour-là';

/** Ce qu'un alignement CHANGERAIT sur une pièce — de quoi montrer avant d'écrire. */
export type EcartDeConformite = { avant: Invoice; apres: Invoice };

/** LE CONTEXTE TARIFAIRE D'UN RITUEL — une seule définition, pour tous ceux qui
    lisent un rendez-vous PERSISTÉ (la réparation en masse, un contrôle, un
    export). La modale garde le sien, qui suit ce que la Maison change à
    l'écran ; mais la RÉSOLUTION DE LA LONGUEUR est la même des deux côtés, et
    c'est là que tout se joue.

    C'est précisément l'absence de cette résolution qui a produit les factures
    au prorata : la caisse appelait `pricingOf(client, …)` sans la longueur
    FIGÉE du rituel, toute prestation à grille retombait sur son prix « court »,
    la somme des prix pleins passait sous le net encaissé, et la branche de
    secours ventilait le total au prorata. Deux écrans, deux prix pour la même
    tête. Une seule définition, et ils ne peuvent plus se contredire. */
export function tarifsDuRituel(
  /* Les prestations et la longueur suffisent (9 octobre 2026) : la fenêtre du
     rendez-vous y passe ce qui est à l'écran, avant tout enregistrement. */
  appt: Pick<Appointment, 'serviceIds' | 'longueur'> & { date?: string },
  ctx: {
    client?: Pick<Client, 'lockCount' | 'priceCoef' | 'prixFixes' | 'longueur' | 'prixTenus' | 'remiseDuRituelComplet'>;
    bands: ModelBand[];
    sets: Parameters<typeof pricingOf>[2];
    cats: Parameters<typeof pricingOf>[3];
    byId: Map<string, Service>;
    tousServices: readonly Service[];
    produits: readonly { id: string; priceXof: number }[];
  },
) {
  const pricing = {
    /* Le jour du rendez-vous : un prix tenu se lit à SA date (bascule de janvier 2027). */
    ...pricingOf(ctx.client, ctx.bands, ctx.sets, ctx.cats, appt.date?.slice(0, 10)),
    /* Même ordre que la modale : la longueur figée du rituel prime — relire
       mars ne le retarife pas —, puis celle de la fiche, puis Mi-Long. */
    longueur: appt.longueur ?? ctx.client?.longueur ?? 'mi-long',
  };
  const chosen = apptServices(appt, ctx.byId);
  const personnalise = isPersonalized(pricing) && chosen.length > 0;
  const prixPlein = (sv: Service) =>
    personnalise ? personalPriceXof(sv, pricing, ctx.tousServices, ctx.produits) : prixDeBase(sv, pricing);
  /* Le juge porte aussi les francs d'un geste en francs (5 novembre 2026). */
  const gesteDe: JugeDuGeste = Object.assign((sv: Service) => remiseGestePct(sv, pricing, chosen), {
    xof: (sv: Service) => remiseGesteXof(sv, pricing, chosen),
  });
  return { pricing, chosen, prixPlein, gesteDe };
}

/* ══ LE PRIX DE LA SŒUR QUI VIENT AVEC ELLE — 4 novembre 2026 ═══════════
   Le parcours du foyer : poser pour une tête d'un compte « toujours
   ensemble » pose les autres, chacune au tarif de SA tête (son calibre, sa
   longueur, son âge), par le même calcul que la fenêtre et le Carnet
   (`tarifsDuRituel`, `brutDuRituel`). La remise famille s'y fige en francs,
   hors forfaits, comme sur la tête choisie (J. K. 6 600 F et F. K. 4 400 F à
   22 %, le 4 novembre 2026), et une seule faveur à la fois : un geste offert
   au panier retire la remise. */
export function chiffreDeLaCompagne(o: {
  fiche: Client | undefined;
  serviceIds: readonly string[];
  date: string;
  famPct: number;
  ctx: Omit<Parameters<typeof tarifsDuRituel>[1], 'client'>;
}): { brutXof: number; remiseFamilleXof: number; netXof: number; dureeMin: number; longueur?: LongueurId; prixAVoir: boolean } {
  const ids = [...o.serviceIds];
  const tarifs = tarifsDuRituel({ serviceIds: ids, longueur: o.fiche?.longueur, date: o.date }, { ...o.ctx, client: o.fiche });
  const lignes = lignesAuTarif({ serviceIds: ids, remisesLignes: [] }, o.ctx.byId, tarifs);
  const brutXof = lignes.reduce((n, l) => n + l.net, 0);
  /* Ni les forfaits ni un geste sans remise (le Rituel Sówà™, 4 novembre 2026). */
  const forfaits = lignes.filter((l) => regimeTarifaire(l.sv, o.ctx.cats).k === 'forfait' || gesteSansRemise(l.sv)).reduce((n, l) => n + l.net, 0);
  const pct = unGesteDansLePanier(tarifs.chosen, tarifs.pricing) ? 0 : Math.max(0, o.famPct);
  const remiseFamilleXof = remiseEnFrancsArrondie(Math.max(0, brutXof - forfaits), pct);
  const duree = tarifs.chosen.reduce((n, sv) => n + personalDurationMin(sv, tarifs.pricing), 0);
  return {
    brutXof,
    remiseFamilleXof,
    netXof: Math.max(0, brutXof - remiseFamilleXof),
    dureeMin: Math.max(15, duree || 60),
    longueur: tarifs.chosen.some(suitLongueur) ? tarifs.pricing.longueur : undefined,
    /* Une prestation sur devis, ou une variable que son calibre ne tranche
       pas : le prix se dit au fauteuil, dans SON rendez-vous. */
    prixAVoir: tarifs.chosen.some((sv) => !prixFerme(sv, tarifs.pricing)),
  };
}

/* ══ LE TARIF DE LA TÊTE, UN SEUL CALCUL — 9 octobre 2026 ═══════════════
   Le cas du 9 octobre 2026 (K. K.) : sa reprise du 19 décembre, posée sans
   prix à la clôture, valait 40 000 F dans la fenêtre du rendez-vous et
   28 000 F au Carnet, à la caisse et sur la facture. La fenêtre faisait son
   calcul, les autres lisaient le prix de vitrine. Le prix payé dépendait du
   bouton sur lequel on appuyait.

   La règle, décidée par la direction : un rendez-vous à venir sans prix
   enregistré se lit au tarif de SA tête, par un seul calcul, partout. Ce prix
   se fige au premier geste qui engage de l'argent (honorer, encaisser), voir
   `prixAFiger`. La fenêtre et `apptTotalXof` passent toutes deux par
   `brutDuRituel` : il n'y a plus de formule à elle. */

export type LigneAuTarif = { i: number; sv: Service; plein: number; gestePct: number; net: number };
type TarifsDeLigne = Pick<ReturnType<typeof tarifsDuRituel>, 'prixPlein' | 'gesteDe'>;

/** LES LIGNES D'UN RITUEL AU TARIF D'UN CONTEXTE, alignées sur `serviceIds`
    (une fiche disparue du catalogue est sautée, l'index reste le bon : c'est
    lui qui porte la remise de ligne). */
export function lignesAuTarif(
  rituel: Pick<Appointment, 'serviceIds' | 'remisesLignes'>,
  byId: Map<string, Service>,
  tarifs: TarifsDeLigne,
): LigneAuTarif[] {
  const out: LigneAuTarif[] = [];
  rituel.serviceIds.forEach((id, i) => {
    const sv = byId.get(id);
    if (!sv) return;
    const plein = tarifs.prixPlein(sv);
    const gestePct = tarifs.gesteDe(sv);
    out.push({ i, sv, plein, gestePct, net: netDeLaLigne(plein, gestePct, remiseDeLigne(rituel, i)) });
  });
  return out;
}

/** LE BRUT DU RITUEL : remises de ligne et geste déduits, avant la remise
    globale. LA fenêtre et `apptTotalXof` passent toutes deux par ici. Les
    lignes exceptionnelles (27 décembre 2026) s'y ajoutent à leur prix. */
export function brutDuRituel(
  rituel: Pick<Appointment, 'serviceIds' | 'remisesLignes'> & { lignesLibres?: readonly LigneLibre[] },
  byId: Map<string, Service>,
  tarifs: TarifsDeLigne,
): number {
  return lignesAuTarif(rituel, byId, tarifs).reduce((n, l) => n + l.net, 0) + lignesLibresXof(rituel);
}

/* LA MÉMOIRE DU TARIF. La Synthèse repasse sur tous les rendez-vous à chaque
   rendu : on ne recalcule pas un tarif dont rien n'a bougé. Les écritures sont
   immuables (toute modification d'un rendez-vous crée un nouvel objet), donc
   l'objet lui-même sert de clef, et le WeakMap laisse partir les anciens. Une
   entrée ne vaut que si la fiche, le contexte et le catalogue sont les mêmes
   objets qu'à son calcul. Rien ne dépend de la date du jour. */
type ContexteDuTarif = {
  bands: ReturnType<typeof modelBandsStore.get>;
  sets: ReturnType<typeof bandSetsStore.get>;
  cats: ReturnType<typeof categoriesStore.get>;
  services: ReturnType<typeof servicesStore.get>;
  produits: ReturnType<typeof productsStore.get>;
};
let contexteDuTarif: { refs: readonly unknown[]; ctx: ContexteDuTarif } | null = null;
let fichesDuTarif: { source: readonly Client[]; parId: Map<string, Client> } | null = null;
const memoDuTarif = new WeakMap<Appointment, { fiche: Client; ctx: ContexteDuTarif; byId: Map<string, Service>; brut: number }>();
/* LES MAGASINS NE SE RELISENT PAS À CHAQUE RENDEZ-VOUS — mesuré au banc le
   9 octobre 2026. Une case absente du disque (barèmes d'atelier, catégories,
   produits, réglages, souvent) relit le navigateur à CHAQUE lecture (`store.ts`,
   la semence ne se retient pas) : sept lectures par rendez-vous sans prix,
   et le Carnet passait de 1 649 à 8 097 lectures par clic. Le contexte se lit
   donc UNE fois par passe : il tient jusqu'à la fin du travail synchrone en
   cours (une micro-tâche l'efface), et toute écriture dans l'un des sept
   magasins l'efface aussitôt (abonnement), pour qu'un geste qui écrit puis
   relit dans le même élan voie ce qu'il vient d'écrire. */
let lectureDuTarif: { fiches: Map<string, Client>; ctx: ContexteDuTarif } | null = null;
let abonneAuTarif = false;
const oublieLaLectureDuTarif = () => { lectureDuTarif = null; };
/* LA CLEF DU TARIF, POUR LES ÉCRANS — 9 octobre 2026, relecture. Un écran qui
   mémorise un total (`useMemo`) sur les seuls rendez-vous gardait l'ancien
   chiffre quand une fiche était recomptée ou un barème changé ailleurs : le
   Carnet le savait, le Tableau de bord et les Créances non. La clef monte à
   chaque écriture dans l'un des sept magasins du tarif, sans rien relire
   (un compteur, pas une lecture du navigateur). */
let versionDuTarif = 0;
const ecoutesDuTarif = new Set<() => void>();
const quandLeTarifBouge = () => {
  oublieLaLectureDuTarif();
  versionDuTarif += 1;
  ecoutesDuTarif.forEach((f) => f());
};
function brancheLeTarif(): void {
  if (abonneAuTarif) return;
  abonneAuTarif = true;
  for (const s of [clientsStore, modelBandsStore, bandSetsStore, categoriesStore, servicesStore, productsStore, settingsStore] as const) {
    (s.subscribe as (fn: () => void) => unknown)(quandLeTarifBouge);
  }
}
const ecouteLaClefDuTarif = (fn: () => void) => {
  brancheLeTarif();
  ecoutesDuTarif.add(fn);
  return () => { ecoutesDuTarif.delete(fn); };
};
const laClefDuTarif = () => versionDuTarif;
/** Une clef qui change dès que le tarif d'une tête peut avoir changé (fiches,
    calibres, barèmes d'atelier, catégories, catalogue, produits, réglages).
    À mettre dans les dépendances de tout `useMemo` qui additionne
    `apptTotalXof`, `apptNetXof` ou `apptDueXof` sur des rendez-vous à venir. */
export function useClefDuTarif(): number {
  return useSyncExternalStore(ecouteLaClefDuTarif, laClefDuTarif, laClefDuTarif);
}
function lisLeTarif(): { fiches: Map<string, Client>; ctx: ContexteDuTarif } {
  if (lectureDuTarif) return lectureDuTarif;
  brancheLeTarif();
  const toutes = clientsStore.get();
  if (!fichesDuTarif || fichesDuTarif.source !== toutes) {
    fichesDuTarif = { source: toutes, parId: new Map(toutes.map((c) => [c.id, c] as const)) };
  }
  /* Les réglages ne sont lus que comme clef : suspendre le barème
     (`baremeSuspendu`) change le prix de toute tête. Le contexte garde le
     MÊME objet tant qu'aucune référence n'a changé : la mémoire du tarif,
     qui compare des objets, survit ainsi d'une passe à l'autre. */
  const refs = [modelBandsStore.get(), bandSetsStore.get(), categoriesStore.get(), servicesStore.get(), productsStore.get(), settingsStore.get()] as const;
  if (!contexteDuTarif || refs.some((r, k) => r !== contexteDuTarif!.refs[k])) {
    contexteDuTarif = { refs, ctx: { bands: refs[0], sets: refs[1], cats: refs[2], services: refs[3], produits: refs[4] } };
  }
  lectureDuTarif = { fiches: fichesDuTarif.parId, ctx: contexteDuTarif.ctx };
  queueMicrotask(oublieLaLectureDuTarif);
  return lectureDuTarif;
}

/** Le rendez-vous porte-t-il déjà de l'argent : un versement au journal, une
    somme encaissée, une pièce de règlement ? */
const porteDeLArgent = (a: Pick<Appointment, 'paidXof' | 'payments' | 'invoiceId'>): boolean =>
  (a.paidXof ?? 0) > 0 || (a.payments?.length ?? 0) > 0 || !!a.invoiceId;

/** La fiche et le contexte tarifaire d'un rendez-vous qui se lit au tarif de
    sa tête, ou `undefined` quand la lecture d'avant doit rester. Les gardes
    viennent d'abord et ne lisent aucun magasin : presque tous les rendez-vous
    (honorés, ou à prix enregistré) sortent là sans rien coûter.
    `prixCompris` : on veut le tarif même si un prix est enregistré (les
    POIDS d'une ventilation, jamais un total). */
function contexteDeLaTete(
  a: Appointment,
  byId: Map<string, Service>,
  prixCompris = false,
): { fiche: Client; ctx: ContexteDuTarif } | undefined {
  if (!prixCompris && typeof a.priceXof === 'number') return undefined;
  /* L'ARGENT DÉJÀ REÇU GARDE SA LECTURE — 9 octobre 2026, relecture. Avant
     la correction, la Caisse ne figeait jamais le prix, et l'écran
     d'encaissement seulement au solde complet : un rendez-vous de demain
     réglé d'avance restait « confirmé », sans prix, payé au prix qu'on lisait
     alors. Pour lui, le premier geste d'argent a DÉJÀ eu lieu : le relire au
     tarif de sa tête ferait naître une dette après coup (28 000 F payés,
     40 000 F demandés). Depuis la correction, tout versement fige le prix,
     et ce cas ne naît plus. */
  if (typeof a.priceXof !== 'number' && porteDeLArgent(a)) return undefined;
  if (a.status === 'honoré' || a.status === 'annulé') return undefined;
  if (a.coveredBySub || (a.seriesIndex ?? 1) > 1 || !a.clientId) return undefined;
  /* Jamais un tarif né d'un catalogue vide : il se figerait à zéro. */
  if (!a.serviceIds.some((id) => byId.has(id))) return undefined;
  /* Lus paresseusement, comme `baremeSuspendu` (shared/pricing) : ne pas
     nouer les modules au chargement. Une lecture qui échoue rend la lecture
     d'avant, jamais une erreur à l'écran. */
  try {
    const { fiches, ctx } = lisLeTarif();
    /* La fiche que voit la fenêtre (`useBranchClients`) : non archivée, de la
       branche du rendez-vous. Sinon la fenêtre tarifierait « sans tête » et
       le Carnet « avec ». */
    const fiche = fiches.get(a.clientId);
    if (!fiche || fiche.archived || fiche.branchId !== a.branchId) return undefined;
    return { fiche, ctx };
  } catch {
    return undefined;
  }
}

/** LE TARIF DE SA TÊTE POUR UN RENDEZ-VOUS QUI N'A PAS ENCORE DE PRIX, ou
    `undefined` quand la lecture d'avant doit rester (prix enregistré, argent
    déjà reçu, honoré, annulé, couvert, séance de suite, sans fiche, fiche
    archivée ou d'une autre branche, aucune prestation au catalogue). */
export function tarifDeLaTeteXof(a: Appointment, byId: Map<string, Service>): number | undefined {
  const c = contexteDeLaTete(a, byId);
  if (!c) return undefined;
  const vu = memoDuTarif.get(a);
  if (vu && vu.fiche === c.fiche && vu.ctx === c.ctx && vu.byId === byId) return vu.brut;
  const { fiche, ctx } = c;
  const brut = brutDuRituel(a, byId, tarifsDuRituel(a, {
    client: fiche, bands: ctx.bands, sets: ctx.sets, cats: ctx.cats, byId, tousServices: ctx.services, produits: ctx.produits,
  }));
  memoDuTarif.set(a, { fiche, ctx, byId, brut });
  return brut;
}

/** LES LIGNES DE SA NOTE, UNE PAR PRESTATION — 2 décembre 2026 (« la vue
    calendrier, j'aimerais pouvoir déplier pour voir toute la facture »,
    Yéman). Le même calcul que `tarifDeLaTeteXof`, ligne par ligne, pour un
    rendez-vous pas encore facturé ; ailleurs, le prix de chaque prestation
    pour ce rendez-vous, remise de ligne déduite. Quand leur somme ne tombe
    pas sur `apptTotalXof` (un prix figé, un arrondi), l'écran dit les noms
    sans leurs prix, et le prix du rituel seul : jamais deux chiffres qui se
    contredisent. */
export function lignesDeLaNote(a: Appointment, byId: Map<string, Service>): { i: number; sv: Service; net: number }[] {
  const c = contexteDeLaTete(a, byId);
  if (c) {
    return lignesAuTarif(a, byId, tarifsDuRituel(a, {
      client: c.fiche, bands: c.ctx.bands, sets: c.ctx.sets, cats: c.ctx.cats, byId, tousServices: c.ctx.services, produits: c.ctx.produits,
    })).map((l) => ({ i: l.i, sv: l.sv, net: l.net }));
  }
  return a.serviceIds.flatMap((id, i) => {
    const sv = byId.get(id);
    return sv ? [{ i, sv, net: svcNetForAppt(a, sv, i) }] : [];
  });
}

/** CE QUI SE FIGE AU PREMIER GESTE D'ARGENT — 9 octobre 2026. Rend
    `{ priceXof }` quand le rendez-vous n'a pas de prix et qu'on peut le lire,
    `{}` sinon. À appeler sur la ligne du magasin AVANT que le statut ne passe
    à « honoré » : le prix figé est alors exactement celui que l'écran montrait.
    Une tête connue fige son tarif ; une vente sans fiche fige sa lecture de
    catalogue du jour, le chiffre déjà montré (« un rituel est un fait »).
    Jamais un zéro né d'un catalogue vide. */
export const prixAFiger = (a: Appointment, byId: Map<string, Service>): { priceXof?: number } =>
  typeof a.priceXof === 'number' || (a.seriesIndex ?? 1) > 1 || !a.serviceIds.some((id) => byId.has(id))
    ? {} : { priceXof: apptTotalXof(a, byId) };

/** CE QUE FIGE LE TICKET DE LA CAISSE — 9 octobre 2026, relecture. Le ticket
    pose chaque prestation du rituel à sa part (`partsDuRituelXof`), mais la
    caissière peut ensuite saisir le montant convenu d'une ligne « Devis » ou
    changer une quantité : figer `prixAFiger` gravait alors un autre prix que
    celui que le ticket encaissait (une prestation sur devis à 15 000 F, une
    facture de 55 000 F, un rendez-vous figé à 40 000 F). Une prestation du
    rituel présente au ticket fige donc CE que le ticket dit d'elle (prix
    unitaire × quantité, avant remise) ; une prestation retirée du ticket
    garde sa part, elle reste due. Rien ne change, le prix figé est celui de
    `prixAFiger`. `auTicket` : prestation → montant brut de sa ligne. */
export function prixAFigerAuTicket(
  a: Appointment,
  byId: Map<string, Service>,
  auTicket: ReadonlyMap<string, number>,
): { priceXof?: number } {
  const fige = prixAFiger(a, byId);
  if (fige.priceXof === undefined) return fige;
  const parts = partsDuRituelXof(a, byId);
  const parPrestation = new Map<string, number>();
  a.serviceIds.forEach((id, i) => parPrestation.set(id, (parPrestation.get(id) ?? 0) + (parts[i] ?? 0)));
  let total = 0;
  for (const [id, part] of parPrestation) {
    const auComptoir = auTicket.get(id);
    total += auComptoir === undefined ? part : Math.max(0, Math.round(auComptoir));
  }
  /* Les lignes exceptionnelles (27 décembre 2026) : ce que le ticket en dit (clef « x:<i> »), sinon leur prix. */
  (a.lignesLibres ?? []).forEach((l, i) => {
    const auComptoir = auTicket.get(`x:${i}`);
    total += auComptoir === undefined ? prixDeLaLigneLibre(l) : Math.max(0, Math.round(auComptoir));
  });
  return { priceXof: total };
}

/** LA REMISE FAMILLE QUI SUIT LA VISITE SUIVANTE — 9 octobre 2026, relecture.
    La fenêtre fige la remise famille EN FRANCS (`discountXof` avec le drapeau
    `remiseFamille`, sans pourcentage) ; `sansLaVisite` retire ces francs comme
    une remise du jour. « Reprogrammé depuis l'encaissement » recopiait le prix
    et la remise : passé par `sansLaVisite`, il faisait payer 6 000 F de trop à
    une tête à −15 % (rituel de 40 000 F, 34 000 F demandés avant, 40 000 F
    après). La remise famille appartient à la tête, pas à la visite : elle
    suit, en francs, comme la fenêtre l'a figée. Sans remise famille, le
    drapeau tombe aussi, sinon une remise posée plus tard se dirait « Remise
    famille ».

    SEULE LA PART FAMILLE SUIT — 10 octobre 2026, relecture. `discountXof`
    cumule la part famille, la remise manuelle saisie au même écran, la
    remise d'un code au comptoir et le report d'une pièce. Le recopier entier
    offrait à chaque visite suivante, en cascade, un geste du jour (5 000 F à
    la main, la remise de ROSE15). La fenêtre tient désormais la part famille
    à part (`remiseFamilleXof`) : c'est elle seule qui suit. Un rendez-vous
    d'avant ce champ garde son cumul, moins ce que le comptoir y a marqué
    (`remiseDuComptoirXof`) : on ne sait pas y distinguer la part famille
    d'un geste manuel, on n'invente pas. Jamais plus que le cumul. */
export const remiseFamilleQuiSuit = (
  appt: Pick<Appointment, 'remiseFamille' | 'discountXof' | 'remiseFamilleXof' | 'remiseDuComptoirXof'>,
): Pick<Appointment, 'remiseFamille' | 'discountXof' | 'remiseFamilleXof'> => {
  const cumul = Math.max(0, Math.round(appt.discountXof ?? 0));
  if (!appt.remiseFamille || cumul <= 0) return { remiseFamille: undefined, remiseFamilleXof: undefined };
  if (typeof appt.remiseFamilleXof === 'number') {
    const part = Math.min(cumul, Math.max(0, Math.round(appt.remiseFamilleXof)));
    return part > 0
      ? { discountXof: part, remiseFamille: true, remiseFamilleXof: part }
      : { remiseFamille: undefined, remiseFamilleXof: undefined };
  }
  const part = Math.max(0, cumul - Math.max(0, Math.round(appt.remiseDuComptoirXof ?? 0)));
  return part > 0 ? { discountXof: part, remiseFamille: true } : { remiseFamille: undefined, remiseFamilleXof: undefined };
};

/** LE RITUEL QU'ON DÉS-HONORE GARDE LA LECTURE QU'IL AVAIT — 9 octobre 2026,
    relecture. Un rituel honoré avant la correction, sans prix, se lisait au
    prix de vitrine ; redevenu « confirmé », il passait au tarif de sa tête, et
    le ré-honorer figeait ce nouveau prix : un rituel de septembre soldé à
    28 000 F devait soudain 12 000 F. Le prix se fige donc à la lecture
    d'honoré, AVANT le changement de statut (`prixAFiger` lit la ligne encore
    honorée). Un prix déjà enregistré n'est jamais touché. */
export const rituelDeshonore = (a: Appointment, byId: Map<string, Service>): Appointment => ({
  ...a,
  ...(a.status === 'honoré' ? prixAFiger(a, byId) : {}),
  status: 'confirmé',
});

/** LA PART DE CHAQUE LIGNE DANS `apptTotalXof`, alignée sur `serviceIds` —
    9 octobre 2026. Le ticket de la Caisse posait chaque prestation d'un
    rituel au prix de vitrine : la reprise du cas K. K. y sortait à 28 000 F,
    puis l'honneur figeait 40 000 F, et il restait 12 000 F « dus ». Les poids
    sont les lignes au tarif de la tête quand il s'applique (prix enregistré
    compris : il se répartit alors selon ce que chaque geste vaut pour elle),
    sinon la lecture d'avant. Invariant : la somme des parts égale
    `apptTotalXof`. */
export function partsDuRituelXof(a: Appointment, byId: Map<string, Service>): number[] {
  if ((a.seriesIndex ?? 1) > 1) return a.serviceIds.map(() => 0);
  const c = contexteDeLaTete(a, byId, true);
  const poids = a.serviceIds.map((id, i) => { const sv = byId.get(id); return sv ? svcNetForAppt(a, sv, i) : 0; });
  if (c) {
    const tarifs = tarifsDuRituel(a, {
      client: c.fiche, bands: c.ctx.bands, sets: c.ctx.sets, cats: c.ctx.cats, byId, tousServices: c.ctx.services, produits: c.ctx.produits,
    });
    poids.fill(0);
    for (const l of lignesAuTarif(a, byId, tarifs)) poids[l.i] = l.net;
  }
  /* LA LIGNE EXCEPTIONNELLE (27 décembre 2026) a son prix à elle : elle sort
     du prix à répartir entre les prestations. */
  const libresXof = lignesLibresXof(a);
  if (typeof a.priceXof === 'number') return splitByWeights(Math.max(0, a.priceXof - libresXof), poids);
  /* L'arrondi du code se répartit comme un prix figé : la somme des parts reste `apptTotalXof` (moins les lignes exceptionnelles). */
  return arrondiDuCodeAuRdv(a, byId) > 0 ? splitByWeights(Math.max(0, apptTotalXof(a, byId) - libresXof), poids) : poids;
}

/** CE QUE DIT LA COLONNE MONTANT DU CARNET — le chiffre du bandeau de la
    fenêtre, décision de la direction du 9 octobre 2026 : le prix APRÈS remise
    (le pourcentage du rendez-vous, puis ses francs, ou son forfait), et
    l'ancien prix barré à côté quand il diffère. Les remises de ligne et le
    geste offert sont dans les deux chiffres, comme dans la fenêtre. */
export const montantDuCarnet = (a: Appointment, byId: Map<string, Service>): { montant: number; barre?: number } => {
  const net = apptNetXof(a, byId);
  const brut = apptTotalXof(a, byId);
  return Math.round(brut) !== Math.round(net) ? { montant: net, barre: brut } : { montant: net };
};

export function alignerFacturesDuRituel(
  appt: Appointment,
  byId: Map<string, Service>,
  /* LE PRIX PLEIN DE CHAQUE PRESTATION, AU TARIF DE LA CLIENTE (12 août). La
     première version lisait `svcPriceForAppt` — longueur et catalogue
     seulement : planchers par calibre, tarif au lock et Juste Prix ignorés,
     et une pièce Mini payée 90 000 F se réécrivait « 45 000 + Ajustement
     45 000 ». L'appelant passe désormais SON contexte tarifaire (la modale
     RDV passe le sien, longueur figée comprise) ; le repli reste l'ancien
     calcul pour ne rien casser d'un appel nu. */
  /* LE PRIX PLEIN — celui d'avant le geste de la Maison. Voir `gesteOf`. */
  priceOf: (s: Service) => number = (s) => svcPriceForAppt(appt, s),
  /** LES PRODUITS DE LA GAMME — ce qu'il ne faut JAMAIS réécrire (16 août).
      Le garde des pièces mixtes reconnaissait une ligne de rituel à son NOM
      EXACT au catalogue. Un nom se corrige, et le lien casse alors EN SILENCE,
      pour toujours : la pièce de reprise de Prisca dit « … · shampoing
      apporté » quand le catalogue dit « … · Shampoing apporté », et elle a
      cessé de suivre son rituel sans que rien ne le signale.

      On renverse donc la charge de la preuve : au lieu de reconnaître ce qu'on
      sait reconstruire, on reconnaît ce qu'il faut PRÉSERVER. Un flacon reste
      un flacon quel que soit l'âge de la pièce ; une prestation renommée
      redevient réparable. Sans cette liste, l'ancienne règle stricte
      s'applique — un appel nu ne peut pas faire disparaître un produit. */
  produits: readonly { name: string }[] = [],
  /** LE GESTE DE LA MAISON, EN POURCENTAGE — 16 août 2026.

      « Kèmi doit savoir que le shampoing est à 10 000 F et qu'elle a une
      remise de 100 %. Je ne veux pas simplement le montant 0 F. Je veux que ça
      suive l'écriture qu'il y a sur le RDV » (Yéman).

      La pièce recevait le prix DÉJÀ diminué du geste — donc « 0 F », un cadeau
      rendu invisible. Un cadeau qu'on ne voit pas n'est pas reçu : la cliente
      lit un shampoing gratuit sans savoir qu'il valait 10 000 F. La ligne
      porte désormais le PRIX PLEIN et sa remise, comme la modale du rituel
      l'écrit — `unitXof` × (1 − `discountPct`) vaut exactement ce que la ligne
      valait avant, donc LE TOTAL NE BOUGE PAS. */
  gesteOf: (s: Service) => number = () => 0,
  /** SIMULER — calculer sans rien écrire. Une réparation en masse doit pouvoir
      se MONTRER avant de s'appliquer : c'est la même mécanique qui juge et qui
      répare, donc l'aperçu ne peut pas mentir sur ce qui va se passer. */
  /** LA DEVISE DU COMPTOIR, pour écrire le contenu d'un forfait. Absente, on
      dit les francs de la Maison : c'est en XOF que les tarifs sont saisis. */
  options?: {
    simuler?: boolean; argent?: (x: number) => string;
    /* LE COMPTAGE DE LA TÊTE — 7 septembre 2026. La composition d'un forfait se
       lit AU PRIX DE CETTE TÊTE : au-delà de 250 locks, la reprise Kids passe
       de 15 000 à 20 000 F, et sans lui la pièce afficherait trois lignes qui
       ne font pas son total. Le parent fait l'addition, elle est écrite devant
       lui. Absent, les prix d'annonce. */
    lockCount?: number;
  },
): EcartDeConformite[] {
  const argentDit = options?.argent ?? ((x: number) => fmtMoney(x));
  /* LE LIEN SE LIT DANS LES DEUX SENS — 16 août 2026. On ne le cherchait que
     depuis le RENDEZ-VOUS (`invoiceId`, `payments[].invoiceId`) ; or « Facture
     à envoyer » (`factureAEnvoyer`) pose le lien sur LA PIÈCE — `apptId` — et
     n'écrit rien en retour sur le rituel. Une facture émise par ce chemin était
     donc invisible à l'alignement : elle réclamait indéfiniment les prestations
     du jour de son émission. C'est le second verrou du cas Habibath. */
  const ids = new Set<string>();
  if (appt.invoiceId) ids.add(appt.invoiceId);
  for (const p of appt.payments ?? []) if (p.invoiceId) ids.add(p.invoiceId);
  const liee = (inv: Invoice): boolean => ids.has(inv.id) || inv.apptId === appt.id;
  const services = apptServices(appt, byId);
  /* LES LIGNES EXCEPTIONNELLES (27 décembre 2026) suivent le rituel comme
     ses gestes : une ligne à leur nom, à leur prix (celui d'époque sur une
     pièce émise). */
  const libres = lignesLibresPropres(appt.lignesLibres);
  if (services.length === 0 && libres.length === 0) return [];
  /* Tous les noms de prestations du catalogue — pour reconnaître ce qui, sur
     la pièce, est une ligne de RITUEL (même d'une composition passée). */
  const nomsPrestations = new Set<string>();
  for (const s of byId.values()) nomsPrestations.add(s.name);
  for (const l of libres) nomsPrestations.add(l.libelle);
  const nomsProduits = new Set(produits.map((p) => p.name));

  const conformerLeRituel = (inv: Invoice): Invoice => {
    if (!liee(inv) || inv.kind !== 'facture') return inv;
    /* UNE PIÈCE PAS ENCORE PAYÉE SUIT LE RITUEL, TOTAL COMPRIS — 16 août 2026.
       Le garde ne laissait passer que les factures `payée` : une facture
       ENVOYÉE — donc une réclamation, pas une attestation — restait figée sur
       les prestations du jour de son émission. Yéman a modifié le rituel de
       Habibath, la pièce a continué de réclamer l'ancien.

       La règle d'or ne s'applique QU'À L'ARGENT REÇU : sur une pièce payée, le
       total est intouchable et seules les lignes se reconforment. Sur une pièce
       qui n'a rien encaissé, il n'y a aucun argent à protéger — et une
       réclamation qui ne demande pas ce qui est dû est simplement fausse. Elle
       se réécrit donc ENTIÈREMENT, comme si on l'émettait aujourd'hui. */
    const payee = inv.status === 'payée';
    if (!payee && inv.status !== 'envoyée' && inv.status !== 'brouillon') return inv;
    const total = invoiceTotal(inv);

    if (inv.lines.length === 1 && inv.lines[0].label.startsWith('Règlement ·')) {
      const label = `Règlement · ${apptLabel(appt, byId)}`;
      if (inv.lines[0].label === label) return inv;
      return { ...inv, lines: [{ ...inv.lines[0], label }] };
    }

    /* UN FORFAIT DONNE SON NOM À LA PIÈCE (règle du 8 août) : c'est le prix
       négocié que la cliente relira, pas la composition. On ne le redétaille
       pas — changer les gestes ne change pas ce qu'elle a accepté. */
    if (appt.forfait && inv.lines.length === 1) return inv;

    /* UNE PIÈCE MIXTE NE SE RÉÉCRIT PAS (12 août). Le panier de la Caisse pose
       produits et formations sur LA MÊME facture que le rituel qu'elle solde ;
       la réécrire depuis les seuls services effaçait ces lignes du document
       payé — le flacon disparaissait du PDF, et le papier ne correspondait
       plus au mouvement de stock. On ne reconforme que ce qu'on sait
       reconstruire : si une ligne n'est ni une prestation du catalogue ni
       l'ajustement, la pièce reste entière. */
    /* UNE PIÈCE À UNE SEULE LIGNE EST LE RITUEL LUI-MÊME — 16 août 2026.
       « Quand je modifie une ligne d'un RDV, modifie la ligne en facturation
       même si c'est déjà payé » (Yéman). Le garde du dessus la retenait :
       l'encaissement d'un rituel à PLUSIEURS gestes qui n'a pas pu se détailler
       (acompte, avoir, règlement en deux fois) pose UNE ligne portant les noms
       COLLÉS — « KƆKLƆ™ … + SÍNSIN™ … ». Ce libellé-là n'est le nom d'aucune
       prestation du catalogue : la pièce était donc jugée irreconstructible et
       ne suivait jamais le rituel, quoi qu'on y change.

       Or à ce point du code, une pièce d'UNE ligne ne peut plus être qu'un
       rituel : le règlement partiel (« Règlement · … ») et le forfait sont
       sortis juste au-dessus, et une pièce de produits seuls n'est pas LIÉE à
       un rendez-vous. Elle se reconforme donc — au prix plein de chaque geste,
       l'écart en remise ou en ajustement, et LE TOTAL NE BOUGE PAS D'UN FRANC.
       Le chiffre d'affaires ne bouge pas davantage : il se lit sur le rituel
       (`apptNetXof`), que ceci ne touche pas. */
    const reconstructible = inv.lines.length === 1
      || inv.lines.every((l) => nomsPrestations.has(l.label)
        || l.label === LIGNE_AJUSTEMENT
        /* La règle renversée : ce qui n'est pas un produit de la Gamme est un
           geste, même si son nom a changé depuis. */
        || (nomsProduits.size > 0 && !nomsProduits.has(l.label)));
    if (!reconstructible) return inv;

    /* LES LIGNES DISENT LES VRAIS PRIX, L'ÉCART SE DIT EN REMISE. La première
       version répartissait le total AU PRORATA : 40 000 F sur deux gestes
       donnaient 9 697 et 30 303 — exacts en somme, mais correspondant à aucun
       prix réel (« des prix bizarres qui ne veulent rien dire », Yéman,
       11 août). C'est la présentation de l'ENCAISSEMENT qu'on reproduit :
       chaque prestation à son prix plein, et si leur somme dépasse le total
       payé, l'écart est une remise visible ; si elle est en dessous, une
       ligne d'ajustement le dit (patron de la reprise 0018). Le total, lui,
       ne bouge toujours pas d'un franc. */
    /* ══ UN PRIX DÉJÀ ÉMIS NE SE RETARIFE PLUS — 3 septembre 2026 ═══════
       « Quand je modifie un prix dans mon catalogue pour des raisons de tests
       ou de nouveau prix, ne pas réajuster toutes les lignes des anciennes
       factures. Regardez le KÒKÒ Suivi : je l'ai mis à 500 F et il a remis à
       jour une facture du 31 juillet. Seules les factures à venir prennent ces
       prix » (Yéman).

       `priceOf` REND LE PRIX D'AUJOURD'HUI. C'est ce qu'il faut pour émettre,
       et exactement ce qu'il ne faut pas pour réparer : la pièce du 31 juillet
       s'est retrouvée à réclamer un diagnostic à 500 F parce que le catalogue
       avait changé six semaines plus tard. Un document remis à une cliente est
       une trace, pas une vue : son montant appartient au jour de son émission.

       ON GARDE LE PRIX QUI EST ÉCRIT, ligne par ligne, dès que la pièce est
       sortie de l'état de brouillon. L'alignement continue de faire son
       travail — suivre les prestations du rituel, corriger un libellé, ajouter
       un geste ajouté après coup — mais il ne retouche plus un montant déjà
       annoncé. Une prestation VRAIMENT nouvelle sur la pièce n'a, elle, aucun
       prix d'époque : elle prend celui du jour, faute de mieux, et c'est la
       seule ligne qui bouge.

       UN BROUILLON, LUI, SUIT LE CATALOGUE : il n'a été remis à personne. */
    const emise = inv.status !== 'brouillon';
    const prixDEpoque = new Map<string, number>();
    for (const l of inv.lines) {
      if (!prixDEpoque.has(l.label)) prixDEpoque.set(l.label, l.unitXof);
    }
    /* UNE LIGNE À ZÉRO NE PORTE AUCUN PRIX À PROTÉGER. C'est la marque d'un
       geste écrit avant que la Maison ne montre ses cadeaux : « shampoing
       0 F » au lieu de « 10 000 F, remise 100 % ». La réparer ne change pas
       d'un franc ce que la cliente a payé, et un cadeau qu'on ne voit pas
       n'est pas reçu. Elle se reconstruit donc, comme avant. */
    const pleins = services.map((s) => {
      const tenu = emise ? prixDEpoque.get(s.name) : undefined;
      return tenu !== undefined && tenu > 0 ? tenu : Math.max(0, Math.round(priceOf(s)));
    });
    /* LA REMISE DE LA LIGNE, SUR LA LIGNE. Le geste automatique de la Maison
       (une prestation offerte par la règle du Catalogue) l'emporte quand il
       joue : on ne remise pas ce qui est déjà donné. Sinon c'est la remise
       posée à la main au rituel qui s'écrit — et sa part en FRANCS la suit,
       parce qu'un « 5 000 F de moins » traduit en pourcentage donnerait un
       nombre à virgule que personne ne relit.

       L'index vient de `serviceIds`, pas de `services` : les deux divergent dès
       qu'une fiche a disparu du catalogue, et la remise irait au geste voisin. */
    const posRituel = services.map((sv) => appt.serviceIds.indexOf(sv.id));
    const mains2 = services.map((_, i) => remiseDeLigne(appt, posRituel[i] >= 0 ? posRituel[i] : i));
    /* UN GESTE EN FRANCS S'ÉCRIT EN FRANCS (5 novembre 2026) : « −5 000 F »,
       jamais un pourcentage arrondi qui ferait 6 960 F au lieu de 7 000 F. */
    const gestesEnFrancs = services.map((s) => francsDuGeste(gesteOf, s));
    const gestes = services.map((s, i) => {
      if (gestesEnFrancs[i] > 0) return 0;
      const auto = Math.max(0, Math.min(100, Math.round(gesteOf(s))));
      return auto > 0 ? auto : Math.round(mains2[i].pct);
    });
    const francs = services.map((s, i) => (gestesEnFrancs[i] > 0
      ? gestesEnFrancs[i]
      : (Math.round(gesteOf(s)) > 0 ? 0 : Math.round(mains2[i].xof))));
    /* `gross` est ce que les lignes valent VRAIMENT — geste déduit. C'est lui
       qu'on compare au total payé, sinon le geste serait compté deux fois :
       une fois sur la ligne, une fois dans la remise globale. */
    const prixDesLibres = libres.map((l) => {
      const tenu = emise ? prixDEpoque.get(l.libelle) : undefined;
      return tenu !== undefined && tenu > 0 ? tenu : prixDeLaLigneLibre(l);
    });
    const gross = pleins.reduce((a, p, i) => a + Math.max(0, Math.round(p * (1 - gestes[i] / 100)) - francs[i]), 0)
      + prixDesLibres.reduce((a, p) => a + p, 0);
    /* LE CONTENU DÉJÀ ÉCRIT L'EMPORTE, comme le prix d'époque : une pièce
       remise à quelqu'un est une trace, pas une vue. Une ligne qui n'en porte
       aucun, pièce d'avant ou prestation ajoutée après coup, prend celui
       d'aujourd'hui, faute de mieux. */
    const contenuDEpoque = new Map<string, string[]>();
    for (const l of inv.lines) {
      if (l.detail?.length && !contenuDEpoque.has(l.label)) contenuDEpoque.set(l.label, l.detail);
    }
    const lines: InvoiceLine[] = services.map((s, i) => {
      const dedans = (emise ? contenuDEpoque.get(s.name) : undefined)
        ?? ((s.includes?.length ?? 0) > 0
          ? detailDuForfait(s, byId, argentDit, pleins[i], options?.lockCount)
          : []);
      return {
        id: `il-${inv.id}-${i}`, label: s.name, qty: 1, unitXof: pleins[i], discountPct: gestes[i],
        ...(francs[i] > 0 ? { discountXof: francs[i] } : {}),
        ...(dedans.length > 0 ? { detail: dedans } : {}),
      };
    });
    libres.forEach((l, i) => {
      lines.push({ id: `il-${inv.id}-x${i}`, label: l.libelle, qty: 1, unitXof: prixDesLibres[i], discountPct: 0 });
    });
    let remiseXof: number | undefined;
    if (!payee) {
      /* RIEN N'EST ENTRÉ : la pièce vaut ce que vaut le rituel AUJOURD'HUI —
         mêmes lignes, même remise et même total qu'une facture émise à
         l'instant (`factureAEnvoyer`). Pas de ligne d'ajustement : il n'y a
         pas d'écart à justifier, seulement un montant à réclamer. */
      const net = apptNetXof(appt, byId);
      remiseXof = gross > net ? gross - net : undefined;
    } else if (gross > total) {
      remiseXof = gross - total;
    } else if (gross < total) {
      lines.push({ id: `il-${inv.id}-adj`, label: LIGNE_AJUSTEMENT, qty: 1, unitXof: total - gross, discountPct: 0 });
    }
    /* La remise du compte famille se NOMME sur la pièce — la cliente doit lire
       d'où vient son avantage, pas un « remise » anonyme. */
    const discountLabel = remiseXof && appt.remiseFamille ? 'Remise famille' : undefined;
    /* Idempotent : mêmes prestations, mêmes montants, même remise → on ne
       réécrit rien, la synchronisation n'a pas à porter un faux changement. */
    const deja = inv.lines.length === lines.length
      && (inv.globalDiscountPct ?? 0) === 0
      && (inv.globalDiscountXof ?? 0) === (remiseXof ?? 0)
      && (inv.discountLabel ?? undefined) === discountLabel
      && inv.lines.every((l, i) => l.label === lines[i].label
        && l.qty * l.unitXof === lines[i].unitXof
        && (l.discountPct ?? 0) === lines[i].discountPct
        /* La remise en FRANCS compte aussi — sans elle, corriger un « −20 000 F »
           en « −15 000 F » passait pour « déjà conforme » et ne s'écrivait pas. */
        && (l.discountXof ?? 0) === (lines[i].discountXof ?? 0));
    if (deja) return inv;
    return { ...inv, lines, globalDiscountPct: 0, globalDiscountXof: remiseXof, discountLabel };
  };

  /* LES FRAIS DE LA CARTE RESTENT SUR LA PIÈCE — 21 novembre 2026. Ils ne
     sont pas le rituel : la conformité les met de côté, conforme le reste,
     puis les repose à la fin, intacts. Sans cela, sur une pièce payée, ils
     devenaient une ligne « Ajustement » (le total ne bouge pas) et la
     cliente ne lisait plus ce qu'elle avait payé. */
  const conformer = (inv: Invoice): Invoice => {
    const frais = (inv.lines ?? []).filter(estLigneDeFraisDeCarte);
    if (frais.length === 0) return conformerLeRituel(inv);
    const sansLesFrais: Invoice = { ...inv, lines: inv.lines.filter((l) => !estLigneDeFraisDeCarte(l)) };
    const apres = conformerLeRituel(sansLesFrais);
    return apres === sansLesFrais ? inv : { ...apres, lines: [...apres.lines, ...frais] };
  };

  /* `conformer` rend l'objet REÇU quand il n'a rien à corriger (garde
     d'idempotence plus haut) : l'identité de référence suffit donc à repérer
     ce qui bouge, sans comparer champ par champ. */
  const ecarts: EcartDeConformite[] = [];
  for (const inv of invoicesStore.get()) {
    const apres = conformer(inv);
    if (apres !== inv) ecarts.push({ avant: inv, apres });
  }
  if (!options?.simuler && ecarts.length > 0) invoicesStore.set((prev) => prev.map(conformer));
  return ecarts;
}

/** Le nom d'un forfait ponctuel — « Forfait » quand la Maison n'en a pas donné. */
export const forfaitLabel = (f: NonNullable<Appointment['forfait']>): string => f.nom?.trim() || 'Forfait';

/** Le taux que ce forfait représente, en % du prix plein consenti ce jour-là. */
export const forfaitTauxPct = (f: NonNullable<Appointment['forfait']>): number =>
  f.baseXof > 0 ? Math.max(0, (1 - f.totalXof / f.baseXof) * 100) : 0;

/** Facteur de remise EFFECTIF d'un RDV (0–1) — le pourcentage ET la remise en
    CFA, cette dernière répartie au prorata des prestations. À utiliser pour
    toute ventilation par prestation ou par maître : appliquer seulement
    `discountPct` surévaluerait le chiffre d'affaires dès qu'une remise manuelle
    existe, et les ventilations ne sommeraient plus au net encaissé. */
export const apptDiscountFactor = (a: Appointment, byId: Map<string, Service>): number => {
  const gross = apptTotalXof(a, byId);
  if (gross <= 0) return 0;
  return apptNetXof(a, byId) / gross;
};

/** Acompte CRÉDITABLE : seul un acompte VÉRIFIÉ reçu (depositConfirmed) compte.
    Un acompte simplement demandé (réservation en ligne, RDV pris au comptoir)
    n'a aucune preuve de paiement — le déduire ferait sous-encaisser le salon. */
export const apptDepositCreditXof = (a: Appointment) =>
  (a.depositConfirmed ? a.depositXof ?? 0 : 0);

/** Reste à encaisser : net − acompte VÉRIFIÉ − déjà encaissé (jamais négatif). */
export const apptDueXof = (a: Appointment, byId: Map<string, Service>) =>
  /* `apptPaidXof` lit le JOURNAL des versements quand il existe, et retombe sur
     `paidXof` sinon. Sans cela, des qu'un reglement s'inscrit au journal, cet
     ecran reclamerait un argent deja encaisse. */
  Math.max(0, apptNetXof(a, byId) - apptDepositCreditXof(a) - apptPaidXof(a));

/** État de règlement d'un RDV — support de la pastille payé/partiel/impayé/gratuit. */
export function apptPayState(a: Appointment, byId: Map<string, Service>): 'payé' | 'partiel' | 'impayé' | 'gratuit' {
  const net = apptNetXof(a, byId);
  if (net <= 0) return 'gratuit';
  const due = apptDueXof(a, byId);
  if (due <= 0) return 'payé';
  const paid = (a.paidXof ?? 0) + apptDepositCreditXof(a);
  return paid > 0 ? 'partiel' : 'impayé';
}

export const apptLabel = (a: Appointment, byId: Map<string, Service>) =>
  /* SANS PRESTATION DU CATALOGUE, LE NOM DU FORFAIT — 19 octobre 2026 (le
     cahier papier rattrapé) : un rituel lu « retwist » sur un cahier et que
     le catalogue ne reconnaît pas garde ses mots, au Carnet comme sur sa
     pièce, au lieu d'un tiret. */
  [...apptServices(a, byId).map((s) => s.name), ...lignesLibresPropres(a.lignesLibres).map((l) => l.libelle)].join(' + ') || a.forfait?.nom?.trim() || '—';

/** LE RITUEL DIT À L'ÉCRAN, AVEC SES MOTS EN CLAIR — 1er décembre 2026.
    « Sur la fiche d'une cliente, je ne vois pas que Rituel Sówà™ est le traitement
    anti-poux » (Yéman). `apptLabel` reste NU : il s'écrit dans des libellés
    de facture (« Règlement · … », actions.tsx) et s'y compare. Ce jumeau-ci
    ne sert qu'à l'affichage : « Rituel Sówà™ (traitement anti-poux) + … ». */
/** Ce que la recherche lit d'une prestation : son nom ET ses mots en clair.
    On trouve le Rituel Sówà™ en tapant « poux » (1er décembre 2026). */
const nomEtMotsEnClair = (sv: Service): string => `${sv.name} ${enClairDe(sv)}`.trim();

/* CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : la prestation
   de déplacement ne s'énumère pas avec les soins, elle se dit en un mot au
   bout de la ligne, « · chez elle » ; c'est le seul endroit où toutes les
   lignes du Trône (Calendrier, Carnet, Aujourd'hui, la fiche, la file du
   jour) le lisent. L'adresse va au survol là où l'écran la pose (ditLeLieu). */
export const apptLabelDit = (a: Pick<Appointment, 'serviceIds' | 'forfait'> & { domicile?: Appointment['domicile']; lignesLibres?: Appointment['lignesLibres'] }, byId: Map<string, Service>) => {
  const soins = [...apptServices(a, byId).filter((s) => s.id !== SERVICE_DEPLACEMENT_ID).map(nomDuSoinDit), ...lignesLibresPropres(a.lignesLibres).map((l) => l.libelle)].join(' + ')
    || a.forfait?.nom?.trim() || '';
  if (!estADomicile(a)) return soins || '—';
  return soins ? `${soins} · chez elle` : 'chez elle';
};

/** LE RITUEL RÉSUMÉ EN UNE LIGNE COURTE — pour les pièces où la place est
    comptée (relevé, facture : la colonne PRESTATION tient sur deux lignes).
    `apptLabel` colle TOUS les noms bout à bout ; sur le papier, la ligne était
    coupée net et une cliente lisait « KƆKLƆ · Le Shampoing » en face de
    75 000 F — le prix d'un rituel entier attribué au geste le moins cher
    (constaté par Yéman, 15 août). Ici, au-delà de trois prestations, le compte
    prend la parole : « A + B + 2 autres ». Rien n'est caché en silence. */
export const apptResume = (a: Appointment, byId: Map<string, Service>, max = 3) => {
  const noms = apptServices(a, byId).map((s) => s.name);
  if (!noms.length) return '—';
  if (noms.length <= max) return noms.join(' + ');
  const reste = noms.length - (max - 1);
  return `${noms.slice(0, max - 1).join(' + ')} + ${reste} autres`;
};

/* ══ LES FACTURES QUI ATTENDENT LEUR RÈGLEMENT — 7 septembre 2026 ═══

   « Les 17 factures à régler doivent mener exactement aux 17 » (Yéman).

   LE JUGE VIVAIT DANS LE TABLEAU DE BORD ; la page Factures avait le sien
   (un filtre « envoyée » qui comptait plus large). Deux juges, deux nombres,
   et le bouton menait de l'un à l'autre. Il vit ici, à côté de `apptDueXof`
   qu'il lit, et les deux écrans l'appellent.

   ON ÔTE CELLES DÉJÀ COMPTÉES DANS LES IMPAYÉS ÉCHUS : la même somme lue
   deux fois ferait croire à une dette double. Une pièce est « à régler » quand
   elle est émise, non soldée, et qu'aucun rendez-vous échu ne la porte déjà. */
export function facturesQuiAttendent(
  invoices: readonly Invoice[],
  appts: readonly Appointment[],
  byId: Map<string, Service>,
  branchId: string,
  todayIso: string,
): Invoice[] {
  const portees = new Set(
    appts
      .filter((a) => a.status !== 'annulé' && a.date < todayIso && apptDueXof(a, byId) > 0)
      .map((a) => a.invoiceId)
      .filter((id): id is string => !!id),
  );
  return invoices.filter((i) => i.branchId === branchId && i.kind === 'facture'
    && i.status === 'envoyée' && !portees.has(i.id));
}

/* ---------- Rappel WhatsApp (cloche sur un RDV à venir) ----------
   Un seul endroit pour le message ET la fenêtre du rappel, partagé par
   Le Carnet, le Calendrier et le Tableau de bord — le libellé reste identique
   partout. `due` code l'urgence : « now » = dans l'heure (rappel H-1),
   « soon » = demain (rappel J-1), '' = plus lointain. */
const digitsOf = (p?: string) => (p ?? '').replace(/\D/g, '');

/* LA SIGNATURE A REJOINT `shared/identite` — 22 août 2026. Elle vivait ici,
   à côté du rappel WhatsApp, alors qu'elle appartient à l'identité de la
   Maison : l'écran des avis Google devra la poser sans traverser le carnet
   des clientes. Re-exportée pour les appelants d'avant. */
export { houseSignature };

/* LE TEXTE DU RAPPEL VIT DANS `shared/rappel` — 7 septembre 2026. Il s'écrivait
   ici, dans un fichier d'écran que rien ne relit : quatre lignes collées, une
   date abrégée et l'heure d'un horaire de train. C'est le seul texte de la
   Maison qu'une cliente lit sur son téléphone ; il se juge désormais mot pour
   mot dans `verifie-rappel`. */
export { heureLisible, jourLisible } from '../../../../shared/rappel';

export function apptReminder(
  a: Appointment,
  client: Client | undefined,
  byId: Map<string, Service>,
  picto?: string,
): { href: string | null; due: 'now' | 'soon' | ''; when: string } {
  const t = todayISO();
  const tomorrow = addDaysISO(t, 1);
  /* LE MOMENT SE DIT DANS `shared/rappel`, jamais ici : le texte que la
     cliente lit sur son téléphone se juge mot pour mot dans un harnais, et un
     fichier d'écran n'est pas un endroit où l'on relit une phrase. */
  const moment = { jourIso: a.date, heure: a.time, aujourdhuiIso: t, demainIso: tomorrow };
  const when = momentCourt(moment);
  let due: 'now' | 'soon' | '' = '';
  if (a.date === t) {
    const now = new Date();
    const mins = timeToMin(a.time) - (now.getHours() * 60 + now.getMinutes());
    due = mins >= -15 && mins <= 90 ? 'now' : 'soon';
  } else if (a.date === tomorrow) {
    due = 'soon';
  }
  const digits = digitsOf(client?.phone);
  if (!digits) return { href: null, due, when };
  const first = appelDe(client);
  const msg = texteDuRappel({
    ...moment,
    prenom: first,
    /* UN RITUEL PAR LIGNE. Entre parenthèses au milieu de la phrase, trois
       noms à marque déposée poussaient l'heure hors de l'écran sur un
       téléphone : ce qui compte le plus se lisait en dernier. */
    /* Avec ses mots en clair (25 novembre 2026) : « Rituel Sówà™
       (traitement anti-poux) », elle sait ce qu'elle vient faire. */
    rituels: apptServices(a, byId).map((x) => nomEtEnClair(x.name, x.enClair)),
    maison: maisonNom(),
    picto,
  });
  /* ON NE SORT PAS DU TRÔNE (14 septembre) : la cloche ouvrait `wa.me`,
     donc un message écrit ailleurs dont la Maison ne gardait aucune trace.
     Elle ouvre maintenant la conversation, le rappel déjà écrit dedans. */
  /* LE DIÈSE FAIT PARTIE DU LIEN — 17 septembre 2026. `cheminDeLaConversation`
     rend une ROUTE du Trône, pas une adresse du web. Posée telle quelle dans
     un `href`, le navigateur la résout sur la RACINE du domaine : la cloche
     tombait sur « Site not found » (capture de Yéman). Le Trône route par le
     dièse ; on le pose ICI, pour qu'aucun appelant ne l'oublie. */
  return { href: lienDuFil(digits, msg) ?? '#/conversations', due, when };
}

/** Cloche de rappel WhatsApp : n'apparaît que sur un RDV À VENIR (confirmé ou en
    attente, date ≥ aujourd'hui) d'une cliente avec numéro. Un clic ouvre WhatsApp
    avec le message prêt à envoyer ET consigne le rappel. Réutilisée par Le Carnet,
    le Calendrier et le Tableau de bord.
    Deux rappels distincts par rendez-vous : « j1 » (la veille) et « h1 » (dans
    l'heure). Une fois le J-1 consigné la cloche se met en retrait ; elle se
    RALLUME d'elle-même à l'entrée dans la dernière heure, car le H-1 reste à
    envoyer. Un rappel consigné se renvoie quand même d'un clic — on ne verrouille
    rien, on se souvient seulement. */
export function ReminderBell({
  appt, client, byId, className, size = 15,
}: { appt: Appointment; client?: Client; byId: Map<string, Service>; className?: string; size?: number }) {
  const [sentKeys] = useRemindersSent();
  const { branch } = useBranch(); // le picto de la branche signe le message
  const upcoming =
    (appt.status === 'confirmé' || appt.status === 'en attente') && appt.date >= todayISO();
  const { href, due, when } = apptReminder(appt, client, byId, branch.pictogram ?? undefined);
  if (!upcoming || !client) return null;
  /* Sans numéro sur la fiche, la cloche disparaissait EN SILENCE — et on
     cherchait pourquoi telle cliente n'avait pas la sienne (question de Yéman,
     12 août). Un refus se motive : cloche barrée, pointillée, qui dit ce qui
     manque et mène à la fiche pour poser le numéro. */
  if (!href) {
    return (
      <a
        className={`trc-remind${className ? ` ${className}` : ''}`}
        data-off="1"
        href="#/customers"
        draggable={false}
        onClick={(e) => e.stopPropagation()}
        title={`Pas de numéro sur la fiche, le rappel WhatsApp du RDV ${when} ne peut pas partir. Ouvrez la fiche pour ajouter le numéro.`}
        aria-label="Pas de numéro sur la fiche, ouvrir le carnet de clientes"
      >
        <BellOff size={size} />
      </a>
    );
  }
  const kind: ReminderKind = due === 'now' ? 'h1' : 'j1';
  const sent = sentKeys.includes(reminderKey(appt.id, appt.date, kind));
  const label = kind === 'h1' ? 'dernier rappel (dans l’heure)' : 'rappel de la veille';
  return (
    <a
      className={`trc-remind${className ? ` ${className}` : ''}`}
      data-due={due}
      data-sent={sent ? '1' : undefined}
      href={href}
      /* NI ONGLET NI FENÊTRE : le fil de la Maison vit DANS le Trône. Un
         onglet neuf sur une route interne sortait de l'application. */
      draggable={false}
      onClick={(e) => { e.stopPropagation(); markReminderSent(appt.id, appt.date, kind); }}
      title={sent ? `Rappel déjà envoyé, RDV ${when}. Cliquez pour renvoyer.` : `Rappel WhatsApp, ${label}, RDV ${when}`}
      aria-label={sent ? 'Rappel WhatsApp déjà envoyé, renvoyer' : 'Envoyer un rappel WhatsApp'}
    >
      {sent ? <Check size={size} /> : <Bell size={size} />}
    </a>
  );
}

export function useServicesById(): Map<string, Service> {
  const [services] = useServices();
  return useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
}

export function useBranchClients(): Client[] {
  const { branch } = useBranch();
  const [clients] = useClients();
  return useMemo(() => clients.filter((c) => c.branchId === branch.id && !c.archived), [clients, branch.id]);
}

/** LES RENDEZ-VOUS QUE LA MAISON COMPTE ET LISTE — sans les fiches d'essai
    (7 novembre 2026, shared/essai-pur.ts). Toute la gestion passe par cette
    porte : chiffres, compteurs, listes d'équipe, envois à l'équipe. Pour
    ouvrir ou servir une fiche d'essai (le calendrier qui les montre à la
    demande, la fiche de la cliente, la conversation), `useBranchAppointmentsAvecEssais`. */
export function useBranchAppointments(): Appointment[] {
  const { branch } = useBranch();
  const [appointments] = useRdvsDeLaMaison();
  return useMemo(() => appointments.filter((a) => a.branchId === branch.id), [appointments, branch.id]);
}

/** Le registre entier de la branche, essais compris : pour écrire, pour LA
    cliente, et pour montrer un essai à l'équipe sur demande. */
export function useBranchAppointmentsAvecEssais(): Appointment[] {
  const { branch } = useBranch();
  const [appointments] = useAppointments();
  return useMemo(() => appointments.filter((a) => a.branchId === branch.id), [appointments, branch.id]);
}

/* ---------- Pastilles ---------- */
const STATUS_CLASS: Record<Appointment['status'], string> = {
  'confirmé': 'trc-pill--confirme',
  'en attente': 'trc-pill--attente',
  'honoré': 'trc-pill--honore',
  'annulé': 'trc-pill--annule',
};

/* `rdv` donné (20 novembre 2026) : un rendez-vous suggéré par la Maison, ou
   pris en ligne et pas encore confirmé par elle, ne se dit pas « confirmé »
   (motDuStatut, shared/rendez-vous-en-attente-pur.ts). */
export function StatusPill({ status, rdv }: { status: Appointment['status']; rdv?: Appointment }) {
  const dit = rdv ? motDuStatut(rdv) : null;
  if (dit?.pointilles) return <span className="trc-pill trc-pill--attente est-pointilles">{dit.mot}</span>;
  return <span className={`trc-pill ${STATUS_CLASS[status]}`}>{status}</span>;
}

/* Pastille de règlement — verte (payé), cuivre (partiel), rouge (impayé) ; rien si gratuit. */
export function PayStatusPill({ a, byId }: { a: Appointment; byId: Map<string, Service> }) {
  const state = apptPayState(a, byId);
  if (state === 'gratuit') return null;
  /* copper-700, pas le cuivre brut : à cette taille sur fond clair, le cuivre
     brut tombe à 3,1:1 — sous le seuil AA (4,5:1). */
  const color = state === 'payé' ? 'var(--trf-success)' : state === 'partiel' ? 'var(--copper-700)' : '#8f3b30';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: '0.09em',
        textTransform: 'uppercase',
        borderRadius: 'var(--radius-pill)',
        padding: '2px 7px',
        border: `1px solid ${color}`,
        color,
        whiteSpace: 'nowrap',
        lineHeight: 1.35,
      }}
    >
      {state}
    </span>
  );
}

const SOURCE_LABEL: Record<string, string> = { couronne: 'Ma Couronne', consultation: 'Consultation', trone: 'Le Trône', site: 'Le site', whatsapp: 'WhatsApp' };

export function SourceBadge({ source }: { source?: Appointment['source'] }) {
  if (!source || source === 'trone') return null;
  return <span className={`trc-src ${source === 'consultation' ? 'trc-src--indigo' : ''}`}>{SOURCE_LABEL[source]}</span>;
}

/* ---------- Avatar (photo ou initiales) ---------- */
/** Lit un fichier image et le RÉDUIT avant stockage : la photo part en JSONB
    synchronisé (Supabase) puis vit dans localStorage — une photo de téléphone
    brute (3–5 Mo en base64) saturerait les deux. On la ramène à `max` px de côté,
    en JPEG : un avatar net pèse alors quelques dizaines de Ko. Repli sur le
    data-URL d'origine si le canvas n'est pas disponible. */
/* LA VIGNETTE SUFFIT — 29 août 2026. Ce réducteur écrivait des images de
   512 px dans la fiche cliente, en base64 ; elles s'affichent dans un rond de
   48. Cinquante photos ainsi rangées faisaient 2 874 ko, soit 98,5 % de tout ce
   que l'application télécharge à CHAQUE ouverture, et le trafic mensuel de la
   Maison y passait entier. Le défaut descend donc à `COTE_VIGNETTE` (192 px),
   et rien ne change à l'écran. Voir `shared/photo.ts`.

   L'appel garde son nom et sa signature : un écran qui a besoin d'un plus
   grand côté le passe explicitement et n'est pas touché. */
export async function readImageDownscaled(file: File, max = COTE_VIGNETTE): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    r.readAsDataURL(file);
  });
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image illisible.'));
      i.src = dataUrl;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', QUALITE_VIGNETTE);
  } catch {
    return dataUrl; // un GIF animé ou un format exotique : on garde l'original plutôt que rien
  }
}

export function Avatar({ client, size = 36, ouvrable = false }: {
  client: Pick<Client, 'name' | 'photo'>;
  size?: number;
  /* OUVRIR LA PHOTO (26 août) — un visage en 36 pixels ne se reconnaît pas.
     Opt-in : là où la ligne entière est cliquable (Carnet, Calendrier), on ne
     détourne pas le geste sans le vouloir. */
  ouvrable?: boolean;
}) {
  const [ouverte, setOuverte] = useState(false);
  const initials = client.name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('');
  if (client.photo) {
    const photo = client.photo;
    return (
      <>
        <img
          className="trc-avatar"
          src={photo}
          alt={ouvrable ? `Photo de ${client.name}, agrandir` : ''}
          width={size}
          height={size}
          style={{ width: size, height: size, cursor: ouvrable ? 'zoom-in' : undefined }}
          onClick={ouvrable ? (e) => { e.stopPropagation(); setOuverte(true); } : undefined}
        />
        {ouverte && (
          <div
            role="dialog"
            aria-label={`Photo de ${client.name}`}
            onClick={(e) => { e.stopPropagation(); setOuverte(false); }}
            style={{
              position: 'fixed', inset: 0, zIndex: 4000, background: 'rgba(20,20,27,.92)',
              display: 'grid', placeItems: 'center', padding: 24, cursor: 'zoom-out',
            }}
          >
            <img
              src={photo}
              alt={`Photo de ${client.name}`}
              style={{ maxWidth: '92vw', maxHeight: '82vh', borderRadius: 4, boxShadow: '0 18px 60px rgba(0,0,0,.5)' }}
            />
            <div style={{
              marginTop: 14, fontFamily: 'var(--font-serif)', fontSize: 20, color: '#EFEAE0', textAlign: 'center',
            }}>
              {client.name}
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: '#B9B5C6', marginTop: 4 }}>
                toucher l’écran pour fermer
              </div>
            </div>
          </div>
        )}
      </>
    );
  }
  return (
    <span className="trc-avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials}
    </span>
  );
}

/* ---------- Les locks de la tête, dans la modale du rituel ----------
   ILS APPARTIENNENT À LA FICHE, PAS AU RENDEZ-VOUS : une tête ne change pas de
   nombre de locks d'un rituel à l'autre. Saisis ici, ils s'inscrivent donc sur
   la cliente — et le rituel se retarife aussitôt, puisque le barème du modèle
   les lit.

   L'écriture attend la sortie du champ. À chaque frappe, elle partirait à la
   base : « 3 », « 34 », « 340 » — trois écritures pour un seul chiffre. */
function LocksDeLaTete({ client, calibre }: { client?: Client; calibre?: string }) {
  const initial = client?.lockCount != null ? String(client.lockCount) : '';
  const [draft, setDraft] = useState(initial);
  const [focused, setFocused] = useState(false);
  /* LE BROUILLON SUIT LA FICHE — même patron que la cellule de la liste
     (LocksCell). Sans cela, il gardait sa valeur DE MONTAGE : changer de
     cliente dans la même modale montrait les locks de la précédente, et un
     comptage corrigé sur la fiche à côté n'apparaissait jamais ici — les deux
     champs parlaient de la même tête sans se lire (constaté le 11 août). Hors
     focus seulement : on n'écrase pas une frappe en cours. */
  useEffect(() => {
    if (!focused) setDraft(client?.lockCount != null ? String(client.lockCount) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client?.id, client?.lockCount, focused]);

  /* UNE TÊTE LUE « CHEVEU LIBRE » N'A PAS DE LOCKS À COMPTER — 19 décembre 2026.
     Le champ se tait ; la couronne se dit juste au-dessus (`CouronneDeLaTete`),
     et le menu de la modale suit déjà la règle `cheveu-libre-pur`. */
  if (verdictCheveu(client) === 'libre') return null;

  const inscrire = () => {
    setFocused(false);
    if (!client) return;
    const t = draft.trim();
    if (t === '') {
      if (client.lockCount === undefined) return;
      clientsStore.set((prev) => prev.map((c) => (c.id === client.id ? { ...c, lockCount: undefined } : c)));
      return;
    }
    const n = Math.round(Number(t.replace(/[^\d]/g, '')));
    /* Une saisie qui n'est pas un compte ne s'écrit pas — on remet ce que la
       fiche portait plutôt que d'effacer en silence. */
    if (!Number.isFinite(n) || n <= 0) { setDraft(initial); return; }
    if (n === client.lockCount) return;
    clientsStore.set((prev) => prev.map((c) => (c.id === client.id ? { ...c, lockCount: n } : c)));
  };

  return (
    <Field label="Ses locks">
      <Input
        value={draft}
        inputMode="numeric"
        disabled={!client}
        placeholder={client ? 'à compter' : '—'}
        onFocus={() => setFocused(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={inscrire}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
        style={{ textAlign: 'right' }}
      />
      <div style={{ fontSize: 10, color: 'var(--ink-soft)', marginTop: 5, lineHeight: 1.45 }}>
        {!client ? 'Cliente de passage' : calibre ?? 'Sans eux, prix « dès »'}
      </div>
    </Field>
  );
}

/* ══ QUELLE TÊTE RÉSERVE — 19 décembre 2026 ════════════════════════════
   « Il faut un travail dans le Trône pour distinguer quel genre de cliente
   réserve : est-ce une tête de locks ou une tête d'afro ? » (Yéman).

   La modale du rendez-vous montrait déjà le menu du cheveu libre ; elle ne
   disait rien pour une tête à locks, ni pour une tête muette, et la main ne
   pouvait pas répondre ici. Ce bloc dit le verdict et le pose d'un toucher,
   sur la fiche (`clientsStore`) : le menu suit aussitôt, par la même règle
   que Ma Couronne. Rien dit laisse tout ouvert — la Maison ne retire rien
   sans savoir ; le bloc le dit et demande la réponse. */
function CouronneDeLaTete({ client }: { client?: Client }) {
  /* LA QUESTION NE SE POSE À UNE FICHE QUI A DÉJÀ PARLÉ — 19 décembre 2026 :
     « si la fiche cliente est déjà créée dans le Trône et le choix est fait,
     ne pas poser la question » (Yéman). Le verdict se lit, et « Changer »
     reste là, à côté, pour celle qui veut corriger. */
  const [change, setChange] = useState(false);
  if (!client) return null;
  const verdict = verdictCheveu(client);
  const pose = (k: Cheveu) => { clientsStore.set((prev) => prev.map((c) => (
    c.id === client.id ? { ...c, cheveu: c.cheveu === k ? undefined : k } : c
  ))); setChange(false); };
  if (verdict !== 'inconnu' && !change) {
    return (
      <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span className="trc-rdv3__meta">
          {verdict === 'locks'
            ? (client.cheveu
              ? 'Tête à locks : toute la Maison lui est ouverte.'
              : 'Tête à locks, lue par son comptage : toute la Maison lui est ouverte.')
            : 'Tête afro, cheveu libre : le Studio et le plateau lui sont montrés, pas l’Atelier des locks.'}
        </span>
        <button type="button" className="trc-rdv3__lien" onClick={() => setChange(true)}>Changer</button>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 8, display: 'grid', gap: 5 }}>
      <span className="trc-rdv3__petit" style={{ letterSpacing: '.08em', textTransform: 'uppercase', fontSize: 10 }}>
        Quelle tête réserve ?
      </span>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {(['locks', 'libre'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`tre-chip ${client.cheveu === k ? 'is-on' : ''}`}
            aria-pressed={client.cheveu === k}
            style={{ fontSize: 11.5 }}
            onClick={() => pose(k)}
          >
            {CHEVEU_AU_TRONE[k]}
          </button>
        ))}
        {verdict === 'locks' && !client.cheveu && (
          <span className="trc-rdv3__meta">lue à locks par son comptage</span>
        )}
      </div>
      <span className="trc-rdv3__meta">
        {verdict === 'locks'
          ? 'Tête à locks : toute la Maison lui est ouverte.'
          : verdict === 'libre'
            ? 'Tête afro, cheveu libre : le Studio et le plateau lui sont montrés, pas l’Atelier des locks.'
            : 'Rien dit : la Maison ne retire rien. Dites-le pour que le menu de prestations suive.'}
      </span>
    </div>
  );
}

/* ---------- Tiroir latéral ----------
   LA LARGEUR SE RETIENT. Le tiroir tenait 680 px, dessiné pour un portable ; sur
   l'écran du comptoir il laissait les deux tiers de la page vides et obligeait à
   faire défiler une fiche qui aurait tenu d'un coup d'œil. Le choix est gardé
   d'une fiche à l'autre : le régler à chaque ouverture, ce serait ne pas l'avoir
   réglé. */
export const ficheElargieStore = createStore<boolean>('mnd_fiche_elargie', false);

export function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const [elargi, setElargi] = useStore(ficheElargieStore);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div className="trc-drawer-veil" onClick={onClose} />
      <div className={`trc-drawer${elargi ? ' is-large' : ''}`}>
        <button
          type="button"
          className="trc-drawer__wide"
          onClick={() => setElargi((v) => !v)}
          title={elargi ? 'Revenir au tiroir étroit' : 'Occuper toute la largeur de l’écran'}
        >
          {elargi ? 'Réduire' : 'Élargir'}
        </button>
        {children}
      </div>
    </>
  );
}

/* ---------- Créneaux 08:30 → 21:30 ----------
   Toute l'amplitude d'ouverture possible (le samedi ferme à 20h, certains
   soirs plus tard) : la liste s'arrêtait à 17:30, d'où l'impossibilité de
   poser un rendez-vous en soirée. La modale accepte de toute façon une heure
   hors liste (option injectée), mais le menu doit couvrir les heures réelles.
   16 novembre 2026 : plus aucun rendez-vous avant 08:30 (Yéman), le menu
   commence donc là (`PREMIER_RENDEZ_VOUS_MIN`, `shared/agenda-pur.ts`). */
export const TIME_SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let m = PREMIER_RENDEZ_VOUS_MIN; m < 22 * 60; m += 30) out.push(hhmmDeMinutes(m));
  return out;
})();

/* ---------- Modale rendez-vous — création & modification ---------- */
/* UNE PASTILLE DE CHOIX — la même partout dans la modale de rendez-vous.

   Elle porte son style AVEC ELLE, et c'est tout l'objet : les pastilles
   utilisaient `trv-palier-chip`, une classe qui vit dans `vente.css`. Cette
   feuille n'est chargée que sur les écrans de Vente — jamais sur le Carnet, le
   Calendrier ni le Tableau de bord, qui ouvrent pourtant la même modale. Les
   pastilles y restaient brutes et « actif » ne peignait rien : on désignait des
   mains et une longueur sans jamais voir lesquelles étaient retenues, alors
   qu'elles commandent la commission, la prime et le prix.

   Une modale partagée par quatre écrans ne peut pas dépendre de la feuille d'un
   domaine. */
/* LES QUATRE PALIERS DE LA MODALE (14 août, maquette validée). Un rendez-vous
   se lit comme une phrase — qui, quoi, quand, combien — et les numéros disent
   une vraie séquence : l'ordre dans lequel la main remplit, et celui dans
   lequel on relit un rituel au comptoir. */
/** « 1 h 30 » · « 45 min » — la durée d'un rituel, dite court. Exportée le
    2 novembre 2026 : « Son prochain rituel » à la Caisse la dit pareil. */
export const fmtDureeCourte = (min: number): string => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m}` : `${h} h`;
};

function PalierRdv({ n, titre, aide }: { n?: number; titre: string; aide?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
      {n !== undefined && <span style={{
        flex: 'none', width: 21, height: 21, borderRadius: '50%', border: '1px solid var(--color-copper)',
        color: 'var(--copper-700)', fontFamily: 'var(--font-serif)', fontSize: 11.5,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      }}>{n}</span>}
      <span style={{ fontFamily: 'var(--font-serif)', fontSize: 17, color: 'var(--color-indigo)' }}>{titre}</span>
      {aide && <span className="mnd-muted" style={{ fontSize: 11.5, marginLeft: 'auto' }}>{aide}</span>}
    </div>
  );
}

/* UN VOLET DU « + RDV » — 28 octobre 2026 (maquette HAgAvCcs…). Les
   rangées Qui / Quoi / Quand ont quitté l'écran : la prestation, le moment
   et le reste s'ouvrent, au besoin, sous trois boutons. Le corps reste MONTÉ
   quand il se replie (`hidden`) : une note à moitié écrite, un bilan en
   cours ou des locks qu'on saisit ne se perdent pas en ouvrant le voisin. */
function VoletRdv({ ouvert, titre, children }: { ouvert: boolean; titre: string; children: ReactNode }) {
  return (
    <section className="trc-rdv4__volet" aria-label={titre} hidden={!ouvert}>
      {children}
    </section>
  );
}

function ChipChoix({ actif, onClick, title, children, petit }: {
  actif: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
  petit?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={actif}
      onClick={onClick}
      style={{
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        background: actif ? 'var(--color-copper)' : 'var(--surface-card)',
        color: actif ? 'var(--color-ivoire)' : 'var(--color-indigo)',
        border: `1px solid ${actif ? 'var(--color-copper)' : 'var(--hairline)'}`,
        borderRadius: 4,
        padding: petit ? '4px 11px' : '10px 14px',
        fontFamily: petit ? 'var(--font-sans)' : 'var(--font-serif)',
        fontSize: petit ? 11.5 : 15,
        transition: 'var(--transition-base)',
      }}
    >
      {actif && <span aria-hidden="true" style={{ fontSize: petit ? 10 : 12 }}>✓</span>}
      {children}
    </button>
  );
}

export type RdvInitial = Partial<Pick<Appointment, 'clientId' | 'serviceIds' | 'date' | 'time' | 'master' | 'note'>>
  /** Le rituel déjà facturé dont ce nouveau rendez-vous est la séance suivante
      (15 août) — la modale s'ouvre déjà rattachée, il ne reste que la date. */
  & { suiteDe?: string }
  /** « PLANIFIER LA SÉANCE » D'UN DEVIS ACCEPTÉ — 1er décembre 2026 (C12) : le
      rendez-vous créé porte son devis (`devisId`) et ses remises ; la Maison
      choisit le jour. Plus aucun rendez-vous posé d'office à 09:00. */
  & Partial<Pick<Appointment, 'devisId' | 'discountPct' | 'discountXof'>>
  /** UNE VENUE D'APRÈS (Rubis, lot 3b) : la semaine N du devis `devisId`. */
  & Partial<Pick<Appointment, 'semaineDuDevis'>>
  /** LE PRIX DU DEVIS (30 décembre 2026) : le prix plein de chaque soin et sa
      remise de ligne, tels qu'elle les a acceptés (`prixDuDevisAuCarnet`). */
  & Partial<Pick<Appointment, 'remisesLignes'>> & { prixDuDevis?: Record<string, number> };

const RDV_STATUSES: Appointment['status'][] = ['en attente', 'confirmé', 'honoré', 'annulé'];
const NOMS_DES_JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
/** « Mireille Adjovi » → « MA ». */
const initialesDe = (nom: string): string => nom.trim().split(/\s+/).slice(0, 2).map((m) => m.charAt(0)).join('').toUpperCase();

/* ══ LA PORTE DU FOYER, OUVERTE DE PARTOUT — 2 septembre 2026 ═══════
   La modale du rendez-vous est montée à DIX endroits : la fiche, le carnet, le
   calendrier, les appels, les consultations, la barre du haut. Passer le geste
   en propriété obligeait à câbler chacun d'eux, et le lien ne paraissait donc
   qu'à un seul — celui par lequel personne n'était passé.

   L'HÔTE SE DÉCLARE UNE FOIS, dans la coquille, et la modale l'appelle sans
   savoir qui il est. Le sens des dépendances reste unique : l'écran du foyer
   connaît celui-ci, jamais l'inverse. */
let hoteDuFoyer: ((clientId: string) => void) | null = null;
export const poseLHoteDuFoyer = (fn: ((clientId: string) => void) | null) => { hoteDuFoyer = fn; };
export const foyerEstServi = () => hoteDuFoyer !== null;
export const demandeLeFoyer = (clientId: string) => hoteDuFoyer?.(clientId);

/** LE REGARD DÉDUIT, ÉCRIT DES DEUX CÔTÉS (10 octobre 2026) : l'acte dit quel
    Regard il a déduit et combien, le Regard dit de quel acte. Un Regard ne se
    déduit qu'une fois (`shared/regard-deduit-pur`). */
const marqueLaDeduction = (acteId: string, d: RegardADeduire): void => {
  appointmentsStore.set((prev) => prev.map((x) => {
    if (x.id === acteId) return { ...x, regardDeduit: { apptId: d.kokoId, xof: d.xof } };
    if (x.id === d.kokoId) return { ...x, deduitSur: acteId };
    return x;
  }));
};

/* LES GESTES QUI SUIVENT LE PAIEMENT, CHARGÉS À LA DEMANDE (les Portes du
   paiement, V6, 15 décembre 2026) : `actions` importe déjà ce fichier ; un
   import direct ferait une boucle. */
const GestesDuRendezVous = lazy(() => import('./GestesDuRendezVous'));
type ProprietesDuRdv = {
  onClose: () => void;
  sansPrix?: boolean;
  initial?: RdvInitial;
  appt?: Appointment;
  title?: string;
  onEncaisser?: (a: Appointment) => void;
  onEnDirect?: (a: Appointment) => void;
};

/* ══ APRÈS LA POSE — 28 octobre 2026 ══════════════════════════════════
   L'écran « posé » offre « Un autre rendez-vous » et « Le modifier » sans
   fermer la fenêtre : la fiche repart à neuf (une nouvelle clé), ou rouvre
   au même écran le rendez-vous qu'on vient de poser. */
/** Le chemin de sa consultation, elle déjà assise (Rubis, lot 4a) : le Carnet
    et la fiche du rendez-vous du jour y mènent. */
export const lienDeLaConsultation = (clientId: string, jour?: string): string =>
  `/la-consultation?cliente=${encodeURIComponent(clientId)}${jour ? `&jour=${encodeURIComponent(jour)}` : ''}`;

export function RdvModal(p: ProprietesDuRdv) {
  const [tour, setTour] = useState<{ n: number; appt?: Appointment }>({ n: 0 });
  return (
    <RdvModalCorps
      key={tour.n}
      {...p}
      appt={tour.n ? tour.appt : p.appt}
      initial={tour.n ? undefined : p.initial}
      title={tour.n ? undefined : p.title}
      onAutreRdv={() => setTour((t) => ({ n: t.n + 1 }))}
      onModifier={(a) => setTour((t) => ({ n: t.n + 1, appt: a }))}
    />
  );
}

function RdvModalCorps({
  onClose,
  initial,
  appt,
  title,
  onEncaisser,
  onEnDirect,
  sansPrix,
  onAutreRdv,
  onModifier,
}: {
  /** Après la pose : un autre rendez-vous, ou celui-ci à modifier. */
  onAutreRdv?: () => void;
  onModifier?: (a: Appointment) => void;
  onClose: () => void;
  /** LA FICHE SANS SES MONTANTS. Un maître ouvre le rituel pour lire sa
      journée et désigner ses mains, pas pour lire le chiffre de la Maison.
      Le prix de chaque prestation, le total, la remise et l'acompte se
      taisent alors — le reste de la fiche fonctionne à l'identique. */
  sansPrix?: boolean;
  initial?: RdvInitial;
  /** Rendez-vous existant — la modale passe en mode modification (statut, suppression). */
  appt?: Appointment;
  title?: string;
  /** Encaisser depuis la modale — n'apparaît qu'en modification d'un RDV existant. */
  onEncaisser?: (a: Appointment) => void;
  /** « En direct » depuis la modale (25 novembre 2026) : son devis et son
      règlement. L'écran qui ouvre la modale ouvre aussi la fenêtre : elle ne
      s'importe pas ici, `EnDirect` lit déjà ce fichier. */
  onEnDirect?: (a: Appointment) => void;
}) {
  const { branch, currency } = useBranch();
  const clients = useBranchClients();
  const branchAppts = useBranchAppointments();
  const [services] = useServices();
  /* Les produits de la Gamme — une composition de forfait peut en porter, et
     le moteur les compte désormais (12 août). */
  const [produitsGamme] = useProducts();
  const byId = useServicesById();

  /* ══ LA VIE DU RENDEZ-VOUS — 13 septembre 2026 ═══════════════════════
     « Quand je clique un rendez-vous, je dois retrouver quand il a été créé,
     par qui, comment il a été tamponné, tout » (Yéman). Le tampon de
     naissance en tête, l'onglet « Sa vie » à côté, lus dans la trace signée
     par la base (0092). La direction seule : la base refuse les autres. */
  const estDirection = useEstDirection();
  /* Un rendez-vous encaissé emporte ses factures payées : LE SOUVERAIN SEUL
     (4 novembre 2026, règle 5 de la clôture), comme la base : 0156 lui réserve
     l'effacement d'une pièce payée (contre-relecture du 15 décembre 2026,
     constat 1 : ouvert au gérant, la pièce était refusée et le reste passait). */
  const souverainDuRdv = useMaTeteDuRdv()?.role === 'souverain';
  /* Ce que la personne connectée peut faire de l'argent (voir les prix, la
     Caisse, Factures) : le même juge que les écrans (V6). */
  const droits = useDroitsDeLaCaisse();
  const navigate = useNavigate();
  const [piecesDeLaFiche] = useStore(invoicesStore);
  const [vueDeLaFiche, setVueDeLaFiche] = useState<'rdv' | 'vie' | 'siens'>('rdv');
  const vie = useVieDuRendezVous(appt, estDirection);

  /* ══ LA CASE ATTEND, ELLE NE DEVINE PAS — 2 septembre 2026 ═════════
     « Quand je veux prendre un nouveau rendez-vous, j'ai toujours un nom qui est
     pris et rempli dans la case. J'aimerais que cette case soit vierge quand
     c'est quelque chose de nouveau » (Yéman).

     LA PREMIÈRE CLIENTE DU REGISTRE SE POSAIT TOUTE SEULE. Un nom déjà écrit
     dans un formulaire neuf n'est pas une commodité, c'est un piège : il suffit
     d'oublier de le changer pour poser le rendez-vous d'une autre, et l'écran
     avait l'air rempli correctement. La Maison n'a aucune raison de croire que
     la personne devant le comptoir est la première par ordre alphabétique.

     `initial?.clientId` RESTE : quand on ouvre le rendez-vous DEPUIS une fiche,
     la tête est connue et la poser n'est pas deviner. */
  const [clientId, setClientId] = useState(appt?.clientId ?? initial?.clientId ?? '');
  /* SES RENDEZ-VOUS, SANS QUITTER LE SIEN — 24 octobre 2026 (« je veux accéder
     à ses anciens RDV et pouvoir les modifier à tout moment sans changer
     d'écran », Yéman). L'onglet liste ses rendez-vous ; chacun s'ouvre
     PAR-DESSUS celui-ci (`autre`), et le fermer ramène ici, la saisie
     intacte. Voir ses-rendez-vous-pur.ts. */
  const sesRdv = useMemo(() => (clientId ? branchAppts.filter((a) => a.clientId === clientId) : []), [clientId, branchAppts]);
  /* LE PARENT QUI A PRIS LE RENDEZ-VOUS — 27 octobre 2026. Sur une fiche à
     deux numéros, le choix touché ; vide = celui du dernier rendez-vous, sinon
     le premier numéro (numero-a-prevenir-pur.ts). */
  const [numeroAPrevenir, setNumeroAPrevenir] = useState(appt?.numeroAPrevenir ?? '');
  const [autre, setAutre] = useState<{ appt?: Appointment; initial?: RdvInitial } | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>(appt?.serviceIds ?? initial?.serviceIds ?? []);
  /* LES LIGNES EXCEPTIONNELLES (27 décembre 2026) : un libellé et un prix, hors
     catalogue, à la main. Ce qui s'enregistre passe par `lignesLibresPropres`. */
  const [lignesLibres, setLignesLibres] = useState<LigneLibre[]>(appt?.lignesLibres ?? []);
  /* LES MAINS, prestation par prestation. Un tableau parallele a `serviceIds` :
     le rituel peut porter deux fois le meme geste, et pas forcement par les
     memes personnes. Vide sur une ligne = on retombe sur le maitre assigne. */
  const [mains, setMains] = useState<string[][]>(appt?.mains ?? []);
  /* LES PLIS (14 août, maquette validée par Yéman). Neuf fois sur dix c'est le
     maître au fauteuil qui exécute, et la note du carnet reste vide : ces deux
     blocs occupaient pourtant la moitié de l'écran. Ils se replient — et
     s'ouvrent d'eux-mêmes quand ils portent déjà quelque chose. */
  const [mainsOuvertes, setMainsOuvertes] = useState<string[]>([]);
  /* LES OFFRES, pour le mercredi de la Maison (2 novembre 2026). LE PASSÉ NE
     BOUGE PAS : un rendez-vous honoré, payé en tout ou en partie, ou déjà
     remisé au comptoir garde ses remises telles qu'elles sont. Le mercredi
     ne s'y repose pas (la Caisse l'a peut-être déjà accordé en francs) et ne
     s'en retire pas. */
  const [offresDeLaMaison] = useOffers();
  const rdvFige = !!appt && (appt.status === 'honoré' || apptPaidXof(appt) > 0 || (appt.remiseDuComptoirXof ?? 0) > 0);
  /* LES REMISES DE LIGNE — tableau parallèle à `serviceIds`, comme les mains.
     CELLES DE LA MAIN, depuis le 2 novembre 2026 : les −15 % du mercredi se
     reposent à chaque rendu selon la date (`remisesL`, plus bas). Celle d'un
     geste sans remise (le Rituel Sówà™, 4 novembre 2026) ne revient pas. */
  const [remisesALaMain, setRemisesL] = useState<({ pct?: number; xof?: number } | null)[]>(
    () => (!appt ? (initial?.remisesLignes ?? []) : rdvFige ? (appt.remisesLignes ?? [])
      : remisesHorsDuGesteSansRemise(remisesDeLaMainDuRdv(appt, offresDeLaMaison), appt.serviceIds, (id) => gesteSansRemise(byId.get(id)))),
  );
  /* « Ne pas l'appliquer » : le comptoir garde la main, et son choix tient. */
  const [mercrediEcarte, setMercrediEcarte] = useState<boolean>(!!appt?.horsOffreDuJour);
  /* LE REGARD DÉDUIT (10 octobre 2026) : posé d'un geste, écrit à l'enregistrement. */
  const [deduction, setDeduction] = useState<RegardADeduire | null>(null);
  const [remisesOuvertes, setRemisesOuvertes] = useState<string[]>([]);
  /* LE DÉPLACEMENT D'UNE LIGNE, EN UN SEUL ENDROIT. Chaque tableau marqué
     « parallèle à `serviceIds` » ci-dessus doit bouger ici, et le harnais
     `verifie-la-remise-suit-sa-prestation` refuse qu'un seul y manque. Les
     tableaux sont d'abord RENORMALISÉS sur la longueur courante : ils sont
     souvent plus courts que les prestations, parce qu'on ne pose une main ou
     une remise que là où il y en a une. */
  const bougeLaLigne = (pos: number, vers: number | null) => {
    if (pos < 0) return;
    setServiceIds((ids) => rangeeBougee(ids, pos, vers));
    setMains((prev) => rangeeBougee(serviceIds.map((_, k) => prev[k] ?? []), pos, vers));
    setRemisesL((prev) => rangeeBougee(serviceIds.map((_, k) => prev[k] ?? null), pos, vers));
  };
  /* POSER UN RITUEL ENTIER remet les tableaux parallèles à zéro : les mains
     disent QUI a travaillé ce jour-là, et une remise consentie sur l'ancienne
     liste n'a aucun sens sur la nouvelle. Les laisser en place les collait à
     des positions, donc à d'autres prestations. */
  const poseLesPrestations = (ids: string[]) => {
    setServiceIds(ids);
    setMains([]);
    setRemisesL([]);
  };
  /* ══ CHEZ ELLE — 8 décembre 2026, « Maison MND at your home » ═══════════
     « La Maison vient chez la cliente, mêmes prestations à la carte, mêmes
     prix, plus 15 000 F de déplacement » (Yéman). Un interrupteur dans le
     volet du jour et du maître ; allumé, la prestation de déplacement (HOME·DEP,
     son prix au catalogue) rejoint les prestations et `domicile` s'écrit avec
     l'adresse ; éteint, elle s'en va et `domicile` disparaît. La durée et le
     prix suivent le catalogue comme pour toute prestation. Le déplacement se
     pose À LA FIN des prestations, pour ne décaler ni les mains ni les remises
     de ligne (tableaux parallèles) ; le retirer retire sa rangée aux deux. */
  const [chezElle, setChezElle] = useState<boolean>(() => estADomicile(appt));
  const [adresseDomicile, setAdresseDomicile] = useState<string>(() => adresseDuDomicile(appt, clients.find((c) => c.id === (appt?.clientId ?? initial?.clientId ?? ''))));
  const deplacementAuCatalogue = byId.has(SERVICE_DEPLACEMENT_ID);
  const basculeChezElle = () => {
    const allume = !chezElle;
    setChezElle(allume);
    if (allume) {
      if (!adresseDomicile.trim()) setAdresseDomicile(adresseDuDomicile(undefined, clients.find((c) => c.id === clientId)));
      if (deplacementAuCatalogue) setServiceIds((prev) => avecLeDeplacement(prev));
      return;
    }
    const pos = serviceIds.indexOf(SERVICE_DEPLACEMENT_ID);
    setServiceIds((prev) => sansLeDeplacement(prev));
    if (pos >= 0) {
      setMains((prev) => serviceIds.map((_, k) => prev[k] ?? []).filter((_, k) => k !== pos));
      setRemisesL((prev) => serviceIds.map((_, k) => prev[k] ?? null).filter((_, k) => k !== pos));
    }
  };
  /* Ce qui s'écrit sur le rendez-vous : l'adresse quand il y en a une, un objet vide sinon (le drapeau suffit). */
  const domicileAEcrire = chezElle ? { ...(adresseDomicile.trim() ? { adresse: adresseDomicile.trim() } : {}) } : undefined;
  /* ══ LA DERNIÈRE REPRISE — 23 décembre 2026 ══════════════════════════════
     « Ajoute la ligne au RDV automatiquement au Trône aussi » (Yéman). Le
     site, Ma Couronne et Opale posent la question et le serveur pose la ligne
     « Repousse de plus de 8 semaines » (SUP·41) ; au Trône, l'équipe l'ajoutait
     à la main depuis le catalogue. La fenêtre pose désormais la même question
     dès qu'une reprise est choisie : « plus de 8 semaines » ajoute la ligne du
     catalogue À LA FIN des prestations (comme le déplacement : ni les mains ni
     les remises de ligne ne bougent), toute autre réponse la retire par
     `bougeLaLigne`, qui emporte sa rangée dans les tableaux parallèles. La
     ligne est la vérité : un rendez-vous relu qui la porte dit « plus de 8 » ;
     sans elle, la pastille reste éteinte (la réponse « 6 à 8 » d'une cliente
     du site n'est pas gardée ici, elle est dans sa note). Rien ne se pose si
     la fiche manque au catalogue : la reprise reste à son prix, et on le dit. */
  const [depuisQuand, setDepuisQuand] = useState<DepuisQuand>(
    () => ((appt?.serviceIds ?? initial?.serviceIds ?? []).includes(SUPPLEMENT_REPRISE_ID) ? { reprise: 'plus-de-8' } : {}),
  );
  const derniereReprise = depuisQuand.reprise;
  const setDerniereReprise = (v: DerniereReprise | undefined) => setDepuisQuand((d) => ({ ...d, reprise: v }));
  const repousseAuCatalogue = byId.has(SUPPLEMENT_REPRISE_ID);
  /* LE LAVAGE AUSSI (« Rajoute aussi la question du lavage et le détox au
     Trône », Yéman, le même jour) : dès qu'un lavage est choisi, « Dernier
     lavage » et « Des résidus ? » ; plus de six semaines ou des résidus, la
     fenêtre PROPOSE le détox du catalogue (WÈWÈ™, PLT·20·C d'abord) d'un
     toucher, et ne l'impose pas : il rejoint les prestations à la fin, et se
     retire par `bougeLaLigne`. Ces deux réponses ne s'écrivent nulle part :
     la ligne du détox est la trace, comme la ligne de la repousse. */
  const leDetox = useMemo(() => detoxAProposer(services.filter((sv) => !sv.archived)), [services]);
  const [noteOuverte, setNoteOuverte] = useState(!!appt?.note?.trim());
  const [equipe] = useStaff();
  const mainsDe = (i: number) => mains[i] ?? [];
  const basculeMain = (i: number, staffId: string) => setMains((prev) => {
    const n = serviceIds.map((_, k) => prev[k] ?? []);
    n[i] = n[i].includes(staffId) ? n[i].filter((x) => x !== staffId) : [...n[i], staffId];
    return n;
  });
  const [date, setDate] = useState(appt?.date ?? initial?.date ?? todayISO());
  /* Les jours de fermeture, barrés au calendrier. On peut toujours y poser un
     rituel, il arrive qu'on ouvre exprès, mais l'œil sait ce qu'il fait. */
  const joursFermes = useJoursFermes();
  const [time, setTime] = useState(appt?.time ?? initial?.time ?? '09:00');
  /* LE MAÎTRE QUE LA MAISON A DÉSIGNÉ — 1er septembre 2026. Le premier de la
     liste n'était qu'un accident de saisie ; voir `maitreParDefaut`. Un
     rendez-vous qu'on relit garde évidemment le sien. */
  const [master, setMaster] = useState(appt?.master ?? initial?.master ?? maitreParDefaut(branch));
  /* À REPROGRAMMER (19 novembre 2026) : il s'ouvre pour reposer une date ; Enregistrer le confirme. */
  const [status, setStatus] = useState<Appointment['status']>(appt && estAReprogrammer(appt) ? 'confirmé' : appt?.status ?? 'confirmé');
  const [note, setNote] = useState(appt?.note ?? initial?.note ?? '');
  /* CE QU'ELLE A ENVOYÉ POUR CETTE SÉANCE (31 octobre 2026, « Avant le
     fauteuil », choix 5) : les photos, vidéos et liens attachés au
     rendez-vous, écrits avec la note sur les deux chemins d'enregistrement. */
  const [pieces, setPieces] = useState<PieceEnvoyee[]>(appt?.pieces ?? []);
  /* La séance d'un devis accepté arrive avec les remises du devis (C12). */
  const [discountPctSaisi, setDiscountPct] = useState<number>(appt?.discountPct ?? initial?.discountPct ?? 0);
  const [discountXofSaisi, setDiscountXof] = useState<number>(appt?.discountXof ?? initial?.discountXof ?? 0);
  /* LE FORFAIT PONCTUEL — un total négocié pour l'ensemble des gestes. Il
     REMPLACE les remises tant qu'il est posé : deux mécaniques sur le même
     rituel, et plus personne ne sait ce qui a été consenti. */
  /* ══ CE QU'ELLE EMPORTE — la Gamme du rendez-vous (5 septembre 2026) ═
     La Gamme ne vivait qu'au comptoir : un produit promis a la reservation
     n'existait nulle part avant que la cliente soit devant vous. */
  const [gamme, setGamme] = useState<LigneGamme[]>(appt?.gamme ?? []);
  const [gammeOuverte, setGammeOuverte] = useState<string[]>([]);
  /* SON REPAS (21 décembre 2026) : ses lignes sont dans `gamme`, écrites dans
     leur propre bloc ; ici, l'heure et la note de la cuisine. */
  const reglagesRepas = useReglagesDesRepas(branch.id);
  const [heureDuRepas, setHeureDuRepas] = useState(appt?.repas?.heure ?? '');
  const [noteDuRepas, setNoteDuRepas] = useState(appt?.repas?.note ?? '');
  const idsDuRepas = new Set(reglagesRepas.menu.map((x) => x.id));
  const gammeSeule = gamme.filter((l) => !idsDuRepas.has(l.id));
  const repasChoisis = gamme.filter((l) => idsDuRepas.has(l.id)).reduce((n, l) => n + l.qty, 0);
  const [forfaitOn, setForfaitOn] = useState(!!appt?.forfait);
  const [forfaitNom, setForfaitNom] = useState(appt?.forfait?.nom ?? '');
  const [forfaitStr, setForfaitStr] = useState(appt?.forfait ? String(appt.forfait.totalXof) : '');
  /* Qui a offert ce rituel — vide dans l'immense majorité des cas. C'est
     pourquoi le champ vit derrière un INTERRUPTEUR : un cas d'exception ne
     s'affiche pas en pleine lumière à chaque rendez-vous. */
  const [offertPar, setOffertPar] = useState(appt?.offertPar ?? '');
  const [offertOn, setOffertOn] = useState(!!appt?.offertPar);
  /* LE PRIX, UN SEUL CHOIX — plein, remisé, ou forfait. Les trois s'excluent :
     un forfait est un prix négocié, on ne le remise pas (règle du 8 août) ;
     les afficher côte à côte les faisait passer pour cumulables. */
  const [prixMode, setPrixMode] = useState<'plein' | 'remise' | 'forfait'>(
    () => (appt?.forfait ? 'forfait' : (appt?.discountPct || appt?.discountXof ? 'remise' : 'plein')),
  );
  /* Montant convenu — saisi pour les rituels à prix variable / sur devis.
     `null` = la Maison n'a pas touché au champ : la valeur affichée se DÉRIVE
     alors du rendez-vous. Le seeder avec `priceXof` était un bug à double
     détente : le rendez-vous ne stocke que le TOTAL (fixes + libre), donc le
     champ « sur mesure » se rouvrait avec le total entier — et réenregistrer
     rajoutait les prix fixes PAR-DESSUS, gonflant le rituel à chaque
     ouverture (constaté le 11 août, 8 000 → 13 000 → 18 000). */
  const [amount, setAmount] = useState<string | null>(null);
  /* Ré-tarifer un rituel au tarif du jour (geste EXPLICITE) : un prix figé sous
     un ancien barème peut être actualisé au prix personnalisé courant. Jamais
     automatique — le prix d'origine fait foi tant que la maison ne le demande pas. */
  const [refreshPrice, setRefreshPrice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings] = useSettings();
  const [subs] = useSubscribers();
  const [plans] = usePlans();
  const [bands] = useModelBands();
  /* Tout le carnet — pour compter les venues honorées de la tête choisie. */
  const [tousLesRdv] = useAppointments();
  /* Abonnement actif de la cliente — pour la distinguer à la prise de rendez-vous. */
  /* ══ LE CONTRAT DE CETTE DATE, PAS LE CONTRAT DU JOUR ═════════════
     « Tous les RDV que je passe doivent aller sur l'abonnement qui couvre la
     période de l'abonnement. Ne pas mettre les RDV du passé sur le nouvel
     abonnement » (Yéman, 1er septembre 2026).

     ON RETENAIT « SON ABONNEMENT ACTUEL », le plus récent, quelle que soit la
     date du rituel. Rouvrir une séance d'octobre 2025 pour l'enregistrer la
     rattachait donc au contrat de septembre 2026, qui n'existait pas encore.

     LE CONTRAT SUIT LA DATE, et il change quand on change la date : c'est le
     même juge qui nomme la formule en haut de l'écran, qui calcule ce qui reste
     et qui pose le lien à l'enregistrement. */
  /* ══ DEUX FORMULES EN MÊME TEMPS — 20 octobre 2026 ═══════════════════
     Le contrat que NOMME le rendez-vous d'abord (`subId`), s'il vit à cette
     date ; sinon celui que le juge propose pour la réserver (la formule qui
     finit le plus tôt et porte encore la prestation) ; sinon le contrat de
     la date, comme avant. */
  const releveDeLaTete = useMemo(
    () => (clientId ? releveDeLAbonnee({ jour: jourDeCotonou(), clientId, subs, plans, appts: tousLesRdv, invoices: [] }) : undefined),
    [clientId, subs, plans, tousLesRdv],
  );
  const contratLie = appt?.subId ? subs.find((s) => s.id === appt.subId && dansLaVie(s, date)) : undefined;
  const contratPropose = !contratLie && releveDeLaTete
    ? serviceIds.map((sid) => formuleProposeePourReserver(releveDeLaTete, sid, date, appt?.id).proposee).find(Boolean)
    : undefined;
  const membership = clientId
    ? contratLie ?? (contratPropose?.sub as typeof subs[number] | undefined) ?? contratPourLaDate(subs, clientId, date, plans)
    : undefined;
  const membershipPlan = membership ? plans.find((p) => p.id === membership.planId) : undefined;
  /* Couverture par l'abonnement : rituel « inclus » (prix 0, décompté du quota). */
  const [covered, setCovered] = useState<boolean>(appt?.coveredBySub ?? false);
  const [motifRetrait, setMotifRetrait] = useState('');
  /* LA SÉANCE DE SUITE (15 août) — de quel rituel déjà facturé celle-ci est la
     suite. Vide = un rituel qui se facture normalement. À la réouverture, on
     retrouve le parent par la tête de sa série. */
  const [suiteDe, setSuiteDe] = useState<string>(() => {
    if (initial?.suiteDe) return initial.suiteDe;
    if (!appt?.seriesId || (appt.seriesIndex ?? 1) <= 1) return '';
    const tete = appointmentsStore.get()
      .filter((x) => x.seriesId === appt.seriesId && x.id !== appt.id)
      .sort((a, b) => (a.seriesIndex ?? 1) - (b.seriesIndex ?? 1))[0];
    return tete?.id ?? '';
  });

  const chosen = serviceIds.map((id) => byId.get(id)).filter((s): s is Service => !!s);
  /* LA FENÊTRE DES PACKS (GBÈJÍ™ Fidélité, 7 novembre 2026) : la Maison peut
     poser le pack hors de ses 4 à 6 semaines, mais elle est prévenue. */
  const avertissementsDeFenetre = chosen
    .map((sv) => avertissementDeFenetre(sv, date, derniereVenueAvant(tousLesRdv, clientId, date)))
    .filter((m): m is string => !!m);

  /* ── SES RITUELS HABITUELS ────────────────────────────────────────
     Une cliente revient pour la même chose. Retaper ses quatre gestes à chaque
     prise de rendez-vous est un travail de copiste — et une source d'écarts :
     un geste oublié, et la pièce ne ressemble plus aux précédentes.

     ON NE DEMANDE À PERSONNE D'ENREGISTRER UN MODÈLE. L'habitude est déjà
     écrite dans le carnet : on regroupe ses rituels passés par COMBINAISON de
     prestations, on compte, et on propose les trois plus fréquentes. Rien à
     curer, rien à tenir à jour, et ça vaut pour toutes les têtes dès le
     premier jour — y compris celles dont personne n'aurait pensé à faire un
     modèle.

     Deux gardes. Une combinaison dont UNE prestation a disparu du catalogue
     est écartée : un modèle qui pose un identifiant mort remplirait le rituel
     d'un vide silencieux — c'est la même faute que juger sur la carte élaguée.
     Et les rituels ANNULÉS ne comptent pas : ce qu'on n'a pas fait n'est pas
     une habitude. */
  const rituelsHabituels = useMemo(() => {
    if (!clientId) return [];
    const groupes = new Map<string, { ids: string[]; n: number; dernier: string; master: string }>();
    for (const a of branchAppts) {
      if (a.clientId !== clientId || a.status === 'annulé') continue;
      if (appt && a.id === appt.id) continue;
      const ids = a.serviceIds ?? [];
      if (!ids.length || !ids.every((id) => byId.has(id))) continue;
      const cle = [...ids].sort().join('|');
      const g = groupes.get(cle);
      if (!g) {
        groupes.set(cle, { ids, n: 1, dernier: a.date, master: a.master });
      } else {
        g.n += 1;
        /* Le plus RÉCENT donne l'ordre des gestes et le maître : la dernière
           fois est la meilleure image de l'habitude d'aujourd'hui. */
        if (a.date > g.dernier) { g.dernier = a.date; g.ids = ids; g.master = a.master; }
      }
    }
    return [...groupes.values()]
      .sort((x, y) => y.n - x.n || y.dernier.localeCompare(x.dernier))
      .slice(0, 3);
  }, [clientId, branchAppts, byId, appt]);

  /* ── LES PRESTATIONS À LA UNE — 22 août 2026 ───────────────────────
     « Quand je sélectionne des services, je voudrais avoir des services à la
     une qui reviennent plus souvent que d'autres. »

     Cent-quarante-huit prestations à la file : les six qu'on pose dix fois par
     jour se cherchent aussi longtemps que celle qu'on pose une fois l'an.

     ON NE DEMANDE À PERSONNE DE LES DÉSIGNER. C'est la même règle que « Ses
     rituels habituels » : l'habitude est DÉJÀ écrite dans le carnet. On compte
     ce que la Maison a réellement posé sur les six derniers mois, et les plus
     fréquentes montent en tête. Rien à curer, rien à tenir à jour, et cela
     vaut dès le premier jour — y compris pour les prestations auxquelles
     personne n'aurait pensé.

     SIX MOIS, ET PAS TOUT L'HISTORIQUE : une prestation abandonnée en janvier
     ne doit pas trôner en août. Les rituels ANNULÉS ne comptent pas — ce qu'on
     n'a pas fait n'est pas une habitude. */
  const alaUne = useMemo(() => {
    const depuis = (() => {
      const d = new Date();
      d.setMonth(d.getMonth() - 6);
      return d.toISOString().slice(0, 10);
    })();
    const compte = new Map<string, number>();
    for (const a of branchAppts) {
      if (a.status === 'annulé' || a.date < depuis) continue;
      for (const id of a.serviceIds ?? []) compte.set(id, (compte.get(id) ?? 0) + 1);
    }
    return [...compte.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 6)
      .map(([id, n]) => ({ sv: byId.get(id), n }))
      .filter((x): x is { sv: Service; n: number } => !!x.sv);
  }, [branchAppts, byId]);

  /* Le modèle dont on attend le « Remplacer » — un seul à la fois. */
  const [modeleAConfirmer, setModeleAConfirmer] = useState<string | null>(null);

  /* ══ LA BARRE DE RECHERCHE DES PRESTATIONS — 8 septembre 2026 ═══════
     « J'ai trop de prestations, ajoute-moi une barre de recherche pour ne
     pas scroller longtemps » (Yéman). La saisie filtre les groupes du
     sélecteur ; Entrée pose la prestation quand il n'en reste qu'une. Le
     juge (accents, ™, KLƆKLƆ tapé kloklo) vit dans shared/recherche.ts,
     sous harnais — pas ici. */
  const [chercheSv, setChercheSv] = useState('');
  const [svOuvert, setSvOuvert] = useState(false);
  const svWrapRef = useRef<HTMLDivElement>(null);
  const svInputRef = useRef<HTMLInputElement>(null);
  const svMenuRef = useRef<HTMLDivElement>(null);
  /* Un clic hors du champ referme ET VIDE la barre : rouvrir doit toujours
     montrer le catalogue entier, jamais un vieux filtre oublié. L'écouteur
     ne vit que menu ouvert — fermé, il ne coûte rien. */
  useEffect(() => {
    if (!svOuvert) return;
    const onDoc = (e: MouseEvent) => {
      if (svWrapRef.current && !svWrapRef.current.contains(e.target as Node)) {
        setSvOuvert(false);
        setChercheSv('');
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [svOuvert]);
  /* La modale défile : ouvert sous le pli, le menu serait invisible et le
     champ paraîtrait mort. On l'amène en vue. */
  useEffect(() => {
    if (svOuvert) svMenuRef.current?.scrollIntoView({ block: 'nearest' });
  }, [svOuvert]);

  const [cats] = useCategories();
  const remaining = services.filter((s) => !serviceIds.includes(s.id)).sort((a, b) => a.categoryId.localeCompare(b.categoryId) || a.order - b.order);

  /* LA REMISE FAMILLE (12 août ; barème du foyer le 14). Le compte famille de
     la tête choisie porte un taux (`remiseFamillePct` — LE juge : taux posé =
     personnalisé, compte muet = 1 enfant → 10 %, 2 et plus → 15 %) : sur un
     NOUVEAU rituel, choisir un membre pose d'office « Remise » à ce taux, et
     revenir à une tête sans compte la retire — tant que la main n'a rien
     consenti d'autre. Un rituel EXISTANT garde ce qui a été consenti : rien
     ne s'y réécrit tout seul, la remise du compte s'y propose d'un clic.
     ELLE NE PORTE PAS SUR LES FORFAITS (déjà réduits) : le net l'applique à
     la part hors forfaits, et l'enregistrement la FIGE en francs exacts. */
  const [families] = useFamilies();
  const ficheCliente = clients.find((c) => c.id === clientId);
  const familleDuCompte = ficheCliente?.familyId ? families.find((f) => f.id === ficheCliente.familyId) : undefined;
  /* Le taux du compte, avant la règle du geste — voir `famPct`, plus bas :
     le juge a besoin du contexte tarifaire, qui n'existe qu'après la longueur.
     UNE SEULE REMISE (4 novembre 2026, Yéman) : une tête aux prix convenus, ou
     abonnée à la date du rendez-vous, ne prend pas la remise famille
     (`famPctDeLaTete`, places-au-trone-pur). */
  const prixConvenusDeLaTete = !!ficheCliente && aUnPrixConvenu(ficheCliente);
  const abonneeALaDate = !!membership;
  const famPctDuFoyer = remiseFamillePct(familleDuCompte, clients, todayISO());
  const famPctCompte = famPctDeLaTete(famPctDuFoyer, { prixConvenus: prixConvenusDeLaTete, abonnee: abonneeALaDate });

  /* Prestations choisies qui sont INCLUSES dans la formule de l'abonnée, avec leur
     allocation restante sur le cycle (le RDV en cours exclu de son propre décompte).
     `remaining === null` = illimité. La couverture n'est proposée que s'il reste au
     moins une allocation (ou si ce RDV était déjà couvert). */
  /* L'ÂGE DE LA TÊTE RETENUE, pour la section MND Kids. */
  const teteDuRdv = clients.find((c) => c.id === clientId);
  const verdictKids = estKids(teteDuRdv, todayISO());
  const ageDuRdv = ageDe(teteDuRdv?.birthday, todayISO());
  /* SA COURONNE (7 décembre 2026) : une tête sans locks ne voit que le Studio
     et le plateau ; l'Atelier se tait. La même porte que les Kids l'ouvre. */
  const verdictCheveuDuRdv = verdictCheveu(teteDuRdv);
  /* LA PORTE DE LA SECTION ENFANTS — par rendez-vous, jamais retenue.
     Retenir le choix ferait qu'un jour on poserait un rituel d'adulte à un
     enfant sans même savoir que la garde avait été levée la semaine passée. */
  const [toutLeCatalogue, setToutLeCatalogue] = useState(false);
  /* LA TÊTE CHANGE, LA PORTE SE REFERME. Sans cela, ouvrir pour l'une
     laisserait ouvert pour la suivante, et la garde ne vaudrait plus rien. */
  useEffect(() => { setToutLeCatalogue(false); }, [clientId]);
  const coverageRows = (membership && membershipPlan)
    ? chosen
        /* SES prestations à elle : le contenu ajusté à la vente fait foi. Le
           soin de la lune est celui de la lune du rendez-vous. */
        .filter((sv) => inclusVendus(membership, membershipPlan, date).some((i) => i.serviceId === sv.id))
        .map((sv) => ({ sv, remaining: coveredRemaining(membership, membershipPlan, sv.id, tousLesRdv, appt?.id, date) }))
    : [];
  /* ══ CE QUE LA FORMULE NE PORTE PAS — 1er septembre 2026 ═══════════
     « J'ai pris les 2 services lavage et reprise sur la réservation du
     28/08/26, mais il ne compte que lavage » (Yéman).

     LE MOTEUR AVAIT RAISON, ET C'ÉTAIT LE PROBLÈME. Le rituel portait
     « SÍNSIN Essentiel · La Reprise » quand la formule inclut « SÍNSIN
     Élaborée · La Reprise Longue Durée » : deux prestations différentes au
     catalogue, un seul mot qui les sépare à l'œil. Un seul jeton se
     décomptait, et c'était juste.

     MAIS COCHER « COUVERT » MET TOUT LE RITUEL À ZÉRO. La prestation non
     incluse partait donc OFFERTE, sans remise, sans trace, sans que rien ne le
     dise : 30 000 F donnés en croyant les avoir facturés. L'avertissement
     d'à côté ne paraissait pas non plus, puisqu'il attend qu'AUCUNE prestation
     ne soit couverte.

     ON NOMME CE QUI SORT, ET CE QU'IL EN COÛTE. C'est le seul moment où la
     Maison peut encore décider : ajouter la bonne prestation, ou assumer le
     geste. */
  const horsFormule = (membership && membershipPlan)
    ? chosen.filter((sv) => !inclusVendus(membership, membershipPlan, date).some((i) => i.serviceId === sv.id))
    : [];
  /* ══ UNE LUNE NON RÉGLÉE MET LA FORMULE EN PAUSE — 10 octobre 2026 ═══
     La genèse des prix : les formules « Chaque Lune » se règlent lune par
     lune ; une lune non réglée ne crée JAMAIS de dette, elle met la formule en
     pause. Tant que la lune n'est pas réglée, rien ne se couvre ; un rituel
     déjà couvert le reste (on ne défait pas ce qui a été fait). */
  const pauseDeLaLune = !!membership && enPause(membershipPlan, membership, todayISO()) && !appt?.coveredBySub;
  const canCover = !pauseDeLaLune && coverageRows.length > 0 && (coverageRows.some((r) => r.remaining === null || (r.remaining ?? 0) > 0) || !!appt?.coveredBySub);
  const effCovered = covered && canCover;
  /* LE PRIX D'ORIGINE FAIT FOI. Un rituel au prix figé (facturé à CE prix-là —
     ancien ERP ou encaissement passé) GARDE son prix quand on le modifie : le
     catalogue vit, l'histoire non. Le prix ne se recalcule au catalogue du jour
     QUE si l'on change les prestations elles-mêmes — l'ancien prix ne décrit
     alors plus le même rituel. */
  const frozenXof = appt?.priceXof;
  /* SON prix : le modèle de la cliente (nombre de locks → tranche du barème) et
     son Juste Prix personnalisent le tarif de référence. Quand il n'y a rien à
     personnaliser, la référence reste le catalogue — comportement inchangé. */
  const rdvClient = clients.find((c) => c.id === clientId);
  const numerosDuRdv = numerosDeLaFiche(rdvClient);
  const numeroRetenu = numeroAPrevenirDuRdv({ choisi: numeroAPrevenir, fiche: rdvClient, derniers: sesRdv.filter((a) => a.id !== appt?.id) });
  const nomDuNumeroRetenu = numerosDuRdv.find((n) => n.numero === numeroRetenu)?.nom;
  /* LES RITUELS AUXQUELS RATTACHER UNE SUITE — les siens, non annulés, hors
     celui-ci et hors séances de suite (on se rattache à la tête, pas au
     wagon). Du plus récent au plus ancien : la suite d'aujourd'hui appartient
     presque toujours à la dernière venue. */
  const rituelsPorteurs = useMemo(
    () => branchAppts
      .filter((a) => a.clientId === clientId && a.id !== appt?.id
        && a.status !== 'annulé' && (a.seriesIndex ?? 1) <= 1)
      .map((a) => {
        const soins = apptServices(a, byId);
        /* CE QU'ON NOMME (15 août, 2ᵉ passe) — le soin qui promet une suite, et
           LUI SEUL. La première version empilait « (+ 7 autres) » et le prix du
           rituel : deux nombres qui ne concernent pas la séance qu'on pose, et
           que Yéman a lus comme les siens. On ne dit que ce qui sert. */
        const multi = soins.filter((sv) => (sv.sessions ?? 1) > 1);
        const dit = multi.length
          ? multi.map((sv) => sv.name).join(' + ')
          : soins[0]?.name ?? 'rituel';
        return { a, dit, seances: multi[0]?.sessions ?? 0, aDesSeances: multi.length > 0 };
      })
      .slice(0, 30),
    [branchAppts, clientId, appt?.id, byId],
  );
  const porteur = rituelsPorteurs.find((r) => r.a.id === suiteDe);
  const estSuite = !!porteur;
  const [sets] = useBandSets();
  /* LA LONGUEUR TRAVAILLÉE, choisie ici — et le rendez-vous FIGE la sienne :
     le relire ne le retarife jamais à la longueur d'aujourd'hui. Le point de
     départ vient désormais de la FICHE (11 août) : la Maison connaît sa
     longueur, autant partir de la vraie ; le sélecteur corrige si elle a
     poussé. À défaut Mi-Long — le cas courant au fauteuil. */
  const [longueur, setLongueur] = useState<LongueurId>(
    appt?.longueur ?? rdvClient?.longueur ?? 'mi-long',
  );
  /* CHANGER DE CLIENTE dans la modale adopte SA longueur de fiche — sur le seul
     changement de tête, pour qu'une synchro n'écrase pas une correction faite
     au sélecteur. La longueur déjà FIGÉE d'un rituel existant prime toujours. */
  useEffect(() => {
    if (appt?.longueur) return;
    const fiche = clients.find((c) => c.id === clientId);
    setLongueur(fiche?.longueur ?? 'mi-long');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);
  /* TOUS LES MONTANTS DE CETTE FICHE PASSENT PAR ICI. Masquer les prix un par
     un aurait laissé passer celui qu'on oublie — et un prix oublié dans un
     écran censé n'en montrer aucun vaut pire que pas de masquage du tout. */
  /* LES MONTANTS SE TAISENT AUSSI SUR UNE SÉANCE INCLUSE : afficher le prix
     d'un soin dont la séance ne se facture pas ferait croire à un dû. */
  const argent = (n: number): string => (sansPrix || estSuite ? '—' : fmtMoney(n, currency));
  /* LE CONTEXTE TARIFAIRE DE CE QUI EST À L'ÉCRAN — 9 octobre 2026. La
     fenêtre passe par la même définition que le Carnet et la caisse
     (`tarifsDuRituel`), avec SA longueur, celle du sélecteur. */
  /* La séance d'un devis garde les prix du devis : pour cette tête, ce sont ses prix convenus (30 décembre 2026). */
  const clientDuTarif = !appt && initial?.prixDuDevis && rdvClient && rdvClient.id === initial.clientId
    ? { ...rdvClient, prixFixes: { ...rdvClient.prixFixes, ...initial.prixDuDevis } }
    : rdvClient;
  const tarifs = tarifsDuRituel({ serviceIds, longueur }, {
    client: clientDuTarif, bands, sets, cats, byId, tousServices: services, produits: produitsGamme,
  });
  const pricing = tarifs.pricing;

  /* ══ LA DURÉE SUIT LA TÊTE — 1er septembre 2026 ════════════════════
     « Le coefficient durée ne sert à rien, on dirait qu'il ne bouge pas du
     tout » (Yéman). Il ne parlait qu'à Ma Couronne. Ici, le comptoir posait la
     durée du catalogue, et la cliente suivante était appelée trop tôt.

     `personalDurationMin` est le MÊME juge que Ma Couronne : durée de la
     longueur ou du catalogue, multipliée par le coefficient de durée du
     calibre, calée au quart d'heure. La marge de calibre y entre d'elle-même,
     puisqu'elle vit dans `pricingOf`. */
  const dureeCalculee = useMemo(
    () => chosen.reduce((n, sv) => n + personalDurationMin(sv, pricing), 0),
    [chosen, pricing],
  );
  const dureeCatalogue = useMemo(
    () => chosen.reduce((n, sv) => n + ((longueur ? sv.dureeParLongueur?.[longueur] : undefined) ?? sv.durationMin), 0),
    [chosen, longueur],
  );
  /* LA MAIN PASSE DEVANT LE CALCUL : une tête va parfois plus vite que son
     calibre. Vide = on suit le calcul. */
  const [dureeMain, setDureeMain] = useState<string>('');
  const dureeRetenue = Math.max(15, parseInt(dureeMain.replace(/[^0-9]/g, ''), 10) || dureeCalculee || 60);
  const finDuRdv = timeToMin(time) + dureeRetenue;
  const heureDeFin = heureDe(finDuRdv);
  const repasAEcrire = (x?: Appointment) => suiviAEcrire({
    avant: x?.repas, heure: heureDuRepas || heureDeFin, note: noteDuRepas,
    menu: reglagesRepas.menu, gammeAvant: x?.gamme, gamme,
  });
  /* La fenêtre dit autre chose que le rendez-vous enregistré : la suite attend. */
  const repasPasEnregistre = !!appt && (() => {
    const dit = (ls: LigneGamme[] | undefined) => JSON.stringify(lignesDeRepas(ls, reglagesRepas.menu).toutes.map((l) => [l.id, l.qty]));
    return dit(gamme) !== dit(appt.gamme) || date !== appt.date
      || (!!appt.repas && ((heureDuRepas || heureDeFin) !== (appt.repas.heure ?? heureDeFin) || noteDuRepas.trim() !== (appt.repas.note ?? '')));
  })();
  /* Le prix de référence suit déjà la longueur : sans cela, une cliente sans
     modèle ni Juste Prix — donc « non personnalisée » — se serait vu facturer
     le prix du Court quelle que soit sa longueur. */
  const grossCatalogue = chosen.reduce((s, sv) => s + prixDeBase(sv, pricing), 0);

  /* UNE SEULE FAVEUR À LA FOIS — 16 août 2026, décision de Yéman : « ça ferait
     2 remises et ça nous ferait perdre beaucoup trop d'argent ». Quand la
     Maison offre déjà un geste dans ce rituel (un shampoing offert parce
     qu'une Reprise l'accompagne), la remise du compte famille ne s'y ajoute
     pas — et sur TOUT le rituel : c'est le sens de « l'une ou l'autre ». Même
     esprit que les forfaits, où elle ne porte jamais sur ce qui est déjà
     réduit. Le geste est d'ailleurs le plus généreux des deux : un shampoing
     à 10 000 F offert pèse plus que 15 % sur une reprise.
     Déclaré ICI, après `pricing` : le juge du geste a besoin du calibre. */
  const gesteAuPanier = unGesteDansLePanier(chosen, pricing);
  const famPct = gesteAuPanier ? 0 : famPctCompte;
  const famAuto = useRef(false);
  useEffect(() => {
    if (appt || sansPrix || forfaitOn || covered) return;
    if (famPct > 0) {
      const vierge = prixMode === 'plein' && !discountPctSaisi && !discountXofSaisi;
      if (vierge || famAuto.current) {
        famAuto.current = true;
        setPrixMode('remise');
        setDiscountPct(famPct);
        setDiscountXof(0);
      }
    } else if (famAuto.current) {
      /* Le geste vient d'entrer au rituel : la remise famille posée d'office
         se retire d'elle-même, sans que la main ait à y penser. */
      famAuto.current = false;
      setPrixMode('plein');
      setDiscountPct(0);
      setDiscountXof(0);
    }
    /* Volontairement sur le CHANGEMENT DE TÊTE (et de taux) seulement : réagir
       aux états du prix referait le geste de la Maison dans son dos. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, famPct]);
  /* La longueur ne concerne que les prestations qui s'y facturent. Ailleurs, le
     sélecteur n'a rien à commander : on ne le montre pas. */
  const longueurPertinente = chosen.some(suitLongueur);
  /* SEULEMENT CE QUI LA CONCERNE. Un VÈKPÈ™ Medium n'existe pas pour une cliente
     Mini : le proposer, c'est risquer de figer 150 000 F sur son rendez-vous là
     où son prix est de 220 000 F. Déclaré APRÈS `pricing` — le lire plus haut
     touchait une constante non encore initialisée et cassait tout le Carnet. */
  /* LES VENUES DE LA TÊTE — pour ouvrir les prestations à seuil (desVenue).
     Le forfait GBÈJÍ™ Fidélité ne paraît qu'à partir de la 3ᵉ venue : avant,
     il n'existe pas pour elle, comme une création hors calibre. */
  /* Mémoïsé : le comptage balaie le carnet ENTIER, et cette modale re-rend à
     chaque frappe — le chemin de saisie le plus chaud de l'application. */
  const venuesTete = useMemo(() => venuesHonorees(tousLesRdv, clientId), [tousLesRdv, clientId]);
  /* SÉANCE INCLUSE : SEULEMENT CE QUI Y DONNE DROIT (20 août). Une suite ne
     refait pas tout le rituel — elle poursuit les soins qui promettent
     plusieurs séances. Le sélecteur ne propose donc que les prestations
     multi-séances DU RITUEL PARENT : retirée d'un ×, une création terminée en
     une séance s'y retrouve si la main se ravise, et rien d'autre n'entre. */
  const ouvertes = remaining
    .filter((sv) => !estSuite || (porteur?.a.serviceIds.includes(sv.id) && (sv.sessions ?? 1) > 1))
    /* MND KIDS — la section ne se propose que sur une tête d'enfant. Une fiche
       sans date de naissance passe quand même : c'est une inconnue, pas une
       adulte, et lui refuser le tarif en silence coûterait plus cher que la
       mention portée par l'écran. */
    .filter((sv) => estProposable(sv, pricing, venuesTete, !!familleDuCompte, verdictKids));
  /* ══ UNE TÊTE D'ENFANT NE VOIT QUE MND KIDS — 3 septembre 2026 ══════
     « Quand je veux prendre RDV pour un enfant, n'ouvrir que le catalogue MND
     Kids dans la modale de RDV » (Yéman).

     LA PORTE NE SUFFISAIT PAS. `reserveEnfants` retirait la section aux
     adultes ; l'enfant, lui, voyait encore TOUT le catalogue, MND Kids noyé au
     milieu de trente rituels dont aucun n'est pour lui. Le maître devait le
     retrouver, et rien n'empêchait de poser à un enfant de neuf ans un
     GBÌGBÌ™ Profond à 120 000 F.

     La règle se lit désormais dans les deux sens : l'adulte ne voit pas les
     Kids, l'enfant ne voit qu'eux. Un âge inconnu ne restreint rien. */
  const proposables = catalogueDeLaTete(catalogueDuCheveu(ouvertes, cats, verdictCheveuDuRdv, toutLeCatalogue), verdictKids, toutLeCatalogue);
  /* CE QUE LA RÈGLE MET DE CÔTÉ — pour que l'écran le dise en clair. */
  const misesDeCote = masqueesParLAge(ouvertes, verdictKids);
  const misesDeCoteCheveu = masqueesParLeCheveu(ouvertes, cats, verdictCheveuDuRdv);
  /* GROUPÉES PAR ATELIER. 148 prestations à la file, on ne retrouve rien : il
     faut lire toute la liste pour choisir un resserrage. Les regrouper sous le
     nom de leur atelier rend la recherche visuelle immédiate — c'est déjà comme
     ça que la Maison en parle. Les catégories vides ne s'affichent pas.
     DANS L'ORDRE DU CATALOGUE (12 août) : ateliers ET prestations suivent les
     champs `order` que les flèches du Catalogue maintiennent — le sélecteur
     lisait l'ordre brut du magasin, et la main ne retrouvait pas ses repères.
     Tout suit un ordre à MND ; la Caisse trie déjà ainsi. */
  const parAtelier = catsDansLOrdre(cats)
    .map((c) => ({
      cat: c,
      list: proposables.filter((sv) => sv.categoryId === c.id).sort((a, b) => a.order - b.order),
    }))
    .filter((g) => g.list.length);
  const horsAtelier = proposables
    .filter((sv) => !cats.some((c) => c.id === sv.categoryId))
    .sort((a, b) => a.order - b.order);
  /* CE QUE LA RECHERCHE LAISSE VOIR. Les listes d'origine ne bougent pas :
     vider la barre rend tout, à l'identique. LA SAISIE EST « ACTIVE » AUX
     YEUX DU JUGE, pas de trim() : « + » ou « … » se réduisent à vide chez
     lui, et un filtre qui laisse tout passer ne doit pas armer Entrée sur
     une prestation arbitraire (code-review du 8 septembre). */
  const chercheActive = clefDeRecherche(chercheSv) !== '';
  const parAtelierVus = chercheActive
    ? parAtelier
      .map((g) => ({ ...g, list: g.list.filter((sv) => prestationRepond(nomEtMotsEnClair(sv), chercheSv)) }))
      .filter((g) => g.list.length)
    : parAtelier;
  const horsAtelierVus = chercheActive
    ? horsAtelier.filter((sv) => prestationRepond(nomEtMotsEnClair(sv), chercheSv))
    : horsAtelier;
  /* ENTRÉE POSE LA PREMIÈRE RÉPONSE, et le menu la SURLIGNE : la main sait
     ce que la touche va poser. Les groupes vides sont déjà tombés — le
     premier de la première liste EST le premier visible. */
  const premiereReponse = chercheActive
    ? (parAtelierVus[0]?.list[0] ?? horsAtelierVus[0] ?? null)
    : null;
  /* À la une ne vit qu'en flânerie — hissée ICI pour que le JSX ne cache
     aucun calcul et que « menu vide » se juge d'un regard. */
  const uneVisibles = chercheActive
    ? []
    : alaUne.filter(({ sv }) => proposables.some((p) => p.id === sv.id));
  const menuVide = uneVisibles.length === 0 && parAtelierVus.length === 0 && horsAtelierVus.length === 0;
  const dernierePoseA = useRef(0);
  const poserSv = (id: string) => {
    /* DEUX GARDES CONTRE LE DOUBLE-CLIC (code-review du 8 septembre) :
       jamais deux fois le même id — remises de ligne et mains s'adressent
       par indexOf, un doublon les fausserait — et un souffle de 350 ms :
       après une pose la liste remonte sous le curseur, le second clic d'un
       double-clic poserait la voisine. */
    const la = Date.now();
    if (la - dernierePoseA.current < 350) return;
    dernierePoseA.current = la;
    setServiceIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    /* La barre se vide mais le menu RESTE ouvert : on enchaîne souvent
       plusieurs prestations. Et le focus REVIENT au champ — le bouton
       cliqué disparaît avec sa prestation, la frappe suivante part sans
       re-clic. */
    setChercheSv('');
    svInputRef.current?.focus();
  };

  /* LA QUESTION DE LA DERNIÈRE REPRISE se pose dès qu'une reprise est là ;
     la ligne de la repousse suit la réponse, et suit la reprise : retirée, la
     ligne s'en va ; la ligne ôtée à la main, la pastille s'éteint. */
  const avecUneReprise = chosen.some(estUneReprise);
  const avecUnLavage = chosen.some(estUnLavage);
  const detoxPris = chosen.some(estUnDetox);
  const conseilleLeDetox = avecUnLavage && detoxConseille(depuisQuand);
  const disLeDernierLavage = (v: DernierLavage) => setDepuisQuand((d) => ({ ...d, lavage: v }));
  const disLesResidus = (v: Residus) => setDepuisQuand((d) => ({ ...d, residus: v }));
  /* Le détox proposé se pose À LA FIN (aucun tableau parallèle ne bouge) et se retire par `bougeLaLigne`. */
  const basculeLeDetox = () => {
    if (!leDetox) return;
    const pos = serviceIds.indexOf(leDetox.id);
    if (pos >= 0) { bougeLaLigne(pos, null); return; }
    setServiceIds((prev) => (prev.includes(leDetox.id) ? prev : [...prev, leDetox.id]));
  };
  const disLaDerniereReprise = (v: DerniereReprise) => {
    setDerniereReprise(v);
    if (v === 'plus-de-8') {
      if (repousseAuCatalogue) setServiceIds((prev) => gestesAvecLeSupplement(prev, true));
      return;
    }
    const pos = serviceIds.indexOf(SUPPLEMENT_REPRISE_ID);
    if (pos >= 0) bougeLaLigne(pos, null);
  };
  /* Sur le CHANGEMENT des prestations seulement, jamais à l'ouverture : un
     rendez-vous relu ne se retouche pas dans le dos de l'équipe. */
  const prestationsLues = useRef(false);
  useEffect(() => {
    if (!prestationsLues.current) { prestationsLues.current = true; return; }
    const pos = serviceIds.indexOf(SUPPLEMENT_REPRISE_ID);
    if (!avecUneReprise && pos >= 0) { bougeLaLigne(pos, null); return; }
    if (derniereReprise === 'plus-de-8' && pos < 0 && repousseAuCatalogue) setDerniereReprise(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceIds]);

  const rdvPersonalized = isPersonalized(pricing) && chosen.length > 0;
  /* LE GESTE OFFERT entre dans le total (15 août) : une prestation offerte
     par la règle du Catalogue vaut zéro dans SON rituel — le comptoir ne
     retranche rien à la main, et la facture dira la même chose. */
  /* LE TOTAL DU RITUEL, REMISES DE LIGNE DÉDUITES. Elles se retranchent ICI,
     avant la remise globale — c'est l'ordre annoncé à Yéman le 17 août : la
     ligne d'abord, l'ensemble ensuite.
     9 octobre 2026 : par `brutDuRituel`, le calcul que lisent aussi le Carnet,
     la caisse et la facture d'un rendez-vous sans prix. La fenêtre n'a plus de
     formule à elle. */
  /* ══ LE MERCREDI DE LA MAISON SE POSE DE LUI-MÊME — 2 novembre 2026 ══════
     « Un rendez-vous posé un mercredi reçoit le code automatiquement, et
     l'écran le dit » (maquette « Remplir les fauteuils », arbitrages 3 et 4).
     La règle est celle du site et de Ma Couronne (`offreDuJourDeLaVenue`) :
     la date du rendez-vous, sa saison, ses gestes couverts ; rien pour un
     rituel couvert par l'abonnement ou au forfait, rien par-dessus un autre
     code (ROSE15 posé par le site, une marraine). Le code de ce rendez-vous
     qui EST celui d'un jour de la venue n'est pas « un autre code » : il se
     repose, ou s'en va, avec la date. */
  const codeDuRdv = appt?.codeOffre && (rdvFige || !estUnCodeDuJour(appt.codeOffre, offresDeLaMaison)) ? appt.codeOffre : undefined;
  /* ══ LES PLACES LIMITÉES — 4 novembre 2026 (maquette AhFRNqiggFoaiR725iKSQe) ══
     Une offre à places se compte AVANT de remiser : l'occupation du jour se
     tire du carnet (`lOffreDuJourAuTrone`, places-au-trone-pur), le
     rendez-vous relu ôté quand il tient sa place, compté parmi les autres
     quand il a été posé ce jour-là au plein tarif. Une place prise est gardée
     (`relu`, la date inchangée).

     UNE SEULE REMISE remplace « la plus forte des deux » (Yéman, 4 novembre
     2026) : jamais de place pour une tête aux prix convenus, abonnée à la
     date, ni qui a déjà une remise (la famille de son foyer, un geste offert,
     une remise de la main sur tout ou sur une ligne, un autre code). */
  const autreRemiseIci = famPctCompte > 0 || gesteAuPanier || discountPctSaisi > 0 || discountXofSaisi > 0
    || remisesALaMain.some((r) => (r?.pct ?? 0) > 0 || (r?.xof ?? 0) > 0);
  /* Une séance de suite ne se paie pas (la série est réglée sur sa première
     séance) : rien à remiser, et aucun code à compter. Une abonnée à la date
     ne prend pas de place, que ce rituel soit couvert ou non. */
  const couvertIci = effCovered || estSuite || (appt?.seriesIndex ?? 1) > 1;
  const forfaitIci = forfaitOn && String(forfaitStr).trim() !== '';
  /* LES HEURES DE LA VENUE — 18 décembre 2026. « Change l'offre de saison de
     mardi à vendredi à 2 jours le mercredi et le samedi de 16h à 18h »
     (Yéman). L'offre se juge à l'heure CHOISIE ici (`time`), celle que
     l'enregistrement écrit : le prix montré et le prix enregistré sortent du
     même jugement, à chaque heure. Un mercredi à 10 h, plein tarif ; à 16 h,
     la remise. Déplacé hors de la plage, il perd sa place, comme déplacé un
     lundi (`offreDuJourDeLaVenue`). */
  const venueIci = {
    branchId: branch.id, dateIso: date, heure: time, serviceIds, aujourdhui: todayISO(),
    dejaUnCode: !!codeDuRdv,
    couvertParAbonnement: couvertIci || abonneeALaDate,
    forfait: forfaitIci,
    prixConvenus: prixConvenusDeLaTete,
    autreRemise: autreRemiseIci,
    rdvs: tousLesRdv,
    relu: appt ?? null,
    /* Les places prises au comptoir par une cliente de passage, ce jour-là. */
    pieces: invoicesStore.get(),
  };
  const jugeDuJour = rdvFige ? null : lOffreDuJourAuTrone(offresDeLaMaison, { ...venueIci, ecartee: mercrediEcarte });
  const offreDuMercredi = jugeDuJour?.offre ?? null;
  /* Le Rituel Sówà™ ne prend aucune remise (`sansRemise` au catalogue). */
  const poseCandidate = poseLOffreDuJour(offreDuMercredi, serviceIds.map((id) => {
    const sv = byId.get(id);
    const p = sv ? Math.round(tarifs.prixPlein(sv) * (1 - tarifs.gesteDe(sv) / 100)) : 0;
    return { id, prixXof: p, ferme: !!sv && p > 0 && prixFerme(sv, pricing) && !gesteSansRemise(sv) };
  }), remisesALaMain);
  const brutDeLaMain = brutDuRituel({ serviceIds, remisesLignes: remisesALaMain }, byId, tarifs);
  const duMercredi = poseCandidate ? ceQueRetireLeMercredi({
    sansLuiXof: brutDeLaMain,
    avecLuiXof: brutDuRituel({ serviceIds, remisesLignes: poseCandidate.remisesLignes }, byId, tarifs),
    brutNuXof: brutDuRituel({ serviceIds, remisesLignes: [] }, byId, tarifs),
    arrondir: !chosen.some((sv) => !prixFerme(sv, pricing)),
  }) : null;
  /* La famille en francs d'un rendez-vous déjà enregistré (une reprise, Ma
     Couronne) garde son nom à l'enregistrement : c'est par lui que la fenêtre,
     rouverte, la reconnaît. */
  const familleEnFrancs = !(prixMode === 'remise' && famPct > 0 && discountPctSaisi === famPct) && !!appt?.remiseFamille
    ? Math.min(Math.max(0, discountXofSaisi), Math.max(0, Math.round(appt.remiseFamilleXof ?? appt.discountXof ?? 0)))
    : 0;
  /* Une offre que l'arrondi mange en entier ne se pose pas : un code qui ne
     retire rien ne serait que du bruit au Carnet. */
  const poseDuMercredi = poseCandidate && duMercredi && duMercredi.mercrediXof > 0 ? poseCandidate : null;
  /* Ce que lisent le total, l'acompte et l'enregistrement : une seule remise,
     rien n'est plus écarté au profit d'une autre. */
  const discountPct = discountPctSaisi;
  const discountXof = discountXofSaisi;
  /* LES REMISES DE LIGNE DU RENDEZ-VOUS : celles de la main, et celles du
     mercredi quand il se pose. C'est ce tableau que tout lit ensuite : le
     prix de chaque ligne, le total, le gel, l'enregistrement. */
  const remisesL = poseDuMercredi?.remisesLignes ?? remisesALaMain;
  /* Les lignes exceptionnelles telles qu'elles s'enregistrent : dans le brut, et dégelant le prix quand elles changent. */
  const libresPropres = lignesLibresPropres(lignesLibres);
  const grossBase = brutDuRituel({ serviceIds, remisesLignes: remisesL, lignesLibres: libresPropres }, byId, tarifs);
  const servicesChanged = (!!appt && [...appt.serviceIds].sort().join('|') !== [...serviceIds].sort().join('|'))
    || (!!appt && lignesLibresDifferent(appt.lignesLibres, libresPropres));
  /* Prestation à prix variable ou sur devis : le montant se fixe au fauteuil. Le
     montant convenu (saisi dans la modale) prime alors sur la somme de référence ;
     à défaut, on retient le prix de départ. */
  /* CE QUI RESTE VRAIMENT À TARIFER — et rien d'autre.
     Le critère n'est PAS « la prestation n'est pas à prix fixe » : une SÍNSIN
     Élaborée est déclarée « variable », mais son prix est exactement connu dès
     qu'on a le calibre ou le comptage de la cliente — l'écran l'affiche
     d'ailleurs en clair, « 35 000 F » et non « dès 35 000 F ». Lui ouvrir un
     champ de saisie faisait redemander un montant déjà calculé, sur une ligne
     qui affichait déjà son prix : deux nombres, et l'on ne savait plus lequel
     comptait (constaté le 11 août).

     `prixFerme` porte déjà cette question — « son prix est-il exactement connu
     pour cette cliente ? » — et il tient compte du prix convenu avec elle. Un
     champ ne s'ouvre donc que là où la réponse est NON : une prestation sur
     devis, ou une variable dont le modèle ne permet pas encore de trancher. */
  const estLibre = (sv: Service) => !prixFerme(sv, pricing);
  const needsAmount = chosen.some(estLibre);
  /* UNE SEULE prestation à prix libre → le montant se saisit SUR SA LIGNE.
     Au-delà, un champ par ligne mentirait : le rendez-vous ne porte qu'un
     montant, et deux champs le réécriraient l'un après l'autre. */
  const libres = chosen.filter(estLibre);
  const seulPrixLibre = libres.length === 1;
  /* UNE REMISE QU'ON VIENT DE POSER DÉGÈLE LE PRIX — 18 août 2026.

     Le gel protège l'histoire : relire un rituel de mars ne le retarife pas. Mais
     il l'emporterait aussi sur un geste qu'on est en train de faire — on pose
     −50 %, le total ne bouge pas, et la remise « ne marche pas ».

     On compare donc les remises À L'ÉCRAN à celles ENREGISTRÉES : si elles ont
     changé, c'est une décision d'aujourd'hui et le prix se recalcule. Si elles
     sont identiques — le cas d'une simple réouverture —, le gel tient. Sans
     cette comparaison, rouvrir un vieux rituel remisé le retariferait tout seul,
     ce qui est exactement la faute que le gel existe pour empêcher. */
  const signatureRemises = (rs: readonly ({ pct?: number; xof?: number } | null | undefined)[] | undefined, n: number) =>
    Array.from({ length: n }, (_, i) => `${rs?.[i]?.pct ?? 0}/${rs?.[i]?.xof ?? 0}`).join('|');
  const remisesChangees = signatureRemises(remisesL, serviceIds.length)
    !== signatureRemises(appt?.remisesLignes, serviceIds.length);
  const keepFrozen = !needsAmount && typeof frozenXof === 'number' && !servicesChanged && !refreshPrice && !remisesChangees;
  /* LE NET D'UN CODE MONTE AU MILLIER ICI AUSSI — 2 novembre 2026. La règle
     du 23 octobre 2026 (`arrondiDuCodeAuRdv`) ne se lisait que sur un
     rendez-vous SANS prix : cette fenêtre, qui fige le prix, enregistrait
     8 500 F là où le Carnet lisait 9 000 F. Un rendez-vous qui porte un code
     dont les remises de ligne mordent (le mercredi de la Maison, ROSE15 posé
     par le site) monte au millier supérieur, sans jamais rendre plus que la
     remise. Le passé ne bouge pas : honoré ou déjà payé, rien ne s'arrondit ;
     un prix libre à saisir non plus, son net n'est pas encore connu. */
  const codeRetenu = poseDuMercredi?.codeOffre ?? codeDuRdv;
  const arrondiDuCode = codeRetenu && !needsAmount && !(appt && (appt.status === 'honoré' || apptPaidXof(appt) > 0))
    ? arrondiDuNet(grossBase, brutDuRituel({ serviceIds, remisesLignes: [], lignesLibres: libresPropres }, byId, tarifs) - grossBase, PALIER_DU_CODE_XOF)
    : 0;
  const grossXof = keepFrozen ? (frozenXof as number) : grossBase + arrondiDuCode;
  /* CE QUE L'OFFRE DU JOUR RETIRE, l'arrondi au millier repris : le panier le
     dit sur sa ligne, le bandeau aussi (4 novembre 2026). */
  const retireParLaPlace = poseDuMercredi ? Math.max(0, brutDeLaMain - (grossBase + arrondiDuCode)) : 0;
  /* Le décompte, tel que le bandeau et le panier l'écrivent : « Places
     limitées · Remise : il reste 2 places » avant la pose, « Places limitées ·
     place tenue » quand ce rendez-vous la garde. */
  const placeDite = poseDuMercredi && jugeDuJour ? ditLaPlaceDuRdv(jugeDuJour) : '';

  /* LE MONTANT CONVENU NE VAUT QUE POUR LES PRESTATIONS À PRIX LIBRE.
     Il REMPLAÇAIT le total du rituel : une reprise SÍNSIN à 45 000 F posée à
     côté d'une prestation sur mesure disparaissait dès qu'on saisissait
     12 000 F pour celle-ci — le rendez-vous valait 12 000 F au lieu de 57 000,
     et rien ne le disait (constaté le 11 août). Le montant se substitue
     désormais au SEUL bloc des prix libres ; les prestations à prix fixe
     gardent le leur et s'ajoutent.

     Sans montant saisi, le bloc libre garde son prix de départ — zéro pour une
     prestation sur devis, le prix annoncé pour une variable. */
  /* LE PRIX PLEIN ET LE GESTE, SÉPARÉMENT (16 août) — la facture doit pouvoir
     écrire « 10 000 F · remise −100 % » là où l'écran du rituel l'écrit. Les
     confondre en un seul nombre rendait le cadeau invisible sur la pièce. */
  const prixPlein = tarifs.prixPlein;
  const gesteDe = tarifs.gesteDe;
  /* LA REMISE POSÉE À LA MAIN SUR CETTE LIGNE — 18 août 2026.
     « La remise par prestation ne marche pas » (Yéman) : le bloc calculait bien
     « 30 000 F au lieu de 60 000 F », mais la ligne affichait toujours 60 000 et
     le total du rituel les comptait entiers. La remise ne vivait que dans son
     propre affichage — elle n'entrait dans AUCUN calcul de la modale.

     Elle entre ici, au seul endroit qui donne le prix d'une ligne : tout ce qui
     en découle — le montant à droite, le total du bandeau, ce qui part à
     l'enregistrement — suit d'un coup. Un prix calculé à deux endroits finit
     toujours par diverger ; celui-ci n'a qu'une source.

     L'index vient de `serviceIds` et non de `chosen` : les deux divergent dès
     qu'une fiche a disparu du catalogue, et la remise irait au geste voisin.
     9 octobre 2026 : la formule vit dans `netDeLaLigne`, la même pour tous. */
  const prixDe = (sv: Service) =>
    netDeLaLigne(prixPlein(sv), gesteDe(sv), remiseDeLigne({ remisesLignes: remisesL }, serviceIds.indexOf(sv.id)));
  const grossLibre = libres.reduce((s, sv) => s + prixDe(sv), 0);
  const grossFixe = Math.max(0, grossBase - grossLibre);
  /* LA PART LIBRE DÉJÀ FIGÉE — retrouvée en ôtant les prix fixes du total
     enregistré. C'est elle que le champ affiche à la réouverture, et c'est ce
     qui rend le geste NEUTRE : rouvrir puis enregistrer sans rien toucher
     redonne exactement le même total. */
  const libreFige = needsAmount && appt?.priceXof != null
    ? Math.max(0, Math.round(appt.priceXof) - grossFixe)
    : undefined;
  const amountStr = amount ?? (libreFige != null ? String(libreFige) : '');
  /* « 0 » EST UNE VALEUR (12 août). L'ancien `(amountNum || grossLibre)` ne
     distinguait pas « zéro convenu » de « rien saisi » : taper 0 (rituel
     offert sur la part libre) enregistrait quand même le prix de départ, et
     une part libre FIGÉE à zéro — tarif monté au Catalogue, prestation fixe
     ajoutée dans la modale, abonnement décoché — regonflait le rituel à la
     réouverture : la résurgence du bug « il remet 8 000 » par le cas zéro.
     Seul un champ VIDE retombe sur le prix de départ, comme l'aide le dit. */
  const amountNum = amountStr.trim() === '' ? null : (parseInt(amountStr.replace(/[^0-9]/g, ''), 10) || 0);
  const effGross = needsAmount ? grossFixe + (amountNum ?? grossLibre) : grossXof;
  /* REMISE VISIBLE « prix d'origine conservé » : chaque prestation reste affichée à
     son prix PLEIN (personalPriceXof, somme = grossBase) ; quand le total effectif
     figé est INFÉRIEUR au prix du jour, l'écart est une remise explicite — le RDV
     et la facture montrent les mêmes prix pleins + la même remise. Ne vaut que pour
     les rituels tout-en-prix-fixe (variable/devis : montant saisi au fauteuil). */
  /* UN MOMENT EN PLUSIEURS VENUES EST UN FORFAIT, PAS UNE REMISE : « je ne veux pas voir de remise pour la facture, je veux juste voir forfait 45 000 » (Yéman, 7 novembre 2026). Sa part est son prix convenu : ni « prix d'origine conservé », ni « au tarif du jour », ni écart en remise. */
  const frozenRemiseXof = !needsAmount && keepFrozen && !appt?.momentEnTrois && grossBase + arrondiDuCode > effGross ? grossBase + arrondiDuCode - effGross : 0;
  /* Information « prix d'origine ≠ tarif du jour » — ne vaut que pour les prix FIXES. */
  const frozenDiffers = !needsAmount && !appt?.momentEnTrois && typeof frozenXof === 'number' && Math.round(frozenXof) !== Math.round(grossBase + arrondiDuCode);
  /* Pourcentage d'abord, puis remise en CFA — jamais sous zéro. Même ordre que
     `apptNetXof`, sinon l'aperçu de la modale mentirait sur le net encaissé.
     Rituel couvert par l'abonnement → rien à facturer (0). */
  /* Le forfait : un total, et le taux qu'il représente — l'un remplit l'autre.
     On négocie tantôt un montant rond (« les quatre pour 60 000 »), tantôt un
     pourcentage ; le comptoir ne devrait pas avoir à faire la conversion. */
  const forfaitNum = Math.max(0, Math.round(Number(String(forfaitStr).replace(/[^0-9]/g, '')) || 0));
  const forfaitPose = forfaitOn && String(forfaitStr).trim() !== '';
  const forfaitPct = effGross > 0 ? Math.round((1 - forfaitNum / effGross) * 1000) / 10 : 0;
  const setForfaitParPct = (v: string) => {
    const p = Math.max(0, Math.min(100, Number(String(v).replace(',', '.')) || 0));
    setForfaitStr(String(Math.max(0, Math.round(effGross * (1 - p / 100)))));
  };
  /* LA REMISE FAMILLE ÉPARGNE LES FORFAITS (14 août, décision de Yéman) : un
     forfait est déjà réduit par construction — le remiser encore le réduirait
     deux fois. Quand la remise posée EST celle du compte famille (même
     identité que partout : discountPct === famPct), le pourcentage ne porte
     que sur la part hors forfaits. Une remise manuelle, elle, porte sur tout
     — c'est un geste de la main, pas un barème. */
  /* NI SUR UN GESTE SANS REMISE (4 novembre 2026) : le Rituel Sówà™ ne prend
     aucune remise, famille comprise (`gesteSansRemise`, `sansRemise` au
     catalogue). Il sort de la part remisée comme un forfait. */
  const forfaitPartXof = chosen
    .filter((sv) => regimeTarifaire(sv, cats).k === 'forfait' || gesteSansRemise(sv))
    .reduce((s, sv) => s + prixDe(sv), 0);
  const remiseEstFamille = prixMode === 'remise' && famPct > 0 && discountPct === famPct;
  const baseRemisePct = remiseEstFamille ? Math.max(0, effGross - forfaitPartXof) : effGross;
  /* NI LA REMISE SUR TOUT DE LA MAIN (4 novembre 2026, au sélecteur : « le
     Rituel Sówà™ ne prend AUCUNE remise, même posée à la main ») : le
     pourcentage et les francs portent sur le reste du rendez-vous
     (`laRemiseSurTout`). Sans geste sans remise, le calcul d'hier. */
  const sansRemiseXof = chosen.filter((sv) => gesteSansRemise(sv)).reduce((s, sv) => s + prixDe(sv), 0);
  const surTout = laRemiseSurTout({
    brutXof: effGross, sansRemiseXof, pct: discountPct, xof: discountXof,
    ...(remiseEstFamille ? { basePctXof: baseRemisePct } : {}),
    /* L'ARRONDI DES REMISES EN % (7 novembre 2026) : un pourcentage qu'on pose
       aujourd'hui monte au 500 F supérieur et s'écrit en francs ; celui que le
       rendez-vous porte déjà, rouvert sans y toucher, reste ce qu'il était. */
    arrondi: !(appt && (appt.discountPct ?? 0) === discountPct),
  });
  /* En francs exacts — c'est CE montant que l'enregistrement fige. */
  const remiseFamilleXof = remiseEstFamille ? surTout.pctXof : 0;
  const totalXof = effCovered
    ? 0
    : forfaitPose
      ? forfaitNum
      : surTout.netXof;
  /* CE QUE L'ENREGISTREMENT ÉCRIT. Un forfait posé efface les remises ; la
     remise famille se fige en francs (part hors forfaits et hors Sówà × taux) ;
     le pourcentage de la main aussi quand le rendez-vous porte un geste sans
     remise (`enFrancs`) : `apptNetXof` l'appliquerait sinon au Sówà. */
  const discountPctEcrit = effCovered || forfaitPose || remiseEstFamille || surTout.enFrancs ? undefined : (discountPct || undefined);
  const discountXofEcrit = effCovered || forfaitPose ? undefined
    : remiseEstFamille ? ((surTout.xof + remiseFamilleXof) || undefined)
    : ((surTout.enFrancs ? surTout.pctXof + surTout.xof : surTout.xof) || undefined);
  /* Acompte piloté par Paramètres : SEULEMENT les prestations qui l'exigent,
     CHACUNE à son propre taux. Aucune (ou taux 0) → pas d'acompte. */
  /* APRÈS DEUX ABSENCES, UN ACOMPTE D'OFFICE (1er décembre 2026, audit B4) :
     sur un rendez-vous NEUF d'une cliente qui a manqué `seuil` rendez-vous sur
     la fenêtre du réglage, chaque prestation prend au moins le taux réglé ; le
     comptoir peut le retirer pour cette fois. Sans taux réglé, le panier le
     dit et rien ne change (shared/annulations-pur). */
  const [sansAcompteDAbsences, setSansAcompteDAbsences] = useState(false);
  const acompteAbsences = useMemo(() => {
    if (appt || !clientId) return null;
    const r = reglageDesAbsences(settings.regleDesAbsences);
    return acompteApresAbsences({ absences: absencesDe(tousLesRdv, clientId, momentDuSalon().jour, r.fenetreMois), reglage: r, sansCetteFois: sansAcompteDAbsences });
  }, [appt, clientId, tousLesRdv, settings.regleDesAbsences, sansAcompteDAbsences]);
  const pctAcompte = (id: string) => pctAvecLesAbsences(depositPctFor(id), acompteAbsences);
  const depositServiceIds = chosen.filter((s) => pctAcompte(s.id) > 0).map((s) => s.id);
  /* La remise en CFA ne se répartit pas prestation par prestation : l'acompte se
     calcule sur le prix remisé en %, puis on le plafonne au net — réclamer un
     acompte supérieur au total à payer n'aurait aucun sens. */
  const depositXof = Math.min(acompteDuPanier(chosen, discountPct, pctAcompte), totalXof);
  const hasDeposit = depositXof > 0;
  /* Un pourcentage n'est affichable que s'il est unique parmi les prestations
     concernées ; sinon seul le montant a du sens. */
  const depositRates = [...new Set(chosen.map((s) => pctAcompte(s.id)).filter((p) => p > 0))];
  const depositPct = depositRates.length === 1 ? depositRates[0] : null;

  /* CE QUI S'ÉCRIT SUR LE RITUEL. `baseXof` se réaffirme à chaque enregistrement :
     c'est le prix plein contre lequel la Maison vient de consentir ce total.
     La date, elle, ne bouge que si le total change — rouvrir une fiche ne
     redate pas une promesse déjà faite. */
  const forfaitEnregistre: Appointment['forfait'] =
    effCovered || !forfaitPose
      ? undefined
      : {
          nom: forfaitNom.trim() || undefined,
          totalXof: forfaitNum,
          baseXof: effGross,
          poseAt: appt?.forfait && appt.forfait.totalXof === forfaitNum ? appt.forfait.poseAt : todayISO(),
        };

  const nomDe = (id: string) => clients.find((c) => c.id === id)?.name ?? 'cette cliente';
  /* On ne s'offre pas son propre rituel : la mention n'aurait aucun sens et
     ferait compter la dépense deux fois au même compte. */
  const offertRetenu = offertPar && offertPar !== clientId ? offertPar : undefined;

  /* L'ENREGISTREMENT DIT S'IL A ÉCRIT — 13 septembre 2026. Il rendait rien :
     « Enregistrer et encaisser » ne pouvait donc pas savoir qu'une tête ou une
     prestation manquait, et aurait ouvert l'encaissement d'une fiche jamais
     écrite. `true` = écrit, `false` = refusé, avec son message à l'écran. */
  /* ══ LA MAIN DOIT ÊTRE À LA HAUTEUR DE L'ACTE — 16 septembre 2026 ═══
     Maquette `maquette-les-trois-paliers.html`, arbitrage : on AVERTIT, la
     direction tranche ; un réglage « strict » refuse. L'acte du rituel est
     le plus haut palier de ses prestations ; les mains sont le maître au
     fauteuil et les mains posées par prestation. Une main sans habilitation
     posée n'avertit jamais : on ne devine pas. */
  const avertHabilitation = useMemo(() => {
    const acte = chosen.reduce<Palier | null>((p, sv) => plusHautDes(p, sv.palier), null);
    const ids = new Set(mains.flat());
    const lesMains = [
      ...equipe.filter((m) => sameName(m.name, master)),
      ...equipe.filter((m) => ids.has(m.id) && !sameName(m.name, master)),
    ];
    return avertissementDHabilitation({ acte, mains: lesMains.map((m) => ({ nom: m.name, palier: m.palier ?? null })) });
  }, [chosen, mains, master, equipe]);
  /* LA GRILLE DES COMPÉTENCES ET LE PLANNING AVERTISSENT AUSSI — 14 octobre
     2026 (direction des RH, choix : la grille avertit, elle ne bloque pas).
     Mêmes mains que l'habilitation ; une main sans grille posée n'avertit
     jamais. Un rendez-vous posé sur une main en repos ou en congé se dit. */
  const [planningRh] = usePlanning();
  const avertRh = useMemo(() => {
    const ids = new Set(mains.flat());
    const lesMains = [
      ...equipe.filter((m) => sameName(m.name, master)),
      ...equipe.filter((m) => ids.has(m.id) && !sameName(m.name, master)),
    ];
    const lesCats = Array.isArray(cats) ? cats : [];
    const grille = avertissementDeLaGrille({
      familles: chosen.map((sv) => familleDe(sv.categoryId, lesCats)),
      mains: lesMains.map((m) => ({ nom: m.name, competences: m.competences })),
      nomDeLaFamille: (id) => { const c = lesCats.find((x) => x.id === id); return c?.label || c?.fon || 'Ce geste'; },
    });
    const auPlanning = avertissementDuPlanning({ planning: planningRh, date, mains: lesMains.map((m) => ({ id: m.id, nom: m.name })) });
    return [grille, auPlanning].filter((t): t is string => !!t);
  }, [chosen, mains, master, equipe, cats, planningRh, date]);

  /* ══ LE « + RDV » EN TROIS QUESTIONS — 24 octobre 2026 ═══════════════
     Qui, quoi, quand, puis « Plus d'options » : une rangée ouverte à la fois,
     la semaine de son jour de reprise, la raison d'une heure prise. Les règles
     vivent dans `rdv-fluide-pur.ts` ; ici, seulement l'état de l'écran.

     LE MOMENT SE CHOISIT. 9 h aujourd'hui n'était qu'une valeur de départ, et
     elle se posait sans qu'on l'ait regardée. Un rendez-vous relu, ou ouvert
     depuis une case de l'agenda, a déjà le sien. */
  const [momentChoisi, setMomentChoisi] = useState(!!appt || !!initial?.time);
  const [forcePlein, setForcePlein] = useState(false);
  /* LE VOLET OUVERT (28 octobre 2026) : aucun d'office ; « Choisir la
     prestation » s'ouvre seul pour une cliente sans habitude. */
  const [rang, setRang] = useState<Rangee>('');
  /* La case revient quand on change de cliente ; sinon, sa fiche. */
  const [changeQui, setChangeQui] = useState(false);
  /* LA CONFIRMATION WHATSAPP, COCHÉE D'OFFICE (arbitrage du 28 octobre 2026). */
  const [avecConfirmation, setAvecConfirmation] = useState(true);
  /* L'écran « posé » : le rendez-vous qu'on vient d'écrire. */
  const [poseLe, setPoseLe] = useState<Appointment | null>(null);
  /* LE MOMENT EN TROIS VENUES (7 novembre 2026) : comment le règle-t-elle, et
     les dates des deux venues d'entretien (rangs 2 et 3). */
  const [reglementDuMoment, setReglementDuMoment] = useState<'comptant' | 'trois'>('comptant');
  const [venuesDuMoment, setVenuesDuMoment] = useState<VenueChoisie[]>(() => Array.from({ length: VENUES_DU_MOMENT_CUIR_CHEVELU - 1 }, () => ({ date: '', time: '' })));
  /* Les prénoms des sœurs posées avec elle (le parcours du foyer, 4 novembre 2026). */
  const [foyerPose, setFoyerPose] = useState('');
  /* Son rituel habituel se pose une fois par cliente choisie, jamais par-dessus une saisie. */
  const [habitudeDe, setHabitudeDe] = useState<string>(appt?.clientId ?? '');
  const basculeRang = (r: Rangee) => setRang((x) => (x === r ? '' : r));
  /* LES ÉTAPES ET LE PANIER OUVRENT LEUR VOLET, ils ne le referment jamais
     (4 novembre 2026, maquette 51siicjB…) : le volet vient sous les yeux. */
  const ouvreLeVolet = (r: 'quoi' | 'quand' | 'plus') => {
    setRang(r);
    const titre = { quoi: 'La prestation', quand: 'Le jour, l’heure, le maître', plus: 'Prix, formule, note' }[r];
    requestAnimationFrame(() => document.querySelector(`.trc-rdv4__volet[aria-label="${titre}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };
  /* UNE LIGNE EXCEPTIONNELLE DE PLUS (27 décembre 2026) : depuis le panier
     comme depuis le volet. Une ligne encore vide ne se double pas ; le volet
     de la prestation s'ouvre et le libellé neuf prend le doigt. */
  const ajouteUneLigneLibre = () => {
    setLignesLibres((prev) => {
      const der = prev[prev.length - 1];
      return der && !der.libelle.trim() && !(der.prixXof > 0) ? prev : [...prev, { libelle: '', prixXof: 0 }];
    });
    ouvreLeVolet('quoi');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const bandes = document.querySelectorAll<HTMLInputElement>('[data-ligne-libre] input[aria-label^="Libellé"]');
      bandes[bandes.length - 1]?.focus();
    }));
  };
  const [debutChoisi, setDebutChoisi] = useState<string | null>(null);
  const [jourVu, setJourVu] = useState<string | null>(null);
  const [blocages] = useBlocages();
  /* Le jour du salon, pas celui du poste (20 novembre 2026, `momentDuSalon`). */
  const aujourdhui = momentDuSalon().jour;
  const sieges = Math.max(0, branch.seats ?? 0);
  /* SON JOUR DE REPRISE : le même juge que sa fiche, sur ses seules venues
     honorées ; un rendez-vous déjà pris se dit à part (`dejaPose`). */
  const reprise = useMemo(() => {
    if (!clientId) return null;
    const c = predictNextVisit(tousLesRdv.filter((a) => a.status === 'honoré' && a.id !== appt?.id), clients, clientId, aujourdhui);
    return c.predicted && c.iso ? { iso: c.iso, jours: c.avgDays } : null;
  }, [clientId, tousLesRdv, clients, appt?.id, aujourdhui]);
  /* SA DERNIÈRE VENUE (15 novembre 2026, arbitrage D du rendez-vous
     suggéré) : les semaines « après sa venue » s'en comptent. */
  const saDerniereVenue = useMemo(() => (clientId
    ? tousLesRdv
      .filter((a) => a.clientId === clientId && a.status === 'honoré' && a.date <= aujourdhui && a.id !== appt?.id)
      .reduce<string | null>((d, a) => (!d || a.date > d ? a.date : d), null)
    : null), [clientId, tousLesRdv, appt?.id, aujourdhui]);
  const dejaPose = useMemo(() => (clientId
    ? branchAppts
      .filter((a) => a.clientId === clientId && a.id !== appt?.id && a.status !== 'annulé' && a.status !== 'honoré' && a.date >= aujourdhui)
      .sort((a, b) => a.date.localeCompare(b.date) || timeToMin(a.time) - timeToMin(b.time))[0]
    : undefined), [clientId, branchAppts, appt?.id, aujourdhui]);
  const ancre = ancreDeLaSemaine({ dateDuRdv: appt?.date ?? initial?.date, reprise: reprise?.iso, aujourdhui });
  const debutSemaine = debutChoisi ?? debutDeLaSemaine(ancre, aujourdhui, !!appt);
  /* LA TÊTE LOURDE — 1er décembre 2026 (une seule règle de pose, A5) : 150
     locks ou plus, annoncés sur le rendez-vous ou lus sur sa fiche, comme la
     base (`tete_lourde`, 0238). Deux têtes lourdes ne vont jamais ensemble
     chez Team. */
  const lourdeDuRdv = (a: Appointment) => teteLourde((a as { locksAnnonces?: unknown }).locksAnnonces)
    || teteLourde(clients.find((c) => c.id === a.clientId)?.lockCount);
  const lourdeIci = teteLourde(rdvClient?.lockCount);
  /* CE QUI OCCUPE LES FAUTEUILS UN JOUR : tout rendez-vous non annulé, sauf
     celui qu'on relit (il ne se gêne pas lui-même). */
  const occupesDe = (iso: string): Occupant[] => branchAppts
    .filter((a) => a.date === iso && a.status !== 'annulé' && a.id !== appt?.id)
    .map((a) => ({
      maitre: a.master,
      debutMin: timeToMin(a.time),
      dureeMin: apptDurationMin(a, byId),
      lourde: lourdeDuRdv(a),
      qui: clients.find((c) => c.id === a.clientId)?.name,
    }));
  /* LES PLACES DU MAÎTRE CHOISI (1er décembre 2026) : le même juge que la
     raison de l'heure, la tête de la venue comprise. */
  const placesDe = (iso: string) => {
    return placesDuJour({
      iso,
      aujourdhui,
      maintenantMin: momentDuSalon().minutes,
      ouverture: openingForIso(iso),
      durationMin: dureeRetenue,
      occupes: occupesDe(iso),
      bloques: plagesBloquees(blocages, branch.id, iso, master),
      sieges,
      maitre: master,
      lourde: lourdeIci,
    });
  };
  const semaine = septJours(debutSemaine).map(placesDe);
  /* LE FIL DES SEMAINES — 14 novembre 2026, maquette « Dans trois semaines ».
     Seize semaines depuis aujourd'hui : les places pour la durée de sa tête,
     le remplissage des fauteuils (les minutes prises sur fauteuils ×
     ouverture), les exceptions d'horaires de la Maison qui portent un nom, et
     sa date. Les places viennent du même `placesDe` que la semaine. */
  const [exceptionsHoraires] = useExceptionsHoraires();
  const filDuRdv = useMemo(() => (chosen.length === 0 ? [] : filDesSemaines({
    aujourdhui,
    jusqua: debutSemaine,
    saDate: !appt && reprise?.iso ? reprise.iso : null,
    jour: (iso) => {
      const p = placesDe(iso);
      const nom = exceptionsHoraires.find((e) => e.date === iso && !e.staffId && e.note?.trim())?.note?.trim() ?? null;
      return {
        ferme: p.ferme,
        passe: p.passe,
        libres: p.heures.length,
        remplissage: remplissageDuJour({ ouverture: openingForIso(iso), occupes: occupesDe(iso), sieges }),
        note: nom,
      };
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [chosen.length, aujourdhui, debutSemaine, appt?.id, reprise?.iso, branchAppts, dureeRetenue, blocages, branch.id, master, sieges, exceptionsHoraires, byId, lourdeIci]);
  /* LE JOUR MONTRÉ : celui qu'on a touché, sinon celui du rendez-vous, sinon
     son jour de reprise, sinon le premier jour de la semaine qui a une place :
     le prochain créneau se propose sans qu'on le cherche. */
  const jourMontre = jourVu ?? (momentChoisi || initial?.date ? date : null);
  /* AUJOURD'HUI D'ABORD — 24 octobre 2026 (« la date d'aujourd'hui doit être
     proposée automatiquement quand on ouvre Quand ? », Yéman). Sans jour
     touché ni moment, c'est aujourd'hui qui se montre, ses places dessous ;
     hors de la semaine montrée, le premier jour qui a une place. */
  const jourDuJour = jourMontre
    ? semaine.find((j) => j.iso === jourMontre)
    : semaine.find((j) => j.iso === aujourdhui) ?? semaine.find((j) => j.heures.length > 0);
  const jourDit = (iso: string) => jourEnLettres(iso).replace(/^./, (c) => c.toLowerCase());
  /* UN RITUEL HONORÉ QUI N'A PAS BOUGÉ NE SE REJUGE PAS (24 octobre 2026) :
     depuis la règle unique (1er décembre 2026), tout motif se dit en rouge ;
     un rituel passé rouvert pour l'encaisser n'a rien à apprendre des places. */
  const honoreImmobile = !!appt && status === 'honoré' && appt.status === 'honoré' && date === appt.date && time === appt.time;
  const raison = momentChoisi && !honoreImmobile
    ? raisonDeLHeure({
      heure: time,
      durationMin: dureeRetenue,
      maitre: master,
      ouverture: openingForIso(date),
      occupes: occupesDe(date),
      bloques: plagesBloquees(blocages, branch.id, date, master),
      sieges,
      jourDit: jourDit(date),
      premiereLibre: (semaine.find((j) => j.iso === date) ?? placesDe(date)).heures[0] ?? null,
      lourde: lourdeIci,
      autresMaitres: maitresPermis(chosen.map((sv) => sv.name), branch.masters),
      depassementMin: depassementDeLaFermeture(date, aujourdhui),
    })
    : null;
  const bloque = bloqueLaPose({
    raison,
    statut: status,
    date,
    time,
    dureeMin: dureeRetenue,
    maitre: master,
    relu: appt ? { date: appt.date, time: appt.time, dureeMin: apptDurationMin(appt, byId), maitre: appt.master ?? '' } : undefined,
    force: forcePlein,
  });
  /* « POSER QUAND MÊME » NE VAUT QUE POUR L'HEURE OÙ ON L'A DIT : un autre
     jour, une autre heure, une autre durée se rejugent. */
  useEffect(() => { setForcePlein(false); }, [date, time, dureeRetenue]);

  /* ══ LA BASE, AVANT D'ÉCRIRE — 1er décembre 2026 (audit A5) ════════════
     « Plus de double réservation depuis le comptoir ». Le poste juge la
     place sur ce qu'il sait ; un autre poste, Ma Couronne, le site ou Opale
     ont pu la prendre depuis. Juste avant d'écrire un rendez-vous neuf ou
     déplacé (ou allongé, ou passé à un autre maître), la fenêtre relit à la
     base ce qui occupe ce jour (`creneaux_occupes`, lecture seule) et
     rejuge les fauteuils et le maître. Prise : elle le dit, « Choisir une
     autre heure » ou « Poser quand même ». Hors ligne : le poste décide seul
     et le dit. Une autre place choisie, un autre maître : tout se rejuge. */
  const laBase = useLaBaseAvantDEcrire();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { laBase.oublie(); setForcePlein(false); }, [date, time, dureeRetenue, master]);
  const cleDeLaPlace = `${date}|${time}|${master}|${dureeRetenue}`;
  const aRelireALaBase = (statut: Appointment['status']): boolean => statut !== 'annulé' && statut !== 'honoré' && !raison
    && (!appt || appt.date !== date || appt.time !== time || (appt.master ?? '') !== (master ?? '') || dureeRetenue > apptDurationMin(appt, byId));
  const demandeALaBase = async (): Promise<ReponseDeLaBase> => {
    const lu = await litLesPlacesALaBase(branch.id, date);
    if (!lu.lu) return { etat: 'seul', dire: lu.pourquoi === 'hors-ligne' };
    const v = laPlaceALaBase({ creneaux: lu.creneaux, iso: date, heure: time, durationMin: dureeRetenue, sieges, maitre: master, lourde: lourdeIci,
      retirer: appt && appt.status !== 'annulé' && appt.time ? [{ jour: appt.date, maitre: appt.master ?? '', debut: appt.time }] : [] });
    const texte = ditLaBase(v, { heure: time, maitre: master, jourDit: jourDit(date) });
    return texte ? { etat: 'prise', texte } : { etat: 'libre' };
  };

  /* ══ LE MOMENT EN TROIS VENUES — 7 novembre 2026 ═══════════════════════════
     « Le Moment se paie en 3 fois, il faut diviser le paiement en 3 venues »
     (Yéman). Seul le Moment, sur un rendez-vous neuf, au prix de la Maison
     (ni forfait posé à la main, ni formule) : le total est celui du Moment AU
     JOUR de la première venue, FIGÉ ici. Les règles : shared/le-moment-en-trois-pur.ts. */
  const leMomentSeul = !appt && serviceIds.length === 1 && contientLeMoment(serviceIds) && !effCovered;
  const totalDuMoment = needsAmount ? effGross : grossBase;
  /* Quatre venues pour le Moment cuir chevelu SEULEMENT, trois pour le Moment Signature (Yéman, 7 novembre 2026). */
  const nVenues = venuesDuMomentPour(serviceIds[0]);
  /* LE PLAFOND (Moment cuir chevelu) : « Il faut que, avec la remise, la cliente ne paie pas plus de 45 000 F » (Yéman). UNE remise
     (celle que cette fenêtre a retenue) baisse les parts, jamais ne les monte ; chaque part est ramenée au plafond. */
  const plafondDuMoment = nVenues === VENUES_DU_MOMENT_CUIR_CHEVELU ? PLAFOND_PAR_VENUE_CUIR_CHEVELU_XOF : undefined;
  const tiersDuMomentIci = leMomentSeul && !forfaitPose
    ? (plafondDuMoment
      ? tiersPlafonnes(totalDuMoment, nVenues, { plafondXof: plafondDuMoment, remisePct: discountPctEcrit, remiseXof: discountXofEcrit })
      : tiersDuMoment(totalDuMoment, nVenues))
    : null;
  /* `enTrois` : le nom date du plan à trois venues ; il dit aujourd'hui « en plusieurs venues », au nombre de
     `VENUES_DU_MOMENT` (quatre depuis le 7 novembre 2026 : « Il faut mettre 4 venues au total », Yéman). */
  const enTrois = !!tiersDuMomentIci && reglementDuMoment === 'trois';
  /* Les venues suivantes : le Moment cuir chevelu lui-même, ou la venue d'entretien du Moment Signature. */
  const venueDEntretien = serviceDesVenuesSuivantes(serviceIds[0] ?? SERVICE_LE_MOMENT, byId.get(serviceIds[0] ?? SERVICE_LE_MOMENT)?.includes);
  const dureeDeLaVenue = byId.get(venueDEntretien)?.durationMin ?? 150;
  /* ══ LE MOMENT PROGRAMME SES SÉANCES À VENIR — 7 novembre 2026 ═══════════════
     « Quand je prends Le Moment pour un client, ça doit automatiquement programmer les séances à venir » (Yéman).
     Les dates des venues suivantes se PROPOSENT d'office (la venue 1 + le délai du catalogue, même jour, même heure ;
     sinon le jour libre le plus proche, avec sa raison), « Comptant » comme « plusieurs venues », et restent
     modifiables. Une cliente qui a déjà un Moment en cours n'en reçoit pas un second : l'écran le dit. */
  const heuresLibresLe = (iso: string): string[] => {
    return placesDuJour({
      iso, aujourdhui, maintenantMin: momentDuSalon().minutes, ouverture: openingForIso(iso), durationMin: dureeDeLaVenue,
      occupes: occupesDe(iso), bloques: plagesBloquees(blocages, branch.id, iso, master), sieges, maitre: master, lourde: lourdeIci,
    }).heures;
  };
  const jourFermeLe = (iso: string): boolean => joursFermes.includes(new Date(`${iso}T12:00:00Z`).getUTCDay()) || openingForIso(iso).closed;
  const planDejaOuvert = leMomentSeul && clientId ? planOuvertDeLaCliente(tousLesRdv, clientId, aujourdhui) : null;
  const momentAProgrammer = leMomentSeul && !forfaitPose && !planDejaOuvert;
  const propositionsDesVenues = momentAProgrammer && /^\d{4}-\d{2}-\d{2}$/.test(date) && momentChoisi
    ? proposeLesDatesDesVenues({
      dateVenue1: date, heureVenue1: time, delaisSemaines: delaisDesVenues(byId.get(serviceIds[0])?.includes, nVenues),
      joursPreferes: rdvClient ? joursDeLaTete(rdvClient) : [], aujourdhui, ferme: jourFermeLe, heuresLibres: heuresLibresLe,
    })
    : [];
  /* Ce que la main a choisi prime ; sinon la proposition d'office. */
  const venuesActives: VenueChoisie[] = Array.from({ length: nVenues - 1 }, (_, i) => (venuesDuMoment[i]?.date
    ? venuesDuMoment[i]
    : { date: propositionsDesVenues[i]?.date ?? '', time: propositionsDesVenues[i]?.time ?? '' }));
  /* CE QUE LE MOMENT COMPREND, ET CE QUE CHAQUE VENUE CONSOMME (7 novembre 2026) : lu de `includes` du service en base,
     dans son ordre ; la valeur de carte au prix de cette tête. Lecture seule. */
  const prixDeLaCarte = (s: { id: string }) => { const sv = byId.get(s.id); return sv ? prixDeBase(sv, pricing) : undefined; };
  const leMomentLu = contientLeMoment(serviceIds) ? byId.get(serviceIds[0]) : undefined;
  /* Un rendez-vous d'un plan en plusieurs venues montre CE QUE SA VENUE CONSOMME (son rang), jamais le prix de la carte du Moment : « je ne veux surtout pas voir 218000 » (Yéman, 7 novembre 2026). */
  /* « Je veux ce qui est compris pour la journée d'aujourd'hui, sinon le staff ne saura pas ce qu'il doit faire » (Yéman) : la venue du rendez-vous, jamais tout le Moment en bloc (la venue 1 à la pose). */
  const detailDuMomentIci = leMomentLu ? detailDuService(leMomentLu, byId, { prixDe: prixDeLaCarte }, (appt ? venueDuPlan(appt)?.rang : undefined) ?? 1) : null;
  const detailsDesVenues = momentAProgrammer
    ? detailParVenue([serviceIds[0], ...Array.from({ length: nVenues - 1 }, () => venueDEntretien)], byId, { prixDe: prixDeLaCarte })
    : undefined;
  const heuresDeLaVenue = (i: number): string[] => {
    const iso = venuesActives[i]?.date;
    return iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? heuresLibresLe(iso) : [];
  };
  const raisonDeLaVenue = (i: number) => {
    const v = venuesActives[i];
    if (!v?.date || !v.time) return null;
    return raisonDeLHeure({
      heure: v.time, durationMin: dureeDeLaVenue, maitre: master, ouverture: openingForIso(v.date), occupes: occupesDe(v.date),
      bloques: plagesBloquees(blocages, branch.id, v.date, master), sieges, jourDit: jourDit(v.date), premiereLibre: heuresDeLaVenue(i)[0] ?? null,
      lourde: lourdeIci, depassementMin: depassementDeLaFermeture(v.date, aujourdhui),
    });
  };

  /* ══ LE PARCOURS DU FOYER — 4 novembre 2026 ═══════════════════════════════
     « [F. K.] and [J. K.] always come together, they are sisters. Must find a
     way to keep their appointment under one canal. Everything the same »
     (Yéman). Maquette `public/maquette-le-parcours-du-foyer.html`, ses cinq
     arbitrages tranchés. Les règles vivent dans shared/foyer-pur.ts ; ici,
     ce que la fenêtre en montre et en écrit :
     - un rendez-vous NEUF pour une tête d'un compte « toujours ensemble »
       pose les autres à la même heure, sur l'autre fauteuil, avec les gestes
       de leur âge et un `foyerId` commun (`compagnesAPoser`) ;
     - un rendez-vous DU FOYER relu : changer son jour ou son heure déplace
       tout le foyer, sauf « Seulement elle » (`deplacementDuFoyer`) ;
     - deux têtes du même compte au même jour, à la même heure, sans foyer
       commun : « Elles viennent ensemble ? Les lier » (`aLierAvec`). */
  const rdvDuMagasin = appt ? branchAppts.find((a) => a.id === appt.id) ?? appt : undefined;
  const autresDuFoyerIci = rdvDuMagasin ? autresDuFoyer(rdvDuMagasin, branchAppts) : [];
  const suiventIci = autresDuFoyerIci.filter((a) => a.status !== 'honoré');
  const prenomIci = prenomDe(clients.find((c) => c.id === clientId)?.name) || 'elle';
  const prenomDuRdv = (a: Pick<Appointment, 'clientId' | 'clientName'>) =>
    prenomDe(clients.find((c) => c.id === a.clientId)?.name ?? a.clientName) || 'elle';
  /* « SEULEMENT ELLE » : par rendez-vous relu, jamais retenu d'une fois sur
     l'autre ; décochée, le foyer suit. */
  const [seulementElle, setSeulementElle] = useState(false);
  /* L'ANNULATION PAR LE STATUT : la même question que le bouton, posée sous
     le sélecteur (« les deux, ou seulement elle ? »). */
  const [annuleLeFoyer, setAnnuleLeFoyer] = useState<'tous' | 'elle' | null>(null);
  /* LE MOTIF PAR LE STATUT (1er décembre 2026, audit B4) : « annulé » choisi au
     sélecteur demande pourquoi, sous le sélecteur ; sans réponse, rien ne
     s'écrit. « Reportée » reste le lien « À reprogrammer » du bas. */
  const [motifIci, setMotifIci] = useState<Exclude<MotifDAnnulation, 'reportee'> | null>(null);
  const aLierIci = rdvDuMagasin ? aLierAvec(rdvDuMagasin, branchAppts, clients) : [];
  /* LES TÊTES QUI VIENNENT AVEC ELLE, sur un rendez-vous neuf. `exclues` :
     retirées pour cette fois ; `gestesDesCompagnes` : les gestes changés pour
     l'une (« qu'on peut changer pour l'une », arbitrage 4). Tout se remet à
     zéro quand la tête change. */
  const [exclues, setExclues] = useState<ReadonlySet<string>>(() => new Set());
  const [gestesDesCompagnes, setGestesDesCompagnes] = useState<Record<string, string[]>>({});
  const [compagneOuverte, setCompagneOuverte] = useState<string | null>(null);
  useEffect(() => { setExclues(new Set()); setGestesDesCompagnes({}); setCompagneOuverte(null); }, [clientId]);
  const foyerAPoser = !appt && clientId
    ? compagnesAPoser({
      clientId, fiches: clients, famille: familleDuCompte, rdvs: branchAppts, branchId: branch.id,
      date, time, serviceIds,
      verdictDe: (f) => estKids(f, todayISO()),
      estPourEnfants: (id) => !!byId.get(id)?.reserveEnfants,
      exclues,
    })
    : null;
  /* « Les lier » à la pose, hors de la case : une tête du même compte a déjà
     son rendez-vous à ce jour et à cette heure. Proposé, jamais d'office. */
  const [lierALaPose, setLierALaPose] = useState(false);
  const aLierALaPose = !appt && clientId && momentChoisi && !foyerAPoser?.ensemble
    ? aLierAvec<RdvDuFoyer>({ id: '', clientId, date, time, status: 'confirmé', branchId: branch.id }, branchAppts, clients)
    : [];
  const ctxDuTarif = { bands, sets, cats, byId, tousServices: services, produits: produitsGamme };
  const compagnes = (foyerAPoser?.aPoser ?? []).map((c) => {
    const ids = gestesDesCompagnes[c.clientId] ?? c.serviceIds;
    const fiche = clients.find((x) => x.id === c.clientId);
    /* Chaque tête du foyer juge SA remise famille : aux prix convenus ou
       abonnée à la date, aucune (une seule remise, 4 novembre 2026). */
    const famPctIci = famPctDeLaTete(famPctDuFoyer, {
      prixConvenus: !!fiche && aUnPrixConvenu(fiche),
      abonnee: !!contratPourLaDate(subs, c.clientId, date, plans),
    });
    return { ...c, ids, fiche, chiffre: chiffreDeLaCompagne({ fiche, serviceIds: ids, date, famPct: famPctIci, ctx: ctxDuTarif }) };
  });
  const libresALHeure = compagnes.length > 0
    ? maitresLibres({
      appts: branchAppts, branchId: branch.id, dateIso: date, heure: time,
      dureeMin: Math.max(dureeRetenue, ...compagnes.map((c) => c.chiffre.dureeMin)),
      maitres: branch.masters, dejaPoses: [{ master, time, dureeMin: dureeRetenue }], dureeDe: (a) => apptDurationMin(a, byId),
    })
    : [];
  const maitresDuFoyer = maitresDesCompagnes({
    maitreDeLaTete: master,
    compagnes: compagnes.map((c) => ({ clientId: c.clientId, permis: maitresPermis(c.ids.map((id) => byId.get(id)?.name), branch.masters) })),
    libres: libresALHeure,
  });
  const compagnesPretes = compagnes.filter((c) => c.ids.length > 0);
  const liesALaPose = [
    ...(foyerAPoser?.dejaLa ?? []).filter((d) => d.memeHeure).map((d) => d.apptId),
    ...(lierALaPose ? aLierALaPose.map((a) => a.id) : []),
  ];
  /* LES FAUTEUILS DU FOYER : la tête et ses sœurs à la même heure, plus ce
     qui occupe déjà cette heure. Le comptoir pose quand même (les deux
     fauteuils sont à lui) ; l'écran le dit en cuivre. */
  const fauteuilsDuFoyerPleins = compagnesPretes.length > 0 && sieges > 0 && momentChoisi
    && occupesDe(date).filter((o) => {
      const d = timeToMin(time);
      return d < o.debutMin + o.dureeMin && o.debutMin < d + dureeRetenue;
    }).length + 1 + compagnesPretes.length > sieges;
  /* LES SÍNSIN CHEZ TEAM — 24 octobre 2026 (« un seul maître Team pour les
     SÍNSIN, l'expert n'est proposé que pour les autres services », Yéman).
     À la création, un SÍNSIN pose Team ; un rendez-vous relu garde le sien
     dans la liste (un maître ne change jamais seul). */
  const avecUnSinsin = chosen.some((sv) => estUnSinsin(sv.name));
  const maitresOfferts = maitresPermis(chosen.map((sv) => sv.name), branch.masters);
  const maitresDuSelect = appt && master && !maitresOfferts.includes(master) ? [...maitresOfferts, master] : maitresOfferts;
  useEffect(() => {
    if (!appt && avecUnSinsin && branch.masters.includes(MAITRE_DES_SINSIN) && master !== MAITRE_DES_SINSIN) setMaster(MAITRE_DES_SINSIN);
  }, [appt, avecUnSinsin, master, branch.masters]);
  const pret = !!clientId && serviceIds.length > 0 && momentChoisi;
  /* UNE PLACE CHOISIE POSE LE JOUR ET L'HEURE, JAMAIS LE MAÎTRE : il reste
     celui de la question « Quand ? ». */
  const poseLeMoment = (iso: string, heure: string) => {
    setDate(iso);
    setTime(heure);
    setJourVu(iso);
    setMomentChoisi(true);
  };
  /* LA CLIENTE CHOISIE OUVRE LA BONNE QUESTION : sa fiche quand elle a des
     habitudes à reprendre, sinon la première question sans réponse. */
  const choisisLaCliente = (id: string) => {
    setClientId(id);
    setDebutChoisi(null);
    setJourVu(null);
    setChangeQui(false);
    if (appt) return;
    setRang('');
  };
  const habitude = rituelsHabituels[0];
  const habitudePosee = !!habitude && [...habitude.ids].sort().join('|') === [...serviceIds].sort().join('|');
  /* Son maître habituel, seulement s'il peut recevoir ce rituel (un SÍNSIN va
     chez Team, 24 octobre 2026). */
  const maitreHabituel = habitude?.master && maitresPermis(habitude.ids.map((id) => byId.get(id)?.name), branch.masters).includes(habitude.master)
    ? habitude.master : null;

  /* ══ LA MAISON PROPOSE — 28 octobre 2026 ═══════════════════════════════
     « La prise de RDV qui, quoi, quand ne nous convient toujours pas »,
     « simplifié, interactif, et toujours smart ready » (Yéman ; maquette
     HAgAvCcszQjS1CK8CLPbHN). La cliente choisie, son rituel habituel se pose
     de lui-même avec son maître (une fois, jamais par-dessus une saisie), et
     trois rendez-vous tout prêts se proposent : un toucher pose le moment.
     Sans habitude, « Choisir la prestation » s'ouvre. Les règles vivent dans
     `rdv-fluide-pur.ts` (`propositionsDuRdv`). */
  useEffect(() => {
    if (appt || !clientId || habitudeDe === clientId) return;
    setHabitudeDe(clientId);
    if (serviceIds.length > 0 || estSuite) return;
    if (habitude) {
      poseLesPrestations(habitude.ids);
      if (maitreHabituel) setMaster(maitreHabituel);
      setRang('');
    } else {
      setRang('quoi');
    }
  }, [appt, clientId, habitudeDe, habitude, maitreHabituel, serviceIds.length, estSuite]);
  const sesVenues = useMemo(
    () => (clientId ? tousLesRdv.filter((a) => a.clientId === clientId && a.status === 'honoré' && a.id !== appt?.id) : []),
    [clientId, tousLesRdv, appt?.id],
  );
  const propositions = useMemo(() => {
    if (appt || !clientId || serviceIds.length === 0) return [];
    return propositionsDuRdv({
      aujourdhui,
      placesDe: (iso) => { const p = placesDe(iso); return { ferme: p.ferme, heures: p.heures }; },
      reprise: reprise?.iso ?? null,
      heureHabituelle: heureHabituelle(sesVenues),
      jourHabituel: jourFavoriDe(sesVenues, clientId, aujourdhui)?.jour ?? null,
      jourDit,
      nomDuJour: (j) => NOMS_DES_JOURS[j],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appt, clientId, serviceIds, dureeRetenue, master, branchAppts, blocages, sieges, reprise?.iso, sesVenues, aujourdhui, lourdeIci]);
  /* LES ATTENDUES DE LA SEMAINE : leur reprise tombe dans les sept jours (ou
     est passée depuis moins d'une semaine) et rien n'est posé pour elles.
     Elles se montrent sous la case, avant même qu'on tape. */
  const attendues = useMemo(() => {
    if (appt || clientId) return [];
    const honores = tousLesRdv.filter((a) => a.status === 'honoré');
    const aVenir = new Set(branchAppts.filter((a) => a.status !== 'annulé' && a.status !== 'honoré' && a.date >= aujourdhui).map((a) => a.clientId));
    const fiches = new Map(clients.map((c) => [c.id, c]));
    const debut = ajouteJours(aujourdhui, -7);
    const fin = ajouteJours(aujourdhui, 7);
    const vues = new Set<string>();
    const out: { id: string; name: string; iso: string }[] = [];
    for (const a of branchAppts) {
      if (a.status !== 'honoré' || vues.has(a.clientId)) continue;
      vues.add(a.clientId);
      const c = fiches.get(a.clientId);
      if (!c || c.archived || aVenir.has(c.id)) continue;
      const p = predictNextVisit(honores, clients, c.id, aujourdhui);
      if (p.predicted && p.iso && p.iso >= debut && p.iso <= fin) out.push({ id: c.id, name: c.name, iso: p.iso });
    }
    return out.sort((x, y) => x.iso.localeCompare(y.iso)).slice(0, 6);
  }, [appt, clientId, tousLesRdv, branchAppts, clients, aujourdhui]);
  /* REPRENDRE NE REMPLACE PAS EN SILENCE : des prestations déjà posées
     demandent confirmation, sous le modèle, à la question « Quoi ? ». */
  const reprendsSonRituel = () => {
    if (!habitude) return;
    if (serviceIds.length > 0 && !habitudePosee) {
      setModeleAConfirmer(habitude.ids.join('|'));
      setRang('quoi');
      return;
    }
    poseLesPrestations(habitude.ids);
    if (maitreHabituel) setMaster(maitreHabituel);
    setModeleAConfirmer(null);
    setRang(momentChoisi ? '' : 'quand');
  };
  const poseDeLaCase = (id: string) => {
    poserSv(id);
    setRang(clientId ? 'quoi' : '');
  };
  /* ══ LA PHRASE ENTIÈRE — 24 octobre 2026 ══════════════════════════════
     « Mireille retwist mercredi à 10h » : la lecture vit dans
     shared/phrase-de-rendez-vous-pur.ts, sans IA payante. La case propose
     « Tout poser » (une ligne par homonyme) ; rien ne s'enregistre avant
     Confirmer. Une heure sans jour vaut pour le jour déjà posé ; un mot qui
     désigne plusieurs prestations ouvre « Quoi ? » sur elles. */
  const lisLaPhrase = (q: string): LectureDeLaPhrase => {
    /* « Demain 10 h », « tout à l'heure » : lus à Cotonou, pas sur le poste. */
    const salon = momentDuSalon();
    return litLaPhrase(q, {
      aujourdhui: salon.jour,
      minutes: salon.minutes,
      prestations: proposables.map((sv) => ({ id: sv.id, name: sv.name })),
      clientes: clients.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, phone: c.phone })),
      maitres: branch.masters,
    });
  };
  const poseLaPhrase = (lecture: LectureDeLaPhrase, id: string) => {
    if (id) setClientId(id);
    if (lecture.prestations.length) poseLesPrestations([...serviceIds, ...lecture.prestations.filter((x) => !serviceIds.includes(x))]);
    if (lecture.maitre && branch.masters.includes(lecture.maitre)) setMaster(lecture.maitre);
    const jour = lecture.jour ?? (lecture.heure ? date : null);
    if (jour) {
      setDate(jour);
      setJourVu(jour);
      setDebutChoisi(debutDeLaSemaine(jour, todayISO(), !!appt));
      if (lecture.heure) { setTime(lecture.heure); setMomentChoisi(true); }
    }
    if (lecture.doutes.length) {
      setChercheSv(lecture.doutes[0].mot);
      setSvOuvert(true);
      setRang('quoi');
      return;
    }
    const quoi = serviceIds.length + lecture.prestations.length > 0;
    if (id) { setChangeQui(false); if (quoi) setHabitudeDe(id); }
    setRang(quoi ? '' : 'quoi');
  };
  /* « Retwist » désigne plusieurs SÍNSIN™ : chez une cliente connue, celui
     qui revient dans ses venues l'emporte (`departage`) ; sinon chaque
     variante devient une ligne « Tout poser », quatre au plus. */
  const optionsDeLaPhrase = (q: string) => {
    const lecture = lisLaPhrase(q);
    if (!estUnePhrase(lecture)) return [];
    const qui = lecture.clientes.length ? lecture.clientes.slice(0, 4) : [clientId || ''];
    const options: { cle: string; titre: string; detail: string; onPose: () => void }[] = [];
    for (const id of qui) {
      const habitudes = id ? branchAppts.filter((a) => a.clientId === id && a.status !== 'annulé').flatMap((a) => a.serviceIds ?? []) : [];
      const l = departage(lecture, habitudes);
      const variantes = l.doutes.length === 1 && l.doutes[0].ids.length <= 4
        ? l.doutes[0].ids.map((x) => ({ ...l, prestations: [...l.prestations, x], doutes: [] }))
        : [l];
      for (const v of variantes) {
        const ce = [
          v.prestations.map((x) => nomCourtDuSoinDit(byId.get(x))).filter(Boolean).join(' + '),
          v.jour ? jourDit(v.jour) : null,
          v.heure ? `à ${v.heure}` : null,
          v.maitre ? `avec ${v.maitre}` : null,
        ].filter(Boolean).join(' · ');
        const detail = [
          ...v.doutes.map((x) => `« ${x.mot} » : ${x.ids.length} prestations, à préciser`),
          ...(v.reste.length ? [`pas compris : ${v.reste.join(', ')}`] : []),
        ].join(' · ') || 'La cliente, les prestations et le moment se posent ; rien ne part avant Confirmer.';
        options.push({
          cle: `phrase-${id || 'sans'}-${v.prestations.join('+')}`,
          titre: `Tout poser : ${[id ? clients.find((c) => c.id === id)?.name : null, ce].filter(Boolean).join(' · ')}`,
          detail,
          onPose: () => poseLaPhrase(v, id),
        });
      }
    }
    return options.slice(0, 6);
  };
  const courts = chosen.map((sv) => sv.name.split(' · ')[0]);
  /* Les mêmes, avec leurs mots en clair (1er décembre 2026) : la phrase qui
     résume le rendez-vous dit ce qu'on vient faire. Le grand titre de la
     colonne garde les noms courts : le panier, juste dessous, les explique. */
  const courtsDits = chosen.map(nomCourtDuSoinDit);
  const prixDuRituelDit = sansPrix ? null : effCovered ? 'compris dans sa formule' : estSuite ? 'séance incluse' : argent(totalXof);
  /* CE QUE « PLUS D'OPTIONS » PORTE, dit sur sa ligne fermée. */
  const optionsDites = [
    appt ? status : null,
    note.trim() ? 'une note' : null,
    !sansPrix && forfaitPose ? (forfaitNom.trim() || 'forfait') : null,
    !sansPrix && !forfaitPose && discountPct > 0 ? `remise −${discountPct} %` : null,
    !sansPrix && !forfaitPose && discountXof > 0 ? `remise −${argent(discountXof)}` : null,
    gamme.length ? `${gamme.length} produit${gamme.length > 1 ? 's' : ''} de la gamme` : null,
    offertRetenu ? `offert par ${nomDe(offertRetenu)}` : null,
    !sansPrix && hasDeposit ? `acompte ${argent(depositXof)}` : null,
  ].filter((x): x is string => !!x);

  const save = (chosenStatus: Appointment['status'], puis?: () => void): boolean => {
    /* La venue de la semaine N d'un devis (Rubis, lot 3b). */
    const estVenueDApres = !!initial?.devisId && (Number(initial?.semaineDuDevis) || 0) > 0;
    if (!clientId) {
      setError('Choisissez une tête couronnée.');
      return false;
    }
    if (serviceIds.length === 0) {
      setError('Ajoutez au moins une prestation.');
      return false;
    }
    if (!momentChoisi) {
      setError('Choisissez le moment : un jour et une heure, à la question « Quand ? ».');
      return false;
    }
    /* SEULS LES FAUTEUILS PLEINS BLOQUENT (24 octobre 2026), comme sur le
       site ; un maître déjà pris se dit en cuivre et se pose quand même. */
    if (bloque && chosenStatus !== 'annulé') {
      setError(raison?.texte ?? 'Tous les fauteuils sont occupés à cette heure.');
      return false;
    }
    /* LE MOMENT PROGRAMME SES VENUES (7 novembre 2026) : proposées d'office, modifiables, dans l'ordre, sur des places
       libres ; une venue dans le passé ou sans place ne se pose jamais en silence. */
    if (momentAProgrammer && chosenStatus !== 'annulé') {
      const dates = [date, ...venuesActives.map((v) => v.date)];
      const passee = propositionsDesVenues.findIndex((p, i) => p.passee && !venuesDuMoment[i]?.date);
      if (passee >= 0 || venuesActives.some((v) => v.date && v.date < aujourdhui)) {
        setError(propositionsDesVenues[passee]?.raison ?? 'Une des venues tombe dans le passé : choisissez une autre date.');
        return false;
      }
      if (venuesActives.some((v) => !v.date || !v.time)) {
        setError(`Le Moment : choisissez le jour et l’heure des ${enLettres(nVenues - 1)} autres venues.`);
        return false;
      }
      if (!datesDuPlanValides(dates, nVenues)) {
        setError('Les venues se posent dans l’ordre : chaque date vient après la précédente.');
        return false;
      }
      const plein = venuesActives.map((_, i) => raisonDeLaVenue(i)).find((r) => r?.bloque);
      if (plein) { setError(plein.texte); return false; }
    }
    /* LE RÉGLAGE STRICT : la Maison a choisi de refuser plutôt que d'avertir. */
    if (avertHabilitation && settingsStore.get().paliersStrict && chosenStatus !== 'annulé') {
      setError(`${avertHabilitation.texte} Réglage strict : le rendez-vous ne se pose pas sans main habilitée (Paramètres).`);
      return false;
    }
    /* ══ UN RITUEL ENCAISSÉ RESTE HONORÉ — 13 septembre 2026 ═════════════
       « Deux règles : encaisser va forcément avec honoré. Mais on peut
       honorer sans encaisser » (Yéman). Ce sélecteur était la seule porte par
       laquelle un rituel payé redevenait « confirmé » : l'argent restait au
       registre pour un rituel qui, selon le carnet, n'avait pas eu lieu. On
       rend d'abord l'argent, puis on change le statut. */
    /* ON N'HONORE PAS CE QUI N'A PAS EU LIEU — 4 octobre 2026 (voir
       `honorAppointment`) : ce sélecteur aussi écrivait « honoré » sur un
       rituel de décembre, et sa reprise suivait. */
    if (chosenStatus === 'honoré' && date > todayISO()) {
      setError('Ce rituel n’a pas encore eu lieu : il s’honore le jour venu.');
      return false;
    }
    if (appt && chosenStatus !== 'honoré') {
      const frais = appointmentsStore.get().find((x) => x.id === appt.id) ?? appt;
      if (frais.status === 'honoré' && apptPaidXof(frais) > 0) {
        setError('Ce rituel est encaissé, il reste donc honoré. Annulez d’abord l’encaissement, puis changez son statut.');
        return false;
      }
    }
    /* L'ANNULATION DU FOYER PAR LE STATUT — 4 novembre 2026 (arbitrage 2) :
       la même question que « Annuler le rendez-vous », posée sous le
       sélecteur. Sans réponse, rien ne s'écrit. */
    if (appt && chosenStatus === 'annulé' && appt.status !== 'annulé' && !motifIci) {
      setError('Dites d’abord, sous le statut, pourquoi ce rendez-vous est annulé.');
      setRang('plus');
      return false;
    }
    const annuleIci = !!appt && chosenStatus === 'annulé' && appt.status !== 'annulé' && suiventIci.length > 0;
    if (annuleIci && !annuleLeFoyer) {
      setError(`Dites d’abord, sous le statut, s’il faut annuler tout le foyer ou seulement ${prenomIci}.`);
      setRang('plus');
      return false;
    }
    /* LE SALON SOUVERAIN FERME LA MAISON (15 août) — « quand quelqu'un
       réserve, le salon est bloqué pour ce temps ». La plage se pose au NOM du
       rendez-vous : elle se repose sans se dédoubler quand l'heure change, et
       se lève dès que le rituel est annulé ou que la prestation quitte le
       rituel. Sans maître : personne ne reçoit, pas même un autre fauteuil. */
    const reglerLeSalon = (id: string, statut: Appointment['status']) => {
      const priv = chosen.find((sv) => sv.privatise);
      if (!priv || statut === 'annulé') { rouvrirLeSalonDe(id); return; }
      const debutMin = timeToMin(time);
      const finMin = debutMin + (chosen.reduce((n, sv) => n + sv.durationMin, 0) || priv.durationMin);
      const enHeure = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
      /* Sans le nom de la cliente (10 octobre 2026) : la table des blocages
         se lit avec la clé publique du site, voir `fermerLeSalonPour`. */
      fermerLeSalonPour({
        apptId: id, branchId: branch.id, date,
        debut: enHeure(debutMin), fin: enHeure(Math.min(finMin, 24 * 60)),
      });
    };

    /* LA BASE D'ABORD (1er décembre 2026, audit A5) : tout est valide ici ;
       avant d'écrire, la base dit si la place tient encore. Le geste attend
       sa réponse, puis se rejoue de lui-même (`puis` : ce qui devait suivre,
       l'encaissement ou le direct). */
    if (aRelireALaBase(chosenStatus) && !laBase.peutEcrire(cleDeLaPlace, demandeALaBase, () => { if (save(chosenStatus) && puis) puis(); })) return false;
    if (appt) {
      /* LE RENDEZ-VOUS TEL QU'IL ÉTAIT, pour savoir qui le foyer emmène : son
         `foyerId` du magasin (il a pu être lié depuis l'ouverture), son jour
         et son heure d'avant. */
      const avantDeLEcriture = { ...(appointmentsStore.get().find((x) => x.id === appt.id) ?? appt), date: appt.date, time: appt.time };
      /* LA SÉRIE SE POSE APRÈS L'ÉCRITURE (15 août) — `attacheSeance` a besoin
         de voir le rendez-vous à jour pour renuméroter toute la série. */
      const poseLaSerie = (l: Appointment[]): Appointment[] => {
        const avant = appt.seriesId && (appt.seriesIndex ?? 1) > 1 ? appt.seriesId : '';
        if (estSuite) return attacheSeance(l, appt.id, suiteDe);
        return avant ? detacheSeance(l, appt.id) : l;
      };
      appointmentsStore.set((prev) => poseLaSerie(
        prev.map((x) =>
          x.id === appt.id
            ? { ...x, clientId, serviceIds, date, time, master, status: chosenStatus, note: note.trim() || undefined,
                /* Chez elle (Maison MND at your home) : l'adresse où la Maison vient, ou rien. */
                domicile: domicileAEcrire,
                /* Ce qu'elle a envoyé : rien ne s'écrit plutôt qu'une liste vide. */
                pieces: pieces.length > 0 ? pieces : undefined,
                /* Le parent qui a pris le rendez-vous (fiche à deux numéros). */
                numeroAPrevenir: numeroRetenu,
                /* La longueur ne s'inscrit que si une prestation s'y facture :
                   la poser partout salirait tous les rituels d'une donnee qui
                   ne commande rien chez eux. */
                longueur: longueurPertinente ? longueur : undefined,
                /* ══ LA DURÉE SE FIGE ICI — 1er septembre 2026 ═══════════
                   Elle s'écrit sur le rendez-vous, comme le prix et la
                   longueur travaillée. MODIFIER UN RENDEZ-VOUS LA RECALCULE :
                   changer ses prestations, c'est le reposer, et la durée suit
                   le geste. Un coefficient touché plus tard, lui, ne le
                   rattrape jamais. */
                dureeMin: dureeRetenue,
                /* Aucune main nulle part : on n'ecrit rien plutot qu'un tableau
                   de listes vides — le rendez-vous retombe alors sur son maitre. */
                mains: mains.some((m) => m?.length) ? serviceIds.map((_, k) => mains[k] ?? []) : undefined,
                /* Les remises de ligne suivent le même motif que les mains :
                   alignées sur `serviceIds`, absentes quand aucune n'est posée
                   — un tableau de nulls sur chaque rituel ne dirait rien. */
                remisesLignes: remisesL.some((r) => (r?.pct ?? 0) > 0 || (r?.xof ?? 0) > 0)
                  ? serviceIds.map((_, k) => remisesL[k] ?? null)
                  : undefined,
                /* LE MERCREDI DE LA MAISON (2 novembre 2026) : son code se pose
                   avec ses remises, ou s'en va avec elles quand la date quitte
                   le mercredi ; un autre code (ROSE15 du site) reste tel quel. */
                ...(poseDuMercredi
                  ? { codeOffre: poseDuMercredi.codeOffre, offreId: poseDuMercredi.offreId }
                  : !rdvFige && estUnCodeDuJour(x.codeOffre, offresDeLaMaison) ? { codeOffre: undefined, offreId: undefined } : {}),
                horsOffreDuJour: mercrediEcarte || undefined,
                /* CE QU'ELLE EMPORTE — une Gamme vide ne s'ecrit pas : un champ
                   present et vide ferait croire a une intention posee. */
                gamme: gamme.length > 0 ? gamme : undefined,
                repas: repasAEcrire(x),
                /* Rituel COUVERT par l'abonnement : rien à facturer (prix 0), ni
                   remise ni acompte, décompté du quota du cycle. */
                coveredBySub: effCovered ? true : undefined,
                /* ══ QUEL CONTRAT, NOMMÉMENT — 1er septembre 2026 ═══════════
                   « Le pack personnalisé est fini, pourquoi je continue de
                   faire des réservations sur cet abonnement ? » (Yéman).

                   PARCE QUE PERSONNE N'ÉCRIVAIT LE LIEN. `Appointment.subId`
                   existe depuis toujours et `coversSub` le respecte, mais
                   AUCUN écran ne le posait : un rituel couvert était attribué
                   par la SEULE fenêtre de dates. Une tête portant deux
                   contrats aux fenêtres qui se chevauchent voyait donc chaque
                   séance décomptée DES DEUX À LA FOIS, dont un paquet fini
                   qui n'avait plus rien à donner.

                   Le lien est posé sur le contrat que la modale a retenu, le
                   plus récent des vivants : c'est celui qu'elle a annoncé en
                   haut de l'écran, et il n'y a plus d'écart entre ce qu'on
                   lit et ce qui se décompte. */
                subId: effCovered ? membership?.id : undefined,
                /* LES FAITS DE LA SÉANCE (20 octobre 2026) : la couverture
                   retirée avec son motif, l'instant d'une annulation et qui
                   l'a faite. Le sélecteur de statut est un geste de la Maison :
                   une annulation de la Maison ne compte jamais la séance. */
                ...(x.coveredBySub && !effCovered && motifRetrait
                  ? { couvertureRetiree: { le: jourDeCotonou(), motif: motifRetrait, ...(quiEncaisse() ? { par: quiEncaisse() } : {}) } }
                  : {}),
                /* Le motif choisi sous le statut (audit B4), avec l'instant et
                   la main ; « Rétablir » efface la trace d'une annulation. */
                ...(chosenStatus === 'annulé' && x.status !== 'annulé' && motifIci
                  ? marquesDuMotifIci(motifIci)
                  : {}),
                /* REPOSER UNE DATE (19 novembre 2026) : un rendez-vous à reprogrammer
                   qui reprend un statut vivant perd ses marques de report. */
                ...(chosenStatus !== 'annulé' ? marquesDuRetablissement(x) : {}),
                ...(chosenStatus !== 'annulé' ? marquesDeLaRepriseAuTrone(x) : {}),
                offertPar: offertRetenu,
                forfait: forfaitEnregistre,
                /* Un forfait posé efface les remises : le total négocié EST le
                   prix, on ne le remise pas une seconde fois. */
                /* La remise famille se FIGE EN FRANCS (part hors forfaits ×
                   taux) : la facture et l'encaissement retranchent ce montant
                   exact, sans avoir à reconnaître les forfaits après coup. */
                discountPct: discountPctEcrit,
                discountXof: discountXofEcrit,
                remiseFamille: !effCovered && !forfaitPose && remiseEstFamille ? true : undefined,
                /* La part famille, seule (10 octobre 2026) : c'est elle, et
                   non le cumul, qui suit à la visite suivante. */
                remiseFamilleXof: !effCovered && !forfaitPose && remiseEstFamille ? (remiseFamilleXof || undefined) : undefined,
                /* LA FAMILLE EN FRANCS GARDE SON NOM (2 novembre 2026) : c'est par
                   lui que la fenêtre, rouverte, la reconnaît face au mercredi.
                   Sans lui, la remise d'une reprise passerait pour une remise
                   de la main, et le mercredi s'y ajouterait. */
                ...(familleEnFrancs > 0 && !effCovered && !forfaitPose
                  ? { remiseFamille: true, remiseFamilleXof: Math.round(x.remiseFamilleXof ?? familleEnFrancs) }
                  : {}),
                /* PRIX D'ORIGINE CONSERVÉ tant que les prestations ne changent pas.
                   Prestations modifiées → recalcul au tarif du jour DE LA CLIENTE
                   (personnalisé si modèle/Juste Prix, sinon catalogue). Variable/
                   devis : on GÈLE le montant convenu. */
                /* `effGross` — le MÊME nombre que l'aperçu de la modale : prix
                   fixes + montant convenu des prix libres. Le recalculer ici
                   ferait diverger ce qu'on lit de ce qu'on enregistre. */
                /* ══ TOUT RITUEL PORTE SON PRIX — 3 septembre 2026 ═══════════
                   « Le RDV d'Adjaratou du 2 septembre est de 50 000 F mais dans
                   le carnet il affiche 48 000 F. D'où vient ce chiffre ?
                   Corrige-moi ça une fois pour de bon » (Yéman).

                   LE PRIX NE SE FIGEAIT QUE POUR UNE TÊTE PERSONNALISÉE. Pour
                   toutes les autres, `apptTotalXof` REFAISAIT la somme au
                   catalogue du jour où on regarde : deux rituels identiques de
                   juillet et de septembre affichaient deux montants dès qu'un
                   prix ou une longueur avait bougé entre les deux. Le carnet
                   racontait le catalogue d'aujourd'hui, pas ce qui s'était
                   passé.

                   UN RITUEL EST UN FAIT. Il porte donc son prix, comme une
                   facture porte le sien depuis ce matin. `keepFrozen` garde
                   celui d'avant tant que rien ne change ; toucher aux
                   prestations ou aux remises le recalcule, et c'est bien ce
                   qu'on veut alors. */
                priceXof: effCovered ? 0 : needsAmount ? effGross : keepFrozen ? frozenXof : grossBase + arrondiDuCode,
                /* Les lignes exceptionnelles (27 décembre 2026), telles qu'elles s'enregistrent ; aucune : le champ tombe. */
                lignesLibres: libresPropres.length > 0 ? libresPropres : undefined,
                depositServiceIds: effCovered ? [] : depositServiceIds,
                depositXof: effCovered ? 0 : depositXof }
            : x,
        ),
      ));
      /* ══ LE FOYER SUIT — 4 novembre 2026 (arbitrage 1) ══════════════════
         Un jour ou une heure changés emmènent les autres têtes du foyer, au
         même jour et avec le même écart (ensemble à 10 h, ensemble à la
         nouvelle heure), chacune à son fauteuil et chez son maître.
         « Seulement elle » : elle seule bouge, et quitte le foyer. */
      if (chosenStatus !== 'annulé' && (date !== appt.date || time !== appt.time)) {
        const d = deplacementDuFoyer({ rdv: avantDeLEcriture, rdvs: appointmentsStore.get(), date, time, seulementElle });
        if (d.length > 1 || d.some((x) => x.detache)) appointmentsStore.set((prev) => appliqueLeDeplacement(prev, d));
        /* UNE PLACE NE SURVIT PAS À SON DÉPLACEMENT (18 décembre 2026) : elle,
           même figée par un versement, et chaque tête qui suit perdent la
           place du jour de la venue qui ne tient plus à leur date et à leur
           heure. La règle du calendrier et de Perle (`sansLesPlacesQuiNeTiennentPlus`). */
        const bougent = [...new Set([appt.id, ...d.map((x) => x.id)])];
        const marques = lesMarquesDeLaPlace(appointmentsStore.get(), bougent, offresDeLaMaison);
        if (marques.length) appointmentsStore.set((prev) => sansLesPlacesQuiNeTiennentPlus(prev, bougent, offresDeLaMaison, (r) => apptTotalXof(r, byId)));
        const otee = ditLesPlacesOtees(appointmentsStore.get(), marques, offresDeLaMaison);
        if (d.length > 1) {
          const suivent = d.slice(1).map((x) => appointmentsStore.get().find((a) => a.id === x.id)).filter((a): a is Appointment => !!a);
          toast(`Le foyer suit : ${prenomsDits(suivent.map(prenomDuRdv))} aussi, le ${jourDit(date)}.${otee ? ` ${otee}` : ''}`);
        } else if (otee) toast(otee);
      }
      /* « Les deux » au statut annulé : les autres têtes du foyer s'annulent
         avec elle, de la main de la Maison. */
      if (annuleIci && annuleLeFoyer === 'tous') {
        const ids = suiventIci.map((a) => a.id);
        /* Le même motif pour ses sœurs (audit B4). */
        if (motifIci) ecrisLeMotif(ids, motifIci);
      }
      reglerLeSalon(appt.id, chosenStatus);
      /* LE STOCK SUIT LE STATUT, quel que soit le chemin. Le bouton du Carnet
         n'était pas le seul à écrire « honoré » : ce sélecteur aussi — et il
         contournait la consommation comme le rembobinage. */
      if (chosenStatus === 'honoré' && appt.status !== 'honoré') {
        consommerPourRituel({ id: appt.id, branchId: appt.branchId, serviceIds, locks: locksComptes(clientsStore.get().find((c) => c.id === appt.clientId)?.lockCount) }, todayISO());
      } else if (chosenStatus !== 'honoré' && appt.status === 'honoré') {
        rembobinerRituel(appt.id);
        /* LE RESTE DE L'HONNEUR SUIT (13 septembre 2026), par le même juge que
           le bouton « Dés-honorer » : les points du Cercle repris, la couronne
           née ce jour-là effacée. Ce sélecteur ne défaisait que le stock.
           La reprise posée à la clôture RESTE (14 novembre 2026) : c'est ce
           chemin, un 19 septembre, qui a effacé en silence le rendez-vous
           du 29 décembre que Carla B. attendait. */
        void import('./actions').then(({ retireLHonneur, ditLeRetrait }) => {
          toast(ditLeRetrait(retireLHonneur(appt, byId)));
        });
      }
      /* LES FACTURES LIÉES SUIVENT LA NOUVELLE COMPOSITION — total intact,
         lignes conformes (voir alignerFacturesDuRituel). Le contexte tarifaire
         de la modale (calibre, Juste Prix, longueur figée) donne les VRAIS
         prix pleins — pas le prix catalogue nu. */
      if (deduction) marqueLaDeduction(appt.id, deduction);
      const maj = appointmentsStore.get().find((x) => x.id === appt.id);
      if (maj) alignerFacturesDuRituel(maj, byId, prixPlein, produitsGamme, gesteDe, { argent: (x) => fmtMoney(x, currency), lockCount: pricing.lockCount });
      /* ══ LA REPRISE SUIT LE STATUT, QUEL QUE SOIT LE CHEMIN — 9 sept. ══
         Befoune honorée par CE sélecteur : le bouton du Carnet posait la
         reprise, ce chemin l'oubliait EN SILENCE — le même oubli que le
         stock avait connu ici. Idempotente (repriseDe), elle se tente à
         chaque sauvegarde « honoré » : re-sauver ne double rien, et un
         refus TOASTE sa raison. Import dynamique : actions importe déjà ce
         fichier, on ne crée pas de cycle à l'amorçage. */
      if (chosenStatus === 'honoré') {
        void import('./actions').then(({ poseLaReprise }) => {
          const r = poseLaReprise(maj ?? appt);
          if (r.pose) toast(`Sa reprise est posée le ${frShortAn(r.pose.date)} à ${r.pose.time}.`);
          else if (r.raison) toast(`Pas de reprise : ${r.raison}.`);
        });
      }
    } else {
      const created: Appointment = {
        id: uid(),
        branchId: branch.id,
        clientId,
        serviceIds,
        /* Le parent qui a pris le rendez-vous (fiche à deux numéros). */
        numeroAPrevenir: numeroRetenu,
        /* Chez elle (Maison MND at your home), comme sur la branche de modification. */
        domicile: domicileAEcrire,
        longueur: longueurPertinente ? longueur : undefined,
        /* La durée figée, comme sur la branche de modification ci-dessus. */
        dureeMin: dureeRetenue,
        mains: mains.some((m) => m?.length) ? serviceIds.map((_, k) => mains[k] ?? []) : undefined,
        remisesLignes: remisesL.some((r) => (r?.pct ?? 0) > 0 || (r?.xof ?? 0) > 0)
          ? serviceIds.map((_, k) => remisesL[k] ?? null)
          : undefined,
        /* Le mercredi de la Maison, posé d'office (2 novembre 2026). */
        ...(poseDuMercredi ? { codeOffre: poseDuMercredi.codeOffre, ...(poseDuMercredi.offreId ? { offreId: poseDuMercredi.offreId } : {}) } : {}),
        horsOffreDuJour: mercrediEcarte || undefined,
        gamme: gamme.length > 0 ? gamme : undefined,
        repas: repasAEcrire(),
        date,
        time,
        master,
        status: chosenStatus,
        source: 'trone',
        /* LA CONFIRMATION DÉCOCHÉE (28 octobre 2026) : confirmation-rdv la saute. */
        sansConfirmation: chosenStatus === 'confirmé' && !avecConfirmation ? true : undefined,
        note: note.trim() || undefined,
        /* Ce qu'elle a envoyé (31 octobre 2026), comme sur la branche de modification. */
        pieces: pieces.length > 0 ? pieces : undefined,
        coveredBySub: effCovered || undefined,
        coverKind: effCovered ? ('abonnement' as const) : undefined,
        /* LE LIEN EXPLICITE VERS SON CONTRAT — voir la note du chemin des
           séries. Sans lui, la séance se décompte sur tous les abonnements
           dont la fenêtre la contient, un paquet épuisé compris. */
        subId: effCovered ? membership?.id : undefined,
        offertPar: offertRetenu,
        forfait: forfaitEnregistre,
        /* Remise famille figée en francs — voir la note du chemin des séries. */
        discountPct: discountPctEcrit,
        discountXof: discountXofEcrit,
        remiseFamille: !effCovered && !forfaitPose && remiseEstFamille ? true : undefined,
        remiseFamilleXof: !effCovered && !forfaitPose && remiseEstFamille ? (remiseFamilleXof || undefined) : undefined,
        /* Couvert par l'abonnement → prix 0 ; variable/devis gèle le montant
           convenu ; cliente au prix personnalisé → SON prix, figé dès la prise. */
        /* MÊME RÈGLE SUR LE CHEMIN DES SÉRIES : un rituel est un fait, il
           porte son prix. Voir la note du chemin principal. */
        priceXof: effCovered ? 0 : needsAmount ? effGross : grossBase + arrondiDuCode,
        ...(libresPropres.length > 0 ? { lignesLibres: libresPropres } : {}),
        /* UNE VENUE D'APRÈS D'UN DEVIS (Rubis, lot 3b) ne demande pas d'acompte :
           celui du devis est déjà réglé, et chaque venue se règle le jour même.
           La part de l'acompte qui dépasse la séance s'y pose ensuite (L37). */
        depositServiceIds: effCovered || estVenueDApres ? [] : depositServiceIds,
        depositXof: effCovered || estVenueDApres ? 0 : depositXof,
        /* LA SÉANCE D'UN DEVIS (1er décembre 2026, C12) : le rendez-vous porte son devis. */
        ...(initial?.devisId ? { devisId: initial.devisId } : {}),
        ...(initial?.devisId && estVenueDApres ? { semaineDuDevis: Math.round(Number(initial.semaineDuDevis)) } : {}),
      };

      /* ══ LE MOMENT EN TROIS VENUES SE POSE EN UN GESTE — 7 novembre 2026 ══
         « Le Moment se paie en 3 fois, il faut diviser le paiement en 3
         venues » (Yéman). Trois rendez-vous posés ensemble : le Moment, puis
         deux venues d'entretien, un tiers attaché à chacun (`momentEnTrois`,
         et le tiers EST le forfait du rendez-vous : son net, son reste, son
         encaissement, tout se lit sans rien savoir du plan). JAMAIS DE REMISE :
         ni celle de la main, ni le mercredi, ni la famille ne s'ajoutent à un
         tiers (« une seule remise »). Le prix du Moment se fige ICI, à la
         première venue. */
      const suitesDuMoment: Appointment[] = [];
      const programme = momentAProgrammer && chosenStatus !== 'annulé';
      /* « COMPTANT » PROGRAMME AUSSI (7 novembre 2026, « ça doit automatiquement programmer les séances à venir ») : les
         venues suivantes se posent à 0 F, couvertes par le Moment (déjà réglé), avec la marque du plan. Un seul chemin
         (`suites.push`), jamais doublé par les séances « +8 et +12 semaines » des forfaits. */
      if (programme && !enTrois) {
        const planComptant = `mt-${uid()}`;
        Object.assign(created, { momentProgramme: { planId: planComptant, rang: 1, n: nVenues } });
        venuesActives.forEach((v, i) => {
          suitesDuMoment.push({
            id: uid(), branchId: branch.id, clientId, serviceIds: [venueDEntretien],
            numeroAPrevenir: created.numeroAPrevenir, longueur: longueurPertinente ? longueur : undefined,
            dureeMin: dureeDeLaVenue, date: v.date, time: v.time, master, status: chosenStatus, source: 'trone',
            sansConfirmation: created.sansConfirmation,
            note: `Inclus au Moment · venue ${i + 2} sur ${nVenues}`,
            coveredBySub: true, coverKind: 'forfait', coverServiceId: serviceIds[0], priceXof: 0,
            momentProgramme: { planId: planComptant, rang: i + 2, n: nVenues },
            depositServiceIds: [], depositXof: 0,
          });
        });
      }
      if (programme && enTrois && tiersDuMomentIci) {
        const planId = `mt-${uid()}`;
        const jour = todayISO();
        const plan = (rang: number) => momentEnTroisDuRang(planId, rang, totalDuMoment, plafondDuMoment ? tiersDuMomentIci : undefined, nVenues, plafondDuMoment)!;
        Object.assign(created, {
          remisesLignes: undefined, codeOffre: undefined, offreId: undefined, horsOffreDuJour: true,
          discountPct: undefined, discountXof: undefined, remiseFamille: undefined, remiseFamilleXof: undefined,
          depositServiceIds: [], depositXof: 0,
          momentEnTrois: plan(1), forfait: forfaitDuTiers(plan(1), jour), priceXof: tiersDuMomentIci[0],
        });
        venuesActives.forEach((v, i) => {
          const rang = i + 2;
          suitesDuMoment.push({
            id: uid(), branchId: branch.id, clientId, serviceIds: [venueDEntretien],
            numeroAPrevenir: created.numeroAPrevenir, longueur: longueurPertinente ? longueur : undefined,
            dureeMin: dureeDeLaVenue, date: v.date, time: v.time, master, status: chosenStatus, source: 'trone',
            sansConfirmation: created.sansConfirmation,
            momentEnTrois: plan(rang), forfait: forfaitDuTiers(plan(rang), jour), priceXof: tiersDuMomentIci[rang - 1],
            depositServiceIds: [], depositXof: 0, horsOffreDuJour: true,
          });
        });
      }
      /* LES SEANCES DUES PAR UN FORFAIT SE POSENT AU CARNET. Un forfait qui
         promet « les 3 premiers entretiens » ne les promettait qu'en toutes
         lettres : rien ne savait ce qui restait du, ces gestes n'entraient dans
         aucune statistique, et une seance oubliee ne se voyait nulle part.

         Chaque prestation incluse portant une echeance devient un rendez-vous
         a sa date, couvert par le forfait donc a 0 F. Le montant du forfait
         reste entier sur la visite d'ouverture : ces seances sont deja payees.
         Les dates sont a confirmer avec la cliente — elles sont posees pour ne
         pas etre perdues, pas pour etre gravees. */
      const suites: Appointment[] = [];
      /* Les deux venues se posent AVEC le Moment, par la même porte que les séances de suite. */
      suites.push(...suitesDuMoment);
      for (const sid of serviceIds) {
        for (const inc of byId.get(sid)?.includes ?? []) {
          /* EN TROIS VENUES, LES DEUX VENUES SONT CELLES DU PLAN (7 novembre 2026) : les séances
             « +8 et +12 semaines » du Moment ne se posent pas EN PLUS (jamais deux fois la même venue). */
          if (!inc.afterWeeks || inc.afterWeeks <= 0 || momentAProgrammer) continue;
          /* « SELON LE CALIBRE » se resout ICI, au moment ou une tete est en
             face : la ligne designe un atelier, on y prend la prestation qui
             sert le modele de la cliente. Sans cela il aurait fallu cinq
             forfaits identiques, un par densite. */
          const sousArbre = inc.categoryId ? sousArbreOf(cats, inc.categoryId) : undefined;
          const cible = sousArbre
            ? services.find((sv) => sousArbre.has(sv.categoryId) && servesBand(sv, bandForService(sv, pricing)))
            : byId.get(inc.serviceId);
          if (!cible) continue;
          suites.push({
            id: uid(),
            branchId: branch.id,
            clientId,
            serviceIds: [cible.id],
            date: addDaysISO(date, inc.afterWeeks * 7),
            time,
            master,
            status: 'confirmé',
            source: 'trone',
            note: `Inclus au forfait · ${byId.get(sid)?.name ?? ''}, date à confirmer`.trim(),
            coveredBySub: true,
            coverKind: 'forfait',
            coverServiceId: sid,
            priceXof: 0,
            depositServiceIds: [],
            depositXof: 0,
          });
        }
      }
      /* SÉANCE DE SUITE : elle se rattache au rituel qui porte le prix une
         fois qu'elle EXISTE — renuméroter la série suppose de la voir dans la
         liste. */
      /* LA DATE DE POSE S'ÉCRIT ICI AUSSI — 13 septembre 2026. La fiche du
         rendez-vous, le chemin le plus fréquenté, était le seul à ne pas
         estampiller : les fonctions d'envoi ne pouvaient donc pas savoir
         qu'un rituel avait été posé après son heure.
         UN SEUL GESTE DEPUIS LE 2 NOVEMBRE 2026 (`poseUnRendezVous`, agenda.ts) :
         « Son prochain rituel » à la Caisse écrit par le même. */
      /* ══ LE FOYER SE POSE ENSEMBLE — 4 novembre 2026 (arbitrages 4 et 5) ══
         Ses sœurs du compte « toujours ensemble » se posent dans le même
         geste : même jour, même heure, l'autre fauteuil, les gestes de leur
         âge (ou ceux changés pour l'une), chacune à son prix et sa remise
         famille en francs. Une tête qui a déjà son rendez-vous à cette heure
         le garde et rejoint le foyer : jamais deux rendez-vous le même jour.
         Le même `foyerId` sur toutes (celui qu'un rendez-vous lié porte déjà,
         sinon un neuf, « fo-… » comme RdvFoyer). */
      const liesIci = liesALaPose;
      const lien = compagnesPretes.length > 0 || liesIci.length > 0
        ? lienDesRdvs(branchAppts.filter((a) => liesIci.includes(a.id)), `fo-${uid()}`)
        : null;
      if (lien) created.foyerId = lien.foyerId;
      const desCompagnes: Appointment[] = lien ? compagnesPretes.map((c) => {
        const svcs = c.ids.map((id) => byId.get(id)).filter((s): s is Service => !!s);
        const acompte = svcs.filter((s) => depositPctFor(s.id) > 0);
        return {
          id: uid(),
          branchId: branch.id,
          clientId: c.clientId,
          serviceIds: c.ids,
          longueur: c.chiffre.longueur,
          dureeMin: c.chiffre.dureeMin,
          date,
          time,
          master: maitresDuFoyer[c.clientId] ?? master,
          status: chosenStatus,
          source: 'trone' as const,
          sansConfirmation: created.sansConfirmation,
          foyerId: lien.foyerId,
          priceXof: c.chiffre.brutXof,
          ...(c.chiffre.remiseFamilleXof > 0
            ? { remiseFamille: true as const, discountXof: c.chiffre.remiseFamilleXof, remiseFamilleXof: c.chiffre.remiseFamilleXof }
            : {}),
          depositServiceIds: acompte.map((s) => s.id),
          depositXof: Math.min(depositForServices(acompte, 0), c.chiffre.netXof),
        };
      }) : [];
      poseUnRendezVous(created, {
        suites: [...suites, ...desCompagnes],
        attache: (avec) => {
          const l = estSuite ? attacheSeance(avec, created.id, suiteDe) : avec;
          return lien && liesIci.length > 0 ? l.map((a) => (liesIci.includes(a.id) ? { ...a, foyerId: lien.foyerId } : a)) : l;
        },
      });
      setFoyerPose(prenomsDits([
        ...compagnesPretes.map((c) => c.prenom),
        ...branchAppts.filter((a) => liesIci.includes(a.id)).map(prenomDuRdv),
      ]));
      reglerLeSalon(created.id, chosenStatus);
      if (deduction) marqueLaDeduction(created.id, deduction);
      /* L'ÉCRAN « POSÉ » (28 octobre 2026) : la fenêtre reste, dit ce qui
         part vers la cliente et offre la suite. */
      setPoseLe(appointmentsStore.get().find((x) => x.id === created.id) ?? created);
      return true;
    }
    onClose();
    return true;
  };

  /* ══ ENREGISTRER ET ENCAISSER, EN UN GESTE — 13 septembre 2026 ═══════
     « Je ne veux pas retourner en arrière sur le RDV pour enregistrer les
     modifications. Je veux pouvoir encaisser et enregistrer » (Yéman).

     LE BOUTON TRANSMETTAIT LE RENDEZ-VOUS TEL QU'IL ÉTAIT ENREGISTRÉ, pas tel
     qu'on venait de le modifier. On changeait une prestation, on cliquait
     « Encaisser », et l'encaissement se calculait sur l'ancienne : la
     modification restait dans une fiche fermée derrière, perdue si l'on ne
     revenait pas cliquer « Enregistrer ».

     On écrit donc d'abord, et l'on n'encaisse que si l'écriture a réussi.
     L'écran d'encaissement relit le rituel dans le magasin par son
     identifiant : il voit la version qu'on vient de poser, pas une copie
     d'avant.

     LE BOUTON PLEIN « ENCAISSER 25 000 F » (les Portes du paiement, V6, M11,
     15 décembre 2026) : il enregistre, puis l'écran qui a ouvert la fiche
     mène à la vente de la Caisse (`onEncaisser`) ; « Enregistrer » passe en
     second. Le montant est ce qui reste dû, tel que la fiche le dit. */
  const enregistreEtEncaisse = () => {
    if (!appt || !onEncaisser) return;
    if (!save(status, () => onEncaisser(appt))) return;
    onEncaisser(appt);
  };
  /* VOIR LES RÈGLEMENTS N'EXIGE PAS D'ENREGISTRER — 24 octobre 2026. Relire
     ce qui a été reçu ne touche pas au rendez-vous : s'il n'a pas bougé, la
     fenêtre des règlements s'ouvre tout de suite, quoi que disent les
     fauteuils ; s'il a bougé, on l'enregistre d'abord, pour ne rien perdre. */
  const rienNaBouge = !!appt && clientId === appt.clientId && serviceIds.join('|') === appt.serviceIds.join('|')
    && date === appt.date && time === appt.time && (master ?? '') === (appt.master ?? '') && status === appt.status;
  /* « RÉGLÉ · VOIR LES RÈGLEMENTS » OUVRE SA PIÈCE (les Portes du paiement,
     V6, M11) : Factures, où l'on voit, corrige un versement (la direction) et
     renvoie la facture. Seulement pour qui ouvre Factures ; un rituel réglé
     au carnet sans pièce le DIT (« pas encore de pièce ») : lire n'émet rien
     (contre-relecture du 15 décembre 2026, constat 13 ; un vieux rituel payé
     sans journal recevrait une pièce qui réclame le net entier). */
  const pieceDeLaFiche = appt ? pieceDuRdvDeLaFiche(rdvDuMagasin ?? appt, piecesDeLaFiche) : undefined;
  const allerALaPiece = async () => {
    if (!appt) return;
    const relu = appointmentsStore.get().find((x) => x.id === appt.id) ?? appt;
    const pieceId = pieceDuRdvDeLaFiche(relu, invoicesStore.get())?.id;
    if (!pieceId) { toast('Ce rituel n’a pas encore de pièce : ses versements se lisent au Carnet.'); return; }
    onClose();
    navigate(`/factures?id=${encodeURIComponent(pieceId)}`);
  };
  const voirLesReglements = () => {
    if (!appt) return;
    if (!rienNaBouge && !save(status, () => { void allerALaPiece(); })) return;
    void allerALaPiece();
  };
  /** Ce que le bouton plein annonce : le reste dû, tel que la fiche le dit (M11). */
  const aEncaisserXof = !appt ? 0 : rienNaBouge
    ? apptDueXof(rdvDuMagasin ?? appt, byId)
    : Math.max(0, Math.round(totalXof - apptDepositCreditXof(appt) - apptPaidXof(appt)));
  /* EN DIRECT DEPUIS LE RENDEZ-VOUS — 25 novembre 2026. Un rendez-vous d'essai
     est caché du Tableau de bord et du Carnet : il n'avait aucun accès court à
     son devis et à son règlement en direct. Le jour même, ou dès que sa note
     existe (elle peut régler le lendemain) ; jamais annulé. Comme pour les
     règlements : ce qui a bougé s'enregistre d'abord. */
  const enDirectSOffre = !!appt && !!onEnDirect && appt.status !== 'annulé'
    && (appt.date === todayISO() || !!appt.lienDeReglement);
  const ouvreEnDirect = () => {
    if (!appt || !onEnDirect) return;
    if (!rienNaBouge && !save(status, () => onEnDirect(appt))) return;
    onEnDirect(appt);
  };
  /* LA CONSULTATION DEPUIS LE RENDEZ-VOUS DU JOUR (Rubis, lot 4a, 18 décembre
     2026) : sa consultation s'ouvre, elle déjà assise. Le jour même, jamais
     annulé, les mêmes yeux que les prix ; ce qui a bougé s'enregistre d'abord. */
  const consultationSOffre = !!appt && !!appt.clientId && appt.status !== 'annulé' && appt.date === todayISO() && !sansPrix;
  const ouvreLaConsultation = () => {
    if (!appt) return;
    const va = () => { onClose(); navigate(lienDeLaConsultation(appt.clientId)); };
    if (!rienNaBouge && !save(status, va)) return;
    va();
  };

  const remove = async () => {
    if (!appt) return;
    const encaisse = (appt.paidXof ?? 0) > 0 || (appt.payments ?? []).length > 0 || !!appt.invoiceId;
    if (!souverainDuRdv && ((appt.paidXof ?? 0) > 0 || (appt.payments ?? []).some((p) => (p.amountXof ?? 0) > 0))) {
      toast('Un rendez-vous encaissé ne s’efface que par la direction : ses factures payées partiraient avec lui.');
      return;
    }
    /* UN ARGENT REÇU EN LIGNE (MTN, KkiaPay) ne s'efface pas avec le rendez-vous :
       il se retire d'abord par sa voie nommée, avec un motif (0282 ; contre-relecture V6, constat 8). */
    if (encaisse) {
      const ids = new Set([appt.invoiceId, ...(appt.payments ?? []).map((p) => p.invoiceId)].filter(Boolean));
      if (porteUnArgentEnLigne(invoicesStore.get().filter((i) => ids.has(i.id)), appt.payments ?? [])) { toast(DIT_DE_L_ARGENT_EN_LIGNE); return; }
    }
    /* LA BASE LE GARDE (0264, A4) : on ne commence pas une suppression qui emporte pièces et stock pour la voir refusée. */
    const refusA4 = refusAvantDEffacer(estDirection, 'appointments', [appt], Date.now());
    if (refusA4) { toast(refusA4); return; }
    if (!await demande({
      quoi: 'Suppression définitive',
      titre: 'Supprimer ce rendez-vous ?',
      dit: 'Il quitte le carnet et le calendrier. Ce qu’il avait consommé revient au stock.',
      /* ENCAISSÉ PAR L'ÉQUIPE SUR WHATSAPP (3 décembre 2026) : sa ligne ne porte
         ni versement ni pièce, l'argent attend la direction ; on le dit. */
      suite: [encaisseParLEquipeAvantDEffacer(appt), encaisse ? 'Son encaissement est annulé avec lui : ses factures partent, et l’avoir utilisé revient sur le compte.' : '']
        .filter(Boolean).join(' ') || undefined,
      scelle: 'Rien ne pourra le rétablir, sauf une sauvegarde antérieure à aujourd’hui.',
      accepter: 'Supprimer le rendez-vous',
      refuser: 'Garder le rendez-vous',
      dur: true,
    })) return;
    /* UN RENDEZ-VOUS ENCAISSÉ EMPORTE SON ENCAISSEMENT (3 octobre 2026),
       comme au Carnet. Import dynamique : actions importe déjà ce fichier. */
    if (encaisse) {
      const { cancelAppointmentPayment } = await import('./actions');
      cancelAppointmentPayment(appointmentsStore.get().find((x) => x.id === appt.id) ?? appt);
    }
    /* Un rituel honoré a consommé sa recette : le supprimer sans rembobiner
       laissait des mouvements orphelins pointant vers un rendez-vous disparu. */
    rembobinerRituel(appt.id);
    /* UNE REPRISE EFFACÉE À LA MAIN NE REVIENT PAS (2 octobre 2026) : son
       rituel en garde la marque, sinon la prochaine sauvegarde la reposait. */
    const marque = rituelDeLaRepriseEffacee(appt);
    appointmentsStore.set((prev) => prev
      .filter((x) => x.id !== appt.id)
      .map((x) => (x.id === marque ? { ...x, repriseRetiree: true } : x)));
    onClose();
  };

  /* Annuler ≠ supprimer : le RDV annulé sort du calendrier et de tout chiffre,
     mais reste visible (barré) au Carnet — l'histoire n'est pas effacée. */
  const cancelRdv = async () => {
    if (!appt) return;
    const frais = appointmentsStore.get().find((x) => x.id === appt.id) ?? appt;
    /* ══ POURQUOI ON ANNULE — 1er décembre 2026 (audit B4) ══════════════════
       Le motif en un toucher (elle, la Maison, absente, reportée) TIENT LIEU
       de la confirmation : il nomme l'acte et porte ce qu'il change. Il
       s'écrit avec l'instant et la main. Une séance de formule revient
       toujours à la formule (6 novembre 2026) : le motif n'est qu'une trace,
       pour le Bilan et les absences. « Reportée » ne l'annule pas : il passe
       à reprogrammer, sa place se rend. */
    const paid = appt.paidXof ?? 0;
    const motif = await demandeLeMotif({
      qui: prenomIci,
      motifs: motifsAuComptoir(frais),
      suite: paid > 0 ? `Il porte déjà ${argent(paid)} encaissés : l’annulation ne rembourse rien (l’encaissement s’annule d’abord dans la fiche du rendez-vous, « Annuler l’encaissement », par le souverain, si besoin).` : undefined,
    });
    if (!motif) return;
    if (motif === 'reportee') {
      metsAReprogrammer(appt.id);
      toast('À reprogrammer : sa place est rendue. Il attend sa nouvelle date dans le Calendrier.');
      onClose();
      return;
    }
    /* ══ LES DEUX, OU SEULEMENT ELLE ? — 4 novembre 2026 (arbitrage 2) ══════
       Un rendez-vous du foyer demande ensuite qui s'annule ; ses sœurs
       prennent le même motif. Hors foyer, aucune autre question. */
    const qui = await quiAnnuler(frais);
    if (!qui) return;
    ecrisLeMotif(qui.ids.includes(appt.id) ? qui.ids : [appt.id, ...qui.ids], motif, appt.id);
    /* S'il avait été honoré, sa recette revient au stock — un rituel annulé
       n'a rien consommé. Sans mouvement : geste muet. */
    rembobinerRituel(appt.id);
    onClose();
  };

  /* CE QUI PART VERS ELLE, dit sur l'écran « posé ». */
  const messageDeLaPose = !poseLe ? ''
    : poseLe.status !== 'confirmé' ? 'Rien ne part vers la cliente tant qu’il attend sa confirmation.'
      : momentDuRdv(poseLe) <= Date.now() ? 'Posé après son heure : ni confirmation ni rappel ne partiront.'
        : poseLe.sansConfirmation ? 'Aucune confirmation ne part : la Maison la prévient elle-même. Le rappel de la veille suit.'
          : `La confirmation part sur WhatsApp${nomDuNumeroRetenu ? `, à ${nomDuNumeroRetenu}` : ''} ; la veille, son rappel suit.`;
  const montreSaVie = !!appt && estDirection;
  const montreSiens = !!clientId && sesRdv.some((a) => a.id !== appt?.id);
  return (
    <Modal title={title ?? (appt ? 'Modifier le rendez-vous.' : 'Nouveau rendez-vous.')} onClose={onClose} width={1120}>
      {/* LE CODE MND DU RENDEZ-VOUS — 7 novembre 2026 : « où sur le RDV je peux
          retrouver le code MND ». C'est la référence dite à la cliente (site,
          WhatsApp) ; elle se recalcule de l'identifiant, rien n'est écrit. */}
      {/* L'EN-TÊTE EN UNE LIGNE (16 décembre 2026, Yéman : « supprime les
          longs textes sur Suggéré par la Maison, mets de l'ordre sur la
          première page ») : le code à gauche ; à droite, la pastille
          « Suggéré », ce qu'il en est en quelques mots et « Elle a dit oui ».
          La phrase entière reste au survol de la pastille. */}
      {appt && (
        <div className="tr-rdv-tete">
          <div className="tr-code-rdv">
            <span>Code du rendez-vous</span>
            <b>{referenceDuRendezVous(appt.id)}</b>
            <button type="button" className="tr-code-rdv__copie" onClick={() => { const c = referenceDuRendezVous(appt.id); void navigator.clipboard?.writeText(c).then(() => toast('Code copié.')).catch(() => toast(c)); }}>Copier</button>
          </div>
          {rdvDuMagasin && estSuggere(rdvDuMagasin) && etatDeLAttente(rdvDuMagasin) === null && (
            <div
              className="tr-rdv-etat"
              role="note"
              data-etat="suggere"
              title={`Suggéré par la Maison : elle ne l’a pas encore confirmé. ${ceQueDitLaSuggestion(rdvDuMagasin, { court: (iso) => frShortAn(iso), aujourdhui: todayISO() })}. La place est tenue ; rien ne s’efface seul.`}
            >
              <span className="tr-rdv-etat__pastille">Suggéré</span>
              <span className="tr-rdv-etat__dit">{laSuggestionEnBref(rdvDuMagasin, { court: (iso) => frShortAn(iso).toLowerCase(), aujourdhui: todayISO() })}</span>
              <button type="button" className="tr-rdv-etat__geste" onClick={() => { noteSonOui(rdvDuMagasin.id); toast('Son oui est noté : le rendez-vous est confirmé, la relance ne partira pas.'); }}>Elle a dit oui</button>
            </div>
          )}
        </div>
      )}
      {/* SA DEMANDE (1er décembre 2026, lot 3) : le rendez-vous d'une demande y mène. */}
      {appt && <SaDemandeDuRdv apptId={appt.id} onOuvre={onClose} />}
      {/* LE RENDEZ-VOUS SUGGÉRÉ (15 novembre 2026) : la Maison l'a proposé, elle
          ne l'a pas pris. Le dire ici, avant tout geste ; le comptoir note son oui. */}
      {/* LE RENDEZ-VOUS EN ATTENTE (17 novembre 2026) : pris en ligne, la place
          est tenue deux heures ; il se confirme par son « Je confirme » sur
          WhatsApp, et son acompte quand un geste en porte un. Sans cela, la
          place se libère seule, et la fiche le dit. Le comptoir peut noter son
          oui (elle a appelé) ; l'acompte se reconnaît comme toujours. */}
      {appt && rdvDuMagasin && estAReprogrammer(rdvDuMagasin) && (
        <div className="trc-rdv-suggere" role="note">
          <b>À reprogrammer : sa place est rendue</b>
          <span>{`${etatDuReportDit(rdvDuMagasin, Date.now())}. Prévu le ${frShortAn(rdvDuMagasin.date)} à ${rdvDuMagasin.time}. Choisissez la nouvelle date et l’heure, puis Enregistrer : il redevient confirmé.`}</span>
          <span className="trc-rdv-suggere__gestes">
            <button type="button" className="trv-prochain__lien" onClick={async () => {
              /* Qui l'annule pour de bon (audit B4) : elle, ou la Maison. */
              const m = await demandeLeMotif({ qui: prenomIci, motifs: ['elle', 'maison'], dit: 'Il ne sera pas reprogrammé : il reste au Carnet, barré, et compte au Bilan du mois.' });
              if (!m) return;
              annuleLeReport(rdvDuMagasin.id, m === 'maison' ? 'maison' : 'cliente'); toast('Annulé pour de bon : il ne sera pas reprogrammé.'); onClose();
            }}>Annuler pour de bon</button>
          </span>
        </div>
      )}
      {appt && rdvDuMagasin && etatDeLAttente(rdvDuMagasin) !== null && etatDeLAttente(rdvDuMagasin) !== 'ferme' && (
        <div className="trc-rdv-suggere" role="note">
          <b>{etatDeLAttente(rdvDuMagasin) === 'liberee' ? 'Pris en ligne : la place s’est libérée' : 'Pris en ligne : en attente de sa confirmation'}</b>
          <span>{`${ceQueDitLAttente(rdvDuMagasin, { court: (iso) => frShortAn(iso), francs: (x) => fmtMoney(x, currency) })}.${seLibereraSansReponse(rdvDuMagasin, Date.now()) ? ' Sans cela, la place se libère seule.' : ''}`}</span>
          {etatDeLAttente(rdvDuMagasin) === 'sans-reponse' && (
            <span className="trc-rdv-suggere__gestes">
              <button type="button" className="trv-prochain__lien" onClick={() => { noteSonOui(rdvDuMagasin.id); toast('Son oui est noté : le rendez-vous est confirmé.'); }}>Elle a dit oui</button>
            </span>
          )}
        </div>
      )}
      {(montreSaVie || montreSiens) && (
        <div className="tvie-entete">
          {/* Sa naissance en une ligne discrète ; « Voir sa vie » est l'onglet juste dessous. */}
          {montreSaVie && appt && (
            <TamponDeNaissance
              vie={vie}
              principal={{ table: 'appointments', id: appt.id }}
              creeLe={appt.creeLe}
            />
          )}
          <div className="tvie-onglets" role="tablist">
            <button
              type="button" role="tab" aria-selected={vueDeLaFiche === 'rdv'}
              className={`tvie-onglet ${vueDeLaFiche === 'rdv' ? 'actif' : ''}`}
              onClick={() => setVueDeLaFiche('rdv')}
            >
              {appt ? 'Le rendez-vous' : 'Le nouveau rendez-vous'}
            </button>
            {montreSiens && (
              <button
                type="button" role="tab" aria-selected={vueDeLaFiche === 'siens'}
                className={`tvie-onglet ${vueDeLaFiche === 'siens' ? 'actif' : ''}`}
                onClick={() => setVueDeLaFiche('siens')}
              >
                Ses rendez-vous · {sesRdv.length}
              </button>
            )}
            {montreSaVie && (
              <button
                type="button" role="tab" aria-selected={vueDeLaFiche === 'vie'}
                className={`tvie-onglet ${vueDeLaFiche === 'vie' ? 'actif' : ''}`}
                onClick={() => setVueDeLaFiche('vie')}
              >
                Sa vie{vie.etat === 'pret' ? ` · ${nombreDeGestes(vie)}` : ''}
              </button>
            )}
          </div>
        </div>
      )}
      {montreSaVie && appt && vueDeLaFiche === 'vie' ? (
        <SaVie vie={vie} principal={{ table: 'appointments', id: appt.id }} />
      ) : montreSiens && vueDeLaFiche === 'siens' ? (
        <SesRendezVous
          rdvs={sesRdv}
          courantId={appt?.id}
          byId={byId}
          sansPrix={!!sansPrix}
          onOuvrir={(a) => setAutre({ appt: a })}
          onNouveau={() => setAutre({ initial: { clientId } })}
        />
      ) : poseLe ? (
        <div className="trc-rdv4__pose" role="status">
          <span className="trc-rdv3__petit trc-rdv4__pose-etat">{poseLe.status === 'en attente' ? 'Gardé en attente' : 'Posé au Carnet'}</span>
          <h3 className="trc-rdv4__pose-titre">
            {`Le rendez-vous de ${rdvClient?.name ?? 'la cliente'} ${poseLe.status === 'en attente' ? 'attend sa confirmation.' : 'est posé.'}`}
          </h3>
          <p className="trc-rdv4__pose-phrase">
            {[courtsDits.join(' + '), `${jourDit(poseLe.date)} à ${poseLe.time}`, poseLe.master ? `avec ${poseLe.master}` : null, fmtDureeCourte(dureeRetenue), prixDuRituelDit]
              .filter(Boolean).join(' · ')}
          </p>
          {foyerPose && (
            <p className="trc-rdv3__note trc-rdv3__note--cuivre">
              Avec {foyerPose}, à la même heure : un rendez-vous du foyer, qui se déplace d’un geste.
            </p>
          )}
          <p className="trc-rdv3__note">{messageDeLaPose}</p>
          {/* LE PREMIER TIERS S'ENCAISSE ICI (7 novembre 2026) : le Moment se paie
              en trois venues, un tiers à chacune, la première comprise. */}
          {poseLe.momentEnTrois && onEncaisser && (
            <div className="trc-rdv3__boutons">
              <Button variant="copper" onClick={() => onEncaisser(appointmentsStore.get().find((x) => x.id === poseLe.id) ?? poseLe)}>
                {phraseEncaisserLeTiers(appelDe(rdvClient, undefined), tiersAEncaisser(poseLe), poseLe.momentEnTrois.tiers.length)}
              </Button>
            </div>
          )}
          <div className="trc-rdv3__boutons">
            <Button variant="copper" onClick={onAutreRdv ?? onClose}>Un autre rendez-vous</Button>
            <Button variant="ghost" onClick={() => (onModifier ? onModifier(appointmentsStore.get().find((x) => x.id === poseLe.id) ?? poseLe) : onClose())}>
              Le modifier
            </Button>
            <Button variant="ghost" onClick={onClose}>Fermer</Button>
          </div>
        </div>
      ) : (
      <div className="trc-rdv3 trc-rdv5">
        {/* LA FENÊTRE EN DEUX COLONNES — 4 novembre 2026 (maquette 51siicjB…,
            « construis ») : à gauche les étapes et leurs volets, à droite le
            panier, toujours sous les yeux, avec le total et le seul bouton
            plein. Les règles de prix restent dans leurs volets. */}
        <div className="trc-rdv5__gauche">
        {/* LES TROIS ÉTAPES : où l'on en est d'un coup d'œil ; un toucher ouvre
            l'étape, il ne la referme pas. */}
        {!appt && (() => {
          const fait1 = !!clientId && serviceIds.length > 0;
          const ici = !fait1 ? 1 : !momentChoisi ? 2 : 3;
          const etapes: { n: number; nom: string; dit: string; fait: boolean; volet: 'quoi' | 'quand' | 'plus' }[] = [
            { n: 1, nom: 'Cliente et prestations', dit: fait1 ? `${serviceIds.length} geste${serviceIds.length > 1 ? 's' : ''}` : clientId ? 'à choisir' : 'la cliente d’abord', fait: fait1, volet: 'quoi' },
            { n: 2, nom: 'Créneau', dit: momentChoisi ? `${jourCourtAn(date)} · ${time}` : 'à choisir', fait: momentChoisi, volet: 'quand' },
            { n: 3, nom: 'Validation', dit: pret ? 'prête' : 'après les deux', fait: false, volet: 'plus' },
          ];
          return (
            <nav className="trc-rdv5__etapes" aria-label="Les étapes du rendez-vous">
              {etapes.map((e) => (
                <button
                  key={e.n} type="button"
                  className={`trc-rdv5__etape${e.fait ? ' est-faite' : ''}${ici === e.n ? ' est-ici' : ''}`}
                  aria-current={ici === e.n ? 'step' : undefined}
                  disabled={!rdvClient}
                  onClick={() => ouvreLeVolet(e.volet)}
                >
                  <b aria-hidden="true">{e.fait ? '✓' : e.n}</b>
                  <span>{e.nom}<small>{e.dit}</small></span>
                </button>
              ))}
            </nav>
          );
        })()}
        {/* LA SÉANCE DE SA FORMULE — 20 octobre 2026 : « Incluse · séance 3 sur
            6 », ce qu'il reste, et les gestes qui font bouger le compteur. */}
        {appt && appt.coveredBySub && appt.coverKind !== 'forfait' && <SeanceDeLaFormule appt={appt} onFait={onClose} />}
        {/* SON REPAS, UN GESTE À LA FOIS (21 décembre 2026). */}
        {appt && (
          <SuiteDuRepas
            apptId={appt.id} heureDeFin={heureDeFin} aEnregistrer={repasPasEnregistre} avantDePartir={onClose}
            onRetireLesPlats={(_a, plats) => {
              setGamme((g) => g.filter((l) => !plats.has(l.id) || !!l.regleeAt));
              toast('Plats retirés : enregistrez le rendez-vous.');
            }}
          />
        )}
        {/* LE CLUB DES PETITES COURONNES — 21 octobre 2026 : le cauris de cette
            venue, et le cadeau qu'un palier fait tomber. */}
        {appt && <SignalDuClub appt={appt} />}
        {/* CE QUE L'ÉQUIPE A FAIT PAR WHATSAPP — 3 décembre 2026 (lot 3e des
            demandes à Opale) : la fin réelle, l'encaissement et ce qui sort de
            l'ordinaire (l'erreur reçue en trop), le déplacement, la pose. */}
        {appt && (() => {
          const lignes = ceQueLEquipeAFaitSurLaFiche(appt);
          return lignes.length > 0 && (
            <div style={{ border: '1px solid var(--hairline)', borderLeft: '3px solid var(--color-indigo)', borderRadius: 'var(--radius-md)', padding: '9px 12px', fontSize: 13, display: 'grid', gap: 3 }}>
              {lignes.map((t) => <span key={t}>{t}</span>)}
            </div>
          );
        })()}
        {/* SON ENVIE POUR CETTE SÉANCE — 17 octobre 2026 : dite sur WhatsApp sept
            jours avant (Entre deux séances). La Maison prépare sa venue. */}
        {appt?.envieAvantSeance && (
          <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '9px 12px', fontSize: 13, color: 'var(--copper-700)' }}>
            Son envie pour cette séance : <b>{ENVIES_AVANT.find((x) => x.cle === appt.envieAvantSeance?.envie)?.dit ?? appt.envieAvantSeance.envie}</b>, dite sur WhatsApp le {frShortAn(appt.envieAvantSeance.quand.slice(0, 10))}.
          </div>
        )}
        {/* AVANT DE LA RECEVOIR — 19 octobre 2026 : la fiche du jour (Claude), pour un
            rendez-vous du jour ou à venir ; le bloc tient sa porte lui-même. */}
        {appt && <FicheDuJour appt={appt} client={rdvClient} byId={byId} resteDu={(a) => apptDueXof(a, byId)} />}
        {/* LES NOUVELLES DE LA MAISON (26 novembre 2026) : une ligne, le jour de sa venue, tant qu'elle n'a pas répondu. */}
        {appt && <AccordAuComptoir client={rdvClient} rdv={appt} />}
        {/* ══ LA CASE UNIQUE — 24 octobre 2026 ══════════════════════════════
            Un nom, un numéro ou une prestation : la même case trouve la
            cliente (ou en inscrit une nouvelle) et pose une prestation. */}
        {(!rdvClient || changeQui) && (
        <div className="trc-rdv3__case">
          <ClientPicker
            value={clientId}
            onChange={choisisLaCliente}
            allowPassage
            placeholder="Nom, numéro ou prestation"
            caseUnique={{
              prestations: (q) => prestationsDeLaCase(q, proposables, (sv, t) => prestationRepond(nomEtMotsEnClair(sv), t), serviceIds)
                .map((sv) => ({
                  id: sv.id,
                  nom: nomDuSoinDit(sv),
                  detail: sansPrix ? '' : priceModeOf(sv) === 'devis' ? 'sur devis' : argent(personalPriceXof(sv, pricing, services, produitsGamme)),
                })),
              onPrestation: poseDeLaCase,
              phrase: optionsDeLaPhrase,
            }}
          />
        </div>
        )}
        {/* LES ATTENDUES DE LA SEMAINE, sous la case : un toucher la choisit. */}
        {!rdvClient && !appt && attendues.length > 0 && (
          <div className="trc-rdv4__attendues">
            <span className="trc-rdv3__petit">Attendues cette semaine</span>
            {attendues.map((x) => (
              <button key={x.id} type="button" className="trc-rdv4__attendue" onClick={() => choisisLaCliente(x.id)}>
                <span className="trc-rdv4__initiales" aria-hidden="true">{initialesDe(x.name)}</span>
                <span className="trc-rdv4__attendue-txt">
                  <b>{x.name}</b>
                  <span>{x.iso < aujourdhui ? `Sa reprise était due le ${jourDit(x.iso)}` : `Sa reprise : ${jourDit(x.iso)}`}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {rdvClient && !changeQui && (
          <section className="trc-rdv4__qui" aria-label="Pour qui">
              <div className="trc-rdv3__fiche">
                <div style={{ minWidth: 0 }}>
                  <div className="trc-rdv4__nom-ligne">
                    <span className="trc-rdv3__nom">{rdvClient.name}</span>
                    <button type="button" className="trc-rdv3__lien" onClick={() => setChangeQui(true)}>Changer</button>
                  </div>
                  <div className="trc-rdv3__meta">
                    {[rdvClient.phone, estDePassage(rdvClient) ? 'de passage' : null].filter(Boolean).join(' · ') || 'sans téléphone'}
                  </div>
                  {/* QUELLE TÊTE RÉSERVE (19 décembre 2026) : au moment où la main
                      prend le rendez-vous, elle voit et pose le genre de tête ;
                      le menu de prestations suit aussitôt. */}
                  <CouronneDeLaTete client={rdvClient} />
                  {/* QUI A PRIS LE RENDEZ-VOUS (27 octobre 2026) : sur une fiche à
                      deux numéros, il reçoit la confirmation et le rappel. La
                      facture, elle, va au parent qui paie. */}
                  {numerosDuRdv.length > 1 && (
                    <div className="trc-rdv3__prevenir">
                      <span className="trc-rdv3__petit">Qui a pris le rendez-vous ? Il reçoit la confirmation et le rappel</span>
                      <div className="trc-rdv3__prevenir-choix" role="radiogroup" aria-label="Qui a pris le rendez-vous">
                        {numerosDuRdv.map((n) => (
                          <button
                            key={n.numero} type="button" role="radio" aria-checked={numeroRetenu === n.numero}
                            className={`trc-rdv3__prevenir-bouton${numeroRetenu === n.numero ? ' is-on' : ''}`}
                            onClick={() => setNumeroAPrevenir(n.numero)}
                          >
                            <b>{n.nom}</b><span>{n.numero}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* ON NOMME LE CONTRAT QUI PORTE, pas seulement la formule : deux
                      Juste Cadence dans l'année se ressemblent trait pour trait, et
                      celle qui décompte doit se lire sans ouvrir une autre page. */}
                  {membership && (
                    <div style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-pill)', padding: '3px 11px' }}>
                      ★ Abonnée · {membershipPlan?.name ?? 'formule'}{membership.reference ? ` · ${membership.reference}` : ''}{membership.cycle && membership.cycle !== 'mensuel' ? ` · ${membership.cycle}` : ''}
                    </div>
                  )}
                  {/* ══ LA FAMILLE ENTIÈRE, D'UN GESTE — 2 septembre 2026 ═════
                      Le lien vit SOUS LE CHOIX DE LA TÊTE, parce que c'est en la
                      nommant qu'on se souvient que sa sœur vient aussi. Plus bas, au
                      milieu des prestations, il arrivait après qu'on ait commencé à
                      remplir pour une seule.

                      IL NE PARAÎT QUE SI LA TÊTE A UN FOYER D'AU MOINS DEUX TÊTES :
                      ailleurs il ne mènerait qu'à un refus, et un bouton qui refuse
                      est un bouton de trop. */}
                  {clientId && foyerEstServi() && (() => {
                    const cli = clients.find((c) => c.id === clientId);
                    const combien = cli?.familyId
                      ? clients.filter((c) => c.familyId === cli.familyId && !c.archived).length : 0;
                    if (combien < 2) return null;
                    return (
                      <button
                        type="button" className="tre-link-btn" style={{ marginTop: 8, display: 'block' }}
                        onClick={() => { demandeLeFoyer(clientId); onClose(); }}
                      >
                        Elles viennent à {combien} · rendez-vous du foyer
                      </button>
                    );
                  })()}
                </div>
                <LocksDeLaTete
                  key={clientId}
                  client={rdvClient}
                  calibre={pricing.band ? bandLabel(pricing.band, bands) : undefined}
                />
              </div>
              {/* UN RENDEZ-VOUS DÉJÀ PRIS se dit avant d'en poser un second. */}
              {dejaPose && (
                <div className="trc-rdv3__auto">
                  Déjà au carnet : {jourDit(dejaPose.date)} à {dejaPose.time}{dejaPose.master ? `, avec ${dejaPose.master}` : ''}.
                </div>
              )}
          </section>
        )}
        {/* ══ LE FOYER, À GAUCHE — 4 novembre 2026 (le parcours du foyer) ══════
            Relu : qui vient avec elle, et « Seulement elle » à côté du
            déplacement. Neuf : les sœurs du compte « toujours ensemble », à
            la même heure, leurs gestes de leur âge et leur prix. Posés à
            part : « Elles viennent ensemble ? Les lier ». */}
        {rdvClient && !changeQui && appt && autresDuFoyerIci.length > 0 && (
          <section className="trc-foyer" aria-label="Le foyer">
            <div className="trc-foyer__tete">
              <span className="trc-rdv3__petit">Le foyer · elles viennent ensemble</span>
              <span className="trc-rdv3__meta">{prenomsDits([prenomIci, ...autresDuFoyerIci.map(prenomDuRdv)])}</span>
            </div>
            {autresDuFoyerIci.map((a) => (
              <div key={a.id} className="trc-foyer__ligne">
                <b>{clients.find((c) => c.id === a.clientId)?.name ?? a.clientName ?? prenomDuRdv(a)}</b>
                <span>
                  {[a.time, a.master || null, apptServices(a, byId).map(nomCourtDuSoinDit).join(' + ') || null, a.status === 'honoré' ? 'honoré' : null]
                    .filter(Boolean).join(' · ')}
                </span>
              </div>
            ))}
            {suiventIci.length > 0 && (
              <>
                <p className="trc-rdv3__note">
                  {date === appt.date && time === appt.time
                    ? 'Changer le jour ou l’heure déplace tout le foyer, chacune à son fauteuil et chez son maître.'
                    : seulementElle
                      ? `${prenomIci} se déplace seule et quitte le foyer ; ${prenomsDits(suiventIci.map(prenomDuRdv))} reste le ${jourDit(appt.date)} à ${appt.time}.`
                      : `${prenomsDits(suiventIci.map(prenomDuRdv))} suit : le ${jourDit(date)}, ${suiventIci.every((a) => a.time === appt.time) ? 'à la même heure qu’elle' : 'avec le même écart d’heure'}, chacune à son fauteuil.`}
                </p>
                <label className="trc-foyer__seule">
                  <input type="checkbox" checked={seulementElle} onChange={(e) => setSeulementElle(e.target.checked)} />
                  Seulement {prenomIci}
                </label>
              </>
            )}
          </section>
        )}
        {rdvClient && !changeQui && appt && rdvDuMagasin && aLierIci.length > 0 && (
          <div className="trc-foyer trc-foyer--lier" role="status">
            <span>
              Elles viennent ensemble ? {prenomsDits(aLierIci.map(prenomDuRdv))} a aussi son rendez-vous le {jourDit(rdvDuMagasin.date)} à {rdvDuMagasin.time}.
            </span>
            <Button
              size="sm" variant="ghost"
              onClick={() => {
                const n = lieLeFoyer(rdvDuMagasin);
                toast(n > 0 ? `Le foyer est lié : ${n} rendez-vous, qui se déplacent d’un geste.` : 'Rien à lier : le foyer a changé entre-temps.');
              }}
            >
              Les lier
            </Button>
          </div>
        )}
        {rdvClient && !changeQui && !appt && foyerAPoser?.ensemble && (compagnes.length > 0 || foyerAPoser.dejaLa.length > 0 || exclues.size > 0) && (
          <section className="trc-foyer" aria-label="Elles viennent toujours ensemble">
            <div className="trc-foyer__tete">
              <span className="trc-rdv3__petit">Elles viennent toujours ensemble</span>
              <span className="trc-rdv3__meta">{momentChoisi ? `à ${time}, sur l’autre fauteuil` : 'à la même heure, sur l’autre fauteuil'}</span>
            </div>
            {compagnes.map((c) => {
              const ouverte = compagneOuverte === c.clientId;
              const verdict = estKids(c.fiche, todayISO());
              const changes = c.lignes.filter((l) => l.change);
              const sansVersion = c.ids.filter((id) => c.lignes.some((l) => l.sansVersion && l.id === id));
              return (
                <div key={c.clientId} className="trc-foyer__compagne">
                  <div className="trc-foyer__ligne">
                    <b>{c.fiche?.name ?? c.prenom}</b>
                    <span>
                      {c.ids.length > 0
                        ? [c.ids.map((id) => nomCourtDuSoinDit(byId.get(id)) || 'Prestation retirée').join(' + '), maitresDuFoyer[c.clientId] ?? master, fmtDureeCourte(c.chiffre.dureeMin)].join(' · ')
                        : serviceIds.length === 0 ? 'ses gestes suivront les siens' : 'aucun geste : elle ne sera pas posée'}
                    </span>
                    {!sansPrix && c.ids.length > 0 && <span className="trc-foyer__mt">{c.chiffre.prixAVoir ? 'prix au fauteuil' : argent(c.chiffre.netXof)}</span>}
                  </div>
                  {!gestesDesCompagnes[c.clientId] && changes.length > 0 && (
                    <small className="trc-foyer__dit">
                      À son âge, {verdict === 'oui' ? 'la carte MND Kids' : 'la carte des grandes'} : {changes.map((l) => nomCourtDuSoinDit(byId.get(l.id)) || l.id).join(' + ')}.
                    </small>
                  )}
                  {c.ageInconnu && <small className="trc-foyer__dit trc-foyer__dit--cuivre">Sa date de naissance manque : les mêmes gestes, à revoir pour son âge.</small>}
                  {sansVersion.length > 0 && (
                    <small className="trc-foyer__dit trc-foyer__dit--cuivre">
                      Sans version de son âge au catalogue : {sansVersion.map((id) => nomCourtDuSoinDit(byId.get(id)) || id).join(', ')}. À revoir pour elle.
                    </small>
                  )}
                  <div className="trc-foyer__gestes">
                    <button type="button" className="trc-rdv3__lien" aria-expanded={ouverte} onClick={() => setCompagneOuverte(ouverte ? null : c.clientId)}>
                      {ouverte ? 'Fermer ses gestes' : 'Changer ses gestes'}
                    </button>
                    {gestesDesCompagnes[c.clientId] && (
                      <button type="button" className="trc-rdv3__lien" onClick={() => setGestesDesCompagnes((p) => { const n = { ...p }; delete n[c.clientId]; return n; })}>
                        Reprendre les siens, à son âge
                      </button>
                    )}
                    <button type="button" className="trc-rdv3__lien" onClick={() => setExclues((p) => new Set([...p, c.clientId]))}>
                      Pas cette fois
                    </button>
                  </div>
                  {ouverte && (
                    <div className="trc-foyer__choisir">
                      {c.ids.length > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {c.ids.map((id) => (
                            <button
                              key={id} type="button" className="tre-chip" title="Retirer"
                              onClick={() => setGestesDesCompagnes((p) => ({ ...p, [c.clientId]: c.ids.filter((x) => x !== id) }))}
                            >
                              {byId.get(id)?.name ?? 'Prestation retirée'} ✕
                            </button>
                          ))}
                        </div>
                      )}
                      <Select
                        value=""
                        aria-label={`Ajouter une prestation pour ${c.prenom || 'elle'}`}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (!v) return;
                          setGestesDesCompagnes((p) => ({ ...p, [c.clientId]: [...c.ids.filter((x) => x !== v), v] }));
                          e.currentTarget.value = '';
                        }}
                      >
                        <option value="" disabled>+ Ajouter une prestation…</option>
                        {/* SON CATALOGUE À ELLE, la règle de RdvFoyer : l'enfant
                            voit MND Kids, la grande ne la voit pas. */}
                        <OptionsPrestations
                          services={catalogueDeLaTete(services.filter((sv) => !sv.reserveEnfants || verdict !== 'non'), verdict)}
                          exclure={(sv) => c.ids.includes(sv.id)}
                        />
                      </Select>
                    </div>
                  )}
                </div>
              );
            })}
            {exclues.size > 0 && (
              <p className="trc-rdv3__note">
                {prenomsDits([...exclues].map((id) => prenomDe(clients.find((c) => c.id === id)?.name) || 'elle'))} ne vient pas cette fois.{' '}
                <button type="button" className="tre-link-btn" onClick={() => setExclues(new Set())}>La remettre</button>
              </p>
            )}
            {foyerAPoser.dejaLa.map((d) => (
              <p key={d.apptId} className="trc-rdv3__note">
                {d.memeHeure
                  ? `${clients.find((c) => c.id === d.clientId)?.name ?? d.prenom} a déjà son rendez-vous à ${d.time} ce jour-là : il rejoint le foyer.`
                  : `${clients.find((c) => c.id === d.clientId)?.name ?? d.prenom} a déjà son rendez-vous ce jour-là, à ${d.time} : il reste à part.`}
              </p>
            ))}
            {fauteuilsDuFoyerPleins && (
              <p className="trc-rdv3__note trc-rdv3__note--cuivre">
                Les fauteuils sont pleins à {time} pour tout le foyer : il se pose quand même, la Maison s’organise.
              </p>
            )}
          </section>
        )}
        {rdvClient && !changeQui && !appt && aLierALaPose.length > 0 && (
          <label className="trc-foyer trc-foyer--lier">
            <input type="checkbox" checked={lierALaPose} onChange={(e) => setLierALaPose(e.target.checked)} />
            <span>
              Elles viennent ensemble ? {prenomsDits(aLierALaPose.map((a) => prenomDe(clients.find((c) => c.id === a.clientId)?.name) || 'elle'))} a déjà son rendez-vous à {time} ce jour-là : les lier.
            </span>
          </label>
        )}
        {/* ══ CE QUE LA MAISON PROPOSE — 28 octobre 2026 ══════════════════
            Trois rendez-vous tout prêts sur des places libres : un toucher
            pose le jour et l'heure, jamais le maître. */}
        {rdvClient && !appt && propositions.length > 0 && (
          <section className="trc-rdv4__propose" aria-label="Ce que la Maison propose">
            <div className="trc-rdv4__propose-tete">
              <span className="trc-rdv3__petit">Ce que la Maison propose</span>
              <span className="trc-rdv3__meta">{[courtsDits.join(' + '), fmtDureeCourte(dureeRetenue)].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="trc-rdv4__cartes">
              {propositions.map((p) => {
                const on = momentChoisi && date === p.iso && time === p.heure;
                return (
                  <button
                    key={p.cle}
                    type="button"
                    aria-pressed={on}
                    className={`trc-rdv4__carte${on ? ' is-on' : ''}`}
                    onClick={() => poseLeMoment(p.iso, p.heure)}
                  >
                    <span className="trc-rdv4__carte-titre">{p.titre}</span>
                    <span className="trc-rdv4__carte-date">{jourCourtAn(p.iso)}</span>
                    <span className="trc-rdv4__carte-quand">{p.heure}{master ? ` · avec ${master}` : ''}</span>
                    <span className="trc-rdv4__carte-pourquoi">{p.pourquoi}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        {avertissementsDeFenetre.map((m) => (
          <p key={m} className="trc-rdv3__note" role="status">{m}</p>
        ))}
        {rdvClient && !appt && serviceIds.length > 0 && propositions.length === 0 && (
          <p className="trc-rdv3__note">Aucune place libre dans les six semaines pour {fmtDureeCourte(dureeRetenue)} : choisissez le moment à la main.</p>
        )}
        {(rdvClient || appt) && (
          <div className="trc-rdv4__changer" role="group" aria-label="Changer le rendez-vous">
            <button type="button" aria-expanded={rang === 'quoi'} className={`trc-rdv4__bouton${rang === 'quoi' ? ' is-on' : ''}`} onClick={() => basculeRang('quoi')}>
              {chosen.length ? 'Changer la prestation' : 'Choisir la prestation'}
            </button>
            <button type="button" aria-expanded={rang === 'quand'} className={`trc-rdv4__bouton${rang === 'quand' ? ' is-on' : ''}`} onClick={() => basculeRang('quand')}>
              Changer le jour, l’heure ou le maître
            </button>
            <button type="button" aria-expanded={rang === 'repas'} className={`trc-rdv4__bouton${rang === 'repas' ? ' is-on' : ''}`} onClick={() => basculeRang('repas')}>
              Repas et boissons{repasChoisis ? ` · ${repasChoisis}` : ''}
            </button>
            <button type="button" aria-expanded={rang === 'plus'} className={`trc-rdv4__bouton${rang === 'plus' ? ' is-on' : ''}`} onClick={() => basculeRang('plus')}>
              Prix, formule, note{optionsDites.length ? ` · ${optionsDites.length}` : ''}
            </button>
          </div>
        )}

        <VoletRdv ouvert={rang === 'quoi'} titre="La prestation">
          {/* SES HABITUDES, À UN CLIC — À LA CRÉATION COMME À LA RELECTURE.
              Demande de Yéman, 17 août : ouvrir un rituel existant doit aussi
              montrer ses combinaisons. Elles servent alors à comparer autant
              qu'à composer — « est-ce bien ce qu'elle prend d'habitude ? ».

              UNE SEULE PRÉCAUTION, et elle ne coûte rien au cas courant : si le
              rituel porte DÉJÀ des gestes et que le modèle en dit d'autres, le
              clic demande confirmation au lieu d'effacer. Sur un rituel vide,
              il applique tout de suite — on ne fait pas confirmer un geste qui
              ne détruit rien. */}
          {/* Pas d'habitudes sur une SÉANCE INCLUSE (20 août) : un clic y
              remplacerait les soins de la suite par un rituel entier — à
              zéro franc. La suite ne propose que ce qui y donne droit. */}
          {!estSuite && rituelsHabituels.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="mnd-muted" style={{ fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', marginBottom: 7 }}>
                Ses rituels habituels
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {rituelsHabituels.map((m) => {
                  const cle = m.ids.join('|');
                  const noms = m.ids.map((id) => byId.get(id)).filter((s): s is Service => !!s).map(nomDuSoinDit);
                  const duree = m.ids.reduce((s, id) => s + (byId.get(id)?.durationMin ?? 0), 0);
                  const pose = [...m.ids].sort().join('|') === [...serviceIds].sort().join('|');
                  const poser = () => {
                    poseLesPrestations(m.ids);
                    if (m.master) setMaster(m.master);
                    setModeleAConfirmer(null);
                  };
                  return (
                    <div key={cle} className={`trc-modele${pose ? ' is-active' : ''}`}>
                      <button
                        type="button"
                        className="trc-modele__corps"
                        onClick={() => {
                          if (pose) return;
                          if (serviceIds.length > 0) setModeleAConfirmer(cle);
                          else poser();
                        }}
                      >
                        <span className="trc-modele__gestes">{noms.join(' + ')}</span>
                        <span className="trc-modele__meta">
                          {m.n} fois · dernier le {frJourAn(m.dernier)}
                          {duree > 0 ? ` · ${fmtDureeCourte(duree)}` : ''}
                          {pose ? ' · c’est le rituel en cours' : ''}
                        </span>
                      </button>
                      {modeleAConfirmer === cle && (
                        <div className="trc-modele__confirme">
                          <span>
                            Remplacer les {serviceIds.length} geste{serviceIds.length > 1 ? 's' : ''} en cours par ce modèle ?
                          </span>
                          <span style={{ display: 'flex', gap: 6, flex: 'none' }}>
                            <button type="button" className="mnd-btn mnd-btn--copper mnd-btn--sm" onClick={poser}>Remplacer</button>
                            <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" onClick={() => setModeleAConfirmer(null)}>Garder</button>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 10 }}>
            {chosen.map((sv, i) => (
              <div
                key={sv.id}
                className="mnd-bande"
                style={{ padding: '11px 14px' }}
              >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13.5, color: 'var(--color-indigo)' }}>{nomDuSoinDit(sv)}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--ink-soft)', marginTop: 3, flexWrap: 'wrap' }}>
                    {Math.round(sv.durationMin / 60 * 10) / 10} h{sv.sessions > 1 ? ` · ${sv.sessions} séances` : ''}
                    {/* LE PALIER SE VOIT — 16 septembre 2026 : la même pastille
                        qu'au Catalogue, ce que l'acte exige de la main. */}
                    <span className={`mnd-palier mnd-palier--${RANG_DU_PALIER[sv.palier]}`}>{sv.palier}</span>
                  </span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
                  {/* SON prix PLEIN — la remise éventuelle est une ligne à part (comme la facture). */}
                  <span style={{ fontSize: 13 }}>{remiseGestePct(sv, pricing, chosen) > 0
                      /* LE GESTE DE LA MAISON — le prix plein reste lisible,
                         barré : la cliente doit VOIR ce qu'on lui fait, sinon
                         le geste ne compte pas. Offert à 100 %, sinon le prix
                         qui reste et la baisse consentie. */
                      ? (() => {
                          const pct = remiseGestePct(sv, pricing, chosen);
                          const francs = remiseGesteXof(sv, pricing, chosen);
                          return (
                            <span title="Geste de la maison, réglé au Catalogue">
                              <span style={{ textDecoration: 'line-through', color: 'var(--ink-soft)', marginRight: 6 }}>
                                {argent(personalPriceXof(sv, pricing, services, produitsGamme))}
                              </span>
                              <span style={{ color: 'var(--copper-700)' }}>
                                {pct >= 100
                                  ? 'offert'
                                  : `${argent(prixDansPanier(sv, pricing, chosen, services, produitsGamme))} · −${francs > 0 ? argent(francs) : `${pct} %`}`}
                              </span>
                            </span>
                          );
                        })()
                      : prixFixeDe(sv, pricing) !== undefined
                      /* SON PRIX CONVENU, ET ON LE DIT. Sans la mention, le
                         comptoir lit un montant qui ne colle pas au catalogue
                         et « corrige » — c'est-à-dire efface l'accord. */
                      ? <span title="Prix convenu avec elle, fiche → Profil → Ses prix fermes" style={{ color: 'var(--copper-700)' }}>
                          {argent(prixFixeDe(sv, pricing)!)} · convenu
                        </span>
                      : priceModeOf(sv) === 'devis'
                      ? 'sur devis'
                      /* UN PRIX PAS FERME SE DIT « dès » — quel que soit le mode
                         (13 août). Une prestation FIXE qui suit le modèle, sur
                         une tête aux locks non comptés, affichait « 20 000 F »
                         net PENDANT que le champ de montant s'ouvrait à côté :
                         deux vérités contradictoires sur la même ligne, et le
                         champ se lisait comme un bug. Dès que le prix est connu
                         au franc près (`prixFerme`), le montant s'affiche net
                         et le champ ne s'ouvre pas — même juge des deux côtés. */
                      : !prixFerme(sv, pricing)
                        ? `dès ${argent(personalPriceXof(sv, pricing, services, produitsGamme))}`
                        : argent(personalPriceXof(sv, pricing, services, produitsGamme))}</span>
                  {/* LE MONTANT SE SAISIT SUR LA LIGNE, à côté de « sur devis ».
                      Il vivait tout en bas de la modale, sous la note du carnet :
                      on lisait « sur devis » sans voir où le dire, et l'on
                      enregistrait un rituel à 0 F sans s'en apercevoir.

                      UN SEUL MONTANT PAR RENDEZ-VOUS : `Appointment.priceXof`
                      porte le rituel entier, pas la prestation. Le champ ne
                      paraît donc en ligne que s'il n'y a QU'UNE prestation à
                      prix libre — sinon deux champs modifieraient la même
                      valeur en se contredisant, et c'est le bloc du bas, qui dit
                      « montant du rituel », qui garde la main. */}
                  {estLibre(sv) && seulPrixLibre && !effCovered && !sansPrix && (
                    <input
                      className="mnd-input"
                      type="number"
                      min={0}
                      value={amountStr}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder={grossLibre > 0 ? String(grossLibre) : 'montant'}
                      style={{ width: 118, textAlign: 'right', padding: '5px 8px', fontSize: 13 }}
                      aria-label={`Montant convenu, ${sv.name}`}
                      title="Montant convenu pour ce rituel"
                    />
                  )}
                  {/* L'ORDRE DES PRESTATIONS EST CELUI DU FAUTEUIL. Il decide de
                      la lecture du rendez-vous, de l'ordre des lignes sur la
                      facture et du deroule de la seance : un diagnostic ouvre,
                      un styling ferme. On ne pouvait que retirer et re-ajouter
                      pour le corriger. */}
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <button
                      /* On echange par la POSITION REELLE de la prestation, pas
                         par son rang a l'ecran : `chosen` ecarte les fiches
                         disparues du catalogue, et les deux index divergent des
                         qu'un rendez-vous ancien en porte une. */
                      onClick={() => {
                        const pos = serviceIds.indexOf(sv.id);
                        if (pos > 0) bougeLaLigne(pos, pos - 1);
                      }}
                      disabled={i === 0}
                      aria-label="Monter cette prestation"
                      title="Monter"
                      style={{ cursor: i === 0 ? 'default' : 'pointer', background: 'none', border: 'none', padding: 0, lineHeight: 0.9, fontSize: 11, color: i === 0 ? 'var(--line)' : 'var(--ink-soft)' }}
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => {
                        const pos = serviceIds.indexOf(sv.id);
                        if (pos >= 0 && pos < serviceIds.length - 1) bougeLaLigne(pos, pos + 1);
                      }}
                      disabled={i >= chosen.length - 1}
                      aria-label="Descendre cette prestation"
                      title="Descendre"
                      style={{ cursor: i >= chosen.length - 1 ? 'default' : 'pointer', background: 'none', border: 'none', padding: 0, lineHeight: 0.9, fontSize: 11, color: i >= chosen.length - 1 ? 'var(--line)' : 'var(--ink-soft)' }}
                    >
                      ▼
                    </button>
                  </span>
                  <button
                    onClick={() => bougeLaLigne(serviceIds.indexOf(sv.id), null)}
                    aria-label="Retirer"
                    style={{ cursor: 'pointer', background: 'none', border: 'none', color: 'var(--ink-soft)', fontSize: 13 }}
                  >
                    ✕
                  </button>
                </span>
              </div>
              {/* ══ CE QUE LE FORFAIT CONTIENT — 4 septembre 2026 ═════════
                  « J'aurais voulu que les parents voient qu'on les accompagne
                  vraiment avec nos tarifs. J'aurais voulu avoir ce qui est
                  inclus dans le service. Il faut traduire et sur le RDV et sur
                  la facture » (Yéman).

                  UN FORFAIT NE MONTRAIT QUE SON TOTAL. « Le rituel complet ·
                  25 000 F » ne dit ni ce qu'on reçoit, ni ce que la Maison
                  donne : le parent lit un prix, pas un geste, et un geste qu'on
                  ne voit pas n'est pas reçu. Le prix barré ne sert qu'à DIRE,
                  il n'entre dans aucun total. */}
              {/* LE MOMENT NE SE MONTRE PAS EN BLOC (7 novembre 2026, Y.) : « je ne veux pas tout le détail en bloc du Moment, je veux ce qui est compris pour la journée d'aujourd'hui, sinon le staff ne saura pas ce qu'il doit faire ». Ses services de CETTE venue, sans prix de carte. */}
              {contientLeMoment([sv.id]) && (() => {
                const jour = detailDuService(sv, byId, {}, appt?.momentEnTrois?.rang ?? 1);
                return jour.lignes.length > 0 ? <DetailDuMoment detail={jour} titre="Au programme aujourd’hui" avecValeurs={false} /> : null;
              })()}
              {!contientLeMoment([sv.id]) && (sv.includes?.length ?? 0) > 0 && (() => {
                const compo = compositionDuForfait(sv, services, pricing.lockCount);
                if (compo.length === 0) return null;
                /* LE PRIX DE CETTE TÊTE, pas celui de la fiche : au-delà de
                   250 locks le PACK Kids passe à 30 000 F, et annoncer le gain
                   du tarif bas sous une ligne facturée plus cher écrirait un
                   geste qui n'a pas été fait. */
                const g = gainDuForfait(
                  sv, services,
                  personalPriceXof(sv, pricing, services, produitsGamme),
                  pricing.lockCount,
                );
                return (
                  <div style={{ marginTop: 9, paddingTop: 9, borderTop: '1px solid var(--hairline)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="mnd-muted" style={{ fontSize: 10.5, letterSpacing: '.08em', textTransform: 'uppercase' }}>
                      Ce que le rituel contient
                    </span>
                    {compo.map((l) => (
                      <div key={l.serviceId} style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 12 }}>
                        <span style={{ flex: 1, minWidth: 0 }}>{l.nom}</span>
                        {l.barreXof && (
                          <span className="mnd-muted" style={{ fontSize: 11.5, textDecoration: 'line-through' }}>{argent(l.barreXof)}</span>
                        )}
                        <span style={{ fontWeight: 600, color: l.barreXof ? 'var(--copper-700)' : 'inherit' }}>{argent(l.prixXof)}</span>
                      </div>
                    ))}
                    {g.gainXof > 0 && (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 11.5, paddingTop: 3, borderTop: '1px dashed var(--hairline)' }}>
                        <span className="mnd-muted" style={{ flex: 1, minWidth: 0 }}>
                          {argent(g.carteXof)} au tarif de la Maison, {argent(g.prixXof)} {pourQui(sv)}
                        </span>
                        <b style={{ color: 'var(--copper-700)' }}>{argent(g.gainXof)} offerts</b>
                      </div>
                    )}
                  </div>
                );
              })()}
              {/* LES MAINS. Qui a reellement execute ce geste — un KLOKLO se
                  fait a deux, une reprise rarement a moins, la coiffure souvent
                  par une troisieme. Le maitre assigne repond du rendez-vous ;
                  il ne dit pas qui a travaille, et c'est pourtant lui seul que
                  la commission suivait. Aucune main cochee : on retombe sur lui. */}
              {/* LES MAINS SE REPLIENT (14 août). Neuf fois sur dix c'est le
                  maître au fauteuil qui exécute : une ligne le dit, et les
                  pastilles n'écrasent plus la prestation. Le pli s'ouvre de
                  lui-même dès que des mains sont désignées — on ne cache
                  jamais un choix déjà fait. */}
              {/* ── LA REMISE DE CETTE PRESTATION ────────────────────────
                  « Créer les remises en lignes % ou F. À personnaliser. »
                  (Yéman, 17 août). Un pourcentage OU des francs, sur CE geste
                  seulement — et les deux se cumulent ensuite avec la remise
                  globale du rendez-vous, la ligne d'abord.

                  Le bloc reste replié tant que rien n'est posé : neuf lignes
                  sur dix se vendent au prix annoncé, et deux champs par
                  prestation rempliraient l'écran d'un cas rare. */}
              {!sansPrix && (() => {
                /* LE RITUEL SÓWÀ™ (4 novembre 2026) : la remise de ligne ne
                   s'ouvre pas sur lui, et l'écran le dit d'une phrase. */
                if (gesteSansRemise(sv)) {
                  return (
                    <div style={{ marginTop: 9, paddingTop: 9, borderTop: '1px solid var(--hairline)' }}>
                      <span className="mnd-muted" style={{ fontSize: 11.5 }}>{ditLeGesteSansRemise(sv.name)}</span>
                    </div>
                  );
                }
                const pos = serviceIds.indexOf(sv.id);
                /* La main lit SES remises ; celle du mercredi se dit à part. */
                const r = remisesALaMain[pos] ?? {};
                const posee = (r.pct ?? 0) > 0 || (r.xof ?? 0) > 0;
                const parLeMercredi = !posee && !!poseDuMercredi?.remisesLignes[pos];
                const ouverte = posee || remisesOuvertes.includes(sv.id);
                /* LE PRIX D'ORIGINE DE LA REMISE = le prix RÉEL de la ligne pour
                   cette cliente (`prixPlein` : personnalisé/calibre/longueur), le
                   même que le total applique. `svcPriceForAppt` donnait le prix
                   CATALOGUE de base — d'où « au lieu de 20 000 » sous une ligne à
                   30 000. Le montant facturé était déjà juste ; seul l'affichage
                   mentait. */
                const plein = prixPlein(sv);
                const net = Math.max(0, Math.round(plein * (1 - (r.pct ?? 0) / 100)) - (r.xof ?? 0));
                const poser = (patch: { pct?: number; xof?: number }) => setRemisesL((prev) => {
                  const n = serviceIds.map((_, k) => prev[k] ?? null);
                  n[pos] = { ...(n[pos] ?? {}), ...patch };
                  return n;
                });
                return (
                  <div style={{ marginTop: 9, paddingTop: 9, borderTop: '1px solid var(--hairline)' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                      <span className="mnd-muted" style={{ fontSize: 11.5 }}>
                        {posee
                          ? <>Remise · <b style={{ color: 'var(--copper-700)', fontWeight: 600 }}>{argent(net)}</b> au lieu de {argent(plein)}</>
                          : parLeMercredi && offreDuMercredi
                            ? <>{offreDuMercredi.title} · <b style={{ color: 'var(--copper-700)', fontWeight: 600 }}>−{offreDuMercredi.discountPct ?? 0} %</b>{jugeDuJour?.aPlaces ? ', avec la place' : `, code ${offreDuMercredi.code}`}</>
                            : 'Au prix annoncé'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRemisesOuvertes((prev) => (prev.includes(sv.id) ? prev.filter((x) => x !== sv.id) : [...prev, sv.id]))}
                        style={{
                          marginLeft: 'auto', cursor: 'pointer', background: 'none', border: 'none', padding: 0,
                          font: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)',
                        }}
                      >
                        {ouverte ? 'Replier' : 'Remiser cette prestation'}
                      </button>
                    </div>
                    {ouverte && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                        {/* 25 % rejoint les taux de la Maison — 5 septembre
                            2026, demande de Yéman. Le geste se posait à la main
                            dans la case en francs, et une remise calculée de
                            tête se relit mal sur une pièce. */}
                        {tauxPermis(estDirection).map((v) => (
                          <button
                            key={v}
                            type="button"
                            className={`mnd-btn mnd-btn--sm ${(r.pct ?? 0) === v ? 'mnd-btn--copper' : 'mnd-btn--ghost'}`}
                            style={{ flex: 'none' }}
                            onClick={() => poser({ pct: (r.pct ?? 0) === v ? 0 : v })}
                          >
                            −{v}%
                          </button>
                        ))}
                        <input
                          className="mnd-input"
                          inputMode="numeric"
                          placeholder="0"
                          value={r.xof ? String(r.xof) : ''}
                          onChange={(e) => poser({ xof: Math.max(0, Math.round(Number(e.target.value.replace(/[^\d]/g, '')) || 0)) })}
                          style={{ width: 96, textAlign: 'right' }}
                          aria-label="Remise en francs sur cette prestation"
                        />
                        <span className="mnd-muted" style={{ fontSize: 11.5 }}>F · après le %</span>
                        {posee && (
                          <button
                            type="button"
                            className="mnd-btn mnd-btn--ghost mnd-btn--sm"
                            style={{ flex: 'none' }}
                            onClick={() => poser({ pct: 0, xof: 0 })}
                          >
                            Retirer
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              {ordonneEquipe(equipe.filter((m) => m.branchId === branch.id && m.auFauteuil && (!m.archiveeLe || m.archiveeLe > date))).length > 0 && (() => {
                const pos = serviceIds.indexOf(sv.id);
                const desMains = mainsDe(pos);
                const ouvert = desMains.length > 0 || mainsOuvertes.includes(sv.id);
                const equipeAuFauteuil = ordonneEquipe(equipe.filter((m) => m.branchId === branch.id && m.auFauteuil && (!m.archiveeLe || m.archiveeLe > date)));
                return (
                  <div style={{ marginTop: 9, paddingTop: 9, borderTop: '1px solid var(--hairline)' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                      <span className="mnd-muted" style={{ fontSize: 11.5 }}>
                        {desMains.length > 0
                          ? `Exécuté par ${desMains.length} main${desMains.length > 1 ? 's' : ''}`
                          : <>Exécuté par <b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{master || 'le maître assigné'}</b>, au fauteuil</>}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMainsOuvertes((prev) => (prev.includes(sv.id) ? prev.filter((x) => x !== sv.id) : [...prev, sv.id]))}
                        style={{
                          marginLeft: 'auto', cursor: 'pointer', background: 'none', border: 'none', padding: 0,
                          font: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)',
                        }}
                      >
                        {ouvert ? 'Replier' : 'Plusieurs mains ?'}
                      </button>
                    </div>
                    {ouvert && (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap', marginTop: 8 }}>
                        {equipeAuFauteuil.map((m) => (
                          <ChipChoix key={m.id} actif={desMains.includes(m.id)} petit onClick={() => basculeMain(pos, m.id)}>
                            {m.name}
                          </ChipChoix>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              </div>
            ))}
            {/* ══ LE CHOIX D'UNE PRESTATION, EN UN SEUL CHAMP — 8 sept. 2026
                « Écrire les premières lettres et avoir la liste qui se déroule
                immédiatement en bas » (Yéman). Même motif que la recherche
                d'une cliente plus haut : un champ, un menu qui suit la frappe,
                un clic qui pose. Champ vide, le menu montre tout — À la une en
                tête, puis les ateliers dans leur ordre, mondes séparés.
                Relu au code-review du jour : Échap ne referme QUE le menu (la
                modale écoute la même touche à la fenêtre), Entrée ne pose que
                le visible et surligné, le double-clic ne pose jamais deux
                lignes. */}
            {/* ══ LA RÈGLE SE NOMME — 11 septembre 2026 ══════════════════
                Le catalogue rétrécissait SANS UN MOT, et c'était la vraie
                faute : on ne pouvait pas deviner qu'une date de naissance en
                était la cause. R. porte 358 locks, calibre Nano, et ne voyait
                que la section enfants parce que sa fiche la disait née en
                2015. Ici l'âge s'écrit, donc l'erreur se voit, et la garde se
                lève d'un clic. */}
            {verdictKids === 'oui' && misesDeCote > 0 && (
              <div
                style={{
                  display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap',
                  padding: '10px 12px', marginBottom: 8, borderRadius: 3,
                  border: '1px solid var(--copper-300)', background: 'var(--copper-50)',
                }}
              >
                <span style={{ fontSize: 12.5, color: 'var(--ink)', flex: 1, minWidth: 200 }}>
                  {toutLeCatalogue ? (
                    <>Toute la Maison est ouverte. {teteDuRdv?.name.split(' ')[0]} est lue MND Kids
                      {ageDuRdv !== undefined ? `, ${ageDuRdv} an${ageDuRdv > 1 ? 's' : ''}` : ''} :
                      vérifiez que le rituel choisi lui convient.</>
                  ) : (
                    <>Menu réduit à MND Kids : {teteDuRdv?.name.split(' ')[0]} est lue
                      {ageDuRdv !== undefined ? ` ${ageDuRdv} an${ageDuRdv > 1 ? 's' : ''}` : ' mineure'}
                      {teteDuRdv?.birthday ? `, née le ${frJourAn(teteDuRdv.birthday)}` : ''}.
                      {' '}{misesDeCote} autre{misesDeCote > 1 ? 's' : ''} prestation{misesDeCote > 1 ? 's' : ''} de côté.
                      {' '}Si la date est fausse, corrigez-la sur sa fiche : le tarif enfant s’arrête à {AGE_MND_KIDS} ans.</>
                  )}
                </span>
                <button
                  type="button"
                  className="trv-minibtn"
                  onClick={() => setToutLeCatalogue((v) => !v)}
                >
                  {toutLeCatalogue ? 'Revenir à MND Kids' : 'Voir tout le catalogue'}
                </button>
              </div>
            )}
            {/* LE CHEVEU LIBRE SE NOMME AUSSI (7 décembre 2026) : l'Atelier des
                locks est de côté, et la porte s'ouvre d'un clic. */}
            {verdictCheveuDuRdv === 'libre' && misesDeCoteCheveu > 0 && (
              <div
                style={{
                  display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap',
                  padding: '10px 12px', marginBottom: 8, borderRadius: 3,
                  border: '1px solid var(--copper-300)', background: 'var(--copper-50)',
                }}
              >
                <span style={{ fontSize: 12.5, color: 'var(--ink)', flex: 1, minWidth: 200 }}>
                  {toutLeCatalogue ? (
                    <>Toute la Maison est ouverte. {teteDuRdv?.name.split(' ')[0]} est lue cheveu libre, sans locks :
                      vérifiez que le rituel choisi lui convient.</>
                  ) : (
                    <>Menu du cheveu libre : {teteDuRdv?.name.split(' ')[0]} ne porte pas de locks, l’Atelier se tait.
                      {' '}{misesDeCoteCheveu} prestation{misesDeCoteCheveu > 1 ? 's' : ''} de locks de côté.
                      {' '}Si c’est faux, dites-le ici : Tête à locks.</>
                  )}
                </span>
                <button
                  type="button"
                  className="trv-minibtn"
                  onClick={() => setToutLeCatalogue((v) => !v)}
                >
                  {toutLeCatalogue ? 'Revenir au cheveu libre' : 'Voir tout le catalogue'}
                </button>
              </div>
            )}
            {/* ══ LA LIGNE EXCEPTIONNELLE — 27 décembre 2026 (Yéman : « Rajoute-moi
                une ligne exceptionnelle sur le RDV avec le prix que je définis »).
                Un libellé et un prix, hors catalogue ; elle entre dans le prix du
                rituel, sur sa pièce et au ticket de la Caisse (`lignesLibres`).
                Ni remise de ligne, ni main, ni durée. Cachée quand les prix le sont. */}
            {!sansPrix && lignesLibres.map((l, i) => (
              <div key={`libre-${i}`} className="mnd-bande" data-ligne-libre={i} style={{ padding: '11px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  className="mnd-input"
                  value={l.libelle}
                  placeholder="Ligne exceptionnelle : son libellé"
                  aria-label={`Libellé de la ligne exceptionnelle ${i + 1}`}
                  style={{ flex: 1, minWidth: 0 }}
                  onChange={(e) => setLignesLibres((prev) => prev.map((x, k) => (k === i ? { ...x, libelle: e.target.value } : x)))}
                />
                <input
                  className="mnd-input"
                  type="number"
                  min={0}
                  value={l.prixXof}
                  aria-label={`Prix de la ligne exceptionnelle ${i + 1}`}
                  title="Le prix que vous définissez, en francs"
                  style={{ width: 118, textAlign: 'right', padding: '5px 8px', fontSize: 13 }}
                  onChange={(e) => setLignesLibres((prev) => prev.map((x, k) => (k === i ? { ...x, prixXof: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x)))}
                />
                <button
                  type="button"
                  onClick={() => setLignesLibres((prev) => prev.filter((_, k) => k !== i))}
                  aria-label="Retirer la ligne exceptionnelle"
                  style={{ cursor: 'pointer', background: 'none', border: 'none', color: 'var(--ink-soft)', fontSize: 13 }}
                >
                  ✕
                </button>
              </div>
            ))}
            <div
              className="trc-clientpick trc-svmenu"
              ref={svWrapRef}
              onKeyDown={(e) => {
                /* Sur le CONTENEUR : la touche vaut aussi depuis un bouton du
                   menu, et stopPropagation retient la fenêtre — sans lui,
                   Échap fermait TOUTE la modale et sa saisie avec. */
                if (e.key === 'Escape' && svOuvert) {
                  e.stopPropagation();
                  setSvOuvert(false);
                  setChercheSv('');
                }
              }}
            >
              <input
                ref={svInputRef}
                className="mnd-input"
                style={{ borderStyle: 'dashed', color: 'var(--copper-600)' }}
                value={chercheSv}
                aria-expanded={svOuvert}
                placeholder="+ Ajouter une prestation…"
                onFocus={() => setSvOuvert(true)}
                onClick={() => setSvOuvert(true)}
                onChange={(e) => { setChercheSv(e.target.value); setSvOuvert(true); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    /* Menu fermé, Entrée ROUVRE au lieu de poser une ligne
                       que personne ne voit. */
                    if (!svOuvert) setSvOuvert(true);
                    else if (premiereReponse) poserSv(premiereReponse.id);
                  }
                }}
              />
              {svOuvert && (
                <div className="trc-clientpick__menu" ref={svMenuRef}>
                  {(() => {
                    /* UNE SEULE ÉCRITURE DE LA LIGNE — trois sections la
                       partagent, et la cible d'Entrée se surligne ici même. */
                    const ligneSv = (sv: Service, suffixe = '', cle = sv.id) => (
                      <button
                        type="button"
                        key={cle}
                        className={`trc-clientpick__opt${chercheActive && premiereReponse?.id === sv.id ? ' trc-clientpick__opt--vise' : ''}`}
                        onClick={() => poserSv(sv.id)}
                      >
                        <span className="trc-clientpick__n">{nomDuSoinDit(sv)}</span>
                        <span className="trc-clientpick__m">{priceModeOf(sv) === 'devis' ? 'sur devis' : argent(personalPriceXof(sv, pricing, services, produitsGamme))}{suffixe}</span>
                      </button>
                    );
                    return (
                      <>
                        {uneVisibles.length > 0 && (
                          <>
                            <div className="trc-svpick__grp">★ À la une · les plus posées</div>
                            {uneVisibles.map(({ sv, n }) => ligneSv(sv, ` · ${n}×`, `une-${sv.id}`))}
                          </>
                        )}
                        {parAtelierVus.map((g, gi) => {
                          /* LES MONDES SE DISENT (12 août), comme dans
                             l'ancien sélecteur : « où s'arrête l'Atelier ? »
                             se lit dans la liste même. */
                          const monde = mondeDeCat(g.cat, cats);
                          const prec = gi > 0 ? mondeDeCat(parAtelierVus[gi - 1].cat, cats) : null;
                          return (
                            <Fragment key={g.cat.id}>
                              {(gi === 0 || monde !== prec) && (
                                <div className="trc-svpick__monde">━━ {mondeLabel(monde)} ━━</div>
                              )}
                              <div className="trc-svpick__grp">{g.cat.fon} · {g.cat.label}</div>
                              {g.list.map((sv) => ligneSv(sv))}
                            </Fragment>
                          );
                        })}
                        {horsAtelierVus.length > 0 && (
                          <>
                            <div className="trc-svpick__grp">Autres</div>
                            {horsAtelierVus.map((sv) => ligneSv(sv))}
                          </>
                        )}
                        {menuVide && (
                          <div className="trc-clientpick__empty">
                            {chercheActive
                              ? `Aucune prestation ne répond à « ${chercheSv.trim()} ». Videz la barre pour revoir tout le catalogue.`
                              : 'Rien à proposer ici : tout le catalogue proposable est déjà posé sur ce rituel.'}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
            {!sansPrix && (
              <button
                type="button"
                className="mnd-btn mnd-btn--ghost mnd-btn--sm"
                data-ligne-libre-ajout
                style={{ alignSelf: 'flex-start' }}
                onClick={ajouteUneLigneLibre}
              >
                + Ligne exceptionnelle
              </button>
            )}
          </div>
          {/* LES CHAMPS DE SAISIE AUSSI. Masquer les montants FORMATÉS ne suffisait
              pas : le montant du rituel et les remises sont des nombres bruts,
              qui passaient au travers. Un écran censé ne montrer aucun prix en
              montrait trois. */}
          {needsAmount && !seulPrixLibre && !effCovered && !sansPrix && (
            <Field label="Montant du rituel (F CFA)">
              <input
                className="mnd-input"
                type="number"
                min={0}
                value={amountStr}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={grossLibre > 0 ? String(grossLibre) : '—'}
                style={{ width: 180, textAlign: 'right' }}
                aria-label="Montant convenu du rituel"
              />
              <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.5 }}>
                Montant convenu pour {libres.length > 1 ? 'les prestations à prix libre' : 'la prestation à prix libre'}.
                {grossFixe > 0 ? ` Il s’ajoute aux ${argent(grossFixe)} des prestations à prix fixe.` : ''}
                {grossLibre > 0 ? ` À défaut, ${argent(grossLibre)} (prix de départ${rdvPersonalized ? ' personnalisé' : ''}) sera retenu.` : ''}
              </div>
            </Field>
          )}
          {/* ELLE NE PARAÎT QUE LORSQUE LA DURÉE CHANGE. Sur une tête Medium, ou
              sur une prestation qui ne suit pas le modèle, rien ne s'affiche : un
              écran qui commente ce qu'il n'a pas modifié fatigue pour rien.

              SANS CETTE PHRASE, L'ALLONGEMENT PASSE POUR UN BOGUE : on lit 1 h au
              catalogue, 1 h 55 au calendrier, on corrige à la main, et le réglage
              ne sert plus à rien. */}
          {chosen.length > 0 && (
            <div className="trc-rdv-duree">
              <div className="trc-rdv-duree__t">
                <b>{fmtDureeCourte(dureeRetenue)}</b>, de {time} à {String(Math.floor(finDuRdv / 60)).padStart(2, '0')}:{String(finDuRdv % 60).padStart(2, '0')}
              </div>
              {dureeCalculee !== dureeCatalogue && !dureeMain && pricing.band && (
                <div className="trc-rdv-duree__d">
                  La fiche annonce {fmtDureeCourte(dureeCatalogue)} ; sa tête est
                  {' '}<b>calibre {pricing.band.name ?? bandLabel(pricing.band, bands)}</b>,
                  et le barème des prestations y pose ×{pricing.band.durCoef}.
                </div>
              )}
              <div className="trc-rdv-duree__main">
                <span>À la main</span>
                <input
                  className="mnd-input"
                  inputMode="numeric"
                  placeholder={String(dureeCalculee || 60)}
                  value={dureeMain}
                  onChange={(e) => setDureeMain(e.target.value.replace(/[^0-9]/g, ''))}
                />
                <span>min</span>
                {dureeMain && (
                  <button className="tre-link-btn" onClick={() => setDureeMain('')}>revenir au calcul</button>
                )}
              </div>
            </div>
          )}
          {/* LA LONGUEUR TRAVAILLÉE — elle commande le prix et la durée des
              prestations qui s'y facturent, et se fige sur le rendez-vous. Elle ne
              paraît que si une prestation choisie la lit : ailleurs, un sélecteur
              qui ne commande rien n'est qu'une case de plus à remplir. */}
          {longueurPertinente && (
            <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '11px 13px' }}>
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--copper-700)', marginBottom: 8 }}>
                Longueur travaillée
              </div>
              {/* LE CHOIX DOIT SE VOIR. Ces pastilles portaient `trv-palier-chip`,
                  une classe qui vit dans `vente.css` — jamais chargée sur le
                  Carnet, qui n'a que `clients.css`. Les trois boutons restaient
                  donc bruts et « actif » ne peignait rien : on choisissait une
                  longueur sans jamais savoir laquelle était retenue, alors qu'elle
                  commande le prix. Le style est ici, avec le composant : une
                  modale partagée par quatre écrans ne peut pas dépendre de la
                  feuille d'un domaine. */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {LONGUEURS.map((l) => (
                  <ChipChoix
                    key={l.id}
                    actif={longueur === l.id}
                    title={l.hint}
                    onClick={() => setLongueur(l.id)}
                  >
                    {l.label}
                  </ChipChoix>
                ))}
              </div>
              {/* CE QUE LA LONGUEUR CHOISIE COÛTE, en clair — c'est la seule raison
                  pour laquelle on la demande. */}
              <div style={{ fontSize: 11.5, color: 'var(--copper-700)', marginTop: 9, lineHeight: 1.55 }}>
                <b style={{ fontWeight: 600 }}>{LONGUEURS.find((l) => l.id === longueur)?.label}</b>
                {' — '}
                {chosen.filter(suitLongueur).map((sv) => `${nomDuSoinDit(sv)} · ${argent(personalPriceXof(sv, pricing, services, produitsGamme))}`).join(' · ')}
              </div>
            </div>
          )}
          {/* LA DERNIÈRE REPRISE DE RACINES — 23 décembre 2026. Même question
              qu'au site, à Ma Couronne et chez Opale ; « plus de 8 semaines »
              ajoute d'elle-même la ligne « Repousse de plus de 8 semaines » du
              catalogue. Pas sur une séance incluse ni sur un rendez-vous figé :
              la ligne, si elle y est, se lit dans les prestations. */}
          {/* LE DERNIER LAVAGE ET LES RÉSIDUS — 23 décembre 2026. Même question
              qu'au site ; plus de 6 semaines ou des résidus : le détox se
              PROPOSE, d'un toucher, et ne s'impose pas. */}
          {avecUnLavage && !estSuite && !rdvFige && (
            <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '11px 13px' }}>
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--copper-700)', marginBottom: 8 }}>
                Dernier lavage
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {CHOIX_DU_LAVAGE.map(([v, lib]) => (
                  <ChipChoix key={v} actif={depuisQuand.lavage === v} petit onClick={() => disLeDernierLavage(v)}>
                    {lib}
                  </ChipChoix>
                ))}
              </div>
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--copper-700)', margin: '11px 0 8px' }}>
                Des résidus dans ses locks ?
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {CHOIX_DES_RESIDUS.map(([v, lib]) => (
                  <ChipChoix key={v} actif={depuisQuand.residus === v} petit onClick={() => disLesResidus(v)}>
                    {lib}
                  </ChipChoix>
                ))}
              </div>
              {conseilleLeDetox && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 10, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--copper-700)', lineHeight: 1.55 }}>
                  <span>
                    {depuisQuand.residus === 'oui' ? 'Des résidus : ' : `Plus de ${SEMAINES_AVANT_LE_DETOX} semaines sans lavage : `}
                    {detoxPris ? 'le détox est dans ses prestations.' : leDetox ? 'un détox d’abord, si elle le souhaite.' : 'aucun détox au catalogue, la Maison le proposera au fauteuil.'}
                  </span>
                  {leDetox && (
                    <ChipChoix actif={detoxPris} petit onClick={basculeLeDetox} title={detoxPris ? 'Retirer le détox' : 'Ajouter le détox aux prestations'}>
                      {detoxPris ? `${nomDuSoinDit(leDetox)} · retirer` : `${nomDuSoinDit(leDetox)} · ${argent(personalPriceXof(leDetox, pricing, services, produitsGamme))}`}
                    </ChipChoix>
                  )}
                </div>
              )}
            </div>
          )}
          {avecUneReprise && !estSuite && !rdvFige && (() => {
            const repousse = byId.get(SUPPLEMENT_REPRISE_ID);
            const dit = derniereReprise === 'plus-de-8'
              ? (repousse
                ? `Repousse de plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines · ${argent(personalPriceXof(repousse, pricing, services, produitsGamme))} de plus sur la reprise, en ligne du rendez-vous.`
                : `La ligne « Repousse de plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines » manque au catalogue : la reprise reste à son prix.`)
              : derniereReprise
                ? 'La reprise reste à son prix.'
                : `Plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines : la ligne « Repousse de plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines » s’ajoute d’elle-même.`;
            return (
              <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '11px 13px' }}>
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--copper-700)', marginBottom: 8 }}>
                  Dernière reprise de racines
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {CHOIX_DE_LA_REPRISE.map(([v, lib]) => (
                    <ChipChoix key={v} actif={derniereReprise === v} petit onClick={() => disLaDerniereReprise(v)}>
                      {lib}
                    </ChipChoix>
                  ))}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--copper-700)', marginTop: 9, lineHeight: 1.55 }}>{dit}</div>
              </div>
            );
          })()}
          {/* ══ ELLE EST ABONNÉE, ET RIEN NE LE DIT — 1er septembre 2026 ═════
              « Comment j'utilise un rituel en abonnement ? J'ai pris un RDV qui
              n'a pas montré que les services sortent d'un abonnement » (Yéman).

              LA COUVERTURE MARCHAIT, MAIS ELLE SE TAISAIT. Le bloc cuivre ne
              paraît que si l'une des prestations choisies est DANS sa formule.
              Quand aucune ne l'est, l'écran ne disait rien du tout : on voyait
              « ★ Abonnée » en haut, un prix plein en bas, et rien entre les deux
              pour expliquer pourquoi.

              ON DIT CE QUE PORTE SA FORMULE. C'est la seule information qui
              permette de comprendre en un regard : soit on s'est trompé de
              prestation, soit celle-ci n'a jamais été incluse, et dans les deux
              cas on sait quoi faire. */}
          {membership && membershipPlan && coverageRows.length === 0 && chosen.length > 0 && (() => {
            const inclus = inclusVendus(membership, membershipPlan)
              .map((i) => services.find((sv) => sv.id === i.serviceId)?.name)
              .filter(Boolean) as string[];
            /* ══ DIRE OÙ SE CORRIGE L'ERREUR — 1er septembre 2026 ══════════
               « La Juste Cadence inclut Le Souffle et non L'Ancrage, et voici le
               message que j'obtiens sur le compte de Mme Grimaud » (Yéman).

               LA NOTE DISAIT « SA FORMULE PORTE », ET C'ÉTAIT AMBIGU. Ce qui est
               listé vient de `inclusVendus` : le contenu AJUSTÉ À LA VENTE s'il
               existe, sinon celui de la formule. Les deux se corrigent à des
               endroits différents, et se tromper d'endroit fait perdre une
               journée : retoucher la formule ne change RIEN pour une abonnée
               dont le contenu a été figé le jour de sa vente. */
            const surMesure = (membership.inclusPropres?.length ?? 0) > 0;
            return (
              <div className="tre-inline-note">
                <span className="mark">!</span>
                <span>
                  {membershipPlan.name} <b>ne couvre pas</b> {chosen.length > 1 ? 'ces prestations' : 'cette prestation'}.
                  {inclus.length > 0
                    ? <>
                      {surMesure
                        ? <> Son contenu a été <b>ajusté à la vente</b> et porte : </>
                        : <> Sa formule porte : </>}
                      <b>{inclus.join(', ')}</b>.
                      <span style={{ display: 'block', marginTop: 3, opacity: .85 }}>
                        {surMesure
                          ? 'À corriger sur SA fiche d’abonnée, Abonnements → Modifier : retoucher la formule ne changerait rien pour elle.'
                          : 'À corriger sur la formule, Abonnements → Les formules.'}
                      </span>
                    </>
                    : <> Elle ne porte aucune prestation incluse, ce rituel se règle donc au comptoir.</>}
                </span>
              </div>
            );
          })()}

          {(() => {
            /* ══ LE REGARD DÉDUIT SOUS 30 JOURS — 10 octobre 2026 ══════════
               KÒKÒ™ Origine de la création, KÒKÒ™ Accueil de la restauration,
               KÒKÒ™ Conseil de la création Kids : proposé ici, posé d'un geste,
               en remise sur la ligne de l'acte. */
            if (appt?.regardDeduit) {
              return (
                <div className="tre-inline-note"><span className="mark">✓</span>
                  <span>Le Regard est déduit de cet acte : −{fmtMoney(appt.regardDeduit.xof, currency)}.</span>
                </div>
              );
            }
            if (!clientId) return null;
            const regard = regardADeduire({
              rdv: { id: appt?.id, clientId, date, serviceIds },
              rdvs: appointmentsStore.get(),
              estCreation: (id) => { const sv = byId.get(id); return !!sv && fondeLaCouronne(sv); },
              payeXof: (a) => apptPaidXof(a as Appointment),
              prixDuRegard: (id) => byId.get(id)?.priceXof ?? 0,
            });
            if (!regard) return null;
            const nom = nomCourtDuSoinDit(byId.get(regard.regardServiceId)) || 'Le Regard';
            if (deduction) {
              return (
                <div className="tre-inline-note"><span className="mark">✓</span>
                  <span>{nom} du {frShortAn(regard.date)} déduit : −{fmtMoney(regard.xof, currency)} sur la ligne de l’acte, à l’enregistrement.</span>
                </div>
              );
            }
            return (
              <div className="tre-inline-note"><span className="mark">!</span>
                <span>
                  {nom} du {frShortAn(regard.date)}, réglé, se déduit de cet acte (sous 30 jours) : −{fmtMoney(regard.xof, currency)}.{' '}
                  <button type="button" className="trc-c360-linkbtn" onClick={() => {
                    setRemisesL((prev) => {
                      const l = serviceIds.map((_, k) => prev[k] ?? null);
                      l[regard.index] = remiseAvecLeRegard(l[regard.index], regard.xof);
                      return l;
                    });
                    setDeduction(regard);
                  }}>Déduire</button>
                </span>
              </div>
            );
          })()}

          {coverageRows.length > 0 && (
            <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '11px 13px' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: canCover ? 'pointer' : 'default' }}>
                <input
                  type="checkbox"
                  checked={effCovered}
                  disabled={!canCover}
                  onChange={(e) => {
                    const coche = e.target.checked;
                    /* DÉCOCHER UNE SÉANCE DÉJÀ COUVERTE EST UN GESTE SENSIBLE
                       (20 octobre 2026) : la séance revient à la formule et le
                       tarif de sa tête revient. Le motif est obligatoire ; il
                       reste au Trône, Ma Couronne dit le fait à la cliente. */
                    if (!coche && appt?.coveredBySub) {
                      void demandeUnTexte({
                        quoi: 'Couverture de la formule',
                        titre: 'Décocher la couverture ?',
                        dit: 'La séance revient à la formule et se règle au tarif de sa tête. Ma Couronne le dit à la cliente ; aucun WhatsApp ne part. Le motif reste au Trône.',
                        etiquette: 'Motif, obligatoire',
                        gabarit: 'Par exemple : elle garde ses séances pour la fin de l’année',
                        accepter: 'Décocher la couverture',
                        refuser: 'Garder la couverture',
                      }).then((m) => { if (m) { setMotifRetrait(m); setCovered(false); } });
                      return;
                    }
                    setCovered(coche);
                  }}
                  style={{ marginTop: 2, flex: 'none' }}
                />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--copper-700)' }}>
                    Inclus dans l’abonnement, ne rien facturer
                  </span>
                  {pauseDeLaLune && (
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--copper-700)', marginTop: 3, lineHeight: 1.5 }}>
                      La lune n’est pas réglée : la formule est en pause, sans dette. Elle reprend dès le règlement de la lune.
                    </span>
                  )}
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--ink-soft)', marginTop: 3, lineHeight: 1.5 }}>
                    {coverageRows.map((r) => {
                      const label = r.remaining === null
                        ? 'illimité'
                        : (r.remaining ?? 0) > 0
                          ? (membershipPlan?.mode === 'pack' ? `reste ${r.remaining}` : `reste ${r.remaining} cette lune`)
                          : 'allocation épuisée';
                      return `${nomDuSoinDit(r.sv)} · ${label}`;
                    }).join(' — ')}
                  </span>
                  {!canCover && (
                    <span style={{ display: 'block', fontSize: 11, color: '#8f3b30', marginTop: 3 }}>
                      {membershipPlan?.mode === 'pack' ? 'Plus de séance disponible sur ce paquet' : 'Plus de séance disponible cette lune'}, le rituel sera facturé normalement.
                    </span>
                  )}
                  {/* LE PRIX DE CE QUI SORT DE LA FORMULE, ANNONCÉ. Cocher la case
                      met le rituel ENTIER à zéro : sans cette ligne, la prestation
                      non incluse part offerte, sans remise et sans trace. */}
                  {horsFormule.length > 0 && (
                    <span style={{ display: 'block', fontSize: 11, color: '#8f3b30', marginTop: 5, lineHeight: 1.5 }}>
                      <b>{horsFormule.map(nomDuSoinDit).join(', ')}</b>{' '}
                      {horsFormule.length > 1 ? 'ne sont pas dans sa formule' : 'n’est pas dans sa formule'}.
                      {effCovered
                        ? <> En cochant, {horsFormule.length > 1 ? 'elles partent offertes' : 'elle part offerte'} : le rituel entier passe à 0 F.</>
                        : <> {horsFormule.length > 1 ? 'Elles se règlent' : 'Elle se règle'} au comptoir.</>}
                    </span>
                  )}
                </span>
              </label>
            </div>
          )}
          {typeof frozenXof === 'number' && servicesChanged && !needsAmount && (
            <div style={{ fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              Vous avez modifié les prestations : enregistrer recalculera ce rituel au tarif du jour
              ({argent(grossBase + arrondiDuCode)}), l’ancien prix de {argent(frozenXof)} sera abandonné.
            </div>
          )}
        </VoletRdv>

        <VoletRdv ouvert={rang === 'quand'} titre="Le jour, l’heure, le maître">
          {rdvClient && reprise?.iso && !appt && (
            <p className="trc-rdv3__note trc-rdv3__note--cuivre">
              Elle revient d’habitude vers le {jourDit(reprise.iso)}{maitreHabituel ? `, avec ${maitreHabituel}` : ''}.
              {!semaine.some((j) => j.iso === reprise.iso) && (
                <>
                  {' '}
                  <button type="button" className="tre-link-btn" onClick={() => { setDebutChoisi(debutDeLaSemaine(reprise.iso, aujourdhui, false)); setJourVu(reprise.iso); }}>
                    Voir ce jour
                  </button>
                </>
              )}
            </p>
          )}
          {chosen.length === 0 ? (
            <p className="trc-rdv3__note">
              Les places s’ouvrent dès que les prestations sont choisies : elles dépendent de la durée de sa tête.
            </p>
          ) : (
            <div>
              {/* ALLER À ET LE FIL — 14 novembre 2026, maquette « Dans trois
                  semaines » : « dans 3 semaines », « +3 sem », sa date en
                  cuivre ; les seize semaines d'un regard. La semaine s'ouvre
                  toujours sur aujourd'hui (24 octobre). */}
              <div className="trc-rdv3__saut">
                <BarreDeSaut
                  id="rdv-aller-a"
                  aujourdhui={aujourdhui}
                  choisi={jourDuJour?.iso ?? null}
                  saDate={!appt && reprise?.iso && reprise.iso >= aujourdhui
                    ? { iso: reprise.iso, pourquoi: reprise.jours ? `Son rythme : environ ${Math.round(reprise.jours)} jours entre deux venues.` : 'Son jour de reprise, lu sur sa fiche.' }
                    : null}
                  apresSaVenue={!appt && saDerniereVenue ? { iso: saDerniereVenue, rythmeJours: reprise?.jours ?? null } : null}
                  onSaut={(iso) => { setDebutChoisi(debutDeLaSemaine(iso, aujourdhui, !!appt)); setJourVu(iso); }}
                />
                <FilDesSemaines
                  semaines={filDuRdv}
                  choisie={lundiDuFil(debutSemaine)}
                  aujourdhui={aujourdhui}
                  onChoisir={(lundi) => {
                    const debut = debutDeLaSemaine(lundi, aujourdhui, !!appt);
                    setDebutChoisi(debut);
                    setJourVu(septJours(debut).map(placesDe).find((j) => j.heures.length > 0)?.iso ?? debut);
                  }}
                />
              </div>
              <div className="trc-rdv3__semaine-tete">
                <span>
                  Semaine du {jourDit(debutSemaine)} · <span className="tr-distance">{distanceDeLaSemaine(debutSemaine, aujourdhui)}</span>
                  {' · '}places pour {fmtDureeCourte(dureeRetenue)}
                  {sieges > 0 ? `, ${sieges} fauteuil${sieges > 1 ? 's' : ''}` : ''}
                </span>
                <span className="trc-rdv3__nav">
                  <button type="button" disabled={!appt && debutSemaine <= aujourdhui} onClick={() => setDebutChoisi(ajouteJours(debutSemaine, -7))}>‹ Précédente</button>
                  {lundiDuFil(debutSemaine) !== lundiDuFil(aujourdhui) && (
                    <button type="button" onClick={() => { setDebutChoisi(debutDeLaSemaine(aujourdhui, aujourdhui, !!appt)); setJourVu(aujourdhui); }}>Aujourd’hui</button>
                  )}
                  <button type="button" onClick={() => setDebutChoisi(ajouteJours(debutSemaine, 7))}>Suivante ›</button>
                </span>
              </div>
              <div className="trc-rdv3__semaine">
                {semaine.map((j) => {
                  const n = j.heures.length;
                  const on = jourDuJour?.iso === j.iso;
                  const sonJour = reprise?.iso === j.iso;
                  return (
                    <button
                      key={j.iso}
                      type="button"
                      className={`trc-rdv3__jour${on ? ' is-on' : ''}${sonJour ? ' is-reprise' : ''}`}
                      disabled={j.passe && !appt}
                      aria-pressed={on}
                      onClick={() => setJourVu(j.iso)}
                    >
                      <small>{new Date(`${j.iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' })}</small>
                      <b>{Number(j.iso.slice(8, 10))}</b>
                      <small>{j.ferme ? 'fermé' : j.passe ? 'passé' : n === 0 ? 'complet' : `${n} place${n > 1 ? 's' : ''}`}</small>
                      {sonJour
                        ? <small className="trc-rdv3__sien">son jour</small>
                        : appt?.date === j.iso ? <small className="trc-rdv3__sien">le sien</small> : null}
                    </button>
                  );
                })}
              </div>
              {jourDuJour && (jourDuJour.heures.length > 0 ? (
                <div className="trc-rdv3__heures" role="group" aria-label={`Les places du ${jourDit(jourDuJour.iso)}`}>
                  {jourDuJour.heures.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className={`trc-rdv3__heure${momentChoisi && date === jourDuJour.iso && time === h ? ' is-on' : ''}`}
                      onClick={() => poseLeMoment(jourDuJour.iso, h)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="trc-rdv3__note" style={{ marginTop: 10 }}>
                  {jourDuJour.ferme
                    ? `La Maison est fermée le ${jourDit(jourDuJour.iso)}. Une heure s’y pose quand même ci-dessous, si elle ouvre exprès.`
                    : jourDuJour.passe
                      ? 'Ce jour est passé.'
                      : `Plus aucune place le ${jourDit(jourDuJour.iso)} pour ${fmtDureeCourte(dureeRetenue)}.`}
                </p>
              ))}
            </div>
          )}
          {/* LA MAIN GARDE LE DERNIER MOT : une autre date, une autre heure,
              hors des places proposées. La raison se dit juste dessous. */}
          <div className="trc-rdv3__autre">
            <span className="trc-rdv3__petit">Ou une autre date, une autre heure</span>
            <div className="trc-rdv3__autre-champs">
              {/* ON TAPE LA DATE, ON NE LA CHERCHE PAS (le calendrier reste
                  offert, replié) : poser un rituel de janvier 2025 en
                  septembre 2026 ne coûte pas vingt clics. */}
              <ChampDeDate
                value={date}
                onChange={(d) => {
                  setDate(d);
                  /* UNE CASE VIDÉE N'EST PAS UN JOUR — 4 novembre 2026 : effacée
                     avant d'être retapée, elle menait la semaine à « NaN », sept
                     cases sous la même clé, et six restaient à l'écran. */
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
                  setJourVu(d);
                  setDebutChoisi(debutDeLaSemaine(d, aujourdhui, !!appt));
                }}
                ariaLabel="Le jour du rituel"
                sens="avant"
                alertePasse
                compact
                joursFermes={joursFermes}
              />
              <Select
                value={momentChoisi ? time : ''}
                onChange={(e) => { if (e.target.value) poseLeMoment(jourDuJour?.iso ?? jourMontre ?? date, e.target.value); }}
                aria-label="L’heure du rituel"
              >
                {!momentChoisi && <option value="">Une heure…</option>}
                {momentChoisi && !TIME_SLOTS.includes(time) && <option value={time}>{time}</option>}
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {raison && (
            <div className={`trc-rdv3__raison${bloque ? ' is-bloque' : ''}`} role={bloque ? 'alert' : undefined}>
              {raison.texte}
              {raison.bloque && !raison.sansPasseDroit && (forcePlein ? (
                <span style={{ display: 'block', marginTop: 6 }}>Posé quand même, hors de la règle des places : la Maison s’organise.</span>
              ) : (
                <span style={{ display: 'block', marginTop: 8 }}>
                  <button type="button" className="mnd-btn mnd-btn--sm mnd-btn--ghost trc-rdv3__forcer" onClick={() => setForcePlein(true)}>
                    Poser quand même à {time}
                  </button>
                </span>
              ))}
            </div>
          )}
          {/* LA BASE A VU LA PLACE PRISE (1er décembre 2026, audit A5). */}
          {laBase.etat.etat === 'prise' && (
            <PlacePriseALaBase texte={laBase.etat.texte} onAutre={() => { laBase.oublie(); ouvreLeVolet('quand'); }} onQuandMeme={laBase.quandMeme} quandMeme={`Poser quand même à ${time}`} />
          )}
          {/* POSÉ APRÈS SON HEURE — 13 septembre 2026 : on le dit avant
              d'enregistrer, pour que le silence de la Maison soit voulu. */}
          {!appt && momentChoisi && momentDuRdv({ date, time }) <= Date.now() && (
            <p className="trc-rdv3__note">
              Ce rendez-vous est posé après son heure : ni confirmation, ni rappel, ni demande d’avis ne
              partiront vers la cliente.
            </p>
          )}
          {/* LE MOMENT SE RÈGLE EN TROIS VENUES (7 novembre 2026) : le choix et les
              trois dates, juste sous le créneau du Moment. */}
          {detailDuMomentIci && detailDuMomentIci.lignes.length > 0 && (
            <DetailDuMoment
              detail={detailDuMomentIci}
              titre={appt && venueDuPlan(appt) ? `Au programme aujourd’hui · venue ${venueDuPlan(appt)!.rang} sur ${venueDuPlan(appt)!.n}` : 'Au programme aujourd’hui'}
              totalXof={appt ? undefined : totalDuMoment}
              replie={!!appt && !venueDuPlan(appt)}
              avecValeurs={false}
            />
          )}
          {leMomentSeul && planDejaOuvert && (
            <p className="trc-rdv3__note" role="status" style={{ marginTop: 10 }}>
              {phraseMomentEnCours(planDejaOuvert)}. Un second Moment ne se programme pas par-dessus.
            </p>
          )}
          {momentAProgrammer && (
            <MomentEnTroisChoix
              mode={reglementDuMoment}
              onMode={setReglementDuMoment}
              total={tiersDuMomentIci ? tiersDuMomentIci.reduce((s, x) => s + x, 0) : totalDuMoment}
              tiers={tiersDuMomentIci}
              n={nVenues}
              propositions={propositionsDesVenues}
              appel={appelDe(rdvClient, undefined)}
              dateDuMoment={date}
              heureDuMoment={time}
              venues={venuesActives}
              memeMoment={venueDEntretien === serviceIds[0]}
              details={detailsDesVenues}
              onVenue={(i, patch) => setVenuesDuMoment((prev) => prev.map((v, k) => (k === i ? { ...(v.date ? v : venuesActives[i] ?? v), ...patch } : v)))}
              entretien={byId.get(venueDEntretien)?.name ?? 'Venue d’entretien'}
              heuresLibres={heuresDeLaVenue}
              raisons={(i) => raisonDeLaVenue(i)?.texte ?? null}
              joursFermes={joursFermes}
            />
          )}
          {/* LE MAÎTRE AU FAUTEUIL, ICI — c'est lui qui exécute le rituel, et
              chaque prestation le nomme juste dessous. Il tenait un champ à
              part en bas de page, à côté du statut : deux choses qui n'ont
              rien à voir. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 9 }}>
            <span className="mnd-muted" style={{ fontSize: 11.5, flex: 'none' }}>Au fauteuil</span>
            <Select
              value={master}
              onChange={(e) => setMaster(e.target.value)}
              style={{ flex: '0 1 220px', minWidth: 0 }}
              aria-label="Maître au fauteuil"
            >
              {maitresDuSelect.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
            {avecUnSinsin && maitresOfferts.length === 1 && (
              <span className="mnd-muted" style={{ fontSize: 11.5 }}>Les SÍNSIN se font chez {MAITRE_DES_SINSIN}.</span>
            )}
            {/* JUSQU'OÙ CETTE MAIN EXÉCUTE, lu sur sa fiche d'équipe. */}
            {(() => {
              const fiche = equipe.find((m) => sameName(m.name, master));
              return fiche?.palier
                ? <span className={`mnd-palier mnd-palier--${RANG_DU_PALIER[fiche.palier]}`} title="Son habilitation">{fiche.palier}</span>
                : null;
            })()}
          </div>
          {/* CHEZ ELLE — 8 décembre 2026 (« Maison MND at your home »). Allumé :
              la prestation de déplacement rejoint le rituel, et l'adresse se
              demande (préremplie par la fiche quand elle en porte une). Le
              maître et la place se choisissent comme d'habitude. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 9, flexWrap: 'wrap' }}>
            <ChipChoix actif={chezElle} onClick={basculeChezElle} petit title={`La Maison vient chez elle · ${NOM_DE_L_OFFRE}`}>
              {`Chez elle · ${NOM_DE_L_OFFRE}`}
            </ChipChoix>
            {chezElle && (
              <Input
                value={adresseDomicile}
                onChange={(e) => setAdresseDomicile(e.target.value)}
                placeholder="Adresse"
                aria-label="Adresse où la Maison vient"
                style={{ flex: '1 1 220px', minWidth: 0 }}
              />
            )}
          </div>
          {chezElle && !deplacementAuCatalogue && (
            <div style={{ marginTop: 8, padding: '9px 12px', borderRadius: 3, fontSize: 12.5, lineHeight: 1.5, border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', background: 'var(--copper-50)', color: 'var(--ink)' }}>
              La prestation de déplacement manque au catalogue : le rendez-vous se note chez elle, sans les frais de déplacement.
            </div>
          )}
          {chezElle && (() => {
            const horsDomicile = chosen.map((sv) => ({ sv, raison: raisonHorsDomicile(sv, cats) })).filter((x) => x.raison);
            return horsDomicile.length > 0 ? (
              <div style={{ marginTop: 8, padding: '9px 12px', borderRadius: 3, fontSize: 12.5, lineHeight: 1.5, border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', background: 'var(--copper-50)', color: 'var(--ink)' }}>
                {horsDomicile.map((x) => `${x.sv.name} : ${x.raison}`).join(' · ')}
              </div>
            ) : null;
          })()}
          {avertHabilitation && (
            <div style={{ marginTop: 8, padding: '9px 12px', borderRadius: 3, fontSize: 12.5, lineHeight: 1.5, border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', background: 'var(--copper-50)', color: 'var(--ink)' }}>
              {avertHabilitation.texte}
            </div>
          )}
          {avertRh.map((t) => (
            <div key={t} style={{ marginTop: 8, padding: '9px 12px', borderRadius: 3, fontSize: 12.5, lineHeight: 1.5, border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', background: 'var(--copper-50)', color: 'var(--ink)' }}>
              {t}
            </div>
          ))}
        </VoletRdv>

        {/* SON REPAS (21 décembre 2026) : son propre volet, à un geste. Même sur
            une séance incluse, elle peut commander à manger ou à boire. */}
        <VoletRdv ouvert={rang === 'repas'} titre="Repas et boissons">
          <ChoixDuRepas
            branchId={branch.id} date={date} gamme={gamme} setGamme={setGamme}
            heure={heureDuRepas} setHeure={setHeureDuRepas} heureDeFin={heureDeFin}
            note={noteDuRepas} setNote={setNoteDuRepas}
            argent={(n) => (sansPrix ? '—' : fmtMoney(n, currency))}
          />
        </VoletRdv>

        <VoletRdv ouvert={rang === 'plus'} titre="Prix, formule, note">
          {/* LE MAÎTRE A QUITTÉ LE BAS DE PAGE (14 août, Yéman) : il se lisait
              déjà trois fois — dans le bandeau, sous chaque prestation, et là.
              Le choix vit désormais AU RITUEL, où la main le désigne ; ici ne
              reste que ce qui appartient au moment. */}
          {appt && (
            <Field label="Statut">
              <Select value={status} onChange={(e) => { setStatus(e.target.value as Appointment['status']); setAnnuleLeFoyer(null); setMotifIci(null); }}>
                {RDV_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {/* REPASSER EN SUGGESTION (26 novembre 2026, « sans message ») :
              l'inverse de « Elle a dit oui ». Le geste s'écrit tout de suite,
              comme son oui ; l'encart « Suggéré par la Maison » paraît alors en
              haut, avec « Elle a dit oui » pour revenir. Rien ne part vers
              elle ; règle et gardes dans rendez-vous-suggere-pur. */}
          {appt && rdvDuMagasin && status === 'confirmé' && peutRepasserEnSuggestion(rdvDuMagasin, Date.now()) && (
            <button
              type="button"
              className="trv-prochain__lien"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                toast(repasseEnSuggestion(rdvDuMagasin.id)
                  ? ceQueDitLeRetourEnSuggestion(rdvDuMagasin, { court: (iso) => frShortAn(iso), aujourdhui: todayISO() })
                  : 'Ce rendez-vous ne peut plus repasser en suggestion.');
              }}
            >
              Repasser en suggestion
            </button>
          )}
          {/* POURQUOI ? — 1er décembre 2026 (audit B4) : « annulé » au
              sélecteur demande le motif ici, comme le bouton « Annuler le
              rendez-vous » ; l'enregistrement l'attend. */}
          {appt && status === 'annulé' && appt.status !== 'annulé' && (
            <div className="trc-motif-statut" role="group" aria-label="Pourquoi est-il annulé ?">
              <span>Pourquoi est-il annulé ? Un report se fait par « À reprogrammer », en bas.</span>
              <div className="trc-motif-statut__choix">
                {motifsAuComptoir(appt).filter((m): m is Exclude<MotifDAnnulation, 'reportee'> => m !== 'reportee').map((m) => (
                  <button key={m} type="button" className={`tre-chip${motifIci === m ? ' is-on' : ''}`} aria-pressed={motifIci === m} onClick={() => setMotifIci(m)}>
                    {m === 'elle' ? 'Elle a annulé' : m === 'maison' ? 'La Maison a annulé' : 'Absente'}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* LES DEUX, OU SEULEMENT ELLE ? — 4 novembre 2026 : « annulé » sur
              un rendez-vous du foyer pose la question ici, et l'enregistrement
              attend la réponse. */}
          {appt && status === 'annulé' && appt.status !== 'annulé' && suiventIci.length > 0 && (() => {
            const q = rdvDuMagasin ? questionDAnnulation(rdvDuMagasin, branchAppts, clients) : null;
            if (!q) return null;
            return (
              <div className="trc-foyer__question" role="group" aria-label={q.titre}>
                <span>{q.titre}</span>
                <div className="trc-foyer__choix">
                  <button type="button" className={`tre-chip${annuleLeFoyer === 'tous' ? ' is-on' : ''}`} aria-pressed={annuleLeFoyer === 'tous'} onClick={() => setAnnuleLeFoyer('tous')}>{q.tous}</button>
                  <button type="button" className={`tre-chip${annuleLeFoyer === 'elle' ? ' is-on' : ''}`} aria-pressed={annuleLeFoyer === 'elle'} onClick={() => setAnnuleLeFoyer('elle')}>{q.elle}</button>
                </div>
              </div>
            );
          })()}
          {/* LA NOTE SE REPLIE (14 août) : elle reste vide la plupart du temps,
              et occupait une ligne entière entre deux champs qu'on remplit
              toujours. Le pli s'ouvre de lui-même quand elle porte un mot. */}
          {noteOuverte ? (
            <Field label="Note du carnet">
              <Input value={note} onChange={(e) => setNote(e.target.value)} autoFocus={!appt?.note?.trim()} />
            </Field>
          ) : (
            <button
              type="button"
              onClick={() => setNoteOuverte(true)}
              style={{
                alignSelf: 'flex-start', cursor: 'pointer', background: 'none', border: 'none', padding: 0,
                font: 'inherit', fontSize: 12.5, fontWeight: 600, color: 'var(--copper-700)',
              }}
            >
              + Une note au carnet
            </button>
          )}
          {/* CE QU'ELLE A ENVOYÉ — 31 octobre 2026, « Avant le fauteuil »
              (choix 5). Après la Note du carnet : les pièces attachées au
              rendez-vous, un lien à garder, une photo ou une vidéo à déposer
              au coffre. Le dépôt ne retient jamais l'enregistrement. */}
          <PiecesDuRendezVous pieces={pieces} onChange={setPieces} clientId={clientId} apptId={appt?.id} />
          {/* LE BILAN DE LA SÉANCE — 4 octobre 2026. Après la séance, sous la
              note du carnet : ce que le maître a vu, et l'assistant qui rédige.
              La note vit dans sa table (0115), jamais dans le rendez-vous. */}
          {appt && appt.status !== 'annulé' && appt.date <= todayISO() && (
            <LeBilanDeLaSeance appt={appt} client={clients.find((c) => c.id === appt.clientId)} byId={byId} />
          )}
          {/* LE PRIX — UN SEUL CHOIX. Plein, remisé, ou forfait : trois modes
              exclusifs sous une seule étiquette. Avant, « Forfait », « Remise % »
              et « Remise manuelle » s'empilaient comme trois réglages cumulables —
              alors qu'un forfait EFFACE les remises (un prix négocié ne se remise
              pas). Le choix dit la règle. */}
          {!effCovered && !sansPrix && (
            <>
            <PalierRdv
              titre="Le prix"
              aide={rdvPersonalized && rdvClient?.lockCount ? `son prix · ${rdvClient.lockCount} locks` : undefined}
            />
            {/* LA SÉANCE DE SUITE (15 août, cas Ahmed T.) — « il a pris un
                soin 2 séances, il paie une séance et réserve la deuxième sans
                payer », et « ça peut arriver qu'on finisse en 1 séance ». Le
                nombre de séances ne se sait donc pas à la prise : la série se
                construit à mesure, en rattachant celle-ci au rituel qui porte
                déjà le prix. Rien à encaisser ici — `apptTotalXof` met une
                séance 2+ à zéro partout, et le carnet lui refuse « Encaisser ». */}
            {/* LA SÉANCE DE SUITE NE SE CHOISIT PLUS ICI (15 août, 2ᵉ passe).
                Le sélecteur listait les rituels PASSÉS de la cliente : ouvert
                depuis un rituel déjà facturé, il invitait à le rattacher EN
                ARRIÈRE — un rendez-vous à 133 200 F passait à « séance incluse »,
                donc à zéro, d'un clic dans une liste qu'on lisait de travers.
                « C'est quoi + 7 autres, c'est quoi le prix de 119 000 F ? » :
                c'étaient ceux de L'AUTRE rituel, et rien ne le disait.

                Le rattachement part désormais du bon bout — menu ⋯ du rituel qui
                porte le soin → « Poser la séance suivante ». Ici, on ne fait plus
                que DIRE l'état, et le défaire s'il est faux. */}
            {estSuite && porteur && (
              <div className="mnd-bande" style={{ padding: '13px 15px' }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: 16, color: 'var(--color-indigo)' }}>
                  Séance {(appt?.seriesIndex ?? 2)} de « {porteur.dit} »
                </div>
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)', marginTop: 5, lineHeight: 1.6 }}>
                  Le rituel du {frShortAn(porteur.a.date)} porte le prix{porteur.seances > 0 ? ` des ${porteur.seances} séances` : ''}, rien à encaisser ici. Il ne reste qu'à choisir <b>la date</b>, à la question « Quand ? ».
                  Seuls les soins à plusieurs séances sont repris : une création
                  déjà terminée en une seule séance se retire d'un ✕, à la question « Quoi ? ».
                </div>
                <button
                  type="button"
                  className="trc-disc"
                  style={{ marginTop: 10 }}
                  onClick={() => setSuiteDe('')}
                >
                  Détacher, ce rituel se facture
                </button>
              </div>
            )}
            {/* UNE SÉANCE INCLUSE NE PARLE PLUS D'ARGENT — 22 août 2026.
                « Quand on pose la séance suivante, ne mets aucun total, aucun
                montant. Juste séance incluse. » Le palier continuait d'offrir
                prix plein, remise, forfait, acompte et récapitulatif — sur un
                rituel qui vaut ZÉRO par construction (`apptTotalXof` met une
                séance 2+ à zéro partout). Proposer d'y consentir une remise
                n'avait aucun sens, et le total affiché en bas invitait à croire
                qu'il restait quelque chose à encaisser. */}
            {/* ══ CE QU'ELLE EMPORTE — la Gamme au rendez-vous ═══════════════
                5 septembre 2026, maquette validée.

                La Gamme ne vivait qu'au comptoir : un produit promis à la
                réservation n'existait nulle part avant que la cliente soit devant
                vous. Le stock ne savait pas qu'il était attendu, et le total
                annoncé au téléphone n'était celui d'aucun écran.

                C'EST UNE INTENTION, PAS DE L'ARGENT. Le règlement se fait
                toujours à La Caisse, et LE STOCK NE BOUGE QU'À LA VENTE
                (arbitrage) : un flacon retenu trois semaines pour une venue qui
                n'aura pas lieu est un flacon invendu. L'écran ANNONCE ce qu'il
                reste, il ne le retient pas. */}
            {!estSuite && (
              <Field label="La Gamme · ce qu’elle emporte">
                {gammeSeule.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 10 }}>
                    {gammeSeule.map((l) => {
                      const prod = produitsGamme.find((x) => x.id === l.id);
                      const reste = prod?.stock ?? 0;
                      const manque = manqueALEtagere(l, reste);
                      const posee = (l.remise?.pct ?? 0) > 0 || (l.remise?.xof ?? 0) > 0;
                      const ouverte = posee || gammeOuverte.includes(l.id);
                      /* LE TARIF A-T-IL BOUGÉ DEPUIS LA PROMESSE ? Le prix figé
                         fait foi, mais le comptoir doit pouvoir le dire, sans
                         quoi la Maison vendrait à perte sans jamais le voir. */
                      const bouge = prod && Math.round(prod.priceXof) !== Math.round(l.prixXof);
                      return (
                        <div key={l.id} className="mnd-bande" style={{ padding: '11px 13px' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 14, color: 'var(--color-indigo)' }}>
                              {prod?.name ?? 'Produit retiré de la Gamme'}
                            </span>
                            <span
                              className="mnd-muted"
                              style={{ fontSize: 10.5, color: manque ? 'var(--trv-error, #96412E)' : undefined }}
                            >
                              {manque ? `il n’en reste que ${reste}` : `il en reste ${reste}`}
                            </span>
                            <span style={{ marginLeft: 'auto', fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
                              {argent(ligneNetteXof(l))}
                              {ligneNetteXof(l) !== ligneBruteXof(l) && (
                                <span className="mnd-muted" style={{ fontSize: 11.5 }}> au lieu de {argent(ligneBruteXof(l))}</span>
                              )}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', marginTop: 9 }}>
                            <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" style={{ flex: 'none' }}
                              onClick={() => setGamme((g) => poseUnProduit(g, { id: l.id, priceXof: l.prixXof }, -1))}>−</button>
                            <span style={{ fontSize: 13.5, fontVariantNumeric: 'tabular-nums', minWidth: 22, textAlign: 'center' }}>{l.qty}</span>
                            <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" style={{ flex: 'none' }}
                              onClick={() => setGamme((g) => poseUnProduit(g, { id: l.id, priceXof: l.prixXof }, 1))}>+</button>
                            <span className="mnd-muted" style={{ fontSize: 11.5 }}>× {argent(l.prixXof)}</span>
                            <button
                              type="button"
                              onClick={() => setGammeOuverte((prev) => (prev.includes(l.id) ? prev.filter((x) => x !== l.id) : [...prev, l.id]))}
                              style={{
                                marginLeft: 'auto', cursor: 'pointer', background: 'none', border: 'none', padding: 0,
                                font: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)',
                              }}
                            >
                              {ouverte ? 'Replier' : 'Remiser'}
                            </button>
                            <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" style={{ flex: 'none' }}
                              onClick={() => setGamme((g) => retireUnProduit(g, l.id))}>Retirer</button>
                          </div>
                          {ouverte && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 9, flexWrap: 'wrap' }}>
                              {tauxPermis(estDirection).map((v) => (
                                <button
                                  key={v}
                                  type="button"
                                  className={`mnd-btn mnd-btn--sm ${(l.remise?.pct ?? 0) === v ? 'mnd-btn--copper' : 'mnd-btn--ghost'}`}
                                  style={{ flex: 'none' }}
                                  onClick={() => setGamme((g) => remiseDeLaLigne(g, l.id, { pct: (l.remise?.pct ?? 0) === v ? 0 : v }))}
                                >
                                  −{v}%
                                </button>
                              ))}
                              <input
                                className="mnd-input"
                                inputMode="numeric"
                                placeholder="0"
                                value={l.remise?.xof ? String(l.remise.xof) : ''}
                                onChange={(e) => setGamme((g) => remiseDeLaLigne(g, l.id, { xof: Math.max(0, Math.round(Number(e.target.value.replace(/[^\d]/g, '')) || 0)) }))}
                                style={{ width: 96, textAlign: 'right' }}
                                aria-label="Remise en francs sur ce produit"
                              />
                              <span className="mnd-muted" style={{ fontSize: 11.5 }}>F · après le %</span>
                            </div>
                          )}
                          {bouge && (
                            <div style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.55, color: 'var(--copper-700)' }}>
                              Le tarif a bougé depuis : {argent(prod!.priceXof)} au catalogue aujourd’hui.
                              {' '}
                              <button
                                type="button"
                                onClick={() => setGamme((g) => g.map((x) => (x.id === l.id ? { ...x, prixXof: Math.round(prod!.priceXof) } : x)))}
                                style={{ cursor: 'pointer', background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: 'var(--copper-700)', textDecoration: 'underline' }}
                              >
                                Prendre le prix d’aujourd’hui
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <Select
                  value=""
                  onChange={(e) => {
                    const prod = produitsGamme.find((x) => x.id === e.target.value);
                    if (prod) setGamme((g) => poseUnProduit(g, prod, 1));
                  }}
                >
                  <option value="">+ Ajouter de la Gamme…</option>
                  {produitsGamme
                    .filter((prod) => !idsDuRepas.has(prod.id) && !gamme.some((l) => l.id === prod.id))
                    .map((prod) => (
                      <option key={prod.id} value={prod.id}>
                        {prod.name} · {argent(prod.priceXof)} · stock {prod.stock}
                      </option>
                    ))}
                </Select>
                {gammeSeule.length > 0 && (
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 7, lineHeight: 1.55 }}>
                    <b>{argent(gammeNetteXof(gammeSeule, forfaitPose ? 0 : discountPct))}</b> de Gamme,
                    {' '}en plus des gestes. Elle se règle au comptoir, avec le rituel : rien n’est
                    {' '}retenu sur l’étagère avant qu’elle ne l’emporte.
                    {forfaitPose
                      ? ' Un forfait ne l’absorbe pas, elle s’ajoute à son prix.'
                      : (discountPct > 0 ? ` La remise de −${discountPct} % y porte aussi.` : '')}
                  </div>
                )}
              </Field>
            )}

            {!estSuite && (
            <Field label="Le prix">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {([
                  { m: 'plein' as const, t: 'Prix plein' },
                  { m: 'remise' as const, t: 'Remise' },
                  { m: 'forfait' as const, t: 'Forfait' },
                ]).map(({ m, t }) => (
                  <button
                    key={m}
                    type="button"
                    className={`trc-disc ${prixMode === m ? 'is-on' : ''}`}
                    onClick={() => {
                      /* Un choix de la main éteint l'automatisme famille : « Prix
                         plein » consenti reste plein, même si la tête change. */
                      famAuto.current = false;
                      setPrixMode(m);
                      if (m !== 'forfait') setForfaitOn(false);
                      if (m === 'forfait') { setForfaitOn(true); setDiscountPct(0); setDiscountXof(0); }
                      if (m === 'plein') { setDiscountPct(0); setDiscountXof(0); }
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {/* Le compte famille annonce son avantage — un clic le pose, quel
                  que soit le mode où la main se trouve. */}
              {famPct > 0 && prixMode !== 'remise' && (
                <button
                  type="button"
                  className="trc-disc"
                  style={{ marginTop: 10, borderColor: 'var(--copper-300)', color: 'var(--copper-700)' }}
                  onClick={() => {
                    setPrixMode('remise');
                    setForfaitOn(false);
                    setDiscountPct(famPct);
                    setDiscountXof(0);
                  }}
                >
                  Poser la remise famille · −{famPct}%
                </button>
              )}
              {prixMode === 'remise' && (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                    {famPct > 0 && (
                      <button
                        type="button"
                        className={`trc-disc ${discountPctSaisi === famPct ? 'is-on' : ''}`}
                        onClick={() => setDiscountPct(famPct)}
                        title={`L'avantage du compte ${familleDuCompte?.name ?? 'famille'}`}
                      >
                        Famille −{famPct}%
                      </button>
                    )}
                    {tauxPermis(estDirection).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`trc-disc ${discountPctSaisi === p ? 'is-on' : ''}`}
                        onClick={() => setDiscountPct(p)}
                      >
                        −{p}%
                      </button>
                    ))}
                    <input
                      className="mnd-input"
                      type="number"
                      min={0}
                      max={100}
                      value={discountPctSaisi}
                      onChange={(e) => setDiscountPct(Math.max(0, Math.min(plafondDeRemisePct(estDirection), Math.round(Number(e.target.value) || 0))))}
                      title={estDirection ? undefined : '50 % et plus : la direction seulement.'}
                      style={{ width: 68, textAlign: 'right' }}
                      aria-label="Remise en pourcentage"
                    />
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>% · ou</span>
                    <input
                      className="mnd-input"
                      type="number"
                      min={0}
                      value={discountXofSaisi}
                      onChange={(e) => setDiscountXof(Math.min(plafondDeRemiseXof(estDirection, effGross), Math.max(0, Math.round(Number(e.target.value) || 0))))}
                      style={{ width: 120, textAlign: 'right' }}
                      placeholder="0"
                      aria-label={`Remise en ${currency}`}
                    />
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>{currency}</span>
                  </div>
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                    Le pourcentage d’abord, les francs ensuite, les deux se cumulent.
                  </div>
                  {/* LE RITUEL SÓWÀ™ HORS DE LA REMISE SUR TOUT (4 novembre 2026). */}
                  {sansRemiseXof > 0 && (
                    <div style={{ fontSize: 11.5, marginTop: 6, color: 'var(--copper-700)' }}>
                      {ditLeGesteSansRemise(chosen.find((sv) => gesteSansRemise(sv))?.name)} La remise porte sur le reste du rendez-vous.
                    </div>
                  )}
                </>
              )}
              {prixMode === 'forfait' && (
                <>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
                    <input
                      className="mnd-input"
                      value={forfaitNom}
                      onChange={(e) => setForfaitNom(e.target.value)}
                      placeholder="Forfait"
                      style={{ flex: '1 1 150px', minWidth: 0 }}
                      aria-label="Nom du forfait"
                    />
                    <input
                      className="mnd-input"
                      type="number"
                      min={0}
                      value={forfaitStr}
                      onChange={(e) => setForfaitStr(e.target.value)}
                      placeholder={String(effGross)}
                      style={{ width: 128, textAlign: 'right' }}
                      aria-label={`Total du forfait en ${currency}`}
                    />
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>soit</span>
                    <input
                      className="mnd-input"
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={forfaitPose ? forfaitPct : ''}
                      onChange={(e) => setForfaitParPct(e.target.value)}
                      style={{ width: 76, textAlign: 'right' }}
                      aria-label="Taux du forfait en pourcentage"
                    />
                    <span className="mnd-muted" style={{ fontSize: 11.5 }}>% sur {argent(effGross)}</span>
                  </div>
                  <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.5 }}>
                    Les prestations restent détaillées : chacune reçoit sa part du total, au prorata de
                    ce qu’elle vaut pour cette tête. Les mains, les primes, les commissions et le Bilan
                    continuent de compter juste.
                  </div>
                </>
              )}
            </Field>
            )}
            </>
          )}
          {/* CE RITUEL EST-IL OFFERT ? Le geste vit sur le rendez-vous, et non sur
              la facture : c'est le rendez-vous que tout le monde relit. Rhanda a
              offert à Ahmed sa première visite — 110 000 F, le 2 mai 2026 — et la
              Maison n'avait aucun endroit où l'inscrire, sinon un compte famille
              qui l'aurait faite payeuse à vie. DERRIÈRE UN INTERRUPTEUR : un cas
              d'exception ne s'étale pas à chaque rendez-vous. */}
          {!effCovered && !sansPrix && (
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
                <input
                  type="checkbox"
                  checked={offertOn}
                  onChange={(e) => {
                    setOffertOn(e.target.checked);
                    if (!e.target.checked) setOffertPar('');
                  }}
                />
                Ce rituel est offert par une autre cliente, cas exceptionnel
              </label>
              {offertOn && (
                <div style={{ marginTop: 10 }}>
                  <ClientPicker
                    value={offertPar}
                    onChange={setOffertPar}
                    placeholder="Qui l’offre ?"
                  />
                  {offertPar && offertPar !== clientId && (
                    <div className="trc-sub" style={{ marginTop: 6, lineHeight: 1.5 }}>
                      La dépense et les points de fidélité iront à {nomDe(offertPar)}, c’est elle qui
                      paie. Le rituel, lui, reste au parcours de {nomDe(clientId)}.
                    </div>
                  )}
                  {offertPar && offertPar === clientId && (
                    <div className="trc-sub" style={{ marginTop: 6, color: 'var(--copper-700)' }}>
                      Elle ne peut pas s’offrir son propre rituel, laissez vide.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {/* LE PRIX D'ORIGINE FAIT FOI : le rituel a été facturé à CE prix-là et
              le garde, quoi que fasse le catalogue. Il ne se recalcule que si les
              prestations elles-mêmes changent — et on le dit AVANT d'enregistrer. */}
          {frozenDiffers && !servicesChanged && !refreshPrice && !sansPrix && (
            <div style={{ fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              Prix d’origine conservé : <b>{argent(frozenXof!)}</b> (au tarif d’aujourd’hui,
              ces prestations vaudraient {argent(grossBase + arrondiDuCode)}). Il ne changera que si vous
              modifiez les prestations, ou si vous l’actualisez :
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setRefreshPrice(true)}
                  style={{ cursor: 'pointer', background: 'var(--color-copper)', color: 'var(--color-ivoire)', border: 'none', borderRadius: 3, padding: '6px 12px', fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 600 }}
                >
                  Actualiser au tarif du jour ({argent(grossBase + arrondiDuCode)})
                </button>
              </div>
            </div>
          )}
          {frozenDiffers && !servicesChanged && refreshPrice && !sansPrix && (
            <div style={{ fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              Ré-tarifé au tarif du jour : <b>{argent(grossBase + arrondiDuCode)}</b> (ancien prix
              {' '}{argent(frozenXof!)}). Enregistrez pour figer ce nouveau prix ; ré-encaissez
              ensuite pour que la facture porte les mêmes montants.
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setRefreshPrice(false)}
                  style={{ cursor: 'pointer', background: 'none', color: 'var(--copper-700)', border: '1px solid var(--copper-300)', borderRadius: 3, padding: '6px 12px', fontFamily: 'var(--font-sans)', fontSize: 11.5 }}
                >
                  Garder le prix d’origine
                </button>
              </div>
            </div>
          )}
          {/* Prix PERSONNALISÉ — modèle (tranche de locks) × Juste Prix : annoncé
              avant d'enregistrer, puis figé sur le rendez-vous. */}
          {rdvPersonalized && !needsAmount && !keepFrozen && !effCovered && (
            <div style={{ fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              Prix personnalisé : <b>{argent(grossBase + arrondiDuCode)}</b>
              {pricing.band ? <>, modèle {bandLabel(pricing.band, bands)} (×{pricing.band.coef})</> : null}
              {pricing.clientCoef !== 1 ? <> · Juste Prix ×{pricing.clientCoef}</> : null}
              {grossBase !== grossCatalogue ? <> · catalogue {argent(grossCatalogue)}</> : null}.
              Il sera figé sur ce rendez-vous à l’enregistrement.
            </div>
          )}
          {/* LE MERCREDI DE LA MAISON, DIT À L'ÉCRAN — 2 novembre 2026. Posé de
              lui-même sur un rendez-vous de ce jour ; le comptoir garde la main
              (« Ne pas l'appliquer »), et ce qui l'empêche se dit. */}
          {/* LES PLACES LIMITÉES, DITES À L'ÉCRAN — 4 novembre 2026 : « Places
              limitées · Remise : il reste 2 places » quand la place se pose,
              « place tenue » quand ce rendez-vous la garde ; sinon, pourquoi
              pas (une seule remise, le jour déjà pris, plus de place). */}
          {!sansPrix && !rdvFige && (() => {
            const boite = { fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 } as const;
            const bouton = { cursor: 'pointer', background: 'none', color: 'var(--copper-700)', border: '1px solid var(--copper-300)', borderRadius: 3, padding: '4px 10px', fontFamily: 'var(--font-sans)', fontSize: 11.5, marginLeft: 8 } as const;
            if (poseDuMercredi && offreDuMercredi && jugeDuJour) {
              const n = poseDuMercredi.remisesLignes.filter((x, i) => !!x && !(remisesALaMain[i] && ((remisesALaMain[i]?.pct ?? 0) > 0 || (remisesALaMain[i]?.xof ?? 0) > 0))).length;
              return (
                <div style={boite} className="trc-rdv-places">
                  <b>{placeDite}</b> · −{offreDuMercredi.discountPct ?? 0} % sur {n} {n > 1 ? 'gestes' : 'geste'}
                  {retireParLaPlace > 0 ? <>, soit −{argent(retireParLaPlace)}{arrondiDuCode > 0 ? ' (arrondi au millier)' : ''}</> : null}.
                  {' '}{jugeDuJour.aPlaces
                    ? (jugeDuJour.tenue ? 'Ce rendez-vous garde sa place.' : 'La remise se pose d’elle-même avec la place, sans code à taper.')
                    : 'Il se pose de lui-même sur un rendez-vous de ce jour.'}
                  <button type="button" style={bouton} onClick={() => setMercrediEcarte(true)}>Ne pas l’appliquer</button>
                </div>
              );
            }
            if (mercrediEcarte) {
              const sansEcart = lOffreDuJourAuTrone(offresDeLaMaison, venueIci);
              if (!sansEcart) return null;
              return (
                <div style={boite}>
                  {sansEcart.offre.title} : la remise n’est pas appliquée à ce rendez-vous.
                  <button type="button" style={bouton} onClick={() => setMercrediEcarte(false)}>L’appliquer</button>
                </div>
              );
            }
            const aPlaces = offreAPlacesDuJour(offresDeLaMaison, { branchId: branch.id, dateIso: date, serviceIds });
            if (aPlaces) {
              /* L'heure hors de la plage se dit aussi (18 décembre 2026) :
                 « Places limitées : remise de 16 h à 18 h. » */
              const sans = pourquoiSansPlace(aPlaces, {
                dateIso: date, aujourdhui: todayISO(),
                occupation: occupationPourLeRdv(aPlaces, tousLesRdv, date, { branchId: branch.id, relu: appt, pieces: venueIci.pieces }),
                prixConvenus: prixConvenusDeLaTete, abonnee: abonneeALaDate, famille: famPctCompte > 0,
                dejaUnCode: codeDuRdv, couvert: couvertIci, forfait: forfaitIci, autreRemise: autreRemiseIci,
                heure: time, tenue: !!placeTenue(appt, date, [aPlaces]),
              });
              if (!sans) return null;
              return sans.jour
                ? <div className="mnd-muted trc-rdv-places" style={{ fontSize: 11.5, lineHeight: 1.5 }}>{sans.texte}</div>
                : <div style={boite} className="trc-rdv-places">{sans.texte}</div>;
            }
            const sansPlaces = offresDeLaMaison.filter((o) => !estAPlaces(o));
            const possible = lOffreDuJourAuTrone(sansPlaces, { branchId: branch.id, dateIso: date, heure: time, serviceIds, rdvs: [] });
            if (!possible) {
              /* Une offre du jour sans places, bornée en heures, que l'heure
                 seule écarte : la même ligne courte. */
              const hors = horsDeSaPlage(sansPlaces, { ...venueIci, rdvs: [], ecartee: mercrediEcarte });
              return hors ? <div className="mnd-muted trc-rdv-places" style={{ fontSize: 11.5, lineHeight: 1.5 }}>{hors.texte}</div> : null;
            }
            const pourquoi = codeDuRdv ? `ce rendez-vous porte déjà le code ${codeDuRdv}`
              : effCovered ? 'le rituel est couvert par l’abonnement'
                : forfaitIci ? 'un forfait est posé' : '';
            return pourquoi ? <div style={boite}>{possible.offre.title} ne s’ajoute pas : {pourquoi}.</div> : null;
          })()}
          {/* LE RÉCAPITULATIF ENTIER SE TAIT. Le laisser avec des tirets partout
              n'apprend rien et donne l'air d'un écran cassé : mieux vaut qu'il
              n'y soit pas. */}
          {!sansPrix && (
          <div className="trc-total">
            {effCovered ? (
              <div className="trc-total__row">
                <span>Inclus dans l’abonnement</span>
                <span className="trc-total__num" style={{ color: 'var(--copper-700)' }}>Rien à facturer</span>
              </div>
            ) : (
            <>
            {/* Remise « prix d'origine conservé » : prix du jour plein, puis l'écart
                figé retranché — la remise reste LISIBLE (comme sur la facture). */}
            {frozenRemiseXof > 0 && (
              <>
                <div className="trc-total__row">
                  <span>Prix du jour</span>
                  <span className="trc-total__num">{argent(grossBase + arrondiDuCode)}</span>
                </div>
                <div className="trc-total__row">
                  <span>Remise · prix d’origine conservé</span>
                  <span className="trc-total__num" style={{ color: 'var(--copper-700)' }}>−{argent(frozenRemiseXof)}</span>
                </div>
              </>
            )}
            {forfaitPose && appt?.momentEnTrois && (
              <div className="trc-total__row">
                <span>Forfait · venue {appt.momentEnTrois.rang} sur {appt.momentEnTrois.tiers.length}</span>
                <span className="trc-total__num">{argent(forfaitNum)}</span>
              </div>
            )}
            {forfaitPose && !appt?.momentEnTrois && (
              <div className="trc-total__row">
                <span>{forfaitNom.trim() || 'Forfait'} · au lieu de {argent(effGross)}</span>
                <span className="trc-total__num" style={{ color: 'var(--copper-700)' }}>
                  −{argent(Math.max(0, effGross - forfaitNum))}
                </span>
              </div>
            )}
            {!forfaitPose && (discountPct > 0 || discountXof > 0) && (
              <div className="trc-total__row">
                <span>
                  Sous-total
                  {discountPct > 0 ? (remiseEstFamille ? ` · remise famille −${discountPct}%${forfaitPartXof > 0 ? ' (hors forfaits)' : ''}` : ` · remise −${discountPct}%`) : ''}
                  {discountXof > 0 ? ` · remise −${argent(discountXof)}` : ''}
                </span>
                <span className="trc-total__num"><s style={{ color: 'var(--ink-soft)' }}>{argent(effGross)}</s></span>
              </div>
            )}
            <div className="trc-total__row">
              <span>Total prestations</span>
              <span className="trc-total__num">{argent(totalXof)}</span>
            </div>
            </>
            )}
            {hasDeposit && (
              <div className="trc-total__row">
                <span>
                  Acompte demandé{depositPct !== null ? ` · ${depositPct} %` : ' · taux variables'}
                  {depositServiceIds.length < chosen.length ? ' (partiel)' : ''}
                  {' · à vérifier à l’encaissement'}
                </span>
                <span className="trc-total__num">{argent(depositXof)}</span>
              </div>
            )}
          </div>
          )}
        </VoletRdv>

        {raison && rang !== 'quand' && (
          <div className={`trc-rdv3__raison${bloque ? ' is-bloque' : ''}`} role={bloque ? 'alert' : undefined}>
            {raison.texte}
            {raison.bloque && !raison.sansPasseDroit && !forcePlein && (
              <span style={{ display: 'block', marginTop: 8 }}>
                <button type="button" className="mnd-btn mnd-btn--sm mnd-btn--ghost trc-rdv3__forcer" onClick={() => setForcePlein(true)}>
                  Poser quand même à {time}
                </button>
              </span>
            )}
          </div>
        )}
        {laBase.etat.etat === 'prise' && rang !== 'quand' && (
          <PlacePriseALaBase texte={laBase.etat.texte} onAutre={() => { laBase.oublie(); ouvreLeVolet('quand'); }} onQuandMeme={laBase.quandMeme} quandMeme={`Poser quand même à ${time}`} />
        )}

        {/* LA DESTRUCTION RESTE EN PETIT (14 août) : annuler et supprimer ne
            s'alignent pas avec Enregistrer, ils gardent leur mot de
            confirmation. */}
        {appt && (
          <div className="trc-rdv3__gestes">
            {(appt.status === 'confirmé' || appt.status === 'en attente') && (
              <button type="button" className="trc-rdv3__lien trc-rdv3__lien--doux"
                title="Elle ne pourra pas venir : sa place se rend tout de suite, il n’est pas annulé"
                onClick={() => { metsAReprogrammer(appt.id); toast('À reprogrammer : sa place est rendue. Il attend sa nouvelle date dans le Calendrier.'); onClose(); }}>
                À reprogrammer
              </button>
            )}
            {appt.status !== 'annulé' && (
              <button type="button" className="trc-rdv3__lien trc-rdv3__lien--doux" onClick={cancelRdv}>
                Annuler le rendez-vous
              </button>
            )}
            <button type="button" className="trc-rdv3__lien" onClick={remove}>
              Supprimer
            </button>
          </div>
        )}

        </div>
        {/* LE PANIER — 4 novembre 2026 : chaque geste et son prix (barré quand
            une remise de ligne le touche), la remise sur tout, le total en
            grand. Un lien ouvre le volet où la remise se règle : les plafonds
            du rôle et la remise du compte famille y restent seuls juges. */}
        <aside className="trc-rdv5__panier" aria-label="Le panier du rendez-vous">
          <span className="trc-rdv3__petit">Le panier</span>
          {chosen.length === 0 && (sansPrix || lignesLibres.length === 0) ? (
            <p className="trc-rdv5__vide">{rdvClient ? 'Aucune prestation : choisissez-en une à gauche.' : 'La cliente d’abord, puis ses prestations.'}</p>
          ) : (
            <div className="trc-rdv5__lignes">
              {lignesAuTarif({ serviceIds, remisesLignes: remisesALaMain }, byId, tarifs).map((l) => (
                <div key={`${l.i}-${l.sv.id}`} className="trc-rdv5__ligne">
                  <span className="trc-rdv5__lib">
                    {l.sv.name}
                    <small>
                      {/* Ses mots en clair d'abord, sur la petite ligne : la
                          colonne du panier est étroite (1er décembre 2026). */}
                      {enClairDe(l.sv) ? `${enClairDe(l.sv)} · ` : ''}
                      {fmtDureeCourte(l.sv.durationMin ?? 0)}
                      {!sansPrix && !effCovered && !estSuite && !appt?.momentEnTrois && (
                        <>
                          {' · '}
                          <button type="button" className="trc-rdv5__lien" onClick={() => ouvreLeVolet('quoi')}>
                            {l.net < l.plein ? `remise −${argent(l.plein - l.net)}` : 'remise sur ce geste'}
                          </button>
                        </>
                      )}
                    </small>
                  </span>
                  {!sansPrix && (
                    <span className="trc-rdv5__mt">
                      {/* La part de la venue (prix figé), jamais le prix de la carte du Moment. */}
                      {appt?.momentEnTrois ? argent(appt.priceXof ?? l.net) : (<>
                        {l.net < l.plein && <s>{argent(l.plein)}</s>}
                        {priceModeOf(l.sv) === 'devis' ? 'sur devis' : argent(l.net)}
                      </>)}
                    </span>
                  )}
                </div>
              ))}
              {/* LA LIGNE EXCEPTIONNELLE AU PANIER (27 décembre 2026) : à son
                  libellé et au prix qu'elle définit ; « la changer » ouvre le
                  volet de la prestation, où elle se tape. */}
              {!sansPrix && lignesLibres.map((l, i) => (
                <div key={`x-${i}`} className="trc-rdv5__ligne" data-ligne-libre-panier={i}>
                  <span className="trc-rdv5__lib">
                    {l.libelle.trim() || LIBELLE_PAR_DEFAUT}
                    <small>ligne exceptionnelle · <button type="button" className="trc-rdv5__lien" onClick={() => ouvreLeVolet('quoi')}>la changer</button></small>
                  </span>
                  <span className="trc-rdv5__mt">{argent(prixDeLaLigneLibre(l))}</span>
                </div>
              ))}
              {/* LA PLACE AU PANIER (4 novembre 2026) : « Places limitées ·
                  Remise : il reste 2 places », et ce qu'elle retire. */}
              {!sansPrix && !effCovered && !estSuite && placeDite && retireParLaPlace > 0 && (
                <div className="trc-rdv5__ligne est-remise trc-rdv5__place">
                  <span className="trc-rdv5__lib">
                    {placeDite}
                    <small>−{offreDuMercredi?.discountPct ?? 0} %, posée d’elle-même{arrondiDuCode > 0 ? ', arrondi au millier' : ''}</small>
                  </span>
                  <span className="trc-rdv5__mt">−{argent(retireParLaPlace)}</span>
                </div>
              )}
              {!sansPrix && !effCovered && !estSuite && (effGross - totalXof > 0 ? (
                <div className="trc-rdv5__ligne est-remise">
                  <span className="trc-rdv5__lib">
                    {forfaitPose ? 'Forfait' : remiseEstFamille ? 'Remise du compte famille' : 'Remise sur tout le rendez-vous'}
                    <small><button type="button" className="trc-rdv5__lien" onClick={() => ouvreLeVolet('plus')}>la changer</button></small>
                  </span>
                  <span className="trc-rdv5__mt">−{argent(effGross - totalXof)}</span>
                </div>
              ) : (
                <button type="button" className="trc-rdv5__lien trc-rdv5__ajout" onClick={() => ouvreLeVolet('plus')}>+ Remise sur tout, forfait ou formule</button>
              ))}
              {!sansPrix && !effCovered && !estSuite && (
                <button type="button" className="trc-rdv5__lien trc-rdv5__ajout" data-ligne-libre-panier-ajout onClick={ajouteUneLigneLibre}>+ Ligne exceptionnelle</button>
              )}
            </div>
          )}
          {/* VOIR LE PROTOCOLE — 25 novembre 2026 : la fiche de procédure de
              chaque soin du rendez-vous, par-dessus cette fenêtre. Le bouton ne
              paraît que s'il y a une fiche à lire : validée pour l'équipe, ou
              en brouillon pour la direction. Aussi sans les prix (un maître). */}
          <VoirLeProtocole serviceIds={serviceIds} byId={byId} />
          {!sansPrix && (chosen.length > 0 || libresPropres.length > 0) && prixDuRituelDit && (
            <div className="trc-rdv5__total"><span>Total</span><b>{prixDuRituelDit}</b></div>
          )}
          {!sansPrix && hasDeposit && <p className="trc-rdv5__vide">Acompte demandé à la pose : {argent(depositXof)}</p>}
          {/* APRÈS DEUX ABSENCES (audit B4) : pourquoi un acompte, et le retirer pour cette fois. */}
          {!sansPrix && !effCovered && acompteAbsences && (
            <p className="trc-acompte-absences" role="note">
              {acompteAbsences.dit}
              {acompteAbsences.pct !== null && (
                <button type="button" onClick={() => setSansAcompteDAbsences((v) => !v)}>
                  {sansAcompteDAbsences ? 'Le demander' : 'Pas cette fois'}
                </button>
              )}
            </p>
          )}
          {/* LE MONTANT DU FOYER — 4 novembre 2026 : ses sœurs posées avec elle
              (ou déjà du foyer), chacune à son prix, et ce que le foyer règle.
              Un ticket, une facture du foyer, un lien (déjà là). */}
          {!sansPrix && (() => {
            const lignes = !appt
              ? compagnesPretes.map((c) => ({
                cle: c.clientId,
                nom: c.fiche?.name ?? c.prenom,
                dit: [c.ids.map((id) => nomCourtDuSoinDit(byId.get(id)) || 'Prestation retirée').join(' + '), c.chiffre.remiseFamilleXof > 0 ? `remise famille −${argent(c.chiffre.remiseFamilleXof)}` : null].filter(Boolean).join(' · '),
                xof: c.chiffre.prixAVoir ? null : c.chiffre.netXof,
              }))
              : autresDuFoyerIci.map((a) => ({
                cle: a.id,
                nom: clients.find((c) => c.id === a.clientId)?.name ?? a.clientName ?? prenomDuRdv(a),
                dit: apptServices(a, byId).map(nomCourtDuSoinDit).join(' + '),
                xof: apptNetXof(a, byId),
              }));
            if (lignes.length === 0) return null;
            const total = totalXof + lignes.reduce((n, l) => n + (l.xof ?? 0), 0);
            return (
              <div className="trc-rdv5__foyer">
                <span className="trc-rdv3__petit">{appt ? 'Le foyer, ce jour-là' : 'Avec elle, à la même heure'}</span>
                {lignes.map((l) => (
                  <div key={l.cle} className="trc-rdv5__ligne">
                    <span className="trc-rdv5__lib">{l.nom}<small>{l.dit}</small></span>
                    <span className="trc-rdv5__mt">{l.xof === null ? 'au fauteuil' : argent(l.xof)}</span>
                  </div>
                ))}
                <div className="trc-rdv5__total"><span>Le foyer règle</span><b>{argent(total)}</b></div>
              </div>
            );
          })()}
        {/* ET ENSUITE (les Portes du paiement, V6) : « Honorer sans prévenir »,
            « Dés-honorer », la facture du foyer, « Annuler l'encaissement »
            (la direction), venus de la fenêtre « Encaisser le rituel ». */}
        {appt && !sansPrix && (
          <Suspense fallback={null}>
            <GestesDuRendezVous appt={appt} onClose={onClose} />
          </Suspense>
        )}
        {/* LA BARRE COLLANTE : ce qu'on est en train de poser, toujours sous
            les yeux, et les boutons qui le posent. Elle remplace le bandeau
            indigo du haut (14 août), qui disait la même chose. Depuis le
            4 novembre 2026, elle ferme le panier. */}
        <div className="trc-rdv3__barre">
          <div className="trc-rdv3__barre-texte">
            {pret ? (
              <>
                <b>{rdvClient?.name ?? 'Une cliente'} · {jourCourtAn(date)} · {time}</b>
                <span>{[
                  courtsDits.join(' + '), master, fmtDureeCourte(dureeRetenue), prixDuRituelDit,
                  compagnesPretes.length > 0 ? `avec ${prenomsDits(compagnesPretes.map((c) => c.prenom || 'une autre tête'))}` : null,
                ].filter(Boolean).join(' · ')}</span>
              </>
            ) : (
              <>
                {/* Ce qui est déjà posé se dit (28 octobre 2026) : son rituel habituel
                    se pose seul, la barre le montre avant même le moment. */}
                <b>{[rdvClient?.name, courts.length ? courts.join(' + ') : null].filter(Boolean).join(' · ') || 'Le rendez-vous se compose'}</b>
                <span>{ceQuiReste({ qui: !!clientId, quoi: serviceIds.length > 0, quand: momentChoisi })}</span>
              </>
            )}
            {error && <span className="trc-rdv3__erreur">{error}</span>}
            {laBase.etat.etat === 'lit' && <span className="trc-la-base__lit" role="status">La place se vérifie à la base…</span>}
          </div>
          <div className="trc-rdv3__boutons">
            {appt ? (
              <>
                {enDirectSOffre && (
                  <button type="button" className="trc-rdv3__lien trc-rdv3__lien--clair" onClick={ouvreEnDirect} title="Son devis et son règlement, en direct">
                    En direct
                  </button>
                )}
                {consultationSOffre && (
                  <button type="button" className="trc-rdv3__lien trc-rdv3__lien--clair" data-fiche-rdv="la-consultation" onClick={ouvreLaConsultation} title="Sa consultation : son bilan, ses propositions">
                    La consultation
                  </button>
                )}
                {/* UN RITUEL RÉGLÉ NE S'ENCAISSE PAS DEUX FOIS (11 août), mais
                    ce qui a été reçu se relit et se corrige (17 août) : sa pièce,
                    dans Factures (V6, M11). Sinon, UN SEUL BOUTON PLEIN :
                    « Encaisser 25 000 F » enregistre puis ouvre la vente ;
                    « Enregistrer » en second. */}
                {onEncaisser && (apptPayState(appt, byId) === 'payé' ? (
                  !droits.ouvreFactures ? null : pieceDeLaFiche ? (
                    <button type="button" className="trc-rdv3__lien trc-rdv3__lien--clair" data-fiche-rdv="voir-les-reglements" onClick={voirLesReglements}>
                      Réglé · voir les règlements
                    </button>
                  ) : (
                    <span className="trc-rdv3__lien trc-rdv3__lien--clair" data-fiche-rdv="pas-encore-de-piece">Réglé · pas encore de pièce</span>
                  )
                ) : aEncaisserXof > 0 ? (
                  <Button variant="copper" data-fiche-rdv="encaisser" onClick={enregistreEtEncaisse} disabled={!pret || bloque}>
                    Encaisser {argent(aEncaisserXof)}
                  </Button>
                ) : null)}
                <Button variant={onEncaisser && apptPayState(appt, byId) !== 'payé' && aEncaisserXof > 0 ? 'ghost' : 'copper'} onClick={() => save(status)} disabled={!pret || bloque}>
                  Enregistrer
                </Button>
              </>
            ) : (
              <>
                <label className="trc-rdv4__wa">
                  <input type="checkbox" checked={avecConfirmation} onChange={(e) => setAvecConfirmation(e.target.checked)} />
                  Confirmation WhatsApp
                </label>
                {/* UN SEUL BOUTON PLEIN — 4 novembre 2026 : « Confirmer le RDV » ;
                    l'attente et l'annulation en second. */}
                <Button variant="copper" onClick={() => save('confirmé')} disabled={!pret || bloque}>
                  {hasDeposit ? 'Confirmer et demander l’acompte' : 'Confirmer le RDV'}
                </Button>
                <Button variant="ghost" onClick={() => save('en attente')} disabled={!pret || bloque}>
                  Mettre en attente
                </Button>
                <button type="button" className="trc-rdv3__lien trc-rdv3__lien--clair" onClick={onClose}>Annuler</button>
              </>
            )}
          </div>
        </div>
        </aside>
      </div>
      )}
      {/* L'AUTRE RENDEZ-VOUS, PAR-DESSUS : posé hors de cette fenêtre (portail),
          pour qu'il s'étende sur tout l'écran ; le fermer ramène ici. */}
      {autre && typeof document !== 'undefined' && createPortal(
        <RdvModal appt={autre.appt} initial={autre.initial} sansPrix={sansPrix} onEncaisser={onEncaisser} onEnDirect={onEnDirect}
          title={autre.appt ? `Son rendez-vous du ${frShortAn(autre.appt.date)}` : undefined}
          onClose={() => setAutre(null)} />,
        document.body,
      )}
    </Modal>
  );
}

/* ══ SES RENDEZ-VOUS — 24 octobre 2026 ═══════════════════════════════
   L'onglet de la fenêtre du rendez-vous : ses totaux en chiffres, puis ses
   rendez-vous à venir et passés, une ligne chacun ; toucher une ligne ouvre
   ce rendez-vous par-dessus, à modifier. */
function SesRendezVous({ rdvs, courantId, byId, sansPrix, onOuvrir, onNouveau }: {
  rdvs: Appointment[];
  courantId?: string;
  byId: Map<string, Service>;
  sansPrix: boolean;
  onOuvrir: (a: Appointment) => void;
  onNouveau: () => void;
}) {
  const { currency } = useBranch();
  const aujourdhui = todayISO();
  const { aVenir, passes } = rangeSesRendezVous(rdvs, aujourdhui);
  const t = totauxDeSesRendezVous(rdvs, (a) => apptNetXof(a, byId), (a) => apptDueXof(a, byId));
  const Ligne = ({ a }: { a: Appointment }) => {
    const ici = a.id === courantId;
    const reste = a.status === 'annulé' ? 0 : apptDueXof(a, byId);
    return (
      <button type="button" className={`trc-siens__ligne${ici ? ' est-ici' : ''}${a.status === 'annulé' && !estAReprogrammer(a) ? ' est-annule' : ''}`}
        onClick={() => { if (!ici) onOuvrir(a); }} disabled={ici} title={ici ? 'Le rendez-vous ouvert' : 'Ouvrir ce rendez-vous'}>
        <span className="trc-siens__quand">{frShortAn(a.date)}<span>{a.time}</span></span>
        <span className="trc-siens__quoi">{apptLabelDit(a, byId) || 'Rituel'}<span>{a.master || ''}</span></span>
        <span className="trc-siens__etat">{estAReprogrammer(a) ? <span className="trc-pill trc-pill--attente">à reprogrammer</span> : <StatusPill status={a.status} rdv={a} />}</span>
        {!sansPrix && (
          <span className="trc-siens__argent">
            {fmtMoney(apptNetXof(a, byId), currency)}
            <span className={reste > 0 ? 'est-du' : ''}>{a.status === 'annulé' ? '' : reste > 0 ? `reste ${fmtMoney(reste, currency)}` : 'réglé'}</span>
          </span>
        )}
        {/* « C'est quoi le ouvert ? » (25 octobre 2026) : le rendez-vous de la
            fenêtre ; « celui-ci » le dit sans qu'on ait à le demander. */}
        <span className="trc-siens__ouvrir" aria-hidden="true">{ici ? 'celui-ci' : '›'}</span>
      </button>
    );
  };
  /* ANNÉE PAR ANNÉE : un bandeau par année, qui dit ses chiffres ; les
     lignes gardent leur ordre (à venir : le plus proche ; passés : le plus récent). */
  const Annees = ({ liste }: { liste: Appointment[] }) => (
    <>
      {parAnnee(liste).map(({ annee, rdvs: ceux }) => {
        const ta = totauxDeSesRendezVous(ceux, (a) => apptNetXof(a, byId), (a) => apptDueXof(a, byId));
        return (
          <div key={annee} className="trc-siens__an">
            <div className="trc-siens__annee">
              <b>{annee}</b>
              <span>
                {ta.nombre} rendez-vous{ta.honores > 0 ? ` · ${ta.honores} honoré${ta.honores > 1 ? 's' : ''}` : ''}
                {ta.annules > 0 ? ` · ${ta.annules} annulé${ta.annules > 1 ? 's' : ''}` : ''}
                {!sansPrix && ta.honoresXof > 0 ? ` · ${fmtMoney(ta.honoresXof, currency)}` : ''}
              </span>
            </div>
            {ceux.map((a) => <Ligne key={a.id} a={a} />)}
          </div>
        );
      })}
    </>
  );
  return (
    <div className="trc-siens">
      <div className="trc-siens__totaux">
        <div><b>{t.nombre}</b><span>rendez-vous</span></div>
        <div><b>{t.honores}</b><span>honorés</span></div>
        <div><b>{t.annules}</b><span>annulés</span></div>
        {!sansPrix && <div><b>{fmtMoney(t.honoresXof, currency)}</b><span>honorés, en tout</span></div>}
        {!sansPrix && <div className={t.resteXof > 0 ? 'est-du' : ''}><b>{fmtMoney(t.resteXof, currency)}</b><span>reste à régler</span></div>}
      </div>
      <div className="trc-siens__groupe">
        <div className="trc-siens__tete"><span>À venir · {aVenir.length}</span><button type="button" className="trc-siens__nouveau" onClick={onNouveau}>+ Un nouveau rendez-vous pour elle</button></div>
        {aVenir.length === 0 && <p className="trc-siens__vide">Rien de posé à venir.</p>}
        <Annees liste={aVenir} />
      </div>
      <div className="trc-siens__groupe">
        <div className="trc-siens__tete"><span>Passés · {passes.length}</span></div>
        {passes.length === 0 && <p className="trc-siens__vide">Aucun rendez-vous passé.</p>}
        <Annees liste={passes} />
      </div>
    </div>
  );
}

/* ---------- Sélecteur de cliente — recherche par nom / téléphone ----------

   `allowWalkIn` : la vente ANONYME au comptoir (un flacon vendu à quelqu'un qui
   passe). Aucune fiche, aucun nom — et c'est légitime, personne n'a à décliner
   son identité pour acheter un sérum.

   `allowPassage` : la cliente DE PASSAGE, qui elle reçoit un geste. Son rituel
   doit compter dans la production du maître, donc il lui faut une fiche — mais
   deux champs suffisent, et le comptoir ne doit pas quitter son écran pour les
   saisir. Voir `Client.dePassage`. */
/* ══ LES DEUX PORTES D'UN NUMÉRO — 15 septembre 2026 ═════════════════

   « Que le bouton téléphone et app apparaissent sur Clientes exactement comme
   sur Carnet » (Yéman).

   UN SEUL COMPOSANT, DEUX ÉCRANS. « Exactement pareil » ne se tient pas en
   recopiant : la copie diverge au premier réglage — celle qu'on corrige, et
   l'autre. La Maison a déjà payé cette leçon sur la devise, sur le glyphe
   WhatsApp, sur le format des jours.

   LE TRÔNE D'ABORD, L'APPLICATION ENSUITE, et la seconde est plus discrète :
   c'est l'ordre voulu, et la taille le dit sans qu'on ait à l'écrire. Ce
   qu'on perd en sortant se dit au survol — un message écrit dans
   l'application n'entre pas dans le fil de la Maison.

   `stopPropagation` DANS LES DEUX : ces pastilles vivent dans des lignes
   cliquables (une fiche, un rendez-vous), et ouvrir la ligne au passage
   serait la faute la plus agaçante de l'écran. */
export function PortesWhatsApp({ phone }: { phone?: string }) {
  const versLeTrone = cheminDeLaConversation(phone);
  if (!versLeTrone) return null;
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: '100%' }}>
      <Link
        className="trc-wa"
        to={versLeTrone}
        onClick={stop}
        title="Ouvrir sa conversation dans le Trône"
      >
        <span className="trc-wa__num">{phone}</span>
      </Link>
      <a
        className="trc-wa trc-wa--app"
        href={lienWaMe(phone) ?? '#'}
        target="_blank"
        rel="noreferrer"
        onClick={stop}
        title="Ouvrir l’application WhatsApp. Ce qui s’y écrit n’entre pas dans le fil de la Maison."
      >
        <span className="trc-wa__num">app</span>
      </a>
    </span>
  );
}

export function ClientPicker({
  value,
  onChange,
  placeholder = 'Rechercher une cliente…',
  allowWalkIn = false,
  allowPassage = false,
  caseUnique,
}: {
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  allowWalkIn?: boolean;
  allowPassage?: boolean;
  /** LA CASE UNIQUE DU « + RDV » — 24 octobre 2026. La même case trouve
      aussi les prestations, et se vide après un choix : la cliente se lit
      dans la rangée « Qui ? », pas dans la case. */
  caseUnique?: {
    prestations: (q: string) => { id: string; nom: string; detail: string }[];
    onPrestation: (id: string) => void;
    /** LA PHRASE ENTIÈRE (24 octobre 2026) : ce que la case propose de tout
        poser d'un geste, une ligne par cliente reconnue. */
    phrase?: (q: string) => { cle: string; titre: string; detail: string; onPose: () => void }[];
  };
}) {
  const clients = useBranchClients();
  const { branch } = useBranch();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  /* null = menu ; objet = le petit formulaire de passage, ouvert par-dessus. */
  const [passage, setPassage] = useState<{ name: string; phone: string } | null>(null);
  /* « Comment nous avez-vous connus ? », facultatif, d'un toucher (audit B5, 1er décembre 2026). */
  const [connuePar, setConnuePar] = useState<ConnuePar | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const selected = clients.find((c) => c.id === value);
  const digits = (s: string) => s.replace(/\D/g, '');
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const q = query.trim();
  const qn = norm(q);
  const qd = digits(q);
  /* TOUT le CRM, trié : le menu défile. Aucun plafond — taper les premières lettres
     filtre par nom (insensible aux accents : « agnes » trouve « Agnès ») OU par
     téléphone. Le filtre téléphone ne s'applique QUE si la recherche contient des
     chiffres — sinon `digits(c.phone).includes('')` renvoie vrai pour TOUTES les
     clientes et le filtre par nom ne servait à rien (le bug « rien ne se filtre »). */
  /* SANS RIEN TAPER, LES RÉGULIÈRES SEULEMENT — 4 octobre 2026. Les autres
     (passantes, sorties, jamais venues) reviennent dès la première lettre ou
     le premier chiffre : la recherche, elle, parcourt tout le carnet. */
  const [rituelsDuMenu] = useAppointments();
  const regulieres = useMemo(() => tetesRegulieres(clients, rituelsDuMenu, todayISO()), [clients, rituelsDuMenu]);
  const { results, cachees } = useMemo(() => {
    const base = q
      ? clients.filter((c) => norm(c.name).includes(qn) || (qd !== '' && digits(c.phone).includes(qd)))
      : clients.filter((c) => regulieres.has(c.id));
    return {
      results: [...base].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      cachees: q ? 0 : clients.length - base.length,
    };
  }, [clients, q, qn, qd, regulieres]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) { setOpen(false); setPassage(null); }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  /* Ce qui est déjà tapé n'est pas perdu : des chiffres remplissent le
     téléphone, des lettres le prénom. Le comptoir a commencé à chercher — il
     ne recommence pas parce que la fiche n'existait pas. */
  const ouvrePassage = () => {
    const chiffres = digits(q);
    setPassage({
      name: chiffres === q ? '' : q,
      phone: chiffres.length >= 4 ? q.trim() : `${branch.dial} `,
    });
  };

  /* LA GARDE ANTI-DOUBLON (14 août — la Jade en double chez Ruth). Le petit
     formulaire créait sans regarder le carnet : taper le nom d'une tête déjà
     inscrite ouvrait une SECONDE fiche — deux Jade, deux suivis, deux comptes.
     Même nom (aplati, sans accents) ou même téléphone → on PROPOSE la fiche
     existante au lieu de la doubler. « Créer quand même » reste offert : les
     homonymes existent, mais ils se créent les yeux ouverts. */
  const [deja, setDeja] = useState<Client | null>(null);

  const enregistrePassage = (force = false) => {
    const nom = (passage?.name ?? '').trim();
    if (!nom) return;
    if (!force) {
      const plat = (s: string) => norm(s).replace(/\s+/g, ' ').trim();
      const telSaisi = digits(passage?.phone ?? '');
      const trouve = clients.find((c) => !c.archived
        && (plat(c.name) === plat(nom)
          || (telSaisi.length >= 8 && digits(c.phone) === telSaisi)));
      if (trouve) { setDeja(trouve); return; }
    }
    const c = clienteDePassage({
      branchId: branch.id,
      name: nom,
      phone: passage?.phone,
      /* SA VILLE NE SE DEVINE PAS non plus au comptoir : la cliente de
         passage vient d'ailleurs aussi souvent que du quartier. */
      city: '',
      since: todayISO(),
      /* Elle entre par le seuil comme les autres — le persona dit son goût, pas
         son statut ; les deux notions ne se remplacent pas. */
      persona: ensureInitiePersona(),
    });
    clientsStore.set((prev) => [...prev, { ...c, ...reponseDuComptoir(connuePar, momentDuSalon().jour) }]);
    setConnuePar(null);
    onChange(c.id);
    setDeja(null);
    setPassage(null);
    setOpen(false);
    setQuery('');
  };

  /* La tête existante est prise telle quelle — c'est le geste attendu. */
  const prendreExistante = () => {
    if (!deja) return;
    onChange(deja.id);
    setDeja(null);
    setPassage(null);
    setOpen(false);
    setQuery('');
  };

  const display = open ? query : caseUnique ? '' : selected?.name ?? (value === 'walkin' && allowWalkIn ? 'Vente au comptoir' : '');
  const prestationsVues = caseUnique && q ? caseUnique.prestations(q) : [];
  const phraseVue = caseUnique?.phrase && q ? caseUnique.phrase(q) : [];
  const poseLaPhraseVue = (p: { onPose: () => void }) => { p.onPose(); setQuery(''); setOpen(false); };
  /* UNE PREMIÈRE VENUE S'INSCRIT D'ICI. Dans la case unique, une fois
     quelque chose tapé, l'offre descend sous les réponses : taper « retw »
     cherche un retwist, pas une cliente nommée « retw ». */
  const nomTape = caseUnique && q && /\p{L}/u.test(q) ? q : '';
  const offrePassage = allowPassage && (
    <button type="button" className="trc-clientpick__opt" onClick={ouvrePassage}>
      <span className="trc-clientpick__n">{nomTape ? `＋ Nouvelle cliente « ${nomTape} »` : '＋ Cliente de passage'}</span>
      <span className="trc-clientpick__m">prénom + téléphone</span>
    </button>
  );

  return (
    <div className="trc-clientpick" ref={wrapRef}>
      <input
        className="mnd-input"
        value={display}
        placeholder={placeholder}
        onFocus={() => { setOpen(true); setQuery(''); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          /* Entrée pose la phrase lue, quand il y en a une. */
          if (e.key === 'Enter' && phraseVue.length) { e.preventDefault(); poseLaPhraseVue(phraseVue[0]); }
        }}
      />
      {open && passage && (
        <div className="trc-clientpick__menu trc-passage" role="dialog" aria-label="Cliente de passage">
          <div className="trc-passage__head">
            Cliente de passage, prénom et téléphone, rien de plus.
          </div>
          <input
            className="mnd-input"
            autoFocus
            value={passage.name}
            placeholder="Prénom"
            aria-label="Prénom de la cliente de passage"
            onChange={(e) => { setPassage({ ...passage, name: e.target.value }); setDeja(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enregistrePassage(); } }}
          />
          <input
            className="mnd-input"
            value={passage.phone}
            placeholder="Téléphone"
            inputMode="tel"
            aria-label="Téléphone de la cliente de passage"
            onChange={(e) => { setPassage({ ...passage, phone: e.target.value }); setDeja(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enregistrePassage(); } }}
          />
          <ConnueParDUnToucher valeur={connuePar} onChange={setConnuePar} compact />
          {deja && (
            <div style={{ border: '1px solid var(--copper-300)', borderLeft: '3px solid var(--color-copper)', borderRadius: 2, background: 'var(--copper-50, #f9efe7)', padding: '10px 12px' }}>
              <div style={{ fontSize: 12.5, color: 'var(--color-indigo)', lineHeight: 1.5 }}>
                Cette tête est déjà au carnet, <b style={{ fontWeight: 600 }}>{deja.name}</b>
                {deja.phone ? ` · ${deja.phone}` : ''}.
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <Button size="sm" variant="copper" onClick={prendreExistante}>Prendre sa fiche</Button>
                <Button size="sm" variant="ghost" onClick={() => enregistrePassage(true)}>Créer quand même · homonyme</Button>
              </div>
            </div>
          )}
          <div className="trc-passage__foot">
            <button type="button" className="trc-passage__cancel" onClick={() => { setPassage(null); setDeja(null); }}>Annuler</button>
            <Button variant="copper" onClick={() => enregistrePassage()} disabled={!passage.name.trim()}>Enregistrer</Button>
          </div>
          <div className="trc-passage__note">
            Son rituel comptera au chiffre et à la production du maître. Elle
            restera hors des têtes actives et des relances jusqu’à sa 2ᵉ venue.
          </div>
        </div>
      )}
      {open && !passage && (
        <div className="trc-clientpick__menu" role="listbox">
          {phraseVue.map((p) => (
            <button key={p.cle} type="button" className="trc-clientpick__opt trc-clientpick__opt--phrase" onClick={() => poseLaPhraseVue(p)}>
              <span className="trc-clientpick__n">{p.titre}</span>
              <span className="trc-clientpick__m">{p.detail}</span>
            </button>
          ))}
          {!(caseUnique && q) && offrePassage}
          {allowWalkIn && (
            <button type="button" className="trc-clientpick__opt" onClick={() => { onChange('walkin'); setOpen(false); }}>
              <span className="trc-clientpick__n">Vente au comptoir</span>
              <span className="trc-clientpick__m">sans fiche</span>
            </button>
          )}
          {results.map((c) => (
            <button key={c.id} type="button" className="trc-clientpick__opt" onClick={() => { onChange(c.id); setOpen(false); }}>
              <span className="trc-clientpick__n">{c.name}</span>
              <span className="trc-clientpick__m">
                {estDePassage(c) ? 'de passage · ' : ''}{c.phone || c.city}
              </span>
            </button>
          ))}
          {prestationsVues.length > 0 && (
            <>
              <div className="trc-svpick__grp">Prestations</div>
              {prestationsVues.map((p) => (
                <button
                  key={`sv-${p.id}`}
                  type="button"
                  className="trc-clientpick__opt"
                  onClick={() => { caseUnique?.onPrestation(p.id); setQuery(''); setOpen(false); }}
                >
                  <span className="trc-clientpick__n">{p.nom}</span>
                  <span className="trc-clientpick__m">{p.detail}</span>
                </button>
              ))}
            </>
          )}
          {results.length === 0 && prestationsVues.length === 0 && phraseVue.length === 0 && (
            <div className="trc-clientpick__empty">
              {caseUnique && q
                ? `Ni cliente ni prestation ne répond à « ${q} ».`
                : <>Aucune cliente, {q ? 'affinez la recherche' : 'ajoutez-en une'}.</>}
            </div>
          )}
          {caseUnique && q && !phraseVue.length && offrePassage}
          {cachees > 0 && (
            <div className="trc-clientpick__empty">
              {cachees} autre{cachees > 1 ? 's' : ''} tête{cachees > 1 ? 's' : ''} (de passage, sorties, jamais venues) : tapez un nom ou un numéro.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Ce qu'il y a derrière un chiffre ----------
   Un indice du pilotage (un KPI, une barre, une part de camembert) n'est jamais
   qu'une somme : cette modale montre les lignes qui la composent, et chaque ligne
   qui porte une facture l'ouvre. Partagée par le Tableau de bord et Analytics —
   deux écrans, un seul geste. */

export type DrillRow = {
  date?: string; who: string; sub?: string; amount?: number;
  /** La ligne ouvre sa facture. */
  invoiceId?: string;
  /** …ou creuse d'un cran (une semaine s'ouvre sur un jour). Prime sur `invoiceId`. */
  onOpen?: () => void;
};
export type Drill = { title: string; sub?: string; rows: DrillRow[]; total?: number };

export function DrillModal({ drill, onClose }: { drill: Drill; onClose: () => void }) {
  const navigate = useNavigate();
  const { currency } = useBranch();
  return (
    <Modal title={drill.title} onClose={onClose} width={620}>
      {drill.sub && <div className="mnd-muted" style={{ fontSize: 12, marginBottom: 12 }}>{drill.sub}</div>}
      {drill.rows.length === 0 ? (
        <div className="trc-empty">Rien à montrer ici.</div>
      ) : (
        <div style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {drill.rows.map((r, i) => {
            const body = (
              <>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, color: 'var(--ink)' }}>{r.who}</div>
                  {r.sub && <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: 2 }}>{r.sub}</div>}
                </div>
                <div style={{ textAlign: 'right', flex: 'none' }}>
                  {r.amount !== undefined && (
                    <div className="mnd-serif" style={{ fontSize: 15, color: 'var(--color-indigo)' }}>
                      {fmtMoney(r.amount, currency)}
                    </div>
                  )}
                  {r.date && <div className="mnd-muted" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{frShortAn(r.date)}</div>}
                </div>
              </>
            );
            /* `border: none` d'abord, puis la seule bordure qu'on garde :
               l'inverse annulerait le trait sur les lignes-boutons. */
            const st = {
              display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
              gap: 12, padding: '9px 0',
              width: '100%', textAlign: 'left' as const, background: 'none',
              border: 'none', borderBottom: '1px solid var(--hairline)',
              font: 'inherit', color: 'inherit',
            };
            /* La ligne s'ouvre sur sa facture, ou creuse d'un cran. Une fidélisée
               ou un rituel jamais encaissé n'a ni l'un ni l'autre : elle reste une
               ligne plutôt qu'un bouton qui ne mène nulle part. */
            const open = r.onOpen ?? (r.invoiceId ? () => { onClose(); navigate(`/factures?id=${r.invoiceId}`); } : null);
            return open ? (
              <button
                key={`${r.who}-${r.date ?? ''}-${i}`}
                style={{ ...st, cursor: 'pointer' }}
                title={r.invoiceId && !r.onOpen ? 'Ouvrir la facture' : 'Voir le détail'}
                onClick={open}
              >
                {body}
              </button>
            ) : (
              <div key={`${r.who}-${r.date ?? ''}-${i}`} style={st}>{body}</div>
            );
          })}
        </div>
      )}
      {drill.total !== undefined && drill.rows.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--color-argile)' }}>
          <span style={{ fontSize: 11, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Total</span>
          <span className="mnd-serif" style={{ fontSize: 22, color: 'var(--color-indigo)' }}>{fmtMoney(drill.total, currency)}</span>
        </div>
      )}
    </Modal>
  );
}
