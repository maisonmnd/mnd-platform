-- ═══════════════════════════════════════════════════════════════════════════
-- 0269 — LA GAMME SORT DU STOCK QUAND SA PIÈCE EST RÉGLÉE (1er décembre 2026)
--
-- L'audit du Trône (A11, « important »), validé par Yéman : « La Gamme vendue
-- par téléphone ne sort pas du stock ». Un produit que la cliente ajoute sur
-- la page « Régler » (la ligne `gam-<produit>`, posée par `regler-la-seance`)
-- et qu'elle paie en ligne restait en rayon : seuls la Caisse, la fenêtre
-- « Encaisser » et la remise d'une commande de la Boutique écrivaient la
-- sortie, depuis un Trône ouvert (`venteGamme`, shared/stock.ts).
--
-- LA SORTIE SE FAIT UNE FOIS, QUAND LA PIÈCE QUI PORTE LE PRODUIT EST RÉGLÉE.
-- Ici, dans la base, parce que c'est le seul endroit que TOUTES les portes de
-- l'argent traversent (la page « Régler », Le Sceau, le TPE de poche, le
-- filet de KkiaPay par `verse_sur_la_piece` ; MTN, FedaPay ; le comptoir), et
-- qui travaille quand aucun Trône n'est ouvert.
--
--   `la_gamme_sort_du_stock` (déclencheur APRÈS l'écriture d'une facture) :
--     une facture qui DEVIENT « payée » (posée réglée, ou qui ne l'était pas),
--     hors Boutique (son stock sort à la remise, « Remise faite »), qui porte
--     des lignes de produit (`produitId`) ; la règle de `laPieceFaitSortir`
--     (shared/la-gamme-sort-du-stock-pur.ts).
--
--   `sors_la_gamme_de_la_piece(pièce, branche, data)` : pour chaque produit,
--     ses lignes réunies (`quantitesParProduit`), MOINS ce qui est déjà sorti
--     sous le numéro de la pièce ou sous son identifiant (`aSortirDeLaPiece`) :
--     la sortie que le comptoir a écrite, avant ou après 0269, compte. Ce qui
--     manque sort sur la fiche du produit (celle de la maison d'abord, comme
--     `fichePourGamme`), sous l'identifiant `mvt-v-<pièce>-<produit>`
--     (`idDeLaSortieDeVente`), ou la ligne libre suivante (`…-2`). Le Trône
--     écrit LA MÊME LIGNE, mêmes champs : deux chemins, un rejeu, deux postes,
--     une seule sortie. Un produit sans fiche en reçoit une, comme
--     `assureLaFiche` (`stk-g-<produit>`, le compteur du jour en « Inventaire
--     initial » `mvt-ini-<produit>`), jamais pour une attention à la carte,
--     jamais à côté d'une fiche éteinte (l'ancien chemin, rien ici). Puis le
--     miroir de la vitrine (`catalog_products.data.stock`) se recalcule comme
--     `recalculeMiroir` : Ma Couronne et la page « Régler » le lisent.
--
-- CE QUI NE CHANGE PAS : la vente du comptoir sort à l'instant, comme avant
-- (le Trône). Une pièce supprimée rembobine ses sorties par son numéro
-- (`retirerParReferences`), comme avant : le déclencheur ne regarde ni les
-- suppressions ni les pièces déjà payées, et ne réécrit donc jamais une
-- sortie rembobinée. Une pièce qui redevient « envoyée » garde sa sortie.
--
-- LA PIÈCE PASSE TOUJOURS : une sortie qui échoue (un verrou de plus de
-- deux secondes, une donnée illisible) ne refuse jamais le paiement ; elle
-- se dit au journal du serveur (`raise warning`).
--
-- Rejouable : `create or replace`, `drop trigger if exists`. Aucune table
-- neuve. Un déclencheur APRÈS : l'ordre des déclencheurs AVANT de 0262 ne
-- bouge pas. Le banc intérieur (§ 4) juge la lecture des nombres sans
-- toucher une table. L'essai sur de vraies écritures, annulées :
-- supabase/essai_0269_a_blanc.sql. Le banc du dépôt :
-- scripts/verifie-la-gamme-sort-du-stock.mjs (PGlite, les mêmes cas en JS).
--
-- L'ORDRE : le Trône qui écrit la même ligne d'abord (sinon un comptoir pas
-- encore rechargé pourrait sortir deux fois), puis ce fichier, puis
-- `regler-la-seance` (la page ne propose plus ce qui est sous son seuil).
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 1. UNE QUANTITÉ, COMME LE TRÔNE LA LIT ─────────────────────────────────
-- Un nombre, ou un texte de nombre ; sinon zéro.
create or replace function public.gamme_nombre(v jsonb) returns numeric
language plpgsql immutable set search_path = public as $$
declare
  t text;
