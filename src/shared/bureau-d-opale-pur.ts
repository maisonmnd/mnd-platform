/* ══ LE BUREAU D'OPALE · LE DOSSIER D'ENCAISSEMENT — 25 décembre 2026 ═══════
   « Je suis aujourd'hui le point de passage de nombreux encaissements, souvent
   en fin de journée. [...] Le système doit pouvoir avancer sans attendre ma
   disponibilité » (Yéman, mission du 25 décembre 2026, phases C et F).

   UN RENDEZ-VOUS N'EST PAS FINI QUAND IL EST HONORÉ. Il l'est quand sept
   choses indépendantes sont vraies : son état est dit, ses prestations sont
   connues, son ticket est figé, sa facture est émise, elle est réglée, le
   règlement est rapproché, le papier est parti. La clôture de Grenat
   (`cloture-du-jour-pur`) juge UN jour, à 15 h et 19 h, et ne relit que la
   veille ; Aujourd'hui dit « Clore le rendez-vous » sans savoir si la cliente
   est venue ; les restes dus vivent dans la caisse ; les papiers à envoyer
   dans la salle. Personne ne tenait LE DOSSIER.

   CE MODULE LE TIENT. Il lit les mêmes faits que Grenat (les mêmes types,
   `RdvLu`, `PieceLue`, `FicheLue`), sur tout l'horizon et non sur un jour, et
   rend pour chaque rendez-vous passé, chaque pièce qui attend, chaque
   collecte sans pièce, un DOSSIER : ses sept états, ce qui cloche, ce qui a
   été trouvé, ce qu'Opale a fait ou peut faire seule, ce qu'elle propose, et
   la décision qu'elle attend de la direction. Puis il les range dans les
   sept boîtes du bureau (phase F) : fait, prêt à valider, arbitrage, attente
   d'information, paiement à vérifier, facture à transmettre, solde à
   recouvrer.

   LES RÈGLES QU'IL RESPECTE, toutes antérieures :
   · Grenat seul : passer honoré un rendez-vous réglé en entier, relier une
     pièce orpheline (un seul candidat), envoyer le reçu (par la salle) ; une
     facture NON RÉGLÉE ne part pas sans la direction (14 novembre 2026) ;
   · jamais seul : dire venue ou absente, toucher un prix, une remise, un
     paiement, effacer une pièce ; une capture ne confirme jamais un paiement ;
   · une seule remise ; au-delà de 49 % la direction seule (`pricing.ts`) ;
   · le reçu d'un jour passé ne partait pas (« le retard reste invisible ») :
     ici, un reçu part encore sept jours après le règlement (choix O04, le
     rattrapage borné) ; plus vieux, il attend son oui en lot.

   CE QUE LE MODULE N'ÉCRIT JAMAIS : il ne touche à rien. Il juge. Le Trône
   et la fonction `cloture-du-jour` agissent, chacun avec ses gestes sûrs,
   après avoir relu les faits frais (`gesteToujoursValable`, même règle).

   Pur : `scripts/verifie-le-bureau-d-opale.mjs` le prouve (et `--prouve`).
   Le bloc ⟨bureau-d-opale⟩ se recopie dans la fonction Edge à la suite du
   bloc ⟨cloture-du-jour⟩ dont il dépend. */
import {
  acompteRecu, argentDuCarnet, argentDuRituelSurLaPiece, francsDits, piecesDuRdv, remisesDuRdv, resteDuRdv, rituelDeLaPiece,
  totalDeLaPiece, versementsDeLaPiece, minutesDeLHeure, aCotonouLe,
  type DecisionLue, type EnvoiDePapierLu, type FicheLue, type PieceLue, type RdvLu, type VersementLu,
} from './cloture-du-jour-pur';
/* Hors du bloc serveur : les lignes d'Aujourd'hui sont du Trône seul. */
import { finDeJournee, type Action } from './prochaine-action-pur';

/* ⟨bureau-d-opale⟩ */
export const VERSION_DU_BUREAU = '2026-12-26-a';

const JOUR_MS = 86_400_000;

/* ── LES SEPT ÉTATS ─────────────────────────────────────────────────────── */

/** 1. Le rendez-vous : ce que le Carnet en dit, à l'heure qu'il est. */
export type EtatRendezVous = 'a-venir' | 'en-cours' | 'passe-sans-etat' | 'honore' | 'absente' | 'annule' | 'sans-rendez-vous';
/** 2. Les prestations : prévues à la pose, déclarées par la main (honoré ou fin de rituel), figées sur une pièce. */
export type EtatPrestations = 'prevues' | 'declarees' | 'figees' | 'inconnues';
/** 3. Le ticket : rien, prêt (un prix sûr, Opale peut émettre), douteux (un prix à trancher), figé (la pièce existe). */
export type EtatTicket = 'absent' | 'pret' | 'douteux' | 'fige';
/** 4. La facture. */
export type EtatFacture = 'aucune' | 'brouillon' | 'emise' | 'soldee' | 'plusieurs';
/** 5. Le paiement : rien, une partie, tout, un signalé à vérifier, trop. */
export type EtatPaiement = 'rien' | 'partiel' | 'complet' | 'a-verifier' | 'trop-percu' | 'sans-objet';
/** 6. Le rapprochement : les espèces n'en ont pas ; l'argent électronique est rapproché quand il vit sur sa pièce. */
export type EtatRapprochement = 'sans-objet' | 'a-rapprocher' | 'rapproche';
/** 7. La transmission du papier. */
export type EtatTransmission = 'sans-objet' | 'a-transmettre' | 'a-autoriser' | 'transmise' | 'exceptee';

export type SeptEtats = {
  rendezVous: EtatRendezVous;
  prestations: EtatPrestations;
  ticket: EtatTicket;
  facture: EtatFacture;
  paiement: EtatPaiement;
  rapprochement: EtatRapprochement;
  transmission: EtatTransmission;
};

/* ── LES SEPT BOÎTES ────────────────────────────────────────────────────── */

export type Boite = 'fait' | 'pret' | 'arbitrage' | 'attend' | 'a-verifier' | 'a-transmettre' | 'a-recouvrer';

export const BOITES: readonly { k: Boite; nom: string; dit: string }[] = [
  { k: 'fait', nom: 'Fait', dit: 'Terminé, ou fait par Opale' },
  { k: 'pret', nom: 'Prêt à valider', dit: 'Opale a tout préparé : un oui suffit' },
  { k: 'arbitrage', nom: 'Arbitrage', dit: 'Deux vérités se contredisent : la direction tranche' },
  { k: 'attend', nom: 'Attend une information', dit: 'Opale a demandé, la réponse n’est pas là' },
  { k: 'a-verifier', nom: 'Paiement à vérifier', dit: 'Un argent déclaré, pas encore prouvé' },
  { k: 'a-transmettre', nom: 'Facture à transmettre', dit: 'Le papier attend l’autorisation de la direction' },
  { k: 'a-recouvrer', nom: 'Solde à recouvrer', dit: 'Facturé, pas réglé' },
];

/* ── CE QU'OPALE PEUT FAIRE SEULE ───────────────────────────────────────── */

/** Les gestes sûrs du bureau : ceux de Grenat, et l'émission d'une facture au
    prix sûr d'un rendez-vous honoré (phase C : « appliquer les règles
    certaines, calculer, préparer »). `demander-a-l-equipe` ne touche à rien :
    Opale pose la question par WhatsApp (lot 2). */
export type GesteDuBureau =
  | { genre: 'passer-honore'; cle: string; rdvId: string; dit: string }
  | { genre: 'relier-la-piece'; cle: string; rdvId: string; pieceId: string; dit: string }
  | { genre: 'emettre-la-facture'; cle: string; rdvId: string; montantXof: number; dit: string }
  | { genre: 'envoyer-le-papier'; cle: string; pieceId: string; rdvId?: string; papier: 'recu' | 'facture'; montantXof: number; dit: string }
  | { genre: 'demander-a-l-equipe'; cle: string; rdvId: string; dit: string }
  /** L'équipe a répondu (par WhatsApp ou au Trône) : l'état qu'elle dit s'écrit sur le rendez-vous. Ce n'est pas Opale qui dit venue ou absente : c'est la main qui l'a vue. */
  | { genre: 'noter-l-etat'; cle: string; rdvId: string; etat: 'honoré' | 'absente' | 'annulé'; dit: string; parLaDirection?: boolean };

