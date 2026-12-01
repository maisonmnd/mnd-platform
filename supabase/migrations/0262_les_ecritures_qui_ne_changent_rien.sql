-- ══════════════════════════════════════════════════════════════════
-- 0262 · LES ÉCRITURES QUI NE CHANGENT RIEN · 26 novembre 2026 (numérotée le 29)
--
-- L'audit du Trône (A3, « arrêter les écritures qui ne changent rien »),
-- validé par Yéman : les 317 fiches clientes avaient reçu 203 487 mises à
-- jour ; les 2, 7 et 19 novembre, toute la table des rendez-vous est
-- repartie d'un coup (1 301 lignes, deux fois le 19) ; les dépenses et le
-- stock les 19 et 20. Chaque écriture identique rafraîchissait l'heure de la
-- ligne (`updated_at`, déclencheur `touch_updated_at` de 0001), et c'est sur
-- cette heure que se jouent les arbitrages : un vrai geste d'un autre poste
-- pouvait les perdre contre une écriture qui ne disait rien. C'est un
-- arbitrage de cette sorte qui a remis « confirmé » un rendez-vous annulé,
-- le 18 novembre.
--
-- Le poste n'envoie plus une ligne identique (shared/sync.ts, même jour).
-- Ici, LA BASE, pour les postes pas encore rechargés et pour tout écrivain :
--
--   1. ELLE NE RÉÉCRIT PAS UNE LIGNE IDENTIQUE QUE PERSONNE NE RELIT.
--      `a_rien_a_ecrire` (premier déclencheur BEFORE UPDATE de chaque table)
--      rend NULL, donc ne touche à rien (ni la ligne, ni son heure, ni le
--      direct, ni la trace), quand les TROIS sont vrais :
--        · la ligne envoyée est exactement celle qui est rangée, heure
--          comprise (`to_jsonb(new) = to_jsonb(old)`) ;
--        · c'est un « insérer ou remplacer » de l'API (`Prefer:
--          resolution=merge-duplicates`) qui NE relit PAS sa réponse (ni
--          `return=representation`, ni `return=headers-only`, ni `count=`) :
--          c'est la synchronisation (`upsert` sans `select`). L'écrivain ne
--          peut pas distinguer une ligne sautée d'une ligne réécrite à
--          l'identique ;
--        · le déclencheur est appelé par la requête elle-même
--          (`pg_trigger_depth() = 1`), jamais par une écriture faite à
--          l'intérieur d'un autre déclencheur (`range_les_fils` réécrit
--          `messages_wa` exprès, `set data = data`).
--      Tout autre écrivain (une mise à jour sous condition qui lit ce
--      qu'elle a écrit, une fonction SQL qui teste `found`, le SQL de nuit)
--      voit sa ligne écrite, comme avant.
--
--   2. L'HEURE NE BOUGE QUE SI QUELQUE CHOSE CHANGE.
--      `z_l_heure_ne_bouge_pas` (dernier déclencheur BEFORE UPDATE, après
--      `<table>_touch` et toutes les gardes) remet l'heure d'avant quand la
--      ligne finale ne diffère de la rangée que par son heure. La ligne
--      s'écrit et se renvoie (le direct part, une garde qui a remis un champ
--      le dit au poste), mais `updated_at` reste l'heure du dernier vrai
--      changement. Posé seulement là où `touch_updated_at` règne : sur une
--      table sans lui, l'heure est celle que l'écrivain pose exprès, et l'on
--      n'y touche pas.
--
--   3. LE GUET, CHAQUE HEURE. Une table qui reçoit plus de 500 mises à jour
--      (réelles) en une heure se dit à la direction (push-notify, mode
--      `direction`, comme « la paie attend votre oui »), une fois par table
--      et par six heures ; le seuil et le silence se règlent dans la ligne
--      `reglage` de `guet_des_ecritures`. La source : les compteurs de
--      Postgres (`pg_stat_user_tables.n_tup_upd`), relevés une fois l'heure
--      dans UNE ligne. Le guet n'écrit rien d'autre qu'une alerte, rare, et
--      efface les siennes au bout de 90 jours.
--
-- L'ORDRE DES DÉCLENCHEURS. Postgres appelle ceux d'un même moment dans
-- l'ordre de leurs NOMS (octet par octet). `a_rien_a_ecrire` passe avant
-- tous les noms de la Maison (« a_ » : le souligné vient avant toute
-- lettre), `z_l_heure_ne_bouge_pas` après tous. Le saut regarde donc la
-- ligne telle qu'elle ARRIVE (une ligne identique n'a rien à garder), et
-- l'heure se juge sur la ligne telle qu'elle PART (après les gardes).
--
-- LES TABLES : toutes celles de la forme de la Maison (`id`, `branch_id`,
-- `data`, `updated_at`), plus `documents` (`key`) ; jamais les copies de
-- réparation (`repli_*`, `menage_*`). Lues dans le catalogue au moment de
-- passer, jamais d'une liste écrite d'avance : 101 tables le 29 novembre
-- (dont les sept de la Centrale, 0260), 72 sous `touch_updated_at` ; 102 et
-- 73 quand `liste_d_attente` (0252) est passée avant. Une table née APRÈS
-- ce passage pose ses deux déclencheurs dans sa propre migration (les deux
-- `create trigger` du § 3, mêmes noms, mêmes fonctions).
-- LA RÈGLE DE NOMMAGE, POUR TOUTE MIGRATION À VENIR : aucun déclencheur
-- BEFORE UPDATE ne doit se nommer avant `a_rien_a_ecrire` (rien qui
-- commence par un chiffre, une majuscule, « _ », ni par « a_ » suivi de
-- moins que « rien »), ni après `z_l_heure_ne_bouge_pas` dans l'ordre des
-- octets (en pratique : aucun nom en « z »). `z_` doit rester le DERNIER :
-- sinon une garde rangée après lui changerait la ligne sans que l'heure
-- ne bouge. Le contrôle du § 6 refuse la migration si l'ordre est rompu,
-- et le banc `verifie-les-ecritures-inutiles` relit tous les noms du dépôt.
--
-- Rejouable : `create or replace`, `drop trigger if exists`, `if not
-- exists`, le réveil retiré avant d'être reposé. Le banc intérieur (§ 5)
-- s'exécute sur une table temporaire et lève une erreur, donc annule tout,
-- si une promesse ne tient pas.
-- TOUT TIENT DANS UNE TRANSACTION, une centaine de tables : on n'attend pas
-- plus de cinq secondes un verrou (`lock_timeout`). Un poste qui écrit au
-- même instant fait échouer la migration proprement, rien n'est posé, on la
-- repasse ; jamais les postes ne restent suspendus derrière elle.
-- `est_direction()` vient de 0089, `appelle_fonction_edge` de 0069.
-- ══════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';

