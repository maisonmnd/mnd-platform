import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isRemote } from './supabase';
import { cleDeSurface, purgeLocalKeys } from './store';
import { garderLaTete, noteLaConnexionEnLigne, oublieLeHorsLigne, serveurInjoignable, sessionGardee, teteGardee } from './hors-ligne';

/* Authentification — couche mince au-dessus de Supabase Auth.

   - Personnel (Le Trône / LOKAA) : e-mail + mot de passe. Un compte créé ici
     n'entre qu'une fois rattaché au personnel (place préparée, 0109, ou un
     souverain). Le souverain lui-même s'insère à la main dans `staff`
     (gabarit en tête de supabase/apply_rls_prod.sql) : jusqu'au 17 novembre
     2026, le tout premier compte le devenait par `provision_first_staff`,
     supprimée par 0235 (audit du 4 novembre).
   - Cliente (Ma Couronne) : e-mail + mot de passe, avec réinitialisation par code
     à 6 chiffres. Les helpers OTP (e-mail, téléphone) restent plus bas : l'OTP
     e-mail a précédé le mot de passe, le téléphone attend un fournisseur SMS.

   Avec un backend, la connexion est exigée PAR DÉFAUT : `requireAuth` n'est
   faux que si le build demande explicitement l'ouverture (VITE_ALLOW_OPEN=true,
   pour le travail local, dans .env.local ; les sites publiés l'épinglent à
   'false', et chaque banc qui a un backend pose sa propre valeur). Sans
   backend, tout est local et l'auth est inerte.
   Jusqu'au 17 novembre 2026 (audit du 4 novembre), c'était l'inverse : la
   porte restait ouverte tant que la construction ne demandait pas de la
   fermer.

   La personne du Trône et la cliente de Ma Couronne ne partagent pas leur
   session, même dans un seul navigateur : la page de Ma Couronne a son propre
   tiroir, en développement comme en ligne (shared/supabase, « CHAQUE SŒUR SA
   SESSION »). */

/** Un backend est configuré (des sessions sont possibles). */
export const authEnabled = isRemote;

/** L'accès est-il verrouillé derrière une connexion ? (à coupler au durcissement RLS) */
export const requireAuth = isRemote && import.meta.env.VITE_ALLOW_OPEN !== 'true';

/** URL de retour des e-mails d'authentification : l'app courante (jamais localhost).
    Doit figurer dans « Redirect URLs » du tableau de bord Supabase. */
const appRedirect = (): string | undefined =>
  typeof window !== 'undefined' ? window.location.origin + import.meta.env.BASE_URL : undefined;

// ---------- Magasin de session (source externe pour React) ----------
/* `horsLigne` : la session vient du tiroir de l'appareil, pas du serveur
   (4 octobre 2026, `shared/hors-ligne`).
   `provisoire` : la session vient du tiroir AUSSI, mais le serveur n'a pas
   encore parlé (18 décembre 2026, « la porte unique ») : il confirmera, ou
   fermera. */
type AuthState = { session: Session | null; loading: boolean; horsLigne?: boolean; provisoire?: boolean };

/* ══ L'APPAREIL QUI VOUS CONNAÎT OUVRE TOUT DE SUITE — 18 décembre 2026 ══
   « J'aimerais que cette vérification soit juste one step, et que ce soit
   quelque chose qui se passe instantanément » (Yéman).

   Jusqu'ici, la session laissée dans le tiroir par supabase-js ne servait
   qu'HORS LIGNE, au bout de quatre secondes et d'une sonde. En ligne, on
   attendait que le serveur rafraîchisse le jeton d'une heure (toujours
   expiré au matin) avant de montrer quoi que ce soit : « La Maison
   s'éveille… », un aller-retour entier pour rien d'autre.

   La règle des 7 jours vaut dans les deux cas : si la DERNIÈRE PERSONNE
   CONNECTÉE EN LIGNE, ici, date de moins de 7 jours, sa session ouvre le
   Trône sans attendre. Le serveur parle ensuite : une vraie session la
   remplace (le plus souvent la même) ; un refus net (jeton révoqué, compte
   fermé) ramène à la porte de connexion. Rien n'est moins vérifié : chaque
   lecture de données porte le jeton rafraîchi, et la RLS ne connaît pas
   le tiroir. */
const sessionDeLAppareil = isRemote ? sessionGardee<Session>() : null;
let state: AuthState = sessionDeLAppareil
  ? { session: sessionDeLAppareil, loading: false, horsLigne: false, provisoire: true }
  : { session: null, loading: isRemote };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const setState = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  emit();
};

