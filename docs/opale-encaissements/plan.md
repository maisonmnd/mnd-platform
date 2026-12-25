# Opale · encaissements — le plan d'implémentation

Mission du 25 décembre 2026. Branche `opale-encaissements`, construite dans le dépôt réel, jamais déployée par la session (« Ne déploie rien en production sans mon accord final »). Un commit par lot.

L'ordre est celui que la mission recommandait : garde-fous, puis détection et préparation, puis prix et caisse, puis validation groupée, puis mémoire et routines.

## Lot 1 · l'audit et les garde-fous (ce441f1b6)

- `docs/audit-encaissements/` : quatre rapports et la synthèse.
- `src/shared/bureau-d-opale-pur.ts` : **le dossier d'encaissement**, un par rendez-vous passé ou pièce ouverte, sept états (`SeptEtats` : rendez-vous, prestations, ticket, facture, paiement, rapprochement, transmission), rangé dans l'une des sept boîtes (`BOITES` : Fait, Prêt à valider, Arbitrage, Attend une information, Paiement à vérifier, Facture à transmettre, Solde à recouvrer). `dossiersDuBureau(faits)` est la seule règle ; le Trône et le serveur l'appellent avec les mêmes faits.
- Les écritures d'argent une seule fois : `avecLUsageDAvoir` (finance-pur, identifiant `usage-<pièce>`), `addTipPartage` (tips, `tp-<pièce>-<membre>`). Banc `scripts/verifie-les-ecritures-une-fois.mjs` (+ `--prouve`).

## Lot 2 · le bureau au Trône (c5cdeeb82)

