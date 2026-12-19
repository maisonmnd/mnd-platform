-- ══ SUPPRESSION DÉFINITIVE · « Cliente Ma Couronne » ET SON RDV DU 19/08 ══
-- 19 décembre 2026. « supprime définitivement : cliente ma couronne avec tout
-- son RDV du 19/08. Je n'arrive pas à le faire. » (Yéman)
--
-- POURQUOI ELLE REVENAIT : l'écran supprime la fiche (`clients`), mais le
-- rendez-vous `lkks3f0ygm` du 19/08 (12:00, YÈKPÈ™ Couleur, Team, confirmé,
-- remise 100 %) porte encore `clientId = enf-wz2h9ufnaa`. `useReconcileClients`
-- recrée une fiche « Cliente Ma Couronne » dès qu'un rendez-vous n'a plus sa
-- fiche : supprimer la fiche seule la fait renaître (les traces du 19/12 à
-- 09:02 le montrent : efface → pose → pose).
--
-- CE FICHIER EFFACE, EN UNE FOIS :
--   · le rendez-vous   lkks3f0ygm (appointments) ;
--   · ses rappels      push_reminders.appointment_id = lkks3f0ygm ;
--   · la fiche         enf-wz2h9ufnaa (clients) ;
--   · la déclaration   dec-xnm66phm12 (enfants_declares : l'enfant déclaré
--                      Keli Ahouansou, parent Valerie Ahouansou, dont cette
--                      fiche était le `clientCreeId` — sans elle la déclaration
--                      pointerait dans le vide).
-- Aucune pièce, aucun paiement, aucun envoi, aucun message ne les référence
-- (vérifié le 19 décembre 2026 par balayage des tables).
-- Le journal des gestes (`journal_gestes`) reste : c'est la trace d'audit.
--
-- SAUVEGARDE : `repli_suppression_cliente_ma_couronne_20261219` (RLS activée
-- aussitôt), faite une seule fois puis non refaite. Rejouable sans rien casser.
-- Le contenu supprimé est lisible dans cette table (jsonb ligne à ligne).

create table if not exists public.repli_suppression_cliente_ma_couronne_20261219 as
select 'clients'::text as table_source, to_jsonb(c) as ligne
from public.clients c where c.id = 'enf-wz2h9ufnaa'
union all
select 'appointments', to_jsonb(a)
from public.appointments a where a.id = 'lkks3f0ygm'
union all
select 'push_reminders', to_jsonb(p)
from public.push_reminders p where p.appointment_id = 'lkks3f0ygm'
union all
select 'enfants_declares', to_jsonb(e)
from public.enfants_declares e where e.id = 'dec-xnm66phm12';
alter table public.repli_suppression_cliente_ma_couronne_20261219 enable row level security;

delete from public.push_reminders
 where appointment_id = 'lkks3f0ygm';

delete from public.appointments
 where id = 'lkks3f0ygm'
   and data->>'clientId' = 'enf-wz2h9ufnaa';

delete from public.enfants_declares
 where id = 'dec-xnm66phm12'
   and data->>'clientCreeId' = 'enf-wz2h9ufnaa';

delete from public.clients
 where id = 'enf-wz2h9ufnaa'
   and data->>'name' = 'Cliente Ma Couronne';

-- Ce que la base dit après le passage (les trois doivent être à zéro).
select
  (select count(*) from public.clients where id = 'enf-wz2h9ufnaa') as fiche,
  (select count(*) from public.appointments where id = 'lkks3f0ygm' or data->>'clientId' = 'enf-wz2h9ufnaa') as rdv,
  (select count(*) from public.enfants_declares where id = 'dec-xnm66phm12') as declaration,
  (select count(*) from public.push_reminders where appointment_id = 'lkks3f0ygm') as rappels;
