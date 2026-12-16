import { supabase } from './supabase';
import type { CollecteARanger, EntreeDuRegistre } from './a-ranger-pur';

/* ══ À RANGER CE SOIR, CE QUE LE TRÔNE DEMANDE AU SERVEUR ══════════════════
   Portes du paiement, vague D, 17 décembre 2026. La fonction `a-ranger`
   (verify_jwt) juge le rôle en base ; le Trône ne fait que demander et dire.
   La règle : shared/a-ranger-pur.ts. */

export type ListeARanger = {
  ok: boolean; role?: 'direction' | 'equipe'; luLe?: string;
  registre?: EntreeDuRegistre[]; collectes?: CollecteARanger[]; mtnIllisible?: boolean;
  raison?: string; erreur?: string;
};
export type GesteARanger = {
  ok?: boolean; deja?: boolean; raison?: string; pourquoi?: string; resteXof?: number;
  pieceId?: string; versementXof?: number; resteAuRegistreXof?: number; erreur?: string;
};

const SANS_SERVEUR = 'La fonction a-ranger ne répond pas.';

async function appelle<T extends object>(corps: Record<string, unknown>): Promise<T & { erreur?: string }> {
  if (!supabase) return { erreur: 'Le Trône n’est pas relié à Supabase.' } as T & { erreur?: string };
  try {
    const { data, error } = await supabase.functions.invoke('a-ranger', { body: corps });
    if (error) {
      const ctx = (error as { context?: Response }).context;
      const lu = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
      return { ...(lu ?? {}), erreur: SANS_SERVEUR } as T & { erreur?: string };
    }
    return (data ?? {}) as T & { erreur?: string };
  } catch {
    return { erreur: SANS_SERVEUR } as T & { erreur?: string };
  }
}

export const lisCeQuiEstARanger = (branchId: string, recoitLesSansMaison: boolean) =>
  appelle<ListeARanger>({ action: 'liste', branchId, recoitLesSansMaison });

/** L'équipe pose une part sur la pièce de sa cliente ; la direction tranche (sans la règle de l'équipe). */
export const rangeLaPart = (direction: boolean, registre: string, cle: string, pieceId: string) =>
  appelle<GesteARanger>({ action: direction ? 'trancher' : 'poser', geste: 'ranger', registre, cle, pieceId });

/** « Pas à elle », avec un mot ; un mot vide (la direction seule) lève la marque. */
export const ditPasAElle = (direction: boolean, registre: string, cle: string, mot: string) =>
  appelle<GesteARanger>({ action: direction ? 'trancher' : 'poser', geste: 'pas-a-elle', registre, cle, mot });

/** L'excédent d'une collecte MTN rapprochée : ce qu'il devient (la direction). */
export const trancheLExcedent = (reference: string, mot: string) =>
  appelle<GesteARanger>({ action: 'trancher', geste: 'excedent', reference, mot });
