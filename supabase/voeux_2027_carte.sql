-- ═══════════════════════════════════════════════════════════════════
-- LES VŒUX 2027 — LA CARTE, EN DEUXIÈME MESSAGE (2 janvier 2027)
--
-- « On peut ajouter le texte sur une carte avec le logo Maison MND », puis
-- « Tu peux renvoyer la carte à tous en un deuxième message. Pas de souci »
-- (Yéman). Le premier message est parti à 10 h ; la carte suit.
-- Modèle Meta `voeux_2027_carte` (Marketing, French) : une image, une ligne.
-- L'image est servie par le Trône (public/assets/cartes/carte-voeux-2027-large.png),
-- à côté de la carte d'anniversaire (IMAGE_DE_LA_CARTE, gerard-pur.ts). En
-- largeur, au format de l'en-tête WhatsApp : en hauteur, le logo est rogné.
--
-- À qui : celles que WhatsApp a servies ce matin. Un numéro « non remis » n'en
-- reçoit pas : le même refus tomberait, et cinq refus de suite mettraient le
-- modèle en pause pour les suivantes.
--
-- `parLaMain` : la direction a dit « envoie ». Le plafond d'une sollicitation
-- par jour ne s'applique pas à ce second message ; le STOP est relu au départ.
--
-- Statut « retenu » : rien ne part avant `voeux_2027_carte_depart.sql`.
-- Rejouable : une carte déjà déposée n'est pas touchée. Aucun nom ici.
-- ═══════════════════════════════════════════════════════════════════

with matin as (
  select e.branch_id, e.data d, m.data->>'numero' numero,
    row_number() over (order by e.data->>'quand', e.id) ordre
  from public.envois e
  join public.messages_wa m on m.data->>'waId' = e.data->>'waMessageId'
  where e.data->>'campagneId' = 'voeux-2027' and e.data->>'statut' = 'envoyé'
    and m.data->>'etat' <> 'non-remis' and coalesce(m.data->>'numero', '') ~ '^\d{10,15}$')
insert into public.envois (id, branch_id, data)
select 'voeux-2027-carte-' || (d->>'clientId') || '-whatsapp', branch_id, jsonb_build_object(
  'id', 'voeux-2027-carte-' || (d->>'clientId') || '-whatsapp', 'branchId', d->>'branchId',
  'type', 'gerard', 'canal', 'whatsapp', 'campagneId', 'voeux-2027-carte',
  'clientId', d->>'clientId', 'prenom', d->>'prenom', 'apptId', '', 'dateRdv', '',
  'parLaMain', true, 'ordre', ordre,
  'statut', 'retenu', 'retenuPar', 'La Maison', 'retenuLe', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'partA', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'deposeLe', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'quand', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'texte', 'La carte de vœux 2027. Une très belle année 2027, à vous et aux vôtres.',
  'colis', jsonb_build_object('genre', 'whatsapp', 'numero', numero, 'modele', 'voeux_2027_carte',
    'composants', jsonb_build_array(jsonb_build_object('type', 'header', 'parameters', jsonb_build_array(
      jsonb_build_object('type', 'image', 'image', jsonb_build_object('link', 'https://maisonmnd.com/trone/assets/cartes/carte-voeux-2027-large.png'))))),
    'texteAuFil', E'[La carte de vœux 2027]\n\nUne très belle année 2027, à vous et aux vôtres.\n\nmi nyɔ́ ɖɛkpɛ, votre beauté est déjà là', 'parQui', 'Le Trône'))
from matin
on conflict (id) do nothing;

select count(*) deposees, count(*) filter (where data->>'statut' = 'retenu') retenues, count(distinct data->'colis'->>'numero') numeros
from public.envois where data->>'campagneId' = 'voeux-2027-carte';
