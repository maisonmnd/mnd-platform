-- ═══ LA FÊTE DE COURONNE ET LES RAPPELS D'ÉCHÉANCE : OUVERTS — 26 décembre 2026 ═══
-- Décision de Yéman du 26 décembre 2026 (« ouvrir »), une fois le lot f68e4ee30
-- servi (Trône build 20261226074342, 0306 passée, fonctions v3, trois modèles
-- Meta approuvés, trois secrets posés). Les deux interrupteurs vivent dans
-- `mnd_settings` (Conversations › Réglages de Perle) : les fonctions
-- `fete-de-couronne` et `rappels-d-echeance` relisent `actif === true` avant
-- chaque tournée. Ce fichier les ouvre tous les deux, comme le Trône le ferait
-- (Gerard.tsx, ouvreLaTournee : actif, par, le) : il FUSIONNE, les autres clés
-- de chaque interrupteur et des réglages restent telles quelles.
--
-- Une table repli_ garde d'abord la ligne (RLS activée). Rejouable : la copie
-- ne se refait pas si elle existe, et l'ouverture pose toujours les mêmes clés.
-- Retour arrière : décocher au Trône (Conversations › Réglages), ou remettre
-- `data` depuis le repli.

do $$
begin
  if not exists (select 1 from public.documents where key = 'mnd_settings' and jsonb_typeof(data) = 'object') then
    raise exception 'réglage arrêté : le document mnd_settings manque ou n''est pas un objet';
  end if;
end $$;

create table if not exists public.repli_mnd_settings_tournees_ouvertes_20261226 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key = 'mnd_settings';
alter table public.repli_mnd_settings_tournees_ouvertes_20261226 enable row level security;

update public.documents
   set data = jsonb_set(
                jsonb_set(data, '{feteDeCouronne}',
                  coalesce(data->'feteDeCouronne', '{}'::jsonb)
                  || jsonb_build_object('actif', true, 'par', 'Yéman (par la session, 26 décembre 2026)', 'le', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
                  true),
                '{rappelsDEcheance}',
                coalesce(data->'rappelsDEcheance', '{}'::jsonb)
                || jsonb_build_object('actif', true, 'par', 'Yéman (par la session, 26 décembre 2026)', 'le', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
                true),
       updated_at = now()
 where key = 'mnd_settings';

select data->'feteDeCouronne' as fete_de_couronne,
       data->'rappelsDEcheance' as rappels_d_echeance,
       (select count(*) from public.repli_mnd_settings_tournees_ouvertes_20261226) as lignes_en_repli
  from public.documents where key = 'mnd_settings';
