import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

/* LA SAUVEGARDE HORS DE SUPABASE, EPROUVEE (26 novembre 2026).

   « Sauvegarder hors de Supabase, et essayer une restauration » (audit du
   Trone, valide par Yeman).
     A. LE SCEAU : la paire (privee chiffree par sa phrase), la cle de
        secours (17 groupes, le controle attrape une faute), sceller puis
        rouvrir, et tout ce qui doit refuser (en-tete touche, contenu touche,
        tronque, autre cle).
     B. LE SQL : les pages par cle (simple, composee, ctid), les droits, le
        schema de restauration (colonnes generees, declencheurs APRES les
        donnees, jamais de cron, l'adresse de la Maison remplacee).
     C. L'EXPORT, de bout en bout, sur une fausse base : archive scellee,
        manifeste sans donnee personnelle, empreinte juste, rien en clair ;
        puis RELUE : chaque ligne identique, chaque fichier identique. Les
        pages avancent sans trou ni doublon ; un 5xx coupe la page en deux ;
        une panne ne laisse ni archive ni provisoire ; la garde des trente ;
        un fichier inchange ne se retelecharge pas.
     D. LA RESTAURATION : verifie (comptes, archive tronquee, compte qui
        ment), charge dans une fausse cible (refus de la Maison, refus d'une
        base non vide, ordre schema/donnees/declencheurs, comptes), le
        projet d'essai (plafond de deux, nom exige), le SQL en clair jamais
        dans OneDrive.
     E. LA CLE (le script) : rien de secret a l'ecran, jamais deux fois,
        jamais dans OneDrive.
     F. LA BASE (0261) : le geste de nuit repris de 0092 a l'identique sauf
        la garde de trois, la purge, la place rendue, la note sous RLS.
     G. LE TRONE : la ligne (date a l'heure de Cotonou, poids, plus de deux
        jours dit en clair, la tentative ratee), et son branchement.
     H. LA TACHE WINDOWS : 03:30 a Cotonou, rattrapee, jamais deux a la fois.

   `--prouve` rejoue le banc sur une copie des fichiers ou une panne est
   posee : chaque panne doit le faire crier. Rien de l'arbre partage ne
   bouge. Sortie en ASCII. */

const depot = path.resolve(import.meta.dirname, '..');
const racine = process.env.SAUVEGARDE_BANC_RACINE ?? depot;
const R = (rel) => path.join(racine, rel);
const lis = (rel) => readFileSync(R(rel), 'utf8').replace(/\r\n/g, '\n');
const importe = (rel) => import(pathToFileURL(R(rel)).href);

const COMMUN = 'scripts/sauvegarde-commun.mjs';
const EXPORT = 'scripts/sauvegarde-hors-supabase.mjs';
const RESTAURE = 'scripts/sauvegarde-restaure.mjs';
const CLE = 'scripts/sauvegarde-cle.mjs';
const TACHE = 'scripts/sauvegarde-installe-la-tache.ps1';
const SQL = 'supabase/migrations/0261_la_sauvegarde_hors_de_supabase.sql';
const SQL_0092 = 'supabase/migrations/0092_la_trace_de_la_base.sql';
const PUR = 'src/shared/sauvegarde-hors-pur.ts';
const LIGNE = 'src/apps/trone/routes/systeme/SauvegardeHorsDeSupabase.tsx';
const PARAMS = 'src/apps/trone/routes/systeme/Parametres.tsx';
const FICHIERS = [COMMUN, EXPORT, RESTAURE, CLE, TACHE, SQL, SQL_0092, PUR, LIGNE, PARAMS,
  'src/shared/calendrier.ts', 'src/shared/serie.ts', 'src/shared/photo.ts'];

const PANNES = [
  { nom: 'la garde en garde une de trop', fichier: COMMUN,
    r: [['  return archives.length > n ? archives.slice(0, archives.length - n) : [];', '  return archives.length > n + 1 ? archives.slice(0, archives.length - n - 1) : [];']] },
  { nom: 'le sceau sans donnee associee (en-tete modifiable)', fichier: COMMUN,
    r: [['  const chiffre = createCipheriv(\'aes-256-gcm\', cle, iv);\n  chiffre.setAAD(entete);', '  const chiffre = createCipheriv(\'aes-256-gcm\', cle, iv);']] },
  { nom: 'les cliches de nuit entrent dans l archive', fichier: COMMUN,
    r: [["export const TABLES_LAISSEES = ['sauvegardes_nuit'];", 'export const TABLES_LAISSEES = [];']] },
  { nom: 'la cle privee sort sans phrase', fichier: COMMUN,
    r: [["    privee: privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: String(phrase) }),", "    privee: privateKey.export({ type: 'pkcs8', format: 'pem' }),"]] },
  { nom: 'une colonne generee se reinsere', fichier: COMMUN,
    r: [['    if (c.genere) return false;\n', '']] },
  { nom: 'les taches cron reposees a la restauration', fichier: COMMUN,
    r: [['  return { avant, apres, cronsNonReposes: (schema.crons ?? []).map((c) => c.nom) };', '  for (const c of schema.crons ?? []) pose(apres, \'cron\', `select cron.schedule(${litteral(c.nom)}, ${litteral(c.quand)}, ${litteral(c.commande)})`, c.nom);\n  return { avant, apres, cronsNonReposes: [] };']] },
  { nom: 'les declencheurs avant les donnees', fichier: COMMUN,
    r: [["    pose(apres, 'declencheur', `drop trigger", "    pose(avant, 'declencheur', `drop trigger"]] },
  { nom: 'l adresse de la Maison gardee dans le projet restaure', fichier: COMMUN,
    r: [['  const r = (s) => (refSource && refCible ? String(s).split(refSource).join(refCible) : String(s));', '  const r = (s) => String(s);']] },
  { nom: 'la page s arrete a la premiere', fichier: EXPORT,
    r: [['    if (lignes.length < n) return;', '    return;']] },
  { nom: 'un 5xx fait tout tomber', fichier: EXPORT,
    r: [['      if (estTropLongue(e) && pannes < 8 && n > 1) {', '      if (false) {']] },
  /* Les clichés par morceaux et le délai de deux minutes (1er décembre 2026). */
  { nom: 'la tete du cliche reconstruit la ligne entiere (to_jsonb)', fichier: COMMUN,
    r: [['${hors}::text as hors', 'to_jsonb(x)::text as hors']] },
  { nom: 'les tables du cliche dans le desordre', fichier: COMMUN,
    r: [['order by s.i)', 'order by s.k)']] },
  { nom: 'un seul lot par cliche, sans budget', fichier: COMMUN,
    r: [['    if (lot.length && poids + o > budget) { lots.push(lot); lot = []; poids = 0; }', '    if (false) { lots.push(lot); lot = []; poids = 0; }']] },
  { nom: 'une ligne sautee entre deux tranches', fichier: EXPORT,
    r: [['        for (let de = 0; de < c.n; de += pas) {', '        for (let de = 0; de < c.n; de += pas + 1) {']] },
  { nom: 'le cliche recompose jamais compare a l empreinte', fichier: EXPORT,
    r: [["    if (texteDeSous !== null && createHash('md5')", "    if (false && createHash('md5')"]] },
  { nom: 'le delai de deux minutes pris pour une panne definitive', fichier: COMMUN,
    r: [[" || /57014|statement timeout|canceling statement/i.test(String(e?.message ?? ''))", '']] },
  { nom: 'une erreur qui ne dit pas ou', fichier: COMMUN,
    r: [['Object.assign(new Error(`${ou} : ${String(e?.message ?? e)}`)', 'Object.assign(new Error(String(e?.message ?? e))']] },
  { nom: 'la page lente ne rapetisse pas la suivante', fichier: COMMUN,
    r: [['  const parLeTemps = dureeMs > 0 ?', '  const parLeTemps = false ?']] },
  { nom: 'la boucle oublie le temps de la page', fichier: EXPORT,
    r: [['    n = pageSuivante(n, lignes.length, octets, duree);', '    n = pageSuivante(n, lignes.length, octets);']] },
  { nom: 'la panne laisse son provisoire', fichier: EXPORT,
    r: [['    rmSync(provisoire, { force: true });\n    throw Object.assign', '    throw Object.assign']] },
  { nom: 'le manifeste porte les chemins des fichiers', fichier: EXPORT,
    r: [['    bilan.stockage.blobs.push(id);', '    bilan.stockage.blobs.push(id, o.nom);']] },
  { nom: 'l elagage efface des fichiers encore cites', fichier: EXPORT,
    r: [['fichiersOrphelins(readdirSync(rangement), cites)', 'fichiersOrphelins(readdirSync(rangement), new Set())']] },
  { nom: 'un fichier inchange se retelecharge', fichier: EXPORT,
    r: [['    if (!existsSync(final)) {\n      const contenuDuFichier', '    if (true) {\n      const contenuDuFichier']] },
  { nom: 'la Maison acceptee comme cible', fichier: RESTAURE,
    r: [['  if (protegees.has(cible) && !argv.includes(DRAPEAU_DE_LA_PRODUCTION)) {', '  if (false) {']] },
  { nom: 'un compte qui ment passe la verification', fichier: RESTAURE,
    r: [["      if (x.lignes !== n) r.erreurs.push(`${q} : ${n} lignes lues, ${x.lignes} annoncées.`);\n", '']] },
  { nom: 'une archive sans fin passe la verification', fichier: RESTAURE,
    r: [["  if (!r.fin) r.erreurs.push('ligne de fin absente : archive tronquée.');\n  else {", '  if (r.fin) {']] },
  { nom: 'les cliches rechargés dans la cible', fichier: RESTAURE,
    r: [["      const laisser = (x.schema === 'public' && TABLES_LAISSEES.includes(x.nom)) || ", '      const laisser = ']] },
  { nom: 'les mots de passe jamais compares', fichier: RESTAURE,
    r: [['empreintesDesMotsDePasse = { comptes: motsDePasse.length, identiques: d?.m === locale };', 'empreintesDesMotsDePasse = { comptes: motsDePasse.length, identiques: true };']] },
  { nom: 'un lot trop gros fait tout tomber', fichier: RESTAURE,
    r: [['      if (lignes.length < 2 || !(e?.statut === 413', '      if (true || !(e?.statut === 413']] },
  { nom: 'une table absente de la cible passe en silence', fichier: RESTAURE,
    r: [['  const ecarts = absentes.map(', '  const ecarts = [].map(']] },
  { nom: 'une base non vide acceptee comme cible', fichier: RESTAURE,
    r: [['  if (Number(deja) > 0 && !surUneBaseExistante) throw', '  if (false) throw']] },
  { nom: 'le projet d essai efface sans regarder son nom', fichier: RESTAURE,
    r: [['  if (p.name !== NOM_DU_PROJET_D_ESSAI) throw', '  if (false) throw']] },
  { nom: 'un troisieme projet actif demande', fichier: RESTAURE,
    r: [['  if (memeOrg.filter(ACTIF).length >= 2) throw', '  if (memeOrg.filter(ACTIF).length >= 3) throw']] },
  { nom: 'la phrase dite a l ecran', fichier: CLE,
    r: [["  if (tiree) dis('  (La phrase a été tirée au hasard : elle n\\'est écrite que sur la fiche.)');", '  if (tiree) dis(`  phrase : ${phrase}`);']] },
  { nom: 'une cle posee se remplace', fichier: CLE,
    r: [['  if (existsSync(chemins.privee) || existsSync(chemins.publique)) {', '  if (false) {']] },
  { nom: 'la cle privee dans OneDrive', fichier: CLE,
    r: [['  if (dossiersOneDrive(env).some((o) => estSous(abs, o, path.sep))) {', '  if (false) {']] },
  { nom: 'quinze cliches gardes', fichier: SQL,
    r: [['  delete from public.sauvegardes_nuit where jour < current_date - 2;', '  delete from public.sauvegardes_nuit where jour < current_date - 14;'],
      ['delete from public.sauvegardes_nuit where jour < current_date - 2;\ncluster', 'delete from public.sauvegardes_nuit where jour < current_date - 14;\ncluster']] },
  { nom: 'la purge des traces oubliee', fichier: SQL,
    r: [["  with efface_traces as (\n    delete from public.traces\n    where fait_le < now() - interval '12 months'\n    returning 1\n  )\n  select count(*) into vieilles from efface_traces;\n", '']] },
  { nom: 'la place jamais rendue', fichier: SQL,
    r: [['cluster public.sauvegardes_nuit using sauvegardes_nuit_pkey;\n', '']] },
  { nom: 'la note sans RLS', fichier: SQL,
    r: [['alter table public.sauvegardes_hors_supabase enable row level security;\n', '']] },
  { nom: 'le retard dit au bout de vingt jours', fichier: PUR,
    r: [['export const SAUVEGARDE_EN_RETARD_APRES_MS = 2 * 86_400_000;', 'export const SAUVEGARDE_EN_RETARD_APRES_MS = 20 * 86_400_000;']] },
  { nom: 'la tentative ratee tue', fichier: PUR,
    r: [["  const echec = rate ? ` La tentative du ${quandLisible(tentative!.quand!)} a échoué.` : '';", "  const echec = '';"]] },
  { nom: 'la date a l heure du poste', fichier: PUR,
    r: [['const quandLisible = (iso: string): string => `${jourAn(momentDuSalon(instant(iso)).jour)} à ${heureDuSalon(iso)}`;', 'const quandLisible = (iso: string): string => `${jourAn(iso.slice(0, 10))} à ${new Date(iso).getHours()}:${String(new Date(iso).getMinutes()).padStart(2, \'0\')}`;']] },
  { nom: 'la ligne absente des Parametres', fichier: PARAMS,
    r: [['      <LigneDeLaSauvegardeHors />\n', '']] },
  { nom: 'le verrou d une sauvegarde tuee bloque trois heures', fichier: EXPORT,
    r: [['3 * 3_600_000 && vitEncore(pid)', '3 * 3_600_000']] },
  { nom: 'la tache une seule fois par jour', fichier: TACHE,
    r: [['-RepetitionInterval (New-TimeSpan -Hours 1)', '-RepetitionInterval (New-TimeSpan -Hours 24)']] },
  { nom: 'la tache sans rattrapage', fichier: TACHE,
    r: [['New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries', 'New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries']] },
  { nom: 'la tache a l heure du poste', fichier: TACHE,
    r: [['$declencheur = New-ScheduledTaskTrigger -Daily -At $auPoste', '$declencheur = New-ScheduledTaskTrigger -Daily -At $HeureDeCotonou']] },
];

