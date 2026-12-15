# Le modèle du rappel du 1er

Écrit le 15 décembre 2026, avec le lot 2 de L'équilibre du dirigeant
(maquette `public/maquette-l-equilibre-du-dirigeant.html` v3, arbitrage 6 :
« Opale la rappelle sur son WhatsApp le 1er au matin, avec le montant arrêté
et un toucher Versée »).

Le rappel part du numéro de la Maison vers le seul souverain, le 1er du mois
dès 7 h, une fois. Quand le souverain a écrit à la Maison dans les 24 h, il
part en message libre avec un bouton « Versée » et ne demande aucun modèle.
Hors de cette fenêtre, WhatsApp n'accepte qu'un modèle approuvé : celui-ci.

La règle qui l'écrit vit dans `src/shared/la-dime-pur.ts` (`composantsDuRappel`,
`texteDuRappel`, `idDuBoutonVersee`), recopiée dans
`supabase/functions/cloture-du-jour` (bloc ⟨dime⟩). Le toucher revient par
`whatsapp-webhook`, qui le relaie à `cloture-du-jour` (préfixe `dime-versee:`).
Le banc `scripts/verifie-l-equilibre-du-dirigeant.mjs` tient la règle, la
copie et le relais ensemble. À reporter dans le document vivant des modèles
(Claude Docs) le jour du dépôt chez Meta.

## `rappel_du_premier`

| Champ | À saisir chez Meta |
| --- | --- |
| Nom | `rappel_du_premier` |
| Catégorie | Utilitaire (UTILITY) : un rappel personnel, sans offre |
| Langue | Français (fr) |
| En-tête | aucun |
| Corps | voir ci-dessous, mot pour mot |
| Pied de page | aucun |
| Boutons | une réponse rapide : « Versée » |

Corps :

> Bonjour {{1}}, la dîme de {{2}} est arrêtée : {{3}}. Touchez « Versée » une fois versée.

Variables, avec l'exemple à donner à Meta :

- `{{1}}` le prénom du souverain. Exemple : `Awa`.
- `{{2}}` le mois et l'année. Exemple : `novembre 2026`.
- `{{3}}` le montant arrêté. Exemple : `30 000 F`.

Le bouton « Versée » porte un identifiant posé à l'envoi
(`dime-versee:<maison>:<aaaa-mm>`). Le toucher note le versement du mois au
Trône, au nom de la Maison, sans paroisse ni pièce : elles se complètent
ensuite dans Finances › L'équilibre. Un second toucher ne note rien de plus.

**Secret Supabase** : `WA_TEMPLATE_DIME = rappel_du_premier`, posé APRÈS
l'approbation de Meta, lu par la fonction `cloture-du-jour`. Tant qu'il n'est
pas posé, le rappel ne part que dans la fenêtre de 24 h. Hors fenêtre, il ne
part pas sur WhatsApp, mais la notification du Trône (« Un engagement du
1er ») part, et le Conseil du matin porte sa ligne.

**Ce qui reste au Trône** : le fil de la conversation, que lit aussi un
gérant, ne garde que « Un engagement du 1er à honorer (le détail au Trône,
réservé au souverain). », sans le mot ni le chiffre. Le message parti, lui,
les porte. Si Meta refuse l'Utilitaire, déposer en Marketing sans rien
changer au corps.
