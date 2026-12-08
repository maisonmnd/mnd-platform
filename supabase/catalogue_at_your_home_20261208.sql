-- MAISON MND AT YOUR HOME — 8 décembre 2026, demande de Yéman : « Créer le
-- service à domicile du style Maison MND at your home. Les frais de
-- déplacement sont de 15 000 F. Construire les services à la carte at your
-- home. » La Maison vient chez la cliente, avec les mêmes prestations à la
-- carte qu'au salon, aux mêmes prix, plus 15 000 F de déplacement.
--
-- Deux lignes :
--   1. la CATÉGORIE « Maison MND at your home » (cat-at-your-home). Une racine
--      du plateau technique, sans maison (commune à l'Atelier et au Studio,
--      comme SOINS ANNEXES ou Prélude), rangée après DROIT DE SERVICE
--      (order 22). `enabled` à FAUX : au Catalogue du Trône, c'est « Masquée
--      du site et de Ma Couronne » ; le Trône (Catalogue, Caisse, fenêtre du
--      rendez-vous) la voit comme les autres. Le site public ne la réserve
--      pas non plus par construction : seuls les ateliers de la Vie, de la
--      Lumière et de la Transformation se réservent en ligne
--      (reservableSurLeSite, place-du-serveur), et une racine du plateau n'en
--      est pas. Le rendez-vous à domicile se pose AU TRÔNE, par
--      l'interrupteur « Chez elle » de la fenêtre du rendez-vous.
--   2. la PRESTATION « Déplacement · Maison MND at your home »
--      (sv-at-your-home-deplacement, HOME·DEP) : 15 000 F fermes, aucune
--      remise d'aucune sorte (sansRemise), zéro minute (elle n'allonge pas la
--      séance), palier Fondation. La fenêtre du rendez-vous la pose dans
--      serviceIds quand « Chez elle » est allumé (shared/at-your-home-pur) ;
--      la facture et la Caisse la lisent comme une ligne ordinaire. Le prix
--      se corrige au Catalogue, comme toute fiche : le code n'en porte qu'un
--      repli (FRAIS_DE_DEPLACEMENT_XOF).
--
-- Le seed du dépôt (catalog-v6.ts, CATEGORIES_SEED) ne porte ni les fiches ni
-- les catégories nées depuis la semence (L'entre-deux, La Transformation, le
-- Forfait Duo Kids) : SQL seul, comme elles.
-- Rejouable : une ligne déjà là n'est jamais réécrite (on conflict do nothing).
-- Repli :
--   delete from public.catalog_services   where id = 'sv-at-your-home-deplacement';
--   delete from public.catalog_categories where id = 'cat-at-your-home';

insert into public.catalog_categories (id, branch_id, data, updated_at)
values ('cat-at-your-home',
        (select c.branch_id from public.catalog_categories c where c.id = 'plt-70' limit 1),
        jsonb_build_object(
          'id', 'cat-at-your-home',
          'fon', 'Maison MND at your home',
          'code', 'HOME',
          'label', 'Maison MND at your home',
          'order', 22,
          'enabled', false
        ),
        now())
on conflict (id) do nothing;

insert into public.catalog_services (id, branch_id, data)
values ('sv-at-your-home-deplacement', null, jsonb_build_object(
  'id', 'sv-at-your-home-deplacement',
  'code', 'HOME·DEP',
  'name', 'Déplacement · Maison MND at your home',
  'enClair', 'la Maison vient chez vous',
  'order', 1,
  'master', '',
  'palier', 'Fondation',
  'archived', false,
  'priceXof', 15000,
  'sessions', 1,
  'hidePrice', false,
  'priceMode', 'fixe',
  'sansRemise', true,
  'categoryId', 'cat-at-your-home',
  'description', 'La Maison vient chez vous, avec les mêmes prestations à la carte qu''au salon, aux mêmes prix. Les frais de déplacement s''ajoutent, une fois par venue.',
  'durationMin', 0))
on conflict (id) do nothing;

select c.id, c.data->>'label' as categorie, c.data->>'enabled' as visible_aux_clientes
from public.catalog_categories c
where c.id = 'cat-at-your-home';

select s.id, s.data->>'name' as nom, s.data->>'enClair' as en_clair, (s.data->>'priceXof')::int as prix_xof, s.data->>'sansRemise' as sans_remise
from public.catalog_services s
where s.id = 'sv-at-your-home-deplacement';
