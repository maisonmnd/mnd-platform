-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — LE CHEVEU LIBRE, RESSERRÉ (2026-12-07)
--
-- « Resserre, déplace les tresses dans COIFFER » (Yéman), après la liste de ce
-- qu'une tête « cheveu libre » voyait : COIFFER · Les Couronnes Tressées
-- (stu-a, le Studio, visible du site) était VIDE, les deux fiches de tresses
-- vivaient dans « Les tresses, par Hermine » (4z5icbhka0, masquée du site) ;
-- et le plateau technique laissait passer quinze prestations qui ne parlent
-- qu'aux locks.
--
-- Deux gestes :
--   1. Toutes les fiches de 4z5icbhka0 (les deux tresses, et la ligne de mèches
--      retirée) passent dans stu-a. La catégorie 4z5icbhka0 reste, vide : rien
--      n'est effacé.
--   2. `reserveLocks: true` sur les quinze fiches du plateau qui ne parlent
--      qu'aux locks : les trois Protocoles Post-Couleur, VÈKPÈ™ L'Essai,
--      l'Option Nuage, les Portes closes de la Création et de la Réparation,
--      les cinq Kids de la reprise et de la création, les trois séances de
--      L'INITIÉE. Le drapeau se lit et se change au Catalogue (« Réservée aux
--      têtes à locks »).
--
-- GARDE : un repli d'abord. Rejouable sans rien changer de plus.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Le repli ──────────────────────────────────────────────────────────
create table if not exists public.repli_catalog_services_20261207_cheveu_libre as
  select * from public.catalog_services;
-- La RLS, comme sur tout repli (oubliée au premier passage du 7 déc. 21:58Z, posée au second : le fichier est rejouable).
alter table public.repli_catalog_services_20261207_cheveu_libre enable row level security;

-- ── 1. Les tresses dans COIFFER ───────────────────────────────────────
update public.catalog_services
set data = data || jsonb_build_object('categoryId', 'stu-a')
where data->>'categoryId' = '4z5icbhka0';

-- ── 2. Locks seulement, sur le plateau ────────────────────────────────
update public.catalog_services
set data = data || jsonb_build_object('reserveLocks', true)
where id in (
  'sv-plt-60-pc-c', 'sv-plt-60-pc-m', 'sv-plt-60-pc-l',
  'sv-sup-30', 'sv-sup-50',
  'sv-souv-crea', 'sv-souv-rep',
  'sv-kids-sinsin', 'sv-kids-retouche', 'sv-kids-vekpe', 'sv-kids-naissance', 'sv-kids-rituel',
  'sv-aca-ini-dec', 'sv-aca-ini-res', 'sv-aca-ini-aut'
)
and coalesce((data->>'reserveLocks')::boolean, false) is distinct from true;

-- ── Ce que ça donne ───────────────────────────────────────────────────
select 'coiffer' as quoi, count(*) as n from public.catalog_services where data->>'categoryId' = 'stu-a'
union all
select 'hermine', count(*) from public.catalog_services where data->>'categoryId' = '4z5icbhka0'
union all
select 'locks seulement', count(*) from public.catalog_services where (data->>'reserveLocks')::boolean is true;
