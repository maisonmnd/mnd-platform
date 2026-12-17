-- ═══════════════════════════════════════════════════════════════════════════
-- 0300 — LE SOIR RANGE (17 décembre 2026, corrigée après la contre-relecture)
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
--          refusée. UNE EXCEPTION, ÉTROITE (question 1 de la contre-relecture) :
--          la direction range un trop-perçu sur la pièce même d'où il vient,
--          quand elle a grandi depuis (son reste > 0) : au plus ce reste, sous
--          la clé dérivée ;
--        · une entrée ne se range pas sur la pièce dont la clé dérivée est
--          son propre nom (`meme_piece`, M2 : le retrait de l'entrée
--          effacerait le surplus que la porte vient d'y écrire), ni sur une
--          pièce dont la clé dérivée a déjà servi ;
--        · la porte (`verse_sur_la_piece`, 0266 puis 0297) pose ce que la
--          pièce doit ; ce qui dépasse reste au registre, en trop-perçu, sous
--          la clé dérivée ; l'entrée d'origine est retirée
--          (`range_au_registre(…, 0)`) dans la même transaction ; la pièce est
--          RELUE ensuite : sans le versement, tout s'annule (M2 : une garde
--          qui l'aurait rejeté ne laisse plus l'argent perdu) ;
--        · la ligne du registre est marquée pour qu'AUCUNE AUTRE PORTE ne la
--          reprenne (le précédent du paiement court de `kkiapay-webhook`) :
--          `partnerId` vide, la cible gardée dans `cibleVisee`, `rangee`,
--          `poseLe` (les relèves de la Boutique et du devis, le filet de
--          `regler-la-seance`, « C'est son paiement » du TPE la sautent), et
--          la trace `rangeDe[<clé>]` (la pièce, la clé dérivée, le montant,
--          qui, quand). Le `partnerId` reste VIDÉ (M3) : le garder laisserait
--          une porte rejouée sur la pièce d'origine, si elle a grandi, y
--          poser l'argent une seconde fois ; la page Régler dit alors « déjà
--          reçu » ;
--        · L'ÉQUIPE pose seulement ce qui va tout entier sur la pièce de SA
--          cliente (la cliente de la ligne est celle qui paie la pièce, ou
--          celle qui y est soignée), jamais un trop-perçu, une séance, un
--          devis ou une commande déjà réglés (M1 : économiquement, un
--          trop-perçu), ni une entrée marquée « pas à elle » ; LA DIRECTION
--          (`direction` dans `par`, que seule la fonction pose après avoir
--          relu son rôle) pose où elle veut ;
--        · le versement porte l'heure de l'ARRIVÉE de l'argent (le registre,
--          au jour de Cotonou) ; sa trace (`reglementsEnLigne`) porte
--          `rangeDe` : le Trône n'envoie pas de reçu WhatsApp pour un geste de
--          rangement du soir, et ne dit pas « reçu parti » (m1).
--   ② `marque_pas_a_elle(registre, clé, par, mot)` — le serveur seul — la
--      marque « Pas à elle », avec un mot (trois signes au moins), sur une
--      entrée : elle passe à la direction. Sans mot, la marque se lève.
--   ③ `collectes_mtn.rapprochee` (jsonb, nulle) : la direction a rapproché
--      cette collecte dans la vente ; la fonction `collecte-mtn` (action
--      `rapprochee`) l'écrit SANS RIEN REPOSER (qui, quand, la pièce, ce qui
--      s'y est posé, le merci, l'écart), et la lit : la page dit « reçu »,
--      le rendez-vous n'est plus retenu. `collecte-mtn` vit aussi sans elle
--      (M4) : elle relit alors sans la colonne.
--   ④ `range_au_registre` (0266) REMPLACÉE, le texte de 0266 et une garde
--      (G2) : SOUS le verrou de la ligne, une part déjà rangée (`rangeDe`
--      porte sa clé) ne renaît pas. Une porte rejouée après le rangement (la
--      page Régler restée ouverte, le QR du Trône, un retour KkiaPay
--      rechargé, qui avaient lu le `partnerId` juste avant) répond comme
--      avant (« déjà réglée », ce qui dépasse « à rapprocher ») sans rien
--      recréer : 10 000 F reçus, 10 000 F posés. Garde d'empreinte (le modèle
--      de 0297) : rien ne part si la fonction en base n'est ni celle de 0266
--      ni celle-ci.
--   ⑤ `tranche_la_part(registre, clé, par, geste)` — le serveur seul, la
--      direction seule (M5) — « Rendu à la cliente » ou « En avoir », d'un
--      tenant : l'entrée est consommée au registre (marquée `rangeDe`, son
--      geste), et l'argent s'écrit :
--        · RENDU : l'argent « à rapprocher » n'est entré dans AUCUNE caisse
--          (le registre le tient à part) ; une sortie seule fausserait donc
--          la caisse. S'écrivent ENSEMBLE, au jour du geste (Cotonou), une
--          entrée hors activité dans la caisse de l'entrée (KkiaPay) et une
--          sortie hors activité de la caisse d'où l'argent est rendu
--          (KkiaPay par défaut, ou une caisse de la maison, les espèces),
--          motif « Autre », avec la transaction et le mot ;
--        · EN AVOIR : un dépôt au compte de la cliente (`credit_movements`,
--          comme `kkiapay-webhook` l'écrit déjà), caisse KkiaPay, au compte
--          de sa famille quand elle en a une ;
--   ⑥ `tranche_l_excedent_mtn(référence, par, geste)` — le serveur seul, la
--      direction seule (M5) — l'excédent d'une collecte rapprochée : rendu,
--      en avoir (de même, caisse « MTN Collection »), ou un mot seul (rien
--      n'est sorti de la caisse : la carte le dit) ; écrit
--      `rapprochee.excedent`, une fois, sous verrou.
--
-- CE QU'ELLE SUPPOSE : la porte (0266, ou celle de 0297, que M1 met en ligne
-- avant ce fichier : les deux posent de même un versement sans merci) et le
-- registre (`range_au_registre`, 0266, ou déjà celle-ci), la collecte MTN
-- (0200), les caisses, les avoirs, les mouvements hors activité, les
-- clientes et les familles. Rien n'est posé si l'un manque (section 0).
--
-- RETOUR ARRIÈRE (la fonction `a-ranger` répond alors « injoignable », le
-- Trône garde sa liste en lecture) :
--   drop function if exists public.range_sur_sa_piece(text, text, text, jsonb);
--   drop function if exists public.marque_pas_a_elle(text, text, jsonb, text);
--   drop function if exists public.tranche_la_part(text, text, jsonb, jsonb);
--   drop function if exists public.tranche_l_excedent_mtn(text, jsonb, jsonb);
-- `range_au_registre` PEUT RESTER : elle ne fait que refuser de recréer une
-- part rangée. La remettre telle que 0266 : son texte (0266, section de la
-- fonction), copié tel quel, jamais 0266 entière.
-- La colonne `rapprochee` peut rester (personne d'autre ne la lit) ; l'ôter
-- perd les marques de la direction, qui rapprochera de nouveau. `collecte-mtn`
-- 2026-12-17-a vit sans elle (elle relit sans la colonne) :
--   alter table public.collectes_mtn drop column if exists rapprochee;
-- Ce qui a été rangé reste rangé : ce sont des versements de la porte, des
-- mouvements hors activité et des avoirs, comme les autres.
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


-- ── 8. CONTRÔLE ───────────────────────────────────────────────────────────
-- Attendu : six lignes. Les cinq fonctions : `definer` vrai, `anon` et
-- `equipe` faux, `service` vrai. La colonne : `rapprochee` jsonb.
select p.proname::text as quoi,
       p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as equipe,
       has_function_privilege('service_role', p.oid, 'execute') as service,
       array_to_string(p.proconfig, ' ') as reglages
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('range_sur_sa_piece', 'marque_pas_a_elle', 'tranche_la_part', 'tranche_l_excedent_mtn', 'range_au_registre')
union all
select 'collectes_mtn.' || column_name, null, null, null, null, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'collectes_mtn' and column_name = 'rapprochee'
 order by 1;
