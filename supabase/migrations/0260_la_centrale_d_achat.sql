-- ═══════════════════════════════════════════════════════════════════════════
-- 0260 — LA CENTRALE D'ACHAT (29 novembre 2026)
--
-- « Refaire le module Achat en un système d'achat universel » (Yéman, cahier
-- en neuf points ; maquette HomPkSn9ikP45nGriLZjLm, « construis » le même
-- jour). Sept tables neuves, sur le modèle exact de 0030 : `id`, `branch_id`,
-- `data jsonb`, `updated_at`, et le PERSONNEL SEUL pour tout. Une cliente ne
-- lit jamais un prix d'achat, un devis, un fournisseur ni un scénario.
--
--   achats_categories   l'arbre des catégories et leurs attributs déclarés
--   achats_offres       une offre par fournisseur et par produit (emballage,
--                       prix, devise, minimum, paliers, délai, poids) ;
--                       jamais réécrite : un nouveau prix fait une offre neuve
--   achats_scenarios    les simulations (le panier), leurs frais, leurs taux
--                       figés ; approuvé, un scénario ne se réécrit plus
--   achats_envois       les envois groupés de l'international et leur suivi
--   achats_documents    les catalogues déposés (PDF, tableurs, photos, liens)
--   achats_brouillons   ce que Claude a lu d'un document, champ par champ,
--                       avec sa source ; rien n'entre sans un oui
--   equipements         le matériel acheté en investissement : n° de série,
--                       garantie, entretiens, amortissement
--
-- AUCUNE TABLE EXISTANTE NE BOUGE. Les fiches, fournisseurs et bons gagnent
-- des champs facultatifs dans leur `data` (shared/stock.ts) : aucune colonne,
-- aucune donnée réécrite. Le prix d'achat ne passe jamais dans
-- `catalog_products`, que lit Ma Couronne.
--
-- Le temps réel : les sept tables entrent à la publication `supabase_realtime`
-- (la leçon de 0034 : sans elle, deux postes ne se voient qu'au refetch).
--
-- Rejouable : `if not exists`, `drop policy if exists`. Aucune table `repli_`
-- nécessaire : rien n'est remplacé.
-- ═══════════════════════════════════════════════════════════════════════════

-- ⟨0260⟩
do $$
declare t text;
begin
  foreach t in array array[
    'achats_categories', 'achats_offres', 'achats_scenarios', 'achats_envois',
    'achats_documents', 'achats_brouillons', 'equipements'
  ] loop
    execute format($q$
      create table if not exists public.%I (
        id         text primary key,
        branch_id  text,
        data       jsonb not null,
        updated_at timestamptz not null default now()
      );
    $q$, t);
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists staff_all on public.%I;', t);
    execute format($q$
      create policy staff_all on public.%I for all to authenticated
        using (public.is_staff()) with check (public.is_staff());
    $q$, t);
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I;', t);
    end if;
  end loop;
end $$;

create index if not exists achats_offres_produit_idx      on public.achats_offres ((data->>'produitId'));
create index if not exists achats_offres_fournisseur_idx  on public.achats_offres ((data->>'fournisseurId'));
create index if not exists achats_brouillons_document_idx on public.achats_brouillons ((data->>'documentId'));
create index if not exists achats_envois_scenario_idx     on public.achats_envois ((data->>'scenarioId'));
-- ⟨/0260⟩


-- ── Contrôle : sept tables, la RLS allumée, une règle chacune, au temps réel ──
select c.relname as table_creee,
       c.relrowsecurity as rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as regles,
       exists (select 1 from pg_publication_tables pt
                where pt.pubname = 'supabase_realtime' and pt.schemaname = 'public' and pt.tablename = c.relname) as temps_reel
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('achats_categories','achats_offres','achats_scenarios','achats_envois',
                     'achats_documents','achats_brouillons','equipements')
 order by 1;
