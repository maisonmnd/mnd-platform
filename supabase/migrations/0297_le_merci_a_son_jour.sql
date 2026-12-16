-- ═══════════════════════════════════════════════════════════════════════════
-- 0297 — LE MERCI PAYÉ EN LIGNE SE POSE À SON JOUR (16 décembre 2026)
--
-- Les Portes du paiement, lot M1 (la limite connue d'A2, contre-relecture).
--
-- LE DÉFAUT. Depuis V7, un pourboire posé après coup se note sur la pièce
-- dans `pourboiresPoses` (son jour, sa caisse, son montant) : la caisse du
-- jour du Trône (`pourboiresDesPieces`) et la clôture du soir
-- (`pourboiresDesPiecesLues`, la fonction `cloture-du-jour`) les lisent
-- d'abord ; le reste de `tipXof` est compté une fois, au jour du PREMIER
-- versement de la pièce, dans ses espèces de ce jour-là sinon dans la caisse
-- de ce premier versement. La porte de la base (`verse_sur_la_piece`, 0266)
-- ajoutait le merci choisi sur la page à `tipXof` sans rien poser : le reste
-- d'une pièce réglé le 16 par le lien, avec un merci de 2 000 F, sur une
-- pièce dont 20 000 F étaient entrés en espèces le 14, partait au 14, dans
-- le tiroir des espèces, alors que l'argent est chez KkiaPay et qu'il est
-- entré le 16. La clôture du 16 disait 0, celle du 14 (déjà rendue) 2 000 F.
--
-- LA CORRECTION. Quand la porte donne un merci à la pièce, elle le pose aussi
-- au jour et dans la caisse de CE versement (`pose_le_merci_a_son_jour`),
-- sur ses deux chemins : le versement posé avec son merci, et le merci rendu
-- après coup à un versement qu'un autre lecteur avait posé sans lui (alors
-- tout le merci de ce versement, celui de sa trace). Une ligne par versement,
-- qui porte son identifiant (`versementId`) : relue, elle se remplace, jamais
-- deux ; un versement déjà posé ne repasse jamais par là (0266 le refuse
-- d'abord). Rien quand le merci est nul, sans jour lisible (AAAA-MM-JJ) ou
-- sans caisse, pour une pièce ou un versement en devise (`fx`), pour l'avoir
-- ou l'acompte, ni quand la pièce porte des posés illisibles : la règle
-- d'avant s'applique. La même règle que `lesPosesAvecLeMerci`
-- (src/shared/regler-la-seance-pur.ts), que le lien FedaPay (`mnd-pay`,
-- `mnd-pay-webhook`) applique de son côté ; le banc une-seule-porte confronte
-- la base et la règle dans PGlite.
--
-- KkiaPay (la page Régler, Le Sceau, le TPE de poche, la fenêtre du Trône,
-- la relève : `regler-la-seance`), MTN demandé (`collecte-mtn`) et l'équipe
-- qui déclare un MTN reçu sur un compte de la Maison (`whatsapp-automate`,
-- lot 3b : la clé `equipe-<déclaration>`, la caisse `MoMoPay Maison MND` ou
-- `MoMo Privé`, au jour de Cotonou de son « Confirmer ») passent par cette
-- porte : ce fichier suffit pour eux, aucune fonction à republier.
-- Plus rien à toucher dans la caisse du jour ni dans la clôture : elles
-- lisent déjà les posés d'abord, et ne lisent que le jour, la caisse et le
-- montant (`versementId` ne leur dit rien).
--
-- CE QUI BOUGE : `verse_sur_la_piece` se remplace (`create or replace`), le
-- texte de 0266 mot pour mot, deux lignes en plus ; ses droits ne changent
-- pas (un remplacement les garde : le service seul ; le banc le vérifie). Une
-- aide neuve, `pose_le_merci_a_son_jour`, fermée à public, anon et
-- authenticated. Aucune table neuve, aucune ligne touchée, aucun déclencheur.
-- Rejouable (la garde, section 0, reconnaît sa propre porte), et rien ne
-- part si la porte en base n'est ni celle de 0266 ni celle-ci. Rien ne se
-- refait sur les pièces d'avant : leurs mercis restent où ils étaient
-- comptés (les clôtures rendues ne bougent pas).
--
-- NE PAS RELANCER 0266 après ce fichier : elle remettrait la porte d'avant.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 0. LA GARDE : LA PORTE EN BASE EST CELLE DE 0266, OU DÉJÀ CELLE-CI ────
-- Ce fichier remplace `verse_sur_la_piece` par le texte de 0266 et deux
-- appels. Si une autre session l'a redéfinie entre-temps (une correction, un
-- lot futur), la remplacer effacerait son travail sans rien dire. On lit donc
-- l'empreinte du corps en base (md5 de `prosrc`, retours chariot ôtés, comme
-- 0296) : celle de 0266, ou celle que pose ce fichier (le rejeu). Toute autre
-- arrête tout, avant la moindre écriture, et la dit. Les deux empreintes se
-- recalculent depuis les textes (banc une-seule-porte, C15) : après toute
-- retouche du corps de la porte ci-dessous, recalculer la seconde.
do $garde$
declare
  v_empreinte text;
