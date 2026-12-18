/* ══ « ELLE L'A DÉJÀ ENVOYÉ » : LA RÉFÉRENCE MTN AU SERVEUR — 2 décembre 2026
   Les Portes du paiement, lot L12. La règle est dans `reference-mtn-pur.ts` ;
   ici, seulement l'appel aux deux fonctions de la base (migration 0281) :
     · `reserveLaReference` AVANT d'écrire le versement : le serveur tranche
       (une référence prise par un autre versement, ou celle d'un règlement
       par MTN déjà posé, est refusée, avec la pièce qui la porte) ;
     · `libereLaReference` quand l'écriture de la pièce échoue : la
       référence redevient libre (seulement celle qu'on a réservée soi-même,
       et jamais celle d'un versement déjà écrit).
   HORS LIGNE, rien ne se garde ni ne se rejoue : l'appel rend « hors-ligne »,
   et l'écran n'offre plus que le mot (la ligne se pointera le soir). Une
   référence ne se réserve qu'au moment où l'argent s'encaisse.
   Pour le pointage du soir (L14) : `lesReservationsDesVersements` (une
   ligne ne se tient pour prouvée que si le serveur porte SA référence) et
   `lesReferencesEnSuspens` (réservées, jamais écrites). */
import { supabase } from './supabase';
import { estHorsLigne } from './appels-en-attente';
import { normaliseLaReference, referencePlausible, verdictDuServeur, type ReservationsMtn, type VerdictDuServeur } from './reference-mtn-pur';

export type IssueDeLaReservation =
  | VerdictDuServeur
  /** Pas de réseau : l'écran n'offre que le mot. */
  | { ok: false; raison: 'hors-ligne' }
  /** La migration 0281 n'est pas encore passée : comme hors ligne, le mot seul. */
  | { ok: false; raison: 'absente' }
  /** Le serveur a répondu une erreur : elle se dit telle quelle. `delai` :
      il n'a pas répondu à temps (il a pu réserver quand même). */
  | { ok: false; raison: 'serveur'; erreur: string; delai?: true };

/** LA RÉSERVATION ATTEND LE SERVEUR CINQ SECONDES AU PLUS (contre-relecture
    du 3 décembre 2026), comme la garde de la vente (L15) : au-delà, le mot
    seul, comme hors ligne. Sans borne, une réponse tardive (le réseau de
    Cotonou) posait une part dans la vente suivante. */
export const DELAI_DE_LA_RESERVATION_MS = 5000;

/** Une promesse, ou `sinon` passé `ms` millisecondes. */
export function auPlus<T>(p: Promise<T>, ms: number, sinon: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const t = setTimeout(() => resolve(sinon), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(sinon); });
  });
}

/** Le serveur a peut-être réservé la référence pour ce versement : réservée,
    ou sa réponse n'est pas venue à temps. Elle se libère si la vente est
    abandonnée. */
export const peutEtreReservee = (v: IssueDeLaReservation): boolean => v.ok || (v.raison === 'serveur' && 'delai' in v && v.delai === true);

const absente = (m: string): boolean => /could not find the function|PGRST202|does not exist/i.test(m);

async function appelle(nom: string, params: Record<string, unknown>): Promise<IssueDeLaReservation> {
  if (!supabase) return { ok: false, raison: 'hors-ligne' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, raison: 'hors-ligne' };
  try {
    const { data, error } = await supabase.rpc(nom, params);
    if (error) {
      if (estHorsLigne(error)) return { ok: false, raison: 'hors-ligne' };
      if (absente(error.message ?? '')) return { ok: false, raison: 'absente' };
      return { ok: false, raison: 'serveur', erreur: error.message ?? 'refus du serveur' };
    }
    return verdictDuServeur(data);
  } catch (err) {
    if (estHorsLigne(err)) return { ok: false, raison: 'hors-ligne' };
    return { ok: false, raison: 'serveur', erreur: String((err as { message?: string })?.message ?? err) };
  }
}

/** RÉSERVER LA RÉFÉRENCE pour ce versement, sur cette pièce. Idempotent par
    versement : rejoué, il rend `deja`. Une référence qui ne ressemble à rien
    ne part pas au serveur. Cinq secondes au plus (`DELAI_DE_LA_RESERVATION_MS`). */
