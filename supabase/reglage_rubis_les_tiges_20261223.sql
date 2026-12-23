-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — LES TIGES : CINQ SERVICES AU CATALOGUE (23 décembre 2026)
--
-- « il y a une forme d'uniformisation de la tige qu'elle a ramenée que nous
-- devons calculer sur le prix, et ensuite le service de la fixation de la tige
-- qui est gratuit » ; « aussi le service de création de la tige, pour l'avenir »
-- ; « il faut prévoir 3 tailles : court, mi-long et long » (Yéman, 23 décembre 2026).
--
--   sv-opt-uni  OPT·UNI  Uniformisation des tiges   500 F LA TIGE (Yéman, « 500F la tige »)
--   sv-opt-tig-c  OPT·TIG·C  Création des tiges courtes   prix PAR TIGE, à poser
--   sv-opt-tig-m  OPT·TIG·M  Création des tiges mi-longues   prix PAR TIGE, à poser
--   sv-opt-tig-l  OPT·TIG·L  Création des tiges longues   prix PAR TIGE, à poser
--   sv-opt-fix  OPT·FIX  Fixation des tiges         0 F, avec l'uniformisation
--
-- LES TROIS PRIX DE LA CRÉATION SONT À ZÉRO EXPRÈS : la direction ne les a pas
-- encore donnés. Zéro veut dire « à poser » : la consultation refuse d'aller aux
-- propositions tant qu'il manque. Ils se posent depuis la consultation
-- (« Garder pour toutes ») ou au Catalogue.
--
-- Au tarif au lock (`tarifMode` lock) : une tige par lock, le Carnet et la
-- Caisse comptent alors le même total que le devis. Rangées dans `sup`,
-- `consultationAvant` : elles ne se réservent ni sur WhatsApp ni sur Ma Couronne.
--
-- Rejouable : une fiche déjà là n'est pas touchée (son prix a pu changer).
-- Retour en arrière : supprimer ces cinq identifiants, si aucun rendez-vous,
-- aucune facture ni aucun devis ne les porte.
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.catalog_services (id, branch_id, data)
select v.id, null, v.data
  from (values
    ('sv-opt-uni', jsonb_build_object(
      'id', 'sv-opt-uni', 'code', 'OPT·UNI', 'name', 'Uniformisation des tiges',
      'enClair', 'uniformisation de vos tiges',
      'categoryId', 'sup', 'order', 107, 'master', '', 'palier', 'Fondation',
      'priceXof', 500, 'priceMode', 'fixe', 'hidePrice', false, 'tarifMode', 'lock', 'ratePerLock', 500,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true)),
    ('sv-opt-tig-c', jsonb_build_object(
      'id', 'sv-opt-tig-c', 'code', 'OPT·TIG·C', 'name', 'Création des tiges courtes',
      'enClair', 'création de vos tiges courtes',
      'categoryId', 'sup', 'order', 108, 'master', '', 'palier', 'Fondation',
      'priceXof', 0, 'priceMode', 'fixe', 'hidePrice', false, 'tarifMode', 'lock', 'ratePerLock', 0,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true)),
    ('sv-opt-tig-m', jsonb_build_object(
      'id', 'sv-opt-tig-m', 'code', 'OPT·TIG·M', 'name', 'Création des tiges mi-longues',
      'enClair', 'création de vos tiges mi-longues',
      'categoryId', 'sup', 'order', 109, 'master', '', 'palier', 'Fondation',
      'priceXof', 0, 'priceMode', 'fixe', 'hidePrice', false, 'tarifMode', 'lock', 'ratePerLock', 0,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true)),
    ('sv-opt-tig-l', jsonb_build_object(
      'id', 'sv-opt-tig-l', 'code', 'OPT·TIG·L', 'name', 'Création des tiges longues',
      'enClair', 'création de vos tiges longues',
      'categoryId', 'sup', 'order', 110, 'master', '', 'palier', 'Fondation',
      'priceXof', 0, 'priceMode', 'fixe', 'hidePrice', false, 'tarifMode', 'lock', 'ratePerLock', 0,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true)),
    ('sv-opt-fix', jsonb_build_object(
      'id', 'sv-opt-fix', 'code', 'OPT·FIX', 'name', 'Fixation des tiges',
      'enClair', 'fixation de vos tiges',
      'categoryId', 'sup', 'order', 111, 'master', '', 'palier', 'Fondation',
      'priceXof', 0, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0, 'consultationAvant', true))
  ) as v(id, data)
 where not exists (
   select 1 from public.catalog_services c
    where c.id = v.id or c.data->>'code' = v.data->>'code'
 );

-- Ce qui est en base après passage : cinq lignes.
select id, data->>'code' as code, data->>'name' as nom,
       (data->>'priceXof')::int as prix, data->>'tarifMode' as tarif
  from public.catalog_services
 where id in ('sv-opt-uni', 'sv-opt-tig-c', 'sv-opt-tig-m', 'sv-opt-tig-l', 'sv-opt-fix')
 order by (data->>'order')::int;
