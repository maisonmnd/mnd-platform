-- Le Forfait Duo Couronne Cocon · Kids — 7 décembre 2026, demande de Yéman pour
-- deux enfants : « un forfait duo soin et tresses et shampoing et tresses,
-- 2 visites dans le mois. Option : 1 séance shampoing tresse au besoin », puis
-- « la coiffure Couronne Cocon » : la tresse, c'est la coiffure protectrice
-- des MND Kids (`sv-kids-couronne-cocon`), pas les Fulani Braids.
--
-- Deux fiches dans MND Kids, réservées aux enfants :
--   1. la SÉANCE « Shampoing + Couronne Cocon · Kids » : KLƆKLƆ™ Kids et la
--      coiffure Couronne Cocon le même jour. C'est l'option « au besoin » :
--      elle se pose seule, quand il faut.
--   2. le FORFAIT DUO : GBÌGBÌ™ Kids (le soin) et la Couronne Cocon le jour
--      de l'ouverture, puis la séance Shampoing + Couronne Cocon deux semaines
--      après (afterWeeks 2 : le Trône pose ce second rendez-vous au carnet,
--      couvert par le forfait, date à confirmer avec la maman). Une SEULE
--      ligne incluse pour la seconde visite : deux lignes auraient posé deux
--      rendez-vous à la même heure.
--
-- Prix à 0 : un forfait sans prix propre VAUT SA COMPOSITION aux prix de la
-- cliente (shared/pricing, forfaitPriceXof). La Couronne Cocon est à 0 F au
-- catalogue (offerte avec le Rituel Sówà™) : tant qu'elle y reste, la séance
-- vaut 5 000 F et le forfait 10 000 F, les soins seuls. Yéman pose le prix de
-- la coiffure, ou un prix ferme sur chaque fiche, dans Le Trône › Catalogue.
-- Rejouable : une fiche déjà là n'est jamais réécrite.
insert into public.catalog_services (id, branch_id, data)
values ('sv-duo-shampoing-cocon-kids', null, jsonb_build_object(
  'id', 'sv-duo-shampoing-cocon-kids',
  'code', 'KID·DUO·SEA',
  'name', 'Shampoing + Couronne Cocon · Kids · la séance',
  'enClair', 'lavage et coiffure protectrice, enfant',
  'order', 101,
  'master', '',
  'palier', 'Fondation',
  'archived', false,
  'priceXof', 0,
  'sessions', 1,
  'hidePrice', false,
  'priceMode', 'fixe',
  'categoryId', 'cat-mnd-kids',
  'reserveEnfants', true,
  'includes', jsonb_build_array(
    jsonb_build_object('serviceId', 'sv-kids-kloklo'),
    jsonb_build_object('serviceId', 'sv-kids-couronne-cocon')),
  'description', 'Le lavage doux KLƆKLƆ™ Kids, puis la coiffure protectrice Couronne Cocon, le même jour. La séance se prend seule, quand la petite en a besoin.',
  'durationMin', 50))
on conflict (id) do nothing;

insert into public.catalog_services (id, branch_id, data)
values ('sv-forfait-duo-cocon-kids', null, jsonb_build_object(
  'id', 'sv-forfait-duo-cocon-kids',
  'code', 'KID·DUO',
  'name', 'Forfait Duo Couronne Cocon · Kids · 2 visites dans le mois',
  'enClair', 'soin et coiffure protectrice, puis lavage et coiffure deux semaines après, enfant',
  'order', 102,
  'master', '',
  'palier', 'Fondation',
  'archived', false,
  'priceXof', 0,
  'sessions', 1,
  'hidePrice', false,
  'priceMode', 'fixe',
  'categoryId', 'cat-mnd-kids',
  'reserveEnfants', true,
  'includes', jsonb_build_array(
    jsonb_build_object('serviceId', 'sv-kids-gbigbi'),
    jsonb_build_object('serviceId', 'sv-kids-couronne-cocon'),
    jsonb_build_object('serviceId', 'sv-duo-shampoing-cocon-kids', 'afterWeeks', 2)),
  'description', 'Deux visites dans le mois. La première : le soin GBÌGBÌ™ Kids et la coiffure protectrice Couronne Cocon. La seconde, deux semaines après : le lavage et la coiffure. Le second rendez-vous se pose au carnet dès le premier, sa date se confirme avec vous.',
  'durationMin', 40))
on conflict (id) do nothing;

select s.id, s.data->>'name' as nom, s.data->>'enClair' as en_clair, jsonb_array_length(s.data->'includes') as lignes
from public.catalog_services s
where s.id in ('sv-duo-shampoing-cocon-kids', 'sv-forfait-duo-cocon-kids')
order by s.data->>'order';
