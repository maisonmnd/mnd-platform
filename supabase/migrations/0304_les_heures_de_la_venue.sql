-- ═══════════════════════════════════════════════════════════════════════════
-- 0304 · LES HEURES DE LA VENUE — 18 décembre 2026
--
-- « Change l'offre de saison de mardi à vendredi à 2 jours le mercredi et le
-- samedi de 16h à 18h » (Yéman). L'offre « Places limitées » (PLACES15) ne
-- doit plus remplir la journée, mais la fin d'après-midi.
--
-- Le champ nouveau de l'offre, `heuresDeLaVenue` ({ de: 'HH:MM', a: 'HH:MM' }),
-- borne l'HEURE DE DÉBUT du rendez-vous comme `joursDeLaVenue` borne son jour :
-- `de` comprise, `a` exclue (16:00–18:00 prend 16 h, 16 h 30, 17 h, 17 h 30 ;
-- pas 18 h). Absent, rien ne change. Posé mais illisible, il ne prend AUCUNE
-- heure : une faute de frappe ne remise jamais la journée. C'est le miroir de
-- `minutesDeLHeure`, `plageDeLaVenue` et `lHeureTombeBien`
-- (src/shared/offres-pur.ts), que les portes appliquent avant d'écrire.
--
-- CE QUE CETTE MIGRATION CHANGE, ET RIEN D'AUTRE :
--   1. `minutes_de_la_venue(text)` et `l_heure_tombe_bien(offre, heure)` : la
--      règle, en SQL ;
--   2. `garde_des_places_limitees()` (0154) : une écriture gardée (Ma
--      Couronne, le site, les fonctions du serveur ; jamais le comptoir du
--      Trône) qui prend NOUVELLEMENT une place, ou qui change l'heure d'une
--      place tenue, est refusée si son heure tombe hors de la plage de
--      l'offre : `PLACES_LIMITEES`. Et la place TENUE se
--      reconnaît désormais à la ligne en base, pas seulement à `old` : un
--      upsert passe d'abord par le déclencheur d'insertion, où `old` n'existe
--      pas (voir le bloc). Tout le reste est recopié de 0154 à l'identique.
--
-- LES PLACES RESTENT PAR JOUR : `places_de_l_offre` et `places_de_la_remise`
-- ne bougent pas. Deux places le mercredi, c'est deux rendez-vous à la remise
-- ce mercredi-là, dans la plage.
--
-- UNE PLACE TENUE NE SURVIT PAS À UNE HEURE SORTIE DE LA PLAGE, à aucune porte
-- gardée : la même journée, une heure changée hors de la plage est refusée
-- comme une place neuve (`PLACES_LIMITEES … ne vaut pas à cette heure`). Une
-- place tenue dont l'heure ne change pas ne se rejuge toujours pas (règle de
-- 0154, « une place prise est gardée »). Les fonctions du serveur lisent ce
-- refus : la cliente garde son rendez-vous et la main passe ; l'équipe et les
-- assistants déplacent sans la remise, comme le Trône.
--
-- Prérequis : 0154. Rejouable (create or replace).
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. LA RÈGLE DES HEURES, EN SQL ───────────────────────────────────────
-- « 16:00 », « 16h », « 16 h 30 », « 9:05 » : minutes depuis minuit. Illisible :
-- null, jamais une heure devinée (miroir de `minutesDeLHeure`).
create or replace function public.minutes_de_la_venue(v text) returns int
language plpgsql immutable set search_path = public as $$
declare
  m text[];
  h int;
  mn int;
begin
  m := regexp_match(coalesce(v, ''), '^\s*(\d{1,2})\s*(?:[:hH]\s*(\d{2})?)?\s*$');
  if m is null then
    return null;
  end if;
  h := m[1]::int;
  mn := coalesce(m[2], '0')::int;
  if mn > 59 or h * 60 + mn > 24 * 60 then
    return null;
  end if;
  return h * 60 + mn;
end $$;

-- L'heure tombe-t-elle dans la plage de l'offre ? Sans plage (`heuresDeLaVenue`
-- absent ou null) : toujours. Avec : `de` <= heure < `a` ; une heure absente ou
-- illisible, ou une plage illisible (autre chose qu'un objet, un début qui ne
-- se lit pas ou n'est pas avant la fin), répond non (miroir de
-- `lHeureTombeBien` : une plage écrite en texte ou en liste ne remise jamais
-- la journée entière).
create or replace function public.l_heure_tombe_bien(o jsonb, p_heure text) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  de int;
  a  int;
  h  int;
