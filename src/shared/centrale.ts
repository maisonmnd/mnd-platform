/* ══ LA CENTRALE D'ACHAT — les écritures — 29 novembre 2026 ══════════════
   Maquette HomPkSn9ikP45nGriLZjLm, « construis » le même jour, les huit
   choix tels que proposés (aucun noté « à changer »).

   LE CALCUL VIT AILLEURS : `centrale-d-achat-pur.ts` (emballages, coût de
   revient, stratégies, plan d'approbation), éprouvé par `verifie-la-centrale`.
   Ici, seulement les magasins des sept tables (0260) et les gestes, qui
   passent par les portes du stock qui existent déjà : un bon se crée par
   `creerCommande`, une ligne par `ajouterLigneCommande`, une entrée par
   `recevoirLigne` (qui tient le coût moyen pondéré). Le stock ne se stocke
   toujours pas : une simulation n'écrit AUCUN mouvement.

   UN SCÉNARIO APPROUVÉ NE SE RÉÉCRIT PLUS. Il garde ses prix, ses taux et ses
   frais estimés tels qu'au jour du oui ; le réel (la facture du transporteur,
   la douane payée) s'écrit à côté, sur les bons et les dépenses, pour qu'on
   sache où l'on s'était trompé. */
import { createStore, useStore, uid } from './store';
import { bindCollection } from './sync';
import { rateToXof } from './currency';
import {
  calculeScenario, planDApprobation, familleDeLUsage, echeancesDuBon, unitesParColis, coutAuReel, correctionDuStock, type FraisReel,
  USAGES, type Categorie, type Offre, type Scenario, type LigneAchat, type ModeTransport, type Usage,
  type BrouillonProduit, type NatureFrais, type ContexteChoix,
} from './centrale-d-achat-pur';
import { tablePrete } from './sync';
import {
  produitsStockStore, commandesAchatStore, lignesAchatStore, fournisseursStore, mouvementsStockStore, stockDe,
  creerProduitStock, creerCommande, ajouterLigneCommande, recevoirLigne, lignesDe, envoyerCommande,
  type ProduitStock, type CommandeFournisseur, type LigneCommande, type PaiementDuBon,
} from './stock';
import { expensesStore, doitEtreValidee, soumission, type Expense, type PieceJointe } from './finance';
import { productsStore } from './catalog';
import { nomComparable, type FicheNeuve } from './centrale-d-achat-pur';
import { resteAPayer, etapeDeLAchat, type EtapeAchat } from './achats-simples-pur';

/* ═══════════ LES FORMES RANGÉES ═══════════ */

export type CategorieAchat = Categorie & { branchId: string; ordre?: number };

export type OffreAchat = Offre & { branchId: string; active: boolean; note?: string };

export type StatutScenario = 'brouillon' | 'approuve' | 'abandonne';

/** Les réglages de l'import, POSÉS DANS CHAQUE SCÉNARIO (choix « douane ») :
    aucun taux n'est écrit dans le code. Les valeurs de départ sont des
    exemples à remplacer par ce que dit le transitaire. */
export type ParametresImport = {
  douanePct: number;
  transitXof: number;
  groupageParFournisseurXof: number;
  banquePct: number;
  modes: ModeTransport[];
  tresorerieXof?: number;
};

export type BesoinPose = { produitId: string; unites: number };

export type ScenarioAchat = Scenario & {
  branchId: string;
  statut: StatutScenario;
  creeLe: string;
  majLe: string;
  parQui?: string;
  note?: string;
  parametres?: ParametresImport;
  /** Ce que Comparer cherche à couvrir, en unités de stock. */
  besoins?: BesoinPose[];
  approuveLe?: string;
  approuvePar?: string;
  /** Le coût de revient AU JOUR DU OUI, figé. */
  fige?: { marchandiseXof: number; fraisXof: number; totalXof: number };
  commandeIds?: string[];
  copieDe?: string;
  /** LES ACHATS SIMPLIFIÉS (1er décembre 2026) : le fournisseur unique de
      l'achat, posé avant même la première ligne. Absent sur les scénarios
      d'avant, qui lisent le leur sur leurs lignes. */
  fournisseurId?: string;
  /** LE DERNIER RECALCUL AU RÉEL (les frais réellement payés). Une
      annotation, pas une réécriture : `fige` garde l'estimé du jour du oui. */
  auReel?: { le: string; reelXof: number; nonAbsorbeXof: number; lignes: { ligneId: string; parUniteEstimeXof: number | null; parUniteReelXof: number | null }[] };
};

export type EnvoiAchat = {
  id: string;
  branchId: string;
  scenarioId: string;
  nom: string;
  mode?: string;
  transporteur?: string;
  suivi?: string;
  arriveePrevue?: string;
  statut: 'prepare' | 'parti' | 'arrive';
  etapes: { date: string; texte: string }[];
};

export type Equipement = {
  id: string;
  branchId: string;
  produitId?: string;
  nom: string;
  serie?: string;
  dateAchat: string;
  coutXof: number;
  garantieMois?: number;
  entretienMois?: number;
  amortissementMois?: number;
  entretiens: { date: string; note: string; coutXof?: number }[];
  commandeId?: string;
  actif: boolean;
};

export type DocumentAchat = {
  id: string;
  branchId: string;
  type: 'pdf' | 'tableur' | 'image' | 'lien';
  nom: string;
  fournisseurId?: string;
  chemin?: string;
  url?: string;
  date: string;
  etat: 'a_lire' | 'lu' | 'erreur';
  dit?: string;
};

export type BrouillonAchat = BrouillonProduit & {
  branchId: string;
  etat: 'a_relire' | 'lie' | 'cree' | 'ecarte';
  ficheId?: string;
  offreId?: string;
};

/* ═══════════ LES MAGASINS ═══════════ */

export const categoriesAchatStore = createStore<CategorieAchat[]>('mnd_achats_categories', []);
export const offresAchatStore = createStore<OffreAchat[]>('mnd_achats_offres', []);
export const scenariosAchatStore = createStore<ScenarioAchat[]>('mnd_achats_scenarios', []);
export const envoisAchatStore = createStore<EnvoiAchat[]>('mnd_achats_envois', []);
export const documentsAchatStore = createStore<DocumentAchat[]>('mnd_achats_documents', []);
export const brouillonsAchatStore = createStore<BrouillonAchat[]>('mnd_achats_brouillons', []);
export const equipementsStore = createStore<Equipement[]>('mnd_equipements', []);

export const useCategoriesAchat = () => useStore(categoriesAchatStore);
export const useOffresAchat = () => useStore(offresAchatStore);
export const useScenariosAchat = () => useStore(scenariosAchatStore);
export const useEnvoisAchat = () => useStore(envoisAchatStore);
export const useDocumentsAchat = () => useStore(documentsAchatStore);
export const useBrouillonsAchat = () => useStore(brouillonsAchatStore);
export const useEquipements = () => useStore(equipementsStore);

bindCollection(categoriesAchatStore, 'achats_categories');
bindCollection(offresAchatStore, 'achats_offres');
bindCollection(scenariosAchatStore, 'achats_scenarios');
bindCollection(envoisAchatStore, 'achats_envois');
bindCollection(documentsAchatStore, 'achats_documents');
bindCollection(brouillonsAchatStore, 'achats_brouillons');
bindCollection(equipementsStore, 'equipements');

type Reponse = { ok: true; id?: string; dit?: string } | { ok: false; erreur: string };

