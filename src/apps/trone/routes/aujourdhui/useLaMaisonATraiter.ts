import { useMemo } from 'react';
import { useBranch } from '../../../../shared/branches';
import { createStore, useStore } from '../../../../shared/store';
import { tetesVenues } from '../../../../shared/agenda';
import { joursAvantAnniversaire } from '../../../../shared/clients';
import { usePrets, pretsASurveiller, joursEntre } from '../../../../shared/foyer';
import { useCoffre, useObjectifs, objectifsASurveiller, useDepensesComptees, depensesDuMois } from '../../../../shared/finance';
import { useSignalements } from '../../../../shared/entre-deux';
import { enRetard as souciEnRetard, fileRangee, niveauDe } from '../../../../shared/entre-deux-pur';
import { useEngagements, useDevisRecus, useVersementsEngagement, litLesDossiers, bilanDesEngagements, restesDits } from '../../../../shared/engagements';
import { compositionsRecuesStore } from '../../../../shared/bridges';
import { useEnfantsDeclares } from '../../../../shared/enfants';
import { relancesAReprendre } from '../../../../shared/afaire';
import { etatDeLaTournee } from '../../../../shared/tournee';
import { nommeLeRendezVous } from '../../../../shared/message-du-foyer-pur';
import { attendEncore } from '../../../../shared/salle-des-envois';
import { SUJETS_DE_LA_MAISON, tachesDuTableau, type TacheDuTableau } from '../../../../shared/a-traiter-du-tableau-pur';
import { useEnvois } from '../equipe/data';
import { useClotureDuJour } from '../finances/useClotureDuJour';
import { useDepensesAValider, useLaVeilleEnNombres } from '../pilotage/tableau-de-bord-donnees';
import { addDaysISO, todayISO, useBranchAppointments, useBranchClients } from '../clients/_shared';

/* ══ LA MAISON, DANS AUJOURD'HUI · 1er décembre 2026 ════════════════════════
   La direction entrait par le Tableau de bord ; elle entre par Aujourd'hui
   (C01). Les sujets de la Maison que son « À traiter » portait (une pièce
   payée effacée, un écart de caisse, une dépense à valider, un prêt…) ne
   doivent pas disparaître de son entrée : ils passent par LA MÊME RÈGLE
   (`tachesDuTableau`), avec les nombres lus par les mêmes juges que le Tableau
   de bord. Les sujets qu'Aujourd'hui dit déjà cliente par cliente (messages,
   restes, réservations, demandes, appels, envois, cadence) n'y sont pas.
   Monté pour la direction seule : ces lectures sont celles du Tableau de bord. */

/* La mémoire « enfants déjà reçus » du Tableau de bord, lue telle quelle (même clé). */
const enfantsRecusVusStore = createStore<string[]>('mnd_enfants_recus_vus', []);

export type SujetDeLaMaison = TacheDuTableau & { vers: string };

/** Où mène chaque sujet depuis Aujourd'hui : son écran, ou le Tableau de bord
    quand c'est un de ses panneaux qui l'ouvre. */
const VERS_DU_SUJET: Record<string, string> = {
  effacees: '/la-journee', ecarts: '/tableau-de-bord', tiroirs: '/tableau-de-bord',
  'dep-jour': '/la-journee', 'dep-ecarts': '/la-journee', 'dep-mois': '/depenses', 'dep-sans': '/la-journee',
  'entre-deux': '/entre-deux', rappels: '/tableau-de-bord', livraisons: '/engagements',
  prets: '/prets', jalons: '/prets?onglet=objectifs', 'a-clore': '/la-journee', 'a-revoir': '/la-journee', gestes: '/la-journee',
  'dep-preparees': '/depenses', 'dep-completer': '/la-journee', compositions: '/tableau-de-bord',
  anniversaires: '/tableau-de-bord', enfants: '/customers', 'relances-j3': '/a-faire', engagements: '/engagements',
};

