# Audit · facturation, devis, transmission, rapprochement, clôture, suivi des dossiers

Mission du 25 décembre 2026, phase A. Tronc audité : d34faa7d0. Chemins relatifs à la racine. Les bancs sont rattachés par leur nom. Non vérifiable ici : l'état réel de la base, les crons posés à la main, la valeur de `mnd_settings.relances.actives`, le détail de la clé d'idempotence de `whatsapp-envoi`.

Alias : finance = `src/shared/finance.ts` · facturation-pur = `src/shared/facturation-pur.ts` · factures-maison = `src/shared/factures-de-la-maison-pur.ts` · Factures = `src/apps/trone/routes/vente/Factures.tsx` · devis-lisible = `src/shared/devis-lisible-pur.ts` · une-piece-pur = `src/shared/une-piece-un-message-pur.ts` · envoi-piece = `src/apps/trone/routes/vente/envoi-de-la-piece.ts` · cloture-pur = `src/shared/cloture-du-jour-pur.ts` · cloture-fn = `supabase/functions/cloture-du-jour/index.ts` · a-ranger-pur = `src/shared/a-ranger-pur.ts` · relances-pur = `src/shared/relances-pur.ts`.

## 1. Constats

### Q1. Le cycle de vie d'une facture
- `Invoice.status` porte huit valeurs (`brouillon|estimé|à valider|envoyée|acceptée|confirmé|payée|refusée`, finance:254) ; une facture n'en utilise que trois. L'éditeur ne propose que brouillon ou envoyée (Factures:160). « Payée » ne s'atteint qu'en écrivant un versement : client (`invoiceSoldee`, finance:1208) ou serveur (`verse_sur_la_piece`, 0266/0297).
- Paiement partiel : `payments[]` (finance:69-101, 285), `encaisseUnePartie` (facturation-pur:136-155).
- `avoirXof` (finance:358) est un crédit prépayé consommé par la pièce, pas un avoir comptable. Il n'existe ni annulation ni avoir correctif.
- Une pièce émise se corrige sur place, tracée par `traces` (0092) et les gardes de 0015 ; sinon on l'efface.
- Effacement : une pièce non payée par toute l'équipe (Factures:213, 1270-1342 ; 0264), le numéro saute sans trace d'annulation ; une pièce payée par le souverain avec motif (`efface_la_piece_payee`, 0156).
- Le statut « annulée » est lu par le serveur (0266:346 ; a-ranger-pur:220, 249, 284) mais absent de l'union TypeScript ; aucun chemin du Trône ne l'écrit.
- Numéro : `nextInvoiceNumber` (finance:1251-1269) calcule sur le magasin local, par série et par an ; aucune unicité en base ; tiré dès l'ouverture du brouillon (Factures:1004). Côté serveur, seule `terminer-et-regler` numérote et cède en cas de collision (l.1741-1795) ; `boutique` insère aussi (l.338).

### Q1 bis. Le cycle de vie d'un devis
- États : brouillon, estimé, à valider, envoyée, acceptée, confirmé, refusée. Pas d'« expiré » : la péremption à 15 jours est calculée (`estPerime`, devis-lisible:472), jamais stockée.
- « Créer la facture » convertit le devis sur place (Factures:2809) : `kind:'facture'`, nouveau numéro MND, le numéro MND-D disparaît.
- « Confirmé » ouvre la fenêtre du rendez-vous (Factures:813-819, 845-855) ; `relieLaSeance` pose `apptId`.
- Accepté ou confirmé sans rendez-vous : « Planifier la séance » à trois endroits (`aTraiter` `planifier:`, facturation-pur:312-371 ; dossier `seance-a-planifier`, dossiers-pur:587-680 ; `etatDuDevis`, factures-maison:218-247).
- `devis-en-direct` écrit `status:'confirmé'` avec une place dans `lienDuDevis.place` sans créer de rendez-vous (l.936-976).

