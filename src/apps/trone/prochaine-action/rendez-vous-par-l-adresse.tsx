import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppointments, type Appointment } from '../../../shared/agenda';
import { useVisios } from '../../../shared/visios';
import type { RdvInitial } from '../routes/clients/_shared';

/* ══ RENDEZ-VOUS, PAR L'ADRESSE · 1er décembre 2026 ═════════════════════════
   « La prochaine action », lot 1 : Rendez-vous honore les deux adresses du
   socle (`VERS`) :
   · `/calendrier?rdv=<id>` ouvre la fiche de ce rendez-vous ;
   · `/calendrier?nouveau=1&client=&services=&dossier=` ouvre la fenêtre du
     rendez-vous déjà remplie, et le rendez-vous né garde son dossier
     (`gardeLeDossier`, rendez-vous-du-dossier).
   Le paramètre servi quitte l'adresse : un retour ou un rechargement ne
   rouvre pas la fenêtre. Un rendez-vous pas encore descendu du serveur
   s'ouvre dès qu'il arrive. */
export function useRendezVousParLAdresse(o: {
  ouvreLeRdv: (a: Appointment) => void;
  ouvreLaCreation: (initial: RdvInitial, dossierId?: string) => void;
}): void {
  const [params, setParams] = useSearchParams();
  const [rdvs] = useAppointments();
  const rdv = params.get('rdv');
  const nouveau = params.get('nouveau') === '1';
  const ouvre = useRef(o);
  ouvre.current = o;
  const servi = useRef<string | null>(null);

  useEffect(() => {
    if (!rdv || servi.current === `rdv:${rdv}`) return;
    const a = rdvs.find((x) => x.id === rdv);
    if (!a) return;
    servi.current = `rdv:${rdv}`;
    ouvre.current.ouvreLeRdv(a);
    setParams((p) => { const n = new URLSearchParams(p); n.delete('rdv'); return n; }, { replace: true });
  }, [rdv, rdvs, setParams]);

  useEffect(() => {
    if (!nouveau) return;
    const cle = `nouveau:${params.toString()}`;
    if (servi.current === cle) return;
    servi.current = cle;
    const client = params.get('client') ?? undefined;
    const services = (params.get('services') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    const dossier = params.get('dossier') ?? undefined;
    ouvre.current.ouvreLaCreation({ ...(client ? { clientId: client } : {}), ...(services.length ? { serviceIds: services } : {}) }, dossier);
    setParams((p) => { const n = new URLSearchParams(p); ['nouveau', 'client', 'services', 'dossier'].forEach((k) => n.delete(k)); return n; }, { replace: true });
  }, [nouveau, params, setParams]);
}

/* ══ LES VISIOS DU JOUR, AU CALENDRIER · 1er décembre 2026 ═══════════════════
   « La visio visible au calendrier » (maquette, Rendez-vous) : en LECTURE
   seule, une bande au-dessus de la grille. Elle ne se pose pas au Carnet et ne
   ferme aucune place : le réglage `auCarnet` (Système › la visio) reste ce
   qu'il est. Une visio annulée ne paraît pas. */
const HEURE = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(11, 16);
const jourDe = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);

export function VisiosDuJour({ jour }: { jour: string }) {
  const { visios, absente } = useVisios();
  if (absente) return null;
  const duJour = visios.filter((v) => jourDe(v.debut) === jour && v.statut !== 'annulée');
  if (duJour.length === 0) return null;
  return (
    <div className="tra-visios" aria-label="Les visios du jour" data-cal="visios">
      <span className="tra-visios__sur">Visios</span>
      {duJour.map((v) => (
        <span key={v.id} className="tra-visios__une" title="Visio : visible au calendrier, elle ne prend pas de place au Carnet.">
          <b>{HEURE(v.debut)}</b> {v.nom.trim().split(/\s+/)[0] || 'Visio'}
          <i>{v.statut}</i>
        </span>
      ))}
    </div>
  );
}
