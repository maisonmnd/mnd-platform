-- ═══════════════════════════════════════════════════════════════════════════
-- 0305 · LE BUREAU D'OPALE — 25 décembre 2026
--
-- « Je suis aujourd'hui le point de passage de nombreux encaissements, souvent
-- en fin de journée. [...] Le système doit pouvoir avancer sans attendre ma
-- disponibilité » (Yéman, mission du 25 décembre 2026, phases C, F et G).
--
-- Le bureau d'Opale tient LE DOSSIER de chaque encaissement (sept états :
-- rendez-vous, prestations, ticket, facture, paiement, rapprochement,
-- transmission) et le range dans sept boîtes. La règle est
-- src/shared/bureau-d-opale-pur.ts, recopiée dans la fonction
-- `cloture-du-jour` (bloc ⟨bureau-d-opale⟩), qui la joue au moment « bureau ».
--
-- CE FICHIER NE POSE QUE LE CRON. Aucune table : le journal du bureau et les
-- questions à l'équipe vivent dans deux documents partagés du personnel
-- (`documents` : `mnd_bureau_faits`, `mnd_bureau_demandes`, RLS de 0130), les
-- comptes rendus dans `clotures_de_grenat` (0156, « <maison>|<jour>|bureau-<heure> »),
-- la question envoyée dans `envois` (« bureau-venue-<rendez-vous> »).
--
-- CE QUE LE PASSAGE FAIT, et rien d'autre (la fonction le dit en détail) :
--   · lire l'horizon (120 jours), juger chaque dossier, écrire le compte rendu ;
--   · en mode « actif » seulement (`mnd_settings.bureau.mode`, réglé par la
--     direction au Trône ; ABSENT = « essai » : rien n'est écrit que le compte
--     rendu) : passer honoré un rendez-vous réglé en entier, relier une pièce
--     orpheline (un seul candidat), déposer le reçu en salle (sept jours au
--     plus après le règlement), écrire l'état que l'équipe a dit, poser la
--     question « ce rendez-vous a-t-il eu lieu ? » au maître du rendez-vous
--     par WhatsApp (secret WA_TEMPLATE_RDV_A_EU_LIEU, modèle à approuver chez
--     Meta) ;
--   · à 19 h, le rapport du soir à la direction, des nombres seulement.
--   JAMAIS : émettre une facture (le Trône seul), envoyer une facture non
--   réglée (14 novembre 2026), toucher un prix, une remise, un paiement.
--
-- ACTIVATION PROGRESSIVE : 1. cette migration (le cron tourne, mode « essai » :
-- les comptes rendus se lisent dans `clotures_de_grenat`) ; 2. la direction
-- passe « Active » dans le panneau du bureau (Aujourd'hui, La journée) ;
-- 3. le secret du modèle, quand Meta l'a approuvé. RETOUR ARRIÈRE : « Éteinte »
-- dans le panneau (la fonction répond « éteint » sans rien lire), ou
-- `select cron.unschedule('le-bureau-d-opale');`.
--
-- Rejouable : le cron est retiré puis reposé sous le même nom.
-- `appelle_fonction_edge(nom, corps)` vient de 0069.

select cron.unschedule(jobid) from cron.job where jobname = 'le-bureau-d-opale';

-- À la minute 7 de chaque heure, de 6 h à 19 h UTC : 7 h 07 à 20 h 07 à
-- Cotonou. Le rapport du soir part au passage de 19 h (18 h 07 UTC), une
-- fois par jour et par maison. Décalé de la minute 0 : la clôture de Grenat
-- (0156) et le caissier (0207) passent à l'heure ronde et aux cinq minutes.
select cron.schedule('le-bureau-d-opale', '7 6-19 * * *',
  $$select public.appelle_fonction_edge('cloture-du-jour', '{"source":"cron","moment":"bureau"}'::jsonb);$$);


-- ── Contrôle ──────────────────────────────────────────────────────────────
select jobname, schedule, active from cron.job
 where jobname in ('le-bureau-d-opale', 'le-caissier-de-grenat', 'cloture-de-grenat', 'cloture-de-grenat-matin')
 order by jobname;
