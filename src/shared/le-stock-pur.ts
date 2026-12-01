/* ══ LE STOCK SIMPLIFIÉ — le juge, sans magasin ni écran — 1er décembre 2026 ══
   « Revisite l'UI stock achat de inventaire, gamme, à revisiter complètement »,
   « et que toutes les autres rubriques suivent le même format et la même
   architecture » (Yéman). Maquette P1M8MT7L6FrNnvea6qftET, puis « construis ».

   UN PRODUIT, UNE LIGNE. Jusqu'ici un produit vendu vivait deux fois : dans
   La Gamme (son prix, son compteur) et dans l'Inventaire (sa fiche, son prix
   d'achat). Ici les deux se réunissent : la ligne porte le produit de la
   Gamme quand il se vend, et sa fiche (ou ses fiches, pour les cases d'un
   modèle de mèches) quand il se compte.

   CE FICHIER NE LIT AUCUN MAGASIN : il reçoit la Gamme, les fiches et les
   stocks dérivés du journal, et rend ce que les écrans affichent. Les gestes
   restent ceux de `stock.ts`. */
import type { CatalogCategory, Product } from './catalog';
import type { FamilleProduit, MouvementStock, ProduitStock, TypeMouvement } from './stock';
import { nomComparable } from './centrale-d-achat-pur';

/* ───────── Les trois rayons ───────── */

export type Rayon = 'vendre' | 'soins' | 'materiel';
export const RAYONS: Record<Rayon, string> = { vendre: 'À vendre', soins: 'Pour les soins', materiel: 'Le matériel' };
export const ORDRE_DES_RAYONS: readonly Rayon[] = ['vendre', 'soins', 'materiel'];

/** Le rayon d'une famille. Un équipement n'a pas de rayon : il ne se vend ni
    ne se consomme, sa place est aux équipements des Achats. */
export const rayonDeLaFamille = (f: FamilleProduit): Rayon | null =>
  f === 'revente' ? 'vendre' : f === 'consommable' || f === 'meches' ? 'soins' : f === 'equipement' ? null : 'materiel';

export const GROUPES_DITS: Record<string, string> = {
  consommable: 'Les produits des soins', meches: 'Les mèches posées', jetable: 'Le jetable', fourniture: 'Les fournitures',
};

/* ───────── La ligne ───────── */

export type LigneDuStock = {
  /** `g:<produit de la Gamme>` ou `f:<fiche>` : stable, sert de clé partout. */
  cle: string;
  nom: string;
  rayon: Rayon;
  /** La ligne de la Gamme (à vendre) ou la famille (les autres rayons). */
  groupe: string;
  /** Le produit de la Gamme : présent, la ligne se vend à la caisse. */
  produit?: Product;
  /** Ses fiches actives de la branche : aucune (jamais reprise), une, ou
      plusieurs (les cases d'un modèle). */
  fiches: ProduitStock[];
  /** Vrai quand une fiche liée existe ailleurs (désactivée, autre branche) :
      la ligne n'est pas « sans fiche », elle est seulement hors de vue. */
  ficheAilleurs: boolean;
  stock: number;
  seuil: number;
  cible: number;
  unite: string;
  venteXof?: number;
  /** Le prix d'achat : celui de la fiche, ou la moyenne des cases pesée par
      leur stock. Absent tant qu'aucune fiche n'en porte. */
  achatXof?: number;
  fournisseurId?: string;
};

/** Le seuil d'un produit de la Gamme sans fiche : celui de l'ancien compteur. */
export const SEUIL_SANS_FICHE = 3;

type Entree = {
  gamme: readonly Product[];
  /** TOUTES les fiches, toutes branches, actives ou non. */
  fiches: readonly ProduitStock[];
  stocks: ReadonlyMap<string, number>;
  categories: readonly CatalogCategory[];
  branchId: string;
  /** Les catégories dont les produits ne se suivent pas ici (les attentions). */
  sansFiche?: readonly string[];
};

const achatMoyen = (fiches: readonly ProduitStock[], stocks: ReadonlyMap<string, number>): number | undefined => {
  const avec = fiches.filter((f) => f.prixAchatXof > 0);
  if (!avec.length) return undefined;
  const poids = avec.reduce((t, f) => t + Math.max(0, stocks.get(f.id) ?? 0), 0);
  if (poids <= 0) return Math.round(avec.reduce((t, f) => t + f.prixAchatXof, 0) / avec.length);
  return Math.round(avec.reduce((t, f) => t + f.prixAchatXof * Math.max(0, stocks.get(f.id) ?? 0), 0) / poids);
};

/** Toutes les lignes du stock de la branche, dans l'ordre des rayons, des
    groupes puis du rangement de la Gamme ou du code de la fiche. */