if (supabase) {
  /* ══ SANS RÉSEAU, LA DERNIÈRE PERSONNE CONNECTÉE, 7 JOURS — 4 oct. 2026 ══
     Le jeton d'une heure expiré ne se rafraîchit pas sans réseau : supabase-js
     rendait « aucune session » et le Trône montrait sa page de connexion. Si le
     serveur est réellement hors d'atteinte et que la dernière connexion EN
     LIGNE date de moins de 7 jours, on ouvre sur la session laissée dans le
     tiroir ; supabase-js la rafraîchira seul au retour du réseau. */
  const ouvre = async (session: Session | null) => {
    if (session) {
      noteLaConnexionEnLigne(session.user.id);
      setState({ session, loading: false, horsLigne: false, provisoire: false });
      return;
    }
    const gardee = sessionGardee<Session>();
    if (gardee && await serveurInjoignable()) {
      setState({ session: gardee, loading: false, horsLigne: true, provisoire: false });
      return;
    }
    /* Le serveur est là et ne rend aucune session : la porte de connexion,
       y compris si l'on s'était ouvert sur le tiroir (provisoire). */
    setState({ session: null, loading: false, horsLigne: false, provisoire: false });
  };
  /* SANS RÉSEAU, supabase-js retente le rafraîchissement du jeton jusqu'à une
     trentaine de secondes avant de répondre : le Trône restait sur « La Maison
     s'éveille… ». Au bout de quatre secondes, si le serveur est VRAIMENT hors
     d'atteinte, on ouvre sur la session gardée sans attendre ; un réseau
     simplement lent, lui, continue d'attendre la vraie réponse. */
  let repondu = false;
  setTimeout(() => {
    if (repondu || !state.loading) return;
    void (async () => {
      const gardee = sessionGardee<Session>();
      if (repondu || !(await serveurInjoignable()) || repondu) return;
      /* Rien de valable sur l'appareil (jamais connecté ici, ou plus de 7
         jours) : la page de connexion, tout de suite, plutôt qu'au bout de
         trente secondes. */
      setState(gardee ? { session: gardee, loading: false, horsLigne: true } : { session: null, loading: false, horsLigne: false });
    })();
  }, 4000);
  supabase.auth.getSession()
    .then(({ data }) => {
      repondu = true;
      /* Déjà ouvert sur la session gardée : un « aucune session » tardif ne
         la retire pas (le réseau manque toujours). */
      if (!data.session && state.horsLigne) return;
      void ouvre(data.session);
    })
    .catch(() => { repondu = true; if (!state.horsLigne) void ouvre(null); });
  supabase.auth.onAuthStateChange((event, session) => {
    /* La session gardée tient jusqu'à ce que le serveur en rende une vraie,
       ou qu'on se déconnecte : un « aucune session » de démarrage, émis sans
       réseau, ne la remplace pas. */
    if (!session && state.horsLigne && event !== 'SIGNED_OUT') return;
    /* OUVERT SUR LE TIROIR (provisoire), et le serveur ne rend rien : on ne
       ferme pas sur un mot. `ouvre(null)` sonde le serveur, et tranche entre
       « hors ligne » (la session tient) et « refusée » (la porte). */
    if (!session && state.provisoire && event !== 'SIGNED_OUT') { void ouvre(null); return; }
    if (event === 'SIGNED_OUT') oublieLeHorsLigne();
    if (session) noteLaConnexionEnLigne(session.user.id);
    setState({ session, loading: false, horsLigne: false, provisoire: false });
  });
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
}

/* ══ L'ORIGINE D'UN COMPTE — par quelle porte il est né ═══════════
   Le Trône listait comme CANDIDATES au personnel tous les comptes absents de
   `staff` : une cliente inscrite sur Ma Couronne y arrivait donc, avec un
   bouton « Autoriser » à portée de clic, qui lui aurait ouvert l'ERP entier.
   L'écran devinait l'origine en cherchant une fiche cliente du même
   identifiant, mais une cliente qui vient de s'inscrire n'en a pas encore, et
   une cliente ADOPTÉE porte l'identifiant de son ancienne fiche : les deux
   retombaient du mauvais côté.

   On cesse de deviner : la porte s'inscrit sur le compte au moment où elle est
   franchie. Ma Couronne repose la marque à CHAQUE session, ce qui range aussi,
   sans migration ni geste, tous les comptes nés avant cette règle.

   LA MARQUE N'EST PAS UN DROIT. Elle ne fait qu'orienter une liste : se
   marquer « trone » n'autorise rien (seul `authorize_staff` le fait, réservé
   au souverain), et se marquer « couronne » ne retire rien. Un compte peut
   donc l'écrire lui-même sans qu'aucune porte ne s'ouvre. */
export type Origine = 'trone' | 'couronne';

/** L'origine lue sur une session, ou `undefined` si le compte est né avant. */
export const origineDeLaSession = (s: Session | null): Origine | undefined => {
  const o = (s?.user?.user_metadata as { origine?: string } | undefined)?.origine;
  return o === 'trone' || o === 'couronne' ? o : undefined;
};

/** Pose l'origine sur le compte connecté. Sans effet si elle y est déjà, pour
    ne pas rafraîchir le jeton à chaque ouverture de l'application. */
export async function marqueOrigine(origine: Origine): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  if ((data.user.user_metadata as { origine?: string } | undefined)?.origine === origine) return;
  const { error } = await supabase.auth.updateUser({ data: { origine } });
  if (error) console.warn('[auth] marqueOrigine:', error.message);
}

