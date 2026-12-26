import { usePiecesDeLaMaison, useRdvsDeLaMaison } from '../../../../shared/essai';
import { figeLesRemisesDeLaPiece } from '../../../../shared/arrondi-des-remises-pur';
import { asset } from '../../../../shared/asset';
import { TexteFon } from '../../../../ds/fon';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { OptionsPrestations, PageHead } from '../_ui';
import { Button, Select, demande } from '../../../../ds/components';
import { useBranch } from '../../../../shared/branches';
import { fmtMoney } from '../../../../shared/currency';
import { maisonNom, maisonRaisonAu, signeLeMessage, DEVISE_COMPLETE } from '../../../../shared/identite';
import { useServices } from '../../../../shared/catalog';
import { useClients, useFamilies } from '../../../../shared/clients';
import { payerClientIdOf } from '../../../../shared/accounts';
import { Avatar, ClientPicker, RdvModal, type RdvInitial, alignerFacturesDuRituel, facturesQuiAttendent, frDay, frJourAn, frShortAn, tarifsDuRituel, todayISO, useServicesById, type EcartDeConformite } from '../clients/_shared';
import { useModelBands, useBandSets, TAUX_DE_REMISE, francsDuGeste, personalPriceXof, pricingOf } from '../../../../shared/pricing';
import { useCategories, useProducts } from '../../../../shared/catalog';
import { Modal, toast, Field, Input } from '../../../../ds/components';
import { rewindPaymentForDeletedInvoice } from '../clients/actions';
import { detacheLesVersementsDeLaPiece, subscribersStore } from '../../../../shared/abonnements';
import { retirerPourboiresDesFactures, repointerPourboires } from '../../../../shared/tips';
import { adresseDe, lienPaiementMomo } from '../equipe/data';
import { LienMndPay } from './LienMndPay';
import { BlocRelances } from './BlocRelances';
import AssistantDuDevis, { type BrouillonDuDevis } from './AssistantDuDevis';
import { consultationsQueueStore } from '../../../../shared/bridges';
import { acompteDemandeDuDevis, tauxDAcompteDuDevis } from '../../../../shared/devis-de-la-cliente-pur';
import { acompteDuDevisALaSeance, acompteDuDevisALaVenue } from '../../../../shared/programme-du-devis-pur';
import { SonProgramme } from './SonProgramme';
import { avecLaValidite, validiteDite } from '../../../../shared/devis-remis-pur';
import { LienDeLAcompte, PanneauDeLaRemise, PastilleDeLaRemise, RemiseDuBrouillon, ValiditeDuDevis, useLaPorteDeLaRemise, useUnDevisParConsultation } from './RemiseDuDevis';
import { depositRateFor, settingsStore } from '../../../../shared/settings';
import { paiementTapGoDeLaPiece, parametreTapGo } from '../../../../shared/mnd-pay-pur';
import { dossierDuTrone } from '../../../../shared/adresse-publique';
import { clienteDeLaConsultation, deductionDeLaConsultation, lignesDuDevisEstime, motDuDevisEstime, motDuDevisFerme } from '../../../../shared/devis-de-la-consultation-pur';
import { fmtDateFr, useLaPieceEnPdf, detailPorte } from './pdf-de-la-piece';
import { enClairDe, nomEtEnClair } from '../../../../shared/en-clair-pur';
import { BoutonDuPoint, FenetreDuPoint } from './FenetreDuPoint';
import { filStore, nouveauMessage } from '../../../../shared/fil';
import { useAuth, useStaff as useMaTete } from '../../../../shared/auth';
import { demandeUnTexte } from '../../../../ds/demande';
import { pieceAPaye, type PieceLue } from '../../../../shared/cloture-du-jour-pur';
import { effaceLaPiecePayee } from '../../../../shared/cloture-du-jour';
import { useStaff } from '../equipe/data';
import { coffreStore, useCoffre, useCashboxes, caissesPourLaDate, useInvoices, usePaymentMethods, invoiceTotal, ligneNetXof, invoiceReglements, invoiceRegleXof, invoiceResteXof, invoiceSoldee, type Invoice, type InvoiceLine, type PaymentMethod , nextInvoiceNumber, nouvelleFacture, ligneFacture, invoicesStore } from '../../../../shared/finance';
import { appointmentsStore, useAppointments, type Appointment, estampilleLaPose } from '../../../../shared/agenda';
import { invoicePdf, type InvoicePdfData } from '../../../../shared/pdf';
import { uid } from '../../../../shared/store';
import './vente.css';
import { retirerParReferences } from '../../../../shared/stock';
import { detacherFacture } from '../../../../shared/laboratoire';
import { ChampDeDate } from '../../../../ds/dates';
import { VieDeLaFacture, useEstDirection } from '../_vie';
import { cheminDeLaConversation, lienWaMe } from '../../../../shared/conversations';
import { adresseDuLien, demandeLeLienDUnePiece, noteLEnvoiDuFoyer, poseLeLienDeReglement, poseLeLienDuFoyer } from '../../../../shared/regler-la-seance';
import { estUnePieceDeContrat, leLienDUnePiece } from '../../../../shared/lien-d-une-piece-pur';
import { ditLaPiecePartie } from '../../../../shared/une-piece-un-message-pur';
import { saitRegler, saitReglerLaPiece, saitReglerLeFoyer, versionDuReglement } from '../../../../shared/regler-la-seance-serveur';
import { appelDe } from '../../../../shared/civilite';
import { aligneLeRituel, corrigeLeVersement, estLieALaPiece, sansTiroir, type CorrectionDeVersement } from '../../../../shared/caisse-du-versement';
import { traceDite } from '../../../../shared/trace-du-moyen-pur';
import { avecLesMoyensDeLaMaison, caisseProposee, poseLaCaisse } from '../../../../shared/caisses-des-caissiers-pur';
import { caissesPourCorriger } from '../../../../shared/tri-des-caisses-pur';
import { VoirLaPhoto } from './TraceDuMoyen';
import { demandesStore } from '../../../../shared/demandes';
import { useVisiosDeLaRemise } from '../../../../shared/devis-remis';
import { jourDeLInstant } from '../../../../shared/devis-remis-pur';
import { useDossiers } from '../../prochaine-action/useDossiers';
import { useDeclareLeContexte } from '../../prochaine-action/contexte-de-l-ecran';
import { VERS } from '../../../../shared/prochaine-action-pur';
import { useEnvoiDeLaPiece } from './envoi-de-la-piece';
import { envoieLeRecu, MODELE_RECU } from '../../../../shared/recu-whatsapp';
import { decisionDEnvoi, enRouteAilleurs, pieceDejaPartie } from '../../../../shared/une-piece-un-message-pur';
import { noteLaPiecePartie } from '../../../../shared/une-piece-un-message';
import { quiEncaisse } from '../../../../shared/finance';
import {
  CLIENTE_DE_PASSAGE, chiffresDesDevis, chiffresDesFactures, dejaAuCoffre, estUneCommande, etatDeLaFacture, etatDit, etatDuDevis,
  groupesDesFactures, jourDuReglement, moisDesFactures, nomDePassage, quoiDeLaPiece, resteAMettreAuCoffre, type EtatDeLaPiece, type RangDuDevis,
} from '../../../../shared/factures-de-la-maison-pur';
import {
  aTraiter, chiffresDeLaPeriode, confirmeLeSignale, dansLaPeriode, echeanceDeLaFacture, echeanceDite, groupesATraiter,
  historiqueDeLaPiece, periodeDeLaCle, periodesOffertes, projetDit, recapDeLaFacture, refuseLeSignale, resteAuJour, signaleUnPaiement, signalesEnAttente,
  versementsDeLaPeriode, type LigneATraiter,
} from '../../../../shared/facturation-pur';
import {
  changeDepuisLEnvoi, devisApresLaSeance, dupliqueEnBrouillon, evaluationDite, figeLEnvoi, laSuiteDuDevis, ligneDeLaPrivee, ligneDeLaVisio,
  ligneDuCatalogue, marqueLaRelance, motDeLaRelance, papierDuDevis, pieceTelleQuEnvoyee, prixConvenuDit, refuseLeDevis, refusDit,
  relanceDuDevisDue, remisesDuDevis, seanceAPlanifier, seanceDuDevis, seanceDuDevisAPoser, seFacture,
  semainesDApres, venueDuDevis, venueDuDevisAPoser,
} from '../../../../shared/devis-lisible-pur';

/* Factures & devis — documents de marque à âme. Six thèmes émotionnels,
   remises par ligne et globale, conversion devis → facture, impression.
   Édition complète : chaque document se rouvre dans l’éditeur (création & modification
   partagent le même formulaire) ; l’enregistrement met à jour le document existant. */

/** Extrait « lat,lng » de la position GPS glissée dans la note d'un devis
   (« Position GPS : https://maps.google.com/?q=6.37,2.42 » — partagée par la cliente
   depuis Ma Couronne). Renvoie null si aucune position n'est présente. */
function geoDestFromNote(note?: string): string | null {
  if (!note) return null;
  const m = note.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  return m ? `${m[1]},${m[2]}` : null;
}

type ThemeKey = Invoice['theme'];

/* UNE PIÈCE, UN SEUL WHATSAPP — 1er novembre 2026. Le modèle Meta qui a porté
   le papier, dit en clair sous la pastille de statut : « · facture », « · reçu ».
   `modeleDit` d'envois.ts parle pour le fil des envois (« reçu de paiement ») ;
   ici le mot se lit à côté du nom de la pièce, donc plus court. */
const PAPIER_DIT: Record<string, string> = {
  facture_du_rituel: 'facture',
  recu_de_paiement: 'reçu',
  paiement_en_attente: 'lien de paiement',
  facture_du_foyer: 'facture du foyer',
  point_du_compte: 'point du compte',
};
const papierDit = (modele: string): string => PAPIER_DIT[modele] ?? modele;

const THEMES: Record<ThemeKey, { amb: string; verse: string; paths: string[] }> = {
  Rose: { amb: 'Parfum de rose', verse: 'Ce qui prend le temps d’éclore\nen garde le parfum plus longtemps.', paths: ['M24 11c7 0 12 5 12 11 0 6-5 10-10 10s-9-4-9-8 3-7 7-7 6 3 6 6-2 4-4 4', 'M24 32v22', 'M24 43c-5 0-9-3-10-8', 'M24 48c5 0 9-3 10-8'] },
  Arbre: { amb: 'Force tranquille', verse: 'Vos racines tiennent\nce que vos pointes promettent.', paths: ['M24 55V30', 'M24 36l-7-6', 'M24 41l7-6', 'M24 22m-13 0a13 13 0 1 0 26 0a13 13 0 1 0 -26 0'] },
  Oiseau: { amb: 'Élan léger', verse: 'On ne couronne pas la hâte.\nOn couronne la constance.', paths: ['M5 32c8-10 12-10 19 0', 'M24 32c8-10 12-10 19 0', 'M22 33l2 4 2-4'] },
  Voyage: { amb: 'Horizon ouvert', verse: 'Chaque retour ici\nest un pas de plus sur votre chemin.', paths: ['M5 44h38', 'M24 30m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', 'M11 55c6-6 20-6 26 0'] },
  Aube: { amb: 'Lumière naissante', verse: 'La beauté n’est pas un instant, \nc’est une habitude que l’on honore.', paths: ['M7 47h34', 'M13 47a11 11 0 0 1 22 0', 'M24 28v-7', 'M37 35l5-5', 'M11 35l-5-5', 'M24 47v9'] },
  Souffle: { amb: 'Calme profond', verse: 'Respirez.\nVotre couronne se bâtit, mèche après mèche.', paths: ['M24 41c-12 0-18-9-18-9s6-9 18-9 18 9 18 9-6 9-18 9z', 'M24 32m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'] },
};

