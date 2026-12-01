/* ══ LE RENDEZ-VOUS GARDE SA DEMANDE · 1er décembre 2026 ════════════════════
   « La prochaine action » : un rendez-vous pris depuis une demande
   (`VERS.nouveauRendezVous(..., dossierId)`, ou « Créer › Un rendez-vous pour
   cette demande ») garde l'identifiant du dossier (`Appointment.dossierId`).
   La fenêtre du rendez-vous (RdvModal) ne le connaît pas : on note les
   rendez-vous de la cliente AVANT de l'ouvrir, et à sa fermeture, ceux qui
   sont nés entre-temps reçoivent le dossier. Comme « Rendez-vous depuis un
   appel » marque son appel fait (Shell, 25 août). */
import { appointmentsStore } from '../../../shared/agenda';

/** Les identifiants des rendez-vous d'une cliente, à l'instant. */
export const rdvsDeLaCliente = (clientId: string | undefined): Set<string> =>
  new Set(clientId ? appointmentsStore.get().filter((a) => a.clientId === clientId).map((a) => a.id) : []);

/** Les rendez-vous nés depuis `avant` pour cette cliente reçoivent le dossier. Rend leur nombre. */
export function gardeLeDossier(clientId: string | undefined, avant: ReadonlySet<string>, dossierId: string | undefined): number {
  if (!clientId || !dossierId) return 0;
  const nes = appointmentsStore.get().filter((a) => a.clientId === clientId && !avant.has(a.id) && !a.dossierId).map((a) => a.id);
  if (nes.length === 0) return 0;
  const ids = new Set(nes);
  appointmentsStore.set((prev) => prev.map((a) => (ids.has(a.id) ? { ...a, dossierId } : a)));
  return nes.length;
}
