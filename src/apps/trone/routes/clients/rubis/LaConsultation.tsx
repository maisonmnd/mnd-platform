import { REGARDS } from '../../../../../shared/prochaine-marche-pur';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createStore, uid, useStore } from '../../../../../shared/store';
import { bindDocument } from '../../../../../shared/sync';
import { useBranch } from '../../../../../shared/branches';
import { clienteDePassage, clientsStore, ensureInitiePersona, poseUnComptage, useClients, type Client } from '../../../../../shared/clients';
import { appointmentsStore, useAppointments, type Appointment } from '../../../../../shared/agenda';
import { invoicesStore, nouvelleFacture, quiEncaisse, useInvoices, type Invoice } from '../../../../../shared/finance';
import { invoiceTotal } from '../../../../../shared/finance-pur';
import { bilansStore, remettreBilan, useBilans } from '../../../../../shared/bilans';
import { useCategories, useProducts, useServices, type Service } from '../../../../../shared/catalog';
import { invoicePdf } from '../../../../../shared/pdf';
import { useLaPieceEnPdf } from '../../vente/pdf-de-la-piece';
import { bandForService, personalDurationMin, personalPriceXof, pricingOf, servesBand, useBandSets, useModelBands } from '../../../../../shared/pricing';
import { plagesBloquees, useBlocages } from '../../../../../shared/blocages';
import { openingForIso } from '../../../../../shared/settings';
import { momentDuSalon } from '../../../../../shared/calendrier';
import { codesPromoStore, useCodesPromo } from '../../../../../shared/promos';
import { codesVivantsDe, estExpire, estUtilise, honoreLeCode, type CodePromo } from '../../../../../shared/promos-pur';
import { DEVISE_COMPLETE, signeLeMessage } from '../../../../../shared/identite';
import { envoieSurWhatsApp } from '../../../../../shared/whatsapp';
import { appelDe, prenomDUsage } from '../../../../../shared/civilite';
import { deposeLaRelanceDuDevis } from '../../../../../shared/relance-du-devis';
import { MODELE_DES_PROPOSITIONS } from '../../../../../shared/relance-du-devis-pur';
import { consultationsRubisStore, noteLaConsultation, useConsultationsRubis } from '../../../../../shared/consultations-rubis';
import {
  ceQueSaFicheSait, derniereConsultationDite, ecritsReunis, empreinteDeLaConsultation, etatAReprendre, etatRepris, idDeLaConsultation,
  jourDeLaConsultation, joursEcritsDe, ligneDeLaConsultation, repriseDite, repriseDuJour, rouvertureDite, sesConsultationsPassees, type ConsultationRubis,
} from '../../../../../shared/consultations-rubis-pur';
import { LIBELLE_DE_LA_CONSULTATION_DEDUITE, marqueDeLaRemise, peutEtreRemisAuFauteuil } from '../../../../../shared/devis-remis-pur';
import { devisApresLaSeance, estUneVenueDApres, prixDuDevisAuCarnet, refuseLeDevis, seanceDuDevis, venueDuDevis, venueDuDevisAPoser } from '../../../../../shared/devis-lisible-pur';
import { acompteDuDevisALaVenue } from '../../../../../shared/programme-du-devis-pur';
import { RETOUCHE_ADULTE } from '../../../../../shared/retouche-comprise-pur';
import { acompteDuDevisALaSeance } from '../../../../../shared/programme-du-devis-pur';
import { jetonDuDevis, parametreDuDevis } from '../../../../../shared/devis-en-direct';
import { fmtMoney } from '../../../../../shared/currency';
import { coeurDuNumero, memeNumero } from '../../../../../shared/recherche-des-clientes-pur';
import { ETAT_INITIAL, asseoirLaCliente, vueRubis, type ContexteRubis, type DonneesRubis, type EtatRubis } from '../../../../../shared/rubis-vue-pur';
import { BLOCS_COMMUNS_RUBIS, FICHES_RUBIS } from '../../../../../shared/rubis-fiches-pur';
import { compteDeLaFiche, compteDeLaRepriseVoulue, ficheDeLaCle, lignesDeRubis, lignesLibresDeRubis } from '../../../../../shared/rubis-catalogue-pur';
import {
  bilanDeRubis, clienteDeRubis, empreinteDe, etapeDuTelephone, etatDuDevis, ficheApresRubis, heureDite, idDeLaProposition, lienApresLeTrone,
  lignesDuDevis, motDuBilan, noteDeRubis, noteDuDevis, offreDeRubis, offreMarquee, offrePortee, prochainNumeroDeConsultation, rangDeLaProposition, rangDuDevis,
  regardPrisParLeDevis, remisesDuDevisDeRubis, seanceDesLignes, suiteQuiSeDit,
  REGARD_DU_BILAN, type FaitsDeRubis, type SeancePosee, type TeteDuTrone, venuesPoseesDuDevis,
  papierDeLaProposition, pieceDeLaProposition, propositionsAArchiver, type PropositionsArchivees,
} from '../../../../../shared/rubis-effets-pur';
import { RdvModal, addDaysISO, apptDurationMin, apptNetXof, apptTotalXof, timeToMin, useServicesById, type RdvInitial } from '../_shared';
import { placesDuJour, type Occupant } from '../rdv-fluide-pur';
import { deplaceAvecLeFoyer } from '../foyer-gestes';
import { ditLaBase, ditLaPlace, jugeLaPlace, laPlaceALaBase, occupantsDuJour, peutGlisser, RAISON_DU_RITUEL_HONORE } from '../../../../../shared/la-regle-de-pose-pur';
import { JUGE_SUR_CE_POSTE, litLesPlacesALaBase } from '../../../../../shared/la-place-a-la-base';
import { depassementDeLaFermeture, dureeDuRendezVous, teteLourde } from '../../../../../shared/agenda-pur';
import { useEstDirection } from '../../_vie';
import { adresseDuDevis } from '../DevisEnDirect';
import { VueDeRubis } from './VueDeRubis';
import { SonTelephone } from './SonTelephone';
import { st } from './style-en-ligne';

/* RUBIS AU TRÔNE — 18 décembre 2026.

   La consultation qui construit son devis, branchée sur la Maison. L'écran et
   ses règles sont ceux de la maquette validée (shared/rubis-vue-pur, comparé à
   la maquette écran par écran). Cette page ne fait que deux choses :

   1. DONNER au moteur ce que le Trône sait : les clientes du jour et celles
      qu'on cherche, les lignes du Catalogue chiffrées pour SA tête (les prix
      de la Caisse, pas des prix recopiés), les places libres de l'agenda, les
      jours fermés, ses codes.
   2. ÉCRIRE, au moment où le bilan est remis, par les gestes que le Trône
      connaît déjà : un devis (shared/finance), sa séance par la fenêtre du
      rendez-vous, son bilan (shared/bilans), sa fiche.

   RIEN NE S'ENCAISSE ICI. Le suivi lit les vrais versements (l'acompte reçu,
   les factures de sa séance) ; « Encaisser » ouvre son rendez-vous, où
   l'argent se reçoit comme partout.

   SON TÉLÉPHONE EN DIRECT (lot 2, 18 décembre 2026). « Ouvrir sur son
   téléphone » pose ses propositions sur une pièce (le devis, vide de lignes)
   et lui donne son lien : c'est Le Devis en direct (shared/devis-en-direct),
   dont chaque « modèle » est ici une proposition entière. Elle choisit,
   accepte, prend sa place, règle l'acompte sur sa page ; la fonction écrit la
   pièce, et cet écran la suit (son choix, sa place). Ce que son téléphone a
   écrit ne se réécrit pas d'ici : « Remettre le bilan » n'y touche plus.
   La règle du 17 novembre tient : pas de lien sans rendez-vous du jour ni
   venue honorée.

   LE CARNET DES CONSULTATIONS (lot 2c, 18 décembre 2026). Chaque
   consultation s'écrit aussi au Trône, une ligne par tête et par jour
   (shared/consultations-rubis) : choisir la tête sur un autre poste reprend
   sa consultation du jour et ce qu'elle a écrit (le même devis, jamais un
   second) ; ce qui ne change pas d'une venue à l'autre revient prérempli,
   « Sa fiche » ; sa dernière consultation se dit dans sa carte.

   L'ARCHIVE (23 décembre 2026). Une consultation d'un autre jour se rouvre
   depuis la fiche cliente (« Rouvrir », `?jour=`) ou d'un toucher sur
   « Dernière consultation » dans sa carte : l'écran travaille alors sur ce
   jour-là (`jourC`) — la même ligne du carnet, le même devis retouché, le
   bilan daté du jour d'origine — et le dit en bandeau ; « Revenir à
   aujourd'hui » rend la consultation du jour.

   CE QUI N'EST PAS ENCORE BRANCHÉ ne s'affiche pas : l'onglet « Son écran »
   de la maquette (son vrai téléphone le remplace), la relance qui part seule
   (lot suivant). L'écran ne promet que ce qui existe. */

/** La consultation en cours sur ce poste : elle survit à un rechargement. */
const brouillonStore = createStore<EtatRubis>('mnd_rubis_brouillon', ETAT_INITIAL);

/** Ce qui a été écrit pour une tête, ce jour : la consultation reprise ne
    crée pas un second devis, elle retouche le premier. */
type Ecrit = {
  signature: string; clientId: string; devisId?: string; devisNumero?: string; devisRemis?: boolean;
  bilanId?: string; bilanNumero?: string; note?: string; rdvId?: string; code?: string; whatsapp?: string;
  /** la fiche est née de cette consultation (une fiche prise au carnet ne se renomme pas) */
  ficheCreee?: boolean;
  /** la fenêtre de la séance s'est déjà proposée d'elle-même, une fois */
  seanceProposee?: boolean;
  /** LES PROPOSITIONS EN PDF (24 décembre 2026) : ce que l'écran a montré, pour la fiche cliente */
  propositions?: PropositionsArchivees;
};
const ecritsStore = createStore<Record<string, Ecrit>>('mnd_rubis_ecrits', {});

/** Les prix de Rubis changés « pour toutes » : un réglage de la Maison. */
export const prixPourToutesStore = createStore<Record<string, number>>('mnd_rubis_prix', {});
bindDocument(prixPourToutesStore, 'mnd_rubis_prix');

/** Ce poste, pour le carnet des consultations : il ne reprend pas son propre écho. */
const posteStore = createStore<string>('mnd_rubis_poste', '');
const monPoste = (): string => {
  let p = posteStore.get();
  if (!p) { p = `poste-${uid()}`; posteStore.set(p); }
  return p;
};

/** LA CONSULTATION ROUVERTE (23 décembre 2026) : une tête et un autre jour que
    celui-ci, repris depuis la fiche ou la carte ; l'écran travaille alors sur
    ce jour-là. Elle survit à un rechargement, et se referme dès qu'une autre
    tête s'assoit ou par « Revenir à aujourd'hui ». */
const rouverteStore = createStore<{ clientId: string; jour: string } | null>('mnd_rubis_rouverte', null);

