-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0301 · LES LIENS DE RÈGLEMENT · 17 décembre 2026
--
-- À jouer AVANT 0301, d'un seul tenant (la mise en ligne l'envoie comme un
-- fichier SQL ordinaire). Tout est ANNULÉ par l'exception finale : la table,
-- ses index, sa règle, et chaque ligne d'essai ; c'est le `begin … rollback`
-- de l'essai, en un seul envoi. Aucun argent, aucun nom : des liens FICTIFS
-- (cibles `essai-0301-…`). L'équipe est jouée par l'identifiant d'un compte
-- existant (de `staff`, seul l'identifiant est lu), le temps d'une lecture.
--
--   La migration, à l'identique, rejouée deux fois (rejouable), puis :
--   1. un lien vivant d'une pièce se pose, avec son Tap & Go ;
--   2. un second lien VIVANT pour la même pièce est refusé (l'unicité) ;
--   3. le même jeton deux fois est refusé (la clé) ;
--   4. un jeton illisible (une majuscule, un « o », trop court) est refusé ;
--   5. une porte inconnue, une cible vide, un montant négatif, un Tap & Go
--      qui n'est pas un objet, un lien qui se remplace lui-même : refusés ;
--   6. le lien remplacé, un neuf vivant pour la même pièce passe ;
--   7. un jeton d'avant (`anciens`) retrouve le lien vivant, et lui seul ;
--   8. la porte « point » se pose à côté de la porte « piece », même cible ;
--   9. les droits : `anon` ne lit rien, l'équipe n'écrit rien, la clé de
--      service écrit ; une seule règle, la lecture de l'équipe ;
--  10. joués : un compte qui n'est pas de l'équipe ne voit aucune ligne, un
--      compte de l'équipe les voit, et n'écrit pas ;
--  11. l'heure suit l'écriture (le déclencheur est posé, avant modification).
-- Aucune écriture ne lève hors des refus attendus : arriver au verdict le
-- prouve. La réponse tient en une phrase : « ESSAI 0301 : TIENT » ou
-- « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

-- ── LA MIGRATION 0301, à l'identique ─────────────────────────────────────
-- ⟨0301⟩
create table if not exists public.liens_de_reglement (
  jeton        text primary key,
  porte        text not null,
  cible        text not null,
  branch_id    text,
  montant_xof  integer,
  tapgo        jsonb,
  anciens      text[] not null default '{}',
  remplace_par text,
  cree_le      timestamptz not null default now(),
  cree_par     text,
  data         jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now(),
  constraint liens_de_reglement_jeton_lisible check (jeton ~ '^[23456789abcdefghjkmnpqrstuvwxyz]{14}$'),
  constraint liens_de_reglement_porte_connue check (porte in ('piece', 'point')),
  constraint liens_de_reglement_cible_lisible check (length(cible) between 1 and 200),
  constraint liens_de_reglement_montant_positif check (montant_xof is null or montant_xof >= 0),
  constraint liens_de_reglement_tapgo_objet check (tapgo is null or jsonb_typeof(tapgo) = 'object'),
  constraint liens_de_reglement_data_objet check (jsonb_typeof(data) = 'object'),
  constraint liens_de_reglement_remplace_un_autre check (remplace_par is null or remplace_par <> jeton)
);

-- Un seul lien VIVANT par cible et par porte : deux appels en même temps
-- n'en tirent jamais deux (le second relit le premier).
create unique index if not exists liens_de_reglement_un_vivant
  on public.liens_de_reglement (porte, cible) where remplace_par is null;
-- Un jeton d'avant se retrouve (`anciens @> array[jeton]`).
create index if not exists liens_de_reglement_anciens
  on public.liens_de_reglement using gin (anciens);

drop trigger if exists liens_de_reglement_touch on public.liens_de_reglement;
create trigger liens_de_reglement_touch
  before update on public.liens_de_reglement
  for each row execute function public.touch_updated_at();

alter table public.liens_de_reglement enable row level security;
revoke all on public.liens_de_reglement from public, anon, authenticated;
grant select on public.liens_de_reglement to authenticated;
grant all on public.liens_de_reglement to service_role;

drop policy if exists liens_de_reglement_lecture on public.liens_de_reglement;
create policy liens_de_reglement_lecture on public.liens_de_reglement
  for select to authenticated using (public.is_staff());
-- ⟨/0301⟩

-- ── REJOUÉE : la même, une seconde fois, ne lève rien ────────────────────
create table if not exists public.liens_de_reglement (jeton text primary key);
create unique index if not exists liens_de_reglement_un_vivant
  on public.liens_de_reglement (porte, cible) where remplace_par is null;
create index if not exists liens_de_reglement_anciens
  on public.liens_de_reglement using gin (anciens);
drop trigger if exists liens_de_reglement_touch on public.liens_de_reglement;
create trigger liens_de_reglement_touch
  before update on public.liens_de_reglement
  for each row execute function public.touch_updated_at();
drop policy if exists liens_de_reglement_lecture on public.liens_de_reglement;
create policy liens_de_reglement_lecture on public.liens_de_reglement
  for select to authenticated using (public.is_staff());

-- ── LES CAS, puis le verdict, puis tout est annulé ───────────────────────
do $essai$
declare
  manque  text[] := array[]::text[];
  refus   text;
  vus     int;
  eq      uuid;
  j       text;
  quand   timestamptz;
begin
  -- 1. Un lien vivant d'une pièce, avec son Tap & Go.
  insert into public.liens_de_reglement (jeton, porte, cible, branch_id, montant_xof, tapgo, cree_par)
  values ('essa2345abcdef', 'piece', 'essai-0301-f1', 'essai', 12000,
          '{"resteXof":12000,"parametre":"123456-12192","totalXof":12192}'::jsonb, 'service');
  if (select tapgo ->> 'parametre' from public.liens_de_reglement where jeton = 'essa2345abcdef') is distinct from '123456-12192' then
    manque := manque || '1 : le lien vivant ne garde pas son Tap & Go'::text;
  end if;

  -- 2. Un second lien vivant pour la même pièce : refusé.
  refus := null;
  begin
    insert into public.liens_de_reglement (jeton, porte, cible) values ('essb2345abcdef', 'piece', 'essai-0301-f1');
  exception when unique_violation then refus := 'unique';
  end;
  if refus is null then manque := manque || '2 : deux liens vivants pour la même pièce'::text; end if;

  -- 3. Le même jeton deux fois : refusé.
  refus := null;
  begin
    insert into public.liens_de_reglement (jeton, porte, cible) values ('essa2345abcdef', 'piece', 'essai-0301-f9');
  exception when unique_violation then refus := 'cle';
  end;
  if refus is null then manque := manque || '3 : le même jeton entre deux fois'::text; end if;

  -- 4. Des jetons illisibles : refusés.
  foreach j in array array['Essa2345abcdef', 'esso2345abcdef', 'essa2345abcde', 'essi2345abcdef', 'essl2345abcdef'] loop
    refus := null;
    begin
      insert into public.liens_de_reglement (jeton, porte, cible) values (j, 'piece', 'essai-0301-' || j);
    exception when check_violation then refus := 'jeton';
    end;
    if refus is null then manque := manque || ('4 : le jeton illisible « ' || j || ' » entre'); end if;
  end loop;

  -- 5. Une porte inconnue, une cible vide, un montant négatif, un Tap & Go
  --    qui n'est pas un objet, un lien qui se remplace lui-même.
  refus := null;
  begin insert into public.liens_de_reglement (jeton, porte, cible) values ('essc2345abcdef', 'rdv', 'essai-0301-f2');
  exception when check_violation then refus := 'porte'; end;
  if refus is null then manque := manque || '5 : une porte inconnue entre'::text; end if;
  refus := null;
  begin insert into public.liens_de_reglement (jeton, porte, cible) values ('essc2345abcdef', 'piece', '');
  exception when check_violation then refus := 'cible'; end;
  if refus is null then manque := manque || '5 : une cible vide entre'::text; end if;
  refus := null;
  begin insert into public.liens_de_reglement (jeton, porte, cible, montant_xof) values ('essc2345abcdef', 'piece', 'essai-0301-f2', -1);
  exception when check_violation then refus := 'montant'; end;
  if refus is null then manque := manque || '5 : un montant négatif entre'::text; end if;
  refus := null;
  begin insert into public.liens_de_reglement (jeton, porte, cible, tapgo) values ('essc2345abcdef', 'piece', 'essai-0301-f2', '"123456-1"'::jsonb);
  exception when check_violation then refus := 'tapgo'; end;
  if refus is null then manque := manque || '5 : un Tap & Go qui n''est pas un objet entre'::text; end if;
  refus := null;
  begin insert into public.liens_de_reglement (jeton, porte, cible, remplace_par) values ('essc2345abcdef', 'piece', 'essai-0301-f2', 'essc2345abcdef');
  exception when check_violation then refus := 'soi'; end;
  if refus is null then manque := manque || '5 : un lien se remplace lui-même'::text; end if;

  -- 6. Le lien remplacé : un neuf, vivant, pour la même pièce, passe ; il
  --    porte l'ancien jeton dans `anciens`.
  update public.liens_de_reglement set remplace_par = 'essd2345abcdef' where jeton = 'essa2345abcdef';
  begin
    insert into public.liens_de_reglement (jeton, porte, cible, anciens) values ('essd2345abcdef', 'piece', 'essai-0301-f1', array['essa2345abcdef', 'esse2345abcdef']);
  exception when others then manque := manque || ('6 : le lien neuf, l''ancien remplacé, est refusé (' || sqlerrm || ')');
  end;

  -- 7. Un jeton d'avant retrouve le lien vivant, et lui seul.
  select count(*) into vus from public.liens_de_reglement
   where porte = 'piece' and remplace_par is null and anciens @> array['esse2345abcdef'];
  if vus is distinct from 1 then manque := manque || ('7 : un jeton d''avant retrouve ' || vus || ' lien(s) vivant(s)'); end if;

  -- 8. La porte « point » se pose à côté de la porte « piece », même cible.
  begin
    insert into public.liens_de_reglement (jeton, porte, cible) values ('essf2345abcdef', 'point', 'essai-0301-f1');
  exception when others then manque := manque || ('8 : la porte « point » est refusée à côté de « piece » (' || sqlerrm || ')');
  end;

  -- 9. Les droits, et la seule règle.
  if has_table_privilege('anon', 'public.liens_de_reglement', 'select') then manque := manque || '9 : anon lit les liens'::text; end if;
  if has_table_privilege('anon', 'public.liens_de_reglement', 'insert') then manque := manque || '9 : anon écrit les liens'::text; end if;
  if has_table_privilege('authenticated', 'public.liens_de_reglement', 'insert')
     or has_table_privilege('authenticated', 'public.liens_de_reglement', 'update')
     or has_table_privilege('authenticated', 'public.liens_de_reglement', 'delete') then
    manque := manque || '9 : l''équipe écrit les liens'::text;
  end if;
  if not has_table_privilege('authenticated', 'public.liens_de_reglement', 'select') then manque := manque || '9 : l''équipe ne lit pas les liens'::text; end if;
  if not has_table_privilege('service_role', 'public.liens_de_reglement', 'insert') then manque := manque || '9 : la clé de service n''écrit pas'::text; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.liens_de_reglement'::regclass) then manque := manque || '9 : la RLS est éteinte'::text; end if;
  select count(*) into vus from pg_policy where polrelid = 'public.liens_de_reglement'::regclass;
  if vus is distinct from 1 then manque := manque || ('9 : ' || vus || ' règle(s) au lieu d''une'); end if;
  if (select pg_get_expr(polqual, polrelid) from pg_policy where polrelid = 'public.liens_de_reglement'::regclass and polname = 'liens_de_reglement_lecture') not like '%is_staff()%'
     or (select polcmd from pg_policy where polrelid = 'public.liens_de_reglement'::regclass and polname = 'liens_de_reglement_lecture') <> 'r' then
    manque := manque || '9 : la règle n''est pas la lecture de l''équipe'::text;
  end if;

  -- 10. Joués : un compte hors de l'équipe ne voit rien ; l'équipe voit, et n'écrit pas.
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', '00000000-0000-4000-8000-000000000301')::text, true);
    perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000301', true);
    set local role authenticated;
    select count(*) into vus from public.liens_de_reglement where cible like 'essai-0301-%';
    reset role;
    if vus <> 0 then manque := manque || ('10 : un compte hors de l''équipe voit ' || vus || ' lien(s)'); end if;
  exception when others then
    reset role;
    manque := manque || ('10 : la lecture hors de l''équipe n''a pas pu se jouer (' || sqlerrm || ')');
  end;
  select user_id into eq from public.staff where user_id is not null limit 1;
  if eq is not null then
    begin
      perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', eq)::text, true);
      perform set_config('request.jwt.claim.sub', eq::text, true);
      set local role authenticated;
      select count(*) into vus from public.liens_de_reglement where cible like 'essai-0301-%';
      refus := null;
      begin
        insert into public.liens_de_reglement (jeton, porte, cible) values ('essg2345abcdef', 'piece', 'essai-0301-f3');
      exception when insufficient_privilege then refus := 'refuse';
      end;
      reset role;
      if vus < 3 then manque := manque || ('10 : l''équipe ne voit que ' || vus || ' lien(s) sur 3'); end if;
      if refus is null then manque := manque || '10 : l''équipe écrit un lien'::text; end if;
    exception when others then
      reset role;
      manque := manque || ('10 : la lecture de l''équipe n''a pas pu se jouer (' || sqlerrm || ')');
    end;
  end if;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);

  -- 11. L'heure suit l'écriture : le déclencheur, avant modification, par ligne.
  if not exists (select 1 from pg_trigger where tgrelid = 'public.liens_de_reglement'::regclass and tgname = 'liens_de_reglement_touch'
                  and not tgisinternal and (tgtype & 2) = 2 and (tgtype & 16) = 16 and (tgtype & 1) = 1) then
    manque := manque || '11 : l''heure ne suit pas l''écriture (le déclencheur manque)'::text;
  end if;
  select updated_at into quand from public.liens_de_reglement where jeton = 'essd2345abcdef';
  update public.liens_de_reglement set updated_at = '2000-01-01', data = '{"ouvertLe":"essai"}'::jsonb where jeton = 'essd2345abcdef';
  if (select updated_at from public.liens_de_reglement where jeton = 'essd2345abcdef') is distinct from now() then
    manque := manque || '11 : l''heure posée à la main reste (le déclencheur ne joue pas)'::text;
  end if;

  if array_length(manque, 1) is null then
    raise exception 'ESSAI 0301 : TIENT (tout est annulé)';
  end if;
  raise exception 'ESSAI 0301 : NE TIENT PAS : %', array_to_string(manque, ' ; ');
end $essai$;
