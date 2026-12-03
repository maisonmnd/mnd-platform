/* ══ LE DOSSIER COMPTABLE DU MOIS — 3 décembre 2026 ═══════════════════════
   Audit du Trône, point B14, « Un dossier comptable mensuel », validé par
   Yéman (« construis »). Il existait quatre exports séparés (dépenses,
   encaissements, chiffre des prestations, paie), aucun au plan comptable, et
   les cotisations calculées par la paie n'étaient inscrites nulle part.

   ICI, LA RÈGLE, PURE : les écritures d'un mois au plan SYSCOHADA révisé, la
   balance, les contrôles, la table de correspondance et la synthèse. L'écran
   (`routes/finances/DossierComptable.tsx`) lit les magasins, appelle
   `dossierDuMois`, puis range le paquet (journal, balance, synthèse, pièces).

   LES CHOIX, UN PAR UN :
     · LES VENTES À LEUR DATE (journal VT) : une facture au jour de la facture
       (411 au débit, 706 les prestations, 701 la Gamme, 7078 les frais de
       carte), un rituel honoré sans pièce au jour du rituel, à son net (le
       « Gagné » d'A10). L'argent, lui, se range au jour où il entre.
     · L'ENCAISSÉ EST CELUI DU TABLEAU DE BORD : les lignes de
       `lignesEncaissees` (chiffres-du-mois-pur, A10), une écriture chacune.
       Un versement dans une caisse connue : la caisse au débit, 411 au
       crédit. Un avoir consommé : 4191. Un acompte, un rituel sans pièce,
       une formation, un abonnement : le Trône ne dit pas dans quelle caisse
       l'argent est entré, il va en 471.
     · LES DÉPENSES SONT CELLES DU MOIS (`lignesDesDepenses`, A10),
       récurrentes comprises. Le tiroir, lui, ne bouge qu'au jour de la
       dépense : ce qui n'en est pas sorti reste dû (401, 422) ou attend (471).
     · CHAQUE MOUVEMENT D'UN TIROIR A SA CONTREPARTIE, avec les règles mêmes
       du relevé de caisse (`useCaisses`, routes/finances/tiroirs.tsx) :
       versements, dépenses, remboursements d'avances, coffre, avoirs, prêts,
       transferts, mouvements hors activité. Le contrôle compare, caisse par
       caisse, le journal à ce que le Trône dit du tiroir.
     · RIEN N'EST INVENTÉ : ce que le Trône ne sait pas classer part en 471
       (compte d'attente), avec sa raison, et la synthèse le dit.
     · LES COTISATIONS SONT « PRÊTES À ÊTRE RALLUMÉES » : un réglage de la
       direction, éteint par défaut. Allumé, il inscrit chaque mois ce que la
       paie calcule (CNSS et ITS) en charge et en dette ; éteint, la synthèse
       dit ce qui serait inscrit.

   Tout est en francs CFA (XOF), la seule base de la Maison. Une caisse en
   devise s'inscrit à sa contre-valeur en francs (`amountXof`). Les jours sont
   ceux du salon : l'écran passe `momentDuSalon().jour`.

   Pur : aucun magasin, aucune base, aucun React, aucune horloge. */

import { invoiceReglements, invoiceTotal, ligneNetXof } from './finance-pur';
import type {
  Cashbox, CoffreMovement, CreditMovement, Expense, Invoice, InvoiceLine, MouvementHorsActivite, PieceJointe, TransfertCaisse,
} from './finance';
import type { Pret } from './foyer';
import type { Remboursement } from './avances';
import {
  bornesDuMois, encaisseDuMois, jugeDesPieces, lignesDesDepenses, lignesEncaissees,
  type DepenseDesChiffres, type DonneesDesChiffres, type PorteurDeReglements, type RdvDesChiffres, type ReglesDesDepenses,
} from './chiffres-du-mois-pur';
import { normName } from './text';

/* ══ LE PLAN DE COMPTES ═══════════════════════════════════════════════════ */

/** Les comptes du plan SYSCOHADA révisé (Acte uniforme du 26 janvier 2017)
    dont le dossier se sert. Un compte posé par la direction hors de cette
    liste garde son numéro ; son intitulé se lit à sa racine. */
export const PLAN_SYSCOHADA: Readonly<Record<string, string>> = {
  '16': 'Emprunts et dettes assimilées',
  '162': 'Emprunts et dettes auprès des établissements de crédit',
  '168': 'Autres emprunts et dettes',
  '40': 'Fournisseurs et comptes rattachés',
  '401': 'Fournisseurs, dettes en compte',
  '41': 'Clients et comptes rattachés',
  '411': 'Clients',
  '4191': 'Clients, avances et acomptes reçus',
  '42': 'Personnel',
  '421': 'Personnel, avances et acomptes',
  '422': 'Personnel, rémunérations dues',
  '43': 'Organismes sociaux',
  '431': 'Sécurité sociale (CNSS)',
  '44': 'État et collectivités publiques',
  '447': 'État, impôts retenus à la source (ITS)',
  '46': 'Associés et groupe',
  '462': 'Associés, comptes courants',
  '47': 'Débiteurs et créditeurs divers',
  '471': 'Compte d’attente, à imputer',
  '51': 'Valeurs à encaisser',
  '513': 'Chèques à encaisser',
  '515': 'Cartes de crédit à encaisser',
  '52': 'Banques',
  '521': 'Banques locales',
  '5211': 'Banques, en monnaie nationale',
  '5215': 'Banques, en devises',
  '55': 'Instruments de monnaie électronique',
  '552': 'Monnaie électronique, téléphone portable',
  '57': 'Caisse',
  '571': 'Caisse siège social',
  '5711': 'Caisse, en monnaie nationale',
  '5712': 'Caisse, en devises',
  '58': 'Régies d’avances et virements internes',
  '581': 'Régies d’avances',
  '585': 'Virements de fonds',
  '60': 'Achats',
  '602': 'Achats de matières premières et fournitures liées',
  '604': 'Achats stockés de matières et fournitures consommables',
  '605': 'Autres achats (eau, électricité, énergie)',
  '6056': 'Achats de petit matériel et outillage',
  '608': 'Achats d’emballages',
  '61': 'Transports',
  '614': 'Transports du personnel',
  '616': 'Transports de plis',
  '618': 'Autres frais de transport',
  '62': 'Services extérieurs',
  '621': 'Sous-traitance générale',
  '622': 'Locations et charges locatives',
  '6222': 'Locations de bâtiments',
  '624': 'Entretien, réparations et maintenance',
  '627': 'Publicité, publications, relations publiques',
  '628': 'Frais de télécommunications',
  '63': 'Autres services extérieurs',
  '631': 'Frais bancaires',
  '633': 'Frais de formation du personnel',
  '64': 'Impôts et taxes',
  '641': 'Impôts et taxes directs',
  '65': 'Autres charges',
  '658': 'Charges diverses',
  '66': 'Charges de personnel',
  '661': 'Rémunérations directes versées au personnel national',
  '664': 'Charges sociales',
  '67': 'Frais financiers et charges assimilées',
  '671': 'Intérêts des emprunts',
  '674': 'Autres intérêts',
  '70': 'Ventes',
  '701': 'Ventes de marchandises',
  '706': 'Services vendus',
  '7078': 'Autres produits accessoires',
  '82': 'Produits des cessions d’immobilisations',
  '822': 'Produits des cessions d’immobilisations corporelles',
};

/** Les comptes de tiers, fixes. */
export const COMPTE = {
  clients: '411',
  acomptes: '4191',
  fournisseurs: '401',
  avancesAuPersonnel: '421',
  remunerationsDues: '422',
  cnss: '431',
  impotsRetenus: '447',
  associe: '462',
  attente: '471',
  chargesSociales: '664',
  remunerations: '661',
  impotsSurSalaires: '641',
} as const;

/** Les noms des classes, pour la balance et la synthèse. */
export const CLASSES: Readonly<Record<string, string>> = {
  '1': 'Classe 1 · Ressources durables',
  '2': 'Classe 2 · Actif immobilisé',
  '3': 'Classe 3 · Stocks',
  '4': 'Classe 4 · Tiers',
  '5': 'Classe 5 · Trésorerie',
  '6': 'Classe 6 · Charges des activités ordinaires',
  '7': 'Classe 7 · Produits des activités ordinaires',
  '8': 'Classe 8 · Autres charges et produits',
};

/** UN NUMÉRO DE COMPTE QUE LA DIRECTION PEUT POSER : deux à huit chiffres,
    une classe de 1 à 8. Tout le reste est ignoré (le défaut tient). */
export const compteValide = (v: unknown): v is string => typeof v === 'string' && /^[1-8]\d{1,7}$/.test(v.trim());

/** L'intitulé d'un compte : le plan, sinon sa plus longue racine connue. */
export function intituleDuCompte(compte: string, nomPropre?: string): string {
  const c = compte.trim();
  let racine = '';
  for (let n = c.length; n >= 2 && !racine; n -= 1) if (PLAN_SYSCOHADA[c.slice(0, n)]) racine = c.slice(0, n);
  const base = racine ? PLAN_SYSCOHADA[racine] : 'Compte choisi par la direction';
  return nomPropre ? `${base} · ${nomPropre}` : base;
}

/* ══ LA CORRESPONDANCE ════════════════════════════════════════════════════ */

/** Le réglage de la direction (Settings.dossierComptable). Absent : les
    cotisations éteintes, la correspondance par défaut. */
export type ReglagesDuDossierComptable = {
  /** Les cotisations sociales et l'impôt sur salaire inscrits chaque mois.
      ABSENT OU FAUX : ÉTEINT. */
  cotisations?: boolean;
  /** Les corrections de la direction : une clé (`cleDeCategorie`,
      `cleDeCaisse`, `cleDuMotif`, `cleDeVente`, `cleDuPret`) → un numéro. */
  comptes?: Record<string, string>;
};

