-- ═══════════════════════════════════════════════════════════════════════════
-- 0300 — LE SOIR RANGE (17 décembre 2026)
--
-- Les Portes du paiement, vague D (le lot L13 du plan du 2 décembre, « À
-- ranger ce soir », décision DA de Yéman : la liste se voit par qui ouvre La
-- journée ; l'équipe pose, la direction tranche ; elle ne retient JAMAIS
-- « Clôturer »).
--
-- LE DÉFAUT. L'argent arrivé sans place évidente (une pièce disparue ou
-- annulée au moment du paiement, un paiement plus court que son dû, le
-- surplus d'un paiement en ligne, l'acompte d'un devis sans place tenue, la
-- commande de la Boutique déjà réglée) est rangé « à rapprocher » sur sa
-- ligne du registre (`payments.aRapprocherDe`, 0266). Rien, ensuite, ne le
-- posait sur une pièce : les gestes étaient éparpillés (Boutique, FedaPay,
-- TPE), et le registre des encaissements le montrait sans geste. Et une
-- collecte MTN que la direction rapprochait dans la vente (V7) restait « à
-- rapprocher » pour le serveur : la page de la cliente le disait encore, et
-- le rendez-vous restait retenu d'une nouvelle demande jusqu'au lendemain.
--
-- CE QUE FAIT CE FICHIER (aucune ligne touchée, rien ne se rejoue seul) :
--   ① `range_sur_sa_piece(registre, clé, pièce, par)` — le serveur seul (la
--      fonction `a-ranger`, qui juge le rôle) — pose UNE entrée « à
--      rapprocher » sur une facture, d'un tenant, sous verrou :
--        · la ligne du registre puis la pièce, verrouillées ; l'entrée doit
--          exister ; la pièce doit être une facture vivante, en francs, de la
--          même maison, qui doit encore quelque chose ;
--        · LA CRITIQUE #6 du plan : jamais la même clé sur deux pièces. Le
--          versement prend une clé DÉRIVÉE, `kkia-<registre>-<pièce>` (celle
--          du foyer, que `montantsPortes` lit déjà : la transaction ne se
--          compte qu'une fois) ; la pièce qui porte déjà cette transaction
--          (`kkia-<registre>`, `kkia-<registre>-…`, la référence d'un TPE
--          sous ses deux formes), ou dont le rendez-vous la porte, est
--          refusée ;
--        · la porte (`verse_sur_la_piece`, 0266 puis 0297) pose ce que la
--          pièce doit ; ce qui dépasse reste au registre, en trop-perçu, sous
--          la clé dérivée ; l'entrée d'origine est retirée
--          (`range_au_registre(…, 0)`) dans la même transaction : une panne
--          au milieu annule tout ;
--        · la ligne du registre est marquée pour qu'AUCUNE AUTRE PORTE ne la
--          reprenne (le précédent du paiement court de `kkiapay-webhook`) :
--          `partnerId` vide, la cible gardée dans `cibleVisee`, `rangee`,
--          `poseLe` (les relèves de la Boutique et du devis, le filet de
--          `regler-la-seance`, « C'est son paiement » du TPE la sautent), et
--          la trace `rangeDe[<clé>]` (la pièce, la clé dérivée, le montant,
--          qui, quand) ;
--        · L'ÉQUIPE pose seulement ce qui va tout entier sur la pièce de SA
--          cliente (la cliente de la ligne est celle qui paie la pièce, ou
--          celle qui y est soignée), jamais un trop-perçu ni une entrée
--          marquée « pas à elle » ; LA DIRECTION (`direction` dans `par`,
--          que seule la fonction pose après avoir relu son rôle) pose où elle
--          veut ;
--        · le versement porte l'heure de l'ARRIVÉE de l'argent (le registre,
--          au jour de Cotonou) : la caisse KkiaPay du jour où l'argent est
--          entré ne change pas de total ; sa trace (`reglementsEnLigne`) dit
--          `recuLe` : le Trône n'envoie pas de reçu WhatsApp pour un geste de
--          rangement du soir.
--   ② `marque_pas_a_elle(registre, clé, par, mot)` — le serveur seul — la
--      marque « Pas à elle », avec un mot (trois signes au moins), sur une
--      entrée : elle passe à la direction. Sans mot, la marque se lève.
--   ③ `collectes_mtn.rapprochee` (jsonb, nulle) : la direction a rapproché
--      cette collecte dans la vente ; la fonction `collecte-mtn` (action
--      `rapprochee`) l'écrit SANS RIEN REPOSER (qui, quand, la pièce, ce qui
--      s'y est posé, le merci, l'écart), et la lit : la page dit « reçu »,
--      le rendez-vous n'est plus retenu.
--
-- CE QU'ELLE SUPPOSE : la porte (0266, ou celle de 0297, que M1 met en ligne
-- avant ce fichier : les deux posent de même un versement sans merci) et le
-- registre (`range_au_registre`, 0266), la collecte MTN (0200). Rien n'est
-- posé si l'un manque (section 0). Elle ne remplace AUCUNE fonction : pas
-- de garde d'empreinte.
--
-- RETOUR ARRIÈRE (la fonction `a-ranger` répond alors « injoignable », le
-- Trône garde sa liste en lecture) :
--   drop function if exists public.range_sur_sa_piece(text, text, text, jsonb);
--   drop function if exists public.marque_pas_a_elle(text, text, jsonb, text);
-- La colonne `rapprochee` peut rester (personne d'autre ne la lit) ; l'ôter
-- perd les marques de la direction, qui rapprochera de nouveau :
--   alter table public.collectes_mtn drop column if exists rapprochee;
-- Ce qui a été rangé reste rangé : ce sont des versements de la porte.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';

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


-- ── 5. CONTRÔLE ───────────────────────────────────────────────────────────
-- Attendu : trois lignes. Les deux fonctions : `definer` vrai, `anon` et
-- `equipe` faux, `service` vrai. La colonne : `rapprochee` jsonb.
select p.proname::text as quoi,
       p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as equipe,
       has_function_privilege('service_role', p.oid, 'execute') as service,
       array_to_string(p.proconfig, ' ') as reglages
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('range_sur_sa_piece', 'marque_pas_a_elle')
union all
select 'collectes_mtn.' || column_name, null, null, null, null, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'collectes_mtn' and column_name = 'rapprochee'
 order by 1;
