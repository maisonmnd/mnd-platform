# Audit · Opale, routines serveur, déclarations de l'équipe, permissions, traçabilité, mesure

Mission du 25 décembre 2026, phase A. Tronc audité : d34faa7d0. Chemins relatifs à la racine. Bancs rattachés par leur nom.

## 0. Quatre hypothèses du cahier qui sont fausses
1. `livraisons_wa` ne sert pas à envoyer : c'est la boîte des livraisons Meta entrantes (0293). Le chemin d'envoi : dépôt dans `envois` (la salle d'attente) ; le facteur `envois-partent` porte (son cron n'est pas dans le dépôt) ; trace dans `messages_wa` ; si le facteur est muet depuis plus de 5 min (`mnd_facteur.vuLe`), la fonction envoie elle-même par Graph v20.0.
2. Une fonction cron ne lit pas la table `assistants` ; seule `assistants-maison` la lit (identité, porte par jeton). Les interrupteurs vivent dans `documents.mnd_settings` (`equipeDuMatin.actif`, `cloture.heures`, `caissier`, `opaleAuTrone.actif`).
3. `signeLeMessage()` n'est pas importable dans une fonction Edge ; chaque fonction porte une constante `DEVISE` recopiée, comparée par son banc.
4. Aucune des trois Opales ne peut aujourd'hui demander quelque chose à l'équipe : Opale au Trône n'a aucun outil d'envoi (`opale-au-trone-pur.ts:397-417`) ; l'Opale du WhatsApp ne sert l'équipe que sur les numéros d'essai (`opale-pur.ts:134-139`). Les fonctions qui écrivent à l'équipe sont `whatsapp-automate`, `equipe-du-matin`, `paie-mtn`, `cloture-du-jour` (la dîme).

## 1. Matrice

