-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0281 · LES RÉFÉRENCES MTN · 2 décembre 2026
--
-- À jouer APRÈS 0281, d'un seul tenant. Tout est ANNULÉ par l'exception
-- finale : aucune ligne ne reste, aucune trace. Aucun argent réel, aucun
-- nom : des références, des versements et des pièces FICTIFS
-- (`essai-0281-…`), posés puis effacés avec tout le reste, sur les vraies
-- tables. L'essai agit sous le compte d'une fiche de l'équipe existante (la
-- première, puis une autre si la Maison en a deux), comme le Trône.
--
--   1. une référence se réserve ; rejouée pour le même versement : « déjà » ;
--   2. la même, écrite autrement (« essai 0281-9a »), pour un autre
--      versement : refusée, la pièce qui la porte rendue ; déjà écrite sur
--      une pièce (la note d'une capture, la trace d'un MTN noté hors
--      ligne) : refusée aussi, sauf pour le versement qui la porte ;
--   3. une référence illisible, un versement ou une pièce vides : refusés ;
--   4. la transaction d'un règlement « Payer par MTN » : refusée, sa pièce
--      rendue ;
--   5. un versement pas encore écrit change de référence : l'ancienne se
--      libère ; écrit sur sa pièce, il ne la lâche plus et ne la libère pas ;
--   6. libérer la réservation d'un versement qui a échoué : elle redevient
--      libre ; une autre fiche (pas la direction) ne libère pas la sienne,
--      ni ne lui change sa référence ;
--   8. une réservation jamais écrite sur sa pièce : « en cours » dans le même
--      geste ; passé 15 minutes, elle est « en suspens », et celle qui l'a
--      faite la reprend sur la même pièce (jamais sur une autre, jamais une
--      autre fiche) ;
--   7. un compte hors de l'équipe : refusé ; les droits : ni anon ni
--      l'équipe n'écrivent la table, anon n'appelle pas les fonctions.
-- La réponse tient en une phrase : « TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  u1      uuid;
  u2      uuid;
  b       text;
  r       jsonb;
  manque  text[] := array[]::text[];
  saute   text := '';
  comme   text;
