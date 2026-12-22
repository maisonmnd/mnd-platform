import { Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown, Gem, LogOut, Menu, Sparkles, X } from 'lucide-react';
import { peutVoir, premierEcranVisible, cheminOuvert, reunionDe, laBarre, entreeAllumee, type TroneRoute } from '../routes/index';
import { staffAccessStore } from '../routes/equipe/data';
import { createStore, useStore } from '../../../shared/store';
import NotificationsBell from './Notifications';
import Trouver from './Trouver';
import PrixRapide from './PrixRapide';
import MenuCreer from './MenuCreer';
import { FenetreEnUnePhrase, usePeutPoserEnUnePhrase } from './AgentDesRendezVous';
import LiensAEnvoyer from './LiensAEnvoyer';
import Recherche from './Recherche';
import BoutonDictee from './BoutonDictee';
import BarreDuBas from './BarreDuBas';
import MenuDesInitiales from './MenuDesInitiales';
import ProgrammerUnWhatsApp from './ProgrammerUnWhatsApp';
import { useLaMainDesEnvoisProgrammes } from '../routes/clients/envois-programmes-donnees';
import { AppelQuiSonne } from './AppelQuiSonne';
import { PastilleDeLaSalle } from './PastilleDeLaSalle';
import { useRecus, useRecusDeLEquipe } from './useRecus';
import { motDeLaPastilleDeLEquipe } from '../../../shared/conversations-de-l-equipe-pur';
import { titreDeBase, titreDeLOnglet } from '../../../shared/recus-pur';
import { useReprisesNuesVivant } from './useReprisesNuesVivant';
/* La pastille ronde du menu (26 octobre 2026) : sa feuille n'était importée nulle part jusqu'au 6 novembre 2026. */
import './shell.css';
import { marquerAppelFait } from '../../../shared/appels';
import { RdvModal, type RdvInitial } from '../routes/clients/_shared';
import { useActions } from '../prochaine-action/useActions';
import { useDossiers } from '../prochaine-action/useDossiers';
import { aTraiterPourTous } from '../../../shared/aujourdhui-pur';
import { pastilleDesDemandes } from '../../../shared/dossiers-pur';
import { gardeLeDossier, rdvsDeLaCliente } from '../prochaine-action/rendez-vous-du-dossier';
import { RdvFoyerHote } from '../routes/clients/RdvFoyer';

/* LE MENU À DEUX ÉTAGES (chantier ③). Le QUOTIDIEN — les gestes du comptoir —
   reste toujours déplié ; le reste se replie, et s'en souvient PAR POSTE
   (jamais synchronisé : l'habitude d'un écran n'est pas une donnée de la
   Maison).

   LE CARNET ET LE CATALOGUE Y ENTRENT le 16 août (demande de Yéman). Le
   Carnet vivait sous « Clients & agenda », replié, alors qu'on l'ouvre autant
   que le Calendrier — c'est là qu'on lit la journée qui vient et qu'on
   encaisse au passage. Le Catalogue vivait sous « Vente » : c'est pourtant la
   carte de la Maison, ouverte à chaque prix qu'on vérifie et à chaque
   prestation qu'on retouche. */
/* Le Fil et le Tableau APRÈS le Catalogue — l'ordre du comptoir d'abord,
   le registre interne ensuite (Yéman, 18 août).

   LA CAISSE POS EN REDESCEND le 25 août : on encaisse depuis « + Encaisser »,
   qui est déjà dans l'en-tête, et depuis le Carnet — la ligne du menu faisait
   double emploi. Elle retrouve sa place sous « Vente ». */
/* LE QUOTIDIEN EST À LA MAIN — 22 septembre 2026. « Enlève tout du quotidien
   et remets-les à leurs places. Permets-moi de déplacer selon mes envies ce
   que je veux vers le quotidien » (Yéman). Il n'est plus un groupe de la
   barre ni un département : une liste VIDE au départ, que chaque poste
   remplit lui-même depuis le mode rangement, et qui vit PAR POSTE comme
   l'ordre des onglets. Un écran n'y paraît que s'il est visible : s'il se
   ferme un jour à cette personne, il en sort de lui-même. */
const quotidienStore = createStore<string[]>('mnd_trone_quotidien', []);
const menuDeplieStore = createStore<Record<string, boolean>>('mnd_trone_menu_deplie', {});

/* ── LA MAIN RANGE SON MENU — 22 août 2026 ──────────────────────────
   « Me permettre de déplacer moi-même ce que je veux dans le quotidien de la
   navigation bar. Monter et descendre les onglets. »

   L'ordre du menu était écrit dans le code, le même pour tout le monde. Or
   il n'y a pas UN bon ordre : Yéman ouvre le Carnet dix fois par jour, Gérard
   pointe et s'en va. L'ordre est donc une habitude, pas une donnée de la
   Maison — il vit PAR POSTE, comme le repli des groupes, et ne se synchronise
   jamais.

   La clé est le nom du groupe (« Le quotidien », « Pilotage »…) ; la valeur,
   les chemins dans l'ordre voulu. */
const navOrdreStore = createStore<Record<string, string[]>>('mnd_trone_nav_ordre', {});
/** Les vues de Perle (`/perle?vue=`) qui prennent toute la page (18 novembre 2026). */
const VUES_PLEINE_PAGE: ReadonlySet<string> = new Set(['conversations', 'avis', 'offres']);

/** L'ORDRE DE LA MAIN, PUIS CELUI DU CODE. Ce qui a été rangé passe d'abord,
    dans l'ordre voulu ; ce qui n'y figure pas — un écran arrivé depuis, un
    écran qu'un rôle vient d'ouvrir — suit à la fin, à sa place d'origine.
    Ainsi un écran neuf ne disparaît JAMAIS parce qu'un rangement d'hier ne le
    connaissait pas. */
const selonLaMain = <T extends { path: string }>(voulu: string[] | undefined, items: T[]): T[] => {
  if (!voulu || voulu.length === 0) return items;
  const rang = new Map(voulu.map((p, i) => [p, i]));
  const connus = items.filter((it) => rang.has(it.path)).sort((a, b) => rang.get(a.path)! - rang.get(b.path)!);
  const nouveaux = items.filter((it) => !rang.has(it.path));
  return [...connus, ...nouveaux];
};
import { useReconcileClients } from './useReconcileClients';
import { useRattacheLesReservations } from './useRattacheLesReservations';
import { useMndPayRattache } from './useMndPayRattache';
import { useReglementsEnLigne } from './useReglementsEnLigne';
import { useLaMainDeGrenat } from './useLaMainDeGrenat';
import { useLaFinDuRituel } from './useLaFinDuRituel';
import { useLesEncaissementsDeLEquipe } from './useLesEncaissementsDeLEquipe';
import { useLectureDesCaptures } from './useLectureDesCaptures';
import { useLaReleveArrive } from './useLaReleveArrive';
import { useParrainageVivant } from './useParrainageVivant';
import { useFormulesRapides } from './useFormulesRapides';
import { usePersonaVivant } from './usePersonaVivant';
import { usePassageVivant } from './usePassageVivant';
import { useSansLocksVivant } from './useSansLocksVivant';
import { useSaisonDesFetes } from './useSaisonDesFetes';
import { useVerrouDuPoste, postePartageStore } from './useVerrouDuPoste';
import { useBranch } from '../../../shared/branches';
import { useBrouillonsDAvis } from '../../../shared/ia-avis';
import { reponsesARelire } from '../../../shared/avis-rubrique-pur';
import { useHouseIdentity, fuseauIana } from '../../../shared/identite';
import { Seal, Modal, toast } from '../../../ds/components';
import { useAuth, useMaTete, signOut, matriceSurLAppareil } from '../../../shared/auth';
import { teteGardee } from '../../../shared/hors-ligne';
import { AttenteDeLaMaison } from './AttenteDeLaMaison';
import { cashboxesStore, useToutesLesCaisses } from '../../../shared/finance';
import { decisionsDesCaisses } from '../../../shared/decisions-des-caisses-pur';
import { basculeDuMomopay } from '../../../shared/momopay-de-la-maison-pur';
import { autoConfigStore } from '../routes/equipe/data';
import { quandTablePrete } from '../../../shared/sync';
import { BoutonDesCles } from '../auth/Empreinte';
import { documentDescendu, quandDocumentDescendu } from '../../../shared/sync';
import { useFil, mesDemandes } from '../../../shared/fil';
import { subscribeSync, getSyncState, reprendsMaVersion } from '../../../shared/sync';
import { ecouteLesEffacementsGardes } from '../../../shared/sync';
import { alerte } from '../../../ds/components';
import { abonneLaVersion, nouvelleVersionPrete } from '../../../shared/version';
import { abonneLaFile, versionDeLaFile, gestesEnAttente, gestesParTable, lisLesConflits, oublieLeConflit, oublieTousLesConflits, champsQuiDifferent, type Conflit } from '../../../shared/file-d-attente';
/* Le miroir du stock déclare ses champs dérivés au chargement : la pastille
   doit le savoir dès l'ouverture, avant qu'un écran de vente ne l'importe. */