/** UN COMPTE EN ATTENTE, tel que le rend `list_pending_staff`. `origine` et
    `a_fiche` n'existent qu'une fois la migration passée : le typage les rend
    facultatifs pour que l'écran fonctionne avant comme après. */
export type CompteEnAttente = {
  user_id: string; email: string | null; created_at: string;
  origine?: string | null; a_fiche?: boolean | null;
};

/** VIENT-ELLE DE MA COURONNE ? Trois preuves, de la plus forte à la plus
    faible : la marque posée à la porte, la fiche vue par le serveur, la fiche
    vue d'ici. Une seule suffit — chacune dit la même chose, et les trois se
    complètent selon ce qui est déjà déployé. */
export const vientDeMaCouronne = (
  u: CompteEnAttente,
  aUneFiche: (userId: string) => boolean,
): boolean => u.origine === 'couronne' || u.a_fiche === true || aUneFiche(u.user_id);

// ---------- Actions personnel (e-mail + mot de passe) ----------
export async function signInEmail(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Inscription d'un compte personnel. Le compte naît sans aucun droit : il
    attend d'être rattaché au personnel (la porte, AuthGate, dit la suite).
    Il n'amorce plus le souverain (17 novembre 2026, 0235). */
export async function signUpEmail(
  email: string,
  password: string,
): Promise<{ needsConfirmation: boolean }> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: appRedirect(), data: { origine: 'trone' } },
  });
  if (error) throw error;
  return { needsConfirmation: !data.session };
}

/* Clés RH & paie purgées du cache local à la déconnexion : salaires, avances,
   pointages, congés, dossiers du personnel, pourboires, primes/retenues/taux et
   codes d'accès. Sur un poste partagé, fermer l'onglet sans se déconnecter les
   laisserait lisibles (DevTools) — la déconnexion, elle, efface le disque. Les
   données re-hydratent depuis Supabase (sous RLS) à la prochaine connexion. */
const SENSITIVE_KEYS = [
  'mnd_payroll_runs', 'mnd_salary_advances', 'mnd_payroll_advances', 'mnd_attendance', 'mnd_leave_requests',
  'mnd_staff', 'mnd_tips_v2', 'mnd_tips',
  /* La direction des RH (14 octobre 2026) : dossiers, registre, bulletins. */
  'mnd_team_dossiers', 'mnd_rh', 'mnd_bulletins',
  /* La paie du 5 (5 novembre 2026) : les réponses aux bulletins. */
  'mnd_paie_confirmations',
  /* L'équilibre du dirigeant (15 décembre 2026) : le foyer, la dîme, les
     règles apprises ; le souverain seul (0291). Rien n'en reste sur un poste
     déconnecté. */
  'mnd_equilibre_du_dirigeant',
  /* L'attention (6 novembre 2026) : la boutique, les paniers des abonnées, les
     réglages. À la Maison seule : rien n'en reste sur un poste déconnecté. */
  'mnd_attention_articles', 'mnd_attention_paniers', 'mnd_attention_reglages',
  'mnd_primes', 'mnd_retenues', 'mnd_commission_rates', 'mnd_paie_overrides', 'mnd_paie_confirm',
  'mnd_access_codes',
  /* Les factures des prestataires : IFU, téléphone, ce qu'on gagne. */
  'mnd_factures_prestataires',
  /* LES FICHES CLIENTES AUSSI. Elles restaient en clair dans le navigateur
     apres la deconnexion — nom, telephone, e-mail, anniversaire, et les notes
     de consultation sur le cuir chevelu, serialisees dans `client.notes`.
     Sur la tablette du comptoir, fermer la session ne retirait rien ; et le
     tunnel public « La Consultation » etant servi depuis la MEME origine
     (/trone/), toute faille sur cette page y avait acces de plein droit. */
  'mnd_clients', 'mnd_appointments', 'mnd_invoices', 'mnd_families',
  'mnd_consult_forms', 'mnd_consultations_queue', 'mnd_client_sessions',
  /* LE SECRÉTARIAT ET LES BILANS AUSSI — 10 octobre 2026 (revue de code).
     Lettres privées, dossiers de la famille, bilans et notes de séance
     restaient sur le poste après une déconnexion faite hors ligne : la
     relecture anonyme qui les aurait vidés ne pouvait pas partir. La purge
     ne s'inscrit plus comme un geste (store.ts, `estUnePurge`) : rien ne
     part au serveur. */
  'mnd_secretariat', 'mnd_bilans', 'mnd_notes_de_seance',
  /* LES ENGAGEMENTS DE CHAQUE MOIS — 5 novembre 2026, « Direction seule »
     (0160) : le train de vie de la Maison ne reste pas sur un poste partagé. */
  'mnd_engagements_du_mois',
];

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
  purgeLocalKeys(SENSITIVE_KEYS);
}

