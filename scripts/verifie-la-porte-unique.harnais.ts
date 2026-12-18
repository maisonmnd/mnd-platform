/* LA PORTE UNIQUE, ÉPROUVÉE — 18 décembre 2026.

   « Lorsque j'essaie de me connecter au Trône, j'ai deux différentes étapes
   de vérification : vérification d'accès, et la Maison vous reconnaît.
   J'aimerais que ce soit one step, et que ce soit instantané, dans la base
   de données, sans appel à un tiers » (Yéman).

   Il n'y a jamais eu de tiers, mais il y avait DEUX lectures de la même
   fiche (la seconde précédée d'un « qui est connecté ? » au serveur
   d'authentification), DEUX écrans d'attente dessinés par deux fichiers, et
   la session du tiroir ne servait qu'hors ligne. Ce harnais tient les trois
   règles qui les remplacent :

     ① UNE SEULE LECTURE, partagée : la porte et les écrans attendent la même
        promesse, avec l'identifiant qu'on a déjà ;
     ② UNE SEULE ATTENTE : la porte attend la fiche ET la matrice ensemble,
        puis ouvre ; le Trône n'a plus rien à attendre, et les deux fichiers
        dessinent le même écran ;
     ③ L'APPAREIL QUI VOUS CONNAÎT OUVRE TOUT DE SUITE : session et tête
        gardées, matrice sur l'appareil → aucune attente ; le serveur confirme
        en fond.

   Lancer : node scripts/verifie-la-porte-unique.mjs */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { demandeLaTete, entreeSansAttendre, oublieLaTeteSue, matriceSurLAppareil } from '../src/shared/auth';

let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom} → ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

const racine = process.cwd();
/* Les commentaires sont ôtés AVANT de lire : une phrase qui parle d'un appel
   ne prouve pas qu'on le fait. */
