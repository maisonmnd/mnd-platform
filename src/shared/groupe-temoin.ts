/* ══ LE GROUPE TÉMOIN, AU TRÔNE — 3 décembre 2026 (audit B12) ══════════════
   Le passage de secours du Trône (la fonction serveur `assistant-maison` se
   tait depuis plus de 26 heures) note, comme elle, les clientes dues du jour
   dans `mnd_groupe_temoin` : relu juste avant, écrit d'un coup, sans
   magasin (aucun poste ne garde ce document en cache, aucun ne le repousse).
   Le jour est celui du salon (`momentDuSalon`) : un poste à l'heure de Chine
   qui verrait déjà demain ne note rien. Les règles : `groupe-temoin-pur`. */
import { supabase } from './supabase';
import { momentDuSalon } from './calendrier';
import { reglagesLus } from './gerard-pur';
import { CLE_DU_TEMOIN, ajouteLesEligibles, documentDuTemoinLu, eligiblesDuJour } from './groupe-temoin-pur';
import type { CerveauDeGerard } from './assistant-lecture-pur';

/** Les clientes dues du jour, notées une fois. `false` : rien n'a été écrit. */
export async function noteLesDuesDuJour(cerveau: CerveauDeGerard, branchId: string, reglagesGerard: unknown): Promise<boolean> {
  const sb = supabase;
  const jour = cerveau.ctx.aujourdhui;
  if (!sb || jour !== momentDuSalon().jour) return false;
  const dues = eligiblesDuJour(cerveau.fiches, cerveau.ctx, reglagesLus(reglagesGerard as Parameters<typeof reglagesLus>[0]));
  const { data, error } = await sb.from('documents').select('data').eq('key', CLE_DU_TEMOIN).maybeSingle();
  if (error) return false;
  const doc = ajouteLesEligibles(documentDuTemoinLu(data?.data ?? null), branchId, jour, dues);
  const { error: erreur } = await sb.from('documents').upsert({ key: CLE_DU_TEMOIN, data: doc });
  return !erreur;
}
