import { useEffect, useMemo, useRef, useState } from 'react';
import { createStore, useStore } from '../../shared/store';
import { clientSessionsStore } from '../../shared/activity';
import { useAuth, useStaff, marqueOrigine } from '../../shared/auth';
import { supabase } from '../../shared/supabase';
import {
  useCategories,
  useServices,
  useProducts,
  type CatalogCategory,
  type Service,
  type Product,
} from '../../shared/catalog';
import { vitrineConfigStore, catalogueVisiblePour } from '../../shared/bridges';
import { aUnPrixConvenu, clientsStore, initiePersonaId, useClients, type Client } from '../../shared/clients';
import { branchesStore, useBranch } from '../../shared/branches';
import { tablePrete } from '../../shared/sync';
import { marqueRetenue } from '../../shared/marque-de-source';
import { type Appointment } from '../../shared/agenda';
import { openingForIso, hourToMin, settingsStore } from '../../shared/settings';
import {
  carteDesPlaces, creneauxLibres, joursDeLaFenetre, minutesDeHhmm as toMin, placesDuJour, type CreneauOccupe,
} from '../../shared/agenda-pur';
import { blocagesStore, plagesBloquees } from '../../shared/blocages';
import { useOffers, offerLiveNow, porteSurLeJourDeLaVenue } from '../../shared/offers';
import { t, langue } from './i18n';
import { useReleve } from './releve';
import {
  aucuneRemisePour, carteDesPlacesDeLaRemise, fondsLaFenetre, formulesQuiCourent, lesTetesReunies, paraitAuRail,
  type CarteDesPlacesDeLaRemise, type TeteALaRemise,
} from './places-pure';
import { boutiqueOuverte } from '../../shared/boutique-pur';
import { prenomDevine } from '../../shared/civilite';
import { momentDuSalon } from '../../shared/calendrier';

/* Ma Couronne — bibliothèque locale : cliente, visibilité, dates, créneaux, offres. */

/* ---------- Cliente authentifiée — un compte = un dossier client ---------- */

/** Identifiant du client courant : l'utilisateur authentifié (Supabase),
    sinon un identifiant local stable pour le mode développement sans backend. */
/** LA FICHE DE CETTE CLIENTE — la sienne, pas une neuve.

    Trois lectures, dans cet ordre :
      ① la fiche qui porte déjà son compte (`authUserId`) ;
      ② celle qui porte son ADRESSE, qu'on adopte alors une fois pour toutes ;
      ③ à défaut, son identifiant de compte — la fiche naîtra à son nom.

    L'adresse est le seul lien possible avec l'histoire d'avant : la Maison a
    inscrit ses clientes bien avant qu'elles n'aient un compte. Sans cette
    reconnaissance, une inscription ouvrait un dossier vide et laissait des
    années de rituels de l'autre côté. */
export function useClientId(): string {
  const { session } = useAuth();
  const uid = session?.user?.id;
  const mail = (session?.user?.email ?? '').trim().toLowerCase();
  const [clients] = useClients();
  if (!uid) return 'c-local';
  const parCompte = clients.find((c) => c.authUserId === uid);
  if (parCompte) return parCompte.id;
  const parMail = mail ? clients.find((c) => !c.authUserId && (c.email ?? '').trim().toLowerCase() === mail) : undefined;
  return parMail ? parMail.id : uid;
}

/** Crée le dossier de la cliente dans le CRM partagé s'il n'existe pas encore
    (idempotent). Le nom initial dérive de l'e-mail ; il reste éditable au Profil,
    de sorte que réservations et devis restent liés au bon compte, visibles au Trône. */
export function ensureClient(clientId: string, email?: string | null, branchId?: string, fullName?: string | null, authUserId?: string | null, cheveu?: 'locks' | 'libre'): void {
  if (!clientId || clientId === 'c-local') return;
  const bid = branchId ?? branchesStore.get()[0]?.id ?? 'maison';
  const mail = (email ?? '').trim() || undefined;
  const existing = clientsStore.get().find((c) => c.id === clientId);
  if (existing) {
    /* Réaligne la branche si besoin, et complète l'e-mail s'il manque encore.
       UNE BRANCHE INCONNUE DU RÉFÉRENTIEL SE RÉPARE AUSSI : la fiche de
       Valerie A. (10 août) était née sur la branche par défaut du code
       — un téléphone pas encore hydraté — et le Trône, qui filtre par la
       vraie, ne la voyait pas. Dès que les branches sont là, on la range. */
    const connues = branchesStore.get();
    const brancheInconnue = connues.length > 0 && !connues.some((b) => b.id === existing.branchId);
    const cibleBranche = branchId ?? (brancheInconnue ? connues[0]?.id : undefined);
    const needBranch = !!cibleBranche && existing.branchId !== cibleBranche;
    const needMail = !!mail && !existing.email;
    /* L'ADOPTION S'INSCRIT UNE FOIS. Reconnue par son adresse, la fiche garde
       desormais le compte : si la cliente change d'adresse au Profil, le lien
       tient quand meme, et une homonyme ne peut plus la reprendre. */
    const needCompte = !!authUserId && existing.authUserId !== authUserId;
    /* LA COURONNE DITE À L'INSCRIPTION (19 décembre 2026) : le choix du compte
       (« Des locks » ou « Cheveu libre ») descend sur la fiche, une seule fois,
       et seulement si la fiche ne dit rien encore — ce qu'elle dit l'emporte. */
    const needCheveu = !!cheveu && !existing.cheveu;
    if (needBranch || needMail || needCompte || needCheveu) {
      clientsStore.set((prev) =>
        prev.map((c) =>
          c.id === clientId
            ? { ...c, ...(needBranch ? { branchId: cibleBranche } : {}), ...(needMail ? { email: mail } : {}), ...(needCompte ? { authUserId } : {}), ...(needCheveu ? { cheveu } : {}) }
            : c,
        ),
      );
    }
    return;
  }
  /* DERNIÈRE CHANCE D'ADOPTION avant de créer. `useClientId` a pu résoudre
     l'identifiant AVANT que le CRM ne soit hydraté : à cet instant la fiche
     historique (celle qui porte la famille, les enfants, les rituels) n'était
     pas encore là pour être reconnue par son adresse. Créer sans revérifier
     ouvrait un DOUBLON vide — la cliente perdait ses enfants et son histoire
     de l'autre côté (Merine, 12 août). On regarde une dernière fois, ici même,
     au moment du geste. */
  const mailBas = (mail ?? '').toLowerCase();
  const aAdopter = mailBas
    ? clientsStore.get().find((c) => !c.authUserId && (c.email ?? '').trim().toLowerCase() === mailBas)
    : undefined;
  if (aAdopter) {
    clientsStore.set((prev) =>
      prev.map((c) => (c.id === aAdopter.id
        ? { ...c, authUserId: authUserId ?? clientId, ...(cheveu && !c.cheveu ? { cheveu } : {}) }
        : c)),
    );
    return;
  }
  /* LA PORTE NE S'OUVRE PAS DEUX FOIS SUR LA MÊME ADRESSE (14 août, Valerie).
     Deux comptes de connexion peuvent naître sur une même adresse tant qu'elle
     n'est pas confirmée — mot de passe d'un côté, Google de l'autre. Le second
     se fabriquait alors une fiche NEUVE : vide, sans famille, sans enfants —
     pendant que la vraie couronne restait au premier compte. On ne crée JAMAIS
     de fiche quand l'adresse est déjà portée par la fiche d'un autre compte :
     l'écran de la porte déjà ouverte (App.tsx) le dira, un doublon jamais. */
  /* UN COMPTE, UNE FICHE (14 novembre 2026) : une fiche du carnet porte déjà
     ce compte, sous un autre identifiant. On n'en crée jamais une seconde. */
  const compte = authUserId ?? clientId;
  if (clientsStore.get().some((c) => c.id !== clientId && c.authUserId === compte)) return;
  const dejaPortee = mailBas
    ? clientsStore.get().some((c) =>
        (c.email ?? '').trim().toLowerCase() === mailBas
        && !!c.authUserId && c.authUserId !== (authUserId ?? clientId))
    : false;
  if (dejaPortee) return;
  const local = (email ?? '').split('@')[0];
  const name = (fullName && fullName.trim())
    || (local ? local.charAt(0).toUpperCase() + local.slice(1) : 'Cliente Ma Couronne');
  const since = new Date().toISOString().slice(0, 10);
  clientsStore.set((prev) =>
    prev.some((c) => c.id === clientId)
      ? prev
      : [
          ...prev,
          {
            id: clientId, branchId: bid, name, phone: '', email: mail, city: '',
            authUserId: authUserId ?? clientId,
            /* Lecture seule : la RLS réserve l'écriture des personas au personnel.
               Si l'accueil n'existe pas encore, la fiche naît sans persona et le
               Trône la nommera — mieux qu'une écriture rejetée. */
            persona: initiePersonaId(), since, segments: ['Ma Couronne', 'Nouvelle'],
            priceCoef: 1, loyaltyPoints: 0,
            /* Le choix fait à l'inscription, s'il y en a un ; vide = rien dit. */
            ...(cheveu ? { cheveu } : {}),
            /* Le QR de la Maison qui l'a amenée (audit B5, 1er décembre 2026). */
            ...(marqueRetenue() ? { campagne: marqueRetenue() } : {}),
          },
        ]
  );
}