begin
  select md5(replace(prosrc, chr(13), '')) into v_empreinte
    from pg_proc where oid = to_regprocedure('public.verse_sur_la_piece(text, jsonb)');
  if v_empreinte is null or v_empreinte not in ('62e2150f0d2324563c9ed9dc26b3059f', '0991eca07b51241d2bc503aa154296d3') then
    raise exception '0297 : verse_sur_la_piece en base n''est ni celle de 0266 ni celle de 0297 (empreinte %) : rien n''est posé, relire la base', coalesce(v_empreinte, 'absente');
  end if;
end $garde$;


-- ── 1. L'AIDE : LE MERCI POSÉ À SON JOUR ─────────────────────────────────
-- `d` : la pièce (son `data`) ; `v` : le versement qui apporte le merci (sa
-- ligne, avec son identifiant, sa date à Cotonou, sa caisse, son moyen) ;
-- `p_xof` : TOUT le merci de ce versement. Rend la pièce, avec sa ligne
-- posée (celle du même versement remplacée), ou telle quelle.
create or replace function public.pose_le_merci_a_son_jour(d jsonb, v jsonb, p_xof double precision)
returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_xof    numeric := public.porte_arrondi(coalesce(p_xof, 0))::numeric;
  v_cle    text := case when jsonb_typeof(v -> 'id') = 'string' then v ->> 'id' else '' end;
  v_jour   text := case when jsonb_typeof(v -> 'date') = 'string' then left(v ->> 'date', 10) else '' end;
  v_caisse text := case when jsonb_typeof(v -> 'cashbox') = 'string' then v ->> 'cashbox' else '' end;
  v_avant  jsonb;
  v_garde  jsonb;
begin
  if d is null or jsonb_typeof(d) <> 'object' then
    return d;
  end if;
  if not (v_xof > 0) or v_cle = '' or v_jour !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or btrim(v_caisse, E' \t\r\n') = '' then
    return d;
  end if;
  -- La devise (le billet étranger est déjà entier dans son tiroir), l'avoir, l'acompte : rien.
  if jsonb_typeof(d -> 'fx') = 'object' or jsonb_typeof(v -> 'fx') = 'object'
     or (jsonb_typeof(v -> 'method') = 'string' and v ->> 'method' in ('Avoir', 'Acompte')) then
    return d;
  end if;
  v_avant := d -> 'pourboiresPoses';
  -- Des posés illisibles : on n'y touche pas.
  if v_avant is not null and jsonb_typeof(v_avant) not in ('array', 'null') then
    return d;
  end if;
  select coalesce(jsonb_agg(x order by o), '[]'::jsonb) into v_garde
    from jsonb_array_elements(case when jsonb_typeof(v_avant) = 'array' then v_avant else '[]'::jsonb end) with ordinality as t(x, o)
   where (x -> 'versementId') is distinct from to_jsonb(v_cle);  -- une ligne sans clé (celle du Trône) demeure
  return d || jsonb_build_object('pourboiresPoses',
    v_garde || jsonb_build_array(jsonb_build_object('jour', v_jour, 'caisse', v_caisse, 'xof', v_xof, 'versementId', v_cle)));