### Q2. La transmission
- Deux verrous : la marque `Invoice.whatsapp: PiecePartie` (finance:354 ; une-piece-pur:79-86), écrite par le client seul (`noteLaPiecePartie`) ; la clé serveur `piece-<id>` (une-piece-pur:50), renvoi à la minute (`CLE_DE_RENVOI`, l.69).
- Qui transmet : `useEnvoiDeLaPiece` (envoi-piece:123-376 : `apresReglement`, `aRegler`, `foyer`, `point`) ; Grenat dépose `envois` `env-piece-<id>` « à-préparer », le PDF se fait au Trône (cloture-fn:2762-2817) ; les relances déposent `rl-…`.
- La règle du 14 novembre (une facture non réglée ne part pas sans la direction) n'est codée qu'à trois endroits : Grenat (`a-autoriser`, cloture-pur:899-906), le caissier (`le-caissier-pur`), La journée (souverain seul, LaJournee:251-275).
- Gestes humains qui envoient une facture non réglée sans contrôle de rôle : Factures:2027 ; Carnet:376 (`renvoieLaFacture`) et Carnet:619 ; Caisse:3954 (« Enregistrer non payé ») ; le foyer (Carnet:1297-1298, GestesDuRendezVous:179) ; le point (LePoint:137, FenetreDuPoint:77). Deux vérités cohabitent : à arbitrer.

### Q3. Le rapprochement
- Rapproché : les parts « à rapprocher » du registre `payments` (`aRapprocherDe`, `aRapprocherXof`, a-ranger-pur:97-159) ; les collectes MTN reçues non posées, « à rapprocher », et les excédents (l.161-192).
- Où : la carte « À ranger ce soir », dans La journée seulement (LaJournee:29).
- Qui : l'équipe pose une part sur la pièce de sa cliente dans la limite du reste ; la direction tranche (a-ranger-pur:16-20, 72-79, 194-240). Tout passe par la fonction `a-ranger` → `range_sur_sa_piece`, `marque_pas_a_elle`, `tranche_la_part`, `tranche_l_excedent_mtn` (0300).
- `collectes_mtn.rapprochee` : action `rapprochee` de `collecte-mtn`, direction, après « Encaissé » (l.146-159, 1319-1324).
- Défaire un rangement est impossible : `retire_le_versement` (0282) ne rend pas l'argent au registre ; un versement rangé est refusé au retrait (a-ranger-pur:338-348).

### Q4. La clôture de Grenat
- Un seul jour : `clotureDuJour` (cloture-pur:741-1049) lit les rendez-vous de `f.jour` (l.748) et les pièces liées, datées du jour ou portant un versement du jour (l.860). Le mot du matin lit la veille (cloture-fn:2575). Crons 7 h à 22 h UTC et 5 h 45 (0156).
- Aucun rattrapage : un dossier ouvert d'un jour passé n'est plus relu ; il ne reste visible que par `clore:` dans Aujourd'hui.
- Trois gestes seule (cloture-pur:399-402 ; cloture-fn:2762-2817), sous condition `updated_at`.
- Laissé à la direction : à encaisser, sans état, sans facture, deux factures, prix, argent, brouillon, remises, papier `a-autoriser`, effacements, caisse du jour.
- Décisions : `cloture_decisions` (souverain, sans suppression) ; comptes rendus `clotures_de_grenat` (upsert `<branche>|<jour>|<moment>`). La clôture ne supprime rien ; un constat non tranché disparaît le lendemain parce que le jour change.

### Q5. Les listes d'actions concurrentes
Au moins sept : Aujourd'hui (`actionsDuJour` + `actionsDesDossiers`), « À traiter » de la Facturation, À faire (`piecesAAppeler`), `useLaMaisonATraiter`, La journée (constats de Grenat), À ranger ce soir, Dossiers/Demandes. Seul Aujourd'hui honore `mnd_actions_faites`. Clés communes seulement pour `verifier:` et `echue:`. Doublons : `point:<client>` et `echue:<pièce>` ; `rdv:` « À encaisser » et `point:` ; `clore:<rdv>`, les constats de Grenat et `useLaMaisonATraiter` ; « Planifier la séance » trois fois ; relance de devis sous trois clés ; « L'appeler » dans À faire et dans `point:`.

### Q6. Les traces
- `traces` (0092) : déclencheur sur toute écriture, lecture direction, 12 mois. Une transmission n'y paraît que comme changement de `data.whatsapp`.
- `journal_gestes` (0070 ; sync:1522-1564 ; `journal.ts` `NOM_DES_CHAMPS`) : seuls les champs nommés y sont inscrits ; `whatsapp`, `signales`, `remisLe`, `relanceProgrammee`, `echeance` n'y sont pas, donc ces gestes sont muets.
- Le journal des envois (`envois`, ids déterministes) et `messages_wa` sont la vraie trace serveur d'un envoi.