export function useLaMaisonATraiter(): SujetDeLaMaison[] {
  const { branch, currency } = useBranch();
  const today = todayISO();
  const appts = useBranchAppointments();
  const clients = useBranchClients();
  const journee = useClotureDuJour(today);
  const veille = useLaVeilleEnNombres();
  const depensesAValider = useDepensesAValider();
  const [lesPrets] = usePrets();
  const [lesMoves] = useCoffre();
  const [lesObjectifs] = useObjectifs();
  const expenses = useDepensesComptees();
  const signalements = useSignalements();
  const [engagements] = useEngagements();
  const [devisRecus] = useDevisRecus();
  const [versementsEng] = useVersementsEngagement();
  const [compositions] = useStore(compositionsRecuesStore);
  const [declares] = useEnfantsDeclares();
  const [enfantsVus] = useStore(enfantsRecusVusStore);
  const [envois] = useEnvois();

  return useMemo(() => {
    const pretsAVeiller = pretsASurveiller(lesPrets, branch.id, today);
    const jalonsAVeiller = objectifsASurveiller(lesObjectifs, lesMoves.filter((m) => m.branchId === branch.id), branch.id, today);
    const dep = journee.cloture.depenses?.comptes;
    const spent = depensesDuMois(expenses, branch.id, today.slice(0, 7));
    const file = fileRangee(signalements);
    const engagementsDus = bilanDesEngagements(litLesDossiers(engagements, devisRecus, versementsEng, branch.id, today));
    const demain = addDaysISO(today, 1);
    const rappelsALaMain = appts
      .filter((a) => a.date === demain && (a.status === 'confirmé' || a.status === 'en attente'))
      .filter((a) => {
        const e = etatDeLaTournee(envois.filter((x) => nommeLeRendezVous(x, a.id) && x.type === 'rappel-j1' && !attendEncore(x)));
        return e.rate || e.muet;
      }).length;
    const venues = tetesVenues(appts);
    const anniversaires = clients.filter((c) => !c.archived && c.branchId === branch.id && c.birthday && venues.has(c.id) && joursAvantAnniversaire(c.birthday) <= 2).length;
    const vus = new Set(enfantsVus);
    const enfants = declares.filter((d) => d.branchId === branch.id && d.statut === 'accepté' && !!d.clientCreeId && !vus.has(d.id)).length;
    const taches = tachesDuTableau({
      whatsapp: { n: 0, pressants: 0 },
      piecesEffacees: journee.alarmes.filter((x) => x.ouverte).length,
      ecartsDeCaisse: veille.ecarts, tiroirsOublies: veille.oublies.length,
      depenses: dep ?? null,
      zeroDepenseDuMois: spent === 0 && Number(today.slice(8, 10)) >= 2,
      santeOuverte: file.filter((s) => niveauDe(s.soucis) === 'sante').length,
      entreDeuxEnRetard: file.filter((s) => souciEnRetard(s, new Date().toISOString())).length,
      rappelsALaMain,
      livraisonsEnRetard: engagementsDus.livraisonsEnRetard.length,
      prets: { n: pretsAVeiller.length, enRetard: pretsAVeiller.filter((e) => !!e.prochaine && joursEntre(today, e.prochaine.date) < 0).length },
      jalons: { n: jalonsAVeiller.length, enRetard: jalonsAVeiller.filter((e) => e.retardXof > 0).length },
      aClore: journee.cloture.comptes.aEncaisser + journee.cloture.comptes.sansEtat,
      aRevoir: journee.cloture.comptes.aRevoir,
      gestesDeGrenat: journee.cloture.gestes.length,
      depensesAValider,
      factures: 0, rituels: 0, aRecevoir: 0, demandes: 0, appels: { n: 0, enRetard: 0 }, envoisAValider: 0,
      compositions: compositions.filter((r) => !r.traiteLe).length,
      anniversaires, enfants,
      reprisesARelancer: relancesAReprendre(appts, today, addDaysISO(today, 3)).length,
      engagements: { enCours: engagementsDus.enCours, sansDecharge: engagementsDus.sansDecharge, restesDits: restesDits(engagementsDus.restes, currency) },
      cadence: 0,
    });
    return taches.filter((t) => SUJETS_DE_LA_MAISON.has(t.k)).map((t) => ({ ...t, vers: VERS_DU_SUJET[t.k] ?? '/tableau-de-bord' }));
  }, [lesPrets, lesObjectifs, lesMoves, branch.id, today, journee, veille, depensesAValider, expenses, signalements, engagements, devisRecus, versementsEng,
    appts, envois, clients, enfantsVus, declares, compositions, currency]);
}

