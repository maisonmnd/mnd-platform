-- 0289 — La personne signe son papier depuis Mon espace (15 décembre 2026).
--
-- Lot 2 du personnel, choix 1 du 9 décembre : la direction signe à l'écran et
-- tend la tablette ; sinon la personne signe plus tard, de son espace. Pour
-- cela, elle doit pouvoir POSER LE FICHIER SIGNÉ sur SA pièce PARTAGÉE qui
-- n'en a pas encore, et rien d'autre :
--   · la ligne `rh` : genre « piece », partage « true », sa fiche
--     (`est_ma_fiche`), encore sans `fichier` ; après, la ligne garde le
--     même genre, le même partage, la même fiche, et porte un fichier ;
--   · le compartiment `rh` : déposer dans `<sa fiche>/partage/…` seulement
--     (elle le lisait déjà depuis 0130).
-- Le souverain garde ses règles (0130). Aucune table neuve, aucune donnée
-- ne bouge. Rejouable : `drop … if exists` puis `create`.

drop policy if exists rh_signer_ma_piece on public.rh;
create policy rh_signer_ma_piece on public.rh for update to authenticated
  using (
    data ->> 'genre' = 'piece'
    and coalesce(data ->> 'partage', '') = 'true'
    and public.est_ma_fiche(data ->> 'staffId')
    and not (data ? 'fichier')
  )
  with check (
    data ->> 'genre' = 'piece'
    and coalesce(data ->> 'partage', '') = 'true'
    and public.est_ma_fiche(data ->> 'staffId')
    and (data ? 'fichier')
  );

drop policy if exists rh_fichiers_deposer_le_mien on storage.objects;
create policy rh_fichiers_deposer_le_mien on storage.objects for insert to authenticated
  with check (bucket_id = 'rh'
    and (storage.foldername(name))[2] = 'partage'
    and public.est_ma_fiche((storage.foldername(name))[1]));

-- L'envoi se fait en « upsert » : le serveur peut demander aussi le droit
-- de remplacer, sur le même dossier et rien d'autre.
drop policy if exists rh_fichiers_remplacer_le_mien on storage.objects;
create policy rh_fichiers_remplacer_le_mien on storage.objects for update to authenticated
  using (bucket_id = 'rh'
    and (storage.foldername(name))[2] = 'partage'
    and public.est_ma_fiche((storage.foldername(name))[1]))
  with check (bucket_id = 'rh'
    and (storage.foldername(name))[2] = 'partage'
    and public.est_ma_fiche((storage.foldername(name))[1]));
