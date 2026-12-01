/* ══ LES DOSSIERS DE LA MAISON, LUS DES MAGASINS · 1er décembre 2026 ══════
   Lot 3 de « La prochaine action ». Le modèle est pur (`shared/dossiers-pur`) ;
   ici, seulement la lecture : les demandes, les consultations du site, les
   visios (la table, relue toutes les minutes par UN seul lecteur partagé),
   les devis, les rendez-vous, les fiches et les foyers. La branche impose
   tout : une demande ou une consultation d'une autre Maison ne paraît pas.

   Lu par la rubrique Demandes, la fiche (lot 2), Aujourd'hui et la barre
   (lot 1, `actionsDesDossiers` et `usePastilleDesDemandes`), la fenêtre du
   rendez-vous et les Conversations (« Sa demande »). */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useBranch } from '../../../shared/branches';
import { useDemandes } from '../../../shared/demandes';
import { useStore } from '../../../shared/store';
import { consultationsQueueStore } from '../../../shared/bridges';
import { useInvoices } from '../../../shared/finance';
import { useAppointments } from '../../../shared/agenda';
import { useClients, useFamilies } from '../../../shared/clients';
import { useServices } from '../../../shared/catalog';
import { supabase } from '../../../shared/supabase';
import { resumeSur } from '../../../shared/visio-pur';
import { nomDuSoinDit } from '../../../shared/en-clair-pur';
import {
  dossiersDe, pastilleDesDemandes,
  type ConsultationLue, type DevisLu, type Dossier, type RdvLu, type VisioLue,
} from '../../../shared/dossiers-pur';

/* ── LES VISIOS : un lecteur pour tous les écrans ───────────────────────── */

/** Quatre-vingt-dix jours en arrière : une visio passée sans résumé doit rester visible. */
const FENETRE_DES_VISIOS_MS = 90 * 86_400_000;
const RELECTURE_MS = 60_000;

let visiosLues: VisioLue[] = [];
let abonnes = 0;
let minuterie: number | undefined;
const ecoutes = new Set<() => void>();
const prevenir = () => ecoutes.forEach((f) => f());

const versVisioLue = (l: Record<string, unknown>): VisioLue => ({
  id: String(l.id),
  consultationId: typeof l.consultation_id === 'string' ? l.consultation_id : null,
  debut: String(l.debut),
  ...(typeof l.fin === 'string' ? { fin: l.fin } : {}),
  nom: String(l.nom ?? ''),
  telephone: String(l.telephone ?? ''),
  statut: String(l.statut ?? ''),
  resume: resumeSur(l.resume),
  rdvId: typeof l.rdv_id === 'string' && l.rdv_id ? l.rdv_id : null,
});

/** Relire les visios maintenant (après un résumé écrit, une visio marquée manquée). */
export async function relisLesVisiosDesDossiers(): Promise<void> {
  if (!supabase) return;
  const depuis = new Date(Date.now() - FENETRE_DES_VISIOS_MS).toISOString();
  const lis = (colonnes: string) => supabase!.from('visios').select(colonnes).gte('debut', depuis).order('debut', { ascending: true }).limit(400);
  let { data, error } = await lis('id, consultation_id, debut, fin, nom, telephone, statut, resume, rdv_id');
  /* Avant 0216, `rdv_id` manque : la visio se lit sans lui. */
  if (error && /column/i.test(error.message)) ({ data, error } = await lis('id, consultation_id, debut, fin, nom, telephone, statut, resume'));
  if (error) return;
  visiosLues = ((data ?? []) as unknown as Record<string, unknown>[]).map(versVisioLue);
  prevenir();
}

function abonne(f: () => void): () => void {
  ecoutes.add(f);
  abonnes += 1;
  if (abonnes === 1) {
    void relisLesVisiosDesDossiers();
    minuterie = window.setInterval(() => { void relisLesVisiosDesDossiers(); }, RELECTURE_MS);
  }
  return () => {
    ecoutes.delete(f);
    abonnes -= 1;
    if (abonnes === 0 && minuterie !== undefined) { window.clearInterval(minuterie); minuterie = undefined; }
  };
}

export const useVisiosDesDossiers = (): VisioLue[] => useSyncExternalStore(abonne, () => visiosLues, () => visiosLues);

/** L'heure qui avance : une minute suffit (les délais se comptent en heures). */
function useMinute(): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const m = window.setInterval(() => setT(Date.now()), RELECTURE_MS);
    return () => window.clearInterval(m);
  }, []);
  return t;
}

/* ── LES DOSSIERS ─────────────────────────────────────────────────────── */

export function useDossiers(): Dossier[] {
  const { branch } = useBranch();
  const [demandes] = useDemandes();
  const [queue] = useStore(consultationsQueueStore);
  const visios = useVisiosDesDossiers();
  const [invoices] = useInvoices();
  const [appts] = useAppointments();
  const [clients] = useClients();
  const [familles] = useFamilies();
  const [services] = useServices();
  const maintenant = useMinute();

  return useMemo(() => {
    const deLaBranche = (b: string | undefined | null) => !b || b === branch.id;
    const parService = new Map(services.map((sv) => [sv.id, sv]));
    return dossiersDe({
      demandes: demandes.filter((d) => deLaBranche(d.branchId)),
      consultations: (queue as unknown as ConsultationLue[]).filter((c) => deLaBranche(c.branchId)),
      visios,
      devis: invoices.filter((i) => i.kind === 'devis') as unknown as DevisLu[],
      rdvs: appts as unknown as RdvLu[],
      clients,
      familles,
      nomDuSoin: (id) => { const sv = parService.get(id); return sv ? nomDuSoinDit(sv) : undefined; },
      maintenant,
    });
  }, [branch.id, demandes, queue, visios, invoices, appts, clients, familles, services, maintenant]);
}

/** LA PASTILLE « DEMANDES » DE LA BARRE (lot 1) : les dossiers où la Maison doit agir. */
export function usePastilleDesDemandes(): number {
  const dossiers = useDossiers();
  return useMemo(() => pastilleDesDemandes(dossiers), [dossiers]);
}
