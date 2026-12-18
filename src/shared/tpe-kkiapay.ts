import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { recuDuRegistre, FENETRE_DES_AUTRES_MIN, FENETRE_DU_TPE_MIN, PREFIXE_DE_L_AUTRE_DU_TPE, type RecuDuTpe, type VerdictDeLaReference } from './tpe-kkiapay-pur';

/* ══ LE TPE KKIAPAY, CÔTÉ TRÔNE — 22 novembre 2026 ════════════════════════
   Voie 1 : les paiements que KkiaPay a signalés (registre `payments`, sans
   cible), relus toutes les six secondes tant que l'encaissement est ouvert.
   Voie 2 : la référence tapée, demandée à KkiaPay par `kkiapay-tpe`.
   Voir tpe-kkiapay-pur.ts. */

const PAS_MS = 6_000;

/** Les paiements du TPE des trois dernières heures, et les « autres montants »
    des TPE de poche de la journée (le personnel lit le
    registre : RLS `is_staff`). Vide hors ligne, ou tant que `actif` est faux. */
export function useRecusDuTpe(actif: boolean): { recus: RecuDuTpe[]; lu: boolean } {
  const [recus, setRecus] = useState<RecuDuTpe[]>([]);
  const [lu, setLu] = useState(false);
  useEffect(() => {
    if (!actif || !supabase) return;
    const sb = supabase;
    let vivant = true;
    const lis = async () => {
      const depuis = new Date(Date.now() - FENETRE_DU_TPE_MIN * 60_000).toISOString();
      /* Les « autres montants » des TPE de poche (lot 2b) : toute la journée. */
      const depuisLesAutres = new Date(Date.now() - FENETRE_DES_AUTRES_MIN * 60_000).toISOString();
      const [{ data, error }, autres] = await Promise.all([
        sb.from('payments').select('id, branch_id, data')
          .eq('data->>provider', 'kkiapay').gte('data->>at', depuis).limit(50),
        sb.from('payments').select('id, branch_id, data')
          .eq('data->>provider', 'kkiapay').like('data->>partnerId', `${PREFIXE_DE_L_AUTRE_DU_TPE}%`).gte('data->>at', depuisLesAutres).limit(50),
      ]);
      if (!vivant || error) return;
      const vus = new Set<string>();
      setRecus([...(data ?? []), ...(autres.data ?? [])].map(recuDuRegistre)
        .filter((r): r is RecuDuTpe => !!r && !vus.has(r.ref) && !!vus.add(r.ref)));
      setLu(true);
    };
    void lis();
    const minuterie = setInterval(() => { void lis(); }, PAS_MS);
    return () => { vivant = false; clearInterval(minuterie); };
  }, [actif]);
  return { recus, lu };
}

/** LES TRANSACTIONS KKIAPAY QU'UN CRÉDIT A RÉSERVÉES AU SERVEUR — 17 décembre
    2026 (Portes, vague C, 0299) : une échéance, une carte cadeau, un avoir
    versé n'ont pas de pièce où porter leur trace ; leur référence est gardée
    dans `references_kkiapay` (lisible par l'équipe), sous sa forme
    normalisée. Celles des dernières vingt-cinq heures (la fenêtre des
    « autres montants », et une marge), relues toutes les trente secondes
    tant que `actif`. Vide hors ligne, ou avant 0299 (la table n'existe pas :
    rien ne change alors, le serveur refusera de toute façon). */
const PAS_DES_RESERVATIONS_MS = 30_000;
/** « relation absente » : la table n'existe pas encore (PostgREST, ou Postgres). */
const TABLE_ABSENTE = /PGRST205|42P01|does not exist|could not find the table/i;
export function useLesReferencesKkiapayReservees(actif: boolean): ReadonlySet<string> {
  const [refs, setRefs] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!actif || !supabase) return;
    const sb = supabase;
    let vivant = true;
    let minuterie: ReturnType<typeof setInterval> | undefined;
    const lis = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const depuis = new Date(Date.now() - (FENETRE_DES_AUTRES_MIN + 60) * 60_000).toISOString();
      /* Les plus récentes d'abord (m7) : au-delà de 500, ce sont les vieilles qui tombent. */
      const { data, error } = await sb.from('references_kkiapay').select('ref_normalisee').gte('cree_le', depuis)
        .order('cree_le', { ascending: false }).limit(500);
      if (!vivant) return;
      /* LA TABLE ABSENTE (avant 0299, m7) : le relevé se tait, il ne la redemande
         pas toutes les trente secondes. */
      if (error && TABLE_ABSENTE.test(`${(error as { code?: string }).code ?? ''} ${error.message ?? ''}`)) { if (minuterie) clearInterval(minuterie); minuterie = undefined; return; }
      if (error || !Array.isArray(data)) return;
      setRefs(new Set((data as { ref_normalisee?: unknown }[]).map((r) => String(r.ref_normalisee ?? '')).filter(Boolean)));
    };
    minuterie = setInterval(() => { void lis(); }, PAS_DES_RESERVATIONS_MS);
    void lis();
    return () => { vivant = false; if (minuterie) clearInterval(minuterie); };
  }, [actif]);
  return refs;
}

/** La référence demandée à KkiaPay. Hors ligne, ou si la fonction ne répond
    pas : `injoignable` (la référence se garde et se pointe le soir). */
export async function verifieLaReference(reference: string, branchId: string): Promise<VerdictDeLaReference> {
  if (!supabase) return { ok: false, raison: 'injoignable' };
  try {
    const { data, error } = await supabase.functions.invoke('kkiapay-tpe', { body: { reference, branchId } });
    const d = (data ?? null) as (VerdictDeLaReference & { version?: string }) | null;
    if (d && typeof d.ok === 'boolean') {
      if (d.ok) return { ok: true, ref: d.ref, montantXof: Number(d.montantXof) || 0, fraisXof: Number(d.fraisXof) || 0, ...(d.source ? { source: d.source } : {}) };
      return { ok: false, raison: d.raison, ...(d.statut ? { statut: d.statut } : {}) };
    }
    /* Un 403 arrive en erreur : la réponse porte encore sa raison. */
    const ctx = (error as { context?: Response } | null)?.context;
    if (ctx && typeof ctx.json === 'function') {
      const lu = await ctx.json().catch(() => null) as { raison?: string } | null;
      if (lu?.raison === 'refusee') return { ok: false, raison: 'refusee' };
      if (lu?.raison === 'mal-formee') return { ok: false, raison: 'mal-formee' };
    }
    return { ok: false, raison: 'injoignable' };
  } catch {
    return { ok: false, raison: 'injoignable' };
  }
}