export async function reserveLaReference(o: {
  ref: string; versementId: string; pieceId: string; lue: 'capture' | 'tapee'; branchId?: string;
}, delaiMs: number = DELAI_DE_LA_RESERVATION_MS): Promise<IssueDeLaReservation> {
  if (!referencePlausible(o.ref)) return { ok: false, raison: 'illisible' };
  return auPlus(appelle('reserve_la_reference_mtn', {
    p_ref: normaliseLaReference(o.ref), p_versement_id: o.versementId, p_piece_id: o.pieceId, p_lue: o.lue, p_branch_id: o.branchId ?? null,
  }), delaiMs, { ok: false, raison: 'serveur', erreur: 'le serveur n’a pas répondu à temps', delai: true });
}

/** LIBÉRER LA RÉFÉRENCE d'un versement qui ne s'est pas écrit. */
export async function libereLaReference(versementId: string): Promise<IssueDeLaReservation> {
  return appelle('libere_la_reference_mtn', { p_versement_id: versementId });
}

/* ── POUR LE POINTAGE DU SOIR (lot L14) ─────────────────────────────────── */

const PAR_PAQUET = 150;

/** LES RÉSERVATIONS DE CES VERSEMENTS, lues dans `references_mtn` (lisible
    par l'équipe) : versement → référence normalisée. `null` quand la lecture
    n'a pas pu se faire (hors ligne, base d'avant 0281, refus) : le pointage
    ne tient alors aucune ligne pour prouvée (`etatDuMtnNote` : `a-verifier`). */
export async function lesReservationsDesVersements(versementIds: readonly string[]): Promise<ReservationsMtn | null> {
  const ids = [...new Set(versementIds.filter((x) => typeof x === 'string' && x))];
  const out = new Map<string, string>();
  if (ids.length === 0) return out;
  if (!supabase) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    for (let i = 0; i < ids.length; i += PAR_PAQUET) {
      const { data, error } = await supabase.from('references_mtn').select('ref_normalisee, versement_id').in('versement_id', ids.slice(i, i + PAR_PAQUET));
      if (error || !Array.isArray(data)) return null;
      for (const r of data as { ref_normalisee?: unknown; versement_id?: unknown }[]) {
        if (typeof r.versement_id === 'string' && typeof r.ref_normalisee === 'string') out.set(r.versement_id, r.ref_normalisee);
      }
    }
    return out;
  } catch {
    return null;
  }
}

/** `pieceId` absent : la réservation d'un crédit (une échéance, une carte
    cadeau, un avoir, 0299), qui n'a pas de pièce. */
export type ReferenceEnSuspens = {
  ref: string; versementId: string; pieceId?: string; branchId?: string; lue: 'capture' | 'tapee'; creeLe: string; aVous: boolean;
};

/** LES RÉSERVATIONS EN SUSPENS : réservées depuis plus de `minutes`, jamais
    écrites (`references_mtn_en_suspens`). Celles d'un crédit, sans pièce,
    restent dans la liste (m2 de la contre-relecture de la vague C : elles ne
    se reprennent plus après quinze minutes, la direction les voit). `null`
    sans réponse. */
export async function lesReferencesEnSuspens(minutes = 15): Promise<ReferenceEnSuspens[] | null> {
  if (!supabase) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const { data, error } = await supabase.rpc('references_mtn_en_suspens', { p_minutes: minutes });
    if (error || !Array.isArray(data)) return null;
    return (data as Record<string, unknown>[])
      .filter((r) => typeof r.ref_normalisee === 'string' && typeof r.versement_id === 'string')
      .map((r) => ({
        ref: r.ref_normalisee as string, versementId: r.versement_id as string,
        ...(typeof r.piece_id === 'string' && r.piece_id ? { pieceId: r.piece_id } : {}),
        ...(typeof r.branch_id === 'string' && r.branch_id ? { branchId: r.branch_id } : {}),
        lue: r.lue === 'capture' ? 'capture' as const : 'tapee' as const,
        creeLe: String(r.cree_le ?? ''), aVous: r.a_vous === true,
      }));
  } catch {
    return null;
  }
}
