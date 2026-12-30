-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — MÈCHES ET EXTENSIONS : QUATRE FICHES AU CATALOGUE (30 décembre 2026)
--
-- « Crée-moi des rubriques dans mon catalogue de pose de mèches ou extensions :
-- achat mèche avec ses catégories 6000, 8000, 10000 et notre main-d'œuvre pour
-- la pose cheveux 6000. Donne de vrais noms faciles à comprendre. » (Yéman)
--
-- Rangées dans STU·A COIFFER (le Studio, le cheveu libre), où vivait déjà
-- « Mèches · Fulani Braids · achat » (archivée). Trois achats de mèches, par
-- gamme, et la pose seule :
--
--   sv-stu-a-mch-ach-c  STU·A·MCH·ACH·C  Achat de mèches · Classiques            6 000 F
--   sv-stu-a-mch-ach-s  STU·A·MCH·ACH·S  Achat de mèches · Qualité supérieure    8 000 F
--   sv-stu-a-mch-ach-h  STU·A·MCH·ACH·H  Achat de mèches · Haut de gamme        10 000 F
--   sv-stu-a-mch-pose   STU·A·MCH·POSE   Pose de mèches ou d'extensions · Main-d'œuvre  6 000 F
--
-- Les achats ne prennent pas de temps au fauteuil (durée 0) : ils s'ajoutent à
-- la pose. La pose compte trois heures. Aucune n'est réservée aux têtes à
-- locks : une cliente au cheveu libre les voit. Les noms se changent au
-- Catalogue du Trône, comme toute fiche.
--
-- Rejouable : une fiche déjà là (même identifiant ou même code) n'est pas
-- touchée. Retour en arrière : archiver les quatre fiches au Catalogue
-- (jamais les supprimer si un rendez-vous ou une facture les porte).
-- ═══════════════════════════════════════════════════════════════════════════

insert into public.catalog_services (id, branch_id, data)
select v.id, null, v.data
  from (values
    ('sv-stu-a-mch-ach-c', jsonb_build_object(
      'id', 'sv-stu-a-mch-ach-c', 'code', 'STU·A·MCH·ACH·C', 'name', 'Achat de mèches · Classiques',
      'enClair', 'mèches classiques, fournies par la Maison',
      'description', 'Les mèches de votre coiffure, choisies et fournies par la Maison : la gamme classique. S’ajoute à la pose.',
      'categoryId', 'stu-a', 'order', 117, 'master', '', 'palier', 'Fondation',
      'priceXof', 6000, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0)),
    ('sv-stu-a-mch-ach-s', jsonb_build_object(
      'id', 'sv-stu-a-mch-ach-s', 'code', 'STU·A·MCH·ACH·S', 'name', 'Achat de mèches · Qualité supérieure',
      'enClair', 'mèches de qualité supérieure, fournies par la Maison',
      'description', 'Les mèches de votre coiffure, choisies et fournies par la Maison : la gamme de qualité supérieure, plus douce et plus durable. S’ajoute à la pose.',
      'categoryId', 'stu-a', 'order', 118, 'master', '', 'palier', 'Fondation',
      'priceXof', 8000, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0)),
    ('sv-stu-a-mch-ach-h', jsonb_build_object(
      'id', 'sv-stu-a-mch-ach-h', 'code', 'STU·A·MCH·ACH·H', 'name', 'Achat de mèches · Haut de gamme',
      'enClair', 'mèches haut de gamme, fournies par la Maison',
      'description', 'Les mèches de votre coiffure, choisies et fournies par la Maison : le haut de gamme, le plus naturel au toucher et au regard. S’ajoute à la pose.',
      'categoryId', 'stu-a', 'order', 119, 'master', '', 'palier', 'Fondation',
      'priceXof', 10000, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 0)),
    ('sv-stu-a-mch-pose', jsonb_build_object(
      'id', 'sv-stu-a-mch-pose', 'code', 'STU·A·MCH·POSE', 'name', 'Pose de mèches ou d’extensions · Main-d’œuvre',
      'enClair', 'la pose de vos mèches ou extensions, main-d’œuvre seule',
      'description', 'Le geste de la Maison : la pose de vos mèches ou de vos extensions, main-d’œuvre seule. Les mèches s’ajoutent, fournies par la Maison ou apportées par vous.',
      'categoryId', 'stu-a', 'order', 120, 'master', '', 'palier', 'Fondation',
      'priceXof', 6000, 'priceMode', 'fixe', 'hidePrice', false,
      'sessions', 1, 'durationMin', 180))
  ) as v(id, data)
 where not exists (
   select 1 from public.catalog_services c
    where c.id = v.id or c.data->>'code' = v.data->>'code'
 );

-- Ce qui est en base après passage : quatre lignes.
select id, data->>'code' as code, data->>'name' as nom,
       (data->>'priceXof')::int as prix, (data->>'durationMin')::int as minutes
  from public.catalog_services
 where id in ('sv-stu-a-mch-ach-c', 'sv-stu-a-mch-ach-s', 'sv-stu-a-mch-ach-h', 'sv-stu-a-mch-pose')
 order by (data->>'order')::int;
