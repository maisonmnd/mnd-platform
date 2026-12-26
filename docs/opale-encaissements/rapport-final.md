# Opale · encaissements — rapport final

Mission du 25 décembre 2026 : « Refonte de la caisse et autonomie opérationnelle d'Opale ». Travail fait dans le dépôt réel, sur la branche `opale-encaissements` (worktree `.claude/worktrees/opale-encaissements`), poussée sur `origin`. Jusqu'au soir du 25 décembre, rien n'était fusionné ni déployé : la mission interdisait toute mise en production sans l'accord final de la direction. **Son accord est venu le 25 décembre au soir (« construis le reste jusqu'à 5 »)** : la branche est fusionnée au tronc et la mise en ligne, pas à pas, est confiée à l'agent de mise en ligne (section 5). Aucun paiement réel, aucune facture réelle, aucune donnée supprimée. Les bancs tournent sur des données inventées (identifiants, « Cliente Une », « Maison du banc »).

## 1. Ce qui est sur la branche

| Lot | Commit | Ce qu'il apporte |
| --- | --- | --- |
| 1 · audit et garde-fous | ce441f1b6 | quatre rapports (`docs/audit-encaissements/01`–`04`) et leur synthèse (`00-synthese.md`) ; `src/shared/bureau-d-opale-pur.ts`, le dossier d'encaissement à sept états et sept boîtes ; l'usage d'avoir et le partage du pourboire écrits une seule fois (idempotents sous l'identifiant de la pièce) |
| 2 · le bureau au Trône | c5cdeeb82 | le panneau `BureauDOpale` dans Aujourd'hui, La journée et la Caisse ; la boîte « Encaissements » dans À traiter ; « Valider les N prêts » relu dossier par dossier, un résultat chacun ; les documents `mnd_bureau_demandes` et `mnd_bureau_faits` |
| 3 · la routine serveur et la question à l'équipe | 0173bdd14 | le moment « bureau » de `cloture-du-jour` (bloc pur recopié, resynchronisé par script) ; la migration 0305 (cron horaire, **non passée**) ; `mnd_settings.bureau` (mode essai / actif / éteint, émission seule) ; la question « ce rendez-vous a-t-il eu lieu ? » par la salle d'attente, trois boutons, la réponse relayée par le webhook et écrite par `noter-l-etat` |
| 4 · le prix expliqué | 01403f3e7 | `src/shared/prix-explique-pur.ts` : origine, règle, validité, étapes, conflits, une recommandation au plus, `sur` ; zéro écart avec `personalPriceXof` ; l'automate WhatsApp lit les prix tenus de la bascule |
| 5 · la caisse compacte | 2b9112ed9 | plus de temps repliés ni de « Suivant » ; un seul net, hors de la barre ; la remise d'une ligne en francs, ses taux dans un volet ; au bureau trois colonnes et la vente qui remplit le lecteur sans défilement global, le règlement collé au bas ; au téléphone rien ne change |
| 6 · la mémoire des prix | 823a6ebce | « Dire le prix » au bureau (direction seule) : le prix, pourquoi, et jusqu'où il porte, cette venue par défaut, cette cliente, le catalogue ; qui, quand, pourquoi gardés dans `mnd_memoire_des_prix`, redits sur la carte avant l'arbitrage suivant et sur la fiche sous le prix ferme ; aucun second tarif |
| 7 · l'abonnement proposé | 1864ef3de | depuis son historique seulement : trois venues en 92 jours, sans formule qui court, la formule existante la plus utile (la règle de Ma Couronne) ; un dossier « prêt » sans geste sûr, direction seule ; « Proposer la formule » part par la salle d'attente au nom de Perle (silence 90 jours), « Pas pour elle » tait 180 jours ; rien n'est signé là, le serveur n'en sait rien |

Les documents : `docs/opale-encaissements/plan.md` (le plan, lot par lot), `configuration-et-routines.md` (réglages, qui peut quoi, routines, onze règles, le modèle Meta), `mise-en-service-et-retour-arriere.md` (sept pas, chacun réversible), `brouillon-avoir-for-update.sql` (un brouillon, pas une migration), et ce rapport.

## 2. Les résultats réels

Tout ce qui suit a tourné sur ce poste le 25 décembre 2026, sur la branche telle que poussée.

