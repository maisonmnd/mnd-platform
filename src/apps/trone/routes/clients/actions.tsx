import { sansLaVisite } from '../../../../shared/reprise-nue';
import { suiteImposee } from '../../../../shared/retouche-comprise-pur';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Field, Input, Modal, Select, toast, alerte, demande } from '../../../../ds/components';
import { useStaff as useMaTeteAuComptoir } from '../../../../shared/auth';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney, rateToXof } from '../../../../shared/currency';
import { CURRENCIES } from '../../../../shared/geo';
import { useSettings } from '../../../../shared/settings';
import { dateDeLaReprise } from '../../../../shared/cadence';
import { useClients, clientsStore, useFamilies, familiesStore, aUnPrixConvenu } from '../../../../shared/clients';
import { appointmentsStore, useAppointments, apptPayeurId, apptPaidXof, venuesHonorees, type Appointment, type ApptPayment } from '../../../../shared/agenda';
import { useCategories, fondeLaCouronne, servicesStore, type Service, useProducts, type LongueurId } from '../../../../shared/catalog';
import { joursDeLaTete } from '../../../../shared/clients';
import { estUnCodeDuJour, remiseDeFactureAReporter, remiseDuComptoirEcrite, remiseDuComptoirRendue } from '../../../../shared/offres-pur';
import { invoicesStore, cashboxesStore, useCashboxes, caissesPourLaDate, invoiceTotal, ligneNetXof, usePaymentMethods, cashboxCurrency, nouvelleFacture, ligneFacture, useCredits, creditMovementsStore, creditBalanceOf, invoiceReglements, invoiceRegleXof, invoiceSoldee, useInvoices, quiEncaisse, type Invoice, type InvoiceLine, type InvoicePayment, type PaymentMethod, type CreditHolder, ligneProduit, lignesDuRituelPiece } from '../../../../shared/finance';
import { detailDuForfait } from '../../../../shared/kids';
import { holderOf, payerClientIdOf, estDependant } from '../../../../shared/accounts';
import { venteGamme, fichePourGamme, stockDe, useMouvementsStock } from '../../../../shared/stock';
import { sortLesArticlesVendus } from '../../../../shared/attentions';
import { AvantDePartir } from './AvantDePartir';
import { AuBonMoment, useLaGammeAuBonMoment } from './LaGammeAuBonMoment';
import { noteLaProposition } from '../../../../shared/la-gamme-au-bon-moment-pur';
import { gammePayeeSurSesPieces, graveLesLignesReglees, ligneNetteXof, lignesARegler, piecesDuRendezVous } from '../../../../shared/gamme';
import { useLaGammePayeeRegravee } from './gamme-payee';
import { duDuCompte, peutPartirDevant, tetesDuCompte } from '../../../../shared/compte';
import { useModelBands, useBandSets, pricingOf, personalPriceXof, splitByWeights, francsDuGeste } from '../../../../shared/pricing';
import { pointsRateStore, pointsHistoryStore, pointsEnabledStore, estDuCercle, cercleSeuilStore, offersStore } from '../../../../shared/offers';
import { uid } from '../../../../shared/store';
import { sameName, normName } from '../../../../shared/text';
import { addTipPartage, repartirPourboire, retirerPourboiresDesFactures, PART_POURBOIRE_DEFAUT } from '../../../../shared/tips';
import { pourboireDejaRecu } from '../../../../shared/pourboire-du-rituel';
import { poseLesMissionsDuRituel, retireLesMissionsDuRituel } from '../../../../shared/missions-prestataires';
import { ditLesMissionsRetirees } from '../../../../shared/missions-prestataires-pur';
import { Link } from 'react-router-dom';
import { autoConfigStore, automationsActiveStore, REVIEW_LINK_DEFAUT, lienPaiementMomo, MOMO_QR_DEFAUT, MOMO_MARCHAND_DEFAUT } from '../equipe/data';
import { AuComptoir, type Grand } from './AuComptoir';
import { MOYEN_CARTE_KKIAPAY, PANNE_RETENUE_MS, RAILS, autresMoyens, fraisKkiapayDeCarteXof, heureDite, leChoixDuMoyen, type LeChoix, type Rail, type Voie } from '../../../../shared/choix-du-moyen-pur';
import { kkiapayPeutSOuvrir } from '../../../../shared/kkiapay-widget';
import { supabase } from '../../../../shared/supabase';
import { PayerParKkiapayAuTrone, QrDuReglementEnLigne } from './KkiapayAuTrone';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY_EN_LIGNE } from '../../../../shared/regler-la-seance-pur';
import { CAISSE_MTN_COLLECTION, estUnNumeroMtn, msisdnDe } from '../../../../shared/collecte-mtn-pur';
import { signaleMtnFerme, signaleUnePanne, signaleUneReussite, useLaSanteDesMoyens } from './sante-des-moyens';
import { ReglementEnDirect } from './ReglementEnDirect';
import { AccordAuComptoir } from './AccordDesNouvelles';
import { DevisEnDirect } from './DevisEnDirect';
import { ConfirmeParMtn } from './ConfirmeParMtn';
import { PayerParMtnAuTrone } from './PayerParMtnAuTrone';
import { signeLeMessage } from '../../../../shared/identite';
import { consommerPourRituel, rembobinerRituel, retirerParReferences } from '../../../../shared/stock';
import { locksComptes } from '../../../../shared/achats-simples-pur';
import { detacherFacture } from '../../../../shared/laboratoire';
import { useStaff, adresseDe, contratPourLaDate, plansStore, subscribersStore } from '../equipe/data';
import { offreDesPlacesDuRdv } from './places-au-trone-pur';
import { Toggle } from '../equipe/ui';
import '../equipe/equipe.css'; // styles du Toggle partagé (tre-toggle)
import {
  apptLabel, apptServices, apptNetXof, apptTotalXof, apptDueXof, svcPriceForAppt, remiseDeLigne, forfaitTauxPct, frShort, todayISO, useServicesById, addDaysISO,
  ChampDeDate, frShortAn, tarifsDuRituel, prixAFiger, rituelDeshonore,
} from './_shared';
import { cheminDeLaConversation } from '../../../../shared/conversations';
import { appelDe, prenomDUsage } from '../../../../shared/civilite';
import { phraseEncaisserLeTiers } from '../../../../shared/le-moment-en-trois-pur';
import { detailDuService } from '../../../../shared/le-moment-detail-pur';
import { DetailDuMoment } from './DetailDuMoment';
import { RattacherUneCarte } from '../vente/RattacherUneCarte';
import { PanneauMndPay } from '../vente/MndPay';
import { CAISSE_MND_PAY, estLaCaisseFedaPay, moyenDeLaPiece, tapGoOuvert, type DemandeMndPay, type MoyenMndPay } from '../../../../shared/mnd-pay-pur';
import { mndPayOuvert, useSaitTapGo } from '../../../../shared/mnd-pay';
import { useEnvoiDeLaPiece } from '../vente/envoi-de-la-piece';
import { ditLaPiecePartie, pieceDejaPartie } from '../../../../shared/une-piece-un-message-pur';
import { rdvsDuFoyerLeJour } from '../../../../shared/facture-du-foyer-pur';
import { argentHorsDuCarnet, versementsAInscrireAuCarnet } from '../../../../shared/caisse-du-versement';
import { ditCeQuiManque, familleDeTrace, traceAEcrire, traceSuffit, type TraceDuMoyen } from '../../../../shared/trace-du-moyen-pur';
import { ChampsDeLaTrace } from '../vente/TraceDuMoyen';
import { NOTE_FRAIS_DE_CARTE, estLigneDeFraisDeCarte, fraisDeCarteXof, ligneDesFraisDeCarte, tauxDit } from '../../../../shared/frais-de-carte-pur';
import { tauxDe, tauxDuChoix } from '../../../../shared/frais-des-moyens-pur';
import { caissesPourCorriger } from '../../../../shared/tri-des-caisses-pur';
import {
  CAISSE_ANNEES_PASSEES, anneeDe, avecLesMoyensDeLaMaison, caisseProposee, caissesAuChoix, deviseDuMoyen, estAnneeAnterieure, MOYEN_MOMO_PRIVE, MOYEN_KKIAPAY,
  familleDuMoyen, peutChangerLaCaisse, poseLaCaisse, prenomDe, type CaisseProposee,
} from '../../../../shared/caisses-des-caissiers-pur';
import { identiteCourante } from '../../../../shared/journal';
import { useEstDirection } from '../_vie';
import { methodeDuMoyenLu, noteDeLaCapture, type MoyenLu } from '../../../../shared/ia-capture-pur';
import { DeposerUneCapture } from '../vente/DeposerUneCapture';
import { SonProchainRituel } from '../vente/SonProchainRituel';
import { PREMIERE_VISITE_DIT, PREMIERE_VISITE_TITRE } from '../../../../shared/la-deuxieme-visite-pur';
import { jourEnLettres } from '../../../../shared/calendrier';
import { heureDuMessage } from '../../../../shared/salle-des-envois';
import { proposeLaProchaineSeanceApresLHonneur } from '../../../../shared/messages-de-l-abonnee';

/* Actions transverses Clients & Agenda : fidélité (points Cercle) + encaissement d'un RDV. */

/* ---------- Fidélité — points attribués à l'honneur d'un RDV ---------- */

/** Attribue les points Cercle MND correspondant à un montant (1 point / `taux` F).
    N'écrit RIEN tant que le programme n'est pas activé (Cercle MND). */
export function awardLoyalty(clientId: string, amountXof: number, label: string): number {
  if (!pointsEnabledStore.get()) return 0;
  const rate = pointsRateStore.get() || 100;
  const pts = Math.max(0, Math.floor(amountXof / rate));
  if (pts <= 0 || !clientId) return 0;
  const client = clientsStore.get().find((c) => c.id === clientId);
  clientsStore.set((prev) =>
    prev.map((c) => (c.id === clientId ? { ...c, loyaltyPoints: (c.loyaltyPoints ?? 0) + pts } : c)),
  );
  pointsHistoryStore.set((prev) => [
    { id: `pt-${uid()}`, clientId, clientName: client?.name ?? '—', label, pts, at: new Date().toISOString() },
    ...prev,
  ]);
  return pts;
}

/** Passe un RDV à « honoré » et attribue les points Cercle une seule fois.

    LE CERCLE SE GAGNE AU 3ᵉ PASSAGE. Un passage ne l'ouvre pas : ce qui se donne
    à tout le monde ne récompense personne. On compte donc ses venues AVANT
    d'écrire — celle-ci comprise, puisqu'elle a lieu — et on n'attribue rien tant
    que le seuil n'est pas atteint. Les deux premières venues ne sont pas
    créditées après coup : elle entre au 3ᵉ passage, elle gagne à partir de là. */
/** LA REPRISE POSÉE À LA CLÔTURE — 3 septembre 2026.

    « Lorsque je finis un RDV pour une cliente, est-ce que le RDV suivant, selon
    la programmation 4, 6, 8 ou 10 semaines, une fois coché, peut
    automatiquement poser le RDV suivant ? » (Yéman).

    QUATRE GARDES, ET CHACUN A SA RAISON :
    · une cadence doit SE LIRE — posée à la main, ou OBSERVÉE sur au moins
      deux venues (jamais passage ni diaspora sans rythme posé) — et la fiche
      ne doit pas avoir COUPÉ la reprise (`sansRepriseAuto`). Depuis le
      9 septembre, le oui est le défaut : « que ça reprogramme
      automatiquement le prochain rendez-vous » (Yéman) — c'est le refus qui
      se coche, tête par tête.
    · elle ne doit AVOIR AUCUN RENDEZ-VOUS À VENIR. Sinon marquer honoré un
      rituel de la semaine dernière lui en poserait un second, et l'agenda
      compterait deux fois la même tête.
    · le rituel doit porter des prestations : on reprend ce qu'on a fait.
    · RIEN NE SE POSE DEUX FOIS pour le même rituel (`repriseDe`), quoi qu'il
      arrive — ré-honorer un rituel déjà clos est un geste courant, et il ne
      doit rien créer.

    LA DATE SE COMPTE DEPUIS LE RITUEL, jamais depuis le clic : marquer honoré
    trois jours plus tard décalerait la reprise d'autant, et la cadence
    dériverait d'un mois par an sans que personne ne comprenne pourquoi. */
export type ReprisePosee = { pose?: Appointment; raison?: string };


/* ══ UNE SEULE REMISE À LA VISITE SUIVANTE — 4 novembre 2026 ══════════════
   La place limitée appartient au jour qu'elle a pris : sa marque (le code et
   l'offre d'un jour de la venue, et l'écart « Ne pas l'appliquer ») ne passe
   pas à la suite, qui se rejuge à sa date. `sansLaVisite` la gardait : la
   reprise d'un rendez-vous à −15 % aurait compté une place prise au plein
   tarif, puis repris la remise à sa réouverture. La remise famille, elle, ne
   suit plus une tête passée aux prix convenus, ni abonnée à la date de la
   suite : la carte « Son prochain rituel » la rejuge à la date de sa place
   (`famPctDeLaTete`), au tarif de sa tête, sans rien recopier de la visite
   (4 novembre 2026 ; `laFamilleQuiSuitLaTete`, qui recopiait les francs de
   la visite pour la reprise d'office, s'en va avec elle). */
function sansLaPlaceDuJour(appt: Appointment): Partial<Appointment> {
  const offres = offersStore.get();
  return estUnCodeDuJour(appt.codeOffre, offres) || !!offreDesPlacesDuRdv(appt, offres)
    ? { codeOffre: undefined, offreId: undefined, horsOffreDuJour: undefined }
    : {};
}

/* ══ LA REPRISE N'EST PLUS POSÉE D'OFFICE · 4 novembre 2026 ═══════════════
   « Dans le parcours du rendez-vous des clients, quand on finit d'encaisser
   le paiement, j'aimerais voir la date du prochain rendez-vous à l'écran,
   qu'il soit validé, et pouvoir le modifier au besoin » (Yéman ; maquette
   `public/maquette-prochain-rituel-a-l-encaissement.html`, v2, tranchée au
   sélecteur). PROPOSÉ, VALIDÉ D'UN TOUCHER : la clôture ne pose plus rien.
   La carte « Son prochain rituel » (vente/SonProchainRituel.tsx) le propose
   après l'encaissement (« C'est réglé »), à la Caisse, et quand on marque un
   rituel honoré au Carnet ou au tableau de bord ; un toucher le pose.

   `poseLaReprise` reste parce que le sélecteur de statut de la fenêtre du
   rendez-vous l'appelle encore : elle ne pose plus rien et ne dit rien. Les
   gardes d'hier servent la carte : `pourquoiPasDeRepriseIci` et
   `prochainDejaPose` (reprise-nue), `suiteImposee` (après VÈKPÈ, La Retouche
   comprise), `sansLaVisite` et `sansLaPlaceDuJour` (rien du jour ne suit). */
export function poseLaReprise(_appt: Appointment): ReprisePosee {
  return {};
}

/** LA SUITE QU'IMPOSE CE RITUEL, construite pour la carte (10 octobre 2026,
    « la création appelle sa retouche ») : après une création VÈKPÈ, La
    Retouche comprise à quatre semaines, offerte ; après elle, la première
    venue. Rien n'est écrit ici : la carte la pose d'un toucher. `null` : la
    suite ordinaire, son rituel habituel, s'applique. */
export function laSuiteImposeeDuRituel(appt: Appointment): { suite: Appointment; date: string; semaines: number } | null {
  if (!appt.clientId || appt.serviceIds.length === 0) return null;
  const cliente = clientsStore.get().find((c) => c.id === appt.clientId);
  if (!cliente) return null;
  const catalogue = servicesStore.get();
  const imposee = suiteImposee(appt, (id) => { const sv = catalogue.find((s) => s.id === id); return !!sv && fondeLaCouronne(sv); }, catalogue);
  if (!imposee) return null;
  const date = dateDeLaReprise(appt.date, imposee.semaines, joursDeLaTete(cliente));
  const suite: Appointment = {
    ...sansLaVisite(appt),
    /* La place limitée ne suit pas (4 novembre 2026) ; la famille non plus,
       ici comme avant : la Retouche comprise est offerte. Ni le lien de
       règlement, ni le foyer, ni la place tenue de la visite. */
    ...sansLaPlaceDuJour(appt),
    lienDeReglement: undefined, lienDuFoyer: undefined, tenue: undefined, hermine: undefined, poseePar: undefined,
    remiseFamille: undefined, remiseFamilleXof: undefined,
    id: `ap-${uid()}`,
    date,
    status: 'confirmé',
    source: 'trone',
    repriseDe: appt.id,
    serviceIds: imposee.serviceIds,
    mains: undefined,
    dureeMin: imposee.dureeMin,
    remisesLignes: imposee.remisesLignes,
    retoucheComprise: imposee.retoucheComprise,
    sinsinOffert: imposee.sinsinOffert,
    note: imposee.note,
  } as Appointment;
  return { suite, date, semaines: imposee.semaines };
}

export function honorAppointment(
  appt: Appointment,
  byId: Map<string, Service>,
  /* MUET quand un autre écran annonce le geste : l'encaissement dit « réglé,
     rituel honoré, reprise posée » en une seule ligne, plutôt que deux
     bandeaux qui se chevauchent. */
  opts: { muet?: boolean; caisse?: string } = {},
): { points: number; reprise: ReprisePosee } {
  /* ══ ON N'HONORE PAS CE QUI N'A PAS EU LIEU — 4 octobre 2026 ══════════════
     Nadège K. : sa reprise du 5 décembre honorée le 3 octobre à 15 h 10 a posé
     celle du 6 février, honorée sept secondes plus tard, qui a posé celle du
     10 avril. Seul l'encaissement refusait un rituel daté de demain ; le
     Carnet, le tableau de bord et l'écran d'encaissement passaient par ici
     sans garde. Le refus vit désormais ICI, pour tous les chemins. */
  if (appt.date > todayISO()) {
    if (!opts.muet) toast(`Le rituel du ${frShortAn(appt.date)} n’a pas encore eu lieu : il s’honore le jour venu.`);
    return { points: 0, reprise: { raison: 'ce rituel n’a pas encore eu lieu' } };
  }
  const total = apptNetXof(appt, byId);
  /* LES POINTS SUIVENT L'ARGENT. Un rituel offert reconnaît celle qui l'a payé,
     pas celle qui s'est assise : c'est elle qui a sorti les 110 000 F. Le rituel
     reste au parcours de la soignée — seule la reconnaissance change de main. */
  const beneficiaire = apptPayeurId(appt);
  /* LE CERCLE EST INDIVIDUEL, À PLEIN TARIF (25 août). Les points ne se gagnent
     que sur SA PROPRE venue : un rituel réglé pour un membre du foyer nourrit le
     Foyer, pas le Cercle de la payeuse (`estVenuePropre`). Une tête à prix
     convenu — sa reconnaissance est déjà son prix — et une tête dépendante n'en
     gagnent pas. On compte SES venues (par tête, pas par la payeuse), celle-ci
     comprise, sauf si un autre de SES rituels du même jour l'a déjà comptée. */
  const acquises = appointmentsStore.get();
  const beneficiaireClient = clientsStore.get().find((c) => c.id === beneficiaire);
  const families = familiesStore.get();
  const estVenuePropre = appt.clientId === beneficiaire;
  const dejaSaVenue = acquises.some((a) =>
    a.id !== appt.id && a.status === 'honoré' && a.date === appt.date && a.clientId === beneficiaire);
  const venues = venuesHonorees(acquises, beneficiaire, false) + (estVenuePropre && !dejaSaVenue ? 1 : 0);
  const eligible = estVenuePropre
    && !!beneficiaireClient
    && !aUnPrixConvenu(beneficiaireClient)
    && !estDependant(beneficiaireClient, families)
    && estDuCercle(venues, cercleSeuilStore.get());

  const awarded = appt.pointsAwarded || !eligible
    ? 0
    : awardLoyalty(beneficiaire, total, `Rituel honoré · ${frShort(appt.date)}`);
  /* LE PRIX SE FIGE À L'HONNEUR — 9 octobre 2026. Un rendez-vous sans prix
     enregistré se lisait au tarif de sa tête tant qu'il était à venir ; une
     fois honoré, il retomberait sur la lecture d'avant (le prix de vitrine).
     `prixAFiger` lit la ligne du magasin ENCORE NON HONORÉE, dans la même
     écriture : le prix figé est celui que l'écran montrait. Un prix déjà
     enregistré n'est jamais touché. */
  appointmentsStore.set((prev) =>
    prev.map((a) => (a.id === appt.id ? { ...a, ...prixAFiger(a, byId), status: 'honoré', pointsAwarded: true } : a)),
  );
  /* LE STOCK SUIT LE GESTE. La recette des services consommés s'écrit au journal
     des mouvements (référence rdv:<id>) — une seule fois : ré-honorer un rituel
     déjà consommé ne reconsomme rien. Un service sans recette ne décrémente
     rien, sans erreur. Voir shared/stock.ts. */
  consommerPourRituel({
    id: appt.id, branchId: appt.branchId, serviceIds: appt.serviceIds,
    /* Une recette « selon ses locks » se calcule sur SA tête (1er décembre 2026). */
    locks: locksComptes(clientsStore.get().find((c) => c.id === appt.clientId)?.lockCount),
  }, todayISO());

  /* ══ LA MISSION DU PRESTATAIRE NAÎT ICI — 1er novembre 2026 ═════════════
     « Quand Hermine ou Ziadath travaille, c'est forcément une mission qu'elle
     a prise. Il faut créer la mission et le paiement, qui sont transférés en
     dépenses » (Yéman). Le rituel honoré donne sa mission à chaque prestataire
     extérieur dont une prestation y figure (sa fiche : ses prestations du
     catalogue, le prix convenu de chacune, son règlement), UNE FOIS par
     rendez-vous : ré-honorer ne redonne rien. « Payée le jour même », la
     charge sort de la caisse de l'encaissement (`opts.caisse`) et entre dans
     les Dépenses ; « à payer », elle attend le bouton Payer. Le mot se dit
     même en muet : aucun autre écran n'annonce ce fait-là. La règle :
     shared/missions-prestataires-pur.ts. */
  const missions = poseLesMissionsDuRituel(appt, (id) => byId.get(id)?.name, { caisse: opts.caisse });
  if (missions.dit) toast(missions.dit);

  /* ══ LA PROCHAINE SÉANCE PROPOSÉE À L'ABONNÉE — 8 novembre 2026 (lot 4 de
     l'abonnement refait). « Merci, Awa. Votre prochaine séance : samedi
     23 janvier 2027 à 9 h ? » avec « Oui, je réserve » et « Une autre date » :
     « un message qui vient ce jour-là parce qu'ils nous font confiance »
     (Yéman). Pour une séance de FORMULE seulement, DÉPOSÉ en salle d'attente
     (jamais un envoi direct), une seule fois par séance quel que soit le
     chemin de l'honneur (`prochaine-seance-<rdvId>`), et seulement si le
     modèle `prochaine_seance` est noté approuvé. La règle : shared/messages-
     de-l-abonnee-pur.ts ; le dépôt : shared/messages-de-l-abonnee.ts. Rien
     n'attend ce dépôt : le comptoir continue. */
  proposeLaProchaineSeanceApresLHonneur(appt);

  /* LA REPRISE NE SE POSE PLUS ICI (4 novembre 2026) : la clôture se tait,
     et la carte « Son prochain rituel » propose la suite, validée d'un
     toucher (voir `poseLaReprise`). */
  const reprise: ReprisePosee = {};

  /* ── LA COURONNE NAÎT ICI — 19 août 2026 ─────────────────────────
     Un rituel honoré qui porte une création VÈKPÈ inscrit la date de la
     couronne au profil (« Couronne depuis »), à la date DU RITUEL — pas du
     clic. SEULEMENT si la fiche n'en porte pas déjà une : une seconde
     création (refonte) ne rajeunit pas une couronne, et une date posée à la
     main reste la vérité de la Maison. C'est ce champ qui nourrit le
     Couronnement (jour 365) — il ne se remplissait qu'à la main, donc
     presque jamais. S'honore = a eu lieu : l'encaissement, lui, ne fonde
     rien (on peut payer d'avance une couronne qui n'est pas née). */
  if (appt.clientId && appt.serviceIds.some((id) => {
    const sv = byId.get(id);
    return sv && fondeLaCouronne(sv);
  })) {
    clientsStore.set((prev) => prev.map((c) => (c.id === appt.clientId && !c.crownSince
      ? { ...c, crownSince: appt.date }
      : c)));
  }
  return { points: awarded, reprise };
}

/* ══ ENCAISSER, C'EST HONORER — 13 septembre 2026 ═══════════════════════
   « Deux règles : encaisser va forcément avec honoré. Mais on peut honorer
   sans encaisser » (Yéman).

   LA MAISON DISAIT LE CONTRAIRE DEPUIS AOÛT : « encaisser ≠ honorer, on peut
   encaisser d'avance un rituel qui n'a pas encore eu lieu ». Au comptoir, cela
   faisait deux gestes pour une cliente qui paie en quittant le fauteuil, et le
   second s'oubliait : des rituels réglés restaient « confirmés », hors des
   venues, hors du Cercle, sans reprise posée.

   UN RITUEL DATÉ DE DEMAIN NE S'HONORE PAS pour autant. Honorer ce qui n'a pas
   eu lieu poserait sa reprise, consommerait sa recette et compterait une venue
   fantôme. L'écran le dit, et l'honneur attend le jour. L'ACOMPTE, lui, ne
   passe pas par ici : il se prend avant le rituel, par son propre chemin. */
export type HonneurDeLEncaissement = {
  etat: 'honore' | 'deja' | 'a-venir' | 'annule' | 'absent';
  reprise?: ReprisePosee;
  /** Les points du Cercle comptés par cet honneur (« C'est réglé » le dit). */
  points?: number;
};

export function honoreALEncaissement(
  apptId: string,
  byId: Map<string, Service>,
  opts: { muet?: boolean; caisse?: string } = {},
): HonneurDeLEncaissement {
  const a = appointmentsStore.get().find((x) => x.id === apptId);
  if (!a) return { etat: 'absent' };
  if (a.status === 'honoré') return { etat: 'deja' };
  if (a.status === 'annulé') return { etat: 'annule' };
  if (a.date > todayISO()) {
    if (!opts.muet) toast(`Le rituel du ${frShortAn(a.date)} n’a pas encore eu lieu : honorez-le le jour venu.`);
    return { etat: 'a-venir' };
  }
  const h = honorAppointment(a, byId, opts);
  return { etat: 'honore', reprise: h.reprise, points: h.points };
}

/* ══ HONORER SANS ENCAISSER, C'EST FACTURER — 4 octobre 2026 ══════════════
   « Je veux toujours un bouton honorer et payer, ou honorer et impayé, pour
   avoir une facture générée » (Yéman).

   Honorer et payer reste le geste d'« Encaisser ». Honorer sans payer
   laissait le rituel sans pièce : il n'apparaissait que dans « À facturer »,
   et la facture s'émettait à part, quand on y pensait. Les boutons qui
   honorent sans encaisser (Carnet, tableau de bord, écran d'encaissement)
   émettent désormais la pièce du même geste : « envoyée », à régler, au
   tarif de la tête quand l'écran le connaît. Un rituel qui ne doit rien
   (couvert, offert) n'a pas de pièce à réclamer : on n'en émet pas ici. */
export type HonneurFacture = { honore: boolean; facture?: Invoice; deja?: boolean; erreur?: string; reprise?: ReprisePosee };

export function honoreSansEncaisser(
  appt: Appointment,
  byId: Map<string, Service>,
  /* LE CONTEXTE TARIFAIRE ENTIER, plus seulement le prix plein — 9 octobre
     2026 : la pièce porte aussi le geste offert sur sa ligne (« Le Souffle,
     10 000 F, −100 % »), comme l'écran du rituel, au lieu d'en faire une
     remise globale que personne n'a consentie. */
  tarifs?: Pick<ReturnType<typeof tarifsDuRituel>, 'prixPlein' | 'gesteDe'>,
): HonneurFacture {
  const frais = appointmentsStore.get().find((a) => a.id === appt.id) ?? appt;
  if (frais.date > todayISO()) {
    toast(`Le rituel du ${frShortAn(frais.date)} n’a pas encore eu lieu : il s’honore le jour venu.`);
    return { honore: false };
  }
  const { reprise } = honorAppointment(frais, byId, { muet: true });
  const maj = appointmentsStore.get().find((a) => a.id === appt.id) ?? frais;
  let facture: Invoice | undefined;
  let deja = false;
  let erreur: string | undefined;
  if (apptDueXof(maj, byId) > 0) {
    const r = factureAEnvoyer(maj, byId, maj.branchId, tarifs?.prixPlein, tarifs?.gesteDe);
    if (r.ok) { facture = r.inv; deja = r.deja; } else erreur = r.erreur;
  }
  toast([
    'Rituel honoré',
    facture ? (deja ? `sa facture ${facture.number} attend déjà son règlement` : `facture ${facture.number} émise, à régler`) : '',
    erreur ? `facture non émise : ${erreur}` : '',
    reprise.pose ? `reprise posée le ${frShortAn(reprise.pose.date)} à ${reprise.pose.time}` : '',
  ].filter(Boolean).join(' · ') + '.');
  return { honore: true, facture, deja, erreur, reprise };
}

/* ══ LES PIÈCES DU FOYER — 27 octobre 2026 ═══════════════════════════════
   « La facture de N. et de son frère A. en un message, avec le total »
   (Yéman). Les rendez-vous du foyer ce jour-là (facture-du-foyer-pur.ts)
   donnent chacun SA pièce, au tarif de SA tête : `terminer` honore d'abord
   ceux qui ne le sont pas (le même geste que « Terminer la séance ») ; un
   rituel honoré qui doit encore donne sa pièce telle quelle. Un rituel qui
   ne doit rien n'en donne pas. L'envoi, lui, est `envoiDeLaPiece.foyer`. */
export function piecesDuFoyer(
  rdvs: readonly Appointment[],
  byId: Map<string, Service>,
  tarifsDe: (a: Appointment) => Pick<ReturnType<typeof tarifsDuRituel>, 'prixPlein' | 'gesteDe'>,
  o: { terminer: boolean },
): string[] {
  const ids: string[] = [];
  for (const a of rdvs) {
    const frais = appointmentsStore.get().find((x) => x.id === a.id) ?? a;
    if (frais.status === 'annulé') continue;
    if (frais.status !== 'honoré') {
      if (!o.terminer) continue;
      const h = honoreSansEncaisser(frais, byId, tarifsDe(frais));
      if (h.facture) ids.push(h.facture.id);
      continue;
    }
    if (apptDueXof(frais, byId) <= 0) continue;
    const t = tarifsDe(frais);
    const r = factureAEnvoyer(frais, byId, frais.branchId, t.prixPlein, t.gesteDe);
    if (r.ok) ids.push(r.inv.id);
    else toast(`Facture non émise : ${r.erreur}`);
  }
  return ids;
}

