import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LE PAYEUR QUI GÈRE TOUT VOIT LES SIENS (migration 0303), ÉPROUVÉ — 18 décembre 2026.
   `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node scripts/verifie-le-payeur-voit-les-siens.mjs`
   `--prouve` : chaque faute est remise dans la migration (en mémoire) et le banc doit crier.
   Sans PGlite, la partie SQL saute (le texte se vérifie quand même).

   LA MAQUETTE EST LA BASE TELLE QU'ELLE EST : `est_ma_tete` de 0076 (relue en
   base le 18 décembre, mot pour mot) AVANT ; celle de 0303 APRÈS. Les tables
   `clients`, `families`, `invoices` ; `cli_sel` par est_ma_tete(id) et une
   lecture des pièces par est_ma_tete(clientId), comme en base.

   Les scènes (têtes inventées) :
   · le MARI, qui règle et ne se coiffe pas (`payeuseSeulement`), compte
     rattaché ; sa FEMME, adulte sans date de naissance, membre du foyer ;
   · la MÈRE, qui règle ET se coiffe, compte rattaché ; sa GRANDE fille
     (majeure) et son PETIT (mineur) ;
   · une TÊTE D'À CÔTÉ, sans aucun lien.
   Avant : le mari ne voit rien de sa femme. Après : il voit sa fiche et ses
   pièces. La mère, avant comme après, voit le petit et jamais la grande. La
   femme, si elle ouvrait un compte, ne verrait que les pièces à SON nom,
   jamais celles au nom du mari. Personne ne voit la tête d'à côté. */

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

const MIG = lis('supabase/migrations/0303_le_payeur_qui_gere_tout_voit_les_siens.sql');
const M0076 = lis('supabase/migrations/0076_ma_couronne_voit_les_formules.sql');
const bloc = (sql, k) => { const i = sql.indexOf(`-- ⟨${k}⟩\n`); const f = sql.indexOf(`-- ⟨/${k}⟩`); return i >= 0 && f > i ? sql.slice(i + `-- ⟨${k}⟩\n`.length, f) : ''; };
const BLOC = bloc(MIG, '0303');
const AVANT = (() => { const i = M0076.indexOf('create or replace function public.est_ma_tete(cible text)'); const f = M0076.indexOf('grant execute on function public.est_ma_tete(text) to authenticated;'); return i >= 0 && f > i ? M0076.slice(i, f + 'grant execute on function public.est_ma_tete(text) to authenticated;'.length) : ''; })();

/* ── Le texte ─────────────────────────────────────────────────────────── */
dit('0303 : une seule fonction, est_ma_tete, rejouable, mêmes droits qu en 0076 ; aucune règle, aucune table, aucune donnée touchée',
  [true, 1, true, true, false, false],
  [/create or replace function public\.est_ma_tete\(cible text\)/.test(BLOC), BLOC.split('create or replace function').length - 1,
    /revoke all on function public\.est_ma_tete\(text\) from public;\s*grant execute on function public\.est_ma_tete\(text\) to authenticated;/.test(BLOC),
    /security definer/.test(BLOC) && /set search_path = public/.test(BLOC),
    /create policy|alter table|create table/.test(BLOC), /^\s*(update|delete|insert)\b/im.test(BLOC)]);
