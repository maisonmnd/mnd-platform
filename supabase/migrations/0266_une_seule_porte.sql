-- ═══════════════════════════════════════════════════════════════════════════
-- 0266 — UNE SEULE PORTE POUR POSER L'ARGENT SUR UNE PIÈCE (1er décembre 2026)
--
-- L'audit du Trône (A6, « important »), validé par Yéman. Sept chemins
-- écrivaient un versement sur une facture. Le plus servi — le lien
-- « Régler », Le Sceau, le TPE de poche, la fenêtre KkiaPay du Trône, tous
-- par la fonction Edge `regler-la-seance` — relisait la pièce, calculait la
-- pièce réglée, puis la RÉÉCRIVAIT ENTIÈRE, sans condition : un versement
-- posé au comptoir entre les deux disparaissait. Et ce qui dépassait le
-- reste devenait le pourboire de l'équipe, sans que personne le dise.
--
-- LE MODÈLE EXISTE : `verse_sur_l_abonnement` (0138), le seul chemin de
-- l'argent d'un contrat. Même forme ici, pour une pièce :
--
--   `verse_sur_la_piece(p_piece_id, p_versement)` :
--     · tient la pièce sous verrou (`for update`, `lock_timeout` 5 s) ;
--     · refuse un versement déjà posé : sa clé est l'identifiant du
--       versement (`kkia-<transaction>`, `kkia-<transaction>-<pièce>` pour
--       le foyer), sur la pièce ET sur son rendez-vous (réglé d'avance),
--       AVANT de juger la pièce (une pièce payée puis annulée ne range pas
--       une seconde fois un versement qu'elle porte : relecture A6) ;
--     · un versement déjà posé SANS le merci qu'elle avait choisi (un autre
--       poste l'a posé d'abord) reçoit ce merci quand son règlement arrive :
--       la différence passe de l'entrée « à rapprocher » de sa clé au merci
--       de la pièce, une fois, la trace le dit (seconde relecture A6) ;
--     · relit le reste à la manière de finance.ts (`reste_de_la_piece`,
--       recopie de `resteDeLaPiece`, mêmes nombres flottants, même arrondi) ;
--     · partage l'argent (`partage_a_la_piece`, recopie de `partageALaPiece`,
--       shared/une-seule-porte-pur.ts) : le reste d'abord, puis le merci
--       QUE LA CLIENTE A CHOISI sur sa page, puis « à rapprocher » ;
--       un argent plus court que le reste se pose entier, en partie ;
--     · pose le versement, le statut qui suit l'argent, le merci (`tipXof`)
--       et la trace du règlement (`reglementsEnLigne`) — la forme exacte de
--       `pieceReglee` (regler-la-seance-pur.ts) ;
--     · range ce qui dépasse sur la ligne de la transaction au registre
--       `payments` (`range_au_registre`), dans la MÊME transaction.
--
--   `range_au_registre(p_id, p_cle, p_xof, p_raison, p_detail)` : « à
--     rapprocher » sur une ligne du registre `payments`, une entrée par clé
--     (`aRapprocherDe`), leur somme (`aRapprocherXof`), la raison
--     (`aRapprocher`). Le même mot que `collectes_mtn.a_rapprocher` (MTN,
--     0200) et `aRapprocher` (FedaPay) : l'argent reste chez le prestataire,
--     la direction le rapproche. Une clé se pose une fois ; zéro la retire.
--
-- LE SERVEUR SEUL : les deux fonctions sont `security definer`, retirées à
-- `public`, `anon` et `authenticated`, données à `service_role` (les
-- fonctions Edge) ; dedans, un appel muni d'un jeton qui n'est pas celui du
-- service est refusé. L'éditeur SQL (sans jeton) les appelle pour l'essai.
-- Les aides (`porte_nombre`, `porte_arrondi`, `reste_de_la_piece`,
-- `partage_a_la_piece`, `porte_du_serveur`) sont retirées à public, anon et
-- authenticated ; toutes vivent sous `search_path = public, pg_temp`.
--
-- RIEN NE BOUGE DANS LES DONNÉES : aucune table neuve, aucune ligne
-- touchée, aucun déclencheur. Rejouable : `create or replace`. Le banc
-- intérieur (§ 4) juge les recopies sur des pièces écrites en clair, sans
-- toucher une table, et lève une erreur — donc annule tout — si une
-- promesse ne tient pas. L'essai sur de vraies écritures, annulées :
-- supabase/essai_0266_a_blanc.sql. Le banc du dépôt :
-- scripts/verifie-une-seule-porte.mjs (PGlite, les mêmes cas en JS).
--
-- L'ORDRE : CE FICHIER D'ABORD, PUIS LES FONCTIONS Edge (`regler-la-seance`,
-- `kkiapay-webhook`) qui l'appellent. Avant elles, personne ne l'appelle.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 1. LES NOMBRES DE LA PIÈCE, COMME LE NAVIGATEUR LES LIT ────────────────
-- `n()` de regler-la-seance-pur.ts : un nombre lisible, sinon zéro. En
-- `double precision`, comme JavaScript : la même pièce donne le même reste
-- au franc près dans la base et dans la fonction.
create or replace function public.porte_nombre(v jsonb) returns double precision
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  t text;
begin
  if v is null then
    return 0;
  end if;
  case jsonb_typeof(v)
    when 'number' then
      return (v #>> '{}')::double precision;
    when 'string' then
      t := btrim(v #>> '{}');
      if t = '' then
        return 0;
      end if;
      if t ~ '^[+-]?([0-9]+[.]?[0-9]*|[.][0-9]+)([eE][+-]?[0-9]+)?$' then
        return t::double precision;
      end if;
      return 0;
    when 'boolean' then
      return case when (v #>> '{}')::boolean then 1 else 0 end;
    else
      return 0;
  end case;
exception when others then
  return 0;                            -- un nombre hors d'échelle : illisible, comme Infinity
end $$;

-- `Math.round` : le demi monte (vers +∞), jamais au pair.
create or replace function public.porte_arrondi(x double precision) returns double precision
language sql immutable set search_path = public, pg_temp as $$
  select floor(x) + case when x - floor(x) >= 0.5 then 1 else 0 end;
$$;

-- LE RESTE DE LA PIÈCE : `totalDeLaPiece`, `regleDeLaPiece`, `resteDeLaPiece`
-- (regler-la-seance-pur.ts, qui rejoue `invoiceTotal` de finance.ts). Les
-- lignes et les versements se somment dans leur ordre, un par un.
create or replace function public.reste_de_la_piece(d jsonb) returns double precision
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  l       jsonb;
  v       jsonb;
  sous    double precision := 0;
  total   double precision;
  regle   double precision := 0;
begin
  if jsonb_typeof(d -> 'lines') = 'array' then
    for l in select x from jsonb_array_elements(d -> 'lines') with ordinality as t(x, o) order by o loop
      sous := sous + greatest(0, public.porte_nombre(l -> 'qty') * public.porte_nombre(l -> 'unitXof')
                                 * (1 - public.porte_nombre(l -> 'discountPct') / 100) - public.porte_nombre(l -> 'discountXof'));
    end loop;
  end if;
  total := greatest(0, public.porte_arrondi(sous * (1 - public.porte_nombre(d -> 'globalDiscountPct') / 100))
                       - public.porte_nombre(d -> 'globalDiscountXof'));
  if jsonb_typeof(d -> 'payments') = 'array' and jsonb_array_length(d -> 'payments') > 0 then
    for v in select x from jsonb_array_elements(d -> 'payments') with ordinality as t(x, o) order by o loop
      regle := regle + public.porte_nombre(v -> 'amountXof');
    end loop;
  elsif coalesce(d ->> 'status', '') = 'payée' then
    regle := total;
  end if;
  return greatest(0, total - regle);
end $$;

-- LE PARTAGE : recopie de `partageALaPiece` (shared/une-seule-porte-pur.ts).
-- Le reste d'abord (un franc d'arrondi absorbé), le merci choisi ensuite,
-- dans ce que l'argent couvre, puis ce qui dépasse, à rapprocher.
create or replace function public.partage_a_la_piece(p_montant double precision, p_reste double precision, p_choisi double precision)
returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  montant   numeric := greatest(0, public.porte_arrondi(coalesce(p_montant, 0)))::numeric;
  reste     numeric := greatest(0, public.porte_arrondi(coalesce(p_reste, 0)))::numeric;
  choisi    numeric := greatest(0, public.porte_arrondi(coalesce(p_choisi, 0)))::numeric;
  au_dela   numeric;
  pourboire numeric;
begin
  if reste <= 0 then
    return jsonb_build_object('versementXof', 0, 'pourboireXof', 0, 'aRapprocherXof', montant, 'raison', 'deja_reglee');
  end if;
  if montant + 1 < reste then
    return jsonb_build_object('versementXof', montant, 'pourboireXof', 0, 'aRapprocherXof', 0, 'raison', 'partiel');
  end if;
  au_dela := greatest(0, montant - reste);
  pourboire := least(choisi, au_dela);
  return jsonb_build_object('versementXof', reste, 'pourboireXof', pourboire, 'aRapprocherXof', au_dela - pourboire,
                            'raison', case when au_dela - pourboire > 0 then 'trop_percu' else 'solde' end);
end $$;

-- Le jeton de l'appel : aucun (éditeur SQL, tâche de la base) ou le service.
create or replace function public.porte_du_serveur() returns boolean
language plpgsql stable security invoker set search_path = public, pg_temp as $$
declare
  v_claims jsonb;
begin
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    return false;
  end;
  return v_claims is null or coalesce(v_claims ->> 'role', '') = 'service_role';
end $$;

-- Les aides ne servent qu'aux deux portes (qui les appellent en propriétaire) :
-- ni anon ni l'équipe ne les appellent de dehors (relecture A6).
revoke all on function public.porte_nombre(jsonb) from public, anon, authenticated;
revoke all on function public.porte_arrondi(double precision) from public, anon, authenticated;
revoke all on function public.reste_de_la_piece(jsonb) from public, anon, authenticated;
revoke all on function public.partage_a_la_piece(double precision, double precision, double precision) from public, anon, authenticated;
revoke all on function public.porte_du_serveur() from public, anon, authenticated;


-- ── 2. « À RAPPROCHER » SUR LA LIGNE DU REGISTRE ──────────────────────────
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

revoke all on function public.range_au_registre(text, text, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.range_au_registre(text, text, numeric, text, jsonb) to service_role;


-- ── 3. LA PORTE : VERSER SUR LA PIÈCE ─────────────────────────────────────
-- p_versement :
--   id                  la clé du versement (kkia-<transaction>…), obligatoire ;
--   montantXof          ce que le prestataire a reçu pour la Maison (sa vérité) ;
--   pourboireChoisiXof  le merci qu'elle a choisi sur sa page (zéro sinon) ;
--   resteVuXof          le reste que sa page affichait (gardé dans la trace) ;
--   quand               l'instant du règlement (ISO), pour la trace du registre ;
--   ligne               { date, time, method, cashbox, note, encaissePar?, tpe? } ;
--   trace               { transactionId, payeLe, fraisXof, moyen? } ;
--   defauts             { payment, cashbox } quand la pièce n'en porte pas ;
--   registre            l'identifiant de la transaction au registre `payments`,
--                       où ce qui dépasse se range « à rapprocher » ;
--   rendsLeMerci        vrai quand l'appel vient de SON règlement (la page
--                       nomme la transaction) : un versement déjà posé sans
--                       son merci le reçoit ;
--   merciSeulement      vrai : rendre le merci, rien d'autre (un versement
--                       pas encore posé ne se pose pas par cet appel).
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

revoke all on function public.verse_sur_la_piece(text, jsonb) from public, anon, authenticated;
grant execute on function public.verse_sur_la_piece(text, jsonb) to service_role;


-- ── 4. LE BANC INTÉRIEUR : LES RECOPIES, SUR DES PIÈCES ÉCRITES EN CLAIR ──
-- Aucune table n'est touchée. Une promesse qui ne tient pas lève une
-- erreur : la migration entière s'annule.
do $banc$
declare
  r jsonb;
begin
  -- Le reste, comme finance.ts : 2 lignes, une remise de ligne, une remise
  -- globale en pour cent arrondie au franc (demi vers le haut), un versement.
  if public.reste_de_la_piece('{"lines":[{"qty":1,"unitXof":12345,"discountPct":10},{"qty":2,"unitXof":"1000","discountPct":0,"discountXof":500}],"globalDiscountPct":0,"payments":[{"amountXof":4000}]}'::jsonb)
     <> 8611 then
    raise exception 'BANC 0266 : reste_de_la_piece ne lit pas la pièce comme finance.ts';
  end if;
  if public.reste_de_la_piece('{"lines":[{"qty":1,"unitXof":10000,"discountPct":0}],"status":"payée"}'::jsonb) <> 0
     or public.reste_de_la_piece('{"lines":[{"qty":1,"unitXof":10000,"discountPct":0}],"globalDiscountXof":2500,"payments":[]}'::jsonb) <> 7500
     or public.reste_de_la_piece('{"lines":"abimee","payments":{"x":1}}'::jsonb) <> 0
     or public.porte_arrondi(2.5) <> 3 or public.porte_arrondi(-2.5) <> -2 then
    raise exception 'BANC 0266 : reste_de_la_piece ou l''arrondi se trompe';
  end if;
  -- Le partage : le reste d'abord, le merci choisi, le reste à rapprocher.
  r := public.partage_a_la_piece(13000, 12000, 0);
  if r <> '{"versementXof":12000,"pourboireXof":0,"aRapprocherXof":1000,"raison":"trop_percu"}'::jsonb then
    raise exception 'BANC 0266 : un trop-perçu sans merci choisi doit être à rapprocher (%)', r;
  end if;
  r := public.partage_a_la_piece(13000, 12000, 1000);
  if r <> '{"versementXof":12000,"pourboireXof":1000,"aRapprocherXof":0,"raison":"solde"}'::jsonb then
    raise exception 'BANC 0266 : le merci choisi doit rester un merci (%)', r;
  end if;
  r := public.partage_a_la_piece(11000, 12000, 1000);
  if r <> '{"versementXof":11000,"pourboireXof":0,"aRapprocherXof":0,"raison":"partiel"}'::jsonb then
    raise exception 'BANC 0266 : un argent court se pose entier, sans merci (%)', r;
  end if;
  r := public.partage_a_la_piece(5000, 0, 1000);
  if r <> '{"versementXof":0,"pourboireXof":0,"aRapprocherXof":5000,"raison":"deja_reglee"}'::jsonb then
    raise exception 'BANC 0266 : une pièce soldée ne prend rien (%)', r;
  end if;
  r := public.partage_a_la_piece(11999, 12000, 0);
  if r <> '{"versementXof":12000,"pourboireXof":0,"aRapprocherXof":0,"raison":"solde"}'::jsonb then
    raise exception 'BANC 0266 : le franc d''arrondi s''absorbe comme partageDuPaiement (%)', r;
  end if;
  -- Le serveur seul.
  if has_function_privilege('anon', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or has_function_privilege('anon', 'public.range_au_registre(text, text, numeric, text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.range_au_registre(text, text, numeric, text, jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.verse_sur_la_piece(text, jsonb)', 'execute')
     or not has_function_privilege('service_role', 'public.range_au_registre(text, text, numeric, text, jsonb)', 'execute') then
    raise exception 'BANC 0266 : la porte n''est pas réservée au serveur';
  end if;
  if has_function_privilege('authenticated', 'public.reste_de_la_piece(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.partage_a_la_piece(double precision, double precision, double precision)', 'execute')
     or has_function_privilege('authenticated', 'public.porte_du_serveur()', 'execute') then
    raise exception 'BANC 0266 : une aide de la porte reste ouverte à l''équipe';
  end if;
end $banc$;


-- ── 5. CONTRÔLE ──────────────────────────────────────────────────────────
-- Attendu : deux lignes, `definer` vrai, `verrou` « lock_timeout=5s »,
-- `anon` et `equipe` faux, `service` vrai.
select p.proname as fonction,
       p.prosecdef as definer,
       array_to_string(p.proconfig, ' ') as reglages,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as equipe,
       has_function_privilege('service_role', p.oid, 'execute') as service
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('verse_sur_la_piece', 'range_au_registre')
 order by p.proname;
