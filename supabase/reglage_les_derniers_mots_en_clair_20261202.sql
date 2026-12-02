-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — LES DERNIERS MOTS EN CLAIR (2026-12-02)
--
-- « Complète les mots en clair des 26 soins qui manquent » (Yéman).
--
-- Le 25 novembre, 87 prestations avaient reçu leurs mots en clair
-- (reglage_les_prestations_en_clair_20261125.sql, passé, ne pas le relancer).
-- Les 19 soins actifs restants avaient été laissés au nom seul, « leur nom le
-- dit déjà ». Le 1er décembre, les mots en clair sont arrivés au Trône : là,
-- un soin sans ses mots reste un nom à deviner (« Option Nuage »,
-- « Contour & Finitions MND », « L’Épure »).
--
-- 26 prestations : les 19 actives, et les 7 retirées, que l’historique des
-- rendez-vous et des factures nomme encore. Mots écrits d’après leur
-- description au catalogue ; pour les deux qui n’en ont pas, d’après leur
-- fiche de procédure (L’Épure retire les peluches) et le guide des besoins
-- (« Je veux des baby hairs dessinés » mène au Contour & Finitions).
-- Ils se corrigent ensuite au Catalogue, champ « En clair ».
--
-- Le juge nomEtEnClair ne répète jamais des mots que le nom porte déjà ; le
-- nom court (« Option Nuage ») les reçoit, lui.
--
-- GARDE : une prestation qui porte déjà des mots en clair (posés ou corrigés
-- au Catalogue) n’est pas touchée. Un repli d’abord. Rejouable sans rien
-- changer de plus.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Le repli ──────────────────────────────────────────────────────────
create table if not exists public.repli_catalog_services_20261202_en_clair as
  select * from public.catalog_services;
alter table public.repli_catalog_services_20261202_en_clair enable row level security;

-- ── Les mots en clair ─────────────────────────────────────────────────
update public.catalog_services c
   set data = jsonb_set(c.data, '{enClair}', to_jsonb(v.en_clair)),
       updated_at = now()
  from (values
    -- Les 19 actives
    ($t$x1e5usbmzc$t$, $t$soin composé pour vous, sur devis$t$),
    ($t$sv-sup-20-c$t$, $t$retrait de votre coiffure précédente$t$),
    ($t$sv-sup-40$t$, $t$pour les cheveux très longs$t$),
    ($t$sv-sup-50$t$, $t$pose sans nœud à la racine$t$),
    ($t$sv-sup-60$t$, $t$mèches comprises, rien à apporter$t$),
    ($t$sv-plt-70-man-c$t$, $t$soin des mains et vernis$t$),
    ($t$sv-plt-70-ped-c$t$, $t$soin des pieds et vernis$t$),
    ($t$sv-plt-70-par$t$, $t$soin des mains et des pieds, vernis compris$t$),
    ($t$x0ci24g7ya$t$, $t$contours nets et baby hairs dessinés$t$),
    ($t$sv-retouches-post-reprise$t$, $t$reprise du contour et des tempes seulement$t$),
    ($t$sv-venue-gbeji-exp$t$, $t$lavage doux et retouche des racines$t$),
    ($t$cwrt1r54mf$t$, $t$retrait des peluches et des résidus des locks$t$),
    ($t$sv-plt-50-sty-e$t$, $t$chignon, demi-attache ou détaché$t$),
    ($t$sv-plt-50-sty-s$t$, $t$coiffure de sortie travaillée, longue tenue$t$),
    ($t$sv-plt-50-eve-c$t$, $t$attaché sophistiqué avec ornement$t$),
    ($t$sv-stu-c-eve-c$t$, $t$chignon ou coiffure de cérémonie$t$),
    ($t$sv-stu-b-cpf-c$t$, $t$coupe des pointes et mise en forme du cheveu naturel$t$),
    ($t$sv-stu-a-lib-moy-dos$t$, $t$longueur jusqu’au milieu du dos$t$),
    ($t$doiqyq0g0m$t$, $t$essai de la Maison, jamais vendu$t$),
    -- Les 7 retirées, pour l’historique
    ($t$aqua-locks-ritual$t$, $t$soin hydratant intense$t$),
    ($t$sv-plt-50-ret-c-c$t$, $t$reprise des contours après une création$t$),
    ($t$sv-stu-a-lib-fin-dos$t$, $t$longueur jusqu’au milieu du dos$t$),
    ($t$sv-stu-a-lib-jum-epa$t$, $t$grosses tresses, longueur épaules$t$),
    ($t$sv-stu-a-van-c$t$, $t$torsades à deux brins$t$),
    ($t$sv-stu-a-nat-m$t$, $t$nattes tressées en couronne$t$),
    ($t$sv-meches-fulani-braids$t$, $t$mèches achetées pour les tresses Fulani$t$)
  ) as v(id, en_clair)
 where c.id = v.id
   and coalesce(c.data->>'enClair', '') = '';

-- ── Ce qui est posé ───────────────────────────────────────────────────
select count(*) filter (where coalesce(data->>'enClair', '') <> '') as en_clair,
       count(*) as prestations
  from public.catalog_services;
