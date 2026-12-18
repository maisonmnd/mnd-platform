-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — LE SOUFFLE, « LAVAGE FRAÎCHEUR » (2026-12-18)
--
-- « Je n'aime pas lavage doux qui est sur le lavage Le Souffle. Peux-tu avoir
-- un nom plus vendeur ? » (Yéman). Quatre noms proposés, elle choisit
-- « lavage fraîcheur » : le mot vend ce qu'elle emporte (un cuir chevelu
-- frais, des locks légères) et dit toujours que c'est un lavage, ce pour quoi
-- les mots en clair existent (25 novembre 2026, shared/en-clair-pur).
--
-- Deux prestations portaient « lavage doux » :
--   · KLƆKLƆ™ Essentiel · Le Souffle : « lavage doux » ;
--   · Rituel Express · lavage et retouche, qui est ce même lavage suivi d'une
--     retouche : « lavage doux et retouche des racines ». Il suit, pour que le
--     même lavage ne porte pas deux noms.
--
-- Les mots en clair ne vivent que dans le catalogue en base : rien à changer
-- dans le code, rien à publier. Les factures, Ma Couronne, les messages et le
-- Trône les lisent à l'affichage.
--
-- GARDE : une prestation dont les mots ont été corrigés depuis au Catalogue
-- (champ « En clair ») n'est pas touchée. Un repli d'abord, RLS activée.
-- Rejouable : une seconde passe n'écrit rien. Retour en arrière : remettre
-- `data` des deux lignes depuis le repli.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Le repli ──────────────────────────────────────────────────────────
create table if not exists public.repli_catalog_services_20261218_le_souffle as
  select * from public.catalog_services
   where id in ('sv-plt-05-ess-c', 'sv-venue-gbeji-exp');
alter table public.repli_catalog_services_20261218_le_souffle enable row level security;

-- ── Les mots en clair ─────────────────────────────────────────────────
update public.catalog_services c
   set data = jsonb_set(c.data, '{enClair}', to_jsonb(v.apres)),
       updated_at = now()
  from (values
    ($t$sv-plt-05-ess-c$t$, $t$lavage doux$t$, $t$lavage fraîcheur$t$),
    ($t$sv-venue-gbeji-exp$t$, $t$lavage doux et retouche des racines$t$, $t$lavage fraîcheur et retouche des racines$t$)
  ) as v(id, avant, apres)
 where c.id = v.id
   and btrim(regexp_replace(coalesce(c.data->>'enClair', ''), '\s+', ' ', 'g')) = v.avant;

-- ── Ce qui est posé ───────────────────────────────────────────────────
select id, data->>'name' as nom, data->>'enClair' as en_clair
  from public.catalog_services
 where id in ('sv-plt-05-ess-c', 'sv-venue-gbeji-exp')
 order by id;
