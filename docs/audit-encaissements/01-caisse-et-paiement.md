# Audit · la caisse et le paiement

Mission du 25 décembre 2026 (« Refonte de la caisse et autonomie opérationnelle d'Opale »), phase A. Tronc audité : d34faa7d0. Les chemins sont relatifs à la racine du dépôt. Les bancs sont rattachés par leur nom ; aucun n'a été lu ni lancé pour cet audit (ils sont lancés dans la phase H).

Légende des états : F fonctionnelle · P partielle · I interface seule · R redondante · O obsolète · NV non vérifiable.

## 1. Constat : la caisse (`src/apps/trone/routes/vente/Caisse.tsx`, 5 558 lignes)

### 1.1 Structure de l'écran
- Vues de la page (`vue` = jour / vente / restes / plus, l.675). « jour » affiche `LaJournee` (l.4006), « restes » `LesRestesDus` (l.4014), « plus » des liens et `DepenseEnUnePhrase` (l.4015-4037).
- Tête de fiche : la cliente ou « Nouvelle vente », un résumé, puis le gros montant `aPayerXof` « à payer » (l.4115-4130 ; calcul l.1302).
- Grille des blocs `trv-stk-blocs` : deux colonnes, une seule sous 760 px (l.4131). Chaque bloc est un `TempsDeLaCaisse` (l.207-229) : `section`, titre, état, `fieldset disabled={verrou}`. Ses props `resume`, `ouvert`, `onBascule` et l'état `tempsOuvert` (l.670) ne servent plus : les blocs ne se replient plus.
  1. « Elle » (l.4132-4254) : cliente, longueur, liste « Rituel » avec « Vente libre », mentions offert / forfait bougé / remise à reporter.
  2. « Ce qu'elle prend » (l.4255-4692) : état vide (l.4260), reste de facture en lecture seule (l.4272), genre V5 (l.4307), pièce reprise (l.4371-4487), lignes (l.4489-4554), recherche et catalogue repliable (l.4561-4659), sous-total, remise du rendez-vous, déjà reçu, acompte à vérifier et « Net à payer » (l.4660-4691).
  3. « Les remises » (l.4695-4899), masqué quand le ticket est verrouillé.
  4. « La Gamme » (l.4904-4961).
  5. « Le pourboire » (l.4968-5013).
  6. « Le paiement » (l.5014-5341) : « Qui encaisse ? », `DeposerUneCapture`, le voyage dit en clair, le verrou avec « Rouvrir », `<LePaiement>` (tuiles, choix, frais, avoir, carte, monnaie, parts, devise, caisse, date), panneau du serveur, « Envoyer le lien Régler », case du reçu WhatsApp.
- Hors grille : `PanneauMndPay` (l.5343), messages vente fermée (l.5374), avis V5 (l.5383), moyen refusé (l.5403), reprise changée (l.5407), bouton du paiement en partie (l.5420), alerte de crédit (l.5430).
- Barre du bas sur bureau `trv-ticket__pied`, collante (l.5451-5501) : Net à payer, moyen, caisse, « Enregistrer non payé », Encaisser ; condition de désactivation longue (l.5488) et `title` qui explique (l.5489).
- Barre mobile `trv-totalbar`, fixe sous 1 100 px (l.5509-5545 ; `vente.css` l.1049-1065) : mêmes gardes recopiées.
- Le total paraît trois fois (tête, « Net à payer », barre). Le reste à payer est `resteApresParts` (l.1968).

### 1.2 Modes et contextes
- Contexte par l'adresse : `rdv`, `client`, `facture`, `moyen`, `formule`, `carte`, `avoir`, `cagnotte`, `foyer`, `repas`, `capture`, `especes`, `collecte` (l.1802-1827), lus par `lisLAdresse` (l.1837-1907 ; pur dans `caisse/adresse-de-la-caisse-pur.ts:250`). Refus dit à l'écran (l.3996).
- Genre de la vente : `GenreDeLaVente` = panier / reste-facture / echeance / carte / verser-avoir (`caisse/ce-qu-elle-prend-pur.ts:57`), lu l.1271 ; autorisations par genre (`partsOffertes`, `partielOffert`, `pourboireOffert`, `deviseOfferte`, `recuOffert`) l.172-178 et 417 du même fichier.
- Rendez-vous connu : `ouvreLeRendezVous` (l.1668 et suiv.), `choisirRituel` (l.441-520) ; pièce existante → `rituelFige` (l.1163-1211) par `repriseDeLaPiece` (`encaissement-pur.ts`).
- Vente libre et produits : `add` / `dec` (l.902-924), catalogue `groups` (l.798-855) ; sur un rituel figé, seuls les produits s'ajoutent.
- Acompte : `acompteVerifie` / `acompteAVerifier` (l.1107-1129), `lAcompteAMonter`, `acompteDejaSurLaPiece` (`caisse/lignes-du-rituel-pur.ts:106-114`).
- Solde d'une facture : `ouvreLeReste`, `resteDePiece` (l.1226) ; écriture l.3145-3278.
- Abonnement (échéance) : `ouvreLEcheance`, écriture l.2875-3079 par la RPC `verseSurLAbonnement`, idempotente par `idDuGeste`.
- Avoir : le verser (`ouvreLAvoir`, `depotDeLAvoir`) ; le consommer comme part (l.1933-1949).
- Carte cadeau : `ouvreLaCarte`, identifiant stable gardé 24 h dans localStorage, `encaisseLaCarte` / `vendsUneCarte`.
- Devise : `fxOn`, `fxCode`, `fxRate` (l.313-315), `fxAmount` (l.2007).
- Paiement fractionné : `parts` (l.540), `ajouteLaPart` / `retireLaPart` (l.2168-2205). Paiement en partie : `partielPossible` (l.2117), bouton l.5420. Non payé : `nonPayePossible` (l.2141-2154), vente libre et fiche cliente seulement.
- Lien à distance : `envoieLeLienRegler` (l.2774-2784). Repas : `ouvreLeRepas`, écriture l.3626. Foyer et payeur : `posPayerId` (l.1956).

### 1.3 Étapes
« Suivant : le pourboire » (l.4960) et « Suivant : le paiement » (l.5011) ne font que défiler (`vaAuBloc`, l.1477). Tous les blocs restent affichés ; le paiement est toujours visible. Seul verrou : `verrou = !!pieceEmise` (l.619), pièce émise pour le serveur.

### 1.4 Remises
- Par ligne : `setLineDisc` (l.933) ; `discEff` = max(remise de ligne, remise Gamme) pour un produit (l.936-957) ; arrondi au 500 F supérieur. La légende dit toujours « remise −x % » (l.4522) ; les pastilles de réglage sont cachées sous 1 100 px ou au doigt (`vente.css` l.1032-1036).
- Globale : pastilles jusqu'à `tauxPermis` ; 50 % et 100 % direction seule ; remise Gamme ; remise manuelle en F plafonnée par `plafondDeRemiseXof` (l.4695-4899).
- Codes : « Remise à son nom », mercredi, places limitées (l.985-1084) ; `leTicket` applique « le code gagnant écarte les remises déjà posées » ; `honoreLeCode` idempotent (l.3644, déclencheur 0093).
- Remise reportée et forfait bougé : l.1137-1156. Cumul sur la pièce : `globalDiscountXof` (pièce neuve, l.3515-3620).

### 1.5 Pourboire et recommandation
- Pourboire : pastilles 500 à 10 000 plus champ libre ; « déjà reçu » (l.1973) ; merci MTN (l.1978) ; `duEnEspeces = reste + pourboire` (l.1994). Partage : `addTipPartage` (l.3634 ; `src/shared/tips.ts:106-123`).
- La Gamme (`AuBonMoment`, `AvantDePartir`, l.4904-4961) défile d'elle-même à l'ouverture d'un rendez-vous (l.1484-1489). Soins offerts : `soinsDispo` / `offreLeSoin` / `retireLeSoin` (l.1490-1513), une par ticket, consommé seulement si sa ligne est encore offerte (l.3659).

### 1.6 États vides, chargement, erreur
Vide (l.4260, `ticketVide` l.1985). Chargement : `attendreLaPieceAuServeur` (24 × 250 ms, l.173), `demandeEnVol` (l.603), `useLaCollecteARapprocher` ; aucun indicateur global. Erreurs : adresse refusée (l.3996), vente fermée (l.5374), avis V5 et refus du serveur avec « Réessayer » sous le même identifiant (l.5383), moyen refusé (l.5403), reprise changée (l.5407), plafond de crédit qui avertit sans bloquer (l.2125-2131, 5430), `RAISON_DU_REFUS` (`caisse/la-piece-a-regler-pur.ts:51`).

### 1.7 Largeur
Aucune largeur minimale (`min-width: 0`). Ruptures : 760 px (une colonne), 1 100 px (barre mobile fixe, barre du bureau cachée, pastilles repliées), 420 px (tuiles sur trois colonnes). Cibles tactiles 44 px.

## 2. Constat : le paiement

### 2.1 États et stockage
- Pièce (`invoices`, jsonb) : `status` envoyée / payée / annulée, qui suit l'argent (`invoiceSoldee`, `repriseDeLaPiece`). Journal `payments[]` ; préfixes : `ip-`, `pay-` comptoir ; `kkia-`, `mtn-` serveur ; `esp-<déclaration>` espèces d'un TPE ; `equipe-…`.
- Collecte MTN (`collectes_mtn`, 0200) : `etat` demande / attente / sans-reponse / recu / refuse ; `pose_le`, `a_rapprocher`, `rapprochee` (0300) ; contrainte `montant = reste + pourboire` ; lecture direction seule.
- FedaPay (`mnd_pay`, 0133) : écrit par la fonction et son webhook seulement.
- Registre `payments` (0012) : clé = transaction KkiaPay ; `aRapprocherDe` / `aRapprocherXof`.
- Pas d'état « déclaré » uniforme ; « remboursé » = retrait d'un versement (0282, direction, motif) ou avoir rendu ; pas de statut « remboursée ».

### 2.2 Idempotence et validation
- Serveur : `verse_sur_la_piece` (0266, remplacée 0297) : verrou de ligne, refus du doublon sur la pièce ou son rendez-vous, reste puis merci (`pose_le_merci_a_son_jour`), borne 0–10 M, `service_role`. `range_au_registre`, `range_sur_sa_piece`, `tranche_la_part`, `tranche_l_excedent_mtn` (0300). Références réservées : `references_mtn` (0281), `references_kkiapay` (0299), libérées en quittant et à `pagehide` (l.624-643).
- Comptoir : la pièce est calculée et écrite dans le navigateur (`setInvoices` + `verseSurLaPiece`). Aucune RPC ne valide le montant. Gardes L15 (`veille`, `relisLaVenteEtSesPieces`, `relisLaPiece`, l.1325-1426) et `pieceJumelleAuServeur` (`la-piece-a-regler-pur.ts:230`).
- Garde 0295 : un versement du serveur perdu par une écriture du navigateur revient ; les versements du comptoir (`ip-`, `pay-`) ne sont pas protégés ; `doubleEncaissement` est marqué mais lu nulle part dans `src/`.
- Usage d'avoir non idempotent : `creditMovementsStore.set(prev => [...prev, { id: uid(), kind: 'usage', invoiceId: inv.id }])` trois fois (l.3203-3207, 3420-3424, 3819-3824) ; `credit_movements` sans unicité sur (invoiceId, kind) (0010) ; seul `avoir_solde_suffisant` (0015:69-85) borne le solde.
- Partage du pourboire non idempotent dans `checkout` (`tp-${uid()}`, `tips.ts:117`) ; dans `fermeSurLArgent`, `pourboireAPartager` (`la-piece-a-regler-pur.ts:275`) l'empêche.

### 2.3 Double clic
`submitting` (l.2836), `encaisseEnCours`, `demandeEnVol` (l.603), `generation.current` (l.583), `occupe` (l.586) : protègent l'onglet ouvert seulement.

### 2.4 Webhooks
KkiaPay : secret comparé à temps constant, montant redemandé à l'API, 200 même refusé, `noteLeSousPaiement` (l.411-418). FedaPay : HMAC-SHA256, tolérance 300 s, 401 si refusé. Rappel MTN : sans signature, déclenche une relecture seulement. Relèves : registre toutes les 5 min (0280), devis et Boutique 5 min (0294), MTN 2 min (0200).

### 2.5 Monnaie et parts
`renduDeMonnaie`, `billetsRonds` (`caisse-fluide-pur.ts`), `especesCourtes` (l.2005) ; parts + `resteDuTicket` (l.1968), `ajouteLaPartEnEspeces` (l.2158), frais du terminal par part (l.2168-2203). `versementsDuTicket` crée un versement par nature d'argent (Acompte, comptant, Avoir).

### 2.6 Crédits : double consommation

| Crédit | Consommation | Idempotence |
|---|---|---|
| Acompte | `leTicket`, `lAcompteAMonter` | oui (`acompteDejaSurLaPiece`) |
| Avoir (usage) | l.3203, 3420, 3819 | non (`id: uid()`), plafonné par 0015 |
| Carte cadeau | `encaisseLaCarte` | refus si déjà réglée ; au-delà NV |
| Abonnement | RPC `verseSurLAbonnement` | oui (`idDuGeste`) |
| Code promo | `honoreLeCode` + 0093 | oui |
| Soin offert | conditionné à sa ligne (l.3659) | à confirmer |

### 2.7 À distance
« Envoyer le lien Régler » émet la pièce, pose le jeton, ouvre la conversation avec le message prêt ; jamais marqué « envoyé » (`ditLeLienRegler`, `la-piece-a-regler-pur.ts:263`). Serveur : `regler-la-seance` (lire, regler, rattraper, poser-le-registre ; `liens_de_reglement`, 0301), `terminer-et-regler`.

### 2.8 Pourboire et chiffre d'affaires
`tipXof` à part ; `lesPourboiresDuPassage` pose le pourboire à son jour et sa caisse ; serveur « reste d'abord, puis merci » (0297). Reçu : exclut Acompte, Avoir, frais de carte.

### 2.9 Rapprochement
`collectes_mtn.a_rapprocher` / `rapprochee` ; `etatDuRapprochement` (`ce-que-savait-la-fenetre-pur.ts:176-191`) ; registre `payments` avec `aRapprocherDe`, `range_au_registre`, `marque_pas_a_elle`. RLS `staff_all for all` sur `payments` (0012) : toute l'équipe peut écrire au registre ; seul l'effacement est direction (0264).

### 2.10 Captures
Lecture par IA (`DeposerUneCapture.tsx`, `lisUneCaptureDeposee`), masquée sans `CHANTIER_CAPTURE`. Elle remplit des champs (moyen, montant, référence ; date pour la direction, l.2371-2382) et n'écrit rien. « Inscrite » seulement si un versement neuf est sur la pièce (`laCaptureEstEcrite`, `les-entrees-de-la-vente-pur.ts:168`). Une capture ne confirme jamais seule un paiement.

## 3. Matrice

| Fonctionnalité | Référence | État | Règle métier | Dépendances | Bancs (par le nom) | Risque | Recommandation |
|---|---|---|---|---|---|---|---|
| Vues de la page (jour / vente / restes / plus) | Caisse.tsx:675, 4006-4037 | F | La caisse ouvre sur la journée | LaJournee, LesRestesDus | banc-la-caisse-du-jour, banc-la-caisse-au-jour | aucun | Conserver : entrée naturelle d'une caisse unique |
| Tête de fiche, gros « à payer » | 4115-4130, 1302 | F | `aPayerXof` du genre courant | genre, ticket | verifie-la-caisse-simplifiee | aucun | Conserver : le futur total vivant |
| Total affiché trois fois | 4115-4130, 4660-4691, 5451-5545 | R | même nombre, trois affichages | aPayerXof, resteApresParts | — | écart si un seul est corrigé | Simplifier : une source |
| Blocs `TempsDeLaCaisse` (resume/ouvert/onBascule, `tempsOuvert`) | 207-229, 670 | O | ne se replient plus | fieldset verrou | — | aucun | Retirer les vestiges |
| Contexte par l'adresse | 1802-1907 ; adresse-de-la-caisse-pur.ts:250 | F | l'adresse ouvre la bonne vente | lisLAdresse | verifie-l-adresse-de-la-caisse | gardé par la relecture | Automatiser : base du contexte déduit |
| Genre de la vente | 1271-1311 ; ce-qu-elle-prend-pur.ts:57-178 | F | chaque genre ouvre ou ferme parts, pourboire, devise, reçu | — | verifie-la-caisse-simplifiee | aucun | Conserver : juge unique du contexte |
| Rendez-vous connu | 441-520 | F | rituel au prix ; figé ne repose pas | catalogue | banc-la-caisse-simplifiee | doublon gardé par `rituelFige` | Conserver |
| Pièce reprise | 1117-1211, 3283-3507 ; encaissement-pur | F | journal = existants + nouveaux | separeLaGamme | banc-la-piece-reprise, verifie-la-piece-reprise | jumelle gardée | Conserver ; fusionner l'écriture |
| Vente libre, produits | 798-924, 936-957 | F | produits seuls sur un figé | stock | verifie-la-caisse-fluide | stock décrémenté au navigateur (3797-3816) | Conserver |
| Acompte | 1107-1129 ; lignes-du-rituel-pur:106-114 | F | déduit une fois | rdv | banc-c-est-regle | gardé | Conserver |
| Solde d'une facture | 3145-3278, 4272 | F | — | resteDePiece | banc-c-est-regle | avoir non idempotent (3203) | Fusionner ; corriger l'avoir |
| Échéance d'abonnement | 2875-3079 | F | RPC idempotente | verseSurLAbonnement | verifie-le-serveur-de-l-abonnee | faible | Conserver : modèle |
| Carte cadeau | ouvreLaCarte ; CartesCadeaux.tsx | P / NV | identifiant 24 h ; refus si réglée | localStorage | verifie-cartes-cadeaux | identifiant perdu si stockage vidé | Compléter : identifiant réservé au serveur |
| Verser un avoir | depotDeLAvoir | F | identifiant stable | creditMovementsStore | verifie-avoir-rendu | faible | Conserver |
| Consommer un avoir | 1933-1949, 3203, 3420, 3819 ; 0015:69-85 | P | usage ≤ solde | posAccount | — | double consommation si checkout rejoué | Compléter : `usage-<inv.id>` + unicité en base, en premier |
| Devise | 313-315, 2007 | F | taux saisi | fxRate | — | taux faux | Conserver |
| Parts | 540, 2158-2205, 1968 | F | frais par part | resteDuTicket | banc-partager-un-paiement | `partsDebordent` | Conserver : cœur du règlement permanent |
| Paiement en partie | 2117, 5420 | F | — | partielOffert | banc-c-est-regle | — | Conserver |
| Enregistrer non payé | 2141-2154, 3947-3957 | P | vente libre et fiche seulement | ClientPicker | — | faible | Compléter si la règle le permet |
| Lien Régler | 2774-2784, 5299 ; la-piece-a-regler-pur:238-263 | F | message prêt, jamais marqué envoyé | regler-la-seance, 0301 | verifie-le-lien-d-une-piece, verifie-regler-la-seance | pièce payée en ligne et au comptoir : refusé côté serveur seulement | Conserver ; montrer l'état du lien |
| Moyens du serveur (MTN, KkiaPay, QR) | 2235-2351, 2577-2636, 5255 ; la-piece-a-regler-pur:103-221 | P | seulement rendez-vous sans pièce, ticket = rituel | verse_sur_la_piece | verifie-collecte-mtn, verifie-le-kkiapay-chapchap | faible | Compléter : vente libre et reprise |
| FedaPay | 1416-1426, 5343 ; MndPay.tsx | NV | garde L15 | mnd-pay-webhook | banc-mnd-pay-caisse | `onPayee` rejoué relance checkout | Vérifier |
| Boutons « Suivant » | 4960, 5011, 1477 | I | défilement | — | — | aucun | Retirer |
| Remise par ligne | 933-957, 4522 ; vente.css:1032-1036 | P | % toujours lu ; réglage caché au doigt | discFor | verifie-la-caisse-fluide | aucun | Simplifier |
| Remise globale, manuelle, Gamme, codes | 4695-4899, 269-272, 985-1084, 3644 | F | plafonds par rôle ; code gagnant écarte | tauxPermis, 0093 | — | faible | Conserver ; une seule lecture « ce qui baisse le prix » |
| Soins offerts | 1490-1513, 3659 | F | une par ticket | soinPose | — | faible | Conserver |
| La Gamme | 1455-1489, 4904-4961 | F | défile à l'ouverture | useLaGammeAuBonMoment | verifie-la-gamme-payee-a-la-caisse | aucun | Conserver ; suggestion dans le ticket |
| Pourboire (saisie) | 1973-2000, 4968-5013 | F | interdit en V5 | pourboireOffert | banc-les-pourboires | aucun | Conserver |
| Pourboire (partage, checkout) | 3634 ; tips.ts:106-123 | P | une ligne par bénéficiaire | tipsStore | verifie-un-pourboire-par-rituel | doublon si checkout rejoué | Compléter : `pourboireAPartager` dans checkout |
| Pourboire (partage, serveur) | 2652-2723 ; la-piece-a-regler-pur:275 | F | une fois par pièce | — | verifie-un-pourboire-par-rituel | faible | Conserver : modèle |
| Moyen habituel | 1538-1552 ; caisse-fluide-pur | F | le plus fréquent des 6 derniers | historique | verifie-la-caisse-fluide | — | Conserver |
| Monnaie à rendre | 2002-2005 ; LePaiement.tsx | F | billets ronds | renduDeMonnaie | verifie-la-caisse-fluide, verifie-le-paiement | aucun | Conserver |
| `LePaiement` (affichage) | LePaiement.tsx ; 5071-5318 | F | ne décide d'aucun argent | ce-qu-elle-prend-pur:94-170 | verifie-le-paiement | aucun | Conserver |
| Références MTN / KkiaPay | 2047-2091, 3084-3099 ; 0281, 0299 | F | réservée au serveur, libérée en quittant | references_* | verifie-le-releve-mtn, verifie-le-solde-kkiapay | faible | Conserver |
| Frais de carte / terminal | 3111-3120, 2168-2203, 2357 | F | par part ; offrir = direction | réglages | banc-des-frais-de-carte | exclus du reçu | Conserver |
| Caisse et date de vente | 722-786, 289 | F | changement direction | cashboxesStore | banc-du-tri-des-caisses | « ne comptera pas aujourd'hui » | Conserver |
| Qui encaisse ; droits | 650-654, 5019 ; usePeutEncaisser.ts | F | — | peutEncaisser | — | aucun | Conserver |
| Lecture d'une capture | DeposerUneCapture.tsx ; 2371-2382 | F (chantier) | remplit, n'écrit rien | lisUneCaptureDeposee | verifie-la-capture-qui-s-encaisse | aucun | Conserver : jamais une preuve |
| Voyage (capture, TPE, collecte) | 2403-2493 ; les-entrees-de-la-vente-pur:143-168 | F | inscrite si un versement neuf existe | TPE, collecte-mtn | verifie-le-tpe-de-poche | faible | Conserver |
| TPE de poche, TPE KkiaPay | TpeDePoche.tsx ; kkiapay-tpe | NV | — | — | verifie-le-tpe-de-poche, verifie-le-tpe-kkiapay | NV | Vérifier avant d'y toucher |
| `checkout` en quatre chemins | 2789-3963 | R | chaque chemin recopie versements, avoir, reçu, rendez-vous | tout | banc-la-caisse-simplifiee, verifie-une-seule-regle-de-pose | correction sur un chemin, pas les autres | Fusionner : un plan d'écriture pur |
| Barres bureau et mobile | 5451-5501, 5509-5545 | R | mêmes gardes recopiées | — | — | actif d'un côté, bloqué de l'autre | Fusionner : un juge `peutEncaisser(état)` |
| Écran de réussite | 4054-4112 ; apres-l-encaissement.ts | F | avis Google à la première venue ; prochain rituel | AccordAuComptoir | — | aucun | Conserver |
| Reçu WhatsApp | 3826-3901 | F | clé du reçu par versement | cleDuRecu | verifie-elle-l-a-deja-envoye | gardé | Conserver |
| États vides, chargement, erreur | 173, 603, 3996, 4260, 5374-5430 | P | phrases claires, pas d'indicateur global | — | — | gardé par `submitting` | Compléter : un état « en cours » |
| Adaptation | vente.css 760 / 1 100 / 420 | F | pas de largeur minimale | — | — | aucun | Conserver ; règlement collant à droite |
| Porte du serveur `verse_sur_la_piece` | 0266, 0297 | F | verrou, doublon refusé, borne | service_role | verifie-une-seule-porte | faible | Conserver ; la faire emprunter au comptoir |
| Garde 0295, `doubleEncaissement` | 0295 | P | serveur protégé, comptoir non ; marque lue nulle part | — | verifie-les-versements-se-reunissent | versements du comptoir perdus ; marque sans suite | Compléter |
| Écriture de la pièce au navigateur | 3515-3620 ; L15 1325-1426 | P | relecture avant écriture | magasins | verifie-revue-vente-bis | course entre postes ; montant non validé | Déplacer vers une RPC à terme |
| Registre `payments`, RLS | 0012, 0264, 0299, 0300 | P | clé = transaction KkiaPay | — | verifie-la-releve-du-registre | toute l'équipe écrit | Compléter : écriture service_role / direction |
| Collectes MTN | 0200, 0281, 0300 | F | `montant = reste + pourboire` | collecte-mtn | verifie-collecte-mtn | faible | Conserver |
| Webhooks KkiaPay, FedaPay, rappel MTN | kkiapay-webhook, mnd-pay-webhook, mtn-momo-rappel | F | secret / HMAC / relecture | — | verifie-le-kkiapay-chapchap, verifie-regler-par-fedapay | faible | Conserver |
| Retrait d'un versement | 0282 | F | direction, motif | — | — | aucun | Conserver |
| Anti double clic | 267, 583-603, 2836 | F | l'onglet ouvert | — | — | — | Conserver ; compléter par l'idempotence en base |
| Plafond de crédit | 2125-2131, 5430 | P (choix) | avertit sans bloquer | réglages | — | dette au-delà | Conserver : décision métier |

## 4. Les dix points pour une caisse unique et adaptative

1. Rendre l'argent idempotent avant l'interface : identifiants dérivés pour l'usage d'avoir (`usage-<inv.id>`) et le partage du pourboire (`pourboireAPartager` déjà là), unicité en base sur `credit_movements`.
2. Un seul juge du contexte : réunir `lisLAdresse`, `GenreDeLaVente`, `rituelFige`, `resteDePiece`, `acompteVerifie`, `moyenHabituel` en une fonction pure `contexteDeLaVente`.
3. Un seul chemin d'écriture : un plan pur (pièce, versements, avoir, pourboires, stock, rendez-vous, code, soin, reçu), appliqué une fois.
4. Le comptoir par la porte du serveur, ou protégé comme elle : étendre 0295 aux `ip-` et `pay-`, afficher `doubleEncaissement`.
5. Garder les protections (L15, `generation`, `submitting`, références, « Réessayer », `honoreLeCode`).
6. Le règlement permanent est presque là : retirer les vestiges, coller le règlement sur bureau, garder la barre fixe au téléphone.
7. Une seule barre d'action et un seul juge du bouton, qui rend le libellé et la raison.
8. Ouvrir les moyens du serveur à la vente libre et à la pièce reprise, pièce émise et relue d'abord.
9. Remises lisibles et réglables partout, en une seule lecture « ce qui baisse le prix », plafonds par rôle gardés.
10. Consolider l'arrière-boutique : RLS du registre, identifiant de carte cadeau au serveur, relire `MndPay.tsx`, `TpeDePoche.tsx`, `CartesCadeaux.tsx` contre un rappel de `checkout` ; la capture reste un remplissage.
