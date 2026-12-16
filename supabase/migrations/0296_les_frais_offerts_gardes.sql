-- ═══════════════════════════════════════════════════════════════════════════
-- 0296 — LES FRAIS OFFERTS, GARDÉS EN BASE (16 décembre 2026)
--
-- Les Portes du paiement, vague B des lots serveur. La suite de VS (« la
-- direction seule offre les 1,6 % de MTN »), qui scelle la marque
-- `fraisOfferts: { par, le, sceau }` du rendez-vous par le serveur (HMAC,
-- `collecte-mtn` › `sceller-les-frais`) : une marque écrite à la main ne
-- vaut rien. Restait, dit par VS : une marque SCELLÉE qu'on a vue peut être
-- REPOSÉE après que la direction l'a retirée (le « rejeu d'un trio »), par
-- la cliente (sa session Ma Couronne écrit le jsonb de SON rendez-vous,
-- `own_upd` / `own_ins`) ou par un compte de l'équipe qui n'est pas de la
-- direction. Et un poste de l'équipe resté en retard peut réécrire une
-- marque retirée, ou effacer une marque posée : cela aussi est gardé. PAS
-- la copie en retard de la DIRECTION elle-même (son autre appareil, ouvert
-- avant le geste) : la direction passe toujours, cette copie peut donc
-- effacer la marque (le sens sûr : les frais redeviennent comptés) ou
-- reposer un trio qu'elle avait retiré (la marque revient avec son sceau
-- d'origine). Limite connue, dite dans docs/REPRENDRE.md.
--
-- LA RÈGLE, EN BASE : `appointments.data.fraisOfferts` ne se pose, ne se
-- change et ne se retire que par la DIRECTION (`est_direction()`, 0089 :
-- souverain ou gérant, comme `DIRECTION` de collecte-mtn et
-- `estDeLaDirection` au Trône) et par le serveur (`service_role`, une
-- fonction de la base, l'éditeur SQL). Pour tout autre écrivain :
--   · à la MODIFICATION, la marque d'avant revient (posée, elle reste ;
--     absente, elle le reste) ;
--   · à la CRÉATION, la marque est retirée.
-- Rien ne lève : l'écriture passe, sans la marque qu'elle n'a pas le droit
-- d'écrire, et tout le reste du rendez-vous s'écrit.
--
-- DEUX GARDES, chacune sa part :
--   ① `garde_argent_cliente` (0138, 0172, 0174) : la garde de la cliente,
--      celle de 0174 MOT POUR MOT, `fraisOfferts` ajouté à ses deux listes
--      des rendez-vous (création : retiré ; modification : la valeur
--      d'avant). Elle ne garde que la cliente (l'équipe y passe par
--      `ecriture_de_la_maison`). AVANT DE LA RÉÉCRIRE, ce fichier vérifie
--      que la base porte bien celle de 0174 (ou déjà celle-ci) : sinon il
--      s'arrête, rien n'est posé (une autre session l'aurait changée).
--   ② `garde_les_frais_offerts` (neuve), un déclencheur avant création ou
--      modification des rendez-vous, `garde_les_frais_offerts_biu` : tout
--      écrivain qui n'est ni la direction ni le serveur, la cliente comme
--      l'équipe. `security invoker` (elle juge l'écrivain tel qu'il est),
--      `search_path = public, pg_temp`. Sur une erreur imprévue : la marque
--      d'avant (ou aucune à la création), jamais une erreur.
-- La cliente passe donc deux fois par la même règle : la seconde est le
-- filet de la première.
--
-- SA PLACE (l'ordre des noms, 0262) : après `a_rien_a_ecrire`,
-- `appointments_touch` et `garde_argent_cliente_biu`, avant
-- `garde_reservation_cliente_biu` et `z_l_heure_ne_bouge_pas`.
--
-- AUCUNE DONNÉE TOUCHÉE : les marques posées restent ; seules les
-- écritures à venir sont gardées. Rejouable (`create or replace`,
-- `drop trigger if exists`). Dépend de 0089 (`est_direction`), 0138
-- (`ecriture_de_la_maison`), 0172 (`argent_verse_sur_le_rdv`), 0174 (la
-- garde réécrite ici), toutes passées. L'essai sur de vraies écritures,
-- annulées : supabase/essai_0296_a_blanc.sql, À JOUER AVANT ce fichier (il
-- le porte à l'identique). Le banc : scripts/verifie-les-frais-offerts-gardes.mjs.
--
-- RETOUR ARRIÈRE :
--   drop trigger if exists garde_les_frais_offerts_biu on public.appointments;
-- puis, pour rendre à la cliente la garde de 0174 telle quelle : rejouer le
-- bloc ⟨0174⟩ de supabase/migrations/0174_garde_fiche_d_essai.sql.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';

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


-- ── Contrôle ──────────────────────────────────────────────────────────
-- Doit rendre une ligne : `true`, `true`, `false`, `2`, et l'ordre des
-- déclencheurs avant modification des rendez-vous.
select (select count(*) from pg_trigger where tgrelid = 'public.appointments'::regclass and not tgisinternal
          and tgname = 'garde_les_frais_offerts_biu') = 1 as posee,
       (select md5(replace(prosrc, chr(13), '')) = 'b451235f19ac40979d8f7d92b424b444' from pg_proc
         where oid = to_regprocedure('public.garde_argent_cliente()')) as garde_de_la_cliente_0296,
       (select prosecdef from pg_proc where oid = to_regprocedure('public.garde_les_frais_offerts()')) as security_definer,
       (select (length(prosrc) - length(replace(prosrc, '''fraisOfferts''', ''))) / length('''fraisOfferts''') from pg_proc
         where oid = to_regprocedure('public.garde_argent_cliente()')) as listes,
       (select string_agg(tgname, ' < ' order by tgname collate "C") from pg_trigger
         where tgrelid = 'public.appointments'::regclass and not tgisinternal and (tgtype & 2) = 2 and (tgtype & 16) = 16) as ordre;
