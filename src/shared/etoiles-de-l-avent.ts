import { createStore, useStore } from './store';
import { bindCollection } from './sync';
import { TABLE_DES_ETOILES, type EtoileDeLAvent } from './etoile-de-l-avent-pur';

/* LES ÉTOILES DE L'AVENT, LEUR MAGASIN — 9 décembre 2026.
   La table `etoiles_de_l_avent` (0287) : le Trône y écrit l'Étoile qu'il
   envoie (le personnel, `is_staff()`), la fonction `etoile-de-l-avent` y
   pose la réponse de la cliente (service role). Les règles vivent dans
   `etoile-de-l-avent-pur.ts`. */

export const etoilesStore = createStore<EtoileDeLAvent[]>('mnd_etoiles_de_l_avent', []);
export const useEtoilesDeLAvent = () => useStore(etoilesStore);

let liee = false;
/** Relie le magasin à la table. Idempotent. */
export function lieLesEtoiles(): void {
  if (liee) return;
  liee = true;
  bindCollection(etoilesStore, TABLE_DES_ETOILES);
}

lieLesEtoiles();

/** Écrit une Étoile changée (un geste du personnel : livrée, annulée, une note). */
export function noteLEtoile(e: EtoileDeLAvent): void {
  etoilesStore.set((prev) => prev.map((x) => (x.id === e.id ? e : x)));
}
