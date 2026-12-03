-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0282 · RETIRER UN VERSEMENT DU SERVEUR · 2 décembre 2026
--
-- À jouer APRÈS 0282, d'un seul tenant. Tout est ANNULÉ par l'exception
-- finale : aucune ligne ne reste, aucune trace, rien ne se dit en direct
-- (une transaction annulée ne s'annonce pas). Aucun argent réel, aucun nom :
-- une pièce FICTIVE (`essai-0282-…`), posée puis effacée avec tout le reste,
-- sur la vraie table et ses vrais déclencheurs. La direction est jouée par
-- l'identifiant d'un compte de direction existant, le temps de la
-- transaction (aucune ligne de `staff` n'est lue au-delà de cet
-- identifiant, aucune n'est écrite).
--
--   1. une pièce de 12 000, payée : 5 000 en espèces au comptoir, 7 000 par
--      KkiaPay (`kkia-essai-0282-tx1`, sa trace en ligne) ;
--   2. un compte qui n'est pas de la direction : refusé (`direction`), la
--      pièce intacte ;
--   3. la direction sans motif : refusé (`motif`), la pièce intacte ;
--   4. la direction, avec un motif : le versement KkiaPay sort, les espèces
--      restent, la trace en ligne reste, la pièce repasse « envoyée », le
--      retrait est tracé sur la pièce (clé, montant, motif, compte), la voie
--      nommée est ouverte pour cette pièce et cette clé ;
--   5. le même retrait rejoué : `deja`, rien ne bouge ;
--   6. les droits : ni anon ni public ; l'équipe appelle, la fonction juge.
-- La réponse tient en une phrase : « TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  r        jsonb;
  d        jsonb;
  avant    jsonb;
  dir      uuid;
  manque   text[] := array[]::text[];
begin
  if to_regprocedure('public.retire_le_versement(text, text, text)') is null then
    raise exception 'ESSAI 0282 : NE TIENT PAS, la fonction n''est pas posée (passez 0282 d''abord)';
  end if;
  select user_id into dir from public.staff where role in ('souverain', 'gerant') limit 1;
  if dir is null then
    raise exception 'ESSAI 0282 : NE TIENT PAS, aucun compte de direction pour jouer le retrait';
  end if;

  -- 1. La pièce, posée sans jeton (l'éditeur SQL).
  insert into public.invoices (id, branch_id, data) values ('essai-0282-f1', null, jsonb_build_object(
    'id', 'essai-0282-f1', 'kind', 'facture', 'status', 'payée', 'number', 'ESSAI-0282', 'date', to_char(now(), 'YYYY-MM-DD'),
    'lines', jsonb_build_array(jsonb_build_object('label', 'Essai', 'qty', 1, 'unitXof', 12000, 'discountPct', 0)),
    'globalDiscountPct', 0,
    'payments', jsonb_build_array(
      jsonb_build_object('id', 'pay-essai-0282', 'amountXof', 5000, 'method', 'Espèces', 'date', to_char(now(), 'YYYY-MM-DD'), 'time', '10:00'),
      jsonb_build_object('id', 'kkia-essai-0282-tx1', 'amountXof', 7000, 'method', 'KkiaPay', 'cashbox', 'KkiaPay', 'date', to_char(now(), 'YYYY-MM-DD'), 'time', '11:00')),
    'reglementsEnLigne', jsonb_build_array(jsonb_build_object('id', 'kkia-essai-0282-tx1', 'transactionId', 'essai-0282-tx1', 'payeLe', now(), 'montantXof', 7000, 'pourboireXof', 0, 'fraisXof', 0))));
  select data into avant from public.invoices where id = 'essai-0282-f1';

  -- 2. Un compte qui n'est pas de la direction.
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', gen_random_uuid())::text, true);
  r := public.retire_le_versement('essai-0282-f1', 'kkia-essai-0282-tx1', 'essai');
  if r ->> 'raison' is distinct from 'direction' then manque := manque || ('2 : un compte de l''équipe n''est pas refusé (' || coalesce(r::text, '?') || ')'); end if;
  if (select data from public.invoices where id = 'essai-0282-f1') is distinct from avant then manque := manque || '2 : la pièce a bougé'::text; end if;

  -- 3. La direction, sans motif.
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', dir)::text, true);
  r := public.retire_le_versement('essai-0282-f1', 'kkia-essai-0282-tx1', '   ');
  if r ->> 'raison' is distinct from 'motif' then manque := manque || ('3 : un retrait sans motif n''est pas refusé (' || coalesce(r::text, '?') || ')'); end if;
  if (select data from public.invoices where id = 'essai-0282-f1') is distinct from avant then manque := manque || '3 : la pièce a bougé'::text; end if;

  -- 4. La direction, avec un motif.
  r := public.retire_le_versement('essai-0282-f1', 'kkia-essai-0282-tx1', 'Essai à blanc : versement de test');
  select data into d from public.invoices where id = 'essai-0282-f1';
  if coalesce((r ->> 'ok')::boolean, false) is not true or coalesce((r ->> 'deja')::boolean, true) then manque := manque || ('4 : le retrait n''a pas eu lieu (' || coalesce(r::text, '?') || ')'); end if;
  if (select array_agg(x ->> 'id' order by o) from jsonb_array_elements(d -> 'payments') with ordinality t(x, o)) is distinct from array['pay-essai-0282'] then
    manque := manque || '4 : les versements restants ne sont pas les seules espèces'::text;
  end if;
  if jsonb_array_length(coalesce(d -> 'reglementsEnLigne', '[]'::jsonb)) <> 1 then manque := manque || '4 : la trace en ligne a bougé'::text; end if;
  if d ->> 'status' is distinct from 'envoyée' then manque := manque || ('4 : la pièce n''est pas repassée « envoyée » (' || coalesce(d ->> 'status', '?') || ')'); end if;
  if (d -> 'versementsRetires' -> 0 ->> 'id') is distinct from 'kkia-essai-0282-tx1'
     or (d -> 'versementsRetires' -> 0 ->> 'amountXof')::numeric is distinct from 7000
     or (d -> 'versementsRetires' -> 0 ->> 'raison') is distinct from 'Essai à blanc : versement de test'
     or (d -> 'versementsRetires' -> 0 ->> 'par') is distinct from dir::text then
    manque := manque || '4 : le retrait n''est pas tracé sur la pièce (clé, montant, motif, compte)'::text;
  end if;
  if current_setting('mnd.retrait_de_versement', true) is distinct from 'essai-0282-f1:kkia-essai-0282-tx1' then
    manque := manque || ('4 : la voie nommée n''est pas ouverte (' || coalesce(current_setting('mnd.retrait_de_versement', true), 'rien') || ')');
  end if;
  if (r -> 'data') is distinct from d then manque := manque || '4 : la pièce rendue n''est pas la pièce écrite'::text; end if;

  -- 5. Rejoué.
  r := public.retire_le_versement('essai-0282-f1', 'kkia-essai-0282-tx1', 'Essai à blanc, rejoué');
  if coalesce((r ->> 'deja')::boolean, false) is not true then manque := manque || '5 : le retrait rejoué ne dit pas « déjà »'::text; end if;
  if (select data from public.invoices where id = 'essai-0282-f1') is distinct from d then manque := manque || '5 : le retrait rejoué a écrit'::text; end if;

  -- 6. Les droits.
  if has_function_privilege('anon', 'public.retire_le_versement(text, text, text)', 'execute') then manque := manque || '6 : anon peut appeler'::text; end if;
  if not has_function_privilege('authenticated', 'public.retire_le_versement(text, text, text)', 'execute') then manque := manque || '6 : l''équipe ne peut pas appeler'::text; end if;

  if array_length(manque, 1) is null then
    raise exception 'ESSAI 0282 : TIENT (tout est annulé)';
  end if;
  raise exception 'ESSAI 0282 : NE TIENT PAS : %', array_to_string(manque, ' ; ');
end $$;