import '../../../shared/stock';
import { abonneLesAppels, versionDesAppels, appelsEnAttente, lisLesAppels, lisLesRefus, oublieLeRefus, refusEnFrancais, type AppelRefuse } from '../../../shared/appels-en-attente';
import { CARTE_DES_TABLES } from '../../../shared/journal';
import { ecouteLesPauses, pausesDites } from '../../../shared/ecriture-automatique';
import { useClients, clientsStore } from '../../../shared/clients';
import { useAppointments, appointmentsStore } from '../../../shared/agenda';
import { useInvoices, invoicesStore } from '../../../shared/finance';
import { pointsHistoryStore } from '../../../shared/offers';
import { houseSettingsStore } from '../routes/equipe/data';

/* Pastille de synchronisation — l'angle mort du comptoir : sans elle, un échec
   de poussée restait en console et une facture pouvait n'exister que sur ce
   poste sans que personne ne le sache. Un mot, une couleur, la vérité. */
function SyncDot() {
  const s = useSyncExternalStore(subscribeSync, getSyncState, getSyncState);
  /* CE QUE LA BASE A GARDÉ SE DIT (1er décembre 2026, A4) : une suppression
     que la direction seule peut faire revient à sa place, avec sa raison. */
  useEffect(() => ecouteLesEffacementsGardes((e) => alerte(e.phrase)), []);
  /* LA FILE D'ATTENTE SE COMPTE — 4 octobre 2026 (maquette « Le Trône hors
     ligne ») : combien de gestes attendent le réseau sur ce téléphone, et les
     conflits du « dernier geste gagne », qui s'ouvrent d'un clic. */
  useSyncExternalStore(abonneLaFile, versionDeLaFile, versionDeLaFile);
  /* ET LES ENVOIS QUI ATTENDENT LE RÉSEAU (temps 3) : un WhatsApp, une
     notification, gardés sur l'appareil ; et ceux que le serveur a refusés. */
  useSyncExternalStore(abonneLesAppels, versionDesAppels, versionDesAppels);
  const enAttente = gestesEnAttente();
  const envois = appelsEnAttente();
  const refus = lisLesRefus();
  const conflits = lisLesConflits();
  const [conflitsOuverts, setConflitsOuverts] = useState(false);
  const aMontrer = enAttente + envois + conflits.length + refus.length > 0;
  /* LES AUTOMATISMES QUI SE TAISENT (1er octobre 2026) : un poste qui réécrit les fiches
     en boucle les met en pause, et la pastille le dit au lieu de tourner sans fin. */
  const pauses = useSyncExternalStore(ecouteLesPauses, pausesDites, pausesDites);
  if (!s.enabled) return null;
  const mode = !s.online ? 'off' : s.failed > 0 ? 'err' : s.pending > 0 ? 'wait' : 'ok';
  /* EN ÉCHEC, ON NOMME — ET ON DIT POURQUOI. Nommer les tables (6 août) a évité
     d'ouvrir la console pour savoir LESQUELLES ; le 9 août il a fallu la rouvrir
     pour savoir POURQUOI. Or la cause change tout : une migration jamais collée
     se répare en trente secondes, un réseau coupé s'attend. Les causes se
     regroupent — trois tables absentes font une phrase, pas trois.
     `supabase/audit_synchro.sql` confirme en base ce que cette phrase avance. */
  const parRaison = new Map<string, string[]>();
  for (const f of s.failedWhy) {
    const l = parRaison.get(f.raison);
    if (l) l.push(f.table);
    else parRaison.set(f.raison, [f.table]);
  }
  const causes = [...parRaison.entries()].map(([raison, tables]) => `${tables.join(', ')}, ${raison}`);
  const premiere = [...parRaison.entries()][0];
  /* ══ LE DIRECT TOMBÉ SE DIT — 14 septembre 2026 ═══════════════════
     « Les messages arrivent avec du retard » (Yéman). Rien n'était perdu :
     le canal temps réel était à terre et l'écran ne se relisait qu'au retour
     de focus. Une pastille verte pendant qu'un écran traîne apprend à ne plus
     la croire. */
  const enRetard = s.directEnPanne.length;
  const gestesDits = [
    enAttente ? `${enAttente} geste${enAttente > 1 ? 's' : ''}` : '',
    envois ? `${envois} envoi${envois > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ') + ' en attente';
  const labelDeBase = mode === 'off' ? (enAttente + envois ? `Hors ligne · ${gestesDits}` : 'Hors ligne')
    : mode === 'err'
      ? (premiere
          ? `Synchro en échec · ${premiere[1].length > 2 ? `${premiere[1].length} tables` : premiere[1].join(', ')}, ${premiere[0]}${s.reprises.length ? ' · nouvel essai en cours' : ''}`
          : 'Synchro en échec')
    /* LA PASTILLE NOMME CE QUI ATTEND (1er octobre 2026) : une table, on la dit ; plusieurs, on les compte.
       Une attente qui dure se lit alors d'un coup d'œil, sans ouvrir la console. */
    : mode === 'wait' ? `Synchronisation… ${s.pendingNames.length === 1 ? `· ${s.pendingNames[0].replace(/^doc:/, '')}` : s.pendingNames.length > 1 ? `· ${s.pendingNames.length} tables` : ''}`.trim()
    /* LE MOT JUSTE (2 octobre 2026) : la pastille disait « un autre poste réécrit
       les fiches », et il n'y avait pas d'autre poste. Elle dit ce qu'elle sait. */
    : pauses ? 'Synchronisé · un automatisme en pause'
    : enRetard ? 'Synchronisé · direct en panne'
    : enAttente + envois ? `Synchronisation · ${gestesDits}` : 'Synchronisé';
  const label = [
    labelDeBase,
    conflits.length ? `${conflits.length} conflit${conflits.length > 1 ? 's' : ''}` : '',
    refus.length ? `${refus.length} envoi${refus.length > 1 ? 's' : ''} refusé${refus.length > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ');
  const color = mode === 'ok'
    ? (enRetard || pauses ? 'var(--color-copper)' : '#6e7c5c')
    : mode === 'wait' ? 'var(--color-copper)' : '#8f3b30';
  const title =
    mode === 'off' ? `Hors ligne. ${enAttente ? `${gestesDits} sur ce téléphone : ils` : 'Les écritures'} restent ici, même si l’application se ferme, et partiront au retour du réseau. Le geste le plus récent l’emporte.`
    : mode === 'err'
      ? `Refusé par le serveur :\n${causes.join('\n') || 'cause non nommée'}\n\nUn refus de DROIT n'allume pas cette pastille : ce qui s'affiche ici est une vraie panne.${s.reprises.length
        ? ' Le serveur ne répond pas : la Maison réessaie d’elle-même, de plus en plus espacé, jusqu’à ce qu’il revienne.'
        : ' Ce refus ne guérira pas en attendant : il faut agir sur la base, puis refaire une modification pour relancer.'}`
    : mode === 'wait' ? `Écritures locales en cours d’envoi :
${s.pendingNames.map((t) => t.replace(/^doc:/, '')).join(', ') || 'aucune table nommée'}

Si cela dure plus d’une minute, une donnée se réécrit en boucle : rechargez ce poste, puis les autres postes ouverts.`
    : pauses
      ? `Tout est enregistré. Mais un automatisme réécrivait les mêmes données en boucle : il a été mis en pause.\n\n`
        + `En pause un quart d’heure sur ce poste : ${pauses.split(',').join(', ')}.\n\n`
        + 'Vos gestes à la main s’enregistrent normalement. Si la pastille revient après un rechargement, le panneau « Cet appareil » des Paramètres dit ce qui se réécrit.'
    : enRetard
      ? `Tout est enregistré, mais le direct est tombé sur ${enRetard === 1 ? 'une table' : `${enRetard} tables`} :\n`
        + `${s.directEnPanne.slice(0, 6).join(', ')}${enRetard > 6 ? '…' : ''}\n\n`
        + 'Rien n’est perdu : ces écrans se relisent chaque minute au lieu de s’annoncer, '
        + 'et le direct se rebranche tout seul, de plus en plus espacé.'
      : 'Toutes les écritures sont sur le serveur.';
  return (
    <>
      <span
        className={`tr-top__sync${label === 'Synchronisé' ? ' est-calme' : ''}`}
        title={aMontrer ? `${title}\n\nCliquez pour voir la file d’attente.` : title}
        role="status"
        style={aMontrer ? { cursor: 'pointer' } : undefined}
        onClick={aMontrer ? () => setConflitsOuverts(true) : undefined}
      >
        <span className="tr-top__sync-dot" style={{ background: conflits.length || refus.length ? 'var(--color-copper)' : color }} />
        <span className="tr-top__sync-mot">{label}</span>
      </span>
      {conflitsOuverts && <LaFileDAttente conflits={conflits} refus={refus} onClose={() => setConflitsOuverts(false)} />}
    </>
  );
}

/* ══ UNE NOUVELLE VERSION EST PRÊTE — 4 octobre 2026 (« hors ligne », temps 3) ══
   Annoncée, jamais imposée pendant une saisie : le bouton recharge quand on
   veut, et le retour sur l'application le fera de lui-même. */
function BanniereDeVersion() {
  const prete = useSyncExternalStore(abonneLaVersion, nouvelleVersionPrete, nouvelleVersionPrete);
  if (!prete) return null;
  return (
    <div
      role="status"
      style={{
        position: 'fixed', left: 16, right: 16, bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', zIndex: 200,
        maxWidth: 520, margin: '0 auto', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
        background: 'var(--color-indigo)', color: 'var(--color-ivoire)', borderRadius: 4, padding: '10px 14px', boxShadow: 'var(--shadow-md)',
      }}
    >
      <span style={{ fontSize: 13 }}>Une nouvelle version du Trône est prête. Vos gestes en cours sont gardés.</span>
      <button className="mnd-btn mnd-btn--sm" style={{ background: 'var(--color-copper)', borderColor: 'var(--color-copper)', color: '#fff' }} onClick={() => location.reload()}>
        Recharger
      </button>
    </div>
  );
}

/* ══ LES CONFLITS DU DERNIER GESTE — 4 octobre 2026 ══════════════════════
   Une même ligne a changé ici et ailleurs pendant une coupure : le geste le
   plus récent a gagné. L'autre n'est pas perdu : on le lit ici, et on peut le
   reprendre (un geste neuf, qui gagne à son tour). */
function LaFileDAttente({ conflits, refus, onClose }: { conflits: Conflit[]; refus: AppelRefuse[]; onClose: () => void }) {
  /* LE PANNEAU ENTIER — 4 octobre 2026 (temps 3) : ce qui attend le réseau
     (gestes par écran, envois un à un), puis ce qui demande un regard
     (conflits, envois refusés). */
  const parTable = gestesParTable();
  const envoisEnAttente = lisLesAppels();
  const heureCourte = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ecranDe = (t: string) => (t.startsWith('doc:') ? 'Réglages' : CARTE_DES_TABLES[t]?.ecran ?? t);
  return (
    <Modal title="La file d’attente" onClose={onClose} width={640}>
      {/* L'air sous la phrase d'entrée (29 octobre 2026) : le premier titre
          (« Envois refusés par la Maison ») s'y collait. */}
      <p className="mnd-muted" style={{ fontSize: 12.5, marginTop: 0, marginBottom: 16 }}>
        Ce qui est fait sur ce téléphone et n’a pas encore atteint la Maison. Tout part de soi-même au retour du réseau, même si l’application se ferme entre-temps.
      </p>
      {parTable.length === 0 && envoisEnAttente.length === 0 && conflits.length === 0 && refus.length === 0 && (
        <div className="trc-empty">Rien en attente. Ce téléphone et la Maison disent la même chose.</div>
      )}
      {parTable.length > 0 && (
        <div style={{ display: 'grid', gap: 4, marginBottom: 12 }}>
          <div className="mnd-eyebrow">Gestes en attente</div>
          {parTable.map((g) => (
            <div key={g.table} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, borderTop: '1px solid var(--hairline)', padding: '6px 0' }}>
              <span>{ecranDe(g.table)} · {g.n} geste{g.n > 1 ? 's' : ''}</span>
              <span className="mnd-muted">depuis {heureCourte(g.depuis)}</span>
            </div>
          ))}
        </div>
      )}
      {envoisEnAttente.length > 0 && (
        <div style={{ display: 'grid', gap: 4, marginBottom: 12 }}>
          <div className="mnd-eyebrow">Envois en attente</div>
          {envoisEnAttente.map((e) => (
            <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, borderTop: '1px solid var(--hairline)', padding: '6px 0' }}>
              <span>{e.dit}</span>
              <span className="mnd-muted">{heureCourte(e.at)}</span>
            </div>
          ))}
        </div>
      )}
      {refus.length > 0 && (
        <div style={{ display: 'grid', gap: 4, marginBottom: 12 }}>
          <div className="mnd-eyebrow">Envois refusés par la Maison</div>
          {refus.map((r) => (
            <div key={r.id} style={{ display: 'grid', gap: 4, fontSize: 13, borderTop: '1px solid var(--hairline)', padding: '6px 0' }}>
              <span>{r.dit} · {heureCourte(r.at)}</span>
              <span className="mnd-muted" style={{ fontSize: 12 }}>{refusEnFrancais(r.refus)} · il n’est pas parti, refaites-le si besoin.</span>
              <span><button className="mnd-btn mnd-btn--sm" onClick={() => oublieLeRefus(r.id)}>Compris</button></span>
            </div>
          ))}
        </div>
      )}
      {conflits.length > 0 && <div className="mnd-eyebrow" style={{ marginTop: 4 }}>Conflits</div>}
      <LesConflits conflits={conflits} />
    </Modal>
  );
}

