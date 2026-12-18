-- ══ PLACES LIMITÉES : LE MERCREDI ET LE SAMEDI, DE 16 H À 18 H · 18 décembre 2026 ══
-- « Change l'offre de saison de mardi à vendredi à 2 jours le mercredi et le
-- samedi de 16h à 18h » (Yéman).
--
-- CE FICHIER CHANGE UNE SEULE OFFRE, `of-places-limitees` (PLACES15), dans le
-- tableau `mnd_offers`, et rien d'autre :
--   · joursDeLaVenue : ["Mar","Mer","Jeu","Ven"] → ["Mer","Sam"] ;
--   · heuresDeLaVenue : posé, { de: "16:00", a: "18:00" } (début du rendez-vous,
--     16 h comprise, 18 h exclue) ;
--   · jourVideSeulement : true → false. « Seulement un jour où personne n'a
--     réservé » aurait fermé tous les samedis : la plage d'heures cible
--     désormais le creux, à la place du jour vide ;
--   · tag, sub, conditions : les mots disent les nouveaux jours et les heures.
-- Les places (2 par jour), l'horizon (14 jours), la remise (−15 %), le code,
-- les 18 prestations couvertes et l'allumage NE BOUGENT PAS.
--
-- À PASSER APRÈS : la migration 0304, demande-submit, et la publication du
-- site, de Ma Couronne et du Trône qui lisent `heuresDeLaVenue`. Avant eux,
-- une porte qui ne connaît pas les heures remiserait le samedi entier.
--
-- REJOUABLE : la copie de repli ne se refait pas si elle existe ; l'offre ne
-- se réécrit que si elle porte encore l'un des anciens réglages. La table de
-- repli reçoit RLS aussitôt (règle des tables repli_).

do $$
declare
  n int;
begin
  select count(*) into n
    from public.documents d
   cross join lateral jsonb_array_elements(case when jsonb_typeof(d.data) = 'array' then d.data else '[]'::jsonb end) x
   where d.key = 'mnd_offers' and x->>'id' = 'of-places-limitees';
  if n <> 1 then
    raise exception 'ARRÊT : % offre(s) of-places-limitees dans mnd_offers, une seule attendue', n;
  end if;
end $$;

create table if not exists public.repli_mnd_offers_20261218_heures as
  select * from public.documents where key = 'mnd_offers';
alter table public.repli_mnd_offers_20261218_heures enable row level security;

with nouvelles as (
  select jsonb_agg(
           case when x->>'id' = 'of-places-limitees' then
             x || jsonb_build_object(
               'joursDeLaVenue', '["Mer","Sam"]'::jsonb,
               'heuresDeLaVenue', '{"de":"16:00","a":"18:00"}'::jsonb,
               'jourVideSeulement', false,
               'tag', 'Mercredi et samedi, 16 h – 18 h',
               'sub', '−15 % sur vos shampoings, lavages et soins, le mercredi et le samedi de 16 h à 18 h. Places limitées.',
               'conditions', 'Sur les shampoings, lavages et soins d’un rendez-vous le mercredi ou le samedi qui commence entre 16 h et 18 h. Places limitées chaque jour : le décompte se lit sur le calendrier, et une place prise est gardée. La remise se pose d’elle-même avec la place, sans code. Une seule remise : hors prix convenus, abonnements, remise famille et autre code. Le total s’arrondit au millier supérieur.'
             )
           else x end
           order by i) as data
    from public.documents d
   cross join lateral jsonb_array_elements(d.data) with ordinality as t(x, i)
   where d.key = 'mnd_offers' and jsonb_typeof(d.data) = 'array'
)
update public.documents d
   set data = nouvelles.data,
       updated_at = now()
  from nouvelles
 where d.key = 'mnd_offers'
   and exists (
     select 1
       from jsonb_array_elements(d.data) x
      where x->>'id' = 'of-places-limitees'
        and (x->'joursDeLaVenue' is distinct from '["Mer","Sam"]'::jsonb
             or x->'heuresDeLaVenue' is distinct from '{"de":"16:00","a":"18:00"}'::jsonb
             or x->'jourVideSeulement' is distinct from 'false'::jsonb)
   );

-- ── Contrôle (lecture seule) ───────────────────────────────────────────────
-- L'offre telle qu'elle est maintenant, sans ses 18 prestations ; le nombre
-- d'offres avant et après (le même) ; ce qui n'a pas bougé.
select
  x->'joursDeLaVenue' as jours,
  x->'heuresDeLaVenue' as heures,
  x->'jourVideSeulement' as jour_vide,
  x->'placesParJour' as places,
  x->'horizonJours' as horizon,
  x->'discountPct' as remise,
  x->>'code' as code,
  x->'active' as active,
  jsonb_array_length(x->'serviceIds') as prestations,
  x->>'tag' as tag,
  (select jsonb_array_length(data) from public.documents where key = 'mnd_offers') as offres_apres,
  (select jsonb_array_length(data) from public.repli_mnd_offers_20261218_heures) as offres_avant,
  (select count(*) from public.repli_mnd_offers_20261218_heures) as repli
  from public.documents d
 cross join lateral jsonb_array_elements(d.data) x
 where d.key = 'mnd_offers' and x->>'id' = 'of-places-limitees';
