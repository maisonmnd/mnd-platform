import type { Store } from './store';
import { estUnePurge } from './store';
import { supabase } from './supabase';
import { attendsLaPorte } from './auth';
import { serveurInjoignable } from './hors-ligne';
import { litToutesLesPages } from './lecture-entiere';
import { noteUneEcritureRecue } from './poids-de-la-memoire';
import { contenuCanonique, memeContenu, memeTexte } from './meme-contenu';
import { arbitre, declareLecteurDeLigne, ecrisLaFile, gestesEntre, leGesteLocalTient, lisLaFile, noteLesConflits, oublieLeConflit, recus, type Conflit, type Entree } from './file-d-attente';
import { fusionneLesChamps } from './fusion-des-champs';
import { ongletEnPause } from './onglet-actif';
import { phraseDuRefusDEffacement } from './effacement-de-la-direction-pur';
import {
  tableSuivie, CARTE_DES_TABLES, champsChanges, inscrisLesGestes, identiteCourante,
  type Geste, type GesteVerbe, type ChampChange,
} from './journal';

import './version'; // veille de version : l'app se recharge quand un déploiement arrive

/* Couche de synchronisation « offline-first ».

   Chaque magasin du front reste la source vécue (localStorage, rendu immédiat).
   Quand un backend est configuré (`supabase` non null), on :
     1. hydrate le magasin depuis la base au démarrage (ou on y pousse la semence
        locale si la table est vide) ;
     2. pousse les changements locaux (upsert/delete, avec debounce) ;
     3. applique en retour les changements distants via Realtime.

   Sans backend, chaque `bind*` est un no-op : la Maison tourne en local.

   Convention de stockage : une ligne = un enregistrement, charge utile complète
   dans `data jsonb`, `branch_id` extrait pour l'indexation/RLS. Aucune traduction
   de casse : les formes camelCase du front sont stockées telles quelles. */

const PUSH_DEBOUNCE_MS = 250;
/** Lignes par requête d'écriture : une réécriture massive part en plusieurs envois. */
const TRANCHE_D_ENVOI = 400;

/* ---------- État de synchronisation (affiché en topbar) ----------
   Sans indicateur, un échec de push partait en console.warn : la caissière ne
   savait jamais qu'une facture n'existait que sur son poste. On suit les tables
   « en attente » (écriture locale pas encore poussée) et « en échec », plus
   l'état réseau — le Shell affiche une pastille d'un mot. */
export type SyncState = {
  enabled: boolean; online: boolean; pending: number; failed: number;
  /** CE QUI ATTEND DE PARTIR, PAR SON NOM — 1er octobre 2026. « Synchronisation… »
      sans fin ne disait pas QUOI tournait : il a fallu lire le code pour trouver que
      les fiches se réécrivaient en boucle. La pastille nomme désormais ses tables. */
  pendingNames: string[];
  failedNames: string[];
  /** Ce qui a été refusé, et POURQUOI — une entrée par table en échec. */
  failedWhy: { table: string; raison: string; brut: string }[];
  /** LES TABLES MISES DE CÔTÉ — refusées par les droits, donc volontairement
      silencieuses (un maître n'a pas à voir de rouge parce que la paie lui est
      fermée). Silencieuses ne veut pas dire invisibles : un écran vide sans
      explication est pire qu'une alerte de trop. Le panneau « Cet appareil »
      les nomme. */
  ecartees: string[];
  /** LES TABLES QUI VONT RÉESSAYER D'ELLES-MÊMES — une panne passagère, pas
      un refus. La pastille le dit, pour qu'on n'aille pas « refaire une
      modification » à la main. */
  reprises: string[];
  /** LES TABLES DONT LE DIRECT EST TOMBÉ — 14 septembre 2026. L'écriture
      passe toujours ; c'est l'ANNONCE qui manque, et l'écran ne se met à jour
      qu'au filet d'une minute. « Les messages arrivent avec du retard » vient
      de là, et personne ne pouvait le voir. */
  directEnPanne: string[];
  lastOkAt: number | null;
};

/* LA RAISON, PAS SEULEMENT LE NOM — 9 août 2026.

   Le 6 août, la pastille ne disait que « des écritures n'ont pas pu être
   poussées » : il a fallu ouvrir la console pour apprendre lesquelles, et on a
   ajouté les noms. Le 9 août, la pastille nommait bien trois tables — et il a
   fallu ouvrir la console pour apprendre pourquoi. Le nom seul ne distingue pas
   une migration jamais collée d'un réseau coupé, alors que l'un se répare en
   trente secondes et l'autre s'attend.

   On traduit donc l'erreur du serveur en une phrase que le comptoir peut lire,
   et on garde le message brut pour qui saura le lire. `supabase/audit_synchro.sql`
   confirme en base ce que cette phrase avance. */
export function raisonLisible(msg: string | undefined): string {
  const m = (msg ?? '').toLowerCase();
  /* PGRST204 PASSE EN PREMIER, et c'est une faute réparée le 24 septembre
     2026 : son message est « Could not find the 'x' column of 'y' in the
     SCHEMA CACHE », donc la règle de la table absente, juste en dessous, le
     prenait le premier. Une colonne manquante s'annonçait ainsi comme une
     table manquante, et envoyait chercher une migration qui n'aurait rien
     réparé. Le harnais l'a trouvée en éprouvant le vrai message. */
  if (m.includes('pgrst204')) {
    return 'colonne manquante, le schéma de la table ne correspond pas';
  }
  /* PostgREST ne trouve pas la table : la migration n'a pas été collée. */
  if (m.includes('pgrst205') || m.includes('does not exist') || m.includes('schema cache')) {
    return 'table absente en base, une migration n’a pas été collée';
  }
  /* UNE VALEUR ABSENTE N'EST PAS UNE COLONNE ABSENTE — 24 septembre 2026.
     Le mot « column » apparaît dans les deux messages de Postgres, et les
     deux gestes sont OPPOSÉS : l'un se répare en collant une migration,
     l'autre en corrigeant ce que l'application écrit. La phrase d'avant
     disait « colonne manquante » pour les deux, et a envoyé chercher une
     migration qui avait bien été collée (la table `demandes`, dont le
     `genre` n'était jamais fourni). On tranche donc AVANT le cas général,
     sur les mots propres à chacun. */
  if (m.includes('null value in column') || m.includes('not-null constraint')) {
    return 'valeur obligatoire absente, l’application n’écrit pas cette colonne';
  }
  if (m.includes('pgrst204') || m.includes('column')) {
    return 'colonne manquante, le schéma de la table ne correspond pas';
  }
  if (m.includes('violates foreign key') || m.includes('violates check') || m.includes('duplicate key')) {
    return 'écriture refusée par une contrainte de la base';
  }
  /* TOUS LES VISAGES D'UN RÉSEAU QUI MANQUE. Chrome dit « Failed to fetch »,
     Safari dit « Load failed », Node dit « fetch failed », et une passerelle
     qui tombe répond 502, 503 ou 504. Ne reconnaître que le premier envoyait
     les autres dans « refus du serveur, sans message » — une panne passagère
     lue comme un refus, donc jamais retentée. */
  if (m.includes('failed to fetch') || m.includes('load failed') || m.includes('fetch failed')
    || m.includes('networkerror') || m.includes('network request failed') || m.includes('timeout') || m.includes('timed out')
    || m.includes('econnreset') || m.includes('gateway') || /\b50[234]\b/.test(m)) {
    return 'serveur injoignable';
  }
  if (m.includes('jwt') || m.includes('expired')) {
    return 'session expirée, reconnectez-vous';
  }
  return msg?.trim() || 'refus du serveur, sans message';
}
/** ══ CE QUI SE RETENTE TOUT SEUL — 7 septembre 2026 ═══════════════
    « Synchro en échec · appointments, serveur injoignable » (Yéman), alors que
    le serveur répondait en 0,6 s au moment où il le lisait.

    UN RATÉ RÉSEAU N'AVAIT AUCUNE REPRISE. Après un « Failed to fetch », la
    table restait rouge et son écriture au sol jusqu'à ce que quelqu'un
    modifie autre chose ou que le navigateur repasse « en ligne » — la
    pastille disait même « refaites une modification pour relancer ». Une
    coupure de trois secondes devenait une panne jusqu'au prochain geste.

    SEUL CE QUI EST PASSAGER SE RETENTE. Une table absente, une colonne qui
    manque, une contrainte violée ne guériront pas en attendant : les retenter
    ferait clignoter la pastille pour rien et cacherait qu'un humain doit
    agir. Le juge est le même que celui de la phrase lue au comptoir. */
export const estPassager = (msg: string | undefined): boolean =>
  raisonLisible(msg) === 'serveur injoignable';

/** LES DÉLAIS, DU PLUS COURT AU PLAFOND. Trois secondes de coupure se
    rattrapent au premier essai ; une panne d'une heure ne mérite pas d'être
    martelée : on espace, et l'on ne dépasse pas deux minutes, parce qu'une
    écriture qui attend plus longtemps mérite qu'on la voie attendre. */
export const DELAIS_DE_REPRISE_MS = [5_000, 15_000, 45_000, 120_000] as const;

export const delaiDeReprise = (essai: number): number =>
  DELAIS_DE_REPRISE_MS[Math.min(Math.max(0, essai), DELAIS_DE_REPRISE_MS.length - 1)];

/* Comment repousser chaque table, et les reprises programmées. */
const relances = new Map<string, () => void>();
const reprises = new Map<string, ReturnType<typeof setTimeout>>();
const essaisDeReprise = new Map<string, number>();

const annuleLaReprise = (t: string): void => {
  const r = reprises.get(t);
  if (r) { clearTimeout(r); reprises.delete(t); }
};
const programmeUneReprise = (t: string): void => {
  if (reprises.has(t) || !relances.has(t)) return;
  const essai = essaisDeReprise.get(t) ?? 0;
  essaisDeReprise.set(t, essai + 1);
  const delai = delaiDeReprise(essai);
  console.info(`[mnd-sync] ${t} : serveur injoignable, nouvel essai dans ${Math.round(delai / 1000)} s.`);
  reprises.set(t, setTimeout(() => {
    reprises.delete(t);
    bumpSync();
    relances.get(t)?.();
  }, delai));
};

const syncListeners = new Set<() => void>();
const dirtyTables = new Set<string>();
/* UN REFUS DE DROIT N'EST PAS UNE PANNE.

   Depuis que des comptes non souverains ouvrent Le Trône, la pastille virait
   au rouge en permanence : un maître ne peut ni lire ni écrire les tables de
   paie, et chaque tentative était comptée comme un échec de synchronisation.

   Ce n'en est pas un. C'est la sécurité de la base qui fait son travail — et
   annoncer une panne quand tout fonctionne apprend à ignorer l'alerte, ce qui
   coûte plus cher que l'alerte elle-même. Ces tables sont mises DE CÔTÉ : on
   cesse d'essayer, on ne crie pas, et le journal le note une fois.

   Un vrai échec — réseau coupé, table absente, contrainte violée — continue
   d'allumer le rouge. */
const horsPortee = new Set<string>();
const estRefusDeDroit = (msg: string | undefined): boolean => {
  const m = (msg ?? '').toLowerCase();
  return m.includes('row-level security') || m.includes('permission denied') || m.includes('42501');
};
/* ══ CE QUE LA BASE GARDE SE DIT — 1er décembre 2026 (audit du Trône, A4) ══
   Une suppression que la RLS refuse ne fait pas d'erreur : la base efface
   zéro ligne, en silence. Depuis 0264, la direction seule efface les
   clientes, l'argent et l'agenda : le poste d'un maître qui supprime une de
   ces lignes doit le savoir, et la ligne revenir à sa place sur-le-champ,
   au lieu de disparaître de son écran puis de revenir sans un mot au
   rechargement. `bindCollection` remet la ligne ; ici, on le DIT : le Trône
   écoute et pose le bandeau (Shell), Ma Couronne n'écoute pas. */
export type EffacementGarde = { table: string; ids: string[]; phrase: string };
const ecoutesDesEffacementsGardes = new Set<(e: EffacementGarde) => void>();
export function ecouteLesEffacementsGardes(f: (e: EffacementGarde) => void): () => void {
  ecoutesDesEffacementsGardes.add(f);
  return () => { ecoutesDesEffacementsGardes.delete(f); };
}
const annonceLEffacementGarde = (table: string, ids: string[]): void => {
  const e: EffacementGarde = { table, ids, phrase: phraseDuRefusDEffacement(table, ids.length) };
  console.warn(`[mnd-sync] ${table} : la base a gardé ${ids.length} ligne(s) que ce poste voulait supprimer ; remise(s) à leur place.`);
  for (const f of ecoutesDesEffacementsGardes) {
    try { f(e); } catch { /* un écouteur qui tombe ne coupe pas la synchronisation */ }
  }
};
/* UN REFUS SANS SESSION N'EST PAS UN REFUS DE DROIT — 10 octobre 2026
   (revue de code, reprise). Le poste verrouillé (signOut au bout de quinze
   minutes) garde ses gestes faits hors ligne ; la reprise programmée après
   la coupure les poussait en anonyme dès le retour du réseau. Refusés, ils
   sortaient de la file, et la table passait « hors de portée » pour tout
   l'onglet : la vente était perdue, et rien ne repartait après la
   reconnexion. Sans session, le geste attend : la connexion le rejouera. */
const refusSansSession = async (): Promise<boolean> =>
  !supabase || !(await supabase.auth.getSession()).data.session;

/* ══ UN JETON EXPIRÉ SE RENOUVELLE, IL NE ROUGIT PAS — 11 novembre 2026 ══
   « Synchro en échec · academy_enrollments, leave_requests, session
   expirée, reconnectez-vous » (Yéman), rouge à vie, et un réglage resté
   « 1 geste » dans la file depuis 17 h 58.

   LE POSTE SORT DE VEILLE AVEC UN JETON D'UNE HEURE DÉPASSÉ. Le serveur
   répond « JWT expired » avant que supabase-js n'ait renouvelé le jeton, et
   ce refus était jugé DÉFINITIF : la table passait au rouge sans reprise,
   le geste attendait qu'on le refasse à la main.

   CE N'EST PAS UN REFUS, C'EST UN JETON À RENOUVELER. On le demande à
   supabase-js (un seul renouvellement à la fois, et pas plus d'un par
   demi-minute : pas de tempête quand cinquante tables tombent ensemble), et
   la table attend comme pour une coupure de réseau : reprise programmée,
   rouge seulement si cela dure. Le renouvellement annonce
   « TOKEN_REFRESHED », qui relit chaque table et repousse ses gestes.

   SEUL UN RENOUVELLEMENT REFUSÉ (jeton de rafraîchissement mort) rend juste
   le rouge « session expirée, reconnectez-vous ». Les gestes restent alors
   dans la file : la connexion suivante les emporte. */
export const estJetonExpire = (msg: string | undefined): boolean =>
  /\bjwt\b.*\bexpired\b/.test((msg ?? '').toLowerCase());
/** Le renouvellement a été refusé : la session est vraiment perdue. */
let sessionPerdue = false;
/** Ce qui se rattrape tout seul : une coupure, ou un jeton à renouveler. */
export const seRattrape = (msg: string | undefined): boolean =>
  estPassager(msg) || (estJetonExpire(msg) && !sessionPerdue);
const PAUSE_ENTRE_RENOUVELLEMENTS_MS = 30_000;
let jetonEnRenouvellement: Promise<void> | null = null;
let dernierRenouvellement = 0;
/** Les tables refusées pour un jeton expiré, table → message du serveur. */
const attendentLeJeton = new Map<string, string>();
const renouvelleLeJeton = (): void => {
  const sb = supabase;
  if (!sb || jetonEnRenouvellement) return;
  if (Date.now() - dernierRenouvellement < PAUSE_ENTRE_RENOUVELLEMENTS_MS) return;
  dernierRenouvellement = Date.now();
  console.info('[mnd-sync] jeton expiré : renouvellement de la session.');
  jetonEnRenouvellement = (async () => {
    let issue: 'ok' | 'passager' | 'perdue';
    try {
      const { data, error } = await sb.auth.refreshSession();
      if (!error && data?.session) issue = 'ok';
      else if (error && (error.name === 'AuthRetryableFetchError' || estPassager(error.message))) issue = 'passager';
      else issue = 'perdue';
    } catch {
      issue = 'passager';
    }
    const tables = [...attendentLeJeton];
    attendentLeJeton.clear();
    if (issue === 'ok') { sessionPerdue = false; return; }
    /* UNE COUPURE PENDANT LE RENOUVELLEMENT : les reprises déjà programmées
       retenteront, et le prochain refus redemandera le jeton. */
    if (issue === 'passager') return;
    sessionPerdue = true;
    console.warn('[mnd-sync] renouvellement du jeton refusé : la session est perdue, reconnectez-vous.');
    for (const [t, msg] of tables) {
      annuleLaReprise(t);
      const sursis = sursisDEcriture.get(t);
      if (sursis) { clearTimeout(sursis); sursisDEcriture.delete(t); }
      dirtyTables.delete(t);
      failedTables.set(t, msg);
    }
    bumpSync();
  })().finally(() => { jetonEnRenouvellement = null; });
};
/* UNE SESSION RENDUE (connexion, jeton renouvelé par supabase-js lui-même)
   lève la perte. L'écoute se pose au premier branchement, une seule fois. */
let jetonEcoute = false;
const ecouteLeJeton = (): void => {
  if (jetonEcoute || !supabase) return;
  jetonEcoute = true;
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') sessionPerdue = false;
  });
};
/** Les tables en échec ET le message brut du serveur, table → message. */
const failedTables = new Map<string, string>();
/** Les canaux temps réel à terre — voir `SyncState.directEnPanne`. */
const canauxMorts = new Set<string>();

/* ══ UNE PASTILLE QUI BAT N'EST PAS UNE PASTILLE — 14 septembre 2026 ═══

   « Le bouton vert et le bouton rouge se suivent chaque seconde. Ils
   n'arrêtent pas » (Yéman).

   UN CANAL QUI SE REJOINT PUIS RETOMBE faisait basculer la pastille à chaque
   aller-retour. Le comptoir voyait un clignotant, et un clignotant permanent
   n'apprend rien : on cesse de le regarder, et le jour où il dit vrai
   personne ne le voit. Le pire état d'un indicateur n'est pas d'être faux,
   c'est d'être ignoré.

   ON LAISSE DONC AU CANAL LE TEMPS DE SE RELEVER. Une chute de moins de
   quinze secondes ne se dit pas : elle se répare avant qu'on ait fini de lire
   le mot. Ce qui se dit, c'est une panne qui DURE.

   MAIS UN BATTEMENT N'EST PAS UNE SANTÉ. Un canal qui tombe trois fois de
   suite ne va pas bien, même s'il se relève chaque fois avant le délai : on
   le nomme alors sans plus attendre. Sinon l'hystérésis deviendrait un
   silence, et l'on aurait remplacé un clignotant par un mensonge. */
