/* ══ LA CENTRALE D'ACHAT — 29 novembre 2026 ═════════════════════════════
   « Refaire le module Achat en un système d'achat universel : tous les
   produits, tous les fournisseurs, les frais jusqu'au salon, et la meilleure
   façon d'acheter avant de payer » (Yéman, cahier en neuf points).

   CE MODULE EST LE CALCUL, ET RIEN D'AUTRE. Il ne lit aucun magasin, n'écrit
   rien, ne connaît ni l'écran ni la base : il reçoit des fiches, des offres,
   des frais et des taux, et il rend des nombres avec leurs raisons. L'écran
   montre, `stock.ts` écrit. MODULE PUR, éprouvé par `verifie-la-centrale`.

   ── CE QUI NE CHANGE PAS ──────────────────────────────────────────────
   Le stock ne se stocke pas (shared/stock.ts) : une simulation n'écrit
   aucun mouvement. Seule la réception d'un bon approuvé fait monter la
   réserve, par la porte qui existe (`recevoirLigne`). Les montants de la
   Maison sont en XOF ; une offre peut vivre dans sa devise (dollar,
   yuan…), et c'est le TAUX FIGÉ DU SCÉNARIO qui la convertit. Un taux
   absent est une erreur dite, jamais un 1 silencieux.

   ── CE QUI EST NEUF ───────────────────────────────────────────────────
   ① Les unités et les emballages : un fournisseur vend des cartons de douze
     flacons d'un litre, la Maison compte des millilitres. La chaîne
     d'emballage fait la conversion, et l'écrit.
   ② Le coût de revient : transport, douane, transit, banque… se répartissent
     sur les lignes à la valeur, au poids, au volume, à la quantité ou à la
     main, au franc près (la somme des parts rend le frais exact).
   ③ La comparaison : pour un besoin, chaque offre est ramenée au même juge,
     le prix de l'unité ARRIVÉE AU SALON, et pas le prix affiché.
   ④ Les stratégies : le moins cher, un seul fournisseur, tout en local,
     l'import groupé, le plus rapide, l'équilibré. Chacune dit ce qu'elle
     coûte, ce qu'elle économise face au prix habituel, et ses risques.

   ── RIEN N'EST INVENTÉ ────────────────────────────────────────────────
   Un poids manquant ne devient pas zéro : la répartition au poids refuse,
   et le dit. Un devis périmé reste comparé, mais porte son risque. Un champ
   lu dans un catalogue porte sa source ; un champ que le document ne dit
   pas reste vide. */

/* ═══════════════════ ① LES UNITÉS ═══════════════════ */

export type Dimension = 'compte' | 'masse' | 'volume' | 'longueur';

/** Les mesures se convertissent entre elles dans leur dimension ; les unités
    de compte (pièce, paquet, carton…) ne se convertissent JAMAIS seules : il
    faut une chaîne d'emballage qui dise ce qu'un carton contient. */
export const MESURES: Record<string, { dimension: Exclude<Dimension, 'compte'>; facteur: number }> = {
  mg: { dimension: 'masse', facteur: 0.001 },
  g: { dimension: 'masse', facteur: 1 },
  kg: { dimension: 'masse', facteur: 1000 },
  ml: { dimension: 'volume', facteur: 1 },
  cl: { dimension: 'volume', facteur: 10 },
  l: { dimension: 'volume', facteur: 1000 },
  mm: { dimension: 'longueur', facteur: 0.1 },
  cm: { dimension: 'longueur', facteur: 1 },
  m: { dimension: 'longueur', facteur: 100 },
};

/** Les unités de compte que la Maison nomme d'avance. La liste n'est pas une
    barrière : toute unité tapée (« plaquette », « bobine ») vaut une unité de
    compte, et se convertit par sa chaîne comme les autres. */
export const UNITES_DE_COMPTE = [
  'pièce', 'brin', 'mèche', 'paquet', 'botte', 'carton', 'boîte', 'flacon', 'bouteille',
  'pot', 'tube', 'sachet', 'sac', 'rouleau', 'lot', 'set', 'paire', 'douzaine', 'palette',
] as const;

/** « L », « Litre », « litres » → « l » ; « Pièces » → « pièce ». */
export const uniteNormale = (u: string): string => {
  const s = String(u ?? '').trim().toLowerCase();
  const alias: Record<string, string> = {
    litre: 'l', litres: 'l', lt: 'l', millilitre: 'ml', millilitres: 'ml', centilitre: 'cl',
    gramme: 'g', grammes: 'g', gr: 'g', kilo: 'kg', kilos: 'kg', kilogramme: 'kg', kilogrammes: 'kg',
    metre: 'm', mètre: 'm', mètres: 'm', metres: 'm', centimetre: 'cm', centimètre: 'cm', centimètres: 'cm',
    pieces: 'pièce', pièces: 'pièce', piece: 'pièce', pcs: 'pièce', pc: 'pièce', unité: 'pièce', unites: 'pièce', unités: 'pièce',
    brins: 'brin', mèches: 'mèche', meches: 'mèche', paquets: 'paquet', bottes: 'botte', cartons: 'carton',
    boites: 'boîte', boîtes: 'boîte', boite: 'boîte', flacons: 'flacon', bouteilles: 'bouteille', pots: 'pot',
    tubes: 'tube', sachets: 'sachet', sacs: 'sac', rouleaux: 'rouleau', lots: 'lot', sets: 'set', paires: 'paire',
    douzaines: 'douzaine', palettes: 'palette',
  };
  return alias[s] ?? s;
};

export const dimensionDe = (u: string): Dimension => MESURES[uniteNormale(u)]?.dimension ?? 'compte';

/** « 40 paquets », « 6 000 ml », « 1 pièce » : une mesure ne prend pas de s,
    un mot de compte le prend au-delà de un (sauf s'il finit déjà par s, x, z). */
