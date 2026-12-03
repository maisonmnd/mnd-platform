import { useEffect, useState } from 'react';
import { supabase } from '../../../../shared/supabase';
import { carteDeLaRemiseAAccorder, type DemandeDeRemiseLue } from '../../../../shared/encaissement-de-l-equipe-pur';

/* ══ LES REMISES À ACCORDER — 3 décembre 2026 (lot 3d des demandes à Opale) ══
   Une remise hors règle (au-delà de la moitié, ou une seconde) déclarée par
   l'équipe sur WhatsApp attend la direction. Sa fenêtre WhatsApp fermée (ou
   en plus), la carte est ici, dans « En direct » : Accepter ou Refuser. La
   réponse passe par whatsapp-automate (`remiseAccord`), qui demande à la base
   si l'appel vient bien de la direction (`est_direction`), puis répond à
   l'équipe. Relue toutes les trente secondes. */
const PAS_MS = 30_000;

export function RemisesAAccorder() {
  const [demandes, setDemandes] = useState<DemandeDeRemiseLue[]>([]);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [dit, setDit] = useState('');
  const [tour, setTour] = useState(0);

  useEffect(() => {
    const sb = supabase;
    if (!sb) return;
    let vivant = true;
    const lis = async () => {
      const { data, error } = await sb.from('encaissements_de_l_equipe').select('id, etat, reste_vu_xof, data')
        .eq('etat', 'a-confirmer').not('data->aAccorder', 'is', null).is('data->accord', null).limit(20);
      if (!vivant || error) return;
      setDemandes((data ?? []) as DemandeDeRemiseLue[]);
    };
    void lis();
    const minuterie = window.setInterval(() => { void lis(); }, PAS_MS);
    return () => { vivant = false; window.clearInterval(minuterie); };
  }, [tour]);

  const repond = async (id: string, oui: boolean) => {
    if (!supabase || enCours) return;
    setEnCours(id);
    const { data, error } = await supabase.functions.invoke('whatsapp-automate', { body: { remiseAccord: { id, oui } } });
    setEnCours(null);
    setDit(error ? 'La réponse n’est pas partie : réessayez dans un moment.' : String((data as { texte?: string } | null)?.texte ?? ''));
    setTour((t) => t + 1);
  };

  if (demandes.length === 0 && !dit) return null;
  return (
    <div className="trp-perle__ligne" style={{ borderLeft: '3px solid var(--color-copper)', paddingLeft: 10 }}>
      <b>{demandes.length > 0 ? `Remise${demandes.length > 1 ? 's' : ''} à accorder : ${demandes.length}` : 'Remises à accorder'}</b>
      {demandes.map((d) => {
        const c = carteDeLaRemiseAAccorder(d);
        return (
          <span key={d.id} style={{ display: 'grid', gap: 6, marginTop: 6 }}>
            <span>{c.texte}</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={!!enCours} onClick={() => { void repond(d.id, true); }}>Accepter</button>
              <button type="button" disabled={!!enCours} onClick={() => { void repond(d.id, false); }}>Refuser</button>
            </span>
          </span>
        );
      })}
      {dit && <span role="status">{dit}</span>}
    </div>
  );
}
