# Opale · encaissements — rapport final

Mission du 25 décembre 2026 : « Refonte de la caisse et autonomie opérationnelle d'Opale ». Travail fait dans le dépôt réel, sur la branche `opale-encaissements` (worktree `.claude/worktrees/opale-encaissements`), poussée sur `origin`, **non fusionnée, rien déployé** : la mission interdisait toute mise en production sans l'accord final de la direction. Aucun paiement réel, aucune facture réelle, aucune donnée supprimée, aucun secret touché. Les bancs tournent sur des données inventées (identifiants, « Cliente Une », « Maison du banc »).

## 1. Ce qui est sur la branche

| Lot | Commit | Ce qu'il apporte |
| --- | --- | --- |
| 1 · audit et garde-fous | ce441f1b6 | quatre rapports (`docs/audit-encaissements/01`–`04`) et leur synthèse (`00-synthese.md`) ; `src/shared/bureau-d-opale-pur.ts`, le dossier d'encaissement à sept états et sept boîtes ; l'usage d'avoir et le partage du pourboire écrits une seule fois (idempotents sous l'identifiant de la pièce) |
| 2 · le bureau au Trône | c5cdeeb82 | le panneau `BureauDOpale` dans Aujourd'hui, La journée et la Caisse ; la boîte « Encaissements » dans À traiter ; « Valider les N prêts » relu dossier par dossier, un résultat chacun ; les documents `mnd_bureau_demandes` et `mnd_bureau_faits` |
| 3 · la routine serveur et la question à l'équipe | 0173bdd14 | le moment « bureau » de `cloture-du-jour` (bloc pur recopié, resynchronisé par script) ; la migration 0305 (cron horaire, **non passée**) ; `mnd_settings.bureau` (mode essai / actif / éteint, émission seule) ; la question « ce rendez-vous a-t-il eu lieu ? » par la salle d'attente, trois boutons, la réponse relayée par le webhook et écrite par `noter-l-etat` |
| 4 · le prix expliqué | 01403f3e7 | `src/shared/prix-explique-pur.ts` : origine, règle, validité, étapes, conflits, une recommandation au plus, `sur` ; zéro écart avec `personalPriceXof` ; l'automate WhatsApp lit les prix tenus de la bascule |
| 5 · la caisse compacte | 2b9112ed9 | plus de temps repliés ni de « Suivant » ; un seul net, hors de la barre ; la remise d'une ligne en francs, ses taux dans un volet ; au bureau trois colonnes et la vente qui remplit le lecteur sans défilement global, le règlement collé au bas ; au téléphone rien ne change |
| 6 · la mémoire des prix | 823a6ebce | « Dire le prix » au bureau (direction seule) : le prix, pourquoi, et jusqu'où il porte, cette venue par défaut, cette cliente, le catalogue ; qui, quand, pourquoi gardés dans `mnd_memoire_des_prix`, redits sur la carte avant l'arbitrage suivant et sur la fiche sous le prix ferme ; aucun second tarif |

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
| `verifie-les-ecritures-une-fois` | vert |
| `verifie-revue-serveur-wa`, `verifie-l-accuse-a-meta` (64/64) | verts ; les trois fonctions (webhook, clôture, automate) se lient par esbuild |
| `verifie-la-caisse-simplifiee` 15/15, `verifie-l-ordre-de-la-sortie` 13 contrôles, `verifie-le-paiement` 97/97, `verifie-la-caisse-fluide`, `verifie-les-moyens-du-serveur-dans-la-vente` 67/67, `verifie-opale` 215/215, `verifie-l-encaissement-de-l-equipe` 199/199 | verts (les étapes PGlite sont sautées : PGlite absent sur ce poste) |
| `banc-la-caisse-simplifiee` (Chrome, Trône construit, données inventées) | tout vert, dont la scène 8 : à 1366 × 768 et 1920 × 1080, aucun défilement global, le règlement collé au bas, un seul net, aucun « Suivant », les taux de remise repliés ; captures `caisse-bureau-1366x768.png`, `caisse-bureau-1920x1080.png`, `caisse-telephone.png` écrites dans le dossier de captures de la session (non commises : des images lourdes, sans valeur de source) |

Rouges **avant** ce chantier, pareils sur `origin/main`, non touchés : `verifie-cles-uniques` (`mnd_enfants_recus_vus` pris deux fois, trois clés non littérales), `verifie-la-cle-du-cron`, `verifie-le-rendez-vous-en-attente` (C14), `verifie-les-messages-de-la-seance` (VI10), `verifie-l-ecoute-des-vocaux`, `verifie-le-prenom-d-usage`, `verifie-le-oui-de-perle`, `verifie-reservation-express`, `verifie-les-douze-lunes`.

Pas de banc Chrome du panneau du bureau ni du formulaire « Dire le prix » : ils sont éprouvés par leur module pur et par la lecture de leur source (`verifie-la-memoire-des-prix`, section ⑤), pas à l'écran. Rien n'a été essayé sur une vraie fiche.

## 3. Les limites, dites franchement

- **Rien n'est en ligne.** Le Trône servi est celui d'avant ; les fonctions Edge sont celles d'avant ; 0305 n'est passée nulle part ; aucun secret posé ; aucun modèle Meta déposé. La procédure est dans `mise-en-service-et-retour-arriere.md`.
- **La question à l'équipe ne partira pas sans le modèle Meta** `rdv_a_eu_lieu` approuvé et le secret `WA_TEMPLATE_RDV_A_EU_LIEU`.
- **Le serveur ne tranche aucun prix et n'émet aucune facture** : c'est voulu (règle du 14 novembre, O03, O04). L'autonomie complète supposerait de lever la règle du 14 novembre, ce qui est son arbitrage.
- **Les abonnements (O08) ne sont pas construits.**
- **`InvoiceLine.prixConvenu`** n'est pas alimenté par la mémoire ; la carte `argent` d'`assistants_decisions` munie de faits (audit 04) n'est pas faite.
- **La base** : `clients_protege_tarif` est absent (la garde du tarif est tenue à l'écran) ; la RLS `staff_all` sur `payments` est large ; le `FOR UPDATE` de `avoir_solde_suffisant` n'est qu'un brouillon.
- **Les choix O01 à O12** n'ont jamais reçu de réponse : la première option de chacun a servi d'hypothèse (dite dans la synthèse). Son « construis » du 25 décembre a été pris comme le feu vert du lot 6 sous la première option d'O06.

## 4. Les arbitrages qui lui reviennent

1. Fusionner la branche et publier, pas par pas (le Trône d'abord, puis les fonctions à l'essai, puis 0305, puis le mode actif).
2. Déposer le modèle Meta et poser son secret.
3. Lever ou garder la règle du 14 novembre pour les factures non réglées.
4. O08 (abonnements) ; et confirmer ou corriger les premières options d'O01 à O12.
5. Réarmer `clients_protege_tarif` ; relire et numéroter le brouillon de l'avoir ; resserrer la RLS de `payments`.
