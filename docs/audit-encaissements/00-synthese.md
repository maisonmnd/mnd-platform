# Audit des encaissements · synthèse

Mission du 25 décembre 2026 (« Refonte de la caisse et autonomie opérationnelle d'Opale »), phase A. Tronc audité : d34faa7d0. Quatre rapports détaillés, une matrice par rapport (état, redondances, failles, recommandation) :

| Rapport | Périmètre | Matrice |
| --- | --- | --- |
| [01-caisse-et-paiement.md](01-caisse-et-paiement.md) | la Caisse (5 558 lignes), le paiement, l'idempotence, les webhooks, la monnaie | §3 |
| [02-facturation-transmission-cloture-suivi.md](02-facturation-transmission-cloture-suivi.md) | la facture, sa transmission, la clôture de Grenat, le suivi des restes, la clé du dossier | §2 |
| [03-opale-routines-equipe-permissions-traces.md](03-opale-routines-equipe-permissions-traces.md) | les trois Opales, les crons, l'équipe par WhatsApp, les permissions, les traces | §1 |
| [04-prix-catalogue-abonnements-memoire.md](04-prix-catalogue-abonnements-memoire.md) | le moteur tarifaire, le catalogue, les abonnements, la mémoire des décisions | §3 |

Légende commune : F fonctionnelle · P partielle · I interface seule · R redondante · O obsolète · NV non vérifiable.

## 1. Ce que l'audit a établi

1. **Aucun objet « dossier d'encaissement »** n'existait : l'état d'un rendez-vous était éclaté entre Aujourd'hui, « À ranger ce soir », la clôture de Grenat et `encaissements_de_l_equipe`. La clôture ne rejugeait que la veille.
2. **La pièce s'écrit toujours par un poste du Trône ouvert** (`useLaFinDuRituel`, `useLesEncaissementsDeLEquipe`). Aucune RPC n'émet une facture ; `terminer-et-regler` écrit une pièce préparée par un Trône. La numérotation vit au Trône.
3. **Le prix est un nombre sans « pourquoi »** : `personalPriceXof` (pricing.ts) rend un franc, `prixFixes` n'a ni date ni auteur, seul `InvoiceLine.prixConvenu` porte un début de raison. Les prix tenus de la bascule de janvier 2027 n'étaient pas lus par l'automate WhatsApp.
4. **Deux écritures d'argent n'étaient pas idempotentes** au comptoir : l'usage d'avoir (`uid()` à trois endroits) et le partage du pourboire dans `checkout`. Les versements du comptoir (`ip-`, `pay-`) ne sont pas protégés par la garde 0295.
5. **Les trois niveaux (automatique, validation rapide, arbitrage) existent déjà dans la charte** (`NIVEAUX`, maison-intelligente-pur.ts) et dans les cartes `assistants_decisions` de genre « argent ». Rien n'était à inventer, tout était à relier.
6. **Aucune Opale ne pouvait demander quelque chose à l'équipe** : Opale au Trône n'a aucun outil d'envoi (garde volontaire du 15 décembre), l'Opale du WhatsApp ne sert l'équipe que sur les numéros d'essai. Les envois sortants passent par la salle d'attente `envois` et le facteur `envois-partent` ; `livraisons_wa` est la boîte des livraisons entrantes, pas un canal d'envoi.
7. **Quatre hypothèses du cahier étaient fausses** (rapport 03, §0) : le canal d'envoi, la lecture de `assistants` par les crons, l'import de `signeLeMessage()` dans une fonction Edge, la capacité d'Opale à écrire à l'équipe.
8. **La Caisse portait des vestiges d'étapes** : `TempsDeLaCaisse` recevait `resume`, `ouvert`, `onBascule` que plus rien ne lisait ; deux boutons « Suivant » ne faisaient que défiler ; le net paraissait trois fois (tête, « Net à payer », barre) ; les pastilles de remise par ligne étaient affichées en permanence au bureau.

## 2. Vérifié en base le 25 décembre 2026 (lecture seule)

- `pg_trigger` : `clients_protege_tarif` **ABSENT** de la base (le fichier existe dans le dépôt, le déclencheur n'est pas posé) ; `avoir_solde_suffisant` et `invoice_trace_modif` présents.
- Décembre : 32 rendez-vous passés encore « confirmé » sur 94 ; 47 factures envoyées avec un reste (31 clientes, ≈ 1 657 000 F) ; 16 factures payées de décembre sur 36 jamais transmises ; 9 devis envoyés sans réponse, 9 brouillons ; 0 part KkiaPay à rapprocher, 1 collecte MTN que rien ne porte.
- La RLS `staff_all` sur `payments` laisse tout le personnel lire et écrire le registre (rapport 01, §3).

## 3. Ce que la branche `opale-encaissements` a construit en réponse

| Phase de la mission | Lot | État |
| --- | --- | --- |
| A · audit | 1 | fait : ce dossier |
| C · le dossier d'encaissement à sept états, trois niveaux | 1, 2 | fait : `src/shared/bureau-d-opale-pur.ts`, le panneau du bureau dans Aujourd'hui, La journée et la Caisse, la boîte dans À traiter |
| E · idempotence des écritures d'argent | 1 | fait : `avecLUsageDAvoir`, `addTipPartage` sous l'identifiant de la pièce, banc `verifie-les-ecritures-une-fois` |
| F · validation groupée, régularisation continue | 2 | fait : « Valider les N prêts » relit chaque dossier et dit son résultat ; une clôture ne ferme aucun dossier |
| C, F, G · routines backend | 3 | fait, **non déployé** : moment « bureau » de `cloture-du-jour`, cron horaire 0305 (**non appliquée**), mode « essai » par défaut |
| C · Opale demande à l'équipe | 3 | fait, **attend le modèle Meta** : question par la salle d'attente, réponse par trois boutons, relayée par le webhook, l'état écrit par `noter-l-etat` |
| D · moteur tarifaire explicable | 4 | fait : `src/shared/prix-explique-pur.ts` (origine, règle, validité, étapes, conflits, une recommandation au plus, `sur`), zéro écart avec `personalPriceXof` ; l'automate WhatsApp lit `prixTenus` |
| B · caisse compacte | 5 | fait : plus de temps repliés ni de « Suivant », un seul net hors de la barre, remises par ligne en francs dans la légende et taux dans un volet, trois colonnes au bureau, le ticket défile dans son bloc, le règlement colle |
| G · mémoire institutionnelle | 6 | fait, sous la première option d'O06 : « Dire le prix » au bureau, trois portées (cette venue par défaut, cette cliente, le catalogue), qui / quand / pourquoi gardés dans `mnd_memoire_des_prix`, redits sur la carte avant l'arbitrage suivant et sur la fiche sous le prix ferme ; aucun second tarif (`src/shared/memoire-des-prix-pur.ts`) |
| G · l'abonnement proposé (O08) | 7 | fait, sous la première option : un brouillon depuis l'historique (formule existante, économie réelle), « Proposer la formule » ou « Pas pour elle » par la direction seule, départ par la salle d'attente au nom de Perle (`src/shared/abonnement-propose-pur.ts`) |
| H · tests | tous | bancs statiques et éprouvés par fautes (`--prouve`), banc Chrome de la Caisse avec captures ; détail dans le rapport final |

## 4. Arbitrages qui restent à la direction

1. **La règle du 14 novembre 2026 contre l'autonomie** : une facture non réglée ne part jamais sans son oui. Le bureau la respecte (boîte « Facture à transmettre ») ; l'autonomie complète demanderait de la lever.
2. **Le modèle WhatsApp de la question à l'équipe** (`WA_TEMPLATE_RDV_A_EU_LIEU`) : à déposer chez Meta et à approuver ; son nom à poser en secret. Sans lui, la boîte « Attend une information » se remplit et personne ne reçoit la question.
3. **`clients_protege_tarif` absent de la base** : réarmer et étendre (rapport 04, §6) : la garde du tarif est tenue à l'écran seulement.
4. **La RLS `staff_all` sur `payments`** : restreindre au serveur et à la direction.
5. **`FOR UPDATE` dans `avoir_solde_suffisant`** : brouillon dans `docs/opale-encaissements/`, non joué.
6. **O06** et **O08** sont construits sous leur première option sur ses « construis » du 25 décembre (trois portées ; le brouillon d'abonnement validé par la direction). Si elle préfère une autre option de la maquette, c'est un réglage, pas une refonte.
