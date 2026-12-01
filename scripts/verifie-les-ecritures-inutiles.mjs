import { build } from 'esbuild';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LES ÉCRITURES QUI NE CHANGENT RIEN, ÉPROUVÉES —
   `node scripts/verifie-les-ecritures-inutiles.mjs [--prouve]`.

   26 novembre 2026, l'audit du Trône (A3), validé par Yéman : les 317 fiches
   clientes avaient reçu 203 487 mises à jour ; toute la table des
   rendez-vous est repartie d'un coup les 2, 7 et 19 novembre ; le journal
   des gestes portait 181 850 « modifié » sans aucun champ. Chaque écriture
   identique rafraîchissait l'heure de la ligne, et un vrai geste d'un autre
   poste pouvait perdre l'arbitrage.

   ① LA SYNCHRONISATION (`verifie-les-ecritures-inutiles.harnais.ts`) : la
      vraie `bindCollection` / `bindDocument` sur le faux serveur, dont on
      compte les envois et les lignes du journal.
   ② LA MIGRATION 0262, lue : ce qu'elle promet, et l'ordre de ses
      déclencheurs face à tous ceux du dépôt.
   ③ LA MIGRATION 0262, JOUÉE dans PGlite (un Postgres en mémoire), quand
      `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>` le
      permet : sur des tables rangées comme celles de la Maison, ses gardes,
      son banc intérieur, son guet. Sans PGlite, la partie ③ SAUTE (dite).

   `--prouve` pose chaque panne en mémoire (jamais dans le dépôt) : la
   synchronisation d'avant chaque garde, puis chaque garde de 0262 retirée,
   et montre que le banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'ecritures-inutiles-'));
const MIGRATION = readdirSync(path.join(racine, 'supabase/migrations')).find((f) => /^\d{4}_les_ecritures_qui_ne_changent_rien\.sql$/.test(f));
/* Les fins de ligne du poste (CRLF sous Windows) ne comptent pas : on lit en LF. */
const SQL = MIGRATION ? readFileSync(path.join(racine, 'supabase/migrations', MIGRATION), 'utf8').replace(/\r\n/g, '\n') : '';

let ko = 0;
let muet = false;
const dit = (nom, attendu, obtenu) => {
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  if (!muet || !ok) console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok && !muet) console.log(`       attendu ${JSON.stringify(attendu)}`);
};

