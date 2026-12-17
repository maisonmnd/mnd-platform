/* ══ LA RÉFÉRENCE D'UN CRÉDIT, AU SERVEUR — 17 décembre 2026 (Portes, vague C)
   La règle est dans `reference-d-un-credit-pur.ts` ; ici, l'appel aux deux
   fonctions de la base (0299) :
     · `reserveLaReferenceDuCredit` AVANT d'écrire l'échéance, la carte ou le
       dépôt : le serveur tranche (déjà prise par une pièce ou un autre
       crédit, un paiement en ligne, un « Payer par MTN ») ;
     · `libereLaReferenceDuCredit` quand la vente est abandonnée sans que le
       crédit s'écrive : le serveur ne la rend que si le crédit n'est PAS
       écrit, selon son porteur (le contrat, la carte, le registre des avoirs).
   Cinq secondes au plus, comme la référence d'une pièce. */
import { supabase } from './supabase';
import { estHorsLigne } from './appels-en-attente';
import { auPlus, DELAI_DE_LA_RESERVATION_MS } from './reference-mtn';
import { referenceGardee, referenceLisible, verdictDuCredit, type Fournisseur, type IssueDuCredit, type PorteurDuCredit } from './reference-d-un-credit-pur';

const absente = (m: string): boolean => /could not find the function|PGRST202|does not exist/i.test(m);

async function appelle(nom: string, params: Record<string, unknown>): Promise<IssueDuCredit> {
  if (!supabase) return { ok: false, raison: 'hors-ligne' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, raison: 'hors-ligne' };
  try {
    const { data, error } = await supabase.rpc(nom, params);
    if (error) {
      if (estHorsLigne(error)) return { ok: false, raison: 'hors-ligne' };
      if (absente(error.message ?? '')) return { ok: false, raison: 'absente' };
      return { ok: false, raison: 'serveur', erreur: error.message ?? 'refus du serveur' };
    }
    return verdictDuCredit(data);
  } catch (err) {
    if (estHorsLigne(err)) return { ok: false, raison: 'hors-ligne' };
    return { ok: false, raison: 'serveur', erreur: String((err as { message?: string })?.message ?? err) };
  }
}

/** RÉSERVER la référence de ce crédit. Idempotent par versement : rejouée,
    elle rend `deja`. Une référence illisible ne part pas au serveur. */
export async function reserveLaReferenceDuCredit(o: PorteurDuCredit & {
  fournisseur: Fournisseur; ref: string; lue: 'capture' | 'tapee' | 'recu'; branchId?: string;
}, delaiMs: number = DELAI_DE_LA_RESERVATION_MS): Promise<IssueDuCredit> {
  if (!referenceLisible(o.fournisseur, o.ref)) return { ok: false, raison: 'illisible' };
  return auPlus(appelle('reserve_la_reference_d_un_credit', {
    p_fournisseur: o.fournisseur, p_ref: referenceGardee(o.fournisseur, o.ref), p_porteur: o.porteur, p_porteur_id: o.porteurId,
    p_versement_id: o.versementId, p_lue: o.lue, p_branch_id: o.branchId ?? null,
  }), delaiMs, { ok: false, raison: 'serveur', erreur: 'le serveur n’a pas répondu à temps', delai: true });
}

/** LIBÉRER la référence d'un crédit qui ne s'est pas écrit. */
export async function libereLaReferenceDuCredit(fournisseur: Fournisseur, versementId: string): Promise<IssueDuCredit> {
  return appelle('libere_la_reference_d_un_credit', { p_fournisseur: fournisseur, p_versement_id: versementId });
}
