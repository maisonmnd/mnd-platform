/* ══ POURQUOI ON ANNULE, AU TRÔNE — 1er décembre 2026 (audit B4) ═════════
   Le motif en un toucher, partout où l'équipe annule : le Carnet (le menu
   et le toucher « Annulé »), la fiche du rendez-vous, La journée. La règle
   vit dans `shared/annulations-pur.ts` ; ici, la question posée et
   l'écriture au magasin.

   UNE SEULE FENÊTRE : le motif TIENT LIEU de confirmation. « Ne rien
   annuler » prend le foyer à l'ouverture, Échap ne fait rien (les règles de
   la question de la Maison, ds/demande). « Reportée » ne s'annule pas : le
   rendez-vous passe à reprogrammer (`metsAReprogrammer`), sa place se rend.

   SANS `_shared` : la fenêtre du rendez-vous et le Carnet importent ce
   fichier (même règle que `foyer-gestes`). */
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { appointmentsStore, type Appointment } from '../../../../shared/agenda';
import { momentDuSalon } from '../../../../shared/calendrier';
import { quiEncaisse } from '../../../../shared/finance';
import {
  MOTIFS, marquesDuMotif, marquesDuMotifApresCoup, motifsPossibles, retourAvantLeMotif, type MotifDAnnulation,
} from '../../../../shared/annulations-pur';
import './pourquoi-annuler.css';

export type { MotifDAnnulation };

/** Les motifs que le comptoir peut choisir pour ce rendez-vous, maintenant. */
export const motifsAuComptoir = (a: Pick<Appointment, 'status' | 'date' | 'time'>): MotifDAnnulation[] =>
  motifsPossibles(a, Date.now());

/** POSE LA QUESTION « Pourquoi ? » et rend le motif touché, ou `null` (rien
    n'est annulé). `dit` : ce que l'annulation change ; `suite` : un
    avertissement (de l'argent déjà encaissé). */
export function demandeLeMotif(o: {
  qui: string;
  motifs: readonly MotifDAnnulation[];
  dit?: string;
  suite?: string;
  /** Le titre et le bouton du repos, quand on ne fait que dire le motif d'un
      rendez-vous déjà annulé. */
  titre?: string;
  refuser?: string;
}): Promise<MotifDAnnulation | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const hote = document.createElement('div');
    document.body.appendChild(hote);
    const racine = createRoot(hote);
    let tranche = false;
    const repond = (r: MotifDAnnulation | null) => {
      if (tranche) return;
      tranche = true;
      resolve(r);
      window.setTimeout(() => { racine.unmount(); hote.remove(); }, 0);
    };
    racine.render(<FenetreDuMotif {...o} repond={repond} />);
  });
}

function FenetreDuMotif({ qui, motifs, dit, suite, titre, refuser, repond }: {
  qui: string; motifs: readonly MotifDAnnulation[]; dit?: string; suite?: string; titre?: string; refuser?: string;
  repond: (r: MotifDAnnulation | null) => void;
}) {
  const sur = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    sur.current?.focus();
    /* Échap ne ferme que la question, en capture (leçon du 10 octobre 2026). */
    const auClavier = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      repond(null);
    };
    window.addEventListener('keydown', auClavier, true);
    return () => { window.removeEventListener('keydown', auClavier, true); avant?.focus?.(); };
  }, [repond]);
  const proposes = MOTIFS.filter((m) => motifs.includes(m.cle));
  return (
    <div className="mnd-overlay">
      <div className="mnd-dem mnd-dem--dur" role="alertdialog" aria-modal="true" aria-label={`Annulation · ${qui} · pourquoi ?`}>
        <div className="mnd-dem__haut" />
        <div className="mnd-dem__corps">
          <div className="mnd-dem__quoi">Annulation · {qui}</div>
          <div className="mnd-dem__titre">{titre ?? 'Pourquoi ce rendez-vous ne se fait pas ?'}</div>
          <p className="mnd-dem__dit">{dit ?? 'Le motif se garde avec le rendez-vous : il sort du calendrier, reste visible, barré, au Carnet, et compte au Bilan du mois.'}</p>
          {suite ? <p className="mnd-dem__suite">{suite}</p> : null}
          <div className="trc-motifs" role="group" aria-label="Le motif">
            {proposes.map((m) => (
              <button key={m.cle} type="button" className={`trc-motif trc-motif--${m.cle}`} onClick={() => repond(m.cle)}>
                <b>{m.dit}</b>
                <span>{m.explique}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="mnd-dem__pieds">
          <button ref={sur} type="button" className="mnd-dem__b mnd-dem__b--sur" onClick={() => repond(null)}>
            {refuser ?? 'Ne rien annuler'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Les marques du motif, à cet instant, de la main connectée. */
export const marquesDuMotifIci = (motif: Exclude<MotifDAnnulation, 'reportee'>) =>
  marquesDuMotif(motif, { maintenantMs: Date.now(), jourDuSalon: momentDuSalon().jour, par: quiEncaisse() });

/** ÉCRIT LE MOTIF sur ces rendez-vous, sauf ceux déjà annulés ou honorés
    (`aussi` : un identifiant qu'on annule quand même, la fiche le fait pour
    le sien). Rend ce qu'ils étaient avant, pour « Défaire ». */
export function ecrisLeMotif(
  ids: readonly string[],
  motif: Exclude<MotifDAnnulation, 'reportee'>,
  aussi?: string,
): Map<string, Appointment> {
  const marques = marquesDuMotifIci(motif);
  const touche = (x: Appointment) => ids.includes(x.id) && (x.id === aussi || (x.status !== 'annulé' && x.status !== 'honoré'));
  const avant = new Map(appointmentsStore.get().filter(touche).map((x) => [x.id, x] as const));
  appointmentsStore.set((prev) => prev.map((x) => (avant.has(x.id) ? { ...x, ...marques } : x)));
  return avant;
}

/** DIRE LE MOTIF APRÈS COUP d'un rendez-vous déjà annulé sans motif :
    l'auteur ou l'absence, jamais un instant inventé. */
export function ditLeMotifApresCoup(id: string, motif: Exclude<MotifDAnnulation, 'reportee'>): void {
  const marques = marquesDuMotifApresCoup(motif, { jourDuSalon: momentDuSalon().jour, par: quiEncaisse() });
  appointmentsStore.set((prev) => prev.map((x) => (x.id === id && x.status === 'annulé' ? { ...x, ...marques } : x)));
}

/** DÉFAIRE : chacun retrouve son statut, son auteur, son absence et son
    report d'avant. */
export function defaisLeMotif(avant: ReadonlyMap<string, Appointment>): void {
  appointmentsStore.set((prev) => prev.map((x) => {
    const a = avant.get(x.id);
    return a ? retourAvantLeMotif(x as unknown as Record<string, unknown>, a as unknown as Record<string, unknown>) as unknown as Appointment : x;
  }));
}
