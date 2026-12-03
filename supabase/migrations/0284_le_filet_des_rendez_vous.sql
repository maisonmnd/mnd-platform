-- ═══════════════════════════════════════════════════════════════════
-- 0284 — LE FILET DES RENDEZ-VOUS · 3 décembre 2026
--
-- « Le but est de toujours satisfaire le client et le faire venir. Ne
-- jamais perdre un RDV » (Yéman, après la dernière minute d'un essai sur
-- WhatsApp : un 18 h confirmé, libéré quand il a demandé 18 h 30, puis
-- plus jamais reproposé). Carte D-7 de la page « La dernière minute »,
-- validée : un rendez-vous d'aujourd'hui ou de demain qui reste plus de
-- 10 minutes sans place prévient la direction.
--
-- « SANS PLACE » : un rendez-vous mis « à reprogrammer » (0239 : statut
-- `annulé` + `aReprogrammerDepuis`) — sa place est rendue, il attend sa
-- nouvelle date. Le Carnet et le Calendrier le rangeaient déjà parmi les
-- « à reprogrammer », mais personne n'était prévenu : un rendez-vous du
-- soir même s'y perdait.
--
-- CE QUE FAIT LE FILET, toutes les cinq minutes, de 8 h à 22 h à Cotonou :
--   ① il trouve les rendez-vous à reprogrammer d'aujourd'hui ou de demain
--      (heure de Cotonou), dont l'heure n'a pas commencé, laissés sans
--      place depuis 10 minutes au moins et 2 jours au plus ;
--   ② il prévient LA DIRECTION SEULE, une fois par report, par le chemin
--      des autres alertes de la direction : `appelle_fonction_edge`
--      (0069) vers push-notify, mode `direction` (comme 0262, « Des
--      écritures en rafale ») ;
--   ③ la notification mène au Calendrier, où « Le remettre à son heure »
--      le rétablit d'un toucher s'il tient encore.
--
-- LA MARQUE VIT À CÔTÉ, PAS SUR LE RENDEZ-VOUS. Écrire sur la ligne du
-- rendez-vous changerait son `updated_at` : le verrou de la reprise
-- (`reprend_si_libre`, `p_vu`) refuserait alors un geste préparé juste
-- avant, et le Trône relirait une ligne pour rien. Une ligne par report
-- (le rendez-vous et l'instant du report) : un même rendez-vous remis puis
-- de nouveau laissé sans place se signale à nouveau.
--
-- Rien n'est effacé ici. Ni nom ni numéro de cliente dans ce fichier : le
-- prénom de l'alerte se lit sur le rendez-vous, au moment de l'envoi.
-- ═══════════════════════════════════════════════════════════════════

-- ── 1. LES MARQUES DU FILET ───────────────────────────────────────────
create table if not exists public.filet_des_rendez_vous (
  id         text primary key,
  branch_id  text,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.filet_des_rendez_vous enable row level security;

-- La direction les lit ; personne ne les écrit depuis un navigateur.
drop policy if exists direction_lit on public.filet_des_rendez_vous;
create policy direction_lit on public.filet_des_rendez_vous for select to authenticated
  using (public.est_direction());

-- ── 2. LES RENDEZ-VOUS EN DANGER, À UN INSTANT DONNÉ ───────────────────
-- `p_maintenant` : l'instant du jugement (le banc le fixe ; le réveil
-- passe `now()`). Rend aussi la clé de la marque, le prénom et les
-- prestations en clair (`enClair`, sinon le nom du catalogue).
create or replace function public.rendez_vous_en_danger(p_maintenant timestamptz default now())
returns table (
  rdv_id text, branche text, jour text, heure text, quand text,
  depuis timestamptz, cle text, prenom text, prestations text
)
language sql stable security definer set search_path = public as $$
  with ici as (
    select to_char(p_maintenant at time zone 'Africa/Porto-Novo', 'YYYY-MM-DD') as aujourdhui,
           to_char((p_maintenant at time zone 'Africa/Porto-Novo') + interval '1 day', 'YYYY-MM-DD') as demain,
           (extract(hour from p_maintenant at time zone 'Africa/Porto-Novo') * 60
            + extract(minute from p_maintenant at time zone 'Africa/Porto-Novo'))::int as minute
  ),
  -- Les conversions passent par CASE : l'ordre des conditions d'un WHERE
  -- n'est pas promis, et une marque illisible ne doit jamais faire tomber
  -- tout le guet.
  reportes as (
    select a.id, a.branch_id, a.data as d,
           btrim(a.data->>'aReprogrammerDepuis') as depuis_txt,
           case when btrim(coalesce(a.data->>'aReprogrammerDepuis', '')) ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?$'
                then btrim(a.data->>'aReprogrammerDepuis')::timestamptz end as depuis,
           case when coalesce(a.data->>'time', '') ~ '^\d{1,2}:\d{2}$'
                then split_part(a.data->>'time', ':', 1)::int * 60 + split_part(a.data->>'time', ':', 2)::int end as debut_min
      from public.appointments a
     where coalesce(a.data->>'status', '') = 'annulé'
       and coalesce(a.data->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
  )
  select r.id,
         coalesce(nullif(btrim(coalesce(r.d->>'branchId', '')), ''), r.branch_id),
         r.d->>'date',
         r.d->>'time',
         case when r.d->>'date' = ici.aujourdhui then 'aujourd''hui' else 'demain' end,
         r.depuis,
         r.id || '|' || r.depuis_txt,
         nullif(split_part(btrim(coalesce(r.d->>'clientName', '')), ' ', 1), ''),
         (select string_agg(coalesce(nullif(btrim(coalesce(s.data->>'enClair', '')), ''), s.data->>'name'), ' et ' order by e.n)
            from jsonb_array_elements_text(case when jsonb_typeof(r.d->'serviceIds') = 'array' then r.d->'serviceIds' else '[]'::jsonb end)
                 with ordinality as e(sid, n)
            join public.catalog_services s on s.id = e.sid)
    from reportes r, ici
   where r.depuis is not null
     and r.debut_min is not null
     and (r.d->>'date' = ici.demain
          or (r.d->>'date' = ici.aujourdhui and r.debut_min > ici.minute))
     and r.depuis <= p_maintenant - interval '10 minutes'
     and r.depuis >= p_maintenant - interval '2 days'
     and not exists (select 1 from public.filet_des_rendez_vous f where f.id = r.id || '|' || r.depuis_txt)
   order by r.d->>'date', r.d->>'time', r.id;
$$;

revoke all on function public.rendez_vous_en_danger(timestamptz) from public, anon, authenticated;

-- ── 3. LE GUET : MARQUER, PUIS PRÉVENIR LA DIRECTION ───────────────────
-- La marque d'abord (une seule fois par report, même si deux réveils se
-- croisent : `on conflict do nothing`), l'alerte ensuite. Une alerte que
-- push-notify refuse se note (`issue`), elle ne se rejoue pas : mieux vaut
-- une alerte perdue et dite qu'une alerte qui sonne toutes les cinq
-- minutes.
create or replace function public.guette_les_rendez_vous_en_danger(p_maintenant timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r        record;
  v_heure  text;
  v_corps  text;
  v_issue  text;
  v_min    int;
  v_dits   jsonb := '[]'::jsonb;
begin
  for r in select * from public.rendez_vous_en_danger(p_maintenant) loop
    insert into public.filet_des_rendez_vous (id, branch_id, data, updated_at)
    values (r.cle, r.branche,
            jsonb_build_object('rdvId', r.rdv_id, 'jour', r.jour, 'heure', r.heure,
                               'depuis', r.depuis, 'signaleLe', p_maintenant, 'issue', 'en-cours'),
            p_maintenant)
    on conflict (id) do nothing;
    if not found then
      continue;
    end if;

    v_heure := split_part(r.heure, ':', 1)::int::text || ' h'
               || case when split_part(r.heure, ':', 2) <> '00' then ' ' || split_part(r.heure, ':', 2) else '' end;
    v_min := greatest(10, floor(extract(epoch from (p_maintenant - r.depuis)) / 60)::int);
    v_corps := coalesce(r.prenom || ' : ', '')
               || coalesce(r.prestations, 'un rituel') || ', ' || r.quand || ' à ' || v_heure
               || ', sans place depuis ' || v_min::text || ' min. '
               || 'Calendrier › À reprogrammer : « Le remettre à son heure ».';
    begin
      perform public.appelle_fonction_edge('push-notify', jsonb_build_object(
        'mode', 'direction',
        'title', 'Un rendez-vous en danger',
        'body', v_corps,
        'url', '/trone/#/calendrier'
      ));
      v_issue := 'parti';
    exception when others then
      v_issue := 'refuse : ' || left(sqlerrm, 120);
    end;
    update public.filet_des_rendez_vous
       set data = data || jsonb_build_object('issue', v_issue)
     where id = r.cle;
    v_dits := v_dits || jsonb_build_object('rdv', r.rdv_id, 'jour', r.jour, 'heure', r.heure, 'issue', v_issue);
  end loop;
  return jsonb_build_object('signales', v_dits);
end $$;

revoke all on function public.guette_les_rendez_vous_en_danger(timestamptz) from public, anon, authenticated;

-- ── 4. LE RÉVEIL : toutes les cinq minutes, de 7 h à 20 h 55 UTC ───────
-- (8 h à 21 h 55 à Cotonou : la Maison ouvre à 8 h et ferme au plus tard
-- à 20 h 30 ; un report fait le soir pour demain se voit au premier
-- réveil du matin.)
select cron.unschedule(jobid) from cron.job where jobname = 'filet-des-rendez-vous';
select cron.schedule('filet-des-rendez-vous', '*/5 7-20 * * *', $$select public.guette_les_rendez_vous_en_danger();$$);

-- ── 5. CONTRÔLE ────────────────────────────────────────────────────────
select (select count(*) from cron.job where jobname = 'filet-des-rendez-vous') as reveil,
       (select count(*) from public.rendez_vous_en_danger()) as en_danger_maintenant;
