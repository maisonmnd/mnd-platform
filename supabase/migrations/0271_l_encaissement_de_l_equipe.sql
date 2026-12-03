-- ══════════════════════════════════════════════════════════════════
-- 0271 · L'ENCAISSEMENT PAR L'ÉQUIPE · 3 décembre 2026
--
-- Lot 3 des demandes de l'équipe à Opale. « Awa 22000F espèces dont 2000
-- pourboire, fini à 11h15 » : un membre de l'équipe écrit au numéro de la
-- Maison ; Opale retrouve le rendez-vous du jour, envoie un récapitulatif
-- avec Confirmer et Corriger, puis la Maison inscrit.
--
-- CE QU'IL POSE :
--   · la table `encaissements_de_l_equipe` : une déclaration par message,
--     une seule OUVERTE par rendez-vous. Ses états, dans l'ordre :
--     a-preparer (la pièce attend un poste du Trône), prepare (la pièce
--     écrite, son reste lu), a-confirmer (le récapitulatif parti), puis
--     a-poser-le-geste et geste-pose (une remise, lot 3c), et enfin inscrit,
--     a-remettre, annule ou expire. Le personnel LIT ; personne de l'équipe
--     n'écrit directement : whatsapp-automate écrit par la clé de service, le
--     poste n'avance l'état que par les trois fonctions ci-dessous ;
--   · `reserve_l_encaissement(id)` : un seul poste prépare ; s'il se tait,
--     un autre reprend après 90 secondes (comme la pièce de « J'ai terminé ») ;
--   · `prepare_l_encaissement(id, pièce, reste)` et
--     `geste_pose_sur_l_encaissement(id, reste)` : le poste dit la pièce
--     écrite et son reste, sous condition d'état et de réservation ;
--   · un déclencheur APRÈS le changement d'état : à `prepare` ou
--     `geste-pose`, il appelle whatsapp-automate
--     ({ geste: 'encaissement-equipe', id }), qui envoie le récapitulatif.
--     Jamais une écriture refusée pour un message (le modèle de 0270) ;
--   · `tpe_especes` gagne `source` (tpe ou whatsapp), `moyen` (espèces, ou
--     MoMo reçu sur le numéro de l'employé) et `pourboire_xof` : les espèces
--     déclarées sur WhatsApp sont « à remettre par <prénom> », et la
--     direction les encaisse au TPE de poche comme les autres.
--
-- RIEN NE S'ÉCRIT SUR LA LIGNE DU RENDEZ-VOUS avant l'inscription finale (le
-- 14 novembre, une marque du caissier a fait perdre un encaissement).
--
-- `appelle_fonction_edge(nom, corps)` vient de 0069. Rejouable.
-- ══════════════════════════════════════════════════════════════════

create table if not exists public.encaissements_de_l_equipe (
  id            text primary key,                 -- 'enc-<rendez-vous>-<instant>'
  branch_id     text,
  rdv_id        text not null,
  staff_id      text not null,                    -- qui a écrit (le tiroir « équipe » de tete_du_numero)
  numero        text not null,                    -- son numéro WhatsApp, où part le récapitulatif
  data          jsonb not null default '{}'::jsonb,
  etat          text not null default 'a-preparer'
                check (etat in ('a-preparer', 'prepare', 'a-confirmer', 'a-poser-le-geste', 'geste-pose',
                                'inscrit', 'a-remettre', 'annule', 'expire')),
  piece_id      text,
  reste_vu_xof  integer,
  reserve_le    timestamptz,
  cree_le       timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists encaissements_de_l_equipe_un_ouvert
  on public.encaissements_de_l_equipe (rdv_id)
  where etat in ('a-preparer', 'prepare', 'a-confirmer', 'a-poser-le-geste', 'geste-pose');
create index if not exists encaissements_de_l_equipe_a_preparer
  on public.encaissements_de_l_equipe (etat)
  where etat in ('a-preparer', 'a-poser-le-geste');

alter table public.encaissements_de_l_equipe enable row level security;
drop policy if exists equipe_lit on public.encaissements_de_l_equipe;
create policy equipe_lit on public.encaissements_de_l_equipe for select to authenticated
  using (public.is_staff());
revoke insert, update, delete on public.encaissements_de_l_equipe from anon, authenticated;

-- ── Le poste réserve la préparation (une seule à la fois, reprise après 90 s).
create or replace function public.reserve_l_encaissement(p_id text)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  if not coalesce(public.is_staff(), false) then
    raise exception 'réservé au personnel' using errcode = '42501';
  end if;
  update public.encaissements_de_l_equipe
     set reserve_le = now(), updated_at = now()
   where id = p_id
     and etat in ('a-preparer', 'a-poser-le-geste')
     and (reserve_le is null or reserve_le < now() - interval '90 seconds');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ── Le poste a écrit la pièce : son identifiant et son reste. Une pièce
--    absente se dit avec un reste nul (rien à régler : couvert ou offert).
create or replace function public.prepare_l_encaissement(p_id text, p_piece_id text, p_reste_xof integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  if not coalesce(public.is_staff(), false) then
    raise exception 'réservé au personnel' using errcode = '42501';
  end if;
  if p_reste_xof is null or p_reste_xof < 0
     or (p_reste_xof > 0 and coalesce(btrim(p_piece_id), '') = '') then
    raise exception 'pièce ou reste illisible' using errcode = '22023';
  end if;
  update public.encaissements_de_l_equipe
     set etat = 'prepare', piece_id = nullif(btrim(coalesce(p_piece_id, '')), ''), reste_vu_xof = p_reste_xof,
         reserve_le = null, updated_at = now()
   where id = p_id and etat = 'a-preparer' and reserve_le is not null;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ── Lot 3c : le poste a posé la remise confirmée ; le reste qui en sort.
create or replace function public.geste_pose_sur_l_encaissement(p_id text, p_reste_xof integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  if not coalesce(public.is_staff(), false) then
    raise exception 'réservé au personnel' using errcode = '42501';
  end if;
  if p_reste_xof is null or p_reste_xof < 0 then
    raise exception 'reste illisible' using errcode = '22023';
  end if;
  update public.encaissements_de_l_equipe
     set etat = 'geste-pose', reste_vu_xof = p_reste_xof, reserve_le = null, updated_at = now()
   where id = p_id and etat = 'a-poser-le-geste' and reserve_le is not null;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke execute on function public.reserve_l_encaissement(text) from public, anon;
revoke execute on function public.prepare_l_encaissement(text, text, integer) from public, anon;
revoke execute on function public.geste_pose_sur_l_encaissement(text, integer) from public, anon;
grant execute on function public.reserve_l_encaissement(text) to authenticated, service_role;
grant execute on function public.prepare_l_encaissement(text, text, integer) to authenticated, service_role;
grant execute on function public.geste_pose_sur_l_encaissement(text, integer) to authenticated, service_role;

-- ── La pièce prête (ou le geste posé) : whatsapp-automate envoie le récapitulatif.
create or replace function public.encaissement_de_l_equipe_avance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if new.etat is distinct from old.etat and new.etat in ('prepare', 'geste-pose') then
      perform public.appelle_fonction_edge('whatsapp-automate', jsonb_build_object('geste', 'encaissement-equipe', 'id', new.id));
    end if;
  exception when others then
    raise warning 'encaissement % : le récapitulatif ne part pas (%)', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke execute on function public.encaissement_de_l_equipe_avance() from public, anon, authenticated;

drop trigger if exists encaissement_de_l_equipe_avance on public.encaissements_de_l_equipe;
create trigger encaissement_de_l_equipe_avance
  after update of etat on public.encaissements_de_l_equipe
  for each row execute function public.encaissement_de_l_equipe_avance();

-- ── Le temps réel : le poste voit une déclaration arriver.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'encaissements_de_l_equipe') then
    execute 'alter publication supabase_realtime add table public.encaissements_de_l_equipe';
  end if;
end $$;

-- ── Les espèces déclarées sur WhatsApp, au TPE de poche.
alter table public.tpe_especes add column if not exists source text not null default 'tpe';
alter table public.tpe_especes add column if not exists moyen text;
alter table public.tpe_especes add column if not exists pourboire_xof integer not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tpe_especes_source_connue') then
    alter table public.tpe_especes add constraint tpe_especes_source_connue check (source in ('tpe', 'whatsapp'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tpe_especes_moyen_connu') then
    alter table public.tpe_especes add constraint tpe_especes_moyen_connu check (moyen is null or moyen in ('especes', 'mtn-employe'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tpe_especes_pourboire_positif') then
    alter table public.tpe_especes add constraint tpe_especes_pourboire_positif check (pourboire_xof >= 0);
  end if;
end $$;

select 'encaissements_de_l_equipe prête' as etat,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'tpe_especes' and column_name in ('source', 'moyen', 'pourboire_xof')) as colonnes_tpe_especes,
       (select count(*) from pg_trigger where tgname = 'encaissement_de_l_equipe_avance') as declencheur;
