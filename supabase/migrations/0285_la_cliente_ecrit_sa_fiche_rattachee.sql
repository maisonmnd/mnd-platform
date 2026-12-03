-- ═══════════════════════════════════════════════════════════════════════════
-- 0285 — LA CLIENTE ÉCRIT SA FICHE RATTACHÉE (3 décembre 2026)
--
-- « Lorsque je tape sur "Oui, volontiers" et que je recharge, ça me demande
-- toujours de confirmer par Oui ou Non » (Yéman, sur la carte « Les nouvelles
-- de la Maison » de Ma Couronne).
--
-- CE QUE LA BASE PORTE VRAIMENT (relu le 3 décembre 2026, pg_policy) : sur
-- `public.clients`, LIRE suit `est_ma_tete(id)` (0076 : moi par ma fiche, moi
-- par mon compte quand ma fiche du comptoir m'a été rattachée, un mineur de
-- ma famille dont je suis le parent payeur) ; mais POSER et MODIFIER sont
-- restées celles de 0006 : `cli_ins` et `cli_upd` n'admettent que
-- `id = auth.uid()`, la fiche qu'une cliente s'est créée elle-même. La
-- migration 0027, qui devait ouvrir l'écriture à la fiche rattachée, n'a
-- JAMAIS été exécutée (`mon_dossier()` n'existe pas en base ; REPRENDRE le
-- dit). Une cliente dont la fiche est née au comptoir lit donc sa fiche, et
-- ne peut rien y écrire.
--
-- LA PANNE. Ma Couronne écrit sur la fiche par la synchronisation (sync.ts),
-- qui envoie un `upsert` : un INSERT qui devient UPDATE quand la ligne
-- existe. L'INSERT est refusé par `cli_ins` (42501, « new row violates
-- row-level security policy »), et l'UPDATE l'aurait été par `cli_upd`. La
-- synchronisation range la table « hors de portée » sans un mot, et la
-- réponse ne quitte jamais le téléphone. Même sort pour sa langue, ses choix
-- de récompenses, le nombre de locks qu'elle déclare pour elle ou pour une
-- tête de son foyer, sa position : tout ce que Ma Couronne écrit sur une
-- fiche rattachée.
--
-- LA RÈGLE : ce qu'elle LIT, elle l'ÉCRIT. `cli_ins` et `cli_upd` suivent
-- `est_ma_tete(id)`, comme `cli_sel`. Ce n'est pas une porte de création :
-- pour une ligne NEUVE, `est_ma_tete` ne vaut que par `id = auth.uid()`
-- (ses deux autres voies lisent une ligne qui existe), donc une cliente ne
-- crée toujours que sa propre fiche ; un INSERT à l'identifiant d'une fiche
-- rattachée ou d'une tête du foyer ne peut que tomber sur le conflit et
-- suivre `cli_upd`. Le déclencheur de 0210 (`une_fiche_par_compte`) reste ;
-- les gardes de 0138 et 0172 sur l'argent restent. `cli_sel`, `cli_del` et
-- `effacement_par_la_direction` (0264) ne bougent pas.
--
-- Aucune donnée ne bouge. Rejouable : `drop policy if exists`.
-- Banc : scripts/verifie-la-fiche-rattachee.mjs (PGlite, les règles telles
-- que la base les porte : avant, le upsert de la cliente sur sa fiche
-- rattachée est refusé ; après, il passe, et le parent écrit la tête de son
-- foyer ; une autre fiche, une fiche neuve à un autre identifiant restent
-- refusées).
-- ═══════════════════════════════════════════════════════════════════════════

-- ⟨0285⟩
drop policy if exists cli_ins on public.clients;
create policy cli_ins on public.clients for insert to authenticated
  with check (public.is_staff() or public.est_ma_tete(id));

drop policy if exists cli_upd on public.clients;
create policy cli_upd on public.clients for update to authenticated
  using (public.is_staff() or public.est_ma_tete(id))
  with check (public.is_staff() or public.est_ma_tete(id));
-- ⟨/0285⟩

-- ── Contrôle ──────────────────────────────────────────────────────────
-- Les règles de la table, telles que la base les porte : cli_ins et cli_upd
-- par est_ma_tete ; cli_sel, cli_del, effacement_par_la_direction inchangées.
select polname, polcmd, pg_get_expr(polqual, polrelid) as using_, pg_get_expr(polwithcheck, polrelid) as with_check
  from pg_policy
 where polrelid = 'public.clients'::regclass
 order by polname;