/* ---------- L'ADOPTION PASSE PAR LE SERVEUR (0045, 14 août) ----------
   La RLS ne montre à une cliente que SES têtes : l'adoption par adresse,
   côté téléphone, était AVEUGLE — la fiche de la maison qui porte son e-mail
   lui est invisible tant qu'elle ne lui appartient pas. L'app créait donc un
   doublon vide pendant que la vraie couronne dormait à côté (Merine le
   12 août, Valerie le 14). Le serveur, lui, voit tout : `adopter_ma_fiche`
   lit l'adresse DU JETON et rend un verdict — ok, adoptee, occupee (l'adresse
   est au compte d'un autre : porte déjà ouverte), staff (compte de la
   maison), aucune. Le verdict se garde par compte, une demande par session. */
export const adoptionStore = createStore<{ uid: string; statut: string } | null>('mnd_mc_adoption', null);
type VerdictDAdoption = { statut: string; ficheId?: string };
const verdictsAdoption = new Map<string, Promise<VerdictDAdoption>>();
function adopterMaFiche(uid: string): Promise<VerdictDAdoption> {
  if (!supabase) return Promise.resolve({ statut: 'aucune' });
  if (!verdictsAdoption.has(uid)) {
    verdictsAdoption.set(uid, Promise.resolve(supabase.rpc('adopter_ma_fiche')).then(({ data, error }) => {
      /* 0045 pas encore collée dans Supabase → comportement d'avant. */
      if (error) return { statut: 'aucune' };
      const d = (data as { statut?: string; ficheId?: string } | null) ?? {};
      const statut = d.statut ?? 'aucune';
      adoptionStore.set({ uid, statut });
      return { statut, ...(typeof d.ficheId === 'string' && d.ficheId ? { ficheId: d.ficheId } : {}) };
    }));
  }
  return verdictsAdoption.get(uid)!;
}

/* ══ UN COMPTE, UNE FICHE — 14 novembre 2026 (Jocelyne S.) ══════════════
   « Quand une cliente crée un compte sur Ma Couronne, qu'elle ne puisse plus
   ouvrir un second compte au même nom et qu'elle ne perde plus ses RDV »
   (Yéman). Sa fiche du comptoir portait DÉJÀ son compte (adoptée un jour
   passé) ; un téléphone dont le carnet ne la montrait pas encore a résolu
   l'identifiant du compte, et une fiche neuve est née à côté : vide, sans
   famille, sans ses trois filles, sans ses rendez-vous.
   Le serveur le savait : son verdict « ok » nomme la fiche qui porte le
   compte (`ficheId`). On l'écoute : quand cette fiche n'est pas celle que
   l'app s'apprêtait à créer, on NE CRÉE RIEN. Si le carnet local ne l'a pas
   encore, on le relit une fois (la page se recharge, une seule fois par
   session et par compte) ; la règle de la base (0210) refuse de toute façon
   une seconde fiche au même compte. */
export const ficheDejaPortee = (verdict: VerdictDAdoption, clientId: string): string | null =>
  verdict.statut === 'ok' && verdict.ficheId && verdict.ficheId !== clientId ? verdict.ficheId : null;

const CLE_RELU = 'mnd_mc_fiche_relue';
function relisUneFoisPour(uid: string): void {
  try {
    if (sessionStorage.getItem(CLE_RELU) === uid) return;
    sessionStorage.setItem(CLE_RELU, uid);
  } catch {
    return; /* sans stockage de session, pas de rechargement : pas de boucle possible */
  }
  window.location.reload();
}

/** Garantit l'existence du dossier client dès qu'une session est ouverte.

    LE DOSSIER EST RÉSOLU AVANT D'ÊTRE CRÉÉ : le serveur adopte d'abord
    (`adopter_ma_fiche` — le seul à voir les fiches sans compte), et la
    création n'est que le dernier recours. Un compte de la maison, ou une
    adresse déjà au compte d'un autre, ne crée JAMAIS rien ici. */