-- ── 1. LE SAUT : UNE LIGNE IDENTIQUE QUE PERSONNE NE RELIT ────────
create or replace function public.a_rien_a_ecrire() returns trigger
language plpgsql set search_path = public as $$
declare
  v_entetes text;
  v_prefer  text;
begin
  if tg_op <> 'UPDATE' or pg_trigger_depth() <> 1 then
    return new;
  end if;
  -- Sans en-têtes (le SQL, le cron, une fonction de la base) : on écrit, sans
  -- ouvrir le bloc d'exception ci-dessous (une sous-transaction par ligne).
  v_entetes := current_setting('request.headers', true);
  if v_entetes is null or v_entetes = '' then
    return new;
  end if;
  begin
    v_prefer := lower(coalesce(v_entetes::jsonb ->> 'prefer', ''));
  exception when others then
    return new;                                    -- en-têtes illisibles : on écrit, comme avant
  end;
  if v_prefer not like '%resolution=merge-duplicates%'
     or v_prefer like '%return=representation%'
     or v_prefer like '%return=headers-only%'
     or v_prefer like '%count=%' then
    return new;                                    -- un écrivain qui relit sa réponse : on écrit
  end if;
  if to_jsonb(new) = to_jsonb(old) then
    return null;                                   -- rien à écrire : la ligne reste telle quelle
  end if;
  return new;
