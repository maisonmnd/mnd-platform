-- ══ LA GAMME DES BRUMES HYDRATANTES — 20 décembre 2026 ══════════════════
-- « change dans le catalogue avec les variante plus commrciale » (Yéman,
-- 20 décembre 2026).
--
-- Les trois fiches « Vapo Hydra Mist » prennent le nom commercial de la gamme
-- et leur contenance. On garde les identifiants, les codes, les prix, les
-- quantités et tout l’historique : seule la désignation change, dans le
-- catalogue ET dans la fiche de stock.
--
--   Vapo Hydra Mist 1          → La Brume de Poche · Hydra Mist · 100–125 ml
--   Vapo Hydra Mist 2          → La Brume du Jour · Hydra Mist · 236 ml
--   Vapo Hydra Mist 350 ml     → La Brume de Maison · Hydra Mist · 472 ml
--
-- « La Brume de Poche » = le format qui se glisse dans le sac ; « La Brume du
-- Jour » = le format quotidien ; « La Brume de Maison » = le grand format de
-- la maison. Le nom de la Maison, « La Brume · Hydra Mist », est déjà celui
-- de l’étiquette : on ne change pas le nom du produit, on met la gamme en
-- tête.
--
-- REJOUABLE : la copie de repli ne se refait pas si elle existe ; chaque
-- ligne n’est renommée que si elle porte encore son ancien nom. La table de
-- repli reçoit la RLS aussitôt. Aucun prix, aucune quantité, aucun code, aucun
-- identifiant ne bouge. Aucune table repli_ à supprimer.
--
-- À SAVOIR : l’étiquette imprimée par `scripts/signaletique/` porte encore
-- « 250 ML » et le Rubis nomme encore ce produit « Vapo Hydra Mist » dans ses
-- textes. Ce sont deux autres travaux ; ce fichier ne change que le catalogue
-- et le stock.

create table if not exists public.repli_renommage_brumes_hydra_mist_20261220 as
select 'catalog_products'::text as table_source, to_jsonb(c) as ligne
from public.catalog_products c
where c.id in ('pr-vapo-hydra-mist-1', 'pr-vapo-hydra-mist-2', 'pr-vapo-hydra-mist-350-ml')
union all
select 'stock_produits', to_jsonb(s)
from public.stock_produits s
where s.data->>'catalogProductId' in ('pr-vapo-hydra-mist-1', 'pr-vapo-hydra-mist-2', 'pr-vapo-hydra-mist-350-ml');
alter table public.repli_renommage_brumes_hydra_mist_20261220 enable row level security;

with renommage(id, ancien, nouveau) as (values
  ('pr-vapo-hydra-mist-1',        'Vapo Hydra Mist 1',      'La Brume de Poche · Hydra Mist · 100–125 ml'),
  ('pr-vapo-hydra-mist-2',        'Vapo Hydra Mist 2',      'La Brume du Jour · Hydra Mist · 236 ml'),
  ('pr-vapo-hydra-mist-350-ml',   'Vapo Hydra Mist 350 ml', 'La Brume de Maison · Hydra Mist · 472 ml')
)
update public.catalog_products p
   set data = jsonb_set(p.data, '{name}', to_jsonb(r.nouveau), true),
       updated_at = now()
  from renommage r
 where p.id = r.id
   and p.data->>'name' = r.ancien;

with renommage(catalog_id, ancien, nouveau) as (values
  ('pr-vapo-hydra-mist-1',        'Vapo Hydra Mist 1',      'La Brume de Poche · Hydra Mist · 100–125 ml'),
  ('pr-vapo-hydra-mist-2',        'Vapo Hydra Mist 2',      'La Brume du Jour · Hydra Mist · 236 ml'),
  ('pr-vapo-hydra-mist-350-ml',   'Vapo Hydra Mist 350 ml', 'La Brume de Maison · Hydra Mist · 472 ml')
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
 where p.id in ('pr-vapo-hydra-mist-1', 'pr-vapo-hydra-mist-2', 'pr-vapo-hydra-mist-350-ml')
union all
select 'stock', s.id, s.data->>'nom', null, null, null
  from public.stock_produits s
 where s.data->>'catalogProductId' in ('pr-vapo-hydra-mist-1', 'pr-vapo-hydra-mist-2', 'pr-vapo-hydra-mist-350-ml')
 order by source, id;