/** Les prénoms du foyer, pour le libellé du bouton : « Nathael et Aloys ». */
export function prenomsDuFoyer(rdvs: readonly Appointment[], clients: readonly { id: string; name: string }[]): string {
  const qui = [...new Set(rdvs.map((a) => (clients.find((c) => c.id === a.clientId)?.name ?? '').split(' ')[0]).filter(Boolean))];
  return qui.length > 1 ? `${qui.slice(0, -1).join(', ')} et ${qui[qui.length - 1]}` : qui.join('');
}

/* ══ DÉ-HONORER — 13 septembre 2026 ══════════════════════════════════════
   « Je veux pouvoir déshonorer un RDV » (Yéman).

   LE GESTE MANQUAIT, ET L'ÉCRAN Y RENVOYAIT : « s'il n'a pas eu lieu,
   dés-honorez-le au Carnet », disait l'annulation d'encaissement, alors que le
   Carnet n'offrait que « Marquer honoré ». Seul le sélecteur de statut de la
   fiche savait revenir en arrière, et il ne défaisait que le stock : les points
   du Cercle restaient acquis, la reprise posée à la clôture restait à l'agenda,
   la couronne née ce jour-là restait sur la fiche.

   DÉFAIRE CE QUE L'HONNEUR A FAIT, ET RIEN D'AUTRE. `honorAppointment` pose
   cinq choses : le statut, les points, la recette, la reprise, la couronne.
   On les reprend une à une, chacune avec sa garde :
   · les points, là où ils ont été donnés (`reverseHonorPoints`) ;
   · la recette revient au stock (`rembobinerRituel`, sans effet s'il n'y a rien) ;
   · LA REPRISE RESTE (14 novembre 2026, voir plus bas) : dé-honorer ne
     retire plus aucun rendez-vous ;
   · la couronne ne s'efface que si elle porte LA DATE DE CE RITUEL, et
     qu'aucun autre rituel honoré du même jour ne la fonde.

   ══ UN RENDEZ-VOUS NE DISPARAÎT PAS TOUT SEUL — 14 novembre 2026 ═══════
   « J'avais pris son RDV du 29 décembre depuis le 19 septembre, elle a reçu
   une confirmation et aujourd'hui le RDV a disparu » (Yéman, pour Carla B.).

   LA PANNE, LUE DANS LES TRACES. Le 19 septembre 2026, son rituel du
   7 novembre passe « honoré » d'avance ; la clôture pose sa reprise
   (26 décembre), déplacée à la main au 29, confirmée à Carla par WhatsApp.
   Treize minutes plus tard, le sélecteur de la fiche remet le rituel à
   « confirmé » : une demi-seconde après, la reprise est effacée. Elle était
   « restée nue » (rien de réglé), la seule garde d'alors ; déplacée,
   annoncée, attendue, elle ne comptait pour rien.

   LA RÈGLE : dé-honorer ne retire JAMAIS la reprise. Elle reste au Carnet,
   et l'écran le dit ; la retirer est un geste à la main (qui laisse sa
   marque `repriseRetiree`, elle ne revient pas). Un rendez-vous de trop se
   voit et s'efface ; un rendez-vous promis et effacé ne se voit qu'au jour
   où la cliente arrive. Éprouvé par `verifie-la-reprise-nue`.

   L'ARGENT NE SE TOUCHE PAS ICI. Un rituel encaissé reste honoré (règle
   ci-dessus) : on annule d'abord l'encaissement, puis on dés-honore. */
export type HonneurRetire = {
  points: number;
  /** Sa reprise, qui reste au Carnet (14 novembre 2026) : jamais retirée ici. */
  repriseGardee?: Appointment;
  couronneEffacee: boolean;
  /** Les missions de prestataires nées de l'honneur et encore à payer, retirées (1er novembre 2026). */
  missionsRetirees: number;
};

/** Défait tout ce que l'honneur a posé, SAUF le statut : le sélecteur de la
    fiche l'écrit lui-même, le bouton « Dés-honorer » l'écrit après. */
export function retireLHonneur(appt: Appointment, byId: Map<string, Service>): HonneurRetire {
  const points = reverseHonorPoints(appt, 'Rituel dés-honoré');
  appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id ? { ...a, pointsAwarded: false } : a)));
  rembobinerRituel(appt.id);
  /* LES MISSIONS NÉES DE L'HONNEUR REPARTENT AVEC LUI, sauf celles déjà payées :
     l'argent est sorti, la ligne reste (1er novembre 2026). */
  const missionsRetirees = retireLesMissionsDuRituel(appt.id);

  const tous = appointmentsStore.get();
  /* La reprise reste, toujours (14 novembre 2026) : on la nomme, on n'y touche pas. */
  const repriseGardee = tous.find((a) => a.repriseDe === appt.id && a.status !== 'annulé');

  const fonde = (a: Appointment) => a.serviceIds.some((id) => {
    const sv = byId.get(id);
    return !!sv && fondeLaCouronne(sv);
  });
  let couronneEffacee = false;
  const cliente = appt.clientId ? clientsStore.get().find((c) => c.id === appt.clientId) : undefined;
  if (cliente && cliente.crownSince === appt.date && fonde(appt)
    && !tous.some((a) => a.id !== appt.id && a.clientId === appt.clientId
      && a.status === 'honoré' && a.date === appt.date && fonde(a))) {
    clientsStore.set((prev) => prev.map((c) => (c.id === cliente.id ? { ...c, crownSince: undefined } : c)));
    couronneEffacee = true;
  }
  return { points, repriseGardee, couronneEffacee, missionsRetirees };
}

/** Ce que le retrait a fait, en une ligne pour l'écran. */
export const ditLeRetrait = (r: HonneurRetire): string => `${[
  'Rituel dés-honoré',
  r.points > 0 ? `${r.points} point${r.points > 1 ? 's' : ''} du Cercle repris` : '',
  r.repriseGardee ? `son rendez-vous du ${frShortAn(r.repriseGardee.date)} à ${r.repriseGardee.time} reste au Carnet : retirez-le à la main s’il n’a plus lieu d’être` : '',
  r.couronneEffacee ? '« Couronne depuis » effacée de sa fiche' : '',
  ditLesMissionsRetirees(r.missionsRetirees),
].filter(Boolean).join(' · ')}.`;

/** Le bouton « Dés-honorer » : refus si le rituel est encaissé, confirmation,
    puis le retrait complet. Rend `true` quand le rituel a été dés-honoré. */
export async function deshonoreLeRituel(appt: Appointment, byId: Map<string, Service>): Promise<boolean> {
  const frais = appointmentsStore.get().find((a) => a.id === appt.id) ?? appt;
  if (frais.status !== 'honoré') return false;
  if (apptPaidXof(frais) > 0) {
    alerte(
      'Ce rituel est encaissé : un rituel encaissé reste honoré.\n\n'
      + 'Annulez d’abord l’encaissement (écran « Encaisser », « Annuler l’encaissement »), '
      + 'puis dés-honorez-le.',
    );
    return false;
  }
  const reprise = appointmentsStore.get().find((a) => a.repriseDe === frais.id && a.status !== 'annulé');
  const lignes = [
    `Dés-honorer le rituel du ${frShortAn(frais.date)} ?`,
    '',
    'Il redevient « confirmé » : il sort des venues de la tête et des chiffres du jour.',
    'Les points du Cercle gagnés à sa clôture sont repris, et sa recette revient au stock.',
  ];
  if (reprise) lignes.push(`Son rendez-vous du ${frShortAn(reprise.date)} à ${reprise.time}, posé à sa clôture, reste au Carnet : la cliente l’attend peut-être.`);
  if (!await demande({
    quoi: 'Rituel honoré',
    titre: `Dés-honorer le rituel du ${frShortAn(frais.date)} ?`,
    dit: lignes.slice(2).join('\n'),
    accepter: 'Dés-honorer le rituel',
    refuser: 'Le laisser honoré',
    dur: true,
  })) return false;
  const r = retireLHonneur(frais, byId);
  /* Redevenu « confirmé », il garde la lecture qu'il avait une fois honoré
     (9 octobre 2026, voir `rituelDeshonore`) : le passé ne bouge pas. */
  appointmentsStore.set((prev) => prev.map((a) => (a.id === frais.id ? rituelDeshonore(a, byId) : a)));
  toast(ditLeRetrait(r));
  return true;
}

/* ---------- Annulation d'encaissement ----------
   Deux registres vivent côte à côte : la FACTURE (pièce comptable) et le RDV
   (paidXof, statut, points). Supprimer une facture ne rembobinait pas le RDV —
   il restait « payé » à jamais. Ces fonctions font l'annulation COMPLÈTE. */

/** Reprend les points Cercle attribués à l'honneur du RDV, si on retrouve
    l'attribution exacte dans l'historique. Renvoie les points repris (0 sinon). */
function reverseHonorPoints(appt: Appointment, motif = 'Encaissement annulé'): number {
  /* On reprend LÀ OÙ ON A DONNÉ — chez la payeuse quand le rituel était offert.
     Viser la soignée retirerait des points à quelqu'un qui n'en a jamais reçu. */
  const beneficiaire = apptPayeurId(appt);
  if (!appt.pointsAwarded || !beneficiaire) return 0;
  const label = `Rituel honoré · ${frShort(appt.date)}`;
  const entry = pointsHistoryStore.get().find((e) => e.clientId === beneficiaire && e.label === label && e.pts > 0);
  if (!entry) return 0;
  clientsStore.set((prev) =>
    prev.map((c) => (c.id === beneficiaire ? { ...c, loyaltyPoints: Math.max(0, (c.loyaltyPoints ?? 0) - entry.pts) } : c)),
  );
  pointsHistoryStore.set((prev) => [
    { id: `pt-${uid()}`, clientId: beneficiaire, clientName: entry.clientName, label: `${motif} · ${frShort(appt.date)}`, pts: -entry.pts, at: new Date().toISOString() },
    ...prev,
  ]);
  return entry.pts;
}

/** Annule l'encaissement d'un rituel : le RDV redevient impayé et les pièces
    émises pour ce règlement sont supprimées. IL NE TOUCHE NI À L'HONNEUR NI AUX
    POINTS — voir la note dans le corps de la fonction. */
/* RENDRE L'AVOIR CONSOMME PAR UNE FACTURE. Sans ce geste, annuler ou supprimer
   un encaissement remettait le rituel « impaye » tout en laissant le compte de
   la cliente debite : elle payait deux fois, une fois avec son credit detruit,
   une fois au re-encaissement. `resetAllPaidInvoices` savait deja le faire ;
   les deux chemins courants, non. */
export function restituerAvoir(invoiceId: string): void {
  const usages = creditMovementsStore.get().filter((m) => m.kind === 'usage' && m.invoiceId === invoiceId);
  if (!usages.length) return;
  const ids = new Set(usages.map((m) => m.id));
  creditMovementsStore.set((prev) => prev.filter((m) => !ids.has(m.id)));
}

/** CE QUE L'ARGENT RENDU LIBÈRE — 10 octobre 2026. Le prix figé par un
    versement (`prixFigeParLArgent`) s'efface avec le marqueur si le rendez-vous
    n'est pas honoré et si `priceXof` vaut encore ce montant ; sinon seul le
    marqueur s'en va. Pure : rend les champs à écrire. */
export const prixLibereParLAnnulation = (
  a: Pick<Appointment, 'status' | 'priceXof' | 'prixFigeParLArgent'>,
): Partial<Pick<Appointment, 'priceXof' | 'prixFigeParLArgent'>> => {
  if (typeof a.prixFigeParLArgent !== 'number') return {};
  const libre = a.status !== 'honoré' && a.priceXof === a.prixFigeParLArgent;
  return libre ? { priceXof: undefined, prixFigeParLArgent: undefined } : { prixFigeParLArgent: undefined };
};

/** CE QUE FIGE UN PASSAGE À L'ÉCRAN D'ENCAISSEMENT — 10 octobre 2026,
    relecture. Le prix se figeait au seul versement du rituel
    (`settleTotal > 0`). Or « la Gamme seule » (un flacon sur un rituel de
    demain, sans rien verser pour lui) écrit AUSSI la pièce du rituel, ses
    lignes au tarif de la tête (40 000 F), et pose `invoiceId` : le rendez-vous
    porte alors une pièce, `contexteDeLaTete` cesse de le lire au tarif de la
    tête, et il retombait au prix de vitrine (28 000 F). Au règlement suivant,
    la pièce se reconformait à ce prix plus bas : 12 000 F perdus. Toute pièce
    rattachée fige donc le prix qu'elle porte, avec le marqueur de l'argent
    (`prixFigeParLArgent`) : annuler l'encaissement le libère comme un
    versement. Pure : rend les champs à écrire. */
export function prixFigeAuReglement(
  appt: Appointment,
  byId: Map<string, Service>,
  e: { settleTotal: number; totalGamme: number },
): { priceXof?: number; prixFigeParLArgent?: number } {
  const prixFige = e.settleTotal > 0 || e.totalGamme > 0 ? prixAFiger(appt, byId) : {};
  /* Le marqueur dit que c'est L'ARGENT qui a figé ce prix (10 octobre
     2026) : annuler l'encaissement le rendra au tarif de la tête. */
  return typeof prixFige.priceXof === 'number'
    ? { ...prixFige, prixFigeParLArgent: prixFige.priceXof } : prixFige;
}

export function cancelAppointmentPayment(appt: Appointment): { invoicesRemoved: number } {
  /* TOUTES LES PIÈCES QUE CET ENCAISSEMENT A PRODUITES, pas seulement la
     dernière. Le rendez-vous ne retient qu'un `invoiceId` ; un rituel réglé en
     plusieurs fois porte autant de factures que de versements, et chacune se
     nomme dans le journal. Or l'annulation efface le journal ENTIER (`payments`
     et `paidXof` repartent à zéro) : ne traiter que la dernière laissait les
     précédentes « payée » et détachées — elles continuaient de compter au
     chiffre d'affaires pendant que le rituel, lui, redevenait impayé. */
  const ids = new Set<string>();
  if (appt.invoiceId) ids.add(appt.invoiceId);
  for (const p of appt.payments ?? []) if (p.invoiceId) ids.add(p.invoiceId);

  /* ON SUPPRIME LA PIÈCE, ON NE L'ABANDONNE PAS. Elle repassait « envoyée » et
     restait dans la base, détachée de son rituel : une créance fantôme qui
     gonflait les impayés, alertait sans fin dans le tiroir, et s'offrait au
     « Solder par l'avoir » que les pièces liées, elles, refusent. Le 8 août, un
     même rituel repris cinq fois au comptoir en avait laissé quatre derrière
     lui, pour 212 000 F d'impayés qui n'existaient pas. Une facture atteste un
     paiement : le paiement annulé, elle n'a plus d'objet.
     L'avoir consommé est rendu d'abord — sinon le compte de la cliente reste
     débité d'un crédit détruit avec la pièce. */
  for (const id of ids) restituerAvoir(id);
  const aSupprimer = invoicesStore.get().filter((i) => ids.has(i.id));
  const invoicesRemoved = aSupprimer.length;
  if (invoicesRemoved > 0) {
    invoicesStore.set((prev) => prev.filter((i) => !ids.has(i.id)));
    /* LA PIÈCE EMPORTE SES VENTES DE PRODUITS : les sorties de stock
       référencées sur son numéro se rembobinent — ré-encaisser réécrira les
       siennes, sinon chaque cycle de correction décomptait une fois de plus.
       Et si une préparation du Laboratoire pointait cette pièce, elle est
       libérée plutôt que murée sur une facture disparue. */
    retirerParReferences(aSupprimer.map((i) => i.number));
    detacherFacture(aSupprimer.map((i) => i.id));
    /* Les parts de pourboire de ces pièces s'en vont avec elles — 19 août :
       « quand je supprime une facture de pourboire, ça doit supprimer le
       pourboire inscrit chez chacun ». L'encaissement annulé, personne n'a
       touché cet argent. */
    retirerPourboiresDesFactures(ids);
  }
  /* ANNULER UN ENCAISSEMENT N'EFFACE QUE DE L'ARGENT. Ce geste faisait aussi
     retomber le rituel de « honoré » à « confirmé » et reprenait les points de
     l'honneur — il défaisait un geste qu'il n'avait jamais posé. Encaisser
     n'honore pas (c'est écrit plus bas : on encaisse d'avance un rituel qui n'a
     pas encore eu lieu) ; annuler ne doit donc pas dés-honorer. Un rituel a eu
     lieu ou non — que la cliente ait payé ne change rien à ce fait.
     Le prix de cette confusion : le rituel dé-honoré ne comptait PLUS NULLE PART
     (`apptRev` ne retient que les honorés sans facture, `invRev` que les pièces
     payées — et la pièce venait d'être supprimée). Le chiffre d'affaires perdait
     le montant en silence. Il revient désormais au Carnet, et le rituel rejoint
     les impayés, ce qu'il est. Dés-honorer reste possible au Carnet, à la main,
     quand c'est bien l'honneur qui était faux. */
  appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
    ? {
        ...a,
        paidXof: undefined,
        /* LE JOURNAL SUIT L'ANNULATION. Il survivait a l'encaissement annule :
           le reste du revenait au total, mais la trace du versement restait
           affichee — un argent rendu qui continuait de figurer comme recu. */
        payments: undefined,
        invoiceId: undefined,
        /* ══ LA GAMME ROUVRE AVEC L'ANNULATION — 7 septembre 2026 ═══════
           « Il reste les 30 000 F de la Gamme, je ne vois pas comment régler
           ça » (Yéman). L'annulation rendait TOUT l'argent, mais les lignes de
           Gamme restaient gravées « réglées » : l'écran d'encaissement ne les
           proposait plus jamais, et les flacons devenaient introuvables à
           facturer. L'argent rendu rouvre la promesse — c'est le même geste
           que `paidXof` qui repart à zéro. */
        gamme: a.gamme?.map(({ regleeAt, ...l }) => { void regleeAt; return l; }),
        /* LE PRIX QUE CET ARGENT AVAIT FIGÉ SE LIBÈRE — 10 octobre 2026,
           décision de la direction. Tout versement fige le prix d'un rendez-vous
           qui n'en avait pas (`prixFigeParLArgent`) ; l'argent rendu, le
           rendez-vous à venir revient au tarif de sa tête. Jamais un prix
           retouché dans la fenêtre (il ne vaut plus le marqueur), jamais un
           rituel honoré : il a eu lieu, il garde le sien. */
        ...prixLibereParLAnnulation(a),
        /* LA REMISE DU COMPTOIR S'EN VA AVEC SA PIÈCE — 10 octobre 2026,
           relecture. La pièce « Offre … · ROSE15 » vient d'être supprimée :
           les 12 000 F qu'elle avait écrits au rendez-vous n'ont plus rien
           qui les justifie (`remiseDuComptoirRendue`). */
        ...remiseDuComptoirRendue(a),
      }
    : a)));
  return { invoicesRemoved };
}

/** À la SUPPRESSION d'une facture : rembobine le rituel qu'elle réglait — le
    montant seul. L'honneur et les points ne bougent pas (même raison que dans
    `cancelAppointmentPayment`). Renvoie le RDV touché, ou null si la facture ne
    réglait aucun rituel. */
export function rewindPaymentForDeletedInvoice(invoiceId: string, amountXof: number): Appointment | null {
  restituerAvoir(invoiceId);
  const tous = appointmentsStore.get();
  /* LE RITUEL QUE CETTE PIÈCE RÉGLAIT. Par le lien du rendez-vous — qui ne
     retient que sa DERNIÈRE facture — ou, à défaut, par le versement qui nomme
     la pièce : un rituel réglé en deux fois porte deux factures, et supprimer la
     première ne rembobinait rien du tout. */
  const appt = tous.find((a) => a.invoiceId === invoiceId)
    ?? tous.find((a) => (a.payments ?? []).some((p) => p.invoiceId === invoiceId));
  if (!appt) return null;
  const newPaid = Math.max(0, (appt.paidXof ?? 0) - Math.max(0, amountXof));
  /* LA PIÈCE EMPORTE SES PROPRES VERSEMENTS dès qu'ils la nomment. Sans ce lien
     (journaux d'avant), on rembobine du même montant, du versement le plus
     récent au plus ancien — ce qui reprenait l'argent de la mauvaise date. */
  const journalInitial = appt.payments ?? [];
  const siens = journalInitial.some((p) => p.invoiceId === invoiceId);
  let journal: ApptPayment[];
  if (siens) {
    journal = journalInitial.filter((p) => p.invoiceId !== invoiceId);
  } else {
    journal = [...journalInitial];
    let aReprendre = Math.max(0, amountXof);
    while (aReprendre > 0 && journal.length) {
      const dernier = journal[journal.length - 1];
      if (dernier.amountXof <= aReprendre) {
        aReprendre -= dernier.amountXof;
        journal.pop();
      } else {
        journal[journal.length - 1] = { ...dernier, amountXof: dernier.amountXof - aReprendre };
        aReprendre = 0;
      }
    }
  }
  /* SUPPRIMER UNE PIÈCE N'EFFACE QUE DE L'ARGENT — comme l'annulation, et pour
     la même raison : un rituel a eu lieu ou non, le sort de sa facture n'y
     change rien. Le dés-honorer le faisait sortir de TOUS les chiffres à la
     fois, faute d'être encore compté ni par le Carnet ni par une pièce. */
  appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
    ? {
        ...a,
        paidXof: newPaid > 0 ? newPaid : undefined,
        payments: journal.length ? journal : undefined,
        /* On ne coupe le lien que si c'est BIEN cette pièce-là. Supprimer le
           premier règlement d'un rituel qui en compte deux ne doit pas détacher
           la facture qui, elle, existe toujours. */
        invoiceId: a.invoiceId === invoiceId ? undefined : a.invoiceId,
        /* Plus aucun argent sur le rendez-vous : le prix que l'argent avait
           figé se libère, comme à l'annulation (10 octobre 2026). Tant qu'un
           versement reste, il reste figé. */
        ...(newPaid <= 0 && journal.length === 0 ? prixLibereParLAnnulation(a) : {}),
        /* Et la remise que le comptoir avait écrite s'en va avec le dernier
           argent (10 octobre 2026, comme à l'annulation). */
        ...(newPaid <= 0 && journal.length === 0 ? remiseDuComptoirRendue(a) : {}),
      }
    : a)));
  return appt;
}

/** REMISE À ZÉRO des encaissements : SUPPRIME toutes les factures PAYÉES d'une
    branche et rembobine leurs rituels (impayés, honoré → confirmé, points repris),
    pour re-passer chaque paiement à la main avec des factures neuves. Les usages
    d'avoir liés sont annulés (le solde du compte est restauré). Ne touche NI les
    devis, NI les factures non payées (brouillon/envoyée). Renvoie le décompte.
    ⚠ Destructif : à faire APRÈS une sauvegarde. Les pourboires déjà saisis
    (magasin séparé) ne sont pas repris — à vérifier à la main. */
export function resetAllPaidInvoices(branchId: string): { invoices: number; appts: number; avoirsRestored: number } {
  const paid = invoicesStore.get().filter((i) => i.branchId === branchId && i.kind === 'facture' && i.status === 'payée');
  if (paid.length === 0) return { invoices: 0, appts: 0, avoirsRestored: 0 };
  const paidIds = new Set(paid.map((i) => i.id));

  /* Rituels réglés par ces factures (lien invoiceId) → rembobinés d'un bloc. */
  const linked = appointmentsStore.get().filter((a) => a.invoiceId && paidIds.has(a.invoiceId));
  for (const a of linked) {
    reverseHonorPoints(a); // reprise best-effort avant de couper le lien
    /* Le stock rembobine avec l'encaissement : les sorties de la recette
       disparaissent du journal, la réserve remonte. Sans cela, annuler puis
       ré-encaisser consommerait la recette deux fois. */
    rembobinerRituel(a.id);
  }
  if (linked.length) {
    const linkedIds = new Set(linked.map((a) => a.id));
    /* Un rituel honoré qui redevient « confirmé » garde la lecture qu'il avait
       (9 octobre 2026, voir `rituelDeshonore`) : sans elle, tout l'historique
       encaissé à la Caisse, jamais figé, se relirait au tarif du jour. */
    const parIdDuCatalogue = new Map(servicesStore.get().map((s) => [s.id, s] as const));
    appointmentsStore.set((prev) => prev.map((a) => (linkedIds.has(a.id)
      ? { ...(a.status === 'honoré' ? rituelDeshonore(a, parIdDuCatalogue) : a), ...remiseDuComptoirRendue(a), paidXof: undefined, invoiceId: undefined, pointsAwarded: false }
      : a)));
  }

  /* Avoirs consommés par ces factures : on retire l'écriture d'usage → le solde
     du compte remonte, comme si l'encaissement n'avait jamais eu lieu. */
  const usages = creditMovementsStore.get().filter((m) => m.kind === 'usage' && m.invoiceId && paidIds.has(m.invoiceId));
  if (usages.length) {
    const usageIds = new Set(usages.map((m) => m.id));
    creditMovementsStore.set((prev) => prev.filter((m) => !usageIds.has(m.id)));
  }

  /* Suppression des factures payées (les numéros repartiront de zéro) — et
     avec elles, d'un seul geste, toutes les sorties de stock qu'elles
     référencent, plus les préparations qu'elles tenaient. */
  invoicesStore.set((prev) => prev.filter((i) => !paidIds.has(i.id)));
  retirerParReferences(paid.map((i) => i.number));
  detacherFacture(paid.map((i) => i.id));

  return { invoices: paid.length, appts: linked.length, avoirsRestored: usages.length };
}

/* ---------- Encaisser un RDV — Tableau de bord / Calendrier / Carnet ---------- */

/* LES PALIERS DE L'ENCAISSEMENT (14 août, maquette validée par Yéman) :
   ce qu'elle doit · comment elle règle · et ensuite. L'argent se compte à voix
   haute, dans cet ordre. */
/* ══ ENCAISSER EN TROIS TEMPS — 17 octobre 2026 ═════════════════════════
   « Améliore l'UI, l'UX de cette page. Elle a besoin d'être plus structurée.
   Les caissiers doivent se retrouver facilement » (Yéman). Maquette
   8kpQtpQh… validée, ses choix lus en base (maquette/encaisser) : trois
   temps dont un seul ouvert (ce qu'elle doit, replié avec son résumé ;
   comment elle paie, ouvert ; et ensuite, replié), une barre collante en bas
   qui dit ce qui est réglé et où va l'argent, les moyens en tuiles, plusieurs
   moyens sur le même écran, le pourboire avec l'argent reçu. Les gestes rares
   (lien de paiement, devise, dates, reprogrammer, honorer sans encaisser)
   vivent dans « Et ensuite ». */
/* ══ LA GAMME, LE POURBOIRE, PUIS LE PAIEMENT — 3 décembre 2026 ═══════════
   « Je veux à présent revoir l'ordre du RDV quand on finit d'enregistrer :
   je veux voir la Gamme, ensuite le pourboire et ensuite le paiement. Remets
   la Gamme dans un espace visible » (Yéman). La Gamme vivait repliée sous
   « Ce qu'elle doit », dans le ticket ; le pourboire, au fond de « Comment
   elle paie », après les moyens. Ils deviennent les deux premiers temps, et
   la fenêtre s'ouvre sur la Gamme. Rien ne change dans le calcul : le
   panier, le pourboire et les parts restent les mêmes états. */
type EtapeEncId = 'gamme' | 'merci' | 'paie' | 'suite';
/** Le pourboire d'un toucher : les montants du merci de la page « Régler »
    (sa liste du 25 octobre 2026). */
const POURBOIRES_DU_COMPTOIR = [500, 1000, 2000, 5000, 10000] as const;

/* Un bouton au long libellé passe à la ligne au lieu de déborder de la
   fenêtre (27 octobre 2026 : « Terminer les séances de… » la faisait défiler
   de côté). */
const LIBELLE_LONG = { whiteSpace: 'normal', lineHeight: 1.45, height: 'auto', paddingBlock: 10 } as const;