const DELAI_AVANT_DE_DIRE_LA_PANNE_MS = 15_000;
const CHUTES_AVANT_DE_LE_DIRE = 3;

/* ══ ET ELLE NE REDIT « VERT » QU'APRÈS AVOIR TENU — 15 septembre 2026 ══

   « Le bouton synchronisé passe du rouge au vert » (Yéman), le lendemain.

   L'HYSTÉRÉSIS DU 14 NE JOUAIT QUE DANS UN SENS. Un canal déclaré à terre
   redevenait vert à la seconde où il disait « je suis là », retombait deux
   secondes plus tard, était redit à terre aussitôt (trois chutes, on le dit
   tout de suite), puis revenait… Le silence de quinze secondes existait pour
   annoncer la panne, pas pour annoncer la guérison, et un canal qui bat
   faisait battre la pastille exactement comme avant.

   LA GUÉRISON SE PROUVE COMME LA PANNE : quinze secondes de tenue avant de
   dire « vert ». Un canal qui retombe avant reste à terre, sans un mot de
   plus. */
const DELAI_AVANT_DE_DIRE_LA_GUERISON_MS = DELAI_AVANT_DE_DIRE_LA_PANNE_MS;

const deuilsEnAttente = new Map<string, ReturnType<typeof setTimeout>>();
const guerisonsEnAttente = new Map<string, ReturnType<typeof setTimeout>>();
const chutesDuCanal = new Map<string, number>();
/** Les écritures en sursis : refusées par un réseau qui coupe, retentées,
    et pas encore dites en rouge. Voir `syncMark.fail`. */
const sursisDEcriture = new Map<string, ReturnType<typeof setTimeout>>();
/* « HORS LIGNE » NE SE DIT PAS À LA PREMIÈRE SECONDE NON PLUS. Un réseau qui
   coupe et revient fait battre `navigator.onLine`, et « Hors ligne » en rouge
   suivait chaque battement. Cinq secondes de coupure avant de le dire ; le
   retour, lui, se dit tout de suite. */
const DELAI_AVANT_DE_DIRE_HORS_LIGNE_MS = 5_000;
let ditHorsLigne = typeof navigator !== 'undefined' && !navigator.onLine;
let horsLigneEnAttente: ReturnType<typeof setTimeout> | undefined;

let lastOkAt: number | null = null;
let syncSnapshot: SyncState = {
  enabled: !!supabase,
  online: !ditHorsLigne,
  pendingNames: [],
  failedNames: [],
  failedWhy: [],
  ecartees: [],
  reprises: [],
  directEnPanne: [],
  pending: 0,
  failed: 0,
  lastOkAt: null,
};
function bumpSync(): void {
  /* LES NOMS, PAS SEULEMENT LE NOMBRE. « Des écritures n'ont pas pu être
     poussées » n'aide personne : il a fallu ouvrir la console du navigateur
     pour apprendre laquelle, le 6 août, pendant que la Maison tournait. */
  const noms = [...failedTables.keys()].sort();
  syncSnapshot = {
    enabled: !!supabase, online: !ditHorsLigne,
    pending: dirtyTables.size, failed: failedTables.size,
    pendingNames: [...dirtyTables].sort(),
    failedNames: noms,
    failedWhy: noms.map((t) => {
      const brut = failedTables.get(t) ?? '';
      return { table: t, raison: raisonLisible(brut), brut };
    }),
    ecartees: [...horsPortee].sort(),
    reprises: [...reprises.keys()].sort(),
    directEnPanne: [...canauxMorts].sort(),
    lastOkAt,
  };
  syncListeners.forEach((f) => f());
}
export function subscribeSync(fn: () => void): () => void {
  syncListeners.add(fn);
  return () => { syncListeners.delete(fn); };
}
export function getSyncState(): SyncState { return syncSnapshot; }
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (horsLigneEnAttente) { clearTimeout(horsLigneEnAttente); horsLigneEnAttente = undefined; }
    ditHorsLigne = false;
    bumpSync();
  });
  window.addEventListener('offline', () => {
    if (horsLigneEnAttente) return;
    horsLigneEnAttente = setTimeout(() => {
      horsLigneEnAttente = undefined;
      if (navigator.onLine) return;
      ditHorsLigne = true;
      bumpSync();
    }, DELAI_AVANT_DE_DIRE_HORS_LIGNE_MS);
  });
}
const syncMark = {
  /* CHAQUE TABLE DIT COMMENT ON LA REPOUSSE, une fois, à son branchement.
     La reprise ne connaît ni les magasins ni les diffs : elle rappelle. */
  relance(t: string, fn: () => void) { relances.set(t, fn); },
  /* LE DIRECT SE DIT, LUI AUSSI — 14 septembre 2026. Un canal à terre ne
     perd aucune écriture, il retarde ce qu'on VOIT : la pastille le nomme
     plutôt que de laisser croire à un écran qui traîne. */
  directOk(t: string) {
    const attente = deuilsEnAttente.get(t);
    if (attente) { clearTimeout(attente); deuilsEnAttente.delete(t); }
    if (!canauxMorts.has(t)) {
      /* LE COMPTE DES CHUTES NE SE REMET À ZÉRO QU'ICI, et seulement si le
         canal tient vraiment : on l'efface au bout du délai qu'on lui
         laissait, pas à la seconde où il dit « je suis là ». */
      const t0 = setTimeout(() => { chutesDuCanal.delete(t); }, DELAI_AVANT_DE_DIRE_LA_PANNE_MS);
      if (typeof t0 === 'object' && 'unref' in t0) (t0 as { unref: () => void }).unref();
      return;
    }
    /* DÉCLARÉ À TERRE, IL DOIT TENIR AVANT D'ÊTRE DIT DEBOUT. Une guérison
       déjà en attente ne se redemande pas. */
    if (guerisonsEnAttente.has(t)) return;
    guerisonsEnAttente.set(t, setTimeout(() => {
      guerisonsEnAttente.delete(t);
      chutesDuCanal.delete(t);
      if (canauxMorts.delete(t)) bumpSync();
    }, DELAI_AVANT_DE_DIRE_LA_GUERISON_MS));
  },
  directPerdu(t: string) {
    /* RETOMBÉ AVANT D'AVOIR TENU : la guérison s'annule, la pastille n'a
       rien dit, et ne dit rien de plus. */
    const guerison = guerisonsEnAttente.get(t);
    if (guerison) { clearTimeout(guerison); guerisonsEnAttente.delete(t); }
    if (canauxMorts.has(t) || deuilsEnAttente.has(t)) return;
    const chutes = (chutesDuCanal.get(t) ?? 0) + 1;
    chutesDuCanal.set(t, chutes);
    /* TROIS CHUTES, ON LE DIT TOUT DE SUITE : ce canal-là ne se relève pas,
       il bat. */
    if (chutes >= CHUTES_AVANT_DE_LE_DIRE) { canauxMorts.add(t); bumpSync(); return; }
    deuilsEnAttente.set(t, setTimeout(() => {
      deuilsEnAttente.delete(t);
      canauxMorts.add(t);
      bumpSync();
    }, DELAI_AVANT_DE_DIRE_LA_PANNE_MS));
  },
  dirty(t: string) { dirtyTables.add(t); bumpSync(); },
  ok(t: string) {
    const sursis = sursisDEcriture.get(t);
    if (sursis) { clearTimeout(sursis); sursisDEcriture.delete(t); }
    dirtyTables.delete(t); failedTables.delete(t); lastOkAt = Date.now();
    essaisDeReprise.delete(t); annuleLaReprise(t); attendentLeJeton.delete(t);
    bumpSync();
  },
  /* UNE RELECTURE RÉUSSIE, RIEN EN ATTENTE : le rouge ou l'attente qui
     restent sont périmés. L'appelant garantit qu'aucun geste n'attend. */
  effaceLeRouge(t: string) {
    if (failedTables.has(t) || dirtyTables.has(t) || reprises.has(t) || sursisDEcriture.has(t)) this.ok(t);
  },
  /* Le message du serveur voyage avec l'échec : sans lui, la pastille nomme une
     table et laisse deviner la cause — ce qui envoie ouvrir la console. */
  fail(t: string, msg?: string) {
    /* UN JETON EXPIRÉ : on le fait renouveler, et la table attend comme
       pour une coupure (11 novembre 2026, voir `estJetonExpire`). */
    if (estJetonExpire(msg) && !sessionPerdue) {
      attendentLeJeton.set(t, msg ?? '');
      renouvelleLeJeton();
    }
    if (!seRattrape(msg)) {
      dirtyTables.delete(t); failedTables.set(t, msg ?? '');
      bumpSync();
      return;
    }
    /* ══ UNE COUPURE DE RÉSEAU NE ROUGIT PAS AVANT QUINZE SECONDES ══
       15 septembre 2026 : « le bouton synchronisé passe du rouge au vert »,
       un jour où le réseau du salon coupait et revenait (la publication
       elle-même a échoué sur « Connection was reset », puis passé). Chaque
       coupure rougissait la pastille, la reprise de cinq secondes la
       reverdissait, et le comptoir voyait un clignotant.

       CE QUI EST PASSAGER SE RETENTE EN SILENCE : l'écriture reste « en
       attente » (la pastille dit « Synchronisation… »), la reprise part, et
       le rouge n'arrive que si la panne DURE, quinze secondes, comme pour le
       direct. Une panne qui dure se dit alors avec sa raison et son prochain
       essai, comme avant. */
    programmeUneReprise(t);
    if (failedTables.has(t)) { failedTables.set(t, msg ?? ''); bumpSync(); return; }
    dirtyTables.add(t);
    if (!sursisDEcriture.has(t)) {
      sursisDEcriture.set(t, setTimeout(() => {
        sursisDEcriture.delete(t);
        if (!dirtyTables.has(t)) return;
        dirtyTables.delete(t);
        failedTables.set(t, msg ?? '');
        bumpSync();
      }, DELAI_AVANT_DE_DIRE_LA_PANNE_MS));
    }
    bumpSync();
  },
  /* La table sort du décompte ET des tentatives : une fois pour la session. */
  horsPortee(t: string) {
    dirtyTables.delete(t);
    failedTables.delete(t);
    annuleLaReprise(t);
    attendentLeJeton.delete(t);
    if (!horsPortee.has(t)) {
      horsPortee.add(t);
      console.info(`[mnd-sync] ${t} : hors de portée de ce compte, les droits l'y refusent, ce n'est pas une panne.`);
    }
    bumpSync();
  },
  estHorsPortee: (t: string) => horsPortee.has(t),
};

/* ---------- La fenêtre d'avant-hydratation — 10 août 2026 ----------

   Entre l'ouverture du poste et la PREMIÈRE lecture d'une table, le magasin
   local n'est que le cache d'hier : ce qui s'y écrivait n'était pas poussé
   (`lu` est faux), puis la lecture arrivait et REMPLAÇAIT tout — la vente
   tapée dans cette fenêtre disparaissait sans un mot, facture comprise.
   La fenêtre se referme en deux temps : `bindCollection` rejoue les écritures
   du froid sur l'état du serveur (voir `premiereLecture`), et les modules qui
   DÉRIVENT du journal (le stock) demandent ici où en est la table pour
   différer leurs gestes (voir shared/stock.ts).

   « Prête » = la première lecture est RÉSOLUE : réussie, refusée par les
   droits, ou échouée (poste hors ligne — le cache est alors tout ce qu'on a,
   et le comptoir doit vivre). Sans backend, tout est prêt d'emblée. */
const tablesResolues = new Set<string>();
const attentesLecture = new Map<string, Array<() => void>>();
const marqueTableResolue = (t: string): void => {
  if (tablesResolues.has(t)) return;
  tablesResolues.add(t);
  const fns = attentesLecture.get(t);
  attentesLecture.delete(t);
  fns?.forEach((f) => f());
};
/* ══ UN SEUL CANAL POUR TOUTE LA MAISON — 14 septembre 2026, au soir ═══

   « Direct en panne est toujours là. La page ne se stabilise pas. Elle
   retombe toujours » (Yéman) — après que les six tables muettes eurent été
   publiées, donc la publication n'était plus en cause.

   LA MÉCANIQUE SE MORDAIT LA QUEUE. Chaque magasin ouvrait SON canal, et
   chacun écoutait `onAuthStateChange` pour le rejoindre avec la bonne
   identité. Or `supabase-js` émet `SIGNED_IN` à chaque retour de focus sur
   l'onglet, pas seulement à la connexion : un simple aller-retour vers une
   autre fenêtre déclenchait SOIXANTE ET UNE rejointures simultanées.

   ET UNE REJOINTURE N'EST PAS INSTANTANÉE. `removeChannel` est asynchrone ;
   le canal neuf naît avant que l'ancien soit parti, et deux canaux portent
   alors le MÊME nom. Le serveur en ferme un — et cette fermeture est lue
   comme une panne, qui déclenche une reprise, qui rouvre un doublon. La
   pastille battait parce que le Trône se battait contre lui-même.

   ON N'EN OUVRE PLUS QU'UN. Il écoute le schéma `public` en entier et
   distribue par le NOM DE LA TABLE. Soixante-deux canaux deviennent un :
   plus de doublons possibles, une seule rejointure à coordonner, une seule
   reprise. C'est le remède ② noté le matin même, que l'on ne pouvait écrire
   qu'en sachant ce que la base publie — on le sait depuis 0095 et 0096.

   CE QUE CELA CHANGE POUR LE SERVEUR : une seule règle de sécurité à évaluer
   par changement, au lieu de soixante-deux. C'est moins cher, pas plus.

   CE QUE CELA CHANGE POUR LE POSTE : il reçoit les changements des tables
   qu'il n'écoute pas. La RLS décide toujours de ce qu'il a le droit de voir
   — aucune porte ne s'ouvre — et une table sans écoute est ignorée en une
   comparaison. La Maison écrit quelques dizaines de lignes par heure : le
   surcoût est nul, et l'on cesse de payer soixante et un canaux pour le
   rendre. */
type EcouteDeTable = (payload: { new?: Record<string, unknown>; old?: Record<string, unknown> }) => void;

const ecoutesParTable = new Map<string, EcouteDeTable>();

/** LE NOM SOUS LEQUEL LE DIRECT SE DIT. Un seul canal : quand il tombe, tout
    tombe ensemble, et nommer les soixante-trois tables ne dirait rien de plus
    qu'un mot. La pastille reste lisible. */
const LE_DIRECT = 'le direct de la Maison';

let canalDeLaMaison: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
/* ══ CHAQUE CANAL PORTE SON PROPRE NOM — 16 septembre 2026 ═══════════════

   La console de Yéman, filtrée sur `mnd-sync` : « le direct de la Maison :
   CLOSED (essai 1) … (essai 5) », puis « essai 1 » de nouveau, sans fin, sans
   aucune erreur du serveur. Le direct battait depuis le 14 septembre, et la
   pastille ne faisait que le montrer.

   LE TRÔNE SE FERMAIT LUI-MÊME. `sb.channel('mnd:maison')` RÉUTILISE l'objet
   déjà inscrit sous ce nom, et `removeChannel` est asynchrone : au moment
   de rejoindre, l'ancien canal était encore inscrit, `channel()` rendait
   DONC L'ANCIEN, en train de partir, `subscribe()` n'y faisait rien, et la
   fermeture de ce départ arrivait sur ce qui était devenu « le canal
   courant » : CLOSED, panne, reprise… qui recommençait exactement pareil.
   Pire : `removeChannel` d'un canal déjà fermé déclenche sa fermeture
   IMMÉDIATEMENT, en synchrone, avant même que le neuf existe, et cette
   fermeture-là aussi passait pour la sienne.

   DEUX GARDES. Chaque canal porte un numéro de génération dans son nom :
   `channel()` ne peut plus rendre l'ancien. Et l'ancien est décroché
   (`canalDeLaMaison = null`) AVANT qu'on lui demande de partir : ce qu'il dit
   en partant ne concerne plus personne. Le nom du canal n'a aucune
   importance pour le serveur : `postgres_changes` n'écoute que le schéma. */
let generationDuCanal = 0;
let essaisDeLaMaison = 0;
let repriseDeLaMaison: ReturnType<typeof setTimeout> | undefined;
let filetDeLaMaison: ReturnType<typeof setInterval> | undefined;
/** LES ESSAIS NE RETOMBENT À ZÉRO QU'APRÈS UNE TENUE (15 septembre 2026).
    Ils retombaient à chaque « SUBSCRIBED » : un canal qui mourait deux
    secondes après s'être joint repartait à deux secondes d'attente, pour
    toujours. La reprise doit s'espacer tant que le canal ne tient pas. */
let tenueDeLaMaison: ReturnType<typeof setTimeout> | undefined;
/** Ce qu'il faut relire quand le canal revient, ou pendant qu'il est à terre :
    un canal ne rejoue JAMAIS ce qui s'est dit pendant son absence. */
const relecturesDuDirect = new Map<string, () => void>();

/* ON NE RELIT PAS SOIXANTE-SEPT TABLES TOUTES LES DEUX SECONDES. Un canal qui
   bat rejoignait, relisait tout, retombait, rejoignait… et la Maison tirait
   ses soixante-sept tables à chaque tour. La relecture se coalesce : tout de
   suite si la dernière date de plus de vingt secondes, sinon une seule, à
   l'échéance, pour tous les retours entre-temps. Rien n'est perdu : ce qui
   s'est dit pendant l'absence se relit à cette échéance. */
const ECART_MIN_ENTRE_RELECTURES_MS = 20_000;
let derniereRelectureDuDirect = 0;
let relectureDuDirectPlanifiee: ReturnType<typeof setTimeout> | undefined;

const relitToutLeDirect = () => {
  derniereRelectureDuDirect = Date.now();
  for (const relit of relecturesDuDirect.values()) relit();
};

const relitLeDirectSansSEssouffler = () => {
  const depuis = Date.now() - derniereRelectureDuDirect;
  if (depuis >= ECART_MIN_ENTRE_RELECTURES_MS) { relitToutLeDirect(); return; }
  if (relectureDuDirectPlanifiee) return;
  relectureDuDirectPlanifiee = setTimeout(() => {
    relectureDuDirectPlanifiee = undefined;
    relitToutLeDirect();
  }, ECART_MIN_ENTRE_RELECTURES_MS - depuis);
};

/** REJOINDRE, MAIS UNE SEULE FOIS.

    `bindCollection` et `bindDocument` s'exécutent 118 fois au chargement du
    module. Sans cette garde, chaque appel détruirait le canal du précédent
    pour en ouvrir un neuf : exactement la tempête qu'on éteint.

    `force` n'est vrai que lorsqu'il FAUT repartir — changement de session (le
    canal doit porter la nouvelle identité) ou reprise après panne. */
