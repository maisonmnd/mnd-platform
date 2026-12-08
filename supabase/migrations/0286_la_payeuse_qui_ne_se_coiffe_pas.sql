-- ═══════════════════════════════════════════════════════════════════════════
-- 0286 — LA PAYEUSE QUI NE SE COIFFE PAS N'EST PAS UNE TÊTE (2026-12-08)
--
-- « La maman ne se coiffe pas au salon, juste la maman payeuse » (Yéman).
-- Une fiche de parent payeur marquée `payeuseSeulement` porte le compte Ma
-- Couronne et règle, c'est tout : elle ne compte pas parmi les têtes de son
-- foyer. Le Trône la retire déjà (`nombreDeTetesDuFoyer`, `tetesDuFoyer`) ;
-- Ma Couronne lit le compte des têtes au serveur (0127) : il la retire aussi,
-- sinon les deux annonceraient deux remises (−15 % ici, −10 % là).
--
-- Rejouable : `create or replace`, mêmes droits qu'en 0127.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.nombre_de_tetes_de_mon_foyer()
returns int
language sql
stable
security definer
set search_path = public
as $$
  with moi as (
    select data->>'familyId' as famille from public.clients
     where id = (auth.uid())::text or data->>'authUserId' = (auth.uid())::text
     order by (data->>'authUserId' = (auth.uid())::text) desc
     limit 1
  )
  select coalesce((
    select count(*)::int from public.clients c, moi
     where moi.famille is not null and moi.famille <> ''
       and c.data->>'familyId' = moi.famille
       and coalesce((c.data->>'archived')::boolean, false) = false
       and coalesce((c.data->>'payeuseSeulement')::boolean, false) = false
  ), 0);
$$;

revoke all on function public.nombre_de_tetes_de_mon_foyer() from public;
grant execute on function public.nombre_de_tetes_de_mon_foyer() to authenticated;
