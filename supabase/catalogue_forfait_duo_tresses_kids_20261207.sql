-- Le Forfait Duo Tresses · Kids — 7 décembre 2026, demande de Yéman pour deux
-- enfants qui portent des Fulani Braids : « un forfait duo soin et tresses et
-- shampoing et tresses, 2 visites dans le mois. Option : 1 séance shampoing
-- tresse au besoin ».
--
-- Deux fiches, dans « Les tresses, par Hermine » (catégorie masquée du site
-- et de Ma Couronne, comme Fulani Braids · Kids), réservées aux MND Kids :
--   1. la SÉANCE « Shampoing + Tresses · Kids » : KLƆKLƆ™ Kids et Fulani
--      Braids · Kids le même jour. C'est l'option « au besoin » : elle se pose
--      seule, quand il faut.
--   2. le FORFAIT DUO : GBÌGBÌ™ Kids (le soin) et Fulani Braids · Kids le jour
--      de l'ouverture, puis la séance Shampoing + Tresses deux semaines après
--      (afterWeeks 2 : le Trône pose ce second rendez-vous au carnet, couvert
--      par le forfait, date à confirmer avec la maman).
--
-- Prix à 0 : un forfait sans prix propre VAUT SA COMPOSITION aux prix de la
-- cliente (shared/pricing, forfaitPriceXof). Aujourd'hui : séance 15 000 F,
-- forfait 30 000 F, les mèches à part. Yéman change le soin, le délai ou pose
-- une remise dans Le Trône › Catalogue. Rejouable : une fiche déjà là n'est
-- jamais réécrite.
insert into public.catalog_services (id, branch_id, data)
values ('sv-duo-shampoing-tresses-kids', null, jsonb_build_object(
  'id', 'sv-duo-shampoing-tresses-kids',
  'code', 'STU·A·FUL·SEA',
  'name', 'Shampoing + Tresses · Kids · la séance',
  'enClair', 'lavage et tresses Fulani, enfant',
  'order', 109,
  'master', '',
  'palier', 'Fondation',
  'archived', false,
  'priceXof', 0,
  'sessions', 1,
  'hidePrice', false,
  'priceMode', 'fixe',
  'categoryId', '4z5icbhka0',
  'reserveEnfants', true,
  'includes', jsonb_build_array(
    jsonb_build_object('serviceId', 'sv-kids-kloklo'),
    jsonb_build_object('serviceId', 'sv-fulani-braids-kids')),
  'description', 'Le lavage doux KLƆKLƆ™ Kids, puis les tresses Fulani, le même jour. La séance se prend seule, quand la petite en a besoin. Les mèches se vendent à part, au prix de la Maison.',
  'durationMin', 270))
on conflict (id) do nothing;

insert into public.catalog_services (id, branch_id, data)
values ('sv-forfait-duo-tresses-kids', null, jsonb_build_object(
  'id', 'sv-forfait-duo-tresses-kids',
  'code', 'STU·A·FUL·DUO',
  'name', 'Forfait Duo Tresses · Kids · 2 visites dans le mois',
  'enClair', 'soin et tresses, puis lavage et tresses deux semaines après, enfant',
  'order', 110,
  'master', '',
  'palier', 'Fondation',
  'archived', false,
  'priceXof', 0,
  'sessions', 1,
  'hidePrice', false,
  'priceMode', 'fixe',
  'categoryId', '4z5icbhka0',
  'reserveEnfants', true,
  'includes', jsonb_build_array(
    jsonb_build_object('serviceId', 'sv-kids-gbigbi'),
    jsonb_build_object('serviceId', 'sv-fulani-braids-kids'),
    jsonb_build_object('serviceId', 'sv-duo-shampoing-tresses-kids', 'afterWeeks', 2)),
  'description', 'Deux visites dans le mois. La première : le soin GBÌGBÌ™ Kids et les tresses Fulani. La seconde, deux semaines après : le lavage et les tresses. Le second rendez-vous se pose au carnet dès le premier, sa date se confirme avec vous. Les mèches se vendent à part, au prix de la Maison.',
  'durationMin', 260))
on conflict (id) do nothing;

select s.id, s.data->>'name' as nom, s.data->>'enClair' as en_clair, jsonb_array_length(s.data->'includes') as lignes
from public.catalog_services s
where s.id in ('sv-duo-shampoing-tresses-kids', 'sv-forfait-duo-tresses-kids')
order by s.data->>'order';