export function lignesDuStock(e: Entree): LigneDuStock[] {
  const sansFiche = new Set(e.sansFiche ?? []);
  const ordreCat = new Map(e.categories.map((c) => [c.id, c.order ?? 0]));
  const duProduit = new Map<string, ProduitStock[]>();
  for (const f of e.fiches) {
    if (!f.catalogProductId) continue;
    const l = duProduit.get(f.catalogProductId) ?? [];
    l.push(f);
    duProduit.set(f.catalogProductId, l);
  }
  const ids = new Set(e.gamme.map((g) => g.id));
  const lignes: LigneDuStock[] = [];

  for (const g of e.gamme) {
    if (sansFiche.has(g.categoryId)) continue;
    const liees = duProduit.get(g.id) ?? [];
    const fiches = liees.filter((f) => f.actif && f.branchId === e.branchId).sort((a, b) => a.code.localeCompare(b.code));
    const stock = fiches.length ? fiches.reduce((t, f) => t + (e.stocks.get(f.id) ?? 0), 0) : g.stock;
    lignes.push({
      cle: `g:${g.id}`, nom: g.name, rayon: 'vendre', groupe: g.categoryId, produit: g, fiches,
      ficheAilleurs: !fiches.length && liees.length > 0,
      stock: Math.round(stock * 1000) / 1000,
      seuil: fiches.length ? fiches.reduce((t, f) => t + f.seuilAlerte, 0) : SEUIL_SANS_FICHE,
      cible: fiches.reduce((t, f) => t + f.stockCible, 0),
      unite: fiches[0]?.unite ?? 'pièce',
      venteXof: g.priceXof,
      achatXof: achatMoyen(fiches, e.stocks),
      fournisseurId: fiches.find((f) => f.fournisseurId)?.fournisseurId,
    });
  }

  for (const f of e.fiches) {
    if (!f.actif || f.branchId !== e.branchId) continue;
    if (f.catalogProductId && ids.has(f.catalogProductId)) continue;
    const rayon = rayonDeLaFamille(f.famille);
    if (!rayon) continue;
    lignes.push({
      cle: `f:${f.id}`, nom: f.nom, rayon, groupe: rayon === 'vendre' ? '' : f.famille, fiches: [f], ficheAilleurs: false,
      stock: e.stocks.get(f.id) ?? 0, seuil: f.seuilAlerte, cible: f.stockCible, unite: f.unite,
      achatXof: f.prixAchatXof > 0 ? f.prixAchatXof : undefined, fournisseurId: f.fournisseurId,
    });
  }

  const rang = (l: LigneDuStock): number => ORDRE_DES_RAYONS.indexOf(l.rayon);
  const rangGroupe = (l: LigneDuStock): number => (l.rayon === 'vendre' ? (l.groupe ? ordreCat.get(l.groupe) ?? 9998 : 9999) : Object.keys(GROUPES_DITS).indexOf(l.groupe));
  return lignes.sort((a, b) => rang(a) - rang(b) || rangGroupe(a) - rangGroupe(b)
    || (a.produit && b.produit ? a.produit.order - b.produit.order : 0)
    || (a.fiches[0]?.code ?? '').localeCompare(b.fiches[0]?.code ?? '') || a.nom.localeCompare(b.nom, 'fr'));
}

/* ───────── L'état, en mots ───────── */

export type EtatDuStock = 'assez' | 'bientot' | 'rupture' | 'recompter' | 'non_suivi';
export const ETATS_DITS: Record<EtatDuStock, string> = {
  assez: 'Assez', bientot: 'Bientôt à racheter', rupture: 'Rupture', recompter: 'À recompter', non_suivi: 'Non suivi',
};

/** La règle de « À racheter », celle de `reappro` (stock.ts) : au seuil ou en
    dessous, ET quelque chose à racheter pour revenir à la quantité visée. Une
    fiche « prévenir à 1, racheter jusqu'à 1 » qui tient 1 ne réclame rien. */
export const ficheARacheter = (f: Pick<ProduitStock, 'seuilAlerte' | 'stockCible'>, stock: number): boolean =>
  stock <= f.seuilAlerte && f.stockCible - stock > 0;

export const ligneARacheter = (l: LigneDuStock, stocks: ReadonlyMap<string, number>): boolean =>
  l.fiches.some((f) => ficheARacheter(f, stocks.get(f.id) ?? 0));

export function etatDeLaLigne(l: LigneDuStock, stocks: ReadonlyMap<string, number>): EtatDuStock {
  if (l.stock < 0) return 'recompter';
  if (!l.fiches.length) return l.stock <= 0 ? 'rupture' : l.stock <= SEUIL_SANS_FICHE ? 'bientot' : 'assez';
  if (l.stock === 0 && l.seuil === 0 && l.cible === 0) return 'non_suivi';
  if (l.stock <= 0) return 'rupture';
  return ligneARacheter(l, stocks) ? 'bientot' : 'assez';
}

