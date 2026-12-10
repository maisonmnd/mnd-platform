/* ══ RELIRE LE RENDEZ-VOUS ET SA PIÈCE JUSTE AVANT D'ÉCRIRE — 2 décembre 2026
   Les Portes du paiement, P5 (lot L15). La règle est dans
   `deja-reglee-pur.ts` ; ici, la seule lecture au serveur.

   LECTURE SEULE : le rendez-vous, puis les factures qui le nomment ou qu'il
   nomme. Cinq secondes au plus pour le tout (`DELAI_DE_LA_RELECTURE_MS`),
   comme la place relue à la base (A5). Hors ligne, sans réponse ou sans
   base : `lu: false`, et la Caisse écrit comme avant, en le disant. */
import { supabase } from './supabase';
import type { PieceVue, RdvVu } from './deja-reglee-pur';

export const DELAI_DE_LA_RELECTURE_MS = 5000;

export type RelectureDeLaVente<R extends RdvVu = RdvVu, P extends PieceVue = PieceVue> =
  | { lu: true; rdv: R | null; pieces: P[] }
  | { lu: false; pourquoi: 'sans-base' | 'hors-ligne' };

type Ligne = { id: string; data: unknown };

/** Le rendez-vous et ses pièces, relus au serveur maintenant. */
export async function relisLaVente<R extends RdvVu = RdvVu, P extends PieceVue = PieceVue>(rdvId: string): Promise<RelectureDeLaVente<R, P>> {
  if (!supabase) return { lu: false, pourquoi: 'sans-base' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { lu: false, pourquoi: 'hors-ligne' };
  const sb = supabase;
  const lecture = (async (): Promise<RelectureDeLaVente<R, P>> => {
    const { data: r, error: e1 } = await sb.from('appointments').select('id,data').eq('id', rdvId).maybeSingle();
    if (e1) return { lu: false, pourquoi: 'hors-ligne' };
    const rdv = r ? ({ ...((r as Ligne).data as object), id: (r as Ligne).id } as R) : null;
    /* Les pièces qui le nomment, et celles qu'il nomme (sa pièce, celles de
       ses versements). */
    const nommees = new Set<string>();
    if (rdv?.invoiceId) nommees.add(rdv.invoiceId);
    for (const v of rdv?.payments ?? []) {
      const i = (v as { invoiceId?: unknown }).invoiceId;
      if (typeof i === 'string' && i) nommees.add(i);
    }
    const { data: parLeRdv, error: e2 } = await sb.from('invoices').select('id,data').eq('data->>apptId', rdvId);
    if (e2) return { lu: false, pourquoi: 'hors-ligne' };
    const lignes = new Map<string, Ligne>(((parLeRdv ?? []) as Ligne[]).map((l) => [l.id, l]));
    const manquent = [...nommees].filter((id) => !lignes.has(id));
    if (manquent.length) {
      const { data: autres, error: e3 } = await sb.from('invoices').select('id,data').in('id', manquent);
      if (e3) return { lu: false, pourquoi: 'hors-ligne' };
      for (const l of (autres ?? []) as Ligne[]) lignes.set(l.id, l);
    }
    const pieces = [...lignes.values()].map((l) => ({ ...(l.data as object), id: l.id } as P));
    return { lu: true, rdv, pieces };
  })();
  try {
    const delai = new Promise<RelectureDeLaVente<R, P>>((ok) =>
      setTimeout(() => ok({ lu: false, pourquoi: 'hors-ligne' }), DELAI_DE_LA_RELECTURE_MS));
    return await Promise.race([lecture.catch((): RelectureDeLaVente<R, P> => ({ lu: false, pourquoi: 'hors-ligne' })), delai]);
  } catch {
    return { lu: false, pourquoi: 'hors-ligne' };
  }
}

/* ══ RELIRE UNE PIÈCE SEULE — 10 décembre 2026 (les Portes du paiement, V4) ══
   Le reste d'une facture sans rendez-vous s'encaisse dans la vente de la
   Caisse (`/caisse?facture=`). La garde L15 vaut pour elle aussi : juste
   avant d'écrire, la pièce se relit au serveur, et un versement arrivé
   pendant la vente (un autre poste, la page « Régler », Ma Couronne) ferme
   le bouton. Même délai, même lecture seule, même repli que `relisLaVente`. */
export type RelectureDeLaPiece<P extends PieceVue = PieceVue> =
  | { lu: true; piece: P | null }
  | { lu: false; pourquoi: 'sans-base' | 'hors-ligne' };

export async function relisLaPieceSeule<P extends PieceVue = PieceVue>(pieceId: string): Promise<RelectureDeLaPiece<P>> {
  if (!supabase) return { lu: false, pourquoi: 'sans-base' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { lu: false, pourquoi: 'hors-ligne' };
  const sb = supabase;
  const lecture = (async (): Promise<RelectureDeLaPiece<P>> => {
    const { data, error } = await sb.from('invoices').select('id,data').eq('id', pieceId).maybeSingle();
    if (error) return { lu: false, pourquoi: 'hors-ligne' };
    const piece = data ? ({ ...((data as Ligne).data as object), id: (data as Ligne).id } as P) : null;
    return { lu: true, piece };
  })();
  try {
    const delai = new Promise<RelectureDeLaPiece<P>>((ok) =>
      setTimeout(() => ok({ lu: false, pourquoi: 'hors-ligne' }), DELAI_DE_LA_RELECTURE_MS));
    return await Promise.race([lecture.catch((): RelectureDeLaPiece<P> => ({ lu: false, pourquoi: 'hors-ligne' })), delai]);
  } catch {
    return { lu: false, pourquoi: 'hors-ligne' };
  }
}
