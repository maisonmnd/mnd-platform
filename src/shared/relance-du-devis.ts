import { supabase } from './supabase';
import { numeroWa } from './numero-wa-pur';
import { EN_ATTENTE } from './salle-des-envois';
import { parametreDuDevis } from './devis-en-direct';
import { modelesMetaStore } from './modeles-meta';
import { estApprouveChezMeta } from './modeles-meta-pur';
import {
  MODELE_DES_PROPOSITIONS, TYPE_DE_LA_RELANCE_DU_DEVIS, colisDeLaRelanceDuDevis, idDeLaRelanceDuDevis, partDeLaRelanceDuDevis,
} from './relance-du-devis-pur';

/* ══ LA RELANCE DU DEVIS, DÉPOSÉE PAR LE TRÔNE — 18 décembre 2026 ═════════
   Rubis, lot 2b (shared/relance-du-devis-pur). Ses propositions ouvertes sur
   son téléphone, le Trône dépose UNE ligne dans la salle d'attente, qui part
   trois jours plus tard à 10 h (heure de Cotonou) si le devis attend encore
   sa réponse : le facteur relit le devis juste avant.

   Rien n'est déposé tant que Meta n'a pas approuvé `devis_pret` (l'écran
   des modèles du Trône le dit) : la carte « Relancer le devis »
   d'Aujourd'hui reste la relance de la Maison. Deux postes ne déposent pas
   deux relances : la ligne s'INSÈRE, la clé primaire ne se prend qu'une fois
   (`deja`). */

export type IssueDeLaRelance = 'deposee' | 'deja' | 'sans-modele' | 'impossible';

export async function deposeLaRelanceDuDevis(o: {
  devisId: string; jeton: string; branchId: string; clientId: string;
  prenom: string; appel: string; numero: string; maintenantMs?: number;
}): Promise<IssueDeLaRelance> {
  const sb = supabase;
  const numero = numeroWa(o.numero);
  if (!sb || !numero || !o.branchId || !o.devisId || !o.jeton) return 'impossible';
  if (!estApprouveChezMeta(modelesMetaStore.get(), MODELE_DES_PROPOSITIONS)) return 'sans-modele';
  const id = idDeLaRelanceDuDevis(o.devisId);
  const maintenant = o.maintenantMs ?? Date.now();
  const quand = new Date(maintenant).toISOString();
  try {
    const { error } = await sb.from('envois').insert({
      id, branch_id: o.branchId,
      data: {
        id, branchId: o.branchId, type: TYPE_DE_LA_RELANCE_DU_DEVIS, canal: 'whatsapp', clientId: o.clientId, prenom: o.prenom,
        statut: EN_ATTENTE, quand, deposeLe: quand, partA: new Date(partDeLaRelanceDuDevis(maintenant)).toISOString(), calme: false,
        devisId: o.devisId, jeton: o.jeton,
        colis: colisDeLaRelanceDuDevis({ numero, appel: o.appel, parametre: parametreDuDevis(o.jeton) }),
      },
    });
    if (!error) return 'deposee';
    return (error as { code?: string }).code === '23505' ? 'deja' : 'impossible';
  } catch {
    return 'impossible';
  }
}