dit('0303 garde les trois branches de 0076 mot pour mot, et en ajoute une quatrième : le payeur qui ne se coiffe pas, par texte et non par cast',
  [true, true, true, true, false],
  [BLOC.includes("cible = (auth.uid())::text"), BLOC.includes("moi.data->>'authUserId' = (auth.uid())::text"),
    BLOC.includes("(nullif(enfant.data->>'birthday', ''))::date > (current_date - interval '18 years')"),
    BLOC.includes("payeur.data->>'payeuseSeulement' = 'true'"), /payeuseSeulement'\)::boolean/.test(BLOC)]);
dit('0303 : la tête n est jamais le payeur lui-même ; une tête archivée reste fermée ; aucun tiret long', [true, true, false],
  [BLOC.includes('tete.id <> payeur.id'), BLOC.includes("coalesce(tete.data->>'archived', '') <> 'true'"), /—/.test(BLOC)]);
dit('la maquette lit est_ma_tete de 0076 telle quelle (la base avant 0303)', [true, true], [AVANT.includes('payerClientId'), AVANT.includes("interval '18 years'")]);

/* ── Le vrai SQL, dans PGlite ─────────────────────────────────────────── */
const chargePGlite = async () => {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};
const PGlite = await chargePGlite();

const MARI = '11111111-1111-4111-8111-111111111111';
const MERE = '22222222-2222-4222-8222-222222222222';
const FEMME = '33333333-3333-4333-8333-333333333333';
const MAQUETTE = (estMaTete) => `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.staff (user_id uuid primary key, role text, created_at timestamptz default now());
  create table public.clients (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create table public.families (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  ${estMaTete}
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant all on all tables in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  alter table public.clients enable row level security;
  alter table public.families enable row level security;
  alter table public.invoices enable row level security;
  create policy cli_sel on public.clients for select to authenticated using (public.is_staff() or public.est_ma_tete(id));
  create policy fam_sel on public.families for select to authenticated using (true);
  create policy inv_sel on public.invoices for select to authenticated using (public.is_staff() or public.est_ma_tete(data->>'clientId'));
  insert into public.staff (user_id, role) values (gen_random_uuid(), 'equipe');
  insert into public.families (id, branch_id, data) values
    ('fam-mari', 'b1', '{"payerClientId":"mari"}'),
    ('fam-mere', 'b1', '{"payerClientId":"mere"}');
  insert into public.clients (id, branch_id, data) values
    ('mari',   'b1', '{"name":"Monsieur du banc","payeuseSeulement":true,"familyId":"fam-mari","authUserId":"${MARI}"}'),
    ('femme',  'b1', '{"name":"Madame du banc","familyId":"fam-mari"}'),
    ('partie', 'b1', '{"name":"Partie du banc","familyId":"fam-mari","archived":true}'),
    ('mere',   'b1', '{"name":"Maman du banc","familyId":"fam-mere","birthday":"1985-01-01","authUserId":"${MERE}"}'),
    ('grande', 'b1', '{"name":"Grande du banc","familyId":"fam-mere","birthday":"2004-06-01"}'),
    ('petit',  'b1', '{"name":"Petit du banc","familyId":"fam-mere","birthday":"2020-06-01"}'),
    ('acote',  'b1', '{"name":"A cote du banc"}');
  insert into public.invoices (id, branch_id, data) values
    ('f-femme', 'b1', '{"kind":"facture","clientId":"femme","number":"F-1"}'),
    ('f-mari',  'b1', '{"kind":"facture","clientId":"mari","number":"F-2"}'),
    ('f-grande','b1', '{"kind":"facture","clientId":"grande","number":"F-3"}'),
    ('f-petit', 'b1', '{"kind":"facture","clientId":"petit","number":"F-4"}'),
    ('f-acote', 'b1', '{"kind":"facture","clientId":"acote","number":"F-5"}');`;

const comme = (uid) => `set local role authenticated; select set_config('request.jwt.claim.sub', '${uid}', true), set_config('request.jwt.claims', '{"role":"authenticated"}', true);`;
const voit = async (base, uid) => {
  await base.exec(`begin; ${comme(uid)}`);
  try {
    const fiches = (await base.query('select id from public.clients order by id')).rows.map((r) => r.id);
    const pieces = (await base.query("select data->>'number' as n from public.invoices order by 1")).rows.map((r) => r.n);
    return { fiches, pieces };
  } finally { await base.exec('rollback;'); }
};

const joue = async (estMaTete) => {
  const base = new PGlite();
  await base.exec(MAQUETTE(estMaTete));
  const r = { mari: await voit(base, MARI), mere: await voit(base, MERE), femme: await voit(base, FEMME) };
  /* La femme ouvre un compte sur SA fiche : elle ne voit que le sien. */
  await base.exec(`update public.clients set data = data || '{"authUserId":"${FEMME}"}'::jsonb where id = 'femme';`);
  r.femmeAvecCompte = await voit(base, FEMME);
  await base.close();
  return r;
};

if (!PGlite) {
  console.log('SAUTE 0303 ne se joue pas ici, PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const avant = await joue(AVANT);
  const apres = await joue(BLOC);
  if (process.env.BANC_DIT) console.log(JSON.stringify({ avant, apres }, null, 1));
  dit('AVANT 0303 (la base telle qu elle est) : le mari voit sa fiche et sa pièce, rien de sa femme',
    [['mari'], ['F-2']], [avant.mari.fiches, avant.mari.pieces]);
  dit('APRÈS 0303 : le mari voit sa femme, sa fiche et sa pièce ; jamais la tête archivée, jamais la tête d à côté',
    [['femme', 'mari'], ['F-1', 'F-2']], [apres.mari.fiches, apres.mari.pieces]);
  dit('la mère qui se coiffe voit le petit, jamais la grande, avant comme après',
    [['mere', 'petit'], ['F-4'], ['mere', 'petit'], ['F-4']], [avant.mere.fiches, avant.mere.pieces, apres.mere.fiches, apres.mere.pieces]);
  dit('la femme sans compte ne voit rien ; avec un compte sur sa fiche, elle voit sa fiche et SA pièce, jamais celle au nom du mari',
    [[], [], ['femme'], ['F-1']], [apres.femme.fiches, apres.femme.pieces, apres.femmeAvecCompte.fiches, apres.femmeAvecCompte.pieces]);
  dit('avant 0303, la femme avec un compte voyait déjà le sien et rien d autre (rien ne lui est retiré)', [['femme'], ['F-1']], [avant.femmeAvecCompte.fiches, avant.femmeAvecCompte.pieces]);
  if (prouve) {
    const PANNES = [
      ['la quatrième branche manque (0076 telle quelle)', AVANT],
      ['le payeur qui se coiffe voit aussi les adultes (la garde payeuseSeulement saute)', BLOC.replace("and payeur.data->>'payeuseSeulement' = 'true'\n", '')],
      ['une tête archivée reste ouverte au payeur', BLOC.replace("and coalesce(tete.data->>'archived', '') <> 'true'\n", '')],
      ['n importe quel compte passe pour le payeur', BLOC.replace("payeur.id = (auth.uid())::text\n          or payeur.data->>'authUserId' = (auth.uid())::text", 'true')],
    ];
    let muettes = 0;
    for (const [nom, sql] of PANNES) {
      if (sql === BLOC) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const r = await joue(sql);
      if (process.env.BANC_DIT) console.log(`[${nom}] ${JSON.stringify(r)}`);
      const crie = JSON.stringify(r.mari) !== JSON.stringify({ fiches: ['femme', 'mari'], pieces: ['F-1', 'F-2'] })
        || JSON.stringify(r.mere) !== JSON.stringify({ fiches: ['mere', 'petit'], pieces: ['F-4'] })
        || JSON.stringify(r.femme) !== JSON.stringify({ fiches: [], pieces: [] })
        || JSON.stringify(r.femmeAvecCompte) !== JSON.stringify({ fiches: ['femme'], pieces: ['F-1'] });
      console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${nom}`);
      if (!crie) muettes++;
    }
    console.log(muettes === 0 ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
    if (muettes) process.exitCode = 1;
  }
}
console.log(ko ? `\n${ko} echec(s) sur ${n}.` : `\nTout tient (${n} controles).`);
