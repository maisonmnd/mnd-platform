-- ═══════════════════════════════════════════════════════════════════════════
-- 0290 · LE PONT DES ASSISTANTS · 15 décembre 2026
--
-- Demande de Yéman : « un système où Opale et Onyx s'échangent des
-- informations, pour que tous les changements, modifications, instructions
-- qu'Onyx a pour Opale y parviennent ; un pont d'échange ou de transfert
-- d'information et d'exécution. »
--
--   `assistants_pont` : une ligne par message d'un assistant à un autre. Qui
--   le dépose, pour qui, son genre (information, changement, instruction,
--   question), son objet, son contenu (deux mille caractères au plus, sans
--   guillemets ni numéro : la fonction le filtre), ses faits structurés
--   (jsonb), la cliente par sa clé de numéro, sa fiche ou son rendez-vous, sa
--   priorité, le message auquel il répond (le fil), son statut, le compte
--   rendu de celui qui reçoit, la carte liée quand un oui est attendu, et les
--   heures : déposé, reçu, traité, périme, le dernier retour et quand celui
--   qui a déposé l'a vu (livré exactement une fois dans les deux sens),
--   notifié.
--
--   LA DIRECTION SOUVERAINE LIT tout le pont (Les assistants › Le pont). Elle
--   n'y écrit pas : elle a les consignes (0162). La fonction `assistants-maison`
--   écrit avec la clé service, à la place de l'assistant reconnu par son jeton.
--   Aucune politique d'écriture côté client, aucun effacement.
--
-- PAS DE REALTIME : les tables voisines n'en ont pas ; l'écran relit.
-- Les contraintes `assistants_pont_genre` et `assistants_pont_statut`
-- recopient GENRES_DU_PONT et STATUTS_DU_PONT de src/shared/pont-pur.ts : le
-- banc `verifie-le-pont` tient les listes ensemble.
-- `touch_updated_at` (0001), `is_souverain()` (0003), `assistants` (0149) et
-- `assistants_decisions` (0149) sont passées.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. LE PONT ─────────────────────────────────────────────────────────
create table if not exists public.assistants_pont (
  id            text primary key,
  de            text not null references public.assistants(id),
  pour          text not null references public.assistants(id),
  genre         text not null,
  objet         text not null,
  contenu       text not null,
  faits         jsonb,
  numero_cle    text,
  client_id     text,
  rdv_id        text,
  priorite      text not null default 'normale',
  repond_a      text references public.assistants_pont(id) on delete set null,
  statut        text not null default 'depose',
  compte_rendu  text,
  decision_id   text references public.assistants_decisions(id) on delete set null,
  quand         timestamptz not null default now(),
  recu_le       timestamptz,
  traite_le     timestamptz,
  perime_le     timestamptz,
  retour_le     timestamptz,
  retour_vu_le  timestamptz,
  notifie_le    timestamptz,
  branch_id     text,
  updated_at    timestamptz not null default now(),
  constraint assistants_pont_pas_a_soi check (de <> pour),
  constraint assistants_pont_genre check (genre in ('information', 'changement', 'instruction', 'question')),
  constraint assistants_pont_statut check (statut in ('depose', 'recu', 'en-cours', 'fait', 'refuse', 'question', 'oui-attendu')),
  constraint assistants_pont_priorite check (priorite in ('normale', 'pressee')),
  constraint assistants_pont_objet_court check (length(objet) between 1 and 120),
  constraint assistants_pont_contenu_court check (length(contenu) between 1 and 2000),
  constraint assistants_pont_compte_rendu_court check (compte_rendu is null or length(compte_rendu) <= 1000),
  constraint assistants_pont_faits_objet check (faits is null or jsonb_typeof(faits) = 'object')
);
alter table public.assistants_pont enable row level security;

create index if not exists assistants_pont_pour_idx on public.assistants_pont (pour, statut, quand);
create index if not exists assistants_pont_de_retour_idx on public.assistants_pont (de, retour_vu_le, retour_le);
create index if not exists assistants_pont_quand_idx on public.assistants_pont (quand desc);

drop trigger if exists assistants_pont_touch on public.assistants_pont;
create trigger assistants_pont_touch before update on public.assistants_pont
  for each row execute function public.touch_updated_at();

-- La direction souveraine lit tout le pont (Yéman et Brice voient ce que
-- leurs assistants s'échangent).
drop policy if exists assistants_pont_lire on public.assistants_pont;
create policy assistants_pont_lire on public.assistants_pont for select to authenticated
  using (public.is_souverain());
-- Pas de politique INSERT, UPDATE ni DELETE : la fonction écrit, à la place
-- de l'assistant reconnu par son jeton ; un message du pont ne s'efface pas.


-- ── LE CONTRÔLE ────────────────────────────────────────────────────────
-- Attendu : protégée · 1 politique (lire) sans DELETE · 0 message au départ.
select n, quoi, etat from (
  select 1 as n, 'assistants_pont : RLS' as quoi,
         case when (select relrowsecurity from pg_class where oid = 'public.assistants_pont'::regclass) then 'protégée' else 'OUVERTE' end as etat
  union all
  select 2, 'assistants_pont : politiques (1 attendue : lire ; jamais INSERT, UPDATE ni DELETE côté client)',
         (select count(*) from pg_policies where schemaname = 'public' and tablename = 'assistants_pont')::text
         || case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'assistants_pont' and cmd <> 'SELECT') then ' · ÉCRITURE OUVERTE' else '' end
  union all
  select 3, 'messages au départ',
         (select count(*) from public.assistants_pont)::text
) as controle
order by n;