export function useEnsureClient(): string {
  const { session } = useAuth();
  const clientId = useClientId();
  const uid = session?.user?.id;
  const meta = session?.user?.user_metadata as { name?: string; cheveu?: string } | undefined;
  const metaName = meta?.name;
  /* LA COURONNE DITE À L'INSCRIPTION — 19 décembre 2026 : le choix « Des locks »
     / « Cheveu libre » vit dans les métadonnées du compte jusqu'à la naissance
     de la fiche ; illisible, il s'ignore (rien dit). */
  const cMeta = meta?.cheveu;
  const metaCheveu: 'locks' | 'libre' | undefined = cMeta === 'locks' || cMeta === 'libre' ? cMeta : undefined;
  /* Se ré-exécute quand les branches ou le CRM ARRIVENT — ce sont les moments
     où la fiche peut naître (ou se ranger) sur la vraie branche, ou être
     ADOPTÉE au lieu d'être doublée. */
  const [branches] = useStore(branchesStore);
  const [tousClients] = useClients();
  useEffect(() => {
    /* PAS DE FICHE SUR UNE BRANCHE DEVINÉE. Un téléphone neuf s'inscrit AVANT
       d'avoir hydraté le référentiel : créer la fiche à cet instant la rangeait
       sur la branche par défaut du code — invisible du Trône, qui filtre par la
       vraie (Valerie A., 10 août 2026). On attend la première lecture
       des branches ; sans backend, tout est prêt d'emblée. */
    if (!tablePrete('branches')) return;
    /* PAS DE FICHE NEUVE AVANT D'AVOIR LU LE CRM. La même course, côté
       clientes : s'inscrire avant l'hydratation créait un DOUBLON alors que la
       fiche historique — famille, enfants, rituels — attendait d'être reconnue
       par son adresse (Merine, 12 août). */
    if (!tablePrete('clients')) return;
    void (async () => {
      if (uid && supabase) {
        const verdict = await adopterMaFiche(uid);
        const statut = verdict.statut;
        /* UN COMPTE, UNE FICHE : le serveur connaît déjà ma fiche, et ce n'est
           pas celle que j'allais créer. Rien ne naît ; le carnet se relit s'il
           ne l'a pas encore. */
        const portee = ficheDejaPortee(verdict, clientId);
        if (portee) {
          if (!clientsStore.get().some((c) => c.id === portee)) relisUneFoisPour(uid);
          return;
        }
        /* LA MAISON N'OUVRE PAS D'ESPACE CLIENTE : le Trône est sa porte, et
           un compte du personnel ne doit jamais se marquer « cliente ». */
        if (statut === 'staff') return;

        /* ══ LA MARQUE SE POSE MÊME QUAND LA PORTE SE REFUSE — 31 août 2026 ══
           « À chaque fois qu'un nouveau compte se crée sur Ma Couronne ça vient
           au Trône comme demande de permission » (Yéman).

           VOICI LA RACINE, ET ELLE EXPLIQUE LES DEUX ÉCRANS D'UN COUP. La
           marque se posait APRÈS le verdict, et l'on sortait avant d'y arriver
           dès que le verdict était `occupee`. Un compte arrêté par l'écran bleu
           n'était donc jamais marqué « couronne », n'obtenait jamais de fiche —
           et remontait au Trône comme candidature, indéfiniment. Chaque essai
           en ajoutait une.

           QUELQU'UN QU'ON REFUSE RESTE QUELQU'UN QUI VENAIT DE MA COURONNE.
           C'est vrai de tous les verdicts sauf `staff`, et c'est justement dans
           les refus que la marque compte le plus : ce sont les seuls comptes
           qui ne reviendront pas la poser eux-mêmes. */
        void marqueOrigine('couronne');
        /* Une adresse portée par le compte d'un autre s'arrête ici — mais
           marquée. L'écran d'App.tsx lui dit son mot. */
        if (statut === 'occupee') return;
        /* « reprise » (0075) : mon adresse était portée par la fiche d'un
           AUTRE compte, et ma boîte aux lettres l'a prouvée mienne. Le
           serveur me l'a rendue au lieu de me barrer le passage. Même geste
           que l'adoption : on relit avec les bons droits. */
        if (statut === 'adoptee' || statut === 'reprise') {
          /* La fiche vient de devenir la nôtre CÔTÉ SERVEUR : un rechargement
             la lit avec les bons droits (famille, enfants, rituels compris).
             Pas de boucle possible — au prochain passage, le verdict est
             « ok ». */
          window.location.reload();
          return;
        }
      }
      ensureClient(clientId, session?.user?.email, undefined, metaName, uid, metaCheveu);
    })();
  }, [clientId, session?.user?.email, metaName, metaCheveu, uid, branches, tousClients]);
  return clientId;
}

/* ══ LE COMPTE DES TÊTES DE SON FOYER — 0127 (la bascule de janvier 2027) ══
   Un nombre, demandé une fois au serveur. `null` tant qu'il n'a pas répondu,
   ou s'il ne sait pas encore le faire (0127 pas posée) : l'écran garde alors
   la règle des mineurs. */
let tetesDuFoyerLues: number | null | undefined;
export function useTetesDuFoyer(): number | null {
  const [n, setN] = useState<number | null>(tetesDuFoyerLues ?? null);
  useEffect(() => {
    if (tetesDuFoyerLues !== undefined || !supabase) return;
    let vivant = true;
    void supabase.rpc('nombre_de_tetes_de_mon_foyer').then(({ data, error }) => {
      tetesDuFoyerLues = !error && typeof data === 'number' ? data : null;
      if (vivant) setN(tetesDuFoyerLues);
    });
    return () => { vivant = false; };
  }, []);
  return n;
}

export function useClient(): Client | undefined {
  const [clients] = useClients();
  const clientId = useClientId();
  return clients.find((c) => c.id === clientId);
}

/* ══ UNE SEULE REMISE — 4 novembre 2026 ══════════════════════════════════
   « S'assurer que ces remises-là ne s'affichent pas sur Ma Couronne de ces
   clients-là EN AUCUNE CIRCONSTANCE. Ni les autres remises » (Yéman). Une
   cliente aux prix convenus (`aUnPrixConvenu`, le prédicat de toute la
   Maison) ou abonnée (une formule qui court à SON relevé, le juge unique de
   l'abonnée) ne voit ni remise ni offre, nulle part : ni à la réservation,
   ni au rail des offres, ni à l'accueil, ni au profil.

   `teteId` : la tête pour qui elle réserve, quand ce n'est pas elle. Il
   suffit que l'une des deux soit aux prix convenus ou abonnée (places-pure,
   `lesTetesReunies`) : ce que la remise famille lit aussi
   (`remiseFamilleDeLaTete`). */
