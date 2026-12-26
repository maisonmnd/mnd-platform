-- ═══════════════════════════════════════
-- 0306 · LA FÊTE DE COURONNE ET LES RAPPELS D'ÉCHÉANCE : LEURS RÉVEILS — 26 décembre 2026
--
-- « Construis [...] le choix d'ouvrir ou non la fête de couronne et les
-- rappels d'échéance » (Yéman, 26 décembre 2026). Les deux fonctions
-- (`fete-de-couronne`, `rappels-d-echeance`) sont en ligne depuis le
-- 25 décembre, sans réveil. Ce fichier pose leurs réveils ; le CHOIX, lui,
-- vit au Trône : `mnd_settings.feteDeCouronne.actif` et
-- `mnd_settings.rappelsDEcheance.actif` (Conversations › Réglages), relus
-- par chaque fonction à chaque passage, FERMÉS tant que la direction ne les
-- ouvre pas. Sans modèle Meta nommé par son secret, rien ne part non plus.
--
-- CE QU'IL POSE :
--   1. le réveil de la fête de couronne, à 09:10 et 13:10 UTC (10 h 10 et
--      14 h 10 à Cotonou, sans heure d'été) : la fête part à partir de 10 h,
--      un réveil manqué se rattrape dans les trois jours ;
--   2. le réveil des rappels d'échéance, toutes les trente minutes de 08:00
--      à 18:30 UTC (9 h à 19 h 30 à Cotonou) : le rappel de la veille part à
--      partir de 10 h, l'annonce du prix revu à toute heure du passage.
--
-- Chaque réveil appelle la fonction avec la clé de service du coffre
-- (`appelle_fonction_edge`, 0069) : c'est la clé que la fonction exige.
-- Rejouable : un ancien réveil du même nom est retiré d'abord.
-- ═══════════════════════════════════════

-- ── 1. LA FÊTE DE COURONNE ────────────────────────────────────────
select cron.unschedule(jobid) from cron.job where jobname = 'fete-de-couronne';
select cron.schedule('fete-de-couronne', '10 9,13 * * *',
  $$select public.appelle_fonction_edge('fete-de-couronne', '{"source":"cron"}'::jsonb);$$);

-- ── 2. LES RAPPELS D'ÉCHÉANCE ─────────────────────────────────────
select cron.unschedule(jobid) from cron.job where jobname = 'rappels-d-echeance';
select cron.schedule('rappels-d-echeance', '0,30 8-18 * * *',
  $$select public.appelle_fonction_edge('rappels-d-echeance', '{"source":"cron"}'::jsonb);$$);

-- ── 3. CE QUE LE FICHIER REND : les deux réveils, pour la relecture ──
select jobname, schedule, active from cron.job where jobname in ('fete-de-couronne', 'rappels-d-echeance') order by jobname;