/* ── LE BOUTON DE L'ÉQUIPE, « Venue », « Absente », « Annulé » ──────────── */
/** La réponse rapide du modèle WhatsApp de la question (`WA_TEMPLATE_RDV_A_EU_LIEU`)
    porte le rendez-vous et la réponse ; le webhook la lit et la rend à la
    fonction `cloture-du-jour` (geste `bureau-reponse`), qui juge : le numéro
    est celui d'un membre de l'équipe, la question était posée, pas encore
    répondue. Le webhook en garde une copie (bloc ⟨bouton-du-bureau⟩). */
export const PREFIXE_DU_BOUTON_DU_BUREAU = 'BUREAU_VENUE';
export const RE_BOUTON_DU_BUREAU = /^BUREAU_VENUE:([A-Za-z0-9_-]{1,64}):(venue|absente|annulee)$/;
export type ReponseDeLEquipe = 'venue' | 'absente' | 'annulee';
export const chargeDuBoutonDuBureau = (rdvId: string, reponse: ReponseDeLEquipe): string => `${PREFIXE_DU_BOUTON_DU_BUREAU}:${rdvId}:${reponse}`;
export function lisLeBoutonDuBureau(id: unknown): { rdvId: string; reponse: ReponseDeLEquipe } | null {
  const m = RE_BOUTON_DU_BUREAU.exec(String(id ?? ''));
  return m ? { rdvId: m[1], reponse: m[2] as ReponseDeLEquipe } : null;
}
/** L'état du Carnet que dit une réponse de l'équipe. */
export const etatDitParLEquipe = (r: ReponseDeLEquipe): 'honoré' | 'absente' | 'annulé' => (r === 'venue' ? 'honoré' : r === 'absente' ? 'absente' : 'annulé');
/** Les variables du modèle de la question, dans l'ordre du corps : {{1}} qui
    on appelle, {{2}} le rendez-vous (jour, heure, prénom), {{3}} le soin. Le
    texte au fil, pour les Conversations, dit la même chose. */
export function questionALEquipe(o: { appel: string; jour: string; heure?: string; prenom?: string; soin?: string }): { variables: [string, string, string]; texte: string } {
  const [y, m, d] = o.jour.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const quand = Number.isFinite(date.getTime()) ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : o.jour;
  const rdv = `${quand}${o.heure ? ` à ${o.heure.replace(':', ' h ')}` : ''}${o.prenom ? `, ${o.prenom}` : ''}`;
  const soin = o.soin?.trim() || 'le soin prévu';
  return {
    variables: [o.appel, rdv, soin],
    texte: `Bonjour ${o.appel}. Le rendez-vous de ${rdv} (${soin}) a-t-il eu lieu ? Répondez d’un bouton : Venue, Absente ou Annulé. La Maison range le dossier.`,
  };
}

export type DecisionAttendue =
  | { genre: 'venue'; dit: string }               // venue, absente ou annulée ?
  | { genre: 'prix'; dit: string; options: string[] }
  | { genre: 'autoriser-le-papier'; dit: string }
  | { genre: 'verifier-le-paiement'; dit: string }
  | { genre: 'ranger-la-collecte'; dit: string }
  | { genre: 'trancher'; dit: string };

/* ── LE DOSSIER ─────────────────────────────────────────────────────────── */

export type DossierDEncaissement = {
  /** Stable : `enc:rdv:<id>`, `enc:piece:<id>`, `enc:collecte:<id>`, `enc:devis:<id>` ; au Trône seulement, `enc:abonnement:<cliente>:<formule>` (le brouillon d'abonnement, O08 : jamais au serveur). */
  reference: string;
  genre: 'rendez-vous' | 'piece' | 'collecte' | 'devis' | 'abonnement';
  rdvId?: string;
  pieceId?: string;
  numero?: string;
  clientId?: string;
  /** Le jour qui fait foi : celui du rendez-vous, sinon de la pièce, sinon de la collecte. */
  jour: string;
  heure?: string;
  libelle?: string;
  etats: SeptEtats;
  boite: Boite;
  /** Plus c'est haut, plus c'est pressant : l'ancienneté en jours, plus l'argent en jeu (un point par 10 000 F). */
  priorite: number;
  /** L'argent en jeu : ce qui reste à encaisser, ou le montant à facturer, ou la collecte à ranger. */
  argentXof: number;
  /** Ce qui cloche, en une phrase. */
  probleme: string;
  /** Les preuves relues, courtes. */
  trouve: string[];
  /** Ce qu'Opale a déjà fait (le journal du bureau) sur ce dossier. */
  fait: string[];
  /** Ce qu'elle propose : son geste sûr, ou la question. */
  proposition: string;
  gesteSur?: GesteDuBureau;
  decision?: DecisionAttendue;
  /** La clé que « Trancher » écrit dans `cloture_decisions` : tranchée, le dossier ne revient pas (ou avance). */
  cleDeDecision?: string;
  /** Ce qui manque pour avancer. */
  manque: string[];
};

/* ── CE QUE LE BUREAU LIT ───────────────────────────────────────────────── */

/** Un versement signalé (une capture, un « j'ai payé ») qui attend sa preuve. */
export type SignaleLu = { id: string; pieceId: string; amountXof: number; method?: string; reference?: string; signaleLe?: string; confirme?: boolean; refuse?: boolean };
/** Une collecte électronique reçue sans pièce (`collectes_mtn` non rapprochée, registre à ranger). */
export type CollecteLue = { id: string; montantXof: number; moyen: string; le: string; clientId?: string; reference?: string; rdvId?: string };
/** Ce qu'Opale a demandé à l'équipe pour un rendez-vous sans état, et la réponse si elle est venue. */
export type DemandeALEquipeLue = { rdvId: string; le: string; reponse?: 'venue' | 'absente' | 'annulee'; repondueLe?: string };
/** Une ligne du journal du bureau : ce qu'Opale a fait, par clé de dossier. */
export type FaitDOpaleLu = { reference: string; le: string; dit: string };
/** Une pièce telle que le bureau la lit : celle de Grenat, et les signalés. */
export type PieceDuBureau = PieceLue & { signales?: SignaleLu[]; echeance?: string; devisId?: string; prixSur?: boolean };
/** Un rendez-vous tel que le bureau le lit : celui de Grenat, et si son prix est FIGÉ (posé à la main ou à l'encaissement) plutôt que relu du tarif. */
export type RdvDuBureau = RdvLu & { prixFige?: boolean; serviceIds?: readonly string[]; /** Le maître du rendez-vous (`master`) : la question lui est posée, et comptée. */ maitre?: string };

export type FaitsDuBureau = {
  aujourdhui: string;
  maintenantMs: number;
  branchId?: string;
  rdvs: readonly RdvDuBureau[];
  pieces: readonly PieceDuBureau[];
  fiches: readonly FicheLue[];
  collectes?: readonly CollecteLue[];
  demandes?: readonly DemandeALEquipeLue[];
  faits?: readonly FaitDOpaleLu[];
  envois?: readonly EnvoiDePapierLu[];
  /** Les clés tranchées par la direction (`cloture_decisions`) : un « à revoir » tranché ne revient pas. */
  decisions?: readonly DecisionLue[];
  /** Au-delà, un rendez-vous ou une pièce ne fait plus de dossier (le ménage) ; 120 jours sans réglage. Un reste dû n'a pas d'horizon. */
  horizonJours?: number;
  /** Un reçu part encore seul tant de jours après le règlement ; au-delà il attend son oui. Sept sans réglage. */
  rattrapageDuRecuJours?: number;
  /** La question à l'équipe ne se pose que pour un rendez-vous passé depuis tant de jours au plus. Sept sans réglage. */
  fenetreDeLaQuestionJours?: number;
};

export const HORIZON_PAR_DEFAUT_JOURS = 120;
export const RATTRAPAGE_DU_RECU_PAR_DEFAUT_JOURS = 7;
/** LE GARDE-FOU DE LA QUESTION (26 décembre 2026). Le premier passage actif
    aurait posé 56 questions « ce rendez-vous a-t-il eu lieu ? » à quatre
    membres de l'équipe, pour des rendez-vous remontant au 27 août : personne
    ne s'en souvient, et une rafale pareille fait ignorer les suivantes. La
    question ne se pose que pour un rendez-vous passé depuis tant de jours au
    plus ; au-delà, le dossier va aux arbitrages, et la direction dit l'état
    (Venue, Absente, Annulé) depuis le panneau. */
