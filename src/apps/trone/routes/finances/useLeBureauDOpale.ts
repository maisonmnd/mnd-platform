import { useEffect, useMemo, useState } from 'react';
import { useBranch } from '../../../../shared/branches';
import { aUnPrixConvenu, useClients } from '../../../../shared/clients';
import { usePiecesDeLaMaison } from '../../../../shared/essai';
import { supabase } from '../../../../shared/supabase';
import { TYPE_DU_PAPIER } from '../../../../shared/cloture-du-jour-pur';
import { useDecisionsDeCloture } from '../../../../shared/cloture-du-jour';
import {
  comptesDesBoites, dossiersDuBureau, rapportDuSoir,
  type CollecteLue, type CompteDeBoite, type DossierDEncaissement, type FaitsDuBureau, type PieceDuBureau, type RdvDuBureau,
} from '../../../../shared/bureau-d-opale-pur';
import { useBureauDemandes, useBureauFaits } from '../../../../shared/bureau-d-opale';
import { useMinuteDuJour } from '../../prochaine-action/useActions';
import { jourDeCotonou } from '../../../../shared/aujourdhui-pur';
import { useEstDirection } from '../_vie';
import { useEnvois } from '../equipe/data';
import { apptDurationMin, apptLabel, apptNetXof, useBranchAppointments, useServicesById } from '../clients/_shared';

/* ══ LE BUREAU D'OPALE, LU AU TRÔNE — 25 décembre 2026 ═══════════════════
   UNE SEULE PRISE pour Aujourd'hui (la boîte dans « À traiter », le panneau
   à droite), La journée et la Caisse : les faits du Trône (le Carnet sur
   l'horizon, les pièces, les fiches, la salle d'attente, les décisions
   tranchées, les demandes à l'équipe, le journal du bureau, et pour la
   direction les collectes MTN que rien ne porte) passés à LA MÊME RÈGLE que la
   routine serveur (`dossiersDuBureau`). Le prix d'un rendez-vous est celui que
   le Carnet montre (`apptNetXof`) ; il est FIGÉ si le Carnet l'a posé
   (`priceXof`) plutôt que relu du tarif. */

export type BureauLu = {
  dossiers: DossierDEncaissement[];
  comptes: CompteDeBoite[];
  faits: FaitsDuBureau;
  /** Le rapport du soir, des nombres seulement. */
  rapport: string;
  /** Les gestes notés au journal aujourd'hui. */
  faitsDuJour: number;
};

/** Les collectes MTN reçues que rien ne porte : la direction seule les lit
    (RLS `est_direction`), toutes les cinq minutes, hors ligne rien. */
function useLesCollectesSansPiece(branchId: string, direction: boolean): CollecteLue[] {
  const [lignes, setLignes] = useState<CollecteLue[]>([]);
  useEffect(() => {
    const sb = supabase;
    if (!direction || !sb) { setLignes([]); return; }
    let vivant = true;
    const lis = () => {
      void sb.from('collectes_mtn')
        .select('reference,rdv_id,piece_id,montant_xof,pourboire_xof,repondu_le,pose_le,transaction_mtn,branch_id,a_rapprocher,etat')
        .eq('etat', 'recu').not('a_rapprocher', 'is', null).is('pose_le', null).limit(200)
        .then(({ data, error }) => {
          if (!vivant || error || !Array.isArray(data)) return;
          setLignes(data
            .filter((c) => !c.branch_id || c.branch_id === branchId)
            .map((c) => ({
              id: String(c.reference), montantXof: Math.max(0, (Number(c.montant_xof) || 0) - (Number(c.pourboire_xof) || 0)), moyen: 'MTN MoMo',
              le: String(c.repondu_le ?? new Date().toISOString()), ...(c.transaction_mtn ? { reference: String(c.transaction_mtn) } : {}), ...(c.rdv_id ? { rdvId: String(c.rdv_id) } : {}),
            })));
        });
    };
    lis();
    const t = window.setInterval(lis, 5 * 60_000);
    return () => { vivant = false; window.clearInterval(t); };
  }, [branchId, direction]);
  return lignes;
}

export function useLeBureauDOpale(): BureauLu {
  const { branch } = useBranch();
  const direction = useEstDirection();
  const appts = useBranchAppointments();
  const byId = useServicesById();
  const [pieces] = usePiecesDeLaMaison();
  const [clients] = useClients();
  const [envois] = useEnvois();
  const [decisions] = useDecisionsDeCloture();
  const [demandes] = useBureauDemandes();
  const [journal] = useBureauFaits();
  const maintenantMs = useMinuteDuJour();
  const collectesBrutes = useLesCollectesSansPiece(branch.id, direction);

  return useMemo(() => {
    const aujourdhui = jourDeCotonou(maintenantMs);
    const parId = new Map(appts.map((a) => [a.id, a]));
    const collectes = collectesBrutes.map((c) => {
      const a = c.rdvId ? parId.get(c.rdvId) : undefined;
      return a?.clientId ? { ...c, clientId: a.clientId } : c;
    });
    const rdvs: RdvDuBureau[] = appts.map((a) => ({
      ...(a as unknown as RdvDuBureau),
      libelle: apptLabel(a, byId) === '—' ? undefined : apptLabel(a, byId),
      dureeMin: apptDurationMin(a, byId),
      prixXof: apptNetXof(a, byId),
      prixFige: typeof a.priceXof === 'number',
      serviceIds: a.serviceIds,
    }));
    const faits: FaitsDuBureau = {
      aujourdhui, maintenantMs, branchId: branch.id,
      rdvs,
      pieces: pieces as unknown as PieceDuBureau[],
      fiches: clients.map((c) => ({ id: c.id, nom: c.name, sansPapiersWa: c.sansPapiersWa === true, aUnNumero: !!c.phone?.trim(), prixConvenus: aUnPrixConvenu(c) })),
      collectes,
      demandes,
      faits: journal,
      envois: envois.filter((e) => e.type === TYPE_DU_PAPIER).map((e) => ({ id: e.id, type: e.type, statut: e.statut, invoiceId: (e as { invoiceId?: string }).invoiceId })),
      decisions: decisions.filter((d) => d.branchId === branch.id).map((d) => ({ cle: d.cle, par: d.par, le: d.le, mot: d.mot })),
    };
    const dossiers = dossiersDuBureau(faits);
    const faitsDuJour = journal.filter((x) => jourDeCotonou(Date.parse(x.le)) === aujourdhui).length;
    return { dossiers, comptes: comptesDesBoites(dossiers), faits, rapport: rapportDuSoir(dossiers, faitsDuJour), faitsDuJour };
  }, [appts, byId, pieces, clients, envois, decisions, demandes, journal, maintenantMs, branch.id, collectesBrutes]);
}

