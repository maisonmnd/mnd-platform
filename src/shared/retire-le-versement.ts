/* ══ RETIRER UN VERSEMENT DU SERVEUR, PAR UNE VOIE NOMMÉE — 2 décembre 2026
   Les Portes du paiement, P5 (lot L15), validé par Yéman : « retirer un
   versement en ligne : la direction seule, avec un motif ».

   Un versement posé par le serveur (la page « Régler » et sa porte, MTN,
   FedaPay) ne se retire plus en réécrivant la pièce depuis un poste : la
   synchronisation le rendrait (les versements se réunissent par identifiant,
   `fusion-des-champs`), et la garde en base à venir (lot L16) le remettra.
   Il passe par `retire_le_versement` (migration 0282) : la direction seule,
   un motif obligatoire, la trace du retrait sur la pièce.

   UNE CLÉ DU SERVEUR se reconnaît à son préfixe (`kkia-`, `mtn-`) ou à sa
   présence dans la trace en ligne de la pièce (`reglementsEnLigne`) : ainsi
   FedaPay est reconnu par sa trace, sans nommer son préfixe (D3 attend).
   Les versements du comptoir (`pay-…`, `ip-…`) gardent leur chemin. */
import { supabase } from './supabase';
import { appliqueCommeLeDirect, repereDuDirect } from './sync';

/** Le versement `cle` de cette pièce vient-il du serveur ? */
export function estUneCleDuServeur(piece: { reglementsEnLigne?: readonly { id?: unknown }[] | null } | null | undefined, cle: string): boolean {
  const c = String(cle ?? '').trim();
  if (!c) return false;
  if (/^(kkia|mtn)-/.test(c)) return true;
  return (Array.isArray(piece?.reglementsEnLigne) ? piece!.reglementsEnLigne! : []).some((r) => typeof r?.id === 'string' && r.id === c);
}

export type RetraitDuVersement =
  | { ok: true; deja: boolean }
  | { ok: false; dit: string };

const RAISONS: Record<string, string> = {
  direction: 'Seule la direction retire un versement payé en ligne.',
  motif: 'Dites pourquoi ce versement est retiré.',
  introuvable: 'Cette facture n’est pas au serveur.',
};

/** Retire le versement `cle` de la pièce, par la voie nommée. La pièce que
    le serveur rend s'applique aussitôt à l'écran, comme le direct. */
export async function retireLeVersement(pieceId: string, cle: string, raison: string, avant?: unknown): Promise<RetraitDuVersement> {
  const motif = raison.trim();
  if (!motif) return { ok: false, dit: RAISONS.motif };
  if (!supabase) return { ok: false, dit: 'Sans base, un versement payé en ligne ne se retire pas.' };
  const repere = repereDuDirect('invoices', avant);
  const { data, error } = await supabase.rpc('retire_le_versement', { p_piece: pieceId, p_cle: cle, p_raison: motif });
  if (error) return { ok: false, dit: `Le serveur n’a pas répondu (${error.message}) : rien n’a été retiré.` };
  const r = (data ?? {}) as { ok?: boolean; deja?: boolean; raison?: string; id?: string; data?: unknown; updated_at?: string };
  if (r.ok !== true) return { ok: false, dit: RAISONS[r.raison ?? ''] ?? 'Le serveur a refusé : rien n’a été retiré.' };
  if (r.id && r.data) appliqueCommeLeDirect('invoices', { id: r.id, data: r.data, ...(r.updated_at ? { updated_at: r.updated_at } : {}) }, repere);
  return { ok: true, deja: r.deja === true };
}
