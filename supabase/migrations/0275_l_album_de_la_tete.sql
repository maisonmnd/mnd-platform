-- ═══════════════════════════════════════════════════════════════════════════
-- 0275 — L'ALBUM DE LA TÊTE, AVANT ET APRÈS (3 décembre 2026, audit du Trône B13)
--
-- « Deux photos prises en terminant la séance, rangées dans un espace de
-- fichiers. Elles ne sortent que si le droit à l'image est signé. » Validé
-- par Yéman (« construis »).
--
-- CE QUI SE POSE :
--   ① le compartiment PRIVÉ `album` (4 Mo, JPEG, PNG, WebP). Aucune adresse
--     publique : on y lit par une adresse signée de dix minutes.
--       · l'équipe connectée (`is_staff()`) voit, dépose, retire ;
--       · la cliente voit SES photos (`est_ma_tete`, foyer compris), pour le
--         jour où Ma Couronne les montrera ; elle ne dépose ni ne retire rien ;
--       · le visiteur du site (anon) ne voit QUE les photos d'une paire que
--         la direction a choisie et dont la fiche porte un droit « vitrine »
--         signé, entier, non retiré, dans son terme, AU MOMENT DE LA LECTURE
--         (`album_peut_paraitre`). Un retrait ferme la porte à l'instant ;
--         une adresse déjà donnée meurt dans les dix minutes.
--   ② la table `album_de_la_tete` (forme de la Maison) : une paire par
--     séance, `alb-<rendez-vous>`, qui ne porte que des chemins
--     (`seances/<hasard>.jpg`), le jour, la main, et le choix du site. La
--     fiche n'en porte rien. L'équipe lit et écrit ; la cliente lit les
--     siennes ; le choix du site (`data.site`) est à la DIRECTION seule : une
--     autre main qui le pose ou le change le voit revenir tel qu'il était.
--   ③ les juges, jumeaux de `src/shared/album-de-la-tete-pur.ts` :
--     `album_droit(fiche, usage, jour)` et `album_sur_le_site(paire, fiche,
--     jour)` rendent la même raison que `droitDeLaFiche` et `surLeSite` (le
--     banc `verifie-l-album-de-la-tete` rejoue les mêmes cas des deux côtés).
--   ④ `album_du_site()` : ce que le site lit EN DIRECT, au plus six paires,
--     sans aucun identifiant (deux chemins, le geste, la durée).
--
-- CE QUI NE CHANGE PAS : la photo de la fiche (`clients.data.photo`) reste où
-- elle est ; rien n'est migré. Les photos du diagnostic gardent leurs 90 jours.
-- La garde de l'album (douze mois sans accord) se tient au Trône, par l'API
-- du compartiment : la base refuse qu'on efface un fichier par SQL
-- (`storage.protect_objects_delete`).
--
-- À PASSER AVANT le Trône qui prend les photos. Rejouable. Aucun secret,
-- aucune adresse.
-- ═══════════════════════════════════════════════════════════════════════════

do $$
begin
  if to_regprocedure('public.is_staff()') is null then
    raise exception 'is_staff() est absente : passez d’abord 0003';
  end if;
  if to_regprocedure('public.est_direction()') is null then
    raise exception 'est_direction() est absente : passez d’abord 0089';
  end if;
  if to_regprocedure('public.est_ma_tete(text)') is null then
    raise exception 'est_ma_tete() est absente : passez d’abord 0028';
  end if;
  if to_regprocedure('public.a_rien_a_ecrire()') is null or to_regprocedure('public.l_heure_ne_bouge_pas()') is null then
    raise exception 'les déclencheurs de 0262 sont absents : passez d’abord 0262';
  end if;
end $$;


