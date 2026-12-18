-- ═══ DEVIS_PRET APPROUVÉ CHEZ META, COCHÉ AU TRÔNE — 18 décembre 2026 ═══
-- Rubis, lot 2b (la relance du devis à trois jours). Le Trône ne dépose la
-- relance, et n'envoie le lien de ses propositions hors fenêtre par le modèle,
-- que si `devis_pret` est approuvé au registre `mnd_modeles_meta`
-- (`estApprouveChezMeta`, src/shared/modeles-meta-pur.ts). Meta l'a approuvé
-- (Utility, français, ID 1456369680901059).
--
-- Ce réglage pose la note « approuvé » comme l'écran « Ses modèles chez
-- Meta » la pose (`avecLaNote`) : notes.devis_pret = { etat, le, parQui }, et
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

create table if not exists public.repli_modeles_meta_devis_pret_20261218 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key = 'mnd_modeles_meta';
alter table public.repli_modeles_meta_devis_pret_20261218 enable row level security;

with heure as (
  select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as le
)
update public.documents d
   set data = d.data
       || jsonb_build_object('notes',
            (case when jsonb_typeof(d.data->'notes') = 'object' then d.data->'notes' else '{}'::jsonb end)
            || jsonb_build_object('devis_pret', jsonb_build_object('etat', 'approuve', 'le', heure.le, 'parQui', 'Mise en ligne')))
       || jsonb_build_object('parQui', 'Mise en ligne', 'le', heure.le),
       updated_at = now()
  from heure
 where d.key = 'mnd_modeles_meta';

select
  d.data->'notes'->'devis_pret' as la_note,
  (select count(*) from jsonb_object_keys(d.data->'notes')) as notes,
  case when jsonb_typeof(d.data->'modeles') = 'array' then jsonb_array_length(d.data->'modeles') end as liste_de_meta,
  d.data->>'lusLe' as lus_le,
  (select count(*) from public.repli_modeles_meta_devis_pret_20261218) as repli
from public.documents d
where d.key = 'mnd_modeles_meta';