export const FENETRE_DE_LA_QUESTION_JOURS = 7;
/** Et jamais plus de tant de questions par personne et par passage ; les
    autres attendent l'heure suivante, les plus récentes d'abord. */
export const QUESTIONS_PAR_PERSONNE_ET_PASSAGE = 5;
/** Au-delà de ce pourcentage, une remise appartient à la direction (la règle des plafonds de `pricing.ts`). */
export const PLAFOND_DE_REMISE_PCT = 49;

/* ── LES PETITS JUGES ───────────────────────────────────────────────────── */

const estFacture = (p: PieceLue): boolean => (p.kind ?? 'facture') === 'facture' && !p.pourboireDe;
const estDevis = (p: PieceLue): boolean => p.kind === 'devis';

const joursEntre = (a: string, b: string): number => {
  const [a1, a2, a3] = a.slice(0, 10).split('-').map(Number);
  const [b1, b2, b3] = b.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(b1, b2 - 1, b3) - Date.UTC(a1, a2 - 1, a3)) / JOUR_MS);
};

const MOYENS_ELECTRONIQUES = /momo|mobile money|moov|kkiapay|fedapay|collection|carte|virement/i;
/** L'argent qui passe par une banque ou un opérateur : il se rapproche. Les espèces, l'acompte et l'avoir, non. */
export const estElectronique = (v: Pick<VersementLu, 'method'>): boolean => MOYENS_ELECTRONIQUES.test(v.method ?? '');

/** Le reste d'une pièce : son total moins ses versements (la même lecture qu'`invoiceResteXof`). */
export const resteDeLaPiece = (p: PieceLue): number =>
  Math.max(0, totalDeLaPiece(p) - versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0));

const signalesEnAttente = (p: PieceDuBureau): SignaleLu[] => (p.signales ?? []).filter((s) => !s.confirme && !s.refuse && (Number(s.amountXof) || 0) > 0);

/** La plus forte remise en pourcentage d'un rendez-vous, lignes et ensemble. */
export function remiseMaxPct(a: RdvLu): number {
  const lignes = (a.remisesLignes ?? []).map((r) => Number(r?.pct) || 0);
  return Math.max(Number(a.discountPct) || 0, ...lignes, 0);
}

/** LE PRIX D'UN RENDEZ-VOUS EST-IL SÛR ? Connu et positif ; figé à la pose
    ou relu d'une tête sans prix convenus ; une seule remise ; sous le
    plafond. Sinon, il se tranche : Opale n'émet pas une facture sur un prix
    qu'elle ne peut pas expliquer. */
export function prixEstSur(a: RdvDuBureau, fiche?: FicheLue): { sur: boolean; pourquoi: string[] } {
  const pourquoi: string[] = [];
  if (typeof a.prixXof !== 'number' || !(a.prixXof > 0)) pourquoi.push('prix inconnu');
  if (!a.prixFige && fiche?.prixConvenus) pourquoi.push('prix convenus sur sa fiche, prix du rendez-vous relu du tarif');
  const natures = remisesDuRdv(a, fiche).filter((n) => n !== 'prix convenus');
  if (natures.length > 1) pourquoi.push(`deux remises (${natures.join(' et ')})`);
  const pct = remiseMaxPct(a);
  if (pct > PLAFOND_DE_REMISE_PCT) pourquoi.push(`remise de ${pct} %, au-delà de ${PLAFOND_DE_REMISE_PCT} %`);
  return { sur: pourquoi.length === 0, pourquoi };
}

const finDuRdvMin = (a: RdvLu): number => (minutesDeLHeure(a.time) ?? 0) + Math.max(1, Math.round(Number(a.dureeMin) || 60));

/** L'état du rendez-vous à l'instant, la lecture de Grenat (début, durée, statut). */
export function etatDuRendezVous(a: RdvLu, f: Pick<FaitsDuBureau, 'aujourdhui' | 'maintenantMs'>): EtatRendezVous {
  if (a.status === 'annulé') return a.absente ? 'absente' : 'annule';
  if (a.status === 'honoré') return 'honore';
  const ici = aCotonouLe(f.maintenantMs);
  const minutes = ici.jour > a.date ? 24 * 60 + 1 : ici.jour < a.date ? -1 : ici.minutes;
  if (minutes >= finDuRdvMin(a)) return 'passe-sans-etat';
  const debut = minutesDeLHeure(a.time);
  return debut !== null && minutes >= debut ? 'en-cours' : 'a-venir';
}

/* ── LA TRANSMISSION ────────────────────────────────────────────────────── */

export function etatDeLaTransmission(
  p: PieceLue, o: { fiche?: FicheLue; payeuse?: FicheLue; envois?: readonly EnvoiDePapierLu[]; aujourdhui: string; rattrapageJours: number },
): { etat: EtatTransmission; dit: string; papier?: 'recu' | 'facture'; dernierPaiement?: string } {
  const terminee = p.status === 'payée' || p.status === 'envoyée';
  if (!terminee) return { etat: 'sans-objet', dit: p.status === 'brouillon' ? 'brouillon : pas de papier tant qu’elle n’est pas terminée' : 'pas terminée' };
  if (p.whatsapp?.partieLe) return { etat: 'transmise', dit: 'papier parti sur son WhatsApp' };
  const ligne = (o.envois ?? []).find((e) => e.invoiceId === p.id && (e.type ?? 'papier-de-la-piece') === 'papier-de-la-piece');
  if (ligne && ['en-attente', 'retenu', 'en-envoi', 'à-préparer', 'envoyé'].includes(ligne.statut ?? '')) return { etat: 'transmise', dit: 'papier en salle d’attente' };
  if (ligne && ligne.statut === 'écarté') return { etat: 'exceptee', dit: 'papier écarté de la salle par une main' };
  const destinataire = o.payeuse?.aUnNumero ? o.payeuse : o.fiche;
  if (!destinataire) return { etat: 'exceptee', dit: 'vente sans fiche : pas de papier' };
  if (destinataire.sansPapiersWa) return { etat: 'exceptee', dit: 'pas de reçu ni de facture par WhatsApp (sa fiche le dit)' };
  if (!destinataire.aUnNumero) return { etat: 'exceptee', dit: 'pas de numéro sur sa fiche : le papier ne peut pas partir' };
  const reste = resteDeLaPiece(p);
  if (reste > 0) return { etat: 'a-autoriser', dit: 'la facture à régler attend l’autorisation de la direction', papier: 'facture' };
  const dernierPaiement = versementsDeLaPiece(p).map((v) => v.date ?? p.date ?? '').filter(Boolean).sort().at(-1) ?? p.date ?? o.aujourdhui;
  const age = joursEntre(dernierPaiement, o.aujourdhui);
  if (age > o.rattrapageJours) return { etat: 'a-autoriser', dit: `réglée il y a ${age} jours : le reçu ne part plus seul`, papier: 'recu', dernierPaiement };
  return { etat: 'a-transmettre', dit: 'le reçu n’est pas parti', papier: 'recu', dernierPaiement };
}

/* ── LE PAIEMENT ET LE RAPPROCHEMENT D'UNE PIÈCE ────────────────────────── */

function paiementDeLaPiece(p: PieceDuBureau): { etat: EtatPaiement; resteXof: number; signaleXof: number } {
  const total = totalDeLaPiece(p);
  const verse = versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0);
  const signale = signalesEnAttente(p).reduce((s, x) => s + (Number(x.amountXof) || 0), 0);
  const reste = Math.max(0, total - verse);
  if (signale > 0) return { etat: 'a-verifier', resteXof: reste, signaleXof: signale };
  if (total <= 0) return { etat: 'sans-objet', resteXof: 0, signaleXof: 0 };
  if (verse > total) return { etat: 'trop-percu', resteXof: 0, signaleXof: 0 };
  if (reste === 0) return { etat: 'complet', resteXof: 0, signaleXof: 0 };
  return { etat: verse > 0 ? 'partiel' : 'rien', resteXof: reste, signaleXof: 0 };
}

/** L'argent électronique d'une pièce est rapproché dès qu'il vit sur elle
    (`verse_sur_la_piece`, `range_sur_sa_piece` l'y posent) ; ce qui reste à
    rapprocher, ce sont les collectes SANS pièce, qui font leur propre dossier. */
