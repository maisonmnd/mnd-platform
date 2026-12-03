-- ═══════════════════════════════════════════════════════════════════════════
-- 0285 — LA CLIENTE ÉCRIT SA FICHE RATTACHÉE (3 décembre 2026)
--
-- « Lorsque je tape sur "Oui, volontiers" et que je recharge, ça me demande
-- toujours de confirmer par Oui ou Non » (Yéman, sur la carte « Les nouvelles
-- de la Maison » de Ma Couronne).
--
-- LA PANNE. Ma Couronne écrit sur la fiche par la synchronisation du magasin
-- des fiches (sync.ts), qui envoie toujours un `upsert` : un INSERT qui
-- devient UPDATE quand la ligne existe. Postgres juge la règle d'INSERT
-- (`cli_ins`, 0027) sur la ligne proposée AVANT de prendre le chemin de
-- l'UPDATE. Or `cli_ins` n'admettait que `id = auth.uid()` : la fiche qu'une
-- cliente se crée elle-même. Une fiche née au comptoir et rattachée à son
-- compte (`data->>'authUserId'`, 0027 : `mon_dossier()`) porte un autre
-- identifiant : l'INSERT était refusé (42501, « row-level security »), la
-- synchronisation rangeait la table « hors de portée » sans un mot, et la
-- réponse ne quittait jamais le téléphone. Même sort pour sa langue, ses
-- choix de récompenses, son nombre de locks déclaré, sa position : tout ce
-- que Ma Couronne écrit sur une fiche rattachée. `cli_upd` (0027), lui,
-- connaissait déjà `mon_dossier()` : la règle d'UPDATE aurait laissé passer.
--
-- LA RÈGLE : l'INSERT admet aussi `id = mon_dossier()`. Ce n'est pas une porte
-- de création : `mon_dossier()` rend l'identifiant d'une ligne qui EXISTE
-- (c'est ainsi qu'elle est sienne), un INSERT à cet identifiant ne peut que
-- tomber sur le conflit et suivre `cli_upd`, inchangée. Le déclencheur de
-- 0210 (`une_fiche_par_compte`) reste : il n'ignore qu'une SECONDE fiche au
-- même compte, jamais la sienne (`c.id <> new.id`).
--
-- Aucune donnée ne bouge. Rejouable : `drop policy if exists`.
-- Banc : scripts/verifie-la-fiche-rattachee.mjs (PGlite : avant, le upsert
-- de la cliente sur sa fiche rattachée est refusé ; après, il passe ; une
-- autre fiche, une fiche neuve à un autre identifiant restent refusées).
-- ═══════════════════════════════════════════════════════════════════════════

-- ⟨0285⟩
drop policy if exists cli_ins on public.clients;
create policy cli_ins on public.clients for insert to authenticated
  with check (public.is_staff() or id = (auth.uid())::text or id = public.mon_dossier());
-- ⟨/0285⟩

-- ── Contrôle ──────────────────────────────────────────────────────────
-- La règle d'insertion, telle que la base la porte : les trois voies.
select polname, pg_get_expr(polwithcheck, polrelid) as with_check
  from pg_policy
 where polrelid = 'public.clients'::regclass and polname = 'cli_ins';
