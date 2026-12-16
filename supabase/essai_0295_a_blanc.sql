-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0295 · LA GARDE DES VERSEMENTS DU SERVEUR · 16 décembre 2026
--
-- À jouer AVANT 0295, d'un seul tenant (la mise en ligne l'envoie comme un
-- fichier SQL ordinaire). Tout est ANNULÉ par l'exception finale : la
-- migration, les pièces d'essai, chaque écriture, le registre des pièces
-- payées (`invoice_audit`) et les traces ; c'est le `begin … rollback` de
-- l'essai, en un seul envoi. Rien ne se dit en direct : une transaction
-- annulée ne s'annonce pas. Aucun argent réel, aucun nom : des pièces
-- FICTIVES (`essai-0295-…`), sur la vraie table et ses vrais déclencheurs.
-- La direction est jouée par l'identifiant d'un compte de direction
-- existant (de `staff`, seul l'identifiant est lu), le temps du retrait.
--
--   0. AVANT la migration : un poste en retard réécrit une pièce sans son
--      versement KkiaPay ; il sort (c'est ce que la garde ferme). Annulé.
--   Puis la migration, à l'identique, et sur une pièce de 12 000, payée :
--   5 000 au comptoir, 7 000 par KkiaPay (sa trace, 1 000 F de merci) :
--   1. le poste en retard (ni KkiaPay, ni trace, ni merci, « envoyée ») :
--      tout revient, la pièce repasse « payée », le retour est noté ;
--   2. la même écriture rejouée : rendu encore, noté deux fois ;
--   3. le comptoir encaisse encore 7 000 sur la pièce soldée : le double
--      encaissement est marqué, rien n'est retiré ;
--   4. le merci baissé à 0 : il remonte à ce que le serveur a posé ;
--   5. un versement MTN (`mtn-…`) retiré par une écriture ordinaire : rendu ;
--   6. un versement que seule la trace connaît (FedaPay) : rendu ;
--   7. un versement du comptoir retiré : il sort (la garde ne le garde pas) ;
--   8. la direction retire le KkiaPay par la voie nommée (0282) : il sort,
--      et ne revient pas ;
--   9. une écriture qui ne touche pas l'argent : passe telle quelle ;
--  10. des versements illisibles (pas un tableau) : aucune erreur, ce que
--      le serveur a posé revient ;
--  11. sa place parmi les déclencheurs de la table.
-- Aucune écriture ne lève : arriver au verdict le prouve. La réponse tient
-- en une phrase : « ESSAI 0295 : TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

create function pg_temp.essai_0295_piece() returns jsonb language sql immutable as $f$
  select jsonb_build_object(
    'id', 'essai-0295-f1', 'kind', 'facture', 'status', 'payée', 'number', 'ESSAI-0295', 'date', '2000-01-01',
    'lines', jsonb_build_array(jsonb_build_object('label', 'Essai', 'qty', 1, 'unitXof', 12000, 'discountPct', 0)),
    'globalDiscountPct', 0, 'tipXof', 1000,
    'payments', jsonb_build_array(
      jsonb_build_object('id', 'pay-essai-0295-a', 'amountXof', 5000, 'method', 'Espèces', 'date', '2000-01-01', 'time', '10:00'),
      jsonb_build_object('id', 'kkia-essai-0295-tx1', 'amountXof', 7000, 'method', 'KkiaPay', 'cashbox', 'KkiaPay', 'date', '2000-01-01', 'time', '11:00')),
    'reglementsEnLigne', jsonb_build_array(jsonb_build_object('id', 'kkia-essai-0295-tx1', 'transactionId', 'essai-0295-tx1',
      'payeLe', '2000-01-01T11:00:00.000Z', 'montantXof', 7000, 'pourboireXof', 1000, 'fraisXof', 0)))
$f$;

-- Ce que tenait le poste en retard : la pièce d'avant le règlement en ligne.
create function pg_temp.essai_0295_en_retard() returns jsonb language sql immutable as $f$
  select (pg_temp.essai_0295_piece() - 'reglementsEnLigne')
    || jsonb_build_object('status', 'envoyée', 'tipXof', 0, 'payments', jsonb_build_array(pg_temp.essai_0295_piece() -> 'payments' -> 0))
$f$;

create function pg_temp.essai_0295_ids(d jsonb) returns text language sql immutable as $f$
  select coalesce(string_agg(x ->> 'id', ',' order by o), '')
    from jsonb_array_elements(case when jsonb_typeof(d -> 'payments') = 'array' then d -> 'payments' else '[]'::jsonb end) with ordinality as t(x, o)
$f$;


-- ── 0. AVANT 0295 : le poste en retard efface le versement (annulé) ──────
do $avant$
declare
  d jsonb;
begin
  insert into public.invoices (id, branch_id, data) values ('essai-0295-f1', null, pg_temp.essai_0295_piece());
  begin
    update public.invoices set data = pg_temp.essai_0295_en_retard() where id = 'essai-0295-f1';
    select data into d from public.invoices where id = 'essai-0295-f1';
    raise exception using errcode = 'ZZ295', message = pg_temp.essai_0295_ids(d);
  exception when others then
    perform set_config('essai_0295.avant', case when sqlstate = 'ZZ295' then sqlerrm else 'refus ' || sqlstate end, false);
  end;
end $avant$;


-- ── LA MIGRATION 0295, à l'identique ─────────────────────────────────────
-- ⟨0295⟩
create or replace function public.garde_les_versements_du_serveur() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_data        jsonb;
  v_quand       text;
  v_vieux       jsonb;
  v_neuf        jsonb;
  v_traces      jsonb;
  v_ids_traces  text[];
  v_ids_neufs   text[];
  v_ids_vieux   text[];
  v_retrait     text;
  v_x           jsonb;
  v_cle         text;
  v_rendus      jsonb := '[]'::jsonb;
  v_merci_rendu double precision := 0;
  v_tip         double precision;
  v_tip_vieux   double precision;
  v_cible       double precision;
  v_plancher    double precision;
  v_notes       jsonb;
  v_ajoutes     int := 0;
  v_ajoute      text;
  v_total_v     double precision;
  v_total_n     double precision;
  v_somme_v     double precision;
  v_somme_n     double precision;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;
  -- Ni versement, ni trace, ni merci ne change : rien à garder.
  if (new.data -> 'payments') is not distinct from (old.data -> 'payments')
     and (new.data -> 'reglementsEnLigne') is not distinct from (old.data -> 'reglementsEnLigne')
     and (new.data -> 'tipXof') is not distinct from (old.data -> 'tipXof') then
    return new;
  end if;
  if jsonb_typeof(old.data) is distinct from 'object' or jsonb_typeof(new.data) is distinct from 'object' then
    return new;
  end if;

  begin
    v_data  := new.data;
    v_quand := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
    v_vieux := case when jsonb_typeof(old.data -> 'payments') = 'array' then old.data -> 'payments' else '[]'::jsonb end;
    v_neuf  := case when jsonb_typeof(new.data -> 'payments') = 'array' then new.data -> 'payments' else '[]'::jsonb end;

    -- ① LA TRACE EN LIGNE SE RÉUNIT, par identifiant.
    v_traces := case when jsonb_typeof(new.data -> 'reglementsEnLigne') = 'array' then new.data -> 'reglementsEnLigne' else '[]'::jsonb end;
    select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_traces
      from jsonb_array_elements(v_traces) x where coalesce(x ->> 'id', '') <> '';
    for v_x in select x from jsonb_array_elements(case when jsonb_typeof(old.data -> 'reglementsEnLigne') = 'array'
                                                        then old.data -> 'reglementsEnLigne' else '[]'::jsonb end)
                                 with ordinality as t(x, o) order by o loop
      v_cle := coalesce(v_x ->> 'id', '');
      if v_cle <> '' and not (v_cle = any(v_ids_traces)) then
        v_traces := v_traces || jsonb_build_array(v_x);
        v_ids_traces := v_ids_traces || v_cle;
        v_data := v_data || jsonb_build_object('reglementsEnLigne', v_traces);
      end if;
    end loop;

    -- ② UN VERSEMENT DU SERVEUR QUI MANQUE REVIENT, sauf par la voie nommée (0282).
    select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_neufs
      from jsonb_array_elements(v_neuf) x where coalesce(x ->> 'id', '') <> '';
    v_retrait := coalesce(current_setting('mnd.retrait_de_versement', true), '');
    for v_x in select x from jsonb_array_elements(v_vieux) with ordinality as t(x, o) order by o loop
      v_cle := coalesce(v_x ->> 'id', '');
      continue when v_cle = '' or v_cle = any(v_ids_neufs);
      -- La règle du Trône (`estUneCleDuServeur`), qui lit la clé sans ses blancs.
      continue when not (btrim(v_cle) ~ '^(kkia|mtn)-' or btrim(v_cle) = any(v_ids_traces));
      continue when v_retrait = new.id || ':' || v_cle;
      v_neuf := v_neuf || jsonb_build_array(v_x);
      v_ids_neufs := v_ids_neufs || v_cle;
      v_rendus := v_rendus || jsonb_build_array(v_x);
    end loop;
    if jsonb_array_length(v_rendus) > 0 then
      v_data := v_data || jsonb_build_object('payments', v_neuf);
    end if;

    -- ③ LE MERCI : celui de ce qui revient, puis le plancher du serveur ;
    -- jamais au-dessus de ce que la pièce d'avant portait.
    v_tip := public.porte_nombre(new.data -> 'tipXof');
    v_tip_vieux := public.porte_nombre(old.data -> 'tipXof');
    v_cible := v_tip;
    if jsonb_array_length(v_rendus) > 0 then
      select coalesce(sum(public.porte_nombre(t -> 'pourboireXof')), 0) into v_merci_rendu
        from jsonb_array_elements(v_traces) t
       where t ->> 'id' in (select r ->> 'id' from jsonb_array_elements(v_rendus) r);
      v_cible := greatest(v_cible, least(v_tip_vieux, v_tip + v_merci_rendu));
    end if;
    if jsonb_array_length(v_rendus) > 0 or v_tip < v_tip_vieux then
      select coalesce(sum(public.porte_nombre(t -> 'pourboireXof')), 0) into v_plancher
        from jsonb_array_elements(v_traces) t
       where coalesce(t ->> 'id', '') <> '' and t ->> 'id' = any(v_ids_neufs);
      v_cible := greatest(v_cible, least(v_plancher, v_tip_vieux));
    end if;
    if v_cible > v_tip then
      v_data := v_data || jsonb_build_object('tipXof',
        case when v_cible = v_tip_vieux then old.data -> 'tipXof' else to_jsonb(v_cible::numeric) end);
    end if;

    if jsonb_array_length(v_rendus) > 0 then
      -- ④ LE STATUT SUIT L'ARGENT RENDU.
      if coalesce(v_data ->> 'kind', 'facture') = 'facture'
         and coalesce(v_data ->> 'status', '') not in ('annulée', 'payée')
         and public.reste_de_la_piece(v_data) <= 0 then
        v_data := v_data || jsonb_build_object('status', 'payée');
      end if;
      -- ⑤ CE QUI A ÉTÉ RENDU SE NOTE : une entrée par clé, les trente dernières.
      v_notes := case when jsonb_typeof(new.data -> 'versementsRendus') = 'array' then new.data -> 'versementsRendus'
                      when jsonb_typeof(old.data -> 'versementsRendus') = 'array' then old.data -> 'versementsRendus'
                      else '[]'::jsonb end;
      for v_x in select x from jsonb_array_elements(v_rendus) with ordinality as t(x, o) order by o loop
        v_cle := v_x ->> 'id';
        if exists (select 1 from jsonb_array_elements(v_notes) n where n ->> 'id' = v_cle) then
          select coalesce(jsonb_agg(case when n ->> 'id' = v_cle
                                         then n || jsonb_build_object('fois', public.porte_nombre(n -> 'fois')::int + 1, 'le', v_quand)
                                         else n end order by o), '[]'::jsonb)
            into v_notes from jsonb_array_elements(v_notes) with ordinality as t(n, o);
        else
          v_notes := v_notes || jsonb_build_array(jsonb_build_object(
            'id', v_cle, 'amountXof', coalesce(v_x -> 'amountXof', 'null'::jsonb), 'le', v_quand, 'fois', 1));
        end if;
      end loop;
      if jsonb_array_length(v_notes) > 30 then
        select coalesce(jsonb_agg(n order by o), '[]'::jsonb) into v_notes
          from jsonb_array_elements(v_notes) with ordinality as t(n, o)
         where o > jsonb_array_length(v_notes) - 30;
      end if;
      v_data := v_data || jsonb_build_object('versementsRendus', v_notes);
    end if;

    -- ⑥ LE DOUBLE ENCAISSEMENT : un versement ajouté à une facture que ses
    -- versements soldaient déjà, et qui la fait dépasser son total.
    select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_vieux
      from jsonb_array_elements(v_vieux) x where coalesce(x ->> 'id', '') <> '';
    select count(*), (array_agg(x ->> 'id' order by o))[1] into v_ajoutes, v_ajoute
      from jsonb_array_elements(v_neuf) with ordinality as t(x, o)
     where not (coalesce(x ->> 'id', '') = any(v_ids_vieux));
    if v_ajoutes > 0
       and coalesce(v_data ->> 'kind', 'facture') = 'facture'
       and coalesce(v_data ->> 'status', '') <> 'annulée'
       and jsonb_typeof(v_data -> 'doubleEncaissement') is distinct from 'object' then
      v_total_v := public.reste_de_la_piece(old.data - 'payments' - 'status');
      v_total_n := public.reste_de_la_piece(v_data - 'payments' - 'status');
      select coalesce(sum(public.porte_nombre(x -> 'amountXof')), 0) into v_somme_v from jsonb_array_elements(v_vieux) x;
      select coalesce(sum(public.porte_nombre(x -> 'amountXof')), 0) into v_somme_n from jsonb_array_elements(v_neuf) x;
      if v_somme_v > 0 and v_somme_v >= v_total_v - 1
         and v_somme_n - v_total_n > 1
         and v_somme_n - v_total_n > (v_somme_v - v_total_v) + 1 then
        v_data := v_data || jsonb_build_object('doubleEncaissement', jsonb_build_object(
          'id', v_ajoute, 'le', v_quand, 'xof', round((v_somme_n - v_total_n)::numeric)));
      end if;
    end if;

    new.data := v_data;
  exception when others then
    raise warning 'garde_les_versements_du_serveur : la pièce % passe telle qu''elle est écrite (% : %)', new.id, sqlstate, sqlerrm;
  end;
  return new;
end $$;

revoke all on function public.garde_les_versements_du_serveur() from public, anon, authenticated;

drop trigger if exists garde_les_versements_du_serveur on public.invoices;
create trigger garde_les_versements_du_serveur
  before update on public.invoices
  for each row execute function public.garde_les_versements_du_serveur();
-- ⟨/0295⟩


-- ── APRÈS 0295 : les cas, puis le verdict, puis tout est annulé ──────────
do $essai$
declare
  d        jsonb;
  r        jsonb;
  dir      uuid;
  manque   text[] := array[]::text[];
  v_noms   text[];
  v_ici    int;
  v_avant text := current_setting('essai_0295.avant', true);
begin
  -- 1. Le poste en retard.
  update public.invoices set data = pg_temp.essai_0295_en_retard() where id = 'essai-0295-f1';
  select data into d from public.invoices where id = 'essai-0295-f1';
  if pg_temp.essai_0295_ids(d) is distinct from 'pay-essai-0295-a,kkia-essai-0295-tx1' then
    manque := manque || ('1 : le versement KkiaPay n''est pas revenu (' || pg_temp.essai_0295_ids(d) || ')');
  end if;
  if (d -> 'reglementsEnLigne' -> 0 ->> 'id') is distinct from 'kkia-essai-0295-tx1' then manque := manque || '1 : la trace en ligne n''est pas revenue'::text; end if;
  if (d ->> 'tipXof')::numeric is distinct from 1000 then manque := manque || ('1 : le merci n''est pas revenu (' || coalesce(d ->> 'tipXof', 'absent') || ')'); end if;
  if d ->> 'status' is distinct from 'payée' then manque := manque || ('1 : la pièce n''est pas repassée « payée » (' || coalesce(d ->> 'status', '?') || ')'); end if;
  if (d -> 'versementsRendus' -> 0 ->> 'id') is distinct from 'kkia-essai-0295-tx1' or (d -> 'versementsRendus' -> 0 ->> 'fois') is distinct from '1'
     or (d -> 'versementsRendus' -> 0 ->> 'amountXof')::numeric is distinct from 7000 then
    manque := manque || '1 : le retour n''est pas noté sur la pièce'::text;
  end if;

  -- 2. Rejoué.
  update public.invoices set data = pg_temp.essai_0295_en_retard() where id = 'essai-0295-f1';
  select data into d from public.invoices where id = 'essai-0295-f1';
  if pg_temp.essai_0295_ids(d) is distinct from 'pay-essai-0295-a,kkia-essai-0295-tx1' or (d -> 'versementsRendus' -> 0 ->> 'fois') is distinct from '2'
     or jsonb_array_length(d -> 'versementsRendus') <> 1 then
    manque := manque || ('2 : rejoué, le retour n''est pas compté deux fois (' || coalesce(d ->> 'versementsRendus', '?') || ')');
  end if;

  -- 3. Le comptoir encaisse encore 7 000 sur la pièce soldée.
  update public.invoices set data = data || jsonb_build_object('payments', (data -> 'payments') || jsonb_build_array(
    jsonb_build_object('id', 'pay-essai-0295-b', 'amountXof', 7000, 'method', 'Espèces', 'date', '2000-01-01', 'time', '12:00')))
   where id = 'essai-0295-f1';
  select data into d from public.invoices where id = 'essai-0295-f1';
  if (d -> 'doubleEncaissement' ->> 'id') is distinct from 'pay-essai-0295-b' or (d -> 'doubleEncaissement' ->> 'xof')::numeric is distinct from 7000 then
    manque := manque || ('3 : le double encaissement n''est pas marqué (' || coalesce(d ->> 'doubleEncaissement', 'rien') || ')');
  end if;
  if pg_temp.essai_0295_ids(d) is distinct from 'pay-essai-0295-a,kkia-essai-0295-tx1,pay-essai-0295-b' then manque := manque || '3 : un versement a bougé'::text; end if;

  -- 4. Le merci baissé à 0.
  update public.invoices set data = data || '{"tipXof":0}'::jsonb where id = 'essai-0295-f1';
  if (select (data ->> 'tipXof')::numeric from public.invoices where id = 'essai-0295-f1') is distinct from 1000 then
    manque := manque || '4 : le merci est descendu sous ce que le serveur a posé'::text;
  end if;

  -- 5. MTN, et 6. une clé que seule la trace connaît, retirés par une écriture ordinaire.
  insert into public.invoices (id, branch_id, data) values ('essai-0295-f2', null, jsonb_build_object(
    'id', 'essai-0295-f2', 'kind', 'facture', 'status', 'payée', 'number', 'ESSAI-0295-2', 'date', '2000-01-01',
    'lines', jsonb_build_array(jsonb_build_object('label', 'Essai', 'qty', 1, 'unitXof', 10000, 'discountPct', 0)), 'globalDiscountPct', 0,
    'payments', jsonb_build_array(
      jsonb_build_object('id', 'mtn-essai-0295', 'amountXof', 4000, 'method', 'MTN MoMo', 'date', '2000-01-01'),
      jsonb_build_object('id', 'lien-essai-0295', 'amountXof', 6000, 'method', 'FedaPay', 'date', '2000-01-01')),
    'reglementsEnLigne', jsonb_build_array(jsonb_build_object('id', 'lien-essai-0295', 'montantXof', 6000, 'pourboireXof', 0))));
  update public.invoices set data = data || '{"payments":[]}'::jsonb where id = 'essai-0295-f2';
  select data into d from public.invoices where id = 'essai-0295-f2';
  if pg_temp.essai_0295_ids(d) is distinct from 'mtn-essai-0295,lien-essai-0295' then
    manque := manque || ('5-6 : MTN ou la clé de la trace ne sont pas revenus (' || pg_temp.essai_0295_ids(d) || ')');
  end if;

  -- 7. Un versement du comptoir retiré : il sort.
  update public.invoices set data = data || jsonb_build_object('payments', (
      select jsonb_agg(x order by o) from jsonb_array_elements(data -> 'payments') with ordinality as t(x, o) where x ->> 'id' <> 'pay-essai-0295-b'))
   where id = 'essai-0295-f1';
  select data into d from public.invoices where id = 'essai-0295-f1';
  if pg_temp.essai_0295_ids(d) is distinct from 'pay-essai-0295-a,kkia-essai-0295-tx1' then
    manque := manque || ('7 : le versement du comptoir n''a pas pu sortir (' || pg_temp.essai_0295_ids(d) || ')');
  end if;

  -- 8. La direction, par la voie nommée.
  select user_id into dir from public.staff where role in ('souverain', 'gerant') and user_id is not null limit 1;
  if dir is null then
    manque := manque || '8 : aucun compte de direction pour jouer le retrait'::text;
  elsif to_regprocedure('public.retire_le_versement(text, text, text)') is null then
    manque := manque || '8 : retire_le_versement (0282) absente'::text;
  else
    perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'sub', dir)::text, true);
    perform set_config('request.jwt.claim.sub', dir::text, true);
    r := public.retire_le_versement('essai-0295-f1', 'kkia-essai-0295-tx1', 'Essai à blanc de 0295');
    perform set_config('request.jwt.claims', '', true);
    perform set_config('request.jwt.claim.sub', '', true);
    select data into d from public.invoices where id = 'essai-0295-f1';
    if coalesce((r ->> 'ok')::boolean, false) is not true or pg_temp.essai_0295_ids(d) is distinct from 'pay-essai-0295-a' then
      manque := manque || ('8 : la voie nommée ne retire pas le versement (' || coalesce(r ->> 'raison', '') || ' ' || pg_temp.essai_0295_ids(d) || ')');
    end if;
    update public.invoices set data = data || '{"note":"apres le retrait"}'::jsonb where id = 'essai-0295-f1';
    if pg_temp.essai_0295_ids((select data from public.invoices where id = 'essai-0295-f1')) is distinct from 'pay-essai-0295-a' then
      manque := manque || '8 : le versement retiré par la direction est revenu'::text;
    end if;
  end if;

  -- 9. Une écriture qui ne touche pas l'argent.
  select data into d from public.invoices where id = 'essai-0295-f2';
  update public.invoices set data = data || '{"note":"essai 0295"}'::jsonb where id = 'essai-0295-f2';
  if (select data from public.invoices where id = 'essai-0295-f2') is distinct from d || '{"note":"essai 0295"}'::jsonb then
    manque := manque || '9 : une écriture sans argent a été changée'::text;
  end if;

  -- 10. Des versements illisibles.
  update public.invoices set data = data || '{"payments":"illisible"}'::jsonb where id = 'essai-0295-f2';
  if pg_temp.essai_0295_ids((select data from public.invoices where id = 'essai-0295-f2')) is distinct from 'mtn-essai-0295,lien-essai-0295' then
    manque := manque || '10 : des versements illisibles effacent ce que le serveur a posé'::text;
  end if;

  -- 11. Sa place.
  -- Les déclencheurs passent dans l'ordre de leurs noms : après les gardes de
  -- la cliente, avant le registre des pièces payées et l'heure.
  select array_agg(tgname::text order by tgname collate "C") into v_noms from pg_trigger
   where tgrelid = 'public.invoices'::regclass and not tgisinternal and (tgtype & 2) = 2 and (tgtype & 16) = 16;
  v_ici := array_position(v_noms, 'garde_les_versements_du_serveur');
  if v_ici is null
     or coalesce(array_position(v_noms, 'a_rien_a_ecrire'), 0) > v_ici
     or coalesce(array_position(v_noms, 'garde_argent_cliente_biu'), 0) > v_ici
     or coalesce(array_position(v_noms, 'garde_de_la_piece_cliente_biud'), 0) > v_ici
     or coalesce(array_position(v_noms, 'invoice_trace_modif'), 999) < v_ici
     or coalesce(array_position(v_noms, 'z_l_heure_ne_bouge_pas'), 999) < v_ici then
    manque := manque || ('11 : la garde n''est pas à sa place (' || coalesce(array_to_string(v_noms, ' < '), 'aucun déclencheur') || ')');
  end if;

  if array_length(manque, 1) is null then
    raise exception 'ESSAI 0295 : TIENT (tout est annulé ; avant la garde, le poste en retard laissait [%])', v_avant;
  end if;
  raise exception 'ESSAI 0295 : NE TIENT PAS : % (avant la garde : [%])', array_to_string(manque, ' ; '), v_avant;
end $essai$;
