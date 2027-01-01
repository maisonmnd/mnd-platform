-- ═══════════════════════════════════════════════════════════════════
-- LES VŒUX 2027 — LE DÉPÔT EN SALLE, RETENU (1er janvier 2027)
--
-- « Je veux juste un message de vœu, rien de plus. Brice, Yéman et toute
-- l'équipe MND… », « je veux un message automatique », « tout part demain
-- à 10 h » (Yéman). Un seul texte, seul l'appel change. Modèle Meta
-- `voeux_nouvelle_annee_2027` (Marketing, French), approuvé le 1er janvier.
--
-- Un message par NUMÉRO. Il s'adresse au payeur du compte famille quand sa
-- fiche porte ce numéro ; sinon à chaque tête venue qui le partage.
-- N'en reçoivent pas : un refus ou un STOP sur ce numéro, une fiche d'essai,
-- une fiche archivée, une tête jamais venue et sans rendez-vous, un numéro
-- qui n'a pas le bon compte de chiffres.
--
-- Type `gerard` SANS genre : pour le facteur, une sollicitation (STOP relu au
-- départ, une par jour au plus, jamais deux fois) ; pour Perle, rien à suivre.
-- Un vœu n'est pas une nouvelle : il ne demande pas l'accord des nouvelles,
-- comme la carte d'anniversaire (27 octobre 2026).
--
-- Statut « retenu » : rien ne part avant `voeux_2027_depart.sql`.
-- Rejouable : une ligne déjà déposée n'est pas touchée.
-- Aucun nom ici : tout se lit dans les fiches au moment du dépôt.
-- ═══════════════════════════════════════════════════════════════════

create or replace function pg_temp.en_capitales(m text) returns boolean language sql immutable as $f$
  select m = upper(m) and length(regexp_replace(m, '[^[:alpha:]]', '', 'g')) >= 2 and m !~ '[^[:alpha:]''’-]'
$f$;

-- Le prénom que le Trône devine d'un nom (src/shared/civilite.ts, prenomDevine).
create or replace function pg_temp.prenom_devine(nom text) returns text language plpgsql immutable as $f$
declare
  mots text[] := string_to_array(regexp_replace(regexp_replace(trim(coalesce(nom, '')), '\s+', ' ', 'g'), ' ?- ?', '-', 'g'), ' ');
  n int := coalesce(array_length(mots, 1), 0);
  fin int := null;
  i int;
  particule constant text := '^(de|da|do|dos|das|du|des|di|del|della|van|von|le|la|d[''’]\S*)$';
  p text[];
begin
  if n = 0 or mots[1] = '' then return ''; end if;
  for i in 2..n loop
    if pg_temp.en_capitales(mots[i]) then fin := i; exit; end if;
  end loop;
  if fin is not null then
    for i in 2..fin loop
      if i = fin or mots[i] !~ '^[[:alpha:]]' then fin := i; exit; end if;
    end loop;
    p := mots[1:fin - 1];
    while array_length(p, 1) > 1 and p[array_length(p, 1)] ~* particule loop p := p[1:array_length(p, 1) - 1]; end loop;
    for i in 2..coalesce(array_length(p, 1), 1) loop
      if p[i] !~* particule then p[i] := upper(left(p[i], 1)) || substr(p[i], 2); end if;
    end loop;
    return array_to_string(p, ' ');
  end if;
  if n >= 3 and lower(mots[1]) in ('marie', 'anne', 'jean', 'paul', 'pierre', 'louis')
    and mots[2] ~ '^[[:alpha:]]' and mots[2] !~* particule then
    return mots[1] || ' ' || upper(left(mots[2], 1)) || substr(mots[2], 2);
  end if;
  return mots[1];
end $f$;

-- Le numéro au format WhatsApp : l'indicatif doublé (+229 +33…) et le zéro
-- français (+33 06…) ôtés ; les anciens numéros béninois prennent leur 01.
create or replace function pg_temp.numero_wa(brut text) returns text language plpgsql immutable as $f$
declare d text := regexp_replace(regexp_replace(trim(coalesce(brut, '')), '^\+229[\s(]*(?=\+)', ''), '\D', '', 'g');
begin
  if d ~ '^330[67]\d{8}$' then d := '33' || substr(d, 4); end if;
  if d like '00%' then d := substr(d, 3); end if;
  if d ~ '^01\d{8}$' then d := '229' || d; end if;
  if d ~ '^\d{8}$' then d := '22901' || d; end if;
  if d ~ '^229\d{8}$' then d := '22901' || substr(d, 4); end if;
  return d;
end $f$;

with venues as (
  select data->>'clientId' cid, count(distinct data->>'date') n, max(data->>'date') derniere
  from public.appointments where data->>'status' = 'honoré' group by 1),