const code = (f: string) => readFileSync(path.join(racine, f), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const auth = code('src/shared/auth.ts');
const gate = code('src/apps/trone/auth/AuthGate.tsx');
const shell = code('src/apps/trone/shell/Shell.tsx');
const attente = code('src/apps/trone/shell/AttenteDeLaMaison.tsx');

/* ── ① UNE SEULE LECTURE ─────────────────────────────────────────────── */
console.log('\n① Une seule lecture, partagée');
const p1 = demandeLaTete('u1');
const p2 = demandeLaTete('u1');
dit('deux demandes pour la même personne, en même temps : la même promesse', true, p1 === p2);
const p3 = demandeLaTete('u2');
dit('… une autre personne, une autre lecture', true, p3 !== p1);
dit('sans serveur, la réponse est « personne », jamais une panne', [null, null], [await p1, await p3]);
oublieLaTeteSue();
dit('oublier ce qu’on savait rend une lecture neuve', true, demandeLaTete('u1') !== p1);

const corpsDeUseMaTete = /export function useMaTete\(\)[\s\S]*?\n\}/.exec(auth)?.[0] ?? '';
dit('useMaTete passe par la lecture partagée, avec l’identifiant', true, /void demandeLaTete\(uid\)/.test(corpsDeUseMaTete));
dit('… et ne relit plus la fiche de son côté', false, /loadStaff\(/.test(corpsDeUseMaTete));
dit('la lecture partagée donne l’identifiant à loadStaff (aucun « qui est connecté ? » au serveur)', true,
  /export function demandeLaTete\(uid: string\)[\s\S]*?loadStaff\(uid\)/.test(auth));
dit('la porte passe par la même lecture', true, /demandeLaTete\(uid\)/.test(gate));
dit('… et n’appelle plus loadStaff elle-même', false, /loadStaff\(/.test(gate));
dit('la place préparée, une fois rattachée, fait oublier le « personne » su', true,
  /if \(r\.statut !== 'entree'\) \{ setState\('denied'\); return; \}\s*oublieLaTeteSue\(\);/.test(gate));

/* ── ② UNE SEULE ATTENTE ─────────────────────────────────────────────── */
console.log('\n② Une seule attente');
dit('la porte attend la fiche ET la matrice ensemble', true,
  /Promise\.all\(\[demandeLaTete\(uid\), quandDocumentDescendu\('mnd_staff_access'\)\]\)/.test(gate));
dit('… puis ouvre sur les deux', true, /\.then\(async \(\[s\]\) => \{\s*if \(!alive\) return;\s*if \(s\) \{ setState\('ok'\); return; \}/.test(gate));
dit('« Vérification de vos accès » n’existe plus', false, /Vérification de vos accès/.test(gate));
dit('la porte dessine l’écran du Trône, pas une carte à elle', [true, false],
  [/if \(state === 'loading'\) return <AttenteDeLaMaison \/>;/.test(gate), /function AuthSplash/.test(gate)]);
dit('… pour le réveil et le réseau lent aussi', [true, true],
  [/<AttenteDeLaMaison mot="La Maison s’éveille…" \/>/.test(gate), /<AttenteDeLaMaison mot="Le réseau est lent, la Maison réessaie…" \/>/.test(gate)]);
dit('le Trône dessine le même écran', true, /if \(!teteSue \|\| !matriceSue\) return <AttenteDeLaMaison \/>;/.test(shell));
dit('le mot n’est écrit qu’une fois, dans l’écran partagé', [1, 0, 0], [
  (attente.match(/Un instant, la Maison vous reconnaît\./g) ?? []).length,
  (gate.match(/Un instant, la Maison vous reconnaît\./g) ?? []).length,
  (shell.match(/Un instant, la Maison vous reconnaît\./g) ?? []).length,
]);
dit('l’écran ne paraît qu’au bout de 400 ms (rien ne clignote sur un appareil déjà venu)', true,
  /\.tr-attente__bloc \{[\s\S]*?animation: tr-attente-vient \.5s ease-out \.4s forwards;/.test(readFileSync(path.join(racine, 'src/apps/trone/trone.css'), 'utf8')));
dit('la garde de l’empreinte se tient toujours entre la porte et le Trône', true,
  /return <GardeDeLEmpreinte>\{children\}<\/GardeDeLEmpreinte>;/.test(gate));

/* ── ③ L'APPAREIL QUI VOUS CONNAÎT OUVRE TOUT DE SUITE ───────────────── */
console.log('\n③ L’appareil qui vous connaît ouvre tout de suite');
dit('tête gardée et matrice sur l’appareil : sans attendre', true,
  entreeSansAttendre({ teteGardee: true, matriceSurLAppareil: true, horsLigne: false }));
dit('tête gardée, matrice absente, en ligne : on attend (la matrice vide dirait « aucun refus »)', false,
  entreeSansAttendre({ teteGardee: true, matriceSurLAppareil: false, horsLigne: false }));
dit('tête gardée, matrice absente, HORS LIGNE : la tête suffit (rien d’autre ne viendra)', true,
  entreeSansAttendre({ teteGardee: true, matriceSurLAppareil: false, horsLigne: true }));
dit('sans tête gardée, jamais : ni avec la matrice, ni hors ligne', [false, false], [
  entreeSansAttendre({ teteGardee: false, matriceSurLAppareil: true, horsLigne: false }),
  entreeSansAttendre({ teteGardee: false, matriceSurLAppareil: true, horsLigne: true }),
]);
dit('la matrice se cherche sur l’appareil, à la clé de la surface', false, matriceSurLAppareil());
localStorage.setItem('trone::mnd_staff_access', '{}');
dit('… et s’y trouve dès qu’une synchronisation l’a posée', true, matriceSurLAppareil());
dit('la porte ouvre sur « ok » sans attendre quand l’appareil la connaît', true,
  /useState<'loading' \| 'ok' \| 'denied' \| 'panne' \| 'bienvenue'>\(\(\) => \(connueIci\(\) \? 'ok' : 'loading'\)\)/.test(gate)
  && /const connueIci = \(\): boolean => entreeSansAttendre\(\{\s*teteGardee: !!teteGardee<Staff>\(uid\), matriceSurLAppareil: matriceSurLAppareil\(\), horsLigne: !!horsLigne,\s*\}\);/.test(gate));
dit('… et la lecture part quand même ; sa réponse ferme si elle dit « personne »', true,
  /if \(connueIci\(\)\) setState\('ok'\);\s*else if \(!horsLigne\) setState\('loading'\);/.test(gate));
dit('le Trône accepte la matrice de l’appareil pour la personne qu’il connaît', true,
  /documentDescendu\('mnd_staff_access'\)\s*\|\| \(!!teteGardee\(session\?\.user\?\.id\) && matriceSurLAppareil\(\)\)/.test(shell));
dit('la session du tiroir ouvre en ligne aussi, provisoire, dès le chargement', true,
  /const sessionDeLAppareil = isRemote \? sessionGardee<Session>\(\) : null;\s*let state: AuthState = sessionDeLAppareil\s*\? \{ session: sessionDeLAppareil, loading: false, horsLigne: false, provisoire: true \}/.test(auth));
dit('une vraie session la remplace, et la rend définitive', true,
  /noteLaConnexionEnLigne\(session\.user\.id\);\s*setState\(\{ session, loading: false, horsLigne: false, provisoire: false \}\);/.test(auth));
dit('le serveur qui ne rend rien, pendant qu’on est provisoire : on sonde avant de fermer, on ne ferme pas sur un mot', true,
  /if \(!session && state\.provisoire && event !== 'SIGNED_OUT'\) \{ void ouvre\(null\); return; \}/.test(auth));
dit('la tête gardée sert en ligne comme hors ligne (useMaTete ne regarde plus horsLigne)', [true, false],
  [/const gardee = teteGardee<Staff>\(uid\);/.test(corpsDeUseMaTete), /horsLigne/.test(corpsDeUseMaTete)]);
dit('la tête se garde à chaque lecture réussie, par la lecture partagée', true,
  /export function demandeLaTete\(uid: string\)[\s\S]*?if \(s\) garderLaTete\(uid, s\);/.test(auth));

console.log(ko === 0 ? '\nLa porte est unique : un pas, et l’appareil qui vous connaît n’attend pas.' : `\n${ko} contrôle(s) en échec.`);
process.exit(ko === 0 ? 0 : 1);
