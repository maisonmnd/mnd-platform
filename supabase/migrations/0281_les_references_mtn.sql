-- ═══════════════════════════════════════════════════════════════════════════
-- 0281 — LES RÉFÉRENCES MTN : « ELLE L'A DÉJÀ ENVOYÉ » (2 décembre 2026)
--
-- Les Portes du paiement, lot L12 (P3, décision D1), validé par la directrice
-- sur la page des Portes. Au comptoir, un MTN reçu sur le téléphone de la Maison
-- (MoMoPay, code 909099) se notait à la main, sans rien qui le prouve : une
-- même capture a pu s'encaisser deux fois (18 octobre 2026), un MTN jamais
-- arrivé pouvait se noter. Le geste s'appelle désormais « Elle l'a déjà
-- envoyé » et demande la RÉFÉRENCE MTN de l'envoi (lue sur la capture, ou
-- tapée). Le poste refuse tout de suite une référence qu'il voit déjà sur
-- ses pièces (shared/reference-mtn-pur.ts) ; LA BASE TRANCHE, ici :
--
--   `references_mtn` : une ligne par référence prise, sa forme normalisée
--     (majuscules, sans espaces ni ponctuation : « 12 34-56 » = « 123456 »,
--     égalité stricte, ABC n'égale jamais ABCD), le versement qui la porte
--     (un seul par versement), sa pièce, sa maison, d'où elle vient (capture
--     ou tapée), qui et quand. Lue par l'équipe ; écrite par les deux
--     fonctions ci-dessous seulement.
--
--   `reserve_la_reference_mtn(p_ref, p_versement_id, p_piece_id
--     [, p_lue, p_branch_id])` : ouverte à l'équipe (`is_staff`), appelée
--     AVANT d'écrire le versement. Elle refuse
--       · une référence illisible (6 à 40 lettres ou chiffres, dont un chiffre) ;
--       · une référence égale à la transaction d'un règlement « Payer par
--         MTN » (`collectes_mtn.transaction_mtn`) : il est déjà posé par le
--         serveur ; elle rend la pièce qui le porte, pour que l'écran la nomme ;
--       · une référence prise par UN AUTRE versement (elle rend sa pièce) :
--         réservée ici, ou déjà écrite sur une pièce (la trace d'un MTN
--         noté hors ligne, `trace.momo.ref`, ou la note d'une capture
--         encaissée avant ce lot, « Capture lue · réf. … »). Réservée mais
--         jamais écrite sur sa pièce, elle se dit `enCours` ; et celle qui
--         l'a réservée, sur la même pièce, la REPREND pour son nouveau
--         versement passé 15 minutes (`reprisDe`) : l'écriture d'avant a
--         échoué après le geste (refus à la synchronisation, onglet fermé).
--     Rejouée pour le même versement : `deja`, rien ne bouge (idempotente).
--     Un versement qui change de référence avant d'être écrit lâche
--     l'ancienne, seulement par qui l'a réservée ou la direction
--     (`pas_a_vous`) ; écrit sur sa pièce, il la garde.
--
--   `libere_la_reference_mtn(p_versement_id)` : pour une écriture de pièce
--     qui a échoué. Seulement la réservation de qui l'a faite (ou de la
--     direction), et jamais celle d'un versement déjà écrit sur sa pièce.
--
--   `references_mtn_en_suspens(p_minutes)` : les réservations jamais écrites
--     sur leur pièce, passé 15 minutes : pour « À ranger » (L14) et la
--     direction, qui les libère.
--
-- Les réponses sont des objets : `{ ok: true, deja, ref, reprisDe? }` ou
-- `{ ok: false, raison, pieceId?, versementId?, enCours? }` (`verdictDuServeur`).
-- Sans référence, l'écran écrit un mot (le nom de l'expéditrice) : la trace
-- porte `momo { aPointer: true }` et la ligne attend le pointage du soir
-- (lot L14) ; rien n'est réservé. Hors ligne, le mot seul.
--
-- RIEN NE BOUGE DANS LES DONNÉES : une table neuve, vide ; aucune ligne
-- d'une autre table touchée ; aucun déclencheur. Rejouable (`if not exists`,
-- `create or replace`, politiques remplacées). L'essai sur la vraie base,
-- annulé : supabase/essai_0281_a_blanc.sql. Le banc du dépôt :
-- scripts/verifie-elle-l-a-deja-envoye.mjs (la même migration jouée dans
-- PGlite, la normalisation comparée à celle du poste).
--
-- L'ORDRE : ce fichier, puis le Trône qui l'appelle. Avant lui, le poste dit
-- « le serveur ne vérifie pas encore » et n'offre que le mot.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 1. LA FORME NORMALISÉE ───────────────────────────────────────────────
-- `normaliseLaReference` (shared/reference-mtn-pur.ts), au signe près : ce
-- qui n'est ni lettre ASCII ni chiffre tombe D'ABORD, puis les majuscules.
create or replace function public.normalise_reference_mtn(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- `referencePlausible` : de 6 à 40 signes, au moins un chiffre.
create or replace function public.reference_mtn_plausible(p text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select char_length(public.normalise_reference_mtn(p)) between 6 and 40
     and public.normalise_reference_mtn(p) ~ '[0-9]';
$$;


-- ── 2. LA TABLE ──────────────────────────────────────────────────────────
create table if not exists public.references_mtn (
  ref_normalisee  text primary key
                  check (ref_normalisee ~ '^[A-Z0-9]{6,40}$' and ref_normalisee ~ '[0-9]'),
  versement_id    text not null check (char_length(versement_id) between 1 and 120),
  piece_id        text not null check (char_length(piece_id) between 1 and 120),
  branch_id       text,
  lue             text not null default 'tapee' check (lue in ('capture', 'tapee')),
  cree_le         timestamptz not null default now(),
  cree_par        uuid,
  -- QUI L'A DÉCLARÉE, quand c'est le serveur qui réserve (3 décembre 2026 :
  -- l'équipe déclare un encaissement par WhatsApp, une fonction Edge réserve
  -- pour elle, sans compte connecté) : son nom ou l'identifiant de sa fiche.
  declare_par     text check (declare_par is null or char_length(declare_par) between 1 and 120)
);
alter table public.references_mtn add column if not exists declare_par text;
create unique index if not exists references_mtn_un_par_versement on public.references_mtn (versement_id);
create index if not exists references_mtn_par_piece on public.references_mtn (piece_id);

alter table public.references_mtn enable row level security;
drop policy if exists equipe_lit on public.references_mtn;
create policy equipe_lit on public.references_mtn for select to authenticated
  using (public.is_staff());
-- Personne n'écrit la table directement : les deux fonctions seules.
revoke all on public.references_mtn from public, anon, authenticated;
grant select on public.references_mtn to authenticated;


-- ── 3. UN VERSEMENT DÉJÀ ÉCRIT SUR SA PIÈCE ─────────────────────────────
-- La pièce est la vérité de l'argent : un versement qui y figure garde sa
-- référence (elle ne se libère ni ne se change plus).
create or replace function public.versement_mtn_ecrit(p_piece_id text, p_versement_id text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.invoices i,
      jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) v
    where i.id = p_piece_id and v ->> 'id' = p_versement_id
  );
$$;
revoke all on function public.versement_mtn_ecrit(text, text) from public, anon, authenticated;

-- LES RÉFÉRENCES D'UNE NOTE DE CAPTURE (« Capture lue · réf. X », suivie ou
-- non de « · … ») : `referencesDeLaNote` du poste, au signe près. Chaque
-- début de la référence qui s'arrête à un espace est une candidate,
-- normalisée ; jamais un morceau de mot (ABC n'est pas ABCD).
create or replace function public.references_de_la_note(p_note text) returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct public.normalise_reference_mtn(array_to_string(m.mots[1:k], ' ')))
                    filter (where public.normalise_reference_mtn(array_to_string(m.mots[1:k], ' ')) <> ''), '{}'::text[])
    from (select regexp_split_to_array(
                   btrim(split_part(substring(coalesce(p_note, '') from '(?i)^\s*Capture lue · réf\. (.+)$'), ' · ', 1)),
                   '\s+') as mots) m,
         generate_series(1, coalesce(array_length(m.mots, 1), 0)) k
   where substring(coalesce(p_note, '') from '(?i)^\s*Capture lue · réf\. (.+)$') is not null;
