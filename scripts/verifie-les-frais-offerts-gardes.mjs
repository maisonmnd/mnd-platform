import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LES FRAIS OFFERTS, GARDÉS EN BASE (migration 0296), ÉPROUVÉS — les Portes
   du paiement, vague B des lots serveur, 16 décembre 2026.
   `BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node scripts/verifie-les-frais-offerts-gardes.mjs [--prouve]`
   Sans PGlite, la partie SQL saute (dite) ; le texte se vérifie quand même.
   `--prouve` : chaque faute est remise une à une dans la migration (en
   mémoire, et dans son essai à blanc qui la porte à l'identique), et le banc
   doit crier.

   Ce qu'il vérifie :
   · le texte : la garde de la cliente est celle de 0174 MOT POUR MOT, avec
     `fraisOfferts` dans ses deux listes des rendez-vous ; l'empreinte que
     0296 exige avant de la réécrire est bien celle du corps de 0174 (et
     celle de son propre corps, pour se rejouer) ; la garde neuve (invoker,
     la direction par `est_direction`, le serveur par le rôle) ; sa place
     dans l'ordre des déclencheurs ; le retour arrière ; l'essai à blanc qui
     porte le même bloc ;
   · dans PGlite, sur la maquette de verifie-garde-fiche-d-essai (les rôles,
     la RLS des rendez-vous `own_ins` / `own_upd` telle que la base la
     porte, la garde de 0174) : l'essai à blanc AVANT 0296 (la cliente et
     l'équipe posent la marque) puis APRÈS (plus jamais), TIENT et ne laisse
     rien ; la cliente qui pose, change, retire la marque : rien ne bouge, le
     reste s'écrit ; la cliente qui crée un rendez-vous marqué : la marque
     tombe ; la maîtresse (rôle `maitre`) : rien ne bouge, par la
     modification, la création, « insérer ou modifier » (la synchronisation
     du Trône) ; la direction et le serveur : tout passe ; chaque garde
     tient SEULE (l'autre éteinte) ; aucune écriture ne lève ; 0296 se
     rejoue ; une garde de la cliente qui n'est plus celle de 0174 arrête
     0296 avant qu'il pose quoi que ce soit. */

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
const nuDuSql = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, '');

const M0138 = lis('supabase/migrations/0138_le_parcours_de_l_abonnee.sql');
const M0172 = lis('supabase/migrations/0172_regler_avant_apres.sql');
const M0174 = lis('supabase/migrations/0174_garde_fiche_d_essai.sql');
const MIG = lis('supabase/migrations/0296_les_frais_offerts_gardes.sql');
const ESSAI = lis('supabase/essai_0296_a_blanc.sql');
const EMPREINTE_0174 = '89f77dbd14373ab76c3725ebbf086b08';
const bloc = (sql) => { const i = sql.indexOf('-- ⟨0296⟩\n'); const k = sql.indexOf('-- ⟨/0296⟩'); return i >= 0 && k > i ? sql.slice(i, k + '-- ⟨/0296⟩'.length) : ''; };
const bloc0174 = (sql) => { const i = sql.indexOf('-- ⟨0174⟩\n'); const k = sql.indexOf('-- ⟨/0174⟩'); return sql.slice(i + '-- ⟨0174⟩\n'.length, k); };
const fonction = (sql, nom) => { const i = sql.indexOf(`create or replace function public.${nom}()`); const k = sql.indexOf('end $$;', i); return i < 0 ? '' : sql.slice(i, k + 7); };
const garde0174 = fonction(M0174, 'garde_argent_cliente');
const garde0296 = fonction(MIG, 'garde_argent_cliente');
const neuve = fonction(MIG, 'garde_les_frais_offerts');
const empreinte0296 = /v_empreinte not in \('([0-9a-f]{32})', '([0-9a-f]{32})'\)/.exec(MIG);

/* ── Le texte ─────────────────────────────────────────────────────────── */
const AJOUT = nuDuSql(",\n                                 'fraisOfferts'] loop");
dit('0296 : la garde de la cliente est celle de 0174 mot pour mot, `fraisOfferts` ajouté à ses deux listes des rendez-vous, rien d autre',
  [true, 3, nuDuSql(garde0174)],
  [garde0296.length > 3000, garde0296.split("'fraisOfferts'").length, nuDuSql(garde0296).split(AJOUT).join("]loop")]);
const listeCreation = /if tg_op = 'INSERT' then[\s\S]*?foreach cle in array array\[([\s\S]*?)\] loop/.exec(garde0296)?.[1] ?? '';
const listeModif = /else\s+-- Modif cliente[\s\S]*?foreach cle in array array\[([\s\S]*?)\] loop/.exec(garde0296)?.[1] ?? '';
dit('0296 : `fraisOfferts` dans la liste de la création (retiré) ET dans celle de la modification (la valeur d avant)', [true, true],
  [/'fraisOfferts'/.test(listeCreation), /'fraisOfferts'/.test(listeModif)]);
dit('0296 : avant de réécrire la garde, il exige l empreinte du corps de 0174 (celle que la base porte, lue au catalogue le 16 décembre) ou la sienne, sinon il s arrête',
  [EMPREINTE_0174, true, true],
  [empreinte0296?.[1], /raise exception '0296 : la garde de la cliente \(garde_argent_cliente\) n''est pas celle de 0174/.test(MIG),
    MIG.indexOf('do $verifie$') > MIG.indexOf('-- ⟨0296⟩') && MIG.indexOf('do $verifie$') < MIG.indexOf('create or replace function public.garde_argent_cliente()')]);
dit('0296 : la garde neuve juge l écrivain tel qu il est (invoker), le serveur par son rôle, la direction par est_direction (0089), et ne retire que la marque',
  [true, true, true, true, true],
  [/language plpgsql security invoker set search_path = public, pg_temp as \$\$/.test(neuve),
    /if current_user not in \('authenticated', 'anon'\) then\s+return new;/.test(neuve),
    /if coalesce\(public\.est_direction\(\), false\) then\s+return new;/.test(neuve),
    /v_gardee := \(new\.data - 'fraisOfferts'\) \|\| jsonb_build_object\('fraisOfferts', old\.data -> 'fraisOfferts'\);/.test(neuve)
      && /v_gardee := new\.data - 'fraisOfferts';/.test(neuve),
    !/raise exception/.test(neuve)]);
dit('0296 : le déclencheur, avant création ou modification des rendez-vous, rejouable',
  true, /drop trigger if exists garde_les_frais_offerts_biu on public\.appointments;\s*create trigger garde_les_frais_offerts_biu\s*before insert or update on public\.appointments\s*for each row execute function public\.garde_les_frais_offerts\(\);/.test(MIG));
{
  /* L'ordre (0262 : par le nom, octet par octet), face aux déclencheurs des rendez-vous. */
  const octets = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
  const noms = new Set();
  for (const f of readdirSync(path.join(racine, 'supabase/migrations'))) {
    if (!f.endsWith('.sql')) continue;
    for (const m of lis(`supabase/migrations/${f}`).matchAll(/create\s+trigger\s+([a-z_][a-z0-9_]*)\s+(?:before|after)[^;]*?\bon\s+public\.appointments\b/gi)) noms.add(m[1].toLowerCase());
  }
  /* 0262 pose les siens par un `execute format(…)` sur chaque table : nommés ici. */
  for (const x of ['a_rien_a_ecrire', 'appointments_touch', 'z_l_heure_ne_bouge_pas']) noms.add(x);
  const avant = [...noms].filter((x) => x !== 'garde_les_frais_offerts_biu').sort(octets);
  const place = [...avant, 'garde_les_frais_offerts_biu'].sort(octets);
  const i = place.indexOf('garde_les_frais_offerts_biu');
  dit('0296 : sa place parmi les déclencheurs des rendez-vous du dépôt : après a_rien_a_ecrire et garde_argent_cliente_biu, avant garde_reservation_cliente_biu et z_l_heure_ne_bouge_pas',
    [true, true, true, true],
    [place.indexOf('a_rien_a_ecrire') < i, place.indexOf('garde_argent_cliente_biu') < i,
      i < place.indexOf('garde_reservation_cliente_biu'), i < place.indexOf('z_l_heure_ne_bouge_pas')]);
}
dit('0296 : le retour arrière est écrit (le déclencheur, puis le bloc de 0174)', [true, true],
  [/--\s+drop trigger if exists garde_les_frais_offerts_biu on public\.appointments;/.test(MIG), /rejouer le\n-- bloc ⟨0174⟩/.test(MIG)]);
dit('0296 : son essai à blanc porte le MÊME bloc, entre ses mesures, et finit par une exception qui annule tout (ZZ296) ; aucun commit ; aucun tiret long',
  [true, true, true, true, false, false],
  [bloc(ESSAI) === bloc(MIG) && bloc(MIG).length > 3000, ESSAI.indexOf('do $avant$') > 0 && ESSAI.indexOf('do $avant$') < ESSAI.indexOf('-- ⟨0296⟩'),
    ESSAI.indexOf('do $essai$') > ESSAI.indexOf('-- ⟨/0296⟩'), /raise exception 'ESSAI 0296 : % \| %'[^;]*;\s*end \$essai\$;\s*$/.test(ESSAI),
    /\bcommit\b/i.test(ESSAI.replace(/--[^\n]*/g, '')), /—/.test(ESSAI.replace(/--[^\n]*/g, ''))]);
dit('0296 et son essai : rien que la mise en ligne refuse (ni drop table, ni truncate, ni delete from, ni drop column)', [false, false],
  [/\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column)\b/i.test(MIG.replace(/--[^\n]*/g, '')),
    /\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column)\b/i.test(ESSAI.replace(/--[^\n]*/g, ''))]);
