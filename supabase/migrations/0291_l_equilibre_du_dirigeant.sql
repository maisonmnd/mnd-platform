-- 0291 — L'équilibre du dirigeant, au souverain seul (15 décembre 2026).
--
-- Cahier des charges de Yéman du 10 décembre 2026, maquette
-- `public/maquette-l-equilibre-du-dirigeant.html`, arbitrage 2 : pour le
-- foyer, le Trône reçoit des montants et des motifs, dans les registres
-- réservés au souverain ; jamais un nom, un papier, une conversation. Le
-- document `mnd_equilibre_du_dirigeant` (src/shared/equilibre-du-dirigeant.ts)
-- porte le taux de la dîme, les règles apprises et la dîme de chaque mois :
-- un engagement spirituel et le train de vie du foyer. Il se lit, se crée,
-- se modifie et s'efface par le SOUVERAIN SEUL, `is_souverain()` (0003),
-- comme les tables du Foyer (0038, 0039, 0051).
--
-- La forme est celle de 0160 : une règle RESTRICTIVE de plus sur `documents`,
-- que PostgreSQL exige EN PLUS des permissives d'aujourd'hui ; pour toute
-- autre clé elle est vraie et ne retire rien. La liste tient dans une
-- fonction, `cles_du_souverain()` : une clé de plus s'y ajoutera sans
-- toucher à la règle. La clé de service (Grenat, les fonctions Edge) passe
-- toujours. Aucune table neuve, aucune donnée ne bouge. Rejouable.

-- ⟨0291⟩
create or replace function public.cles_du_souverain() returns text[]
language sql immutable as $$
  select array['mnd_equilibre_du_dirigeant']::text[]
$$;

drop policy if exists docs_souverain_seul on public.documents;
create policy docs_souverain_seul on public.documents
  as restrictive
  for all
  to anon, authenticated
  using (not (key = any(public.cles_du_souverain())) or public.is_souverain())
  with check (not (key = any(public.cles_du_souverain())) or public.is_souverain());
-- ⟨/0291⟩

-- ── Contrôle ──────────────────────────────────────────────────────────
select policyname, permissive, cmd, roles
  from pg_policies
 where schemaname = 'public' and tablename = 'documents'
 order by permissive, policyname;
select public.cles_du_souverain() as cles_du_souverain;