const rejointLeCanalDeLaMaison = (force = false) => {
  const sb = supabase;
  if (!sb) return;
  if (canalDeLaMaison && !force) return;
  if (repriseDeLaMaison) { clearTimeout(repriseDeLaMaison); repriseDeLaMaison = undefined; }
  /* L'ANCIEN EST DÉCROCHÉ AVANT DE PARTIR : sa fermeture, même déclenchée en
     synchrone, trouve `canalDeLaMaison` vide et se tait. */
  const ancien = canalDeLaMaison;
  canalDeLaMaison = null;
  if (ancien) void sb.removeChannel(ancien);
  generationDuCanal += 1;
  const neuf = sb.channel(`mnd:maison:${generationDuCanal}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public' },
      (payload: { table?: string; eventType?: string; new?: Record<string, unknown>; old?: Record<string, unknown> }) => {
        const t = payload.table ? String(payload.table) : '';
        if (!t) return;
        noteLeDirect(t, payload);
        ecoutesParTable.get(t)?.(payload);
      },
    );
  canalDeLaMaison = neuf;
  neuf.subscribe((statut, erreur) => {
    /* UN VERDICT DE CANAL REMPLACÉ NE NOUS CONCERNE PLUS : `removeChannel`
       fait dire « CLOSED » à l'ancien, et le prendre pour une panne
       relancerait une rejointure à chaque changement de session. */
    if (canalDeLaMaison !== neuf) return;
    if (statut === 'SUBSCRIBED') {
      /* UN CANAL DEBOUT N'A PAS BESOIN D'UNE REPRISE : une reprise programmée
         par une fausse chute le refermerait pour rien. */
      if (repriseDeLaMaison) { clearTimeout(repriseDeLaMaison); repriseDeLaMaison = undefined; }
      if (tenueDeLaMaison) clearTimeout(tenueDeLaMaison);
      tenueDeLaMaison = setTimeout(() => { tenueDeLaMaison = undefined; essaisDeLaMaison = 0; }, DELAI_AVANT_DE_DIRE_LA_GUERISON_MS);
      if (filetDeLaMaison) { clearInterval(filetDeLaMaison); filetDeLaMaison = undefined; }
      syncMark.directOk(LE_DIRECT);
      relitLeDirectSansSEssouffler();
      return;
    }
    if (statut === 'CHANNEL_ERROR' || statut === 'TIMED_OUT' || statut === 'CLOSED') {
      if (tenueDeLaMaison) { clearTimeout(tenueDeLaMaison); tenueDeLaMaison = undefined; }
      /* LA RAISON S'ÉCRIT, sinon la panne se cherche pendant des jours : le
         serveur la donne avec le verdict, et personne ne la lisait. */
      console.warn(`[mnd-sync] ${LE_DIRECT} : ${statut}${erreur ? ` · ${erreur.message}` : ''} (canal ${generationDuCanal}, essai ${essaisDeLaMaison + 1}, prise ${sb.realtime.connectionState()})`);
      syncMark.directPerdu(LE_DIRECT);
      /* TANT QUE LE DIRECT EST À TERRE, on relit chaque minute. Moins bien que
         le direct, infiniment mieux que rien. */
      if (!filetDeLaMaison) {
        filetDeLaMaison = setInterval(() => {
          if (typeof document === 'undefined' || !document.hidden) relitToutLeDirect();
        }, 60_000);
      }
      if (repriseDeLaMaison) return;
      const attente = Math.min(60_000, 2000 * 2 ** Math.min(essaisDeLaMaison, 5)) + Math.random() * 1000;
      essaisDeLaMaison += 1;
      repriseDeLaMaison = setTimeout(() => {
        repriseDeLaMaison = undefined;
        rejointLeCanalDeLaMaison(true);
      }, attente);
    }
  });
};

/** UN CHANGEMENT DE SESSION, UNE SEULE REJOINTURE.

    Les 118 magasins écoutent chacun `onAuthStateChange`, et `supabase-js`
    émet `SIGNED_IN` à chaque retour de focus : sans ce rassemblement, revenir
    sur l'onglet rejoindrait le canal 118 fois. La première demande arme le
    battement, les 117 suivantes ne font rien. */
let rejointDeLaMaisonPlanifie: ReturnType<typeof setTimeout> | undefined;

const redemandeLeCanalDeLaMaison = () => {
  if (rejointDeLaMaisonPlanifie) return;
  rejointDeLaMaisonPlanifie = setTimeout(() => {
    rejointDeLaMaisonPlanifie = undefined;
    rejointLeCanalDeLaMaison(true);
  }, 80);
};

/** S'INSCRIRE AU DIRECT DE LA MAISON. Un magasin dit quelle table il écoute,
    ce qu'il en fait, et comment se relire quand le canal revient. */
const ecouteLeDirect = (table: string, surChangement: EcouteDeTable, relit: () => void): void => {
  ecoutesParTable.set(table, surChangement);
  relecturesDuDirect.set(table, relit);
  rejointLeCanalDeLaMaison();
};

/* ══ CE QUE LE SERVEUR VIENT DE CONFIRMER — 15 novembre 2026 ═════════════
   « Quand j'appuie le bouton Retenir, rien ne se passe ; il finit par partir
   avec beaucoup de retard » (Yéman). Les gestes de la salle s'écrivent au
   serveur sous condition, jamais par le magasin (sa poussée réécrirait la
   ligne entière) : l'écran attendait donc le direct pour montrer le geste,
   des secondes quand le canal traîne, une minute quand il est à terre. On
   reclique, la deuxième écriture trouve « retenu » et l'écran dit « trop
   tard ». La ligne que l'écriture RENVOIE est la vérité du serveur : elle
   s'applique ici exactement comme si le direct l'apportait (même garde, même
   repère, aucune poussée), et le direct, quand il arrive, n'apprend rien. */
/* ══ … SANS RECULER — 17 novembre 2026 (revue) ══════════════════════════
   DEUX RECULS POSSIBLES, deux gardes.

   ① UNE LECTURE PARTIE AVANT LE GESTE. Une lecture de toute la table prend
   sa photo au départ et répond plus tard : revenue après la réponse du
   geste, elle remettait l'ancien état (« Retenir » se voyait, puis la
   relecture d'une minute le remettait « en attente »). La ligne confirmée
   arrive donc avec `confirmee` : le magasin la compte comme un geste
   (`generation`), et une lecture qui volait pendant ce temps est jetée puis
   refaite, la règle même des gestes locaux. On a d'abord essayé de RECOUVRIR
   la lecture avec ce que le direct apportait pendant son vol : faux, un
   écho en retard d'une frappe d'avant la photo est PLUS VIEUX qu'elle, et
   remettait l'écran (puis le serveur, à la frappe suivante) en arrière.

   ② UN DIRECT PLUS RÉCENT, ARRIVÉ AVANT LA RÉPONSE. Sur un réseau lent, le
   direct peut apporter une écriture postérieure à la nôtre (le facteur qui
   prend la ligne) avant que la réponse n'arrive ; l'appliquer ensuite
   remettait l'écran en arrière. Compter les nouvelles ne suffit pas (un
   écho en retard de NOTRE geste précédent compterait aussi) : on regarde le
   contenu. Le direct a parlé de la ligne pendant le vol (`repereDuDirect`,
   pris juste avant d'écrire, avec l'état d'où l'on part) avec autre chose
   que notre écriture et que l'état d'avant : il porte une écriture plus
   récente, la réponse se tait. On ne retient que les tables qui le
   demandent : le direct de la Maison n'a rien de plus à garder. */
let numeroDuDirect = 0;
const tablesAuRepere = new Set<string>();
const directParLigne = new Map<string, { n: number; data: unknown }>();
function noteLeDirect(table: string, payload: { eventType?: string; new?: Record<string, unknown>; old?: Record<string, unknown> }): void {
  if (!tablesAuRepere.has(table)) return;
  const id = (payload.new?.id ?? payload.old?.id) as string | undefined;
  if (!id) return;
  numeroDuDirect += 1;
  /* Quelques milliers de lignes touchées par séance ; au-delà, on repart de
     zéro (le numéro, lui, ne recule jamais). */
  if (directParLigne.size >= 50_000) directParLigne.clear();
  directParLigne.set(`${table}:${id}`, { n: numeroDuDirect, data: payload.eventType === 'DELETE' ? null : payload.new?.data });
}
export type RepereDuDirect = { n: number; avant: unknown };
/** Où en est le direct pour cette table, et l'état d'où part l'écriture :
    à prendre juste avant d'envoyer une écriture dont on appliquera la
    réponse par `appliqueCommeLeDirect`. */
export function repereDuDirect(table: string, avant: unknown): RepereDuDirect {
  tablesAuRepere.add(table);
  return { n: numeroDuDirect, avant };
}
/** Applique la ligne que le serveur vient de confirmer. Rend `false` quand
    elle se tait (aucune écoute, ou un direct plus récent déjà là). */
export function appliqueCommeLeDirect(table: string, ligne: { id: string; data: unknown; updated_at?: string }, depuis?: RepereDuDirect): boolean {
  const ecoute = ecoutesParTable.get(table);
  if (!ecoute) return false;
  if (depuis) {
    const vu = directParLigne.get(`${table}:${ligne.id}`);
    if (vu && vu.n > depuis.n && !memeContenu(vu.data, ligne.data) && !memeContenu(vu.data, depuis.avant)) {
      /* Devancée : elle se tait, mais la lecture en vol reste dépassée. */
      ecoute({ eventType: 'UPDATE', new: ligne, old: {}, confirmee: true, repereSeul: true } as Parameters<EcouteDeTable>[0]);
      return false;
    }
  }
  ecoute({ eventType: 'UPDATE', new: ligne, old: {}, confirmee: true } as Parameters<EcouteDeTable>[0]);
  return true;
}

export const tablePrete = (t: string): boolean => !supabase || tablesResolues.has(t);
/** Appelle `fn` dès que la table est prête — tout de suite si elle l'est déjà. */
export function quandTablePrete(t: string, fn: () => void): void {
  if (tablePrete(t)) { fn(); return; }
  const fns = attentesLecture.get(t) ?? [];
  fns.push(fn);
  attentesLecture.set(t, fns);
}

type WithId = { id: string; branchId?: string };

/* TABLES DONT UNE LIGNE NE SE SUPPRIME JAMAIS DEPUIS UN POSTE — 8 août 2026.

   `branches` est l'axe de toute la Maison : chaque cliente, chaque rendez-vous,
   chaque facture porte un `branch_id`, et l'écran filtre tout par la branche
   choisie. Perdre cette ligne ne perd aucune donnée — elle les rend toutes
   invisibles d'un coup, ce qui se vit exactement comme une perte totale.

   C'est arrivé le 8 août : la fiche de L'atelier MND a disparu de la table, et
   la branche par défaut du code s'est insérée à sa place. Les 406 rendez-vous,
   185 clientes et 58 factures étaient intacts, orphelins d'une carte d'identité.

   Le garde-fou de masse ne pouvait rien : il exige ≥ 10 lignes, et cette table
   n'en portera jamais dix. Une suppression de branche est un geste rare et grave
   — elle se fait au SQL, en connaissance de cause (voir
   `supabase/0016_supprimer_branche_studio.sql`), jamais par le diff d'un cache. */
const SANS_SUPPRESSION = new Set(['branches']);

/* ── LES TABLES PRÉCIEUSES NE PERDENT PAS DE LOT — 6 octobre 2026 ─────
   « Plusieurs RDV sont perdus pourtant ils ont bien été rentrés » (Yéman).
   La trace de la base l'a dit : le 28 septembre à 9 h 14 min 53 s, à la
   même fraction de seconde, 169 rendez-vous ont été effacés par la
   synchronisation d'un téléphone (dont des rituels HONORÉS de février et
   de juillet). Le seuil de masse (≥ 10 lignes ET ≥ 25 % de la table) les a
   laissés passer : 169 sur 1 169, c'est 14 %. Plus la table grandit, plus
   un lot doit être gros pour qu'on le voie : la règle s'affaiblissait avec
   l'histoire de la Maison.

   Un rendez-vous ou une fiche cliente s'efface À LA MAIN, un par un. Au-delà
   de `LOT_PRECIEUX` lignes dans une même poussée, ce n'est plus un geste :
   c'est un état local qui a perdu des lignes. On refuse, on se réaligne sur
   le serveur, quelle que soit la taille de la table. Un écran qui retire
   VOLONTAIREMENT un lot (une série de rituels) le déclare d'abord
   (`autoriserLaPurge`). */
const PRECIEUSES = new Set(['appointments', 'clients']);
export const LOT_PRECIEUX = 3;

/** LE JUGE DES SUPPRESSIONS D'UNE POUSSÉE — pur, éprouvé par le harnais.
    Rend la raison du refus, ou `null` si le lot peut partir. */
/* ══ LA MAIN ET LA MACHINE — 6 octobre 2026, le soir ═══════════════════
   « La suppression est volontaire, ce sont des RDV erronés » (Yéman, des 169
   du 28 septembre). Le Trône n'a aucun écran pour effacer des rendez-vous en
   lot : on les efface un par un. Effacés HORS LIGNE sur un téléphone, ils
   attendent dans la file et partent ENSEMBLE au retour du réseau — un seul
   envoi, comme un accident. La règle des trois aurait refusé ces gestes et
   fait revenir les rendez-vous.

   La différence se lit à l'HEURE de chaque geste, gardée par la file : une
   main efface une ligne à la fois, chacune à son instant ; une machine en
   efface des dizaines à la même milliseconde. On juge donc le plus gros lot
   effacé AU MÊME INSTANT, pas la taille de l'envoi. Une suppression sans
   heure connue compte avec les autres sans heure. */
export function plusGrosLotDuMemeInstant(ids: readonly string[], heureDe: (id: string) => string | undefined): number {
  const parInstant = new Map<string, number>();
  for (const id of ids) {
    const k = heureDe(id) ?? '(sans heure)';
    parInstant.set(k, (parInstant.get(k) ?? 0) + 1);
  }
  return Math.max(0, ...parInstant.values());
}

export function suppressionRefusee(
  table: string, effaces: number, taille: number, purgeVoulue: boolean,
  /** Le plus gros lot effacé au même instant ; par défaut, tout l'envoi. */
  lotDuMemeInstant: number = effaces,
): 'structurelle' | 'vide' | 'masse' | null {
  if (effaces === 0) return null;
  if (SANS_SUPPRESSION.has(table)) return 'structurelle';
  if (purgeVoulue) return null;
  if (taille > 1 && effaces >= taille) return 'vide';
  /* Le journal des mouvements se rembobine par grappes : seul « vider tout »
     lui reste interdit. */
  if (table === 'stock_mouvements') return null;
  if (effaces >= 10 && effaces * 4 >= taille) return 'masse';
  if (PRECIEUSES.has(table) && lotDuMemeInstant > LOT_PRECIEUX) return 'masse';
  return null;
}

/** LE SERVEUR PORTE-T-IL DÉJÀ CETTE LIGNE, TELLE QU'ON L'ENVERRAIT ? —
    26 novembre 2026 (audit A3). Chaque colonne de l'envoi (l'identifiant,
    la branche, le contenu, les colonnes en plus) se compare rangée à celle
    du serveur ; une colonne absente et une colonne nulle se valent. Pur,
    éprouvé par `verifie-les-ecritures-inutiles`. */
export function dejaAuServeur(envoi: Record<string, unknown>, serveur: Record<string, unknown> | undefined): boolean {
  if (!serveur) return false;
  return Object.keys(envoi).every((k) => memeContenu(envoi[k] ?? null, serveur[k] ?? null));
}

/** Lie un magasin de collection (tableau d'objets à `id`) à une table distante. */
/* ── LA PURGE DÉCLARÉE — 19 août 2026 ──────────────────────────────
   Le garde-fou des suppressions bloque tout effacement de masse : c'est lui
   qui a sauvé les prestations le 23-07 et la branche le 08-08. Mais il ne
   distinguait pas l'ACCIDENT du GESTE : « reconstruire les parts de
   pourboire depuis le registre » efface délibérément presque toute la table,
   et le garde-fou annulait le geste en silence — les parts revenaient du
   serveur, et l'écran semblait ne rien faire.

   Un écran qui va VOLONTAIREMENT effacer en masse le déclare ici, juste
   avant d'écrire. Le laissez-passer vaut UNE poussée : consommé aussitôt,
   utilisé ou non, il ne peut jamais couvrir l'accident de demain. Les tables
   structurelles restent intouchables — aucun laissez-passer ne les ouvre. */
/* ══ REPRENDRE SA VERSION — 4 octobre 2026 ══════════════════════════════
   Un conflit garde la version écartée ; « Reprendre ma version » la repose
   dans son magasin comme un geste NEUF, à son heure : elle gagne à son tour
   (le dernier geste), part au serveur, et la trace garde les trois. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const magasinsParTable = new Map<string, Store<any>>();
export function reprendsMaVersion(c: Conflit): boolean {
  if (c.table === 'documents') {
    const m = magasinsParTable.get(`documents:${c.id}`);
    if (!m || c.notre === null) return false;
    m.set(JSON.parse(c.notre));
  } else {
    const m = magasinsParTable.get(c.table) as Store<{ id: string }[]> | undefined;
    if (!m) return false;
    if (c.notre === null) m.set((prev) => prev.filter((x) => x.id !== c.id));
    else {
      const notre = JSON.parse(c.notre) as { id: string };
      m.set((prev) => (prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? notre : x)) : [...prev, notre]));
    }
  }
  oublieLeConflit(c.table, c.id, c.vuLe);
  return true;
}

const purgesAutorisees = new Set<string>();
export function autoriserLaPurge(table: string): void { purgesAutorisees.add(table); }

export function bindCollection<T extends WithId>(
  store: Store<T[]>,
  table: string,
  /* DES COLONNES EN PLUS DE `data` — 24 septembre 2026. Presque toutes les
     tables de la Maison rangent tout dans `data jsonb` et n'ont, à côté, que
     des colonnes fournies (`id`, `branch_id`) ou pourvues d'un défaut
     (`updated_at`). UNE seule fait exception : `demandes.genre` est `not
     null` sans défaut (migration 0108), et le Trône ne le fournissait
     jamais. Postgres forme le tuple, `genre` est NULL, et la contrainte
     saute AVANT la résolution du conflit : la table refusait donc TOUTE
     écriture du Trône, même sur une ligne existante. Marquer une demande
     « rappelée » ne se gardait pas.

     On ouvre une porte étroite plutôt que de généraliser : c'est le seul cas
     du dépôt, vérifié table par table. */
  options?: { colonnes?: (it: T) => Record<string, unknown> },
): void {
  magasinsParTable.set(table, store as Store<any>); // eslint-disable-line @typescript-eslint/no-explicit-any
  /* Les lignes actuelles, pour savoir si un conflit a été tranché depuis
     (réécrite, ou supprimée : 7 octobre 2026). */
  declareLecteurDeLigne(table, () => store.get());
  if (!supabase) return;
  /* UN ONGLET EN PAUSE NE SE BRANCHE PAS (20 novembre 2026, `onglet-actif`) :
     ni lecture, ni direct, ni envoi. L'onglet qui tient la main le fait. */
  if (ongletEnPause()) return;
  const sb = supabase;

  /* TOUTE LA TABLE, JAMAIS UNE TRANCHE — 1er octobre 2026. Supabase plafonne chaque
     réponse à mille lignes ; depuis le millième rendez-vous, un `select` nu lisait
     une tranche en la prenant pour la table (voir lecture-entiere.ts). Les quatre
     lectures de ce magasin passent par ici. */
  const litTouteLaTable = () => litToutesLesPages<{ id: string; data: unknown }>((apres, taille) => {
    const q = sb.from(table).select('id,data').order('id', { ascending: true }).limit(taille);
    return apres === null ? q : q.gt('id', apres);
  });

  let applyingRemote = false;
  let lastPushed = new Map<string, string>();
  /* AUCUNE POUSSÉE AVANT D'AVOIR LU. Tant que le poste n'a pas vu le serveur,
     `lastPushed` est vide : tout lui paraît nouveau, et le moindre changement
     local déclenche une poussée massive que les garde-fous bloquent. On attend
     donc la première lecture réussie — le serveur fait foi, y compris sur
     l'ordre des choses. */
  let lu = false;
  /* LE ROUGE VIENT D'UNE LECTURE — 11 novembre 2026. Une première lecture
     ratée (jeton expiré au réveil, réseau) rougissait la table, et aucune
     relecture réussie ne l'effaçait : seule une ÉCRITURE réussie disait
     « ok ». Une table rarement écrite restait rouge à vie. Ce drapeau dit
     que le rouge est celui d'une lecture : la prochaine lecture réussie
     l'efface, si aucun geste n'attend. */
  let rougeDeLecture = false;
  ecouteLeJeton();

  const snapshot =(items: readonly T[]): Map<string, string> => {
    const m = new Map<string, string>();
    for (const it of items) m.set(it.id, JSON.stringify(it));
    return m;
  };

  /* ══ LA FILE D'ATTENTE DURABLE — 4 octobre 2026 (shared/file-d-attente) ══
     Elle remplace « les écritures du froid », qui ne valaient que pour la
     SÉANCE : un geste fait sans réseau puis l'application fermée était effacé
     par le serveur à la réouverture. Chaque geste local s'inscrit désormais
     avec son heure, se garde sur l'appareil, et n'en sort que reçu par le
     serveur. Au retour, il est rejoué sur l'état du serveur, et quand la même
     ligne a bougé ailleurs, le geste le plus récent l'emporte (`arbitre`).

     Le repère `vu*` est le dernier état LOCAL observé : un geste est ce qui
     en diffère. On ne resérialise que les lignes dont l'objet a changé. */
  const attente = lisLaFile(table);
  let vuRefs = new Map<string, T>();
  let vuJson = new Map<string, string>();
  const observe = (items: readonly T[]): Map<string, string> => {
    const refs = new Map<string, T>();
    const js = new Map<string, string>();
    for (const it of items) {
      refs.set(it.id, it);
      js.set(it.id, vuRefs.get(it.id) === it ? (vuJson.get(it.id) ?? JSON.stringify(it)) : JSON.stringify(it));
    }
    vuRefs = refs;
    vuJson = js;
    return js;
  };
  observe(store.get());
  /* ══ UNE RELECTURE PARTIE AVANT UNE POUSSÉE — 10 octobre 2026 (revue de
     code). La lecture partait, la poussée validait le geste et vidait la
     file, puis la lecture revenait avec la ligne d'AVANT : l'écran
     reculait, l'écho correctif était écarté comme le nôtre, et le geste
     suivant repartait de l'ancien contenu. LA RÈGLE : une lecture ne
     s'applique que si rien n'a bougé pendant qu'elle volait. Le compteur
     avance à chaque geste inscrit et à chaque poussée reçue ; une lecture
     dépassée est jetée, et se refait après la poussée. */
  let generation = 0;
  let pousseesEnVol = 0;
  let relectureDue = false;
  /* LES LIGNES CONFIRMÉES PAR LE SERVEUR — 17 novembre 2026 (revue de la
     salle). `appliqueCommeLeDirect` en apporte une à chaque geste de la salle
     d'attente ; elle avance `generation` comme un geste, et aussi ce compte
     à part, que regardent les chemins où un geste LOCAL est déjà rejoué
     (la première lecture, la fusion avec la file) : une lecture partie avant
     une ligne confirmée ne s'y applique pas sans être refaite. La relecture
     qui suit se remet tant que les confirmations se suivent : « Effacer les
     48 » ne relit pas la table entière à chaque réponse. */
  let confirmations = 0;
  let derniereConfirmation = 0;
  let relectureRemise: ReturnType<typeof setTimeout> | undefined;
  const inscris = (gestes: ReadonlyMap<string, Entree>): void => {
    if (gestes.size === 0) return;
    generation += 1;
    for (const [id, e] of gestes) attente.set(id, e);
    ecrisLaFile(table, attente);
  };
  const sortDeLaFile = (ids: readonly string[]): void => {
    if (ids.length === 0) return;
    let bouge = false;
    for (const id of ids) bouge = attente.delete(id) || bouge;
    if (bouge) ecrisLaFile(table, attente);
  };
  /* L'heure de la dernière écriture du serveur, pour les seules lignes en
     attente. `null` si elle ne se lit pas : le téléphone fait foi alors. */
  const litLesHeures = async (ids: readonly string[]): Promise<Map<string, string> | null> => {
    const m = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await sb.from(table).select('id,updated_at').in('id', ids.slice(i, i + 200));
      if (error) return null;
      for (const r of (data ?? []) as { id: string; updated_at?: string }[]) if (r.updated_at) m.set(r.id, r.updated_at);
    }
    return m;
  };
  /* Rejoue la file sur un état du serveur. Un geste posé PENDANT la lecture
     des heures (une frappe, une vente) se repose par-dessus, sans arbitrage :
     il ne peut pas être plus ancien que ce qu'on vient de lire. */
  /* UNE SEULE FUSION À LA FOIS : à l'ouverture, la première lecture et la
     relecture du canal arrivent ensemble ; deux arbitrages parallèles sur la
     même file notaient deux fois le même conflit. */
  let fusionEnCours: Promise<unknown> | null = null;
  const fusionne = async (serverItems: T[]): Promise<{ items: T[]; aPousser: boolean }> => {
    while (fusionEnCours) await fusionEnCours;
    const tour = fusionneSeule(serverItems);
    fusionEnCours = tour;
    try { return await tour; } finally { if (fusionEnCours === tour) fusionEnCours = null; }
  };
  const fusionneSeule = async (serverItems: T[]): Promise<{ items: T[]; aPousser: boolean }> => {
    if (attente.size === 0) return { items: serverItems, aPousser: false };
    const debut = new Date().toISOString();
    const instantane = new Map(attente);
    const quand = await litLesHeures([...instantane.keys()]);
    const a = arbitre(serverItems, quand, instantane, contenuCanonique, table);
    if (a.conflits.length) {
      const vuLe = new Date().toISOString();
      noteLesConflits(a.conflits.map((c) => ({ ...c, table, vuLe, magasin: store.key })));
      console.warn(`[mnd-sync] ${table} : ${a.conflits.length} geste(s) plus ancien(s) qu'une écriture d'ailleurs, gardé(s) en conflit.`);
    }
    /* LES GESTES FUSIONNÉS (20 novembre 2026) portent désormais la ligne
       fusionnée sur sa nouvelle base : sans quoi, une fois envoyés, ils ne se
       reconnaîtraient pas (`recus`) et resteraient « en attente ». Un geste
       posé pendant la lecture garde le sien. */
    let reecrite = false;
    for (const [id, e] of a.reecrites) {
      if (instantane.get(id) !== attente.get(id)) continue;
      attente.set(id, e);
      reecrite = true;
    }
    if (reecrite) ecrisLaFile(table, attente);
    sortDeLaFile(a.finis.filter((id) => instantane.get(id) === attente.get(id)));
    let items = a.items;
    let aPousser = a.aPousser.length > 0;
    const tardifs = [...attente].filter(([, e]) => e.at >= debut);
    if (tardifs.length) {
      const parId = new Map(items.map((it) => [it.id, it]));
      for (const [id, e] of tardifs) {
        if (e.op === 'del') parId.delete(id);
        else if (e.j) parId.set(id, JSON.parse(e.j) as T);
      }
      items = [...parId.values()];
      aPousser = true;
    }
    return { items, aPousser };
  };
  /* UN REFUS DE DROIT NE GUÉRIT PAS EN ATTENDANT : le geste sort de la file
     (sinon il compterait « en attente » pour toujours et reviendrait à chaque
     ouverture). Il reste dans le diff de la séance, au cas où les droits
     s'ouvrent (session rafraîchie) ; seule la panne de RÉSEAU le garde au-delà. */
  const refuseeAuxDroits = (ids: readonly string[]): void => {
    if (ids.length === 0) return;
    console.warn(`[mnd-sync] ${table} : ${ids.length} geste(s) refusé(s) par les droits, retiré(s) de la file d'attente.`);
    sortDeLaFile(ids);
  };
  /* CE QUE LA BASE A GARDÉ, d'une suppression qui n'a pas fait d'erreur
     (1er décembre 2026, A4) : les lignes demandées que la base n'a pas
     rendues effacées, et qu'elle porte encore. Celles qu'elle ne porte plus
     (effacées ailleurs) ne reviennent pas. Une relecture ratée ne dit rien :
     rien ne revient, comme avant ce jour. */
  const lignesGardees = async (demandees: readonly string[], rendues: unknown): Promise<Map<string, T>> => {
    const parties = new Set((Array.isArray(rendues) ? rendues : []).map((r) => String((r as { id?: unknown }).id)));
    const restees = demandees.filter((id) => !parties.has(id));
    const gardees = new Map<string, T>();
    if (restees.length === 0) return gardees;
    /* La relecture par identifiant de la maison (`litLesLignes`, par 200). */
    const lues = await litLesLignes(restees, 'id,data');
    if (!(lues instanceof Map)) return gardees;
    for (const [id, r] of lues) gardees.set(id, r.data as T);
    return gardees;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* LE REGISTRE DE NOS PROPRES ÉCHOS — 18 août 2026, le champ « ce que la
     maison observe d'elle » qui refusait de finir une phrase.

     Supabase renvoie à l'émetteur ce qu'il vient d'écrire. L'ancien garde ne
     sautait cet écho que s'il était IDENTIQUE au local — or pendant une
     saisie, le local a déjà une frappe d'avance : l'écho de la poussée
     précédente passait le garde et REMBOBINAIT le champ au milieu du mot.

     On note donc CE QU'ON POUSSE, ligne par ligne, et l'on saute tout
     événement qui rend exactement une de nos poussées récentes — c'est notre
     écho, pas une nouvelle. Le vrai changement d'un autre poste ne correspond
     jamais à ce registre et passe toujours. Vingt secondes de mémoire : un
     écho met moins d'une, et un registre sans fin garderait de vieux états
     qu'un autre poste pourrait légitimement réécrire à l'identique. */
  const ECHO_MEMOIRE_MS = 20_000;
  const echosAttendus = new Map<string, { j: string; at: number }[]>();
  const noteLesPoussees = (rows: { id: string; data: T }[]) => {
    const now = Date.now();
    for (const r of rows) {
      const liste = (echosAttendus.get(r.id) ?? []).filter((e) => now - e.at < ECHO_MEMOIRE_MS);
      /* LE CONTENU RANGÉ (2 octobre 2026) : la base rend nos lignes avec leurs
         champs dans un autre ordre, et un écho comparé par son texte brut
         n'était plus reconnu pour le nôtre. */
      liste.push({ j: contenuCanonique(r.data), at: now });
      echosAttendus.set(r.id, liste);
    }
  };
  const estNotreEcho = (id: string, j: string): boolean => {
    const now = Date.now();
    const liste = (echosAttendus.get(id) ?? []).filter((e) => now - e.at < ECHO_MEMOIRE_MS);
    echosAttendus.set(id, liste);
    return liste.some((e) => e.j === j);
  };

  const rowOf = (it: T) => ({ id: it.id, branch_id: it.branchId ?? null, data: it, ...(options?.colonnes?.(it) ?? {}) });

  /* Les lignes du serveur, pour les seules lignes qui partent (20 novembre
     2026), ou l'erreur qui a empêché de les lire. Elles se lisent avec les
     colonnes que l'envoi écrirait (26 novembre 2026, audit A3) : une ligne
     que le serveur porte déjà, à l'identique, ne repart pas. */
  const litLesLignes = async (ids: readonly string[], colonnes: string): Promise<Map<string, Record<string, unknown>> | { erreur: string }> => {
    const m = new Map<string, Record<string, unknown>>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await sb.from(table).select(colonnes).in('id', ids.slice(i, i + 200));
      if (error) return { erreur: error.message };
      for (const r of (data ?? []) as unknown as Record<string, unknown>[]) m.set(String(r.id), r);
    }
    return m;
  };

  const pushDiff = async (prev: Map<string, string>, next: Map<string, string>, items: readonly T[], fusions?: Map<string, T>) => {
    /* Le premier refus rencontré porte l'explication qui remontera à la
       pastille — un échec sans son message renvoie le comptoir à la console. */
    let refus: string | undefined;
    /* ══ LE CONTENU, PAS LE TEXTE — 26 novembre 2026 (audit A3) ══════════
       Une ligne ne part que si son CONTENU a changé : reconstruite avec ses
       champs dans un autre ordre, elle ne change rien (`memeTexte`). Les 317
       fiches clientes avaient reçu 203 487 mises à jour, et chaque écriture
       identique rafraîchissait l'heure de la ligne au serveur : un vrai geste
       d'un autre poste pouvait alors perdre l'arbitrage. */
    const upserts = items.filter((it) => !memeTexte(prev.get(it.id), next.get(it.id))).map(rowOf);
    /* Les lignes réellement envoyées, et les suppressions réellement
       passées : le journal ne parle que d'elles. */
    const envoyees = new Set<string>();
    let effacees = false;
    const deletes: string[] = [];
    for (const id of prev.keys()) if (!next.has(id)) deletes.push(id);
    /* Le laissez-passer de purge se consomme ICI, qu'il serve ou non : une
       poussée l'épuise, il ne peut pas rester traîner pour couvrir un
       accident futur. */
    const purgeVoulue = purgesAutorisees.delete(table);

    /* Une table hors de portée ne se retente pas : on épargne au serveur des
       refus certains, et au comptoir une pastille qui clignote pour rien.

       MAIS ON NE DIT PLUS « C'EST ÉCRIT » — 16 août 2026. Ce chemin rendait
       `true`, et l'appelant avançait alors son repère `lastPushed` : la ligne
       refusée sortait de TOUS les diffs suivants. Le geste était perdu sans un
       mot, et sans retour possible — c'est ainsi qu'une annulation faite sur Ma
       Couronne n'est jamais revenue au Trône. Silence sur l'ALERTE, oui ; jamais
       sur le fait. Le repère ne bouge pas, et si les droits s'ouvrent (session
       rafraîchie, rôle changé), la poussée suivante emporte le geste. */
    if (syncMark.estHorsPortee(table)) return false;
    let ok = true;
    if (upserts.length) {
      /* GARDE-FOU ÉCRASEMENT de MASSE (incident du 02-08-2026 : une fenêtre
         restée ouverte pendant un import a réécrit 175 fiches clientes par son
         cache d'avant, effaçant 158 téléphones au passage).

         Le garde-fou des suppressions ne couvrait pas ce cas : ici rien n'était
         supprimé, tout était RÉ-ÉCRIT. Le symptôme est pourtant le même — un
         état local périmé qui se croit la vérité.

         La règle : avant une poussée massive, on demande au serveur ce qu'il
         porte. S'il contient des lignes que ce poste n'a JAMAIS vues, c'est lui
         qui est en avance — on abandonne la poussée et on se réaligne sur lui.
         Une modification en masse légitime (réécriture de descriptions, import
         local) connaît toutes les lignes du serveur et passe sans obstacle. */
      const massif = upserts.length >= 10 && upserts.length * 4 >= prev.size;
      if (massif) {
        const { data: distant, error: lecture } = await litTouteLaTable();
        /* UNE RELECTURE RATÉE NE DIT RIEN — 10 octobre 2026 (revue de code).
           Une erreur se lisait « aucune ligne inconnue », et la poussée
           massive partait sans le contrôle qui la justifie. On ne touche à
           rien et l'on réessaiera : la reprise suit la panne. */
        if (lecture) { syncMark.fail(table, lecture.message); return false; }
        const inconnues = (distant ?? []).filter((r) => !next.has((r as { id: string }).id));
        if (inconnues.length) {
          console.warn(
            `[mnd-sync] ${table} : écrasement de masse BLOQUÉ (${upserts.length} lignes), le serveur porte ${inconnues.length} ligne(s) que ce poste n'a jamais vues. Rien n'a été écrit ; on se réaligne sur le serveur.`,
          );
          const items2 = (distant ?? []).map((r) => (r as { data: T }).data);
          applyingRemote = true;
          store.set(items2);
          applyingRemote = false;
          lastPushed = snapshot(items2);
          /* Le garde-fou a jugé l'état local suspect : sa file part avec lui,
             sinon elle reviendrait au prochain retour (4 octobre 2026). */
          sortDeLaFile([...attente.keys()]);
          /* LE GARDE-FOU A FAIT SON TRAVAIL : la poussée périmée est abandonnée
             et le poste porte maintenant EXACTEMENT ce que porte le serveur.
             Il n'y a donc plus rien en attente — annoncer « en échec » serait
             faux, et ce faux a coûté cher : la pastille restait rouge jusqu'au
             prochain rechargement, et l'on finissait par ne plus la croire.
             On dit ce qui s'est passé dans le journal, et on repart au vert. */
          syncMark.ok(table);
          return;
        }
      }
      /* ══ CE QUE NOUS AVONS CHANGÉ, SUR CE QUE LE SERVEUR PORTE — 20 novembre
         2026, « le problème des deux postes ». Une ligne que le serveur
         connaît ne part plus ENTIÈRE : on relit la sienne, et l'on n'y pose
         que les champs que ce poste a changés depuis la dernière version
         qu'il en connaissait (`prev`). Un poste resté sur une copie d'avant
         — direct tombé, onglet endormi — n'efface donc plus ce qu'un autre a
         écrit sur les autres champs. La ligne neuve part telle quelle. Une
         relecture ratée laisse partir la ligne comme avant : jamais pire
         qu'hier, et l'écriture ne reste pas bloquée. */
      let envois: { id: string; [k: string]: unknown }[] = upserts;
      /* ══ CE QUE LE SERVEUR PORTE DÉJÀ NE REPART PAS — 26 novembre 2026
         (audit A3). La relecture d'avant l'envoi renvoyait la ligne même
         quand le serveur la portait déjà telle quelle (l'autre poste avait
         fait le même geste, ou notre envoi d'avant était arrivé sans qu'on
         le sache). Les 2, 7 et 19 novembre, toute la table des rendez-vous
         est repartie d'un coup (1 301 lignes, « posées » faute de repère),
         identiques à celles du serveur. On relit donc aussi, quand l'envoi
         est massif, les lignes que ce poste croit neuves ; une ligne que le
         serveur porte à l'identique (contenu, branche, colonnes en plus)
         sort de l'envoi. Une relecture ratée laisse tout partir, comme
         avant : jamais pire qu'hier. */
      const aRelire = (massif ? upserts : upserts.filter((u) => prev.has(u.id))).map((u) => u.id);
      if (aRelire.length) {
        const distants = await litLesLignes(aRelire, Object.keys(upserts[0]).join(','));
        if (distants instanceof Map) {
          envois = [];
          for (const u of upserts) {
            const base = prev.get(u.id);
            const leur = distants.get(u.id);
            if (leur === undefined) { envois.push(u); continue; }
            if (base === undefined) {
              if (!dejaAuServeur(u, leur)) envois.push(u);
              continue;
            }
            /* La table nommée : les versements d'une facture se réunissent
               par identifiant (2 décembre 2026, `fusion-des-champs`). */
            const f = fusionneLesChamps(JSON.parse(base) as unknown, u.data, leur.data, false, table);
            const telleQuelle = memeContenu(f.ligne, u.data);
            /* La fusion apporte les champs de l'autre poste : l'écran les
               absorbe, que la ligne parte ou non. */
            if (!telleQuelle) fusions?.set(u.id, f.ligne);
            const envoi = telleQuelle ? u : rowOf(f.ligne);
            if (!dejaAuServeur(envoi, leur)) envois.push(envoi);
          }
        } else if (!seRattrape(distants.erreur)) {
          /* Sans réseau, l'envoi échouera de lui-même : rien à dire de plus. */
          console.warn(`[mnd-sync] ${table} : la relecture avant l'envoi a échoué (${distants.erreur}), les lignes partent entières.`);
        }
      }
      /* AVANT l'envoi : l'écho peut revenir pendant que la requête vole. */
      noteLesPoussees(envois as { id: string; data: T }[]);
      /* PAR TRANCHES DE 400 — 4 octobre 2026, la bascule des caisses réécrit
         d'un geste toutes les pièces d'avant octobre. Un seul envoi de quelques
         milliers de lignes risquait le plafond de la requête ; une tranche
         refusée n'arrête pas les autres, et l'échec se dit comme avant. */
      for (let i = 0; i < envois.length; i += TRANCHE_D_ENVOI) {
        const tranche = envois.slice(i, i + TRANCHE_D_ENVOI);
        const { error } = await sb.from(table).upsert(tranche);
        /* Refus de droit : on cesse d'insister, mais on ne prétend PAS avoir
           écrit (voir plus haut) — le repère doit rester en arrière. */
        if (error && estRefusDeDroit(error.message)) {
          if (await refusSansSession()) return false;
          syncMark.horsPortee(table); refuseeAuxDroits(tranche.map((u) => u.id)); return false;
        }
        if (error) { ok = false; refus ??= error.message; console.warn(`[mnd-sync] ${table} upsert:`, error.message); }
        else for (const u of tranche) envoyees.add(u.id);
      }
    }
    if (deletes.length) {
      /* GARDE-FOU des suppressions (incident du 23-07 : 28 prestations effacées
         du serveur d'un geste local ; incident du 08-08 : la fiche de la seule
         branche, emportée par un cache neuf). Un diff qui efface est presque
         toujours un état local corrompu ou vidé — cache purgé, hydratation
         ratée. On REFUSE de le propager, on le dit en console, et on va
         rechercher la vérité au serveur.

         Trois refus, et non plus un seul :

         ① les tables structurelles (voir `SANS_SUPPRESSION`) ne perdent jamais
            une ligne par un diff — quelle que soit leur taille ;
         ② un diff qui VIDE une table entière n'est jamais légitime : les
            suppressions vraies se font une à une à l'écran, et personne n'efface
            sa dernière branche, sa dernière caisse ou son dernier persona en
            passant. C'est la signature d'un cache purgé ou d'une hydratation
            ratée — celle du 8 août, où une table d'UNE ligne a été vidée sans
            que le seuil des dix ne bronche ;
         ③ le seuil de masse d'origine (≥ 10 lignes ET ≥ 25 % de la table).

         Ce qui reste permis : retirer un persona parmi six, une caisse parmi
         trois — un geste délibéré, qui laisse la table debout. */
      const refusDuLot = suppressionRefusee(table, deletes.length, prev.size, purgeVoulue,
        plusGrosLotDuMemeInstant(deletes, (id) => { const e = attente.get(id); return e?.op === 'del' ? e.at : undefined; }));
      /* UNE SEULE LIGNE N'EST JAMAIS UN VIDAGE — 22 août 2026.
         « À chaque fois que je retire une enveloppe, elle revient. »

         Ce garde-fou existe contre un cache périmé qui effacerait une table
         entière. Mais avec `>= prev.size`, il frappait aussi le cas le plus
         banal qui soit : retirer LA dernière ligne. Une table à une enveloppe,
         une caisse, une catégorie, un persona devenait inexpugnable — la
         suppression était bloquée, le poste se réalignait sur le serveur, et
         la ligne réapparaissait sans un mot d'explication.

         Un clic sur « Supprimer » n'est pas un accident de synchronisation. Le
         seuil part donc de DEUX : au-delà, le doute reste entier ; à un, le
         geste est délibéré, et son coût — une ligne — est sans commune mesure
         avec celui de ne plus jamais pouvoir supprimer. */

      /* LE JOURNAL DES MOUVEMENTS SE REMBOBINE PAR RÉFÉRENCE : annuler une
         fabrication à douze ingrédients ou la suppression d'une facture retire
         d'un bloc une grappe de lignes — un geste LÉGITIME qui, dans un journal
         encore jeune, ressemble au seuil de masse. Pour cette table, seul
         « vider tout » reste interdit : le rembobinage laisse toujours le
         journal debout. */

      /* Le laissez-passer (consommé en tête de poussée) lève « vider tout »
         et « en masse » — jamais la protection des tables structurelles. */
      if (refusDuLot) {
        const motif = refusDuLot === 'structurelle'
          ? 'table structurelle, une suppression ne peut venir que du SQL'
          : refusDuLot === 'vide'
            ? 'ce diff VIDERAIT la table'
            : 'état local suspect';
        console.warn(`[mnd-sync] ${table} : suppression BLOQUÉE (${deletes.length}/${prev.size} lignes), ${motif}. Rien n'a été effacé du serveur.`);
        /* ON NE SE CONTENTE PLUS DE REFUSER. Un état local jugé suspect le
           reste tant qu'on ne le remplace pas : la poussée suivante
           représentait la même demande d'effacement, indéfiniment, et la
           pastille restait rouge jusqu'au rechargement manuel.
           On va donc rechercher la vérité au serveur et on s'aligne dessus.
           Le poste redevient sain sans qu'on ait à lui demander quoi que ce
           soit, et rien n'a été détruit. */
        /* ── 10 OCTOBRE 2026 (revue de code), TROIS CORRECTIONS ──
           ① UNE RELECTURE RATÉE (hors ligne) vidait le magasin et jetait
             toute la file : un rendez-vous posé hors ligne était perdu. On
             ne touche plus à rien, la reprise relira.
           ② SEULES LES SUPPRESSIONS REFUSÉES sortent de la file : les autres
             gestes (une ligne posée hors ligne) se rejouent sur l'état du
             serveur, par l'arbitre, comme à la première lecture.
           ③ ON REND FAUX : l'appelant remplaçait sinon le repère par l'état
             local refusé, et le geste suivant repoussait des lignes pour
             rien. Le repère est ici celui du serveur. */
        const { data: distant, error: lecture } = await litTouteLaTable();
        if (lecture) { syncMark.fail(table, lecture.message); return false; }
        const items2 = (distant ?? []).map((r) => (r as { data: T }).data);
        sortDeLaFile(deletes.filter((id) => attente.get(id)?.op === 'del'));
        const { items: rejoues, aPousser } = await fusionne(items2);
        applyingRemote = true;
        store.set(rejoues);
        applyingRemote = false;
        lastPushed = snapshot(items2);
        syncMark.ok(table);
        if (aPousser) planifiePoussee();
        return false;
      } else {
        /* SANS SESSION, UNE SUPPRESSION NE PART PAS (10 octobre 2026, revue
           de code, reprise) : la RLS ne la refuse pas, elle la rend MUETTE,
           zéro ligne effacée et aucune erreur. Le geste se croyait arrivé,
           sortait de la file, et la ligne revenait du serveur après la
           reconnexion. Il attend la session, son laissez-passer gardé. */
        if (await refusSansSession()) { if (purgeVoulue) purgesAutorisees.add(table); return false; }
        /* La base rend ce qu'elle a vraiment effacé (`select`) : voir plus bas. */
        const { data: rendues, error } = await sb.from(table).delete().in('id', deletes).select('id');
        if (error && estRefusDeDroit(error.message)) {
          if (await refusSansSession()) return false;
          syncMark.horsPortee(table); refuseeAuxDroits(deletes); return false;
        }
        /* LE LAISSEZ-PASSER SURVIT À UNE COUPURE — 10 octobre 2026 (revue de
           code). Consommé par l'essai raté, il manquait à la reprise : la
           série retirée volontairement était jugée « en masse », et
           revenait du serveur. Une panne passagère n'a rien effacé : la
           reprise a droit au même laissez-passer, et à lui seul. */
        if (error && purgeVoulue && seRattrape(error.message)) purgesAutorisees.add(table);
        if (error) { ok = false; refus ??= error.message; console.warn(`[mnd-sync] ${table} delete:`, error.message); }
        /* ══ CE QUE LA BASE GARDE REVIENT, ET SE DIT — 1er décembre 2026
           (audit du Trône, A4). La RLS refuse une suppression EN SILENCE :
           zéro ligne, aucune erreur. Le geste se croyait arrivé, la ligne
           disparaissait de l'écran et revenait sans un mot au rechargement
           (ou pire, le poste la croyait partie). Depuis 0264, la direction
           seule efface les clientes, l'argent et l'agenda : on demande donc à
           la base ce qu'elle a gardé, on remet ces lignes à leur place, telles
           qu'elle les porte, et le poste le dit. Elles sortent de la file
           (un refus de droit ne guérit pas en attendant), du journal des
           gestes (une suppression refusée n'est pas « effacée » : seules les
           suppressions acceptées s'y disent, `effacees`), et le repère les
           reprend (`next`, que `pousse` adopte) : elles ne repartent pas en
           « posées ». */
        if (!error) {
          const gardees = await lignesGardees(deletes, rendues);
          if (gardees.size > 0) {
            const ids = [...gardees.keys()];
            refuseeAuxDroits(ids);
            for (const [id, d] of gardees) next.set(id, JSON.stringify(d));
            for (let i = deletes.length - 1; i >= 0; i -= 1) if (gardees.has(deletes[i])) deletes.splice(i, 1);
            applyingRemote = true;
            store.set([...store.get().filter((it) => !gardees.has(it.id)), ...gardees.values()]);
            applyingRemote = false;
            annonceLEffacementGarde(table, ids);
          }
          effacees = deletes.length > 0;
        }
      }
    }
    /* ── LE JOURNAL DES GESTES — 21 août 2026 ─────────────────────
       LA GREFFE UNIQUE. Toute écriture de toute collection passe ici : c'est
       le seul endroit où l'on sait, sans qu'aucun écran ait à le déclarer, ce
       qui vient d'être POSÉ (absent d'avant), MODIFIÉ (présent des deux
       côtés) ou EFFACÉ. Instrumenter les vingt-huit écrans aurait laissé des
       trous, et un journal troué ment plus qu'il n'informe.

       TROIS PRÉCAUTIONS, dans cet ordre d'importance :
       ① elle ne s'exécute qu'après une écriture RÉUSSIE — les chemins bloqués
         par les garde-fous sont sortis plus haut, rien n'y est journalisé ;
       ② elle n'attend rien (`void`) et avale ses propres erreurs : une trace
         manquée ne doit jamais faire échouer la vente qu'elle observe ;
       ③ elle ne connaît QUE les tables de la carte — la mécanique interne
         (files d'attente, sessions, échos) ne dit rien de personne.

       Les échos du serveur n'y passent pas : ils avancent `lastPushed` sans
       créer de diff, donc `upserts` et `deletes` sont vides pour eux.

       CE QUI EST ÉCRIT SE DIT, MÊME QUAND LA SUITE ÉCHOUE — 1er décembre 2026
       (relecture de l'audit A3). Une tranche refusée faisait taire tout le
       journal, y compris les tranches déjà écrites avant elle : leurs gestes
       ne repartent pas (le serveur les porte, la relecture suivante les
       écarte), et ne se seraient jamais dits. On parle donc de ce qui a
       réellement passé : les lignes des tranches réussies, les suppressions
       acceptées. */
    if (tableSuivie(table) && (envoyees.size > 0 || effacees)) {
      try {
        const qui = identiteCourante();
        const carte = CARTE_DES_TABLES[table];
        const instant = new Date().toISOString();
        const gestes: Geste[] = [];
        const ligne = (
          verbe: GesteVerbe, id: string, data: Record<string, unknown>, champs?: ChampChange[],
        ) => gestes.push({
          id: `g-${id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          branchId: (data.branchId as string) ?? undefined,
          quand: instant,
          parMail: qui.mail,
          /* Le nom est FIGÉ ici : un compte renommé demain ne réécrit pas un
             geste d'hier. Même règle que la provenance des dépenses. */
          parNom: qui.nom,
          porte: qui.porte,
          verbe,
          table,
          ecran: carte.ecran,
          pieceId: id,
          piece: carte.nomme(data),
          ...(champs && champs.length ? { champs } : {}),
        });

        /* ══ LE JOURNAL SE TAIT QUAND RIEN NE CHANGE — 26 novembre 2026
           (audit A3). Il inscrivait « modifié » pour chaque ligne du diff,
           même sans aucun champ changé : 181 850 lignes muettes, 71 Mo des
           128 Mo du journal, dont 164 890 de la tempête de fin septembre. Il
           ne parle plus que des lignes VRAIMENT envoyées, et une
           modification sans champ nommé ne s'y inscrit plus (sur les pièces
           qu'elle suit, la trace de la base, 0092, garde chaque écriture
           réelle, champ par champ). */
        for (const u of upserts) {
          if (!envoyees.has(u.id)) continue;
          const avantJson = prev.get(u.id);
          const apres = u.data as unknown as Record<string, unknown>;
          if (avantJson === undefined) { ligne('pose', u.id, apres); continue; }
          const avant = JSON.parse(avantJson) as Record<string, unknown>;
          const champs = champsChanges(avant, apres);
          if (champs.length === 0) continue;
          ligne('modifie', u.id, apres, champs);
        }
        for (const id of effacees ? deletes : []) {
          const avantJson = prev.get(id);
          if (!avantJson) continue;
          ligne('efface', id, JSON.parse(avantJson) as Record<string, unknown>);
        }
        void inscrisLesGestes(gestes);
      } catch {
        /* Silence volontaire — voir ② ci-dessus. */
      }
    }

    if (ok) syncMark.ok(table); else syncMark.fail(table, refus);
    return ok;
  };

  /* La poussée locale, coalescée — un seul chemin, que l'écriture vienne d'un
     écran ou du rejeu de la fenêtre froide. */
  const planifiePoussee = (): void => {
    syncMark.dirty(table);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      /* `timer` DOIT etre libere ici. Il n'etait jusqu'ici que `clearTimeout`e,
         jamais remis a undefined : le garde `if (timer) return` de refetch()
         restait donc vrai a vie des la premiere ecriture locale de la session,
         et TOUS les rattrapages — focus, retour d'onglet, changement de session —
         sortaient sans rien faire. Le filet de fraicheur n'existait plus. */
      timer = undefined;
      lanceLaPoussee();
    }, PUSH_DEBOUNCE_MS);
  };
  /* ══ UN ENVOI À LA FOIS, PAR TABLE — 18 octobre 2026 ═════════════════
     Le rituel d'Annick A., le 16 octobre, sur le téléphone de Brice : deux
     envois de la même table volaient ensemble. Sur un réseau lent, le plus
     VIEUX (le rendez-vous d'avant l'encaissement) est arrivé au serveur
     quatre secondes APRÈS le plus récent et l'a écrasé ; le poste a relu,
     le versement a disparu du Carnet, l'encaissement a été refait, et la
     facture a porté deux versements. Un envoi attend désormais le retour du
     précédent ; celui qui part ensuite porte l'état du moment, jamais une
     vieille photo. */
  let pousseeRedemandee = false;
  const lanceLaPoussee = (): void => {
    if (ongletEnPause()) return;
    if (pousseesEnVol > 0) { pousseeRedemandee = true; return; }
    const items = store.get();
    void pousse(lastPushed, snapshot(items), items);
  };
  /* On n'avance le repere qu'APRES un envoi reussi. En l'avancant avant, une
     poussee en echec (hors ligne, RLS, reseau) sortait ses lignes de tout
     diff futur : l'ecriture etait perdue sans retour possible, et le
     rechargement suivant l'effacait. */
  const pousse = async (prev: Map<string, string>, next: Map<string, string>, items: readonly T[]): Promise<void> => {
    pousseesEnVol += 1;
    try {
      const fusions = new Map<string, T>();
      if (await pushDiff(prev, next, items, fusions)) {
        /* L'envoi réussi a dit « ok » : le rouge de lecture n'est plus. */
        rougeDeLecture = false;
        /* Ce que le serveur vient de recevoir sort de la file ; un geste
           posé pendant l'envoi y reste et partira au tour suivant. La file se
           compare à ce que CE POSTE a envoyé, avant fusion. */
        sortDeLaFile(recus(attente, next, memeTexte));
        if (fusions.size === 0) {
          lastPushed = next;
        } else {
          /* LES LIGNES FUSIONNÉES (20 novembre 2026) : le serveur porte la
             fusion, le repère aussi. L'écran reçoit les champs de l'autre
             poste, sans perdre ce qu'on a tapé pendant l'envoi : ce qui a
             bougé ici depuis le départ reste, le reste vient de la fusion. */
          const repere = new Map(next);
          for (const [id, l] of fusions) repere.set(id, JSON.stringify(l));
          lastPushed = repere;
          let bouge = false;
          let fileBouge = false;
          const absorbes = store.get().map((it) => {
            const f = fusions.get(it.id);
            if (!f) return it;
            const auDepart = next.get(it.id);
            const r = fusionneLesChamps(auDepart === undefined ? it : (JSON.parse(auDepart) as unknown), it, f, false, table).ligne;
            if (memeContenu(r, it)) return it;
            bouge = true;
            /* Un geste posé pendant l'envoi porte maintenant la ligne absorbée,
               sur la base que le serveur vient de prendre. */
            const e = attente.get(it.id);
            if (e?.op === 'set') { attente.set(it.id, { ...e, j: JSON.stringify(r), b: JSON.stringify(f) }); fileBouge = true; }
            return r;
          });
          if (fileBouge) ecrisLaFile(table, attente);
          if (bouge) {
            applyingRemote = true;
            store.set(absorbes);
            applyingRemote = false;
          }
        }
        generation += 1;
      }
    } finally {
      pousseesEnVol -= 1;
      /* Ce qui a changé pendant le vol part maintenant, dans l'ordre. */
      if (pousseesEnVol === 0 && pousseeRedemandee) { pousseeRedemandee = false; lanceLaPoussee(); }
      else if (pousseesEnVol === 0 && relectureDue) { relectureDue = false; setTimeout(() => void refetch(true), 0); }
    }
  };
  /* LA REPRISE REPASSE PAR LE MÊME CHEMIN QU'UNE ÉCRITURE : le diff se
     recalcule depuis `lastPushed`, resté en arrière tant que rien n'est parti,
     et rien n'est envoyé deux fois. */
  /* ── UNE LECTURE RATÉE SE RETENTE EN RELISANT — 11 novembre 2026 ──
     La reprise d'une table JAMAIS LUE poussait : `lastPushed` vide, tout le
     cache du poste passait pour neuf, et la poussée pouvait réécrire au
     serveur la copie d'hier. Une première lecture ratée se reprend en
     relisant ; la lecture rejoue alors la file, et les gestes partent. */
  syncMark.relance(table, () => {
    if (!lu || (rougeDeLecture && attente.size === 0)) { void refetch(true); return; }
    planifiePoussee();
  });

  /* LA PREMIÈRE LECTURE NE REMPLACE PLUS — ELLE REJOUE. Le serveur fait foi
     sur tout ce que ce poste n'a pas touché dans cette session ; les gestes
     posés pendant la fenêtre froide (une vente, un rembobinage) se
     réappliquent par-dessus, puis repartent par la poussée normale.
     `lastPushed` reste l'état SERVEUR : c'est le diff qui porte les gestes. */
  /* LA FILE SE REJOUE (4 octobre 2026) : les gestes en attente — de cette
     séance ou d'une séance d'avant, faits hors ligne — passent par l'arbitre
     au lieu d'être effacés par le serveur. */
  const premiereLecture = async (serverItems: T[]): Promise<void> => {
    const { items, aPousser } = await fusionne(serverItems);
    applyingRemote = true;
    store.set(items);
    applyingRemote = false;
    lastPushed = snapshot(serverItems);
    lu = true;
    /* L'attente d'une table vide est finie (1er décembre 2026, relecture de
       l'audit A3) : sans cette remise à zéro, après la purge de
       déconnexion (`lu` repasse à faux), une table encore vide attendait
       une relecture qu'aucun minuteur ne viendrait faire, et chaque geste
       neuf restait en file jusqu'au rechargement. */
    tableVideVueLe = 0;
    marqueTableResolue(table);
    if (aPousser) planifiePoussee();
  };

  /* ══ UNE PREMIÈRE LECTURE VIDE SE RELIT AVANT DE FAIRE FOI — 26 novembre
     2026 (audit A3, « la première lecture vide ne repousse plus tout »).

     CE QUI EST DÉJÀ JUSTE, ET RESTE : depuis le 30 juillet, une table vide
     au serveur ne fait plus repousser le cache du navigateur ; le poste
     s'aligne sur le vide, et seuls les gestes NEUFS de la file (des lignes
     posées sur ce poste, jamais reçues) repartent. Aucun drapeau de « maison
     neuve » n'est donc nécessaire : rien n'amorce le serveur depuis le cache.

     CE QUI MANQUAIT : un vide d'UN INSTANT (la session pas encore reconnue
     par la base, les droits qui hésitent au réveil) se lisait comme un vide
     vrai. Le poste effaçait sa copie (écrans vides jusqu'à la relecture
     suivante), repartait d'un repère vide (toute ligne revenue ensuite
     passait pour neuve, et repartait en masse), et chaque geste en attente
     sur une ligne connue tombait en conflit « supprimée ailleurs », hors de
     la file. Désormais, quand ce poste a quelque chose à perdre (des lignes,
     ou des gestes en attente), une première lecture vide n'est pas crue tout
     de suite : rien n'est effacé ni envoyé, et l'on relit deux secondes
     plus tard. Encore vide : le serveur fait foi, comme avant. Une table
     vide sur un poste vide fait foi tout de suite ; un poste hors ligne ne
     passe pas ici (sa lecture échoue, il garde sa copie). */
  const RELECTURE_D_UNE_TABLE_VIDE_MS = 2_000;
  let tableVideVueLe = 0;
  /** Vrai quand cette lecture vide doit attendre sa relecture. */
  const attendsLaRelecture = (lignes: readonly unknown[]): boolean => {
    if (lignes.length > 0 || lu) return false;
    const enMain = store.get().length;
    if (enMain === 0 && attente.size === 0) return false;
    if (tableVideVueLe === 0) {
      tableVideVueLe = Date.now();
      console.warn(`[mnd-sync] ${table} : la première lecture rend une table VIDE, et ce poste en garde ${enMain} ligne(s) et ${attente.size} geste(s) en attente. Rien n'est effacé ni envoyé ; on relit dans deux secondes.`);
      setTimeout(() => { void relisLaTableVide(); }, RELECTURE_D_UNE_TABLE_VIDE_MS);
    }
    /* Une autre lecture pendant l'attente : la relecture prévue tranchera. */
    return true;
  };
  const relisLaTableVide = async (): Promise<void> => {
    if (lu || ongletEnPause()) return;
    /* LES GARDES DE `refetch` (1er décembre 2026, relecture de l'audit A3).
       Sans session, la file ne se rejoue pas : la connexion relira, et
       l'attente recommencera depuis le début. */
    if (attente.size > 0 && !(await sb.auth.getSession()).data.session) { tableVideVueLe = 0; return; }
    const confirmationsAuDepart = confirmations;
    const { data, error } = await litTouteLaTable();
    if (lu) return;
    if (error || !data) {
      /* La relecture échoue : la copie reste, et la prochaine lecture
         recommence l'attente depuis le début. */
      tableVideVueLe = 0;
      if (error && estRefusDeDroit(error.message)) { syncMark.horsPortee(table); marqueTableResolue(table); return; }
      rougeDeLecture = true;
      if (error) syncMark.fail(table, error.message);
      marqueTableResolue(table);
      return;
    }
    const lignes = data.map((r) => (r as { data: T }).data);
    if (lignes.length === 0) {
      console.warn(`[mnd-sync] ${table} : relue, la table est toujours VIDE au serveur. Il fait foi : la copie de ce poste (${store.get().length} ligne(s)) cède, rien n'est renvoyé ; seuls les gestes neufs de la file repartent.`);
    }
    await premiereLecture(lignes);
    lectureReussie();
    /* Une ligne confirmée pendant cette lecture : la photo d'avant vient de
       la recouvrir, on relit (même règle que `refetch`). */
    if (confirmations !== confirmationsAuDepart) relisPlusTard();
  };

  // 1. Hydratation — MAIS PAS AVANT QUE LA SESSION SOIT LÀ.
  void (async () => {
    /* SANS SESSION, « zéro ligne » NE VEUT PAS DIRE « serveur vide ».
       L'hydratation partait dès le chargement du module, avant que Supabase
       n'ait restauré la session. Les tables publiques — le catalogue, les
       branches — répondaient normalement ; celles que la RLS protège —
       clientes, rendez-vous, factures, familles — rendaient zéro ligne, et
       ce zéro était lu comme « le serveur ne porte rien, alignons-nous ».
       Le cache local était effacé.
       La session arrivait une fraction de seconde plus tard et tout se
       rechargeait, mais dans cet intervalle une poussée pouvait partir sur du
       vide : les garde-fous la bloquaient, et la pastille restait rouge.
       C'était la cause des quatre tables toujours citées ensemble.
       On attend donc la session ; l'écouteur ci-dessous hydratera dès qu'elle
       est là. */
    /* ON ATTEND LA SESSION, ON N'ABANDONNE PLUS — 21 août 2026, le MacBook de
       la Maison. Cette ligne rendait `return` quand la session n'était pas
       encore restaurée, et s'en remettait entièrement à deux secours : un
       événement d'authentification, ou un retour de focus.

       Les deux peuvent manquer. L'événement `INITIAL_SESSION` est émis UNE
       fois, très tôt : si le magasin s'abonne après lui, il ne le verra
       jamais. Et le focus ne revient que si l'on quitte la fenêtre pour y
       revenir — ce qu'on ne fait pas quand on ouvre Le Trône et qu'on regarde
       l'écran. Sur un poste où la restauration du jeton est un peu plus lente
       (Safari, démarrage à froid), la table restait donc VIDE indéfiniment,
       et rien à l'écran ne disait pourquoi : trois comptes souverains
       différents, zéro cliente, à chaque redémarrage.

       On attend désormais la session, jusqu'à vingt secondes. Passé ce délai,
       le poste est réellement déconnecté et les secours reprennent la main. */
    let session = (await sb.auth.getSession()).data.session;
    for (let essai = 0; essai < 50 && !session; essai += 1) {
      await new Promise((r) => setTimeout(r, 400));
      session = (await sb.auth.getSession()).data.session;
    }
    if (!session) return;
    const confirmationsAuDepart = confirmations;
    const { data, error } = await litTouteLaTable();
    if (error) {
      /* Une LECTURE ratee doit se voir elle aussi. La pastille restait « Synchronise »
         sur un poste qui travaillait en realite sur son seul cache local — table
         absente, RLS, reseau au demarrage. Dans les deux cas la table est
         RÉSOLUE : ce poste n'attendra pas mieux, les gestes différés partent
         sur ce qu'il a. */
      if (estRefusDeDroit(error.message)) { syncMark.horsPortee(table); marqueTableResolue(table); return; }
      console.warn(`[mnd-sync] ${table} hydrate:`, error.message);
      rougeDeLecture = true;
      syncMark.fail(table, error.message);
      marqueTableResolue(table);
      return;
    }
    if (data && data.length) {
      await premiereLecture(data.map((r) => (r as { data: T }).data));
    } else if (attendsLaRelecture([])) {
      /* Vide, et ce poste a quelque chose à perdre : relu dans deux
         secondes avant d'y croire (26 novembre 2026, voir plus haut). */
      return;
    } else {
      /* Table serveur VIDE — ET LE SERVEUR FAIT FOI. On aligne le magasin local
         sur ce vide, sans rien pousser.

         AVANT, ce chemin poussait le cache du navigateur vers le serveur : une
         table vide était lue comme « maison neuve à amorcer ». Le 30-07-2026,
         cette ligne a ressuscité 792 rendez-vous, puis 344 clientes, puis 81
         prestations — à chaque fois qu'on vidait la base, le premier onglet
         ouvert la remplissait à nouveau. Aucun effacement ne pouvait tenir, et
         la Maison ne pouvait pas décider d'avoir un catalogue vide.

         Le prix, assumé : une Maison vraiment neuve démarre sans catégories de
         départ (SERVICES_SEED et PRODUCTS_SEED étaient déjà vides — « tout naît
         de l'usage »). Et si un poste avait des lignes d'HIER que le serveur
         n'a jamais reçues, elles cèdent devant lui. C'est le sens de « le
         serveur fait foi » : une seule vérité, la même pour tous les
         appareils, qu'on peut effacer pour de bon. Seuls les gestes de la
         FILE D'ATTENTE se rejouent par-dessus (4 octobre 2026) : faits sur ce
         téléphone, notés à leur heure, jamais encore reçus. */
      await premiereLecture([]);
    }
    /* Une ligne confirmée pendant cette première lecture : elle vient d'être
       recouverte par la photo d'avant ; on relit (17 novembre 2026). */
    if (confirmations !== confirmationsAuDepart) relisPlusTard();
  })();

  /* Filet de fraîcheur : au retour de focus, on re-tire l'état distant
     (throttlé, et jamais pendant qu'une poussée locale est en attente)
     — couvre un éventuel événement Realtime manqué en arrière-plan.
     `force` ignore le throttle : utilisé au changement de session (login/logout),
     car sous RLS les données visibles dépendent de l'utilisateur connecté. */
  let lastRefetch = 0;
  const refetch = async (force = false) => {
    if (ongletEnPause()) return;
    if (timer) {
      /* Une écriture locale part bientôt : relire maintenant l'écraserait.
         Mais un refetch FORCÉ vient d'un changement de session (connexion,
         déconnexion, jeton rafraîchi) — sous RLS, ce que le poste a le droit
         de voir vient de changer. Le perdre laissait l'écran sur les données
         de l'utilisateur précédent, ou sur rien du tout. On le repose juste
         après la poussée au lieu de le jeter. */
      if (force) setTimeout(() => void refetch(true), PUSH_DEBOUNCE_MS + 300);
      return;
    }
    if (!force && Date.now() - lastRefetch < 15000) return;
    /* SANS SESSION, LA FILE NE SE REJOUE PAS — 10 octobre 2026 (revue de
       code, reprise). Le poste verrouillé hors ligne (signOut au bout de
       quinze minutes) gardait sa vente en file ; au retour du réseau, AVANT
       la reconnexion, cette relecture partait en anonyme. Sous la RLS elle
       rend zéro ligne : la vente neuve était poussée, refusée, retirée ; la
       ligne connue devenait un conflit « supprimée » dont le JSON restait
       sur le poste après la déconnexion, puis se cachait au retour de la
       ligne. Les gestes attendent donc la session, comme l'hydratation et le
       document (`bindDocument`) ; la connexion relira et rejouera. Une
       relecture SANS geste en attente reste permise : le tunnel public lit
       ainsi le catalogue, et rien ne s'y perd. */
    if (attente.size > 0 && !(await sb.auth.getSession()).data.session) return;
    lastRefetch = Date.now();
    /* Une poussée vole : la lecture se fera après elle (10 octobre 2026). */
    if (lu && pousseesEnVol > 0) { relectureDue = true; return; }
    const generationAuDepart = generation;
    const confirmationsAuDepart = confirmations;
    const { data, error } = await litTouteLaTable();
    if (error || !data) {
      /* UNE TABLE DÉJÀ ROUGE D'UNE LECTURE garde sa reprise : sans ce
         rappel, la première relecture ratée arrêtait les essais. */
      if (error && rougeDeLecture && !estRefusDeDroit(error.message)) syncMark.fail(table, error.message);
      return;
    }
    const items = data.map((r) => (r as { data: T }).data);
    /* Le refetch vaut lecture : c'est souvent LUI qui hydrate pour de bon,
       quand la session arrive apres le chargement du module — et il rejoue
       alors les gestes de la fenêtre froide comme l'hydratation. */
    if (!lu) {
      /* Vide, et ce poste a quelque chose à perdre : la relecture prévue
         tranchera (26 novembre 2026). */
      if (attendsLaRelecture(items)) return;
      await premiereLecture(items);
      lectureReussie();
      if (confirmations !== confirmationsAuDepart) relisPlusTard();
      return;
    }
    /* LA LECTURE EST DÉPASSÉE : un geste ou une poussée l'a doublée pendant
       qu'elle volait. On la jette ; elle se refait après la poussée en
       cours, ou tout de suite s'il n'y en a plus (une seule fois pour une
       rafale de lignes confirmées, 17 novembre 2026). */
    if (generation !== generationAuDepart || pousseesEnVol > 0 || timer) {
      if (pousseesEnVol > 0 || timer) relectureDue = true;
      else relisPlusTard();
      return;
    }
    /* DES GESTES ATTENDENT ENCORE (4 octobre 2026) : relire le serveur ne
       doit pas les effacer. Ce chemin les perdait au retour du réseau — le
       focus revenait avant la poussée, le serveur remplaçait tout, et le
       repère avançait par-dessus le geste. On les rejoue par l'arbitre. */
    if (attente.size > 0) {
      const { items: fusion, aPousser } = await fusionne(items);
      /* La fusion attend l'heure des lignes au serveur : une ligne confirmée
         pendant ce temps serait recouverte par la photo d'avant (17 novembre
         2026). Les gestes locaux de ce temps-là, eux, sont déjà rejoués. */
      if (confirmations !== confirmationsAuDepart) {
        if (pousseesEnVol > 0 || timer) relectureDue = true;
        else relisPlusTard();
        return;
      }
      applyingRemote = true;
      store.set(fusion);
      applyingRemote = false;
      lastPushed = snapshot(items);
      if (aPousser) planifiePoussee();
      lectureReussie();
      return;
    }
    const next = snapshot(items);
    const cur = snapshot(store.get());
    const same = next.size === cur.size && [...next].every(([k, v]) => cur.get(k) === v);
    if (same) { lectureReussie(); return; }
    applyingRemote = true;
    store.set(items);
    applyingRemote = false;
    lastPushed = next;
    lectureReussie();
  };
  /** La lecture jetée se refait : une seule fois, un quart de seconde plus
      tard, ou une demi-seconde après la dernière ligne confirmée d'une rafale
      (17 novembre 2026). */
  function relisPlusTard(): void {
    if (relectureRemise) clearTimeout(relectureRemise);
    const attendre = Math.max(PUSH_DEBOUNCE_MS, derniereConfirmation + 2 * PUSH_DEBOUNCE_MS - Date.now());
    relectureRemise = setTimeout(() => { relectureRemise = undefined; void refetch(true); }, attendre);
  }
  /* LA RELECTURE RÉUSSIE EFFACE LE ROUGE D'UNE LECTURE — 11 novembre 2026,
     voir `rougeDeLecture`. JAMAIS celui d'une écriture : un geste en file,
     une poussée en vol ou une poussée planifiée gardent la table telle
     quelle, et c'est leur propre issue qui dira « ok » ou « échec ». */
  function lectureReussie(): void {
    if (!rougeDeLecture || attente.size > 0 || pousseesEnVol > 0 || timer) return;
    rougeDeLecture = false;
    syncMark.effaceLeRouge(table);
  }
  /* RETOUR DU RESEAU : on relance une poussee. Sans cela, les ecritures faites
     hors ligne attendaient qu'on les re-modifie a la main pour repartir.
     DEPUIS LE 4 OCTOBRE, ON RELIT D'ABORD : pendant la coupure, un autre poste
     a pu écrire sur les mêmes lignes, et le dernier geste doit gagner. */
  window.addEventListener('online', () => {
    /* Jamais lu (ouvert sans réseau) : la première lecture rejoue la file.
       Lu et rien en attente : on pousse simplement ce qui reste. */
    if (lu && attente.size === 0) {
      lanceLaPoussee();
      return;
    }
    void attendsLaPorte().then(() => refetch(true));
  });
  window.addEventListener('focus', () => void refetch());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refetch();
  });
  /* Session prête / connexion / déconnexion : re-tire immédiatement — sous RLS,
     les lignes visibles dépendent de l'utilisateur, et l'hydratation initiale peut
     précéder la restauration de la session (INITIAL_SESSION). */
  /* LE CANAL SE REJOINT AVEC LA NOUVELLE IDENTITÉ — 17 août 2026.

     Ce bloc ne re-tirait que les DONNÉES. Or le canal temps réel, lui, se
     joignait au CHARGEMENT DU MODULE — donc en anonyme, la session arrivant
     toujours après (`getSession` est asynchrone). Et Postgres Changes évalue la
     RLS avec l'identité du moment où l'on REJOINT : pour un anonyme,
     `appointments`, `invoices` et `clients` ne contiennent aucune ligne
     (vérifié : 200, zéro ligne). Aucun événement n'était donc jamais livré, et
     la Maison ne voyait le travail de l'autre poste qu'en rafraîchissant.

     Seul `catalog_services`, lisible par un anonyme, arrivait en direct — ce
     qui rendait la panne invisible au diagnostic : « le temps réel marche ».
     Il marchait, sur la seule table qui n'en avait pas besoin.

     On rejoint donc à chaque changement d'IDENTITÉ. Pas au renouvellement de
     jeton : il tombe toutes les heures et ne change pas ce que la RLS accorde,
     tandis que chaque rejointure ouvre une brèche de quelques instants. */
  let rejoindreLeCanal: () => void = () => {};
  sb.auth.onAuthStateChange((event) => {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') rejoindreLeCanal();
    /* LA PORTE PASSE D'ABORD. Cent dix-huit magasins qui demandent leur
       contenu à la même seconde noient la petite lecture de la porte sur une
       connexion lente, et l'écran annonce une panne pendant que le réseau
       travaille. `attendsLaPorte` rend la main dès qu'elle a répondu, et au
       plus tard au bout de deux secondes et demie : une application sans porte
       n'attend donc presque rien. */
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
      void attendsLaPorte().then(() => refetch(true));
    }
  });

  // 2. Poussée des changements locaux (coalescée).
  store.subscribe(() => {
    /* Mis en pause pendant la séance : le changement vient de l'autre onglet,
       ce n'est pas un geste d'ici (20 novembre 2026). */
    if (ongletEnPause()) return;
    if (applyingRemote) {
      /* Écriture DISTANTE : le repère suit, pour ne pas prendre ces lignes
         pour des gestes locaux. */
      observe(store.get());
      return;
    }
    /* TOUT GESTE LOCAL S'INSCRIT DANS LA FILE, à son heure, avant même
       d'essayer de partir : c'est elle qui le garde si le réseau manque, si
       l'application se ferme, si la poussée échoue (4 octobre 2026). Avant la
       première lecture, il n'attend que d'être rejoué sur l'état du serveur. */
    const avant = vuJson;
    const cur = observe(store.get());
    /* LA PURGE DE DÉCONNEXION N'EST PAS UN GESTE — 10 octobre 2026 (revue
       de code). Elle inscrivait chaque ligne en « del », qu'une connexion
       suivante pouvait rejouer sous une vraie session (hors ligne, une table
       d'une ligne passait). On prend acte du vide, sans file ni envoi, et
       la table se relira comme au premier jour : `lu` repasse à faux. */
    if (estUnePurge(store.key)) {
      if (timer) { clearTimeout(timer); timer = undefined; }
      lu = false;
      syncMark.ok(table);
      return;
    }
    /* LA LIGNE CONNUE DU SERVEUR SE MARQUE — 10 octobre 2026 (revue de
       code). Un « set » sur une ligne que le serveur portait, et qu'il ne
       porte plus au retour, n'est pas une ligne neuve : quelqu'un l'a
       supprimée ailleurs, et l'arbitre en fait un conflit au lieu de la
       recréer. Avant la première lecture, une ligne déjà là sur le poste
       vient du serveur, sauf si la file la garde encore comme neuve. */
    const connue = (id: string): boolean => {
      const deja = attente.get(id);
      if (deja) return deja.connue === true || lastPushed.has(id);
      return lu ? lastPushed.has(id) : avant.has(id);
    };
    /* LA BASE DU GESTE (20 novembre 2026, deux postes) : la ligne du serveur
       sur laquelle il se pose. Un geste qui en suit un autre, encore en
       attente sur la même ligne, garde la base du premier : c'est depuis elle
       que les champs ont changé. Avant la première lecture, on ne la connaît
       pas, et l'on n'invente rien. */
    const baseDe = (id: string): string | undefined => {
      const deja = attente.get(id);
      if (deja) return deja.b;
      return lu ? lastPushed.get(id) : undefined;
    };
    /* UNE LIGNE RECONSTRUITE, MÊME CONTENU, N'EST PAS UN GESTE (26 novembre
       2026, audit A3) : `memeTexte`. Datée de maintenant et sans base avant
       la première lecture, elle gagnait l'arbitrage contre une vraie écriture
       d'un autre poste et la remettait en arrière. Rien ne change : rien ne
       s'inscrit, et rien ne part. */
    inscris(gestesEntre(avant, cur, new Date().toISOString(), connue, baseDe, memeTexte));
    if (!lu) return;
    planifiePoussee();
  });

  // 3. Application des changements distants (Realtime).
  const surChangement =
      (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown>; confirmee?: boolean; repereSeul?: boolean }) => {
        if (ongletEnPause()) return;
        /* UNE LIGNE QUE LE SERVEUR VIENT DE CONFIRMER (`appliqueCommeLeDirect`)
           compte comme un geste : une lecture partie avant elle est dépassée,
           jetée et refaite (17 novembre 2026, revue). Avant tout jugement :
           même déjà au magasin, elle rend dépassée la lecture en vol. Une
           réponse que le direct a devancée (`repereSeul`) ne s'applique pas,
           mais rend dépassée la lecture de la même façon : sans quoi la photo
           d'avant défaisait le direct plus récent, qui ne revient pas. */
        if (payload.confirmee) {
          generation += 1;
          confirmations += 1;
          derniereConfirmation = Date.now();
          if (relectureRemise) relisPlusTard();
          if (payload.repereSeul) return;
        }
        const items = [...store.get()];
        const at = (id: string) => items.findIndex((x) => x.id === id);
        /* ══ UNE LIGNE VENUE D'AILLEURS PENDANT QU'UN GESTE L'ATTEND ══
           4 octobre 2026. Le dernier geste gagne, en direct aussi : si notre
           geste est plus récent que l'écriture distante, il reste (et le
           repère prend la valeur du serveur, pour que la poussée l'emporte) ;
           sinon la ligne distante s'applique et notre geste devient un conflit,
           gardé. Une suppression distante ne dit pas son heure : le geste
           local tient. */
        const idTouche = (payload.eventType === 'DELETE' ? payload.old.id : payload.new.id) as string;
        const enAttente = attente.get(idTouche);
        if (enAttente) {
          /* UNE LIGNE CONNUE, SUPPRIMÉE AILLEURS — 10 octobre 2026 (revue de
             code). « Le geste local tient » la faisait renaître : la
             suppression, sans heure, perdait toujours. Celle d'une ligne que
             le serveur portait au moment du geste se date de l'instant où on
             la VOIT, donc après le geste : notre version est gardée en
             conflit (même règle que l'arbitre), et la ligne part. */
          const supprimeeAilleurs = payload.eventType === 'DELETE' && enAttente.op === 'set' && enAttente.connue === true;
          const distantAt = payload.eventType === 'DELETE'
            ? (supprimeeAilleurs ? new Date().toISOString() : undefined)
            : (payload.new.updated_at as string | undefined);
          const distant = payload.eventType === 'DELETE' ? undefined : (payload.new as { data: T }).data;
          /* NOTRE PROPRE ÉCHO, AVANT TOUT JUGEMENT — 6 octobre 2026. On tape
             « Moov Africa » : « Moov Afric » part, le « a » attend, l'écho de
             « Moov Afric » revient avec l'heure du SERVEUR, plus récente que
             celle du « a » sur l'horloge du poste. Le geste perdait, la lettre
             tombait en « conflit », la case reculait d'un caractère : onze
             conflits pour un objet de lettre. Ce qu'on a poussé soi-même
             n'est jamais une écriture d'ailleurs : la frappe en attente reste,
             et repart par-dessus. */
          const notreEcho = !!distant && estNotreEcho(idTouche, contenuCanonique(distant));
          /* ══ CHAMP PAR CHAMP — 20 novembre 2026, « le problème des deux
             postes ». La ligne d'un autre poste arrive pendant qu'un geste
             attend : on ne choisit plus une ligne ENTIÈRE. Ses champs à lui
             entrent ; les nôtres restent ; un champ touché des deux côtés va
             au plus récent, et notre valeur perdue est gardée en conflit pour
             ce champ seul. La base est celle du geste (`b`), sinon la dernière
             ligne connue du serveur. */
          const baseDuGeste = enAttente.op === 'set' && distant && !notreEcho
            && !memeContenu(distant, JSON.parse(enAttente.j ?? 'null'))
            ? (enAttente.b ?? lastPushed.get(idTouche)) : undefined;
          if (baseDuGeste !== undefined && distant) {
            const i = at(idTouche);
            const local = i >= 0 ? items[i] : (JSON.parse(enAttente.j!) as T);
            const f = fusionneLesChamps(JSON.parse(baseDuGeste) as unknown, local, distant, !leGesteLocalTient(enAttente, distantAt), table);
            const maintenant = new Date().toISOString();
            if (f.perdus.length) {
              noteLesConflits([{
                table, id: idTouche, notre: JSON.stringify(f.gardee), notreAt: enAttente.at,
                leur: JSON.stringify(f.ligne), leurAt: distantAt ?? maintenant, vuLe: maintenant, magasin: store.key,
              }]);
            }
            if (i >= 0 && !memeContenu(items[i], f.ligne)) {
              items[i] = f.ligne;
              noteUneEcritureRecue(table);
              applyingRemote = true;
              store.set(items);
              applyingRemote = false;
            }
            const lp = new Map(lastPushed);
            lp.set(idTouche, JSON.stringify(distant));
            lastPushed = lp;
            if (memeContenu(f.ligne, distant)) {
              /* Tout ce que le geste portait est déjà au serveur (ou a perdu
                 sa dispute) : il n'a plus rien à envoyer. */
              sortDeLaFile([idTouche]);
            } else {
              attente.set(idTouche, { ...enAttente, j: JSON.stringify(f.ligne), b: JSON.stringify(distant) });
              ecrisLaFile(table, attente);
              planifiePoussee();
            }
            return;
          }
          if (enAttente.op === 'set' && distant && memeContenu(distant, JSON.parse(enAttente.j ?? 'null'))) {
            /* Notre geste, revenu du serveur : il est arrivé. */
            sortDeLaFile([idTouche]);
          } else if (notreEcho || leGesteLocalTient(enAttente, distantAt)) {
            const lp = new Map(lastPushed);
            if (distant) lp.set(idTouche, JSON.stringify(distant)); else lp.delete(idTouche);
            lastPushed = lp;
            planifiePoussee();
            return;
          } else {
            noteLesConflits([{
              table, id: idTouche, notre: enAttente.op === 'set' ? (enAttente.j ?? null) : null, notreAt: enAttente.at,
              leur: JSON.stringify(distant ?? null), leurAt: distantAt ?? new Date().toISOString(), vuLe: new Date().toISOString(),
              magasin: store.key,
            }]);
            sortDeLaFile([idTouche]);
          }
        }
        if (payload.eventType === 'DELETE') {
          const id = payload.old.id as string;
          const i = at(id);
          if (i >= 0) items.splice(i, 1);
        } else {
          const row = payload.new as { id: string; data: T };
          const i = at(row.id);
          const j = contenuCanonique(row.data);
          /* NOTRE PROPRE ÉCHO, RECONNU AU REGISTRE — 18 août 2026. L'ancien
             garde (« identique au local ? ») laissait passer l'écho d'une
             poussée VIEILLE D'UNE FRAPPE : le local avait avancé, l'écho ne
             lui était plus identique, et il rembobinait la phrase en cours —
             « la case ne permet pas d'écrire jusqu'au bout » (Yéman, le champ
             d'observation de la fiche cliente). Ce qu'on a poussé soi-même ne
             revient jamais s'appliquer ; le changement d'un AUTRE poste ne
             figure pas au registre et passe toujours. */
          if (estNotreEcho(row.id, j)) return;
          /* CE QUI N'APPREND RIEN NE S'APPLIQUE PAS. Une ligne qui porte le même
             contenu que la nôtre, champs rangés autrement, n'est pas une
             nouvelle : l'appliquer réécrivait la table et redessinait l'écran
             pour rien, 289 fois par minute le 2 octobre. */
          if (i >= 0 && memeContenu(items[i], row.data)) return;
          if (i >= 0) items[i] = row.data;
          else items.push(row.data);
        }
        /* Comptée pour « Cet appareil » : un poste qui en reçoit des dizaines
           par minute rame, et il fallait pouvoir le lire sur place. */
        noteUneEcritureRecue(table);
        applyingRemote = true;
        store.set(items);
        applyingRemote = false;
        /* LE REPÈRE NE BOUGE QUE SUR LA LIGNE REÇUE (4 octobre 2026). Il se
           reprenait sur TOUTE la table : un geste local pas encore parti — une
           frappe dans le quart de seconde, une vente hors ligne — passait pour
           envoyé, et ne partait jamais. */
        const lp = new Map(lastPushed);
        if (payload.eventType === 'DELETE') lp.delete(idTouche);
        else lp.set(idTouche, JSON.stringify((payload.new as { data: T }).data));
        lastPushed = lp;
      };

  /* ══ LE DIRECT SE SURVEILLE ET SE RELÈVE — 14 septembre 2026 ═════════
     « Les messages arrivent avec du retard » (Yéman), sur les Conversations.

     L'ABONNEMENT PARTAIT SANS JAMAIS LIRE SON VERDICT. `subscribe()` rend le
     statut à qui le demande ; personne ne le demandait. Un canal refusé
     (droits, quota) ou tombé (réseau, veille de l'appareil) restait mort
     jusqu'au prochain changement de session, et l'écran n'apprenait plus rien
     qu'au retour de focus, throttlé à quinze secondes. Rien n'était perdu :
     tout arrivait EN RETARD, ce qui est la panne la plus difficile à nommer.

     TROIS REMÈDES, dans cet ordre : on se rejoint tout seul, de plus en plus
     espacé ; tant que le canal est à terre, la table se relit chaque minute
     (moins bien que le direct, infiniment mieux que rien) ; et la pastille du
     comptoir le dit, parce qu'un écran qui traîne sans explication finit par
     passer pour un écran qui ment.

     ON RELIT EN SE REJOIGNANT : un canal ne rejoue jamais ce qui s'est dit
     pendant son absence.

     ── 14 septembre, au soir : UN SEUL CANAL POUR TOUTE LA MAISON ──
     Cette table n'ouvre plus le sien. Voir le commentaire long au-dessus de
     `tablePrete` : soixante et un canaux qui se rejoignaient ensemble à
     chaque retour de focus se faisaient fermer en doublon, et la pastille
     battait. La surveillance, la reprise et le filet d'une minute vivent
     désormais en un seul endroit ; ici on ne fait que dire ce qu'on écoute et
     comment se relire. */
  ecouteLeDirect(table, surChangement as EcouteDeTable, () => { void refetch(); });
  rejoindreLeCanal = redemandeLeCanalDeLaMaison;
}

