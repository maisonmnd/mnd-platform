-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0269 · LA GAMME SORT DU STOCK · 1er décembre 2026
--
-- À jouer APRÈS 0269, d'un seul tenant. Tout est ANNULÉ par l'exception
-- finale : aucune ligne ne reste, aucune trace, rien ne se dit en direct
-- (une transaction annulée ne s'annonce pas). Aucun argent réel, aucun nom :
-- deux produits, une fiche, des pièces FICTIVES (`essai-0269-…`), posés puis
-- effacés avec tout le reste, sur les vraies tables et leurs vrais
-- déclencheurs.
--
--   1. une pièce porte deux produits pris sur la page « Régler » ; elle passe
--      « payée » : le premier (sans fiche) reçoit sa fiche `stk-g-…`, son
--      stock de départ (le compteur, 5) et sa sortie (−1) ; le second (sa
--      fiche, 6 en rayon) sort de 2 ; les deux miroirs tombent à 4 ;
--   2. la pièce réécrite, toujours payée : rien de plus ;
--   3. la pièce repasse « envoyée » puis « payée » : rien de plus ;
--   4. une pièce dont le comptoir a déjà sorti le produit (sous son numéro,
--      un autre identifiant) passe « payée » : rien de plus ;
--   5. une commande de la Boutique payée : rien (elle sort à la remise) ;
--   6. les droits : ni anon ni l'équipe n'appellent la sortie.
-- La réponse tient en une phrase : « TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  b       text;
  manque  text[] := array[]::text[];
  n       integer;
  q       numeric;
begin
  if to_regprocedure('public.sors_la_gamme_de_la_piece(text, text, jsonb)') is null then
    raise exception 'ESSAI 0269 : NE TIENT PAS, la sortie n''est pas posée (passez 0269 d''abord)';
  end if;
  -- Le serveur écrit (comme `verse_sur_la_piece`) : une pièce « payée » passe les gardes.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  b := coalesce((select id from public.branches order by id limit 1), 'essai-0269-maison');

  insert into public.catalog_products (id, branch_id, data) values
    ('essai-0269-p1', b, jsonb_build_object('id', 'essai-0269-p1', 'name', 'Essai 0269 un', 'priceXof', 1000, 'stock', 5, 'categoryId', 'home-rituals', 'order', 999)),
    ('essai-0269-p2', b, jsonb_build_object('id', 'essai-0269-p2', 'name', 'Essai 0269 deux', 'priceXof', 1000, 'stock', 6, 'categoryId', 'home-rituals', 'order', 999));
  insert into public.stock_produits (id, branch_id, data) values
    ('essai-0269-f2', b, jsonb_build_object('id', 'essai-0269-f2', 'branchId', b, 'code', 'ESSAI-0269', 'nom', 'Essai 0269 deux', 'famille', 'revente',
      'unite', 'pièce', 'prixAchatXof', 0, 'seuilAlerte', 3, 'stockCible', 6, 'actif', true, 'catalogProductId', 'essai-0269-p2'));
  insert into public.stock_mouvements (id, branch_id, data) values
    ('essai-0269-m2', b, jsonb_build_object('id', 'essai-0269-m2', 'branchId', b, 'date', '2026-12-01', 'type', 'ajustement', 'produitId', 'essai-0269-f2', 'quantite', 6));
  insert into public.invoices (id, branch_id, data) values ('essai-0269-i1', b, jsonb_build_object(
    'id', 'essai-0269-i1', 'branchId', b, 'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-0269-1', 'date', '2026-12-01',
    'lines', jsonb_build_array(
      jsonb_build_object('id', 'l1', 'label', 'Rituel', 'qty', 1, 'unitXof', 10000, 'discountPct', 0),
      jsonb_build_object('id', 'gam-essai-0269-p1', 'label', 'Essai 0269 un', 'qty', 1, 'unitXof', 1000, 'discountPct', 0, 'produitId', 'essai-0269-p1'),
      jsonb_build_object('id', 'gam-essai-0269-p2', 'label', 'Essai 0269 deux', 'qty', 2, 'unitXof', 1000, 'discountPct', 0, 'produitId', 'essai-0269-p2')),
    'globalDiscountPct', 0, 'payments', '[]'::jsonb));

  -- 1. Réglée.
  update public.invoices set data = data || '{"status":"payée"}'::jsonb where id = 'essai-0269-i1';
  if not exists (select 1 from public.stock_produits where id = 'stk-g-essai-0269-p1' and data ->> 'catalogProductId' = 'essai-0269-p1' and data -> 'actif' = 'true'::jsonb) then
    manque := manque || '1 : le produit sans fiche n''a pas reçu la sienne'::text;
  end if;
  if (select (data ->> 'quantite')::numeric from public.stock_mouvements where id = 'mvt-ini-essai-0269-p1') is distinct from 5 then
    manque := manque || '1 : le stock de départ n''est pas le compteur'::text;
  end if;
  if (select (data ->> 'quantite')::numeric from public.stock_mouvements where id = 'mvt-v-essai-0269-i1-essai-0269-p1') is distinct from -1
     or (select data ->> 'reference' from public.stock_mouvements where id = 'mvt-v-essai-0269-i1-essai-0269-p1') is distinct from 'ESSAI-0269-1' then
    manque := manque || '1 : le premier produit n''est pas sorti une fois, sous le numéro de la pièce'::text;
  end if;
  if (select (data ->> 'quantite')::numeric from public.stock_mouvements where id = 'mvt-v-essai-0269-i1-essai-0269-p2') is distinct from -2
     or (select data ->> 'produitId' from public.stock_mouvements where id = 'mvt-v-essai-0269-i1-essai-0269-p2') is distinct from 'essai-0269-f2' then
    manque := manque || '1 : le second produit n''est pas sorti de 2 sur sa fiche'::text;
  end if;
  if (select (data ->> 'stock')::numeric from public.catalog_products where id = 'essai-0269-p1') is distinct from 4
     or (select (data ->> 'stock')::numeric from public.catalog_products where id = 'essai-0269-p2') is distinct from 4 then
    manque := manque || '1 : le miroir de la vitrine ne suit pas'::text;
  end if;

  -- 2 et 3. Réécrite, puis repassée « envoyée » et « payée ».
  update public.invoices set data = data || '{"note":"essai"}'::jsonb where id = 'essai-0269-i1';
  update public.invoices set data = data || '{"status":"envoyée"}'::jsonb where id = 'essai-0269-i1';
  update public.invoices set data = data || '{"status":"payée"}'::jsonb where id = 'essai-0269-i1';
  select count(*) into n from public.stock_mouvements where data ->> 'reference' = 'ESSAI-0269-1';
  if n <> 2 then manque := manque || ('2-3 : ' || n || ' sorties sous la pièce au lieu de 2'); end if;

  -- 4. Le comptoir a déjà sorti le produit, sous un autre identifiant.
  insert into public.stock_mouvements (id, branch_id, data) values
    ('essai-0269-m-comptoir', b, jsonb_build_object('id', 'essai-0269-m-comptoir', 'branchId', b, 'date', '2026-12-01', 'type', 'sortie_vente',
      'produitId', 'essai-0269-f2', 'quantite', -1, 'reference', 'ESSAI-0269-2'));
  insert into public.invoices (id, branch_id, data) values ('essai-0269-i2', b, jsonb_build_object(
    'id', 'essai-0269-i2', 'branchId', b, 'kind', 'facture', 'status', 'payée', 'number', 'ESSAI-0269-2', 'date', '2026-12-01',
    'lines', jsonb_build_array(jsonb_build_object('id', 'x', 'label', 'Essai 0269 deux', 'qty', 1, 'unitXof', 1000, 'discountPct', 0, 'produitId', 'essai-0269-p2')),
    'globalDiscountPct', 0, 'payments', jsonb_build_array(jsonb_build_object('id', 'v', 'amountXof', 1000))));
  select count(*) into n from public.stock_mouvements where data ->> 'reference' = 'ESSAI-0269-2';
  if n <> 1 then manque := manque || '4 : la sortie du comptoir a été doublée'::text; end if;

  -- 5. La Boutique sort à la remise.
  insert into public.invoices (id, branch_id, data) values ('essai-0269-i3', b, jsonb_build_object(
    'id', 'essai-0269-i3', 'branchId', b, 'kind', 'facture', 'status', 'payée', 'number', 'ESSAI-0269-3', 'date', '2026-12-01',
    'boutique', jsonb_build_object('origine', 'couronne', 'remise', 'retrait', 'paiement', 'kkiapay', 'totalXof', 1000, 'creeLe', now()),
    'lines', jsonb_build_array(jsonb_build_object('id', 'x', 'label', 'Essai 0269 deux', 'qty', 1, 'unitXof', 1000, 'discountPct', 0, 'produitId', 'essai-0269-p2')),
    'globalDiscountPct', 0));
  if exists (select 1 from public.stock_mouvements where data ->> 'reference' = 'ESSAI-0269-3') then
    manque := manque || '5 : une commande de la Boutique est sortie au paiement'::text;
  end if;
  select coalesce(sum((data ->> 'quantite')::numeric), 0) into q from public.stock_mouvements where data ->> 'produitId' = 'essai-0269-f2';
  if q <> 3 then manque := manque || ('5 : la fiche du second produit tient ' || q || ' au lieu de 3'); end if;

  -- 6. Les droits.
  if has_function_privilege('anon', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute') then
    manque := manque || '6 : la sortie est ouverte au dehors'::text;
  end if;

  raise exception 'ESSAI 0269 : %. Tout est annule.',
    case when cardinality(manque) = 0 then 'TIENT' else 'NE TIENT PAS : ' || array_to_string(manque, ' ; ') end;
end $$;
