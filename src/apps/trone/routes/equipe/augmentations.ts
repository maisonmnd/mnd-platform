import { createStore, uid, useStore } from '../../../../shared/store';
import { bindDocument } from '../../../../shared/sync';
import { salaireDeBaseDuMois, type Augmentation } from '../../../../shared/personnel-pur';

/* ══ LES AUGMENTATIONS — 9 décembre 2026 ════════════════════════════════

   « Augmenter le salaire » ne laissait aucune trace : on changeait « Salaire
   de base » dans la fiche, et personne ne pouvait dire depuis quand ni
   d'où. Désormais une augmentation S'ÉCRIT (d'où, vers où, à partir de
   quand), prépare un AVENANT au dossier, et le bulletin l'applique à sa date
   d'effet même si l'avenant attend encore une signature (choix 2 du
   9 décembre). La fiche garde le salaire d'aujourd'hui ; ce registre garde
   l'histoire. `salaireDeBaseDuMois` (personnel-pur) relit les deux.

   staffId → liste. La base la réserve au souverain : `mnd_augmentations`
   entre dans `cles_rh_privees()` (migration 0288), comme les primes et les
   retenues ; sans cette migration, un salaire se lirait du personnel. */

export const augmentationsStore = createStore<Record<string, Augmentation[]>>('mnd_augmentations', {});
bindDocument(augmentationsStore, 'mnd_augmentations');
export const useAugmentations = () => useStore(augmentationsStore);

const enListe = (v: unknown): Augmentation[] => (Array.isArray(v) ? (v as Augmentation[]).filter((x) => x && typeof x === 'object') : []);

export const augmentationsDe = (tout: Record<string, Augmentation[]> | undefined, staffId: string): Augmentation[] =>
  enListe(tout?.[staffId]).slice().sort((a, b) => b.effetLe.localeCompare(a.effetLe));

/** LE SALAIRE DE BASE D'UNE PERSONNE POUR UN MOIS (16 décembre 2026). La
    fiche porte le DERNIER salaire décidé : dès qu'une augmentation est
    inscrite pour janvier, `salaireXof` dit déjà janvier. Tout écran qui lit
    un salaire pour un mois (le net estimé, le bulletin PDF, le détail
    annuel, le salaire journalier d'une retenue, la part d'un prêt, le solde
    de tout compte) passe par ici, comme le run de paie. Sans le registre
    (un compte qui ne le lit pas), la fiche fait foi. */
export const baseDuMoisDe = (
  m: { id: string; salaireXof?: number }, tout: Record<string, Augmentation[]> | undefined, mois: string,
): number => salaireDeBaseDuMois(m.salaireXof ?? 0, augmentationsDe(tout, m.id), mois);

export function inscrisUneAugmentation(o: {
  staffId: string; deXof: number; aXof: number; effetLe: string; note?: string; avenantId?: string; par: string;
}): Augmentation {
  const a: Augmentation = {
    id: `aug-${uid()}`, deXof: o.deXof, aXof: o.aXof, effetLe: o.effetLe.slice(0, 10),
    ...(o.note?.trim() ? { note: o.note.trim() } : {}), ...(o.avenantId ? { avenantId: o.avenantId } : {}),
    creeLe: new Date().toISOString(), par: o.par,
  };
  augmentationsStore.set((prev) => ({ ...(prev ?? {}), [o.staffId]: [...enListe(prev?.[o.staffId]), a] }));
  return a;
}

export function retireUneAugmentation(staffId: string, id: string): void {
  augmentationsStore.set((prev) => ({ ...(prev ?? {}), [staffId]: enListe(prev?.[staffId]).filter((a) => a.id !== id) }));
}
