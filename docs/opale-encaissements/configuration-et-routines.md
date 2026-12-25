# Opale · encaissements — configuration, permissions, routines, règles

## 1. La configuration d'Opale (le bureau)

Un seul réglage, dans le document `mnd_settings` (clé `bureau`), posé par la direction depuis le panneau du bureau (Aujourd'hui ou La journée, pas au téléphone) :

| Champ | Valeurs | Effet |
| --- | --- | --- |
| `bureau.mode` | absent ou `essai` (défaut) | la routine lit l'horizon, juge chaque dossier, écrit son compte rendu dans `clotures_de_grenat`, et ne touche à rien |
| | `actif` | la routine fait seule les gestes sûrs (ci-dessous) |
| | `eteint` | la routine répond « éteint » sans rien lire ; le panneau du Trône vit toujours |
| `bureau.emissionSeule` | absent ou `false` (défaut) | Opale propose la facture d'un prix sûr et attend « Valider » |
| | `true` (choix O03) | au Trône, « Valider les N prêts » émet les factures des prix sûrs sans toucher chacune ; le serveur n'émet jamais |

Le secret `WA_TEMPLATE_RDV_A_EU_LIEU` (fonction `cloture-du-jour`) porte le nom du modèle Meta de la question à l'équipe. Absent : aucune question ne part, le dossier reste dans « Attend une information », et le compte rendu le dit.

## 2. Qui peut quoi

| Qui | Peut | Ne peut pas |
| --- | --- | --- |
| **Opale, routine serveur** (mode actif) | passer honoré un rendez-vous réglé en entier ; relier une pièce orpheline quand un seul candidat existe ; déposer le reçu d'une pièce soldée en salle d'attente (sept jours au plus après le règlement) ; écrire l'état que l'équipe a dit ; poser la question à l'équipe ; dire le rapport du soir à la direction | émettre une facture ; envoyer une facture non réglée (règle du 14 novembre 2026) ; lire ou poser un prix ; poser ou retirer un paiement ; poser une remise ; effacer quoi que ce soit |
| **Opale au Trône** (le panneau) | tout ce qui précède, plus émettre la facture d'un prix **sûr** (`prixEstSur`) d'un rendez-vous honoré, après « Valider », ou seule si `emissionSeule` | un prix douteux (comptage absent, longueur absente, devis, prix non figé) : le dossier va en « Arbitrage » |
| **L'équipe** (par WhatsApp, le numéro du maître du rendez-vous) | répondre Venue, Absente ou Annulé à la question d'Opale ; déclarer un encaissement comme avant (lots des demandes de l'équipe) | changer un prix, une remise au-delà de 49 % ; confirmer un paiement par capture (une capture est un remplissage, jamais une preuve) |
| **La direction** (souverain, gérante) | régler le mode et l'émission seule ; valider en groupe ; trancher les arbitrages ; autoriser une facture à transmettre ; vérifier un paiement déclaré ; ranger une collecte MTN | rien n'est effacé depuis le bureau |

Le panneau n'est visible que de qui voit les prix (`peutVoir`). Les réglages ne s'affichent qu'à la direction.

## 3. Les routines

| Routine | Quand (Cotonou) | Fait | Idempotence | Journal |
| --- | --- | --- | --- | --- |
| `le-bureau-d-opale` (0305, `cloture-du-jour` moment « bureau ») | chaque heure, de 7 h à 20 h | lit l'horizon (120 jours), juge, agit selon le mode | chaque geste est relu sur la ligne fraîche (`gesteDuBureauToujoursValable`) et écrit sous condition `updated_at` ; une question par rendez-vous (`bureau-venue-<rdv>`) ; un compte rendu par heure (`<maison>|<jour>|bureau-<HH>`) | `clotures_de_grenat` (compte rendu), `mnd_bureau_faits` (une ligne par geste, référence du dossier, jamais un nom) |
| le rapport du soir | à 19 h, une fois par jour | des nombres par boîte à la direction (push) | `<maison>|<jour>|bureau-rapport` | idem |
| la réponse de l'équipe (`bureau-reponse`) | à chaque bouton touché | écrit la réponse sur la demande, l'état sur le rendez-vous s'il est encore « confirmé » | une seule réponse par question ; un second toucher ne change rien | `mnd_bureau_demandes`, `mnd_bureau_faits` |
| la clôture de Grenat (existante) | inchangée | | | |

Le facteur `envois-partent` porte la question comme les autres envois ; la fonction du bureau ne parle jamais à Meta.

## 4. Les règles métier que le code tient

1. **Un prix n'est émis que s'il est sûr** : figé par le Carnet ou convenu sur la fiche ; sinon arbitrage (O03, O05). Côté serveur, un prix non figé est inconnu, et le dossier se tranche au Trône.
2. **Le prix expliqué** (`prixExplique`) ne rend jamais un autre franc que `personalPriceXof` ; il dit l'origine, la règle, la validité, les étapes, les conflits, et une recommandation au plus. Un prix qui pose encore une question n'est pas sûr.
3. **Le reçu d'une pièce soldée part seul ; une facture non réglée attend le oui de la direction** (14 novembre 2026, O04).
4. **Aucune capture ne confirme un paiement** : un argent déclaré va dans « Paiement à vérifier » jusqu'à ce qu'un versement le prouve.
5. **Ce n'est pas Opale qui dit venue ou absente : c'est la main qui l'a vue.** La réponse de l'équipe s'écrit telle quelle (`noter-l-etat`), avec la trace de qui l'a dite.
6. **Une clôture ne fait jamais disparaître un dossier ouvert** : il reste dans sa boîte jusqu'à ce que ses sept états soient en ordre.
7. **Les écritures d'argent sont idempotentes** : usage d'avoir et partage du pourboire sous l'identifiant de la pièce.
8. **Le pourboire est hors chiffre d'affaires**, partagé à l'équipe, jamais sur la pièce.
9. **Aucun nom de cliente** dans le journal du bureau, le rapport du soir, la fonction, la migration ni les bancs.
10. **La remise de l'équipe s'arrête à 49 %** ; au-delà, la direction (règle du 10 octobre 2026, `PLAFOND_DE_REMISE_PCT`).
11. **Une décision de prix se garde avec sa portée, qui, quand et pourquoi** (O06, `mnd_memoire_des_prix`) : cette venue par défaut (le Carnet reçoit le prix figé), cette cliente (le prix convenu s'écrit aussi sur sa fiche), le catalogue (une prestation à prix fixe seulement ; un comptage se corrige au Catalogue). Sans raison, rien ne se garde. La mémoire ne calcule aucun prix : `personalPriceXof` reste seul ; elle se redit sur la carte avant l'arbitrage suivant et sur la fiche sous le prix ferme. La direction seule écrit ; le serveur ne la lit jamais.
12. **Une formule ne se propose que depuis l'historique, existante, et sur le oui de la direction** (O08, `abonnement-propose-pur`) : trois venues au moins en 92 jours, sans formule qui court, une économie réelle ; le brouillon part par la salle d'attente au nom de Perle, jamais seul, jamais deux fois en 90 jours ; « pas pour elle » le tait 180 jours. Aucune formule n'est taillée ni signée là.

## 5. Le modèle WhatsApp à déposer chez Meta

Nom proposé : `rdv_a_eu_lieu` (catégorie utilitaire, langue fr). Corps :

```
Bonjour {{1}}. Le rendez-vous de {{2}} ({{3}}) a-t-il eu lieu ? Répondez d’un bouton : Venue, Absente ou Annulé. La Maison range le dossier.
```

Trois boutons de réponse rapide : « Venue », « Absente », « Annulé ». Variables : {{1}} qui on appelle (prénom du membre de l'équipe), {{2}} le rendez-vous (« mardi 22 décembre à 10 h 00, C. »), {{3}} le soin. Le texte au fil des Conversations dit la même chose (`questionALEquipe`). Une fois approuvé : `printf '%s' "rdv_a_eu_lieu" | node scripts/mise-en-ligne.mjs secret WA_TEMPLATE_RDV_A_EU_LIEU`, puis la case du modèle au Trône.