function LesConflits({ conflits }: { conflits: Conflit[] }) {
  const heure = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const nom = (c: Conflit, j: string | null): string => {
    /* « null » : la ligne supprimée ailleurs (10 octobre 2026). */
    if (!j || j === 'null') return 'supprimée';
    try {
      const d = JSON.parse(j) as Record<string, unknown>;
      return CARTE_DES_TABLES[c.table]?.nomme(d) ?? String(d.name ?? d.label ?? d.number ?? c.id);
    } catch { return c.id; }
  };
  const ecran = (c: Conflit) => CARTE_DES_TABLES[c.table]?.ecran ?? (c.table === 'documents' ? 'Réglages' : c.table);
  /* CE QUI DIFFÈRE, CHAMP PAR CHAMP — 4 octobre 2026. Le nom seul des deux
     côtés laissait croire à deux versions identiques : on montre ce qui a
     vraiment changé, avec les deux valeurs. */
  /* PAS DE TIRET CADRATIN À L'ÉCRAN (10 octobre 2026, revue de code) : une
     valeur absente se dit « vide ». */
  const valeurDe = (j: string | null, k: string): string => {
    if (!j || j === 'null') return 'vide';
    try {
      const v = (JSON.parse(j) as Record<string, unknown>)[k];
      if (v === undefined || v === null || v === '') return 'vide';
      const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return t.length > 48 ? `${t.slice(0, 47)}…` : t;
    } catch { return 'vide'; }
  };
  if (conflits.length === 0) return null;
  return (
    <>
      <p className="mnd-muted" style={{ fontSize: 12.5, marginTop: 4 }}>
        Pendant une coupure, ces lignes ont changé sur ce téléphone et ailleurs. Le geste le plus récent a été gardé ; l’autre est ici, et se reprend d’un clic.
      </p>
      {conflits.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="mnd-btn mnd-btn--sm" onClick={oublieTousLesConflits} title="Les versions gardées sont déjà celles de la Maison : rien n'est défait.">
            Tout garder ainsi ({conflits.length})
          </button>
        </div>
      )}
      {conflits.map((c) => {
        /* SUPPRIMÉE AILLEURS (10 octobre 2026, revue de code, reprise) : une
           suppression ne dit pas son heure, et l'arbitre la date de NOTRE
           geste. Elle se dit donc « constatée » à l'heure où le poste l'a
           vue, et le détail champ par champ se tait : tout diffère. */
        const supprimee = c.leur === 'null';
        const notreGagne = !supprimee && Date.parse(c.notreAt) > Date.parse(c.leurAt);
        return (
          <div key={`${c.table}-${c.id}-${c.vuLe}`} style={{ borderTop: '1px solid var(--hairline)', padding: '12px 0', display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 13.5 }}><b style={{ fontWeight: 500 }}>{ecran(c)}</b> · {nom(c, c.leur)}</div>
            {(() => {
              const champs = champsQuiDifferent(c);
              if (c.notre === null || supprimee || champs.length === 0) return null;
              return (
                <div className="mnd-muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  Ce qui diffère : {champs.slice(0, 4).map((k) => (
                    <span key={k} style={{ display: 'inline-block', marginRight: 10 }}>
                      <b style={{ fontWeight: 500 }}>{k}</b> {valeurDe(c.leur, k)} → {valeurDe(c.notre, k)}
                    </span>
                  ))}{champs.length > 4 ? ` et ${champs.length - 4} autre${champs.length - 4 > 1 ? 's' : ''}` : ''}
                </div>
              );
            })()}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, fontSize: 12.5 }}>
              <div style={{ border: '1px solid var(--hairline)', borderRadius: 3, padding: '6px 9px' }}>
                <div className="mnd-muted" style={{ fontSize: 10.5, letterSpacing: '.12em', textTransform: 'uppercase' }}>{supprimee ? `Gardée · supprimée ailleurs · constatée le ${heure(c.vuLe)}` : `${notreGagne ? 'Écartée' : 'Gardée'} · ailleurs · ${heure(c.leurAt)}`}</div>
                {nom(c, c.leur)}
              </div>
              <div style={{ border: '1px solid var(--hairline)', borderRadius: 3, padding: '6px 9px' }}>
                <div className="mnd-muted" style={{ fontSize: 10.5, letterSpacing: '.12em', textTransform: 'uppercase' }}>La vôtre · ce téléphone · {heure(c.notreAt)}</div>
                {nom(c, c.notre)}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="mnd-btn mnd-btn--sm mnd-btn--ghost" onClick={() => { reprendsMaVersion(c); }}>Reprendre ma version</button>
              <button className="mnd-btn mnd-btn--sm" onClick={() => oublieLeConflit(c.table, c.id, c.vuLe)}>C’est bien ainsi</button>
            </div>
          </div>
        );
      })}
    </>
  );
}

