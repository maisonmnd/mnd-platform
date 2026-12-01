/* ══ LE CONTEXTE DE L'ÉCRAN · 1er décembre 2026 ═══════════════════════════
   « Créer » suit l'écran (choix C03) : depuis une fiche, un rendez-vous ou une
   demande naît avec la cliente déjà remplie ; depuis une demande, un devis
   reprend la cliente et l'offre. L'écran ouvert DÉCLARE ce qu'il montre ;
   le menu Créer le LIT. Rien n'est gardé : quitter l'écran efface tout. */
import { useEffect, useSyncExternalStore } from 'react';
import type { Offre } from '../../../shared/prochaine-action-pur';

export type ContexteDeLEcran = {
  clientId?: string;
  /** Le prénom de la cliente, pour le libellé (« Un rendez-vous pour Fifamè »). */
  prenom?: string;
  dossierId?: string;
  offre?: Offre;
  devisId?: string;
  serviceIds?: string[];
  /** Lot 1 (1er décembre 2026) : le jour que Rendez-vous regarde (AAAA-MM-JJ) ;
      « Créer › Rendez-vous » s'ouvre à ce jour. */
  jour?: string;
};

let courant: ContexteDeLEcran = {};
const ecoutes = new Set<() => void>();
const prevenir = () => ecoutes.forEach((f) => f());

/** À appeler par l'écran qui montre une cliente, une demande ou un devis.
    `null` ne déclare rien (l'écran n'a pas encore sa cliente). */
export function useDeclareLeContexte(c: ContexteDeLEcran | null): void {
  const cle = c ? JSON.stringify(c) : '';
  useEffect(() => {
    if (!cle) return undefined;
    const ce = JSON.parse(cle) as ContexteDeLEcran;
    courant = ce;
    prevenir();
    return () => {
      if (courant === ce) { courant = {}; prevenir(); }
    };
  }, [cle]);
}

export function useContexteDeLEcran(): ContexteDeLEcran {
  return useSyncExternalStore(
    (f) => { ecoutes.add(f); return () => { ecoutes.delete(f); }; },
    () => courant,
    () => courant,
  );
}