export function unitesDites(n: number, u: string): string {
  const v = uniteNormale(u);
  const chiffre = (Math.round(n * 1000) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  if (MESURES[v] || Math.abs(n) < 2 || /[sxz]$/.test(v)) return `${chiffre} ${v}`;
  const pluriels: Record<string, string> = { rouleau: 'rouleaux' };
  return `${chiffre} ${pluriels[v] ?? `${v}s`}`;
}

/** Combien d'`vers` dans une `de` — null si les deux ne se convertissent pas
    (deux unités de compte différentes, ou deux dimensions). */
export function facteurEntre(de: string, vers: string): number | null {
  const a = uniteNormale(de); const b = uniteNormale(vers);
  if (a === b) return 1;
  const ma = MESURES[a]; const mb = MESURES[b];
  if (!ma || !mb || ma.dimension !== mb.dimension) return null;
  return ma.facteur / mb.facteur;
}

/* ═══════════════════ L'EMBALLAGE ═══════════════════ */

/** « 1 <parent> contient `quantite` <unite> ». */
export type Contenance = { quantite: number; unite: string };

/** Ce que l'on COMMANDE (`unite`, le colis : un carton) et ce qu'il contient,
    du plus grand au plus petit : un carton = 12 flacons, un flacon = 1 l. */
export type Emballage = { unite: string; contient: Contenance[] };

export type Conversion = { ok: true; unites: number; chemin: string } | { ok: false; raison: string };

const nombre = (x: number): string => {
  const r = Math.round(x * 1000) / 1000;
  return r.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
};

/** COMBIEN D'UNITÉS DE STOCK DANS UN COLIS. La chaîne se lit jusqu'au bout et
    doit finir dans l'unité de la fiche (ou une mesure de même dimension).
    Rend aussi le chemin écrit, pour que l'écran montre le calcul. */
export function unitesParColis(emb: Emballage, uniteStock: string): Conversion {
  if (!emb || !String(emb.unite ?? '').trim()) return { ok: false, raison: 'Le colis n’a pas d’unité.' };
  const cible = uniteNormale(uniteStock);
  if (!cible) return { ok: false, raison: 'La fiche n’a pas d’unité de stock.' };
  let q = 1;
  let u = uniteNormale(emb.unite);
  const morceaux: string[] = [`1 ${u}`];
  for (const niveau of emb.contient ?? []) {
    const n = Number(niveau?.quantite);
    if (!Number.isFinite(n) || n <= 0) return { ok: false, raison: `Ce que contient un ${u} n’est pas un nombre.` };
    q *= n;
    u = uniteNormale(niveau.unite);
    if (!u) return { ok: false, raison: 'Un niveau de l’emballage n’a pas d’unité.' };
    morceaux.push(`${nombre(q)} ${u}`);
  }
  const f = facteurEntre(u, cible);
  if (f === null) {
    return {
      ok: false,
      raison: dimensionDe(u) === 'compte'
        ? `La chaîne s’arrête en « ${u} », la fiche se compte en « ${cible} » : il manque ce que contient un ${u}.`
        : `« ${u} » et « ${cible} » ne se mesurent pas pareil : un poids ne devient pas un volume.`,
    };
  }
  const unites = Math.round(q * f * 1000) / 1000;
  if (f !== 1) morceaux.push(`${nombre(unites)} ${cible}`);
  return { ok: true, unites, chemin: morceaux.join(' = ') };
}

/* ═══════════════════ LES DEVISES DU SCÉNARIO ═══════════════════ */

/** 1 unité de devise = N XOF, FIGÉ dans le scénario le jour où on le pose. */
export type Taux = Record<string, number>;

export type EnXof = { ok: true; xof: number } | { ok: false; raison: string };

export function enXof(montant: number, devise: string, taux: Taux): EnXof {
  const d = String(devise || 'XOF').toUpperCase();
  if (!Number.isFinite(montant)) return { ok: false, raison: 'Ce montant n’est pas un nombre.' };
  if (d === 'XOF') return { ok: true, xof: montant };
  const t = taux[d];
  if (!Number.isFinite(t) || !(t > 0)) return { ok: false, raison: `Il manque le taux du ${d} pour ce scénario.` };
  return { ok: true, xof: montant * t };
}

/* ═══════════════════ LES OFFRES DES FOURNISSEURS ═══════════════════ */

export type Palier = { aPartirDe: number; prixColis: number };

export type Origine = 'locale' | 'internationale';

/** UNE OFFRE = un fournisseur, un produit, un emballage, un prix. Plusieurs
    offres pour le même produit : c'est ce qui rend la comparaison possible.
    Une offre ne se réécrit pas quand le prix bouge : une offre neuve la
    remplace (`remplace`), et l'histoire des prix reste lisible. */
export type Offre = {
  id: string;
  produitId: string;
  fournisseurId: string;
  /** Sa référence à lui, telle qu'elle figure sur son catalogue. */
  reference?: string;
  emballage: Emballage;
  prixColis: number;
  devise: string;
  /** Le minimum de commande, EN COLIS. */
  moq?: number;
  /** Se commande par multiples de… (en colis). */
  multiple?: number;
  /** Les prix dégressifs : à partir de N colis, tel prix du colis. */
  paliers?: Palier[];
  delaiJours?: number;
  poidsColisKg?: number;
  volumeColisM3?: number;
  /** De 1 à 5 : l'échantillon, le contrôle à la réception. Absent = pas jugé. */
  qualite?: number;
  dateDevis: string;
  valableJusquAu?: string;
  remplace?: string;
  /** Le document du catalogue d'où elle vient. */
  sourceId?: string;
};

export type FournisseurCentrale = {
  id: string;
  nom: string;
  origine: Origine;
  pays?: string;
  /** De 0 à 1, lue sur l'histoire (livré à temps, conforme). Absent = inconnu. */
  fiabilite?: number;
  /** Part payée à la commande, en % (Alibaba : souvent 30). Absent = 100. */
  acomptePct?: number;
  /** Ce que coûte une course jusqu'au salon (fournisseur local), en XOF. */
  livraisonXof?: number;
};

/** Le prix du colis pour une quantité commandée : le meilleur palier atteint. */
export function prixColisPour(o: Pick<Offre, 'prixColis' | 'paliers'>, colis: number): number {
  let prix = o.prixColis;
  let seuil = -Infinity;
  for (const p of o.paliers ?? []) {
    if (colis >= p.aPartirDe && p.aPartirDe > seuil && Number.isFinite(p.prixColis) && p.prixColis > 0) {
      prix = p.prixColis; seuil = p.aPartirDe;
    }
  }
  return prix;
}

/** Combien de colis pour couvrir `unites` : l'arrondi au colis, puis le
    minimum de commande, puis le multiple. */
export function colisPourBesoin(o: Pick<Offre, 'moq' | 'multiple'>, unites: number, parColis: number): number {
  if (!(parColis > 0) || !(unites > 0)) return 0;
  let c = Math.ceil(unites / parColis - 1e-9);
  if (o.moq && c < o.moq) c = o.moq;
  if (o.multiple && o.multiple > 1) c = Math.ceil(c / o.multiple) * o.multiple;
  return c;
}

export const devisPerime = (o: Pick<Offre, 'valableJusquAu'>, jour: string): boolean =>
  !!o.valableJusquAu && o.valableJusquAu < jour;

/* ═══════════════════ ② LE SCÉNARIO ET SON COÛT DE REVIENT ═══════════════════ */

/** POUR QUOI L'ON ACHÈTE — ce qui décide où l'achat se range ensuite :
    la revente porte un prix de vente et une marge ; la consommation nourrit
    le coût des prestations ; l'investissement devient un équipement suivi
    (garantie, entretien) ; le marketing et l'usage pro sont des charges. */
export type Usage = 'revente' | 'consommation' | 'usage_pro' | 'investissement' | 'marketing';

export const USAGES: Record<Usage, { nom: string; dit: string; categorieDepense: string }> = {
  revente: { nom: 'Revente', dit: 'Vendu tel quel : un prix de vente, une marge.', categorieDepense: 'Matières premières' },
  consommation: { nom: 'Consommation', dit: 'Utilisé pendant les soins : il entre dans le coût des prestations.', categorieDepense: 'Matières premières' },
  usage_pro: { nom: 'Usage professionnel', dit: 'Le petit matériel du salon, qui s’use.', categorieDepense: 'Équipement' },
  investissement: { nom: 'Investissement', dit: 'Un équipement qui dure : garantie, entretien, amortissement.', categorieDepense: 'Équipement' },
  marketing: { nom: 'Marketing', dit: 'Ce qui fait connaître la Maison : cartes, goodies, présentoirs.', categorieDepense: 'Marketing' },
};

export type LigneAchat = {
  id: string;
  /** La fiche du stock ; absente pour un article libre, créé à l'approbation. */
  produitId?: string;
  libelle: string;
  uniteStock: string;
  fournisseurId: string;
  offreId?: string;
  emballage: Emballage;
  colis: number;
  /** Le prix NÉGOCIÉ du colis, dans la devise de la ligne. */
  prixColis: number;
  devise: string;
  remisePct?: number;
  /** Une remise en montant, dans la devise de la ligne, sur toute la ligne. */
  remiseMontant?: number;
  usage: Usage;
  /** L'envoi groupé qui la transporte. */
  envoiId?: string;
  poidsColisKg?: number;
  volumeColisM3?: number;
  /** REVENTE : le prix de vente d'une unité de stock (lu sur la Gamme). */
  prixVenteUnitaireXof?: number;
  /** UN ARTICLE NOUVEAU, DIT COMME IL FAUT (1er décembre 2026, les achats
      simplifiés) : ce que sa fiche portera quand elle naîtra à la commande.
      Une case de la grille des mèches y met sa famille, sa catégorie, sa
      longueur et son épaisseur, le modèle qui réunit les cases, et le prix de
      vente que la Gamme affichera. Absent : la fiche naît de l'usage, nue. */
  ficheNeuve?: FicheNeuve;
};

export type FicheNeuve = {
  famille?: 'revente' | 'consommable' | 'meches' | 'jetable' | 'equipement' | 'fourniture';
  categorieId?: string;
  attributs?: Record<string, string | number | boolean>;
  modeleId?: string;
  /** REVENTE : le produit de la Gamme qui porte le prix de vente. Plusieurs
      cases au même prix partagent le même produit (le stock s'y additionne). */
  gamme?: { nom: string; prixXof: number; categorieGamme: string };
};

export type NatureFrais =
  | 'transport_international' | 'transport_local' | 'douane' | 'taxes' | 'assurance'
  | 'frais_bancaires' | 'transit' | 'groupage' | 'inspection' | 'emballage' | 'divers';

export const NATURES_FRAIS: Record<NatureFrais, string> = {
  transport_international: 'Transport international',
  transport_local: 'Transport local',
  douane: 'Douane',
  taxes: 'Taxes',
  assurance: 'Assurance',
  frais_bancaires: 'Frais bancaires',
  transit: 'Transit',
  groupage: 'Groupage',
  inspection: 'Inspection',
  emballage: 'Emballage',
  divers: 'Divers',
};

/** Les frais qui entrent dans la valeur en douane (CAF : coût, assurance, fret). */
const DANS_LA_CAF: ReadonlySet<NatureFrais> = new Set(['transport_international', 'assurance']);

export type Cle = 'valeur' | 'poids' | 'volume' | 'quantite' | 'manuel';

export const CLES: Record<Cle, string> = {
  valeur: 'à la valeur', poids: 'au poids', volume: 'au volume', quantite: 'à la quantité', manuel: 'à la main',
};

export type Portee =
  | { type: 'tout' }
  | { type: 'fournisseur'; id: string }
  | { type: 'envoi'; id: string }
  | { type: 'lignes'; ids: string[] };

export type Frais = {
  id: string;
  nature: NatureFrais;
  libelle: string;
  /** Un montant fixe, dans sa devise… */
  montant?: number;
  devise?: string;
  /** … OU un pourcentage d'une base, ligne par ligne (la douane : 20 % de la CAF). */
  pourcent?: number;
  base?: 'marchandise' | 'caf';
  portee: Portee;
  cle: Cle;
  /** À la main : le poids de chaque ligne dans le partage (des parts, pas des francs). */
  parts?: Record<string, number>;
};

export type Envoi = { id: string; nom: string; mode?: string; delaiJours?: number };

export type Scenario = {
  id: string;
  nom: string;
  lignes: LigneAchat[];
  frais: Frais[];
  taux: Taux;
  envois?: Envoi[];
};

/** LE PARTAGE AU FRANC PRÈS — la méthode du plus fort reste. 1 000 F sur trois
    parts égales : 334 + 333 + 333, jamais 333 × 3 = 999. Les poids nuls ne
    reçoivent rien ; si tous sont nuls, rien ne se partage (null). */
export function partageAuFranc(totalXof: number, poids: number[]): number[] | null {
  const total = Math.round(totalXof);
  const somme = poids.reduce((s, p) => s + (p > 0 ? p : 0), 0);
  if (!(somme > 0)) return null;
  const exacts = poids.map((p) => (p > 0 ? (total * p) / somme : 0));
  const parts = exacts.map((x) => Math.floor(x));
  let reste = total - parts.reduce((s, x) => s + x, 0);
  const ordre = exacts
    .map((x, i) => ({ i, frac: x - Math.floor(x), p: poids[i] }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.frac - a.frac || b.p - a.p || a.i - b.i);
  for (let k = 0; reste > 0 && ordre.length; k = (k + 1) % ordre.length) { parts[ordre[k].i] += 1; reste -= 1; }
  /* Un total négatif (un avoir, une remise globale) se partage de même, en
     sens inverse : le plus fort reste reprend un franc au lieu d'en donner. */
  for (let k = 0; reste < 0 && ordre.length; k = (k + 1) % ordre.length) { parts[ordre[k].i] -= 1; reste += 1; }
  return parts;
}

export type LigneCalculee = {
  id: string;
  libelle: string;
  usage: Usage;
  fournisseurId: string;
  unitesParColis: number | null;
  chemin: string;
  unites: number;
  marchandiseXof: number;
  remiseXof: number;
  frais: Partial<Record<NatureFrais, number>>;
  fraisXof: number;
  totalXof: number;
  parColisXof: number | null;
  parUniteXof: number | null;
  prixVenteUnitaireXof?: number;
  margeUnitaireXof?: number;
  margePct?: number;
  poidsKg: number | null;
  volumeM3: number | null;
};

export type Alerte = { niveau: 'erreur' | 'attention'; ligneId?: string; fraisId?: string; texte: string };

export type ResultatScenario = {
  lignes: LigneCalculee[];
  marchandiseXof: number;
  fraisXof: number;
  totalXof: number;
  fraisParNature: Partial<Record<NatureFrais, number>>;
  parFournisseur: Record<string, number>;
  parUsage: Partial<Record<Usage, number>>;
  /** La part du total payée dans une autre devise que le franc : l'exposition au change. */
  enDeviseXof: number;
  /** Ce que la revente rapporterait, toutes lignes revente vendues. */
  margeReventeXof: number;
  /** Les frais qu'aucune ligne n'a pu porter — dits, jamais effacés. */
  nonRepartiXof: number;
  alertes: Alerte[];
};

const portePeut = (p: Portee, l: LigneAchat): boolean => {
  if (p.type === 'tout') return true;
  if (p.type === 'fournisseur') return l.fournisseurId === p.id;
  if (p.type === 'envoi') return l.envoiId === p.id;
  return p.ids.includes(l.id);
};

/** LE COÛT DE REVIENT D'UN SCÉNARIO, ligne par ligne, unité par unité. */
export function calculeScenario(s: Scenario): ResultatScenario {
  const alertes: Alerte[] = [];
  const lignes: LigneCalculee[] = s.lignes.map((l) => {
    const conv = unitesParColis(l.emballage, l.uniteStock);
    if (!conv.ok) alertes.push({ niveau: 'erreur', ligneId: l.id, texte: `${l.libelle} : ${conv.raison}` });
    const colis = Number.isFinite(l.colis) && l.colis > 0 ? l.colis : 0;
    if (!colis) alertes.push({ niveau: 'attention', ligneId: l.id, texte: `${l.libelle} : aucune quantité.` });
    const brut = colis * (Number.isFinite(l.prixColis) ? l.prixColis : 0);
    const remise = Math.min(brut, brut * ((l.remisePct ?? 0) / 100) + (l.remiseMontant ?? 0));
    const net = brut - remise;
    const x = enXof(net, l.devise, s.taux);
    const xr = enXof(remise, l.devise, s.taux);
    if (!x.ok) alertes.push({ niveau: 'erreur', ligneId: l.id, texte: `${l.libelle} : ${x.raison}` });
    const unites = conv.ok ? Math.round(conv.unites * colis * 1000) / 1000 : 0;
    return {
      id: l.id, libelle: l.libelle, usage: l.usage, fournisseurId: l.fournisseurId,
      unitesParColis: conv.ok ? conv.unites : null,
      chemin: conv.ok ? conv.chemin : '',
      unites,
      marchandiseXof: x.ok ? Math.round(x.xof) : 0,
      remiseXof: xr.ok ? Math.round(xr.xof) : 0,
      frais: {}, fraisXof: 0, totalXof: 0, parColisXof: null, parUniteXof: null,
      prixVenteUnitaireXof: l.prixVenteUnitaireXof,
      poidsKg: l.poidsColisKg != null && l.poidsColisKg >= 0 ? l.poidsColisKg * colis : null,
      volumeM3: l.volumeColisM3 != null && l.volumeColisM3 >= 0 ? l.volumeColisM3 * colis : null,
    };
  });
  const parId = new Map(lignes.map((l) => [l.id, l]));
  let nonReparti = 0;

  /* Les frais en montant d'abord (le transport, l'assurance), puis les frais en
     pourcentage : la douane se calcule sur la CAF, qui comprend le fret. */
  const ordre = [...s.frais].sort((a, b) => Number(a.pourcent != null) - Number(b.pourcent != null));
  for (const f of ordre) {
    const visees = s.lignes.filter((l) => portePeut(f.portee, l)).map((l) => parId.get(l.id)!);
    if (!visees.length) {
      alertes.push({ niveau: 'attention', fraisId: f.id, texte: `${f.libelle} : aucune ligne ne correspond à sa portée.` });
      continue;
    }
    const ajoute = (l: LigneCalculee, xof: number) => {
      l.frais[f.nature] = (l.frais[f.nature] ?? 0) + xof;
      l.fraisXof += xof;
    };
    if (f.pourcent != null) {
      if (!(f.pourcent >= 0)) { alertes.push({ niveau: 'erreur', fraisId: f.id, texte: `${f.libelle} : le pourcentage n’est pas lisible.` }); continue; }
      for (const l of visees) {
        const caf = l.marchandiseXof + [...DANS_LA_CAF].reduce((t, n) => t + (l.frais[n] ?? 0), 0);
        ajoute(l, Math.round(((f.base === 'caf' ? caf : l.marchandiseXof) * f.pourcent) / 100));
      }
      continue;
    }
    const x = enXof(f.montant ?? 0, f.devise ?? 'XOF', s.taux);
    if (!x.ok) { alertes.push({ niveau: 'erreur', fraisId: f.id, texte: `${f.libelle} : ${x.raison}` }); continue; }
    let poids: number[];
    if (f.cle === 'valeur') poids = visees.map((l) => l.marchandiseXof);
    else if (f.cle === 'quantite') poids = visees.map((l) => l.unites);
    else if (f.cle === 'poids' || f.cle === 'volume') {
      const champ = f.cle === 'poids' ? 'poidsKg' : 'volumeM3';
      const sans = visees.filter((l) => l[champ] == null);
      if (sans.length) {
        alertes.push({
          niveau: 'erreur', fraisId: f.id,
          texte: `${f.libelle} : répartir ${CLES[f.cle]} demande ${f.cle === 'poids' ? 'le poids' : 'le volume'} de chaque ligne ; il manque pour ${sans.map((l) => l.libelle).join(', ')}.`,
        });
        nonReparti += Math.round(x.xof);
        continue;
      }
      poids = visees.map((l) => l[champ] as number);
    } else poids = visees.map((l) => f.parts?.[l.id] ?? 0);
    const parts = partageAuFranc(x.xof, poids);
    if (!parts) {
      alertes.push({ niveau: 'erreur', fraisId: f.id, texte: `${f.libelle} : rien sur quoi le répartir ${CLES[f.cle]}.` });
      nonReparti += Math.round(x.xof);
      continue;
    }
    visees.forEach((l, i) => ajoute(l, parts[i]));
  }

  const parFournisseur: Record<string, number> = {};
  const parUsage: Partial<Record<Usage, number>> = {};
  const fraisParNature: Partial<Record<NatureFrais, number>> = {};
  let enDevise = 0;
  let margeRevente = 0;
  for (const l of lignes) {
    l.totalXof = l.marchandiseXof + l.fraisXof;
    const src = s.lignes.find((x) => x.id === l.id)!;
    l.parColisXof = src.colis > 0 ? l.totalXof / src.colis : null;
    l.parUniteXof = l.unites > 0 ? l.totalXof / l.unites : null;
    if (l.prixVenteUnitaireXof && l.parUniteXof != null) {
      l.margeUnitaireXof = l.prixVenteUnitaireXof - l.parUniteXof;
      l.margePct = Math.round((l.margeUnitaireXof / l.prixVenteUnitaireXof) * 100);
      if (l.usage === 'revente') margeRevente += l.margeUnitaireXof * l.unites;
    } else if (l.usage === 'revente') {
      alertes.push({ niveau: 'attention', ligneId: l.id, texte: `${l.libelle} : pour la revente, sans prix de vente, pas de marge.` });
    }
    parFournisseur[l.fournisseurId] = (parFournisseur[l.fournisseurId] ?? 0) + l.totalXof;
    parUsage[l.usage] = (parUsage[l.usage] ?? 0) + l.totalXof;
    for (const [n, v] of Object.entries(l.frais) as [NatureFrais, number][]) fraisParNature[n] = (fraisParNature[n] ?? 0) + v;
    if (String(src.devise || 'XOF').toUpperCase() !== 'XOF') enDevise += l.marchandiseXof;
  }
  const marchandise = lignes.reduce((t, l) => t + l.marchandiseXof, 0);
  const frais = lignes.reduce((t, l) => t + l.fraisXof, 0);
  return {
    lignes, marchandiseXof: marchandise, fraisXof: frais, totalXof: marchandise + frais,
    fraisParNature, parFournisseur, parUsage, enDeviseXof: enDevise,
    margeReventeXof: Math.round(margeRevente), nonRepartiXof: nonReparti, alertes,
  };
}

/* ═══════════════════ ③ ④ COMPARER ET CHOISIR ═══════════════════ */

/** Ce qu'il faut acheter, en unités de stock. */
export type Besoin = {
  produitId: string;
  libelle: string;
  uniteStock: string;
  unites: number;
  usage: Usage;
  prixVenteUnitaireXof?: number;
  /** Ce que la Maison paie d'habitude pour UNE unité arrivée — la base des économies. */
  prixHabituelXof?: number;
  /** Les jours de réserve qui restent : au-delà, la rupture menace. */
  couvertureJours?: number;
};

/** Une façon de faire venir l'international : l'avion, le bateau, la route. */
export type ModeTransport = {
  id: string;
  nom: string;
  fixeXof: number;
  parKgXof: number;
  parM3Xof?: number;
  delaiJours: number;
};

export type ContexteChoix = {
  jour: string;
  taux: Taux;
  fournisseurs: FournisseurCentrale[];
  modes: ModeTransport[];
  /** Les droits et taxes à l'entrée, en % de la CAF (le Bénin : à confirmer par le transitaire). */
  douanePct: number;
  /** Le transitaire, par envoi international. */
  transitXof: number;
  /** Le groupage : ce que coûte UN fournisseur de plus dans un même envoi. */
  groupageParFournisseurXof: number;
  /** Les frais bancaires d'un virement international, en % du payé. */
  banquePct: number;
  /** L'argent dont la Maison dispose pour cet achat — absent : non jugé. */
  tresorerieXof?: number;
};

export type Affectation = { besoin: Besoin; offre: Offre; colis: number; unites: number; parColis: number };

export type Strategie = {
  cle: 'moins_cher' | 'un_fournisseur' | 'local' | 'import_groupe' | 'plus_rapide' | 'equilibre';
  nom: string;
  affectations: Affectation[];
  /** Le mode choisi pour l'international (absent : rien à importer). */
  mode?: ModeTransport;
  marchandiseXof: number;
  transportXof: number;
  douaneXof: number;
  autresFraisXof: number;
  totalXof: number;
  /** Ce qui sort à la commande (acomptes), avant toute arrivée. */
  aLaCommandeXof: number;
  delaiJours: number;
  qualite: number | null;
  fiabilite: number | null;
  surplusXof: number;
  economieXof: number | null;
  couvert: boolean;
  manque: string[];
  raisons: string[];
  risques: string[];
  score: number;
};

const parColisDe = (o: Offre, b: Besoin): number | null => {
  const c = unitesParColis(o.emballage, b.uniteStock);
  return c.ok ? c.unites : null;
};

export type OffreJugee = {
  offre: Offre;
  fournisseur?: FournisseurCentrale;
  colis: number;
  unites: number;
  surplus: number;
  marchandiseXof: number | null;
  /** Le prix d'UNE unité, frais d'approche estimés compris — le seul juge. */
  arriveeParUniteXof: number | null;
  affiche: number | null;
  raison?: string;
  perime: boolean;
};

/** L'ESTIMATION DES FRAIS D'APPROCHE D'UNE OFFRE SEULE — pour classer les
    offres d'un même produit. Le calcul exact, lui, se fait sur la stratégie
    entière, où les fixes se partagent. */
function approcheSeule(o: Offre, f: FournisseurCentrale | undefined, colis: number, march: number, ctx: ContexteChoix): number | null {
  if (!f || f.origine === 'locale') return f?.livraisonXof ?? 0;
  const mode = [...ctx.modes].sort((a, b) => a.fixeXof - b.fixeXof)[0];
  if (!mode) return null;
  if (o.poidsColisKg == null) return null;
  const transport = mode.fixeXof + mode.parKgXof * o.poidsColisKg * colis;
  return transport + ((march + transport) * ctx.douanePct) / 100 + ctx.transitXof + (march * ctx.banquePct) / 100;
}

/** TOUTES LES OFFRES D'UN BESOIN, ramenées au même juge. */
export function jugeLesOffres(b: Besoin, offres: Offre[], ctx: ContexteChoix): OffreJugee[] {
  return offres
    .filter((o) => o.produitId === b.produitId)
    .map((o) => {
      const fournisseur = ctx.fournisseurs.find((f) => f.id === o.fournisseurId);
      const perime = devisPerime(o, ctx.jour);
      const pc = parColisDe(o, b);
      if (pc == null) {
        const c = unitesParColis(o.emballage, b.uniteStock);
        return { offre: o, fournisseur, colis: 0, unites: 0, surplus: 0, marchandiseXof: null, arriveeParUniteXof: null, affiche: null, raison: c.ok ? '' : c.raison, perime };
      }
      const colis = colisPourBesoin(o, b.unites, pc);
      const unites = colis * pc;
      const x = enXof(prixColisPour(o, colis) * colis, o.devise, ctx.taux);
      if (!x.ok) return { offre: o, fournisseur, colis, unites, surplus: unites - b.unites, marchandiseXof: null, arriveeParUniteXof: null, affiche: null, raison: x.raison, perime };
      const appro = approcheSeule(o, fournisseur, colis, x.xof, ctx);
      const affiche = x.xof / unites;
      return {
        offre: o, fournisseur, colis, unites, surplus: unites - b.unites,
        marchandiseXof: Math.round(x.xof),
        arriveeParUniteXof: appro == null ? null : (x.xof + appro) / unites,
        affiche,
        raison: appro == null ? 'Poids du colis inconnu : le transport ne s’estime pas.' : undefined,
        perime,
      };
    })
    .sort((a, b2) => (a.arriveeParUniteXof ?? Infinity) - (b2.arriveeParUniteXof ?? Infinity));
}

type Plan = { aff: Affectation[]; mode?: ModeTransport };

/** LE PRIX EXACT D'UN PLAN : les fixes partagés, l'envoi groupé de
    l'international, la douane sur la CAF, les acomptes à la commande. */
function evaluePlan(plan: Plan, ctx: ContexteChoix): Omit<Strategie, 'cle' | 'nom' | 'raisons' | 'risques' | 'score' | 'economieXof' | 'couvert' | 'manque'> & { poidsInconnu: boolean } {
  const four = (id: string) => ctx.fournisseurs.find((f) => f.id === id);
  let march = 0; let marchInter = 0; let poidsInter = 0; let volInter = 0; let poidsInconnu = false;
  let aLaCommande = 0; let surplus = 0; let delai = 0;
  let qualSomme = 0; let qualPoids = 0; let fiabMin: number | null = null;
  const locaux = new Set<string>(); const inter = new Set<string>();
  for (const a of plan.aff) {
    const f = four(a.offre.fournisseurId);
    const x = enXof(prixColisPour(a.offre, a.colis) * a.colis, a.offre.devise, ctx.taux);
    const v = x.ok ? x.xof : 0;
    march += v;
    const acompte = f?.acomptePct ?? 100;
    aLaCommande += (v * acompte) / 100;
    surplus += Math.max(0, a.unites - a.besoin.unites) * (v / Math.max(a.unites, 1));
    if (f?.origine === 'internationale') {
      inter.add(f.id); marchInter += v;
      if (a.offre.poidsColisKg == null) poidsInconnu = true; else poidsInter += a.offre.poidsColisKg * a.colis;
      volInter += (a.offre.volumeColisM3 ?? 0) * a.colis;
    } else locaux.add(a.offre.fournisseurId);
    delai = Math.max(delai, (a.offre.delaiJours ?? 0) + (f?.origine === 'internationale' ? plan.mode?.delaiJours ?? 0 : 0));
    if (a.offre.qualite != null) { qualSomme += a.offre.qualite * v; qualPoids += v; }
    if (f?.fiabilite != null) fiabMin = fiabMin == null ? f.fiabilite : Math.min(fiabMin, f.fiabilite);
  }
  let transport = 0;
  for (const id of locaux) transport += four(id)?.livraisonXof ?? 0;
  let douane = 0; let autres = 0;
  if (inter.size && plan.mode) {
    const fret = plan.mode.fixeXof + plan.mode.parKgXof * poidsInter + (plan.mode.parM3Xof ?? 0) * volInter;
    transport += fret;
    douane = ((marchInter + fret) * ctx.douanePct) / 100;
    autres = ctx.transitXof + ctx.groupageParFournisseurXof * Math.max(0, inter.size - 1) + (marchInter * ctx.banquePct) / 100;
  }
  const r = (n: number) => Math.round(n);
  return {
    affectations: plan.aff, mode: inter.size ? plan.mode : undefined,
    marchandiseXof: r(march), transportXof: r(transport), douaneXof: r(douane), autresFraisXof: r(autres),
    totalXof: r(march + transport + douane + autres),
    aLaCommandeXof: r(aLaCommande), delaiJours: delai,
    qualite: qualPoids ? Math.round((qualSomme / qualPoids) * 10) / 10 : null,
    fiabilite: fiabMin, surplusXof: r(surplus), poidsInconnu,
  };
}

const affecte = (b: Besoin, o: Offre): Affectation | null => {
  const pc = parColisDe(o, b);
  if (pc == null) return null;
  const colis = colisPourBesoin(o, b.unites, pc);
  return { besoin: b, offre: o, colis, unites: colis * pc, parColis: pc };
};

/** LA RECHERCHE DU PLAN LE MOINS CHER sous une contrainte (`garde` filtre les
    offres permises). Exhaustive tant que les combinaisons restent sous
    20 000 ; au-delà, on part du meilleur choix produit par produit et l'on
    améliore une ligne à la fois jusqu'à ce que plus rien ne baisse. */
function meilleurPlan(
  besoins: Besoin[], offres: Offre[], ctx: ContexteChoix,
  garde: (o: Offre) => boolean, juge: (e: ReturnType<typeof evaluePlan>) => number,
): { plan: Plan; manque: string[] } | null {
  const candidats: Affectation[][] = [];
  const manque: string[] = [];
  for (const b of besoins) {
    const c = offres
      .filter((o) => o.produitId === b.produitId && garde(o))
      .map((o) => affecte(b, o))
      .filter((a): a is Affectation => !!a && enXof(1, a.offre.devise, ctx.taux).ok);
    if (c.length) candidats.push(c.slice(0, 8)); else manque.push(b.libelle);
  }
  if (!candidats.length) return null;
  const modes: (ModeTransport | undefined)[] = ctx.modes.length ? ctx.modes : [undefined];
  const meilleur: { plan: Plan | null; v: number } = { plan: null, v: Infinity };
  const essaie = (aff: Affectation[]) => {
    for (const mode of modes) {
      const plan = { aff, mode };
      const v = juge(evaluePlan(plan, ctx));
      if (!meilleur.plan || v < meilleur.v - 1e-9) { meilleur.plan = plan; meilleur.v = v; }
    }
  };
  const combinaisons = candidats.reduce((n, c) => n * c.length, 1);
  if (combinaisons <= 20000) {
    const idx = candidats.map(() => 0);
    for (;;) {
      essaie(candidats.map((c, i) => c[idx[i]]));
      let k = idx.length - 1;
      while (k >= 0 && ++idx[k] >= candidats[k].length) { idx[k] = 0; k--; }
      if (k < 0) break;
    }
  } else {
    let cur = candidats.map((c) => c[0]);
    essaie(cur);
    for (let tour = 0, mieux = true; mieux && tour < 50; tour++) {
      mieux = false;
      for (let i = 0; i < candidats.length; i++) {
        for (const alt of candidats[i]) {
          const essai = cur.map((a, j) => (j === i ? alt : a));
          const avant = meilleur.v;
          essaie(essai);
          if (meilleur.v < avant - 1e-9) { cur = essai; mieux = true; }
        }
      }
    }
  }
  return meilleur.plan && Number.isFinite(meilleur.v) ? { plan: meilleur.plan, manque } : null;
}

export type Poids = { cout: number; tresorerie: number; delai: number; qualite: number; fiabilite: number };

export const POIDS_EQUILIBRE: Poids = { cout: 0.45, tresorerie: 0.15, delai: 0.15, qualite: 0.15, fiabilite: 0.1 };

const mille = (x: number): string => `${Math.round(x).toLocaleString('fr-FR')} F`;

/** LES STRATÉGIES, CHACUNE AVEC SES RAISONS ET SES RISQUES. */
export function proposeLesStrategies(besoins: Besoin[], offres: Offre[], ctx: ContexteChoix, poids: Poids = POIDS_EQUILIBRE): Strategie[] {
  const four = (id: string) => ctx.fournisseurs.find((f) => f.id === id);
  const estLocale = (o: Offre) => four(o.fournisseurId)?.origine !== 'internationale';
  const parCout = (e: ReturnType<typeof evaluePlan>) => e.totalXof;
  /* L'ÉCONOMIE NE SE MESURE QUE LÀ OÙ IL Y A UNE HABITUDE. Un produit jamais
     acheté (les chouchous satin) n'a pas de prix habituel : on ne lui en
     invente pas. Les besoins qui en ont un comparent leur prix habituel à
     leur part du plan — leur marchandise, et les frais partagés au prorata
     de la valeur. */
  /* Chaque frais reste chez ceux qu'il sert : la course d'un fournisseur local
     sur ses lignes, le fret, la douane et le transit sur l'international
     seul. Le shampoing pris à Dantokpa ne paie pas l'avion des chouchous. */
  const economieDe = (e: ReturnType<typeof evaluePlan>): number | null => {
    const avecHabitude = e.affectations.filter((a) => a.besoin.prixHabituelXof != null);
    if (!avecHabitude.length || !(e.marchandiseXof > 0)) return null;
    const valeur = (a: Affectation) => { const x = enXof(prixColisPour(a.offre, a.colis) * a.colis, a.offre.devise, ctx.taux); return x.ok ? x.xof : 0; };
    const parFournisseur = new Map<string, number>();
    let marchInter = 0; let livraisons = 0;
    for (const a of e.affectations) {
      const v = valeur(a);
      parFournisseur.set(a.offre.fournisseurId, (parFournisseur.get(a.offre.fournisseurId) ?? 0) + v);
      if (four(a.offre.fournisseurId)?.origine === 'internationale') marchInter += v;
    }
    for (const id of parFournisseur.keys()) if (four(id)?.origine !== 'internationale') livraisons += four(id)?.livraisonXof ?? 0;
    const fraisInter = e.totalXof - e.marchandiseXof - livraisons;
    let habituel = 0; let part = 0;
    for (const a of avecHabitude) {
      const v = valeur(a); const f = four(a.offre.fournisseurId);
      habituel += (a.besoin.prixHabituelXof ?? 0) * a.besoin.unites;
      if (f?.origine === 'internationale') part += v + (marchInter > 0 ? (fraisInter * v) / marchInter : 0);
      else part += v + ((f?.livraisonXof ?? 0) * v) / Math.max(parFournisseur.get(a.offre.fournisseurId) ?? 0, 1);
    }
    return Math.round(habituel - part);
  };

  const brutes: { cle: Strategie['cle']; nom: string; r: ReturnType<typeof meilleurPlan> }[] = [];
  brutes.push({ cle: 'moins_cher', nom: 'Le moins cher au total', r: meilleurPlan(besoins, offres, ctx, () => true, parCout) });

  /* UN SEUL FOURNISSEUR : celui qui couvre le plus de besoins, puis le moins cher. */
  const ids = [...new Set(offres.map((o) => o.fournisseurId))];
  let unSeul: { r: ReturnType<typeof meilleurPlan>; couvre: number; total: number; nom: string } | null = null;
  for (const id of ids) {
    const r = meilleurPlan(besoins, offres, ctx, (o) => o.fournisseurId === id, parCout);
    if (!r) continue;
    const couvre = besoins.length - r.manque.length;
    const total = evaluePlan(r.plan, ctx).totalXof;
    if (!unSeul || couvre > unSeul.couvre || (couvre === unSeul.couvre && total < unSeul.total)) {
      unSeul = { r, couvre, total, nom: four(id)?.nom ?? id };
    }
  }
  if (unSeul) brutes.push({ cle: 'un_fournisseur', nom: `Tout chez ${unSeul.nom}`, r: unSeul.r });
  if (offres.some(estLocale)) brutes.push({ cle: 'local', nom: 'Tout en local', r: meilleurPlan(besoins, offres, ctx, estLocale, parCout) });
  if (offres.some((o) => !estLocale(o))) {
    brutes.push({
      cle: 'import_groupe', nom: 'L’import groupé',
      r: meilleurPlan(besoins, offres, ctx, () => true, (e) => (e.affectations.some((a) => !estLocale(a.offre)) ? e.totalXof : Infinity)),
    });
  }
  brutes.push({ cle: 'plus_rapide', nom: 'Le plus rapide', r: meilleurPlan(besoins, offres, ctx, () => true, (e) => e.delaiJours * 1e9 + e.totalXof) });

  /* L'ÉQUILIBRÉ : chaque critère ramené entre 0 et 1 contre le moins cher et
     le plus rapide, pondéré. Un critère inconnu (qualité non jugée) compte
     au milieu : on ne récompense ni ne punit ce qu'on ignore. */
  const ref = brutes.map((b) => (b.r ? evaluePlan(b.r.plan, ctx) : null)).filter(Boolean) as ReturnType<typeof evaluePlan>[];
  const minT = Math.min(...ref.map((e) => e.totalXof)); const maxT = Math.max(...ref.map((e) => e.totalXof));
  const minD = Math.min(...ref.map((e) => e.delaiJours)); const maxD = Math.max(...ref.map((e) => e.delaiJours));
  const minC = Math.min(...ref.map((e) => e.aLaCommandeXof)); const maxC = Math.max(...ref.map((e) => e.aLaCommandeXof));
  const norm = (v: number, a: number, b: number) => (b > a ? (v - a) / (b - a) : 0);
  const note = (e: ReturnType<typeof evaluePlan>) =>
    poids.cout * norm(e.totalXof, minT, Math.max(maxT, minT * 1.3))
    + poids.delai * norm(e.delaiJours, minD, Math.max(maxD, minD + 7))
    + poids.tresorerie * norm(e.aLaCommandeXof, minC, Math.max(maxC, minC * 1.3))
    + poids.qualite * (e.qualite == null ? 0.5 : (5 - e.qualite) / 4)
    + poids.fiabilite * (e.fiabilite == null ? 0.5 : 1 - e.fiabilite);
  brutes.push({ cle: 'equilibre', nom: 'L’équilibré', r: meilleurPlan(besoins, offres, ctx, () => true, (e) => note(e) + e.totalXof * 1e-12) });

  const base = brutes.find((b) => b.cle === 'moins_cher')?.r;
  const baseTotal = base ? evaluePlan(base.plan, ctx).totalXof : null;
  const vues = new Map<string, true>();
  const sortie: Strategie[] = [];
  for (const b of brutes) {
    if (!b.r) continue;
    const e = evaluePlan(b.r.plan, ctx);
    const signature = `${b.r.plan.aff.map((a) => a.offre.id).sort().join(',')}|${e.mode?.id ?? ''}`;
    const raisons: string[] = []; const risques: string[] = [];
    if (b.cle !== 'moins_cher' && b.cle !== 'equilibre' && vues.has(signature)) {
      raisons.push('Même panier que le moins cher : ici, la contrainte ne coûte rien.');
    }
    vues.set(signature, true);
    for (const a of e.affectations) {
      /* On compare ce que coûte DE COUVRIR LE BESOIN chez l'un et chez l'autre,
         minimum de commande compris : un prix à l'unité plus bas ne veut rien
         dire si le minimum fait acheter le double. */
      const total = (j: OffreJugee) => (j.arriveeParUniteXof ?? 0) * j.unites;
      const autres = jugeLesOffres(a.besoin, offres, ctx)
        .filter((j) => j.offre.id !== a.offre.id && j.arriveeParUniteXof != null)
        .sort((x, y) => total(x) - total(y));
      const moi = jugeLesOffres(a.besoin, [a.offre], ctx)[0];
      if (autres.length && moi?.arriveeParUniteXof != null) {
        const suivant = autres[0];
        const ecart = total(suivant) - total(moi);
        const chez = `${a.besoin.libelle} chez ${four(a.offre.fournisseurId)?.nom ?? '?'}`;
        const dl = (j: OffreJugee) => (j.offre.delaiJours ?? 0) + (j.fournisseur?.origine === 'internationale' ? e.mode?.delaiJours ?? 0 : 0);
        if (ecart > 0) raisons.push(`${chez} : ${mille(ecart)} de moins que chez ${suivant.fournisseur?.nom ?? '?'}, arrivé au salon.`);
        else if (dl(moi) < dl(suivant)) raisons.push(`${chez} : ${dl(suivant) - dl(moi)} jours plus tôt que chez ${suivant.fournisseur?.nom ?? '?'}, pour ${mille(-ecart)} de plus.`);
      }
      if (a.unites > a.besoin.unites * 1.3) {
        risques.push(`${a.besoin.libelle} : le minimum de commande fait acheter ${unitesDites(a.unites, a.besoin.uniteStock)} pour ${nombre(a.besoin.unites)} voulus.`);
      }
      if (devisPerime(a.offre, ctx.jour)) risques.push(`${a.besoin.libelle} : le devis de ${four(a.offre.fournisseurId)?.nom ?? '?'} a expiré le ${a.offre.valableJusquAu} ; le prix est à reconfirmer.`);
      if (a.offre.qualite != null && a.offre.qualite < 3) risques.push(`${a.besoin.libelle} : qualité notée ${a.offre.qualite}/5 chez ce fournisseur.`);
      if (a.besoin.couvertureJours != null && (a.offre.delaiJours ?? 0) + (four(a.offre.fournisseurId)?.origine === 'internationale' ? e.mode?.delaiJours ?? 0 : 0) > a.besoin.couvertureJours) {
        risques.push(`${a.besoin.libelle} : la réserve tient ${a.besoin.couvertureJours} jours, la marchandise arrive après.`);
      }
    }
    const fournis = [...new Set(e.affectations.map((a) => a.offre.fournisseurId))];
    for (const id of fournis) {
      const f = four(id);
      if (f && f.fiabilite == null) risques.push(`${f.nom} : jamais commandé, aucune histoire de livraison.`);
      else if (f && f.fiabilite! < 0.7) risques.push(`${f.nom} : livré à temps et conforme ${Math.round(f.fiabilite! * 100)} % du temps.`);
    }
    if (fournis.length === 1 && besoins.length > 1) risques.push('Un seul fournisseur : s’il manque, tout manque.');
    if (e.mode) {
      const nInter = fournis.filter((id) => four(id)?.origine === 'internationale').length;
      raisons.push(`International par ${e.mode.nom.toLowerCase()} : ${e.mode.delaiJours} jours de route, ${nInter > 1 ? `un seul envoi pour ${nInter} fournisseurs` : 'un seul envoi'}.`);
    }
    if (e.poidsInconnu) risques.push('Un poids de colis manque : le fret est sous-estimé, à demander au fournisseur.');
    if (ctx.tresorerieXof != null && e.aLaCommandeXof > ctx.tresorerieXof) risques.push(`Il faut ${mille(e.aLaCommandeXof)} à la commande, pour ${mille(ctx.tresorerieXof)} disponibles.`);
    const enDevise = e.affectations.filter((a) => String(a.offre.devise).toUpperCase() !== 'XOF');
    if (enDevise.length) risques.push(`Payé en ${[...new Set(enDevise.map((a) => a.offre.devise.toUpperCase()))].join(', ')} : le taux du jour du paiement fera bouger le total.`);
    const economie = economieDe(e);
    const sansHabitude = e.affectations.filter((a) => a.besoin.prixHabituelXof == null).map((a) => a.besoin.libelle);
    if (economie != null && sansHabitude.length) raisons.push(`L’économie ne compte pas ${sansHabitude.join(', ')} : jamais acheté, aucun prix habituel.`);
    if (b.cle !== 'moins_cher' && baseTotal != null && e.totalXof > baseTotal) raisons.push(`${mille(e.totalXof - baseTotal)} de plus que le moins cher.`);
    sortie.push({
      cle: b.cle, nom: b.nom, ...e,
      economieXof: economie,
      couvert: !b.r.manque.length,
      manque: b.r.manque,
      raisons, risques: [...new Set(risques)],
      score: Math.round((1 - note(e)) * 100),
    });
  }
  return sortie;
}

/* ═══════════════════ LES CATÉGORIES ET LEURS ATTRIBUTS ═══════════════════ */

/** UN ATTRIBUT SE DÉCLARE SUR LA CATÉGORIE, JAMAIS DANS LE CODE : le diamètre
    des locks, le volume d'un shampoing, la garantie d'un casque vapeur. */
export type TypeAttribut = 'texte' | 'nombre' | 'choix' | 'oui_non' | 'date';

export type DefAttribut = {
  cle: string;
  nom: string;
  type: TypeAttribut;
  unite?: string;
  choix?: string[];
  requis?: boolean;
  /** Un axe de variante : chaque valeur fait une fiche de stock à part (la
      couleur, la longueur), quand les autres attributs décrivent le modèle. */
  variante?: boolean;
};

export type Categorie = { id: string; parentId?: string; nom: string; attributs: DefAttribut[] };

/** Les attributs d'une catégorie, hérités de ses parents : une sous-catégorie
    redéfinit un attribut du même nom, elle ne le double pas. */
export function attributsDe(categorieId: string | undefined, categories: Categorie[]): DefAttribut[] {
  const chaine: Categorie[] = [];
  const vues = new Set<string>();
  let c = categories.find((x) => x.id === categorieId);
  while (c && !vues.has(c.id)) { vues.add(c.id); chaine.unshift(c); c = categories.find((x) => x.id === c!.parentId); }
  const m = new Map<string, DefAttribut>();
  for (const cat of chaine) for (const a of cat.attributs) m.set(a.cle, a);
  return [...m.values()];
}

export const cheminDe = (categorieId: string | undefined, categories: Categorie[]): string[] => {
  const noms: string[] = []; const vues = new Set<string>();
  let c = categories.find((x) => x.id === categorieId);
  while (c && !vues.has(c.id)) { vues.add(c.id); noms.unshift(c.nom); c = categories.find((x) => x.id === c!.parentId); }
  return noms;
};

export type ValeurAttribut = string | number | boolean;

/** Ce qui manque ou ne va pas dans les attributs d'une fiche. */
export function attributsInvalides(defs: DefAttribut[], valeurs: Record<string, ValeurAttribut | undefined>): string[] {
  const dits: string[] = [];
  for (const d of defs) {
    const v = valeurs[d.cle];
    const vide = v === undefined || v === '' || v === null;
    if (vide) { if (d.requis) dits.push(`${d.nom} : à renseigner.`); continue; }
    if (d.type === 'nombre' && !Number.isFinite(Number(v))) dits.push(`${d.nom} : un nombre est attendu.`);
    if (d.type === 'choix' && d.choix?.length && !d.choix.includes(String(v))) dits.push(`${d.nom} : « ${v} » n’est pas dans la liste.`);
    if (d.type === 'oui_non' && typeof v !== 'boolean') dits.push(`${d.nom} : oui ou non.`);
    if (d.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) dits.push(`${d.nom} : une date (AAAA-MM-JJ).`);
  }
  return dits;
}

/** Toutes les variantes d'un modèle : le produit cartésien de ses axes. */
export function variantesDe(axes: { cle: string; valeurs: string[] }[]): Record<string, string>[] {
  return axes.reduce<Record<string, string>[]>(
    (acc, ax) => acc.flatMap((v) => ax.valeurs.map((x) => ({ ...v, [ax.cle]: x }))),
    [{}],
  ).filter((v) => Object.keys(v).length);
}

/* ═══════════════════ LES BROUILLONS DU CATALOGUE ═══════════════════ */

/** UN CHAMP LU DANS UN DOCUMENT porte sa source (« page 3 », « B14 »). Un champ
    que le document ne dit pas reste VIDE, sans source : c'est ainsi que l'écran
    sait le montrer « à compléter » au lieu de le croire. */
export type ChampLu<T> = { valeur: T | null; source: string | null };

export type BrouillonProduit = {
  id: string;
  documentId: string;
  nom: ChampLu<string>;
  reference: ChampLu<string>;
  categorie: ChampLu<string>;
  attributs: Record<string, ChampLu<string>>;
  prix: ChampLu<number>;
  devise: ChampLu<string>;
  emballage: ChampLu<string>;
  quantiteParColis: ChampLu<number>;
  moq: ChampLu<number>;
  /** Le poids d'un colis, en kg : sans lui, le fret au poids ne s'estime pas. */
  poids?: ChampLu<number>;
  /** Ce que comptent les unités du colis (pièce, ml, paquet…). */
  uniteStock?: ChampLu<string>;
  delaiJours?: ChampLu<number>;
  image: ChampLu<string>;
};

/** Ce qu'un brouillon ne dit pas : la liste « à compléter » avant d'approuver.
    Pour un fournisseur à l'étranger, le poids du colis est exigé : le fret se
    paie au kilo, et un poids deviné ferait mentir chaque coût de revient. */
export function aCompleter(b: BrouillonProduit, o: { poidsRequis?: boolean } = {}): string[] {
  const manque: string[] = [];
  const vide = (c: ChampLu<unknown> | undefined) => !c || c.valeur === null || c.valeur === '' || c.valeur === undefined;
  if (vide(b.nom)) manque.push('le nom');
  if (vide(b.prix)) manque.push('le prix');
  if (vide(b.devise)) manque.push('la devise');
  if (vide(b.emballage)) manque.push('l’emballage');
  if (vide(b.quantiteParColis)) manque.push('la quantité par colis');
  if (o.poidsRequis && vide(b.poids)) manque.push('le poids du colis');
  return manque;
}

/** Un champ « lu » sans source est refusé : ce qui ne se retrouve pas dans le
    document n'a pas été lu, il a été imaginé. */
export function champHonnete<T>(c: { valeur?: unknown; source?: unknown } | undefined, lit: (v: unknown) => T | null): ChampLu<T> {
  if (!c || c.valeur === undefined || c.valeur === null || c.valeur === '') return { valeur: null, source: null };
  const src = typeof c.source === 'string' && c.source.trim() ? c.source.trim().slice(0, 60) : null;
  if (!src) return { valeur: null, source: null };
  const v = lit(c.valeur);
  return v === null ? { valeur: null, source: null } : { valeur: v, source: src };
}

/* ═══════════════════ LES DOUBLONS ═══════════════════ */

/** Un nom comparable : sans accents, sans casse, sans ponctuation (le même juge
    que l'achat par photos). */
export const nomComparable = (s: string): string =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const MOTS_VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'a', 'au', 'pour', 'en', 'the', 'and', 'with', 'for', 'of']);
/* « 236ml » et « 236 ml » sont le même mot : le chiffre se détache de l'unité. */
const motsDe = (s: string): Set<string> => new Set(
  nomComparable(s).replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
    .split(' ').filter((m) => m && !MOTS_VIDES.has(m)),
);

