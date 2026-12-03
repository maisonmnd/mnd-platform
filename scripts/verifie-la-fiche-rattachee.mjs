import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LA CLIENTE ÉCRIT SA FICHE RATTACHÉE (migration 0285), ÉPROUVÉE — 3 décembre 2026.
   `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node scripts/verifie-la-fiche-rattachee.mjs`
   `--prouve` : chaque faute est remise dans la migration (en mémoire) et le banc doit crier.
   Sans PGlite, la partie SQL saute (le texte se vérifie quand même).

   LA MAQUETTE EST LA BASE TELLE QU'ELLE EST (relue le 3 décembre 2026,
   pg_policy), PAS LES FICHIERS DE MIGRATION : 0027 n'a jamais été exécutée.
   Les rôles, auth.uid, `staff`, `clients`, `families` ; `is_staff` ;
   `est_ma_tete` mot pour mot (0076) ; `cli_sel` par est_ma_tete, `cli_ins`
   et `cli_upd` de 0006 (id = auth.uid), `cli_del` ; le déclencheur de 0210.
   Puis le geste de Ma Couronne, tel que sync.ts l'envoie : un `upsert`
   (INSERT … ON CONFLICT DO UPDATE) de la cliente sur sa fiche née au
   comptoir et rattachée à son compte, et sur une tête de son foyer. */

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
const M0076 = lis('supabase/migrations/0076_ma_couronne_voit_les_formules.sql');
const bloc = (sql, k) => { const i = sql.indexOf(`-- ⟨${k}⟩\n`); const f = sql.indexOf(`-- ⟨/${k}⟩`); return i >= 0 && f > i ? sql.slice(i + `-- ⟨${k}⟩\n`.length, f) : ''; };
const BLOC = bloc(MIG, '0285');
const TRIGGER_0210 = bloc(M0210, '0210');
const EST_MA_TETE = (() => { const i = M0076.indexOf('create or replace function public.est_ma_tete(cible text)'); const f = M0076.indexOf('grant execute on function public.est_ma_tete(text) to authenticated;'); return i >= 0 && f > i ? M0076.slice(i, f + 'grant execute on function public.est_ma_tete(text) to authenticated;'.length) : ''; })();

/* ── Le texte ─────────────────────────────────────────────────────────── */
dit('0285 : cli_ins et cli_upd refaites par est_ma_tete(id), rejouables ; rien d autre (ni cli_sel, ni cli_del, ni mon_dossier)', [true, true, true, true],
  [/drop policy if exists cli_ins on public\.clients;\s*create policy cli_ins on public\.clients for insert to authenticated\s*with check \(public\.is_staff\(\) or public\.est_ma_tete\(id\)\);/.test(BLOC),
    /drop policy if exists cli_upd on public\.clients;\s*create policy cli_upd on public\.clients for update to authenticated\s*using \(public\.is_staff\(\) or public\.est_ma_tete\(id\)\)\s*with check \(public\.is_staff\(\) or public\.est_ma_tete\(id\)\);/.test(BLOC),
    !/cli_sel|cli_del|effacement_par_la_direction|mon_dossier/.test(BLOC), BLOC.split('create policy').length === 3]);
dit('0285 : aucun tiret long dans le SQL, aucune donnée touchée (aucun ordre update, delete ou insert : seules les règles)', [false, false],
  [/—/.test(BLOC), /^\s*(update|delete|insert)\b/im.test(BLOC)]);
