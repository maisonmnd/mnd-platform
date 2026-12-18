import { createStore, useStore } from './store';
import { bindCollection } from './sync';
import { TABLE_DES_CONSULTATIONS, type ConsultationRubis } from './consultations-rubis-pur';

/* LE CARNET DES CONSULTATIONS, SON MAGASIN — 18 décembre 2026 (Rubis, lot 2c).
   La table `consultations_rubis` (0302, le personnel seul) : une ligne par
   tête et par jour, écrite par la Consultation du Trône. Les règles vivent
   dans `consultations-rubis-pur.ts`. */

export const consultationsRubisStore = createStore<ConsultationRubis[]>('mnd_consultations_rubis', []);
export const useConsultationsRubis = () => useStore(consultationsRubisStore);

let liee = false;
/** Relie le magasin à la table. Idempotent. */
export function lieLesConsultationsRubis(): void {
  if (liee) return;
  liee = true;
  bindCollection(consultationsRubisStore, TABLE_DES_CONSULTATIONS);
}

lieLesConsultationsRubis();

/** Pose (ou remplace) la ligne d'une consultation. */
export function noteLaConsultation(c: ConsultationRubis): void {
  consultationsRubisStore.set((prev) => {
    const i = prev.findIndex((x) => x.id === c.id);
    if (i < 0) return [...prev, c];
    const next = prev.slice();
    next[i] = c;
    return next;
  });
}