/** La ressemblance de deux noms, de 0 à 1 (mots communs / mots en tout). */
export function ressemblance(a: string, b: string): number {
  const A = motsDe(a); const B = motsDe(b);
  if (!A.size || !B.size) return 0;
  let commun = 0;
  for (const m of A) if (B.has(m)) commun++;
  return commun / (A.size + B.size - commun);
}

export type FicheComparable = { id: string; nom: string; reference?: string; fournisseurId?: string; attributs?: Record<string, ValeurAttribut> };

export type Doublon = { ficheId: string; force: 'meme_reference' | 'tres_proche' | 'proche'; ressemblance: number; dit: string };

/** LES FICHES QUI RESSEMBLENT À UN BROUILLON. La même référence chez le même
    fournisseur : c'est la même offre. Un nom très proche : sans doute le même
    produit, chez un autre — l'offre se LIE à la fiche existante au lieu d'en
    créer une seconde. Des attributs de variante différents (une autre
    couleur) ne sont pas un doublon. */
export function doublonsProbables(
  b: { nom: string; reference?: string; fournisseurId?: string; attributs?: Record<string, ValeurAttribut> },
  fiches: FicheComparable[],
  axes: string[] = [],
): Doublon[] {
  const sortie: Doublon[] = [];
  for (const f of fiches) {
    const refEgale = !!b.reference && !!f.reference && nomComparable(b.reference) === nomComparable(f.reference);
    if (refEgale && (!b.fournisseurId || b.fournisseurId === f.fournisseurId)) {
      sortie.push({ ficheId: f.id, force: 'meme_reference', ressemblance: 1, dit: `Même référence ${b.reference} : la même offre.` });
      continue;
    }
    const r = ressemblance(b.nom, f.nom);
    if (r < 0.5) continue;
    const autreVariante = axes.some((ax) => b.attributs?.[ax] != null && f.attributs?.[ax] != null && String(b.attributs[ax]) !== String(f.attributs[ax]));
    if (autreVariante) continue;
    sortie.push({
      ficheId: f.id, force: r >= 0.8 ? 'tres_proche' : 'proche', ressemblance: Math.round(r * 100) / 100,
      dit: r >= 0.8 ? `Presque le même nom que « ${f.nom} » : à lier plutôt qu’à créer.` : `Ressemble à « ${f.nom} ».`,
    });
  }
  return sortie.sort((x, y) => y.ressemblance - x.ressemblance);
}