/** Lie un magasin singleton (une valeur) à une ligne de `documents` (clé stable). */
/* ── SAVOIR QUAND UN DOCUMENT EST DESCENDU — 31 août 2026 ───────────
   « Je vois d'abord tout le montant des dépenses de la Maison pendant 3
   secondes, ensuite ça disparaît » (Yéman).

   Un magasin vide se lit exactement comme un magasin dont rien n'a encore été
   dit. La matrice des accès n'y échappait pas : `{}` en attendant le serveur,
   et `{}` veut dire « aucun refus posé », donc tout ouvert. L'écran s'ouvrait
   large, puis se refermait. Un écran fermé après coup n'a jamais été fermé.

   ON PROMET DONC LA DESCENTE, et le Trône attend cette promesse avant de se
   dessiner. Elle se tient DANS TOUS LES CAS, y compris ceux où rien ne
   descendra jamais : pas de serveur configuré, pas de session, lecture
   refusée par la RLS, panne de réseau. Une garde qui peut ne jamais rendre la
   main n'est pas une garde, c'est un écran figé. */
const descentes = new Map<string, { faite: boolean; promesse: Promise<void>; tenir: () => void }>();
const registre = (key: string) => {
  let d = descentes.get(key);
  if (!d) {
    let tenir: () => void = () => {};
    const promesse = new Promise<void>((res) => { tenir = () => { const e = descentes.get(key); if (e) e.faite = true; res(); }; });
    d = { faite: false, promesse, tenir };
    descentes.set(key, d);
  }
  return d;
};