export function useLaTeteALaRemise(teteId?: string): TeteALaRemise {
  const me = useClient();
  const [clients] = useClients();
  const autre = teteId && teteId !== me?.id ? clients.find((c) => c.id === teteId) : undefined;
  const releveMoi = useReleve(me?.id);
  const releveTete = useReleve(autre?.id);
  return lesTetesReunies([
    me ? { prixConvenus: aUnPrixConvenu(me), abonnee: formulesQuiCourent(releveMoi) } : null,
    autre ? { prixConvenus: aUnPrixConvenu(autre), abonnee: formulesQuiCourent(releveTete) } : null,
  ]);
}

/** Aucune remise ni offre à lui montrer (voir `useLaTeteALaRemise`). */
export function useAucuneRemise(teteId?: string): boolean {
  return aucuneRemisePour([useLaTeteALaRemise(teteId)]);
}

/** LA PORTE DÉJÀ OUVERTE — cette session est-elle un DOUBLON ? Le verdict
    vient du SERVEUR (`adopter_ma_fiche`, seul à voir les fiches des autres) ;
    la lecture locale reste en second — elle vaut en dev, sans backend. L'app
    doit alors le dire et refermer — jamais ouvrir un espace vide à côté du
    vrai (Valerie, 14 août : deux comptes sur la même adresse). */
export function useCompteEnDouble(): boolean {
  const { session } = useAuth();
  const [clients] = useClients();
  const [verdict] = useStore(adoptionStore);
  const uid = session?.user?.id;
  const mail = (session?.user?.email ?? '').trim().toLowerCase();
  if (!uid) return false;
  if (verdict?.uid === uid && verdict.statut === 'occupee') return true;

  /* ══ QUAND LE SERVEUR PARLE, LA LECTURE LOCALE SE TAIT — 31 août 2026 ══
     Le repli qui suit lisait le magasin `clients` pour deviner un doublon.
     Il valait quelque chose en développement, sans backend ; EN PRODUCTION IL
     MENTAIT.

     LES DEUX APPLICATIONS PARTAGENT UNE ORIGINE, DONC UN `localStorage`. Sur
     le navigateur de la Maison, le Trône y dépose le carnet ENTIER des
     clientes ; Ma Couronne, ouverte dans le même navigateur, le relisait comme
     s'il était le sien. Toute adresse déjà connue du salon déclenchait alors
     l'écran bleu, alors que le serveur, lui, avait répondu « ok », « adoptee »
     ou « reprise ».

     LE SERVEUR EST LE SEUL À VOIR LES FICHES DES AUTRES ; c'est donc le seul
     qui puisse conclure. Dès qu'il est là, on ne devine plus. */
  if (supabase) return false;

  if (!mail) return false;
  /* Sa fiche à elle existe (née de son compte ou adoptée) : pas un doublon. */
  if (clients.some((c) => c.authUserId === uid || c.id === uid)) return false;
  return clients.some((c) =>
    (c.email ?? '').trim().toLowerCase() === mail && !!c.authUserId && c.authUserId !== uid);
}

/** CE COMPTE EST CELUI DE LA MAISON — le Trône est sa porte, pas Ma Couronne
    (14 août, demande de Yéman). Deux juges qui se recoupent : le verdict du
    serveur (`statut: staff`) et la table `staff` elle-même — chacun suffit. */
export function useCompteMaison(): boolean {
  const { session } = useAuth();
  const [verdict] = useStore(adoptionStore);
  const staff = useStaff();
  const uid = session?.user?.id;
  if (!uid) return false;
  return (verdict?.uid === uid && verdict.statut === 'staff') || !!staff;
}

/** Tout le prénom composé (7 novembre 2026, `prenomDevine`) : « Anne Marie ». */
export function firstName(name: string | undefined): string {
  return name === undefined ? t('Bienvenue') : prenomDevine(name);
}

/* ---------- Suivi de présence — temps passé sur Ma Couronne ---------- */

/** Enregistre UNE session par chargement dans `clientSessionsStore`, que le Trône
    lit pour monitorer la présence et le temps passé. À appeler une seule fois dans
    la coquille de l'app, uniquement quand il y a une vraie cliente (authentifiée ou
    cliente locale). Battement toutes les ~20 s + sur visibilité/focus : met à jour
    `lastSeenAt` et cumule `durationSec` seulement pendant que l'onglet est visible.
    Sans backend (mode local), la session reste locale — inoffensif. */
export function useActivityTracker(screen?: string): void {
  const clientId = useClientId();
  const client = useClient();
  const { branch } = useBranch();

  /* Valeurs mutables lues par les battements sans réarmer l'intervalle. */
  const metaRef = useRef({ clientName: client?.name, branchId: branch.id, screen });
  metaRef.current = { clientName: client?.name, branchId: branch.id, screen };

  const sessionIdRef = useRef<string | null>(null);
  /* Dernier repère de mesure du temps visible. */
  const lastTickRef = useRef(Date.now());

  /* Une seule ligne de session par chargement, réamorcée si la cliente change. */
  useEffect(() => {
    const now = Date.now();
    const id = `sess-${clientId}-${now}`;
    sessionIdRef.current = id;
    lastTickRef.current = now;
    const iso = new Date(now).toISOString();
    const { clientName, branchId, screen: scr } = metaRef.current;
    clientSessionsStore.set((prev) =>
      prev.some((s) => s.id === id)
        ? prev
        : [
            ...prev,
            { id, clientId, clientName, branchId, startedAt: iso, lastSeenAt: iso, durationSec: 0, screen: scr },
          ]
    );
  }, [clientId]);

  /* Battements + écoute visibilité/focus. */
  useEffect(() => {
    /* Cumule le temps visible écoulé depuis le dernier repère. */
    const accumulate = () => {
      const id = sessionIdRef.current;
      if (!id) return;
      const now = Date.now();
      const elapsed = Math.max(0, Math.round((now - lastTickRef.current) / 1000));
      lastTickRef.current = now;
      const iso = new Date(now).toISOString();
      const { clientName, branchId, screen: scr } = metaRef.current;
      clientSessionsStore.set((prev) =>
        prev.map((s) =>
          s.id === id
            ? { ...s, lastSeenAt: iso, durationSec: s.durationSec + elapsed, clientName, branchId, screen: scr }
            : s
        )
      );
    };

    /* Reprise : réinitialise le repère sans compter la période cachée. */
    const touch = () => {
      const id = sessionIdRef.current;
      if (!id) return;
      const now = Date.now();
      lastTickRef.current = now;
      const iso = new Date(now).toISOString();
      const { clientName, branchId, screen: scr } = metaRef.current;
      clientSessionsStore.set((prev) =>
        prev.map((s) => (s.id === id ? { ...s, lastSeenAt: iso, clientName, branchId, screen: scr } : s))
      );
    };

    const heartbeat = window.setInterval(() => {
      if (!document.hidden) accumulate();
    }, 20000);

    const onVisibility = () => {
      if (document.hidden) accumulate(); // fige la portion visible qui vient de s'achever
      else touch(); // reprise : ne compte pas le temps caché
    };
    const onFocus = () => {
      if (!document.hidden) accumulate();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      if (!document.hidden) accumulate(); // fige le temps visible restant
    };
  }, [clientId]);
}