/* ═══════════════════ ⑤ LE CYCLE ═══════════════════ */

/** LE COÛT MOYEN PONDÉRÉ (choix « cump ») : ce qui est en rayon et ce qui
    arrive, chacun à son prix. Une réserve vide ou sans prix prend le prix
    qui arrive ; un coût d'arrivée nul ne change rien (un cadeau du
    fournisseur ne fait pas baisser le prix du reste). */
export function coutMoyenPondere(stockAvant: number, prixAvant: number, quantite: number, cout: number): number {
  if (!(quantite > 0) || !(cout > 0)) return prixAvant;
  if (!(stockAvant > 0) || !(prixAvant > 0)) return Math.round(cout * 100) / 100;
  return Math.round(((stockAvant * prixAvant + quantite * cout) / (stockAvant + quantite)) * 100) / 100;
}

/** La famille d'une fiche née d'une ligne libre, lue sur son usage. */
export const familleDeLUsage = (u: Usage): 'revente' | 'consommable' | 'equipement' | 'fourniture' =>
  u === 'revente' ? 'revente' : u === 'consommation' ? 'consommable' : u === 'investissement' ? 'equipement' : 'fourniture';

export type LigneDuBon = {
  ligneId: string;
  produitId?: string;
  libelle: string;
  uniteStock: string;
  usage: Usage;
  /** En UNITÉS DE STOCK : c'est ce que la réception fera entrer au journal. */
  quantite: number;
  colis: number;
  uniteColis: string;
  /** La marchandise seule, par unité de stock, en XOF. */
  prixUnitaireXof: number;
  /** Marchandise et frais, par unité de stock : ce qui entre au coût moyen. */
  coutRevientUnitaireXof: number;
};

