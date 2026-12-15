import { supabase } from './supabase';
import { estGenreDuPont, estPrioriteDuPont, estStatutDuPont, faitsDuPont, type MessageDuPont } from './pont-pur';

/* ══ LE PONT DES ASSISTANTS, CÔTÉ TRÔNE : 15 décembre 2026 ═══════════════
   La direction LIT le pont (table `assistants_pont`, 0290) dans Les
   assistants : ce que ses assistants s'échangent, et où chaque message en
   est. LECTURE SEULE, PAR LE CLIENT SUPABASE, SOUS RLS (la direction
   souveraine seule). Les assistants, eux, écrivent par la fonction
   `assistants-maison` avec leur jeton. Rien en temps réel : l'écran relit. */

type LigneDuPont = {
  id: string; de: string; pour: string; genre: string; objet: string; contenu: string; faits: unknown;
  numero_cle: string | null; client_id: string | null; rdv_id: string | null; priorite: string; repond_a: string | null;
  statut: string; compte_rendu: string | null; decision_id: string | null; quand: string; recu_le: string | null;
  traite_le: string | null; perime_le: string | null; retour_le: string | null; retour_vu_le: string | null; notifie_le: string | null;
};

const enMessage = (l: LigneDuPont): MessageDuPont => {
  const f = faitsDuPont(l.faits);
  return {
    id: l.id, de: l.de, pour: l.pour, genre: estGenreDuPont(l.genre) ? l.genre : 'information', objet: l.objet, contenu: l.contenu,
    faits: f.ok ? f.faits : null, numeroCle: l.numero_cle, clientId: l.client_id, rdvId: l.rdv_id,
    priorite: estPrioriteDuPont(l.priorite) ? l.priorite : 'normale', repondA: l.repond_a,
    statut: estStatutDuPont(l.statut) ? l.statut : 'depose', compteRendu: l.compte_rendu, decisionId: l.decision_id,
    quand: l.quand, recuLe: l.recu_le, traiteLe: l.traite_le, perimeLe: l.perime_le, retourLe: l.retour_le, retourVuLe: l.retour_vu_le, notifieLe: l.notifie_le,
  };
};

const tableAbsente = (e: { message?: string; code?: string } | null): boolean =>
  !!e && (e.code === '42P01' || /does not exist|schema cache|not find the table/i.test(e.message ?? ''));

/** Le pont : les plus récents d'abord. `absente` : la migration 0290 n'est pas encore passée. */
export async function litLePont(limite = 40): Promise<{ messages: MessageDuPont[]; absente: boolean }> {
  if (!supabase) return { messages: [], absente: false };
  const { data, error } = await supabase.from('assistants_pont').select('*').order('quand', { ascending: false }).limit(limite);
  if (error) return { messages: [], absente: tableAbsente(error) };
  return { messages: ((data ?? []) as LigneDuPont[]).map(enMessage), absente: false };
}
