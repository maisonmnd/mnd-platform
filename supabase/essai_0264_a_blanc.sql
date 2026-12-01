-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0264 · L'EFFACEMENT RÉSERVÉ À LA DIRECTION · 1er décembre 2026
--
-- À jouer APRÈS 0264, d'un seul tenant. Tout est ANNULÉ par l'exception
-- finale : aucune ligne ne part, aucune trace ne reste, rien ne se dit en
-- direct (une transaction annulée ne s'annonce pas). Aucun nom, aucun
-- numéro : les comptes se désignent par leur rôle.
--
--   1. sous le compte d'un MAÎTRE, une ligne ancienne de chaque table gardée
--      (une pièce où de l'argent est entré, une dépense qui n'attend plus) :
--      ZÉRO ligne effacée, sans erreur ;
--   2. sous le même compte, la lecture rend toujours ces lignes ;
--   3. sous le compte d'une SOUVERAINE, les mêmes lignes : effacées.
-- La réponse tient en une phrase : « TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  gardees text[] := array[
    'clients', 'families', 'appointments', 'invoices', 'payments', 'tips',
    'credit_movements', 'cartes_cadeaux', 'subscribers', 'entrees_hors_activite',
    'expenses', 'emprunts', 'avances_remboursements', 'cashboxes',
    'coffre_movements', 'transferts_caisse'];
  maitre uuid;
  souveraine uuid;
  t text;
  cible text;
  cibles jsonb := '{}'::jsonb;
  n integer;
  vues integer;
  manque text[] := array[]::text[];
  dit text := '';
begin
  if (select count(*) from pg_policies where schemaname = 'public' and policyname = 'effacement_par_la_direction') <> 16 then
    raise exception 'ESSAI 0264 : NE TIENT PAS, les seize règles ne sont pas posées (passez 0264 d''abord)';
  end if;
  select user_id into maitre from public.staff where role = 'maitre' order by user_id limit 1;
  select user_id into souveraine from public.staff where role = 'souverain' order by user_id limit 1;
  if maitre is null or souveraine is null then
    raise exception 'ESSAI 0264 : NE TIENT PAS, il faut un compte maître et un compte souverain';
  end if;

  -- Les cibles, choisies par la base elle-même : la plus ancienne ligne de chaque table,
  -- qu'aucune des trois portes ne laisse au maître.
  foreach t in array gardees loop
    execute format(
      'select id::text from public.%I where %s order by updated_at limit 1', t,
      case t
        when 'invoices' then 'public.piece_a_de_l_argent(data)'
        when 'expenses' then 'coalesce(data -> ''validation'' ->> ''etat'', '''') <> ''attente'''
        when 'appointments' then 'updated_at < now() - interval ''1 day'''
        when 'clients' then 'updated_at < now() - interval ''1 day'''
        else 'true'
      end) into cible;
    if cible is not null then cibles := cibles || jsonb_build_object(t, cible); end if;
  end loop;

  -- 1 et 2. Le maître.
  perform set_config('request.jwt.claims', json_build_object('sub', maitre, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', maitre::text, true);
  execute 'set local role authenticated';
  for t, cible in select key, value #>> '{}' from jsonb_each(cibles) loop
    execute format('with x as (delete from public.%I where id = %L returning 1) select count(*) from x', t, cible) into n;
    execute format('select count(*) from public.%I where id = %L', t, cible) into vues;
    if n <> 0 then manque := manque || format('1 : le maître a effacé une ligne de %s', t); end if;
    if vues <> 1 then manque := manque || format('2 : le maître ne lit plus %s', t); end if;
  end loop;
  execute 'reset role';

  -- 3. La souveraine.
  perform set_config('request.jwt.claims', json_build_object('sub', souveraine, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', souveraine::text, true);
  execute 'set local role authenticated';
  for t, cible in select key, value #>> '{}' from jsonb_each(cibles) loop
    execute format('with x as (delete from public.%I where id = %L returning 1) select count(*) from x', t, cible) into n;
    if n <> 1 then manque := manque || format('3 : la souveraine n a pas effacé %s', t); end if;
  end loop;
  execute 'reset role';
  dit := format('%s tables essayées sur 16', (select count(*) from jsonb_object_keys(cibles)));

  raise exception 'ESSAI 0264 : % (%). Tout est annule.',
    case when cardinality(manque) = 0 then 'TIENT' else 'NE TIENT PAS : ' || array_to_string(manque, ' ; ') end, dit;
end $$;