a_venir as (
  select distinct data->>'clientId' cid from public.appointments
  where data->>'status' in ('confirmé', 'enattente') and data->>'date' >= '2027-01-01'),
payeurs as (select distinct data->>'payerClientId' cid from public.families where coalesce(data->>'payerClientId', '') <> ''),
tetes as (
  select c.id, c.branch_id, c.data d, pg_temp.numero_wa(c.data->>'phone') numero,
    coalesce(v.n, 0) n, v.derniere, (v.n is not null or a.cid is not null) connue, p.cid is not null payeur,
    coalesce(nullif(trim(c.data->>'prenomUsage'), ''), pg_temp.prenom_devine(c.data->>'name')) prenom,
    case when c.data->>'civilite' = 'monsieur' then 'M. ' when c.data->>'civilite' = 'mademoiselle' then 'Mlle '
      when c.data->>'civilite' = 'madame' then 'Mme ' when c.data->>'auMasculin' = 'true' then 'M. ' else '' end civ
  from public.clients c
  left join venues v on v.cid = c.id left join a_venir a on a.cid = c.id left join payeurs p on p.cid = c.id
  where length(regexp_replace(coalesce(c.data->>'phone', ''), '\D', '', 'g')) >= 8
    and coalesce(c.data->>'archived', '') <> 'true'),
numeros as (
  select right(numero, 8) cle, bool_or(connue) connue, bool_or(payeur) a_un_payeur, max(derniere) derniere,
    bool_or(d ? 'essai') essai, bool_or(coalesce(d->'nouvelles'->>'oui', '') = 'false' or coalesce(d->'nouvelles'->>'par', '') = 'stop') refus
  from tetes group by 1),
nommees as (
  select t.*, u.cle, u.derniere derniere_du_numero,
    row_number() over (partition by u.cle order by t.n desc, t.id collate "C") rang
  from numeros u join tetes t on right(t.numero, 8) = u.cle
  where u.connue and not u.essai and not u.refus
    and case when u.a_un_payeur then t.payeur else t.connue end),
appels as (
  select cle, max(derniere_du_numero) derniere,
    (array_agg(id order by rang))[1] id, (array_agg(branch_id order by rang))[1] branche,
    (array_agg(numero order by rang))[1] numero, (array_agg(prenom order by rang))[1] prenom,
    case when count(*) = 1 then max(coalesce(nullif(trim(civ || prenom), ''), 'Madame, Monsieur'))
      else array_to_string((array_agg(trim(civ || prenom) order by rang))[1:count(*)::int - 1], ', ')
        || ' et ' || (array_agg(trim(civ || prenom) order by rang desc))[1] end appel
  from nommees group by 1),
prets as (
  select *, row_number() over (order by (numero like '229%') desc, derniere desc nulls last, id) ordre,
    'Bonjour ' || appel || E',\n\nBrice, Yéman et toute l’équipe MND vous souhaitent une très belle année 2027, à vous et aux vôtres.\n\nQu’elle vous apporte la santé, la paix et la joie.' texte
  from appels
  where numero ~ '^22901\d{8}$' or (numero !~ '^229' and numero ~ '^[1-9]\d{9,13}$'))
insert into public.envois (id, branch_id, data)
select 'voeux-2027-' || id || '-whatsapp', branche, jsonb_build_object(
  'id', 'voeux-2027-' || id || '-whatsapp', 'branchId', branche, 'type', 'gerard', 'canal', 'whatsapp',
  'campagneId', 'voeux-2027', 'clientId', id, 'prenom', prenom, 'apptId', '', 'dateRdv', '',
  'statut', 'retenu', 'retenuPar', 'La Maison', 'retenuLe', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  -- 10 h à Cotonou, trente secondes après les cartes d'anniversaire du jour, puis une seconde d'écart chacun.
  'partA', to_char(timestamp '2027-01-02 09:00:30' + ordre * interval '1 second', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'deposeLe', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'quand', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'texte', texte,
  'colis', jsonb_build_object('genre', 'whatsapp', 'numero', numero, 'modele', 'voeux_nouvelle_annee_2027',
    'composants', jsonb_build_array(jsonb_build_object('type', 'body', 'parameters', jsonb_build_array(jsonb_build_object('type', 'text', 'text', appel)))),
    'texteAuFil', texte || E'\n\nmi nyɔ́ ɖɛkpɛ, votre beauté est déjà là', 'parQui', 'Le Trône'))
from prets
on conflict (id) do nothing;

select count(*) deposes, count(*) filter (where data->>'statut' = 'retenu') retenus, min(data->>'partA') premier, max(data->>'partA') dernier
from public.envois where data->>'campagneId' = 'voeux-2027';
