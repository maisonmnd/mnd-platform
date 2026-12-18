-- ═══ LA MAMAN QUI RÈGLE, SUR LA FICHE DE SA FILLE — 18 décembre 2026 ═══
-- Yéman : mettre sur la fiche d'une cliente (MND-5M7N) le nom de sa maman,
-- qui règle pour elle. Le numéro de cette fiche est celui de la maman : tous
-- les messages qui en viennent portent son profil WhatsApp.
--
-- La marche du Trône pour un tiers qui règle (8 et 15 décembre 2026), faite
-- ici comme l'écran la fait :
--   1. la maman a SA fiche (sv8mfo371y), au numéro de la fiche de sa fille,
--      comme les fiches payeuses créées à l'écran : « Ne sait plus », pas de
--      nouvelles WhatsApp (accord non recueilli), de passage, et la puce
--      « règle pour les siens, ne se coiffe pas » (`payeuseSeulement`) :
--      sans elle, le foyer compterait deux têtes et une remise de 10 %
--      s'ajouterait d'elle-même aux prix de la fille ;
--   2. un compte famille (fam-5ujlun3724), la maman ★ payeuse, la fille
--      membre : la fiche de la fille dit « … règle pour elle », et ses
--      factures partent au nom de la maman ;
--   3. sur la fiche de la fille, son numéro est nommé « Maman » (`phoneNom`).
--
-- AUCUN NOM NI NUMÉRO DANS CE FICHIER (dépôt public). Le nom de la maman est
-- celui que porte son profil WhatsApp, lu dans `messages_wa` au numéro de la
-- fiche ; une empreinte (md5 du nom en minuscules) le vérifie avant toute
-- écriture. Le numéro est recopié de la fiche de la fille.
--
-- Une table `repli_` garde d'abord la fiche de la fille telle qu'elle était
-- (RLS activée). Rejouable : une seconde passe n'écrit rien. Retour en
-- arrière : remettre `data` de MND-5M7N depuis le repli, puis retirer la
-- fiche sv8mfo371y et le compte fam-5ujlun3724 (après une table repli_).

do $$
declare
  n integer;
  profil text;
begin
  if not exists (select 1 from public.clients where id = 'MND-5M7N' and coalesce(data->>'phone', '') <> '') then
    raise exception 'réglage arrêté : la fiche MND-5M7N manque, ou n''a pas de numéro';
  end if;
  if exists (select 1 from public.clients where id = 'MND-5M7N'
               and coalesce(data->>'familyId', '') not in ('', 'fam-5ujlun3724')) then
    raise exception 'réglage arrêté : la fiche MND-5M7N est déjà dans un autre compte famille';
  end if;
  select count(distinct lower(trim(m.data->>'nomProfil'))), min(lower(trim(m.data->>'nomProfil')))
    into n, profil
    from public.messages_wa m, public.clients c
   where c.id = 'MND-5M7N'
     and m.data->>'sens' = 'entrant'
     and coalesce(m.data->>'nomProfil', '') <> ''
     and right(regexp_replace(m.data->>'numero', '\D', '', 'g'), 8) = right(regexp_replace(c.data->>'phone', '\D', '', 'g'), 8);
  if n <> 1 or md5(profil) <> 'ec6bd81c649854cbb2351c03dd648c83' then
    raise exception 'réglage arrêté : le profil WhatsApp du numéro n''est pas celui attendu (% nom(s))', n;
  end if;
end $$;

create table if not exists public.repli_payeuse_mnd_5m7n_20261218 as
  select id, branch_id, data, updated_at, now() as replie_le
    from public.clients
   where id = 'MND-5M7N';
alter table public.repli_payeuse_mnd_5m7n_20261218 enable row level security;

