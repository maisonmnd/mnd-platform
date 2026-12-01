import { useMemo } from 'react';
import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { CLE_DU_BON_MOMENT, reglageDuBonMoment, type ReglageDuBonMoment } from './la-gamme-au-bon-moment-pur';

/* ── LE RÉGLAGE DE LA GAMME AU BON MOMENT — 1er décembre 2026 (audit B7) ──
   Un document lié (`bindDocument`), une clé : les durées d'usage que la
   direction pose produit par produit, les compagnons (« après tel soin N
   fois, proposer tel autre »), les produits jamais proposés, et l'interrupteur.
   La fonction `regler-la-seance` lit la même clé, avec la clé de service :
   le fauteuil et la page « Régler » proposent la même chose. La règle est
   pure (`la-gamme-au-bon-moment-pur.ts`) ; ici, la prise sur le magasin. */

export const bonMomentStore = createStore<Partial<ReglageDuBonMoment>>(CLE_DU_BON_MOMENT, {});
bindDocument(bonMomentStore, CLE_DU_BON_MOMENT);

/** Le réglage lu (les défauts de la règle quand rien n'est posé), et sa prise. */
export function useReglageDuBonMoment(): [ReglageDuBonMoment, (r: ReglageDuBonMoment) => void] {
  const [brut] = useStore(bonMomentStore);
  /* Relu seulement quand le document change : les propositions du fauteuil
     ne se recalculent pas à chaque frappe dans « Encaisser ». */
  const lu = useMemo(() => reglageDuBonMoment(brut), [brut]);
  return [lu, (r) => bonMomentStore.set({ ...r })];
}