/* ═══════════ LES CATÉGORIES ═══════════ */

const cleDe = (nom: string): string =>
  nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'attribut';

export function poserCategorie(branchId: string, nom: string, parentId?: string): Reponse {
  const n = nom.trim();
  if (!n) return { ok: false, erreur: 'Il manque le nom de la catégorie.' };
  const soeurs = categoriesAchatStore.get().filter((c) => c.branchId === branchId && (c.parentId ?? '') === (parentId ?? ''));
  if (soeurs.some((c) => c.nom.trim().toLowerCase() === n.toLowerCase())) return { ok: false, erreur: `« ${n} » existe déjà à cet endroit.` };
  const id = `cat-${uid()}`;
  categoriesAchatStore.set((prev) => [...prev, { id, branchId, nom: n, parentId: parentId || undefined, attributs: [], ordre: soeurs.length }]);
  return { ok: true, id };
}

export function renommerCategorie(id: string, nom: string): Reponse {
  const n = nom.trim();
  if (!n) return { ok: false, erreur: 'Il manque le nom.' };
  categoriesAchatStore.set((prev) => prev.map((c) => (c.id === id ? { ...c, nom: n } : c)));
  return { ok: true };
}

/** Une catégorie ne se retire que vide : sans sous-catégorie, sans fiche. */
export function retirerCategorie(id: string): Reponse {
  if (categoriesAchatStore.get().some((c) => c.parentId === id)) return { ok: false, erreur: 'Elle a des sous-catégories : retirez-les d’abord.' };
  const n = produitsStockStore.get().filter((p) => p.categorieId === id).length;
  if (n) return { ok: false, erreur: `${n} fiche${n > 1 ? 's y sont rangées' : ' y est rangée'} : rangez-les ailleurs d’abord.` };
  categoriesAchatStore.set((prev) => prev.filter((c) => c.id !== id));
  return { ok: true };
}

export function poserAttribut(categorieId: string, champs: { nom: string; type: Categorie['attributs'][number]['type']; unite?: string; choix?: string[]; requis?: boolean; variante?: boolean }): Reponse {
  const nom = champs.nom.trim();
  if (!nom) return { ok: false, erreur: 'Il manque le nom de l’attribut.' };
  if (champs.type === 'choix' && !(champs.choix ?? []).length) return { ok: false, erreur: 'Une liste demande ses valeurs, séparées par des virgules.' };
  const cle = cleDe(nom);
  const cat = categoriesAchatStore.get().find((c) => c.id === categorieId);
  if (!cat) return { ok: false, erreur: 'Catégorie introuvable.' };
  if (cat.attributs.some((a) => a.cle === cle)) return { ok: false, erreur: `« ${nom} » est déjà un attribut de ${cat.nom}.` };
  const attr = {
    cle, nom, type: champs.type,
    ...(champs.unite?.trim() ? { unite: champs.unite.trim() } : {}),
    ...(champs.type === 'choix' ? { choix: (champs.choix ?? []).map((x) => x.trim()).filter(Boolean) } : {}),
    ...(champs.requis ? { requis: true } : {}),
    ...(champs.variante ? { variante: true } : {}),
  };
  categoriesAchatStore.set((prev) => prev.map((c) => (c.id === categorieId ? { ...c, attributs: [...c.attributs, attr] } : c)));
  return { ok: true };
}

/** Retirer un attribut ne touche pas aux valeurs déjà posées sur les fiches :
    elles restent lisibles dans leurs données, simplement plus demandées. */
export function retirerAttribut(categorieId: string, cle: string): void {
  categoriesAchatStore.set((prev) => prev.map((c) => (c.id === categorieId ? { ...c, attributs: c.attributs.filter((a) => a.cle !== cle) } : c)));
}

/** LES CATÉGORIES DE DÉPART, posées d'un geste quand l'arbre est vide (celles
    de la maquette). Ce ne sont que des propositions : tout se renomme, se
    retire, s'enrichit ensuite. */
const DEPART: { nom: string; parent?: string; attributs: Categorie['attributs'] }[] = [
  { nom: 'Soins capillaires', attributs: [{ cle: 'marque', nom: 'Marque', type: 'texte' }, { cle: 'contenance', nom: 'Contenance', type: 'nombre', unite: 'ml ou g' }] },
  { nom: 'Shampoings', parent: 'Soins capillaires', attributs: [{ cle: 'type', nom: 'Type', type: 'choix', choix: ['mentholé', 'antipelliculaire', 'colorant', 'clarifiant', 'hydratant'] }] },
  { nom: 'Gels et coiffants', parent: 'Soins capillaires', attributs: [{ cle: 'tenue', nom: 'Tenue', type: 'choix', choix: ['légère', 'moyenne', 'forte'] }] },
  { nom: 'Huiles et soins', parent: 'Soins capillaires', attributs: [] },
  { nom: 'Mèches et extensions', attributs: [
    { cle: 'marque', nom: 'Marque', type: 'texte' },
    { cle: 'couleur', nom: 'Couleur', type: 'texte', variante: true },
    { cle: 'longueur', nom: 'Longueur', type: 'nombre', unite: 'cm', variante: true },
    { cle: 'texture', nom: 'Texture', type: 'choix', choix: ['lisse', 'bouclée', 'ondulée', 'crochet'] },
    { cle: 'diametre', nom: 'Diamètre', type: 'nombre', unite: 'mm' },
    { cle: 'poids', nom: 'Poids du paquet', type: 'nombre', unite: 'g' },
    { cle: 'fibre', nom: 'Fibre', type: 'choix', choix: ['synthétique', 'kanekalon', 'humaine'] },
  ] },
  { nom: 'Accessoires', attributs: [{ cle: 'matiere', nom: 'Matière', type: 'texte' }, { cle: 'couleur', nom: 'Couleur', type: 'texte', variante: true }] },
  { nom: 'Perles et bijoux de locks', parent: 'Accessoires', attributs: [{ cle: 'trou', nom: 'Diamètre du trou', type: 'nombre', unite: 'mm' }] },
  { nom: 'Chouchous et élastiques', parent: 'Accessoires', attributs: [{ cle: 'modele', nom: 'Modèle', type: 'texte', variante: true }, { cle: 'logo', nom: 'Étiquette MND', type: 'oui_non' }] },
  { nom: 'Équipement', attributs: [
    { cle: 'marque', nom: 'Marque', type: 'texte' }, { cle: 'modele', nom: 'Modèle', type: 'texte' },
    { cle: 'garantie', nom: 'Garantie', type: 'nombre', unite: 'mois' }, { cle: 'entretien', nom: 'Entretien tous les', type: 'nombre', unite: 'mois' },
    { cle: 'puissance', nom: 'Puissance', type: 'nombre', unite: 'W' },
  ] },
  { nom: 'Textile', attributs: [{ cle: 'taille', nom: 'Taille', type: 'choix', choix: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], variante: true }, { cle: 'matiere', nom: 'Matière', type: 'texte' }] },
  { nom: 'Jetables', attributs: [{ cle: 'taille', nom: 'Taille', type: 'texte' }] },
  { nom: 'Emballage', attributs: [{ cle: 'format', nom: 'Format', type: 'texte' }, { cle: 'impression', nom: 'Impression', type: 'texte' }] },
  { nom: 'Marketing', attributs: [{ cle: 'format', nom: 'Format', type: 'texte' }, { cle: 'tirage', nom: 'Tirage', type: 'nombre' }] },
];