| # | Fonctionnalité | Référence | État | Règle métier | Dépendances | Bancs | Risque |
|---|---|---|---|---|---|---|---|
| A1 | Opale du WhatsApp (clientes) | opale-pur.ts:134-139, 275-281, 387-571 ; whatsapp-automate | fonctionnelle si `mnd_opale.qui='opale'` | 40 messages par numéro et par 24 h, 700 signes, 6 tours, 85 s ; interdits : annuler, montant hors catalogue, remise, code, avis médical, citer un numéro ; relance après 3 h | `ANTHROPIC_API_KEY`, `messages_wa`, `fils_automate`, `mnd_opale_compte` | verifie-opale, verifie-l-automate-wa, verifie-le-plafond-des-messages, verifie-mesurer-opale | moyen : réglée par défaut sur « automate » |
| A2 | Opale au Trône (consignes) | opale-au-trone-pur.ts:99-119, 324-390, 397-417 ; assistants-maison:3857-4010 ; 0292 | fonctionnelle | 2 consignes par passage, bail 5 min, 2 essais ; outils `chercher_fiche`, `lire_le_jour`, `poser_rdv`, `deplacer_rdv`, `annuler_rdv`, `poser_note`, `passer_la_consigne`, `repondre` ; aucun envoi, rien d'argent, aucune suppression | `assistants_consignes`, `mnd_settings.opaleAuTrone`, plafond | verifie-opale-au-trone, verifie-les-consignes | faible ; coût Opus |
| A3 | Opale de l'ordinateur | docs/ASSISTANTS.md ; porte assistants-maison:4011-4016 | non vérifiable (hors dépôt) | actions `rdv.*`, `note.poser`, `consigne.*`, `pont.*` | `assistants.empreinte` | verifie-les-assistants, verifie-le-pont | — |
| A4 | L'équipe demande à Opale par WhatsApp | demandes-de-l-equipe-pur.ts:103-108 ; whatsapp-automate `laDemandeDeLEquipe` | fonctionnelle | quatre gestes (deplacer, poser, encaisser, aucune) ; rien avant « Confirmer » ; id `rdv-wa-eq-<hash>` ; pose du jour refusée | `tete_du_numero` (0102), `team.data.phone` | verifie-les-demandes-de-l-equipe | moyen : un numéro mal rangé tait le canal |
| B1 | Clôture de Grenat 15 h et 19 h | cloture-fn:2551-2921 ; cloture-pur:10-33, 785-806 ; 0156 | fonctionnelle | cron chaque heure 8 h–23 h Cotonou ; agit aux heures réglées ; trois gestes sûrs sous `updated_at` (l.2762-2817) ; compte rendu `branche|jour|moment` ; bilan `grenat:<jour>` | `mnd_settings`, push-notify, salle | verifie-la-cloture-du-jour | moyen : « sans état » et « à encaisser » restent à la main |
| B2 | Matin de Grenat 6 h 45 | 0156 | fonctionnelle | la veille | idem | idem | faible |
| B3 | Le caissier, 5 min | 0207 ; le-caissier-pur.ts | fonctionnelle (`mnd_settings.caissier`) | `prevenus` écrit avant la notification | idem | verifie-le-caissier | faible : 200 appels par jour sans garde SQL |
| B4 | L'équipe du matin 6 h | equipe-du-matin/index.ts (`envoieDIci` 933-963, `depose` 965-992, `changeLEtat` 1000-1013) ; 0243 ; 0270 | fonctionnelle si `equipeDuMatin.actif` et quatre modèles posés | dépôt 5 h 45–8 h ; idempotent par id ; respecte arrêts et pauses | secrets `WA_TEMPLATE_*`, `envois`, `team`, `mnd_facteur` | verifie-l-equipe-du-matin | moyen : modèles Meta |
| B5 | Relances d'Opale | 0213 → 0283 (`*/5 7-19`) | fonctionnelle | après 3 h, 8 h–21 h | A1 | verifie-les-relances | faible |
| B6 | Opale au Trône (cron) | 0292:43-78 ; `opale_au_trone_a_du_travail()` | fonctionnelle | aucun appel sans travail | A2 | verifie-opale-au-trone | faible |
| B7 | Réception WhatsApp, accusé d'abord | 0293 | fonctionnelle | accusé à Meta puis traitement par numéro, `skip locked` | whatsapp-webhook | verifie-la-reception-wa | faible |
| B8 | Les paiements se posent seuls | 0280 ; regler-la-seance `poser-le-registre` ; `releves_du_registre` | fonctionnelle | idempotent | `verse_sur_la_piece` | verifie-la-releve-du-registre | faible |
| B9 | Devis et boutique se posent seuls | 0294 ; `releves_en_ligne` | fonctionnelle | idem | devis-en-direct, boutique | verifie-les-paiements-en-ligne-se-posent | faible |
| B10 | Filet des rendez-vous | 0284 | fonctionnelle | « à reprogrammer » sans place depuis 10 min : direction prévenue | push-notify | verifie-le-filet-des-rendez-vous | ne couvre pas les RDV passés sans état |
| B11 | Crons SQL de garde | 0143, 0151, 0222, 0245, 0262 | fonctionnelle | SQL pur | `appelle_fonction_edge` | — | faible |
| B12 | Crons hors dépôt | REPRENDRE.md:8008 ; `supabase/staff_push_cron.sql` ; `reglage_avis_google_21h05_20261221.sql` | non vérifiable | `envois-partent` (chaque minute) est le facteur de tout le WhatsApp sortant ; `confirmation-rdv`, `mnd-staff-rdv-1h`, `sauvegarde-nuit`, `avis-google-*` | — | — | élevé : rien n'est versionné ; `staff_push_cron.sql` porte une clé publiable en clair |
| B13 | `assistants_pont` | 0290 ; ASSISTANTS.md §23 | fonctionnelle | quatre genres, péremption ; pas une file de cron | `assistants` | verifie-le-pont | faible |
| B14 | Salle d'attente et facteur | `envois` ; equipe-du-matin:965-992 | fonctionnelle côté fonctions ; cron du facteur NV | heures calmes sauf types listés ; `envois_arretes`, `modeles_en_pause` | `mnd_facteur.vuLe` | verifie-la-salle-des-envois, verifie-envois | moyen : facteur hors dépôt |
| C1 | Fin du rituel | shell/useLaFinDuRituel.ts:41-43, 215-219 | fonctionnelle, un Trône ouvert nécessaire | pièce réservée sous condition, prix figé, facture écrite sans passer honoré ; `honoreAuReglement` → `honorAppointment({muet:true})` | terminer-et-regler, regler-la-seance | verifie-terminer-et-regler, verifie-la-piece-preparee | moyen : sans poste, points, stock, mission attendent (`suitesLe`) |
| C2 | L'équipe encaisse par WhatsApp | encaissement-de-l-equipe-pur.ts (max 2 000 000, remise 50 %, attente 90 s) ; 0271 ; shell/useLesEncaissementsDeLEquipe.ts ; whatsapp-automate:13192-13219 | fonctionnelle, dépend d'un poste | une déclaration ouverte par RDV ; le poste fige le prix et écrit ; remise > 50 % → direction ; MoMo par `verse_sur_la_piece` avec référence (0281) ; « Confirmer » passe honoré | RPC 0271 | verifie-l-encaissement-de-l-equipe, verifie-l-accord-whatsapp | moyen : sans poste, la déclaration expire ; moyen déclaré, pas prouvé |
| C3 | La direction accorde une remise | whatsapp-automate `demandeLaRemiseALaDirectionWa` | fonctionnelle | boutons dans la fenêtre de 24 h, sinon modèle `WA_TEMPLATE_REMISE` | `lesNumerosDeLaDirectionWa` | verifie-l-accord-whatsapp | faible |
| C4 | Qui passe un RDV honoré | clients/actions.tsx:161-327 ; cloture-fn:2782 ; regler-la-seance, collecte-mtn, mnd-pay (`honoreAuReglement`) ; whatsapp-automate | fonctionnelle et redondante : cinq portes, deux marques serveur | les suites ne tournent que sur un poste ouvert (useLaFinDuRituel:215-219 ; shell/useLaMainDeGrenat.ts:153-162) | un poste ouvert | bancs C1, C2, verifie-la-cloture-du-jour | moyen : une sixième porte sans hook perdrait points et stock |
| C5 | Dire venue, absente, annulée | annulations-pur.ts:119-135 ; cloture-pur:798-806 | interface seule (Trône) ; aucune voie WhatsApp ni serveur | interdit à Grenat seul (ASSISTANTS.md §21) | Trône | aucun | élevé : les RDV passés restent « confirmé » |
| C6 | Ce que l'équipe ne peut pas faire | demandes-de-l-equipe-pur.ts ; encaissement-de-l-equipe-pur.ts | fonctionnelle | pas de prix libre, pas d'offre, pas de paiement confirmé sans référence ni poste | — | bancs C2, A4 | faible |
| D1 | Rôles et portée | auth.ts:482-483 ; `est_direction()` (0089) ; `is_staff()` (apply_rls_prod.sql:117-162) | fonctionnelle | les restrictions du « maître » ne sont tenues qu'à l'écran (routes/index.tsx:687-805, Calendrier.tsx:106, Acces.tsx) | — | verifie-postes, verifie-le-personnel | élevé : par l'API, tout compte du personnel écrit tout |
| D2 | Fiches de poste | postes.ts:89-374 | interface seule | aucune garde ne les applique | — | verifie-postes | moyen |
| D3 | RLS `invoices`, `payments`, `appointments` | 0012:45 (`staff_all`) ; 0074:20-22 (`priceXof`, `discountXof` non couverts) ; 0219 ; 0264 ; 0296 ; 0266 | partielle | la cliente gardée sur l'argent ; l'équipe a tout droit sauf suppression et frais offerts | `is_staff`, `est_direction` | verifie-une-seule-porte, verifie-l-effacement-de-la-direction | élevé pour prix et remise |
| D4 | Qui change un prix | 0091 (grille, direction) ; shell/LaFenetreDesPrix.tsx, PrixRapide.tsx sans contrôle de rôle | partielle | le prix figé est « honoré exactement » | — | verifie-prix, verifie-la-remise | élevé |
| E1 | `traces` | 0092:38-52, 186-196 | fonctionnelle | déclencheur definer ; compte, porte, appareil, avant/après ; direction ; 12 mois ; voit prix, facture, paiement, honoré, y compris par une fonction | — | verifie-traces | faible |
| E2 | `journal_gestes` | 0070:27-38 ; assistants-maison:2330-2349 ; whatsapp-automate:13087-13094, 13263-13270 | fonctionnelle, déclarative | `{quand, parNom, porte, verbe, table, ecran, pieceId, champs}` | — | verifie-journal | moyen |
| E3 | `actions_faites` | actions-faites-pur.ts:1-80 | fonctionnelle | range la ligne sans toucher sa cause ; 90 jours | — | verifie-c-est-fait | moyen : « rangé » n'est pas « fait » |
| F1 | Consommables du rituel | stock.ts:823 (`consommerPourRituel`, `rdv:<id>`) | fonctionnelle côté client | à l'honneur | poste ouvert | verifie-stock | moyen |
| F2 | La Gamme sort du stock | 0269 (trigger) | fonctionnelle côté serveur | une seule sortie | — | verifie-la-gamme-sort-du-stock | faible |
| F3 | Points du Cercle | clients/actions.tsx:37-59 | fonctionnelle côté client | garde `pointsAwarded`, `suitesLe` | poste ouvert | verifie-le-club | moyen |
| F4 | Mission du prestataire | missions-prestataires.ts:29 | fonctionnelle côté client | à l'honneur | poste ouvert | verifie-les-missions-des-prestataires | moyen |
| F5 | Argent et caisse du jour | 0266 ; `tpe_especes` (0271) ; cloture-pur:21-24 | fonctionnelle | la caisse du jour est calculée, pas écrite | — | verifie-la-caisse-du-jour | faible |
| G1 | Mesurer Opale | mesurer-opale-pur.ts:1-90 ; MesurerOpale.tsx | fonctionnelle, coût faussé depuis 0292 | `compteDOpaleAuTrone` (assistants-maison:3842-3856) ajoute ses appels à la même ligne mensuelle | `mnd_opale_compte` | verifie-mesurer-opale | moyen |
| G2 | Plafond et prix de l'IA | opale-plafond-pur.ts ; ia-budget-pur | fonctionnelle | plafond du mois | — | verifie-le-prix-de-l-ia | faible |
| G3 | Temps et clics au Trône | — | absente | — | — | — | le gain d'Opale côté équipe n'est pas mesurable |

