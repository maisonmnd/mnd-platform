-- ═══════════════════════════════════════════════════════════════════════════
-- 0295 — LA GARDE DES VERSEMENTS DU SERVEUR (16 décembre 2026)
--
-- Les Portes du paiement, vague B des lots serveur (le lot L16 du plan du
-- 2 décembre, validé par Yéman avec P5 : « un versement payé en ligne ne
-- disparaît jamais d'une pièce sans que la direction le dise »).
--
-- CE QUI SE PERDAIT ENCORE. Depuis L15 (Trône du 3 décembre), un poste à
-- jour réunit les versements d'une facture par identifiant, et la direction
-- retire un versement du serveur par une voie nommée (`retire_le_versement`,
-- 0282). Mais rien, EN BASE, n'empêchait une écriture ordinaire de réécrire
-- `payments` sans un versement que le serveur avait posé : un poste resté
-- sur un Trône d'avant L15, une fonction du serveur qui relit puis réécrit
-- la pièce entière (le lien FedaPay, l'ancien chemin de `regler-la-seance`),
-- une file hors ligne rejouée tard. Le versement `kkia-…` sortait de la
-- pièce, et l'argent reçu ne se voyait plus nulle part.
--
-- LA GARDE : un déclencheur AVANT MODIFICATION sur `invoices`,
-- `garde_les_versements_du_serveur`, qui rend à la pièce écrite ce que la
-- pièce d'avant portait et qu'elle a perdu. Tous les écrivains y passent :
-- l'équipe, la direction, le serveur (`service_role`), l'éditeur SQL.
--   ① LA TRACE EN LIGNE SE RÉUNIT : une trace de `reglementsEnLigne` (par
--      son identifiant) que la pièce d'avant portait et que l'écriture n'a
--      plus revient, à la suite. Aucune voie ne retire une trace : 0282 la
--      garde elle-même (« elle dit ce qui s'est passé chez le prestataire »).
--   ② UN VERSEMENT DU SERVEUR QUI MANQUE REVIENT, entier (son montant, son
--      heure, sa caisse, tels que la pièce d'avant les portait), à la suite
--      des versements écrits. « Du serveur » = la règle du Trône
--      (`estUneCleDuServeur`, shared/retire-le-versement.ts) : une clé
--      `kkia-…` ou `mtn-…`, ou une clé que la trace en ligne connaît (celles
--      de FedaPay, de MND PAY). Les versements du comptoir (`pay-…`,
--      `ip-…`) gardent leur chemin : les retirer passe.
--      L'EXCEPTION, LA SEULE : la voie nommée de 0282. `retire_le_versement`
--      ouvre `mnd.retrait_de_versement = '<pièce>:<clé>'` le temps de sa
--      transaction ; ce versement-là, sur cette pièce-là, sort.
--   ③ LE MERCI NE DESCEND PAS SOUS CE QUE LE SERVEUR A POSÉ. Quand un
--      versement revient, son merci revient avec lui (celui de sa trace),
--      sans jamais dépasser le `tipXof` que la pièce d'avant portait. Et
--      quand une écriture baisse `tipXof`, il ne descend pas sous le
--      plancher : la somme des `pourboireXof` des traces dont le versement
--      est sur la pièce (un versement retiré par 0282 ne compte plus), ni
--      au-dessus de ce que la pièce d'avant portait. La garde n'invente
--      jamais un merci que la pièce n'a pas porté.
--   ④ LE STATUT SUIT L'ARGENT RENDU : une facture (ni annulée, ni déjà
--      payée) dont le reste tombe à zéro par un versement rendu repasse
--      « payée » (`reste_de_la_piece`, 0266, la recopie du Trône).
--   ⑤ CE QUI A ÉTÉ RENDU SE NOTE SUR LA PIÈCE : `versementsRendus`, une
--      entrée par clé (`id`, `amountXof`, `le`, `fois` : combien de fois une
--      écriture l'a perdu), les trente dernières.
--   ⑥ LE DOUBLE ENCAISSEMENT SE MARQUE : un versement ajouté à une facture
--      que ses versements soldaient déjà, et qui la fait dépasser son total
--      de plus d'un franc, pose `doubleEncaissement` (`id` du versement
--      ajouté, `le`, `xof` : ce qui dépasse). Une marque, une seule : la
--      première reste tant que personne ne la range. Rien ne la lit encore
--      (« À ranger » viendra la lire) ; elle ne retire rien, ne bloque rien.
--
-- ELLE NE LÈVE JAMAIS. Tout son travail tient dans un bloc qui, sur une
-- erreur imprévue, laisse passer l'écriture telle qu'elle est écrite et le
-- dit au journal de la base (`warning`) : une garde ne doit jamais empêcher
-- le comptoir d'encaisser. Une écriture qui ne touche ni `payments`, ni
-- `reglementsEnLigne`, ni `tipXof` passe sans qu'elle ouvre ce bloc.
--
-- `security definer` : elle appelle `porte_nombre` et `reste_de_la_piece`
-- (0266), retirées à l'équipe ; `search_path = public, pg_temp`. Retirée à
-- public, anon et authenticated (un déclencheur ne s'appelle pas à la main).
--
-- SA PLACE (l'ordre des déclencheurs est celui des noms, 0262) : après
-- `a_rien_a_ecrire`, `garde_argent_cliente_biu`,
-- `garde_de_la_piece_cliente_biud` (ce que la cliente n'écrit pas est déjà
-- remis), avant `invoice_trace_modif` (le registre d'une pièce payée voit la
-- pièce rendue), `invoices_touch` et `z_l_heure_ne_bouge_pas`.
--
-- CE QU'ELLE NE GARDE PAS (dit dans docs/REPRENDRE.md) : l'effacement ou la
-- re-création d'une pièce entière (ni DELETE, ni INSERT), les versements des
-- rendez-vous (`appointments.payments`), le MONTANT d'un versement du
-- serveur qui reste sur la pièce (la Gamme sépare le dernier versement du
-- comptoir, `separeLaGamme` : un montant change légitimement).
--
-- AUCUNE DONNÉE TOUCHÉE : elle n'agit qu'aux écritures à venir. Rejouable
-- (`create or replace`, `drop trigger if exists`). Dépend de 0266
-- (`porte_nombre`, `reste_de_la_piece`) et de 0282 (la voie nommée), toutes
-- deux passées. L'essai sur de vraies écritures, annulées :
-- supabase/essai_0295_a_blanc.sql, À JOUER AVANT ce fichier (il le porte à
-- l'identique). Le banc du dépôt : scripts/verifie-la-garde-des-versements.mjs.
--
-- RETOUR ARRIÈRE (si la garde gêne le comptoir) — une ligne, rien d'autre
-- n'a bougé :
--   drop trigger if exists garde_les_versements_du_serveur on public.invoices;
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';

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


-- ── Contrôle ──────────────────────────────────────────────────────────
-- Doit rendre une ligne : `true`, `true`, `false`, et l'ordre des
-- déclencheurs AVANT MODIFICATION de la table, la garde entre les gardes de
-- la cliente et `invoice_trace_modif`.
select (select count(*) from pg_trigger where tgrelid = 'public.invoices'::regclass and not tgisinternal
          and tgname = 'garde_les_versements_du_serveur') = 1 as posee,
       (select prosecdef from pg_proc where oid = to_regprocedure('public.garde_les_versements_du_serveur()')) as security_definer,
       has_function_privilege('authenticated', 'public.garde_les_versements_du_serveur()', 'execute') as equipe_peut,
       (select string_agg(tgname, ' < ' order by tgname collate "C") from pg_trigger
         where tgrelid = 'public.invoices'::regclass and not tgisinternal and (tgtype & 2) = 2 and (tgtype & 16) = 16) as ordre;