function rapprochementDeLaPiece(p: PieceLue): EtatRapprochement {
  const vs = versementsDeLaPiece(p);
  if (!vs.some(estElectronique)) return 'sans-objet';
  return 'rapproche';
}

/* ── LE JUGE ────────────────────────────────────────────────────────────── */

const priorite = (ageJours: number, argentXof: number): number => Math.max(0, ageJours) + Math.round(Math.max(0, argentXof) / 10_000);

const heureDite = (a: RdvLu): string | undefined => {
  const m = minutesDeLHeure(a.time);
  return m === null ? undefined : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function dossiersDuBureau(f: FaitsDuBureau): DossierDEncaissement[] {
  const horizon = f.horizonJours ?? HORIZON_PAR_DEFAUT_JOURS;
  const rattrapage = f.rattrapageDuRecuJours ?? RATTRAPAGE_DU_RECU_PAR_DEFAUT_JOURS;
  const fenetreQuestion = f.fenetreDeLaQuestionJours ?? FENETRE_DE_LA_QUESTION_JOURS;
  const tranchees = new Set((f.decisions ?? []).map((d) => d.cle));
  const demandeDe = new Map((f.demandes ?? []).map((d) => [d.rdvId, d] as const));
  const faitsDe = (reference: string): string[] => (f.faits ?? []).filter((x) => x.reference === reference).sort((a, b) => a.le.localeCompare(b.le)).map((x) => x.dit);
  const pieces = f.pieces.filter((p) => !f.branchId || !p.branchId || p.branchId === f.branchId);
  const rdvs = f.rdvs.filter((a) => !f.branchId || !a.branchId || a.branchId === f.branchId);
  const ficheDe = (id?: string): FicheLue | undefined => (id ? f.fiches.find((c) => c.id === id) : undefined);
  const out: DossierDEncaissement[] = [];
  const piecesVues = new Set<string>();

  /* Les pièces qu'aucun rendez-vous ne nomme : candidates au lien. */
  const nommees = new Set<string>();
  for (const a of rdvs) for (const p of piecesDuRdv(a, pieces)) nommees.add(p.id);
  const orphelines = pieces.filter((p) => estFacture(p) && !p.apptId && !nommees.has(p.id));

  /* ── UN DOSSIER PAR RENDEZ-VOUS PASSÉ ─────────────────────────────────── */
  for (const a of rdvs) {
    const age = joursEntre(a.date, f.aujourdhui);
    if (age < 0 || age > horizon) continue;
    const etatRdv = etatDuRendezVous(a, f);
    if (etatRdv === 'a-venir' || etatRdv === 'en-cours') continue;
    const fiche = ficheDe(a.clientId);
    const leurs = piecesDuRdv(a, pieces) as PieceDuBureau[];
    for (const p of leurs) piecesVues.add(p.id);
    const piece = leurs[0];
    const reference = `enc:rdv:${a.id}`;
    const base = {
      reference, genre: 'rendez-vous' as const, rdvId: a.id, clientId: a.clientId, jour: a.date, heure: heureDite(a), libelle: a.libelle,
      pieceId: piece?.id, numero: piece?.number, fait: faitsDe(reference),
    };
    const recu = argentDuCarnet(a) + acompteRecu(a);
    const reste = resteDuRdv(a);

    /* Annulé, absente : un dossier clos, sauf si de l'argent a été reçu (un acompte à rendre ou à garder : la direction). */
    if (etatRdv === 'annule' || etatRdv === 'absente') {
      if (recu > 0 && !tranchees.has(`acompte:${a.id}`)) {
        out.push({
          ...base, boite: 'arbitrage', priorite: priorite(age, recu), argentXof: recu,
          etats: { rendezVous: etatRdv, prestations: 'inconnues', ticket: 'absent', facture: leurs.length ? 'emise' : 'aucune', paiement: 'partiel', rapprochement: 'sans-objet', transmission: 'sans-objet' },
          probleme: `${etatRdv === 'absente' ? 'Absente' : 'Annulé'}, ${francsDits(recu)} reçus`,
          trouve: [`${francsDits(recu)} au Carnet (acompte ou versement)`],
          proposition: 'Garder l’acompte, le rendre, ou le reporter sur sa prochaine venue : la direction dit.',
          decision: { genre: 'trancher', dit: 'Que devient cet argent ?' }, cleDeDecision: `acompte:${a.id}`, manque: [],
        });
      }
      continue;
    }

    /* PASSÉ, SANS ÉTAT : personne n'a dit si elle est venue. Réglé en entier,
       Grenat le passe honoré seul ; sinon Opale demande à l'équipe (lot 2),
       et le dossier attend sa réponse. */
    if (etatRdv === 'passe-sans-etat') {
      const demande = demandeDe.get(a.id);
      const etats: SeptEtats = {
        rendezVous: 'passe-sans-etat', prestations: 'prevues', ticket: piece ? 'fige' : 'absent',
        facture: piece ? (piece.status === 'brouillon' ? 'brouillon' : piece.status === 'payée' ? 'soldee' : 'emise') : 'aucune',
        paiement: recu > 0 ? (reste === 0 ? 'complet' : 'partiel') : 'rien', rapprochement: 'sans-objet', transmission: 'sans-objet',
      };
      const argent = typeof reste === 'number' ? reste : (a.prixXof ?? 0);
      if (typeof a.prixXof === 'number' && a.prixXof > 0 && recu > 0 && reste === 0) {
        out.push({
          ...base, etats: { ...etats, paiement: 'complet' }, boite: 'pret', priorite: priorite(age, 0), argentXof: 0,
          probleme: 'Réglé en entier, encore « confirmé »',
          trouve: [`${francsDits(recu)} reçus pour ${francsDits(a.prixXof)}`],
          proposition: 'Grenat le passe honoré.',
          gesteSur: { genre: 'passer-honore', cle: `honore:${a.id}`, rdvId: a.id, dit: `${a.date} ${base.heure ?? ''} : réglé en entier, encore « confirmé » ; passer honoré.` },
          manque: [],
        });
        continue;
      }
      if (demande?.reponse) {
        /* La réponse est là : l'état qu'elle dit s'écrit sur le rendez-vous
           (geste sûr `noter-l-etat`, au Trône ou par la routine), et le
           dossier suit son cours (honoré : la facture ; absente, annulé : clos). */
        const etat = etatDitParLEquipe(demande.reponse);
        out.push({
          ...base, etats, boite: 'pret', priorite: priorite(age, argent), argentXof: argent,
          probleme: 'Passé sans état : l’équipe a répondu',
          trouve: [`L’équipe dit : ${demande.reponse === 'venue' ? 'venue' : demande.reponse === 'absente' ? 'absente' : 'annulée'}${demande.repondueLe ? ` (${demande.repondueLe.slice(0, 10)})` : ''}`],
          proposition: etat === 'honoré' ? 'Passer honoré, puis préparer la facture.' : etat === 'absente' ? 'Noter absente.' : 'Noter annulé.',
          gesteSur: { genre: 'noter-l-etat', cle: `etat:${a.id}`, rdvId: a.id, etat, dit: `${a.date} ${base.heure ?? ''} : l’équipe dit ${demande.reponse} ; noter ${etat}.` },
          manque: [],
        });
        continue;
      }
      /* TROP VIEUX POUR L'ÉQUIPE (le garde-fou du 26 décembre 2026) : au-delà
         de la fenêtre, et tant qu'aucune question n'a été posée, Opale ne
         demande plus ; la direction dit l'état, ou tranche. */
      if (!demande && age > fenetreQuestion) {
        if (tranchees.has(`venue:${a.id}`)) continue;
        out.push({
          ...base, etats, boite: 'arbitrage', priorite: priorite(age, argent), argentXof: argent,
          probleme: `Passé depuis ${age} jours sans état`,
          trouve: [recu > 0 ? `${francsDits(recu)} reçus` : 'rien reçu', `Plus de ${fenetreQuestion} jours : Opale ne demande plus à l’équipe, qui ne s’en souviendrait pas`],
          proposition: 'La direction dit : venue, absente ou annulée.',
          decision: { genre: 'venue', dit: 'Venue, absente ou annulée ?' }, cleDeDecision: `venue:${a.id}`, manque: [],
        });
        continue;
      }
      out.push({
        ...base, etats, boite: 'attend', priorite: priorite(age, argent), argentXof: argent,
        probleme: 'Passé sans état : venue, absente ou annulée ?',
        trouve: [recu > 0 ? `${francsDits(recu)} reçus` : 'rien reçu', ...(demande ? [`Demandé à l’équipe le ${demande.le.slice(0, 10)}`] : [])],
        proposition: demande ? 'La question est posée à l’équipe ; Opale attend sa réponse.' : 'Opale demande à l’équipe par WhatsApp : « Ce rendez-vous a-t-il eu lieu ? »',
        ...(demande ? {} : { gesteSur: { genre: 'demander-a-l-equipe', cle: `venue:${a.id}`, rdvId: a.id, dit: `${a.date} ${base.heure ?? ''} : passé, sans état ; demander à l’équipe.` } }),
        decision: { genre: 'venue', dit: 'Venue, absente ou annulée ?' },
        manque: ['la réponse de l’équipe'],
      });
      continue;
    }

    /* HONORÉ. */
    const prestations: EtatPrestations = leurs.length ? 'figees' : 'declarees';
    if (leurs.length === 0) {
      /* Sans facture : une orpheline à relier (un seul candidat), sinon une
         facture à émettre au prix sûr, sinon un arbitrage. */
      const candidates = orphelines.filter((p) => !!a.clientId && (p.clientId === a.clientId || p.forClientId === a.clientId) && p.date === a.date
        && typeof a.prixXof === 'number' && rituelDeLaPiece(p) === a.prixXof);
      if (candidates.length === 1) {
        const p = candidates[0];
        piecesVues.add(p.id);
        out.push({
          ...base, pieceId: p.id, numero: p.number, boite: 'pret', priorite: priorite(age, 0), argentXof: 0,
          etats: { rendezVous: 'honore', prestations: 'figees', ticket: 'fige', facture: p.status === 'payée' ? 'soldee' : 'emise', paiement: paiementDeLaPiece(p).etat, rapprochement: rapprochementDeLaPiece(p), transmission: 'sans-objet' },
          probleme: 'Honoré, sa facture n’est reliée à rien',
          trouve: [`${p.number ?? p.id} : même cliente, même jour, même prix (${francsDits(rituelDeLaPiece(p))})`],
          proposition: 'Grenat relie la facture au rendez-vous.',
          gesteSur: { genre: 'relier-la-piece', cle: `relier:${a.id}`, rdvId: a.id, pieceId: p.id, dit: `${p.number ?? p.id} est la sienne ; la relier.` },
          manque: [],
        });
        continue;
      }
      if (!((a.prixXof ?? 0) > 0 || recu > 0)) continue; // une venue sans prix ni argent : rien à encaisser (une séance de suite, un geste)
      if (tranchees.has(`sans-facture:${a.id}`)) continue;
      /* « Confirmer ce prix » (la direction) : le prix relu devient sûr, Opale émet. */
      const surete = tranchees.has(`prix-confirme:${a.id}`) ? { sur: true, pourquoi: ['Prix confirmé par la direction'] } : prixEstSur(a, fiche);
      const argent = a.prixXof ?? recu;
      const etats: SeptEtats = {
        rendezVous: 'honore', prestations, ticket: surete.sur ? 'pret' : 'douteux', facture: 'aucune',
        paiement: recu > 0 ? (reste === 0 ? 'complet' : 'partiel') : 'rien', rapprochement: 'sans-objet', transmission: 'sans-objet',
      };
      if (candidates.length > 1) {
        out.push({
          ...base, etats: { ...etats, ticket: 'douteux' }, boite: 'arbitrage', priorite: priorite(age, argent), argentXof: argent,
          probleme: `Honoré sans facture reliée : ${candidates.length} factures pourraient être la sienne`,
          trouve: candidates.map((p) => `${p.number ?? p.id} du ${p.date ?? '?'}, ${francsDits(rituelDeLaPiece(p))}`),
          proposition: 'Dire laquelle est la sienne, ou aucune.',
          decision: { genre: 'trancher', dit: 'Quelle facture est la sienne ?' }, cleDeDecision: `sans-facture:${a.id}`, manque: [],
        });
        continue;
      }
      if (surete.sur) {
        out.push({
          ...base, etats, boite: 'pret', priorite: priorite(age, argent), argentXof: argent,
          probleme: 'Honoré sans facture',
          trouve: [`Prix ${a.prixFige ? 'figé' : 'du tarif'} : ${francsDits(a.prixXof ?? 0)}`, ...surete.pourquoi, recu > 0 ? `${francsDits(recu)} déjà reçus au Carnet` : 'rien reçu'],
          proposition: `Émettre la facture à ${francsDits(a.prixXof ?? 0)}${recu > 0 ? `, avec ses ${francsDits(recu)} reçus` : ''}.`,
          gesteSur: { genre: 'emettre-la-facture', cle: `facture:${a.id}`, rdvId: a.id, montantXof: a.prixXof ?? 0, dit: `${a.date} ${base.heure ?? ''} : honoré sans facture, prix sûr ; émettre la facture à ${francsDits(a.prixXof ?? 0)}.` },
          manque: [],
        });
      } else {
        out.push({
          ...base, etats, boite: 'arbitrage', priorite: priorite(age, argent), argentXof: argent,
          probleme: 'Honoré sans facture, prix à trancher',
          trouve: surete.pourquoi.concat(recu > 0 ? [`${francsDits(recu)} déjà reçus au Carnet`] : []),
          proposition: 'Dire le prix, ou confirmer celui du rendez-vous ; Opale émet ensuite.',
          decision: { genre: 'prix', dit: 'Quel prix pour cette venue ?', options: [typeof a.prixXof === 'number' ? `Celui du rendez-vous, ${francsDits(a.prixXof)}` : 'Celui du tarif', 'Un autre prix'] },
          cleDeDecision: `prix-confirme:${a.id}`, manque: ['un prix sûr'],
        });
      }
      continue;
    }

    /* Honoré avec pièce(s). */
    if (leurs.length > 1 && !tranchees.has(`deux-factures:${a.id}`)) {
      out.push({
        ...base, boite: 'arbitrage', priorite: priorite(age, leurs.reduce((s, p) => s + resteDeLaPiece(p), 0)), argentXof: leurs.reduce((s, p) => s + totalDeLaPiece(p), 0),
        etats: { rendezVous: 'honore', prestations, ticket: 'fige', facture: 'plusieurs', paiement: 'sans-objet', rapprochement: 'sans-objet', transmission: 'sans-objet' },
        probleme: `${leurs.length} factures pour un seul rendez-vous`,
        trouve: leurs.map((p) => `${p.number ?? p.id} : ${francsDits(totalDeLaPiece(p))}, reste ${francsDits(resteDeLaPiece(p))}`),
        proposition: 'Rassembler les pièces, ou dire laquelle est de trop.',
        decision: { genre: 'trancher', dit: 'Laquelle garder ?' }, cleDeDecision: `deux-factures:${a.id}`, manque: [],
      });
      continue;
    }
    const p = piece;
    const paiement = paiementDeLaPiece(p);
    const facture: EtatFacture = p.status === 'brouillon' ? 'brouillon' : p.status === 'payée' || (paiement.etat === 'complet' && p.status !== 'brouillon') ? 'soldee' : 'emise';
    const transmission = etatDeLaTransmission(p, { fiche, payeuse: ficheDe(p.clientId), envois: f.envois, aujourdhui: f.aujourdhui, rattrapageJours: rattrapage });
    const etats: SeptEtats = { rendezVous: 'honore', prestations, ticket: 'fige', facture, paiement: paiement.etat, rapprochement: rapprochementDeLaPiece(p), transmission: transmission.etat };
    const contradictions: string[] = [];
    const clesDesContradictions: string[] = [];
    if (typeof a.prixXof === 'number' && rituelDeLaPiece(p) !== a.prixXof && !tranchees.has(`prix:${a.id}`)) clesDesContradictions.push(`prix:${a.id}`);
    if (typeof a.prixXof === 'number' && rituelDeLaPiece(p) !== a.prixXof && !tranchees.has(`prix:${a.id}`)) contradictions.push(`prix différent : ${francsDits(a.prixXof)} au rendez-vous, ${francsDits(rituelDeLaPiece(p))} sur ${p.number ?? 'la facture'}`);
    const surLaPiece = argentDuRituelSurLaPiece(p);
    const auCarnet = argentDuCarnet(a);
    if (surLaPiece !== auCarnet && !tranchees.has(`argent:${a.id}`)) clesDesContradictions.push(`argent:${a.id}`);
    if (surLaPiece !== auCarnet && !tranchees.has(`argent:${a.id}`)) contradictions.push(`argent différent : ${francsDits(auCarnet)} au Carnet, ${francsDits(surLaPiece)} sur ${p.number ?? 'la facture'}`);
    if (contradictions.length) {
      out.push({
        ...base, etats, boite: 'arbitrage', priorite: priorite(age, paiement.resteXof), argentXof: Math.max(paiement.resteXof, Math.abs(surLaPiece - auCarnet)),
        probleme: contradictions.length > 1 ? 'Le rendez-vous et la facture ne disent pas la même chose' : contradictions[0].replace(/^./, (x) => x.toUpperCase()),
        trouve: contradictions, proposition: 'Dire lequel a raison ; Opale aligne l’autre.',
        decision: { genre: 'trancher', dit: 'Le Carnet ou la facture ?' }, cleDeDecision: clesDesContradictions[0], manque: [],
      });
      continue;
    }
    if (facture === 'brouillon') {
      const surete = tranchees.has(`prix-confirme:${a.id}`) ? { sur: true, pourquoi: ['Prix confirmé par la direction'] } : prixEstSur(a, fiche);
      out.push({
        ...base, etats, boite: surete.sur ? 'pret' : 'arbitrage', priorite: priorite(age, totalDeLaPiece(p)), argentXof: totalDeLaPiece(p),
        probleme: `${p.number ?? 'Sa facture'} est encore un brouillon`,
        trouve: [`${francsDits(totalDeLaPiece(p))} sur le brouillon`, ...surete.pourquoi],
        proposition: surete.sur ? 'Terminer la facture au prix du rendez-vous.' : 'Dire le prix, puis terminer la facture.',
        ...(surete.sur ? { gesteSur: { genre: 'emettre-la-facture', cle: `facture:${a.id}`, rdvId: a.id, montantXof: totalDeLaPiece(p), dit: `${p.number ?? p.id} : brouillon au prix sûr ; la terminer.` } } : { decision: { genre: 'prix', dit: 'Quel prix ?', options: [`Celui du brouillon, ${francsDits(totalDeLaPiece(p))}`, 'Un autre prix'] }, cleDeDecision: `prix-confirme:${a.id}` }),
        manque: surete.sur ? [] : ['un prix sûr'],
      });
      continue;
    }
    if (paiement.etat === 'a-verifier') {
      out.push({
        ...base, etats, boite: 'a-verifier', priorite: priorite(age, paiement.signaleXof), argentXof: paiement.signaleXof,
        probleme: `${francsDits(paiement.signaleXof)} signalés, pas encore prouvés`,
        trouve: signalesEnAttente(p).map((s) => `${francsDits(Number(s.amountXof) || 0)} par ${s.method ?? '?'}${s.reference ? ` · réf. ${s.reference}` : ' · sans référence'}`),
        proposition: 'Vérifier l’entrée d’argent ; confirmer ou refuser. Une capture seule ne suffit pas.',
        decision: { genre: 'verifier-le-paiement', dit: 'L’argent est-il entré ?' }, manque: ['la preuve du virement'],
      });
      continue;
    }
    if (paiement.etat === 'trop-percu' && !tranchees.has(`trop-percu:${a.id}`)) {
      out.push({
        ...base, etats, boite: 'arbitrage', priorite: priorite(age, 0), argentXof: 0,
        probleme: 'Plus reçu que facturé', trouve: [`${francsDits(totalDeLaPiece(p))} facturés, ${francsDits(versementsDeLaPiece(p).reduce((s, v) => s + (Number(v.amountXof) || 0), 0))} reçus`],
        proposition: 'Un pourboire mal rangé, ou un avoir à poser : la direction dit.', decision: { genre: 'trancher', dit: 'Pourboire, avoir, ou erreur ?' }, cleDeDecision: `trop-percu:${a.id}`, manque: [],
      });
      continue;
    }
    if (transmission.etat === 'a-transmettre') {
      out.push({
        ...base, etats, boite: 'pret', priorite: priorite(age, 0), argentXof: 0,
        probleme: 'Réglée, le reçu n’est pas parti', trouve: [transmission.dit],
        proposition: 'Le reçu part par la salle d’attente.',
        gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, rdvId: a.id, papier: 'recu', montantXof: totalDeLaPiece(p), dit: `${p.number ?? p.id} : le reçu part par la salle.` },
        manque: [],
      });
      continue;
    }
    if (transmission.etat === 'a-autoriser') {
      const papier = transmission.papier ?? 'facture';
      out.push({
        ...base, etats, boite: paiement.resteXof > 0 ? 'a-transmettre' : 'a-transmettre', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof,
        probleme: papier === 'facture' ? `Facture à régler non transmise, ${francsDits(paiement.resteXof)} dus` : 'Réglée, reçu jamais parti',
        trouve: [transmission.dit],
        proposition: papier === 'facture' ? 'Envoyer la facture à la cliente (votre oui, règle du 14 novembre).' : 'Envoyer le reçu, même tard (votre oui).',
        gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, rdvId: a.id, papier, montantXof: papier === 'facture' ? paiement.resteXof : totalDeLaPiece(p), dit: `${p.number ?? p.id} : ${papier === 'facture' ? 'la facture' : 'le reçu'} part par la salle, sur votre oui.` },
        decision: { genre: 'autoriser-le-papier', dit: 'Envoyer ?' }, manque: ['votre oui'],
      });
      continue;
    }
    if (paiement.resteXof > 0) {
      out.push({
        ...base, etats, boite: 'a-recouvrer', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof,
        probleme: `${francsDits(paiement.resteXof)} restent dus`, trouve: [`Facture ${p.number ?? p.id} ${transmission.etat === 'transmise' ? 'transmise' : transmission.dit}`],
        proposition: 'Faire le point avec elle (relances, plan).', manque: ['son règlement'],
      });
      continue;
    }
    out.push({ ...base, etats, boite: 'fait', priorite: 0, argentXof: 0, probleme: '', trouve: [], proposition: '', manque: [] });
  }

  /* ── LES PIÈCES SANS RENDEZ-VOUS (ventes libres, factures à part) ─────── */
  for (const p of pieces) {
    if (piecesVues.has(p.id) || !estFacture(p) || !p.date) continue;
    const age = joursEntre(p.date, f.aujourdhui);
    if (age < 0) continue;
    const paiement = paiementDeLaPiece(p);
    const fiche = ficheDe(p.forClientId ?? p.clientId);
    const transmission = etatDeLaTransmission(p, { fiche, payeuse: ficheDe(p.clientId), envois: f.envois, aujourdhui: f.aujourdhui, rattrapageJours: rattrapage });
    const reference = `enc:piece:${p.id}`;
    const base = { reference, genre: 'piece' as const, pieceId: p.id, numero: p.number, clientId: p.clientId, jour: p.date, fait: faitsDe(reference) };
    const facture: EtatFacture = p.status === 'brouillon' ? 'brouillon' : paiement.etat === 'complet' || p.status === 'payée' ? 'soldee' : 'emise';
    const etats: SeptEtats = { rendezVous: 'sans-rendez-vous', prestations: 'figees', ticket: 'fige', facture, paiement: paiement.etat, rapprochement: rapprochementDeLaPiece(p), transmission: transmission.etat };
    if (facture === 'brouillon') {
      if (age > horizon) continue;
      out.push({ ...base, etats, boite: 'attend', priorite: priorite(age, totalDeLaPiece(p)), argentXof: totalDeLaPiece(p), probleme: `${p.number ?? 'Une facture'} est restée brouillon`, trouve: [`${francsDits(totalDeLaPiece(p))}, du ${p.date}`], proposition: 'La terminer, ou l’effacer si elle ne vaut plus.', decision: { genre: 'trancher', dit: 'Terminer ou effacer ?' }, manque: [] });
      continue;
    }
    if (paiement.etat === 'a-verifier') {
      out.push({ ...base, etats, boite: 'a-verifier', priorite: priorite(age, paiement.signaleXof), argentXof: paiement.signaleXof, probleme: `${francsDits(paiement.signaleXof)} signalés, pas encore prouvés`, trouve: signalesEnAttente(p).map((s) => `${francsDits(Number(s.amountXof) || 0)} par ${s.method ?? '?'}${s.reference ? ` · réf. ${s.reference}` : ''}`), proposition: 'Vérifier l’entrée d’argent ; confirmer ou refuser.', decision: { genre: 'verifier-le-paiement', dit: 'L’argent est-il entré ?' }, manque: ['la preuve'] });
      continue;
    }
    if (transmission.etat === 'a-transmettre' && age <= horizon) {
      out.push({ ...base, etats, boite: 'pret', priorite: priorite(age, 0), argentXof: 0, probleme: 'Réglée, le reçu n’est pas parti', trouve: [transmission.dit], proposition: 'Le reçu part par la salle d’attente.', gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, papier: 'recu', montantXof: totalDeLaPiece(p), dit: `${p.number ?? p.id} : le reçu part par la salle.` }, manque: [] });
      continue;
    }
    if (transmission.etat === 'a-autoriser' && (paiement.resteXof > 0 || age <= horizon)) {
      const papier = transmission.papier ?? 'facture';
      out.push({ ...base, etats, boite: 'a-transmettre', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof, probleme: papier === 'facture' ? `Facture à régler non transmise, ${francsDits(paiement.resteXof)} dus` : 'Réglée, reçu jamais parti', trouve: [transmission.dit], proposition: papier === 'facture' ? 'Envoyer la facture (votre oui).' : 'Envoyer le reçu, même tard (votre oui).', gesteSur: { genre: 'envoyer-le-papier', cle: `papier:${p.id}`, pieceId: p.id, papier, montantXof: papier === 'facture' ? paiement.resteXof : totalDeLaPiece(p), dit: `${p.number ?? p.id} : le papier part par la salle, sur votre oui.` }, decision: { genre: 'autoriser-le-papier', dit: 'Envoyer ?' }, manque: ['votre oui'] });
      continue;
    }
    if (paiement.resteXof > 0) {
      out.push({ ...base, etats, boite: 'a-recouvrer', priorite: priorite(age, paiement.resteXof), argentXof: paiement.resteXof, probleme: `${francsDits(paiement.resteXof)} restent dus`, trouve: [`Facture ${p.number ?? p.id}, ${transmission.etat === 'transmise' ? 'transmise' : transmission.dit}`], proposition: 'Faire le point avec elle.', manque: ['son règlement'] });
    }
  }

  /* ── LES DEVIS ACCEPTÉS SANS SUITE ────────────────────────────────────── */
  for (const p of pieces) {
    if (!estDevis(p) || !p.date) continue;
    if (p.status !== 'acceptée' && p.status !== 'confirmé') continue;
    const age = joursEntre(p.date, f.aujourdhui);
    if (age < 0 || age > horizon) continue;
    const aSonRdv = !!p.apptId && rdvs.some((a) => a.id === p.apptId && a.status !== 'annulé');
    const rdvParDevis = rdvs.find((a) => (a as RdvLu & { devisId?: string }).devisId === p.id && a.status !== 'annulé');
    if (aSonRdv || rdvParDevis) continue;
    const reference = `enc:devis:${p.id}`;
    out.push({
      reference, genre: 'devis', pieceId: p.id, numero: p.number, clientId: p.clientId, jour: p.date, fait: faitsDe(reference),
      etats: { rendezVous: 'sans-rendez-vous', prestations: 'prevues', ticket: 'pret', facture: 'aucune', paiement: 'rien', rapprochement: 'sans-objet', transmission: 'sans-objet' },
      boite: 'attend', priorite: priorite(age, totalDeLaPiece(p)), argentXof: totalDeLaPiece(p),
      probleme: `Devis ${p.status === 'confirmé' ? 'confirmé' : 'accepté'} sans rendez-vous`,
      trouve: [`${p.number ?? p.id} : ${francsDits(totalDeLaPiece(p))}, ${p.status} le ${p.date}`],
      proposition: 'Lui proposer sa place (Opale, par WhatsApp), ou poser le rendez-vous.',
      decision: { genre: 'trancher', dit: 'Poser le rendez-vous ?' }, manque: ['une date'],
    });
  }

  /* ── LES COLLECTES SANS PIÈCE ─────────────────────────────────────────── */
  for (const c of f.collectes ?? []) {
    const jour = c.le.slice(0, 10);
    const age = joursEntre(jour, f.aujourdhui);
    const reference = `enc:collecte:${c.id}`;
    const candidates = pieces.filter((p) => estFacture(p) && p.status !== 'brouillon' && (!c.clientId || p.clientId === c.clientId || p.forClientId === c.clientId) && resteDeLaPiece(p) === c.montantXof);
    out.push({
      reference, genre: 'collecte', clientId: c.clientId, jour, fait: faitsDe(reference),
      etats: { rendezVous: 'sans-rendez-vous', prestations: 'inconnues', ticket: 'absent', facture: 'aucune', paiement: 'complet', rapprochement: 'a-rapprocher', transmission: 'sans-objet' },
      boite: 'a-verifier', priorite: priorite(age, c.montantXof), argentXof: c.montantXof,
      probleme: `${francsDits(c.montantXof)} reçus par ${c.moyen}, sans pièce`,
      trouve: [`Reçu le ${jour}${c.reference ? ` · réf. ${c.reference}` : ''}${c.clientId ? '' : ' · payeuse non identifiée'}`, ...(candidates.length ? [`${candidates.length === 1 ? 'Une facture a' : `${candidates.length} factures ont`} exactement ce reste : ${candidates.map((p) => p.number ?? p.id).join(', ')}`] : [])],
      proposition: candidates.length === 1 ? `Ranger sur ${candidates[0].number ?? candidates[0].id} (votre oui : un paiement ne se rapproche jamais seul).` : 'Dire à quelle pièce cet argent appartient, ou « pas à elle ».',
      decision: { genre: 'ranger-la-collecte', dit: 'Sur quelle pièce ?' }, manque: ['la pièce'],
    });
  }

  return out.sort((x, y) => y.priorite - x.priorite || x.jour.localeCompare(y.jour) || x.reference.localeCompare(y.reference));
}

