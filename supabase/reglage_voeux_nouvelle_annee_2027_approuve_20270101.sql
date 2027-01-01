-- ═══ VOEUX_NOUVELLE_ANNEE_2027 APPROUVÉ CHEZ META, COCHÉ AU TRÔNE — 1er janvier 2027 ═══
-- Le modèle des vœux 2027 (Marketing, French, une variable : l'appel, aucun
-- bouton), vu « Active » chez Meta le 1er janvier 2027. Il part avec les
-- lignes de `voeux_2027_depot.sql`, mises en route par `voeux_2027_depart.sql`.
-- Ce réglage ne déclenche aucun envoi : le facteur ne lit pas ce registre.
--
-- Il pose la note « approuvé » comme l'écran « Ses modèles chez Meta » la
-- pose (`avecLaNote`) : notes.voeux_nouvelle_annee_2027 = { etat, le, parQui },
-- et `le` / `parQui` du document. La liste lue chez Meta (`modeles`, `lusLe`,
-- `version`) et les autres notes restent telles quelles (garde 0236).
--
-- Une table repli_ garde d'abord le document tel qu'il était (RLS activée).
-- Rejouable : une seconde passe ne change que l'heure de la note. Retour en
-- arrière : remettre `data` du document depuis le repli.

do $$
begin
  if not exists (select 1 from public.documents where key = 'mnd_modeles_meta' and jsonb_typeof(data) = 'object') then
    raise exception 'réglage arrêté : le document mnd_modeles_meta manque ou n''est pas un objet';
  end if;
end $$;

create table if not exists public.repli_modeles_meta_voeux_2027_20270101 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key = 'mnd_modeles_meta';
alter table public.repli_modeles_meta_voeux_2027_20270101 enable row level security;

with heure as (
  select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as le
)
update public.documents d
   set data = d.data
       || jsonb_build_object('notes',
            (case when jsonb_typeof(d.data->'notes') = 'object' then d.data->'notes' else '{}'::jsonb end)
            || jsonb_build_object('voeux_nouvelle_annee_2027', jsonb_build_object('etat', 'approuve', 'le', heure.le, 'parQui', 'Mise en ligne')))
       || jsonb_build_object('parQui', 'Mise en ligne', 'le', heure.le),
       updated_at = now()
  from heure
 where d.key = 'mnd_modeles_meta';

select
  d.data->'notes'->'voeux_nouvelle_annee_2027' as la_note,
  (select count(*) from jsonb_object_keys(d.data->'notes')) as notes,
  case when jsonb_typeof(d.data->'modeles') = 'array' then jsonb_array_length(d.data->'modeles') end as liste_de_meta,
  d.data->>'lusLe' as lus_le,
  (select count(*) from public.repli_modeles_meta_voeux_2027_20270101) as repli,
  (select relrowsecurity from pg_class where oid = 'public.repli_modeles_meta_voeux_2027_20270101'::regclass) as repli_rls
from public.documents d
where d.key = 'mnd_modeles_meta';