begin
  if o is null or coalesce(jsonb_typeof(o->'heuresDeLaVenue'), 'null') = 'null' then
    return true;
  end if;
  if jsonb_typeof(o->'heuresDeLaVenue') <> 'object' then
    return false;
  end if;
  de := public.minutes_de_la_venue(o->'heuresDeLaVenue'->>'de');
  a := public.minutes_de_la_venue(o->'heuresDeLaVenue'->>'a');
  if de is null or a is null or de >= a then
    return false;
  end if;
  h := public.minutes_de_la_venue(p_heure);
  return h is not null and h >= de and h < a;
end $$;

revoke all on function public.minutes_de_la_venue(text) from public, anon, authenticated;
revoke all on function public.l_heure_tombe_bien(jsonb, text) from public, anon, authenticated;


-- ── 2. LA GARDE DES PLACES LIMITÉES, AVEC LES HEURES ─────────────────────
-- Recopiée de 0154 ; seul le bloc « HORS DE LA PLAGE » est nouveau.
create or replace function public.garde_des_places_limitees() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  branche text := btrim(coalesce(nullif(new.data->>'branchId', ''), new.branch_id, ''));
  jour    text := left(coalesce(new.data->>'date', ''), 10);
  id_offre text := coalesce(new.data->>'offreId', '');
  code    text := public.code_d_offre_normalise(new.data->>'codeOffre');
  le_jour date;
  o       jsonb;
  ancien  jsonb;
  reste   int;
begin
  -- Une ligne sans offre, ou annulée, ne prend aucune place.
  if (id_offre = '' and code = '') or coalesce(new.data->>'status', '') = 'annulé' then
    return new;
  end if;
  -- LE COMPTOIR DU TRÔNE DÉCIDE : une session du personnel pose ce qu'elle
  -- veut. La cliente (Ma Couronne) et les fonctions du serveur (le site,
  -- WhatsApp, sous le rôle de service) sont gardées.
  if public.is_staff() then
    return new;
  end if;

  -- L'offre à places que la ligne porte : son identifiant, sinon son code.
  -- Allumée ou non : une offre éteinte ne donne plus de place.
  select x into o
    from public.documents d
   cross join lateral jsonb_array_elements(case when jsonb_typeof(d.data) = 'array' then d.data else '[]'::jsonb end) x
   where d.key = 'mnd_offers'
     and jsonb_typeof(x) = 'object'
     and floor(coalesce(public.abo_num(x->'placesParJour'), 0)) > 0
     and ((id_offre <> '' and coalesce(x->>'id', '') = id_offre)
          or (code <> '' and public.code_d_offre_normalise(x->>'code') = code))
   limit 1;
  if o is null then
    return new;
  end if;

  -- UNE PLACE TENUE NE SE REJUGE JAMAIS : la ligne d'avant, vivante, portait
  -- déjà cette offre le même jour (une note, un paiement, une synchronisation,
  -- une confirmation : rien de tout cela ne reprend la place).
  --
  -- LA LIGNE D'AVANT SE LIT EN BASE, ET PLUS SEULEMENT DANS `old` (18 décembre
  -- 2026). Le Trône et Ma Couronne écrivent par upsert (`insert … on conflict
  -- do update`) : Postgres passe alors D'ABORD par le déclencheur d'insertion,
  -- où `tg_op` vaut 'INSERT' et où `old` n'existe pas. La place tenue y était
  -- jugée comme une place neuve : sans conséquence tant que le jour gardait
  -- une place, refusée dès qu'il n'en gardait plus (un jour devenu non vide),
  -- et refusée à coup sûr avec les heures, pour un rendez-vous que le
  -- comptoir avait déplacé hors de la plage. Lue par son identifiant, la
  -- ligne d'avant est la même dans les deux chemins.
  --
  -- UNE PLACE TENUE NE SURVIT PAS À UNE HEURE SORTIE DE LA PLAGE (18 décembre
  -- 2026, la relecture) : la même journée, une heure changée qui sort de la
  -- plage n'est plus « tenue » ; elle se juge comme une place neuve, et le
  -- bloc qui suit la refuse. L'heure inchangée reste tenue, même si la plage
  -- a bougé depuis la pose : une note, un paiement ou une confirmation n'ôte
  -- jamais une place. Le comptoir du Trône n'est pas gardé (plus haut) : il ôte
  -- lui-même la remise en déplaçant.
  select a.data into ancien from public.appointments a where a.id = new.id;
  if ancien is not null
     and coalesce(ancien->>'status', '') <> 'annulé'
     and left(coalesce(ancien->>'date', ''), 10) = jour
     and ((coalesce(o->>'id', '') <> '' and coalesce(ancien->>'offreId', '') = o->>'id')
          or (public.code_d_offre_normalise(o->>'code') <> ''
              and public.code_d_offre_normalise(ancien->>'codeOffre') = public.code_d_offre_normalise(o->>'code')))
     and (coalesce(ancien->>'time', '') = coalesce(new.data->>'time', '')
          or public.l_heure_tombe_bien(o, new.data->>'time')) then
    return new;
  end if;

  -- HORS DE LA PLAGE (18 décembre 2026) : une place nouvelle se prend dans
  -- les heures de l'offre, ou pas du tout. Sans plage, rien ne change.
  if not public.l_heure_tombe_bien(o, new.data->>'time') then
    raise exception 'PLACES_LIMITEES: la remise ne vaut pas à cette heure le %', jour
      using errcode = 'P0001',
            hint = 'Le rendez-vous commence hors des heures de l''offre : la remise ne se pose pas.';
  end if;

  -- LA DERNIÈRE PLACE SE DÉPARTAGE SOUS VERROU : le même que la pose
  -- (`pose_si_libre`) et la garde des créneaux (`une_place_en_ligne`), par
  -- maison et par jour. Le second attend, puis compte la place du premier.
  perform pg_advisory_xact_lock(hashtext('pose'), hashtext(branche || ':' || jour));
  le_jour := public.abo_date(jour);
  reste := case when le_jour is null then null
                else public.places_de_l_offre(o, branche, le_jour, (now() at time zone 'Africa/Porto-Novo')::date, new.id) end;
  if coalesce(reste, 0) <= 0 then
    raise exception 'PLACES_LIMITEES: plus aucune place à la remise le %', jour
      using errcode = 'P0001',
            hint = 'Les places de ce jour sont prises, le jour n''est plus vide, ou l''offre ne le concerne pas : la remise ne se pose pas.';
  end if;
  return new;