/* ── LES BOÎTES, COMPTÉES ───────────────────────────────────────────────── */

export type CompteDeBoite = { boite: Boite; n: number; argentXof: number };

export function comptesDesBoites(dossiers: readonly DossierDEncaissement[]): CompteDeBoite[] {
  return BOITES.map(({ k }) => {
    const siens = dossiers.filter((d) => d.boite === k);
    return { boite: k, n: siens.length, argentXof: siens.reduce((s, d) => s + d.argentXof, 0) };
  });
}

/** Les dossiers qu'un seul oui valide ensemble : ceux de la boîte « prêt »
    qui portent un geste sûr (phase F : « Permets de valider en groupe les
    dossiers complets et conformes »). Un dossier prêt qui attend une main
    (la réponse de l'équipe à appliquer) n'en est pas. */
export const dossiersAValiderEnGroupe = (dossiers: readonly DossierDEncaissement[]): DossierDEncaissement[] =>
  dossiers.filter((d) => d.boite === 'pret' && !!d.gesteSur && d.gesteSur.genre !== 'demander-a-l-equipe');

/** Ce qu'Opale fait SEULE, sans attendre : les gestes de Grenat (honoré,
    relier, le reçu du jour) et la question à l'équipe. Jamais l'émission
    d'une facture tant que le niveau « en carte » tient (choix O03 : la
    direction peut passer l'émission « seule » depuis la charte). */
