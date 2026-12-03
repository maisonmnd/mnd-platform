import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LA CLIENTE ÉCRIT SA FICHE RATTACHÉE (migration 0285), ÉPROUVÉE — 3 décembre 2026.
   `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node scripts/verifie-la-fiche-rattachee.mjs`
   `--prouve` : la faute est remise dans la migration (en mémoire) et le banc doit crier.
   Sans PGlite, la partie SQL saute (le texte se vérifie quand même).

   La maquette : les rôles, auth.uid, `staff` et `clients`, `is_staff` et
   `mon_dossier` (0027), les trois règles de 0027 telles quelles (cli_sel,
   cli_ins, cli_upd), le déclencheur de 0210 mot pour mot. Puis le geste de
   Ma Couronne, tel que sync.ts l'envoie : un `upsert` (INSERT … ON CONFLICT
   DO UPDATE) de la cliente sur sa fiche née au comptoir et rattachée à son
   compte. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const lis = (f) => readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
let n = 0; let ko = 0;
const dit = (nom, attendu, obtenu) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) { ko++; process.exitCode = 1; }
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${JSON.stringify(obtenu)}\n       attendu ${JSON.stringify(attendu)}`}`);
};

const MIG = lis('supabase/migrations/0285_la_cliente_ecrit_sa_fiche_rattachee.sql');
const M0210 = lis('supabase/migrations/0210_un_compte_une_fiche.sql');
const bloc = (sql, k) => { const i = sql.indexOf(`-- ⟨${k}⟩\n`); const f = sql.indexOf(`-- ⟨/${k}⟩`); return i >= 0 && f > i ? sql.slice(i + `-- ⟨${k}⟩\n`.length, f) : ''; };
const BLOC = bloc(MIG, '0285');
const TRIGGER_0210 = bloc(M0210, '0210');

/* ── Le texte ─────────────────────────────────────────────────────────── */
dit('0285 : la règle d insertion est refaite, avec les trois voies (équipe, sa propre fiche, sa fiche rattachée), rejouable', [true, true, true],
  [/drop policy if exists cli_ins on public\.clients;/.test(BLOC),
    /create policy cli_ins on public\.clients for insert to authenticated\s*with check \(public\.is_staff\(\) or id = \(auth\.uid\(\)\)::text or id = public\.mon_dossier\(\)\);/.test(BLOC),
    !/cli_upd|cli_sel|cli_del/.test(BLOC)]);
dit('0285 : aucun tiret long dans le SQL, aucune donnée touchée (aucun ordre update, delete ou insert : seule la règle)', [false, false],
  [/—/.test(BLOC), /^\s*(update|delete|insert)\b/im.test(BLOC)]);
dit('le déclencheur de 0210 se lit (la maquette le rejoue tel quel)', true, TRIGGER_0210.includes('create trigger une_fiche_par_compte'));

/* ── Le vrai SQL, dans PGlite ─────────────────────────────────────────── */
const chargePGlite = async () => {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};
const PGlite = await chargePGlite();

