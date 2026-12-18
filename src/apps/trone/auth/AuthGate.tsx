import { useState, useEffect, type ReactNode, type FormEvent } from 'react';
import { Seal, Button, Field, Input } from '../../../ds/components';
import { maisonNom } from '../../../shared/identite';
import { useClients } from '../../../shared/clients';
import {
  useAuth, requireAuth, signInEmail, signUpEmail, signOut, demandeLaTete, oublieLaTeteSue,
  entreeSansAttendre, matriceSurLAppareil, type Staff,
  startPasswordReset, verifyPasswordReset, updatePassword, origineDeLaSession, verifyInscription,
  renvoyerLaConfirmation, secondesAvantRenvoi, ATTENTE_ENTRE_RENVOIS,
  rattacherMonCompte, PanneDAcces } from '../../../shared/auth';
import './auth.css';
import { teteGardee } from '../../../shared/hors-ligne';
import { quandDocumentDescendu } from '../../../shared/sync';
import { AttenteDeLaMaison } from '../shell/AttenteDeLaMaison';
import { compteMemorise, empreinteDeLAppareil, entreParLEmpreinte, noteUneEntree, oublieLeCompte, oublieLEmpreinte } from '../../../shared/empreinte';
import { BoutonEmpreinte, CompteReconnu, GardeDeLEmpreinte } from './Empreinte';

/* Porte d'entrée du Trône. Avec un backend, la connexion est exigée par défaut
   (`requireAuth`, shared/auth) : la porte ne s'efface que sans backend, ou
   dans un build qui demande l'ouverture (VITE_ALLOW_OPEN=true : le travail
   local, jamais un site publié).
   Sinon : session + compte rattaché au personnel → l'ERP ; sinon connexion ou
   écran « en attente d'autorisation ». Un compte créé ici n'entre pas tant
   qu'il n'est pas rattaché au personnel : par la place que la direction lui
   avait préparée (0109), ou par un souverain, dans « Accès & rôles ».

   AUCUN COMPTE NE DEVIENT SOUVERAIN EN S'INSCRIVANT — 17 novembre 2026.
   Jusqu'à l'audit du 4 novembre, le tout premier compte le devenait
   (`provision_first_staff`, supprimée par 0235). Le souverain s'insère
   désormais à la main dans `staff` ; cette porte ne fonde plus rien. */