export type PlanDApprobation = {
  bons: { fournisseurId: string; lignes: LigneDuBon[]; marchandiseXof: number; totalXof: number }[];
  erreurs: string[];
};

/** CE QU'APPROUVER ÉCRIRAIT : un bon par fournisseur, ses lignes en unités de
    stock au prix figé et au coût de revient figé. Rien ne s'approuve tant
    qu'une erreur reste (un taux, un emballage, un frais non réparti). */
export function planDApprobation(s: Scenario, r: ResultatScenario = calculeScenario(s)): PlanDApprobation {
  const erreurs = r.alertes.filter((a) => a.niveau === 'erreur').map((a) => a.texte);
  if (r.nonRepartiXof > 0) erreurs.push(`${mille(r.nonRepartiXof)} de frais ne trouvent pas de ligne.`);
  const parF = new Map<string, LigneDuBon[]>();
  s.lignes.forEach((l, i) => {
    const c = r.lignes[i];
    if (!(l.colis > 0) || !(c.unites > 0)) return;
    if (!String(l.libelle ?? '').trim()) { erreurs.push('Une ligne n’a pas de nom.'); return; }
    const liste = parF.get(l.fournisseurId) ?? [];
    liste.push({
      ligneId: l.id, produitId: l.produitId, libelle: l.libelle.trim(), uniteStock: l.uniteStock, usage: l.usage,
      quantite: c.unites, colis: l.colis, uniteColis: uniteNormale(l.emballage.unite),
      prixUnitaireXof: Math.round((c.marchandiseXof / c.unites) * 100) / 100,
      coutRevientUnitaireXof: Math.round((c.totalXof / c.unites) * 100) / 100,
    });
    parF.set(l.fournisseurId, liste);
  });
  if (!parF.size) erreurs.push('Le panier est vide.');
  const bons = [...parF.entries()].map(([fournisseurId, lignes]) => {
    const ids = new Set(lignes.map((x) => x.ligneId));
    const lc = r.lignes.filter((x) => ids.has(x.id));
    return { fournisseurId, lignes, marchandiseXof: lc.reduce((t, x) => t + x.marchandiseXof, 0), totalXof: lc.reduce((t, x) => t + x.totalXof, 0) };
  });
  return { bons, erreurs: [...new Set(erreurs)] };
}