begin
  if to_regprocedure('public.reserve_la_reference_mtn(text, text, text, text, text, text)') is null
     or to_regprocedure('public.libere_la_reference_mtn(text, text)') is null then
    raise exception 'ESSAI 0281 : NE TIENT PAS, les fonctions ne sont pas posées (passez 0281 d''abord)';
  end if;
  select user_id into u1 from public.staff where user_id is not null order by user_id limit 1;
  if u1 is null then
    raise exception 'ESSAI 0281 : NE TIENT PAS, aucune fiche de l''équipe n''a de compte';
  end if;
  -- Une seconde fiche qui n'est pas de la direction, pour le refus de libérer.
  select user_id into u2 from public.staff
   where user_id is not null and user_id <> u1 and coalesce(role, '') not in ('souverain', 'gerant')
   order by user_id limit 1;
  b := coalesce((select id from public.branches order by id limit 1), 'essai-0281-maison');

  -- Les pièces fictives, posées par le serveur (comme une pièce réglée).
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.invoices (id, branch_id, data) values
    ('essai-0281-i1', b, jsonb_build_object('id', 'essai-0281-i1', 'branchId', b, 'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-0281-1',
      'date', '2026-12-02', 'lines', '[]'::jsonb, 'payments', '[]'::jsonb)),
    ('essai-0281-i3', b, jsonb_build_object('id', 'essai-0281-i3', 'branchId', b, 'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-0281-3',
      'date', '2026-12-02', 'lines', '[]'::jsonb,
      'payments', jsonb_build_array(jsonb_build_object('id', 'essai-0281-v5', 'amountXof', 1000, 'method', 'MTN MoMo')))),
    ('essai-0281-i4', b, jsonb_build_object('id', 'essai-0281-i4', 'branchId', b, 'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-0281-4',
      'date', '2026-12-02', 'lines', '[]'::jsonb,
      'payments', jsonb_build_array(
        jsonb_build_object('id', 'essai-0281-v8', 'amountXof', 1000, 'method', 'MTN MoMo', 'note', 'Capture lue · réf. ESSAI 0281-81 · reprise'),
        jsonb_build_object('id', 'essai-0281-v9', 'amountXof', 1000, 'method', 'MTN MoMo',
          'trace', jsonb_build_object('momo', jsonb_build_object('ref', 'ESSAI028182', 'lue', 'tapee', 'mot', 'Essai', 'aPointer', true))))));
  insert into public.collectes_mtn (reference, genre, origine, rdv_id, piece_id, branch_id, msisdn, montant_xof, reste_xof, demande_par, etat, transaction_mtn)
  values (gen_random_uuid(), 'reglement', 'comptoir', 'essai-0281-r2', 'essai-0281-i2', b, '2290100000000', 1000, 1000, 'essai 0281', 'recu', 'essai-0281-77');

  -- L'équipe, comme le Trône.
  comme := jsonb_build_object('role', 'authenticated', 'sub', u1)::text;
  perform set_config('request.jwt.claims', comme, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);

  -- 1.
  r := public.reserve_la_reference_mtn('ESSAI0281-9A', 'essai-0281-v1', 'essai-0281-i1', 'capture', null);
  if r is distinct from jsonb_build_object('ok', true, 'deja', false, 'ref', 'ESSAI02819A') then
    manque := manque || ('1 : la réservation rend ' || r::text);
  end if;
  if (select branch_id from public.references_mtn where ref_normalisee = 'ESSAI02819A') is distinct from b
     or (select lue from public.references_mtn where ref_normalisee = 'ESSAI02819A') is distinct from 'capture'
     or (select cree_par from public.references_mtn where ref_normalisee = 'ESSAI02819A') is distinct from u1 then
    manque := manque || '1 : la ligne ne porte pas sa maison, sa lecture ou son autrice'::text;
  end if;
  r := public.reserve_la_reference_mtn('essai0281 9a', 'essai-0281-v1', 'essai-0281-i1', 'capture', null);
  if r is distinct from jsonb_build_object('ok', true, 'deja', true, 'ref', 'ESSAI02819A') then
    manque := manque || ('1 : le rejeu rend ' || r::text);
  end if;

  -- 2.
  r := public.reserve_la_reference_mtn('essai 0281-9a', 'essai-0281-v2', 'essai-0281-i9', 'tapee', b);
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', 'essai-0281-i1', 'versementId', 'essai-0281-v1', 'enCours', true) then
    manque := manque || ('2 : la référence prise rend ' || r::text);
  end if;
  r := public.reserve_la_reference_mtn('ESSAI0281-9AB', 'essai-0281-v2', 'essai-0281-i9', 'tapee', b);
  if coalesce((r ->> 'ok')::boolean, false) is distinct from true then
    manque := manque || ('2 : une référence plus longue (ABC n''est pas ABCD) rend ' || r::text);
  end if;
  -- Déjà écrite sur une pièce : la note d'une capture, la trace d'un MTN noté hors ligne.
  r := public.reserve_la_reference_mtn('ESSAI-0281-81', 'essai-0281-v10', 'essai-0281-i1');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', 'essai-0281-i4', 'versementId', 'essai-0281-v8') then
    manque := manque || ('2 : la référence d''une capture encaissée rend ' || r::text);
  end if;
  r := public.reserve_la_reference_mtn('essai0281 82', 'essai-0281-v10', 'essai-0281-i1');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', 'essai-0281-i4', 'versementId', 'essai-0281-v9') then
    manque := manque || ('2 : la référence d''un MTN noté hors ligne rend ' || r::text);
  end if;
  r := public.reserve_la_reference_mtn('ESSAI028182', 'essai-0281-v9', 'essai-0281-i4');
  if r ->> 'ok' is distinct from 'true' then
    manque := manque || ('2 : le versement qui porte déjà sa référence ne la réserve pas : ' || r::text);
  end if;

  -- 3.
  if public.reserve_la_reference_mtn('AB-12', 'essai-0281-v3', 'essai-0281-i1') ->> 'raison' is distinct from 'illisible'
     or public.reserve_la_reference_mtn('ABCDEFGH', 'essai-0281-v3', 'essai-0281-i1') ->> 'raison' is distinct from 'illisible'
     or public.reserve_la_reference_mtn('ESSAI0281-31', '  ', 'essai-0281-i1') ->> 'raison' is distinct from 'sans_versement'
     or public.reserve_la_reference_mtn('ESSAI0281-31', 'essai-0281-v3', '') ->> 'raison' is distinct from 'sans_piece' then
    manque := manque || '3 : une demande illisible passe'::text;
  end if;

  -- 4.
  r := public.reserve_la_reference_mtn('ESSAI-0281-77', 'essai-0281-v4', 'essai-0281-i1');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'collecte', 'pieceId', 'essai-0281-i2') then
    manque := manque || ('4 : la transaction de Payer par MTN rend ' || r::text);
  end if;

  -- 5.
  r := public.reserve_la_reference_mtn('ESSAI0281-51', 'essai-0281-v1', 'essai-0281-i1');
  if r ->> 'ok' is distinct from 'true'
     or exists (select 1 from public.references_mtn where ref_normalisee = 'ESSAI02819A')
     or (select count(*) from public.references_mtn where versement_id = 'essai-0281-v1') <> 1 then
    manque := manque || ('5 : le versement qui change de référence ne lâche pas l''ancienne : ' || r::text);
  end if;
  r := public.reserve_la_reference_mtn('ESSAI0281-55', 'essai-0281-v5', 'essai-0281-i3');
  if r ->> 'ok' is distinct from 'true' then
    manque := manque || ('5 : le versement écrit ne réserve pas : ' || r::text);
  end if;
  r := public.reserve_la_reference_mtn('ESSAI0281-56', 'essai-0281-v5', 'essai-0281-i3');
  if r ->> 'raison' is distinct from 'versement_ecrit'
     or not exists (select 1 from public.references_mtn where ref_normalisee = 'ESSAI028155') then
    manque := manque || ('5 : un versement écrit change de référence : ' || r::text);
  end if;
  r := public.libere_la_reference_mtn('essai-0281-v5');
  if r ->> 'raison' is distinct from 'versement_ecrit'
     or not exists (select 1 from public.references_mtn where ref_normalisee = 'ESSAI028155') then
    manque := manque || ('5 : la référence d''un versement écrit se libère : ' || r::text);
  end if;

  -- 6.
  r := public.libere_la_reference_mtn('essai-0281-v1');
  if r is distinct from jsonb_build_object('ok', true, 'deja', false, 'ref', 'ESSAI028151')
     or exists (select 1 from public.references_mtn where versement_id = 'essai-0281-v1') then
    manque := manque || ('6 : libérer rend ' || r::text);
  end if;
  r := public.libere_la_reference_mtn('essai-0281-v1');
  if r is distinct from jsonb_build_object('ok', true, 'deja', true, 'ref', '') then
    manque := manque || ('6 : libérer deux fois rend ' || r::text);
  end if;
  if public.reserve_la_reference_mtn('ESSAI0281-51', 'essai-0281-v6', 'essai-0281-i1') ->> 'ok' is distinct from 'true' then
    manque := manque || '6 : la référence libérée ne se reprend pas'::text;
  end if;
  if u2 is not null then
    perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', u2)::text, true);
    perform set_config('request.jwt.claim.sub', u2::text, true);
    r := public.libere_la_reference_mtn('essai-0281-v6');
    if r ->> 'raison' is distinct from 'pas_a_vous' then
      manque := manque || ('6 : une autre fiche libère la réservation : ' || r::text);
    end if;
    -- Ni en lui changeant sa référence (la garde de libérer ne se contourne pas).
    r := public.reserve_la_reference_mtn('ESSAI0281-61', 'essai-0281-v6', 'essai-0281-i1');
    if r ->> 'raison' is distinct from 'pas_a_vous'
       or not exists (select 1 from public.references_mtn where ref_normalisee = 'ESSAI028151' and versement_id = 'essai-0281-v6')
       or exists (select 1 from public.references_mtn where ref_normalisee = 'ESSAI028161') then
      manque := manque || ('6 : une autre fiche change la référence d''une réservation qui n''est pas la sienne : ' || r::text);
    end if;
    perform set_config('request.jwt.claims', comme, true);
    perform set_config('request.jwt.claim.sub', u1::text, true);
  else
    saute := ' (une seule fiche hors direction : le refus de libérer n''a pas été essayé)';
  end if;

  -- 8. La réservation restée en route : l'écriture de la pièce a échoué après le geste.
  r := public.reserve_la_reference_mtn('ESSAI0281-91', 'essai-0281-v11', 'essai-0281-i1');
  if r ->> 'ok' is distinct from 'true' then
    manque := manque || ('8 : la réservation rend ' || r::text);
  end if;
  r := public.reserve_la_reference_mtn('ESSAI0281-91', 'essai-0281-v12', 'essai-0281-i1');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', 'essai-0281-i1', 'versementId', 'essai-0281-v11', 'enCours', true) then
    manque := manque || ('8 : dans le même geste (moins de 15 minutes), elle ne se reprend pas : ' || r::text);
  end if;
  update public.references_mtn set cree_le = now() - interval '20 minutes'
   where ref_normalisee in ('ESSAI028191', 'ESSAI028155');
  if not exists (select 1 from public.references_mtn_en_suspens(15) s where s.ref_normalisee = 'ESSAI028191' and s.a_vous)
     or exists (select 1 from public.references_mtn_en_suspens(15) s where s.ref_normalisee = 'ESSAI028155') then
    manque := manque || '8 : les réservations en suspens ne sont pas celles jamais écrites'::text;
  end if;
  if public.reserve_la_reference_mtn('ESSAI0281-91', 'essai-0281-v12', 'essai-0281-i3') ->> 'raison' is distinct from 'prise' then
    manque := manque || '8 : elle se reprend sur une autre pièce'::text;
  end if;
  if u2 is not null then
    perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', u2)::text, true);
    perform set_config('request.jwt.claim.sub', u2::text, true);
    if public.reserve_la_reference_mtn('ESSAI0281-91', 'essai-0281-v13', 'essai-0281-i1') ->> 'raison' is distinct from 'prise' then
      manque := manque || '8 : une autre fiche reprend la réservation d''une collègue'::text;
    end if;
    perform set_config('request.jwt.claims', comme, true);
    perform set_config('request.jwt.claim.sub', u1::text, true);
  end if;
  r := public.reserve_la_reference_mtn('ESSAI0281-91', 'essai-0281-v12', 'essai-0281-i1');
  if r is distinct from jsonb_build_object('ok', true, 'deja', false, 'ref', 'ESSAI028191', 'reprisDe', 'essai-0281-v11')
     or not exists (select 1 from public.references_mtn where ref_normalisee = 'ESSAI028191' and versement_id = 'essai-0281-v12') then
    manque := manque || ('8 : passé 15 minutes, celle qui l''a réservée ne la reprend pas sur sa pièce : ' || r::text);
  end if;

  -- 7.
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-000000000281"}', true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000281', true);
  if public.reserve_la_reference_mtn('ESSAI0281-71', 'essai-0281-v7', 'essai-0281-i1') ->> 'raison' is distinct from 'equipe'
     or public.libere_la_reference_mtn('essai-0281-v6') ->> 'raison' is distinct from 'equipe' then
    manque := manque || '7 : un compte hors de l''équipe passe'::text;
  end if;
  if has_table_privilege('anon', 'public.references_mtn', 'insert') or has_table_privilege('authenticated', 'public.references_mtn', 'insert')
     or has_table_privilege('authenticated', 'public.references_mtn', 'update') or has_table_privilege('authenticated', 'public.references_mtn', 'delete')
     or has_table_privilege('anon', 'public.references_mtn', 'select') then
    manque := manque || '7 : la table s''écrit hors des fonctions'::text;
  end if;
  if has_function_privilege('anon', 'public.reserve_la_reference_mtn(text, text, text, text, text, text)', 'execute')
     or has_function_privilege('anon', 'public.libere_la_reference_mtn(text, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.reserve_la_reference_mtn(text, text, text, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.versement_mtn_ecrit(text, text)', 'execute')
     or has_function_privilege('anon', 'public.references_mtn_en_suspens(integer)', 'execute') then
    manque := manque || '7 : les droits des fonctions ne sont pas ceux attendus'::text;
  end if;

  -- 9. LE SERVEUR (3 décembre 2026) : la clé de service réserve en disant qui
  -- a déclaré (l'équipe par WhatsApp) ; sans qui, refusé ; un autre
  -- déclarant ne libère pas ; le même, oui.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  if public.reserve_la_reference_mtn('ESSAI0281-90', 'essai-0281-s1', 'essai-0281-i1') ->> 'raison' is distinct from 'sans_qui'
     or public.reserve_la_reference_mtn('ESSAI0281-90', 'essai-0281-s1', 'essai-0281-i1', 'tapee', null, 'essai') ->> 'ok' is distinct from 'true'
     or public.libere_la_reference_mtn('essai-0281-s1', 'autre') ->> 'raison' is distinct from 'pas_a_vous'
     or public.libere_la_reference_mtn('essai-0281-s1', 'essai') ->> 'ok' is distinct from 'true' then
    manque := manque || '9 : le chemin du serveur ne suit pas sa règle'::text;
  end if;
  if not has_function_privilege('service_role', 'public.reserve_la_reference_mtn(text, text, text, text, text, text)', 'execute')
     or not has_function_privilege('service_role', 'public.libere_la_reference_mtn(text, text)', 'execute') then
    manque := manque || '9 : la clé de service n''a pas le droit d''appeler'::text;
  end if;

  raise exception 'ESSAI 0281 : %. Tout est annule.',
    case when cardinality(manque) = 0 then 'TIENT' || saute else 'NE TIENT PAS : ' || array_to_string(manque, ' ; ') end;
end $$;