/* ══ LE HARNAIS ═══════════════════════════════════════════════════════ */

const ascii = (s) => String(s).replace(/[«»]/g, '"').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '?');
let ko = 0;
let vus = 0;
const dit = (nom, ok, detail) => {
  vus++;
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${ascii(nom)}${ok || detail === undefined ? '' : ` -> ${ascii(typeof detail === 'string' ? detail : JSON.stringify(detail))}`}`);
};
const egal = (nom, attendu, obtenu) => dit(nom, JSON.stringify(attendu) === JSON.stringify(obtenu), { attendu, obtenu });
const leve = async (fn) => { try { await fn(); return null; } catch (e) { return String(e?.message ?? e); } };

const banc = mkdtempSync(path.join(tmpdir(), 'verifie-sauvegarde-hors-'));
const sous = (...p) => {
  const d = path.join(banc, ...p);
  mkdirSync(d, { recursive: true });
  return d;
};

async function harnais() {
  const C = await importe(COMMUN);
  const E = await importe(EXPORT);
  const Rs = await importe(RESTAURE);
  const K = await importe(CLE);

  /* ══ A. LE SCEAU ═══════════════════════════════════════════════════ */
  const PHRASE = 'une phrase de banc assez longue';
  const paire = C.genereLaPaire(PHRASE);
  const pub = C.clePubliqueDe(paire.publique);
  const priv = C.clePriveeDepuisPem(paire.privee, PHRASE);
  dit('A1 la cle privee sort chiffree par sa phrase', paire.privee.includes('ENCRYPTED PRIVATE KEY'));
  dit('A2 une mauvaise phrase ne l ouvre pas', !!(await leve(() => C.clePriveeDepuisPem(paire.privee, 'pas la bonne phrase'))));
  dit('A3 une phrase trop courte est refusee', !!(await leve(() => C.genereLaPaire('courte'))));
  egal('A4 la cle de secours : 17 groupes de 4', [17, true], [paire.secours.split(' ').length, paire.secours.split(' ').every((g) => /^[0-9a-f]{4}$/.test(g))]);
  egal('A5 la cle de secours rouvre la meme cle', paire.empreinte, C.empreinte(C.clePubliqueDe(C.lisLaCleDeSecours(paire.secours).export({ type: 'pkcs8', format: 'pem' }))));
  const faute = paire.secours.replace(/^(.)/, (c) => (c === 'a' ? 'b' : 'a'));
  dit('A6 une faute de recopie est attrapee par le controle', /mal recopi/.test(await leve(() => C.lisLaCleDeSecours(faute)) ?? ''));
  const secret = randomBytes(5000);
  const bloc = C.scelleUnBloc(pub, secret);
  dit('A7 sceller puis rouvrir rend le meme contenu', C.ouvreUnBloc(bloc, priv).equals(secret));
  const enTeteTouchee = Buffer.from(bloc);
  const i = enTeteTouchee.indexOf(Buffer.from('"cree":"')) + 9;
  enTeteTouchee[i] = enTeteTouchee[i] === 0x31 ? 0x32 : 0x31;
  dit('A8 un en-tete touche ne s ouvre plus', !!(await leve(() => C.ouvreUnBloc(enTeteTouchee, priv))));
  const contenuTouche = Buffer.from(bloc);
  contenuTouche[contenuTouche.length - 100] ^= 1;
  dit('A9 un contenu touche ne s ouvre plus', !!(await leve(() => C.ouvreUnBloc(contenuTouche, priv))));
  dit('A10 un fichier tronque ne s ouvre plus', !!(await leve(() => C.ouvreUnBloc(bloc.subarray(0, bloc.length - 3), priv))));
  const autre = C.genereLaPaire('une autre phrase assez longue');
  dit('A11 une autre cle est reconnue et refusee', /autre cl/.test(await leve(() => C.ouvreUnBloc(bloc, C.clePriveeDepuisPem(autre.privee, 'une autre phrase assez longue'))) ?? ''));
  dit('A12 la tache de nuit ne tient que la publique (elle ne sait pas rouvrir)', !!(await leve(() => C.ouvreUnBloc(bloc, pub))));

  /* ══ B. LE SQL ═════════════════════════════════════════════════════ */
  const p1 = C.requeteDePage({ schema: 'public', nom: 'clients', cle: [{ nom: 'id', type: 'text' }], apres: null, n: 500 });
  dit('B1 la premiere page : par la cle, sans condition', p1.includes('order by x."id"') && !p1.includes('where') && p1.endsWith('limit 500') && p1.includes('to_jsonb(x)::text as r'));
  const p2 = C.requeteDePage({ schema: 'public', nom: 'clients', cle: [{ nom: 'id', type: 'text' }], apres: ["l'id"], n: 10 });
  dit('B2 la suivante : apres la derniere cle, apostrophe doublee', p2.includes(`where x."id" > 'l''id'::text`));
  const p3 = C.requeteDePage({ schema: 'public', nom: 'staff_branches', cle: [{ nom: 'a', type: 'bigint' }, { nom: 'b', type: 'text' }], apres: ['1', 'z'], n: 10 });
  dit('B3 une cle composee avance en ligne', p3.includes(`where (x."a", x."b") > ('1'::bigint, 'z'::text)`) && p3.includes('order by x."a", x."b"'));
  const p4 = C.requeteDePage({ schema: 'public', nom: 'repli_x', cle: [], apres: ['(0,5)'], n: 10 });
  dit('B4 une table sans cle avance par ctid', p4.includes(`where x.ctid > '(0,5)'::tid`) && p4.includes('order by x.ctid'));
  dit('B5 un nom de table a majuscule reste entre guillemets', C.requeteDePage({ schema: 'public', nom: 'MND', cle: [{ nom: 'id', type: 'bigint' }], n: 1 }).includes('from "public"."MND" x'));
  egal('B6 un cliche de nuit (16 Mo) se lit une ligne a la fois', 1, C.premierePage({ octets: 92_000_000, estime: 15 }));
  egal('B7 une table jamais analysee commence a 500', 500, C.premierePage({ octets: 0, estime: 0 }));
  egal('B8 la page suivante vise six megaoctets, bornee', [12582, 20000, 1], [C.pageSuivante(100, 100, 50_000), C.pageSuivante(100, 100, 100), C.pageSuivante(5, 5, 90_000_000)]);
  dit('B9 la liste des tables prend les comptes de connexion', C.REQUETE_DES_TABLES.includes("c.relname in ('users', 'identities')") && C.REQUETE_DES_TABLES.includes("when c.relname = 'users' then 1"));
  egal('B10 les cliches de nuit restent hors de l archive', ['sauvegardes_nuit'], C.TABLES_LAISSEES);
  dit('B11 la note : deux identifiants seulement', !!(await leve(() => C.requeteDeLaNote('autre', {}))) && C.requeteDeLaNote('derniere', { a: "l'x" }).includes('insert into public.sauvegardes_hors_supabase'));
  egal('B12 les droits d une fonction reproduits (0065 revoque)', [
    'revoke all on function public.f() from public, anon, authenticated, service_role',
    'grant execute on function public.f() to "service_role"',
  ], C.droitsDeFonction('public.f()', ['postgres=X/postgres', 'service_role=X/postgres']));
  egal('B13 une ACL vide garde le defaut', [], C.droitsDeFonction('public.f()', null));
  egal('B14 les droits d une table, PUBLIC compris', [
    'revoke all on table t from public, anon, authenticated, service_role',
    'grant select on table t to public',
    'grant insert, select on table t to "anon"',
  ], C.droitsDeTable('t', ['postgres=arwdDxtm/postgres', '=r/postgres', 'anon=ar/postgres']));

  const REF = 'abcdefghijklmnopqrst';
  const CIBLE = 'zyxwvutsrqponmlkjihg';
  const schema = {
    version: '17.6',
    extensions: [{ nom: 'pg_net', schema: 'extensions' }],
    enums: [],
    sequences: [{ nom: 'traces_id_seq', type: 'bigint', debut: '1', pas: '1', min: '1', max: '9223372036854775807', cycle: false, derniere: '42', identite: false, proprietaire: 'traces.id' }],
    tables: [
      { nom: 'clients', rls: true, rlsForcee: false, acl: null,
        colonnes: [{ nom: 'id', type: 'text', nonNul: true }, { nom: 'branch_id', type: 'text' }, { nom: 'data', type: 'jsonb', nonNul: true, defaut: "'{}'::jsonb" }],
        contraintes: [{ nom: 'clients_pkey', genre: 'p', def: 'PRIMARY KEY (id)' }],
        index: ['CREATE INDEX clients_branche ON public.clients USING btree (branch_id)'] },
      { nom: 'composite', rls: true, acl: null,
        colonnes: [{ nom: 'a', type: 'bigint', nonNul: true }, { nom: 'b', type: 'text', nonNul: true }, { nom: 'double', type: 'bigint', genere: 's', defaut: '(a * 2)' }],
        contraintes: [{ nom: 'composite_pkey', genre: 'p', def: 'PRIMARY KEY (a, b)' }, { nom: 'composite_b_fkey', genre: 'f', def: 'FOREIGN KEY (b) REFERENCES clients(id)' }], index: [] },
      { nom: 'MND', rls: false, acl: null, colonnes: [{ nom: 'id', type: 'bigint', nonNul: true, identite: 'a' }, { nom: 'x', type: 'text' }],
        contraintes: [{ nom: 'MND_pkey', genre: 'p', def: 'PRIMARY KEY (id)' }], index: [] },
      { nom: 'journal_gestes', rls: true, acl: null, colonnes: [{ nom: 'id', type: 'text', nonNul: true }, { nom: 'data', type: 'jsonb' }], contraintes: [{ nom: 'jg_pkey', genre: 'p', def: 'PRIMARY KEY (id)' }], index: [] },
      { nom: 'repli_x', rls: true, acl: null, colonnes: [{ nom: 'id', type: 'text' }, { nom: 'data', type: 'jsonb' }], contraintes: [], index: [] },
      { nom: 'sauvegardes_nuit', rls: true, acl: null, colonnes: [{ nom: 'jour', type: 'date', nonNul: true }, { nom: 'cliche', type: 'jsonb' }], contraintes: [{ nom: 'sauvegardes_nuit_pkey', genre: 'p', def: 'PRIMARY KEY (jour)' }], index: [] },
    ],
    vues: [],
    fonctions: [{ signature: 'appelle_fonction_edge(text)', acl: ['postgres=X/postgres', 'service_role=X/postgres'],
      def: `CREATE OR REPLACE FUNCTION public.appelle_fonction_edge(nom text)\n RETURNS void\n LANGUAGE sql\nAS $function$ select net.http_post('https://${REF}.supabase.co/functions/v1/' || nom) $function$\n` }],
    declencheurs: [{ schema: 'public', table: 'clients', nom: 'trace_le_geste', def: 'CREATE TRIGGER trace_le_geste AFTER INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION trace()', actif: 'O' }],
    politiques: [{ schema: 'public', table: 'clients', nom: 'staff_lit', permissive: 'PERMISSIVE', roles: ['authenticated'], commande: 'SELECT', using: 'is_staff()', check: null }],
    publication: [{ schema: 'public', table: 'clients' }],
    crons: [{ nom: 'envois-partent', quand: '* * * * *', commande: "select public.appelle_fonction_edge('envois-partent')", actif: true }],
  };
  const ddl = C.ddlDeRestauration(schema, { refSource: REF, refCible: CIBLE });
  const tout = [...ddl.avant, ...ddl.apres].map((x) => x.sql).join('\n');
  dit('B15 une colonne generee se recree generee', ddl.avant.some((x) => x.sql.includes('"double" bigint generated always as ((a * 2)) stored')));
  dit('B16 une identite se recree identite', ddl.avant.some((x) => x.sql.includes('"id" bigint generated always as identity not null')));
  dit('B17 les cles etrangeres viennent apres les donnees', ddl.apres.some((x) => x.genre === 'cle-etrangere') && !ddl.avant.some((x) => /FOREIGN KEY/.test(x.sql)));
  dit('B18 les declencheurs viennent apres les donnees', ddl.apres.some((x) => x.genre === 'declencheur') && !ddl.avant.some((x) => /CREATE TRIGGER/i.test(x.sql)));
  dit('B19 aucune tache cron n est reposee', !/cron\./i.test(tout) && ddl.cronsNonReposes.includes('envois-partent'));
  dit('B20 l adresse de la Maison devient celle de la cible', tout.includes(`https://${CIBLE}.supabase.co`) && !tout.includes(REF));
  dit('B21 un index se repose sans doublon', ddl.apres.some((x) => x.sql.startsWith('CREATE INDEX IF NOT EXISTS clients_branche')));
  dit('B22 la RLS, la politique et la publication reviennent', /enable row level security/.test(tout) && /create policy "staff_lit" on "public"."clients" as permissive for select to "authenticated" using \(is_staff\(\)\)/.test(tout) && /supabase_realtime add table "public"."clients"/.test(tout));
  dit('B23 la sequence reprend sa valeur (bigint sans arrondi)', tout.includes("select setval('public.\"traces_id_seq\"', 42, true)") && tout.includes('maxvalue 9223372036854775807'));
  egal('B24 les colonnes a inserer : jamais une generee', ['a', 'b'], C.colonnesAInserer(schema.tables[1].colonnes, null));
  egal('B25 ni une colonne que la cible genere ou ne connait pas', ['id'], C.colonnesAInserer([{ nom: 'id' }, { nom: 'confirmed_at' }, { nom: 'vieille' }], [{ nom: 'id' }, { nom: 'confirmed_at', genere: 's' }]));
  const piege = '{"x":"$mnd0123456789ab$"}';
  const ins = C.requeteDInsertion({ schema: 'public', nom: 'MND', colonnes: ['id', 'x'], lignes: [piege], identiteToujours: true });
  const tag = /null::"public"\."MND", (\$mnd[0-9a-f]+\$)/.exec(ins)?.[1];
  dit('B26 l insertion : overriding system value, guillemet dollar sans collision', ins.includes('overriding system value') && !!tag && !piege.includes(tag) && ins.endsWith('on conflict do nothing'));
  const noms = Array.from({ length: 32 }, (_, k) => `mnd-sauvegarde-2026-10-${String(k + 1).padStart(2, '0')}-033000.mndsauv`);
  egal('B27 la garde des trente efface les deux plus vieilles', [noms[0], noms[1]], C.archivesAEffacer([...noms, 'LISEZ-MOI.txt'].reverse(), 30));
  egal('B28 garder zero garde une', 31, C.archivesAEffacer(noms, 0).length);
  const f1 = `${'a'.repeat(40)}.mndf`;
  const f2 = `${'b'.repeat(40)}.mndf`;
  egal('B29 un fichier cite reste, un orphelin part, un etranger reste', [f2], C.fichiersOrphelins([f1, f2, 'note.txt'], new Set(['a'.repeat(40)])));
  egal('B30 le nom d une archive se dit a l heure de Cotonou', 'mnd-sauvegarde-2026-11-26-033005.mndsauv', C.nomDeLArchive(Date.UTC(2026, 10, 26, 2, 30, 5)));
  const fs = (presents, configs = {}, fichiersGit = []) => ({
    existe: (f) => presents.includes(path.resolve(f)),
    lis: (f) => configs[path.resolve(f)] ?? '',
    estUnFichier: (f) => fichiersGit.includes(path.resolve(f)),
  });
  const maison = path.resolve('/u/moi');
  egal('B31 le .git vide du dossier personnel ne compte pas', null, C.depotQuiContient(path.join(maison, 'OneDrive', 'Sauvegardes MND'), fs([path.join(maison, '.git')])));
  egal('B32 un depot avec distant compte', path.join(maison, 'code'), C.depotQuiContient(path.join(maison, 'code', 'a'), fs([path.join(maison, 'code', '.git'), path.join(maison, 'code', '.git', 'config')], { [path.join(maison, 'code', '.git', 'config')]: '[core]\n[remote "origin"]\n' })));
  egal('B33 une copie de travail (.git fichier) compte', path.join(maison, 'wt'), C.depotQuiContient(path.join(maison, 'wt', 'x'), fs([path.join(maison, 'wt', '.git')], {}, [path.join(maison, 'wt', '.git')])));

  /* ══ C. L'EXPORT, DE BOUT EN BOUT ══════════════════════════════════ */
  const texte = (o) => JSON.stringify(o);
  const lignesDe = (n, f) => Array.from({ length: n }, (_, k) => f(k + 1));
  /* Le texte d'un jsonb tel que Postgres l'écrit : clés par longueur puis
     par octets, séparateurs « , » et « : ». C'est ce que l'export recolle. */
  const pgTexte = (v) => {
    if (Array.isArray(v)) return `[${v.map(pgTexte).join(', ')}]`;
    if (v && typeof v === 'object') {
      const cles = Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
      return `{${cles.map((k) => `${JSON.stringify(k)}: ${pgTexte(v[k])}`).join(', ')}}`;
    }
    return JSON.stringify(v);
  };
  const CLICHES = [
    { jour: '2026-11-21', prise_le: '2026-11-21T02:00:00+00:00', cliche: { maison: 'MND', lignes: 66, nb_tables: 4, tables: {
      clients: lignesDe(3, (k) => ({ id: `c${k}`, data: { nom: `Cliente Fictive ${k}` } })),
      invoice_audit: lignesDe(60, (k) => ({ id: k, data: { quoi: `audit ${k}`, montant: k * 1000 } })),
      notes: lignesDe(4, (k) => ({ id: k, texte: `une note assez longue pour peser ${k}` })),
      vide: [], reglage: { a: 1, b: [1, 2] } } } },
    { jour: '2026-11-22', prise_le: '2026-11-22T02:00:00+00:00', cliche: { maison: 'MND', lignes: 61, tables: {
      invoice_audit: lignesDe(61, (k) => ({ id: k, data: { quoi: `audit ${k}` } })), clients: [] } } },
    { jour: '2026-11-23', prise_le: '2026-11-23T02:00:00+00:00', cliche: null },
  ];
  const DONNEES = {
    'public.clients': lignesDe(3, (k) => ({ k: [`c${k}`], r: texte({ id: `c${k}`, branch_id: 'b1', data: { nom: `Cliente Fictive ${k}`, tel: `+2290000000${k}`, courriel: `fictive${k}@exemple.invalid` } }) })),
    'public.composite': [[1, 'x'], [1, 'y'], [2, 'a'], [10, 'b'], [10, 'c']].map(([a, b]) => ({ k: [String(a), b], r: texte({ a, b, double: a * 2 }) })),
    'public.MND': [{ k: ['9007199254740993'], r: '{"x": "a", "id": 9007199254740993}' }, { k: ['9007199254740995'], r: '{"x": "b", "id": 9007199254740995}' }],
    'public.journal_gestes': lignesDe(2500, (k) => ({ k: [`g${String(k).padStart(5, '0')}`], r: texte({ id: `g${String(k).padStart(5, '0')}`, data: { quoi: `geste ${k}`, accent: 'é' } }) })),
    'public.repli_x': lignesDe(3, (k) => ({ k: [`(0,${k})`], r: texte({ id: `r${k}`, data: {} }) })),
    'public.sauvegardes_nuit': CLICHES.map((c) => ({ k: [c.jour], r: pgTexte(c) })),
    'auth.users': lignesDe(2, (k) => ({ k: [`0000000${k}-0000-0000-0000-000000000000`], r: texte({ id: `0000000${k}-0000-0000-0000-000000000000`, email: `compte${k}@exemple.invalid`, encrypted_password: `$2a$10$FAUXFAUXFAUXFAUXFAUXFAUXFAUXFAUXFAUXFAUXFAUXFAUXFAUX${k}`, confirmed_at: null }) })),
    'auth.identities': lignesDe(2, (k) => ({ k: [`1000000${k}-0000-0000-0000-000000000000`], r: texte({ id: `1000000${k}-0000-0000-0000-000000000000`, user_id: `0000000${k}-0000-0000-0000-000000000000`, email: `compte${k}@exemple.invalid` }) })),
  };
  const colsDe = (t) => schema.tables.find((x) => x.nom === t)?.colonnes ?? [];
  const TABLES = [
    { schema: 'public', nom: 'MND', cle: [{ nom: 'id', type: 'bigint' }], colonnes: colsDe('MND'), octets: 8192, estime: 2 },
    { schema: 'public', nom: 'clients', cle: [{ nom: 'id', type: 'text' }], colonnes: colsDe('clients'), octets: 0, estime: 0 },
    { schema: 'public', nom: 'composite', cle: [{ nom: 'a', type: 'bigint' }, { nom: 'b', type: 'text' }], colonnes: colsDe('composite'), octets: 8192, estime: 5 },
    { schema: 'public', nom: 'journal_gestes', cle: [{ nom: 'id', type: 'text' }], colonnes: colsDe('journal_gestes'), octets: 2500 * 7000, estime: 2500 },
    { schema: 'public', nom: 'repli_x', cle: [], colonnes: colsDe('repli_x'), octets: 8192, estime: 3 },
    { schema: 'public', nom: 'sauvegardes_nuit', cle: [{ nom: 'jour', type: 'date' }], colonnes: [{ nom: 'jour', type: 'date' }, { nom: 'prise_le', type: 'timestamp with time zone' }, { nom: 'cliche', type: 'jsonb' }], octets: 92_000_000, estime: 3 },
    { schema: 'auth', nom: 'users', cle: [{ nom: 'id', type: 'uuid' }], colonnes: [{ nom: 'id', type: 'uuid' }, { nom: 'email', type: 'text' }, { nom: 'encrypted_password', type: 'text' }, { nom: 'confirmed_at', type: 'timestamp with time zone', genere: 's' }], octets: 8192, estime: 2 },
    { schema: 'auth', nom: 'identities', cle: [{ nom: 'id', type: 'uuid' }], colonnes: [{ nom: 'id', type: 'uuid' }, { nom: 'user_id', type: 'uuid' }, { nom: 'email', type: 'text', genere: 's' }], octets: 8192, estime: 2 },
  ];
  const CONTENUS = { 'a.jpg': randomBytes(3000), 'b.pdf': randomBytes(7000), 'c.ogg': randomBytes(100) };
  const OBJETS = [
    { bucket: 'whatsapp', nom: 'Cliente Fictive 1/a.jpg', taille: 3000, type: 'image/jpeg', etag: 'e1', maj: '2026-11-20T10:00:00Z', fichier: 'a.jpg' },
    { bucket: 'papiers', nom: 'contrat de Cliente Fictive 2/b.pdf', taille: 7000, type: 'application/pdf', etag: 'e2', maj: '2026-11-21T10:00:00Z', fichier: 'b.pdf' },
    { bucket: 'whatsapp', nom: 'efface pendant la nuit.ogg', taille: 100, type: 'audio/ogg', etag: 'e3', maj: '2026-11-22T10:00:00Z', fichier: null },
  ];
  const SEAUX = [{ id: 'whatsapp', name: 'whatsapp', public: false, file_size_limit: 16777216 }, { id: 'papiers', name: 'papiers', public: false }];
  const compare = (a, b) => {
    for (let k = 0; k < a.length; k++) {
      const x = a[k];
      const y = b[k];
      const c = /^-?\d+$/.test(x) && /^-?\d+$/.test(y) ? (BigInt(x) < BigInt(y) ? -1 : BigInt(x) > BigInt(y) ? 1 : 0) : (x < y ? -1 : x > y ? 1 : 0);
      if (c) return c;
    }
    return 0;
  };
  const ordrePg = (a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
  const leCliche = (jour) => CLICHES.find((c) => c.jour === jour);
  const fausseSource = ({ panneA = null, cinqCents = null, morceauTropLong = false, trancheEnPanne = null, abime = false } = {}) => {
    const s = { pages: {}, telecharges: 0, notes: [], appels: 0, tetes: 0, lots: [], tranchesVues: [], entieres: 0 };
    return Object.assign(s, {
      /* Les quatre gestes des clichés lus par morceaux, comme la base les rend. */
      tete: async (t, spec, apres) => {
        s.tetes++;
        const c = [...CLICHES].sort((a, b) => (a.jour < b.jour ? -1 : 1)).find((x) => !apres || x.jour > apres[0]);
        if (!c) return null;
        const col = c[spec.colonne];
        const genre = col === null ? null : Array.isArray(col) ? 'array' : typeof col === 'object' ? 'object' : typeof col;
        const sousV = genre === 'object' ? col[spec.sous] : undefined;
        const genreSous = sousV && typeof sousV === 'object' && !Array.isArray(sousV) ? 'object' : null;
        const { [spec.sous]: _sous, ...reste } = genre === 'object' ? col : {};
        const ordre = genreSous ? Object.keys(sousV).sort(ordrePg) : [];
        return {
          k0: c.jour, hors: pgTexte({ jour: c.jour, prise_le: c.prise_le }), genre, tete: genre === 'object' ? pgTexte(reste) : null, genre_sous: genreSous,
          empreinte: genreSous ? createHash('md5').update(pgTexte(sousV)).digest('hex') : null,
          cles: genreSous ? JSON.stringify(ordre.map((k) => ({ k, o: pgTexte(sousV[k]).length, n: Array.isArray(sousV[k]) ? sousV[k].length : null }))) : null,
        };
      },
      morceaux: async (t, spec, valeur, cles) => {
        s.lots.push([...cles]);
        if (morceauTropLong && cles.length > 1) throw Object.assign(new Error('Failed to run sql query: ERROR: 57014: canceling statement due to statement timeout'), { statut: 400 });
        const tables = leCliche(valeur).cliche.tables;
        return cles.map((k) => ({ k, v: abime && k === 'clients' ? pgTexte(tables[k]).replace('Fictive 1', 'Fictive 9') : pgTexte(tables[k]) }));
      },
      tranche: async (t, spec, valeur, morceau, de, a) => {
        s.tranchesVues.push([valeur, morceau, de, a]);
        if (trancheEnPanne === morceau) throw new Error('panne de tranche');
        const part = leCliche(valeur).cliche.tables[morceau].slice(de, a);
        return { n: part.length, v: part.map(pgTexte).join(', ') };
      },
      colonneEntiere: async (t, spec, valeur) => {
        s.entieres++;
        const v = leCliche(valeur)[spec.colonne];
        return v == null ? null : pgTexte(v);
      },
      tables: async () => TABLES.map((t) => ({ ...t })),
      schema: async () => JSON.parse(JSON.stringify(schema)),
      page: async (t, apres, n) => {
        const q = `${t.schema}.${t.nom}`;
        s.appels++;
        (s.pages[q] ??= []).push(n);
        if (panneA && panneA.q === q && s.pages[q].length === panneA.page) throw new Error('panne de banc');
        if (cinqCents && cinqCents.q === q && s.pages[q].length === cinqCents.page) throw Object.assign(new Error('503 de banc'), { statut: 503 });
        const lignes = [...DONNEES[q]].sort((a, b) => compare(a.k, b.k));
        const debut = apres ? lignes.findIndex((l) => compare(l.k, apres) > 0) : 0;
        return (debut < 0 ? [] : lignes.slice(debut, debut + n)).map((l) => Object.assign(Object.fromEntries(l.k.map((v, j) => [`k${j}`, v])), { r: l.r }));
      },
      stockage: async () => ({ seaux: JSON.parse(JSON.stringify(SEAUX)), objets: OBJETS.map(({ fichier: _f, ...o }) => ({ ...o })) }),
      telecharge: async (o) => {
        s.telecharges++;
        const f = OBJETS.find((x) => x.bucket === o.bucket && x.nom === o.nom)?.fichier;
        return f ? Buffer.from(CONTENUS[f]) : null;
      },
      plateforme: async () => ({ fonctions: [{ slug: 'envois-partent', version: 3, verify_jwt: false }], secrets: ['UN_SECRET'] }),
      note: async (id, data) => { s.notes.push({ id, data }); },
    });
  };

  const dossier = sous('OneDrive', 'Sauvegardes MND');
  mkdirSync(path.join(dossier, 'fichiers'), { recursive: true });
  /* L'instant du banc : maintenant (--si-besoin juge l'archive sur l'horloge
     réelle), à la seconde ronde. */
  const T0 = Math.floor(Date.now() / 1000) * 1000;
  const s1 = fausseSource();
  const r1 = await E.sauvegarde({ source: s1, projet: REF, dossier, clePub: pub, garder: 30, fichiers: true, maintenant: () => T0 });
  const archive = path.join(dossier, r1.nom);
  const brut = readFileSync(archive);
  const man = JSON.parse(readFileSync(C.nomDuManifeste(archive), 'utf8'));
  dit('C1 une archive entiere, aucun provisoire', existsSync(archive) && !readdirSync(dossier).some((x) => x.endsWith('.partiel')));
  egal('C2 l empreinte et la taille du manifeste sont celles du fichier', [createHash('sha256').update(brut).digest('hex'), brut.length], [man.sha256, man.octets]);
  egal('C3 les comptes du manifeste, comptes de connexion compris, sans les cliches', {
    'public.MND': 2, 'public.clients': 3, 'public.composite': 5, 'public.journal_gestes': 2500, 'public.repli_x': 3, 'auth.users': 2, 'auth.identities': 2,
  }, man.tables);
  const temoins = ['Cliente Fictive', 'fictive1@exemple', '+22900000001', 'compte1@exemple', '$2a$10$', 'contrat de', 'efface pendant'];
  const texteDuManifeste = JSON.stringify(man);
  dit('C4 le manifeste ne porte aucune donnee personnelle ni aucun chemin', temoins.every((t) => !texteDuManifeste.includes(t)) && man.stockage.blobs.every((b) => /^[0-9a-f]{40}$/.test(b)));
  dit('C5 rien ne se lit en clair dans l archive', temoins.every((t) => !brut.includes(Buffer.from(t))) && !brut.includes(Buffer.from('journal_gestes')));
  egal('C6 le Storage : deux fichiers ranges, un disparu note', [3, 2, 1], [man.stockage.objets, man.stockage.fichiers, man.stockage.disparus]);
  const pagesDuJournal = s1.pages['public.journal_gestes'];
  dit('C7 le journal avance par pages (la premiere visee, puis ajustee)', pagesDuJournal.length >= 2 && pagesDuJournal[0] === 299 && pagesDuJournal[1] > 299, pagesDuJournal);
  egal('C8 la note n est pas ecrite par sauvegarde() (c est le geste de nuit)', 0, s1.notes.length);

  const lu = {};
  const relue = await leve(async () => {
    let q = null;
    for await (const x of Rs.lignesDeLArchive(archive, priv)) {
      if (x.genre === 'table') { q = `${x.schema}.${x.nom}`; lu[q] = []; }
      else if (x.genre === 'ligne') lu[q].push(x.texte);
    }
  });
  const attendu = Object.fromEntries(Object.entries(DONNEES).filter(([k]) => k !== 'public.sauvegardes_nuit').map(([k, v]) => [k, [...v].sort((a, b) => compare(a.k, b.k)).map((l) => l.r)]));
  const differentes = [...new Set([...Object.keys(lu), ...Object.keys(attendu)])].filter((k) => JSON.stringify(lu[k]) !== JSON.stringify(attendu[k]));
  dit('C9 RELUE, chaque ligne est identique (un entier de 2^53+1 compris)', !relue && !differentes.length && !!lu['public.MND']?.[0]?.includes('9007199254740993'), relue ?? differentes);
  const rangement = path.join(dossier, 'fichiers');
  const ouverts = OBJETS.filter((o) => o.fichier).map((o) => {
    const f = path.join(rangement, `${C.idDuFichier(o)}.mndf`);
    try { return existsSync(f) && C.ouvreUnBloc(readFileSync(f), priv).equals(CONTENUS[o.fichier]); } catch { return false; }
  });
  dit('C10 RELUS, chaque fichier du Storage est identique', ouverts.length === 2 && ouverts.every(Boolean));

  const s2 = fausseSource();
  const r2 = await E.sauvegarde({ source: s2, projet: REF, dossier, clePub: pub, garder: 30, fichiers: true, maintenant: () => T0 + 60_000 });
  egal('C11 la nuit suivante, un fichier inchange ne se retelecharge pas', [1, 0], [s2.telecharges, r2.telecharges]);

  const s3 = fausseSource({ cinqCents: { q: 'public.journal_gestes', page: 1 } });
  let r3 = null;
  const e3 = await leve(async () => { r3 = await E.sauvegarde({ source: s3, projet: REF, dossier, clePub: pub, garder: 30, fichiers: true, maintenant: () => T0 + 120_000 }); });
  egal('C12 un 5xx coupe la page en deux et la sauvegarde finit', [null, 149, 2500], [e3, s3.pages['public.journal_gestes'][1], r3?.manifeste.tables['public.journal_gestes']]);

  const avant = readdirSync(dossier).sort();
  const s4 = fausseSource({ panneA: { q: 'public.journal_gestes', page: 2 } });
  const e4 = await leve(() => E.sauvegarde({ source: s4, projet: REF, dossier, clePub: pub, garder: 30, fichiers: true, maintenant: () => T0 + 180_000 }));
  egal('C13 une panne : erreur, ni archive ni provisoire, rien d autre ne bouge', [true, avant], [!!e4, readdirSync(dossier).sort()]);

  const dossierGarde = sous('garde');
  mkdirSync(path.join(dossierGarde, 'fichiers'));
  const vieilles = Array.from({ length: 31 }, (_, k) => `mnd-sauvegarde-2026-10-${String(k + 1).padStart(2, '0')}-033000.mndsauv`);
  const citeParUneVieille = 'c'.repeat(40);
  for (const v of vieilles) {
    writeFileSync(path.join(dossierGarde, v), 'x');
    writeFileSync(path.join(dossierGarde, C.nomDuManifeste(v)), JSON.stringify({ stockage: { blobs: v === vieilles[30] ? [citeParUneVieille] : [] } }));
  }
  writeFileSync(path.join(dossierGarde, 'LISEZ-MOI.txt'), 'garde');
  writeFileSync(path.join(dossierGarde, 'fichiers', `${citeParUneVieille}.mndf`), 'x');
  writeFileSync(path.join(dossierGarde, 'fichiers', `${'d'.repeat(40)}.mndf`), 'x');
  await E.sauvegarde({ source: fausseSource(), projet: REF, dossier: dossierGarde, clePub: pub, garder: 30, fichiers: true, maintenant: () => T0 });
  const resteGarde = readdirSync(dossierGarde);
  const resteFichiers = readdirSync(path.join(dossierGarde, 'fichiers'));
  dit('C14 la garde : trente archives, les deux plus vieilles parties avec leurs manifestes', resteGarde.filter((x) => C.NOM_D_ARCHIVE.test(x)).length === 30
    && !resteGarde.includes(vieilles[0]) && !resteGarde.includes(vieilles[1]) && !resteGarde.includes(C.nomDuManifeste(vieilles[0])) && resteGarde.includes('LISEZ-MOI.txt'));
  dit('C15 un fichier cite par une archive gardee reste ; un orphelin part', resteFichiers.includes(`${citeParUneVieille}.mndf`) && !resteFichiers.includes(`${'d'.repeat(40)}.mndf`) && resteFichiers.length === 3);

  const journal = path.join(banc, 'journal.txt');
  /* Le geste de nuit en entier, mais enferme : son verrou dans le banc, et
     aucun appel ne sort (un fetch qui refuse et se compte). Jamais
     %USERPROFILE%\.mnd, jamais l'API de gestion. */
  const envDeBanc = {
    VITE_SUPABASE_URL: `https://${REF}.supabase.co`, SUPABASE_ACCESS_TOKEN: 'faux-jeton', MND_SAUVEGARDE_JOURNAL: journal,
    MND_SAUVEGARDE_DOSSIER: dossier, MND_SAUVEGARDE_CLE_PUBLIQUE: path.join(banc, 'absente.pem'),
    MND_SAUVEGARDE_VERROU: path.join(banc, 'sauvegarde.verrou'), MND_SAUVEGARDE_ATTENTE_MIN: '0',
  };
  let sorties = 0;
  const enferme = { fetch: async () => { sorties++; throw new Error('le banc ne sort jamais sur le reseau'); } };
  const config = ['--config', path.join(banc, 'pas-de-config.json'), '--sans-noter'];
  const sortieErreur = console.error;
  console.error = () => {};
  const c16 = await E.principal(config, envDeBanc, enferme);
  const pem = path.join(banc, 'publique.pem');
  writeFileSync(pem, paire.publique);
  const c17 = await E.principal(config, { ...envDeBanc, MND_SAUVEGARDE_CLE_PUBLIQUE: pem, MND_SAUVEGARDE_DOSSIER: path.join(depot, 'scripts') }, enferme);
  console.error = sortieErreur;
  const lignesDuJournal = readFileSync(journal, 'utf8').split('\n');
  dit('C16 sans cle publique : sortie en erreur, ligne ECHEC au journal', c16 === 1 && lignesDuJournal.some((l) => l.includes('ÉCHEC  cle')));
  dit('C17 un dossier dans le depot (public) est refuse', c17 === 1 && lignesDuJournal.some((l) => l.includes('ÉCHEC  dossier')));
  const sortieLog = console.log;
  console.log = () => {};
  console.error = () => {};
  const c18 = await E.principal([...config, '--si-besoin'], { ...envDeBanc, MND_SAUVEGARDE_CLE_PUBLIQUE: pem }, enferme);
  console.log = sortieLog;
  console.error = sortieErreur;
  dit('C18 --si-besoin ne refait rien apres une archive de moins de vingt heures', c18 === 0 && !readFileSync(journal, 'utf8').includes('RIEN'));
  egal('C18b le banc ne touche ni au reseau ni au verrou de la Maison', [0, false], [sorties, existsSync(path.join(banc, 'sauvegarde.verrou'))]);
  /* Le verrou d'une sauvegarde tuee en route : son processus n'est plus. */
  const verrouDuBanc = path.join(banc, 'sauvegarde.verrou');
  const mort = spawnSync(process.execPath, ['-e', '']).pid;
  console.error = () => {};
  const avecLeVerrouDe = async (pid) => {
    writeFileSync(verrouDuBanc, JSON.stringify({ pid, depuis: Date.now() }));
    await E.principal(config, { ...envDeBanc, MND_SAUVEGARDE_CLE_PUBLIQUE: pem }, enferme);
    return readFileSync(journal, 'utf8').trim().split('\n').pop();
  };
  const verrouMort = await avecLeVerrouDe(mort);
  const verrouVivant = await avecLeVerrouDe(process.pid);
  console.error = sortieErreur;
  rmSync(verrouDuBanc, { force: true });
  dit('C18c le verrou d une sauvegarde tuee ne bloque pas la suivante', !verrouMort.includes('verrou'));
  dit('C18d le verrou d une sauvegarde qui tourne la garde seule', verrouVivant.includes('verrou'));
  const reg = E.lisLesReglages(['--dossier', 'A', '--config', path.join(banc, 'pas-de-config.json')], { MND_SAUVEGARDE_DOSSIER: 'B', OneDrive: 'C:\\OD', VITE_SUPABASE_URL: `https://${REF}.supabase.co` });
  const reg2 = E.lisLesReglages(['--config', path.join(banc, 'pas-de-config.json')], { OneDrive: 'C:\\OD', VITE_SUPABASE_URL: `https://${REF}.supabase.co` });
  egal('C19 les reglages : option, puis environnement, puis OneDrive', ['A', path.join('C:\\OD', 'Sauvegardes MND'), 30, REF], [reg.dossier, reg2.dossier, reg2.garder, reg2.ref]);
  dit('C20 une garde de zero est refusee (jamais un dossier vide)', /au moins une/.test(await leve(() => E.lisLesReglages(['--garder', '0', '--config', path.join(banc, 'pas-de-config.json')], {})) ?? ''));

  /* ══ J. LES CLICHES DE NUIT PAR MORCEAUX, ET LE DELAI DE DEUX MINUTES ═ */
  const tSN = TABLES.find((x) => x.nom === 'sauvegardes_nuit');
  const specSN = C.TABLES_EN_MORCEAUX.sauvegardes_nuit;
  const qTete = C.requeteDeLaTete({ ...tSN, ...specSN, apres: ['2026-11-21'] });
  dit('J1 la tete d un cliche : une ligne, jamais to_jsonb de la ligne entiere, l empreinte de la base, l ordre de la base',
    qTete.includes('with c as materialized') && qTete.includes('limit 1') && !qTete.includes('to_jsonb(')
    && qTete.includes(`jsonb_build_object('jour', x."jour", 'prise_le', x."prise_le")`) && qTete.includes(`where x."jour" > '2026-11-21'::date`)
    && qTete.includes('md5(c.t::text)') && qTete.includes('with ordinality s(k, i)') && qTete.includes('order by s.i'));
  const qM = C.requeteDesMorceaux({ ...tSN, ...specSN, valeur: '2026-11-21', cles: ['clients', "l'x"] });
  const qT = C.requeteDUneTranche({ ...tSN, ...specSN, valeur: '2026-11-21', morceau: 'invoice_audit', de: 0, a: 10 });
  dit('J2 un lot de tables, une tranche de lignes : bornes au cliche, separateurs de la base', qM.includes(`unnest(array['clients', 'l''x']::text[])`) && qM.includes(`where x."jour" = '2026-11-21'::date`)
    && qT.includes('z.i > 0 and z.i <= 10') && qT.includes(`string_agg(z.e::text, ', ' order by z.i)`) && !qM.includes('to_jsonb(') && !qT.includes('to_jsonb('));
  egal('J3 les lots tiennent sous le budget ; une table trop lourde part en tranches',
    { lots: [['a'], ['b', 'd']], lourdes: ['c'], pas: 6 },
    (() => { const r = C.lotsDuCliche([{ k: 'a', o: 60 }, { k: 'b', o: 50 }, { k: 'c', o: 150, n: 10 }, { k: 'd', o: 30 }], 100); return { lots: r.lots, lourdes: r.lourdes.map((x) => x.k), pas: C.lignesParTranche(r.lourdes[0], 100) }; })());
  const canon = (texte) => pgTexte(JSON.parse(texte));
  const relisLesCliches = async (archiveCl) => {
    const lus = [];
    let dansSN = false;
    for await (const x of Rs.lignesDeLArchive(archiveCl, priv)) {
      if (x.genre === 'table') dansSN = x.nom === 'sauvegardes_nuit';
      else if (x.genre === 'ligne' && dansSN) lus.push(canon(x.texte));
    }
    return lus;
  };
  const dossierJ = sous('morceaux');
  mkdirSync(path.join(dossierJ, 'fichiers'));
  const sJ = fausseSource();
  let rJ = null;
  const eJ = await leve(async () => { rJ = await E.sauvegarde({ source: sJ, projet: REF, dossier: dossierJ, clePub: pub, garder: 30, fichiers: false, avecLesCliches: true, maintenant: () => T0, morceauVise: 300 }); });
  const lusJ = eJ ? [] : await relisLesCliches(path.join(dossierJ, rJ.nom));
  dit('J4 les cliches recomposes par morceaux sont identiques a la base (y compris un cliche vide)', !eJ && JSON.stringify(lusJ) === JSON.stringify(CLICHES.map((c) => pgTexte(c))), eJ ?? '');
  dit('J5 ... en plusieurs lots, en tranches, sans jamais lire un cliche d un bloc', sJ.lots.length > 2 && sJ.tranchesVues.length > 2 && !sJ.pages['public.sauvegardes_nuit'] && sJ.entieres === 1,
    { lots: sJ.lots.length, tranches: sJ.tranchesVues.length, entieres: sJ.entieres });
  const sJ2 = fausseSource({ morceauTropLong: true });
  let rJ2 = null;
  const eJ2 = await leve(async () => { rJ2 = await E.sauvegarde({ source: sJ2, projet: REF, dossier: dossierJ, clePub: pub, garder: 30, fichiers: false, avecLesCliches: true, maintenant: () => T0 + 1000, morceauVise: 300 }); });
  const lusJ2 = eJ2 ? [] : await relisLesCliches(path.join(dossierJ, rJ2.nom));
  dit('J6 un lot trop long (57014) se recoupe table par table, et le cliche reste identique', !eJ2 && JSON.stringify(lusJ2) === JSON.stringify(CLICHES.map((c) => pgTexte(c))) && sJ2.lots.some((l) => l.length === 1), eJ2 ?? '');
  const eJ3 = await leve(() => E.sauvegarde({ source: fausseSource({ trancheEnPanne: 'invoice_audit' }), projet: REF, dossier: dossierJ, clePub: pub, garder: 30, fichiers: false, avecLesCliches: true, maintenant: () => T0 + 2000, morceauVise: 300 }));
  dit('J7 une panne dit sa table, son cliche, et la table du cliche', /public\.sauvegardes_nuit, cliché du 2026-11-21, table invoice_audit/.test(eJ3 ?? ''), eJ3 ?? 'aucune erreur');
  const eJ4 = await leve(() => E.sauvegarde({ source: fausseSource({ abime: true }), projet: REF, dossier: dossierJ, clePub: pub, garder: 30, fichiers: false, avecLesCliches: true, maintenant: () => T0 + 3000, morceauVise: 300 }));
  dit('J8 un cliche recompose qui differe de l empreinte de la base fait echouer l export', /ne correspond pas à l'empreinte/.test(eJ4 ?? ''), eJ4 ?? 'aucune erreur');
  dit('J9 aucune archive ne reste d un echec', readdirSync(dossierJ).filter((x) => C.NOM_D_ARCHIVE.test(x)).length === 2 && !readdirSync(dossierJ).some((x) => x.endsWith('.partiel')));
  egal('J10 une page lente fait rapetisser la suivante (vingt secondes visees)', [500, 20000], [C.pageSuivante(1000, 1000, 1000, 40_000), C.pageSuivante(1000, 1000, 1000, 1_000)]);
  const lentes = fausseSource();
  let tic = 0;
  const pagesLentes = [];
  for await (const p of E.pagesDe(lentes, TABLES.find((x) => x.nom === 'journal_gestes'), () => (tic += 60_000))) pagesLentes.push(p.length);
  egal('J11 ... dans la boucle : apres une page d une minute, la suivante fait le tiers', [299, 99], [lentes.pages['public.journal_gestes'][0], lentes.pages['public.journal_gestes'][1]]);
  const delai = fausseSource();
  const pageD = delai.page;
  let premiere = true;
  delai.page = async (t, apres, n) => { if (premiere && t.nom === 'journal_gestes') { premiere = false; throw Object.assign(new Error('Failed to run sql query: ERROR: 57014: canceling statement due to statement timeout'), { statut: 400 }); } return pageD(t, apres, n); };
  const vusD = [];
  const eD = await leve(async () => { for await (const p of E.pagesDe(delai, TABLES.find((x) => x.nom === 'journal_gestes'))) vusD.push(p.length); });
  egal('J12 une page coupee par le delai (400, 57014) se recoupe en deux', [null, 2500, 149], [eD, vusD.reduce((a, b) => a + b, 0), delai.pages['public.journal_gestes'][0]]);
  const ePage = await leve(async () => { for await (const _p of E.pagesDe(fausseSource({ panneA: { q: 'public.journal_gestes', page: 2 } }), TABLES.find((x) => x.nom === 'journal_gestes'))) { /* rien */ } });
  dit('J13 une panne de page dit sa table', /^public\.journal_gestes : panne de banc/.test(ePage ?? ''), ePage ?? 'aucune erreur');

  /* ══ D. LA RESTAURATION ════════════════════════════════════════════ */
  let v = { erreurs: ['illisible'], fichiers: {}, tables: {} };
  const eV = await leve(async () => { v = await Rs.verifieLArchive(archive, priv); });
  dit('D1 verifie : sceau, manifeste, comptes, fichiers', !eV && v.erreurs.length === 0 && v.manifeste && v.fichiers.verifies === 2 && v.tables['auth.users'] === 2, eV ?? v.erreurs);
  const scelleUnTexte = (nom, lignes) => {
    const { entete, chiffre } = C.scelle(pub, { genre: 'archive', compression: 'gzip' });
    const corps = chiffre.update(gzipSync(Buffer.from(lignes.map((l) => JSON.stringify(l)).join('\n') + '\n')));
    const f = path.join(sous('fausses'), nom);
    writeFileSync(f, Buffer.concat([entete, corps, chiffre.final(), chiffre.getAuthTag()]));
    return f;
  };
  const tete = [{ genre: 'entete', format: 1, projet: REF }, { genre: 'schema', schema: { tables: [] } }, { genre: 'table', schema: 'public', nom: 't' }, { l: { id: 1 } }, { l: { id: 2 } }];
  const menteuse = await Rs.verifieLArchive(scelleUnTexte('menteuse.mndsauv', [...tete, { genre: 'fin_table', schema: 'public', nom: 't', lignes: 3 }, { genre: 'fin', tables: { 'public.t': 3 } }]), priv);
  dit('D2 une archive dont le compte ment ne se verifie pas', menteuse.erreurs.some((e) => e.includes('2 lignes lues, 3 annoncées')));
  const tronquee = await Rs.verifieLArchive(scelleUnTexte('tronquee.mndsauv', [...tete, { genre: 'fin_table', schema: 'public', nom: 't', lignes: 2 }]), priv);
  dit('D3 une archive sans ligne de fin ne se verifie pas', tronquee.erreurs.some((e) => e.includes('tronquée')));
  const abimee = path.join(banc, 'abimee.mndsauv');
  const b2 = Buffer.from(brut);
  b2[Math.floor(b2.length / 2)] ^= 1;
  writeFileSync(abimee, b2);
  dit('D4 une archive abimee echoue a la lecture', /sceau|illisible|incorrect|header|invalid/i.test(await leve(() => Rs.verifieLArchive(abimee, priv, { avecFichiers: false })) ?? ''));

  dit('D5 la Maison est refusee comme cible', /projet de la Maison/.test(await leve(() => Rs.verifieLaCible(REF, new Set([REF]), [])) ?? ''));
  dit('D6 sauf drapeau ecrit en entier ; une reference invalide est refusee', !(await leve(() => Rs.verifieLaCible(REF, new Set([REF]), [Rs.DRAPEAU_DE_LA_PRODUCTION]))) && !!(await leve(() => Rs.verifieLaCible('xx', new Set(), []))));

  /* L'archive avec les cliches (le repli d'avant 0261), rechargee dans une fausse cible. */
  const dossierCliches = sous('cliches');
  mkdirSync(path.join(dossierCliches, 'fichiers'));
  const rc = await E.sauvegarde({ source: fausseSource(), projet: REF, dossier: dossierCliches, clePub: pub, garder: 30, fichiers: true, avecLesCliches: true, maintenant: () => T0 });
  egal('D7 --avec-les-cliches les prend (le repli d avant 0261)', 3, rc.manifeste.tables['public.sauvegardes_nuit']);
  const fausseCible = ({ deja = 0, plafond = Infinity, corrompt = false } = {}) => {
    const c = { ref: CIBLE, ecrites: [], inserees: {}, lignes: {}, refusees: 0 };
    const colonnesCible = [
      ...schema.tables.map((t) => ({ schema: 'public', nom: t.nom, colonnes: t.colonnes.map((x) => ({ nom: x.nom, genere: x.genere ?? null, identite: x.identite ?? null })) })),
      { schema: 'auth', nom: 'users', colonnes: [{ nom: 'id' }, { nom: 'email' }, { nom: 'encrypted_password' }, { nom: 'confirmed_at', genere: 's' }, { nom: 'nouvelle_colonne' }] },
      { schema: 'auth', nom: 'identities', colonnes: [{ nom: 'id' }, { nom: 'user_id' }, { nom: 'email', genere: 's' }] },
    ];
    return Object.assign(c, {
      lis: async (sql) => {
        if (sql.includes('information_schema.tables')) return [{ n: deja }];
        if (sql.includes('information_schema.columns')) return colonnesCible;
        if (sql.includes('md5(coalesce(string_agg')) {
          const u = [...(c.lignes['auth.users'] ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1)).map((x, k) => `${x.id}:${corrompt && k === 0 ? 'abime' : x.encrypted_password ?? ''}`);
          return [{ m: createHash('md5').update(u.join(',')).digest('hex') }];
        }
        return [...sql.matchAll(/select '([^']+)' as t, count\(\*\)::bigint as n from/g)].map((m) => ({ t: m[1], n: c.inserees[m[1]] ?? 0 }));
      },
      ecris: async (sql) => {
        c.ecrites.push(sql);
        const m = /^insert into "([^"]+)"\."([^"]+)" \(([^)]*)\)(?: overriding system value)? select [^]*? from jsonb_populate_recordset\(null::"[^"]+"\."[^"]+", (\$mnd[0-9a-f]+\$)([^]*)\4::jsonb\) on conflict do nothing$/.exec(sql);
        if (m) {
          const q2 = `${m[1]}.${m[2]}`;
          const rangees = JSON.parse(m[5]);
          if (rangees.length > plafond) { c.refusees++; throw Object.assign(new Error('Payload too large'), { statut: 413 }); }
          c.inserees[q2] = (c.inserees[q2] ?? 0) + rangees.length;
          (c.lignes[q2] ??= []).push(...rangees);
          (c.colonnes ??= {})[q2] = m[3];
        }
      },
    });
  };
  const deposes = [];
  const fauxStockage = { creeLeSeau: async (s) => { deposes.push(`seau:${s.id}`); return 'cree'; }, depose: async (b, n, contenu) => { deposes.push({ b, n, contenu }); return true; } };
  const archiveCliches = path.join(dossierCliches, rc.nom);
  const cible = fausseCible();
  const rch = await Rs.charge({ chemin: archiveCliches, clePrivee: priv, gestion: cible, stockageCible: fauxStockage, urlCible: null, refSource: REF, dis: () => {} });
  egal('D8 charge : chaque table au meme compte, aucun ecart', [], rch.ecarts);
  dit('D9 les cliches de nuit ne se rechargent jamais', rch.laissees.includes('public.sauvegardes_nuit') && !cible.ecrites.some((s) => s.startsWith('insert into "public"."sauvegardes_nuit"')));
  egal('D10 les comptes de connexion se rechargent sans leur colonne generee', ['"id", "email", "encrypted_password"', 2], [cible.colonnes?.['auth.users'], cible.inserees['auth.users']]);
  egal('D10b les empreintes des mots de passe, comparees a l octet pres', { comptes: 2, identiques: true }, rch.empreintesDesMotsDePasse);
  const abimee2 = await Rs.charge({ chemin: archiveCliches, clePrivee: priv, gestion: fausseCible({ corrompt: true }), stockageCible: null, refSource: REF, dis: () => {} });
  egal('D10c une empreinte abimee dans la cible se voit', false, abimee2.empreintesDesMotsDePasse?.identiques);
  const etroite = fausseCible({ plafond: 700 });
  let rEtroite = null;
  const eEtroite = await leve(async () => { rEtroite = await Rs.charge({ chemin: archiveCliches, clePrivee: priv, gestion: etroite, stockageCible: null, refSource: REF, dis: () => {} }); });
  egal('D10d un lot trop gros (413) se coupe en deux, rien ne se perd', [null, true, [], 2500], [eEtroite, etroite.refusees > 0, rEtroite?.ecarts, etroite.inserees['public.journal_gestes']]);
  const premierDeclencheur = cible.ecrites.findIndex((s) => /CREATE TRIGGER/.test(s));
  const derniereInsertion = cible.ecrites.map((s, k) => (s.startsWith('insert into') ? k : -1)).reduce((a, b) => Math.max(a, b), -1);
  dit('D11 les declencheurs ne se posent qu apres la derniere ligne', premierDeclencheur > derniereInsertion && derniereInsertion > 0, { premierDeclencheur, derniereInsertion });
  const fautif = cible.ecrites.find((s) => /cron\./i.test(s) || s.includes(REF));
  dit('D12 aucune tache cron, et l adresse de la Maison remplacee', !fautif && rch.cronsNonReposes.length === 1, String(fautif).slice(0, 160));
  const fichiersDeposes = deposes.filter((x) => typeof x === 'object');
  dit('D13 les seaux et les fichiers reviennent, a l octet pres', deposes.includes('seau:whatsapp') && fichiersDeposes.length === 2
    && fichiersDeposes.every((x) => x.contenu.equals(CONTENUS[OBJETS.find((o) => o.nom === x.n).fichier])));
  const trouee = fausseCible();
  const lisTrouee = trouee.lis;
  trouee.lis = async (sql) => (sql.includes('information_schema.columns') ? (await lisTrouee(sql)).filter((t) => t.nom !== 'composite') : lisTrouee(sql));
  const rTrouee = await Rs.charge({ chemin: archiveCliches, clePrivee: priv, gestion: trouee, stockageCible: null, refSource: REF, dis: () => {} });
  dit('D14b une table que la cible n a pas pu creer est un ecart, pas un silence', rTrouee.ecarts.some((e) => e.startsWith('public.composite : absente')));
  dit('D14 une base qui a deja des tables est refusee', /pas vide/.test(await leve(() => Rs.charge({ chemin: archiveCliches, clePrivee: priv, gestion: fausseCible({ deja: 3 }), stockageCible: null, refSource: REF, dis: () => {} })) ?? ''));

  let lot = 0;
  const essaieUneFois = new Set();
  const fausseGestion = {
    ecris: async (sql) => {
      lot++;
      if (sql.includes(';\n')) throw new Error('lot refuse');
      if (sql.includes('depend') && !essaieUneFois.has(sql)) { essaieUneFois.add(sql); throw new Error('pas encore'); }
      if (sql.includes('jamais')) throw new Error('jamais');
    },
  };
  const ratees = await Rs.executeLaListe(fausseGestion, [{ sql: 'select 1', genre: 'x' }, { sql: 'select depend', genre: 'x' }, { sql: 'select jamais', genre: 'x', objet: 'j' }]);
  egal('D15 un lot refuse se rejoue une a une, et ce qui attend se rejoue au tour suivant', ['j'], ratees.map((x) => x.objet));

  const projets = (n) => [
    { id: REF, name: 'MND NEW', organization_id: 'org', region: 'eu-central-1', status: 'ACTIVE_HEALTHY' },
    ...(n > 1 ? [{ id: 'bbbbbbbbbbbbbbbbbbbb', name: 'autre', organization_id: 'org', status: 'ACTIVE_HEALTHY' }] : []),
    { id: 'cccccccccccccccccccc', name: 'en pause', organization_id: 'org', status: 'INACTIVE' },
  ];
  const appels = [];
  const gestionProjets = (n, nouveau = CIBLE) => ({
    get: async (chemin) => (chemin === '/projects' ? projets(n) : { status: 'ACTIVE_HEALTHY' }),
    appel: async (m, chemin, corps) => { appels.push({ m, chemin, corps }); return m === 'POST' ? { id: nouveau } : null; },
  });
  dit('D16 un troisieme projet actif n est pas demande (plan gratuit)', /deux projets actifs/.test(await leve(() => Rs.creeLeProjetDEssai({ gestion: gestionProjets(2), refMaison: REF, dis: () => {} })) ?? '') && appels.length === 0);
  const refEssai = await Rs.creeLeProjetDEssai({ gestion: gestionProjets(1), refMaison: REF, dis: () => {}, attends: async () => {} });
  egal('D17 le projet d essai : son nom, la region de la Maison, une phrase jamais gardee', [CIBLE, 'mnd-essai-restauration', 'eu-central-1', true], [refEssai, appels[0]?.corps?.name, appels[0]?.corps?.region, typeof appels[0]?.corps?.db_pass === 'string' && appels[0].corps.db_pass.length >= 24]);
  const gSuppr = { get: async () => [{ id: CIBLE, name: 'mnd-essai-restauration' }, { id: 'bbbbbbbbbbbbbbbbbbbb', name: 'autre' }], appel: async (m, c) => { appels.push({ m, c }); } };
  dit('D18 supprimer : jamais la Maison, jamais un projet d un autre nom', /projet de la Maison/.test(await leve(() => Rs.supprimeLeProjetDEssai({ gestion: gSuppr, ref: REF, protegees: new Set([REF]) })) ?? '')
    && /refus/.test(await leve(() => Rs.supprimeLeProjetDEssai({ gestion: gSuppr, ref: 'bbbbbbbbbbbbbbbbbbbb', protegees: new Set([REF]) })) ?? ''));
  await Rs.supprimeLeProjetDEssai({ gestion: gSuppr, ref: CIBLE, protegees: new Set([REF]) });
  dit('D19 le projet d essai, lui, s efface', appels.some((a) => a.m === 'DELETE' && a.c === `/projects/${CIBLE}`));
  const od = sous('od');
  dit('D20 le SQL en clair ne s ecrit jamais dans OneDrive', /OneDrive/.test(await leve(() => Rs.verifieUnDossierEnClair(path.join(od, 'sql'), { OneDrive: od })) ?? ''));
  const vers = sous('sql-en-clair');
  await Rs.ecrisLeSql({ chemin: archiveCliches, clePrivee: priv, vers });
  const donneesSql = readFileSync(path.join(vers, '2-donnees.sql'), 'utf8');
  dit('D21 le SQL ecrit : les comptes oui, les cliches non, schema en deux temps', donneesSql.includes('insert into "auth"."users"') && !donneesSql.includes('"sauvegardes_nuit"')
    && readFileSync(path.join(vers, '3-schema-apres.sql'), 'utf8').includes('CREATE TRIGGER'));

  /* ══ E. LA CLE ═════════════════════════════════════════════════════ */
  const cles = sous('cles');
  const dits = [];
  const g = await K.genere({ dossier: cles, env: { MND_SAUVEGARDE_PHRASE: PHRASE }, dis: (t) => dits.push(t), tty: false });
  const ecran = dits.join('\n');
  const fiche = readFileSync(path.join(cles, K.NOMS.fiche), 'utf8');
  const secoursDeLaFiche = /\n {4}([0-9a-f ]{44})\r?\n {4}([0-9a-f ]{39})\r?\n/.exec(fiche);
  dit('E1 la paire est posee, la fiche porte la cle de secours', existsSync(path.join(cles, K.NOMS.privee)) && existsSync(path.join(cles, K.NOMS.publique)) && !!secoursDeLaFiche);
  const secoursLue = secoursDeLaFiche ? `${secoursDeLaFiche[1]} ${secoursDeLaFiche[2]}` : '';
  dit('E2 rien de secret a l ecran (ni cle, ni phrase, ni secours)', !/PRIVATE KEY/.test(ecran) && !ecran.includes(PHRASE) && !!secoursLue && !ecran.includes(secoursLue.split(' ').slice(0, 3).join(' ')));
  dit('E3 la cle posee rouvre ce que la publique scelle, par la phrase et par la fiche', C.ouvreUnBloc(C.scelleUnBloc(C.clePubliqueDe(readFileSync(path.join(cles, K.NOMS.publique), 'utf8')), Buffer.from('ok')), C.lisLaCleDeSecours(secoursLue)).toString() === 'ok'
    && C.empreinte(C.clePubliqueDe(readFileSync(path.join(cles, K.NOMS.publique), 'utf8'))) === g.empreinte);
  dit('E3b la fiche elle-meme rouvre (--fiche)', (() => { try { return C.empreinte(C.clePubliqueDe(Rs.cleDeLaFiche(fiche).export({ type: 'pkcs8', format: 'pem' }))) === g.empreinte; } catch { return false; } })());
  dit('E4 une cle posee ne se remplace jamais', /déjà posée/.test(await leve(() => K.genere({ dossier: cles, env: { MND_SAUVEGARDE_PHRASE: PHRASE }, dis: () => {}, tty: false })) ?? ''));
  const odCles = sous('od-cles');
  dit('E5 la cle privee ne s ecrit jamais dans OneDrive', /OneDrive/.test(await leve(() => K.genere({ dossier: path.join(odCles, 'cles'), env: { OneDrive: odCles, MND_SAUVEGARDE_PHRASE: PHRASE }, dis: () => {}, tty: false })) ?? ''));
  const auHasard = sous('cles-au-hasard');
  const dits2 = [];
  await K.genere({ dossier: auHasard, env: {}, dis: (t) => dits2.push(t), tty: false });
  const fiche2 = readFileSync(path.join(auHasard, K.NOMS.fiche), 'utf8');
  const phraseTiree = /LA PHRASE du fichier sauvegarde-cle-privee\.pem : {2}(\S+)/.exec(fiche2)?.[1] ?? '';
  dit('E6 sans phrase donnee : tiree au hasard, ecrite sur la fiche seulement', phraseTiree.length === 29 && !dits2.join('\n').includes(phraseTiree)
    && !!C.clePriveeDepuisPem(readFileSync(path.join(auHasard, K.NOMS.privee), 'utf8'), phraseTiree));

  /* ══ F. LA BASE (0261) ═════════════════════════════════════════════ */
  const sql = lis(SQL);
  const sql92 = lis(SQL_0092);
  const corps = (t) => {
    const m = /create or replace function public\.sauvegarde_nuit_sql\(\)[\s\S]*?\$\$([\s\S]*?)\$\$;/.exec(t);
    return (m?.[1] ?? '').split('\n').filter((l) => !/^\s*--/.test(l)).join('\n').replace(/\s+/g, ' ').trim();
  };
  dit('F1 le geste de nuit est celui de 0092, a la garde pres', !!corps(sql) && corps(sql).replace('current_date - 2', 'current_date - 14') === corps(sql92));
  dit('F2 trois cliches : aujourd hui, hier, avant-hier', corps(sql).includes('delete from public.sauvegardes_nuit where jour < current_date - 2;') && !/current_date - 14/.test(sql.replace(/--[^\n]*/g, '')));
  dit('F3 la purge tout de suite, et la place rendue (cluster, permis en transaction)', /\ndelete from public\.sauvegardes_nuit where jour < current_date - 2;\ncluster public\.sauvegardes_nuit using sauvegardes_nuit_pkey;/.test(sql) && !/\bvacuum\b/i.test(sql.replace(/--[^\n]*/g, '')));
  dit('F4 l execute reste refuse aux roles clients', sql.includes('revoke execute on function public.sauvegarde_nuit_sql() from public, anon, authenticated;'));
  dit('F5 la note : sous RLS, lue par la direction, aucune politique d ecriture', sql.includes('alter table public.sauvegardes_hors_supabase enable row level security;')
    && /create policy direction_lit on public\.sauvegardes_hors_supabase for select to authenticated\s+using \(public\.est_direction\(\)\);/.test(sql)
    && !/on public\.sauvegardes_hors_supabase for (insert|update|delete|all)/.test(sql));
  dit('F6 la note a la forme de la Maison (id, branch_id, data, updated_at), deux identifiants', /id text primary key check \(id in \('derniere', 'tentative'\)\)/.test(sql) && /branch_id text/.test(sql) && /data jsonb not null/.test(sql) && /updated_at timestamptz not null/.test(sql));
  dit('F7 la relecture en fin de fichier', /select 'sauvegarde hors de Supabase prête' as etat,[\s\S]*garde_de_trois[\s\S]*note_sous_rls;\s*$/.test(sql));
  const pur = lis(PUR);
  egal('F8 un seul nom de table et de notes, de la base au Trone', [true, true, true], [
    sql.includes(`public.${C.TABLE_DES_NOTES} `) && pur.includes(`'${C.TABLE_DES_NOTES}'`),
    pur.includes(`NOTE_DE_LA_DERNIERE = '${C.NOTE_REUSSIE}'`),
    pur.includes(`NOTE_DE_LA_TENTATIVE = '${C.NOTE_TENTATIVE}'`),
  ]);

  /* ══ G. LE TRONE ═══════════════════════════════════════════════════ */
  const t = await build({ entryPoints: [R(PUR)], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error' });
  const modTs = path.join(banc, 'pur.mjs');
  writeFileSync(modTs, t.outputFiles[0].text);
  const P = await import(pathToFileURL(modTs).href);
  const N = Date.parse('2026-11-26T05:00:00Z');
  const recente = P.ligneDeLaSauvegardeHors({ quand: '2026-11-26T02:30:00Z', ok: true, octets: 19293798 }, { quand: '2026-11-26T02:30:00Z', ok: true }, N);
  egal('G1 recente : la date et l heure de Cotonou, le poids', ['Dernière sauvegarde hors de Supabase : 26 nov. 2026 à 03:30, 18,4 Mo.', false], [recente.texte, recente.enRetard]);
  const aucune = P.ligneDeLaSauvegardeHors(null, null, N);
  egal('G2 aucune encore : dit, et en alerte', [true, true], [aucune.texte.includes('aucune encore'), aucune.enRetard]);
  const tard = P.ligneDeLaSauvegardeHors({ quand: '2026-11-24T02:30:00Z', octets: 1000 }, null, Date.parse('2026-11-26T03:31:00Z'));
  egal('G3 plus de deux jours : dit en clair', [true, true], [tard.enRetard, tard.texte.includes('Plus de deux jours') && tard.texte.includes('allumé')]);
  egal('G4 un peu moins de deux jours : rien a dire', false, P.ligneDeLaSauvegardeHors({ quand: '2026-11-24T02:30:00Z' }, null, Date.parse('2026-11-26T02:00:00Z')).enRetard);
  const ratee = P.ligneDeLaSauvegardeHors({ quand: '2026-11-25T02:30:00Z', octets: 1000 }, { quand: '2026-11-26T02:30:00Z', ok: false, etape: 'reseau' }, N);
  egal('G5 une tentative ratee depuis la derniere reussie se dit', [true, true], [ratee.texte.includes('La tentative du 26 nov. 2026 à 03:30 a échoué.'), ratee.enRetard]);
  egal('G6 une tentative ratee AVANT la derniere reussie se tait', false, P.ligneDeLaSauvegardeHors({ quand: '2026-11-26T02:30:00Z' }, { quand: '2026-11-25T02:30:00Z', ok: false }, N).texte.includes('échoué'));
  const params = lis(PARAMS);
  const carte = params.slice(params.indexOf('function SauvegardeCard('), params.indexOf('/* ── CET APPAREIL'));
  dit('G7 la ligne vit dans la carte Sauvegarde des Parametres', params.includes("import { LigneDeLaSauvegardeHors } from './SauvegardeHorsDeSupabase';") && carte.includes('<LigneDeLaSauvegardeHors />'));
  const ligne = lis(LIGNE);
  dit('G8 elle lit les deux notes, et se tait sur un refus', ligne.includes('.from(TABLE_DES_NOTES_DE_SAUVEGARDE)') && ligne.includes('.in(\'id\', [NOTE_DE_LA_DERNIERE, NOTE_DE_LA_TENTATIVE])') && ligne.includes('if (!vivant || error) return;') && ligne.includes('if (!notes) return null;'));
  dit('G9 l alerte n est pas en cuivre (le cuivre n est qu un accent)', ligne.includes("color: '#8f3b30'") && !/copper/.test(ligne));

  /* ══ H. LA TACHE WINDOWS ═══════════════════════════════════════════ */
  const ps = readFileSync(R(TACHE), 'utf8');
  dit('H1 en ASCII (PowerShell 5.1 lit un fichier sans BOM en ANSI)', !/[^\x00-\x7f]/.test(ps));
  dit('H2 03:30 a Cotonou, converti dans le fuseau du poste', ps.includes("[string]$HeureDeCotonou = '03:30'") && ps.includes("FindSystemTimeZoneById('W. Central Africa Standard Time')") && ps.includes('New-ScheduledTaskTrigger -Daily -At $auPoste'));
  dit('H3 rattrapee au rallumage, sur batterie, jamais deux a la fois, bornee a deux heures', /New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries/.test(ps) && ps.includes('-MultipleInstances IgnoreNew') && ps.includes('(New-TimeSpan -Hours 2)'));
  dit('H3b chaque heure tant que l archive du jour manque, et sans fenetre a fermer', ps.includes('-RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Hours 24)') && ps.includes("--headless") && ps.includes('--si-besoin\')'));
  dit('H4 session ouverte ou non en administrateur (S4U), sans mot de passe', ps.includes('-LogonType S4U') && !/-Password/.test(ps));
  dit('H5 le PC ne se reveille que sur demande', /if \(\$Reveille\) \{ \$reglagesDeLaTache\.WakeToRun = \$true \}/.test(ps) && (ps.match(/WakeToRun = \$true/g) ?? []).length === 1);
  dit('H6 les deux scripts copies hors du depot, reglages sans BOM', ps.includes("'sauvegarde-hors-supabase.mjs'") && ps.includes("'sauvegarde-commun.mjs'") && ps.includes('New-Object System.Text.UTF8Encoding $false'));

  /* ══ I. AUCUN SECRET, AUCUNE ADRESSE EN DUR ═════════════════════════ */
  const nouveaux = [COMMUN, EXPORT, RESTAURE, CLE, TACHE, PUR, LIGNE].map((f) => readFileSync(R(f), 'utf8')).join('\n');
  dit('I1 aucune cle, aucun jeton, aucune reference de projet, aucun domaine de la Maison', !/sb_secret_[A-Za-z0-9]|sb_publishable_[A-Za-z0-9]|eyJhbGci|sbp_[0-9a-f]{8}/.test(nouveaux) && !/[a-z0-9]{20}\.supabase\.co/.test(nouveaux) && !/rxjarbx/.test(nouveaux));
}

/* ══ LE BANC, ET SA PREUVE ════════════════════════════════════════════ */

const prouve = process.argv.includes('--prouve');
const lisLF = (rel) => readFileSync(path.join(depot, rel), 'utf8').replace(/\r\n/g, '\n');

if (!process.env.SAUVEGARDE_BANC_RACINE && prouve) {
  rmSync(banc, { recursive: true, force: true });
  const net = spawnSync(process.execPath, [import.meta.filename], { cwd: depot, encoding: 'utf8' });
  process.stdout.write(net.stdout);
  if (net.status !== 0) { process.stderr.write(net.stderr); process.exit(1); }
  let muettes = 0;
  for (const p of PANNES) {
    const copie = mkdtempSync(path.join(tmpdir(), 'verifie-sauvegarde-hors-panne-'));
    try {
      for (const f of FICHIERS) {
        mkdirSync(path.dirname(path.join(copie, f)), { recursive: true });
        writeFileSync(path.join(copie, f), lisLF(f));
      }
      let t = lisLF(p.fichier);
      for (const [avant, apres] of p.r) {
        if (!t.includes(avant)) throw new Error(`panne introuvable : ${p.nom} (${avant.slice(0, 60)})`);
        t = t.replace(avant, () => apres);
      }
      writeFileSync(path.join(copie, p.fichier), t);
      const r = spawnSync(process.execPath, [import.meta.filename], { cwd: depot, encoding: 'utf8', env: { ...process.env, SAUVEGARDE_BANC_RACINE: copie } });
      const epreuve = (r.stdout ?? '').split('\n').find((l) => l.startsWith('ECHEC'));
      const crie = r.status !== 0 && (!!epreuve || !!r.stderr);
      if (!crie) muettes++;
      console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${ascii(p.nom)}${epreuve ? `  (${epreuve.slice(6).split(' -> ')[0].trim()})` : r.status !== 0 ? '  (le harnais tombe)' : ''}`);
    } finally {
      rmSync(copie, { recursive: true, force: true });
    }
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
} else {
  try {
    await harnais();
  } catch (e) {
    ko++;
    console.log(`ECHEC le harnais tombe -> ${ascii(e?.stack ?? e)}`);
  } finally {
    rmSync(banc, { recursive: true, force: true });
  }
  console.log(`\n${vus} verifications.`);
  if (ko) { console.log(`ECHEC : ${ko} verification(s) en defaut.`); process.exit(1); }
  console.log('La sauvegarde hors de Supabase tient.');
}
