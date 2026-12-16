-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0300 · LE SOIR RANGE · 17 décembre 2026
--
-- À jouer AVANT 0300, d'un seul tenant (la mise en ligne l'envoie comme un
-- fichier SQL ordinaire), APRÈS 0297 (M1 part avant). Tout est ANNULÉ par
-- l'exception finale : la migration, les lignes d'essai, chaque écriture, le
-- registre des pièces payées et les traces ; c'est le `begin … rollback` de
-- l'essai, en un seul envoi. Rien ne se dit en direct : une transaction
-- annulée ne s'annonce pas. Aucun argent réel, aucun nom : des pièces et des
-- lignes du registre FICTIVES (`essai-soir-…`), sur les vraies tables, leurs
-- vrais déclencheurs (dont la garde de 0295) et la vraie porte.
--
--   La migration, à l'identique, puis, sur quatre lignes du registre « à
--   rapprocher » (8 000 F d'une pièce disparue, 3 000 F d'un paiement court,
--   2 000 F de trop-perçu, 4 000 F d'une pièce disparue) et six pièces :
--   1. l'équipe : plus que le reste de la pièce, refusé, rien ne bouge ;
--   2. l'équipe : un trop-perçu, à la direction ;
--   3. l'équipe : la pièce d'une autre cliente, refusé ;
--   4. la direction : la pièce qui porte déjà la transaction (critique #6),
--      refusé ;
--   5. la direction : 8 000 F sur une pièce qui doit 7 000 F : 7 000 F posés
--      sous la clé dérivée, au jour et à l'heure de l'arrivée, la pièce
--      payée, 1 000 F restent au registre en trop-perçu sous la clé dérivée,
--      l'entrée d'origine retirée, la ligne marquée (`partnerId` vide, la
--      cible gardée, `rangee`, `poseLe`, `rangeDe`), la trace dit `recuLe` ;
--   6. la même, rejouée : rien de plus ;
--   7. l'équipe : le paiement court sur la pièce de sa cliente : posé, la
--      ligne n'a plus rien « à rapprocher », la pièce n'est pas soldée ;
--   8. « Pas à elle » : posée par l'équipe, elle retient l'équipe ; levée,
--      reposée ; la direction range l'entrée, la marque part avec elle ;
--   9. une pièce annulée, un devis, une pièce ou une ligne inconnues ;
--  10. une écriture ordinaire qui perd le versement rangé : la garde 0295 le
--      rend ;
--  11. une session de l'équipe (jeton `authenticated`) : refusée par les
--      deux fonctions ;
--  12. les droits et la colonne `rapprochee`.
-- Aucune écriture ne lève : arriver au verdict le prouve. La réponse tient
-- en une phrase : « ESSAI 0300 : TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

create function pg_temp.essai_soir_ids(d jsonb) returns text language sql immutable as $f$
  select coalesce(string_agg(x ->> 'id', ',' order by o), '')
    from jsonb_array_elements(case when jsonb_typeof(d -> 'payments') = 'array' then d -> 'payments' else '[]'::jsonb end) with ordinality as t(x, o)
$f$;

create function pg_temp.essai_soir_piece(p_client text, p_xof numeric, p_payes jsonb, p_plus jsonb) returns jsonb language sql immutable as $f$
  select jsonb_build_object(
    'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-SOIR', 'date', '2000-01-01', 'clientId', p_client,
    'lines', jsonb_build_array(jsonb_build_object('label', 'Essai', 'qty', 1, 'unitXof', p_xof, 'discountPct', 0)),
    'globalDiscountPct', 0, 'payments', p_payes) || coalesce(p_plus, '{}'::jsonb)
$f$;

create function pg_temp.essai_soir_ligne(p_id text, p_cle text, p_xof numeric, p_raison text, p_plus jsonb) returns jsonb language sql immutable as $f$
  select jsonb_build_object(
    'id', p_id, 'provider', 'kkiapay', 'status', 'success', 'amountXof', p_xof, 'feesXof', 0,
    'clientId', 'essai-soir-c1', 'at', '2000-01-02T10:00:00.000Z',
    'aRapprocher', p_raison, 'aRapprocherXof', p_xof,
    'aRapprocherDe', jsonb_build_object(p_cle, jsonb_build_object('xof', p_xof, 'raison', p_raison, 'le', '2000-01-02T10:00:05.000Z'))) || coalesce(p_plus, '{}'::jsonb)
$f$;


-- ── LA MIGRATION 0300, à l'identique ─────────────────────────────────────
-- ⟨0300⟩
-- ── 0. CE QU'ELLE SUPPOSE ─────────────────────────────────────────────────
do $suppose$
begin
  if to_regprocedure('public.verse_sur_la_piece(text, jsonb)') is null
     or to_regprocedure('public.range_au_registre(text, text, numeric, text, jsonb)') is null
     or to_regprocedure('public.reste_de_la_piece(jsonb)') is null
     or to_regprocedure('public.porte_nombre(jsonb)') is null
     or to_regprocedure('public.porte_du_serveur()') is null
     or to_regclass('public.collectes_mtn') is null
     or to_regclass('public.payments') is null
     or to_regclass('public.appointments') is null then
    raise exception '0300 : la porte (0266), le registre ou la collecte MTN (0200) manquent : rien n''est posé';
  end if;
end $suppose$;


-- ── 1. LA COLLECTE RAPPROCHÉE ─────────────────────────────────────────────
-- Écrite par `collecte-mtn` (action `rapprochee`, la direction seule) après
-- « Encaissé » dans la vente : { par, le, pieceId, numero, poseXof, merciXof,
-- ecartXof }, puis `excedent` quand la direction a tranché l'écart. Lue par
-- la direction seule (la règle de 0200, `direction_lit`, ne change pas).
alter table public.collectes_mtn add column if not exists rapprochee jsonb;


-- ── 2. RANGER UNE ENTRÉE DU REGISTRE SUR SA PIÈCE ─────────────────────────
create or replace function public.range_sur_sa_piece(p_registre text, p_cle text, p_piece_id text, p_par jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_reg       text := btrim(coalesce(p_registre, ''));
  v_cle_in    text := btrim(coalesce(p_cle, ''));
  v_piece_id  text := btrim(coalesce(p_piece_id, ''));
  v_direction boolean := coalesce(jsonb_typeof(p_par) = 'object' and p_par -> 'direction' = 'true'::jsonb, false);
  v_par       text;
  v_le        text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ligne     public.payments%rowtype;
  v_piece     public.invoices%rowtype;
  v_ld        jsonb;
  v_pd        jsonb;
  v_entree    jsonb;
  v_xof       numeric;
  v_raison    text;
  v_formes    text[];
  v_rdv       text;
  v_reste     double precision;
  v_client    text;
  v_quand     timestamptz;
  v_local     timestamp;
  v_payele    text;
  v_cle       text;
  v_marque    jsonb;
  v_r         jsonb;
  v_range     jsonb;
  v_verse     numeric;
  v_surplus   numeric;
  v_pas       jsonb;
  v_ranges    jsonb;
begin
  if not public.porte_du_serveur() then
    return jsonb_build_object('ok', false, 'raison', 'reserve_au_serveur');
  end if;
  if v_reg = '' or v_cle_in = '' or v_piece_id = '' or length(v_reg) > 120 or length(v_cle_in) > 240 or length(v_piece_id) > 120 then
    return jsonb_build_object('ok', false, 'raison', 'sans_identifiant');
  end if;
  v_par := left(coalesce(nullif(btrim(coalesce(case when jsonb_typeof(p_par -> 'par') = 'string' then p_par ->> 'par' end, '')), ''),
                         case when v_direction then 'La direction' else 'L''équipe' end), 80);

  -- LA LIGNE DU REGISTRE, SOUS VERROU : deux mains qui rangent la même
  -- entrée passent l'une après l'autre ; la seconde ne la trouve plus.
  select * into v_ligne from public.payments where id = v_reg for update;
  if v_ligne.id is null then
    return jsonb_build_object('ok', false, 'raison', 'registre_introuvable');
  end if;
  v_ld := coalesce(v_ligne.data, '{}'::jsonb);
  if coalesce(v_ld ->> 'provider', 'kkiapay') <> 'kkiapay' or coalesce(v_ld ->> 'status', 'success') <> 'success' then
    return jsonb_build_object('ok', false, 'raison', 'pas_un_paiement_kkiapay');
  end if;
  v_entree := case when jsonb_typeof(v_ld -> 'aRapprocherDe') = 'object' then v_ld -> 'aRapprocherDe' -> v_cle_in end;
  if v_entree is null or jsonb_typeof(v_entree) <> 'object' then
    return jsonb_build_object('ok', false, 'raison', 'entree_introuvable');
  end if;
  v_xof := round(public.porte_nombre(v_entree -> 'xof')::numeric);
  if not (v_xof > 0) then
    return jsonb_build_object('ok', false, 'raison', 'entree_introuvable');
  end if;
  v_raison := coalesce(nullif(btrim(coalesce(v_entree ->> 'raison', '')), ''), 'trop_percu');

  -- LA PIÈCE, SOUS VERROU (la porte la reprend dans la même transaction).
  select * into v_piece from public.invoices where id = v_piece_id for update;
  if v_piece.id is null then
    return jsonb_build_object('ok', false, 'raison', 'piece_introuvable');
  end if;
  v_pd := coalesce(v_piece.data, '{}'::jsonb);
  if coalesce(v_pd ->> 'kind', 'facture') <> 'facture' then
    return jsonb_build_object('ok', false, 'raison', 'pas_une_facture');
  end if;
  if coalesce(v_pd ->> 'status', '') = 'annulée' then
    return jsonb_build_object('ok', false, 'raison', 'piece_annulee');
  end if;
  if jsonb_typeof(v_pd -> 'fx') = 'object' then
    return jsonb_build_object('ok', false, 'raison', 'piece_en_devise');
  end if;
  if nullif(btrim(coalesce(v_ligne.branch_id, '')), '') is not null and nullif(btrim(coalesce(v_piece.branch_id, '')), '') is not null
     and btrim(v_ligne.branch_id) <> btrim(v_piece.branch_id) then
    return jsonb_build_object('ok', false, 'raison', 'autre_maison');
  end if;

  -- LA CRITIQUE #6 : une pièce qui porte déjà cette transaction (sous sa clé,
  -- une clé dérivée, ou la référence d'un TPE sous ses deux formes), ou dont
  -- le rendez-vous la porte, ne la reçoit pas une seconde fois.
  v_formes := array[v_reg, case when v_reg ~* '^rcp_' then regexp_replace(v_reg, '^rcp_', '', 'i') else 'rcp_' || v_reg end];
  if exists (
    select 1
      from jsonb_array_elements(case when jsonb_typeof(v_pd -> 'payments') = 'array' then v_pd -> 'payments' else '[]'::jsonb end) x
     where jsonb_typeof(x) = 'object'
       and (coalesce(x ->> 'id', '') = 'kkia-' || v_reg
            or starts_with(coalesce(x ->> 'id', ''), 'kkia-' || v_reg || '-')
            or regexp_replace(coalesce(x #>> '{trace,kkiapay,ref}', ''), '\s+', '', 'g') = any(v_formes)
            or regexp_replace(coalesce(x #>> '{trace,kkiapay,repondSous}', ''), '\s+', '', 'g') = any(v_formes))) then
    return jsonb_build_object('ok', false, 'raison', 'porte_deja_la_transaction');
  end if;
  v_rdv := nullif(btrim(coalesce(v_pd ->> 'apptId', '')), '');
  if v_rdv is not null and exists (
    select 1
      from public.appointments a,
           jsonb_array_elements(case when jsonb_typeof(a.data -> 'payments') = 'array' then a.data -> 'payments' else '[]'::jsonb end) x
     where a.id = v_rdv and jsonb_typeof(x) = 'object'
       and (coalesce(x ->> 'id', '') = 'kkia-' || v_reg or starts_with(coalesce(x ->> 'id', ''), 'kkia-' || v_reg || '-'))) then
    return jsonb_build_object('ok', false, 'raison', 'porte_deja_la_transaction');
  end if;

  v_reste := public.reste_de_la_piece(v_pd);
  if not (v_reste > 0) then
    return jsonb_build_object('ok', false, 'raison', 'piece_deja_reglee', 'resteXof', 0);
  end if;

  -- L'ÉQUIPE POSE CE QUI VA TOUT ENTIER SUR LA PIÈCE DE SA CLIENTE ; LE RESTE
  -- EST À LA DIRECTION (décision DA).
  if not v_direction then
    if v_raison = 'trop_percu' then
      return jsonb_build_object('ok', false, 'raison', 'pour_la_direction', 'pourquoi', 'trop_percu');
    end if;
    if jsonb_typeof(v_ld -> 'pasAElle') = 'object' and (v_ld -> 'pasAElle') ? v_cle_in then
      return jsonb_build_object('ok', false, 'raison', 'pour_la_direction', 'pourquoi', 'pas_a_elle');
    end if;
    v_client := nullif(btrim(coalesce(v_ld ->> 'clientId', '')), '');
    if v_client is null then
      return jsonb_build_object('ok', false, 'raison', 'pour_la_direction', 'pourquoi', 'cliente_inconnue');
    end if;
    if v_client is distinct from nullif(btrim(coalesce(v_pd ->> 'clientId', '')), '')
       and v_client is distinct from nullif(btrim(coalesce(v_pd ->> 'forClientId', '')), '') then
      return jsonb_build_object('ok', false, 'raison', 'autre_cliente');
    end if;
    if v_xof > round(v_reste::numeric) then
      return jsonb_build_object('ok', false, 'raison', 'depasse_le_reste', 'resteXof', round(v_reste::numeric));
    end if;
  end if;

  -- L'HEURE DE L'ARGENT : son arrivée au registre (sinon celle de l'entrée),
  -- au jour de Cotonou (UTC+1 toute l'année).
  begin
    v_quand := nullif(btrim(coalesce(v_ld ->> 'at', '')), '')::timestamptz;
  exception when others then
    v_quand := null;
  end;
  if v_quand is null then
    begin
      v_quand := nullif(btrim(coalesce(v_entree ->> 'le', '')), '')::timestamptz;
    exception when others then
      v_quand := null;
    end;
  end if;
  v_quand := coalesce(v_quand, now());
  v_local := (v_quand at time zone 'UTC') + interval '1 hour';
  v_payele := to_char(v_quand at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_cle := 'kkia-' || v_reg || '-' || v_piece_id;
  v_marque := jsonb_build_object('registre', v_reg, 'cle', v_cle_in, 'raison', v_raison, 'par', v_par, 'direction', v_direction, 'le', v_le);

  -- D'UN TENANT : la porte, l'entrée retirée, la ligne marquée. Un refus au
  -- milieu annule tout ce qui s'est écrit ici (le bloc est un point de reprise).
  begin
    v_r := public.verse_sur_la_piece(v_piece_id, jsonb_build_object(
      'id', v_cle, 'montantXof', v_xof, 'registre', v_reg, 'quand', v_payele,
      'ligne', jsonb_build_object(
        'date', to_char(v_local, 'YYYY-MM-DD'), 'time', to_char(v_local, 'HH24:MI'),
        'method', 'KkiaPay', 'cashbox', 'KkiaPay',
        'note', 'Rangé le soir (à rapprocher) · transaction ' || v_reg,
        'rangeDe', v_marque),
      'trace', jsonb_build_object('transactionId', v_reg, 'payeLe', v_payele, 'recuLe', v_le, 'rangeDe', v_marque),
      'defauts', jsonb_build_object('payment', 'KkiaPay', 'cashbox', 'KkiaPay')));
    if coalesce((v_r ->> 'ok')::boolean, false) is not true
       or coalesce((v_r ->> 'dejaVerse')::boolean, false)
       or not (public.porte_nombre(v_r -> 'versementXof') > 0) then
      raise exception using errcode = 'MNRAN',
        message = coalesce(nullif(v_r ->> 'raison', ''), case when coalesce((v_r ->> 'dejaVerse')::boolean, false) then 'deja_verse' else 'rien_de_pose' end);
    end if;
    v_verse := round(public.porte_nombre(v_r -> 'versementXof')::numeric);
    v_surplus := round(public.porte_nombre(v_r -> 'aRapprocherXof')::numeric);

    -- L'ENTRÉE D'ORIGINE SE RETIRE (ce qui dépasse est déjà rangé sous la clé dérivée).
    v_range := public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null);
    if coalesce((v_range ->> 'ok')::boolean, false) is not true then
      raise exception using errcode = 'MNRAN', message = 'registre_' || coalesce(v_range ->> 'raison', '?');
    end if;

    -- LA LIGNE MARQUÉE, relue (la porte et le registre viennent de l'écrire).
    select data into v_ld from public.payments where id = v_reg;
    v_pas := case when jsonb_typeof(v_ld -> 'pasAElle') = 'object' then (v_ld -> 'pasAElle') - v_cle_in else '{}'::jsonb end;
    v_ranges := case when jsonb_typeof(v_ld -> 'rangeDe') = 'object' then v_ld -> 'rangeDe' else '{}'::jsonb end
                || jsonb_build_object(v_cle_in, jsonb_build_object(
                     'pieceId', v_piece_id, 'numero', v_pd -> 'number', 'cle', v_cle, 'xof', v_verse,
                     'resteAuRegistreXof', v_surplus, 'raison', v_raison, 'par', v_par, 'direction', v_direction, 'le', v_le));
    update public.payments
       set data = (v_ld - 'partnerId' - 'pasAElle' - 'rangeDe')
                  || jsonb_build_object(
                       'partnerId', '',
                       'cibleVisee', coalesce(nullif(btrim(coalesce(v_ld ->> 'cibleVisee', '')), ''), nullif(btrim(coalesce(v_ld ->> 'partnerId', '')), ''), 'a-ranger'),
                       'rangee', true,
                       'poseLe', coalesce(nullif(btrim(coalesce(v_ld ->> 'poseLe', '')), ''), v_le),
                       'posePar', coalesce(nullif(btrim(coalesce(v_ld ->> 'posePar', '')), ''), 'a-ranger'),
                       'rangeDe', v_ranges)
                  || case when v_pas = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('pasAElle', v_pas) end,
           updated_at = now()
     where id = v_reg;
  exception when sqlstate 'MNRAN' then
    return jsonb_build_object('ok', false, 'raison', sqlerrm);
  end;

  return jsonb_build_object('ok', true, 'pieceId', v_piece_id, 'cle', v_cle, 'versementXof', v_verse,
    'resteAuRegistreXof', v_surplus, 'resteXof', v_r -> 'resteXof', 'statut', v_r -> 'statut');
end $$;

revoke all on function public.range_sur_sa_piece(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.range_sur_sa_piece(text, text, text, jsonb) to service_role;


-- ── 3. « PAS À ELLE » ─────────────────────────────────────────────────────
-- La marque, avec son mot, sur une entrée « à rapprocher » : l'équipe ne la
-- pose plus, elle passe à la direction. Sans mot, la marque se lève (la
-- fonction `a-ranger` ne le permet qu'à la direction).
create or replace function public.marque_pas_a_elle(p_registre text, p_cle text, p_par jsonb, p_mot text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_reg       text := btrim(coalesce(p_registre, ''));
  v_cle       text := btrim(coalesce(p_cle, ''));
  v_mot       text := left(btrim(regexp_replace(coalesce(p_mot, ''), '\s+', ' ', 'g')), 280);
  v_direction boolean := coalesce(jsonb_typeof(p_par) = 'object' and p_par -> 'direction' = 'true'::jsonb, false);
  v_par       text;
  v_le        text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_ligne     public.payments%rowtype;
  v_pas       jsonb;
begin
  if not public.porte_du_serveur() then
    return jsonb_build_object('ok', false, 'raison', 'reserve_au_serveur');
  end if;
  if v_reg = '' or v_cle = '' then
    return jsonb_build_object('ok', false, 'raison', 'sans_identifiant');
  end if;
  v_par := left(coalesce(nullif(btrim(coalesce(case when jsonb_typeof(p_par -> 'par') = 'string' then p_par ->> 'par' end, '')), ''),
                         case when v_direction then 'La direction' else 'L''équipe' end), 80);
  select * into v_ligne from public.payments where id = v_reg for update;
  if v_ligne.id is null then
    return jsonb_build_object('ok', false, 'raison', 'registre_introuvable');
  end if;
  if not (jsonb_typeof(v_ligne.data -> 'aRapprocherDe') = 'object' and (v_ligne.data -> 'aRapprocherDe') ? v_cle) then
    return jsonb_build_object('ok', false, 'raison', 'entree_introuvable');
  end if;
  v_pas := case when jsonb_typeof(v_ligne.data -> 'pasAElle') = 'object' then v_ligne.data -> 'pasAElle' else '{}'::jsonb end;
  if v_mot = '' then
    if not (v_pas ? v_cle) then
      return jsonb_build_object('ok', true, 'deja', true);
    end if;
    v_pas := v_pas - v_cle;
  else
    if char_length(v_mot) < 3 then
      return jsonb_build_object('ok', false, 'raison', 'mot_trop_court');
    end if;
    v_pas := v_pas || jsonb_build_object(v_cle, jsonb_build_object('par', v_par, 'direction', v_direction, 'le', v_le, 'mot', v_mot));
  end if;
  update public.payments
     set data = (data - 'pasAElle') || case when v_pas = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('pasAElle', v_pas) end,
         updated_at = now()
   where id = v_reg;
  return jsonb_build_object('ok', true, 'deja', false, 'pasAElle', v_pas -> v_cle);
end $$;

revoke all on function public.marque_pas_a_elle(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.marque_pas_a_elle(text, text, jsonb, text) to service_role;


-- ── 4. LE BANC INTÉRIEUR ──────────────────────────────────────────────────
-- Aucune table n'est touchée. Une promesse qui ne tient pas lève une erreur :
-- la migration entière s'annule.
do $banc$
declare
  f text;
begin
  foreach f in array array['public.range_sur_sa_piece(text, text, text, jsonb)', 'public.marque_pas_a_elle(text, text, jsonb, text)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute')
       or not has_function_privilege('service_role', f, 'execute') then
      raise exception 'BANC 0300 : % n''est pas réservée au serveur', f;
    end if;
    if not (select prosecdef from pg_proc where oid = to_regprocedure(f)) then
      raise exception 'BANC 0300 : % ne tourne pas avec les droits de la base', f;
    end if;
  end loop;
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'collectes_mtn' and column_name = 'rapprochee') is distinct from 'jsonb' then
    raise exception 'BANC 0300 : la colonne rapprochee manque';
  end if;
  -- La porte est appelée avec la clé dérivée, et l'entrée d'origine retirée par le registre.
  if position('''kkia-'' || v_reg || ''-'' || v_piece_id' in pg_get_functiondef(to_regprocedure('public.range_sur_sa_piece(text, text, text, jsonb)'))) = 0
     or position('public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null)' in pg_get_functiondef(to_regprocedure('public.range_sur_sa_piece(text, text, text, jsonb)'))) = 0 then
    raise exception 'BANC 0300 : la clé dérivée ou le retrait de l''entrée manquent';
  end if;
end $banc$;
-- ⟨/0300⟩


-- ── APRÈS 0300 : les cas, puis le verdict, puis tout est annulé ──────────
do $essai$
declare
  d        jsonb;
  l        jsonb;
  r        jsonb;
  manque   text[] := array[]::text[];
  equipe   constant jsonb := '{"par":"Essai équipe","direction":false}'::jsonb;
  dir      constant jsonb := '{"par":"Essai direction","direction":true}'::jsonb;
  cle1     constant text := 'kkia-essai-soir-t1-essai-soir-f1';
begin
  insert into public.invoices (id, branch_id, data) values
    ('essai-soir-f1', null, pg_temp.essai_soir_piece('essai-soir-c1', 12000,
       '[{"id":"pay-essai-soir-1","amountXof":5000,"method":"Espèces","cashbox":"Caisse","date":"2000-01-01","time":"10:00"}]'::jsonb, null)),
    ('essai-soir-f2', null, pg_temp.essai_soir_piece('essai-soir-c1', 10000, '[]'::jsonb, null)),
    ('essai-soir-f3', null, pg_temp.essai_soir_piece('essai-soir-c1', 20000,
       '[{"id":"kkia-essai-soir-t3","amountXof":15000,"method":"KkiaPay","cashbox":"KkiaPay","date":"2000-01-01","time":"10:00"}]'::jsonb, null)),
    ('essai-soir-f4', null, pg_temp.essai_soir_piece('essai-soir-c2', 9000, '[]'::jsonb, null)),
    ('essai-soir-f5', null, pg_temp.essai_soir_piece('essai-soir-c1', 9000, '[]'::jsonb, '{"status":"annulée"}'::jsonb)),
    ('essai-soir-f6', null, pg_temp.essai_soir_piece('essai-soir-c1', 9000, '[]'::jsonb, '{"kind":"devis"}'::jsonb));
  insert into public.payments (id, branch_id, data) values
    ('essai-soir-t1', null, pg_temp.essai_soir_ligne('essai-soir-t1', 'kkia-essai-soir-t1', 8000, 'piece_introuvable', '{"partnerId":"reg-essai-soir-r1"}'::jsonb)),
    ('essai-soir-t2', null, pg_temp.essai_soir_ligne('essai-soir-t2', 'sous_paye', 3000, 'sous_paye', '{"partnerId":"","cibleVisee":"essai-soir-rdv"}'::jsonb)),
    ('essai-soir-t3', null, pg_temp.essai_soir_ligne('essai-soir-t3', 'kkia-essai-soir-t3', 2000, 'trop_percu', '{"partnerId":"reg-essai-soir-r3"}'::jsonb)),
    ('essai-soir-t4', null, pg_temp.essai_soir_ligne('essai-soir-t4', 'kkia-essai-soir-t4', 4000, 'piece_introuvable', '{"partnerId":"reg-essai-soir-r4"}'::jsonb));

  -- 1. L'équipe, plus que le reste (8 000 F sur 7 000 F dus).
  r := public.range_sur_sa_piece('essai-soir-t1', 'kkia-essai-soir-t1', 'essai-soir-f1', equipe);
  if r ->> 'raison' is distinct from 'depasse_le_reste' or (r ->> 'resteXof')::numeric is distinct from 7000 then
    manque := manque || ('1 : plus que le reste passe pour l''équipe (' || r::text || ')');
  end if;
  if pg_temp.essai_soir_ids((select data from public.invoices where id = 'essai-soir-f1')) is distinct from 'pay-essai-soir-1'
     or not ((select data from public.payments where id = 'essai-soir-t1') -> 'aRapprocherDe' ? 'kkia-essai-soir-t1') then
    manque := manque || '1 : un refus a écrit quelque chose'::text;
  end if;

  -- 2. L'équipe, un trop-perçu.
  r := public.range_sur_sa_piece('essai-soir-t3', 'kkia-essai-soir-t3', 'essai-soir-f2', equipe);
  if r ->> 'raison' is distinct from 'pour_la_direction' or r ->> 'pourquoi' is distinct from 'trop_percu' then
    manque := manque || ('2 : un trop-perçu passe pour l''équipe (' || r::text || ')');
  end if;

  -- 3. L'équipe, la pièce d'une autre cliente.
  r := public.range_sur_sa_piece('essai-soir-t2', 'sous_paye', 'essai-soir-f4', equipe);
  if r ->> 'raison' is distinct from 'autre_cliente' then
    manque := manque || ('3 : la pièce d''une autre cliente passe pour l''équipe (' || r::text || ')');
  end if;

  -- 4. La direction, la pièce qui porte déjà la transaction (critique #6).
  r := public.range_sur_sa_piece('essai-soir-t3', 'kkia-essai-soir-t3', 'essai-soir-f3', dir);
  if r ->> 'raison' is distinct from 'porte_deja_la_transaction' then
    manque := manque || ('4 : la transaction se pose deux fois sur la même pièce (' || r::text || ')');
  end if;

  -- 5. La direction range 8 000 F sur une pièce qui doit 7 000 F.
  r := public.range_sur_sa_piece('essai-soir-t1', 'kkia-essai-soir-t1', 'essai-soir-f1', dir);
  if coalesce((r ->> 'ok')::boolean, false) is not true or (r ->> 'versementXof')::numeric is distinct from 7000
     or (r ->> 'resteAuRegistreXof')::numeric is distinct from 1000 or r ->> 'cle' is distinct from cle1 then
    manque := manque || ('5 : la direction ne range pas (' || r::text || ')');
  end if;
  select data into d from public.invoices where id = 'essai-soir-f1';
  if pg_temp.essai_soir_ids(d) is distinct from 'pay-essai-soir-1,' || cle1 or d ->> 'status' is distinct from 'payée' then
    manque := manque || ('5 : la pièce ne porte pas le versement rangé (' || pg_temp.essai_soir_ids(d) || ', ' || coalesce(d ->> 'status', '?') || ')');
  end if;
  if (d -> 'payments' -> 1 ->> 'date') is distinct from '2000-01-02' or (d -> 'payments' -> 1 ->> 'time') is distinct from '11:00'
     or (d -> 'payments' -> 1 ->> 'cashbox') is distinct from 'KkiaPay' or (d -> 'payments' -> 1 -> 'rangeDe' ->> 'cle') is distinct from 'kkia-essai-soir-t1' then
    manque := manque || ('5 : le versement rangé n''est pas au jour de l''arrivée, dans sa caisse, avec sa trace (' || coalesce((d -> 'payments' -> 1)::text, '?') || ')');
  end if;
  if (d -> 'reglementsEnLigne' -> 0 ->> 'id') is distinct from cle1 or (d -> 'reglementsEnLigne' -> 0 ->> 'recuLe') is null
     or (d -> 'reglementsEnLigne' -> 0 ->> 'transactionId') is distinct from 'essai-soir-t1' then
    manque := manque || '5 : la trace en ligne manque, ou ne dit pas le reçu déjà fait'::text;
  end if;
  select data into l from public.payments where id = 'essai-soir-t1';
  if (l -> 'aRapprocherDe') ? 'kkia-essai-soir-t1' or (l -> 'aRapprocherDe' -> cle1 ->> 'xof')::numeric is distinct from 1000
     or (l -> 'aRapprocherDe' -> cle1 ->> 'raison') is distinct from 'trop_percu' or (l ->> 'aRapprocherXof')::numeric is distinct from 1000 then
    manque := manque || ('5 : le registre ne dit pas ce qui reste (' || coalesce((l -> 'aRapprocherDe')::text, 'rien') || ')');
  end if;
  if l ->> 'partnerId' is distinct from '' or l ->> 'cibleVisee' is distinct from 'reg-essai-soir-r1' or l -> 'rangee' is distinct from 'true'::jsonb
     or l ->> 'poseLe' is null or (l -> 'rangeDe' -> 'kkia-essai-soir-t1' ->> 'pieceId') is distinct from 'essai-soir-f1'
     or (l -> 'rangeDe' -> 'kkia-essai-soir-t1' ->> 'xof')::numeric is distinct from 7000 then
    manque := manque || ('5 : la ligne du registre n''est pas marquée (' || l::text || ')');
  end if;

  -- 6. Rejoué.
  r := public.range_sur_sa_piece('essai-soir-t1', 'kkia-essai-soir-t1', 'essai-soir-f1', dir);
  if r ->> 'raison' is distinct from 'entree_introuvable'
     or pg_temp.essai_soir_ids((select data from public.invoices where id = 'essai-soir-f1')) is distinct from 'pay-essai-soir-1,' || cle1 then
    manque := manque || ('6 : rejoué, le rangement se refait (' || r::text || ')');
  end if;

  -- 7. L'équipe range le paiement court sur la pièce de sa cliente.
  r := public.range_sur_sa_piece('essai-soir-t2', 'sous_paye', 'essai-soir-f2', equipe);
  select data into d from public.invoices where id = 'essai-soir-f2';
  select data into l from public.payments where id = 'essai-soir-t2';
  if coalesce((r ->> 'ok')::boolean, false) is not true or pg_temp.essai_soir_ids(d) is distinct from 'kkia-essai-soir-t2-essai-soir-f2'
     or d ->> 'status' is distinct from 'envoyée' or l ? 'aRapprocherDe' or l ? 'aRapprocherXof' or l ? 'aRapprocher'
     or l ->> 'cibleVisee' is distinct from 'essai-soir-rdv' then
    manque := manque || ('7 : l''équipe ne range pas le paiement court (' || coalesce(r::text, '?') || ')');
  end if;

  -- 8. « Pas à elle ».
  r := public.marque_pas_a_elle('essai-soir-t4', 'kkia-essai-soir-t4', equipe, 'pas la bonne cliente');
  if coalesce((r ->> 'ok')::boolean, false) is not true then
    manque := manque || ('8 : la marque ne se pose pas (' || r::text || ')');
  end if;
  r := public.range_sur_sa_piece('essai-soir-t4', 'kkia-essai-soir-t4', 'essai-soir-f2', equipe);
  if r ->> 'raison' is distinct from 'pour_la_direction' or r ->> 'pourquoi' is distinct from 'pas_a_elle' then
    manque := manque || ('8 : marquée « pas à elle », l''entrée passe pour l''équipe (' || r::text || ')');
  end if;
  r := public.marque_pas_a_elle('essai-soir-t4', 'kkia-essai-soir-t4', dir, 'ab');
  if r ->> 'raison' is distinct from 'mot_trop_court' then
    manque := manque || '8 : un mot de deux signes passe'::text;
  end if;
  r := public.marque_pas_a_elle('essai-soir-t4', 'kkia-essai-soir-t4', dir, null);
  if (select data from public.payments where id = 'essai-soir-t4') ? 'pasAElle' then
    manque := manque || '8 : la marque ne se lève pas'::text;
  end if;
  perform public.marque_pas_a_elle('essai-soir-t4', 'kkia-essai-soir-t4', equipe, 'pas la bonne cliente');
  r := public.range_sur_sa_piece('essai-soir-t4', 'kkia-essai-soir-t4', 'essai-soir-f2', dir);
  select data into l from public.payments where id = 'essai-soir-t4';
  if coalesce((r ->> 'ok')::boolean, false) is not true or l ? 'pasAElle' or l ? 'aRapprocherDe' then
    manque := manque || ('8 : la direction ne range pas l''entrée marquée, ou la marque reste (' || coalesce(r::text, '?') || ')');
  end if;

  -- 9. Une pièce annulée, un devis, une pièce inconnue, une ligne inconnue.
  if (public.range_sur_sa_piece('essai-soir-t3', 'kkia-essai-soir-t3', 'essai-soir-f5', dir) ->> 'raison') is distinct from 'piece_annulee'
     or (public.range_sur_sa_piece('essai-soir-t3', 'kkia-essai-soir-t3', 'essai-soir-f6', dir) ->> 'raison') is distinct from 'pas_une_facture'
     or (public.range_sur_sa_piece('essai-soir-t3', 'kkia-essai-soir-t3', 'essai-soir-inconnue', dir) ->> 'raison') is distinct from 'piece_introuvable'
     or (public.range_sur_sa_piece('essai-soir-inconnue', 'x', 'essai-soir-f2', dir) ->> 'raison') is distinct from 'registre_introuvable' then
    manque := manque || '9 : une pièce annulée, un devis ou un inconnu passent'::text;
  end if;

  -- 10. Une écriture ordinaire perd le versement rangé : la garde 0295 le rend.
  update public.invoices set data = data || jsonb_build_object('payments', jsonb_build_array(data -> 'payments' -> 0)) where id = 'essai-soir-f1';
  if pg_temp.essai_soir_ids((select data from public.invoices where id = 'essai-soir-f1')) is distinct from 'pay-essai-soir-1,' || cle1 then
    manque := manque || ('10 : le versement rangé se perd (' || pg_temp.essai_soir_ids((select data from public.invoices where id = 'essai-soir-f1')) || ')');
  end if;

  -- 11. Une session de l'équipe : refusée.
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  if (public.range_sur_sa_piece('essai-soir-t3', 'kkia-essai-soir-t3', 'essai-soir-f2', dir) ->> 'raison') is distinct from 'reserve_au_serveur'
     or (public.marque_pas_a_elle('essai-soir-t3', 'kkia-essai-soir-t3', dir, 'une session') ->> 'raison') is distinct from 'reserve_au_serveur' then
    manque := manque || '11 : une session de l''équipe passe'::text;
  end if;
  perform set_config('request.jwt.claims', '', true);

  -- 12. Les droits, la colonne.
  if has_function_privilege('authenticated', 'public.range_sur_sa_piece(text, text, text, jsonb)', 'execute')
     or has_function_privilege('anon', 'public.marque_pas_a_elle(text, text, jsonb, text)', 'execute')
     or (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'collectes_mtn' and column_name = 'rapprochee') is distinct from 'jsonb' then
    manque := manque || '12 : les droits ou la colonne'::text;
  end if;

  if array_length(manque, 1) is null then
    raise exception 'ESSAI 0300 : TIENT (tout est annulé)';
  end if;
  raise exception 'ESSAI 0300 : NE TIENT PAS : %', array_to_string(manque, ' ; ');
end $essai$;