export function poserLesCategoriesDeDepart(branchId: string): Reponse {
  if (categoriesAchatStore.get().some((c) => c.branchId === branchId)) return { ok: false, erreur: 'L’arbre a déjà ses catégories.' };
  const ids = new Map<string, string>();
  const lignes: CategorieAchat[] = DEPART.map((d, i) => {
    const id = `cat-${uid()}`; ids.set(d.nom, id);
    return { id, branchId, nom: d.nom, attributs: d.attributs, ordre: i, parentId: undefined };
  });
  lignes.forEach((l, i) => { const p = DEPART[i].parent; if (p) l.parentId = ids.get(p); });
  categoriesAchatStore.set((prev) => [...prev, ...lignes]);
  return { ok: true };
}

/** LE CONTEXTE DE LA COMPARAISON : les fournisseurs du stock, avec ce que la
    Centrale leur ajoute, et les réglages d'import du scénario. */
export function contexteDuScenario(
  s: Pick<ScenarioAchat, 'taux' | 'parametres'>,
  fournisseurs: readonly { id: string; nom: string; origine?: 'locale' | 'internationale'; pays?: string; acomptePct?: number; livraisonXof?: number }[],
  fiabilites: ReadonlyMap<string, number | null>,
  jour: string,
): ContexteChoix {
  const p = s.parametres ?? PARAMETRES_DE_DEPART();
  return {
    jour, taux: s.taux,
    fournisseurs: fournisseurs.map((f) => ({
      id: f.id, nom: f.nom, origine: f.origine ?? 'locale', pays: f.pays, acomptePct: f.acomptePct, livraisonXof: f.livraisonXof,
      ...(fiabilites.get(f.id) != null ? { fiabilite: fiabilites.get(f.id) as number } : {}),
    })),
    modes: p.modes, douanePct: p.douanePct, transitXof: p.transitXof,
    groupageParFournisseurXof: p.groupageParFournisseurXof, banquePct: p.banquePct, tresorerieXof: p.tresorerieXof,
  };
}

export function rangerFiche(ficheId: string, categorieId: string | undefined, attributs: Record<string, string | number | boolean>): void {
  produitsStockStore.set((prev) => prev.map((p) => (p.id === ficheId ? { ...p, categorieId: categorieId || undefined, attributs } : p)));
}

/* ═══════════ LES OFFRES ═══════════ */

export type ChampsOffre = Omit<Offre, 'id'>;

/** POSER UNE OFFRE. La chaîne d'emballage doit finir dans l'unité de la
    fiche : une offre qu'on ne sait pas convertir ne se compare à rien. */
export function poserOffre(branchId: string, champs: ChampsOffre): Reponse {
  const fiche = produitsStockStore.get().find((p) => p.id === champs.produitId);
  if (!fiche) return { ok: false, erreur: 'La fiche de ce produit est introuvable.' };
  if (!champs.fournisseurId) return { ok: false, erreur: 'Il faut un fournisseur.' };
  if (!(champs.prixColis > 0)) return { ok: false, erreur: 'Il faut le prix du colis.' };
  const conv = unitesParColis(champs.emballage, fiche.unite);
  if (!conv.ok) return { ok: false, erreur: conv.raison };
  const id = `off-${uid()}`;
  offresAchatStore.set((prev) => [...prev, { ...champs, devise: (champs.devise || 'XOF').toUpperCase(), id, branchId, active: true }]);
  return { ok: true, id };
}

/** UN NOUVEAU PRIX FAIT UNE OFFRE NEUVE : l'ancienne s'éteint et reste dans
    l'histoire des prix (choix du cahier : préserver les devis). */
export function remplacerOffre(ancienne: OffreAchat, champs: ChampsOffre): Reponse {
  const r = poserOffre(ancienne.branchId, { ...champs, remplace: ancienne.id });
  if (!r.ok) return r;
  offresAchatStore.set((prev) => prev.map((o) => (o.id === ancienne.id ? { ...o, active: false } : o)));
  return r;
}

export function eteindreOffre(id: string): void {
  offresAchatStore.set((prev) => prev.map((o) => (o.id === id ? { ...o, active: false } : o)));
}

/* ═══════════ LES SCÉNARIOS ═══════════ */

/** Les taux de départ sont ceux, INDICATIFS, de `currency.ts` : un champ
    pré-rempli que l'on corrige au taux du jour, jamais une vérité. */
export const TAUX_DE_DEPART = (): Record<string, number> => ({ USD: rateToXof('USD'), EUR: rateToXof('EUR'), CNY: rateToXof('CNY') });

/** Les réglages de l'import au départ : des EXEMPLES, dits comme tels à l'écran. */
export const PARAMETRES_DE_DEPART = (): ParametresImport => ({
  douanePct: 20, transitXof: 20000, groupageParFournisseurXof: 10000, banquePct: 3,
  modes: [
    { id: 'avion', nom: 'Avion', fixeXof: 20000, parKgXof: 5500, delaiJours: 8 },
    { id: 'bateau', nom: 'Bateau en groupage', fixeXof: 55000, parKgXof: 700, delaiJours: 45 },
  ],
});

export function creerScenario(branchId: string, nom: string, parQui: string, maintenant: string): Reponse {
  const n = nom.trim() || 'Nouvel achat';
  const id = `scn-${uid()}`;
  scenariosAchatStore.set((prev) => [...prev, {
    id, branchId, nom: n, statut: 'brouillon', lignes: [], frais: [], taux: TAUX_DE_DEPART(), envois: [],
    creeLe: maintenant, majLe: maintenant, parQui: parQui || undefined, parametres: PARAMETRES_DE_DEPART(),
  }]);
  return { ok: true, id };
}

/** Le seul chemin d'écriture d'un brouillon. Un scénario approuvé ou
    abandonné refuse : son histoire ne se réécrit pas dans son dos. */
export function majScenario(id: string, maintenant: string, fn: (s: ScenarioAchat) => ScenarioAchat): Reponse {
  const s = scenariosAchatStore.get().find((x) => x.id === id);
  if (!s) return { ok: false, erreur: 'Scénario introuvable.' };
  if (s.statut !== 'brouillon') return { ok: false, erreur: 'Ce scénario est approuvé : dupliquez-le pour le changer.' };
  scenariosAchatStore.set((prev) => prev.map((x) => (x.id === id ? { ...fn(x), id: x.id, statut: 'brouillon', majLe: maintenant } : x)));
  return { ok: true };
}

export function dupliquerScenario(id: string, parQui: string, maintenant: string): Reponse {
  const s = scenariosAchatStore.get().find((x) => x.id === id);
  if (!s) return { ok: false, erreur: 'Scénario introuvable.' };
  const nid = `scn-${uid()}`;
  const copie: ScenarioAchat = JSON.parse(JSON.stringify(s));
  scenariosAchatStore.set((prev) => [...prev, {
    ...copie, id: nid, nom: `${s.nom} (copie)`, statut: 'brouillon', creeLe: maintenant, majLe: maintenant,
    parQui: parQui || undefined, copieDe: s.id,
    approuveLe: undefined, approuvePar: undefined, fige: undefined, commandeIds: undefined,
  }]);
  return { ok: true, id: nid };
}