end $$;

-- ── 2. L'HEURE NE BOUGE QUE SI QUELQUE CHOSE CHANGE ───────────────
create or replace function public.l_heure_ne_bouge_pas() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then
    new.updated_at := old.updated_at;
  end if;
  return new;
end $$;

-- ── 3. LES DEUX GARDES, SUR CHAQUE TABLE DE LA FORME DE LA MAISON ─
do $$
declare
  t record;
begin
  for t in
    select c.oid, c.relname
      from pg_class c
      join pg_namespace s on s.oid = c.relnamespace
     where s.nspname = 'public' and c.relkind = 'r'
       and c.relname not like 'repli%' and c.relname not like 'menage%'
       and c.relname <> 'guet_des_ecritures'
       and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'data' and not a.attisdropped)
       and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'updated_at' and not a.attisdropped)
       and (c.relname = 'documents'
            or (exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'id' and not a.attisdropped)
                and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'branch_id' and not a.attisdropped)))
     order by c.relname
  loop
    execute format('drop trigger if exists a_rien_a_ecrire on public.%I', t.relname);
    execute format('create trigger a_rien_a_ecrire before update on public.%I '
                || 'for each row execute function public.a_rien_a_ecrire()', t.relname);
    execute format('drop trigger if exists z_l_heure_ne_bouge_pas on public.%I', t.relname);
    if exists (select 1 from pg_trigger tg join pg_proc p on p.oid = tg.tgfoid
                where tg.tgrelid = t.oid and not tg.tgisinternal and p.proname = 'touch_updated_at') then
      execute format('create trigger z_l_heure_ne_bouge_pas before update on public.%I '
                  || 'for each row execute function public.l_heure_ne_bouge_pas()', t.relname);
    end if;
  end loop;
end $$;