/* ── LE COÛT DE REVIENT AU RÉEL — 29 novembre 2026 ─────────────────────
   « Construis le recalcul au réel » (Yéman, après « comment je m'assure
   d'avoir bien calculé le prix de revient »). Le coût figé à l'approbation
   est une estimation ; quand la vraie facture d'un frais est payée, son
   ÉCART avec l'estimé se répartit sur les lignes AVEC LA MÊME RÈGLE : au
   prorata de ce que chaque ligne portait de ce frais estimé (donc au poids
   pour le fret, à la valeur pour l'assurance, à la CAF pour la douane…). Un
   frais que personne n'avait prévu (une inspection) se répartit à la valeur
   sur les lignes du fournisseur dont le bon l'a payé. Un frais pas encore
   payé reste à son estimé : on ne remplace que ce qu'on sait. */
export type FraisReel = { nature: NatureFrais; xof: number; fournisseurId?: string };

export type LigneAuReel = { id: string; unites: number; estimeXof: number; reelXof: number; ecartXof: number; parUniteEstimeXof: number | null; parUniteReelXof: number | null };

export type CoutAuReel = {
  lignes: LigneAuReel[];
  natures: { nature: NatureFrais; estimeXof: number; reelXof: number; ecartXof: number }[];
  estimeXof: number;
  reelXof: number;
};

