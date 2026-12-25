-- ═══ LE BUREAU D'OPALE EN MODE « ACTIF », SANS LA QUESTION — 25 décembre 2026 ═══
-- Décision de Yéman du 25 décembre 2026 (« passe le bureau en mode actif »,
-- puis, prévenue que 56 questions partiraient à l'équipe pour des rendez-vous
-- remontant au 27 août : « Actif, sans la question »). Le secret
-- WA_TEMPLATE_RDV_A_EU_LIEU est RETIRÉ le même jour (mise-en-ligne.mjs
-- secret … --retire) : la fonction répond « le modèle n'est pas posé » et
-- aucune question ne part ; les rendez-vous passés sans état restent dans
-- « Attend une information ». Le bureau fait seul les gestes sûrs : passer
-- honoré un rendez-vous réglé en entier, relier une pièce orpheline (un seul
-- candidat), déposer le reçu en salle (sept jours au plus), écrire l'état
-- dit par l'équipe. Jamais l'émission d'une facture (`emissionSeule` reste
-- faux), jamais une facture non réglée (14 novembre), jamais un prix.
--
-- Ce fichier pose `mnd_settings.bureau.mode = 'actif'` comme le panneau du
-- bureau le pose (settingsStore, BureauDOpale.tsx) : il FUSIONNE, les autres
-- clés de `bureau` et des réglages restent telles quelles. Une table repli_
-- garde d'abord la ligne (RLS activée). Rejouable. Retour arrière : « Essai »
-- ou « Éteinte » dans le panneau, ou remettre `data` depuis le repli.

do $$
begin
  if not exists (select 1 from public.documents where key = 'mnd_settings' and jsonb_typeof(data) = 'object') then
    raise exception 'réglage arrêté : le document mnd_settings manque ou n''est pas un objet';
  end if;
end $$;

create table if not exists public.repli_mnd_settings_bureau_actif_20261225 as
  select key, data, updated_at, now() as replie_le
    from public.documents
   where key = 'mnd_settings';
alter table public.repli_mnd_settings_bureau_actif_20261225 enable row level security;

update public.documents
   set data = jsonb_set(data, '{bureau}',
              coalesce(data->'bureau', '{}'::jsonb) || '{"mode":"actif"}'::jsonb, true),
       updated_at = now()
 where key = 'mnd_settings';

select data->'bureau' as bureau,
       (select count(*) from public.repli_mnd_settings_bureau_actif_20261225) as lignes_en_repli
  from public.documents where key = 'mnd_settings';
