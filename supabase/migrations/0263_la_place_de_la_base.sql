-- ═══════════════════════════════════════════════════════════════════
-- 0263 — LA PLACE DE LA BASE (1er décembre 2026)
--
-- « Libérer la base avant son plafond de 500 Mo » (audit du Trône, A2,
-- validé par Yéman). Au-delà de 500 Mo, le plan gratuit de Supabase passe
-- la base en LECTURE SEULE : plus aucun rendez-vous, plus aucun paiement
-- ne s'enregistre. Proposition validée : sortir d'abord la base hors de
-- Supabase (A1), puis effacer l'orage du journal et les vieux replis ;
-- une alerte à 400 Mo dans le message du matin.
--
-- LU LE 1er DÉCEMBRE 2026, à 09:40 UTC (lecture seule, des comptes) :
--   la base postgres 344 886 419 octets (329 Mo) ; avec les deux modèles
--   du serveur (template0, template1), 343 Mo.
--   journal_gestes 134 406 144 octets (128 Mo), 244 850 lignes, dont
--   182 108 « modifie » SANS AUCUN CHAMP (74 Mo de lignes) :
--     164 890 de l'orage du 28 septembre au 1er octobre 2026 (164 854 sur
--             les fiches clientes, renvoyées en boucle d'un poste à
--             l'autre ; 82 736 le seul 30 septembre),
--     174 681 de plus de trente jours (l'orage compris),
--       7 427 de moins de trente jours (gardés) ;
--   et 62 742 autres gestes, TOUS gardés : 56 841 « pose », 4 802
--   « modifie » qui nomment un champ, 1 043 « efface », 56 « lit ».
--   Les copies de réparation : 53 tables repli_* (10 Mo) et 3 menage_*.
--   sauvegardes_nuit, 91 Mo : l'affaire de 0261 (A1), PAS de ce fichier.
--   cron.job_run_details, 40 Mo : pas de ce fichier non plus.
--
-- ① LA GARDE. Rien ne s'efface sans une archive hors de Supabase réussie
--    depuis moins de vingt-quatre heures : la note 'derniere' de
--    `sauvegardes_hors_supabase` (0261, écrite par
--    scripts/sauvegarde-hors-supabase.mjs), ok, sortie du PC (OneDrive),
--    et comptant au moins autant de lignes que le journal en avait à son
--    heure. Sans 0261 la table n'existe pas : refus. Du journal ne part que
--    ce qui précède l'archive : tout ce qui s'efface a sa copie scellée.
--    (La vérification de l'archive, « L'archive est entière », se fait sur
--    le PC, avant : `node scripts/sauvegarde-restaure.mjs verifie derniere`.)
-- ② LE JOURNAL. Partent les « modifie » sans aucun champ (ni champ, ni
--    avant, ni après : une écriture qui ne changeait rien de visible) de
--    l'orage, et par défaut tous ceux de plus de trente jours. Restent :
--    tout geste qui nomme un champ, toute pose, tout effacement, toute
--    lecture, les « modifie » sans champ des trente derniers jours, et une
--    ligne dont l'heure ne se lit pas. Depuis A3 (0262), le Trône n'en
--    écrit plus. La purge des douze mois (0092, 0261) ne change pas.
-- ③ LES REPLIS. Les copies de réparation de plus de trente jours dont la
--    migration d'origine est passée, NOMMÉES une à une (jamais une table
--    trouvée au passage). La date est celle du compte rendu gardé avec
--    elles, ou du journal de mise en ligne (à partir du 31 octobre) :
--      repli_0118_appointments, repli_0118_compte_rendu
--          0118_le_carnet_retrouve, passée le 6 octobre 2026 (21:33 UTC)
--      repli_0119_appointments, repli_0119_invoices, repli_0119_compte_rendu
--          0119_le_carnet_et_ses_factures, passée le 6 octobre 2026 (22:12 UTC)
--      repli_0124_clients
--          0124_les_douze_lunes, passée entre le 8 et le 9 octobre 2026
--      repli_0141_appointments, repli_0141_invoices, repli_0141_compte_rendu
--          0141_les_factures_retrouvent_leur_rdv, passée le 28 octobre 2026 (05:56 UTC)
--      repli_0142_appointments, repli_0142_invoices, repli_0142_compte_rendu
--          0142_les_derniers_rdv_a_leur_place, passée le 29 octobre 2026 (16:12 UTC)
--      repli_mnd_settings_20261031
--          0145_dictee_jeton_du_bureau, passée le 31 octobre 2026 (07:36 UTC, journal)
--      repli_0146_finfin_legere
--          0146_finfin_legere_a_20000, passée le 31 octobre 2026 (12:35 UTC, journal)
--    Quatorze tables, 8,5 Mo. Les 39 autres repli_* (du 2 novembre au
--    1er décembre, dont repli_0195_appointments du 7 novembre) et les trois
--    menage_* restent : moins de trente jours, ou hors de la règle.
-- ④ LA PLACE RENDUE. Un DELETE ne rend rien au compteur de Supabase : le
--    journal se réécrit (CLUSTER, comme un VACUUM FULL mais permis dans une
--    transaction). APRÈS UN COMMIT : l'API passe tout le fichier en UNE
--    transaction (sondé le 1er décembre : un réglage local tient d'une
--    instruction à l'autre), et un CLUSTER fait dans la transaction qui a
--    effacé RECOPIE les lignes qu'elle vient d'effacer (elles ne sont pas
--    encore mortes pour lui) : la place ne reviendrait pas. Éprouvé dans
--    PGlite : 11 Mo restent 11 Mo dans la même transaction, 2,2 Mo après un
--    commit. Pendant la réécriture le journal est FERMÉ (verrou exclusif) :
--    quelques dizaines de secondes, à passer à une heure calme (le salon
--    reçoit de 08:30 à 19:00, heure de Cotonou ; ni à 02:00 UTC, le cliché
--    de nuit, ni vers 02:30 UTC, l'archive de nuit, qui tient une longue
--    lecture : tant qu'elle court, les lignes effacées restent recopiées).
--    lock_timeout : un verrou qui ne vient pas en cinq secondes arrête le
--    fichier ; on le repasse plus tard, tel quel.
-- ⑤ LA PLACE, LUE. `place_de_la_base()` dit le poids (direction et clé de
--    service seulement ; jamais une donnée personnelle) : la ligne de
--    Système › Paramètres et le Conseil du matin, qui fait presser un point
--    à partir de 400 Mo (src/shared/place-de-la-base-pur.ts).
-- ⑥ LA RELECTURE, en dernier.
--
-- TOUT OU RIEN, LÀ OÙ C'EST POSSIBLE. ① à ③ sont UNE instruction (un bloc
-- do) : une garde qui refuse, un verrou qui ne vient pas, et rien n'est
-- effacé. Puis le commit. Puis ④ à ⑥ : si la réécriture n'a pas son
-- verrou, l'effacement reste fait (sa copie est dans l'archive) et la
-- place n'est pas encore rendue ; on repasse le fichier.
-- Rejouable : une seconde passe (une archive de moins de vingt-quatre
-- heures toujours exigée) ne trouve plus de replis (if exists), plus de
-- vieux « modifie » sans champ, réécrit le journal, remplace la fonction.
-- ═══════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';
set local statement_timeout = '15min';

