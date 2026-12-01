-- ═══════════════════════════════════════════════════════════════════════════
-- LES FACTURES DE L'ANCIEN LOGICIEL SOUS « Ancien logiciel », ET UN DOUBLON
-- RETIRÉ — 1er décembre 2026
--
-- « Oui, même nom pour les factures, et retire le doublon » (Yéman), à la
-- suite de reglage_caisses_de_l_ancien_logiciel_20261201.sql.
--
-- ① DOUZE FACTURES reprises de l'ancien ERP portent, dans leur champ
--    « cashbox », l'identifiant de leur caisse d'alors et non son nom. Elles
--    prennent « Ancien logiciel », comme les dépenses. Aucune caisse ne porte
--    ce nom : aucun tiroir ne bouge (le réglage refuse s'il en existe une).
--    Seul ce champ change. Les VERSEMENTS (`payments`) des factures et des
--    rendez-vous repris ne sont pas touchés.
--
-- ② UNE DÉPENSE EN DOUBLE. Le 23 juillet 2025, la même dépense figure deux
--    fois : saisie à la main dans la caisse Bito (elle reste), et reprise de
--    l'ancien logiciel (elle part). La copie reprise ne s'efface QUE si sa
--    jumelle est toujours là, même jour, même montant : jamais les deux.
--
-- Chaque ligne touchée est d'abord gardée dans une table repli_ (RLS
-- comprise). Rejouable : relancé, il ne trouve plus rien à changer.
-- ═══════════════════════════════════════════════════════════════════════════

do $garde$
begin
  if exists (select 1 from public.cashboxes where data->>'name' = 'Ancien logiciel') then
    raise exception 'Une caisse s''appelle déjà « Ancien logiciel » : ces factures entreraient dans ses comptes. Rien n''est écrit.';
  end if;
end
$garde$;

-- ── ① Les douze factures ──
create table if not exists public.repli_factures_ancien_logiciel_20261201 as
  select id, branch_id, data, updated_at
    from public.invoices
   where branch_id = 'br-40r6u6frno'
     and data->>'cashbox' in ('9a7vogg', 'ja1y92oymqfhqzu1', 'uu5mhlr', 'caisse-especes', 'mobile-money');
alter table public.repli_factures_ancien_logiciel_20261201 enable row level security;

update public.invoices
   set data = data || jsonb_build_object('cashbox', 'Ancien logiciel')
 where branch_id = 'br-40r6u6frno'
   and data->>'cashbox' in ('9a7vogg', 'ja1y92oymqfhqzu1', 'uu5mhlr', 'caisse-especes', 'mobile-money');

-- ── ② La copie reprise du 23 juillet 2025 ──
create table if not exists public.repli_depense_en_double_20261201 as
  select id, branch_id, data, updated_at
    from public.expenses
   where id = 'AijbOMAINBOPhD4CDVCs';
alter table public.repli_depense_en_double_20261201 enable row level security;

delete from public.expenses e
 where e.id = 'AijbOMAINBOPhD4CDVCs'
   and e.branch_id = 'br-40r6u6frno'
   and e.data->>'date' = '2025-07-23'
   and (e.data->>'amountXof')::numeric = 1000000
   and exists (
     select 1 from public.expenses j
      where j.id = '7huim2jbys'
        and j.branch_id = 'br-40r6u6frno'
        and j.data->>'date' = '2025-07-23'
        and (j.data->>'amountXof')::numeric = 1000000
        and j.data->>'cashbox' = 'Caisse Bito');

-- ── Contrôle ──
select (select count(*) from public.invoices where data->>'cashbox' = 'Ancien logiciel') as factures_sous_ancien_logiciel,
       (select count(*) from public.invoices
         where data->>'cashbox' in ('9a7vogg', 'ja1y92oymqfhqzu1', 'uu5mhlr', 'caisse-especes', 'mobile-money')) as codes_restants_sur_les_factures,
       (select count(*) from public.repli_factures_ancien_logiciel_20261201) as factures_au_repli,
       (select count(*) from public.expenses where id = 'AijbOMAINBOPhD4CDVCs') as copie_reprise,
       (select count(*) from public.expenses where id = '7huim2jbys') as jumelle_gardee,
       (select count(*) from public.repli_depense_en_double_20261201) as depense_au_repli,
       (select count(*) from public.expenses where data->>'cashbox' = 'Ancien logiciel') as depenses_sous_ancien_logiciel,
       (select sum((data->>'amountXof')::numeric) from public.expenses where data->>'cashbox' = 'Ancien logiciel') as leur_total,
       (select count(*) from public.cashboxes where data->>'name' = 'Ancien logiciel') as caisse_de_ce_nom;