end $$;

revoke all on function public.garde_des_places_limitees() from public, anon, authenticated;
-- Le déclencheur `places_limitees` (0154) appelle cette fonction par son nom :
-- il n'a pas à être reposé.


-- ── Contrôle ───────────────────────────────────────────────────────────────
-- Neuf « oui » attendus.
select
  public.minutes_de_la_venue('16:00') = 960 and public.minutes_de_la_venue('16h') = 960
    and public.minutes_de_la_venue('16 h 30') = 990 and public.minutes_de_la_venue('9:05') = 545 as heures_lues,
  public.minutes_de_la_venue('') is null and public.minutes_de_la_venue('25:00') is null
    and public.minutes_de_la_venue('16:75') is null and public.minutes_de_la_venue('midi') is null as heures_illisibles,
  public.l_heure_tombe_bien('{"id":"x"}'::jsonb, '10:00') and public.l_heure_tombe_bien('{"id":"x"}'::jsonb, null) as sans_plage_toujours,
  public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"16:00","a":"18:00"}}'::jsonb, '16:00')
    and public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"16:00","a":"18:00"}}'::jsonb, '17:30') as dans_la_plage,
  not public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"16:00","a":"18:00"}}'::jsonb, '18:00')
    and not public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"16:00","a":"18:00"}}'::jsonb, '15:30')
    and not public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"16:00","a":"18:00"}}'::jsonb, null) as hors_de_la_plage,
  not public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"18:00","a":"16:00"}}'::jsonb, '17:00')
    and not public.l_heure_tombe_bien('{"heuresDeLaVenue":{"de":"","a":"18:00"}}'::jsonb, '17:00')
    and not public.l_heure_tombe_bien('{"heuresDeLaVenue":"16:00-18:00"}'::jsonb, '17:00')
    and not public.l_heure_tombe_bien('{"heuresDeLaVenue":["16:00","18:00"]}'::jsonb, '17:00')
    and public.l_heure_tombe_bien('{"heuresDeLaVenue":null}'::jsonb, '10:00') as plage_illisible_vide,
  not has_function_privilege('anon', 'public.l_heure_tombe_bien(jsonb, text)', 'execute') as regle_au_serveur,
  (select position('l_heure_tombe_bien(o, new.data->>''time'')' in pg_get_functiondef('public.garde_des_places_limitees()'::regprocedure)) > 0
     and position('coalesce(ancien->>''time'', '''')' in pg_get_functiondef('public.garde_des_places_limitees()'::regprocedure)) > 0) as garde_aux_heures,
  (select count(*) from pg_trigger where tgname = 'places_limitees' and not tgisinternal) = 1 as declencheur_pose;