## 2. Recommandations

| # | Recommandation | Justification |
|---|---|---|
| A1 | Conserver ; afficher l'état du réglage `mnd_opale` | défaut sur « automate » |
| A2 | Conserver ; ne pas lui donner d'outil d'envoi ; « demander à l'équipe » passe par la fonction de la section 4 | garde volontaire |
| A4 | Conserver ; voie de secours dans la fenêtre de 24 h | canal déjà gardé |
| B1 | Compléter : les constats `sans-etat` et `a-encaisser` nourrissent la question | la règle 1 n'a aucun moteur |
| B3 | Simplifier (optionnel) : une garde SQL « y a-t-il du nouveau » | 200 appels par jour |
| B12 | Compléter, prioritaire : versionner les crons du tableau de bord dans une migration ; retirer la clé en clair de `staff_push_cron.sql` | dépôt public |
| B13 | Conserver tel quel | pas une file |
| C1, C2, C4, F1, F3, F4 | Déplacer à terme les suites au serveur (modèle 0269) ; fusionner les marques en une `honore:{par, le, suitesLe}` avec un seul hook | cinq portes, deux hooks |
| C5 | Automatiser avec la question à l'équipe ; la réponse humaine devient la déclaration | seul vrai trou fonctionnel |
| D1, D3, D4 | Compléter : garde en base du prix et de la remise hors direction, modèle 0091 et 0296 | tenu à l'écran seulement |
| E2 | Compléter : chaque geste serveur écrit sa ligne de journal | lecture humaine |
| E3 | Conserver, mais pas pour « venue ou absente » | range sans clore |
| G1 | Compléter : séparer le compte d'Opale au Trône | coût par RDV faussé |
| G3 | Compléter : commencer par les délais déjà gardés | rien n'existe |