/* ---------- Visibilité — catalogue × configuration Vitrine du Trône ---------- */

export type VisibleCatalog = {
  cats: CatalogCategory[];
  services: Service[];
  products: Product[];
};

export function useVisibleCatalog(): VisibleCatalog {
  const [cats] = useCategories();
  const [services] = useServices();
  const [products] = useProducts();
  const [vitrine] = useStore(vitrineConfigStore);
  /* SON tapis de cuivre : les masques individuels vivent sur SA fiche —
     le juge unique (`catalogueVisiblePour`, shared/bridges) applique le
     socle de la Maison PLUS ses masques. Sans session, socle seul. */
  const client = useClient();

  return useMemo(
    () => catalogueVisiblePour({ cfg: vitrine, masques: client?.vitrineMasques, cats, services, products }),
    [cats, services, products, vitrine, client],
  );
}

/* ---------- Dates (tout est calculé sur la date du jour) ---------- */

export const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

/* LES NOMS DES JOURS ET DES MOIS SUIVENT SA LANGUE — 3 octobre 2026.
   Ces tableaux sont lus partout (calendriers, « Sam. 5 juil ») : plutôt que de
   changer chaque écran, chacun RÉPOND dans la langue courante au moment où on
   le lit. Le français reste la référence ; `dayLabelIsoFr` le garde pour ce
   qui part au Trône. */
const selonLaLangue = (fr: string[], en: readonly string[]): string[] =>
  new Proxy(fr, { get: (cible, cle) => Reflect.get(langue() === 'en' ? en : cible, cle) });

const DOWS_FR = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MONTHS_SHORT_FR = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];

