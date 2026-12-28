-- ══ LES DEUX CONTRÔLES SÓWÀ DU 28 DÉCEMBRE 2026, ANNULÉS PAR LA MAISON ══
-- « Annule les RDV de [deux sœurs] aujourd'hui. Quand j'annule ça revient dans
-- le système. Annule » (Yéman, le matin du 28 décembre 2026).
--
-- Les deux contrôles offerts à J+7 du 21 décembre (13:00, Team), supprimés
-- trois fois au Trône et reposés trois fois par pose-les-controles-sowa
-- (voir la migration 0307). Ici, on les ANNULE au lieu de les effacer :
-- la ligne reste, annulée par la Maison, et la règle de 0245 la respecte.
-- Aucun nom : les identifiants seulement.
--
-- Garde : seulement s'ils sont encore « confirmé ». À passer UNE fois.

update public.appointments
   set data = data || jsonb_build_object(
         'status', 'annulé',
         'annuleeLe', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
         'annuleePar', 'maison'),
       updated_at = now()
 where id in ('ctl-i4gg2fee0t', 'ctl-ni8vhz0g87')
   and coalesce(data->>'status', '') = 'confirmé';

select id, data->>'date' as date, data->>'time' as heure, data->>'status' as statut, data->>'annuleePar' as par
  from public.appointments where id in ('ctl-i4gg2fee0t', 'ctl-ni8vhz0g87');
