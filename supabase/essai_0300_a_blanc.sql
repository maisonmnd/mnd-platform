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
--      cible gardée, `rangee`, `poseLe`, `rangeDe`), la trace porte
--      `rangeDe` et pas `recuLe` (m1 : aucun « reçu parti » qui n'est pas parti) ;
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
--  12. les droits et la colonne `rapprochee` ;
--  13. M1 : l'équipe, une séance déjà réglée payée deux fois : à la direction ;
--  14. G2, le scénario de la contre-relecture : une pièce payée en espèces,
--      la transaction de 10 000 F passe la porte (« déjà réglée »), la
--      direction la range sur une autre pièce, la porte est REJOUÉE sur la
--      première : le registre ne la recrée pas, rien ne se range une seconde
--      fois ; 10 000 F reçus, 10 000 F posés ;
--  15. M2 : le surplus d'un rangement ne se range pas sur sa propre pièce
--      (`meme_piece`) ;
--  16. question 1 : un trop-perçu sur la pièce qui porte la transaction,
--      qui a grandi : la direction, au plus le reste, sous la clé dérivée ;
--      l'équipe non ; une pièce qui n'a pas grandi : refusée ;
--  17. M5 : « Rendu à la cliente » d'une part KkiaPay : l'entrée et la sortie
--      hors activité, ensemble, au jour du geste ; l'entrée consommée, la
--      ligne marquée ; rejoué, rien de plus ; l'équipe, un mot trop court,
--      une caisse inconnue : refusés, rien d'écrit ; la porte rejouée ne
--      recrée pas la part rendue ;
--  18. M5 : « En avoir » : un dépôt au compte de la cliente, caisse KkiaPay ;
--  19. M5 : l'excédent d'une collecte MTN rapprochée, rendu (l'entrée et la
--      sortie, caisse « MTN Collection »), puis déjà tranché ; un mot seul
--      n'écrit que lui.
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
     or to_regclass('public.appointments') is null
     or to_regclass('public.cashboxes') is null
     or to_regclass('public.credit_movements') is null
     or to_regclass('public.entrees_hors_activite') is null
     or to_regclass('public.clients') is null
     or to_regclass('public.families') is null then
    raise exception '0300 : la porte (0266), le registre, la collecte MTN (0200), les caisses, les avoirs ou les mouvements hors activité manquent : rien n''est posé';
  end if;
end $suppose$;

-- LA GARDE D'EMPREINTE (le modèle de 0297) : ce fichier remplace
-- `range_au_registre` par le texte de 0266 et une garde. Si une autre session
-- l'a redéfinie entre-temps, la remplacer effacerait son travail sans rien
-- dire : l'empreinte du corps en base (md5 de `prosrc`, retours chariot
-- ôtés) doit être celle de 0266, ou celle que pose ce fichier (le rejeu).
-- Toute autre arrête tout, avant la moindre écriture, et la dit. Les deux
-- empreintes se recalculent depuis les textes (banc verifie-a-ranger) :
-- après toute retouche du corps ci-dessous, recalculer la seconde.
do $garde$
declare
  v_empreinte text;
begin
  select md5(replace(prosrc, chr(13), '')) into v_empreinte
    from pg_proc where oid = to_regprocedure('public.range_au_registre(text, text, numeric, text, jsonb)');
  if v_empreinte is null or v_empreinte not in ('b03f87b7aa08a38c2522bde46c4fec09', '53be3eb48e1342399cc61292c18cb708') then
    raise exception '0300 : range_au_registre en base n''est ni celle de 0266 ni celle de 0300 (empreinte %) : rien n''est posé, relire la base', coalesce(v_empreinte, 'absente');
  end if;
end $garde$;


-- ── 1. LA COLLECTE RAPPROCHÉE ─────────────────────────────────────────────
-- Écrite par `collecte-mtn` (action `rapprochee`, la direction seule) après
-- « Encaissé » dans la vente : { par, le, pieceId, numero, poseXof, merciXof,
-- ecartXof }, puis `excedent` quand la direction a tranché l'écart
-- (`tranche_l_excedent_mtn`). Lue par la direction seule (la règle de 0200,
-- `direction_lit`, ne change pas).
alter table public.collectes_mtn add column if not exists rapprochee jsonb;


