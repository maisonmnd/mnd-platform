-- ═══════════════════════════════════════════════════════════════════════════
-- 0292 · OPALE AU TRÔNE · 15 décembre 2026
--
-- « Crée une partie d'Opale dans le Trône : les consignes et les rendez-vous
-- tourneraient sans ordinateur, comme Saphir et Grenat 24 h sur 24. On
-- n'aurait plus besoin de la réveiller. » (Yéman, 15 décembre 2026.)
--
-- Une consigne écrite à Opale (Direction › Les assistants, 0162) attendait
-- que la session de l'ordinateur de Yéman se réveille. Désormais la fonction
-- `assistants-maison` la lit et la fait (action `opale.tour`, la clé service
-- du coffre) : chaque minute, la base regarde si une consigne attend Opale,
-- et n'appelle la fonction que dans ce cas. La règle :
-- src/shared/opale-au-trone-pur.ts.
--
--   1. `assistants_consignes.au_trone_le` : quand le Trône l'a prise ;
--      `au_trone_essais` : combien de fois. « Lue » avec une prise, c'est le
--      Trône qui la tient : l'Opale de l'ordinateur ne la lit pas
--      (`consigne.lire`), et quand elle-même marque une consigne « lue », elle
--      efface la prise. Restée sans réponse au-delà du bail (cinq minutes),
--      le Trône la reprend ; deux essais au plus, puis elle revient à
--      l'ordinateur « En attente ».
--   2. `opale_au_trone_a_du_travail()` : vrai si Opale au Trône est allumée
--      (`mnd_settings.opaleAuTrone.actif`, absent = oui) et qu'une consigne
--      l'attend : à Opale, pas un « Envoi programmé » (il part du WhatsApp
--      Web de Yéman), nouvelle et jamais prise, ou prise et restée sans
--      réponse au-delà du bail.
--   3. Le cron `opale-au-trone`, chaque minute, jour et nuit : rien n'est
--      appelé quand rien n'attend.
--
-- Rejouable : colonnes « if not exists », fonction remplacée, cron retiré
-- puis reposé sous le même nom. `appelle_fonction_edge(nom, corps)` vient
-- de 0069 ; 0162 (les consignes) est passée.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 1. LA PRISE AU TRÔNE ──────────────────────────────────────────────
alter table public.assistants_consignes
  add column if not exists au_trone_le     timestamptz,
  add column if not exists au_trone_essais integer not null default 0;


-- ── 2. Y A-T-IL DU TRAVAIL ? ──────────────────────────────────────────
create or replace function public.opale_au_trone_a_du_travail()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
           select (d.data -> 'opaleAuTrone' ->> 'actif') is distinct from 'false'
             from public.documents d
            where d.key = 'mnd_settings'
         ), true)
     and exists (
           select 1
             from public.assistants_consignes c
            where c.pour = 'opale'
              and ltrim(c.texte) not like 'Envoi programmé%'
              and (
                    (c.statut in ('envoyee', 'passee')
                      and coalesce(c.au_trone_essais, 0) < 2
                      and (c.au_trone_le is null or c.au_trone_le < now() - interval '5 minutes'))
                 or (c.statut = 'lue'
                      and c.au_trone_le is not null
                      and c.au_trone_le < now() - interval '5 minutes')
                  )
         );
$$;
revoke execute on function public.opale_au_trone_a_du_travail() from public, anon, authenticated;


-- ── 3. LE CRON, CHAQUE MINUTE ─────────────────────────────────────────
select cron.unschedule(jobid) from cron.job where jobname = 'opale-au-trone';

select cron.schedule('opale-au-trone', '* * * * *',
  $$select public.appelle_fonction_edge('assistants-maison', '{"action":"opale.tour","source":"cron"}'::jsonb)
     where public.opale_au_trone_a_du_travail();$$);


-- ── Contrôle ──────────────────────────────────────────────────────────
select jobname, schedule, active from cron.job where jobname = 'opale-au-trone';
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'assistants_consignes' and column_name in ('au_trone_le', 'au_trone_essais');
