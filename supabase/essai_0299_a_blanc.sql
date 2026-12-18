-- ═══════════════════════════════════════════════════════════════════════════
-- ESSAI À BLANC DE 0299 · LA RÉFÉRENCE D'UN CRÉDIT · 17 décembre 2026
-- (corrigé le 18 décembre 2026 après la contre-relecture : cas 4, 10, 14 à 18)
--
-- À jouer AVANT 0299 (ou après : la garde reconnaît ses propres fonctions),
-- d'un seul tenant, avec `--destructif` comme la migration qu'il porte (ses
-- seuls `delete from` sont dans les corps des fonctions). Tout est ANNULÉ par
-- l'exception finale : la migration, les porteurs d'essai, chaque
-- réservation, chaque marque au registre, les traces ; c'est le `begin …
-- rollback` de l'essai, en un seul envoi. Aucun argent réel, aucun nom : une
-- pièce, des contrats, des cartes, des paiements et des dépôts FICTIFS
-- (`essai-0299-…`), sur les vraies tables et leurs vrais déclencheurs, sous
-- le compte de fiches de l'équipe existantes (seul l'identifiant est lu),
-- comme le Trône.
--
--   La migration, à l'identique (le banc compare les deux blocs). Puis :
--   1. une échéance (le contrat) réserve sa référence MTN ; rejouée : « déjà » ;
--   2. la même, pour une pièce (par l'enveloppe de 0281) ou une carte :
--      prise, en cours, et l'écran sait par quoi (le contrat) ;
--   3. le versement écrit sur le contrat : prise, plus « en cours », elle ne
--      se libère plus ;
--   4. une carte cadeau en KkiaPay (le paiement du TPE, sans cible ; le n°
--      de reçu « rcp_ ») : réservée sous sa forme nue, la ligne du registre
--      MARQUÉE (G1) ; un dépôt ne la prend pas ; la carte réglée avec ce
--      crédit, elle ne se libère plus ;
--   5. un paiement KkiaPay EN LIGNE (sa cible au registre) : refusé ;
--   6. une transaction KkiaPay déjà sur une pièce : prise, la pièce rendue ;
--   7. la transaction d'un « Payer par MTN » : refusée ;
--   8. un dépôt dont l'écriture a échoué : une autre fiche ne libère pas sa
--      réservation, elle oui ; le dépôt écrit, elle tient ;
--   9. les refus de forme ;
--  10. réservée et jamais écrite depuis 20 minutes : en suspens ; un dépôt
--      ne se reprend pas (m2) ; un contrat, par elle sur le même porteur,
--      jamais sur un autre ;
--  11. l'enveloppe de 0281 pose la même ligne qu'avant pour une pièce ;
--  12. le serveur réserve en disant qui a déclaré ;
--  13. les droits, et `reserve_la_reference_mtn` sans surcharge ;
--  14. G1 : un reçu du TPE pris par un avoir, un « autre montant » `tpa-`
--      pris par une échéance : marqués ; « Réessayer » : « déjà » ; un autre
--      crédit : prise ; libérés, la ligne redevient celle d'avant ;
--  15. m1 : un mouvement d'un autre compte, ou d'une autre carte, ne rend
--      pas la réservation « écrite » ;
--  16. m10 : l'échéance écrite sur sa pièce de formule seule : écrite ;
--  17. M2 et Q2 : la liste en suspens, à la direction seule ; une carte ou
--      un dépôt d'une autre se libère après 6 heures, un contrat tout de
--      suite ; l'enveloppe de 0281 sur la réservation d'un crédit ;
--  18. les droits de la liste et de la marque.
--  (M1, l'écriture en vol, demande deux connexions : le banc le dit, l'essai
--  ne le joue pas, il tient en une seule transaction.)
-- La réponse tient en une phrase : « ESSAI 0299 : TIENT » ou « NE TIENT PAS : … ».
-- ═══════════════════════════════════════════════════════════════════════════

-- ⟨la migration⟩
set local lock_timeout = '5s';


-- ── 0. LA GARDE : LES FONCTIONS REMPLACÉES SONT CELLES DE 0281 ────────────
-- Les empreintes (md5 de `prosrc`, retours chariot ôtés, comme 0297) de
-- 0281, ou celles que pose ce fichier (le rejeu). Toute autre arrête tout,
-- avant la moindre écriture. Le banc les recalcule depuis les textes.
do $garde$
declare
  v_e text;
begin
  select md5(replace(prosrc, chr(13), '')) into v_e
    from pg_proc where oid = to_regprocedure('public.reserve_la_reference_mtn(text, text, text, text, text, text)');
  if v_e is null or v_e not in ('d9d78eefde7bb47c975e7e9b0cd587ad', '98eff528af14b8f22c5f8331f2c35382') then
    raise exception 'la reference d''un credit : reserve_la_reference_mtn en base n''est ni celle de 0281 ni celle-ci (empreinte %) : rien n''est posé, relire la base', coalesce(v_e, 'absente');
  end if;
  select md5(replace(prosrc, chr(13), '')) into v_e
    from pg_proc where oid = to_regprocedure('public.libere_la_reference_mtn(text, text)');
  if v_e is null or v_e not in ('418ba32d9f6794e88916508c7e6ff655', 'cea74c2bfbf7923802ffb8c94e261985') then
    raise exception 'la reference d''un credit : libere_la_reference_mtn en base n''est ni celle de 0281 ni celle-ci (empreinte %) : rien n''est posé, relire la base', coalesce(v_e, 'absente');
  end if;
  select md5(replace(prosrc, chr(13), '')) into v_e
    from pg_proc where oid = to_regprocedure('public.references_mtn_en_suspens(integer)');
  if v_e is null or v_e not in ('624a40c7636f616c66d8a920514c4725', 'be268ccba8b59a7daddc26783c16d396') then
    raise exception 'la reference d''un credit : references_mtn_en_suspens en base n''est ni celle de 0281 ni celle-ci (empreinte %) : rien n''est posé, relire la base', coalesce(v_e, 'absente');
  end if;
end $garde$;


-- ── 1. LE PORTEUR, SUR LA TABLE DE 0281 ──────────────────────────────────
alter table public.references_mtn add column if not exists porteur text not null default 'piece';
alter table public.references_mtn add column if not exists porteur_id text;
alter table public.references_mtn alter column piece_id drop not null;
alter table public.references_mtn drop constraint if exists references_mtn_porteur_connu;
alter table public.references_mtn add constraint references_mtn_porteur_connu
  check (porteur in ('piece', 'contrat', 'carte', 'depot'));
-- Une pièce, et elle seule, a sa pièce ; un crédit nomme son porteur.
alter table public.references_mtn drop constraint if exists references_mtn_porteur_lie;
alter table public.references_mtn add constraint references_mtn_porteur_lie
  check ((porteur = 'piece') = (piece_id is not null)
         and (porteur = 'piece' or porteur_id is not null)
         and (porteur_id is null or char_length(porteur_id) between 1 and 120));
create index if not exists references_mtn_par_porteur on public.references_mtn (porteur, porteur_id);


-- ── 2. LA FORME D'UNE RÉFÉRENCE KKIAPAY ──────────────────────────────────
-- `normaliseLaReferenceKkiapay` (shared/tpe-kkiapay-pur.ts), au signe près :
-- les espaces tombent, puis « rcp_ » (le n° de reçu porte la même
-- transaction), puis les majuscules.
create or replace function public.normalise_reference_kkiapay(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select upper(regexp_replace(regexp_replace(coalesce(p, ''), '\s', '', 'g'), '^rcp_', '', 'i'));
$$;

-- `referenceKkiapayPlausible` : de 6 à 64 lettres, chiffres, « _ » ou « - ».
create or replace function public.reference_kkiapay_plausible(p text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select public.normalise_reference_kkiapay(p) ~ '^[A-Z0-9_-]{6,64}$';
$$;


-- ── 3. LA TABLE JUMELLE ──────────────────────────────────────────────────
create table if not exists public.references_kkiapay (
  ref_normalisee  text primary key check (ref_normalisee ~ '^[A-Z0-9_-]{6,64}$'),
  versement_id    text not null check (char_length(versement_id) between 1 and 120),
  piece_id        text check (piece_id is null or char_length(piece_id) between 1 and 120),
  branch_id       text,
  -- « recu » : le paiement reçu, touché dans la liste du registre ; « tapee » : la référence du reçu.
  lue             text not null default 'tapee' check (lue in ('recu', 'tapee')),
  cree_le         timestamptz not null default now(),
  cree_par        uuid,
  declare_par     text check (declare_par is null or char_length(declare_par) between 1 and 120),
  porteur         text not null default 'piece' check (porteur in ('piece', 'contrat', 'carte', 'depot')),
  porteur_id      text,
  constraint references_kkiapay_porteur_lie
    check ((porteur = 'piece') = (piece_id is not null)
           and (porteur = 'piece' or porteur_id is not null)
           and (porteur_id is null or char_length(porteur_id) between 1 and 120))
);
create unique index if not exists references_kkiapay_un_par_versement on public.references_kkiapay (versement_id);
create index if not exists references_kkiapay_par_porteur on public.references_kkiapay (porteur, porteur_id);

alter table public.references_kkiapay enable row level security;
drop policy if exists equipe_lit on public.references_kkiapay;
create policy equipe_lit on public.references_kkiapay for select to authenticated
  using (public.is_staff());
revoke all on public.references_kkiapay from public, anon, authenticated;
grant select on public.references_kkiapay to authenticated;


-- ── 4. ÉCRITE, SELON LE PORTEUR ──────────────────────────────────────────
-- Le versement ET son porteur (m1) : un mouvement écrit sans rapport ne rend
-- pas « écrite » la réservation d'un autre (elle serait prise pour toujours).
create or replace function public.reference_ecrite_selon_le_porteur(p_porteur text, p_porteur_id text, p_piece_id text, p_versement_id text)
returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case coalesce(p_porteur, 'piece')
    when 'piece' then public.versement_mtn_ecrit(coalesce(p_piece_id, p_porteur_id), p_versement_id)
    -- Au contrat, ou sur sa pièce de formule (celle qu'il nomme, ou qui le
    -- nomme) : 0148 écrit les deux d'un bloc, et 0295 garde la pièce (m10).
    when 'contrat' then exists (
        select 1 from public.subscribers s,
          jsonb_array_elements(case when jsonb_typeof(s.data -> 'payments') = 'array' then s.data -> 'payments' else '[]'::jsonb end) v
         where s.id = p_porteur_id and v ->> 'id' = p_versement_id)
      or exists (
        select 1 from public.invoices i,
          jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) v
         where (i.id = (select s.data ->> 'invoiceId' from public.subscribers s where s.id = p_porteur_id)
                or i.data ->> 'subId' = p_porteur_id)
           and v ->> 'id' = p_versement_id)
    -- Son crédit, au registre sous ELLE (ou sous la fiche qui l'a rattachée,
    -- la carte le nommant), ou la carte réglée avec lui.
    when 'carte' then exists (
        select 1 from public.credit_movements m
         where m.id = p_versement_id
           and ((m.data ->> 'holderType' = 'carte' and m.data ->> 'holderId' = p_porteur_id)
                or exists (select 1 from public.cartes_cadeaux c where c.id = p_porteur_id and c.data ->> 'creditId' = p_versement_id)))
      or exists (select 1 from public.cartes_cadeaux c
                  where c.id = p_porteur_id and c.data ->> 'creditId' = p_versement_id
                    and coalesce(c.data ->> 'statut', '') not in ('', 'a-regler', 'annulee'))
    -- Sa ligne au registre des avoirs, sur CE compte (`type:id`).
    when 'depot' then exists (
        select 1 from public.credit_movements m
         where m.id = p_versement_id
           and coalesce(m.data ->> 'holderType', '') || ':' || coalesce(m.data ->> 'holderId', '') = p_porteur_id)
    else false
  end;
$$;
revoke all on function public.reference_ecrite_selon_le_porteur(text, text, text, text) from public, anon, authenticated;

-- QUI TIENT LA RÉFÉRENCE, pour la réponse : la pièce (comme 0281), ou le porteur.
create or replace function public.qui_tient_la_reference(p_porteur text, p_porteur_id text, p_piece_id text)
returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select case when coalesce(p_porteur, 'piece') = 'piece'
    then jsonb_build_object('pieceId', p_piece_id)
    else jsonb_build_object('porteur', p_porteur, 'porteurId', p_porteur_id) end;
$$;
revoke all on function public.qui_tient_la_reference(text, text, text) from public, anon, authenticated;

-- UNE TRANSACTION KKIAPAY DÉJÀ SUR UNE PIÈCE, par un autre versement que
-- `p_sauf` : la trace d'un versement (`trace.kkiapay.ref`, la caisse), un
-- versement posé par le serveur (`kkia-<transaction>`), un règlement en
-- ligne de la pièce (sa transaction ; ceux de MTN mis à part). Une pièce
-- annulée la garde aussi. Rend la pièce et le versement.
create or replace function public.reference_kkiapay_sur_les_pieces(p_ref text, p_sauf text)
returns table (piece_id text, versement_id text)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.piece_id, x.versement_id from (
    select i.id as piece_id, v ->> 'id' as versement_id
      from public.invoices i,
           jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) v
     where coalesce(v ->> 'id', '') <> coalesce(p_sauf, '')
       and ((v #> '{trace,kkiapay,ref}' is not null and public.normalise_reference_kkiapay(v #>> '{trace,kkiapay,ref}') = p_ref)
            or (coalesce(v ->> 'id', '') like 'kkia-%' and public.normalise_reference_kkiapay(substr(v ->> 'id', 6)) = p_ref))
    union all
    select i.id, t ->> 'id'
      from public.invoices i,
           jsonb_array_elements(case when jsonb_typeof(i.data -> 'reglementsEnLigne') = 'array' then i.data -> 'reglementsEnLigne' else '[]'::jsonb end) t
     where coalesce(t ->> 'transactionId', '') <> ''
       and coalesce(t ->> 'moyen', '') !~* '^mtn$'
       and coalesce(t ->> 'id', '') <> coalesce(p_sauf, '')
       and public.normalise_reference_kkiapay(t ->> 'transactionId') = p_ref
  ) x
  order by x.piece_id
  limit 1;
$$;
revoke all on function public.reference_kkiapay_sur_les_pieces(text, text) from public, anon, authenticated;

-- LE CONTRAT SE JUGE APRÈS L'ÉCRITURE EN VOL (M1). `verse_sur_l_abonnement`
-- (0148) tient la ligne du contrat `for update` jusqu'à son commit : la
-- prendre `for share` AVANT de juger attend ce commit (ou `lock_timeout`,
-- qui fait échouer l'appel sans rien rendre). Une carte, un dépôt, une pièce
-- s'écrivent au poste : rien à attendre ici.
create or replace function public.attends_le_porteur(p_porteur text, p_porteur_id text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if coalesce(p_porteur, '') = 'contrat' and coalesce(p_porteur_id, '') <> '' then
    perform 1 from public.subscribers where id = p_porteur_id for share;
  end if;
end $$;
revoke all on function public.attends_le_porteur(text, text) from public, anon, authenticated;


-- ── 4 bis. LA MARQUE AU REGISTRE (G1) ────────────────────────────────────
-- Le reçu KkiaPay pris par un crédit, marqué sur sa ligne de `payments` (sous
-- toutes les formes de sa référence) dans le vocabulaire de 0300 : `rangee`,
-- `rangeDe.credit`, `cibleVisee` `credit:<porteur>:<id>`. Jamais par-dessus
-- une autre cible (un paiement en ligne) ; le `partnerId` d'un « autre
-- montant » `tpa-…` reste (la marque suffit). Rend le nombre de lignes.
create or replace function public.marque_le_registre_d_un_credit(p_ref text, p_porteur text, p_porteur_id text, p_versement_id text)
returns integer
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  update public.payments p
     set data = p.data || jsonb_build_object(
           'rangee', true,
           'cibleVisee', 'credit:' || p_porteur || ':' || p_porteur_id,
           'rangeDe', (case when jsonb_typeof(p.data -> 'rangeDe') = 'object' then p.data -> 'rangeDe' else '{}'::jsonb end)
                      || jsonb_build_object('credit', jsonb_build_object(
                           'porteur', p_porteur, 'porteurId', p_porteur_id, 'versementId', p_versement_id,
                           'le', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))),
         updated_at = now()
   where public.normalise_reference_kkiapay(p.id) = p_ref
     and coalesce(p.data ->> 'provider', '') = 'kkiapay'
     and (coalesce(btrim(p.data ->> 'cibleVisee'), '') = '' or p.data ->> 'cibleVisee' like 'credit:%')
     and (coalesce(btrim(p.data ->> 'partnerId'), '') = '' or p.data ->> 'partnerId' like 'tpa-%')
     and coalesce(p.data #>> '{rangeDe,credit,versementId}', '') <> p_versement_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.marque_le_registre_d_un_credit(text, text, text, text) from public, anon, authenticated;

-- La marque retirée avec la réservation : la ligne redevient celle d'avant
-- (sans `rangee`, ni `cibleVisee`, ni `rangeDe`) quand le crédit était sa
-- seule marque ; sinon, seule la part du crédit tombe.
create or replace function public.demarque_le_registre_d_un_credit(p_ref text, p_versement_id text)
returns integer
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  n integer;
begin
  update public.payments p
     set data = case
           when ((p.data -> 'rangeDe') - 'credit') = '{}'::jsonb and coalesce(p.data ->> 'cibleVisee', '') like 'credit:%'
             then p.data - 'rangeDe' - 'rangee' - 'cibleVisee'
           else jsonb_set(p.data, '{rangeDe}', (p.data -> 'rangeDe') - 'credit') end,
         updated_at = now()
   where public.normalise_reference_kkiapay(p.id) = p_ref
     and coalesce(p.data ->> 'provider', '') = 'kkiapay'
     and p.data #>> '{rangeDe,credit,versementId}' = p_versement_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.demarque_le_registre_d_un_credit(text, text) from public, anon, authenticated;


-- ── 5. RÉSERVER ──────────────────────────────────────────────────────────
-- La règle de 0281 (section 4), mot pour mot dans son ordre, pour deux
-- tables et quatre porteurs. Le serveur (clé de service) réserve en disant
-- qui a déclaré (`p_par`) ; l'équipe connectée, par son compte.
create or replace function public.reserve_la_reference_d_un_credit(
  p_fournisseur text, p_ref text, p_porteur text, p_porteur_id text, p_versement_id text,
  p_lue text default null, p_branch_id text default null, p_par text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_fourn   text := lower(btrim(coalesce(p_fournisseur, '')));
  v_porteur text := lower(btrim(coalesce(p_porteur, '')));
  v_pid     text := btrim(coalesce(p_porteur_id, ''));
  v_vers    text := btrim(coalesce(p_versement_id, ''));
  v_serveur boolean := public.porte_du_serveur() and auth.uid() is null;
  v_par     text := nullif(left(btrim(coalesce(p_par, '')), 120), '');
  v_table   text;
  v_ref     text;
  v_lue     text;
  v_branche text;
  v_t       record;
  v_a       record;
  v_sur     record;
  v_reg     record;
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
  if v_fourn = 'mtn' then
    v_table := 'references_mtn';
    v_ref := public.normalise_reference_mtn(p_ref);
    if not public.reference_mtn_plausible(v_ref) then
      return jsonb_build_object('ok', false, 'raison', 'illisible');
    end if;
    v_lue := case when p_lue = 'capture' then 'capture' else 'tapee' end;
  elsif v_fourn = 'kkiapay' then
    v_table := 'references_kkiapay';
    v_ref := public.normalise_reference_kkiapay(p_ref);
    if not public.reference_kkiapay_plausible(v_ref) then
      return jsonb_build_object('ok', false, 'raison', 'illisible');
    end if;
    v_lue := case when p_lue = 'recu' then 'recu' else 'tapee' end;
  else
    return jsonb_build_object('ok', false, 'raison', 'fournisseur');
  end if;
  if v_vers = '' or char_length(v_vers) > 120 then
    return jsonb_build_object('ok', false, 'raison', 'sans_versement');
  end if;
  if v_porteur not in ('piece', 'contrat', 'carte', 'depot') then
    return jsonb_build_object('ok', false, 'raison', 'porteur');
  end if;
  if v_pid = '' or char_length(v_pid) > 120 then
    return jsonb_build_object('ok', false, 'raison', case when v_porteur = 'piece' then 'sans_piece' else 'sans_porteur' end);
  end if;
  -- Deux appels pour le même versement passent l'un après l'autre (la clé de 0281 pour MTN).
  perform pg_advisory_xact_lock(hashtext('reference-' || v_fourn || ':' || v_vers));

  if v_fourn = 'mtn' then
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
  else
    -- Un paiement EN LIGNE au registre : il vise déjà sa cible, ou il est à
    -- rapprocher (`recuDuRegistre`, `kkiapay-tpe`). Celui du TPE, sans cible,
    -- ou l'« autre montant » d'un TPE de poche, reste à prendre. Celui qu'un
    -- crédit a marqué (G1) n'est pas « en ligne » : la réservation en décide
    -- plus bas (le même versement : « déjà » ; un autre : « prise »).
    select p.id, coalesce(nullif(btrim(p.data ->> 'partnerId'), ''), nullif(btrim(p.data ->> 'cibleVisee'), '')) as cible into v_reg
      from public.payments p
     where public.normalise_reference_kkiapay(p.id) = v_ref
       and coalesce(p.data ->> 'provider', '') = 'kkiapay'
       and coalesce(p.data #>> '{rangeDe,credit,versementId}', '') = ''
       and ((coalesce(btrim(p.data ->> 'partnerId'), '') <> '' and coalesce(p.data ->> 'partnerId', '') not like 'tpa-%')
            or coalesce(btrim(p.data ->> 'cibleVisee'), '') <> ''
            or coalesce(btrim(p.data ->> 'aRapprocher'), '') <> '')
     limit 1;
    if found then
      return jsonb_build_object('ok', false, 'raison', 'en_ligne')
        || case when coalesce(v_reg.cible, '') <> '' then jsonb_build_object('cible', v_reg.cible) else '{}'::jsonb end;
    end if;
  end if;

  -- La référence est-elle déjà prise ?
  execute format('select * from public.%I where ref_normalisee = $1 for update', v_table) into v_t using v_ref;
  get diagnostics n = row_count;
  if n > 0 then
    if v_t.versement_id = v_vers then
      -- Le même versement, rejoué : la ligne du registre arrivée depuis se marque.
      if v_fourn = 'kkiapay' and coalesce(v_t.porteur, 'piece') <> 'piece' then
        perform public.marque_le_registre_d_un_credit(v_ref, v_t.porteur, v_t.porteur_id, v_vers);
      end if;
      return jsonb_build_object('ok', true, 'deja', true, 'ref', v_ref);
    end if;
    perform public.attends_le_porteur(v_t.porteur, v_t.porteur_id);
    if public.reference_ecrite_selon_le_porteur(v_t.porteur, v_t.porteur_id, v_t.piece_id, v_t.versement_id) then
      return jsonb_build_object('ok', false, 'raison', 'prise', 'versementId', v_t.versement_id)
        || public.qui_tient_la_reference(v_t.porteur, v_t.porteur_id, v_t.piece_id);
    end if;
    -- RÉSERVÉE, JAMAIS ÉCRITE : celle qui l'a faite, sur le MÊME porteur, la
    -- reprend pour son nouveau versement passé 15 minutes (0281). Une pièce ou
    -- un contrat seulement (m2) : une carte, un dépôt s'écrivent au poste, la
    -- base ne sait pas encore s'ils le sont (la liste de la direction les
    -- rend). Sinon : prise, « en cours ».
    if ((not v_serveur and v_t.cree_par = auth.uid())
         or (v_serveur and v_t.cree_par is null and v_t.declare_par = v_par))
       and v_porteur in ('piece', 'contrat')
       and coalesce(v_t.porteur, 'piece') = v_porteur
       and (case when v_porteur = 'piece' then v_t.piece_id else v_t.porteur_id end) = v_pid
       and v_t.cree_le <= now() - interval '15 minutes' then
      v_reprise := v_t.versement_id;
    else
      return jsonb_build_object('ok', false, 'raison', 'prise', 'versementId', v_t.versement_id, 'enCours', true)
        || public.qui_tient_la_reference(v_t.porteur, v_t.porteur_id, v_t.piece_id);
    end if;
  end if;

  -- Déjà écrite sur une pièce par un autre versement : prise aussi.
  if v_fourn = 'mtn' then
    select s.piece_id, s.versement_id into v_sur from public.reference_mtn_sur_les_pieces(v_ref, v_vers) s;
  else
    select s.piece_id, s.versement_id into v_sur from public.reference_kkiapay_sur_les_pieces(v_ref, v_vers) s;
  end if;
  if found then
    return jsonb_build_object('ok', false, 'raison', 'prise', 'pieceId', v_sur.piece_id)
      || case when coalesce(v_sur.versement_id, '') <> '' then jsonb_build_object('versementId', v_sur.versement_id) else '{}'::jsonb end;
  end if;

  -- Ce versement tenait-il une autre référence ? Pas encore écrit : il la
  -- lâche, seulement par qui l'a réservée (ou la direction).
  execute format('select * from public.%I where versement_id = $1 for update', v_table) into v_a using v_vers;
  get diagnostics n = row_count;
  if n > 0 then
    if (v_serveur and (v_a.cree_par is not null or v_a.declare_par is distinct from v_par))
       or (not v_serveur and v_a.cree_par is distinct from auth.uid() and not public.est_direction()) then
      return jsonb_build_object('ok', false, 'raison', 'pas_a_vous', 'versementId', v_vers)
        || public.qui_tient_la_reference(v_a.porteur, v_a.porteur_id, v_a.piece_id);
    end if;
    perform public.attends_le_porteur(v_a.porteur, v_a.porteur_id);
    if public.reference_ecrite_selon_le_porteur(v_a.porteur, v_a.porteur_id, v_a.piece_id, v_vers) then
      return jsonb_build_object('ok', false, 'raison', 'versement_ecrit', 'versementId', v_vers)
        || public.qui_tient_la_reference(v_a.porteur, v_a.porteur_id, v_a.piece_id);
    end if;
    execute format('delete from public.%I where ref_normalisee = $1', v_table) using v_a.ref_normalisee;
    if v_fourn = 'kkiapay' then
      perform public.demarque_le_registre_d_un_credit(v_a.ref_normalisee, v_vers);
    end if;
  end if;

  -- La réservation restée en route passe au nouveau versement.
  if v_reprise is not null then
    execute format('delete from public.%I where ref_normalisee = $1 and versement_id = $2', v_table) using v_ref, v_reprise;
  end if;

  -- Sa maison : celle du porteur s'il est en base, sinon celle que le poste donne.
  if v_porteur = 'piece' then
    select i.branch_id into v_branche from public.invoices i where i.id = v_pid;
  elsif v_porteur = 'contrat' then
    select s.branch_id into v_branche from public.subscribers s where s.id = v_pid;
  elsif v_porteur = 'carte' then
    select c.branch_id into v_branche from public.cartes_cadeaux c where c.id = v_pid;
  end if;
  v_branche := coalesce(nullif(v_branche, ''), nullif(btrim(coalesce(p_branch_id, '')), ''));

  execute format(
    'insert into public.%I (ref_normalisee, versement_id, piece_id, branch_id, lue, cree_par, declare_par, porteur, porteur_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict do nothing', v_table)
    using v_ref, v_vers, case when v_porteur = 'piece' then v_pid end, v_branche, v_lue,
          case when v_serveur then null else auth.uid() end,
          case when v_serveur then v_par else null end,
          -- Une pièce se dit par `piece_id`, comme sous 0281 : sa ligne est la même.
          v_porteur, case when v_porteur = 'piece' then null else v_pid end;
  get diagnostics n = row_count;
  if n = 0 then
    -- Un autre poste l'a prise dans la même seconde : sa réservation tient.
    execute format('select * from public.%I where ref_normalisee = $1', v_table) into v_t using v_ref;
    get diagnostics n = row_count;
    if n > 0 and v_t.versement_id = v_vers then
      if v_fourn = 'kkiapay' and coalesce(v_t.porteur, 'piece') <> 'piece' then
        perform public.marque_le_registre_d_un_credit(v_ref, v_t.porteur, v_t.porteur_id, v_vers);
      end if;
      return jsonb_build_object('ok', true, 'deja', true, 'ref', v_ref);
    end if;
    if n > 0 then
      return jsonb_build_object('ok', false, 'raison', 'prise', 'versementId', v_t.versement_id)
        || public.qui_tient_la_reference(v_t.porteur, v_t.porteur_id, v_t.piece_id);
    end if;
    return jsonb_build_object('ok', false, 'raison', 'prise');
  end if;
  -- LA MARQUE AU REGISTRE (G1), dans la même transaction que la réservation.
  if v_fourn = 'kkiapay' and v_porteur <> 'piece' then
    perform public.marque_le_registre_d_un_credit(v_ref, v_porteur, v_pid, v_vers);
  end if;
  return jsonb_build_object('ok', true, 'deja', false, 'ref', v_ref)
    || case when v_reprise is not null then jsonb_build_object('reprisDe', v_reprise) else '{}'::jsonb end;
end $$;

revoke all on function public.reserve_la_reference_d_un_credit(text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_la_reference_d_un_credit(text, text, text, text, text, text, text, text) to authenticated, service_role;


-- ── 6. LIBÉRER ───────────────────────────────────────────────────────────
-- La règle de 0281 (section 5) : seulement la réservation de qui l'a faite
-- (ou de la direction), et jamais celle d'un versement ÉCRIT, selon son
-- porteur ; un contrat se juge après son écriture en vol (M1). Une carte ou
-- un dépôt d'une autre, la direction ne les libère qu'après 6 heures (Q2) :
-- ils s'écrivent au poste, peut-être sur un poste pas encore relié. La
-- marque au registre (G1) tombe avec la réservation.
create or replace function public.libere_la_reference_d_un_credit(p_fournisseur text, p_versement_id text, p_par text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_fourn   text := lower(btrim(coalesce(p_fournisseur, '')));
  v_vers    text := btrim(coalesce(p_versement_id, ''));
  v_serveur boolean := public.porte_du_serveur() and auth.uid() is null;
  v_par     text := nullif(left(btrim(coalesce(p_par, '')), 120), '');
  v_table   text := case lower(btrim(coalesce(p_fournisseur, ''))) when 'mtn' then 'references_mtn' when 'kkiapay' then 'references_kkiapay' end;
  v_t       record;
  v_auteur  boolean;
  n         integer;
begin
  if not v_serveur and not public.is_staff() then
    return jsonb_build_object('ok', false, 'raison', 'equipe');
  end if;
  if v_serveur and v_par is null then
    return jsonb_build_object('ok', false, 'raison', 'sans_qui');
  end if;
  if v_table is null then
    return jsonb_build_object('ok', false, 'raison', 'fournisseur');
  end if;
  if v_vers = '' then
    return jsonb_build_object('ok', false, 'raison', 'sans_versement');
  end if;
  perform pg_advisory_xact_lock(hashtext('reference-' || v_fourn || ':' || v_vers));
  execute format('select * from public.%I where versement_id = $1 for update', v_table) into v_t using v_vers;
  get diagnostics n = row_count;
  if n = 0 then
    return jsonb_build_object('ok', true, 'deja', true, 'ref', '');
  end if;
  v_auteur := coalesce((v_serveur and v_t.cree_par is null and v_t.declare_par is not distinct from v_par)
                       or (not v_serveur and v_t.cree_par is not distinct from auth.uid()), false);
  if not v_auteur and (v_serveur or not public.est_direction()) then
    return jsonb_build_object('ok', false, 'raison', 'pas_a_vous', 'versementId', v_vers)
      || public.qui_tient_la_reference(v_t.porteur, v_t.porteur_id, v_t.piece_id);
  end if;
  perform public.attends_le_porteur(v_t.porteur, v_t.porteur_id);
  if public.reference_ecrite_selon_le_porteur(v_t.porteur, v_t.porteur_id, v_t.piece_id, v_vers) then
    return jsonb_build_object('ok', false, 'raison', 'versement_ecrit', 'versementId', v_vers)
      || public.qui_tient_la_reference(v_t.porteur, v_t.porteur_id, v_t.piece_id);
  end if;
  if not v_auteur and coalesce(v_t.porteur, 'piece') in ('carte', 'depot') and v_t.cree_le > now() - interval '6 hours' then
    return jsonb_build_object('ok', false, 'raison', 'trop_tot', 'versementId', v_vers,
                              'liberableDes', to_char((v_t.cree_le + interval '6 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
      || public.qui_tient_la_reference(v_t.porteur, v_t.porteur_id, v_t.piece_id);
  end if;
  execute format('delete from public.%I where ref_normalisee = $1', v_table) using v_t.ref_normalisee;
  if v_fourn = 'kkiapay' then
    perform public.demarque_le_registre_d_un_credit(v_t.ref_normalisee, v_vers);
  end if;
  return jsonb_build_object('ok', true, 'deja', false, 'ref', v_t.ref_normalisee);
end $$;

revoke all on function public.libere_la_reference_d_un_credit(text, text, text) from public, anon, authenticated;
grant execute on function public.libere_la_reference_d_un_credit(text, text, text) to authenticated, service_role;


-- ── 7. LES ENVELOPPES DE 0281 ────────────────────────────────────────────
-- Leurs signatures, leurs valeurs par défaut et leurs droits ne bougent pas
-- (`create or replace` les garde) : whatsapp-automate et le Trône d'avant
-- les appellent comme avant ; une pièce, toujours.
create or replace function public.reserve_la_reference_mtn(
  p_ref text, p_versement_id text, p_piece_id text, p_lue text default 'tapee', p_branch_id text default null,
  p_par text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
begin
  return public.reserve_la_reference_d_un_credit('mtn', p_ref, 'piece', p_piece_id, p_versement_id, p_lue, p_branch_id, p_par);
end $$;

create or replace function public.libere_la_reference_mtn(p_versement_id text, p_par text default null) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
begin
  return public.libere_la_reference_d_un_credit('mtn', p_versement_id, p_par);
end $$;

-- Les réservations en suspens : la forme de 0281 ; « écrite » selon le porteur.
create or replace function public.references_mtn_en_suspens(p_minutes integer default 15)
returns table (ref_normalisee text, versement_id text, piece_id text, branch_id text, lue text, cree_le timestamptz, cree_par uuid, a_vous boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.ref_normalisee, r.versement_id, r.piece_id, r.branch_id, r.lue, r.cree_le, r.cree_par,
         coalesce(r.cree_par = auth.uid(), false)
    from public.references_mtn r
   where public.is_staff()
     and r.cree_le <= now() - make_interval(mins => greatest(coalesce(p_minutes, 15), 0))
     and not public.reference_ecrite_selon_le_porteur(r.porteur, r.porteur_id, r.piece_id, r.versement_id)
   order by r.cree_le, r.ref_normalisee;
$$;

-- ── 8. LES RÉSERVATIONS D'UN CRÉDIT EN SUSPENS (M2) ──────────────────────
-- Pour la direction seule (la carte « À ranger ce soir ») : celles d'un
-- crédit (échéance, carte cadeau, avoir), MTN et KkiaPay, réservées depuis
-- plus de `p_minutes` et pas écrites selon leur porteur. Qui l'a faite : son
-- nom de l'équipe, ou le déclarant du serveur. `liberable_des` : tout de
-- suite pour un contrat (la libération attend son verrou, M1), 6 heures
-- après pour une carte ou un dépôt (Q2). Rien pour une autre personne.
create or replace function public.references_d_un_credit_en_suspens(p_fournisseur text default null, p_minutes integer default 15)
returns table (fournisseur text, ref_normalisee text, versement_id text, porteur text, porteur_id text, branch_id text,
               lue text, cree_le timestamptz, qui text, liberable_des timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.fournisseur, x.ref_normalisee, x.versement_id, x.porteur, x.porteur_id, x.branch_id, x.lue, x.cree_le,
         coalesce(nullif(btrim(s.name), ''), x.declare_par, '') as qui,
         case when x.porteur in ('carte', 'depot') then x.cree_le + interval '6 hours' else x.cree_le end as liberable_des
    from (
      select 'mtn'::text as fournisseur, r.ref_normalisee, r.versement_id, r.porteur, r.porteur_id, r.branch_id, r.lue, r.cree_le, r.cree_par, r.declare_par
        from public.references_mtn r where r.porteur <> 'piece'
      union all
      select 'kkiapay'::text, k.ref_normalisee, k.versement_id, k.porteur, k.porteur_id, k.branch_id, k.lue, k.cree_le, k.cree_par, k.declare_par
        from public.references_kkiapay k where k.porteur <> 'piece'
    ) x
    left join public.staff s on s.user_id = x.cree_par
   where public.est_direction()
     and (p_fournisseur is null or x.fournisseur = lower(btrim(p_fournisseur)))
     and x.cree_le <= now() - make_interval(mins => greatest(coalesce(p_minutes, 15), 0))
     and not public.reference_ecrite_selon_le_porteur(x.porteur, x.porteur_id, null, x.versement_id)
   order by x.cree_le, x.ref_normalisee;
$$;
revoke all on function public.references_d_un_credit_en_suspens(text, integer) from public, anon, authenticated;
grant execute on function public.references_d_un_credit_en_suspens(text, integer) to authenticated;

-- Les aides de la forme restent lisibles de tous (immuables, sans données).
grant execute on function public.normalise_reference_kkiapay(text) to authenticated;
grant execute on function public.reference_kkiapay_plausible(text) to authenticated;
-- ⟨/la migration⟩


-- ── LES CAS ──────────────────────────────────────────────────────────────
create function pg_temp.essai_comme(p_role text, p_sub uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims',
    (jsonb_build_object('role', p_role) || case when p_sub is null then '{}'::jsonb else jsonb_build_object('sub', p_sub) end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_sub::text, ''), true);
end $f$;

do $essai$
declare
  u1      uuid;
  u2      uuid;
  ud      uuid;
  b       text;
  r       jsonb;
  v       jsonb;
  x       record;
  n       integer;
  manque  text[] := array[]::text[];
  saute   text[] := array[]::text[];
begin
  select user_id into u1 from public.staff where user_id is not null order by user_id limit 1;
  if u1 is null then
    raise exception 'ESSAI 0299 : NE TIENT PAS, aucune fiche de l''équipe n''a de compte (tout est annulé)';
  end if;
  -- Une seconde fiche qui n'est pas de la direction, pour le refus de libérer.
  select user_id into u2 from public.staff
   where user_id is not null and user_id <> u1 and coalesce(role, '') not in ('souverain', 'gerant')
   order by user_id limit 1;
  -- Une fiche de la direction, autre que la seconde : la liste en suspens, les 6 heures (M2, Q2).
  select user_id into ud from public.staff
   where user_id is not null and user_id is distinct from u2 and coalesce(role, '') in ('souverain', 'gerant')
   order by user_id limit 1;
  b := coalesce((select id from public.branches order by id limit 1), 'essai-0299-maison');

  -- Les porteurs fictifs, posés par le serveur.
  perform pg_temp.essai_comme('service_role', null);
  insert into public.invoices (id, branch_id, data) values
    ('essai-0299-i1', b, jsonb_build_object('id', 'essai-0299-i1', 'branchId', b, 'kind', 'facture', 'status', 'envoyée',
      'number', 'ESSAI-0299-1', 'date', '2000-01-01', 'lines', '[]'::jsonb, 'payments', '[]'::jsonb)),
    ('essai-0299-i2', b, jsonb_build_object('id', 'essai-0299-i2', 'branchId', b, 'kind', 'facture', 'status', 'envoyée',
      'number', 'ESSAI-0299-2', 'date', '2000-01-01', 'lines', '[]'::jsonb,
      'payments', jsonb_build_array(jsonb_build_object('id', 'essai-0299-v9', 'amountXof', 1000, 'method', 'KkiaPay',
        'trace', jsonb_build_object('kkiapay', jsonb_build_object('ref', 'essai0299kk3', 'verifiee', true))))));
  insert into public.subscribers (id, branch_id, data) values
    ('essai-0299-s1', b, jsonb_build_object('id', 'essai-0299-s1', 'branchId', b, 'payments', '[]'::jsonb));
  insert into public.cartes_cadeaux (id, branch_id, data) values
    ('essai-0299-c1', b, jsonb_build_object('id', 'essai-0299-c1', 'branchId', b, 'statut', 'a-regler', 'montantXof', 1000));
  insert into public.payments (id, branch_id, data) values
    ('ESSAI0299KK1', b, jsonb_build_object('id', 'ESSAI0299KK1', 'provider', 'kkiapay', 'status', 'success', 'amountXof', 1000,
      'partnerId', 'essai-0299-rdv', 'at', '2000-01-01T10:00:00.000Z')),
    ('essai0299kk2', b, jsonb_build_object('id', 'essai0299kk2', 'provider', 'kkiapay', 'status', 'success', 'amountXof', 1000,
      'partnerId', '', 'at', '2000-01-01T10:00:00.000Z')),
    ('rcp_essai0299kk5', b, jsonb_build_object('id', 'rcp_essai0299kk5', 'provider', 'kkiapay', 'status', 'success', 'amountXof', 1000,
      'partnerId', '', 'origine', 'tpe', 'at', '2000-01-01T10:00:00.000Z')),
    ('ESSAI0299KK6', b, jsonb_build_object('id', 'ESSAI0299KK6', 'provider', 'kkiapay', 'status', 'success', 'amountXof', 1000,
      'partnerId', 'tpa-essai-0299', 'at', '2000-01-01T10:00:00.000Z'));
  insert into public.subscribers (id, branch_id, data) values
    ('essai-0299-s2', b, jsonb_build_object('id', 'essai-0299-s2', 'branchId', b, 'invoiceId', 'essai-0299-i1', 'payments', '[]'::jsonb));
  insert into public.collectes_mtn (reference, genre, origine, rdv_id, piece_id, branch_id, msisdn, montant_xof, reste_xof, demande_par, etat, transaction_mtn)
  values (gen_random_uuid(), 'reglement', 'comptoir', 'essai-0299-r2', 'essai-0299-i3', b, '2290100000000', 1000, 1000, 'essai', 'recu', 'essai-0299-77');

  -- L'équipe, comme le Trône.
  perform pg_temp.essai_comme('authenticated', u1);

  -- 1. Une échéance (le contrat) réserve sa référence MTN ; rejouée : « déjà ».
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI 0299-M1', 'contrat', 'essai-0299-s1', 'essai-0299-v1');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299M1", "deja": false}'::jsonb then
    manque := manque || ('1 : l''échéance ne réserve pas (' || r::text || ')');
  end if;
  select * into x from public.references_mtn where ref_normalisee = 'ESSAI0299M1';
  if not found or x.porteur <> 'contrat' or x.porteur_id is distinct from 'essai-0299-s1' or x.piece_id is not null
     or x.branch_id is distinct from b or x.cree_par is distinct from u1 then
    manque := manque || '1 : la réservation de l''échéance ne dit pas son porteur'::text;
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'essai0299m1', 'contrat', 'essai-0299-s1', 'essai-0299-v1');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299M1", "deja": true}'::jsonb then
    manque := manque || ('1 : rejouée, elle n''est pas « déjà » (' || r::text || ')');
  end if;

  -- 2. La même pour une pièce (l'enveloppe de 0281), puis une carte : prise, en cours, par le contrat.
  r := public.reserve_la_reference_mtn('ESSAI0299M1', 'essai-0299-v2', 'essai-0299-i1');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'versementId', 'essai-0299-v1', 'enCours', true,
                                           'porteur', 'contrat', 'porteurId', 'essai-0299-s1') then
    manque := manque || ('2 : une pièce prend la référence d''une échéance (' || r::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299M1', 'carte', 'essai-0299-c1', 'cre-essai-0299-c1');
  if coalesce(r ->> 'raison', '') <> 'prise' or coalesce((r ->> 'enCours')::boolean, false) is not true then
    manque := manque || ('2 : une carte prend la référence d''une échéance (' || r::text || ')');
  end if;

  -- 3. Le versement écrit sur le contrat (comme `verse_sur_l_abonnement`) : prise, plus « en cours » ; elle ne se libère plus.
  perform pg_temp.essai_comme('service_role', null);
  update public.subscribers set data = data || jsonb_build_object('payments', jsonb_build_array(
    jsonb_build_object('id', 'essai-0299-v1', 'amountXof', 1000, 'date', '2000-01-01', 'method', 'MTN MoMo')))
   where id = 'essai-0299-s1';
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.reserve_la_reference_mtn('ESSAI0299M1', 'essai-0299-v2', 'essai-0299-i1');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'versementId', 'essai-0299-v1',
                                           'porteur', 'contrat', 'porteurId', 'essai-0299-s1') then
    manque := manque || ('3 : écrite sur le contrat, elle se dit encore en cours (' || r::text || ')');
  end if;
  r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v1');
  if coalesce(r ->> 'raison', '') <> 'versement_ecrit' then
    manque := manque || ('3 : la référence d''une échéance écrite se libère (' || r::text || ')');
  end if;

  -- 4. Une carte cadeau en KkiaPay (le TPE, sans cible ; le n° de reçu « rcp_ ») : réservée sous sa forme nue.
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'rcp_essai0299kk2', 'carte', 'essai-0299-c1', 'cre-essai-0299-c1', 'recu');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299KK2", "deja": false}'::jsonb then
    manque := manque || ('4 : la carte ne réserve pas le paiement du TPE (' || r::text || ')');
  end if;
  select * into x from public.references_kkiapay where ref_normalisee = 'ESSAI0299KK2';
  if not found or x.porteur <> 'carte' or x.lue <> 'recu' or x.branch_id is distinct from b then
    manque := manque || '4 : la réservation KkiaPay ne dit pas son porteur'::text;
  end if;
  -- G1 : la ligne du registre porte la marque du crédit (le vocabulaire de 0300).
  select p.data into r from public.payments p where p.id = 'essai0299kk2';
  if coalesce(r ->> 'rangee', '') <> 'true' or coalesce(r ->> 'cibleVisee', '') <> 'credit:carte:essai-0299-c1'
     or coalesce(r #>> '{rangeDe,credit,versementId}', '') <> 'cre-essai-0299-c1' or coalesce(r ->> 'partnerId', 'x') <> '' then
    manque := manque || ('4 : le reçu pris par la carte n''est pas marqué au registre (' || coalesce(r::text, 'absent') || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299KK2', 'depot', 'client:essai-0299', 'essai-0299-v4');
  if r is distinct from jsonb_build_object('ok', false, 'raison', 'prise', 'versementId', 'cre-essai-0299-c1', 'enCours', true,
                                           'porteur', 'carte', 'porteurId', 'essai-0299-c1') then
    manque := manque || ('4 : un dépôt prend le paiement d''une carte (' || r::text || ')');
  end if;
  -- La carte se dit réglée, avec ce crédit : écrite.
  perform pg_temp.essai_comme('service_role', null);
  update public.cartes_cadeaux set data = data || '{"statut": "reglee", "creditId": "cre-essai-0299-c1"}'::jsonb where id = 'essai-0299-c1';
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.libere_la_reference_d_un_credit('kkiapay', 'cre-essai-0299-c1');
  if coalesce(r ->> 'raison', '') <> 'versement_ecrit' then
    manque := manque || ('4 : la référence d''une carte réglée se libère (' || r::text || ')');
  end if;

  -- 5. Un paiement KkiaPay en ligne, déjà au registre avec sa cible : refusé.
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'essai0299kk1', 'depot', 'client:essai-0299', 'essai-0299-v5');
  if r is distinct from '{"ok": false, "raison": "en_ligne", "cible": "essai-0299-rdv"}'::jsonb then
    manque := manque || ('5 : un paiement en ligne se range sur un crédit (' || r::text || ')');
  end if;

  -- 6. Une transaction KkiaPay déjà sur une pièce (sa trace) : prise, la pièce rendue.
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299KK3', 'contrat', 'essai-0299-s1', 'essai-0299-v6');
  if r is distinct from '{"ok": false, "raison": "prise", "pieceId": "essai-0299-i2", "versementId": "essai-0299-v9"}'::jsonb then
    manque := manque || ('6 : une transaction écrite sur une pièce se reprend (' || r::text || ')');
  end if;

  -- 7. La transaction d'un « Payer par MTN » : refusée.
  r := public.reserve_la_reference_d_un_credit('mtn', 'essai-0299-77', 'depot', 'client:essai-0299', 'essai-0299-v7');
  if coalesce(r ->> 'raison', '') <> 'collecte' then
    manque := manque || ('7 : la transaction d''un règlement par MTN se reprend (' || r::text || ')');
  end if;

  -- 8. Un dépôt dont l'écriture a échoué : sa réservation se libère (par elle) ; écrit, elle tient.
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299D1', 'depot', 'client:essai-0299', 'essai-0299-v8');
  if coalesce((r ->> 'ok')::boolean, false) is not true then
    manque := manque || ('8 : le dépôt ne réserve pas (' || r::text || ')');
  end if;
  if u2 is not null then
    perform pg_temp.essai_comme('authenticated', u2);
    r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v8');
    if coalesce(r ->> 'raison', '') <> 'pas_a_vous' then
      manque := manque || ('8 : une autre fiche libère la réservation (' || r::text || ')');
    end if;
    perform pg_temp.essai_comme('authenticated', u1);
  else
    saute := saute || 'la seconde fiche'::text;
  end if;
  r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v8');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299D1", "deja": false}'::jsonb then
    manque := manque || ('8 : l''orpheline ne se libère pas (' || r::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299D1', 'depot', 'client:essai-0299', 'essai-0299-v8');
  perform pg_temp.essai_comme('service_role', null);
  insert into public.credit_movements (id, branch_id, data) values
    ('essai-0299-v8', b, jsonb_build_object('id', 'essai-0299-v8', 'holderType', 'client', 'holderId', 'essai-0299', 'kind', 'depot', 'amountXof', 1000, 'date', '2000-01-01'));
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v8');
  if coalesce(r ->> 'raison', '') <> 'versement_ecrit' then
    manque := manque || ('8 : la référence d''un dépôt écrit se libère (' || r::text || ')');
  end if;

  -- 9. Les refus de forme.
  if coalesce(public.reserve_la_reference_d_un_credit('mtn', 'abc', 'depot', 'client:essai-0299', 'essai-0299-v9b') ->> 'raison', '') <> 'illisible'
     or coalesce(public.reserve_la_reference_d_un_credit('orange', 'ESSAI0299X1', 'depot', 'client:essai-0299', 'essai-0299-v9b') ->> 'raison', '') <> 'fournisseur'
     or coalesce(public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299X1', 'panier', 'client:essai-0299', 'essai-0299-v9b') ->> 'raison', '') <> 'porteur'
     or coalesce(public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299X1', 'depot', ' ', 'essai-0299-v9b') ->> 'raison', '') <> 'sans_porteur'
     or coalesce(public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299X1', 'depot', 'client:essai-0299', '') ->> 'raison', '') <> 'sans_versement'
     or coalesce(public.reserve_la_reference_d_un_credit('kkiapay', 'ab cd', 'depot', 'client:essai-0299', 'essai-0299-v9b') ->> 'raison', '') <> 'illisible' then
    manque := manque || '9 : une demande mal formée passe'::text;
  end if;

  -- 10. Réservée, jamais écrite, depuis 20 minutes : en suspens (sa pièce vide) ; un dépôt ne se reprend pas (m2) ; un contrat, par elle, sur le même porteur seulement.
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299S1', 'depot', 'client:essai-0299', 'essai-0299-v10');
  update public.references_mtn set cree_le = now() - interval '20 minutes' where versement_id = 'essai-0299-v10';
  select count(*) into n from public.references_mtn_en_suspens(15) s where s.versement_id = 'essai-0299-v10' and s.piece_id is null;
  if n <> 1 then
    manque := manque || '10 : l''orpheline d''un crédit n''est pas en suspens'::text;
  end if;
  select count(*) into n from public.references_mtn_en_suspens(0) s where s.versement_id = 'essai-0299-v1';
  if n <> 0 then
    manque := manque || '10 : une échéance écrite se dit en suspens'::text;
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299S1', 'depot', 'client:essai-0299-autre', 'essai-0299-v10c');
  if coalesce(r ->> 'raison', '') <> 'prise' or coalesce((r ->> 'enCours')::boolean, false) is not true then
    manque := manque || ('10 : un autre porteur reprend l''orpheline (' || r::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299S1', 'depot', 'client:essai-0299', 'essai-0299-v10b');
  if coalesce(r ->> 'raison', '') <> 'prise' or coalesce((r ->> 'enCours')::boolean, false) is not true then
    manque := manque || ('10 : un dépôt reprend son orpheline, peut-être écrite au poste (' || r::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299S2', 'contrat', 'essai-0299-s2', 'essai-0299-v10d');
  update public.references_mtn set cree_le = now() - interval '20 minutes' where versement_id = 'essai-0299-v10d';
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299S2', 'contrat', 'essai-0299-s2', 'essai-0299-v10e');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299S2", "deja": false, "reprisDe": "essai-0299-v10d"}'::jsonb then
    manque := manque || ('10 : elle ne reprend pas l''orpheline de son échéance (' || r::text || ')');
  end if;

  -- 11. L'enveloppe de 0281, pour une pièce : la ligne d'avant (porteur « piece », sans porteur_id).
  r := public.reserve_la_reference_mtn('ESSAI0299P1', 'essai-0299-v11', 'essai-0299-i1');
  select * into x from public.references_mtn where versement_id = 'essai-0299-v11';
  if r is distinct from '{"ok": true, "ref": "ESSAI0299P1", "deja": false}'::jsonb
     or x.porteur <> 'piece' or x.porteur_id is not null or x.piece_id is distinct from 'essai-0299-i1' then
    manque := manque || ('11 : l''enveloppe de 0281 ne pose plus la même ligne (' || r::text || ')');
  end if;

  -- 12. Le serveur : il dit qui a déclaré.
  perform pg_temp.essai_comme('service_role', null);
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299KK4', 'depot', 'client:essai-0299', 'essai-0299-v12');
  if coalesce(r ->> 'raison', '') <> 'sans_qui' then
    manque := manque || ('12 : le serveur réserve sans dire qui (' || r::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299KK4', 'depot', 'client:essai-0299', 'essai-0299-v12', null, null, 'essai');
  select * into x from public.references_kkiapay where versement_id = 'essai-0299-v12';
  if coalesce((r ->> 'ok')::boolean, false) is not true or x.declare_par is distinct from 'essai' or x.cree_par is not null then
    manque := manque || ('12 : la réservation du serveur ne dit pas son déclarant (' || r::text || ')');
  end if;

  -- 13. Les droits.
  if has_function_privilege('anon', 'public.reserve_la_reference_d_un_credit(text, text, text, text, text, text, text, text)', 'execute')
     or has_function_privilege('anon', 'public.libere_la_reference_d_un_credit(text, text, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.reserve_la_reference_d_un_credit(text, text, text, text, text, text, text, text)', 'execute')
     or not has_function_privilege('authenticated', 'public.libere_la_reference_d_un_credit(text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.reference_ecrite_selon_le_porteur(text, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.reference_kkiapay_sur_les_pieces(text, text)', 'execute')
     or has_table_privilege('authenticated', 'public.references_kkiapay', 'insert')
     or has_table_privilege('authenticated', 'public.references_kkiapay', 'delete')
     or has_table_privilege('anon', 'public.references_kkiapay', 'select')
     or not has_table_privilege('authenticated', 'public.references_kkiapay', 'select')
     or has_table_privilege('authenticated', 'public.references_mtn', 'insert')
     or not has_function_privilege('authenticated', 'public.reserve_la_reference_mtn(text, text, text, text, text, text)', 'execute')
     or has_function_privilege('anon', 'public.reserve_la_reference_mtn(text, text, text, text, text, text)', 'execute') then
    manque := manque || '13 : les droits ne sont pas ceux attendus'::text;
  end if;
  select count(*) into n from pg_proc where proname = 'reserve_la_reference_mtn' and pronamespace = 'public'::regnamespace;
  if n <> 1 then
    manque := manque || '13 : reserve_la_reference_mtn a une surcharge (PostgREST hésiterait)'::text;
  end if;

  -- 14. G1 : un reçu du TPE (sous « rcp_ ») pris par un avoir, un « autre montant » `tpa-` pris par une
  --     échéance : marqués ; rejouée, « déjà » ; un autre crédit : prise (jamais « en ligne ») ; libérés :
  --     la marque tombe, la ligne redevient celle d'avant.
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299KK5', 'depot', 'client:essai-0299', 'essai-0299-v14', 'recu');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299KK5", "deja": false}'::jsonb then
    manque := manque || ('14 : l''avoir ne prend pas le reçu du TPE (' || r::text || ')');
  end if;
  select p.data into v from public.payments p where p.id = 'rcp_essai0299kk5';
  if coalesce(v ->> 'cibleVisee', '') <> 'credit:depot:client:essai-0299' or coalesce(v ->> 'rangee', '') <> 'true'
     or coalesce(v #>> '{rangeDe,credit,porteurId}', '') <> 'client:essai-0299' or coalesce(v #>> '{rangeDe,credit,versementId}', '') <> 'essai-0299-v14' then
    manque := manque || ('14 : le reçu pris par l''avoir n''est pas marqué (' || coalesce(v::text, 'absent') || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'rcp_ESSAI0299KK5', 'depot', 'client:essai-0299', 'essai-0299-v14');
  if r is distinct from '{"ok": true, "ref": "ESSAI0299KK5", "deja": true}'::jsonb then
    manque := manque || ('14 : « Réessayer » ne rend pas « déjà » (' || r::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299KK5', 'contrat', 'essai-0299-s1', 'essai-0299-v14b');
  if coalesce(r ->> 'raison', '') <> 'prise' or coalesce(r ->> 'porteur', '') <> 'depot' then
    manque := manque || ('14 : un autre crédit ne lit pas la réservation du reçu marqué (' || r::text || ')');
  end if;
  r := public.libere_la_reference_d_un_credit('kkiapay', 'essai-0299-v14');
  select p.data into v from public.payments p where p.id = 'rcp_essai0299kk5';
  if coalesce((r ->> 'ok')::boolean, false) is not true or v ? 'rangee' or v ? 'cibleVisee' or v ? 'rangeDe' or coalesce(v ->> 'partnerId', 'x') <> '' then
    manque := manque || ('14 : libérée, la marque reste (' || r::text || ' ; ' || coalesce(v::text, 'absent') || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('kkiapay', 'essai0299kk6', 'contrat', 'essai-0299-s1', 'essai-0299-v14c');
  select p.data into v from public.payments p where p.id = 'ESSAI0299KK6';
  if coalesce((r ->> 'ok')::boolean, false) is not true or coalesce(v ->> 'cibleVisee', '') <> 'credit:contrat:essai-0299-s1'
     or coalesce(v ->> 'partnerId', '') <> 'tpa-essai-0299' then
    manque := manque || ('14 : l''« autre montant » pris par l''échéance n''est pas marqué (' || r::text || ' ; ' || coalesce(v::text, 'absent') || ')');
  end if;
  r := public.libere_la_reference_d_un_credit('kkiapay', 'essai-0299-v14c');
  select p.data into v from public.payments p where p.id = 'ESSAI0299KK6';
  if coalesce((r ->> 'ok')::boolean, false) is not true or v ? 'cibleVisee' or v ? 'rangeDe' or coalesce(v ->> 'partnerId', '') <> 'tpa-essai-0299' then
    manque := manque || ('14 : l''« autre montant » libéré garde la marque (' || r::text || ' ; ' || coalesce(v::text, 'absent') || ')');
  end if;

  -- 15. m1 : un mouvement écrit sur UN AUTRE compte (ou sous une autre carte) ne rend pas « écrite » la réservation.
  perform pg_temp.essai_comme('service_role', null);
  insert into public.credit_movements (id, branch_id, data) values
    ('essai-0299-v15', b, jsonb_build_object('id', 'essai-0299-v15', 'holderType', 'client', 'holderId', 'essai-0299-autre', 'kind', 'depot', 'amountXof', 1000, 'date', '2000-01-01')),
    ('cre-essai-0299-c9', b, jsonb_build_object('id', 'cre-essai-0299-c9', 'holderType', 'carte', 'holderId', 'essai-0299-c9', 'kind', 'depot', 'amountXof', 1000, 'date', '2000-01-01'));
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299F1', 'depot', 'client:essai-0299', 'essai-0299-v15');
  v := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v15');
  if coalesce((r ->> 'ok')::boolean, false) is not true or coalesce((v ->> 'ok')::boolean, false) is not true then
    manque := manque || ('15 : le dépôt d''un autre compte rend la réservation écrite (' || r::text || ' ; ' || v::text || ')');
  end if;
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299F2', 'carte', 'essai-0299-c8', 'cre-essai-0299-c9');
  v := public.libere_la_reference_d_un_credit('mtn', 'cre-essai-0299-c9');
  if coalesce((r ->> 'ok')::boolean, false) is not true or coalesce((v ->> 'ok')::boolean, false) is not true then
    manque := manque || ('15 : le crédit d''une autre carte rend la réservation écrite (' || r::text || ' ; ' || v::text || ')');
  end if;

  -- 16. m10 : le versement d'une échéance sur sa pièce de formule seule (le contrat repoussé sans lui) : écrite.
  r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299C2', 'contrat', 'essai-0299-s2', 'essai-0299-v16');
  perform pg_temp.essai_comme('service_role', null);
  update public.invoices set data = jsonb_set(data, '{payments}', coalesce(data -> 'payments', '[]'::jsonb)
    || jsonb_build_array(jsonb_build_object('id', 'essai-0299-v16', 'amountXof', 1000, 'method', 'MTN MoMo', 'date', '2000-01-01')))
   where id = 'essai-0299-i1';
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v16');
  if coalesce(r ->> 'raison', '') <> 'versement_ecrit' then
    manque := manque || ('16 : l''échéance écrite sur sa pièce de formule se libère (' || r::text || ')');
  end if;

  -- 17. M2 et Q2 : la liste en suspens à la direction seule (le porteur, l'heure d'où libérer) ; une carte ou un
  --     dépôt d'une autre se libère après 6 heures, un contrat tout de suite ; l'enveloppe de 0281 sur un crédit.
  if u2 is not null and ud is not null then
    perform pg_temp.essai_comme('authenticated', u2);
    r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299H1', 'depot', 'client:essai-0299', 'essai-0299-v17');
    r := public.reserve_la_reference_d_un_credit('kkiapay', 'ESSAI0299H2', 'contrat', 'essai-0299-s1', 'essai-0299-v17b');
    select count(*) into n from public.references_d_un_credit_en_suspens(null, 0);
    if n <> 0 then
      manque := manque || '17 : la liste en suspens s''ouvre hors de la direction'::text;
    end if;
    perform pg_temp.essai_comme('authenticated', ud);
    select count(*) into n from public.references_d_un_credit_en_suspens(null, 0) s
     where (s.versement_id = 'essai-0299-v17' and s.fournisseur = 'mtn' and s.porteur = 'depot' and s.liberable_des = s.cree_le + interval '6 hours')
        or (s.versement_id = 'essai-0299-v17b' and s.fournisseur = 'kkiapay' and s.porteur = 'contrat' and s.liberable_des = s.cree_le)
        or s.versement_id = 'essai-0299-v1';
    if n <> 2 then
      manque := manque || ('17 : la liste en suspens ne dit pas les deux réservations (' || n || ')');
    end if;
    r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v17');
    if coalesce(r ->> 'raison', '') <> 'trop_tot' then
      manque := manque || ('17 : la direction libère le dépôt d''une autre avant 6 heures (' || r::text || ')');
    end if;
    update public.references_mtn set cree_le = now() - interval '7 hours' where versement_id = 'essai-0299-v17';
    r := public.libere_la_reference_d_un_credit('mtn', 'essai-0299-v17');
    v := public.libere_la_reference_d_un_credit('kkiapay', 'essai-0299-v17b');
    if coalesce((r ->> 'ok')::boolean, false) is not true or coalesce((v ->> 'ok')::boolean, false) is not true then
      manque := manque || ('17 : la direction ne libère pas (' || r::text || ' ; ' || v::text || ')');
    end if;
    perform pg_temp.essai_comme('authenticated', u2);
    r := public.reserve_la_reference_d_un_credit('mtn', 'ESSAI0299H3', 'depot', 'client:essai-0299', 'essai-0299-v17c');
    r := public.libere_la_reference_mtn('essai-0299-v17c');
    if coalesce((r ->> 'ok')::boolean, false) is not true then
      manque := manque || ('17 : l''enveloppe de 0281 ne libère pas la réservation d''un crédit (' || r::text || ')');
    end if;
  else
    saute := saute || 'une fiche de la direction et une autre'::text;
  end if;
  perform pg_temp.essai_comme('authenticated', u1);
  r := public.libere_la_reference_mtn('essai-0299-v1');
  if coalesce(r ->> 'raison', '') <> 'versement_ecrit' then
    manque := manque || ('17 : l''enveloppe de 0281 libère la référence d''une échéance écrite (' || r::text || ')');
  end if;

  -- 18. Les droits de ce qui est neuf.
  if has_function_privilege('anon', 'public.references_d_un_credit_en_suspens(text, integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.references_d_un_credit_en_suspens(text, integer)', 'execute')
     or has_function_privilege('authenticated', 'public.marque_le_registre_d_un_credit(text, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.demarque_le_registre_d_un_credit(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.attends_le_porteur(text, text)', 'execute') then
    manque := manque || '18 : les droits de la liste ou de la marque ne sont pas ceux attendus'::text;
  end if;

  -- 19. M1 : un contrat se juge après son écriture en vol. Les cas 2 et 3 ont
  --     jugé une échéance : la ligne de son contrat a été prise `for share`
  --     (le verrou que `verse_sur_l_abonnement` fait attendre), et le reste
  --     jusqu'à la fin de cet essai.
  if not exists (select 1 from pg_locks l
                  where l.pid = pg_backend_pid() and l.relation = 'public.subscribers'::regclass and l.mode = 'RowShareLock') then
    manque := manque || '19 : un contrat se juge sans attendre son écriture en vol (aucun verrou sur sa ligne)'::text;
  end if;

  if array_length(manque, 1) is null then
    raise exception 'ESSAI 0299 : TIENT (tout est annulé%)',
      case when array_length(saute, 1) is null then '' else ' ; sauté faute de : ' || array_to_string(saute, ', ') end;
  end if;
  raise exception 'ESSAI 0299 : NE TIENT PAS : % (tout est annulé)', array_to_string(manque, ' ; ');
end $essai$;