-- ── 2. LE REGISTRE : UNE PART RANGÉE NE RENAÎT PAS (G2) ───────────────────
-- Le texte de 0266, mot pour mot, et une garde. Ses droits sont ceux de 0266
-- (le service seul) : `create or replace` les garde (le banc le vérifie).
create or replace function public.range_au_registre(p_id text, p_cle text, p_xof numeric, p_raison text, p_detail jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_ligne  public.payments%rowtype;
  v_de     jsonb;
  v_xof    numeric := round(greatest(0, coalesce(p_xof, 0)));
  v_raison text := coalesce(nullif(btrim(coalesce(p_raison, '')), ''), 'trop_percu');
  v_quand  text := coalesce(nullif(btrim(coalesce(p_detail ->> 'le', '')), ''),
                            to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
  v_total  numeric;
  v_tete   text;
begin
  if not public.porte_du_serveur() then
    return jsonb_build_object('ok', false, 'raison', 'reserve_au_serveur');
  end if;
  if coalesce(btrim(p_id), '') = '' or coalesce(btrim(p_cle), '') = '' then
    return jsonb_build_object('ok', false, 'raison', 'sans_identifiant');
  end if;

  select * into v_ligne from public.payments where id = p_id for update;
  if v_ligne.id is null then
    return jsonb_build_object('ok', false, 'raison', 'registre_introuvable');
  end if;
  v_de := case when jsonb_typeof(v_ligne.data -> 'aRapprocherDe') = 'object' then v_ligne.data -> 'aRapprocherDe' else '{}'::jsonb end;

  -- G2 (0300) : UNE PART RANGÉE NE RENAÎT PAS. Sous le verrou de la ligne :
  -- une porte rejouée (elle avait lu le `partnerId` avant le rangement) ne
  -- recrée pas une clé que le soir a rangée (`rangeDe`). Elle passe sans
  -- bruit : la porte répond comme avant, rien ne s'écrit.
  if v_xof > 0 and not (v_de ? p_cle)
     and jsonb_typeof(v_ligne.data -> 'rangeDe') = 'object' and (v_ligne.data -> 'rangeDe') ? p_cle then
    return jsonb_build_object('ok', true, 'deja', true, 'rangee', true, 'aRapprocherXof', coalesce((v_ligne.data ->> 'aRapprocherXof')::numeric, 0));
  end if;

  if v_xof <= 0 then
    if not (v_de ? p_cle) then
      return jsonb_build_object('ok', true, 'deja', true, 'aRapprocherXof', coalesce((v_ligne.data ->> 'aRapprocherXof')::numeric, 0));
    end if;
    v_de := v_de - p_cle;
  else
    -- La même clé, la même somme, la même raison : rien à écrire.
    if (v_de ? p_cle) and (v_de -> p_cle ->> 'xof') = v_xof::text and (v_de -> p_cle ->> 'raison') = v_raison then
      return jsonb_build_object('ok', true, 'deja', true, 'aRapprocherXof', coalesce((v_ligne.data ->> 'aRapprocherXof')::numeric, 0));
    end if;
    v_de := v_de || jsonb_build_object(p_cle,
      (coalesce(case when jsonb_typeof(p_detail) = 'object' then p_detail else '{}'::jsonb end, '{}'::jsonb) - 'le')
      || jsonb_build_object('xof', v_xof, 'raison', v_raison, 'le', v_quand));
  end if;

  select coalesce(sum(case when (e.value ->> 'xof') ~ '^[0-9]+(\.[0-9]+)?$' then (e.value ->> 'xof')::numeric else 0 end), 0)
    into v_total from jsonb_each(v_de) e;
  select e.value ->> 'raison' into v_tete from jsonb_each(v_de) e
   order by case when (e.value ->> 'xof') ~ '^[0-9]+(\.[0-9]+)?$' then (e.value ->> 'xof')::numeric else 0 end desc, e.key collate "C"
   limit 1;

  update public.payments
     set data = (data - 'aRapprocher' - 'aRapprocherXof' - 'aRapprocherDe')
                || case when v_de = '{}'::jsonb then '{}'::jsonb
                        else jsonb_build_object('aRapprocher', coalesce(v_tete, v_raison), 'aRapprocherXof', v_total, 'aRapprocherDe', v_de) end,
         updated_at = now()
   where id = p_id;

  return jsonb_build_object('ok', true, 'deja', false, 'aRapprocherXof', v_total);
end $$;


-- ── 3. RANGER UNE ENTRÉE DU REGISTRE SUR SA PIÈCE ─────────────────────────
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
  v_propre    boolean;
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

  -- LA CLÉ DÉRIVÉE, et ce qu'elle interdit (M2) : l'entrée qui porte déjà ce
  -- nom (le surplus d'un rangement sur cette pièce) ne s'y range pas, son
  -- retrait effacerait le surplus que la porte y écrirait ; une clé dérivée
  -- qui a déjà servi ne sert pas deux fois.
  v_cle := 'kkia-' || v_reg || '-' || v_piece_id;
  if v_cle_in = v_cle then
    return jsonb_build_object('ok', false, 'raison', 'meme_piece');
  end if;
  if jsonb_typeof(v_ld -> 'rangeDe') = 'object' and exists (
       select 1 from jsonb_each(v_ld -> 'rangeDe') e
        where e.key = v_cle or (jsonb_typeof(e.value) = 'object' and e.value ->> 'cle' = v_cle)) then
    return jsonb_build_object('ok', false, 'raison', 'porte_deja_la_transaction');
  end if;

  -- LA CRITIQUE #6 : une pièce qui porte déjà cette transaction (sous sa clé,
  -- une clé dérivée, ou la référence d'un TPE sous ses deux formes), ou dont
  -- le rendez-vous la porte, ne la reçoit pas une seconde fois. L'EXCEPTION
  -- ÉTROITE (question 1) : la direction, un trop-perçu de CETTE pièce (son
  -- entrée la nomme), qui a grandi depuis : seul le versement d'origine de
  -- l'entrée est permis ; toute autre trace de la transaction refuse.
  v_propre := v_direction and coalesce(nullif(btrim(coalesce(v_entree ->> 'pieceId', '')), '') = v_piece_id, false);
  v_formes := array[v_reg, case when v_reg ~* '^rcp_' then regexp_replace(v_reg, '^rcp_', '', 'i') else 'rcp_' || v_reg end];
  if exists (
    select 1
      from jsonb_array_elements(case when jsonb_typeof(v_pd -> 'payments') = 'array' then v_pd -> 'payments' else '[]'::jsonb end) x
     where jsonb_typeof(x) = 'object'
       and not (v_propre and coalesce(x ->> 'id', '') = v_cle_in)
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
  -- EST À LA DIRECTION (décision DA). Un paiement d'une pièce déjà réglée
  -- (séance, devis, commande) est un trop-perçu : à la direction (M1).
  if not v_direction then
    if v_raison in ('trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee') then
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
  v_marque := jsonb_build_object('registre', v_reg, 'cle', v_cle_in, 'raison', v_raison, 'par', v_par, 'direction', v_direction, 'le', v_le);

  -- D'UN TENANT : la porte, l'entrée retirée, la pièce relue, la ligne
  -- marquée. Un refus au milieu annule tout ce qui s'est écrit ici (le bloc
  -- est un point de reprise).
  begin
    v_r := public.verse_sur_la_piece(v_piece_id, jsonb_build_object(
      'id', v_cle, 'montantXof', v_xof, 'registre', v_reg, 'quand', v_payele,
      'ligne', jsonb_build_object(
        'date', to_char(v_local, 'YYYY-MM-DD'), 'time', to_char(v_local, 'HH24:MI'),
        'method', 'KkiaPay', 'cashbox', 'KkiaPay',
        'note', 'Rangé le soir (à rapprocher) · transaction ' || v_reg,
        'rangeDe', v_marque),
      'trace', jsonb_build_object('transactionId', v_reg, 'payeLe', v_payele, 'rangeDe', v_marque),
      'defauts', jsonb_build_object('payment', 'KkiaPay', 'cashbox', 'KkiaPay')));
    if coalesce((v_r ->> 'ok')::boolean, false) is not true
       or coalesce((v_r ->> 'dejaVerse')::boolean, false)
       or not (public.porte_nombre(v_r -> 'versementXof') > 0) then
      raise exception using errcode = 'MNRAN',
        message = coalesce(nullif(v_r ->> 'raison', ''), case when coalesce((v_r ->> 'dejaVerse')::boolean, false) then 'deja_verse' else 'rien_de_pose' end);
    end if;
    v_verse := round(public.porte_nombre(v_r -> 'versementXof')::numeric);
    v_surplus := round(public.porte_nombre(v_r -> 'aRapprocherXof')::numeric);

    -- L'ENTRÉE D'ORIGINE SE RETIRE (ce qui dépasse est déjà rangé sous la clé
    -- dérivée, qui n'est jamais la sienne : `meme_piece` plus haut).
    v_range := public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null);
    if coalesce((v_range ->> 'ok')::boolean, false) is not true then
      raise exception using errcode = 'MNRAN', message = 'registre_' || coalesce(v_range ->> 'raison', '?');
    end if;

    -- LA PIÈCE RELUE (M2) : le versement doit y être. Une garde qui l'aurait
    -- rejeté (0295) ne laisse pas l'entrée retirée et l'argent nulle part.
    if not exists (
      select 1
        from public.invoices i,
             jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) x
       where i.id = v_piece_id and jsonb_typeof(x) = 'object' and x ->> 'id' = v_cle) then
      raise exception using errcode = 'MNRAN', message = 'versement_non_pose';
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


-- ── 4. « PAS À ELLE » ─────────────────────────────────────────────────────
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


-- ── 5. RENDU À LA CLIENTE, OU EN AVOIR : UNE PART DU REGISTRE (M5) ────────
-- La direction seule (`direction` dans `par`, posée par la fonction après
-- avoir relu son rôle). `p_geste` : { geste: 'rendu' | 'avoir', depuis (la
-- caisse d'où l'argent est rendu, KkiaPay par défaut), mot (trois signes au
-- moins pour un rendu), branchId (la maison de qui tranche, pour une ligne
-- sans maison) }. L'argent s'écrit au jour du geste (Cotonou) : un jour déjà
-- clôturé ne change pas.
create or replace function public.tranche_la_part(p_registre text, p_cle text, p_par jsonb, p_geste jsonb)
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
  v_direction boolean := coalesce(jsonb_typeof(p_par) = 'object' and p_par -> 'direction' = 'true'::jsonb, false);
  v_geste     text := case when jsonb_typeof(p_geste -> 'geste') = 'string' then btrim(p_geste ->> 'geste') else '' end;
  v_mot       text := left(btrim(regexp_replace(coalesce(case when jsonb_typeof(p_geste -> 'mot') = 'string' then p_geste ->> 'mot' end, ''), '\s+', ' ', 'g')), 280);
  v_depuis    text := left(btrim(coalesce(case when jsonb_typeof(p_geste -> 'depuis') = 'string' then p_geste ->> 'depuis' end, '')), 80);
  v_par       text;
  v_le        text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_jour      text := to_char((now() at time zone 'UTC') + interval '1 hour', 'YYYY-MM-DD');
  v_ligne     public.payments%rowtype;
  v_ld        jsonb;
  v_entree    jsonb;
  v_xof       numeric;
  v_raison    text;
  v_branche   text;
  v_client    text;
  v_famille   text;
  v_id        text;
  v_ecrit     jsonb;
  v_range     jsonb;
  v_pas       jsonb;
  v_ranges    jsonb;
begin
  if not public.porte_du_serveur() then
    return jsonb_build_object('ok', false, 'raison', 'reserve_au_serveur');
  end if;
  if not v_direction then
    return jsonb_build_object('ok', false, 'raison', 'reserve_a_la_direction');
  end if;
  if v_reg = '' or v_cle = '' or length(v_reg) > 120 or length(v_cle) > 240 then
    return jsonb_build_object('ok', false, 'raison', 'sans_identifiant');
  end if;
  if v_geste not in ('rendu', 'avoir') then
    return jsonb_build_object('ok', false, 'raison', 'geste_inconnu');
  end if;
  if v_geste = 'rendu' and char_length(v_mot) < 3 then
    return jsonb_build_object('ok', false, 'raison', 'mot_trop_court');
  end if;
  v_par := left(coalesce(nullif(btrim(coalesce(case when jsonb_typeof(p_par -> 'par') = 'string' then p_par ->> 'par' end, '')), ''), 'La direction'), 80);

  select * into v_ligne from public.payments where id = v_reg for update;
  if v_ligne.id is null then
    return jsonb_build_object('ok', false, 'raison', 'registre_introuvable');
  end if;
  v_ld := coalesce(v_ligne.data, '{}'::jsonb);
  if coalesce(v_ld ->> 'provider', 'kkiapay') <> 'kkiapay' or coalesce(v_ld ->> 'status', 'success') <> 'success' then
    return jsonb_build_object('ok', false, 'raison', 'pas_un_paiement_kkiapay');
  end if;
  v_entree := case when jsonb_typeof(v_ld -> 'aRapprocherDe') = 'object' then v_ld -> 'aRapprocherDe' -> v_cle end;
  if v_entree is null or jsonb_typeof(v_entree) <> 'object' then
    return jsonb_build_object('ok', false, 'raison', 'entree_introuvable');
  end if;
  v_xof := round(public.porte_nombre(v_entree -> 'xof')::numeric);
  if not (v_xof > 0) then
    return jsonb_build_object('ok', false, 'raison', 'entree_introuvable');
  end if;
  v_raison := coalesce(nullif(btrim(coalesce(v_entree ->> 'raison', '')), ''), 'trop_percu');
  v_branche := coalesce(nullif(btrim(coalesce(v_ligne.branch_id, '')), ''), nullif(btrim(coalesce(v_ld ->> 'branchId', '')), ''),
                        nullif(btrim(coalesce(case when jsonb_typeof(p_geste -> 'branchId') = 'string' then p_geste ->> 'branchId' end, '')), ''));
  if v_branche is null then
    return jsonb_build_object('ok', false, 'raison', 'sans_maison');
  end if;
  v_id := md5(v_reg || '|' || v_cle);

  -- D'UN TENANT : l'argent écrit, l'entrée consommée, la ligne marquée. Un
  -- refus au milieu annule tout ce qui s'est écrit ici.
  begin
    if v_geste = 'rendu' then
      v_depuis := coalesce(nullif(v_depuis, ''), 'KkiaPay');
      if v_depuis <> 'KkiaPay' and not exists (
        select 1 from public.cashboxes b
         where b.branch_id = v_branche and b.data ->> 'name' = v_depuis
           and coalesce(nullif(btrim(coalesce(b.data ->> 'currency', '')), ''), 'XOF') = 'XOF') then
        raise exception using errcode = 'MNRAN', message = 'caisse_inconnue';
      end if;
      -- L'ENTRÉE ET LA SORTIE, ENSEMBLE : l'argent était à part, il passe par
      -- la caisse KkiaPay le temps du geste, et sort de celle qui rend.
      insert into public.entrees_hors_activite (id, branch_id, data) values
        ('rendu-' || v_id || '-entree', v_branche, jsonb_build_object(
          'id', 'rendu-' || v_id || '-entree', 'branchId', v_branche, 'date', v_jour, 'sens', 'entree', 'motif', 'Autre',
          'label', 'Paiement KkiaPay à rendre · transaction ' || v_reg, 'amountXof', v_xof, 'cashbox', 'KkiaPay',
          'note', 'À ranger ce soir, rendu à la cliente par ' || v_par || ' : ' || v_mot)),
        ('rendu-' || v_id || '-sortie', v_branche, jsonb_build_object(
          'id', 'rendu-' || v_id || '-sortie', 'branchId', v_branche, 'date', v_jour, 'sens', 'sortie', 'motif', 'Autre',
          'label', 'Rendu à la cliente · transaction ' || v_reg, 'amountXof', v_xof, 'cashbox', v_depuis,
          'note', 'À ranger ce soir, rendu par ' || v_par || ' : ' || v_mot))
      on conflict (id) do nothing;
      v_ecrit := jsonb_build_object('entree', 'rendu-' || v_id || '-entree', 'sortie', 'rendu-' || v_id || '-sortie', 'depuis', v_depuis);
    else
      -- L'AVOIR : au compte de la cliente de la ligne (sa famille si elle en a une).
      v_client := nullif(btrim(coalesce(v_ld ->> 'clientId', '')), '');
      if v_client is null then
        raise exception using errcode = 'MNRAN', message = 'cliente_inconnue';
      end if;
      select nullif(btrim(coalesce(c.data ->> 'familyId', '')), '') into v_famille from public.clients c where c.id = v_client;
      if v_famille is not null and not exists (select 1 from public.families f where f.id = v_famille) then
        v_famille := null;
      end if;
      insert into public.credit_movements (id, branch_id, data) values
        ('avoir-' || v_id, v_branche, jsonb_build_object(
          'id', 'avoir-' || v_id, 'branchId', v_branche,
          'holderType', case when v_famille is not null then 'family' else 'client' end, 'holderId', coalesce(v_famille, v_client),
          'kind', 'depot', 'amountXof', v_xof, 'date', v_jour, 'cashbox', 'KkiaPay', 'method', 'KkiaPay',
          'note', 'Paiement KkiaPay mis en avoir · transaction ' || v_reg || case when v_mot <> '' then ' · ' || v_mot else '' end))
      on conflict (id) do nothing;
      v_ecrit := jsonb_build_object('avoir', 'avoir-' || v_id, 'holderType', case when v_famille is not null then 'family' else 'client' end);
    end if;

    v_range := public.range_au_registre(v_reg, v_cle, 0::numeric, null, null);
    if coalesce((v_range ->> 'ok')::boolean, false) is not true then
      raise exception using errcode = 'MNRAN', message = 'registre_' || coalesce(v_range ->> 'raison', '?');
    end if;
    select data into v_ld from public.payments where id = v_reg;
    v_pas := case when jsonb_typeof(v_ld -> 'pasAElle') = 'object' then (v_ld -> 'pasAElle') - v_cle else '{}'::jsonb end;
    v_ranges := case when jsonb_typeof(v_ld -> 'rangeDe') = 'object' then v_ld -> 'rangeDe' else '{}'::jsonb end
                || jsonb_build_object(v_cle, jsonb_build_object(
                     'geste', v_geste, 'xof', v_xof, 'raison', v_raison, 'par', v_par, 'direction', true, 'le', v_le, 'jour', v_jour)
                     || case when v_mot <> '' then jsonb_build_object('mot', v_mot) else '{}'::jsonb end
                     || v_ecrit);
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

  return jsonb_build_object('ok', true, 'geste', v_geste, 'xof', v_xof, 'jour', v_jour) || v_ecrit;
end $$;

revoke all on function public.tranche_la_part(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.tranche_la_part(text, text, jsonb, jsonb) to service_role;


-- ── 6. L'EXCÉDENT D'UNE COLLECTE RAPPROCHÉE (M5) ──────────────────────────
-- La direction seule. `p_geste` : { geste: 'rendu' | 'avoir' | 'mot', depuis
-- (la caisse d'où l'argent est rendu, « MTN Collection » par défaut), mot }.
-- Rendu et avoir écrivent comme ci-dessus, caisse « MTN Collection » ; le
-- mot seul n'écrit rien d'autre que lui (la carte dit « noté, rien n'est
-- sorti de la caisse »). Une fois, sous verrou.
create or replace function public.tranche_l_excedent_mtn(p_reference text, p_par jsonb, p_geste jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_ref       text := lower(btrim(coalesce(p_reference, '')));
  v_direction boolean := coalesce(jsonb_typeof(p_par) = 'object' and p_par -> 'direction' = 'true'::jsonb, false);
  v_geste     text := case when jsonb_typeof(p_geste -> 'geste') = 'string' then btrim(p_geste ->> 'geste') else '' end;
  v_mot       text := left(btrim(regexp_replace(coalesce(case when jsonb_typeof(p_geste -> 'mot') = 'string' then p_geste ->> 'mot' end, ''), '\s+', ' ', 'g')), 280);
  v_depuis    text := left(btrim(coalesce(case when jsonb_typeof(p_geste -> 'depuis') = 'string' then p_geste ->> 'depuis' end, '')), 80);
  v_par       text;
  v_le        text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_jour      text := to_char((now() at time zone 'UTC') + interval '1 hour', 'YYYY-MM-DD');
  v_c         public.collectes_mtn%rowtype;
  v_r         jsonb;
  v_ecart     numeric;
  v_branche   text;
  v_piece_id  text;
  v_client    text;
  v_famille   text;
  v_ecrit     jsonb := '{}'::jsonb;
  v_ex        jsonb;
begin
  if not public.porte_du_serveur() then
    return jsonb_build_object('ok', false, 'raison', 'reserve_au_serveur');
  end if;
  if not v_direction then
    return jsonb_build_object('ok', false, 'raison', 'reserve_a_la_direction');
  end if;
  if v_ref !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return jsonb_build_object('ok', false, 'raison', 'sans_identifiant');
  end if;
  if v_geste not in ('rendu', 'avoir', 'mot') then
    return jsonb_build_object('ok', false, 'raison', 'geste_inconnu');
  end if;
  if v_geste in ('rendu', 'mot') and char_length(v_mot) < 3 then
    return jsonb_build_object('ok', false, 'raison', 'mot_trop_court');
  end if;
  v_par := left(coalesce(nullif(btrim(coalesce(case when jsonb_typeof(p_par -> 'par') = 'string' then p_par ->> 'par' end, '')), ''), 'La direction'), 80);

  select * into v_c from public.collectes_mtn where reference = v_ref::uuid for update;
  if v_c.reference is null then
    return jsonb_build_object('ok', false, 'raison', 'collecte_introuvable');
  end if;
  v_r := case when jsonb_typeof(v_c.rapprochee) = 'object' then v_c.rapprochee end;
  v_ecart := case when v_r is null then 0 else round(public.porte_nombre(v_r -> 'ecartXof')::numeric) end;
  if v_r is null or not (v_ecart > 0) then
    return jsonb_build_object('ok', false, 'raison', 'pas_d_excedent');
  end if;
  if jsonb_typeof(v_r -> 'excedent') = 'object' then
    return jsonb_build_object('ok', false, 'raison', 'deja_tranche', 'rapprochee', v_r);
  end if;
  v_piece_id := nullif(btrim(coalesce(v_r ->> 'pieceId', '')), '');
  v_branche := coalesce(nullif(btrim(coalesce(v_c.branch_id, '')), ''),
                        (select nullif(btrim(coalesce(i.branch_id, '')), '') from public.invoices i where i.id = v_piece_id));
  if v_geste <> 'mot' and v_branche is null then
    return jsonb_build_object('ok', false, 'raison', 'sans_maison');
  end if;

  if v_geste = 'rendu' then
    v_depuis := coalesce(nullif(v_depuis, ''), 'MTN Collection');
    if v_depuis <> 'MTN Collection' and not exists (
      select 1 from public.cashboxes b
       where b.branch_id = v_branche and b.data ->> 'name' = v_depuis
         and coalesce(nullif(btrim(coalesce(b.data ->> 'currency', '')), ''), 'XOF') = 'XOF') then
      return jsonb_build_object('ok', false, 'raison', 'caisse_inconnue');
    end if;
    insert into public.entrees_hors_activite (id, branch_id, data) values
      ('rendu-mtn-' || v_ref || '-entree', v_branche, jsonb_build_object(
        'id', 'rendu-mtn-' || v_ref || '-entree', 'branchId', v_branche, 'date', v_jour, 'sens', 'entree', 'motif', 'Autre',
        'label', 'Excédent MTN à rendre · référence ' || v_ref, 'amountXof', v_ecart, 'cashbox', 'MTN Collection',
        'note', 'À ranger ce soir, rendu à la cliente par ' || v_par || ' : ' || v_mot)),
      ('rendu-mtn-' || v_ref || '-sortie', v_branche, jsonb_build_object(
        'id', 'rendu-mtn-' || v_ref || '-sortie', 'branchId', v_branche, 'date', v_jour, 'sens', 'sortie', 'motif', 'Autre',
        'label', 'Rendu à la cliente · excédent MTN, référence ' || v_ref, 'amountXof', v_ecart, 'cashbox', v_depuis,
        'note', 'À ranger ce soir, rendu par ' || v_par || ' : ' || v_mot))
    on conflict (id) do nothing;
    v_ecrit := jsonb_build_object('entree', 'rendu-mtn-' || v_ref || '-entree', 'sortie', 'rendu-mtn-' || v_ref || '-sortie', 'depuis', v_depuis);
  elsif v_geste = 'avoir' then
    v_client := (select nullif(btrim(coalesce(i.data ->> 'clientId', '')), '') from public.invoices i where i.id = v_piece_id);
    if v_client is null then
      return jsonb_build_object('ok', false, 'raison', 'cliente_inconnue');
    end if;
    select nullif(btrim(coalesce(c.data ->> 'familyId', '')), '') into v_famille from public.clients c where c.id = v_client;
    if v_famille is not null and not exists (select 1 from public.families f where f.id = v_famille) then
      v_famille := null;
    end if;
    insert into public.credit_movements (id, branch_id, data) values
      ('avoir-mtn-' || v_ref, v_branche, jsonb_build_object(
        'id', 'avoir-mtn-' || v_ref, 'branchId', v_branche,
        'holderType', case when v_famille is not null then 'family' else 'client' end, 'holderId', coalesce(v_famille, v_client),
        'kind', 'depot', 'amountXof', v_ecart, 'date', v_jour, 'cashbox', 'MTN Collection', 'method', 'MTN Collection',
        'note', 'Excédent MTN mis en avoir · référence ' || v_ref || case when v_mot <> '' then ' · ' || v_mot else '' end))
    on conflict (id) do nothing;
    v_ecrit := jsonb_build_object('avoir', 'avoir-mtn-' || v_ref, 'holderType', case when v_famille is not null then 'family' else 'client' end);
  end if;

  v_ex := jsonb_build_object('geste', v_geste, 'xof', v_ecart, 'par', v_par, 'le', v_le, 'jour', v_jour, 'mot', v_mot) || v_ecrit;
  update public.collectes_mtn
     set rapprochee = v_r || jsonb_build_object('excedent', v_ex), updated_at = now()
   where reference = v_ref::uuid;
  return jsonb_build_object('ok', true, 'rapprochee', v_r || jsonb_build_object('excedent', v_ex));
end $$;

revoke all on function public.tranche_l_excedent_mtn(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.tranche_l_excedent_mtn(text, jsonb, jsonb) to service_role;


-- ── 7. LE BANC INTÉRIEUR ──────────────────────────────────────────────────
-- Aucune table n'est touchée. Une promesse qui ne tient pas lève une erreur :
-- la migration entière s'annule.
do $banc$
declare
  f text;
  d text;
begin
  foreach f in array array['public.range_sur_sa_piece(text, text, text, jsonb)', 'public.marque_pas_a_elle(text, text, jsonb, text)',
                           'public.tranche_la_part(text, text, jsonb, jsonb)', 'public.tranche_l_excedent_mtn(text, jsonb, jsonb)',
                           'public.range_au_registre(text, text, numeric, text, jsonb)'] loop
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
  -- La porte est appelée avec la clé dérivée, jamais celle de l'entrée ;
  -- l'entrée d'origine retirée par le registre ; la pièce relue.
  d := pg_get_functiondef(to_regprocedure('public.range_sur_sa_piece(text, text, text, jsonb)'));
  if position('''kkia-'' || v_reg || ''-'' || v_piece_id' in d) = 0
     or position('public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null)' in d) = 0
     or position('''meme_piece''' in d) = 0
     or position('''versement_non_pose''' in d) = 0 then
    raise exception 'BANC 0300 : la clé dérivée, son interdit, le retrait de l''entrée ou la pièce relue manquent';
  end if;
  -- Le registre ne recrée pas une part rangée (G2).
  if position('(v_ligne.data -> ''rangeDe'') ? p_cle' in pg_get_functiondef(to_regprocedure('public.range_au_registre(text, text, numeric, text, jsonb)'))) = 0 then
    raise exception 'BANC 0300 : le registre recrée une part rangée';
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
  ref1     constant uuid := '00000000-0000-4000-8000-00000e55a101';
  ref2     constant uuid := '00000000-0000-4000-8000-00000e55a102';
  n        int;
begin
  insert into public.invoices (id, branch_id, data) values
    ('essai-soir-f1', null, pg_temp.essai_soir_piece('essai-soir-c1', 12000,
       '[{"id":"pay-essai-soir-1","amountXof":5000,"method":"Espèces","cashbox":"Caisse","date":"2000-01-01","time":"10:00"}]'::jsonb, null)),
    ('essai-soir-f2', null, pg_temp.essai_soir_piece('essai-soir-c1', 10000, '[]'::jsonb, null)),
    ('essai-soir-f3', null, pg_temp.essai_soir_piece('essai-soir-c1', 20000,
       '[{"id":"kkia-essai-soir-t3","amountXof":15000,"method":"KkiaPay","cashbox":"KkiaPay","date":"2000-01-01","time":"10:00"}]'::jsonb, null)),
    ('essai-soir-f4', null, pg_temp.essai_soir_piece('essai-soir-c2', 9000, '[]'::jsonb, null)),
    ('essai-soir-f5', null, pg_temp.essai_soir_piece('essai-soir-c1', 9000, '[]'::jsonb, '{"status":"annulée"}'::jsonb)),
    ('essai-soir-f6', null, pg_temp.essai_soir_piece('essai-soir-c1', 9000, '[]'::jsonb, '{"kind":"devis"}'::jsonb)),
    ('essai-soir-f7', null, pg_temp.essai_soir_piece('essai-soir-c1', 10000,
       '[{"id":"pay-essai-soir-7","amountXof":10000,"method":"Espèces","cashbox":"Caisse","date":"2000-01-01","time":"10:00"}]'::jsonb, '{"status":"payée"}'::jsonb)),
    ('essai-soir-f8', null, pg_temp.essai_soir_piece('essai-soir-c1', 10000, '[]'::jsonb, null)),
    ('essai-soir-f9', null, pg_temp.essai_soir_piece('essai-soir-c1', 12000,
       '[{"id":"kkia-essai-soir-t6","amountXof":7000,"method":"KkiaPay","cashbox":"KkiaPay","date":"2000-01-01","time":"10:00"}]'::jsonb, null)),
    ('essai-soir-f10', null, pg_temp.essai_soir_piece('essai-soir-c1', 7000,
       '[{"id":"kkia-essai-soir-t9","amountXof":7000,"method":"KkiaPay","cashbox":"KkiaPay","date":"2000-01-01","time":"10:00"}]'::jsonb, '{"status":"payée"}'::jsonb));
  insert into public.payments (id, branch_id, data) values
    ('essai-soir-t1', null, pg_temp.essai_soir_ligne('essai-soir-t1', 'kkia-essai-soir-t1', 8000, 'piece_introuvable', '{"partnerId":"reg-essai-soir-r1"}'::jsonb)),
    ('essai-soir-t2', null, pg_temp.essai_soir_ligne('essai-soir-t2', 'sous_paye', 3000, 'sous_paye', '{"partnerId":"","cibleVisee":"essai-soir-rdv"}'::jsonb)),
    ('essai-soir-t3', null, pg_temp.essai_soir_ligne('essai-soir-t3', 'kkia-essai-soir-t3', 2000, 'trop_percu', '{"partnerId":"reg-essai-soir-r3"}'::jsonb)),
    ('essai-soir-t4', null, pg_temp.essai_soir_ligne('essai-soir-t4', 'kkia-essai-soir-t4', 4000, 'piece_introuvable', '{"partnerId":"reg-essai-soir-r4"}'::jsonb)),
    ('essai-soir-t5', null, pg_temp.essai_soir_ligne('essai-soir-t5', 'x', 1, 'x', '{"amountXof":10000,"partnerId":"essai-soir-f7"}'::jsonb) - 'aRapprocher' - 'aRapprocherXof' - 'aRapprocherDe'),
    ('essai-soir-t6', null, pg_temp.essai_soir_ligne('essai-soir-t6', 'kkia-essai-soir-t6', 3000, 'trop_percu', '{"amountXof":10000,"partnerId":"essai-soir-f9","aRapprocherDe":{"kkia-essai-soir-t6":{"xof":3000,"raison":"trop_percu","pieceId":"essai-soir-f9","le":"2000-01-02T10:00:05.000Z"}}}'::jsonb)),
    ('essai-soir-t7', null, pg_temp.essai_soir_ligne('essai-soir-t7', 'kkia-essai-soir-t7', 2500, 'piece_introuvable', '{"partnerId":"reg-essai-soir-r7"}'::jsonb)),
    ('essai-soir-t8', null, pg_temp.essai_soir_ligne('essai-soir-t8', 'kkia-essai-soir-t8', 1500, 'piece_introuvable', '{"partnerId":"reg-essai-soir-r8"}'::jsonb)),
    ('essai-soir-t9', null, pg_temp.essai_soir_ligne('essai-soir-t9', 'kkia-essai-soir-t9', 500, 'trop_percu', '{"amountXof":7500,"partnerId":"essai-soir-f10","aRapprocherDe":{"kkia-essai-soir-t9":{"xof":500,"raison":"trop_percu","pieceId":"essai-soir-f10","le":"2000-01-02T10:00:05.000Z"}}}'::jsonb)),
    ('essai-soir-t10', null, pg_temp.essai_soir_ligne('essai-soir-t10', 'kkia-essai-soir-t10', 6000, 'deja_reglee', '{"partnerId":"essai-soir-f7"}'::jsonb));
  insert into public.collectes_mtn (reference, genre, origine, msisdn, montant_xof, reste_xof, pourboire_xof, frais_ajoutes_xof, etat, demande_par, rdv_id, piece_id, branch_id, a_rapprocher, rapprochee) values
    (ref1, 'reglement', 'comptoir', '2290100000000', 10160, 10000, 0, 160, 'recu', 'Essai', 'essai-soir-rdv', 'essai-soir-f2', 'essai-soir-b', 'rien_pose',
     '{"par":"Essai direction","le":"2000-01-02T10:00:00.000Z","pieceId":"essai-soir-f2","poseXof":9000,"merciXof":0,"ecartXof":1000}'::jsonb),
    (ref2, 'reglement', 'comptoir', '2290100000000', 10160, 10000, 0, 160, 'recu', 'Essai', 'essai-soir-rdv', 'essai-soir-f2', 'essai-soir-b', 'rien_pose',
     '{"par":"Essai direction","le":"2000-01-02T10:00:00.000Z","pieceId":"essai-soir-f2","poseXof":9500,"merciXof":0,"ecartXof":500}'::jsonb);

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
  if (d -> 'reglementsEnLigne' -> 0 ->> 'id') is distinct from cle1 or (d -> 'reglementsEnLigne' -> 0) ? 'recuLe'
     or (d -> 'reglementsEnLigne' -> 0 -> 'rangeDe' ->> 'cle') is distinct from 'kkia-essai-soir-t1'
     or (d -> 'reglementsEnLigne' -> 0 ->> 'transactionId') is distinct from 'essai-soir-t1' then
    manque := manque || '5 : la trace en ligne manque, dit un reçu parti, ou ne dit pas son rangement'::text;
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
     or has_function_privilege('authenticated', 'public.tranche_la_part(text, text, jsonb, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.tranche_l_excedent_mtn(text, jsonb, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.range_au_registre(text, text, numeric, text, jsonb)', 'execute')
     or (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'collectes_mtn' and column_name = 'rapprochee') is distinct from 'jsonb' then
    manque := manque || '12 : les droits ou la colonne'::text;
  end if;

  -- 13. M1 : l'équipe, une séance déjà réglée payée deux fois.
  r := public.range_sur_sa_piece('essai-soir-t10', 'kkia-essai-soir-t10', 'essai-soir-f8', equipe);
  if r ->> 'raison' is distinct from 'pour_la_direction' or r ->> 'pourquoi' is distinct from 'trop_percu' then
    manque := manque || ('13 : un paiement d''une séance déjà réglée passe pour l''équipe (' || r::text || ')');
  end if;

  -- 14. G2 : la porte passe sur la pièce payée, la direction range ailleurs, la porte est rejouée.
  r := public.verse_sur_la_piece('essai-soir-f7', jsonb_build_object('id', 'kkia-essai-soir-t5', 'montantXof', 10000, 'registre', 'essai-soir-t5',
         'quand', '2000-01-02T10:00:00.000Z', 'ligne', jsonb_build_object('date', '2000-01-02', 'time', '11:00', 'method', 'KkiaPay', 'cashbox', 'KkiaPay')));
  if r ->> 'raison' is distinct from 'deja_reglee' or not ((select data from public.payments where id = 'essai-soir-t5') -> 'aRapprocherDe' ? 'kkia-essai-soir-t5') then
    manque := manque || ('14 : la porte ne range pas la transaction « déjà réglée » (' || r::text || ')');
  end if;
  r := public.range_sur_sa_piece('essai-soir-t5', 'kkia-essai-soir-t5', 'essai-soir-f8', dir);
  if coalesce((r ->> 'ok')::boolean, false) is not true or (r ->> 'versementXof')::numeric is distinct from 10000 then
    manque := manque || ('14 : la direction ne range pas la part (' || r::text || ')');
  end if;
  r := public.verse_sur_la_piece('essai-soir-f7', jsonb_build_object('id', 'kkia-essai-soir-t5', 'montantXof', 10000, 'registre', 'essai-soir-t5',
         'quand', '2000-01-02T10:00:00.000Z', 'ligne', jsonb_build_object('date', '2000-01-02', 'time', '11:00', 'method', 'KkiaPay', 'cashbox', 'KkiaPay')));
  l := (select data from public.payments where id = 'essai-soir-t5');
  if r ->> 'raison' is distinct from 'deja_reglee' or l ? 'aRapprocherDe' or l ? 'aRapprocherXof' then
    manque := manque || ('14 : la porte rejouée recrée la part rangée (' || coalesce((l -> 'aRapprocherDe')::text, 'rien') || ')');
  end if;
  r := public.range_sur_sa_piece('essai-soir-t5', 'kkia-essai-soir-t5', 'essai-soir-f2', dir);
  select coalesce(sum((x ->> 'amountXof')::numeric), 0)::int into n
    from public.invoices i, jsonb_array_elements(i.data -> 'payments') x
   where i.id like 'essai-soir-%' and starts_with(x ->> 'id', 'kkia-essai-soir-t5');
  if r ->> 'raison' is distinct from 'entree_introuvable' or n is distinct from 10000 then
    manque := manque || ('14 : 10 000 F reçus, ' || n || ' F posés (' || r::text || ')');
  end if;

  -- 15. M2 : le surplus d'un rangement ne se range pas sur sa propre pièce.
  r := public.range_sur_sa_piece('essai-soir-t1', cle1, 'essai-soir-f1', dir);
  if r ->> 'raison' is distinct from 'meme_piece' or not ((select data from public.payments where id = 'essai-soir-t1') -> 'aRapprocherDe' ? cle1) then
    manque := manque || ('15 : le surplus se range sur sa propre pièce (' || r::text || ')');
  end if;

  -- 16. Question 1 : un trop-perçu sur la pièce qui porte la transaction, qui a grandi.
  r := public.range_sur_sa_piece('essai-soir-t6', 'kkia-essai-soir-t6', 'essai-soir-f9', equipe);
  if coalesce((r ->> 'ok')::boolean, false) or pg_temp.essai_soir_ids((select data from public.invoices where id = 'essai-soir-f9')) is distinct from 'kkia-essai-soir-t6' then
    manque := manque || ('16 : l''équipe range un trop-perçu sur sa pièce (' || r::text || ')');
  end if;
  r := public.range_sur_sa_piece('essai-soir-t9', 'kkia-essai-soir-t9', 'essai-soir-f10', dir);
  if r ->> 'raison' is distinct from 'piece_deja_reglee' then
    manque := manque || ('16 : un trop-perçu se range sur sa pièce qui n''a pas grandi (' || r::text || ')');
  end if;
  r := public.range_sur_sa_piece('essai-soir-t6', 'kkia-essai-soir-t6', 'essai-soir-f9', dir);
  d := (select data from public.invoices where id = 'essai-soir-f9');
  if coalesce((r ->> 'ok')::boolean, false) is not true or (r ->> 'versementXof')::numeric is distinct from 3000
     or pg_temp.essai_soir_ids(d) is distinct from 'kkia-essai-soir-t6,kkia-essai-soir-t6-essai-soir-f9' or d ->> 'status' is distinct from 'envoyée' then
    manque := manque || ('16 : la direction ne range pas le trop-perçu sur sa pièce qui a grandi (' || r::text || ')');
  end if;

  -- 17. M5 : « Rendu à la cliente ».
  if (public.tranche_la_part('essai-soir-t7', 'kkia-essai-soir-t7', equipe, '{"geste":"rendu","mot":"rendu en espèces","branchId":"essai-soir-b"}'::jsonb) ->> 'raison') is distinct from 'reserve_a_la_direction'
     or (public.tranche_la_part('essai-soir-t7', 'kkia-essai-soir-t7', dir, '{"geste":"rendu","mot":"ok","branchId":"essai-soir-b"}'::jsonb) ->> 'raison') is distinct from 'mot_trop_court'
     or (public.tranche_la_part('essai-soir-t7', 'kkia-essai-soir-t7', dir, '{"geste":"rendu","mot":"rendu en espèces","depuis":"essai-soir-caisse-inconnue","branchId":"essai-soir-b"}'::jsonb) ->> 'raison') is distinct from 'caisse_inconnue'
     or exists (select 1 from public.entrees_hors_activite where branch_id = 'essai-soir-b') then
    manque := manque || '17 : un rendu refusé passe, ou écrit quelque chose'::text;
  end if;
  r := public.tranche_la_part('essai-soir-t7', 'kkia-essai-soir-t7', dir, '{"geste":"rendu","mot":"rendu par KkiaPay","branchId":"essai-soir-b"}'::jsonb);
  l := (select data from public.payments where id = 'essai-soir-t7');
  if coalesce((r ->> 'ok')::boolean, false) is not true or l ? 'aRapprocherDe' or (l -> 'rangeDe' -> 'kkia-essai-soir-t7' ->> 'geste') is distinct from 'rendu'
     or l ->> 'partnerId' is distinct from ''
     or (select count(*) from public.entrees_hors_activite where branch_id = 'essai-soir-b' and data ->> 'cashbox' = 'KkiaPay' and (data ->> 'amountXof')::numeric = 2500
           and data ->> 'date' = to_char((now() at time zone 'UTC') + interval '1 hour', 'YYYY-MM-DD')) <> 2
     or (select string_agg(coalesce(data ->> 'sens', 'entree'), ',' order by data ->> 'sens') from public.entrees_hors_activite where branch_id = 'essai-soir-b') is distinct from 'entree,sortie' then
    manque := manque || ('17 : le rendu n''écrit pas l''entrée et la sortie, ou ne consomme pas la part (' || r::text || ')');
  end if;
  r := public.tranche_la_part('essai-soir-t7', 'kkia-essai-soir-t7', dir, '{"geste":"rendu","mot":"rendu par KkiaPay","branchId":"essai-soir-b"}'::jsonb);
  perform public.verse_sur_la_piece('essai-soir-inconnue', jsonb_build_object('id', 'kkia-essai-soir-t7', 'montantXof', 2500, 'registre', 'essai-soir-t7'));
  if r ->> 'raison' is distinct from 'entree_introuvable' or (select count(*) from public.entrees_hors_activite where branch_id = 'essai-soir-b') <> 2
     or (select data from public.payments where id = 'essai-soir-t7') ? 'aRapprocherDe' then
    manque := manque || '17 : rejoué, le rendu s''écrit deux fois, ou la porte rejouée recrée la part rendue'::text;
  end if;

  -- 18. M5 : « En avoir ».
  r := public.tranche_la_part('essai-soir-t8', 'kkia-essai-soir-t8', dir, '{"geste":"avoir","branchId":"essai-soir-b"}'::jsonb);
  if coalesce((r ->> 'ok')::boolean, false) is not true
     or (select count(*) from public.credit_movements where branch_id = 'essai-soir-b' and data ->> 'kind' = 'depot' and data ->> 'holderType' = 'client'
           and data ->> 'holderId' = 'essai-soir-c1' and (data ->> 'amountXof')::numeric = 1500 and data ->> 'cashbox' = 'KkiaPay') <> 1
     or (select data from public.payments where id = 'essai-soir-t8') ? 'aRapprocherDe' then
    manque := manque || ('18 : l''avoir ne s''écrit pas (' || r::text || ')');
  end if;

  -- 19. M5 : l'excédent d'une collecte MTN.
  r := public.tranche_l_excedent_mtn(ref1::text, equipe, '{"geste":"rendu","mot":"rendu en espèces"}'::jsonb);
  if r ->> 'raison' is distinct from 'reserve_a_la_direction' then
    manque := manque || ('19 : l''équipe tranche un excédent (' || r::text || ')');
  end if;
  r := public.tranche_l_excedent_mtn(ref1::text, dir, '{"geste":"rendu","mot":"rendu en espèces"}'::jsonb);
  if coalesce((r ->> 'ok')::boolean, false) is not true
     or (select rapprochee -> 'excedent' ->> 'geste' from public.collectes_mtn where reference = ref1) is distinct from 'rendu'
     or (select count(*) from public.entrees_hors_activite where branch_id = 'essai-soir-b' and data ->> 'cashbox' = 'MTN Collection' and (data ->> 'amountXof')::numeric = 1000) <> 2 then
    manque := manque || ('19 : l''excédent rendu ne s''écrit pas (' || r::text || ')');
  end if;
  r := public.tranche_l_excedent_mtn(ref1::text, dir, '{"geste":"avoir"}'::jsonb);
  if r ->> 'raison' is distinct from 'deja_tranche' then
    manque := manque || ('19 : un excédent se tranche deux fois (' || r::text || ')');
  end if;
  r := public.tranche_l_excedent_mtn(ref2::text, dir, '{"geste":"mot","mot":"gardé en merci"}'::jsonb);
  if coalesce((r ->> 'ok')::boolean, false) is not true
     or (select count(*) from public.entrees_hors_activite where branch_id = 'essai-soir-b') <> 4
     or (select rapprochee -> 'excedent' ->> 'mot' from public.collectes_mtn where reference = ref2) is distinct from 'gardé en merci' then
    manque := manque || ('19 : le mot seul écrit autre chose que lui (' || r::text || ')');
  end if;

  if array_length(manque, 1) is null then
    raise exception 'ESSAI 0300 : TIENT (tout est annulé)';
  end if;
  raise exception 'ESSAI 0300 : NE TIENT PAS : %', array_to_string(manque, ' ; ');
end $essai$;