export function coutAuReel(s: Scenario, reels: readonly FraisReel[], r: ResultatScenario = calculeScenario(s)): CoutAuReel {
  const parNature = new Map<NatureFrais, { xof: number; fournisseurs: Set<string> }>();
  for (const x of reels) {
    if (!(x.xof > 0)) continue;
    const e = parNature.get(x.nature) ?? { xof: 0, fournisseurs: new Set<string>() };
    e.xof += Math.round(x.xof); if (x.fournisseurId) e.fournisseurs.add(x.fournisseurId);
    parNature.set(x.nature, e);
  }
  const ecartParLigne = new Map<string, number>(r.lignes.map((l) => [l.id, 0]));
  const natures: CoutAuReel['natures'] = [];
  for (const [nature, reel] of parNature) {
    const estime = r.fraisParNature[nature] ?? 0;
    const ecart = reel.xof - estime;
    natures.push({ nature, estimeXof: estime, reelXof: reel.xof, ecartXof: ecart });
    if (!ecart) continue;
    let visees = r.lignes.filter((l) => (l.frais[nature] ?? 0) > 0);
    let poids = visees.map((l) => l.frais[nature] ?? 0);
    if (!visees.length) {
      visees = r.lignes.filter((l) => !reel.fournisseurs.size || reel.fournisseurs.has(l.fournisseurId));
      if (!visees.length) visees = r.lignes;
      poids = visees.map((l) => l.marchandiseXof);
    }
    const parts = partageAuFranc(ecart, poids);
    if (!parts) continue;
    visees.forEach((l, i) => ecartParLigne.set(l.id, (ecartParLigne.get(l.id) ?? 0) + parts[i]));
  }
  const lignes = r.lignes.map((l) => {
    const ecart = ecartParLigne.get(l.id) ?? 0;
    const reelXof = l.totalXof + ecart;
    return {
      id: l.id, unites: l.unites, estimeXof: l.totalXof, reelXof, ecartXof: ecart,
      parUniteEstimeXof: l.unites > 0 ? Math.round((l.totalXof / l.unites) * 100) / 100 : null,
      parUniteReelXof: l.unites > 0 ? Math.round((reelXof / l.unites) * 100) / 100 : null,
    };
  });
  return { lignes, natures, estimeXof: r.totalXof, reelXof: lignes.reduce((t, l) => t + l.reelXof, 0) };
}

