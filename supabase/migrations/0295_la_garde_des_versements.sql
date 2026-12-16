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
--   ⓪ CE QUE SEULS LE SERVEUR ET LA GARDE ÉCRIVENT NE SE PERD PAS
--      (contre-relecture du 16 décembre, M1) : `versementsRetires` (0282)
--      est l'UNION de ceux d'avant et de ceux de l'écriture, sans doublon ;
--      `doubleEncaissement`, `versementsRendus`, `versementsRetenus` : ceux
--      d'avant, quand l'écriture ne les porte pas (une écriture qui les porte,
--      même à `null`, les range).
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
--   ②bis LE RETRAIT TIENT (M1) : une clé que `versementsRetires` cite, que
--      la pièce d'avant ne portait plus, et que l'écriture ramène (le poste
--      ouvert avant le retrait) sort de nouveau, avec sa trace si
--      l'écriture la ramène aussi (celle que la pièce d'avant portait
--      reste). Seule la CLÉ DE SERVICE la repose : un jeton dont le rôle est
--      `service_role` (`request.jwt.claims`), les fonctions du serveur,
--      directement ou par une fonction de la base ; un dé-retrait voulu
--      passe par elles. L'éditeur SQL sans jeton est gardé comme l'équipe.
--   ③ LE MERCI NE DESCEND PAS SOUS CE QUE LE SERVEUR A POSÉ. Quand un
--      versement revient, son merci revient avec lui (celui de sa trace),
--      sans jamais dépasser le `tipXof` que la pièce d'avant portait. Et
--      quand une écriture baisse `tipXof`, il ne descend pas sous le
--      plancher : la somme des `pourboireXof` des traces dont le versement
--      est sur la pièce (un versement retiré par 0282 ne compte plus), ni
--      au-dessus de ce que la pièce d'avant portait. La garde n'invente
--      jamais un merci que la pièce n'a pas porté.
--   ③bis LE MERCI POSÉ À SON JOUR REVIENT AVEC SA CLÉ (M2) : une ligne de
--      `pourboiresPoses` d'avant liée à un versement du serveur
--      (`versementId`, 0297) que l'écriture n'a plus, alors que ce versement
--      est sur la pièce écrite (rendu par ②, ou resté), revient. Une ligne
--      que l'écriture porte pour la même clé est la sienne ; des posés
--      illisibles (ni tableau, ni rien) ne sont pas touchés.
--   ④ LE STATUT SUIT L'ARGENT : une facture (jamais une annulée, jamais un
--      devis) dont le reste tombe à zéro par un versement rendu repasse
--      « payée » ; une facture « payée » dont le reste remonte par un
--      versement retenu repasse « envoyée » (`reste_de_la_piece`, 0266, la
--      recopie du Trône ; la règle de 0282).
--   ⑤ CE QUI A ÉTÉ RENDU, OU RETENU, SE NOTE SUR LA PIÈCE :
--      `versementsRendus` (②) et `versementsRetenus` (②bis), une entrée par
--      clé (`id`, `amountXof`, `le`, `fois` : combien de fois une écriture
--      l'a perdu, ou ramené), les trente dernières : le poste fautif se voit.
--   ⑥ LE DOUBLE ENCAISSEMENT SE MARQUE : un versement ajouté (un
--      identifiant ni vide ni nul, que la pièce d'avant n'avait pas) à une
--      facture que ses versements soldaient déjà, et qui la fait dépasser
--      son total de plus d'un franc, pose `doubleEncaissement` (`id` du
--      versement ajouté, `le`, `xof` : ce qui dépasse). Une marque, une
--      seule : la première reste tant que personne ne la range (⓪). Rien ne
--      la lit encore (« À ranger » viendra la lire) ; elle ne retire rien,
--      ne bloque rien.
--
-- ELLE NE LÈVE JAMAIS. Tout son travail tient dans un bloc qui, sur une
-- erreur imprévue, laisse passer l'écriture telle qu'elle est écrite et le
-- dit au journal de la base (`warning`) : une garde ne doit jamais empêcher
-- le comptoir d'encaisser. Une écriture qui ne touche aucun des champs
-- qu'elle tient (`payments`, `reglementsEnLigne`, `tipXof`,
-- `pourboiresPoses`, `versementsRetires`, `versementsRendus`,
-- `versementsRetenus`, `doubleEncaissement`) passe sans qu'elle ouvre ce bloc.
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
-- comptoir, `separeLaGamme` : un montant change légitimement), le miroir
-- d'un abonnement réglé en ligne (0138, 0148 : la clé brute de la
-- transaction, sans préfixe ni trace, n'est pas « du serveur » ici).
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
  v_ids_traces_vieilles text[];
  v_ids_neufs   text[];
  v_ids_vieux   text[];
  v_ids_retires text[];
  v_retrait     text;
  v_service     boolean := false;
  v_x           jsonb;
  v_cle         text;
  v_champ       text;
  v_liste       jsonb;
  v_retires     jsonb;
  v_garde       jsonb;
  v_rendus      jsonb := '[]'::jsonb;
  v_retenus     jsonb := '[]'::jsonb;
  v_poses       jsonb;
  v_ids_poses   text[];
  v_n           int;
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
  -- Rien de ce qu'elle tient ne change : rien à garder.
  if (new.data -> 'payments') is not distinct from (old.data -> 'payments')
     and (new.data -> 'reglementsEnLigne') is not distinct from (old.data -> 'reglementsEnLigne')
     and (new.data -> 'tipXof') is not distinct from (old.data -> 'tipXof')
     and (new.data -> 'pourboiresPoses') is not distinct from (old.data -> 'pourboiresPoses')
     and (new.data -> 'versementsRetires') is not distinct from (old.data -> 'versementsRetires')
     and (new.data -> 'versementsRendus') is not distinct from (old.data -> 'versementsRendus')
     and (new.data -> 'versementsRetenus') is not distinct from (old.data -> 'versementsRetenus')
     and (new.data -> 'doubleEncaissement') is not distinct from (old.data -> 'doubleEncaissement') then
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

    -- ⓪ CE QUE SEULS LE SERVEUR ET LA GARDE ÉCRIVENT NE SE PERD PAS :
    -- les retraits de la direction (l'union, sans doublon), et les marques
    -- d'avant que l'écriture ne porte pas.
    v_retires := case when jsonb_typeof(new.data -> 'versementsRetires') = 'array' then new.data -> 'versementsRetires' else '[]'::jsonb end;
    v_n := 0;
    for v_x in select x from jsonb_array_elements(case when jsonb_typeof(old.data -> 'versementsRetires') = 'array'
                                                        then old.data -> 'versementsRetires' else '[]'::jsonb end)
                                 with ordinality as t(x, o) order by o loop
      if not exists (select 1 from jsonb_array_elements(v_retires) y where y = v_x) then
        v_retires := v_retires || jsonb_build_array(v_x);
        v_n := v_n + 1;
      end if;
    end loop;
    if v_n > 0 then
      v_data := v_data || jsonb_build_object('versementsRetires', v_retires);
    end if;
    foreach v_champ in array array['doubleEncaissement', 'versementsRendus', 'versementsRetenus'] loop
      if (old.data ? v_champ) and not (new.data ? v_champ) then
        v_data := v_data || jsonb_build_object(v_champ, old.data -> v_champ);
      end if;
    end loop;

    -- ① LA TRACE EN LIGNE SE RÉUNIT, par identifiant.
    v_traces := case when jsonb_typeof(new.data -> 'reglementsEnLigne') = 'array' then new.data -> 'reglementsEnLigne' else '[]'::jsonb end;
    select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_traces
      from jsonb_array_elements(v_traces) x where coalesce(x ->> 'id', '') <> '';
    select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_traces_vieilles
      from jsonb_array_elements(case when jsonb_typeof(old.data -> 'reglementsEnLigne') = 'array'
                                     then old.data -> 'reglementsEnLigne' else '[]'::jsonb end) x
     where coalesce(x ->> 'id', '') <> '';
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

    -- ②bis LE RETRAIT TIENT : une clé retirée par la direction (0282), que la
    -- pièce d'avant ne portait plus et que l'écriture ramène, sort de
    -- nouveau ; seule la clé de service la repose.
    select coalesce(array_agg(distinct btrim(x ->> 'id')), array[]::text[]) into v_ids_retires
      from jsonb_array_elements(case when jsonb_typeof(old.data -> 'versementsRetires') = 'array'
                                     then old.data -> 'versementsRetires' else '[]'::jsonb end) x
     where coalesce(btrim(x ->> 'id'), '') <> ''
       and not exists (select 1 from jsonb_array_elements(v_vieux) p where btrim(coalesce(p ->> 'id', '')) = btrim(x ->> 'id'));
    if cardinality(v_ids_retires) > 0 then
      begin
        v_service := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                              nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role';
      exception when others then
        v_service := false;
      end;
    end if;
    if cardinality(v_ids_retires) > 0 and not v_service then
      v_garde := '[]'::jsonb;
      for v_x in select x from jsonb_array_elements(v_neuf) with ordinality as t(x, o) order by o loop
        if btrim(coalesce(v_x ->> 'id', '')) = any(v_ids_retires) then
          v_retenus := v_retenus || jsonb_build_array(v_x);
        else
          v_garde := v_garde || jsonb_build_array(v_x);
        end if;
      end loop;
      if jsonb_array_length(v_retenus) > 0 then
        v_neuf := v_garde;
        v_data := v_data || jsonb_build_object('payments', v_neuf);
        select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_neufs
          from jsonb_array_elements(v_neuf) x where coalesce(x ->> 'id', '') <> '';
        -- Sa trace, si l'écriture la ramène aussi (celle que la pièce d'avant portait reste).
        select coalesce(jsonb_agg(z order by o), '[]'::jsonb) into v_liste
          from jsonb_array_elements(v_traces) with ordinality as t(z, o)
         where not (btrim(coalesce(z ->> 'id', '')) = any(v_ids_retires)
                    and not (coalesce(z ->> 'id', '') = any(v_ids_traces_vieilles)));
        if v_liste is distinct from v_traces then
          v_traces := v_liste;
          v_data := v_data || jsonb_build_object('reglementsEnLigne', v_traces);
          select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_traces
            from jsonb_array_elements(v_traces) x where coalesce(x ->> 'id', '') <> '';
        end if;
      end if;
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

    -- ③bis LE MERCI POSÉ À SON JOUR REVIENT AVEC SA CLÉ (`pourboiresPoses`,
    -- `versementId`, 0297) : la ligne d'avant d'un versement du serveur qui
    -- est sur la pièce écrite, et que l'écriture n'a plus.
    if jsonb_typeof(old.data -> 'pourboiresPoses') = 'array'
       and coalesce(jsonb_typeof(new.data -> 'pourboiresPoses'), 'null') in ('array', 'null') then
      v_poses := case when jsonb_typeof(new.data -> 'pourboiresPoses') = 'array' then new.data -> 'pourboiresPoses' else '[]'::jsonb end;
      select coalesce(array_agg(x ->> 'versementId'), array[]::text[]) into v_ids_poses
        from jsonb_array_elements(v_poses) x where jsonb_typeof(x -> 'versementId') = 'string';
      v_n := 0;
      for v_x in select x from jsonb_array_elements(old.data -> 'pourboiresPoses') with ordinality as t(x, o) order by o loop
        v_cle := case when jsonb_typeof(v_x -> 'versementId') = 'string' then v_x ->> 'versementId' else '' end;
        continue when v_cle = '' or v_cle = any(v_ids_poses) or not (v_cle = any(v_ids_neufs));
        continue when not (btrim(v_cle) ~ '^(kkia|mtn)-' or btrim(v_cle) = any(v_ids_traces));
        v_poses := v_poses || jsonb_build_array(v_x);
        v_ids_poses := v_ids_poses || v_cle;
        v_n := v_n + 1;
      end loop;
      if v_n > 0 then
        v_data := v_data || jsonb_build_object('pourboiresPoses', v_poses);
      end if;
    end if;

    -- ④ LE STATUT SUIT L'ARGENT RENDU, ET L'ARGENT RETENU (jamais une
    -- annulée, jamais un devis).
    if coalesce(v_data ->> 'kind', 'facture') = 'facture'
       and coalesce(v_data ->> 'status', '') <> 'annulée' then
      if jsonb_array_length(v_rendus) > 0
         and coalesce(v_data ->> 'status', '') <> 'payée'
         and public.reste_de_la_piece(v_data) <= 0 then
        v_data := v_data || jsonb_build_object('status', 'payée');
      elsif jsonb_array_length(v_retenus) > 0
         and coalesce(v_data ->> 'status', '') = 'payée'
         and public.reste_de_la_piece(v_data) > 0 then
        v_data := v_data || jsonb_build_object('status', 'envoyée');
      end if;
    end if;

    -- ⑤ CE QUI A ÉTÉ RENDU, OU RETENU, SE NOTE : une entrée par clé, les trente dernières.
    foreach v_champ in array array['versementsRendus', 'versementsRetenus'] loop
      v_liste := case when v_champ = 'versementsRendus' then v_rendus else v_retenus end;
      continue when jsonb_array_length(v_liste) = 0;
      v_notes := case when jsonb_typeof(v_data -> v_champ) = 'array' then v_data -> v_champ else '[]'::jsonb end;
      for v_x in select x from jsonb_array_elements(v_liste) with ordinality as t(x, o) order by o loop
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
      v_data := v_data || jsonb_build_object(v_champ, v_notes);
    end loop;

    -- ⑥ LE DOUBLE ENCAISSEMENT : un versement ajouté (un identifiant ni vide
    -- ni nul) à une facture que ses versements soldaient déjà, et qui la fait
    -- dépasser son total.
    select coalesce(array_agg(x ->> 'id'), array[]::text[]) into v_ids_vieux
      from jsonb_array_elements(v_vieux) x where coalesce(x ->> 'id', '') <> '';
    select count(*), (array_agg(x ->> 'id' order by o))[1] into v_ajoutes, v_ajoute
      from jsonb_array_elements(v_neuf) with ordinality as t(x, o)
     where btrim(coalesce(x ->> 'id', '')) <> '' and not (x ->> 'id' = any(v_ids_vieux));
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