end $$;

revoke all on function public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision) from public, anon, authenticated;


-- ── 2. LA PORTE, QUI POSE LE MERCI À SON JOUR ─────────────────────────────
-- Le texte de 0266, mot pour mot, et deux lignes : le merci du versement
-- posé, le merci rendu après coup. Ses droits sont ceux de 0266 (le service
-- seul) : `create or replace` les garde.
create or replace function public.verse_sur_la_piece(p_piece_id text, p_versement jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_piece     public.invoices%rowtype;
  v_id        text := btrim(coalesce(p_versement ->> 'id', ''));
  v_montant   double precision := public.porte_nombre(p_versement -> 'montantXof');
  v_choisi    double precision := greatest(0, public.porte_nombre(p_versement -> 'pourboireChoisiXof'));
  v_registre  text := nullif(btrim(coalesce(p_versement ->> 'registre', '')), '');
  v_quand     text := coalesce(nullif(btrim(coalesce(p_versement ->> 'quand', '')), ''),
                               to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
  v_ligne_in  jsonb := case when jsonb_typeof(p_versement -> 'ligne') = 'object' then p_versement -> 'ligne' else '{}'::jsonb end;
  v_trace_in  jsonb := case when jsonb_typeof(p_versement -> 'trace') = 'object' then p_versement -> 'trace' else '{}'::jsonb end;
  v_defauts   jsonb := case when jsonb_typeof(p_versement -> 'defauts') = 'object' then p_versement -> 'defauts' else '{}'::jsonb end;
  v_data      jsonb;
  v_payes     jsonb;
  v_reste     double precision;
  v_partage   jsonb;
  v_verse     numeric;
  v_pourboire numeric;
  v_rapproche numeric;
  v_ligne     jsonb;
  v_trace     jsonb;
  v_traces    jsonb;
  v_existant  jsonb;
  v_rdv       text;
  v_apres     double precision;
  v_range     jsonb;
  v_entree    jsonb;
  v_bouge     numeric := 0;
begin
  if not public.porte_du_serveur() then
    return jsonb_build_object('ok', false, 'raison', 'reserve_au_serveur');
  end if;
  if v_id = '' or length(v_id) > 200 then
    return jsonb_build_object('ok', false, 'raison', 'versement_sans_identifiant');
  end if;
  if not (v_montant > 0) or v_montant > 10000000 then
    return jsonb_build_object('ok', false, 'raison', 'montant_invalide');
  end if;

  -- LA PIÈCE, SOUS VERROU : un second règlement de la même pièce attend ici
  -- que le premier ait fini, puis relit ce qu'il a posé.
  select * into v_piece from public.invoices where id = p_piece_id for update;
  v_data := coalesce(v_piece.data, '{}'::jsonb);
  v_payes := case when jsonb_typeof(v_data -> 'payments') = 'array' then v_data -> 'payments' else '[]'::jsonb end;

  -- UN VERSEMENT DÉJÀ POSÉ ne se pose plus : sur la pièce, ou sur son
  -- rendez-vous (réglé d'avance, la pièce l'a repris en « Acompte »).
  -- AVANT TOUT AUTRE JUGEMENT (relecture A6) : une pièce payée puis annulée
  -- porte déjà ce versement ; rejoué, il ne se range pas une seconde fois.
  if v_piece.id is not null then
    select x into v_existant from jsonb_array_elements(v_payes) x where x ->> 'id' = v_id limit 1;
    v_rdv := nullif(btrim(coalesce(v_data ->> 'apptId', '')), '');
    if v_existant is not null
       or (v_rdv is not null and exists (
            select 1 from public.appointments a
             where a.id = v_rdv and jsonb_typeof(a.data -> 'payments') = 'array'
               and a.data -> 'payments' @> jsonb_build_array(jsonb_build_object('id', v_id)))) then
      -- LE MERCI QUI ARRIVE APRÈS UN AUTRE LECTEUR (seconde relecture A6) :
      -- un autre poste a posé ce versement sans le merci qu'elle avait
      -- choisi, le surplus est allé « à rapprocher » ; son règlement arrive
      -- ensuite, avec ce merci. La différence passe du registre au merci de
      -- la pièce (vivante), sous la clé de CE versement, une fois : la trace
      -- dit le merci déjà donné, un rejeu ne déplace plus rien. Seulement
      -- quand l'appel le demande (`rendsLeMerci`, `merciSeulement`) : son
      -- règlement, qui nomme cette transaction — jamais le filet d'une
      -- lecture, dont le merci peut être celui d'une autre fenêtre. La clé
      -- appartient à la ligne du registre (`kkia-<transaction>…`).
      if v_existant is not null and v_registre is not null
         and starts_with(v_id, 'kkia-' || v_registre)
         and (p_versement -> 'rendsLeMerci' = 'true'::jsonb or p_versement -> 'merciSeulement' = 'true'::jsonb)
         and coalesce(v_data ->> 'kind', 'facture') = 'facture' and coalesce(v_data ->> 'status', '') <> 'annulée' then
        select x into v_trace
          from jsonb_array_elements(case when jsonb_typeof(v_data -> 'reglementsEnLigne') = 'array' then v_data -> 'reglementsEnLigne' else '[]'::jsonb end) x
         where x ->> 'id' = v_id limit 1;
        if v_trace is not null and public.porte_arrondi(v_choisi) > public.porte_nombre(v_trace -> 'pourboireXof') then
          select case when jsonb_typeof(p.data -> 'aRapprocherDe') = 'object' then p.data -> 'aRapprocherDe' -> v_id end
            into v_entree from public.payments p where p.id = v_registre for update;
          if v_entree is not null and v_entree ->> 'raison' = 'trop_percu' and v_entree ->> 'pieceId' = v_piece.id then
            v_bouge := round(greatest(0, least(public.porte_arrondi(v_choisi) - public.porte_nombre(v_trace -> 'pourboireXof'),
                                                 public.porte_nombre(v_entree -> 'xof')))::numeric);
          end if;
          if v_bouge > 0 then
            v_range := public.range_au_registre(v_registre, v_id, round(public.porte_nombre(v_entree -> 'xof')::numeric) - v_bouge, 'trop_percu', v_entree);
            if coalesce((v_range ->> 'ok')::boolean, false) is not true then
              raise exception 'verse_sur_la_piece : le registre refuse (%)', coalesce(v_range ->> 'raison', '?');
            end if;
            v_trace := (v_trace - 'pourboireXof' - 'aRapprocherXof')
                       || jsonb_build_object('pourboireXof', round(public.porte_nombre(v_trace -> 'pourboireXof')::numeric) + v_bouge)
                       || case when round(public.porte_nombre(v_trace -> 'aRapprocherXof')::numeric) - v_bouge > 0
                               then jsonb_build_object('aRapprocherXof', round(public.porte_nombre(v_trace -> 'aRapprocherXof')::numeric) - v_bouge)
                               else '{}'::jsonb end;
            select coalesce(jsonb_agg(case when x ->> 'id' = v_id then v_trace else x end order by o), '[]'::jsonb) into v_traces
              from jsonb_array_elements(v_data -> 'reglementsEnLigne') with ordinality as t(x, o);
            v_data := v_data || jsonb_build_object('tipXof', (public.porte_nombre(v_data -> 'tipXof') + v_bouge::double precision)::numeric,
                                                   'reglementsEnLigne', v_traces);
            -- M1 (0297) : tout le merci de ce versement (sa trace), à son jour, dans sa caisse.
            v_data := public.pose_le_merci_a_son_jour(v_data, v_existant, public.porte_nombre(v_trace -> 'pourboireXof'));
            update public.invoices set data = v_data, updated_at = now() where id = v_piece.id;
          end if;
        end if;
      end if;
      v_apres := public.reste_de_la_piece(v_data);
      return jsonb_build_object('ok', true, 'dejaVerse', true, 'pieceId', v_piece.id,
        'versementXof', coalesce(round(public.porte_nombre(v_existant -> 'amountXof')::numeric), 0),
        'surLeRdv', v_existant is null, 'pourboireXof', v_bouge,
        'resteXof', public.porte_arrondi(v_apres)::numeric, 'statut', v_data -> 'status');
    end if;
  end if;

  -- LE MERCI SEUL : l'appel qui ne vient que rendre son merci à un versement
  -- déjà posé ne pose, ni ne range, jamais rien d'autre.
  if p_versement -> 'merciSeulement' = 'true'::jsonb then
    return jsonb_build_object('ok', false, 'raison', 'pas_encore_pose', 'pieceId', p_piece_id);
  end if;

  if v_piece.id is null
     or coalesce(v_piece.data ->> 'kind', 'facture') <> 'facture'
     or coalesce(v_piece.data ->> 'status', '') = 'annulée' then
    if v_registre is not null then
      v_range := public.range_au_registre(v_registre, v_id, round(v_montant::numeric),
        case when v_piece.id is null then 'piece_introuvable' else 'piece_annulee' end,
        jsonb_build_object('pieceId', p_piece_id, 'le', v_quand));
    end if;
    return jsonb_build_object('ok', false, 'raison', case when v_piece.id is null then 'piece_introuvable' else 'piece_annulee' end,
                              'pieceId', p_piece_id,
                              'aRapprocherXof', case when coalesce((v_range ->> 'ok')::boolean, false) then round(v_montant::numeric) else 0 end);
  end if;

  v_reste := public.reste_de_la_piece(v_data);
  v_partage := public.partage_a_la_piece(v_montant, v_reste, v_choisi);
  v_verse := (v_partage ->> 'versementXof')::numeric;
  v_pourboire := (v_partage ->> 'pourboireXof')::numeric;
  v_rapproche := (v_partage ->> 'aRapprocherXof')::numeric;

  -- CE QUI DÉPASSE A UNE PLACE AVANT QUE RIEN NE S'ÉCRIVE : la ligne de la
  -- transaction au registre. Sans elle, rien n'est posé.
  if v_rapproche > 0 and (v_registre is null or not exists (select 1 from public.payments where id = v_registre)) then
    return jsonb_build_object('ok', false, 'raison', case when v_registre is null then 'registre_requis' else 'registre_introuvable' end,
                              'pieceId', v_piece.id);
  end if;

  if v_verse > 0 then
    -- LE VERSEMENT : la ligne de la fonction, au montant que la pièce reçoit.
    v_ligne := (v_ligne_in - 'id' - 'amountXof') || jsonb_build_object('id', v_id, 'amountXof', v_verse);
    v_payes := v_payes || jsonb_build_array(v_ligne);
    v_data := v_data || jsonb_build_object('payments', v_payes);
    v_apres := public.reste_de_la_piece(v_data);
    -- `pieceReglee` : le statut suit l'argent, le moyen et la caisse quand
    -- la pièce n'en dit pas, l'heure du versement, le merci à part.
    if v_apres <= 0 then
      v_data := v_data || jsonb_build_object('status', 'payée');
    end if;
    if coalesce(jsonb_typeof(v_data -> 'payment'), 'null') = 'null' and (v_defauts -> 'payment') is not null then
      v_data := v_data || jsonb_build_object('payment', v_defauts -> 'payment');
    end if;
    if coalesce(jsonb_typeof(v_data -> 'cashbox'), 'null') = 'null' and (v_defauts -> 'cashbox') is not null then
      v_data := v_data || jsonb_build_object('cashbox', v_defauts -> 'cashbox');
    end if;
    if coalesce(jsonb_typeof(v_data -> 'time'), 'null') = 'null' and (v_ligne -> 'time') is not null then
      v_data := v_data || jsonb_build_object('time', v_ligne -> 'time');
    end if;
    if v_pourboire > 0 then
      v_data := v_data || jsonb_build_object('tipXof', (public.porte_nombre(v_data -> 'tipXof') + v_pourboire::double precision)::numeric);
      -- M1 (0297) : le merci se pose aussi au jour et dans la caisse de CE versement.
      v_data := public.pose_le_merci_a_son_jour(v_data, v_ligne, v_pourboire::double precision);
    end if;
    -- LA TRACE DU RÈGLEMENT : le Trône en tire l'annonce, le merci partagé, le reçu.
    v_trace := (v_trace_in - 'id' - 'montantXof' - 'pourboireXof' - 'aRapprocherXof')
               || jsonb_build_object('id', v_id, 'montantXof', v_verse, 'pourboireXof', v_pourboire)
               || case when v_rapproche > 0 then jsonb_build_object('aRapprocherXof', v_rapproche) else '{}'::jsonb end
               || case when (p_versement -> 'resteVuXof') is not null and jsonb_typeof(p_versement -> 'resteVuXof') = 'number'
                       then jsonb_build_object('resteVuXof', p_versement -> 'resteVuXof') else '{}'::jsonb end;
    select coalesce(jsonb_agg(x order by o), '[]'::jsonb) into v_traces
      from jsonb_array_elements(case when jsonb_typeof(v_data -> 'reglementsEnLigne') = 'array' then v_data -> 'reglementsEnLigne' else '[]'::jsonb end)
           with ordinality as t(x, o)
     where coalesce(x ->> 'id', '') <> v_id;
    v_data := v_data || jsonb_build_object('reglementsEnLigne', v_traces || jsonb_build_array(v_trace));

    update public.invoices set data = v_data, updated_at = now() where id = v_piece.id;
  else
    v_apres := v_reste;
  end if;

  -- CE QUI DÉPASSE, rangé sur la transaction ; un versement repris (une
  -- pièce revenue après « pièce introuvable ») retire son ancienne entrée.
  if v_registre is not null and (v_rapproche > 0 or exists (
       select 1 from public.payments p where p.id = v_registre and jsonb_typeof(p.data -> 'aRapprocherDe') = 'object' and (p.data -> 'aRapprocherDe') ? v_id)) then
    v_range := public.range_au_registre(v_registre, v_id, v_rapproche, v_partage ->> 'raison',
      jsonb_build_object('pieceId', v_piece.id, 'le', v_quand)
      || case when v_data ? 'number' then jsonb_build_object('numero', v_data -> 'number') else '{}'::jsonb end);
    if coalesce((v_range ->> 'ok')::boolean, false) is not true then
      raise exception 'verse_sur_la_piece : le registre refuse (%)', coalesce(v_range ->> 'raison', '?');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'dejaVerse', false, 'pieceId', v_piece.id,
    'versementXof', v_verse, 'pourboireXof', v_pourboire, 'aRapprocherXof', v_rapproche,
    'raison', v_partage ->> 'raison', 'resteXof', public.porte_arrondi(v_apres)::numeric, 'statut', v_data -> 'status');
end $$;


-- ── 3. LE BANC INTÉRIEUR : L'AIDE, SUR DES PIÈCES ÉCRITES EN CLAIR ────────
-- Aucune table n'est touchée. Une promesse qui ne tient pas lève une
-- erreur : la migration entière s'annule.
do $banc$
declare
  v_kkia constant jsonb := '{"id":"kkia-t1","date":"2026-12-16","time":"10:05","method":"KkiaPay","cashbox":"KkiaPay","amountXof":10000}'::jsonb;
  r jsonb;
begin
  -- Le reste réglé le 16, merci de 2 000 F : au 16, chez KkiaPay, sous la clé du versement.
  r := public.pose_le_merci_a_son_jour('{"tipXof":2000,"payments":[{"id":"esp","date":"2026-12-14","amountXof":20000}]}'::jsonb, v_kkia, 2000);
  if r -> 'pourboiresPoses' <> '[{"jour":"2026-12-16","caisse":"KkiaPay","xof":2000,"versementId":"kkia-t1"}]'::jsonb then
    raise exception 'BANC 0297 : le merci ne se pose pas au jour de son versement (%)', r -> 'pourboiresPoses';
  end if;
  -- Relu : la ligne du même versement se remplace (tout son merci), celle du Trône demeure.
  r := public.pose_le_merci_a_son_jour('{"pourboiresPoses":[{"jour":"2026-12-15","caisse":"Caisse","xof":500},{"jour":"2026-12-16","caisse":"KkiaPay","xof":1000,"versementId":"kkia-t1"}]}'::jsonb, v_kkia, 3000);
  if r -> 'pourboiresPoses' <> '[{"jour":"2026-12-15","caisse":"Caisse","xof":500},{"jour":"2026-12-16","caisse":"KkiaPay","xof":3000,"versementId":"kkia-t1"}]'::jsonb then
    raise exception 'BANC 0297 : un versement relu doit garder une seule ligne, et les autres demeurer (%)', r -> 'pourboiresPoses';
  end if;
  -- Rien : sans merci, une pièce en devise, un versement en devise, l'avoir, l'acompte, sans caisse, sans jour lisible, des posés illisibles.
  if public.pose_le_merci_a_son_jour('{"a":1}'::jsonb, v_kkia, 0) <> '{"a":1}'::jsonb
     or public.pose_le_merci_a_son_jour('{"fx":{"code":"EUR","rate":655.957}}'::jsonb, v_kkia, 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia || '{"fx":{"code":"EUR"}}'::jsonb, 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia || '{"method":"Avoir"}'::jsonb, 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia || '{"method":"Acompte"}'::jsonb, 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia - 'cashbox', 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia || '{"cashbox":"  "}'::jsonb, 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia || '{"date":"16/12/2026"}'::jsonb, 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{}'::jsonb, v_kkia - 'id', 2000) ? 'pourboiresPoses'
     or public.pose_le_merci_a_son_jour('{"pourboiresPoses":{"x":1}}'::jsonb, v_kkia, 2000) <> '{"pourboiresPoses":{"x":1}}'::jsonb then
    raise exception 'BANC 0297 : un merci se pose là où la règle d''avant doit valoir';
  end if;
  -- Une date entière (avec l'heure) se lit à son jour ; un merci à centimes s'arrondit comme Math.round.
  r := public.pose_le_merci_a_son_jour('{"pourboiresPoses":null}'::jsonb, v_kkia || '{"date":"2026-12-16T23:10:00"}'::jsonb, 1499.5);
  if r -> 'pourboiresPoses' <> '[{"jour":"2026-12-16","caisse":"KkiaPay","xof":1500,"versementId":"kkia-t1"}]'::jsonb then
    raise exception 'BANC 0297 : le jour ou l''arrondi se lisent mal (%)', r -> 'pourboiresPoses';
  end if;
  -- La porte appelle l'aide sur ses deux chemins, et reste au service seul.
  if (select count(*) from regexp_matches(pg_get_functiondef('public.verse_sur_la_piece(text, jsonb)'::regprocedure), 'public\.pose_le_merci_a_son_jour\(', 'g')) <> 2 then
    raise exception 'BANC 0297 : la porte ne pose pas le merci sur ses deux chemins';
  end if;
  if has_function_privilege('anon', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.verse_sur_la_piece(text, jsonb)', 'execute') then
    raise exception 'BANC 0297 : la porte n''est plus réservée au serveur';
  end if;
  if has_function_privilege('anon', 'public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision)', 'execute')
     or has_function_privilege('authenticated', 'public.pose_le_merci_a_son_jour(jsonb, jsonb, double precision)', 'execute') then
    raise exception 'BANC 0297 : l''aide du merci reste ouverte à l''équipe';
  end if;
end $banc$;


-- ── 4. CONTRÔLE ──────────────────────────────────────────────────────────
-- Attendu : deux lignes. `pose_le_merci_a_son_jour` : `definer` faux, `anon`
-- et `equipe` faux. `verse_sur_la_piece` : `definer` vrai, `verrou`
-- « lock_timeout=5s », `anon` et `equipe` faux, `service` vrai, `merci` 2,
-- `empreinte` la seconde de la garde (section 0).
select p.proname as fonction,
       p.prosecdef as definer,
       array_to_string(p.proconfig, ' ') as reglages,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as equipe,
       has_function_privilege('service_role', p.oid, 'execute') as service,
       (select count(*) from regexp_matches(pg_get_functiondef(p.oid), 'public\.pose_le_merci_a_son_jour\(', 'g')) as merci,
       md5(replace(p.prosrc, chr(13), '')) as empreinte
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('verse_sur_la_piece', 'pose_le_merci_a_son_jour')
 order by p.proname;