### Q7. Les relances d'impayés
- Tournée `relances-factures` (J+1/3/7/14 ; famille 7/14/30 ; jamais le dimanche ; 40 au plus) : code complet (VERSION 2026-12-18-b), cron `0 9 * * *` posé à la main, activation non vérifiable ; la note du 21 novembre (relances-pur:255-259) dit la tournée automatique éteinte, seules partent les relances programmées.
- Relances programmées `relanceProgrammee` (finance:319 ; relances-pur:255-336), posées depuis Le point (LePoint:145-156), écriture client.
- `BlocRelances` : pause et décalage, ouverts à toute personne qui encaisse. « À appeler » (`piecesAAppeler`, relances-pur:545-576) lu par À faire et par `point:`.

## 2. Matrice

### A. Facture

| Fonctionnalité | Référence | État | Règle | Dépendances | Bancs | Risque | Recommandation |
|---|---|---|---|---|---|---|---|
| Numérotation MND / MND-D / F | finance:1251-1269 ; Factures:1001-1004 ; terminer-et-regler:1741-1795 | partielle | compteur local par série et par an | sync | aucun repéré | double numéro (hors ligne, deux postes) ; trous | Compléter : numéro au serveur sous verrou à l'émission ; index unique `(branch, data->>number)` |
| Cycle brouillon → envoyée → payée | finance:254, 1208 ; 0266/0297 | fonctionnelle | « payée » suit l'argent | `payments[]` | verifie-la-facturation, banc-les-factures-simplifiees | deux juges | Conserver |
| Paiement partiel | facturation-pur:136-155 | fonctionnelle | payée une fois soldée | `invoiceResteXof` | banc-le-reste-d-une-facture | faible | Conserver |
| Paiements signalés | finance:389-413 ; facturation-pur:65-121 | partielle | une capture ne confirme rien | magasin client | verifie-la-facturation | double versement si deux postes confirment | Déplacer la confirmation vers une RPC (`verse_sur_la_piece`) |
| Avoir (`avoirXof`) | finance:358 | fonctionnelle | crédit prépayé | caisse | — | vocabulaire | Conserver, dire « crédit » à l'écran |
| Annulation, avoir correctif | — | absente | correction sur place | `traces` | — | reprise impossible sans réécrire | Compléter : « annuler » (statut `annulée`, attendu par 0266) et pièce correctrice liée |
| Effacement | Factures:213, 1270-1342 ; 0156 ; 0264 | fonctionnelle | non payée : équipe ; payée : souverain | garde des pièces payées | — | trou de numéro | Simplifier : direction seule pour une pièce transmise |
| Correction d'une pièce payée | 0015 ; 0092 | fonctionnelle | tracée | `traces` | — | silencieuse pour l'équipe | Conserver ; nommer les champs d'argent dans `journal_gestes` |
| Devis → facture sur place | Factures:2809 | partielle | la pièce change de `kind` | numérotation | banc-le-devis-remis | perte du MND-D | Compléter : facture neuve liée (`devisId`) |
| Pièce préparée écrite au serveur | terminer-et-regler:1117-1256, 1719-1805 | fonctionnelle | le serveur écrit si rien n'a bougé | `documents`, `updated_at` | — | collision gérée | Conserver : modèle pour l'émission par Opale |

### B. Devis

| Fonctionnalité | Référence | État | Règle | Bancs | Risque | Recommandation |
|---|---|---|---|---|---|---|
| Cycle du devis | finance:254 ; Factures:2690-2860 ; devis-lisible:169-366 | fonctionnelle | trois gestes cliente sans retour | banc-le-devis-remis | faible | Conserver |
| Expiration à 15 j | devis-lisible:472 | partielle | calculée, non stockée | verifie-la-relance-du-devis | un périmé reste « envoyée » | Compléter : état dérivé « expiré » unique |
| Accepté ou confirmé sans RDV | factures-maison:218-247 ; facturation-pur `planifier:` ; dossiers-pur:587-680 ; devis-en-direct:936-976 | redondante | « Planifier la séance » | banc-des-demandes | place promise sans RDV | Fusionner ; automatiser la pose (`pose_si_libre`) quand la place est choisie |
| Relance du devis | devis-lisible:453-502 ; aujourdhui-pur:568 ; facturation-pur `relancer:` | redondante | 3 jours | verifie-la-relance-du-devis | relance double ou oubliée | Fusionner sous `devis:<id>` |