export function abandonnerScenario(id: string): Reponse {
  const s = scenariosAchatStore.get().find((x) => x.id === id);
  if (!s) return { ok: false, erreur: 'Scénario introuvable.' };
  if (s.statut === 'approuve') return { ok: false, erreur: 'Un scénario approuvé a fait ses bons : il ne s’abandonne plus.' };
  scenariosAchatStore.set((prev) => prev.map((x) => (x.id === id ? { ...x, statut: 'abandonne' } : x)));
  return { ok: true };
}

/** Une ligne depuis une OFFRE : son emballage, son prix, son poids. */
export function ligneDepuisOffre(o: Offre, fiche: ProduitStock, colis: number, usage: Usage, envoiId?: string): LigneAchat {
  return {
    id: `lgn-${uid()}`, produitId: fiche.id, libelle: fiche.nom, uniteStock: fiche.unite,
    fournisseurId: o.fournisseurId, offreId: o.id, emballage: JSON.parse(JSON.stringify(o.emballage)),
    colis, prixColis: o.prixColis, devise: o.devise, usage,
    ...(o.poidsColisKg != null ? { poidsColisKg: o.poidsColisKg } : {}),
    ...(o.volumeColisM3 != null ? { volumeColisM3: o.volumeColisM3 } : {}),
    ...(envoiId ? { envoiId } : {}),
  };
}

/** Une ligne depuis une FICHE sans offre : son fournisseur et son prix d'achat. */
export function ligneDepuisFiche(fiche: ProduitStock, usage: Usage): LigneAchat {
  return {
    id: `lgn-${uid()}`, produitId: fiche.id, libelle: fiche.nom, uniteStock: fiche.unite,
    fournisseurId: fiche.fournisseurId ?? '', emballage: { unite: fiche.unite, contient: [] },
    colis: 1, prixColis: fiche.prixAchatXof, devise: 'XOF', usage,
  };
}

export const usageDeLaFamille = (f: ProduitStock['famille']): Usage =>
  f === 'revente' ? 'revente' : f === 'equipement' ? 'investissement' : f === 'fourniture' ? 'usage_pro' : 'consommation';

/* ═══════════ APPROUVER ═══════════ */

export type Approbation = { ok: true; numeros: string[] } | { ok: false; erreur: string };

/** APPROUVER (choix « bons ») : le scénario se fige, chaque ligne libre
    devient une fiche, et un bon BROUILLON naît par fournisseur, ses lignes en
    unités de stock au prix et au coût de revient figés. Le bon part ensuite
    par le geste qui existe (« Envoyer », WhatsApp), et se reçoit comme
    n'importe quel bon. UNE SEULE FOIS : un scénario déjà approuvé refuse. */
export function approuverScenario(id: string, ctx: { parNom: string; date: string; maintenant: string }): Approbation {
  const s = scenariosAchatStore.get().find((x) => x.id === id);
  if (!s) return { ok: false, erreur: 'Scénario introuvable.' };
  if (s.statut !== 'brouillon') return { ok: false, erreur: 'Ce scénario est déjà approuvé.' };
  const r = calculeScenario(s);
  const plan = planDApprobation(s, r);
  if (plan.erreurs.length) return { ok: false, erreur: plan.erreurs[0] };
  const fournisseurs = fournisseursStore.get();
  const sansFournisseur = plan.bons.find((b) => !fournisseurs.some((f) => f.id === b.fournisseurId));
  if (sansFournisseur) return { ok: false, erreur: `Une ligne n’a pas de fournisseur connu (${sansFournisseur.lignes[0]?.libelle ?? '?'}).` };

  /* 1. Les fiches des lignes libres, avec ce que la ligne dit d'elles
     (une case de mèches : famille, catégorie, longueur, épaisseur, modèle,
     produit de la Gamme). */
  const ficheDe = new Map<string, string>();
  for (const b of plan.bons) {
    for (const l of b.lignes) {
      if (l.produitId) continue;
      const fn = s.lignes.find((x) => x.id === l.ligneId)?.ficheNeuve;
      const famille = fn?.famille ?? familleDeLUsage(l.usage);
      const c = creerProduitStock(s.branchId, {
        nom: l.libelle, famille, unite: l.uniteStock, prixAchatXof: 0, fournisseurId: b.fournisseurId,
      }, 0, ctx.date);
      if (!c.ok || !c.id) return { ok: false, erreur: `La fiche « ${l.libelle} » n’a pas pu naître : ${c.erreur ?? 'raison inconnue'}.` };
      if (fn) habillerLaFiche(c.id, fn, famille);
      ficheDe.set(l.ligneId, c.id);
    }
  }

  /* 2. Un bon par fournisseur, au brouillon. */
  const commandeIds: string[] = []; const numeros: string[] = [];
  for (const b of plan.bons) {
    const bc = creerCommande(s.branchId, b.fournisseurId, ctx.date, `Né du scénario « ${s.nom} »`);
    if (!bc.ok || !bc.id) return { ok: false, erreur: bc.erreur ?? 'Un bon n’a pas pu naître.' };
    const cid = bc.id;
    commandesAchatStore.set((prev) => prev.map((c) => (c.id === cid ? { ...c, scenarioId: s.id } : c)));
    for (const l of b.lignes) {
      const ficheId = l.produitId ?? ficheDe.get(l.ligneId)!;
      const fiche = produitsStockStore.get().find((p) => p.id === ficheId);
      const commande = commandesAchatStore.get().find((c) => c.id === cid)!;
      if (!fiche) return { ok: false, erreur: `La fiche de « ${l.libelle} » est introuvable.` };
      const a = ajouterLigneCommande(commande, fiche, l.quantite, l.prixUnitaireXof);
      if (!a.ok) return { ok: false, erreur: a.erreur ?? 'Une ligne n’a pas pu s’ajouter.' };
    }
    /* Le coût de revient, le colis : posés sur les lignes qui viennent de naître. */
    const parFiche = new Map(b.lignes.map((l) => [l.produitId ?? ficheDe.get(l.ligneId)!, l]));
    lignesAchatStore.set((prev) => prev.map((x) => {
      if (x.commandeId !== cid) return x;
      const l = parFiche.get(x.produitId);
      return l ? { ...x, coutRevientUnitaireXof: l.coutRevientUnitaireXof, colis: l.colis, uniteColis: l.uniteColis } : x;
    }));
    commandeIds.push(cid);
    numeros.push(commandesAchatStore.get().find((c) => c.id === cid)!.numero);
  }

  /* 3. Le scénario se fige. */
  scenariosAchatStore.set((prev) => prev.map((x) => (x.id === id ? {
    ...x, statut: 'approuve', approuveLe: ctx.maintenant, approuvePar: ctx.parNom || undefined, commandeIds,
    fige: { marchandiseXof: r.marchandiseXof, fraisXof: r.fraisXof, totalXof: r.totalXof },
    lignes: x.lignes.map((l) => (l.produitId ? l : { ...l, produitId: ficheDe.get(l.id) })),
  } : x)));
  return { ok: true, numeros };
}

/** CE QUE LA LIGNE DISAIT DE SA FICHE, posé sur la fiche qui vient de naître :
    sa catégorie et ses attributs, son modèle, et pour la revente le produit de
    la Gamme qui porte son prix (celui qui a le même nom et le même prix, ou un
    neuf, au comptoir : la Boutique ne le montre qu'avec sa fiche boutique). */