## 3. Les crons (UTC ; Cotonou = UTC+1)

| Job | Planification | Cible | Garde | Source |
|---|---|---|---|---|
| `rappels-j1-chaque-heure` | `0 * * * *` | `rappels_j1_soir_sql()` | SQL | 0143 |
| `efface-le-prive-des-cartes` | `17 3 * * *` | SQL | — | 0151 |
| `conseil-du-matin` | `0 6 * * *` | conseil-du-matin | — | 0151 |
| `cloture-de-grenat-matin` | `45 5 * * *` | cloture-du-jour `matin` | compte rendu | 0156 |
| `cloture-de-grenat` | `0 7-22 * * *` | cloture-du-jour | `updated_at`, `notifieLe` | 0156 |
| `paie-par-mtn` | `*/10 * * * *` | `passe_la_paie_mtn_sql()` | registre | 0163 |
| `collecte-par-mtn` | `*/2 * * * *` | `passe_la_collecte_mtn_sql()` | — | 0200 |
| `le-caissier-de-grenat` | `*/5 6-22 * * *` | cloture-du-jour `caisse` | `prevenus` | 0207 |
| `opale-relances` | `*/5 7-19 * * *` | whatsapp-automate `relances` | fenêtre 8 h–21 h | 0213, 0283 |
| `libere-les-places-en-attente` | `*/5 * * * *` | SQL | — | 0222 |
| `equipe-du-matin` | `0 5 * * *` | equipe-du-matin | id d'envoi, interrupteur | 0243 |
| `pose-les-controles-sowa` | `*/10 * * * *` | SQL | — | 0245 |
| `guet-des-ecritures` | `7 * * * *` | SQL + push | — | 0262 |
| `les-paiements-se-posent-seuls` | `*/5 * * * *` | regler-la-seance | idempotent | 0280 |
| `filet-des-rendez-vous` | `*/5 7-20 * * *` | `guette_les_rendez_vous_en_danger()` | une marque par report | 0284 |
| `opale-au-trone` | `* * * * *` | assistants-maison `opale.tour` | `opale_au_trone_a_du_travail()` | 0292 |
| `reception-wa-rattrapage` | `* * * * *` | whatsapp-webhook `rattrapage` | `livraisons_wa_en_souffrance()` | 0293 |
| `les-devis-se-posent-seuls`, `la-boutique-se-pose-seule` | `*/5 * * * *` | devis-en-direct, boutique | idempotent | 0294 |

