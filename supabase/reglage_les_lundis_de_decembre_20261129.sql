-- ═══════════════════════════════════════════════════════════════════════════
-- RÉGLAGE — LES LUNDIS DE DÉCEMBRE 2026 OUVERTS (2026-11-29)
--
-- « Tous les lundis du mois de décembre seront ouverts exceptionnellement »
-- (Yéman ; de 08h00 à 20h30, au sélecteur le même jour). Le mode « La saison
-- des fêtes » (shared/saison-des-fetes-pur.ts) pose ces journées seul depuis le
-- Trône, chaque année dès le 1er novembre. Ce réglage les pose tout de suite
-- pour 2026, avec les MÊMES identifiants et les mêmes valeurs que le mode :
-- le Trône les trouve et n'en ajoute pas d'autres.
--
-- Les lundis 7, 14, 21 et 28 décembre, « Ouvert » (closed: false) de 08h00 à
-- 20h30. La fermeture du 1er au 5 janvier 2027 (reprise le 6) est déjà posée :
-- ce réglage n'y touche pas.
--
-- GARDE : une date qui porte déjà une journée de la Maison (sans staffId) ne
-- reçoit rien. Un repli d'abord. Rejouable sans rien changer de plus.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Le repli ──────────────────────────────────────────────────────────
create table if not exists public.repli_documents_20261129_lundis_de_decembre as
  select * from public.documents where key = 'mnd_horaires_exceptions';
alter table public.repli_documents_20261129_lundis_de_decembre enable row level security;

-- ── Les quatre lundis ─────────────────────────────────────────────────
update public.documents d
   set data = d.data || coalesce((
         select jsonb_agg(v.j order by v.date)
           from (values
             ('2026-12-07', $j${"id":"hx-fetes-2026-12-07","date":"2026-12-07","closed":false,"open":"08h00","close":"20h30","note":"Ouverture exceptionnelle de décembre"}$j$::jsonb),
             ('2026-12-14', $j${"id":"hx-fetes-2026-12-14","date":"2026-12-14","closed":false,"open":"08h00","close":"20h30","note":"Ouverture exceptionnelle de décembre"}$j$::jsonb),
             ('2026-12-21', $j${"id":"hx-fetes-2026-12-21","date":"2026-12-21","closed":false,"open":"08h00","close":"20h30","note":"Ouverture exceptionnelle de décembre"}$j$::jsonb),
             ('2026-12-28', $j${"id":"hx-fetes-2026-12-28","date":"2026-12-28","closed":false,"open":"08h00","close":"20h30","note":"Ouverture exceptionnelle de décembre"}$j$::jsonb)
           ) as v(date, j)
          where not exists (
            select 1 from jsonb_array_elements(d.data) e
             where e->>'date' = v.date and coalesce(e->>'staffId', '') = ''
          )
       ), '[]'::jsonb),
       updated_at = now()
 where d.key = 'mnd_horaires_exceptions'
   and jsonb_typeof(d.data) = 'array';

-- ── Ce qui est posé ───────────────────────────────────────────────────
select e->>'date' as date, e->>'closed' as ferme, e->>'open' as ouvre, e->>'close' as fin, e->>'note' as note
  from public.documents d, jsonb_array_elements(d.data) e
 where d.key = 'mnd_horaires_exceptions'
   and e->>'date' between '2026-12-01' and '2027-01-10'
 order by e->>'date';