export function gestesSeule(dossiers: readonly DossierDEncaissement[], o: { emissionSeule: boolean }): GesteDuBureau[] {
  const out: GesteDuBureau[] = [];
  for (const d of dossiers) {
    const g = d.gesteSur;
    if (!g) continue;
    if (d.boite === 'a-transmettre') continue; // la règle du 14 novembre
    if (g.genre === 'emettre-la-facture' && !o.emissionSeule) continue;
    out.push(g);
  }
  return out;
}

/* ── LE RAPPORT DU SOIR ─────────────────────────────────────────────────── */

const nombreDitDuBureau = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;

/** « Bureau d'Opale : 4 dossiers prêts (2 factures à émettre, 2 reçus),
    3 arbitrages, 32 attendent l'équipe, 47 soldes à recouvrer
    (1 657 000 F). » Des nombres, jamais une cliente. */
export function rapportDuSoir(dossiers: readonly DossierDEncaissement[], faitsDuJour: number): string {
  const c = Object.fromEntries(comptesDesBoites(dossiers).map((x) => [x.boite, x])) as Record<Boite, CompteDeBoite>;
  const morceaux: string[] = [];
  if (faitsDuJour) morceaux.push(`${nombreDitDuBureau(faitsDuJour, 'geste fait', 'gestes faits')} aujourd’hui`);
  if (c.pret.n) morceaux.push(`${nombreDitDuBureau(c.pret.n, 'dossier prêt', 'dossiers prêts')} à valider`);
  if (c.arbitrage.n) morceaux.push(nombreDitDuBureau(c.arbitrage.n, 'arbitrage', 'arbitrages'));
  if (c.attend.n) morceaux.push(`${c.attend.n} ${c.attend.n > 1 ? 'attendent' : 'attend'} une réponse`);
  if (c['a-verifier'].n) morceaux.push(`${nombreDitDuBureau(c['a-verifier'].n, 'paiement à vérifier', 'paiements à vérifier')} (${francsDits(c['a-verifier'].argentXof)})`);
  if (c['a-transmettre'].n) morceaux.push(`${nombreDitDuBureau(c['a-transmettre'].n, 'papier', 'papiers')} à transmettre sur votre oui`);
  if (c['a-recouvrer'].n) morceaux.push(`${nombreDitDuBureau(c['a-recouvrer'].n, 'solde à recouvrer', 'soldes à recouvrer')} (${francsDits(c['a-recouvrer'].argentXof)})`);
  if (!morceaux.length) return 'Bureau d’Opale : tout est en ordre.';
  return `Bureau d’Opale : ${morceaux.join(', ')}.`;
}

