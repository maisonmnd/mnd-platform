-- Réparer, deux chemins : 1er décembre 2026.
-- « Quelques locks à reprendre : La Retouche se réserve tout de suite. Une
-- zone à défaire pour retrouver du volume : la visio d'abord, puis le devis.
-- Cela change votre règle du 18 novembre, où « Un souci » passe toujours par
-- la visio » (maquette « La prochaine action », choix C09 : oui de Yéman).
--
-- Deux documents changent, rien d'autre :
--
--   ① `mnd_besoins` : deux soucis naissent dans Réparer (« Ce qui ne va pas »),
--      en tête de la famille, avant les neuf du 18 novembre :
--        bs-souci-reprendre · Quelques locks à reprendre (La Retouche ·
--          contours et racines) ;
--        bs-souci-zone · Une zone s'affine (ÀLÀLÀ™, GBÀTÀ™ Essentiel : ce
--          que la Maison peut proposer après la visio).
--      Les autres besoins ne bougent ni de place ni de contenu. Un souci déjà
--      là sous le même identifiant n'est pas réécrit.
--
--   ② `mnd_envies` (Système › Besoins et règles › Vos envies) : la règle des
--      deux soucis, `soucis`, si le document n'en a pas encore :
--        Quelques locks à reprendre → Rituel, La Retouche (réservée de suite) ;
--        Une zone s'affine → Visio, avec « Où et souhait ».
--      Les autres soucis n'ont pas de règle : ils mènent à la Visio, comme le
--      18 novembre. Une règle déjà posée par la direction n'est pas touchée.
--
-- LE REPLI : les deux lignes, telles qu'elles sont avant le premier passage,
-- dans `repli_reparer_deux_chemins_20261201` (RLS activée, aucune règle :
-- personne ne la lit hors de la base). Rejoué, le repli n'est pas recopié.
--
-- REJOUABLE : rejoué, il ne trouve plus rien à changer et rend le même résultat.

-- ⓪ Le repli, une fois.
create table if not exists public.repli_reparer_deux_chemins_20261201 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key in ('mnd_besoins', 'mnd_envies');
alter table public.repli_reparer_deux_chemins_20261201 enable row level security;

-- ① Les deux soucis, dans `mnd_besoins`, en tête de Réparer, s'ils n'y sont pas.
with neufs(n, e) as (
  values
    (1, '{"id":"bs-souci-reprendre","famille":"reparer","mots":"Quelques locks à reprendre","points":10,"prestations":["sv-retouches-post-reprise"]}'::jsonb),
    (2, '{"id":"bs-souci-zone","famille":"reparer","mots":"Une zone s’affine","points":20,"prestations":["sv-atl-iv-ala-c","sv-plt-45-std"]}'::jsonb)
),
doc as (select data from public.documents where key = 'mnd_besoins'),
el as (
  select t.e, t.ord::numeric as ord
    from doc, jsonb_array_elements(doc.data->'besoins') with ordinality as t(e, ord)
),
place as (
  -- Avant le premier besoin de Réparer d'avant ce jour ; sans Réparer, à la fin.
  select coalesce((select min(ord) from el where e->>'famille' = 'reparer'
                     and e->>'id' not in ('bs-souci-reprendre', 'bs-souci-zone')) - 0.5,
                  (select coalesce(max(ord), 0) + 1 from el)) as o
),
liste as (
  select coalesce(jsonb_agg(x.e order by x.k1, x.k2), '[]'::jsonb) as l
    from (
      select el.e, el.ord as k1, 0 as k2 from el
      union all
      select neufs.e, (select o from place), neufs.n from neufs
       where not exists (select 1 from el where el.e->>'id' = neufs.e->>'id')
    ) as x
)
update public.documents d
   set data = d.data
         || jsonb_build_object(
              'besoins', (select l from liste),
              'modifieLe', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              'modifiePar', 'réglage du 1er décembre 2026 (Réparer, deux chemins : deux soucis)'),
       updated_at = now()
 where d.key = 'mnd_besoins'
   and jsonb_typeof(d.data->'besoins') = 'array'
   and exists (select 1 from neufs
                where not exists (select 1 from el where el.e->>'id' = neufs.e->>'id'));

-- ② La règle des deux soucis, dans `mnd_envies`, si le document n'en a pas.
update public.documents d
   set data = d.data
         || jsonb_build_object(
              'soucis', '[{"besoin":"bs-souci-reprendre","chemin":"rituel","rituels":["sv-retouches-post-reprise"],"zone":false},{"besoin":"bs-souci-zone","chemin":"visio","rituels":[],"zone":true}]'::jsonb,
              'modifieLe', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              'modifiePar', 'réglage du 1er décembre 2026 (Réparer, deux chemins)'),
       updated_at = now()
 where d.key = 'mnd_envies'
   and jsonb_typeof(d.data) = 'object'
   and not (d.data ? 'soucis');

-- Ce qui est en base après coup. Attendu : onze soucis dans Réparer, les deux
-- neufs en tête, chacun avec une prestation au moins ; la règle des deux
-- soucis ; les autres familles au même compte qu'avant (le repli le dit).
select (select jsonb_agg(e->>'mots' order by ord) from public.documents d, jsonb_array_elements(d.data->'besoins') with ordinality as t(e, ord)
         where d.key = 'mnd_besoins' and e->>'famille' = 'reparer') as ce_qui_ne_va_pas,
       (select bool_and(jsonb_array_length(e->'prestations') > 0) from public.documents d, jsonb_array_elements(d.data->'besoins') as e
         where d.key = 'mnd_besoins' and e->>'famille' = 'reparer') as toutes_reliees,
       (select d.data->'soucis' from public.documents d where d.key = 'mnd_envies') as regles_des_soucis,
       (select count(*) from public.documents d, jsonb_array_elements(d.data->'besoins') as e
         where d.key = 'mnd_besoins' and e->>'famille' is distinct from 'reparer') as autres_besoins_apres,
       (select count(*) from public.repli_reparer_deux_chemins_20261201 r, jsonb_array_elements(r.data->'besoins') as e
         where r.key = 'mnd_besoins' and e->>'famille' is distinct from 'reparer') as autres_besoins_avant;