/* LA DATE DU SALON, PAS CELLE DU TÉLÉPHONE. Le fuseau des Paramètres entre
   ici : la Souveraine en voyage voit le jour du salon en haut du Trône. */
const fmtDate = (d: Date, timeZone: string) =>
  d
    .toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone })
    .toUpperCase();

export default function Shell() {
  const { branch, branches, setBranch, currency } = useBranch();
  /* L'identité signe la barre latérale et règle l'horloge (Paramètres). */
  const [identite] = useHouseIdentity();
  const { session } = useAuth();
  const { tete: staff, pret: teteSue } = useMaTete();
  const role = staff?.role;

  /* ══ LES DÉCISIONS DU 17 OCTOBRE SUR LES AUTRES CAISSES ══════════════
     BIIC à part, Caisse Indépendantes remplacée, l'histoire des années
     passées (`decisionsDesCaisses`). Posées une fois, par la direction, une
     fois la table des caisses descendue du serveur : jamais sur une copie
     d'appareil périmée. */
  const [lesCaisses] = useToutesLesCaisses();
  const estDirectionDuShell = role === 'souverain' || role === 'gerant';
  useEffect(() => {
    if (!estDirectionDuShell) return;
    quandTablePrete('cashboxes', () => {
      const jour = new Date().toISOString().slice(0, 10);
      if (decisionsDesCaisses(cashboxesStore.get(), jour)) {
        cashboxesStore.set((prev) => decisionsDesCaisses(prev, jour) ?? prev);
      }
    });
  }, [estDirectionDuShell, lesCaisses]);

  /* LE MOMOPAY DE LA MAISON — 19 octobre 2026 (code 909099, MAISON MND) : les
     réglages qui portent encore l'ancien compte d'ACIA 1 basculent, une fois,
     par la direction, une fois le document descendu du serveur. Une valeur
     tapée autrement à la main ne bouge pas. */
  useEffect(() => {
    if (!estDirectionDuShell) return;
    let vivant = true;
    void quandDocumentDescendu('mnd_auto_config').then(() => {
      if (!vivant) return;
      const patch = basculeDuMomopay(autoConfigStore.get() as { momoQr?: string; momoUssd?: string; momoMarchand?: string });
      if (patch) autoConfigStore.set((prev) => ({ ...prev, ...patch }));
    });
    return () => { vivant = false; };
  }, [estDirectionDuShell]);

  /* LA MATRICE DOIT ÊTRE DESCENDUE, ELLE AUSSI — 31 août 2026. Savoir QUI
     regarde ne suffit pas : tant que ses accès ne sont pas arrivés, la matrice
     vide se lit « aucun refus posé », et le menu s'ouvre plus large qu'il ne
     devrait avant de se refermer. Sur un appareil déjà venu, elle est en cache
     et cette attente ne se voit pas. */
  /* L'APPAREIL QUI LA CONNAÎT N'ATTEND PAS — 18 décembre 2026 (« la porte
     unique ») : la personne dont la tête est gardée ici (moins de 7 jours) a
     laissé la matrice sur l'appareil à sa dernière synchronisation ; elle
     sert tout de suite, et la descente la remplace. La porte (`StaffGate`)
     a d'ailleurs déjà attendu les deux quand elle a dû attendre : ce garde
     n'est plus qu'un filet. */
  const [matriceSue, setMatriceSue] = useState(() => documentDescendu('mnd_staff_access')
    || (!!teteGardee(session?.user?.id) && matriceSurLAppareil()));
  useEffect(() => {
    if (matriceSue) return;
    let vivant = true;
    void quandDocumentDescendu('mnd_staff_access').then(() => { if (vivant) setMatriceSue(true); });
    return () => { vivant = false; };
  }, [matriceSue]);
  /* Les domaines ouverts EN PLUS a cette personne. Clef : son identifiant de
     compte — le seul qui ne change pas quand un nom se corrige. */
  const acces = useStore(staffAccessStore)[0];
  const mesDomaines = acces[staff?.user_id ?? ''] ?? {};
  const navigate = useNavigate();
  const emplacement = useLocation();
  const [allClients] = useClients();
  /* ALT + P OUVRE PERLE, depuis tout écran (21 novembre 2026), pour la
     direction seule. `code` et non `key` : sur un Mac, Option + P écrit « π ». */
  const ouvrePerle = peutVoir(staff?.role, '/demander', mesDomaines);
  useEffect(() => {
    if (!ouvrePerle) return undefined;
    const h = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyP') { e.preventDefault(); navigate('/demander'); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [ouvrePerle, navigate]);

  /* CACHER UN LIEN NE SUFFIT PAS. Une adresse tapée à la main, un favori posé
     un jour où l'accès était ouvert, un lien reçu d'un collègue : la barre ne
     protège rien. On renvoie donc vers l'écran d'accueil du rôle dès que la
     route demandée ne lui est pas ouverte.

     Ce n'est toujours qu'une garde D'ÉCRAN — la vraie barrière est côté
     serveur, dans les politiques RLS de Supabase. Un maître déterminé lit la
     base par l'API, quoi qu'affiche Le Trône. */
  useEffect(() => {
    if (!role) return;
    if (peutVoir(role, emplacement.pathname, mesDomaines)) return;
    /* ON NE RENVOIE QUE VERS UNE PORTE OUVERTE — 31 août 2026. Renvoyer vers
       `accueilDe(role)` sans vérifier faisait tourner l'application sur
       elle-même le jour où cet écran-là se fermait : la garde refuse, la
       redirection y retourne, et personne n'entre plus. */
    const ou = premierEcranVisible(role, mesDomaines);
    if (ou && ou !== emplacement.pathname) navigate(ou, { replace: true });
  }, [role, emplacement.pathname, navigate, mesDomaines]);

  /* Remise à zéro PONCTUELLE des points Cercle (décision maison, juil. 2026) :
     compteurs à 0 + historique vidé, UNE fois — marqueur synchronisé pour ne
     jamais rejouer. On attend l'hydratation (liste non vide) avant de poser le
     marqueur, sinon un passage à vide « consommerait » la remise à zéro.
     L'attribution reste coupée tant que Cercle MND ne l'active pas. */
  useEffect(() => {
    if (houseSettingsStore.get()['points_reset_2026_07']) return;
    const list = clientsStore.get();
    if (list.length === 0) return; // pas encore hydraté — on repassera
    if (list.some((c) => (c.loyaltyPoints ?? 0) > 0)) {
      clientsStore.set((prev) => prev.map((c) => ((c.loyaltyPoints ?? 0) > 0 ? { ...c, loyaltyPoints: 0 } : c)));
    }
    if (pointsHistoryStore.get().length > 0) pointsHistoryStore.set(() => []);
    houseSettingsStore.set((prev) => ({ ...prev, points_reset_2026_07: true }));
  }, [allClients]);

  const [allAppts] = useAppointments();

  /* Réajustement PONCTUEL des rituels déjà SOLDÉS sans prix d'origine : on fige
     leur prix sur ce qui a RÉELLEMENT été encaissé (règlements + acompte
     vérifié), remises effacées (déjà reflétées dans l'encaissé) — sinon ces
     rituels se relisaient au catalogue du jour et l'histoire dérivait à chaque
     changement de tarif. Une fois, marqueur synchronisé, après hydratation. */
  useEffect(() => {
    if (houseSettingsStore.get()['bills_refreeze_2026_07']) return;
    const list = appointmentsStore.get();
    if (list.length === 0) return; // pas encore hydraté — on repassera
    const needs = (a: (typeof list)[number]) =>
      a.priceXof == null
      && a.status === 'honoré'
      && !(a.seriesIndex && a.seriesIndex > 1)
      && ((a.paidXof ?? 0) + (a.depositConfirmed ? a.depositXof ?? 0 : 0)) > 0;
    if (list.some(needs)) {
      appointmentsStore.set((prev) => prev.map((a) => {
        if (!needs(a)) return a;
        const charged = (a.paidXof ?? 0) + (a.depositConfirmed ? a.depositXof ?? 0 : 0);
        return { ...a, priceXof: charged, discountPct: undefined, discountXof: undefined };
      }));
    }
    houseSettingsStore.set((prev) => ({ ...prev, bills_refreeze_2026_07: true }));
  }, [allAppts]);

  const [allInvoices] = useInvoices();
  /* Correction PONCTUELLE (28 juil. 2026) : (1) un RDV À VENIR ne peut pas être
     « honoré » (quirk de l'ancien import) → remis en « confirmé » ; (2) une facture
     ne doit exister QUE si le RDV est TERMINÉ (payé, ou honoré et déjà passé) → on
     retire les factures prématurées des RDV non terminés, en libérant leur invoiceId.
     Une fois, marqueur synchronisé, après hydratation (RDV + factures) — sinon un
     passage à vide « consommerait » la correction. */
  useEffect(() => {
    if (houseSettingsStore.get()['fix_future_rdv_invoices_2026_07']) return;
    const appts = appointmentsStore.get();
    const invs = invoicesStore.get();
    if (appts.length === 0 || invs.length === 0) return; // pas encore hydraté — on repassera
    const today = new Date().toISOString().slice(0, 10);
    // 1. RDV à venir marqués « honoré » → « confirmé »
    if (appts.some((a) => a.status === 'honoré' && a.date > today)) {
      appointmentsStore.set((prev) => prev.map((a) =>
        (a.status === 'honoré' && a.date > today ? { ...a, status: 'confirmé' } : a)));
    }
    // 2. Factures prématurées (RDV non terminé, non payées) → retirées + invoiceId libéré
    const cur = appointmentsStore.get();
    const invById = new Map(invs.map((i) => [i.id, i] as const));
    const drop = new Set<string>();
    const freed = new Set<string>();
    for (const a of cur) {
      if (!a.invoiceId) continue;
      const inv = invById.get(a.invoiceId);
      if (!inv) continue;
      const keep = inv.status === 'payée' || (a.status === 'honoré' && a.date <= today);
      if (!keep) { drop.add(a.invoiceId); freed.add(a.id); }
    }
    if (drop.size > 0) {
      invoicesStore.set((prev) => prev.filter((i) => !drop.has(i.id)));
      appointmentsStore.set((prev) => prev.map((a) => (freed.has(a.id) ? { ...a, invoiceId: undefined } : a)));
    }
    houseSettingsStore.set((prev) => ({ ...prev, fix_future_rdv_invoices_2026_07: true }));
  }, [allAppts, allInvoices]);

  /* SAUVETAGE du 23 juil. 2026 — RETIRÉ le 30 juil. 2026.
     Il re-créait les prestations depuis une photographie du 21 juillet, à chaque
     montage du Shell. Sa mission (rendre aux rendez-vous leurs libellés après un
     effacement accidentel) était accomplie depuis une semaine ; il ne restait
     qu'un mécanisme qui REMPLIT le catalogue sans qu'on le lui demande.
     Le 30 juillet, après une remise à zéro complète, il a rétabli 94 prestations
     avec `ensureStarterServices` — la Maison ne pouvait plus avoir un catalogue
     vide. `ensureRescuedServices()` existe toujours dans rescueServices.ts, mais
     PLUS RIEN NE L'APPELLE : c'est désormais un geste, pas un réflexe. */

  /* Toute réservation/facture Ma Couronne orpheline devient une vraie fiche cliente. */
  useReconcileClients();
  /* La réservation du site confirmée trouve sa fiche (18 septembre). */
  useRattacheLesReservations();
  /* MND PAY : le lien payé règle sa pièce, sur n'importe quel écran (16 octobre 2026). */
  useMndPayRattache();
  /* Régler sa séance : la séance payée depuis son téléphone s'annonce, son pourboire se partage, son reçu part (25 octobre 2026). */
  useReglementsEnLigne();
  /* La main de Grenat au Trône : le papier qu'il a déposé « à-préparer » se fait ici (le PDF), et les suites d'un honneur qu'il a posé (4 novembre 2026). */
  useLaMainDeGrenat();
  /* Terminer et régler : elle a terminé elle-même, sa pièce s'écrit ici au tarif de sa tête (sans honorer) ; réglée, les suites de l'honneur se font ici (6 novembre 2026). */
  useLaFinDuRituel();
  /* L'encaissement par l'équipe (3 décembre 2026, lot 3) : une déclaration faite à Opale sur WhatsApp attend sa pièce, écrite ici au tarif de sa tête (sans honorer). */
  useLesEncaissementsDeLEquipe();
  /* Les envois programmés (13 novembre 2026) : les appels convertis, les pièces tirées à l'envoi. */
  useLaMainDesEnvoisProgrammes();
  /* Les captures de transfert reçues sur WhatsApp d'une cliente qui doit se lisent seules, par Claude (19 octobre 2026). */
  useLectureDesCaptures();
  /* Les dossiers de La Relève, déposés sur le site de l'Académie, entrent au Recrutement (15 octobre 2026). */
  useLaReleveArrive();
  /* Chaque cliente a sa carte de marraine, et ses soins offerts (28 septembre). */
  useParrainageVivant();
  /* Les formules rapides du site, tirées des venues honorées (29 septembre). */
  useFormulesRapides();
  /* L'archétype de chaque cliente se relit à chaque mouvement du carnet — sauf
     s'il a été figé à la main. Voir shared/persona.ts pour la pesée. */
  usePersonaVivant();
  /* Une cliente de passage cesse de l'être dès sa 2ᵉ venue — le seul geste de ce
     hook est de RETIRER la marque, jamais d'en poser une. */
  usePassageVivant();
  /* LE CARNET DIT SI ELLE PORTE ENCORE SES LOCKS — 11 septembre 2026.
     Même place et même contrat que le passage : une lecture, un champ. */
  useSansLocksVivant();
  /* LA SAISON DES FÊTES SE POSE SEULE — 29 novembre 2026 : les lundis de
     décembre ouverts, la fermeture de janvier, chaque année dès novembre. */
  useSaisonDesFetes();
  /* Les reprises nées « payées » avant le 2 octobre redeviennent nues. */
  useReprisesNuesVivant();
  /* LE POSTE COMMUN SE FERME APRÈS QUINZE MINUTES SANS GESTE — réglé poste
     par poste, depuis le Journal des gestes (voir useVerrouDuPoste). */
  const [postePartage] = useStore(postePartageStore);
  useVerrouDuPoste(postePartage && !!session);
  /* ── LES CONVERSATIONS REÇUES SE VOIENT DEPUIS PARTOUT — 6 novembre 2026.
     « Je ne remarque jamais quand j'ai de nouveaux messages qui arrivent dans
     la conversation […] je les loupe toujours » (Yéman). Le compte des boîtes
     reçues (recus-pur : son dernier message, que personne n'a encore ouvert)
     vit sur l'entrée « Conversations » du menu, dans le titre de l'onglet du
     navigateur, et dans une pastille de la barre du haut qui mène à la plus
     récente. Ni son ni mot de plus : la sonnerie des Conversations suffit. */
  const recus = useRecus();
  const nbRecus = recus.length;
  /* L'ÉQUIPE À PART (9 décembre 2026, « une distinction claire pour recevoir
     les notifications ») : ses messages reçus ont leur propre pastille sur
     l'entrée « Conversations », jamais mêlés au compte des clientes. */
  const recusDeLEquipe = useRecusDeLEquipe();
  const nbRecusEquipe = recusDeLEquipe.length;
  /* LES PASTILLES DES CINQ ENTRÉES — 1er décembre 2026 (« La prochaine action »,
     C02) : Aujourd'hui compte ce qui est à traiter POUR MOI (les miennes et ce
     que personne n'a pris) ; Demandes, les dossiers où la Maison doit agir. */
  const actionsDuShell = useActions();
  /* 3 décembre 2026 (A06, « tout le monde voit tout ») : la pastille compte pour tous. */
  const nAujourdhui = aTraiterPourTous(actionsDuShell, Date.now());
  const dossiersDuShell = useDossiers();
  /* Une seule règle : celle de la rubrique Demandes (lot 3). */
  const nDemandes = pastilleDesDemandes(dossiersDuShell);
  const [titreDuTrone] = useState(() => titreDeBase(document.title));
  useEffect(() => { document.title = titreDeLOnglet(titreDuTrone, nbRecus + nbRecusEquipe); }, [titreDuTrone, nbRecus, nbRecusEquipe]);
  const today = new Date();
  const [sideOpen, setSideOpen] = useState(false);
  /* PROGRAMMER UN WHATSAPP (13 novembre 2026) : il remplace « Appel reçu ». */
  const [programmerOuvert, setProgrammerOuvert] = useState(false);
  const [programmerInitial, setProgrammerInitial] = useState<{ phone?: string; nom?: string } | null>(null);
  const [rdvPour, setRdvPour] = useState<{ clientId: string; appelId: string; avant: number } | null>(null);
  /* + RDV — poser un rendez-vous depuis N'IMPORTE OÙ, comme on encaisse depuis
     n'importe où : le geste du comptoir ne doit pas dépendre de l'écran où l'on
     se trouve (demande du 25 août). */
  /* CRÉER SUIT L'ÉCRAN (1er décembre 2026, C03) : le rendez-vous s'ouvre déjà
     rempli (la cliente de la fiche, le jour du calendrier), et un rendez-vous
     pris pour une demande garde son dossier (`gardeLeDossier`). */
  const [rdvNouveau, setRdvNouveau] = useState<{ initial?: RdvInitial; dossierId?: string; avant: Set<string> } | null>(null);
  /* « Un rendez-vous en une phrase » (Perle, dans Créer depuis le 1er décembre 2026). */
  const peutEnUnePhrase = usePeutPoserEnUnePhrase();
  const [phraseOuverte, setPhraseOuverte] = useState(false);
  const [liensOuverts, setLiensOuverts] = useState(false);

  /* PARTAGER → LE TRÔNE (25 août). Depuis les appels récents du téléphone,
     « Partager » vers l'app installée arrive ici avec le numéro (share_target du
     manifest). On ouvre « Programmer un WhatsApp » (13 novembre 2026 ; avant :
     « Appel reçu »), le numéro posé, puis on nettoie l'URL pour
     qu'un rafraîchissement ne rouvre pas le modale. */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const texte = [params.get('text'), params.get('title'), params.get('url')].filter(Boolean).join(' ').trim();
    if (!texte) return;
    const m = texte.match(/\+?\d[\d\s().-]{5,}\d/);
    const phone = m ? m[0].replace(/[().-]/g, '').trim() : undefined;
    setProgrammerInitial({ phone, nom: phone ? undefined : texte.slice(0, 60) });
    setProgrammerOuvert(true);
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);
  }, []);
  const closeSide = () => setSideOpen(false);

  /* Le menu à deux étages ne s'impose que s'il fait gagner quelque chose :
     un menu déjà court (un maître, deux écrans) se rend à plat. Le groupe de
     l'écran OUVERT se déplie de lui-même — arriver par Trouver ne doit pas
     cacher où l'on est. */
  const [deplies, setDeplies] = useStore(menuDeplieStore);
  const [ordreNav, setOrdreNav] = useStore(navOrdreStore);
  const [quotidienPerso, setQuotidienPerso] = useStore(quotidienStore);
  /* Le mode rangement : les onglets cessent de conduire quelque part et se
     laissent monter ou descendre. Un mode, pas un réglage caché — on le quitte
     du même bouton qui l'a ouvert. */
  const [rangement, setRangement] = useState(false);
  /* LA BARRE SE REPLIE (4 novembre 2026, la refonte des conversations) :
     « Menu latéral, rétractable si possible » (Yéman). Une bande indigo de
     60 px garde le monogramme et le bouton qui la rouvre ; le choix se
     retient PAR POSTE, comme le rangement. Au téléphone, la barre reste un
     tiroir : elle ne se replie jamais. */
  const [barreRepliee, setBarreRepliee] = useState(() => {
    try { return localStorage.getItem('mnd_barre_repliee') === '1'; } catch { return false; }
  });
  const basculeLaBarre = () => setBarreRepliee((v) => {
    try { localStorage.setItem('mnd_barre_repliee', v ? '0' : '1'); } catch { /* le poste refuse : la barre bascule quand même */ }
    return !v;
  });
  /* TOUTE LA PAGE (18 novembre 2026, les Conversations façon WhatsApp) :
     « besoin que cela prenne toute la page » (Yéman). Sur ces vues de Perle,
     le contenu perd ses marges et remplit l'écran sous la barre du haut, et
     la barre du Trône se replie d'elle-même. La rouvrir ici ne vaut que
     pour la visite : le choix retenu du poste (`mnd_barre_repliee`) ne
     bouge pas. Au téléphone, rien ne change (la barre y est un tiroir). */
  const pleinePage = emplacement.pathname === '/perle' && VUES_PLEINE_PAGE.has(new URLSearchParams(emplacement.search).get('vue') ?? '');
  const [deplieeIci, setDeplieeIci] = useState(false);
  const repliee = pleinePage ? !deplieeIci : barreRepliee;
  const basculeIci = () => { if (pleinePage) setDeplieeIci((v) => !v); else basculeLaBarre(); };

  /** Monter ou descendre un onglet dans son groupe. On enregistre la liste
      ENTIÈRE des chemins visibles, jamais un simple décalage : le rangement
      reste lisible même si un écran s'ouvre ou se ferme entre-temps. */
  const deplacer = (cle: string, liste: TroneRoute[], index: number, sens: -1 | 1) => {
    const cible = index + sens;
    if (cible < 0 || cible >= liste.length) return;
    const chemins = liste.map((it) => it.path);
    [chemins[index], chemins[cible]] = [chemins[cible], chemins[index]];
    setOrdreNav((prev) => ({ ...prev, [cle]: chemins }));
  };
  /* LA BARRE RÉUNIE (14 octobre 2026) : une rubrique réunie se montre dès
     qu'un de ses onglets s'ouvre à la personne.
     LA BARRE EN CINQ ENTRÉES (1er décembre 2026, « La prochaine action », C02) :
     `laBarre` (routes/index) donne les cinq entrées du haut qu'elle ouvre, puis
     chaque département, rangé et titré pour la barre, sans ces entrées. */
  const barre = laBarre(role, mesDomaines);
  const visibles = barre.groupes;
  const deuxEtages = visibles.reduce((s, g) => s + g.items.length, 0) > 8;
  /* Un écran absorbé, rangé au quotidien avant la réunion, y suit sa rubrique. */
  const quotidien = selonLaMain(ordreNav['Le quotidien'], [...new Set(quotidienPerso.map((p) => reunionDe(p)?.hote ?? p))]
    .map((p) => visibles.flatMap((g) => g.items).find((it) => it.path === p))
    .filter((it): it is TroneRoute => !!it));
  const [filTous] = useFil();
  const [brouillonsDAvis] = useBrouillonsDAvis();
  const [factures] = useInvoices();
  const monMailShell = (session?.user?.email ?? '').trim().toLowerCase();
  const replies = visibles
    .map((g) => ({ ...g, items: selonLaMain(ordreNav[g.group], g.items.filter((it) => !quotidienPerso.includes(it.path))) }))
    .filter((g) => g.items.length > 0);
  /* ── UNE DEMANDE QUI ATTEND SE VOIT DEPUIS PARTOUT — 18 août 2026.
     « Comment savoir si j'ai une nouvelle demande à traiter dans les fils ? »
     (Yéman). Elle ne se voyait qu'UNE FOIS DANS LE FIL — c'est-à-dire jamais,
     puisqu'il faut déjà y être. La pastille vit donc dans le menu, à côté du
     Fil : on la croise en allant ailleurs, et c'est là qu'elle sert. */
  const demandesQuiAttendent = mesDemandes(filTous, branch.id, monMailShell, factures).length;
  const aRelire = reponsesARelire(brouillonsDAvis);
  const lien = (it: TroneRoute) => (
    <NavLink
      key={it.path}
      to={cheminOuvert(role, it.path, mesDomaines) ?? it.path}
      end={it.path === '/'}
      className={({ isActive }) => `tr-nav__item${isActive || (reunionDe(emplacement.pathname)?.hote === it.path) ? ' active' : ''}`}
      onClick={closeSide}
    >
      {/* 26 octobre 2026 : sans icône, comme la maquette des avis. */}
      <span>{it.label}</span>
      {/* 6 novembre 2026 : les conversations reçues, que personne n'a encore ouvertes. */}
      {it.path === '/perle' && nbRecus > 0 && (
        <span className="tr-nav__pastille" title={`${nbRecus} conversation${nbRecus > 1 ? 's' : ''} reçue${nbRecus > 1 ? 's' : ''}`}>{nbRecus}</span>
      )}
      {/* 9 décembre 2026 : les messages de l'équipe, à part, dans leur propre pastille. */}
      {it.path === '/perle' && nbRecusEquipe > 0 && (
        <span className="tr-nav__pastille tr-nav__pastille--equipe" title={motDeLaPastilleDeLEquipe(nbRecusEquipe)}>{nbRecusEquipe}</span>
      )}
      {/* 26 octobre 2026 : les réponses aux avis prêtes à relire ; sur l'Assistant Maison depuis le lot 3 (27 octobre). */}
      {it.path === '/perle' && aRelire > 0 && (
        <span className="tr-nav__pastille" title={`${aRelire} réponse(s) à relire`}>{aRelire}</span>
      )}
      {it.path === '/fil' && demandesQuiAttendent > 0 && (
        <span className="tr-nav__pastille" title={`${demandesQuiAttendent} demande(s) à traiter`}>
          {demandesQuiAttendent}
        </span>
      )}
    </NavLink>
  );

  /* EN RANGEMENT, L'ONGLET NE CONDUIT PLUS NULLE PART. Le laisser naviguer
     ferait quitter l'écran au premier clic manqué, et l'on perdrait le fil de
     ce qu'on était en train d'arranger. */
  const lienRangeable = (cle: string, liste: TroneRoute[]) => (it: TroneRoute, i: number) => (
    <div className="tr-nav__range" key={it.path}>
      <span className="tr-nav__range__nom">{it.label}</span>
      {/* ENVOYER AU QUOTIDIEN, OU L'EN RETIRER. Le geste n'existe qu'à deux
          étages : un menu à plat n'a pas de haut où envoyer quoi que ce soit. */}
      {deuxEtages && (cle === 'Le quotidien' ? (
        <button
          className="tr-nav__range__fleche tr-nav__range__fleche--mot"
          aria-label={`Retirer ${it.label} du Quotidien`}
          title="Rendre à son département"
          onClick={() => setQuotidienPerso((prev) => prev.filter((p) => p !== it.path))}
        >
          retirer
        </button>
      ) : (
        <button
          className="tr-nav__range__fleche tr-nav__range__fleche--mot"
          aria-label={`Envoyer ${it.label} au Quotidien`}
          title="Envoyer en haut du menu"
          onClick={() => setQuotidienPerso((prev) => (prev.includes(it.path) ? prev : [...prev, it.path]))}
        >
          quotidien
        </button>
      ))}
      <button
        className="tr-nav__range__fleche"
        disabled={i === 0}
        aria-label={`Monter ${it.label}`}
        title="Monter"
        onClick={() => deplacer(cle, liste, i, -1)}
      >
        ↑
      </button>
      <button
        className="tr-nav__range__fleche"
        disabled={i === liste.length - 1}
        aria-label={`Descendre ${it.label}`}
        title="Descendre"
        onClick={() => deplacer(cle, liste, i, 1)}
      >
        ↓
      </button>
    </div>
  );

  /* ── ON N'OUVRE RIEN AVANT DE SAVOIR QUI REGARDE — 31 août 2026 ───
     « Je vois d'abord tout le montant des dépenses de la Maison pendant 3
     secondes, ensuite ça disparaît. Même chose pour la barre de navigation »
     (Yéman).

     Le Trône se dessinait pendant que la question « qui es-tu ? » voyageait
     jusqu'au serveur. Faute de réponse, les gardes ouvraient tout : un employé
     lisait le chiffre du mois, les cent cinq bénéficiaires et le menu entier,
     puis l'écran se refermait derrière lui. Trois secondes suffisent à lire un
     total, et à le retenir.

     UN ÉCRAN FERMÉ APRÈS COUP N'A JAMAIS ÉTÉ FERMÉ. On attend donc, et
     l'attente se dit : ce n'est pas une page blanche, c'est le sceau de la
     Maison et un mot. Elle ne dure que le temps d'une requête, et jamais deux
     fois de suite grâce au cache de `useMaTete`.

     UN SEUL ÉCRAN D'ATTENTE DEPUIS LE 18 DÉCEMBRE 2026 : la porte
     (`StaffGate`) attend la tête ET la matrice avant d'ouvrir, et dessine le
     même écran (`AttenteDeLaMaison`). Celui-ci ne devrait plus paraître ;
     il reste, parce qu'un écran fermé après coup n'a jamais été fermé. */
  if (!teteSue || !matriceSue) return <AttenteDeLaMaison />;

  /* ── AUCUN ÉCRAN OUVERT — 31 août 2026 ────────────────────────────
     Depuis que le calendrier lui-même se ferme, un compte peut n'avoir aucune
     porte. L'application s'ouvrait alors sur du vide : un menu sans ligne, une
     page blanche, et personne pour dire pourquoi. On le dit. */
  if (role === 'maitre' && premierEcranVisible(role, mesDomaines) === null) {
    return (
      <div className="tr-shell" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', padding: 24 }}>
        <div style={{
          maxWidth: 460, textAlign: 'center', background: 'var(--surface-card)',
          border: '1px solid var(--hairline)', borderRadius: 4, padding: '30px 28px',
        }}>
          <Seal color="copper" size={40} />
          <div className="mnd-eyebrow" style={{ marginTop: 10 }}>Rien ne vous est ouvert</div>
          <h1 className="mnd-serif" style={{ fontWeight: 300, fontSize: 27, color: 'var(--color-indigo)', margin: '8px 0 10px' }}>
            Aucun écran ne vous attend.
          </h1>
          <p className="mnd-muted" style={{ fontSize: 13.5, lineHeight: 1.7, margin: 0 }}>
            Votre compte est bien rattaché à la Maison, mais aucun écran ne vous a encore été
            ouvert. Demandez-le à un souverain, il le fait d'un clic dans « Accès &amp; rôles ».
          </p>
          <button
            type="button"
            className="mnd-btn"
            style={{ marginTop: 18 }}
            onClick={() => void signOut()}
          >
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  return (
    /* LA PLACE DU BAS NE SE RÉSERVE QUE SI LA BARRE VIENT — 31 août 2026.
       Elle ne paraît plus dès qu'on est maître, mais seulement si un de ses
       trois gestes reste ouvert ; garder les 78 px sans elle laissait une
       bande morte sous la dernière ligne de chaque écran. */
    <div className={`tr-shell ${sideOpen ? 'is-side-open' : ''} ${barre.haut.length === 0 ? '' : 'tr-shell--barre'}${repliee ? ' tr-shell--repliee' : ''}`}>
      {sideOpen && <div className="tr-side-veil" onClick={closeSide} />}
      <aside className="tr-side">
        {/* La bande repliée : le monogramme, et le bouton qui rouvre la barre. */}
        <div className="tr-side__rail">
          <span className="mnd-serif tr-side__monogramme" aria-hidden="true">M</span>
          <button type="button" className="tr-side__deplier" onClick={basculeIci} aria-label="Déplier la barre" title="Déplier la barre">
            <ChevronDown size={16} style={{ transform: 'rotate(-90deg)' }} />
          </button>
        </div>
        {/* 26 octobre 2026 : la marque de la maquette des avis, sans le sceau.
            « Le Trône » remplace « Propulsé par LOKAA » sous le nom. */}
        <div className="tr-side__brand">
          <div>
            <h1 className="mnd-serif">{identite.nom.trim() || 'Maison MND'}</h1>
            <div className="tr-side__powered">Le Trône</div>
          </div>
          <button className="tr-side__close" onClick={closeSide} aria-label="Fermer le menu">
            <X size={18} />
          </button>
        </div>

        <div className="tr-branch" title="Changer de branche">
          <div className="tr-branch__label">
            <Gem size={10} /> Branche · {currency}
          </div>
          <div className="tr-branch__name">
            {branch.name} <ChevronDown size={12} style={{ verticalAlign: -2, opacity: 0.6 }} />
          </div>
          <select value={branch.id} onChange={(e) => setBranch(e.target.value)} aria-label="Branche">
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · {b.currency}
              </option>
            ))}
          </select>
        </div>

        <nav className="tr-nav">
          {/* LES CINQ ENTRÉES DU HAUT (1er décembre 2026, C02) : Aujourd'hui,
              Clientes, Demandes, Rendez-vous, Conversations, chacune avec sa
              pastille, toujours dépliées. Une réunion mène à son premier onglet
              ouvert ; l'entrée s'allume sur chacun de ses onglets. */}
          {barre.haut.length > 0 && (
            <div className="tr-nav__haut">
              {barre.haut.map((e) => {
                const n = e.path === '/' ? nAujourdhui : e.path === '/demandes' ? nDemandes : e.path === '/perle' ? nbRecus + nbRecusEquipe + aRelire : 0;
                return (
                  <NavLink
                    key={e.path}
                    to={e.vers}
                    end={e.path === '/'}
                    className={() => `tr-nav__item tr-nav__item--haut${entreeAllumee(e.path, emplacement.pathname) ? ' active' : ''}`}
                    onClick={closeSide}
                  >
                    <span>{e.label}</span>
                    {n > 0 && <span className="tr-nav__pastille" title={e.path === '/' ? `${n} à traiter pour vous` : e.path === '/demandes' ? `${n} demande${n > 1 ? 's' : ''} où la Maison doit agir` : `${n} à lire ou relire`}>{n}</span>}
                  </NavLink>
                );
              })}
            </div>
          )}
          {/* CHAQUE ROLE NE VOIT QUE CE QU'IL OUVRE. Un groupe dont tous les
              ecrans sont fermes disparait avec eux : un titre seul ne dit rien
              d'autre que ce qu'on ne peut pas atteindre. */}
          {!deuxEtages ? (
            visibles.map((g) => (
              <div key={g.group}>
                <div className="tr-nav__group">{g.titre}</div>
                {rangement ? g.items.map(lienRangeable(g.group, g.items)) : g.items.map(lien)}
              </div>
            ))
          ) : (
            <>
              {/* Vide, le Quotidien ne se montre pas : un titre sans rien
                  dessous ne dirait que ce qu'on n'a pas rangé. En rangement,
                  il se montre vide, pour qu'on sache où envoyer. */}
              {(quotidien.length > 0 || rangement) && (
                <div>
                  {/* La clef de rangement reste « Le quotidien » : c'est celle
                      sous laquelle chaque poste a enregistré son ordre. */}
                  <div className="tr-nav__group">Le Quotidien</div>
                  {rangement ? quotidien.map(lienRangeable('Le quotidien', quotidien)) : quotidien.map(lien)}
                  {rangement && quotidien.length === 0 && (
                    <div className="tr-nav__aide">Vide. Envoyez-y les onglets que vous ouvrez tous les jours.</div>
                  )}
                </div>
              )}
              {replies.map((g) => {
                const ouvert = deplies[g.group] === true || g.items.some((it) => emplacement.pathname === it.path);
                return (
                  <div key={g.group}>
                    <button
                      className="tr-nav__fold"
                      aria-expanded={ouvert}
                      onClick={() => setDeplies((prev) => ({ ...prev, [g.group]: !(prev[g.group] === true) }))}
                    >
                      <span>{g.titre}</span>
                      <ChevronDown size={13} className={`tr-nav__chev ${ouvert ? 'is-open' : ''}`} />
                    </button>
                    {ouvert && (rangement ? g.items.map(lienRangeable(g.group, g.items)) : g.items.map(lien))}
                  </div>
                );
              })}
            </>
          )}
          {/* DEMANDER À PERLE (21 novembre 2026, maquette 7XvdzJ99…) : une seule
              porte pour poser une question au Trône. La direction seule
              (`peutVoir`, ROUTES_DIRECTION). EN PIED DES RUBRIQUES depuis le
              1er décembre 2026 (« La prochaine action », la barre de la
              maquette) : les cinq entrées tiennent la tête. Alt P l'ouvre
              toujours de partout. */}
          {peutVoir(role, '/demander', mesDomaines) && (
            <NavLink to="/demander" className={({ isActive }) => `tr-nav__perle${isActive ? ' active' : ''}`} onClick={closeSide}>
              <Sparkles size={15} aria-hidden="true" />
              <span>Demander à Perle</span>
              <kbd>Alt P</kbd>
            </NavLink>
          )}
          {/* LE BOUTON QUI RANGE — discret, en pied de menu : on n'y vient
              qu'une fois, le jour où l'ordre du code ne convient plus. */}
          <button
            className={`tr-nav__ranger ${rangement ? 'is-on' : ''}`}
            onClick={() => setRangement((v) => !v)}
            title={rangement ? 'Revenir au menu' : 'Monter et descendre les onglets'}
          >
            {rangement ? 'Terminer le rangement' : 'Ranger le menu'}
          </button>
          <button className="tr-nav__ranger tr-nav__replier" onClick={basculeIci} title="Replier la barre en une bande étroite">
            Replier la barre
          </button>
          {rangement && (
            <div className="tr-nav__aide">
              Les flèches montent et descendent chaque onglet ; « quotidien » l’envoie en haut du
              menu, « retirer » le rend à son département. Tout ceci est le vôtre, sur CE poste
              seulement, il ne change rien pour les autres.
              {(Object.keys(ordreNav).length > 0 || quotidienPerso.length > 0) && (
                <button className="tr-nav__reset" onClick={() => { setOrdreNav({}); setQuotidienPerso([]); }}>
                  Revenir à l’ordre d’origine
                </button>
              )}
            </div>
          )}
        </nav>
      </aside>

      <div className="tr-main">
        <header className="tr-top">
          <button className="tr-burger" onClick={() => setSideOpen(true)} aria-label="Ouvrir le menu">
            <Menu size={20} />
          </button>
          {/* L'EN-TÊTE EN QUATRE ÉLÉMENTS — 1er décembre 2026 (« La prochaine
              action », choix C03) : Trouver, la cloche, Créer, les initiales, et
              le petit point de synchronisation. Dicter, Rechercher, l'empreinte
              et la sortie passent sous les initiales ; Perle entre dans Créer
              (« Un rendez-vous en une phrase ») ; les envois retenus et les
              messages reçus deviennent des lignes d'Aujourd'hui. La branche et
              la date se lisent dans la barre et dans Aujourd'hui. */}
          {/* Trouver — la recherche globale (Ctrl K), chantier ② de la refonte. */}
          <Trouver />
          {/* LES PRIX, TOUT DE SUITE (22 décembre 2026) : un toucher depuis n'importe quel écran, sans le quitter. */}
          <PrixRapide />
          {/* L'espace qui pousse la cloche, Créer et les initiales à droite (il tenait à la date). */}
          <span className="tr-top__espace" aria-hidden="true" />
          {/* Le point de synchronisation, puis la salle d'attente des envois : son
              veilleur reste monté (il sonne pour ce qui entre, il recolle les
              confirmations), muet ; sa ligne est dans Aujourd'hui. */}
          <SyncDot />
          <PastilleDeLaSalle muette />
          <BanniereDeVersion />
          <NotificationsBell />
          {/* + CRÉER (10 novembre 2026) — un seul bouton pour tout créer. Il suit
              l'écran depuis le 1er décembre 2026 (C03). Chaque ligne du menu
              respecte les accès de la personne. */}
          <MenuCreer
            onRendezVous={(initial, dossierId) => setRdvNouveau({ initial, dossierId, avant: rdvsDeLaCliente(initial?.clientId) })}
            onProgrammer={() => { setProgrammerInitial(null); setProgrammerOuvert(true); }}
            onLiens={() => setLiensOuverts(true)}
            onEnUnePhrase={peutEnUnePhrase ? () => setPhraseOuverte(true) : undefined}
          />
          {/* LES INITIALES : Dicter (31 octobre 2026), Rechercher (13 octobre
              2026, les fondateurs seuls), l'empreinte, la sortie. */}
          {session && (
            <MenuDesInitiales nom={staff?.name ?? 'Personnel'} onSortir={() => void signOut()}>
              {peutVoir(role, '/dictee', mesDomaines) && <BoutonDictee />}
              <Recherche />
              <BoutonDesCles className="tr-moi__item" libelle="L’empreinte" />
            </MenuDesInitiales>
          )}
        </header>

        {/* L'APPEL WHATSAPP QUI SONNE — il paraît PARTOUT, et c'est pour
            cela qu'il vit ici : à la caisse, au carnet, dans la paie. Un
            téléphone qui ne sonne que dans une pièce n'est pas un téléphone
            du salon. Il ne rend rien tant qu'aucun appel ne sonne. */}
        <AppelQuiSonne />

        {programmerOuvert && (
        <ProgrammerUnWhatsApp
          initial={programmerInitial}
          surFermer={() => { setProgrammerOuvert(false); setProgrammerInitial(null); }}
          onPoserRdv={(clientId, appelId) => setRdvPour({ clientId, appelId, avant: appointmentsStore.get().filter((x) => x.clientId === clientId).length })}
        />
        )}
        {/* L'HÔTE DU FOYER, monté une fois pour toute l'application : c'est lui
            qui ouvre « Elles viennent à N » depuis n'importe quelle modale de
            rendez-vous, sans que chacune ait à le câbler. */}
        <RdvFoyerHote />
        {rdvNouveau && (
          <RdvModal
            title="Nouveau rendez-vous"
            initial={rdvNouveau.initial}
            onClose={() => { gardeLeDossier(rdvNouveau.initial?.clientId, rdvNouveau.avant, rdvNouveau.dossierId); setRdvNouveau(null); }}
          />
        )}
        {phraseOuverte && <FenetreEnUnePhrase onClose={() => setPhraseOuverte(false)} />}
        {/* LES LIENS À ENVOYER (12 novembre 2026) : ouverts par « Créer ›
            Lien de réservation », montés ici comme les autres fenêtres de la
            barre, hors de l'en-tête. */}
        {liensOuverts && <LiensAEnvoyer surFermer={() => setLiensOuverts(false)} />}
        {rdvPour && (
          <RdvModal
            title="Rendez-vous depuis un appel"
            initial={{ clientId: rdvPour.clientId }}
            onClose={() => {
              const apres = appointmentsStore.get().filter((x) => x.clientId === rdvPour.clientId).length;
              if (apres > rdvPour.avant) marquerAppelFait(rdvPour.appelId);
              setRdvPour(null);
            }}
          />
        )}

        <main className={`tr-content${pleinePage ? ' tr-content--pleine' : ''}`}>
          <div className="tr-content__inner">
            <Suspense fallback={<div className="mnd-muted" style={{ padding: 48 }}>…</div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      {/* LA BARRE DU BAS — téléphone seulement (CSS), POUR TOUS LES RÔLES depuis
          le 1er décembre 2026 (« La prochaine action », C02) : les cinq entrées
          du haut, avec leurs pastilles. Elle remplace la barre des gestes des
          maîtres ; « Pointer » vit en tête d'Aujourd'hui. */}
      <BarreDuBas haut={barre.haut} pastilles={{ '/': nAujourdhui, '/demandes': nDemandes, '/perle': nbRecus + nbRecusEquipe + aRelire }} />
    </div>
  );
}
