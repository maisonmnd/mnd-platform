-- ═══════════════════════════════════════════════════════════════════
-- 0261 — LA SAUVEGARDE HORS DE SUPABASE (26 novembre 2026)
--
-- « Sauvegarder hors de Supabase, et essayer une restauration » (audit du
-- Trône, validé par Yéman). Chaque nuit, une copie SCELLÉE de toute la
-- Maison (comptes de connexion et fichiers compris) part désormais hors de
-- Supabase, dans OneDrive : `scripts/sauvegarde-hors-supabase.mjs`, tâche
-- Windows « MND Sauvegarde ». Le cliché interne de 02:00 reste, comme repli
-- rapide ; il n'a plus besoin de quinze jours.
--
-- ① TROIS CLICHÉS AU COFFRE. Un cliché pèse ~5,5 Mo stockés (~16 Mo de
--    JSON) ; quinze en tenaient ~90 Mo sur les 500 du plan gratuit. Le geste
--    de nuit est repris de 0092 À L'IDENTIQUE (la purge des douze mois du
--    journal et des traces comprise) ; seule la garde change : aujourd'hui,
--    hier, avant-hier.
-- ② LA PURGE, TOUT DE SUITE, ET LA PLACE RENDUE. Les clichés au-delà
--    partent maintenant ; CLUSTER réécrit la table (comme un VACUUM FULL,
--    mais permis dans une transaction) : la place revient au compteur de
--    Supabase dès ce fichier passé. Le repli de ce qui part n'est pas une
--    table repli_ (elle pèserait ce qu'on veut rendre) : c'est la première
--    archive hors de Supabase, prise AVANT ce fichier avec
--    `--avec-les-cliches`.
-- ③ LA NOTE DU DERNIER PASSAGE : `sauvegardes_hors_supabase`, deux lignes
--    ('derniere', 'tentative') que le script écrit par l'API de gestion, et
--    que la direction lit (Système › Paramètres). Une date, un poids, des
--    comptes : aucune donnée personnelle. Aucune politique d'écriture.
-- ═══════════════════════════════════════════════════════════════════

-- ── ① Le geste de nuit : garde de trois clichés ─────────────────────
create or replace function public.sauvegarde_nuit_sql()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  gardes int;
  vieux int;
  vieilles int;
begin
  insert into public.sauvegardes_nuit (jour, cliche)
  values (current_date, public._photographie_maison())
  on conflict (jour) do update set cliche = excluded.cliche, prise_le = now();

  -- Trois clichés : aujourd'hui, hier, avant-hier (0261 ; quinze avant).
  delete from public.sauvegardes_nuit where jour < current_date - 2;
  select count(*) into gardes from public.sauvegardes_nuit;

  with efface as (
    delete from public.journal_gestes
    where (data ->> 'quand') < to_char(now() - interval '12 months', 'YYYY-MM-DD"T"HH24:MI:SS')
    returning 1
  )
  select count(*) into vieux from efface;

  with efface_traces as (
    delete from public.traces
    where fait_le < now() - interval '12 months'
    returning 1
  )
  select count(*) into vieilles from efface_traces;

  return 'cliché du ' || current_date || ' rangé — ' || gardes || ' au coffre'
    || case when vieux > 0 then ' · ' || vieux || ' geste(s) de plus d''un an effacé(s)' else '' end
    || case when vieilles > 0 then ' · ' || vieilles || ' trace(s) de plus d''un an effacée(s)' else '' end;
end;
$$;

revoke execute on function public.sauvegarde_nuit_sql() from public, anon, authenticated;

-- ── ② La purge, et la place rendue ──────────────────────────────────
delete from public.sauvegardes_nuit where jour < current_date - 2;
cluster public.sauvegardes_nuit using sauvegardes_nuit_pkey;

-- ── ③ La note du dernier passage hors de Supabase ───────────────────
create table if not exists public.sauvegardes_hors_supabase (
  id text primary key check (id in ('derniere', 'tentative')),
  branch_id text,                              -- toujours nul : la sauvegarde est celle de toute la Maison
  data jsonb not null default '{}'::jsonb,     -- quand, ok, octets, duree_s, tables, lignes, objets, archive
  updated_at timestamptz not null default now()
);

alter table public.sauvegardes_hors_supabase enable row level security;

drop policy if exists direction_lit on public.sauvegardes_hors_supabase;
create policy direction_lit on public.sauvegardes_hors_supabase for select to authenticated
  using (public.est_direction());

-- ── LA RELECTURE ────────────────────────────────────────────────────
-- Attendu : trois clichés au plus, une garde de trois, la note prête (RLS).
select 'sauvegarde hors de Supabase prête' as etat,
       (select count(*) from public.sauvegardes_nuit) as cliches_au_coffre,
       (select min(jour)::text || ' .. ' || max(jour)::text from public.sauvegardes_nuit) as jours,
       pg_size_pretty(pg_total_relation_size('public.sauvegardes_nuit')) as poids_du_coffre,
       position('current_date - 2' in pg_get_functiondef('public.sauvegarde_nuit_sql'::regproc)) > 0 as garde_de_trois,
       (select relrowsecurity from pg_class where oid = 'public.sauvegardes_hors_supabase'::regclass) as note_sous_rls;