function habillerLaFiche(ficheId: string, fn: FicheNeuve, famille: ProduitStock['famille']): void {
  let catalogProductId: string | undefined;
  if (fn.gamme && famille === 'revente' && fn.gamme.prixXof > 0) {
    const g = fn.gamme;
    const connu = productsStore.get().find((p) => p.categoryId === g.categorieGamme && p.priceXof === g.prixXof && nomComparable(p.name) === nomComparable(g.nom));
    if (connu) catalogProductId = connu.id;
    else {
      const id = `pr-${uid()}`;
      productsStore.set((prev) => [...prev, {
        id, categoryId: g.categorieGamme, name: g.nom, priceXof: g.prixXof, stock: 0,
        order: prev.filter((p) => p.categoryId === g.categorieGamme).reduce((m, p) => Math.max(m, p.order), 0) + 1,
      }]);
      catalogProductId = id;
    }
  }
  produitsStockStore.set((prev) => prev.map((p) => (p.id === ficheId ? {
    ...p,
    ...(fn.categorieId ? { categorieId: fn.categorieId } : {}),
    ...(fn.attributs && Object.keys(fn.attributs).length ? { attributs: { ...(p.attributs ?? {}), ...fn.attributs } } : {}),
    ...(fn.modeleId ? { modeleId: fn.modeleId } : {}),
    ...(catalogProductId ? { catalogProductId } : {}),
  } : p)));
}

/* ═══════════ PAYER ═══════════ */

/** La catégorie de dépense d'un frais, lue sur sa nature. */
export const CATEGORIE_DU_FRAIS: Record<NatureFrais, string> = {
  transport_international: 'Logistique', transport_local: 'Logistique', douane: 'Logistique', taxes: 'Logistique',
  assurance: 'Logistique', frais_bancaires: 'Frais bancaires', transit: 'Logistique', groupage: 'Logistique',
  inspection: 'Logistique', emballage: 'Matières premières', divers: 'Divers',
};

/** La catégorie d'un bon : celle de l'usage qui pèse le plus dans ses lignes. */
export function categorieDuBon(s: ScenarioAchat | undefined, commande: CommandeFournisseur): string {
  if (!s) return USAGES.consommation.categorieDepense;
  const r = calculeScenario(s);
  const parU = new Map<string, number>();
  r.lignes.filter((l) => l.fournisseurId === commande.fournisseurId).forEach((l) => parU.set(l.usage, (parU.get(l.usage) ?? 0) + l.marchandiseXof));
  const tete = [...parU.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] as Usage | undefined;
  return USAGES[tete ?? 'consommation'].categorieDepense;
}

export type Paiement = {
  quoi: string;
  xof: number;
  date: string;
  caisse: string;
  categorie: string;
  porteur?: string;
  avancee?: boolean;
  /** Ce qui est sorti du tiroir quand on a payé dans une autre devise. */
  fx?: { code: string; rate: number; amount: number };
  /** Un frais réglé : sa nature (absent : la marchandise). */
  nature?: NatureFrais;
  /** La photo du reçu, déjà déposée au coffre des pièces. */
  fichier?: PieceJointe;
};

/** UN PAIEMENT EST UNE DÉPENSE (choix « bons ») : liée au bon, dans la
    catégorie de son usage, le jour où l'argent sort. Le tiroir bouge ce
    jour-là, jamais à la simulation. Un compte qui doit être validé soumet. */
export function payerLeBon(commandeId: string, p: Paiement, ctx: { parNom: string; role: string | undefined }): Reponse {
  const c = commandesAchatStore.get().find((x) => x.id === commandeId);
  if (!c) return { ok: false, erreur: 'Bon introuvable.' };
  if (c.statut === 'annulee') return { ok: false, erreur: 'Ce bon est annulé.' };
  if (!(p.xof > 0)) return { ok: false, erreur: 'Il faut un montant.' };
  if (!p.avancee && !p.caisse) return { ok: false, erreur: 'Il faut la caisse d’où sort l’argent.' };
  const f = fournisseursStore.get().find((x) => x.id === c.fournisseurId);
  const depenseId = `exp-bc-${c.id}-${uid()}`;
  const depense: Expense = {
    id: depenseId, branchId: c.branchId,
    label: `${p.quoi} · ${f?.nom ?? 'Fournisseur'} · ${c.numero}`,
    amountXof: Math.round(p.xof), date: p.date, cashbox: p.avancee ? '' : p.caisse,
    category: p.categorie, recurring: null,
    ...(f ? { fournisseurId: f.id } : {}),
    ...(p.porteur?.trim() ? { porteur: p.porteur.trim() } : {}),
    ...(p.avancee ? { avancee: true } : {}),
    ...(p.fx ? { fx: p.fx } : {}),
    ...(p.fichier ? { fichier: p.fichier } : {}),
    ...(!p.avancee && !p.porteur?.trim() ? { laMaisonAPaye: true } : {}),
    ...(doitEtreValidee(ctx.role) ? { validation: soumission(ctx.parNom || 'Sans nom', new Date().toISOString()) } : {}),
  };
  expensesStore.set((prev) => [depense, ...prev]);
  const paiement: PaiementDuBon = { id: `pai-${uid()}`, quoi: p.quoi, xof: Math.round(p.xof), date: p.date, depenseId, ...(p.nature ? { nature: p.nature } : {}) };
  commandesAchatStore.set((prev) => prev.map((x) => (x.id === c.id ? { ...x, paiements: [...(x.paiements ?? []), paiement] } : x)));
  /* UN FRAIS RÉEL PAYÉ : le coût de revient suit, tout de suite. */
  if (p.nature && c.scenarioId) {
    const re = recalculerAuReel(c.scenarioId, new Date().toISOString());
    if (re.ok) return { ok: true, id: depenseId, dit: re.dit };
  }
  return { ok: true, id: depenseId };
}

/* ═══════════ LE COÛT DE REVIENT AU RÉEL ═══════════ */

export type CorrectionAuReel = {
  ligneId: string; produitId: string; libelle: string;
  avantUniteXof: number; apresUniteXof: number;
  fiche?: { avantXof: number; apresXof: number };
  nonAbsorbeXof: number;
};

export type RecalculAuReel = { ok: true; corrections: CorrectionAuReel[]; dit: string } | { ok: false; erreur: string };

/** RECALCULER AU RÉEL : les frais réellement payés sur les bons du scénario
    remplacent leur estimé (`coutAuReel`, la même règle de répartition). Puis,
    ligne de bon par ligne de bon : son coût unitaire devient le réel (une
    réception à venir entrera à ce coût), et ce qui est DÉJÀ reçu corrige le
    prix moyen de la fiche par la différence de valeur (`correctionDuStock`).
    IDEMPOTENT : la valeur entrée de chaque ligne retient ce qui est déjà
    corrigé ; relancé sans paiement neuf, il ne change rien. */
