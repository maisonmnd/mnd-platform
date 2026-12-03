-- ═══════════════════════════════════════════════════════════════════════════
-- 0282 — RETIRER UN VERSEMENT DU SERVEUR, PAR UNE VOIE NOMMÉE (2 décembre 2026)
--
-- Les Portes du paiement, P5 (lot L15), validé par Yéman sur la page des
-- chantiers : « retirer un versement en ligne : la direction seule, avec un
-- motif ».
--
-- CE QUI CHANGE AU TRÔNE (même lot) : les versements d'une facture se
-- réunissent par identifiant au lieu de se remplacer (`fusion-des-champs`).
-- Un poste qui retire un versement du serveur (`kkia-…`, `mtn-…`, ou une clé
-- que la trace en ligne de la pièce connaît) ne le fait plus en réécrivant
-- la pièce : il passe par cette fonction. Les versements du comptoir
-- (`pay-…`, `ip-…`) gardent leur chemin.
--
--   `retire_le_versement(p_piece, p_cle, p_raison)` :
--     · la direction seule (`est_direction()`, 0089 : souverain ou gérant) ;
--     · un motif obligatoire (500 signes au plus) ;
--     · la pièce sous verrou (`for update`, `lock_timeout` 5 s) ;
--     · ouvre la voie nommée pour la garde à venir (lot L16, un déclencheur
--       qui rendra un versement du serveur retiré par une écriture
--       ordinaire) : `set_config('mnd.retrait_de_versement',
--       '<pièce>:<clé>', true)`, le temps de la transaction ;
--     · retire le versement de `payments`, garde sa trace en ligne
--       (`reglementsEnLigne` dit ce qui s'est passé chez le prestataire) ;
--     · une pièce « payée » dont le reste remonte repasse « envoyée »
--       (`reste_de_la_piece`, 0266, la recopie de `resteDeLaPiece`) ;
--     · trace le retrait SUR LA PIÈCE (`versementsRetires`) : la clé, le
--       montant, le jour, l'heure, le moyen, la caisse, le motif, l'instant
--       et le compte qui l'a fait (`auth.uid()`, jamais un nom) ;
--     · rend la pièce écrite (`id`, `data`, `updated_at`) : le poste
--       l'applique aussitôt, comme le direct.
--   Un versement déjà absent : `{ ok: true, deja: true }`, rien n'est écrit.
--   Un refus ne lève pas : `{ ok: false, raison: 'direction' | 'motif' |
--   'introuvable' }`.
--
-- AUCUN DÉCLENCHEUR, AUCUNE DONNÉE TOUCHÉE. Rejouable : `create or replace`.
-- Dépend de 0089 (`est_direction`) et de 0266 (`reste_de_la_piece`), toutes
-- deux passées. L'essai sur de vraies écritures, annulées :
-- supabase/essai_0282_a_blanc.sql. Le banc du dépôt :
-- scripts/verifie-les-versements-se-reunissent.mjs (PGlite).
-- ═══════════════════════════════════════════════════════════════════════════

-- ⟨0282⟩
create or replace function public.retire_le_versement(p_piece text, p_cle text, p_raison text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set lock_timeout = '5s'
as $$
declare
  v_cle     text := btrim(coalesce(p_cle, ''));
  v_raison  text := left(btrim(coalesce(p_raison, '')), 500);
  v_piece   public.invoices%rowtype;
  v_data    jsonb;
  v_payes   jsonb;
  v_retire  jsonb;
  v_retraits jsonb;
  v_trace   jsonb;
  v_maj     timestamptz;
begin
  if not coalesce(public.est_direction(), false) then
    return jsonb_build_object('ok', false, 'raison', 'direction');
  end if;
  if v_raison = '' then
    return jsonb_build_object('ok', false, 'raison', 'motif');
  end if;
  if v_cle = '' or btrim(coalesce(p_piece, '')) = '' then
    return jsonb_build_object('ok', false, 'raison', 'introuvable');
  end if;

  select * into v_piece from public.invoices where id = p_piece for update;
  if v_piece.id is null then
    return jsonb_build_object('ok', false, 'raison', 'introuvable');
  end if;
  v_data := coalesce(v_piece.data, '{}'::jsonb);
  v_payes := case when jsonb_typeof(v_data -> 'payments') = 'array' then v_data -> 'payments' else '[]'::jsonb end;
  select x into v_retire from jsonb_array_elements(v_payes) x where x ->> 'id' = v_cle limit 1;
  if v_retire is null then
    return jsonb_build_object('ok', true, 'deja', true, 'id', v_piece.id, 'data', v_data, 'updated_at', v_piece.updated_at);
  end if;

  -- LA VOIE NOMMÉE, ouverte pour cette pièce et cette clé, jusqu'à la fin de
  -- la transaction : l'écriture qui suit la porte.
  perform set_config('mnd.retrait_de_versement', v_piece.id || ':' || v_cle, true);

  select coalesce(jsonb_agg(x order by o), '[]'::jsonb) into v_payes
    from jsonb_array_elements(v_payes) with ordinality as t(x, o)
   where coalesce(x ->> 'id', '') <> v_cle;
  v_data := v_data || jsonb_build_object('payments', v_payes);
  if coalesce(v_data ->> 'status', '') = 'payée' and public.reste_de_la_piece(v_data) > 0 then
    v_data := v_data || jsonb_build_object('status', 'envoyée');
  end if;

  v_trace := jsonb_strip_nulls(jsonb_build_object(
      'id', v_cle,
      'amountXof', v_retire -> 'amountXof',
      'date', v_retire -> 'date',
      'time', v_retire -> 'time',
      'method', v_retire -> 'method',
      'cashbox', v_retire -> 'cashbox'))
    || jsonb_build_object(
      'raison', v_raison,
      'le', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'par', coalesce(auth.uid()::text, ''));
  v_retraits := case when jsonb_typeof(v_data -> 'versementsRetires') = 'array' then v_data -> 'versementsRetires' else '[]'::jsonb end;
  v_data := v_data || jsonb_build_object('versementsRetires', v_retraits || jsonb_build_array(v_trace));

  -- La pièce rendue est celle que la table porte après ses déclencheurs.
  update public.invoices set data = v_data, updated_at = now() where id = v_piece.id
  returning data, updated_at into v_data, v_maj;
  return jsonb_build_object('ok', true, 'deja', false, 'id', v_piece.id, 'data', v_data, 'updated_at', v_maj, 'retire', v_retire);
end $$;

revoke all on function public.retire_le_versement(text, text, text) from public, anon;
grant execute on function public.retire_le_versement(text, text, text) to authenticated;
-- ⟨/0282⟩


-- ── Contrôle ──────────────────────────────────────────────────────────
-- Doit rendre une ligne : `true`, `false`, `true`, `true`.
select to_regprocedure('public.retire_le_versement(text, text, text)') is not null as posee,
       has_function_privilege('anon', 'public.retire_le_versement(text, text, text)', 'execute') as anon_peut,
       has_function_privilege('authenticated', 'public.retire_le_versement(text, text, text)', 'execute') as equipe_peut,
       (select prosecdef from pg_proc where oid = to_regprocedure('public.retire_le_versement(text, text, text)')) as security_definer;
