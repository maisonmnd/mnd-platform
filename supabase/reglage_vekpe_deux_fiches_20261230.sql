-- ═══ VÈKPÈ™ ET VÈKPÈ™ EXTENSIONS : LES DEUX FICHES — 30 décembre 2026 ═══
-- Décision de Yéman : « La base du VÈKPÈ est de 1 000 F pour cheveux courts,
-- 1 200 mi-long et 1 400 long. Le VÈKPÈ Extensions c'est 1 200 cheveux courts,
-- 1 400 mi-long et 1 600 long. » Un prix au lock, quelle que soit la taille ;
-- le plancher de 80 000 / 100 000 / 120 000 F reste ; chaque montant monte aux
-- 500 F supérieurs (`arrondi500`). La taille ne règle plus que la durée
-- (`dureeParCalibre`, lue des six fiches d'avant).
--
-- ÉTAPE 1 SUR 2, À PASSER AVANT DE PUBLIER LE TRÔNE : elle n'ajoute que deux
-- fiches et ne touche à rien d'autre. L'étape 2 (recomposer le forfait, rebrancher
-- les documents, archiver les six tailles) passe après :
-- `reglage_vekpe_recompose_20261230.sql`.
-- Rejouable : une fiche déjà là n'est pas réécrite.
-- Retour arrière : delete des deux identifiants, tant qu'aucun rendez-vous ne les porte.

insert into public.catalog_services (id, branch_id, data, updated_at)
select v.id, m.branch_id, v.data, now()
  from public.catalog_services m
 cross join (values
  ('sv-atl-i-vek', $j${
    "id": "sv-atl-i-vek", "code": "ATL·I·VEK", "name": "VÈKPÈ™", "order": 1, "master": "", "palier": "Fondation",
    "enClair": "création de locks avec vos cheveux", "categoryId": "atl-i-vekpe",
    "description": "La création de locks avec vos seuls cheveux, au nombre de locks et à la longueur. Inclus : la préparation, le DÀNDÀN™ à la pose, la sortie, et La Retouche à 4 semaines, posée d’office.",
    "priceXof": 80000, "priceMode": "variable", "hidePrice": false, "sessions": 2, "arrondi500": true, "tarifMode": "lock",
    "tarifLockParLongueur": {"court": 1000, "mi-long": 1200, "long": 1400},
    "prixParLongueur": {"court": 80000, "mi-long": 100000, "long": 120000},
    "durationMin": 240, "durationMaxMin": 330,
    "dureeParCalibre": {
      "cal-jumbo": {"court": 180, "mi-long": 180, "long": 180}, "cal-medium": {"court": 240, "mi-long": 240, "long": 240},
      "cal-mini": {"court": 330, "mi-long": 330, "long": 330}, "cal-micro": {"court": 600, "mi-long": 600, "long": 600},
      "cal-nano": {"court": 720, "mi-long": 720, "long": 720}, "cal-pico": {"court": 720, "mi-long": 720, "long": 720},
      "cal-galaxy": {"court": 720, "mi-long": 720, "long": 720}}
  }$j$::jsonb),
  ('sv-atl-i-ext', $j${
    "id": "sv-atl-i-ext", "code": "ATL·I·EXT", "name": "VÈKPÈ™ Extensions", "order": 2, "master": "", "palier": "Fondation",
    "enClair": "création de locks avec vos tiges", "categoryId": "atl-i-vekpe",
    "description": "La création de locks avec des tiges de cheveux naturels, au nombre de locks et à la longueur. La fixation des tiges est offerte ; leur création ou leur uniformisation se règle à part. Inclus : la préparation, le DÀNDÀN™ à la pose, la sortie, et La Retouche à 4 semaines, posée d’office.",
    "priceXof": 80000, "priceMode": "variable", "hidePrice": false, "sessions": 2, "arrondi500": true, "tarifMode": "lock",
    "tarifLockParLongueur": {"court": 1200, "mi-long": 1400, "long": 1600},
    "prixParLongueur": {"court": 80000, "mi-long": 100000, "long": 120000},
    "durationMin": 240, "durationMaxMin": 330,
    "dureeParCalibre": {
      "cal-jumbo": {"court": 180, "mi-long": 180, "long": 180}, "cal-medium": {"court": 240, "mi-long": 240, "long": 240},
      "cal-mini": {"court": 330, "mi-long": 330, "long": 330}, "cal-micro": {"court": 600, "mi-long": 600, "long": 600},
      "cal-nano": {"court": 720, "mi-long": 720, "long": 720}, "cal-pico": {"court": 720, "mi-long": 720, "long": 720},
      "cal-galaxy": {"court": 720, "mi-long": 720, "long": 720}}
  }$j$::jsonb)
 ) as v(id, data)
 where m.id = 'sv-atl-i-med'
   and not exists (select 1 from public.catalog_services c where c.id = v.id or c.data->>'code' = v.data->>'code');

do $$
begin
  if (select count(*) from public.catalog_services where id in ('sv-atl-i-vek', 'sv-atl-i-ext')) <> 2 then
    raise exception 'réglage arrêté : les deux fiches VÈKPÈ ne sont pas là';
  end if;
end $$;