function Motif({ theme, size, color }: { theme: ThemeKey; size: number; color: string }) {
  return (
    <svg width={size} height={Math.round(size * 1.18)} viewBox="0 0 48 64" fill="none" stroke={color} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
      {(THEMES[theme] ?? THEMES.Aube).paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

/* LES TAUX DE LA MAISON, plus le 30 historique — 6 septembre 2026.
   La piece lisait sa propre echelle, sans 50 ni 100 : le geste le plus courant,
   offrir une prestation, n'y avait pas de case. Elle lit desormais
   `TAUX_DE_REMISE` comme le comptoir et le rendez-vous.

   LE 30 SURVIT PARCE QUE DES PIECES LE PORTENT. Le retirer laisserait leur
   selecteur vide sans rien dire, sur des factures deja emises. */
const DISC_OPTIONS = [0, ...TAUX_DE_REMISE, 30].sort((a, b) => a - b);
/* LES ÉTATS PAR REGISTRE — 13 novembre 2026 (la Consultation, lot 1). Un devis
   vit « estimé », « à valider », « accepté » puis « confirmé » ; une facture ne
   connaît que brouillon, envoyée, payée. L'état présent d'une pièce reste
   toujours dans la liste, même s'il n'appartient plus à son registre. */
/* « refusée » — 1er décembre 2026 (C12) : elle a dit non. */
const ETATS_DU_DEVIS: Invoice['status'][] = ['brouillon', 'estimé', 'à valider', 'envoyée', 'acceptée', 'confirmé', 'refusée'];
const ETATS_DE_LA_FACTURE: Invoice['status'][] = ['brouillon', 'envoyée', 'payée'];
/* « PAYÉE » NE SE CHOISIT PLUS DANS L'ÉDITEUR — 2 décembre 2026 (Factures et
   devis simplifiés, choix « payee »). Le menu marquait une facture payée sans
   écrire de versement : l'argent n'entrait dans aucune caisse, et
   `invoiceReglements` en fabriquait un du total, au jour de la pièce. Un seul
   chemin reste : « Encaisser le reste », qui écrit le versement, son moyen et
   sa caisse. Une facture déjà payée garde son état dans la liste. */
const ETATS_DE_LA_FACTURE_A_LA_MAIN: Invoice['status'][] = ['brouillon', 'envoyée'];
/** Les paramètres de l'adresse À L'INSTANT, lus dans la barre et non dans le
    rendu : le Trône route par le dièse, et le rendu peut avoir une écriture de
    retard. Qui réécrit l'adresse part d'ici, sinon il efface l'écriture d'avant. */
const adresseVivante = (): URLSearchParams => new URLSearchParams(window.location.hash.split('?')[1] ?? '');
const etatsPour = (kind: Invoice['kind'], present: Invoice['status']): Invoice['status'][] => {
  const l = kind === 'devis' ? ETATS_DU_DEVIS : ETATS_DE_LA_FACTURE_A_LA_MAIN;
  return l.includes(present) ? l : [...l, present];
};
/** LE RENDEZ-VOUS NAÎT À « CONFIRMÉ » : accepter dit oui à la proposition,
    confirmer prend le créneau (maquette, livrable 10). */
const ouvreLeRendezVous = (s: Invoice['status']): boolean => s === 'confirmé';


/** Aplati pour la recherche : sans casse, sans accent — « Aicha » doit trouver « Aïcha ». */
const fold = (s?: string) =>
  (s ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Colonnes de la feuille — proportions du Carnet. */
const GRID = '92px 1fr 1.2fr 1fr 0.9fr 128px';

/* ── LE REGISTRE SE RANGE PAR MOIS ─────────────────────────────────
   Une liste de plusieurs centaines de pièces sans repère oblige à lire chaque
   date pour savoir où l'on est. Les documents arrivent déjà triés du plus
   récent au plus ancien : il suffit d'ouvrir un intertitre quand le mois
   change, et d'y porter le compte et le total du mois.

   La clé est le préfixe ISO `YYYY-MM` — pas un objet Date. Un mois construit
   par `new Date(iso)` bascule d'un jour selon le fuseau, et le 1ᵉʳ août
   tomberait en juillet pour les pièces du matin. */
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const moisCle = (iso: string) => (iso ?? '').slice(0, 7);
const moisLabel = (cle: string) => {
  const [an, m] = cle.split('-');
  return `${MOIS_FR[Number(m) - 1] ?? cle} ${an}`;
};

type EditState = { mode: 'new' | 'edit'; draft: Invoice };

export default function Factures() {
  const { branch, currency } = useBranch();
  /** Un montant en XOF, dit dans la devise de la branche. */
  const argent = (xof: number): string => fmtMoney(xof, currency);
  /* 50 % et 100 % : la direction seulement (10 octobre 2026). Une remise déjà
     posée reste lisible dans le menu, même pour l'équipe. */
  const estDirection = useEstDirection();
  /* UNE FACTURE PAYÉE NE S'EFFACE QUE PAR LA DIRECTION — 4 novembre 2026
     (la clôture de Grenat, règle 5) : le souverain seul, Yéman ou Brice,
     avec un motif écrit. Au comptoir, le bouton disparaît ; la base le
     garde aussi (0156, `garde_des_pieces_payees`). */
  const maTete = useMaTete();
  const souverain = maTete?.role === 'souverain';
  const peutSupprimer = (d: Invoice): boolean => souverain || !pieceAPaye(d as unknown as PieceLue);
  const [invoices, setInvoices] = usePiecesDeLaMaison();
  const [clients] = useClients();
  /* LA PAYEUSE DU FOYER, pour le lien commun : c'est elle qui règle. */
  const [families] = useFamilies();
  const [services] = useServices();
  const [methods] = usePaymentMethods();

  const [statusFilter, setStatusFilter] = useState<'tous' | Invoice['status']>('tous');
  /* LES DEVIS ET LES FACTURES NE SE MÉLANGENT PLUS — 13 novembre 2026. Deux
     onglets, chacun son registre, ses statuts et ses boutons : « Tout est
     mélangé » (Yéman). L'onglet se lit dans l'adresse (`?onglet=devis`) pour
     qu'un lien ou un rechargement retombe sur le bon registre. */
  /* ══ LA FACTURATION — 3 décembre 2026 (maquette K2Joa1e5…, treize oui) ═══
     Quatre onglets : « À traiter » (F01), Devis, Factures, Paiements (F04).
     L'adresse dit l'onglet (`?onglet=`) ; sans lui, « À traiter », sauf
     quand elle porte un filtre du Tableau de bord (`?filtre=`), qui est une
     liste de factures. */
  type Onglet = 'a-traiter' | 'factures' | 'devis' | 'paiements';
  const [params, setParams] = useSearchParams();
  const ongletParDefaut = (p: URLSearchParams): Onglet => (p.has('filtre') ? 'factures' : 'a-traiter');
  const ongletDit = (p: URLSearchParams): Onglet => {
    const o = p.get('onglet');
    return o === 'devis' || o === 'factures' || o === 'paiements' || o === 'a-traiter' ? o : ongletParDefaut(p);
  };
  const ongletDeLAdresse: Onglet = ongletDit(params);
  const [onglet, setOnglet] = useState<Onglet>(ongletDeLAdresse);
  const changeOnglet = (o: Onglet) => { setOnglet(o); setStatusFilter('tous'); setIndicateur(null); setVue('liste'); };
  /* L'ONGLET ET L'ADRESSE SE SUIVENT — 17 novembre 2026. L'onglet n'était lu
     qu'à l'arrivée et jamais écrit : recharger depuis Devis retombait sur
     Factures, et un lien `?onglet=devis` suivi depuis l'écran lui-même ne
     faisait rien.

     UNE SEULE RÈGLE. `accord` garde le dernier onglet sur lequel l'écran et
     l'adresse étaient d'accord ; à chaque changement d'onglet et à chaque
     navigation, on regarde lequel des deux s'en est écarté :
     - l'onglet a bougé ici (un clic, une pièce ouverte, un document neuf) :
       l'adresse le suit, sans empiler d'entrée dans l'historique ;
     - l'adresse a bougé d'ailleurs (un lien, Retour, Avance) : l'onglet la
       suit. Si elle porte une pièce (`?id=`) sans dire d'onglet, c'est le
       registre de cette pièce qui compte, même si elle est déjà ouverte.

     On juge sur l'adresse de la BARRE, pas sur celle du rendu : le routeur
     rend ses changements en différé, et un clic rapproché prenait notre
     propre écriture, encore en route, pour un lien venu d'ailleurs.

     Le jugement se relance à chaque navigation rendue. Il faut les DEUX
     témoins : la clé de l'adresse (deux navigations qui laissent la même
     adresse) et l'adresse elle-même (une adresse tapée dans la barre ou un
     lien `#/…` ordinaire n'ont pas de clé à eux : Retour ne ramenait pas
     l'onglet). */
  const lieuDeLAdresse = useLocation();
  const cleDeLAdresse = lieuDeLAdresse.key;
  const adresseRendue = params.toString();
  const accord = useRef<Onglet>(ongletDeLAdresse);
  useEffect(() => {
    const vivante = adresseVivante();
    const dit: Onglet = ongletDit(vivante);
    let voulu: Onglet;
    if (onglet !== accord.current) {
      voulu = onglet;
    } else if (dit !== accord.current) {
      /* Une pièce nommée par l'adresse sans onglet : celui de son registre,
         sauf « À traiter », qui ouvre toute pièce dans son panneau. */
      const piece = vivante.has('onglet') ? undefined : branchDocs.find((d) => d.id === vivante.get('id'));
      voulu = piece && accord.current !== 'a-traiter' ? (piece.kind === 'devis' ? 'devis' : 'factures') : dit;
    } else {
      return;
    }
    accord.current = voulu;
    if (voulu !== onglet) setOnglet(voulu);
    if (voulu !== dit) {
      if (voulu === ongletParDefaut(vivante)) vivante.delete('onglet'); else vivante.set('onglet', voulu);
      setParams(vivante, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onglet, cleDeLAdresse, adresseRendue]);
  /* Un filtre qui n'existe pas dans l'autre registre ne le suit pas : arriver
     sur Devis avec « Payée » encore choisi montrait une liste vide, sous un
     menu qui n'affichait même pas le filtre en cause. Vaut pour tous les
     chemins qui changent d'onglet (une pièce ouverte, un devis converti). */
  useEffect(() => {
    const permis = onglet === 'devis' ? ETATS_DU_DEVIS : ETATS_DE_LA_FACTURE;
    setStatusFilter((f) => (f === 'tous' || permis.includes(f) ? f : 'tous'));
  }, [onglet]);
  /* Le mois choisi, ou « tous ». Il coupe le registre avant le rangement :
     choisir août ne laisse qu'août, et le total en tête devient celui d'août. */
  const [moisFilter, setMoisFilter] = useState('tous');
  /* Recherche — une cliente, un numéro. La maison cherche « Aïcha » sans accent
     ni majuscule : on compare des chaînes aplaties, sinon « Aicha » ne trouve rien. */
  const [q, setQ] = useState('');
  /* `?id=` ouvre une facture précise depuis ailleurs — Tableau de bord, Analytics,
     mouvements d'une caisse, la recherche globale (Trouver). On réagit au
     CHANGEMENT du paramètre, jamais à chaque rendu : les clics de la liste
     gardent la main, et chercher une pièce QUAND ON EST DÉJÀ ICI l'ouvre
     aussi — la lecture unique à l'état initial l'ignorait. */
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get('id'));
  /* On suit l'adresse SANS SON ONGLET, pas l'objet `params` : depuis que
     l'onglet s'écrit dans l'adresse, chaque changement d'onglet refait un
     `params` neuf, et la pièce d'arrivée se rouvrait toute seule, ramenant
     son onglet avec elle (le clic sur l'autre onglet était avalé). Tout autre
     changement de l'adresse compte encore : la même pièce cherchée à nouveau
     après un `&modifier=1` se rouvre, comme avant. */
  const idDeLAdresse = params.get('id');
  const adresseHorsOnglet = useMemo(() => {
    const p = new URLSearchParams(params);
    p.delete('onglet');
    return p.toString();
  }, [params]);
  useEffect(() => {
    if (idDeLAdresse) setSelectedId(idDeLAdresse);
  }, [idDeLAdresse, adresseHorsOnglet]);

  /* ── « MODIFIER » VENU DU JOURNAL DE CAISSE — 15 septembre 2026 ────
     « Dans encaissement je veux le bouton modifier » (Yéman). Le journal
     envoie ici avec `?modifier=1` plutôt que d'ouvrir un second éditeur chez
     lui : deux éditeurs pour une même facture finiraient par ne plus dire la
     même chose, et c'est la pièce qui en pâtirait.

     ON N'OUVRE QU'UNE FOIS. Sans ce garde-fou, revenir sur l'écran ou changer
     un filtre rouvrirait l'éditeur par-dessus ce qu'on est en train de faire. */
  const dejaOuvertPour = useRef<string | null>(null);
  useEffect(() => {
    const pid = params.get('id');
    if (!pid || params.get('modifier') !== '1' || dejaOuvertPour.current === pid) return;
    const doc = invoices.find((x) => x.id === pid);
    if (!doc) return;
    dejaOuvertPour.current = pid;
    openEdit(doc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, invoices]);
  /* LE MOYEN, LA TRACE, LA DEVISE ET LA CAISSE DU SOLDE ont quitté cet écran
     le 10 décembre 2026 (les Portes du paiement, V4) : « Encaisser le reste »
     ouvre la vente de la Caisse, qui porte tout cela dans son bloc « Le
     paiement » (le moyen habituel de la cliente compris). */
  const [freeLabel, setFreeLabel] = useState('');
  const [freeAmount, setFreeAmount] = useState('');
  const [editing, setEditing] = useState<EditState | null>(null);
  const [waHint, setWaHint] = useState<string | null>(null);
  /* Sélection multiple — cocher des documents pour les supprimer d'un geste. */

  const branchDocs = useMemo(
    () => invoices.filter((i) => i.branchId === branch.id).sort((a, b) => b.date.localeCompare(a.date)),
    [invoices, branch.id],
  );
  /* Les mois où la maison a réellement écrit quelque chose — pas une plage de
     douze mois dont dix seraient vides. Les documents sont déjà triés du plus
     récent au plus ancien, l'ordre des clés suit donc tout seul. */
  const moisDisponibles = useMemo(() => {
    const vus: string[] = [];
    branchDocs.forEach((d) => {
      const cle = moisCle(d.date);
      if (cle && !vus.includes(cle)) vus.push(cle);
    });
    return vus;
  }, [branchDocs]);

  /* ══ « À RÉGLER », EXACTEMENT — 7 septembre 2026 ═════════════════
     Le Tableau de bord dit « 17 factures à régler » ; ce bouton doit ouvrir
     ces 17-là, pas le registre. Le juge est celui du Tableau de bord
     (`facturesQuiAttendent`), lu ici tel quel : deux filtres auraient donné
     deux nombres. Le filtre se lève d'un clic, « Tout voir ». */
  /* LES DEUX LECTURES REMONTENT ICI : le juge des factures à régler les lit
     avant la liste, et un hook ne se déplace pas sous condition. */
  const [appointments] = useRdvsDeLaMaison();
  const byId = useServicesById();
  const filtre = params.get('filtre');
  /* « AVEC UN RESTE » (5 novembre 2026, tableau de bord en quatre bandes) :
     les « factures impayées » du tableau de bord, le calcul de l'agent des
     encaissements (`?filtre=reste`) : toute facture de la branche qui garde
     un reste, exactement celles que le chiffre compte. */
  const idsARegler = useMemo(
    () => (filtre === 'a-regler'
      ? new Set(facturesQuiAttendent(invoices, appointments, byId, branch.id, todayISO()).map((i) => i.id))
      : filtre === 'reste'
        ? new Set(invoices.filter((i) => i.branchId === branch.id && i.kind === 'facture' && invoiceResteXof(i) > 0).map((i) => i.id))
        : null),
    [filtre, invoices, appointments, byId, branch.id],
  );

  /* LE FILTRE DU TABLEAU DE BORD NE TRIE QUE DES FACTURES — 1er décembre 2026.
     Un devis n'est jamais « à régler » : appliqué aux deux registres, le
     filtre vidait l'onglet Devis (« Aucun devis en attente ») à côté d'un
     compteur qui en annonçait douze. */
  const filtered = branchDocs
    .filter((d) => !idsARegler || d.kind !== 'facture' || idsARegler.has(d.id))
    .filter((d) => statusFilter === 'tous' || d.status === statusFilter)
    .filter((d) => moisFilter === 'tous' || moisCle(d.date) === moisFilter)
    .filter((d) => {
      const needle = fold(q);
      if (!needle) return true;
      const c = clients.find((x) => x.id === d.clientId);
      return [d.number, c?.name, d.clientName, c?.phone].some((v) => fold(v).includes(needle));
    });
  /* Deux registres, deux onglets : on ne montre que celui qu'on a ouvert. */
  const factures = filtered.filter((d) => d.kind === 'facture');
  const devis = filtered.filter((d) => d.kind === 'devis');
  const nbFactures = branchDocs.filter((d) => d.kind === 'facture').length;
  const nbDevis = branchDocs.filter((d) => d.kind === 'devis').length;
  /* Les statuts de chaque registre : un devis n'est jamais « payé », une facture jamais « acceptée ». */
  const statutsDeLOnglet: Invoice['status'][] = onglet === 'devis' ? ETATS_DU_DEVIS : ETATS_DE_LA_FACTURE;

  /* AUCUN document par défaut : on arrive sur le registre nu. Un repli sur la
     première facture affichait un document que personne n'avait demandé, et
     poussait la liste vers le bas dès l'ouverture de l'écran. Un document ne
     s'ouvre que sur un geste — un clic, ou une arrivée par `?id=`. */
  const selected = selectedId ? branchDocs.find((d) => d.id === selectedId) ?? null : null;
  /* ══ LA PAGE EN TROIS ÉTAGES — 2 décembre 2026 (Factures et devis
     simplifiés) ══════════════════════════════════════════════════════════
     L'accueil (trois chiffres, une ligne par pièce), la pièce ouverte en
     blocs, et « Plus » pour ce qui sert moins. Une pièce ouverte REMPLACE la
     liste, comme au Stock et à la Caisse : « Revenir aux factures » y ramène.
     Le papier de la facture se montre d'un toucher ; celui du devis reste
     sous les yeux, c'est lui que la Maison relit. */
  const [vue, setVue] = useState<'liste' | 'plus'>('liste');
  const [voirLePapier, setVoirLePapier] = useState(false);
  const [assistantOuvert, setAssistantOuvert] = useState(false);
  const [moisVu, setMoisVu] = useState('');
  /* LA PÉRIODE ET LES TROIS CHIFFRES (F02) : ce mois d'abord ; un chiffre
     touché ouvre sa liste (`indicateur`). Les filtres de l'onglet Factures
     (`tri`, `moyenFiltre`) et de Paiements (`moyenFiltre`). « Créer » replié. */
  const [periodeCle, setPeriodeCle] = useState<string>(() => periodesOffertes(todayISO())[0].cle);
  const [indicateur, setIndicateur] = useState<'facture' | 'encaisse' | 'reste' | null>(null);
  const [tri, setTri] = useState<'tous' | 'a-regler' | 'a-verifier' | 'reglees' | 'brouillons'>('tous');
  const [moyenFiltre, setMoyenFiltre] = useState('tous');
  const [creerOuvert, setCreerOuvert] = useState(false);
  /* SIGNALER UN PAIEMENT (F05) : « elle dit avoir envoyé … ». */
  const [signalement, setSignalement] = useState<{ montant: string; moyen: PaymentMethod; reference: string; jour: string } | null>(null);
  useEffect(() => {
    setVoirLePapier(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  /* Une pièce ouverte (`?id=`, la recherche globale, un devis converti en
     facture) amène son onglet avec elle : on ne la cherche pas dans l'autre registre. */
  /* Depuis « À traiter » ou « Paiements », la pièce s'ouvre dans son panneau
     sans changer d'onglet (F06) : fermer rend la liste telle quelle. */
  useEffect(() => {
    if (!selected) return;
    setOnglet((o) => {
      if (selected.kind === 'devis') return o === 'factures' || o === 'paiements' ? 'devis' : o;
      return o === 'devis' ? 'factures' : o;
    });
  }, [selected?.id, selected?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  /* LA VERSION PARTIE, À RELIRE (1er décembre 2026, C12) : un devis modifié
     depuis son envoi montre, sur demande, ce qu'elle a reçu. Rien ne s'écrit. */
  const [voirLaVersionPartie, setVoirLaVersionPartie] = useState(false);
  useEffect(() => { setVoirLaVersionPartie(false); }, [selectedId]);
  const versionPartie = !editing && voirLaVersionPartie && selected ? pieceTelleQuEnvoyee(selected) : null;
  /* Document affiché dans l’aperçu vivant : le brouillon en cours d’édition, sinon la sélection. */
  const active = editing ? editing.draft : versionPartie ?? selected;

  /* Position GPS partagée par la cliente (livraison Ma Couronne) — ouvre l'itinéraire. */
  const geoDest = selected ? geoDestFromNote(selected.note) : null;

  /* ── LE RITUEL DERRIÈRE LA PIÈCE ────────────────────────────────
     Le lien se lit des DEUX CÔTÉS, jamais d'un seul : la pièce mémorise son
     rendez-vous (`apptId`, posé quand un devis est accepté), et le rendez-vous
     mémorise sa dernière facture (`invoiceId`, posé à l'encaissement). Une
     facture née par le second chemin — le cas courant au comptoir — n'a PAS
     d'`apptId` : ne lire que celui-là la laisserait orpheline, et c'est
     exactement le défaut qui rendait l'alignement aveugle en août. */
  const rituelDe = (d: Invoice | null | undefined): Appointment | null => {
    if (!d) return null;
    if (d.apptId) {
      const parLaPiece = appointments.find((a) => a.id === d.apptId);
      if (parLaPiece) return parLaPiece;
    }
    return appointments.find((a) => a.invoiceId === d.id) ?? null;
  };
  const rituelLie = rituelDe(selected);

  /* On retient l'IDENTIFIANT, pas l'objet : après un enregistrement dans la
     modale, l'objet capturé serait périmé et la fiche rouvrirait sur l'état
     d'avant. On le relit dans le magasin à chaque rendu. */
  const [rdvOuvertId, setRdvOuvertId] = useState<string | null>(null);
  const rdvOuvert = rdvOuvertId ? appointments.find((a) => a.id === rdvOuvertId) ?? null : null;

  /* ── LE JOUR DU PASSAGE N'EST PAS LA DATE DE LA PIÈCE ───────────
     Une pièce porte DEUX dates, et elles ne coïncident que par hasard. La
     sienne est comptable : elle range la facture dans son mois et date
     l'argent. Celle de la VENUE appartient au rendez-vous — c'est le jour où
     la cliente est venue.

     Une facture éditée le 17 pour un rituel du 13 écrivait « votre passage ·
     17 août » : une phrase fausse, adressée à quelqu'un qui sait très bien
     quand elle est venue. On lit donc le rituel quand il existe, et on ne
     retombe sur la date de la pièce que faute de mieux. La date comptable,
     elle, ne bouge pas — la déplacer changerait le mois du chiffre. */
  const jourDuPassage = (d: Invoice) => rituelDe(d)?.date ?? d.date;

  /* ── METTRE UNE PIÈCE AU COFFRE ─────────────────────────────────
     « Dans factures et devis je peux envoyer des montants directement au
     coffre ? » (Yéman, 17 août) — et, sur la façon de compter : « le coffre
     comme caisse ».

     L'argent SE DÉPLACE, il ne se duplique pas : le dépôt nomme la caisse d'où
     il sort, et cette caisse baisse d'autant. Sans ce lien, les mêmes francs
     vivraient dans le tiroir et dans le coffre, et chaque écran dirait vrai
     séparément — l'erreur qu'on ne voit jamais.

     On propose ce qui a été REÇU sur la pièce, et la caisse de son premier
     versement : neuf fois sur dix c'est ce qu'on met de côté, et le reste se
     corrige d'un champ. */
  /* Le jour local — jamais `toISOString()`, qui bascule d'un jour selon le
     fuseau et daterait un dépôt de la veille. */
  const jourLocalIso = () => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  };
  const [caisses, setCaisses] = useCashboxes();
  const boxesBranche = caisses.filter((c) => c.branchId === branch.id);
  /* ── DEMANDER QU'ON S'EN OCCUPE — 18 août 2026 ──────────────────
     La porte qui compte le plus, et celle qu'on oublie de construire : on ne
     pense pas « j'ouvre le fil », on est DEVANT une facture et l'on veut que
     quelqu'un s'en charge. La demande naît donc ici, déjà accompagnée de sa
     pièce, et va se poser dans Le Fil. */
  const { session: maSession } = useAuth();
  const [equipeFil] = useStaff();
  const monMailFil = (maSession?.user?.email ?? '').trim().toLowerCase();
  const monNomFil = equipeFil.find((m) => (m.email ?? '').trim().toLowerCase() === monMailFil)?.name
    || monMailFil.split('@')[0] || 'La maison';
  const [demandePour, setDemandePour] = useState<Invoice | null>(null);
  const [demandeQui, setDemandeQui] = useState('');
  const [demandeQuoi, setDemandeQuoi] = useState('');
  const envoyerLaDemande = () => {
    if (!demandePour) return;
    const dest = equipeFil.find((m) => m.id === demandeQui);
    if (!dest) return;
    const reste = invoiceResteXof(demandePour);
    filStore.set((prev) => [...prev, nouveauMessage({
      branchId: branch.id,
      canal: 'maison',
      auteurMail: monMailFil,
      auteurNom: monNomFil,
      texte: demandeQuoi.trim() || `Traiter la facture ${demandePour.number}.`,
      piece: {
        kind: 'facture',
        id: demandePour.id,
        label: `${demandePour.number} · ${demandePour.clientName ?? clientOf(demandePour)?.name ?? 'Cliente'} · ${fmtMoney(invoiceTotal(demandePour), currency)}${reste > 0 ? ` · reste ${fmtMoney(reste, currency)}` : ''}`,
      },
      demandePour: adresseDe(dest),
      demandePourNom: dest.name,
      argent: true,
    })]);
    toast(`Demande adressée à ${dest.name}, elle se fermera quand la facture sera réglée.`);
    setDemandePour(null); setDemandeQui(''); setDemandeQuoi('');
  };

  const [auCoffre, setAuCoffre] = useState<Invoice | null>(null);
  const [coffreMontant, setCoffreMontant] = useState('');
  const [coffreCaisse, setCoffreCaisse] = useState('');
  /* LA MÊME SOMME NE VA PAS DEUX FOIS AU COFFRE — 2 décembre 2026 (choix
     « défauts »). Rien ne retenait un second dépôt pour la même facture, ni
     un double toucher sur « Verser au coffre ». Ce qui y est déjà pour cette
     pièce (`dejaAuCoffre`, sa note « Facture <numéro> ») se retranche, et le
     geste ne part qu'une fois. */
  const [coffre] = useCoffre();
  const depotEnCours = useRef(false);
  const dejaDeLaPiece = (d: Invoice) => dejaAuCoffre(coffre, branch.id, d.number);
  const ouvrirLeCoffre = (d: Invoice) => {
    setCoffreMontant(String(resteAMettreAuCoffre(invoiceRegleXof(d), dejaDeLaPiece(d))));
    setCoffreCaisse(invoiceReglements(d).find((p) => p.cashbox)?.cashbox ?? boxesBranche[0]?.name ?? '');
    depotEnCours.current = false;
    setAuCoffre(d);
  };
  const verserAuCoffre = () => {
    if (!auCoffre || depotEnCours.current) return;
    const montant = Math.max(0, Math.round(Number(coffreMontant.replace(/[^\d]/g, '')) || 0));
    if (montant <= 0) return;
    const possible = resteAMettreAuCoffre(invoiceRegleXof(auCoffre), dejaAuCoffre(coffreStore.get(), branch.id, auCoffre.number));
    if (montant > possible) {
      toast(possible > 0
        ? `Seuls ${fmtMoney(possible, currency)} de cette facture ne sont pas encore au coffre.`
        : 'L’argent de cette facture est déjà au coffre.');
      return;
    }
    depotEnCours.current = true;
    coffreStore.set((prev) => [...prev, {
      id: uid(), branchId: branch.id, kind: 'depot', amountXof: montant, date: jourLocalIso(),
      clientId: auCoffre.clientId || undefined,
      clientName: auCoffre.clientName ?? clientOf(auCoffre)?.name,
      cashbox: coffreCaisse || undefined,
      note: `Facture ${auCoffre.number}`,
    }]);
    toast(`${fmtMoney(montant, currency)} au coffre${coffreCaisse ? `, sortis de ${coffreCaisse}` : ''}.`);
    setAuCoffre(null);
  };

  /* ── LA CONFORMITÉ AU RITUEL ────────────────────────────────────
     Des pièces portent des lignes VENTILÉES AU PRORATA du total au lieu du
     prix de chaque geste — 26 597 / 24 179 / 30 224 pour un rituel qui vaut
     28 000 / 28 000 / 25 000. Le total est juste, la ventilation ne l'est pas,
     et la facture ne ressemble plus au rendez-vous qu'elle atteste.

     La cause est corrigée à la source (la caisse ignorait la longueur figée du
     rituel), mais les pièces déjà émises gardent leurs lignes. On les répare
     avec LA MÊME mécanique qui les aligne quand on réenregistre un rituel —
     jamais une seconde règle écrite pour l'occasion, qui divergerait à son
     tour. Elle simule d'abord : on montre, puis on écrit.

     LA RÈGLE D'OR TIENT : une pièce PAYÉE garde son total au franc près, seules
     ses lignes se reconforment (l'écart part en remise ou en ajustement). Une
     pièce non payée se réécrit entièrement — elle ne réclamait pas ce qui est dû. */
  const [bands] = useModelBands();
  const [sets] = useBandSets();
  const [cats] = useCategories();
  const [produits] = useProducts();
  const [ecarts, setEcarts] = useState<EcartDeConformite[] | null>(null);
  /* ══ UN SEUL LIEN POUR TOUT LE FOYER — 3 septembre 2026 ════════════
     « Je voudrais émettre un lien de paiement unique pour le foyer. Les RDV du
     8 et du 9 septembre. Total 75 000 F en un lien de paiement » (Yéman).

     UNE MÈRE NE PAIE PAS TROIS FOIS. Le lien se posait par PIÈCE : trois têtes
     d'un même foyer venues le même week-end faisaient trois messages, trois
     codes à composer, trois fois la même conversation. Et rien ne disait à la
     payeuse que les trois allaient ensemble.

     LE LIEN NE FAIT QU'UNE CHOSE : il porte un montant. C'est donc à l'écran de
     dire ce que ce montant couvre, pièce par pièce, dans le message. */
  /* LE POINT DU COMPTE (28 octobre 2026) : la tête dont on ouvre le point. */
  const [pointDe, setPointDe] = useState<string | null>(null);
  /* ══ LE LIEN DE PAIEMENT MÈNE À « RÉGLER » — 28 octobre 2026 ═══════════
     « Le bouton lien de paiement doit mener au bouton Régler pour passer par
     KkiaPay » (Yéman). Quand la fonction `regler-la-seance` répond, une
     facture liée à son rendez-vous part avec la page de sa séance, et le
     foyer avec un seul lien qui règle chaque pièce (version 2026-10-28-a).
     Sans elle, ou sans rendez-vous, la page Mobile Money comme avant. */
  const [versionDeRegler, setVersionDeRegler] = useState('');
  useEffect(() => { void versionDuReglement().then(setVersionDeRegler); }, []);
  /* ══ UN LIEN POUR UN MONTANT, SANS PIÈCE DERRIÈRE — 4 septembre 2026 ═
     « Pose un endroit où taper simplement 45 000 et obtenir un lien, et
     l'envoi WhatsApp d'un geste » (Yéman).

     TOUS LES LIENS DE LA MAISON PENDAIENT À UN DOCUMENT : une facture, un
     rituel, un foyer. C'est juste neuf fois sur dix, et infirme la dixième :
     un acompte convenu au téléphone, un flacon qu'on met de côté, une avance
     avant la pose. Il fallait fabriquer une pièce pour rien, ou dicter le code
     à composer par message.

     IL RÉCLAME, IL N'ENCAISSE PAS, et rien ici ne le rattache à quoi que ce
     soit : c'est pourquoi l'écran le DIT, et rappelle que l'argent arrivé se
     pointe à la main. Un lien qui laisserait croire à une trace serait pire
     que pas de lien du tout. */
  const [lienLibre, setLienLibre] = useState<
    { montant: string; clientId: string; tel: string; motif: string } | null
  >(null);
  const [scanEnCours, setScanEnCours] = useState(false);


  const parcourirLesRituels = (simuler: boolean): EcartDeConformite[] => {
    const trouves: EcartDeConformite[] = [];
    for (const a of appointments) {
      if (a.branchId !== branch.id) continue;
      const t = tarifsDuRituel(a, {
        client: clients.find((c) => c.id === a.clientId),
        bands, sets, cats, byId,
        tousServices: services,
        produits,
      });
      if (t.chosen.length === 0) continue;
      trouves.push(...alignerFacturesDuRituel(a, byId, t.prixPlein, produits, t.gesteDe, { simuler, argent: (x) => fmtMoney(x, currency), lockCount: t.pricing.lockCount }));
    }
    return trouves;
  };

  /* ── FUSIONNER LES PIÈCES D'UN MÊME RITUEL ──────────────────────
     Avant le journal des versements, chaque règlement partiel ouvrait SA
     facture : Hermine a deux pièces du 12 août, 30 000 en espèces et 51 000 en
     Mobile Money, chacune réduite à un bloc « Règlement · A + B + C ».

     On les rassemble sur la PLUS ANCIENNE — c'est elle que la cliente a reçue
     en premier, et un numéro déjà remis ne se réattribue pas. La pièce
     survivante prend les lignes du rituel, détaillées, et le journal reçoit
     tous les versements des pièces fondues, chacun avec sa date et son moyen.

     L'INVARIANT : la somme reçue ne bouge pas d'un franc. L'aperçu le montre
     colonne contre colonne, et c'est le seul chiffre qui interdit d'appliquer
     s'il diffère. */
  type FusionProposee = {
    apptId: string;
    garde: Invoice;
    fondues: Invoice[];
    apres: Invoice;
    recuAvant: number;
    recuApres: number;
  };
  const [fusions, setFusions] = useState<FusionProposee[] | null>(null);

  const chercherLesFusions = (): FusionProposee[] => {
    if (!estDirection) return [];
    const parRituel = new Map<string, Invoice[]>();
    for (const i of invoices) {
      if (i.branchId !== branch.id || i.kind !== 'facture') continue;
      const r = rituelDe(i);
      if (!r) continue;
      parRituel.set(r.id, [...(parRituel.get(r.id) ?? []), i]);
    }
    const out: FusionProposee[] = [];
    for (const [apptId, pieces] of parRituel) {
      if (pieces.length < 2) continue;
      const a = appointments.find((x) => x.id === apptId);
      if (!a) continue;
      /* La plus ancienne d'abord — par date, puis par numéro à date égale. */
      const ordre = [...pieces].sort((x, y) => x.date.localeCompare(y.date) || x.number.localeCompare(y.number));
      const garde = ordre[0];
      const fondues = ordre.slice(1);
      const t = tarifsDuRituel(a, {
        client: clients.find((c) => c.id === a.clientId),
        bands, sets, cats, byId, tousServices: services, produits,
      });
      /* Un geste en francs s'écrit en francs (5 novembre 2026). */
      const lignes = t.chosen.map((sv) => {
        const fr = francsDuGeste(t.gesteDe, sv);
        return {
          id: `il-${uid()}`, label: sv.name, qty: 1,
          unitXof: t.prixPlein(sv), discountPct: fr > 0 ? 0 : t.gesteDe(sv),
          ...(fr > 0 ? { discountXof: fr } : {}),
        };
      });
      const journal = ordre.flatMap((p) => invoiceReglements(p));
      const recuAvant = ordre.reduce((s, p) => s + invoiceRegleXof(p), 0);
      const brut = lignes.reduce((s, l) => s + l.unitXof * (1 - l.discountPct / 100) - (l.discountXof ?? 0), 0);
      const apresBase: Invoice = {
        ...garde,
        lines: lignes.length > 0 ? lignes : garde.lines,
        globalDiscountPct: 0,
        /* Le rituel ne peut pas valoir moins que ce qui a été encaissé : si
           l'écart penchait dans ce sens, la remise effacerait de l'argent
           réellement reçu. On ne remise donc que le surplus. */
        globalDiscountXof: brut > recuAvant ? Math.round(brut - recuAvant) : undefined,
        payments: journal,
        payment: journal[0]?.method ?? garde.payment,
        cashbox: journal[0]?.cashbox ?? garde.cashbox,
        note: [garde.note, ...fondues.map((f) => f.note)].filter(Boolean).join(' · ') || undefined,
        apptId,
      };
      const apres: Invoice = { ...apresBase, status: invoiceSoldee(apresBase) ? 'payée' : 'envoyée' };
      out.push({ apptId, garde, fondues, apres, recuAvant, recuApres: invoiceRegleXof(apres) });
    }
    return out;
  };

  const appliquerLesFusions = () => {
    const liste = fusions ?? [];
    if (liste.length === 0) { setFusions(null); return; }
    /* Fondre une pièce PAYÉE l'efface (4 novembre 2026, règle 5) : la
       direction seule, comme « Supprimer ». Son argent passe à la pièce
       gardée, et Grenat la lit « fondue », sans alarme. */
    if (!souverain && liste.some((f) => f.fondues.some((x) => pieceAPaye(x as unknown as PieceLue)))) {
      toast('Une facture payée ne se fond que par la direction : elle efface la pièce fondue.');
      return;
    }
    const aSupprimer = new Set(liste.flatMap((f) => f.fondues.map((x) => x.id)));
    /* Le pourboire SUIT la pièce survivante — il ne meurt pas avec la pièce
       fondue : l'argent a bien été remis, seule la pièce change de nom. */
    for (const fu of liste) repointerPourboires(fu.fondues.map((x) => x.id), fu.apres.id);
    const remplacees = new Map(liste.map((f) => [f.garde.id, f.apres]));
    setInvoices((prev) => prev
      .filter((i) => !aSupprimer.has(i.id))
      .map((i) => remplacees.get(i.id) ?? i));
    /* Le rituel doit pointer la pièce SURVIVANTE — sinon le carnet mènerait à
       une facture qui n'existe plus, et l'alignement la chercherait en vain. */
    appointmentsStore.set((prev) => prev.map((a) => {
      const f = liste.find((x) => x.apptId === a.id);
      if (!f) return a;
      return {
        ...a,
        invoiceId: f.apres.id,
        payments: (a.payments ?? []).map((p) => (p.invoiceId && aSupprimer.has(p.invoiceId)
          ? { ...p, invoiceId: f.apres.id } : p)),
      };
    }));
    const n = liste.reduce((s, f) => s + f.fondues.length, 0);
    setFusions(null);
    toast(`${liste.length} rituel${liste.length > 1 ? 's' : ''} rassemblé${liste.length > 1 ? 's' : ''}, ${n} pièce${n > 1 ? 's' : ''} fondue${n > 1 ? 's' : ''}.`);
  };

  /* LA DIRECTION SEULE — 2 décembre 2026 (choix « outils ») : ces deux outils
     réécrivent les pièces de toute la Maison. */
  const ouvrirLaConformite = () => {
    if (!estDirection) return;
    setScanEnCours(true);
    /* Le parcours est synchrone : on laisse le rendu poser l'état d'attente
       avant de bloquer le fil, sinon le bouton reste muet sur 400 rituels. */
    setTimeout(() => {
      setEcarts(parcourirLesRituels(true));
      setScanEnCours(false);
    }, 0);
  };

  const appliquerLaConformite = () => {
    const faits = parcourirLesRituels(false);
    setEcarts(null);
    toast(faits.length > 0
      ? `${faits.length} pièce${faits.length > 1 ? 's' : ''} reconformée${faits.length > 1 ? 's' : ''} au rituel.`
      : 'Rien à reconformer.');
  };

  /* Écrit le document sélectionné (déjà enregistré) dans le magasin. */
  const patchSelected = (patch: Partial<Invoice>) => {
    if (!selected) return;
    setInvoices((prev) => prev.map((i) => (i.id === selected.id ? { ...i, ...patch } : i)));
    if (patch.status && ouvreLeRendezVous(patch.status) && selected.kind === 'devis') {
      convertDevisToAppt({ ...selected, ...patch });
    }
  };
  /* Écrit le brouillon local en cours d’édition (rien n’est enregistré avant « Enregistrer »). */
  const patchDraft = (patch: Partial<Invoice>) =>
    setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));

  /* UN SEUL RENDEZ-VOUS PAR DEVIS, LU DES DEUX CÔTÉS — 13 novembre 2026. Le devis
     mémorise `apptId`, le rendez-vous mémorise `devisId`. Le 13 novembre, un devis
     accepté a perdu son `apptId` (cause non trouvée) : le réenregistrer aurait
     ouvert un second rendez-vous. On regarde donc les deux sens, et pour les
     rendez-vous nés avant ce jour, la note qu'ils portent (« Devis MND-D-… »).
     La règle vit dans `seanceDuDevis` (devis-lisible-pur, 1er décembre 2026) :
     le devis en direct porte déjà l'`apptId` du fauteuil, qui n'est pas sa séance. */
  const rendezVousDuDevis = (devis: Invoice): Appointment | undefined => seanceDuDevis(devis, appointmentsStore.get());

  /* ══ « PLANIFIER LA SÉANCE » — 1er décembre 2026 (C12) ══════════════════
     « À l'acceptation : Planifier la séance » (Yéman). Le rendez-vous ne se
     pose plus d'office aujourd'hui à 09:00, « en attente » : la fenêtre du
     rendez-vous s'ouvre, la cliente, les prestations du devis, ses remises et
     une note déjà remplies, et la Maison CHOISIT le jour. Le rendez-vous posé
     porte `devisId` ; la pièce prend son `apptId` et passe « confirmé ». */
  const [seanceDe, setSeanceDe] = useState<{ devisId: string; initial: RdvInitial } | null>(null);
  const relieLaSeance = (devis: Invoice, rdv: Appointment) => {
    const apres = devisApresLaSeance(devis, rdv.id);
    setInvoices((prev) => prev.map((i) => (i.id === devis.id ? { ...i, ...apres } : i)));
    if (rdv.devisId !== devis.id) appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, devisId: devis.id } : a)));
  };
  const convertDevisToAppt = (devis: Invoice) => {
    if (!devis.clientId && !devis.forClientId) { setWaHint('Rattachez une cliente au devis pour planifier la séance.'); return; }
    const deja = rendezVousDuDevis(devis);
    if (deja) {
      /* Le lien perdu se repose ; aucun second rendez-vous. */
      relieLaSeance(devis, deja);
      return;
    }
    setSeanceDe({ devisId: devis.id, initial: seanceDuDevisAPoser(devis, (nom) => services.find((s) => s.name === nom)?.id) });
  };
  const planifierLaSeance = convertDevisToAppt;
  /* La fenêtre se referme : la séance posée (le rendez-vous porte le devis) se relie. */
  const finDeLaSeance = () => {
    const s = seanceDe;
    setSeanceDe(null);
    if (!s) return;
    const devis = invoicesStore.get().find((i) => i.id === s.devisId);
    if (!devis) return;
    const rdv = rendezVousDuDevis(devis);
    if (rdv) {
      relieLaSeance(devis, rdv);
      /* L'ACOMPTE DE LA SÉANCE SUIT LE DEVIS (la Consultation, lot 4 ; 17 novembre
         2026) : chaque ligne reconnue à SON taux, au prix du devis, ses remises
         en francs comprises. Demandé, jamais « reçu » : seul le serveur ou le
         comptoir le confirme. Une séance dont l'acompte est déjà reconnu ne bouge pas. */
      /* L'ACOMPTE À SA MAIN (26 décembre 2026) : le taux posé sur le devis, ou celui de l'offre du fauteuil, passe
         devant la règle du Catalogue. */
      const acompte = acompteDemandeDuDevis(devis, (nom) => services.find((s) => s.name === nom)?.id, depositRateFor);
      /* L'ACOMPTE DÉJÀ RÉGLÉ SUR LE DEVIS (sa page, lot 3a) : la séance le reconnaît
         reçu, et ne le redemande pas. */
      const porte = acompteDuDevisALaSeance(devis, appointmentsStore.get().find((a) => a.id === rdv.id) ?? rdv);
      if (porte) {
        appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...porte } : a)));
        setWaHint(`Séance posée au Carnet, le ${frDay(rdv.date)} à ${rdv.time}, avec l’acompte de ${fmtMoney(porte.depositXof, currency)} déjà reçu : le devis est confirmé.`);
        return;
      }
      if (!rdv.depositConfirmed && rdv.devisId === devis.id) {
        appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...(acompte > 0 ? { depositXof: acompte } : {}) } : a)));
      }
      setWaHint(acompte > 0
        ? `Séance posée au Carnet, le ${frDay(rdv.date)} à ${rdv.time}, avec un acompte de ${fmtMoney(acompte, currency)} à recevoir : le devis est confirmé.`
        : `Séance posée au Carnet, le ${frDay(rdv.date)} à ${rdv.time} : le devis est confirmé.`);
    } else {
      setWaHint('Aucune séance posée : « Planifier la séance » rouvre la fenêtre.');
    }
  };

  /* ══ « POSER » UNE VENUE D'APRÈS — Rubis, lot 3b (18 décembre 2026) ══════
     Le programme d'un devis accepté a ses venues (semaine 4, semaine 8…). Une
     fois la séance au Carnet, chacune se pose d'un toucher : la fenêtre du
     rendez-vous s'ouvre avec ses soins, le jour compté depuis la séance et le
     même maître ; la Maison choisit l'heure. Le rendez-vous porte le devis et
     sa semaine (`semaineDuDevis`) ; il ne demande pas d'acompte. Si l'acompte
     reçu dépasse ce que doivent la séance et les venues d'avant (L37), la
     venue en prend la part, déjà reçue. */
  const [venueDe, setVenueDe] = useState<{ devisId: string; semaine: number; initial: RdvInitial } | null>(null);
  const poserLaVenue = (devis: Invoice, semaine: number) => {
    const rdvs = appointmentsStore.get();
    const deja = venueDuDevis(devis, rdvs, semaine);
    if (deja) { setRdvOuvertId(deja.id); return; }
    const seance = seanceDuDevis(devis, rdvs);
    if (!seance) { setWaHint('Posez d’abord la séance : les venues d’après se comptent depuis elle.'); return; }
    setVenueDe({
      devisId: devis.id, semaine,
      initial: venueDuDevisAPoser(devis, semaine, (nom) => services.find((s) => s.name === nom)?.id, { seance, aujourdhui: jourLocalIso() }),
    });
  };
  const finDeLaVenue = () => {
    const s = venueDe;
    setVenueDe(null);
    if (!s) return;
    const devis = invoicesStore.get().find((i) => i.id === s.devisId);
    if (!devis) return;
    const rdvs = appointmentsStore.get();
    const rdv = venueDuDevis(devis, rdvs, s.semaine);
    if (!rdv) { setWaHint(`Semaine ${s.semaine} non posée : « Poser » la rouvre.`); return; }
    const porte = acompteDuDevisALaVenue(devis, rdv, rdvs);
    if (porte) appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...porte } : a)));
    setWaHint(porte
      ? `Semaine ${s.semaine} posée au Carnet, le ${frDay(rdv.date)} à ${rdv.time}, avec ${fmtMoney(porte.depositXof, currency)} de l’acompte déjà reçu.`
      : `Semaine ${s.semaine} posée au Carnet, le ${frDay(rdv.date)} à ${rdv.time}.`);
  };

  const {
    payeurDe, clientOf, clientNameOf, prenomOf, appelOf, payeurAutreQue, clientNameForPdf,
    defaultNoteFor, contenuDeLaLigne, enClairDeLaLigne, buildPdfData: papierDeLaPiece, reglagesMnd, sousLeVerrou,
  } = useLaPieceEnPdf();
  /* LE PAPIER DU DEVIS (1er décembre 2026, C12) : la visio ou la privée dite
     sur sa ligne, la déduction hors du bloc des remises, et la suite. Une
     facture passe telle quelle. */
  const buildPdfData = (d: Invoice): InvoicePdfData => papierDuDevis(papierDeLaPiece(d), d, (n) => fmtMoney(n, currency));

  /* « CRÉER » SUIT L'ÉCRAN (choix C03) : un devis ouvert déclare sa cliente,
     son dossier et ses prestations ; le menu Créer les reprend. Un devis neuf
     déclare sa cliente et son dossier, pas encore d'identifiant. */
  const devisALEcran = editing ? (editing.draft.kind === 'devis' ? editing.draft : null) : selected?.kind === 'devis' ? selected : null;
  const teteDuDevis = devisALEcran ? devisALEcran.forClientId ?? devisALEcran.clientId : '';
  const serviceIdsDuDevis = devisALEcran ? devisALEcran.lines.map((l) => l.serviceId).filter((x): x is string => !!x) : [];
  useDeclareLeContexte(devisALEcran ? {
    ...(teteDuDevis ? { clientId: teteDuDevis, prenom: prenomOf(devisALEcran) } : {}),
    ...(editing?.mode !== 'new' ? { devisId: devisALEcran.id } : {}),
    ...(devisALEcran.dossierId ? { dossierId: devisALEcran.dossierId } : {}),
    ...(serviceIdsDuDevis.length ? { serviceIds: serviceIdsDuDevis } : {}),
  } : null);
  /* La ligne dite à l'écran comme sur le PDF : son nom écrit, puis les mots
     en clair de la prestation de ce nom (1er décembre 2026). La pièce, elle,
     garde son libellé tel quel. */
  const ligneDite = (l: InvoiceLine): string => nomEtEnClair(l.label, enClairDeLaLigne(l));

  /* ══ LE DEVIS SE REMET AU RENDEZ-VOUS — 17 novembre 2026 ═════════════
     Tout vit dans `RemiseDuDevis.tsx` (la règle : shared/devis-remis-pur).
     Ici, la porte par où sort un devis (« Remettre le devis », WhatsApp,
     Imprimer, PDF), qui le marque remis ; et la pièce déjà née d'une
     consultation, qui se rouvre plutôt qu'un second devis. */
  const remise = useLaPorteDeLaRemise({
    ecris: (id, marque) => setInvoices((prev) => prev.map((i) => (i.id === id ? avecLaVersionQuiPart({ ...i, ...marque }) : i))),
    qui: monNomFil,
    dit: (mot) => { toast(mot); setWaHint(mot); },
  });
  /* ══ LA VERSION QUI PART — 1er décembre 2026 (C12) ══════════════════════
     « Un devis envoyé garde ses lignes et ses tarifs tels qu'ils sont partis. »
     Chaque sortie du devis (la remise, WhatsApp, le PDF, l'impression) fige
     la version qui part ; une sortie du même devis ne réécrit rien. Modifié
     ensuite, la version partie reste lisible tant qu'il n'est pas renvoyé. */
  function avecLaVersionQuiPart(d: Invoice): Invoice {
    return { ...d, ...figeLEnvoi(d, new Date().toISOString(), monNomFil) };
  }
  const figeLaSortie = (doc: Invoice) => {
    const marque = figeLEnvoi(doc, new Date().toISOString(), monNomFil);
    if ('envoye' in marque && marque.envoye) setInvoices((prev) => prev.map((i) => (i.id === doc.id ? { ...i, ...marque } : i)));
  };
  useUnDevisParConsultation({
    neuf: editing?.mode === 'new' ? editing.draft : null,
    argent: (n) => fmtMoney(n, currency),
    ouvre: (piece, enEdition, mot) => { setSelectedId(piece.id); setEditing(enEdition ? { mode: 'edit', draft: piece } : null); setWaHint(mot); toast(mot); },
  });

  /* Génère & télécharge le vrai PDF du document sélectionné. */
  const downloadPdf = async () => {
    if (!selected) return;
    const doc = remise.sortLeDevis(selected);
    if (!doc) return;
    await invoicePdf(avecLaValidite(buildPdfData(doc), doc));
    setWaHint('PDF téléchargé.');
    figeLaSortie(doc);
  };

  const branchClients = clients.filter((c) => c.branchId === branch.id && !c.archived);

  /* UN SEUL ALGORITHME DE NUMEROTATION POUR TOUTE LA MAISON. Celui qui vivait
     ici etait l'ancien : aucun controle d'unicite, un socle arbitraire a 1042
     qui creusait mille numeros de trou dans une serie neuve, et un slice(-4)
     qui cassait au-dela de 9999 (« MND-2026-10000 » redonnait 0, donc un numero
     deja remis a une cliente). `nextInvoiceNumber` tient un compteur par serie
     et saute les numeros deja pris. */
  /* Ne sert plus qu'à RENUMÉROTER une pièce existante (devis → facture) — la
     création passe par `nouvelleFacture`. Le magasin en direct, jamais une
     liste de rendu qui peut dater. */
  const nextNumber = (kind: Invoice['kind']) =>
    nextInvoiceNumber(invoicesStore.get(), kind === 'devis' ? 'MND-D' : 'MND');

  const blankDraft = (kind: Invoice['kind']): Invoice =>
    nouvelleFacture({
      branchId: branch.id,
      serie: kind === 'devis' ? 'MND-D' : 'MND',
      status: 'brouillon',
      /* AUCUNE TÊTE PAR DÉFAUT — 2 septembre 2026. La première cliente du
         registre se posait toute seule sur chaque devis et chaque facture
         neuve : il suffisait d'oublier de la changer pour facturer une autre,
         et le document avait l'air rempli correctement. */
      clientId: '',
      master: branch.masters[0],
    });

  /* Ouvre l’éditeur — mode création (document neuf, non enregistré). */
  /* `avec` (1er décembre 2026) : un devis neuf qui naît d'une adresse
     (`VERS.nouveauDevis`) arrive avec sa cliente, son dossier et la ligne de
     sa visio. */
  const openNew = (kind: Invoice['kind'], avec?: Partial<Invoice>) => {
    setOnglet(kind === 'devis' ? 'devis' : 'factures');
    setEditing({ mode: 'new', draft: { ...blankDraft(kind), ...(avec ?? {}) } });
    setStatusFilter('tous');
    setQ('');
  };

  /* ══ LE DEVIS D'UNE DEMANDE — 1er décembre 2026 (La prochaine action) ═══
     `/factures?nouveau=devis&client=<id>&dossier=<id>` (`VERS.nouveauDevis`) :
     un devis neuf, la cliente remplie, rattaché à son dossier (une ligne de
     la table `demandes`, lue sans la modifier). Le dossier porte-t-il une
     consultation, c'est le chemin « devis de la consultation » qui s'ouvre,
     avec la privée déduite ; une visio sans consultation donne sa ligne,
     offerte. */
  const dossiers = useDossiers();
  const visiosDeLaMaison = useVisiosDeLaRemise();
  const leDossier = (dossierId: string) => {
    const d = dossierId ? dossiers.find((x) => x.id === dossierId) : undefined;
    const ligne = dossierId ? demandesStore.get().find((x) => x.id === dossierId) : undefined;
    const lu = (ligne ?? {}) as { clientId?: string; consultationId?: string; visioId?: string };
    return {
      clientId: d?.clientId ?? lu.clientId,
      consultationId: d?.liens.consultationId ?? lu.consultationId,
      visioId: d?.liens.visioId ?? lu.visioId,
    };
  };
  /** La ligne de la visio d'une consultation ou d'un dossier, si elle n'est ni manquée ni annulée. */
  const ligneDeSaVisio = (visioId: string | undefined, debut?: string): InvoiceLine[] => {
    if (!visioId) return [];
    const v = visiosDeLaMaison.find((x) => x.id === visioId);
    if (v && /manqu|annul/.test(v.statut)) return [];
    const quand = debut ?? v?.debut;
    return quand ? [ligneDeLaVisio(`il-${uid()}`, quand)] : [];
  };
  /** La ligne de la consultation privée réglée : son jour (son rendez-vous au Carnet, sinon son paiement). */
  const ligneDeSaPrivee = (c: { paidXof: number; payeLe?: string; createdAt: string; rdvId?: string }): InvoiceLine[] => {
    if (!((Number(c.paidXof) || 0) > 0)) return [];
    const rdv = c.rdvId ? appointments.find((a) => a.id === c.rdvId) : undefined;
    return [ligneDeLaPrivee(`il-${uid()}`, rdv?.date ?? jourDeLInstant(c.payeLe ?? c.createdAt), c.paidXof)];
  };
  /** Le dossier et la cliente que l'adresse nomme (`&dossier=`, `&client=`), pour un devis. */
  const laDemandeDeLAdresse = (k: string | null) => {
    const dossierId = k === 'devis' ? params.get('dossier') ?? '' : '';
    const dos = leDossier(dossierId);
    return { dossierId, dos, pour: (k === 'devis' ? params.get('client') : '') || dos.clientId || '' };
  };
  const laConsultation = (id: string | null | undefined) => (id ? consultationsQueueStore.get().find((o) => o.id === id) : undefined);
  /** Les lignes de l'estimation, avec leur prestation et ce qu'elle couvre. */
  const lignesDeLEstimation = (c: Parameters<typeof lignesDuDevisEstime>[0]): InvoiceLine[] =>
    lignesDuDevisEstime(c).map((l) => {
      const s = l.serviceId ? services.find((x) => x.id === l.serviceId) : undefined;
      return s ? { ...ligneDuCatalogue(s, { id: `il-${uid()}` }), label: l.label, unitXof: l.unitXof } : ligneFacture(l.label, l.unitXof);
    });
  /* Ouvre le MÊME éditeur pré-rempli avec un document existant — mode modification.
     On amène l'éditeur à l'écran (comme un clic sur la ligne), sinon « Modifier »
     depuis la liste ouvrait l'éditeur hors du champ de vision — l'impression que le
     bouton ne faisait rien. */
  const openEdit = (d: Invoice) => {
    setSelectedId(d.id);
    setEditing({ mode: 'edit', draft: { ...d, lines: d.lines.map((l) => ({ ...l })) } });
    revealDetail();
  };
  const cancelEdit = () => setEditing(null);

  /* LE BROUILLON DE L'ASSISTANT S'OUVRE DANS L'ÉDITEUR, jamais ailleurs : un
     devis n'existe qu'une fois « Créer le document » pressé, après relecture.
     Les locks comptés se lisent sous la ligne (« 100 locks »), sans prix.
     Un geste de la Maison s'écrit comme sur une pièce née d'un rituel : le
     prix plein, et sa remise de ligne (des francs pour un geste en francs). */
  /* LE PRIX CONVENU SUR LA LIGNE — 1er décembre 2026 (C12). Quand le tarif de
     la ligne EST le prix ferme de sa fiche (`Client.prixFixes`), la ligne garde
     ce qu'elle aurait coûté sans l'accord, au juge de la Caisse (son barème,
     ses locks) : l'équipe lit « Prix convenu : X F au lieu de Y F ». La fiche
     ne garde ni la date ni la raison d'un accord : « posé sur sa fiche ». */
  const prixConvenuDeLaLigne = (clientId: string, serviceId: string | undefined, unitXof: number, locks = 0): InvoiceLine['prixConvenu'] | undefined => {
    const tete = clients.find((c) => c.id === clientId);
    const svc = serviceId ? services.find((s) => s.id === serviceId) : undefined;
    const v = svc ? tete?.prixFixes?.[svc.id] : undefined;
    if (!svc || !tete || typeof v !== 'number' || !(v > 0) || Math.round(v) !== Math.round(unitXof)) return undefined;
    const sansAccord = personalPriceXof(svc, pricingOf({ ...tete, prixFixes: undefined, prixTenus: undefined, ...(locks > 0 ? { lockCount: locks } : {}) }, bands, sets, cats), services, produits);
    return sansAccord !== Math.round(v) ? { xof: Math.round(v), sansAccordXof: sansAccord } : undefined;
  };

  const ouvrirLeBrouillonDuDevis = ({ clientId, propose }: BrouillonDuDevis) => {
    setOnglet('devis');
    setStatusFilter('tous');
    setQ('');
    setEditing({
      mode: 'new',
      draft: {
        ...blankDraft('devis'),
        clientId,
        lines: propose.lignes.map((l) => {
          /* Un pourcentage que le menu des remises ne connaît pas s'écrit en
             francs : le menu montrerait un autre taux que celui qui est compté. */
          const auMenu = DISC_OPTIONS.includes(l.gestePct);
          const gesteXof = l.gesteXof + (auMenu ? 0 : Math.round((l.qty * l.unitXof * l.gestePct) / 100));
          /* LA LIGNE GARDE SA PRESTATION, CE QU'ELLE COUVRE, SON PRIX CONVENU
             ET LA RAISON DE L'ASSISTANT (1er décembre 2026, C12). */
          const enClair = enClairDe(services.find((s) => s.id === l.serviceId));
          const convenu = prixConvenuDeLaLigne(clientId, l.serviceId, l.unitXof, l.locks);
          return {
            ...ligneFacture(l.label, l.unitXof, l.qty, auMenu ? l.gestePct : 0),
            ...(gesteXof > 0 ? { discountXof: gesteXof } : {}),
            ...(l.locks > 0 ? { detail: [`${l.locks} locks`] } : {}),
            ...(l.serviceId ? { serviceId: l.serviceId } : {}),
            ...(enClair ? { enClair } : {}),
            ...(convenu ? { prixConvenu: convenu } : {}),
            ...(l.raison?.trim() ? { raison: l.raison.trim() } : {}),
          };
        }),
        globalDiscountXof: propose.remiseXof > 0 ? propose.remiseXof : undefined,
      },
    });
    revealDetail();
  };

  /* « CRÉER » VENU DE LA BARRE — 10 novembre 2026. Le bouton « + Créer » de la
     barre envoie ici avec `?nouveau=facture` ou `?nouveau=devis` : l'éditeur neuf
     s'ouvre, une fois, sans second éditeur ni page muette.

     LE PARAMÈTRE S'EFFACE AUSSITÔT SERVI — 17 novembre 2026, comme le
     `?nouvelle=1` des clientes. Il restait dans l'adresse : un second
     « Créer › Devis » retombait sur la même adresse et ne faisait rien, et
     un rechargement rouvrait un éditeur vide que personne n'avait demandé. */
  const dejaCreePour = useRef<string | null>(null);
  useEffect(() => {
    const k = params.get('nouveau');
    /* LE DEVIS ESTIMÉ NÉ D'UNE CONSULTATION — 13 novembre 2026 (lot 2) :
       `?nouveau=devis&consultation=<id>` ouvre le brouillon pré-rempli. */
    const cid = params.get('consultation');
    const { dossierId, pour, dos } = laDemandeDeLAdresse(k);
    const cle = [k, cid, dossierId, pour].filter(Boolean).join(':');
    if (k !== 'facture' && k !== 'devis') { dejaCreePour.current = null; return; }
    if (dejaCreePour.current !== cle) {
      dejaCreePour.current = cle;
      const c = k === 'devis' ? laConsultation(cid || dos.consultationId) : undefined;
      if (c) {
        const cliente = clients.find((x) => x.id === pour) ?? clienteDeLaConsultation(c, clients);
        /* LE DEVIS FERME (lot 3) : `&ferme=1`, depuis la file C. À valider par
           elle, la consultation réglée déduite en remise nommée. */
        const ferme = params.get('ferme') === '1' || (!cid && (Number(c.paidXof) || 0) > 0);
        const deduction = ferme ? deductionDeLaConsultation(c) : null;
        setOnglet('devis');
        setStatusFilter('tous');
        setQ('');
        setEditing({
          mode: 'new',
          draft: {
            ...blankDraft('devis'),
            status: ferme ? 'à valider' : 'estimé',
            ...(ferme ? { aValiderPar: 'cliente' as const } : {}),
            consultationId: c.id,
            clientId: cliente?.id ?? '',
            ...(cliente ? {} : { clientName: c.client.name }),
            /* La visio ou la privée a sa ligne à part (C12) ; la privée reste déduite par sa remise nommée. */
            lines: [...lignesDeLEstimation(c), ...(deduction ? ligneDeSaPrivee(c) : ligneDeSaVisio(c.visio?.id, c.visio?.debut))],
            ...(dossierId ? { dossierId } : {}),
            ...(deduction ?? {}),
            note: ferme ? motDuDevisFerme(c, (n) => fmtMoney(n, currency)) : motDuDevisEstime(c, (n) => fmtMoney(n, currency)),
          },
        });
        setWaHint(ferme
          ? 'Devis ferme préparé depuis la consultation privée : ajustez les lignes devant les témoins ; la consultation réglée est déduite.'
          : 'Brouillon préparé depuis la consultation gratuite : chaque ligne au bas de sa fourchette, à ajuster avant de créer.');
      } else if (k === 'devis' && (lieuDeLAdresse.state as { prix?: BrouillonDuDevis } | null)?.prix) {
        /* « FAIRE LE DEVIS » DEPUIS LES PRIX (22 décembre 2026) : le brouillon arrive aux prix que la fenêtre vient de dire. */
        ouvrirLeBrouillonDuDevis((lieuDeLAdresse.state as { prix: BrouillonDuDevis }).prix);
      } else if (k === 'devis' && (pour || dossierId)) {
        openNew(k, {
          ...(pour ? { clientId: pour } : {}),
          ...(dossierId ? { dossierId } : {}),
          lines: ligneDeSaVisio(dos?.visioId),
        });
      } else {
        openNew(k);
      }
    }
    /* On n'efface ici que ce qu'on a servi. L'onglet, lui, s'écrit à un seul
       endroit (la règle de l'onglet et de l'adresse, plus haut), qui repart
       de l'adresse de la barre et ne perd donc pas cette écriture. */
    const reste = adresseVivante();
    reste.delete('nouveau'); reste.delete('consultation'); reste.delete('ferme'); reste.delete('client'); reste.delete('dossier');
    setParams(reste, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  /** Le refus et l'envoi posés à la main dans l'éditeur (le menu « Statut »). */
  const marqueLEtatDuDevis = (d: Invoice, avant: Invoice | undefined): Invoice => {
    if (d.kind !== 'devis') return d;
    const quand = new Date().toISOString();
    if (d.status === 'refusée') return d.refus ? d : { ...d, refus: { le: quand, par: monNomFil } };
    /* Un refus levé à la main ne laisse pas sa marque derrière lui. */
    const sansRefus: Invoice = d.refus ? { ...d, refus: undefined } : d;
    if (sansRefus.status === 'envoyée' && avant?.status !== 'envoyée' && !sansRefus.envoye) {
      return { ...sansRefus, ...figeLEnvoi(figeLesRemisesDeLaPiece(sansRefus, avant ?? null), quand, monNomFil) };
    }
    return sansRefus;
  };

  /* Enregistre : ajoute (création) ou remplace par id (modification). */
  const saveDraft = () => {
    if (!editing) return;
    /* UN REFUS SE DIT. Une pièce sans personne ne se retrouve dans aucune
       recherche, n'entre dans aucun compte de cliente, et ne se réclame à
       personne. Le passage, lui, porte un nom même sans fiche. */
    if (editing.mode === 'new' && !editing.draft.clientId && !editing.draft.clientName?.trim()) {
      toast('Choisissez la tête couronnée, ou marquez un passage.');
      return;
    }
    /* LE FANTÔME NE TRAVERSE PAS. « walkin » est un marqueur d'écran, pas une
       cliente : écrit tel quel dans la pièce, `useReconcileClients` le prenait
       pour un identifiant orphelin et ouvrait UNE fiche « walkin » où toutes
       les ventes au comptoir venaient s'empiler. La Caisse, elle, le traduit
       depuis toujours (`clientId: ''` + `clientName`) — on fait pareil ici.
       Une cliente de passage, elle, a désormais une vraie fiche. */
    const dWalk = editing.draft.clientId === 'walkin'
      ? { ...editing.draft, clientId: '', clientName: editing.draft.clientName ?? CLIENTE_DE_PASSAGE }
      : editing.draft;
    /* L'ÉTAT DU DEVIS SE MARQUE (1er décembre 2026, C12) : « refusée » porte sa
       date et qui l'a noté ; « envoyée » à la main fige la version qui part. */
    const dBrut = marqueLEtatDuDevis(dWalk, editing.mode === 'edit' ? invoices.find((i) => i.id === dWalk.id) : undefined);
    /* L'ARRONDI DES REMISES EN % (7 novembre 2026) : un pourcentage posé ici
       monte au 500 F supérieur et s'écrit en francs ; ceux que la pièce portait
       déjà, inchangés, restent tels quels (le passé ne bouge pas). */
    const d = figeLesRemisesDeLaPiece(dBrut, editing.mode === 'edit' ? invoices.find((i) => i.id === dBrut.id) : null);
    /* Un devis par consultation ; « confirmé » demande un devis remis, encore valable (17 novembre 2026). */
    const refusDeLaRemise = remise.refuseLEnregistrement(d, editing.mode === 'edit' ? invoices.find((i) => i.id === d.id) : undefined, invoicesStore.get());
    if (refusDeLaRemise) { toast(refusDeLaRemise); return; }
    if (editing.mode === 'new') setInvoices((prev) => [d, ...prev]);
    else {
      const avant = invoices.find((i) => i.id === d.id);
      setInvoices((prev) => prev.map((i) => (i.id === d.id ? d : i)));
      /* LE RENDEZ-VOUS SUIT SA PIÈCE : un versement corrigé ici (moyen,
         caisse, date) se corrige aussi dans le journal du carnet. */
      if (avant) {
        appointmentsStore.set((prev) => prev.map((a) => (estLieALaPiece(a, avant) ? aligneLeRituel(a, avant, d) : a)));
      }
    }
    setSelectedId(d.id);
    setEditing(null);
    /* Un devis accepté sans RDV encore rattaché → Carnet. L'idempotence tient à
       `apptId` (pas à la transition de statut) : si la conversion a été sautée faute
       de cliente, elle se rattrape dès qu'on ré-enregistre avec une cliente. */
    if (d.kind === 'devis' && ouvreLeRendezVous(d.status)) {
      convertDevisToAppt(d);
    }
  };

  const deleteDoc = async (id: string, label: string) => {
    /* Une facture qui règle un RITUEL porte deux registres : la pièce comptable
       (elle) et l'état du RDV (paidXof, honoré, points). Supprimer l'une sans
       rembobiner l'autre laissait le rituel « payé » à jamais — on rembobine. */
    const doc = invoices.find((i) => i.id === id);
    /* UNE PIÈCE PAYÉE (4 novembre 2026) : la direction seule, et son motif
       d'abord. Le motif s'écrit sur la pièce et l'efface au serveur dans la
       même transaction (`efface_la_piece_payee`) : la trace le porte, et
       Grenat le signale à son passage. */
    const payee = !!doc && pieceAPaye(doc as unknown as PieceLue);
    if (payee && !souverain) {
      toast('Une facture payée ne s’efface que par la direction, avec un motif écrit.');
      return;
    }
    const linked = doc ? appointmentsStore.get().find((a) => a.invoiceId === id) : undefined;
    const warn = linked
      ? `\n\nCette facture règle le rituel de ${clientNameOf(doc!)} du ${frDay(linked.date)} : sa suppression annule aussi l'encaissement, le rituel redevient impayé. Il reste HONORÉ et garde ses points : supprimer une pièce n'efface que de l'argent.`
      : '';
    if (!await demande({
      quoi: 'Pièce comptable',
      titre: `Supprimer définitivement ${label} ?`,
      dit: 'Elle quitte le registre des Factures.',
      suite: warn ? warn.trim() : undefined,
      scelle: 'Rien ne pourra la rétablir, sauf une sauvegarde antérieure à aujourd’hui.',
      accepter: 'Supprimer la pièce',
      refuser: 'Garder la pièce',
      dur: true,
    })) return;
    if (payee) {
      const motif = await demandeUnTexte({
        quoi: 'Facture payée',
        titre: `Pourquoi effacer ${label} ?`,
        dit: 'De l’argent y est entré : le motif est obligatoire. Il reste dans la trace, et Grenat signale l’effacement ; l’argent reste compté jusqu’à votre décision dans La journée.',
        etiquette: 'Le motif, en une phrase',
        gabarit: 'Saisie en double, refaite sur F-2026-…',
        accepter: 'Effacer la facture payée',
        refuser: 'Garder la pièce',
        dur: true,
      });
      if (motif === null) return;
      const refus = await effaceLaPiecePayee(id, motif);
      if (refus) { toast(refus); return; }
    }
    /* L'AVOIR REVIENT TOUJOURS (3 octobre 2026). Le rembobinage ne partait
       que si la pièce était encore rattachée à son rendez-vous : un rendez-vous
       supprimé avant sa facture laissait l'avoir dépensé pour rien (47 000 F,
       Famille A.). `rewindPaymentForDeletedInvoice` rend l'avoir d'abord, puis
       ne rembobine que le rituel qu'il trouve. */
    if (doc) rewindPaymentForDeletedInvoice(id, invoiceTotal(doc));
    /* UNE PIÈCE D'ABONNEMENT EMPORTE SON VERSEMENT. Le rembobinage ci-dessus ne
       connaît que les RITUELS : une pièce d'abonnement n'a pas de rendez-vous,
       elle passait donc entre les mailles et laissait le contrat payé pour une
       facture qui n'existait plus. */
    if (doc) {
      const rendus = detacheLesVersementsDeLaPiece(id, (doc.payments ?? []).map((p) => p.id));
      if (rendus > 0) {
        toast(`${rendus} règlement(s) retiré(s) de son abonnement avec la pièce.`);
      }
    }
    setInvoices((prev) => prev.filter((i) => i.id !== id));
    /* La pièce emporte ses ventes de produits (sorties référencées sur son
       numéro) et libère la préparation du Laboratoire qu'elle réglait. */
    if (doc) retirerParReferences([doc.number]);
    detacherFacture([id]);
    /* « Quand je supprime une facture de pourboire, ça doit supprimer le
       pourboire inscrit chez chacun » — 19 août. Les parts LIÉES partent avec
       la pièce ; celles d'avant le lien restent : on ne devine pas à qui
       appartenait un pourboire sans pièce. */
    const partsRetirees = retirerPourboiresDesFactures([id]);
    if (partsRetirees > 0) toast(`${partsRetirees} part(s) de pourboire retirée(s) avec la pièce.`);
    if (editing?.draft.id === id) setEditing(null);
    if (selectedId === id) setSelectedId(null);
  };


  /* ----- Lignes (agissent sur le brouillon en cours d’édition) ----- */
  const patchLines = (fn: (lines: InvoiceLine[]) => InvoiceLine[]) =>
    setEditing((e) => (e ? { ...e, draft: { ...e.draft, lines: fn(e.draft.lines) } } : e));

  const addServiceLine = (svcId: string) => {
    const svc = services.find((s) => s.id === svcId);
    if (!svc) return;
    /* LE DEVIS LISIBLE (1er décembre 2026, C12) : sur un devis, la ligne du
       catalogue porte sa prestation, ce qu'elle couvre, et le prix convenu
       de sa fiche s'il y en a un. Une facture garde la ligne d'avant. */
    if (editing?.draft.kind === 'devis') {
      const tete = editing.draft.forClientId ?? editing.draft.clientId;
      const fixe = clients.find((c) => c.id === tete)?.prixFixes?.[svc.id];
      const ligne = ligneDuCatalogue(svc, { id: `il-${uid()}`, prixConvenuXof: typeof fixe === 'number' && fixe > 0 ? fixe : undefined });
      const convenu = prixConvenuDeLaLigne(tete, svc.id, ligne.unitXof);
      const { prixConvenu: _p, ...sans } = ligne;
      patchLines((ls) => [...ls, convenu ? { ...sans, prixConvenu: convenu } : sans]);
      return;
    }
    patchLines((ls) => [...ls, ligneFacture(svc.name, svc.priceXof)]);
  };
  const addFreeLine = () => {
    const amt = parseInt(freeAmount.replace(/[^0-9]/g, ''), 10) || 0;
    if (!freeLabel.trim() || amt <= 0) return;
    patchLines((ls) => [...ls, ligneFacture(freeLabel.trim(), amt)]);
    setFreeLabel('');
    setFreeAmount('');
  };
  const setLine = (id: string, patch: Partial<InvoiceLine>) =>
    patchLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const removeLine = (id: string) => patchLines((ls) => ls.filter((l) => l.id !== id));

  /* Ordre des prestations sur le document — l'ordre des lignes EST celui du
     document imprimé. La maison veut souvent le rituel principal en tête et le
     shampoing dessous ; sans ce geste il fallait retirer les lignes et les
     ressaisir dans le bon ordre. */
  const moveLine = (id: string, dir: -1 | 1) =>
    patchLines((ls) => {
      const i = ls.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ls.length) return ls;
      const next = [...ls];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  /* Le brouillon se montre tel qu'il sera enregistré : remises en % arrondies. */
  const apercu = editing
    ? figeLesRemisesDeLaPiece(editing.draft, editing.mode === 'edit' ? invoices.find((i) => i.id === editing.draft.id) : null)
    : active;
  const totals = apercu
    ? (() => {
        const gross = apercu.lines.reduce((s, l) => s + l.qty * l.unitXof, 0);
        /* ligneNetXof — la remise de ligne en FRANCS comptait pour zéro ici :
           l'écran annonçait des remises qui ne se recoupaient pas avec le total. */
        const afterLines = apercu.lines.reduce((s, l) => s + ligneNetXof(l), 0);
        const lineDisc = gross - afterLines;
        const globalDisc = afterLines * (apercu.globalDiscountPct / 100);
        const manualDisc = apercu.globalDiscountXof ?? 0;
        /* LA PRIVÉE SE DIT SUR SA LIGNE (1er décembre 2026, C12) : sur un devis,
           sa déduction quitte le bloc des remises et le sous-total. */
        const lu = apercu.kind === 'devis'
          ? remisesDuDevis(apercu)
          : { deduiteXof: 0, francs: manualDisc > 0 ? { label: apercu.discountLabel ?? 'Remise manuelle', xof: manualDisc } : null };
        return { gross, lineDisc, globalDisc, manualDisc, net: invoiceTotal(apercu), deduite: lu.deduiteXof, manuelle: lu.francs };
      })()
    : null;

  /* Une pièce sans motif (écrite par une fonction ou un ancien appareil) prend l'Aube, comme `nouvelleFacture` : l'écran ne tombe pas. */
  const theme = (active && THEMES[active.theme]) || THEMES.Aube;
  const defaultNote = active ? defaultNoteFor(active) : '';

  const printDoc = () => {
    if (selected && !remise.sortLeDevis(selected)) return;
    document.body.classList.add('trv-print-doc');
    if (selected) figeLaSortie(selected);
    window.print();
    window.setTimeout(() => document.body.classList.remove('trv-print-doc'), 400);
  };

  /** Le message qui accompagne la pièce, le MÊME par les deux portes. */
  const messageDeLaPiece = (doc: Invoice) => {
    const label = doc.kind === 'devis' ? 'Devis' : 'Facture';
    /* LA DEVISE FERME, ET ELLE SEULE — 22 août 2026. Le rappel MoMo tenait
       la dernière ligne : une consigne de paiement n'est pas une formule
       d'adieu, et elle poussait la Maison hors de son propre message. Le mot
       du maître reste, lui — c'est une parole, pas une chute. */
    /* LA RÉFÉRENCE NE COIFFE PLUS LE MESSAGE — 2 septembre 2026. Elle y
       paraissait DEUX FOIS, dont une en première ligne où elle prend la place du
       montant, et où WhatsApp la colore en la prenant pour un numéro de
       téléphone. Le corps la dit déjà, à l'endroit où elle sert : le nom de la
       pièce jointe.
       18 OCTOBRE 2026 : plus du tout de numéro dans le message. WhatsApp
       prend « 2026-0160 » pour un téléphone et l'ouvre en « Composer » ; il
       vit dans le nom du PDF joint (sa décision : « ci-jointe »). */
    return signeLeMessage(
      `${maisonNom()} · ${label}\n` +
      `Pour ${appelOf(doc)}, total ${fmtMoney(invoiceTotal(doc), currency)}.\n` +
      `Votre ${doc.kind === 'devis' ? 'devis' : 'facture'} est en pièce jointe.${validiteDite(doc) ? ` ${validiteDite(doc)}.` : ''}\n` +
      `${(doc.note?.trim() || defaultNoteFor(doc))}`,
    );
  };

  /* ══ DEUX PORTES POUR ADRESSER LA PIÈCE — 15 septembre 2026 ══════════
     « La possibilité d'envoyer par WhatsApp app aussi » (Yéman).

     LA RÈGLE DE CLIENTES ET DU CARNET : le Trône d'abord, l'application
     ensuite, plus discrète. Même message, et le PDF se télécharge dans les
     deux cas : un lien wa.me ne joint pas de fichier, le Trône non plus.

     LA PORTE « APP » EST UN VRAI LIEN, qui s'ouvre au clic ; cette fonction
     ne fait que suivre. Ouvrir l'onglet APRÈS le PDF le ferait bloquer comme
     fenêtre surgissante dès que le PDF tarde : le navigateur ne tient un clic
     pour un geste que quelques secondes. */
  const sendWhatsApp = async (porte: 'trone' | 'app') => {
    if (!selected) return;
    const doc = remise.sortLeDevis(selected);
    if (!doc) return;
    await invoicePdf(avecLaValidite(buildPdfData(doc), doc));
    if (porte === 'trone') {
      const phone = clientOf(doc)?.phone.replace(/\D/g, '') ?? '';
      window.location.hash = `#${cheminDeLaConversation(phone, messageDeLaPiece(doc)) ?? '/conversations'}`;
      setWaHint('PDF téléchargé, joignez-le à votre message.');
    } else {
      setWaHint('PDF téléchargé, joignez-le dans l’application. Ce message n’entrera pas dans le fil de la Maison.');
    }
    figeLaSortie(doc);
    if (doc.status === 'brouillon') patchSelected({ status: 'envoyée' });
  };

  /* ══ ELLE A DIT NON — 1er décembre 2026 (C12) ═══════════════════════════
     « Un état de plus : Refusé » (Yéman). La date et qui l'a noté se posent
     d'office ; sa raison, si elle l'a dite, se demande sans être exigée. */
  const noteLeRefus = async (d: Invoice) => {
    const raison = await demandeUnTexte({
      quoi: 'Devis',
      titre: `Elle refuse le devis ${d.number} ?`,
      dit: 'Le devis passe « refusé » : il ne se facture plus. Il peut ensuite se recopier en un nouveau brouillon.',
      etiquette: 'Sa raison, si elle l’a dite (facultatif)',
      gabarit: 'Elle préfère attendre la rentrée',
      accepter: 'Noter le refus',
      refuser: 'Garder le devis',
      facultatif: true,
    });
    if (raison === null) return;
    const patch = refuseLeDevis(d, new Date().toISOString(), monNomFil, raison);
    if (!patch) { toast('Ce devis ne peut plus se refuser : sa séance est posée, ou il n’est jamais parti.'); return; }
    patchSelected(patch);
    setWaHint('Refus noté. « Proposer autre chose » ouvre un nouveau brouillon, copie de celui-ci.');
  };
  /* « Proposer autre chose » : le devis refusé, recopié en un brouillon neuf, dans l'éditeur. */
  const proposerAutreChose = (d: Invoice) => {
    const copie = dupliqueEnBrouillon(d, {
      id: `inv-${uid()}`,
      number: nextInvoiceNumber(invoicesStore.get(), 'MND-D'),
      date: jourLocalIso(),
      creeeLe: new Date().toISOString(),
      idDeLigne: () => `il-${uid()}`,
    });
    setOnglet('devis');
    setEditing({ mode: 'new', draft: copie });
    setWaHint(`Nouveau brouillon, copie du devis ${d.number} : changez ce qui doit l’être, puis « Créer le document ».`);
    revealDetail();
  };
  /* ══ RELANCER — 1er décembre 2026 (C12, C05) : un devis envoyé sans réponse
     depuis trois jours remonte dans Aujourd'hui ; d'ici, le message part
     dans sa conversation et le devis repart pour trois jours. */
  const relanceLeDevis = (d: Invoice) => {
    const tel = clientOf(d)?.phone?.replace(/\D/g, '') ?? '';
    if (!tel) { toast('Sa fiche n’a pas de numéro : la relance ne peut pas partir d’ici.'); return; }
    setInvoices((prev) => prev.map((i) => (i.id === d.id ? { ...i, ...marqueLaRelance(new Date().toISOString(), monNomFil) } : i)));
    window.location.hash = `#${cheminDeLaConversation(tel, signeLeMessage(`${maisonNom()}\n${motDeLaRelance(appelOf(d))}`)) ?? '/conversations'}`;
  };

  const statusClass = (s: Invoice['status']) =>
    s === 'payée' ? 'trv-status--payee' : s === 'envoyée' ? 'trv-status--envoyee' : s === 'acceptée' ? 'trv-status--acceptee'
      : s === 'estimé' ? 'trv-status--estime' : s === 'à valider' ? 'trv-status--avalider' : s === 'confirmé' ? 'trv-status--confirme'
        : s === 'refusée' ? 'trv-status--refusee' : '';

  const draft = editing?.draft ?? null;

  /* Le document vit AU-DESSUS du registre — sur 340 factures, l'ouvrir en dessous
     obligeait à traverser toute la liste, et la page, arrivée au bout, ne pouvait
     même plus le remonter en haut de l'écran. On vise le document lui-même, pas
     la grille : le haut de la grille, c'est la colonne d'édition. */
  const detailRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<HTMLDivElement>(null);
  const revealDetail = () => {
    /* La pièce ouverte s'ouvre par son haut (2 décembre 2026) : le nom, l'état,
       puis les blocs ; le papier vient ensuite. */
    const el = detailRef.current ?? docRef.current;
    if (!el) return;
    /* Déjà à l'œil ? On ne rejoue rien — la page sautillerait à chaque clic sur
       une ligne déjà ouverte. */
    const { top } = el.getBoundingClientRect();
    if (top >= 0 && top < 140) return;
    /* Depuis une ligne du fond du registre, une animation ferait défiler des
       centaines de lignes sous les yeux : au-delà de deux hauteurs d'écran, on
       saute d'un coup. En deçà, le glissement montre d'où l'on vient. */
    const far = Math.abs(top) > window.innerHeight * 2;
    el.scrollIntoView({ behavior: far ? 'auto' : 'smooth', block: 'start' });
  };

  /* Le défilement attend que le document soit RENDU : déclenché depuis le clic,
     il visait un élément qui n'existait pas encore (ou l'ancien). Un effet sur
     l'identifiant choisi s'exécute après la mise à jour de l'écran — c'est le
     seul moment où l'on peut mesurer la vraie position de la facture.
     Couvre aussi l'arrivée par `?id=` (Tableau de bord, Analytics, relevé de
     caisse) : la facture demandée est déjà choisie, on la montre sans chercher. */
  useEffect(() => {
    if (selectedId) revealDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const selectDoc = (d: Invoice) => {
    /* Recliquer la ligne ouverte la referme : on retrouve le registre nu sans
       chercher un bouton. (Pas en cours d'édition — on ne jette pas un
       brouillon d'un clic distrait.) */
    if (d.id === selectedId && !editing) { setSelectedId(null); return; }
    setSelectedId(d.id);
    if (editing) setEditing(null);
    /* Le défilement est déclenché par l'effet ci-dessus, une fois le document
       rendu — l'appeler ici viserait l'écran d'avant. */
  };

  /* LE PAPIER : la pièce telle qu’elle part (le brouillon en cours, sinon la pièce ouverte). */
  const lePapier = () => (active && totals ? (
          <div className="trv-doc-stage" ref={docRef}>
            <div className="trv-doc">
              <div className="trv-doc__motif" aria-hidden="true">
                <Motif theme={active.theme} size={60} color="#B97A4A" />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <img src={asset("/assets/monograms/mono-copper.png")} alt="" style={{ width: 30 }} />
                <div>
                  <div className="trv-doc__brand">{maisonNom()}</div>
                  <div className="trv-doc__brand-sub">{branch.city} · l’art de la couronne</div>
                </div>
              </div>
              <div className="trv-doc__filet" />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div className="trv-doc__kind">{active.kind === 'devis' ? 'Devis' : 'Facture'} · {active.number}</div>
                <span className={`trv-status ${statusClass(active.status)}`}>{etatDit(active.kind, active.status)}</span>
              </div>
              {/* UNE PIÈCE, UN SEUL WHATSAPP — 1er novembre 2026 : quand le papier
                  est parti, la pièce le dit sous sa pastille, avec l'heure et le
                  modèle. Lue sur `active` : le brouillon d'édition étale la pièce
                  choisie et un brouillon neuf n'est jamais parti. */}
              {(() => {
                const wa = active.whatsapp;
                if (!wa) return null;
                const dit = ditLaPiecePartie(active);
                return (
                  <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)', textAlign: 'right', marginTop: 4 }}>
                    {dit.charAt(0).toUpperCase() + dit.slice(1)} · {papierDit(wa.modele)}
                  </div>
                );
              })()}

              <div className="trv-doc__pour">Pour {prenomOf(active)},</div>
              <div className="trv-doc__verse">{theme.verse}</div>
              <div className="trv-doc__sep">·, ✦, ·</div>
              {/* LE PROJET (F10), en tête du devis : la zone, le travail, le résultat. */}
              {active.kind === 'devis' && projetDit(active).length > 0 && (
                <div className="trv-doc__projet">
                  <div className="trv-doc__projet-t">Votre projet</div>
                  {projetDit(active).map((p) => <div key={p.titre} className="trv-doc__projet-l"><b>{p.titre} :</b> {p.texte}</div>)}
                </div>
              )}

              <div className="trv-doc__passage">
                Votre passage · {fmtDateFr(jourDuPassage(active))}{active.master ? ` · avec ${active.master}` : ''}
              </div>
              <div style={{ marginTop: 12 }}>
                {active.lines.map((l) => {
                  /* LA REMISE EN FRANCS SE VOIT SUR SA LIGNE — 18 août 2026 :
                     « les 60 000 F barrés, la vraie remise, puis le nouveau
                     montant ». Seul le pourcentage se disait ; une remise de
                     20 000 F laissait la ligne intacte et le total inexpliqué. */
                  /* LA VISIO OU LA PRIVÉE, À PART (1er décembre 2026, C12) :
                     « offerte », ou « déjà réglée, déduite » et son montant. */
                  const ev = evaluationDite(l, argent);
                  if (ev) {
                    return (
                      <div key={l.id} className="trv-doc__item">
                        <div>
                          <div className="lbl">{l.label}</div>
                          <div className="temps">{ev.couvre}</div>
                        </div>
                        <div style={{ textAlign: 'right', flex: 'none' }}>
                          <div className="amt">{ev.tarif === 'offerte' ? 'offerte' : ev.montant}</div>
                        </div>
                      </div>
                    );
                  }
                  const net = ligneNetXof(l);
                  const remisee = l.discountPct > 0 || (l.discountXof ?? 0) > 0;
                  const ditLaRemise = [
                    l.discountPct > 0 ? `−${l.discountPct}%` : '',
                    (l.discountXof ?? 0) > 0 ? `−${fmtMoney(l.discountXof!, currency)}` : '',
                  ].filter(Boolean).join(' puis ');
                  return (
                    <div key={l.id} className="trv-doc__item">
                      <div>
                        <div className="lbl">{l.qty > 1 ? `${ligneDite(l)} ×${l.qty}` : ligneDite(l)}</div>
                        {/* SANS PRIX EN FACE : la somme des prestations incluses
                            ne tombe pas sur le total d'un abonnement, et deux
                            chiffres qui ne se rejoignent pas sur un même papier
                            se lisent comme une erreur. */}
                        {contenuDeLaLigne(active, l).map((t) => (
                          <div className="temps" key={t}>· {t}</div>
                        ))}
                        {remisee && <div className="temps">remise {ditLaRemise}</div>}
                      </div>
                      <div style={{ textAlign: 'right', flex: 'none' }}>
                        {remisee && <div className="orig">{fmtMoney(l.qty * l.unitXof, currency)}</div>}
                        <div className="amt">{fmtMoney(Math.round(net), currency)}</div>
                      </div>
                    </div>
                  );
                })}
                {active.lines.length === 0 && (
                  <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 14, color: 'var(--ink-soft)', padding: '12px 0' }}>
                    Le document attend sa première prestation.
                  </div>
                )}
              </div>

              {/* La remise manuelle SEULE doit aussi montrer le bloc : sans lui, le
                  document affichait une ligne à 25 000 F et un total à 22 500 F sans
                  la moindre explication — litige assuré. */}
              {(totals.lineDisc > 0 || totals.globalDisc > 0 || (totals.manuelle?.xof ?? 0) > 0) && (
                <>
                  <div className="trv-doc__totline"><span>Sous-total</span><span>{fmtMoney(Math.round(totals.gross - totals.deduite), currency)}</span></div>
                  {totals.lineDisc > 0 && (
                    <div className="trv-doc__totline disc"><span>Remises sur les lignes</span><span>− {fmtMoney(Math.round(totals.lineDisc), currency)}</span></div>
                  )}
                  {totals.globalDisc > 0 && (
                    <div className="trv-doc__totline disc"><span>Remise globale · −{active.globalDiscountPct}%</span><span>− {fmtMoney(Math.round(totals.globalDisc), currency)}</span></div>
                  )}
                  {totals.manuelle && totals.manuelle.xof > 0 && (
                    <div className="trv-doc__totline disc"><span>{totals.manuelle.label}</span><span>− {fmtMoney(totals.manuelle.xof, currency)}</span></div>
                  )}
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14 }}>
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Total</div>
                <div className="trv-doc__total">{fmtMoney(totals.net, currency)}</div>
              </div>

              {/* LE POURBOIRE SE DIT, HORS TOTAL. Il était enregistré sur la
                  pièce (tipXof) mais muet partout : une cliente remettait 5 000 F
                  et le document n'en gardait aucune trace lisible. Il ne
                  s'additionne pas au total — c'est un merci aux mains, pas une
                  ligne de la Maison (demande de Yéman, 11 août). */}
              {(active.tipXof ?? 0) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--hairline)' }}>
                  <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                    Pourboire, merci
                  </div>
                  <div className="mnd-serif" style={{ fontSize: 20, color: 'var(--color-copper)' }}>
                    {fmtMoney(active.tipXof!, currency)}
                  </div>
                </div>
              )}

              {/* Réglé en devise — la cliente doit lire ce qu'elle a réellement
                  tendu, et à quel taux. Sans cette ligne, le document affirme un
                  montant en {currency} qui n'est jamais passé par ses mains. */}
              {active.fx && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--hairline)' }}>
                  <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                    Réglé en {active.fx.code} · 1 {active.fx.code} = {active.fx.rate} {currency}
                  </div>
                  <div className="mnd-serif" style={{ fontSize: 20, color: 'var(--color-copper)' }}>
                    {active.fx.amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {active.fx.code}
                  </div>
                </div>
              )}

              <div className="trv-doc__note">
                <span className="q">“</span>
                <div className="txt">{active.note?.trim() || defaultNote}</div>
              </div>
              <ValiditeDuDevis d={active} />
              {/* LA SUITE, TELLE QUE LE CHEMIN RÉEL LA FAIT (1er décembre 2026, C12). */}
              {active.kind === 'devis' && laSuiteDuDevis(active, 'papier') && (
                <div className="trv-doc__suite"><span>La suite</span>{laSuiteDuDevis(active, 'papier')}</div>
              )}

              {/* LE RÈGLEMENT DIT AUSSI QUAND — 17 août 2026, demande de Yéman :
                  « reporte la date du règlement sur la facture ». La pièce
                  annonçait le moyen sans le jour. Or c'est la DATE qui prouve :
                  une cliente qui demande quand elle a payé, un rapprochement de
                  caisse, un litige — tous cherchent le jour, pas le canal.

                  Plusieurs versements se disent un par un, chacun avec sa date,
                  son moyen et sa part : c'est ce que la pièce porte désormais,
                  et le taire reviendrait à la faire mentir par omission. */}
              {(() => {
                const journal = invoiceReglements(active).filter((p) => p.amountXof > 0);
                if (journal.length === 0) return null;
                return (
                  <div style={{ marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--hairline)' }}>
                    <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 7 }}>
                      {journal.length > 1 ? 'Règlements' : 'Réglé par'}
                    </div>
                    {/* LA PAYEUSE APPARTIENT AU BLOC DU RÈGLEMENT — 28 août.
                        Elle vivait sous le nom de la tête soignée, en tête de
                        pièce : deux informations de nature différente collées
                        l'une à l'autre. Le haut dit POUR QUI l'on a travaillé,
                        le bas dit COMMENT et PAR QUI c'est réglé. */}
                    {payeurAutreQue(active) && (
                      <div className="trv-doc__payeur">Au compte de {payeurAutreQue(active)}</div>
                    )}
                    {journal.map((p) => (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 4 }}>
                        <span style={{ fontFamily: 'var(--font-serif)', fontSize: 15, color: 'var(--color-indigo)' }}>
                          {p.method}
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--ink-soft)', marginLeft: 8 }}>
                            le {fmtDateFr(p.date)}
                          </span>
                          {/* Le versement en devise se dit SUR SA LIGNE — les
                              100 € de Stevie A. n'apparaissaient nulle part :
                              la pièce ne portait la devise qu'à sa création. */}
                          {p.fx && (
                            <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--copper-700)', marginLeft: 8 }}>
                              {p.fx.amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {p.fx.code} reçus · 1 {p.fx.code} = {p.fx.rate} {currency}
                            </span>
                          )}
                        </span>
                        {journal.length > 1 && (
                          <span style={{ fontFamily: 'var(--font-serif)', fontSize: 15, color: 'var(--color-indigo)' }}>
                            {fmtMoney(p.amountXof, currency)}
                          </span>
                        )}
                      </div>
                    ))}
                    {invoiceResteXof(active) > 0 && (
                      <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11.5, color: 'var(--copper-700)', marginTop: 6 }}>
                        Reste dû · {fmtMoney(invoiceResteXof(active), currency)}
                        {/* L'ÉCHÉANCE SUR LE PAPIER (F10) : une facture qui doit dit avant quand. */}
                        {active.kind === 'facture' && active.status !== 'brouillon' && ` · à régler avant le ${fmtDateFr(echeanceDeLaFacture(active))}`}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="trv-doc__foot">
                <div className="trv-doc__fon"><TexteFon texte={DEVISE_COMPLETE} penche /></div>
                {/* LA LIGNE LÉGALE VIENT DES PARAMÈTRES (13 août). Un RCCM codé
                    en dur ici contredisait celui de l'identité — deux numéros
                    pour une seule maison, et c'est la pièce OFFICIELLE. */}
                {/* 10 octobre 2026 : la raison DU JOUR DE LA PIÈCE. Une facture
                    d'avant la bascule se relit avec ACIA 1, comme remise. */}
                <div className="trv-doc__legal">{maisonRaisonAu(active.date)} · {branch.city} · merci de cultiver votre couronne avec nous.</div>
              </div>
            </div>
          </div>
  ) : null);

  /* ══ FACTURES ET DEVIS SIMPLIFIÉS — 2 décembre 2026 ═══════════════════════
     « Construis » (Yéman), sur la maquette du 1er décembre (FtT3eSDP…) : le
     plan des Achats, du Stock et de la Caisse. Trois chiffres, une ligne par
     pièce avec son état en mots et UN bouton, une facture en quatre blocs
     (Ce qu'elle a pris, Le règlement, Elle la reçoit, Son compte), le papier
     d'un toucher, le rare dans « Plus ». Les règles d'argent ne bougent pas :
     les juges sont ceux d'avant, lus par `factures-de-la-maison-pur`. */
  const navigate = useNavigate();
  const envoiDeLaPiece = useEnvoiDeLaPiece();
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const aujourdhui = jourLocalIso();
  const facturesDeLaBranche = useMemo(() => branchDocs.filter((d) => d.kind === 'facture'), [branchDocs]);
  const devisDeLaBranche = useMemo(() => branchDocs.filter((d) => d.kind === 'devis'), [branchDocs]);
  const chiffres = useMemo(() => chiffresDesFactures(facturesDeLaBranche, aujourdhui), [facturesDeLaBranche, aujourdhui]);
  const pluriel = (n: number, un: string, plusieurs?: string) => `${n} ${n > 1 ? (plusieurs ?? `${un}s`) : un}`;
  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  /** Le nom de la cliente, jamais « Walk-in » (choix « mots »). */
  const nomDe = (d: Invoice) => nomDePassage(clientNameOf(d)) ?? CLIENTE_DE_PASSAGE;
  /** Une cliente, un numéro, un téléphone : sans casse ni accent. */
  const trouve = (d: Invoice) => {
    const needle = fold(q);
    if (!needle) return true;
    const c = clients.find((x) => x.id === d.clientId);
    return [d.number, c?.name, d.clientName, c?.phone].some((v) => fold(v).includes(needle));
  };
  const etatDeF = (d: Invoice) => etatDeLaFacture(d, argent);
  const etatDeD = (d: Invoice): EtatDeLaPiece<RangDuDevis> => {
    const due = relanceDuDevisDue(d, Date.now());
    const seance = seanceDuDevis(d, appointments);
    return etatDuDevis(d, {
      seanceAPoser: seanceAPlanifier(d, appointments),
      ...(due ? { relanceDepuis: frJourAn(jourDeLInstant(due.depuis)) } : {}),
      ...(seance ? { seanceDite: `${frShortAn(seance.date)}${seance.time ? ` à ${seance.time}` : ''}` } : {}),
    });
  };
  const chiffresDevis = chiffresDesDevis(devisDeLaBranche.map((d) => ({ d, e: etatDeD(d) })));

  /* Ouvrir une pièce, revenir à la liste. Le message de la pièce d'avant ne
     la suit plus (choix « défauts ») : il s'efface à chaque pièce ouverte. */
  /* `encaisser` (une ligne « À régler ») : l'encart ne s'ouvre plus d'ici
     (V4, 10 décembre 2026) ; la pièce s'ouvre, « Encaisser le reste » y mène
     à la vente de la Caisse. Le drapeau reste pour les appelants. */
  const ouvreLaPiece = (d: Invoice, encaisser = false) => {
    setWaHint(null);
    setEditing(null);
    setVoirLaVersionPartie(false);
    setSelectedId(d.id);
  };
  const revenir = () => {
    setWaHint(null);
    setEditing(null);
    setSelectedId(null);
    const reste = adresseVivante();
    if (reste.has('id') || reste.has('modifier')) {
      reste.delete('id'); reste.delete('modifier');
      setParams(reste, { replace: true });
    }
  };
  const leverLeFiltre = () => { const reste = adresseVivante(); reste.delete('filtre'); setParams(reste, { replace: true }); };

  /* ══ « ENCAISSER LE RESTE » OUVRE LA VENTE DE LA CAISSE — 10 décembre 2026 ══
     (les Portes du paiement, V4, M09, écran E). Du 2 au 10 décembre, le bouton
     ouvrait ici un encart (le moyen, la caisse, la trace, le montant reçu) qui
     écrivait par soldeDeLaPiece ou encaisseUnePartie : un second comptoir, à
     côté de la vente. Il ouvre désormais LA vente de la Caisse sur cette pièce
     (/caisse?facture=<id>), verrouillée sur une ligne « Reste de la facture »,
     avec le bloc « Le paiement » entier (parts, avoir, chèque, carte, « Elle
     l a déjà envoyé », une partie du reste) ; c est la vente qui écrit le
     versement sur la pièce (verseSurLaPiece), et « Retour à la facture »
     ramène ici. « Solder · rien à encaisser » (une pièce à zéro) reste tel quel. */
  const ouvreLEncaissement = (d: Invoice) => navigate(VERS.encaisserLaPiece(d.id), { state: { retour: `/factures?id=${d.id}` } });

  /* ══ LES PAIEMENTS SIGNALÉS (F05) ═════════════════════════════════════════
     Signalé : « elle dit avoir envoyé », par la Maison ici, ou par elle
     depuis sa page. Confirmé : le versement s'écrit au jour où l'argent est
     entré, dans la caisse de son moyen ; refusé : rien ne bouge, le motif
     reste. Le solde, le statut et « Aujourd'hui » suivent la confirmation. */
  const confirmeUnSignale = (d: Invoice, signaleId: string) => {
    const s = signalesEnAttente(d).find((x) => x.id === signaleId);
    if (!s) return;
    const proposee = caisseProposee({ methode: s.method, aujourdhui: jourLocalIso(), boxes: caissesPourLaDate(boxesBranche, jourLocalIso()), toutes: boxesBranche, branchId: branch.id });
    if (proposee.aCreer) setCaisses((prev) => poseLaCaisse(prev, proposee.aCreer!));
    const patch = confirmeLeSignale(d, signaleId, { versementId: `ip-${uid()}`, le: new Date().toISOString(), par: quiEncaisse() || monNomFil, caisse: proposee.caisse || undefined, time: new Date().toTimeString().slice(0, 5) });
    if (!patch) { toast('Ce paiement ne s’attend plus, ou la facture n’a plus de reste.'); return; }
    patchSelected(patch);
    const resteApres = Math.max(0, invoiceResteXof(d) - Math.min(s.amountXof, invoiceResteXof(d)));
    setWaHint(`Confirmé : ${argent(s.amountXof)} par ${s.method}, compté au ${frJourAn(s.date)}${proposee.caisse ? `, caisse ${proposee.caisse}` : ''}.${resteApres > 0 ? ` Reste ${argent(resteApres)}.` : ' La facture est soldée.'}`);
    if (resteApres <= 0) void envoiDeLaPiece.apresReglement(d.id, s.amountXof, jourLocalIso(), jourDuPassage(d));
  };
  const refuseUnSignale = async (d: Invoice, signaleId: string) => {
    const raison = await demandeUnTexte({
      quoi: 'Paiement signalé',
      titre: 'Rien reçu ?',
      dit: 'Le paiement signalé est refusé : la facture garde son reste, et la cliente est prévenue par son lien pour régler.',
      etiquette: 'Le motif, si vous voulez le noter (facultatif)',
      gabarit: 'Aucune entrée MTN à cette référence',
      accepter: 'Rien reçu',
      refuser: 'Garder le paiement à vérifier',
      facultatif: true,
    });
    if (raison === null) return;
    const patch = refuseLeSignale(d, signaleId, { le: new Date().toISOString(), par: monNomFil, raison });
    if (!patch) return;
    patchSelected(patch);
    setWaHint('Refusé : la facture garde son reste. Le lien pour régler la prévient.');
  };
  const signaleUnPaiementIci = (d: Invoice) => {
    if (!signalement) return;
    const montant = Math.round(Number(signalement.montant.replace(/[^\d]/g, '')) || 0);
    if (!(montant > 0)) { toast('Le montant signalé manque.'); return; }
    const patch = signaleUnPaiement(d, { id: `sg-${uid()}`, date: signalement.jour || jourLocalIso(), amountXof: montant, method: signalement.moyen, reference: signalement.reference, signaleLe: new Date().toISOString(), signalePar: monNomFil });
    if (!patch) return;
    patchSelected(patch);
    setSignalement(null);
    setWaHint(`Signalé : ${argent(Math.min(montant, invoiceResteXof(d)))} par ${signalement.moyen}, à vérifier. Le reste ne bouge qu’à la confirmation.`);
  };
  /* ══ UN SEUL LIEN POUR RÉGLER — 2 décembre 2026 (choix « lien ») ═════════
     Cinq boutons pour le même geste deviennent un. Il pose ce que la Maison
     posait déjà : la page « Régler » de sa séance quand la facture tient à son
     rendez-vous (KkiaPay, MTN, Moov, Celtiis, carte : la pièce se solde
     seule), sinon la page Mobile Money au montant exact. Le lien de FedaPay
     reste sous « Plus » (D3 des portes du paiement, en attente). Ce que le lien
     porte changera dans « Les portes du paiement » (P4), pas ici. */
  /* TOUTE PIÈCE A SON LIEN (17 décembre 2026, les Portes du paiement, vague E,
     L03) : le lien se demande au serveur (`demandeLeLienDUnePiece`, seul à
     tirer un jeton), avec ou sans rendez-vous ; la seule facture ouverte d'un
     rendez-vous garde celui du rendez-vous. Sans réponse, le repli d'avant :
     le jeton du rendez-vous posé au poste quand elle en est la seule facture
     ouverte (critique #10) ; sinon la page Mobile Money.
     LA CONTRE-RELECTURE DU 18 DÉCEMBRE : Tap & Go se note sur le lien comme
     à l'envoi de la facture (m3, `tapgoDuLien`) ; le message dit le reste
     que le serveur a relu (m5) ; la pièce d'un contrat (« formule », G1) ou
     d'une branche hors XOF (« devise », m9) n'a pas de lien « Régler » :
     la page Mobile Money, le chemin d'hier. Le repli du poste fait la même
     vérification du contrat (le magasin des abonnées). */
  const lienPourRegler = (selected: Invoice): (() => void) | null => {
    const reste = invoiceResteXof(selected);
    const tel = clientOf(selected)?.phone?.replace(/\D/g, '') ?? '';
    if (!tel || !(reste > 0)) return null;
    const parLaPiece = saitReglerLaPiece(versionDeRegler);
    const parLeRdv = !!selected.apptId && saitRegler(versionDeRegler)
      && appointmentsStore.get().some((a) => a.id === selected.apptId);
    const lienMomo = lienPaiementMomo(reste);
    if (!parLaPiece && !parLeRdv && !lienMomo) return null;
    /* La page d'une facture seule (porte « piece ») n'a ni MTN direct ni FedaPay : KkiaPay prend Mobile Money et carte. */
    const motPour = (l: string, genre: 'rdv' | 'piece' | 'momo', resteDit: number) => signeLeMessage(`${maisonNom()}\n` + (genre !== 'momo'
      ? `Bonjour ${appelOf(selected)}, pour régler ${fmtMoney(resteDit, currency)} depuis votre téléphone (${genre === 'rdv' ? 'MTN, Moov, Celtiis ou carte' : 'Mobile Money ou carte'}), touchez « Régler » sur cette page :\n${l}`
      : `Bonjour ${appelOf(selected)}, pour régler ${fmtMoney(resteDit, currency)} par Mobile Money, ouvrez cette page : le code à composer s'y affiche, montant compris.\n${l}`));
    /* Le jeton se pose AU TOUCHER, jamais à l'affichage : ouvrir une facture n'écrit rien. */
    const lienAuToucher = async (): Promise<{ l: string; genre: 'rdv' | 'piece' | 'momo'; resteDit: number } | { dejaDit: string } | null> => {
      /* Le même Tap & Go que l'envoi de la facture : le reste, frais ajoutés (m3). */
      const reglages = settingsStore.get().mndPay;
      const tg = paiementTapGoDeLaPiece(reste, reglages, dossierDuTrone());
      const tapgoDuLien = tg ? { resteXof: reste, parametre: parametreTapGo(tg.totalXof, reglages), totalXof: tg.totalXof } : undefined;
      let horsDuLien = false;
      if (parLaPiece) {
        const s = await demandeLeLienDUnePiece(selected.id, tapgoDuLien ?? null);
        if (s && s.etat === 'a-regler') return { l: adresseDuLien(s.jeton), genre: s.genre, resteDit: s.resteXof ?? reste };
        /* Le serveur la voit soldée ou annulée : ce poste est en retard, aucun lien ne part. */
        if (s && s.etat === 'reglee') return { dejaDit: 'Cette facture est déjà réglée au serveur : aucun lien n’est parti.' };
        if (s && s.etat === 'annulee') return { dejaDit: 'Cette facture est annulée au serveur : aucun lien n’est parti.' };
        horsDuLien = !!s && (s.etat === 'formule' || s.etat === 'devise');
      }
      if (parLeRdv && !horsDuLien) {
        const rdv = appointmentsStore.get().find((a) => a.id === selected.apptId) ?? null;
        const choix = leLienDUnePiece({
          piece: selected, piecesDuRdv: invoicesStore.get().filter((i) => i.apptId === selected.apptId), rdv,
          contrat: estUnePieceDeContrat(selected, subscribersStore.get()),
        });
        const j = choix.genre === 'rdv' ? poseLeLienDeReglement(choix.rdvId, tapgoDuLien) : null;
        if (j) return { l: adresseDuLien(j), genre: 'rdv', resteDit: reste };
      }
      return lienMomo ? { l: lienMomo, genre: 'momo', resteDit: reste } : null;
    };
    return () => {
      void (async () => {
        const x = await lienAuToucher();
        if (!x) { toast('Le lien n’a pas pu se poser : réessayez dans un instant.'); return; }
        if ('dejaDit' in x) { toast(x.dejaDit); return; }
        window.location.hash = `#${cheminDeLaConversation(tel, motPour(x.l, x.genre, x.resteDit)) ?? '/conversations'}`;
      })();
    };
  };

  /* ══ ELLE LA REÇOIT — 2 décembre 2026 (choix « whatsapp ») ═══════════════
     Le même envoi que le reste du Trône : le PDF part JOINT, une pièce, un
     message, et la facture garde la date de son envoi. Une facture qui doit
     encore part avec son bouton « Régler » (`facture_du_rituel`) ; une facture
     soldée part en reçu (`recu_de_paiement`). L'ancien geste téléchargeait le
     PDF, qu'il fallait joindre à la main, et ne marquait rien. */
  const envoieLeRecuDeLaFacture = async (d: Invoice) => {
    const payeuse = clients.find((c) => c.id === d.clientId);
    const soignee = clients.find((c) => c.id === (d.forClientId ?? d.clientId));
    const dest = payeuse?.phone?.trim() ? payeuse : soignee;
    if (!dest?.phone?.trim()) { toast(`Facture ${d.number} non envoyée : pas de numéro sur sa fiche.`); return; }
    const renvoi = pieceDejaPartie(d);
    if (!renvoi && dest.sansPapiersWa === true) { toast(`Facture ${d.number} : pas de facture par WhatsApp, sa fiche le demande.`); return; }
    const decision = decisionDEnvoi({ piece: d, geste: renvoi ? 'renvoi' : 'auto', instant: new Date().toISOString() });
    if (!decision.envoie) { toast(`Facture ${d.number} ${decision.motif} : rien de plus n’est envoyé.`); return; }
    const r = await envoieLeRecu({
      client: { ...dest, branchId: dest.branchId }, pdf: buildPdfData(d),
      montant: fmtMoney(invoiceRegleXof(d), currency), jourIso: jourDuReglement(d), parQui: quiEncaisse(), cleUnique: decision.cle,
    });
    if (r.ok && !r.enAttente && !enRouteAilleurs(r)) {
      noteLaPiecePartie(d.id, { partieLe: r.quand ?? new Date().toISOString(), modele: MODELE_RECU, ...(r.deja ? { dAilleurs: true as const } : { parQui: quiEncaisse() }) });
    }
    toast(r.ok
      ? (r.enAttente ? `Facture ${d.number} gardée : elle partira sur son WhatsApp au retour du réseau.`
        : r.deja ? `Facture ${d.number} déjà partie sur son WhatsApp : rien de plus n’est envoyé.`
          : `Facture ${d.number} ${renvoi ? 'renvoyée' : 'envoyée'} sur son WhatsApp, le PDF joint.`)
      : `Facture ${d.number} non envoyée : ${r.erreur}`);
  };
  const envoieLaFacture = async (d: Invoice) => {
    if (envoiEnCours) return;
    setEnvoiEnCours(true);
    try {
      if (invoiceResteXof(d) > 0) {
        await envoiDeLaPiece.aRegler(d.id, jourDuPassage(d), { memePasse: true, renvoi: pieceDejaPartie(d) });
      } else {
        await envoieLeRecuDeLaFacture(d);
      }
      /* Un brouillon parti n'est plus un brouillon. */
      const apres = invoicesStore.get().find((i) => i.id === d.id);
      if (apres?.whatsapp && apres.status === 'brouillon') {
        setInvoices((prev) => prev.map((i) => (i.id === d.id ? { ...i, status: 'envoyée' } : i)));
      }
    } finally {
      setEnvoiEnCours(false);
    }
  };
  /* Imprimer montre le papier d'abord : on n'imprime que ce qui est à l'écran. */
  const imprimeLaPiece = () => {
    setVoirLePapier(true);
    window.setTimeout(printDoc, 80);
  };

  /** Ce qu'elle doit encore sur d'autres factures, la plus ancienne d'abord. */
  const autresDues = (d: Invoice): Invoice[] => {
    const tete = d.forClientId ?? d.clientId;
    if (!tete) return [];
    return facturesDeLaBranche
      .filter((x) => x.id !== d.id && (x.forClientId ?? x.clientId) === tete && etatDeF(x).rang === 'a-regler')
      .sort((a, b) => a.date.localeCompare(b.date));
  };

  /* ── LES LIGNES ─────────────────────────────────────────────────────── */
  const ligneDeFacture = (d: Invoice) => {
    const e = etatDeF(d);
    const fx = d.fx ? `${d.fx.amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${d.fx.code}` : '';
    return (
      <div key={d.id} className="trv-stk-ligne trv-fac-ligne">
        <span className="trv-fac-jour">{frJourAn(d.date)}</span>
        <div style={{ minWidth: 0 }}>
          <div className="trv-stk-nom">{nomDe(d)}</div>
          <div className="trv-stk-sous">{[quoiDeLaPiece(d.lines, enClairDeLaLigne), d.number, d.master, fx].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="trv-ach-ligne__total">{argent(invoiceTotal(d))}</div>
        <span className={`trv-stk-etat trv-stk-etat--${e.ton}`}>{e.mot}</span>
        <div className="trv-stk-actions">
          <Button size="sm" variant={e.plein ? 'copper' : 'ghost'} onClick={() => ouvreLaPiece(d, e.rang === 'a-regler')}>{e.bouton}</Button>
        </div>
      </div>
    );
  };
  const ligneDeDevis = ({ d, e }: { d: Invoice; e: EtatDeLaPiece<RangDuDevis> }) => (
    <div key={d.id} className="trv-stk-ligne trv-fac-ligne">
      <span className="trv-fac-jour">{frJourAn(d.date)}</span>
      <div style={{ minWidth: 0 }}>
        <div className="trv-stk-nom">{nomDe(d)}</div>
        <div className="trv-stk-sous">{[quoiDeLaPiece(d.lines, enClairDeLaLigne), d.number].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="trv-ach-ligne__total">{argent(invoiceTotal(d))}</div>
      <span className={`trv-stk-etat trv-stk-etat--${e.ton}`}>{e.mot}</span>
      <div className="trv-stk-actions">
        <PastilleDeLaRemise d={d} porte={remise} />
        <Button size="sm" variant={e.plein ? 'copper' : 'ghost'} onClick={() => ouvreLaPiece(d)}>{e.bouton}</Button>
      </div>
    </div>
  );
  const groupe = <T,>(titre: string, items: readonly T[], vide: string, ligne: (x: T) => ReactNode, max = 60) => (
    <div className="trv-stk-groupe">
      <div className="trv-stk-groupe__t"><h4>{titre}</h4>{items.length > 0 && <span className="trv-stk-sous">{items.length}</span>}</div>
      <div className="trv-ach-liste" style={{ borderTop: 0 }}>
        {items.length === 0 && vide && <p className="trv-ach-vide">{q.trim() ? 'Aucune pièce à ce nom, ce numéro ou ce téléphone ici.' : vide}</p>}
        {items.slice(0, max).map(ligne)}
        {items.length > max && <p className="trv-ach-vide">Et {items.length - max} de plus : la recherche les retrouve.</p>}
      </div>
    </div>
  );
  const laRecherche = (
    <Input
      type="search"
      value={q}
      onChange={(e) => setQ(e.target.value)}
      placeholder="Une cliente, un numéro, un téléphone"
      aria-label="Chercher une pièce par cliente, numéro ou téléphone"
      autoComplete="off"
    />
  );

  /* ══ LA PÉRIODE, SES TROIS CHIFFRES, LES QUATRE ONGLETS (F01, F02, F04) ══ */
  const periode = periodeDeLaCle(periodeCle, aujourdhui);
  const chiffresPeriode = useMemo(() => chiffresDeLaPeriode(facturesDeLaBranche, periode, aujourdhui), [facturesDeLaBranche, periode, aujourdhui]);
  /** Les juges des devis, ceux de `devis-lisible-pur`, lus tels quels par « À traiter ». */
  const jugesDesDevis = {
    relanceDue: (d: Invoice) => { const due = relanceDuDevisDue(d, Date.now()); return due ? { depuis: jourDeLInstant(due.depuis) } : null; },
    seanceAPoser: (d: Invoice) => seanceAPlanifier(d, appointments),
    jourDeLaVisio: (d: Invoice) => d.lines.find((l) => l.evaluation?.sorte === 'visio')?.evaluation?.jour,
  };
  const lignesATraiter = useMemo(
    () => aTraiter(branchDocs, aujourdhui, jugesDesDevis, argent, frJourAn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [branchDocs, aujourdhui, appointments],
  );
  const nbAVerifier = facturesDeLaBranche.reduce((s, d) => s + signalesEnAttente(d).length, 0);
  /** Un chiffre touché ouvre sa liste ; touché de nouveau, il la referme. */
  const toucheLeChiffre = (i: 'facture' | 'encaisse' | 'reste') => {
    if (indicateur === i) { setIndicateur(null); return; }
    setIndicateur(i);
    setOnglet(i === 'encaisse' ? 'paiements' : 'factures');
    setTri('tous');
    setVue('liste');
  };
  /* LA PÉRIODE, « CRÉER » ET « PLUS » DANS L'EN-TÊTE (25 décembre 2026, « beau
     à regarder, agréable à naviguer ») : à côté du titre, comme le Calendrier,
     au lieu d'une rangée de plus au-dessus des chiffres. « Créer » se tient en
     retrait : le cuivre du bandeau porte déjà son « + Créer ». */
  const actionsDeLaTete = (
    <>
      <Select aria-label="La période" value={periode.cle} onChange={(e) => { setPeriodeCle(e.target.value); }} style={{ fontSize: 13 }}>
        {[...periodesOffertes(aujourdhui), ...(periodesOffertes(aujourdhui).some((p) => p.cle === periode.cle) ? [] : [periode])].map((p) => (
          <option key={p.cle} value={p.cle}>{p.nom}</option>
        ))}
      </Select>
      {/* « CRÉER » (F13) : un devis, ou une facture hors caisse. */}
      <div className="trv-facn-creer">
        <Button variant="ghost" size="sm" aria-expanded={creerOuvert} onClick={() => setCreerOuvert((o) => !o)}>+ Créer</Button>
        {creerOuvert && (
          <div className="trv-facn-creer__liste" role="menu">
            <button type="button" role="menuitem" onClick={() => { setCreerOuvert(false); openNew('devis'); }}>Nouveau devis</button>
            <button type="button" role="menuitem" onClick={() => { setCreerOuvert(false); openNew('facture'); }}>Facture hors caisse</button>
          </div>
        )}
      </div>
      <button type="button" className="trv-ach-lien" onClick={() => setVue('plus')}>Plus</button>
    </>
  );
  const laTeteDeLaFacturation = () => (
    <div className="trv-facn-tete">
      <div className="trv-facn-trio">
        <button type="button" className="trv-facn-indic" aria-pressed={indicateur === 'facture'} onClick={() => toucheLeChiffre('facture')}>
          <span className="trv-ach-tuile__nom">Facturé sur la période</span>
          <span className="trv-ach-tuile__chiffre">{argent(chiffresPeriode.factureXof)}</span>
          <span className="trv-ach-tuile__dit">{chiffresPeriode.pieces ? `${pluriel(chiffresPeriode.pieces, 'facture émise', 'factures émises')}, à la date d’émission` : 'Aucune facture émise.'}</span>
        </button>
        <button type="button" className="trv-facn-indic" aria-pressed={indicateur === 'encaisse'} onClick={() => toucheLeChiffre('encaisse')}>
          <span className="trv-ach-tuile__nom">Encaissé sur la période</span>
          <span className="trv-ach-tuile__chiffre">{argent(chiffresPeriode.encaisseXof)}</span>
          <span className="trv-ach-tuile__dit">{chiffresPeriode.versements ? `${pluriel(chiffresPeriode.versements, 'versement')}, au jour de chacun` : 'Rien d’encaissé.'}</span>
        </button>
        <button type="button" className={`trv-facn-indic${chiffresPeriode.retardXof ? ' trv-stk-tuile--alerte' : ''}`} aria-pressed={indicateur === 'reste'} onClick={() => toucheLeChiffre('reste')}>
          <span className="trv-ach-tuile__nom">Reste dû en fin de période</span>
          <span className="trv-ach-tuile__chiffre">{argent(chiffresPeriode.resteXof)}</span>
          <span className={`trv-ach-tuile__dit${chiffresPeriode.retardXof ? ' trv-facn-retard' : ''}`}>{chiffresPeriode.retardXof ? `dont ${argent(chiffresPeriode.retardXof)} en retard` : chiffresPeriode.ouvertes ? 'rien en retard' : 'Tout est réglé.'}</span>
        </button>
      </div>
      {/* Les onglets et la recherche partagent la même barre (25 décembre 2026). */}
      <div className="trv-facn-barre">
      <div className="trv-tabs" role="tablist" aria-label="Facturation">
        {([['a-traiter', 'À traiter', lignesATraiter.length], ['devis', 'Devis', 0], ['factures', 'Factures', 0], ['paiements', 'Paiements', nbAVerifier]] as const).map(([k, nom, n]) => (
          <button key={k} role="tab" aria-selected={onglet === k} className={`trv-tab ${onglet === k ? 'is-active' : ''}`} onClick={() => changeOnglet(k)}>
            {nom}{n > 0 && <span className="trv-tab__n"> {n}</span>}
          </button>
        ))}
      </div>
      <div className="trv-ach-rang trv-facn-filtres">
        {laRecherche}
        {onglet === 'factures' && (
          <Select aria-label="Le statut" value={tri} onChange={(e) => setTri(e.target.value as typeof tri)} style={{ fontSize: 13 }}>
            <option value="tous">Tous les statuts</option>
            <option value="a-regler">À régler</option>
            <option value="a-verifier">À vérifier</option>
            <option value="reglees">Réglées</option>
            <option value="brouillons">Brouillons</option>
          </Select>
        )}
        {(onglet === 'factures' || onglet === 'paiements') && (
          <Select aria-label="Le moyen de paiement" value={moyenFiltre} onChange={(e) => setMoyenFiltre(e.target.value)} style={{ fontSize: 13 }}>
            <option value="tous">Tous les moyens</option>
            {avecLesMoyensDeLaMaison(methods).map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        )}
      </div>
      </div>
    </div>
  );

  /* ══ À TRAITER (F01) : une ligne, un verbe, une échéance ═════════════════ */
  const ligneATraiter = (l: LigneATraiter) => {
    const d = l.piece;
    const e = d.kind === 'devis' ? etatDeD(d) : etatDeF(d);
    const ech = echeanceDite(l.echeance, aujourdhui, frJourAn);
    return (
      <div key={l.cle} className="trv-stk-ligne trv-fac-ligne">
        <span className={`trv-fac-jour${ech.retard ? ' trv-facn-retard' : ''}`}>{ech.mot}</span>
        <div style={{ minWidth: 0 }}>
          <div className="trv-stk-nom">{nomDe(d)}</div>
          <div className="trv-stk-sous">{l.quoi}</div>
        </div>
        <div className="trv-ach-ligne__total">{argent(invoiceTotal(d))}</div>
        <span className={`trv-stk-etat trv-stk-etat--${e.ton}`}>{e.mot}</span>
        <div className="trv-stk-actions">
          <Button size="sm" variant="copper" onClick={() => ouvreLaPiece(d, l.sorte === 'echue')}>{l.verbe}</Button>
        </div>
      </div>
    );
  };
  const accueilATraiter = () => {
    const lignes = lignesATraiter.filter((l) => trouve(l.piece));
    const g = groupesATraiter(lignes, aujourdhui);
    return (
      <div className="trv-ach">
        <p className="trv-stk-sous">Classé par échéance, toutes périodes confondues. {lignes.length ? `${pluriel(lignes.length, 'chose')} à traiter.` : 'Rien à traiter.'}</p>
        {g.retard.length > 0 && groupe('En retard', g.retard, '', ligneATraiter)}
        {g.jour.length > 0 && groupe('Aujourd’hui', g.jour, '', ligneATraiter)}
        {g.ensuite.length > 0 && groupe('Ensuite', g.ensuite, '', ligneATraiter)}
        {lignes.length === 0 && <p className="trv-ach-vide">{q.trim() ? 'Rien à traiter à ce nom, ce numéro ou ce téléphone.' : 'Rien n’attend. Les devis et les factures sont dans leurs onglets.'}</p>}
      </div>
    );
  };

  /* ══ PAIEMENTS (F04) : chaque versement, un par ligne ════════════════════ */
  const accueilDesPaiements = () => {
    const vs = versementsDeLaPeriode(facturesDeLaBranche.filter(trouve), periode).filter((v) => moyenFiltre === 'tous' || v.method === moyenFiltre);
    const confirmes = vs.filter((v) => v.etat === 'confirme');
    const somme = confirmes.reduce((s, v) => s + v.amountXof, 0);
    return (
      <div className="trv-ach">
        <p className="trv-stk-sous">{periode.nom} : {pluriel(confirmes.length, 'versement confirmé', 'versements confirmés')}, {argent(somme)}, comptés au jour où l’argent est entré.</p>
        <div className="trv-ach-liste" style={{ borderTop: 0 }}>
          {vs.length === 0 && <p className="trv-ach-vide">Aucun versement ici.</p>}
          {vs.map((v) => {
            const d = facturesDeLaBranche.find((x) => x.id === v.pieceId);
            if (!d) return null;
            const ton = v.etat === 'confirme' ? 'assez' : v.etat === 'refuse' ? 'rupture' : 'bientot';
            return (
              <div key={v.cle} className="trv-stk-ligne trv-fac-ligne">
                <span className="trv-fac-jour">{frJourAn(v.date)}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="trv-stk-nom">{nomDe(d)}</div>
                  <div className="trv-stk-sous">{[v.method, v.reference ? `réf. ${v.reference}` : 'sans référence', v.caisse, `facture ${v.numero}`, v.par ? `par ${v.par}` : ''].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="trv-ach-ligne__total">{argent(v.amountXof)}</div>
                <span className={`trv-stk-etat trv-stk-etat--${ton}`}>{v.etat === 'confirme' ? 'Confirmé' : v.etat === 'refuse' ? 'Refusé' : 'À vérifier'}</span>
                <div className="trv-stk-actions">
                  <Button size="sm" variant={v.etat === 'a-verifier' ? 'copper' : 'ghost'} onClick={() => ouvreLaPiece(d)}>{v.etat === 'a-verifier' ? 'Vérifier le versement' : 'Voir la pièce'}</Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  /* ══ L'ACCUEIL DES FACTURES ══════════════════════════════════════════════
     Les chiffres sont au-dessus (la tête commune) ; ici les listes. Un
     chiffre touché montre SA liste : les factures émises sur la période, ou
     celles qui gardaient un reste à sa fin. */
  const accueilDesFactures = () => {
    const base = facturesDeLaBranche.filter(trouve)
      .filter((d) => moyenFiltre === 'tous' || invoiceReglements(d).some((v) => v.method === moyenFiltre))
      .filter((d) => {
        const e = etatDeF(d);
        switch (tri) {
          case 'a-regler': return e.rang === 'a-regler';
          case 'a-verifier': return signalesEnAttente(d).length > 0;
          case 'reglees': return e.rang === 'reglee';
          case 'brouillons': return e.rang === 'a-finir';
          default: return true;
        }
      });
    if (indicateur === 'facture') {
      const l = base.filter((d) => d.status !== 'brouillon' && invoiceTotal(d) > 0 && dansLaPeriode(d.date, periode)).sort((a, b) => b.date.localeCompare(a.date));
      return (
        <div className="trv-ach">
          <p className="trv-stk-sous">Facturé sur {periode.nom} : {pluriel(l.length, 'facture émise', 'factures émises')}, {argent(l.reduce((s, d) => s + invoiceTotal(d), 0))}.</p>
          {groupe('Émises sur la période, la plus récente d’abord', l, 'Aucune facture émise sur cette période.', ligneDeFacture)}
        </div>
      );
    }
    if (indicateur === 'reste') {
      const l = base.filter((d) => d.status !== 'brouillon' && d.date.slice(0, 10) <= periode.a && resteAuJour(d, periode.a) > 0).sort((a, b) => a.date.localeCompare(b.date));
      return (
        <div className="trv-ach">
          <p className="trv-stk-sous">Reste dû à la fin de {periode.nom} : {pluriel(l.length, 'facture')}, {argent(l.reduce((s, d) => s + resteAuJour(d, periode.a), 0))}, telles qu’elles étaient ce jour-là.</p>
          {groupe('Avec un reste à la fin de la période, la plus ancienne d’abord', l, 'Rien ne restait dû à la fin de cette période.', ligneDeFacture)}
        </div>
      );
    }
    const tout = !!q.trim() || tri !== 'tous' || moyenFiltre !== 'tous';
    const groupes = groupesDesFactures(base, aujourdhui, { tout });
    const aRegler = idsARegler ? groupes.aRegler.filter((d) => idsARegler.has(d.id)) : groupes.aRegler;
    return (
      <div className="trv-ach">
        {idsARegler && (
          <div className="trv-stk-rayons">
            <span className="trv-stk-sous">{filtre === 'reste' ? 'Seulement les factures qui gardent un reste.' : 'Seulement les factures à régler du tableau de bord.'}</span>
            <button type="button" className="trv-ach-lien" onClick={leverLeFiltre}>Tout voir</button>
          </div>
        )}
        {groupe('À régler, la plus ancienne d’abord', aRegler, 'Aucune facture n’attend de règlement.', ligneDeFacture)}
        {!idsARegler && groupes.aFinir.length > 0 && groupe('À finir', groupes.aFinir, '', ligneDeFacture)}
        {!idsARegler && groupe(tout ? 'Réglées' : 'Réglées ces derniers jours', groupes.reglees,
          tout ? '' : 'Rien de réglé ces sept derniers jours.', ligneDeFacture, tout ? 60 : 40)}
        {!idsARegler && !tout && groupes.autresReglees > 0 && (
          <p className="trv-ach-vide">
            Et {pluriel(groupes.autresReglees, 'autre facture réglée', 'autres factures réglées')} en trente jours : la recherche les retrouve, « Plus » ouvre les mois d’avant.
          </p>
        )}
      </div>
    );
  };

  /* ══ L'ACCUEIL DES DEVIS (choix « devis ») ════════════════════════════════
     Le devis lui-même reste celui de « La prochaine action » : ici, la page
     autour. L'assistant des devis s'ouvre sur « Décrire la situation ». */
  const accueilDesDevis = () => {
    const vus = devisDeLaBranche.filter(trouve).map((d) => ({ d, e: etatDeD(d) }));
    const par = (r: RangDuDevis) => vus.filter((x) => x.e.rang === r);
    const plusAncien = (a: { d: Invoice }, b: { d: Invoice }) => a.d.date.localeCompare(b.d.date);
    const plusRecent = (a: { d: Invoice }, b: { d: Invoice }) => b.d.date.localeCompare(a.d.date);
    const commandes = par('boutique').sort(plusRecent);
    return (
      <div className="trv-ach">
        <div className="trv-ach-rang">
          <Button variant="ghost" size="sm" aria-expanded={assistantOuvert} onClick={() => setAssistantOuvert((o) => !o)}>Décrire la situation</Button>
        </div>
        {/* Une branche, un assistant : changer de branche repart d'une page blanche. */}
        {assistantOuvert && <AssistantDuDevis key={branch.id} onOuvrir={ouvrirLeBrouillonDuDevis} />}
        <div className="trv-ach-tuiles">
          <div className={`trv-ach-tuile${chiffresDevis.aFinir ? ' trv-stk-tuile--alerte' : ''}`}>
            <span className="trv-ach-tuile__nom">À finir</span>
            <span className="trv-ach-tuile__chiffre">{chiffresDevis.aFinir}</span>
            <span className="trv-ach-tuile__dit">{chiffresDevis.aFinir ? `${pluriel(chiffresDevis.aFinir, 'devis', 'devis')} à relire et envoyer` : 'Aucun brouillon.'}</span>
          </div>
          <div className="trv-ach-tuile">
            <span className="trv-ach-tuile__nom">Sans réponse</span>
            <span className="trv-ach-tuile__chiffre">{chiffresDevis.sansReponse}</span>
            <span className="trv-ach-tuile__dit">{chiffresDevis.sansReponse ? 'la relance se propose après trois jours' : 'Toutes ont répondu.'}</span>
          </div>
          <div className={`trv-ach-tuile${chiffresDevis.aPlanifier ? ' trv-stk-tuile--alerte' : ''}`}>
            <span className="trv-ach-tuile__nom">À planifier</span>
            <span className="trv-ach-tuile__chiffre">{chiffresDevis.aPlanifier}</span>
            <span className="trv-ach-tuile__dit">{chiffresDevis.aPlanifier ? 'acceptés, la séance reste à poser' : 'Rien à poser.'}</span>
          </div>
        </div>
        {groupe('À faire par la Maison', par('maison').sort(plusAncien), 'Rien à faire.', ligneDeDevis)}
        {groupe('On attend sa réponse', par('elle').sort(plusAncien), 'Personne à attendre.', ligneDeDevis)}
        {groupe('Faits', par('faits').sort(plusRecent), 'Rien encore.', ligneDeDevis, 30)}
        {commandes.length > 0 && groupe('Commandes de la Boutique', commandes, '', ligneDeDevis, 30)}
      </div>
    );
  };

  /* ══ PLUS ═════════════════════════════════════════════════════════════════
     Les mois d'avant (l'encaissé compté versement par versement, choix
     « mois »), une facture à la main, et les deux outils qui réécrivent les
     pièces de toute la Maison : à la direction seule (choix « outils »). */
  const laPagePlus = () => {
    const mois = moisDesFactures(facturesDeLaBranche);
    const cle = moisVu || mois[0]?.cle || '';
    const m = mois.find((x) => x.cle === cle);
    const duMois = facturesDeLaBranche.filter((d) => moisCle(d.date) === cle);
    return (
      <div className="trv-ach">
        <div className="trv-ach-tete">
          <p className="trv-ach-bonjour">Ce qui sert moins souvent.</p>
          <button type="button" className="trv-ach-lien" onClick={() => setVue('liste')}>Revenir à la Facturation</button>
        </div>
        <section className="trv-stk-bloc">
          <span className="trv-stk-bloc__t">Pour toute l’équipe</span>
          <div className="trv-ach-plus">
            <button type="button" className="trv-ach-lien" onClick={() => openNew('facture')}>Facture hors caisse</button>
          </div>
          <p className="trv-stk-sous">Pour une vente qui ne passe pas par la Caisse.</p>
        </section>
        <div className="trv-stk-groupe">
          <div className="trv-stk-groupe__t">
            <h4>Les mois d’avant</h4>
            {mois.length > 0 && (
              <Select value={cle} onChange={(e) => setMoisVu(e.target.value)} aria-label="Le mois" style={{ fontSize: 13, maxWidth: 280 }}>
                {mois.map((x) => <option key={x.cle} value={x.cle}>{capital(moisLabel(x.cle))} · {pluriel(x.pieces, 'facture')}</option>)}
              </Select>
            )}
          </div>
          {m && (
            <p className="trv-stk-sous" style={{ margin: '10px 0 0' }}>
              {capital(moisLabel(m.cle))} : {pluriel(m.pieces, 'facture écrite', 'factures écrites')}, {argent(m.encaisseXof)} encaissés ce mois-là, versement par versement.
            </p>
          )}
          <div className="trv-ach-liste" style={{ borderTop: 0 }}>
            {duMois.length === 0 && <p className="trv-ach-vide">Aucune facture ce mois-là.</p>}
            {duMois.map(ligneDeFacture)}
          </div>
        </div>
        {estDirection && (
          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Direction seule</span>
            <div className="trv-ach-plus">
              <button type="button" className="trv-ach-lien" disabled={scanEnCours} onClick={ouvrirLaConformite}>
                {scanEnCours ? 'Lecture des rituels…' : 'Conformité au rituel'}
              </button>
              <button type="button" className="trv-ach-lien" onClick={() => setFusions(chercherLesFusions())}>Rassembler les pièces d’un rituel</button>
            </div>
            <p className="trv-stk-sous">Ces deux outils réécrivent les pièces de toute la Maison : ils montrent d’abord ce qu’ils feraient.</p>
          </section>
        )}
      </div>
    );
  };

  /* ══ UNE FACTURE, EN QUATRE BLOCS (choix « fiche ») ═══════════════════════ */
  /* `selected` : la fiche ne montre que la pièce ouverte ; `d` la nomme court. */
  const ficheDeLaFacture = (selected: Invoice) => {
    const d = selected;
    const e = etatDeF(d);
    const total = invoiceTotal(d);
    const reste = invoiceResteXof(d);
    const tete = clients.find((c) => c.id === (d.forClientId ?? d.clientId)) ?? clientOf(d);
    const vers = invoiceReglements(d).filter((p) => p.amountXof > 0);
    const lien = reste > 0 ? lienPourRegler(d) : null;
    const autres = autresDues(d);
    const autresXof = autres.reduce((s, x) => s + invoiceResteXof(x), 0);
    const auCoffrePossible = resteAMettreAuCoffre(invoiceRegleXof(d), dejaDeLaPiece(d));
    return (
      <div className="trv-ach trv-fac" ref={detailRef}>
        <div className="trv-ach-tete">
          <button type="button" className="trv-ach-lien" onClick={revenir}>Fermer</button>
        </div>
        <div className="trv-stk-fichetete">
          <div style={{ minWidth: 0 }}>
            <p className="trv-stk-fichetete__nom">
              {tete
                ? <button type="button" className="trv-fac-nom" title="Ouvrir sa fiche" onClick={() => navigate(VERS.fiche(tete.id))}>{nomDe(d)}</button>
                : nomDe(d)}
            </p>
            <p className="trv-stk-sous">
              {[d.number, `le ${frJourAn(d.date)}`, rituelLie ? `son rituel du ${frJourAn(rituelLie.date)} à ${rituelLie.time}` : '', d.master ? `avec ${d.master}` : ''].filter(Boolean).join(' · ')}
            </p>
            <span className={`trv-stk-etat trv-stk-etat--${e.ton}`} style={{ marginTop: 8 }}>{e.mot}</span>
          </div>
          <div>
            <p className="trv-stk-fichetete__n">{argent(total)}</p>
            <p className="trv-stk-sous trv-fac-droite">{reste > 0 ? `reste ${argent(reste)}` : 'tout est réglé'}</p>
          </div>
        </div>

        {/* LE RÉCAPITULATIF (F10) : « Total facturé · Acompte confirmé par … ·
            Reste à régler », et l'échéance (F03), qui se corrige ici. */}
        {d.status !== 'brouillon' && (
          <div className="trv-fac-recap">
            {recapDeLaFacture(d, frJourAn).map((r, i) => (
              <div key={i} className={`trv-fac-cle${r.sorte === 'total' ? ' trv-fac-cle--fort' : r.sorte === 'reste' ? ' trv-fac-cle--reste' : ''}`} style={r.sorte === 'signale' ? { color: '#7E5512' } : undefined}>
                <span>{r.label}</span><span>{r.sorte === 'soldee' ? '' : argent(r.xof)}</span>
              </div>
            ))}
            {reste > 0 && (() => {
              const ech = echeanceDeLaFacture(d);
              const dite = echeanceDite(ech, aujourdhui, frJourAn);
              return (
                <div className="trv-fac-cle trv-fac-echeance">
                  <span>Échéance<small className={dite.retard ? 'trv-facn-retard' : ''}>{dite.retard ? capital(dite.mot) : `à régler avant ${dite.mot === 'aujourd’hui' || dite.mot === 'demain' ? dite.mot : dite.mot}`}{!d.echeance ? ' · quatorze jours après l’émission' : ''}</small></span>
                  <span><ChampDeDate compact value={ech} onChange={(iso) => { if (iso) patchSelected({ echeance: iso }); }} style={{ padding: '4px 8px', fontSize: 12 }} aria-label="L’échéance de la facture" /></span>
                </div>
              );
            })()}
          </div>
        )}

        <div className="trv-stk-blocs trv-fac-blocs">
          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Ce qu’elle a pris</span>
            <div className="trv-fac-lignes">
              {d.lines.map((l) => {
                const ev = evaluationDite(l, argent);
                const remisee = l.discountPct > 0 || (l.discountXof ?? 0) > 0;
                return (
                  <div key={l.id} className="trv-fac-cle">
                    <span>
                      {l.qty > 1 ? `${ligneDite(l)} ×${l.qty}` : ligneDite(l)}
                      {remisee && (
                        <small>remise {[l.discountPct > 0 ? `−${l.discountPct} %` : '', (l.discountXof ?? 0) > 0 ? `−${argent(l.discountXof!)}` : ''].filter(Boolean).join(' puis ')}</small>
                      )}
                    </span>
                    <span>{ev ? (ev.tarif === 'offerte' ? 'offerte' : ev.montant) : argent(Math.round(ligneNetXof(l)))}</span>
                  </div>
                );
              })}
              {d.lines.length === 0 && <p className="trv-stk-sous">Aucune prestation.</p>}
              {totals && totals.globalDisc > 0 && (
                <div className="trv-fac-cle"><span>Remise globale · −{d.globalDiscountPct} %</span><span>− {argent(Math.round(totals.globalDisc))}</span></div>
              )}
              {(d.globalDiscountXof ?? 0) > 0 && (
                <div className="trv-fac-cle"><span>{d.discountLabel ?? 'Remise'}</span><span>− {argent(d.globalDiscountXof!)}</span></div>
              )}
              <div className="trv-fac-cle trv-fac-cle--fort"><span>Total</span><span>{argent(total)}</span></div>
              {/* L'ACOMPTE À SA MAIN (26 décembre 2026) : le taux de ce devis, quand il en porte un. */}
              {d.kind === 'devis' && tauxDAcompteDuDevis(d) != null && (
                <div className="trv-fac-cle" data-acompte-demande={tauxDAcompteDuDevis(d) ?? ''}><span>Acompte demandé · {tauxDAcompteDuDevis(d)} %</span><span>{argent(acompteDemandeDuDevis(d, (nom) => services.find((s) => s.name === nom)?.id, depositRateFor))}</span></div>
              )}
              {(d.tipXof ?? 0) > 0 && (
                <div className="trv-fac-cle"><span>Pourboire, hors total</span><span>{argent(d.tipXof!)}</span></div>
              )}
            </div>
            <div className="trv-ach-plus">
              <button type="button" className="trv-ach-lien" onClick={() => openEdit(d)}>Corriger</button>
              <button type="button" className="trv-ach-lien" onClick={() => setVoirLePapier((v) => !v)}>{voirLePapier ? 'Cacher le papier' : 'Voir le papier'}</button>
            </div>
          </section>

          <section className={`trv-stk-bloc trv-fac-reglement${reste > 0 ? ' is-du' : ''}`}>
            <span className="trv-stk-bloc__t">Le règlement</span>
            {/* LA CAISSE DE CHAQUE VERSEMENT, ICI ET PAS SUR LA PIÈCE (4 octobre 2026) :
                la Maison y lit ses tiroirs, la cliente ne les lit jamais. */}
            {vers.length === 0 ? <p className="trv-stk-sous">Aucun versement pour l’instant.</p> : (
              <div className="trv-fac-lignes trv-caisses-du-doc">
                {vers.map((p) => (
                  <div key={p.id} className="trv-fac-cle">
                    <span>
                      {p.method}
                      {!sansTiroir(p) && <> · {p.cashbox ? p.cashbox : <em className="trv-fac-manque">caisse non dite</em>}</>}
                      {' · '}le {frJourAn(p.date)}
                      {p.fx && <small>{p.fx.amount.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} {p.fx.code} reçus · 1 {p.fx.code} = {p.fx.rate} {currency}</small>}
                      {p.trace && traceDite(p.trace) && <> · {traceDite(p.trace)}</>}
                      {p.trace?.deposeLe && <> · déposé le {frJourAn(p.trace.deposeLe)}</>}
                      {p.trace?.photo?.chemin && <> · <VoirLaPhoto chemin={p.trace.photo.chemin} /></>}
                      {p.encaissePar && <small>encaissé par {p.encaissePar}</small>}
                    </span>
                    <span>{argent(p.amountXof)}</span>
                  </div>
                ))}
              </div>
            )}
            {reste > 0
              ? <div className="trv-fac-cle trv-fac-cle--reste"><span>Reste dû</span><span>{argent(reste)}</span></div>
              : <span className="trv-stk-etat trv-stk-etat--assez">{total <= 0 ? 'Soldée · rien à encaisser' : 'Soldée'}</span>}
            {/* LES PAIEMENTS SIGNALÉS (F05) : à confirmer ou à refuser, avant tout. */}
            {signalesEnAttente(d).map((s) => (
              <div key={s.id} className="trv-fac-signale">
                <div className="trv-fac-cle">
                  <span>
                    {argent(s.amountXof)} par {s.method}, signalé le {frJourAn(jourDeLInstant(s.signaleLe))}{s.signalePar ? ` par ${s.signalePar}` : ''}
                    <small>{s.reference ? `Référence ${s.reference}` : 'Sans référence : à pointer ce soir'} · compté au {frJourAn(s.date)} s’il est confirmé</small>
                  </span>
                  <span className="trv-stk-etat trv-stk-etat--bientot">À vérifier</span>
                </div>
                <div className="trv-ach-rang">
                  <Button variant="copper" size="sm" onClick={() => confirmeUnSignale(d, s.id)}>Confirmer le versement</Button>
                  <Button variant="ghost" size="sm" onClick={() => void refuseUnSignale(d, s.id)}>Rien reçu</Button>
                </div>
              </div>
            ))}
            {(d.signales ?? []).filter((s) => s.refuse).map((s) => (
              <p key={s.id} className="trv-stk-sous">{argent(s.amountXof)} par {s.method} signalé le {frJourAn(jourDeLInstant(s.signaleLe))} : rien reçu{s.refuse?.raison ? ` (${s.refuse.raison})` : ''}.</p>
            ))}
            {reste > 0 && (
              <div className="trv-ach-rang">
                <Button variant="copper" size="sm" onClick={() => ouvreLEncaissement(d)}>Encaisser le reste</Button>
                {lien && <Button variant="ghost" size="sm" onClick={lien}>Envoyer un lien pour régler</Button>}
                <button type="button" className="trv-ach-lien" aria-expanded={!!signalement} onClick={() => setSignalement((s) => (s ? null : { montant: String(reste), moyen: 'MTN MoMo', reference: '', jour: jourLocalIso() }))}>Elle dit avoir payé</button>
              </div>
            )}
            {/* SIGNALER UN PAIEMENT (F05) : il reste « à vérifier » jusqu'à la confirmation. */}
            {signalement && reste > 0 && (
              <div className="trv-ach-encart trv-fac-encart">
                <span className="trv-ach-etiquette">Elle dit avoir payé</span>
                <div className="trv-ach-rang">
                  <input className="mnd-input" inputMode="numeric" aria-label="Montant signalé" value={signalement.montant} onChange={(e) => setSignalement({ ...signalement, montant: e.target.value.replace(/[^\d]/g, '') })} style={{ width: 110, textAlign: 'right', padding: '6px 10px', fontSize: 13 }} />
                  <Select aria-label="Le moyen" value={signalement.moyen} onChange={(e) => setSignalement({ ...signalement, moyen: e.target.value })} style={{ flex: '1 1 150px', fontSize: 13 }}>
                    {avecLesMoyensDeLaMaison(methods, signalement.moyen).map((p) => <option key={p} value={p}>{p}</option>)}
                  </Select>
                  <ChampDeDate compact sens="arriere" value={signalement.jour} onChange={(iso) => setSignalement({ ...signalement, jour: iso || signalement.jour })} style={{ padding: '6px 10px', fontSize: 12 }} aria-label="Le jour où l’argent serait entré" />
                </div>
                <input className="mnd-input" aria-label="Sa référence, ou un mot" placeholder="Sa référence MTN, son numéro de virement, ou un mot" value={signalement.reference} onChange={(e) => setSignalement({ ...signalement, reference: e.target.value })} style={{ padding: '6px 10px', fontSize: 13 }} />
                <p className="trv-stk-sous">Le reste ne bouge pas tant que la Maison n’a pas confirmé. Sans référence, la ligne se pointe ce soir.</p>
                <div className="trv-ach-rang">
                  <Button variant="copper" size="sm" onClick={() => signaleUnPaiementIci(d)}>Noter, à vérifier</Button>
                  <Button variant="ghost" size="sm" onClick={() => setSignalement(null)}>Annuler</Button>
                </div>
              </div>
            )}
            {/* UNE PIÈCE À ZÉRO NE SE PAIE PAS, ELLE SE SOLDE (4 septembre 2026). */}
            {total <= 0 && d.status !== 'payée' && (
              <Button variant="copper" size="sm" onClick={() => patchSelected({ status: 'payée', payment: undefined })}>Solder · rien à encaisser</Button>
            )}
            {/* LES RELANCES (18 octobre 2026) : où elles en sont, et la pause. */}
            {reste > 0 && <BlocRelances facture={selected} qui={monNomFil} pose={patchSelected} />}
          </section>

          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Elle la reçoit</span>
            <p className="trv-fac-dit">
              {d.whatsapp
                ? `${capital(ditLaPiecePartie(d))} · ${papierDit(d.whatsapp.modele)}.`
                : d.status === 'brouillon' ? 'Pas encore envoyée : c’est un brouillon.' : 'Pas encore partie sur son WhatsApp.'}
            </p>
            <div className="trv-ach-rang">
              <Button size="sm" variant={d.status === 'brouillon' ? 'copper' : 'ghost'} disabled={envoiEnCours} onClick={() => void envoieLaFacture(d)}>
                {envoiEnCours ? 'Envoi…' : d.status === 'brouillon' ? 'Envoyer par WhatsApp' : d.whatsapp ? 'Renvoyer par WhatsApp' : 'Envoyer par WhatsApp'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void downloadPdf()}>Le PDF</Button>
              <Button size="sm" variant="ghost" onClick={imprimeLaPiece}>Imprimer</Button>
            </div>
            <p className="trv-stk-sous">Le PDF part joint au message, comme les reçus de la Caisse.</p>
          </section>

          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Son compte</span>
            {autres.length > 0
              ? <p className="trv-fac-dit">Elle doit aussi {autres.length > 1 ? `${autres.length} autres factures` : 'une autre facture'} : {argent(autresXof)}, depuis le {frJourAn(autres[0].date)}.</p>
              : <p className="trv-stk-sous">Elle ne doit rien d’autre.</p>}
            {/* LE POINT DU COMPTE (28 octobre 2026) : à partir de deux factures. */}
            <BoutonDuPoint teteId={selected.forClientId ?? selected.clientId} onOpen={setPointDe} />
            <div className="trv-ach-plus">
              {/* LE RITUEL S'OUVRE ICI, PAS DANS UN AUTRE ÉCRAN : la modale du Carnet,
                  qui réaligne les pièces liées à l'enregistrement. */}
              {rituelLie && <button type="button" className="trv-ach-lien" onClick={() => setRdvOuvertId(rituelLie.id)}>Son rendez-vous du {frJourAn(rituelLie.date)}</button>}
              {tete && <button type="button" className="trv-ach-lien" onClick={() => navigate(VERS.fiche(tete.id))}>Sa fiche</button>}
              {geoDest && (
                <a className="trv-ach-lien" href={`https://www.google.com/maps/dir/?api=1&destination=${geoDest}`} target="_blank" rel="noopener noreferrer">Itinéraire vers elle</a>
              )}
            </div>
          </section>
          {/* L'HISTORIQUE (F12) : ce qui est arrivé à la pièce, lu sur ses marques. */}
          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Historique</span>
            <div className="trv-fac-histo">
              {historiqueDeLaPiece(d, argent).map((h, i) => (
                <div key={i}><span className="trv-fac-jour">{frJourAn(jourDeLInstant(h.le))}</span><span>{h.texte}</span></div>
              ))}
            </div>
          </section>
        </div>

        {waHint && <div className="trv-pdf-hint" style={{ textAlign: 'left' }}>{waHint}</div>}
        {voirLePapier && lePapier()}

        <details className="trv-ach-encart trv-fac-plus">
          <summary>Plus</summary>
          <div className="trv-ach-plus">
            <button type="button" className="trv-ach-lien" onClick={() => { setDemandePour(d); setDemandeQui(''); setDemandeQuoi(''); }}>Demander à quelqu’un de la traiter</button>
            {auCoffrePossible > 0 && (
              <button type="button" className="trv-ach-lien" onClick={() => ouvrirLeCoffre(d)}>Mettre au coffre, {argent(auCoffrePossible)}</button>
            )}
            {peutSupprimer(d) && (
              <button type="button" className="trv-ach-lien trv-fac-danger" onClick={() => deleteDoc(d.id, `cette facture ${d.number}`)}>Supprimer</button>
            )}
          </div>
          {auCoffrePossible <= 0 && dejaDeLaPiece(d) > 0 && <p className="trv-stk-sous">L’argent de cette facture est au coffre : {argent(dejaDeLaPiece(d))}.</p>}
          {/* MND PAY (16 octobre 2026) : le lien de FedaPay, tant que « Les portes
              du paiement » n'ont pas tranché (D3). */}
          {reste > 0 && (
            <LienMndPay
              branchId={d.branchId}
              pieceId={d.id}
              pieceNumero={d.number}
              clientId={clientOf(d)?.id}
              telephone={clientOf(d)?.phone.replace(/\D/g, '') ?? ''}
              appel={appelOf(d)}
              resteXof={reste}
              currency={currency}
              apptId={selected.apptId}
            />
          )}
          {/* SA NAISSANCE ET SA VIE (13 septembre 2026) : la direction seule. */}
          <VieDeLaFacture invoice={d} />
        </details>
      </div>
    );
  };

  /* ══ UN DEVIS ═════════════════════════════════════════════════════════════
     Le devis lisible de « La prochaine action » (C12), tel quel : son papier
     sous les yeux, et autour, où il en est et la suite. */
  const ficheDuDevis = (selected: Invoice) => {
    const d = selected;
    const e = etatDeD(d);
    const total = invoiceTotal(d);
    const tete = clients.find((c) => c.id === (d.forClientId ?? d.clientId)) ?? clientOf(d);
    const due = relanceDuDevisDue(d, Date.now());
    const seance = seanceDuDevis(d, appointments);
    /* LA FACTURE QUE LA CAISSE A DÉJÀ ÉCRITE POUR SA SÉANCE (F09) : on la
       rattache au dossier en l'ouvrant d'ici, jamais une seconde pièce. */
    const factureDeLaSeance = seance ? facturesDeLaBranche.find((x) => x.apptId === seance.id || seance.invoiceId === x.id) : undefined;
    const attendSaReponse = d.status === 'envoyée' || (d.status === 'à valider' && d.aValiderPar === 'cliente');
    const versLApp = lienWaMe(clientOf(d)?.phone, messageDeLaPiece(d));
    return (
      <div className="trv-ach trv-fac" ref={detailRef}>
        <div className="trv-ach-tete">
          <button type="button" className="trv-ach-lien" onClick={revenir}>Fermer</button>
        </div>
        <div className="trv-stk-fichetete">
          <div style={{ minWidth: 0 }}>
            <p className="trv-stk-fichetete__nom">
              {tete
                ? <button type="button" className="trv-fac-nom" title="Ouvrir sa fiche" onClick={() => navigate(VERS.fiche(tete.id))}>{nomDe(d)}</button>
                : nomDe(d)}
            </p>
            <p className="trv-stk-sous">{[estUneCommande(d) ? 'Commande de la Boutique' : '', d.number, `le ${frJourAn(d.date)}`].filter(Boolean).join(' · ')}</p>
            <span className={`trv-stk-etat trv-stk-etat--${e.ton}`} style={{ marginTop: 8 }}>{e.mot}</span>
          </div>
          <div><p className="trv-stk-fichetete__n">{argent(total)}</p></div>
        </div>

        {/* LE PROJET, EN MOTS SIMPLES (F07, F10) : ce qu'elle lit en tête de son devis. */}
        {projetDit(d).length > 0 && (
          <div className="trv-fac-recap trv-fac-projet">
            <span className="trv-stk-bloc__t">Le projet</span>
            {projetDit(d).map((p) => <p key={p.titre} className="trv-fac-dit"><b>{p.titre} :</b> {p.texte}</p>)}
          </div>
        )}

        <div className="trv-stk-blocs trv-fac-blocs">
          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Où il en est</span>
            {d.envoye ? (
              <p className="trv-fac-dit">
                Parti chez elle le {frJourAn(jourDeLInstant(d.envoye.le))}{d.envoye.par ? ` par ${d.envoye.par}` : ''}, à {argent(d.envoye.totalXof)}.
                {changeDepuisLEnvoi(d) && (
                  <>
                    {' '}Modifié depuis.{' '}
                    <button type="button" className="trv-ach-lien" onClick={() => setVoirLaVersionPartie((v) => !v)}>
                      {voirLaVersionPartie ? 'Revenir au devis d’aujourd’hui' : 'Voir la version partie'}
                    </button>
                  </>
                )}
              </p>
            ) : (
              <p className="trv-stk-sous">{d.status === 'brouillon' || d.status === 'estimé' ? 'Pas encore parti chez elle.' : `${etatDit('devis', d.status)}.`}</p>
            )}
            {due && (
              <p className="trv-fac-dit">Sans réponse depuis le {frJourAn(jourDeLInstant(due.depuis))}.{due.perime ? ' Il a passé ses quinze jours : renouvelez-le avant de le renvoyer.' : ''}</p>
            )}
            {d.status === 'refusée' && <p className="trv-fac-dit">{refusDit(d)}. Un devis refusé ne se facture pas.</p>}
            {seance && <p className="trv-fac-dit">Séance posée le {frShortAn(seance.date)}{seance.time ? ` à ${seance.time}` : ''}.</p>}
            <PanneauDeLaRemise d={selected} porte={remise} estDirection={estDirection} dit={setWaHint} surRenouveler={openEdit} />
            {/* LE DEVIS LISIBLE, CE QUE L'ÉQUIPE LIT (C12) : rien de ceci n'est sur son papier. */}
            {d.lines.some((l) => l.prixConvenu || l.raison) && (
              <div className="trv-equipe">
                <span className="trv-equipe__titre">Pour l’équipe</span>
                {d.lines.filter((l) => l.prixConvenu || l.raison).map((l) => (
                  <span key={l.id} className="trv-equipe__ligne">
                    <b>{l.label}</b>
                    {l.prixConvenu && <span>{prixConvenuDit(l, argent)}</span>}
                    {l.raison && <span>L’assistant : {l.raison}</span>}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">La suite</span>
            <div className="trv-ach-rang">
              {/* La porte de la remise ferme l'envoi, l'impression et le PDF, avec sa raison. */}
              {!estUneCommande(d) && ['brouillon', 'estimé', 'à valider', 'envoyée'].includes(d.status) && (
                <Button size="sm" variant={d.status === 'brouillon' || d.status === 'estimé' ? 'copper' : 'ghost'} disabled={!!remise.fermeAuDevis(selected)} title={remise.fermeAuDevis(selected) ?? undefined} onClick={() => void sendWhatsApp('trone')}>
                  {d.envoye ? 'Renvoyer par WhatsApp' : `Envoyer à ${prenomOf(d)}`}
                </Button>
              )}
              {attendSaReponse && (
                <Button size="sm" variant={due ? 'copper' : 'ghost'} title="Son message part dans sa conversation ; le devis repart pour trois jours." onClick={() => relanceLeDevis(selected)}>Relancer</Button>
              )}
              {['estimé', 'à valider', 'envoyée'].includes(d.status) && (
                <Button size="sm" variant="ghost" disabled={!!remise.fermeALaConfirmation(d)}
                  title={remise.fermeALaConfirmation(d) ?? 'Elle a dit oui : le devis passe « accepté », la séance se planifie.'}
                  onClick={() => patchSelected({ status: 'acceptée', aValiderPar: undefined })}>
                  Elle accepte
                </Button>
              )}
              {['estimé', 'à valider', 'envoyée', 'acceptée'].includes(d.status) && (
                <Button size="sm" variant="ghost" onClick={() => void noteLeRefus(d)}>Elle refuse</Button>
              )}
              {/* « PLANIFIER LA SÉANCE » (C12) : la fenêtre du rendez-vous s'ouvre, remplie ; la Maison choisit le jour. */}
              {selected.kind === 'devis' && seanceAPlanifier(selected, appointments) && (
                <Button size="sm" variant="copper" disabled={!!remise.fermeALaConfirmation(selected)} title={remise.fermeALaConfirmation(selected) ?? undefined} onClick={() => planifierLaSeance(selected)}>
                  Planifier la séance
                </Button>
              )}
              {seance && <Button size="sm" variant="ghost" onClick={() => setRdvOuvertId(seance.id)}>Voir la séance</Button>}
              {d.status === 'refusée' && (
                <Button size="sm" variant="copper" onClick={() => proposerAutreChose(selected)}>
                  Proposer autre chose
                </Button>
              )}
              {/* « CRÉER LA FACTURE » (F09) : les prestations et les prix acceptés,
                  tels quels. Si la Caisse l'a déjà écrite pour sa séance, on
                  l'ouvre au lieu d'en créer une seconde. */}
              {/* UN PROGRAMME EN PLUSIEURS VENUES (Rubis, lot 3b) ne se change pas
                  en une seule facture : chaque venue se facture à la fin de sa séance. */}
              {selected.kind === 'devis' ? (seFacture(selected) && !factureDeLaSeance && semainesDApres(selected).length === 0 &&
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!!remise.fermeALaFacture(selected)}
                  title={remise.fermeALaFacture(selected) ?? undefined}
                  /* UNE COMMANDE DÉJÀ RÉGLÉE EN LIGNE RESTE RÉGLÉE (22 octobre 2026) : le statut suit l'argent. */
                  onClick={() => patchSelected({ kind: 'facture', number: nextNumber('facture'), status: invoiceTotal(selected) > 0 && invoiceSoldee(selected) ? 'payée' : 'envoyée' })}
                >
                  Créer la facture
                </Button>
              ) : null}
              {factureDeLaSeance && (
                <Button size="sm" variant="ghost" onClick={() => ouvreLaPiece(factureDeLaSeance)}>Ouvrir la facture {factureDeLaSeance.number}</Button>
              )}
            </div>
            {selected.kind === 'devis' && seFacture(selected) && semainesDApres(selected).length > 0 && (
              <p className="trv-fac-dit">Un programme en plusieurs venues : chacune se facture à la fin de sa séance, au Carnet.</p>
            )}
            {factureDeLaSeance && (
              <p className="trv-fac-dit">La Caisse a écrit la facture <b>{factureDeLaSeance.number}</b> pour la séance du {frShortAn(factureDeLaSeance.date)} ({argent(invoiceTotal(factureDeLaSeance))}, {etatDeF(factureDeLaSeance).mot.toLowerCase()}) : elle tient lieu de facture de ce devis.</p>
            )}
            <LienDeLAcompte d={selected} rdvs={appointments} appel={appelOf(selected)} telephone={clientOf(selected)?.phone} />
          </section>
          {/* SON PROGRAMME (Rubis, lot 3a) : les venues du devis accepté, ce qui est réglé, ce qui reste. */}
          <SonProgramme d={selected} rdvs={appointments} factures={facturesDeLaBranche} argent={argent} onPoser={(w) => poserLaVenue(selected, w)} />
          <section className="trv-stk-bloc">
            <span className="trv-stk-bloc__t">Historique</span>
            <div className="trv-fac-histo">
              {historiqueDeLaPiece(d, argent).map((h, i) => (
                <div key={i}><span className="trv-fac-jour">{frJourAn(jourDeLInstant(h.le))}</span><span>{h.texte}</span></div>
              ))}
            </div>
          </section>
        </div>

        {waHint && <div className="trv-pdf-hint" style={{ textAlign: 'left' }}>{waHint}</div>}
        {lePapier()}

        <details className="trv-ach-encart trv-fac-plus">
          <summary>Plus</summary>
          <div className="trv-ach-plus">
            <button type="button" className="trv-ach-lien" onClick={() => openEdit(d)}>Modifier le devis</button>
            <button type="button" className="trv-ach-lien" disabled={!!remise.fermeAuDevis(selected)} title={remise.fermeAuDevis(selected) ?? undefined} onClick={() => void downloadPdf()}>Le PDF</button>
            <button type="button" className="trv-ach-lien" disabled={!!remise.fermeAuDevis(selected)} title={remise.fermeAuDevis(selected) ?? undefined} onClick={printDoc}>Imprimer</button>
            {versLApp && !remise.fermeAuDevis(selected) && (
              <a className="trv-ach-lien" href={versLApp} target="_blank" rel="noreferrer" onClick={() => void sendWhatsApp('app')}
                title="Ouvrir l’application WhatsApp. Ce qui s’y écrit n’entre pas dans le fil de la Maison.">
                Par l’application WhatsApp
              </a>
            )}
            <button type="button" className="trv-ach-lien" onClick={() => { setDemandePour(d); setDemandeQui(''); setDemandeQuoi(''); }}>Demander à quelqu’un de le traiter</button>
            {peutSupprimer(d) && (
              <button type="button" className="trv-ach-lien trv-fac-danger" onClick={() => deleteDoc(d.id, `ce devis ${d.number}`)}>Supprimer</button>
            )}
          </div>
          <VieDeLaFacture invoice={d} />
        </details>
      </div>
    );
  };

  return (
    <div className="mnd-rise trv-factures">
      <PageHead eyebrow="Vente · documents de marque" title="Facturation." actions={!draft && vue !== 'plus' ? actionsDeLaTete : undefined} />

      {/* ===== LA FACTURATION (3 décembre 2026) : la liste à gauche, la pièce
          ouverte dans son panneau à droite (F06) ; au téléphone, la pièce
          prend l'écran et « Fermer » rend la liste telle quelle. ===== */}
      {!draft && (
        <div className={`trv-facn${selected ? ' trv-facn--ouvert' : ''}`}>
          <div className="trv-facn__liste">
            {vue === 'plus' ? laPagePlus() : (
              <>
                {laTeteDeLaFacturation()}
                {onglet === 'a-traiter' ? accueilATraiter()
                  : onglet === 'devis' ? accueilDesDevis()
                    : onglet === 'paiements' ? accueilDesPaiements()
                      : accueilDesFactures()}
              </>
            )}
          </div>
          {selected && (
            <aside className="trv-facn__panneau" aria-label={selected.kind === 'devis' ? 'Le devis ouvert' : 'La facture ouverte'}>
              {selected.kind === 'devis' ? ficheDuDevis(selected) : ficheDeLaFacture(selected)}
            </aside>
          )}
        </div>
      )}

      {/* ===== L'éditeur (création et modification, même formulaire), le papier à côté ===== */}
      {draft && (
      <div className="trv-fac-grid" ref={detailRef}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <div>
                  <div className="trv-sec-label trv-sec-label--copper" style={{ marginBottom: 2 }}>
                    {editing?.mode === 'new' ? 'Nouveau document' : 'Modifier le document'}
                  </div>
                  <div style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>
                    {draft.kind === 'devis' ? 'Devis' : 'Facture'} · {draft.number}
                  </div>
                </div>
                <span className={`trv-status ${statusClass(draft.status)}`}>{etatDit(draft.kind, draft.status)}</span>
              </div>
              <RemiseDuBrouillon d={draft} porte={remise} />
              {/* LA VERSION PARTIE RESTE LISIBLE (1er décembre 2026, C12). */}
              {draft.kind === 'devis' && draft.envoye && (
                <div className="trv-pdf-hint" style={{ textAlign: 'left' }}>
                  Parti chez elle le {frDay(jourDeLInstant(draft.envoye.le))}, à {argent(draft.envoye.totalXof)}.
                  {changeDepuisLEnvoi(draft as Invoice) ? ' Modifié depuis : elle lit encore la version partie (son PDF, Ma Couronne), jusqu’au prochain envoi.' : ' Ce que vous changez ici ne lui parvient qu’au prochain envoi.'}
                </div>
              )}

              <div>
                <div className="trv-sec-label">Tête couronnée & maître</div>
                <div className="tr-grid tr-grid--2" style={{ gap: 8 }}>
                  <ClientPicker value={draft.clientId} onChange={(id) => patchDraft({ clientId: id })} allowWalkIn allowPassage />
                  <Select value={draft.master ?? ''} onChange={(e) => patchDraft({ master: e.target.value })} style={{ fontSize: 12 }}>
                    {[...new Set([draft.master ?? '', ...branch.masters])].filter(Boolean).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* LE PROJET, EN MOTS SIMPLES (F07) : la zone, le travail, le
                  résultat. La cliente le lit en tête de son devis. */}
              {draft.kind === 'devis' && (
                <div>
                  <div className="trv-sec-label">Le projet, en mots simples</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {([['zone', 'La zone concernée', 'Les tempes et la nuque : douze locks fragilisées, quatre collées à la racine.'], ['travail', 'Le travail prévu', 'Défaire les locks collées, resserrer les fragilisées, un soin protéiné deux semaines après.'], ['resultat', 'Le résultat recherché', 'Retrouver du volume aux tempes et des racines qui tiennent.']] as const).map(([cle, titre, gabarit]) => (
                      <label key={cle} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>{titre}</span>
                        <textarea
                          className="mnd-textarea"
                          rows={2}
                          style={{ width: '100%', fontSize: 13, lineHeight: 1.45, resize: 'vertical' }}
                          placeholder={gabarit}
                          value={draft.projet?.[cle] ?? ''}
                          onChange={(e) => patchDraft({ projet: { ...(draft.projet ?? {}), [cle]: e.target.value } })}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="trv-sec-label">Prestations & remises</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {draft.lines.map((l, li) => (
                    <div key={l.id} style={{ border: '1px solid var(--hairline)', borderRadius: 3, padding: '10px 12px', background: 'var(--surface-card)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ minWidth: 0, fontFamily: 'var(--font-sans)', fontSize: 12.5, color: 'var(--color-indigo)' }}>
                          {ligneDite(l)}
                          {/* PAR `detailPorte`, JAMAIS `l.detail` NU — 31 octobre 2026 :
                              la pièce MND-2026-0165 portait une chaîne, et
                              `.join` sur une chaîne tombait comme `.map`. */}
                          {detailPorte(l.detail).length > 0 && (
                            <span className="mnd-muted" style={{ display: 'block', fontSize: 10.5, marginTop: 3 }}>
                              {detailPorte(l.detail).join(' · ')}
                            </span>
                          )}
                          {/* LE DEVIS LISIBLE (1er décembre 2026, C12) : ce que l'équipe
                              lit sous la ligne, jamais sur le papier de la cliente. */}
                          {l.evaluation && (
                            <span className="trv-ligne-equipe">{evaluationDite(l, argent)?.couvre}</span>
                          )}
                          {l.prixConvenu && (
                            <span className="trv-ligne-equipe trv-ligne-equipe--convenu">{prixConvenuDit(l, argent)}</span>
                          )}
                          {l.raison && (
                            <span className="trv-ligne-equipe">L’assistant : {l.raison}</span>
                          )}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink)' }}>{l.evaluation ? evaluationDite(l, argent)?.montant : fmtMoney(Math.round(ligneNetXof(l)), currency)}</span>
                          {/* Monter / descendre — l'ordre des lignes est celui
                              du document imprimé. Grisé aux extrémités. */}
                          {draft.lines.length > 1 && (
                            <>
                              <button
                                className="trv-sq trv-sq--ghost"
                                style={{ width: 20, height: 20, color: 'var(--ink-soft)' }}
                                title="Monter cette prestation"
                                aria-label="Monter cette prestation"
                                disabled={li === 0}
                                onClick={() => moveLine(l.id, -1)}
                              >
                                ▲
                              </button>
                              <button
                                className="trv-sq trv-sq--ghost"
                                style={{ width: 20, height: 20, color: 'var(--ink-soft)' }}
                                title="Descendre cette prestation"
                                aria-label="Descendre cette prestation"
                                disabled={li === draft.lines.length - 1}
                                onClick={() => moveLine(l.id, 1)}
                              >
                                ▼
                              </button>
                            </>
                          )}
                          <button
                            className="trv-sq trv-sq--ghost"
                            style={{ width: 20, height: 20, color: 'var(--ink-soft)' }}
                            title="Retirer la ligne"
                            onClick={() => removeLine(l.id)}
                          >
                            ✕
                          </button>
                        </span>
                      </div>
                      {!l.evaluation && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                        <span className="trv-stepper">
                          <button className="trv-sq" title="Moins" onClick={() => setLine(l.id, { qty: Math.max(1, l.qty - 1) })}>−</button>
                          <span className="val">{l.qty}</span>
                          <button className="trv-sq" title="Plus" onClick={() => setLine(l.id, { qty: l.qty + 1 })}>+</button>
                        </span>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <input
                            className="mnd-input"
                            style={{ width: 92, padding: '5px 8px', fontSize: 11.5 }}
                            inputMode="numeric"
                            title="Prix unitaire"
                            value={l.unitXof}
                            onChange={(e) => setLine(l.id, { unitXof: parseInt(e.target.value.replace(/[^0-9]/g, ''), 10) || 0 })}
                          />
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, color: 'var(--ink-soft)' }}>F/u</span>
                        </label>
                        <select
                          className="mnd-select"
                          style={{ padding: '5px 8px', fontSize: 10.5, color: 'var(--copper-700)' }}
                          value={l.discountPct}
                          onChange={(e) => setLine(l.id, { discountPct: +e.target.value })}
                        >
                          {DISC_OPTIONS.filter((v) => estDirection || v < 50 || v === l.discountPct).map((v) => (
                            <option key={v} value={v}>{v === 0 ? 'Aucune remise' : `Remise −${v}%`}</option>
                          ))}
                        </select>
                        {/* LA REMISE EN FRANCS SE VOIT ET SE CORRIGE — 2 décembre 2026
                            (choix « remises »). Un pourcentage posé ici s'écrit en
                            francs à l'enregistrement (l'arrondi du 7 novembre) : rouverte,
                            la ligne disait « Aucune remise » alors qu'elle comptait
                            toujours ses francs. Les deux se lisent désormais. */}
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <input
                            className="mnd-input"
                            style={{ width: 84, padding: '5px 8px', fontSize: 11.5, textAlign: 'right' }}
                            inputMode="numeric"
                            aria-label="Remise en francs sur cette ligne"
                            placeholder="0"
                            value={l.discountXof ?? ''}
                            onChange={(e) => {
                              const n = Math.max(0, Math.round(Number(e.target.value.replace(/[^\d]/g, '')) || 0));
                              /* La moitié ou plus : la direction seule, comme les 50 % et 100 % du menu. */
                              const base = l.qty * l.unitXof * (1 - l.discountPct / 100);
                              if (!estDirection && n > 0 && n >= base / 2 && n !== l.discountXof) {
                                toast('Une remise de la moitié de la ligne ou plus : la direction seulement.');
                                return;
                              }
                              setLine(l.id, { discountXof: n > 0 ? n : undefined });
                            }}
                          />
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, color: 'var(--ink-soft)' }}>F de remise</span>
                        </label>
                      </div>
                      )}
                    </div>
                  ))}
                  {draft.lines.length === 0 && (
                    <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 13, color: 'var(--ink-soft)', padding: '4px 0' }}>
                      Aucune prestation, ajoutez-en une ci-dessous.
                    </div>
                  )}
                </div>
                <select
                  className="mnd-select"
                  style={{ width: '100%', marginTop: 8, borderStyle: 'dashed', fontSize: 11.5, color: 'var(--copper-700)' }}
                  value=""
                  onChange={(e) => { addServiceLine(e.target.value); e.target.value = ''; }}
                >
                  <option value="" disabled>+ Ajouter une prestation…</option>
                  <OptionsPrestations services={services} prix devise={currency} />
                </select>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input className="mnd-input" style={{ flex: 1, padding: '8px 10px', fontSize: 12 }} placeholder="Ligne libre, libellé" value={freeLabel} onChange={(e) => setFreeLabel(e.target.value)} />
                  <input className="mnd-input" style={{ width: 90, padding: '8px 10px', fontSize: 12 }} placeholder="F CFA" inputMode="numeric" value={freeAmount} onChange={(e) => setFreeAmount(e.target.value)} />
                  <button className="trv-minibtn" onClick={addFreeLine}>Ajouter</button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Remise globale</span>
                  <select
                    className="mnd-select"
                    style={{ padding: '6px 10px', fontSize: 11.5, color: 'var(--copper-700)' }}
                    value={draft.globalDiscountPct}
                    onChange={(e) => patchDraft({ globalDiscountPct: +e.target.value })}
                  >
                    {DISC_OPTIONS.filter((v) => estDirection || v < 50 || v === draft.globalDiscountPct).map((v) => (
                      <option key={v} value={v}>{v === 0 ? 'Aucune' : `−${v}%`}</option>
                    ))}
                  </select>
                </div>
                {/* LA REMISE EN FRANCS SE COMMANDE ICI, ET S'EFFACE.
                    Elle s'affichait sur le document sans qu'aucun champ ne
                    puisse la reprendre : posée depuis le rendez-vous, elle
                    restait prisonnière de la pièce. Une remise qu'on ne peut
                    pas retirer n'est pas une remise, c'est une erreur figée.

                    Elle porte parfois un NOM — « Remise famille » pour
                    l'avantage d'un compte famille. On l'affiche, pour qu'on
                    sache ce qu'on efface ; et l'effacer emporte le nom avec le
                    montant, un intitulé sans somme ne voulant rien dire. */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>
                    {draft.discountLabel ?? 'Remise manuelle'}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      className="mnd-input"
                      style={{ width: 96, padding: '6px 10px', fontSize: 11.5, textAlign: 'right' }}
                      placeholder="0"
                      inputMode="numeric"
                      value={draft.globalDiscountXof ?? ''}
                      onChange={(e) => {
                        const n = Math.max(0, Math.round(Number(e.target.value.replace(/[^\d]/g, '')) || 0));
                        patchDraft(n > 0
                          ? { globalDiscountXof: n }
                          : { globalDiscountXof: undefined, discountLabel: undefined });
                      }}
                    />
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)' }}>F</span>
                    <button
                      className="trv-minibtn"
                      title="Retirer la remise manuelle"
                      disabled={!draft.globalDiscountXof}
                      style={{ opacity: draft.globalDiscountXof ? 1 : 0.35 }}
                      onClick={() => patchDraft({ globalDiscountXof: undefined, discountLabel: undefined })}
                    >
                      Retirer
                    </button>
                  </span>
                </div>
                {/* L'ACOMPTE À SA MAIN (Yéman, 26 décembre 2026 : « pouvoir modifier l'acompte demandé dans
                    le devis avec son pourcentage »). Un devis seulement : son taux, entier de 0 à 100, sur ce
                    que la cliente paiera. Vide : la règle du Catalogue, prestation par prestation. La séance
                    posée depuis ce devis demande ce montant (jamais « reçu » : le comptoir le confirme). */}
                {draft.kind === 'devis' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 10 }}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Acompte demandé</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        className="mnd-input"
                        data-acompte-pct=""
                        style={{ width: 64, padding: '6px 10px', fontSize: 11.5, textAlign: 'right' }}
                        placeholder="Catalogue"
                        inputMode="numeric"
                        value={draft.acompteDemandePct ?? ''}
                        onChange={(e) => {
                          const brut = e.target.value.replace(/[^\d]/g, '');
                          patchDraft(brut === '' ? { acompteDemandePct: undefined } : { acompteDemandePct: Math.max(0, Math.min(100, Math.round(Number(brut) || 0))) });
                        }}
                      />
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)' }}>%</span>
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)', minWidth: 72, textAlign: 'right' }}>
                        {argent(acompteDemandeDuDevis(draft, (nom) => services.find((s) => s.name === nom)?.id, depositRateFor))}
                      </span>
                    </span>
                  </div>
                )}
                {/* D'OÙ VIENT CETTE REMISE. Quand elle est née du rendez-vous,
                    `alignerFacturesDuRituel` la REPOSE à chaque enregistrement
                    du rituel. La retirer ici ne vaut donc que pour cette pièce,
                    jusqu'au prochain enregistrement — et l'écran doit le dire,
                    sans quoi on croit à une panne quand elle revient. */}
                {(() => {
                  const r = rituelDe(draft);
                  if (!r || !(r.discountXof || r.remiseFamille)) return null;
                  return (
                    <div className="trv-pdf-hint" style={{ marginTop: 6 }}>
                      Cette remise vient du rendez-vous : la retirer ici ne vaut que pour cette pièce,
                      et le prochain enregistrement du rituel la reposera. Pour la retirer à la source,
                      ouvrez le rendez-vous.
                    </div>
                  );
                })()}
              </div>

              <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 16 }}>
                <div className="trv-sec-label trv-sec-label--copper">L’âme du document</div>
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)', marginBottom: 7 }}>Le motif & le vers</div>
                <div className="tr-cols" style={{ '--cols': 'repeat(3,1fr)', '--cols-md': 'repeat(3,1fr)', gap: 7 } as CSSProperties}>
                  {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
                    <button key={k} title={THEMES[k].amb} className={`trv-theme-btn ${draft.theme === k ? 'is-active' : ''}`} onClick={() => patchDraft({ theme: k })}>
                      <span style={{ height: 34, display: 'flex', alignItems: 'center' }}>
                        <Motif theme={k} size={24} color={draft.theme === k ? '#9E6238' : '#B97A4A'} />
                      </span>
                      <span className="l">{k}</span>
                    </button>
                  ))}
                </div>
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)', margin: '14px 0 6px' }}>Le mot du Maître</div>
                <textarea
                  className="mnd-textarea"
                  style={{ width: '100%', minHeight: 74, fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 15, lineHeight: 1.5 }}
                  placeholder={defaultNote}
                  value={draft.note ?? ''}
                  onChange={(e) => patchDraft({ note: e.target.value })}
                />
                <div style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)', marginTop: 6 }}>
                  Ambiance · <span style={{ color: 'var(--copper-700)' }}>{theme.amb}</span>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 16 }}>
                <div className="trv-sec-label">Statut & règlement</div>
                {/* LA DATE DE LA PIÈCE SE CORRIGE ICI. Elle n'avait aucun champ :
                    une facture mal datée l'était pour toujours. Or c'est elle
                    qui range la pièce dans son mois — donc qui décide de quel
                    mois est le chiffre. Sur un carnet en retard, c'est la
                    différence entre un mois de juin vide et un mois d'août
                    gonflé de prestations qui n'y ont pas eu lieu. */}
                <div className="tr-grid tr-grid--2" style={{ gap: 8, marginBottom: 8 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Date de la pièce</span>
                    <ChampDeDate compact sens="arriere" value={draft.date} onChange={(iso) => patchDraft({ date: iso || draft.date })} style={{ padding: '7px 10px', fontSize: 12 }} />
                  </label>
                  {/* ══ LA DATE QUI DÉPLACE VRAIMENT L'ARGENT ═════════════
                      15 septembre 2026. « Permets-moi d'éditer les dates des
                      ventes » (Yéman).

                      IL Y A DEUX DATES SUR UNE PIÈCE, et l'éditeur n'en
                      montrait qu'une. Celle de la PIÈCE s'imprime sur la
                      facture ; celle du VERSEMENT est la seule que le journal
                      de caisse et le chiffre du mois comptent — c'est la
                      décision du 17 août, « une pièce contribue versement par
                      versement, chacun au sien ». Changer la date de la pièce
                      sans celle du versement ne déplaçait donc PAS UN FRANC,
                      et l'on croyait avoir corrigé.

                      UN SEUL VERSEMENT SE DÉPLACE ICI. Au-delà, on ne devine
                      pas lequel il fallait bouger : l'écran le dit et renvoie
                      au détail de la pièce. */}
                  {(() => {
                    const vers = invoiceReglements(draft as Invoice);
                    if (vers.length === 0) return null;
                    if (vers.length > 1) {
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, justifyContent: 'flex-end' }}>
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Date du versement</span>
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)', lineHeight: 1.4 }}>
                            Cette pièce porte {vers.length} versements, chacun à sa date.
                            Ils se corrigent un par un depuis la pièce.
                          </span>
                        </div>
                      );
                    }
                    const v = vers[0];
                    const changeDeMois = (iso: string) => iso.slice(0, 7) !== (v.date ?? '').slice(0, 7);
                    return (
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                          Date du versement · celle qui compte
                        </span>
                        <ChampDeDate
                          compact
                          sens="arriere"
                          value={v.date}
                          onChange={(iso) => {
                            if (!iso) return;
                            patchDraft({
                              payments: vers.map((p) => (p.id === v.id ? { ...p, date: iso } : p)),
                            });
                          }}
                          style={{ padding: '7px 10px', fontSize: 12 }}
                        />
                        {/* UN MOIS QUI CHANGE SE DIT — décision du 15 septembre.
                            Le mois précédent a peut-être déjà servi à payer des
                            commissions : une main décide en connaissance de
                            cause, elle ne le découvre pas à la paie. */}
                        {changeDeMois(draft.date) && (
                          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--color-brique, #96412E)', lineHeight: 1.4 }}>
                            La pièce et le versement ne sont plus dans le même mois.
                          </span>
                        )}
                      </label>
                    );
                  })()}
                  {(() => {
                    const r = rituelDe(draft);
                    if (!r || !r.date || r.date === draft.date) return null;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, justifyContent: 'flex-end' }}>
                        <button
                          className="trv-minibtn"
                          style={{ alignSelf: 'flex-start' }}
                          onClick={() => patchDraft({ date: r.date })}
                        >
                          Dater du rituel · {frDay(r.date)}
                        </button>
                        <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, color: 'var(--ink-soft)', lineHeight: 1.4 }}>
                          Le rituel a eu lieu un autre jour que la pièce.
                        </span>
                      </div>
                    );
                  })()}
                </div>
                <div className="tr-grid tr-grid--2" style={{ gap: 8 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Statut</span>
                    <Select value={draft.status} onChange={(e) => patchDraft({ status: e.target.value as Invoice['status'] })} style={{ fontSize: 12 }}>
                      {etatsPour(draft.kind, draft.status).map((s) => (
                        <option key={s} value={s}>{etatDit(draft.kind, s)}</option>
                      ))}
                    </Select>
                  </label>
                  {draft.kind === 'devis' && draft.status === 'à valider' && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>À valider par</span>
                      <Select value={draft.aValiderPar ?? 'maison'} onChange={(e) => patchDraft({ aValiderPar: e.target.value as Invoice['aValiderPar'] })} style={{ fontSize: 12 }}>
                        <option value="maison">la Maison (vérification)</option>
                        <option value="cliente">la cliente (choix de la formule)</option>
                      </Select>
                    </label>
                  )}
                  {/* Le moyen seul, sans versement, ne sert plus qu'à relire une
                      pièce d'avant le journal, déjà payée. */}
                  {invoiceReglements(draft as Invoice).length === 0 && draft.status === 'payée' && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Moyen de paiement</span>
                      <Select value={draft.payment ?? ''} onChange={(e) => patchDraft({ payment: (e.target.value || undefined) as PaymentMethod | undefined })} style={{ fontSize: 12 }}>
                        <option value="">—</option>
                        {methods.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </Select>
                    </label>
                  )}
                </div>
                {/* LE MOYEN ET LA CAISSE DE CHAQUE VERSEMENT — 4 octobre 2026.
                    « Que le paiement du RDV avec la caisse principale soit
                    reporté sur la facture et qu'on puisse modifier au besoin »
                    (Yéman). L'ancien sélecteur écrivait le miroir, que ni le
                    tiroir ni le journal ne lisent : on corrige ici le versement
                    lui-même, et le rendez-vous suit à l'enregistrement. Au
                    Trône seulement : la pièce imprimée ne nomme pas les tiroirs. */}
                {(() => {
                  const vers = invoiceReglements(draft as Invoice).filter((p) => p.amountXof > 0);
                  if (vers.length === 0) return null;
                  const corrige = (id: string, c: CorrectionDeVersement) =>
                    setEditing((e) => (e ? { ...e, draft: corrigeLeVersement(e.draft, id, c) } : e));
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--copper-700)' }}>
                        {vers.length > 1 ? 'Versements · moyen et caisse' : 'Versement · moyen et caisse'}
                      </span>
                      {vers.map((p) => (
                        <div key={p.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, alignItems: 'end' }}>
                          {vers.length > 1 && (
                            <span style={{ gridColumn: '1 / -1', fontFamily: 'var(--font-sans)', fontSize: 11, color: 'var(--ink-soft)' }}>
                              {fmtMoney(p.amountXof, currency)} le {frDay(p.date)}
                            </span>
                          )}
                          {sansTiroir(p) ? (
                            <span style={{ gridColumn: '1 / -1', fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--ink-soft)' }}>
                              {p.method === 'Avoir' ? 'Avoir, crédit du compte : ne passe par aucune caisse.' : 'Acompte reçu avant le comptoir.'}
                            </span>
                          ) : (
                            <>
                              <Select aria-label="Moyen du versement" value={p.method} onChange={(e) => corrige(p.id, { method: e.target.value as PaymentMethod })} style={{ fontSize: 12 }}>
                                {[...new Set([p.method, ...methods])].map((m) => (
                                  <option key={m} value={m}>{m}</option>
                                ))}
                              </Select>
                              <Select aria-label="Caisse du versement" value={p.cashbox ?? ''} onChange={(e) => corrige(p.id, { cashbox: e.target.value || undefined })} style={{ fontSize: 12 }}>
                                <option value="">Caisse non dite</option>
                                {[...new Set([...(p.cashbox ? [p.cashbox] : []), ...caissesPourCorriger(caissesPourLaDate(boxesBranche, p.date, p.cashbox), p.cashbox).map((c) => c.name)])].map((n) => (
                                  <option key={n} value={n}>{n}</option>
                                ))}
                              </Select>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              <div style={{ borderTop: '1px solid var(--hairline)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="trv-doc-actions__row" style={{ display: 'flex', gap: 8 }}>
                  <Button variant="copper" style={{ flex: 1 }} onClick={saveDraft}>
                    {editing?.mode === 'new' ? 'Créer le document' : 'Enregistrer les modifications'}
                  </Button>
                  <Button variant="ghost" onClick={cancelEdit}>Annuler</Button>
                </div>
                {editing?.mode === 'edit' && peutSupprimer(draft) && (
                  <button
                    className="trv-linkbtn trv-linkbtn--muted"
                    style={{ alignSelf: 'flex-start', color: 'var(--trv-error)' }}
                    onClick={() => deleteDoc(draft.id, `${draft.kind === 'devis' ? 'ce devis' : 'cette facture'} ${draft.number}`)}
                  >
                    Supprimer ce document
                  </button>
                )}
              </div>
        </div>
        {lePapier()}
      </div>
      )}

      {/* LA MODALE DU CARNET, OUVERTE DEPUIS LA PIÈCE. Même composant, mêmes
          gardes : enregistrer réaligne les factures liées (une pièce payée
          garde son total, les lignes seules se reconforment), et le registre
          au-dessus se réécrit sans qu'on ait rien à recharger. */}
      {rdvOuvert && (
        <RdvModal appt={rdvOuvert} onClose={() => setRdvOuvertId(null)} />
      )}
      {/* « PLANIFIER LA SÉANCE » (1er décembre 2026, C12) : la même fenêtre,
          remplie depuis le devis ; la Maison choisit le jour. */}
      {seanceDe && (
        <RdvModal initial={seanceDe.initial} title="Planifier la séance" onClose={finDeLaSeance} />
      )}
      {/* « POSER » UNE VENUE D'APRÈS (Rubis, lot 3b) : la même fenêtre, ses soins et son jour. */}
      {venueDe && (
        <RdvModal initial={venueDe.initial} title={`Poser la semaine ${venueDe.semaine}`} onClose={finDeLaVenue} />
      )}

      {demandePour && (
        <Modal title="Demander qu'on s'en occupe." onClose={() => setDemandePour(null)} width={480}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6, color: 'var(--ink-soft)' }}>
              La demande part dans <b style={{ color: 'var(--color-indigo)' }}>Le Fil</b> avec la facture
              attachée, et <b style={{ color: 'var(--color-indigo)' }}>se referme d'elle-même</b> quand
              elle sera réglée, personne n'aura à s'en souvenir.
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>À qui</span>
              <Select value={demandeQui} onChange={(e) => setDemandeQui(e.target.value)} style={{ fontSize: 12 }}>
                <option value="">Choisir…</option>
                {equipeFil.filter((m) => m.branchId === branch.id).map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Ce qu'il faut faire</span>
              <textarea
                className="mnd-input"
                rows={2}
                value={demandeQuoi}
                onChange={(e) => setDemandeQuoi(e.target.value)}
                placeholder={`Traiter la facture ${demandePour.number}.`}
                style={{ padding: '8px 10px', fontSize: 13, resize: 'vertical' }}
              />
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="copper" style={{ flex: 1 }} disabled={!demandeQui} onClick={envoyerLaDemande}>Demander</Button>
              <Button variant="ghost" onClick={() => setDemandePour(null)}>Annuler</Button>
            </div>
          </div>
        </Modal>
      )}

      {auCoffre && (
        <Modal title="Mettre au coffre." onClose={() => setAuCoffre(null)} width={460}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6, color: 'var(--ink-soft)' }}>
              Facture <b style={{ color: 'var(--color-indigo)' }}>{auCoffre.number}</b> · {auCoffre.clientName ?? clientOf(auCoffre)?.name ?? 'Cliente'}
              {' · '}{fmtMoney(invoiceRegleXof(auCoffre), currency)} reçus
              {dejaDeLaPiece(auCoffre) > 0 ? `, dont ${fmtMoney(dejaDeLaPiece(auCoffre), currency)} déjà au coffre` : ''}.
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>Montant mis de côté</span>
              <input
                className="mnd-input"
                inputMode="numeric"
                value={coffreMontant}
                onChange={(e) => setCoffreMontant(e.target.value)}
                style={{ padding: '8px 10px', fontSize: 13, textAlign: 'right' }}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ink-soft)' }}>De quelle caisse sort cet argent ?</span>
              <Select value={coffreCaisse} onChange={(e) => setCoffreCaisse(e.target.value)} style={{ fontSize: 12 }}>
                {boxesBranche.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
                <option value="">Hors caisse, reçu ailleurs</option>
              </Select>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, color: 'var(--ink-soft)' }}>
                Elle baissera d'autant : l'argent se déplace, il ne se duplique pas.
              </span>
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="copper" style={{ flex: 1 }} onClick={verserAuCoffre}>Verser au coffre</Button>
              <Button variant="ghost" onClick={() => setAuCoffre(null)}>Annuler</Button>
            </div>
          </div>
        </Modal>
      )}

      {pointDe && <FenetreDuPoint teteId={pointDe} onClose={() => setPointDe(null)} />}

      {/* L'APERÇU DE LA FUSION. « Reçu avant » et « reçu après » doivent être
          ÉGAUX sur chaque ligne : c'est l'argent de la cliente, il ne peut ni
          apparaître ni disparaître parce qu'on range des pièces. */}
      {fusions && (
        <Modal title="Rassembler les pièces d'un même rituel." onClose={() => setFusions(null)} width={720}>
          {fusions.length === 0 ? (
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6 }}>
              Aucun rituel ne porte deux factures. Rien à rassembler.
            </div>
          ) : (
            <>
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6, marginBottom: 12 }}>
                <strong>{fusions.length} rituel{fusions.length > 1 ? 's' : ''}</strong> portent plusieurs factures.
                Les règlements seront réunis sur la pièce la plus ancienne, détaillée prestation par prestation ;
                les autres numéros disparaîtront du registre.
              </div>
              <div className="trv-conf">
                <div className="trv-conf__head">
                  <span>Pièce gardée</span><span>Fondues</span><span>Reçu avant</span><span>Reçu après</span><span>Versements</span>
                </div>
                {fusions.map((f) => {
                  const bouge = f.recuAvant !== f.recuApres;
                  return (
                    <div key={f.apptId} className={`trv-conf__row${bouge ? ' is-move' : ''}`}>
                      <span>{f.garde.number}</span>
                      <span>{f.fondues.map((x) => x.number).join(', ')}</span>
                      <span>{fmtMoney(f.recuAvant, currency)}</span>
                      <span>{fmtMoney(f.recuApres, currency)}</span>
                      <span>{(f.apres.payments ?? []).length}</span>
                    </div>
                  );
                })}
              </div>
              {fusions.some((f) => f.recuAvant !== f.recuApres) && (
                <div className="trv-pdf-hint" style={{ marginTop: 10, color: 'var(--trv-error)' }}>
                  Sur une ligne, l’argent reçu changerait : ne rassemblez pas, et prévenez la direction.
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <Button variant="copper" style={{ flex: 1 }} onClick={appliquerLesFusions}>
                  Rassembler {fusions.length} rituel{fusions.length > 1 ? 's' : ''}
                </Button>
                <Button variant="ghost" onClick={() => setFusions(null)}>Ne rien changer</Button>
              </div>
            </>
          )}
        </Modal>
      )}

      {/* L'APERÇU AVANT D'ÉCRIRE. La colonne « total » est le contrôle qui
          compte : sur une pièce payée elle doit être IDENTIQUE des deux côtés.
          Une seule ligne où elle bouge, et il faut s'arrêter. */}
      {ecarts && (
        <Modal title="Conformité des pièces au rituel." onClose={() => setEcarts(null)} width={720}>
          {ecarts.length === 0 ? (
            <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6 }}>
              Toutes les pièces liées à un rituel disent déjà ce que le rituel dit.
              Rien à corriger.
            </div>
          ) : (
            <>
              <div style={{ fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.6, marginBottom: 12 }}>
                <strong>{ecarts.length} pièce{ecarts.length > 1 ? 's' : ''}</strong> ne détaille{ecarts.length > 1 ? 'nt' : ''} pas
                le rituel comme le rendez-vous l'écrit. Leurs lignes vont se reconformer.
                Sur une pièce payée, <strong>le total ne bouge pas</strong>, l'écart part en remise ou en ajustement.
              </div>
              <div className="trv-conf">
                <div className="trv-conf__head">
                  <span>Pièce</span><span>Statut</span><span>Total avant</span><span>Total après</span><span>Lignes</span>
                </div>
                {ecarts.map(({ avant, apres }) => {
                  const tAvant = invoiceTotal(avant);
                  const tApres = invoiceTotal(apres);
                  const bouge = tAvant !== tApres;
                  return (
                    <div key={avant.id} className={`trv-conf__row${bouge ? ' is-move' : ''}`}>
                      <span>{avant.number}</span>
                      <span>{etatDit(avant.kind, avant.status)}</span>
                      <span>{fmtMoney(tAvant, currency)}</span>
                      <span>{bouge ? fmtMoney(tApres, currency) : 'inchangé'}</span>
                      <span>{avant.lines.length} → {apres.lines.length}</span>
                    </div>
                  );
                })}
              </div>
              {ecarts.some(({ avant, apres }) => avant.status === 'payée' && invoiceTotal(avant) !== invoiceTotal(apres)) && (
                <div className="trv-pdf-hint" style={{ marginTop: 10, color: 'var(--trv-error)' }}>
                  Une facture payée verrait son total changer : ne reconformez pas, et prévenez la direction.
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <Button variant="copper" style={{ flex: 1 }} onClick={appliquerLaConformite}>
                  Reconformer {ecarts.length} pièce{ecarts.length > 1 ? 's' : ''}
                </Button>
                <Button variant="ghost" onClick={() => setEcarts(null)}>Ne rien changer</Button>
              </div>
            </>
          )}
        </Modal>
      )}

    </div>
  );
}
