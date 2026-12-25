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
import { actionsDuJour, motDeLaSalle, selonLesAcces, jourDeCotonou, type EchueLue, type RdvDuJour, type SignaleLu } from '../../../shared/aujourdhui-pur';
import { echeanceDeLaFacture, estEchue, signalesEnAttente } from '../../../shared/facturation-pur';
import { trieLesActions, type Action, type Offre } from '../../../shared/prochaine-action-pur';
import { actionsDesDossiers } from '../../../shared/dossiers-pur';
import { actionsDuBureau } from '../../../shared/bureau-d-opale-pur';
import { useLeBureauDOpale } from '../routes/finances/useLeBureauDOpale';
import { restesDus } from '../routes/vente/journee-de-caisse-pur';
import { peutVoir, voitLesPrix } from '../routes/index';
import { staffAccessStore, useEnvois } from '../routes/equipe/data';
import { apptDueXof, apptDurationMin, apptLabelDit, useBranchAppointments, useBranchClients, useClefDuTarif, useServicesById } from '../routes/clients/_shared';
import { useLesBoites, useLesBoitesDeLEquipe } from '../shell/useRecus';
import { useEstDirection } from '../routes/_vie';
import { recusDeLEquipe } from '../../../shared/conversations-de-l-equipe-pur';
import type { Boite } from '../../../shared/boite-unique-pur';
import { useConversationsLues } from '../../../shared/conversations-lues';
import { recusDesBoites } from '../../../shared/recus-pur';
import { envoisEnSalle } from '../shell/PastilleDeLaSalle';
import { useDossiers } from './useDossiers';
import { useClients } from '../../../shared/clients';
import { useMessagesWa } from '../../../shared/conversations';
import { openingForIso } from '../../../shared/settings';
import { predictNextVisitSelon } from '../../../shared/cadence-pur';
import { derniersMessagesHorsService } from '../../../shared/dernier-message-pur';
import { numerosEnStopDe } from '../../../shared/peut-on-lui-ecrire-pur';
import { useLesDixDuLundi } from '../../../shared/les-dix-du-lundi';
import { CLE_DES_DIX_DU_LUNDI, documentDuLundiLu } from '../../../shared/les-dix-du-lundi-pur';
import { documentDescendu, quandDocumentDescendu, quandTablePrete, tablePrete } from '../../../shared/sync';
import { serveurInjoignable } from '../../../shared/hors-ligne';
import { lesClientesASuggerer, voixDesDixDuLundi, type ASuggerer } from '../../../shared/suggerer-un-rendez-vous-pur';
import type { Appointment } from '../../../shared/agenda';

/** L'horloge d'Aujourd'hui : « En retard · 1 h 20 » avance à la minute. */
export function useMinuteDuJour(): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const i = window.setInterval(() => setT(Date.now()), 60_000);
    return () => window.clearInterval(i);
  }, []);
  return t;
}

/** CE QUE LA SUGGESTION LIT EST-IL DESCENDU ? Le carnet, les fiches, le
    journal des envois, le fil WhatsApp et les dix du lundi : sans eux, une
    cliente paraîtrait « jamais venue » ou « sans message » le temps du
    chargement. Aujourd'hui ne propose rien, et la fiche n'ouvre la carte
    par son adresse, qu'une fois tout lu. */
const TABLES_DE_LA_SUGGESTION = ['clients', 'appointments', 'envois', 'messages_wa'] as const;
export function useTablesDeLaSuggestion(): boolean {
  const lu = () => TABLES_DE_LA_SUGGESTION.every((t) => tablePrete(t)) && documentDescendu(CLE_DES_DIX_DU_LUNDI);
  const [pret, setPret] = useState(lu);
  useEffect(() => {
    if (pret) return undefined;
    let vivant = true;
    const relis = () => { if (vivant && lu()) setPret(true); };
    for (const t of TABLES_DE_LA_SUGGESTION) quandTablePrete(t, relis);
    void quandDocumentDescendu(CLE_DES_DIX_DU_LUNDI).then(relis);
    /* SANS RÉSEAU, LA COPIE DE L'APPAREIL FAIT FOI (la règle des documents,
       sync.ts) : au bout de quatre secondes, si le serveur est vraiment
       injoignable, le cache est tout ce qu'on a ; une session expirée hors
       ligne ne résout jamais ses tables. */
    const minuteur = window.setTimeout(() => {
      void serveurInjoignable().then((hors) => { if (vivant && hors) setPret(true); });
    }, 4000);
    return () => { vivant = false; window.clearTimeout(minuteur); };
  }, [pret]);
  return pret;
}

