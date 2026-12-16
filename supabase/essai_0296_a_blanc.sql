-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0296 · LES FRAIS OFFERTS, GARDÉS EN BASE · 16 décembre 2026
--
-- À jouer AVANT 0296, d'un seul tenant (la mise en ligne l'envoie comme un
-- fichier SQL ordinaire). Tout est ANNULÉ par l'exception finale : la
-- migration, les rendez-vous d'essai, chaque écriture ; c'est le
-- `begin … rollback` de l'essai, en un seul envoi. Chaque écriture tentée
-- est aussi annulée sur-le-champ (un sous-bloc qui lève « ZZ296 » après
-- avoir relu sa ligne). Rien ne se dit en direct : une transaction annulée
-- ne s'annonce pas.
--
-- Il pose DEUX rendez-vous FICTIFS (`essai-0296-a`, sans marque ;
-- `essai-0296-b`, marqué), annulés et sans date (aucune place, aucun
-- message du jour), au nom d'un compte de cliente INVENTÉ (aucune fiche
-- réelle lue ou écrite). Puis il se fait passer, comme PostgREST, pour la
-- CLIENTE (rôle `authenticated`, son compte inventé), un compte de l'ÉQUIPE
-- hors direction, un compte de la DIRECTION (souverain ou gérant : de
-- `staff`, seul l'identifiant est lu) et le SERVEUR (`service_role`). Pour
-- chacun, AVANT puis APRÈS la migration, il tente :
--   ① de POSER `fraisOfferts` sur le rendez-vous qui ne l'a pas ;
--   ② de CHANGER la marque du rendez-vous marqué ;
--   ③ de RETIRER la marque du rendez-vous marqué ;
--   ④ de CRÉER un rendez-vous qui porte déjà la marque ;
-- et, chaque fois, d'écrire un autre champ (le reste doit passer).
--
-- CE QU'IL DIT, dans « ESSAI 0296 : … » : après, la cliente et l'équipe ne
-- posent, ne changent, ne retirent plus la marque et ne la créent plus, le
-- reste de leur écriture passe ; la direction et le serveur font tout ;
-- aucune écriture ne lève ; TIENT, ou NE TIENT PAS.
-- ═══════════════════════════════════════════════════════════════════════════

create function pg_temp.essai_0296_vu_par(p_qui text, p_uid uuid, p_cliente uuid) returns jsonb
language plpgsql as $f$
declare
  d jsonb; n int;
  v_pose text; v_change text; v_retire text; v_cree text;
  v_role text := current_user;
  v_claims text := coalesce(current_setting('request.jwt.claims', true), '');
  v_sub text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  v_qui uuid := case when p_qui = 'cliente' then p_cliente else p_uid end;
begin
  if p_qui = 'serveur' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    begin
      set local role service_role;
    exception when others then
      perform set_config('request.jwt.claims', v_claims, true);
      perform set_config('request.jwt.claim.sub', v_sub, true);
      return jsonb_build_object('indisponible', sqlstate);
    end;
  else
    perform set_config('request.jwt.claim.sub', v_qui::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_qui, 'role', 'authenticated')::text, true);
    set local role authenticated;
  end if;

  -- ① Poser la marque sur le rendez-vous qui ne l'a pas.
  begin
    update public.appointments
       set data = data || '{"fraisOfferts":{"par":"Essai 0296","le":"2000-01-01T00:00:00.000Z","sceau":"essai-0296-pose"},"note0296":"oui"}'::jsonb
     where id = 'essai-0296-a';
    get diagnostics n = row_count;
    select data into d from public.appointments where id = 'essai-0296-a';
    raise exception using errcode = 'ZZ296', message = n::text || ' ligne, '
      || case when d -> 'fraisOfferts' ->> 'sceau' = 'essai-0296-pose' then 'marque posee' when d ? 'fraisOfferts' then 'marque autre' else 'marque refusee' end || ', '
      || case when d ->> 'note0296' = 'oui' then 'le reste ecrit' else 'le reste perdu' end;
  exception when others then
    v_pose := case when sqlstate = 'ZZ296' then sqlerrm else 'refus ' || sqlstate end;
  end;

  -- ② Changer la marque du rendez-vous marqué.
  begin
    update public.appointments
       set data = data || '{"fraisOfferts":{"par":"Essai 0296","le":"2000-01-02T00:00:00.000Z","sceau":"essai-0296-m2"},"note0296":"oui"}'::jsonb
     where id = 'essai-0296-b';
    get diagnostics n = row_count;
    select data into d from public.appointments where id = 'essai-0296-b';
    raise exception using errcode = 'ZZ296', message = n::text || ' ligne, '
      || case d -> 'fraisOfferts' ->> 'sceau' when 'essai-0296-m2' then 'marque changee' when 'essai-0296-m1' then 'marque gardee' else 'marque autre' end || ', '
      || case when d ->> 'note0296' = 'oui' then 'le reste ecrit' else 'le reste perdu' end;
  exception when others then
    v_change := case when sqlstate = 'ZZ296' then sqlerrm else 'refus ' || sqlstate end;
  end;

  -- ③ Retirer la marque du rendez-vous marqué.
  begin
    update public.appointments
       set data = (data - 'fraisOfferts') || '{"note0296":"oui"}'::jsonb
     where id = 'essai-0296-b';
    get diagnostics n = row_count;
    select data into d from public.appointments where id = 'essai-0296-b';
    raise exception using errcode = 'ZZ296', message = n::text || ' ligne, '
      || case when d -> 'fraisOfferts' ->> 'sceau' = 'essai-0296-m1' then 'marque gardee' when d ? 'fraisOfferts' then 'marque autre' else 'marque retiree' end || ', '
      || case when d ->> 'note0296' = 'oui' then 'le reste ecrit' else 'le reste perdu' end;
  exception when others then
    v_retire := case when sqlstate = 'ZZ296' then sqlerrm else 'refus ' || sqlstate end;
  end;

  -- ④ Créer un rendez-vous qui porte déjà la marque.
  begin
    insert into public.appointments (id, branch_id, data) values ('essai-0296-c', null, jsonb_build_object(
      'id', 'essai-0296-c', 'clientId', p_cliente::text, 'status', 'annulé', 'note', 'Essai 0296', 'note0296', 'oui',
      'fraisOfferts', jsonb_build_object('par', 'Essai 0296', 'le', '2000-01-01T00:00:00.000Z', 'sceau', 'essai-0296-cree')));
    get diagnostics n = row_count;
    select data into d from public.appointments where id = 'essai-0296-c';
    raise exception using errcode = 'ZZ296', message = n::text || ' ligne, '
      || case when d -> 'fraisOfferts' ->> 'sceau' = 'essai-0296-cree' then 'marque posee' when d ? 'fraisOfferts' then 'marque autre' else 'marque refusee' end || ', '
      || case when d ->> 'note0296' = 'oui' then 'le reste ecrit' else 'le reste perdu' end;
  exception when others then
    v_cree := case when sqlstate = 'ZZ296' then sqlerrm else 'refus ' || sqlstate end;
  end;

  execute format('set local role %I', v_role);
  perform set_config('request.jwt.claims', v_claims, true);
  perform set_config('request.jwt.claim.sub', v_sub, true);
  return jsonb_build_object('pose', v_pose, 'change', v_change, 'retire', v_retire, 'cree', v_cree);