dit('0296 : aucun nom de cliente, aucune clé (dépôt public)', false, /eyJ[A-Za-z0-9_-]{20,}|sk_live|service_role_key/i.test(MIG + ESSAI));

/* ── Le vrai SQL, dans PGlite ─────────────────────────────────────────── */
const chargePGlite = async () => {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try { const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href); return m?.PGlite ?? null; } catch { return null; }
};
const PGlite = await chargePGlite();

/* La maquette de verifie-garde-fiche-d-essai, avec ce que la base porte de
   plus pour les rendez-vous : `est_direction` (0089), `est_ma_tete` (0076,
   réduite à « ma fiche, mon compte »), la RLS `own_*` (lue au catalogue). */
const MAQUETTE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant anon, authenticated, service_role to current_user;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid $$;
  create table public.staff (user_id uuid primary key, role text, created_at timestamptz default now());
  create table public.clients (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create table public.appointments (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
  create function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;
  create function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$
    select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;
  create function public.est_ma_tete(cible text) returns boolean language sql stable security definer set search_path = public as $$ select cible = (auth.uid())::text $$;
  create function public.mon_dossier() returns text language sql stable security definer set search_path = public as $$ select id from public.clients where data ->> 'authUserId' = (auth.uid())::text limit 1 $$;
  create function public.abo_iso(t timestamptz) returns text language sql immutable as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;
  create function public.abo_aujourdhui() returns date language sql stable as $$ select current_date $$;
  create function public.abo_maintenant() returns timestamptz language sql stable as $$ select now() $$;
  create function public.abo_num(x jsonb) returns numeric language sql immutable as $$ select 0::numeric $$;
  create function public.abo_vrai(x jsonb) returns boolean language sql immutable as $$ select false $$;
  create function public.abo_etat_de_la_seance(a jsonb, jour date) returns text language sql stable as $$ select 'a-venir'::text $$;
  ${M0138.slice(M0138.indexOf('create or replace function public.ecriture_de_la_maison()'), M0138.indexOf("-- UNE CLIENTE N'ÉCRIT JAMAIS UN CONTRAT"))}
  ${M0172.slice(M0172.indexOf('create or replace function public.argent_verse_sur_le_rdv'), M0172.indexOf('-- ③'))}
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant all on all tables in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema public to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  revoke all on function public.abo_num(jsonb), public.abo_vrai(jsonb), public.abo_aujourdhui(), public.abo_maintenant(), public.abo_etat_de_la_seance(jsonb, date) from public, anon, authenticated;
  alter table public.appointments enable row level security;
  create policy own_sel on public.appointments for select to authenticated using (is_staff() or est_ma_tete(data ->> 'clientId'));
  create policy own_ins on public.appointments for insert to authenticated with check (is_staff() or est_ma_tete(data ->> 'clientId'));
  create policy own_upd on public.appointments for update to authenticated using (is_staff() or est_ma_tete(data ->> 'clientId')) with check (is_staff() or est_ma_tete(data ->> 'clientId'));
  create policy service_tout on public.appointments for all to service_role using (true) with check (true);
  ${bloc0174(M0174)}`;

const CLIENTE = '33333333-3333-4333-8333-333333333333';
const MAITRE = '22222222-2222-4222-8222-222222222222';
const SOUVERAIN = '11111111-1111-4111-8111-111111111111';
const GERANT = '44444444-4444-4444-8444-444444444444';
const PERSONNES = `insert into public.staff (user_id, role, created_at) values
  ('${MAITRE}', 'maitre', now() - interval '3 days'), ('${SOUVERAIN}', 'souverain', now() - interval '2 days'), ('${GERANT}', 'gerant', now() - interval '1 day');`;

const casse = (a, b) => (MIG.includes(a) ? { mig: MIG.replace(a, () => b), essai: ESSAI.includes(a) ? ESSAI.replace(a, () => b) : '' } : null);

/** Une base neuve : la maquette, les personnes, puis `dabord` (la migration, ou rien). */
const nouvelleBase = async (dabord = '') => {
  const base = new PGlite();
  await base.exec(MAQUETTE);
  await base.exec(PERSONNES);
  if (dabord) await base.exec(dabord);
  return base;
};

/** Ce qu'un écrivain obtient : il écrit (en se faisant passer pour lui), on relit la marque et la note. */
const ecrit = async (base, qui, sql) => {
  const sub = { cliente: CLIENTE, maitre: MAITRE, souverain: SOUVERAIN, gerant: GERANT }[qui];
  let erreur = null;
  try {
    await base.transaction(async (tx) => {
      if (qui === 'serveur') {
        await tx.exec(`select set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.sub', '', true); set local role service_role;`);
      } else {
        await tx.exec(`select set_config('request.jwt.claim.sub', '${sub}', true), set_config('request.jwt.claims', '${JSON.stringify({ role: 'authenticated', sub })}', true); set local role authenticated;`);
      }
      await tx.exec(sql);
    });
  } catch (e) { erreur = String(e?.message ?? e); }
  return erreur;
};
const lit = async (base, id) => (await base.query('select data from public.appointments where id = $1', [id])).rows[0]?.data ?? null;
const sceau = (d) => (d && d.fraisOfferts ? d.fraisOfferts.sceau ?? '?' : null);
const M1 = { par: 'Direction', le: '2026-12-16T09:00:00.000Z', sceau: 'sceau-m1' };
const M2 = { par: 'Direction', le: '2026-12-16T10:00:00.000Z', sceau: 'sceau-m2' };
const rdv = (id, extra = {}) => JSON.stringify({ id, clientId: CLIENTE, status: 'en attente', note: 'banc', ...extra });