/** UNE LISTE QUI NE CHANGE PAS GARDE SON IDENTITÉ : la même liste rendue
    deux fois (mêmes éléments, même ordre) ne relance aucun calcul. */
const AUCUNE_BOITE: Boite[] = [];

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
  /* L'ÉQUIPE À PART (15 décembre 2026, « Fais aussi lire les messages de
     l'équipe dans Aujourd'hui », Yéman) : ses reçus non lus, pour la
     direction seule ; le personnel n'en reçoit de toute façon aucune ligne. */
  const direction = useEstDirection();
  const boitesDeLEquipeToutes = useLesBoitesDeLEquipe();
  const boitesDeLEquipe = direction ? boitesDeLEquipeToutes : AUCUNE_BOITE;
  const recusEquipe = useMemo(() => new Set(recusDeLEquipe(boitesDeLEquipe, lues).map((r) => r.cle)), [boitesDeLEquipe, lues]);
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
  const [tousLesClients] = useClients();
  const [messagesWa] = useMessagesWa();
  const [dixBrut] = useLesDixDuLundi();
  const suggestionPrete = useTablesDeLaSuggestion();
  /* LE BUREAU D'OPALE (25 décembre 2026) : une ligne par boîte qui appelle
     une main, de l'argent (pour qui voit les prix) ; la même prise que le
     panneau d'Aujourd'hui et de La journée. */
  const bureau = useLeBureauDOpale();

  /* SUGGÉRER UN RENDEZ-VOUS (2 décembre 2026) : les clientes qui ont dépassé
     leur rythme, une fois par jour du salon et à chaque changement du carnet,
     des envois ou des dix du lundi (pas à chaque minute). La Cadence de
     chacune n'est lue qu'une fois les gardes passées. */
  const jourDeLaSuggestion = jourDeCotonou(maintenant);
  const aSuggerer = useMemo((): ASuggerer[] => {
    if (!suggestionPrete) return [];
    const parCliente = new Map<string, Appointment[]>();
    for (const a of appts) {
      if (!a.clientId) continue;
      const l = parCliente.get(a.clientId);
      if (l) l.push(a); else parCliente.set(a.clientId, [a]);
    }
    const fiches = new Map(clients.map((c) => [c.id, c]));
    const ferme = (iso: string) => openingForIso(iso).closed;
    const sortants = messagesWa.filter((m) => m.sens === 'sortant' && !!m.clientId).map((m) => ({ sens: m.sens, clientId: m.clientId, quand: m.quand }));
    return lesClientesASuggerer({
      fiches: clients,
      rdvs: appts,
      aujourdhui: jourDeLaSuggestion,
      retardDe: (id) => {
        const c = predictNextVisitSelon(parCliente.get(id) ?? [], fiches.get(id), id, jourDeLaSuggestion, ferme);
        return c.predicted ? c.overdueDays : null;
      },
      numerosEnStop: numerosEnStopDe(tousLesClients),
      derniersMessages: derniersMessagesHorsService(envois as never, sortants),
      voixDuLundi: voixDesDixDuLundi(documentDuLundiLu(dixBrut), branch.id, jourDeLaSuggestion),
    });
  }, [suggestionPrete, jourDeLaSuggestion, appts, clients, tousLesClients, envois, messagesWa, dixBrut, branch.id]);

  /* LES RESTES ET LES RELANCES : de l'argent, pour qui voit les prix seulement. */
  const argent = useMemo(() => {
    if (!prix) return { restes: [], aAppeler: [], signales: [], echues: [] };
    const aujourdhui = jourDeCotonou(Date.now());
    /* LA FACTURATION (3 décembre 2026) : les paiements signalés et les factures échues. */
    const signales: SignaleLu[] = [];
    const echues: EchueLue[] = [];
    for (const f of pieces) {
      if (f.branchId !== branch.id || f.kind !== 'facture') continue;
      for (const s of signalesEnAttente(f)) signales.push({ pieceId: f.id, signaleId: s.id, numero: f.number, clientId: f.clientId, amountXof: s.amountXof, method: s.method, ...(s.reference ? { reference: s.reference } : {}), signaleLe: s.signaleLe });
      if (estEchue(f, aujourdhui)) echues.push({ pieceId: f.id, numero: f.number, clientId: f.clientId, resteXof: invoiceResteXof(f), echeance: echeanceDeLaFacture(f) });
    }
    const restes = restesDus(pieces, appts, { branchId: branch.id, aujourdhui, duXof: (a) => apptDueXof(a, byId) })
      .map((r) => ({ cle: r.cle, clientId: r.clientId, resteXof: r.resteXof, date: r.date }));
    const piecesDesContrats = new Set(contrats.map((c) => c.invoiceId).filter((x): x is string => !!x));
    const aAppeler = piecesAAppeler({
      pieces, branchId: branch.id, fiches: clients, familles, reglages: reglages.relances, journal: envois as never,
      aujourdhui, jourDe: jourDuSalon, resteDe: invoiceResteXof,
      estFormule: (f) => piecesDesContrats.has(f.id) || f.note?.startsWith('Abonnement') === true,
    }).map((x) => ({ clientId: x.f.clientId, resteXof: x.resteXof }));
    return { restes, aAppeler, signales, echues };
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
      boitesDeLEquipe,
      recusDeLEquipe: recusEquipe,
      prisesDesBoites,
      salle: salle.length ? { attente: r.attente, tenus: r.tenus, mot: motDeLaSalle(r) } : null,
      rdvs: appts as unknown as RdvDuJour[],
      dureeDe: (x) => { const a = parId.get(x.id); return a ? apptDurationMin(a, byId) : 60; },
      resteDuRdv: (x) => { const a = parId.get(x.id); return a ? apptDueXof(a, byId) : 0; },
      libelleDe: (x) => { const a = parId.get(x.id); return a ? apptLabelDit(a, byId) : ''; },
      restes: argent.restes,
      aAppeler: argent.aAppeler,
      signales: argent.signales,
      echues: argent.echues,
      francs: (xof) => fmtMoney(xof, currency),
      attentes: joursQuiAttendent(attentes, aujourdhui, branch.id),
      avisARelire: reponsesARelire(brouillons),
      bilansARemettre: seancesSansBilan(appts, bilans, aujourdhui).length,
      devis: pieces.filter((p) => p.kind === 'devis'),
      devisDesDossiers: new Set(dossiers.map((d) => d.liens.devisId).filter((x): x is string => !!x)),
      aSuggerer,
    });
    const duBureau = prix ? actionsDuBureau(bureau.dossiers, { francs: (xof) => fmtMoney(xof, currency) }) : [];
    const toutes = sansLesFaites(appliqueLesPrises([...duJour, ...actionsDesDossiers(dossiers, maintenant), ...duBureau], prises, prisesDesBoites), faites, maintenant);
    const visibles = selonLesAcces(toutes, { voitLesPrix: prix, peut: (chemin) => peutVoir(role, chemin, mesDomaines) });
    return trieLesActions(visibles, maintenant);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maintenant, clients, dossiers, envois, branch.id, appts, boites, recus, boitesDeLEquipe, recusEquipe, prisesDesBoites, prises, faites, byId, argent, currency, attentes, brouillons, bilans, pieces, prix, role, accesTous, clefDuTarif, aSuggerer, bureau.dossiers]);
}