function EtapeEnc({ n, titre, resume, alerte, ouvert, onBascule, children }: {
  n: number; titre: string; resume: string; alerte?: boolean; ouvert: boolean; onBascule: () => void; children: ReactNode;
}) {
  return (
    <section style={{ border: `1px solid ${ouvert ? 'var(--copper-300)' : 'var(--hairline)'}`, borderRadius: 4, background: 'var(--surface-card)' }}>
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={onBascule}
        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '11px 13px', background: 'none', border: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left', color: 'inherit' }}
      >
        <span style={{
          flex: 'none', width: 21, height: 21, borderRadius: '50%', border: '1px solid var(--color-copper)',
          color: 'var(--copper-700)', fontFamily: 'var(--font-serif)', fontSize: 11.5,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}>{n}</span>
        <span style={{ flex: 'none', fontFamily: 'var(--font-serif)', fontSize: 16.5, color: 'var(--color-indigo)' }}>{titre}</span>
        {!ouvert && (
          <span style={{ marginLeft: 'auto', minWidth: 0, fontSize: 11.5, lineHeight: 1.4, textAlign: 'right', color: alerte ? 'var(--copper-700)' : 'var(--ink-soft)', fontWeight: alerte ? 600 : 400 }}>
            {resume}
          </span>
        )}
        <span aria-hidden="true" style={{ flex: 'none', marginLeft: ouvert ? 'auto' : 0, fontSize: 15, color: 'var(--copper-700)' }}>{ouvert ? '−' : '+'}</span>
      </button>
      {ouvert && <div style={{ padding: '2px 13px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</div>}
    </section>
  );
}

/** LES TUILES DE L'ENCAISSEMENT. « Écrire juste MTN MoMoPay, enlève Moov
    MoMoPay », « rajouter chèque » (17 octobre 2026), « Il faut également
    rajouter Momo Privé » (21 octobre 2026). Le reste de la liste des moyens
    (Paramètres, la sienne, plus « Reprise d'une année passée ») passe par
    « Autres ». Chaque tuile a sa caisse, à son nom, choisie d'office.
    « Payer par MTN » (`mtn`, 11 novembre 2026) se pose seul sur la pièce à
    la réponse de MTN, caisse « MTN Collection ». Le QR KkiaPay du comptoir
    (`kkiapay`, 24 octobre 2026) est retiré le 12 novembre ; la tuile reste
    connue pour les écritures d'avant. Depuis le 12 novembre, ces tuiles ne
    se voient plus : elles vivent derrière « Mobile money » et « Carte ». */
/* `carteKkiapay` (21 novembre 2026, au soir) : la carte passée au TPE KkiaPay,
   moyen « Carte · KkiaPay », caisse KkiaPay ; `carte` reste le terminal de la banque. */
/* `kkiapayTrone` et `kkiapayQr` (22 novembre 2026) : KkiaPay ouvert sur le Trône
   (Mobile money), et le QR de son rendez-vous (Carte). Le serveur pose
   l'argent lui-même sur la pièce, caisse KkiaPay, comme « Payer par MTN ». */
type TuileEnc = 'especes' | 'mtn' | 'momo' | 'momoPrive' | 'kkiapay' | 'carte' | 'carteKkiapay' | 'kkiapayTrone' | 'kkiapayQr' | 'cheque' | 'mndpay' | 'avoir' | 'autre';
/* ══ LES TUILES QU'ON VOIT · LE CHOIX DU MOYEN, 12 novembre 2026 ═══════
   Maquette « Le choix du moyen » (DnRyTv95…), « construis » : six tuiles au
   lieu de neuf. « Mobile money » remplace Payer par MTN, MTN MoMoPay, KkiaPay
   (le QR Chap Chap, retiré) et FedaPay : le Trône propose le moyen
   (`leChoixDuMoyen`), la caissière peut changer d'un toucher. « Carte »
   propose le TPE de KkiaPay (21 novembre 2026 : FedaPay ne prend pas les
   cartes), puis le terminal de la banque. Derrière, chaque
   part garde sa tuile d'avant (`TuileEnc`) : caisses, traces et versements
   ne changent pas. */
type TuileVue = 'especes' | 'mobile' | 'carte' | 'cheque' | 'avoir' | 'autre';
const TUILES_VUES: { id: TuileVue; nom: string; sous: string }[] = [
  { id: 'especes', nom: 'Espèces', sous: 'au comptoir' },
  { id: 'mobile', nom: 'Mobile money', sous: 'le Trône choisit' },
  { id: 'carte', nom: 'Carte', sous: 'TPE KkiaPay' },
  { id: 'cheque', nom: 'Chèque', sous: 'à déposer' },
  { id: 'avoir', nom: 'Avoir', sous: 'crédit du compte' },
  { id: 'autre', nom: 'Autres', sous: 'les autres moyens' },
];
/** La tuile d'avant que porte un moyen de la règle. */
const tuileDuRail = (r: Rail): TuileEnc => (r === 'mtn' ? 'mtn' : r === 'momopay' ? 'momo' : r === 'terminal' ? 'carte' : r === 'tpeKkiapay' ? 'carteKkiapay'
  : r === 'kkiapay' ? 'kkiapayTrone' : r === 'qrKkiapay' ? 'kkiapayQr' : 'mndpay');
/** Le moyen que le panneau FedaPay ouvre : Tap & Go, ou le
    réseau de son numéro (MTN quand l'API MTN est fermée, Moov sinon :
    Celtiis se touche dans le panneau). */
const moyenFedaPayDuRail = (r: Rail, telephone?: string | null): MoyenMndPay | undefined => {
  if (r === 'tapgo') return 'tapgo';
  if (r !== 'fedapay') return undefined;
  const m = msisdnDe(telephone ?? '');
  return !m || estUnNumeroMtn(m) ? 'mtn' : 'moov';
};
const MOYENS_FEDAPAY_MOBILE: readonly MoyenMndPay[] = ['mtn', 'moov', 'celtiis', 'tapgo'];
/** La tuile qu'on voit allumée pour une part. */
const vueDeLaPart = (p: PartEnc): TuileVue => {
  if (p.voie) return p.voie;
  if (p.tuile === 'carteKkiapay' || p.tuile === 'kkiapayQr') return 'carte';
  if (p.tuile === 'kkiapayTrone') return 'mobile';
  if (p.tuile === 'mtn' || p.tuile === 'momo' || p.tuile === 'momoPrive' || p.tuile === 'kkiapay' || p.tuile === 'mndpay') return 'mobile';
  return p.tuile;
};

const estCarte = (m: string) => familleDuMoyen(m) === 'carte';
const estCheque = (m: string) => familleDuMoyen(m) === 'cheque';
/** Les moyens de sa liste qu'aucune tuile ne porte, plus « Reprise d'une
    année passée » (21 octobre 2026). */
const autresMethodes = (methods: readonly string[]): string[] => avecLesMoyensDeLaMaison(methods).filter((m) => {
  const f = familleDuMoyen(m);
  return f !== 'especes' && f !== 'momo' && f !== 'momoPrive' && f !== 'kkiapay' && f !== 'avoir' && f !== 'mndpay' && f !== 'carte' && f !== 'cheque';
});
/** Le moyen que « Autres » prend d'office : le premier qui reste en francs
    (Zelle, Interac, Revolut, PayPal ouvrent une devise : on les choisit). */
const premierAutre = (autres: readonly string[]): string | undefined => autres.find((m) => !deviseDuMoyen(m)) ?? autres[0];
/** Le nom du moyen écrit sur la pièce : celui de SA liste quand il y est. */
function methodeDeLaTuile(t: TuileEnc, methods: readonly string[], autre?: string): string {
  switch (t) {
    case 'especes': return methods.find((m) => familleDuMoyen(m) === 'especes') ?? 'Espèces';
    case 'momo': return methods.find((m) => familleDuMoyen(m) === 'momo') ?? 'MTN MoMo';
    case 'momoPrive': return methods.find((m) => familleDuMoyen(m) === 'momoPrive') ?? MOYEN_MOMO_PRIVE;
    case 'kkiapay': return methods.find((m) => familleDuMoyen(m) === 'kkiapay') ?? MOYEN_KKIAPAY;
    case 'carte': return methods.find(estCarte) ?? 'Carte';
    case 'carteKkiapay': return MOYEN_CARTE_KKIAPAY;
    case 'kkiapayTrone': case 'kkiapayQr': return MOYEN_KKIAPAY;
    case 'cheque': return methods.find(estCheque) ?? 'Chèque';
    case 'avoir': return 'Avoir';
    case 'mndpay': return 'FedaPay';
    case 'mtn': return 'MTN Collection';
    default: return autre || premierAutre(autresMethodes(methods)) || 'Virement bancaire';
  }
}
const DIT_LA_TUILE: Record<TuileEnc, string> = {
  especes: 'en espèces', mtn: 'par MTN', momo: 'en MTN MoMoPay', momoPrive: 'en MoMo Privé', kkiapay: 'par KkiaPay', carte: 'par carte', carteKkiapay: 'par carte, au TPE KkiaPay', kkiapayTrone: 'par KkiaPay', kkiapayQr: 'par KkiaPay, sur son téléphone', cheque: 'par chèque', mndpay: 'par FedaPay', avoir: 'sur l’avoir', autre: '',
};
/** UNE PART DU RÈGLEMENT : sa tuile, son montant, et la caisse qu'une main
    de la direction a choisie à la place de celle qui se propose. `mnd` : la
    part MND PAY payée (le vert de FedaPay est venu). */
type PartEnc = {
  id: string; tuile: TuileEnc; montantStr: string; autre?: string; caisseChoisie?: string; choixOuvert?: boolean; mnd?: { id: string; methode: string }; trace?: TraceDuMoyen; note?: string;
  /** LE CHOIX DU MOYEN (12 novembre 2026) : la tuile touchée (« Mobile
      money » ou « Carte ») ; la règle en tire la tuile d'avant. */
  voie?: Voie;
  /** Le moyen que la caissière a touché sous la proposition. */
  aLaMain?: Rail;
  /** Une demande est partie (MTN ou FedaPay) : la part ne bascule plus. */
  engage?: boolean;
  /** Le moyen que le panneau FedaPay ouvre. */
  moyenFeda?: MoyenMndPay;
  /** LES FRAIS DE LA CARTE DÉCOCHÉS (21 novembre 2026) : la part au terminal
      ne porte pas ses frais cette fois. Absent = les frais s'ajoutent. */
  sansFrais?: boolean;
};
const partNeuve = (tuile: TuileEnc, montant: number | ''): PartEnc =>
  ({ id: `pt-${uid()}`, tuile, montantStr: montant === '' ? '' : String(Math.max(0, Math.round(montant))) });
/** LA CAPTURE LUE PRÉREMPLIT L'ÉCRAN (19 octobre 2026, chantier `capture`) :
    le montant lu, le moyen lu (MTN → la tuile MoMoPay, dont la caisse de la
    Maison se propose ; Moov, Celtiis, virement → « Autres », le moyen de sa
    liste qui lui ressemble, et on choisit la caisse), le jour du transfert
    comme jour du versement, la référence en note du versement (c'est elle
    qui reconnaît ensuite une capture déjà inscrite). L'écran garde ses
    règles : rien n'est écrit d'avance. */
export type PreremplissageEnc = { montantXof: number; moyen: MoyenLu; jourDuPaiement: string; reference?: string };
const partDeLaLecture = (l: PreremplissageEnc, methods: readonly string[]): PartEnc => {
  const autre = l.moyen === 'mtn' ? undefined : methodeDuMoyenLu(l.moyen, methods);
  /* L'argent est déjà arrivé par MTN : « Mobile money », MoMoPay touché à la main. */
  const mtn = l.moyen === 'mtn' ? { voie: 'mobile' as const, aLaMain: 'momopay' as const } : {};
  return { ...partNeuve(l.moyen === 'mtn' ? 'momo' : 'autre', l.montantXof), ...mtn, ...(autre ? { autre } : {}), note: noteDeLaCapture(l.reference) };
};
/** Où va l'argent d'une part : son moyen écrit, sa caisse, ce que la règle
    proposait, et si la main présente peut la changer. */
type CaisseDeLaPart = { methode: string; caisse: string; proposee: CaisseProposee; peutChanger: boolean };

/** ÉMETTRE LA FACTURE D'UN RITUEL NON ENCAISSÉ (15 août) — « comment je gère
    une facture impayée ? Je dois l'envoyer au client, j'ai besoin de
    télécharger la pièce. »

    Jusqu'ici, une pièce ne naissait qu'à l'ENCAISSEMENT : un rituel rendu et
    non payé n'avait rien à envoyer, et il fallait ressaisir ses lignes à la
    main dans Factures & devis pour réclamer son dû.

    La série est MND, jamais F : la série F est forcée « payée » par le
    constructeur, et la lecture des résidus (F + envoyée = encaissement
    annulé) resterait fausse. Cette pièce-ci naît « envoyée » — un dû réclamé,
    pas un franc encaissé. Elle n'entre dans aucune caisse et ne change pas
    l'état de paiement du rituel : encaisser plus tard suivra son chemin
    normal.

    Idempotente : un rituel qui porte déjà sa facture ouverte ne la réémet pas
    — deux réclamations pour la même dette, c'est une dette qui double. */
export function factureAEnvoyer(
  appt: Appointment,
  byId: Map<string, Service>,
  branchId: string,
  /** LE PRIX PLEIN DE CHAQUE PRESTATION, AU TARIF DE LA TÊTE — 4 septembre
      2026. Même dette que `alignerFacturesDuRituel` le 12 août : `svcPriceForAppt`
      ne connaît que la longueur et le catalogue, et ignore les planchers par
      calibre, le tarif au lock et le Juste Prix. L'appelant passe SON contexte
      tarifaire ; le repli reste l'ancien calcul pour ne rien casser d'un appel
      nu, mais il sous-tarife toute tête qui n'est pas au barème de référence. */
  prixPlein: (s: Service) => number = (s) => svcPriceForAppt(appt, s),
  /** LE GESTE DE LA MAISON SUR CHAQUE LIGNE — 9 octobre 2026. Même règle que
      `alignerFacturesDuRituel` : le geste l'emporte sur la remise de ligne
      (on ne remise pas ce qui est déjà donné). Sans contexte, aucun geste :
      l'appel nu garde son comportement d'avant. */
  gesteOf: (s: Service) => number = () => 0,
): { ok: true; inv: Invoice; deja: boolean } | { ok: false; erreur: string } {
  const du = apptDueXof(appt, byId);
  /* ══ UNE PIÈCE À ZÉRO EST UNE ATTESTATION — 4 septembre 2026 ═══════
     « Je ne vois toujours pas le bouton sur le RDV. La facture ne peut pas être
     émise » (Yéman).

     LE GARDE REFUSAIT TOUT RITUEL QUI NE DOIT RIEN. Le raisonnement était juste
     pour une RÉCLAMATION — on ne réclame pas ce qu'on n'attend pas — mais il
     confondait deux papiers. Une cliente dont le rituel est couvert par son
     abonnement, ou offert, a droit à une PIÈCE : ce qui a été fait, ce que cela
     vaut, et pourquoi elle ne doit rien. C'est ce papier-là qu'elle garde, et
     c'est lui qui manque à son histoire quand il n'existe pas.

     ELLE NAÎT SOLDÉE, jamais « envoyée » : une pièce qui ne réclame rien ne
     doit pas aller grossir les impayés du mois. Le sens est le même que le
     bouton « Solder · rien à encaisser » de l'écran des factures. */
  const soldeeDeNaissance = du <= 0;
  const dejaLa = invoicesStore.get().find((i) => i.apptId === appt.id && i.kind === 'facture'
    && (soldeeDeNaissance || i.status !== 'payée'));
  if (dejaLa) return { ok: true, inv: dejaLa, deja: true };

  const services = apptServices(appt, byId);
  const net = apptNetXof(appt, byId);
  /* UNE LIGNE PAR PRESTATION, à son prix plein ET avec sa remise : la cliente
     doit reconnaître son rituel dans la pièce, geste compris.

     L'INDEX VIENT DE `serviceIds`, PAS DE `services` — même garde que partout
     ailleurs : les deux divergent dès qu'une fiche a quitté le catalogue, et la
     remise irait au geste voisin, en silence. */
  const { lines: lignes, remiseGlobaleXof: remise } = lignesDuRituelPiece({
    gestes: services.map((sv) => {
      const pos = appt.serviceIds.indexOf(sv.id);
      const r = remiseDeLigne(appt, pos >= 0 ? pos : 0);
      /* Un geste en francs s'écrit en francs (5 novembre 2026). */
      const fr = francsDuGeste(gesteOf, sv);
      if (fr > 0) return { nom: sv.name, pleinXof: prixPlein(sv), remisePct: 0, remiseXof: fr };
      const g = Math.max(0, Math.min(100, Math.round(gesteOf(sv))));
      return { nom: sv.name, pleinXof: prixPlein(sv), remisePct: g > 0 ? g : r.pct, remiseXof: g > 0 ? 0 : r.xof };
    }),
    netXof: net,
    libelleNu: apptLabel(appt, byId),
  });
  const inv = nouvelleFacture({
    branchId,
    serie: 'MND',
    status: soldeeDeNaissance ? 'payée' : 'envoyée',
    /* LA PIÈCE PORTE LE JOUR DU RITUEL, PAS CELUI OÙ ON LA RÉCLAME.
       Sans cette ligne, `nouvelleFacture` retombait sur aujourd'hui : une
       facture éditée avec trois semaines de retard datait du jour de la
       saisie, et le chiffre d'affaires du mois de la prestation partait
       grossir celui du mois du rattrapage. La voie « Encaisser » le faisait
       déjà (`invDate = appt.date`) ; celle-ci l'avait oublié.
       Repli sur aujourd'hui seulement si le rituel n'a pas de date. */
    date: appt.date || undefined,
    clientId: apptPayeurId(appt),
    clientName: appt.clientName,
    lines: lignes,
    globalDiscountXof: remise || undefined,
    discountLabel: remise > 0 && appt.remiseFamille ? 'Remise famille' : undefined,
    theme: 'Aube',
    master: appt.master,
    /* LA PIÈCE DIT POURQUOI ELLE NE RÉCLAME RIEN. Un papier à zéro sans un mot
       se lit comme une erreur de la Maison, et c'est la cliente qui appelle
       pour comprendre. */
    note: soldeeDeNaissance
      ? `Rituel du ${appt.date}${appt.coveredBySub ? ', couvert par son abonnement' : ', rien à régler'}.`
      : `Rituel du ${appt.date}${(appt.paidXof ?? 0) > 0 ? ` · déjà réglé ${appt.paidXof}, reste ${du}` : ''}`,
  });
  const avecLien: Invoice = { ...inv, apptId: appt.id };
  invoicesStore.set((prev) => [avecLien, ...prev]);
  return { ok: true, inv: avecLien, deja: false };
}

/* ══ LA PIÈCE D'UN RITUEL DÉJÀ RÉGLÉ — 7 septembre 2026 ══════════════

   « J'ai toujours des rituels sans pièce en janvier, février, mars… rectifie
   ça » (Yéman).

   `factureAEnvoyer` sait déjà construire la pièce ; ce qu'il ne faisait pas,
   c'est MONTER LES VERSEMENTS DESSUS. Or `invoiceReglements` invente un
   versement à toute pièce « payée » sans journal — daté du jour de la pièce,
   sans tiroir : la caisse « Reprise 2025 » aurait disparu du registre à
   l'instant même où la pièce naissait. Les versements montent donc avec leur
   date, leur moyen et leur caisse, et le rendez-vous garde le lien des deux
   côtés — c'est lui qui sort la ligne du registre des « sans pièce ». */
export function emettreLaPieceDuRituelRegle(
  appt: Appointment,
  byId: Map<string, Service>,
  branchId: string,
): { ok: boolean; deja: boolean } {
  const r = factureAEnvoyer(appt, byId, branchId);
  if (!r.ok) return { ok: false, deja: false };
  const inv = r.inv;
  const versements: InvoicePayment[] = (appt.payments ?? [])
    .filter((v) => (v.amountXof ?? 0) > 0)
    .map((v) => ({
      id: v.id, date: v.date, amountXof: v.amountXof,
      method: (v.method ?? 'Espèces') as PaymentMethod,
      ...(v.cashbox ? { cashbox: v.cashbox } : {}),
      ...(v.note ? { note: v.note } : {}),
    }));
  if (versements.length > 0) {
    invoicesStore.set((prev) => prev.map((i) => {
      if (i.id !== inv.id) return i;
      const journal = [
        ...(i.payments ?? []),
        ...versements.filter((v) => !(i.payments ?? []).some((x) => x.id === v.id)),
      ];
      const posee = { ...i, payments: journal };
      return { ...posee, status: invoiceSoldee(posee) ? 'payée' as const : 'envoyée' as const };
    }));
  }
  appointmentsStore.set((prev) => prev.map((x) => (x.id === appt.id
    ? {
        ...x,
        invoiceId: inv.id,
        payments: x.payments?.map((v) => ({ ...v, invoiceId: inv.id })),
      }
    : x)));
  return { ok: true, deja: r.deja };
}

/* ══ « C'EST RÉGLÉ » — 4 novembre 2026 ═══════════════════════════════════
   Maquette `public/maquette-prochain-rituel-a-l-encaissement.html` (v2),
   tranchée au sélecteur. La fenêtre ne se ferme plus à l'encaissement :
   à gauche, la carte « Son prochain rituel » (la même qu'à la Caisse et au
   Carnet : vente/SonProchainRituel.tsx), proposée, validée d'un toucher ; à
   droite, le ticket réglé en bref. « Terminer » (ou ✕, ou Échap) passe par
   la carte : un rendez-vous proposé non validé se demande dans le pied, un
   rendez-vous validé reçoit sa seule confirmation à cette fermeture. */
type EcranRegle = {
  /** Un règlement (« C'est réglé ») ou une séance terminée sans encaisser. */
  genre: 'regle' | 'seance';
  total: boolean;
  montantXof: number;
  resteXof: number;
  sous: string;
  lignes: { libelle: string; sous?: string; montantXof: number }[];
  faits: string[];
  /** La conversation de la demande d'avis, ouverte à la fermeture. */
  avis?: string;
};

function EcranCEstRegle({ regle, appt, nom, sousTitre, longueur, onClose }: {
  regle: EcranRegle;
  appt: Appointment;
  nom: string;
  sousTitre: string;
  longueur: LongueurId;
  onClose: () => void;
}) {
  const { currency } = useBranch();
  const [clientsDuRegle] = useClients();
  const clientDuRegle = clientsDuRegle.find((c) => c.id === appt.clientId);
  /* ══ DEUX ÉTAPES NOMMÉES — 15 novembre 2026 (le rendez-vous suggéré) ══
     « Après avoir terminé un RDV, il y a une ambiguïté car on ne comprend
     pas qu'une nouvelle transaction commence avec un futur RDV, il faut
     revoir la transition » (Yéman). Maquette PeiD4o4yfCY4GajdGJ52Ez : la
     première étape ferme la séance (le ticket, ce qui est fait) et annonce
     la suite ; la seconde est une NOUVELLE opération, « Nouveau
     rendez-vous », la séance réduite à une ligne. Rien n'est posé avant
     « Poser la suggestion » ; « Fermer sans prochain rendez-vous » ne pose
     rien et n'envoie rien. */
  const [etape, setEtape] = useState<1 | 2>(1);
  const titre = regle.genre === 'seance' ? 'Séance terminée' : regle.total ? 'C’est réglé' : 'Paiement enregistré';
  const sur = regle.genre === 'seance'
    ? (regle.resteXof > 0 ? 'À régler' : 'Rien à régler')
    : regle.total ? 'Réglé en totalité' : `Réglé en partie · reste ${fmtMoney(regle.resteXof, currency)}`;
  const dateDuJour = (iso: string) => { try { return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return iso; } };
  const seanceDite = `La séance du ${dateDuJour(appt.date)}`;
  const fermeeDite = [
    `Séance du ${dateDuJour(appt.date)} fermée`,
    regle.genre === 'regle' ? `${fmtMoney(regle.montantXof, currency)} ${regle.total ? 'réglés' : 'enregistrés'}` : sur.toLowerCase(),
    ...(regle.resteXof > 0 && regle.genre === 'regle' ? [`reste ${fmtMoney(regle.resteXof, currency)}`] : []),
  ].join(' · ');
  return (
    <SonProchainRituel
      clientId={appt.clientId}
      serviceIds={appt.serviceIds}
      jour={appt.date}
      longueur={longueur}
      rituelId={appt.id}
      onFerme={onClose}
    >
      {({ carte, pied, terminer, poser, sansSuite, question, libelleDuGeste, dejaLa, dejaLaDit, premiereVisite }) => (
        <Modal
          title={(
            <span className="trv-regle__titre">
              <span className="trv-regle__coche" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2.5 7.4l3 3 6-6.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              {etape === 1 ? titre : 'Son prochain rendez-vous'}
            </span>
          )}
          onClose={etape === 1 ? (dejaLa ? terminer : sansSuite) : terminer}
          width={etape === 1 ? 760 : 1060}
        >
          <div className="trv-regle" data-regle={regle.genre} data-etape={etape}>
            <ol className="trv-regle__rail" aria-label="Les deux étapes">
              <li className={`trv-regle__etape ${etape === 1 ? 'est-la' : 'est-faite'}`} aria-current={etape === 1 ? 'step' : undefined}>
                <span className="trv-regle__num" aria-hidden="true">1</span>
                <span><b>{seanceDite}</b><small>{etape === 1 ? `${sur} · à fermer` : 'Fermée'}</small></span>
              </li>
              <li className="trv-regle__fleche" aria-hidden="true">
                <svg width="18" height="10" viewBox="0 0 18 10"><path d="M0 5h16M12 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
              </li>
              <li className={`trv-regle__etape${etape === 2 ? ' est-la' : ''}`} aria-current={etape === 2 ? 'step' : undefined}>
                <span className="trv-regle__num" aria-hidden="true">2</span>
                <span><b>Son prochain rendez-vous</b><small>{dejaLa ? 'Déjà posé' : 'Nouveau · une suggestion'}</small></span>
              </li>
            </ol>
            <p className="trv-regle__qui">{`${nom} · ${sousTitre}`}</p>
            {etape === 1 ? (
              <>
                <section className="trv-regle__droite trv-regle__ticket" aria-label="Le ticket réglé">
                  <div className="trv-regle__montant">
                    <span className="trv-regle__sur">{sur}</span>
                    <b>{fmtMoney(regle.montantXof, currency)}</b>
                    <small>{regle.sous}</small>
                  </div>
                  {regle.lignes.length > 0 && (
                    <div className="trv-regle__lignes">
                      {regle.lignes.map((l, i) => (
                        <div key={`${l.libelle}-${i}`} className="trv-regle__ligne">
                          <div>{l.libelle}{l.sous && <small>{l.sous}</small>}</div>
                          <div className="trv-regle__mt">{fmtMoney(l.montantXof, currency)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="trv-regle__faits">
                    {regle.faits.map((f) => (
                      <div key={f}><span className="trv-regle__fait" aria-hidden="true">✓</span><span>{f}</span></div>
                    ))}
                  </div>
                </section>
                {/* LES NOUVELLES DE LA MAISON (26 novembre 2026) : elle est devant vous, la ligne tant qu'elle n'a pas répondu. */}
                <AccordAuComptoir client={clientDuRegle} />
                <div className="trv-regle__annonce">
                  {dejaLa ? (
                    <>
                      <b>Son prochain rendez-vous est déjà posé</b>
                      <span>{`${dejaLaDit ? `Le ${dejaLaDit}. ` : ''}Rien de plus ne se crée : un rituel, un seul prochain rendez-vous.`}</span>
                    </>
                  ) : (
                    <>
                      {/* LA DEUXIÈME VISITE (26 novembre 2026, l'audit, point B2) : sa première visite se dit ici, avant « Fermer ». */}
                      <b>{premiereVisite ? PREMIERE_VISITE_TITRE : 'Ensuite : son prochain rendez-vous'}</b>
                      <span>{premiereVisite ? PREMIERE_VISITE_DIT : 'Une nouvelle étape, à part de ce règlement. Rien n’est posé tant que vous ne le décidez pas.'}</span>
                    </>
                  )}
                </div>
                <div className="trv-regle__pied">
                  <div className="trv-regle__pied-gauche">
                    <button type="button" className="trv-prochain__lien" onClick={dejaLa ? terminer : sansSuite}>
                      {dejaLa ? 'Fermer' : 'Fermer sans prochain rendez-vous'}
                    </button>
                  </div>
                  <Button variant="copper" className="trv-regle__terminer" onClick={() => setEtape(2)}>
                    {dejaLa ? 'Voir son prochain rendez-vous' : 'Son prochain rendez-vous'}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="trv-regle__close">
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.4l3 3 6-6.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  <span>{fermeeDite}</span>
                  <button type="button" className="trv-prochain__lien" onClick={() => setEtape(1)}>Revoir</button>
                </div>
                {!dejaLa && <span className="trv-regle__nouveau">Nouveau rendez-vous</span>}
                <div className="trv-regle__gauche">{carte}</div>
                <div className="trv-regle__pied">
                  <div className="trv-regle__pied-gauche">
                    {question || dejaLa ? pied : (
                      <button type="button" className="trv-prochain__lien" onClick={sansSuite}>Pas de prochain rendez-vous</button>
                    )}
                  </div>
                  <Button variant="copper" className="trv-regle__terminer" onClick={poser}>{libelleDuGeste}</Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </SonProchainRituel>
  );
}

export function PayAppointmentModal({ appt: apptEntrant, onClose, onRetour, initial, especesRemises, onEncaisse }: {
  appt: Appointment;
  onClose: () => void;
  /** Les cases préremplies par une capture lue (19 octobre 2026) ; l'écran
      les montre, la main les vérifie, et lui seul écrit. */
  initial?: PreremplissageEnc;
  /** LES ESPÈCES REMISES PAR UN TPE DE POCHE (les Portes du paiement, P2,
      2 décembre 2026) : la part arrive en espèces, au montant déclaré, et sa
      note dit de quel téléphone vient l'argent. La main vérifie, et écrit. */
  especesRemises?: { montantXof: number; note: string };
  /** Appelé une fois le versement écrit : la capture se marque « inscrite ». */
  onEncaisse?: () => void;
  /** RETOUR AU RITUEL — 17 août 2026, demande de Yéman : « quand j'arrive à la
      page encaisser le rituel je dois pouvoir aller en arrière ». L'écran
      d'encaissement s'ouvre DEPUIS la fiche du rendez-vous, qui se referme
      derrière lui : sans ce chemin, revenir corriger une prestation obligeait
      à fermer, retrouver la ligne au carnet, et rouvrir. */
  onRetour?: () => void;
}) {
  /* LE RITUEL RELU DANS LE MAGASIN À CHAQUE RENDU — 17 août 2026.

     Celui qu'on reçoit en prop a été capturé à l'OUVERTURE de la modale. Tant
     qu'on encaissait puis fermait, il ne pouvait pas vieillir. Depuis qu'on
     peut « enregistrer et en ajouter un autre », il ment dès le premier
     versement : `paidXof`, le reste dû et l'acompte restent ceux d'avant, et le
     second règlement se calcule sur un solde périmé — c'est ce qui a fait
     disparaître un des deux encaissements d'Hermine D..

     Le magasin, lui, est à jour à l'instant du geste. Même règle que partout
     ailleurs ici : on ne juge jamais sur une copie qu'on tient en main. */
  const [tousLesRdv] = useAppointments();
  const appt = tousLesRdv.find((a: Appointment) => a.id === apptEntrant.id) ?? apptEntrant;

  const { branch, currency } = useBranch();
  const byId = useServicesById();
  const [clients] = useClients();
  const [cashboxes] = useCashboxes();
  const [team] = useStaff();
  const [methods] = usePaymentMethods();
  const [families] = useFamilies();
  const [credits] = useCredits();
  const branchBoxes = cashboxes.filter((c) => c.branchId === branch.id);
  const client = clients.find((c) => c.id === appt.clientId);
  /* Avoir : porté par le COMPTE (famille du parent payeur, ou cliente solo). Le
     payeur de la facture est le parent quand la cliente est rattachée à une famille. */
  const account: CreditHolder = client ? holderOf(client, families) : { type: 'client', id: appt.clientId };
  const avoirBal = creditBalanceOf(credits, account);
  /* QUI EST FACTURÉ. Un rituel OFFERT se facture à celle qui l'offre — sans
     quoi la pièce nommerait l'une et la fiche remercierait l'autre. Le geste
     ponctuel prime sur le compte famille : il est plus précis, et il a été posé
     sur ce rendez-vous-là. */
  const payerId = appt.offertPar || (client ? payerClientIdOf(client, families) : appt.clientId);
  const payerClient = clients.find((c) => c.id === payerId);
  const isFamilyPayer = payerId !== appt.clientId; // payeur distinct : famille OU rituel offert
  /* LE PAPIER PART-IL ? — 4 novembre 2026 (« trop de messages », Yéman) : le
     reçu d'un règlement, ou la facture de « Terminer la séance », part sur son
     WhatsApp si la case est cochée, d'office. Une fiche qui le refuse
     (`sansPapiersWa`, celle qui reçoit le papier) la décoche et la grise. */
  const sansPapierSurSaFiche = (payerClient?.phone?.trim() ? payerClient : client)?.sansPapiersWa === true;
  const [envoyerLePapier, setEnvoyerLePapier] = useState(true);
  const papierPart = envoyerLePapier && !sansPapierSurSaFiche;

  const services = apptServices(appt, byId);
  /* Contexte tarifaire de la cliente — la facture ventile chaque prestation selon
     SON prix personnalisé (le même qu'au rendez-vous), jamais le prix catalogue. */
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [categories] = useCategories();
  /* LA LONGUEUR DU RITUEL, PAS LE SILENCE — 17 août 2026.
     `pricingOf` seul ne porte que la longueur de la FICHE, souvent vide : toute
     prestation à grille retombait alors sur son prix « court », et la caisse
     calculait d'autres prix que le rendez-vous pour la même tête. Sur le rituel
     d'Hermine, 22 000 + 20 000 + 25 000 = 67 000 là où la modale disait 81 000.

     La somme des prix pleins passant SOUS le net encaissé, la branche de secours
     « on répartit pour coller » s'ouvrait et ventilait 81 000 F au prorata :
     26 597 / 24 179 / 30 224. Total juste, ventilation fausse — et une facture
     qui ne ressemble plus au rituel qu'elle atteste.

     Même résolution que la modale du rendez-vous, dans le même ordre : la
     longueur FIGÉE du rituel prime (relire mars ne le retarife pas), puis celle
     de la fiche, puis Mi-Long — le cas courant au fauteuil. */
  const pricing = {
    ...pricingOf(client, bands, sets, categories),
    longueur: appt.longueur ?? client?.longueur ?? 'mi-long',
  };
  /* LE FORFAIT DE CAISSE — l'ensemble des gestes à un total négocié, posé ici ou
     déjà promis à la réservation. Il ne touche pas aux prestations : chacune
     reçoit sa part du total au prorata, et les mains, les primes, les
     commissions et le Bilan continuent de compter juste (voir `apptNetXof`). */
  const grossActuel = apptTotalXof(appt, byId);
  const [forfaitOn, setForfaitOn] = useState(!!appt.forfait);
  /* Le nom du forfait se LIT (il vient du rendez-vous) ; il ne s'écrit plus
     ici depuis que le forfait ne se pose qu'au rituel — 14 août. */
  const [forfaitNom] = useState(appt.forfait?.nom ?? '');
  const [forfaitStr, setForfaitStr] = useState(appt.forfait ? String(appt.forfait.totalXof) : '');
  const forfaitNum = Math.max(0, Math.round(Number(String(forfaitStr).replace(/[^0-9]/g, '')) || 0));
  const forfaitPose = forfaitOn && String(forfaitStr).trim() !== '';
  const nomForfait = forfaitPose ? forfaitNom.trim() || 'Forfait' : '';
  /* LE NET DE CET ÉCRAN. Le forfait qu'on est en train de poser prime sur celui
     qui est enregistré — sinon le montant proposé mentirait d'un geste. Sans
     forfait, on relit le rituel comme s'il n'en avait jamais porté. */
  const net = forfaitPose ? forfaitNum : apptNetXof({ ...appt, forfait: undefined }, byId);
  const deposit = appt.depositXof ?? 0;
  const alreadyPaid = appt.paidXof ?? 0;

  /* Acompte : DEMANDÉ tant qu'il n'est pas VÉRIFIÉ reçu. Une réservation en ligne
     le pose au clic, sans preuve de paiement — il ne se déduit du dû qu'une fois
     la case « acompte reçu » cochée (et persistée à l'enregistrement). */
  const [depositReceived, setDepositReceived] = useState(!!appt.depositConfirmed);
  const depositJustConfirmed = depositReceived && !appt.depositConfirmed;
  const due = Math.max(0, net - alreadyPaid - (depositReceived ? deposit : 0));

  /* ── LA GAMME AU COMPTOIR — 31 août 2026 (maquette validée) ──────
     « Sur un RDV un client achète un produit » (Yéman). Il fallait quitter
     cette modale et refaire tout le ticket à la Caisse : deux écrans, deux
     chances d'oublier, et la tentation de ne pas encaisser le produit du tout.

     LE PANIER EST VIDE NEUF FOIS SUR DIX. Le bloc reste donc replié tant qu'on
     n'y touche pas : cette modale est déjà dense, et ce qu'on ouvre rarement
     ne doit pas coûter de la place à ce qu'on lit toujours. */
  /* ── CE QU'ELLE A RÉSERVÉ ARRIVE ICI AUSSI — 6 septembre 2026 ────
     « Possible de passer un règlement pour le rituel RDV et la Gamme dans la
     modale RDV au lieu de passer par le POS ? » (Yéman).

     LA GAMME POSÉE À LA RÉSERVATION NE REJOIGNAIT QUE LE TICKET DE LA CAISSE.
     Régler depuis cette modale — le chemin le plus court, celui qu'on prend
     quand la cliente est devant soi — la perdait en silence : le flacon promis
     trois semaines plus tôt ne se facturait pas, et la réserve ne bougeait
     pas. Une promesse qui ne survit qu'à un seul chemin n'est pas une
     promesse.

     LE PANIER S'OUVRE DONC DÉJÀ REMPLI, et le bloc avec lui : ce qu'on a
     promis se voit, et se décoche si elle change d'avis. */
  /* LA GAMME DÉJÀ PAYÉE AILLEURS SE RECONNAÎT — 24 octobre 2026 : une ligne
     que les pièces payées du rendez-vous couvrent (un ticket de la Caisse du
     comptoir) n'est plus redemandée ; elle se regrave une fois par séance
     (`useLaGammePayeeRegravee`). */
  const [produitsCatalogue] = useProducts();
  const [piecesDeLaGamme] = useInvoices();
  useLaGammePayeeRegravee();
  /* LA GAMME AU BON MOMENT (1er décembre 2026, audit B7) : ce qu'on lui propose, noté à l'encaissement. */
  const auBonMoment = useLaGammeAuBonMoment(appt, branch.id);
  const gammePromise = gammePayeeSurSesPieces(
    appt.gamme, piecesDuRendezVous(appt, piecesDeLaGamme), (id) => produitsCatalogue.find((p) => p.id === id)?.name,
  ) ?? [];
  /* CE QUI RESTE À RÉGLER, ET RIEN D'AUTRE. Une ligne déjà gravée remplissait
     le panier une seconde fois à la réouverture de cet écran : le même flacon
     se serait facturé deux fois. */
  const gammeEncore = lignesARegler(gammePromise);
  /* L'étagère se déplie d'un toucher (3 décembre 2026) ; d'emblée quand le
     rendez-vous porte déjà de la Gamme à régler. */
  const [etagereOuverte, setEtagereOuverte] = useState(gammeEncore.length > 0);
  const [chercheProduit, setChercheProduit] = useState('');
  const [panier, setPanier] = useState<Record<string, number>>(
    () => Object.fromEntries(gammeEncore.map((l) => [l.id, Math.max(0, Math.round(l.qty || 0))])
      .filter(([, q]) => (q as number) > 0)),
  );

  const [mouvementsStock] = useMouvementsStock();
  /* Rangés comme au catalogue : la Maison a mis de l'ordre, on ne le rebat pas. */
  const produitsBranche = useMemo(
    () => [...produitsCatalogue].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)),
    [produitsCatalogue],
  );
  /* CE QU'IL EN RESTE, DIT AVANT LA VENTE. La réserve se lit au journal des
     mouvements, comme partout : un compteur posé à côté finirait par ne plus
     lui correspondre, et personne ne saurait lequel croire. */
  const resteEnReserve = (id: string): number | null => {
    const fiche = fichePourGamme(id, branch.id);
    return fiche ? stockDe(fiche.id, mouvementsStock) : null;
  };
  /* LE PRIX PROMIS FAIT FOI. Le tarif d'un produit se fige à la pose, comme
     celui d'un geste : facturer au catalogue du jour ce qu'on a annoncé trois
     semaines plus tôt, c'est demander à la cliente de payer une hausse qu'elle
     n'a pas vue. La remise de ligne consentie alors est déjà dedans.

     Ce qu'on ajoute ICI, en revanche, se vend au tarif d'aujourd'hui : rien
     n'a été promis. */
  const prixProduit = (id: string): number => {
    const promise = gammePromise.find((l) => l.id === id);
    if (promise) {
      const q = Math.max(1, Math.round(promise.qty || 1));
      return Math.round(ligneNetteXof(promise) / q);
    }
    return produitsBranche.find((pr) => pr.id === id)?.priceXof ?? 0;
  };
  const nomProduit = (id: string) => produitsBranche.find((pr) => pr.id === id)?.name ?? 'Produit';
  const totalGamme = useMemo(
    () => Object.entries(panier).reduce((n, [id, q]) => n + prixProduit(id) * Math.max(0, q), 0),
    [panier, produitsBranche],
  );
  const auPanier = (id: string, delta: number) => setPanier((prev) => {
    const q = Math.max(0, (prev[id] ?? 0) + delta);
    const next = { ...prev };
    if (q === 0) delete next[id]; else next[id] = q;
    return next;
  });

  /* ══ LA GAMME A SON PROPRE MOYEN — 7 septembre 2026 ═══════════════
     « J'aimerais encaisser les 60 000 F et les 30 000 F… que chaque paiement
     aille à sa place » (Yéman). Le versement de la Gamme copiait le moyen du
     rituel : un rituel en MoMo et des flacons en espèces s'écrivaient tous
     deux « MoMo », et le tiroir des espèces ne tombait plus juste le soir.
     Vide = le même moyen que le rituel, le cas de presque tous les passages. */
  const [payGammeChoisi, setPayGammeChoisi] = useState<'' | PaymentMethod>('');
  const [gammeBoxChoisie, setGammeBoxChoisie] = useState('');
  /* ══ LA CAISSE SE DÉDUIT, ELLE NE SE DEVINE PAS — 17 octobre 2026 ══
     Le 13 septembre : « je ne veux pas que la caisse KkiaPay soit
     présélectionnée » ; la première de la liste se posait d'office, et des
     espèces partaient dans le tiroir du paiement en ligne. La liste partait
     donc vide. Depuis le 17 octobre (maquette 8kpQtpQh…), chaque part reçoit
     la caisse que SA décision nomme pour son moyen et pour qui encaisse
     (`caisseProposee`) : jamais « la première venue ». La direction seule la
     change ; quand aucune ne se nomme, chacun la choisit. */
  /* ══ MND PAY À L'ENCAISSEMENT DU RITUEL — 16 octobre 2026 ══════════
     Le comptant peut se DEMANDER : au vert de FedaPay, le moyen réel et la
     caisse MND PAY se posent, puis l'encaissement d'aujourd'hui se fait,
     inchangé. Le versement porte l'identifiant de la demande : c'est ce qui
     le rattache (sinon l'argent paraîtrait « à rattacher » au journal). */
  const [mndAFermer, setMndAFermer] = useState<DemandeMndPay | null>(null);
  const mndPayRef = useRef<DemandeMndPay | null>(null);
  /* La facture garde la date du RITUEL (le jour de la prestation), pas celle du
     jour où l'on encaisse — modifiable au besoin. */
  const [invDate, setInvDate] = useState(appt.date || todayISO());
  /* LA DATE DU PAIEMENT N'EST PAS CELLE DE LA FACTURE. La piece porte le jour du
     rituel ; l'argent, lui, entre le jour ou il est remis. Prunelle a prepaye en
     juillet un rituel du 8 aout : forcer les deux a la meme date rangeait ses
     68 000 F dans les encaissements d'aout, ou ils ne sont jamais entres. */
  /* UNE ANNÉE ANTÉRIEURE (17 octobre 2026) : on rattrape l'histoire, l'argent
     se date du rituel ; « Aujourd'hui » reste à un geste dans « Et ensuite ». */
  /* UNE CAPTURE LUE (19 octobre 2026) date l'argent du jour du transfert ;
     la règle de l'année antérieure passe d'abord : tout son argent se date
     du rituel. */
  const [payDate, setPayDate] = useState(() => (estAnneeAnterieure(appt.date, todayISO()) && appt.date ? appt.date : initial?.jourDuPaiement || todayISO()));
  /* Les deux dates sont JUSTES par défaut (facture = jour du rituel, paiement =
     aujourd'hui) : elles se replient en une ligne, « Modifier » les rouvre. */
  const [datesOuvertes, setDatesOuvertes] = useState(false);
  /* LE JOUR DU RITUEL, tel qu'il est écrit dessus. C'est la seule date qu'on
     veuille jamais rattraper, et la seule que le calendrier fasse chercher
     loin : un impayé de février dernier est à douze mois de reculs. */
  const jourDuRituel = appt.date || '';
  /* Avoir appliqué à ce règlement — plafonné au solde ET au reste dû. Le comptant
     ne couvre alors que ce qui reste après l'avoir. */
  /* ══ LES PARTS DU RÈGLEMENT — 17 octobre 2026 (maquette 8kpQtpQh…) ═══
     « + Un autre moyen » sur le même écran : une part en espèces, le reste en
     MTN MoMoPay, une seule pièce, chaque argent dans sa caisse. L'avoir est
     une part comme les autres (sa tuile), la seule qui ne passe par aucune
     caisse. Elles remplacent le montant, le moyen et la caisse uniques
     d'avant, et le champ d'avoir à part. */
  /* « Ce qu'elle doit » est le ticket, toujours ouvert à droite (4 novembre
     2026) : l'acompte à vérifier s'y lit sans rien ouvrir ; à gauche, on
     commence par « Comment elle paie ». */
  /* Le temps ouvert à l'arrivée se décide plus bas (`etapeParDefaut`), une
     fois la pièce connue : la Gamme d'abord (3 décembre 2026), sauf quand
     l'argent arrive déjà dit (une capture lue, les espèces d'un TPE de poche). */
  const [etapeChoisie, setEtape] = useState<EtapeEncId | null | 'defaut'>('defaut');
  const [parts, setParts] = useState<PartEnc[]>(() => [
    especesRemises ? { ...partNeuve('especes', especesRemises.montantXof), note: especesRemises.note }
      : initial ? partDeLaLecture(initial, methods) : partNeuve('especes', due),
  ]);
  const montantDe = (pt: PartEnc): number => Math.max(0, Math.round(Number(pt.montantStr) || 0));
  const majPart = (id: string, patch: Partial<PartEnc>) =>
    setParts((prev) => prev.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)));
  const avoirDemande = parts.filter((pt) => pt.tuile === 'avoir').reduce((n, pt) => n + montantDe(pt), 0);
  const avoirApplied = Math.max(0, Math.min(avoirBal, due, avoirDemande));
  const amount = parts.filter((pt) => pt.tuile !== 'avoir').reduce((n, pt) => n + montantDe(pt), 0);
  const settleTotal = amount + avoirApplied; // ce qui solde le rituel ce coup-ci (comptant + avoir)
  /* LES PARTS NE DÉPASSENT JAMAIS LE RESTE : l'écran le dit au lieu de
     raboter en silence (avant, un montant trop haut était ramené au reste sans
     un mot). Un avoir au-delà du solde se dit aussi. */
  const partsTropHautes = amount + avoirDemande > due;
  const avoirTropHaut = avoirDemande > avoirBal;
  const resteAPartager = Math.max(0, due - amount - avoirDemande);
  /* Le reste dû a bougé (acompte coché, forfait) : une seule part, au nouveau
     reste, comme le faisait le champ unique. */
  const recaleLesParts = (nouveauDu: number) => setParts((prev) => {
    const base = prev[0] && prev[0].tuile !== 'mndpay' && prev[0].tuile !== 'avoir' ? prev[0] : partNeuve('especes', 0);
    return [{ ...base, montantStr: String(Math.max(0, nouveauDu)) }];
  });

  /* Toucher au forfait recale le montant proposé, comme le fait l'acompte : un
     champ qui garderait l'ancien dû ferait encaisser le mauvais montant au
     premier geste distrait. Un seul chemin, quel que soit le champ touché. */
  const majForfait = (pose: boolean, str: string) => {
    setForfaitOn(pose);
    setForfaitStr(str);
    const n = Math.max(0, Math.round(Number(String(str).replace(/[^0-9]/g, '')) || 0));
    const nouveauNet = pose && String(str).trim() !== '' ? n : apptNetXof({ ...appt, forfait: undefined }, byId);
    recaleLesParts(nouveauNet - alreadyPaid - (depositReceived ? deposit : 0));
  };
  const majForfaitParPct = (v: string) => {
    const p = Math.max(0, Math.min(100, Number(String(v).replace(',', '.')) || 0));
    majForfait(true, String(Math.max(0, Math.round(grossActuel * (1 - p / 100)))));
  };

  /* Cocher/décocher l'acompte recale le montant proposé sur le nouveau dû. */
  const toggleDepositReceived = () =>
    setDepositReceived((v) => {
      const next = !v;
      recaleLesParts(net - alreadyPaid - (next ? deposit : 0));
      return next;
    });
  /* UN POURBOIRE PAR RITUEL — 23 octobre 2026. « Refuse de donner les
     pourboires plusieurs fois sur un même rituel » (Yéman) : Brice, sur son
     poste, avait inscrit un second pourboire sur le rituel de N. M., déjà
     réglé avec le sien. Un rituel qui en porte un ne s'en voit plus
     proposer : le champ laisse la place à ce qui a été reçu, et le geste
     n'en écrit aucun. La règle : shared/pourboire-du-rituel.ts. */
  const [piecesDuPourboire] = useInvoices();
  const pourboireDeja = pourboireDejaRecu(appt, piecesDuPourboire);
  const [tipStr, setTipStr] = useState('0');
  const tip = pourboireDeja ? 0 : Math.max(0, Math.round(Number(tipStr) || 0));
  /* LE QR MONTRÉ À LA CLIENTE — 24 octobre 2026 : le moyen choisi dit lequel,
     pour que l'argent tombe dans la caisse de ce moyen. */
  const [qrAuComptoir, setQrAuComptoir] = useState<Grand | null>(null);
  /* LE POURBOIRE SE PARTAGE ENTRE TOUS. Il allait auparavant au seul maître
     officiant, retrouvé par son nom — une majuscule de différence suffisait
     alors à le faire disparaître. Ce n'est pas la règle de la Maison : le
     pourboire revient à l'équipe entière, qu'on ait touché la tête ou non,
     chacun selon sa part. Plus aucun nom à faire correspondre, donc plus
     aucun pourboire perdu. */
  const beneficiaires = team
    .filter((s) => s.branchId === branch.id)
    .map((s) => ({ id: s.id, part: s.partPourboire ?? PART_POURBOIRE_DEFAUT }));
  const partage = repartirPourboire(tip, beneficiaires);
  const nomDe = (id: string) => team.find((s) => s.id === id)?.name ?? '—';
  const remainingAfter = Math.max(0, due - settleTotal);

  /* ── LE PLAFOND DE CRÉDIT, AU MOMENT OÙ IL DÉCIDE (26 août) ────────
     Un plafond qui ne vit que sur la fiche ne sert à rien : la question « peut
     elle partir en devant ? » ne se pose qu'ICI, la main sur le tiroir. Le dû
     comparé est celui des AUTRES rituels — celui-ci est encore sur la table —
     plus ce qu'elle laisserait aujourd'hui.

     La Maison AVERTIT, elle ne bloque pas : c'est Yéman qui tient le comptoir,
     pas l'écran. Un blocage dur ferait contourner la caisse, et la trace se
     perdrait — exactement ce qu'on cherche à éviter. */
  const tetesDuFoyer = payerClient ? tetesDuCompte(payerClient, clients, families) : [payerId];
  const duAilleurs = Math.max(0, duDuCompte(tousLesRdv, tetesDuFoyer, (a) => apptDueXof(a, byId), todayISO()) - due);
  const verdict = peutPartirDevant(payerClient?.plafondCreditXof, duAilleurs, remainingAfter);
  const alerteCredit = remainingAfter > 0 && !verdict.autorise;
  /* Le prénom plutôt qu'un pronom : la Maison reçoit aussi des hommes. */
  const prenomPayeur = (payerClient?.name || '').trim().split(/\s+/)[0] || 'Cette tête';

  /* Devise étrangère — exceptionnel, ouvert depuis Paramètres (comme à la Caisse). */
  const [settings] = useSettings();
  /* LES FRAIS DES MOYENS DE PAIEMENT (22 novembre 2026) : les taux de
     Paramètres › Paiements, ceux d'avant tant que rien n'est posé. */
  const tauxCarte = tauxDe(settings.frais, 'carteTerminalPct');
  const tauxKkiaCarte = tauxDe(settings.frais, 'kkiapayCartePct');
  const tauxDesPhrases = tauxDuChoix(settings.frais);
  /* La facture part seule chez elle (17 octobre 2026). */
  const envoiDeLaPiece = useEnvoiDeLaPiece();
  const [fxManuel, setFxManuel] = useState(false);
  const [fxCodeManuel, setFxCode] = useState('EUR');
  const [fxRate, setFxRate] = useState(String(rateToXof('EUR') || ''));
  /* LE MOYEN IMPOSE SA DEVISE — 21 octobre 2026 : Zelle, Interac, Revolut,
     PayPal arrivent en USD, CAD, EUR, USD, chacun dans sa caisse à son nom.
     Le choisir parmi « Autres » ouvre la devise d'office (une seule part :
     l'argent étranger ne se découpe pas), même quand Paramètres ne l'ouvre
     pas ; le versement garde sa devise et sa valeur en francs. */
  const partEnDevise = parts.find((pt) => pt.tuile === 'autre' && !!deviseDuMoyen(methodeDeLaTuile('autre', methods, pt.autre)));
  const deviseImposee = partEnDevise ? deviseDuMoyen(methodeDeLaTuile('autre', methods, partEnDevise.autre)) : undefined;
  const fxOn = fxManuel || !!deviseImposee;
  const fxCode = deviseImposee ?? fxCodeManuel;
  const fxRateNum = Math.max(0, Number(fxRate) || 0);
  /* Ce qui traverse VRAIMENT le comptoir : le règlement ET le pourboire. À la
     Caisse c'était le net de la facture ; ici la cliente tend les deux d'un bloc,
     et convertir le seul règlement lui ferait payer le pourboire en francs. */
  const tenderXof = amount + tip;
  /* ── LES FRAIS DE LA CARTE — 21 novembre 2026 ─────────────────────────
     « Je dois rajouter les frais sur sa transaction, les frais de 4 % »
     (Yéman). La part passée au TERMINAL de la banque (la tuile « carte »)
     porte d'office ses 4 %, qu'une case décoche. Ils ne soldent rien du
     rituel : ils s'ajoutent à la pièce en une ligne, et se versent à part,
     dans la caisse de la carte (`shared/frais-de-carte-pur`). FedaPay dit
     ses propres frais ; l'argent en devise n'en porte pas. */
  const fraisDeLaPart = (pt: PartEnc): number =>
    (pt.tuile === 'carte' && !pt.sansFrais && !fxOn ? fraisDeCarteXof(montantDe(pt), tauxCarte) : 0);
  const totalFrais = parts.reduce((n, pt) => n + fraisDeLaPart(pt), 0);
  const fxAmount = fxOn && fxRateNum > 0 ? Math.round((tenderXof / fxRateNum) * 100) / 100 : 0;
  /* Une caisse ne reçoit que sa devise : les euros vont au tiroir en euros, pas
     à celui de la maison. Sans caisse dans la devise reçue, on refuse plutôt que
     de fausser deux soldes d'un coup. */
  const payCurrency = fxOn ? fxCode : currency;
  /* La caisse suit la date du versement (4 octobre 2026) : en octobre, les
     caisses d'octobre ; une correction d'avant, les anciennes. */
  const boxesDuJour = caissesPourLaDate(branchBoxes, payDate);
  /* Les caisses où cet argent PEUT entrer : la branche, la date, la devise.
     MND PAY n'en fait pas partie à la main (seul FedaPay y fait entrer). */
  const eligibleBoxes = boxesDuJour.filter((c) => cashboxCurrency(c) === payCurrency && !estLaCaisseFedaPay(c.name));

  /* ── QUI ENCAISSE, ET OÙ VA CHAQUE PART — 17 octobre 2026 ─────────────
     Le compte connecté, retrouvé à sa fiche par l'adresse qui fait foi
     (`adresseDe`). Sans fiche, ses espèces vont au tiroir commun. */
  const estDirection = useEstDirection();
  /* Annuler un encaissement efface ses factures payées : la direction seule (4 novembre 2026, règle 5 de la clôture de Grenat). */
  const souverainAuComptoir = useMaTeteAuComptoir()?.role === 'souverain';
  const monMail = (identiteCourante().mail ?? '').trim().toLowerCase();
  const maFiche = monMail ? team.find((m) => adresseDe(m) === monMail) : undefined;
  const anneePassee = estAnneeAnterieure(appt.date, todayISO());
  const proposeePour = (methode: string, boxes: typeof eligibleBoxes, enDevise: boolean): CaisseProposee => caisseProposee({
    methode, dateDuRdv: appt.date, aujourdhui: todayISO(), boxes, toutes: branchBoxes, branchId: branch.id, staffId: maFiche?.id, enDevise,
  });
  const caisseDeLaPart = (pt: PartEnc): CaisseDeLaPart => {
    if (pt.tuile === 'avoir') return { methode: 'Avoir', caisse: '', proposee: { pourquoi: 'L’avoir ne passe par aucune caisse.' }, peutChanger: false };
    if (pt.tuile === 'mndpay') {
      return {
        methode: pt.mnd?.methode ?? 'FedaPay', caisse: pt.mnd ? CAISSE_MND_PAY : '',
        proposee: { caisse: CAISSE_MND_PAY, pourquoi: 'L’argent est chez FedaPay jusqu’au reversement.' }, peutChanger: false,
      };
    }
    /* « PAYER PAR MTN » : le serveur pose lui-même l'argent dans « MTN
       Collection » à la réponse de MTN. La barre le disait « → MoMoPay
       Maison MND » (la caisse que le nom du moyen évoquait) : vu à l'essai
       réel du 12 novembre 2026, quand Mobile money a proposé MTN d'office. */
    /* KKIAPAY SUR LE TRÔNE OU PAR LE QR (22 novembre 2026) : le serveur pose l'argent
       lui-même sur la pièce, caisse KkiaPay, à la réponse de KkiaPay. */
    if (pt.tuile === 'kkiapayTrone' || pt.tuile === 'kkiapayQr') {
      return {
        methode: MOYEN_KKIAPAY, caisse: CAISSE_KKIAPAY_EN_LIGNE,
        proposee: { caisse: CAISSE_KKIAPAY_EN_LIGNE, pourquoi: 'KkiaPay pose l’argent lui-même, à sa réponse.' }, peutChanger: false,
      };
    }
    if (pt.tuile === 'mtn') {
      return {
        methode: 'MTN Collection', caisse: CAISSE_MTN_COLLECTION,
        proposee: { caisse: CAISSE_MTN_COLLECTION, pourquoi: 'MTN pose l’argent lui-même, à sa réponse.' }, peutChanger: false,
      };
    }
    const methode = methodeDeLaTuile(pt.tuile, methods, pt.autre);
    const proposee = proposeePour(methode, eligibleBoxes, fxOn);
    const peut = peutChangerLaCaisse(estDirection, proposee);
    const valide = (nom?: string) => !!nom && (eligibleBoxes.some((c) => c.name === nom) || (nom === CAISSE_ANNEES_PASSEES && anneePassee));
    const choisie = peut && valide(pt.caisseChoisie) ? pt.caisseChoisie! : '';
    return { methode, caisse: choisie || proposee.caisse || '', proposee, peutChanger: peut };
  };
  const lesCaisses = parts.map(caisseDeLaPart);
  /* Sans caisse dans la devise, on refuse ; sauf la caisse du moyen en devise
     qui naît à ce premier encaissement (21 octobre 2026). */
  const fxBlocked = fxOn && eligibleBoxes.length === 0 && !lesCaisses.some((c) => !!c.proposee.aCreer && c.caisse === c.proposee.caisse);
  /* LA TRACE DU CHÈQUE ET DE LA CARTE (18 octobre 2026, maquette « Chèque et
     carte ») : banque et numéro, ou photo ; n° d'autorisation, ou photo. Une
     part qui n'a pas la sienne retient l'encaissement. */
  const traceQuiManque = parts.map((pt, i) => {
    const fam = familleDeTrace(lesCaisses[i]?.methode);
    const m = Math.max(0, Math.round(Number(pt.montantStr) || 0));
    return fam && m > 0 && !traceSuffit(fam, pt.trace, m) ? fam : null;
  }).find((f) => f !== null) ?? null;
  /* LA PART QUI SIGNE LA PIÈCE : la première qui apporte de l'argent hors
     avoir. Son moyen et sa caisse sont ceux que les écrans à un seul moyen
     continuent de lire. */
  const iSigne = (() => {
    const avecArgent = parts.findIndex((pt) => pt.tuile !== 'avoir' && montantDe(pt) > 0);
    return avecArgent >= 0 ? avecArgent : parts.findIndex((pt) => pt.tuile !== 'avoir');
  })();
  const especesParDefaut = methods.find((m) => familleDuMoyen(m) === 'especes') ?? 'Espèces';
  const pay: PaymentMethod = iSigne >= 0 ? lesCaisses[iSigne].methode : especesParDefaut;
  const activeBox = iSigne >= 0 ? lesCaisses[iSigne].caisse : '';
  const partMnd = parts.find((pt) => pt.tuile === 'mndpay');
  const mndEnAttente = !!partMnd && !partMnd.mnd && montantDe(partMnd) > 0;
  /* La Gamme se règle toujours en francs, et jamais par la demande MND PAY
     du rituel (elle ne porte que le rituel) : « comme le rituel » prend le
     moyen de la première part hors MND PAY. */
  const gammeBoxes = boxesDuJour.filter((c) => cashboxCurrency(c) === currency && !estLaCaisseFedaPay(c.name));
  const payHorsMnd: PaymentMethod = (() => {
    const i = parts.findIndex((pt) => pt.tuile !== 'avoir' && pt.tuile !== 'mndpay');
    return i >= 0 ? lesCaisses[i].methode : especesParDefaut;
  })();
  const payGamme: PaymentMethod = payGammeChoisi || payHorsMnd;
  const gammeProposee = proposeePour(payGamme, gammeBoxes, false);
  const peutChangerGamme = peutChangerLaCaisse(estDirection, gammeProposee);
  const gammeBox = (peutChangerGamme && gammeBoxChoisie
    && (gammeBoxes.some((c) => c.name === gammeBoxChoisie) || (gammeBoxChoisie === CAISSE_ANNEES_PASSEES && anneePassee))
    ? gammeBoxChoisie : '') || gammeProposee.caisse || '';
  /* Une part d'argent réclame sa caisse ; sans aucune caisse dans la devise,
     rien ne se réclame (le blocage de devise parle déjà). */
  const caisseManquante = eligibleBoxes.length > 0
    && parts.some((pt, i) => pt.tuile !== 'avoir' && pt.tuile !== 'mndpay' && montantDe(pt) > 0 && !lesCaisses[i].caisse);
  const caisseGammeManquante = totalGamme > 0 && gammeBoxes.length > 0 && !gammeBox;
  const ditLaCaisse = caisseManquante || caisseGammeManquante;
  /* LA DEVISE NE SE DÉCOUPE PAS : un billet étranger, une seule part. */
  const basculeLaDevise = () => {
    if (deviseImposee) return;
    if (!fxOn) setParts((prev) => [{ ...(prev.find((pt) => pt.tuile !== 'avoir' && pt.tuile !== 'mndpay') ?? partNeuve('especes', 0)), montantStr: String(Math.max(0, Math.min(due, amount))), caisseChoisie: undefined, choixOuvert: false }]);
    setFxManuel(!fxManuel);
  };

  /* ── UN BLOCAGE DOIT SE DIRE — 18 août 2026 ─────────────────────
     « Quand je veux encaisser les 100 euros la case est grisée » (Yéman).

     Le bouton se grisait SANS UN MOT. La raison est bonne — un billet en euros
     doit avoir son tiroir, sinon il fausserait le bocal en francs, et la
     trésorerie additionnerait des euros à des francs. Mais une règle juste qui
     ne se dit pas devient une panne : on croit l'application cassée, on
     n'encaisse pas, et l'argent attend.

     La règle reste ; elle parle, et elle ouvre la porte qu'elle exige. */
  const [, setCashboxes] = useCashboxes();
  const creerLaCaisseDevise = () => {
    const nom = `Tiroir ${payCurrency}`;
    setCashboxes((prev) => [...prev, {
      id: `cb-${uid()}`, branchId: branch.id, name: nom, sub: `Billets en ${payCurrency}`,
      glyph: '', openingXof: 0, currency: payCurrency,
    }]);
    toast(`Caisse « ${nom} » créée, les billets en ${payCurrency} y entreront.`);
  };

  /* L'INTERRUPTEUR « REPROGRAMMER LE PROCHAIN RENDEZ-VOUS » EST RETIRÉ —
     4 novembre 2026 (maquette du prochain rituel à l'encaissement, v2). Il se
     réglait AVANT d'encaisser et posait un rendez-vous à l'aveugle. L'écran
     « C'est réglé » le remplace : après l'encaissement, la carte « Son
     prochain rituel » le propose, la date en grand, validé d'un toucher. */
  /* « C'EST RÉGLÉ » : ce que l'encaissement vient d'écrire, gardé pour
     l'écran qui suit (le ticket réglé en bref), ou la séance terminée. */
  const [regle, setRegle] = useState<EcranRegle | null>(null);

  /* LA PIÈCE DU RITUEL, LUE EN DIRECT — c'est elle qui porte le journal des
     versements depuis le 17 août. On la relit dans le magasin à chaque rendu :
     celle qu'on aurait capturée à l'ouverture vieillirait dès la première
     correction. */
  const [toutesLesPieces] = useInvoices();
  const pieceDuRituelOuverte = toutesLesPieces.find((i: Invoice) =>
    i.kind === 'facture'
    && (i.apptId === appt.id || i.id === appt.invoiceId
        || (appt.payments ?? []).some((p) => p.invoiceId === i.id)));

  /* L'ARGENT QUE LA PIÈCE PORTE ET QUE LE CARNET IGNORE (18 octobre 2026,
     le rituel d'Annick A.) : on ne l'encaisse pas une seconde fois, on
     l'inscrit au carnet d'un geste. */
  const horsCarnet = due > 0 ? argentHorsDuCarnet(appt, pieceDuRituelOuverte) : 0;
  const inscrisAuCarnet = () => {
    if (!pieceDuRituelOuverte) return;
    const piece = pieceDuRituelOuverte;
    const aInscrire = versementsAInscrireAuCarnet(appt, piece);
    if (aInscrire.length === 0) return;
    const somme = aInscrire.reduce((s, p) => s + p.amountXof, 0);
    appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
      ? {
          ...a,
          invoiceId: a.invoiceId ?? piece.id,
          paidXof: (a.paidXof ?? 0) + somme,
          payments: [...(a.payments ?? []), ...aInscrire.map((p) => ({
            id: p.id, amountXof: p.amountXof, date: p.date, method: p.method,
            /* Son heure suit la copie (P5, L15, 2 décembre 2026). */
            ...(p.time ? { time: p.time } : {}),
            ...(p.cashbox ? { cashbox: p.cashbox } : {}), invoiceId: piece.id,
          }))],
        }
      : a)));
    toast(`${fmtMoney(somme, currency)} inscrits au carnet : la facture ${piece.number} et le rendez-vous disent maintenant la même chose.`);
  };

  /* Corriger QUAND et COMMENT — jamais COMBIEN. La correction va sur la pièce
     (la vérité de l'argent) ET sur le carnet quand il porte le même versement,
     pour que les deux registres ne divergent pas. */
  const corrigerVersement = (idVersement: string, patch: Partial<InvoicePayment>) => {
    if (!pieceDuRituelOuverte) return;
    const journal = invoiceReglements(pieceDuRituelOuverte)
      .map((p) => (p.id === idVersement ? { ...p, ...patch } : p));
    invoicesStore.set((prev) => prev.map((i) => (i.id === pieceDuRituelOuverte.id
      ? { ...i, payments: journal, payment: journal[0]?.method ?? i.payment, cashbox: journal[0]?.cashbox ?? i.cashbox }
      : i)));
    appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
      ? { ...a, payments: (a.payments ?? []).map((p) => (p.id === idVersement ? { ...p, ...patch } : p)) }
      : a)));
  };

  const submitting = useRef(false); // garde-fou anti double-clic (double facture / double pourboire)
  const fullyPaid = remainingAfter === 0;

  const confirm = (garderOuvert = false) => {
    if (submitting.current) return; // évite la double-soumission (double-clic rapide)
    /* LA GAMME SEULE SUFFIT : sur un rituel déjà soldé, la cliente peut
       repartir avec un flacon — c'était impossible, le geste sortait sans
       rien dire, et le flacon partait sans pièce. */
    if (amount <= 0 && avoirApplied <= 0 && totalGamme <= 0 && tip <= 0 && !depositJustConfirmed) return;
    /* La ceinture du bouton grisé : aucun chemin n'écrit un argent sans tiroir,
       ni des parts qui dépassent le reste, ni une part MND PAY pas encore payée. */
    if (ditLaCaisse || partsTropHautes || avoirTropHaut || mndEnAttente || horsCarnet > 0 || traceQuiManque) return;
    submitting.current = true;
    /* LA CAISSE QUI N'EXISTE PAS ENCORE NAÎT au premier argent qui y entre
       (identifiant tiré de la branche : deux postes n'en font qu'une ;
       rangée, elle revient) : les années passées, les chèques, et depuis le
       21 octobre 2026 chaque caisse au nom d'un paiement. */
    const aPoser = [
      ...lesCaisses.filter((c) => !!c.caisse && c.caisse === c.proposee.caisse).map((c) => c.proposee.aCreer),
      totalGamme > 0 && gammeBox && gammeBox === gammeProposee.caisse ? gammeProposee.aCreer : undefined,
    ].filter((b): b is NonNullable<typeof b> => !!b);
    for (const neuve of aPoser) cashboxesStore.set((prev) => poseLaCaisse(prev, neuve));
    /* La pièce que CE geste écrit — le pourboire s'y attache (19 août). */
    let idPieceEncaissee: string | undefined;
    if (settleTotal > 0 || totalGamme > 0) {
      /* Facture DÉTAILLÉE : une ligne PAR prestation quand on solde tout d'un coup
         (sans acompte CRÉDITÉ ni règlement antérieur), pour que la cliente voie le
         détail. Sinon (paiement partiel / acompte), une seule ligne « Règlement ».
         Chaque prestation est facturée à son PRIX PERSONNALISÉ PLEIN (le même qu'au
         rendez-vous). Quand le net encaissé est INFÉRIEUR à la somme des prix pleins
         (prix d'origine conservé, geste commercial…), l'écart devient une REMISE
         VISIBLE (globalDiscountXof) — lisible à tout moment, plutôt que de raboter
         chaque ligne. Cas inverse rare (net > prix pleins) : on répartit pour coller. */
      const svcWeights = services.map((sv) => personalPriceXof(sv, pricing));
      const grossSum = svcWeights.reduce((s, w) => s + w, 0);
      /* L'ACOMPTE N'EST CONSOMME QU'UNE FOIS — a la PREMIERE facture du rituel.
         Il etait jusqu'ici reporte sur chaque reglement partiel suivant, ce qui
         faisait disparaitre le second versement du registre de caisse. */
      /* NI DEUX FOIS SUR LA MÊME PIÈCE — 6 novembre 2026 (Terminer et régler) :
         quand elle a déclaré avoir terminé, le Trône a déjà monté son acompte
         sur la pièce (`useLaFinDuRituel`). Encaissée ensuite au comptoir, la
         pièce ne le reçoit pas une seconde fois. */
      const acompteDejaSurLaPiece = !!pieceDuRituelOuverte && invoiceReglements(pieceDuRituelOuverte).some((v) => v.method === 'Acompte');
      const depositCredit = depositReceived && alreadyPaid === 0 && !acompteDejaSurLaPiece ? deposit : 0;

      /* CE QUE LA FACTURE PORTE. `settleTotal` est le seul RESTE encaisse ce
         coup-ci ; la facture doit valoir en plus l'acompte qu'elle consomme,
         sans quoi cet argent n'apparait dans AUCUN chiffre d'affaires (le rituel,
         portant desormais un invoiceId, est compte par sa facture et par elle
         seule). C'est la convention que `depositCreditXof` documente dans
         finance.ts : le total INCLUT l'acompte, et le champ sert uniquement a ne
         pas crediter la caisse du comptoir d'un argent entre un autre jour. */
      const factureTotal = settleTotal + depositCredit;

      /* ── UNE PIÈCE PAR RITUEL, PLUSIEURS RÈGLEMENTS — 17 août 2026 ────
         « Hermine D. devrait avoir tous ces règlements sur une même facture
         avec différentes dates de paiement ou différents moyens de paiement.
         Pas besoin de deux factures différentes le même jour. Ensuite besoin de
         savoir le montant de chaque prestation. Je ne veux pas tout en un
         bloc. » (Yéman)

         LA PIÈCE VAUT DÉSORMAIS LE RITUEL ENTIER, pas le versement du jour.
         C'est ce qui rend le détail honnête : on ne peut pas ventiler trois
         prestations sur 30 000 F quand le rituel en vaut 81 000 sans les
         proratiser — et proratiser, c'est écrire des prix que la Maison n'a
         jamais annoncés. Le bloc « Règlement · A + B + C » était la CONSÉQUENCE
         du découpage en deux pièces, pas une décision d'affichage.

         Les prestations se détaillent donc TOUJOURS, à leur prix plein, et
         l'écart avec le net du rituel se lit en remise globale — jamais en
         rabotant les lignes. */
      const lignesDuRituel = (): InvoiceLine[] => {
        if (services.length === 0) return [ligneFacture(nomForfait || apptLabel(appt, byId), net)];
        /* LE TIERS DU MOMENT SE FACTURE EN UNE LIGNE (7 novembre 2026) : « Le
           Moment se paie en 3 fois ». Ventilé sur les prix pleins des gestes,
           il se lirait comme un Moment remisé des deux tiers : or le tiers est
           une part d'un prix entier, jamais une remise. Sa pièce porte donc
           une ligne, au montant du tiers, et aucune remise globale. */
        if (appt.momentEnTrois) return [ligneFacture(nomForfait || apptLabel(appt, byId), net)];
        /* LA REMISE DE LIGNE RESTE SUR SA LIGNE — 18 août 2026 : « je dois
           voir la remise de 20 000 F sur la ligne de la prestation, avec les
           60 000 F barrés ». Elle était fondue dans la remise globale de la
           pièce : le total tombait juste, mais la ligne mentait par omission —
           on ne savait plus QUELLE prestation portait le geste. La ligne porte
           donc son prix plein ET sa remise ; seule la part restante (forfait,
           geste global) va à la remise globale. */
        /* L'index vient de `serviceIds`, pas de `services` — même garde que
           dans `alignerFacturesDuRituel` : les deux divergent dès qu'une fiche
           a quitté le catalogue, et la remise irait au geste voisin. */
        const posRituel = services.map((sv) => appt.serviceIds.indexOf(sv.id));
        const l = services.map((sv, idx) => {
          const ligne = ligneFacture(sv.name, svcWeights[idx]);
          const r = remiseDeLigne(appt, posRituel[idx] >= 0 ? posRituel[idx] : idx);
          if (r.pct > 0) ligne.discountPct = r.pct;
          if (r.xof > 0) ligne.discountXof = r.xof;
          /* CE QUE LE FORFAIT CONTIENT, GRAVÉ SUR LA PIÈCE — 4 septembre 2026.
             « Il faut traduire et sur le RDV et sur la facture » (Yéman). Le
             contenu est ÉCRIT, jamais relu au catalogue : c'est la même règle
             que les prix d'époque. Changer le forfait dans six mois ne doit
             pas réécrire ce qu'une cliente a acheté aujourd'hui. */
          const dedans = (sv.includes?.length ?? 0) > 0
            ? detailDuForfait(sv, byId, (x) => fmtMoney(x, currency), ligne.unitXof, pricing.lockCount)
            : [];
          if (dedans.length > 0) ligne.detail = dedans;
          return ligne;
        });
        /* Cas rare : le net dépasse la somme des prix pleins (montant convenu
           au-dessus du barème). On l'ajoute en clair plutôt que de gonfler les
           lignes — même geste que `alignerFacturesDuRituel`. */
        if (net > grossSum) l.push(ligneFacture('Ajustement · prix consenti ce jour-là', net - grossSum));
        return l;
      };
      const lines = lignesDuRituel();
      /* La remise GLOBALE se mesure contre le net des LIGNES — les remises de
         ligne étant déjà écrites sur elles, ne la mesurer que contre les prix
         pleins les compterait deux fois. */
      const netDesLignes = lines.reduce((s, l) => s + ligneNetXof(l), 0);
      const detailRemise = services.length > 0 && netDesLignes > net ? netDesLignes - net : 0;

      /* ── LA GAMME REJOINT LA PIÈCE ────────────────────────────────
         APRÈS le calcul de la remise globale, et c'est tout le piège : cette
         remise se mesure contre le net du RITUEL. Ajouter les produits avant
         aurait fabriqué une remise fantôme du montant exact de la Gamme.

         Chaque ligne porte son `produitId` : c'est par lui que le stock saura
         quoi sortir, et que la commission produit saura la reconnaître même
         sur une facture liée à un rendez-vous. */
      const lignesGamme: InvoiceLine[] = Object.entries(panier)
        .filter(([, q]) => q > 0)
        .map(([id, q]) => ligneProduit(id, nomProduit(id), prixProduit(id), q));
      const lignesPiece = lignesGamme.length > 0 ? [...lines, ...lignesGamme] : lines;
      /* LES FRAIS DE LA CARTE, EN DERNIER (21 novembre 2026) : comme la Gamme,
         après la remise globale, qui ne se mesure qu'au rituel. Une ligne pour
         toutes les parts au terminal ; celles d'un règlement d'avant restent
         sur la pièce (plus bas). */
      const lignesFrais: InvoiceLine[] = totalFrais > 0 ? [ligneDesFraisDeCarte(totalFrais, `il-frais-${uid()}`, tauxCarte)] : [];

      /* LES VERSEMENTS DE CE PASSAGE. Un par NATURE d'argent, car ils ne
         voyagent pas ensemble : le comptant entre en caisse, l'avoir est un
         crédit consommé, l'acompte est entré un autre jour dans une autre
         caisse. Les confondre en un seul montant, c'est perdre la trace de
         ce qui est réellement passé au comptoir. */
      const versements: InvoicePayment[] = [];
      if (depositCredit > 0) {
        versements.push({
          id: `ip-${uid()}`,
          date: appt.depositConfirmedAt ?? invDate,
          amountXof: depositCredit,
          method: 'Acompte',
          note: 'Acompte reçu avant le comptoir',
        });
      }
      /* UN VERSEMENT PAR PART (17 octobre 2026) : chaque argent dans sa
         caisse, sous le nom de qui l'a encaissé. */
      parts.forEach((pt, i) => {
        const x = montantDe(pt);
        if (pt.tuile === 'avoir' || x <= 0) return;
        const c = lesCaisses[i];
        const mnd = pt.tuile === 'mndpay' ? mndPayRef.current : null;
        const famTrace = familleDeTrace(c.methode);
        const trace = famTrace ? traceAEcrire(famTrace, pt.trace) : undefined;
        versements.push({
          /* Le versement d'une demande MND PAY garde SON identifiant. */
          id: mnd?.id ?? `ip-${uid()}`, date: payDate, amountXof: x,
          method: c.methode, cashbox: c.caisse || undefined,
          ...(trace ? { trace } : {}),
          ...(mnd ? { note: `${mnd.moyen === 'tapgo' ? 'FedaPay · Tap & Go' : 'FedaPay'}${mnd.reference ? ` · réf. ${mnd.reference}` : ''}${mnd.fraisXof > 0 ? ` · frais ${mnd.fraisXof} F payés par la cliente` : ''}` } : pt.note ? { note: pt.note } : {}),
          time: new Date().toTimeString().slice(0, 5),
          ...(quiEncaisse() ? { encaissePar: quiEncaisse() } : {}),
          /* LA DEVISE VIT SUR LE VERSEMENT — les 100 € de Stevie A., 18 août.
             Posée sur la seule pièce, elle se perdait dès que le versement
             s'inscrivait sur une pièce existante : tiroir EUR vide, PDF muet. */
          ...(fxOn && fxAmount > 0 ? { fx: { code: fxCode, rate: fxRateNum, amount: fxAmount } } : {}),
        });
        /* Les frais de cette part : leur propre versement, même moyen, même
           caisse et même ticket que la carte. Fondus dans la part, ils
           feraient croire à un rituel surpayé. */
        const frais = fraisDeLaPart(pt);
        if (frais > 0) {
          versements.push({
            id: `ip-${uid()}`, date: payDate, amountXof: frais,
            method: c.methode, cashbox: c.caisse || undefined,
            ...(trace ? { trace } : {}),
            note: NOTE_FRAIS_DE_CARTE,
            time: new Date().toTimeString().slice(0, 5),
            ...(quiEncaisse() ? { encaissePar: quiEncaisse() } : {}),
          });
        }
      });
      if (avoirApplied > 0) {
        versements.push({
          id: `ip-${uid()}`, date: payDate, amountXof: avoirApplied,
          method: 'Avoir', note: 'Réglé par avoir, crédit du compte',
          time: new Date().toTimeString().slice(0, 5),
        });
      }
      /* LA GAMME SUR SON PROPRE VERSEMENT. Fondue dans le comptant du rituel,
         elle aurait fait croire à un rituel surpayé ; et `paidXof` du
         rendez-vous, qui ne compte QUE le rituel, aurait menti. Elle se règle
         toujours comptant : on n'emporte pas un flacon à crédit. */
      if (totalGamme > 0) {
        versements.push({
          id: `ip-${uid()}`, date: payDate, amountXof: totalGamme,
          method: payGamme, cashbox: gammeBox || undefined, note: 'Gamme, produits emportés',
          time: new Date().toTimeString().slice(0, 5),
          ...(quiEncaisse() ? { encaissePar: quiEncaisse() } : {}),
        });
      }
      /* Compte famille : la facture est au nom du PARENT PAYEUR, la cliente soignée
         en mention (forClientId). */
      const avoirNote = avoirApplied > 0 ? `Réglé par avoir : ${fmtMoney(avoirApplied, currency)}${amount > 0 ? ` · comptant ${fmtMoney(amount, currency)}` : ''}` : '';
      const partialNote = fullyPaid ? '' : `Paiement partiel, reste ${fmtMoney(remainingAfter, currency)}`;
      /* Le forfait se dit sur la pièce, avec le prix plein en regard : une
         remise consentie et tue n'est pas un cadeau, c'est un prix qu'on
         n'explique pas. */
      /* UN TIERS DU MOMENT N'EST PAS UN PRIX CONSENTI (7 novembre 2026) : la
         note « au lieu de » se lirait comme une remise. Le nom du tiers suffit. */
      const forfaitNote = forfaitPose
        ? (appt.momentEnTrois ? nomForfait : `${nomForfait} · ${fmtMoney(forfaitNum, currency)} au lieu de ${fmtMoney(grossActuel, currency)}`)
        : '';
      /* LA PIÈCE DU RITUEL, S'IL EN A DÉJÀ UNE. Un second règlement s'y INSCRIT
         au lieu d'ouvrir une pièce jumelle le même jour. Le lien se lit des
         trois côtés — la pièce nomme son rituel, le rituel nomme sa dernière
         facture, et chaque versement du carnet nomme la sienne — parce qu'aucun
         seul ne couvre tous les chemins d'émission. */
      const pieceDuRituel = invoicesStore.get().find((i) =>
        i.kind === 'facture'
        && (i.apptId === appt.id || i.id === appt.invoiceId
            || (appt.payments ?? []).some((p) => p.invoiceId === i.id)));

      const creee: Invoice = nouvelleFacture({
        branchId: branch.id,
        /* Série F : l'encaissement de rituel. Le constructeur la force
           « payée » ; on rétablit ensuite le statut d'après l'argent REÇU —
           une pièce à moitié réglée est une créance, pas une attestation. */
        serie: 'F',
        clientId: payerId,
        date: invDate,
        lines: [...lignesPiece, ...lignesFrais],
        /* Remise VISIBLE : l'écart entre les prix pleins et le net encaissé —
           NOMMÉE quand c'est l'avantage du compte famille. */
        globalDiscountXof: detailRemise > 0 ? detailRemise : undefined,
        discountLabel: detailRemise > 0 && appt.remiseFamille ? 'Remise famille' : undefined,
        theme: 'Rose',
        payment: amount > 0 ? pay : (avoirApplied > 0 ? 'Avoir' : payGamme),
        cashbox: activeBox,
        clientName: payerClient?.name ?? client?.name,
        forClientId: isFamilyPayer ? appt.clientId : undefined,
        master: appt.master,
        note: [forfaitNote, avoirNote, partialNote].filter(Boolean).join(' · ') || undefined,
        /* Le pourboire rejoint la MÊME caisse que le paiement — traçable, mais
           toujours hors chiffre d'affaires (invoiceTotal l'exclut). Seulement s'il est
           partageable, pour que « à reverser aux maîtres » reste juste. */
        tipXof: partage.length > 0 ? tip : undefined,
        /* Part réglée par avoir (crédit du compte) — hors caisse physique. */
        avoirXof: avoirApplied > 0 ? avoirApplied : undefined,
        /* Part déjà REÇUE avant ce comptoir (acompte confirmé) : elle est entrée
           un autre jour, dans une autre caisse. La porter ici évite qu'elle soit
           créditée une seconde fois au solde. */
        depositCreditXof: depositCredit > 0 ? depositCredit : undefined,
        /* Ce qui a été REÇU au comptoir — règlement COMPTANT + pourboire (l'avoir
           n'est pas une devise étrangère). Le rituel reste chiffré en {currency}. */
        fx: fxOn && fxAmount > 0 ? { code: fxCode, rate: fxRateNum, amount: fxAmount } : undefined,
      });

      /* LE STATUT SUIT L'ARGENT, IL NE LE DÉCIDE PAS. Soldée quand les
         versements couvrent le total ; sinon « envoyée » — et les écrans de
         créances la comptent alors pour ce qui RESTE, pas pour son total. */
      const solder = (i: Invoice): Invoice =>
        ({ ...i, status: invoiceSoldee(i) ? 'payée' : 'envoyée' });

      let inv: Invoice;
      if (pieceDuRituel) {
        const journal = [...invoiceReglements(pieceDuRituel), ...versements];
        const premier = journal[0];
        inv = solder({
          ...pieceDuRituel,
          /* Les lignes se reconforment au rituel d'aujourd'hui — c'est la même
             pièce qui grandit, pas une pièce neuve. Les frais de carte d'un
             règlement d'avant restent : leur argent est sur la pièce. */
          lines: [...lignesPiece, ...pieceDuRituel.lines.filter(estLigneDeFraisDeCarte), ...lignesFrais],
          globalDiscountPct: 0,
          globalDiscountXof: detailRemise > 0 ? detailRemise : undefined,
          discountLabel: detailRemise > 0 && appt.remiseFamille ? 'Remise famille' : undefined,
          payments: journal,
          /* Reflet du PREMIER versement : les écrans qui ne lisent qu'un moyen
             de paiement continuent de dire vrai. */
          payment: premier?.method ?? pieceDuRituel.payment,
          cashbox: premier?.cashbox ?? pieceDuRituel.cashbox,
          avoirXof: ((pieceDuRituel.avoirXof ?? 0) + avoirApplied) || undefined,
          depositCreditXof: ((pieceDuRituel.depositCreditXof ?? 0) + depositCredit) || undefined,
          tipXof: ((pieceDuRituel.tipXof ?? 0) + (partage.length > 0 ? tip : 0)) || undefined,
          /* La devise du jour se dit AUSSI sur la pièce — pour les écrans qui
             ne lisent qu'elle ; la vérité par versement est dans le journal. */
          fx: fxOn && fxAmount > 0 ? { code: fxCode, rate: fxRateNum, amount: fxAmount } : pieceDuRituel.fx,
          note: [forfaitNote, avoirNote, partialNote].filter(Boolean).join(' · ') || undefined,
          apptId: appt.id,
        });
        const fige = inv;
        invoicesStore.set((prev) => prev.map((x) => (x.id === fige.id ? fige : x)));
      } else {
        inv = solder({ ...creee, payments: versements, apptId: appt.id });
        const fige = inv;
        invoicesStore.set((prev) => [fige, ...prev]);
      }
      idPieceEncaissee = inv.id;

      /* LE STOCK SUIT LA VENTE — par le JOURNAL, jamais par un compteur qu'on
         décrémente : un mouvement de sortie référencé au numéro de la pièce,
         exactement ce que fait la Caisse. La vitrine de Ma Couronne suit toute
         seule, et l'on peut relire d'où vient chaque sortie.

         ON NE BORNE PAS À ZÉRO : un stock négatif dit qu'on a vendu plus que ce
         qui était compté, et cette information vaut mieux qu'un zéro
         rassurant.

         SOUS L'IDENTIFIANT DE LA PIÈCE (1er décembre 2026, audit A11) : la
         base écrit la même sortie quand la pièce passe « payée » (0269) ;
         une pièce reprise pour un second règlement prend la ligne suivante. */
      for (const l of lignesGamme) {
        if (l.produitId) venteGamme(l.produitId, l.qty, inv.number, invDate, branch.id, { pieceId: inv.id, enPlus: !!pieceDuRituel });
      }
      /* Les articles à la carte de la boutique des attentions (6 novembre
         2026) : ce qui vient d'être vendu sort de leur réserve comptée. */
      sortLesArticlesVendus(lignesGamme);
      /* Avoir consommé : une écriture d'usage (−) sur le compte porteur. */
      if (avoirApplied > 0) {
        creditMovementsStore.set((prev) => [...prev, {
          id: uid(), branchId: branch.id, holderType: account.type, holderId: account.id,
          kind: 'usage', amountXof: avoirApplied, date: invDate, forClientId: appt.clientId, invoiceId: inv.id,
        }]);
      }
      /* ENCAISSER, C'EST HONORER depuis le 13 septembre 2026 : l'honneur se pose
         plus bas, une fois la pièce écrite (`honoreALEncaissement`).
         Un rituel ENCAISSÉ fige son prix (priceXof) au tarif du jour de la
         vente : le catalogue bougera, l'histoire non.
         9 octobre 2026 : TOUT versement fige, partiel compris (un premier
         acompte laissait le prix flotter), et le prix figé est celui de sa
         tête, par `prixAFiger`, lu sur la ligne encore non honorée. Un rituel
         de demain réglé d'avance fige son prix sans s'honorer : le prix payé
         ne doit plus bouger.
         10 octobre 2026 : la Gamme seule fige aussi, car elle écrit la pièce
         du rituel (`prixFigeAuReglement`). */
      /* LE CARNET GARDE SA FORME : une ligne quand une seule part apporte de
         l'argent (le cas de presque tous les passages, comme avant) ; une
         ligne par part sinon, l'avoir porté par la première. La pièce que ce
         versement vient d'émettre est nommée : c'est par ce lien que le
         registre des encaissements le datera du jour où l'argent est entré. */
      const lignesDuCarnet = (invoiceId: string): ApptPayment[] => {
        const payees = parts.map((pt, i) => ({ pt, c: lesCaisses[i], x: montantDe(pt) }))
          .filter((l) => l.pt.tuile !== 'avoir' && l.x > 0);
        /* Chaque versement porte son heure (P5, L15, 2 décembre 2026) : la
           garde d'un autre poste dit « Réglée à HH:MM ». */
        const heure = new Date().toTimeString().slice(0, 5);
        if (payees.length <= 1) {
          return [{
            id: `pay-${uid()}`, amountXof: settleTotal, date: payDate, time: heure,
            method: amount > 0 ? pay : 'Avoir', cashbox: amount > 0 ? activeBox || undefined : undefined, invoiceId,
            ...(avoirApplied > 0 ? { note: `dont ${avoirApplied} F par avoir` } : {}),
          }];
        }
        return payees.map((l, k) => ({
          id: `pay-${uid()}`, amountXof: l.x + (k === 0 ? avoirApplied : 0), date: payDate, time: heure,
          method: l.c.methode, cashbox: l.c.caisse || undefined, invoiceId,
          ...(k === 0 && avoirApplied > 0 ? { note: `dont ${avoirApplied} F par avoir` } : {}),
        }));
      };
      const freeze = prixFigeAuReglement(appt, byId, { settleTotal, totalGamme });
      appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
        ? {
            ...a,
            /* LE FORFAIT S'INSCRIT SUR LE RITUEL, pas seulement sur la pièce :
               c'est lui qui commande le net, donc les mains, les primes, les
               commissions et le Bilan. `baseXof` se réaffirme ici — c'est le
               prix plein contre lequel la Maison vient de consentir ce total.
               Un forfait posé efface les remises : on ne remise pas un prix
               déjà négocié. */
            forfait: forfaitPose
              ? {
                  nom: forfaitNom.trim() || undefined,
                  totalXof: forfaitNum,
                  baseXof: grossActuel,
                  poseAt: a.forfait && a.forfait.totalXof === forfaitNum ? a.forfait.poseAt : todayISO(),
                }
              : undefined,
            ...(forfaitPose ? { discountPct: undefined, discountXof: undefined } : {}),
            invoiceId: inv.id,
            paidXof: alreadyPaid + settleTotal,
            /* LE JOURNAL DES VERSEMENTS. Une somme ne sait pas dire quand
               l'argent est entre : chaque reglement s'inscrit ici avec SA date,
               son moyen et sa caisse. `paidXof` reste tenu a jour pour tout ce
               qui le lit encore. */
            ...(settleTotal > 0 ? {
              payments: [
                ...(a.payments ?? []),
                ...lignesDuCarnet(inv.id),
              ],
            } : {}),
            /* La DATE de reconnaissance de l'acompte : c'est ce jour-là qu'il
               entre au registre des encaissements, pas celui du rituel. */
            ...(depositReceived ? { depositConfirmed: true, depositConfirmedAt: appt.depositConfirmedAt ?? invDate } : {}),
            /* LA GAMME RÉGLÉE SE GRAVE, ligne par ligne : la pastille du
               carnet cessera de dire « à régler », et rouvrir cet écran ne
               re-proposera plus ce qui est déjà payé. */
            ...(totalGamme > 0 && (a.gamme?.length ?? 0) > 0
              ? { gamme: graveLesLignesReglees(a.gamme, panier, payDate) }
              : {}),
            /* LA GAMME AU BON MOMENT (audit B7) : ce que la carte proposait, pour la mesure. */
            ...(auBonMoment.length > 0 ? { gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), payDate) } : {}),
            ...freeze,
          }
        : a)));
    } else if (partage.length > 0) {
      /* Pourboire seul sur un rituel déjà soldé : on crée une facture minimale à 0 F
         (invoiceTotal=0 → aucun chiffre d'affaires) portant le pourboire, pour qu'il
         reste tracé dans la caisse et reversable au maître. */
      const inv: Invoice = {
        ...nouvelleFacture({
          branchId: branch.id,
          serie: 'F',
          clientId: appt.clientId,
          date: invDate,
          lines: [ligneFacture(`Pourboire · ${appt.master}`, 0)],
          theme: 'Rose',
          payment: pay,
          cashbox: activeBox,
          clientName: client?.name,
          master: appt.master,
          note: 'Pourboire',
          tipXof: tip,
        }),
        /* Reliée au rituel qu'elle remercie (23 octobre 2026) : sans ce lien,
           un second poste ne voyait pas qu'il avait déjà eu son pourboire. */
        pourboireDe: appt.id,
      };
      idPieceEncaissee = inv.id;
      invoicesStore.set((prev) => [inv, ...prev]);
    }

    /* Pourboire — PARTAGÉ entre toute l'équipe, une ligne par bénéficiaire.
       Jamais dans la facture ni dans le chiffre d'affaires. Possible même si le
       rituel est déjà soldé. LA NOTE PORTE LA CLIENTE — 19 août 2026 :
       « besoin de savoir c'est le pourboire de quelle cliente » ; une part
       sans provenance ne se relit pas dans « Mon mois ». */
    const partsEcrites = tip > 0
      ? addTipPartage(beneficiaires, tip, invDate, client?.name ?? appt.clientName ?? undefined, idPieceEncaissee)
      : [];
    const tipRecorded = tip > 0 && partsEcrites.length > 0;

    /* Confirmation d'acompte SANS encaissement : on la persiste quand même.
       (Un acompte n'honore pas : il se prend avant le rituel.) */
    if (depositJustConfirmed && settleTotal <= 0) {
      appointmentsStore.set((prev) => prev.map((x) => (x.id === appt.id
        ? { ...x, depositConfirmed: true, depositConfirmedAt: x.depositConfirmedAt ?? todayISO() }
        : x)));
    }

    /* LA VISITE REPROGRAMMÉE D'AVANT L'ENCAISSEMENT N'EXISTE PLUS (4 novembre
       2026) : la carte de « C'est réglé » propose le prochain rendez-vous,
       et un toucher le pose, une seule fois pour ce rituel (`prochainDejaPose`). */

    /* ══ ENCAISSER, C'EST HONORER — 13 septembre 2026 ══════════════════
       L'annonce se fait dans « C'est réglé », ou dans la ligne du règlement. */
    const honneur = settleTotal > 0 ? honoreALEncaissement(appt.id, byId, { muet: true }) : undefined;
    /* ══ « C'EST RÉGLÉ » — 4 novembre 2026 ═════════════════════════════════
       La fenêtre ne se ferme plus à l'encaissement d'un rituel qui a eu lieu :
       elle passe à « C'est réglé », son prochain rituel à gauche, le ticket
       réglé en bref à droite. Un second règlement à suivre, un rituel de
       demain réglé d'avance, la Gamme ou un pourboire seuls : elle se ferme
       comme avant. */
    const montreLeRegle = !garderOuvert && settleTotal > 0 && (honneur?.etat === 'honore' || honneur?.etat === 'deja')
      && !!appt.clientId && appt.serviceIds.length > 0;
    let cheminDeLAvis: string | undefined;

    /* ── L'AVIS GOOGLE DE LA PREMIÈRE VENUE — 18 août 2026 ─────────────
       « Je veux que mes nouvelles clientes de passage laissent un avis
       Google une fois la prestation terminée. »

       Le moment est CELUI-CI : le rituel vient d'être soldé, la cliente est
       encore à la porte, contente. On ouvre WhatsApp avec le message déjà
       écrit — un seul geste pour l'envoyer, rien ne part sans la main du
       comptoir. Seulement à la PREMIÈRE pièce soldée de cette tête : une
       habituée relancée à chaque passage finirait par ne plus rien laisser.

       L'envoi VRAIMENT automatique attend l'API WhatsApp Business (dossier
       Meta) — ceci est la voie qui marche aujourd'hui, sans clé ni coût. */
    if (settleTotal > 0 && fullyPaid && (automationsActiveStore.get()['avis-premiere-venue'] !== false)) {
      const tete = clients.find((c) => c.id === appt.clientId);
      const tel = (tete?.phone ?? '').replace(/\D/g, '');
      const lien = (autoConfigStore.get().reviewLink || REVIEW_LINK_DEFAUT).trim();
      /* Les pièces d'AVANT : celles des autres rituels de cette tête. La pièce
         de CE rituel s'exclut par son lien au rendez-vous, pas par une
         variable de bloc. */
      const dejaReglees = invoicesStore.get().filter((i) =>
        i.kind === 'facture' && i.clientId === appt.clientId
        && i.apptId !== appt.id && i.id !== appt.invoiceId
        && invoiceRegleXof(i) > 0).length;
      /* L'AVIS SANS MAIN A LA PRIORITÉ — 19 août 2026 : quand l'interrupteur
         des Paramètres est allumé, c'est la fonction planifiée `avis-google`
         qui écrit à la cliente (API Meta). Ouvrir WhatsApp ici en plus, ce
         serait la relancer deux fois pour le même passage. */
      /* Pas de demande d'avis pour un rituel d'avant-hier ou plus vieux : un
         « merci pour votre passage » arrivé des jours après ferait voir le
         retard (18 octobre 2026). */
      if (tel && lien && dejaReglees === 0 && autoConfigStore.get().avisAuto !== true && appt.date >= addDaysISO(todayISO(), -1)) {
        /* Tout le prénom composé (7 novembre 2026). */
        const prenom = prenomDUsage(tete);
        const mot = `Merci pour votre passage à la Maison MND${prenom ? `, ${prenom}` : ''}. `
          + `Si le cœur vous en dit, un avis nous aiderait beaucoup : ${lien}`;
        /* ON NE SORT PAS DU TRÔNE (14 septembre) : la demande d'avis
           ouvrait `wa.me`. Elle ouvre la conversation, le mot déjà écrit —
           et la Maison saura qu'elle l'a demandé, ce que `wa.me` ne disait
           à personne. Après « C'est réglé », à sa fermeture (4 novembre
           2026) : partir tout de suite aurait fermé la carte du prochain
           rituel avant qu'on la lise. */
        cheminDeLAvis = `#${cheminDeLaConversation(tel, mot) ?? '/conversations'}`;
      }
    }
    if (cheminDeLAvis && !montreLeRegle) window.location.hash = cheminDeLAvis;

    /* RESTER POUR LE SECOND RÈGLEMENT — « je veux enregistrer un premier
       paiement sur cette facture, et ensuite le deuxième mode de paiement dans
       la même facture sans sortir ». Le versement est écrit ; on remet les
       champs à zéro pour le suivant, et le bandeau du reste dû se recalcule
       tout seul depuis le magasin. Fermer aurait obligé à retrouver le rituel
       au carnet entre deux moyens de paiement. */
    /* La capture lue qui a ouvert cet écran se marque inscrite (19 octobre 2026). */
    if (settleTotal > 0) onEncaisse?.();
    if (garderOuvert) {
      submitting.current = false;
      const t0 = parts[0]?.tuile;
      const v0 = parts[0]?.voie;
      /* Le second règlement repart de la même tuile ; « Mobile money » et
         « Carte » repartent de la règle, sans le moyen touché à la main. */
      setParts([v0
        ? { ...partNeuve(v0 === 'carte' ? 'carte' : 'momo', ''), voie: v0 }
        : partNeuve(t0 && t0 !== 'mndpay' && t0 !== 'avoir' ? t0 : 'especes', '')]);
      setTipStr('0');
    } else if (montreLeRegle) {
      /* Le ticket réglé en bref : la pièce que ce geste vient d'écrire, les
         parts et leur caisse, le pourboire ; ce qui est fait. */
      const piece = idPieceEncaissee ? invoicesStore.get().find((i) => i.id === idPieceEncaissee) : undefined;
      /* Une part au terminal se dit frais compris : c'est ce que le ticket de la banque porte. */
      const sesParts = parts.map((pt, i) => ({ c: lesCaisses[i], x: montantDe(pt) + fraisDeLaPart(pt) })).filter((l) => l.x > 0);
      setRegle({
        genre: 'regle',
        total: fullyPaid,
        montantXof: settleTotal + totalGamme + totalFrais + (tipRecorded ? tip : 0),
        resteXof: remainingAfter,
        sous: [quiNom ? `Encaissé par ${quiNom}` : 'Encaissé par ce poste', piece ? `facture ${piece.number}` : ''].filter(Boolean).join(' · '),
        lignes: [
          ...(piece?.lines ?? []).map((l) => ({ libelle: l.label, montantXof: ligneNetXof(l) })),
          ...(tip > 0 ? [{ libelle: 'Pourboire', sous: tipRecorded ? 'partagé entre l’équipe' : 'non attribué', montantXof: tip }] : []),
          ...sesParts.map((l) => ({ libelle: l.c.methode, sous: l.c.caisse ? `caisse ${l.c.caisse}` : undefined, montantXof: l.x })),
          ...(avoirApplied > 0 && !sesParts.some((l) => l.c.methode === 'Avoir') ? [{ libelle: 'Avoir', sous: 'crédit du compte', montantXof: avoirApplied }] : []),
        ],
        faits: [
          honneur?.etat === 'honore' ? ((honneur.points ?? 0) > 0 ? 'Rituel honoré, points du Cercle comptés' : 'Rituel honoré') : 'Rituel déjà honoré',
          piece ? (papierPart ? `Facture ${piece.number} prête, envoyée avec le reçu`
            : sansPapierSurSaFiche ? `Facture ${piece.number} prête, rien par WhatsApp : sa fiche le demande`
              : `Facture ${piece.number} prête, sans message`) : '',
          remainingAfter > 0 ? `Il reste ${fmtMoney(remainingAfter, currency)} dû` : '',
        ].filter(Boolean),
        avis: cheminDeLAvis,
      });
    } else {
      onClose();
    }
    /* Alerte honnête : on ne prétend jamais avoir attribué un pourboire perdu. */
    const avoirMsg = avoirApplied > 0 ? ` (dont ${fmtMoney(avoirApplied, currency)} par avoir)` : '';
    const fraisMsg = totalFrais > 0 ? ` + frais de carte ${fmtMoney(totalFrais, currency)}` : '';
    const payMsg = settleTotal > 0
      ? (fullyPaid
          ? `Réglé en totalité · ${fmtMoney(settleTotal, currency)}${avoirMsg}${fraisMsg}.`
          : `Paiement partiel enregistré · ${fmtMoney(settleTotal, currency)}${avoirMsg}${fraisMsg} · reste ${fmtMoney(remainingAfter, currency)}.`)
      : '';
    const tipMsg = tip <= 0 ? ''
      : tipRecorded ? ` · pourboire ${fmtMoney(tip, currency)} partagé en ${partsEcrites.length} parts`
      : ` · pourboire ${fmtMoney(tip, currency)} NON attribué (aucun membre du personnel dans cette branche)`;
    const depMsg = depositJustConfirmed ? `Acompte de ${fmtMoney(deposit, currency)} confirmé reçu. ` : '';
    const honneurMsg = honneur?.etat === 'honore'
      ? 'Rituel honoré.'
      : honneur?.etat === 'a-venir'
        ? `Le rituel du ${frShortAn(appt.date)} n’a pas encore eu lieu : honorez-le le jour venu.`
        : '';
    const msg = [(depMsg + (payMsg + tipMsg).replace(/^ · /, '')).trim(), honneurMsg].filter(Boolean).join(' · ') || 'Enregistré.';
    /* Succès → toast (zéro clic, la caissière enchaîne). Un pourboire NON
       attribuable, lui, doit être VU : il passe par le bandeau d'ALERTE, qui
       porte la brique, se tient sept secondes et interrompt les lecteurs
       d'écran. Il était bloquant jusqu'au 22 septembre 2026 ; la fenêtre du
       navigateur a été retirée parce qu'elle pouvait être désactivée d'une
       case à cocher, auquel cas ce pourboire ne se voyait plus DU TOUT.
       Le report de 30 ms reste : il laisse la modale se refermer d'abord. */
    /* « C'est réglé » dit le règlement à l'écran : pas de bandeau de plus. */
    if (tip > 0 && !tipRecorded) window.setTimeout(() => alerte(msg), 30);
    else if (!montreLeRegle) toast(msg);
    mndPayRef.current = null;
    /* LA FACTURE PART SEULE CHEZ ELLE — 17 octobre 2026 (« cette facture doit
       aller instantanément chez le client »). Seulement pour l'argent reçu
       AUJOURD'HUI : un rattrapage (une année passée, un versement daté d'un
       autre jour) ne réveille pas une cliente avec un vieux reçu. La règle
       des envois : une date métier, jamais l'heure de l'écriture. */
    if (idPieceEncaissee && settleTotal + totalGamme > 0 && papierPart) {
      void envoieLaFacture(idPieceEncaissee, settleTotal + totalGamme);
    }
  };

  /* L'ENVOI DE LA FACTURE APRÈS L'ENCAISSEMENT (17 octobre 2026) : le chemin
     partagé avec le Carnet et le tableau de bord (`useEnvoiDeLaPiece`). */
  const envoieLaFacture = (pieceId: string, montantXof: number) => envoiDeLaPiece.apresReglement(pieceId, montantXof, payDate, appt.date);

  /* LE VERT DE FEDAPAY ENCAISSE LE RITUEL. Le moyen réel, la caisse MND PAY
     et le montant payé sont posés au rendu d'avant ; ce rendu-ci les lit, et
     l'encaissement se fait comme si la caissière avait cliqué. */
  const mndPret = !!mndAFermer && !!partMnd?.mnd && partMnd.mnd.id === mndAFermer.id;
  useEffect(() => {
    if (!mndPret || !mndAFermer) return;
    mndPayRef.current = mndAFermer;
    setMndAFermer(null);
    confirm(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mndPret]);
  const mndOn = mndPayOuvert(settings.mndPay);

  /* ══ LE CHOIX DU MOYEN · 12 novembre 2026 ═══════════════════════════
     Chaque part posée sur « Mobile money » ou « Carte » reçoit le moyen de
     la règle (`leChoixDuMoyen`), selon le numéro de sa fiche et ce que le
     Trône sait de MTN et de FedaPay (relus chaque minute, fenêtre ouverte).
     Les parts se jugent DANS L'ORDRE : FedaPay pris par une part l'est pour
     les suivantes, jamais l'inverse (sinon deux parts se le renverraient). */
  const sante = useLaSanteDesMoyens(true, mndOn);
  const tapGoServeur = useSaitTapGo(mndOn && tapGoOuvert(settings.mndPay));
  const telDuChoix = payerClient?.phone ?? client?.phone ?? null;
  /* KKIAPAY (22 novembre 2026) : sa fenêtre s'ouvre-t-elle ici ? La clé publique au
     Trône, le réseau, et pas de panne vue depuis dix minutes. */
  const [kkiaPanneLe, setKkiaPanneLe] = useState<number | null>(null);
  const etatKkiapay = !kkiapayPeutSOuvrir()
    ? { ouvert: false, pourquoi: 'la clé KkiaPay n’est pas posée au Trône' }
    : !supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)
      ? { ouvert: false, pourquoi: 'le Trône est hors ligne' }
      : kkiaPanneLe !== null && Date.now() - kkiaPanneLe < PANNE_RETENUE_MS
        ? { ouvert: false, pourquoi: `KkiaPay ne répond pas depuis ${heureDite(kkiaPanneLe)}` }
        : { ouvert: true };
  const lesChoix: (LeChoix | null)[] = (() => {
    const tuiles: TuileEnc[] = [];
    return parts.map((p, i) => {
      const voie = p.voie;
      if (!voie) { tuiles.push(p.tuile); return null; }
      const fedapayPris = tuiles.some((t) => t === 'mndpay')
        || parts.some((q, j) => j > i && q.tuile === 'mndpay' && (q.engage || !!q.mnd || !q.voie || (q.aLaMain && RAILS[q.aLaMain].prestataire === 'fedapay')));
      const ch = leChoixDuMoyen({
        voie, telephone: telDuChoix, montantXof: montantDe(p) || resteAPartager, sante,
        tapGoOuvert: mndOn && tapGoOuvert(settings.mndPay) && tapGoServeur,
        fedapayPris, plusieursParts: parts.length > 1, enDevise: fxOn, aLaMain: p.aLaMain, kkiapay: etatKkiapay, taux: tauxDesPhrases,
      });
      tuiles.push(ch.rail && !p.engage && !p.mnd ? tuileDuRail(ch.rail) : p.tuile);
      return ch;
    });
  })();
  /* LA BASCULE : une part qui n'a rien demandé suit le moyen de la règle ;
     une demande partie (MTN ou FedaPay) ne bascule jamais. */
  const signatureDuChoix = lesChoix.map((ch, i) => `${parts[i]?.id}:${ch?.rail ?? ''}`).join('|');
  useEffect(() => {
    let change = false;
    const suivantes = parts.map((p, i) => {
      const ch = lesChoix[i];
      if (!ch || !ch.rail || p.engage || p.mnd) return p;
      const tuile = tuileDuRail(ch.rail);
      const moyenFeda = moyenFedaPayDuRail(ch.rail, telDuChoix);
      if (tuile === p.tuile && moyenFeda === p.moyenFeda) return p;
      change = true;
      return { ...p, tuile, moyenFeda, caisseChoisie: undefined, choixOuvert: false };
    });
    if (change) setParts(suivantes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signatureDuChoix, telDuChoix]);

  /* ── CE QUE LES TROIS TEMPS DISENT REPLIÉS ─────────────────────────
     Le résumé sur la ligne : on lit sans ouvrir. Un acompte à vérifier, un
     forfait qui a bougé, une remise à reporter se disent en cuivre. */
  const aReporter = appt.forfait ? null : remiseDeFactureAReporter({
    resteDuXof: due,
    remiseDejaSurLeRdvXof: appt.discountXof ?? 0,
    factures: toutesLesPieces.filter((i: Invoice) => i.kind === 'facture' && i.status === 'payée'
      && (i.apptId === appt.id || i.id === appt.invoiceId || (appt.payments ?? []).some((p) => p.invoiceId === i.id))),
  });
  const forfaitABouge = !!appt.forfait && Math.round(appt.forfait.baseXof) !== Math.round(grossActuel);
  const acompteAVerifier = deposit > 0 && !depositReceived;
  /* LE RITUEL ET SA GAMME, CHACUN SON MONTANT — 24 octobre 2026. « Je veux
     voir les 2 montants, 67 000 F et 9 000 F, dans ce qu'elle doit »
     (Yéman, A. S.) : le bloc ne disait que le rituel, et une Gamme payée avec
     lui disparaissait de ce qu'elle doit comme de ce qu'elle a versé. Chaque
     ligne de la Gamme se dit, réglée (et quand) ou à régler. */
  const gammeDuRdv = gammePromise;
  const gammeRegleeXof = gammeDuRdv.filter((l) => !!l.regleeAt).reduce((n, l) => n + ligneNetteXof(l), 0);
  const gammeARegler = gammeDuRdv.filter((l) => !l.regleeAt).reduce((n, l) => n + ligneNetteXof(l), 0);
  const gammeDuRdvXof = gammeRegleeXof + gammeARegler;
  const resumeDu = [
    gammeDuRdvXof > 0 ? `Rituel ${fmtMoney(net, currency)} + Gamme ${fmtMoney(gammeDuRdvXof, currency)}` : `Total ${fmtMoney(net, currency)}`,
    deposit > 0 && depositReceived ? `acompte −${fmtMoney(deposit, currency)}` : '',
    acompteAVerifier ? 'acompte à vérifier' : '',
    alreadyPaid + gammeRegleeXof > 0 ? `déjà reçu −${fmtMoney(alreadyPaid + gammeRegleeXof, currency)}` : '',
    gammeDuRdvXof === 0 && totalGamme > 0 ? `+ Gamme ${fmtMoney(totalGamme, currency)}` : '',
    forfaitABouge ? 'le forfait a bougé' : '',
    aReporter ? 'une remise à reporter' : '',
  ].filter(Boolean).join(' · ');
  const lignesPayees = parts.map((p, i) => ({ p, c: lesCaisses[i], x: montantDe(p) })).filter((l) => l.x > 0);
  const ditLaPart = (l: { p: PartEnc; c: CaisseDeLaPart; x: number }) =>
    `${fmtMoney(l.x, currency)} ${DIT_LA_TUILE[l.p.tuile] || `en ${l.c.methode}`}${l.c.caisse ? ` → ${l.c.caisse}` : ''}`;
  const resumePaie = lignesPayees.length > 0 ? lignesPayees.map(ditLaPart).join(' · ') : 'rien encore';
  const resumeSuite = [
    `facture ${frShort(invDate)}`,
    `argent ${frShort(payDate)}`,
    fxOn ? `en ${fxCode}` : '',
  ].filter(Boolean).join(' · ');
  /* LA GAMME SE PROPOSE ICI tant que le rituel n'a pas de pièce ouverte (une
     pièce réglée en partie ne reçoit plus de flacon : elle se règle). */
  const gammeIci = produitsBranche.length > 0 && !pieceDuRituelOuverte;
  const etapeParDefaut: EtapeEncId = initial || especesRemises ? 'paie' : gammeIci ? 'gamme' : pourboireDeja ? 'paie' : 'merci';
  const etape = etapeChoisie === 'defaut' ? etapeParDefaut : etapeChoisie;
  const bascule = (k: EtapeEncId) => setEtape(etape === k ? null : k);
  const nbProduits = Object.values(panier).reduce((n, q) => n + q, 0);
  const resumeGamme = totalGamme > 0 ? `${nbProduits} produit${nbProduits > 1 ? 's' : ''} · ${fmtMoney(totalGamme, currency)}` : 'rien à emporter';
  const resumeMerci = pourboireDeja ? `déjà reçu · ${fmtMoney(pourboireDeja.montantXof, currency)}` : tip > 0 ? `${fmtMoney(tip, currency)} pour l’équipe` : 'aucun';
  /* LES TEMPS SE NUMÉROTENT DANS L'ORDRE OÙ ILS PARAISSENT : sans la Gamme
     (une pièce déjà ouverte), le pourboire est le premier. */
  const nGamme = 1;
  const nMerci = gammeIci ? 2 : 1;
  const nPaie = nMerci + 1;
  const nSuite = nPaie + 1;

  /* ── CE QUI BLOQUE, DIT DANS LA BARRE ───────────────────────────────
     Un bouton grisé sans un mot ressemble à une panne (18 août) : la barre
     dit la première raison, une seule, celle qu'on peut régler tout de suite. */
  const blocage = horsCarnet > 0
    ? `La facture ${pieceDuRituelOuverte?.number ?? ''} porte déjà ${fmtMoney(horsCarnet, currency)} que le carnet ne connaît pas. Encaisser ici les compterait deux fois : inscrivez-les d’abord au carnet.`
    : traceQuiManque
    ? ditCeQuiManque(traceQuiManque)
    : partsTropHautes
    ? `Les parts font ${fmtMoney(amount + avoirDemande, currency)} pour ${fmtMoney(due, currency)} dû : baissez une part.`
    : avoirTropHaut
      ? `L’avoir disponible n’est que de ${fmtMoney(avoirBal, currency)}.`
      : mndEnAttente
        ? 'La part FedaPay s’encaisse seule quand FedaPay confirme : demandez-la dans « Comment elle paie ».'
        : caisseManquante
          ? 'Choisissez la caisse où entre cet argent.'
          : caisseGammeManquante
            ? 'Choisissez la caisse où entre le règlement de la Gamme.'
            : fxBlocked
              ? `Aucune caisse ne tient des billets en ${payCurrency} : créez-la dans « Et ensuite ».`
              : fxOn && fxAmount <= 0
                ? 'Indiquez le taux de la devise, dans « Et ensuite ».'
                : '';
  /* UNE PART « PAYER PAR MTN » NE S'ENCAISSE PAS ICI : le serveur pose
     l'argent sur la pièce à la réponse de MTN (11 novembre 2026). */
  /* KkiaPay sur le Trône ou par le QR (22 novembre 2026) : pareil, le serveur pose l'argent. */
  const partMtn = parts.some((pt) => pt.tuile === 'mtn' || pt.tuile === 'kkiapayTrone' || pt.tuile === 'kkiapayQr');
  const empecheTout = partMtn || horsCarnet > 0 || !!traceQuiManque || partsTropHautes || avoirTropHaut || mndEnAttente || (fxOn && fxAmount <= 0) || fxBlocked || ditLaCaisse;
  const lesAutres = autresMethodes(methods);
  /* « Remove MTN privé from there » (Yéman, 11 novembre 2026) : MoMo Privé ne
     s'offre plus. Depuis le 12 novembre, « Mobile money » porte MTN, FedaPay,
     Tap & Go et MoMoPay ; en devise, il ne s'offre pas (tous en francs). */
  const tuilesOffertes = TUILES_VUES.filter((t) => (t.id !== 'mobile' || !fxOn)
    && (t.id !== 'avoir' || avoirBal > 0)
    && (t.id !== 'autre' || lesAutres.length > 0));
  /* UN AUTRE MOYEN EN DEVISE (Zelle, Interac, Revolut, PayPal) : une seule
     part, tout le reste, et le taux du jour de sa devise. */
  const poseLAutre = (p: PartEnc, m: string) => {
    const d = deviseDuMoyen(m);
    if (!d) { majPart(p.id, { tuile: 'autre', autre: m, caisseChoisie: undefined, choixOuvert: false }); return; }
    setFxCode(d);
    setFxRate(String(rateToXof(d) || ''));
    setParts([{ ...p, tuile: 'autre', autre: m, montantStr: String(Math.max(0, Math.min(due, amount))), caisseChoisie: undefined, choixOuvert: false }]);
  };
  const choisirTuile = (p: PartEnc, t: TuileVue) => {
    if (p.mnd || p.engage) return;
    if (t === 'autre') { poseLAutre({ ...p, voie: undefined, aLaMain: undefined }, p.autre || premierAutre(lesAutres) || ''); return; }
    if (t === 'mobile' || t === 'carte') {
      /* Le moyen de la règle tout de suite (la bascule suivra seule). */
      const ch = leChoixDuMoyen({
        voie: t, telephone: telDuChoix, montantXof: montantDe(p) || resteAPartager, sante,
        tapGoOuvert: mndOn && tapGoOuvert(settings.mndPay) && tapGoServeur,
        fedapayPris: parts.some((q) => q.id !== p.id && q.tuile === 'mndpay'), plusieursParts: parts.length > 1, enDevise: fxOn, kkiapay: etatKkiapay, taux: tauxDesPhrases,
      });
      const tuile = ch.rail ? tuileDuRail(ch.rail) : (t === 'carte' ? 'carte' : 'momo');
      majPart(p.id, { voie: t, aLaMain: undefined, tuile, moyenFeda: ch.rail ? moyenFedaPayDuRail(ch.rail, telDuChoix) : undefined, caisseChoisie: undefined, choixOuvert: false });
      return;
    }
    majPart(p.id, {
      tuile: t, voie: undefined, aLaMain: undefined, moyenFeda: undefined, caisseChoisie: undefined, choixOuvert: false,
      ...(t === 'avoir' ? { montantStr: String(Math.min(avoirBal, montantDe(p) || resteAPartager)) } : {}),
    });
  };
  /* Toucher un autre moyen sous la proposition, ou revenir à elle. */
  const prendLeMoyen = (p: PartEnc, r: Rail | undefined) => {
    if (p.mnd || p.engage) return;
    const rail = r ?? null;
    majPart(p.id, {
      aLaMain: r,
      ...(rail ? { tuile: tuileDuRail(rail), moyenFeda: moyenFedaPayDuRail(rail, telDuChoix) } : {}),
      caisseChoisie: undefined, choixOuvert: false,
    });
  };
  const quiNom = prenomDe(quiEncaisse() ?? maFiche?.name ?? '');
  /* MTN MoMoPay montre le QR MoMoPay (caisse MoMoPay). Le montant se dit :
     la cliente le tape. Le QR Chap Chap de KkiaPay est retiré (12 novembre
     2026, « Le choix du moyen ») : Tap & Go et « Payer par MTN » le
     remplacent et se confirment seuls. */
  const qrDeLaTuile = (montant: number): Grand => {
    const aRegler = montant > 0 ? ` À régler : ${fmtMoney(montant, currency)}.` : '';
    const cfg = autoConfigStore.get();
    return { titre: 'Régler par MoMo.', phrase: `Marchand ${cfg.momoMarchand || MOMO_MARCHAND_DEFAUT}.${aRegler}`, valeur: cfg.momoQr || MOMO_QR_DEFAUT };
  };

  /* « C'EST RÉGLÉ » — 4 novembre 2026. Tous les crochets sont au-dessus : ce
     retour ne change pas leur ordre. */
  if (regle) {
    return (
      <EcranCEstRegle
        regle={regle}
        appt={appt}
        nom={client?.name ?? appt.clientName ?? 'Cliente'}
        sousTitre={[`rituel du ${jourEnLettres(appt.date).replace(/^./, (c) => c.toLowerCase())}${appt.time ? ` à ${heureDuMessage(appt.time)}` : ''}`, appt.master ? `avec ${appt.master}` : ''].filter(Boolean).join(' · ')}
        longueur={appt.longueur ?? client?.longueur ?? 'mi-long'}
        onClose={() => {
          onClose();
          if (regle.avis) window.location.hash = regle.avis;
        }}
      />
    );
  }

  return (
    <Modal title="Encaisser le rituel" onClose={onClose} width={1060}>
      {qrAuComptoir && <AuComptoir g={qrAuComptoir} onClose={() => setQrAuComptoir(null)} />}
      {/* L'ENCAISSEMENT EN DEUX COLONNES — 4 novembre 2026 (maquette XqKRFq4R…,
          « construis les deux ») : à gauche comment elle paie et ce qui suit ;
          à droite le ticket, collé en haut : le reste à encaisser, ce qu'elle
          doit, et la barre avec le seul bouton plein. */}
      <div className="trc-enc2">
        {/* LE CHEMIN DU RETOUR, EN HAUT — là où l'œil cherche à revenir. */}
        {onRetour && (
          <button
            type="button"
            className="trc-enc2__retour"
            onClick={onRetour}
            style={{
              alignSelf: 'flex-start', cursor: 'pointer', background: 'none', border: 'none',
              padding: 0, font: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--copper-700)',
            }}
          >
            ‹ Retour au rituel
          </button>
        )}
        {/* ═══ LE BANDEAU VIVANT (14 août, maquette validée) — il ne bouge
            jamais. Le nombre qu'on cherche en ouvrant, c'est le RESTE À
            ENCAISSER. Depuis le 17 octobre, il dit aussi QUI encaisse (c'est
            sa caisse qui reçoit les espèces) et, seulement quand c'est vrai,
            que le rendez-vous est d'une année antérieure. */}
        <aside className="trc-enc2__ticket" aria-label="Le ticket">
        <div className="trc-enc2__bandeau" style={{
          position: 'sticky', top: -1, zIndex: 3, margin: '-4px -2px 0',
          background: 'var(--color-indigo)', borderRadius: 3, padding: '13px 16px',
        }}>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 20, color: 'var(--color-ivoire)' }}>
            Encaisser · {client?.name ?? 'Cliente'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-invert-soft, #C9C3DB)', marginTop: 4 }}>
            {apptLabel(appt, byId)} · {frShortAn(appt.date)}{appt.master ? ` · avec ${appt.master}` : ''}
          </div>
          <div style={{
            display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14,
            marginTop: 11, paddingTop: 10, borderTop: '1px solid var(--hairline-invert)',
          }}>
            <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: '.2em', textTransform: 'uppercase', color: 'var(--ink-invert-soft, #C9C3DB)' }}>
              Reste à encaisser
            </span>
            {/* LE BANDEAU COMPTE LES PRODUITS : il monte à chaque flacon
                ajouté, sans qu'on ait à faire l'addition de tête. */}
            <span style={{ fontFamily: 'var(--font-serif)', fontSize: 30, color: 'var(--copper-200)', lineHeight: 1, whiteSpace: 'nowrap' }}>
              {fmtMoney(due + totalGamme, currency)}
            </span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-invert-soft, #C9C3DB)', marginTop: 8 }}>
            {quiNom ? `Encaissé par ${quiNom}` : 'Encaissé par ce poste'}
            {anneePassee ? ` · rendez-vous de ${anneeDe(appt.date)}, année antérieure : caisse des années passées` : ''}
          </div>
        </div>

        {isFamilyPayer && (
          <div style={{ fontSize: 11.5, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-pill)', padding: '4px 11px', alignSelf: 'flex-start' }}>
            Compte famille, facturé à {payerClient?.name ?? 'au parent payeur'}
          </div>
        )}

        {/* ① CE QU'ELLE DOIT — le compte du rituel, avant tout règlement. */}
        <section className="trc-enc2__du" aria-label="Ce qu’elle doit">
          <span className="trc-enc2__titre">Ce qu’elle doit</span>
          {gammeDuRdvXof > 0 ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="mnd-muted">
                  {forfaitPose ? `Rituel · ${nomForfait}` : `Rituel${appt.discountPct ? ` (remise −${appt.discountPct}%)` : ''}`}
                </span>
                <span style={{ fontFamily: 'var(--font-serif)' }}>{fmtMoney(net, currency)}</span>
              </div>
              {gammeDuRdv.map((l) => (
                <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <span className="mnd-muted">
                    Gamme · {nomProduit(l.id)}{l.qty > 1 ? ` × ${l.qty}` : ''} · {l.regleeAt ? `réglée le ${frShortAn(l.regleeAt)}` : 'à régler'}
                  </span>
                  <span style={{ fontFamily: 'var(--font-serif)', flex: 'none' }}>{fmtMoney(ligneNetteXof(l), currency)}</span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--hairline)', paddingTop: 7 }}>
                <span className="mnd-muted">Total</span>
                <span style={{ fontFamily: 'var(--font-serif)' }}>{fmtMoney(net + gammeDuRdvXof, currency)}</span>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="mnd-muted">
                {forfaitPose ? `Total · ${nomForfait}` : `Total${appt.discountPct ? ` (remise −${appt.discountPct}%)` : ''}`}
              </span>
              <span style={{ fontFamily: 'var(--font-serif)' }}>{fmtMoney(net, currency)}</span>
            </div>
          )}
          {/* LE FORFAIT NE SE POSE PLUS ICI (14 août) : il se dit au rendez-vous.
              La bande rattrape le seul cas qui demande encore une main : la
              composition a bougé depuis la promesse. */}
          {forfaitABouge && appt.forfait && (
            <div style={{ fontSize: 11.5, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              Les prestations ont changé depuis ce forfait : il portait sur{' '}
              <b>{fmtMoney(appt.forfait.baseXof, currency)}</b>, le rituel en vaut{' '}
              <b>{fmtMoney(grossActuel, currency)}</b> aujourd’hui. Le total promis tient.
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => majForfaitParPct(String(forfaitTauxPct(appt.forfait!)))}
                  style={{ cursor: 'pointer', background: 'var(--color-copper)', color: 'var(--color-ivoire)', border: 'none', borderRadius: 3, padding: '6px 12px', fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 600 }}
                >
                  Reporter le même taux (−{Math.round(forfaitTauxPct(appt.forfait) * 10) / 10} %) ·{' '}
                  {fmtMoney(Math.round(grossActuel * (1 - forfaitTauxPct(appt.forfait) / 100)), currency)}
                </button>
              </div>
            </div>
          )}
          {deposit > 0 && depositReceived && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="mnd-muted">Acompte reçu{appt.depositConfirmed ? ' · vérifié' : ''}</span><span>−{fmtMoney(deposit, currency)}</span>
            </div>
          )}
          {acompteAVerifier && (
            <div style={{ fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              Acompte de <b>{fmtMoney(deposit, currency)}</b> demandé · <b>non vérifié</b>, il n’est PAS déduit
              tant que sa réception n’est pas confirmée ci-dessous.
            </div>
          )}
          {deposit > 0 && !appt.depositConfirmed && (
            <label style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 9, fontSize: 12.5, color: 'var(--ink)', cursor: 'pointer', lineHeight: 1.45 }}>
              <input type="checkbox" checked={depositReceived} onChange={toggleDepositReceived} style={{ marginTop: 2 }} />
              <span>Acompte reçu et vérifié (MoMo contrôlé), le déduire du reste à encaisser</span>
            </label>
          )}
          {alreadyPaid + gammeRegleeXof > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="mnd-muted">Déjà encaissé</span><span>−{fmtMoney(alreadyPaid + gammeRegleeXof, currency)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: 18, borderTop: '1px solid var(--hairline)', paddingTop: 9 }}>
            <span>Total dû</span><span className="mnd-copper">{fmtMoney(due + gammeARegler, currency)}</span>
          </div>
          {/* LA PIÈCE PORTE UNE REMISE QUE LE RENDEZ-VOUS N'A PAS REÇUE (2 octobre
              2026) : on la propose ici, d'un geste, et c'est une main qui décide. */}
          {aReporter && (
            <div style={{ fontSize: 12, color: 'var(--copper-700)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', padding: '9px 11px', lineHeight: 1.5 }}>
              {aReporter.piece.includes(',') ? 'Les factures' : 'La facture'} <b>{aReporter.piece}</b> {aReporter.piece.includes(',') ? 'portent' : 'porte'} une remise que ce rendez-vous n’a pas reçue en entier :{' '}
              <b>{aReporter.libelle}</b>. Il lui en manque {fmtMoney(aReporter.xof, currency)}.
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    appointmentsStore.set((prev) => prev.map((a) => (a.id === appt.id
                      ? { ...a, ...remiseDuComptoirEcrite(a, aReporter.xof) }
                      : a)));
                    toast(`Remise de ${fmtMoney(aReporter.xof, currency)} reportée au rendez-vous.`);
                  }}
                  style={{ cursor: 'pointer', background: 'var(--color-copper)', color: 'var(--color-ivoire)', border: 'none', borderRadius: 3, padding: '6px 12px', fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 600 }}
                >
                  Reporter la remise au rendez-vous · {fmtMoney(aReporter.xof, currency)}
                </button>
              </div>
            </div>
          )}
          {alreadyPaid > 0 && souverainAuComptoir && (
            <button
              type="button"
              className="tre-link-btn tre-link-btn--danger"
              style={{ alignSelf: 'flex-start', marginTop: -4 }}
              onClick={async () => {
                if (!await demande({
                  quoi: 'Encaissement',
                  titre: `Annuler l’encaissement de ${fmtMoney(alreadyPaid, currency)} ?`,
                  dit: 'Le rituel redevient impayé, et l’avoir consommé est rendu au compte.',
                  scelle: 'La ou les factures émises pour ce règlement sont SUPPRIMÉES : une pièce atteste un paiement, et le paiement annulé elle n’a plus d’objet.',
                  accepter: 'Annuler l’encaissement',
                  refuser: 'Garder l’encaissement',
                  dur: true,
                })) return;
                const r = cancelAppointmentPayment(appt);
                const pieces = r.invoicesRemoved > 1 ? `${r.invoicesRemoved} factures supprimées` : 'facture supprimée';
                toast(`Encaissement annulé · ${fmtMoney(alreadyPaid, currency)}${r.invoicesRemoved > 0 ? ` · ${pieces}` : ''}`);
                onClose();
              }}
            >
              Annuler l’encaissement ({fmtMoney(alreadyPaid, currency)})
            </button>
          )}
          {/* Le journal vit sur la PIÈCE depuis le 17 août ; on y corrige QUAND
              et COMMENT l'argent est entré, jamais COMBIEN (ce geste-là
              s'appelle « Annuler l'encaissement », il le dit). */}
          {((pieceDuRituelOuverte ? invoiceReglements(pieceDuRituelOuverte).length : 0)
            + (appt.payments ?? []).length) > 0 && (
            <div style={{ padding: '10px 12px', background: 'var(--color-sable)', borderRadius: 4 }}>
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 6 }}>
                Versements déjà reçus
              </div>
              {pieceDuRituelOuverte && invoiceReglements(pieceDuRituelOuverte).map((v) => (
                <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5, flexWrap: 'wrap' }}>
                  <ChampDeDate compact sens="arriere" value={v.date} onChange={(iso) => corrigerVersement(v.id, { date: iso || v.date })} style={{ width: 138, flex: 'none', fontSize: 12 }} ariaLabel="Jour où cet argent est entré" />
                  <Select
                    value={v.method}
                    onChange={(e) => corrigerVersement(v.id, { method: e.target.value })}
                    style={{ width: 128, flex: 'none', fontSize: 12 }}
                    aria-label="Moyen de ce versement"
                  >
                    {[...new Set([v.method, ...methods, 'Avoir', 'Acompte'])].filter(Boolean).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </Select>
                  <Select
                    value={v.cashbox ?? ''}
                    onChange={(e) => corrigerVersement(v.id, { cashbox: e.target.value || undefined })}
                    style={{ width: 118, flex: 'none', fontSize: 12 }}
                    aria-label="Caisse créditée"
                  >
                    <option value="">, hors caisse</option>
                    {/* Le comptoir seulement (le tri du 19 octobre 2026, règle 4). */}
                    {caissesPourCorriger(branchBoxes, v.cashbox).map((c) => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                  </Select>
                  {/* LA DEVISE SE RÉPARE ICI : on saisit ce qui a été tendu, le
                      taux s'en déduit ; `amountXof` reste la vérité comptable. */}
                  {(() => {
                    const caisse = branchBoxes.find((c) => c.name === v.cashbox);
                    const dev = caisse ? cashboxCurrency(caisse) : currency;
                    if (dev === currency) return null;
                    return (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--ink-soft)' }}>
                        reçu
                        <Input
                          inputMode="decimal"
                          value={v.fx?.code === dev ? String(v.fx.amount) : ''}
                          placeholder="0"
                          onChange={(e) => {
                            const n = Math.max(0, Number(e.target.value.replace(',', '.')) || 0);
                            corrigerVersement(v.id, {
                              fx: n > 0
                                ? { code: dev, rate: Math.round((v.amountXof / n) * 100) / 100, amount: n }
                                : undefined,
                            });
                          }}
                          style={{ width: 74, flex: 'none', fontSize: 12, textAlign: 'right' }}
                          aria-label={`Billets reçus en ${dev}`}
                        />
                        {dev}
                      </label>
                    );
                  })()}
                  <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-sans)', fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                    {fmtMoney(v.amountXof, currency)}
                    {v.fx && (
                      <span style={{ color: 'var(--copper-700)', marginLeft: 6 }}>
                        {v.fx.amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {v.fx.code}
                      </span>
                    )}
                  </span>
                </div>
              ))}
              {!pieceDuRituelOuverte && (appt.payments ?? []).map((v) => (
                <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontFamily: 'var(--font-sans)', fontSize: 12.5, marginBottom: 3 }}>
                  <span>{v.date}{v.method ? ` · ${v.method}` : ''}{v.cashbox ? ` · ${v.cashbox}` : ''}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(v.amountXof, currency)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
        {/* ═══ LA BARRE COLLANTE — ce qui est réglé, où va l'argent, et le
            bouton. Elle ne quitte jamais l'écran : la caissière lit sa phrase
            avant d'appuyer, et ce qui bloque se dit ici, en une ligne. */}
        <div className="trc-enc2__barre" style={{
          position: 'sticky', bottom: -1, zIndex: 3, margin: '0 -2px', padding: '11px 2px 2px',
          background: 'var(--color-ivoire)', borderTop: '1px solid var(--hairline)',
          /* La seconde ombre, pleine et ivoire, couvre la marge du bas : au
             téléphone, la fenêtre défile avec sa marge, et le texte passait
             sous la barre. */
          boxShadow: '0 -8px 14px -10px rgba(30, 33, 80, .18), 0 28px 0 0 var(--color-ivoire)', display: 'grid', gap: 8,
        }}>
          <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--ink)' }}>
            {lignesPayees.length > 0 ? lignesPayees.map(ditLaPart).join(' · ') : 'Rien d’encaissé pour l’instant.'}
            {totalGamme > 0 && ` · Gamme ${fmtMoney(totalGamme, currency)} → ${gammeBox || 'caisse à choisir'}`}
            {totalFrais > 0 && ` · frais de carte ${fmtMoney(totalFrais, currency)}`}
            {tip > 0 && ` · pourboire ${fmtMoney(tip, currency)}`}
            {due > 0 && settleTotal > 0 && (
              <b style={{ display: 'block', fontWeight: 600, color: remainingAfter === 0 ? 'var(--color-indigo)' : 'var(--copper-700)' }}>
                {remainingAfter === 0 ? 'Tout est réglé.' : `Il resterait ${fmtMoney(remainingAfter, currency)} dû.`}
              </b>
            )}
          </div>
          {blocage && (
            <div role="alert" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--color-brique, #96412E)', borderLeft: '2px solid var(--color-brique, #96412E)', paddingLeft: 10 }}>
              {blocage}
            </div>
          )}
          {horsCarnet > 0 && (
            <Button variant="ghost" onClick={inscrisAuCarnet} data-hors-carnet={horsCarnet}>
              Inscrire au carnet les {fmtMoney(horsCarnet, currency)} déjà sur la facture
            </Button>
          )}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--ink-soft)', cursor: sansPapierSurSaFiche ? 'default' : 'pointer' }}>
            <input type="checkbox" checked={papierPart} disabled={sansPapierSurSaFiche} onChange={(e) => setEnvoyerLePapier(e.target.checked)} style={{ accentColor: 'var(--color-copper)' }} />
            {sansPapierSurSaFiche ? 'Pas de reçu ni de facture par WhatsApp : sa fiche le demande' : 'Envoyer le reçu sur son WhatsApp'}
          </label>
          <Button
            variant="copper"
            /* Le libellé passe à la ligne : « + frais de carte » (21 novembre
               2026) le faisait déborder de la colonne. */
            style={LIBELLE_LONG}
            onClick={() => confirm()}
            disabled={(settleTotal <= 0 && totalGamme <= 0 && (tip <= 0 || partage.length === 0) && !depositJustConfirmed) || empecheTout}
          >
            {/* LE BOUTON DIT LES DEUX MONTANTS (7 septembre) : un bouton qui ne
                dit pas ce qu'il fait apprend à ne plus le lire. */}
            {fxOn && fxAmount > 0
              ? `Encaisser ${fxAmount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${fxCode}${totalGamme > 0 ? ` + Gamme ${fmtMoney(totalGamme, currency)}` : ''}`
              : settleTotal <= 0 && totalGamme > 0
                ? `Encaisser la Gamme · ${fmtMoney(totalGamme, currency)}`
                : settleTotal <= 0 && tip > 0
                  ? `Enregistrer le pourboire ${fmtMoney(tip, currency)}`
                  : settleTotal <= 0 && depositJustConfirmed
                    ? 'Confirmer l’acompte reçu'
                    /* LE TIERS DU JOUR, JAMAIS LE TOTAL (7 novembre 2026) : le Moment
                       en trois venues n'encaisse à chaque venue que son tiers. */
                    : appt.momentEnTrois && totalGamme <= 0 && totalFrais <= 0 && fullyPaid
                      ? phraseEncaisserLeTiers(appelDe(payerClient ?? client, appt.clientName), settleTotal, appt.momentEnTrois.tiers.length)
                      : `Encaisser ${fmtMoney(settleTotal, currency)}${totalGamme > 0 ? ` + Gamme ${fmtMoney(totalGamme, currency)}` : ''}${totalFrais > 0 ? ` + frais de carte ${fmtMoney(totalFrais, currency)}` : ''}${fullyPaid ? '' : ' (partiel)'}`}
          </Button>
        </div>
        </aside>

        <div className="trc-enc2__gauche">
          {/* LES SERVICES DE LA VENUE, EN LECTURE SEULE (7 novembre 2026) : « je dois voir lesquels des services je consomme à
              chaque séance » (Yéman). Rien ne se modifie ici : le prix reste la part figée de la venue. */}
          {appt.momentEnTrois && (
            <DetailDuMoment
              detail={detailDuService(byId.get(appt.serviceIds[0]), byId, {}, appt.momentEnTrois.rang)}
              titre={`Ce que comprend cette venue · ${appt.momentEnTrois.rang} sur ${appt.momentEnTrois.tiers.length}`}
              avecValeurs={false}
            />
          )}
        {/* ① LA GAMME — 3 décembre 2026 : sortie du ticket, où elle vivait
            repliée, elle est le premier temps et la fenêtre s'ouvre sur elle.
            « Pour elle, aujourd'hui », « Avant de partir », puis l'étagère, à
            découvert. Le panier est le même : le ticket et la barre le comptent. */}
        {gammeIci && (
        <EtapeEnc n={nGamme} titre="La Gamme" resume={resumeGamme} ouvert={etape === 'gamme'} onBascule={() => bascule('gamme')}>
          {/* ══ LA GAMME AU BON MOMENT · 1er décembre 2026 (audit B7) : jusqu'à
              trois propositions, chacune avec sa raison ; le panier de la
              Gamme fait le reste. */}
          {!pieceDuRituelOuverte && (
            <AuBonMoment propositions={auBonMoment} panier={panier} auPanier={auPanier} currency={currency} />
          )}
          {/* ══ AVANT DE PARTIR · 6 novembre 2026 : jusqu'à trois articles à la
              carte, choisis dans la boutique des attentions. Un toucher les
              met au panier de la Gamme, qui fait le reste. */}
          {!pieceDuRituelOuverte && (
            <AvantDePartir branchId={branch.id} produits={produitsBranche} panier={panier} auPanier={auPanier} currency={currency} />
          )}
          {/* ══ LA GAMME AU COMPTOIR — 31 août 2026 : ce qu'elle emporte
              s'ajoute à ce qu'elle doit ; ce qui est déjà facturé ne se
              retouche plus. Depuis le 3 décembre 2026, elle vit dans le premier
              temps de la fenêtre (« Remets la Gamme dans un espace visible »),
              et son étagère se déplie d'un toucher (« pas tous les produits
              visibles »). */}
          {produitsBranche.length > 0 && !pieceDuRituelOuverte && (
            <div data-enc="etagere">
              {/* À DÉPLIER (3 décembre 2026, l'après-midi) : « La Gamme doit
                  être à déplier, pas tous les produits visibles » (Yéman). Le
                  temps de la Gamme s'ouvre le premier ; l'étagère, elle, se
                  déplie d'un toucher (d'emblée seulement quand le rendez-vous
                  porte déjà de la Gamme à régler). */}
              <button
                type="button"
                aria-expanded={etagereOuverte}
                data-enc="deplier-la-gamme"
                onClick={() => setEtagereOuverte((v) => !v)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                  cursor: 'pointer', background: 'none', border: 'none', padding: '6px 0', font: 'inherit',
                }}
              >
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: 600, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                  La Gamme · ce qu’elle emporte
                </span>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
                  {totalGamme > 0 ? `${fmtMoney(totalGamme, currency)} · ` : ''}{etagereOuverte ? 'Replier' : `Déplier les ${produitsBranche.length} produits`}
                </span>
              </button>
              {etagereOuverte && (
                <div style={{ border: '1px solid var(--copper-300)', background: 'var(--copper-50)', borderRadius: 4, padding: 12, marginTop: 4 }}>
                  <Input
                    value={chercheProduit}
                    placeholder="Chercher un produit…"
                    onChange={(e) => setChercheProduit(e.target.value)}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, maxHeight: 320, overflowY: 'auto' }}>
                    {produitsBranche
                      .filter((pr) => (panier[pr.id] ?? 0) > 0
                        || normName(pr.name).includes(normName(chercheProduit)))
                      .slice(0, 40)
                      .map((pr) => {
                        const q = panier[pr.id] ?? 0;
                        const reste = resteEnReserve(pr.id);
                        const bas = reste !== null && reste <= 3;
                        return (
                          <div key={pr.id} style={{
                            display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface-card)',
                            border: '1px solid var(--hairline)', borderRadius: 3, padding: '8px 10px',
                          }}>
                            <span style={{ flex: 1, minWidth: 0 }}>
                              <span style={{ display: 'block', fontSize: 13, color: 'var(--color-indigo)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {pr.name}
                              </span>
                              <span style={{ display: 'block', fontSize: 11, marginTop: 1, color: bas ? 'var(--color-brique, #96412E)' : 'var(--ink-soft)' }}>
                                {reste === null
                                  ? 'Pas encore à l’inventaire'
                                  : bas
                                    ? `${reste} en réserve, pensez à recommander`
                                    : `${reste} en réserve`}
                              </span>
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--hairline)', borderRadius: 3, overflow: 'hidden', flex: 'none' }}>
                              <button type="button" onClick={() => auPanier(pr.id, -1)} style={{ cursor: 'pointer', border: 'none', background: 'var(--copper-50)', padding: '3px 9px', font: 'inherit', color: 'var(--ink-soft)' }}>−</button>
                              <b style={{ fontWeight: 400, padding: '3px 11px', fontVariantNumeric: 'tabular-nums', background: 'var(--surface-card)' }}>{q}</b>
                              <button type="button" onClick={() => auPanier(pr.id, 1)} style={{ cursor: 'pointer', border: 'none', background: 'var(--copper-50)', padding: '3px 9px', font: 'inherit', color: 'var(--ink-soft)' }}>+</button>
                            </span>
                            <span style={{
                              fontFamily: 'var(--font-serif)', fontSize: 16, flex: 'none', minWidth: 78, textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums', color: q > 0 ? 'var(--color-indigo)' : 'var(--ink-soft)',
                            }}>
                              {fmtMoney(pr.priceXof * Math.max(1, q), currency)}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
              {/* CHAQUE PAIEMENT À SA PLACE : les flacons peuvent partir en
                  espèces quand le rituel part en MoMo. Leur caisse se déduit
                  comme celle du rituel ; la direction seule la change. */}
              {totalGamme > 0 && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--hairline)', fontFamily: 'var(--font-sans)', fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '3px 0' }}>
                    <span className="mnd-muted">Rituel</span>
                    <b style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(due, currency)}</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '3px 0' }}>
                    <span className="mnd-muted">
                      Gamme · {Object.values(panier).reduce((n, q) => n + q, 0)} produit
                      {Object.values(panier).reduce((n, q) => n + q, 0) > 1 ? 's' : ''}
                    </span>
                    <b style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(totalGamme, currency)}</b>
                  </div>
                  <div className="tr-grid tr-grid--2" style={{ gap: 10, marginTop: 8 }}>
                    <Field label="La Gamme réglée par">
                      <Select value={payGammeChoisi} onChange={(e) => { setPayGammeChoisi(e.target.value as '' | PaymentMethod); setGammeBoxChoisie(''); }}>
                        <option value="">Comme le rituel · {payHorsMnd}</option>
                        {avecLesMoyensDeLaMaison(methods, payGammeChoisi || undefined).filter((m) => !deviseDuMoyen(m)).map((m) => <option key={m} value={m}>{m}</option>)}
                      </Select>
                    </Field>
                    <Field label="Sa caisse">
                      {peutChangerGamme && gammeBoxes.length > 0 ? (
                        <Select value={gammeBox} onChange={(e) => setGammeBoxChoisie(e.target.value)}>
                          <option value="" disabled>Choisir la caisse</option>
                          {caissesAuChoix(gammeBoxes, { staffId: maFiche?.id, estDirection, anneePassee, garder: gammeBox }).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                          {gammeBox === CAISSE_ANNEES_PASSEES && !gammeBoxes.some((c) => c.name === CAISSE_ANNEES_PASSEES) && <option value={CAISSE_ANNEES_PASSEES}>{CAISSE_ANNEES_PASSEES}</option>}
                        </Select>
                      ) : (
                        <div style={{ fontSize: 12.5, color: 'var(--color-indigo)', paddingTop: 8 }}>{gammeBox || 'à choisir'}</div>
                      )}
                    </Field>
                  </div>
                </div>
              )}
            </div>
          )}
          <Button variant="ghost" data-enc="vers-le-pourboire" onClick={() => setEtape('merci')}>Suivant : le pourboire</Button>
        </EtapeEnc>
        )}

        {/* ② LE POURBOIRE — 3 décembre 2026 : avant les moyens, son temps à lui.
            Il se partage entre toute l'équipe ; le partage se montre avant
            d'être écrit, et il entre avec l'argent reçu, dans la même caisse. */}
        <EtapeEnc n={nMerci} titre="Le pourboire" resume={resumeMerci} ouvert={etape === 'merci'} onBascule={() => bascule('merci')}>
          {/* LE POURBOIRE, AVEC L'ARGENT REÇU (sa décision) : la cliente tend
              les deux d'un bloc. Il se partage entre toute l'équipe, et le
              partage se montre avant d'être écrit. */}
          {pourboireDeja ? (
            <div style={{ padding: '9px 12px', background: 'var(--color-sable)', borderRadius: 4, fontSize: 12.5, lineHeight: 1.55 }}>
              <b style={{ fontWeight: 600 }}>Pourboire déjà reçu sur ce rituel : {fmtMoney(pourboireDeja.montantXof, currency)}</b>
              {pourboireDeja.date ? `, le ${frShortAn(pourboireDeja.date)}` : ''}.
              <span style={{ display: 'block', color: 'var(--ink-soft)' }}>
                Un rituel ne reçoit qu’un pourboire. Pour en corriger le montant, ouvrez la pièce{pourboireDeja.numero ? ` ${pourboireDeja.numero}` : ''} dans Factures.
              </span>
            </div>
          ) : (
            <>
              {/* D'UN TOUCHER (3 décembre 2026) : les montants du merci de la
                  page « Régler » ; un second toucher le retire. */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} data-enc="pourboires-d-un-toucher">
                {POURBOIRES_DU_COMPTOIR.map((v) => (
                  <button key={v} type="button" className={`trc-enc2__pill ${tip === v ? 'is-on' : ''}`} aria-pressed={tip === v}
                    onClick={() => setTipStr(tip === v ? '0' : String(v))}>
                    {fmtMoney(v, currency)}
                  </button>
                ))}
              </div>
              <Field label="Pourboire reçu avec, partagé entre l’équipe">
                <Input type="number" min={0} value={tipStr} onChange={(e) => setTipStr(e.target.value)} style={{ textAlign: 'right' }} aria-label="Pourboire" />
              </Field>
            </>
          )}
          {tip > 0 && partMnd && !partMnd.mnd && (
            <div className="mnd-muted" style={{ fontSize: 11.5, marginTop: -6 }}>Il part avec la demande FedaPay.</div>
          )}
          {tip > 0 && partage.length > 0 && (
            <div style={{ marginTop: -4, padding: '9px 12px', background: 'var(--color-sable)', borderRadius: 4 }}>
              {partage.map((pt) => (
                <div key={pt.staffId} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontFamily: 'var(--font-sans)', fontSize: 12.5, marginBottom: 2 }}>
                  <span>{nomDe(pt.staffId)}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(pt.amountXof, currency)}</span>
                </div>
              ))}
            </div>
          )}
          {tip > 0 && partage.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--trf-error, #8f3b30)', marginTop: -6 }}>
              Aucun membre du personnel dans cette branche, le pourboire ne pourra pas être partagé.
            </div>
          )}

          <Button variant="ghost" data-enc="vers-le-paiement" onClick={() => setEtape('paie')}>Suivant : le paiement</Button>
        </EtapeEnc>

        {/* ③ COMMENT ELLE PAIE — les parts, chacune sa tuile, son montant, et
            la caisse que sa décision nomme. Le pourboire, dit au temps d'avant,
            vient avec l'argent. */}
        <EtapeEnc n={nPaie} titre="Comment elle paie" resume={resumePaie} ouvert={etape === 'paie'} onBascule={() => bascule('paie')}>
          {especesRemises && (
            <p data-enc="especes-remises" style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-soft)' }}>
              {especesRemises.note} : {fmtMoney(especesRemises.montantXof, currency)}, en espèces.
            </p>
          )}
          {parts.map((p, i) => {
            const c = lesCaisses[i];
            const x = montantDe(p);
            const auChoix = caissesAuChoix(eligibleBoxes, { staffId: maFiche?.id, estDirection, anneePassee, garder: c.caisse });
            const montreLeChoix = c.peutChanger && (p.choixOuvert || !c.caisse);
            return (
              <div key={p.id} style={{ border: '1px solid var(--hairline)', borderRadius: 4, background: 'var(--color-ivoire)', padding: 10, display: 'grid', gap: 8 }}>
                {parts.length > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Part {i + 1}</span>
                    {!p.mnd && (
                      <button type="button" className="tre-link-btn" aria-label={`Retirer la part ${i + 1}`} onClick={() => setParts((prev) => prev.filter((q) => q.id !== p.id))}>Retirer</button>
                    )}
                  </div>
                )}
                <div role="radiogroup" aria-label={`Moyen de la part ${i + 1}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 6 }}>
                  {tuilesOffertes.map((t) => {
                    const prise = t.id === 'avoir' && parts.some((q) => q.id !== p.id && q.tuile === 'avoir');
                    const allumee = vueDeLaPart(p) === t.id;
                    const ch = lesChoix[i];
                    const sous = allumee && ch?.rail && (t.id === 'mobile' || t.id === 'carte') ? RAILS[ch.rail].nom.replace(/^Carte, /, '') : t.sous;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={allumee}
                        disabled={prise || !!p.mnd || !!p.engage}
                        className={`trv-pay ${allumee ? 'is-active' : ''}`}
                        style={{ padding: '9px 10px', opacity: prise ? 0.45 : 1 }}
                        onClick={() => choisirTuile(p, t.id)}
                      >
                        <div className="n">{t.nom}</div>
                        <div className="s">{sous}</div>
                      </button>
                    );
                  })}
                </div>
                {/* LE MOYEN PROPOSÉ (12 novembre 2026) : lequel, pourquoi, la panne
                    s'il y en a une, et les autres moyens à un toucher. */}
                {lesChoix[i] && !p.mnd && (() => {
                  const ch = lesChoix[i]!;
                  const fiche = ch.rail ? RAILS[ch.rail] : null;
                  const autres = autresMoyens(ch);
                  const pourquoi = p.note && p.aLaMain === 'momopay' ? 'Lu sur la capture : l’argent est déjà arrivé par MoMo.' : ch.pourquoi;
                  return (
                    <div data-choix-du-moyen={ch.rail ?? 'aucun'} style={{ display: 'grid', gap: 5, fontFamily: 'var(--font-sans)', fontSize: 12, lineHeight: 1.5, color: 'var(--ink-soft)' }}>
                      {ch.panne && (
                        <div role="status" style={{ borderLeft: '3px solid var(--color-brique, #96412E)', background: '#F6E6E1', color: '#6B2D20', padding: '6px 10px', borderRadius: '0 4px 4px 0' }}>{ch.panne}</div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
                        <span>
                          <b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{fiche ? fiche.nom : 'Aucun moyen'}</b>
                          {fiche ? ` · ${fiche.sous}` : ''}
                        </span>
                        {fiche && (
                          <span style={{ fontSize: 11, color: fiche.seConfirmeSeul ? '#1F4D37' : 'var(--copper-700)' }}>
                            {fiche.seConfirmeSeul ? 'se confirme seul' : 'à pointer le soir'}
                          </span>
                        )}
                      </div>
                      <span>{pourquoi}</span>
                      {!p.engage && (autres.length > 0 || ch.aLaMain) && (
                        <div style={{ display: 'flex', gap: '2px 12px', flexWrap: 'wrap', alignItems: 'baseline' }}>
                          {autres.length > 0 && <span>Autre moyen :</span>}
                          {autres.map((r) => (
                            <button key={r} type="button" className="tre-link-btn" onClick={() => prendLeMoyen(p, r)}>{RAILS[r].nom}</button>
                          ))}
                          {ch.aLaMain && <button type="button" className="tre-link-btn" onClick={() => prendLeMoyen(p, undefined)}>Revenir à la proposition</button>}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {p.tuile === 'momo' && !p.mnd && (
                  <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" style={{ justifySelf: 'start' }}
                    onClick={() => setQrAuComptoir(qrDeLaTuile(x || resteAPartager))}>
                    Montrer le QR à la cliente
                  </button>
                )}
                {p.tuile === 'autre' && (
                  <Select value={p.autre ?? premierAutre(lesAutres) ?? ''} onChange={(e) => poseLAutre(p, e.target.value)} aria-label="Le moyen">
                    {[...lesAutres, ...(p.autre && !lesAutres.includes(p.autre) ? [p.autre] : [])].map((m) => <option key={m} value={m}>{m}</option>)}
                  </Select>
                )}
                {/* LA DEVISE DU MOYEN SE DIT SOUS LA PART (21 octobre 2026) : le
                    taux du jour, à corriger, et ce qu'elle envoie dans sa devise ;
                    « Et ensuite » la redit, sans bascule possible. */}
                {p.id === partEnDevise?.id && deviseImposee && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    <span>1 {deviseImposee} =</span>
                    <Input type="number" min={0} step="any" value={fxRate} onChange={(e) => setFxRate(e.target.value)}
                      style={{ width: 96, textAlign: 'right' }} aria-label={`Taux de la part : 1 ${deviseImposee} en ${currency}`} />
                    <span>{currency} · à recevoir : <b style={{ color: 'var(--color-indigo)', fontWeight: 500 }}>{fxAmount > 0 ? `${fxAmount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${deviseImposee}` : '…'}</b></span>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Input
                    type="number"
                    min={0}
                    value={p.montantStr}
                    placeholder={String(x + resteAPartager)}
                    disabled={!!p.mnd}
                    onChange={(e) => majPart(p.id, { montantStr: e.target.value })}
                    style={{ textAlign: 'right', flex: 1, minWidth: 0 }}
                    aria-label={`Montant de la part ${i + 1}`}
                  />
                  <button
                    type="button"
                    className="mnd-btn mnd-btn--ghost mnd-btn--sm"
                    style={{ flex: 'none' }}
                    disabled={!!p.mnd}
                    onClick={() => majPart(p.id, { montantStr: String(p.tuile === 'avoir' ? Math.min(avoirBal, x + resteAPartager) : x + resteAPartager) })}
                  >
                    Le reste
                  </button>
                </div>
                {/* LES FRAIS DE LA CARTE (21 novembre 2026) : cochés d'office,
                    avec le montant à passer au terminal ; une case les retire. */}
                {p.tuile === 'carte' && x > 0 && !fxOn && (
                  <label data-frais-de-carte={fraisDeLaPart(p)} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: 'var(--ink-soft)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={!p.sansFrais}
                      onChange={(e) => majPart(p.id, { sansFrais: !e.target.checked })}
                      style={{ accentColor: 'var(--color-copper)', marginTop: 3 }}
                      aria-label={`Frais de carte ${tauxDit(tauxCarte)} % sur la part ${i + 1}`}
                    />
                    <span>
                      Frais de carte {tauxDit(tauxCarte)}&nbsp;% :<b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>+ {fmtMoney(fraisDeCarteXof(x, tauxCarte), currency)}</b>
                      {p.sansFrais
                        ? ' · non demandés cette fois'
                        : <> · au terminal : <b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{fmtMoney(x + fraisDeCarteXof(x, tauxCarte), currency)}</b></>}
                    </span>
                  </label>
                )}
                {/* LE TPE KKIAPAY (21 novembre 2026, au soir) : le Trône n'ajoute rien ;
                    KkiaPay ajoute lui-même ses 2,3 % pour elle, et l'écran le dit. */}
                {p.tuile === 'carteKkiapay' && x > 0 && !fxOn && (
                  <div data-frais-kkiapay={fraisKkiapayDeCarteXof(x, tauxKkiaCarte)} style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--ink-soft)' }}>
                    Au TPE KkiaPay : <b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{fmtMoney(x, currency)}</b>.
                    KkiaPay ajoute ses {tauxDit(tauxKkiaCarte)}&nbsp;% pour elle : elle paiera <b style={{ color: 'var(--color-indigo)', fontWeight: 600 }}>{fmtMoney(x + fraisKkiapayDeCarteXof(x, tauxKkiaCarte), currency)}</b>.
                  </div>
                )}
                {/* OÙ VA L'ARGENT — la caisse se déduit de qui encaisse et du
                    moyen ; la direction seule la change (17 octobre 2026). */}
                {p.tuile === 'avoir' ? (
                  <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', lineHeight: 1.5 }}>
                    Disponible {fmtMoney(avoirBal, currency)}. Crédit prépayé du compte{account.type === 'family' ? ' famille' : ''}, déduit sans passer par la caisse.
                  </div>
                ) : p.tuile !== 'mndpay' && p.tuile !== 'mtn' && p.tuile !== 'kkiapayTrone' && p.tuile !== 'kkiapayQr' && (
                  <div style={{ display: 'grid', gap: 6 }}>
                    <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--ink-soft)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
                      <span>
                        → <b style={{ color: c.caisse ? 'var(--color-indigo)' : 'var(--copper-700)', fontWeight: 600 }}>{c.caisse || 'caisse à choisir'}</b>
                        {c.caisse === CAISSE_ANNEES_PASSEES && c.proposee.anneePassee ? ` · rendez-vous de ${c.proposee.anneePassee}` : ''}
                      </span>
                      {c.caisse && c.caisse === c.proposee.caisse && <span>{c.proposee.pourquoi}</span>}
                      {!c.caisse && <span>{c.proposee.pourquoi}</span>}
                      {c.peutChanger && c.caisse && !p.choixOuvert && (
                        <button type="button" className="tre-link-btn" onClick={() => majPart(p.id, { choixOuvert: true })}>Changer</button>
                      )}
                    </div>
                    {montreLeChoix && (auChoix.length > 0 || anneePassee) && (
                      <Select value={c.caisse} onChange={(e) => majPart(p.id, { caisseChoisie: e.target.value, choixOuvert: false })} aria-label={`Caisse de la part ${i + 1}`}>
                        <option value="" disabled>Choisir la caisse</option>
                        {auChoix.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
                        {anneePassee && !auChoix.some((b) => b.name === CAISSE_ANNEES_PASSEES) && <option value={CAISSE_ANNEES_PASSEES}>{CAISSE_ANNEES_PASSEES}</option>}
                      </Select>
                    )}
                  </div>
                )}
                {p.tuile !== 'mtn' && familleDeTrace(c.methode) && x > 0 && (
                  <ChampsDeLaTrace
                    famille={familleDeTrace(c.methode)!}
                    valeur={p.trace}
                    onChange={(t) => majPart(p.id, { trace: t })}
                    branchId={branch.id}
                    etiquette={parts.length > 1 ? `Part ${i + 1}` : undefined}
                    montantXof={x}
                  />
                )}
                {/* MND PAY : la part se demande au téléphone de la cliente (ou
                    par le code USSD Tap & Go, ou un QR) et s'encaisse seule au
                    vert de FedaPay, avec les autres parts. */}
                {p.tuile === 'mndpay' && (
                  p.mnd ? (
                    <div style={{ background: '#E3F0E8', border: '1px solid #9CC7AF', borderRadius: 'var(--radius-md)', padding: 10, fontFamily: 'var(--font-sans)', fontSize: 13, color: '#1F4D37' }}>
                      Payé · {fmtMoney(x, currency)} · {p.mnd.methode} → {CAISSE_MND_PAY}
                    </div>
                  ) : x > 0 ? (
                    <PanneauMndPay
                      branchId={branch.id}
                      pieceId={appt.invoiceId ?? appt.id}
                      clientId={appt.clientId}
                      telephone={client?.phone}
                      cliente={client}
                      montantXof={x}
                      pourboireXof={tip}
                      libelle={`Maison MND · ${(client?.name ?? appt.clientName ?? 'rituel').split(' ')[0]}`}
                      currency={currency}
                      reglages={settings.mndPay}
                      moyenDeDepart={p.moyenFeda}
                      moyensPermis={p.voie === 'mobile' ? MOYENS_FEDAPAY_MOBILE : undefined}
                      onOccupe={(o) => { if (!!p.engage !== o) majPart(p.id, { engage: o }); }}
                      onPanne={() => signaleUnePanne('fedapay')}
                      onReussite={() => signaleUneReussite('fedapay')}
                      onPayee={(d) => {
                        majPart(p.id, { montantStr: String(d.montantXof), mnd: { id: d.id, methode: moyenDeLaPiece(d) } });
                        setTipStr(String(d.pourboireXof ?? 0));
                        setMndAFermer(d);
                      }}
                    />
                  ) : (
                    <div style={{ fontSize: 11.5, color: 'var(--ink-soft)' }}>Indiquez le montant de cette part, puis demandez-le.</div>
                  )
                )}
                {p.tuile === 'mtn' && (
                  <PayerParMtnAuTrone
                    rdvId={appt.id}
                    telephone={payerClient?.phone ?? client?.phone}
                    resteXof={due}
                    pourboireXof={tip}
                    currency={currency}
                    emetLaPiece={() => {
                      const t = tarifsDuRituel(appt, {
                        client, bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsCatalogue,
                      });
                      const r = factureAEnvoyer(appt, byId, appt.branchId, t.prixPlein, t.gesteDe);
                      return r.ok ? { ok: true } : { ok: false, erreur: r.erreur };
                    }}
                    onRegle={onClose}
                    onOccupe={(o) => { if (!!p.engage !== o) majPart(p.id, { engage: o }); }}
                    onPanne={() => signaleUnePanne('mtn')}
                    onFerme={signaleMtnFerme}
                    onReussite={() => signaleUneReussite('mtn')}
                  />
                )}
                {/* KKIAPAY SUR LE TRÔNE, ET LE QR DE SON RENDEZ-VOUS (22 novembre 2026) :
                    le lien « Régler » du rendez-vous, le serveur pose l'argent. */}
                {(p.tuile === 'kkiapayTrone' || p.tuile === 'kkiapayQr') && (() => {
                  const emetLaPiece = () => {
                    const t = tarifsDuRituel(appt, {
                      client, bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsCatalogue,
                    });
                    const r = factureAEnvoyer(appt, byId, appt.branchId, t.prixPlein, t.gesteDe);
                    return r.ok ? { ok: true } : { ok: false, erreur: r.erreur };
                  };
                  const onOccupe = (o: boolean) => { if (!!p.engage !== o) majPart(p.id, { engage: o }); };
                  return p.tuile === 'kkiapayTrone' ? (
                    <PayerParKkiapayAuTrone
                      rdvId={appt.id} currency={currency} emetLaPiece={emetLaPiece} onRegle={onClose} onOccupe={onOccupe}
                      telephone={payerClient?.phone ?? client?.phone} nom={payerClient?.name ?? client?.name}
                      resteXof={due} pourboireXof={tip}
                      onPanne={() => setKkiaPanneLe(Date.now())} onReussite={() => setKkiaPanneLe(null)}
                    />
                  ) : (
                    <QrDuReglementEnLigne rdvId={appt.id} currency={currency} emetLaPiece={emetLaPiece} onRegle={onClose} onOccupe={onOccupe} resteXof={due} />
                  );
                })()}
              </div>
            );
          })}
          {/* La capture du transfert remplit les cases (19 octobre 2026) : une seule part, au montant lu. */}
          {!fxOn && <DeposerUneCapture clientId={appt.clientId} onLecture={(l) => { setParts([partDeLaLecture({ montantXof: l.montantXof, moyen: l.moyen, jourDuPaiement: l.jour, reference: l.reference }, methods)]); setPayDate(estAnneeAnterieure(appt.date, todayISO()) && appt.date ? appt.date : l.jour); }} />}
          {resteAPartager > 0 && settleTotal > 0 && !fxOn && (
            <button
              type="button"
              className="tre-link-btn"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => setParts((prev) => [...prev, prev.some((q) => vueDeLaPart(q) === 'mobile') || fxOn
                ? partNeuve('especes', resteAPartager)
                : { ...partNeuve('momo', resteAPartager), voie: 'mobile' as const }])}
            >
              + Un autre moyen pour les {fmtMoney(resteAPartager, currency)} qui restent
            </button>
          )}

          {/* LA CARTE CADEAU (2 octobre 2026) : rattachée ici, elle devient
              l'avoir, et se dépense par la tuile « Avoir ». */}
          <RattacherUneCarte porteur={account} clientId={appt.clientId} nom={(client?.name ?? appt.clientName ?? '').split(' ')[0] || 'elle'} compact />

          {alerteCredit && (
            <div style={{
              borderRadius: 3, padding: '10px 13px', fontSize: 12.5, lineHeight: 1.6,
              background: 'var(--copper-50)', border: '1px solid var(--copper-300)',
            }}>
              {/* LA PHRASE DIT LA CONSÉQUENCE, PAS LA RÈGLE (26 août). */}
              {verdict.plafond === 0 ? (
                <>
                  <b style={{ fontWeight: 600 }}>
                    {prenomPayeur} n’est pas autorisé{' '}à partir sans payer.
                  </b>{' '}
                  {duAilleurs > 0
                    ? `${fmtMoney(duAilleurs, currency)} sont déjà dus par ailleurs, et ${fmtMoney(remainingAfter, currency)} s’y ajouteraient.`
                    : `${fmtMoney(remainingAfter, currency)} resteraient dus.`}
                  {' '}Pour l’autoriser, répondez à la question du crédit dans l’onglet Compte de sa fiche.
                </>
              ) : (
                <>
                  <b style={{ fontWeight: 600 }}>
                    {prenomPayeur} dépasserait de {fmtMoney(verdict.depassementXof, currency)} ce que vous l’autorisez à devoir.
                  </b>{' '}
                  Départ en devant {fmtMoney(verdict.apres, currency)}, pour une autorisation de {fmtMoney(verdict.plafond, currency)}
                  {duAilleurs > 0 ? `, dont ${fmtMoney(duAilleurs, currency)} déjà dus` : ''}.
                </>
              )}
            </div>
          )}
        </EtapeEnc>

        {/* ③ ET ENSUITE — ce qui suit le paiement et n'entre pas dans son calcul. */}
        <EtapeEnc n={nSuite} titre="Et ensuite" resume={resumeSuite} ouvert={etape === 'suite'} onBascule={() => bascule('suite')}>
          {/* LES DEUX DATES : justes par défaut (facture = jour du rituel,
              paiement = aujourd'hui, ou le jour du rituel pour une année
              antérieure), elles ne s'ouvrent que si on les change. C'est la
              date du PAIEMENT qui range l'encaissement dans le bon mois. */}
          {!datesOuvertes ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, fontFamily: 'var(--font-sans)', fontSize: 12, flexWrap: 'wrap' }}>
              <span className="mnd-muted">
                Facture au {frShortAn(invDate)} (jour du rituel) · argent entré le {frShortAn(payDate)}
              </span>
              <span style={{ display: 'flex', gap: 12, flex: 'none' }}>
                {/* RÉGLER AU JOUR DU RITUEL, EN UN GESTE (5 septembre) : il ne
                    paraît que s'il sert. */}
                {jourDuRituel && payDate !== jourDuRituel && (
                  <button type="button" className="tre-link-btn" onClick={() => setPayDate(jourDuRituel)}>
                    Daté du rituel
                  </button>
                )}
                <button type="button" className="tre-link-btn" onClick={() => setDatesOuvertes(true)}>Modifier</button>
              </span>
            </div>
          ) : (
            /* LE CALENDRIER DE LA MAISON, en français, jour avant mois (13 sept.). */
            <div className="tr-grid" style={{ gap: 14 }}>
              <Field label="Facture (jour du rituel)">
                <ChampDeDate value={invDate} onChange={setInvDate} ariaLabel="Le jour de la facture" sens="arriere" />
              </Field>
              <Field label="Paiement (l’argent entre)">
                <ChampDeDate value={payDate} onChange={setPayDate} ariaLabel="Le jour du paiement" sens="arriere" />
                <div style={{ display: 'flex', gap: 7, marginTop: 7, flexWrap: 'wrap' }}>
                  {jourDuRituel && (
                    <button
                      type="button"
                      className={`mnd-btn mnd-btn--sm ${payDate === jourDuRituel ? 'mnd-btn--copper' : 'mnd-btn--ghost'}`}
                      style={{ flex: 'none' }}
                      onClick={() => setPayDate(jourDuRituel)}
                    >
                      Le jour du rituel
                    </button>
                  )}
                  <button
                    type="button"
                    className={`mnd-btn mnd-btn--sm ${payDate === todayISO() ? 'mnd-btn--copper' : 'mnd-btn--ghost'}`}
                    style={{ flex: 'none' }}
                    onClick={() => setPayDate(todayISO())}
                  >
                    Aujourd’hui
                  </button>
                </div>
                <div className="mnd-muted" style={{ fontSize: 10.5, marginTop: 5 }}>
                  C’est elle qui range l’encaissement dans le bon mois.
                </div>
              </Field>
            </div>
          )}

          {/* LE LIEN DE PAIEMENT EN UN CLIC — la page payer.html au montant du
              reste, envoyée à la PAYEUSE sur WhatsApp, pour la cliente à
              distance. Un geste rare : il vit ici depuis le 17 octobre. */}
          {due > 0 && (() => {
            const lien = lienPaiementMomo(due);
            const tel = (payerClient?.phone ?? client?.phone ?? '').replace(/\D/g, '');
            if (!lien || !tel) return null;
            const prenom = appelDe(payerClient ?? client);
            const msg = signeLeMessage(
              `${branch.name} · votre rituel\nBonjour ${prenom}, pour régler ${fmtMoney(due, currency)} par Mobile Money, ouvrez cette page : le code à composer s'y affiche, montant compris.\n${lien}`,
            );
            return (
              <Link
                to={cheminDeLaConversation(tel, msg) ?? '/conversations'}
                style={{ alignSelf: 'flex-start', fontSize: 12, fontWeight: 600, color: 'var(--copper-700)', textDecoration: 'none' }}
              >
                Envoyer le lien de paiement par WhatsApp · {fmtMoney(due, currency)}
              </Link>
            );
          })()}

          {/* Devise étrangère — le rituel reste chiffré en {currency} ; on ne note
              ici que ce que la cliente tend au comptoir, et à quel taux. Une
              seule part : un billet étranger ne se découpe pas en moyens. */}
          {(settings.fxEnabled || !!deviseImposee) && (
            <div style={{ border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '11px 13px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                  Régler en devise étrangère
                </span>
                {deviseImposee
                  ? <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--copper-700)' }}>imposée par {partEnDevise?.autre ?? 'le moyen'}</span>
                  : <Toggle on={fxOn} onToggle={basculeLaDevise} />}
              </div>
              {fxOn && (
                <>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                    <Select
                      value={fxCode}
                      disabled={!!deviseImposee}
                      onChange={(e) => { setFxCode(e.target.value); setFxRate(String(rateToXof(e.target.value) || '')); }}
                      style={{ flex: '1 1 120px' }}
                      aria-label="Devise reçue"
                    >
                      {CURRENCIES.filter((c) => c.code !== currency).map((c) => (
                        <option key={c.code} value={c.code}>{c.code} · {c.name}</option>
                      ))}
                    </Select>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={fxRate}
                      onChange={(e) => setFxRate(e.target.value)}
                      placeholder="Taux"
                      style={{ width: 104, textAlign: 'right' }}
                      aria-label={`Taux : 1 ${fxCode} en ${currency}`}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--copper-700)', marginTop: 8, lineHeight: 1.5 }}>
                    1 {fxCode} = {fxRateNum > 0 ? `${fxRateNum} ${currency}` : '…'} · taux du jour, à corriger si besoin
                    {tip > 0 && ' · pourboire inclus'}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--copper-300)' }}>
                    <span style={{ fontSize: 12, color: 'var(--copper-700)' }}>À encaisser</span>
                    <span className="mnd-serif" style={{ fontSize: 20, color: 'var(--color-indigo)' }}>
                      {fxAmount > 0 ? `${fxAmount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${fxCode}` : '—'}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
          {fxBlocked && (
            <div className="trc-alerte">
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6 }}>
                Aucune caisse ne tient des billets en <b>{payCurrency}</b>. Un billet étranger ne peut pas
                entrer dans une caisse en {currency}, la trésorerie additionnerait des euros à des francs.
              </div>
              <Button variant="copper" size="sm" style={{ marginTop: 9 }} onClick={creerLaCaisseDevise}>
                Créer la caisse « Tiroir {payCurrency} »
              </Button>
            </div>
          )}

          {/* L'INTERRUPTEUR « REPROGRAMMER » EST RETIRÉ (4 novembre 2026) : le
              prochain rendez-vous se propose après l'encaissement, dans
              « C'est réglé », la date en grand, validé d'un toucher. */}
          <div className="mnd-muted" style={{ fontSize: 11.5, lineHeight: 1.5 }}>
            Son prochain rendez-vous se propose juste après l’encaissement, la date en grand : un toucher le valide.
          </div>

          {/* ENREGISTRER SANS SORTIR — un second règlement, un autre jour ou
              une autre fois, sur LA MÊME facture. Seulement s'il resterait
              quelque chose à encaisser. */}
          {settleTotal > 0 && remainingAfter > 0 && (
            <Button variant="ghost" onClick={() => confirm(true)} disabled={empecheTout}>
              Enregistrer ce règlement et en ajouter un autre
            </Button>
          )}
          {/* HONORER, SANS QUITTER L'ENCAISSEMENT (13 septembre) : le même geste
              que le carnet. Honorer sans encaisser émet la facture (4 octobre) ;
              un rituel à venir ne s'honore pas. */}
          {/* LA FACTURE DU FOYER — 27 octobre 2026 : un frère, une sœur, le
              même compte ou le même numéro, le même jour ; une facture qui
              les réunit, un seul message, le total. */}
          {appt.status !== 'annulé' && appt.date <= todayISO() && (() => {
            const duJour = rdvsDuFoyerLeJour(appt, tousLesRdv, clients);
            if (duJour.length < 2) return null;
            const tarifsDe = (x: Appointment) => tarifsDuRituel(x, {
              client: clients.find((c) => c.id === x.clientId), bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsCatalogue,
            });
            const aTerminer = duJour.some((x) => x.status !== 'honoré');
            const dus = duJour.filter((x) => x.status === 'honoré' && apptDueXof(x, byId) > 0);
            const qui = prenomsDuFoyer(duJour, clients);
            if (aTerminer) {
              return (
                <Button variant="ghost" style={LIBELLE_LONG} onClick={() => { const ids = piecesDuFoyer(duJour, byId, tarifsDe, { terminer: true }); if (papierPart) void envoiDeLaPiece.foyer(ids, appt.date); }}>
                  Terminer les séances de {qui} · {papierPart ? 'une facture du foyer' : 'sans message'}
                </Button>
              );
            }
            return dus.length >= 2 ? (
              <Button variant="ghost" style={LIBELLE_LONG} onClick={() => { void envoiDeLaPiece.foyer(piecesDuFoyer(duJour, byId, tarifsDe, { terminer: false }), appt.date, { renvoi: true }); }}>
                Envoyer la facture du foyer · {qui} · {fmtMoney(dus.reduce((n, x) => n + apptDueXof(x, byId), 0), currency)}
              </Button>
            ) : null;
          })()}
          {appt.status !== 'honoré' && appt.status !== 'annulé' && appt.date <= todayISO() && (() => {
            /* « TERMINER LA SÉANCE » (25 octobre 2026) : honorer, émettre la
               facture, et l'envoyer sur son WhatsApp. UN RENDEZ-VOUS PASSÉ A DEUX
               GESTES (26 octobre 2026, sa décision) : « envoyer la facture »
               part exprès ; « Honorer sans prévenir » ne dit rien à la cliente,
               pour les rattrapages (consignes du 18 et du 25 octobre). */
            const termine = (envoyer: boolean) => {
              const h = honoreSansEncaisser(appt, byId, tarifsDuRituel(appt, {
                client, bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsCatalogue,
              }));
              if (envoyer && h.facture && !h.deja) void envoiDeLaPiece.aRegler(h.facture.id, appt.date, { memePasse: true });
              /* MARQUÉ HONORÉ SANS ENCAISSER (4 novembre 2026) : la même carte
                 que « C'est réglé », proposée, validée d'un toucher. */
              if (h.honore && appt.clientId && appt.serviceIds.length > 0) {
                const maj = appointmentsStore.get().find((x) => x.id === appt.id) ?? appt;
                setRegle({
                  genre: 'seance',
                  total: false,
                  montantXof: apptDueXof(maj, byId),
                  resteXof: apptDueXof(maj, byId),
                  sous: h.facture ? `facture ${h.facture.number}, à régler` : 'rien à régler',
                  lignes: (h.facture?.lines ?? []).map((l) => ({ libelle: l.label, montantXof: ligneNetXof(l) })),
                  faits: [
                    'Rituel honoré',
                    h.facture ? (envoyer && !h.deja ? `Facture ${h.facture.number} envoyée sur son WhatsApp` : `Facture ${h.facture.number}, sans message`) : '',
                  ].filter(Boolean),
                });
              }
            };
            return appt.date === todayISO() ? (
              <Button variant="ghost" style={LIBELLE_LONG} onClick={() => termine(papierPart)}>{papierPart ? 'Terminer la séance · le reste part sur son WhatsApp' : 'Terminer la séance · sans message'}</Button>
            ) : (
              <>
                <Button variant="ghost" style={LIBELLE_LONG} onClick={() => termine(true)}>Terminer la séance · envoyer la facture</Button>
                <Button variant="ghost" onClick={() => termine(false)}>Honorer sans prévenir</Button>
              </>
            );
          })()}
          {appt.status === 'honoré' && (
            <div style={{ alignSelf: 'center', fontSize: 12, color: 'var(--trv-success, #41604A)', display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', justifyContent: 'center' }}>
              <span>Rituel honoré</span>
              {apptPaidXof(appt) > 0 ? (
                <span style={{ fontSize: 11, color: 'var(--ink-soft)' }}>· encaissé, il le reste</span>
              ) : (
                <button type="button" className="tre-link-btn tre-link-btn--danger" onClick={() => { void deshonoreLeRituel(appt, byId); }}>
                  Dés-honorer
                </button>
              )}
            </div>
          )}
          {/* RENVOYER LA FACTURE D'UN RITUEL HONORÉ QUI DOIT ENCORE — 26 octobre
              2026 (sa décision : « Oui, un bouton d'envoi »), même des jours après. */}
          {appt.status === 'honoré' && apptDueXof(appt, byId) > 0 && (() => {
            /* UNE PIÈCE, UN SEUL WHATSAPP — 1er novembre 2026 : la pièce 0166 est
               partie deux fois, à 14 h 37 puis à 22 h 08 depuis un autre poste.
               Quand le papier est déjà parti, le bouton le dit et s'appelle
               « Renvoyer » : le geste reste exprès. La pièce se choisit comme
               `factureAEnvoyer` : celle du rituel, pas payée. */
            const piece = toutesLesPieces.find((i: Invoice) => i.apptId === appt.id && i.kind === 'facture' && i.status !== 'payée');
            const partie = !!piece && pieceDejaPartie(piece);
            return (
              <Button
                variant="ghost"
                style={partie ? LIBELLE_LONG : undefined}
                onClick={() => {
                  const t = tarifsDuRituel(appt, {
                    client, bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsCatalogue,
                  });
                  const r = factureAEnvoyer(appt, byId, appt.branchId, t.prixPlein, t.gesteDe);
                  if (!r.ok) { toast(`Facture non émise : ${r.erreur}`); return; }
                  void envoiDeLaPiece.aRegler(r.inv.id, appt.date, { memePasse: true, renvoi: true });
                }}
              >
                {partie && piece ? `Renvoyer la facture · déjà ${ditLaPiecePartie(piece)}` : 'Envoyer la facture sur son WhatsApp'}
              </Button>
            );
          })()}
          {/* Le lien « Régler sa séance », suivi en direct (25 octobre 2026). */}
          {/* LE DEVIS EN DIRECT (22 novembre 2026, maquette FCTFNSr…, lot 1) :
              le maître le compose devant elle, elle le reçoit sur son téléphone. */}
          <DevisEnDirect appt={appt} services={[...byId.values()]}
            prixDuService={(sv) => tarifsDuRituel(appt, { client, bands, sets, cats: categories, byId, tousServices: [...byId.values()], produits: produitsCatalogue }).prixPlein(sv)} />
          <ReglementEnDirect appt={appt} />
          {/* Confirmé par MTN (11 novembre 2026, « Régler par MTN, QR »). */}
          <ConfirmeParMtn appt={appt} />
        </EtapeEnc>

        </div>
      </div>
    </Modal>
  );
}