/** La part de la jauge : le stock contre la quantité visée. */
export const partDeLaJauge = (l: Pick<LigneDuStock, 'stock' | 'cible'>): number =>
  l.cible > 0 ? Math.max(0, Math.min(100, (l.stock / l.cible) * 100)) : l.stock > 0 ? 100 : 0;

/** (vente − achat) / vente, en pourcentage ; rien sans les deux prix. */
export const margeDeLaLigne = (l: Pick<LigneDuStock, 'venteXof' | 'achatXof'>): number | undefined =>
  (l.venteXof && l.venteXof > 0 && l.achatXof && l.achatXof > 0 ? Math.round(((l.venteXof - l.achatXof) / l.venteXof) * 100) : undefined);

/** Ce qui est en rayon, au prix de vente : les produits à vendre en stock. */
export const valeurEnRayon = (lignes: readonly LigneDuStock[]): { xof: number; produits: number } => {
  const l = lignes.filter((x) => x.rayon === 'vendre' && x.stock > 0);
  return { xof: l.reduce((t, x) => t + x.stock * (x.venteXof ?? 0), 0), produits: l.length };
};

/* ───────── À regarder ───────── */

export type PointARegarder =
  | { cle: 'sans_fiche'; lignes: LigneDuStock[] }
  | { cle: 'sans_prix_achat'; lignes: LigneDuStock[] }
  | { cle: 'sous_zero'; lignes: LigneDuStock[] }
  | { cle: 'en_double'; nom: string; lignes: LigneDuStock[]; aGarder?: string; aRanger?: string }
  | { cle: 'pas_a_la_caisse'; lignes: LigneDuStock[] }
  | { cle: 'vendu_a_zero'; lignes: LigneDuStock[] }
  | { cle: 'a_perte'; ligne: LigneDuStock; venteXof: number; achatXof: number; ailleurs?: LigneDuStock };

/** Ce qui cloche dans le stock, chaque point avec les lignes qu'il vise. Les
    écrans posent la phrase et le geste ; ici, seulement le constat. */
export function pointsARegarder(lignes: readonly LigneDuStock[]): PointARegarder[] {
  const points: PointARegarder[] = [];
  const vendre = lignes.filter((l) => l.rayon === 'vendre');

  const sansFiche = vendre.filter((l) => l.produit && !l.fiches.length && !l.ficheAilleurs);
  if (sansFiche.length) points.push({ cle: 'sans_fiche', lignes: sansFiche });

  const sansPrix = vendre.filter((l) => l.fiches.length > 0 && l.fiches.some((f) => !(f.prixAchatXof > 0)));
  if (sansPrix.length) points.push({ cle: 'sans_prix_achat', lignes: sansPrix });

  const sousZero = lignes.filter((l) => l.stock < 0);
  if (sousZero.length) points.push({ cle: 'sous_zero', lignes: sousZero });

  /* Le même nom deux fois parmi ce qui se vend. Un produit à la caisse et une
     fiche seule : on sait laquelle garder. Deux produits : elle seule le sait. */
  const parNom = new Map<string, LigneDuStock[]>();
  for (const l of vendre) {
    const n = nomComparable(l.nom);
    if (!n) continue;
    parNom.set(n, [...(parNom.get(n) ?? []), l]);
  }
  const enDouble = new Set<string>();
  for (const groupe of parNom.values()) {
    if (groupe.length < 2) continue;
    groupe.forEach((l) => enDouble.add(l.cle));
    const caisse = groupe.filter((l) => l.produit);
    const seules = groupe.filter((l) => !l.produit);
    points.push({
      cle: 'en_double', nom: groupe[0].nom, lignes: groupe,
      ...(groupe.length === 2 && caisse.length === 1 && seules.length === 1 ? { aGarder: caisse[0].cle, aRanger: seules[0].cle } : {}),
    });
  }

  const pasALaCaisse = vendre.filter((l) => !l.produit && !enDouble.has(l.cle));
  if (pasALaCaisse.length) points.push({ cle: 'pas_a_la_caisse', lignes: pasALaCaisse });

  /* Un article de la Boutique à 0 F est « Bientôt », à dessein. */
  const aZero = vendre.filter((l) => l.produit && !(l.produit.priceXof > 0) && !l.produit.boutique);
  if (aZero.length) points.push({ cle: 'vendu_a_zero', lignes: aZero });

  /* Vendu moins cher qu'acheté : sur la ligne même, ou quand le même nom
     s'achète plus cher dans un autre rayon. */
  const autres = lignes.filter((l) => l.rayon !== 'vendre');
  for (const l of vendre) {
    const vente = l.venteXof ?? 0;
    if (!(vente > 0)) continue;
    if (l.achatXof && l.achatXof > vente) { points.push({ cle: 'a_perte', ligne: l, venteXof: vente, achatXof: l.achatXof }); continue; }
    const n = nomComparable(l.nom);
    const ailleurs = autres.find((a) => nomComparable(a.nom) === n && (a.achatXof ?? 0) > vente);
    if (ailleurs) points.push({ cle: 'a_perte', ligne: l, venteXof: vente, achatXof: ailleurs.achatXof ?? 0, ailleurs });
  }
  return points;
}