/** CE QUE LA CORRECTION FAIT AU STOCK, pour une ligne de bon. Les unités déjà
    reçues sont entrées pour `valeurEntree` ; au réel, elles valent
    `recues × parUniteReel`. SEULE LA PART ENCORE EN RAYON se corrige : on
    tient que les unités en rayon sont d'abord les dernières reçues, donc
    `min(stock, recues)` d'entre elles portent la différence, et le prix moyen
    de la fiche monte (ou baisse) de cette part divisée par le stock. Le reste
    de la différence porte sur des unités déjà parties dans les soins ou les
    ventes, au coût estimé : il est DIT (`nonAbsorbeXof`), pas posé sur les
    unités qui restent, qui paraîtraient sinon plus chères qu'elles ne sont. */
export function correctionDuStock(o: { recues: number; valeurEntreeXof: number; parUniteReelXof: number; stock: number; prixAchatXof: number }):
  { differenceXof: number; absorbeXof: number; nonAbsorbeXof: number; nouveauPrixXof: number } {
  const cible = Math.round(o.recues * o.parUniteReelXof * 100) / 100;
  const difference = Math.round((cible - o.valeurEntreeXof) * 100) / 100;
  if (!difference || !(o.recues > 0)) return { differenceXof: 0, absorbeXof: 0, nonAbsorbeXof: 0, nouveauPrixXof: o.prixAchatXof };
  const enRayon = Math.max(0, Math.min(o.stock, o.recues));
  const absorbe = Math.round(((difference * enRayon) / o.recues) * 100) / 100;
  const nouveau = enRayon > 0 ? Math.max(0, Math.round((o.prixAchatXof + absorbe / o.stock) * 100) / 100) : o.prixAchatXof;
  return { differenceXof: difference, absorbeXof: absorbe, nonAbsorbeXof: Math.round((difference - absorbe) * 100) / 100, nouveauPrixXof: nouveau };
}

/** Ce qui se paie, et quand : l'acompte à la commande, le solde ensuite. */
export function echeancesDuBon(marchandiseXof: number, acomptePct: number | undefined): { quoi: string; xof: number }[] {
  const pct = acomptePct == null ? 100 : Math.min(100, Math.max(0, acomptePct));
  if (pct >= 100 || pct <= 0) return [{ quoi: 'Paiement', xof: Math.round(marchandiseXof) }];
  const acompte = Math.round((marchandiseXof * pct) / 100);
  return [{ quoi: `Acompte ${pct} %`, xof: acompte }, { quoi: 'Solde', xof: Math.round(marchandiseXof) - acompte }];
}

/** LA FIABILITÉ LUE, JAMAIS SAISIE (choix « controle ») : la part des unités
    reçues conformes, sur les bons reçus de ce fournisseur. Rien de reçu :
    inconnue (null), pas « parfaite ». */
export function fiabiliteLue(lignes: { quantiteRecue: number; defectueux?: number }[]): number | null {
  let recu = 0; let mauvais = 0;
  for (const l of lignes) { recu += Math.max(0, l.quantiteRecue) + Math.max(0, l.defectueux ?? 0); mauvais += Math.max(0, l.defectueux ?? 0); }
  return recu > 0 ? Math.round(((recu - mauvais) / recu) * 100) / 100 : null;
}

/* ═══════════════════ L'ÉQUIPEMENT ═══════════════════ */

/** L'AMORTISSEMENT LINÉAIRE d'un investissement : ce qu'il coûte chaque mois
    de sa durée, et ce qu'il vaut encore à un jour donné. */
export function amortissement(coutXof: number, dateAchat: string, dureeMois: number, jour: string): { parMoisXof: number; restantXof: number; moisEcoules: number } {
  if (!(dureeMois > 0) || !(coutXof > 0)) return { parMoisXof: 0, restantXof: Math.max(0, coutXof), moisEcoules: 0 };
  const [a1, m1] = dateAchat.split('-').map(Number); const [a2, m2] = jour.split('-').map(Number);
  const ecoules = Math.max(0, Math.min(dureeMois, (a2 - a1) * 12 + (m2 - m1)));
  const parMois = coutXof / dureeMois;
  return { parMoisXof: Math.round(parMois), restantXof: Math.round(coutXof - parMois * ecoules), moisEcoules: ecoules };
}

const plusMois = (iso: string, mois: number): string => {
  const [a, m, j] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + mois, 1));
  const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(j, dernier));
  return d.toISOString().slice(0, 10);
};

/** Le dernier jour de la garantie (le 31 janvier + 1 mois = le 28 février). */
export const finDeGarantie = (dateAchat: string, garantieMois: number | undefined): string | null =>
  garantieMois && garantieMois > 0 ? plusMois(dateAchat, garantieMois) : null;

/** LE PROCHAIN ENTRETIEN : tous les N mois depuis le dernier fait (ou depuis
    l'achat). Rend la date, et si elle est passée. */
export function prochainEntretien(dateAchat: string, tousLesMois: number | undefined, faits: readonly { date: string }[], jour: string): { date: string; enRetard: boolean } | null {
  if (!tousLesMois || tousLesMois <= 0) return null;
  const dernier = [...faits.map((f) => f.date), dateAchat].sort().slice(-1)[0];
  const date = plusMois(dernier, tousLesMois);
  return { date, enRetard: date < jour };
}

/** LES BESOINS DU PLANNING : ce que les rendez-vous à venir vont consommer,
    par leurs recettes, contre ce qui est en réserve. Un rendez-vous annulé ou
    déjà honoré ne compte pas (honoré, sa consommation est déjà au journal). */
export function besoinsDuPlanning(
  rdvs: readonly { branchId: string; date: string; status: string; serviceIds: readonly string[]; locks?: number }[],
  recettes: readonly { branchId: string; serviceId: string; produitId: string; quantite: number; selonLesLocks?: boolean }[],
  stocks: ReadonlyMap<string, number>,
  /** `locksParPaquet` : ce que fait un paquet de chaque fiche de mèches.
      Une recette « selon ses locks » compte alors la tête de chaque
      rendez-vous (1er décembre 2026) ; sans comptage, la quantité posée. */
  o: { branchId: string; du: string; au: string; locksParPaquet?: ReadonlyMap<string, number> },
): { produitId: string; prevu: number; enStock: number; manque: number; rdvs: number }[] {
  const prevu = new Map<string, { q: number; rdvs: Set<number> }>();
  rdvs.forEach((r, i) => {
    if (r.branchId !== o.branchId || r.date < o.du || r.date > o.au) return;
    if (r.status !== 'confirmé' && r.status !== 'en attente') return;
    for (const s of r.serviceIds) {
      for (const c of recettes) {
        if (c.branchId !== o.branchId || c.serviceId !== s || !(c.quantite > 0)) continue;
        const lpp = o.locksParPaquet?.get(c.produitId) ?? 0;
        const q = c.selonLesLocks && lpp > 0 && (r.locks ?? 0) > 0 ? Math.ceil((r.locks as number) / lpp - 1e-9) : c.quantite;
        const x = prevu.get(c.produitId) ?? { q: 0, rdvs: new Set<number>() };
        x.q += q; x.rdvs.add(i); prevu.set(c.produitId, x);
      }
    }
  });
  return [...prevu.entries()].map(([produitId, x]) => {
    const enStock = Math.round((stocks.get(produitId) ?? 0) * 1000) / 1000;
    const p = Math.round(x.q * 1000) / 1000;
    return { produitId, prevu: p, enStock, manque: Math.max(0, Math.round((p - enStock) * 1000) / 1000), rdvs: x.rdvs.size };
  }).sort((a, b) => b.manque - a.manque || b.prevu - a.prevu);
}

/** La garantie court-elle encore à ce jour ? */
export function sousGarantie(dateAchat: string, garantieMois: number | undefined, jour: string): boolean {
  if (!garantieMois) return false;
  const [a, m, j] = dateAchat.split('-').map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + garantieMois, j)).toISOString().slice(0, 10);
  return jour <= fin;
}
