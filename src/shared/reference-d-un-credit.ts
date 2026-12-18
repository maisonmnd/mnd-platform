/* ══ LA RÉFÉRENCE D'UN CRÉDIT, AU SERVEUR — 17 décembre 2026 (Portes, vague C)
   La règle est dans `reference-d-un-credit-pur.ts` ; ici, l'appel aux deux
   fonctions de la base (0299) :
     · `reserveLaReferenceDuCredit` AVANT d'écrire l'échéance, la carte ou le
       dépôt : le serveur tranche (déjà prise par une pièce ou un autre
       crédit, un paiement en ligne, un « Payer par MTN ») ;
     · `libereLaReferenceDuCredit` quand la vente est abandonnée sans que le
       crédit s'écrive : le serveur ne la rend que si le crédit n'est PAS
       écrit, selon son porteur (le contrat, la carte, le registre des avoirs).
   Cinq secondes au plus, comme la référence d'une pièce.

   APRÈS LA CONTRE-RELECTURE (18 décembre 2026) :
     · `libereLaReferenceDuCreditEnFermant` : la page se ferme, la requête
       part avec `keepalive` (le navigateur annule les autres), le jeton lu
       tout de suite dans son tiroir (M2) ;
     · `lesReferencesDUnCreditEnSuspens` : la liste de la direction, MTN et
       KkiaPay, pour la carte « À ranger ce soir » (M2). */
import { adresseDuRest, cleAnonyme, cleDeSession, supabase } from './supabase';
import { estHorsLigne } from './appels-en-attente';
import { auPlus, DELAI_DE_LA_RESERVATION_MS } from './reference-mtn';
import {
  lesReferencesEnSuspensLues, referenceGardee, referenceLisible, verdictDuCredit,
  type Fournisseur, type IssueDuCredit, type PorteurDuCredit, type ReferenceDUnCreditEnSuspens,
} from './reference-d-un-credit-pur';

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

/** Le jeton de la session, lu TOUT DE SUITE dans le tiroir de supabase-js :
    la page se ferme, rien ne s'attend (`getSession` est asynchrone). Les
    anciennes versions l'enveloppaient dans `currentSession`. */
function jetonLuToutDeSuite(): string | null {
  if (!cleDeSession) return null;
  try {
    const brut = JSON.parse(localStorage.getItem(cleDeSession) ?? 'null') as Record<string, unknown> | null;
    const s = (brut && (brut.currentSession as Record<string, unknown> | undefined)) ?? brut;
    const j = s?.access_token;
    return typeof j === 'string' && j ? j : null;
  } catch {
    return null;
  }
}

/** LIBÉRER EN FERMANT LA PAGE (M2) : `keepalive` laisse la requête finir
    quand l'onglet se ferme ou se recharge ; le serveur juge comme toujours
    (jamais un crédit écrit). Sans jeton ou sans adresse : l'appel ordinaire,
    au mieux. Rend vrai quand la requête est partie avec `keepalive`. */
export function libereLaReferenceDuCreditEnFermant(fournisseur: Fournisseur, versementId: string): boolean {
  const jeton = jetonLuToutDeSuite();
  if (!adresseDuRest || !cleAnonyme || !jeton || typeof fetch !== 'function') {
    void libereLaReferenceDuCredit(fournisseur, versementId);
    return false;
  }
  try {
    void fetch(`${adresseDuRest}/rpc/libere_la_reference_d_un_credit`, {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json', apikey: cleAnonyme, authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ p_fournisseur: fournisseur, p_versement_id: versementId }),
    }).catch(() => undefined);
    return true;
  } catch {
    void libereLaReferenceDuCredit(fournisseur, versementId);
    return false;
  }
}

/** LES RÉFÉRENCES D'UN CRÉDIT EN SUSPENS (M2) : réservées depuis plus de
    quinze minutes et pas écrites, MTN et KkiaPay (la jumelle de
    `lesReferencesEnSuspens`), pour la direction seule (la base ne rend rien
    à une autre personne). `null` sans réponse (hors ligne, avant 0299). */
export async function lesReferencesDUnCreditEnSuspens(minutes = 15): Promise<ReferenceDUnCreditEnSuspens[] | null> {
  if (!supabase) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const { data, error } = await supabase.rpc('references_d_un_credit_en_suspens', { p_fournisseur: null, p_minutes: minutes });
    if (error || !Array.isArray(data)) return null;
    return lesReferencesEnSuspensLues(data);
  } catch {
    return null;
  }
}