| Banc | Résultat |
| --- | --- |
| `npm run typecheck` | 0 erreur |
| `vite build` (production) | passe ; `npm run build` échoue sur ce poste à l'étape esbuild (fichier temporaire que Windows refuse d'effacer, panne connue depuis le 24 novembre 2026, indépendante du code) : la construction passe avec le préchargement Node qui contourne ce fichier |
| `verifie-le-bureau-d-opale` | 145/145 ; `--prouve` 36/36 fautes criées |
| `verifie-le-prix-explique` | 39/39 ; `--prouve` 12/12 fautes criées |
| `verifie-la-memoire-des-prix` | 55/55 ; `--prouve` 12/12 fautes criées |
| `verifie-l-abonnement-propose` | 49/49 ; `--prouve` 12/12 fautes criées |
| `verifie-les-ecritures-une-fois` | vert |
| `verifie-revue-serveur-wa`, `verifie-l-accuse-a-meta` (64/64) | verts ; les trois fonctions (webhook, clôture, automate) se lient par esbuild |
| `verifie-la-caisse-simplifiee` 15/15, `verifie-l-ordre-de-la-sortie` 13 contrôles, `verifie-le-paiement` 97/97, `verifie-la-caisse-fluide`, `verifie-les-moyens-du-serveur-dans-la-vente` 67/67, `verifie-opale` 215/215, `verifie-l-encaissement-de-l-equipe` 199/199 | verts (les étapes PGlite sont sautées : PGlite absent sur ce poste) |
| `banc-la-caisse-simplifiee` (Chrome, Trône construit, données inventées) | tout vert, dont la scène 8 : à 1366 × 768 et 1920 × 1080, aucun défilement global, le règlement collé au bas, un seul net, aucun « Suivant », les taux de remise repliés ; captures `caisse-bureau-1366x768.png`, `caisse-bureau-1920x1080.png`, `caisse-telephone.png` écrites dans le dossier de captures de la session (non commises : des images lourdes, sans valeur de source) |

Rouges **avant** ce chantier, pareils sur `origin/main`, non touchés : `verifie-cles-uniques` (`mnd_enfants_recus_vus` pris deux fois, trois clés non littérales), `verifie-la-cle-du-cron`, `verifie-le-rendez-vous-en-attente` (C14), `verifie-les-messages-de-la-seance` (VI10), `verifie-l-ecoute-des-vocaux`, `verifie-le-prenom-d-usage`, `verifie-le-oui-de-perle`, `verifie-reservation-express`, `verifie-les-douze-lunes`.

Pas de banc Chrome du panneau du bureau ni du formulaire « Dire le prix » : ils sont éprouvés par leur module pur et par la lecture de leur source (`verifie-la-memoire-des-prix`, section ⑤), pas à l'écran. Rien n'a été essayé sur une vraie fiche.

## 3. Les limites, dites franchement