// ---------- Actions cliente (e-mail + mot de passe) — Ma Couronne ----------
/** Connexion cliente par e-mail + mot de passe (comme Le Trône). */
export async function signInClient(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Inscription cliente : nom + e-mail + mot de passe. Le nom est stocké dans les
    métadonnées du compte (`user_metadata.name`) et sert à nommer la fiche cliente.
    Elle diffère de `signUpEmail` du Trône par ce nom et par sa marque
    d'origine (`couronne`, que la porte du Trône reconnaît), et parce qu'elle
    reconnaît une adresse déjà prise. Aucune des deux n'amorce plus le
    personnel depuis le 17 novembre 2026 (0235). */
/* ══ UNE ADRESSE DÉJÀ PRISE SE RECONNAÎT — 5 septembre 2026 ═════════

   « Elle a ouvert son compte normalement sur le lien de Ma Couronne, puis
   téléchargé l'application sur son téléphone. Ça lui a ouvert carrément un
   nouveau compte avec la même adresse » (Yéman).

   SUPABASE LAISSE PASSER UNE SECONDE INSCRIPTION tant que la première n'est pas
   CONFIRMÉE. Or beaucoup ne l'ont jamais été : le gabarit d'e-mail envoyait un
   code que Ma Couronne n'offrait nulle part où saisir (corrigé ce matin). Un
   deuxième espace naissait donc, vide, à côté du vrai.

   DEUX SIGNAUX, SELON LE RÉGLAGE DU PROJET. Confirmations activées : Supabase
   rend un utilisateur SANS AUCUNE IDENTITÉ, sans erreur — c'est sa façon de ne
   pas révéler qui est inscrit. Confirmations désactivées : il refuse avec
   « User already registered ». On lit les deux.

   ON NE RÉVÈLE RIEN À PERSONNE : le verdict ne sort jamais de l'écran de celle
   qui vient de taper l'adresse. */
export const adresseDejaPrise = (
  data: { user?: { identities?: unknown[] | null } | null } | null,
  messageDErreur?: string,
): boolean => {
  if (messageDErreur && /already registered|already exists|user_already_exists/i.test(messageDErreur)) return true;
  const ids = data?.user?.identities;
  return Array.isArray(ids) && ids.length === 0;
};

export async function signUpClient(
  email: string,
  password: string,
  name: string,
  /* QUELLE TÊTE — 19 décembre 2026 : dit dès l'inscription (« Des locks » ou
     « Cheveu libre »), gardé avec le compte le temps de la confirmation, et
     recopié sur la fiche cliente à sa naissance (`useEnsureClient`, lib.ts).
     Vide reste permis : la Maison ne retire rien à une tête qu'elle ne sait pas. */
  cheveu?: 'locks' | 'libre',
): Promise<{ needsConfirmation: boolean; dejaInscrite?: boolean }> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: appRedirect(), data: { name: name.trim(), origine: 'couronne', ...(cheveu ? { cheveu } : {}) } },
  });
  if (error) {
    if (adresseDejaPrise(null, error.message)) return { needsConfirmation: false, dejaInscrite: true };
    throw error;
  }
  if (adresseDejaPrise(data)) return { needsConfirmation: false, dejaInscrite: true };
  return { needsConfirmation: !data.session };
}

/** Connexion / inscription par GOOGLE — l'adresse est GARANTIE par Google :
    aucune adresse inventée ne peut ouvrir un compte par cette porte (demande
    de Yéman, 13 août — « yemanboya3@gmail.com » entrait avec un simple mot de
    passe). Nécessite le fournisseur Google activé au tableau de bord Supabase
    (Authentication → Providers → Google) et l'URL de l'app dans les
    « Redirect URLs ». La page PART chez Google : pas de retour d'erreur
    au-delà du lancement. */
export async function signInWithGoogle(): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: appRedirect() },
  });
  if (error) throw error;
}

/* Les portes Apple et WhatsApp sont RETIRÉES (14 août, décision de Yéman) :
   leurs branchements ne valaient pas leur poids — Apple se paie à l'année,
   WhatsApp exige Twilio. Google reste la seule porte fédérée. */

/* ---- Mot de passe oublié — code à 6 chiffres (même principe que l'OTP e-mail) ----
   Le gabarit « Reset Password » du tableau de bord doit exposer {{ .Token }} :
   sans lui l'e-mail ne montre qu'un lien, et la cliente n'a aucun code à saisir. */

/** Envoie un code de réinitialisation à 6 chiffres. Ne révèle pas si le compte existe. */
export async function startPasswordReset(email: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: appRedirect() });
  if (error) throw error;
}

/* ── CONFIRMER UNE INSCRIPTION PAR CODE — 31 août 2026 ─────────────
   « Au lieu de recevoir un mail à confirmer je reçois un code de connexion à
   6 chiffres » (Yéman).

   Le gabarit « Confirm signup » du tableau de bord expose `{{ .Token }}` —
   comme celui de la réinitialisation, à qui il est indispensable. L'e-mail
   porte donc un CODE, mais l'écran d'inscription disait « confirmez votre
   e-mail, puis connectez-vous » et n'offrait nulle part où le saisir. Le
   compte existait, le code arrivait, et la porte restait close.

   On prend donc le code là où il arrive. `signup` d'abord — c'est le type que
   Supabase émet à l'inscription ; `email` en repli, car les versions récentes
   confondent les deux et l'une ou l'autre passe selon le projet. */
