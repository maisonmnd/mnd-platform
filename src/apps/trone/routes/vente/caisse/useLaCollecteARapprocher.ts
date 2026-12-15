import { useEffect, useState } from 'react';
import { supabase } from '../../../../../shared/supabase';
import type { CollecteLue } from './ce-que-savait-la-fenetre-pur';

/* ══ LA COLLECTE MTN QUE LA VENTE RAPPROCHE — Portes, V7 (15 décembre 2026) ══
   `&collecte=<référence>` : la ligne de `collectes_mtn` (0200), lue au serveur
   par la direction seule (RLS `est_direction`), et seulement quand l'adresse
   la demande. `lu` : la lecture a répondu ; `ligne` nulle : absente, ou
   refusée par la base (pas la direction). Hors ligne, rien ne se lit : la
   vente attend, l'adresse reste. Ce crochet ne lit que ce que la règle pure
   (`ce-que-savait-la-fenetre-pur`) juge. */
/* SANS COLLECTE DEMANDÉE, LA RÉPONSE NE BOUGE JAMAIS (le même objet, `lu`
   d'emblée) : la vente lit ce crochet dans l'effet de son adresse, et un `lu`
   qui passait de faux à vrai après l'ouverture relançait l'adresse et
   défaisait le rituel qu'elle venait de choisir (banc-c-est-regle, V7). */
const RIEN_A_LIRE: { lu: boolean; ligne: CollecteLue | null } = { lu: true, ligne: null };

export function useLaCollecteARapprocher(reference: string): { lu: boolean; ligne: CollecteLue | null } {
  const [etat, setEtat] = useState<{ ref: string; lu: boolean; ligne: CollecteLue | null }>({ ref: '', lu: false, ligne: null });
  useEffect(() => {
    const ref = reference.trim().toLowerCase();
    if (!ref) return;
    if (!supabase) { setEtat({ ref, lu: false, ligne: null }); return; }
    let vivant = true;
    setEtat({ ref, lu: false, ligne: null });
    void supabase.from('collectes_mtn')
      .select('reference,rdv_id,etat,a_rapprocher,pose_le,montant_xof,frais_ajoutes_xof,pourboire_xof,frais_xof')
      .eq('reference', ref).limit(1)
      .then(({ data, error }) => {
        if (!vivant) return;
        const ligne = !error && Array.isArray(data) && data[0] ? (data[0] as CollecteLue) : null;
        setEtat({ ref, lu: true, ligne });
      });
    return () => { vivant = false; };
  }, [reference]);
  const demandee = reference.trim().toLowerCase();
  if (!demandee) return RIEN_A_LIRE;
  return etat.ref === demandee ? { lu: etat.lu, ligne: etat.ligne } : { lu: false, ligne: null };
}