export function recalculerAuReel(scenarioId: string, maintenant: string): RecalculAuReel {
  const s = scenariosAchatStore.get().find((x) => x.id === scenarioId);
  if (!s) return { ok: false, erreur: 'Scénario introuvable.' };
  if (s.statut !== 'approuve') return { ok: false, erreur: 'Seul un scénario approuvé se recalcule au réel.' };
  if (!tablePrete('stock_mouvements')) return { ok: false, erreur: 'Le journal du stock n’est pas encore relu : réessayez dans un instant.' };
  const bons = commandesAchatStore.get().filter((c) => c.scenarioId === s.id);
  const reels: FraisReel[] = bons.flatMap((c) => (c.paiements ?? []).filter((p) => p.nature).map((p) => ({ nature: p.nature as NatureFrais, xof: p.xof, fournisseurId: c.fournisseurId })));
  const r = calculeScenario(s);
  const au = coutAuReel(s, reels, r);
  const utilisees = new Set<string>();
  const corrections: CorrectionAuReel[] = [];
  let nonAbsorbe = 0;
  for (const l of s.lignes) {
    const c = au.lignes.find((x) => x.id === l.id);
    if (!c || c.parUniteReelXof == null || !l.produitId) continue;
    const bon = bons.find((b) => b.fournisseurId === l.fournisseurId);
    if (!bon) continue;
    const bl = lignesAchatStore.get().find((x) => x.commandeId === bon.id && x.produitId === l.produitId && !utilisees.has(x.id));
    if (!bl) continue;
    utilisees.add(bl.id);
    const avant = bl.coutRevientUnitaireXof ?? bl.prixAchatUnitaireXof;
    const fiche = produitsStockStore.get().find((p) => p.id === bl.produitId);
    const corr = correctionDuStock({
      recues: bl.quantiteRecue, valeurEntreeXof: bl.valeurEntreeXof ?? bl.quantiteRecue * avant,
      parUniteReelXof: c.parUniteReelXof, stock: fiche ? stockDe(fiche.id, mouvementsStockStore.get()) : 0, prixAchatXof: fiche?.prixAchatXof ?? 0,
    });
    const apres = c.parUniteReelXof;
    if (apres === avant && !corr.differenceXof) continue;
    lignesAchatStore.set((prev) => prev.map((x) => (x.id === bl.id ? {
      ...x, coutRevientUnitaireXof: apres,
      ...(x.quantiteRecue > 0 ? { valeurEntreeXof: Math.round(x.quantiteRecue * apres * 100) / 100 } : {}),
    } : x)));
    let ficheChange: CorrectionAuReel['fiche'];
    if (fiche && corr.nouveauPrixXof !== fiche.prixAchatXof) {
      produitsStockStore.set((prev) => prev.map((p) => (p.id === fiche.id ? { ...p, prixAchatXof: corr.nouveauPrixXof } : p)));
      ficheChange = { avantXof: fiche.prixAchatXof, apresXof: corr.nouveauPrixXof };
    }
    nonAbsorbe += corr.nonAbsorbeXof;
    corrections.push({ ligneId: l.id, produitId: l.produitId, libelle: l.libelle, avantUniteXof: avant, apresUniteXof: apres, fiche: ficheChange, nonAbsorbeXof: corr.nonAbsorbeXof });
  }
  scenariosAchatStore.set((prev) => prev.map((x) => (x.id === s.id ? {
    ...x, auReel: {
      le: maintenant, reelXof: au.reelXof, nonAbsorbeXof: Math.round((x.auReel?.nonAbsorbeXof ?? 0) + nonAbsorbe),
      lignes: au.lignes.map((y) => ({ ligneId: y.id, parUniteEstimeXof: y.parUniteEstimeXof, parUniteReelXof: y.parUniteReelXof })),
    },
  } : x)));
  const f = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} F`;
  const dit = corrections.length
    ? `Coût de revient au réel : ${corrections.slice(0, 3).map((x) => `${x.libelle.split(' · ').pop()} ${f(x.avantUniteXof)} → ${f(x.apresUniteXof)}`).join(' ; ')}${corrections.length > 3 ? ` et ${corrections.length - 3} autre(s)` : ''}.${nonAbsorbe ? ` ${f(nonAbsorbe)} d’écart sur des unités déjà parties, sans correction.` : ''}`
    : 'Au réel, rien ne change : les frais payés égalent l’estimé.';
  return { ok: true, corrections, dit };
}

/** Ce qui a été payé pour la MARCHANDISE du bon (les frais réglés à part). */
export const payeSurLeBon = (c: CommandeFournisseur): number => (c.paiements ?? []).filter((p) => !p.nature).reduce((t, p) => t + p.xof, 0);

/** L'ESTIMÉ ET LE RÉEL, nature par nature : ce que le scénario figé
    prévoyait, et ce que les bons ont réellement payé. */
export function fraisEstimesEtReels(s: ScenarioAchat, commandes: readonly CommandeFournisseur[]): { nature: NatureFrais; estimeXof: number; reelXof: number }[] {
  const r = calculeScenario(s);
  const reel = new Map<string, number>();
  for (const c of commandes) for (const p of c.paiements ?? []) if (p.nature) reel.set(p.nature, (reel.get(p.nature) ?? 0) + p.xof);
  const natures = new Set<NatureFrais>([...(Object.keys(r.fraisParNature) as NatureFrais[]), ...([...reel.keys()] as NatureFrais[])]);
  return [...natures].map((n) => ({ nature: n, estimeXof: r.fraisParNature[n] ?? 0, reelXof: reel.get(n) ?? 0 }));
}

/** LE PLAN DE COMPARER DEVIENT LE PANIER : chaque besoin prend son offre et
    ses colis ; les frais estimés par la comparaison s'écrivent en lignes de
    frais (repérées `auto-`, remplacées à chaque plan pris), pour que le
    panier dise le même total que la carte choisie. */
export function prendreLePlan(
  s: ScenarioAchat,
  plan: { affectations: { besoin: { produitId: string }; offre: Offre; colis: number }[]; mode?: ModeTransport; transportXof: number },
  fournisseurs: readonly { id: string; origine?: 'locale' | 'internationale'; livraisonXof?: number }[],
  fiches: readonly ProduitStock[],
): ScenarioAchat {
  const four = (id: string) => fournisseurs.find((f) => f.id === id);
  const envoi = (s.envois ?? [])[0]?.id ?? 'env-1';
  let lignes = [...s.lignes];
  for (const a of plan.affectations) {
    const fiche = fiches.find((p) => p.id === a.besoin.produitId);
    if (!fiche) continue;
    const inter = four(a.offre.fournisseurId)?.origine === 'internationale';
    const i = lignes.findIndex((l) => l.produitId === a.besoin.produitId);
    const neuve = ligneDepuisOffre(a.offre, fiche, a.colis, i >= 0 ? lignes[i].usage : usageDeLaFamille(fiche.famille), inter ? envoi : undefined);
    if (i >= 0) lignes[i] = { ...neuve, id: lignes[i].id, prixVenteUnitaireXof: lignes[i].prixVenteUnitaireXof };
    else lignes = [...lignes, neuve];
  }
  const p = s.parametres ?? PARAMETRES_DE_DEPART();
  const inter = [...new Set(lignes.filter((l) => four(l.fournisseurId)?.origine === 'internationale').map((l) => l.fournisseurId))];
  const locaux = [...new Set(lignes.filter((l) => four(l.fournisseurId)?.origine !== 'internationale').map((l) => l.fournisseurId))];
  const frais: ScenarioAchat['frais'] = s.frais.filter((f) => !f.id.startsWith('auto-'));
  const courses = locaux.reduce((t, id) => t + (four(id)?.livraisonXof ?? 0), 0);
  for (const id of locaux) {
    const x = four(id)?.livraisonXof ?? 0;
    if (x > 0) frais.push({ id: `auto-course-${id}`, nature: 'transport_local', libelle: 'Course jusqu’au salon (estimée)', montant: x, devise: 'XOF', portee: { type: 'fournisseur', id }, cle: 'valeur' });
  }
  if (inter.length && plan.mode) {
    const fret = Math.max(0, plan.transportXof - courses);
    frais.push({ id: 'auto-fret', nature: 'transport_international', libelle: `Fret par ${plan.mode.nom.toLowerCase()} (estimé)`, montant: fret, devise: 'XOF', portee: { type: 'envoi', id: envoi }, cle: 'poids' });
    if (p.transitXof > 0) frais.push({ id: 'auto-transit', nature: 'transit', libelle: 'Transitaire (estimé)', montant: p.transitXof, devise: 'XOF', portee: { type: 'envoi', id: envoi }, cle: 'valeur' });
    if (inter.length > 1 && p.groupageParFournisseurXof > 0) frais.push({ id: 'auto-groupage', nature: 'groupage', libelle: 'Groupage (estimé)', montant: p.groupageParFournisseurXof * (inter.length - 1), devise: 'XOF', portee: { type: 'envoi', id: envoi }, cle: 'valeur' });
    if (p.banquePct > 0) frais.push({ id: 'auto-banque', nature: 'frais_bancaires', libelle: `Paiement à l’étranger, ${p.banquePct} % (estimé)`, pourcent: p.banquePct, base: 'marchandise', portee: { type: 'envoi', id: envoi }, cle: 'valeur' });
    if (p.douanePct > 0) frais.push({ id: 'auto-douane', nature: 'douane', libelle: `Droits et taxes, ${p.douanePct} % de la CAF (estimé)`, pourcent: p.douanePct, base: 'caf', portee: { type: 'envoi', id: envoi }, cle: 'valeur' });
  }
  return {
    ...s, lignes, frais,
    envois: inter.length ? [{ id: envoi, nom: (s.envois ?? [])[0]?.nom ?? 'L’envoi international', mode: plan.mode?.nom, delaiJours: plan.mode?.delaiJours }] : (s.envois ?? []),
  };
}

export { echeancesDuBon };

/* ═══════════ RECEVOIR, AVEC LE CONTRÔLE ═══════════ */

/** LA RÉCEPTION CONTRÔLÉE (choix « controle ») : seules les unités conformes
    entrent au stock, par `recevoirLigne` (qui tient le coût moyen) ; les
    défectueuses se comptent sur la ligne, et nourrissent la fiabilité lue du
    fournisseur. Rien ne s'écrit si tout est à zéro. */
export function recevoirAvecControle(ligne: LigneCommande, conformes: number, defectueux: number, date: string): Reponse {
  const ok = Math.max(0, Math.round(conformes)); const ko = Math.max(0, Math.round(defectueux));
  if (!ok && !ko) return { ok: false, erreur: 'Rien de reçu à écrire.' };
  if (ok) {
    const r = recevoirLigne(ligne, ok, date);
    if (!r.ok) return { ok: false, erreur: r.erreur ?? 'La réception a échoué.' };
  }
  if (ko) {
    lignesAchatStore.set((prev) => prev.map((x) => (x.id === ligne.id ? { ...x, defectueux: (x.defectueux ?? 0) + ko } : x)));
  }
  return { ok: true };
}

/** Les lignes reçues d'un fournisseur, toutes commandes confondues. */
export const lignesDuFournisseur = (fournisseurId: string): LigneCommande[] => {
  const ids = new Set(commandesAchatStore.get().filter((c) => c.fournisseurId === fournisseurId).map((c) => c.id));
  return lignesAchatStore.get().filter((l) => ids.has(l.commandeId));
};

export { lignesDe };

/* ═══════════ L'ENVOI ═══════════ */

export function poserEnvoi(branchId: string, scenarioId: string, nom: string, mode?: string): Reponse {
  const id = `env-${uid()}`;
  envoisAchatStore.set((prev) => [...prev, { id, branchId, scenarioId, nom: nom.trim() || 'Envoi', mode, statut: 'prepare', etapes: [] }]);
  return { ok: true, id };
}

export function noterEnvoi(id: string, champs: Partial<Omit<EnvoiAchat, 'id' | 'branchId' | 'scenarioId' | 'etapes'>>, etape?: { date: string; texte: string }): void {
  envoisAchatStore.set((prev) => prev.map((e) => (e.id === id ? {
    ...e, ...champs, etapes: etape && etape.texte.trim() ? [...e.etapes, { date: etape.date, texte: etape.texte.trim() }] : e.etapes,
  } : e)));
}

/* ═══════════ L'ÉQUIPEMENT ═══════════ */

export function poserEquipement(branchId: string, champs: Omit<Equipement, 'id' | 'branchId' | 'entretiens' | 'actif'>): Reponse {
  if (!champs.nom.trim()) return { ok: false, erreur: 'Il manque le nom.' };
  if (!(champs.coutXof > 0)) return { ok: false, erreur: 'Il manque ce qu’il a coûté.' };
  const id = `eqp-${uid()}`;
  equipementsStore.set((prev) => [...prev, { ...champs, nom: champs.nom.trim(), id, branchId, entretiens: [], actif: true }]);
  return { ok: true, id };
}

export function majEquipement(id: string, champs: Partial<Omit<Equipement, 'id' | 'branchId' | 'entretiens'>>): void {
  equipementsStore.set((prev) => prev.map((x) => (x.id === id ? { ...x, ...champs } : x)));
}

export function noterEntretien(id: string, e: { date: string; note: string; coutXof?: number }): void {
  equipementsStore.set((prev) => prev.map((x) => (x.id === id ? { ...x, entretiens: [...x.entretiens, e] } : x)));
}

/* ═══════════ LES ACHATS SIMPLIFIÉS — 1er décembre 2026 ═══════════
   Un achat = un fournisseur : un scénario d'une seule source, puis son bon.
   Les gestes ci-dessous enchaînent ceux qui existent (approuver, envoyer,
   payer, recevoir) : aucun calcul neuf, le coût de revient reste celui de la
   Centrale. La règle de l'écran vit dans `achats-simples-pur.ts`. */

/** UN ACHAT TEL QUE LE TABLEAU DE BORD LE LIT : un brouillon (à commander)
    ou un bon (né d'un achat, d'une saisie par photos ou fait à la main). */
export type AchatVu = {
  cle: string;
  scenarioId?: string;
  commandeId?: string;
  numero?: string;
  fournisseurId?: string;
  nom: string;
  quoi: string;
  date: string;
  totalXof: number;
  payeXof: number;
  resteXof: number;
  etape: EtapeAchat;
  suiviDesPaiements: boolean;
  unites: number;
};

/** La marchandise d'un bon, au prix figé de ses lignes. */
export const marchandiseDuBon = (commandeId: string): number =>
  lignesAchatStore.get().filter((l) => l.commandeId === commandeId).reduce((t, l) => t + l.quantiteCommandee * l.prixAchatUnitaireXof, 0);

/** Le fournisseur d'un achat : le sien, sinon celui de sa première ligne. */
export const fournisseurDeLAchat = (s: ScenarioAchat): string | undefined => s.fournisseurId || s.lignes.find((l) => l.fournisseurId)?.fournisseurId;

const quoiDit = (noms: string[]): string => {
  const n = noms.filter(Boolean);
  if (!n.length) return 'Aucun article encore';
  return n.length <= 2 ? n.join(', ') : `${n.slice(0, 2).join(', ')} et ${n.length - 2} autre${n.length - 2 > 1 ? 's' : ''}`;
};

/** TOUS LES ACHATS DE LA BRANCHE, du plus récent au plus ancien : chaque
    brouillon (même vide : « tout maintenir comme achat »), chaque bon. Un
    scénario abandonné et un bon annulé n'y sont plus. */
export function lesAchats(branchId: string): AchatVu[] {
  const fournisseurs = fournisseursStore.get();
  const nomDe = (id?: string) => (id ? fournisseurs.find((f) => f.id === id)?.nom ?? 'Fournisseur inconnu' : 'Fournisseur à choisir');
  const fiches = produitsStockStore.get();
  const lignes = lignesAchatStore.get();
  const commandes = commandesAchatStore.get().filter((c) => c.branchId === branchId);
  const scenarios = scenariosAchatStore.get().filter((s) => s.branchId === branchId);
  const vus: AchatVu[] = [];
  for (const s of scenarios) {
    if (s.statut !== 'brouillon') continue;
    const r = calculeScenario(s);
    const fid = fournisseurDeLAchat(s);
    vus.push({
      cle: `scn:${s.id}`, scenarioId: s.id, fournisseurId: fid, nom: nomDe(fid),
      quoi: s.lignes.length ? quoiDit(s.lignes.map((l) => l.libelle)) : `${s.nom} · aucun article encore`,
      date: s.creeLe.slice(0, 10), totalXof: Math.round(r.totalXof), payeXof: 0, resteXof: Math.round(r.totalXof),
      etape: 'a_commander', suiviDesPaiements: false, unites: r.lignes.reduce((t, l) => t + (l.unites || 0), 0),
    });
  }
  for (const c of commandes) {
    if (c.statut === 'annulee') continue;
    const siennes = lignes.filter((l) => l.commandeId === c.id);
    const m = siennes.reduce((t, l) => t + l.quantiteCommandee * l.prixAchatUnitaireXof, 0);
    const s = c.scenarioId ? scenarios.find((x) => x.id === c.scenarioId) : undefined;
    const bonsDuScenario = s ? commandes.filter((x) => x.scenarioId === s.id) : [];
    const frais = s && bonsDuScenario.length === 1 ? fraisEstimesEtReels(s, bonsDuScenario) : [];
    const suivi = !!c.scenarioId;
    const reste = suivi ? resteAPayer({ marchandiseXof: m, payeMarchandiseXof: payeSurLeBon(c), frais }) : 0;
    const paye = suivi ? (c.paiements ?? []).reduce((t, p) => t + p.xof, 0) : (c.depenseId || c.saisieId ? m : 0);
    vus.push({
      cle: `bc:${c.id}`, commandeId: c.id, scenarioId: c.scenarioId, numero: c.numero, fournisseurId: c.fournisseurId, nom: nomDe(c.fournisseurId),
      quoi: quoiDit(siennes.map((l) => fiches.find((p) => p.id === l.produitId)?.nom ?? '')),
      date: c.dateCommande, totalXof: Math.round(m + frais.reduce((t, x) => t + Math.max(x.estimeXof, x.reelXof), 0)), payeXof: Math.round(paye), resteXof: reste,
      etape: etapeDeLAchat({ statut: c.statut, resteXof: reste, suiviDesPaiements: suivi }),
      suiviDesPaiements: suivi, unites: siennes.reduce((t, l) => t + Math.max(0, l.quantiteCommandee - l.quantiteRecue), 0),
    });
  }
  return vus.sort((a, b) => b.date.localeCompare(a.date));
}

/** COMMANDER (« Commander » remplace « approuver ») : le oui, le bon, et le
    bon part chez le fournisseur. Réservé à la direction par l'écran. */
export function commanderLAchat(scenarioId: string, ctx: { parNom: string; date: string; maintenant: string }):
  { ok: true; numeros: string[]; commandeIds: string[] } | { ok: false; erreur: string } {
  const s = scenariosAchatStore.get().find((x) => x.id === scenarioId);
  if (!s) return { ok: false, erreur: 'Achat introuvable.' };
  if (!s.lignes.some((l) => l.colis > 0)) return { ok: false, erreur: 'Il manque au moins un article.' };
  const a = approuverScenario(scenarioId, ctx);
  if (!a.ok) return a;
  const bons = commandesAchatStore.get().filter((c) => c.scenarioId === scenarioId);
  for (const b of bons) {
    const e = envoyerCommande(b);
    if (!e.ok) return { ok: false, erreur: e.erreur ?? 'Le bon n’a pas pu partir.' };
  }
  return { ok: true, numeros: a.numeros, commandeIds: bons.map((b) => b.id) };
}

const FRAIS_DITS: Partial<Record<NatureFrais, string>> = {
  transport_international: 'Transport', transport_local: 'Transport', douane: 'Douane', transit: 'Transitaire', divers: 'Frais',
};

/** PAYÉ ET EMPORTÉ : l'achat du marché, fini en un geste. Le bon naît et
    part, la marchandise et chaque frais prévu se paient (des dépenses liées
    au bon, la photo du reçu sur la première), puis tout est reçu : le stock
    monte au coût de revient. Un compte qui doit être validé soumet ses
    dépenses, comme partout. */
export function acheterEtEmporter(
  scenarioId: string,
  p: { caisse: string; date: string; fichier?: PieceJointe },
  ctx: { parNom: string; role: string | undefined; maintenant: string },
): { ok: true; numeros: string[]; dit: string } | { ok: false; erreur: string } {
  if (!p.caisse) return { ok: false, erreur: 'Il faut la caisse d’où sort l’argent.' };
  const c = commanderLAchat(scenarioId, { parNom: ctx.parNom, date: p.date, maintenant: ctx.maintenant });
  if (!c.ok) return c;
  const s = scenariosAchatStore.get().find((x) => x.id === scenarioId)!;
  const bons = () => commandesAchatStore.get().filter((x) => x.scenarioId === scenarioId);
  let premier = true;
  for (const b of bons()) {
    const m = Math.round(marchandiseDuBon(b.id));
    if (m > 0) {
      const r = payerLeBon(b.id, { quoi: 'Payé et emporté', xof: m, date: p.date, caisse: p.caisse, categorie: categorieDuBon(s, b), ...(premier && p.fichier ? { fichier: p.fichier } : {}) }, ctx);
      if (!r.ok) return { ok: false, erreur: r.erreur };
      premier = false;
    }
  }
  if (bons().length === 1) {
    for (const f of fraisEstimesEtReels(s, bons())) {
      if (f.estimeXof <= 0) continue;
      const r = payerLeBon(bons()[0].id, { quoi: FRAIS_DITS[f.nature] ?? 'Frais', xof: Math.round(f.estimeXof), date: p.date, caisse: p.caisse, categorie: CATEGORIE_DU_FRAIS[f.nature], nature: f.nature }, ctx);
      if (!r.ok) return { ok: false, erreur: r.erreur };
    }
  }
  for (const b of bons()) {
    for (const l of lignesAchatStore.get().filter((x) => x.commandeId === b.id)) {
      const reste = l.quantiteCommandee - l.quantiteRecue;
      if (reste <= 0) continue;
      const r = recevoirAvecControle(l, reste, 0, p.date);
      if (!r.ok) return { ok: false, erreur: r.erreur };
    }
  }
  return { ok: true, numeros: c.numeros, dit: `Enregistré : ${c.numeros.join(', ')} payé et reçu, le stock est monté.` };
}
