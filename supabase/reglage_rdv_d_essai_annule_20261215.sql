-- ═══ LE RENDEZ-VOUS D'ESSAI DE LA DERNIÈRE MINUTE, ANNULÉ — 15 décembre 2026 ═══
-- Essai réel de « la dernière minute » (Yéman : « Faisons l'essai réel de la
-- dernière minute maintenant »), joué depuis le numéro de la direction, servi
-- comme une cliente : Opale a posé une reprise et un lavage aujourd'hui à 12 h,
-- puis l'a déplacé à 18 h 30, 17 h 45 et 17 h 55 sans jamais le perdre, et a
-- refusé 20 h 45 en gardant la place. À la fin, la « cliente » a écrit qu'elle
-- annulait : Opale ne l'annule jamais elle-même (elle remercie et passe la
-- main), le rendez-vous restait donc confirmé à 17 h 55 et tenait une place
-- de ce soir que de vraies clientes peuvent demander.
--
-- Il est annulé ici comme le Trône annule à la demande d'une cliente
-- (`annulations-pur.ts`) : `status` « annulé », `annuleeLe`, `annuleePar`
-- « cliente ». Sans `aReprogrammerDepuis`, le filet de 0284 ne le guette pas.
--
-- Une table `repli_` garde d'abord la ligne telle qu'elle était (RLS activée).
-- Rejouable : une seconde passe ne trouve plus de rendez-vous confirmé et
-- n'écrit rien. Retour en arrière : remettre `data` depuis la table de repli.

create table if not exists public.repli_rdv_d_essai_20261215 as
  select id, branch_id, data, updated_at, now() as replie_le
    from public.appointments
   where id = 'rdv-wa-1wmzv0l0zzfg2b';
alter table public.repli_rdv_d_essai_20261215 enable row level security;

update public.appointments a
   set data = a.data || jsonb_build_object(
         'status', 'annulé',
         'annuleeLe', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
         'annuleePar', 'cliente'),
       updated_at = now()
 where a.id = 'rdv-wa-1wmzv0l0zzfg2b'
   and a.data->>'status' = 'confirmé'
   and a.data->>'date' = '2026-12-15';

-- ── CONTRÔLE — LECTURE SEULE ───────────────────────────────────────────────
-- Attendu : `statut` = annulé, `annulee_par` = cliente, `repli` = 1.
select a.data->>'status' as statut,
       a.data->>'annuleePar' as annulee_par,
       a.data->>'time' as heure,
       (select count(*) from public.repli_rdv_d_essai_20261215) as repli
  from public.appointments a
 where a.id = 'rdv-wa-1wmzv0l0zzfg2b';
