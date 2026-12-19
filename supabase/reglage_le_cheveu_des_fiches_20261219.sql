-- ══ LE GENRE DE TÊTE DES FICHES · 19 décembre 2026 ══════════════════════
-- « Vas marquer automatiquement toutes les fiches qui ont des locks et repère
-- celles qui sont en Afro. Évidemment celles qui ont aussi un nombre de locks
-- ont forcément des locks. » (Yéman)
--
-- Écrit `data.cheveu` ('locks' ou 'libre') sur les fiches de `public.clients`
-- qui ne disent encore rien (`cheveu` absent ou vide). Une fiche déjà marquée
-- ne bouge jamais. La règle, dans l'ordre :
--   1. `locksDefaits` (Sans locks : elle a défait ses locks) → 'libre'.
--      C'est son état le plus récent, même si un ancien comptage reste posé
--      (le comptage d'hier ne se compte plus, disait la fiche).
--   2. un nombre de locks > 0 (`lockCount` ou `lockCountDeclare`), une date de
--      couronne (`crownSince`), `crownPose`, ou des comptages de la suite →
--      'locks'. « Un nombre de locks » veut dire locks, forcément.
--   3. services HONORÉS de l'Atelier (le monde 'atelier' du catalogue : KÒKÒ,
--      GBÈJÍ, VÈKPÈ, YÈKPÈ, FÍNFÍN, GBÀTÀ et leurs familles) → 'locks'.
--      Les rendez-vous seulement confirmés, en attente ou annulés ne comptent
--      pas : ils ne disent pas qu'elle est venue.
--   4. sinon, services HONORÉS du Studio (COIFFER, RÉVÉLER, CÉLÉBRER) → 'libre'.
--   5. sinon (aucune preuve, aucun service honoré) → on ne marque pas.
--      L'inconnue ne retire rien, comme la règle du cheveu libre l'exige.
--
-- REJOUABLE : la copie de repli ne se refait pas si elle existe ; seules les
-- fiches encore muettes sont écrites. La table de repli reçoit la RLS aussitôt.
--
-- Résultat attendu sur les 326 fiches du 19 décembre 2026 (2 déjà marquées) :
--   2 déjà marquées (libre) · 9 Sans locks → libre · 3 Studio seul → libre ·
--   176 comptage/couronne → locks · 94 services Atelier honorés → locks ·
--   42 sans rien → non marquées.

create table if not exists public.repli_clients_cheveu_20261219 as
  select * from public.clients;
alter table public.repli_clients_cheveu_20261219 enable row level security;

with recursive
cat as (
  select id, data->>'maison' as maison, data->>'parentId' as parent
  from public.catalog_categories
),
roots as (
  select id, maison, id as root from cat where parent is null
  union all
  select c.id, r.maison, r.root from cat c join roots r on c.parent = r.id
),
sv as (
  select s.id, r.maison
  from public.catalog_services s
  left join roots r on r.id = (s.data->>'categoryId')
),
mondes as (
  select a.data->>'clientId' as cid,
         bool_or(sv.maison = 'atelier') as atelier,
         bool_or(sv.maison = 'studio') as studio
  from public.appointments a
  join sv on sv.id in (select jsonb_array_elements_text(a.data->'serviceIds'))
  where a.data->>'clientId' is not null
    and a.data->>'status' = 'honoré'
  group by 1
),
verdict as (
  select c.id,
    case
      when coalesce((c.data->>'locksDefaits')::boolean, false) then 'libre'
      when coalesce((c.data->>'lockCount')::int, 0) > 0
        or coalesce((c.data->>'lockCountDeclare')::int, 0) > 0
        or coalesce(c.data->>'crownSince', '') <> ''
        or coalesce((c.data->>'crownPose')::boolean, false)
        or (case when jsonb_typeof(c.data->'comptages') = 'array'
                 then jsonb_array_length(c.data->'comptages') else 0 end) > 0
        then 'locks'
      when coalesce(m.atelier, false) then 'locks'
      when coalesce(m.studio, false) then 'libre'
      else null
    end as cheveu
  from public.clients c
  left join mondes m on m.cid = c.id
  where coalesce(c.data->>'cheveu', '') = ''
)
update public.clients c
set data = c.data || jsonb_build_object('cheveu', v.cheveu),
    updated_at = now()
from verdict v
where c.id = v.id
  and v.cheveu is not null
  and coalesce(c.data->>'cheveu', '') = '';

-- Ce que la base dit après le passage.
select coalesce(data->>'cheveu', '(vide)') as cheveu, count(*) as n
from public.clients
group by 1
order by 2 desc;