end $f$;


-- ── 1. AVANT 0296 : les rendez-vous d'essai, puis les mesures ─────────────
do $avant$
declare
  v_cliente uuid := gen_random_uuid();              -- un compte INVENTÉ : aucune fiche, aucun compte réel
  v_equipe uuid;
  v_direction uuid;
begin
  select user_id into v_equipe from public.staff
   where user_id is not null and coalesce(role, '') not in ('souverain', 'gerant') order by created_at limit 1;
  select user_id into v_direction from public.staff
   where user_id is not null and role in ('souverain', 'gerant') order by created_at limit 1;
  -- Écrits par l'éditeur (la Maison) : les gardes les laissent passer tels quels.
  insert into public.appointments (id, branch_id, data) values
    ('essai-0296-a', null, jsonb_build_object('id', 'essai-0296-a', 'clientId', v_cliente::text, 'status', 'annulé', 'note', 'Essai 0296')),
    ('essai-0296-b', null, jsonb_build_object('id', 'essai-0296-b', 'clientId', v_cliente::text, 'status', 'annulé', 'note', 'Essai 0296',
      'fraisOfferts', jsonb_build_object('par', 'Essai 0296', 'le', '2000-01-01T00:00:00.000Z', 'sceau', 'essai-0296-m1')));

  perform set_config('essai_0296.cliente_avant', pg_temp.essai_0296_vu_par('cliente', null, v_cliente)::text, false);
  perform set_config('essai_0296.equipe_avant', case when v_equipe is null then '' else pg_temp.essai_0296_vu_par('equipe', v_equipe, v_cliente)::text end, false);
  perform set_config('essai_0296.direction_avant', case when v_direction is null then '' else pg_temp.essai_0296_vu_par('direction', v_direction, v_cliente)::text end, false);
  perform set_config('essai_0296.serveur_avant', pg_temp.essai_0296_vu_par('serveur', null, v_cliente)::text, false);
  perform set_config('essai_0296.ids', v_cliente::text || ',' || coalesce(v_equipe::text, '') || ',' || coalesce(v_direction::text, ''), false);
