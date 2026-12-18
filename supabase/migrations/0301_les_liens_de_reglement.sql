-- ═══════════════════════════════════════════════════════════════════════════
-- 0301 · LES LIENS DE RÈGLEMENT · 17 décembre 2026
--
-- Les Portes du paiement, vague E (L03 : toute pièce a son lien « Régler »,
-- avec ou sans rendez-vous ; L02 : les relances le portent).
--
-- Jusqu'ici, le jeton d'une page « Régler » vivait dans le rendez-vous
-- (`appointments.data.lienDeReglement`, `lienDuFoyer`) : une facture sans
-- rendez-vous n'avait pas de page, et une seconde facture du même rendez-vous
-- ouvrait la page sur la première. Cette table donne leur lien aux autres :
--
--   `liens_de_reglement` : une ligne par lien.
--     · `jeton` : les 14 signes de la page (l'alphabet des jetons, sans 0, 1,
--       i, l, o) ; la clé. Il se tire au seul serveur (terminer-et-regler,
--       action `lien`) et se lit par regler-la-seance (la quatrième porte).
--     · `porte` : « piece » (une facture, cette vague) ou « point » (le point
--       financier d'une cliente, la vague F, qui n'aura pas besoin d'une
--       autre migration) ; `cible` : l'identifiant de la pièce, ou de la
--       fiche.
--     · `tapgo` : le Tap & Go proposé à côté (le reste qu'il compose, son
--       paramètre, son total), tant qu'il vaut ; `montant_xof` : le reste au
--       moment du lien, pour mémoire (la page relit toujours la pièce).
--     · `anciens`, `remplace_par` : un jeton d'avant, ou remplacé, mène au
--       vivant ; un seul lien VIVANT par cible et par porte.
--     · `data` : l'envoi, l'ouverture, le règlement (`envoyeLe`,
--       `ouvertLe`, `payeLe`) ; `cree_par` : qui l'a demandé (« service »,
--       ou l'identifiant d'un compte de l'équipe).
--
-- CE QUE LA BASE PORTE DÉJÀ (relu au catalogue avant d'écrire, 17 décembre
-- 2026) : aucune table de ce nom ; `public.is_staff()` (security definer,
-- `staff.user_id = auth.uid()`) ; `public.touch_updated_at()`. Aucune
-- fonction n'est remplacée ici : pas de garde d'empreinte.
--
-- DROITS : la clé de service seule écrit (les fonctions Edge). L'équipe lit
-- (`is_staff()`), personne d'autre : un jeton est une clé de paiement, une
-- cliente n'a rien à lire ici (sa page passe par la fonction). Ni `anon` ni
-- `authenticated` n'écrivent.
--
-- AUCUNE DONNÉE TOUCHÉE : la table naît vide. Rejouable (`if not exists`,
-- `drop policy if exists`). L'essai sur de vraies écritures, annulées :
-- supabase/essai_0301_a_blanc.sql, À JOUER AVANT ce fichier (il le porte à
-- l'identique). Le banc du dépôt : scripts/verifie-le-lien-d-une-piece.mjs.
--
-- RETOUR ARRIÈRE : JAMAIS SUPPRIMER LA TABLE (contre-relecture du 18
-- décembre 2026, M4). Elle seule relie un jeton à sa pièce : un paiement
-- reçu par un lien (`payments`, référence `reg-lien-<jeton>`) que la relève
-- n'a pas encore posé ne retrouverait plus sa pièce, et chaque lien déjà
-- envoyé deviendrait introuvable. Vide ou pleine, elle ne gêne aucune
-- fonction d'avant (aucune ne la lit) : le retour arrière se fait par les
-- fonctions seules. Avant de rendre regler-la-seance à une version qui ne
-- connaît pas `reg-lien-`, la requête de docs/REPRENDRE.md (vague E) liste
-- les paiements de lien qu'aucune pièce ne porte encore.
-- ═══════════════════════════════════════════════════════════════════════════

set local lock_timeout = '5s';

-- ⟨0301⟩
create table if not exists public.liens_de_reglement (
  jeton        text primary key,
  porte        text not null,
  cible        text not null,
  branch_id    text,
  montant_xof  integer,
  tapgo        jsonb,
  anciens      text[] not null default '{}',
  remplace_par text,
  cree_le      timestamptz not null default now(),
  cree_par     text,
  data         jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now(),
  constraint liens_de_reglement_jeton_lisible check (jeton ~ '^[23456789abcdefghjkmnpqrstuvwxyz]{14}$'),
  constraint liens_de_reglement_porte_connue check (porte in ('piece', 'point')),
  constraint liens_de_reglement_cible_lisible check (length(cible) between 1 and 200),
  constraint liens_de_reglement_montant_positif check (montant_xof is null or montant_xof >= 0),
  constraint liens_de_reglement_tapgo_objet check (tapgo is null or jsonb_typeof(tapgo) = 'object'),
  constraint liens_de_reglement_data_objet check (jsonb_typeof(data) = 'object'),
  constraint liens_de_reglement_remplace_un_autre check (remplace_par is null or remplace_par <> jeton)
);

-- Un seul lien VIVANT par cible et par porte : deux appels en même temps
-- n'en tirent jamais deux (le second relit le premier).
create unique index if not exists liens_de_reglement_un_vivant
  on public.liens_de_reglement (porte, cible) where remplace_par is null;
-- Un jeton d'avant se retrouve (`anciens @> array[jeton]`).
create index if not exists liens_de_reglement_anciens
  on public.liens_de_reglement using gin (anciens);

drop trigger if exists liens_de_reglement_touch on public.liens_de_reglement;
create trigger liens_de_reglement_touch
  before update on public.liens_de_reglement
  for each row execute function public.touch_updated_at();

alter table public.liens_de_reglement enable row level security;
revoke all on public.liens_de_reglement from public, anon, authenticated;
grant select on public.liens_de_reglement to authenticated;
grant all on public.liens_de_reglement to service_role;

drop policy if exists liens_de_reglement_lecture on public.liens_de_reglement;
create policy liens_de_reglement_lecture on public.liens_de_reglement
  for select to authenticated using (public.is_staff());
-- ⟨/0301⟩

-- Le contrôle, rendu à la mise en ligne : la table, ses droits, sa règle.
select
  to_regclass('public.liens_de_reglement') is not null as table_posee,
  (select relrowsecurity from pg_class where oid = 'public.liens_de_reglement'::regclass) as rls,
  has_table_privilege('anon', 'public.liens_de_reglement', 'select') as anon_lit,
  has_table_privilege('authenticated', 'public.liens_de_reglement', 'insert') as equipe_ecrit,
  has_table_privilege('service_role', 'public.liens_de_reglement', 'insert') as service_ecrit,
  (select count(*) from pg_policy where polrelid = 'public.liens_de_reglement'::regclass) as regles,
  (select count(*) from pg_indexes where schemaname = 'public' and tablename = 'liens_de_reglement') as index,
  exists (select 1 from pg_trigger where tgrelid = 'public.liens_de_reglement'::regclass
           and tgname = 'liens_de_reglement_touch' and not tgisinternal) as declencheur,
  current_setting('lock_timeout') as lock_timeout;
