-- 0288 — Les augmentations du personnel (9 décembre 2026).
--
-- « Augmenter le salaire » s'écrit désormais : d'où, vers où, à partir de
-- quand, avec l'avenant au dossier. Le registre `mnd_augmentations` vit dans
-- `documents`, comme les primes et les retenues, et dit des salaires : il
-- est donc réservé au souverain, par la même garde que les leurs (0130,
-- `cles_rh_privees`). La liste reprend TOUTE celle de 0166 (les paiements et
-- leurs factures y sont depuis le 6 novembre) et y ajoute une clé : rien
-- d'autre ne change. Rejouable : `create or replace`.

create or replace function public.cles_rh_privees() returns text[]
language sql immutable as $$
  select array['mnd_paie_overrides', 'mnd_primes', 'mnd_paie_confirm', 'mnd_retenues',
               'mnd_les_paiements', 'mnd_paiements_factures', 'mnd_augmentations']::text[]
$$;