begin
  if v is null then
    return 0;
  end if;
  if jsonb_typeof(v) = 'number' then
    return (v #>> '{}')::numeric;
  end if;
  if jsonb_typeof(v) = 'string' then
    t := btrim(v #>> '{}');
    if t ~ '^[+-]?([0-9]+[.]?[0-9]*|[.][0-9]+)$' then
      return t::numeric;
    end if;
  end if;
  return 0;
exception when others then
  return 0;
end $$;


-- ── 2. LA SORTIE D'UNE PIÈCE RÉGLÉE ────────────────────────────────────────
create or replace function public.sors_la_gamme_de_la_piece(p_piece_id text, p_branch_id text, p_data jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = public
set lock_timeout = '2s'
as $$
declare
  v_numero  text := nullif(btrim(coalesce(p_data ->> 'number', '')), '');
  v_branche text := coalesce(nullif(btrim(coalesce(p_branch_id, '')), ''), nullif(btrim(coalesce(p_data ->> 'branchId', '')), ''));
  v_jour    text := case when coalesce(p_data ->> 'date', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(p_data ->> 'date', 10)
                         else to_char(now() at time zone 'Africa/Porto-Novo', 'YYYY-MM-DD') end;
  r          record;
  v_fiche    text;
  v_fbranche text;
  v_produit  jsonb;
  v_compteur numeric;
  v_code     numeric;
  v_deja     numeric;
  v_manque   numeric;
  v_base     text;
  v_id       text;
  v_k        integer;
  v_total    numeric;
  v_ecrites  integer := 0;
begin
  if p_piece_id is null or v_branche is null or jsonb_typeof(p_data -> 'lines') is distinct from 'array' then
    return 0;
  end if;

  -- Une sortie par produit : ses lignes réunies, arrondies comme Math.round.
  for r in
    select btrim(x ->> 'produitId') as produit,
           floor(sum(public.gamme_nombre(x -> 'qty')) + 0.5) as voulu
      from jsonb_array_elements(p_data -> 'lines') x
     where jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'produitId') = 'string' and btrim(x ->> 'produitId') <> ''
     group by 1
     order by 1
  loop
    continue when r.voulu <= 0;

    -- LA FICHE : celle de la maison d'abord, puis toute fiche active (`fichePourGamme`).
    v_fiche := null;
    select s.id, coalesce(nullif(s.data ->> 'branchId', ''), s.branch_id)
      into v_fiche, v_fbranche
      from public.stock_produits s
     where s.data ->> 'catalogProductId' = r.produit and s.data -> 'actif' = 'true'::jsonb
     order by coalesce(coalesce(nullif(s.data ->> 'branchId', ''), s.branch_id) = v_branche, false) desc, s.id collate "C"
     limit 1;

    if v_fiche is null then
      -- Une fiche liée existe, éteinte : l'ancien chemin, rien ici (`assureLaFiche`).
      continue when exists (select 1 from public.stock_produits s where s.data ->> 'catalogProductId' = r.produit);
      select p.data into v_produit from public.catalog_products p where p.id = r.produit;
      continue when v_produit is null;
      -- Les attentions à la carte comptent leur réserve chez elles (`CATEGORIES_SANS_FICHE`).
      continue when coalesce(v_produit ->> 'categoryId', '') = any (array['attentions']);

      -- LA FICHE NAÎT, comme `assureLaFiche` : son code suit ceux de la maison
      -- (`prochainCodeProduit`), le compteur du jour devient son stock de départ.
      select coalesce(max(substring(s.data ->> 'code' from '^PRD-REV-([0-9]+)$')::numeric), 0) + 1
        into v_code
        from public.stock_produits s
       where s.data ->> 'branchId' = v_branche;
      v_compteur := public.gamme_nombre(v_produit -> 'stock');
      v_fiche := 'stk-g-' || r.produit;
      v_fbranche := v_branche;
      insert into public.stock_produits (id, branch_id, data)
      values (v_fiche, v_branche, jsonb_strip_nulls(jsonb_build_object(
        'id', v_fiche, 'branchId', v_branche,
        'code', 'PRD-REV-' || case when length(v_code::text) < 2 then lpad(v_code::text, 2, '0') else v_code::text end,
        'nom', v_produit -> 'name', 'famille', 'revente', 'unite', 'pièce', 'prixAchatXof', 0,
        'seuilAlerte', 3, 'stockCible', greatest(v_compteur, 6), 'actif', true, 'catalogProductId', r.produit)))
      on conflict (id) do nothing;
      if v_compteur <> 0 then
        insert into public.stock_mouvements (id, branch_id, data)
        values ('mvt-ini-' || r.produit, v_branche, jsonb_build_object(
          'id', 'mvt-ini-' || r.produit, 'branchId', v_branche, 'date', v_jour, 'type', 'ajustement', 'produitId', v_fiche,
          'quantite', case when jsonb_typeof(v_produit -> 'stock') = 'number' then v_produit -> 'stock' else to_jsonb(v_compteur) end,
          'note', 'Inventaire initial'))
        on conflict (id) do nothing;
      end if;
    end if;

    -- CE QUI EST DÉJÀ SORTI pour ce produit : sous le numéro de la pièce (le
    -- comptoir, même avant 0269), ou sous son identifiant.
    v_base := 'mvt-v-' || p_piece_id || '-' || r.produit;
    select coalesce(sum(-public.gamme_nombre(m.data -> 'quantite')), 0)
      into v_deja
      from public.stock_mouvements m
     where m.data ->> 'type' = 'sortie_vente'
       and (m.id = v_base
            or (left(m.id, length(v_base) + 1) = v_base || '-' and substr(m.id, length(v_base) + 2) ~ '^[0-9]+$')
            or (v_numero is not null and m.data ->> 'reference' = v_numero
                and m.data ->> 'produitId' in (select s.id from public.stock_produits s where s.data ->> 'catalogProductId' = r.produit)));
    v_manque := r.voulu - greatest(v_deja, 0);
    continue when v_manque <= 0;

    -- La ligne libre : `mvt-v-<pièce>-<produit>`, puis `…-2`, `…-3` (`idLibreDeLaSortie`).
    v_id := v_base;
    v_k := 1;
    while exists (select 1 from public.stock_mouvements m where m.id = v_id) and v_k < 999 loop
      v_k := v_k + 1;
      v_id := v_base || '-' || v_k::text;
    end loop;
    insert into public.stock_mouvements (id, branch_id, data)
    values (v_id, v_fbranche, jsonb_strip_nulls(jsonb_build_object(
      'id', v_id, 'branchId', v_fbranche, 'date', v_jour, 'type', 'sortie_vente', 'produitId', v_fiche,
      'quantite', -v_manque, 'reference', v_numero)))
    on conflict (id) do nothing;
    v_ecrites := v_ecrites + 1;

    -- LE MIROIR DE LA VITRINE : toutes les fiches liées, toutes maisons (`recalculeMiroir`).
    select coalesce(sum(public.gamme_nombre(m.data -> 'quantite')), 0)
      into v_total
      from public.stock_mouvements m
     where m.data ->> 'produitId' in (select s.id from public.stock_produits s where s.data ->> 'catalogProductId' = r.produit);
    v_total := trim_scale(round(v_total, 3));
    update public.catalog_products
       set data = jsonb_set(data, '{stock}', to_jsonb(v_total))
     where id = r.produit and (data -> 'stock') is distinct from to_jsonb(v_total);
  end loop;
  return v_ecrites;
end $$;

revoke all on function public.sors_la_gamme_de_la_piece(text, text, jsonb) from public, anon, authenticated;


-- ── 3. LE DÉCLENCHEUR : UNE FACTURE QUI DEVIENT « PAYÉE » ─────────────────
create or replace function public.la_gamme_sort_du_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Les gardes bon marché d'abord : presque toutes les écritures s'arrêtent ici.
  if coalesce(new.data ->> 'kind', 'facture') <> 'facture'
     or coalesce(new.data ->> 'status', '') <> 'payée'
     or (tg_op = 'UPDATE' and coalesce(old.data ->> 'status', '') = 'payée')
     or jsonb_typeof(new.data -> 'boutique') = 'object'
     or jsonb_typeof(new.data -> 'lines') is distinct from 'array' then
    return null;
  end if;
  if not exists (select 1 from jsonb_array_elements(new.data -> 'lines') x
                  where jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'produitId') = 'string' and btrim(x ->> 'produitId') <> '') then
    return null;
  end if;
  -- LA PIÈCE PASSE TOUJOURS : une sortie qui échoue ne refuse jamais un paiement.
  begin
    perform public.sors_la_gamme_de_la_piece(new.id, new.branch_id, new.data);
  exception when others then
    raise warning 'la_gamme_sort_du_stock : la pièce % garde sa Gamme en rayon (%)', new.id, sqlstate;
  end;
  return null;
end $$;

revoke all on function public.la_gamme_sort_du_stock() from public, anon, authenticated;

drop trigger if exists la_gamme_sort_du_stock on public.invoices;
create trigger la_gamme_sort_du_stock
  after insert or update on public.invoices
  for each row execute function public.la_gamme_sort_du_stock();


-- ── 4. LE BANC INTÉRIEUR : LA LECTURE DES NOMBRES, SANS TOUCHER UNE TABLE ──
do $banc$
begin
  if public.gamme_nombre('2'::jsonb) <> 2 or public.gamme_nombre('"3"'::jsonb) <> 3 or public.gamme_nombre('" 1.5 "'::jsonb) <> 1.5
     or public.gamme_nombre('"abc"'::jsonb) <> 0 or public.gamme_nombre('null'::jsonb) <> 0 or public.gamme_nombre(null) <> 0
     or public.gamme_nombre('true'::jsonb) <> 0 or public.gamme_nombre('{"x":1}'::jsonb) <> 0 then
    raise exception 'BANC 0269 : gamme_nombre ne lit pas une quantité comme le Trône';
  end if;
  if has_function_privilege('anon', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute') then
    raise exception 'BANC 0269 : la sortie de stock est ouverte au dehors';
  end if;
end $banc$;


-- ── 5. CONTRÔLE ──────────────────────────────────────────────────────────
-- Attendu : une ligne, `declencheur` la_gamme_sort_du_stock, `moment` APRÈS
-- insert ou update, `definer` vrai, `anon` et `equipe` faux.
select tg.tgname as declencheur,
       case when (tg.tgtype & 2) = 2 then 'avant' else 'apres' end
         || case when (tg.tgtype & 4) = 4 then ' insert' else '' end
         || case when (tg.tgtype & 16) = 16 then ' update' else '' end as moment,
       (select p.prosecdef from pg_proc p where p.oid = 'public.sors_la_gamme_de_la_piece(text, text, jsonb)'::regprocedure) as definer,
       has_function_privilege('anon', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute') as anon,
       has_function_privilege('authenticated', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute') as equipe
  from pg_trigger tg
 where tg.tgrelid = 'public.invoices'::regclass and tg.tgname = 'la_gamme_sort_du_stock';
