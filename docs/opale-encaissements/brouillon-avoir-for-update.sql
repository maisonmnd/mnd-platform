-- BROUILLON, PAS UNE MIGRATION — 25 décembre 2026 (mission Opale, audit 04,
-- recommandation 7). À numéroter (le prochain numéro libre sur toutes les
-- branches, voir docs/REPRENDRE.md) et à relire contre pg_policy et 0015
-- avant de le jouer. Rien de ceci n'a été exécuté nulle part.
--
-- LE TROU : `avoir_solde_suffisant` (0015) lit le solde du porteur puis
-- accepte ou refuse l'écriture. Deux postes qui consomment le même avoir au
-- même instant lisent tous deux un solde suffisant, et le compte passe sous
-- zéro. Depuis le 25 décembre, l'usage d'avoir est idempotent côté Trône
-- (`avecLUsageDAvoir`, identifiant `usage-<pièce>`) : deux écritures de la
-- MÊME pièce ne se produisent plus ; deux pièces différentes, si.
--
-- LE GESTE : poser un verrou conseillé par porteur avant de lire le solde,
-- dans la même transaction que l'insertion. `pg_advisory_xact_lock` se libère
-- avec la transaction ; deux écritures du même porteur se suivent, celles de
-- porteurs différents ne s'attendent pas. Un `select ... for update` ne
-- convient pas ici : il faudrait verrouiller des lignes qui n'existent pas
-- encore (le premier dépôt), et l'agrégat porte sur plusieurs lignes.

create or replace function public.avoir_solde_suffisant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  demande bigint;
  solde   bigint;
begin
  if (new.data ->> 'kind') = 'depot' then
    return new;
  end if;
  demande := (new.data ->> 'amountXof')::bigint;
  if demande is null or demande <= 0 then
    raise exception 'Un usage d''avoir porte un montant strictement positif.';
  end if;

  -- LE VERROU DU PORTEUR : une clé stable par (holderType, holderId), tenue
  -- jusqu'à la fin de la transaction. Deux usages du même avoir se suivent.
  perform pg_advisory_xact_lock(
    hashtext(coalesce(new.data ->> 'holderType', '') || '|' || coalesce(new.data ->> 'holderId', ''))
  );

  select coalesce(sum(
           case m.data ->> 'kind'
             when 'depot' then  (m.data ->> 'amountXof')::bigint
             else              -(m.data ->> 'amountXof')::bigint
           end), 0)
    into solde
  from public.credit_movements m
  where m.data ->> 'holderType' = new.data ->> 'holderType'
    and m.data ->> 'holderId'   = new.data ->> 'holderId'
    and m.id <> new.id;

  if demande > solde then
    raise exception
      'Avoir insuffisant : le solde de ce compte est de % F, l''écriture en demande % F.',
      solde, demande;
  end if;
  return new;
end $$;

-- Le déclencheur de 0015 reste tel quel : il appelle la fonction par son nom.
-- Contrôle après la pose : deux insertions concurrentes d'usage sur le même
-- porteur (deux sessions psql, `begin; insert ...;` sans `commit` dans la
-- première) : la seconde attend, puis refuse si le solde ne suffit plus.

-- UNICITÉ D'UN USAGE PAR PIÈCE (audit 01, §2.2) : à poser en même temps, pour
-- que deux postes ne débitent pas deux fois la même facture. Index partiel
-- sur le jsonb ; les lignes historiques sans `invoiceId` ne sont pas touchées.
-- create unique index if not exists credit_movements_un_usage_par_piece
--   on public.credit_movements ((data ->> 'invoiceId'))
--   where (data ->> 'kind') = 'usage' and (data ->> 'invoiceId') is not null;
-- À relire d'abord : `select data->>'invoiceId', count(*) from public.credit_movements
--   where data->>'kind' = 'usage' and data->>'invoiceId' is not null group by 1 having count(*) > 1;`
-- Un doublon historique ferait échouer la pose de l'index : le trancher avant.
