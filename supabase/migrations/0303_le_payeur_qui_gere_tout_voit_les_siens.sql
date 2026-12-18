-- ═══════════════════════════════════════════════════════════════════════════
-- 0303 — LE PAYEUR QUI GÈRE TOUT VOIT LES SIENS (2026-12-18)
--
-- « Sa femme n'a pas de compte. C'est le mari qui gère son compte entièrement.
-- Il ne veut pas que sa femme sache combien il paie. » (Yéman, 18 décembre.)
--
-- `est_ma_tete` (0076) ouvrait à un parent payeur les têtes MINEURES de son
-- foyer, et elles seules : à dix-huit ans, les données appartiennent à la
-- tête. Un mari payeur ne voyait donc rien de sa femme sur Ma Couronne, même
-- en portant son compte. Cette règle n'est pas changée pour un payeur qui se
-- coiffe aussi : sa grande fille, sa sœur, gardent leurs pièces.
--
-- Elle s'élargit pour le payeur QUI NE SE COIFFE PAS (`payeuseSeulement`,
-- 0286) : il porte le compte et règle, c'est tout ; les siens, adultes
-- compris, sont ses têtes. Il lit leurs fiches, leurs rendez-vous, leurs
-- pièces, partout où une règle passe par `est_ma_tete`. L'inverse ne change
-- pas : la tête n'a pas de compte ; si elle en ouvrait un, elle ne verrait
-- que les pièces à SON nom, et jamais celles au nom du payeur (la facture
-- part au payeur depuis le 15 décembre, 0b85cb020).
--
-- LA GARDE DES CASTS (0076) : une comparaison de texte, jamais `::boolean`
-- sur une valeur qui pourrait ne pas en être une ; une erreur dans une
-- politique fermerait la table à tout le monde.
--
-- Rejouable : `create or replace`, mêmes droits qu'en 0076. Retour arrière :
-- rejouer la définition de 0076.
-- ═══════════════════════════════════════════════════════════════════════════

-- ⟨0303⟩
create or replace function public.est_ma_tete(cible text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    -- moi-même, par l'identifiant de ma fiche
    cible = (auth.uid())::text
    -- ou par mon COMPTE, quand ma fiche a été adoptée (0045)
    or exists (
      select 1 from public.clients moi
      where moi.id = cible
        and moi.data->>'authUserId' = (auth.uid())::text
    )
    -- ou un mineur de la famille dont je suis le parent payeur
    or exists (
      select 1
      from public.clients enfant
      join public.families f
        on f.id = enfant.data->>'familyId'
      where enfant.id = cible
        and (
          f.data->>'payerClientId' = (auth.uid())::text
          or exists (
            select 1 from public.clients parent
            where parent.id = f.data->>'payerClientId'
              and parent.data->>'authUserId' = (auth.uid())::text
          )
        )
        and nullif(enfant.data->>'birthday', '') is not null
        and (nullif(enfant.data->>'birthday', ''))::date > (current_date - interval '18 years')
        and coalesce((enfant.data->>'archived')::boolean, false) = false
    )
    -- ou toute tête du foyer dont je suis le payeur QUI NE SE COIFFE PAS (0303)
    or exists (
      select 1
      from public.clients tete
      join public.families f
        on f.id = tete.data->>'familyId'
      join public.clients payeur
        on payeur.id = f.data->>'payerClientId'
      where tete.id = cible
        and tete.id <> payeur.id
        and payeur.data->>'payeuseSeulement' = 'true'
        and (
          payeur.id = (auth.uid())::text
          or payeur.data->>'authUserId' = (auth.uid())::text
        )
        and coalesce(tete.data->>'archived', '') <> 'true'
    );
$$;

revoke all on function public.est_ma_tete(text) from public;
grant execute on function public.est_ma_tete(text) to authenticated;
-- ⟨/0303⟩

select 'est_ma_tete' as fonction, md5(pg_get_functiondef('public.est_ma_tete(text)'::regprocedure)) as empreinte;
