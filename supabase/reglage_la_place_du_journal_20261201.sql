-- ═══════════════════════════════════════════════════════════════════
-- LA PLACE DU JOURNAL, RENDUE — 1er décembre 2026 (audit du Trône, A2)
--
-- À passer JUSTE APRÈS 0263 (la place de la base), jamais avant, jamais
-- dans le même fichier. 0263 efface les « modifie » sans champ du journal
-- des gestes (environ 174 700 lignes, 68 Mo de lignes) ; un DELETE ne rend
-- rien au compteur de Supabase, la table doit se réécrire. Mais un CLUSTER
-- fait dans la transaction qui efface recopie les lignes qu'elle vient
-- d'effacer : 0261 l'a vécu le 1er décembre (voir
-- reglage_la_place_des_cliches_20261201.sql). Seul, après coup, il ne
-- recopie que les lignes vivantes : 128 Mo devraient tomber vers 40.
--
-- RIEN N'EST EFFACÉ ICI : une réécriture, sur le seul journal.
--   · La garde : 0263 est passée (sa fonction existe, l'orage du
--     28 septembre au 1er octobre n'est plus là). Sinon, refus : il n'y a
--     rien à rendre, et le verrou serait pris pour rien.
--   · Pendant la réécriture le journal est FERMÉ (verrou exclusif) :
--     quelques dizaines de secondes, à une heure calme (le salon reçoit de
--     08:30 à 19:00, heure de Cotonou ; ni à 02:00 UTC, le cliché de nuit,
--     ni vers 02:30 UTC, l'archive de nuit : une longue lecture en cours
--     garde les lignes effacées « encore visibles », et le CLUSTER les
--     recopierait). lock_timeout : un verrou qui ne vient pas en cinq
--     secondes arrête tout ; on repasse ce fichier plus tard, tel quel.
--   · Rejouable : une seconde passe réécrit une table déjà serrée.
-- ═══════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';
set local statement_timeout = '15min';

do $garde$
begin
  if to_regprocedure('public.place_de_la_base()') is null then
    raise exception 'Réglage refusé : 0263 (la place de la base) n''est pas passée. Rien à rendre.';
  end if;
  if exists (select 1 from public.journal_gestes
              where data ->> 'verbe' = 'modifie'
                and coalesce(data -> 'champs', 'null'::jsonb) in ('null'::jsonb, '[]'::jsonb)
                and data ->> 'quand' >= '2026-09-28' and data ->> 'quand' < '2026-10-02') then
    raise exception 'Réglage refusé : l''orage du journal est encore là ; passez d''abord 0263.';
  end if;
end
$garde$;

-- Le poids d'avant, gardé le temps de cette transaction.
select set_config('mnd.journal_avant', pg_total_relation_size('public.journal_gestes')::text, true),
       set_config('mnd.base_avant', pg_database_size(current_database())::text, true);

cluster public.journal_gestes using journal_gestes_pkey;

-- LA RELECTURE. `base_apres_au_commit` : les anciens fichiers ne
-- s'effacent qu'au commit, relire ensuite pg_database_size par une requête.
select 'la place du journal rendue' as etat,
       pg_size_pretty(nullif(current_setting('mnd.journal_avant', true), '')::bigint) as journal_avant,
       pg_size_pretty(pg_total_relation_size('public.journal_gestes')) as journal_apres,
       (select count(*) from public.journal_gestes) as lignes,
       pg_size_pretty(nullif(current_setting('mnd.base_avant', true), '')::bigint) as base_avant,
       pg_size_pretty(nullif(current_setting('mnd.base_avant', true), '')::bigint
         - nullif(current_setting('mnd.journal_avant', true), '')::bigint
         + pg_total_relation_size('public.journal_gestes')) as base_apres_au_commit;
