-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — LE RITUEL EXPRESS, « ENTRETIEN RAPIDE : LAVAGE ET CONTOURS »
-- (2026-12-18)
--
-- « Quel autre nom pour le Rituel Express, que ce soit compréhensible par
-- tous ! » (Yéman), une heure après « lavage fraîcheur » pour Le Souffle
-- (reglage_le_souffle_lavage_fraicheur_20261218.sql, passé).
--
-- Ses mots en clair disaient « retouche des racines » : on y lit une reprise
-- de toute la tête. Or le Rituel Express, c'est le lavage Le Souffle puis La
-- Retouche, c'est-à-dire le contour et les tempes seulement, entre deux
-- reprises complètes. Quatre formules proposées, elle choisit
-- « entretien rapide : lavage et contours ».
--
-- Donnée du catalogue seule (`data.enClair`) : aucun code, aucune fonction,
-- aucune publication. Le nom de la prestation ne bouge pas.
--
-- GARDE : la ligne n'est touchée que si elle porte encore les mots posés le
-- matin même, ou ceux d'avant. Un repli d'abord, RLS activée. Rejouable : une
-- seconde passe n'écrit rien. Retour en arrière : remettre `data` depuis le
-- repli.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Le repli ──────────────────────────────────────────────────────────
create table if not exists public.repli_catalog_services_20261218_rituel_express as
  select * from public.catalog_services
   where id = 'sv-venue-gbeji-exp';
alter table public.repli_catalog_services_20261218_rituel_express enable row level security;

-- ── Les mots en clair ─────────────────────────────────────────────────
update public.catalog_services c
   set data = jsonb_set(c.data, '{enClair}', to_jsonb($t$entretien rapide : lavage et contours$t$::text)),
       updated_at = now()
 where c.id = 'sv-venue-gbeji-exp'
   and btrim(regexp_replace(coalesce(c.data->>'enClair', ''), '\s+', ' ', 'g')) in (
     $t$lavage fraîcheur et retouche des racines$t$,
     $t$lavage doux et retouche des racines$t$
   );

-- ── Ce qui est posé ───────────────────────────────────────────────────
select id, data->>'name' as nom, data->>'enClair' as en_clair
  from public.catalog_services
 where id = 'sv-venue-gbeji-exp';