- `src/apps/trone/routes/finances/BureauDOpale.tsx` : le panneau (sept chips, les dossiers en cartes : le jour, la cliente, le problème, ce qu'Opale a trouvé, fait, propose, et le geste). Le même dans Aujourd'hui, La journée et la Caisse (`compact`).
- `useLeBureauDOpale.ts` : une seule prise des faits du Trône (Carnet sur l'horizon, pièces, fiches, salle d'attente, décisions, demandes, journal, collectes MTN pour la direction).
- `useGestesDuBureau.ts` : les gestes, chacun relu sur la ligne fraîche puis noté au journal. « Valider les N prêts » passe dossier par dossier et dit le résultat de chacun.
- `src/shared/bureau-d-opale.ts` : deux documents partagés du personnel, `mnd_bureau_demandes` et `mnd_bureau_faits` (RLS de 0130, aucune migration).
- La boîte dans À traiter : sorte `encaissement` de `prochaine-action-pur` ; `estDArgent` la compte, `seRange` l'exclut.

## Lot 3 · la routine serveur et la question à l'équipe (0173bdd14)

- `supabase/functions/cloture-du-jour/index.ts` : le moment « bureau » (`corps.moment === 'bureau'`), bloc ⟨bureau-d-opale⟩ recopié du module pur (`node scripts/bureau-d-opale-copie-serveur.mjs`, `--verifie`). Mode lu dans `mnd_settings.bureau.mode` : absent = « essai » (rien d'écrit que le compte rendu), « actif », « eteint ».
- `supabase/migrations/0305_le_bureau_d_opale.sql` : le cron `le-bureau-d-opale`, chaque heure de 7 h à 20 h (Cotonou). **Écrite, non appliquée.**
- La question « ce rendez-vous a-t-il eu lieu ? » : déposée dans `envois` (colis WhatsApp, modèle `WA_TEMPLATE_RDV_A_EU_LIEU`, trois boutons `BUREAU_VENUE:<rdv>:venue|absente|annulee`), portée par le facteur. La fonction ne parle jamais à Meta.
- `supabase/functions/whatsapp-webhook/index.ts` : le bouton de l'équipe (bloc ⟨bouton-du-bureau⟩) est rendu à `cloture-du-jour` (geste `bureau-reponse`), qui écrit la réponse et l'état (`noter-l-etat`) ; le webhook dit « c'est noté » sur le fil.
- Le réglage de la direction dans le panneau (mode, émission seule), `Settings.bureau`.
- Banc `scripts/verifie-le-bureau-d-opale.mjs` : 145 contrôles, 36 fautes criées.

## Lot 4 · le prix expliqué (01403f3e7)

- `src/shared/prix-explique-pur.ts` : `prixExplique(sv, p, ctx)` rend le franc de `personalPriceXof` et son explication : `origine` (prix ferme, prix tenu, forfait, catalogue ferme, hors calibre, calibre, comptage par longueur, comptage, longueur, modèle, catalogue), `regle` (les mots de `regimeTarifaire`), `validite` (`jusquau` pour un prix tenu), `etapes`, `conflits`, `recommandation` (une au plus), `sur` (`prixFerme` et aucune question ouverte). `prixExpliqueDuRituel` pour le dossier entier.
- L'automate WhatsApp lit `prixTenus` sous `prixFixes`, au jour de Cotonou (recommandation 1 de l'audit 04).
- Banc `scripts/verifie-le-prix-explique.mjs` : 39 contrôles, 12 fautes criées, dont l'invariant « zéro écart avec `personalPriceXof` » sur 48 couples.

## Lot 5 · la caisse compacte (2b9112ed9)

- `Caisse.tsx` : `TempsDeLaCaisse` perd `resume`, `ouvert`, `onBascule` ; l'état `tempsOuvert` et `bascule` disparaissent ; les deux « Suivant » sont retirés ; le « Net à payer » du bloc du ticket est retiré (une source, `aPayerXof`, lue en tête et dans la barre collante) ; la légende d'une ligne dit la remise en francs, les taux vivent dans le volet « Remise ligne » ouvert d'un toucher.
- `vente.css` : le volet des taux replié partout ; au bureau (≥ 1 101 px) trois colonnes, le bloc du ticket défile dans son bloc, la tête se resserre, le règlement colle au bas. Sous 1 101 px, rien ne change (barre du pouce, blocs empilés).
- Bancs : `verifie-la-caisse-simplifiee`, `verifie-l-ordre-de-la-sortie`, `verifie-le-paiement`, `verifie-la-caisse-fluide`, `verifie-les-moyens-du-serveur-dans-la-vente` ; banc Chrome `banc-la-caisse-simplifiee.mjs` avec la scène 8 (1366 × 768 et 1920 × 1080 sans défilement global, règlement collant, un seul net, aucun « Suivant », taux repliés) ; `banc-l-ordre-de-la-sortie.mjs` mis à jour.

## Lot 6 · la mémoire des prix (823a6ebce ; construit sur son « construis » du 25 décembre, première option d'O06)

- `src/shared/memoire-des-prix-pur.ts` : une décision de prix = le prix, la portée, qui, quand, pourquoi, ce que le bureau lisait, et la décision qu'elle remplace (`avant`). Trois portées : **ce rendez-vous** (défaut), **cette cliente**, **le catalogue**. `refusDuPrixDit` dit pourquoi un prix dit ne se garde pas (sans raison, à virgule, plusieurs prestations pour un accord, un comptage au catalogue). Une décision par clé ; le ménage oublie les venues au-delà de 120 jours, jamais les accords. `memoireDuDossier` : trois lignes au plus pour la carte.
- `src/shared/memoire-des-prix.ts` : le document partagé `mnd_memoire_des_prix` (RLS de 0130, aucune migration) ; la direction seule écrit, par le bureau.
- `useGestesDuBureau.ditLePrix` : refus d'abord, puis le Carnet reçoit le prix figé (`priceXof`) dans tous les cas ; « cliente » écrit aussi `prixFixes` sur la fiche ; « catalogue » écrit `priceXof` de la prestation (prix fixe seulement) ; la décision se garde, la clé du dossier se tranche, le journal du bureau le note. **Aucun prix n'est calculé là** : `personalPriceXof` reste le seul moteur ; le serveur ne lit jamais cette mémoire.
- `BureauDOpale.tsx` : « Dire le prix » (direction seule) ouvre un formulaire dans la carte : le prix, pourquoi, trois portées en boutons radio ; la carte d'un dossier « prix à trancher » redit la mémoire (« Mémoire · 38 000 F pour cette cliente (Soin profond) · La direction, 26 déc. 2026 · elle revient chaque mois »).
- `Customers.tsx` : sous un prix ferme, la raison, la date et la main quand il a été tranché au bureau.
- Banc : `verifie-la-memoire-des-prix` (55 épreuves, 12 fautes criées).

## Lot 7 · l'abonnement proposé (O08, première option ; sur son « construis le reste jusqu'à 5 »)

- `src/shared/abonnement-propose-pur.ts` : depuis son historique seulement. Une cliente venue au moins trois fois en 92 jours (honorées, avec prestation), sans formule qui court, dont les venues tiennent dans une formule EXISTANTE et ouverte du catalogue (jamais un pack) qui lui aurait coûté moins (`formuleLaPlusUtile`, la même règle que Ma Couronne) : un brouillon, la plus grande économie d'abord. Une proposition partie se tait 90 jours (`abonnement-propose:<cliente>:<formule>`), un « pas pour elle » 180 jours (`abonnement-ecarte:<cliente>`), par les décisions tranchées.
- `useLeBureauDOpale` : un dossier « prêt » de genre `abonnement`, SANS geste sûr (ni la routine ni « Valider les N prêts » ne le touchent), visible de la direction seule ; la carte dit les faits et le message tel qu'il partira.
- `useGestesDuBureau` : « Proposer la formule » dépose une ligne « programme » de la salle d'attente, au nom de Perle (le modèle d'ouverture si sa fenêtre est fermée), signée de la devise, et tranche la clé ; « Pas pour elle » tranche l'écart. Rien n'est signé : la formule se prend au comptoir ou dans Ma Couronne.
- Le serveur ne lit ni les formules ni les brouillons.
- Banc : `verifie-l-abonnement-propose` (49 épreuves, 12 fautes criées).

## Ce qui reste hors de ces sept lots

- Le serveur : `FOR UPDATE` dans `avoir_solde_suffisant` (brouillon `brouillon-avoir-for-update.sql`, non joué) ; réarmer `clients_protege_tarif`.
- `InvoiceLine.prixConvenu` alimenté par la mémoire, et la carte `argent` d'`assistants_decisions` munie de faits (audit 04, recommandation 4) : non faits.