-- 1. Sa fiche.
insert into public.clients (id, branch_id, data, updated_at)
select 'sv8mfo371y', c.branch_id, jsonb_build_object(
         'id', 'sv8mfo371y',
         'branchId', c.data->>'branchId',
         'civilite', 'madame',
         'name', (select trim(m.data->>'nomProfil')
                    from public.messages_wa m
                   where m.data->>'sens' = 'entrant'
                     and coalesce(m.data->>'nomProfil', '') <> ''
                     and right(regexp_replace(m.data->>'numero', '\D', '', 'g'), 8) = right(regexp_replace(c.data->>'phone', '\D', '', 'g'), 8)
                   order by m.data->>'quand' desc
                   limit 1),
         'phone', c.data->>'phone',
         'city', '',
         'persona', 'p-initie',
         'since', '2026-12-18',
         'photo', null,
         'segments', '[]'::jsonb,
         'priceCoef', 1,
         'loyaltyPoints', 0,
         'diaspora', false,
         'dePassage', true,
         'futDePassage', true,
         'connuePar', 'ne-sait-plus',
         'connueParLe', '2026-12-18',
         'nouvelles', jsonb_build_object('oui', false, 'le', '2026-12-18', 'par', 'comptoir'),
         'familyId', 'fam-5ujlun3724',
         'payeuseSeulement', true),
       now()
  from public.clients c
 where c.id = 'MND-5M7N'
on conflict (id) do nothing;

-- 2. Le compte famille, nommé du nom de la payeuse (comme `assureFamilleDuParent`).
insert into public.families (id, branch_id, data, updated_at)
select 'fam-5ujlun3724', p.branch_id, jsonb_build_object(
         'id', 'fam-5ujlun3724',
         'branchId', p.data->>'branchId',
         'name', 'Famille ' || (regexp_split_to_array(trim(p.data->>'name'), '\s+'))[array_length(regexp_split_to_array(trim(p.data->>'name'), '\s+'), 1)],
         'payerClientId', 'sv8mfo371y'),
       now()
  from public.clients p
 where p.id = 'sv8mfo371y'
   and coalesce(p.data->>'name', '') <> ''
on conflict (id) do nothing;

-- 3. La fille rejoint le compte ; son numéro est nommé « Maman ».
update public.clients c
   set data = c.data
              || jsonb_build_object('familyId', 'fam-5ujlun3724')
              || case when coalesce(c.data->>'phoneNom', '') = '' then jsonb_build_object('phoneNom', 'Maman') else '{}'::jsonb end,
       updated_at = now()
 where c.id = 'MND-5M7N'
   and coalesce(c.data->>'familyId', '') = ''
   and exists (select 1 from public.families where id = 'fam-5ujlun3724')
   and exists (select 1 from public.clients where id = 'sv8mfo371y');

-- ── CONTRÔLE — LECTURE SEULE ───────────────────────────────────────────────
-- Attendu : fille_dans_le_compte vrai, nom_du_numero Maman, payeuse sv8mfo371y,
-- payeuse_seulement true, payeuse_dans_le_compte vrai, meme_numero vrai,
-- nom_pose vrai, repli 1.
select (select data->>'familyId' = 'fam-5ujlun3724' from public.clients where id = 'MND-5M7N') as fille_dans_le_compte,
       (select data->>'phoneNom' from public.clients where id = 'MND-5M7N') as nom_du_numero,
       (select data->>'payerClientId' from public.families where id = 'fam-5ujlun3724') as payeuse,
       (select data->>'payeuseSeulement' from public.clients where id = 'sv8mfo371y') as payeuse_seulement,
       (select data->>'familyId' = 'fam-5ujlun3724' from public.clients where id = 'sv8mfo371y') as payeuse_dans_le_compte,
       (select p.data->>'phone' = f.data->>'phone' from public.clients p, public.clients f
         where p.id = 'sv8mfo371y' and f.id = 'MND-5M7N') as meme_numero,
       (select coalesce(data->>'name', '') <> '' from public.clients where id = 'sv8mfo371y') as nom_pose,
       (select count(*) from public.repli_payeuse_mnd_5m7n_20261218) as repli;
