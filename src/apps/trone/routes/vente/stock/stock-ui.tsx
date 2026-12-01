/* ══ LE STOCK SIMPLIFIÉ — les pièces communes — 1er décembre 2026 ══════════
   Ce que Le stock, Compter et Les soins partagent : la lecture du stock de la
   branche (une ligne par produit, `le-stock-pur`), la pastille d'état, la
   jauge, et les deux gestes qui touchent à la fois la Gamme et les fiches. */
import { useMemo } from 'react';
import { useBranch } from '../../../../../shared/branches';
import { fmtMoney } from '../../../../../shared/currency';
import { uid } from '../../../../../shared/store';
import { productsStore, useCategories, useProducts, type CatalogCategory } from '../../../../../shared/catalog';
import {
  CATEGORIES_SANS_FICHE, litQuantite, produitsStockStore, stocksParProduit, useMouvementsStock, useProduitsStock,
  type ProduitStock,
} from '../../../../../shared/stock';
import { ETATS_DITS, lignesDuStock, partDeLaJauge, type EtatDuStock, type LigneDuStock } from '../../../../../shared/le-stock-pur';
import { frDay, todayISO } from '../../clients/_shared';

/* Les dates de la Maison, pas celles d'UTC. */
export const jour = todayISO;
export const frJour = frDay;

/** Une quantité ou un prix tapé : « 1 900 » vaut 1900, vide vaut 0. */
export const nombre = (s: string): number => Math.round(litQuantite(s) || 0);
export const quantiteDite = (n: number): string => n.toLocaleString('fr-FR');
/** L'unité, accordée : « 5 pièces », « 1 flacon ». Une unité qui n'est pas un
    mot (« 100 ml ») reste telle qu'elle est écrite. */
export const uniteDite = (n: number, unite: string): string =>
  (Math.abs(n) > 1 && /^\p{L}+$/u.test(unite) && !/[sxz]$/i.test(unite) ? `${unite}s` : unite);

/** Les lignes de la Gamme : celles qui portent des produits, jamais des rituels. */
const LIGNES_FONDATRICES = ['home-rituals', 'meches'];
export const estLigneDeGamme = (c: CatalogCategory): boolean =>
  (c.produits === true || LIGNES_FONDATRICES.includes(c.id)) && !CATEGORIES_SANS_FICHE.includes(c.id);
export const estLigneFondatrice = (id: string): boolean => LIGNES_FONDATRICES.includes(id);

/** Le stock de la branche, lu une fois pour tout l'écran. */
export function useLeStock() {
  const { branch, currency } = useBranch();
  const [gamme] = useProducts();
  const [fiches] = useProduitsStock();
  const [mouvements] = useMouvementsStock();
  const [categories] = useCategories();
  const stocks = useMemo(() => stocksParProduit(mouvements), [mouvements]);
  const lignes = useMemo(
    () => lignesDuStock({ gamme, fiches, stocks, categories, branchId: branch.id, sansFiche: CATEGORIES_SANS_FICHE }),
    [gamme, fiches, stocks, categories, branch.id],
  );
  const lignesDeGamme = useMemo(() => categories.filter(estLigneDeGamme).sort((a, b) => a.order - b.order), [categories]);
  return { branch, currency, gamme, fiches, mouvements, categories, lignesDeGamme, stocks, lignes, f: (x: number) => fmtMoney(x, currency) };
}
export type LeStockLu = ReturnType<typeof useLeStock>;

export function Etat({ etat }: { etat: EtatDuStock }) {
  return <span className={`trv-stk-etat trv-stk-etat--${etat}`}>{ETATS_DITS[etat]}</span>;
}

export function Jauge({ ligne, etat }: { ligne: Pick<LigneDuStock, 'stock' | 'cible'>; etat: EtatDuStock }) {
  return <span className={`trv-stk-jauge trv-stk-jauge--${etat}`} aria-hidden="true"><i style={{ width: `${partDeLaJauge(ligne)}%` }} /></span>;
}

/** Une fiche à vendre qui n'était pas à la caisse y entre : son produit de la
    Gamme naît à son nom et à son prix, et la fiche s'y lie. Le compteur du
    produit suit le journal (le miroir de `stock.ts`). */
export function mettreEnVente(fiche: ProduitStock, prixXof: number, categoryId: string): string {
  const id = `pr-${uid()}`;
  productsStore.set((prev) => [...prev, {
    id, categoryId, name: fiche.nom, priceXof: Math.max(0, Math.round(prixXof)), stock: 0,
    order: prev.filter((p) => p.categoryId === categoryId).reduce((m, p) => Math.max(m, p.order), 0) + 1,
  }]);
  produitsStockStore.set((prev) => prev.map((p) => (p.id === fiche.id ? { ...p, catalogProductId: id } : p)));
  return id;
}

/** Un produit sort de la vente : la caisse et Ma Couronne ne le proposent
    plus. Ses fiches restent au stock, leur historique avec elles. */
export function retirerDeLaVente(produitId: string): void {
  produitsStockStore.set((prev) => (prev.some((p) => p.catalogProductId === produitId)
    ? prev.map((p) => (p.catalogProductId === produitId ? { ...p, catalogProductId: undefined } : p))
    : prev));
  productsStore.set((prev) => prev.filter((p) => p.id !== produitId));
}