export async function verifyInscription(email: string, token: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const mail = email.trim();
  const code = token.trim();
  const { error } = await supabase.auth.verifyOtp({ email: mail, token: code, type: 'signup' });
  if (!error) return;
  const repli = await supabase.auth.verifyOtp({ email: mail, token: code, type: 'email' });
  if (repli.error) throw error;
}

/** RENVOYER L'E-MAIL D'INSCRIPTION — 4 septembre 2026.

    Un e-mail se perd : il tombe dans les indésirables, la cliente efface, le
    lien expire au bout d'une journée. Sans ce geste, elle n'a plus qu'à créer
    un second compte avec la même adresse, ce que Supabase refuse : la porte se
    ferme pour de bon sur une simple malchance.

    Le retour repart vers l'app COURANTE : renvoyer depuis Ma Couronne doit
    ramener sur Ma Couronne, jamais sur Le Trône. */
export async function renvoyerLaConfirmation(email: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: appRedirect() },
  });
  if (error) throw error;
}

/** COMBIEN DE TEMPS AVANT DE POUVOIR RENVOYER UN CODE — 21 septembre 2026.

    « Quand je ne reçois pas le code pour un nouvel abonné, avoir un bouton
    qui me permet de renvoyer le code » (Yéman). Le bouton existe, mais le
    serveur refuse deux envois trop rapprochés, et il le dit en anglais
    (« For security purposes, you can only request this after 47 seconds »).
    On lit ce délai pour l'afficher en clair, au lieu d'un refus opaque.

    Zéro quand le message ne parle pas d'attente. */
export const secondesAvantRenvoi = (message: string): number => {
  const m = /after\s+(\d+)\s*seconds?/i.exec(message ?? '');
  const n = m ? parseInt(m[1], 10) : 0;
  return Number.isFinite(n) && n > 0 ? Math.min(n, 300) : 0;
};

/** Le délai que la Maison s'impose entre deux envois, quand le serveur n'en
    dit pas d'autre : une minute, celui de Supabase par défaut. */
export const ATTENTE_ENTRE_RENVOIS = 60;

/** Vérifie le code reçu et ouvre une session de récupération. */
export async function verifyPasswordReset(email: string, token: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'recovery' });
  if (error) throw error;
}

/** Redéfinit le mot de passe du compte connecté (session de récupération ouverte). */
export async function updatePassword(password: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

// ---------- Actions cliente (OTP e-mail, sans mot de passe) — legacy Ma Couronne ----------
/** Envoie un code à 6 chiffres par e-mail (crée le compte si besoin). */
export async function startEmailOtp(email: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, emailRedirectTo: appRedirect() },
  });
  if (error) throw error;
}

/** Vérifie le code reçu par e-mail et ouvre la session. */
export async function verifyEmailOtp(email: string, token: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'email' });
  if (error) throw error;
}

// ---------- Actions cliente (OTP téléphone) — prêtes si un fournisseur SMS est configuré ----------
export async function startPhoneOtp(phone: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw error;
}

export async function verifyPhoneOtp(phone: string, token: string): Promise<void> {
  if (!supabase) throw new Error('Backend non configuré.');
  const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
}

// ---------- Profil personnel ----------
export type StaffRole = 'souverain' | 'gerant' | 'maitre';
export type Staff = { user_id: string; name: string | null; role: StaffRole; rubrics: string[] };

/* ══ UNE PANNE N'EST PAS UN REFUS — 14 septembre 2026 ════════════════

   « Vérification de vos accès… » (Yéman), et le Trône n'en sortait plus.
   Dans la console, une seule ligne : `net::ERR_NETWORK_CHANGED` — le
   téléphone avait changé de réseau pendant le chargement.

   DEUX FAUTES SE TENAIENT LA MAIN.

   ① `loadStaff()` pouvait ÉCHOUER, et les deux appels s'écrivaient
      `void loadStaff().then(…)` — sans `catch`. Une promesse rejetée ne
      passe jamais par `then` : l'état restait « je cherche encore », pour
      toujours. La Maison avait pourtant déjà écrit la leçon, dans `sync.ts` :
      « une garde qui peut ne jamais rendre la main n'est pas une garde, c'est
      un écran figé ». Elle n'avait pas été appliquée ici.

   ② Et si l'on s'était contenté d'un `catch` rendant `null`, on aurait fait
      PIRE : `null` veut dire « ce compte n'est pas du personnel ». Une
      coupure de trois secondes aurait mis un souverain dehors, avec un écran
      lui expliquant qu'il attend son autorisation. Un réseau qui cligne ne
      doit jamais ressembler à une porte qu'on ferme.

   TROIS RÉPONSES, DONC, LÀ OÙ IL N'Y EN AVAIT QUE DEUX : c'est du personnel,
   ce n'en est pas, ou LA MAISON N'A PAS RÉPONDU — et ce troisième cas se dit,
   se réessaie, et ne ferme rien. */
export class PanneDAcces extends Error {
  constructor(public raison: string) {
    super(raison);
    this.name = 'PanneDAcces';
  }
}

