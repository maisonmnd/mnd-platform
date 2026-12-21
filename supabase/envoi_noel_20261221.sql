-- ══ INFORMER LA CLIENTE DÉPLACÉE DU 25 DÉCEMBRE — 21 décembre 2026 ═══════
-- « les clientes qui ont pris RDV pour le 25 les informer que nous pourrons
-- les recevoir le 24 ou le 26 » (Yéman, 21 décembre 2026).
--
-- Il n’y a qu’une seule cliente concernée : son rendez-vous confirmé du 25 à
-- 16 h a été déplacé au samedi 26 décembre à 14 h 30. La fermeture du 25 est
-- déjà posée ; ce fichier prépare, dans la file des envois, le message qui lui
-- dit la nouvelle date, la fermeture du 25 et l’autre possibilité du 24.
--
-- Aucun nom, aucun numéro, aucun identifiant de cliente n’est écrit ici : la
-- requête retrouve le rendez-vous par sa date, son heure et le déplacement
-- du 25 au 26 inscrit au journal des gestes, puis lit le nom et le numéro dans
-- la fiche. Le message part par le modèle approuvé `confirmation_rdv`, qui
-- accepte {{1}} l’appel et {{2}} le moment. Le {{2}} porte, après le certificat
-- de rendez-vous, la phrase du 25 fermé et du 24 possible.
--
-- Le facteur `envois-partent` passe chaque minute : la ligne est prise au
-- prochain réveil, puis Meta répond. La clé est fixe et `on conflict do
-- nothing` : rejouer ce fichier ne renverra jamais le message. La ligne reste
-- dans les envois du Trône, avec son résultat.
--
-- Ce n’est pas une migration : c’est l’envoi d’un message précis, une fois.

with cible as (
  select a.id as appt_id,
         a.data->>'clientId' as client_id,
         a.data->>'branchId' as branch_id,
         a.data->>'date' as date_rdv,
         a.data->>'time' as heure,
         c.data as fiche
    from public.appointments a
    join public.clients c on c.id = a.data->>'clientId'
   where a.data->>'date' = '2026-12-26'
     and a.data->>'time' = '14:30'
     and a.data->>'status' = 'confirmé'
     and exists (
       select 1
         from public.journal_gestes j
        where j.data->>'pieceId' = a.id
          and j.data->>'table' = 'appointments'
          and j.data->>'verbe' = 'modifie'
          and j.data->>'quand' >= '2026-12-21T00:00:00Z'
          and position('2026-12-25' in coalesce(j.data->>'champs', '')) > 0
          and position('2026-12-26' in coalesce(j.data->>'champs', '')) > 0
          and position('Date' in coalesce(j.data->>'champs', '')) > 0
     )
   limit 1
),
prepare as (
  select c.*,
         case lower(coalesce(c.fiche->>'civilite', ''))
           when 'monsieur' then 'M.'
           when 'mademoiselle' then 'Mlle'
           else 'Mme'
         end || ' ' || split_part(coalesce(c.fiche->>'name', ''), ' ', 1) as appel,
         regexp_replace(coalesce(c.fiche->>'phone', c.fiche->>'phone2', ''), '[^0-9]', '', 'g') as numero,
         $q$le samedi 26 décembre 2026 à 14 h 30. La Maison sera exceptionnellement fermée le vendredi 25 décembre ; nous pouvons aussi vous recevoir le jeudi 24 décembre si vous préférez. Dites-nous ce qui vous convient$q$ as quand_dit
    from cible c
),
message as (
  select p.*,
         format(
           $q$Bonjour %s, c'est confirmé : votre rendez-vous est retenu le samedi 26 décembre 2026 à 14 h 30. La Maison sera exceptionnellement fermée le vendredi 25 décembre ; nous pouvons aussi vous recevoir le jeudi 24 décembre si vous préférez. Dites-nous ce qui vous convient. Nous vous attendons. Merci de nous prévenir en cas d'empêchement.$q$,
           p.appel
         ) as texte
    from prepare p
)
insert into public.envois (id, branch_id, data, updated_at)
select
  'conf-noel-20261221-' || m.appt_id || '-whatsapp',
  m.branch_id,
  jsonb_build_object(
    'id', 'conf-noel-20261221-' || m.appt_id || '-whatsapp',
    'type', 'confirmation',
    'canal', 'whatsapp',
    'statut', 'en-attente',
    'apptId', m.appt_id,
    'clientId', m.client_id,
    'branchId', m.branch_id,
    'dateRdv', m.date_rdv,
    'heure', m.heure,
    'prenom', m.appel,
    'partA', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'deposeLe', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'quand', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'parLaMain', true,
    'colis', jsonb_build_object(
      'genre', 'whatsapp',
      'modele', 'confirmation_rdv',
      'numero', m.numero,
      'parQui', 'Le Trône',
      'composants', jsonb_build_array(jsonb_build_object(
        'type', 'body',
        'parameters', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', m.appel),
          jsonb_build_object('type', 'text', 'text', m.quand_dit)
        )
      )),
      'texteAuFil', m.texte
    )
  ),
  now()
from message m
on conflict (id) do nothing;

select id, data->>'type' as type, data->>'statut' as statut,
       data->>'partA' as part, data->>'apptId' as rendez_vous
  from public.envois
 where id like 'conf-noel-20261221-%'
 order by id;