dit('la maquette lit est_ma_tete (0076) et le déclencheur de 0210 tels quels', [true, true], [EST_MA_TETE.includes('payerClientId'), TRIGGER_0210.includes('create trigger une_fiche_par_compte')]);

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
  create table public.families (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  ${EST_MA_TETE}
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant all on all tables in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  alter table public.clients enable row level security;
  alter table public.families enable row level security;
  -- La base telle qu'elle est : cli_sel par est_ma_tete, cli_ins et cli_upd de 0006, cli_del.
  create policy cli_sel on public.clients for select to authenticated using (public.is_staff() or public.est_ma_tete(id));
  create policy cli_ins on public.clients for insert to authenticated with check (public.is_staff() or id = (auth.uid())::text);
  create policy cli_upd on public.clients for update to authenticated using (public.is_staff() or id = (auth.uid())::text) with check (public.is_staff() or id = (auth.uid())::text);
  create policy cli_del on public.clients for delete to authenticated using (public.is_staff());
  ${TRIGGER_0210}
  insert into public.staff (user_id, role) values (gen_random_uuid(), 'equipe');
  insert into public.families (id, branch_id, data) values ('fam1', 'b1', '{"payerClientId":"fiche-du-comptoir"}');
  insert into public.clients (id, branch_id, data) values
    ('fiche-du-comptoir', 'b1', '{"name":"Fiche rattachée","authUserId":"${UID}"}'),
    ('tete-du-foyer', 'b1', '{"name":"Sa fille","familyId":"fam1","birthday":"2018-01-01"}'),
    ('fiche-d-une-autre', 'b1', '{"name":"Une autre","authUserId":"${AUTRE}"}');`;

/** Le geste de la cliente, tel que sync.ts l'envoie (upsert = INSERT … ON CONFLICT DO UPDATE). Rend le message d'erreur, ou ''. */
const commeElle = `set local role authenticated; select set_config('request.jwt.claim.sub', '${UID}', true), set_config('request.jwt.claims', '{"role":"authenticated"}', true);`;
const geste = async (base, sql) => {
  try { await base.exec(`begin; ${commeElle} ${sql} commit;`); return ''; } catch (e) { try { await base.exec('rollback;'); } catch { /* déjà annulée */ } return String(e?.message ?? e); }
};
const upsertDe = (id, data) => `insert into public.clients (id, branch_id, data) values ('${id}', 'b1', '${data}'::jsonb) on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;`;
const NOUVELLES = `{"name":"Fiche rattachée","authUserId":"${UID}","nouvelles":{"oui":true,"le":"2026-12-03","par":"couronne"}}`;
const lit = async (base, id, champ) => (await base.query(`select data->>'${champ}' as v from public.clients where id = '${id}'`)).rows[0]?.v ?? null;

const joue = async (migration) => {
  const base = new PGlite();
  await base.exec(MAQUETTE);
  if (migration) await base.exec(migration);
  const r = {};
  r.saFiche = await geste(base, upsertDe('fiche-du-comptoir', NOUVELLES));
  r.nouvelles = await lit(base, 'fiche-du-comptoir', 'nouvelles');
  /* Une mise à jour nue (sans conflit) : refusée en silence par 0006 (zéro ligne), passe après. */
  r.majNue = await geste(base, `update public.clients set data = data || '{"langue":"en"}'::jsonb where id = 'fiche-du-comptoir';`);
  r.langue = await lit(base, 'fiche-du-comptoir', 'langue');
  r.saFille = await geste(base, upsertDe('tete-du-foyer', '{"name":"Sa fille","familyId":"fam1","birthday":"2018-01-01","lockCountDeclare":120}'));
  r.locksDeLaFille = await lit(base, 'tete-du-foyer', 'lockCountDeclare');
  r.uneAutre = await geste(base, upsertDe('fiche-d-une-autre', `{"name":"Une autre","authUserId":"${AUTRE}","nouvelles":{"oui":true}}`));
  r.autreIntacte = await lit(base, 'fiche-d-une-autre', 'nouvelles');
  r.uneNeuve = await geste(base, upsertDe('fiche-neuve', '{"name":"Neuve"}'));
  /* Une insertion NUE (sans « on conflict ») : seule la règle d'insertion la juge. */
  r.neuveNue = await geste(base, `insert into public.clients (id, branch_id, data) values ('fiche-neuve-nue', 'b1', '{"name":"Neuve nue"}'::jsonb);`);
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
  dit('AVANT 0285 (la base telle qu elle est) : le upsert de la cliente sur sa fiche rattachée est refusé par la RLS ; une mise à jour nue ne fait rien ; la tête de son foyer non plus', [true, null, '', null, true, null],
    [/row-level security/i.test(avant.saFiche), avant.nouvelles, avant.majNue, avant.langue, /row-level security/i.test(avant.saFille), avant.locksDeLaFille]);
  dit('APRÈS 0285 : le même geste passe, la réponse est sur sa fiche ; la mise à jour nue aussi ; le parent écrit la tête de son foyer', ['', 'true', '', 'en', '', '120'],
    [apres.saFiche, (await (async () => apres.nouvelles)()) && JSON.parse(apres.nouvelles).oui === true ? 'true' : apres.nouvelles, apres.majNue, apres.langue, apres.saFille, apres.locksDeLaFille]);
  dit('... une autre fiche reste hors de sa portée (refusée, intacte), avant comme après', [true, null, true, null],
    [/row-level security/i.test(avant.uneAutre), avant.autreIntacte, /row-level security/i.test(apres.uneAutre), apres.autreIntacte]);
  dit('... une fiche neuve à un autre identifiant reste refusée (upsert, et insertion nue) ; la sienne (id = compte) se crée comme avant', [true, true, '', 4, true, true, '', 4],
    [/row-level security/i.test(avant.uneNeuve), /row-level security/i.test(avant.neuveNue), avant.laSienne, avant.compte,
      /row-level security/i.test(apres.uneNeuve), /row-level security/i.test(apres.neuveNue), apres.laSienne, apres.compte]);
  if (prouve) {
    const PANNES = [
      ['cli_ins reste celle de 0006', BLOC.replace('for insert to authenticated\n  with check (public.is_staff() or public.est_ma_tete(id));', 'for insert to authenticated\n  with check (public.is_staff() or id = (auth.uid())::text);')],
      ['cli_upd reste celle de 0006', BLOC.replace('using (public.is_staff() or public.est_ma_tete(id))\n  with check (public.is_staff() or public.est_ma_tete(id));', 'using (public.is_staff() or id = (auth.uid())::text)\n  with check (public.is_staff() or id = (auth.uid())::text);')],
      ['une cliente cree une fiche a n importe quel identifiant', BLOC.replace('with check (public.is_staff() or public.est_ma_tete(id));\n\ndrop policy if exists cli_upd', 'with check (true);\n\ndrop policy if exists cli_upd')],
    ];
    let muettes = 0;
    for (const [nom, sql] of PANNES) {
      if (sql === BLOC) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const r = await joue(sql);
      if (process.env.BANC_DIT) console.log(`[${nom}] ${JSON.stringify(r)}`);
      const crie = r.saFiche !== '' || r.majNue !== '' || r.langue !== 'en' || r.saFille !== '' || !/row-level security/i.test(r.uneNeuve) || !/row-level security/i.test(r.neuveNue) || r.compte !== 4;
      console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${nom}`);
      if (!crie) muettes++;
    }
    console.log(muettes === 0 ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
    if (muettes) process.exitCode = 1;
  }
}
console.log(ko ? `\n${ko} echec(s) sur ${n}.` : `\nTout tient (${n} controles).`);
