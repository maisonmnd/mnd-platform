-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0266 · UNE SEULE PORTE POUR POSER L'ARGENT · 1er décembre 2026
--
-- À jouer APRÈS 0266, d'un seul tenant. Tout est ANNULÉ par l'exception
-- finale : aucune ligne ne reste, aucune trace, rien ne se dit en direct
-- (une transaction annulée ne s'annonce pas). Aucun argent réel, aucun nom :
-- une pièce et une transaction FICTIVES (`essai-0266-…`), posées puis
-- effacées avec tout le reste, sur les vraies tables et leurs vrais
-- déclencheurs.
--
--   1. le comptoir encaisse 5 000 en espèces sur une pièce de 12 000 ;
--   2. la fonction du service verse 13 000, dont 1 000 de merci choisi :
--      7 000 sur la pièce, 1 000 de merci, 5 000 « à rapprocher » sur la
--      ligne de la transaction, les espèces intactes, la pièce « payée » ;
--   3. le même versement rejoué : refusé (`dejaVerse`), rien ne double ;
--   4. un jeton de l'équipe : refusé dedans (`reserve_au_serveur`) ;
--   5. les droits : ni anon ni l'équipe, le service seul ;
--   6. payée puis annulée, le même versement rejoué : déjà posé, rien rangé
--      une seconde fois (relecture A6) ;
--   7. un autre poste pose d'abord, sans le merci ; son règlement arrive avec
--      un merci de 1 000 : il passe du registre à la pièce, une fois.
-- La réponse tient en une phrase : « TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  r       jsonb;
  d       jsonb;
  p       jsonb;
  manque  text[] := array[]::text[];
begin
  if to_regprocedure('public.verse_sur_la_piece(text, jsonb)') is null then
    raise exception 'ESSAI 0266 : NE TIENT PAS, la porte n''est pas posée (passez 0266 d''abord)';
  end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  insert into public.invoices (id, branch_id, data) values ('essai-0266-f1', null, jsonb_build_object(
    'id', 'essai-0266-f1', 'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-0266', 'date', to_char(now(), 'YYYY-MM-DD'),
    'lines', jsonb_build_array(jsonb_build_object('label', 'Essai', 'qty', 1, 'unitXof', 12000, 'discountPct', 0)),
    'globalDiscountPct', 0, 'payments', '[]'::jsonb));
  insert into public.payments (id, branch_id, data) values ('essai-0266-tx1', null, jsonb_build_object(
    'id', 'essai-0266-tx1', 'provider', 'kkiapay', 'amountXof', 13000, 'feesXof', 0, 'partnerId', 'reg-essai-0266', 'status', 'success', 'at', now()));

  -- 1. Le comptoir.
  update public.invoices set data = data || jsonb_build_object('payments', jsonb_build_array(
    jsonb_build_object('id', 'essai-0266-esp', 'amountXof', 5000, 'method', 'Espèces', 'date', to_char(now(), 'YYYY-MM-DD'))))
   where id = 'essai-0266-f1';

  -- 2. Le service verse.
  r := public.verse_sur_la_piece('essai-0266-f1', jsonb_build_object(
    'id', 'kkia-essai-0266-tx1', 'montantXof', 13000, 'pourboireChoisiXof', 1000, 'resteVuXof', 12000, 'registre', 'essai-0266-tx1',
    'ligne', jsonb_build_object('date', to_char(now(), 'YYYY-MM-DD'), 'time', '12:00', 'method', 'KkiaPay', 'cashbox', 'KkiaPay', 'note', 'Essai à blanc'),
    'trace', jsonb_build_object('transactionId', 'essai-0266-tx1', 'payeLe', now(), 'fraisXof', 0),
    'defauts', jsonb_build_object('payment', 'KkiaPay', 'cashbox', 'KkiaPay')));
  select data into d from public.invoices where id = 'essai-0266-f1';
  select data into p from public.payments where id = 'essai-0266-tx1';
  if coalesce((r ->> 'ok')::boolean, false) is not true then manque := manque || ('2 : la porte refuse : ' || coalesce(r ->> 'raison', '?')); end if;
  if (r ->> 'versementXof')::numeric is distinct from 7000 then manque := manque || ('2 : versé ' || coalesce(r ->> 'versementXof', '?') || ' au lieu de 7 000'); end if;
  if (r ->> 'pourboireXof')::numeric is distinct from 1000 or (d ->> 'tipXof')::numeric is distinct from 1000 then manque := manque || '2 : le merci choisi n''est pas 1 000'::text; end if;
  if (p ->> 'aRapprocherXof')::numeric is distinct from 5000 or p ->> 'aRapprocher' is distinct from 'trop_percu' then manque := manque || '2 : les 5 000 de plus ne sont pas à rapprocher sur la transaction'::text; end if;
  if not (d -> 'payments' @> '[{"id":"essai-0266-esp","amountXof":5000}]'::jsonb) then manque := manque || '2 : les espèces du comptoir ont disparu'::text; end if;
  if d ->> 'status' is distinct from 'payée' then manque := manque || '2 : la pièce n''est pas payée'::text; end if;

  -- 3. Rejoué.
  r := public.verse_sur_la_piece('essai-0266-f1', jsonb_build_object('id', 'kkia-essai-0266-tx1', 'montantXof', 13000, 'registre', 'essai-0266-tx1'));
  if coalesce((r ->> 'dejaVerse')::boolean, false) is not true
     or (select jsonb_array_length(data -> 'payments') from public.invoices where id = 'essai-0266-f1') <> 2 then
    manque := manque || '3 : le versement rejoué a doublé'::text;
  end if;

  -- 4. Un jeton de l'équipe.
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  r := public.verse_sur_la_piece('essai-0266-f1', jsonb_build_object('id', 'kkia-essai-0266-tx2', 'montantXof', 100));
  if r ->> 'raison' is distinct from 'reserve_au_serveur' then manque := manque || '4 : un jeton de l''équipe passe la porte'::text; end if;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 5. Les droits.
  if has_function_privilege('anon', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.range_au_registre(text, text, numeric, text, jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.verse_sur_la_piece(text, jsonb)', 'execute') then
    manque := manque || '5 : les droits de la porte'::text;
  end if;

  -- 6. Payée, puis annulée au comptoir, puis le même versement rejoué (relecture A6) : rien ne se range une seconde fois.
  update public.invoices set data = data || '{"status":"annulée"}'::jsonb where id = 'essai-0266-f1';
  r := public.verse_sur_la_piece('essai-0266-f1', jsonb_build_object('id', 'kkia-essai-0266-tx1', 'montantXof', 13000, 'registre', 'essai-0266-tx1'));
  if coalesce((r ->> 'dejaVerse')::boolean, false) is not true
     or (select (data ->> 'aRapprocherXof')::numeric from public.payments where id = 'essai-0266-tx1') is distinct from 5000 then
    manque := manque || '6 : payée puis annulée, le versement rejoué se range une seconde fois'::text;
  end if;

  -- 7. Un autre poste pose d'abord, sans son merci ; son règlement arrive
  --    ensuite avec un merci de 1 000 (seconde relecture A6) : le merci passe
  --    du registre à la pièce, une fois.
  insert into public.invoices (id, branch_id, data) values ('essai-0266-f2', null, jsonb_build_object(
    'id', 'essai-0266-f2', 'kind', 'facture', 'status', 'envoyée', 'number', 'ESSAI-0266-2', 'date', to_char(now(), 'YYYY-MM-DD'),
    'lines', jsonb_build_array(jsonb_build_object('label', 'Essai', 'qty', 1, 'unitXof', 12000, 'discountPct', 0)),
    'globalDiscountPct', 0, 'payments', '[]'::jsonb));
  insert into public.payments (id, branch_id, data) values ('essai-0266-tx3', null, jsonb_build_object(
    'id', 'essai-0266-tx3', 'provider', 'kkiapay', 'amountXof', 13000, 'feesXof', 0, 'partnerId', 'reg-essai-0266-2', 'status', 'success', 'at', now()));
  r := public.verse_sur_la_piece('essai-0266-f2', jsonb_build_object('id', 'kkia-essai-0266-tx3', 'montantXof', 13000, 'registre', 'essai-0266-tx3',
    'trace', jsonb_build_object('transactionId', 'essai-0266-tx3')));
  -- Une lecture (sans `rendsLeMerci`) ne déplace rien ; son règlement, si.
  r := public.verse_sur_la_piece('essai-0266-f2', jsonb_build_object('id', 'kkia-essai-0266-tx3', 'montantXof', 13000, 'registre', 'essai-0266-tx3', 'pourboireChoisiXof', 1000));
  if (r ->> 'pourboireXof')::numeric is distinct from 0 then manque := manque || '7 : une lecture a déplacé le merci'::text; end if;
  r := public.verse_sur_la_piece('essai-0266-f2', jsonb_build_object('id', 'kkia-essai-0266-tx3', 'montantXof', 13000, 'registre', 'essai-0266-tx3', 'pourboireChoisiXof', 1000, 'rendsLeMerci', true));
  perform public.verse_sur_la_piece('essai-0266-f2', jsonb_build_object('id', 'kkia-essai-0266-tx3', 'montantXof', 13000, 'registre', 'essai-0266-tx3', 'pourboireChoisiXof', 1000, 'merciSeulement', true));
  select data into d from public.invoices where id = 'essai-0266-f2';
  select data into p from public.payments where id = 'essai-0266-tx3';
  if (r ->> 'pourboireXof')::numeric is distinct from 1000 or (d ->> 'tipXof')::numeric is distinct from 1000
     or (d -> 'reglementsEnLigne' -> 0 ->> 'pourboireXof')::numeric is distinct from 1000
     or p ? 'aRapprocherXof' or jsonb_array_length(d -> 'payments') <> 1 then
    manque := manque || '7 : le merci arrivé après un autre poste ne passe pas du registre à la pièce, une fois'::text;
  end if;

  raise exception 'ESSAI 0266 : %. Tout est annule.',
    case when cardinality(manque) = 0 then 'TIENT' else 'NE TIENT PAS : ' || array_to_string(manque, ' ; ') end;
end $$;
