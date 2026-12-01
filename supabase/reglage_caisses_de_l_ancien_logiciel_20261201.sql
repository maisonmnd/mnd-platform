-- ═══════════════════════════════════════════════════════════════════════════
-- LES DÉPENSES DE L'ANCIEN LOGICIEL SOUS UN SEUL NOM — 1er décembre 2026
--
-- « Option 2, regroupe tout sous Ancien logiciel » (Yéman). L'import de
-- juillet 2026 avait écrit, sur chaque dépense, l'identifiant de la caisse de
-- l'ancien ERP (Firebase) à la place de son nom : « 9a7vogg »,
-- « caisse-especes »… Soixante dépenses de la branche Maison MND portent
-- encore l'un de ces sept codes. Leurs vrais noms sont restés dans l'ancien
-- logiciel ; plutôt que d'inventer une correspondance, elles prennent toutes
-- le nom « Ancien logiciel ».
--
-- AUCUN TIROIR NE BOUGE. Un tiroir compte les dépenses qui portent SON nom ;
-- ces codes ne nommaient aucune caisse, « Ancien logiciel » non plus. Le
-- réglage refuse d'ailleurs de s'écrire si une caisse de ce nom existe.
--
-- LES CODES NE SONT PAS PERDUS. Chaque ligne touchée est d'abord gardée, avec
-- son code, dans une table repli_ (RLS comprise) : le jour où l'on saura
-- quelle caisse était chaque code, la correspondance se refera depuis elle.
-- Rejouable : relancé, il ne trouve plus aucun code et ne change rien (la
-- table de repli, déjà là, garde le premier état).
--
-- Seul le champ « cashbox » change. Les factures et les versements des
-- rendez-vous repris de l'ancien logiciel ne sont pas touchés.
-- ═══════════════════════════════════════════════════════════════════════════

do $garde$
begin
  if exists (select 1 from public.cashboxes where data->>'name' = 'Ancien logiciel') then
    raise exception 'Une caisse s''appelle déjà « Ancien logiciel » : ces dépenses entreraient dans son solde. Rien n''est écrit.';
  end if;
end
$garde$;

create table if not exists public.repli_caisses_ancien_logiciel_20261201 as
  select id, branch_id, data, updated_at
    from public.expenses
   where branch_id = 'br-40r6u6frno'
     and data->>'cashbox' in ('9a7vogg', 'd01rzszemqb9lf7v', 'caisse-especes', 'liof41n', '1mo8euw', '2hf6476wmqb98k8q', 'ja1y92oymqfhqzu1');
alter table public.repli_caisses_ancien_logiciel_20261201 enable row level security;

update public.expenses
   set data = data || jsonb_build_object('cashbox', 'Ancien logiciel')
 where branch_id = 'br-40r6u6frno'
   and data->>'cashbox' in ('9a7vogg', 'd01rzszemqb9lf7v', 'caisse-especes', 'liof41n', '1mo8euw', '2hf6476wmqb98k8q', 'ja1y92oymqfhqzu1');

-- ── Contrôle : soixante dépenses sous « Ancien logiciel », plus aucun code ──
select (select count(*) from public.expenses where data->>'cashbox' = 'Ancien logiciel') as sous_ancien_logiciel,
       (select sum((data->>'amountXof')::numeric) from public.expenses where data->>'cashbox' = 'Ancien logiciel') as total,
       (select count(*) from public.expenses
         where data->>'cashbox' in ('9a7vogg', 'd01rzszemqb9lf7v', 'caisse-especes', 'liof41n', '1mo8euw', '2hf6476wmqb98k8q', 'ja1y92oymqfhqzu1')) as codes_restants,
       (select count(*) from public.repli_caisses_ancien_logiciel_20261201) as gardees_au_repli,
       (select count(distinct data->>'cashbox') from public.repli_caisses_ancien_logiciel_20261201) as codes_au_repli,
       (select count(*) from public.cashboxes where data->>'name' = 'Ancien logiciel') as caisse_de_ce_nom;
