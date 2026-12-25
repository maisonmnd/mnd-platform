import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { faitsAGarderDuBureau, type DemandeALEquipeLue, type FaitDOpaleLu } from './bureau-d-opale-pur';

/* ══ LE BUREAU D'OPALE · SA MÉMOIRE AU TRÔNE — 25 décembre 2026 ═══════════
   Deux documents partagés du personnel, sur le modèle de `mnd_actions_faites`
   (la RLS de `documents` laisse le personnel écrire toute clé hors des listes
   RH, 0130 : aucune migration) :
   · `mnd_bureau_demandes` : ce qu'Opale a demandé à l'équipe pour un
     rendez-vous passé sans état, et la réponse quand elle est venue (par
     WhatsApp, lot serveur ; ou au Trône, par le rendez-vous lui-même) ;
   · `mnd_bureau_faits` : le journal du bureau, ce qu'Opale ou la direction a
     fait sur chaque dossier (« Facture MND-… émise à 45 000 F »), référencé
     par la clé du dossier, pour que la carte le dise.
   Le ménage se fait au passage : rien au-delà de l'horizon (120 jours). */

export type FaitDuBureau = FaitDOpaleLu & { par?: string };

export const bureauDemandesStore = createStore<DemandeALEquipeLue[]>('mnd_bureau_demandes', []);
export const useBureauDemandes = () => useStore(bureauDemandesStore);
bindDocument(bureauDemandesStore, 'mnd_bureau_demandes');

export const bureauFaitsStore = createStore<FaitDuBureau[]>('mnd_bureau_faits', []);
export const useBureauFaits = () => useStore(bureauFaitsStore);
bindDocument(bureauFaitsStore, 'mnd_bureau_faits');

/** « Ce rendez-vous a-t-il eu lieu ? » : la question est notée, une fois par rendez-vous. */
export function demandeALEquipe(rdvId: string): boolean {
  if (bureauDemandesStore.get().some((d) => d.rdvId === rdvId)) return false;
  const le = new Date().toISOString();
  bureauDemandesStore.set((prev) => [...faitsAGarderDuBureau(prev, Date.now()), { rdvId, le }]);
  return true;
}

/** La réponse de l'équipe, d'où qu'elle vienne. */
export function repondALaDemande(rdvId: string, reponse: NonNullable<DemandeALEquipeLue['reponse']>): void {
  const repondueLe = new Date().toISOString();
  bureauDemandesStore.set((prev) => prev.map((d) => (d.rdvId === rdvId && !d.reponse ? { ...d, reponse, repondueLe } : d)));
}

/** Une ligne du journal : ce qui vient d'être fait sur un dossier. Jamais un nom de cliente : la référence suffit. */
export function noteLeFaitDuBureau(reference: string, dit: string, par?: string): void {
  const le = new Date().toISOString();
  bureauFaitsStore.set((prev) => [...faitsAGarderDuBureau(prev, Date.now()), { reference, le, dit, ...(par ? { par } : {}) }]);
}
