/* L'ADRESSE PUBLIQUE, CÔTÉ PAGE — 17 décembre 2026 (les Portes du paiement,
   vague E, L06 ; critique #12).

   Le dépôt est public : aucun nom de domaine ne s'y écrit. La page, elle,
   connaît la sienne. Le Trône publié vit à `<origine>/trone/` (BASE_URL du
   site), payer.html et regler.html à côté ; au poste de développement, tout
   est à la racine, et payer.html aussi (public/). Les fichiers purs
   reçoivent ce dossier en paramètre (`lienTapGo`, `paiementTapGoDeLaPiece`).
   Côté serveur, la même adresse vient du secret `MND_ADRESSE_PUBLIQUE`
   (`originePublique`, shared/lien-d-une-piece-pur.ts). */

/** Le dossier public du Trône, barre finale comprise (« https://…/trone/ »). */
export const dossierDuTrone = (): string =>
  (typeof window === 'undefined' ? '' : `${window.location.origin}${import.meta.env.BASE_URL}`);
