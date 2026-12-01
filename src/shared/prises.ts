import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { prendsLaBoite, rendsLaBoite } from './qui-tient';
import { avecLaPrise, boiteDeLAction, prisePour, sansLaPrise, type PrisesDesActions } from './prises-pur';
import type { Action } from './prochaine-action-pur';

/* ── LES PRISES DES ACTIONS · 1er décembre 2026 ────────────────────────────
   « Je m'en occupe » d'Aujourd'hui (choix C04). Document partagé du
   personnel, sur le modèle de `mnd_qui_tient` : une prise faite à
   l'ordinateur vaut au téléphone et pour toute l'équipe. La RLS de
   `documents` laisse le personnel l'écrire (docs_staff_creer / modifier :
   toute clé hors des listes RH et direction), sans migration.

   Une action « message » écrit dans `mnd_qui_tient`, par la clé de sa boîte :
   c'est la même prise que « Je la prends » des Conversations. */

export const prisesDesActionsStore = createStore<PrisesDesActions>('mnd_prises', {});
export const usePrisesDesActions = () => useStore(prisesDesActionsStore);
bindDocument(prisesDesActionsStore, 'mnd_prises');

/** « Je m'en occupe », ou « Confier à » (la direction) : `nom` la prend,
    `par` fait le geste. */
export function prendsLAction(a: Pick<Action, 'cle' | 'sorte'>, nom: string, par?: string): void {
  const quand = new Date().toISOString();
  const boite = boiteDeLAction(a);
  if (boite) { prendsLaBoite(boite, nom, par, quand); return; }
  const prise = prisePour(nom, quand, par);
  if (!prise) return;
  prisesDesActionsStore.set((prev) => avecLaPrise(prev, a.cle, prise));
}

/** L'action redevient « À attribuer ». */
export function rendsLAction(a: Pick<Action, 'cle' | 'sorte'>): void {
  const boite = boiteDeLAction(a);
  if (boite) { rendsLaBoite(boite); return; }
  prisesDesActionsStore.set((prev) => sansLaPrise(prev, a.cle));
}
