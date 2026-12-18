-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — RUBIS, LOT 4b : LES TROIS PRIX DE YÉMAN EN FICHES DU CATALOGUE
-- (18 décembre 2026)
--
-- « 15000 et 10000 c'est bon, mais donne moi la possibilité de changer au
-- besoin », « 13 500 c'est bon » (Yéman, 17 décembre). Jusqu'ici ces trois prix
-- vivaient dans le code de la consultation (`PRIX_PROPRES_DE_RUBIS`). Ils
-- deviennent trois fiches du Catalogue, que la direction change au Catalogue
-- ou depuis la consultation (« Garder pour toutes ») :
--
--   sv-opt-vol  OPT·VOL  Cheveux volumineux          15 000 F
--   sv-opt-fin  OPT·FIN  Cheveux fins                10 000 F
--   sv-nat-for  NAT·FOR  Cheveux naturels · forfait  13 500 F  (moins d'un paquet)
--
-- Rangées dans `sup` (les suppléments), catégorie déjà masquée du site
-- (`mnd_vitrine_config.siteMasques`). `consultationAvant` : elles ne se
-- réservent ni sur WhatsApp ni sur Ma Couronne, elles naissent d'une
-- consultation. Durée 0 : elles n'allongent pas la séance (comme l'Option
-- Nuage), comme avant. Prix fixe, quelle que soit la longueur.
--
-- Vérifié avant d'écrire (18 décembre) : aucune fiche ne porte ces codes ni ces
-- identifiants ; le document `mnd_rubis_prix` n'a jamais été écrit en base.
--
-- Rejouable : une fiche déjà là n'est pas touchée (son prix a pu changer).
-- Retour en arrière : supprimer ces trois identifiants, si aucun rendez-vous,
-- aucune facture ni aucun devis ne les porte.
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.catalog_services (id, branch_id, data)
select v.id, null, v.data
  from (values
    ('sv-opt-vol', jsonb_build_object(
      'id', 'sv-opt-vol', 'code', 'OPT·VOL', 'name', 'Cheveux volumineux',
      'enClair', 'travail des cheveux volumineux',
      'categoryId', 'sup', 'order', 104, 'master', '', 'palier', 'Fondation',
      'priceXof', 15000, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true)),
    ('sv-opt-fin', jsonb_build_object(
      'id', 'sv-opt-fin', 'code', 'OPT·FIN', 'name', 'Cheveux fins',
      'enClair', 'travail adapté aux cheveux fins',
      'categoryId', 'sup', 'order', 105, 'master', '', 'palier', 'Fondation',
      'priceXof', 10000, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true)),
    ('sv-nat-for', jsonb_build_object(
      'id', 'sv-nat-for', 'code', 'NAT·FOR', 'name', 'Cheveux naturels · forfait',
      'enClair', 'Cheveux naturels',
      'categoryId', 'sup', 'order', 106, 'master', '', 'palier', 'Fondation',
      'priceXof', 13500, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true))
  ) as v(id, data)
 where not exists (
   select 1 from public.catalog_services c
    where c.id = v.id or c.data->>'code' = v.data->>'code'
 );

-- Ce qui est en base après passage : trois lignes, à ces prix.
select id, data->>'code' as code, data->>'name' as nom,
       (data->>'priceXof')::int as prix, data->>'categoryId' as categorie,
       data->>'consultationAvant' as consultation_avant
  from public.catalog_services
 where id in ('sv-opt-vol', 'sv-opt-fin', 'sv-nat-for')
 order by (data->>'order')::int;