const CLE_NOUVELLE = 'nouvelle';
const sansAccent = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const nettoie = (t: string) => t.normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '');
const dateDe = (iso: string) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12);
const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const joursEntre = (a: string, b: string) => Math.round((dateDe(b).getTime() - dateDe(a).getTime()) / 86_400_000);
const jourEcrit = (iso: string) => dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const jourLong = (iso: string) => dateDe(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
/** « mercredi 28 octobre 2026 » : la date que la raison d'une place refusée dit, avec son année. */
const jourDitDuBilan = (iso: string) => dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** Le calendrier dans la ligne du bilan regarde quatre semaines. */
const JOURS_DU_CALENDRIER = 28;

/** Le code de la Maison, tel que le moteur le lit. */
const promoDe = (c: CodePromo, maintenant: number) => {
  const fin = new Date(c.expireLe);
  const j = estUtilise(c) || estExpire(c, new Date(maintenant).toISOString())
    ? -1
    : Math.max(0, joursEntre(isoDe(new Date(maintenant)), isoDe(fin)));
  return {
    code: c.code,
    ...(c.remisePct ? { pct: c.remisePct } : c.remiseXof ? { xof: c.remiseXof } : {}),
    j, h: heureDite(`${String(fin.getHours()).padStart(2, '0')}:${String(fin.getMinutes()).padStart(2, '0')}`),
  };
};

export default function LaConsultation() {
  const { branch, currency } = useBranch();
  const [S] = useStore(brouillonStore);
  const [ecrits] = useStore(ecritsStore);
  const [rouverte] = useStore(rouverteStore);
  const [prixM] = useStore(prixPourToutesStore);
  const [lignesRubis] = useConsultationsRubis();
  const [clients] = useClients();
  const [rdvs] = useAppointments();
  const [factures] = useInvoices();
  const [bilans] = useBilans();
  const [services, setServices] = useServices();
  const [produits] = useProducts();
  const [categories] = useCategories();
  const [bandes] = useModelBands();
  const [jeux] = useBandSets();
  const [blocages] = useBlocages();
  const [codes] = useCodesPromo();
  const byId = useServicesById();
  const direction = useEstDirection();
  const navigate = useNavigate();
  const { buildPdfData } = useLaPieceEnPdf();
  const [avis, setAvis] = useState('');
  const [seance, setSeance] = useState<{ devisId: string; initial: RdvInitial } | null>(null);
  const [rdvOuvert, setRdvOuvert] = useState<string | null>(null);
  /* LE JOUR SE CHANGE DEPUIS LE BILAN (24 décembre 2026) : une venue d'après ou la Retouche comprise
     à poser, par la fenêtre du rendez-vous (la seule porte de pose), préremplie. */
  const [venueAPoser, setVenueAPoser] = useState<{ devisId: string; semaine: number; titre: string; initial: RdvInitial } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /* Une nouvelle venue dont le numéro est déjà au carnet : sa fiche prise (son identifiant), ou « neuve » (une autre tête). */
  const [ficheChoisie, setFicheChoisie] = useState<Record<string, string>>({});

  /* L'ENTRÉE DEPUIS SON RENDEZ-VOUS DU JOUR (lot 4a) : `?cliente=<id>`, posé
     par le Carnet ou la fiche du rendez-vous. Elle s'assoit comme au toucher
     de sa carte, puis le paramètre s'efface. */
  const [params, setParams] = useSearchParams();
  const clienteDemandee = params.get('cliente') ?? '';
  /* L'ARCHIVE : `&jour=AAAA-MM-JJ` rouvre sa consultation de ce jour-là (la fiche cliente). */
  const jourDemande = params.get('jour') ?? '';

  const maintenant = Date.now();
  const aujourdhui = momentDuSalon(maintenant).jour;
  /* Le jour sur lequel l'écran travaille : celui-ci, ou celui d'une consultation rouverte.
     Il commande la clé des écrits, la ligne du carnet, le comptage, la note et le bilan ;
     les places, les rendez-vous du jour et le devis restent à ce jour-ci. */
  /* La veille remise reste la veille (24 décembre 2026) : le brouillon porte son jour ; sans lui, les jours déjà écrits pour cette tête parlent. */
  const joursDeSesEcrits = typeof S.client === 'string' ? joursEcritsDe(S.client, Object.keys(ecritsStore.get()), consultationsRubisStore.get()) : [];
  const jourC = jourDeLaConsultation(rouverte, S.client, aujourdhui, S, joursDeSesEcrits);
  const argent = (n: number) => fmtMoney(n, currency);
  const cleDuJour = (cle: string | number) => `${cle}|${jourC}`;
  /* Les écrits gardés sur ce poste : ceux de ce jour-ci, et ceux du jour rouvert. */
  const garde = (k: string) => k.endsWith(`|${aujourdhui}`) || k.endsWith(`|${jourC}`);

  /* ── Les clientes : celles du jour, celles qu'on cherche, celle qui est assise ── */
  const deLaBranche = useMemo(() => clients.filter((c) => c.branchId === branch.id), [clients, branch.id]);
  const duJour = useMemo(
    () => rdvs.filter((a) => a.branchId === branch.id && a.date === aujourdhui && a.status !== 'annulé').sort((a, b) => a.time.localeCompare(b.time)),
    [rdvs, branch.id, aujourdhui],
  );
  const q = sansAccent((S.recherche || '').trim());
  const chiffres = q.replace(/\D/g, '');
  const montrees = useMemo(() => {
    const ids: string[] = [];
    const ajoute = (id: string | undefined) => { if (id && !ids.includes(id)) ids.push(id); };
    duJour.forEach((a) => ajoute(a.clientId));
    if (q.length >= 2) {
      deLaBranche
        .filter((c) => sansAccent(c.name).includes(q) || (chiffres.length >= 4 && (c.phone ?? '').replace(/\D/g, '').includes(chiffres)))
        .slice(0, 12)
        .forEach((c) => ajoute(c.id));
    }
    if (typeof S.client === 'string' && S.client !== CLE_NOUVELLE) ajoute(S.client);
    if (clienteDemandee) ajoute(clienteDemandee);
    return ids;
  }, [duJour, deLaBranche, q, chiffres, S.client, clienteDemandee]);

  const clientes = useMemo(() => montrees.map((id) => {
    const c = deLaBranche.find((x) => x.id === id);
    if (!c) return null;
    const sien = (a: Appointment) => a.clientId === id;
    const rdvDuJour = duJour.find(sien);
    const sesFactures = factures.filter((f) => f.clientId === id);
    const achats = sesFactures
      .filter((f) => f.kind === 'facture' && f.status === 'payée')
      .flatMap((f) => f.lines.filter((l) => l.produitId).map((l) => ({ id: l.produitId as string, nom: l.label, jour: f.date })))
      .sort((a, b) => b.jour.localeCompare(a.jour));
    const vapo = achats.find((a) => a.id === 'pr-vapo-hydra-mist-350-ml');
    const dernier = bilans.filter((b) => b.clientId === id && b.jauges?.length).sort((a, b) => b.remisLe.localeCompare(a.remisLe))[0];
    const vivant = codesVivantsDe(codes, id, new Date(maintenant).toISOString(), branch.id).find((x) => !x.serviceId);
    const tete: TeteDuTrone = {
      id, nom: c.name, civ: appelDe(c),
      locks: c.lockCount, locksDeclarees: c.lockCountDeclare, longueur: c.longueur,
      comptages: (c.comptages ?? []).map((x) => ({ iso: x.iso, locks: x.locks, cm: x.longueurCm })),
      rythmeSemaines: c.rythmeSemaines, depuis: c.crownSince ?? c.since,
      venues: rdvs.filter((a) => sien(a) && a.status === 'honoré').map((a) => a.date),
      heureDuJour: rdvDuJour?.time, motDuJour: rdvDuJour?.note,
      consultationDuJour: !!rdvDuJour?.serviceIds.some((s) => s.startsWith('sv-koko')),
      dernierBilan: dernier ? { jour: dernier.date, jauges: dernier.jauges } : null,
      dernierAchat: achats[0] ? { nom: achats[0].nom, jour: achats[0].jour } : null,
      vapoVieux: !!vapo && joursEntre(vapo.jour, aujourdhui) > 90,
      devisEnAttente: sesFactures.filter((f) => f.kind === 'devis' && (f.status === 'envoyée' || f.status === 'estimé' || f.status === 'à valider')).length,
      promo: vivant ? promoDe(vivant, maintenant) : null,
      /* Le carnet (lot 2c) : ce que ses consultations passées savent, et la dernière. */
      sait: ceQueSaFicheSait(lignesRubis, id, aujourdhui),
      derniereConsultation: derniereConsultationDite(lignesRubis, id, aujourdhui),
    };
    return clienteDeRubis(tete, aujourdhui);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }).filter((x): x is Record<string, unknown> => !!x), [montrees, deLaBranche, duJour, factures, bilans, codes, rdvs, aujourdhui, branch.id, lignesRubis]);

  /* ── Le Catalogue, chiffré pour SA tête : les prix de la Caisse ── */
  const assise = typeof S.client === 'string' && S.client !== CLE_NOUVELLE ? deLaBranche.find((c) => c.id === S.client) : undefined;
  const locksVoulues = S.bilan === 3 ? Math.max(0, Math.round(Number((S.rep as Record<string, unknown> | undefined)?.f4_cible) || 0)) : 0;
  const locksAReprendre = S.bilan === 0 ? Math.max(0, Math.round(Number((S.rep as Record<string, unknown> | undefined)?.f4_passage) || 0)) : 0;
  const D: DonneesRubis = useMemo(() => {
    const tarif = (lg: 'court' | 'mi-long' | 'long', compte: number | null = S.locks) => pricingOf(
      { ...(assise ?? { priceCoef: 1 }), lockCount: compte ?? undefined, longueur: lg } as Parameters<typeof pricingOf>[0],
      bandes, jeux, categories,
    );
    /* Réparer ou recommencer : la création se compte sur les locks VOULUES ; le défaisage, le lavage, le détox et la
       reprise sur celles qu'elle porte aujourd'hui — le même compte par « Comparer » et par « Recommencer »
       (`compteDeLaFiche`, revue du 23 décembre 2026). */
    const tarifDe = (f: Service, lg: 'court' | 'mi-long' | 'long') => tarif(lg, compteDeLaFiche(f.code, { locks: S.locks, voulues: locksVoulues, portees: locksAReprendre }) ?? null);
    const sources = {
      fiches: services, produits,
      prix: (f: Service, lg: 'court' | 'mi-long' | 'long') => personalPriceXof(f, tarifDe(f, lg), services, produits),
      duree: (f: Service, lg: 'court' | 'mi-long' | 'long') => personalDurationMin(f, tarifDe(f, lg)),
      /* La reprise du nouveau départ, sur les locks voulues (Yéman, 23 décembre 2026). */
      prixVoulu: (f: Service, lg: 'court' | 'mi-long' | 'long') => {
        const n = compteDeLaRepriseVoulue(f.code, locksVoulues);
        return n ? personalPriceXof(f, tarif(lg, n), services, produits) : undefined;
      },
      stock: (p: (typeof produits)[number]) => p.stock,
      duCalibre: (cat: string) => services.find((x) => x.categoryId === cat && !x.archived && servesBand(x, bandForService(x, tarif('court')))),
    };
    /* Les lignes que Rubis connaît commandent ; tout le reste du Catalogue et de la Gamme
       n'entre que dans la Sur mesure, à la main (lot 5). */
    const L = { ...lignesLibresDeRubis<Service, (typeof produits)[number]>(sources), ...lignesDeRubis<Service, (typeof produits)[number]>(sources) };
    return { L, C: BLOCS_COMMUNS_RUBIS, F: FICHES_RUBIS };
  }, [services, produits, categories, bandes, jeux, assise, S.locks, locksVoulues, locksAReprendre]);

  /* ── Les places : trois, lues à l'agenda pour la durée de sa séance ── */
  const sieges = Math.max(0, branch.seats ?? 0);
  const cachePlaces = useRef<{ cle: string; places: { d: Date; h: string; iso: string; heure: string }[]; duree: number }>({ cle: '', places: [], duree: 0 });
  /* `durees` : la plus longue séance d'abord. Un nouveau départ (défaire, puis recréer) peut dépasser une journée :
     sans aucune place pour lui, on cherche pour la séance suivante, au lieu de ne rien offrir du tout. */
  const troisPlaces = (demande: { loin: number; essai: boolean }, durees: readonly number[]) => {
    const cle = [demande.loin, demande.essai, durees.join('.'), aujourdhui, rdvs.length, blocages.length, sieges].join('|');
    if (cachePlaces.current.cle === cle) return cachePlaces.current.places;
    const minutes = momentDuSalon(maintenant).minutes;
    const places: { d: Date; h: string; iso: string; heure: string }[] = [];
    let dureeTenue = 0;
    for (const dureeMin of durees) {
    dureeTenue = dureeMin;
    let iso = addDaysISO(aujourdhui, 2 + 8 * demande.loin + (demande.essai ? 7 : 0));
    for (let i = 0; i < 60 && places.length < 3; i++, iso = addDaysISO(iso, 1)) {
      const avant = places[places.length - 1];
      if (avant && joursEntre(avant.iso, iso) < (places.length === 1 ? 2 : 4)) continue;
      const jour = iso;
      const occupes: Occupant[] = rdvs
        .filter((a) => a.branchId === branch.id && a.date === jour && a.status !== 'annulé')
        .map((a) => ({ maitre: a.master, debutMin: timeToMin(a.time), dureeMin: apptDurationMin(a, byId) }));
      const p = placesDuJour({
        iso: jour, aujourdhui, maintenantMin: minutes, ouverture: openingForIso(jour), durationMin: dureeMin,
        occupes, bloques: plagesBloquees(blocages, branch.id, jour, ''), sieges,
      });
      if (p.ferme || !p.heures.length) continue;
      const voulue = places.length === 1 ? '14:00' : '10:00';
      const heure = p.heures.find((h) => h >= voulue) ?? p.heures[0];
      places.push({ d: dateDe(jour), h: heureDite(heure), iso: jour, heure });
    }
    if (places.length) break;
    }
    cachePlaces.current = { cle, places, duree: dureeTenue };
    return places;
  };

  /* ── Les vrais versements de sa séance : l'acompte reçu, puis ses factures ── */
  const ecrit: Ecrit | undefined = S.client != null ? ecrits[cleDuJour(S.client)] : undefined;
  const devisEcrit = ecrit?.devisId ? factures.find((f) => f.id === ecrit.devisId) : undefined;
  /* Sa séance : le rendez-vous né du devis. Un devis ouvert sur son téléphone porte
     déjà le rendez-vous du fauteuil (`apptId`), qui n'est pas sa séance (seanceDuDevis). */
  const rdvDeLaSeance = devisEcrit ? seanceDuDevis(devisEcrit, rdvs) : undefined;
  /* SON TÉLÉPHONE : le lien de son devis, et ce qu'elle y a fait. */
  const lien = devisEcrit?.lienDuDevis;
  const parElle = !!lien?.valideLe;
  const saPlace = lien?.place?.jour && lien.place.heure ? lien.place : null;
  const acompteEnLigne = lien?.paiement?.moyen === 'en-ligne' ? Math.max(0, lien.paiement.montantXof) : 0;
  const versements = useMemo(() => {
    const v: { x: number; m: string; dit: string }[] = [];
    /* L'acompte réglé sur sa page est sur le devis ; celui du comptoir, sur son rendez-vous. Jamais les deux. */
    if (acompteEnLigne > 0) v.push({ x: acompteEnLigne, m: 'especes', dit: 'Acompte réglé en ligne' });
    if (!rdvDeLaSeance) return v;
    if (!acompteEnLigne && rdvDeLaSeance.depositConfirmed && (rdvDeLaSeance.depositXof ?? 0) > 0) v.push({ x: rdvDeLaSeance.depositXof as number, m: 'especes', dit: 'Acompte reçu' });
    factures
      .filter((f) => f.kind === 'facture' && f.apptId === rdvDeLaSeance.id)
      /* L'acompte monté sur la facture de la séance est celui d'au-dessus : il ne se compte pas deux fois. */
      .forEach((f) => (f.payments ?? []).forEach((p) => { if (p.amountXof > 0 && p.method !== 'Acompte') v.push({ x: p.amountXof, m: 'especes', dit: p.method }); }));
    return v;
  }, [rdvDeLaSeance, factures, acompteEnLigne]);

  /* ── LE CARNET (lot 2c) : ce qu'une ligne a écrit, appris par ce poste ── */
  const reunisLesEcrits = (ligne: ConsultationRubis) => {
    if (!ligne.ecrit) return;
    const cle = cleDuJour(ligne.clientId);
    const local = ecritsStore.get()[cle] as Record<string, unknown> | undefined;
    const apprend = Object.entries(ligne.ecrit).some(([k, x]) => x !== undefined && x !== null && x !== '' && (local?.[k] === undefined || local[k] === null || local[k] === ''));
    if (!apprend) return;
    const r = ecritsReunis(local, ligne.ecrit) ?? {};
    ecritsStore.set((prev) => ({ ...prev, [cle]: { signature: '', clientId: ligne.clientId, ...r } as Ecrit }));
  };
  const repriseDeLaLigne = (ligne: ConsultationRubis) => repriseDite(ligne, monPoste(), momentDuSalon(Date.parse(ligne.commenceeLe)).minutes);

  /* ── L'ARCHIVE (23 décembre 2026) : rouvrir une consultation d'un autre jour ──
     Son état revient tel quel, ce qu'elle a écrit aussi (son devis), et l'écran
     travaille sur ce jour-là. La ligne garde son jour ; une retouche note sa date. */
  const rouvre = (ligne: ConsultationRubis) => {
    rouverteStore.set({ clientId: ligne.clientId, jour: ligne.jour });
    if (ligne.ecrit) {
      const cle = `${ligne.clientId}|${ligne.jour}`;
      const local = ecritsStore.get()[cle] as Record<string, unknown> | undefined;
      const r = ecritsReunis(local, ligne.ecrit) ?? {};
      ecritsStore.set((prev) => ({ ...prev, [cle]: { signature: '', clientId: ligne.clientId, ...r } as Ecrit }));
    }
    brouillonStore.set((prev) => ({ ...ETAT_INITIAL, ...etatRepris(prev as Record<string, unknown>, ligne) }) as EtatRubis);
    setAvis(rouvertureDite(ligne.jour));
  };
  /* « Revenir à aujourd'hui » : la consultation rouverte se referme (elle est au
     carnet), et la tête se rassoit pour ce jour-ci, comme au toucher de sa carte. */
  const revientAAujourdhui = () => {
    const id = typeof S.client === 'string' ? S.client : '';
    rouverteStore.set(null);
    brouillonStore.set((prev) => ({ ...ETAT_INITIAL, recherche: prev.recherche ?? '', onglet: prev.onglet ?? 0, brouillons: prev.brouillons ?? {} }) as EtatRubis);
    setAvis('');
    const elle = (clientes as Array<{ cle?: unknown }>).find((x) => x.cle === id);
    if (!elle) return;
    const m = asseoirLaCliente(brouillonStore.get(), elle as { cle: string; locks?: unknown; longueur?: unknown });
    if (m) pose(m);
  };

  /* ── Le moteur ── */
  const pose = (morceau: Record<string, unknown>) => {
    let m = { ...morceau };
    /* Le jour du brouillon : posé quand une tête s'assoit, effacé quand elle se lève. */
    if ('client' in m) m = { ...m, jour: m.client == null ? null : jourC };
    let reprise = '';
    setAvis('');
    /* L'onglet « Son écran » n'existe pas encore ici : on reste sur le devis. */
    if (m.onglet === 2) m = { ...m, onglet: 0 };
    /* Un prix « pour toutes » est un réglage de la Maison : la direction seule. */
    if ('prixM' in m) {
      if (direction) {
        /* Lot 4b : un prix qui a sa fiche s'écrit au Catalogue, d'où toute la
           Maison le lit (Caisse, rendez-vous, Facturation) ; le document ne
           garde que ce qui n'a pas encore de fiche. */
        const voulus = (m.prixM ?? {}) as Record<string, number>;
        const aLaFiche: Record<string, number> = {};
        const sansFiche: Record<string, number> = {};
        const dits: string[] = [];
        for (const [cle, xof] of Object.entries(voulus)) {
          const f = ficheDeLaCle(cle, services);
          if (f && !f.archived && typeof xof === 'number') {
            if (f.priceXof !== xof || f.prixParLongueur || (f.tarifMode === 'lock' && f.ratePerLock !== xof)) { aLaFiche[f.id] = xof; dits.push(`${f.name} à ${argent(xof)}`); }
          } else sansFiche[cle] = xof;
        }
        if (Object.keys(aLaFiche).length) {
          setServices((prev) => prev.map((x) => {
            if (!(x.id in aLaFiche)) return x;
            if (x.tarifMode === 'lock') return { ...x, priceXof: aLaFiche[x.id], ratePerLock: aLaFiche[x.id] };
            const { prixParLongueur: _l, ...fixe } = x;
            return { ...fixe, priceXof: aLaFiche[x.id] };
          }));
          setAvis(`Au Catalogue : ${dits.join(', ')}, pour toutes.`);
        }
        prixPourToutesStore.set(sansFiche);
      } else setAvis('Un prix pour toutes : la direction seule. Pour elle, changez-le sur sa réponse.');
      const { prixM: _p, ...reste } = m; m = reste;
    }
    /* L'argent ne se reçoit pas ici : « Encaisser » ouvre son rendez-vous. */
    if ('pan' in m || 'vers' in m) {
      if (m.pan) ouvreLaSeance();
      const { pan: _a, vers: _b, ...reste } = m; m = reste;
    }
    /* Le mot part vraiment, ou l'écran dit pourquoi il n'est pas parti. */
    if (m.envoye === true) {
      void envoieLeMot();
      const { envoye: _e, ...reste } = m; m = reste;
    }
    /* SON TÉLÉPHONE A PARLÉ : son choix validé et sa place prise sont sur la pièce,
       l'écran ne les change plus d'un toucher (« Rouvrir ses choix » le fait). */
    if (parElle && !('client' in m)) {
      if ('issue' in m || 'choix' in m) {
        const { issue: _i, choix: _c, motif: _m, date: _d, ...reste } = m; m = reste;
        setAvis('Elle a validé sur son téléphone. Pour changer : « Rouvrir ses choix ».');
      }
      if ('date' in m && saPlace) {
        const { date: _d, ...reste } = m; m = reste;
        setAvis('Sa place est prise sur son téléphone.');
      }
    }
    /* Une autre tête s'assoit : la nouvelle venue d'avant n'est plus « la » nouvelle. */
    if ('client' in m && m.client !== brouillonStore.get().client) {
      ecritsStore.set((prev) => { const suite = { ...prev }; delete suite[cleDuJour(CLE_NOUVELLE)]; return suite; });
      /* Une autre tête : la consultation rouverte se referme, l'écran revient à ce jour-ci. */
      if (rouverteStore.get() && rouverteStore.get()?.clientId !== m.client) rouverteStore.set(null);
      /* LE CARNET : sa consultation du jour, menée plus tôt ici ou sur un autre
         poste, reprend où elle en était, avec ce qu'elle a écrit (son devis). */
      if (typeof m.client === 'string' && m.client !== CLE_NOUVELLE) {
        const ligne = repriseDuJour(consultationsRubisStore.get(), m.client, aujourdhui);
        if (ligne) {
          reunisLesEcrits(ligne);
          const candidat = { ...brouillonStore.get(), ...m } as Record<string, unknown>;
          if (etatAReprendre(candidat, ligne)) {
            /* La remise à zéro du moteur d'abord (ses clés d'écran), puis l'état repris. */
            m = { ...m, ...etatRepris(candidat, ligne) };
            reprise = repriseDeLaLigne(ligne);
          }
        }
      }
    }
    if (Object.keys(m).length) brouillonStore.set((prev) => ({ ...prev, ...m }) as EtatRubis);
    if (reprise) setAvis(reprise);
  };

  /* Elle arrive de son rendez-vous du jour (lot 4a) : elle s'assoit, une fois,
     comme au toucher de sa carte ; son brouillon et sa consultation du jour
     reprennent s'ils existent. */
  useEffect(() => {
    if (!clienteDemandee) return;
    const elle = (clientes as Array<{ cle?: unknown; locks?: unknown; longueur?: unknown }>).find((x) => x.cle === clienteDemandee);
    if (!elle && clients.length === 0) return; /* le carnet n'est pas encore lu */
    /* L'ARCHIVE : un autre jour demandé, sa ligne pas encore lue sur ce poste → on attend le carnet. */
    const unAutreJour = !!jourDemande && jourDemande !== aujourdhui;
    const ligne = elle && unAutreJour ? consultationsRubisStore.get().find((c) => c.id === idDeLaConsultation(clienteDemandee, jourDemande)) : undefined;
    if (elle && unAutreJour && !ligne && lignesRubis.length === 0) return;
    if (elle && ligne) {
      rouvre(ligne);
    } else if (elle) {
      const m = asseoirLaCliente(brouillonStore.get(), elle as { cle: string; locks?: unknown; longueur?: unknown });
      if (m) pose(m);
      if (unAutreJour) setAvis(`Pas de consultation du ${jourLong(jourDemande)} au carnet : voici celle d’aujourd’hui.`);
    } else {
      setAvis('Cette cliente n’est pas au carnet de cette Maison : cherchez-la par son nom.');
    }
    const suite = new URLSearchParams(params);
    suite.delete('cliente');
    suite.delete('jour');
    setParams(suite, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteDemandee, clients.length, lignesRubis.length]);

  /* La consultation qu'elle a prise : celle que ce devis tient déjà, sinon la plus récente encore libre (30 jours). */
  const laConsultationPrise = (() => {
    if (!assise) return 0;
    const id = rdvs.find((a) => !!ecrit?.devisId && a.deduitSur === ecrit.devisId)?.id ?? regardPrisParLeDevis(rdvs, { clientId: assise.id, aujourdhui });
    const sv = rdvs.find((a) => a.id === id)?.serviceIds.map((s) => byId.get(s)).find((x) => !!x && REGARDS.includes(x.id));
    return sv?.priceXof ?? 0;
  })();
  /* ── LE JOUR SE CHANGE DEPUIS LE BILAN (24 décembre 2026) : la fenêtre du rendez-vous, la seule porte de pose,
     sur le rendez-vous posé tel quel ; sinon la séance par « Planifier la séance », la Retouche comprise ou la
     semaine N préremplies au jour compté — et, depuis le calendrier de la ligne, à l'heure choisie (`place`). ── */
  type VenueDuSuivi = { semaine: number; retouche?: boolean; rdvId?: string; iso?: string };
  const ouvreLaVenueA = (venue: VenueDuSuivi, place?: { date: string; time: string }) => {
    if (!devisEcrit) return;
    const d = invoicesStore.get().find((i) => i.id === devisEcrit.id);
    if (!d) return;
    const tous = appointmentsStore.get();
    if (venue.rdvId && tous.some((a) => a.id === venue.rdvId && a.status !== 'annulé')) { setRdvOuvert(venue.rdvId); return; }
    const seance = seanceDuDevis(d, tous);
    const auJour = place ?? (venue.iso ? { date: venue.iso } : {});
    if (venue.retouche) {
      setVenueAPoser({ devisId: d.id, semaine: 0, titre: 'Poser la Retouche comprise', initial: {
        clientId: d.forClientId ?? d.clientId, serviceIds: [RETOUCHE_ADULTE], note: `Retouche comprise · devis ${d.number}.`,
        ...auJour, ...(seance?.master ? { master: seance.master } : d.master ? { master: d.master } : {}),
      } });
      return;
    }
    if (venue.semaine <= 0) { proposeLaSeance(d.id, place); return; }
    if (!seance) { setAvis('Posez d’abord la séance : les venues d’après se comptent depuis elle.'); return; }
    const deja = venueDuDevis(d, tous, venue.semaine);
    if (deja) { setRdvOuvert(deja.id); return; }
    setVenueAPoser({ devisId: d.id, semaine: venue.semaine, titre: `Poser la venue · semaine ${venue.semaine}`, initial: {
      ...venueDuDevisAPoser(d, venue.semaine, (nom) => services.find((s) => s.name === nom)?.id, { seance, aujourdhui }),
      ...auJour,
    } });
  };

  /* ── LE CALENDRIER DANS LA LIGNE (Yéman, 25 décembre 2026 : « Pourquoi pas le calendrier directement dans la
     ligne ? ») : les jours autour de la venue où il reste une place pour elle, puis les heures libres du jour,
     par la règle de pose du comptoir (placesDuJour : l'ouverture, les murs, les fauteuils, le maître, la tête
     lourde, la grâce de la fermeture). Le rendez-vous posé se déplace comme au Calendrier : jugé ici, relu à la
     base, écrit par modification (deplaceAvecLeFoyer). Une venue pas encore posée ouvre la fenêtre du
     rendez-vous, la seule porte de pose, préremplie du jour et de l'heure : il ne reste qu'à poser. ── */
  const lourdeDuRdv = (a: Appointment) => teteLourde((a as { locksAnnonces?: unknown }).locksAnnonces) || teteLourde(clients.find((c) => c.id === a.clientId)?.lockCount);
  const ceQuOnJuge = (venue: VenueDuSuivi): { rdv?: Appointment; durationMin: number; maitre?: string; lourde: boolean; sauf: string[] } | null => {
    if (!devisEcrit) return null;
    const d = invoicesStore.get().find((i) => i.id === devisEcrit.id);
    if (!d) return null;
    const tous = appointmentsStore.get();
    const rdv = venue.rdvId ? tous.find((a) => a.id === venue.rdvId && a.status !== 'annulé') : undefined;
    if (rdv) return { rdv, durationMin: apptDurationMin(rdv, byId), maitre: rdv.master || undefined, lourde: lourdeDuRdv(rdv), sauf: [rdv.id] };
    const seance = seanceDuDevis(d, tous);
    const maitre = seance?.master || d.master || undefined;
    const lourde = teteLourde(clients.find((c) => c.id === (d.forClientId ?? d.clientId))?.lockCount);
    if (venue.retouche) return { durationMin: dureeDuRendezVous({ serviceIds: [RETOUCHE_ADULTE] }, byId), maitre, lourde, sauf: [] };
    if (venue.semaine <= 0 || !seance) return { durationMin: dureesDesSeances[0] ?? 120, maitre, lourde, sauf: [] };
    const aPoser = venueDuDevisAPoser(d, venue.semaine, (nom) => services.find((s) => s.name === nom)?.id, { seance, aujourdhui });
    return { durationMin: dureeDuRendezVous({ serviceIds: aPoser.serviceIds ?? [] }, byId), maitre, lourde, sauf: [] };
  };
  const occupesDuJour = (iso: string, sauf: readonly string[]) => occupantsDuJour(rdvs.filter((a) => a.branchId === branch.id), iso, { sauf, dureeDe: (a) => apptDurationMin(a, byId), locksDe: (id) => clients.find((c) => c.id === id)?.lockCount });
  const joursLibresDeLaVenue = (venue: VenueDuSuivi): { iso: string; heures: string[] }[] => {
    const j = ceQuOnJuge(venue);
    if (!j) return [];
    const minutes = momentDuSalon(maintenant).minutes;
    /* Une semaine avant le jour de la venue (jamais avant aujourd'hui), quatre semaines en tout. */
    const depuis = venue.iso && venue.iso > aujourdhui ? addDaysISO(venue.iso, -7) : aujourdhui;
    let iso = depuis > aujourdhui ? depuis : aujourdhui;
    const out: { iso: string; heures: string[] }[] = [];
    for (let i = 0; i < JOURS_DU_CALENDRIER; i++, iso = addDaysISO(iso, 1)) {
      const p = placesDuJour({
        iso, aujourdhui, maintenantMin: minutes, ouverture: openingForIso(iso), durationMin: j.durationMin,
        occupes: occupesDuJour(iso, j.sauf), bloques: plagesBloquees(blocages, branch.id, iso, j.maitre ?? ''),
        sieges, maitre: j.maitre, lourde: j.lourde,
      });
      if (!p.ferme && !p.passe && p.heures.length) out.push({ iso, heures: p.heures });
    }
    return out;
  };
  const deplaceDepuisLeBilan = async (rdv: Appointment, iso: string, heure: string, j: { durationMin: number; maitre?: string; lourde: boolean }) => {
    if (rdv.date === iso && rdv.time === heure) return;
    if (!peutGlisser(rdv)) { setAvis(RAISON_DU_RITUEL_HONORE); return; }
    /* Un foyer se déplace tête par tête, chacune à son fauteuil : dans sa fenêtre. */
    if (rdv.foyerId) { setAvis('Ce rendez-vous est dans un foyer : son jour se change dans sa fenêtre.'); setRdvOuvert(rdv.id); return; }
    const verdict = jugeLaPlace({
      heure, durationMin: j.durationMin, ouverture: openingForIso(iso), occupes: occupesDuJour(iso, [rdv.id]),
      bloques: plagesBloquees(blocages, branch.id, iso, j.maitre ?? ''), sieges, maitre: j.maitre, lourde: j.lourde,
      depassementMin: depassementDeLaFermeture(iso, aujourdhui),
    });
    if (!verdict.libre) {
      const r = ditLaPlace(verdict, { heure, maitre: j.maitre, jourDit: jourDitDuBilan(iso), sansIssue: true });
      setAvis(`${r?.texte ?? 'Cette place ne tient pas.'} Le rendez-vous reste à sa place.`);
      return;
    }
    setAvis('La place se vérifie à la base…');
    const lu = await litLesPlacesALaBase(branch.id, iso);
    let note = '';
    if (lu.lu) {
      const vb = laPlaceALaBase({ creneaux: lu.creneaux, iso, heure, durationMin: j.durationMin, sieges, maitre: j.maitre, lourde: j.lourde, retirer: [{ jour: rdv.date, maitre: rdv.master ?? '', debut: rdv.time }] });
      if (!vb.libre) { setAvis(`${ditLaBase(vb, { heure, maitre: j.maitre, jourDit: jourDitDuBilan(iso) }) ?? 'La base voit cette place prise.'} Le rendez-vous reste à sa place.`); return; }
    } else if (lu.pourquoi === 'hors-ligne') note = ` ${JUGE_SUR_CE_POSTE}`;
    const n = deplaceAvecLeFoyer(rdv, { date: iso, time: heure }, { lePrix: (r) => apptTotalXof(r, byId) });
    setAvis(n ? `Rendez-vous déplacé au ${jourEcrit(iso)} à ${heureDite(heure)}.${note}` : 'Il vient d’être repris ailleurs : rouvrez-le pour voir sa place.');
  };
  const poseLeJour = (venue: VenueDuSuivi, iso: string, heure: string) => {
    const j = ceQuOnJuge(venue);
    if (!j) return;
    if (j.rdv) { void deplaceDepuisLeBilan(j.rdv, iso, heure, j); return; }
    ouvreLaVenueA(venue, { date: iso, time: heure });
  };

  const ctxDeBase: Omit<ContexteRubis, 'places'> = {
    maintenant, pose, clientes: clientes as unknown as ContexteRubis['clientes'], cleNouvelle: CLE_NOUVELLE,
    numero: ecrit?.bilanNumero ?? '', devise: DEVISE_COMPLETE,
    ferme: (d) => openingForIso(isoDe(d)).closed,
    lisLeCode: (code, cl) => {
      const c = codes.find((x) => x.branchId === branch.id && !x.serviceId && nettoie(x.code) === code);
      return c ? { promo: promoDe(c, maintenant), aElle: !!cl && c.clientId === cl.cle } : null;
    },
    ...(ecrit?.devisId ? { versements } : {}),
    /* La consultation réglée se lit au Catalogue : pas de fiche, rien à déduire. */
    consultation: (fid) => {
      const sv = fid ? byId.get(REGARD_DU_BILAN[fid] ?? '') : undefined;
      return sv && !sv.archived ? sv.priceXof : 0;
    },
    consultationPrise: laConsultationPrise,
    /* La remise d'une ligne au-delà de 49 % : la direction seule (L36). */
    direction,
    /* LES PROPOSITIONS EN PDF (24 décembre 2026) : chaque carte, et « Écrit dans le Trône », l'ouvrent. */
    pdfDeLaProposition: (rang) => ouvreLaPropositionEnPdf(rang),
    /* LE PROGRAMME LIT LE CARNET : les venues de son devis déjà posées (la semaine N), et sa Retouche comprise. */
    /* L'acompte attend son oui : dit oui sur son téléphone, ou un versement déjà reçu. */
    ouiAuDevis: !!(lien && (lien.accepteLe || lien.valideLe || lien.place || lien.paiement)) || !!devisEcrit?.choixDeLaCliente || versements.some((x) => x.x > 0),
    /* L'acompte à sa main (26 décembre 2026) : réglé sur sa page ou reçu au comptoir, le taux se fige. */
    acompteRegle: !!lien?.paiement || versements.some((x) => x.x > 0),
    venuesPosees: venuesPoseesDuDevis(devisEcrit ? { id: devisEcrit.id, clientId: devisEcrit.clientId } : null, rdvs, aujourdhui),
    /* LE JOUR SE CHANGE DEPUIS LE BILAN (Yéman, 24 décembre 2026) : la date d'une venue ouvre la fenêtre du
       rendez-vous — le rendez-vous posé tel quel ; sinon la séance par « Planifier la séance », la Retouche
       comprise ou la semaine N préremplies au jour compté, la Maison choisit l'heure et la place. */
    ...(devisEcrit ? {
      ouvreLaVenue: (venue: VenueDuSuivi) => ouvreLaVenueA(venue),
      /* LE CALENDRIER DANS LA LIGNE (25 décembre 2026) : les jours et les heures de la règle de pose, le geste. */
      joursLibresDeLaVenue,
      poseLeJour,
    } : {}),
    /* LES TIGES AU CATALOGUE (24 décembre 2026) : la direction ouvre la fiche de la taille, ou la crée quand elle
       manque ; le brouillon reste, l'enregistrement la ramène ici avec le prix de la fiche. */
    ...(direction ? { auCatalogue: (cle: string, fiche: string | null) => navigate(`/catalogue?${new URLSearchParams({ ...(fiche ? { fiche } : {}), cle, retour: '/la-consultation' }).toString()}`) } : {}),
    /* L'ARCHIVE : « Dernière consultation », dans sa carte, rouvre la dernière d'un toucher. */
    rouvre: (clientId) => {
      const derniere = sesConsultationsPassees(consultationsRubisStore.get(), clientId, aujourdhui)[0];
      if (derniere) rouvre(derniere);
    },
  };
  /* Un prix « pour toutes » gardé avant sa fiche ne la recouvre pas : la fiche commande (lot 4b). */
  const prixMSansFiche = Object.fromEntries(Object.entries(prixM).filter(([cle]) => !ficheDeLaCle(cle, services)));
  const Savec: EtatRubis = { ...S, prixM: prixMSansFiche };
  /* La durée de la séance la plus longue des propositions : les trois places conviennent à toutes. */
  const dureesDesSeances = useMemo((): number[] => {
    if ((S.temps ?? 0) < 2 || S.bilan == null) return [120];
    const faits = vueRubis(Savec, D, { ...ctxDeBase, places: () => [] }).aEcrire as FaitsDeRubis;
    const durees = faits.propositions.map((p) => p.lignes.filter((l) => l.w === 0 && !l.produit && !l.deduit).reduce((s, l) => s + (l.minutes || 0), 0));
    const rangees = [...new Set(durees.map((m) => Math.max(30, Math.ceil(m / 15) * 15)))].sort((a, b) => b - a);
    return rangees.length ? rangees : [120];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, D, prixM]);
  /* La place prise sur son téléphone est l'une des trois, ou sa propre date : elle se montre alors en premier. */
  const lesPlaces = (demande: { loin: number; essai: boolean }) => {
    const trois = troisPlaces(demande, dureesDesSeances);
    if (!saPlace || trois.some((x) => x.iso === saPlace.jour && x.heure === saPlace.heure)) return trois;
    return [{ d: dateDe(saPlace.jour), h: heureDite(saPlace.heure), iso: saPlace.jour, heure: saPlace.heure }, ...trois.slice(0, 2)];
  };
  const v = vueRubis(Savec, D, { ...ctxDeBase, places: lesPlaces });
  const faits = v.aEcrire as FaitsDeRubis;
  const remis = !!(v.t3 || v.t4);

  /* ── ÉCRIRE : le devis, le bilan, la fiche. Une fois, puis retouché si la consultation est reprise. ── */
  const cible = (cle: string) => {
    const produit = produits.find((p) => p.id === cle);
    if (produit) return { produitId: produit.id, nom: produit.name };
    const f = ficheDeLaCle(cle, services);
    return f ? { serviceId: f.id, nom: f.name } : undefined;
  };
  /* LES PROPOSITIONS EN PDF (24 décembre 2026) : la proposition `rang`, telle que l'écran la montre, au papier de la
     Maison. Un devis de passage, jamais rangé ; le même gabarit que la pièce ; le fichier se télécharge. */
  const ouvreLaPropositionEnPdf = (rang: number) => {
    const a = propositionsAArchiver(faits);
    const cl = faits.cliente;
    if (!a || !cl) return;
    const nouvelle = !!cl.nouvelle;
    const piece = pieceDeLaProposition(a, rang, {
      cible, id: () => `il-${uid()}`, jour: jourC, branchId: branch.id,
      clientId: nouvelle ? '' : String(cl.cle), ...(nouvelle ? { clientNom: (S.nomN || '').trim() || cl.nom } : {}),
    });
    if (!piece) return;
    invoicePdf(papierDeLaProposition(buildPdfData(piece), a, rang, jourLong(jourC))).catch(() => setAvis('Le PDF n’a pas pu s’écrire.'));
  };
  const signature = remis && faits.faite ? JSON.stringify([
    faits.cliente?.cle, S.nomN, S.telN, S.homN, faits.fiche, faits.issue, faits.choix, faits.motif, faits.locks, faits.longueur, faits.recompte,
    faits.place?.iso, faits.place?.heure, faits.remise, faits.consultationDeduite, faits.reponses,
    faits.propositions.map((p) => [p.nom, p.net, p.lignes.map((l) => [l.id, l.n, l.xof, l.w])]),
  ]) : '';

  /* ── SON TÉLÉPHONE EN DIRECT (lot 2) ───────────────────────────────────
     L'offre : ses propositions telles que l'écran les montre, ses trois places,
     la consultation réglée, l'acompte. Elle se refait à chaque réponse changée. */
  const offre = useMemo(
    () => ((S.temps ?? 0) >= 2 && S.client != null && S.client !== CLE_NOUVELLE
      ? offreDeRubis(faits, { cible, jour: aujourdhui, places: lesPlaces(v.demandePlaces as { loin: number; essai: boolean }).map((x) => ({ jour: x.iso, heure: x.heure })) })
      : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [S, D, prixM, codes, aujourdhui, rdvs.length, blocages.length, saPlace?.jour, saPlace?.heure],
  );
  const empreinteDeLOffre = offre ? empreinteDe(offre) : '';
  /* La règle du 17 novembre : rien ne part chez elle sans rendez-vous du jour ni venue honorée. */
  const peutPartirChezElle = (clientId: string): boolean => {
    const sesRdvs = appointmentsStore.get().filter((a) => a.clientId === clientId);
    return sesRdvs.some((a) => a.status === 'honoré')
      || peutEtreRemisAuFauteuil({ kind: 'devis', clientId, auFauteuil: { le: new Date().toISOString() } }, { rdvs: sesRdvs, aujourdhui }).ok;
  };
  /* Pourquoi son téléphone ne s'ouvre pas : dit court, sur la carte. */
  const telephoneRetenu = lien ? ''
    : S.client === CLE_NOUVELLE ? 'Nouvelle venue sans rendez-vous : le devis reste à la Maison.'
      : !offre ? 'Il faut deux propositions.'
        : !peutPartirChezElle(String(S.client)) ? 'Pas de rendez-vous aujourd’hui : le devis reste à la Maison.'
          : devisEcrit && (devisEcrit.status === 'confirmé' || devisEcrit.status === 'payée') ? 'Sa séance est déjà posée.'
            : '';

  const ouvreSurSonTelephone = () => {
    if (!offre || !faits.cliente || faits.cliente.nouvelle || telephoneRetenu) return;
    const clientId = String(faits.cliente.cle);
    const cleE = cleDuJour(faits.cliente.cle);
    const deja = ecritsStore.get()[cleE];
    const existant = deja?.devisId ? invoicesStore.get().find((i) => i.id === deja.devisId) : undefined;
    if (existant?.lienDuDevis) return;
    if (existant && (existant.kind !== 'devis' || existant.status === 'confirmé' || existant.status === 'payée')) return;
    const par = quiEncaisse();
    const quand = new Date().toISOString();
    const jeton = jetonDuDevis(crypto.getRandomValues(new Uint8Array(14)));
    /* Son rendez-vous du jour : le fauteuil où le devis se donne (Le Devis en direct le suit par lui). */
    const duFauteuil = duJour.find((a) => a.clientId === clientId);
    /* LA PIÈCE NAÎT VIDE DE LIGNES : ses propositions sont dans l'offre, et c'est
       son choix, lui seul, qui devient la pièce (shared/devis-en-direct). */
    const champs: Partial<Invoice> = {
      lines: [], globalDiscountPct: 0, globalDiscountXof: 0, discountLabel: '', status: 'envoyée',
      lienDuDevis: { jeton, creeLe: quand, envoyeLe: quand },
      devisDuFauteuil: offreMarquee(offre),
      ...(duFauteuil ? { apptId: duFauteuil.id, ...(duFauteuil.master ? { master: duFauteuil.master } : {}) } : {}),
    };
    let piece: Invoice = existant
      ? { ...existant, ...champs }
      : { ...nouvelleFacture({ serie: 'MND-D', branchId: branch.id, clientId, status: 'envoyée', lines: [] }), ...champs, auFauteuil: { le: quand, ...(par ? { par } : {}) } };
    delete (piece as Partial<Invoice>).refus;
    delete (piece as Partial<Invoice>).choixDeLaCliente;
    piece = { ...piece, ...marqueDeLaRemise(piece, quand, par) };
    invoicesStore.set((prev) => (prev.some((i) => i.id === piece.id) ? prev.map((i) => (i.id === piece.id ? piece : i)) : [...prev, piece]));
    /* La pièce vide ne déduit plus rien : un Regard tenu par l'ancien devis redevient libre. */
    if (existant) tiensLeRegard(piece);
    ecritsStore.set((prev) => {
      const duJourSeul = Object.fromEntries(Object.entries(prev).filter(([k]) => garde(k)));
      return { ...duJourSeul, [cleE]: { ...(deja ?? { signature: '', clientId }), devisId: piece.id, devisNumero: piece.number, devisRemis: !!piece.remisLe } };
    });
    setAvis('Ses propositions sont prêtes : son QR, ou son WhatsApp.');
    /* LA RELANCE À TROIS JOURS (lot 2b) : déposée maintenant, elle part dans
       trois jours à 10 h si le devis attend encore sa réponse (le facteur le
       relit). Sans numéro, sans modèle approuvé ou sans réseau, rien ne se
       dépose : la carte « Relancer le devis » d'Aujourd'hui reste. */
    const fiche = clientsStore.get().find((c) => c.id === clientId);
    if (fiche?.phone) {
      const appel = appelDe(fiche);
      void deposeLaRelanceDuDevis({
        devisId: piece.id, jeton, branchId: branch.id, clientId, prenom: prenomDUsage(fiche) || appel, appel, numero: fiche.phone,
      });
    }
  };

  /* L'OFFRE SUIT LA CONSULTATION tant qu'elle n'a rien validé : une réponse changée
     refait les prix, la pièce reçoit l'offre neuve et sa marque. Sa page relit avant
     de valider (la fonction refuse une offre d'avant). Validée, l'offre ne bouge plus. */
  const offreRef = useRef(offre);
  offreRef.current = offre;
  const empreintePortee = devisEcrit?.lienDuDevis && !devisEcrit.lienDuDevis.valideLe ? empreinteDe(offrePortee(devisEcrit.devisDuFauteuil)) : '';
  useEffect(() => {
    if (!devisEcrit?.id || !empreintePortee || !empreinteDeLOffre || empreintePortee === empreinteDeLOffre) return undefined;
    const id = devisEcrit.id;
    const t = window.setTimeout(() => {
      const neuve = offreRef.current;
      if (!neuve) return;
      invoicesStore.set((prev) => prev.map((i) => (
        i.id === id && i.lienDuDevis && !i.lienDuDevis.valideLe ? { ...i, devisDuFauteuil: offreMarquee(neuve) } : i)));
    }, 1200);
    return () => window.clearTimeout(t);
  }, [devisEcrit?.id, empreintePortee, empreinteDeLOffre]);

  /* SES GESTES REVIENNENT À L'ÉCRAN : la proposition qu'elle a validée, la place qu'elle a prise. */
  const rangElle = parElle ? rangDeLaProposition(devisEcrit?.choixDeLaCliente?.modele, faits.propositions.length) : null;
  const indexDeSaPlace = saPlace
    ? lesPlaces(v.demandePlaces as { loin: number; essai: boolean }).findIndex((x) => x.iso === saPlace.jour && x.heure === saPlace.heure)
    : -1;
  useEffect(() => {
    if (!parElle) return;
    const m: Record<string, unknown> = {};
    if (rangElle != null && (S.issue !== 'choisit' || S.choix !== rangElle)) Object.assign(m, { issue: 'choisit', choix: rangElle, motif: null });
    if (indexDeSaPlace >= 0 && S.date !== indexDeSaPlace) m.date = indexDeSaPlace;
    if (Object.keys(m).length) brouillonStore.set((prev) => ({ ...prev, ...m }) as EtatRubis);
  }, [parElle, rangElle, indexDeSaPlace, S.issue, S.choix, S.date]);

  /* ── LE CARNET DES CONSULTATIONS (lot 2c) ─────────────────────────────
     La ligne du jour s'écrit après chaque geste (une seconde et demie de
     calme), dès que la tête a une fiche et que son bilan est choisi. Jamais
     au chargement : un poste qui n'a rien touché n'écrase pas un autre. */
  const ecritDuJour: Ecrit | undefined = S.client != null ? ecrits[cleDuJour(S.client)] : undefined;
  const clientDeLaLigne = S.client === CLE_NOUVELLE ? ecritDuJour?.clientId ?? '' : typeof S.client === 'string' ? S.client : '';
  const bilanNom = S.bilan != null ? String(faits.court ?? '') : '';
  const empreinteLocale = clientDeLaLigne && S.bilan != null ? empreinteDeLaConsultation({ etat: S as Record<string, unknown>, ecrit: ecritDuJour, bilanNom }) : '';
  const derniereEcrite = useRef<string | null>(null);
  useEffect(() => {
    if (derniereEcrite.current === null) { derniereEcrite.current = empreinteLocale; return undefined; }
    if (!empreinteLocale || empreinteLocale === derniereEcrite.current) return undefined;
    const etat = S as Record<string, unknown>;
    const ecritAlors = ecritDuJour;
    const t = window.setTimeout(() => {
      derniereEcrite.current = empreinteLocale;
      const avant = consultationsRubisStore.get().find((c) => c.id === idDeLaConsultation(clientDeLaLigne, jourC)) ?? null;
      const par = quiEncaisse();
      const ligne = ligneDeLaConsultation(avant, {
        branchId: branch.id, clientId: clientDeLaLigne, jour: jourC, etat, ecrit: ecritAlors, bilanNom,
        ...(par ? { par } : {}), poste: monPoste(), quand: new Date().toISOString(),
      });
      if (!ligne || (avant && empreinteDeLaConsultation(avant) === empreinteDeLaConsultation(ligne))) return;
      noteLaConsultation(ligne);
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empreinteLocale]);

  /* UN AUTRE POSTE AVANCE la consultation de la tête à l'écran : ce poste
     apprend ce qu'il a écrit et, s'il en est resté en arrière, le rejoint. */
  const ligneDuJour = typeof S.client === 'string' && S.client !== CLE_NOUVELLE ? repriseDuJour(lignesRubis, S.client, jourC) : null;
  useEffect(() => {
    if (!ligneDuJour || ligneDuJour.poste === monPoste()) return;
    reunisLesEcrits(ligneDuJour);
    if (!etatAReprendre(S as Record<string, unknown>, ligneDuJour)) return;
    const repris = { ...ETAT_INITIAL, ...etatRepris(S as Record<string, unknown>, ligneDuJour) } as EtatRubis;
    brouillonStore.set(repris);
    setAvis(repriseDeLaLigne(ligneDuJour));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ligneDuJour?.id, ligneDuJour?.majLe]);

  /* « Rouvrir ses choix » : elle s'est trompée de proposition. Tant qu'aucun acompte ni
     aucune séance ne tient le devis, la pièce redevient son offre, et sa page aussi. */
  const peutRouvrir = parElle && !!devisEcrit && !lien?.paiement && !(devisEcrit.payments ?? []).length && !rdvDeLaSeance && !!offre;
  const rouvreSesChoix = () => {
    const d = devisEcrit;
    if (!peutRouvrir || !d?.lienDuDevis || !offre) return;
    const { valideLe: _v, accepteLe: _a, place: _p, placeLe: _pl, ...lienNu } = d.lienDuDevis;
    const { choixDeLaCliente: _c, ...reste } = d;
    const piece: Invoice = {
      ...reste, lines: [], globalDiscountPct: 0, globalDiscountXof: 0, discountLabel: '', status: 'envoyée',
      lienDuDevis: lienNu, devisDuFauteuil: offreMarquee(offre),
    };
    invoicesStore.set((prev) => prev.map((i) => (i.id === piece.id ? piece : i)));
    tiensLeRegard(piece);
    brouillonStore.set((prev) => ({ ...prev, issue: null, choix: null, date: null, motif: null }) as EtatRubis);
    setAvis('Ses choix sont rouverts : sa page lui montre à nouveau ses propositions.');
  };

  /* Son lien part sur son WhatsApp, du numéro de la Maison. */
  const [envoiDuLien, setEnvoiDuLien] = useState(false);
  const envoieSonLien = async () => {
    const fiche = devisEcrit ? clientsStore.get().find((c) => c.id === devisEcrit.clientId) : undefined;
    if (envoiDuLien || !lien || !fiche?.phone) return;
    setEnvoiDuLien(true);
    try {
      const qui = appelDe(fiche);
      const texte = signeLeMessage(`Bonjour${qui ? ` ${qui}` : ''}, voici vos propositions de la Maison MND : ${adresseDuDevis(lien.jeton)} Choisissez, puis validez d’un toucher.`);
      const base = { numero: fiche.phone, clientId: fiche.id, branchId: branch.id, ...(quiEncaisse() ? { parQui: quiEncaisse() } : {}) };
      let r = await envoieSurWhatsApp({ ...base, texte });
      /* FENÊTRE FERMÉE (lot 2b) : Meta n'accepte plus qu'un modèle approuvé,
         `devis_pret`, dont le bouton ouvre sa page (d-<jeton>). */
      if (!r.ok && /fenêtre/i.test(r.erreur)) {
        r = await envoieSurWhatsApp({ ...base, modele: MODELE_DES_PROPOSITIONS, variables: [qui || 'à vous'], boutonUrl: parametreDuDevis(lien.jeton) });
      }
      setAvis(!r.ok ? `Son lien n’est pas parti : ${r.erreur} Montrez-lui le QR.`
        : r.enAttente ? 'Pas de réseau : son lien partira dès son retour. Montrez-lui le QR.'
          : 'Son lien est parti sur WhatsApp.');
    } finally {
      setEnvoiDuLien(false);
    }
  };
  const copieSonLien = () => {
    if (!lien) return;
    const adresse = adresseDuDevis(lien.jeton);
    void navigator.clipboard.writeText(adresse).then(() => setAvis('Lien copié.')).catch(() => setAvis(adresse));
  };

  /* Sa séance, telle que le Carnet la porte : le rendez-vous relié à son devis. Rien d'autre ne se dit. */
  const seanceAuCarnet = (devisId?: string): SeancePosee | null => {
    if (!devisId) return null;
    const d = invoicesStore.get().find((i) => i.id === devisId);
    const rdv = d ? seanceDuDevis(d, appointmentsStore.get()) : undefined;
    return rdv ? { jour: jourEcrit(rdv.date), heure: heureDite(rdv.time), iso: rdv.date } : null;
  };
  /* Le bilan se réécrit en entier : une prochaine visite qui ne se dit plus ne reste pas. */
  const rangeLeBilan = (id: string, champs: ReturnType<typeof bilanDeRubis>) => {
    bilansStore.set((prev) => prev.map((b) => {
      if (b.id !== id) return b;
      const { prochaineVisite: _avant, ...reste } = b;
      return { ...reste, ...champs };
    }));
  };

  const ecris = () => {
    if (!signature || !faits.cliente) return;
    const cleE = cleDuJour(faits.cliente.cle);
    const deja = ecritsStore.get()[cleE];
    if (deja?.signature === signature) return;
    const par = quiEncaisse();
    const quand = new Date().toISOString();

    /* 0 · Sa fiche : une nouvelle venue en reçoit une dès qu'on a son nom et son WhatsApp. */
    let clientId = deja?.clientId ?? (faits.cliente.nouvelle ? '' : String(faits.cliente.cle));
    let creee = !!deja?.ficheCreee;
    if (faits.cliente.nouvelle) {
      const nom = (S.nomN || '').trim();
      const tel = (S.telN || '').trim();
      if (!nom || tel.replace(/\D/g, '').length < 8) return;
      if (!clientId) {
        /* CE NUMÉRO EST DÉJÀ AU CARNET : on ne crée pas un doublon sans le demander
           (la même question que la fenêtre du rendez-vous). Rien ne s'écrit avant la réponse. */
        const memes = clientsStore.get().filter((c) => c.branchId === branch.id && memeNumero(c.phone, tel));
        const choix = ficheChoisie[coeurDuNumero(tel)];
        if (memes.length && !choix) return;
        const prise = choix && choix !== 'neuve' ? memes.find((c) => c.id === choix) : undefined;
        if (prise) {
          clientId = prise.id;
        } else {
          const c: Client = { ...clienteDePassage({ branchId: branch.id, name: nom, phone: tel, since: aujourdhui, persona: ensureInitiePersona() }), civilite: S.homN ? 'monsieur' : 'madame' };
          clientsStore.set((prev) => [...prev, c]);
          clientId = c.id;
          creee = true;
        }
      } else if (creee) {
        clientsStore.set((prev) => prev.map((c) => (c.id === clientId ? { ...c, name: nom, phone: tel, civilite: S.homN ? 'monsieur' : 'madame' } : c)));
      }
    }
    const fiche = clientsStore.get().find((c) => c.id === clientId);
    if (!fiche) return;

    /* 1 · Ce que la consultation apprend à sa fiche. */
    const appris = ficheApresRubis(faits);
    if (appris.locks && (faits.recompte || fiche.lockCount !== appris.locks)) {
      poseUnComptage(clientId, { iso: jourC, locks: appris.locks, ...(appris.cm ? { longueurCm: appris.cm } : {}), ...(par ? { par } : {}) });
    }
    /* La note de la consultation : celle d'avant se remplace, elle ne s'empile pas. */
    const note = noteDeRubis(faits, jourLong(jourC), argent);
    clientsStore.set((prev) => prev.map((c) => {
      if (c.id !== clientId) return c;
      const sans = deja?.note ? (c.notes ?? '').replace(deja.note, '').replace(/\n{3,}/g, '\n\n').trim() : (c.notes ?? '').trim();
      return {
        ...c,
        ...(appris.longueur && c.longueur !== appris.longueur ? { longueur: appris.longueur } : {}),
        /* Son rythme ne se réécrit que si on l'a choisi ici : une valeur proposée par défaut ne remplace pas celle de sa fiche. */
        ...(appris.rythmeSemaines && (S.rep ?? {}).rythme_choisi != null ? { rythmeSemaines: appris.rythmeSemaines } : {}),
        notes: [sans, note].filter(Boolean).join('\n\n'),
      };
    }));

    /* 2 · La règle de remise du 17 novembre tient : rien ne part chez elle sans
       rendez-vous. Elle est au fauteuil (son rendez-vous du jour), ou elle est
       déjà venue. Sinon le devis et le bilan restent à la Maison. */
    const sesRdvs = appointmentsStore.get().filter((a) => a.clientId === clientId);
    const peutPartir = sesRdvs.some((a) => a.status === 'honoré')
      || peutEtreRemisAuFauteuil({ kind: 'devis', clientId, auFauteuil: { le: quand } }, { rdvs: sesRdvs, aujourdhui }).ok;

    /* 3 · Le devis : un par consultation. */
    /* Les propositions montrées partent au carnet avec le reste : la fiche cliente en fera les PDF. */
    const archive = propositionsAArchiver(faits);
    const suite: Ecrit = { ...(deja ?? {}), signature, clientId, note, ...(creee ? { ficheCreee: true } : {}), ...(archive ? { propositions: archive } : {}) };
    const rang = rangDuDevis(faits);
    const etat = etatDuDevis(faits);
    const existant = deja?.devisId ? invoicesStore.get().find((i) => i.id === deja.devisId) : undefined;
    const sonLien = existant?.kind === 'devis' ? existant.lienDuDevis : undefined;
    /* La place choisie à l'écran, telle que son lien la porte. */
    const placeDite = faits.place?.iso && faits.place.heure ? { jour: faits.place.iso, heure: faits.place.heure } : null;
    if (rang != null && etat && existant && sonLien && (sonLien.valideLe || etat !== 'acceptée')) {
      /* SON TÉLÉPHONE. Elle a validé sur sa page : ses lignes sont les siennes, la
         fonction les a écrites, on n'y touche pas. Ou elle réfléchit : la pièce
         reste son offre, vide de lignes, et son lien l'attend. Le Trône n'ajoute
         que sa note, et ce qu'elle vient de dire au fauteuil (son oui, sa place). */
      const rangElle = sonLien.valideLe ? rangDeLaProposition(existant.choixDeLaCliente?.modele, faits.propositions.length) ?? rang : rang;
      let piece: Invoice = { ...existant, note: noteDuDevis(faits, rangElle, argent) };
      if (sonLien.valideLe && etat === 'acceptée') {
        const lienSuivant = lienApresLeTrone(sonLien, quand, { accepte: true, place: placeDite });
        piece = { ...piece, lienDuDevis: lienSuivant, ...(piece.status === 'envoyée' ? { status: 'acceptée' as const } : {}) };
      }
      if (!sonLien.valideLe && etat === 'refusée') piece = { ...piece, ...(refuseLeDevis(piece, quand, par, faits.motif) ?? {}) };
      invoicesStore.set((prev) => prev.map((i) => (i.id === piece.id ? piece : i)));
      suite.devisId = piece.id; suite.devisNumero = piece.number; suite.devisRemis = !!piece.remisLe;
      tiensLeRegard(piece);
      if (piece.status !== 'envoyée' && piece.status !== 'refusée') fermeSonCode(suite, piece.number, rangElle, clientId, par, quand);
    } else if (rang != null && etat) {
      const rem = remisesDuDevisDeRubis(faits, rang);
      const lines = lignesDuDevis(faits.propositions[rang], { cible, id: () => `il-${uid()}`, consultationDeduite: rem.consultationDeduite, jour: aujourdhui });
      const champs: Partial<Invoice> = {
        lines, globalDiscountPct: 0, globalDiscountXof: rem.globalDiscountXof ?? 0, discountLabel: rem.discountLabel ?? '',
        note: noteDuDevis(faits, rang, argent),
        /* Son oui dit au fauteuil, alors que son lien l'attendait : sa page avance d'autant. */
        ...(sonLien ? {
          lienDuDevis: lienApresLeTrone(sonLien, quand, { accepte: true, place: placeDite }),
          choixDeLaCliente: { modele: idDeLaProposition(rang), options: [], valideLe: quand },
        } : {}),
      };
      const retouchable = !!existant && existant.kind === 'devis' && existant.status !== 'confirmé' && existant.status !== 'payée';
      const base: Invoice = retouchable && existant
        ? { ...existant, ...champs, status: etat === 'refusée' ? 'envoyée' : etat }
        : { ...nouvelleFacture({ serie: 'MND-D', branchId: branch.id, clientId, status: etat === 'refusée' ? 'envoyée' : etat, lines }), ...champs, auFauteuil: { le: quand, ...(par ? { par } : {}) } };
      let piece: Invoice = base;
      if (!retouchable || !existant) delete (piece as Partial<Invoice>).refus;
      if (peutPartir) piece = { ...piece, ...marqueDeLaRemise(piece, quand, par) };
      if (etat === 'refusée') piece = { ...piece, ...(refuseLeDevis(piece, quand, par, faits.motif) ?? {}) };
      if (!existant || retouchable) {
        invoicesStore.set((prev) => (prev.some((i) => i.id === piece.id) ? prev.map((i) => (i.id === piece.id ? piece : i)) : [...prev, piece]));
        suite.devisId = piece.id; suite.devisNumero = piece.number; suite.devisRemis = !!piece.remisLe;
        /* Le devis retouché ne déduit plus la consultation : son Regard redevient libre. */
        if (existant) tiensLeRegard(piece);
      }
      if (etat === 'acceptée') fermeSonCode(suite, piece.number, rang, clientId, par, quand);
    }

    /* 4 · Le bilan : remis dans Ma Couronne seulement si la règle le permet. */
    if (peutPartir) {
      /* Rouverte, la consultation garde son jour : le bilan le porte ; le devis, lui, porte le jour où il s'écrit. */
      const numero = deja?.bilanNumero ?? prochainNumeroDeConsultation(bilansStore.get(), +jourC.slice(0, 4));
      const champs = bilanDeRubis(faits, { branchId: branch.id, clientId, numero, jour: jourC, devisRemis: !!suite.devisRemis, seance: seanceAuCarnet(suite.devisId), ...(par ? { praticien: par } : {}) });
      if (deja?.bilanId && bilansStore.get().some((b) => b.id === deja.bilanId)) {
        rangeLeBilan(deja.bilanId, champs);
      } else {
        const b = remettreBilan(champs);
        suite.bilanId = b.id; suite.bilanNumero = numero;
      }
    }
    ecritsStore.set((prev) => {
      /* Les consultations des autres jours ne se gardent pas ici : elles sont au Trône. */
      const duJourSeul = Object.fromEntries(Object.entries(prev).filter(([k]) => garde(k)));
      return { ...duJourSeul, [cleE]: suite };
    });

    /* 5 · Elle a choisi : la séance se pose par la fenêtre du rendez-vous, avec sa place.
       La fenêtre ne s'ouvre d'elle-même qu'une fois, et jamais sur une séance déjà au Carnet. */
    const ecrite = suite.devisId ? invoicesStore.get().find((i) => i.id === suite.devisId) : undefined;
    if (etat === 'acceptée' && ecrite && !deja?.seanceProposee && !faits.cliente.nouvelle && !seanceDuDevis(ecrite, appointmentsStore.get())) {
      ecritsStore.set((prev) => (prev[cleE] ? { ...prev, [cleE]: { ...prev[cleE], seanceProposee: true } } : prev));
      proposeLaSeance(ecrite.id);
    }
  };

  /* Son code a servi : il se ferme, une fois. */
  const fermeSonCode = (suite: Ecrit, numero: string, rang: number, clientId: string, par: string | undefined, quand: string) => {
    const code = faits.remise?.code;
    if (!code || suite.code === code) return;
    const propre = nettoie(code);
    codesPromoStore.set((prev) => prev.map((c) => (c.clientId === clientId && nettoie(c.code) === propre
      ? honoreLeCode(c, { ...(par ? { parQui: par } : {}), surPiece: numero, remiseReelleXof: faits.propositions[rang]?.remise ?? 0, maintenant: quand })
      : c)));
    suite.code = code;
  };

  /* Le Regard que ce devis déduit est marqué pris : la fenêtre du rendez-vous ne proposera pas de le déduire une seconde fois. */
  const tiensLeRegard = (d: Invoice) => {
    const porte = (d.discountLabel ?? '').includes(LIBELLE_DE_LA_CONSULTATION_DEDUITE);
    appointmentsStore.set((prev) => {
      const tenu = prev.find((a) => a.deduitSur === d.id);
      if (!porte) {
        if (!tenu) return prev;
        return prev.map((a) => { if (a.deduitSur !== d.id) return a; const { deduitSur: _libre, ...reste } = a; return reste; });
      }
      if (tenu) return prev;
      const id = regardPrisParLeDevis(prev, { clientId: d.clientId, aujourdhui });
      return id ? prev.map((a) => (a.id === id ? { ...a, deduitSur: d.id } : a)) : prev;
    });
  };

  const proposeLaSeance = (devisId: string, place?: { date: string; time: string }) => {
    const d = invoicesStore.get().find((i) => i.id === devisId);
    if (!d) return;
    tiensLeRegard(d);
    const soins = seanceDesLignes(d.lines);
    setSeance({
      devisId,
      initial: {
        clientId: d.clientId,
        serviceIds: soins,
        /* Le Carnet garde le prix du devis, soin par soin (30 décembre 2026). */
        ...prixDuDevisAuCarnet(d.lines.filter((l) => !((l.semaine ?? 0) > 0)), soins),
        /* La place choisie dans le calendrier de la ligne d'abord (25 décembre 2026) ; sinon celle prise
           sur son téléphone ; sinon celle choisie à l'écran. */
        ...(place ? place : d.lienDuDevis?.place?.jour ? { date: d.lienDuDevis.place.jour } : faits.place?.iso ? { date: faits.place.iso } : {}),
        ...(place ? {} : d.lienDuDevis?.place?.heure ? { time: d.lienDuDevis.place.heure } : faits.place?.heure ? { time: faits.place.heure } : {}),
        note: `Devis ${d.number} accepté : la séance.`,
        devisId,
        ...(d.globalDiscountXof ? { discountXof: d.globalDiscountXof } : {}),
      },
    });
  };
  /* La venue d'après posée depuis le bilan : la part de l'acompte qui lui revient (L37) s'y écrit, comme à Factures. */
  const finDeLaVenue = () => {
    const s = venueAPoser;
    setVenueAPoser(null);
    if (!s || s.semaine <= 0) return;
    const devis = invoicesStore.get().find((i) => i.id === s.devisId);
    if (!devis) return;
    const tous = appointmentsStore.get();
    const rdv = venueDuDevis(devis, tous, s.semaine);
    if (!rdv) { setAvis(`Semaine ${s.semaine} non posée : son jour, dans le bilan, rouvre la fenêtre.`); return; }
    const porte = acompteDuDevisALaVenue(devis, rdv, tous);
    if (porte) appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...porte } : a)));
  };
  /* La fenêtre se referme : la séance posée se relie au devis, avec l'acompte montré à l'écran. */
  const finDeLaSeance = () => {
    const s = seance;
    setSeance(null);
    if (!s) return;
    const d = invoicesStore.get().find((i) => i.id === s.devisId);
    const rdv = appointmentsStore.get().find((a) => a.status !== 'annulé' && a.devisId === s.devisId && !estUneVenueDApres(a));
    if (!d || !rdv) { setAvis('Aucune séance posée : « Poser la séance » rouvre la fenêtre.'); return; }
    /* Un devis ouvert sur son téléphone garde son rendez-vous du fauteuil, ou n'en
       porte pas : sa séance se reconnaît au rendez-vous, qui porte le devis. */
    invoicesStore.set((prev) => prev.map((i) => {
      if (i.id !== d.id) return i;
      const apres = devisApresLaSeance(i, rdv.id);
      return i.lienDuDevis ? { ...i, status: apres.status } : { ...i, ...apres };
    }));
    /* L'acompte déjà réglé sur sa page ne se redemande pas à son rendez-vous : la
       séance le reconnaît reçu, au jour de l'argent (lot 3a). */
    const porte = acompteDuDevisALaSeance(d, rdv);
    if (porte) {
      appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...porte } : a)));
    } else if (!rdv.depositConfirmed && faits.acompte > 0 && d.lienDuDevis?.paiement?.moyen !== 'en-ligne') {
      /* L'acompte ne dépasse jamais le prix de la séance (la règle du Trône) : ce qui
         dépasserait attend le suivi des venues, qui n'est pas encore branché. */
      const net = apptNetXof(rdv, byId);
      const acompte = net > 0 ? Math.min(faits.acompte, net) : faits.acompte;
      appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, depositXof: acompte } : a)));
    }
    /* Le Regard tenu par le devis passe à la séance, écrit des deux côtés comme partout au Trône. */
    const regard = appointmentsStore.get().find((a) => a.deduitSur === d.id);
    const deduite = d.lines.reduce((s, l) => s + (l.evaluation?.deduiteXof ?? 0), 0);
    if (regard && deduite > 0) {
      appointmentsStore.set((prev) => prev.map((a) => (
        a.id === regard.id ? { ...a, deduitSur: rdv.id }
          : a.id === rdv.id ? { ...a, regardDeduit: { apptId: regard.id, xof: deduite } }
            : a)));
    }
    if (S.client != null) ecritsStore.set((prev) => (prev[cleDuJour(S.client as string)] ? { ...prev, [cleDuJour(S.client as string)]: { ...prev[cleDuJour(S.client as string)], rdvId: rdv.id } } : prev));
    /* Son bilan peut maintenant dire sa séance : le jour et l'heure du Carnet. */
    const e = S.client != null ? ecritsStore.get()[cleDuJour(S.client)] : undefined;
    const b = e?.bilanId ? bilansStore.get().find((x) => x.id === e.bilanId) : undefined;
    if (e && b) {
      rangeLeBilan(b.id, bilanDeRubis(faits, {
        branchId: b.branchId, clientId: b.clientId, numero: b.numero, jour: b.date, devisRemis: !!e.devisRemis,
        seance: { jour: jourEcrit(rdv.date), heure: heureDite(rdv.time), iso: rdv.date },
        ...(b.praticien ? { praticien: b.praticien } : {}),
      }));
    }
    setAvis(`Séance posée au Carnet, ${jourEcrit(rdv.date)} à ${heureDite(rdv.time)}.`);
  };
  function ouvreLaSeance() {
    if (rdvDeLaSeance) setRdvOuvert(rdvDeLaSeance.id);
    else if (ecrit?.devisId) proposeLaSeance(ecrit.devisId);
  }

  async function envoieLeMot() {
    if (envoi) return;
    const e = S.client != null ? ecritsStore.get()[cleDuJour(S.client)] : undefined;
    const fiche = e ? clientsStore.get().find((c) => c.id === e.clientId) : undefined;
    if (!e || !fiche) { setAvis('Le bilan n’est pas encore écrit : il manque son nom ou son WhatsApp.'); return; }
    if (!e.bilanId) { setAvis('Rien ne part chez elle sans rendez-vous : son bilan reste sur sa fiche.'); return; }
    if (!fiche.phone) { setAvis('Sa fiche n’a pas de numéro : le mot ne peut pas partir.'); return; }
    setEnvoi(true);
    try {
      /* Sa séance ne se dit que posée au Carnet : le jour et l'heure du rendez-vous, pas la place montrée. */
      const texte = signeLeMessage(motDuBilan(faits, argent, rdvDeLaSeance ? { jour: jourEcrit(rdvDeLaSeance.date), heure: heureDite(rdvDeLaSeance.time) } : null));
      const r = await envoieSurWhatsApp({ numero: fiche.phone, texte, clientId: fiche.id, branchId: branch.id, ...(quiEncaisse() ? { parQui: quiEncaisse() } : {}) });
      if (r.ok) {
        brouillonStore.set((prev) => ({ ...prev, envoye: true }) as EtatRubis);
        /* Hors ligne, le mot attend le réseau : il n'est pas encore parti, l'écran ne le dit pas parti. */
        setAvis(r.enAttente ? 'Pas de réseau : le mot partira dès son retour.' : 'Le mot est parti sur WhatsApp.');
      } else {
        setAvis(`Le mot n’est pas parti : ${r.erreur}`);
      }
    } finally {
      setEnvoi(false);
    }
  }

  /* Écrire dès que le bilan est remis ; une frappe (son nom, son numéro) attend qu'on ait fini. */
  const ecrisRef = useRef(ecris);
  ecrisRef.current = ecris;
  useEffect(() => {
    if (!signature) return undefined;
    const t = window.setTimeout(() => ecrisRef.current(), 500);
    return () => window.clearTimeout(t);
  }, [signature, ficheChoisie]);

  /* La nouvelle venue porte un numéro déjà au carnet, et rien n'est encore écrit : on demande. */
  const numeroN = (S.telN || '').trim();
  const nouvelleVenue = S.client === CLE_NOUVELLE;
  const dejaAuCarnet = remis && nouvelleVenue && !ecrit?.clientId && numeroN.replace(/\D/g, '').length >= 8 && !ficheChoisie[coeurDuNumero(numeroN)]
    ? deLaBranche.filter((c) => memeNumero(c.phone, numeroN)).slice(0, 3)
    : [];
  /* Ce qui retient l'écriture, dit en clair : sinon l'écran dirait « Tout est écrit ». */
  const retenue = !remis || ecrit ? ''
    : dejaAuCarnet.length ? 'Une fiche porte déjà ce numéro : choisissez, en haut.'
      : nouvelleVenue && (!(S.nomN || '').trim() || numeroN.replace(/\D/g, '').length < 8) ? 'Il manque son nom ou son WhatsApp.'
        : '';
  /* La fiche prise au carnet pour une nouvelle venue : l'écran la nomme. */
  const fichePrise = nouvelleVenue && ecrit && !ecrit.ficheCreee ? deLaBranche.find((c) => c.id === ecrit.clientId) : undefined;

  /* ── Ce que l'écran dit : seulement ce qui existe ── */
  const vue = useMemo(() => {
    const u: Record<string, unknown> = { ...v };
    /* « Son écran » (son téléphone en direct) n'est pas encore branché : ni l'onglet, ni le panneau. */
    u.onglets = ((v.onglets ?? []) as unknown[]).slice(0, 2);
    u.og2 = false;
    if (v.og2 && v.t1) u.og0 = true;
    /* La suite imprimée sur le bilan : sans la place tenue 24 h ni le toucher sur WhatsApp, pas encore branchés. */
    /* Sa séance : la place choisie tant que la consultation se fait ; le bilan remis, seulement le rendez-vous du Carnet. */
    u.docSuite = suiteQuiSeDit(v.docSuite as { k: string; v: string }[], {
      devisRemis: !!ecrit?.devisRemis,
      ...(remis ? { seance: rdvDeLaSeance ? { jour: jourEcrit(rdvDeLaSeance.date), heure: heureDite(rdvDeLaSeance.time), iso: rdvDeLaSeance.date } : null } : {}),
    });
    if (remis) {
      const d = devisEcrit;
      const lignes: { k: string; v: string }[] = [];
      if (!ecrit) lignes.push({ k: 'En cours', v: retenue ? `${retenue} Rien n’est encore écrit.` : 'Écriture en cours.' });
      else {
        lignes.push({ k: 'Fiche cliente', v: fichePrise ? `Ses réponses sont rangées sur la fiche déjà au carnet : ${fichePrise.name}.` : 'Ses réponses sont rangées sur sa fiche.' });
        if (d) lignes.push({ k: 'Devis', v: `${d.number} · ${d.status}${ecrit.devisRemis ? ' · dans Ma Couronne' : ' · gardé à la Maison'}.` });
        if (d?.lienDuDevis) lignes.push({ k: 'Son téléphone', v: `${etapeDuTelephone(d).dit}.` });
        if (faits.issue === 'choisit') lignes.push({ k: 'Rendez-vous', v: rdvDeLaSeance ? `${jourEcrit(rdvDeLaSeance.date)} à ${heureDite(rdvDeLaSeance.time)}, au Carnet.` : 'À poser : « Poser la séance ».' });
        if (faits.issue === 'choisit' && rdvDeLaSeance && (rdvDeLaSeance.depositXof ?? 0) > 0) lignes.push({ k: 'Acompte', v: `${argent(rdvDeLaSeance.depositXof as number)} ${rdvDeLaSeance.depositConfirmed ? 'reçu' : 'à recevoir, à son rendez-vous'}.` });
        lignes.push({ k: 'Bilan', v: ecrit.bilanId ? `${ecrit.bilanNumero} · dans Ma Couronne.` : 'Gardé sur sa fiche : rien ne part chez elle sans rendez-vous.' });
        if (d && d.status === 'envoyée') lignes.push({ k: 'Relance', v: 'Dans « À traiter », trois jours après, une fois.' });
        if (ecrit.code) lignes.push({ k: 'Code', v: `${ecrit.code} · utilisé, il se ferme.` });
      }
      u.ecrits = v.t4 ? (v.ecrits as { k: string; v: string }[]).filter((x) => x.k !== 'Ma Couronne' && x.k !== 'À traiter') : lignes;
    }
    /* Rien n'est écrit : le mot de Rubis ne dit pas « Tout est écrit ». */
    if (retenue) u.rubis = retenue;
    if (envoi) u.envoyerLabel = 'Envoi…';
    return u;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ecrit, devisEcrit, rdvDeLaSeance, remis, envoi, retenue, fichePrise]);

  if (currency !== 'XOF') {
    return (
      <div className="rubis" style={st('padding:40px 24px;font-size:17px;line-height:1.5;color:#131532')}>
        La consultation n’est ouverte qu’à Cotonou pour l’instant : ses prix se lisent en francs CFA.
      </div>
    );
  }

  /* Sa séance reste à poser : le bilan est remis et elle a choisi, ou elle vient de prendre sa place sur son téléphone. */
  const placePrise = !!saPlace && !!devisEcrit && devisEcrit.lines.length > 0 && !rdvDeLaSeance;
  const aPoser = !!ecrit?.devisId && !rdvDeLaSeance && ((remis && faits.issue === 'choisit') || placePrise);
  /* Ce que la carte de son téléphone dit : ses gestes, tels que la pièce les porte. */
  const etapeTel = etapeDuTelephone(devisEcrit);
  const choisie = rangElle != null ? faits.propositions[rangElle] : undefined;
  const faitsDuTelephone: { k: string; v: string }[] = !lien ? [] : [
    ...(parElle && devisEcrit ? [{ k: 'Son choix', v: `${choisie?.nom ?? devisEcrit.devisDuFauteuil?.modeles.find((m) => m.id === devisEcrit.choixDeLaCliente?.modele)?.nom ?? 'Validé'} · ${argent(invoiceTotal(devisEcrit))}` }] : []),
    ...(saPlace ? [{ k: 'Sa place', v: `${jourEcrit(saPlace.jour)} · ${heureDite(saPlace.heure)}` }] : []),
    ...(lien.paiement ? [{ k: 'Acompte', v: lien.paiement.moyen === 'accueil' ? 'À l’accueil' : `${argent(lien.paiement.montantXof)} · réglé` }] : []),
  ];
  const ficheDuLien = devisEcrit ? deLaBranche.find((c) => c.id === devisEcrit.clientId) : undefined;
  const carteDuTelephone = v.aDevis2 ? (
    <SonTelephone
      retenu={telephoneRetenu}
      adresse={lien ? adresseDuDevis(lien.jeton) : ''}
      rang={etapeTel.rang}
      dit={etapeTel.dit}
      faits={faitsDuTelephone}
      onOuvre={ouvreSurSonTelephone}
      {...(ficheDuLien?.phone ? { onWhatsApp: () => { void envoieSonLien(); } } : {})}
      onCopie={copieSonLien}
      {...(peutRouvrir ? { onRouvre: rouvreSesChoix } : {})}
      envoi={envoiDuLien}
    />
  ) : null;
  const tranche = (choix: string) => setFicheChoisie((prev) => ({ ...prev, [coeurDuNumero(numeroN)]: choix }));
  const bouton = (plein: boolean) => `font:inherit;font-size:15px;font-weight:500;min-height:48px;padding:8px 18px;border-radius:3px;cursor:pointer;border:1px solid ${plein ? '#B97A4A' : '#D3D5E5'};background:${plein ? '#B97A4A' : 'transparent'};color:${plein ? '#131532' : '#F6F1E7'}`;
  /* L'agenda n'a aucune place pour cette durée : l'écran ne montre pas de place à choisir, il faut le dire. */
  const sansPlace = !remis && (S.temps ?? 0) === 2 && S.issue === 'choisit' && faits.propositions.length > 0
    && troisPlaces(v.demandePlaces as { loin: number; essai: boolean }, dureesDesSeances).length === 0;
  /* Les places tiennent la séance la plus longue qui entre dans une journée ; la voie choisie peut la dépasser. */
  const minutesChoisies = !remis && S.issue === 'choisit' && faits.choix != null
    ? (faits.propositions[faits.choix]?.lignes ?? []).filter((l) => l.w === 0 && !l.produit && !l.deduit).reduce((s, l) => s + (l.minutes || 0), 0) : 0;
  const voieTropLongue = !sansPlace && cachePlaces.current.places.length > 0 && minutesChoisies > cachePlaces.current.duree;
  const dire = (dejaAuCarnet.length ? `Ce numéro est déjà au carnet : ${dejaAuCarnet.map((c) => c.name).join(', ')}. Rien n’est écrit avant votre choix.` : '')
    || avis
    || (aPoser ? (placePrise && saPlace ? `Elle a pris sa place : ${jourEcrit(saPlace.jour)} à ${heureDite(saPlace.heure)}. Posez-la au Carnet.` : 'Elle a choisi : sa séance reste à poser au Carnet.') : '')
    || (sansPlace ? 'Aucune place libre pour cette durée dans les deux mois : passez par « Elle réfléchit », puis posez sa séance au Carnet.' : '')
    || (voieTropLongue ? 'Cette voie est plus longue qu’une journée libre : à sa place, posez la première partie, puis la suite au Carnet.' : '')
    || (jourC !== aujourdhui ? rouvertureDite(jourC) : '');
  return (
    <>
      {dire ? (
        <div className="rubis" style={st('display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:12px 24px;background:#1E2150;color:#F6F1E7;font-size:15px;line-height:1.4')}>
          <span role="status">{dire}</span>
          {dejaAuCarnet.length ? (
            <span style={st('display:flex;flex-wrap:wrap;gap:8px')}>
              {dejaAuCarnet.map((c) => (
                <button key={c.id} type="button" onClick={() => tranche(c.id)} style={st(bouton(true))}>
                  {dejaAuCarnet.length > 1 ? `Prendre la fiche de ${c.name}` : 'Prendre sa fiche'}
                </button>
              ))}
              <button type="button" onClick={() => tranche('neuve')} style={st(bouton(false))}>Créer une autre fiche</button>
            </span>
          ) : aPoser ? (
            <button type="button" onClick={() => ecrit?.devisId && proposeLaSeance(ecrit.devisId)} style={st(bouton(true))}>
              Poser la séance
            </button>
          ) : jourC !== aujourdhui ? (
            <button type="button" onClick={revientAAujourdhui} style={st(bouton(false))}>
              Revenir à aujourd’hui
            </button>
          ) : null}
        </div>
      ) : null}
      <VueDeRubis v={vue} telephone={carteDuTelephone} />
      {seance ? <RdvModal initial={seance.initial} title="Planifier la séance" onClose={finDeLaSeance} /> : null}
      {venueAPoser ? <RdvModal initial={venueAPoser.initial} title={venueAPoser.titre} onClose={finDeLaVenue} /> : null}
      {rdvOuvert ? (() => { const a = rdvs.find((x) => x.id === rdvOuvert); return a ? <RdvModal appt={a} onClose={() => setRdvOuvert(null)} /> : null; })() : null}
    </>
  );
}
