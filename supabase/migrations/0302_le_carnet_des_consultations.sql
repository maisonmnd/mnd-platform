-- ═══════════════════════════════════════════════════════════════════
-- 0302 — LE CARNET DES CONSULTATIONS (18 décembre 2026, Rubis, lot 2c)
--
-- La Consultation du Trône (Rubis) ne vivait que sur le poste qui la menait :
-- un second poste ne la voyait pas, et créait un second devis ; la
-- consultation suivante repartait de rien. Cette table garde UNE LIGNE PAR
-- TÊTE ET PAR JOUR (id `cr-<fiche>-<AAAA-MM-JJ>`), écrite par le Trône pendant
-- la consultation.
--
-- LA FORME DE LA MAISON : (id, branch_id, data jsonb, updated_at). Ce que
-- porte `data` : la fiche (`clientId`), le jour, l'état de l'écran de Rubis
-- (ses réponses, ses choix, ses prix), ce que la consultation a écrit (les
-- identifiants et numéros de son devis, de son bilan, de sa séance), le nom
-- du bilan, qui l'a menée, quand elle a commencé et changé. CE QUI EST
-- PERSONNEL : les réponses de la cliente (son lavage, son cuir chevelu, ses
-- sensibilités) et son mot. Ni numéro ni adresse : ils restent sur sa fiche.
--
-- QUI ÉCRIT ET LIT : le personnel seul (`is_staff()`). AUCUNE politique pour
-- anon ni pour une cliente connectée : la clé publique du site n'y lit ni
-- n'y écrit rien. Aucune fonction Edge n'y touche.
--
-- Rejouable : la table, ses index et sa publication ne se posent que s'ils
-- manquent ; les règles et déclencheurs se reposent. Rien d'existant n'est
-- touché. Retour en arrière : `drop table public.consultations_rubis` (le
-- Trône garde alors chaque consultation sur son poste, comme avant).
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.consultations_rubis (
  id         text primary key,
  branch_id  text,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.consultations_rubis enable row level security;

create index if not exists consultations_rubis_cliente on public.consultations_rubis ((data->>'clientId'));
create index if not exists consultations_rubis_jour on public.consultations_rubis ((data->>'jour'));

drop policy if exists dev_all on public.consultations_rubis;
drop policy if exists consultations_rubis_maison on public.consultations_rubis;

-- Le personnel seul : écrire la consultation, la reprendre, la relire.
create policy consultations_rubis_maison on public.consultations_rubis for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
-- Aucune politique pour anon, ni pour une cliente.

-- L'heure de la ligne, et les deux gardes de 0262 (une table née après 0262
-- les pose elle-même) : `a_rien_a_ecrire` en premier, `z_l_heure_ne_bouge_pas`
-- en dernier, `touch_updated_at` entre les deux.
drop trigger if exists consultations_rubis_touch on public.consultations_rubis;
create trigger consultations_rubis_touch before update on public.consultations_rubis
  for each row execute function public.touch_updated_at();
do $$
begin
  if to_regprocedure('public.a_rien_a_ecrire()') is not null then
    execute 'drop trigger if exists a_rien_a_ecrire on public.consultations_rubis';
    execute 'create trigger a_rien_a_ecrire before update on public.consultations_rubis for each row execute function public.a_rien_a_ecrire()';
  end if;
  if to_regprocedure('public.l_heure_ne_bouge_pas()') is not null then
    execute 'drop trigger if exists z_l_heure_ne_bouge_pas on public.consultations_rubis';
    execute 'create trigger z_l_heure_ne_bouge_pas before update on public.consultations_rubis for each row execute function public.l_heure_ne_bouge_pas()';
  end if;
end $$;

-- Le temps réel : un second poste voit la consultation avancer.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'consultations_rubis') then
    execute 'alter publication supabase_realtime add table public.consultations_rubis';
  end if;
end $$;

-- ── RELECTURE ──────────────────────────────────────────────────────
select
  (select relrowsecurity from pg_class where oid = 'public.consultations_rubis'::regclass) as rls_allumee,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'consultations_rubis') as politiques,
  (select string_agg(policyname || ':' || cmd || ':' || array_to_string(roles, ','), ' ; ')
     from pg_policies where schemaname = 'public' and tablename = 'consultations_rubis') as detail,
  (select string_agg(tgname, ' ; ' order by tgname) from pg_trigger
     where tgrelid = 'public.consultations_rubis'::regclass and not tgisinternal) as declencheurs,
  (select count(*) from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'consultations_rubis') as temps_reel,
  (select count(*) from public.consultations_rubis) as consultations_en_base;
