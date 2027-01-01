-- LES VŒUX 2027 — LE FEU VERT (1er janvier 2027) : « tout part demain à 10 h » (Yéman).
-- Les lignes déposées retenues par voeux_2027_depot.sql passent « en-attente » :
-- le facteur les porte le samedi 2 janvier 2027 à partir de 10 h, trente par minute.
-- Retour en arrière, avant 10 h : le même update, de « en-attente » à « retenu ».
update public.envois set data = (data - 'retenuPar' - 'retenuLe') || jsonb_build_object(
  'statut', 'en-attente', 'quand', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
where data->>'campagneId' = 'voeux-2027' and data->>'statut' = 'retenu';

select data->>'statut' statut, count(*) n, min(data->>'partA') premier, max(data->>'partA') dernier
from public.envois where data->>'campagneId' = 'voeux-2027' group by 1;