const cle = (s: string | undefined | null): string => normName(String(s ?? '')).replace(/[’‘`]/g, "'");

export const cleDeCategorie = (categorie: string, sous?: string): string =>
  `categorie:${cle(categorie)}${sous && sous.trim() ? `/${cle(sous)}` : ''}`;
export const cleDeCaisse = (id: string): string => `caisse:${id}`;
export const cleDuMotif = (motif: string): string => `hors:${cle(motif)}`;
export const cleDeVente = (v: NatureDeVente): string => `vente:${v}`;
export const cleDuPret = (genre: string | undefined): string => `pret:${genre ?? 'foyer'}`;

/** LES CATÉGORIES DE DÉPENSES DU TRÔNE → LES COMPTES 6 (et leurs exceptions).
    Les noms viennent du Trône (EXPENSE_CATEGORIES_SEED, et ceux de l'ancien
    logiciel). « Divers » ne dit pas ce que c'est : 471, la direction choisit. */
export const COMPTE_PAR_CATEGORIE: Readonly<Record<string, string>> = {
  local: '622',
  'matieres premieres': '602',
  salaires: '661',
  marketing: '627',
  logistique: '618',
  equipement: '6056',
  'frais bancaires': '631',
  'sous-traitance': '621',
  divers: '471',
  "1. achats d'activite": '604',
  '2. personnel': '661',
  '4. local & charges fixes': '622',
};

/** Les sous-catégories qui ont leur propre compte (clé « catégorie/sous »). */
export const COMPTE_PAR_SOUS_CATEGORIE: Readonly<Record<string, string>> = {
  'local/loyer': '6222',
  'local/energie': '605',
  'local/internet & telephone': '628',
  'local/entretien des lieux': '624',
  'matieres premieres/contenants & packaging': '608',
  'salaires/charges sociales': '664',
  'salaires/avance sur salaire': '421',
  'logistique/transport equipe': '614',
  'logistique/coursiers': '616',
  'logistique/stockage': '622',
  'frais bancaires/agios': '674',
  "frais bancaires/interets d'emprunt": '671',
  'divers/cadeaux clientes': '627',
  'divers/formation externe': '633',
};

/** Les motifs des mouvements hors activité → leur compte. */
export const COMPTE_PAR_MOTIF: Readonly<Record<string, string>> = {
  'apport du souverain': '462',
  'pret recu': '168',
  'remboursement recu': '471',
  'vente de materiel': '822',
  'don ou subvention': '471',
  autre: '471',
  "remboursement d'emprunt": '168',
  "prelevement de l'associe": '462',
  "pourboires remis a l'equipe": '422',
  'a regulariser': '471',
  'frais mtn gardes': '7078',
};

export type NatureDeVente = 'prestations' | 'gamme' | 'frais' | 'formation' | 'abonnement';
export const COMPTE_PAR_VENTE: Readonly<Record<NatureDeVente, string>> = {
  prestations: '706', gamme: '701', frais: '7078', formation: '706', abonnement: '706',
};
export const VENTE_DITE: Readonly<Record<NatureDeVente, string>> = {
  prestations: 'Les prestations', gamme: 'La Gamme', frais: 'Les frais de carte et les frais MTN gardés',
  formation: 'La formation', abonnement: 'Les abonnements',
};

/** À qui la Maison prête → le compte de la créance. */
export const COMPTE_PAR_PRET: Readonly<Record<string, string>> = {
  foyer: '462', associe: '462', equipe: '421', cliente: '471', tiers: '471',
};

/** Ce que le dossier lit d'une caisse. */
export type CaisseLue = Pick<Cashbox, 'id' | 'branchId' | 'name' | 'sub' | 'role' | 'currency' | 'horsBilan' | 'porteur' | 'archiveeLe'>;

/** LA RACINE PAR DÉFAUT D'UNE CAISSE, lue à son nom, sa référence, son rôle
    et sa devise. Dans l'ordre :
      · hors bilan, ou caisse du foyer : 471 (à qui est-elle ? 462 si c'est
        celle de l'associé, la direction le dit) ;
      · « Autres » (Wave, Moov, virement, PayPal ensemble) : 471 ;
      · KkiaPay, FedaPay : 585, l'argent encaissé par l'agrégateur et pas
        encore reversé ;
      · MTN, MoMo, Moov, Wave : 552, la monnaie électronique sur téléphone
        (le SYSCOHADA révisé l'a créée pour cela) ;
      · la carte avant le versement de la banque : 515 ; le chèque pas encore
        déposé : 513 ;
      · une banque : 5211 (5215 en devise) ;
      · l'argent confié à quelqu'un pour des achats : 581, régie d'avances ;
      · tout autre tiroir : 5711 (5712 en devise). */
export function racineDeLaCaisse(c: Pick<CaisseLue, 'name' | 'sub' | 'role' | 'currency' | 'horsBilan' | 'porteur'>, maison: string): string {
  const nom = cle(c.name);
  const tout = cle(`${c.name} ${c.sub ?? ''}`);
  const enDevise = (c.currency || 'XOF') !== maison;
  if (c.horsBilan || c.role === 'foyer') return COMPTE.attente;
  if (nom === 'autres') return COMPTE.attente;
  if (/kkia|feda|mnd pay/.test(tout)) return '585';
  if (/\bmtn\b|momo|mobile money|\bmoov\b|flooz|celtis|\bwave\b/.test(tout)) return '552';
  if (nom === 'carte' || /paiements? par carte/.test(tout)) return '515';
  if (nom === 'cheque' || nom === 'cheques' || /cheques? (encaisses|a deposer)/.test(tout)) return '513';
  if (c.role === 'banque' || /banq|bank|biic|ecobank|orabank|\buba\b|bsic|\bsgb\b|\bboa\b|nsia|coris|bgfi|wells|scotia/.test(tout)) return enDevise ? '5215' : '5211';
  if (c.porteur) return '581';
  return enDevise ? '5712' : '5711';
}

/** Le compte du coffre de la Maison (le registre du coffre, hors des caisses). */
export const COMPTE_DU_COFFRE = '571199';

/** Le journal d'un compte de trésorerie : caisses, banques, monnaie
    électronique ; tout autre compte écrit aux opérations diverses. */
export function journalDuCompte(compte: string): Journal {
  if (compte.startsWith('57') || compte.startsWith('581')) return 'CA';
  if (compte.startsWith('52') || compte.startsWith('51')) return 'BQ';
  if (compte.startsWith('55') || compte.startsWith('585')) return 'MM';
  return 'OD';
}

export type CompteDeCaisse = { caisse: CaisseLue; compte: string; parDefaut: string; intitule: string };

/** LES COMPTES DES CAISSES D'UNE BRANCHE : la racine, puis un rang à deux
    chiffres dans l'ordre où les caisses sont nées (571101, 571102, 552001…).
    Une caisse en 471 n'a pas de rang. La direction peut poser un autre
    numéro, caisse par caisse. */
export function comptesDesCaisses(caisses: readonly CaisseLue[], branchId: string, maison: string, reglages?: ReglagesDuDossierComptable): CompteDeCaisse[] {
  const rangs = new Map<string, number>();
  const out: CompteDeCaisse[] = [];
  for (const caisse of caisses) {
    if (caisse.branchId !== branchId) continue;
    const racine = racineDeLaCaisse(caisse, maison);
    let parDefaut = racine;
    if (racine !== COMPTE.attente) {
      const n = (rangs.get(racine) ?? 0) + 1;
      rangs.set(racine, n);
      parDefaut = `${racine.padEnd(4, '0')}${String(n).padStart(2, '0')}`;
    }
    const pose = reglages?.comptes?.[cleDeCaisse(caisse.id)];
    const compte = compteValide(pose) ? pose.trim() : parDefaut;
    out.push({ caisse, compte, parDefaut, intitule: intituleDuCompte(compte, caisse.name) });
  }
  return out;
}

/** LE COMPTE D'UNE CATÉGORIE DE DÉPENSE : la direction (sous-catégorie, puis
    catégorie), puis le défaut (sous-catégorie, puis catégorie), sinon 471. */
export function compteDeLaCategorie(categorie: string | undefined, sous: string | undefined, reglages?: ReglagesDuDossierComptable): { compte: string; parDefaut: string; pose: boolean } {
  const c = cle(categorie);
  const s = cle(sous);
  const parDefaut = (s ? COMPTE_PAR_SOUS_CATEGORIE[`${c}/${s}`] : undefined) ?? COMPTE_PAR_CATEGORIE[c] ?? COMPTE.attente;
  const poses = reglages?.comptes ?? {};
  const pose = (s ? poses[cleDeCategorie(categorie ?? '', sous)] : undefined) ?? poses[cleDeCategorie(categorie ?? '')];
  return compteValide(pose) ? { compte: pose.trim(), parDefaut, pose: true } : { compte: parDefaut, parDefaut, pose: false };
}

const compteRegle = (defaut: string, pose: string | undefined): string => (compteValide(pose) ? pose.trim() : defaut);
export const compteDuMotif = (motif: string, reglages?: ReglagesDuDossierComptable): string =>
  compteRegle(COMPTE_PAR_MOTIF[cle(motif)] ?? COMPTE.attente, reglages?.comptes?.[cleDuMotif(motif)]);
export const compteDeVente = (v: NatureDeVente, reglages?: ReglagesDuDossierComptable): string =>
  compteRegle(COMPTE_PAR_VENTE[v], reglages?.comptes?.[cleDeVente(v)]);
export const compteDuPret = (genre: string | undefined, reglages?: ReglagesDuDossierComptable): string =>
  compteRegle(COMPTE_PAR_PRET[genre ?? 'foyer'] ?? COMPTE.attente, reglages?.comptes?.[cleDuPret(genre)]);

/* ══ LES ÉCRITURES ════════════════════════════════════════════════════════ */

export type Journal = 'VT' | 'AC' | 'PA' | 'CA' | 'BQ' | 'MM' | 'OD';
export const JOURNAUX: Readonly<Record<Journal, string>> = {
  VT: 'Ventes', AC: 'Achats', PA: 'Paie', CA: 'Caisses', BQ: 'Banques et valeurs à encaisser',
  MM: 'Monnaie électronique et agrégateurs', OD: 'Opérations diverses',
};

/** POURQUOI UNE LIGNE ATTEND EN 471 : la synthèse les regroupe. */
export type MotifDAttente =
  | 'categorie' | 'caisse-sans-compte' | 'caisse-inconnue' | 'sans-caisse' | 'acompte' | 'rituel-sans-piece'
  | 'formation' | 'abonnement' | 'recurrente' | 'avancee' | 'hors-activite' | 'apport' | 'sortie-hors-maison'
  | 'pret' | 'avoir' | 'coffre' | 'ecart';
export const ATTENTE_DITE: Readonly<Record<MotifDAttente, string>> = {
  categorie: 'Catégorie de dépense sans compte',
  'caisse-sans-compte': 'Caisse sans compte (hors bilan, foyer ou « Autres »)',
  'caisse-inconnue': 'Caisse nommée par l’écriture, absente du Trône',
  'sans-caisse': 'Argent entré ou sorti sans caisse dite au Trône',
  acompte: 'Acompte reçu avant le comptoir, caisse non dite',
  'rituel-sans-piece': 'Reçu sur un rituel sans pièce, caisse non dite',
  formation: 'Règlement de formation, caisse non dite',
  abonnement: 'Règlement d’abonnement, caisse non dite',
  recurrente: 'Charge récurrente du mois, aucun tiroir n’a bougé',
  avancee: 'Avancée par un porteur, à lui rembourser',
  'hors-activite': 'Mouvement hors activité sans compte',
  apport: 'Apport sans caisse de départ (transfert)',
  'sortie-hors-maison': 'Sortie hors de la Maison (transfert)',
  pret: 'Prêt à une cliente ou à un tiers, ou sans caisse',
  avoir: 'Avoir versé ou rendu sans caisse, ou ajouté par la Maison',
  coffre: 'Mouvement du coffre vers la banque ou une caisse',
  ecart: 'Écart entre les deux bouts d’un transfert',
};

export type Attente = { motif: MotifDAttente; detail?: string };
export type LigneDEcriture = { compte: string; debit: number; credit: number; caisse?: string; attente?: Attente };

export type Origine =
  | 'vente' | 'rituel' | 'versement' | 'formation' | 'abonnement' | 'depense' | 'paiement' | 'remboursement-avance'
  | 'coffre' | 'avoir' | 'pret' | 'transfert' | 'hors-activite' | 'cotisations';

export type Ecriture = {
  numero: number;
  journal: Journal;
  jour: string;
  piece: string;
  libelle: string;
  origine: Origine;
  lignes: LigneDEcriture[];
  /** La part de l'encaissé du tableau de bord (A10) que porte l'écriture. */
  encaisse?: number;
  /** La part des dépenses du mois (A10) que porte l'écriture. */
  depense?: number;
};

/** Ce que le dossier lit d'une dépense : celle du Trône, le nom de son
    fournisseur s'il est connu, et les photos du bon d'achat qui la porte. */
export type DepenseLue = DepenseDesChiffres & Pick<Expense, 'id' | 'label' | 'amountXof' | 'cashbox' | 'category' | 'subcategory' | 'avancee' | 'horsMaison' | 'fichier'> & {
  fournisseur?: string;
  photos?: readonly PieceJointe[];
};

/** Une ligne de paie : ce que la paie calcule CNSS et ITS allumés (`computePay`,
    equipe/payroll.ts), et ce que le bulletin a réellement retenu. */
export type LigneDePaieLue = {
  prestataire?: boolean;
  calcule: { cnssSalariale: number; cnssPatronale: number; its: number };
  retenu: { cnssSalariale: number; its: number };
};
export type RunLu = { id: string; period: string; branchId?: string; status: string; lignes: readonly LigneDePaieLue[] };

/** Ce que le Trône dit d'un tiroir sur la période (`useCaisses().boxMoves`),
    pour les seules caisses dans la devise de la Maison. */
export type MouvementDuTiroir = { caisse: string; mouvement: number };

export type DonneesDuDossier<R extends RdvDesChiffres = RdvDesChiffres, P extends PorteurDeReglements = PorteurDeReglements, E extends DepenseLue = DepenseLue> = {
  branchId: string;
  /** « aaaa-mm » */
  mois: string;
  /** Le jour du salon (`momentDuSalon().jour`) : le mois en cours s'y arrête. */
  aujourdhui: string;
  /** La devise de la branche : ses caisses comptent en francs. */
  deviseDeLaMaison: string;
  chiffres: DonneesDesChiffres<R, P>;
  caisses: readonly CaisseLue[];
  /** Les dépenses comptées (validées ou sans validation). */
  depenses: readonly E[];
  /** Celles qui attendent encore le oui d'un souverain : elles ne comptent
      pas (`compteDansLesChiffres`), la synthèse les nomme. */
  depensesEnAttente?: { nombre: number; xof: number };
  reglesDesDepenses: ReglesDesDepenses<E>;
  transferts: readonly TransfertCaisse[];
  coffre: readonly CoffreMovement[];
  avoirs: readonly CreditMovement[];
  prets: readonly Pret[];
  horsActivite: readonly MouvementHorsActivite[];
  remboursements: readonly Remboursement[];
  paie: readonly RunLu[];
  /** Les catégories du Trône (pour la table de correspondance). */
  categories?: readonly { name: string; subs?: readonly string[] }[];
  reglages?: ReglagesDuDossierComptable;
  tiroirs?: readonly MouvementDuTiroir[];
};

const jourDe = (d: string | null | undefined): string => String(d ?? '').slice(0, 10);
const entier = (x: unknown): number => {
  const n = Math.round(Number(x));
  return Number.isFinite(n) ? n : 0;
};

/** RÉPARTIR UN TOTAL AU PRORATA, au franc, sans perdre un franc : les restes
    vont aux plus grosses parts. */
export function auProrata(total: number, poids: readonly number[]): number[] {
  const t = entier(total);
  const somme = poids.reduce((s, p) => s + Math.max(0, p), 0);
  if (somme <= 0 || poids.length === 0) return poids.map((_, i) => (i === 0 ? t : 0));
  const bruts = poids.map((p) => (Math.max(0, p) / somme) * t);
  const parts = bruts.map((b) => Math.floor(b));
  let reste = t - parts.reduce((s, p) => s + p, 0);
  const ordre = bruts.map((b, i) => ({ i, r: b - Math.floor(b) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; reste > 0 && ordre.length; k = (k + 1) % ordre.length, reste -= 1) parts[ordre[k].i] += 1;
  return parts;
}

/** La nature d'une ligne de facture : la Gamme (un produit), les frais de la
    carte, ou une prestation. */
export const natureDeLaLigne = (l: Pick<InvoiceLine, 'produitId' | 'frais'>): NatureDeVente =>
  (l.frais === 'carte' ? 'frais' : l.produitId ? 'gamme' : 'prestations');

/* ══ LE DOSSIER ═══════════════════════════════════════════════════════════ */

export type LigneDeBalance = { compte: string; intitule: string; classe: string; debit: number; credit: number; soldeDebiteur: number; soldeCrediteur: number };
export type Controle = { cle: string; titre: string; ok: boolean; dit: string; detail?: string[] };
export type AttenteRegroupee = { motif: MotifDAttente; detail?: string; debit: number; credit: number; lignes: number };
export type PieceDuDossier = { piece: string; fichier: PieceJointe; nom: string };
export type Cotisations = {
  allumees: boolean;
  runs: number;
  lignes: number;
  cnssSalariale: number;
  cnssPatronale: number;
  its: number;
  total: number;
  /** Les comptes de charge, selon que le bulletin a retenu ou non. */
  charges: Record<string, number>;
};

export type DossierDuMois = {
  mois: string;
  du: string;
  au: string;
  enCours: boolean;
  ecritures: Ecriture[];
  balance: LigneDeBalance[];
  classes: { classe: string; nom: string; debit: number; credit: number }[];
  totalDebit: number;
  totalCredit: number;
  controles: Controle[];
  attente: AttenteRegroupee[];
  attenteXof: number;
  cotisations: Cotisations;
  /** `doublonsDAbonnement` : ce que le tableau de bord compte deux fois (le
      règlement d'un abonnement que sa facture porte déjà). */
  encaisse: { tableau: number; journal: number; parSorte: Record<string, number>; doublonsDAbonnement: number };
  /** Les dépenses qui attendent un oui : hors du dossier, dites. */
  depensesEnAttente: { nombre: number; xof: number };
  depenses: { trone: number; classe6: number; avances: number; attente: number; autres: number };
  comptesDesCaisses: CompteDeCaisse[];
  pieces: PieceDuDossier[];
  sansPiece: number;
  intitules: Record<string, string>;
  /** Les transferts entre deux caisses en devise : le Trône n'en dit pas les
      francs, ils ne sont pas au journal (la synthèse les compte). */
  transfertsEnDevise: number;
};

type Brouillon = Omit<Ecriture, 'numero' | 'piece'> & { piece?: string; famille?: string; source?: string; fichiers?: readonly PieceJointe[] };

const PREFIXES: Readonly<Record<string, string>> = {
  depense: 'D', remboursement: 'R', coffre: 'C', avoir: 'A', pret: 'P', transfert: 'T', hors: 'H',
  rituel: 'S', formation: 'F', abonnement: 'B', paie: 'PA',
};

/** LE DOSSIER D'UN MOIS : les écritures, la balance, les contrôles. */
export function dossierDuMois<R extends RdvDesChiffres, P extends PorteurDeReglements, E extends DepenseLue>(
  d: DonneesDuDossier<R, P, E>,
): DossierDuMois {
  const enCours = d.mois === d.aujourdhui.slice(0, 7);
  const { du, au } = bornesDuMois(d.mois, enCours ? d.aujourdhui : null);
  const dedans = (j: string): boolean => !!j && j >= du && j <= au;
  const maison = d.deviseDeLaMaison;
  const reglages = d.reglages;

  /* Les caisses : leur compte, par leur nom (la clé de toutes les écritures). */
  const comptes = comptesDesCaisses(d.caisses, d.branchId, maison, reglages);
  const parNom = new Map<string, CompteDeCaisse>();
  for (const c of comptes) if (!parNom.has(c.caisse.name)) parNom.set(c.caisse.name, c);
  const intitules: Record<string, string> = {};
  for (const c of comptes) intitules[c.compte] = c.intitule;

  /** LE COMPTE DE TRÉSORERIE D'UN NOM DE CAISSE, et son journal. */
  const tresorerie = (nom: string | undefined | null): { compte: string; journal: Journal; attente?: Attente; caisse?: string } => {
    const n = String(nom ?? '').trim();
    if (!n) return { compte: COMPTE.attente, journal: 'OD', attente: { motif: 'sans-caisse' } };
    const c = parNom.get(n);
    if (!c) return { compte: COMPTE.attente, journal: 'OD', attente: { motif: 'caisse-inconnue', detail: n }, caisse: n };
    if (c.compte === COMPTE.attente) return { compte: COMPTE.attente, journal: 'OD', attente: { motif: 'caisse-sans-compte', detail: n }, caisse: n };
    return { compte: c.compte, journal: journalDuCompte(c.compte), caisse: n };
  };
  const enFrancs = (nom: string | undefined): boolean => {
    const c = parNom.get(String(nom ?? '').trim());
    return !c || (c.caisse.currency || 'XOF') === maison;
  };

  const brouillons: Brouillon[] = [];
  const pose = (b: Brouillon): void => {
    const lignes = b.lignes
      .map((l) => ({ ...l, debit: entier(l.debit), credit: entier(l.credit) }))
      .filter((l) => l.debit !== 0 || l.credit !== 0);
    if (lignes.length) brouillons.push({ ...b, lignes });
  };
  const debit = (compte: string, x: number, o: { caisse?: string; attente?: Attente } = {}): LigneDEcriture => ({ compte, debit: x, credit: 0, ...o });
  const credit = (compte: string, x: number, o: { caisse?: string; attente?: Attente } = {}): LigneDEcriture => ({ compte, debit: 0, credit: x, ...o });
  const cote = (t: ReturnType<typeof tresorerie>): { caisse?: string; attente?: Attente } => ({
    ...(t.caisse ? { caisse: t.caisse } : {}), ...(t.attente ? { attente: t.attente } : {}),
  });

  /* ── 1. LES VENTES (VT) ─────────────────────────────────────────────── */
  const pieces = d.chiffres.pieces.filter((i) => i.kind === 'facture' && i.branchId === d.branchId);
  for (const inv of pieces) {
    const j = jourDe(inv.date);
    if (!dedans(j) || inv.status === 'brouillon') continue;
    const total = entier(invoiceTotal(inv));
    if (total <= 0) continue;
    const natures = inv.lines.map((l) => natureDeLaLigne(l));
    const parts = auProrata(total, inv.lines.map((l) => ligneNetXof(l)));
    const parCompte = new Map<string, number>();
    natures.forEach((n, i) => {
      const c = compteDeVente(n, reglages);
      parCompte.set(c, (parCompte.get(c) ?? 0) + parts[i]);
    });
    if (inv.lines.length === 0) parCompte.set(compteDeVente('prestations', reglages), total);
    pose({
      journal: 'VT', jour: j, piece: inv.number || `FAC-${inv.id}`, libelle: `Facture ${inv.number || inv.id}`, origine: 'vente',
      lignes: [debit(COMPTE.clients, total), ...[...parCompte].map(([c, x]) => credit(c, x))],
    });
  }

  /* Les rituels honorés sans pièce : au net, au jour du rituel (le « Gagné »). */
  const aSaPiece = jugeDesPieces(d.chiffres.pieces);
  for (const a of d.chiffres.rdvs) {
    const j = jourDe(a.date);
    if (a.status !== 'honoré' || a.branchId !== d.branchId || !dedans(j) || aSaPiece(a)) continue;
    if (a.coveredBySub || (a.seriesIndex ?? 1) > 1) continue;
    const net = entier(Math.max(0, d.chiffres.prix.netDe(a)));
    if (net <= 0) continue;
    pose({
      journal: 'VT', jour: j, famille: 'rituel', source: a.id, libelle: 'Rituel honoré sans pièce', origine: 'rituel',
      lignes: [debit(COMPTE.clients, net), credit(compteDeVente('prestations', reglages), net)],
    });
  }

  /* ── 2. L'ENCAISSÉ (A10) ────────────────────────────────────────────── */
  /* LE RÈGLEMENT D'ABONNEMENT QUE SA FACTURE PORTE DÉJÀ (3 décembre 2026).
     `lignesEncaissees` compte les versements de la facture d'un abonnement
     ET les règlements inscrits sur la fiche de l'abonnée : le même argent,
     deux fois (80 000 F en novembre 2026). Le journal ne le reprend qu'une
     fois, par la facture ; le contrôle de l'encaissé le rapproche et le dit. */
  const parAbonnement = new Map<string, number>();
  for (const inv of pieces) {
    if (!inv.subId) continue;
    for (const v of invoiceReglements(inv)) {
      const j = jourDe(v.date);
      if (dedans(j)) parAbonnement.set(`${inv.subId}|${j}`, (parAbonnement.get(`${inv.subId}|${j}`) ?? 0) + entier(v.amountXof));
    }
  }
  let doublonsDAbonnement = 0;
  for (const l of lignesEncaissees(d.chiffres, du, au)) {
    if (l.genre === 'abonnement') {
      const id = (l.porteur as unknown as { id?: string }).id;
      const k = `${id ?? ''}|${l.jour}`;
      const reste = id ? (parAbonnement.get(k) ?? 0) : 0;
      if (reste >= l.montant) { parAbonnement.set(k, reste - l.montant); doublonsDAbonnement += l.montant; continue; }
    }
    if (l.genre === 'versement') {
      const v = l.versement;
      const n = l.piece.number || l.piece.id;
      if (v.method === 'Avoir') {
        pose({
          journal: 'OD', jour: l.jour, piece: n, libelle: `Avoir consommé · Facture ${n}`, origine: 'versement', encaisse: l.montant,
          lignes: [debit(COMPTE.acomptes, l.montant), credit(COMPTE.clients, l.montant)],
        });
      } else if (v.method === 'Acompte') {
        pose({
          journal: 'OD', jour: l.jour, piece: n, libelle: `Acompte reçu avant le comptoir · Facture ${n}`, origine: 'versement', encaisse: l.montant,
          lignes: [debit(COMPTE.attente, l.montant, { attente: { motif: 'acompte' } }), credit(COMPTE.clients, l.montant)],
        });
      } else {
        const t = tresorerie(v.cashbox);
        pose({
          journal: t.journal, jour: l.jour, piece: n, libelle: `Règlement · Facture ${n}${v.method ? ` · ${v.method}` : ''}`, origine: 'versement', encaisse: l.montant,
          lignes: [debit(t.compte, l.montant, cote(t)), credit(COMPTE.clients, l.montant)],
        });
      }
    } else if (l.genre === 'rituel') {
      pose({
        journal: 'OD', jour: l.jour, famille: 'rituel', source: l.rdv.id, libelle: 'Reçu sur un rituel sans pièce', origine: 'rituel', encaisse: l.montant,
        lignes: [debit(COMPTE.attente, l.montant, { attente: { motif: 'rituel-sans-piece' } }), credit(COMPTE.clients, l.montant)],
      });
    } else {
      const nature: NatureDeVente = l.genre;
      pose({
        journal: 'OD', jour: l.jour, famille: nature, source: `${l.genre}-${l.jour}-${l.montant}-${brouillons.length}`,
        libelle: nature === 'formation' ? 'Règlement de formation' : 'Règlement d’abonnement', origine: nature, encaisse: l.montant,
        lignes: [debit(COMPTE.attente, l.montant, { attente: { motif: nature } }), credit(compteDeVente(nature, reglages), l.montant)],
      });
    }
  }

  /* ── 3. LES DÉPENSES ────────────────────────────────────────────────── */
  const desDepenses = d.depenses.filter((e) => e.branchId === d.branchId && !e.stopped);
  const charges = new Map<string, { montant: number; jour: string }>();
  for (const l of lignesDesDepenses(desDepenses, d.branchId, d.mois, d.reglesDesDepenses, enCours ? d.aujourdhui : null)) {
    const v = charges.get(l.depense.id);
    charges.set(l.depense.id, { montant: (v?.montant ?? 0) + entier(l.montant), jour: v?.jour ?? l.jour });
  }
  for (const e of desDepenses) {
    const lue = charges.get(e.id);
    const charge = lue?.montant ?? 0;
    const j = jourDe(e.date);
    const auTiroir = !e.avancee && dedans(j) ? entier(d.reglesDesDepenses.total(e)) : 0;
    if (charge <= 0 && auTiroir <= 0) continue;
    const t = tresorerie(e.cashbox);
    /* Le jour : celui de la dépense ; une récurrente d'un autre mois, le jour
       où elle tombe dans celui-ci (A10), jamais après l'arrêté. */
    const jour = dedans(j) ? j : ((lue?.jour ?? au) > au ? au : (lue?.jour ?? au));
    const base = { famille: 'depense', source: e.id, fichiers: [...(e.fichier ? [e.fichier] : []), ...(e.photos ?? [])] };
    const libelle = e.label || e.category || 'Dépense';
    const resteMotif: Attente = { motif: e.avancee ? 'avancee' : 'recurrente' };

    if (e.horsMaison) {
      /* Une part hors de la Maison n'est pas une charge : elle sort de sa
         caisse pour l'associé (l'achat de la famille). */
      pose({
        ...base, journal: t.journal, jour, libelle: `Hors de la Maison · ${libelle}`, origine: 'paiement',
        lignes: [debit(COMPTE.associe, auTiroir), credit(t.compte, auTiroir, cote(t))],
      });
      continue;
    }
    const cat = compteDeLaCategorie(e.category, e.subcategory, reglages);
    const compteCharge = cat.compte;
    const attenteCharge: Attente | undefined = compteCharge === COMPTE.attente
      ? { motif: 'categorie', detail: [e.category || 'sans catégorie', e.subcategory].filter(Boolean).join(' · ') } : undefined;
    const ligneCharge = debit(compteCharge, charge, attenteCharge ? { attente: attenteCharge } : {});

    if (compteCharge.startsWith('661') || compteCharge.startsWith('663')) {
      /* LE SALAIRE : la charge du mois due au personnel (422), puis ce que le
         tiroir a versé. Ce qui n'est pas sorti du tiroir reste dû. */
      if (charge > 0) pose({ ...base, journal: 'PA', jour, libelle, origine: 'depense', depense: charge, lignes: [ligneCharge, credit(COMPTE.remunerationsDues, charge)] });
      if (auTiroir > 0) pose({ ...base, journal: t.journal, jour, libelle: `Paiement · ${libelle}`, origine: 'paiement', lignes: [debit(COMPTE.remunerationsDues, auTiroir), credit(t.compte, auTiroir, cote(t))] });
      continue;
    }
    if (e.fournisseur && compteCharge.startsWith('6')) {
      /* UN FOURNISSEUR CONNU : la facture du mois (401), puis son paiement. */
      if (charge > 0) pose({ ...base, journal: 'AC', jour, libelle: `${e.fournisseur} · ${libelle}`, origine: 'depense', depense: charge, lignes: [ligneCharge, credit(COMPTE.fournisseurs, charge)] });
      if (auTiroir > 0) pose({ ...base, journal: t.journal, jour, libelle: `Paiement · ${e.fournisseur}`, origine: 'paiement', lignes: [debit(COMPTE.fournisseurs, auTiroir), credit(t.compte, auTiroir, cote(t))] });
      continue;
    }
    /* AU COMPTANT : la charge (ou l'avance au personnel) contre le tiroir ;
       ce qui n'en est pas sorti attend en 471. */
    const lignes: LigneDEcriture[] = [];
    if (charge > 0) lignes.push(ligneCharge);
    if (auTiroir > 0) lignes.push(credit(t.compte, auTiroir, cote(t)));
    if (charge > auTiroir) lignes.push(credit(COMPTE.attente, charge - auTiroir, { attente: resteMotif }));
    if (auTiroir > charge) lignes.push(debit(COMPTE.attente, auTiroir - charge, { attente: resteMotif }));
    pose({ ...base, journal: auTiroir > 0 ? t.journal : 'OD', jour, libelle, origine: 'depense', depense: charge, lignes });
  }

  /* ── 4. LES REMBOURSEMENTS D'AVANCES : le tiroir rend au porteur ─────── */
  for (const r of d.remboursements) {
    const j = jourDe(r.date);
    if (r.branchId !== d.branchId || !dedans(j) || !r.cashbox) continue;
    const t = tresorerie(r.cashbox);
    pose({
      journal: t.journal, jour: j, famille: 'remboursement', source: r.id, libelle: `Avance rendue · ${r.porteur}`, origine: 'remboursement-avance',
      lignes: [debit(COMPTE.attente, entier(r.amountXof), { attente: { motif: 'avancee' } }), credit(t.compte, entier(r.amountXof), cote(t))],
    });
  }

  /* ── 5. LE COFFRE ───────────────────────────────────────────────────── */
  intitules[COMPTE_DU_COFFRE] = 'Caisse, en monnaie nationale · Le Coffre';
  for (const m of d.coffre) {
    const j = jourDe(m.date);
    if (m.branchId !== d.branchId || !dedans(j) || m.flechage) continue;
    const x = entier(m.amountXof);
    if (m.kind === 'depot') {
      if (!m.cashbox) continue;
      const t = tresorerie(m.cashbox);
      pose({ journal: 'CA', jour: j, famille: 'coffre', source: m.id, libelle: 'Versé au coffre', origine: 'coffre', lignes: [debit(COMPTE_DU_COFFRE, x), credit(t.compte, x, cote(t))] });
    } else {
      pose({
        journal: 'CA', jour: j, famille: 'coffre', source: m.id, libelle: m.kind === 'virement' ? 'Du coffre vers la banque' : 'Repris du coffre', origine: 'coffre',
        lignes: [debit(COMPTE.attente, x, { attente: { motif: 'coffre' } }), credit(COMPTE_DU_COFFRE, x)],
      });
    }
  }

  /* ── 6. LES AVOIRS ET LES CARTES CADEAUX (4191) ─────────────────────── */
  for (const m of d.avoirs) {
    const j = jourDe(m.date);
    if (m.branchId !== d.branchId || !dedans(j) || m.kind === 'usage') continue;
    const x = entier(m.amountXof);
    const nom = m.holderType === 'carte' ? 'Carte cadeau' : 'Avoir';
    if (m.kind === 'depot') {
      const t = m.cashbox ? tresorerie(m.cashbox) : { compte: COMPTE.attente, journal: 'OD' as Journal, attente: { motif: 'avoir' as const } };
      pose({ journal: t.journal, jour: j, famille: 'avoir', source: m.id, libelle: `${nom} versé${m.abondement ? ' · ajout de la Maison' : ''}`, origine: 'avoir', lignes: [debit(t.compte, x, cote(t)), credit(COMPTE.acomptes, x)] });
    } else {
      const t = m.cashbox ? tresorerie(m.cashbox) : { compte: COMPTE.attente, journal: 'OD' as Journal, attente: { motif: 'avoir' as const } };
      pose({ journal: t.journal, jour: j, famille: 'avoir', source: m.id, libelle: `${nom} rendu`, origine: 'avoir', lignes: [debit(COMPTE.acomptes, x), credit(t.compte, x, cote(t))] });
    }
  }

  /* ── 7. LES PRÊTS DE LA MAISON ──────────────────────────────────────── */
  for (const p of d.prets) {
    const j = jourDe(p.date);
    if (p.branchId !== d.branchId || !dedans(j)) continue;
    const x = entier(p.amountXof);
    const creance = compteDuPret(p.genre, reglages);
    const attenteCreance: Attente | undefined = creance === COMPTE.attente ? { motif: 'pret', detail: p.genre ?? 'foyer' } : undefined;
    const t = p.cashbox ? tresorerie(p.cashbox) : { compte: COMPTE.attente, journal: 'OD' as Journal, attente: { motif: 'pret' as const, detail: 'sans caisse' } };
    const ligneCreance = (sens: 'd' | 'c') => (sens === 'd' ? debit : credit)(creance, x, attenteCreance ? { attente: attenteCreance } : {});
    pose({
      journal: t.journal, jour: j, famille: 'pret', source: p.id, libelle: p.type === 'pret' ? `Prêté à ${p.associe}` : `Remboursé par ${p.associe}`, origine: 'pret',
      lignes: p.type === 'pret' ? [ligneCreance('d'), credit(t.compte, x, cote(t))] : [debit(t.compte, x, cote(t)), ligneCreance('c')],
    });
  }

  /* ── 8. LES TRANSFERTS ENTRE CAISSES ────────────────────────────────── */
  let transfertsEnDevise = 0;
  for (const tr of d.transferts) {
    const j = jourDe(tr.date);
    if (tr.branchId !== d.branchId || !dedans(j) || tr.de === tr.vers) continue;
    const de = (tr.de ?? '').trim();
    const vers = (tr.vers ?? '').trim();
    const sort = entier(tr.amountXof);
    const entre = entier(tr.recuXof ?? tr.amountXof);
    const base = { famille: 'transfert', source: tr.id, fichiers: tr.fichier ? [tr.fichier] : [], origine: 'transfert' as const };
    if (de && vers) {
      /* En francs : ce qui sort d'une caisse de la Maison, sinon ce qui entre
         dans une caisse de la Maison. Deux caisses en devise : le Trône ne dit
         pas les francs, le transfert est nommé dans la synthèse. */
      const xDe = enFrancs(de) ? sort : enFrancs(vers) ? entre : 0;
      const xVers = enFrancs(vers) ? entre : xDe;
      if (xDe <= 0 && xVers <= 0) { if (!enFrancs(de) && !enFrancs(vers)) transfertsEnDevise += 1; continue; }
      const tDe = tresorerie(de);
      const tVers = tresorerie(vers);
      const lignes = [debit(tVers.compte, xVers, cote(tVers)), credit(tDe.compte, xDe, cote(tDe))];
      if (xVers !== xDe) lignes.push(xVers > xDe ? credit(COMPTE.attente, xVers - xDe, { attente: { motif: 'ecart' } }) : debit(COMPTE.attente, xDe - xVers, { attente: { motif: 'ecart' } }));
      pose({ ...base, journal: tDe.journal, jour: j, libelle: `Transfert · ${de} vers ${vers}`, lignes });
    } else if (vers) {
      const t = tresorerie(vers);
      pose({ ...base, journal: t.journal, jour: j, libelle: `Apport, hors revenu · vers ${vers}`, lignes: [debit(t.compte, entre, cote(t)), credit(COMPTE.attente, entre, { attente: { motif: 'apport' } })] });
    } else if (de) {
      const t = tresorerie(de);
      pose({ ...base, journal: t.journal, jour: j, libelle: `Sortie hors Maison · de ${de}`, lignes: [debit(COMPTE.attente, sort, { attente: { motif: 'sortie-hors-maison' } }), credit(t.compte, sort, cote(t))] });
    }
  }

  /* ── 9. LES MOUVEMENTS HORS ACTIVITÉ ────────────────────────────────── */
  for (const m of d.horsActivite) {
    const j = jourDe(m.date);
    const x = entier(m.amountXof);
    if (m.branchId !== d.branchId || !dedans(j) || x <= 0) continue;
    const t = tresorerie(m.cashbox);
    const contre = compteDuMotif(m.motif, reglages);
    const att: Attente | undefined = contre === COMPTE.attente ? { motif: 'hors-activite', detail: m.motif } : undefined;
    const entree = (m.sens ?? 'entree') === 'entree';
    pose({
      journal: t.journal, jour: j, famille: 'hors', source: m.id, fichiers: m.fichier ? [m.fichier] : [], libelle: `${m.motif} · ${m.label}`, origine: 'hors-activite',
      lignes: entree
        ? [debit(t.compte, x, cote(t)), credit(contre, x, att ? { attente: att } : {})]
        : [debit(contre, x, att ? { attente: att } : {}), credit(t.compte, x, cote(t))],
    });
  }

  /* ── 10. LES COTISATIONS, « PRÊTES À ÊTRE RALLUMÉES » ───────────────── */
  const allumees = reglages?.cotisations === true;
  const cotisations: Cotisations = { allumees, runs: 0, lignes: 0, cnssSalariale: 0, cnssPatronale: 0, its: 0, total: 0, charges: {} };
  const runs = d.paie.filter((r) => r.period === d.mois && (!r.branchId || r.branchId === d.branchId) && r.status !== 'brouillon');
  for (const run of runs) {
    const parCharge = new Map<string, number>();
    let cnss = 0; let its = 0; let n = 0;
    for (const l of run.lignes ?? []) {
      if (l.prestataire) continue;
      const sal = entier(l.calcule.cnssSalariale); const pat = entier(l.calcule.cnssPatronale); const imp = entier(l.calcule.its);
      if (sal + pat + imp <= 0) continue;
      n += 1;
      /* SELON LE CAS : une part que le bulletin a retenue fait partie du brut
         (661) ; une part qu'il n'a pas retenue, la Maison la porte (664 pour
         la CNSS de la personne, 641 pour l'impôt). La part patronale : 664. */
      const cSal = entier(l.retenu.cnssSalariale) > 0 ? COMPTE.remunerations : COMPTE.chargesSociales;
      const cIts = entier(l.retenu.its) > 0 ? COMPTE.remunerations : COMPTE.impotsSurSalaires;
      parCharge.set(cSal, (parCharge.get(cSal) ?? 0) + sal);
      parCharge.set(cIts, (parCharge.get(cIts) ?? 0) + imp);
      parCharge.set(COMPTE.chargesSociales, (parCharge.get(COMPTE.chargesSociales) ?? 0) + pat);
      cnss += sal + pat; its += imp;
      cotisations.cnssSalariale += sal; cotisations.cnssPatronale += pat; cotisations.its += imp;
    }
    if (n === 0) continue;
    cotisations.runs += 1; cotisations.lignes += n;
    for (const [c, x] of parCharge) cotisations.charges[c] = (cotisations.charges[c] ?? 0) + x;
    if (allumees) {
      pose({
        journal: 'PA', jour: au, famille: 'paie', source: run.id, libelle: `Cotisations et impôt sur salaire · paie de ${d.mois}`, origine: 'cotisations',
        lignes: [...[...parCharge].map(([c, x]) => debit(c, x)), credit(COMPTE.cnss, cnss), credit(COMPTE.impotsRetenus, its)],
      });
    }
  }
  cotisations.total = cotisations.cnssSalariale + cotisations.cnssPatronale + cotisations.its;

  /* ── LES PIÈCES ET LES NUMÉROS ──────────────────────────────────────── */
  const rangs = new Map<string, Map<string, number>>();
  const parFamille = new Map<string, { source: string; jour: string }[]>();
  for (const b of brouillons) {
    if (b.piece || !b.famille || !b.source) continue;
    const l = parFamille.get(b.famille) ?? [];
    if (!l.some((x) => x.source === b.source)) l.push({ source: b.source, jour: b.jour });
    parFamille.set(b.famille, l);
  }
  for (const [famille, l] of parFamille) {
    l.sort((a, b) => (a.jour < b.jour ? -1 : a.jour > b.jour ? 1 : a.source < b.source ? -1 : a.source > b.source ? 1 : 0));
    rangs.set(famille, new Map(l.map((x, i) => [x.source, i + 1])));
  }
  const numeroDePiece = (b: Brouillon): string => {
    if (b.piece) return b.piece;
    const r = rangs.get(b.famille ?? '')?.get(b.source ?? '') ?? 0;
    return `${PREFIXES[b.famille ?? ''] ?? 'X'}-${d.mois}-${String(r).padStart(3, '0')}`;
  };
  const ordreJournal: Journal[] = ['VT', 'AC', 'PA', 'CA', 'BQ', 'MM', 'OD'];
  const tries = brouillons
    .map((b, i) => ({ b, i, piece: numeroDePiece(b) }))
    .sort((x, y) => (x.b.jour < y.b.jour ? -1 : x.b.jour > y.b.jour ? 1
      : ordreJournal.indexOf(x.b.journal) - ordreJournal.indexOf(y.b.journal) || x.i - y.i));
  const ecritures: Ecriture[] = tries.map(({ b, piece }, k) => ({
    numero: k + 1, journal: b.journal, jour: b.jour, piece, libelle: b.libelle, origine: b.origine, lignes: b.lignes,
    ...(b.encaisse !== undefined ? { encaisse: b.encaisse } : {}), ...(b.depense !== undefined ? { depense: b.depense } : {}),
  }));

  /* Les justificatifs, nommés par leur pièce (un seul fichier par chemin). */
  const piecesDuDossier: PieceDuDossier[] = [];
  const vus = new Set<string>();
  let sansPiece = 0;
  for (const { b, piece } of tries) {
    if (b.famille !== 'depense' && b.famille !== 'transfert' && b.famille !== 'hors') continue;
    const fichiers = (b.fichiers ?? []).filter((f) => f && f.chemin && !vus.has(f.chemin));
    if (b.famille === 'depense' && !(b.fichiers ?? []).length && b.origine === 'depense' && !vus.has(`sans:${piece}`)) { sansPiece += 1; vus.add(`sans:${piece}`); }
    for (const f of fichiers) {
      vus.add(f.chemin);
      const rang = piecesDuDossier.filter((p) => p.piece === piece).length;
      piecesDuDossier.push({ piece, fichier: f, nom: nomDuFichierDePiece(piece, rang, f) });
    }
  }

  /* ── LA BALANCE ─────────────────────────────────────────────────────── */
  const parCompte = new Map<string, { debit: number; credit: number }>();
  for (const e of ecritures) for (const l of e.lignes) {
    const v = parCompte.get(l.compte) ?? { debit: 0, credit: 0 };
    v.debit += l.debit; v.credit += l.credit;
    parCompte.set(l.compte, v);
  }
  const balance: LigneDeBalance[] = [...parCompte.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([compte, v]) => ({
      compte, intitule: intitules[compte] ?? intituleDuCompte(compte), classe: compte.slice(0, 1),
      debit: v.debit, credit: v.credit,
      soldeDebiteur: Math.max(0, v.debit - v.credit), soldeCrediteur: Math.max(0, v.credit - v.debit),
    }));
  for (const l of balance) intitules[l.compte] = l.intitule;
  const classes = Object.keys(CLASSES)
    .map((classe) => {
      const l = balance.filter((x) => x.classe === classe);
      return { classe, nom: CLASSES[classe], debit: l.reduce((s, x) => s + x.debit, 0), credit: l.reduce((s, x) => s + x.credit, 0) };
    })
    .filter((c) => c.debit !== 0 || c.credit !== 0);
  const totalDebit = balance.reduce((s, x) => s + x.debit, 0);
  const totalCredit = balance.reduce((s, x) => s + x.credit, 0);

  /* ── CE QUI ATTEND EN 471 ───────────────────────────────────────────── */
  const attenteParCle = new Map<string, AttenteRegroupee>();
  for (const e of ecritures) for (const l of e.lignes) {
    if (l.compte !== COMPTE.attente) continue;
    const motif: MotifDAttente = l.attente?.motif ?? 'sans-caisse';
    const k = `${motif}|${l.attente?.detail ?? ''}`;
    const v = attenteParCle.get(k) ?? { motif, ...(l.attente?.detail ? { detail: l.attente.detail } : {}), debit: 0, credit: 0, lignes: 0 };
    v.debit += l.debit; v.credit += l.credit; v.lignes += 1;
    attenteParCle.set(k, v);
  }
  const attente = [...attenteParCle.values()].sort((a, b) => (b.debit + b.credit) - (a.debit + a.credit));
  const attenteXof = attente.reduce((s, a) => s + a.debit + a.credit, 0);

  /* ── LES CONTRÔLES ──────────────────────────────────────────────────── */
  const controles: Controle[] = [];
  controles.push({
    cle: 'equilibre', titre: 'Le journal est équilibré', ok: totalDebit === totalCredit,
    dit: totalDebit === totalCredit ? `Débit et crédit : ${totalDebit} F chacun.` : `Débit ${totalDebit} F, crédit ${totalCredit} F : écart de ${totalDebit - totalCredit} F.`,
  });
  const boiteuses = ecritures.filter((e) => e.lignes.reduce((s, l) => s + l.debit - l.credit, 0) !== 0);
  controles.push({
    cle: 'ecritures', titre: 'Chaque écriture est équilibrée', ok: boiteuses.length === 0,
    dit: boiteuses.length === 0 ? `${ecritures.length} écriture${ecritures.length > 1 ? 's' : ''}, toutes équilibrées.` : `${boiteuses.length} écriture(s) déséquilibrée(s).`,
    ...(boiteuses.length ? { detail: boiteuses.map((e) => `${e.piece} · ${e.libelle}`) } : {}),
  });
  const mouvements = ecritures.filter((e) => e.lignes.some((l) => l.caisse));
  const sansContrepartie = mouvements.filter((e) => {
    const deCaisse = e.lignes.filter((l) => l.caisse);
    return deCaisse.length === e.lignes.length && new Set(e.lignes.map((l) => l.compte)).size < 2;
  });
  controles.push({
    cle: 'contreparties', titre: 'Chaque mouvement de caisse a sa contrepartie', ok: sansContrepartie.length === 0,
    dit: sansContrepartie.length === 0 ? `${mouvements.length} mouvement${mouvements.length > 1 ? 's' : ''} de caisse, chacun avec sa contrepartie.` : `${sansContrepartie.length} mouvement(s) sans contrepartie.`,
    ...(sansContrepartie.length ? { detail: sansContrepartie.map((e) => `${e.piece} · ${e.libelle}`) } : {}),
  });
  if (d.tiroirs) {
    const ecarts: string[] = [];
    for (const t of d.tiroirs) {
      const journal = ecritures.reduce((s, e) => s + e.lignes.filter((l) => l.caisse === t.caisse).reduce((n, l) => n + l.debit - l.credit, 0), 0);
      if (journal !== entier(t.mouvement)) ecarts.push(`${t.caisse} : le Trône dit ${entier(t.mouvement)} F, le journal ${journal} F`);
    }
    controles.push({
      cle: 'caisses', titre: 'Les caisses du Trône concordent avec leurs comptes', ok: ecarts.length === 0,
      dit: ecarts.length === 0 ? `${d.tiroirs.length} caisse${d.tiroirs.length > 1 ? 's' : ''} en francs, chacune au franc près.` : `${ecarts.length} caisse(s) ne concordent pas.`,
      ...(ecarts.length ? { detail: ecarts } : {}),
    });
  }
  const tableau = entier(encaisseDuMois(d.chiffres, d.mois, { jusquAu: enCours ? d.aujourdhui : null }));
  const encaisseJournal = ecritures.reduce((s, e) => s + (e.encaisse ?? 0), 0);
  const parSorte: Record<string, number> = {};
  for (const e of ecritures) {
    if (!e.encaisse) continue;
    const l = e.lignes.find((x) => x.debit > 0);
    const sorte = !l ? 'autre' : l.compte === COMPTE.acomptes ? 'avoir' : l.compte === COMPTE.attente ? (l.attente?.motif ?? 'attente') : 'caisse';
    parSorte[sorte] = (parSorte[sorte] ?? 0) + e.encaisse;
  }
  controles.push({
    cle: 'encaisse', titre: 'L’encaissé est celui du tableau de bord', ok: tableau === encaisseJournal + doublonsDAbonnement,
    dit: tableau !== encaisseJournal + doublonsDAbonnement
      ? `Le tableau de bord dit ${tableau} F, le journal ${encaisseJournal} F.`
      : doublonsDAbonnement
        ? `Le tableau de bord dit ${tableau} F ; le journal en reprend ${encaisseJournal} F : ${doublonsDAbonnement} F de règlements d’abonnement que leur facture porte déjà y sont comptés deux fois.`
        : `Encaissé du mois : ${tableau} F, au franc près.`,
  });
  const troneDepenses = lignesDesDepenses(desDepenses, d.branchId, d.mois, d.reglesDesDepenses, enCours ? d.aujourdhui : null).reduce((s, l) => s + entier(l.montant), 0);
  let classe6 = 0; let avances = 0; let enAttente = 0; let autres = 0;
  for (const e of ecritures) {
    if (e.origine !== 'depense') continue;
    for (const l of e.lignes) {
      if (l.debit <= 0 || l.compte === COMPTE.remunerationsDues || l.compte === COMPTE.fournisseurs) continue;
      if (l.attente && l.attente.motif !== 'categorie') continue;
      if (l.compte.startsWith('6')) classe6 += l.debit;
      else if (l.compte === COMPTE.avancesAuPersonnel) avances += l.debit;
      else if (l.compte === COMPTE.attente) enAttente += l.debit;
      else autres += l.debit;
    }
  }
  const depensesJournal = classe6 + avances + enAttente + autres;
  controles.push({
    cle: 'depenses', titre: 'Les dépenses sont celles du Trône', ok: depensesJournal === troneDepenses,
    dit: depensesJournal === troneDepenses ? `Dépenses du mois : ${troneDepenses} F, au franc près.` : `Le Trône dit ${troneDepenses} F, le journal ${depensesJournal} F.`,
  });

  return {
    mois: d.mois, du, au, enCours, ecritures, balance, classes, totalDebit, totalCredit, controles, attente, attenteXof, cotisations,
    encaisse: { tableau, journal: encaisseJournal, parSorte, doublonsDAbonnement },
    depensesEnAttente: d.depensesEnAttente ?? { nombre: 0, xof: 0 },
    depenses: { trone: troneDepenses, classe6, avances, attente: enAttente, autres },
    comptesDesCaisses: comptes, pieces: piecesDuDossier, sansPiece, intitules, transfertsEnDevise,
  };
}

/* ══ LES PIÈCES ═══════════════════════════════════════════════════════════ */

const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'application/pdf': 'pdf',
};

/** LE NOM D'UN JUSTIFICATIF DANS LE PAQUET : son numéro de pièce, un rang
    s'il y en a plusieurs, et l'extension de son fichier. */
export function nomDuFichierDePiece(piece: string, rang: number, f: Pick<PieceJointe, 'nom' | 'type'>): string {
  const lue = /\.([A-Za-z0-9]{2,5})$/.exec(f.nom ?? '')?.[1]?.toLowerCase();
  const ext = EXTENSIONS[f.type ?? ''] ?? lue ?? 'bin';
  return `${piece}${rang > 0 ? `-${rang + 1}` : ''}.${ext}`;
}

/** Le plafond des justificatifs mis dans le paquet (le navigateur tient le
    paquet en mémoire). Au-delà, la liste donne un lien. */
export const PLAFOND_DU_PAQUET_OCTETS = 60 * 1024 * 1024;

/** CE QUI ENTRE DANS LE PAQUET, ET CE QUI PART EN LIEN : dans l'ordre des
    pièces, tant que le plafond tient. Un fichier seul plus lourd que le
    plafond part toujours en lien. */
export function repartisLesPieces<T extends { fichier: Pick<PieceJointe, 'taille'> }>(pieces: readonly T[], plafond = PLAFOND_DU_PAQUET_OCTETS): { inclure: T[]; lier: T[] } {
  const inclure: T[] = [];
  const lier: T[] = [];
  let cumul = 0;
  for (const p of pieces) {
    const t = Math.max(0, Number(p.fichier.taille) || 0);
    if (cumul + t <= plafond) { inclure.push(p); cumul += t; } else lier.push(p);
  }
  return { inclure, lier };
}

/* ══ LES FICHIERS DU PAQUET ═══════════════════════════════════════════════
   LE SÉPARATEUR EST LE POINT-VIRGULE, L'ENCODAGE UTF-8 AVEC SA MARQUE (BOM),
   LES FINS DE LIGNE CRLF : la forme « Excel-FR » que les exports du Trône
   écrivent déjà (`downloadCsv`). Le point-virgule, parce qu'un tableur en
   français lit la virgule comme le séparateur décimal ; l'UTF-8, parce
   qu'il porte les accents et les lettres fon (ɔ, ɖ, ɛ) qu'un encodage
   Windows-1252 perdrait ; la marque, parce qu'Excel ne lit l'UTF-8 qu'avec
   elle. Les montants sont des francs entiers, sans séparateur de milliers ;
   les dates JJ/MM/AAAA. Un logiciel comptable importe ces réglages tels
   quels (séparateur, encodage, format de date). */
export const SEPARATEUR = ';';
export const MARQUE_UTF8 = '\uFEFF';
export const FIN_DE_LIGNE = '\r\n';

/** Une cellule : les formules neutralisées (= + - @ en tête : l'apostrophe du
    tableur), les guillemets doublés, la cellule entourée si elle porte un
    séparateur, un guillemet ou un retour. Un montant reste un nombre. */
export function celluleCsv(v: string | number): string {
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v)) : '';
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const ligneCsv = (cellules: readonly (string | number)[]): string => cellules.map(celluleCsv).join(SEPARATEUR);
const fichierCsv = (lignes: readonly (readonly (string | number)[])[]): string => MARQUE_UTF8 + lignes.map(ligneCsv).join(FIN_DE_LIGNE) + FIN_DE_LIGNE;

/** « 2026-11-07 » → « 07/11/2026 ». */
export const dateFr = (jour: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(jour);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : jour;
};
const montantOuVide = (x: number): string | number => (x ? x : '');

export const ENTETE_DU_JOURNAL = ['Date', 'Journal', 'Compte', 'Intitulé du compte', 'Libellé', 'Débit', 'Crédit', 'Pièce', 'Écriture'] as const;

/** LE JOURNAL : une ligne par ligne d'écriture. */
export function csvDuJournal(dossier: Pick<DossierDuMois, 'ecritures' | 'intitules'>): string {
  const lignes: (string | number)[][] = [[...ENTETE_DU_JOURNAL]];
  for (const e of dossier.ecritures) for (const l of e.lignes) {
    lignes.push([dateFr(e.jour), e.journal, l.compte, dossier.intitules[l.compte] ?? intituleDuCompte(l.compte), e.libelle, montantOuVide(l.debit), montantOuVide(l.credit), e.piece, e.numero]);
  }
  return fichierCsv(lignes);
}

/** LA BALANCE DU MOIS, compte par compte, et son total. */
export function csvDeLaBalance(dossier: Pick<DossierDuMois, 'balance' | 'totalDebit' | 'totalCredit'>): string {
  const lignes: (string | number)[][] = [['Compte', 'Intitulé du compte', 'Classe', 'Débit', 'Crédit', 'Solde débiteur', 'Solde créditeur']];
  for (const b of dossier.balance) lignes.push([b.compte, b.intitule, b.classe, b.debit, b.credit, montantOuVide(b.soldeDebiteur), montantOuVide(b.soldeCrediteur)]);
  const sd = dossier.balance.reduce((s, b) => s + b.soldeDebiteur, 0);
  const sc = dossier.balance.reduce((s, b) => s + b.soldeCrediteur, 0);
  lignes.push(['Total', '', '', dossier.totalDebit, dossier.totalCredit, sd, sc]);
  return fichierCsv(lignes);
}

/** UNE LIGNE DE LA TABLE DE CORRESPONDANCE, pour l'écran et le paquet. */
export type Correspondance = { nature: 'Catégorie' | 'Caisse' | 'Hors activité' | 'Vente' | 'Prêt'; dit: string; cle: string; compte: string; parDefaut: string; intitule: string };

/** LA TABLE DE CORRESPONDANCE EN VIGUEUR : les catégories (celles du Trône et
    celles que les dépenses portent), les caisses de la branche, les motifs
    hors activité, les ventes, les prêts. */
export function tableDeCorrespondance(o: {
  categories: readonly { name: string; subs?: readonly string[] }[];
  vues?: readonly { category?: string; subcategory?: string }[];
  caisses: readonly CompteDeCaisse[];
  reglages?: ReglagesDuDossierComptable;
}): Correspondance[] {
  const out: Correspondance[] = [];
  const dejaVue = new Set<string>();
  const ajouteCategorie = (cat: string, sous?: string): void => {
    const k = cleDeCategorie(cat, sous);
    if (dejaVue.has(k)) return;
    dejaVue.add(k);
    const r = compteDeLaCategorie(cat, sous, o.reglages);
    out.push({ nature: 'Catégorie', dit: sous ? `${cat || 'Sans catégorie'} · ${sous}` : (cat || 'Sans catégorie'), cle: k, compte: r.compte, parDefaut: r.parDefaut, intitule: intituleDuCompte(r.compte) });
  };
  for (const c of o.categories) {
    ajouteCategorie(c.name);
    for (const s of c.subs ?? []) {
      const r = compteDeLaCategorie(c.name, s, o.reglages);
      const parent = compteDeLaCategorie(c.name, undefined, o.reglages);
      if (r.compte !== parent.compte || r.pose || COMPTE_PAR_SOUS_CATEGORIE[`${cle(c.name)}/${cle(s)}`]) ajouteCategorie(c.name, s);
    }
  }
  for (const v of o.vues ?? []) {
    ajouteCategorie(v.category ?? '');
    if (v.subcategory) {
      const r = compteDeLaCategorie(v.category, v.subcategory, o.reglages);
      if (r.compte !== compteDeLaCategorie(v.category, undefined, o.reglages).compte) ajouteCategorie(v.category ?? '', v.subcategory);
    }
  }
  for (const c of o.caisses) out.push({ nature: 'Caisse', dit: c.caisse.name, cle: cleDeCaisse(c.caisse.id), compte: c.compte, parDefaut: c.parDefaut, intitule: c.intitule });
  for (const [motif, defaut] of Object.entries(MOTIFS_DITS)) {
    const compte = compteDuMotif(motif, o.reglages);
    out.push({ nature: 'Hors activité', dit: motif, cle: cleDuMotif(motif), compte, parDefaut: defaut, intitule: intituleDuCompte(compte) });
  }
  for (const v of Object.keys(COMPTE_PAR_VENTE) as NatureDeVente[]) {
    const compte = compteDeVente(v, o.reglages);
    out.push({ nature: 'Vente', dit: VENTE_DITE[v], cle: cleDeVente(v), compte, parDefaut: COMPTE_PAR_VENTE[v], intitule: intituleDuCompte(compte) });
  }
  for (const [genre, dit] of Object.entries(PRET_DIT)) {
    const compte = compteDuPret(genre, o.reglages);
    out.push({ nature: 'Prêt', dit, cle: cleDuPret(genre), compte, parDefaut: COMPTE_PAR_PRET[genre], intitule: intituleDuCompte(compte) });
  }
  return out;
}

/** Les motifs tels que le Trône les écrit, et leur compte par défaut. */
export const MOTIFS_DITS: Readonly<Record<string, string>> = {
  'Apport du souverain': '462', 'Prêt reçu': '168', 'Remboursement reçu': '471', 'Vente de matériel': '822', 'Don ou subvention': '471',
  'Remboursement d’emprunt': '168', 'Prélèvement de l’associé': '462', 'Pourboires remis à l’équipe': '422', 'À régulariser': '471',
  'Frais MTN gardés': '7078', Autre: '471',
};
export const PRET_DIT: Readonly<Record<string, string>> = {
  foyer: 'Prêt au foyer', associe: 'Prêt à l’associé', equipe: 'Prêt à l’équipe', cliente: 'Prêt à une cliente', tiers: 'Prêt à un tiers',
};

export function csvDesCorrespondances(table: readonly Correspondance[]): string {
  return fichierCsv([
    ['Nature', 'Ce que le Trône dit', 'Compte', 'Intitulé du compte', 'Compte par défaut', 'Choisi par la direction'],
    ...table.map((c) => [c.nature, c.dit, c.compte, c.intitule, c.parDefaut, c.compte !== c.parDefaut ? 'oui' : '']),
  ]);
}

/** LA LISTE DES PIÈCES : celles du paquet, et celles qui partent en lien. */
export function csvDesPieces(lignes: readonly { piece: string; nom: string; fichier: Pick<PieceJointe, 'nom' | 'taille'>; dansLePaquet: boolean; lien?: string; jusquAu?: string }[]): string {
  return fichierCsv([
    ['Pièce', 'Fichier dans le paquet', 'Nom d’origine', 'Taille (octets)', 'Dans le paquet', 'Lien', 'Lien valable jusqu’au'],
    ...lignes.map((l) => [l.piece, l.dansLePaquet ? `pieces/${l.nom}` : '', l.fichier.nom ?? '', Math.max(0, Number(l.fichier.taille) || 0), l.dansLePaquet ? 'oui' : 'non', l.lien ?? '', l.jusquAu ? dateFr(l.jusquAu) : '']),
  ]);
}

/* ══ LA SYNTHÈSE ══════════════════════════════════════════════════════════ */

export type SectionDeSynthese = { heading: string; rows: { label: string; value?: string; strong?: boolean; sub?: boolean }[] };

/** LA PAGE DE SYNTHÈSE, lisible par un humain : les totaux par classe, les
    contrôles, ce qui attend en 471, les cotisations, le format des fichiers.
    `fmt` : le franc dit (fmtMoney en XOF). */
export function syntheseDuDossier(dossier: DossierDuMois, o: { fmt: (xof: number) => string; moisDit: string; pieces?: { inclus: number; lies: number } }): SectionDeSynthese[] {
  const f = o.fmt;
  const s: SectionDeSynthese[] = [];
  s.push({
    heading: 'Le mois',
    rows: [
      { label: `Du ${dateFr(dossier.du)} au ${dateFr(dossier.au)}${dossier.enCours ? ', arrêté au jour du salon (mois en cours)' : ''}` },
      { label: `${dossier.ecritures.length} écritures, ${dossier.ecritures.reduce((n, e) => n + e.lignes.length, 0)} lignes au journal` },
      { label: 'Total du journal', value: f(dossier.totalDebit), strong: true },
      { label: 'Tout est en francs CFA (XOF) ; une caisse en devise est inscrite à sa contre-valeur en francs.', sub: true },
      ...(dossier.transfertsEnDevise ? [{ label: `${dossier.transfertsEnDevise} transfert${dossier.transfertsEnDevise > 1 ? 's' : ''} entre deux caisses en devise, sans contre-valeur en francs au Trône : hors du journal.`, sub: true }] : []),
    ],
  });
  s.push({
    heading: 'Les totaux par classe',
    rows: dossier.classes.flatMap((c) => [
      { label: c.nom, value: `D ${f(c.debit)} · C ${f(c.credit)}` },
    ]),
  });
  s.push({
    heading: 'Les contrôles',
    rows: dossier.controles.flatMap((c) => [
      { label: `${c.ok ? 'Tenu' : 'À regarder'} · ${c.titre}`, strong: !c.ok },
      { label: c.dit, sub: true },
      ...(c.detail ?? []).slice(0, 12).map((x) => ({ label: x, sub: true })),
    ]),
  });
  const parSorte = dossier.encaisse.parSorte;
  s.push({
    heading: 'L’encaissé du mois',
    rows: [
      { label: 'Encaissé, comme au tableau de bord', value: f(dossier.encaisse.tableau), strong: true },
      ...(parSorte.caisse ? [{ label: 'Entré dans une caisse du Trône', value: f(parSorte.caisse), sub: true }] : []),
      ...(parSorte.avoir ? [{ label: 'Réglé par avoir ou carte cadeau (4191)', value: f(parSorte.avoir), sub: true }] : []),
      ...Object.entries(parSorte).filter(([k]) => k !== 'caisse' && k !== 'avoir').map(([k, x]) => ({ label: `En attente : ${ATTENTE_DITE[k as MotifDAttente] ?? k}`, value: f(x), sub: true })),
      ...(dossier.encaisse.doublonsDAbonnement ? [{ label: 'Règlements d’abonnement que leur facture porte déjà : le tableau de bord les compte deux fois, le journal une seule', value: f(dossier.encaisse.doublonsDAbonnement), sub: true }] : []),
    ],
  });
  s.push({
    heading: 'Les dépenses du mois',
    rows: [
      { label: 'Dépenses du mois, comme au Trône', value: f(dossier.depenses.trone), strong: true },
      { label: 'En charges (classe 6)', value: f(dossier.depenses.classe6), sub: true },
      ...(dossier.depenses.avances ? [{ label: 'Avances sur salaire, en 421 (pas une charge)', value: f(dossier.depenses.avances), sub: true }] : []),
      ...(dossier.depenses.attente ? [{ label: 'Catégories sans compte, en 471', value: f(dossier.depenses.attente), sub: true }] : []),
      ...(dossier.depenses.autres ? [{ label: 'Autres comptes choisis par la direction', value: f(dossier.depenses.autres), sub: true }] : []),
      ...(dossier.depensesEnAttente.nombre ? [{ label: `${dossier.depensesEnAttente.nombre} dépense${dossier.depensesEnAttente.nombre > 1 ? 's attendent' : ' attend'} encore le oui d’un souverain : hors du dossier tant qu’elle${dossier.depensesEnAttente.nombre > 1 ? 's ne sont pas validées' : ' n’est pas validée'}`, value: f(dossier.depensesEnAttente.xof), sub: true }] : []),
    ],
  });
  s.push({
    heading: 'Ce qui attend en 471',
    rows: dossier.attente.length === 0
      ? [{ label: 'Rien : chaque ligne a trouvé son compte.' }]
      : [
        { label: 'Le compte d’attente reçoit ce que le Trône ne sait pas classer. Rien n’y est inventé : chaque ligne y dit sa raison, et le cabinet ou la direction l’impute.', sub: true },
        ...dossier.attente.map((a) => ({ label: `${ATTENTE_DITE[a.motif]}${a.detail ? ` · ${a.detail}` : ''} (${a.lignes} ligne${a.lignes > 1 ? 's' : ''})`, value: `D ${f(a.debit)} · C ${f(a.credit)}` })),
        { label: 'Mouvements du 471 ce mois', value: f(dossier.attenteXof), strong: true },
      ],
  });
  const c = dossier.cotisations;
  s.push({
    heading: 'Les cotisations sociales et l’impôt sur salaire',
    rows: [
      { label: c.allumees ? 'Allumées : elles sont inscrites au journal (PA), en charge et en dette (431, 447).' : 'Éteintes : rien n’est inscrit. Voici ce qui le serait.' },
      ...(c.runs === 0
        ? [{ label: `Aucune paie n’est enregistrée au Trône pour ${o.moisDit} : aucun run de paie, donc rien à inscrire.`, strong: true }]
        : [
          { label: `${c.runs} paie${c.runs > 1 ? 's' : ''}, ${c.lignes} bulletin${c.lignes > 1 ? 's' : ''}` },
          { label: 'CNSS, part de la personne', value: f(c.cnssSalariale), sub: true },
          { label: 'CNSS, part de la Maison', value: f(c.cnssPatronale), sub: true },
          { label: 'Impôt sur les traitements et salaires (ITS)', value: f(c.its), sub: true },
          { label: c.allumees ? 'Inscrit' : 'Serait inscrit', value: f(c.total), strong: true },
          ...Object.entries(c.charges).filter(([, x]) => x > 0).map(([k, x]) => ({ label: `En charge ${k} · ${intituleDuCompte(k)}`, value: f(x), sub: true })),
        ]),
      { label: 'Selon le cas : une part que le bulletin a retenue fait partie du brut (661) ; une part qu’il n’a pas retenue, la Maison la porte (664 pour la CNSS, 641 pour l’impôt). La paie du Trône ne calcule pas le versement patronal sur salaires : à demander au cabinet.', sub: true },
    ],
  });
  s.push({
    heading: 'Les pièces',
    rows: [
      { label: `${dossier.pieces.length} justificatif${dossier.pieces.length > 1 ? 's' : ''} attaché${dossier.pieces.length > 1 ? 's' : ''} aux dépenses, transferts et mouvements du mois` },
      ...(o.pieces ? [{ label: `${o.pieces.inclus} dans le paquet (dossier « pieces »), ${o.pieces.lies} en lien (liste des pièces)`, sub: true }] : []),
      ...(dossier.sansPiece ? [{ label: `${dossier.sansPiece} dépense${dossier.sansPiece > 1 ? 's' : ''} sans justificatif`, sub: true }] : []),
      { label: 'Chaque fichier porte le numéro de sa pièce au journal (D dépense, T transfert, H hors activité).', sub: true },
    ],
  });
  s.push({
    heading: 'Le format des fichiers',
    rows: [
      { label: 'Journal et balance en CSV : séparateur point-virgule, encodage UTF-8 avec sa marque, fins de ligne CRLF.' },
      { label: 'Le point-virgule, parce qu’un tableur en français lit la virgule comme décimale ; l’UTF-8, parce qu’il garde les accents et les lettres fon ; la marque, pour qu’Excel le reconnaisse.', sub: true },
      { label: 'Montants en francs CFA entiers, sans séparateur de milliers ; dates JJ/MM/AAAA ; une colonne Écriture regroupe les lignes d’une même écriture.', sub: true },
      { label: 'Journaux : VT ventes, AC achats, PA paie, CA caisses, BQ banques et valeurs à encaisser, MM monnaie électronique et agrégateurs, OD opérations diverses.', sub: true },
    ],
  });
  return s;
}
