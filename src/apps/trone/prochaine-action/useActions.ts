/* ══ TOUTES LES ACTIONS OUVERTES DE LA MAISON · 1er décembre 2026 ══════════
   Le lot 1 remplit ce corps (« La prochaine action ») : Aujourd'hui, « Ce qui
   l'attend » dans la liste des clientes (lot 2) et la fiche lisent la même
   liste. Il lit les magasins, appelle `actionsDuJour` (aujourdhui-pur) et
   `actionsDesDossiers` (dossiers-pur, lot 3), applique les prises (« Je m'en
   occupe »), retire ce que l'équipe a dit fait (« C'est fait », 2 décembre
   2026, actions-faites-pur), ne garde que ce que la personne connectée peut
   voir et ouvrir, et trie.

   LÉGER ET MÉMOÏSÉ : il sert sur plusieurs écrans et dans la barre (la
   pastille d'Aujourd'hui). Les boîtes des Conversations se calculent une fois
   pour tout l'écran (`useLesBoites`) ; les restes et les relances seulement
   pour qui voit les prix ; l'horloge bat à la minute. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBranch } from '../../../shared/branches';
import { fmtMoney } from '../../../shared/currency';
import { useStore } from '../../../shared/store';
import { useStaff } from '../../../shared/auth';
import { usePiecesDeLaMaison } from '../../../shared/essai';
import { invoiceResteXof } from '../../../shared/finance';
import { useFamilies } from '../../../shared/clients';
import { useSettings } from '../../../shared/settings';
import { useSubscribers } from '../../../shared/abonnements';
import { jourDuSalon } from '../../../shared/envois';
import { piecesAAppeler } from '../../../shared/relances-pur';
import { useListeDAttente } from '../../../shared/liste-d-attente';
import { joursQuiAttendent } from '../../../shared/liste-d-attente-pur';
import { useBrouillonsDAvis } from '../../../shared/ia-avis';
import { reponsesARelire } from '../../../shared/avis-rubrique-pur';
import { seancesSansBilan, useBilans } from '../../../shared/bilans';
import { usePrises } from '../../../shared/qui-tient';
import { usePrisesDesActions } from '../../../shared/prises';
import { appliqueLesPrises } from '../../../shared/prises-pur';
import { useActionsFaites } from '../../../shared/actions-faites';
import { sansLesFaites } from '../../../shared/actions-faites-pur';
import { resumeDeLaSalle } from '../../../shared/salle-des-envois';
import { actionsDuJour, motDeLaSalle, selonLesAcces, jourDeCotonou, type RdvDuJour } from '../../../shared/aujourdhui-pur';
import { trieLesActions, type Action, type Offre } from '../../../shared/prochaine-action-pur';
import { actionsDesDossiers } from '../../../shared/dossiers-pur';
import { restesDus } from '../routes/vente/journee-de-caisse-pur';
import { peutVoir, voitLesPrix } from '../routes/index';
import { staffAccessStore, useEnvois } from '../routes/equipe/data';
import { apptDueXof, apptDurationMin, apptLabelDit, useBranchAppointments, useBranchClients, useClefDuTarif, useServicesById } from '../routes/clients/_shared';
import { useLesBoites } from '../shell/useRecus';
import { useConversationsLues } from '../../../shared/conversations-lues';
import { recusDesBoites } from '../../../shared/recus-pur';
import { envoisEnSalle } from '../shell/PastilleDeLaSalle';
import { useDossiers } from './useDossiers';

/** L'horloge d'Aujourd'hui : « En retard · 1 h 20 » avance à la minute. */
export function useMinuteDuJour(): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const i = window.setInterval(() => setT(Date.now()), 60_000);
    return () => window.clearInterval(i);
  }, []);
  return t;
}

/** UNE LISTE QUI NE CHANGE PAS GARDE SON IDENTITÉ : la même liste rendue
    deux fois (mêmes éléments, même ordre) ne relance aucun calcul. */
function useMemeListe<T>(liste: readonly T[]): readonly T[] {
  const garde = useRef(liste);
  const avant = garde.current;
  if (avant !== liste && (avant.length !== liste.length || liste.some((x, i) => !Object.is(x, avant[i])))) garde.current = liste;
  return garde.current;
}