### C. Transmission

| Fonctionnalité | Référence | État | Règle | Bancs | Risque | Recommandation |
|---|---|---|---|---|---|---|
| Marque `whatsapp` et clé `piece-<id>` | finance:354 ; une-piece-pur:50-124 ; 0150 | fonctionnelle | le premier envoi fait foi | verifie-une-piece-un-message | marque perdue si le poste tombe | Déplacer la pose au serveur |
| Envoi « à régler » | envoi-piece:147-225 | fonctionnelle | jeton Régler, refus si réglée | verifie-le-lien-d-une-piece | aucun contrôle de rôle | Compléter |
| Règle du 14 novembre | cloture-pur:899-906 ; le-caissier-pur ; LaJournee:251-275 | partielle | non réglée = direction | verifie-la-cloture-du-jour | contournée par cinq écrans | Arbitrer : garde unique dans `useEnvoiDeLaPiece`, ou règle dite valable pour l'automate seul |
| Papier déposé par Grenat | cloture-fn:2762-2817 | partielle | « à-préparer », PDF au Trône | — | attend un poste ouvert | Conserver ; dire l'attente dans le dossier |
| Reçu après règlement | envoi-piece:123 | partielle | argent du jour seulement | — | reçu jamais envoyé si règlement tardif | Compléter : rattrapage borné (7 jours, O04) |

### D. Rapprochement

| Fonctionnalité | Référence | État | Règle | Bancs | Risque | Recommandation |
|---|---|---|---|---|---|---|
| `verse_sur_la_piece`, `range_au_registre` | 0266 ; 0297 | fonctionnelle | verrou, idempotente | banc-c-est-regle, verifie-les-versements-se-reunissent | faible | Conserver : la seule porte sûre |
| Garde 0295 | 0295 | fonctionnelle | clés serveur restaurées | — | faible | Conserver |
| À ranger ce soir | a-ranger-pur ; ARangerCeSoir.tsx ; 0300 | fonctionnelle | l'équipe pose, la direction tranche | banc-a-ranger, verifie-a-ranger | liste séparée | Conserver le serveur ; afficher dans la liste unique (`enc:collecte:`) |
| `collectes_mtn.rapprochee` | collecte-mtn:146-159 | fonctionnelle | direction après « Encaissé » | verifie-a-ranger | « posée, à marquer » si la poussée a manqué | Conserver |
| Retrait d'un versement | 0282 ; a-ranger-pur:338-348 | partielle | direction, motif | — | argent nulle part | Compléter « Défaire le rangement » |
| Encaissement déclaré par l'équipe | 0271 ; whatsapp-automate | fonctionnelle | récapitulatif, Confirmer, porte unique | — | remise hors règle attend la direction | Conserver |

### E. Clôture de Grenat

| Fonctionnalité | Référence | État | Règle | Risque | Recommandation |
|---|---|---|---|---|---|
| Constat du jour | cloture-pur:741-1049 ; 0156 | fonctionnelle | un seul jour, six règles | dossier perdu le lendemain | Compléter : horizon glissant (le bureau, 120 jours) |
| Trois gestes seule | cloture-pur:399-402, 1073 | fonctionnelle | `gesteToujoursValable` | faible | Conserver : socle du bureau |
| Décisions | 0156 `cloture_decisions` | fonctionnelle | souverain, sans suppression | faible | Conserver comme registre unique des décisions du bureau |
| Compte rendu | cloture-fn:2880-2888 | fonctionnelle | upsert par moment | écrasé à chaque passage | Conserver |

### F. Listes d'actions

