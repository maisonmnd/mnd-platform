# Le modèle de la relance avec le lien « Régler »

Écrit le 17 décembre 2026, avec la vague E des Portes du paiement (L02 : les
relances portent le lien « Régler » ; DD : un modèle jumeau de
`rappel_de_reglement`, Tap & Go reste sur la page).

La relance d'une facture (`relances-factures`, J+1, J+3, J+7 et J+14 à 10 h,
jamais le dimanche) part aujourd'hui avec `rappel_de_reglement`, dont le
bouton compose le numéro Tap & Go. Celui-ci est son jumeau : même appel, même
jour, même reste, même bouton à adresse, mais le bouton mène à la page
« Régler » de la facture (KkiaPay : Mobile Money et carte ; Tap & Go à côté
tant que le reste n'a pas bougé). Seul le corps change : l'ancien dit « votre
téléphone compose le numéro de paiement », ce qui serait faux ici.

La règle qui l'écrit vit dans `supabase/functions/relances-factures`
(`faisPartir`, ⑥ LE MESSAGE) : une facture SEULE, hors formule, quand le
modèle est nommé ; le jeton est demandé à `terminer-et-regler` (action
`lien`, seule à en tirer un). Le rappel du point (`rappel_du_point`) et les
pièces d'une formule gardent leur bouton d'avant. Le banc
`scripts/verifie-les-relances.mjs` le tient. À reporter dans le document
vivant des modèles (Claude Docs) le jour du dépôt chez Meta.

## `rappel_de_reglement_en_ligne`

| Champ | À saisir chez Meta |
| --- | --- |
| Nom | `rappel_de_reglement_en_ligne` |
| Catégorie | Utilitaire (UTILITY) : le rappel d'une facture due, sans offre |
| Langue | Français (fr) |
| En-tête | aucun |
| Corps | voir ci-dessous, mot pour mot |
| Pied de page | aucun |
| Boutons | un bouton à adresse (URL dynamique) : « Régler » |

Corps :

> Bonjour {{1}}, un petit rappel de la Maison MND : votre facture du {{2}} attend encore son règlement, reste {{3}}. Touchez « Régler » pour la payer en ligne, par Mobile Money ou par carte. Si c'est déjà fait, merci, et ne tenez pas compte de ce message.

Variables, avec l'exemple à donner à Meta :

- `{{1}}` l'appel de la cliente, tel que la fiche le dit. Exemple : `Madame Awa`.
- `{{2}}` le jour de la facture. Exemple : `12 décembre 2026`.
- `{{3}}` le reste à régler. Exemple : `25 000 F`.

Le bouton « Régler » :

- Type : adresse (URL), **dynamique**.
- Adresse : **la même base que le bouton de `rappel_de_reglement`**, déjà
  approuvée chez Meta : l'adresse publique de la Maison, suivie de
  `/trone/payer.html?tg={{1}}`. La base se recopie depuis le modèle
  approuvé, dans le gestionnaire de Meta : elle ne s'écrit pas ici (le dépôt
  est public, aucun nom de domaine n'y entre).
- Suffixe `{{1}}` : `r-` suivi du jeton du lien, quatorze signes. Exemple :
  `r-k7m2p9q4x8z3wa`. La page `payer.html` le mène à `regler.html?r=<jeton>`.

Ne jamais écrire le mot « code » dans le corps ni dans le bouton : Meta range
alors le modèle en authentification.

**Secret Supabase** : `WA_TEMPLATE_RELANCE_REGLER = rappel_de_reglement_en_ligne`,
posé APRÈS l'approbation de Meta, lu par la fonction `relances-factures`.
Tant qu'il n'est pas posé, rien ne change : la relance part avec
`rappel_de_reglement` et son bouton Tap & Go, comme avant (et rien ne part
si Tap & Go est éteint, comme avant). Posé, la relance d'une facture seule
porte le lien ; si le lien ne vient pas (la fonction `terminer-et-regler` ne
répond pas, ou la table des liens manque), elle retombe sur l'ancien modèle
et son bouton Tap & Go, ou se tait si Tap & Go est éteint
(`sans-lien` au journal de la tournée).

**Au Trône** : Paramètres › Relances, « Vérifier », dit si le modèle est
nommé (la longueur du secret, rendue par la fonction en GET). La page des
modèles Meta le connaît sous « Relance de facture, en ligne ».

Si Meta refuse l'Utilitaire, déposer en Marketing sans rien changer au corps.
