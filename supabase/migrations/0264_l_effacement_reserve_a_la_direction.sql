-- ═══════════════════════════════════════════════════════════════════════════
-- 0264 — L'EFFACEMENT RÉSERVÉ À LA DIRECTION (1er décembre 2026)
--
-- « Réserver l'effacement à la direction, dans la base » (audit du Trône, A4,
-- validé par Yéman). Par la base, tout compte de l'équipe pouvait effacer les
-- fiches clientes, les rendez-vous, les dépenses, les paiements : les gardes
-- ne vivaient que dans le navigateur (`staff_all`, `cli_del`, `own_del` de
-- 0006 : `is_staff()`). Un téléphone d'employée perdu suffisait.
--
-- UNE RÈGLE RESTRICTIVE PAR TABLE GARDÉE, POUR L'EFFACEMENT SEUL. Elle
-- s'ajoute aux règles d'aujourd'hui (une règle restrictive se cumule avec les
-- autres, elle n'en remplace aucune) : LIRE, POSER ET MODIFIER NE BOUGENT
-- PAS, ni pour l'équipe ni pour la cliente, et le banc intérieur le prouve
-- en comparant toutes les règles du schéma avant et après. Même forme que
-- 0231 et 0244.
--
-- QUI EFFACE, APRÈS 0264 :
--   · la direction (`est_direction()` : souverain ou gérant, 0089) ;
--   · la cliente, ce qu'elle effaçait déjà (`est_ma_tete`, ses rendez-vous
--     et ses pièces : la règle le redit pour ne rien lui retirer) ;
--   · l'équipe, dans trois cas que la Maison s'était déjà donnés :
--       - une facture où aucun argent n'est entré (`piece_a_de_l_argent`,
--         0156 ; la facture payée, elle, restait déjà à la souveraine) ;
--       - une dépense encore en attente du oui (31 août : elle n'existe pas
--         dans les comptes, son auteur la retire) ;
--       - ce qu'une main vient de poser : un rendez-vous sans argent, une
--         fiche cliente, pendant TRENTE MINUTES, par le compte qui l'a posé.
--         La base le sait par sa trace (0092, `traces`, écrite par le
--         déclencheur `trace_le_geste`, que personne ne peut écrire à la
--         main) : « Pas de prochain rendez-vous » sur la carte du comptoir,
--         une fiche posée en double, une faute de frappe.
--   · la clé de service (fonctions Edge, tâches de nuit) : elle n'est pas
--     soumise à la RLS, rien ne change pour elle.
--
-- LES TABLES GARDÉES (seize), recopiées de `TABLES_GARDEES`
-- (`src/shared/effacement-de-la-direction-pur.ts`, le banc compare) :
--   clientes : clients, families ;
--   agenda : appointments ;
--   argent qui entre : invoices, payments, tips, credit_movements,
--     cartes_cadeaux, subscribers, entrees_hors_activite ;
--   argent qui sort : expenses, emprunts, avances_remboursements ;
--   tiroirs et coffre : cashboxes, coffre_movements, transferts_caisse.
-- `clotures_caisse`, la paie, les avances et les dossiers étaient déjà
-- réservés (souverain ou direction) : on n'y touche pas.
--
-- UN REFUS NE FAIT PAS D'ERREUR : la base efface zéro ligne, en silence.
-- Le Trône le voit désormais (`sync.ts`, le chemin des suppressions relit
-- ce que la base a gardé) : la ligne revient à sa place et le poste dit
-- « Seule la direction peut supprimer … ». Et l'écran ne commence plus un
-- geste qui efface (un rendez-vous et ses pièces, une fusion de fiches, le
-- partage d'une dépense) quand la base le refuserait.
--
-- L'ORDRE : LE TRÔNE D'ABORD, CE FICHIER ENSUITE. Un Trône d'avant ce jour
-- commencerait un geste en cascade (le rendez-vous emporte ses pièces et
-- son stock) que la base refuserait à moitié ; publié d'abord, le Trône
-- ne le commence plus, et il sait dire un refus.
--
-- Aucune table neuve, aucune donnée ne bouge, aucune table `repli_`
-- nécessaire. Rejouable : `drop … if exists`, `create or replace`. Les
-- règles se posent sous `lock_timeout` : une table tenue par une longue
-- requête fait échouer le fichier entier (rien n'est posé), on le relance.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';


-- ── 0. LES RÈGLES D'AVANT, GARDÉES POUR LE BANC ────────────────────────
-- Le fichier passe en une seule transaction : la table part d'elle-même au
-- commit (on commit drop), et un fichier refusé n'en laisse aucune.
create temp table politiques_avant_0264 on commit drop as
  select tablename::text as tablename, policyname::text as policyname, permissive, cmd,
         roles::text as roles, qual, with_check
    from pg_policies
   where schemaname = 'public' and policyname <> 'effacement_par_la_direction';


-- ── 1. LES DEUX JUGES ──────────────────────────────────────────────────
-- De l'argent est-il entré sur ce rendez-vous ? Le versement de la pièce
-- (0156) ou ce que le rendez-vous a déjà reçu. Les nombres illisibles
-- valent zéro : une erreur dans une règle bloquerait la table entière.
create or replace function public.rdv_a_de_l_argent(d jsonb) returns boolean
language sql immutable set search_path = public as $$
  select public.piece_a_de_l_argent(d)
      or (case when (d ->> 'paidXof') ~ '^-?[0-9]+(\.[0-9]+)?$' then (d ->> 'paidXof')::numeric else 0 end) > 0;
$$;

-- Ce compte a-t-il posé cette ligne il y a moins de trente minutes ? La trace
-- le dit. SECURITY DEFINER : la trace ne se lit que par la direction
-- (`traces_lecture`), la règle la lit pour tous, et ne rend qu'un oui ou un non.
create or replace function public.pose_par_moi_a_l_instant(p_table text, p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
     and exists (
       select 1 from public.traces t
        where t.table_name = p_table
          and t.piece_id = p_id
          and t.operation = 'pose'
          and t.compte = auth.uid()
          and t.fait_le > now() - interval '30 minutes'
     );
$$;
revoke execute on function public.pose_par_moi_a_l_instant(text, text) from public;
grant execute on function public.pose_par_moi_a_l_instant(text, text) to anon, authenticated;


-- ── 2. LA RÈGLE, TABLE PAR TABLE ───────────────────────────────────────
-- ⟨tables-gardees⟩
-- Les clientes.
drop policy if exists effacement_par_la_direction on public.clients;
create policy effacement_par_la_direction on public.clients
  as restrictive for delete to anon, authenticated
  using (public.est_direction() or public.pose_par_moi_a_l_instant('clients', id));

drop policy if exists effacement_par_la_direction on public.families;
create policy effacement_par_la_direction on public.families
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

-- L'agenda : la cliente garde ses rendez-vous, la main efface ce qu'elle vient de poser sans argent.
drop policy if exists effacement_par_la_direction on public.appointments;
create policy effacement_par_la_direction on public.appointments
  as restrictive for delete to anon, authenticated
  using (public.est_direction()
         or public.est_ma_tete(data ->> 'clientId')
         or (public.pose_par_moi_a_l_instant('appointments', id) and not public.rdv_a_de_l_argent(data)));

-- L'argent qui entre : une pièce sans argent reste à l'équipe (0156).
drop policy if exists effacement_par_la_direction on public.invoices;
create policy effacement_par_la_direction on public.invoices
  as restrictive for delete to anon, authenticated
  using (public.est_direction()
         or public.est_ma_tete(data ->> 'clientId')
         or (public.is_staff() and not public.piece_a_de_l_argent(data)));

drop policy if exists effacement_par_la_direction on public.payments;
create policy effacement_par_la_direction on public.payments
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.tips;
create policy effacement_par_la_direction on public.tips
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.credit_movements;
create policy effacement_par_la_direction on public.credit_movements
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.cartes_cadeaux;
create policy effacement_par_la_direction on public.cartes_cadeaux
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.subscribers;
create policy effacement_par_la_direction on public.subscribers
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.entrees_hors_activite;
create policy effacement_par_la_direction on public.entrees_hors_activite
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

-- L'argent qui sort : une dépense en attente du oui reste à l'équipe (31 août).
drop policy if exists effacement_par_la_direction on public.expenses;
create policy effacement_par_la_direction on public.expenses
  as restrictive for delete to anon, authenticated
  using (public.est_direction()
         or (public.is_staff() and coalesce(data -> 'validation' ->> 'etat', '') = 'attente'));

drop policy if exists effacement_par_la_direction on public.emprunts;
create policy effacement_par_la_direction on public.emprunts
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.avances_remboursements;
create policy effacement_par_la_direction on public.avances_remboursements
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

-- Les tiroirs, le coffre (la réserve reste à la souveraine : la règle de 0040 tient toujours), les virements.
drop policy if exists effacement_par_la_direction on public.cashboxes;
create policy effacement_par_la_direction on public.cashboxes
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.coffre_movements;
create policy effacement_par_la_direction on public.coffre_movements
  as restrictive for delete to anon, authenticated
  using (public.est_direction());

drop policy if exists effacement_par_la_direction on public.transferts_caisse;
create policy effacement_par_la_direction on public.transferts_caisse
  as restrictive for delete to anon, authenticated
  using (public.est_direction());
-- ⟨/tables-gardees⟩


-- ── 3. LE BANC INTÉRIEUR ───────────────────────────────────────────────
do $banc$
declare
  gardees text[] := array[
    'clients', 'families', 'appointments', 'invoices', 'payments', 'tips',
    'credit_movements', 'cartes_cadeaux', 'subscribers', 'entrees_hors_activite',
    'expenses', 'emprunts', 'avances_remboursements', 'cashboxes',
    'coffre_movements', 'transferts_caisse'];
  t text;
  n integer;
begin
  -- ① Chaque table gardée porte UNE règle restrictive, pour l'effacement seul, et sa RLS est active.
  foreach t in array gardees loop
    select count(*) into n from pg_policies
     where schemaname = 'public' and tablename = t and policyname = 'effacement_par_la_direction'
       and permissive = 'RESTRICTIVE' and cmd = 'DELETE';
    if n <> 1 then
      raise exception 'BANC 0264 : % n''a pas sa règle restrictive d''effacement', t;
    end if;
    if not exists (select 1 from pg_class c where c.oid = format('public.%I', t)::regclass and c.relrowsecurity) then
      raise exception 'BANC 0264 : la RLS de % est éteinte', t;
    end if;
  end loop;
  select count(*) into n from pg_policies
   where schemaname = 'public' and policyname = 'effacement_par_la_direction';
  if n <> array_length(gardees, 1) then
    raise exception 'BANC 0264 : % règles d''effacement posées, % attendues', n, array_length(gardees, 1);
  end if;

  -- ② Rien d'autre n'a bougé : lire, poser, modifier, et les droits de la cliente.
  if exists (
    (select tablename, policyname, permissive, cmd, roles, qual, with_check from politiques_avant_0264
     except
     select tablename::text, policyname::text, permissive, cmd, roles::text, qual, with_check
       from pg_policies where schemaname = 'public' and policyname <> 'effacement_par_la_direction')
    union all
    (select tablename::text, policyname::text, permissive, cmd, roles::text, qual, with_check
       from pg_policies where schemaname = 'public' and policyname <> 'effacement_par_la_direction'
     except
     select tablename, policyname, permissive, cmd, roles, qual, with_check from politiques_avant_0264)
  ) then
    raise exception 'BANC 0264 : une autre règle que celle de l''effacement a changé';
  end if;

  -- ③ Les juges répondent sans erreur sur des données de travers.
  if public.rdv_a_de_l_argent('{"paidXof":"abc","payments":"x"}'::jsonb)
     or not public.rdv_a_de_l_argent('{"paidXof":5000}'::jsonb)
     or not public.rdv_a_de_l_argent('{"payments":[{"amountXof":2000}]}'::jsonb)
     or public.rdv_a_de_l_argent('{"payments":[{"amountXof":0}]}'::jsonb) then
    raise exception 'BANC 0264 : rdv_a_de_l_argent juge mal';
  end if;
end $banc$;



-- ── 4. CONTRÔLE ────────────────────────────────────────────────────────
-- Une ligne par table gardée : ses règles (la restrictive en dernier) et
-- sa trace (1 : la main efface ce qu'elle vient de poser ; 0 : la direction seule).
select p.tablename,
       string_agg(p.policyname || ' (' || lower(p.cmd)
                  || case when p.permissive = 'RESTRICTIVE' then ', restrictive' else '' end || ')',
                  ', ' order by p.permissive, p.policyname) as politiques,
       (select count(*) from pg_trigger tg
         where tg.tgrelid = format('public.%I', p.tablename)::regclass
           and tg.tgname = 'trace_le_geste' and not tg.tgisinternal) as trace
  from pg_policies p
 where p.schemaname = 'public'
   and p.tablename in ('clients', 'families', 'appointments', 'invoices', 'payments', 'tips',
                       'credit_movements', 'cartes_cadeaux', 'subscribers', 'entrees_hors_activite',
                       'expenses', 'emprunts', 'avances_remboursements', 'cashboxes',
                       'coffre_movements', 'transferts_caisse')
 group by p.tablename
 order by p.tablename;