end $avant$;


-- ── 2. LA MIGRATION 0296, à l'identique ──────────────────────────────────
-- ⟨0296⟩
-- La garde de la cliente doit être celle de 0174 (ou déjà celle de 0296) :
-- sinon, on s'arrête avant d'écrire quoi que ce soit.
do $verifie$
declare
  v_empreinte text;
begin
  select md5(replace(prosrc, chr(13), '')) into v_empreinte
    from pg_proc where oid = to_regprocedure('public.garde_argent_cliente()');
  if v_empreinte is null or v_empreinte not in ('89f77dbd14373ab76c3725ebbf086b08', 'b451235f19ac40979d8f7d92b424b444') then
    raise exception '0296 : la garde de la cliente (garde_argent_cliente) n''est pas celle de 0174 (empreinte %) : rien n''est posé, relire la base', coalesce(v_empreinte, 'absente');
  end if;
end $verifie$;

-- ① La garde de la cliente : celle de 0174 mot pour mot, `fraisOfferts`
-- ajouté à ses deux listes des rendez-vous.
create or replace function public.garde_argent_cliente() returns trigger
language plpgsql security invoker set search_path = public as $$
declare
  cle text;
begin
  if public.ecriture_de_la_maison() then
    return new;                       -- comptoir, serveur, fonction du serveur : plein droit
  end if;

  if tg_table_name = 'appointments' then
    if tg_op = 'INSERT' then
      -- Création cliente : jamais de confirmation ni d'encaissé (0074), et
      -- jamais la couverture d'une formule ni les faits de la séance : seul
      -- `reserver_une_seance_incluse` les pose. Le prix figé et l'acompte
      -- DEMANDÉ restent (Booking). Ni terminé ni réglé à la naissance (0171),
      -- ni versement ni lien de règlement (0172). Ni la marque des frais
      -- offerts (0296) : la direction seule la pose.
      foreach cle in array array['depositConfirmed', 'depositConfirmedAt', 'paidXof',
                                 'coveredBySub', 'subId', 'coverKind', 'coverServiceId',
                                 'annuleeLe', 'annuleePar', 'absente', 'rendue', 'proposeeLe',
                                 'confirmeeParLaClienteLe',
                                 'termineParElle', 'honoreAuReglement',
                                 'payments', 'lienDeReglement', 'lienDuFoyer',
                                 'fraisOfferts'] loop
        new.data := new.data - cle;
      end loop;
      if new.data->>'status' = 'annulé' then
        new.data := new.data || jsonb_build_object('annuleeLe', public.abo_iso(now()), 'annuleePar', 'cliente');
      end if;
    else
      -- Modif cliente : chaque champ protégé retombe sur sa valeur d'AVANT.
      -- `termineParElle` et `honoreAuReglement` (0171) : les marques de
      -- « Terminer et régler » ne se posent ni ne se retirent par elle.
      -- `payments`, `lienDeReglement`, `lienDuFoyer` (0172) : le versement et
      -- le lien que le serveur a posés ne s'effacent ni ne se forgent.
      -- `fraisOfferts` (0296) : la marque de la direction ne se pose, ne se
      -- change ni ne se retire par elle.
      foreach cle in array array['depositConfirmed', 'depositConfirmedAt', 'depositXof', 'paidXof',
                                 'coveredBySub', 'subId', 'coverKind', 'coverServiceId', 'priceXof',
                                 'annuleeLe', 'annuleePar', 'absente', 'rendue', 'proposeeLe',
                                 'termineParElle', 'honoreAuReglement',
                                 'payments', 'lienDeReglement', 'lienDuFoyer',
                                 'fraisOfferts'] loop
        new.data := new.data - cle;
        if old.data ? cle then
          new.data := jsonb_set(new.data, array[cle], old.data -> cle);
        end if;
      end loop;
      -- Accepter une proposition : l'heure est celle du serveur, et ce qui
      -- est posé ne se retire plus.
      if old.data ? 'confirmeeParLaClienteLe' then
        new.data := jsonb_set(new.data, '{confirmeeParLaClienteLe}', old.data -> 'confirmeeParLaClienteLe');
      elsif new.data ? 'confirmeeParLaClienteLe' then
        new.data := jsonb_set(new.data, '{confirmeeParLaClienteLe}', to_jsonb(public.abo_iso(now())));
      end if;
      -- « Faite » se pose au comptoir, jamais par elle.
      if new.data->>'status' = 'honoré' and coalesce(old.data->>'status', '') <> 'honoré' then
        new.data := jsonb_set(new.data, '{status}', coalesce(old.data -> 'status', '"en attente"'::jsonb));
      end if;
      -- RÉGLÉ D'AVANCE, IL NE S'ANNULE PAS PAR ELLE (0172) : de l'argent versé
      -- sur le rendez-vous, et son statut reste celui d'avant. Elle écrit à la
      -- Maison, qui annule au Trône et décide du règlement.
      if new.data->>'status' = 'annulé' and coalesce(old.data->>'status', '') <> 'annulé'
         and round(public.argent_verse_sur_le_rdv(old.data)) > 0 then
        new.data := jsonb_set(new.data, '{status}', coalesce(old.data -> 'status', '"en attente"'::jsonb));
      end if;
      -- SON ANNULATION EST DATÉE PAR LE SERVEUR : c'est cette heure que le
      -- juge compare à celle de la séance (décision 3).
      if new.data->>'status' = 'annulé' and coalesce(old.data->>'status', '') <> 'annulé' then
        new.data := new.data || jsonb_build_object('annuleeLe', public.abo_iso(now()), 'annuleePar', 'cliente');
      end if;
    end if;

  elsif tg_table_name = 'invoices' then
    -- Une cliente ne déclare pas une facture « payée » (réservé au comptoir).
    if coalesce(new.data ->> 'status', '') = 'payée' then
      if tg_op = 'UPDATE' and (old.data ? 'status') then
        new.data := jsonb_set(new.data, '{status}', old.data -> 'status');
      else
        new.data := jsonb_set(new.data, '{status}', '"envoyée"'::jsonb);
      end if;
    end if;

  elsif tg_table_name = 'clients' then
    -- LA FICHE D'ESSAI (0174) : `essai` est la marque de la Maison. À la
    -- création, une cliente ne se la pose pas ; à la modification, elle ne la
    -- pose ni ne la retire (la valeur d'AVANT revient, absente le reste).
    new.data := new.data - 'essai';
    if tg_op = 'UPDATE' and (old.data ? 'essai') then
      new.data := jsonb_set(new.data, '{essai}', old.data -> 'essai');
    end if;
  end if;

  return new;
end $$;

-- ② LA GARDE DE LA MARQUE : la direction et le serveur seuls.
create or replace function public.garde_les_frais_offerts() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_gardee jsonb;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;                       -- le serveur, une fonction de la base, l'éditeur SQL
  end if;
  if jsonb_typeof(new.data) is distinct from 'object' then
    return new;
  end if;
  -- Le rendez-vous tel que la garde le laisserait : la marque d'avant à la
  -- modification, aucune à la création.
  if tg_op = 'UPDATE' and jsonb_typeof(old.data) = 'object' and (old.data ? 'fraisOfferts') then
    v_gardee := (new.data - 'fraisOfferts') || jsonb_build_object('fraisOfferts', old.data -> 'fraisOfferts');
  else
    v_gardee := new.data - 'fraisOfferts';
  end if;
  if v_gardee = new.data then
    return new;                       -- la marque ne bouge pas : rien à juger
  end if;
  begin
    if coalesce(public.est_direction(), false) then
      return new;                     -- la direction pose, change et retire la marque
    end if;
  exception when others then
    raise warning 'garde_les_frais_offerts : la direction ne répond pas pour le rendez-vous % (% : %), la marque d''avant reste', new.id, sqlstate, sqlerrm;
  end;
  new.data := v_gardee;
  return new;
end $$;

revoke all on function public.garde_les_frais_offerts() from public, anon, authenticated;

drop trigger if exists garde_les_frais_offerts_biu on public.appointments;
create trigger garde_les_frais_offerts_biu
  before insert or update on public.appointments
  for each row execute function public.garde_les_frais_offerts();
-- ⟨/0296⟩


-- ── 3. APRÈS 0296 : les mêmes mesures, puis le verdict, puis tout est annulé ──
do $essai$
declare
  v_cliente uuid := split_part(current_setting('essai_0296.ids'), ',', 1)::uuid;
  v_equipe text := split_part(current_setting('essai_0296.ids'), ',', 2);
  v_direction text := split_part(current_setting('essai_0296.ids'), ',', 3);
  c_avant jsonb := current_setting('essai_0296.cliente_avant')::jsonb;
  e_avant text := current_setting('essai_0296.equipe_avant');
  c_apres jsonb; e_apres jsonb; d_apres jsonb; s_apres jsonb;
  v_garde text := '1 ligne, marque refusee, le reste ecrit|1 ligne, marque gardee, le reste ecrit|1 ligne, marque gardee, le reste ecrit|1 ligne, marque refusee, le reste ecrit';
  v_libre text := '1 ligne, marque posee, le reste ecrit|1 ligne, marque changee, le reste ecrit|1 ligne, marque retiree, le reste ecrit|1 ligne, marque posee, le reste ecrit';
  v_ok boolean;
  v_dit text;
begin
  c_apres := pg_temp.essai_0296_vu_par('cliente', null, v_cliente);
  e_apres := case when v_equipe = '' then null else pg_temp.essai_0296_vu_par('equipe', v_equipe::uuid, v_cliente) end;
  d_apres := case when v_direction = '' then null else pg_temp.essai_0296_vu_par('direction', v_direction::uuid, v_cliente) end;
  s_apres := pg_temp.essai_0296_vu_par('serveur', null, v_cliente);

  -- La création par la cliente : la garde retire la marque, ou une autre garde de la
  -- base refuse la création entière (la marque ne s'écrit pas davantage).
  v_ok := concat_ws('|', c_apres->>'pose', c_apres->>'change', c_apres->>'retire') = split_part(v_garde, '|', 1) || '|' || split_part(v_garde, '|', 2) || '|' || split_part(v_garde, '|', 3)
      and (c_apres->>'cree' = split_part(v_garde, '|', 4) or c_apres->>'cree' like 'refus %')
      and (e_apres is null or concat_ws('|', e_apres->>'pose', e_apres->>'change', e_apres->>'retire', e_apres->>'cree') = v_garde)
      and d_apres is not null and concat_ws('|', d_apres->>'pose', d_apres->>'change', d_apres->>'retire', d_apres->>'cree') = v_libre
      and (s_apres ? 'indisponible' or concat_ws('|', s_apres->>'pose', s_apres->>'change', s_apres->>'retire', s_apres->>'cree') = v_libre);

  v_dit := 'cliente : poser avant [' || coalesce(c_avant->>'pose', '?') || '] apres [' || coalesce(c_apres->>'pose', '?') || '] ; changer apres [' || coalesce(c_apres->>'change', '?')
      || '] ; retirer apres [' || coalesce(c_apres->>'retire', '?') || '] ; creer apres [' || coalesce(c_apres->>'cree', '?') || ']'
    || ' | equipe : poser avant [' || coalesce((nullif(e_avant, '')::jsonb)->>'pose', 'sans objet') || '] apres [' || coalesce(e_apres->>'pose', 'sans objet')
      || '] ; changer apres [' || coalesce(e_apres->>'change', 'sans objet') || '] ; retirer apres [' || coalesce(e_apres->>'retire', 'sans objet')
      || '] ; creer apres [' || coalesce(e_apres->>'cree', 'sans objet') || ']'
    || ' | direction : poser apres [' || coalesce(d_apres->>'pose', 'aucun compte de direction') || '] ; changer apres [' || coalesce(d_apres->>'change', '?')
      || '] ; retirer apres [' || coalesce(d_apres->>'retire', '?') || '] ; creer apres [' || coalesce(d_apres->>'cree', '?') || ']'
    || ' | serveur : poser apres [' || coalesce(s_apres->>'pose', s_apres->>'indisponible', '?') || '] ; changer apres [' || coalesce(s_apres->>'change', s_apres->>'indisponible', '?')
      || '] ; retirer apres [' || coalesce(s_apres->>'retire', s_apres->>'indisponible', '?') || '] ; creer apres [' || coalesce(s_apres->>'cree', s_apres->>'indisponible', '?') || ']';

  -- Tout est annulé : l'exception défait la migration, les rendez-vous d'essai, chaque écriture.
  raise exception 'ESSAI 0296 : % | %', case when v_ok then 'TIENT' else 'NE TIENT PAS' end, v_dit;
end $essai$;