Hors dépôt, non vérifiables : `envois-partent` (chaque minute), `confirmation-rdv` (`*/10`), `mnd-staff-rdv-1h` (`*/15`), `sauvegarde-nuit` (`0 2`), `avis-google-heures`, `avis-google-21h05`, et les anciens `rappels-j1-*` à vérifier supprimés.

## 4. Le canal pour qu'Opale demande à l'équipe si un rendez-vous a eu lieu

Recommandation : une fonction cron dédiée sur le modèle de `supabase/functions/equipe-du-matin/index.ts` (réglage, dépôt dans la salle, envoi direct si le facteur est muet, état conditionnel, réponse à un bouton relayée par le webhook, porte par clé de cron ou session de la direction), plutôt que d'agrandir `cloture-du-jour`.

1. Quels rendez-vous : la règle 1 de Grenat (passé, encore « confirmé », constat `sans-etat` ou `a-encaisser`) ; ici, les dossiers `attend` du bureau.
2. La question : dépôt dans `envois` d'un modèle Meta approuvé à boutons de réponse rapide, adressé au maître du rendez-vous (`team.data.phone`, rôle admis par `peutDemanderAOpale`) ou au décideur ; id `rdv-lieu-<rdvId>` (une seule question par rendez-vous) ; charges `RDV_LIEU:<rdvId>:VENUE|ABSENTE|AUTRE` ; le rendez-vous désigné par les initiales et l'heure, jamais un nom ; nom du modèle dans un secret `WA_TEMPLATE_RDV_A_EU_LIEU`.
3. La réponse revient par `whatsapp-webhook` (`livraisons_wa` → `messages_wa`, `e.bouton.id`), à exclure des messages confiés à l'automate (l.2782-2791, 2807-2809), traitée dans un nouveau bloc sur le modèle `EQUIPE_TARD` (l.2875-2896) : POST vers la fonction avec la clé service, `{geste:'repondre', rdvId, rep, numero}`. La fonction vérifie que le numéro qui répond est le `colis.numero` de l'envoi, ne prend la réponse qu'une fois (écriture conditionnelle), relit le rendez-vous et écrit sous `updated_at`.

| Réponse | Écriture |
|---|---|
| VENUE, réglé en entier | honoré, comme Grenat (`honoreParGrenat` ; suites par `useLaMainDeGrenat`) |
| VENUE, reste dû | le flux existant de l'encaissement d'équipe (`MND:EQ|E…`), qui passe honoré à « Confirmer » |
| ABSENTE | `status:'annulé'`, `absente:{le, par}` (annulations-pur.ts:119-122), push à la direction |
| AUTRE | rien n'est écrit ; renvoyé au Trône |

Toujours : une ligne `journal_gestes` `geste-rdv-lieu-<rdvId>`, la trace 0092, une réponse au fil terminée par la devise. Voie de secours dans la fenêtre de 24 h : boutons interactifs `MND:EQ|` par `whatsapp-automate` (tiroir `equipe`, `boutonsALEquipe` l.12457). À prévoir : le type d'envoi dans la liste qui passe les heures calmes ; le modèle à créer et approuver chez Meta (catégorie utilitaire) ; bancs (règle pure, blocs copiés, numéro étranger refusé, une seule réponse prise).

Squelette d'une fonction cron de la Maison : migration `cron.schedule` avec garde SQL `security definer` (modèle 0292:43-78) ; fonction avec `VERSION`, `DEVISE` recopiée, `dis()`, blocs ⟨…⟩ copiés depuis le module pur et comparés par le banc, `depose()` idempotent par id, `envoieDIci()` quand le facteur se tait, `changeLEtat()` à trois essais sous `updated_at`, `journal_gestes` en upsert à id stable, `Deno.serve` avec clé service ou `est_direction`.