$$;

-- LA RÉFÉRENCE DÉJÀ ÉCRITE SUR UNE PIÈCE, par un autre versement que
-- `p_sauf` : la trace d'un MTN noté (`trace.momo.ref`, y compris celle
-- notée hors ligne, jamais réservée), ou la note d'une capture encaissée
-- avant ce lot. Une pièce annulée la garde aussi (seule la direction
-- tranche, en retirant le versement). Rend la pièce et le versement.
-- Seuls les versements qui portent une trace MTN ou une note de capture sont
-- lus en détail : les autres (espèces, carte…) ne coûtent qu'un test.
create or replace function public.reference_mtn_sur_les_pieces(p_ref text, p_sauf text)
returns table (piece_id text, versement_id text)
language sql stable security definer set search_path = public, pg_temp as $$
  select i.id, v ->> 'id'
    from public.invoices i,
         jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) v
   where coalesce(v ->> 'id', '') <> coalesce(p_sauf, '')
     and (v #> '{trace,momo,ref}' is not null or coalesce(v ->> 'note', '') ilike '%capture lue%')
     and (public.normalise_reference_mtn(v #>> '{trace,momo,ref}') = p_ref
          or p_ref = any (public.references_de_la_note(v ->> 'note')))
   order by i.id
   limit 1;
$$;
revoke all on function public.reference_mtn_sur_les_pieces(text, text) from public, anon, authenticated;


-- ── 4. RÉSERVER ──────────────────────────────────────────────────────────
-- LE SERVEUR AUSSI (3 décembre 2026) : une fonction Edge qui tient la clé de
-- service (`porte_du_serveur()`, 0266) réserve pour l'équipe qui déclare un
-- encaissement par WhatsApp. Il dit QUI a déclaré (`p_par`, obligatoire pour
-- lui) ; il ne reprend, ne change ou ne libère que ce que ce même déclarant a
-- réservé. L'équipe connectée, elle, garde la règle d'avant (`auth.uid()`).
create or replace function public.reserve_la_reference_mtn(
  p_ref text, p_versement_id text, p_piece_id text, p_lue text default 'tapee', p_branch_id text default null,
  p_par text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_ref     text := public.normalise_reference_mtn(p_ref);
  v_vers    text := btrim(coalesce(p_versement_id, ''));
  v_piece   text := btrim(coalesce(p_piece_id, ''));
  v_lue     text := case when p_lue = 'capture' then 'capture' else 'tapee' end;
  v_serveur boolean := public.porte_du_serveur() and auth.uid() is null;
  v_par     text := nullif(left(btrim(coalesce(p_par, '')), 120), '');
  v_branche text;
  v_tient   public.references_mtn%rowtype;
  v_avant   public.references_mtn%rowtype;
  v_sur     record;
  v_coll    text;
  v_reprise text;
  n         integer;
begin
  if not v_serveur and not public.is_staff() then
    return jsonb_build_object('ok', false, 'raison', 'equipe');
  end if;
  if v_serveur and v_par is null then
    return jsonb_build_object('ok', false, 'raison', 'sans_qui');
  end if;
  if not public.reference_mtn_plausible(v_ref) then
    return jsonb_build_object('ok', false, 'raison', 'illisible');
  end if;
  if v_vers = '' or char_length(v_vers) > 120 then
    return jsonb_build_object('ok', false, 'raison', 'sans_versement');
  end if;
  if v_piece = '' or char_length(v_piece) > 120 then
    return jsonb_build_object('ok', false, 'raison', 'sans_piece');
  end if;
  -- Deux appels pour le même versement passent l'un après l'autre.
  perform pg_advisory_xact_lock(hashtext('reference-mtn:' || v_vers));

  -- Un règlement « Payer par MTN » déjà posé par le serveur porte cette transaction.
  select c.piece_id into v_coll
    from public.collectes_mtn c
   where c.transaction_mtn is not null
     and public.normalise_reference_mtn(c.transaction_mtn) = v_ref
   order by c.demande_le desc
   limit 1;
  if found then
    return jsonb_build_object('ok', false, 'raison', 'collecte')
      || case when coalesce(v_coll, '') <> '' then jsonb_build_object('pieceId', v_coll) else '{}'::jsonb end;
  end if;

  -- La référence est-elle déjà prise ?
  select * into v_tient from public.references_mtn where ref_normalisee = v_ref for update;
  if found then
    if v_tient.versement_id = v_vers then
      return jsonb_build_object('ok', true, 'deja', true, 'ref', v_ref);
    end if;
    if public.versement_mtn_ecrit(v_tient.piece_id, v_tient.versement_id) then
      return jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', v_tient.piece_id, 'versementId', v_tient.versement_id);
    end if;
    -- RÉSERVÉE, JAMAIS ÉCRITE : le Trône écrit d'abord sur le poste, la pièce
    -- part ensuite ; une écriture refusée à la synchronisation, un onglet
    -- fermé laissent la réservation en route, et personne ne la libère.
    -- Celle qui l'a faite, sur la même pièce, la reprend pour son nouveau
    -- versement, une fois le geste d'avant fini (15 minutes : avant, c'est
    -- le même encaissement, deux parts ne portent pas un même envoi).
    -- Sinon : prise, « en cours » (l'écran ne dit pas « déjà encaissée »).
    if ((not v_serveur and v_tient.cree_par = auth.uid())
         or (v_serveur and v_tient.cree_par is null and v_tient.declare_par = v_par))
       and v_tient.piece_id = v_piece
       and v_tient.cree_le <= now() - interval '15 minutes' then
      v_reprise := v_tient.versement_id;
    else
      return jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', v_tient.piece_id, 'versementId', v_tient.versement_id, 'enCours', true);
    end if;
  end if;

  -- Déjà écrite sur une pièce par un autre versement (notée hors ligne, ou
  -- capture encaissée avant ce lot) : prise aussi.
  select s.piece_id, s.versement_id into v_sur from public.reference_mtn_sur_les_pieces(v_ref, v_vers) s;
  if found then
    return jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', v_sur.piece_id)
      || case when coalesce(v_sur.versement_id, '') <> '' then jsonb_build_object('versementId', v_sur.versement_id) else '{}'::jsonb end;
  end if;

  -- Ce versement tenait-il une autre référence ? Pas encore écrit : il la
  -- lâche, mais seulement par celle qui l'a réservée (ou la direction) :
  -- l'équipe lit la table, une collègue ne défait pas la réservation d'une
  -- autre en lui changeant sa référence (la garde de `libere`, ici aussi).
  select * into v_avant from public.references_mtn where versement_id = v_vers for update;
  if found then
    if (v_serveur and (v_avant.cree_par is not null or v_avant.declare_par is distinct from v_par))
       or (not v_serveur and v_avant.cree_par is distinct from auth.uid() and not public.est_direction()) then
      return jsonb_build_object('ok', false, 'raison', 'pas_a_vous', 'pieceId', v_avant.piece_id, 'versementId', v_vers);
    end if;
    if public.versement_mtn_ecrit(v_avant.piece_id, v_vers) then
      return jsonb_build_object('ok', false, 'raison', 'versement_ecrit', 'pieceId', v_avant.piece_id, 'versementId', v_vers);
    end if;
    delete from public.references_mtn where ref_normalisee = v_avant.ref_normalisee;
  end if;

  -- La réservation restée en route passe au nouveau versement.
  if v_reprise is not null then
    delete from public.references_mtn where ref_normalisee = v_ref and versement_id = v_reprise;
  end if;

  select i.branch_id into v_branche from public.invoices i where i.id = v_piece;
  v_branche := coalesce(nullif(v_branche, ''), nullif(btrim(coalesce(p_branch_id, '')), ''));

  insert into public.references_mtn (ref_normalisee, versement_id, piece_id, branch_id, lue, cree_par, declare_par)
  values (v_ref, v_vers, v_piece, v_branche, v_lue,
          case when v_serveur then null else auth.uid() end,
          case when v_serveur then v_par else null end)
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    -- Un autre poste l'a prise dans la même seconde : sa réservation tient.
    select * into v_tient from public.references_mtn where ref_normalisee = v_ref;
    if found and v_tient.versement_id = v_vers then
      return jsonb_build_object('ok', true, 'deja', true, 'ref', v_ref);
    end if;
    if found then
      return jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', v_tient.piece_id, 'versementId', v_tient.versement_id);
    end if;
    return jsonb_build_object('ok', false, 'raison', 'prise');
  end if;
  return jsonb_build_object('ok', true, 'deja', false, 'ref', v_ref)
    || case when v_reprise is not null then jsonb_build_object('reprisDe', v_reprise) else '{}'::jsonb end;
end $$;

revoke all on function public.reserve_la_reference_mtn(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_la_reference_mtn(text, text, text, text, text, text) to authenticated, service_role;


-- ── 5. LIBÉRER ───────────────────────────────────────────────────────────
create or replace function public.libere_la_reference_mtn(p_versement_id text, p_par text default null) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_vers    text := btrim(coalesce(p_versement_id, ''));
  v_serveur boolean := public.porte_du_serveur() and auth.uid() is null;
  v_par     text := nullif(left(btrim(coalesce(p_par, '')), 120), '');
  v_tient   public.references_mtn%rowtype;
begin
  if not v_serveur and not public.is_staff() then
    return jsonb_build_object('ok', false, 'raison', 'equipe');
  end if;
  if v_serveur and v_par is null then
    return jsonb_build_object('ok', false, 'raison', 'sans_qui');
  end if;
  if v_vers = '' then
    return jsonb_build_object('ok', false, 'raison', 'sans_versement');
  end if;
  perform pg_advisory_xact_lock(hashtext('reference-mtn:' || v_vers));
  select * into v_tient from public.references_mtn where versement_id = v_vers for update;
  if not found then
    return jsonb_build_object('ok', true, 'deja', true, 'ref', '');
  end if;
  if (v_serveur and (v_tient.cree_par is not null or v_tient.declare_par is distinct from v_par))
     or (not v_serveur and v_tient.cree_par is distinct from auth.uid() and not public.est_direction()) then
    return jsonb_build_object('ok', false, 'raison', 'pas_a_vous', 'pieceId', v_tient.piece_id, 'versementId', v_vers);
  end if;
  if public.versement_mtn_ecrit(v_tient.piece_id, v_vers) then
    return jsonb_build_object('ok', false, 'raison', 'versement_ecrit', 'pieceId', v_tient.piece_id, 'versementId', v_vers);
  end if;
  delete from public.references_mtn where ref_normalisee = v_tient.ref_normalisee;
  return jsonb_build_object('ok', true, 'deja', false, 'ref', v_tient.ref_normalisee);
end $$;

revoke all on function public.libere_la_reference_mtn(text, text) from public, anon, authenticated;
grant execute on function public.libere_la_reference_mtn(text, text) to authenticated, service_role;


-- ── 6. LES RÉSERVATIONS EN SUSPENS ───────────────────────────────────────
-- Réservées depuis plus de `p_minutes` (15 par défaut), jamais écrites sur
-- leur pièce : l'écriture a échoué après le geste, et rien ne l'a libérée.
-- Pour « À ranger » (lot L14) et la direction, qui les libère
-- (`libere_la_reference_mtn`). L'équipe les voit aussi (la table lui est
-- lisible) ; `a_vous` dit celles du compte qui demande, qu'il libère
-- lui-même. Hors de l'équipe : rien.
create or replace function public.references_mtn_en_suspens(p_minutes integer default 15)
returns table (ref_normalisee text, versement_id text, piece_id text, branch_id text, lue text, cree_le timestamptz, cree_par uuid, a_vous boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.ref_normalisee, r.versement_id, r.piece_id, r.branch_id, r.lue, r.cree_le, r.cree_par,
         coalesce(r.cree_par = auth.uid(), false)
    from public.references_mtn r
   where public.is_staff()
     and r.cree_le <= now() - make_interval(mins => greatest(coalesce(p_minutes, 15), 0))
     and not public.versement_mtn_ecrit(r.piece_id, r.versement_id)
   order by r.cree_le, r.ref_normalisee;
$$;
revoke all on function public.references_mtn_en_suspens(integer) from public, anon, authenticated;
grant execute on function public.references_mtn_en_suspens(integer) to authenticated;

-- Les aides de la forme restent lisibles de tous (immuables, sans données).
grant execute on function public.normalise_reference_mtn(text) to authenticated;
grant execute on function public.reference_mtn_plausible(text) to authenticated;
grant execute on function public.references_de_la_note(text) to authenticated;
