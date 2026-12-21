-- ══ LES QUATRE REVENTES SANS FICHE DE VENTE — 21 décembre 2026 ════════════
-- « Met un prix de 5000F pour chacun je modifierais plus tard » (Yéman,
-- 21 décembre 2026).
--
-- Les quatre articles de revente qui n’étaient pas encore proposés à la Caisse
-- reçoivent un prix de vente provisoire de 5 000 F :
--
--   Shampooing colorant noir Dexe, boîte   → nouvelle fiche, 5 000 F
--   Huile de Baobab                        → nouvelle fiche, 5 000 F
--   Huile parfumée L’uôdais Luxurious 250 ml → nouvelle fiche, 5 000 F
--   Recharge Spray (PRD-REV-18, sans fiche) → rattachée à « Recharge Spray »
--                                             (ypz4xlx087), dont le prix passe
--                                             de 6 000 à 5 000 F
--
-- La recharge est rattachée à l’ancienne fiche de même nom plutôt que de
-- créer une troisième recharge au catalogue. La nouvelle « La Recharge de la
-- Brume · Hydra Mist » garde son prix de 2 000 F : elle n’est pas touchée.
-- Les noms des articles ne changent pas ici : les propositions de noms restent
-- à valider. Les trois nouvelles fiches prennent le nom du stock d’aujourd’hui.
--
-- Les stocks ne sont pas inventés : le champ `stock` de chaque fiche de la
-- Gamme est recalculé depuis les mouvements des fiches de stock rattachées.
-- Rejouable : un produit déjà créé n’est pas recréé, un lien déjà posé ne
-- change pas, et le prix de l’ancienne recharge n’est baissé que s’il est
-- encore à 6 000 F. La copie de repli garde les lignes d’avant.

create table if not exists public.repli_revente_5000_20261221 as
select 'catalog_products'::text as table_source, to_jsonb(c) as ligne
from public.catalog_products c
where c.id = 'ypz4xlx087'
union all
select 'stock_produits', to_jsonb(s)
from public.stock_produits s
where s.id in ('stk-dlddosh2dk', 'stk-s506pdpbjd', 'stk-namp7phq6t', 'stk-pj7yn78cq8');
alter table public.repli_revente_5000_20261221 enable row level security;

insert into public.catalog_products (id, branch_id, data, updated_at)
values
  (
    'pr-shampooing-colorant-noir-dexe', null,
    jsonb_build_object(
      'id', 'pr-shampooing-colorant-noir-dexe',
      'name', 'Shampooing colorant noir Dexe, boîte',
      'order', 1011,
      'stock', 2,
      'priceXof', 5000,
      'categoryId', 'home-rituals'
    ),
    now()
  ),
  (
    'pr-huile-de-baobab', null,
    jsonb_build_object(
      'id', 'pr-huile-de-baobab',
      'name', 'Huile de Baobab',
      'order', 1012,
      'stock', 4,
      'priceXof', 5000,
      'categoryId', 'home-rituals'
    ),
    now()
  ),
  (
    'pr-huile-parfumee-luodais-luxurious-250-ml', null,
    jsonb_build_object(
      'id', 'pr-huile-parfumee-luodais-luxurious-250-ml',
      'name', 'Huile parfumée L’uôdais Luxurious 250 ml',
      'order', 1013,
      'stock', 1,
      'priceXof', 5000,
      'categoryId', 'home-rituals'
    ),
    now()
  )
on conflict (id) do nothing;

update public.stock_produits s
   set data = jsonb_set(s.data, '{catalogProductId}', to_jsonb(v.catalog_id), true),
       updated_at = now()
  from (values
    ('stk-dlddosh2dk', 'pr-shampooing-colorant-noir-dexe'),
    ('stk-s506pdpbjd', 'pr-huile-de-baobab'),
    ('stk-namp7phq6t', 'pr-huile-parfumee-luodais-luxurious-250-ml'),
    ('stk-pj7yn78cq8', 'ypz4xlx087')
  ) as v(stock_id, catalog_id)
 where s.id = v.stock_id
   and s.data->>'catalogProductId' is null;

update public.catalog_products c
   set data = jsonb_set(c.data, '{priceXof}', '5000'::jsonb, true),
       updated_at = now()
 where c.id = 'ypz4xlx087'
   and c.data->>'priceXof' = '6000';

with stocks as (
  select s.data->>'catalogProductId' as produit_id,
         sum((m.data->>'quantite')::numeric) as stock
    from public.stock_produits s
    join public.stock_mouvements m on m.data->>'produitId' = s.id
   where s.data->>'catalogProductId' in (
     'pr-shampooing-colorant-noir-dexe',
     'pr-huile-de-baobab',
     'pr-huile-parfumee-luodais-luxurious-250-ml',
     'ypz4xlx087'
   )
   group by 1
)
update public.catalog_products c
   set data = jsonb_set(c.data, '{stock}', to_jsonb(stocks.stock), true),
       updated_at = now()
  from stocks
 where c.id = stocks.produit_id;

select 'catalogue' as source, c.id,
       c.data->>'name' as nom,
       c.data->>'priceXof' as prix,
       c.data->>'stock' as stock,
       c.data->>'order' as ordre
  from public.catalog_products c
 where c.id in (
   'pr-shampooing-colorant-noir-dexe',
   'pr-huile-de-baobab',
   'pr-huile-parfumee-luodais-luxurious-250-ml',
   'ypz4xlx087',
   'pr-zvu01kc65r'
 )
union all
select 'stock', s.id, s.data->>'nom', null, null, s.data->>'catalogProductId'
  from public.stock_produits s
 where s.id in ('stk-dlddosh2dk', 'stk-s506pdpbjd', 'stk-namp7phq6t', 'stk-pj7yn78cq8')
 order by source, id;