/** Vrai si ce document est déjà descendu (ou si l'on sait qu'il ne descendra pas). */
export const documentDescendu = (key: string): boolean => registre(key).faite;

/** La promesse de sa descente. Elle se tient toujours, au pire au bout de 5 s. */
export const quandDocumentDescendu = (key: string): Promise<void> => {
  const d = registre(key);
  if (!d.faite) {
    /* LA CEINTURE DES 5 SECONDES : réseau lent, serveur muet, onglet réveillé
       d'une mise en veille. On rend la main, et les gardes reprennent leur
       défaut, qui est de fermer ce qui touche à l'argent. */
    setTimeout(d.tenir, 5000);
  }
  return d.promesse;
};

/* ══ LES DOCUMENTS PASSENT PAR LE CANAL DE LA MAISON ═════════════════

   Les 57 magasins de réglages vivent TOUS dans la table `documents`. Chacun
   ouvrait son canal avec un filtre sur sa clé : cinquante-sept canaux pour
   une table. Le matin du 14 septembre on les a réunis en un ; au soir, ce
   canal-là a rejoint celui de toute la Maison.

   IL RESTE UNE DISTRIBUTION À FAIRE ICI, et une seule : le canal rend une
   ligne de `documents`, il faut savoir à quel magasin elle appartient. C'est
   la CLÉ qui le dit. Une clé sans magasin est ignorée en une comparaison. */
