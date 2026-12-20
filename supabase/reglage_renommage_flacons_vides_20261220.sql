-- ══ LES FLACONS VIDES DE LA BRUME — 20 décembre 2026 ═══════════════════
-- « je valide Le Flacon de la Brume · Hydra Mist (vide) et Le Petit
-- Flacon de la Brume · Hydra Mist (vide). Ajoute au catalogue » (Yéman,
-- 20 décembre 2026).
--
-- Les deux fiches de flacons vides prennent le nom validé, dans le catalogue
-- ET dans la fiche de stock :
--
--   Spray Bottle        → Le Flacon de la Brume · Hydra Mist (vide)
--   Mini Spray Bottle   → Le Petit Flacon de la Brume · Hydra Mist (vide)
--
-- On garde les identifiants, les codes, les prix, les quantités, l'ordre et
-- l'historique. La Recharge Spray n'est pas touchée : son nom n'a pas été
-- validé. Les couleurs restent des coloris, pas des noms de gamme.
--
-- REJOUABLE : la copie de repli ne se refait pas si elle existe ; chaque
-- ligne n'est renommée que si elle porte encore son ancien nom. RLS activée
-- sur le repli aussitôt. Aucun prix, aucune quantité, aucun code, aucun
-- identifiant ne bouge.

create table if not exists public.repli_renommage_flacons_vides_20261220 as
select 'catalog_products'::text as table_source, to_jsonb(c) as ligne
from public.catalog_products c
where c.id in ('pr-spray-bottle', 'pr-mini-spray-bottle')
union all
select 'stock_produits', to_jsonb(s)
from public.stock_produits s
where s.data->>'catalogProductId' in ('pr-spray-bottle', 'pr-mini-spray-bottle');
alter table public.repli_renommage_flacons_vides_20261220 enable row level security;

with renommage(id, ancien, nouveau) as (values
  ('pr-spray-bottle',      'Spray Bottle',      'Le Flacon de la Brume · Hydra Mist (vide)'),
  ('pr-mini-spray-bottle', 'Mini Spray Bottle', 'Le Petit Flacon de la Brume · Hydra Mist (vide)')
)
update public.catalog_products p
   set data = jsonb_set(p.data, '{name}', to_jsonb(r.nouveau), true),
       updated_at = now()
  from renommage r
 where p.id = r.id
   and p.data->>'name' = r.ancien;

with renommage(catalog_id, ancien, nouveau) as (values
  ('pr-spray-bottle',      'Spray Bottle',      'Le Flacon de la Brume · Hydra Mist (vide)'),
  ('pr-mini-spray-bottle', 'Mini Spray Bottle', 'Le Petit Flacon de la Brume · Hydra Mist (vide)')
)
update public.stock_produits s
   set data = jsonb_set(s.data, '{nom}', to_jsonb(r.nouveau), true),
       updated_at = now()
  from renommage r
 where s.data->>'catalogProductId' = r.catalog_id
   and s.data->>'nom' = r.ancien;

select 'catalogue' as source, p.id,
       p.data->>'name' as nom,
       p.data->>'priceXof' as prix,
       p.data->>'stock' as stock,
       p.data->>'order' as ordre
  from public.catalog_products p
 where p.id in ('pr-spray-bottle', 'pr-mini-spray-bottle')
union all
select 'stock', s.id, s.data->>'nom', null, null, null
  from public.stock_produits s
 where s.data->>'catalogProductId' in ('pr-spray-bottle', 'pr-mini-spray-bottle')
 order by source, id;
