# Audit · les prix, le catalogue, les abonnements, les remises, les avoirs, les recommandations et la mémoire des décisions

Mission du 25 décembre 2026 (« Refonte de la caisse et autonomie opérationnelle d'Opale »), phase A, quatrième rapport. Tronc audité : d34faa7d0. Lecture seule. Les chemins sont relatifs à la racine du dépôt ; les lignes sont celles du tronc audité.

Légende des états : F fonctionnelle · P partielle · I interface seule · R redondante · O obsolète · NV non vérifiable.

## 1. Ce qu'il faut retenir

1. **Personne ne protège les prix fermes d'une cliente.** `Client.prixFixes` passe avant tout autre calcul. Il ne porte ni date, ni auteur, ni raison ; aucun garde de rôle sur l'écran qui l'édite (`clients/Customers.tsx` l.5811-5913). En base, le déclencheur `clients_protege_tarif` (0015) ne couvrait que `lockCount` et `priceCoef` ; `docs/REPRENDRE.md` dit qu'il a été détaché et la migration qui devait le réarmer n'existe pas. 0285 laisse une cliente écrire sa fiche rattachée. **Vérifié en base le 25 décembre 2026 : voir la section 6.**
2. **Les prix tenus de la bascule de janvier sont ignorés par l'automate WhatsApp.** Il ne lit que `prixFixes` (`supabase/functions/whatsapp-automate/index.ts` l.8007, 9611-9640). À partir du 1er janvier 2027, il annoncera le nouveau prix à une tête dont le prix est tenu jusqu'au 31 mars 2027.
3. **Un devis accepté n'impose pas son prix.** Seule la remise globale passe au rendez-vous (`seanceDuDevisAPoser`, `devis-lisible-pur.ts` l.340-366 ; `clients/_shared.tsx` l.2009, 4142). Le rendez-vous est re-tarifé jusqu'au premier geste d'argent, pendant que `SonProgramme` affiche les montants du devis.
4. **Les plafonds de remise (49 % pour l'équipe) ne sont tenus qu'à l'écran** (`pricing.ts` l.831-838). Trois contournements : éditer le prix unitaire d'une facture (`Factures.tsx` l.3031), la ligne libre (l.3091), le 30 % propre à Factures (l.146). La fiche de poste « tout prix hors catalogue → la gérance » (`postes.ts` l.158) n'est que du texte.
5. **Au moins six moteurs ou chemins de prix**, qui ne donnent pas tous le même chiffre : `personalPriceXof` ; la Caisse sans catalogue pour les lignes du rituel (`Caisse.tsx` l.1178) ; `tarifsDuRituel` qui retombe sur `prixDeBase` pour une cliente non personnalisée (`_shared.tsx` l.628-658) ; Rubis (`rubis-vue-pur.ts` l.173-194) ; la copie pour le site et WhatsApp (`revelateur/prix-calibre.ts`) ; la facture saisie à la main, au prix catalogue brut (`Factures.tsx` l.1364). L'étiquette « régime tarifaire » (`regimeBrut`, l.639-708) ne suit pas l'ordre du moteur et peut contredire le montant.
6. **La mémoire des décisions ne garde aucune décision de prix.** Ni `RegleApprise` (des dépenses), ni les cartes `argent` (sans faits structurés) ne retiennent un prix accordé, à qui, jusqu'à quand, par qui, pourquoi. Le seul champ prévu, `InvoiceLine.prixConvenu.{raison, le, par}`, n'est jamais rempli (`Factures.tsx` l.1358 ne passe pas `accord`).

## 2. Constats par question

**Ordre des sources de prix** (`pricing.ts`, `personalPriceXof` l.975-1063) : prix fixe ou tenu (l.983) › forfait, seulement si le catalogue est passé (l.984-990) › prix ferme du catalogue, quatre identifiants codés en dur (l.214-220, 992) › hors calibre → `prixDeBase` sans coef ni arrondi (l.999) › Juste Prix (l.1010) › prix par calibre (l.1013) › au lock : lock par longueur, lock explicite, lock automatique (l.1031-1044) › prix par longueur si Juste Prix = 1 (l.1061) › catalogue × coef du modèle × Juste Prix (l.1062). Le barème suspendu (`settingsStore.baremeSuspendu`, l.256) est une entrée externe.

Ce qui écrase en silence : un prix fixe écrase un prix tenu (`bascule-de-janvier-pur.ts` l.176) ; un `prixFixes` ≤ 0 masque le prix tenu du même service (l.172-177 puis `prixFixeDe` l.475) ; « Garder pour toutes » (Rubis) supprime `prixParLongueur` d'une fiche ou écrase `ratePerLock` (`rubis/LaConsultation.tsx` l.409-437) ; le Catalogue n'écrit qu'un modèle de prix et efface les autres (`Catalogue.tsx` l.990-1087).

Sans date, ni auteur, ni raison : `Client.prixFixes`, `priceCoef`, `margeCalibre`, `remiseDuRituelComplet`, `mnd_rubis_prix`, les fiches du Catalogue, `Subscriber.prixConvenuXof` (un motif, pas de date ni d'auteur). `prixTenus.poseLe` et `Subscriber.prixRevu.le` ont une date, pas d'auteur.

**Remises.** Toutes calculées côté client. Rendez-vous : plafonds dans sa fenêtre (`_shared.tsx` l.6600, 6611). Factures : menu de taux (l.3041), refus à l'équipe d'une remise en francs ≥ la moitié (l.3058-3066), 30 % absent de `TAUX_DE_REMISE`. Code promo plafonné à 50 % (`promos-pur.ts` l.94), offre du jour à 90 % (`offres-pur.ts` l.812). « Une seule remise » est jugée à quatre endroits : `leTicket` (`encaissement-pur.ts` l.97-154), `offreDuJourDeLaVenue` (l.774), `remiseFamilleDeLaTete` (l.712), `laPlusForteDesDeux` (l.905) ; côté serveur, la remise Foyer des formules seulement (0155). Aucun déclencheur ne borne les remises du personnel sur `invoices` ni `appointments`.

**Avoirs, acomptes, cartes cadeaux.** Avoirs : `credit_movements` (`finance.ts` l.2185-2241), garde serveur `avoir_solde_suffisant` (0015) sans verrou. **Double consommation possible** : usage écrit côté client sous `uid()` à trois endroits de la Caisse (l.3202-3208, 3419-3425, 3818-3824) ; un rejeu produit un second usage, deux transactions concurrentes passent toutes deux le garde. Corrigé dans cette mission : `avecLUsageDAvoir` (`finance-pur.ts`), identifiant `usage-<pièce>`, banc `verifie-les-ecritures-une-fois`. Cartes cadeaux : solides (crédit `cre-<carteId>`, code unique 0112, paiement figé par déclencheur). Acomptes : non revérifiés en détail.

**Catalogue.** `Service` (`catalog.ts` l.117-369), une quinzaine de champs de prix exclusifs. Création au Catalogue avec `uid()` ou par migration SQL. RLS `staff_write` : tout le personnel écrit (0006 l.47-73), aucun garde de rôle vu. Aucun contrôle de doublon (nom, code) ; `rubis-catalogue-pur.ts` l.227 admet que deux fiches peuvent porter le même code. Ligne libre : libellé et montant, sans `serviceId`, motif ni rôle. Recherche (`recherche.ts` l.15-34) : tous les mots, sans accents, Ɔ→o, Ɛ→e, pas de synonymes.

**Abonnements.** `Plan` (`abonnements.ts` l.95-162), `Subscriber` (l.174-299). Prix vendu = `prixConvenuXof ?? prixDeLaFormule(plan, cycle, {bandId, longueur})` (l.1225). Pack personnalisé `inclusPropres` (`equipe/Abonnements.tsx` l.763). Droits restants `subServiceUsage` (l.694) ← `usageDetaille` (l.654) ← `releveDuContrat` (l.586). Renouvellement au règlement côté serveur (`verse_sur_l_abonnement`, 0148). Vente au comptoir calculée côté client (l.735-766) ; Ma Couronne passe par `souscrire_a_une_formule` (0138, 0155).

**Recommandations à la caisse.** « La Gamme au bon moment » (`la-gamme-au-bon-moment-pur.ts`, `LaGammeAuBonMoment.tsx` l.37-119, `Caisse.tsx` l.1455) : trois propositions au plus, chacune avec sa raison ; un produit s'ajoute au ticket d'un toucher ; un soin compagnon s'affiche « À lui dire », sans report. Noté sur `Appointment.gammeAuBonMoment`, règle recopiée dans `regler-la-seance`. `HomeRituals.tsx` est l'écran Stock & Achats ; `reco.ts` sert au quiz de Ma Couronne ; `FicheTechnique.complements` n'est lu nulle part à la caisse.

**Mémoire des décisions.** Voir la matrice H. Aucune structure ne garde la provenance, la portée ou la validité d'un prix.

## 3. Matrice

Colonnes : fonctionnalité · référence · état · règle métier · dépendances · bancs · risque · décision.

### A. Calcul du prix

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| Moteur `personalPriceXof` | pricing.ts:975-1063 | F | ordre de la section 2 | `pricingOf`, `mnd_model_bands`, `mnd_model_band_sets`, `baremeSuspendu`, catalogue, produits | verifie-prix (131), verifie-calibre, verifie-la-nouvelle-grille, verifie-les-prix-rapides, verifie-catalogue-par-palier | moyen : l'origine n'est pas rendue ; `catalogue`, `cats`, `jour` facultatifs donnent des montants différents selon l'appelant | **conserver + compléter** : `prixExplique` qui rend `{xof, origine, étapes}` ; `catalogue` et `cats` obligatoires |
| Entonnoir `pricingOf` | pricing.ts:354-382 | F | calibre avec marge, coef (1 si ≤ 0), prix fixes + tenus du jour, longueur, rituel complet | bascule-de-janvier-pur:172-177, clients.ts | verifie-prix, verifie-la-bascule-de-janvier | faible : la Caisse ne passe pas `jour` (Caisse.tsx:811, 1168) | **compléter** : `jour` obligatoire (celui du rendez-vous) |
| Prix fermes `prixFixes` | clients.ts:287 ; Customers.tsx:5811-5913 ; pricing.ts:473-476, 982-983 | F, non tracée | passe avant tout ; seule une valeur > 0 compte | Ma Couronne, Caisse, rendez-vous, devis, automate WA | verifie-prix:45-71 | **élevé** : ni date, ni auteur, ni raison ; pas de garde de rôle ; non protégé en base | **compléter** : `{xof, le, par, raison, jusquau?}`, direction seule, protégé par le serveur |
| Prix tenus (bascule de janvier) | bascule-de-janvier-pur.ts:83-177 ; pricing.ts:373 | F au Trône et sur Ma Couronne, **absente de WA** | visite de référence +10 % → ancien prix tenu jusqu'au 2027-03-31, sous les prix fixes | WA ne lit pas `prixTenus` (whatsapp-automate:8007) | verifie-la-bascule-de-janvier, verifie-la-bascule, verifie-la-bascule-appliquee | **élevé et daté** : WA annoncera le nouveau prix dès le 1/1/2027 | **compléter** WA avant le 1er janvier ; **retirer** après le 31/03/2027 |
| Forfait `forfaitPriceXof` | pricing.ts:717-757 | F avec catalogue, P sans | somme des lignes non offertes au prix de la tête, moins `forfaitRemisePct`, arrondi au 500 F supérieur, profondeur 2 | arrondi-des-remises-pur:51 | verifie-prix:146-164, 259-276 ; verifie-arrondi-des-remises | moyen : non calculé sans catalogue (Caisse.tsx:1178 ; pricing.ts:860) ; `tarifsDuRituel` prend `prixDeBase` → un forfait à 0 F affiche 0 F | **fusionner** : un seul point d'entrée qui passe toujours le catalogue |
| Prix fermes codés `FIXED_PRICE_SERVICE_IDS` | pricing.ts:214-220 | F | 4 identifiants hors Juste Prix et hors modèle | `scalesWithModel`, `regimeBrut` | verifie-prix | faible : règle invisible au Catalogue | **déplacer** vers un champ de fiche |
| Juste Prix `priceCoef` | clients.ts:89 ; pricing.ts:393-399 | F | le coef ne touche que le monde « atelier » ; sans `cats`, partout | `cats` | verifie-prix | moyen : appel sans `cats` ; ni date ni auteur | **simplifier** (`cats` obligatoire) + trace |
| Calibre, marge, barème par atelier | pricing.ts:420-459, 480-492, 566-576 | F | la marge descend d'un cran au plus ; barème remonté jusqu'à 8 parents | `mnd_model_band_sets`, `margeCalibre` | verifie-calibre, verifie-prix | faible : `margeCalibre` non tracé | **conserver** + trace |
| Étiquette `regimeBrut` / `regimeTarifaire` | pricing.ts:639-708 | **R** (divergente) | ferme, forfait, devis, lock-par-longueur, longueur, calibre, lock, modèle, variable, fixe | `tarifModeOf`, `scalesWithModel` | verifie-prix, verifie-les-places-au-trone, verifie-rubis | moyen : le moteur teste « calibre » (l.1011) avant « lock-par-longueur » et « longueur » ; « devis » annoncé mais le moteur calcule | **fusionner** dans `prixExplique` : l'étiquette sort du même calcul que le montant |
| Gestes de la Maison `offertAvec` | pricing.ts:780-903 | F | le plus généreux gagne ; un geste en francs devient un % | `personalPriceXof` sans catalogue (l.860) | verifie-le-geste-en-francs, verifie-prix, verifie-le-devis-par-description | faible | **conserver** ; passer le catalogue l.860 |
| Arrondi `roundPrice` | pricing.ts:277-280 | F | au 500 F le plus proche ; sous 250 F, exact | — | verifie-prix | faible | **conserver** |
| Moteur Rubis | rubis-vue-pur.ts:173-194 ; rubis-catalogue-pur.ts:140-161, 257 | **R** | `prixO` › `prixM` › fiche › longueur › calibre › max(locks × tarif, plancher) › forfait | catalogue, `mnd_rubis_prix` | banc-rubis, verifie-rubis | moyen : un deuxième barème | **fusionner** : Rubis appelle le moteur et garde `prixO` seul |
| « Garder pour toutes » (Rubis) | LaConsultation.tsx:409-437 | F (direction) | écrit au Catalogue ; efface `prixParLongueur` ou écrase `ratePerLock` | `servicesStore` | banc-rubis:847-863 | **élevé** : grille effacée en silence | **compléter** (confirmation + journal) ou **retirer** l'écriture au Catalogue |
| Copie du barème `prixSelonLeCalibre` | revelateur/prix-calibre.ts:124 ; whatsapp-automate:5754 | R assumée | visiteuse sans fiche | barème | verifie-prix:517-546, verifie-l-automate-wa | faible | **conserver** sous banc |
| Prix annoncé par l'automate `prixPour` | whatsapp-automate:9611-9640, 8004-8027 | P | prix fixe › consultation › devis › grille | fiches | verifie-l-automate-wa | élevé dès le 1/1/2027 | **compléter** : lire `prixTenus` |
| `svcPriceForAppt` | _shared.tsx:285 | R | longueur sinon catalogue, sans tête | — | verifie-le-prochain-rituel (indirect) | moyen (12 appels) | **fusionner** vers le moteur |

### B. Figer le prix

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| Prix figé sur le rendez-vous | agenda.ts:351-363 ; _shared.tsx:351-433, 913-927 | F | séances 2+ à 0 ; `priceXof` figé gagne ; sinon tarif de la tête puis remises ; `forfait.totalXof` fait foi | `tarifDeLaTeteXof`, `prixAFigerAuTicket` | verifie-la-bascule-appliquee, verifie-la-piece-preparee, verifie-terminer-et-regler | faible : la cause est dite, pas l'auteur | **conserver** |
| Devis accepté → rendez-vous | devis-lisible-pur.ts:340-366 ; _shared.tsx:2009, 4142 ; Factures.tsx:845-899 | **P** | seuls `serviceIds` + remise globale passent | `tarifDeLaTeteXof` | verifie-le-devis-lisible, verifie-le-devis-remis, verifie-le-devis-en-direct | **élevé** : promesse écrite non tenue si le barème bouge | **compléter** : figer `priceXof` au montant du devis, cause « devis » |
| Ligne de facture à la main | Factures.tsx:1349-1365, 3031 ; finance.ts:1326 | F, sans garde | `ligneFacture(svc.name, svc.priceXof)` sans `serviceId` ; `unitXof` éditable | — | verifie-facturation, banc-les-factures-simplifiees | **élevé** : remise déguisée | **compléter** : prix de la tête, `serviceId`, baisse d'unité soumise au plafond et tracée |
| `InvoiceLine.prixConvenu` | finance.ts:176 ; devis-lisible-pur:65-98 ; Factures.tsx:1095-1102 | **P** | `{xof, sansAccordXof, raison?, le?, par?}` | `prixFixes` | verifie-le-devis-lisible | moyen : `accord` jamais passé | **compléter** depuis des `prixFixes` enrichis |
| Ligne libre | Factures.tsx:1366-1372, 3091 | F, sans garde | libellé + montant > 0 | — | aucun | élevé | **compléter** : motif obligatoire, direction au-delà d'un seuil |

### C. Remises

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| Remise par ligne du rendez-vous | agenda.ts:111 ; _shared.tsx:327-346 | F | 0-100 %, francs ≥ 0 ; geste › % › francs | — | verifie-la-remise-suit-sa-prestation, banc-le-point | moyen : écran seul | **compléter** côté serveur |
| Remise globale du rendez-vous | agenda.ts:319-345 ; _shared.tsx:411, 6600-6611 | F | 49 % et 49 % du brut pour l'équipe | `plafondDeRemise*` | verifie-les-corrections-de-la-grille | moyen : 0224 ne vise que la cliente | **automatiser** : déclencheur sur `appointments` |
| Remises de facture | Factures.tsx:146, 3041-3066, 3097-3118 | F | menu de taux ; francs ≥ la moitié refusés | `tauxPermis` | verifie-les-corrections-de-la-grille, verifie-facturation | moyen : 30 % hors liste ; écran seul | **simplifier** (une liste) + serveur |
| Plafonds 49 / 50 | pricing.ts:831-838 | F (client) | équipe < 50 % ; direction 100 % | rôle | verifie-les-corrections-de-la-grille, verifie-le-devis-par-description | élevé : contournable | **automatiser** : déclencheur `invoices` et `appointments` |
| Arrondi des remises | arrondi-des-remises-pur.ts:40-88 | F | % → francs au 500 F supérieur depuis le 2026-11-07 | — | verifie-arrondi-des-remises | faible | **conserver** |
| Codes promo | promos-pur.ts:34-386 ; encaissement-pur.ts:92-154 | F | nominatif, 48 h, 50 % max, idempotent | serveur | verifie-promos, verifie-le-code-au-serveur, verifie-l-arrondi-du-code | faible | **conserver** |
| Offre du jour, mercredi | offres-pur.ts:774-905 | F | la plus forte ; 90 % max ; rien si code, abonnée, forfait | — | verifie-offres-de-saison, verifie-le-raccord-des-offres, verifie-le-mercredi-de-la-maison | faible | **conserver** ; écrire la règle |
| « Une seule remise » | offres-pur.ts:708-718, 905 ; encaissement-pur.ts:97-154 ; 0155 | F | prix convenus ou abonnée : aucune autre remise | 4 juges | verifie-le-foyer-en-famille, verifie-le-serveur-de-l-abonnee | moyen : éclatée | **fusionner** en un juge « la remise qui s'applique » avec sa raison |
| Remise de la Gamme au ticket | encaissement-pur.ts:171 | F | la plus forte | — | verifie-la-gamme-payee-a-la-caisse | faible | **conserver** |

### D. Avoirs, acomptes, cartes cadeaux

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| Avoirs `credit_movements` | finance.ts:2185-2241 ; compte.ts ; Caisse.tsx (3 écritures) ; 0010, 0015 | F | dépôt, usage, remboursement ; solde jamais négatif | caisse, pièce | verifie-avoir-rendu, verifie-compte, verifie-le-compte-courant, verifie-l-argent-des-comptes, verifie-la-reference-d-un-credit | moyen : id d'usage aléatoire, garde sans verrou | **complété le 25 déc.** : `avecLUsageDAvoir`, id `usage-<pièce>` ; reste `FOR UPDATE` dans le garde (SQL, lot serveur) |
| Acomptes | agenda.ts:184-198 ; finance.ts:365 ; Factures.tsx:857 | F (non revérifiée) | acompte confirmé, crédité sur la pièce | — | verifie-la-piece-reprise, verifie-terminer-et-regler | NV | **conserver** ; audit séparé |
| Cartes cadeaux | cartes-cadeaux-pur.ts ; cartes-actions.ts:1-84 ; 0112 | F | code unique, crédit `cre-<carteId>`, paiement figé, 12 mois, 5 000 à 500 000 F | `credit_movements` | verifie-cartes-cadeaux (41) | faible : `prolonge`, `remplaceLeCode` sans auteur | **conserver** + auteur |

### E. Catalogue

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| Fiche `Service` | catalog.ts:117-369 | F | modèles de prix exclusifs ; `prixBarreXof` affichage ; `archivedLe` | moteur | verifie-catalogue-par-palier, verifie-prix | moyen : aucun historique de prix | **compléter** : historique `{le, par, avant, après}` |
| Création et édition au Catalogue | Catalogue.tsx:990-1087 | F | un seul modèle écrit | RLS `staff_write` (0006:47-73) | — | moyen : tout le personnel écrit ; pas de doublon | **compléter** : garde direction, détection de doublons |
| Prix posés par migration | 0146, 0177-0190, 0052-0057 | F | provenance dans git | — | — | faible | **conserver** |
| Code de fiche non unique | rubis-catalogue-pur.ts:227 | P | admis | Rubis | verifie-rubis | moyen | **compléter** : index unique partiel |
| Recherche | recherche.ts:15-34 | F | tous les mots, sans accents, Ɔ/Ɛ | — | verifie-recherche | faible : pas de synonymes | **compléter** (facultatif) : `synonymes` |
| `FicheTechnique.complements` | catalog.ts:106 | I | saisi, jamais lu | — | — | faible | **retirer** ou brancher sur « compagnon » |

### F. Abonnements

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| `Plan` | abonnements.ts:44-162 | F | cycle ou pack, prix par calibre, supplément longueur, fermée | barème (pricing.ts:138-150) | verifie-formules, verifie-les-formules-en-lunes, verifie-les-formules-fermees, verifie-les-douze-lunes | faible | **conserver** |
| Prix vendu `prixVenduXof` | abonnements.ts:1225-1266, 1460-1582 | F | convenu sinon formule pour la tête vendue | `calibreVendu`, `longueurVendue` | verifie-le-trone-abonnee, verifie-le-serveur-de-l-abonnee | moyen : convenu sans date ni auteur ; comptoir côté client | **compléter** : `{le, par}` ; comptoir par la RPC |
| Pack personnalisé `inclusPropres` | Abonnements.tsx:763 | F | inclus propres | — | verifie-le-releve-de-l-abonnee | faible | **compléter** la trace |
| Droits restants `subServiceUsage` | abonnements.ts:586-694 | F | dérivé du relevé | rendez-vous | verifie-le-releve-de-l-abonnee, verifie-ma-couronne-abonnee | faible | **conserver** |
| `formuleProposeePourReserver` | abonnee-pur.ts:1113 | F | la formule qui finit le plus tôt | `peutPorter` | verifie-ma-couronne-abonnee | faible | **conserver** |
| Renouvellement | abonnee-pur.ts:215 ; `verse_sur_l_abonnement` (0148) | F (serveur) | prochaine échéance au règlement | — | verifie-le-serveur-de-l-abonnee | faible | **conserver** |
| Remise Foyer des formules | abonnee-pur.ts:1142 ; 0155 | F | −15 %, plafond 25 % | — | verifie-le-foyer-en-famille | faible | **conserver** |

### G. Recommandations

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Décision |
|---|---|---|---|---|---|---|---|
| La Gamme au bon moment | la-gamme-au-bon-moment-pur.ts ; LaGammeAuBonMoment.tsx:17-119 ; Caisse.tsx:1455 | F | 3 au plus, avec raison ; produit → ticket ; soin « À lui dire » | stock, achats, recettes | verifie-la-gamme-au-bon-moment, verifie-la-gamme-payee-a-la-caisse, verifie-la-gamme-sort-du-stock | faible : le compagnon n'est pas reporté | **compléter** : note sur le prochain rendez-vous |
| Reco du quiz | reco.ts | F (Ma Couronne) | personas | `estProposable` | — | — | **conserver** |
| `HomeRituals.tsx` | — | nom obsolète (Stock & Achats) | — | — | — | confusion | **simplifier** : renommer |
| Son prochain rituel | SonProchainRituel.tsx | F | `tarifsDuRituel` | _shared.tsx:628-658 | banc-du-prochain-rituel, verifie-le-prochain-rituel | hérite de A | **fusionner** sur le moteur |

### H. Mémoire des décisions

| Fonctionnalité | Référence | État | Champs exacts | Risque | Décision |
|---|---|---|---|---|---|
| `RegleApprise` (dépenses) | equilibre-du-dirigeant-pur.ts:76-87, 216-222, 368-384 ; Equilibre.tsx:300-301, 525-538 | F | `{id, mots[], destination: maison\|foyer\|mixte, motif?, parts?[], apprisLe, fois}` dans `mnd_equilibre_du_dirigeant` | pas d'auteur, de portée, de validité, de statut ; « Retirer » efface ; `fois` jamais incrémenté | **compléter** : `par`, `statut`, `sourceId` ; `Classement` (l.58-74) est le modèle à imiter |
| `assistants_decisions` (cartes) | 0149:112-152 ; 0151:71-87 ; assistants-pur.ts:437-627 | F | `id, assistant, genre, numero_cle, client_id, rdv_id, resume (≤160), proposition, choix jsonb, echeance, tranchee, tranchee_le, tranchee_par, texte_modifie, executee_le, branch_id, cree_le, faits jsonb, prive jsonb` ; genres : reponse, place-tenue, note, argent, cercle, rdv, depense, publication, planning, acces | `argent` sans faits ; pas de portée | **compléter** : faits `prix` `{serviceId, clientId, xof, portee, jusquau}` |
| NIVEAUX (seul / en carte / jamais) | maison-intelligente-pur.ts:150-175 | I (doctrine) | « en carte : tout argent qui sort » | vaut pour les assistants seulement | **conserver** ; rattacher aux gardes du serveur |
| `assistants_consignes` | 0162:39-97 ; 0292 ; consignes-pur.ts:28-210 | F | `id, de, pour, texte, statut, reponse, defaire, decision_id, ecrite_le, lue_le, faite_le, passee_*, notifie_le, defaite_*` | bonne provenance ; pas de portée ni de validité | **conserver** ; `portee`/`jusquau` si elles deviennent des règles |
| `assistants_pont` | 0290:35-85 ; pont-pur.ts:45-200 | F | genres information, changement, instruction, question ; `perime_le`, `faits` | validité oui, portée non | **conserver** |
| `mnd_rubis_prix` | LaConsultation.tsx:121-122 | **O probable** | `Record<string, number>` | jamais écrit en base au 18 déc. | **retirer** ou migrer en fiches |
| Fiche de poste « tout prix hors catalogue → la gérance » | postes.ts:133-176 | I | texte | rien ne l'applique | **automatiser** : circuit vers une carte `argent` |
| Protection serveur des champs tarifaires | 0015:28-48 ; 0285 | voir section 6 | `lockCount`, `priceCoef` seulement | ne couvre ni `prixFixes`, `prixTenus`, `margeCalibre`, `remiseDuRituelComplet`, `longueur` | **compléter** : réarmer et étendre |
| `invoice_audit` | 0015 ③ | F | trace des modifications d'une facture payée | faible | **conserver** |

## 4. Recommandations prioritaires

1. Avant le 1er janvier 2027 : faire lire `prixTenus` à l'automate WhatsApp.
2. Sécurité : réarmer et étendre `clients_protege_tarif` (voir section 6).
3. `prixExplique` : une fonction pure qui rend le montant de `personalPriceXof` et son origine, à laquelle `regimeTarifaire`, Rubis, `svcPriceForAppt` et `tarifsDuRituel` se rallient.
4. Prix convenu tracé : `prixFixes` enrichi, qui alimente `InvoiceLine.prixConvenu` et s'écrit depuis une carte `argent` munie de faits.
5. Remises : plafond tenu par le serveur, unité non baissable sans contrôle, ligne libre motivée, suppression du 30 % de Factures.
6. Devis accepté : figer le prix du rendez-vous au montant du devis.
7. Avoirs : fait côté client le 25 décembre ; verrou `FOR UPDATE` dans `avoir_solde_suffisant` au lot serveur.

## 5. Signatures utiles pour `prixExplique`

```ts
// pricing.ts
export type PersonalPricing = { band?; margeCalibre?; clientCoef; lockCount?; prixFixes?; sets?; cats?; longueur?; rituelComplet? };   // l.286-314
export const personalPriceXof = (sv, p, catalogue?, produits?) => number;                                                     // l.975
export const pricingOf = (client, bands, sets?, cats?, jour?) => PersonalPricing;                                             // l.354
export const prixFixeDe = (sv, p) => number | undefined;                                                                      // l.473
export const forfaitPriceXof = (sv, p, catalogue, produits?, profondeur = 0) => number | undefined;                           // l.717
export const isFixedPrice, bandForService, servesBand, prixDeBase, prixSelonLesLocks, coefJustePrix, tarifModeOf,
  locksAuTarif, perLockPriceXof, scalesWithModel, roundPrice, calibreDeLaTete, isPersonalized, prixDansPanier, remiseGestePct, remiseGesteXof;
// bascule-de-janvier-pur.ts
export type PrixTenus = { jusquau: string; services: Record<string, number>; poseLe?: string };                               // l.121
export const prixTenusActifs = (t, jour) => Record<string, number> | undefined;                                               // l.167
export const avecLesPrixTenus = (prixFixes, t, jour) => Record<string, number> | undefined;                                   // l.172
```

Appelants qui font varier le résultat : Caisse.tsx:824 (catalogue et produits, pas de garde `isPersonalized`, `jour` = aujourd'hui) ; Caisse.tsx:1178 (sans catalogue) ; _shared.tsx:628-658 (`isPersonalized ? moteur : prixDeBase`, `jour` = date du rendez-vous) ; _shared.tsx:285 (sans tête) ; Factures.tsx:1364 (catalogue brut) ; Factures.tsx:1358 (prix fixe sinon brut) ; Factures.tsx:1100 (sans prix fixes ni tenus) ; rubis-vue-pur.ts:173-194 (moteur propre) ; prix-calibre.ts:124 (copie) ; whatsapp-automate:9611 (prix fixes seuls) ; pricing.ts:751 et 860 (appels internes sans catalogue).

## 6. Vérifié en base le 25 décembre 2026

Lecture seule par `scripts/mise-en-ligne.mjs requete` sur `pg_trigger` : voir le résultat consigné dans `00-synthese.md`, section « garde-fous serveur ».
