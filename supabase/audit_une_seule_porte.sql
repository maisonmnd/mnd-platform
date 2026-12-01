-- ═══════════════════════════════════════════════════════════════════
-- AUDIT DE « UNE SEULE PORTE » (A6, 1er décembre 2026) — LECTURE SEULE :
-- n'écrit rien, ne crée rien, ne supprime rien ; des nombres seulement,
-- aucun nom. Relançable autant qu'on veut, avant comme après 0266.
--
-- CE QUE LE REGISTRE DES ENCAISSEMENTS COMPTAIT DEUX FOIS avant A6 : les
-- transactions KkiaPay du registre `payments` qu'une pièce ou un
-- rendez-vous porte déjà (le TPE rangé par sa référence, sous ses deux
-- formes ; l'autre montant d'un TPE de poche ; le foyer ; le rendez-vous
-- réglé d'avance). Et ce qui ne paraissait nulle part : les paiements sans
-- maison ni cible. Puis, après 0266, ce que la base a rangé « à rapprocher ».
-- ═══════════════════════════════════════════════════════════════════
with portees as (
  select substr(v ->> 'id', 6) as tx, i.id as piece
    from public.invoices i, jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) v
   where v ->> 'id' like 'kkia-%'
  union all
  select v -> 'trace' -> 'kkiapay' ->> 'ref', i.id
    from public.invoices i, jsonb_array_elements(case when jsonb_typeof(i.data -> 'payments') = 'array' then i.data -> 'payments' else '[]'::jsonb end) v
   where coalesce(v -> 'trace' -> 'kkiapay' ->> 'ref', '') <> ''
  union all
  select substr(v ->> 'id', 6), null
    from public.appointments a, jsonb_array_elements(case when jsonb_typeof(a.data -> 'payments') = 'array' then a.data -> 'payments' else '[]'::jsonb end) v
   where v ->> 'id' like 'kkia-%' and coalesce(v ->> 'invoiceId', '') = ''
)
select
  count(*) filter (where p.data ->> 'status' = 'success') as transactions,
  count(*) filter (where coalesce(p.data ->> 'partnerId', '') = '' and exists (
    select 1 from portees x where x.tx in (p.id, 'rcp_' || p.id, regexp_replace(p.id, '^rcp_', '')))) as tpe_comptes_deux_fois,
  count(*) filter (where p.data ->> 'partnerId' like 'tpa-%' and exists (select 1 from portees x where x.tx = p.id)) as autres_montants_deux_fois,
  count(*) filter (where p.data ->> 'partnerId' like 'reg-foyer-%' and exists (select 1 from portees x where x.tx like p.id || '-%')) as foyers_deux_fois,
  count(*) filter (where p.data ->> 'partnerId' like 'reg-%' and p.data ->> 'partnerId' not like 'reg-foyer-%'
                     and exists (select 1 from portees x where x.tx = p.id and x.piece is null)) as avances_deux_fois,
  count(*) filter (where coalesce(p.branch_id, '') = '' and coalesce(p.data ->> 'partnerId', '') = '' and coalesce(p.data ->> 'cibleVisee', '') = '') as sans_maison,
  count(*) filter (where p.data ? 'aRapprocher') as a_rapprocher,
  coalesce(sum((p.data ->> 'aRapprocherXof')::numeric) filter (where (p.data ->> 'aRapprocherXof') ~ '^[0-9]+(\.[0-9]+)?$'), 0) as a_rapprocher_xof
from public.payments p;