/* ══ ① LA SYNCHRONISATION ═════════════════════════════════════════════ */
async function construis(sortie, panne) {
  let posee = !panne;
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-les-ecritures-inutiles.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: 'http://faux', VITE_SUPABASE_ANON_KEY: 'faux', BASE_URL: '/trone/' }) },
    plugins: [{
      name: 'faux-supabase',
      setup(b) {
        b.onResolve({ filter: /\/supabase$/ }, (a) => (a.importer.includes(`${path.sep}src${path.sep}`) || a.importer.includes('/src/')
          ? { path: path.join(racine, 'scripts/faux-supabase.ts') } : undefined));
        if (panne) {
          b.onLoad({ filter: /[\\/]src[\\/]shared[\\/](sync|file-d-attente|meme-contenu)\.ts$/ }, (a) => {
            const nom = path.basename(a.path);
            let source = readFileSync(a.path, 'utf8').replace(/\r\n/g, '\n');
            for (const [fichier, avant, apres] of panne.remplacements) {
              if (fichier !== nom) continue;
              if (!source.includes(avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${nom} : ${avant.slice(0, 80)}`);
              source = source.split(avant).join(apres);
              posee = true;
            }
            return { contents: source, loader: 'ts', resolveDir: path.dirname(a.path) };
          });
        }
      },
    }],
  });
  if (!posee) throw new Error(`panne « ${panne.nom} » : rien n'a été posé`);
}
const lance = (seance) => {
  const sortie = execFileSync(process.execPath, [seance], {
    env: { ...process.env, FAUX_LATENCE_MS: '20', FAUX_ECHO_MS: '5' },
    encoding: 'utf8', timeout: 180_000, maxBuffer: 32 * 1024 * 1024,
  });
  const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
  if (!ligne) throw new Error(`séance sans résultat :\n${sortie.slice(-3000)}`);
  return JSON.parse(ligne.slice(9));
};

function jugeLaSynchro(r) {
  const p = r.pur;
  dit('pur : le même contenu, champs rangés autrement, à toute profondeur', true, p.memeTexteRange);
  dit('pur : une liste garde son ordre', false, p.memeTexteListe);
  dit('pur : un texte absent n égale pas un texte présent', false, p.memeTexteAbsent);
  dit('pur : deux absents se valent', true, p.memeTexteDeuxAbsents);
  dit('pur : un texte illisible n égale rien (dans le doute, la ligne part)', false, p.memeTexteIllisible);
  dit('pur : une valeur changée est un changement', false, p.memeTexteValeur);
  dit('pur : le serveur porte déjà la ligne, rangée autrement', true, p.dejaLa);
  dit('pur : une branche nulle et une branche absente se valent', true, p.dejaLaBrancheNulle);
  dit('pur : une autre branche est un changement', false, p.pasLaBranche);
  dit('pur : une autre valeur d une colonne en plus est un changement', false, p.pasLaColonne);
  dit('pur : un autre contenu est un changement', false, p.pasLeContenu);
  dit('pur : sans ligne au serveur, rien n y est déjà', false, p.pasDeServeur);
  dit('pur : les gestes ignorent une ligne seulement rangée autrement', ['y'], p.gestesRanges);
  dit('pur : à la lettre (l ancienne règle), elle passait pour un geste', ['x', 'y'], p.gestesALaLettre);
  dit('pur : un geste rangé autrement est reçu', ['x'], p.recusRanges);
  dit('pur : à la lettre, il ne l était pas', [], p.recusALaLettre);

  const sans = { relectures: 0, envois: 0, lignes: 0, journal: [] };
  dit('E10 avant la lecture, une copie d hier rangée autrement n écrase pas l autre poste (serveur, écran)',
    { serveur: 'Audrey', ecran: 'Audrey', ...sans, conflits: 0, file: 0 }, r.E10);
  dit('E10 … ni pour un réglage', { serveur: 'Audrey', ecran: 'Audrey', ...sans }, r.E10d);
  dit('E1 la même ligne recopiée : aucun envoi, rien en file', { ...sans, file: 0 }, r.E1);
  dit('E2 la même ligne, champs rangés autrement : aucun envoi, rien en file', { ...sans, file: 0 }, r.E2);
  dit('E2d un réglage rangé autrement : aucun envoi', sans, r.E2d);
  dit('E2e un réglage changé puis remis avant l envoi : aucun envoi', sans, r.E2e);
  dit('E3 un vrai changement : un envoi, d une ligne', { relectures: 1, envois: 1, lignes: 1, journal: [], serveur: 'Audrey', file: 0 }, r.E3);
  dit('E3c une ligne changée puis remise avant l envoi : aucun envoi', { ...sans, serveur: 'Shadé', file: 0 }, r.E3c);
  dit('E3d un vrai changement de réglage : un envoi', { relectures: 0, envois: 1, lignes: 1, journal: [], serveur: 'Audrey' }, r.E3d);
  dit('E7 journal : un champ technique part, sans ligne au journal', { relectures: 1, envois: 1, lignes: 1, journal: [] }, r.E7.technique);
  dit('E7 journal : un champ nommé part, une ligne « modifie » avec son champ', { relectures: 1, envois: 1, lignes: 1, journal: ['modifie:1'] }, r.E7.nomme);
  dit('E7 journal : un rangement ne fait ni envoi ni ligne', sans, r.E7.range);
  dit('E8 le serveur porte déjà la ligne : elle ne repart pas, le journal se tait', { ...sans, relectures: 1, serveur: 'annulé', ecran: 'annulé', file: 0 }, r.E8);
  dit('E9 repère vide, toute la table revenue : aucune ligne identique ne repart', { ...sans, relectures: 1, auServeur: 30, file: 0 }, r.E9);
  dit('E4 lecture vide d un instant : rien d effacé ni d envoyé, aucun conflit, le geste attend',
    { ecran: 5, ...sans, conflits: 0, file: 1 }, r.E4.pendant);
  dit('E4 … relue : la table revient, le geste part (un envoi), sans conflit',
    { ecran: 5, serveur: 'Audrey', relectures: 2, envois: 1, lignes: 1, journal: [], conflits: 0, file: 0 }, r.E4.apres);
  dit('E4v table vraiment vide : la copie attend la relecture', { ecran: 3, ...sans }, r.E4v.pendant);
  dit('E4v … puis cède devant le serveur, rien n est renvoyé', { ecran: 0, auServeur: 0, ...sans, conflits: 0 }, r.E4v.apres);
  dit('E4p poste vide, table vide : aligné tout de suite, la ligne neuve part', { ecran: 1, auServeur: 1, envois: 1 }, r.E4p);
  dit('E5 le serveur saute la ligne identique : un seul envoi, rien d écrit, ni attente ni échec, file vide',
    { envois: 1, ecritures: 0, attente: false, echec: false, file: 0, ecran: 1 }, r.E5);
  dit('ER sans écho, le geste reçu sort de la file', { envois: 1, serveur: 'Audrey', file: 0 }, r.ER);
  dit('E4r vide, alignée, création hors ligne, purge, réseau, création : les deux arrivent, la file se vide',
    { aligne: 0, auServeur: ['a1', 'a2'], file: 0 }, r.E4r);
  dit('E11 la seconde tranche refusée : le journal dit les 400 lignes de la première', { envois: [400, 1], journal: 400, verbes: ['modifie:1'] }, r.E11);
}

/* ══ ② LA MIGRATION, LUE ═══════════════════════════════════════════════ */
function litLaMigration(SQL) {
  const sansCommentaires = SQL.replace(/--[^\n]*/g, '');
  dit('0262 : un verrou ne s attend pas plus de cinq secondes, posé avant tout', true,
    /^set local lock_timeout = '5s';$/m.test(sansCommentaires) && sansCommentaires.indexOf("set local lock_timeout = '5s';") < sansCommentaires.indexOf('create or replace function'));
  dit('0262 : sans en-têtes, le saut rend la ligne avant d ouvrir son bloc d exception', true,
    /v_entetes := current_setting\('request\.headers', true\);\s+if v_entetes is null or v_entetes = '' then\s+return new;\s+end if;\s+begin\s+v_prefer := lower\(coalesce\(v_entetes::jsonb/.test(SQL));
  dit('0262 : un ordre rompu annule la migration', true,
    /do \$ordre\$[\s\S]*if v_mal > 0 then\s+raise exception 'ORDRE 0262[\s\S]*end \$ordre\$;/.test(SQL));
  dit('0262 : la règle de nommage est écrite à côté de la consigne des tables à venir', true,
    /[Uu]ne table née APRÈS[\s\S]{0,400}LA RÈGLE DE NOMMAGE[\s\S]{0,700}`z_` doit rester le DERNIER/.test(SQL));
  dit('0262 : la migration existe', true, !!MIGRATION);
  dit('0262 : le saut ne vise que l « insérer ou remplacer » de l API',
    true, /v_prefer not like '%resolution=merge-duplicates%'/.test(SQL));
  dit('0262 : … qui ne relit pas sa réponse (représentation, en-têtes, compte)',
    [true, true, true], ["v_prefer like '%return=representation%'", "v_prefer like '%return=headers-only%'", "v_prefer like '%count=%'"].map((s) => SQL.includes(s)));
  dit('0262 : … appelé par la requête elle-même, jamais d un autre déclencheur', true, SQL.includes('pg_trigger_depth() <> 1'));
  dit('0262 : … et seulement pour une ligne identique, heure comprise', true, /if to_jsonb\(new\) = to_jsonb\(old\) then\s+return null;/.test(SQL));
  dit('0262 : l heure se juge sur la ligne entière moins son heure', true,
    SQL.includes("(to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at')") && SQL.includes('new.updated_at := old.updated_at;'));
  dit('0262 : les tables se découvrent au passage, aucune liste écrite d avance', [true, false],
    [/for t in\s+select c\.oid, c\.relname\s+from pg_class c/.test(sansCommentaires), /foreach\s+\w+\s+in\s+array/i.test(sansCommentaires)]);
  dit('0262 : jamais les copies de réparation',[true, true], [SQL.includes("c.relname not like 'repli%'"), SQL.includes("c.relname not like 'menage%'")]);
  dit('0262 : l heure fixe seulement sous touch_updated_at', true, /p\.proname = 'touch_updated_at'\) then\s+execute format\('create trigger z_l_heure_ne_bouge_pas/.test(SQL));
  dit('0262 : rejouable (drop trigger if exists, create or replace, if not exists)', [2, 4, true],
    [(sansCommentaires.match(/drop trigger if exists (a_rien_a_ecrire|z_l_heure_ne_bouge_pas)/g) ?? []).length,
      (sansCommentaires.match(/create or replace function public\./g) ?? []).length,
      sansCommentaires.includes('create table if not exists public.guet_des_ecritures')]);
  dit('0262 : le guet, chaque heure, retiré avant d être reposé', [true, true],
    [sansCommentaires.includes("select cron.unschedule(jobid) from cron.job where jobname = 'guet-des-ecritures';"),
      sansCommentaires.includes("select cron.schedule('guet-des-ecritures', '7 * * * *', $$select public.guette_les_ecritures();$$);")]);
  dit('0262 : le seuil par défaut est de 500 par heure, le silence de 6 heures', [true, true, true],
    [SQL.includes("'seuilParHeure', 500"), SQL.includes('v_seuil      integer := 500;'), SQL.includes('v_silence    integer := 6;')]);
  dit('0262 : l alerte va à la direction par push-notify', true, /appelle_fonction_edge\('push-notify', jsonb_build_object\(\s+'mode', 'direction'/.test(SQL));
  dit('0262 : la table du guet sous RLS, lue par la direction, écrite par le guet seul', [true, true, true],
    [SQL.includes('alter table public.guet_des_ecritures enable row level security;'), SQL.includes('using (public.est_direction());'),
      SQL.includes('revoke insert, update, delete, truncate on public.guet_des_ecritures from anon, authenticated;')]);
  dit('0262 : le guet ne s ouvre ni aux anonymes ni au personnel', true, SQL.includes('revoke execute on function public.guette_les_ecritures() from public, anon, authenticated;'));
  dit('0262 : les alertes s effacent au bout de 90 jours', true, SQL.includes("updated_at < v_maintenant - interval '90 days'"));
  dit('0262 : un banc intérieur qui lève une erreur', true, /do \$banc\$[\s\S]*raise exception 'BANC 0262[\s\S]*end \$banc\$;/.test(SQL));
  dit('0262 : une relecture de contrôle à la fin', true, /-- ── 7\. CONTRÔLE[\s\S]*select\s+\(select count\(\*\) from pg_trigger where tgname = 'a_rien_a_ecrire'/.test(SQL));
  dit('0262 : aucun COMMIT, aucun tiret long', [false, false], [/\bcommit\b/i.test(sansCommentaires), SQL.includes('—')]);

  /* L'ORDRE, FACE À TOUS LES DÉCLENCHEURS DU DÉPÔT : le saut avant tous, l'heure après tous. */
  const noms = new Set();
  const tables = new Set();
  for (const f of readdirSync(path.join(racine, 'supabase/migrations'))) {
    if (f === MIGRATION || !f.endsWith('.sql')) continue;
    const t = readFileSync(path.join(racine, 'supabase/migrations', f), 'utf8');
    for (const m of t.matchAll(/create\s+trigger\s+([a-z_][a-z0-9_]*)/gi)) noms.add(m[1].toLowerCase());
    for (const m of t.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)/gi)) tables.add(m[1].toLowerCase());
  }
  for (const t of tables) noms.add(`${t}_touch`);
  const octets = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
  const tous = [...noms].filter((n) => n !== 'a_rien_a_ecrire' && n !== 'z_l_heure_ne_bouge_pas');
  dit(`0262 : a_rien_a_ecrire passe avant les ${tous.length} noms de déclencheur du dépôt`, [], tous.filter((n) => octets('a_rien_a_ecrire', n) >= 0));
  dit('0262 : z_l_heure_ne_bouge_pas passe après tous', [], tous.filter((n) => octets('z_l_heure_ne_bouge_pas', n) <= 0));
}

/* ══ ③ LA MIGRATION, JOUÉE DANS PGLITE ═════════════════════════════════ */
const chargePGlite = async () => {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};

/* Une petite Maison : les tables, les déclencheurs et les noms de la vraie
   (`<table>_touch`, les gardes de 0138 et 0219 rangées après lui, la trace,
   le rangement des fils qui réécrit `messages_wa` de l'intérieur). */
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin;
  create schema cron;
  create table cron.job (jobid serial primary key, jobname text, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid::bigint $$;
  create function cron.unschedule(id integer) returns boolean language sql as $$ delete from cron.job where jobid = id returning true $$;
  create function public.est_direction() returns boolean language sql stable as $$ select false $$;
  create table public.appels (id serial primary key, nom text, corps jsonb);
  create function public.appelle_fonction_edge(nom text, corps jsonb default '{}'::jsonb) returns bigint language sql as $$ insert into public.appels (nom, corps) values (nom, corps) returning id::bigint $$;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create table public.traces (id serial primary key, t text, piece text, op text);
  create function public.trace_le_geste() returns trigger language plpgsql as $$
  begin
    if tg_op = 'UPDATE' and (to_jsonb(new) -> 'data') is not distinct from (to_jsonb(old) -> 'data') then return null; end if;
    insert into public.traces (t, piece, op) values (tg_table_name, coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id'), tg_op);
    return null;
  end $$;
  create function public.garde_argent_cliente() returns trigger language plpgsql as $$
  begin
    if old.data ? 'paidXof' then new.data := jsonb_set(new.data, '{paidXof}', old.data -> 'paidXof'); end if;
    return new;
  end $$;
  create function public.identite() returns trigger language plpgsql as $$ begin return new; end $$;
  create table public.appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create trigger appointments_touch before update on public.appointments for each row execute function public.touch_updated_at();
  create trigger garde_argent_cliente_biu before insert or update on public.appointments for each row execute function public.garde_argent_cliente();
  create trigger une_place_en_ligne before insert or update on public.appointments for each row execute function public.identite();
  create trigger trace_le_geste after insert or update or delete on public.appointments for each row execute function public.trace_le_geste();
  create table public.clients (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create trigger clients_protege_parrainage before insert or update on public.clients for each row execute function public.identite();
  create trigger clients_touch before update on public.clients for each row execute function public.touch_updated_at();
  create trigger garde_argent_cliente_biu before insert or update on public.clients for each row execute function public.garde_argent_cliente();
  create table public.messages_wa (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create trigger messages_wa_range before insert or update on public.messages_wa for each row execute function public.identite();
  create trigger messages_wa_touch before update on public.messages_wa for each row execute function public.touch_updated_at();
  create table public.documents (key text primary key, data jsonb, updated_at timestamptz not null default now());
  create trigger documents_touch before update on public.documents for each row execute function public.touch_updated_at();
  create trigger modeles_meta_gardent_leurs_deux_formes before update on public.documents for each row execute function public.identite();
  create table public.rangements (n integer);
  create function public.range_les_fils() returns trigger language plpgsql security definer as $$
  declare v integer;
  begin
    update public.messages_wa set data = data where id = 'w1';
    get diagnostics v = row_count;
    insert into public.rangements values (v);
    return null;
  end $$;
  create trigger documents_range_les_fils after update on public.documents for each row execute function public.range_les_fils();
  create table public.envois (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  -- Nées des branches sœurs, jamais nommées par 0262 : la liste d'attente (0252, sous touch) et une table de la Centrale (0260, sans).
  create table public.liste_d_attente (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create trigger liste_d_attente_touch before update on public.liste_d_attente for each row execute function public.touch_updated_at();
  create table public.achats_offres (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.repli_0118_appointments (id text primary key, branch_id text, data jsonb, updated_at timestamptz not null default now());
  create table public.tempo_appointments (id text primary key, source text, data jsonb, updated_at timestamptz not null default now());
  insert into public.appointments values ('r1', 'b', '{"date":"2026-12-01","status":"confirmé","paidXof":5000}', '2000-01-01');
  insert into public.clients values ('c1', 'b', '{"name":"Shadé","rang":1}', '2000-01-01');
  insert into public.messages_wa values ('w1', 'b', '{"numero":"1","tiroir":"clientes"}', '2000-01-01');
  insert into public.documents values ('mnd_x', '{"a":1}', '2000-01-01');
  insert into public.envois values ('e1', 'b', '{"statut":"prêt"}', '2000-01-01');
`;

const ENTETES_SYNC = `select set_config('request.headers', '{"prefer":"resolution=merge-duplicates"}', false);`;
const ENTETES_RELIT = `select set_config('request.headers', '{"prefer":"resolution=merge-duplicates, return=representation"}', false);`;
const SANS_ENTETES = `select set_config('request.headers', '', false);`;

async function joueLaMigration(PGlite, sql) {
  const base = new PGlite();
  await base.exec(MAQUETTE);
  const v = async (q) => (await base.query(q)).rows;
  const un = async (q) => (await v(q))[0];
  let erreur = null;
  try { await base.exec(sql); } catch (e) { erreur = String(e?.message ?? e); }
  const r = { erreur };
  if (erreur) { await base.close(); return r; }

  /* S1 · L'ordre, table par table, et les tables choisies. */
  r.ordre = await v(`
    select c.relname as t,
           min(tg.tgname::text collate "C") as premier,
           max(tg.tgname::text collate "C") as dernier
      from pg_trigger tg join pg_class c on c.oid = tg.tgrelid
     where not tg.tgisinternal and (tg.tgtype & 2) = 2 and (tg.tgtype & 16) = 16 and (tg.tgtype & 1) = 1
       and c.relnamespace = 'public'::regnamespace
     group by c.relname order by c.relname`);
  r.controle = await un(`select count(*)::int as n from pg_trigger where tgname = 'z_l_heure_ne_bouge_pas'`);

  const etat = async (table, cle = 'id', id = 'r1') => un(`select ctid::text as ctid, updated_at::text as heure, data from public.${table} where ${cle} = '${id}'`);
  const traces = async () => (await un(`select count(*)::int as n from public.traces`)).n;

  /* S2 · La synchronisation renvoie la même ligne, rangée autrement : sautée. */
  await base.exec(ENTETES_SYNC);
  const a0 = await etat('appointments'); const t0 = await traces();
  await base.exec(`insert into public.appointments (id, branch_id, data) values ('r1', 'b', '{"paidXof":5000,"status":"confirmé","date":"2026-12-01"}')
                   on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data`);
  const a1 = await etat('appointments');
  r.S2 = { reecrite: a1.ctid !== a0.ctid, heure: a1.heure === a0.heure, traces: (await traces()) - t0 };

  /* S4 · Le même envoi, qui relit sa réponse : la ligne revient, l'heure reste. */
  await base.exec(ENTETES_RELIT);
  const rendu = await v(`insert into public.appointments (id, branch_id, data) values ('r1', 'b', '{"date":"2026-12-01","status":"confirmé","paidXof":5000}')
                         on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data returning id`);
  const a2 = await etat('appointments');
  r.S4 = { rendu: rendu.length, reecrite: a2.ctid !== a1.ctid, heure: a2.heure === a0.heure };

  /* S5 · Une mise à jour sous condition, sans « insérer ou remplacer » : comptée, l'heure reste. */
  await base.exec(SANS_ENTETES);
  const n5 = await v(`update public.appointments set data = data where id = 'r1' and updated_at = '${a0.heure}' returning id`);
  r.S5 = { lignes: n5.length, heure: (await etat('appointments')).heure === a0.heure };

  /* S6 · Un vrai changement par la synchronisation : écrit, l'heure bouge, la trace le dit. */
  await base.exec(ENTETES_SYNC);
  const t6 = await traces();
  await base.exec(`insert into public.appointments (id, branch_id, data) values ('r1', 'b', '{"date":"2026-12-01","status":"annulé","paidXof":5000}')
                   on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data`);
  const a6 = await etat('appointments');
  r.S6 = { statut: a6.data.status, heure: a6.heure !== a0.heure, traces: (await traces()) - t6 };

  /* S6g · Une cliente « forge » un champ que la garde remet : la ligne repart (le direct le dira), l'heure ne bouge pas. */
  await base.exec(`alter table public.appointments disable trigger user; update public.appointments set updated_at = '2000-01-01' where id = 'r1'; alter table public.appointments enable trigger user;`);
  const g0 = await etat('appointments');
  await base.exec(`insert into public.appointments (id, branch_id, data) values ('r1', 'b', '{"date":"2026-12-01","status":"annulé","paidXof":0}')
                   on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data`);
  const g1 = await etat('appointments');
  r.S6g = { paye: g1.data.paidXof, reecrite: g1.ctid !== g0.ctid, heure: g1.heure === g0.heure };

  /* S7 · Un réglage change (vraiment) ; son déclencheur réécrit un fil DE L'INTÉRIEUR (set data = data) :
     cette écriture-là n'est pas sautée (elle compte sa ligne), et l'heure du fil ne bouge pas. */
  const w0 = await etat('messages_wa', 'id', 'w1');
  await base.exec(`insert into public.documents (key, data) values ('mnd_x', '{"a":2}') on conflict (key) do update set data = excluded.data`);
  r.S7 = { rangees: (await un(`select coalesce(sum(n), -1)::int as n from public.rangements`)).n, heureDuFil: (await etat('messages_wa', 'id', 'w1')).heure === w0.heure };

  /* S7d · Le même réglage, renvoyé à l'identique par la synchronisation : sauté, son déclencheur ne repart pas. */
  const avantRangements = (await un(`select count(*)::int as n from public.rangements`)).n;
  const d0 = await etat('documents', 'key', 'mnd_x');
  await base.exec(`insert into public.documents (key, data) values ('mnd_x', '{"a":2}') on conflict (key) do update set data = excluded.data`);
  r.S7d = { reecrit: (await etat('documents', 'key', 'mnd_x')).ctid !== d0.ctid, rangements: (await un(`select count(*)::int as n from public.rangements`)).n - avantRangements };

  /* S8 · Une table sans touch_updated_at (envois) : la ligne identique de la synchronisation est sautée ;
     une heure posée EXPRÈS par un écrivain, elle, reste la sienne. */
  const e0 = await etat('envois', 'id', 'e1');
  await base.exec(`insert into public.envois (id, branch_id, data) values ('e1', 'b', '{"statut":"prêt"}') on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data`);
  const e1 = await etat('envois', 'id', 'e1');
  await base.exec(SANS_ENTETES);
  await base.exec(`update public.envois set data = data, updated_at = '2026-11-26T10:00:00Z' where id = 'e1'`);
  const e2 = await etat('envois', 'id', 'e1');
  r.S8 = { sautee: e1.ctid === e0.ctid, heureExpres: e2.heure.startsWith('2026-11-26') };

  /* S9 · Le juge : au-delà du seuil par heure ; un compteur qui recule, une table neuve, ne se jugent pas. */
  const juge = async (avant, apres, heures, seuil) => (await v(`select nom, mises::int as mises from public.ecritures_qui_s_emballent('${JSON.stringify(avant)}'::jsonb, '${JSON.stringify(apres)}'::jsonb, ${heures}, ${seuil})`)).map((x) => `${x.nom}:${x.mises}`);
  r.S9 = {
    uneHeure: await juge({ a: 100, b: 5, c: 900 }, { a: 700, b: 5, c: 100, d: 9999 }, 1, 500),
    leSeuilJuste: await juge({ a: 0 }, { a: 500 }, 1, 500),
    dixMinutes: await juge({ a: 0 }, { a: 600 }, 0.17, 500),
    deuxHeures: await juge({ a: 0 }, { a: 600 }, 2, 500),
  };

  /* S10 · Le guet : un premier relevé ne juge rien ; une rafale se dit une fois, puis se tait six heures. */
  const premier = await un(`select public.guette_les_ecritures() as r`);
  const rafale = `update public.guet_des_ecritures set data = jsonb_build_object('compteurs', jsonb_build_object('appointments', -1000)), updated_at = now() - interval '1 hour' where id = 'releve'`;
  await base.exec(rafale);
  const deuxieme = await un(`select public.guette_les_ecritures() as r`);
  const appels1 = await v(`select corps from public.appels where nom = 'push-notify'`);
  await base.exec(rafale);
  const troisieme = await un(`select public.guette_les_ecritures() as r`);
  const appels2 = (await un(`select count(*)::int as n from public.appels where nom = 'push-notify'`)).n;
  await base.exec(`update public.guet_des_ecritures set updated_at = now() - interval '7 hours' where id like 'alerte-%'`);
  await base.exec(rafale);
  await un(`select public.guette_les_ecritures() as r`);
  const appels3 = (await un(`select count(*)::int as n from public.appels where nom = 'push-notify'`)).n;
  r.S10 = {
    premier: premier.r.premier === true,
    deuxieme: (deuxieme.r.alertes ?? []).map((a) => `${a.table}:${a.issue}`),
    mode: appels1[0]?.corps?.mode ?? null,
    corps: /mises à jour des rendez-vous/.test(appels1[0]?.corps?.body ?? ''),
    troisieme: (troisieme.r.alertes ?? []).map((a) => `${a.table}:${a.issue}`),
    appels: [appels1.length, appels2, appels3],
    lignes: (await un(`select count(*)::int as n from public.guet_des_ecritures`)).n,
  };
  await base.close();

  /* S11 · Une garde nommée après « z_ » (la règle de nommage rompue) : la
     migration s'annule, rien n'est posé. */
  const rompue = new PGlite();
  await rompue.exec(MAQUETTE);
  await rompue.exec(`create trigger zz_tardive before update on public.clients for each row execute function public.identite();`);
  let refus = null;
  try { await rompue.exec(sql); } catch (e) { refus = String(e?.message ?? e); }
  r.S11 = {
    annulee: /ORDRE 0262/.test(refus ?? ''),
    nommee: /clients/.test(refus ?? ''),
    rienPose: (await rompue.query(`select count(*)::int as n from pg_trigger where tgname = 'a_rien_a_ecrire'`)).rows[0].n,
  };
  await rompue.close();
  return r;
}

function jugeLaMigration(r) {
  dit('PGlite : la migration passe, banc intérieur compris', null, r.erreur);
  if (r.erreur) return;
  const ordre = Object.fromEntries(r.ordre.map((o) => [o.t, [o.premier, o.dernier]]));
  dit('PGlite S1 : le saut est le premier déclencheur, l heure fixe le dernier (tables sous touch), sur les tables trouvées au passage', {
    achats_offres: ['a_rien_a_ecrire', 'a_rien_a_ecrire'],
    appointments: ['a_rien_a_ecrire', 'z_l_heure_ne_bouge_pas'], clients: ['a_rien_a_ecrire', 'z_l_heure_ne_bouge_pas'],
    documents: ['a_rien_a_ecrire', 'z_l_heure_ne_bouge_pas'], envois: ['a_rien_a_ecrire', 'a_rien_a_ecrire'],
    liste_d_attente: ['a_rien_a_ecrire', 'z_l_heure_ne_bouge_pas'],
    messages_wa: ['a_rien_a_ecrire', 'z_l_heure_ne_bouge_pas'],
  }, ordre);
  dit('PGlite S1 : ni les copies de réparation ni une table sans branche', 5, r.controle.n);
  dit('PGlite S2 : la synchronisation renvoie la même ligne rangée autrement : sautée, heure et trace intactes', { reecrite: false, heure: true, traces: 0 }, r.S2);
  dit('PGlite S4 : le même envoi qui relit sa réponse : rendu, réécrit, l heure reste', { rendu: 1, reecrite: true, heure: true }, r.S4);
  dit('PGlite S5 : une mise à jour sous condition identique trouve sa ligne, l heure reste', { lignes: 1, heure: true }, r.S5);
  dit('PGlite S6 : un vrai changement : écrit, l heure bouge, une trace', { statut: 'annulé', heure: true, traces: 1 }, r.S6);
  dit('PGlite S6g : une garde remet le champ forgé : la ligne repart, l heure ne bouge pas', { paye: 5000, reecrite: true, heure: true }, r.S6g);
  dit('PGlite S7 : la réécriture de l intérieur (set data = data) compte sa ligne, l heure du fil reste', { rangees: 1, heureDuFil: true }, r.S7);
  dit('PGlite S7d : un réglage identique renvoyé : sauté, son déclencheur ne repart pas', { reecrit: false, rangements: 0 }, r.S7d);
  dit('PGlite S8 : sans touch, l identique est sauté, une heure posée exprès reste', { sautee: true, heureExpres: true }, r.S8);
  dit('PGlite S9 : le juge', { uneHeure: ['a:600'], leSeuilJuste: ['a:500'], dixMinutes: ['a:600'], deuxHeures: [] }, r.S9);
  dit('PGlite S10 : le guet se tait au premier relevé, dit la rafale une fois à la direction, se tait 6 h, puis la redit', {
    premier: true, deuxieme: ['appointments:parti'], mode: 'direction', corps: true, troisieme: ['appointments:deja-dit'], appels: [1, 1, 2], lignes: 5,
  }, r.S10);
  dit('PGlite S11 : une garde nommée après « z_ » : la migration s annule en nommant la table, rien n est posé', { annulee: true, nommee: true, rienPose: 0 }, r.S11);
}

/* ══ LA SYNCHRONISATION, LUE ═════════════════════════════════════════════
   Les gardes qu'aucune séance ne met en défaut sans une session qui tombe
   ou une ligne confirmée au même instant : on les lit (1er décembre 2026,
   relecture de l'audit A3). */
const SYNC_TS = readFileSync(path.join(racine, 'src/shared/sync.ts'), 'utf8').replace(/\r\n/g, '\n');
function litLaSynchro(source) {
  const corps = source.slice(source.indexOf('const relisLaTableVide = async'), source.indexOf('// 1. Hydratation'));
  dit('sync : la relecture d une table vide attend la session quand des gestes attendent (garde de refetch)', true,
    /if \(attente\.size > 0 && !\(await sb\.auth\.getSession\(\)\)\.data\.session\) \{ tableVideVueLe = 0; return; \}/.test(corps));
  dit('sync : la relecture d une table vide relit encore si une ligne a été confirmée pendant elle', true,
    /const confirmationsAuDepart = confirmations;[\s\S]*if \(confirmations !== confirmationsAuDepart\) relisPlusTard\(\);/.test(corps));
  dit('sync : l attente d une table vide se remet à zéro à la première lecture', true,
    /lu = true;[\s\S]{0,700}tableVideVueLe = 0;\s+marqueTableResolue\(table\);/.test(source));
}

/* ══ LES PANNES (`--prouve`) ═══════════════════════════════════════════ */
const PANNES_SYNC = [
  { nom: 'l envoi compare le texte, pas le contenu', remplacements: [['sync.ts', '!memeTexte(prev.get(it.id), next.get(it.id))', 'prev.get(it.id) !== next.get(it.id)']] },
  { nom: 'une ligne rangée autrement redevient un geste', remplacements: [['sync.ts', 'connue, baseDe, memeTexte)', 'connue, baseDe)']] },
  { nom: 'la relecture renvoie ce que le serveur porte déjà', remplacements: [['sync.ts', 'if (!dejaAuServeur(envoi, leur)) envois.push(envoi);', 'envois.push(envoi);']] },
  { nom: 'l envoi massif ne relit pas les lignes qu il croit neuves', remplacements: [['sync.ts', '(massif ? upserts : upserts.filter((u) => prev.has(u.id)))', '(upserts.filter((u) => prev.has(u.id)))']] },
  { nom: 'le journal inscrit « modifié » sans champ', remplacements: [['sync.ts', '          if (champs.length === 0) continue;\n', '']] },
  { nom: 'le journal parle des lignes non envoyées', remplacements: [['sync.ts', '          if (!envoyees.has(u.id)) continue;\n', '']] },
  { nom: 'le journal se tait dès qu une tranche échoue', remplacements: [['sync.ts', 'if (tableSuivie(table) && (envoyees.size > 0 || effacees)) {', 'if (ok && tableSuivie(table)) {']] },
  { nom: 'une première lecture vide est crue tout de suite', remplacements: [['sync.ts', '    if (lignes.length > 0 || lu) return false;', '    return false;']] },
  { nom: 'l attente d une table vide n est jamais remise à zéro', remplacements: [['sync.ts', '    tableVideVueLe = 0;\n    marqueTableResolue(table);\n    if (aPousser)', '    marqueTableResolue(table);\n    if (aPousser)']] },
  { nom: 'la relecture d une table vide rejoue la file sans session', remplacements: [['sync.ts', '    if (attente.size > 0 && !(await sb.auth.getSession()).data.session) { tableVideVueLe = 0; return; }\n', '']] },
  { nom: 'la relecture d une table vide oublie les lignes confirmées', remplacements: [['sync.ts', '    lectureReussie();\n    /* Une ligne confirmée pendant cette lecture : la photo d\'avant vient de\n       la recouvrir, on relit (même règle que `refetch`). */\n    if (confirmations !== confirmationsAuDepart) relisPlusTard();\n', '    lectureReussie();\n']] },
  { nom: 'un réglage rangé autrement redevient un geste', remplacements: [['sync.ts', '    if (memeTexte(j, vu)) { vu = j; return; }', '    if (j === vu) return;']] },
  { nom: 'l envoi d un réglage compare le texte', remplacements: [['sync.ts', '    if (memeTexte(j, lastPushed)) {', '    if (j === lastPushed) {']] },
  { nom: 'la file ne reconnaît pas un geste rangé autrement', remplacements: [['sync.ts', 'recus(attente, next, memeTexte)', 'recus(attente, next)']] },
  { nom: 'memeTexte compare à la lettre', remplacements: [['meme-contenu.ts', '  if (a === undefined || b === undefined) return false;\n  try {', '  if (a !== b) return false;\n  try {']] },
];
/** Le texte de sync.ts tel que la panne le laisse (pour la lecture). */
const syncAvecLaPanne = (panne) => panne.remplacements.filter(([f]) => f === 'sync.ts').reduce((s, [, a, b]) => s.split(a).join(b), SYNC_TS);
const casse = (a, b) => {
  if (!SQL.includes(a)) throw new Error(`panne SQL : texte introuvable : ${a.slice(0, 80)}`);
  return SQL.split(a).join(b);
};
const PANNES_SQL = [
  ['le saut vise aussi les écritures faites de l intérieur', () => casse("if tg_op <> 'UPDATE' or pg_trigger_depth() <> 1 then", "if tg_op <> 'UPDATE' then")],
  ['le saut vise aussi l écrivain qui relit sa réponse', () => casse("     or v_prefer like '%return=representation%'\n", '')],
  ['le saut vise toute écriture, pas seulement l « insérer ou remplacer »', () => casse("  if v_prefer not like '%resolution=merge-duplicates%'\n     or", '  if')],
  ['le saut oublie la branche', () => casse('if to_jsonb(new) = to_jsonb(old) then', "if (to_jsonb(new) -> 'data') = (to_jsonb(old) -> 'data') then")],
  ['le saut ouvre son bloc d exception même sans en-têtes', () => casse("  if v_entetes is null or v_entetes = '' then\n    return new;\n  end if;\n", '')],
  ['l heure fixe passe avant touch_updated_at', () => SQL.split('z_l_heure_ne_bouge_pas').join('b_l_heure_ne_bouge_pas')],
  ['l heure fixe se pose aussi sans touch_updated_at', () => casse("    if exists (select 1 from pg_trigger tg join pg_proc p on p.oid = tg.tgfoid\n                where tg.tgrelid = t.oid and not tg.tgisinternal and p.proname = 'touch_updated_at') then", '    if true then')],
  ['les copies de réparation sont gardées aussi', () => casse("and c.relname not like 'repli%' ", '')],
  ['un ordre rompu ne s annule plus', () => casse('  if v_mal > 0 then\n    raise exception', '  if false then\n    raise exception')],
  ['un verrou s attend sans limite', () => casse("set local lock_timeout = '5s';\n", '')],
  ['le juge laisse passer le seuil juste', () => casse('>= greatest(coalesce(seuil, 500), 1)', '> greatest(coalesce(seuil, 500), 1)')],
  ['le guet redit la rafale à chaque heure', () => casse("      v_issue := 'deja-dit';\n    else", '      v_issue := \'parti\';\n    else')],
];

/* ══ LE DÉROULÉ ═════════════════════════════════════════════════════════ */
try {
  const PGlite = await chargePGlite();
  if (!prouve) {
    const seance = path.join(travail, 'seance.mjs');
    await construis(seance, null);
    jugeLaSynchro(lance(seance));
    litLaSynchro(SYNC_TS);
    litLaMigration(SQL);
    if (PGlite) jugeLaMigration(await joueLaMigration(PGlite, SQL));
    else console.log('SAUTE la migration jouée dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
  } else {
    muet = true;
    let prouvees = 0;
    let total = 0;
    for (const panne of PANNES_SYNC) {
      total++;
      const avant = ko;
      const seance = path.join(travail, `panne-${total}.mjs`);
      await construis(seance, panne);
      jugeLaSynchro(lance(seance));
      litLaSynchro(syncAvecLaPanne(panne));
      const cris = ko - avant;
      if (cris > 0) prouvees++;
      console.log(`${cris > 0 ? 'PROUVÉ    ' : 'NON PROUVÉ'} synchro : ${panne.nom} (${cris} cri(s))`);
    }
    if (PGlite) {
      for (const [nom, fabrique] of PANNES_SQL) {
        total++;
        const avant = ko;
        const sql = fabrique();
        litLaMigration(sql);
        jugeLaMigration(await joueLaMigration(PGlite, sql));
        const cris = ko - avant;
        if (cris > 0) prouvees++;
        console.log(`${cris > 0 ? 'PROUVÉ    ' : 'NON PROUVÉ'} 0262 : ${nom} (${cris} cri(s))`);
      }
    } else {
      console.log(`SAUTE les ${PANNES_SQL.length} pannes de 0262 : PGlite absent (BANC_PGLITE=…)`);
    }
    console.log(prouvees === total ? `PROUVÉ : ${prouvees}/${total} pannes font crier le banc.` : `NON PROUVÉ : ${total - prouvees} panne(s) passent le banc.`);
    process.exit(prouvees === total ? 0 : 1);
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}

console.log(ko ? `${ko} échec(s).` : 'Les écritures qui ne changent rien ne partent plus : ni du poste, ni de la base, ni au journal.');
process.exit(ko ? 1 : 0);
