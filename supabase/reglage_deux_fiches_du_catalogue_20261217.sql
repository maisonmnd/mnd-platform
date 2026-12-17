-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — DEUX FICHES DU CATALOGUE (17 décembre 2026)
--
-- « Le rituel express 15000 », « 13 500 c'est bon, corrige les deux fiches »
-- (Yéman).
--
-- ① RITUEL EXPRESS (sv-venue-gbeji-exp) : 15 000 F, quelle que soit la tête.
--    0182 avait posé `priceXof` à 15 000, mais laissé `forfaitRemisePct` à 0.
--    Or une fiche qui porte une composition ET ce champ se paie à sa
--    composition (pricing.ts, `forfaitPriceXof`) : le Trône comptait donc de
--    11 000 à 32 000 F selon le calibre et la longueur. Le champ s'en va, le
--    prix annoncé commande. Ses deux prestations et sa durée ne changent pas.
--    Essayé avec le vrai moteur sur le catalogue du jour : 15 000 F pour les
--    sept calibres et les trois longueurs, aucune autre fiche déplacée. Aucun
--    rendez-vous ne porte cette prestation.
--
-- ② FÍNFÍN™ PROFOND (sv-atl-iv-gbp-c) : son prix couvre ses deux séances (la
--    séance 2 d'une série vaut 0 F). Sa description disait « Prix de la
--    séance 1. » : elle dit « Deux séances comprises. ». Le prix ne change pas.
--
-- Un repli d'abord. Rejouable sans rien changer de plus.
-- Retour en arrière : reprendre `data` dans la table de repli.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.repli_catalog_services_20261217_deux_fiches as
  select * from public.catalog_services where id in ('sv-venue-gbeji-exp', 'sv-atl-iv-gbp-c');
alter table public.repli_catalog_services_20261217_deux_fiches enable row level security;

update public.catalog_services
   set data = data - 'forfaitRemisePct',
       updated_at = now()
 where id = 'sv-venue-gbeji-exp'
   and data ? 'forfaitRemisePct'
   and (data->>'priceXof')::int = 15000;

update public.catalog_services
   set data = jsonb_set(data, '{description}', to_jsonb(replace(data->>'description', 'Prix de la séance 1.', 'Deux séances comprises.'))),
       updated_at = now()
 where id = 'sv-atl-iv-gbp-c'
   and position('Prix de la séance 1.' in data->>'description') > 0;
