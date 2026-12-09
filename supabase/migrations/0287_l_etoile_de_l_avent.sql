-- ═══════════════════════════════════════════════════════════════════
-- 0287 — L'ÉTOILE DE L'AVENT (9 décembre 2026)
--
-- « La Couronne de l'Avent » : en décembre 2026, chaque cliente accroche sa
-- couronne au sapin et choisit un paquet ; dans quelques-uns, l'Étoile, un
-- cadeau à son nom. Yéman, le 9 décembre : « possible de rendre la carte
-- étoile un message sur WhatsApp et sélectionner les clients qui recevront.
-- Ils devront remplir une adresse de livraison et un créneau horaire. »
--
-- LA FORME DE LA MAISON : (id, branch_id, data jsonb, updated_at). Ce que
-- porte `data` : la fiche (`clientId`), son appel et son prénom figés, son
-- numéro WhatsApp, le cadeau choisi par la Maison, les créneaux proposés,
-- le jeton du lien, la ligne d'envoi qui la porte, puis la réponse de la
-- cliente (`reponse` : retrait ou adresse, créneau, position si donnée),
-- `livreeLe`, `annuleeLe`. CE QUI EST PERSONNEL : un prénom, un numéro, une
-- adresse de livraison et, parfois, une position. La direction efface les
-- Étoiles livrées trente jours après la saison (le Trône le propose).
--
-- QUI ÉCRIT : le personnel (`is_staff()`) crée l'Étoile et note livrée ou
-- annulée ; la réponse de la cliente passe par la fonction Edge
-- `etoile-de-l-avent` (service role, le jeton seul la désigne). AUCUNE
-- politique pour anon ni pour une cliente connectée : la clé publique du
-- site n'y lit ni n'y écrit rien.
--
-- Rejouable : la table, ses index et sa publication ne se posent que s'ils
-- manquent ; les règles et déclencheurs se reposent. Rien d'existant n'est
-- touché. Retour en arrière : `drop table public.etoiles_de_l_avent` (après
-- une table repli_ si des réponses y vivent).
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.etoiles_de_l_avent (
  id         text primary key,
  branch_id  text,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.etoiles_de_l_avent enable row level security;

create index if not exists etoiles_de_l_avent_jeton on public.etoiles_de_l_avent ((data->>'jeton'));
create index if not exists etoiles_de_l_avent_cliente on public.etoiles_de_l_avent ((data->>'clientId'));

drop policy if exists dev_all on public.etoiles_de_l_avent;
drop policy if exists etoiles_de_l_avent_maison on public.etoiles_de_l_avent;

-- Le personnel seul : créer l'Étoile, la lire, noter livrée ou annulée.
create policy etoiles_de_l_avent_maison on public.etoiles_de_l_avent for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
-- Aucune politique pour anon, ni pour une cliente : sa réponse passe par la
-- fonction Edge (service role), jamais par la clé publique du bundle.

-- L'heure de la ligne, et les deux gardes de 0262 (une table née après 0262
-- les pose elle-même) : `a_rien_a_ecrire` en premier, `z_l_heure_ne_bouge_pas`
-- en dernier, `touch_updated_at` entre les deux.
drop trigger if exists etoiles_de_l_avent_touch on public.etoiles_de_l_avent;
create trigger etoiles_de_l_avent_touch before update on public.etoiles_de_l_avent
  for each row execute function public.touch_updated_at();
do $$
begin
  if to_regprocedure('public.a_rien_a_ecrire()') is not null then
    execute 'drop trigger if exists a_rien_a_ecrire on public.etoiles_de_l_avent';
    execute 'create trigger a_rien_a_ecrire before update on public.etoiles_de_l_avent for each row execute function public.a_rien_a_ecrire()';
  end if;
  if to_regprocedure('public.l_heure_ne_bouge_pas()') is not null then
    execute 'drop trigger if exists z_l_heure_ne_bouge_pas on public.etoiles_de_l_avent';
    execute 'create trigger z_l_heure_ne_bouge_pas before update on public.etoiles_de_l_avent for each row execute function public.l_heure_ne_bouge_pas()';
  end if;
end $$;

-- Le temps réel : le Trône voit la réponse de la cliente dès qu'elle arrive.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'etoiles_de_l_avent') then
    execute 'alter publication supabase_realtime add table public.etoiles_de_l_avent';
  end if;
end $$;

-- ── RELECTURE ──────────────────────────────────────────────────────
select
  (select relrowsecurity from pg_class where oid = 'public.etoiles_de_l_avent'::regclass) as rls_allumee,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'etoiles_de_l_avent') as politiques,
  (select string_agg(policyname || ':' || cmd || ':' || array_to_string(roles, ','), ' ; ')
     from pg_policies where schemaname = 'public' and tablename = 'etoiles_de_l_avent') as detail,
  (select string_agg(tgname, ' ; ' order by tgname) from pg_trigger
     where tgrelid = 'public.etoiles_de_l_avent'::regclass and not tgisinternal) as declencheurs,
  (select count(*) from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'etoiles_de_l_avent') as temps_reel,
  (select count(*) from public.etoiles_de_l_avent) as etoiles_en_base;