-- ── 4. LE GUET DES ÉCRITURES ──────────────────────────────────────
-- Trois sortes de lignes : `reglage` (le seuil et le silence), `releve` (les
-- compteurs de la dernière heure, une seule ligne), `alerte-<table>-<heure>`
-- (une par alerte, gardée 90 jours). La direction lit ; seul le guet écrit.
create table if not exists public.guet_des_ecritures (
  id         text primary key,
  branch_id  text,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.guet_des_ecritures enable row level security;
drop policy if exists guet_des_ecritures_lecture on public.guet_des_ecritures;
create policy guet_des_ecritures_lecture on public.guet_des_ecritures for select to authenticated
  using (public.est_direction());
revoke insert, update, delete, truncate on public.guet_des_ecritures from anon, authenticated;

insert into public.guet_des_ecritures (id, data)
values ('reglage', jsonb_build_object('seuilParHeure', 500, 'silenceHeures', 6))
on conflict (id) do nothing;

-- LE JUGE, PUR : entre deux relevés de compteurs, les tables qui dépassent
-- le seuil par heure. Un compteur qui recule (statistiques remises à zéro,
-- base redémarrée) ne se juge pas ; une table neuve non plus. Sur moins
-- d'une heure, on ne gonfle rien : le compte se divise par une heure au moins.
create or replace function public.ecritures_qui_s_emballent(avant jsonb, apres jsonb, heures numeric, seuil integer)
returns table (nom text, mises bigint, par_heure numeric)
language sql immutable set search_path = public as $$
  select x.nom, x.mises, round(x.mises / greatest(coalesce(heures, 1), 1), 0)
    from (
      select a.key as nom, (a.value #>> '{}')::bigint - ((avant -> a.key) #>> '{}')::bigint as mises
        from jsonb_each(coalesce(apres, '{}'::jsonb)) a
       where jsonb_typeof(a.value) = 'number'
         and jsonb_typeof(avant -> a.key) = 'number'
    ) x
   where x.mises >= 0
     and x.mises / greatest(coalesce(heures, 1), 1) >= greatest(coalesce(seuil, 500), 1)
   order by x.mises desc, x.nom;
$$;

create or replace function public.guette_les_ecritures() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reglage    jsonb;
  v_seuil      integer := 500;
  v_silence    integer := 6;
  v_releve     jsonb;
  v_releve_le  timestamptz;
  v_compteurs  jsonb;
  v_heures     numeric;
  v_maintenant timestamptz := now();
  v_alertes    jsonb := '[]'::jsonb;
  v_issue      text;
  v_nom        text;
  r            record;
begin
  select data into v_reglage from public.guet_des_ecritures where id = 'reglage';
  if coalesce(v_reglage ->> 'seuilParHeure', '') ~ '^\d{1,7}$' then
    v_seuil := greatest(50, (v_reglage ->> 'seuilParHeure')::integer);
  end if;
  if coalesce(v_reglage ->> 'silenceHeures', '') ~ '^\d{1,3}$' then
    v_silence := least(168, greatest(1, (v_reglage ->> 'silenceHeures')::integer));
  end if;

  select coalesce(jsonb_object_agg(s.relname, s.n_tup_upd), '{}'::jsonb) into v_compteurs
    from pg_stat_user_tables s
   where s.schemaname = 'public' and s.relname <> 'guet_des_ecritures';

  select data, updated_at into v_releve, v_releve_le from public.guet_des_ecritures where id = 'releve';

  insert into public.guet_des_ecritures (id, data, updated_at)
  values ('releve', jsonb_build_object('compteurs', v_compteurs), v_maintenant)
  on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at;

  if v_releve is null then
    return jsonb_build_object('premier', true);
  end if;
  v_heures := extract(epoch from (v_maintenant - v_releve_le)) / 3600.0;

  for r in select * from public.ecritures_qui_s_emballent(v_releve -> 'compteurs', v_compteurs, v_heures, v_seuil) loop
    if exists (select 1 from public.guet_des_ecritures g
                where g.id like 'alerte-%' and g.data ->> 'table' = r.nom and g.data ->> 'issue' = 'parti'
                  and g.updated_at > v_maintenant - make_interval(hours => v_silence)) then
      v_issue := 'deja-dit';
    else
      v_issue := 'parti';
      v_nom := case r.nom
        when 'clients' then 'des fiches clientes'
        when 'appointments' then 'des rendez-vous'
        when 'invoices' then 'des factures'
        when 'expenses' then 'des dépenses'
        when 'documents' then 'des réglages'
        when 'stock_mouvements' then 'du stock'
        when 'stock_produits' then 'du stock'
        when 'envois' then 'des envois'
        when 'messages_wa' then 'des messages WhatsApp'
        else 'de la table ' || r.nom
      end;
      begin
        perform public.appelle_fonction_edge('push-notify', jsonb_build_object(
          'mode', 'direction',
          'title', 'Des écritures en rafale',
          'body', r.mises::text || ' mises à jour ' || v_nom || ' en '
                  || case when v_heures < 1.5 then 'une heure' else round(v_heures)::text || ' heures' end
                  || ' (le seuil est de ' || v_seuil::text || ' par heure). Un poste réécrit peut-être la même chose en boucle : '
                  || 'le Journal dit quel compte et quel appareil.',
          'url', '/trone/#/journal'
        ));
      exception when others then
        v_issue := 'refuse : ' || left(sqlerrm, 120);
      end;
    end if;
    insert into public.guet_des_ecritures (id, data, updated_at)
    values ('alerte-' || r.nom || '-' || to_char(v_maintenant at time zone 'UTC', 'YYYYMMDDHH24MISS') || '-' || substr(md5(random()::text), 1, 4),
            jsonb_build_object('table', r.nom, 'mises', r.mises, 'parHeure', r.par_heure,
                               'heures', round(v_heures, 2), 'seuil', v_seuil, 'issue', v_issue),
            v_maintenant)
    on conflict (id) do nothing;
    v_alertes := v_alertes || jsonb_build_object('table', r.nom, 'mises', r.mises, 'issue', v_issue);
  end loop;

  delete from public.guet_des_ecritures where id like 'alerte-%' and updated_at < v_maintenant - interval '90 days';
  return jsonb_build_object('heures', round(v_heures, 2), 'seuil', v_seuil, 'alertes', v_alertes);
end $$;

revoke execute on function public.guette_les_ecritures() from public, anon, authenticated;

-- Le réveil : chaque heure, à la septième minute (les autres réveils de la
-- Maison tombent à l'heure pile).
select cron.unschedule(jobid) from cron.job where jobname = 'guet-des-ecritures';
select cron.schedule('guet-des-ecritures', '7 * * * *', $$select public.guette_les_ecritures();$$);

-- ── 5. LE BANC, SUR UNE TABLE TEMPORAIRE ──────────────────────────
-- Les promesses écrites à la main, éprouvées sur les vraies fonctions avec
-- des déclencheurs rangés comme ceux de la Maison (`<table>_touch`, une
-- garde qui remet un champ). Une promesse qui ne tient pas lève une erreur :
-- toute la migration s'annule. La table disparaît à la fin.
do $banc$
declare
  v_ctid    tid;
  v_heure   timestamptz;
  v_data    jsonb;
  v_lignes  integer;
  v_ancienne constant timestamptz := '2000-01-01T00:00:00Z';
begin
  create temp table banc_0262 (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create trigger a_rien_a_ecrire before update on banc_0262 for each row execute function public.a_rien_a_ecrire();
  create trigger banc_0262_touch before update on banc_0262 for each row execute function public.touch_updated_at();
  create trigger z_l_heure_ne_bouge_pas before update on banc_0262 for each row execute function public.l_heure_ne_bouge_pas();
  create or replace function pg_temp.banc_0262_garde() returns trigger language plpgsql as $f$
  begin
    -- Comme `garde_argent_cliente` : le champ protégé retombe sur sa valeur d'avant.
    if old.data ? 'protege' then
      new.data := jsonb_set(new.data, '{protege}', old.data -> 'protege');
    end if;
    return new;
  end $f$;
  create trigger garde_banc before update on banc_0262 for each row execute function pg_temp.banc_0262_garde();

  insert into banc_0262 values ('x', 'b', '{"nom":"Shadé","rang":1}', v_ancienne);

  -- ① La synchronisation renvoie la même ligne, champs dans un autre ordre : sautée.
  perform set_config('request.headers', '{"prefer":"resolution=merge-duplicates"}', true);
  select ctid into v_ctid from banc_0262 where id = 'x';
  insert into banc_0262 (id, branch_id, data) values ('x', 'b', '{"rang":1,"nom":"Shadé"}')
    on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;
  if (select ctid from banc_0262 where id = 'x') is distinct from v_ctid
     or (select updated_at from banc_0262 where id = 'x') <> v_ancienne then
    raise exception 'BANC 0262 : une ligne identique envoyée par la synchronisation a été réécrite';
  end if;

  -- ② Le même envoi, mais l'écrivain relit sa réponse : la ligne s'écrit et revient, l'heure ne bouge pas.
  perform set_config('request.headers', '{"prefer":"resolution=merge-duplicates,return=representation"}', true);
  insert into banc_0262 (id, branch_id, data) values ('x', 'b', '{"nom":"Shadé","rang":1}')
    on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;
  get diagnostics v_lignes = row_count;
  if v_lignes <> 1 or (select ctid from banc_0262 where id = 'x') = v_ctid
     or (select updated_at from banc_0262 where id = 'x') <> v_ancienne then
    raise exception 'BANC 0262 : un écrivain qui relit n''a pas retrouvé sa ligne, ou l''heure a bougé (lignes %)', v_lignes;
  end if;

  -- ③ Une mise à jour sous condition (sans « insérer ou remplacer ») : écrite, comptée, l'heure ne bouge pas.
  perform set_config('request.headers', '{"prefer":"return=representation"}', true);
  update banc_0262 set data = '{"nom":"Shadé","rang":1}' where id = 'x' and updated_at = v_ancienne;
  get diagnostics v_lignes = row_count;
  if v_lignes <> 1 or (select updated_at from banc_0262 where id = 'x') <> v_ancienne then
    raise exception 'BANC 0262 : une mise à jour sous condition identique a perdu sa ligne ou bougé l''heure';
  end if;

  -- ④ Le SQL sans en-têtes : écrit, l'heure ne bouge pas.
  perform set_config('request.headers', '', true);
  update banc_0262 set data = data where id = 'x';
  get diagnostics v_lignes = row_count;
  if v_lignes <> 1 or (select updated_at from banc_0262 where id = 'x') <> v_ancienne then
    raise exception 'BANC 0262 : le SQL identique a perdu sa ligne ou bougé l''heure';
  end if;

  -- ⑤ Un vrai changement par la synchronisation : écrit, l'heure est celle du serveur.
  perform set_config('request.headers', '{"prefer":"resolution=merge-duplicates"}', true);
  insert into banc_0262 (id, branch_id, data) values ('x', 'b', '{"nom":"Audrey","rang":1}')
    on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;
  select updated_at, data into v_heure, v_data from banc_0262 where id = 'x';
  if v_data ->> 'nom' <> 'Audrey' or v_heure = v_ancienne then
    raise exception 'BANC 0262 : un vrai changement n''est pas passé, ou son heure n''a pas bougé';
  end if;

  -- ⑥ La branche seule change : c'est un changement. (La ligne se repose par
  -- effacement et insertion : une mise à jour ne peut plus vieillir l'heure.)
  delete from banc_0262 where id = 'x';
  insert into banc_0262 values ('x', 'b', '{"nom":"Audrey","rang":1}', v_ancienne);
  insert into banc_0262 (id, branch_id, data) values ('x', 'b2', '{"nom":"Audrey","rang":1}')
    on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;
  if (select branch_id from banc_0262 where id = 'x') <> 'b2' or (select updated_at from banc_0262 where id = 'x') = v_ancienne then
    raise exception 'BANC 0262 : un changement de branche seul a été sauté';
  end if;

  -- ⑦ Une garde remet le seul champ changé : la ligne part (le direct le dira), l'heure reste.
  delete from banc_0262 where id = 'x';
  insert into banc_0262 values ('x', 'b2', '{"nom":"Audrey","rang":1,"protege":"a"}', v_ancienne);
  select ctid into v_ctid from banc_0262 where id = 'x';
  insert into banc_0262 (id, branch_id, data) values ('x', 'b2', '{"nom":"Audrey","rang":1,"protege":"forge"}')
    on conflict (id) do update set branch_id = excluded.branch_id, data = excluded.data;
  if (select data ->> 'protege' from banc_0262 where id = 'x') <> 'a'
     or (select ctid from banc_0262 where id = 'x') = v_ctid
     or (select updated_at from banc_0262 where id = 'x') <> v_ancienne then
    raise exception 'BANC 0262 : une écriture rendue identique par une garde a bougé l''heure ou n''est pas repartie';
  end if;

  perform set_config('request.headers', '', true);
  drop table banc_0262;
end $banc$;

-- ── 6. L'ORDRE, EXIGÉ ─────────────────────────────────────────────
-- Sur chaque table gardée, `a_rien_a_ecrire` est le premier déclencheur
-- BEFORE UPDATE et, là où il est posé, `z_l_heure_ne_bouge_pas` le dernier.
-- Sinon la migration s'annule (le 1er décembre en base : aucune table mal
-- rangée).
do $ordre$
declare
  v_mal integer;
  v_noms text;
begin
  select count(*), string_agg(o.nom, ', ' order by o.nom)
    into v_mal, v_noms
    from (
      select c.relname as nom,
             min(tg.tgname::text collate "C") as premier,
             max(tg.tgname::text collate "C") as dernier,
             bool_or(tg.tgname = 'z_l_heure_ne_bouge_pas') as a_l_heure
        from pg_trigger tg
        join pg_class c on c.oid = tg.tgrelid
       where not tg.tgisinternal and (tg.tgtype & 2) = 2 and (tg.tgtype & 16) = 16 and (tg.tgtype & 1) = 1
         and tg.tgrelid in (select tgrelid from pg_trigger where tgname = 'a_rien_a_ecrire')
       group by c.relname
    ) o
   where o.premier <> 'a_rien_a_ecrire' or (o.a_l_heure and o.dernier <> 'z_l_heure_ne_bouge_pas');
  if v_mal > 0 then
    raise exception 'ORDRE 0262 : % table(s) où le saut n''est pas le premier déclencheur, ou l''heure fixe pas le dernier : %', v_mal, v_noms;
  end if;
end $ordre$;

-- ── 7. CONTRÔLE ───────────────────────────────────────────────────
-- Attendu : tables_qui_sautent 101 et tables_a_l_heure_fixe 72 au 29
-- novembre (102 et 73 avec `liste_d_attente`, plus si des tables sont nées
-- depuis) ; liste_d_attente_gardee true si 0252 est passée ;
-- centrale_gardee 9 (les deux tables d'achat d'avant et les sept de 0260) ;
-- mal_rangees 0 ;
-- guet_programme 1 ; rls_guet true ; ecriture_directe false ; reglage
-- {"seuilParHeure": 500, "silenceHeures": 6}.
select
  (select count(*) from pg_trigger where tgname = 'a_rien_a_ecrire' and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)) as tables_qui_sautent,
  (select count(*) from pg_trigger where tgname = 'z_l_heure_ne_bouge_pas' and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)) as tables_a_l_heure_fixe,
  (select count(*) from (
     select tg.tgrelid,
            min(tg.tgname::text collate "C") as premier,
            max(tg.tgname::text collate "C") as dernier,
            bool_or(tg.tgname = 'z_l_heure_ne_bouge_pas') as a_l_heure
       from pg_trigger tg
      where not tg.tgisinternal and (tg.tgtype & 2) = 2 and (tg.tgtype & 16) = 16 and (tg.tgtype & 1) = 1
        and tg.tgrelid in (select tgrelid from pg_trigger where tgname = 'a_rien_a_ecrire')
      group by tg.tgrelid
   ) o where o.premier <> 'a_rien_a_ecrire' or (o.a_l_heure and o.dernier <> 'z_l_heure_ne_bouge_pas')) as mal_rangees,
  exists (select 1 from pg_trigger tg join pg_class c on c.oid = tg.tgrelid
           where tg.tgname = 'a_rien_a_ecrire' and c.relname = 'liste_d_attente') as liste_d_attente_gardee,
  (select count(*) from pg_trigger tg join pg_class c on c.oid = tg.tgrelid
    where tg.tgname = 'a_rien_a_ecrire' and (c.relname like 'achats%' or c.relname = 'equipements')) as centrale_gardee,
  (select count(*) from cron.job where jobname = 'guet-des-ecritures') as guet_programme,
  (select relrowsecurity from pg_class where oid = 'public.guet_des_ecritures'::regclass) as rls_guet,
  has_table_privilege('authenticated', 'public.guet_des_ecritures', 'INSERT') as ecriture_directe,
  (select data from public.guet_des_ecritures where id = 'reglage') as reglage;