-- ── ① LE COMPARTIMENT PRIVÉ ─────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('album', 'album', false, 4000000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;


-- ── ② LA TABLE DES PAIRES ───────────────────────────────────────────────────
create table if not exists public.album_de_la_tete (
  id         text primary key,
  branch_id  text,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists album_de_la_tete_cliente on public.album_de_la_tete ((data->>'clientId'));
create index if not exists album_de_la_tete_avant on public.album_de_la_tete ((data->'avant'->>'chemin'));
create index if not exists album_de_la_tete_apres on public.album_de_la_tete ((data->'apres'->>'chemin'));

-- L'heure de la ligne, et les deux déclencheurs de 0262 (une table née après
-- 0262 les pose elle-même ; leurs noms encadrent tous les autres).
drop trigger if exists album_de_la_tete_touch on public.album_de_la_tete;
create trigger album_de_la_tete_touch before update on public.album_de_la_tete
  for each row execute function public.touch_updated_at();
drop trigger if exists a_rien_a_ecrire on public.album_de_la_tete;
create trigger a_rien_a_ecrire before update on public.album_de_la_tete
  for each row execute function public.a_rien_a_ecrire();
drop trigger if exists z_l_heure_ne_bouge_pas on public.album_de_la_tete;
create trigger z_l_heure_ne_bouge_pas before update on public.album_de_la_tete
  for each row execute function public.l_heure_ne_bouge_pas();

alter table public.album_de_la_tete enable row level security;
drop policy if exists album_equipe on public.album_de_la_tete;
create policy album_equipe on public.album_de_la_tete for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists album_elle_lit on public.album_de_la_tete;
create policy album_elle_lit on public.album_de_la_tete for select to authenticated
  using (public.est_ma_tete(data->>'clientId'));

-- LE CHOIX DU SITE EST À LA DIRECTION. Hors direction, `data.site` reprend la
-- valeur qu'il avait (absent à la création). Sans compte (éditeur SQL, tâche
-- de la base), rien n'est touché.
create or replace function public.album_le_site_est_a_la_direction() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.est_direction() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.data := new.data - 'site';
  elsif (new.data->'site') is distinct from (old.data->'site') then
    new.data := new.data - 'site';
    if old.data ? 'site' then
      new.data := new.data || jsonb_build_object('site', old.data->'site');
    end if;
  end if;
  return new;
end $$;
revoke all on function public.album_le_site_est_a_la_direction() from public, anon, authenticated;
drop trigger if exists album_le_site_est_a_la_direction on public.album_de_la_tete;
create trigger album_le_site_est_a_la_direction before insert or update on public.album_de_la_tete
  for each row execute function public.album_le_site_est_a_la_direction();

-- Le direct : une photo prise sur un poste paraît sur les autres.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'album_de_la_tete') then
    execute 'alter publication supabase_realtime add table public.album_de_la_tete';
  end if;
end $$;


-- ── ③ LES JUGES, JUMEAUX DE album-de-la-tete-pur.ts ─────────────────────────
-- Le jour du salon : Cotonou, UTC+1, sans heure d'été.
create or replace function public.album_jour_du_salon() returns date
language sql stable as $$ select (timezone('UTC', now()) + interval '1 hour')::date $$;