/** LES VISAGES D'UN RÉSEAU QUI MANQUE. Copié du juge de `sync.ts`
    (`raisonLisible`) plutôt qu'importé : `sync` tire toute la couche de
    synchronisation derrière lui, et la porte d'entrée doit pouvoir se dessiner
    sans elle. Trois lignes recopiées valent mieux qu'un cycle d'import entre
    la porte et la synchro. */
const estUnePanneDeReseau = (msg: string | undefined): boolean => {
  const m = (msg ?? '').toLowerCase();
  return m.includes('failed to fetch') || m.includes('load failed') || m.includes('fetch failed')
    || m.includes('networkerror') || m.includes('network request failed')
    || m.includes('network changed') || m.includes('err_network')
    || m.includes('timeout') || m.includes('timed out') || m.includes('econnreset')
    || m.includes('gateway') || /50[234]/.test(m);
};

/* ══ LA PORTE PASSE D'ABORD — 25 septembre 2026 ══════════════════════

   « À chaque fois que je me connecte au Trône j'ai un sérieux problème »
   (Yéman). La cause tenait moins à la porte qu'à ce qui part en même temps
   qu'elle : CENT DIX-HUIT magasins demandent leur contenu dès que la session
   est connue, tous à la même seconde. Sur une connexion mobile à Cotonou, la
   petite lecture de la porte se bat contre eux pour la bande passante, dépasse
   la borne, et l'écran annonce une panne alors que le réseau travaille.

   Les magasins attendent donc que la porte ait répondu. LA BORNE EST LÀ POUR
   QUE CELA NE PUISSE PAS SE RETOURNER : une porte qui ne répond jamais, ou une
   application qui n'en a pas (Ma Couronne, LOKAA), ne doit pas priver
   l'utilisateur de ses données. Au bout de deux secondes et demie, les
   magasins partent de toute façon. */
let porteReglee = false;
let ouvreLaVoie: () => void = () => {};
const laVoie = new Promise<void>((r) => { ouvreLaVoie = r; });

/** La porte a répondu, quoi qu'elle ait répondu : la voie est libre. */
export const laPorteARepondu = (): void => {
  porteReglee = true;
  ouvreLaVoie();
};

/** À appeler avant une rafale de lectures, pour laisser passer la porte. */
export const attendsLaPorte = (maxMs = 2500): Promise<void> => (porteReglee
  ? Promise.resolve()
  : Promise.race([laVoie, new Promise<void>((r) => { setTimeout(r, maxMs); })]));

/** LE DÉLAI AU-DELÀ DUQUEL ON CESSE D'ATTENDRE. Une requête qui ne revient
    jamais n'échoue pas : elle pend. Sans cette borne, un `catch` ne sert à
    rien — il n'y a rien à rattraper, il n'y a que du silence.

    QUINZE SECONDES DEPUIS LE 25 SEPTEMBRE 2026, et non huit. « À chaque fois
    que je me connecte au Trône j'ai un sérieux problème, le message revient
    trois ou quatre fois avant que ça me connecte » (Yéman, sur un téléphone à
    Cotonou). Cette borne n'est pas un réglage de confort : c'est un garde-fou
    contre une requête qui pend. La régler trop court transforme un réseau lent
    en panne, et c'est ce qu'elle faisait. */
const DELAI_DE_LA_PORTE_MS = 15000;

/** LA LECTURE DU PERSONNEL.

    UN SEUL ALLER-RETOUR, PAS DEUX — 25 septembre 2026. Cette fonction
    demandait d'abord au serveur QUI est connecté (`auth.getUser()`), puis
    lisait sa fiche. Deux allers-retours en série, alors que la session porte
    déjà l'identifiant : `StaffGate` ne s'affiche même que lorsqu'elle existe.
    Sur une connexion mobile lente, c'était deux fois la latence pour une
    réponse qu'on avait sous la main, et c'est ce qui faisait déborder la
    borne. L'appelant passe donc l'identifiant qu'il connaît ; sans lui, on
    redemande, comme avant.

    Le jeton n'est pas moins vérifié pour autant : la lecture de `staff` est
    authentifiée et passe par RLS. Un jeton faux ne rend rien. */
export async function loadStaff(uidConnu?: string): Promise<Staff | null> {
  if (!supabase) return null;
  const sb = supabase;
  const lecture = (async (): Promise<Staff | null> => {
    const uid = uidConnu || (await sb.auth.getUser()).data.user?.id;
    if (!uid) return null;
    const { data, error } = await sb.from('staff').select('*').eq('user_id', uid).maybeSingle();
    if (error) {
      /* UN REFUS SE GARDE, UNE PANNE SE RELANCE. Confondre les deux, c'est
         soit mettre un maître dehors, soit ouvrir sur une erreur. */
      if (estUnePanneDeReseau(error.message)) throw new PanneDAcces(error.message);
      console.warn('[auth] loadStaff:', error.message);
      return null;
    }
    return (data as Staff) ?? null;
  })();

  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const borne = new Promise<never>((_, rejette) => {
    minuteur = setTimeout(
      () => rejette(new PanneDAcces('la Maison n’a pas répondu à temps')),
      DELAI_DE_LA_PORTE_MS,
    );
  });

  try {
    return await Promise.race([lecture, borne]);
  } catch (e) {
    if (e instanceof PanneDAcces) throw e;
    throw new PanneDAcces((e as { message?: string })?.message ?? String(e));
  } finally {
    if (minuteur) clearTimeout(minuteur);
    /* Répondu ou non, la porte a fini de parler : les magasins peuvent y aller. */
    laPorteARepondu();
  }
}