/** UN GESTE SÛR VAUT-IL ENCORE ? Relu sur les faits frais, juste avant
    d'écrire : la même règle que Grenat (`gesteToujoursValable`). */
export function gesteDuBureauToujoursValable(g: GesteDuBureau, f: FaitsDuBureau): boolean {
  const dossiers = dossiersDuBureau(f);
  /* L'état dit par la direction (le garde-fou) vaut tant que le dossier est à l'arbitrage « venue » : le rendez-vous est encore sans état. */
  if (g.genre === 'noter-l-etat' && g.parLaDirection) return dossiers.some((d) => d.rdvId === g.rdvId && d.boite === 'arbitrage' && d.decision?.genre === 'venue');
  return dossiers.some((d) => d.gesteSur?.cle === g.cle && d.gesteSur.genre === g.genre
    && (g.genre !== 'relier-la-piece' || (d.gesteSur.genre === 'relier-la-piece' && d.gesteSur.pieceId === g.pieceId)));
}

/** LES QUESTIONS D'UN PASSAGE, LIMITÉES : au plus `max` par personne (le maître
    du rendez-vous), les plus récentes d'abord ; les autres attendent l'heure
    suivante et disent pourquoi. Les gestes qui ne sont pas des questions
    passent tels quels, dans l'ordre. */
