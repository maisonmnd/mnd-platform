import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { avecCestFait, faitesAGarder, sansCestFait, type ActionsFaites } from './actions-faites-pur';
import type { Action } from './prochaine-action-pur';

/* ── « C'EST FAIT » · 2 décembre 2026 ─────────────────────────────────────
   Les lignes d'Aujourd'hui rangées d'un toucher (voir actions-faites-pur).
   Document partagé du personnel, sur le modèle de `mnd_prises` : rangée à
   l'ordinateur, la ligne quitte aussi le téléphone et toute l'équipe. La RLS
   de `documents` laisse le personnel l'écrire (docs_staff_creer / modifier,
   0130 : toute clé hors des listes RH), sans migration. */

export const actionsFaitesStore = createStore<ActionsFaites>('mnd_actions_faites', {});
export const useActionsFaites = () => useStore(actionsFaitesStore);
bindDocument(actionsFaitesStore, 'mnd_actions_faites');

/** « C'est fait » : `par` le dit. Le ménage des vieilles marques se fait au passage. */
export function cestFait(a: Pick<Action, 'cle' | 'sorte' | 'quoi' | 'detail' | 'depuis'>, par?: string): void {
  const maintenant = Date.now();
  actionsFaitesStore.set((prev) => avecCestFait(faitesAGarder(prev, maintenant), a, new Date(maintenant).toISOString(), par));
}

/** « Annuler » : la ligne revient. */
export function pasEncoreFait(cle: string): void {
  actionsFaitesStore.set((prev) => sansCestFait(prev, cle));
}