-- ── ① à ③ : la garde, le journal, les replis ────────────────────────
do $place$
declare
  v_note     jsonb;
  v_quand    timestamptz;
  v_archive  text;
  v_trente   text := to_char((now() - interval '30 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS');
  v_lignes   bigint;
  v_journal  bigint;
  v_efface   bigint;
  v_orage    bigint;
  v_t        text;
  v_replis   constant text[] := array[
    'repli_0118_appointments', 'repli_0118_compte_rendu',
    'repli_0119_appointments', 'repli_0119_invoices', 'repli_0119_compte_rendu',
    'repli_0124_clients',
    'repli_0141_appointments', 'repli_0141_invoices', 'repli_0141_compte_rendu',
    'repli_0142_appointments', 'repli_0142_invoices', 'repli_0142_compte_rendu',
    'repli_mnd_settings_20261031',
    'repli_0146_finfin_legere'
  ];
begin
  -- Le même lock_timeout que plus haut, posé ici aussi : il tient même si
  -- l'API passe chaque instruction dans sa propre transaction.
  perform set_config('lock_timeout', '5s', true);

  -- ① LA GARDE
  if to_regclass('public.sauvegardes_hors_supabase') is null then
    raise exception '0263 refusée : la sauvegarde hors de Supabase (0261) n''est pas passée. Rien n''est effacé.';
  end if;
  select data into v_note from public.sauvegardes_hors_supabase where id = 'derniere';
  if v_note is null or v_note ->> 'ok' is distinct from 'true' then
    raise exception '0263 refusée : aucune sauvegarde hors de Supabase réussie n''est notée. Lancez-en une (scripts/sauvegarde-hors-supabase.mjs), vérifiez-la, puis repassez ce fichier.';
  end if;
  begin
    v_quand := (v_note ->> 'quand')::timestamptz;
  exception when others then
    v_quand := null;
  end;
  if v_quand is null or v_quand < now() - interval '24 hours' or v_quand > now() + interval '10 minutes' then
    raise exception '0263 refusée : la dernière sauvegarde hors de Supabase (%) n''a pas moins de vingt-quatre heures. Refaites-en une, vérifiez-la, puis repassez ce fichier.',
      coalesce(v_note ->> 'quand', 'sans date');
  end if;
  if v_note ->> 'hors_de_la_machine' is distinct from 'true' then
    raise exception '0263 refusée : la dernière archive n''est pas sortie du PC (OneDrive). Rien n''est effacé.';
  end if;

  -- Le journal ne reçoit plus rien jusqu'à la fin (lecture permise) : les
  -- comptes sont exacts, et la réécriture n'attend personne.
  lock table public.journal_gestes in exclusive mode;

  v_archive := to_char(v_quand at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS');
  v_lignes := case when coalesce(v_note ->> 'lignes', '') ~ '^[0-9]{1,15}$' then (v_note ->> 'lignes')::bigint else 0 end;
  select count(*) into v_journal from public.journal_gestes where data ->> 'quand' < v_archive;
  if v_lignes < v_journal then
    raise exception '0263 refusée : la dernière archive compte % lignes, moins que les % du journal à son heure. Rien n''est effacé.', v_lignes, v_journal;
  end if;

  -- Le poids d'avant, pour la relecture.
  create temp table if not exists place_0263 (
    quoi text primary key, avant bigint, apres bigint, lignes_avant bigint, lignes_apres bigint
  );
  delete from pg_temp.place_0263;
  insert into pg_temp.place_0263 (quoi, avant) values ('archive', extract(epoch from v_quand)::bigint);
  insert into pg_temp.place_0263 (quoi, avant)
    select 'base', pg_database_size(current_database());
  insert into pg_temp.place_0263 (quoi, avant, lignes_avant)
    select 'journal_gestes', pg_total_relation_size('public.journal_gestes'), count(*) from public.journal_gestes;
  insert into pg_temp.place_0263 (quoi, lignes_avant)
    select 'autres_gestes', count(*) from public.journal_gestes
     where not (data ->> 'verbe' = 'modifie' and coalesce(data -> 'champs', 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb));
  insert into pg_temp.place_0263 (quoi, avant, lignes_avant)
    select 'sauvegardes_nuit', pg_total_relation_size('public.sauvegardes_nuit'), count(*) from public.sauvegardes_nuit;
  foreach v_t in array v_replis loop
    if to_regclass('public.' || v_t) is not null then
      insert into pg_temp.place_0263 (quoi, avant) values (v_t, pg_total_relation_size(('public.' || v_t)::regclass));
    end if;
  end loop;

  -- ② LE JOURNAL : les « modifie » sans aucun champ, de l'orage et de plus de trente jours
  with efface as (
    delete from public.journal_gestes j
     where j.data ->> 'verbe' = 'modifie'
       and coalesce(j.data -> 'champs', 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb)
       and j.data ->> 'quand' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
       and j.data ->> 'quand' < v_archive
       and (   (j.data ->> 'quand' >= '2026-09-28' and j.data ->> 'quand' < '2026-10-02')
            or j.data ->> 'quand' < v_trente)
    returning (j.data ->> 'quand' >= '2026-09-28' and j.data ->> 'quand' < '2026-10-02') as de_l_orage
  )
  select count(*), count(*) filter (where de_l_orage) into v_efface, v_orage from efface;

  -- ③ LES REPLIS : la liste, rien qu'elle
  foreach v_t in array v_replis loop
    execute format('drop table if exists public.%I', v_t);
  end loop;

  insert into pg_temp.place_0263 (quoi, lignes_apres) values ('efface_orage', v_orage), ('efface_en_tout', v_efface);
end
$place$;

-- L'effacement est validé ICI, avant la réécriture (voir ④ en tête).
commit;

set local lock_timeout = '5s';
set local statement_timeout = '15min';

-- ── ④ La place rendue : le journal réécrit ──────────────────────────
cluster public.journal_gestes using journal_gestes_pkey;

update pg_temp.place_0263
   set apres = pg_total_relation_size('public.journal_gestes'),
       lignes_apres = (select count(*) from public.journal_gestes)
 where quoi = 'journal_gestes';

-- ── ⑤ La place, lue : direction et clé de service ───────────────────
-- La somme des bases du serveur (un compte large : jamais en dessous de ce
-- que Supabase peut compter), la base de la Maison seule, et les trois
-- tables les plus lourdes, par leur nom. Un autre compte reçoit null.
create or replace function public.place_de_la_base()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role'
     and not public.est_direction() then
    return null;
  end if;
  return jsonb_build_object(
    'octets', (select sum(pg_database_size(d.oid))::bigint from pg_database d where has_database_privilege(d.oid, 'connect')),
    'base', pg_database_size(current_database()),
    'lourdes', (select coalesce(jsonb_agg(jsonb_build_object('nom', x.nom, 'octets', x.octets) order by x.octets desc), '[]'::jsonb)
                  from (select n.nspname || '.' || c.relname as nom, pg_total_relation_size(c.oid) as octets
                          from pg_class c
                          join pg_namespace n on n.oid = c.relnamespace
                         where c.relkind in ('r', 'm')
                           and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
                         order by 2 desc
                         limit 3) x),
    'lu_le', now()
  );
end $$;

revoke execute on function public.place_de_la_base() from public, anon;
grant execute on function public.place_de_la_base() to authenticated, service_role;

-- ── ⑥ LA RELECTURE ──────────────────────────────────────────────────
-- Attendu : l'archive d'il y a moins de vingt-quatre heures ; environ
-- 174 700 lignes effacées dont 164 890 de l'orage ; autres_gestes_intacts
-- true ; vieux_sans_champ_restants 0 ; journal d'environ 128 Mo à environ
-- 40 Mo ; quatorze replis partis, 39 restants ; les clichés intacts ;
-- fonction_fermee_aux_clientes true. `base_apres_au_commit` est le poids
-- que la base aura une fois ce fichier passé (les anciens fichiers ne
-- s'effacent qu'au commit) : le relire ensuite par une requête.
select 'la place de la base' as etat,
       to_timestamp((select avant from pg_temp.place_0263 where quoi = 'archive'))::text as archive_du,
       (select lignes_apres from pg_temp.place_0263 where quoi = 'efface_orage') as effaces_de_l_orage,
       (select lignes_apres from pg_temp.place_0263 where quoi = 'efface_en_tout') as effaces_en_tout,
       (select lignes_avant from pg_temp.place_0263 where quoi = 'journal_gestes') as journal_lignes_avant,
       (select count(*) from public.journal_gestes) as journal_lignes_apres,
       (select lignes_avant from pg_temp.place_0263 where quoi = 'autres_gestes')
         = (select count(*) from public.journal_gestes
             where not (data ->> 'verbe' = 'modifie' and coalesce(data -> 'champs', 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb)))
         as autres_gestes_intacts,
       (select count(*) from public.journal_gestes
         where data ->> 'verbe' = 'modifie'
           and coalesce(data -> 'champs', 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb)
           and data ->> 'quand' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
           and data ->> 'quand' < to_char((now() - interval '30 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS'))
         as vieux_sans_champ_restants,
       (select pg_size_pretty(avant) from pg_temp.place_0263 where quoi = 'journal_gestes') as journal_avant,
       pg_size_pretty(pg_total_relation_size('public.journal_gestes')) as journal_apres,
       (select count(*) from pg_temp.place_0263 where quoi like 'repli\_%' and to_regclass('public.' || quoi) is null) as replis_partis,
       (select pg_size_pretty(sum(avant)) from pg_temp.place_0263 where quoi like 'repli\_%') as replis_rendus,
       (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'repli\_%') as replis_restants,
       (select avant from pg_temp.place_0263 where quoi = 'sauvegardes_nuit') = pg_total_relation_size('public.sauvegardes_nuit')
         and (select lignes_avant from pg_temp.place_0263 where quoi = 'sauvegardes_nuit') = (select count(*) from public.sauvegardes_nuit)
         as cliches_intacts,
       (select pg_size_pretty(avant) from pg_temp.place_0263 where quoi = 'base') as base_avant,
       pg_size_pretty((select avant from pg_temp.place_0263 where quoi = 'base')
         - (select avant - apres from pg_temp.place_0263 where quoi = 'journal_gestes')
         - coalesce((select sum(avant) from pg_temp.place_0263 where quoi like 'repli\_%'), 0)) as base_apres_au_commit,
       not has_function_privilege('anon', 'public.place_de_la_base()', 'execute') as fonction_fermee_aux_clientes;
