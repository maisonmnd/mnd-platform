import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { CLE_DE_LA_MEMOIRE_DES_PRIX, MEMOIRE_DES_PRIX_VIDE, gardeLaDecision, memoireAGarder, type DecisionDePrix, type MemoireDesPrix } from './memoire-des-prix-pur';

/* ══ LA MÉMOIRE DES PRIX, GARDÉE — 25 décembre 2026 ═══════════════════════
   Un document partagé du personnel (`documents`, RLS de 0130 : aucune
   migration), comme le journal du bureau. Le personnel la LIT (il voit déjà
   les prix convenus sur une fiche) ; la direction seule y ÉCRIT, par le
   geste « Dire le prix » du bureau d'Opale (le Trône refuse le bouton aux
   autres). Les règles : memoire-des-prix-pur. */
/* La clé en toutes lettres : verifie-cles-uniques lit chaque createStore. */
export const memoireDesPrixStore = createStore<MemoireDesPrix>('mnd_memoire_des_prix', MEMOIRE_DES_PRIX_VIDE);
bindDocument(memoireDesPrixStore, CLE_DE_LA_MEMOIRE_DES_PRIX);
export const useMemoireDesPrix = () => useStore(memoireDesPrixStore);

/** Garder une décision, le ménage au passage. */
export function gardeUneDecisionDePrix(d: DecisionDePrix): void {
  memoireDesPrixStore.set((prev) => gardeLaDecision(memoireAGarder(prev ?? MEMOIRE_DES_PRIX_VIDE, Date.now()), d));
}