const UID = '11111111-1111-4111-8111-111111111111';
const AUTRE = '22222222-2222-4222-8222-222222222222';
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.staff (user_id uuid primary key, role text, created_at timestamptz default now());
  create table public.clients (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  create function public.mon_dossier() returns text language sql stable security definer set search_path = public as $$ select id from public.clients where data ->> 'authUserId' = (auth.uid())::text limit 1 $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant all on all tables in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  alter table public.clients enable row level security;
  -- 0027, telles quelles.
  create policy cli_sel on public.clients for select to authenticated using (public.is_staff() or id = (auth.uid())::text or id = public.mon_dossier());
  create policy cli_ins on public.clients for insert to authenticated with check (public.is_staff() or id = (auth.uid())::text);
  create policy cli_upd on public.clients for update to authenticated using (public.is_staff() or id = (auth.uid())::text or id = public.mon_dossier()) with check (public.is_staff() or id = (auth.uid())::text or id = public.mon_dossier());
  ${TRIGGER_0210}
  insert into public.staff (user_id, role) values (gen_random_uuid(), 'equipe');
  insert into public.clients (id, branch_id, data) values
    ('fiche-du-comptoir', 'b1', '{"name":"Fiche rattachée","authUserId":"${UID}"}'),
    ('fiche-d-une-autre', 'b1', '{"name":"Une autre","authUserId":"${AUTRE}"}');`;

/** Le geste de la cliente, tel que sync.ts l'envoie (upsert = INSERT … ON CONFLICT DO UPDATE). Rend le message d'erreur, ou ''. */
const commeElle = `set local role authenticated; select set_config('request.jwt.claim.sub', '${UID}', true), set_config('request.jwt.claims', '{"role":"authenticated"}', true);`;
const geste = async (base, sql) => {
  try { await base.exec(`begin; ${commeElle} ${sql} commit;`); return ''; } catch (e) { try { await base.exec('rollback;'); } catch { /* déjà annulée */ } return String(e?.message ?? e); }
};
const upsertDe = (id, data) => `insert into public.clients (id, branch_id, data) values ('${id}', 'b1', '${data}'::jsonb) on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;`;
const NOUVELLES = '{"name":"Fiche rattachée","authUserId":"' + UID + '","nouvelles":{"oui":true,"le":"2026-12-03","par":"couronne"}}';

const joue = async (migration) => {
  const base = new PGlite();
  await base.exec(MAQUETTE);
  if (migration) await base.exec(migration);
  const r = {};
  r.saFiche = await geste(base, upsertDe('fiche-du-comptoir', NOUVELLES));
  r.nouvelles = (await base.query("select data->'nouvelles'->>'oui' as o from public.clients where id = 'fiche-du-comptoir'")).rows[0].o;
  r.uneAutre = await geste(base, upsertDe('fiche-d-une-autre', '{"name":"Une autre","authUserId":"' + AUTRE + '","nouvelles":{"oui":true}}'));
  r.autreIntacte = (await base.query("select data ? 'nouvelles' as p from public.clients where id = 'fiche-d-une-autre'")).rows[0].p;
  r.uneNeuve = await geste(base, upsertDe('fiche-neuve', '{"name":"Neuve"}'));
  r.laSienne = await geste(base, upsertDe(UID, '{"name":"La mienne"}'));
  r.compte = (await base.query('select count(*)::int as n from public.clients')).rows[0].n;
  await base.close();
  return r;
};

if (!PGlite) {
  console.log('SAUTE 0285 ne se joue pas ici, PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const avant = await joue('');
  const apres = await joue(BLOC);
  if (process.env.BANC_DIT) console.log(JSON.stringify({ avant, apres }, null, 1));
  dit('AVANT 0285 : le upsert de la cliente sur sa fiche rattachée est refusé par la RLS, la réponse ne s écrit pas', [true, null],
    [/row-level security/i.test(avant.saFiche), avant.nouvelles]);
  dit('APRÈS 0285 : le même geste passe, la réponse est sur sa fiche', ['', 'true'], [apres.saFiche, apres.nouvelles]);
  dit('... une autre fiche reste hors de sa portée (refusée, intacte)', [true, false], [/row-level security/i.test(apres.uneAutre), apres.autreIntacte]);
  dit('... une fiche neuve à un autre identifiant reste refusée ; la sienne (id = compte) se crée comme avant', [true, '', 3],
    [/row-level security/i.test(apres.uneNeuve), apres.laSienne, apres.compte]);
  if (prouve) {
    const casse = BLOC.replace(' or id = public.mon_dossier()', '');
    const r = casse === BLOC ? null : await joue(casse);
    const crie = !r || r.saFiche !== '' || r.nouvelles !== 'true';
    console.log(`${crie ? 'CRIE ' : 'MUETTE'} la voie de la fiche rattachee retiree de cli_ins`);
    console.log(crie ? '\nLa preuve tient : 1 faute, le banc crie.' : '\n1 faute sans cri.');
    if (!crie) process.exitCode = 1;
  }
}
console.log(ko ? `\n${ko} echec(s) sur ${n}.` : `\nTout tient (${n} controles).`);