/* ───────── L'historique, en mots ───────── */

export const MOUVEMENTS_DITS: Record<TypeMouvement, string> = {
  entree_achat: 'Reçu', sortie_vente: 'Vendu à la caisse', sortie_service: 'Utilisé en soin',
  fabrication: 'Utilisé en fabrication', ajustement: 'Correction', perte: 'Perte',
};

/** Ce que dit une ligne d'historique : le mot du mouvement, puis sa raison. */
export const mouvementDit = (m: Pick<MouvementStock, 'type' | 'note'>): string => {
  const note = (m.note ?? '').trim();
  if (m.type === 'ajustement' && note === 'Inventaire initial') return 'Stock de départ';
  if (m.type === 'ajustement' && /^(Comptage|Inventaire) du /.test(note)) return note;
  return note && (m.type === 'ajustement' || m.type === 'perte') ? `${MOUVEMENTS_DITS[m.type]} · ${note}` : MOUVEMENTS_DITS[m.type];
};

/* ───────── Corriger et compter ───────── */

export const RAISONS_DE_CORRECTION: readonly string[] = ['Vendu hors caisse', 'Abîmé ou perdu', 'Offert', 'Erreur de saisie', 'Reçu sans bon'];
export const RAISON_DE_PERTE = 'Abîmé ou perdu';

/** Un écart en moins dit « abîmé ou perdu » s'écrit comme une perte. */
export const estUnePerte = (raison: string, ecart: number): boolean => raison === RAISON_DE_PERTE && ecart < 0;

/** L'écart d'un comptage : ce qui est compté moins ce que dit le Trône. Rien
    tant que la case est vide : le silence n'est pas un zéro. */
export const ecartDuComptage = (theorique: number, compte: number | null): number | null =>
  (compte === null || !Number.isFinite(compte) ? null : Math.round((compte - theorique) * 1000) / 1000);

export type EtatDuComptage = { ton: 'vide' | 'juste' | 'manque' | 'trop'; mot: string };
export const etatDuComptage = (ecart: number | null): EtatDuComptage => {
  const n = (x: number) => x.toLocaleString('fr-FR');
  if (ecart === null) return { ton: 'vide', mot: 'Pas compté' };
  if (ecart === 0) return { ton: 'juste', mot: 'Juste' };
  return ecart < 0 ? { ton: 'manque', mot: `Il en manque ${n(-ecart)}` } : { ton: 'trop', mot: `${n(ecart)} de trop` };
};

/** Ce que vaut un écart : au prix d'achat, sinon au prix de vente. */
export const valeurDeLEcart = (prix: { achatXof?: number; venteXof?: number }, ecart: number): number =>
  ecart * ((prix.achatXof ?? 0) > 0 ? prix.achatXof! : prix.venteXof ?? 0);

export const noteDuComptage = (jourDit: string, raison: string): string => `Comptage du ${jourDit}${raison.trim() ? ` · ${raison.trim()}` : ''}`;

/** Le jour du dernier comptage écrit au journal de la branche. */
export const dernierComptage = (mouvements: readonly Pick<MouvementStock, 'type' | 'note' | 'date' | 'branchId'>[], branchId: string): string | undefined =>
  mouvements.reduce<string | undefined>((d, m) => (m.branchId === branchId && (m.type === 'ajustement' || m.type === 'perte')
    && /^(Comptage|Inventaire) du /.test(m.note ?? '') && (!d || m.date > d) ? m.date : d), undefined);

/* ───────── Les soins ───────── */

/** Combien de fois chaque prestation a été honorée depuis `depuis` (AAAA-MM-JJ). */
export function prestationsFaites(
  rdvs: readonly { branchId: string; date: string; status: string; serviceIds?: readonly string[] }[],
  branchId: string,
  depuis: string,
): Map<string, number> {
  const fois = new Map<string, number>();
  for (const r of rdvs) {
    if (r.branchId !== branchId || r.status !== 'honoré' || r.date < depuis) continue;
    for (const id of r.serviceIds ?? []) fois.set(id, (fois.get(id) ?? 0) + 1);
  }
  return fois;
}

/** La part du prix que mangent les produits ; rien sans prix. */
export const partDuPrix = (coutXof: number, prixXof: number): number | undefined =>
  (prixXof > 0 ? Math.round((coutXof / prixXof) * 100) : undefined);