/** CE QUE RÉPOND LA PLACE PRÉPARÉE. Jamais une erreur, toujours un état :
    une absence d'invitation n'est pas une panne, et l'écran doit pouvoir
    parler différemment dans les trois cas. */
export type Rattachement = { statut: 'entree' | 'deja' | 'aucune'; nom?: string | null; role?: string | null };

/** SE RATTACHER À LA PLACE QU'ON NOUS A PRÉPARÉE — 22 septembre 2026.

    « Ça sert à quoi de confirmer un compte avec le code à six chiffres et
    avoir toujours un compte non rattaché ? » (Yéman). Le serveur (0109) ne
    rattache que si la direction a préparé une fiche pour CETTE adresse, avec
    un rôle qui s'invite, une invitation de moins de trente jours, et pas déjà
    entrée. Le navigateur ne décide de rien : il demande, et il obéit.

    Un échec réseau rend `aucune` à dessein : l'écran affiche alors l'attente
    ordinaire, qui est vraie de toute façon, plutôt qu'une panne qui
    inquiéterait une recrue le jour de son arrivée. */
export async function rattacherMonCompte(): Promise<Rattachement> {
  if (!supabase) return { statut: 'aucune' };
  try {
    const { data, error } = await supabase.rpc('rattacher_mon_compte');
    if (error) {
      console.warn('[auth] rattacherMonCompte:', error.message);
      return { statut: 'aucune' };
    }
    const r = data as Rattachement | null;
    return r?.statut ? r : { statut: 'aucune' };
  } catch (e) {
    console.warn('[auth] rattacherMonCompte:', e);
    return { statut: 'aucune' };
  }
}

/* ── CE QU'ON SAIT, ON NE LE ROUBLIE PAS — 31 août 2026 ──────────────
   « Quand je me connecte sur le compte d'un employé je vois d'abord tout le
   montant des dépenses de la Maison pendant 3 secondes, et ensuite ça
   disparaît. Même chose pour la barre de navigation » (Yéman).

   LE TROU ÉTAIT ICI. `useStaff` répondait `null` PENDANT LE CHARGEMENT, et
   `null` pendant le chargement ressemblait trait pour trait à « ce compte n'est
   pas un maître ». Or toutes les gardes de la maison sont écrites ainsi :
   `role !== 'maitre'` ouvre tout. Le temps d'un aller-retour au serveur, un
   employé était donc traité en souverain : 839 085 F de dépenses, cent cinq
   bénéficiaires, les budgets, le menu entier. Puis la vérité arrivait et
   l'écran se refermait, trois secondes trop tard.

   DEUX RÉPONSES ÉTAIENT CONFONDUES EN UNE : « je ne sais pas encore » et « je
   sais, et ce n'est pas un maître ». Elles se distinguent désormais, et c'est
   la seule façon de fermer un écran AVANT de l'avoir montré.

   LA TÊTE SUE RESTE SUE : chaque appel à `useStaff` lançait sa propre requête
   et repartait de `null`. Fermer le Shell ne suffisait donc pas, chaque écran
   rouvrait le trou pour son propre compte. Le cache est gardé par l'identifiant
   de session, il tombe de lui-même quand on change de compte. */
let teteSue: { uid: string | undefined; tete: Staff | null } | null = null;

/* ══ UNE SEULE LECTURE POUR TOUS — 18 décembre 2026, « la porte unique » ══
   « Deux étapes de vérification : vérification d'accès, puis la Maison vous
   reconnaît. J'aimerais que ce soit one step » (Yéman).

   La fiche du personnel se lisait DEUX FOIS à chaque ouverture : la porte
   (`StaffGate`) la demandait avec l'identifiant de la session, puis le
   Trône derrière elle (`useMaTete`) la redemandait SANS identifiant, et
   `loadStaff` commençait par demander au serveur d'authentification « qui
   est connecté ? » (`getUser`) avant de relire la même ligne. Deux écrans,
   quatre allers-retours en série, pour une réponse qu'on avait déjà.

   Une seule demande par personne, partagée : la porte et les cent
   vingt-huit écrans qui lisent la tête attendent la MÊME promesse, et sa
   réponse se garde (`teteSue`, et le tiroir pour rouvrir sans réseau). Une
   panne ne se garde pas : la promesse rejetée s'oublie, le suivant redemande. */
let lectureEnCours: { uid: string; promesse: Promise<Staff | null> } | null = null;

/** La tête de cette personne : la réponse gardée, la lecture déjà partie,
    ou une lecture neuve, avec l'identifiant qu'on connaît déjà. */