| Liste | Référence | État | Disparition | Risque | Recommandation |
|---|---|---|---|---|---|
| Aujourd'hui | aujourdhui-pur:673-689 ; useActions:185-246 | fonctionnelle | la cause, ou « C'est fait » | doublons internes | Conserver comme liste unique |
| « C'est fait » | actions-faites-pur:27-90 | fonctionnelle | signature `quoi|detail|depuis` | impayé masqué tant que le montant ne change pas | Simplifier : pas de « C'est fait » sur l'argent |
| À traiter de la Facturation | facturation-pur:282-371 | redondante | ignore « C'est fait » | un devis sous deux clés | Fusionner : lire `useActions` |
| À faire (`piecesAAppeler`) | AFaire.tsx:126-130 | redondante | — | double appel | Fusionner dans `point:` |
| `useLaMaisonATraiter` | useLaMaisonATraiter.ts | redondante | — | même RDV dans trois écrans | Fusionner dans le dossier |
| `clore:<rdv>` | aujourdhui-pur:345 | redondante | — | « Clore » sans savoir si elle est venue | Fusionner (`passe-sans-etat`) |
| `point:<client>` | aujourdhui-pur:487-516 | fonctionnelle | — | doublon avec `echue:` | Conserver comme vue par cliente |
| Dossiers / demandes | dossiers-pur:1002-1023 | fonctionnelle | `closLeDossier` | — | Conserver ; pas d'étape d'argent |
| La journée, À ranger ce soir | LaJournee.tsx ; ARangerCeSoir.tsx | fonctionnelle | — | liste parallèle | Conserver comme vue de caisse, alimentée par les dossiers |

### G. Traces et relances

| Fonctionnalité | Référence | État | Risque | Recommandation |
|---|---|---|---|---|
| `traces` | 0092 | fonctionnelle | faible | Conserver : la preuve |
| `journal_gestes` | 0070 ; journal.ts | partielle | gestes muets | Compléter `NOM_DES_CHAMPS` |
| Journal des envois | `envois`, `messages_wa` | fonctionnelle | faible | Conserver |
| Tournée des relances | relances-factures ; relances-pur:24-336 | code fonctionnel, activation NV | cron hors dépôt | Conserver ; migration pour le cron |
| Relances programmées | finance:319 ; LePoint:145-156 | fonctionnelle | muettes au journal | Conserver + tracer |
| Échéance à 14 jours | facturation-pur:34-40 | fonctionnelle | — | Conserver |

## 3. Brancher le dossier d'encaissement sans liste concurrente

Le type `Action` (`prochaine-action-pur.ts:131-171`) : `cle`, `sorte`, `clientId`, `nom`, `offre`, `quoi`, `detail`, `etat`, `echeance`, `responsable`, `maitre`, `geste {libelle, vers}`, `dossierId`, `depuis`, `heure`. Lecteurs de la sorte : `estDArgent` (point), `selonLesAcces`, `filtreDe`, `seRange` (tout sauf rendez-vous et demande), `vueDuJour`, `listeATraiter`.

Proposition : une sorte `encaissement` ; `estDArgent` la compte ; `filtreDe` la range sous « Paiements » ; `seRange` l'exclut (un dossier sort quand sa boîte devient « fait ») ; `cle` = `reference` du dossier ; `etat` = nom de la boîte ; `quoi` = verbe de la proposition ; `detail` = problème ; `depuis` = midi du jour ; `echeance` selon la boîte. Le producteur des dossiers remplace `clore:<rdv>` des jours passés ; `rdv:` du jour reste dans la colonne des rendez-vous ; `point:<client>` reste la vue par cliente.

## 4. Gestes serveur existants pour un bureau d'Opale

- Émettre une facture : aucune RPC ; les factures naissent au Trône (`nouvelleFacture`, `factureAEnvoyer`, `factureNeuveDuRituel`). Seul `terminer-et-regler` écrit une pièce préparée par un Trône (`ecrisLaPiecePreparee`, l.1719-1805). À créer pour le geste `emettre-la-facture` du bureau, sur ce modèle, avec numérotation serveur sous verrou.
- Poser un versement : `verse_sur_la_piece`, `range_au_registre`, `pose_le_merci_a_son_jour`, `range_sur_sa_piece`, `marque_pas_a_elle`, `tranche_la_part`, `tranche_l_excedent_mtn`, `retire_le_versement`, les réservations de référence (0281, 0299), les RPC de l'encaissement de l'équipe (0271). Pas de geste serveur pour confirmer un paiement signalé.
- Marquer une transmission : aucune RPC ne pose `Invoice.whatsapp` ; côté serveur `whatsapp-envoi`, `cloture-du-jour` (`envois` « à-préparer »), `relances-factures`, `envois-partent`, `terminer-et-regler` action `lien`.
- Passer honoré : `cloture-du-jour` (réglé en entier, `honoreParGrenat`), `regler-la-seance` (`honoreAuReglement`), `whatsapp-automate` (encaissement de l'équipe). Aucun geste serveur pour « venue », « absente », « annulée » : la main seule. Relier une pièce : `cloture-du-jour`.