- **La mise en ligne est en cours au moment où ce rapport est écrit** (section 5) : le Trône, les trois fonctions en mode « essai », le cron 0305, le modèle Meta `rdv_a_eu_lieu` et son secret. Le mode « actif » de la routine reste à elle, depuis le panneau du bureau, quand l'essai lui aura montré des comptes rendus justes. La procédure et le retour arrière : `mise-en-service-et-retour-arriere.md`.
- **La question à l'équipe ne partira pas tant que le modèle Meta** `rdv_a_eu_lieu` n'est pas approuvé et le secret `WA_TEMPLATE_RDV_A_EU_LIEU` posé.
- **Le serveur ne tranche aucun prix, n'émet aucune facture et ne propose aucune formule** : c'est voulu (règle du 14 novembre, O03, O04, O08). L'autonomie complète supposerait de lever la règle du 14 novembre, ce qui est son arbitrage.
- **Rien n'a été essayé sur une vraie fiche** : ni « Dire le prix », ni « Proposer la formule », ni la question à l'équipe. Le premier vrai dossier est à regarder avec elle.
- **`InvoiceLine.prixConvenu`** n'est pas alimenté par la mémoire ; la carte `argent` d'`assistants_decisions` munie de faits (audit 04) n'est pas faite.
- **La base** : `clients_protege_tarif` est absent (la garde du tarif est tenue à l'écran) ; la RLS `staff_all` sur `payments` est large ; le `FOR UPDATE` de `avoir_solde_suffisant` n'est qu'un brouillon.
- **Les choix O01 à O12** n'ont jamais reçu de réponse : la première option de chacun a servi d'hypothèse (dite dans la synthèse). Son « construis » du 25 décembre a été pris comme le feu vert du lot 6 sous la première option d'O06.

## 4. Les arbitrages qui lui reviennent

1. Passer la routine en mode « actif » quand l'essai lui convient (panneau du bureau, direction seule).
2. Lever ou garder la règle du 14 novembre pour les factures non réglées.
3. Confirmer ou corriger les premières options d'O01 à O12, prises comme hypothèses.
4. Réarmer `clients_protege_tarif` ; relire et numéroter le brouillon de l'avoir ; resserrer la RLS de `payments`.

## 5. La mise en ligne (25 décembre 2026)

Sur son « construis le reste jusqu'à 5 », la branche a été fusionnée au tronc (`origin/main`, 639ce02b1) et l'agent de mise en ligne a publié le Trône (build 20261225131148, 667 fichiers sur 667 identiques) et déposé le modèle Meta `rdv_a_eu_lieu`. La commande qui déploie les fonctions lui a été refusée par le garde-fou automatique de Claude Code ; la session l'a dit à Yéman et a attendu son mot. Sur son « oui, déploie », la session a fait le reste elle-même, dans l'ordre du document de mise en service :

| Pas | Résultat réel |
| --- | --- |
| `cloture-du-jour` | v54 → v55, « 2026-12-25-a » ; le GET dit `bureau: 2026-12-25-b`, `modeleDeLaQuestion: true` une fois le secret posé |
| `whatsapp-webhook` | v102 → v103, « 2026-12-25-a » ; `boite.lue: true` |
| `whatsapp-automate` | v114 → v115, « 2026-12-25-a » |
| Migration 0305 | passée ; cron `le-bureau-d-opale` '7 6-19 * * *' actif |
| Premier passage | 14 h 07 UTC, mode « essai », 287 dossiers jugés (5 prêts, 13 arbitrages, 56 en attente, 58 à transmettre, 31 à recouvrer, 1 226 400 F) ; `gestes: null` ; aucune ligne de `appointments`, `invoices`, `envois` ni des documents du bureau modifiée |
| Modèle Meta | `rdv_a_eu_lieu` approuvé le jour même (Utility, fr, ID 1164695959636944) |
| Secret | `WA_TEMPLATE_RDV_A_EU_LIEU` posé ; coché au Trône (`supabase/reglage_rdv_a_eu_lieu_approuve_20261225.sql`, repli_ d'abord) |
| Document des modèles | fiche 47 et journal, 48 modèles |

Le même jour, à 17 h 40 UTC, sur son « passe le bureau en mode actif » puis « Actif, sans la question » (56 questions seraient parties à quatre membres de l'équipe, pour des rendez-vous remontant au 27 août), le bureau est passé en mode « actif » par `supabase/reglage_bureau_actif_20261225.sql` et le secret du modèle a été retiré. Premier passage actif à 18 h 07 UTC :

| Ce qu'il a fait | Détail |
| --- | --- |
| 4 gestes | une pièce reliée à sa cliente ; un rendez-vous du 16 décembre réglé en entier passé honoré ; deux reçus déposés en salle d'attente (35 000 F et 10 000 F), au nom d'Opale |
| 55 passes | 54 questions non posées, « le modèle n'est pas posé » ; 1 reçu déjà en salle |
| Rapport du soir | écrit (`bureau-rapport`) mais `notifies: 0` : aucun appareil de la direction n'est abonné aux notifications du Trône |

La question à l'équipe reste donc éteinte (secret retiré).

### Le garde-fou de la question (26 décembre 2026, EN LIGNE)

Sur son « construis le garde-fou de la question » : commit 57efb7325, `cloture-du-jour` v61 « 2026-12-26-a », Trône build 20261226080305 @ 57efb7325, gh-pages edfd0818ef, servi le 26 déc. 08:16Z.

| Règle | Où | Effet |
| --- | --- | --- |
| Sept jours au plus (`FENETRE_DE_LA_QUESTION_JOURS`) | `dossiersDuBureau`, branche « passé sans état » | au-delà, sans question posée : boîte **arbitrage**, décision « venue », aucun geste automatique |
| La direction dit l'état | panneau du bureau, boutons Venue / Absente / Annulé (direction seule) | `noter-l-etat` marqué `parLaDirection`, valable tant que le rendez-vous est sans état ; le Carnet et le journal disent « la direction » |
| Cinq par personne et par passage (`QUESTIONS_PAR_PERSONNE_ET_PASSAGE`) | `questionsAPoser`, dans la routine serveur | les plus récentes d'abord ; les écartées dans `gestesPasses` avec leur raison |

**Premier passage avec le garde-fou, 26 déc. 08:07 UTC (`bureau-09`, 2026-12-26-a, actif)** : la boîte « attend » passe de 55 à 18 dossiers, l'arbitrage de 13 à 50 (les 37 rendez-vous de plus de sept jours attendent la direction) ; 19 passes : 8 questions retenues faute de modèle (celles qui partiraient si le secret était remis), 8 écartées « 5 questions déjà à cette personne », 3 autres ; aucun geste ce passage-là.

Le secret `WA_TEMPLATE_RDV_A_EU_LIEU` n'est pas remis : c'est sa décision. Avec le garde-fou, le remettre ferait partir au premier passage huit questions (cinq au plus par membre de l'équipe, pour les rendez-vous des sept derniers jours), puis les écartées à l'heure suivante ; les plus anciens restent dans ses arbitrages.
