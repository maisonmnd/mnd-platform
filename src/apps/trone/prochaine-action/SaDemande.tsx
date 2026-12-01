/* ══ « SA DEMANDE », PARTOUT AILLEURS · 1er décembre 2026 (lot 3) ═════════
   Une ligne, posée là où l'équipe rencontre la cliente : sous un fil des
   Conversations, dans la fenêtre d'un rendez-vous lié, dans les Consultations.
   Elle dit où en est la demande et l'ouvre d'un geste. Rien quand il n'y en a pas. */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { numeroWa } from '../../../shared/numero-wa-pur';
import { VERS } from '../../../shared/prochaine-action-pur';
import { idDuDossierDeLaConsultation, pastilleDuDossier, trieLesDossiers, type Dossier } from '../../../shared/dossiers-pur';
import { useDossiers } from './useDossiers';
import '../routes/clients/demandes.css';

function Ligne({ d, autres, onOuvre }: { d: Dossier; autres: number; onOuvre?: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="tdm-sa-demande" role="note">
      <b>Sa demande :</b>
      <span>{pastilleDuDossier(d)}{d.aFaire ? ` · ${d.aFaire.toLowerCase()}` : ''}</span>
      {autres > 0 && <span className="tdm-note-doux">{`et ${autres} autre${autres > 1 ? 's' : ''}`}</span>}
      <button type="button" className="tdm-lien" onClick={() => { onOuvre?.(); navigate(VERS.demande(d.id)); }}>Ouvrir</button>
    </div>
  );
}

/** Sous un fil de Conversations : la demande ouverte la plus pressante, par sa fiche ou par son numéro. */
export function SaDemandeSousLeFil({ clientId, numero }: { clientId?: string; numero?: string }) {
  const dossiers = useDossiers();
  const ouvertes = useMemo(() => {
    const n = numeroWa(numero);
    return trieLesDossiers(dossiers.filter((d) => d.etape !== 'close'
      && ((clientId && d.clientId === clientId) || (!clientId && n.length >= 8 && numeroWa(d.telephone) === n))), Date.now());
  }, [dossiers, clientId, numero]);
  if (!ouvertes.length) return null;
  return <Ligne d={ouvertes[0]} autres={ouvertes.length - 1} />;
}

/** Dans la fenêtre d'un rendez-vous : la demande qui le porte. */
export function SaDemandeDuRdv({ apptId, onOuvre }: { apptId: string; onOuvre?: () => void }) {
  const dossiers = useDossiers();
  const d = useMemo(() => dossiers.find((x) => x.liens.rdvIds.includes(apptId)), [dossiers, apptId]);
  if (!d) return null;
  return <Ligne d={d} autres={0} onOuvre={onOuvre} />;
}

/** Dans les Consultations : « Ouvrir la demande » d'une consultation. */
export function OuvrirLaDemande({ consultationId }: { consultationId: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" className="tdm-lien" onClick={() => navigate(VERS.demande(idDuDossierDeLaConsultation(consultationId)))}>
      Ouvrir la demande
    </button>
  );
}
