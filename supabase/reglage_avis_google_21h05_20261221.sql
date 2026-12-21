-- ══ UN DERNIER RÉVEIL DE LA DEMANDE D'AVIS À 21 H 05 — 21 décembre 2026 ═══
-- « Tous les nouveaux clients reçoivent leur avis Google le jour de leur RDV
-- à 21 h 15 au plus tard » (Yéman, 21 décembre 2026).
--
-- Le réveil historique `avis-google-heures` passe à :30 de chaque heure, de
-- 8 h 30 à 20 h 30 UTC (9 h 30 à 21 h 30 à Cotonou). Son dernier passage avant
-- 21 h 15 est donc celui de 20 h 30 à Cotonou : un règlement un peu tardif
-- attendait 21 h 30, puis glissait au lendemain. La fonction laisse dix
-- minutes de salle : un réveil à 21 h 05 (20 h 05 UTC) est le dernier qui
-- peut encore déposer une demande pour 21 h 15.
--
-- On ne touche pas au réveil existant : on en ajoute un, avec sa commande
-- recopiée depuis `cron.job` (aucun secret n'est écrit ici). La fonction est
-- idempotente : un passage de plus ne dépose pas deux demandes.
-- À rejouer sans risque : le job n'est créé que s'il n'existe pas.

do $$
declare
  commande text;
begin
  select j.command into commande from cron.job j where j.jobname = 'avis-google-heures';
  if commande is null then
    raise exception 'avis-google-heures est introuvable : aucun réveil de référence';
  end if;
  if not exists (select 1 from cron.job where jobname = 'avis-google-21h05') then
    perform cron.schedule('avis-google-21h05', '5 20 * * *', commande);
  end if;
end
$$;

select jobname, schedule, active
  from cron.job
 where jobname in ('avis-google-heures', 'avis-google-21h05')
 order by jobname;
