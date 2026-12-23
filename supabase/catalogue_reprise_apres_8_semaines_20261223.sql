-- DEPUIS QUAND ? — 23 décembre 2026, demande de Yéman : « De quand date votre
-- dernière reprise de racines ? Si elle est entre 6 et 8 semaines, garder le
-- prix dans la base selon le modèle de chacun. Si elle dépasse 8 semaines,
-- appliquer une augmentation tarifaire de 10 000 F sur chaque modèle, sur le
-- prix de la reprise de racines. »
--
-- Une ligne : la PRESTATION « Repousse de plus de 8 semaines » (d'abord née
-- « Reprise après 8 semaines · supplément » le matin même ; Yéman : « les
-- clientes n'aiment pas le mot supplément, ce n'est pas vendeur » ; le fichier
-- REPASSÉ renomme la ligne, sans toucher au reste)
-- (sv-reprise-apres-8-semaines, SUP·41), 10 000 F fermes, zéro minute (elle
-- n'allonge pas la séance), dans « Préparation et options » (sup), à côté du
-- Supplément longueur XXL. C'est le même chemin que le déplacement de « Maison
-- MND at your home » (catalogue_at_your_home_20261208.sql) : une ligne du
-- catalogue, lue partout comme une ligne ordinaire (le Carnet, la Caisse, la
-- facture, Ma Couronne, les messages), sans toucher au moteur des prix.
--
-- QUI LA POSE : la fonction demande-submit, quand la cliente du site a coché
-- une reprise et répondu « plus de 8 semaines » (bloc ⟨depuis-quand⟩,
-- src/shared/depuis-quand-pur.ts). La page du site ne l'envoie jamais. Au
-- Trône, l'équipe peut l'ajouter à la main comme toute fiche, pour une
-- cliente venue par WhatsApp, par Ma Couronne ou au comptoir.
--
-- POURQUOI « sup » : sa racine n'est pas un atelier qui se réserve en ligne
-- (reservableSurLeSite ne lit que La Vie, La Lumière et La Transformation) :
-- la fiche ne se coche donc ni sur le site ni dans Ma Couronne, mais le site
-- lit son prix (son catalogue porte toutes les fiches actives), et le Trône la
-- voit comme les autres. Son nom ne porte pas « SÍNSIN » : estUnSinsin
-- (agenda-pur) et le verrou pose_si_libre reconnaissent un SÍNSIN à son nom.
--
-- Le prix se corrige au Catalogue, comme toute fiche : le code n'en porte
-- qu'un repli (SUPPLEMENT_REPRISE_XOF).
-- Rejouable : une ligne déjà là ne voit changer que son nom et son « en clair »
-- (on conflict do update) ; son prix, s'il a été corrigé au Catalogue, reste.
-- Repli :
--   delete from public.catalog_services where id = 'sv-reprise-apres-8-semaines';

insert into public.catalog_services (id, branch_id, data)
values ('sv-reprise-apres-8-semaines', null, jsonb_build_object(
  'id', 'sv-reprise-apres-8-semaines',
  'code', 'SUP·41',
  'name', 'Repousse de plus de 8 semaines',
  'enClair', 'racines de plus de 8 semaines',
  'order', 105,
  'master', '',
  'palier', 'Fondation',
  'archived', false,
  'priceXof', 10000,
  'sessions', 1,
  'hidePrice', false,
  'priceMode', 'fixe',
  'categoryId', 'sup',
  'description', 'Au-delà de huit semaines depuis la dernière reprise, les racines demandent plus de travail : 10 000 F s''ajoutent à la reprise, quel que soit son modèle. Entre six et huit semaines, le prix de la reprise ne change pas.',
  'durationMin', 0))
on conflict (id) do update
  set data = public.catalog_services.data || jsonb_build_object('name', excluded.data->>'name', 'enClair', excluded.data->>'enClair');

select s.id, s.data->>'code' as code, s.data->>'name' as nom, s.data->>'enClair' as en_clair,
       (s.data->>'priceXof')::int as prix_xof, (s.data->>'durationMin')::int as minutes, s.data->>'categoryId' as categorie
from public.catalog_services s
where s.id = 'sv-reprise-apres-8-semaines';