export const DOWS = selonLaLangue(DOWS_FR, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
export const DOW_LETTERS = selonLaLangue(['D', 'L', 'M', 'M', 'J', 'V', 'S'], ['S', 'M', 'T', 'W', 'T', 'F', 'S']);
export const MONTHS = selonLaLangue([
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
], [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]);
export const MONTHS_SHORT = selonLaLangue(MONTHS_SHORT_FR, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

export const isoOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/* AUJOURD'HUI, C'EST AU SALON — 26 novembre 2026 (« La diaspora, avant les
   fêtes »). Lu sur le téléphone, « aujourd'hui » était la veille à Toronto
   et le lendemain à Shanghai : une cliente de la diaspora voyait des places
   déjà passées, ou en perdait. Le jour de Ma Couronne est celui de Cotonou
   (`momentDuSalon`, shared/calendrier). */
export const todayIso = () => momentDuSalon().jour;
export const dateOfIso = (iso: string) => new Date(`${iso}T00:00:00`);

/** « Sam. 5 juil » (« Sat 5 Jul » en anglais) */
/* L'ANNÉE, TOUJOURS — 6 octobre 2026. « Rajouter les années. Sur Ma
   Couronne aussi dans Suivi. Je veux les années » (Yéman). Le 5 septembre
   déjà : « rajoute toujours les années ». Un suivi court sur des années ;
   « Sam. 5 juil » se lit comme cette année, même quand c'était l'an passé.
   L'année se met ICI, à la racine : tous les écrans qui lisent ce libellé
   la reçoivent d'un coup. */
export function dayLabel(d: Date): string {
  return `${DOWS[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}
export function dayLabelIso(iso: string): string {
  return dayLabel(dateOfIso(iso));
}
/** Le même, TOUJOURS en français : pour ce qui part au Trône (push du personnel). */
export function dayLabelIsoFr(iso: string): string {
  const d = dateOfIso(iso);
  return `${DOWS_FR[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT_FR[d.getMonth()]} ${d.getFullYear()}`;
}

export function daysSince(iso: string): number {
  const ms = Date.now() - dateOfIso(iso).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

/** « 2 h » · « 1 h 30 » · « 45 min » */
export function fmtDuration(min: number): string {
  if (min < 60) return t('{min} min', { min });
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? t('{h} h {m}', { h, m: pad2(m) }) : t('{h} h', { h });
}

/* ---------- Créneaux libres — calculés par maître contre l'agenda partagé ---------- */

function apptDurationMin(a: Appointment, services: Service[]): number {
  const total = a.serviceIds.reduce((sum, id) => sum + (services.find((s) => s.id === id)?.durationMin ?? 60), 0);
  return total || 60;
}

/** Heures de départ libres pour un maître, un jour, une durée — dans la fenêtre
    d'ouverture configurée au Trône (Paramètres : jours & heures, jours fermés,
    exceptions d'une date — `openingForIso` les résout toutes), MOINS les
    créneaux bloqués à la main, et SEULEMENT si le plafond de rendez-vous du
    jour n'est pas atteint. Trois murs, trois réglages du Trône. */
/* LE CŒUR DU CALCUL A DÉMÉNAGÉ — 17 septembre 2026. Il vit dans
   `shared/agenda-pur.ts`, d'où le site public le lit aussi : les trois
   surfaces répondent la même chose à la même journée. Rien n'a changé
   d'adresse pour qui l'importait d'ici. */
export { creneauxLibres };
export type { CreneauOccupe };

export function freeSlots(
  dateIso: string,
  master: string,
  durationMin: number,
  appts: Appointment[],
  services: Service[],
  branchId: string,
  /** ── L'AGENDA VU DU SERVEUR — 31 août 2026 ──────────────────────────
      « Le salon est libre à 13h et 16h pourtant il y a déjà 2 RDV à ces
      horaires » (Yéman).

      LA CAUSE ÉTAIT DANS LA RLS, ET ELLE EST JUSTE : `appointments` est en
      `owned_by_data`, une cliente ne lit QUE les siens. Ma Couronne calculait
      donc ses créneaux contre un agenda vide et proposait des heures déjà
      prises. Ouvrir la table aux clientes aurait donné à chacune les noms et
      les prestations de toutes les autres ; la fonction `creneaux_occupes`
      (migration 0079) ne rend que la forme du mur.

      QUAND ELLE EST FOURNIE, ELLE FAIT SEULE AUTORITÉ : elle contient déjà
      tout, y compris les rendez-vous de la cliente elle-même. Les mêler à
      `appts` compterait deux fois les siens contre le plafond du jour. */
  occupesDuJour?: readonly CreneauOccupe[],
  /** Sa tête : 150 locks ou plus, sa fiche ou ce qu'elle a déclaré (deux
      têtes chez Team, 18 novembre 2026). Le serveur juge le même compte. */
  lourde = false,
): string[] {
  const opening = openingForIso(dateIso);
  if (opening.closed) return [];

  const regl = settingsStore.get();
  /* Le jour et la minute du salon, jamais ceux du téléphone (26 novembre 2026).
     Un jour déjà passé à Cotonou n'a plus aucune place, quel que soit le jour
     que croit le téléphone. */
  const salon = momentDuSalon();
  if (dateIso < salon.jour) return [];

  const occupes = occupesDuJour
    ? occupesDuJour
      .filter((c) => c.jour === dateIso)
      .map((c) => ({ maitre: c.maitre, debutMin: toMin(c.debut), dureeMin: c.duree, ...(c.lourde ? { lourde: true } : {}) }))
    : appts
      .filter((a) => a.branchId === branchId && a.date === dateIso && a.status !== 'annulé')
      .map((a) => ({ maitre: a.master, debutMin: toMin(a.time), dureeMin: apptDurationMin(a, services) }));

  return creneauxLibres({
    opening,
    durationMin,
    occupes,
    bloques: plagesBloquees(blocagesStore.get(), branchId, dateIso, master, hourToMin),
    master,
    capMaison: regl.maxRdvParJourMaison ?? 0,
    capMaitre: regl.maxRdvParJourMaitre ?? 0,
    /* UNE SEULE RÉSERVATION EN LIGNE À LA FOIS — 24 octobre 2026. Elle ne
       regardait que les rituels de SON maître : un rituel « Team » à 14 h
       laissait 14 h libre pour une réservation sans maître, et deux têtes de
       500 locks se sont retrouvées au même fauteuil. Désormais tout rituel
       inscrit, quel qu'en soit le maître, ferme ses heures.
       LE SECOND FAUTEUIL — 2 novembre 2026 : du mardi au vendredi, quand le
       planning met deux personnes au fauteuil, la base laisse deux places ;
       elles arrivent avec les murs (`useCreneauxOccupesCharges`). Un jour
       qu'elle n'a pas dit garde une place. Le maître reste jugé seul : un
       SÍNSIN cherche Team, et Team déjà au fauteuil ne se double pas. */
    capSimultane: placesEnLigneDe(branchId, dateIso),
    maintenantMin: dateIso === salon.jour ? salon.minutes : null,
    ...(lourde ? { lourde: true } : {}),
  });
}

/** LA GRILLE DU JOUR, SANS AUCUN MUR — 10 octobre 2026. Les heures qu'un
    jour peut proposer quand rien ne les occupe : l'ouverture, la durée, le pas
    d'une heure, l'heure déjà passée. Elle dit si une heure habituelle à la
    demi-heure (« 10:30 », posée au Trône) a jamais pu être proposée ici, pour
    ne plus la dire « prise » à tort (voir `heureHabituelle`). */
export function grilleDuJour(dateIso: string, durationMin: number): string[] {
  const salon = momentDuSalon();
  return creneauxLibres({
    opening: openingForIso(dateIso),
    durationMin,
    occupes: [],
    master: '',
    maintenantMin: dateIso === salon.jour ? salon.minutes : null,
  });
}

/** LES CRÉNEAUX OCCUPÉS D'UNE PÉRIODE, lus au serveur.

    ELLE ÉCHOUE OUVERT, ET C'EST DÉLIBÉRÉ : si la fonction n'est pas encore
    posée en base, ou si le réseau tombe, on rend une liste vide et le
    calendrier retombe sur l'agenda local. Mieux vaut proposer une heure déjà
    prise — que le Trône refusera à la confirmation — que de fermer le salon
    tout entier parce qu'une requête n'a pas abouti. */
export function useCreneauxOccupes(branchId: string, du: string, au: string): CreneauOccupe[] {
  return useCreneauxOccupesCharges(branchId, du, au).occupes;
}

/** LES MURS, ET LE MOMENT OÙ ON LES CONNAÎT — 7 octobre 2026. Une touche
    qui réserve ne peut pas juger sur un agenda encore vide : `charge` ne passe
    à vrai qu'une fois la réponse du serveur arrivée (ou sans serveur). Une
    erreur laisse `charge` faux : mieux vaut ouvrir le tunnel que réserver à
    l'aveugle. */
export function useCreneauxOccupesCharges(branchId: string, du: string, au: string): { occupes: CreneauOccupe[]; charge: boolean } {
  const [etat, setEtat] = useState<{ occupes: CreneauOccupe[]; charge: boolean; cle: string }>({ occupes: [], charge: false, cle: '' });
  const cle = `${branchId}|${du}|${au}`;
  useEffect(() => {
    let vivant = true;
    if (!supabase || !branchId || !du || !au) { setEtat({ occupes: [], charge: !supabase, cle }); return; }
    const sb = supabase;
    /* LES PLACES DU JOUR PARTENT AVEC LES MURS — 2 novembre 2026 : une seule
       mise à jour pour les deux, et chaque grille qui dépend des murs se
       recalcule avec les places déjà retenues. Une panne des places (la
       fonction pas encore posée, le réseau) ne retient rien : une place par
       jour, la règle du 24 octobre 2026. */
    const places = Promise.resolve(sb.rpc('places_en_ligne_du', { p_branch: branchId, p_debut: du, p_fin: au }))
      .then(({ data, error }) => (error ? null : data as unknown), () => null);
    /* LES PLACES LIMITÉES PARTENT AUSSI AVEC LES MURS — 4 novembre 2026
       (`places_de_la_remise`, 0154) : une ligne par jour concerné, et le
       nombre de places qui restent. Une panne (la fonction pas encore posée,
       le réseau) n'en retient aucune : jamais de remise sur un jour qu'on n'a
       pas compté. */
    const remise = Promise.resolve(sb.rpc('places_de_la_remise', { p_branch: branchId, p_debut: du, p_fin: au }))
      .then((lue) => (lue.error ? null : lue.data as unknown), () => null);
    void Promise.all([sb.rpc('creneaux_occupes', { p_branch: branchId, p_du: du, p_au: au }), places, remise])
      .then(([{ data, error }, lues, laRemise]) => {
        if (!vivant) return;
        retiensLesPlacesDeLaRemise(branchId, du, au, laRemise);
        retiensLesPlaces(branchId, du, au, lues);
        if (error) { setEtat({ occupes: [], charge: false, cle }); return; }
        setEtat({ occupes: (data ?? []) as CreneauOccupe[], charge: true, cle });
      });
    return () => { vivant = false; };
  }, [branchId, du, au, cle]);
  return { occupes: etat.occupes, charge: etat.charge && etat.cle === cle };
}

/* ── LE SECOND FAUTEUIL EN LIGNE, DU MARDI AU VENDREDI — 2 novembre 2026 ──
   Les places que la base laisse en ligne, par branche et par jour, telles
   que `places_en_ligne_du` (0152) les rend : un nombre par jour, rien
   d'autre. Elles se retiennent ici, comme `freeSlots` lit déjà les réglages
   et les murs dans leurs registres, pour que les quatre écrans qui
   réservent (Réserver, Mes rendez-vous, le Cycle, le rituel inclus)
   répondent la même chose sans rien changer à leurs appels. */
const placesRetenues = new Map<string, Record<string, number>>();

/** Retient la réponse d'une fenêtre : chaque jour de la fenêtre prend la
    valeur lue, ou s'efface (une place). Une panne (`null`) efface la
    fenêtre entière : on ne garde jamais une seconde place qu'on ne sait plus. */
export function retiensLesPlaces(branchId: string, du: string, au: string, lignes: unknown): void {
  const carte = { ...(placesRetenues.get(branchId) ?? {}) };
  const lues = lignes === null ? {} : carteDesPlaces(lignes);
  for (const iso of joursDeLaFenetre(du, au)) {
    if (lues[iso] !== undefined) carte[iso] = lues[iso];
    else delete carte[iso];
  }
  placesRetenues.set(branchId, carte);
}

/** Les places en ligne d'un jour : celles de la base, jamais plus que les
    fauteuils de la branche ; une, sans réponse. */
export function placesEnLigneDe(branchId: string, dateIso: string): number {
  const sieges = branchesStore.get().find((b) => b.id === branchId)?.seats;
  return placesDuJour(placesRetenues.get(branchId), dateIso, sieges);
}

/* ── LES PLACES LIMITÉES, TELLES QUE LA BASE LES DIT — 4 novembre 2026 ──
   Ma Couronne ne voit pas l'agenda des autres (RLS) : elle ne compte pas
   les places, elle les lit (`places_de_la_remise`, 0154), par branche, jour
   et offre. Elles se retiennent ici comme les places en ligne, pour que la
   réservation et le déplacement répondent la même chose. */
const placesDeLaRemiseRetenues = new Map<string, CarteDesPlacesDeLaRemise>();

/** Retient la réponse d'une fenêtre (places-pure, `fondsLaFenetre`) : une
    panne efface la fenêtre, et ses jours ne se remisent plus. */
export function retiensLesPlacesDeLaRemise(branchId: string, du: string, au: string, lignes: unknown): void {
  placesDeLaRemiseRetenues.set(branchId, fondsLaFenetre(
    placesDeLaRemiseRetenues.get(branchId) ?? {},
    joursDeLaFenetre(du, au),
    lignes === null ? null : carteDesPlacesDeLaRemise(lignes),
  ));
}

/** Les places limitées connues pour cette branche. */
export const placesDeLaRemiseDe = (branchId: string): CarteDesPlacesDeLaRemise =>
  placesDeLaRemiseRetenues.get(branchId) ?? {};

/** La place partie à l'écriture : le jour se ferme ici sans attendre la relecture. */
export function fermeLaPlaceIci(branchId: string, carte: CarteDesPlacesDeLaRemise): void {
  placesDeLaRemiseRetenues.set(branchId, carte);
}

/* ---------- Paliers d'expérience ---------- */

export const PALIERS: { key: Service['palier']; sub: string }[] = [
  { key: 'Fondation', sub: 'Poser les bases, découvrir le rituel.' },
  { key: 'Élévation', sub: 'Affirmer sa couronne, séance après séance.' },
  { key: 'Souveraineté', sub: 'La maîtrise, mèche après mèche.' },
];

/* ---------- Les quatre temps — la méthode de la maison ---------- */

/* Lus à l'affichage (des accesseurs, pas des valeurs figées au chargement) :
   ils répondent dans la langue courante. */
export const QUATRE_TEMPS = [
  { no: '01', get n() { return t('Purifier'); }, get g() { return t('Laver en douceur, libérer le cuir chevelu.'); } },
  { no: '02', get n() { return t('Nourrir'); }, get g() { return t('Hydrater la fibre, fortifier la racine.'); } },
  { no: '03', get n() { return t('Sceller'); }, get g() { return t('Fixer le soin, protéger la mèche.'); } },
  { no: '04', get n() { return t('Couronner'); }, get g() { return t('Sculpter, parfumer, révéler la tête haute.'); } },
];

/* ---------- Offres instantanées — créées au Trône (Marketing), vécues ici ---------- */

export type Offer = {
  id: string;
  tag: string;
  deal: string;
  discountPct: number;
  serviceId?: string;
  title: string;
  sub: string;
  cta: string;
  theme: 'copper' | 'indigo' | 'sable';
  act: 'book' | 'invite';
};

const OFFER_THEMES: Offer['theme'][] = ['copper', 'indigo', 'sable'];

/** Offres visibles maintenant pour cette branche — fenêtre jour/heure respectée. */
export function useLiveOffers(): { offers: Offer[]; endMin: number | null } {
  const { branch } = useBranch();
  const [all] = useOffers();
  /* UNE SEULE REMISE (4 novembre 2026) : aux prix convenus ou abonnée, aucune
     offre ne paraît, ni le rail, ni son compte à rebours. */
  const aucuneRemise = useAucuneRemise();
  const now = new Date();
  /* Le bouton se dit dans sa langue : la memo se refait quand elle change. */
  const lg = langue();
  return useMemo(() => {
    if (aucuneRemise) return { offers: [], endMin: null };
    /* UNE OFFRE BORNÉE EN HEURES SANS JOURS DE LA VENUE NE PARAÎT PAS —
       18 décembre 2026 (« de 16h à 18h », Yéman ; places-pure,
       `paraitAuRail`). Son pourcentage pré-rempli vaudrait à toute heure,
       10 h comprise, et sans lui la carte promettrait une remise que rien ne
       pose. Bornée en jours (Places limitées), elle paraît et ne pré-remplit
       rien (plus bas) : Reserver juge son heure. Le compte à rebours ne lit
       que les offres qui paraissent. Sans plage, rien ne change. */
    const live = all.filter((o) => o.branchId === branch.id && offerLiveNow(o, now) && paraitAuRail(o));
    const offers = live.map((o, i): Offer => ({
      id: o.id,
      tag: o.tag,
      deal: o.deal,
      /* UNE OFFRE DU JOUR DE LA VENUE NE PRÉ-REMPLIT PAS DE REMISE — 2 novembre
         2026. Le mercredi de la Maison se voit tous les jours, mais ne vaut
         que pour une venue le mercredi : la réservation la pose d'elle-même
         sur un mercredi (offreDuJourDeLaVenue). Un pourcentage pré-rempli
         l'aurait accordée au samedi. */
      discountPct: porteSurLeJourDeLaVenue(o) ? 0 : (o.discountPct ?? 0),
      serviceId: o.serviceId,
      title: o.title,
      sub: o.sub,
      /* PLACES LIMITÉES (4 novembre 2026) : sa carte ouvre la réservation,
         où les jours qui ont des places se disent ; la remise s'y pose
         d'elle-même avec la place, sans code. */
      cta: o.serviceId ? t('Réserver {offre}', { offre: o.deal }) : porteSurLeJourDeLaVenue(o) ? t('Voir les jours') : o.deal,
      theme: OFFER_THEMES[i % OFFER_THEMES.length],
      act: o.serviceId || porteSurLeJourDeLaVenue(o) ? 'book' : 'invite',
    }));
    /* Fin de fenêtre la plus proche — pour le compte à rebours. */
    const endMin = live.length ? Math.min(...live.map((o) => hourToMin(o.heureFin))) : null;
    return { offers, endMin };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, branch.id, now.getHours(), now.getMinutes(), lg, aucuneRemise]);
}

/** Compte à rebours vivant jusqu'à la fin de fenêtre d'offre (minutes depuis minuit). */
export function useOfferCountdown(endMin: number | null): string {
  const compute = () => {
    if (endMin == null) return '';
    const now = new Date();
    const end = new Date(now);
    end.setHours(Math.floor(endMin / 60), endMin % 60, 0, 0);
    if (end.getTime() <= now.getTime()) end.setDate(end.getDate() + 1);
    const s = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
    return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
  };
  const [v, setV] = useState(compute);
  useEffect(() => {
    const t = window.setInterval(() => setV(compute()), 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endMin]);
  return v;
}

/* ---------- Gamme — descripteurs éditoriaux par produit ---------- */

export const PRODUCT_META: Record<string, { tag: string; line: string }> = {
  'pr-huile-couronne': { get tag() { return t('Sceller'); }, get line() { return t('Brillance & protection des pointes'); } },
  'pr-shampoing': { get tag() { return t('Purifier'); }, get line() { return t('Moringa · romarin · sans paraben'); } },
  'pr-beurre-locks': { get tag() { return t('Couronner'); }, get line() { return t('Karité · cacao · définition'); } },
  'pr-serum-racines': { get tag() { return t('Nourrir'); }, get line() { return t('Densité & cuir chevelu sain'); } },
};

export const productMeta = (id: string) => PRODUCT_META[id] ?? { tag: t('Rituel'), line: t('Formule naturelle de la maison') };

/* ---------- Modules de l'app — coupés par cliente depuis la Vitrine du Trône ---------- */

export type CouronneModule = 'reserver' | 'compose' | 'suivi' | 'gamme' | 'cercle' | 'offres';

/** Le module est-il DÉSACTIVÉ pour cette cliente ? (fiche.hiddenModules) */
export const moduleHidden = (
  client: { hiddenModules?: string[] } | null | undefined,
  m: CouronneModule,
): boolean => !!client?.hiddenModules?.includes(m);

/** LA BOUTIQUE EST-ELLE OUVERTE ? — 22 octobre 2026. « La boutique ne sera
    visible que dès cet instant » (Yéman) : une date posée au Trône, ET passée.
    Le temps se relit chaque demi-minute : à l'heure dite, la Gamme apparaît
    sans recharger l'application. */
export function useBoutiqueOuverte(): boolean {
  const [cfg] = useStore(vitrineConfigStore);
  const [ms, setMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return boutiqueOuverte(cfg.boutique?.ouverture, new Date(ms));
}

/** DEUX FERMETURES QUI S'ADDITIONNENT : celle de la Maison, pour toutes
    (`VitrineConfig.modulesFermes`), et celle de la fiche, pour elle seule.
    Aucune ne rouvre ce que l'autre a fermé — on ne rend pas à une cliente ce
    que la Maison a fermé à tout le monde.

    LA GAMME SUIT LA DATE D'OUVERTURE DE LA BOUTIQUE (22 octobre 2026) : son
    ancien interrupteur de Maison ne compte plus pour elle, la date le
    remplace ; la fiche peut toujours la retirer à une cliente. */
export function useModuleFerme(): (m: CouronneModule) => boolean {
  const me = useClient();
  const [cfg] = useStore(vitrineConfigStore);
  const boutique = useBoutiqueOuverte();
  return (m) => (m === 'gamme' ? !boutique : (cfg.modulesFermes ?? []).includes(m)) || moduleHidden(me, m);
}

/** La porte de l'application — au-dessus des modules. */
export function useCouronneFermee(): { fermee: boolean; mot: string } {
  const [cfg] = useStore(vitrineConfigStore);
  return {
    fermee: !!cfg.couronneFermee,
    mot: cfg.couronneMot?.trim()
      || t('La maison ne prend pas de réservation en ligne en ce moment. Écrivez-nous, on vous répondra.'),
  };
}

/* ---------- Réservation — pré-remplissage (offres, re-réservation) ---------- */

export type BookingPrefill = {
  /** Absente, le tunnel s'ouvre au quiz — « Réserver pour Mahoussi » n'impose
      pas de prestation, seulement la tête. */
  serviceId?: string;
  discountPct?: number;
  offerLabel?: string;
  /** LA DATE PRÉDITE par la cadence (maquette accueil, repère 2) : « Réserver
      ce créneau » l'apporte — la grille du tunnel s'ouvre sur ce jour, l'heure
      reste à choisir. Passée ou hors des deux mois affichés : ignorée. */
  dateIso?: string;
  /** LA TÊTE POUR QUI L'ON RÉSERVE (maquette du 9 août, écran 2) : le bouton
      qui dit le nom entre dans le tunnel déjà posé sur elle. */
  pourId?: string;
  /** TOUS LES GESTES DE LA DERNIÈRE VENUE — 29 septembre 2026 (« la
      réservation en 30 secondes ») : le rebooking ne reprend plus seulement
      le premier geste, il reprend la venue entière. */
  serviceIds?: string[];
  /** SON HEURE HABITUELLE : posée d'office si elle est libre ce jour-là, et
      le bouton « Réserver » est armé. Sinon, la cliente choisit, comme avant. */
  time?: string;
  /** UNE TOUCHE QUI RÉSERVE — 7 octobre 2026 (maquette « Le rendez-vous
      s'ouvre partout », validée) : « Réserver ce moment » réserve vraiment,
      quand le moment est libre et qu'aucun acompte n'est demandé. Sinon le
      tunnel reste ouvert sur le moment, comme avant. */
  express?: boolean;
};