/** Les quatre gestes d'un écrivain, sur deux rendez-vous neufs : poser, changer, retirer, créer. Rend ce qui reste. */
const lesGestes = async (base, qui) => {
  await base.exec("delete from public.appointments where id like 'g-%'");
  await base.query("insert into public.appointments (id, branch_id, data) values ('g-a', 'b1', $1::jsonb), ('g-b', 'b1', $2::jsonb)", [rdv('g-a'), rdv('g-b', { fraisOfferts: M1 })]);
  const e1 = await ecrit(base, qui, `update public.appointments set data = data || '${JSON.stringify({ fraisOfferts: M2, vu: qui })}'::jsonb where id = 'g-a';`);
  const pose = [sceau(await lit(base, 'g-a')), (await lit(base, 'g-a')).vu ?? null];
  const e2 = await ecrit(base, qui, `update public.appointments set data = data || '${JSON.stringify({ fraisOfferts: M2, vu: qui })}'::jsonb where id = 'g-b';`);
  const change = [sceau(await lit(base, 'g-b')), (await lit(base, 'g-b')).vu ?? null];
  await base.query("update public.appointments set data = $1::jsonb where id = 'g-b'", [rdv('g-b', { fraisOfferts: M1 })]);
  const e3 = await ecrit(base, qui, `update public.appointments set data = (data - 'fraisOfferts') || '${JSON.stringify({ vu: qui })}'::jsonb where id = 'g-b';`);
  const retire = [sceau(await lit(base, 'g-b')), (await lit(base, 'g-b')).vu ?? null];
  const e4 = await ecrit(base, qui, `insert into public.appointments (id, branch_id, data) values ('g-c', 'b1', '${rdv('g-c', { fraisOfferts: M2, vu: qui })}'::jsonb);`);
  const c = await lit(base, 'g-c');
  const cree = [sceau(c), c?.vu ?? null];
  return { pose, change, retire, cree, erreurs: [e1, e2, e3, e4].filter(Boolean) };
};

