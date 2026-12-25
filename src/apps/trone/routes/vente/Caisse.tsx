import { piecesDeLaMaison, usePiecesDeLaMaison } from '../../../../shared/essai';
import { prixApresRemisePct, figeLaLigne } from '../../../../shared/arrondi-des-remises-pur';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead } from '../_ui';
import { Button, toast } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney, rateToXof } from '../../../../shared/currency';
import { CURRENCIES } from '../../../../shared/geo';
import { useSettings } from '../../../../shared/settings';
import { useCategories, useServices, useProducts, productsStore, priceModeOf, catsDansLOrdre, mondeDeCat, mondeLabel, LONGUEURS, suitLongueur, type LongueurId, type PriceMode } from '../../../../shared/catalog';
import { enClairDe, libelleDit, nomEtEnClair } from '../../../../shared/en-clair-pur';
import { venteGamme } from '../../../../shared/stock';
import { useFormations } from '../equipe/data';
import { Toggle } from '../equipe/ui';
import { useClients, useFamilies, clientsStore, remiseFamillePct, aUnPrixConvenu } from '../../../../shared/clients';
import { genreEffectif, soinsEnAttente, type SoinOffert } from '../../../../shared/parrainage-pur';
import { soinUtilise } from '../../../../shared/parrainage';
import {
  useModelBands, useBandSets, pricingOf, personalPriceXof, prixFerme, estProposable,
} from '../../../../shared/pricing';
import { ClientPicker, RdvModal, useBranchAppointments, apptLabel, apptLabelDit, apptDueXof, apptNetXof, apptTotalXof, useServicesById, partsDuRituelXof, prixAFigerAuTicket, frShortAn, apptServices, remiseDeLigne, todayISO, type RdvInitial } from '../clients/_shared';
import { SonProchainRituel } from './SonProchainRituel';
import { honoreALEncaissement, prixFigeAuReglement } from '../clients/actions';
import { appointmentsStore, useAppointments, venuesHonorees, type Appointment } from '../../../../shared/agenda';
import { useInvoices, useCashboxes, cashboxesStore, caissesPourLaDate, usePaymentMethods, invoiceTotal, invoiceReglements, ligneNetXof, cashboxCurrency, nouvelleFacture, ligneFacture, ligneProduit, invoiceRegleXof, useCredits, creditMovementsStore, avecLUsageDAvoir, creditBalanceOf, quiEncaisse, type Invoice, type InvoiceLine, type InvoicePayment, type PaymentMethod, type CreditHolder, caisseParDefaut } from '../../../../shared/finance';
import { holderOf, payerClientIdOf } from '../../../../shared/accounts';
import type { InvoicePdfData } from '../../../../shared/pdf';
import {
  useCodesPromo, codesPromoStore, codeDit, pourquoiLeCodeNeVautPas, remiseDuCode,
  honoreLeCode, normaliseLeCode,
} from '../../../../shared/promos';
import { useOffers } from '../../../../shared/offers';
import { codeNormalise, estAPlaces, gesteSansRemise, offreDuCode, offreDuCodePassee, remiseDeLOffreSurLeTicket, pourquoiLOffreNeCourtPas, remiseDuComptoirAuRendezVous, remiseDuComptoirEcrite, remiseDeFactureAReporter } from '../../../../shared/offres-pur';
import { useAuth, useMaTete } from '../../../../shared/auth';
import { useEstDirection } from '../_vie';
import { useVoitLesPourboiresDeLEquipe } from '../equipe/MesPourboires';
import { maisonNom, maisonRaisonDuPdfAu, signeLeMessage } from '../../../../shared/identite';
import { uid } from '../../../../shared/store';
import { graveLesLignesReglees, ligneNetteXof } from '../../../../shared/gamme';
import { graveLeRepas, lignesDeRepas } from '../../../../shared/repas-pur';
import { useReglagesDesRepas } from '../../../../shared/repas';
import { plafondDeRemiseXof, tauxPermis } from '../../../../shared/pricing';
import '../equipe/equipe.css'; // styles du Toggle partagé (tre-toggle)
import './vente.css';
import { RattacherUneCarte } from './RattacherUneCarte';
import { AuBonMoment, useLaGammeAuBonMoment } from '../clients/LaGammeAuBonMoment';
import { AvantDePartir } from '../clients/AvantDePartir';
/* La liste des services d'une venue du Moment, en lecture seule (la fenêtre la montrait, Portes V7). */
import { DetailDuMoment } from '../clients/DetailDuMoment';
import { detailDuService } from '../../../../shared/le-moment-detail-pur';
/* Ce que la fenêtre faisait de la Gamme à l'encaissement (Portes, V7) : la regravure de la Gamme payée, la réserve des articles d'attention. */
import { useLaGammePayeeRegravee } from '../clients/gamme-payee';
import { sortLesArticlesVendus } from '../../../../shared/attentions';
import { normName } from '../../../../shared/text';
import { leTicket, versementsDuTicket, ceQueLeRendezVousRecoit, lArgentDejaRecu, remiseDeLaLigneDuTicket, remiseDeLaLigneTenue, PALIER_DU_CODE_XOF, libelleDuCode, repriseDeLaPiece, verseSurLaPiece, separeLaGamme, lArgentAMonterSurLaPiece, leCarnetDeLaReprise, laGammeEnArgent, ceQueDemandeLaReprise, laPieceAChange, horsGammeSurLaReprise, RAISON_DE_LA_GAMME_SEULE } from './encaissement-pur';
import { acompteDejaSurLaPiece, lignesDuRituel, remiseDuRituelSurLaPiece } from './caisse/lignes-du-rituel-pur';
import { AccordAuComptoir, cheminDeLAvisDeLaPremiereVenue } from './apres-l-encaissement';
import { argentHorsDuCarnet, estLieALaPiece, inscritAuCarnet, rendezVousQuiSuitLaPiece } from '../../../../shared/caisse-du-versement';
import { detailDuForfait } from '../../../../shared/kids';
import { ditLaPart, forfaitDuTiers, lisLePlan, motDeLEtat, rdvsDuPlan } from '../../../../shared/le-moment-en-trois-pur';
import { pourboireDejaRecu } from '../../../../shared/pourboire-du-rituel';
import { duDuCompte, peutPartirDevant, tetesDuCompte } from '../../../../shared/compte';
import { remisesDuPapier } from './pdf-de-la-piece';
import { moyenHabituel, offreAProposer, renduDeMonnaie } from './caisse-fluide-pur';
import { ditCeQuiManque, traceAEcrire, traceSuffit, type MomoDeLaTrace, type TraceDuMoyen } from '../../../../shared/trace-du-moyen-pur';
import { ChampsDeLaTrace, ChampsDuMtnNote } from './TraceDuMoyen';
import { libereLaReference, peutEtreReservee, reserveLaReference } from '../../../../shared/reference-mtn';
import {
  apresLaReservationDuCredit, avantDeReserverLeCredit, fournisseurDe, idDeLaCarteNeuve, laReferenceDuCreditSuffit, peutEtreReserveeAuCredit, porteurDuCredit, REFERENCE_EXIGEE,
  type Fournisseur, type PorteurDuCredit,
} from '../../../../shared/reference-d-un-credit-pur';
import { libereLaReferenceDuCredit, libereLaReferenceDuCreditEnFermant, reserveLaReferenceDuCredit } from '../../../../shared/reference-d-un-credit';
import { useLaSanteDesMoyens } from '../clients/sante-des-moyens';
import {
  KKIAPAY_RECU, PARTS_QUI_DEBORDENT, apresLaReservation, autresDuComptoir, avantDeReserver, familleDeLaVente, fraisDuMoyen, lAvoirDeLaVente, methodeDeLaTuile, moyenDeLOption, nomDeLaPieceQuiPorte,
  optionDuMoyenDeLaVente, optionsDeLaVoie,
  peutOffrirLesFrais, pieceDesParts, refsKkiapayDesParts, tuileDuMoyenEcrit, tuilesOffertes, type CompteMtn, type MoyenDesFrais, type OptionDuChoix, type TuileVue,
} from '../../../../shared/le-paiement-pur';
import { LePaiement, type OptionDuPaiement } from './LePaiement';
import { ficheDuRail, leChoixDuMoyen, type Rail, type Voie } from '../../../../shared/choix-du-moyen-pur';
import { tauxDe, tauxDuChoix } from '../../../../shared/frais-des-moyens-pur';
import { NOTE_FRAIS_DE_CARTE, estLigneDeFraisDeCarte, estVersementDeFraisDeCarte, ligneDesFraisDeCarte, tauxDit } from '../../../../shared/frais-de-carte-pur';
import type { MoyenLu } from '../../../../shared/ia-capture-pur';
import { useStaff, adresseDe, useSubscribers, usePlans, contratPourLaDate } from '../equipe/data';
import {
  ditLaPlaceDuRdv, ditLaPlaceOtee, ditLeGesteSansRemise, famPctDeLaTete, horsDeSaPlage, laPlaceTientIci, lHeureDuTicket, lOffreDuJourAuTrone, offreDuJourDuRdv,
  sansLaPlaceQuiNeTientPlus,
} from '../clients/places-au-trone-pur';
import { porteSurLHeureDeLaVenue } from '../../../../shared/offres-pur';
import { caisseProposee, caissesAuChoix, deviseDuMoyen, familleDuMoyen, peutChangerLaCaisse, poseLaCaisse } from '../../../../shared/caisses-des-caissiers-pur';
import { identiteCourante } from '../../../../shared/journal';
import { DeposerUneCapture } from './DeposerUneCapture';
import { methodeDuMoyenLu, noteDeLaCapture } from '../../../../shared/ia-capture-pur';
import { addTipPartage, PART_POURBOIRE_DEFAUT, tipsStore } from '../../../../shared/tips';
import {
  CAISSE_MND_PAY, MOYEN_ZELLE, estLaCaisseFedaPay, moyenDeLaPiece, resteDuTicket, tapGoOuvert, versementDeLaDemande, versementsDesParts,
  type DemandeMndPay, type ReglementDuTicket,
} from '../../../../shared/mnd-pay-pur';
import { assureLesCaissesMndPay, mndPayOuvert } from '../../../../shared/mnd-pay';
import { envoieLeRecu, MODELE_RECU, recuAEnvoyer, raisonSansRecu } from '../../../../shared/recu-whatsapp';
import { CLE_DE_LA_PIECE, cleDuRecu, enRouteAilleurs } from '../../../../shared/une-piece-un-message-pur';
import { noteLaPiecePartie } from '../../../../shared/une-piece-un-message';
import { PanneauMndPay } from './MndPay';
import { DepenseEnUnePhrase } from '../finances/DepenseEnUnePhrase';
import LaJournee, { LesRestesDus } from './caisse/LaJournee';
import { carteDe, lisLAdresse, retourDe, retourDit, type CarteNeuveDite, type DecisionDeLAdresse } from './caisse/adresse-de-la-caisse-pur';
/* Ce que savait la fenêtre « Encaisser le rituel », retirée (Portes, V7) : le rituel offert, le forfait qui a bougé, la collecte MTN à rapprocher. */
import {
  destinataireDuRecu, idDeLaCollecte, laCollecteSePose, leForfaitABouge, leForfaitEcrit, lesFraisDeLaCollecte, noteDeLaCollecte, payeuseDuRituel, tauxDuForfaitDit, MTN_COLLECTION, type CollecteDeLaVente,
} from './caisse/ce-que-savait-la-fenetre-pur';
import { useLaCollecteARapprocher } from './caisse/useLaCollecteARapprocher';
import { lesPourboiresDuPassage } from './encaissement-pur';
import { entreesHorsActiviteStore, expensesStore, type MouvementHorsActivite } from '../../../../shared/finance';
/* Les entrées ouvrent la vente (Portes, V6, 15 décembre 2026) : la capture lue et les espèces d'un TPE de poche voyagent avec le rendez-vous. */
import type { CaptureDeLaVente, EspecesDeLaVente } from './caisse/adresse-de-la-caisse-pur';
import { marqueInscrite, useCapturesLues } from '../../../../shared/ia-capture';
import { gesteDuTpe, useLesEspeces, useLesTpe } from '../../../../shared/tpe-de-poche';
import { noteDesEspecesRemises } from '../../../../shared/tpe-de-poche-pur';
import { laCaptureEstEcrite, lesEspecesSePosent, partDesEspeces } from './caisse/les-entrees-de-la-vente-pur';
import { invoicesStore as lesPiecesDuMagasin } from '../../../../shared/finance';
import {
  chiffresSeuls, deviseOfferte, echeanceDite, essaiQuiDiffere, estUnGenreDeV5, foyerRefuse, gesteApresLeRefus, ligneDuChoixDuGenre, ligneDuTicketDuGenre, lisLeMontantTape, montantModifiable, montantProposeDeLEcheance,
  montantProposeDeLaCagnotte, moyenRefuseParLeGenre, partielOffert, partsOffertes, phraseEncaissee, pieceAMontrer, plafondDeLEcheance, PLAFOND_DE_LA_RPC_XOF, pourboireOffert, raisonDeLaTuileAbsente,
  recuDeLEcheance, recuOffert, REESSAYER_DIT, REFERENCE_GARDEE, relectureDuGenre, resteDuPaquetXof, sousLaLigneDuGenre, sousTitreDuGenre, tuilesDuGenre, verrouDitDuGenre, versementsArrivesSurLaFormule, type GenreDeLaVente,
} from './caisse/ce-qu-elle-prend-pur';
import { useCartesCadeaux, cartesCadeauxStore, nouvelIdDeCarte, type CarteCadeau } from '../../../../shared/cartes-cadeaux';
import { idDuCredit } from '../../../../shared/cartes-cadeaux-pur';
import { encaisseLaCarte, vendsUneCarte } from './cartes-actions';
import { useCagnottes, poseLAjoutSiVerse } from '../../../../shared/cagnotte';
import { etatDeLaCagnotte } from '../../../../shared/cagnotte-pur';
import { releveDuContrat, prixVenduXof } from '../../../../shared/abonnements';
import { verseSurLAbonnement, type VersementDuComptoir } from '../clients/gestes-de-l-abonnement';
import { depotDeLAvoir, NOTE_CAGNOTTE, soldeApresLeDepot } from '../../../../shared/avoir-a-verser-pur';
import { traceDite } from '../../../../shared/trace-du-moyen-pur';
import { pieceDuRendezVous } from './journee-de-caisse-pur';
import { invoiceResteXof } from '../../../../shared/finance-pur';
import { invoiceSoldee } from '../../../../shared/finance';
import { ceQueVoitLaGarde, ditLaVente, ditLeDoubleReglement, jugeLaVente, laVenteEstFermee, lesVersementsVus, LIBRE, type VerdictDeLaVente } from '../../../../shared/deja-reglee-pur';
import { relisLaPieceSeule, relisLaVente, relisLeContrat } from '../../../../shared/deja-reglee';
/* LES MOYENS DU SERVEUR DANS LA VENTE (les Portes du paiement, V2, 9 décembre 2026). */
import {
  ditLArgentInattendu, ditLeLienRegler, ditLeVerrou, jugeLArgentArrive, libelleDuBoutonMtn, numeroDuLienRegler, peutDemanderAuServeur, pieceARegler, pieceJumelleAuServeur,
  pourboireAPartager, versementsConnus, type MoyenDuServeur, type VerdictDuServeur,
} from './caisse/la-piece-a-regler-pur';
import { PayerParMtnAuTrone } from '../clients/PayerParMtnAuTrone';
import { PayerParKkiapayAuTrone, QrDuReglementEnLigne } from '../clients/KkiapayAuTrone';
import { signaleMtnFerme, signaleUnePanne, signaleUneReussite } from '../clients/sante-des-moyens';
import { adresseDuLien, poseLeLienDeReglement } from '../../../../shared/regler-la-seance';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY, heureDeCotonou, laMarqueDesFrais } from '../../../../shared/regler-la-seance-pur';
import { CAISSE_MTN_COLLECTION, caisseMtnNeuve } from '../../../../shared/collecte-mtn-pur';
import { rapprocheeAvecPatience } from '../finances/collecte-mtn';
import { motDuLienRegler } from '../../../../shared/regler-par-fedapay-pur';
import { cheminDeLaConversation } from '../../../../shared/conversations';
import { appelDe } from '../../../../shared/civilite';
import { noteLaProposition } from '../../../../shared/la-gamme-au-bon-moment-pur';
import { useEnvoiDeLaPiece } from './envoi-de-la-piece';
import { supabase } from '../../../../shared/supabase';

/** L'heure du comptoir (HH:MM) : chaque versement écrit ici la porte, pour
    que la garde d'un autre poste puisse dire « Réglée à HH:MM » (P5, L15). */
const heureDuComptoir = (): string => new Date().toTimeString().slice(0, 5);

/** LA FACTURE NON PAYÉE ATTEINT-ELLE LE SERVEUR ? — 19 décembre 2026.
    Le lien « Régler » d'une pièce sans rendez-vous se demande à la fonction
    `terminer-et-regler`, qui lit la pièce DANS LA BASE. La Caisse écrit
    d'abord au poste (la synchronisation part 250 ms après), et l'envoi ne
    doit pas partir avant que la pièce soit là : sinon le serveur répond
    « introuvable » et le lien manque au message. On attend donc la ligne,
    un quart de seconde à la fois, six secondes au plus. Sans réseau, on
    rend `false` : la facture reste enregistrée non payée, et l'envoi se
    refait depuis Factures. */
const attendreLaPieceAuServeur = async (pieceId: string, essais = 24): Promise<boolean> => {
  if (!supabase) return false;
  for (let essai = 0; essai < essais; essai += 1) {
    const { data } = await supabase.from('invoices').select('id').eq('id', pieceId).maybeSingle();
    if (data) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
};

/** La tuile MND PAY dans la grille des moyens : un moyen à part, qui ne
    s'encaisse pas d'un bouton mais par la confirmation du prestataire. */
const MND = 'FedaPay';

/* Caisse POS — encaissement au fauteuil. Chaque encaissement crée une facture
   payée dans le registre des finances et crédite la caisse choisie. */

/* `unitXof` : montant saisi au ticket pour une prestation SUR DEVIS — son prix
   catalogue est 0 par définition, et vendre à 0 F par inattention est exactement
   l'erreur qu'une caisse doit rendre impossible. */
type CartLine = { qty: number; disc: number; unitXof?: number };


const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** UN BLOC DE LA VENTE — 1er décembre 2026 (la Caisse simplifiée, maquette
    USxu8Cio…). Né « temps de la caisse » le 24 octobre (maquette EUoSyHQd…) :
    trois temps repliés, un seul ouvert. Les quatre blocs d'une vente sont
    désormais visibles ENSEMBLE : presque un ticket sur deux porte une remise,
    elle se voit sans rien déplier. Le bloc garde son titre et son état ; son
    résumé et sa bascule ne servent plus (les appelants les passent encore). */
function TempsDeLaCaisse({ titre, etat, fait, ancre, verrou, verrouDit, children }: {
  titre: string; resume: string; etat: string; fait: boolean; ouvert: boolean; onBascule: () => void;
  /** Le bloc où « Suivant » mène (3 décembre 2026). */
  ancre?: string;
  /** LE TICKET VERROUILLÉ (V2) : sa pièce est émise pour le serveur, le bloc ne se touche plus. */
  verrou?: boolean;
  /** Ce que dit le verrou, quand ce n'est pas le serveur qui le tient (V4 : « la facture »). */
  verrouDit?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`trv-stk-bloc trv-vente__bloc ${verrou ? 'is-verrou' : ''}`} id={ancre} aria-disabled={verrou || undefined}>
      <div className="trv-vente__titre">
        <span className="trv-stk-bloc__t">{titre}</span>
        <span className={`trv-etape__etat ${fait ? 'is-ok' : ''}`}>{verrou ? (verrouDit ?? 'verrouillé') : etat}</span>
      </div>
      {/* LE VERROU TIENT AU CLAVIER AUSSI (contre-relecture V2, constat 7) : un
          fieldset désactivé éteint chaque saisie et chaque bouton du bloc,
          pas seulement la souris. */}
      <fieldset className="trv-vente__corps" disabled={verrou || undefined}>{children}</fieldset>
    </section>
  );
}

const fmtDateFr = (iso: string) => {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function Caisse() {
  const navigate = useNavigate();
  const { branch, branches, currency } = useBranch();
  const [categories] = useCategories();
  const [services] = useServices();
  const [products] = useProducts();
  const [formations] = useFormations();
  const [clients] = useClients();
  /* Tout le carnet — les prestations à seuil se comptent en venues honorées. */
  const [allAppts] = useAppointments();
  const reglagesRepas = useReglagesDesRepas(branch.id);
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [families] = useFamilies();
  /* Les formules, pour « une seule remise » : une abonnée ne prend pas de place limitée. */
  const [subs] = useSubscribers();
  const [plans] = usePlans();
  const [credits] = useCredits();
  const [invoices, setInvoices] = usePiecesDeLaMaison();
  const [cashboxes] = useCashboxes();
  const [methods] = usePaymentMethods();
  /* L'ENVOI DE LA FACTURE PAR WHATSAPP, LE MÊME QUE FACTURES — 19 décembre 2026. */
  const envoiDeLaPiece = useEnvoiDeLaPiece();

  const [cart, setCart] = useState<Record<string, CartLine>>({});
  /* GARDE ANTI DOUBLE-CLIC. Le chemin « Lien WhatsApp » attend la generation du
     PDF avant de vider le panier : pendant cette attente le bouton restait actif
     avec le meme panier, et un second clic creait une facture jumelle -- chiffre
     double, tiroir credite deux fois, et depuis la correction du stock, deux
     decrements pour une seule vente. */
  const submitting = useRef(false);

  const [globalDisc, setGlobalDisc] = useState(0);
  const [globalDiscXof, setGlobalDiscXof] = useState(0);
  /* La remise de la gamme, à part (23 octobre 2026) : les produits seuls. */
  const [remiseGamme, setRemiseGamme] = useState(0);
  /* LE CODE DE PROMOTION TAPÉ AU COMPTOIR — 14 septembre 2026, maquette
     `public/maquette-la-conversation-outillee.html`. La règle vit dans
     `shared/promos.ts` et nulle part ailleurs : la caisse, le rendez-vous et
     Ma Couronne l'interrogent, aucun ne la réécrit. */
  /* ══ LA DATE DE LA VENTE — 15 septembre 2026 ═══════════════════════
     « Dans Encaisser, permets-moi d'éditer les dates des ventes » (Yéman).

     LA CAISSE DATAIT TOUT D'AUJOURD'HUI, sans le demander. Une vente notée le
     lendemain matin, un carnet rattrapé le lundi, une prestation d'hier qu'on
     n'avait pas eu le temps de passer : tout tombait au mauvais jour, et le
     journal de caisse s'en trouvait faux des deux côtés.

     ELLE DATE LE VERSEMENT AUTANT QUE LA PIÈCE, et c'est le point qui compte :
     depuis le 17 août, le chiffre du jour et celui du mois se comptent
     VERSEMENT PAR VERSEMENT, pas à la date de la facture. Ne dater que la
     pièce ne déplacerait pas un franc. */
  const [dateVente, setDateVente] = useState(() => todayIso());

  /* CE QUE LA MAIN A TAPÉ. Le code qui compte (`codeTape`, plus bas) peut
     venir d'elle, ou du mercredi de la Maison quand la case est vide
     (2 novembre 2026). */
  const [codeSaisi, setCodeTape] = useState('');
  /* « Ne pas l'appliquer » : le ticket (son rendez-vous, ou sa date) que la
     caissière a soustrait au mercredi de la Maison. */
  const [mercrediEcarteSur, setMercrediEcarteSur] = useState<string | null>(null);
  const [offres] = useOffers();
  const [codes] = useCodesPromo();
  /* QUI A ACCEPTÉ LE CODE. Une remise sans nom derrière est une remise que
     personne n'assume, et c'est exactement ce que la trace de la base
     (0092) est là pour empêcher. */
  const { session } = useAuth();
  /* CORRIGER UN ENCAISSEMENT, C'EST DÉPLACER DE L'ARGENT DÉJÀ COMPTÉ. La
     direction seule (décision du 15 septembre) ; la trace dira qui. */
  const estDirection = useEstDirection();
  /* Le rôle est-il SU ? À froid (un rechargement, un nouvel onglet), la tête se lit encore (contre-relecture V7, A6). */
  const roleSu = useMaTete().pret;
  /* Le tableau des pourboires de l'équipe, à la direction (5 novembre 2026). */
  const voitLesPourboires = useVoitLesPourboiresDeLEquipe();
  /* Devise étrangère — exceptionnel, ouvert depuis Paramètres. */
  const [settings] = useSettings();
  const [fxOn, setFxOn] = useState(false);
  const [fxCode, setFxCode] = useState('EUR');
  const [fxRate, setFxRate] = useState(String(rateToXof('EUR') || ''));
  const [clientId, setClientId] = useState('');
  /* ══ L'HEURE D'ARRIVÉE, FIGÉE — 18 décembre 2026 ═════════════════════════
     Une cliente de passage se juge à son heure d'arrivée, pas à l'heure du
     rendu : arrivée à 17 h 50, encaissée à 18 h 10, elle garde la remise de
     16 h à 18 h. L'heure se fige quand la vente s'ouvre (une cliente
     choisie, une ligne posée), se corrige d'un geste (« Arrivée »), et
     repart avec le ticket. */
  const [heureDArrivee, setHeureDArrivee] = useState<string | null>(null);
  const venteOuverte = !!clientId || Object.keys(cart).length > 0;
  useEffect(() => {
    if (venteOuverte && heureDArrivee === null) setHeureDArrivee(heureDuComptoir());
    else if (!venteOuverte && heureDArrivee !== null) setHeureDArrivee(null);
  }, [venteOuverte, heureDArrivee]);
  /* La place qui ne tient plus au rendez-vous choisi, ôtée : la phrase dite
     au ticket, tant que ce rendez-vous reste choisi. */
  const [placeOtee, setPlaceOtee] = useState<{ rdvId: string; texte: string } | null>(null);
  /* LA LONGUEUR TRAVAILLEE. Le comptoir vend aussi hors carnet : sans ce choix,
     un soin facture a la longueur sortirait toujours au prix de son repli.
     Mi-Long par defaut — le cas courant au fauteuil. */
  const [longueur, setLongueur] = useState<LongueurId>('mi-long');
  /* CHOISIR LA CLIENTE ADOPTE SA LONGUEUR DE FICHE (11 août) — le comptoir part
     de la vraie, et les puces corrigent si elle a poussé. Une fiche muette (ou
     une vente de passage) retombe sur Mi-Long : on repart proprement à chaque
     changement de tête plutôt que d'hériter de la précédente. */
  useEffect(() => {
    const fiche = clients.find((c) => c.id === clientId);
    setLongueur(fiche?.longueur ?? 'mi-long');
    /* Volontairement sur le seul changement de tête : une synchro des fiches en
       pleine vente ne doit pas écraser une correction faite aux puces. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  /* SOLDER UN RITUEL DU CARNET. Toute la protection anti-double-comptage de la
     maison repose sur `Appointment.invoiceId` : un rituel qui en porte un est
     compte par sa facture, jamais par le carnet. La Caisse ne l'ecrivait
     jamais — donc une cliente qui reglait au comptoir un rendez-vous du Carnet
     etait comptee DEUX fois des que le rituel passait « honore ». On laisse
     donc le comptoir designer le rituel que cette vente solde. */
  const carnetSansEssais = useBranchAppointments();
  /* LE RENDEZ-VOUS NOMMÉ PAR L'ADRESSE, MÊME SUR UNE FICHE D'ESSAI
     (contre-relecture du 15 décembre 2026, constat 7) : le Calendrier montre
     et encaisse les essais ; la vente ouverte par `?rdv=` les lisait dans un
     carnet qui les cache, et s'ouvrait vide sans un mot. Le rendez-vous nommé
     y entre, par son identifiant, le temps de sa vente. */
  const [rdvNomme, setRdvNomme] = useState('');
  const carnet = useMemo(() => {
    if (!rdvNomme || carnetSansEssais.some((a) => a.id === rdvNomme)) return carnetSansEssais;
    const nomme = allAppts.find((a) => a.id === rdvNomme && a.branchId === branch.id);
    return nomme ? [...carnetSansEssais, nomme] : carnetSansEssais;
  }, [carnetSansEssais, rdvNomme, allAppts, branch.id]);
  const svcById = useServicesById();
  const [apptToSettle, setApptToSettle] = useState('');
  /* LE RESTE D'UNE FACTURE SANS RENDEZ-VOUS (Portes, V4, 10 décembre 2026) :
     la pièce que la vente tient (`/caisse?facture=`), lue vivante dans le
     registre ; la règle de l'écran plus bas (`resteDePiece`). */
  const [resteDePieceId, setResteDePieceId] = useState('');
  /* « Solder par l'avoir » : la tuile Avoir choisie d'office, une fois. */
  const [avoirDOffice, setAvoirDOffice] = useState(false);
  const pieceDuReste = useMemo(() => (resteDePieceId ? invoices.find((i) => i.id === resteDePieceId) : undefined), [resteDePieceId, invoices]);
  /* ══ UNE ÉCHÉANCE, UNE CARTE CADEAU, UN AVOIR À VERSER — 14 décembre 2026
     (Portes, V5, écran E). Le genre que la vente tient (`/caisse?formule=`,
     `?carte=`, `?avoir=`), la règle dans `caisse/ce-qu-elle-prend-pur`. Le
     bloc « Le paiement » est le même ; chaque genre garde son écrivain :
     la RPC `verse_sur_l_abonnement`, `encaisseLaCarte` / `vendsUneCarte`,
     le dépôt du registre des avoirs. Aucune pièce ne naît ici. L'IDENTIFIANT
     DU GESTE est réservé À L'OUVERTURE de la vente (`idDuGeste`), jamais au
     clic : rejoué, aucun des trois écrivains n'écrit deux fois. */
  const [genreV5, setGenreV5] = useState<
    | { genre: 'echeance'; subId: string }
    | { genre: 'carte'; carteId: string | null; neuve: CarteNeuveDite | null }
    | { genre: 'verser-avoir'; cagnotteId?: string; foyerId?: string }
    | null
  >(null);
  const [montantV5Str, setMontantV5Str] = useState('');
  const [idDuGeste, setIdDuGeste] = useState('');
  /* LA GARDE L15 SUR LA FORMULE (contre-relecture du 15 décembre 2026,
     constat 6) : les versements connus à l'ouverture, du CONTRAT et de sa
     pièce ; `pieceId` nul quand le contrat n'en a pas encore (le serveur la
     crée au premier versement : relue par le contrat, qui la nomme). */
  const [veilleDeLaFormule, setVeilleDeLaFormule] = useState<{ pieceId: string | null; pieceConnue: boolean; connus: ReadonlySet<string> } | null>(null);
  /* Un refus de l'écrivain, ou un versement arrivé pendant la vente : rien n'est écrit, on le dit. */
  const [avisV5, setAvisV5] = useState<string | null>(null);
  /* LE REFUS VIENT DU SERVEUR (constat 2) : « Réessayer » garde l'identifiant,
     la RPC étant idempotente ; rouvrir tirerait un `pay-…` neuf. Le premier
     essai (son montant, son moyen) est tenu : le second porte les mêmes. */
  const [refusDuServeur, setRefusDuServeur] = useState(false);
  const [premierEssaiV5, setPremierEssaiV5] = useState<{ montantXof: number; moyen: string } | null>(null);
  const [cartes] = useCartesCadeaux();
  const [cagnottes] = useCagnottes();
  /* ── LE RITUEL CHOISI ENTRE AU TICKET — 31 août 2026 ─────────────
     « Je dois avoir son soin du 18/06 à 20 000 F et le produit à 25 000 F. Le
     total doit comptabiliser 45 000 F mais je ne vois que le produit » (Yéman).

     Le sélecteur ne faisait que LIER la facture au rendez-vous : il n'y
     apportait aucune ligne. Il fallait retrouver les prestations à la main dans
     le catalogue, et rien ne le disait — la phrase sous le sélecteur laissait
     même croire que le rituel était déjà compté.

     LE PRIX EST CELUI DU RITUEL, PAS DU CATALOGUE DU JOUR. Un soin de juillet
     se reprend à son tarif de juillet, remises de ligne comprises. */
  /* UN RITUEL QUI A DÉJÀ SA PIÈCE ENTRE AU TICKET S'IL LUI RESTE QUELQUE
     CHOSE — 3 décembre 2026 (Portes, V3). Depuis le 10 octobre (reprise de la
     revue, `aDejaSaPiece`), il en était écarté : son règlement s'inscrivait
     sur sa pièce, dans la fenêtre. La vente reprend désormais cette pièce
     (`repriseDeLaPiece`) et y inscrit le versement : jamais de pièce jumelle.
     Une pièce réglée, ou un rituel lié à une pièce absente, reste dehors.
     SAUF LE RITUEL RÉGLÉ QUE L'ADRESSE OUVRE (V7, « Encaisser (pourboire) » du
     Carnet) : il reste choisi, pour sa Gamme ou son pourboire seulement. */
  const rituelsDuJour = useMemo(
    () => carnet.filter((a) => {
      if (!a.clientId || a.clientId !== clientId || a.status === 'annulé') return false;
      const p = pieceDuRendezVous(a, invoices);
      if (p && a.id === apptToSettle) return true;
      return p ? Math.round(invoiceResteXof(p)) > 0 : !a.invoiceId;
    }),
    [carnet, clientId, invoices, apptToSettle],
  );

  /* Les clés que le rituel a posées au ticket — pour les retirer toutes si
     l'on change d'avis, sans emporter ce que la main a ajouté à côté. */
  const posesParRituel = useRef<string[]>([]);
  /* LE REPAS PAYÉ SEUL (21 décembre 2026) : le rendez-vous dont cette vente à
     part règle les repas. Le rituel n'est ni repris, ni soldé, ni honoré. */
  const [repasDuRdv, setRepasDuRdv] = useState('');

  const choisirRituel = (id: string) => {
    /* On retire d'abord ce que le rituel précédent avait posé. */
    if (posesParRituel.current.length > 0) {
      const aRetirer = new Set(posesParRituel.current);
      setCart((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !aRetirer.has(k))));
      posesParRituel.current = [];
    }
    setApptToSettle(id);
    if (!id) return;
    setRepasDuRdv('');
    /* L'avis d'une pièce née pendant la vente valait pour le rituel d'avant. */
    setAvisDeLaPieceNee(null);
    const lu = carnet.find((x) => x.id === id);
    if (!lu) return;
    /* LA PLACE QUI NE TIENT PLUS NE S'ENCAISSE PAS (18 décembre 2026) : un
       rendez-vous qui porte la place d'un jour ou d'une heure qu'il a
       quittés la perd ici, comme au calendrier (`sansLaPlaceQuiNeTientPlus`) ;
       le ticket part de son prix sans elle, et le dit. */
    const sansPiece = !pieceDuRendezVous(lu, invoices) && !lu.momentEnTrois;
    const a = sansPiece ? sansLaPlaceQuiNeTientPlus(lu, offresDeLaBranche, (r) => apptTotalXof(r, svcById)) : lu;
    if (a !== lu) {
      appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id ? sansLaPlaceQuiNeTientPlus(x, offresDeLaBranche, (r) => apptTotalXof(r, svcById)) : x)));
      const o = offreDuJourDuRdv(lu, offresDeLaBranche);
      setPlaceOtee(o ? { rdvId: lu.id, texte: ditLaPlaceOtee(o) } : null);
    }
    /* UN RITUEL OFFERT, UN FORFAIT QUI A BOUGÉ s'encaissent ici depuis V7 (la
       fenêtre « Encaisser le rituel » est retirée) : la pièce va à celle qui
       offre ; le forfait se dit, et se reporte au même taux d'un toucher. */
    const poses: string[] = [];
    /* LE RITUEL FIGÉ (V3) : un rituel qui a déjà sa pièce, ou un Moment payé
       en plusieurs venues, n'entre pas au ticket en prestations : ses lignes
       sont celles de sa pièce (`lignesDuRituel`), en lecture seule. Seule la
       Gamme encore à régler arrive. */
    const fige = !!pieceDuRendezVous(a, invoices) || !!a.momentEnTrois;
    /* LE PRIX DE CE RITUEL-LÀ — 9 octobre 2026. Le commentaire d'avant
       promettait « le barème de la tête et la remise de la ligne » ; la ligne
       lisait en fait le prix de vitrine (`svcPriceForAppt`), sans l'un ni
       l'autre. La reprise du cas K. K. sortait ici à 28 000 F quand la
       fenêtre disait 40 000 F, et même un prix enregistré à 35 000 F y
       redevenait 28 000 F. Chaque ligne prend désormais SA part de ce que le
       rendez-vous vaut (`partsDuRituelXof`) : son tarif de la tête, geste et
       remise de ligne déduits, ou son prix enregistré réparti. */
    const parts = partsDuRituelXof(a, svcById);
    setCart((c) => {
      const next = { ...c };
      if (!fige) a.serviceIds.forEach((sid, i) => {
        const cle = `s:${sid}`;
        if (!flat[cle]) return; // prestation quittée du catalogue : rien à poser
        const prix = parts[i] ?? 0;
        const dedans = next[cle];
        next[cle] = dedans
          ? { ...dedans, qty: dedans.qty + 1 }
          : { qty: 1, disc: 0, unitXof: prix };
        if (!dedans) poses.push(cle);
      });
      /* ── CE QU'ELLE EMPORTE ARRIVE AUSSI — 5 septembre 2026 ──────
         La Gamme posee a la reservation ne servait a rien si le comptoir
         l'ignorait : c'etait toute la raison de l'ecrire sur le rendez-vous.

         LE PRIX EST CELUI QU'ON LUI A ANNONCE, fige a la pose, remise de
         ligne comprise. Un pourcentage se transmet tel quel ; une remise en
         francs n'a pas de case ici, on la porte alors dans le prix unitaire,
         ou le total de la ligne reste exact au franc pres. */
      for (const l of a.gamme ?? []) {
        const cle = `p:${l.id}`;
        if (!flat[cle]) continue; // produit quitte la Gamme : rien a poser
        /* Une ligne déjà réglée (gravée, `regleeAt`) ne se demande pas deux fois (V3). */
        if (l.regleeAt) continue;
        if (next[cle]) continue;  // deja au ticket : la main a decide avant nous
        const francs = Math.max(0, Math.round(l.remise?.xof ?? 0));
        const qty = Math.max(1, Math.round(l.qty || 1));
        next[cle] = francs > 0
          ? { qty, disc: 0, unitXof: ligneNetteXof(l) / qty }
          : { qty, disc: Math.max(0, Math.min(100, l.remise?.pct ?? 0)), unitXof: Math.max(0, Math.round(l.prixXof)) };
        poses.push(cle);
      }
      return next;
    });
    posesParRituel.current = poses;
  };

  const [avoirStr, setAvoirStr] = useState('0');
  /* Défaut = premier moyen de la liste gérée (Paramètres) — un « MTN MoMo » codé
     en dur devenait un Select vide si la maison renommait le moyen. */
  /* LE MOYEN HABITUEL, CHOISI D'AVANCE — 24 octobre 2026 (arbitrage 2) :
     celui de ses dernières venues ; une nouvelle cliente n'a rien de choisi,
     la caissière touche le sien. Vide tant que rien n'est choisi. */
  const [pay, setPay] = useState<PaymentMethod>('');
  /* La main de la caissière passe devant l'habitude, jusqu'au ticket suivant. */
  const payTouche = useRef(false);
  /* ══ MND PAY À LA CAISSE — 16 octobre 2026 (maquette UigU1Rr5…) ══════
     Le ticket garde un identifiant RÉSERVÉ dès sa naissance : la demande
     MND PAY le nomme comme sa pièce, et la pièce le prend en se fermant. Le
     pourboire est libre (sa décision), les parts permettent plusieurs moyens
     sur un ticket, et le reçu part seul sur son WhatsApp. */
  const [ticketId, setTicketId] = useState(() => `inv-${uid()}`);
  const [pourboireStr, setPourboireStr] = useState('0');
  /* Une part au terminal de la banque porte ses frais (P6) : ils s'écrivent à
     part, une ligne sur la pièce et un versement, comme dans la fenêtre. */
  const [parts, setParts] = useState<(ReglementDuTicket & { fraisCarteXof?: number })[]>([]);
  const [partStr, setPartStr] = useState('');
  /* La trace du chèque ou de la carte en cours (18 octobre 2026). */
  const [traceCaisse, setTraceCaisse] = useState<TraceDuMoyen>({});
  /* ══ « ELLE L'A DÉJÀ ENVOYÉ » — 3 décembre 2026 (Portes du paiement, P6) ══
     La référence MTN lue sur la capture ; le refus du serveur pour une
     référence (la pièce nommée) ; ce qu'il a répondu d'autre. Chaque
     versement porte un identifiant tiré UNE fois, AVANT la réservation
     (revue du lot, 1.6) : celui du reste pour tout le ticket, celui d'une
     part tant qu'elle n'est pas posée. Les références réservées et pas
     encore écrites se libèrent si la vente est abandonnée. */
  const [refDeLaCapture, setRefDeLaCapture] = useState('');
  const [refusMtn, setRefusMtn] = useState<{ ref: string; raison: 'prise' | 'collecte'; message: string } | null>(null);
  const [messageMtn, setMessageMtn] = useState<string | null>(null);
  const [idDuReste, setIdDuReste] = useState(() => `ip-${uid()}`);
  const idDeLaPart = useRef('');
  /* La collecte dont le merci est déjà ajouté au champ (A5) : jamais deux fois, même si la pose se rejoue. */
  const merciAjoute = useRef('');
  const reservees = useRef<Set<string>>(new Set());
  /* LES RÉFÉRENCES D'UN CRÉDIT (17 décembre 2026, Portes, vague C) : une
     échéance, une carte cadeau, un avoir versé réservent la leur au serveur
     (`reserve_la_reference_d_un_credit`, 0299), sous l'identifiant de leur
     versement, chez leur fournisseur. Réservées et pas encore écrites, elles
     se rendent si la vente est abandonnée ; le serveur ne rend jamais celle
     d'un crédit écrit (il le juge selon le porteur). */
  const reserveesDuCredit = useRef<Map<string, Fournisseur>>(new Map());
  /* L'ÉCRITURE EN VOL (M1, contre-relecture de la vague C) : le versement
     d'une échéance part au serveur ; tant qu'il n'a pas répondu, quitter la
     vente ne rend PAS sa référence (le serveur, lui, attend aussi l'écriture
     avant de juger). La réponse venue, un échec la rend. */
  const enVol = useRef<Set<string>>(new Set());
  /* Le tiroir de la carte neuve ouverte (M2) : il se vide quand elle est vendue. */
  const cleDeLaCarteNeuve = useRef('');
  /* LA NOTE DE LA CAPTURE (vague C) : une capture lue donne son moyen ; le
     versement de ce moyen porte « Capture lue · réf. … » (`noteDeLaCapture`),
     comme la fenêtre d'avant le faisait. C'est la note qui reconnaît une
     capture déjà inscrite (`dejaInscriteParSaReference`). Une seule fois. */
  const [captureLue, setCaptureLue] = useState<{ note: string; methode: string } | null>(null);
  const [prouveEnCours, setProuveEnCours] = useState(false);
  /* LA GÉNÉRATION DE LA VENTE (contre-relecture du 3 décembre 2026) : quitter
     la vente, passer au ticket suivant ou fermer l'écran la change. Une
     réponse du serveur arrivée après (la réservation MTN, la garde de la
     vente) ne pose rien, n'écrit rien, et rend ce qu'elle a réservé. */
  const generation = useRef(0);
  /* Encaisser attend le serveur : la vente ne se quitte ni ne se touche. */
  const [encaisseEnCours, setEncaisseEnCours] = useState(false);
  const occupe = prouveEnCours || encaisseEnCours;
  /* ══ LES MOYENS DU SERVEUR DANS LA VENTE — 9 décembre 2026 (Portes, V2) ══
     Écrans C et G de la maquette RL9nsdpE…, plan V2 et sa critique (2.1 à
     2.5). Payer par MTN, KkiaPay au Trône, le QR de son rendez-vous et
     « Envoyer le lien Régler », pour un rendez-vous qui n'a pas encore sa
     pièce. Le serveur règle le reste d'une pièce : AVANT toute demande, la
     vente émet la pièce du ticket (`pieceARegler`, id = ticketId, les
     versements déjà reçus dessus), et le ticket se VERROUILLE (plus de
     ligne, de remise, de code, de pourboire : une demande en vol qui verrait
     son reste changer finirait « à rapprocher »). La vente se ferme seule
     quand l'argent arrive sur la pièce (`lArgentArrive`), ou quand le
     panneau le dit (« Fermer »). Rien de « payé » ne s'écrit ici : c'est le
     serveur qui pose l'argent (A6, une seule porte). */
  const [optionServeur, setOptionServeur] = useState<'mtn' | 'kkiapay' | 'qrKkiapay' | null>(null);
  const [pieceEmise, setPieceEmise] = useState<{ id: string; numero: string; rdvId: string; connus: string[]; pourboireXof: number; moyen: MoyenDuServeur } | null>(null);
  /* Une demande part, ou attend sa réponse (le panneau le dit par `onOccupe`,
     et le reprend au démontage : contre-relecture V2, constat 2). */
  const [demandeEnVol, setDemandeEnVol] = useState(false);
  /* CE QUE LE SERVEUR A FAIT SANS FERMER LA VENTE (contre-relecture V2,
     constats 1 et 8) : reçu pas encore posé, à rapprocher, un versement
     étranger ou partiel sur la pièce émise. Le verrou reste, rien ne
     s'écrit, « Rouvrir » reprend la pièce. */
  const [avisDuServeur, setAvisDuServeur] = useState<string | null>(null);
  /* LE RÉSEAU, ÉCOUTÉ (constat 13) : `navigator.onLine` lu au rendu ne bougeait
     pas quand le réseau tombait ou revenait. */
  const [enLigne, setEnLigne] = useState(() => !(typeof navigator !== 'undefined' && navigator.onLine === false));
  useEffect(() => {
    const dit = () => setEnLigne(!(typeof navigator !== 'undefined' && navigator.onLine === false));
    window.addEventListener('online', dit);
    window.addEventListener('offline', dit);
    return () => { window.removeEventListener('online', dit); window.removeEventListener('offline', dit); };
  }, []);
  /** Le ticket est verrouillé : sa pièce est émise pour le serveur. */
  const verrou = !!pieceEmise;
  /* LA VENTE QUITTÉE SANS « RETOUR » : un changement de page, un onglet
     fermé rendent aussi ses références MTN réservées et jamais écrites (le
     serveur ne les rendrait qu'à la même personne, sur la même pièce, après
     quinze minutes : la même capture serait refusée « en cours » ailleurs). */
  useEffect(() => {
    /* `enFermant` : la page se ferme, la référence d'un crédit part avec
       `keepalive` (M2) ; celle d'une écriture en vol reste (M1). */
    const rendsLesReferences = (enFermant: boolean) => {
      for (const id of reservees.current) void libereLaReference(id);
      reservees.current.clear();
      for (const [id, f] of reserveesDuCredit.current) {
        if (enVol.current.has(id)) continue;
        if (enFermant) libereLaReferenceDuCreditEnFermant(f, id); else void libereLaReferenceDuCredit(f, id);
      }
      reserveesDuCredit.current.clear();
    };
    const quandLaPageSeFerme = (e: PageTransitionEvent) => { if (!e.persisted) rendsLesReferences(true); };
    window.addEventListener('pagehide', quandLaPageSeFerme);
    return () => {
      window.removeEventListener('pagehide', quandLaPageSeFerme);
      generation.current += 1;
      rendsLesReferences(false);
    };
  }, []);
  const [envoyerRecu, setEnvoyerRecu] = useState(true);
  const [recuHint, setRecuHint] = useState<string | null>(null);
  const [team] = useStaff();
  /* QUI ENCAISSE (Portes du paiement, P2) : le nom que le poste connaît ;
     sinon celui qu'on touche dans la vente. Sans fiche d'équipe dans la
     maison, personne à demander : la vente s'écrit sans nom, comme avant. */
  const quiDuPoste = quiEncaisse();
  const [quiChoisi, setQuiChoisi] = useState('');
  const equipeDeLaMaison = team.filter((m) => m.branchId === branch.id && !!m.name?.trim());
  const quiManque = !quiDuPoste && !quiChoisi && equipeDeLaMaison.length > 0;
  const quiEcrit = quiDuPoste ?? (quiChoisi || undefined);
  const branchCashboxes = cashboxes.filter((c) => c.branchId === branch.id);
  const [cashbox, setCashbox] = useState<string>('');
  const [waHint, setWaHint] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  /* La remise d'une ligne se replie DANS la ligne au téléphone : les chips
     s'ouvrent au toucher de la ligne, la remise active se lit dans sa légende.
     Au bureau, les chips restent visibles (CSS) — rien ne change à la souris. */
  const [discFor, setDiscFor] = useState<string | null>(null);
  /* La cliente choisie se dit en CHIP + « Changer » (maquette écran 3) — le
     sélecteur ne se rouvre que si on le demande, l'écran reste calme au rush. */
  const [changeCliente, setChangeCliente] = useState(false);
  /* ══ LA CAISSE FLUIDE — 24 octobre 2026 (maquette EUoSyHQd…) ══════════
     Trois temps (le ticket, les remises, comment elle paie), une seule
     case de recherche, ce qui est à encaisser maintenant en tête, la monnaie
     rendue, et un écran qui dit que c'est encaissé. */
  const [tempsOuvert, setTempsOuvert] = useState<'ticket' | 'remises' | 'paie' | ''>('ticket');
  const bascule = (t: 'ticket' | 'remises' | 'paie') => setTempsOuvert((cur) => (cur === t ? '' : t));
  /* ══ LA CAISSE SIMPLIFIÉE — 1er décembre 2026 (maquette USxu8Cio…) ═══════
     La Caisse ouvre sur la journée ; une vente, les restes dus et « Plus »
     sont ses autres vues. Le catalogue complet ne s'ouvre qu'à la demande. */
  const [vue, setVue] = useState<'jour' | 'vente' | 'restes' | 'plus'>('jour');
  const [catalogueOuvert, setCatalogueOuvert] = useState(false);
  const [recherche, setRecherche] = useState('');
  const [donneStr, setDonneStr] = useState('');
  /* Le rendez-vous touché dans « À encaisser maintenant » : il se pose au
     ticket une fois la cliente choisie, quand son catalogue est le sien. */
  const [rituelAPrendre, setRituelAPrendre] = useState('');
  /* `jour` et `longueur` (2 novembre 2026) : le jour de la vente et la
     longueur travaillée, que « Son prochain rituel » lit pour mesurer son
     rythme et tarifer le suivant comme celui-ci. */
  /* `avisGoogle` (3 décembre 2026, Portes, V3) : la conversation de l'avis de
     sa première venue, le mot déjà écrit (vente/apres-l-encaissement). */
  const [reussite, setReussite] = useState<{ montant: string; detail: string; invoiceId: string; clientId: string; serviceIds: string[]; rituelId?: string; jour: string; longueur: LongueurId; avisDeLaGarde?: string; avisGoogle?: string; nonPaye?: boolean } | null>(null);
  /* LA VENTE LIBRE EN NON PAYÉ — 19 décembre 2026 : « quand j'effectue une
     vente de produit directement dans la caisse je veux la possibilité
     d'enregistrer la facture en non payé et réclamer l'argent par le lien de
     règlement en envoyant la facture » (Yéman). Aucune contrepartie n'entre :
     la pièce naît « envoyée », ses lignes et son stock suivent la vente, et
     la facture part sur son WhatsApp avec le lien « Régler ». */
  /* CE QUI VOYAGE AVEC LE RENDEZ-VOUS (Portes, V6, 15 décembre 2026) : la
     capture lue (`&capture=`) et les espèces d'un TPE de poche (`&especes=`).
     Posées une fois la vente ouverte (`pose`) ; la capture se marque
     « inscrite », la déclaration « reçue », APRÈS l'écriture seulement.
     `partId` : la part en espèces posée, que la pièce écrite doit porter. */
  /* Contre-relecture du 15 décembre 2026 : `refusDesEspeces` (constat 4, la
     déclaration dépasse le reste, rien n'est posé) ; `connus` et `methodeLue`
     (constat 11, reconnaître le versement de la capture après l'écriture). */
  const [voyage, setVoyage] = useState<{
    rdvId: string; capture?: CaptureDeLaVente; especes?: EspecesDeLaVente; partId?: string; refusDesEspeces?: string; connus?: string[]; methodeLue?: string; pose: boolean;
    /* La collecte MTN à rapprocher (V7) : sa part posée (`mtn-<référence>`), ou le refus dit. */
    collecte?: CollecteDeLaVente; partMtn?: string; ditDeLaCollecte?: string;
  } | null>(null);
  /* LA PIÈCE REPRISE A CHANGÉ PENDANT LA VENTE (V3) : rien n'est écrit, on le dit. */
  const [avisDeLaReprise, setAvisDeLaReprise] = useState<string | null>(null);
  /* LA PIÈCE NÉE PENDANT LA VENTE (relecture du 3 décembre 2026) : les
     prestations du rituel quittent le ticket, la vente reprend sa pièce ; on le dit. */
  const [avisDeLaPieceNee, setAvisDeLaPieceNee] = useState<string | null>(null);
  const [rdvPour, setRdvPour] = useState<RdvInitial | null>(null);
  /* LE SOIN OFFERT DE LA MARRAINE — 28 septembre 2026. Celui qu'on offre sur
     ce ticket, et la ligne qu'il a passée à 100 %. Il ne se consomme qu'à
     l'encaissement, comme un code : un ticket abandonné ne le brûle pas. */
  const [soinPose, setSoinPose] = useState<{ id: string; cle: string; disc: number; genre: 'soin' | 'remise' } | null>(null);
  useEffect(() => { setSoinPose(null); }, [clientId]);

  /* La caisse active reste toujours valide : on sélectionne la première caisse de
     la branche au montage (et au changement de branche), et on ne réinitialise
     jamais la sélection après une vente. Vide s'il n'existe aucune caisse. */
  useEffect(() => {
    if (branchCashboxes.length === 0) {
      if (cashbox) setCashbox('');
    } else if (!branchCashboxes.some((c) => c.name === cashbox)) {
      setCashbox(caisseParDefaut(branchCashboxes, branch.id, currency)?.name ?? branchCashboxes[0].name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branch.id, cashboxes]);

  /* Une caisse ne peut recevoir que sa propre devise : payer en euros doit
     créditer le tiroir en euros, jamais celui de la maison. On restreint donc le
     choix — et s'il n'existe aucune caisse dans cette devise, l'encaissement est
     bloqué plutôt que versé au mauvais tiroir. */
  /* ZELLE SE REÇOIT EN DOLLARS, sur un compte aux États-Unis (sa décision :
     noté à la main). Le choisir ouvre la devise d'office, en USD : la caisse
     « Zelle » est la seule qui tienne des dollars reçus ainsi. */
  const reglagesMnd = settings.mndPay;
  const mndOn = mndPayOuvert(reglagesMnd);
  const zelleOn = !!reglagesMnd?.zelle?.actif;
  const zelleChoisi = pay === MOYEN_ZELLE;
  /* ZELLE, INTERAC, REVOLUT, PAYPAL — 21 octobre 2026 : le moyen impose sa
     devise (USD, CAD, EUR, USD) et sa caisse à son nom, dans cette devise. */
  const deviseDuPaiement = deviseDuMoyen(pay);
  const fxOnEff = fxOn || !!deviseDuPaiement;
  const fxCodeEff = deviseDuPaiement ?? fxCode;
  useEffect(() => {
    if (mndOn || zelleOn) assureLesCaissesMndPay(branch.id, reglagesMnd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branch.id, mndOn, zelleOn]);
  const payCurrency = fxOnEff ? fxCodeEff : currency;
  /* La caisse suit la date de la vente (4 octobre 2026) : en octobre, les
     caisses d'octobre, la Terrasse en tête. La caisse MND PAY ne se choisit
     jamais à la main : seul un paiement confirmé par FedaPay y entre. */
  const eligibleBoxes = caissesPourLaDate(branchCashboxes, dateVente, cashbox)
    .filter((c) => !estLaCaisseFedaPay(c.name))
    .filter((c) => cashboxCurrency(c) === payCurrency)
    .sort((a, b) => Number(b.role === 'terrasse') - Number(a.role === 'terrasse'));
  /* ══ LA CAISSE DU PAIEMENT — 17 puis 21 octobre 2026 ══════════════════
     Même règle que l'encaissement d'un rituel (`caisseProposee`) : chaque
     moyen a sa caisse, à son nom (Espèces, MTN MoMoPay, MoMo Privé, Carte,
     Chèque, Autres ; une reprise d'une année passée va aux années passées),
     choisie d'office ; introuvable, elle naît à l'encaissement. Seule la
     direction choisit une autre caisse. */
  const monMail = (identiteCourante().mail ?? '').trim().toLowerCase();
  const maFiche = monMail ? team.find((m) => adresseDe(m) === monMail) : undefined;
  const proposeePos = caisseProposee({
    /* Le jour du rituel compte (une année antérieure : les années passées),
       comme dans la fenêtre (revue du lot, 1.1). */
    /* Le reste d'une facture (V4) : le jour de la pièce compte de même. */
    methode: pay, dateDuRdv: apptToSettle ? carnet.find((a) => a.id === apptToSettle)?.date : pieceDuReste?.date, aujourdhui: dateVente, boxes: eligibleBoxes, toutes: branchCashboxes, branchId: branch.id, staffId: maFiche?.id, enDevise: fxOnEff,
  });
  const [caisseTouchee, setCaisseTouchee] = useState(false);
  useEffect(() => { setCaisseTouchee(false); }, [pay]);
  const peutChangerPos = peutChangerLaCaisse(estDirection, proposeePos);
  const dansLaListe = (nom?: string) => !!nom && eligibleBoxes.some((c) => c.name === nom);
  /* La caisse du paiement, même si elle n'est pas encore née : elle naît à
     l'encaissement (`poseLaCaisse`). La main de la direction passe devant. */
  const activeCashbox = peutChangerPos && (caisseTouchee || !proposeePos.caisse) && dansLaListe(cashbox)
    ? cashbox
    : proposeePos.caisse
      ? proposeePos.caisse
      : dansLaListe(cashbox) ? cashbox : eligibleBoxes[0]?.name ?? '';
  /* La caisse qui naît, si c'est bien elle qui reçoit. */
  const caisseANaitre = activeCashbox && activeCashbox === proposeePos.caisse ? proposeePos.aCreer : undefined;
  const hasCashbox = eligibleBoxes.length > 0 || !!caisseANaitre;

  const branchClients = clients.filter((c) => c.branchId === branch.id && !c.archived);

  /* — l'offre, groupée par catégorie ™ — */
  /* LE COMPTEUR D'ABORD, LE SCALAIRE EN DÉPENDANCE (12 août) : `groups`
     dépendait du tableau ENTIER des rendez-vous pour n'en tirer que ce nombre
     — une synchro d'agenda retriait toute l'offre en pleine vente. */
  const venuesTete = useMemo(
    () => (clientId ? venuesHonorees(allAppts, clientId) : 0),
    [allAppts, clientId],
  );
  const groups = useMemo(() => {
    /* LE COMPTOIR PARLE À UNE TÊTE, PAS AU CATALOGUE. Tant qu'aucune cliente
       n'est choisie, `pricing` est neutre : tout s'affiche au prix catalogue,
       comme avant. Dès qu'une tête est au comptoir, deux choses changent —

       1. LE PRIX EST LE SIEN. Un resserrage à 100 F le lock ne coûte pas la
          même chose à 113 locks qu'à 195 ; afficher « dès 35 000 F » à quelqu'un
          dont le prix est calculable, c'est faire ressaisir un montant qu'on
          connaît, et se tromper un jour sur deux.
       2. ON NE PROPOSE QUE SON CALIBRE. Les créations VÈKPÈ™ existent en cinq
          versions, une par calibre, au même prix affiché : les cinq côte à côte
          n'offrent aucun choix, seulement l'occasion d'encaisser la mauvaise. */
    const cliente = clients.find((c) => c.id === clientId);
    const pricing = { ...pricingOf(cliente, bands, sets, categories), longueur };
    /* 3. ON NE PROPOSE QUE CE QUI LUI EST OUVERT. Une prestation à seuil de
       venues (GBÈJÍ™ Fidélité, dès la 3ᵉ) n'existe pas pour une tête qui n'y
       est pas encore — ni pour une vente sans fiche, où l'on ne peut compter
       les venues de personne. */
    const offre = services.filter((sv) => estProposable(sv, pricing, venuesTete));
    /* L'ordre d'ARBRE du catalogue : chaque famille suit son atelier. */
    const cats = catsDansLOrdre(categories);
    const knownCats = new Set(cats.map((c) => c.id));
    type CaisseItem = { key: string; n: string; priceXof: number; kind: 'service' | 'product' | 'formation'; mode: PriceMode };
    const toItem = (s: typeof services[number]): CaisseItem => ({
      key: `s:${s.id}`,
      n: s.name,
      priceXof: personalPriceXof(s, pricing, services, products),
      kind: 'service' as const,
      /* Un tarif au lock CESSE d'être « variable » dès qu'on connaît le nombre
         de locks : le montant est exact, il n'a plus à s'annoncer « dès ». */
      mode: prixFerme(s, pricing) ? ('fixe' as const) : priceModeOf(s),
    });
    /* CHAQUE GROUPE PORTE SON MONDE (12 août) : le rendu pose un bandeau
       quand on passe de l'Atelier au plateau, au Studio, à l'Académie —
       « où s'arrête l'Atelier ? » se lit dans l'offre même. */
    const gs: { key: string; label: string; monde?: string; items: CaisseItem[] }[] = cats
      .map((cat) => ({
        key: cat.id,
        label: `${cat.fon} · ${cat.label}`,
        monde: mondeLabel(mondeDeCat(cat, cats)),
        items: offre
          .filter((s) => s.categoryId === cat.id)
          .sort((a, b) => a.order - b.order)
          .map(toItem),
      }))
      .filter((g) => g.items.length > 0);
    /* Prestation dont la catégorie est absente ou pas encore chargée : elle
       apparaît quand même en caisse (« Autres prestations ») — jamais perdue. */
    const orphans = offre.filter((s) => !knownCats.has(s.categoryId)).sort((a, b) => a.order - b.order).map(toItem);
    if (orphans.length) gs.push({ key: 'autres', label: 'Autres prestations', items: orphans });
    const prods = [...products].sort((a, b) => a.order - b.order).map((p) => ({ key: `p:${p.id}`, n: p.name, priceXof: p.priceXof, kind: 'product' as const, mode: 'fixe' as const }));
    if (prods.length) gs.push({ key: 'produits', label: 'Produits Maison · DÒDÒ™', monde: 'LA GAMME', items: prods });
    const forms = formations
      .filter((f) => !f.archived && f.priceXof > 0)
      .map((f) => ({ key: `f:${f.id}`, n: f.name, priceXof: f.priceXof, kind: 'formation' as const, mode: 'fixe' as const }));
    if (forms.length) gs.push({ key: 'formations', label: 'Académie · Formations', monde: 'ACADÉMIE MND', items: forms });
    return gs;
  }, [categories, services, products, formations, clients, clientId, bands, sets, longueur, venuesTete]);

  const flat = useMemo(() => {
    const map: Record<string, { n: string; priceXof: number; kind: 'service' | 'product' | 'formation'; mode: PriceMode }> = {};
    groups.forEach((g) => g.items.forEach((it) => { map[it.key] = it; }));
    return map;
  }, [groups]);

  /* LES GESTES DE LA MAISON — les prestations les plus travaillées ces 90
     derniers jours, épinglées en tête de l'offre : le quotidien à UN tap
     (maquette du 10 août, patron « smart grid » de Shopify POS). Le compte se
     fait sur le carnet — ce que la maison FAIT — et seuls les gestes encore au
     catalogue de la Caisse se proposent. */
  const gestes = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    const depuis = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const compte = new Map<string, number>();
    for (const a of carnet) {
      if (a.date < depuis || a.status === 'annulé') continue;
      for (const id of a.serviceIds) compte.set(id, (compte.get(id) ?? 0) + 1);
    }
    return [...compte.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => ({ key: `s:${id}`, it: flat[`s:${id}`] }))
      .filter((x): x is { key: string; it: NonNullable<typeof x.it> } => !!x.it)
      .slice(0, 6);
  }, [carnet, flat]);

  /* Le catalogue entier se REPLIE sous les gestes, une fois, à l'arrivée —
     la règle des trois taps : cliente → geste épinglé → Encaisser. « Tout
     déplier » le rouvre d'un geste ; une maison sans historique garde tout
     ouvert, comme avant. */
  const repliInitial = useRef(false);
  useEffect(() => {
    if (repliInitial.current || groups.length === 0) return;
    repliInitial.current = true;
    if (gestes.length >= 3) setCollapsed(new Set(groups.map((g) => g.key)));
  }, [groups, gestes]);

  /* La ligne du catalogue dit COMBIEN — prestations et produits confondus. */
  const nbOffre = groups.reduce((s, g) => s + g.items.length, 0);

  /* Repli des catégories — la liste des prestations peut être longue. */
  const toggleGroup = (key: string) =>
    setCollapsed((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  const add = (key: string) => {
    /* LE TICKET VERROUILLÉ (V2) : sa pièce est émise pour le serveur. LE RESTE
       D'UNE FACTURE (V4) : une seule ligne, la facture ; rien ne s'y ajoute. */
    if (verrou || resteDePiece || genreV5) return;
    /* SUR UN RITUEL FIGÉ, LA GAMME SEULE (relecture du 3 décembre 2026, V3) :
       ses prestations sont sur sa pièce ; une prestation de plus se vend à
       part (`horsGammeSurLaReprise`). L'écran grise ces gestes et le dit. */
    if (rituelFige && !key.startsWith('p:')) return;
    /* On GARDE la ligne existante : recomposer {qty, disc} à nu effaçait le
       montant convenu d'une prestation sur devis au premier « + ». */
    setCart((c) => ({ ...c, [key]: { ...c[key], qty: (c[key]?.qty ?? 0) + 1, disc: c[key]?.disc ?? 0 } }));
  };
  const dec = (key: string) =>
    setCart((c) => {
      if (verrou || resteDePiece || genreV5) return c;
      const cur = c[key];
      if (!cur) return c;
      if (cur.qty <= 1) {
        const { [key]: _drop, ...rest } = c;
        return rest;
      }
      return { ...c, [key]: { ...cur, qty: cur.qty - 1 } };
    });
  /* LE RITUEL SÓWÀ™ NE PREND AUCUNE REMISE, MÊME POSÉE À LA MAIN (4 novembre
     2026, Yéman, au sélecteur). Une ligne d'un geste `sansRemise` : ni remise
     de ligne, ni soin offert, ni code, ni remise sur tout. */
  /* LES MOTS EN CLAIR D'UN ARTICLE (1er décembre 2026) : ceux de la prestation
     derrière une clé « s:<id> », vides pour un produit. Le nom de l'article,
     qui devient le libellé de la ligne de facture, reste nu. */
  const clairDe = (key: string): string => (key.startsWith('s:') ? enClairDe(svcById.get(key.slice(2))) : '');
  const ligneSansRemise = (key: string): boolean => key.startsWith('s:') && gesteSansRemise(svcById.get(key.slice(2)));
  const setLineDisc = (key: string, pct: number) =>
    setCart((c) => (c[key] && !ligneSansRemise(key) && !verrou ? { ...c, [key]: { ...c[key], disc: c[key].disc === pct ? 0 : pct } } : c));

  const lines = Object.entries(cart)
    .filter(([k]) => flat[k])
    .map(([k, posee]) => {
      const it = flat[k];
      const sansRemise = it.kind === 'service' && ligneSansRemise(k);
      const v = { ...posee, disc: remiseDeLaLigneTenue(posee.disc, sansRemise) };
      /* Prix effectif de la ligne : le montant SAISI pour un sur-devis (0 tant
         qu'il n'est pas renseigné), le prix catalogue sinon. */
      /* UN PRIX POSÉ SUR LA LIGNE L'EMPORTE — 31 août 2026. Il ne servait
         qu'aux sur-devis ; il sert désormais aussi aux prestations d'un rituel
         repris au ticket, qui portent LE PRIX DE CE RITUEL-LÀ (remise de
         ligne, forfait, longueur d'alors) et non celui du catalogue du jour.
         Sans cela, encaisser un rituel de juillet le repriserait au tarif
         d'aujourd'hui. */
      const unit = v.unitXof !== undefined ? v.unitXof : (it.mode === 'devis' ? 0 : it.priceXof);
      /* `disc` reste la remise posée sur la ligne ; `discEff` y ajoute la
         remise gamme pour un produit (la plus forte des deux). */
      const discEff = remiseDeLaLigneDuTicket(it.kind, v.disc, remiseGamme);
      /* 7 novembre 2026 : une remise de ligne en % monte au 500 F supérieur. */
      const netXof = prixApresRemisePct(unit * v.qty, discEff);
      return { key: k, ...it, ...v, unit, discEff, netXof, sansRemise };
    });
  const subXof = lines.reduce((s, l) => s + l.netXof, 0);
  /* LE SELECTEUR DE LONGUEUR NE PARAIT QUE S'IL COMMANDE QUELQUE CHOSE. Il
     s'affichait des que le catalogue portait une seule prestation a la
     longueur — donc toujours : vendre une manucure ou une formation de
     l'Academie demandait une longueur de cheveux sans objet. Il ne parait
     desormais que si le TICKET en porte une. Avant la premiere ligne, le
     defaut Mi-Long s'applique ; des qu'elle est posee, le choix apparait et
     les prix du ticket se recalculent en direct. */
  const longueurUtile = lines.some((l) => {
    if (l.kind !== 'service') return false;
    const sv = svcById.get(l.key.slice(2)); // clé « s:<id> »
    return !!sv && suitLongueur(sv);
  });
  /* Un sur-devis sans montant bloque l'encaissement : mieux vaut un blocage
     explicite qu'une création microlocks vendue 0 F par inattention. */
  const devisMissing = lines.filter((l) => l.mode === 'devis' && l.unit <= 0);
  /* Remise globale en % puis remise en CFA — même ordre que `invoiceTotal`,
     sinon le net affiché ici ne serait pas celui inscrit sur la facture. */
  /* ── LE CODE DE PROMOTION AU COMPTOIR ──────────────────────────────
     LE REFUS DIT POURQUOI. « Code invalide » fait accuser la caisse et la
     cliente s'énerve devant tout le monde ; « déjà utilisé mardi à 11 h » se
     discute en dix secondes.

     LES CLÉS DU TICKET PORTENT LEUR PRÉFIXE (`s:`, `p:`, `f:`) : seules
     les PRESTATIONS peuvent être visées par un code, un produit ne se remise
     pas par une promotion de rituel. */
  /* Le Rituel Sówà™ n'est la base d'aucun code (4 novembre 2026). */
  const lignesRemisables = lines
    .filter((l) => l.kind === 'service')
    .filter((l) => !l.sansRemise)
    .map((l) => ({ serviceId: l.key.slice(2), montantXof: Math.round(l.netXof) }));
  /* LE CODE D'UNE OFFRE VAUT AUSSI ICI — 1er octobre 2026. « Les codes de réductions
     ROSE15 ne marchent pas sur le Trône » (Yéman). Un code NOMINATIF passe d'abord :
     il appartient à une tête. Sinon on cherche l'OFFRE de la branche qui porte ce
     code et qui court aujourd'hui ; hors saison, on dit ses dates plutôt que
     « inconnu ». La remise suit la règle du site (shared/offres-pur). */
  const offresDeLaBranche = offres.filter((o) => !o.branchId || o.branchId === branch.id);
  /* ══ LE MERCREDI DE LA MAISON À LA CAISSE — 2 novembre 2026 ═══════════
     « Le comptoir l'applique » (maquette « Remplir les fauteuils »,
     arbitrage 4). Le jour qui compte est celui de la venue : le rendez-vous
     soldé, sinon la date de la vente (la cliente de passage). Quand la case
     du code est vide, que le rituel ne porte pas déjà un code (le site, Ma
     Couronne ou la fenêtre du rendez-vous l'ont alors posé, et ses lignes
     arrivent déjà remisées), qu'il n'est ni couvert ni au forfait, et que
     l'offre couvre une prestation du ticket, son code se pose de lui-même
     dans la case. Tout le reste suit la règle des codes d'offre : la remise
     ligne à ligne, l'arrondi au millier (`leTicket`), la meilleure remise
     face à celle déjà posée, et « MERCREDI15 · 15 % hors gamme » sur la
     pièce (`libelleDuCode`). La caissière peut l'écarter. */
  const rituelDuTicket = apptToSettle ? carnet.find((a) => a.id === apptToSettle) : undefined;
  const venueDuTicket = rituelDuTicket?.date ?? dateVente;
  const cleDuTicket = rituelDuTicket?.id ?? `vente-${venueDuTicket}`;
  /* ══ LES PLACES LIMITÉES À LA CAISSE — 4 novembre 2026 ═══════════════════
     Le jour de la venue : celui du rendez-vous soldé, sinon celui de la vente
     (la cliente de passage, aujourd'hui ; un jour passé n'ouvre aucune
     place). Le compte se tire du carnet, le rendez-vous soldé ôté s'il tient
     sa place, et des tickets de passage du jour qui l'ont prise
     (`prisesAuComptoir`). UNE SEULE REMISE : rien pour une tête aux prix
     convenus, abonnée à cette date, ni qui a déjà une remise (la famille de
     son foyer, la remise du rendez-vous, une remise du ticket ou d'une ligne). */
  const teteDuTicket = branchClients.find((c) => c.id === clientId);
  const familleDuTicket = teteDuTicket?.familyId ? families.find((f) => f.id === teteDuTicket.familyId) : undefined;
  const prixConvenusDuTicket = !!teteDuTicket && aUnPrixConvenu(teteDuTicket);
  const abonneeDuTicket = !!clientId && !!contratPourLaDate(subs, clientId, venueDuTicket, plans);
  const familleDuTicketPct = famPctDeLaTete(remiseFamillePct(familleDuTicket, clients, todayIso()), { prixConvenus: prixConvenusDuTicket, abonnee: abonneeDuTicket });
  const remiseDuRituelXof = rituelDuTicket ? Math.max(0, apptTotalXof(rituelDuTicket, svcById) - apptNetXof(rituelDuTicket, svcById)) : 0;
  const autreRemiseDuTicket = familleDuTicketPct > 0 || globalDisc > 0 || globalDiscXof > 0 || remiseDuRituelXof > 0
    || lines.some((l) => l.kind === 'service' && (l.disc ?? 0) > 0)
    || (rituelDuTicket?.remisesLignes ?? []).some((r) => (r?.pct ?? 0) > 0 || (r?.xof ?? 0) > 0);
  /* ══ L'HEURE DE LA VENUE — 18 décembre 2026 ══════════════════════════════
     « Change l'offre de saison de mardi à vendredi à 2 jours le mercredi et
     le samedi de 16h à 18h » (Yéman). Une offre bornée en heures se juge à
     l'heure où le rendez-vous COMMENCE : celle du rendez-vous soldé ; pour
     une cliente de passage aujourd'hui, l'heure qu'il est ; pour un ticket
     d'un autre jour sans rendez-vous, aucune (une heure inconnue ne prend
     pas une remise bornée). La même heure sert au jugement de l'offre du
     jour, au code tapé et à son refus : le ticket et la pièce ne peuvent pas
     se contredire. Une offre sans plage ne la lit pas. */
  const heureDuTicket: string | null = lHeureDuTicket({
    rituel: rituelDuTicket ?? null, venue: venueDuTicket, aujourdhui: todayIso(), arrivee: heureDArrivee, maintenant: heureDuComptoir(),
  });
  /* « Arrivée 16:20 » au ticket : une cliente de passage aujourd'hui, quand
     une offre de la maison se borne en heures. */
  const arriveeAuComptoir = !rituelDuTicket && venueDuTicket === todayIso() && venteOuverte
    && offresDeLaBranche.some((o) => o.active && porteSurLHeureDeLaVenue(o));
  const venueDuTicketAJuger = {
    branchId: branch.id, dateIso: venueDuTicket, heure: heureDuTicket, serviceIds: lignesRemisables.map((l) => l.serviceId), aujourdhui: todayIso(),
    /* UN CODE DU JOUR QUI NE TIENT PLUS NE FERME PAS LE JUGEMENT (18 décembre
       2026) : sa date ou son heure a quitté l'offre, la place se rejuge. */
    dejaUnCode: !!rituelDuTicket?.codeOffre && laPlaceTientIci(rituelDuTicket, offresDeLaBranche),
    couvertParAbonnement: !!rituelDuTicket?.coveredBySub || (rituelDuTicket?.seriesIndex ?? 1) > 1 || abonneeDuTicket,
    forfait: !!rituelDuTicket?.forfait,
    ecartee: !!rituelDuTicket?.horsOffreDuJour || mercrediEcarteSur === cleDuTicket,
    prixConvenus: prixConvenusDuTicket,
    autreRemise: autreRemiseDuTicket,
    rdvs: carnet,
    relu: rituelDuTicket ?? null,
    pieces: invoices,
  };
  const jugeDuTicket = !codeSaisi.trim() ? lOffreDuJourAuTrone(offresDeLaBranche, venueDuTicketAJuger) : null;
  /* L'HEURE SEULE L'ÉCARTE : le ticket le dit d'une ligne courte (« Places
     limitées : remise de 16 h à 18 h. »), plutôt qu'une remise qui manque
     sans raison et passe pour une panne de la caisse. */
  const plageDuTicket = !codeSaisi.trim() && !jugeDuTicket ? horsDeSaPlage(offresDeLaBranche, venueDuTicketAJuger) : null;
  const offreDuMercredi = jugeDuTicket?.offre ?? null;
  const codeTape = codeSaisi.trim() ? codeSaisi : (offreDuMercredi?.code ?? '');
  const codeNominatif = codeDit(codeTape, codes, branch.id);
  /* PLUS DE CODE À TAPER (4 novembre 2026) : le code d'une offre à places ne
     se tape pas, il se pose avec la place, comptée. Tapé à la main, il
     passerait par-dessus le décompte et « une seule remise ». */
  const codeAPlacesTape = !!codeSaisi.trim() && offresDeLaBranche.some((o) => estAPlaces(o) && !!codeNormalise(o.code) && codeNormalise(o.code) === codeNormalise(codeSaisi));
  const offreCodee = !codeNominatif && !codeAPlacesTape ? offreDuCode(offresDeLaBranche, codeTape, new Date(), venueDuTicket, heureDuTicket) : null;
  const offreHorsSaison = !codeNominatif && !offreCodee && !codeAPlacesTape ? offreDuCodePassee(offresDeLaBranche, codeTape, new Date(), venueDuTicket, heureDuTicket) : null;
  const refusDuCode = offreCodee ? null
    : codeAPlacesTape ? 'Ce code ne se tape pas : la remise des places limitées se pose d’elle-même, quand le jour a encore une place.'
    : offreHorsSaison ? pourquoiLOffreNeCourtPas(offreHorsSaison, new Date(), venueDuTicket)
      : pourquoiLeCodeNeVautPas({
        tape: codeTape, codes, clientId, branchId: branch.id, maintenant: new Date().toISOString(),
      });
  const codePromo = !refusDuCode && !offreCodee && normaliseLeCode(codeTape) ? codeNominatif : undefined;
  /* L'OFFRE QUI COURT SE PROPOSE, elle ne s'applique jamais en silence : un
     geste (« Appliquer ») tape son code, et la règle d'aujourd'hui fait le reste. */
  const offreProposee = offreAProposer(offresDeLaBranche, lignesRemisables, { codeTape });
  /* CE QUE LE CODE RETIRERAIT, en francs exacts, sur les prestations qu'il
     couvre. Jamais plus que sa base : une promotion n'est pas un crédit. */
  const promoBrutXof = codePromo ? remiseDuCode(codePromo, lignesRemisables)
    : offreCodee ? remiseDeLOffreSurLeTicket(offreCodee, lignesRemisables).retire : 0;
  /* IL SE BAT CONTRE CE QUI EST DÉJÀ POSÉ, et l'on garde la plus généreuse.
     Deux remises qui s'empilent se défendent mal : personne n'a décidé qu'une
     cliente au tarif famille paierait 72 % du prix parce qu'un code est
     passé. À égalité, le code reste entier — le consommer sans qu'il apporte
     un franc reviendrait à le voler à la cliente. */
  /* LE CODE QUI GAGNE REMPLACE CE QUI ÉTAIT POSÉ — 10 octobre 2026, revue.
     L'écran disait « la remise déjà posée est écartée » et le net la
     retranchait quand même : 80 000 F, −10 %, ROSE15 à 12 000 F, la cliente
     payait 60 000 F au lieu de 68 000 F. Le calcul vit dans
     `encaissement-pur` (`leTicket`), éprouvé par verifie-revue-vente-bis.

     LE RITUEL REPRIS APPORTE SA REMISE ET SON ACOMPTE (même revue). Ses
     lignes se posent à leur part du brut ; sa remise (pourcentage, francs,
     forfait) et l'argent qu'il a déjà reçu restaient au Carnet, et la
     cliente payait le brut, l'acompte une seconde fois. Les deux se lisent
     sur le rendez-vous lui-même, à l'instant. */
  const rituelChoisi = apptToSettle ? carnet.find((a) => a.id === apptToSettle) : undefined;
  /* ══ « ACOMPTE REÇU ET VÉRIFIÉ », DANS LA VENTE — 3 décembre 2026 (V3) ══
     La case de la fenêtre : un acompte demandé (réservation en ligne) ne se
     déduit qu'une fois vérifié. Cochée ici, il se déduit du reste ;
     l'encaissement écrit `depositConfirmed` et le jour où il a été reconnu,
     et le versement « Acompte » monte sur la pièce, une fois. */
  const [acompteVerifie, setAcompteVerifie] = useState(false);
  useEffect(() => { setAcompteVerifie(false); }, [apptToSettle]);
  /* ══ LA VENTE REPREND LA PIÈCE D'UN RITUEL — 3 décembre 2026 (Portes, V3) ══
     Écran F de la maquette RL9nsdpE… (P9, « construis » du 2 décembre). Un
     rituel qui a déjà sa pièce (réglé en partie, l'acompte monté par
     « Terminer et régler », émise à l'honneur) s'encaisse ICI, et le
     versement s'inscrit sur CETTE pièce : jamais de pièce jumelle. Un Moment
     payé en plusieurs venues n'encaisse que sa part, en une ligne, sans se
     lire comme une remise. Ses lignes sont celles de la fenêtre
     (`lignesDuRituel`), en lecture seule : « figées sur sa pièce ». */
  const pieceReprise = useMemo(() => {
    if (!rituelChoisi) return undefined;
    const p = pieceDuRendezVous(rituelChoisi, invoices);
    return p && p.id !== ticketId ? p : undefined;
  }, [rituelChoisi, invoices, ticketId]);
  /* ══ LE RITUEL RÉGLÉ, POUR SA GAMME OU SON POURBOIRE — Portes, V7 ══
     « Encaisser (pourboire) » du Carnet ouvrait la fenêtre ; la vente le fait
     désormais, sur la MÊME pièce (la reprise de V3), le rituel figé à zéro :
     rien de ce qu'il a reçu ne se remonte, aucun acompte ne se coche, seuls
     la Gamme et le pourboire s'ajoutent. */
  const pieceSoldee = !!pieceReprise && Math.round(invoiceResteXof(pieceReprise)) <= 0;
  /* La case ne se propose pas quand la pièce porte déjà l'acompte (« Terminer et régler » l'y a monté). */
  const acompteAVerifier = !!rituelChoisi && !pieceSoldee && !rituelChoisi.depositConfirmed && Math.round(rituelChoisi.depositXof ?? 0) > 0 && !acompteDejaSurLaPiece(pieceReprise);
  /* ══ LE FORFAIT QUI A BOUGÉ — Portes, V7 (la bande de la fenêtre) ══
     Les prestations ont changé depuis que le forfait a été consenti : la
     vente le dit ; le total promis tient, ou « Reporter le même taux » le
     recalcule sur le prix d'aujourd'hui. L'encaissement écrit le forfait sur
     le rendez-vous, le prix plein d'aujourd'hui en base (`leForfaitEcrit`). */
  const [forfaitReporte, setForfaitReporte] = useState(false);
  useEffect(() => { setForfaitReporte(false); }, [apptToSettle]);
  const forfaitBouge = rituelChoisi && !pieceSoldee ? leForfaitABouge(rituelChoisi, apptTotalXof(rituelChoisi, svcById)) : null;
  const forfaitDuPassage = rituelChoisi?.forfait && forfaitBouge
    ? leForfaitEcrit(rituelChoisi.forfait, { brutXof: forfaitBouge.brutXof, totalXof: forfaitReporte ? forfaitBouge.reporteXof : forfaitBouge.promisXof, aujourdhui: todayIso() })
    : null;
  /* ══ LA REMISE À REPORTER — Portes, V7 (la bande de la fenêtre, 2 octobre
     2026) : une facture payée de ce rendez-vous porte une remise qu'il n'a
     pas reçue en entier. La vente la propose, d'un geste, et c'est une main
     qui décide ; le report s'écrit avec le marqueur du comptoir, que l'argent
     rendu reprend (`remiseDuComptoirEcrite`). Jamais pour un forfait. */
  const aReporter = rituelChoisi && !rituelChoisi.forfait ? remiseDeFactureAReporter({
    resteDuXof: apptDueXof(rituelChoisi, svcById),
    remiseDejaSurLeRdvXof: rituelChoisi.discountXof ?? 0,
    factures: invoices.filter((i) => i.kind === 'facture' && i.status === 'payée'
      && (i.apptId === rituelChoisi.id || i.id === rituelChoisi.invoiceId || (rituelChoisi.payments ?? []).some((p) => p.invoiceId === i.id))),
  }) : null;
  const reporteLaRemise = () => {
    if (!rituelChoisi || !aReporter) return;
    appointmentsStore.set((prev) => prev.map((a) => (a.id === rituelChoisi.id ? { ...a, ...remiseDuComptoirEcrite(a, aReporter.xof) } : a)));
    toast(`Remise de ${fmtMoney(aReporter.xof, currency)} reportée au rendez-vous.`);
  };
  const rituelAuForfait: Appointment | undefined = rituelChoisi && forfaitDuPassage ? { ...rituelChoisi, forfait: forfaitDuPassage } : rituelChoisi;
  const rituelLu: Appointment | undefined = rituelAuForfait && acompteAVerifier && acompteVerifie
    ? { ...rituelAuForfait, depositConfirmed: true, depositConfirmedAt: dateVente } : rituelAuForfait;
  /* Une ligne d'avant qui est de la Gamme : son produit, ou son nom (la vente d'avant écrivait les produits sans eux). */
  const nomsDeLaGamme = useMemo(() => new Set(products.map((p) => p.name)), [products]);
  const estDeLaGamme = (l: InvoiceLine): boolean => !!l.produitId || nomsDeLaGamme.has(l.label);
  const rituelFige = useMemo(() => {
    if (!rituelLu || !(pieceReprise || rituelLu.momentEnTrois)) return null;
    const a = rituelLu;
    const tete = clients.find((c) => c.id === a.clientId);
    /* Le tarif de la tête, sa longueur figée d'abord : comme la fenêtre. */
    const pricingDuRituel = { ...pricingOf(tete, bands, sets, categories), longueur: a.longueur ?? tete?.longueur ?? 'mi-long' };
    const services = apptServices(a, svcById);
    const net = apptNetXof(a, svcById);
    const m = a.momentEnTrois ?? null;
    const nomForfait = a.forfait?.nom?.trim() || (m ? forfaitDuTiers(m, a.date).nom : a.forfait ? 'Forfait' : '');
    /* Une séance 2+ d'une série ne vaut rien : sa pièce garde ses lignes.
       UNE PIÈCE SOLDÉE NE SE RECALCULE JAMAIS (contre-relecture V7, A1) : ses
       lignes, sa remise, sa Gamme d'avant restent ; le pourboire et la Gamme
       neuve s'ajoutent, rien d'autre ne bouge. */
    const lignes = pieceSoldee || (a.seriesIndex ?? 1) > 1 ? null : lignesDuRituel({
      services, serviceIds: a.serviceIds, pleinsXof: services.map((sv) => personalPriceXof(sv, pricingDuRituel)),
      remiseDe: (i) => remiseDeLigne(a, i), moment: !!m, nomForfait, libelle: apptLabel(a, svcById), netXof: net,
      detailDe: (sv, unitXof) => detailDuForfait(sv, svcById, (x) => fmtMoney(x, currency), unitXof, pricingDuRituel.lockCount),
    });
    const remise = lignes ? remiseDuRituelSurLaPiece(lignes, services.length > 0, net) : 0;
    /* L'argent déjà reçu : sur la pièce reprise, il y est, sauf ce qu'elle ne
       porte pas encore (l'acompte vérifié, le carnet d'avant elle :
       `lArgentAMonterSurLaPiece`) ; un Moment sans pièce le monte sur la neuve. */
    /* Le rituel réglé (V7) : figé à zéro, rien ne remonte sur sa pièce soldée. */
    const dejaRecu = pieceSoldee ? [] : pieceReprise ? lArgentAMonterSurLaPiece(a, pieceReprise, dateVente) : lArgentDejaRecu(a, dateVente);
    const sommeDejaRecu = dejaRecu.reduce((n, d) => n + d.amountXof, 0);
    const acompteXof = pieceReprise ? sommeDejaRecu : Math.min(net, sommeDejaRecu);
    const coquille = pieceReprise ?? ({
      id: ticketId, branchId: branch.id, kind: 'facture', number: '', clientId: '', date: a.date, lines: [], globalDiscountPct: 0, theme: 'Aube', status: 'envoyée',
    } as Invoice);
    /* LA PIÈCE TELLE QU'ELLE SERA, avant l'argent de ce passage : son reste est ce qu'elle doit. */
    const vue = repriseDeLaPiece(coquille, {
      lignesDuRituel: lignes, remiseDuRituelXof: remise, libelleDeLaRemise: remise > 0 && a.remiseFamille ? 'Remise famille' : undefined,
      estDeLaGamme, versements: acompteXof > 0 ? [{ id: 'apercu-acompte', date: dateVente, amountXof: acompteXof, method: 'Acompte' }] : [], acompteXof,
    });
    /* JAMAIS PLUS QUE CE QUE LE RENDEZ-VOUS DOIT (10 octobre 2026) : une pièce
       qui ignore un argent du carnet qu'on ne sait pas lui rattacher garde son
       reste, la vente ne le redemande pas. Une séance 2+ d'une série : sa pièce. */
    const resteDeLaPieceXof = invoiceResteXof(vue);
    const plafond = pieceReprise && (a.seriesIndex ?? 1) <= 1 ? apptDueXof(a, svcById) : undefined;
    return {
      piece: pieceReprise, moment: m, nomForfait, lignes, remise, dejaRecu, acompteXof, vue, services, net,
      /* Une pièce soldée ne redemande aucun écart (un prix non figé, une remise non reportée, un % d'avant le 7 novembre) : A1. */
      resteXof: pieceSoldee ? 0 : ceQueDemandeLaReprise(resteDeLaPieceXof, plafond), resteDeLaPieceXof,
      dejaRecuXof: pieceReprise ? invoiceRegleXof(pieceReprise) : 0,
      versementsVus: pieceReprise ? invoiceReglements(pieceReprise) : [],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rituelLu, pieceReprise, pieceSoldee, clients, bands, sets, categories, svcById, currency, dateVente, ticketId, branch.id, nomsDeLaGamme]);
  /* ══ LE RESTE D'UNE FACTURE SANS RENDEZ-VOUS — 10 décembre 2026 (Portes, V4) ══
     Écran E de la maquette RL9nsdpE… (P7, M09, M12). « Encaisser le reste »
     (Factures, les restes dus de la journée) et « Solder par l'avoir »
     (Comptes) ouvrent la vente par `/caisse?facture=<id>` : le ticket se
     verrouille sur UNE ligne, « Reste de la facture N° », égale à ce que la
     pièce doit (`invoiceResteXof`) ; ni code, ni remise, ni Gamme, ni
     catalogue ; le bloc « Le paiement » entier (parts, avoir plafonné au
     reste, chèque, carte, « Elle l'a déjà envoyé », Autres) ; le paiement en
     partie permis. Le versement s'inscrit sur CETTE pièce (`repriseDeLaPiece`
     à partir d'`invoiceReglements`, jamais d'`inv.payments` : le versement
     fabriqué d'une vieille pièce serait effacé), le statut suit l'argent, et
     le rendez-vous lié, s'il en est un, reçoit les mêmes versements. Une
     pièce liée à un rendez-vous ne passe pas ici : l'adresse l'envoie à la
     reprise (V3). Les moyens du serveur sont sans objet (aucun rendez-vous). */
  const resteDePiece = useMemo(() => {
    if (!pieceDuReste || rituelChoisi) return null;
    return { piece: pieceDuReste, resteXof: Math.max(0, Math.round(invoiceResteXof(pieceDuReste))), versementsVus: invoiceReglements(pieceDuReste) };
  }, [pieceDuReste, rituelChoisi]);
  /* ══ UNE PIÈCE QUI NAÎT PENDANT LA VENTE — relecture du 3 décembre 2026 ══
     La caissière choisit un rituel encore sans pièce : ses prestations
     entrent au ticket. Pendant la vente, sa pièce naît ailleurs (« Terminer
     la séance », « J'ai terminé » de la cliente, un autre poste), sans
     argent : la garde de la vente (L15) ne se ferme pas, le rituel devient
     figé, et le ticket aurait fait payer ses prestations DEUX fois (le reste
     de la pièce, plus les mêmes lignes). Elles quittent le ticket, la Gamme
     reste, et l'écran le dit. */
  const pieceFigeeId = rituelFige?.piece?.id ?? '';
  useEffect(() => {
    if (!pieceFigeeId || !rituelFige?.piece) return;
    const aRetirer = new Set(posesParRituel.current.filter((k) => !k.startsWith('p:')));
    if (aRetirer.size === 0) return;
    setCart((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !aRetirer.has(k))));
    posesParRituel.current = posesParRituel.current.filter((k) => !aRetirer.has(k));
    setAvisDeLaPieceNee(`La pièce ${rituelFige.piece.number} de ce rituel vient de naître : ses prestations quittent le ticket, la vente reprend sa pièce.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieceFigeeId]);
  /* LE PLAN D'UN MOMENT, en lecture seule : ses venues, réglées ou à venir (écran F). */
  const planDuMoment = useMemo(
    () => (rituelFige?.moment ? lisLePlan(rdvsDuPlan(allAppts, rituelFige.moment.planId), todayIso()) : null),
    [rituelFige, allAppts],
  );
  const ticket = leTicket({
    sousTotalXof: subXof,
    prestationsXof: lines.filter((l) => l.kind === 'service').reduce((n, l) => n + l.netXof, 0),
    /* Le rituel figé (V3) : ses remises sont sur sa pièce ; au ticket, la Gamme seule, et sa remise de ligne. */
    remisePct: rituelFige ? 0 : globalDisc,
    remiseXof: rituelFige ? 0 : globalDiscXof,
    /* Le forfait qui a bougé, reporté au même taux (V7) : le net du rituel lu. */
    remiseDuRendezVousXof: rituelChoisi && !rituelFige ? Math.max(0, apptTotalXof(rituelChoisi, svcById) - apptNetXof(rituelLu ?? rituelChoisi, svcById)) : 0,
    dejaRecuXof: rituelLu && !rituelFige ? Math.max(0, apptNetXof(rituelLu, svcById) - apptDueXof(rituelLu, svcById)) : 0,
    promoBrutXof: rituelFige ? 0 : promoBrutXof,
    nomDuCode: codePromo?.code ?? offreCodee?.code ?? '',
    /* Le Rituel Sówà™ hors de la remise sur tout (4 novembre 2026). */
    sansRemiseXof: lines.filter((l) => l.sansRemise).reduce((n, l) => n + l.netXof, 0),
  });
  const { cumul, promoXof, netXof } = ticket;
  /* Ce qui reste à régler au comptoir : le net, moins l'acompte déjà reçu.
     Le rituel figé (V3) : le reste de SA pièce, puis la Gamme du ticket. */
  /* ══ LE GENRE DE LA VENTE (V5) : ce qu'elle prend, et le montant qu'on tape. ══ */
  const genre: GenreDeLaVente = genreV5?.genre ?? (resteDePiece ? 'reste-facture' : 'panier');
  /** L'échéance : le relevé du juge unique (`releveDuContrat`), lu tel quel, jamais recompté. */
  const formuleV5 = useMemo(() => {
    if (genreV5?.genre !== 'echeance') return null;
    const sub = subs.find((s) => s.id === genreV5.subId);
    if (!sub) return null;
    const plan = plans.find((p) => p.id === sub.planId);
    const releve = releveDuContrat(sub, plan, allAppts, { subs, plans, invoices });
    const prix = prixVenduXof(sub, plan, sub.cycle ?? 'mensuel');
    const mode = releve?.mode ?? 'cycle';
    return {
      sub, releve, proposeXof: montantProposeDeLEcheance(releve?.argent, prix, mode), echeance: echeanceDite(releve?.argent),
      mode, nom: releve?.nom ?? plan?.name ?? 'Formule', reference: releve?.reference ?? '',
      regleXof: releve?.argent.regleXof ?? 0, resteXof: releve?.argent.resteXof ?? 0,
      /* Ce que le paquet doit encore (constat 4) ; sans relevé, inconnu. */
      resteDuPaquetXof: releve ? resteDuPaquetXof(releve.argent) : undefined,
    };
  }, [genreV5, subs, plans, allAppts, invoices]);
  /** La carte du registre (une carte « à régler »), ou rien pour une carte neuve. */
  const carteV5: CarteCadeau | null = genreV5?.genre === 'carte' && genreV5.carteId ? cartes.find((c) => c.id === genreV5.carteId) ?? null : null;
  /** Les mots d'une carte neuve (« Vendre une carte »), lus dans l'état de la navigation. */
  const carteNeuveV5: CarteNeuveDite | null = genreV5?.genre === 'carte' ? genreV5.neuve : null;
  const cagnotteV5 = genreV5?.genre === 'verser-avoir' && genreV5.cagnotteId ? cagnottes.find((c) => c.id === genreV5.cagnotteId) : undefined;
  /* LE PLAFOND DE L'ÉCHÉANCE (plan V5, risque 1) : le montant proposé, sauf la direction. */
  const plafondV5 = formuleV5 ? plafondDeLEcheance({ proposeXof: formuleV5.proposeXof, estDirection, mode: formuleV5.mode, resteXof: formuleV5.resteDuPaquetXof }) : null;
  /* Le montant tapé, lu (constat 7) : des chiffres seulement ; au-dessus du plafond, ramené et dit. */
  const montantV5Lu = lisLeMontantTape(montantV5Str, plafondV5?.maxXof ?? PLAFOND_DE_LA_RPC_XOF);
  const montantV5 = genreV5 ? montantV5Lu.xof : 0;
  const montantV5Libre = !!genreV5 && montantModifiable(genre, { carteAvecMontant: !!carteV5?.montantXof });
  /* Le reste d'une facture (V4) : ce que sa pièce doit, et rien d'autre.
     Un genre de V5 : ce qu'on tape, dans les bornes du genre. */
  const aPayerXof = genreV5 ? montantV5 : rituelFige ? rituelFige.resteXof + ticket.aPayerXof : resteDePiece ? resteDePiece.resteXof : ticket.aPayerXof;
  /* `ticketVide` se lit plus bas, après le pourboire : un rituel réglé ne
     reçoit parfois qu'un pourboire (V7). */
  /* « Elle » se ferme sur le reste d'une facture (V4), une échéance, un avoir (V5) : la cliente est celle de la pièce, du contrat, du compte. Une carte garde l'acheteuse libre. */
  const elleFermee = !!resteDePiece || (!!genreV5 && genreV5.genre !== 'carte');
  /* Le ticket se verrouille sur une ligne : ni catalogue, ni remise, ni Gamme (V4, V5). */
  const ticketVerrouille = !!resteDePiece || !!genreV5;
  /* LA GAMME SEULE SUR UN RITUEL FIGÉ (relecture du 3 décembre 2026) : une
     prestation encore au ticket se retire avant d'encaisser (`horsGammeSurLaReprise`). */
  const horsGamme = rituelFige ? horsGammeSurLaReprise(lines) : [];
  /* ══ « RÉGLÉE À HH:MM PENDANT QUE VOUS ENCAISSIEZ » — 2 décembre 2026 ══
     Les Portes du paiement, P5 (lot L15). La vente d'un rendez-vous retient,
     à son ouverture, les versements que portent le rendez-vous et sa pièce
     (`shared/deja-reglee-pur`). Un versement nouveau pendant la vente (la
     page « Régler », MTN, un autre poste) ferme le bouton et le dit ; juste
     avant d'écrire, `checkout` relit le rendez-vous et sa pièce au serveur.
     La confirmation de FedaPay n'attend pas : l'argent est déjà là. La
     pièce que la vente réserve (`ticketId`) n'est jamais « arrivée
     pendant la vente » : elle est la sienne. */
  const resteDuRdvVu = (a: Appointment, pieces: readonly Invoice[]): number => {
    const p = pieceDuRendezVous(a, pieces);
    return p ? invoiceResteXof(p) : apptDueXof(a, svcById);
  };
  const [veille, setVeille] = useState<{ rdvId: string; connus: ReadonlySet<string>; resteAvantXof: number } | null>(null);
  const [verdictRelu, setVerdictRelu] = useState<VerdictDeLaVente | null>(null);
  useEffect(() => {
    setVerdictRelu(null);
    const a = apptToSettle ? carnet.find((x) => x.id === apptToSettle) : undefined;
    const vu = a ? ceQueVoitLaGarde(a, invoices, ticketId) : null;
    setVeille(a && vu ? { rdvId: a.id, connus: new Set(lesVersementsVus(vu.rdv, vu.pieces)), resteAvantXof: resteDuRdvVu(a, invoices) } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apptToSettle]);
  const vuDeLaVente = veille && rituelChoisi && veille.rdvId === rituelChoisi.id && !submitting.current
    ? ceQueVoitLaGarde(rituelChoisi, invoices, ticketId) : null;
  const verdictVu: VerdictDeLaVente = veille && rituelChoisi && vuDeLaVente
    ? jugeLaVente({ connus: veille.connus, resteAvantXof: veille.resteAvantXof, rdv: vuDeLaVente.rdv, pieces: vuDeLaVente.pieces, resteXof: resteDuRdvVu(rituelChoisi, invoices), lu: true })
    : LIBRE;
  /* LA MÊME GARDE POUR LE RESTE D'UNE FACTURE (V4) : les versements que la
     pièce porte à l'ouverture ; un versement nouveau pendant la vente (un
     autre poste, la page « Régler », Ma Couronne) ferme le bouton. */
  const [veilleDeLaPiece, setVeilleDeLaPiece] = useState<{ pieceId: string; connus: ReadonlySet<string>; resteAvantXof: number } | null>(null);
  useEffect(() => {
    setVerdictRelu(null);
    const p = resteDePieceId ? invoices.find((i) => i.id === resteDePieceId) : undefined;
    setVeilleDeLaPiece(p ? { pieceId: p.id, connus: new Set(lesVersementsVus(null, [p])), resteAvantXof: invoiceResteXof(p) } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resteDePieceId]);
  const verdictDuReste: VerdictDeLaVente = veilleDeLaPiece && resteDePiece && veilleDeLaPiece.pieceId === resteDePiece.piece.id && !submitting.current
    ? jugeLaVente({ connus: veilleDeLaPiece.connus, resteAvantXof: veilleDeLaPiece.resteAvantXof, rdv: null, pieces: [resteDePiece.piece], resteXof: invoiceResteXof(resteDePiece.piece), lu: true })
    : LIBRE;
  const verdictDeLaVente = verdictRelu ?? (rituelChoisi ? verdictVu : verdictDuReste);
  const venteFermee = laVenteEstFermee(verdictDeLaVente);
  /** Relit au serveur le rendez-vous veillé et ses pièces, et juge la vente
      (cinq secondes au plus ; sans réponse, « inconnu »). `null` : la vente
      ne solde pas un rendez-vous veillé, rien à garder. */
  const relisLaVenteEtSesPieces = async (): Promise<{ verdict: VerdictDeLaVente | null; pieces: Invoice[]; lu: boolean }> => {
    /* LE RESTE D'UNE FACTURE (V4) : la pièce seule, relue au serveur. */
    if (!apptToSettle && resteDePiece && veilleDeLaPiece && veilleDeLaPiece.pieceId === resteDePiece.piece.id) {
      const relue = await relisLaPieceSeule<Invoice>(resteDePiece.piece.id);
      const verdict = !relue.lu
        ? jugeLaVente({ connus: veilleDeLaPiece.connus, rdv: null, pieces: [], resteXof: null, lu: false })
        : jugeLaVente({
          connus: veilleDeLaPiece.connus, resteAvantXof: veilleDeLaPiece.resteAvantXof, rdv: null,
          pieces: relue.piece ? [relue.piece] : [], resteXof: relue.piece ? invoiceResteXof(relue.piece) : null, lu: true,
        });
      return { verdict, pieces: relue.lu && relue.piece ? [relue.piece] : [], lu: relue.lu };
    }
    if (!apptToSettle || !veille || veille.rdvId !== apptToSettle) return { verdict: null, pieces: [], lu: false };
    const relue = await relisLaVente<Appointment, Invoice>(apptToSettle);
    const vu = relue.lu && relue.rdv ? ceQueVoitLaGarde(relue.rdv, relue.pieces, ticketId) : null;
    const verdict = !relue.lu
      ? jugeLaVente({ connus: veille.connus, rdv: null, pieces: [], resteXof: null, lu: false })
      : jugeLaVente({
        connus: veille.connus, resteAvantXof: veille.resteAvantXof, rdv: vu?.rdv ?? null,
        pieces: vu?.pieces ?? relue.pieces.filter((p) => p.id !== ticketId),
        resteXof: relue.rdv ? resteDuRdvVu(relue.rdv, relue.pieces) : null, lu: true,
      });
    /* Les pièces telles que le serveur les porte (la vente des moyens du
       serveur y cherche une jumelle : contre-relecture V2, constat 3). */
    return { verdict, pieces: relue.lu ? relue.pieces : [], lu: relue.lu };
  };
  const relisEtJugeLaVente = async (): Promise<VerdictDeLaVente | null> => (await relisLaVenteEtSesPieces()).verdict;
  /* MND PAY AUSSI (3 décembre 2026, revue du lot) : la vente fermée ne
     lance plus de demande à FedaPay (le panneau reste, son bouton se ferme),
     et juste avant de créer la demande, le serveur est relu comme pour les
     autres moyens. Sans réponse, la demande part : FedaPay, lui, ne part
     pas sans réseau. */
  /** LA PIÈCE DU RITUEL, RELUE DANS LE REGISTRE ENTIER (relecture du
      3 décembre 2026, V3) : avant une demande FedaPay, avant la référence
      MTN, avant toute écriture. `aChange` : une autre pièce, la même qui a
      reçu de l'argent, ou une pièce née pendant la vente (`laPieceAChange`).
      La pièce que la vente réserve (`ticketId`) n'en est jamais une. Le
      registre est lu comme la vente le lit (`piecesDeLaMaison`, sans les
      fiches d'essai) : la pièce d'un essai, que la vente ne voit pas, ne
      passerait sinon pour « née pendant la vente » à chaque encaissement. */
  const relisLaPiece = (): { rdvRelu: Appointment | undefined; pieceRelue: Invoice | undefined; aChange: boolean } => {
    /* LE RESTE D'UNE FACTURE (V4) : la pièce tenue depuis l'ouverture, relue
       dans le registre entier ; changée (de l'argent reçu ailleurs, retirée),
       rien ne s'écrit. */
    if (!rituelChoisi && resteDePiece) {
      const pieceRelue = piecesDeLaMaison().find((p) => p.id === resteDePiece.piece.id);
      return { rdvRelu: undefined, pieceRelue, aChange: laPieceAChange(resteDePiece.piece, pieceRelue) };
    }
    const rdvRelu = rituelChoisi ? appointmentsStore.get().find((a) => a.id === rituelChoisi.id) ?? rituelChoisi : undefined;
    const pieceRelue = rdvRelu ? pieceDuRendezVous(rdvRelu, piecesDeLaMaison().filter((p) => p.id !== ticketId)) : undefined;
    return { rdvRelu, pieceRelue, aChange: !!rdvRelu && laPieceAChange(rituelFige?.piece, pieceRelue) };
  };
  const ditLaPieceChangee = (tenue: Invoice | undefined, relue: Invoice | undefined): string => (!rituelChoisi && resteDePiece
    ? (relue
      ? `La facture ${relue.number} a changé pendant la vente : rien n’a été encaissé. Rouvrez la vente pour voir ce qui reste.`
      : 'La facture a été retirée pendant la vente : rien n’a été encaissé.')
    : !tenue && relue
      ? `La pièce ${relue.number} de ce rituel vient de naître pendant la vente : rien n’a été encaissé. Rouvrez la vente, elle reprendra sa pièce.`
      : 'La pièce de ce rituel a changé pendant la vente : rien n’a été encaissé. Rouvrez la vente pour voir ce qui reste.');
  const gardeAvantMndPay = async (): Promise<boolean> => {
    if (venteFermee) return false;
    /* La pièce reprise (relecture du 3 décembre 2026) : un refus déjà dit, une prestation à retirer. */
    if (avisDeLaReprise || horsGamme.length > 0) return false;
    const verdict = await relisEtJugeLaVente();
    if (verdict && laVenteEstFermee(verdict)) { setVerdictRelu(verdict); return false; }
    /* Une demande FedaPay ne part pas pour une pièce qui a changé, ou qui vient de naître. */
    const lue = relisLaPiece();
    if (lue.aChange) { setAvisDeLaReprise(ditLaPieceChangee(rituelFige?.piece, lue.pieceRelue)); return false; }
    return true;
  };
  /* Ce que les remises retirent au ticket, toutes confondues (lignes + globale
     + manuelle) — la barre ancrée le dit en clair à côté du net. */
  const remisesXof = Math.max(0, Math.round(lines.reduce((s, l) => s + l.unit * l.qty, 0)) - netXof);
  /* Avoir : porté par le compte de la cliente choisie (famille du parent payeur,
     ou solo). Applicable jusqu'au net ; le comptant couvre le reste. La part avoir
     est du revenu mais hors caisse (avoirXof — routée par la Synthèse). */
  const posClient = branchClients.find((c) => c.id === clientId);

  /* ══ LA GAMME, LE POURBOIRE, PUIS LE PAIEMENT — 3 décembre 2026 ════════
     « Je veux à présent revoir l'ordre du RDV quand on finit d'enregistrer :
     je veux voir la Gamme, ensuite le pourboire et ensuite le paiement.
     Remets la Gamme dans un espace visible » (Yéman). Depuis P2, « Encaisser »
     ouvre cette vente, où la Gamme ne se trouvait plus que par la recherche.
     Deux blocs, visibles avec les autres (la Caisse simplifiée ne replie
     rien) : « La Gamme » — ce que la Maison lui propose aujourd'hui, « Avant
     de partir », l'étagère — puis « Le pourboire ». RIEN DE NEUF DANS
     L'ARGENT : un produit est une ligne `p:` du ticket (add, dec), le
     pourboire reste `pourboireStr`. */
  const rdvDeLaVente = apptToSettle ? allAppts.find((a) => a.id === apptToSettle) : undefined;
  const serviceIdsDuTicket = lines.filter((l) => l.key.startsWith('s:')).map((l) => l.key.slice(2)).join(',');
  const pourLaGamme = useMemo(() => ({
    id: rdvDeLaVente?.id ?? '',
    date: rdvDeLaVente?.date ?? dateVente,
    clientId: rdvDeLaVente?.clientId ?? posClient?.id ?? '',
    serviceIds: rdvDeLaVente?.serviceIds ?? (serviceIdsDuTicket ? serviceIdsDuTicket.split(',') : []),
    offertPar: rdvDeLaVente?.offertPar,
    invoiceId: rdvDeLaVente?.invoiceId,
  }), [rdvDeLaVente, dateVente, posClient?.id, serviceIdsDuTicket]);
  const auBonMoment = useLaGammeAuBonMoment(pourLaGamme, branch.id);
  /* LA GAMME DÉJÀ PAYÉE AILLEURS SE RECONNAÎT (24 octobre 2026), comme dans la
     fenêtre retirée (Portes, V7) : une ligne que les pièces payées du
     rendez-vous couvrent se regrave, une fois par séance, et le choix du
     rituel ne la redemande pas (`regleeAt`). */
  useLaGammePayeeRegravee();
  const panierGamme = useMemo(() => Object.fromEntries(Object.entries(cart)
    .filter(([k, v]) => k.startsWith('p:') && (v?.qty ?? 0) > 0)
    .map(([k, v]) => [k.slice(2), v.qty])) as Record<string, number>, [cart]);
  const auPanierGamme = (id: string, delta: number) => {
    for (let i = 0; i < Math.abs(delta); i++) {
      if (delta > 0) add(`p:${id}`); else dec(`p:${id}`);
    }
  };
  const produitsDeLaGamme = groups.find((g) => g.key === 'produits')?.items ?? [];
  const [chercheGamme, setChercheGamme] = useState('');
  /* L'étagère se déplie d'un toucher (3 décembre 2026, « pas tous les produits visibles »). */
  const [etagereCaisse, setEtagereCaisse] = useState(false);
  const lignesGamme = lines.filter((l) => l.kind === 'product');
  const nbGamme = lignesGamme.reduce((n, l) => n + l.qty, 0);
  const totalGammeXof = Math.round(lignesGamme.reduce((n, l) => n + l.netXof, 0));
  /* « Suivant » fait défiler jusqu'au bloc d'après, sans rien replier. */
  const vaAuBloc = (ancre: string) => {
    const sansMouvement = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(ancre)?.scrollIntoView({ behavior: sansMouvement ? 'auto' : 'smooth', block: 'start' });
  };
  /* UNE VENTE OUVERTE DEPUIS SON RENDEZ-VOUS (?rdv=, ou le rituel choisi) :
     ses prestations sont au ticket, la Gamme vient ensuite. Une fois. */
  const gammeMontreePour = useRef('');
  useEffect(() => {
    if (!apptToSettle || gammeMontreePour.current === apptToSettle) return;
    gammeMontreePour.current = apptToSettle;
    const t = window.setTimeout(() => vaAuBloc('caisse-la-gamme'), 160);
    return () => window.clearTimeout(t);
  }, [apptToSettle]);
  const soinsDispo: SoinOffert[] = soinsEnAttente(posClient?.soinsOfferts);
  /** OFFRIR LE SOIN : sa prestation (ou, s'il n'en nomme pas, la première
      prestation du ticket) passe à 100 %. Absente du ticket, elle s'y ajoute. */
  const cleDuSoin = (soin: SoinOffert) => (soin.serviceId && flat[`s:${soin.serviceId}`] && !ligneSansRemise(`s:${soin.serviceId}`)
    ? `s:${soin.serviceId}`
    : lines.find((l) => l.kind === 'service' && !l.sansRemise)?.key);
  /** LA REMISE DE L'AMBASSADRICE (28 septembre 2026) : sur le produit choisi,
      ou sur le premier produit du ticket. Jamais sur une prestation. */
  const cleDeLaRemise = (soin: SoinOffert) => (soin.produitId && flat[`p:${soin.produitId}`]
    ? `p:${soin.produitId}`
    : lines.find((l) => l.kind === 'product')?.key);
  const offreLeSoin = (soin: SoinOffert, genre: 'soin' | 'remise' = 'soin') => {
    const cle = genre === 'soin' ? cleDuSoin(soin) : cleDeLaRemise(soin);
    if (!cle) return;
    const disc = genre === 'soin' ? 100 : Math.max(1, Math.min(50, Math.round(soin.pct ?? 20)));
    setCart((c) => ({ ...c, [cle]: { ...c[cle], qty: Math.max(1, c[cle]?.qty ?? 0), disc } }));
    setSoinPose({ id: soin.id, cle, disc, genre });
  };
  const retireLeSoin = () => {
    if (!soinPose) return;
    const cle = soinPose.cle;
    setCart((c) => (c[cle] ? { ...c, [cle]: { ...c[cle], disc: 0 } } : c));
    setSoinPose(null);
  };
  /* CHANGER DE CLIENTE REPART D'UN TICKET À ELLE — 10 octobre 2026, revue.
     Le rendez-vous à solder et la ligne offerte de la précédente restaient :
     le rituel de A recevait l'argent d'une pièce au nom de B, et B ne payait
     pas le soin de A, qui restait à resservir. On retire d'abord ce que le
     rituel avait posé et le soin offert, puis on change de tête.
     L'AVOIR TAPÉ AUSSI (reprise de la relecture) : la somme tapée pour A
     se posait aussitôt sur le compte de B, et l'avoir de B partait à
     l'encaissement sans que personne l'ait demandé. */
  /* ══ LE PAIEMENT, SIX TUILES — 3 décembre 2026 (Portes du paiement, P6) ══
     La tuile du moyen choisi (jamais « Avoir » : l'avoir se prend à part,
     comme une part, M12), le cadre de l'avoir, Tap & Go sous Autres, et
     « Offrir les frais » du terminal (la direction seule, M10). Le moyen
     écrit reste `pay` : les règles d'argent de `checkout` lisent lui. */
  const [tuileVue, setTuileVue] = useState<TuileVue | null>(null);
  const [avoirOuvert, setAvoirOuvert] = useState(false);
  const [tapGoChoisi, setTapGoChoisi] = useState(false);
  const [sansFraisTerminal, setSansFraisTerminal] = useState(false);
  /* « Offrir les frais » sous Payer par MTN (Portes du paiement, VS) : la direction seule. */
  const [sansFraisMtn, setSansFraisMtn] = useState(false);
  /* La capture d'un autre jour, pour qui n'est pas la direction (D8). */
  const [avisDeLaDate, setAvisDeLaDate] = useState<string | null>(null);
  const autresDeLaVente = autresDuComptoir(methods, { estDirection, mndOn, tapGoOuvert: mndOn && tapGoOuvert(reglagesMnd) });
  /* SON MOYEN HABITUEL (arbitrage 2), parmi ceux que la vente OFFRE : jamais
     « Lien WhatsApp » ni un moyen retiré (P6). */
  const moyensDeLaCaisse = [
    ...(['especes', 'cheque', 'momo', 'momoPrive', 'kkiapay', 'carte', 'carteKkiapay'] as const).map((t) => methodeDeLaTuile(t, methods)),
    ...autresDeLaVente.filter((a) => !a.panneau).map((a) => a.methode),
  ];
  const habituel = moyenHabituel(invoices, clientId, moyensDeLaCaisse);
  const tuileHabituelle = habituel ? tuileDuMoyenEcrit(habituel) : null;
  useEffect(() => {
    if (payTouche.current) return;
    /* « Elle l'a déjà envoyé » n'est jamais choisi d'office (1.2) : son
       habitude ouvre « Mobile money », la caissière touche le moyen. */
    if (!habituel || tuileHabituelle === 'mobile') { setPay(''); setTuileVue(tuileHabituelle === 'mobile' ? 'mobile' : null); return; }
    setPay(habituel);
    setTuileVue(tuileHabituelle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, habituel]);
  useEffect(() => { setDonneStr(''); }, [pay]);
  /* « À ENCAISSER MAINTENANT » (arbitrage 1 du 24 octobre) EST DEVENU LA
     JOURNÉE (1er décembre 2026) : la page d'ouverture de la Caisse, une ligne
     par cliente du jour (`caisse/LaJournee`, `lignesDeLaJournee`). */
  /* LA CASE UNIQUE : une cliente, une prestation, un produit ou une formation. */
  const trouves = useMemo(() => {
    const q = recherche.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (q.length < 2) return { clientes: [], articles: [] };
    const plat = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const chiffres = q.replace(/\D/g, '');
    return {
      clientes: branchClients.filter((c) => plat(c.name).includes(q) || (chiffres.length >= 3 && c.phone.replace(/\D/g, '').includes(chiffres))).slice(0, 5),
      /* On trouve aussi par les mots en clair : « poux » mène au Rituel Sówà™. */
      articles: Object.entries(flat).filter(([k, it]) => plat(`${it.n} ${clairDe(k)}`).includes(q)).slice(0, 8),
    };
  }, [recherche, branchClients, flat]);
  const prendsLeRendezVous = (id: string, cliente: string) => {
    changeDeCliente(cliente);
    setChangeCliente(false);
    setRituelAPrendre(id);
    setTempsOuvert('ticket');
  };
  useEffect(() => {
    if (!rituelAPrendre) return;
    const a = carnet.find((x) => x.id === rituelAPrendre);
    if (!a || a.clientId !== clientId) return;
    choisirRituel(rituelAPrendre);
    setRituelAPrendre('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rituelAPrendre, clientId, flat]);
  const ticketSuivant = () => {
    /* Une réponse encore en route ne vaut plus pour cette vente. */
    generation.current += 1;
    setReussite(null);
    changeDeCliente('');
    setChangeCliente(false);
    payTouche.current = false;
    setPay('');
    setTuileVue(null);
    setAvoirOuvert(false);
    setTapGoChoisi(false);
    setSansFraisTerminal(false);
    setSansFraisMtn(false);
    setAvisDeLaDate(null);
    setAvisDeLaReprise(null);
    setAvisDeLaPieceNee(null);
    setPlaceOtee(null);
    setHeureDArrivee(null);
    /* Les moyens du serveur (V2) : rien ne reste de la vente d'avant. */
    setOptionServeur(null);
    setPieceEmise(null);
    setDemandeEnVol(false);
    setAvisDuServeur(null);
    setDonneStr('');
    setRecuHint(null);
    setWaHint(null);
    setTempsOuvert('ticket');
    /* Après « Encaissé », on revient à la journée : la ligne passe à
       « Réglé », les trois chiffres bougent (1er décembre 2026). */
    setVue('jour');
    /* Le rendez-vous d'essai nommé par l'adresse quitte le carnet de la vente avec elle (constat 7). */
    setRdvNomme('');
  };
  /** QUITTER UNE VENTE SANS L'ENCAISSER : le ticket repart vide, comme après
      un encaissement, pour que la vente suivante ne porte rien de celle-ci
      (ni une ligne posée à la main, ni une remise, ni un pourboire). */
  const quitteLaVente = () => {
    /* Une référence MTN réservée pour un versement jamais écrit redevient libre. */
    for (const id of reservees.current) void libereLaReference(id);
    reservees.current.clear();
    /* Celle d'un crédit aussi (vague C) : le serveur ne la rend que si le
       crédit n'est pas écrit ; une écriture en vol garde la sienne (M1). */
    for (const [id, f] of reserveesDuCredit.current) if (!enVol.current.has(id)) void libereLaReferenceDuCredit(f, id);
    reserveesDuCredit.current.clear();
    setCaptureLue(null);
    idDeLaPart.current = '';
    setIdDuReste(`ip-${uid()}`);
    setRefDeLaCapture('');
    setRefusMtn(null);
    setMessageMtn(null);
    /* UNE PIÈCE ÉMISE POUR LE SERVEUR (V2) reste « à régler » sous son
       identifiant : la vente suivante en réserve un autre, et la vente
       rouverte sur ce rendez-vous REPREND sa pièce (V3), jamais une jumelle. */
    if (pieceEmise) setTicketId(`inv-${uid()}`);
    ticketSuivant();
    setCart({});
    setTraceCaisse({});
    setDateVente(todayIso());
    setApptToSettle('');
    setRepasDuRdv('');
    setGlobalDisc(0);
    setGlobalDiscXof(0);
    setRemiseGamme(0);
    setCodeTape('');
    setAvoirStr('0');
    setPourboireStr('0');
    setParts([]);
    setPartStr('');
    setRecherche('');
    setCatalogueOuvert(false);
    /* Le reste d'une facture (V4) : la vente suivante ne la porte plus. */
    setResteDePieceId('');
    setAvoirDOffice(false);
    /* Une échéance, une carte, un avoir (V5) : la vente suivante repart sans eux ; l'identifiant réservé se perd avec la vente. */
    setGenreV5(null);
    setMontantV5Str('');
    setIdDuGeste('');
    setVeilleDeLaFormule(null);
    setAvisV5(null);
    setRefusDuServeur(false);
    setPremierEssaiV5(null);
    /* La capture et les espèces d'un TPE (V6) ne valent que pour cette vente : quittée, rien ne se marque. */
    setVoyage(null);
  };
  /** Une ligne de la journée ou des restes dus ouvre SA vente, déjà remplie. */
  const ouvreLeRendezVous = (rdvId: string, cliente: string) => {
    quitteLaVente();
    prendsLeRendezVous(rdvId, cliente);
    setVue('vente');
  };
  /** LE REPAS D'UN RENDEZ-VOUS, SEUL (21 décembre 2026) : ses lignes encore à
      régler, au prix annoncé. Choisir ensuite un rituel les retire, comme les
      lignes d'un autre rituel : elles reviennent avec le sien. */
  const ouvreLeRepas = (rdvId: string, cliente: string) => {
    quitteLaVente();
    changeDeCliente(cliente);
    setChangeCliente(false);
    const a = allAppts.find((x) => x.id === rdvId);
    const lignes = lignesDeRepas(a?.gamme, reglagesRepas.menu).toutes.filter((l) => !l.regleeAt);
    setCart(Object.fromEntries(lignes.map((l) => [`p:${l.id}`, { qty: l.qty, disc: 0, unitXof: ligneNetteXof(l) / l.qty }])));
    posesParRituel.current = lignes.map((l) => `p:${l.id}`);
    setRepasDuRdv(rdvId);
    setVue('vente');
  };
  /** LE RESTE D'UNE FACTURE (V4) : la vente au nom de la cliente soignée
      (`forClientId`, sinon la payeuse), verrouillée sur la pièce ; « Solder
      par l'avoir » la prend sur la tuile Avoir. */
  const ouvreLeReste = (pieceId: string, cliente: string, parLAvoir: boolean) => {
    quitteLaVente();
    changeDeCliente(cliente);
    setChangeCliente(false);
    setResteDePieceId(pieceId);
    setAvoirDOffice(parLAvoir);
    setVue('vente');
  };
  /** UNE ÉCHÉANCE DE FORMULE (V5) : la vente au nom de la cliente du contrat,
      verrouillée sur une ligne ; le montant proposé est celui d'`openPay`
      (le relevé du juge unique) ; l'identifiant `pay-…` est réservé ICI ; la
      pièce du contrat, si elle existe, arme la garde L15 (ses versements
      connus). */
  const ouvreLEcheance = (subId: string, cliente: string) => {
    quitteLaVente();
    changeDeCliente(cliente);
    setChangeCliente(false);
    const sub = subs.find((s) => s.id === subId);
    const plan = sub ? plans.find((p) => p.id === sub.planId) : undefined;
    const releve = sub ? releveDuContrat(sub, plan, allAppts, { subs, plans, invoices }) : undefined;
    const propose = sub ? montantProposeDeLEcheance(releve?.argent, prixVenduXof(sub, plan, sub.cycle ?? 'mensuel'), releve?.mode ?? 'cycle') : 0;
    setGenreV5({ genre: 'echeance', subId });
    setMontantV5Str(propose > 0 ? String(propose) : '');
    setIdDuGeste(`pay-${uid()}`);
    /* La garde L15 (constat 6) : les versements connus du CONTRAT et de sa pièce. */
    const piece = sub?.invoiceId ? invoices.find((i) => i.id === sub.invoiceId) : undefined;
    setVeilleDeLaFormule(sub ? {
      pieceId: sub.invoiceId ?? null, pieceConnue: !!piece,
      connus: new Set([...(sub.payments ?? []).map((v) => v.id), ...(piece ? invoiceReglements(piece).map((v) => v.id) : [])]),
    } : null);
    setVue('vente');
  };
  /** UNE CARTE CADEAU (V5) : une carte « à régler » du registre, ou une carte
      neuve (ses mots lus dans l'état de la navigation) qui naît à
      l'encaissement. L'identifiant de la carte neuve est réservé ICI : son
      crédit en dérive (`idDuCredit`), et un rejeu ne vend pas deux cartes. */
  const ouvreLaCarte = (carteId: string | null, cliente: string, neuve: CarteNeuveDite | null) => {
    quitteLaVente();
    changeDeCliente(cliente);
    setChangeCliente(false);
    const carte = carteId ? cartes.find((c) => c.id === carteId) : undefined;
    setGenreV5({ genre: 'carte', carteId, neuve });
    setMontantV5Str(carte?.montantXof ? String(carte.montantXof) : '');
    /* LA CARTE NEUVE, SOUS UN PORTEUR STABLE (M2, contre-relecture de la
       vague C) : son identifiant se garde sur le poste, pour cette cliente,
       tant qu'elle n'est pas vendue (vingt-quatre heures) ; rouverte après
       un rechargement, elle reprend le même, et sa référence réservée avec. */
    let id = carteId;
    if (!id) {
      const cle = `mnd_carte_neuve::${branch.id}::${cliente || 'sans-fiche'}`;
      let garde: unknown = null;
      try { garde = JSON.parse(localStorage.getItem(cle) ?? 'null'); } catch { garde = null; }
      const c = idDeLaCarteNeuve(garde, { maintenantMs: Date.now(), existe: (x) => cartesCadeauxStore.get().some((k) => k.id === x), neuf: nouvelIdDeCarte });
      try { localStorage.setItem(cle, JSON.stringify(c.garde)); } catch { /* sans stockage : un identifiant neuf, comme avant */ }
      cleDeLaCarteNeuve.current = cle;
      id = c.id;
    } else cleDeLaCarteNeuve.current = '';
    setIdDuGeste(id);
    setVeilleDeLaFormule(null);
    setVue('vente');
  };
  /** UN AVOIR À VERSER (V5) : sur le compte de la cliente (le compte famille,
      si elle en a un), ou sur la Cagnotte du Foyer (le montant proposé :
      la règle de Comptes). L'identifiant du dépôt est réservé ICI. */
  const ouvreLAvoir = (cliente: string, cagnotteId?: string, foyerId?: string) => {
    quitteLaVente();
    changeDeCliente(cliente);
    setChangeCliente(false);
    const cagnotte = cagnotteId ? cagnottes.find((c) => c.id === cagnotteId) : undefined;
    const propose = cagnotte ? montantProposeDeLaCagnotte(cagnotte, etatDeLaCagnotte(cagnotte, creditMovementsStore.get()).resteXof) : 0;
    /* Le foyer visé par Comptes voyage avec la vente (constat 9). */
    setGenreV5({ genre: 'verser-avoir', ...(cagnotteId ? { cagnotteId } : {}), ...(foyerId ? { foyerId } : {}) });
    setMontantV5Str(propose > 0 ? String(propose) : '');
    setIdDuGeste(`cm-${uid()}`);
    setVeilleDeLaFormule(null);
    setVue('vente');
  };
  const changeDeCliente = (id: string) => {
    if (id !== clientId) {
      choisirRituel('');
      retireLeSoin();
      setAvoirStr('0');
    }
    setClientId(id);
    if (id !== clientId) setRepasDuRdv('');
  };

  /* ══ LA CAISSE S'OUVRE SUR UNE VENTE — les Portes du paiement, P2 ══════
     2 décembre 2026 (page 5Pxy947f…, « construis »). « Encaisser », d'où
     qu'il vienne, ouvre la vente de la cliente, déjà remplie :
     `/caisse?rdv=`, `/caisse?client=`, `/caisse?facture=` (P7). La règle
     vit dans `caisse/adresse-de-la-caisse-pur` ; ici, on l'applique.
     L'écran de départ passe `{ retour }` : « Retour » y ramène, après
     « Encaissé » comme après avoir quitté la vente. Un refus se dit en
     tête de la journée ; une donnée encore en route (`attendre`) garde
     l'adresse, et la vente s'ouvre seule quand elle arrive. */
  const lieu = useLocation();
  const [adresse, setAdresse] = useSearchParams();
  const [retour, setRetour] = useState<string | null>(() => retourDe(lieu.state));
  useEffect(() => {
    const r = retourDe(lieu.state);
    if (r) setRetour(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lieu.key]);
  const [refusDeLAdresse, setRefusDeLAdresse] = useState<Extract<DecisionDeLAdresse, { geste: 'refus' }> | null>(null);
  /* ══ LA FENÊTRE EST RETIRÉE — 15 décembre 2026 (Portes, V7, D5) ══
     De V3 à V6, la Caisse ouvrait encore la fenêtre « Encaisser le rituel »
     pour un rituel offert, un forfait qui a bougé, « La Gamme réglée par » un
     autre moyen. La vente les fait elle-même (`ce-que-savait-la-fenetre-pur`) :
     au Trône, une seule fenêtre encaisse. Un rituel réglé s'y ouvre pour sa
     Gamme ou son pourboire ; une collecte MTN à rapprocher y voyage avec son
     rendez-vous (la direction seule). */
  const rdvDemande = adresse.get('rdv');
  const clienteDemandee = adresse.get('client');
  const pieceDemandee = adresse.get('facture');
  /* `&moyen=avoir` (V4) : « Solder par l'avoir » ouvre la vente sur la tuile Avoir. */
  const moyenDemande = adresse.get('moyen');
  /* Une échéance, une carte, un avoir à verser (V5). */
  const formuleDemandee = adresse.get('formule');
  const carteDemandee = adresse.get('carte');
  const avoirDemande = adresse.get('avoir');
  const cagnotteDemandee = adresse.get('cagnotte');
  /* Le foyer visé par Comptes (contre-relecture du 15 décembre 2026, constat 9). */
  const foyerDemande = adresse.get('foyer');
  /* Le repas d'un rendez-vous, payé seul (21 décembre 2026). */
  const repasDemande = adresse.get('repas');
  /* LA CAPTURE LUE ET LES ESPÈCES D'UN TPE DE POCHE (V6) : elles voyagent avec
     le rendez-vous (`adresseDeLaVente`). La capture se relit dans son document
     synchronisé ; la déclaration d'espèces au serveur, et seulement quand
     l'adresse la demande (la table ne se lit que par la direction). */
  const captureDemandee = adresse.get('capture');
  const especesDemandees = adresse.get('especes');
  const [captures] = useCapturesLues();
  const lesEspeces = useLesEspeces(especesDemandees ? branch.id : '');
  const lesTpe = useLesTpe(especesDemandees ? branch.id : '');
  /* LA COLLECTE MTN À RAPPROCHER (V7) : elle voyage avec son rendez-vous
     (`&collecte=<référence>`), lue au serveur par la direction seule. */
  const collecteDemandee = adresse.get('collecte');
  const laCollecte = useLaCollecteARapprocher(collecteDemandee && estDirection ? collecteDemandee : '');
  /* La direction ne compte, pour l'adresse, que lorsqu'une collecte est
     demandée : son chargement ne relance pas l'adresse d'un simple rendez-vous.
     Tant que le rôle n'est pas su : `null`, l'adresse attend au lieu de
     refuser et de s'effacer (contre-relecture V7, A6). */
  const directionPourLaCollecte: boolean | null = collecteDemandee ? (roleSu ? estDirection : null) : false;
  /* Le retour est déjà tenu ici : l'adresse s'efface sans lui, pour qu'un
     « Revenir à la caisse » choisi ne le voie pas renaître. */
  const oublieLAdresse = () => setAdresse(new URLSearchParams(), { replace: true });
  useEffect(() => {
    /* Sans adresse : rien à faire (un refus déjà dit reste à l'écran jusqu'à
       ce qu'on le ferme). */
    if (!rdvDemande && !clienteDemandee && !pieceDemandee && !formuleDemandee && !carteDemandee && !avoirDemande && !repasDemande) return;
    const d = lisLAdresse({ rdv: rdvDemande, client: clienteDemandee, facture: pieceDemandee, moyen: moyenDemande, formule: formuleDemandee, carte: carteDemandee, avoir: avoirDemande, cagnotte: cagnotteDemandee, foyer: foyerDemande, repas: repasDemande, capture: captureDemandee, especes: especesDemandees, collecte: collecteDemandee }, {
      brancheId: branch.id,
      nomDeLaMaison: (b) => branches.find((x) => x.id === b)?.name,
      rdv: (id) => allAppts.find((a) => a.id === id),
      cliente: (id) => clients.find((c) => c.id === id),
      piece: (id) => invoices.find((i) => i.id === id),
      pieceDuRdv: (a) => pieceDuRendezVous(a as Appointment, invoices),
      /* Une pièce liée à un rendez-vous prend le chemin de la reprise (V4 → V3). */
      rdvDeLaPiece: (p) => allAppts.find((a) => estLieALaPiece(a, p as Invoice)),
      resteDeLaPiece: (p) => invoiceResteXof(p as Invoice),
      duDuRdv: (a) => apptDueXof(a as Appointment, svcById),
      duDuRepas: (a) => (reglagesRepas.menu.length === 0 ? null : lignesDeRepas((a as Appointment).gamme, reglagesRepas.menu).toutes.reduce((n, l) => n + (l.regleeAt ? 0 : ligneNetteXof(l)), 0)),
      /* V5 : le contrat d'une formule, une carte cadeau, une Cagnotte du Foyer. */
      formule: (id) => subs.find((s) => s.id === id),
      carte: (id) => cartes.find((c) => c.id === id),
      cagnotte: (id) => cagnottes.find((c) => c.id === id),
      /* V6 : la capture lue ; la déclaration d'espèces (`null` tant qu'elle n'est pas lue), sa note dite comme la fenêtre la disait. */
      capture: (id) => captures[id],
      especes: (id) => {
        if (!lesEspeces.lu || !lesTpe.lu) return null;
        const e = lesEspeces.lignes.find((x) => x.id === id);
        if (!e) return undefined;
        const appareil = lesTpe.lignes.find((t) => t.membre_id === e.membre_id)?.appareil_nom;
        return {
          id: e.id, rdvId: e.rdv_id, statut: e.statut, montantXof: Number(e.montant_xof) || 0, note: noteDesEspecesRemises(e, { appareil, argent: (n) => fmtMoney(n, currency) }),
          /* Une pièce porte déjà sa part (constat 3) : jamais une seconde. */
          dejaPosee: invoices.some((i) => (i.payments ?? []).some((x) => x.id === partDesEspeces(e.id))),
        };
      },
      /* V7 : la collecte MTN (`null` tant qu'elle se lit) ; une pièce du poste qui porte déjà son versement `mtn-<référence>`. */
      collecte: (ref) => {
        if (!laCollecte.lu) return null;
        if (!laCollecte.ligne) return undefined;
        const posee = invoices.find((i) => (i.payments ?? []).some((x) => x.id === idDeLaCollecte(ref)));
        return { ...laCollecte.ligne, ...(posee ? { pieceDejaPosee: posee.id } : {}) };
      },
      estDirection: directionPourLaCollecte,
    });
    if (d.geste === 'refus') {
      setRefusDeLAdresse(d);
      setVue('jour');
      /* Une donnée encore en route : l'adresse reste, la vente s'ouvrira
         quand elle arrivera. Un vrai refus : l'adresse s'efface. */
      if (!d.attendre) oublieLAdresse();
      return;
    }
    setRefusDeLAdresse(null);
    oublieLAdresse();
    /* Le rituel qui a déjà sa pièce (V3) : la vente la reprend (`pieceReprise`) ;
       réglé (V7), pour sa Gamme ou son pourboire seulement. Plus aucun rituel ne
       quitte la vente pour la fenêtre (retirée, V7). */
    if (d.geste === 'vente-du-rdv') ouvreLeRendezVous(d.rdvId, d.clientId);
    else if (d.geste === 'vente-pour') { quitteLaVente(); changeDeCliente(d.clientId); setVue('vente'); }
    else if (d.geste === 'vente-du-repas') ouvreLeRepas(d.rdvId, d.clientId);
    /* Le reste d'une facture sans rendez-vous (V4) : la vente verrouillée sur sa pièce. */
    else if (d.geste === 'reste-de-la-piece') ouvreLeReste(d.pieceId, d.clientId, d.tuile === 'avoir');
    /* Une échéance, une carte, un avoir à verser (V5) : la vente verrouillée sur une ligne, l'écrivain d'aujourd'hui. */
    else if (d.geste === 'echeance') ouvreLEcheance(d.subId, d.clientId);
    else if (d.geste === 'carte') ouvreLaCarte(d.carteId, d.clientId, d.carteId ? null : carteDe(lieu.state));
    else if (d.geste === 'verser-avoir') ouvreLAvoir(d.clientId, d.cagnotteId, d.foyerId);
    /* CE QUI VOYAGE AVEC LE RENDEZ-VOUS (V6 ; la collecte MTN, V7) : posé une fois la vente ouverte. */
    if (d.geste === 'vente-du-rdv') setRdvNomme(d.rdvId);
    if (d.geste === 'vente-du-rdv' && (d.capture || d.especes || d.collecte)) {
      setVoyage({ rdvId: d.rdvId, ...(d.capture ? { capture: d.capture } : {}), ...(d.especes ? { especes: d.especes } : {}), ...(d.collecte ? { collecte: d.collecte } : {}), pose: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rdvDemande, clienteDemandee, pieceDemandee, moyenDemande, formuleDemandee, carteDemandee, avoirDemande, cagnotteDemandee, foyerDemande, repasDemande, reglagesRepas.menu.length, captureDemandee, especesDemandees, collecteDemandee, captures, lesEspeces.lu, lesEspeces.lignes, lesTpe.lu, lesTpe.lignes, laCollecte.lu, laCollecte.ligne, directionPourLaCollecte, allAppts, clients, invoices, subs, cartes, cagnottes, branch.id]);
  /** UNE LIGNE DE LA JOURNÉE OU DES RESTES passe par la même règle que
      l'adresse : la vente du rituel, ou la fenêtre de sa pièce. */
  const encaisseLeRdv = (rdvId: string) => setAdresse(new URLSearchParams({ rdv: rdvId }), { replace: true });
  /** « Encaisser le reste » d'une facture, depuis les restes dus (V4) : la même règle que l'adresse. */
  const encaisseLaPiece = (pieceId: string) => setAdresse(new URLSearchParams({ facture: pieceId }), { replace: true });
  /** Rouvrir la vente par la même règle : le rendez-vous, sinon la facture (V4). */
  const rouvreLaVente = () => {
    const rdv = apptToSettle;
    const piece = resteDePieceId;
    const g = genreV5;
    const cliente = clientId;
    quitteLaVente();
    if (rdv) encaisseLeRdv(rdv);
    else if (piece) encaisseLaPiece(piece);
    /* Un genre de V5 : la même adresse, relue (une carte neuve garde ses mots dans l'état de la navigation). */
    else if (g?.genre === 'echeance') setAdresse(new URLSearchParams({ formule: g.subId }), { replace: true });
    else if (g?.genre === 'carte') setAdresse(new URLSearchParams({ carte: g.carteId ?? 'neuve', ...(cliente ? { client: cliente } : {}) }), { replace: true, state: g.neuve ? { retour, carte: g.neuve } : { retour } });
    else if (g?.genre === 'verser-avoir') setAdresse(new URLSearchParams({ avoir: cliente, ...(g.cagnotteId ? { cagnotte: g.cagnotteId } : {}), ...(g.foyerId ? { foyer: g.foyerId } : {}) }), { replace: true });
  };
  /** Revenir à l'écran de départ, une fois : le retour se consomme. */
  const rentre = () => {
    const r = retour;
    setRetour(null);
    if (r) navigate(r);
  };
  const posAccount: CreditHolder | null = posClient ? holderOf(posClient, families) : null;
  /* Le compte crédité par un avoir (constat 9) : le compte famille, nommé, tel
     que `holderOf` le lit ; un foyer absent du poste : son compte à elle. */
  const compteCrediteV5 = genreV5?.genre === 'verser-avoir' && posAccount?.type === 'family'
    ? (families.find((f) => f.id === posAccount.id)?.name || 'famille') : undefined;
  const posAvoirBal = posAccount ? creditBalanceOf(credits, posAccount) : 0;
  /* LES PARTS DÉJÀ REÇUES (plusieurs moyens sur un ticket) : le moyen choisi
     ne règle plus que le reste. */
  const partsXof = parts.reduce((n, x) => n + x.montantXof, 0);
  /* L'AVOIR, AU PLUS LE RESTE APRÈS LES PARTS (contre-relecture du
     3 décembre 2026) : pris après une part, il ne surpaie plus la pièce et
     ne retire plus du compte ce que la part a déjà réglé. */
  const avoirDeLaVente = lAvoirDeLaVente({ soldeXof: posAvoirBal, aPayerXof, partsXof, saisieStr: avoirStr });
  /* Une échéance, une carte, un avoir à verser (V5) : jamais réglés par l'avoir du compte. */
  const posAvoir = estUnGenreDeV5(genre) ? 0 : avoirDeLaVente.prisXof;
  /* Le net a baissé après des parts posées : elles le dépassent, on n'encaisse pas. */
  const partsDebordent = avoirDeLaVente.debordeXof > 0;
  /* Le payeur du compte (le parent payeur d'un foyer) : c'est lui que l'avoir nomme. */
  const payeurDuCompteId = posClient ? payerClientIdOf(posClient, families) : '';
  const payeurDuCompte = branchClients.find((c) => c.id === payeurDuCompteId);
  /* QUI PAIE LA PIÈCE (V7) : un rituel OFFERT se facture à celle qui l'offre
     (`offertPar`, la règle de la fenêtre), la soignée en mention ; sinon le
     payeur du compte. Le reçu, le lien Régler et le plafond de crédit vont à elle. */
  const posPayerId = rituelChoisi?.offertPar ? payeuseDuRituel({ offertPar: rituelChoisi.offertPar, payeurDuCompte: payeurDuCompteId, cliente: posClient?.id }) : payeurDuCompteId;
  const posPayer = branchClients.find((c) => c.id === posPayerId) ?? (rituelChoisi?.offertPar ? clients.find((c) => c.id === posPayerId) : undefined);
  /* PAS DE PAPIER PAR WHATSAPP (4 novembre 2026, « trop de messages ») : la
     case du reçu suit la fiche ; une fiche qui le refuse la décoche et la grise.
     V7 : la fiche de CELLE QUI REÇOIT le reçu, la payeuse quand elle a un
     numéro (`destinataireDuRecu`), comme l'envoi lui-même. */
  const sansPapierPos = destinataireDuRecu(posPayer && posPayer.id !== posClient?.id ? posPayer : undefined, posClient)?.sansPapiersWa === true;
  useEffect(() => { setEnvoyerRecu(!sansPapierPos); }, [clientId, sansPapierPos]);
  const posCashDue = Math.max(0, aPayerXof - posAvoir);
  /* Le montant en devise se DÉDUIT du COMPTANT dû (net − avoir) : c'est le XOF
     qui fait foi, jamais l'inverse — et la part réglée par avoir ne traverse
     pas le comptoir, elle n'a pas à être convertie en billets. */
  const resteApresParts = resteDuTicket(posCashDue, parts);
  /* UN POURBOIRE PAR RITUEL — 23 octobre 2026, la règle de la fenêtre
     (shared/pourboire-du-rituel), dans la vente depuis le 3 décembre (V3) :
     un rituel qui en porte un ne s'en voit plus proposer. */
  /* Le reste d'une facture (V4) : un pourboire déjà sur la pièce n'en reçoit pas un second. */
  const pourboireDeja = rituelChoisi ? pourboireDejaRecu(rituelChoisi, invoices)
    : resteDePiece && Math.round(resteDePiece.piece.tipXof ?? 0) > 0 ? { montantXof: Math.round(resteDePiece.piece.tipXof ?? 0), date: resteDePiece.piece.date } : null;
  /* LE MERCI D'UNE COLLECTE MTN RAPPROCHÉE (contre-relecture V7, A5) : déjà
     sur le compte MTN, il s'ajoute au pourboire déjà là, même sur un rituel
     qui en porte un ; tant que sa part est posée. */
  const merciDeLaCollecte = voyage?.collecte && voyage.partMtn && parts.some((x) => x.id === voyage.partMtn)
    ? Math.max(0, Math.round(voyage.collecte.pourboireXof || 0)) : 0;
  /* Un genre de V5 (échéance, carte, avoir) ne porte pas de pourboire : il se partage sur un rituel ou une pièce. */
  const pourboire = !pourboireOffert(genre) ? 0 : pourboireDeja ? merciDeLaCollecte : Math.max(0, Math.round(Number(pourboireStr) || 0));
  /* Le ticket ne porte rien, mais le rituel figé (ou la facture, V4 ; ou le
     genre de V5) doit encore : la vente a de quoi encaisser. LE RITUEL RÉGLÉ
     (V7) : un pourboire seul suffit, sur sa pièce, comme dans la fenêtre. */
  const ticketVide = lines.length === 0 && !(rituelFige && (rituelFige.resteXof > 0 || rituelFige.acompteXof > 0)) && !(resteDePiece && resteDePiece.resteXof > 0) && !(genreV5 && montantV5 > 0)
    && !(rituelFige?.piece && pieceSoldee && pourboire > 0);
  /* LA MONNAIE (arbitrage 3) : pour les espèces, ce qu'elle donne contre le
     reste et le pourboire. Elle s'affiche au comptoir, la pièce n'en garde rien. */
  const donne = Math.max(0, Math.round(Number(donneStr) || 0));
  const beneficiaires = team
    .filter((s) => s.branchId === branch.id)
    .map((s) => ({ id: s.id, part: s.partPourboire ?? PART_POURBOIRE_DEFAUT }));
  /* Le merci de la collecte est déjà reçu par MTN : il ne se demande pas en billets (A5). */
  const duEnEspeces = resteApresParts + (pourboire > 0 && beneficiaires.length ? Math.max(0, pourboire - merciDeLaCollecte) : 0);
  /* CE QUE LE MERCI LAISSE SANS DESTINATION (A5) : un champ vidé, ou aucune
     équipe pour le partager ; la vente le dit, comme l'excédent. */
  const merciNonPose = merciDeLaCollecte > 0 ? merciDeLaCollecte - (beneficiaires.length ? Math.min(pourboire, merciDeLaCollecte) : 0) : 0;
  /* LE POURBOIRE SEUL D'UNE PIÈCE SOLDÉE (A2) : il entre dans la caisse du
     moyen choisi, comme toute part ; sans moyen, il ne s'encaisse pas. */
  const pourboireSansMoyen = !!rituelFige?.piece && pieceSoldee && pourboire > merciDeLaCollecte && beneficiaires.length > 0
    && resteApresParts === 0 && parts.length === 0 && (!pay || pay === MND);
  const monnaie = renduDeMonnaie(duEnEspeces, donne);
  const enEspeces = pay === 'Espèces' && !fxOnEff;
  /* Elle donne moins que le dû : on n'encaisse pas tout en espèces, on pose sa part. */
  const especesCourtes = enEspeces && monnaie.manqueXof > 0;
  const fxRateNum = Math.max(0, Number(fxRate) || 0);
  const fxAmount = fxOnEff && fxRateNum > 0 ? Math.round((resteApresParts / fxRateNum) * 100) / 100 : 0;
  const partSaisie = Math.max(0, Math.round(Number(partStr) || 0));
  /* LA TRACE (maquette « Chèque et carte ») : un chèque ou une carte ne
     s'encaisse pas sans elle, ni en part ni pour le reste. */
  /** L'option que le moyen écrit porte (le compte MTN se lit sur le moyen). */
  /* Un moyen du serveur touché (V2) : il n'écrit aucun moyen (`pay` reste
     vide, rien ne s'encaisse d'un bouton), l'option le porte. */
  const optionDuPay: OptionDuChoix | null = optionServeur ?? optionDuMoyenDeLaVente(pay, { tapGo: tapGoChoisi });
  /* « Elle l'a déjà envoyé » (P6) : la famille « momo » se tire de l'OPTION
     touchée (l'un ou l'autre compte MTN de la Maison), jamais du texte du
     moyen, et quelle que soit SA liste des Paramètres (contre-relecture du
     3 décembre 2026). « KkiaPay, déjà reçu » (le QR Chap Chap du comptoir)
     garde SA trace KkiaPay : son paiement reçu, ou sa référence (1.3). */
  const famPay = familleDeLaVente(pay, optionDuPay, methods);
  /* LA TRACE JUGÉE AVEC LE MONTANT QU'ELLE PORTE (la fenêtre le faisait, Portes
     V7) : un paiement KkiaPay reçu plus petit que la part, ou que le reste,
     ne la couvre pas (`kkiapayCouvre`). La part tapée, sinon le reste. */
  /* UN CRÉDIT (une échéance, une carte, un avoir : vague C) exige la référence
     de son MTN noté : le mot seul ne suffit pas, rien ne la pointerait. */
  const fournisseurDuCredit: Fournisseur | null = genreV5 ? fournisseurDe(famPay) : null;
  const traceDuMoyenOk = !famPay || (traceSuffit(famPay, traceCaisse, partSaisie > 0 && partSaisie < resteApresParts ? partSaisie : resteApresParts)
    && (!fournisseurDuCredit || laReferenceDuCreditSuffit(fournisseurDuCredit, traceCaisse)));
  /* UN MOYEN QUE LE GENRE REFUSE (V5) : « Elle l'a déjà envoyé » ou le
     terminal, venus de son habitude ou d'une capture ; la raison se dit, rien
     ne s'encaisse. La ligne du choix, elle, ne les offre pas. */
  const moyenRefuseV5: string | undefined = genreV5
    ? (moyenRefuseParLeGenre(genre, optionDuPay) ?? (!deviseOfferte(genre) && fxOnEff ? 'La devise étrangère ne se porte ni sur une échéance de formule ni sur une carte cadeau : réglez en francs.' : undefined)
      /* Le second essai après un refus du serveur : le même montant, le même moyen (constat 2). */
      ?? essaiQuiDiffere(premierEssaiV5, { montantXof: montantV5, moyen: pay })
      /* L'avoir versé depuis un foyer : sur CE compte famille (constat 9). */
      ?? (genreV5.genre === 'verser-avoir' ? foyerRefuse(genreV5.foyerId, posAccount) : undefined))
    : undefined;
  const pieceDuPaiement = useMemo(() => pieceDesParts(ticketId, parts), [ticketId, parts]);
  const refsKkiapayDuPaiement = useMemo(() => refsKkiapayDesParts(parts), [parts]);
  /** PROUVER « ELLE L'A DÉJÀ ENVOYÉ » pour ce versement : le pré-contrôle
      (les pièces du poste et les autres parts), puis la référence réservée
      au serveur, ou le mot. Rend la trace à écrire, ou null quand le refus
      est dit (la pièce nommée). `gen` : la génération de la vente quand on a
      touché ; si elle a changé pendant l'attente, rien ne se pose et la
      référence se rend (contre-relecture du 3 décembre 2026). */
  const prouveLeMtnNote = async (b: MomoDeLaTrace | undefined, versementId: string, gen: number): Promise<MomoDeLaTrace | null> => {
    setMessageMtn(null);
    const horsLigne = typeof navigator !== 'undefined' && navigator.onLine === false;
    let issue = avantDeReserver(b, {
      pieces: [pieceDuPaiement, ...invoices], sauf: versementId, horsLigne, nomDe: (p) => nomDeLaPieceQuiPorte(p, ticketId) ?? '',
    });
    if (issue.k === 'reserver' && b) {
      /* Sur la pièce reprise (V3), la référence se réserve pour ELLE : le versement s'y inscrit. */
      const v = await reserveLaReference({ ref: issue.ref, versementId, pieceId: pieceReprise?.id ?? resteDePiece?.piece.id ?? ticketId, lue: issue.lue, branchId: branch.id });
      if (generation.current !== gen) {
        if (peutEtreReservee(v)) void libereLaReference(versementId);
        return null;
      }
      /* Réservée, ou sans réponse à temps (le serveur a pu la réserver) : elle se rendra si la vente est abandonnée. */
      if (peutEtreReservee(v)) reservees.current.add(versementId);
      issue = apresLaReservation(b, v, (id) => (id ? nomDeLaPieceQuiPorte({ pieceId: id, numero: invoices.find((i) => i.id === id)?.number }, ticketId) : undefined));
    }
    if (issue.k === 'ecrire') return issue.trace;
    if (issue.k === 'refus') {
      if (issue.refusee && b?.ref) setRefusMtn({ ref: b.ref, raison: issue.refusee, message: issue.message });
      else setMessageMtn(issue.message);
    }
    return null;
  };
  /** LA RÉFÉRENCE D'UN CRÉDIT, GARDÉE AU SERVEUR (vague C, 17 décembre 2026) :
      exigée (jamais le mot seul), réservée pour le porteur du crédit (le
      contrat, la carte, le compte crédité) JUSTE AVANT d'écrire. Un refus se
      dit en clair, et nomme ce qui la tient (la facture, une échéance, une
      carte, un avoir). Rend la trace à écrire, ou null : rien ne s'écrit. */
  const prouveLaReferenceDuCredit = async (f: Fournisseur, p: PorteurDuCredit, gen: number): Promise<TraceDuMoyen | null> => {
    setMessageMtn(null);
    const horsLigne = typeof navigator !== 'undefined' && navigator.onLine === false;
    const avant = avantDeReserverLeCredit(f, traceCaisse, { horsLigne });
    if (avant.k === 'refus') { setMessageMtn(avant.message); return null; }
    const v = await reserveLaReferenceDuCredit({ ...p, fournisseur: f, ref: avant.ref, lue: avant.lue, branchId: branch.id });
    if (generation.current !== gen) {
      if (peutEtreReserveeAuCredit(v)) void libereLaReferenceDuCredit(f, p.versementId);
      return null;
    }
    /* Réservée, ou sans réponse à temps (le serveur a pu la réserver) : elle se rendra si la vente est abandonnée. */
    if (peutEtreReserveeAuCredit(v)) reserveesDuCredit.current.set(p.versementId, f);
    const issue = apresLaReservationDuCredit(f, traceCaisse, v, (id) => nomDeLaPieceQuiPorte({ pieceId: id, numero: invoices.find((i) => i.id === id)?.number }, ticketId));
    if (issue.k === 'refus') { setMessageMtn(issue.message); return null; }
    return issue.trace;
  };
  const partPossible = partSaisie > 0 && partSaisie < resteApresParts && !!pay && pay !== MND && !fxOnEff && traceDuMoyenOk;
  /* ══ LA PIÈCE REPRISE, SES GARDES — 3 décembre 2026 (Portes, V3) ══════════
     Les gardes de la fenêtre, dans la vente. */
  /* L'ARGENT QUE LA PIÈCE PORTE ET QUE LE CARNET IGNORE (18 octobre 2026) : on
     ne l'encaisse pas une seconde fois, on l'inscrit au carnet d'un geste. */
  const horsCarnet = rituelFige?.piece && rituelChoisi && rituelFige.resteXof > 0 ? argentHorsDuCarnet(rituelChoisi, rituelFige.piece) : 0;
  const inscrisAuCarnet = () => {
    const piece = rituelFige?.piece;
    if (!piece || !apptToSettle || occupe) return;
    const relu = appointmentsStore.get().find((a) => a.id === apptToSettle);
    const inscrit = relu ? inscritAuCarnet(relu, piece) : null;
    if (!inscrit) return;
    appointmentsStore.set((prev) => prev.map((a) => (a.id === apptToSettle ? (inscritAuCarnet(a, piece)?.rdv ?? a) : a)));
    toast(`${fmtMoney(inscrit.sommeXof, currency)} inscrits au carnet : la facture ${piece.number} et le rendez-vous disent maintenant la même chose.`);
  };
  /* LE PAIEMENT EN PARTIE (la fenêtre, 17 août 2026) : des parts plus petites
     que le reste, et le reste attend ; la pièce reste « envoyée ». Sur le
     rituel figé seulement. La Gamme, elle, se règle comptant : les parts la
     couvrent d'abord (« on n'emporte pas un flacon à crédit »). */
  /* Les seuls produits (relecture du 3 décembre 2026) : une prestation n'est
     jamais de la Gamme, même restée au ticket (`horsGamme` bloque, sauf
     l'argent de FedaPay déjà pris). Sur un rituel figé, le ticket n'a pas de
     remise globale : c'est le net de ses lignes de produit. */
  const gammeDuTicketXof = rituelFige ? Math.round(lines.filter((l) => l.kind === 'product').reduce((n, l) => n + l.netXof, 0)) : 0;
  /* Le reste d'une facture (V4) se paie en partie de même : la pièce reste « envoyée ». */
  const partielPossible = partielOffert(genre) && (!!rituelFige || !!resteDePiece) && (parts.length > 0 || posAvoir > 0) && resteApresParts > 0 && partsXof + posAvoir >= gammeDuTicketXof && !partsDebordent;
  /* LE PLAFOND DE CRÉDIT, AU MOMENT OÙ IL DÉCIDE (26 août) : le dû des AUTRES
     rituels du foyer, plus ce qu'elle laisserait aujourd'hui. La Maison
     avertit, elle ne bloque pas. */
  /* Comme la fenêtre le faisait (contre-relecture V7, 15 décembre 2026) : la
     fiche de CELLE QUI PAIE (l'offreuse d'un rituel offert, le parent payeur),
     cherchée dans toutes les fiches ; sans fiche, son seul identifiant et pas
     de plafond, jamais celui de la soignée. */
  const payeurDuTicket = posPayerId ? clients.find((c) => c.id === posPayerId) : undefined;
  const tetesDuFoyer = payeurDuTicket ? tetesDuCompte(payeurDuTicket, clients, families) : posPayerId ? [posPayerId] : [];
  const duAilleurs = partielPossible && tetesDuFoyer.length > 0
    ? Math.max(0, duDuCompte(allAppts, tetesDuFoyer, (a) => apptDueXof(a, svcById), todayISO()) - (rituelChoisi ? apptDueXof(rituelChoisi, svcById) : 0))
    : 0;
  const verdictDuCredit = peutPartirDevant(payeurDuTicket?.plafondCreditXof, duAilleurs, resteApresParts);
  const alerteCredit = partielPossible && !verdictDuCredit.autorise;
  /* ══ LA VENTE LIBRE PEUT PARTIR SANS ENCAISSER — 19 décembre 2026 ═══════
     Le bouton n'existe que sur un ticket à part (genre « panier »), sans
     rendez-vous, sans pièce reprise, sans genre V5, sans pièce déjà émise,
     et hors de l'écran de réussite. Il lui faut une fiche cliente (la
     facture se retrouve dans son compte Ma Couronne) et le ticket doit être
     simple : ni avoir, ni parts, ni pourboire, ni devise, ni acompte. Ces
     gardes sont dites par le titre du bouton, jamais en silence. L'argent,
     lui, ne manque pas : la pièce naît « envoyée », sans aucun versement, et
     son lien « Régler » part sur son WhatsApp. */
  const nonPayeVisible = genre === 'panier' && !apptToSettle && !rituelChoisi && !resteDePiece && !genreV5
    && !repasDuRdv && !verrou && !ticketVide && !reussite;
  const nonPayePossible = nonPayeVisible && !!posClient && !occupe && !fxOnEff && posAvoir === 0
    && parts.length === 0 && pourboire === 0 && devisMissing.length === 0 && ticket.acompteXof === 0 && !pieceEmise;
  const pourquoiNonPayeImpossible = (): string | undefined => {
    if (!posClient) return 'Choisissez une cliente : la facture s’adresse à sa fiche et se retrouve dans son compte Ma Couronne.';
    if (occupe) return 'Vérification en cours…';
    if (fxOnEff) return 'Retirez la devise étrangère : une facture non payée se règle en francs.';
    if (posAvoir > 0 || parts.length > 0 || pourboire > 0) return 'Retirez l’avoir, les parts et le pourboire : la facture non payée ne les encaisse pas.';
    if (devisMissing.length > 0) return 'Un montant sur devis manque au ticket.';
    if (ticket.acompteXof > 0) return 'Un acompte est déjà sur le ticket : encaissez-le ou retirez-le.';
    if (pieceEmise) return 'La pièce est déjà émise : rouvrez le ticket.';
    return undefined;
  };
  /* Elle donne moins que le dû : ses billets deviennent une part en espèces,
     et le reste attend un autre moyen, à choisir. */
  const partEspecesPossible = enEspeces && donne > 0 && donne < resteApresParts;
  const ajouteLaPartEnEspeces = () => {
    if (!partEspecesPossible) return;
    if (caisseANaitre) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre));
    setParts((prev) => [...prev, { id: `ip-${uid()}`, methode: pay, montantXof: donne, ...(activeCashbox ? { caisse: activeCashbox } : {}) }]);
    setDonneStr('');
    payTouche.current = false;
    setPay('');
    /* Aucun moyen n'est choisi : aucune tuile ne reste allumée (mineur 6). */
    setTuileVue(null);
  };
  const ajouteLaPart = async () => {
    if (!partPossible || occupe || submitting.current) return;
    /* L'identifiant de la part, tiré une fois : une nouvelle tentative le reprend. */
    const idPart = idDeLaPart.current || (idDeLaPart.current = `ip-${uid()}`);
    let trace = famPay && famPay !== 'momo' ? traceAEcrire(famPay, traceCaisse) : undefined;
    if (famPay === 'momo') {
      const gen = generation.current;
      setProuveEnCours(true);
      let m: MomoDeLaTrace | null = null;
      try { m = await prouveLeMtnNote(traceCaisse.momo, idPart, gen); } finally { setProuveEnCours(false); }
      /* La vente a changé pendant la vérification : la part n'est plus à elle. */
      if (!m || generation.current !== gen) return;
      trace = { momo: m };
    }
    /* La caisse de cette part naît tout de suite si elle manquait. */
    if (caisseANaitre) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre));
    /* Au terminal de la banque, la part porte ses frais (M06), sauf offerts par la direction. */
    const fraisDeLaPart = optionDuPay === 'terminal' && !fxOnEff
      ? fraisDuMoyen('terminal', { montantXof: partSaisie, reglages: reglagesDesFrais, offerts: peutOffrirIci && sansFraisTerminal, devise: currency })
      : null;
    /* La capture lue a donné ce moyen : cette part porte sa note, une fois (vague C). */
    const noteDeLaPart = captureLue && captureLue.methode === pay ? captureLue.note : undefined;
    if (noteDeLaPart) setCaptureLue(null);
    setParts((prev) => [...prev, {
      id: idPart, methode: pay, montantXof: partSaisie,
      ...(activeCashbox ? { caisse: activeCashbox } : {}),
      ...(trace ? { trace } : {}),
      ...(noteDeLaPart ? { note: noteDeLaPart } : {}),
      ...(fraisDeLaPart?.qui === 'maison' ? { fraisCarteXof: fraisDeLaPart.fraisXof } : {}),
    }]);
    idDeLaPart.current = '';
    setPartStr('');
    setTraceCaisse({});
    setRefDeLaCapture('');
    setRefusMtn(null);
  };
  /** Retirer une part : sa référence MTN réservée redevient libre. */
  const retireLaPart = (id: string) => {
    setParts((prev) => prev.filter((y) => y.id !== id));
    if (reservees.current.has(id)) { reservees.current.delete(id); void libereLaReference(id); }
  };

  /* ══ LES TUILES, LA LIGNE DU CHOIX, LES FRAIS — P6, 3 décembre 2026 ══════ */
  /** Le moyen pris d'un toucher : son moyen écrit, sa tuile. */
  const prendsLeMoyen = (m: PaymentMethod, t: TuileVue) => {
    payTouche.current = true;
    if (m !== pay) setTraceCaisse({});
    setPay(m);
    setTuileVue(t);
    setTapGoChoisi(false);
    setOptionServeur(null);
    const d = deviseDuMoyen(m);
    if (d) setFxRate(String(rateToXof(d) || ''));
  };
  const reglagesDesFrais = { frais: settings.frais, mndPay: reglagesMnd };
  const tauxDesPhrases = tauxDuChoix(settings.frais);
  /* ══ LE TICKET ÉGALE-T-IL LE RITUEL ? (V2, critique 2.2) ═════════════════
     Les moyens du serveur (Payer par MTN, KkiaPay, le QR, le lien Régler) ne
     s'offrent que pour un rendez-vous SANS pièce encore, et seulement si le
     ticket est le rituel : aucune Gamme, aucune remise, aucun code, aucune
     part, aucun avoir, ses prestations, son dû. Sinon la raison se dit, et
     les moyens se grisent (M02 : griser, pas cacher) ; sans rendez-vous, ils
     sont masqués. */
  /* FIGÉS APRÈS L'ÉMISSION (contre-relecture V2, constat 2) : le panneau dont
     la demande est en vol ne se démonte pas parce que le réseau a cillé ; le
     ticket, lui, ne bouge plus (verrou), le verdict non plus. */
  const horsLigneIci = verrou ? false : !enLigne;
  const verdictVif = peutDemanderAuServeur({
    rendezVous: !!rituelChoisi, pieceReprise: !!rituelFige, horsLigne: horsLigneIci, enDevise: fxOnEff,
    lignes: lines.map((l) => ({ kind: l.kind, key: l.key, qty: l.qty, discEff: l.discEff })),
    serviceIdsDuRituel: rituelChoisi?.serviceIds ?? [],
    remisePct: ticket.remisePct, remiseXof: ticket.remiseXof, promoXof, nbParts: parts.length, avoirXof: posAvoir,
    aPayerXof: ticket.aPayerXof, duDuRituelXof: rituelLu ? apptDueXof(rituelLu, svcById) : 0,
  });
  const verdictServeur: VerdictDuServeur = verrou ? { ok: true } : verdictVif;
  /* Masqués sans rendez-vous, ou sur une pièce reprise (V3 : pas dans ce lot) ; grisés avec leur raison sinon. */
  const railsDuServeur = !!rituelChoisi && !rituelFige;
  const serveurGrise: string | undefined = railsDuServeur && !verdictServeur.ok ? verdictServeur.raison : undefined;
  /** Le choix de la règle pour une voie, dans la vente : les moyens du
      serveur pour un rendez-vous sans pièce (V2), FedaPay sous Autres (D3). */
  /* LA SANTÉ DES MOYENS, EN DIRECT (17 décembre 2026, Portes, vague C) : celle
     que la fenêtre lisait (`useLaSanteDesMoyens`, relue chaque minute tant
     que la vente est ouverte), au lieu d'un « tout répond » écrit en dur. Un
     MTN ou un FedaPay muet, ou fermé, se dit dans la ligne du choix. */
  const santeDesMoyens = useLaSanteDesMoyens(vue === 'vente' && enLigne, mndOn);
  const choixDeLaVente = (voie: Voie, aLaMain?: Rail) => leChoixDuMoyen({
    voie, telephone: posClient?.phone, montantXof: resteApresParts, sante: santeDesMoyens,
    tapGoOuvert: false, plusieursParts: parts.length > 0, enDevise: fxOnEff, aLaMain, taux: tauxDesPhrases, railsDuServeur, bloc: true,
    ...(serveurGrise ? { serveurGrise } : {}), ...(horsLigneIci ? { horsLigne: true } : {}),
  });
  const tuileDuMoyen: TuileVue | null = tuileVue ?? (pay ? (pay === MND ? 'autre' : tuileDuMoyenEcrit(pay)) : null);
  const avoirMaxXof = avoirDeLaVente.maxXof;
  /* « SOLDER PAR L'AVOIR » (V4, M09, M12) : la tuile Avoir se prend d'office,
     une fois, plafonnée au solde et au reste comme au toucher (`avoirMaxXof`) ;
     sans avoir sur le compte, rien ne se prend et l'écran le dit (la tuile
     n'y est pas). */
  useEffect(() => {
    if (!avoirDOffice || !resteDePiece) return;
    if (avoirMaxXof > 0) { setAvoirOuvert(true); setAvoirStr(String(avoirMaxXof)); }
    setAvoirDOffice(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avoirDOffice, resteDePiece, avoirMaxXof]);
  /** TOUCHER UNE TUILE (M01). Espèces et Chèque prennent leur moyen ; la
      Carte, celui que la règle propose (le TPE KkiaPay) ; Mobile money et
      Autres s'ouvrent sans rien choisir d'office ; l'Avoir se prend ou se
      rend, comme une part (M12). */
  const toucheLaTuile = (t: TuileVue) => {
    if (t === 'avoir') {
      if (avoirOuvert || posAvoir > 0) { setAvoirOuvert(false); setAvoirStr('0'); }
      else { setAvoirOuvert(true); setAvoirStr(String(avoirMaxXof)); }
      return;
    }
    if (t === 'especes' || t === 'cheque') { prendsLeMoyen(moyenDeLOption(t, { methods }).methode, t); return; }
    if (t === 'carte') {
      const ch = choixDeLaVente('carte');
      /* Pour un crédit (V5), la règle ne prend jamais d'office un moyen que le genre masque (le terminal). */
      if (ch.rail && !(genreV5 && moyenRefuseParLeGenre(genre, ch.rail))) { prendsLeMoyen(moyenDeLOption(ch.rail, { methods }).methode, 'carte'); return; }
    }
    payTouche.current = true;
    if (pay) setTraceCaisse({});
    setPay('');
    setTapGoChoisi(false);
    setOptionServeur(null);
    setTuileVue(t);
  };
  /** UN MOYEN DU SERVEUR TOUCHÉ (V2) : Payer par MTN, KkiaPay au Trône, le QR.
      Aucun moyen ne s'écrit (`pay` vide) ; le panneau du moyen fait la
      demande, et c'est le serveur qui posera l'argent. */
  const prendsLeServeur = (r: 'mtn' | 'kkiapay' | 'qrKkiapay', voie: Voie) => {
    payTouche.current = true;
    setTraceCaisse({});
    setPay('');
    setTapGoChoisi(false);
    setOptionServeur(r);
    setTuileVue(voie);
  };
  /** LES FRAIS MTN OFFERTS (Portes du paiement, VS, 16 décembre 2026) : la
      marque du rendez-vous (la direction l'a cochée dans sa fiche ; SANS
      SCEAU, elle vaut absente), sinon « Offrir les frais » sous Payer par
      MTN, la direction seule. Le serveur ne croit ni l'une ni l'autre sans
      les relire chez lui (et vérifier le sceau). Lus ICI, avant la ligne du
      choix, dont la tuile MTN les dit. */
  const marqueMtnDuRdv = optionDuPay === 'mtn' && rituelChoisi ? laMarqueDesFrais(rituelChoisi) : null;
  const peutOffrirMtn = optionDuPay === 'mtn' && !!rituelChoisi && !marqueMtnDuRdv && peutOffrirLesFrais(estDirection, 'mtn');
  const fraisMtnOfferts: 'rdv' | 'comptoir' | null = marqueMtnDuRdv ? 'rdv' : peutOffrirMtn && sansFraisMtn ? 'comptoir' : null;
  /** LA LIGNE DU CHOIX de la tuile touchée (M02, M03). */
  const ligneDuChoix = ((): { pourquoi?: string; options: OptionDuPaiement[] } | null => {
    if (ticketVide || resteApresParts <= 0) return null;
    if (tuileDuMoyen === 'mobile' || tuileDuMoyen === 'carte') {
      const voie = tuileDuMoyen;
      const aLaMain: Rail | undefined = optionDuPay === 'momopay' || optionDuPay === 'tpeKkiapay' || optionDuPay === 'terminal' || optionDuPay === 'kkiapay' || optionDuPay === 'qrKkiapay' ? optionDuPay : undefined;
      const ch = choixDeLaVente(voie, aLaMain);
      const compte: CompteMtn = familleDuMoyen(pay) === 'momoPrive' ? 'perso' : 'maison';
      const options = optionsDeLaVoie(voie, ch.ordre).map(({ option, hors, grise }): OptionDuPaiement => {
        const fiche = option === 'kkiapayRecu' ? KKIAPAY_RECU : ficheDuRail(option as Rail, { bloc: true });
        const note = option === 'momopay' || option === 'kkiapayRecu' ? 'aucun frais'
          : option === 'terminal' ? `+ frais ${tauxDit(tauxDe(settings.frais, 'carteTerminalPct'))} %`
            : option === 'tpeKkiapay' || option === 'kkiapay' || option === 'qrKkiapay' ? 'KkiaPay ajoute ses frais'
              /* Offerts (la marque scellée du rendez-vous, ou la case de la direction), la tuile le dit (VS, m2). */
              : option === 'mtn' ? (fraisMtnOfferts ? 'frais offerts, se confirme seul' : `+ frais ${tauxDit(tauxDe(settings.frais, 'mtnAjoutePct'))} %, se confirme seul`) : undefined;
        /* Les moyens du serveur (V2) : le panneau fait la demande, aucun moyen ne s'écrit. */
        const duServeur = option === 'mtn' || option === 'kkiapay' || option === 'qrKkiapay';
        return {
          id: option, nom: fiche.nom, sous: fiche.sous, note, allumee: optionDuPay === option,
          ...(hors ? { grise: hors } : {}),
          /* Un moyen grisé (M02) ou hors du cas dit sa raison, et ne se touche pas. */
          onChoisir: hors || grise ? undefined : duServeur ? () => prendsLeServeur(option as 'mtn' | 'kkiapay' | 'qrKkiapay', voie) : () => prendsLeMoyen(moyenDeLOption(option, { methods, compte }).methode, voie),
        };
      });
      const pourquoi = optionDuPay === 'kkiapayRecu' ? 'KkiaPay, déjà reçu : choisissez son paiement reçu de KkiaPay, ou vérifiez la référence de son reçu.' : ch.pourquoi;
      return { pourquoi, options };
    }
    if (tuileDuMoyen === 'autre') {
      const options = autresDeLaVente.map((a): OptionDuPaiement => ({
        id: a.panneau ?? a.methode, nom: a.nom, sous: a.sous, enAttente: a.enAttente, direction: a.direction,
        allumee: a.panneau ? pay === MND && (a.panneau === 'tapgo') === tapGoChoisi : pay === a.methode,
        onChoisir: a.panneau ? () => { prendsLeMoyen(MND, 'autre'); setTapGoChoisi(a.panneau === 'tapgo'); } : () => prendsLeMoyen(a.methode, 'autre'),
      }));
      /* Un moyen déjà écrit (une capture lue « Moov ») reste à l'écran, sans se réécrire. */
      if (pay && pay !== MND && !autresDeLaVente.some((a) => a.methode === pay)) options.push({ id: pay, nom: pay, allumee: true, onChoisir: () => undefined });
      return { options };
    }
    return null;
  })();
  /** LES FRAIS DU MOYEN CHOISI, EN FRANCS (M06) ; FedaPay et Tap & Go les
      disent dans leur panneau. Le terminal de la banque : la direction seule
      les offre (M10). */
  const moyenDesFrais: MoyenDesFrais | null = optionDuPay && optionDuPay !== 'fedapay' && optionDuPay !== 'tapgo' ? optionDuPay : null;
  const peutOffrirIci = optionDuPay === 'terminal' && !fxOnEff && peutOffrirLesFrais(estDirection, 'terminal');
  const fraisDuPaiement = moyenDesFrais && !ticketVide && resteApresParts > 0
    ? fraisDuMoyen(fxOnEff && moyenDesFrais === 'terminal' ? 'autre' : moyenDesFrais, {
      montantXof: resteApresParts, pourboireXof: pourboire > 0 && beneficiaires.length ? pourboire : 0, reglages: reglagesDesFrais,
      offerts: (peutOffrirIci && sansFraisTerminal) || (moyenDesFrais === 'mtn' && !!fraisMtnOfferts), devise: currency,
    })
    : null;
  /** Ce que la Maison demande au bouton : frais compris quand c'est elle qui les ajoute (M06). */
  const boutonXof = fraisDuPaiement ? fraisDuPaiement.boutonXof : resteApresParts;
  /** LA PART D'UN MOMENT AU BOUTON (M06, V3) : « Encaisser 25 000 F · le tiers », ou « le quart ». */
  const partDuMomentDite = rituelFige?.moment ? ` · ${ditLaPart(rituelFige.moment.tiers.length)}${lines.length > 0 ? ' et la Gamme' : ''}` : '';
  /** LA CAPTURE LUE (D8) : un MTN ouvre « Elle l'a déjà envoyé », sa
      référence dans le champ ; la date du transfert ne date la vente que
      pour la direction ; pour l'équipe, la vente reste du jour, et une
      phrase le dit. */
  const lisLaCapture = (l: { montantXof: number; moyen: MoyenLu; jour: string; reference?: string }) => {
    /* Un MTN lu : « Elle l'a déjà envoyé », MoMoPay Maison, même quand SA liste ne porte aucun moyen MTN. */
    const m = l.moyen === 'mtn' ? moyenDeLOption('momopay', { methods, compte: 'maison' }).methode : methodeDuMoyenLu(l.moyen, methods);
    if (m) prendsLeMoyen(m, l.moyen === 'mtn' ? 'mobile' : tuileDuMoyenEcrit(m) ?? 'autre');
    if (estDirection) setDateVente(l.jour);
    else setAvisDeLaDate(l.jour && l.jour !== todayIso() ? `La capture date le transfert du ${fmtDateFr(l.jour)} : la vente reste datée d’aujourd’hui, seule la direction change la date.` : null);
    setPartStr(String(l.montantXof));
    /* Un MTN lu : sa référence remplit « Elle l'a déjà envoyé » (P6). */
    if (l.moyen === 'mtn') { setRefDeLaCapture(l.reference ?? ''); setRefusMtn(null); }
    /* LA NOTE DE LA CAPTURE (vague C) : le versement de ce moyen la portera. */
    setCaptureLue(m ? { note: noteDeLaCapture(l.reference), methode: m } : null);
  };

  /* ══ CE QUI VOYAGE AVEC LE RENDEZ-VOUS — les Portes du paiement, V6 ═══════
     15 décembre 2026. Les entrées ouvrent la vente au lieu de la fenêtre :
     la capture lue (Conversations, « Inscrire au Carnet ») et les espèces
     d'un TPE de poche (« Encaisser {montant} ») arrivent avec le rendez-vous.
     · LA CAPTURE remplit la vente comme « Déposer une capture » : le moyen
       lu, le montant en part, la référence MTN, la date pour la direction
       seule (D8) ;
     · LES ESPÈCES D'UN TPE deviennent une part en espèces, au montant
       déclaré (au plus le reste), la note dit d'où vient l'argent ; la main
       vérifie les billets et encaisse.
     Rien ne s'écrit d'avance. APRÈS l'écriture seulement, la capture passe
     « inscrite » (`marqueInscrite`) et la déclaration « reçue »
     (`gesteDuTpe('especes-traitees')`) ; les espèces, seulement si la pièce
     écrite porte bien leur part (retirée de la vente, la déclaration reste à
     remettre). Quitter la vente n'écrit rien et ne marque rien. */
  /* LA DÉCLARATION SE POSE ENTIÈRE, OU PAS DU TOUT (contre-relecture du
     15 décembre 2026, constat 4) : au-delà du reste, rien n'est posé et l'écart
     se dit. L'IDENTIFIANT DE LA PART VIENT DE LA DÉCLARATION (constat 3) :
     `esp-<ligne>`, une seule part par déclaration, même rejouée. */
  const poseLesEspecesDuTpe = (e: EspecesDeLaVente): { partId: string } | { refus: string } => {
    const juge = lesEspecesSePosent(e.montantXof, resteApresParts, (n) => fmtMoney(n, currency));
    if ('refus' in juge) return { refus: juge.refus };
    const montant = juge.pose;
    const methode = moyenDeLOption('especes', { methods }).methode;
    const enFrancs = caissesPourLaDate(branchCashboxes, dateVente)
      .filter((c) => !estLaCaisseFedaPay(c.name) && cashboxCurrency(c) === currency);
    const p = caisseProposee({
      methode, dateDuRdv: carnet.find((a) => a.id === apptToSettle)?.date, aujourdhui: dateVente, boxes: enFrancs, toutes: branchCashboxes, branchId: branch.id, staffId: maFiche?.id, enDevise: false,
    });
    if (p.aCreer) cashboxesStore.set((prev) => poseLaCaisse(prev, p.aCreer!));
    const id = partDesEspeces(e.id);
    setParts((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, { id, methode, montantXof: montant, ...(p.caisse ? { caisse: p.caisse } : {}), note: e.note }]));
    return { partId: id };
  };
  /* ══ LA COLLECTE MTN À RAPPROCHER — Portes, V7 (critique 5.2 de V6) ══
     L'argent est sur le compte MTN ; aucun tiroir ne le porte. La direction le
     pose ici : un moyen fixe, « MTN Collection, déjà reçu », la caisse « MTN
     Collection » (née si elle manque, comme le serveur la fait naître), au
     plus ce que la vente doit encore, sans frais (les 1,6 % de la cliente ne
     vont pas sur la pièce), sous l'identifiant que le serveur lui aurait
     donné (`mtn-<référence>`) : jamais deux fois. Le merci qu'elle avait
     choisi S'AJOUTE au pourboire déjà là (contre-relecture V7, A5) : au champ
     quand le rituel n'en porte pas ; à celui qu'il porte sinon
     (`merciDeLaCollecte`). Vidé, ou sans équipe, la vente dit ce qui n'est
     posé nulle part. */
  const poseLaCollecte = (c: CollecteDeLaVente): { partId: string; dit: string } | { refus: string } => {
    const juge = laCollecteSePose(c, resteApresParts, (n) => fmtMoney(n, currency));
    if ('refus' in juge) return { refus: juge.refus };
    if (!branchCashboxes.some((b) => b.name === MTN_COLLECTION)) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseMtnNeuve(branch.id)));
    const id = idDeLaCollecte(c.reference);
    setParts((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, { id, methode: MTN_COLLECTION, montantXof: juge.pose, caisse: MTN_COLLECTION, note: noteDeLaCollecte(c.reference) }]));
    if (c.pourboireXof > 0 && !pourboireDeja && merciAjoute.current !== id) {
      merciAjoute.current = id;
      setPourboireStr((s) => String(Math.max(0, Math.round(Number(s) || 0)) + c.pourboireXof));
    }
    return { partId: id, dit: juge.dit };
  };
  useEffect(() => {
    const v = voyage;
    if (!v || v.pose || vue !== 'vente' || !apptToSettle || apptToSettle !== v.rdvId) return;
    if (v.capture) lisLaCapture({ montantXof: v.capture.montantXof, moyen: v.capture.moyen as MoyenLu, jour: v.capture.jour, reference: v.capture.reference });
    /* La capture (constat 11) : le moyen lu, et les versements que sa pièce porte déjà, pour reconnaître le sien après l'écriture. */
    const relu = carnet.find((a) => a.id === v.rdvId);
    const pieceAvant = relu ? pieceDuRendezVous(relu, invoices) : undefined;
    const capture = v.capture
      ? { connus: (pieceAvant?.payments ?? []).map((x) => x.id), methodeLue: v.capture.moyen === 'mtn' ? moyenDeLOption('momopay', { methods, compte: 'maison' }).methode : methodeDuMoyenLu(v.capture.moyen as MoyenLu, methods) }
      : {};
    const especes = v.especes ? poseLesEspecesDuTpe(v.especes) : undefined;
    /* La collecte MTN à rapprocher (V7), la direction seule. */
    const collecte = v.collecte && estDirection ? poseLaCollecte(v.collecte) : undefined;
    setVoyage({
      ...v, pose: true, ...capture, ...(especes && 'partId' in especes ? { partId: especes.partId } : {}), ...(especes && 'refus' in especes ? { refusDesEspeces: especes.refus } : {}),
      ...(collecte && 'partId' in collecte ? { partMtn: collecte.partId, ditDeLaCollecte: collecte.dit } : {}), ...(collecte && 'refus' in collecte ? { ditDeLaCollecte: collecte.refus } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voyage, vue, apptToSettle]);
  /** LE GESTE APRÈS L'ÉCRITURE : la capture inscrite, les espèces reçues. */
  const marqueCeQuiAVoyage = (v: NonNullable<typeof voyage>, rdvId: string, pieceId: string) => {
    /* La capture n'est « inscrite » que si sa pièce porte un versement neuf, de son moyen (constat 11). */
    const piece = lesPiecesDuMagasin.get().find((i) => i.id === pieceId);
    if (v.capture && piece && laCaptureEstEcrite({ versements: piece.payments ?? [], connus: new Set(v.connus ?? []), methode: v.methodeLue })) marqueInscrite(v.capture.id, rdvId);
    /* LES FRAIS D'UNE COLLECTE RAPPROCHÉE (contre-relecture V7, A4) : écrits
       une fois sa part sur la pièce, aux identifiants mêmes du serveur
       (`exp-mtn-<réf>`, `hors-mtn-<réf>`) ; jamais deux fois. */
    if (v.collecte && v.partMtn && lesPiecesDuMagasin.get().some((i) => (i.payments ?? []).some((x) => x.id === v.partMtn))) {
      const frais = lesFraisDeLaCollecte(v.collecte, { branchId: branch.id, jour: dateVente, reglages: settings });
      if (frais.depense) { const d = frais.depense; expensesStore.set((prev) => (prev.some((e) => e.id === d.id) ? prev : [...prev, d])); }
      if (frais.entree) { const h: MouvementHorsActivite = { ...frais.entree, motif: frais.entree.motif as MouvementHorsActivite['motif'] }; entreesHorsActiviteStore.set((prev) => (prev.some((e) => e.id === h.id) ? prev : [...prev, h])); }
      /* LA COLLECTE RAPPROCHÉE AU SERVEUR (Portes du paiement, vague D) : il
         relit la part sur la pièce et écrit `rapprochee`, une fois, sans rien
         reposer ; la collecte ne bloque plus le jour et sort de « À ranger ».
         AVEC PATIENCE (contre-relecture, G1) : la pièce n'est souvent pas
         encore poussée quand le serveur la relit ; il réessaie à 1 s, 4 s,
         15 s, et un seul souci se dit, à la fin. Manqué, la carte « À ranger
         ce soir » la montre « posée, à marquer ». */
      const porteuse = lesPiecesDuMagasin.get().find((i) => (i.payments ?? []).some((x) => x.id === v.partMtn));
      if (porteuse) {
        void rapprocheeAvecPatience(v.collecte.reference, porteuse.id).then((r) => {
          if (!r.ok && !r.deja) toast(`La part MTN est sur la pièce ; le serveur ne l’a pas encore lue rapprochée (${r.raison ?? r.erreur ?? 'injoignable'}). « À ranger ce soir » la montre « posée, à marquer ».`);
        });
      }
    }
    if (!v.especes) return;
    const especes = v.especes;
    const ecrite = !!v.partId && lesPiecesDuMagasin.get().some((i) => (i.payments ?? []).some((x) => x.id === v.partId));
    if (!ecrite) return;
    void gesteDuTpe('especes-traitees', { id: especes.id, statut: 'recue' }).then((r) => {
      if (!r.ok && r.raison !== 'deja-traitee') toast(`L’argent est inscrit ; la déclaration ne s’est pas marquée « reçue » (${r.raison ?? 'injoignable'}) : marquez-la depuis le TPE de poche.`);
    });
  };
  useEffect(() => {
    const v = voyage;
    if (!v?.pose || !reussite || reussite.rituelId !== v.rdvId) return;
    setVoyage(null);
    marqueCeQuiAVoyage(v, v.rdvId, reussite.invoiceId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reussite, voyage]);
  const dateDite = dateVente === todayIso()
    ? `Aujourd’hui, ${new Date(`${dateVente}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
    : fmtDateFr(dateVente);

  /* — encaissement — */

  /** APRÈS L'ENCAISSEMENT, LE TICKET REPART À NEUF (le même geste pour une
      pièce neuve et pour une pièce reprise, V3). */
  const remetsLaVenteANeuf = () => {
    /* L'heure d'arrivée repart avec le ticket (18 décembre 2026). */
    setPlaceOtee(null);
    setHeureDArrivee(null);
    setDonneStr('');
    setCart({});
    setTraceCaisse({});
    /* LA DATE REVIENT À AUJOURD'HUI. Laissée sur hier, elle ferait tomber la
       vente suivante au mauvais jour sans que personne le remarque — et c'est
       précisément la faute qu'on vient de corriger. */
    setDateVente(todayIso());
    setApptToSettle('');
    setRepasDuRdv('');
    posesParRituel.current = [];
    setGlobalDisc(0);
    setGlobalDiscXof(0);
    setRemiseGamme(0);
    setAvoirStr('0');
    /* Un ticket neuf : nouvel identifiant réservé, ni pourboire ni parts. */
    setTicketId(`inv-${uid()}`);
    setIdDuReste(`ip-${uid()}`);
    idDeLaPart.current = '';
    setRefDeLaCapture('');
    setRefusMtn(null);
    setMessageMtn(null);
    setCaptureLue(null);
    setPourboireStr('0');
    setParts([]);
    setPartStr('');
    /* Le reste d'une facture (V4) : écrit, la vente suivante repart sans elle. */
    setResteDePieceId('');
    setAvoirDOffice(false);
    /* Le genre de V5 : écrit, la vente suivante repart sans lui. */
    setGenreV5(null);
    setMontantV5Str('');
    setIdDuGeste('');
    setVeilleDeLaFormule(null);
    setAvisV5(null);
    setRefusDuServeur(false);
    setPremierEssaiV5(null);
    setAvisDeLaReprise(null);
    setAvisDeLaPieceNee(null);
    /* LE CODE TAPÉ NE PASSE PAS À LA VENTE SUIVANTE (relecture du 3 décembre
       2026) : tapé avant de choisir un rituel figé, masqué et sans effet, il
       restait, et remisait la cliente d'après. */
    setCodeTape('');
    payTouche.current = false;
    if (pay === MND) setPay('');
    /* Les moyens du serveur (V2) : la vente suivante repart sans eux. */
    setOptionServeur(null);
    setPieceEmise(null);
    setDemandeEnVol(false);
    setAvisDuServeur(null);
  };

  /* ══ LA PIÈCE ÉMISE POUR LE SERVEUR — 9 décembre 2026 (Portes, V2) ═════════
     JUSTE AVANT d'émettre : la garde de la vente (L15, le serveur relu cinq
     secondes au plus), PUIS la pièce jumelle AU SERVEUR (une autre pièce de
     ce rendez-vous qu'un autre poste a émise : contre-relecture V2, constat
     3), PUIS la pièce du rendez-vous relue dans le registre entier
     (`relisLaPiece`, V3). Une pièce qui existe déjà (née par « Terminer la
     séance », « J'ai terminé », un autre poste) : AUCUNE émission, aucune
     jumelle ; la vente passe en reprise (V3) et le dit. Sinon la pièce du
     ticket s'écrit par `verseSurLaPiece` (remplacement par identifiant) et
     le rendez-vous la nomme. Idempotente : déjà émise par cette vente, elle
     reste la sienne. LA VEILLE L15 RESTE ARMÉE (constat 6) : la garde exclut
     déjà la pièce du ticket et les versements qui la nomment, elle ne prend
     pas l'argent du serveur pour un règlement d'ailleurs. */
  const emetLaPieceDuServeur = async (moyen: MoyenDuServeur): Promise<{ ok: boolean; erreur?: string }> => {
    if (!rituelChoisi || !rituelLu) return { ok: false, erreur: 'la vente ne solde aucun rendez-vous' };
    if (!verdictServeur.ok) return { ok: false, erreur: verdictServeur.raison };
    if (venteFermee) return { ok: false, erreur: 'un règlement est arrivé pendant la vente' };
    if (quiManque) return { ok: false, erreur: 'dites qui encaisse, dans « Le paiement »' };
    /* Déjà émise par cette vente : la même pièce, rien de plus. */
    if (pieceEmise && pieceEmise.id === ticketId && piecesDeLaMaison().some((p) => p.id === ticketId)) return { ok: true };
    if (submitting.current) return { ok: false, erreur: 'la vente écrit déjà' };
    submitting.current = true;
    const gen = generation.current;
    try {
      /* LA GARDE DE LA VENTE (L15), d'abord. */
      const relue = await relisLaVenteEtSesPieces();
      const verdict = relue.verdict;
      if (generation.current !== gen) return { ok: false, erreur: 'la vente a été quittée' };
      if (verdict && laVenteEstFermee(verdict)) { setVerdictRelu(verdict); return { ok: false, erreur: ditLaVente(verdict, (n) => fmtMoney(n, currency)) ?? 'un règlement est arrivé pendant la vente' }; }
      /* LA PIÈCE JUMELLE AU SERVEUR (constat 3) : un autre poste a émis la pièce de ce rendez-vous. */
      const jumelle = pieceJumelleAuServeur(relue.pieces, rituelChoisi.id, ticketId);
      if (jumelle) {
        setAvisDeLaReprise(ditLaPieceChangee(undefined, jumelle));
        return { ok: false, erreur: `la pièce ${jumelle.number} de ce rituel existe déjà au serveur : rouvrez la vente, elle la reprendra` };
      }
      /* LA PIÈCE DU RENDEZ-VOUS, relue : une pièce déjà là arrête l'émission. */
      const lue = relisLaPiece();
      if (lue.pieceRelue) {
        setAvisDeLaReprise(ditLaPieceChangee(undefined, lue.pieceRelue));
        return { ok: false, erreur: `la pièce ${lue.pieceRelue.number} de ce rituel existe déjà : rouvrez la vente, elle la reprendra` };
      }
      const client = branchClients.find((c) => c.id === clientId);
      const lignesDuTicket = lines.map((l) => figeLaLigne(
        l.kind === 'product' ? ligneProduit(l.key.slice(2), l.n, l.unit, l.qty, l.discEff) : ligneFacture(l.n, l.unit, l.qty, l.discEff), null,
      ));
      /* L'ARGENT DÉJÀ REÇU (critique 2.1), chacun à son jour, sans comptant. */
      const dejaRecu = versementsDuTicket({
        nouvelId: () => `ip-${uid()}`, date: dateVente, encaissePar: quiEcrit,
        comptantXof: 0, moyen: '', avoirXof: 0, acompteXof: ticket.acompteXof,
        acompteDate: rituelLu.depositConfirmedAt?.slice(0, 10), dejaRecu: lArgentDejaRecu(rituelLu, dateVente),
      });
      const coquille: Invoice = { ...nouvelleFacture({
        serie: 'MND', branchId: branch.id, status: 'envoyée',
        clientId: posPayerId || client?.id || '', forClientId: posPayerId && posPayerId !== clientId ? clientId : undefined,
        /* Le jour du rituel (revue de V1, 1.1). */
        date: rituelChoisi.date, lines: [],
      }), id: ticketId };
      const piece = pieceARegler(coquille, {
        apptId: rituelChoisi.id, lignes: lignesDuTicket, dejaRecu, acompteXof: ticket.acompteXof,
        remise: { pct: ticket.remisePct, xof: ticket.remiseXof + ticket.remiseDuRendezVousXof + promoXof },
        ...(quiEcrit ? { encaissePar: quiEcrit } : {}),
      });
      setInvoices((prev) => verseSurLaPiece(prev, piece));
      appointmentsStore.set((prev) => prev.map((a) => (a.id === rituelChoisi.id
        ? { ...a, invoiceId: piece.id, ...(acompteAVerifier && acompteVerifie ? { depositConfirmed: true, depositConfirmedAt: a.depositConfirmedAt ?? dateVente } : {}) }
        : a)));
      setPieceEmise({ id: piece.id, numero: piece.number, rdvId: rituelChoisi.id, connus: versementsConnus(piece), pourboireXof: pourboire, moyen });
      setAvisDuServeur(null);
      return { ok: true };
    } finally {
      submitting.current = false;
    }
  };
  /** Ce que la pièce émise a reçu depuis l'émission (le serveur pose, la synchro ramène). */
  const pieceEmiseVue = pieceEmise ? invoices.find((p) => p.id === pieceEmise.id) : undefined;
  /* ══ L'ARGENT EST ARRIVÉ : LA VENTE SE FERME SEULE (V2, `onRegle`) ═════════
     JUGÉ sur la pièce (`jugeLArgentArrive`, contre-relecture V2, constats 1
     et 8) : la vente ne dit « Encaissé », n'honore et ne partage le pourboire
     QUE si un versement DU MOYEN DEMANDÉ est posé sur la pièce émise et la
     solde. Un reçu que le serveur n'a pas encore posé, un « à rapprocher »,
     un versement étranger (un autre poste) ou partiel : rien ne se ferme, la
     vente le dit (`avisDuServeur`), le verrou reste, « Rouvrir » reprend la
     pièce. Alors : l'honneur muet, le prix figé par l'argent (comme
     `checkout`, constat 6), la Gamme au bon moment notée, le code et le soin
     offert (exclus par 2.2, gardés par symétrie), le pourboire partagé UNE
     fois (critique 2.4), puis « Encaissé » et son prochain rendez-vous. Le
     Trône n'appelle pas `venteGamme` : la Gamme est exclue (2.2). Rien de
     « payé » ne s'écrit. */
  const fermeSurLArgent = () => {
    const em = pieceEmise;
    if (!em || !rituelChoisi || reussite) return;
    const inv = piecesDeLaMaison().find((p) => p.id === em.id) ?? pieceEmiseVue;
    const juge = jugeLArgentArrive(inv, em.connus, em.moyen);
    if (juge.k !== 'regle') {
      /* Le panneau dit « reçu », la pièce ne le montre pas encore : la vente
         attend la synchro, sans rien écrire ; la demande n'est plus en vol
         (« Rouvrir » reprendra la pièce, l'argent la rejoindra). */
      setDemandeEnVol(false);
      setAvisDuServeur(ditLArgentInattendu(juge, (n) => fmtMoney(n, currency))
        ?? 'Reçu par le serveur, la pièce se met à jour à la synchro : la vente se fermera seule quand l’argent sera posé dessus. Rien n’est encaissé ici pour l’instant.');
      return;
    }
    const arrive = juge;
    const client = branchClients.find((c) => c.id === clientId);
    const caisseDuServeur = arrive.versements[0]?.cashbox ?? (em.moyen === 'mtn' ? CAISSE_MTN_COLLECTION : CAISSE_KKIAPAY);
    const moyenDit = arrive.versements[0]?.method ?? (em.moyen === 'mtn' ? 'MTN Collection' : 'KkiaPay');
    /* LE PRIX SE FIGE À L'ARGENT ARRIVÉ (constat 6), comme `checkout` : ce que
       le ticket encaisse pour chaque prestation, `prixFigeParLArgent`. */
    const auTicket = new Map<string, number>();
    for (const l of lines) {
      if (l.kind === 'service') auTicket.set(l.key.slice(2), (auTicket.get(l.key.slice(2)) ?? 0) + l.unit * l.qty);
    }
    appointmentsStore.set((prev) => prev.map((a) => {
      if (a.id !== rituelChoisi.id) return a;
      const fige = prixAFigerAuTicket(a, svcById, auTicket);
      return {
        ...a,
        ...fige,
        ...(typeof fige.priceXof === 'number' ? { prixFigeParLArgent: fige.priceXof } : {}),
        /* LA GAMME AU BON MOMENT (audit B7) : ce que la carte proposait, pour la mesure. */
        ...(auBonMoment.length > 0 ? { gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente) } : {}),
      };
    }));
    /* ENCAISSER, C'EST HONORER, en silence : « Encaissé » le dit. */
    honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: caisseDuServeur });
    if (promoXof > 0 && codePromo) {
      const ferme = honoreLeCode(codePromo, { parQui: session?.user?.email ?? undefined, surPiece: em.numero, remiseReelleXof: promoXof });
      codesPromoStore.set((prev) => prev.map((c) => (c.id === ferme.id ? ferme : c)));
    }
    if (soinPose && clientId && cart[soinPose.cle]?.disc === soinPose.disc) {
      const { id: idSoin, genre } = soinPose;
      clientsStore.set((prev) => prev.map((c) => (c.id === clientId ? { ...c, soinsOfferts: soinUtilise(c.soinsOfferts, idSoin, em.numero, dateVente, { genre }) } : c)));
      setSoinPose(null);
    }
    /* LE POURBOIRE, UNE FOIS : aucune part encore pour cette pièce. */
    const tip = inv ? pourboireAPartager(inv, tipsStore.get(), em.pourboireXof) : 0;
    if (tip > 0 && beneficiaires.length > 0) addTipPartage(beneficiaires, tip, dateVente, client?.name ?? undefined, em.id);
    const resteApres = inv ? Math.max(0, Math.round(invoiceResteXof(inv))) : null;
    setWaHint(null);
    setRecuHint(null);
    setReussite({
      montant: fmtMoney(arrive.sommeXof, currency),
      detail: [
        client?.name ?? 'Cliente de passage',
        `${moyenDit} · caisse ${caisseDuServeur}`,
        'posé par le serveur sur sa pièce, soldée',
        ticket.acompteXof > 0 ? `déjà reçu ${fmtMoney(ticket.acompteXof, currency)} déduit` : '',
        tip > 0 ? `pourboire ${fmtMoney(tip, currency)} pour l’équipe` : '',
        resteApres !== null && resteApres > 0 ? `il reste ${fmtMoney(resteApres, currency)} sur la pièce` : '',
      ].filter(Boolean).join(' · '),
      invoiceId: em.id, clientId: client?.id ?? '', serviceIds: rituelChoisi.serviceIds, rituelId: rituelChoisi.id, jour: dateVente, longueur,
      ...((() => {
        const avis = cheminDeLAvisDeLaPremiereVenue({
          soldeIci: !!inv && inv.status === 'payée', rituel: { ...rituelChoisi, invoiceId: em.id }, tete: client, piecesDuRituel: [em.id],
        });
        return avis ? { avisGoogle: avis } : {};
      })()),
    });
    remetsLaVenteANeuf();
  };
  /* La pièce émise reçoit son argent : la vente se ferme seule SI c'est le
     moyen demandé qui l'a soldée. Un versement étranger ou partiel, ou la
     garde L15 qui voit la vente fermée (réglée ailleurs) : rien ne se ferme,
     l'avis le dit, le verrou reste (constats 1, 6 et 8). */
  const argentJuge = pieceEmise ? jugeLArgentArrive(pieceEmiseVue, pieceEmise.connus, pieceEmise.moyen) : { k: 'rien' as const };
  const argentJugeDit = argentJuge.k === 'rien' ? 'rien' : `${argentJuge.k}:${argentJuge.sommeXof}`;
  useEffect(() => {
    if (!pieceEmise || reussite) return;
    if (argentJuge.k === 'regle') { fermeSurLArgent(); return; }
    const inattendu = ditLArgentInattendu(argentJuge, (n) => fmtMoney(n, currency));
    if (inattendu) setAvisDuServeur(inattendu);
    else if (venteFermee) setAvisDuServeur(`${ditLaVente(verdictDeLaVente, (n) => fmtMoney(n, currency)) ?? 'Réglée ailleurs pendant la vente.'} Rien n’est encaissé ici, le pourboire ne se partage pas.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [argentJugeDit, venteFermee, pieceEmise?.id]);
  /** LE PANNEAU SE FERME SANS RIEN ÉCRIRE (`onQuitte` : à rapprocher, pas
      encore posé, délai, payé chez KkiaPay sans réponse du serveur) : la
      demande n'est plus en vol, le verrou reste, « Rouvrir » reprend la pièce. */
  const quitteLeServeur = () => {
    setDemandeEnVol(false);
    setAvisDuServeur((a) => a ?? 'Rien n’est posé sur la pièce par le serveur pour l’instant : rien n’est encaissé ici. Si l’argent arrive, la pièce le montrera ; « Rouvrir le ticket » reprend la pièce.');
  };
  /** « ROUVRIR » : la pièce émise reste « à régler » ; la vente se rouvre sur
      le rendez-vous et REPREND cette pièce (V3). Une demande en vol attend :
      le serveur ne sait pas l'annuler. */
  const leVerrou = pieceEmise ? ditLeVerrou({ numero: pieceEmise.numero, moyen: pieceEmise.moyen, enVol: demandeEnVol }) : null;
  const rouvreLeTicket = () => {
    if (!pieceEmise || demandeEnVol) return;
    const id = apptToSettle;
    quitteLaVente();
    if (id) encaisseLeRdv(id);
  };
  /* ══ « ENVOYER LE LIEN RÉGLER » — V2, D6, écran G ═══════════════════════════
     À la place de l'ancien « Lien WhatsApp » (retiré en V1 : il écrivait une
     pièce payée sans argent). Pour un rendez-vous seulement : la même pièce
     s'émet, le jeton du lien se pose, le message (signé par le code) s'ouvre
     dans sa conversation, et la vente reste « à régler » : elle se fermera
     seule quand l'argent arrivera (par le serveur). Le passage à « honoré »
     (M08) attend la décision de la directrice : il n'est pas construit. */
  /* LE NUMÉRO DU LIEN (constat 10) : la payeuse si elle est une autre fiche,
     sinon le numéro à prévenir du rendez-vous, sinon le premier de la fiche ;
     sans numéro, la raison est dite au bloc, le bouton se retient. */
  const numeroDuLien = numeroDuLienRegler({ rdv: rituelChoisi, tete: posClient, payeuse: posPayer });
  const telDuLien = numeroDuLien.numero;
  const leLienSOffre = !!rituelChoisi && !rituelFige && !ticketVide && resteApresParts > 0 && !fxOnEff && !reussite;
  const peutEnvoyerLeLien = leLienSOffre && !!telDuLien;
  /* « LIEN PRÉPARÉ », JAMAIS « ENVOYÉ » (constat 5) : la vente ouvre la
     conversation avec le message déjà écrit, à relire ; c'est la main qui
     l'envoie, et rien ici ne le sait. `envoyeLe` ne s'écrit que sur le chemin
     qui envoie lui-même (la fenêtre, `envoi-de-la-piece`). Le jeton posé
     porte `creeLe` : la pièce reprise dit « préparé à HH:MM ». */
  const envoieLeLienRegler = async () => {
    if (!peutEnvoyerLeLien || !rituelChoisi || occupe || demandeEnVol) return;
    const p = await emetLaPieceDuServeur('lien');
    if (!p.ok) { toast(`Le lien n’est pas parti : ${p.erreur ?? 'raison inconnue'}.`); return; }
    const jeton = poseLeLienDeReglement(rituelChoisi.id);
    if (!jeton) { toast('Le lien n’a pas pu se poser : le rendez-vous est introuvable sur ce poste.'); return; }
    const tete = posPayer ?? posClient;
    const msg = signeLeMessage(`${maisonNom()}\n${motDuLienRegler(appelDe(tete ?? {}), fmtMoney(resteApresParts, currency), adresseDuLien(jeton))}`);
    const chemin = cheminDeLaConversation(telDuLien, msg) ?? '/conversations';
    navigate(chemin);
  };

  /* `mndPay` : la demande que FedaPay vient de confirmer. C'est ELLE qui ferme
     le ticket (le panneau appelle ce geste), avec le montant réellement payé,
     sa caisse et son moyen. Sans elle, le moyen choisi règle le reste. */
  const checkout = async (mndPay?: DemandeMndPay, partiel = false, nonPaye = false) => {
    /* LA VENTE LIBRE SANS ENCAISSEMENT — 19 décembre 2026. Le troisième
       paramètre est le geste exprès « Enregistrer non payé » : une vente à
       part, une cliente dans sa fiche, aucun argent, aucune part, aucun avoir,
       aucun pourboire. Le reste du chemin est celui de la vente libre : les
       remises, le code, le soin offert et le stock suivent la vente ; seuls
       les versements, la caisse et le reçu se taisent. La pièce naît
       « envoyée » avec tout son dû, puis son lien « Régler » part. */
    const venteNonPayee = nonPaye && !mndPay && !partiel;
    if (ticketVide || devisMissing.length > 0) return;
    if (venteNonPayee) {
      if (apptToSettle || rituelChoisi || resteDePiece || genreV5 || verrou || pieceEmise || !posClient
        || parts.length > 0 || posAvoir > 0 || pourboire > 0 || fxOnEff || ticket.acompteXof > 0) return;
    } else {
      if (pay === MND && !mndPay) return;
      /* LE TICKET VERROUILLÉ (V2) : sa pièce est émise pour le serveur, rien ne
         s'encaisse d'un bouton ; « Rouvrir » reprend la pièce (V3). Un moyen du
         serveur touché n'écrit rien non plus : son panneau fait la demande. */
      if (verrou || (optionServeur && !mndPay)) return;
      /* LE PAIEMENT EN PARTIE (V3) : les parts posées s'écrivent, le reste attend
         sur la pièce ; il ne demande alors ni moyen, ni trace, ni monnaie. */
      if (partiel && (!!mndPay || !partielPossible)) return;
      /* UN GENRE DE V5 (une échéance, une carte, un avoir) : ni FedaPay, ni
         paiement en partie, ni parts ; un moyen que le genre refuse (MTN noté,
         le terminal) ne s'encaisse pas, sa raison est dite ; un refus déjà dit
         se rouvre d'abord. */
      if (genreV5 && (mndPay || partiel || parts.length > 0 || moyenRefuseV5 || avisV5 || montantV5 <= 0)) return;
    }
    const resteDuGeste = venteNonPayee ? 0 : partiel ? 0 : resteApresParts;
    if (!mndPay && resteDuGeste > 0 && !traceDuMoyenOk) return;
    /* Rien de choisi, ou des espèces qui ne couvrent pas le dû : on n'encaisse pas. */
    if (!mndPay && resteDuGeste > 0 && (!pay || especesCourtes)) return;
    /* Le pourboire seul d'une pièce soldée entre dans la caisse du moyen choisi : sans moyen, rien (A2). */
    if (!mndPay && pourboireSansMoyen) return;
    /* L'argent que la pièce porte et que le carnet ignore s'inscrit d'abord (V3). */
    if (!mndPay && horsCarnet > 0) return;
    /* Sur un rituel figé, la Gamme seule : une prestation se retire d'abord ;
       une pièce qui a changé se rouvre d'abord (relecture du 3 décembre 2026). */
    if (!mndPay && (horsGamme.length > 0 || !!avisDeLaReprise)) return;
    /* Des parts qui dépassent le net (il a baissé après elles) : on en retire une d'abord. */
    if (!mndPay && partsDebordent) return;
    /* « Qui encaisse ? » d'abord, quand le poste ne le sait pas (P2). La
       confirmation de FedaPay, elle, n'attend pas : l'argent est déjà là.
       La vente non payée n'a rien à encaisser : elle ne demande pas de main. */
    if (!venteNonPayee && !mndPay && quiManque) return;
    /* Une part se vérifie encore (sa référence MTN) : elle se pose d'abord. */
    if (!mndPay && prouveEnCours) return;
    if (submitting.current) return;
    submitting.current = true;
    /* La génération de la vente au toucher : quittée pendant l'attente, elle ne s'écrit pas. */
    const gen = generation.current;
    if (!mndPay) setEncaisseEnCours(true);
    try {
    /* LA GARDE DE LA VENTE (P5, L15) : un rendez-vous réglé pendant la vente
       ne s'encaisse pas une seconde fois. Juste avant d'écrire, le serveur
       est relu (cinq secondes au plus) ; sans réponse, on écrit comme avant,
       et on le dit. Un refus n'écrit RIEN, pas même la caisse à naître. */
    let avisDeLaGarde: string | undefined;
    /* La même garde pour le reste d'une facture (V4) : sa pièce, relue seule. */
    const veilleArmee = (!!apptToSettle && veille?.rdvId === apptToSettle)
      || (!apptToSettle && !!resteDePiece && veilleDeLaPiece?.pieceId === resteDePiece.piece.id);
    if (!mndPay && veilleArmee) {
      if (venteFermee) return;
      const verdict = await relisEtJugeLaVente();
      if (generation.current !== gen) return;
      if (verdict && laVenteEstFermee(verdict)) { setVerdictRelu(verdict); return; }
      if (verdict?.k === 'inconnu') avisDeLaGarde = ditLaVente(verdict, (n) => fmtMoney(n, currency)) ?? undefined;
    }
    /* FedaPay confirme une demande partie avant que la vente se ferme :
       l'argent est pris, la vente s'écrit, et « Encaissé » le dit. */
    if (mndPay && venteFermee) avisDeLaGarde = ditLeDoubleReglement(verdictDeLaVente) ?? undefined;
    /* LA PIÈCE SE RELIT AVANT TOUTE ÉCRITURE (relecture du 3 décembre 2026,
       V3) : APRÈS la garde de la vente, AVANT la référence MTN, la veille et
       la caisse à naître. Une pièce qui a changé, ou qui est NÉE pendant la
       vente (le ticket portait encore les prestations du rituel, ou la vente
       d'avant écrivait une pièce jumelle) : rien ne s'écrit, la veille reste,
       et on le dit. FedaPay, lui, a déjà pris l'argent : il s'inscrit sur la
       pièce telle qu'elle est, et « Encaissé » le dit. */
    let lue = relisLaPiece();
    if (lue.aChange && !mndPay) { setAvisDeLaReprise(ditLaPieceChangee(rituelFige?.piece, lue.pieceRelue)); return; }
    /* ══ UNE ÉCHÉANCE, UNE CARTE CADEAU, UN AVOIR À VERSER — 14 décembre 2026
       (Portes, V5, écran E). Le bloc « Le paiement » a dit le moyen, la caisse
       du moyen, la date (celle du jour, sauf la direction : D8), qui encaisse.
       Chaque genre garde son écrivain, sous l'identifiant réservé à
       l'ouverture (`idDuGeste`) ; aucune pièce ne naît ici. « Elle l'a déjà
       envoyé » et les moyens du serveur sont refusés plus haut. */
    if (genreV5) {
      if (!pay || !idDuGeste) return;
      const clientV5 = branchClients.find((c) => c.id === clientId);
      /* MTN NOTÉ ET KKIAPAY, ROUVERTS (vague C, 17 décembre 2026) : la référence
         est gardée au serveur pour le porteur du crédit, JUSTE AVANT que son
         écrivain écrive (`gardeLaReference`) ; sa trace s'écrit alors avec lui. */
      const fournV5 = fournisseurDe(famPay);
      let traceV5 = famPay && !fournV5 ? traceAEcrire(famPay, traceCaisse) : undefined;
      const porteurV5 = fournV5 ? porteurDuCredit(genreV5, { idDuGeste, compte: posAccount }) : null;
      const gardeLaReference = async (): Promise<boolean> => {
        if (!fournV5) return true;
        if (!porteurV5) { setMessageMtn('Ce crédit n’a pas encore de quoi garder sa référence (sa fiche, sa carte) : rien n’a été écrit.'); return false; }
        const t = await prouveLaReferenceDuCredit(fournV5, porteurV5, gen);
        if (!t || generation.current !== gen) return false;
        traceV5 = t;
        return true;
      };
      /* Écrit : la référence est à lui, elle ne se rend plus à l'abandon. */
      const referenceEcrite = () => { if (porteurV5) reserveesDuCredit.current.delete(porteurV5.versementId); };
      const caisseV5 = activeCashbox || caisseParDefaut(cashboxes, branch.id, currency)?.name || 'Caisse principale';
      const naitLaCaisse = () => { if (caisseANaitre) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre)); };
      setVeille(null);
      setVeilleDeLaPiece(null);
      setWaHint(null);
      setRecuHint(null);
      /* ── L'ÉCHÉANCE : la RPC écrit le contrat et sa pièce. ── */
      if (genreV5.genre === 'echeance') {
        if (!formuleV5) { setAvisV5('Ce contrat n’est plus sur ce poste : rien n’a été écrit.'); return; }
        /* LA GARDE L15 SUR LA FORMULE (contre-relecture du 15 décembre 2026,
           constat 6) : le CONTRAT se relit au serveur (ses versements, la pièce
           qu'il nomme), puis sa pièce si elle était connue à l'ouverture et n'a
           pas changé. Un versement posé ailleurs, sur le contrat ou sur une
           pièce neuve que le serveur vient de créer, ferme le bouton ; le
           versement de cette vente (`idDuGeste`, un second essai) ne compte pas. */
        if (veilleDeLaFormule) {
          const contratLu = await relisLeContrat(genreV5.subId);
          if (generation.current !== gen) return;
          if (!contratLu.lu) {
            avisDeLaGarde = [avisDeLaGarde, 'Le contrat de la formule n’a pas pu être relu (hors ligne, ou sans réponse) : le serveur, lui, ne verse jamais deux fois le même identifiant.'].filter(Boolean).join(' ');
          } else {
            const pieceDuContrat = contratLu.contrat?.invoiceId ?? veilleDeLaFormule.pieceId;
            const pieceLue = veilleDeLaFormule.pieceConnue && veilleDeLaFormule.pieceId && pieceDuContrat === veilleDeLaFormule.pieceId
              ? await relisLaPieceSeule<Invoice>(veilleDeLaFormule.pieceId) : null;
            if (generation.current !== gen) return;
            const arrives = versementsArrivesSurLaFormule({
              connus: veilleDeLaFormule.connus, idDuGeste,
              contrat: contratLu.contrat?.payments ?? [],
              piece: pieceLue?.lu && pieceLue.piece ? invoiceReglements(pieceLue.piece) : [],
            });
            if (arrives.ids.length) {
              setAvisV5(`${fmtMoney(arrives.montantXof, currency)} sont arrivés sur la formule pendant la vente : rien n’a été écrit. Rouvrez la vente pour voir ce qui reste.`);
              return;
            }
          }
        }
        if (!(await gardeLaReference())) return;
        const versement: VersementDuComptoir = {
          id: idDuGeste, date: dateVente, montantXof: montantV5, moyen: pay,
          cashbox: caisseV5,
          note: `Abonnement${traceV5 ? ` · ${traceDite(traceV5)}` : ''}`,
          source: 'comptoir',
          ...(quiEcrit ? { encaissePar: quiEcrit } : {}),
        };
        /* EN VOL (M1) : la vente quittée pendant l'écriture ne rend pas la
           référence ; la réponse venue, un échec la rend. */
        if (porteurV5) enVol.current.add(porteurV5.versementId);
        const r = await verseSurLAbonnement(genreV5.subId, versement);
        if (porteurV5) enVol.current.delete(porteurV5.versementId);
        if (generation.current !== gen) {
          if (porteurV5 && fournV5 && !r.ok) void libereLaReferenceDuCredit(fournV5, porteurV5.versementId);
          return;
        }
        /* UN REFUS DU SERVEUR (constat 2) : il a peut-être écrit quand même (un
           5xx après l'écriture, un délai non reconnu) ; l'identifiant reste,
           « Réessayer » le renvoie avec le même montant et le même moyen. */
        if (!r.ok) {
          setAvisV5(r.erreur);
          setRefusDuServeur(true);
          setPremierEssaiV5((p) => p ?? { montantXof: montantV5, moyen: pay });
          return;
        }
        referenceEcrite();
        naitLaCaisse();
        /* LE REÇU NE PART QU'AVEC LA PIÈCE QUE REND LA RPC, écrite (ni en
           attente, ni déjà inscrite), et présente sur ce poste ; sinon on le dit. */
        if (r.pieceId && !r.enAttente && !r.deja && envoyerRecu && clientV5?.phone && clientV5.sansPapiersWa !== true) {
          const piece = piecesDeLaMaison().find((p) => p.id === r.pieceId);
          if (!piece) setRecuHint('La pièce de la formule arrive du serveur : le reçu s’envoie depuis Factures.');
          else {
            /* LE REÇU SUR CE QU'ON SAIT (constat 3) : la pièce du poste n'a pas
               encore reçu ce versement ; le déjà reçu est celui d'AVANT lui, et
               la pièce est soldée si ce déjà reçu et ce versement couvrent le total. */
            const recu = recuDeLEcheance({ payments: invoiceReglements(piece), idDuGeste, montantXof: montantV5, totalXof: invoiceTotal(piece) });
            const receiptV5: InvoicePdfData = {
              kind: 'facture', number: piece.number, houseName: branch.name,
              houseSub: branch.city ? `${branch.city} · l'art de la couronne` : undefined,
              date: fmtDateFr(piece.date), legal: maisonRaisonDuPdfAu(piece.date),
              clientName: clientV5.name, clientPhone: clientV5.phone,
              lines: piece.lines.map((l) => ({ label: libelleDit(l.label, services), qty: l.qty, unit: fmtMoney(l.unitXof, currency), total: fmtMoney(Math.round(ligneNetXof(l)), currency) })),
              subtotal: fmtMoney(Math.round(piece.lines.reduce((s, l) => s + ligneNetXof(l), 0)), currency),
              total: fmtMoney(invoiceTotal(piece), currency),
              deposit: recu.dejaAvantXof > 0 ? `− ${fmtMoney(recu.dejaAvantXof, currency)}` : undefined,
              payment: pay,
              status: recu.soldee ? 'payée' : 'envoyée',
            };
            void envoieLeRecu({
              client: { ...clientV5, branchId: clientV5.branchId }, pdf: receiptV5, montant: fmtMoney(montantV5, currency), jourIso: dateVente,
              parQui: session?.user?.email ?? undefined,
              cleUnique: cleDuRecu({ pieceId: piece.id, reprise: true, versementId: idDuGeste }),
            }).then((x) => {
              if (x.ok && !x.enAttente && !enRouteAilleurs(x)) noteLaPiecePartie(piece.id, { partieLe: x.quand ?? new Date().toISOString(), modele: MODELE_RECU, ...(x.deja ? { dAilleurs: true as const } : { parQui: session?.user?.email ?? undefined }) });
              setRecuHint(x.ok
                ? (x.enAttente ? 'Reçu gardé : il partira sur son WhatsApp au retour du réseau.'
                  : enRouteAilleurs(x) ? 'Un autre poste envoie ce reçu en ce moment : rien de plus n’est envoyé.'
                    : x.deja ? 'Reçu déjà parti sur son WhatsApp depuis un autre poste.' : 'Reçu envoyé sur son WhatsApp.')
                : `Reçu non envoyé : ${x.erreur}`);
            });
          }
        }
        setReussite({
          montant: fmtMoney(montantV5, currency),
          detail: phraseEncaissee('echeance', {
            montantXof: montantV5, moyen: pay, caisse: caisseV5, cliente: clientV5?.name, nomDeLaFormule: formuleV5.nom, reference: formuleV5.reference,
            issue: { enAttente: r.enAttente, deja: r.deja },
          }, (n) => fmtMoney(n, currency)),
          invoiceId: r.pieceId ?? '', clientId: clientV5?.id ?? '', serviceIds: [], jour: dateVente, longueur,
          ...(avisDeLaGarde ? { avisDeLaGarde } : {}),
        });
        remetsLaVenteANeuf();
        return;
      }
      /* ── LA CARTE CADEAU : `encaisseLaCarte` (le crédit `idDuCredit`, idempotent) ou `vendsUneCarte`. Aucune pièce. ── */
      if (genreV5.genre === 'carte') {
        const o = { montantXof: montantV5, cashbox: caisseV5, methode: pay };
        const registre = cartesCadeauxStore.get();
        const dejaLa = registre.find((c) => c.id === (genreV5.carteId ?? idDuGeste));
        if (dejaLa && dejaLa.statut !== 'a-regler') { setAvisV5(`Cette carte est déjà ${dejaLa.statut === 'annulee' ? 'écartée' : 'réglée'} : rien n’a été écrit deux fois.`); return; }
        if (genreV5.carteId && !dejaLa) { setAvisV5('Cette carte n’est plus sur ce poste : rien n’a été écrit.'); return; }
        if (!(await gardeLaReference())) return;
        /* La preuve du paiement au bout de la note du crédit (« MTN réf. … », « KkiaPay … »). */
        if (traceV5) Object.assign(o, { suite: traceDite(traceV5) });
        naitLaCaisse();
        let code: string;
        let pour = dejaLa?.pour ?? carteNeuveV5?.pour ?? '';
        if (dejaLa) code = encaisseLaCarte(dejaLa, o);
        else {
          const n = genreV5.neuve;
          const neuve: CarteCadeau = {
            id: idDuGeste, branchId: branch.id, creeLe: new Date().toISOString(), origine: 'trone', objet: 'montant', modele: 'medaillon',
            pour: n?.pour ?? '', de: n?.de || clientV5?.name || '', remise: n?.remise ?? 'numerique', telephone: n?.telephone || clientV5?.phone || '',
            statut: 'a-regler', ...(n?.mot ? { mot: n.mot } : {}),
          };
          pour = neuve.pour;
          code = vendsUneCarte(neuve, o);
          /* Vendue : la carte neuve suivante de cette cliente prend un autre identifiant. */
          if (cleDeLaCarteNeuve.current) { try { localStorage.removeItem(cleDeLaCarteNeuve.current); } catch { /* rien */ } cleDeLaCarteNeuve.current = ''; }
        }
        referenceEcrite();
        setReussite({
          montant: fmtMoney(montantV5, currency),
          detail: phraseEncaissee('carte', { montantXof: montantV5, moyen: pay, caisse: caisseV5, cliente: clientV5?.name, code, pour }, (n) => fmtMoney(n, currency)),
          invoiceId: '', clientId: clientV5?.id ?? '', serviceIds: [], jour: dateVente, longueur,
          ...(avisDeLaGarde ? { avisDeLaGarde } : {}),
        });
        remetsLaVenteANeuf();
        return;
      }
      /* ── L'AVOIR À VERSER : le dépôt du registre, à identifiant stable ; la Cagnotte abondée une fois. Aucune pièce. ── */
      if (!posAccount || !clientV5) { setAvisV5('Sa fiche n’est plus sur ce poste : rien n’a été écrit.'); return; }
      /* LE FOYER VISÉ PAR COMPTES (constat 9) : l'avoir va sur CE compte famille, ou nulle part. */
      const refusDuFoyer = foyerRefuse(genreV5.foyerId, posAccount);
      if (refusDuFoyer) { setAvisV5(refusDuFoyer); return; }
      if (!(await gardeLaReference())) return;
      /* La preuve du paiement dans la note du dépôt ; « Cagnotte du Foyer » garde la tête quand elle y va (le registre la remplacerait sinon). */
      const noteDuDepot = traceV5 ? [genreV5.cagnotteId ? NOTE_CAGNOTTE : '', traceDite(traceV5)].filter(Boolean).join(' · ') : '';
      const fxV5 = fxOnEff && fxAmount > 0 ? { code: fxCodeEff, rate: fxRateNum, amount: fxAmount } : undefined;
      const soldeAvant = creditBalanceOf(creditMovementsStore.get(), posAccount);
      let pose = false;
      creditMovementsStore.set((prev) => {
        const d = depotDeLAvoir(prev, {
          id: idDuGeste, branchId: branch.id, holder: posAccount, amountXof: montantV5, date: dateVente, cashbox: caisseV5, method: pay,
          ...(quiEcrit ? { encaissePar: quiEcrit } : {}), ...(fxV5 ? { fx: fxV5 } : {}), ...(genreV5.cagnotteId ? { cagnotteId: genreV5.cagnotteId } : {}),
          ...(noteDuDepot ? { note: noteDuDepot } : {}),
        });
        pose = d.pose;
        return d.registre;
      });
      /* Posé, ou déjà là sous son identifiant : le dépôt porte la référence. */
      referenceEcrite();
      if (!pose) { setAvisV5('Ce versement était déjà inscrit sur son avoir : rien n’a été écrit deux fois.'); return; }
      naitLaCaisse();
      /* LE DERNIER VERSEMENT POSE L'AJOUT DE LA MAISON, dans le même geste ; rejoué, jamais deux fois. */
      const ajoutPose = genreV5.cagnotteId ? poseLAjoutSiVerse(genreV5.cagnotteId, dateVente) : false;
      const cagnotteComplete = cagnotteV5 ? etatDeLaCagnotte(cagnotteV5, creditMovementsStore.get()).complete : false;
      setReussite({
        montant: fmtMoney(montantV5, currency),
        detail: phraseEncaissee('verser-avoir', {
          montantXof: montantV5, moyen: pay, caisse: caisseV5, cliente: clientV5.name, soldeApresXof: soldeApresLeDepot(soldeAvant, montantV5), cagnotteComplete, ajoutPose,
        }, (n) => fmtMoney(n, currency)),
        invoiceId: '', clientId: clientV5.id, serviceIds: [], jour: dateVente, longueur,
        ...(avisDeLaGarde ? { avisDeLaGarde } : {}),
      });
      remetsLaVenteANeuf();
      return;
    }
    /* « ELLE L'A DÉJÀ ENVOYÉ » (P6) : la référence MTN du reste se réserve
       au serveur APRÈS la garde de la vente et AVANT d'écrire, pour
       l'identifiant tiré d'avance (`idDuReste`). Un refus n'écrit rien et
       nomme la pièce ; sans référence, le mot seul. */
    let traceDuReste = !mndPay && famPay && famPay !== 'momo' ? traceAEcrire(famPay, traceCaisse) : undefined;
    /* La capture lue a donné ce moyen : le versement qui ferme le ticket porte sa note (vague C). */
    const noteDuReste = !mndPay && captureLue && captureLue.methode === pay ? captureLue.note : undefined;
    if (!mndPay && resteDuGeste > 0 && famPay === 'momo') {
      const m = await prouveLeMtnNote(traceCaisse.momo, idDuReste, gen);
      if (!m || generation.current !== gen) return;
      traceDuReste = { momo: m };
      /* La pièce a pu changer pendant la réservation : relue encore. Changée,
         la référence réservée pour elle se rend, et rien ne s'écrit. */
      lue = relisLaPiece();
      if (lue.aChange) {
        if (reservees.current.has(idDuReste)) { reservees.current.delete(idDuReste); void libereLaReference(idDuReste); }
        setAvisDeLaReprise(ditLaPieceChangee(rituelFige?.piece, lue.pieceRelue));
        return;
      }
    }
    /* Ce que la vente écrit maintenant est à elle : la veille s'arrête. */
    setVeille(null);
    setVeilleDeLaPiece(null);
    /* La caisse du paiement naît au premier argent qui y entre (21 octobre
       2026 ; le chèque le faisait depuis le 18). */
    if (caisseANaitre && !mndPay && pay && !venteNonPayee) cashboxesStore.set((prev) => poseLaCaisse(prev, caisseANaitre));
    const client = branchClients.find((c) => c.id === clientId);
    const grossXof = lines.reduce((s, l) => s + l.unit * l.qty, 0);
    /* LES FRAIS DE CARTE DU TERMINAL (P6, revue du lot, 1.4) : ceux des parts,
       puis ceux du reste quand c'est la Maison qui les ajoute. FedaPay les
       compte dans sa demande ; l'argent en devise n'en porte pas. */
    const fraisDuReste = !venteNonPayee && !mndPay && !partiel && fraisDuPaiement?.qui === 'maison' && optionDuPay === 'terminal' ? fraisDuPaiement.fraisXof : 0;
    const totalFrais = parts.reduce((n, x) => n + (x.fraisCarteXof ?? 0), 0) + fraisDuReste;
    const lignesDesFrais = totalFrais > 0 ? [ligneDesFraisDeCarte(totalFrais, `il-frais-${uid()}`, tauxDe(settings.frais, 'carteTerminalPct'))] : [];
    const lignesDuTicket = lines.map((l) => figeLaLigne(ligneFacture(l.n, l.unit, l.qty, l.discEff), null));
    /* La remise en % de la pièce porte sur toutes ses lignes : avec des frais
       de carte, elle s'écrit en francs, pour ne jamais mordre sur eux (le total
       de la pièce reste le net du ticket, plus les frais). */
    const remisePctEnFrancs = totalFrais > 0 && ticket.remisePct > 0
      ? ((sous: number) => sous - Math.round(sous * (1 - ticket.remisePct / 100)))(lignesDuTicket.reduce((s, l) => s + ligneNetXof(l), 0))
      : 0;
    const montantFinal = mndPay ? mndPay.montantXof : resteApresParts;
    /* Les parts et l'avoir règlent tout (contre-relecture du 3 décembre
       2026) : la pièce dit le moyen et la caisse de sa première part, pas un
       moyen qui n'a rien reçu. */
    const partsReglentTout = !mndPay && resteApresParts === 0 && parts.length > 0;
    const methodeFinale: PaymentMethod = mndPay ? moyenDeLaPiece(mndPay) : partsReglentTout ? parts[0].methode : pay;
    const caisseFinale = mndPay ? CAISSE_MND_PAY : partsReglentTout ? (parts[0].caisse ?? '') : activeCashbox;
    /* Le pourboire que FedaPay a fait payer, quand c'est lui qui ferme : la
       case a pu changer entre la demande et le vert. */
    const pourboireRecu = venteNonPayee ? 0 : mndPay ? Math.max(0, Math.round(mndPay.pourboireXof ?? 0)) : pourboire;
    const avecPourboire = !venteNonPayee && pourboireRecu > 0 && beneficiaires.length > 0;
    /* ══ LE RESTE D'UNE FACTURE SANS RENDEZ-VOUS — 10 décembre 2026 (Portes, V4, écran E) ══
       Le versement s'inscrit sur la pièce tenue depuis l'ouverture (relue dans
       le registre entier : `relisLaPiece`, plus haut, APRÈS la garde L15),
       par `repriseDeLaPiece` à partir d'`invoiceReglements` (JAMAIS
       d'`inv.payments` : le versement fabriqué `ip-<id>` d'une vieille pièce
       serait effacé), remplacée par son identifiant (`verseSurLaPiece`). Ses
       lignes restent les siennes ; le statut suit l'argent (`invoiceSoldee`),
       jamais le statut écrit ; le reflet (moyen, caisse) est celui du premier
       versement ; l'avoir s'ADDITIONNE, et son mouvement « usage » nomme la
       pièce. Aucune ligne, aucun stock, aucun rituel honoré : rien de tout
       cela n'est à cette vente. Le rendez-vous lié, s'il en est un, reçoit
       les mêmes versements (`estLieALaPiece`, `inscritAuCarnet` : l'Avoir
       compris). Une clé de reçu par versement (`cleDuRecu`). */
    if (resteDePiece && !rituelChoisi) {
      const pieceRelue = lue.pieceRelue;
      /* FedaPay a déjà pris l'argent : il s'inscrit sur la pièce telle qu'elle est maintenant, et « Encaissé » le dit. */
      if (lue.aChange && mndPay) avisDeLaGarde = [avisDeLaGarde, 'La facture a changé pendant la vente : le paiement FedaPay s’y inscrit tel qu’il est arrivé, regardez son reste.'].filter(Boolean).join(' ');
      const heure = heureDuComptoir();
      const fxDuJour = !mndPay && fxOnEff && fxAmount > 0 ? { code: fxCodeEff, rate: fxRateNum, amount: fxAmount } : undefined;
      /* Un versement par nature d'argent : le comptant (ou la demande FedaPay),
         puis l'avoir { Avoir, aujourd'hui, « Réglé par avoir, crédit du
         compte » } ; aucun acompte (la pièce porte déjà le sien). */
      const parNatureP = versementsDuTicket({
        nouvelId: () => `ip-${uid()}`, date: dateVente, time: heure, encaissePar: quiEcrit,
        comptantXof: mndPay ? 0 : resteDuGeste, moyen: pay, caisse: activeCashbox || undefined, idDuComptant: idDuReste,
        ...(traceDuReste ? { trace: traceDuReste } : {}),
        ...(noteDuReste ? { note: noteDuReste } : {}),
        fx: fxDuJour, avoirXof: posAvoir, acompteXof: 0, reprise: true,
      });
      const versementsP: InvoicePayment[] = [
        ...versementsDesParts(parts, { date: dateVente, time: heure, encaissePar: quiEcrit, demandes: [] }),
        ...(mndPay ? [versementDeLaDemande(mndPay, quiEcrit)] : parNatureP.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir')),
        ...parts.filter((x) => (x.fraisCarteXof ?? 0) > 0).map((x): InvoicePayment => ({
          id: `ip-${uid()}`, date: dateVente, amountXof: x.fraisCarteXof!, method: x.methode,
          ...(x.caisse ? { cashbox: x.caisse } : {}), ...(x.trace ? { trace: x.trace } : {}),
          note: NOTE_FRAIS_DE_CARTE, time: heure, ...(quiEcrit ? { encaissePar: quiEcrit } : {}),
        })),
        ...(fraisDuReste > 0 ? [{
          id: `ip-${uid()}`, date: dateVente, amountXof: fraisDuReste, method: pay,
          ...(activeCashbox ? { cashbox: activeCashbox } : {}), ...(traceDuReste ? { trace: traceDuReste } : {}),
          note: NOTE_FRAIS_DE_CARTE, time: heure, ...(quiEcrit ? { encaissePar: quiEcrit } : {}),
        } as InvoicePayment] : []),
        ...parNatureP.filter((v) => v.method === 'Avoir'),
      ];
      const inv = repriseDeLaPiece(pieceRelue ?? resteDePiece.piece, {
        lignesDuRituel: null, fraisEnPlus: lignesDesFrais, versements: versementsP,
        avoirXof: posAvoir, pourboireXof: avecPourboire ? pourboireRecu : 0, ...(fxDuJour ? { fx: fxDuJour } : {}),
      });
      setInvoices((prev) => verseSurLaPiece(prev, inv));
      /* Les références MTN réservées pour cette facture sont écrites : plus rien à libérer. */
      reservees.current.clear();
      if (avecPourboire) addTipPartage(beneficiaires, pourboireRecu, dateVente, client?.name ?? undefined, inv.id);
      /* LE RENDEZ-VOUS LIÉ SUIT (V4) : les versements de ce passage, sous leur
         identifiant, qui nomment la pièce ; `paidXof` les compte ; l'Avoir
         compris (`horsDuRituel` ne l'écarte pas). */
      /* UN SEUL rendez-vous, de la maison, non annulé (contre-relecture du
         14 décembre 2026, constat 4) ; l'identifiant seul apparie (constat 2 :
         deux versements du même montant le même jour entrent tous deux). */
      const suit = rendezVousQuiSuitLaPiece(appointmentsStore.get(), inv, branch.id);
      if (suit.rdv) {
        const duPassage: Invoice = { ...inv, payments: versementsP };
        const lie = suit.rdv.id;
        appointmentsStore.set((prev) => prev.map((a) => (a.id === lie ? (inscritAuCarnet(a, duPassage, { parIdSeul: true })?.rdv ?? a) : a)));
      }
      /* LE REÇU VA AU PAYEUR (décision du 14 décembre 2026, constat 5) : la
         pièce au nom du parent payeur (`forClientId`) s'ouvre sur la cliente
         soignée, mais le papier porte le nom du payeur et part sur SON
         téléphone ; sans sa fiche sur le poste, la soignée. */
      const payeuseP = resteDePiece.piece.forClientId ? branchClients.find((c) => c.id === resteDePiece.piece.clientId) : undefined;
      const destinataireP = payeuseP ?? client;
      /* Avoir consommé : écriture d'usage sur le compte porteur, la pièce nommée
         (une fois par pièce : `avecLUsageDAvoir`, 25 décembre 2026). */
      if (posAvoir > 0 && posAccount) {
        creditMovementsStore.set((prev) => avecLUsageDAvoir(prev, {
          branchId: branch.id, holderType: posAccount.type, holderId: posAccount.id,
          amountXof: posAvoir, date: dateVente, forClientId: clientId || undefined, invoiceId: inv.id,
        }));
      }
      /* LE REÇU DE CE VERSEMENT : sa clé à lui (`cleDuRecu`) ; le reste d'une
         facture d'un autre jour ne prévient pas la cliente (règle du 18 octobre). */
      const argentEntreP = versementsP.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir');
      const argentDuJourP = argentEntreP.filter((v) => !estVersementDeFraisDeCarte(v));
      const moyensDitsP = argentDuJourP.length > 1
        ? argentDuJourP.map((v) => `${v.method} ${fmtMoney(v.amountXof, currency)}`).join(' · ')
        : (argentDuJourP[0]?.method ?? (posAvoir > 0 ? 'Avoir' : inv.payment ?? ''));
      const resteApresP = invoiceResteXof(inv);
      const dejaAvantP = invoiceRegleXof(resteDePiece.piece);
      setWaHint(null);
      setRecuHint(null);
      const recuPermisP = recuAEnvoyer({ jourDuPaiement: dateVente, jourDuRituel: inv.date, aujourdhui: todayIso() });
      if (envoyerRecu && destinataireP?.phone && !recuPermisP) setRecuHint(raisonSansRecu({ jourDuPaiement: dateVente, jourDuRituel: inv.date, aujourdhui: todayIso() }, fmtDateFr));
      if (envoyerRecu && destinataireP?.phone && destinataireP.sansPapiersWa !== true && recuPermisP && argentEntreP.length > 0) {
        const receiptP: InvoicePdfData = {
          kind: 'facture', number: inv.number, houseName: branch.name,
          houseSub: branch.city ? `${branch.city} · l'art de la couronne` : undefined,
          date: fmtDateFr(inv.date), legal: maisonRaisonDuPdfAu(inv.date),
          clientName: destinataireP.name, clientPhone: destinataireP.phone,
          lines: inv.lines.map((l) => ({
            label: libelleDit(l.label, services), qty: l.qty, unit: fmtMoney(l.unitXof, currency), total: fmtMoney(Math.round(ligneNetXof(l)), currency),
          })),
          subtotal: fmtMoney(Math.round(inv.lines.reduce((s, l) => s + ligneNetXof(l), 0)), currency),
          discount: (inv.globalDiscountXof ?? 0) > 0 ? `− ${fmtMoney(inv.globalDiscountXof!, currency)}` : undefined,
          remises: remisesDuPapier(inv, (n) => fmtMoney(n, currency)),
          total: fmtMoney(invoiceTotal(inv), currency),
          deposit: dejaAvantP > 0 ? `− ${fmtMoney(dejaAvantP, currency)}` : undefined,
          tip: avecPourboire ? fmtMoney(pourboireRecu, currency) : undefined,
          payment: moyensDitsP,
          status: inv.status === 'payée' ? 'payée' : 'envoyée',
        };
        void envoieLeRecu({
          client: { ...destinataireP, branchId: destinataireP.branchId }, pdf: receiptP, montant: fmtMoney(argentEntreP.reduce((n, v) => n + v.amountXof, 0), currency), jourIso: dateVente,
          parQui: session?.user?.email ?? undefined,
          cleUnique: cleDuRecu({ pieceId: inv.id, reprise: true, versementId: argentEntreP[0]?.id }),
        }).then((r) => {
          if (r.ok && !r.enAttente && !enRouteAilleurs(r)) noteLaPiecePartie(inv.id, { partieLe: r.quand ?? new Date().toISOString(), modele: MODELE_RECU, ...(r.deja ? { dAilleurs: true as const } : { parQui: session?.user?.email ?? undefined }) });
          setRecuHint(r.ok
            ? (r.enAttente ? 'Reçu gardé : il partira sur son WhatsApp au retour du réseau.'
              : enRouteAilleurs(r) ? 'Un autre poste envoie ce reçu en ce moment : rien de plus n’est envoyé.'
                : r.deja ? 'Reçu déjà parti sur son WhatsApp depuis un autre poste.' : 'Reçu envoyé sur son WhatsApp.')
            : `Reçu non envoyé : ${r.erreur}`);
        });
      }
      const entreP = argentEntreP.reduce((n, v) => n + v.amountXof, 0);
      setReussite({
        montant: fmtMoney(entreP, currency),
        detail: [
          client?.name ?? 'Cliente de passage',
          argentDuJourP.length ? moyensDitsP : (posAvoir > 0 ? 'par avoir' : 'rien à encaisser'),
          argentDuJourP.length === 1 && argentDuJourP[0].cashbox ? `caisse ${argentDuJourP[0].cashbox}` : '',
          `sur la facture ${inv.number}`,
          payeuseP && payeuseP.id !== client?.id ? `reçu à ${payeuseP.name}, qui paie` : '',
          suit.plusieurs ? 'plusieurs rendez-vous nomment cette facture : seul le premier suit' : '',
          posAvoir > 0 && argentDuJourP.length ? `avoir ${fmtMoney(posAvoir, currency)}` : '',
          totalFrais > 0 ? `frais de carte ${fmtMoney(totalFrais, currency)}` : '',
          avecPourboire ? `pourboire ${fmtMoney(pourboireRecu, currency)} pour l’équipe` : '',
          enEspeces && !partiel && monnaie.renduXof > 0 ? `monnaie rendue ${fmtMoney(monnaie.renduXof, currency)}` : '',
          resteApresP > 0 ? `il reste ${fmtMoney(resteApresP, currency)} sur la facture` : 'la facture est soldée',
        ].filter(Boolean).join(' · '),
        invoiceId: inv.id,
        clientId: client?.id ?? '',
        serviceIds: [],
        jour: dateVente,
        longueur,
        ...(avisDeLaGarde ? { avisDeLaGarde } : {}),
      });
      remetsLaVenteANeuf();
      return;
    }
    /* ══ LE RITUEL FIGÉ : LA PIÈCE REPRISE — 3 décembre 2026 (Portes, V3) ══
       Le versement s'inscrit sur la pièce du rituel (`repriseDeLaPiece`,
       remplacée par son identifiant : `verseSurLaPiece`), jamais sur une
       jumelle ; un Moment sans pièce en reçoit une neuve, à sa part. */
    if (rituelFige && rituelChoisi) {
      /* LA PIÈCE RELUE AU MOMENT D'ÉCRIRE (`relisLaPiece`, plus haut), dans le
         registre entier, APRÈS la garde de la vente : celle qu'on tient depuis
         l'ouverture a pu vieillir. Toujours relue, même pour un Moment qui
         n'en avait pas : une pièce née ailleurs pendant la vente ne reçoit
         jamais une jumelle. Changée, rien ne s'est écrit, sauf FedaPay. */
      const rdvRelu = lue.rdvRelu ?? rituelChoisi;
      const pieceRelue = lue.pieceRelue;
      const pieceAChange = lue.aChange;
      /* FedaPay a déjà pris l'argent : il s'inscrit sur la pièce telle qu'elle est maintenant, et « Encaissé » le dit. */
      if (pieceAChange && mndPay) avisDeLaGarde = [avisDeLaGarde, 'La pièce de ce rituel a changé pendant la vente : le paiement FedaPay s’y inscrit tel qu’il est arrivé, regardez son reste.'].filter(Boolean).join(' ');
      /* L'ARGENT À MONTER SE LIT SUR LA PIÈCE ÉCRITE : celle tenue depuis
         l'ouverture, ou, quand FedaPay inscrit sur une pièce qui a changé, la
         pièce telle qu'elle est maintenant (jamais deux fois ce qu'elle porte). */
      const surUneAutre = !!mndPay && pieceAChange && !!pieceRelue;
      const dejaRecuDuGeste = surUneAutre && pieceRelue
        ? lArgentAMonterSurLaPiece(acompteAVerifier && acompteVerifie ? { ...rdvRelu, depositConfirmed: true, depositConfirmedAt: dateVente } : rdvRelu, pieceRelue, dateVente)
        : rituelFige.dejaRecu;
      const aMonterXof = surUneAutre ? dejaRecuDuGeste.reduce((n, d) => n + d.amountXof, 0) : rituelFige.acompteXof;
      const heure = heureDuComptoir();
      const fxDuJour = !mndPay && fxOnEff && fxAmount > 0 ? { code: fxCodeEff, rate: fxRateNum, amount: fxAmount } : undefined;
      /* L'acompte vérifié se date du jour où il a été reconnu (vérifié ici : le jour de la vente). */
      const acompteDate = (rituelLu?.depositConfirmedAt ?? dateVente).slice(0, 10);
      const parNatureR = versementsDuTicket({
        nouvelId: () => `ip-${uid()}`, date: dateVente, time: heure, encaissePar: quiEcrit,
        comptantXof: mndPay ? 0 : resteDuGeste, moyen: pay, caisse: activeCashbox || undefined, idDuComptant: idDuReste,
        ...(traceDuReste ? { trace: traceDuReste } : {}),
        ...(noteDuReste ? { note: noteDuReste } : {}),
        fx: fxDuJour, avoirXof: posAvoir, acompteXof: aMonterXof, acompteDate,
        /* Sur la pièce reprise, l'argent déjà reçu y est : il ne se réécrit pas.
           `dejaRecu` n'y porte que ce qu'elle n'a pas encore (l'acompte
           vérifié, le carnet d'avant elle : `lArgentAMonterSurLaPiece`), qui
           monte chacun à son jour ; un Moment sans pièce, tout son argent. */
        dejaRecu: dejaRecuDuGeste,
      });
      const versementsR: InvoicePayment[] = [
        ...parNatureR.filter((v) => v.method === 'Acompte'),
        ...versementsDesParts(parts, { date: dateVente, time: heure, encaissePar: quiEcrit, demandes: [] }),
        ...(mndPay ? [versementDeLaDemande(mndPay, quiEcrit)] : parNatureR.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir')),
        ...parts.filter((x) => (x.fraisCarteXof ?? 0) > 0).map((x): InvoicePayment => ({
          id: `ip-${uid()}`, date: dateVente, amountXof: x.fraisCarteXof!, method: x.methode,
          ...(x.caisse ? { cashbox: x.caisse } : {}), ...(x.trace ? { trace: x.trace } : {}),
          note: NOTE_FRAIS_DE_CARTE, time: heure, ...(quiEcrit ? { encaissePar: quiEcrit } : {}),
        })),
        ...(fraisDuReste > 0 ? [{
          id: `ip-${uid()}`, date: dateVente, amountXof: fraisDuReste, method: pay,
          ...(activeCashbox ? { cashbox: activeCashbox } : {}), ...(traceDuReste ? { trace: traceDuReste } : {}),
          note: NOTE_FRAIS_DE_CARTE, time: heure, ...(quiEcrit ? { encaissePar: quiEcrit } : {}),
        } as InvoicePayment] : []),
        ...parNatureR.filter((v) => v.method === 'Avoir'),
      ];
      /* L'avoir règle le rituel d'abord ; la Gamme a son propre versement. */
      const versementsDuPassage = separeLaGamme(versementsR, laGammeEnArgent(gammeDuTicketXof, posAvoir, rituelFige.resteXof), () => `ip-${uid()}`);
      const lignesEnPlus = lines.map((l) => figeLaLigne(
        l.kind === 'product' ? ligneProduit(l.key.slice(2), l.n, l.unit, l.qty, l.discEff) : ligneFacture(l.n, l.unit, l.qty, l.discEff), null,
      ));
      const coquille: Invoice = { ...nouvelleFacture({
        /* « envoyée » jusqu'à ce que l'argent la couvre (`repriseDeLaPiece` juge) :
           une coquille « payée » sans versement en recevrait un fantôme à 0 F
           (`invoiceReglements`), qui dirait le moyen de la pièce. */
        branchId: branch.id, serie: 'MND', status: 'envoyée',
        clientId: posPayerId || client?.id || '', forClientId: posPayerId && posPayerId !== clientId ? clientId : undefined,
        date: rituelChoisi.date, lines: [],
      }), id: ticketId, ...(quiEcrit ? { encaissePar: quiEcrit } : {}) };
      const inv = repriseDeLaPiece(pieceRelue ?? coquille, {
        lignesDuRituel: rituelFige.lignes, remiseDuRituelXof: rituelFige.remise,
        libelleDeLaRemise: rituelFige.remise > 0 && rituelChoisi.remiseFamille ? 'Remise famille' : undefined,
        estDeLaGamme, lignesEnPlus, fraisEnPlus: lignesDesFrais, versements: versementsDuPassage,
        avoirXof: posAvoir, acompteXof: aMonterXof, pourboireXof: avecPourboire ? pourboireRecu : 0,
        /* LE POURBOIRE À SON JOUR ET DANS SA CAISSE (contre-relecture V7, A2 et
           A5) : sur une pièce reprise, au jour du geste, dans la caisse de
           l'argent de ce passage ou du moyen choisi ; le merci d'une collecte,
           dans MTN Collection. Jamais au jour du premier versement d'avant. */
        ...(avecPourboire && (pieceRelue || merciDeLaCollecte > 0) ? {
          pourboiresPoses: lesPourboiresDuPassage({
            pourboireXof: pourboireRecu, jour: dateVente, versements: versementsDuPassage,
            merci: merciDeLaCollecte > 0 ? { xof: merciDeLaCollecte, caisse: MTN_COLLECTION } : null,
            caisseDuMoyen: !mndPay && pay && pay !== MND ? activeCashbox || undefined : undefined,
          }),
        } : {}),
        apptId: rituelChoisi.id, ...(fxDuJour ? { fx: fxDuJour } : {}),
      });
      setInvoices((prev) => verseSurLaPiece(prev, inv));
      /* Les références MTN réservées sont écrites : plus rien à libérer. */
      reservees.current.clear();
      if (avecPourboire) addTipPartage(beneficiaires, pourboireRecu, dateVente, client?.name ?? undefined, inv.id);
      /* LE SOIN OFFERT (la remise produit de l'ambassadrice) se consomme avec la pièce. */
      if (soinPose && clientId && cart[soinPose.cle]?.disc === soinPose.disc) {
        const { id: idSoin, genre } = soinPose;
        clientsStore.set((prev) => prev.map((c) => (c.id === clientId
          ? { ...c, soinsOfferts: soinUtilise(c.soinsOfferts, idSoin, inv.number, dateVente, { genre }) }
          : c)));
        setSoinPose(null);
      }
      /* LE RENDEZ-VOUS SUIT : il nomme sa pièce, reçoit ce qui va au rituel (le
         carnet ventile comme la pièce, `pay-…` nommant la pièce), l'acompte
         vérifié et sa date, la Gamme gravée, le prix figé par l'argent. */
      const carnetR = leCarnetDeLaReprise({
        versements: versementsDuPassage, resteDuRituelXof: rituelFige.resteXof, avoirXof: posAvoir, pieceId: inv.id,
        date: dateVente, time: heure, nouvelId: () => `pay-${uid()}`,
      });
      const recuDuRituel = carnetR.recuXof;
      const panierDuTicket: Record<string, number> = {};
      for (const l of lines) if (l.kind === 'product') panierDuTicket[l.key.slice(2)] = (panierDuTicket[l.key.slice(2)] ?? 0) + l.qty;
      appointmentsStore.set((prev) => prev.map((a) => {
        if (a.id !== rituelChoisi.id) return a;
        return {
          ...a,
          /* LE FORFAIT QUI A BOUGÉ (V7) s'écrit sur le rendez-vous, comme la fenêtre : son total, le prix d'aujourd'hui en base.
             Un forfait posé efface les remises, comme la fenêtre (contre-relecture V7, A7). */
          ...(forfaitDuPassage ? { forfait: forfaitDuPassage, discountPct: undefined, discountXof: undefined } : {}),
          invoiceId: inv.id,
          paidXof: (a.paidXof ?? 0) + recuDuRituel,
          ...(recuDuRituel > 0 ? { payments: [...(a.payments ?? []), ...carnetR.lignes] } : {}),
          ...(acompteAVerifier && acompteVerifie ? { depositConfirmed: true, depositConfirmedAt: a.depositConfirmedAt ?? dateVente } : {}),
          ...((a.gamme?.length ?? 0) > 0 && Object.keys(panierDuTicket).length > 0 ? { gamme: graveLesLignesReglees(a.gamme, panierDuTicket, dateVente) } : {}),
          ...prixFigeAuReglement(a, svcById, { settleTotal: recuDuRituel, totalGamme: gammeDuTicketXof }),
          /* LA GAMME AU BON MOMENT (audit B7) : ce que la carte proposait, noté à l'encaissement comme la fenêtre le notait (V7). */
          ...(auBonMoment.length > 0 ? { gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente) } : {}),
        };
      }));
      /* ENCAISSER, C'EST HONORER (13 septembre 2026), en silence : « Encaissé » le dit. */
      if (recuDuRituel > 0) honoreALEncaissement(rituelChoisi.id, svcById, { muet: true, caisse: activeCashbox || undefined });
      /* LE STOCK SUIT LA VENTE, sous l'identifiant de la pièce ; une pièce reprise prend la ligne suivante (`enPlus`, A11). */
      const sansFicheR: typeof lines = [];
      for (const l of lines.filter((x) => x.kind === 'product')) {
        if (!venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id, enPlus: !!pieceRelue })) sansFicheR.push(l);
      }
      /* Les articles à la carte de la boutique des attentions (6 novembre 2026) : ce qui vient d'être vendu sort de leur réserve comptée (la fenêtre le faisait, V7). */
      sortLesArticlesVendus(lines.filter((x) => x.kind === 'product').map((x) => ({ produitId: x.key.slice(2), qty: x.qty })));
      if (sansFicheR.length) {
        productsStore.set((prev) => prev.map((prod) => {
          const l = sansFicheR.find((x) => x.key === `p:${prod.id}`);
          return l ? { ...prod, stock: prod.stock - l.qty } : prod;
        }));
      }
      /* Avoir consommé : écriture d'usage sur le compte porteur (une fois par pièce). */
      if (posAvoir > 0 && posAccount) {
        creditMovementsStore.set((prev) => avecLUsageDAvoir(prev, {
          branchId: branch.id, holderType: posAccount.type, holderId: posAccount.id,
          amountXof: posAvoir, date: dateVente, forClientId: clientId || undefined, invoiceId: inv.id,
        }));
      }
      /* LE REÇU DE CE VERSEMENT : sa clé à lui sur une pièce reprise (`cleDuRecu`). */
      const argentEntreR = versementsDuPassage.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir');
      const argentDuJourR = argentEntreR.filter((v) => !estVersementDeFraisDeCarte(v));
      const moyensDitsR = argentDuJourR.length > 1
        ? argentDuJourR.map((v) => `${v.method} ${fmtMoney(v.amountXof, currency)}`).join(' · ')
        : (argentDuJourR[0]?.method ?? (posAvoir > 0 ? 'Avoir' : inv.payment ?? ''));
      const resteApres = invoiceResteXof(inv);
      const dejaAvant = rituelFige.dejaRecuXof + rituelFige.acompteXof;
      setWaHint(null);
      setRecuHint(null);
      const recuPermisR = recuAEnvoyer({ jourDuPaiement: dateVente, jourDuRituel: rituelChoisi.date, aujourdhui: todayIso() });
      /* LE REÇU VA À LA PAYEUSE (la règle de V4 ; V7 : celle qui offre le
         rituel, le parent payeur) : le papier porte son nom et part sur SON
         téléphone ; sans numéro sur sa fiche, la soignée. */
      const destR = destinataireDuRecu(inv.clientId && inv.clientId !== client?.id ? (branchClients.find((c) => c.id === inv.clientId) ?? clients.find((c) => c.id === inv.clientId)) : undefined, client);
      /* La vraie raison (relecture du 3 décembre 2026) : le reste d'un rituel
         passé, payé aujourd'hui, ne prévient pas la cliente (règle du 18 octobre). */
      if (envoyerRecu && destR?.phone && !recuPermisR) setRecuHint(raisonSansRecu({ jourDuPaiement: dateVente, jourDuRituel: rituelChoisi.date, aujourdhui: todayIso() }, fmtDateFr));
      if (envoyerRecu && destR?.phone && destR.sansPapiersWa !== true && recuPermisR && argentEntreR.length > 0) {
        const receiptR: InvoicePdfData = {
          kind: 'facture', number: inv.number, houseName: branch.name,
          houseSub: branch.city ? `${branch.city} · l'art de la couronne` : undefined,
          date: fmtDateFr(inv.date), legal: maisonRaisonDuPdfAu(inv.date),
          clientName: destR.name, clientPhone: destR.phone,
          lines: inv.lines.map((l) => ({
            label: libelleDit(l.label, services), qty: l.qty, unit: fmtMoney(l.unitXof, currency), total: fmtMoney(Math.round(ligneNetXof(l)), currency),
          })),
          subtotal: fmtMoney(Math.round(inv.lines.reduce((s, l) => s + ligneNetXof(l), 0)), currency),
          discount: (inv.globalDiscountXof ?? 0) > 0 ? `− ${fmtMoney(inv.globalDiscountXof!, currency)}` : undefined,
          remises: remisesDuPapier(inv, (n) => fmtMoney(n, currency)),
          total: fmtMoney(invoiceTotal(inv), currency),
          deposit: dejaAvant > 0 ? `− ${fmtMoney(dejaAvant, currency)}` : undefined,
          tip: avecPourboire ? fmtMoney(pourboireRecu, currency) : undefined,
          payment: moyensDitsR,
          status: inv.status === 'payée' ? 'payée' : 'envoyée',
        };
        void envoieLeRecu({
          client: { ...destR, branchId: destR.branchId }, pdf: receiptR, montant: fmtMoney(argentEntreR.reduce((n, v) => n + v.amountXof, 0), currency), jourIso: dateVente,
          parQui: session?.user?.email ?? undefined,
          cleUnique: cleDuRecu({ pieceId: inv.id, reprise: !!pieceRelue, versementId: argentEntreR[0]?.id }),
        }).then((r) => {
          if (r.ok && !r.enAttente && !enRouteAilleurs(r)) noteLaPiecePartie(inv.id, { partieLe: r.quand ?? new Date().toISOString(), modele: MODELE_RECU, ...(r.deja ? { dAilleurs: true as const } : { parQui: session?.user?.email ?? undefined }) });
          setRecuHint(r.ok
            ? (r.enAttente ? 'Reçu gardé : il partira sur son WhatsApp au retour du réseau.'
              : enRouteAilleurs(r) ? 'Un autre poste envoie ce reçu en ce moment : rien de plus n’est envoyé.'
                : r.deja ? 'Reçu déjà parti sur son WhatsApp depuis un autre poste.' : 'Reçu envoyé sur son WhatsApp.')
            : `Reçu non envoyé : ${r.erreur}`);
        });
      }
      const entreR = argentEntreR.reduce((n, v) => n + v.amountXof, 0);
      setReussite({
        montant: fmtMoney(entreR, currency),
        detail: [
          client?.name ?? 'Cliente de passage',
          argentDuJourR.length ? moyensDitsR : (posAvoir > 0 ? 'par avoir' : 'rien à encaisser'),
          argentDuJourR.length === 1 && argentDuJourR[0].cashbox ? `caisse ${argentDuJourR[0].cashbox}` : '',
          pieceRelue ? `sur la pièce ${inv.number}` : '',
          posAvoir > 0 && argentDuJourR.length ? `avoir ${fmtMoney(posAvoir, currency)}` : '',
          rituelFige.acompteXof > 0 ? `déjà reçu ${fmtMoney(rituelFige.acompteXof, currency)} déduit` : '',
          totalFrais > 0 ? `frais de carte ${fmtMoney(totalFrais, currency)}` : '',
          avecPourboire ? `pourboire ${fmtMoney(pourboireRecu, currency)} pour l’équipe` : '',
          enEspeces && !partiel && monnaie.renduXof > 0 ? `monnaie rendue ${fmtMoney(monnaie.renduXof, currency)}` : '',
          resteApres > 0 ? `il reste ${fmtMoney(resteApres, currency)} sur la pièce` : '',
        ].filter(Boolean).join(' · '),
        invoiceId: inv.id,
        clientId: client?.id ?? '',
        serviceIds: rituelChoisi.serviceIds,
        rituelId: rituelChoisi.id,
        jour: dateVente,
        longueur,
        ...(avisDeLaGarde ? { avisDeLaGarde } : {}),
        /* L'AVIS GOOGLE DE LA PREMIÈRE VENUE (apres-l-encaissement) : le rituel soldé ici. */
        ...((() => {
          const avis = cheminDeLAvisDeLaPremiereVenue({
            soldeIci: recuDuRituel > 0 && inv.status === 'payée', rituel: { ...rituelChoisi, invoiceId: inv.id }, tete: client, piecesDuRituel: [inv.id],
          });
          return avis ? { avisGoogle: avis } : {};
        })()),
      });
      remetsLaVenteANeuf();
      return;
    }
    /* UNE PIÈCE NÉE PENDANT LA VENTE, QUAND FEDAPAY CONFIRME (relecture du
       3 décembre 2026) : sans FedaPay, la vente s'est arrêtée plus haut. Ici
       l'argent est pris : il s'écrit, et « Encaissé » dit la pièce à
       rapprocher. */
    if (mndPay && lue.aChange && lue.pieceRelue) {
      avisDeLaGarde = [avisDeLaGarde, `La pièce ${lue.pieceRelue.number} de ce rituel est née pendant la vente : ce paiement FedaPay a sa propre pièce, à rapprocher dans Factures.`].filter(Boolean).join(' ');
    }
    const piece: Invoice = { ...nouvelleFacture({
      branchId: branch.id,
      serie: 'MND',
      status: venteNonPayee ? 'envoyée' : 'payée',
      /* Compte famille : facture au nom du PARENT PAYEUR, cliente soignée en mention. */
      clientId: posPayerId || client?.id || '',
      clientName: client ? undefined : 'Walk-in',
      forClientId: posPayerId && posPayerId !== clientId ? clientId : undefined,
      /* LA PIÈCE D'UN RITUEL PREND LE JOUR DU RITUEL (revue du lot, 1.1), comme
         la fenêtre et `factureAEnvoyer` : encaissé plus tard, il ne change ni
         de mois ni d'année au chiffre d'affaires. Les versements, eux, gardent
         le jour de la vente : l'argent est entré ce jour-là. */
      date: rituelChoisi?.date ?? dateVente,
      /* La remise de ligne en % s'écrit en francs, arrondie (7 novembre 2026). */
      /* LES FRAIS DU TERMINAL (P6, 1.4) : une ligne de plus, comme la fenêtre ; jamais dans le prix du rituel. */
      lines: [...lignesDuTicket, ...lignesDesFrais],
      /* LES REMISES QUI S'APPLIQUENT, ET ELLES SEULES (10 octobre 2026) : le
         code qui gagne a écarté la remise posée, la pièce ne la porte plus. */
      globalDiscountPct: remisePctEnFrancs > 0 ? 0 : ticket.remisePct,
      /* LA PROMOTION S'ÉCRIT SUR LA PIÈCE, en francs exacts, avec la remise
         manuelle et celle du rendez-vous soldé : c'est `invoiceTotal` qui fait
         foi partout, et le net du ticket doit être celui du papier, au franc
         près. */
      globalDiscountXof: (remisePctEnFrancs + ticket.remiseXof + ticket.remiseDuRendezVousXof + promoXof) || undefined,
      ...(remisePctEnFrancs > 0 && promoXof === 0 ? { discountLabel: `Remise ${ticket.remisePct} %` } : {}),
      /* « ROSE15 · 15 % hors gamme, arrondi au millier » : la cliente lit sur
         quoi porte le code (23 octobre 2026). */
      ...(promoXof === 0 && globalDisc > 0 && ticket.remisePct === 0 ? { discountLabel: `Remise ${globalDisc} %` } : {}),
      ...(promoXof > 0 && codePromo ? { discountLabel: libelleDuCode(codePromo.code, codePromo.remisePct ?? 0, ticket.arrondiXof) }
        : promoXof > 0 && offreCodee ? { discountLabel: libelleDuCode(offreCodee.code ?? normaliseLeCode(codeTape), offreCodee.discountPct ?? 0, ticket.arrondiXof) } : {}),
      fx: !venteNonPayee && !mndPay && fxOnEff && fxAmount > 0 ? { code: fxCodeEff, rate: fxRateNum, amount: fxAmount } : undefined,
      /* Une pièce non payée n'a ni moyen, ni caisse, ni avoir, ni acompte :
         rien n'est entré. Le dû entier reste sur elle. */
      ...(venteNonPayee ? {} : {
        payment: posCashDue > 0 ? methodeFinale : (posAvoir > 0 ? 'Avoir' : methodeFinale),
        cashbox: caisseFinale || undefined,
        avoirXof: posAvoir > 0 ? posAvoir : undefined,
        depositCreditXof: ticket.acompteXof > 0 ? ticket.acompteXof : undefined,
      }),
    }),
    /* L'identifiant réservé du ticket : la demande MND PAY le nomme déjà. */
    id: ticketId,
    /* Le nom touché à « Qui encaisse ? » quand le poste ne le savait pas (P2).
       Rien n'a été encaissé pour une facture non payée : le champ se tait. */
    ...(!venteNonPayee && quiEcrit ? { encaissePar: quiEcrit } : {}),
    ...(avecPourboire ? { tipXof: pourboireRecu } : {}),
    /* Le merci d'une collecte rapprochée est sur le compte MTN : sa caisse est MTN Collection (A5) ; le reste du pourboire suit la règle de la pièce. */
    ...(avecPourboire && merciDeLaCollecte > 0 ? {
      pourboiresPoses: lesPourboiresDuPassage({ pourboireXof: Math.min(pourboireRecu, merciDeLaCollecte), jour: dateVente, versements: [], merci: { xof: merciDeLaCollecte, caisse: MTN_COLLECTION } }),
    } : {}) };
    /* UN VERSEMENT PAR NATURE D'ARGENT — 10 octobre 2026, revue. Sans eux, la
       pièce s'en fabriquait un seul, du net entier, au moyen du comptant :
       50 000 F dont 10 000 F d'avoir, et le tiroir comme la clôture du soir
       attendaient 50 000 F pour 40 000 F reçus. */
    const parNature = versementsDuTicket({
      nouvelId: () => `ip-${uid()}`,
      date: dateVente,
      time: piece.time,
      encaissePar: piece.encaissePar,
      comptantXof: mndPay ? 0 : montantFinal,
      moyen: pay,
      caisse: activeCashbox || undefined,
      idDuComptant: idDuReste,
      ...(traceDuReste ? { trace: traceDuReste } : {}),
      ...(noteDuReste ? { note: noteDuReste } : {}),
      fx: piece.fx,
      avoirXof: posAvoir,
      acompteXof: ticket.acompteXof,
      /* L'acompte vérifié dans la vente (V3) se date du jour de la vente : `rituelLu`. */
      acompteDate: rituelLu?.depositConfirmedAt?.slice(0, 10),
      /* Chaque argent déjà reçu à son jour (10 octobre 2026, reprise). */
      dejaRecu: rituelLu ? lArgentDejaRecu(rituelLu, dateVente) : undefined,
    });
    /* L'ORDRE DE L'ARGENT : ce qui était déjà reçu, les parts du comptoir,
       ce qui ferme le ticket (le moyen choisi, ou la demande MND PAY avec
       l'identifiant de sa demande), puis l'avoir. */
    const versements: InvoicePayment[] = venteNonPayee ? [] : [
      ...parNature.filter((v) => v.method === 'Acompte'),
      ...versementsDesParts(parts, { date: dateVente, time: piece.time, encaissePar: piece.encaissePar, demandes: [] }),
      ...(mndPay ? [versementDeLaDemande(mndPay, piece.encaissePar)] : parNature.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir')),
      /* Les frais de la carte : leur propre versement, même moyen, même caisse,
         même trace que la carte. Fondus dans la part, ils feraient croire à
         un rituel surpayé (comme la fenêtre, 21 novembre 2026). */
      ...parts.filter((x) => (x.fraisCarteXof ?? 0) > 0).map((x): InvoicePayment => ({
        id: `ip-${uid()}`, date: dateVente, amountXof: x.fraisCarteXof!, method: x.methode,
        ...(x.caisse ? { cashbox: x.caisse } : {}), ...(x.trace ? { trace: x.trace } : {}),
        note: NOTE_FRAIS_DE_CARTE, ...(piece.time ? { time: piece.time } : {}), ...(piece.encaissePar ? { encaissePar: piece.encaissePar } : {}),
      })),
      ...(fraisDuReste > 0 ? [{
        id: `ip-${uid()}`, date: dateVente, amountXof: fraisDuReste, method: pay,
        ...(activeCashbox ? { cashbox: activeCashbox } : {}), ...(traceDuReste ? { trace: traceDuReste } : {}),
        note: NOTE_FRAIS_DE_CARTE, ...(piece.time ? { time: piece.time } : {}), ...(piece.encaissePar ? { encaissePar: piece.encaissePar } : {}),
      } as InvoicePayment] : []),
      ...parNature.filter((v) => v.method === 'Avoir'),
    ];
    /* La pièce n'est « payée » que si l'argent la couvre : une demande MND
       PAY faite pour un ticket qu'on a modifié ensuite peut ne pas suffire. */
    const recuXof = versements.reduce((n, v) => n + v.amountXof, 0);
    /* Sur le TOTAL DE LA PIÈCE, frais de carte compris (revue du lot, 1.4) :
       une part trop courte ne passe plus pour « payée ». */
    const pieceReglee = recuXof + 1 >= invoiceTotal(piece);
    const inv: Invoice = { ...piece, ...(versements.length > 0 ? { payments: versements } : {}), ...(pieceReglee ? {} : { status: 'envoyée' as const }) };
    /* REMPLACEMENT PAR IDENTIFIANT, jamais une jumelle (critique 2.5 de V2) :
       si une pièce porte déjà cet identifiant (émise pour le serveur, puis
       la vente passée aux espèces), elle est remplacée, pas doublée. */
    setInvoices((prev) => verseSurLaPiece<Invoice>(prev, inv));
    /* Les références MTN réservées sont écrites : plus rien à libérer. */
    reservees.current.clear();
    /* LE REPAS PAYÉ SEUL (21 décembre 2026) : ses lignes se gravent réglées sur
       le rendez-vous, avec CETTE pièce. Rien d'autre n'y bouge : ni la pièce du
       rituel, ni son prix, ni son état. */
    if (repasDuRdv && !apptToSettle && !venteNonPayee) {
      const panierDuRepas: Record<string, number> = {};
      for (const l of lines) if (l.kind === 'product') panierDuRepas[l.key.slice(2)] = (panierDuRepas[l.key.slice(2)] ?? 0) + l.qty;
      const duMenu = new Set(reglagesRepas.menu.map((x) => x.id));
      appointmentsStore.set((prev) => prev.map((a) => (a.id === repasDuRdv ? { ...a, gamme: graveLeRepas(a.gamme, duMenu, panierDuRepas, dateVente, inv.id) } : a)));
    }
    /* LE POURBOIRE SE PARTAGE ENTRE TOUTE L'ÉQUIPE, comme à l'encaissement
       d'un rituel : une ligne par bénéficiaire, la cliente en note. */
    if (avecPourboire) addTipPartage(beneficiaires, pourboireRecu, dateVente, client?.name ?? undefined, inv.id);

    /* LE CODE SE FERME ICI, ET PAS AVANT. Le consommer au moment où on le
       tape le brûlerait sur un ticket abandonné ; le consommer après
       l'encaissement le laisserait servir deux fois entre les deux gestes.
       Il se ferme quand l'argent entre, avec la pièce qui l'a honoré et le
       nom de qui l'a accepté — c'est ce que la trace devra dire.

       `honoreLeCode` est idempotent, et le déclencheur de 0093 l'est aussi :
       deux caisses qui cliquent ensemble ne remisent pas deux fois. */
    if (promoXof > 0 && codePromo) {
      const ferme = honoreLeCode(codePromo, {
        parQui: session?.user?.email ?? undefined,
        surPiece: inv.number,
        remiseReelleXof: promoXof,
      });
      codesPromoStore.set((prev) => prev.map((c) => (c.id === ferme.id ? ferme : c)));
      setCodeTape('');
    }
    /* Le code d'une offre ne se consomme pas : il vaut pour toutes, tant que l'offre court.
       On vide seulement la case, pour qu'il ne s'applique pas au ticket suivant par oubli. */
    if (promoXof > 0 && offreCodee) setCodeTape('');

    /* LE SOIN OFFERT SE CONSOMME ICI, avec la pièce, et seulement si sa
       ligne est encore offerte : une remise retirée entre-temps le rend. */
    if (soinPose && clientId && cart[soinPose.cle]?.disc === soinPose.disc) {
      const { id: idSoin, genre } = soinPose;
      clientsStore.set((prev) => prev.map((c) => (c.id === clientId
        ? { ...c, soinsOfferts: soinUtilise(c.soinsOfferts, idSoin, inv.number, dateVente, { genre }) }
        : c)));
      setSoinPose(null);
    }

    /* LE RITUEL SOLDE PORTE DESORMAIS SA FACTURE : les ecrans de chiffre
       d'affaires le compteront par elle, et cesseront de le compter aussi par
       le carnet le jour ou il passera « honore ». */
    if (apptToSettle) {
      /* ── LE PAIEMENT SOLDE LE RENDEZ-VOUS — 31 août 2026 ─────────
         « Le paiement doit solder le RDV également » (Yéman). Le ticket ne
         posait que `invoiceId` : le rituel restait « à régler » au Carnet, et
         la Maison lui courait après un argent déjà reçu.

         ON NE SOLDE QUE CE QUI LE CONCERNE : les produits du même ticket ne
         sont pas son rituel. `paidXof` ne compte donc que les lignes de
         PRESTATION, et le versement inscrit au carnet dit la même somme. */
      /* Ce que valent ses prestations au ticket, toutes remises déduites
         (`leTicket`), et la part de l'acompte déjà reçu qui s'y impute. */
      const partNette = ticket.partNetteXof;
      const acompteImpute = ticket.acompteXof;
      const recu = ceQueLeRendezVousRecoit({ partNetteXof: partNette, acompteXof: acompteImpute, avoirXof: posAvoir });
      /* LA REMISE DU COMPTOIR S'ÉCRIT AU RENDEZ-VOUS — 2 octobre 2026. Sans
         elle, un rituel à 80 000 F encaissé 68 000 F avec ROSE15 restait
         « devoir 12 000 F » au Carnet (voir shared/offres-pur). */
      const brutDuRituel = lines
        .filter((l) => l.kind === 'service')
        .reduce((n, l) => n + l.unit * l.qty, 0);
      /* LE PRIX SE FIGE AU PREMIER GESTE D'ARGENT — 9 octobre 2026 : un
         règlement d'avance d'un rendez-vous sans prix enregistre le tarif de
         sa tête, lu sur la ligne encore non honorée, corrigé de ce que le
         ticket dit de ses prestations (montant d'un devis, quantité) : le
         prix figé est celui que le ticket encaisse (`prixAFigerAuTicket`). */
      const auTicket = new Map<string, number>();
      for (const l of lines) {
        if (l.kind === 'service') auTicket.set(l.key.slice(2), (auTicket.get(l.key.slice(2)) ?? 0) + l.unit * l.qty);
      }
      /* LA GAMME DU RENDEZ-VOUS, PAYÉE AU TICKET, SE GRAVE — 24 octobre 2026.
         « Elle a payé 76 000 F hier ; quand j'ouvre son rendez-vous, il reste
         à encaisser 9 000 F pour la Gamme » (Yéman) : le ticket encaissait les
         flacons sans les dire réglés sur le rendez-vous, et « Encaisser le
         rituel » les redemandait. Une ligne se grave quand le ticket en porte
         toute la quantité, comme à l'écran du rituel. */
      const panierDuTicket: Record<string, number> = {};
      for (const l of lines) {
        if (l.kind === 'product') panierDuTicket[l.key.slice(2)] = (panierDuTicket[l.key.slice(2)] ?? 0) + l.qty;
      }
      appointmentsStore.set((prev) => prev.map((a) => {
        if (a.id !== apptToSettle) return a;
        /* TOUJOURS (10 octobre 2026, revue, constat 57) : le ticket pose sa
           pièce sur le rendez-vous sans condition, même pour la Gamme seule ;
           un rendez-vous qui porte une pièce porte aussi son prix. */
        const fige = prixAFigerAuTicket(a, svcById, auTicket);
        /* « ACOMPTE REÇU ET VÉRIFIÉ », coché dans la vente (V3) : le rendez-vous
           le porte désormais, daté du jour où il a été reconnu. */
        const acompteReconnu = acompteAVerifier && acompteVerifie ? { depositConfirmed: true, depositConfirmedAt: a.depositConfirmedAt ?? dateVente } : {};
        /* Le reste d'avant se lit sur le prix figé : c'est contre lui que la
           remise du comptoir se mesure. */
        /* L'acompte imputé au ticket compte des deux côtés : dans ce que le
           ticket vaut, et dans ce que le rendez-vous devait avant lui. */
        /* LE FORFAIT QUI A BOUGÉ (V7) : le rendez-vous le porte avant que la
           remise du comptoir ne se mesure (le total promis, ou reporté, est ce
           qu'il devait) ; il s'écrit sur lui, comme la fenêtre l'écrivait. */
        const aAuForfait = forfaitDuPassage ? { ...a, forfait: forfaitDuPassage } : a;
        const remise = remiseDuComptoirAuRendezVous({
          brutDuRituelXof: brutDuRituel, encaisseXof: partNette, resteAvantXof: apptDueXof({ ...aAuForfait, ...fige, ...acompteReconnu }, svcById) + acompteImpute,
        });
        return {
          ...a,
          /* UN FORFAIT POSÉ EFFACE LES REMISES (la fenêtre, contre-relecture V7,
             A7) : on ne remise pas un prix déjà négocié ; elles reviendraient
             si le forfait était retiré. */
          ...(forfaitDuPassage ? { forfait: forfaitDuPassage, discountPct: undefined, discountXof: undefined } : {}),
          ...acompteReconnu,
          invoiceId: inv.id,
          /* La remise du comptoir s'écrit AVEC son marqueur (10 octobre 2026,
             revue, constat 59) : annuler l'encaissement ou supprimer la pièce
             la retire, sans toucher à une remise posée ailleurs. Sous un
             forfait posé, elle part de zéro (A7). */
          ...remiseDuComptoirEcrite(forfaitDuPassage ? { ...a, discountXof: undefined } : a, remise),
          paidXof: (a.paidXof ?? 0) + recu.comptantXof + recu.avoirXof,
          ...fige,
          ...((a.gamme?.length ?? 0) > 0 ? { gamme: graveLesLignesReglees(a.gamme, panierDuTicket, dateVente) } : {}),
          /* LA GAMME AU BON MOMENT (audit B7) : ce que la carte proposait, noté à l'encaissement comme la fenêtre le notait (V7). */
          ...(auBonMoment.length > 0 ? { gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente) } : {}),
          /* C'est l'argent qui fige ce prix : annuler l'encaissement le rendra
             au tarif de la tête (10 octobre 2026, `prixFigeParLArgent`). */
          ...(typeof fige.priceXof === 'number' ? { prixFigeParLArgent: fige.priceXof } : {}),
          /* LE CARNET VENTILE COMME LA PIÈCE (10 octobre 2026) : l'avoir sur
             son versement, sans caisse, le comptant sur le sien. L'acompte y
             est déjà : il ne s'inscrit pas une seconde fois. */
          ...(recu.comptantXof + recu.avoirXof > 0 ? {
            payments: [
              ...(a.payments ?? []),
              /* LE COMPTANT SE VENTILE COMME LA PIÈCE (16 octobre 2026, MND
                 PAY) : une part en espèces, le reste en Moov, chacun à sa
                 caisse, jusqu'à ce que le rituel ait reçu le sien. */
              ...(() => {
                let reste = recu.comptantXof;
                const out: { id: string; amountXof: number; date: string; time?: string; method: PaymentMethod; cashbox?: string; invoiceId: string }[] = [];
                for (const v of versements) {
                  if (reste <= 0) break;
                  /* Les frais de carte ne sont pas l'argent du rituel (1.4). */
                  if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v)) continue;
                  const m = Math.min(reste, v.amountXof);
                  if (m <= 0) continue;
                  out.push({ id: `pay-${uid()}`, amountXof: m, date: dateVente, time: inv.time ?? heureDuComptoir(), method: v.method, cashbox: v.cashbox || undefined, invoiceId: inv.id });
                  reste -= m;
                }
                return out;
              })(),
              ...(recu.avoirXof > 0 ? [{
                id: `pay-${uid()}`,
                amountXof: recu.avoirXof,
                date: dateVente,
                method: 'Avoir' as PaymentMethod,
                time: inv.time ?? heureDuComptoir(),
                invoiceId: inv.id,
              }] : []),
            ],
          } : {}),
        };
      }));
      /* ENCAISSER, C'EST HONORER — 13 septembre 2026. Le ticket solde le
         rituel ; il le clôture du même geste (voir `honoreALEncaissement`). */
      if (partNette > 0) honoreALEncaissement(apptToSettle, svcById, { caisse: activeCashbox || undefined });
    }

    /* LE STOCK SUIT LA VENTE — par le JOURNAL. La vente écrit un mouvement de
       sortie sur la fiche d'inventaire liée (référence : le n° de la facture),
       et le miroir de la vitrine suit tout seul. Un produit dont la Gamme n'a
       pas encore été reprise garde l'ancien compteur — rien ne casse.

       On ne borne pas a zero : un stock negatif dit qu'on a vendu plus que ce
       qui etait compte, et cette information vaut mieux qu'un zero rassurant. */
    const vendus = lines.filter((l) => l.kind === 'product');
    if (vendus.length) {
      /* Boucle EXPLICITE : écrire au journal est un geste, pas l'effet de bord
         d'un prédicat de filtre. Et la vente porte SA branche — vendre au
         Studio ne draine pas la réserve de l'Atelier. Et SA PIÈCE (1er
         décembre 2026, audit A11) : une ligne par produit au ticket, une
         sortie sous l'identifiant de la pièce, jamais deux. */
      const sansFiche: typeof vendus = [];
      for (const l of vendus) {
        if (!venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })) sansFiche.push(l);
      }
      /* Les articles à la carte de la boutique des attentions (6 novembre 2026) : ce qui vient d'être vendu sort de leur réserve comptée (la fenêtre le faisait, V7). */
      sortLesArticlesVendus(vendus.map((x) => ({ produitId: x.key.slice(2), qty: x.qty })));
      if (sansFiche.length) {
        productsStore.set((prev) => prev.map((prod) => {
          const l = sansFiche.find((x) => x.key === `p:${prod.id}`);
          return l ? { ...prod, stock: prod.stock - l.qty } : prod;
        }));
      }
    }

    /* Avoir consommé : écriture d'usage sur le compte porteur (une fois par pièce). */
    if (posAvoir > 0 && posAccount) {
      creditMovementsStore.set((prev) => avecLUsageDAvoir(prev, {
        branchId: branch.id, holderType: posAccount.type, holderId: posAccount.id,
        amountXof: posAvoir, date: dateVente, forClientId: clientId || undefined, invoiceId: inv.id,
      }));
    }
    /* LE REÇU, construit une fois : le PDF du « Lien WhatsApp » d'avant et
       celui qui part seul sur son WhatsApp (MND PAY) sont le même papier.
       Plusieurs moyens se disent tous, chacun avec sa somme. */
    const argentEntre = versements.filter((v) => v.method !== 'Acompte' && v.method !== 'Avoir');
    const argentDuJour = argentEntre.filter((v) => !estVersementDeFraisDeCarte(v));
    /* LE REÇU VA À LA PAYEUSE (la règle de V4 ; V7 : celle qui offre le
       rituel, le parent payeur) : le papier porte son nom et part sur SON
       téléphone ; sans numéro sur sa fiche, la cliente de la vente. */
    const destinataire = destinataireDuRecu(inv.clientId && inv.clientId !== client?.id ? (branchClients.find((c) => c.id === inv.clientId) ?? clients.find((c) => c.id === inv.clientId)) : undefined, client);
    const moyensDits = argentDuJour.length > 1
      ? argentDuJour.map((v) => `${v.method} ${fmtMoney(v.amountXof, currency)}`).join(' · ')
      : inv.payment;
    const receipt: InvoicePdfData = {
        kind: 'facture',
        number: inv.number,
        houseName: branch.name,
        houseSub: branch.city ? `${branch.city} · l'art de la couronne` : undefined,
        date: fmtDateFr(inv.date),
        /* Le registre au pied du reçu-facture (10 octobre 2026), pour une
           pièce datée de la bascule ou après, comme dans Factures. */
        legal: maisonRaisonDuPdfAu(inv.date),
        clientName: destinataire?.name ?? 'Cliente de passage',
        clientPhone: destinataire?.phone,
        lines: inv.lines.map((l) => ({
          /* Comme la facture envoyée depuis Factures : le nom et ses mots en clair. */
          label: libelleDit(l.label, services),
          qty: l.qty,
          unit: fmtMoney(l.unitXof, currency),
          total: fmtMoney(Math.round(l.qty * l.unitXof * (1 - l.discountPct / 100)), currency),
        })),
        subtotal: fmtMoney(Math.round(grossXof + totalFrais), currency),
        discount: grossXof - netXof > 0 ? `− ${fmtMoney(Math.round(grossXof - netXof), currency)}` : undefined,
        remises: remisesDuPapier(inv, (n) => fmtMoney(n, currency)),
        /* Le total de la pièce, frais de carte compris (1.4). */
        total: fmtMoney(invoiceTotal(inv), currency),
        deposit: ticket.acompteXof > 0 ? `− ${fmtMoney(ticket.acompteXof, currency)}` : undefined,
        tip: (inv.tipXof ?? 0) > 0 ? fmtMoney(inv.tipXof!, currency) : undefined,
        /* Le reçu doit dire ce que la cliente a réellement tendu, sinon elle lit
           un montant en F qu'elle n'a jamais versé. */
        payment: inv.fx
          ? `${inv.payment} · ${inv.fx.amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${inv.fx.code} (1 ${inv.fx.code} = ${inv.fx.rate} ${currency})`
          : moyensDits,
        status: inv.status === 'payée' ? 'payée' : 'envoyée',
      };
    /* « LIEN WHATSAPP » EST RETIRÉ (3 décembre 2026, Portes du paiement, P6) :
       il encaissait la vente sans que l'argent soit là (la pièce « payée »
       par un versement du même nom). « Envoyer le lien Régler » le remplacera
       (lot V2) ; d'ici là, rien ne le remplace dans la vente. */
    setWaHint(venteNonPayee ? 'Envoi de la facture et de son lien de règlement sur son WhatsApp…' : null);
    /* LE REÇU PART SEUL SUR SON WHATSAPP (MND PAY, sa décision). Il ne retient
       pas la caisse : la vente est faite, l'envoi se dit quand il revient. */
    setRecuHint(null);
    /* JAMAIS DE REÇU POUR UN RATTRAPAGE (18 octobre 2026) : une vente datée
       d'un jour passé, ou le règlement d'un rituel passé, ne prévient pas la
       cliente. */
    const recuPermis = venteNonPayee ? false : recuAEnvoyer({ jourDuPaiement: dateVente, jourDuRituel: rituelChoisi?.date, aujourdhui: todayIso() });
    if (!venteNonPayee && envoyerRecu && destinataire?.phone && !recuPermis) {
      setRecuHint(raisonSansRecu({ jourDuPaiement: dateVente, jourDuRituel: rituelChoisi?.date, aujourdhui: todayIso() }, fmtDateFr));
    }
    if (envoyerRecu && destinataire?.phone && destinataire.sansPapiersWa !== true && recuPermis) {
      const montantDit = fmtMoney(argentEntre.reduce((n, v) => n + v.amountXof, 0) || invoiceTotal(inv), currency);
      /* UNE PIÈCE, UN SEUL WHATSAPP (1er novembre 2026) : la clé de la pièce au
         serveur, et la marque sur la pièce dès que le reçu a répondu, pour
         qu'aucun autre geste ne renvoie ce papier (une-piece-un-message-pur.ts).
         Pas de marque sur un « deja » sans waId : l'autre poste attend Meta. */
      void envoieLeRecu({
        client: { ...destinataire, branchId: destinataire.branchId }, pdf: receipt, montant: montantDit, jourIso: dateVente,
        parQui: session?.user?.email ?? undefined, cleUnique: CLE_DE_LA_PIECE(inv.id),
      }).then((r) => {
        if (r.ok && !r.enAttente && !enRouteAilleurs(r)) noteLaPiecePartie(inv.id, { partieLe: r.quand ?? new Date().toISOString(), modele: MODELE_RECU, ...(r.deja ? { dAilleurs: true as const } : { parQui: session?.user?.email ?? undefined }) });
        setRecuHint(r.ok
          ? (r.enAttente ? 'Reçu gardé : il partira sur son WhatsApp au retour du réseau.'
            : enRouteAilleurs(r) ? 'Un autre poste envoie ce reçu en ce moment : rien de plus n’est envoyé.'
              : r.deja ? 'Reçu déjà parti sur son WhatsApp depuis un autre poste.' : 'Reçu envoyé sur son WhatsApp.')
          : `Reçu non envoyé : ${r.erreur}`);
      });
    }
    /* L'ÉCRAN DE RÉUSSITE (arbitrage 4) : ce qui est entré, par quel moyen,
       dans quelle caisse ; puis le ticket suivant ou son prochain rendez-vous. */
    const entreXof = argentEntre.reduce((n, v) => n + v.amountXof, 0);
    setReussite({
      montant: fmtMoney(venteNonPayee ? invoiceTotal(inv) : entreXof, currency),
      detail: (venteNonPayee
        ? [
          client?.name ?? 'Cliente de passage',
          `facture ${inv.number} non payée`,
          'rien n’a été encaissé',
          'à régler par le lien de règlement',
        ]
        : [
          client?.name ?? 'Cliente de passage',
          argentDuJour.length ? moyensDits : (posAvoir > 0 ? 'par avoir' : 'rien à encaisser'),
          inv.cashbox && argentDuJour.length === 1 ? `caisse ${inv.cashbox}` : '',
          posAvoir > 0 && argentDuJour.length ? `avoir ${fmtMoney(posAvoir, currency)}` : '',
          ticket.acompteXof > 0 ? `acompte déjà reçu ${fmtMoney(ticket.acompteXof, currency)}` : '',
          totalFrais > 0 ? `frais de carte ${fmtMoney(totalFrais, currency)}` : '',
          avecPourboire ? `pourboire ${fmtMoney(pourboireRecu, currency)} pour l’équipe` : '',
          enEspeces && monnaie.renduXof > 0 ? `monnaie rendue ${fmtMoney(monnaie.renduXof, currency)}` : '',
        ]).filter(Boolean).join(' · '),
      invoiceId: inv.id,
      clientId: client?.id ?? '',
      serviceIds: lines.filter((l) => l.kind === 'service').map((l) => l.key.slice(2)),
      /* Le rendez-vous soldé : sa suite (un seul prochain) et, après une création, La Retouche comprise. */
      rituelId: apptToSettle || undefined,
      nonPaye: venteNonPayee,
      jour: dateVente,
      longueur,
      ...(avisDeLaGarde ? { avisDeLaGarde } : {}),
      /* L'AVIS GOOGLE DE LA PREMIÈRE VENUE (V3, vente/apres-l-encaissement) : le rituel soldé ici. */
      ...((() => {
        const avis = rituelChoisi ? cheminDeLAvisDeLaPremiereVenue({
          soldeIci: ticket.partNetteXof > 0 && inv.status === 'payée', rituel: { ...rituelChoisi, invoiceId: inv.id }, tete: client, piecesDuRituel: [inv.id],
        }) : undefined;
        return avis ? { avisGoogle: avis } : {};
      })()),
    });
    /* LA FACTURE NON PAYÉE PART AVEC SON LIEN — 19 décembre 2026. On attend
       qu'elle soit sur le serveur (la synchronisation part 250 ms après
       l'écriture ; le lien se tire au serveur), puis le même envoi que
       Factures : la facture en PDF et le bouton « Régler » sur son WhatsApp.
       La vente, elle, est déjà faite et enregistrée : un envoi qui n'aboutit
       pas ne la défait pas. */
    if (venteNonPayee) {
      void (async () => {
        const partie = await attendreLaPieceAuServeur(inv.id);
        if (!partie) {
          if (generation.current === gen) setWaHint('Facture enregistrée non payée. L’envoi n’a pas pu être confirmé : envoyez-la depuis Factures dans un instant.');
          return;
        }
        const dit = await envoiDeLaPiece.aRegler(inv.id, dateVente, { memePasse: true });
        if (generation.current === gen) setWaHint(dit ?? 'Facture enregistrée non payée. Vérifiez l’envoi dans Factures.');
      })();
    }
    remetsLaVenteANeuf();
    } finally {
      submitting.current = false;
      setEncaisseEnCours(false);
    }
  };

  /* LE JOURNAL DE CAISSE A QUITTÉ LA CAISSE — 4 novembre 2026. « La caisse
     du jour en fin de page… combiner le travail et supprimer la barre de
     navigation de la caisse du jour » (Yéman, maquette 9KCMgAb1…). Le
     journal du jour vit désormais en bas de Finances › La journée
     (`finances/JournalDeCaisse.tsx`), sous la clôture de Grenat ; la Caisse
     ne garde que l'encaissement. */
  const today = todayIso();

  return (
    <div className="mnd-rise">
      <PageHead
        eyebrow={`Caisse · ${branch.name}`}
        title="Caisse."
      />

      {/* ══ LA CAISSE SIMPLIFIÉE — 1er décembre 2026 ════════════════════════
          « Fais la maquette de la Caisse sur le même plan », puis « construis »
          (Yéman ; maquette USxu8CioroPpJoacuzdVRu, ses douze « oui »). Le plan
          des Achats et du Stock : la Caisse ouvre sur LA JOURNÉE (trois
          chiffres, une ligne par cliente du jour, `caisse/LaJournee`) ; une
          vente est une fiche en quatre blocs visibles ensemble (Elle, Ce
          qu'elle prend, Les remises, Le paiement) ; les restes dus ont leur
          vue ; « Plus » range ce qui sert moins souvent.

          AUCUNE RÈGLE D'ARGENT N'A BOUGÉ : le ticket, les remises, la caisse
          de chaque moyen, la pièce et `checkout` sont ceux d'avant, ligne pour
          ligne. Les morceaux d'écran ont seulement changé de place. Ce qui
          était validé le 24 octobre reste : le moyen habituel, la monnaie à
          rendre, l'offre proposée, la barre du bas, l'écran « Encaissé ». */}
      {/* L'ADRESSE REFUSÉE (Portes du paiement, P2) : la phrase, la pièce s'il
          y en a une, et le chemin du retour. */}
      {refusDeLAdresse && (
        <div className="trv-adresse-refus" role="status" data-caisse="refus-de-l-adresse">
          <p>{refusDeLAdresse.dit}</p>
          <div className="trv-adresse-refus__gestes">
            {refusDeLAdresse.pieceId && <Button size="sm" variant="ghost" onClick={() => navigate(`/factures?id=${refusDeLAdresse.pieceId}`)}>Voir la pièce</Button>}
            {retour && <Button size="sm" variant="ghost" onClick={() => { setRefusDeLAdresse(null); rentre(); }}>{retourDit(retour)}</Button>}
            <button type="button" className="trv-ach-lien" onClick={() => { const r = refusDeLAdresse; setRefusDeLAdresse(null); if (r.attendre) oublieLAdresse(); }}>Fermer</button>
          </div>
        </div>
      )}
      {vue === 'jour' && (
        <LaJournee
          onEncaisser={(rdvId) => encaisseLeRdv(rdvId)}
          onNouvelle={() => { quitteLaVente(); setVue('vente'); }}
          onRestes={() => setVue('restes')}
          onPlus={() => setVue('plus')}
        />
      )}
      {vue === 'restes' && <LesRestesDus onRetour={() => setVue('jour')} onEncaisser={(rdvId) => encaisseLeRdv(rdvId)} onEncaisserLaPiece={(pieceId) => encaisseLaPiece(pieceId)} />}
      {vue === 'plus' && (
        <div className="trv-ach">
          <div className="trv-ach-tete">
            <p className="trv-ach-bonjour">Ce qui sert moins souvent reste là.</p>
            <button type="button" className="trv-ach-lien" onClick={() => setVue('jour')}>Revenir à la caisse</button>
          </div>
          {/* PLUS DE BARRE « Encaisser | Journal de caisse » (4 novembre 2026) :
              le journal du jour vit dans Finances › La journée. */}
          <div className="trv-lien-journee">
            <button type="button" className="trv-linkbtn" data-lien="factures" onClick={() => navigate('/factures')}>Factures et devis : toutes les pièces ›</button>
            <button type="button" className="trv-linkbtn" data-lien="journee" onClick={() => navigate('/la-journee')}>La caisse du jour et la clôture de Grenat : Finances › La journée ›</button>
            {/* LES POURBOIRES DE L'ÉQUIPE (5 novembre 2026) : « c'est quelque part
                dans l'encaissement, et ce n'est pas facile à voir » (Yéman). */}
            {voitLesPourboires && (
              <button type="button" className="trv-linkbtn" data-lien="pourboires" onClick={() => navigate('/pourboires')}>Les pourboires de l’équipe : Équipe › Les pourboires ›</button>
            )}
          </div>
          {/* UNE DÉPENSE EN UNE PHRASE (5 novembre 2026, maquette des dépenses
              préparées) : à part du ticket ; sous « Plus » depuis le 1er décembre. */}
          <DepenseEnUnePhrase ou="caisse" />
          <p className="trv-stk-sous">La date d’une vente, la caisse et la devise se règlent dans le bloc « Le paiement » de la vente.</p>
        </div>
      )}
      {vue === 'vente' && (
        <div className="trv-vente">
          <div className="trv-ach-tete">
            {/* « Retour » vers l'écran de départ (Portes du paiement, P2) ; la
                journée de la caisse reste à un toucher. */}
            <span className="trv-adresse-retour">
              {retour && !reussite && (
                <button type="button" className="trv-ach-lien" data-caisse="retour" disabled={occupe || demandeEnVol} onClick={() => { quitteLaVente(); rentre(); }}>{retourDit(retour)}</button>
              )}
              {/* Rester à la Caisse, c'est renoncer au retour. On ne quitte pas
                  une vente qui attend le serveur (contre-relecture du 3 décembre),
                  ni une demande MTN ou KkiaPay en vol (V2). */}
              <button type="button" className="trv-ach-lien" disabled={occupe || demandeEnVol} onClick={() => { quitteLaVente(); setRetour(null); }}>Revenir à la caisse</button>
            </span>
            {!reussite && <span className="trv-stk-sous" data-caisse="genre" data-genre={apptToSettle ? 'rendez-vous' : repasDuRdv ? 'repas' : genre}>{apptToSettle ? 'Un rendez-vous' : repasDuRdv ? 'Son repas, payé à part : le rituel se règle à sa venue' : sousTitreDuGenre(genre)}</span>}
          </div>
          {reussite ? (
              <div className="trv-reussite" aria-live="polite">
                <span className={`trv-reussite__coche${reussite.nonPaye ? ' is-nonpaye' : ''}`}>{reussite.nonPaye ? 'Facture non payée' : 'Encaissé'}</span>
                <span className="trv-reussite__montant">{reussite.montant}</span>
                <p>{reussite.detail}</p>
                {reussite.avisDeLaGarde && <p data-garde="inconnu">{reussite.avisDeLaGarde}</p>}
                {recuHint && <p>{recuHint}</p>}
                {waHint && <p>{waHint}</p>}
                {/* CE QUE « C'EST RÉGLÉ » DISAIT SEUL, « ENCAISSÉ » LE DIT AUSSI —
                    3 décembre 2026 (Portes, V3, vente/apres-l-encaissement) :
                    l'accord des nouvelles au comptoir, tant que sa fiche n'a
                    pas répondu ; l'avis Google de sa première venue, la
                    conversation ouverte le mot déjà écrit, rien ne part sans
                    la main du comptoir. Sa première visite se dit dans la
                    carte de son prochain rendez-vous. */}
                {reussite.clientId && <AccordAuComptoir client={clients.find((c) => c.id === reussite.clientId)} />}
                {reussite.avisGoogle && (
                  <div className="trv-adresse-refus" data-caisse="avis-de-la-premiere-venue">
                    <p>Sa première venue : un avis Google se demande maintenant, le mot est déjà écrit.</p>
                    <div className="trv-adresse-refus__gestes">
                      <button type="button" className="trv-ach-lien" onClick={() => navigate(reussite.avisGoogle!)}>Ouvrir la conversation</button>
                    </div>
                  </div>
                )}
                {/* SON PROCHAIN RITUEL, LA MÊME CARTE QUE « C'EST RÉGLÉ » (4 novembre
                    2026, maquette du prochain rituel à l'encaissement, v2) :
                    proposé, validé d'un toucher. « Ticket suivant » passe par la
                    carte : un rendez-vous non validé se demande, un rendez-vous
                    validé reçoit sa seule confirmation. Sans fiche, comme avant. */}
                {reussite.clientId ? (
                  <SonProchainRituel
                    key={reussite.invoiceId}
                    clientId={reussite.clientId}
                    serviceIds={reussite.serviceIds}
                    jour={reussite.jour}
                    longueur={reussite.longueur}
                    rituelId={reussite.rituelId}
                    onALaMain={(initial) => setRdvPour(initial)}
                    onFerme={retour ? () => { ticketSuivant(); rentre(); } : ticketSuivant}
                  >
                    {({ carte, pied, terminer, plein }) => (
                      <>
                        <div className="trv-reussite__boutons">
                          <Button variant={plein ? 'copper' : 'ghost'} onClick={terminer}>{retour ? retourDit(retour) : 'Revenir à la caisse'}</Button>
                          {/* Une carte ou un avoir n'ont pas de pièce (constat 5). */}
                          {pieceAMontrer(reussite.invoiceId) && <Button variant="ghost" onClick={() => navigate(`/factures?id=${reussite.invoiceId}`)}>Voir la pièce</Button>}
                        </div>
                        {pied && <div className="trv-prochain__pied">{pied}</div>}
                        {carte}
                      </>
                    )}
                  </SonProchainRituel>
                ) : (
                  <div className="trv-reussite__boutons">
                    <Button variant="copper" onClick={retour ? () => { ticketSuivant(); rentre(); } : ticketSuivant}>{retour ? retourDit(retour) : 'Revenir à la caisse'}</Button>
                    {pieceAMontrer(reussite.invoiceId) && <Button variant="ghost" onClick={() => navigate(`/factures?id=${reussite.invoiceId}`)}>Voir la pièce</Button>}
                  </div>
                )}
              </div>
          ) : (
          <>
          <div className="trv-stk-fichetete">
            <div style={{ minWidth: 0 }}>
              <h3 className="trv-stk-fichetete__nom">{posClient?.name ?? 'Nouvelle vente'}</h3>
              <span className="trv-stk-sous">{rituelFige && rituelChoisi
                ? [rituelFige.moment ? rituelFige.nomForfait : apptLabelDit(rituelChoisi, svcById), rituelFige.piece ? `pièce ${rituelFige.piece.number}` : '', ...lines.map((l) => l.n)].filter(Boolean).join(' · ')
                : resteDePiece
                  ? `Le reste de la facture ${resteDePiece.piece.number || 'sans numéro'} · du ${fmtDateFr(resteDePiece.piece.date)}`
                  : genreV5
                    ? ligneDuTicketDuGenre(genre, { nomDeLaFormule: formuleV5?.nom, echeance: formuleV5?.echeance, pour: carteV5?.pour ?? carteNeuveV5?.pour, neuve: genreV5.genre === 'carte' && !genreV5.carteId })
                    : lines.length ? lines.map((l) => l.n).join(' + ') : 'Rien encore sur le ticket.'}</span>
            </div>
            <div>
              <div className="trv-stk-fichetete__n">{fmtMoney(aPayerXof, currency)}</div>
              <div className="trv-stk-sous" style={{ textAlign: 'right' }}>à payer</div>
            </div>
          </div>
          <div className="trv-stk-blocs trv-vente__blocs">
            <section className={`trv-stk-bloc trv-vente__bloc ${verrou || elleFermee ? 'is-verrou' : ''}`} aria-disabled={verrou || elleFermee || undefined}>
              <div className="trv-vente__titre"><span className="trv-stk-bloc__t">Elle</span></div>
              {/* Le verrou éteint la cliente, la longueur et le rituel au clavier aussi (constat 7).
                  Le reste d'une facture (V4) : la cliente est celle de la pièce, elle ne change pas.
                  Une échéance, un avoir (V5) : la cliente est celle du contrat, du compte ; une carte
                  cadeau garde « Elle » ouverte (l'acheteuse est facultative). */}
              <fieldset className="trv-vente__corps" disabled={verrou || elleFermee || undefined}>
              {/* LA CLIENTE ET LA LONGUEUR (maquette écran 3) : le rush commence
                  par QUI. La cliente choisie se dit en chip ; « Changer » rouvre
                  le sélecteur. La longueur, quand une prestation du ticket s'y
                  facture, commande le prix : elle se choisit AVANT. */}
        <div className="trv-poshead">
          <div className="trv-poshead__row">
            <span className="trv-poshead__lb">Cliente</span>
            {posClient && !changeCliente ? (
              <>
                <span className="trv-poshead__chip">{posClient.name}</span>
                <button className="trv-minibtn" onClick={() => setChangeCliente(true)}>Changer</button>
              </>
            ) : (
              <div style={{ flex: 1, minWidth: 200 }}>
                <ClientPicker value={clientId} onChange={(v) => { changeDeCliente(v); setChangeCliente(false); }} allowWalkIn allowPassage />
              </div>
            )}
          </div>
          {longueurUtile && (
            <div className="trv-poshead__row">
              <span className="trv-poshead__lb">Longueur</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {LONGUEURS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className={`trv-palier-chip ${longueur === l.id ? 'is-active' : ''}`}
                    title={l.hint}
                    onClick={() => setLongueur(l.id)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
              {rituelsDuJour.length > 0 && !resteDePiece && !genreV5 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 0 0', borderTop: '1px solid var(--hairline)' }}>
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--ink-soft)', flex: 'none' }}>Rituel</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Le reste d'une pièce allonge l'option (V3) : la case tient dans l'écran du téléphone. */}
                    <select
                      className="mnd-select"
                      value={apptToSettle}
                      onChange={(e) => choisirRituel(e.target.value)}
                      style={{ width: '100%', maxWidth: '100%' }}
                    >
                      <option value="">Vente libre, ne solde aucun rendez-vous</option>
                      {rituelsDuJour.map((a) => {
                        /* Un rituel qui a déjà sa pièce dit ce qui y reste (V3). */
                        const p = pieceDuRendezVous(a, invoices);
                        return (
                          <option key={a.id} value={a.id}>{frShortAn(a.date)} · {apptLabelDit(a, svcById)}{p ? (Math.round(invoiceResteXof(p)) > 0 ? ` · reste ${fmtMoney(Math.round(invoiceResteXof(p)), currency)} sur sa pièce` : ' · réglé, la Gamme ou le pourboire seulement') : ''}</option>
                        );
                      })}
                    </select>
                    <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)', marginTop: 5, lineHeight: 1.5 }}>
                      {rituelFige?.piece
                        ? (pieceSoldee ? 'Il est réglé : sa Gamme et son pourboire s’ajoutent à sa pièce.' : 'Il a déjà sa pièce : ce versement s’y inscrit, rien ne se recopie.')
                        : rituelFige?.moment
                          ? 'Un Moment : seule la part de cette venue s’encaisse, en une ligne.'
                          : <>Ses prestations rejoignent le ticket, à leur prix de ce jour-là. Sans cela, le
                      rituel serait compté une deuxième fois le jour où il passe « honoré ».</>}
                    </div>
                  </div>
                </div>
              )}
              {/* ══ CE QUE SAVAIT LA FENÊTRE (Portes, V7) : le rituel OFFERT, le
                  FORFAIT QUI A BOUGÉ et la REMISE À REPORTER s'encaissent ici, sans elle. */}
              {rituelChoisi && !resteDePiece && !genreV5 && (!!rituelChoisi.offertPar || !!forfaitBouge || !!aReporter) && (
                <div className="trv-reprise" data-caisse="ce-que-savait-la-fenetre" style={{ marginTop: 12 }}>
                  {rituelChoisi.offertPar && (
                    <p className="trv-stk-sous" data-caisse="rituel-offert" data-payeuse={rituelChoisi.offertPar} style={{ margin: 0 }}>
                      Offert par {branchClients.find((c) => c.id === rituelChoisi.offertPar)?.name ?? clients.find((c) => c.id === rituelChoisi.offertPar)?.name ?? 'une autre cliente'} :
                      la facture est à son nom, {posClient?.name ?? 'la cliente soignée'} en mention ; le reçu part chez elle.
                    </p>
                  )}
                  {forfaitBouge && (
                    <div data-caisse="forfait-bouge" data-forfait={forfaitReporte ? 'reporte' : 'promis'}
                      style={{ fontSize: 11.5, color: 'var(--ink)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 3, padding: '9px 11px', lineHeight: 1.5 }}>
                      Les prestations ont changé depuis ce forfait : il portait sur <b>{fmtMoney(forfaitBouge.baseXof, currency)}</b>, le rituel en vaut{' '}
                      <b>{fmtMoney(forfaitBouge.brutXof, currency)}</b> aujourd’hui.{' '}
                      {forfaitReporte
                        ? <>Le même taux reporté : <b>{fmtMoney(forfaitBouge.reporteXof, currency)}</b>.</>
                        : <>Le total promis tient : <b>{fmtMoney(forfaitBouge.promisXof, currency)}</b>.</>}
                      <div style={{ marginTop: 8 }}>
                        {forfaitReporte ? (
                          <button type="button" className="trv-ach-lien" data-caisse="garder-le-total" disabled={occupe} onClick={() => setForfaitReporte(false)}>
                            Garder le total promis · {fmtMoney(forfaitBouge.promisXof, currency)}
                          </button>
                        ) : (
                          <button type="button" className="trv-ach-lien" data-caisse="reporter-le-taux" disabled={occupe} onClick={() => setForfaitReporte(true)}>
                            Reporter le même taux (−{tauxDuForfaitDit(forfaitBouge.tauxPct)} %) · {fmtMoney(forfaitBouge.reporteXof, currency)}
                          </button>
                        )}
                      </div>
                      <span style={{ display: 'block', marginTop: 6, color: 'var(--ink-soft)' }}>À l’encaissement, le forfait s’écrit sur le rendez-vous, au prix d’aujourd’hui.</span>
                    </div>
                  )}
                  {aReporter && (
                    <div data-caisse="remise-a-reporter"
                      style={{ fontSize: 11.5, color: 'var(--ink)', background: 'var(--copper-50)', border: '1px solid var(--copper-300)', borderRadius: 3, padding: '9px 11px', lineHeight: 1.5, marginTop: rituelChoisi.offertPar || forfaitBouge ? 8 : 0 }}>
                      {aReporter.piece.includes(',') ? 'Les factures' : 'La facture'} <b>{aReporter.piece}</b> {aReporter.piece.includes(',') ? 'portent' : 'porte'} une remise que ce rendez-vous n’a pas reçue en entier :{' '}
                      <b>{aReporter.libelle}</b>. Il lui en manque {fmtMoney(aReporter.xof, currency)}.
                      <div style={{ marginTop: 8 }}>
                        <button type="button" className="trv-ach-lien" data-caisse="reporter-la-remise" disabled={occupe} onClick={reporteLaRemise}>
                          Reporter la remise au rendez-vous · {fmtMoney(aReporter.xof, currency)}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              </fieldset>
            </section>
            <TempsDeLaCaisse titre="Ce qu’elle prend" verrou={verrou || !!resteDePiece} verrouDit={resteDePiece ? 'la facture' : undefined} resume={lines.length ? `${posClient?.name ?? 'Sans fiche'} · ${lines.reduce((n, l) => n + l.qty, 0)} ligne${lines.reduce((n, l) => n + l.qty, 0) > 1 ? 's' : ''} · net ${fmtMoney(netXof, currency)}` : 'Une cliente, puis ce qu’elle règle'}
              etat={genreV5 ? (verrouDitDuGenre(genre) ?? 'prêt') : !ticketVide ? 'prêt' : 'vide'} fait={!ticketVide} ouvert={tempsOuvert === 'ticket'} onBascule={() => bascule('ticket')}>
              {/* La cliente et la longueur vivent désormais EN TÊTE d'écran
                  (trv-poshead) — le ticket commence au rituel du jour. */}

              {ticketVide && !rituelFige && !resteDePiece && !genreV5 && (
                <div style={{ textAlign: 'center', padding: '34px 16px', fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--ink-soft)' }}>
                  Touchez une prestation pour l’ajouter au ticket.
                </div>
              )}

              {/* ══ LE RESTE D'UNE FACTURE, EN LECTURE SEULE — 10 décembre 2026
                  (Portes, V4, écran E) : UNE ligne, « Reste de la facture N° »,
                  égale à ce que la pièce doit ; « Déjà reçu » en clair ; le
                  reste. Ni code, ni remise, ni Gamme, ni catalogue : ses
                  lignes sont sur la facture. Ce versement s'inscrit sur CETTE
                  pièce : aucune pièce jumelle. */}
              {resteDePiece && (
                <div className="trv-reprise" data-caisse="reste-de-la-piece" data-piece={resteDePiece.piece.id}>
                  <span className="trv-reprise__sourcil">Ce qui se paie</span>
                  <div className="trv-reprise__ligne">
                    <span>Reste de la facture {resteDePiece.piece.number || 'sans numéro'}</span>
                    <span>{fmtMoney(resteDePiece.resteXof, currency)}</span>
                  </div>
                  <span className="trv-stk-sous">
                    Ses lignes sont sur la facture ({fmtMoney(invoiceTotal(resteDePiece.piece), currency)} au total) : elles ne se retouchent pas ici, ni remise, ni code, ni Gamme.
                  </span>
                  {resteDePiece.versementsVus.length > 0 && (
                    <>
                      <span className="trv-reprise__sourcil">Déjà reçu</span>
                      {resteDePiece.versementsVus.map((v) => (
                        <div key={v.id} className="trv-reprise__ligne" data-caisse="deja-recu">
                          <span>{frShortAn(v.date)}{v.time ? `, ${v.time}` : ''} · {v.method}{v.cashbox ? ` · ${v.cashbox}` : ''}</span>
                          <span>{fmtMoney(v.amountXof, currency)}</span>
                        </div>
                      ))}
                    </>
                  )}
                  <div className="trv-reprise__ligne is-fort">
                    <span>Reste</span>
                    <span>{fmtMoney(resteDePiece.resteXof, currency)}</span>
                  </div>
                  <span className="trv-stk-sous">Ce versement s’inscrit sur la facture{resteDePiece.piece.number ? ` ${resteDePiece.piece.number}` : ''} : aucune pièce jumelle. Une partie se reçoit aussi : la facture garde son reste.</span>
                </div>
              )}

              {/* ══ UNE ÉCHÉANCE, UNE CARTE CADEAU, UN AVOIR À VERSER — 14 décembre
                  2026 (Portes, V5, écran E) : UNE ligne ; le montant proposé (ce
                  qu'on lui réclame, la carte, la part de la Cagnotte), modifiable
                  là où l'écrivain d'aujourd'hui le permettait ; le plafond de
                  l'échéance et ce qui se passe au-delà ; où va l'argent. Aucune
                  pièce ne naît ici. */}
              {genreV5 && (
                <div className="trv-reprise" data-caisse="ce-qu-elle-prend" data-genre={genre} data-geste={idDuGeste}>
                  <span className="trv-reprise__sourcil">Ce qui se paie</span>
                  <div className="trv-reprise__ligne">
                    <span>{ligneDuTicketDuGenre(genre, { nomDeLaFormule: formuleV5?.nom, echeance: formuleV5?.echeance, pour: carteV5?.pour ?? carteNeuveV5?.pour, neuve: genreV5.genre === 'carte' && !genreV5.carteId })}</span>
                    <span>{fmtMoney(montantV5, currency)}</span>
                  </div>
                  {genreV5.genre === 'echeance' && formuleV5 && formuleV5.regleXof > 0 && (
                    <div className="trv-reprise__ligne is-doux" data-caisse="deja-recu">
                      <span>Déjà réglé sur la formule{formuleV5.reference ? ` ${formuleV5.reference}` : ''}</span>
                      <span>{fmtMoney(formuleV5.regleXof, currency)}</span>
                    </div>
                  )}
                  {genreV5.genre === 'carte' && (carteV5 || genreV5.neuve) && (
                    <span className="trv-stk-sous">
                      {carteV5 ? `Pour ${carteV5.pour || '?'}, de la part de ${carteV5.de || '?'} · ${carteV5.origine === 'trone' ? 'commandée au comptoir' : 'commandée sur le site'}` : `Pour ${carteNeuveV5?.pour || '?'}, de la part de ${carteNeuveV5?.de || posClient?.name || '?'}`}
                    </span>
                  )}
                  {montantV5Libre ? (
                    <div className="trv-reprise__ligne" data-caisse="montant-du-genre">
                      <label htmlFor="caisse-montant-du-genre" className="trv-paiement__lb">{genreV5.genre === 'echeance' ? 'Montant de l’échéance' : genreV5.genre === 'carte' ? 'Montant de la carte' : 'Montant versé'}</label>
                      <span className="trv-paiement__ligne">
                        {/* Des chiffres seulement (constat 7) : « 1e5 » ou « 25.000 » ne deviennent plus un montant surprise. */}
                        <input id="caisse-montant-du-genre" className="mnd-input" type="text" inputMode="numeric" autoComplete="off" value={montantV5Str}
                          disabled={occupe || !!premierEssaiV5} onChange={(e) => setMontantV5Str(chiffresSeuls(e.target.value))} style={{ width: 150, textAlign: 'right' }} aria-label={`Montant en ${currency}`} />
                        {formuleV5 && formuleV5.proposeXof > 0 && montantV5 !== formuleV5.proposeXof && !premierEssaiV5 && (
                          <button type="button" className="trv-minibtn" disabled={occupe} onClick={() => setMontantV5Str(String(formuleV5.proposeXof))}>L’échéance · {fmtMoney(formuleV5.proposeXof, currency)}</button>
                        )}
                      </span>
                    </div>
                  ) : (
                    <span className="trv-stk-sous" data-caisse="montant-fixe">Le montant est celui de la carte : il ne se retouche pas ici.</span>
                  )}
                  {/* Au-dessus du plafond, le montant est ramené ET on le dit (constat 7). */}
                  {montantV5Lu.ramene && (
                    <span className="trv-stk-sous" role="status" data-caisse="montant-ramene">Ramené au plafond : {fmtMoney(montantV5, currency)} au plus, ici.</span>
                  )}
                  {plafondV5 && (
                    <span className="trv-stk-sous" data-caisse="plafond-de-l-echeance" data-max={plafondV5.maxXof}>
                      {montantV5 < (formuleV5?.proposeXof ?? 0) && montantV5 > 0 ? `Un versement en partie : il restera ${fmtMoney((formuleV5?.proposeXof ?? 0) - montantV5, currency)} sur cette échéance. ` : ''}{plafondV5.auDela}
                    </span>
                  )}
                  <span className="trv-stk-sous" data-caisse="sous-la-ligne">
                    {sousLaLigneDuGenre(genre, {
                      suivante: formuleV5?.echeance?.suivante, soldeAvantXof: posAvoirBal, montantXof: montantV5, cagnotte: !!genreV5 && genreV5.genre === 'verser-avoir' && !!genreV5.cagnotteId,
                      compte: compteCrediteV5,
                    }, (n) => fmtMoney(n, currency), fmtDateFr)}
                  </span>
                  {raisonDeLaTuileAbsente(genre, 'avoir') && posAvoirBal > 0 && (
                    <span className="trv-stk-sous" data-caisse="sans-la-tuile-avoir">{raisonDeLaTuileAbsente(genre, 'avoir')}</span>
                  )}
                  {/* MTN noté et KkiaPay, rouverts (vague C) : la référence est exigée, et gardée au serveur. */}
                  {fournisseurDuCredit && (
                    <span className="trv-stk-sous" data-caisse="reference-gardee">{REFERENCE_GARDEE(genre)}</span>
                  )}
                  <span className="trv-stk-sous">{relectureDuGenre(genre).dit}</span>
                </div>
              )}

              {/* ══ LA PIÈCE REPRISE, EN LECTURE SEULE — 3 décembre 2026 (Portes,
                  V3, écran F) : ce qu'elle a pris, figé sur sa pièce ; un
                  Moment, sa part de cette venue en une ligne ; « Déjà reçu » en
                  clair ; l'acompte à vérifier ; le reste. Ce versement s'inscrit
                  sur CETTE pièce : aucune pièce jumelle. */}
              {rituelFige && rituelChoisi && (
                <div className="trv-reprise" data-caisse="piece-reprise" data-reprise={rituelFige.piece ? 'piece' : 'moment'}>
                  {avisDeLaPieceNee && <p className="trv-stk-sous" role="status" data-caisse="piece-nee">{avisDeLaPieceNee}</p>}
                  <span className="trv-reprise__sourcil">{rituelFige.moment ? 'Sa part de ce jour' : 'Ce qu’elle a pris'}</span>
                  {rituelFige.vue.lines.filter((l) => !estLigneDeFraisDeCarte(l)).map((l) => (
                    <div key={l.id} className="trv-reprise__ligne">
                      <span>{libelleDit(l.label, services)}{l.qty > 1 ? ` × ${l.qty}` : ''}</span>
                      <span>{fmtMoney(Math.round(ligneNetXof(l)), currency)}</span>
                    </div>
                  ))}
                  {rituelFige.vue.lines.filter((l) => estLigneDeFraisDeCarte(l)).map((l) => (
                    <div key={l.id} className="trv-reprise__ligne is-doux">
                      <span>{l.label}</span>
                      <span>{fmtMoney(Math.round(ligneNetXof(l)), currency)}</span>
                    </div>
                  ))}
                  {(rituelFige.vue.globalDiscountXof ?? 0) > 0 && (
                    <div className="trv-reprise__ligne is-doux">
                      <span>{rituelFige.vue.discountLabel || 'Remise du rituel'}</span>
                      <span>−{fmtMoney(rituelFige.vue.globalDiscountXof!, currency)}</span>
                    </div>
                  )}
                  <span className="trv-stk-sous">
                    {rituelFige.piece
                      ? `Figées sur sa pièce ${rituelFige.piece.number} : elles ne se retouchent pas ici.`
                      : rituelFige.moment
                        ? `Le Moment : ${fmtMoney(rituelFige.moment.total, currency)}. Cette venue en règle ${ditLaPart(rituelFige.moment.tiers.length)}, sans remise : ce n’est pas un prix consenti.`
                        : ''}
                  </span>
                  {/* LES SERVICES DE LA VENUE, EN LECTURE SEULE (7 novembre 2026, « je dois voir
                      lesquels des services je consomme à chaque séance ») : la fenêtre les
                      montrait ; la vente aussi depuis qu'elle est retirée (V7). Le prix reste
                      la part figée de la venue. */}
                  {rituelFige.moment && (
                    <DetailDuMoment
                      detail={detailDuService(svcById.get(rituelChoisi.serviceIds[0]), svcById, {}, rituelFige.moment.rang)}
                      titre={`Ce que comprend cette venue · ${rituelFige.moment.rang} sur ${rituelFige.moment.tiers.length}`}
                      avecValeurs={false}
                    />
                  )}
                  {/* LE RITUEL RÉGLÉ (V7) : la Gamme ou le pourboire seulement, sur sa pièce. */}
                  {pieceSoldee && rituelFige.piece && (
                    <span className="trv-stk-sous" data-caisse="rituel-regle">
                      Ce rituel est réglé : seuls sa Gamme et son pourboire s’ajoutent à sa pièce {rituelFige.piece.number}. Rien de ce qu’il a reçu ne se recompte.
                    </span>
                  )}
                  {/* LE LIEN RÉGLER DÉJÀ PARTI (V2, écran G) : la vente reste à régler, elle se ferme seule quand l'argent arrive. */}
                  {rituelFige.piece && ditLeLienRegler(rituelChoisi.lienDeReglement, (iso) => heureDeCotonou(new Date(iso))) && (
                    <span className="trv-stk-sous" data-caisse="lien-envoye" data-lien={rituelChoisi.lienDeReglement?.envoyeLe ? 'envoye' : 'prepare'}>
                      {ditLeLienRegler(rituelChoisi.lienDeReglement, (iso) => heureDeCotonou(new Date(iso)))}
                    </span>
                  )}
                  {planDuMoment && (
                    <div className="trv-reprise__plan" data-caisse="plan-du-moment">
                      {planDuMoment.lignes.map((l) => (
                        <div key={l.rang} className={`trv-reprise__ligne ${l.rdvId === rituelChoisi.id ? 'is-ici' : 'is-doux'}`}>
                          <span>{l.rang} · {l.dateIso ? frShortAn(l.dateIso) : 'à poser'}</span>
                          <span>{fmtMoney(l.montantXof, currency)} · {l.rdvId === rituelChoisi.id ? (l.resteXof > 0 ? 'à encaisser' : 'réglé') : motDeLEtat(l.etat).toLowerCase()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {(rituelFige.versementsVus.length > 0 || rituelFige.acompteXof > 0) && (
                    <>
                      <span className="trv-reprise__sourcil">Déjà reçu</span>
                      {rituelFige.versementsVus.map((v) => (
                        <div key={v.id} className="trv-reprise__ligne" data-caisse="deja-recu">
                          <span>{frShortAn(v.date)}{v.time ? `, ${v.time}` : ''} · {v.method}{v.cashbox ? ` · ${v.cashbox}` : ''}</span>
                          <span>{fmtMoney(v.amountXof, currency)}</span>
                        </div>
                      ))}
                      {/* Ce que la pièce ne porte pas encore (l'acompte vérifié, le
                          carnet d'avant elle) : il y monte, chacun à son jour. */}
                      {rituelFige.acompteXof > 0 && (rituelFige.piece ? rituelFige.dejaRecu : [{ date: '', amountXof: rituelFige.acompteXof, note: 'Reçu pour ce rendez-vous avant le comptoir' }]).map((d, i) => (
                        <div key={`monte-${i}`} className="trv-reprise__ligne" data-caisse="acompte-deduit">
                          <span>{d.date ? `${frShortAn(d.date)} · ` : ''}{/^Acompte/.test(d.note) ? 'Acompte vérifié' : d.note}{rituelFige.piece ? ', inscrit sur la pièce' : ''}</span>
                          <span>{fmtMoney(d.amountXof, currency)}</span>
                        </div>
                      ))}
                    </>
                  )}
                  {acompteAVerifier && (
                    <label className="trv-reprise__case" data-caisse="acompte-a-verifier">
                      <input type="checkbox" checked={acompteVerifie} disabled={occupe} onChange={(e) => setAcompteVerifie(e.target.checked)} />
                      <span>Acompte de {fmtMoney(Math.round(rituelChoisi.depositXof ?? 0), currency)} reçu et vérifié, déduit du reste</span>
                    </label>
                  )}
                  <div className="trv-reprise__ligne is-fort">
                    <span>Reste</span>
                    <span>{fmtMoney(rituelFige.resteXof, currency)}</span>
                  </div>
                  {rituelFige.piece && <span className="trv-stk-sous">Ce versement s’inscrit sur la pièce {rituelFige.piece.number} : aucune pièce jumelle.</span>}
                  {rituelFige.resteDeLaPieceXof > rituelFige.resteXof && (
                    <span className="trv-stk-sous" data-caisse="reste-plafonne">
                      Sa pièce dit encore {fmtMoney(rituelFige.resteDeLaPieceXof, currency)} ; le rendez-vous ne doit que {fmtMoney(rituelFige.resteXof, currency)}. La vente ne demande que ce qu’il doit : l’écart se regarde dans Factures.
                    </span>
                  )}
                  {horsCarnet > 0 && (
                    <div className="trv-adresse-refus" role="alert" data-caisse="hors-carnet">
                      <p>La pièce {rituelFige.piece?.number} porte {fmtMoney(horsCarnet, currency)} que le rendez-vous ignore. Inscrivez-les au carnet avant d’encaisser : sinon cet argent serait compté deux fois.</p>
                      <div className="trv-adresse-refus__gestes">
                        <button type="button" className="trv-ach-lien" data-hors-carnet={horsCarnet} disabled={occupe} onClick={inscrisAuCarnet}>
                          Inscrire au carnet les {fmtMoney(horsCarnet, currency)} déjà sur la facture
                        </button>
                      </div>
                    </div>
                  )}
                  {/* LA GAMME SEULE (relecture du 3 décembre 2026) : une prestation
                      restée au ticket se retire, ou se vend à part. */}
                  {horsGamme.length > 0 && (
                    <div className="trv-adresse-refus" role="alert" data-caisse="hors-gamme">
                      <p>Sur la pièce reprise, seule la Gamme s’ajoute : retirez {horsGamme.map((l) => l.n).join(', ')} du ticket. Une prestation de plus se vend à part, en vente libre.</p>
                    </div>
                  )}
                  {lines.length > 0 && <span className="trv-reprise__sourcil">Et la Gamme de ce passage</span>}
                </div>
              )}

              {lines.map((l) => (
                <div key={l.key} className="trv-line">
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <div
                      style={{ flex: 1, cursor: 'pointer' }}
                      onClick={() => setDiscFor((cur) => (cur === l.key ? null : l.key))}
                      title="Remise de ligne, toucher pour ouvrir"
                    >
                      <div style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--ink)' }}>
                        {l.n}
                        {clairDe(l.key) && <small style={{ display: 'block', fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 2 }}>{clairDe(l.key)}</small>}
                      </div>
                      {l.mode === 'devis' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>Devis</span>
                          <input
                            className="mnd-input"
                            type="number"
                            min={0}
                            value={l.unitXof ?? ''}
                            onChange={(e) => {
                              const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                              setCart((c) => (c[l.key] ? { ...c, [l.key]: { ...c[l.key], unitXof: val } } : c));
                            }}
                            placeholder="Montant convenu"
                            aria-label={`Montant convenu · ${l.n}`}
                            style={{ width: 140, textAlign: 'right', padding: '4px 8px', fontSize: 13 }}
                          />
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>{currency}</span>
                        </div>
                      ) : (
                        <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 2 }}>
                          {fmtMoney(l.unit, currency)} · {l.kind === 'product' ? 'produit' : l.kind === 'formation' ? 'formation' : 'service'}
                          {l.disc > 0 && <span style={{ color: 'var(--copper-700)' }}> · remise −{l.disc} %</span>}
                          {l.discEff > l.disc && <span style={{ color: 'var(--copper-700)' }}> · remise gamme −{l.discEff} %</span>}
                        </div>
                      )}
                    </div>
                    <span className="trv-qty">
                      <button onClick={() => dec(l.key)}>−</button>
                      <span className="q">{l.qty}</span>
                      <button className="plus" onClick={() => add(l.key)}>+</button>
                    </span>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--ink-soft)', whiteSpace: 'nowrap', marginTop: 4 }}>
                      {fmtMoney(Math.round(l.netXof), currency)}
                    </span>
                  </div>
                  {/* Au téléphone, cette rangée se replie dans la ligne (CSS) et
                      s'ouvre au toucher — la remise active reste lisible dans la
                      légende de la ligne. Au bureau, rien ne change. */}
                  <div className={`trv-line__disc ${discFor === l.key ? 'is-open' : ''}`}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Remise ligne</span>
                    {/* Le Rituel Sówà™ : la remise de ligne ne s'ouvre pas, l'écran le dit. */}
                    {l.sansRemise ? (
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>{ditLeGesteSansRemise(l.n)}</span>
                    ) : (<>
                      <span className="trv-disc-badge">{l.disc}</span>
                      {tauxPermis(estDirection).map((pct) => (
                        <button key={pct} className={`trv-pill ${l.disc === pct ? 'is-active is-active--copper' : ''}`} onClick={() => setLineDisc(l.key, pct)}>
                          −{pct}%
                        </button>
                      ))}
                    </>)}
                  </div>
                </div>
              ))}

              {/* AJOUTER (1er décembre 2026) : la case unique, les gestes de la
                  maison, et le catalogue complet à un toucher. Six tickets sur
                  160 portent un produit : le catalogue n'occupe plus la page.
                  Rien de tout cela sur le reste d'une facture (V4), ni sur une
                  échéance, une carte, un avoir (V5). */}
          {!ticketVerrouille && (
          <div className="trv-pos-offre">
            {/* LA CASE UNIQUE (24 octobre 2026, maquette EUoSyHQd…) : une cliente,
                une prestation ou un produit, d'un seul champ. « À encaisser
                maintenant » vit depuis le 1er décembre sur la journée, la page
                d'ouverture (`caisse/LaJournee`). */}
            <div className="trv-maintenant">
              <input className="mnd-input trv-recherche" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)}
                placeholder="Cliente, prestation ou produit" aria-label="Chercher une cliente, une prestation ou un produit" />
              {(trouves.clientes.length > 0 || trouves.articles.length > 0) && (
                <div className="trv-choix-liste">
                  {trouves.clientes.map((c) => (
                    <button key={`c-${c.id}`} type="button" className="trv-choix" onClick={() => { changeDeCliente(c.id); setChangeCliente(false); setRecherche(''); setTempsOuvert('ticket'); }}>
                      <span><span className="trv-choix__genre">Cliente</span>{c.name}</span>
                    </button>
                  ))}
                  {trouves.articles.map(([cle, it]) => (
                    <button key={`a-${cle}`} type="button" className="trv-choix" disabled={!!rituelFige && it.kind !== 'product'} title={rituelFige && it.kind !== 'product' ? RAISON_DE_LA_GAMME_SEULE : undefined}
                      onClick={() => { add(cle); setRecherche(''); setTempsOuvert('ticket'); }}>
                      <span><span className="trv-choix__genre">{it.kind === 'product' ? 'Produit' : it.kind === 'formation' ? 'Formation' : 'Prestation'}</span>{nomEtEnClair(it.n, clairDe(cle))}</span>
                      <span className="trv-choix__montant">{it.mode === 'devis' ? 'sur devis' : it.mode === 'variable' ? `dès ${fmtMoney(it.priceXof, currency)}` : fmtMoney(it.priceXof, currency)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Sur un rituel figé, la Gamme seule (relecture du 3 décembre 2026) :
                les gestes (des prestations) se retirent, et l'écran dit pourquoi. */}
            {rituelFige && <p className="trv-stk-sous" data-caisse="gamme-seule">{RAISON_DE_LA_GAMME_SEULE}</p>}
            {/* Les gestes de la maison — le quotidien à un tap, le catalogue dessous. */}
            {gestes.length >= 3 && !rituelFige && (
              <div style={{ marginBottom: 20 }}>
                <div className="trv-sec-label trv-sec-label--copper" style={{ margin: '0 0 10px' }}>Les gestes de la maison</div>
                <div className="tr-grid tr-grid--2">
                  {gestes.map((g) => (
                    <button key={`g-${g.key}`} className="trv-pick" onClick={() => add(g.key)}>
                      <div className="n">{g.it.n}{clairDe(g.key) && <small className="trv-pick__clair">{clairDe(g.key)}</small>}</div>
                      <div className="p">
                        {g.it.mode === 'devis'
                          ? 'sur devis, montant à saisir au ticket'
                          : g.it.mode === 'variable'
                            ? `dès ${fmtMoney(g.it.priceXof, currency)}`
                            : fmtMoney(g.it.priceXof, currency)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* LA LIGNE DU CATALOGUE (maquette écran 3) : une seule phrase qui
                dit combien, et un geste qui ouvre ou referme tout. */}
            {/* LE CATALOGUE COMPLET, À UN TOUCHER (1er décembre 2026) : fermé à
                l'ouverture d'une vente, le rituel du rendez-vous est déjà au ticket. */}
            {groups.length > 0 && (
              <button className="trv-catall" onClick={() => setCatalogueOuvert((v) => !v)} aria-expanded={catalogueOuvert}>
                <span>Tout le catalogue, {nbOffre} prestation{nbOffre > 1 ? 's' : ''} & produits</span>
                <span className="trv-catall__go">{catalogueOuvert ? 'Fermer ▴' : 'Ouvrir ▾'}</span>
              </button>
            )}
            {catalogueOuvert && groups.map((g, gi) => {
              const [fon, ...rest] = g.label.split(' · ');
              const open = !collapsed.has(g.key);
              /* Le bandeau du MONDE quand il change — Atelier, plateau,
                 Studio, la Gamme, l'Académie. */
              const nouveauMonde = g.monde && g.monde !== groups[gi - 1]?.monde;
              return (
                <div key={g.key} className="trv-catgroup" style={gi > 0 ? { borderTop: '1px solid var(--hairline)', marginTop: 18, paddingTop: 16 } : undefined}>
                  {nouveauMonde && (
                    <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--copper-700)', borderBottom: '2px solid var(--copper-300)', paddingBottom: 6, marginBottom: 12 }}>
                      {g.monde}
                    </div>
                  )}
                  <div className="trv-catgroup__head" onClick={() => toggleGroup(g.key)} style={{ cursor: 'pointer' }} role="button" title={open ? 'Replier' : 'Déplier'}>
                    <span style={{ marginRight: 8, color: 'var(--ink-soft)', fontSize: 12, flex: 'none' }}>{open ? '▾' : '▸'}</span>
                    <span className="trv-catgroup__fon">{fon}</span>
                    {rest.length > 0 && <span className="trv-catgroup__label">{rest.join(' · ')}</span>}
                    <span className="trv-catgroup__count">{g.items.length}</span>
                  </div>
                  {open && (
                    <div className="tr-grid tr-grid--2">
                      {g.items.map((it) => (
                        <button key={it.key} className="trv-pick" disabled={!!rituelFige && it.kind !== 'product'} title={rituelFige && it.kind !== 'product' ? RAISON_DE_LA_GAMME_SEULE : undefined} onClick={() => add(it.key)}>
                          <div className="n">{it.n}{clairDe(it.key) && <small className="trv-pick__clair">{clairDe(it.key)}</small>}</div>
                          <div className="p">
                            {it.mode === 'devis'
                              ? 'sur devis, montant à saisir au ticket'
                              : it.mode === 'variable'
                                ? `dès ${fmtMoney(it.priceXof, currency)}`
                                : fmtMoney(it.priceXof, currency)}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          )}
              {!ticketVerrouille && (!rituelFige || lines.length > 0) && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 16, fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--ink-soft)' }}>
                <span>{rituelFige ? 'Sous-total de la Gamme' : 'Sous-total'}</span>
                <span>{fmtMoney(Math.round(subXof), currency)}</span>
              </div>
              )}
              {/* CE QUE LE RENDEZ-VOUS APPORTE SE LIT (10 octobre 2026) : sa
                  remise et l'argent qu'il a déjà reçu, sous le sous-total. */}
              {ticket.remiseDuRendezVousXof > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--copper-700)' }}>
                  <span>Remise du rendez-vous</span>
                  <span>−{fmtMoney(ticket.remiseDuRendezVousXof, currency)}</span>
                </div>
              )}
              {ticket.acompteXof > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, fontFamily: 'var(--font-sans)', fontSize: 13, color: 'var(--ink-soft)' }}>
                  <span>Déjà reçu pour ce rendez-vous</span>
                  <span>−{fmtMoney(ticket.acompteXof, currency)}</span>
                </div>
              )}
              {/* « ACOMPTE REÇU ET VÉRIFIÉ » (V3, la case de la fenêtre) : un
                  rituel encore au ticket ; le rituel figé la porte plus haut. */}
              {!rituelFige && acompteAVerifier && rituelChoisi && (
                <label className="trv-reprise__case" data-caisse="acompte-a-verifier" style={{ paddingTop: 8 }}>
                  <input type="checkbox" checked={acompteVerifie} disabled={occupe} onChange={(e) => setAcompteVerifie(e.target.checked)} />
                  <span>Acompte de {fmtMoney(Math.round(rituelChoisi.depositXof ?? 0), currency)} reçu et vérifié, déduit du reste</span>
                </label>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '14px 0 4px' }}>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--color-indigo)' }}>Net à payer</span>
                <span className="trv-net">{fmtMoney(aPayerXof, currency)}</span>
              </div>
            </TempsDeLaCaisse>
            {/* LE RESTE D'UNE FACTURE (V4), UNE ÉCHÉANCE, UNE CARTE, UN AVOIR (V5) : ni remise, ni Gamme. Les deux blocs n'ont pas d'objet. */}
            {!ticketVerrouille && (<>
            <TempsDeLaCaisse titre="Les remises" verrou={verrou} resume={[promoXof > 0 ? `${codePromo?.code ?? offreCodee?.code ?? ''} −${fmtMoney(promoXof, currency)}` : '', ticket.remisePct > 0 ? `−${ticket.remisePct} %` : '', ticket.remiseXof > 0 ? `−${fmtMoney(ticket.remiseXof, currency)}` : '', remiseGamme > 0 ? `gamme −${remiseGamme} %` : '', soinPose ? 'récompense posée' : ''].filter(Boolean).join(' · ') || (offreProposee ? `Aucune · l’offre ${offreProposee.offre.title} peut s’appliquer` : 'Aucune')}
              etat="facultatif" fait={promoXof > 0 || ticket.remisePct > 0 || ticket.remiseXof > 0 || remiseGamme > 0 || !!soinPose} ouvert={tempsOuvert === 'remises'} onBascule={() => bascule('remises')}>
              {/* LE RITUEL FIGÉ SUR SA PIÈCE (V3) : ses remises y sont déjà ; un
                  Moment n'en prend aucune. Ici, seule la Gamme de ce passage. */}
              {rituelFige && (
                <p className="trv-stk-sous" data-caisse="remises-du-rituel-fige" style={{ margin: '0 0 8px' }}>
                  {rituelFige.moment ? 'Pas de remise sur une part de Moment.' : `Les remises du rituel sont sur sa pièce ${rituelFige.piece?.number ?? ''}.`} Ici, seules la remise de la Gamme et celle d’une ligne de produit s’appliquent.
                </p>
              )}
              {/* L'OFFRE QUI COURT SE PROPOSE (24 octobre 2026) : un geste, jamais en
                  silence. Ni elle, ni la remise sur tout, ni la remise manuelle, ni
                  un code ne se posent sur un rituel figé (V3) : elles ne s'y
                  affichent donc pas, un geste sans effet mentirait. */}
              {offreProposee && !rituelFige && (
                <div className="trv-propose">
                  <span>L’offre <b>{offreProposee.offre.title}</b> court : <b>{offreProposee.offre.code}</b> retirerait {fmtMoney(offreProposee.retireXof, currency)} sur les prestations, hors gamme.</span>
                  <button type="button" className="mnd-btn mnd-btn--copper mnd-btn--sm" onClick={() => setCodeTape(offreProposee.offre.code ?? '')}>Appliquer</button>
                </div>
              )}
              {!rituelFige && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 0', borderBottom: '1px solid var(--hairline)', flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', maxWidth: 84, lineHeight: 1.3 }}>
                  Remise globale facture
                </span>
                {/* CENT POUR CENT SUR L'ENSEMBLE REND LE TICKET GRATUIT, produits
                    compris. C'est un vrai geste de la Maison — une visite
                    offerte, une réparation après une erreur — et le NET À PAYER,
                    en gros caractères sous le ticket, est ce qui le rend
                    impossible à ne pas voir. */}
                {/* 50 % et 100 % : la direction seulement (10 octobre 2026). */}
                {[0, ...tauxPermis(estDirection)].map((pct) => (
                  <button key={pct} className={`trv-pill ${globalDisc === pct ? 'is-active' : ''}`} onClick={() => setGlobalDisc(pct)}>
                    {pct === 0 ? '0' : `−${pct}%`}
                  </button>
                ))}
                {/* LE RITUEL SÓWÀ™ HORS DE LA REMISE SUR TOUT (4 novembre 2026) :
                    elle porte sur le reste du ticket, et l'écran le dit. */}
                {ticket.sansRemiseXof > 0 && (
                  <span style={{ flexBasis: '100%', fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    {ditLeGesteSansRemise(lines.find((l) => l.sansRemise)?.n)} La remise porte sur le reste du ticket.
                  </span>
                )}
              </div>
              )}

              {/* ── LA REMISE GAMME — 23 octobre 2026 ─────────────────────
                  « La gamme doit avoir sa remise à part » (Yéman). Les produits
                  seuls ; le code des prestations ne l'efface jamais. Elle ne
                  paraît que si le ticket porte un produit. */}
              {lines.some((l) => l.kind === 'product') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 0', borderBottom: '1px solid var(--hairline)', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', maxWidth: 84, lineHeight: 1.3 }}>
                    Remise gamme
                  </span>
                  {[0, ...tauxPermis(estDirection)].map((taux) => (
                    <button key={taux} className={`trv-pill ${remiseGamme === taux ? 'is-active is-active--copper' : ''}`} onClick={() => setRemiseGamme(taux)}>
                      {taux === 0 ? '0' : `−${taux}%`}
                    </button>
                  ))}
                </div>
              )}

              {/* Remise manuelle en CFA — geste de comptoir, retranchée après le %. */}
              {!rituelFige && (<>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 0', borderBottom: '1px solid var(--hairline)', flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', maxWidth: 84, lineHeight: 1.3 }}>
                  Remise manuelle
                </span>
                <input
                  className="mnd-input"
                  type="number"
                  min={0}
                  value={globalDiscXof}
                  onChange={(e) => setGlobalDiscXof(Math.min(plafondDeRemiseXof(estDirection, subXof), Math.max(0, Math.round(Number(e.target.value) || 0))))}
                  title={estDirection ? undefined : 'Au-delà de la moitié du ticket, la remise appartient à la direction.'}
                  style={{ width: 130, textAlign: 'right' }}
                  placeholder="0"
                  aria-label={`Remise manuelle en ${currency}`}
                />
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>{currency}</span>
              </div>

              {/* ── LA REMISE À SON NOM (son code) ────────────────────────
                  Dit « Code de promotion » jusqu'au 27 octobre 2026 ; la spec
                  de l'Assistant Maison (§5.4, §8) nomme ce qui baisse un prix :
                  le champ garde sa mécanique, il reçoit aussi un code d'offre.
                  Un code par cliente, à usage unique, valable 48 heures. Le
                  REFUS DIT POURQUOI : « déjà utilisé mardi à 11 h », « ce code
                  appartient à une autre cliente », « expiré dimanche à 14 h ».
                  Un refus muet fait accuser la caisse devant tout le monde. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 0', borderBottom: '1px solid var(--hairline)', flexWrap: 'wrap' }}>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', maxWidth: 84, lineHeight: 1.3 }}>
                  Remise à son nom
                </span>
                <input
                  className="mnd-input"
                  value={codeTape}
                  onChange={(e) => setCodeTape(e.target.value.toUpperCase().slice(0, 40))}
                  style={{ width: 180, letterSpacing: '.06em' }}
                  aria-label="Remise à son nom · le code de la cliente"
                />
                {promoXof > 0 && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: '#41604A', fontWeight: 600 }}>
                    −{fmtMoney(promoXof, currency)}{offreCodee ? ` · offre ${offreCodee.title}` : ''}
                    {ticket.arrondiXof > 0 && ` · arrondi au ${fmtMoney(PALIER_DU_CODE_XOF, currency)} supérieur`}
                  </span>
                )}
                {/* L'ARRONDI QUI MANGE TOUT LE CODE SE DIT : sinon le code tapé
                    semble ignoré par la caisse. */}
                {!refusDuCode && ticket.codeMangeParLArrondi && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    L’arrondi au {fmtMoney(PALIER_DU_CODE_XOF, currency)} supérieur reprend toute la remise de ce code sur ce ticket.
                  </span>
                )}
                {refusDuCode && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--color-brique, #96412E)' }}>
                    {refusDuCode}
                  </span>
                )}
                {/* CE QU'ON ÉCARTE SE NOMME : une remise qui disparaît en
                    silence passe pour une erreur de caisse. */}
                {!refusDuCode && cumul.ecartee && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    On garde {cumul.source} ; {cumul.ecartee} est écarté{cumul.codeConsomme ? 'e' : ''}.
                  </span>
                )}
                {!refusDuCode && codePromo && promoBrutXof === 0 && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    Ce code ne couvre aucune prestation de ce ticket : il reste utilisable.
                  </span>
                )}
                {!refusDuCode && offreCodee && promoBrutXof === 0 && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)' }}>
                    L’offre {offreCodee.title} ne couvre aucune prestation de ce ticket.
                  </span>
                )}
                {/* LE MERCREDI DE LA MAISON SE DIT, ET S'ÉCARTE (2 novembre 2026) :
                    posé de lui-même, il ne s'applique jamais en silence. */}
                {offreDuMercredi && jugeDuTicket && (
                  <span className="trv-places" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)', display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {jugeDuTicket.aPlaces
                      ? `${ditLaPlaceDuRdv(jugeDuTicket)} · −${offreDuMercredi.discountPct ?? 0} %, posée d’elle-même sur ce ticket.`
                      : `${offreDuMercredi.title} : posé de lui-même, la venue tombe un jour de l’offre.`}
                    <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" onClick={() => setMercrediEcarteSur(cleDuTicket)}>Ne pas l’appliquer</button>
                  </span>
                )}
                {!offreDuMercredi && !codeSaisi.trim() && mercrediEcarteSur === cleDuTicket && (
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--copper-700)', display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    L’offre du jour n’est pas appliquée à ce ticket.
                    <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" onClick={() => setMercrediEcarteSur(null)}>L’appliquer</button>
                  </span>
                )}
                {/* L'HEURE D'ARRIVÉE (18 décembre 2026) : figée à l'ouverture, corrigée d'un geste. */}
                {arriveeAuComptoir && (
                  <label className="trv-arrivee" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    Arrivée
                    <input
                      className="mnd-input" type="time" value={heureDArrivee ?? ''} style={{ width: 96 }}
                      onChange={(e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) setHeureDArrivee(e.target.value); }}
                      aria-label="Heure d’arrivée de la cliente"
                    />
                  </label>
                )}
                {placeOtee && placeOtee.rdvId === apptToSettle && (
                  <span className="trv-places" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
                    {placeOtee.texte}
                  </span>
                )}
                {/* L'HEURE HORS DE LA PLAGE (18 décembre 2026) : une ligne, sans bouton. */}
                {plageDuTicket && (
                  <span className="trv-places" style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
                    {plageDuTicket.texte}
                  </span>
                )}
              </div>
              </>)}

              {soinsDispo.length > 0 && (
                <div style={{ marginTop: 12, border: '1px solid var(--copper-300)', borderRadius: 'var(--radius-md)', background: 'var(--copper-50)', padding: '10px 12px', display: 'grid', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>Ses récompenses · une par ticket</span>
                  {soinsDispo.map((s) => {
                    const pose = soinPose?.id === s.id;
                    const g = genreEffectif(s, posClient?.choixRecompenses);
                    /* Un soin offert est une prestation : sur un rituel figé, il attend une autre vente (relecture du 3 décembre 2026). */
                    const soinPossible = !rituelFige && !!cleDuSoin(s);
                    const remisePossible = !!cleDeLaRemise(s);
                    return (
                      <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12.5, color: 'var(--color-indigo)' }}>{g === 'a-choisir' ? 'À choisir : un soin, ou une remise produit' : s.libelle}<span style={{ display: 'block', fontSize: 11, color: 'var(--copper-700)' }}>{s.raison}</span></span>
                        {pose ? <button type="button" className="mnd-btn mnd-btn--ghost mnd-btn--sm" onClick={retireLeSoin}>Retirer</button> : (
                          <span style={{ display: 'flex', gap: 6 }}>
                            {(g === 'soin' || g === 'a-choisir') && <button type="button" className="mnd-btn mnd-btn--copper mnd-btn--sm" disabled={!!soinPose || !soinPossible} onClick={() => offreLeSoin(s, 'soin')}>{g === 'a-choisir' ? 'Soin' : 'Offrir'}</button>}
                            {(g === 'remise' || g === 'a-choisir') && <button type="button" className="mnd-btn mnd-btn--copper mnd-btn--sm" disabled={!!soinPose || !remisePossible} onClick={() => offreLeSoin(s, 'remise')}>−{s.pct ?? 20} % produit</button>}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {!lines.some((l) => l.kind === 'service' || l.kind === 'product') && (
                    <span style={{ fontSize: 11, color: 'var(--copper-700)' }}>Ajoutez au ticket la prestation ou le produit à offrir.</span>
                  )}
                </div>
              )}

            </TempsDeLaCaisse>
            {/* ══ LA GAMME (3 décembre 2026) : après ce qu'elle prend et ses
                remises, avant le pourboire et le paiement. Un toucher met un
                produit au ticket, « − » l'en retire ; le ticket, le net et la
                barre suivent. */}
            <TempsDeLaCaisse titre="La Gamme" ancre="caisse-la-gamme" verrou={verrou} resume={nbGamme ? `${nbGamme} produit${nbGamme > 1 ? 's' : ''} · ${fmtMoney(totalGammeXof, currency)}` : 'Rien à emporter'}
              etat={nbGamme ? `${nbGamme} produit${nbGamme > 1 ? 's' : ''} · ${fmtMoney(totalGammeXof, currency)}` : 'facultatif'} fait={nbGamme > 0} ouvert onBascule={() => undefined}>
              <AuBonMoment propositions={auBonMoment} panier={panierGamme} auPanier={auPanierGamme} currency={currency} />
              <AvantDePartir branchId={branch.id} produits={products} panier={panierGamme} auPanier={auPanierGamme} currency={currency} />
              {/* « LA GAMME RÉGLÉE PAR » UN AUTRE MOYEN, avec sa caisse (V7 : la
                  fenêtre du rituel est retirée) : la vente le fait par ses parts
                  (V1), chacune à sa caisse et avec sa trace ; le stock sort sous
                  la pièce. La phrase dit le geste. */}
              {rituelChoisi && nbGamme > 0 && !ticketVerrouille && (
                <p className="trv-stk-sous" data-caisse="gamme-reglee-par" style={{ margin: 0 }}>
                  La Gamme réglée par un autre moyen que le rituel : au paiement, posez d’abord la part du rituel
                  (« En plusieurs fois », par son moyen), puis réglez les {fmtMoney(totalGammeXof, currency)} de la Gamme par le moyen voulu. Chaque part entre dans sa caisse, avec sa trace.
                </p>
              )}
              {produitsDeLaGamme.length === 0 ? (
                <span className="trv-stk-sous">Aucun produit au catalogue pour l’instant.</span>
              ) : (
                <div className="trv-gamme" data-caisse="etagere">
                  {/* À DÉPLIER (3 décembre 2026, l'après-midi) : « pas tous les
                      produits visibles » (Yéman). Ce que la Maison propose
                      reste au-dessus ; l'étagère s'ouvre d'un toucher. */}
                  <button type="button" className="trv-catall" aria-expanded={etagereCaisse} data-caisse="deplier-la-gamme"
                    onClick={() => setEtagereCaisse((v) => !v)}>
                    <span>Toute la Gamme, {produitsDeLaGamme.length} produit{produitsDeLaGamme.length > 1 ? 's' : ''}</span>
                    <span className="trv-catall__go">{etagereCaisse ? 'Replier ▴' : 'Déplier ▾'}</span>
                  </button>
                  {etagereCaisse && produitsDeLaGamme.length > 8 && (
                    <input className="mnd-input" type="search" value={chercheGamme} onChange={(e) => setChercheGamme(e.target.value)}
                      placeholder="Chercher un produit…" aria-label="Chercher un produit de la Gamme" />
                  )}
                  {etagereCaisse && (
                  <div className="trv-gamme__liste">
                    {produitsDeLaGamme
                      .filter((it) => (panierGamme[it.key.slice(2)] ?? 0) > 0 || normName(it.n).includes(normName(chercheGamme)))
                      .map((it) => {
                        const q = panierGamme[it.key.slice(2)] ?? 0;
                        return (
                          <div key={it.key} className={`trv-gamme__produit ${q > 0 ? 'is-on' : ''}`}>
                            <span className="trv-gamme__nom">{it.n}</span>
                            <span className="trv-gamme__prix">{fmtMoney(it.priceXof, currency)}</span>
                            {q > 0 ? (
                              <span className="trv-qty">
                                <button type="button" aria-label={`Retirer ${it.n}`} onClick={() => dec(it.key)}>−</button>
                                <span className="q">{q}</span>
                                <button type="button" className="plus" aria-label={`Ajouter ${it.n}`} onClick={() => add(it.key)}>+</button>
                              </span>
                            ) : (
                              <button type="button" className="trv-minibtn" onClick={() => add(it.key)}>Ajouter</button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                  )}
                </div>
              )}
              <button type="button" className="trv-suivant" data-caisse="vers-le-pourboire" onClick={() => vaAuBloc('caisse-le-pourboire')}>Suivant : le pourboire</button>
            </TempsDeLaCaisse>
            </>)}
            {/* ══ LE POURBOIRE, EN MONTANT LIBRE (MND PAY, sa décision) — son
                bloc depuis le 3 décembre 2026, avant le paiement. Il n'entre
                ni dans la pièce ni dans le chiffre : il se partage entre toute
                l'équipe, comme à l'encaissement d'un rituel. */}
            {/* Une échéance, une carte, un avoir (V5) : aucun pourboire, il se partage sur un rituel ou une pièce. */}
            {pourboireOffert(genre) && (
            <TempsDeLaCaisse titre="Le pourboire" ancre="caisse-le-pourboire" verrou={verrou} resume={pourboire > 0 ? fmtMoney(pourboire, currency) : 'Aucun'}
              etat={pourboire > 0 ? fmtMoney(pourboire, currency) : 'facultatif'} fait={pourboire > 0} ouvert onBascule={() => undefined}>
              {pourboireDeja ? (
                <span className="trv-stk-sous" data-caisse="pourboire-deja">
                  Pourboire déjà reçu sur {resteDePiece ? 'cette facture' : 'ce rituel'} : {fmtMoney(pourboireDeja.montantXof, currency)}{pourboireDeja.date ? `, le ${frShortAn(pourboireDeja.date)}` : ''}. {resteDePiece ? 'Une facture' : 'Un rituel'} ne reçoit qu’un pourboire.
                  {/* Le merci d'une collecte rapprochée s'y ajoute (A5). */}
                  {merciDeLaCollecte > 0 && (beneficiaires.length
                    ? ` Le merci du règlement MTN, ${fmtMoney(merciDeLaCollecte, currency)}, s’y ajoute : déjà reçu par MTN, il va à l’équipe.`
                    : ` Le merci du règlement MTN, ${fmtMoney(merciDeLaCollecte, currency)}, n’est posé nulle part : aucune équipe sur cette branche pour le partager, il reste sur le compte MTN.`)}
                </span>
              ) : !ticketVide || (pieceSoldee && !!rituelFige?.piece) ? (
                /* Le rituel réglé (V7) : son pourboire se pose même sans Gamme. */
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0 4px', flexWrap: 'wrap' }} data-caisse="pourboire-libre">
                  {/* Les montants du merci de la page « Régler » (sa liste du 25 octobre 2026). */}
                  {[500, 1000, 2000, 5000, 10000].map((v) => (
                    <button key={v} type="button" className={`trv-pill ${pourboire === v ? 'is-active' : ''}`} aria-pressed={pourboire === v}
                      onClick={() => setPourboireStr(pourboire === v ? '0' : String(v))}>{fmtMoney(v, currency)}</button>
                  ))}
                  <label htmlFor="caisse-pourboire" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', maxWidth: 84, lineHeight: 1.3 }}>
                    Autre montant
                  </label>
                  <input id="caisse-pourboire" className="mnd-input" type="number" min={0} inputMode="numeric" value={pourboireStr}
                    onChange={(e) => setPourboireStr(e.target.value)} style={{ width: 130, textAlign: 'right' }} aria-label={`Pourboire libre en ${currency}`} />
                  <span style={{ flexBasis: '100%', fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>
                    {pourboire > 0 ? (beneficiaires.length ? `pour l’équipe, en plus de ${fmtMoney(aPayerXof, currency)}` : 'aucune équipe sur cette branche : il ne sera pas noté') : 'facultatif, pour l’équipe'}
                  </span>
                  {/* LE MERCI QUI N'EST POSÉ NULLE PART (A5) : un champ vidé, ou sans équipe ; dit comme l'excédent. */}
                  {merciNonPose > 0 && (
                    <span data-caisse="merci-non-pose" style={{ flexBasis: '100%', fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>
                      {fmtMoney(merciNonPose, currency)} du merci reçu par MTN ne sont posés nulle part : ils restent sur le compte MTN.{beneficiaires.length ? ' Remettez-les au pourboire pour l’équipe, ou rendez-les.' : ''}
                    </span>
                  )}
                  {/* Le pourboire seul d'une pièce soldée : la caisse du moyen choisi le reçoit (A2). */}
                  {pourboireSansMoyen && (
                    <span data-caisse="pourboire-sans-moyen" style={{ flexBasis: '100%', fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>
                      Dites par quel moyen elle le donne, dans « Le paiement » : il entre aujourd’hui dans cette caisse.
                    </span>
                  )}
                </div>
              ) : (
                <span className="trv-stk-sous">Le ticket d’abord : ce qu’elle prend, puis son pourboire.</span>
              )}
              <button type="button" className="trv-suivant" data-caisse="vers-le-paiement" onClick={() => vaAuBloc('caisse-le-paiement')}>Suivant : le paiement</button>
            </TempsDeLaCaisse>
            )}
            <TempsDeLaCaisse titre="Le paiement" ancre="caisse-le-paiement" resume={pay ? `${pay}${pay !== MND && activeCashbox ? ` · caisse ${activeCashbox}` : ''}${posAvoir > 0 ? ` + avoir ${fmtMoney(posAvoir, currency)}` : ''}${partsXof > 0 ? ` · ${parts.length} part${parts.length > 1 ? 's' : ''} déjà posée${parts.length > 1 ? 's' : ''}` : ''}${pourboire > 0 ? ` · pourboire ${fmtMoney(pourboire, currency)}` : ''}` : (!ticketVide && resteApresParts === 0 ? 'Rien à encaisser en plus' : 'Le moyen, la caisse, le pourboire')}
              etat={!ticketVide && (pay || resteApresParts === 0) ? 'fait' : 'à remplir'} fait={!ticketVide && (!!pay || resteApresParts === 0)} ouvert={tempsOuvert === 'paie'} onBascule={() => bascule('paie')}>
              {/* « QUI ENCAISSE ? » (Portes du paiement, P2) : seulement quand
                  le poste ne sait pas qui est là ; un toucher, avant d'écrire.
                  Le nom va sur la pièce et sur chaque versement. */}
              {!quiDuPoste && (
                <div className="trv-qui-encaisse" data-caisse="qui-encaisse">
                  <span className="trv-poshead__lb">Qui encaisse ?</span>
                  <div className="trv-qui-encaisse__noms">
                    {equipeDeLaMaison.map((m) => (
                      <button key={m.id} type="button" className={`trv-palier-chip ${quiChoisi === m.name ? 'is-active' : ''}`} aria-pressed={quiChoisi === m.name} onClick={() => setQuiChoisi(m.name)}>
                        {m.name.split(' ')[0]}
                      </button>
                    ))}
                    {equipeDeLaMaison.length === 0 && <span className="trv-stk-sous">Aucune fiche d’équipe dans cette maison : la vente s’écrit sans nom.</span>}
                  </div>
                </div>
              )}
              {/* La capture du transfert remplit le moyen et la part (19 octobre 2026) ; un MTN lu remplit sa référence (P6) ; sa date ne date la vente que pour la direction (D8). */}
              {/* Une échéance, une carte, un avoir (V5) : la capture ouvrirait « Elle l'a déjà envoyé », masqué pour ces genres ; elle ne se propose pas. */}
              {!verrou && !genreV5 && <DeposerUneCapture clientId={posClient?.id} onLecture={lisLaCapture} />}
              {/* CE QUI A VOYAGÉ AVEC LE RENDEZ-VOUS (V6) : ce que la vente a posé, dit en clair. */}
              {voyage?.pose && voyage.capture && (
                <p className="trv-stk-sous" data-caisse="capture-posee" style={{ margin: 0 }}>
                  La capture lue est posée : {fmtMoney(voyage.capture.montantXof, currency)}{voyage.capture.reference ? `, réf. ${voyage.capture.reference}` : ''}. Vérifiez, puis encaissez : elle se marquera « inscrite ».
                </p>
              )}
              {voyage?.pose && voyage.collecte && (
                <p className="trv-stk-sous" data-caisse="collecte-rapprochee" data-part={voyage.partMtn ? 'posee' : 'refusee'} style={{ margin: 0 }}>
                  {voyage.ditDeLaCollecte} {voyage.partMtn ? `Référence MTN ${voyage.collecte.reference.slice(0, 8)}… : encaissez, et la collecte se lira rapprochée.` : ''}
                </p>
              )}
              {voyage?.pose && voyage.especes && (
                <p className="trv-stk-sous" data-caisse="especes-remises" style={{ margin: 0 }}>
                  {voyage.partId
                    ? `${voyage.especes.note} : ${fmtMoney(parts.find((x) => x.id === voyage.partId)?.montantXof ?? voyage.especes.montantXof, currency)}, posées en espèces. Vérifiez les billets, puis encaissez : la déclaration passera « reçue ».`
                    : `${voyage.especes.note} : ${voyage.refusDesEspeces ?? 'rien n’est posé.'}`}
                </p>
              )}
              {/* LE TICKET VERROUILLÉ (V2) : sa pièce est émise pour le serveur ;
                  « Rouvrir » reprend la pièce (V3), jamais pendant une demande en vol. */}
              {leVerrou && pieceEmise && (
                <div className="trv-adresse-refus" role="status" data-caisse="ticket-verrouille" data-moyen={pieceEmise.moyen}>
                  <p>{leVerrou.phrase}</p>
                  {/* Ce que le serveur a fait sans fermer la vente (constats 1 et 8) : rien n'est encaissé ici. */}
                  {avisDuServeur && <p role="alert" data-caisse="avis-du-serveur">{avisDuServeur}</p>}
                  <div className="trv-adresse-refus__gestes">
                    <button type="button" className="trv-ach-lien" data-caisse="rouvrir-le-ticket" disabled={demandeEnVol || occupe} title={leVerrou.rouvrir ?? undefined} onClick={rouvreLeTicket}>Rouvrir le ticket</button>
                    {leVerrou.rouvrir && <span className="trv-stk-sous">{leVerrou.rouvrir}</span>}
                  </div>
                </div>
              )}
              {/* ══ LE PAIEMENT (Portes du paiement, P6, 3 décembre 2026) : six
                  tuiles au lieu de la grille des moyens et de FedaPay en tête ;
                  FedaPay et Tap & Go vivent sous « Autres » (D3), « Lien
                  WhatsApp » n'existe plus. La Gamme et le pourboire restent
                  au-dessus (l'ordre de la sortie, 3 décembre). */}
              <LePaiement
                currency={currency}
                /* Les tuiles et la ligne du choix, filtrées par le genre (V5) : sans Avoir, sans « Elle l'a déjà envoyé », sans le terminal. */
                tuiles={tuilesDuGenre(genre, { avoirXof: aPayerXof > 0 ? posAvoirBal : 0, enDevise: fxOnEff })}
                tuileDuMoyen={tuileDuMoyen}
                avoirAllume={avoirOuvert || posAvoir > 0}
                habituelle={tuileHabituelle}
                avoirDispoXof={posAvoirBal}
                onTuile={toucheLaTuile}
                ligne={ligneDuChoixDuGenre(genre, tuileDuMoyen === 'carte' ? 'carte' : 'mobile', ligneDuChoix)}
                frais={moyenRefuseV5 ? null : fraisDuPaiement}
                offrir={peutOffrirIci && fraisDuPaiement && (fraisDuPaiement.fraisXof > 0) ? { offerts: sansFraisTerminal, onChange: setSansFraisTerminal } : null}
                /* LES FRAIS MTN OFFERTS (Portes du paiement, VS) : la marque du rendez-vous se dit à tous ; la case, à la direction seule. */
                offrirMtn={moyenRefuseV5 || !fraisDuPaiement || !(fraisDuPaiement.fraisXof > 0) ? null
                  : marqueMtnDuRdv ? { offerts: true, onChange: () => undefined, marque: marqueMtnDuRdv.par }
                  : peutOffrirMtn ? { offerts: sansFraisMtn, onChange: setSansFraisMtn } : null}
                avoir={!estUnGenreDeV5(genre) && posAvoirBal > 0 && aPayerXof > 0 ? {
                  ouvert: avoirOuvert || posAvoir > 0, montantStr: avoirStr, maxXof: avoirMaxXof, onMontant: setAvoirStr, prisXof: posAvoir, resteXof: resteApresParts,
                  ...(payeurDuCompteId && payeurDuCompteId !== clientId ? { compte: payeurDuCompte?.name ?? 'famille' } : {}),
                  /* LA CARTE CADEAU (2 octobre 2026) se rattache sous la tuile Avoir (M12). */
                  ...(posClient ? { carte: <RattacherUneCarte porteur={posAccount} clientId={posClient.id} nom={posClient.name.split(' ')[0]} compact /> } : {}),
                } : null}
                monnaie={enEspeces && !ticketVide && resteApresParts > 0 ? {
                  duXof: duEnEspeces, donneStr, onDonne: setDonneStr, donneXof: donne, manqueXof: monnaie.manqueXof, renduXof: monnaie.renduXof,
                  ...(partEspecesPossible ? { partEspeces: ajouteLaPartEnEspeces } : {}),
                } : null}
                parts={[
                  ...(posAvoir > 0 ? [{ id: 'avoir', dit: `Avoir${payeurDuCompteId && payeurDuCompteId !== clientId ? ` · compte ${payeurDuCompte?.name ?? 'famille'}` : ''}`, montantXof: posAvoir, onRetirer: () => { setAvoirStr('0'); setAvoirOuvert(false); } }] : []),
                  ...parts.map((x) => ({ id: x.id, dit: `${x.methode}${x.caisse ? ` · ${x.caisse}` : ''}`, montantXof: x.montantXof, onRetirer: () => retireLaPart(x.id) })),
                ]}
                plusieursFois={partsOffertes(genre) && !ticketVide && resteApresParts > 0 && !!pay && pay !== MND && !fxOnEff
                  ? { partStr, onPart: setPartStr, peut: partPossible, enCours: prouveEnCours, onAjouter: () => void ajouteLaPart(), moyen: pay }
                  : null}
                resteXof={resteApresParts}
                partsXof={partsXof}
                {...(partsDebordent ? { partsAlerte: PARTS_QUI_DEBORDENT } : {})}
                occupe={occupe || verrou}
                /* LA CAISSE DU SERVEUR (V2, écran C) : MTN Collection, KkiaPay ; elle suit le moyen, personne ne la change. */
                caisse={optionServeur && !ticketVide && resteApresParts > 0 ? {
                  nom: optionServeur === 'mtn' ? CAISSE_MTN_COLLECTION : CAISSE_KKIAPAY,
                  pourquoi: optionServeur === 'mtn' ? 'MTN pose l’argent lui-même, à sa réponse.' : 'KkiaPay pose l’argent lui-même, à sa réponse.',
                } : pay && pay !== MND && !ticketVide && resteApresParts > 0 ? {
                  nom: hasCashbox ? activeCashbox : '',
                  ...(hasCashbox ? { pourquoi: proposeePos.pourquoi } : {}),
                  /* La caisse suit le moyen ; la direction la change (D8). Sans
                     caisse, rien ne s'encaisse en devise : on le dit. */
                  ...(hasCashbox && peutChangerPos ? {
                    choix: (
                      <select className="mnd-select" value={activeCashbox} aria-label="La caisse"
                        onChange={(e) => { setCashbox(e.target.value); setCaisseTouchee(true); }}
                        style={{ fontFamily: 'var(--font-serif)', fontSize: 15, color: 'var(--color-indigo)', maxWidth: '100%' }}>
                        {/* Jamais la caisse d'un autre caissier à qui n'est pas la direction. */}
                        {caissesAuChoix(eligibleBoxes, { staffId: maFiche?.id, estDirection, anneePassee: false, garder: activeCashbox }).map((c) => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                        {/* La caisse du paiement qui naîtra à l'encaissement. */}
                        {caisseANaitre && !eligibleBoxes.some((c) => c.name === activeCashbox) && <option value={activeCashbox}>{activeCashbox}</option>}
                      </select>
                    ),
                  } : !hasCashbox ? {
                    choix: <span className="trv-stk-sous">{fxOnEff ? `Aucune caisse en ${payCurrency}, créez-en une dans Dépenses` : 'Aucune caisse, créez-en une dans Dépenses'}</span>,
                  } : {}),
                } : null}
                date={{
                  valeur: dateVente, dite: dateDite, aujourdhui: dateVente === todayIso(),
                  /* LA DATE DE LA VENTE (15 septembre 2026) : la direction seule la change (D8, 3 décembre 2026). */
                  /* Sous le verrou (V2), la date ne bouge plus non plus : la pièce est émise à son jour. */
                  /* Une carte cadeau (V5) : son écrivain la date du jour local, la date ne se change pas ici. */
                  peutChanger: estDirection && !verrou && genre !== 'carte', onChange: (iso) => setDateVente(iso || todayIso()),
                  ...(avisDeLaDate ? { avis: avisDeLaDate } : genre === 'carte' ? { avis: 'Une carte cadeau se date du jour où elle est encaissée.' } : {}),
                }}
              >
              {/* LA CARTE CADEAU, sans avoir encore : rattachée ici, elle devient la tuile Avoir. */}
              {posClient && !genreV5 && !(posAvoirBal > 0 && aPayerXof > 0) && (
                <RattacherUneCarte porteur={posAccount} clientId={posClient.id} nom={posClient.name.split(' ')[0]} compact />
              )}
              {/* ZELLE, NOTÉ À LA MAIN : rien ne le confirme seul. On donne
                  l'adresse à la cliente, et l'on encaisse quand le relevé
                  américain montre l'argent. */}
              {zelleChoisi && (
                <div style={{ border: '1px solid var(--copper-300)', borderRadius: 3, background: 'var(--surface-card)', padding: '10px 12px', fontFamily: 'var(--font-sans)', fontSize: 12.5, color: 'var(--color-indigo)', lineHeight: 1.55 }}>
                  {reglagesMnd?.zelle?.adresse
                    ? <>À envoyer par Zelle à <b>{reglagesMnd.zelle.adresse}</b>{reglagesMnd.zelle.titulaire ? ` (${reglagesMnd.zelle.titulaire})` : ''}, en dollars.</>
                    : <>L’adresse Zelle de la Maison n’est pas posée (Paramètres › FedaPay).</>}
                  {' '}Encaissez seulement quand le relevé du compte américain montre l’argent.
                </div>
              )}
              {/* Devise étrangère — visible seulement quand la maison l'a ouvert
                  (Paramètres). La facture reste en {currency} : on ne consigne ici
                  que ce qui a été REÇU au comptoir, et à quel taux. */}
              {deviseDuPaiement && (
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
                  1 {deviseDuPaiement} = {fxRateNum > 0 ? `${fxRateNum} ${currency}` : '…'} ·{' '}
                  <input className="mnd-input" type="number" min={0} step="any" value={fxRate} onChange={(e) => setFxRate(e.target.value)} style={{ width: 100, textAlign: 'right' }} aria-label={`Taux : 1 ${deviseDuPaiement} en ${currency}`} />
                  {' '}À recevoir : <b style={{ color: 'var(--color-indigo)' }}>{fxAmount > 0 ? `${fxAmount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${deviseDuPaiement}` : '…'}</b>
                </div>
              )}
              {settings.fxEnabled && !deviseDuPaiement && deviseOfferte(genre) && (
                <div style={{ border: '1px solid var(--copper-300)', borderRadius: 3, background: 'var(--surface-card)', padding: '11px 13px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>
                      Régler en devise étrangère
                    </span>
                    <Toggle on={fxOn} onToggle={() => setFxOn((v) => !v)} />
                  </div>
                  {fxOn && (
                    <>
                      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        <select
                          className="mnd-select"
                          value={fxCode}
                          onChange={(e) => { setFxCode(e.target.value); setFxRate(String(rateToXof(e.target.value) || '')); }}
                          style={{ flex: '1 1 120px' }}
                          aria-label="Devise reçue"
                        >
                          {CURRENCIES.filter((c) => c.code !== currency).map((c) => (
                            <option key={c.code} value={c.code}>{c.code} · {c.name}</option>
                          ))}
                        </select>
                        <input
                          className="mnd-input"
                          type="number"
                          min={0}
                          step="any"
                          value={fxRate}
                          onChange={(e) => setFxRate(e.target.value)}
                          placeholder="Taux"
                          style={{ width: 110, textAlign: 'right' }}
                          aria-label={`Taux : 1 ${fxCode} en ${currency}`}
                        />
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginTop: 8, lineHeight: 1.5 }}>
                        1 {fxCode} = {fxRateNum > 0 ? `${fxRateNum} ${currency}` : '…'} · taux du jour, à corriger si besoin
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--copper-300)' }}>
                        <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>À encaisser</span>
                        <span className="mnd-serif" style={{ fontSize: 20, color: 'var(--color-indigo)' }}>
                          {fxAmount > 0 ? `${fxAmount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${fxCode}` : '—'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {fxOnEff && !hasCashbox && (
                <div className="trv-pdf-hint" style={{ color: 'var(--color-indigo)' }}>
                  Aucune caisse ne tient des {fxCodeEff}, créez-la dans Dépenses (Devise détenue :
                  {' '}{fxCodeEff}) avant d’encaisser. Les billets étrangers ne peuvent pas rejoindre
                  le tiroir de la maison.
                </div>
              )}

              {/* LA TRACE DU MOYEN (18 octobre 2026), une par part : le chèque,
                  la carte, KkiaPay ; « Elle l'a déjà envoyé » (P6) : le compte
                  touché, sa référence ou un mot, le refus qui nomme la pièce. */}
              {famPay && !ticketVide && resteApresParts > 0 && (
                <div>
                  {famPay === 'momo' ? (
                    <ChampsDuMtnNote
                      /* Une part posée repart d'un champ vide : sa référence est déjà prise par elle. */
                      key={`momo-${parts.length}`}
                      valeur={traceCaisse.momo}
                      onChange={(m) => setTraceCaisse((t) => ({ ...t, momo: m }))}
                      branchId={branch.id}
                      compte={familleDuMoyen(pay) === 'momoPrive' ? 'perso' : 'maison'}
                      onCompte={(c) => { payTouche.current = true; setPay(methodeDeLaTuile(c === 'perso' ? 'momoPrive' : 'momo', methods)); }}
                      refDeLaCapture={refDeLaCapture || undefined}
                      autres={pieceDuPaiement}
                      refusServeur={refusMtn ?? undefined}
                    />
                  ) : (
                    <ChampsDeLaTrace famille={famPay} valeur={traceCaisse} onChange={setTraceCaisse} branchId={branch.id} montantXof={resteApresParts}
                      dejaDansLePaiement={refsKkiapayDuPaiement} pourUnCredit={!!genreV5}
                      {...(optionDuPay === 'kkiapayRecu' ? { titreKkiapay: 'Son paiement KkiaPay, déjà reçu' } : {})} />
                  )}
                  {messageMtn && <span role="alert" className="trv-stk-sous" style={{ display: 'block', marginTop: 6, color: 'var(--color-brique, #96412E)' }}>{messageMtn}</span>}
                </div>
              )}
              {/* ══ LES MOYENS DU SERVEUR (V2, écran C) : Payer par MTN, KkiaPay au
                  Trône, le QR de son rendez-vous. Le panneau émet la pièce du
                  ticket (`emetLaPieceDuServeur`), fait la demande, et c'est le
                  serveur qui pose l'argent ; la vente se ferme seule
                  (`fermeSurLArgent`). Le ticket qui n'égale plus le rituel le dit. */}
              {optionServeur && rituelChoisi && !ticketVide && resteApresParts > 0 && (
                <div data-caisse="moyens-du-serveur" data-serveur={optionServeur} data-mnd-serveur="panneau">
                  {!verdictServeur.ok ? (
                    <p role="alert" className="trv-paiement__alerte" data-caisse="serveur-refuse">
                      {optionServeur === 'mtn' ? 'Payer par MTN' : optionServeur === 'kkiapay' ? 'KkiaPay' : 'Le QR de son rendez-vous'} ne peut pas partir : {verdictServeur.raison}.
                    </p>
                  ) : optionServeur === 'mtn' ? (
                    <PayerParMtnAuTrone
                      rdvId={rituelChoisi.id}
                      telephone={posPayer?.phone ?? posClient?.phone}
                      resteXof={resteApresParts}
                      pourboireXof={pourboire}
                      currency={currency}
                      emetLaPiece={() => emetLaPieceDuServeur('mtn')}
                      /* L'argent est posé (reçu confirmé) : la vente juge la pièce, puis se ferme. */
                      onRegle={fermeSurLArgent}
                      /* Fermer sans rien écrire (à rapprocher, pas encore posé, délai). */
                      onQuitte={quitteLeServeur}
                      onOccupe={setDemandeEnVol}
                      onPanne={() => signaleUnePanne('mtn')}
                      onFerme={signaleMtnFerme}
                      onReussite={() => signaleUneReussite('mtn')}
                      /* « Encaisser 25 416 F + 1 000 F de pourboire » : la part frais compris (la Maison les ajoute, M06), le pourboire dit à côté (constat 9). */
                      libelleDuBouton={libelleDuBoutonMtn(boutonXof, pourboire, (n) => fmtMoney(n, currency))}
                      /* Les frais MTN offerts (VS) : la marque du rendez-vous, ou la case de la direction ; le serveur décide. */
                      fraisOfferts={fraisMtnOfferts}
                    />
                  ) : optionServeur === 'kkiapay' ? (
                    <PayerParKkiapayAuTrone
                      rdvId={rituelChoisi.id} currency={currency}
                      emetLaPiece={() => emetLaPieceDuServeur('kkiapay')} onRegle={fermeSurLArgent} onQuitte={quitteLeServeur} onOccupe={setDemandeEnVol}
                      telephone={posPayer?.phone ?? posClient?.phone} nom={posPayer?.name ?? posClient?.name}
                      resteXof={resteApresParts} pourboireXof={pourboire}
                      /* « Encaisser 25 000 F » : sans les frais, KkiaPay les ajoute lui-même, la phrase dit 25 375 F (M06). */
                      libelleDuBouton={`Encaisser ${fmtMoney(resteApresParts, currency)}`}
                    />
                  ) : (
                    <QrDuReglementEnLigne rdvId={rituelChoisi.id} currency={currency} emetLaPiece={() => emetLaPieceDuServeur('qrKkiapay')} onRegle={fermeSurLArgent} onQuitte={quitteLeServeur} onOccupe={setDemandeEnVol} resteXof={resteApresParts} />
                  )}
                </div>
              )}
              {/* ══ « ENVOYER LE LIEN RÉGLER » (V2, D6, écran G) : à la place de
                  « Lien WhatsApp ». Pour un rendez-vous seulement ; la même pièce
                  s'émet ; la vente reste à régler, rien n'entre en caisse. */}
              {leLienSOffre && (
                <div className="trv-lien-regler" data-caisse="lien-regler">
                  <span className="trv-paiement__lb">Elle n’est plus au comptoir ?</span>
                  <Button variant="ghost" size="sm" data-caisse="envoyer-le-lien-regler"
                    disabled={!verdictServeur.ok || !telDuLien || occupe || demandeEnVol}
                    title={!verdictServeur.ok ? `Le lien ne peut pas partir : ${verdictServeur.raison}` : numeroDuLien.raison ? `Le lien ne peut pas partir : ${numeroDuLien.raison}` : undefined}
                    onClick={() => void envoieLeLienRegler()}>
                    Envoyer le lien Régler · {fmtMoney(resteApresParts, currency)}
                  </Button>
                  <span className="trv-stk-sous" data-caisse="lien-regler-raison">
                    {!verdictServeur.ok
                      ? `Le lien ne peut pas partir : ${verdictServeur.raison}.`
                      : numeroDuLien.raison
                        /* Sans numéro, la raison est dite (constat 10). */
                        ? `Le lien ne peut pas partir : ${numeroDuLien.raison}.`
                        : 'Le message s’ouvre dans sa conversation, à relire puis envoyer ; elle règle par MTN, KkiaPay ou carte. Rien n’entre en caisse avant l’argent.'}
                  </span>
                </div>
              )}
              </LePaiement>

              {/* Une carte ou un avoir n'ont pas de pièce, donc pas de reçu à envoyer (constat 5). */}
              {(posClient?.phone || (posPayer && posPayer.id !== posClient?.id && posPayer.phone)) && !ticketVide && recuOffert(genre) && (
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
                  <input type="checkbox" checked={envoyerRecu && !sansPapierPos} disabled={sansPapierPos} onChange={(e) => setEnvoyerRecu(e.target.checked)} />
                  {sansPapierPos ? 'Pas de reçu par WhatsApp : sa fiche le demande'
                    /* Le reçu va à la payeuse (V4, V7 : celle qui offre, le parent payeur). */
                    : posPayer && posPayer.id !== posClient?.id && posPayer.phone ? `Envoyer le reçu sur le WhatsApp de ${posPayer.name.split(' ')[0]}, qui paie` : 'Envoyer le reçu sur son WhatsApp'}
                </label>
              )}
              {recuHint && <div className="trv-pdf-hint" style={{ marginTop: 10 }}>{recuHint}</div>}
              {devisMissing.length > 0 && (
                <div className="trv-pdf-hint" style={{ marginTop: 10, color: 'var(--copper-700)' }}>
                  Saisissez le montant convenu de « {devisMissing[0].n} » sur sa ligne du ticket avant d’encaisser.
                </div>
              )}
              {waHint && <div className="trv-pdf-hint" style={{ marginTop: 10 }}>{waHint}</div>}
              {/* Ce pied promettait une « réconciliation MoMo automatique » qui
                  n'existait pas (16 octobre 2026) : il dit désormais ce qui est vrai. */}
              <div style={{ textAlign: 'center', marginTop: 10, fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>
                {mndOn ? 'Reçu WhatsApp · FedaPay se rapproche seul, le code MoMo se rapproche au relevé.' : 'Reçu WhatsApp · le code MoMo se rapproche au relevé.'}
              </div>
            </TempsDeLaCaisse>
          </div>
              {pay === MND && (
                <PanneauMndPay
                  style={{ marginTop: 16 }}
                  branchId={branch.id}
                  /* La pièce reprise (V3), le reste d'une facture (V4) : la demande nomme CETTE pièce, jamais le ticket. */
                  pieceId={pieceReprise?.id ?? resteDePiece?.piece.id ?? ticketId}
                  clientId={posClient?.id}
                  telephone={posClient?.phone}
                  cliente={posClient}
                  /* L'argent que la pièce porte et que le carnet ignore s'inscrit
                     d'abord (V3) : à 0 F, le panneau ne demande rien. */
                  montantXof={horsCarnet > 0 ? 0 : resteApresParts}
                  pourboireXof={pourboire}
                  libelle={`${maisonNom()} · ${posClient ? posClient.name.split(' ')[0] : 'ticket du comptoir'}`}
                  currency={currency}
                  reglages={reglagesMnd}
                  /* Tap & Go touché sous « Autres » (D3) : le panneau s'ouvre sur lui ;
                     FedaPay touché ensuite le ramène à MTN (mineur 9 de la relecture : l'écran
                     disait FedaPay, le panneau demandait par Tap & Go). */
                  moyenDeDepart={tapGoChoisi ? 'tapgo' : 'mtn'}
                  /* LES PANNES ET LES RÉUSSITES DITES À LA SANTÉ DES MOYENS (lot A), comme la fenêtre les disait (V7). */
                  onPanne={() => signaleUnePanne('fedapay')}
                  onReussite={() => signaleUneReussite('fedapay')}
                  onPayee={(d) => void checkout(d)}
                  ferme={venteFermee ? 'Un règlement est arrivé pendant la vente.' : undefined}
                  avantDeDemander={gardeAvantMndPay}
                />
              )}
            {/* « RÉGLÉE À HH:MM PENDANT QUE VOUS ENCAISSIEZ » (P5, L15) : un
                versement arrivé pendant la vente ferme le bouton ; la vente se
                rouvre par la même règle que l'adresse. */}
            {venteFermee && (
              <div className="trv-adresse-refus" role="status" data-garde="vente-fermee">
                <p>{ditLaVente(verdictDeLaVente, (n) => fmtMoney(n, currency))}</p>
                <div className="trv-adresse-refus__gestes">
                  <button type="button" className="trv-ach-lien" disabled={occupe} onClick={rouvreLaVente}>Rouvrir la vente</button>
                </div>
              </div>
            )}
            {/* UN GENRE DE V5 : l'écrivain a refusé, ou un versement est arrivé sur la formule pendant la vente ; rien n'est écrit. */}
            {avisV5 && (
              <div className="trv-adresse-refus" role="alert" data-caisse="avis-du-genre" data-geste-apres={gesteApresLeRefus({ refusDuServeur })}>
                <p>{avisV5}</p>
                {/* UN REFUS DU SERVEUR (constat 2) : « Réessayer » garde l'identifiant ;
                    rouvrir en tirerait un neuf, et un serveur qui avait écrit verserait deux fois. */}
                {gesteApresLeRefus({ refusDuServeur }) === 'reessayer' ? (
                  <>
                    <p className="trv-stk-sous">{REESSAYER_DIT}</p>
                    <div className="trv-adresse-refus__gestes">
                      <button type="button" className="trv-ach-lien" data-caisse="reessayer" disabled={occupe} onClick={() => { setAvisV5(null); setRefusDuServeur(false); }}>Réessayer</button>
                    </div>
                  </>
                ) : (
                  <div className="trv-adresse-refus__gestes">
                    <button type="button" className="trv-ach-lien" disabled={occupe} onClick={rouvreLaVente}>Rouvrir la vente</button>
                  </div>
                )}
              </div>
            )}
            {/* UN MOYEN QUE LE GENRE REFUSE (V5) : sa raison, en clair, sous le bloc du paiement. */}
            {moyenRefuseV5 && !ticketVide && (
              <div className="trv-adresse-refus" role="status" data-caisse="moyen-refuse-par-le-genre"><p>{moyenRefuseV5}</p></div>
            )}
            {/* LA PIÈCE REPRISE A CHANGÉ PENDANT LA VENTE (V3) : rien n'est écrit. */}
            {avisDeLaReprise && (
              <div className="trv-adresse-refus" role="alert" data-caisse="reprise-changee">
                <p>{avisDeLaReprise}</p>
                <div className="trv-adresse-refus__gestes">
                  <button type="button" className="trv-ach-lien" disabled={occupe} onClick={rouvreLaVente}>Rouvrir la vente</button>
                </div>
              </div>
            )}
            {/* LE PAIEMENT EN PARTIE (V3, la fenêtre du 17 août 2026) : des parts
                plus petites que le reste ; le reste attend sur la pièce, qui reste
                « envoyée ». La Maison avertit du plafond de crédit, elle ne bloque
                pas (26 août). Le pourboire posé s'écrit avec ces parts et se
                partage à l'équipe : le bouton le dit (relecture du 3 décembre). */}
            {partielPossible && pay !== MND && (
              <div className="trv-reprise__partiel" data-caisse="paiement-en-partie">
                <Button variant="ghost" data-caisse="encaisser-en-partie"
                  disabled={occupe || quiManque || venteFermee || horsCarnet > 0 || horsGamme.length > 0 || !!avisDeLaReprise || partsDebordent || devisMissing.length > 0}
                  onClick={() => void checkout(undefined, true)}>
                  Encaisser {fmtMoney(partsXof + posAvoir, currency)}{pourboire > 0 && beneficiaires.length ? ` + pourboire ${fmtMoney(pourboire, currency)}` : ''} · il restera {fmtMoney(resteApresParts, currency)}
                </Button>
                <span className="trv-stk-sous">Le reste attend sur sa pièce, qui reste « envoyée ».</span>
              </div>
            )}
            {alerteCredit && (
              <div className="trv-reprise__credit" role="status" data-caisse="plafond-de-credit">
                {verdictDuCredit.plafond === 0 ? (
                  <>
                    <b>{((payeurDuTicket?.name || '').trim().split(/\s+/)[0] || 'Cette tête')} n’est pas autorisé{' '}à partir sans payer.</b>{' '}
                    {duAilleurs > 0
                      ? `${fmtMoney(duAilleurs, currency)} sont déjà dus par ailleurs, et ${fmtMoney(resteApresParts, currency)} s’y ajouteraient.`
                      : `${fmtMoney(resteApresParts, currency)} resteraient dus.`}
                    {' '}Pour l’autoriser, répondez à la question du crédit dans l’onglet Compte de sa fiche.
                  </>
                ) : (
                  <>
                    <b>{((payeurDuTicket?.name || '').trim().split(/\s+/)[0] || 'Cette tête')} dépasserait de {fmtMoney(verdictDuCredit.depassementXof, currency)} ce que vous l’autorisez à devoir.</b>{' '}
                    Départ en devant {fmtMoney(verdictDuCredit.apres, currency)}, pour une autorisation de {fmtMoney(verdictDuCredit.plafond, currency)}
                    {duAilleurs > 0 ? `, dont ${fmtMoney(duAilleurs, currency)} déjà dus` : ''}.
                  </>
                )}
              </div>
            )}
            {/* LA BARRE COLLANTE DU TICKET (bureau) : le net, le moyen, la caisse,
                et le seul bouton. Au téléphone, la barre du pouce fait le même geste. */}
            <div className="trv-ticket__pied">
              <div className="trv-ticket__pied-info">
                <span className="lb">Net à payer</span>
                <span className="v">{fmtMoney(aPayerXof, currency)}</span>
                <span className="m">{optionServeur
                  ? `${ficheDuRail(optionServeur).nom} · caisse ${optionServeur === 'mtn' ? CAISSE_MTN_COLLECTION : CAISSE_KKIAPAY}`
                  : pay ? `${pay}${pay !== MND && activeCashbox ? ` · caisse ${activeCashbox}` : ''}` : (!ticketVide && resteApresParts > 0 ? 'choisissez le moyen' : '')}{remisesXof > 0 ? ` · remises −${fmtMoney(remisesXof, currency)}` : ''}</span>
              </div>
              {nonPayeVisible && (
                <button
                  type="button"
                  className="trv-ticket__nonpaye"
                  data-caisse="enregistrer-non-paye"
                  disabled={!nonPayePossible}
                  title={nonPayePossible ? 'Enregistre la facture sans rien encaisser et l’envoie sur son WhatsApp avec le lien pour régler.' : pourquoiNonPayeImpossible()}
                  onClick={() => void checkout(undefined, false, true)}
                >
                  Enregistrer non payé
                </button>
              )}
              {pay === MND ? (
                <span className="trv-ticket__pied-mnd">La demande FedaPay ferme le ticket dès que FedaPay confirme.</span>
              ) : optionServeur ? (
                /* Les moyens du serveur (V2) : la demande part depuis « Le paiement », la vente se ferme seule. */
                <span className="trv-ticket__pied-mnd" data-caisse="pied-du-serveur">
                  {verrou ? 'La pièce est émise : la vente se ferme seule quand l’argent arrive.' : `${ficheDuRail(optionServeur).nom} : la demande part depuis « Le paiement », et la vente se ferme seule quand le serveur confirme.`}
                </span>
              ) : (
              <Button
                variant="copper"
                size="lg"
                style={{ flex: 'none' }}
                /* On encaisse même sans caisse configurée (la vente est tracée par
                   la facture, tiroir « Caisse principale » par défaut). On EXIGE une
                   caisse UNIQUEMENT en devise étrangère : verser des euros au tiroir
                   en francs fausserait les deux soldes. Et JAMAIS un sur-devis sans
                   montant : une œuvre vendue 0 F par inattention. */
                disabled={(resteApresParts > 0 && (!pay || especesCourtes)) || ticketVide || partsDebordent || occupe || devisMissing.length > 0 || horsCarnet > 0 || !!moyenRefuseV5 || !!avisV5 || (fxOnEff && resteApresParts > 0 && (!hasCashbox || fxAmount <= 0)) || horsGamme.length > 0 || !!avisDeLaReprise || (resteApresParts > 0 && !traceDuMoyenOk) || quiManque || venteFermee || verrou || pourboireSansMoyen}
                title={verrou ? 'Le ticket est verrouillé : sa pièce est émise pour le serveur' : venteFermee ? 'Un règlement est arrivé pendant la vente' : avisDeLaReprise ? 'La pièce de ce rituel a changé : rouvrez la vente' : avisV5 ? 'Rien n’a été écrit : rouvrez la vente' : moyenRefuseV5 ? moyenRefuseV5 : occupe ? 'Vérification en cours…' : horsCarnet > 0 ? 'Inscrivez d’abord au carnet l’argent déjà sur sa pièce' : horsGamme.length > 0 ? 'Sur la pièce reprise, seule la Gamme s’ajoute : retirez la prestation du ticket' : partsDebordent ? PARTS_QUI_DEBORDENT : quiManque ? 'Dites qui encaisse, dans « Le paiement »' : resteApresParts > 0 && !pay ? 'Choisissez le moyen de paiement' : pourboireSansMoyen ? 'Choisissez le moyen du pourboire : il entre dans sa caisse' : especesCourtes ? 'Elle donne moins que le dû : posez sa part en espèces' : resteApresParts > 0 && !traceDuMoyenOk && famPay ? (fournisseurDuCredit && !laReferenceDuCreditSuffit(fournisseurDuCredit, traceCaisse) ? REFERENCE_EXIGEE[fournisseurDuCredit] : ditCeQuiManque(famPay)) : undefined}
                onClick={() => void checkout()}
              >
                {posCashDue === 0 && posAvoir > 0
                  ? `Encaisser par avoir · ${fmtMoney(posAvoir, currency)}`
                  : resteApresParts === 0 && partsXof > 0
                    ? `Encaisser ${fmtMoney(partsXof, currency)}${posAvoir > 0 ? ` + avoir ${fmtMoney(posAvoir, currency)}` : ''}`
                  : <>Encaisser {fxOnEff && fxAmount > 0
                      ? `${fxAmount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${fxCodeEff}`
                      : fmtMoney(boutonXof, currency)}{partDuMomentDite}{pourboire > 0 && beneficiaires.length ? ` + pourboire ${fmtMoney(pourboire, currency)}` : ''}</>}
              </Button>
              )}
            </div>
          </>
          )}
          {/* LE TOTAL ANCRÉ EN ZONE DU POUCE — téléphone seulement (CSS). Sous
              1 100 px le ticket passe sous tout le catalogue : « Net à payer »
              et « Encaisser » vivaient au fond du défilement. La barre dit le
              net, les remises déduites et le moyen retenu ; le bouton est le
              MÊME geste que celui du ticket, mêmes gardes. */}
          {!ticketVide && !reussite && (
            <div className="trv-totalbar">
              <div className="trv-totalbar__info">
                <span className="lb">Net à payer</span>
                <span className="v">{fmtMoney(aPayerXof, currency)}</span>
                <span className="m">
                  {optionServeur ? ficheDuRail(optionServeur).nom : posCashDue === 0 && posAvoir > 0 ? 'par avoir' : resteApresParts === 0 && partsXof > 0 ? (posAvoir > 0 ? 'parts et avoir' : 'parts') : pay || 'choisissez le moyen'}
                  {remisesXof > 0 ? ` · remises −${fmtMoney(remisesXof, currency)}` : ''}
                </span>
              </div>
              {/* MND PAY et les moyens du serveur (V2) s'encaissent par la
                  confirmation du prestataire, pas par ce bouton : il mène au panneau. */}
              {nonPayeVisible && (
                <button
                  type="button"
                  className="trv-totalbar__nonpaye"
                  data-caisse="enregistrer-non-paye"
                  disabled={!nonPayePossible}
                  title={nonPayePossible ? 'Enregistre la facture sans rien encaisser et l’envoie sur son WhatsApp avec le lien pour régler.' : pourquoiNonPayeImpossible()}
                  onClick={() => void checkout(undefined, false, true)}
                >
                  Non payé
                </button>
              )}
              <button
                className="trv-totalbar__go"
                disabled={ticketVide || (pay !== MND && !optionServeur && partsDebordent) || occupe || devisMissing.length > 0 || !!moyenRefuseV5 || !!avisV5 || (pay !== MND && !optionServeur && fxOnEff && resteApresParts > 0 && (!hasCashbox || fxAmount <= 0)) || (pay !== MND && !optionServeur && resteApresParts > 0 && (!pay || especesCourtes)) || (pay !== MND && !optionServeur && horsCarnet > 0) || (pay !== MND && !optionServeur && (horsGamme.length > 0 || !!avisDeLaReprise)) || (pay !== MND && !optionServeur && resteApresParts > 0 && !traceDuMoyenOk) || (pay !== MND && !optionServeur && quiManque) || (pay !== MND && !optionServeur && venteFermee) || (!optionServeur && verrou) || (!optionServeur && pourboireSansMoyen)}
                onClick={() => {
                  if (pay === MND) { document.querySelector('[data-mnd-pay="panneau"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
                  if (optionServeur) { document.querySelector('[data-mnd-serveur="panneau"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
                  void checkout();
                }}
              >
                {pay === MND ? 'FedaPay' : optionServeur ? ficheDuRail(optionServeur).nom : 'Encaisser'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* SON PROCHAIN RENDEZ-VOUS, ouvert depuis l'écran de réussite (24 octobre 2026) ;
          depuis le 2 novembre 2026, posé sur la place touchée quand le rituel
          demande sa fiche (formule, remise famille, prix à convenir…). */}
      {rdvPour && <RdvModal title="Son prochain rendez-vous" initial={rdvPour} onClose={() => setRdvPour(null)} />}
      {/* LA FENÊTRE « ENCAISSER LE RITUEL » EST RETIRÉE (Portes, V7) : la vente
          sait le rituel offert, le forfait qui a bougé, la Gamme réglée par un
          autre moyen ; plus rien ne s'ouvre ici. */}
    </div>
  );
}
