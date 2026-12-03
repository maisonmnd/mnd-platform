import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { avecLObjectifDeLEquipe, type ObjectifsDeLEquipe } from './l-equipe-voit-son-mois-pur';

/* ── L'OBJECTIF MONTRÉ À L'ÉQUIPE — 3 décembre 2026 (audit B15) ──────────
   La direction le pose dans Mon mois, pour sa branche et pour le mois ; sans
   lui, l'équipe voit l'objectif du mois des Prévisions (`mnd_objectifs_du_mois`),
   et sans l'un ni l'autre, rien ne s'affiche (`objectifDeLEquipe`,
   shared/l-equipe-voit-son-mois-pur). Document lu de toute l'équipe, sous les
   règles `docs_staff_*` de 0130, comme celui des Prévisions. */

export const objectifDeLEquipeStore = createStore<ObjectifsDeLEquipe>('mnd_objectif_de_l_equipe', {});
export const useObjectifDeLEquipe = () => useStore(objectifDeLEquipeStore);
bindDocument(objectifDeLEquipeStore, 'mnd_objectif_de_l_equipe');

/** Pose l'objectif de l'équipe pour une branche et un mois : `xof` > 0 le
    montre, 0 le tait ce mois-ci, `null` rend la parole aux Prévisions. */
export function fixeLObjectifDeLEquipe(branchId: string, mk: string, xof: number | null): void {
  objectifDeLEquipeStore.set((prev) => avecLObjectifDeLEquipe(prev, branchId, mk, xof));
}