if (!PGlite) {
  console.log('SAUTE la partie SQL : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  /* L'empreinte : celle du corps de 0174 joué ici est celle que 0296 exige (et que la base porte, lue au catalogue). */
  {
    const base = await nouvelleBase();
    const avant = (await base.query("select md5(replace(prosrc, chr(13), '')) as m from pg_proc where oid = 'public.garde_argent_cliente()'::regprocedure")).rows[0].m;
    await base.exec(MIG);
    const apres = (await base.query("select md5(replace(prosrc, chr(13), '')) as m from pg_proc where oid = 'public.garde_argent_cliente()'::regprocedure")).rows[0].m;
    dit('0296 dans PGlite : l empreinte du corps de 0174 est celle qu il exige, et celle qu il pose est la seconde qu il accepte (il se rejoue)',
      [EMPREINTE_0174, empreinte0296?.[2] ?? '?'], [avant, apres]);
    let rejoue = null;
    try { await base.exec(MIG); } catch (e) { rejoue = String(e?.message ?? e); }
    const r = (await base.query(`select (select count(*)::int from pg_trigger where tgrelid = 'public.appointments'::regclass and tgname = 'garde_les_frais_offerts_biu') as t,
      (select prosecdef from pg_proc where oid = 'public.garde_les_frais_offerts()'::regprocedure) as definer,
      has_function_privilege('authenticated', 'public.garde_les_frais_offerts()', 'execute') as equipe`)).rows[0];
    dit('0296 se rejoue sans erreur ; un seul déclencheur ; invoker ; retiré à l équipe (un déclencheur tourne sans ce droit, vu plus bas)', [null, 1, false, false], [rejoue, r.t, r.definer, r.equipe]);
    await base.close();
  }
  /* Une garde de la cliente qui n'est plus celle de 0174 : 0296 s'arrête, rien n'est posé. */
  {
    const base = await nouvelleBase(`create or replace function public.garde_argent_cliente() returns trigger language plpgsql as $$ begin return new; end $$;`);
    let erreur = '';
    try { await base.exec(MIG); } catch (e) { erreur = String(e?.message ?? e); }
    const t = (await base.query("select count(*)::int as t from pg_trigger where tgname = 'garde_les_frais_offerts_biu'")).rows[0].t;
    dit('0296 face à une garde de la cliente changée ailleurs : il s arrête avant d écrire (le message le dit), aucun déclencheur posé', [true, 0],
      [/0296 : la garde de la cliente \(garde_argent_cliente\) n'est pas celle de 0174/.test(erreur), t]);
    await base.close();
  }
  /* L'essai à blanc, avant 0296 puis rejoué après. */
  const joueLEssai = async (essai, dabord) => {
    const base = await nouvelleBase(dabord);
    let message = '(aucun verdict)';
    try { await base.exec(essai); } catch (e) { message = String(e?.message ?? e); }
    const reste = (await base.query("select count(*)::int as n from public.appointments where id like 'essai-0296-%'")).rows[0].n;
    const trigger = (await base.query("select count(*)::int as n from pg_trigger where tgname = 'garde_les_frais_offerts_biu'")).rows[0].n;
    const empreinte = (await base.query("select md5(replace(prosrc, chr(13), '')) as m from pg_proc where oid = 'public.garde_argent_cliente()'::regprocedure")).rows[0].m;
    await base.close();
    return { message, reste, trigger, empreinte };
  };
  const avant = await joueLEssai(ESSAI, '');
  const apres = await joueLEssai(ESSAI, MIG);
  if (process.env.BANC_DIT) console.log(`[avant] ${avant.message}\n[apres] ${apres.message}`);
  dit('essai 0296 joué avant la migration : TIENT ; avant, la cliente et la maîtresse posent la marque ; après, plus jamais ; la direction et le serveur font tout ; rien ne reste, la base est rendue telle quelle',
    [true, true, true, true, true, 0, 0, EMPREINTE_0174],
    [/^ESSAI 0296 : TIENT \|/.test(avant.message),
      /cliente : poser avant \[1 ligne, marque posee, le reste ecrit\] apres \[1 ligne, marque refusee, le reste ecrit\] ; changer apres \[1 ligne, marque gardee, le reste ecrit\] ; retirer apres \[1 ligne, marque gardee, le reste ecrit\] ; creer apres \[1 ligne, marque refusee, le reste ecrit\]/.test(avant.message),
      /equipe : poser avant \[1 ligne, marque posee, le reste ecrit\] apres \[1 ligne, marque refusee, le reste ecrit\] ; changer apres \[1 ligne, marque gardee, le reste ecrit\] ; retirer apres \[1 ligne, marque gardee, le reste ecrit\] ; creer apres \[1 ligne, marque refusee, le reste ecrit\]/.test(avant.message),
      /direction : poser apres \[1 ligne, marque posee, le reste ecrit\] ; changer apres \[1 ligne, marque changee, le reste ecrit\] ; retirer apres \[1 ligne, marque retiree, le reste ecrit\] ; creer apres \[1 ligne, marque posee, le reste ecrit\]/.test(avant.message),
      /serveur : poser apres \[1 ligne, marque posee, le reste ecrit\] ; changer apres \[1 ligne, marque changee, le reste ecrit\] ; retirer apres \[1 ligne, marque retiree, le reste ecrit\] ; creer apres \[1 ligne, marque posee, le reste ecrit\]/.test(avant.message),
      avant.reste, avant.trigger, avant.empreinte]);
  dit('essai 0296 rejoué APRÈS la migration : il tient encore, rien ne reste', [true, 0], [/^ESSAI 0296 : TIENT \|/.test(apres.message), apres.reste]);

  /* Les cas, un par un, sur la base migrée. */
  const base = await nouvelleBase(MIG);
  const cliente = await lesGestes(base, 'cliente');
  dit('la cliente (sa session Ma Couronne) : poser, changer, retirer la marque, rien ne bouge, le reste s écrit ; un rendez-vous qu elle crée marqué perd sa marque ; aucune erreur',
    { pose: [null, 'cliente'], change: ['sceau-m1', 'cliente'], retire: ['sceau-m1', 'cliente'], cree: [null, 'cliente'], erreurs: [] }, cliente);
  const maitre = await lesGestes(base, 'maitre');
  dit('la maîtresse (rôle maitre, hors direction) : pareil, rien ne bouge, le reste s écrit ; aucune erreur',
    { pose: [null, 'maitre'], change: ['sceau-m1', 'maitre'], retire: ['sceau-m1', 'maitre'], cree: [null, 'maitre'], erreurs: [] }, maitre);
  const libre = { pose: ['sceau-m2', 'X'], change: ['sceau-m2', 'X'], retire: [null, 'X'], cree: ['sceau-m2', 'X'], erreurs: [] };
  const pour = (qui) => JSON.parse(JSON.stringify(libre).replaceAll('"X"', JSON.stringify(qui)));
  dit('la direction (souverain) : poser, changer, retirer, créer, tout passe', pour('souverain'), await lesGestes(base, 'souverain'));
  dit('la direction (gérant) : tout passe', pour('gerant'), await lesGestes(base, 'gerant'));
  dit('le serveur (service_role, la clé de service des fonctions) : tout passe', pour('serveur'), await lesGestes(base, 'serveur'));
  {
    /* « Insérer, ou modifier si la ligne existe » : la synchronisation du Trône. */
    await base.query("insert into public.appointments (id, branch_id, data) values ('g-u', 'b1', $1::jsonb) on conflict (id) do update set data = excluded.data", [rdv('g-u', { fraisOfferts: M1 })]);
    const upsert = (d) => `insert into public.appointments (id, branch_id, data) values ('g-u', 'b1', '${d}'::jsonb) on conflict (id) do update set data = excluded.data;`;
    const e1 = await ecrit(base, 'maitre', upsert(rdv('g-u', { note: 'poste en retard' })));
    const a = await lit(base, 'g-u');
    const e2 = await ecrit(base, 'maitre', upsert(rdv('g-u', { fraisOfferts: M2, note: 'rejeu' })));
    const b = await lit(base, 'g-u');
    const e3 = await ecrit(base, 'souverain', upsert(rdv('g-u', { fraisOfferts: M2, note: 'direction' })));
    const c = await lit(base, 'g-u');
    const e4 = await ecrit(base, 'souverain', upsert(rdv('g-u', { note: 'direction retire' })));
    const d = await lit(base, 'g-u');
    const e5 = await ecrit(base, 'maitre', upsert(rdv('g-u', { fraisOfferts: M1, note: 'rejeu du trio retiré' })));
    const e = await lit(base, 'g-u');
    dit('« insérer ou modifier » (la synchronisation) : un poste de l équipe en retard n efface pas la marque et ne la change pas ; la direction la change puis la retire ; le rejeu du trio retiré ne la repose pas ; aucune erreur',
      [['sceau-m1', 'poste en retard'], ['sceau-m1', 'rejeu'], ['sceau-m2', 'direction'], [null, 'direction retire'], [null, 'rejeu du trio retiré'], []],
      [[sceau(a), a.note], [sceau(b), b.note], [sceau(c), c.note], [sceau(d), d.note], [sceau(e), e.note], [e1, e2, e3, e4, e5].filter(Boolean)]);
  }
  {
    /* Une écriture qui ne touche pas la marque : la garde ne la change pas, et ne juge personne. */
    await base.query("insert into public.appointments (id, branch_id, data) values ('g-n', 'b1', $1::jsonb)", [rdv('g-n', { fraisOfferts: M1 })]);
    const e1 = await ecrit(base, 'cliente', "update public.appointments set data = data || '{\"note\":\"vue par elle\"}'::jsonb where id = 'g-n';");
    const n1 = await lit(base, 'g-n');
    dit('une écriture qui ne touche pas la marque passe telle quelle', [null, 'sceau-m1', 'vue par elle'], [e1, sceau(n1), n1.note]);
  }
  {
    /* Chaque garde tient SEULE : l'autre éteinte, la cliente ne pose toujours rien ; la maîtresse, seule la neuve la garde. */
    await base.exec('alter table public.appointments disable trigger garde_les_frais_offerts_biu;');
    const seuleLAncienne = await lesGestes(base, 'cliente');
    const maitreSansLaNeuve = await lesGestes(base, 'maitre');
    await base.exec('alter table public.appointments enable trigger garde_les_frais_offerts_biu; alter table public.appointments disable trigger garde_argent_cliente_biu;');
    const seuleLaNeuve = await lesGestes(base, 'cliente');
    await base.exec('alter table public.appointments enable trigger garde_argent_cliente_biu;');
    const garde = { pose: [null, 'cliente'], change: ['sceau-m1', 'cliente'], retire: ['sceau-m1', 'cliente'], cree: [null, 'cliente'], erreurs: [] };
    dit('la garde de la cliente (0174 + fraisOfferts) tient seule, la neuve éteinte', garde, seuleLAncienne);
    dit('la garde neuve tient seule, celle de la cliente éteinte', garde, seuleLaNeuve);
    dit('… et sans la neuve, la maîtresse poserait la marque (c est elle qui garde l équipe)', ['sceau-m2', 'maitre'], maitreSansLaNeuve.pose);
  }
  {
    /* Rien ne lève : une donnée qui n'est pas un objet, une direction qui ne répond pas. */
    await base.query("insert into public.appointments (id, branch_id, data) values ('g-x', 'b1', $1::jsonb)", [rdv('g-x', { fraisOfferts: M1 })]);
    await base.exec(`create or replace function public.est_direction() returns boolean language plpgsql stable security definer set search_path = public as $$ begin raise exception 'panne'; end $$;`);
    const e1 = await ecrit(base, 'souverain', `update public.appointments set data = data || '${JSON.stringify({ fraisOfferts: M2, note: 'sans réponse' })}'::jsonb where id = 'g-x';`);
    const x = await lit(base, 'g-x');
    await base.exec(`create or replace function public.est_direction() returns boolean language sql stable security definer set search_path = public as $$
      select exists (select 1 from public.staff where user_id = auth.uid() and role in ('souverain', 'gerant')) $$;`);
    dit('une direction qui ne répond pas : l écriture passe, la marque d avant reste (personne n est la direction), aucune erreur', [null, 'sceau-m1', 'sans réponse'], [e1, sceau(x), x.note]);
  }
  await base.close();

  if (prouve) {
    const PANNES = [
      ['la garde de la cliente oublie la marque à la création', () => casse("'lienDuFoyer',\n                                 'fraisOfferts'] loop\n        new.data := new.data - cle;\n      end loop;", "'lienDuFoyer'] loop\n        new.data := new.data - cle;\n      end loop;")],
      ['la garde de la cliente oublie la marque à la modification', () => casse("'lienDuFoyer',\n                                 'fraisOfferts'] loop\n        new.data := new.data - cle;\n        if old.data ? cle then", "'lienDuFoyer'] loop\n        new.data := new.data - cle;\n        if old.data ? cle then")],
      ['la garde neuve laisse passer l équipe (is_staff au lieu de est_direction)', () => casse('if coalesce(public.est_direction(), false) then', 'if coalesce(public.is_staff(), false) then')],
      ['la garde neuve ne rend pas la marque d avant à la modification', () => casse("    v_gardee := (new.data - 'fraisOfferts') || jsonb_build_object('fraisOfferts', old.data -> 'fraisOfferts');", "    v_gardee := new.data - 'fraisOfferts';")],
      ['la garde neuve ne retire pas la marque à la création', () => casse("  else\n    v_gardee := new.data - 'fraisOfferts';\n  end if;", "  else\n    v_gardee := new.data;\n  end if;")],
      ['le déclencheur à la modification seulement', () => casse('before insert or update on public.appointments\n  for each row execute function public.garde_les_frais_offerts();', 'before update on public.appointments\n  for each row execute function public.garde_les_frais_offerts();')],
      ['pas de déclencheur neuf', () => casse('create trigger garde_les_frais_offerts_biu\n  before insert or update on public.appointments\n  for each row execute function public.garde_les_frais_offerts();', 'select 1;')],
      ['le serveur gardé comme l équipe', () => casse("  if current_user not in ('authenticated', 'anon') then\n    return new;                       -- le serveur, une fonction de la base, l'éditeur SQL\n  end if;\n", '')],
      ['une direction qui ne répond pas fait lever l écriture', () => casse("  exception when others then\n    raise warning 'garde_les_frais_offerts : la direction ne répond pas", "  exception when division_by_zero then\n    raise warning 'garde_les_frais_offerts : la direction ne répond pas")],
      ['l empreinte de 0174 oubliée (0296 ne passerait plus sur la base)', () => casse(`v_empreinte not in ('${EMPREINTE_0174}', `, "v_empreinte not in ('00000000000000000000000000000000', ")],
    ];
    let muettes = 0;
    for (const [nom, f] of PANNES) {
      const p = f();
      if (!p || !p.essai) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      /* La panne crie si l'essai ne tient plus, ou si un des cas directs change. */
      let crie = false;
      const e = await joueLEssai(p.essai, '');
      if (!/^ESSAI 0296 : TIENT \|/.test(e.message)) crie = true;
      if (!crie) {
        let b = null;
        try {
          b = await nouvelleBase(p.mig);
          const c = await lesGestes(b, 'cliente');
          /* Chaque garde seule : une faute de l'une ne se cache pas derrière l'autre. */
          await b.exec('alter table public.appointments disable trigger garde_les_frais_offerts_biu;');
          const cAncienne = await lesGestes(b, 'cliente');
          await b.exec('alter table public.appointments enable trigger garde_les_frais_offerts_biu; alter table public.appointments disable trigger garde_argent_cliente_biu;');
          const cNeuve = await lesGestes(b, 'cliente');
          await b.exec('alter table public.appointments enable trigger garde_argent_cliente_biu;');
          const m = await lesGestes(b, 'maitre');
          const s = await lesGestes(b, 'serveur');
          await b.query("insert into public.appointments (id, branch_id, data) values ('g-x', 'b1', $1::jsonb)", [rdv('g-x', { fraisOfferts: M1 })]);
          await b.exec(`create or replace function public.est_direction() returns boolean language plpgsql stable security definer set search_path = public as $$ begin raise exception 'panne'; end $$;`);
          const ex = await ecrit(b, 'souverain', `update public.appointments set data = data || '{"note":"x","fraisOfferts":{"sceau":"z"}}'::jsonb where id = 'g-x';`);
          const garde = (qui) => JSON.stringify({ pose: [null, qui], change: ['sceau-m1', qui], retire: ['sceau-m1', qui], cree: [null, qui], erreurs: [] });
          if (JSON.stringify(c) !== garde('cliente') || JSON.stringify(cAncienne) !== garde('cliente') || JSON.stringify(cNeuve) !== garde('cliente') || JSON.stringify(m) !== garde('maitre') || JSON.stringify(s) !== JSON.stringify(pour('serveur')) || ex) crie = true;
        } catch { crie = true; } finally { await b?.close(); }
      }
      console.log(`${crie ? 'CRIE  ' : 'MUETTE'} ${nom}`);
      if (!crie) muettes++;
    }
    console.log(muettes === 0 ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie à chacune.` : `\n${muettes} faute(s) sans cri.`);
    if (muettes) process.exitCode = 1;
  }
}
console.log(ko ? `\n${ko} echec(s) sur ${n}.` : `\nTout tient (${n} controles).`);
