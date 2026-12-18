-- ═══════════════════════════════════════════════════════════════════════════
-- LA RÉFÉRENCE D'UN CRÉDIT (17 décembre 2026)
--
-- Les Portes du paiement, vague C. Depuis V5 (14 décembre 2026), la vente de
-- la Caisse encaisse trois genres SANS pièce à elle : une échéance de
-- formule (la RPC `verse_sur_l_abonnement`, 0148, écrit le contrat et sa
-- pièce), une carte cadeau (`encaisseLaCarte` : la carte réglée et son
-- crédit `cre-<carte>`), un avoir à verser (un dépôt du registre des
-- avoirs). « Elle l'a déjà envoyé » (MTN noté), « KkiaPay, déjà reçu » et le
-- TPE KkiaPay y étaient MASQUÉS : une référence ne se gardait que sur le
-- versement d'une pièce (`reserve_la_reference_mtn` exige une pièce,
-- `refsDejaPrises` ne lit que les pièces du poste), et un même transfert
-- aurait pu régler une carte, puis un rituel.
--
-- CE FICHIER garde la référence d'un crédit au serveur, une seule fois,
-- selon son PORTEUR :
--
--   `references_mtn` gagne `porteur` ('piece' par défaut, 'contrat', 'carte',
--     'depot') et `porteur_id` ; `piece_id` devient facultatif, lié au
--     porteur (une pièce, et elle seule, a sa pièce). La clé reste la
--     référence normalisée : un même envoi MTN ne se garde qu'une fois, sur
--     une pièce OU sur un crédit.
--
--   `references_kkiapay`, sa jumelle, pour une transaction KkiaPay (la forme
--     normalisée : sans espaces, sans « rcp_ » du n° de reçu, en
--     majuscules ; les mêmes colonnes). Lue par l'équipe, écrite par les
--     fonctions seules.
--
--   `reserve_la_reference_d_un_credit(p_fournisseur, p_ref, p_porteur,
--     p_porteur_id, p_versement_id [, p_lue, p_branch_id, p_par])` : la règle
--     de 0281, pour les deux fournisseurs et les quatre porteurs. Elle refuse
--     une référence illisible ; pour MTN, la transaction d'un règlement
--     « Payer par MTN » déjà posé (`collecte`) ; pour KkiaPay, un paiement
--     EN LIGNE déjà au registre `payments` (`en_ligne` : il vise un rendez-
--     vous, une formule, une carte, ou il est à rapprocher ; un paiement du
--     TPE sans cible, ou l'« autre montant » d'un TPE de poche `tpa-…`, reste
--     prenable : c'est lui qu'on range) ; une référence déjà réservée par un
--     autre versement, ou déjà écrite sur une pièce (pour KkiaPay : la trace
--     d'un versement, un versement `kkia-<transaction>`, un règlement en
--     ligne de la pièce). « Déjà prise » nomme qui la tient : la pièce, ou le
--     porteur (`porteur`, `porteurId`). Réservée mais jamais écrite, elle se
--     dit `enCours` ; celle qui l'a réservée la reprend sur le MÊME porteur
--     passé 15 minutes (`reprisDe`), comme 0281 sur la même pièce, pour une
--     pièce ou un contrat SEULEMENT (m2) : une carte ou un dépôt s'écrivent
--     au poste, et peuvent l'être sans que la base le sache encore.
--
--   LA MARQUE AU REGISTRE (G1, contre-relecture du 18 décembre 2026) : un
--     reçu KkiaPay pris par un crédit (le TPE en voie 1 ou 2, ou l'« autre
--     montant » `tpa-…` d'un TPE de poche) est MARQUÉ sur sa ligne de
--     `payments`, dans la même transaction que la réservation, dans le
--     vocabulaire de la vague D (0300) : `rangee: true`, `rangeDe.credit`
--     (`porteur`, `porteurId`, `versementId`, `le`) et `cibleVisee`
--     (`credit:<porteur>:<id>`). `recuDuRegistre` (le TPE en voie 1),
--     `kkiapay-tpe` (« déjà en ligne », voie 2) et `a-ranger` (« sur aucune
--     pièce ») l'écartent sans changer leur code ; `receipts.ts` la laisse au
--     registre des transactions, comme une carte `cc-…`. La libération retire
--     la marque avec la réservation. Une ligne déjà marquée par un crédit
--     n'est pas « en ligne » : c'est la réservation qui en décide (un
--     « Réessayer » rend `deja`, un autre crédit « prise »). La ligne absente
--     du registre au moment de réserver (le TPE vérifié l'y inscrit d'abord,
--     le reçu choisi en vient) est marquée au rejeu du même versement.
--
--   « ÉCRITE » SE JUGE SELON LE PORTEUR (`reference_ecrite_selon_le_porteur`) :
--     une pièce : le versement est sur la pièce (`versement_mtn_ecrit`) ;
--     un contrat : le versement est dans `subscribers.data.payments`
--       (`verse_sur_l_abonnement`, 0148, l'y pose avec la pièce, d'un bloc),
--       ou sur sa pièce de formule (celle qu'il nomme, ou qui le nomme par
--       `subId`), que la garde 0295 protège (m10) ;
--     une carte : son crédit (`cre-<carte>`) est au registre des avoirs SOUS
--       ELLE (ou la carte le nomme `creditId`, rattachée), ou la carte se dit
--       réglée avec ce crédit (m1) ;
--     un dépôt : sa ligne est au registre des avoirs SUR CE COMPTE
--       (`holderType:holderId`, m1).
--     C'est ce jugement qui garde la LIBÉRATION : la réservation d'un crédit
--     dont l'écriture a échoué se libère (par qui l'a faite, ou la direction),
--     celle d'un crédit écrit, jamais. POUR UN CONTRAT, le jugement attend
--     l'écriture en vol (M1) : `subscribers … for share` avant de juger, que
--     `verse_sur_l_abonnement` tient `for update` jusqu'à son commit. POUR
--     UNE CARTE OU UN DÉPÔT, écrits au poste, la direction ne libère la
--     réservation d'une autre qu'après 6 heures (`trop_tot`, Q2) : elle est
--     peut-être écrite sur un poste pas encore relié.
--
--   `libere_la_reference_d_un_credit(p_fournisseur, p_versement_id [, p_par])`.
--
--   `references_d_un_credit_en_suspens([p_fournisseur, p_minutes])` (M2) :
--     les réservations d'un crédit pas écrites, MTN et KkiaPay, pour la
--     direction seule (la carte « À ranger ce soir ») : le porteur, la
--     maison, l'heure, qui l'a faite (son nom de l'équipe, ou le déclarant du
--     serveur), et l'heure d'où « Libérer » est permis (`liberable_des`).
--
--   0281 RESTE ENTIÈRE POUR SES APPELANTS : `reserve_la_reference_mtn` garde
--     ses six paramètres (whatsapp-automate l'appelle par leurs noms ; une
--     surcharge rendrait l'appel PostgREST ambigu) et devient une enveloppe
--     (fournisseur 'mtn', porteur 'piece') ; ses réponses pour une pièce sont
--     celles de 0281, au signe près (le banc rejoue ses cas sur les deux
--     bases et les compare). `libere_la_reference_mtn` de même ;
--     `references_mtn_en_suspens` garde sa forme, et juge « écrite » selon le
--     porteur (la `piece_id` d'un crédit y est vide).
--
-- CE QUE LE FICHIER SUPPOSE EN BASE (relu le 17 décembre 2026 dans le
-- catalogue, relu le 18 décembre après la vague D) : 0281 telle que dans le
-- dépôt (empreintes ci-dessous), la table `references_mtn` vide, 0148 pour
-- `verse_sur_l_abonnement`, 0266 pour `porte_du_serveur`, `payments` (id,
-- branch_id, data, updated_at ; ses déclencheurs `a_rien_a_ecrire`,
-- `trace_le_geste`, `z_l_heure_ne_bouge_pas` laissent écrire une fonction),
-- `staff.name`, `est_direction()`. 0300 (la vague D, passée) n'est pas
-- exigée : la marque en reprend le vocabulaire. La garde (section 0) refuse
-- tout si les trois fonctions remplacées ne sont ni celles de 0281 ni celles
-- de ce fichier (le rejeu).
--
-- RIEN NE BOUGE DANS LES DONNÉES AU PASSAGE : deux colonnes neuves (la ligne
-- d'avant est une pièce), une table neuve vide, aucune ligne d'une autre
-- table touchée, aucun déclencheur. Ensuite, seules les fonctions écrivent :
-- leurs réservations, et la marque d'un crédit sur la ligne `payments` qu'il
-- prend (posée, puis retirée à la libération). Rejouable. L'essai sur la
-- vraie base, annulé : supabase/essai_0299_a_blanc.sql. Le banc :
-- scripts/verifie-la-reference-d-un-credit.mjs (PGlite, 0300 jouée avec).
--
-- LE RETOUR ARRIÈRE : rejouer, de 0281, les trois fonctions remplacées
-- (sections 4, 5 et 6 de 0281, `create or replace`) ; le Trône d'avant ne
-- connaît ni la table jumelle ni les colonnes neuves, il les ignore. Les
-- réservations d'un crédit restent alors lisibles. ATTENTION (m6) : sous les
-- fonctions de 0281, `libere_la_reference_mtn` juge « écrite » par la pièce
-- seule, vide pour un crédit : qui a fait la réservation (ou la direction)
-- peut alors libérer celle d'un crédit MÊME ÉCRIT. Un Trône d'avant ne le
-- fait pas ; à la main, ne PAS y toucher. Les marques posées sur `payments`
-- restent (le reçu reste écarté des portes, ce qui est juste : un crédit le
-- porte). Ne PAS supprimer les colonnes : une réservation d'un crédit
-- perdrait son porteur.
--
-- L'ORDRE : ce fichier, puis le Trône qui l'appelle. Avant lui, le Trône dit
-- « le serveur ne garde pas encore la référence d'un crédit » et n'encaisse
-- un crédit ni en MTN noté ni en KkiaPay.
--
-- LA MISE EN LIGNE : avec `--destructif`. Les seuls `delete from` sont dans
-- les corps des fonctions (une réservation qui se libère, comme 0281), sur
-- `references_mtn` (vide en base le 18 décembre 2026) et `references_kkiapay`
-- (absente avant) : rien à garder. Puis recharger TOUS les postes (m5) : un
-- Trône d'avant, encore en cache, écarte déjà le reçu marqué de la voie 1
-- (`cibleVisee`), mais compte encore un « autre montant » `tpa-…` pris par
-- un crédit dans les acomptes de la journée, et ne lit pas les références
-- KkiaPay réservées.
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
