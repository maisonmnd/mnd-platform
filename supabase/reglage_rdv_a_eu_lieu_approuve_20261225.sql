-- ═══ RDV_A_EU_LIEU APPROUVÉ CHEZ META, COCHÉ AU TRÔNE — 25 décembre 2026 ═══
-- Opale · Encaissements (le bureau d'Opale, 25 décembre 2026). La question
-- « ce rendez-vous a-t-il eu lieu ? » part par le modèle `rdv_a_eu_lieu`,
-- que lit `cloture-du-jour` par le secret WA_TEMPLATE_RDV_A_EU_LIEU (posé le
-- 25 décembre). Meta l'a approuvé (Utility, français, ID 1164695959636944).
-- Ce réglage le coche au Trône, pour que « Ses modèles chez Meta » le dise.
--
-- Ce réglage pose la note « approuvé » comme l'écran « Ses modèles chez
-- Meta » la pose (`avecLaNote`) : notes.rdv_a_eu_lieu = { etat, le, parQui }, et
-- `le` / `parQui` du document. La liste lue chez Meta (`modeles`, `lusLe`,
-- `version`) et les autres notes restent telles quelles ; la garde 0236
-- (`modeles_meta_gardent_leurs_deux_formes`) laisse passer une note ajoutée.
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

create table if not exists public.repli_modeles_meta_rdv_a_eu_lieu_20261225 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key = 'mnd_modeles_meta';
alter table public.repli_modeles_meta_rdv_a_eu_lieu_20261225 enable row level security;

with heure as (
  select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as le
)
update public.documents d
   set data = d.data
       || jsonb_build_object('notes',
            (case when jsonb_typeof(d.data->'notes') = 'object' then d.data->'notes' else '{}'::jsonb end)
            || jsonb_build_object('rdv_a_eu_lieu', jsonb_build_object('etat', 'approuve', 'le', heure.le, 'parQui', 'Mise en ligne')))
       || jsonb_build_object('parQui', 'Mise en ligne', 'le', heure.le),
       updated_at = now()
  from heure
 where d.key = 'mnd_modeles_meta';

select
  d.data->'notes'->'rdv_a_eu_lieu' as la_note,
  (select count(*) from jsonb_object_keys(d.data->'notes')) as notes,
  case when jsonb_typeof(d.data->'modeles') = 'array' then jsonb_array_length(d.data->'modeles') end as liste_de_meta,
  d.data->>'lusLe' as lus_le,
  (select count(*) from public.repli_modeles_meta_rdv_a_eu_lieu_20261225) as repli
from public.documents d
where d.key = 'mnd_modeles_meta';
