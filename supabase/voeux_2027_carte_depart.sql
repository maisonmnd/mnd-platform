-- LES VŒUX 2027, LA CARTE — LE DÉPART (2 janvier 2027)
-- À passer une fois le modèle `voeux_2027_carte` approuvé chez Meta et l'image
-- servie. La première part aussitôt, les autres trois minutes après, une par
-- seconde : le temps de voir la première arriver, et d'arrêter s'il le faut
-- (le même update, de « en-attente » à « retenu »).
update public.envois set data = (data - 'retenuPar' - 'retenuLe') || jsonb_build_object(
  'statut', 'en-attente',
  'partA', to_char((now() at time zone 'UTC') + case when (data->>'ordre')::int = 1 then interval '5 seconds'
    else interval '3 minutes' + (data->>'ordre')::int * interval '1 second' end, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
where data->>'campagneId' = 'voeux-2027-carte' and data->>'statut' = 'retenu';

select data->>'statut' statut, count(*) n, min(data->>'partA') premier, max(data->>'partA') dernier
from public.envois where data->>'campagneId' = 'voeux-2027-carte' group by 1;