const abonnesAuxDocuments = new Map<string, {
  surChangement: (payload: { new: Record<string, unknown> }) => void;
  rehydrate: () => void;
}>();

/** LA DISTRIBUTION PAR CLÉ, posée une seule fois sur la table `documents`.
    La ligne neuve porte la clé ; l'ancienne la porte aussi quand on efface. */
const distribueLesDocuments: EcouteDeTable = (payload) => {
  const row = (payload.new ?? payload.old) as Record<string, unknown> | undefined;
  const k = row?.key ? String(row.key) : '';
  if (!k) return;
  const abonne = abonnesAuxDocuments.get(k);
  /* LE RÉCEPTEUR ATTEND LA CHARGE, PAS LA LIGNE — 17 octobre 2026. On lui
     passait la ligne, il y cherchait `.new` : rien, et il se taisait. Aucun
     réglage changé sur un autre poste n'arrivait en direct ; seules les
     relectures (jeton renouvelé, canal rejoint) le rapportaient. Une
     conversion de type (`as`) cachait l'écart : elle est retirée. */
  if (abonne && payload.new) abonne.surChangement({ new: payload.new });
};

const relitTousLesDocuments = () => {
  for (const a of abonnesAuxDocuments.values()) a.rehydrate();
};

export function bindDocument<T>(store: Store<T>, key: string): void {
  /* Sans Supabase, rien ne descendra jamais : on le dit tout de suite. */
  if (!supabase) { registre(key).tenir(); return; }
  /* Un onglet en pause ne se branche pas (20 novembre 2026, `onglet-actif`). */
  if (ongletEnPause()) return;
  const sb = supabase;

  let applyingRemote = false;
  let lastPushed: string | undefined;
  ecouteLeJeton();
  magasinsParTable.set(`documents:${key}`, store as Store<any>); // eslint-disable-line @typescript-eslint/no-explicit-any
  /* La file d'attente du document : une seule entrée, sa clé (4 octobre 2026). */
  const attenteDoc = lisLaFile(`doc:${key}`);
  /* ══ NOS PROPRES ENVOIS, RECONNUS À LEUR CONTENU — 17 octobre 2026 ═══
     « Fix the conflict » (Yéman) : « MAISON » contre « MAISON_ », deux
     lettres de SA frappe du nom du Wi-Fi (16 octobre, 15 h 09), prises pour
     une dispute avec un autre poste. Le jeton s'est renouvelé en pleine
     frappe, le document s'est relu au serveur, et le serveur portait
     « MAISON » : la lettre d'avant, NOTRE envoi, arrivée là à l'heure du
     serveur, donc plus tard que le « _ » tapé pendant qu'elle voyageait. La
     lettre en attente est tombée en conflit, et la case a reculé.

     Ce que ce poste vient d'envoyer n'est jamais « d'ailleurs ». On garde le
     contenu de nos envois une demi-minute ; le comparer par son contenu (et
     non par son texte, que jsonb range autrement) le reconnaît. C'est la
     règle des collections depuis le 6 octobre (`estNotreEcho`), que les
     documents n'avaient pas. */
  const ECHO_DOC_MS = 30_000;
  let nosEnvois: { val: unknown; at: number }[] = [];
  const noteLEnvoi = (j: string): void => {
    const n = Date.now();
    nosEnvois = [...nosEnvois.filter((e) => n - e.at < ECHO_DOC_MS), { val: JSON.parse(j) as unknown, at: n }];
  };
  const estNotreEnvoi = (val: unknown): boolean => {
    const n = Date.now();
    nosEnvois = nosEnvois.filter((e) => n - e.at < ECHO_DOC_MS);
    return nosEnvois.some((e) => memeContenu(e.val, val));
  };
  /* LA LIGNE ACTUELLE D'UN RÉGLAGE, pour qu'un conflit déjà tranché depuis
     (on a continué à taper) ne se demande plus (voir `dejaTranche`). */
  declareLecteurDeLigne(`documents:${key}`, () => [store.get()]);
  const sortDuDoc = (): void => { if (attenteDoc.delete(key)) ecrisLaFile(`doc:${key}`, attenteDoc); };

  const upsert = (val: T) => sb.from('documents').upsert({ key, data: val });

  // 1. Hydratation (ou amorçage). `seed` n'est vrai qu'au premier appel :
  //    les ré-hydratations sur changement de session ne font que lire.
  const hydrate = async (seed: boolean) => {
    /* QUOI QU'IL ARRIVE CI-DESSOUS, la promesse est tenue en sortant : refus de
       droit, erreur réseau, document absent. Sinon un seul cas oublié figerait
       l'application sur son voile d'attente. */
    try {
    const { data, error } = await sb.from('documents').select('data,updated_at').eq('key', key).maybeSingle();
    if (error) {
      if (estRefusDeDroit(error.message)) { syncMark.horsPortee(`doc:${key}`); return; }
      console.warn(`[mnd-sync] doc ${key} hydrate:`, error.message);
      /* Un jeton expiré se renouvelle (11 novembre 2026) : « TOKEN_REFRESHED »
         relira ce réglage et repoussera son geste en file. */
      if (estJetonExpire(error.message) && !sessionPerdue) renouvelleLeJeton();
      return;
    }
    /* UN RÉGLAGE CHANGÉ HORS LIGNE (4 octobre 2026) : la file le garde, et le
       dernier geste gagne, comme pour les collections. */
    const enAttente = attenteDoc.get(key);
    if (enAttente?.j) {
      const notre = JSON.parse(enAttente.j) as T;
      const leur = (data as { data?: T; updated_at?: string } | null);
      if (leur?.data !== undefined && memeContenu(leur.data, notre)) {
        sortDuDoc();
      } else if (leur?.data !== undefined && !leGesteLocalTient(enAttente, leur.updated_at) && !estNotreEnvoi(leur.data)) {
        noteLesConflits([{
          table: 'documents', id: key, notre: enAttente.j, notreAt: enAttente.at,
          leur: JSON.stringify(leur.data), leurAt: leur.updated_at ?? new Date().toISOString(), vuLe: new Date().toISOString(),
          magasin: store.key,
        }]);
        sortDuDoc();
      } else {
        /* SANS SESSION, LE GESTE ATTEND LA SUIVANTE (10 octobre 2026, revue
           de code) : rejoué en anonyme après une déconnexion, il remettait
           le document purgé sur le disque et se faisait refuser. */
        if (!(await sb.auth.getSession()).data.session) return;
        applyingRemote = true;
        store.set(notre);
        applyingRemote = false;
        lastPushed = leur?.data !== undefined ? JSON.stringify(leur.data) : undefined;
        planifieLEnvoi();
        return;
      }
    }
    /* UNE RELECTURE QUI RAPPORTE NOTRE ENVOI D'AVANT, alors que la case est
       déjà plus loin : la frappe a continué pendant la lecture. On ne recule
       pas sous les doigts ; l'envoi suivant porte la bonne valeur. */
    if (data && estNotreEnvoi((data as { data: T }).data) && !memeContenu((data as { data: T }).data, store.get())) return;
    if (data) {
      applyingRemote = true;
      store.set((data as { data: T }).data);
      applyingRemote = false;
      lastPushed = JSON.stringify((data as { data: T }).data);
    } else if (seed && !syncMark.estHorsPortee(`doc:${key}`)) {
      const local = store.get();
      lastPushed = JSON.stringify(local);
      const { error: upErr } = await upsert(local);
      if (upErr) { console.warn(`[mnd-sync] doc ${key} seed:`, upErr.message); return; }
    }
    /* LA RELECTURE RÉUSSIE, RIEN EN ATTENTE — 11 novembre 2026 : le poste
       porte ce que porte le serveur, un rouge ou une reprise qui restent
       sont périmés. Jamais quand un geste attend, ou qu'un envoi vole ou
       se prépare : leur issue parlera. */
    if (!attenteDoc.has(key) && !timer && !envoiEnVol) syncMark.effaceLeRouge(`doc:${key}`);
    } finally { registre(key).tenir(); }
  };
  /* MÊME RÈGLE QU'AUX COLLECTIONS : sans session, une lecture vide ne prouve
     rien, et amorcer le serveur avec le cache local serait une faute. On
     n'amorce donc qu'une fois la session connue — et une seule fois. */
  let amorce = false;
  /* SANS RÉSEAU, LA COPIE DE L'APPAREIL FAIT FOI — 4 octobre 2026 (« hors
     ligne », temps 2). `getSession` attend la fin des essais de
     rafraîchissement de supabase-js, une trentaine de secondes sans réseau, et
     le Trône restait sur « la Maison vous reconnaît » faute de matrice des
     accès. Au bout de quatre secondes, si le serveur est VRAIMENT injoignable,
     la promesse se tient sur la copie locale ; un réseau lent attend. */
  setTimeout(() => {
    if (registre(key).faite) return;
    void serveurInjoignable().then((hors) => { if (hors) registre(key).tenir(); });
  }, 4000);
  void (async () => {
    const { data: { session } } = await sb.auth.getSession();
    /* PAS DE SESSION, RIEN NE DESCENDRA : la porte de connexion n'a pas à
       attendre un document qu'elle ne lira jamais. */
    if (!session) { registre(key).tenir(); return; }
    amorce = true;
    /* LE CHARGEMENT AUSSI ATTEND LA PORTE — 9 décembre 2026, « le Trône prend du
       temps à s'ouvrir » (Yéman). Ce chemin-ci, le premier, lançait la lecture
       de CHACUN des réglages dès la session connue, sans passer la porte : la
       règle du 25 septembre ne tenait que pour l'autre chemin. Une soixantaine
       de lectures partaient avec « qui es-tu ? » et la matrice des accès, les
       deux seules que l'écran d'attente guette. SEULE LA MATRICE PART TOUT DE
       SUITE : c'est elle, avec la porte, que l'écran attend ; les autres
       réglages suivent dès que la porte a répondu (bornée à 2,5 s). */
    if (key !== 'mnd_staff_access') await attendsLaPorte();
    await hydrate(true);
  })();
  /* Même faille qu'en collection : le canal se joignait en anonyme au
     chargement du module et n'était jamais rejoint. Il se rejoint désormais
     avec l'identité — voir le commentaire long dans `bindCollection`. */
  let rejoindreLeCanal: () => void = () => {};
  sb.auth.onAuthStateChange((event) => {
    if (event !== 'INITIAL_SESSION' && event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'TOKEN_REFRESHED') return;
    if (event !== 'TOKEN_REFRESHED') rejoindreLeCanal();
    const premier = !amorce;
    amorce = true;
    /* LA PORTE PASSE D'ABORD, ici aussi. Les documents s'hydratent par ce
       chemin-ci et les collections par l'autre : les deux forment la meme
       rafale, et n'en retenir qu'une moitie ne libere rien. */
    void attendsLaPorte().then(() => hydrate(premier));
  });

  // 2. Poussée locale (coalescée).
  let timer: ReturnType<typeof setTimeout> | undefined;
  /* UN ENVOI À LA FOIS (18 octobre 2026) : comme aux collections, un vieil
     envoi arrivé après le récent l'écrasait au serveur. */
  let envoiEnVol = false;
  let envoiRedemande = false;
  const envoie = async () => {
    /* LE GARDE SE REARME. Sans cette remise a zero, `timer` reste verite a
       vie apres la premiere ecriture, et la garde de frappe ci-dessous ne
       laisserait plus JAMAIS passer une mise a jour distante. */
    timer = undefined;
    if (envoiEnVol) { envoiRedemande = true; return; }
    envoiEnVol = true;
    try {
      await envoieUneFois();
    } finally {
      envoiEnVol = false;
      if (envoiRedemande) { envoiRedemande = false; void envoie(); }
    }
  };
  const envoieUneFois = async () => {
    const val = store.get();
    const j = JSON.stringify(val);
    /* LE CONTENU, PAS LE TEXTE (26 novembre 2026, audit A3) : un réglage
       reconstruit, champs rangés autrement, n'a rien à envoyer. */
    if (memeTexte(j, lastPushed)) { if (memeTexte(attenteDoc.get(key)?.j, j)) sortDuDoc(); syncMark.ok(`doc:${key}`); return; }
    /* Noté AVANT de partir : l'écho, ou une relecture, peut arriver avant la
       réponse. */
    noteLEnvoi(j);
    const { error } = await upsert(val);
    /* UN REFUS DE DROIT NE SE REJOUE PAS (10 octobre 2026, revue de code),
       comme aux collections : gardé, ce geste anonyme repartait sous la
       session suivante. */
    if (error && estRefusDeDroit(error.message)) {
      if (await refusSansSession()) return;
      syncMark.horsPortee(`doc:${key}`); if (attenteDoc.get(key)?.j === j) sortDuDoc(); return;
    }
    if (error) { syncMark.fail(`doc:${key}`, error.message); console.warn(`[mnd-sync] doc ${key} upsert:`, error.message); return; }
    /* LE REPÈRE N'AVANCE QU'APRÈS UN ENVOI RÉUSSI — 7 septembre 2026. Il
       avançait AVANT : après un raté, la reprise comparait le document au
       repère déjà égal, disait « rien à envoyer », et l'écriture ne partait
       jamais. La même leçon avait été apprise pour les collections. */
    lastPushed = j;
    if (memeTexte(attenteDoc.get(key)?.j, j)) sortDuDoc();
    syncMark.ok(`doc:${key}`);
  };
  function planifieLEnvoi(): void {
    if (ongletEnPause()) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void envoie(), PUSH_DEBOUNCE_MS);
  }
  syncMark.relance(`doc:${key}`, planifieLEnvoi);
  /* CE QUE CET ONGLET A VU EN DERNIER — 4 octobre 2026, les codes du coffre et
     des caisses refusés le jour même du temps 1. Le magasin prévient pour
     bien des raisons qui ne sont pas un geste (un autre onglet, une purge, une
     autre copie de la même clé) ; chacune s'inscrivait comme un geste, daté de
     MAINTENANT, avec le document ENTIER. Noté avant l'hydratation, ce faux
     geste portait la vieille copie de l'appareil et gagnait contre le serveur.
     Un geste, désormais, c'est un contenu qui a CHANGÉ par rapport à ce que
     l'onglet avait vu. */
  let vu = JSON.stringify(store.get());
  store.subscribe(() => {
    if (ongletEnPause()) return;
    const j = JSON.stringify(store.get());
    if (applyingRemote) { vu = j; return; }
    /* LE MÊME CONTENU N'EST PAS UN GESTE (26 novembre 2026, audit A3) :
       inscrit, daté de maintenant, il gagnait contre le serveur à la
       relecture suivante et le remettait sur la copie de l'appareil. */
    if (memeTexte(j, vu)) { vu = j; return; }
    vu = j;
    /* LA PURGE DE DÉCONNEXION N'EST PAS UN GESTE — 10 octobre 2026 (revue
       de code). Les codes d'accès, primes, retenues, surcharges de paie et
       taux se vidaient au serveur : la purge s'inscrivait `{}` dans la file,
       refusée en anonyme, puis rejouée à la connexion suivante comme le
       geste le plus récent. On prend acte du vide, et rien ne part. */
    if (estUnePurge(store.key)) {
      if (timer) { clearTimeout(timer); timer = undefined; }
      syncMark.ok(`doc:${key}`);
      return;
    }
    /* Le geste s'inscrit dans la file avant de partir (4 octobre 2026). */
    attenteDoc.set(key, { op: 'set', at: new Date().toISOString(), j });
    ecrisLaFile(`doc:${key}`, attenteDoc);
    syncMark.dirty(`doc:${key}`);
    planifieLEnvoi();
  });

  // 3. Application distante (Realtime).
  const surChangement =
      (payload: { new: Record<string, unknown> }) => {
        if (ongletEnPause()) return;
        const row = payload.new as { data: T } | undefined;
        if (!row) return;
        const j = JSON.stringify(row.data);
        /* LE MEME CONTENU, RANGE AUTREMENT, N'APPREND RIEN (2 octobre 2026) :
           la base rend le document avec ses champs dans son ordre a elle. */
        if (memeContenu(row.data, store.get())) return;
        /* L'ECHO DE NOTRE PROPRE ECRITURE. Supabase renvoie a l'emetteur les
           changements qu'il vient de faire. Appliquer cet echo tel quel
           REMBOBINE la saisie en cours : on tape « Les reprises », la poussee
           part a « Les reprise », l'echo revient et efface le « s » qu'on
           venait d'ajouter. Le champ ecrivait alors ce qu'il voulait, et la
           pastille de synchro semblait se battre contre le clavier.
           Ce qui revient identique a ce qu'on a pousse n'apprend rien. */
        if (j === lastPushed || estNotreEnvoi(row.data)) return;
        /* UNE FRAPPE EN COURS EST PLUS RECENTE QUE LE SERVEUR. Tant qu'une
           poussee est en attente, l'etat local vaut mieux que ce qui arrive :
           on laisse la poussee partir, et l'echo suivant fera foi. */
        if (timer) return;
        /* UN GESTE HORS LIGNE ATTEND ENCORE (4 octobre 2026) : le plus récent
           gagne ; le perdant est gardé en conflit. */
        const enAttente = attenteDoc.get(key);
        if (enAttente) {
          if (leGesteLocalTient(enAttente, (payload.new as { updated_at?: string }).updated_at)) { planifieLEnvoi(); return; }
          noteLesConflits([{
            table: 'documents', id: key, notre: enAttente.j ?? null, notreAt: enAttente.at,
            leur: j, leurAt: ((payload.new as { updated_at?: string }).updated_at) ?? new Date().toISOString(), vuLe: new Date().toISOString(),
            magasin: store.key,
          }]);
          sortDuDoc();
        }
        noteUneEcritureRecue(`doc:${key}`);
        applyingRemote = true;
        store.set(row.data);
        applyingRemote = false;
        lastPushed = j;
      };

  /* ON S'INSCRIT AU CANAL COMMUN, on n'en ouvre plus un à soi. Voir le
     commentaire long au-dessus de `bindDocument` : cinquante-sept canaux pour
     une seule table, c'est ce qui faisait dépasser le plafond de cent. */
  abonnesAuxDocuments.set(key, {
    surChangement,
    rehydrate: () => { void hydrate(false); },
  });
  rejoindreLeCanal = redemandeLeCanalDeLaMaison;
  /* ON S'INSCRIT À SA CLÉ, et la table `documents` n'est branchée qu'UNE fois
     au canal de la Maison — `ecouteLeDirect` remplace l'entrée, pas la
     cinquante-septième qui l'écrase inutilement. */
  ecouteLeDirect('documents', distribueLesDocuments, relitTousLesDocuments);
}