export function demandeLaTete(uid: string): Promise<Staff | null> {
  if (teteSue && teteSue.uid === uid) return Promise.resolve(teteSue.tete);
  if (lectureEnCours && lectureEnCours.uid === uid) return lectureEnCours.promesse;
  const promesse = loadStaff(uid)
    .then((s) => {
      teteSue = { uid, tete: s };
      /* Gardée pour rouvrir sans attendre (4 octobre 2026, `hors-ligne` ;
         en ligne aussi depuis le 18 décembre 2026). */
      if (s) garderLaTete(uid, s);
      return s;
    })
    .finally(() => { if (lectureEnCours?.promesse === promesse) lectureEnCours = null; });
  lectureEnCours = { uid, promesse };
  return promesse;
}

/** Ce qu'on savait ne vaut plus (la place préparée vient de rattacher le
    compte) : la prochaine demande relit. */
export const oublieLaTeteSue = (): void => { teteSue = null; lectureEnCours = null; };

/** LA MATRICE DES ACCÈS EST-ELLE SUR L'APPAREIL ? Le magasin `mnd_staff_access`
    a une copie locale dès la première synchronisation réussie ; sans elle,
    la matrice vide se lirait « aucun refus posé », et c'est ce que l'écran
    d'attente du 31 août 2026 empêche. */
export const matriceSurLAppareil = (): boolean => {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(cleDeSurface('mnd_staff_access')) !== null; } catch { return false; }
};

/** LA PORTE S'OUVRE SANS ATTENDRE quand l'appareil connaît déjà cette
    personne : sa tête gardée (même identifiant, dernière connexion en ligne
    de moins de 7 jours) ET la matrice des accès sur l'appareil. Hors ligne,
    la tête seule suffit, comme depuis le 4 octobre 2026 : rien d'autre ne
    viendra. Le serveur relit en fond et la porte se referme s'il dit autre
    chose. */
export const entreeSansAttendre = (o: { teteGardee: boolean; matriceSurLAppareil: boolean; horsLigne: boolean }): boolean =>
  o.teteGardee && (o.matriceSurLAppareil || o.horsLigne);

export type MaTete = { tete: Staff | null; pret: boolean };

export function useMaTete(): MaTete {
  const { session } = useAuth();
  const uid = session?.user?.id;
  const deja = teteSue && teteSue.uid === uid ? teteSue : null;
  /* LA TÊTE GARDÉE SERT TOUT DE SUITE — hors ligne depuis le 4 octobre 2026,
     en ligne aussi depuis le 18 décembre : c'est la dernière réponse VRAIE
     du serveur pour CETTE personne, de moins de 7 jours. La relecture part
     en fond et la remplace dès que le serveur répond. */
  const gardee = teteGardee<Staff>(uid);
  /* SANS SESSION, LA RÉPONSE EST CONNUE : personne. C'est `AuthGate` qui tient
     la porte, pas nous, et prétendre « je cherche encore » figerait l'écran de
     connexion derrière un voile d'attente. */
  const [etat, setEtat] = useState<MaTete>(() => (deja
    ? { tete: deja.tete, pret: true }
    : gardee ? { tete: gardee, pret: true }
    : { tete: null, pret: !uid }));

  useEffect(() => {
    let vivant = true;
    if (!uid) { teteSue = null; setEtat({ tete: null, pret: true }); return; }
    if (teteSue && teteSue.uid === uid) { setEtat({ tete: teteSue.tete, pret: true }); return; }
    const gardeeIci = teteGardee<Staff>(uid);
    setEtat(gardeeIci ? { tete: gardeeIci, pret: true } : { tete: null, pret: false });
    /* ON RÉESSAIE, ET L'ON NE CONCLUT JAMAIS D'UNE PANNE. Tant que la Maison
       n'a pas répondu, `pret` reste faux : toutes les gardes restent fermées,
       ce qui est le bon défaut. Mais elles ne restent pas fermées POUR
       TOUJOURS — on redemande, de plus en plus espacé. Rien n'est mis en
       cache d'une panne : une réponse qu'on n'a pas eue ne se retient pas. */
    let essai = 0;
    const demande = () => {
      void demandeLaTete(uid)
        .then((s) => { if (vivant) setEtat({ tete: s, pret: true }); })
        .catch(() => {
          if (!vivant) return;
          /* SANS RÉSEAU, LA TÊTE GARDÉE — 4 octobre 2026. La panne ne ferme
             plus le Trône : la tête de la dernière connexion en ligne (moins
             de 7 jours) ouvre les écrans, et la relecture continue en fond
             pour rendre la vraie dès que le réseau revient. Ce n'est pas une
             panne mise en cache : c'est la dernière réponse VRAIE du serveur. */
          const encore = teteGardee<Staff>(uid);
          if (encore) setEtat({ tete: encore, pret: true });
          const attente = Math.min(30_000, 1500 * 2 ** Math.min(essai, 4));
          essai += 1;
          setTimeout(() => { if (vivant) demande(); }, attente);
        });
    };
    demande();
    return () => { vivant = false; };
  }, [uid]);

  return etat;
}

export function useStaff(): Staff | null {
  return useMaTete().tete;
}