export function AuthGate({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();

  if (!requireAuth) return <>{children}</>;
  /* Ne paraît plus que sur un appareil qui ne connaît personne (18 décembre
     2026) : la session gardée ouvre sans attendre le serveur (`shared/auth`). */
  if (loading) return <AttenteDeLaMaison mot="La Maison s’éveille…" />;
  if (!session) return <Login />;
  return <StaffGate>{children}</StaffGate>;
}

/* Vérifie que l'utilisateur connecté est bien rattaché au personnel.

   ── LE TRÔNE RESTE AU TRÔNE — 31 août 2026 ────────────────────────
   « Tout est très confus. Le Trône reste au Trône, Ma Couronne sur Ma
   Couronne. Que les comptes ne se mélangent pas » (Yéman).

   Une cliente qui arrivait ici lisait « votre compte n'est pas encore rattaché
   au personnel, un souverain doit vous autoriser ». C'est faux et c'est
   dangereux : elle n'a rien à faire rattacher, et cette phrase invitait le
   souverain à lui ouvrir l'ERP entier depuis « Comptes en attente ».

   La porte la reconnaît donc et la raccompagne chez elle. Les deux preuves,
   la même qu'à l'écran des accès : la marque posée à l'inscription, et la
   fiche cliente.

   ── UNE SEULE PORTE, UN SEUL PAS — 18 décembre 2026 ─────────────────
   « J'ai deux différentes étapes de vérification : vérification d'accès,
   puis la Maison vous reconnaît. J'aimerais que ce soit one step, et que
   ce soit instantané, dans la base de données, sans appel à un tiers »
   (Yéman).

   Il n'y a jamais eu de tiers : la porte lit la table `staff` de la Maison,
   et la matrice des accès à côté. Mais elle lisait la fiche DEUX FOIS (ici,
   puis `useMaTete` derrière, en redemandant d'abord « qui est connecté ? »
   au serveur d'authentification), et le Trône attendait ensuite la matrice
   sur son propre écran. Deux écrans, quatre allers-retours en série.

   Désormais : UNE lecture de la fiche, partagée (`demandeLaTete`), lancée
   EN MÊME TEMPS que la descente de la matrice ; la porte attend les deux et
   ouvre — le Trône n'a plus rien à attendre. Et sur un appareil qui connaît
   déjà la personne (sa tête gardée, moins de 7 jours, et la matrice sur
   l'appareil), elle n'attend RIEN : le Trône s'ouvre tout de suite, le
   serveur confirme en fond, et la porte se referme s'il dit autre chose. */
function StaffGate({ children }: { children: ReactNode }) {
  const { session, horsLigne } = useAuth();
  /* QUATRE RÉPONSES, PAS TROIS — 14 septembre 2026. « Vérification de vos
     accès… » et le Trône n'en sortait plus : la lecture avait été emportée
     par un `ERR_NETWORK_CHANGED`, la promesse rejetée n'a jamais traversé le
     `then`, et l'état est resté « je cherche » pour toujours.

     UNE PANNE NE SE CONFOND PAS AVEC UN REFUS. La dire « refus » aurait mis
     un souverain dehors avec un écran lui expliquant qu'il attend son
     autorisation ; la taire fige la porte. Elle se dit, elle se réessaie
     toute seule, et elle ne ferme rien. */
  const uid = session?.user?.id ?? '';
  /* L'APPAREIL QUI VOUS CONNAÎT OUVRE TOUT DE SUITE (18 décembre 2026). */
  const connueIci = (): boolean => entreeSansAttendre({
    teteGardee: !!teteGardee<Staff>(uid), matriceSurLAppareil: matriceSurLAppareil(), horsLigne: !!horsLigne,
  });
  const [state, setState] = useState<'loading' | 'ok' | 'denied' | 'panne' | 'bienvenue'>(() => (connueIci() ? 'ok' : 'loading'));
  const [raison, setRaison] = useState('');
  const [essai, setEssai] = useState(0);
  /* COMBIEN DE FOIS LA PORTE A ÉCHOUÉ, et combien de temps elle a mis.
     Le premier ratage ne justifie pas un écran d'alerte : sur un téléphone, la
     première requête paie la connexion à froid, et la suivante passe. Le
     compte sert à ne pas crier trop tôt ; la durée sert à savoir, la prochaine
     fois, si c'est le réseau qui est lent ou la Maison qui ne répond pas. */
  const [pannes, setPannes] = useState(0);
  const [duree, setDuree] = useState(0);
  /* CE QUE LA PLACE PRÉPARÉE A RÉPONDU, pour pouvoir la nommer à l'écran. */
  const [accueil, setAccueil] = useState<{ nom: string; role: string }>({ nom: '', role: '' });
  const [clients] = useClients();
  const estCliente = origineDeLaSession(session) === 'couronne'
    || (!!uid && clients.some((c) => c.id === uid || c.authUserId === uid));

  /* LA PLACE PRÉPARÉE, DEMANDÉE UNE SEULE FOIS — 22 septembre 2026.

     Quand la lecture du personnel ne rend rien, la porte ne conclut plus tout
     de suite à l'attente : elle demande au serveur si une fiche attend cette
     adresse. Le navigateur ne décide de rien, c'est 0109 qui tranche, et il
     n'ouvre que sur une invitation fraîche préparée par la direction.

     UNE CLIENTE N'EST PAS CONCERNÉE : elle n'a pas de place à l'atelier, et
     lui poser la question reviendrait à lui laisser croire le contraire.

     Une seule tentative par session : sans ce verrou, un réseau qui cligne
     relancerait la demande à chaque réessai de la porte. */
  useEffect(() => {
    let alive = true;
    /* CONNUE ICI : ouverte, et la lecture part quand même, en fond. Sa
       réponse fait foi — y compris « ce n'est plus du personnel », qui ferme.
       Hors ligne (4 octobre 2026), c'est la même règle : la tête gardée
       ouvre, la lecture reviendra avec le réseau. */
    if (connueIci()) setState('ok');
    else if (!horsLigne) setState('loading');
    const depart = Date.now();
    /* UNE LECTURE, PARTAGÉE, AVEC L'IDENTIFIANT QU'ON A DÉJÀ (`demandeLaTete`),
       ET LA MATRICE EN MÊME TEMPS : la porte n'ouvre qu'avec les deux, pour
       que le Trône n'ait plus rien à attendre derrière elle. La descente de
       la matrice se tient toujours, au pire au bout de 5 s (`sync.ts`). */
    void Promise.all([demandeLaTete(uid), quandDocumentDescendu('mnd_staff_access')])
      .then(async ([s]) => {
        if (!alive) return;
        if (s) { setState('ok'); return; }
        if (origineDeLaSession(session) === 'couronne') { setState('denied'); return; }
        const r = await rattacherMonCompte();
        if (!alive) return;
        if (r.statut !== 'entree') { setState('denied'); return; }
        /* La fiche vient de naître : ce qu'on savait (« personne ») ne vaut
           plus, le Trône relira en entrant. */
        oublieLaTeteSue();
        setAccueil({ nom: (r.nom ?? '').trim(), role: (r.role ?? '').trim() });
        setState('bienvenue');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        /* SANS RÉSEAU, LA PORTE S'OUVRE SUR LA TÊTE GARDÉE — 4 octobre 2026
           (`shared/hors-ligne`) : la dernière connexion en ligne de CETTE
           personne date de moins de 7 jours. Le Trône s'ouvre, la pastille dit
           « Hors ligne », et les gestes attendent le réseau dans leur file. */
        if (e instanceof PanneDAcces && teteGardee(uid)) { setState('ok'); return; }
        setRaison(e instanceof PanneDAcces ? e.raison : String((e as { message?: string })?.message ?? e));
        setDuree(Math.round((Date.now() - depart) / 1000));
        setPannes((n) => n + 1);
        setState('panne');
      });
    return () => {
      alive = false;
    };
  }, [uid, essai]);

  /* ELLE SE RELÈVE TOUTE SEULE. Un réseau qui cligne ne doit pas demander un
     geste : on redemande, de plus en plus espacé, et le bouton n'est là que
     pour qui ne veut pas attendre. */
  useEffect(() => {
    if (state !== 'panne') return undefined;
    /* LE PREMIER RATAGE SE RETENTE TOUT DE SUITE. Il coûte le plus souvent la
       connexion à froid du téléphone ; une seconde et demie suffit, là où le
       palier de départ à deux secondes puis quatre allongeait l'attente sans
       rien y gagner. Ensuite seulement, on espace. */
    const attente = essai === 0 ? 1500 : Math.min(30_000, 3000 * 2 ** Math.min(essai - 1, 3));
    const t = window.setTimeout(() => setEssai((n) => n + 1), attente);
    return () => window.clearTimeout(t);
  }, [state, essai]);

  /* LE SEUL ÉCRAN D'ATTENTE, le même que celui du Trône (18 décembre 2026). */
  if (state === 'loading') return <AttenteDeLaMaison />;
  /* UN PREMIER RATAGE NE SE CRIE PAS — 25 septembre 2026. « Le message revient
     trois ou quatre fois avant que ça me connecte » (Yéman). L'écran d'alerte
     partait dès la première seconde de silence, alors que la porte allait
     réessayer d'elle-même et passer. On garde l'attente, en disant qu'elle
     dure ; l'alerte ne vient qu'au second ratage, quand elle apprend enfin
     quelque chose. */
  if (state === 'panne' && pannes < 2) {
    return <AttenteDeLaMaison mot="Le réseau est lent, la Maison réessaie…" />;
  }
  if (state === 'panne') {
    return (
      <div className="tra-shell">
        <div className="tra-card">
          <Seal color="copper" size={40} />
          <div className="mnd-eyebrow" style={{ marginTop: 8 }}>La Maison n’a pas répondu</div>
          <h1 className="mnd-serif tra-title">Votre accès n’est pas en cause.</h1>
          <p className="tra-lede mnd-muted">
            La connexion s’est interrompue pendant la vérification. Ce n’est ni un refus ni une
            porte fermée : le Trône redemande tout seul, de plus en plus espacé.
            {raison ? <> Ce que le réseau a dit : <b>{raison}</b>.</> : null}
            {duree ? <> La vérification a duré <b>{duree} s</b> avant d’abandonner.</> : null}
          </p>
          <Button variant="copper" onClick={() => setEssai((n) => n + 1)} className="tra-submit">
            Réessayer maintenant
          </Button>
          <Button variant="ghost" onClick={() => void signOut()} className="tra-submit">
            Se déconnecter
          </Button>
        </div>
      </div>
    );
  }
  if (state === 'denied' && estCliente) {
    return (
      <div className="tra-shell">
        <div className="tra-card">
          <Seal color="copper" size={40} />
          <div className="mnd-eyebrow" style={{ marginTop: 8 }}>Ce n'est pas votre porte</div>
          <h1 className="mnd-serif tra-title">Votre espace est Ma Couronne.</h1>
          <p className="tra-lede mnd-muted">
            Ce compte est celui d'une cliente de la Maison. Le Trône est l'atelier, réservé à
            l'équipe. Vos rendez-vous, votre suivi et votre formule vous attendent dans
            Ma Couronne, avec ce même compte.
          </p>
          <a className="tra-submit mnd-btn mnd-btn--copper" href="/couronne/" style={{ textDecoration: 'none', textAlign: 'center' }}>
            Ouvrir Ma Couronne
          </a>
          <Button variant="ghost" onClick={() => void signOut()} className="tra-submit">
            Se déconnecter
          </Button>
        </div>
      </div>
    );
  }
  /* ELLE ÉTAIT ATTENDUE — 22 septembre 2026. Le seul endroit où une recrue
     mesure qu'on lui avait préparé sa place. L'écran la nomme, dit ce qu'elle
     devient, et ouvre : trois choses que l'entre-deux ne disait pas. */
  if (state === 'bienvenue') {
    const prenom = accueil.nom.split(/\s+/)[0] ?? '';
    return (
      <div className="tra-shell">
        <div className="tra-card">
          <Seal color="copper" size={40} />
          <div className="mnd-eyebrow" style={{ marginTop: 8 }}>Votre place était prête</div>
          <h1 className="mnd-serif tra-title">
            {prenom ? `Bienvenue ${prenom}.` : 'Bienvenue.'}
          </h1>
          <p className="tra-lede mnd-muted">
            Vous entrez comme {accueil.role === 'gerant' ? 'gérante' : 'maîtresse'}. Vos écrans sont
            ouverts et votre fiche vous attend.
          </p>
          <Button variant="copper" onClick={() => setState('ok')} className="tra-submit">
            Entrer dans Le Trône
          </Button>
        </div>
      </div>
    );
  }
  /* L'ATTENTE SE DIT, ELLE NE SE SUBIT PLUS — 22 septembre 2026. L'ancien
     texte laissait la personne devant une porte muette : elle recommençait,
     croyait s'être trompée, et appelait. Il dit maintenant ce qui se passe,
     qui agit, et ce qu'elle peut faire d'ici là. */
  if (state === 'denied') {
    return (
      <div className="tra-shell">
        <div className="tra-card">
          <Seal color="copper" size={40} />
          <div className="mnd-eyebrow" style={{ marginTop: 8 }}>Accès en attente</div>
          <h1 className="mnd-serif tra-title">Votre compte est créé.</h1>
          <p className="tra-lede mnd-muted">
            Votre adresse est confirmée, et il n'y a rien à recommencer. La direction doit
            encore vous rattacher à votre fiche pour ouvrir vos écrans.
          </p>
          <p className="tra-lede mnd-muted">
            Si l'on vous avait indiqué une adresse à utiliser, vérifiez que c'est bien
            celle-ci : <b>{session?.user?.email ?? ''}</b>. Une autre adresse laisse votre
            place inoccupée. Prévenez la Maison, le rattachement prend un instant.
          </p>
          <Button variant="ghost" onClick={() => void signOut()} className="tra-submit">
            Se déconnecter
          </Button>
        </div>
      </div>
    );
  }
  /* ENTRER PAR L'EMPREINTE (16 octobre 2026) : la garde se tient entre la
     porte et le Trône (le compte mémorisé, le verrou, la proposition). */
  return <GardeDeLEmpreinte>{children}</GardeDeLEmpreinte>;
}

/* 'oubli' → demande d'un code ; 'oubli-code' → code + nouveau mot de passe.
   Les deux sont sur le même écran à dessein : vérifier le code ouvre déjà la
   session, donc le gate retirerait l'écran avant la saisie du mot de passe.
   Les deux appels s'enchaînent dans une seule soumission. */
/* `inscription-code` : le gabarit Supabase envoie un CODE, pas un lien —
   voir `verifyInscription`. La porte le prend là où il arrive. */
/* `inscription` : créer son compte d'équipe, qui attend ensuite d'être
   rattaché au personnel. Le mode s'appelait `fondation` jusqu'au
   17 novembre 2026, du temps où le premier compte fondait la Maison ; plus
   rien ne se fonde ici, et le champ « Votre nom » qui servait à nommer le
   fondateur est parti avec. */
type Mode = 'connexion' | 'inscription' | 'oubli' | 'oubli-code' | 'inscription-code';

function Login() {
  const [mode, setMode] = useState<Mode>('connexion');
  /* LE COMPTE DONT L'APPAREIL SE SOUVIENT (16 octobre 2026, comme BIIC) : le
     prénom et l'e-mail masqué ; « Changer » l'oublie. Avec l'empreinte
     activée ici, un doigt suffit. */
  const [compte, setCompte] = useState(() => compteMemorise());
  const [email, setEmail] = useState(() => compteMemorise()?.email ?? '');
  const empreinteIci = !!compte && !!empreinteDeLAppareil(compte.uid);
  const entreParLEmpreinteIci = async () => {
    setBusy(true); setError(null); setNotice(null);
    const r = await entreParLEmpreinte({ sessionGardee: false });
    setBusy(false);
    if (!r.ok) { if (r.retiree && compte) oublieLEmpreinte(compte.uid); setError(r.erreur); }
  };
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /* L'ATTENTE AVANT DE RENVOYER — 21 septembre 2026. « Quand je ne reçois pas
     le code, avoir un bouton qui me permet de renvoyer le code » (Yéman). Le
     serveur refuse deux envois trop rapprochés : le bouton le dit et compte,
     au lieu de laisser cliquer dans le vide. */
  const [attente, setAttente] = useState(0);

  useEffect(() => {
    if (attente <= 0) return;
    const t = window.setInterval(() => setAttente((n) => (n > 0 ? n - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [attente > 0]);

  /* Envoi d'un code. On n'indique jamais si le compte existe. */
  const askReset = async () => {
    await startPasswordReset(email);
    setCode('');
    setPassword('');
    setMode('oubli-code');
    setNotice('Si ce compte existe, un code à 6 chiffres vient de partir. Vérifiez vos indésirables.');
  };

  /* RENVOYER LE CODE, selon la porte où l'on se tient : la confirmation
     d'inscription, ou le mot de passe oublié. */
  const renvoieLeCode = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'inscription-code') {
        await renvoyerLaConfirmation(email);
        setNotice('Un nouveau code vient de partir. Vérifiez aussi vos indésirables.');
      } else {
        await askReset();
      }
      setAttente(ATTENTE_ENTRE_RENVOIS);
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      const dans = secondesAvantRenvoi(m);
      if (dans > 0) { setAttente(dans); setError(`Un code vient déjà de partir. Réessayez dans ${dans} secondes.`); }
      else setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'oubli') {
        await askReset();
      } else if (mode === 'oubli-code') {
        if (code.trim().length < 6) {
          setError('Saisissez le code à 6 chiffres reçu par e-mail.');
          return;
        }
        await verifyPasswordReset(email, code.trim());
        await updatePassword(password);
        // La session est ouverte : le gate vérifie le rattachement et laisse entrer.
      } else if (mode === 'inscription-code') {
        if (code.trim().length < 6) {
          setError('Saisissez le code à 6 chiffres reçu par e-mail.');
          return;
        }
        await verifyInscription(email, code.trim());
        /* La session s'ouvre : le gate vérifie le rattachement et dit la
           suite — entrée pour le personnel, attente pour les autres. */
      } else if (mode === 'inscription') {
        const { needsConfirmation } = await signUpEmail(email, password);
        if (needsConfirmation) {
          /* ON NE RENVOIE PLUS VERS UNE PORTE CLOSE — 31 août 2026. L'écran
             disait « confirmez votre e-mail, puis connectez-vous » et
             ramenait à la connexion : or l'e-mail porte un CODE, qui n'avait
             nulle part où être saisi. Le compte existait, le code arrivait,
             et la porte restait fermée. */
          setNotice('Compte créé. Saisissez le code à 6 chiffres reçu par e-mail.');
          setMode('inscription-code');
        }
        /* Sinon, la session s'ouvre tout de suite : le gate vérifie le
           rattachement et dit la suite, la place préparée ou l'attente. Un
           compte tout juste créé n'entre plus d'office (17 novembre 2026). */
      } else {
        noteUneEntree();
        await signInEmail(email, password);
      }
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tra-shell">
      <form className="tra-card" onSubmit={submit}>
        <div className="tra-head">
          <Seal color="copper" size={40} />
          <div>
            <div className="mnd-eyebrow">Le Trône</div>
            <h1 className="mnd-serif tra-title">{maisonNom()}</h1>
          </div>
        </div>

        <p className="tra-lede mnd-muted">
          {mode === 'connexion'
            ? (compte?.prenom ? `Bon retour, ${compte.prenom}.` : 'Entrez dans la salle du conseil.')
            : mode === 'inscription'
            /* LE BOUTON MENTAIT AUX SUIVANTS — 31 août 2026. Il n'y avait
               qu'une fondation ; les comptes d'après attendaient d'être
               autorisés, et la phrase le disait pour qu'une collègue ne croie
               pas devenir souveraine, ni une cliente devoir passer par là.
               PLUS AUCUNE FONDATION ICI — 17 novembre 2026 (audit du
               4 novembre) : tout compte créé à cette porte n'ouvre le Trône
               qu'une fois rattaché à une fiche du personnel, le premier comme
               les autres (la place préparée par la direction, 0109, ou un
               souverain dans « Accès & rôles »). La phrase ne promet donc plus
               rien au « tout premier » ; elle dit ce qui ouvre le compte, avec
               les mots de l'écran d'attente, et renvoie la cliente chez elle. */
            ? 'Créez votre compte d’équipe : il s’ouvre une fois rattaché à votre fiche par la direction. Vous êtes cliente ? C’est dans Ma Couronne.'
            : mode === 'oubli'
            ? 'Indiquez votre e-mail : la Maison vous envoie un code à 6 chiffres.'
            : mode === 'inscription-code'
            ? 'Votre compte est créé. Saisissez le code à 6 chiffres reçu par e-mail pour confirmer votre adresse.'
            : 'Saisissez le code reçu, puis choisissez votre nouveau mot de passe.'}
        </p>

        {mode === 'connexion' && compte && (
          <CompteReconnu compte={compte} action={(
            <button type="button" className="tra-compte__changer"
              onClick={() => { oublieLeCompte(); setCompte(null); setEmail(''); setError(null); }}>Changer</button>
          )} />
        )}

        {mode !== 'oubli-code' && mode !== 'inscription-code' && !(mode === 'connexion' && compte) && (
          <Field label="E-mail">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
        )}

        {(mode === 'oubli-code' || mode === 'inscription-code') && (
          <Field label="Code reçu par e-mail">
            <Input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              required
              inputMode="numeric"
              maxLength={6}
              placeholder="6 chiffres"
              autoComplete="one-time-code"
            />
          </Field>
        )}

        {/* À la confirmation, le mot de passe est DÉJÀ choisi : le redemander
            ferait croire qu'on peut en changer, et l'écran mentirait. */}
        {mode !== 'oubli' && mode !== 'inscription-code' && (
          <Field label={mode === 'oubli-code' ? 'Nouveau mot de passe' : 'Mot de passe'}>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === 'connexion' ? 'current-password' : 'new-password'}
            />
          </Field>
        )}

        {error && <div className="tra-error">{error}</div>}
        {notice && <div className="tra-notice">{notice}</div>}

        <Button type="submit" disabled={busy} size="lg" className="tra-submit">
          {busy ? 'Un instant…'
            : mode === 'connexion' ? 'Se connecter'
            /* LE BOUTON DISAIT ENCORE « FONDER LA MAISON » — 31 août 2026.
               Le texte au-dessus avait été corrigé, pas lui : une collègue qui
               crée son compte croyait encore fonder quelque chose. */
            : mode === 'inscription' ? 'Créer mon compte'
            : mode === 'oubli' ? 'Envoyer le code'
            : mode === 'inscription-code' ? 'Confirmer mon adresse'
            : 'Définir le mot de passe'}
        </Button>

        {mode === 'connexion' && empreinteIci && (
          <>
            <div className="tra-ou"><span>ou</span></div>
            <BoutonEmpreinte onClick={() => void entreParLEmpreinteIci()} occupe={busy} />
          </>
        )}

        {mode === 'connexion' && (
          <button
            type="button"
            className="tra-switch"
            onClick={() => { setMode('oubli'); setPassword(''); setError(null); setNotice(null); }}
          >
            Mot de passe oublié ?
          </button>
        )}

        {(mode === 'oubli-code' || mode === 'inscription-code') && (
          <button
            type="button"
            className="tra-switch"
            disabled={busy || attente > 0}
            onClick={() => { void renvoieLeCode(); }}
          >
            {attente > 0 ? `Renvoyer le code dans ${attente} s` : 'Je n’ai rien reçu, renvoyer le code'}
          </button>
        )}

        <button
          type="button"
          className="tra-switch"
          onClick={() => {
            setMode((m) => (m === 'connexion' ? 'inscription' : 'connexion'));
            setError(null);
            setNotice(null);
          }}
        >
          {mode === 'connexion' ? 'Vous êtes de l’équipe ? Créer un compte' : 'Déjà un compte ? Se connecter'}
        </button>
      </form>
    </div>
  );
}

function messageFor(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err);
  /* UNE ERREUR VIDE N'EST PAS UN MESSAGE — 21 septembre 2026. Quand le
     serveur de courrier refuse (adresse inexistante, identifiants refusés),
     Supabase renvoie un corps vide et l'écran affichait « {} » dans un cadre,
     que personne ne pouvait comprendre. */
  if (!m.trim() || m.trim() === '{}' || m === '[object Object]' || /^\{\s*\}$/.test(m.trim())) {
    return 'L’e-mail n’a pas pu être envoyé. Vérifiez que l’adresse existe vraiment, puis réessayez.';
  }
  if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/user already registered/i.test(m)) return 'Ce compte existe déjà, connectez-vous.';
  if (/email.*confirm/i.test(m)) return 'E-mail non confirmé. Vérifiez votre boîte.';
  if (/expired|invalid.*(token|otp)|(token|otp).*invalid/i.test(m))
    return 'Code invalide ou expiré, demandez-en un nouveau.';
  if (/should be different|same.*password/i.test(m))
    return 'Choisissez un mot de passe différent de l’ancien.';
  if (/rate limit|too many/i.test(m)) return 'Trop de tentatives, patientez quelques minutes.';
  if (/sending|smtp|500|unexpected/i.test(m))
    return 'L’envoi de l’e-mail a échoué côté maison, réessayez dans un instant.';
  return m;
}