export function questionsAPoser<G extends { genre: string; cle: string; rdvId?: string }>(
  gestes: readonly G[], o: { maitreDe: (rdvId: string) => string | undefined; jourDe?: (rdvId: string) => string | undefined; max?: number },
): { gardes: G[]; ecartes: { geste: G; pourquoi: string }[] } {
  const max = o.max ?? QUESTIONS_PAR_PERSONNE_ET_PASSAGE;
  const questions = gestes.filter((g) => g.genre === 'demander-a-l-equipe' && !!g.rdvId);
  const ordre = [...questions].sort((x, y) => (o.jourDe?.(y.rdvId!) ?? '').localeCompare(o.jourDe?.(x.rdvId!) ?? ''));
  const parPersonne = new Map<string, number>();
  const gardees = new Set<G>();
  const ecartes: { geste: G; pourquoi: string }[] = [];
  for (const g of ordre) {
    const qui = o.maitreDe(g.rdvId!) ?? '';
    const n = parPersonne.get(qui) ?? 0;
    if (n >= max) { ecartes.push({ geste: g, pourquoi: `${max} questions déjà à cette personne ce passage ; la sienne attend l’heure suivante` }); continue; }
    parPersonne.set(qui, n + 1);
    gardees.add(g);
  }
  return { gardes: gestes.filter((g) => g.genre !== 'demander-a-l-equipe' || gardees.has(g)), ecartes };
}
/* ⟨/bureau-d-opale⟩ */

/* ── LES BOÎTES DANS « À TRAITER » (Aujourd'hui) ───────────────────────── */

/** Les boîtes qui appellent une main : pas « fait », et pas « solde à
    recouvrer » (les restes dus ont déjà leur ligne « Faire le point »). */
export const BOITES_A_TRAITER: readonly Boite[] = ['pret', 'arbitrage', 'attend', 'a-verifier', 'a-transmettre'];

const VERBE_DE_LA_BOITE: Record<Boite, (n: number) => string> = {
  fait: () => '',
  pret: (n) => (n > 1 ? `Valider ${n} dossiers prêts` : 'Valider 1 dossier prêt'),
  arbitrage: (n) => (n > 1 ? `Trancher ${n} arbitrages` : 'Trancher 1 arbitrage'),
  attend: (n) => (n > 1 ? `${n} dossiers attendent une réponse` : '1 dossier attend une réponse'),
  'a-verifier': (n) => (n > 1 ? `Vérifier ${n} paiements déclarés` : 'Vérifier 1 paiement déclaré'),
  'a-transmettre': (n) => (n > 1 ? `Autoriser ${n} papiers à transmettre` : 'Autoriser 1 papier à transmettre'),
  'a-recouvrer': () => '',
};

/** UNE LIGNE PAR BOÎTE, pas une par dossier (choix O01 : « une boîte dans
    À traiter et dans La journée ») : un dossier a souvent déjà sa ligne
    cliente (« Clore le rendez-vous », « Faire le point », « Vérifier le
    paiement ») ; la boîte groupe sans doubler. De l'argent : pour qui voit les
    prix. Son échéance est la fin du jour du dossier le plus ancien, pour que
    le retard se dise ; son geste ouvre le bureau sur cette boîte. */
export function actionsDuBureau(dossiers: readonly DossierDEncaissement[], o?: { francs?: (xof: number) => string; vers?: (boite: Boite) => string }): Action[] {
  const francs = o?.francs ?? francsDits;
  const vers = o?.vers ?? ((b: Boite) => `/la-journee?bureau=${b}`);
  const out: Action[] = [];
  for (const b of BOITES_A_TRAITER) {
    const siens = dossiers.filter((d) => d.boite === b);
    if (!siens.length) continue;
    const plusAncien = siens.reduce((m, d) => (d.jour < m ? d.jour : m), siens[0].jour);
    const argent = siens.reduce((s, d) => s + d.argentXof, 0);
    const detail = [BOITES.find((x) => x.k === b)?.dit ?? '', argent > 0 ? francs(argent) : ''].filter(Boolean).join(' · ');
    out.push({
      cle: `bureau:${b}`, sorte: 'encaissement', nom: 'Le bureau d’Opale',
      quoi: VERBE_DE_LA_BOITE[b](siens.length), detail,
      echeance: finDeJournee(`${plusAncien}T11:00:00.000Z`), depuis: `${plusAncien}T11:00:00.000Z`,
      geste: { libelle: 'Ouvrir le bureau', vers: vers(b) },
    });
  }
  return out;
}

/* ── LE JOURNAL DU BUREAU, SON MÉNAGE ──────────────────────────────────── */

/** Les lignes du journal qui valent encore : celles de l'horizon (120 jours
    sans réglage). Le reste tombe au passage, comme les « C'est fait ». */
export function faitsAGarderDuBureau<F extends { le: string }>(faits: readonly F[], maintenantMs: number, horizonJours = HORIZON_PAR_DEFAUT_JOURS): F[] {
  const limite = maintenantMs - horizonJours * 86_400_000;
  return faits.filter((x) => { const t = Date.parse(x.le); return Number.isFinite(t) && t >= limite; });
}
/* ⟨/bureau-d-opale-trone⟩ */