export function useActions(): Action[] {
  const { branch, currency } = useBranch();
  const moi = useStaff();
  const [accesTous] = useStore(staffAccessStore);
  const mesDomaines = accesTous[moi?.user_id ?? ''] ?? {};
  const role = moi?.role;
  const prix = voitLesPrix(role, mesDomaines);
  const maintenant = useMinuteDuJour();

  const boites = useLesBoites();
  const [lues] = useConversationsLues();
  const recus = useMemo(() => new Set(recusDesBoites(boites, lues).map((r) => r.cle)), [boites, lues]);
  const [prisesDesBoites] = usePrises();
  const [prises] = usePrisesDesActions();
  const [faites] = useActionsFaites();
  const [envois] = useEnvois();
  const appts = useBranchAppointments();
  const clients = useBranchClients();
  const byId = useServicesById();
  const clefDuTarif = useClefDuTarif();
  const [pieces] = usePiecesDeLaMaison();
  const [reglages] = useSettings();
  const [familles] = useFamilies();
  const [contrats] = useSubscribers();
  const [attentes] = useListeDAttente();
  const [brouillons] = useBrouillonsDAvis();
  const [bilans] = useBilans();
  const dossiers = useMemeListe(useDossiers());

  /* LES RESTES ET LES RELANCES : de l'argent, pour qui voit les prix seulement. */
  const argent = useMemo(() => {
    if (!prix) return { restes: [], aAppeler: [] };
    const aujourdhui = jourDeCotonou(Date.now());
    const restes = restesDus(pieces, appts, { branchId: branch.id, aujourdhui, duXof: (a) => apptDueXof(a, byId) })
      .map((r) => ({ cle: r.cle, clientId: r.clientId, resteXof: r.resteXof, date: r.date }));
    const piecesDesContrats = new Set(contrats.map((c) => c.invoiceId).filter((x): x is string => !!x));
    const aAppeler = piecesAAppeler({
      pieces, branchId: branch.id, fiches: clients, familles, reglages: reglages.relances, journal: envois as never,
      aujourdhui, jourDe: jourDuSalon, resteDe: invoiceResteXof,
      estFormule: (f) => piecesDesContrats.has(f.id) || f.note?.startsWith('Abonnement') === true,
    }).map((x) => ({ clientId: x.f.clientId, resteXof: x.resteXof }));
    return { restes, aAppeler };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prix, pieces, appts, byId, branch.id, contrats, clients, familles, reglages.relances, envois, clefDuTarif]);

  return useMemo(() => {
    const aujourdhui = jourDeCotonou(maintenant);
    const noms = new Map(clients.map((c) => [c.id, c.name]));
    const offres = new Map<string, Offre>();
    for (const d of dossiers) if (d.clientId && d.offre && d.etape !== 'close' && !offres.has(d.clientId)) offres.set(d.clientId, d.offre);
    const salle = envoisEnSalle(envois as never[], branch.id, maintenant) as { statut?: string; partA?: string }[];
    const r = resumeDeLaSalle(salle as never, maintenant);
    const parId = new Map(appts.map((a) => [a.id, a]));
    const duJour = actionsDuJour({
      maintenant, aujourdhui, branchId: branch.id,
      nomDe: (id) => noms.get(id) ?? '',
      offreDe: (id) => offres.get(id),
      boites,
      recus,
      prisesDesBoites,
      salle: salle.length ? { attente: r.attente, tenus: r.tenus, mot: motDeLaSalle(r) } : null,
      rdvs: appts as unknown as RdvDuJour[],
      dureeDe: (x) => { const a = parId.get(x.id); return a ? apptDurationMin(a, byId) : 60; },
      resteDuRdv: (x) => { const a = parId.get(x.id); return a ? apptDueXof(a, byId) : 0; },
      libelleDe: (x) => { const a = parId.get(x.id); return a ? apptLabelDit(a, byId) : ''; },
      restes: argent.restes,
      aAppeler: argent.aAppeler,
      francs: (xof) => fmtMoney(xof, currency),
      attentes: joursQuiAttendent(attentes, aujourdhui, branch.id),
      avisARelire: reponsesARelire(brouillons),
      bilansARemettre: seancesSansBilan(appts, bilans, aujourdhui).length,
      devis: pieces.filter((p) => p.kind === 'devis'),
      devisDesDossiers: new Set(dossiers.map((d) => d.liens.devisId).filter((x): x is string => !!x)),
    });
    const toutes = sansLesFaites(appliqueLesPrises([...duJour, ...actionsDesDossiers(dossiers, maintenant)], prises, prisesDesBoites), faites, maintenant);
    const visibles = selonLesAcces(toutes, { voitLesPrix: prix, peut: (chemin) => peutVoir(role, chemin, mesDomaines) });
    return trieLesActions(visibles, maintenant);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maintenant, clients, dossiers, envois, branch.id, appts, boites, recus, prisesDesBoites, prises, faites, byId, argent, currency, attentes, brouillons, bilans, pieces, prix, role, accesTous, clefDuTarif]);
}
