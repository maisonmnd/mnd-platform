/* ══ DEMANDER À LA BASE AVANT D'ÉCRIRE — 1er décembre 2026 (audit A5) ════
   Le comptoir écrit d'abord sur son poste (`poseUnRendezVous`, le magasin
   qui se synchronise ensuite) : une place prise depuis un autre poste, par
   Ma Couronne, le site ou Opale, ne se voyait qu'après coup. Avant
   d'écrire, le poste relit donc à la base ce qui occupe le jour, par la
   fonction que lisent déjà Ma Couronne et le site : `creneaux_occupes`
   (0079, puis 0238 : jamais qui, seulement l'heure, le maître, la durée et
   si la tête est lourde). Lecture seule ; aucune écriture de l'équipe n'est
   refusée par la base pour autant (« Poser quand même » reste au comptoir).

   Hors ligne, ou sans réponse en cinq secondes, le poste décide seul et le
   dit discrètement. Sans base du tout (la Maison en local), rien à dire. */
import { supabase } from './supabase';
import type { CreneauOccupe } from './agenda-pur';

export const DELAI_DE_LA_BASE_MS = 5000;

export type LectureDeLaBase =
  | { lu: true; creneaux: CreneauOccupe[] }
  | { lu: false; pourquoi: 'sans-base' | 'hors-ligne' };

/** Ce que la base tient ce jour-là (ou ces jours-là), relu maintenant. */
export async function litLesPlacesALaBase(branchId: string, du: string, au: string = du): Promise<LectureDeLaBase> {
  if (!supabase) return { lu: false, pourquoi: 'sans-base' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { lu: false, pourquoi: 'hors-ligne' };
  const sb = supabase;
  try {
    const lecture = sb.rpc('creneaux_occupes', { p_branch: branchId, p_du: du, p_au: au });
    const delai = new Promise<{ data: null; error: { message: string } }>((ok) =>
      setTimeout(() => ok({ data: null, error: { message: 'La base ne répond pas.' } }), DELAI_DE_LA_BASE_MS));
    const { data, error } = await Promise.race([lecture, delai]);
    if (error || !Array.isArray(data)) return { lu: false, pourquoi: 'hors-ligne' };
    return { lu: true, creneaux: data as CreneauOccupe[] };
  } catch {
    return { lu: false, pourquoi: 'hors-ligne' };
  }
}

/** La phrase discrète du poste qui a jugé seul. */
export const JUGE_SUR_CE_POSTE = 'Hors ligne : la place a été jugée sur ce poste, sans relire la base.';