-- Un jour lu comme `lisLeJour` : AAAA-MM-JJ en tête d'une chaîne, années
-- 1900 à 2999, un 31 qui déborde comme `Date`. Sinon NULL.
create or replace function public.album_lis_le_jour(v jsonb) returns date
language plpgsql immutable as $$
declare m text[]; a int; mo int; j int;
begin
  if v is null or jsonb_typeof(v) <> 'string' then return null; end if;
  m := regexp_match(v #>> '{}', '^(\d{4})-(\d{2})-(\d{2})');
  if m is null then return null; end if;
  a := m[1]::int; mo := m[2]::int; j := m[3]::int;
  if a < 1900 or a > 2999 or mo < 1 or mo > 12 or j < 1 or j > 31 then return null; end if;
  return make_date(a, mo, 1) + (j - 1);
end $$;

-- Le chemin d'une photo : `seances/<24 à 64 signes>.jpg`, rien d'autre.
create or replace function public.album_est_un_chemin(v jsonb) returns boolean
language sql immutable as $$
  select v is not null and jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^seances/[a-z0-9]{24,64}\.jpg$'
$$;

-- Le terme du document, comme `finDuDroit` : `at` plus `mois` (24 quand il
-- manque), débordement compris ; NULL si le terme est illisible.
create or replace function public.album_fin_du_droit(a jsonb) returns date
language plpgsql immutable as $$
declare m text[]; an int; mo int; j int; n numeric;
begin
  if a is null or jsonb_typeof(a) <> 'object' or jsonb_typeof(a->'at') is distinct from 'string' then return null; end if;
  m := regexp_match(a->>'at', '^(\d{4})-(\d{2})-(\d{2})');
  if m is null then return null; end if;
  an := m[1]::int; mo := m[2]::int; j := m[3]::int;
  if an < 1900 or an > 2999 or mo < 1 or mo > 12 or j < 1 or j > 31 then return null; end if;
  if not (a ? 'mois') or jsonb_typeof(a->'mois') = 'null' then
    n := 24;
  elsif jsonb_typeof(a->'mois') = 'number' then
    n := (a->>'mois')::numeric;
    if n <> trunc(n) or n < 1 or n > 1200 then return null; end if;
  else
    return null;
  end if;
  return make_date(an + ((mo - 1 + n::int) / 12), ((mo - 1 + n::int) % 12) + 1, 1) + (j - 1);
end $$;

-- Mineure au jour dit, comme `estMineureAuJour` (et `ageAu` de droit-image).
create or replace function public.album_est_mineure(naissance jsonb, jour date) returns boolean
language plpgsql immutable as $$
declare m text[]; a int; mo int; j int; age int;
begin
  if naissance is null or jsonb_typeof(naissance) <> 'string' or jour is null then return false; end if;
  m := regexp_match(naissance #>> '{}', '^(\d{1,4})-(\d{1,2})-(\d{1,2})');
  if m is null then return false; end if;
  a := m[1]::int; mo := m[2]::int; j := m[3]::int;
  if a = 0 then return false; end if;
  age := extract(year from jour)::int - a;
  if extract(month from jour)::int < mo or (extract(month from jour)::int = mo and extract(day from jour)::int < j) then
    age := age - 1;
  end if;
  return age < 18;
end $$;

-- LE JUGE DU DROIT, comme `droitDeLaFiche` : la première raison qui manque,
-- dans le même ordre, ou « valable ».
create or replace function public.album_droit(fiche jsonb, usage text, jour date) returns text
language plpgsql immutable as $$
declare a jsonb := fiche->'accordImage'; r jsonb; retire boolean; fin date;
begin
  if a is null or jsonb_typeof(a) <> 'object' then return 'aucun-document'; end if;
  -- Un retrait se lit comme la fiche le lit (`!a.retireLe`) : toute valeur
  -- « vraie » au sens de JavaScript. Calculé à part : un CASE dans la
  -- condition d'un IF couperait la lecture à son premier THEN.
  r := a->'retireLe';
  retire := r is not null and (case jsonb_typeof(r)
       when 'string' then (r #>> '{}') <> ''
       when 'number' then (r #>> '{}')::numeric <> 0
       when 'boolean' then (r #>> '{}')::boolean
       when 'null' then false
       else true end);
  if retire then return 'retire'; end if;
  if jsonb_typeof(a->'usages') is distinct from 'array' or not ((a->'usages') ? usage) then return 'usage-absent'; end if;
  if jsonb_typeof(a->'signature') is distinct from 'string' or length(a->>'signature') < 64 then return 'sans-signature'; end if;
  if jsonb_typeof(a->'signePar') is distinct from 'string' or (a->>'signePar') !~ '[[:alnum:]]' then return 'sans-nom'; end if;
  if public.album_est_mineure(fiche->'birthday', jour)
     and (jsonb_typeof(a->'pourEnfant') is distinct from 'string' or (a->>'pourEnfant') !~ '[[:alnum:]]') then
    return 'mineure-sans-parent';
  end if;
  if public.album_lis_le_jour(a->'at') is null then return 'sans-date'; end if;
  fin := public.album_fin_du_droit(a);
  if fin is null then return 'terme-illisible'; end if;
  if fin < jour then return 'expire'; end if;
  return 'valable';
end $$;

-- SUR LE SITE ? comme `surLeSite` : les deux photos, le droit « vitrine », le
-- choix de la direction sur CES deux photos, fait sous cette signature.
create or replace function public.album_sur_le_site(p jsonb, fiche jsonb, jour date) returns text
language plpgsql immutable as $$
declare d text; s jsonb := p->'site';
begin
  if not (public.album_est_un_chemin(p->'avant'->'chemin') and public.album_est_un_chemin(p->'apres'->'chemin')) then
    return 'paire-incomplete';
  end if;
  d := public.album_droit(fiche, 'vitrine', jour);
  if d <> 'valable' then return d; end if;
  if s is null or jsonb_typeof(s) <> 'object' or public.album_lis_le_jour(s->'le') is null then return 'pas-choisie'; end if;
  if (s->'avant') is distinct from (p->'avant'->'chemin') or (s->'apres') is distinct from (p->'apres'->'chemin') then
    return 'photo-changee';
  end if;
  if left(s->>'le', 10) collate "C" < left(fiche->'accordImage'->>'at', 10) collate "C" then
    return 'choix-avant-la-signature';
  end if;
  return 'oui';
end $$;

revoke all on function public.album_jour_du_salon() from public, anon, authenticated;
revoke all on function public.album_lis_le_jour(jsonb) from public, anon, authenticated;
revoke all on function public.album_est_un_chemin(jsonb) from public, anon, authenticated;
revoke all on function public.album_fin_du_droit(jsonb) from public, anon, authenticated;
revoke all on function public.album_est_mineure(jsonb, date) from public, anon, authenticated;
revoke all on function public.album_droit(jsonb, text, date) from public, anon, authenticated;
revoke all on function public.album_sur_le_site(jsonb, jsonb, date) from public, anon, authenticated;

-- LA PORTE DU VISITEUR : ce chemin appartient-il, à cet instant, à une paire
-- qui peut paraître sur le site ? Lue par la règle du compartiment.
create or replace function public.album_peut_paraitre(p_chemin text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_chemin, '') ~ '^seances/[a-z0-9]{24,64}\.jpg$'
     and exists (
       select 1
         from public.album_de_la_tete a
         join public.clients c on c.id = a.data->>'clientId'
        where (a.data->'avant'->>'chemin' = p_chemin or a.data->'apres'->>'chemin' = p_chemin)
          and public.album_sur_le_site(a.data, c.data, public.album_jour_du_salon()) = 'oui')
$$;
revoke all on function public.album_peut_paraitre(text) from public;
grant execute on function public.album_peut_paraitre(text) to anon, authenticated;

-- LA PORTE DE LA CLIENTE : ce chemin est-il celui d'une de ses paires ?
create or replace function public.album_est_a_moi(p_chemin text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.album_de_la_tete a
     where (a.data->'avant'->>'chemin' = p_chemin or a.data->'apres'->>'chemin' = p_chemin)
       and public.est_ma_tete(a.data->>'clientId'))
$$;
revoke all on function public.album_est_a_moi(text) from public, anon;
grant execute on function public.album_est_a_moi(text) to authenticated;


-- ── ④ CE QUE LE SITE LIT EN DIRECT ──────────────────────────────────────────
-- Au plus six paires, les plus récemment choisies ; deux chemins, le geste,
-- la durée. Ni fiche, ni rendez-vous, ni prénom, ni la main qui a choisi.
create or replace function public.album_du_site() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('avant', x.avant, 'apres', x.apres, 'geste', x.geste, 'detail', x.detail) order by x.le desc), '[]'::jsonb)
    from (
      select a.data->'avant'->>'chemin' as avant,
             a.data->'apres'->>'chemin' as apres,
             left(coalesce(a.data->'site'->>'geste', ''), 120) as geste,
             left(coalesce(a.data->'site'->>'detail', ''), 120) as detail,
             a.data->'site'->>'le' as le
        from public.album_de_la_tete a
        join public.clients c on c.id = a.data->>'clientId'
       where public.album_sur_le_site(a.data, c.data, public.album_jour_du_salon()) = 'oui'
       order by a.data->'site'->>'le' desc
       limit 6
    ) x
$$;
revoke all on function public.album_du_site() from public;
grant execute on function public.album_du_site() to anon, authenticated;


-- ── ⑤ LES RÈGLES DU COMPARTIMENT ────────────────────────────────────────────
drop policy if exists album_equipe_voit on storage.objects;
create policy album_equipe_voit on storage.objects for select to authenticated
  using (bucket_id = 'album' and public.is_staff());
drop policy if exists album_elle_voit on storage.objects;
create policy album_elle_voit on storage.objects for select to authenticated
  using (bucket_id = 'album' and public.album_est_a_moi(name));
drop policy if exists album_le_site_voit on storage.objects;
create policy album_le_site_voit on storage.objects for select to anon, authenticated
  using (bucket_id = 'album' and public.album_peut_paraitre(name));
drop policy if exists album_equipe_depose on storage.objects;
create policy album_equipe_depose on storage.objects for insert to authenticated
  with check (bucket_id = 'album' and public.is_staff() and name ~ '^seances/[a-z0-9]{24,64}\.jpg$');
drop policy if exists album_equipe_retire on storage.objects;
create policy album_equipe_retire on storage.objects for delete to authenticated
  using (bucket_id = 'album' and public.is_staff());


-- ── ⑥ LE BANC INTÉRIEUR : LES JUGES, SANS TOUCHER UNE LIGNE ─────────────────
do $banc$
declare
  sig text := repeat('s', 64);
  bon jsonb := jsonb_build_object('accordImage', jsonb_build_object('at', '2026-09-06', 'usages', '["vitrine","reseaux"]'::jsonb,
                 'signePar', 'Signataire', 'signature', sig, 'version', 'v2', 'mois', 60));
  paire jsonb := jsonb_build_object('avant', jsonb_build_object('chemin', 'seances/' || repeat('a', 32) || '.jpg'),
                   'apres', jsonb_build_object('chemin', 'seances/' || repeat('b', 32) || '.jpg'),
                   'site', jsonb_build_object('le', '2026-12-03T10:00:00Z', 'avant', 'seances/' || repeat('a', 32) || '.jpg',
                                              'apres', 'seances/' || repeat('b', 32) || '.jpg', 'geste', 'g', 'detail', 'd'));
begin
  if public.album_droit(bon, 'vitrine', '2026-12-03') <> 'valable'
     or public.album_droit(bon, 'couronne', '2026-12-03') <> 'usage-absent'
     or public.album_droit(bon, 'vitrine', '2031-09-07') <> 'expire'
     or public.album_droit(jsonb_set(bon, '{accordImage,retireLe}', '"2026-12-01"'), 'vitrine', '2026-12-03') <> 'retire'
     or public.album_droit('{}'::jsonb, 'vitrine', '2026-12-03') <> 'aucun-document'
     or public.album_droit(bon || '{"birthday":"2012-01-01"}'::jsonb, 'vitrine', '2026-12-03') <> 'mineure-sans-parent' then
    raise exception 'BANC 0275 : le juge du droit ne dit pas ce que dit le Trône';
  end if;
  if public.album_sur_le_site(paire, bon, '2026-12-03') <> 'oui'
     or public.album_sur_le_site(paire - 'site', bon, '2026-12-03') <> 'pas-choisie'
     or public.album_sur_le_site(paire - 'apres', bon, '2026-12-03') <> 'paire-incomplete'
     or public.album_sur_le_site(jsonb_set(paire, '{apres,chemin}', to_jsonb('seances/' || repeat('c', 32) || '.jpg')), bon, '2026-12-03') <> 'photo-changee'
     or public.album_sur_le_site(paire, jsonb_set(bon, '{accordImage,at}', '"2026-12-04"'), '2026-12-05') <> 'choix-avant-la-signature' then
    raise exception 'BANC 0275 : le juge du site ne dit pas ce que dit le Trône';
  end if;
  if (select public from storage.buckets where id = 'album') is distinct from false then
    raise exception 'BANC 0275 : le compartiment album est ouvert au public';
  end if;
  if has_function_privilege('anon', 'public.album_droit(jsonb, text, date)', 'execute')
     or not has_function_privilege('anon', 'public.album_du_site()', 'execute')
     or not has_function_privilege('anon', 'public.album_peut_paraitre(text)', 'execute')
     or has_function_privilege('anon', 'public.album_est_a_moi(text)', 'execute') then
    raise exception 'BANC 0275 : les droits des fonctions ne sont pas ceux attendus';
  end if;
end $banc$;


-- ── 7. CONTRÔLE ─────────────────────────────────────────────────────────────
-- Attendu : une ligne. `ouvert_au_public` faux, `taille_max` 4000000,
-- `regles_du_compartiment` 5, `table_protegee` vrai, `regles_de_la_table` 2,
-- `declencheurs` 4, `direct` vrai (faux seulement sans publication temps réel),
-- `paires_au_site` [] (rien n'est choisi le jour du passage).
select
  (select public from storage.buckets where id = 'album')                                         as ouvert_au_public,
  (select file_size_limit from storage.buckets where id = 'album')                                as taille_max,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and policyname like 'album\_%')                                                             as regles_du_compartiment,
  (select c.relrowsecurity from pg_class c where c.oid = 'public.album_de_la_tete'::regclass)     as table_protegee,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'album_de_la_tete') as regles_de_la_table,
  (select count(*) from pg_trigger where tgrelid = 'public.album_de_la_tete'::regclass and not tgisinternal) as declencheurs,
  exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
           and schemaname = 'public' and tablename = 'album_de_la_tete')                          as direct,
  public.album_du_site()                                                                          as paires_au_site;
