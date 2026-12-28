# Backend — Supabase (couche de synchronisation offline-first)

La plateforme fonctionne **sans backend** : tout vit en `localStorage` et les
5 surfaces se parlent via des ponts (mêmes clés que les prototypes). Cette couche
ajoute un backend **Supabase** optionnel : dès que les clés sont présentes, chaque
magasin s'hydrate depuis Postgres, pousse ses changements, et reçoit ceux des
autres postes en temps réel — sans rien casser du mode local.

## Architecture

```
  Route React ──useStore──▶ Store<T> (localStorage, rendu immédiat)
                                │
                                ├─ bindCollection / bindDocument  (src/shared/sync.ts)
                                │        │ actif seulement si supabase != null
                                ▼        ▼
                         localStorage   Supabase (Postgres + Realtime)
```

- **Seam unique** : toute la donnée passe par `createStore`/`useStore`
  (`src/shared/store.ts`). La sync se greffe là, dans chaque module d'entité —
  aucune route ni `main.tsx` n'a été touché.
- **Stockage** : une ligne = un enregistrement, charge utile complète dans
  `data jsonb` (formes camelCase du front, aucune traduction). `branch_id` est
  extrait en colonne réelle pour l'indexation et la RLS.
- **Singletons** (`mnd_settings`, `mnd_brand`, `mnd_vitrine_config`,
  `mnd_couronne_compose`) → table `documents` (une ligne par clé).
- **Non synchronisé** : `mnd_current_branch` (préférence par utilisateur/onglet).

## Mise en route

### 1. Créer le projet et appliquer le schéma
Dans le dashboard Supabase → **SQL Editor**, exécuter dans l'ordre :
1. `supabase/migrations/0001_init.sql` (tables, triggers `updated_at`)
2. `supabase/migrations/0002_rls_dev.sql` (RLS — **politiques de dev permissives**)

> Ou via la CLI : `supabase db push` (après `supabase link`).

### 2. Activer Realtime
Database → **Replication** → activer la publication `supabase_realtime` sur toutes
les tables `public.*` créées (ou `alter publication supabase_realtime add table …`).

### 3. Renseigner les clés
Copier `.env.example` → `.env.local` :
```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGci...
```
Relancer `npm run dev`. Au premier lancement, chaque table vide est **amorcée**
avec les données de démonstration locales ; ensuite, la base fait foi.

Avec ces clés, le Trône exige une connexion (voir « Authentification »). Pour
travailler en local sans se connecter, ajouter `VITE_ALLOW_OPEN=true` à
`.env.local`, et à lui seul.

## ⚠ Sécurité — à faire avant la production

`0002_rls_dev.sql` autorise **tout accès (anon + authenticated)** pour rendre la
base fonctionnelle avant l'authentification. **Ne pas déployer tel quel.**

Jalon suivant (« auth ») :
1. Authentification Supabase — OTP téléphone/WhatsApp pour Ma Couronne, comptes
   personnel pour Le Trône (voir `StaffMember` + accès par rubrique dans Paramètres).
2. Table `staff_branches` + fonction `can_see_branch()` — gabarit commenté en bas
   de `0002_rls_dev.sql`.
3. Remplacer la politique `dev_all` par des politiques lecture/écriture par branche
   et par rôle.

## Authentification (personnel Le Trône)

Couche `src/shared/auth.ts` au-dessus de Supabase Auth. **Bloquante par défaut**
(17 novembre 2026, audit du 4 novembre) : avec un backend, le Trône exige une
connexion (`src/apps/trone/auth/AuthGate.tsx`). Sans backend, tout est local et
l'auth est inerte. À coupler au durcissement RLS — les deux vont ensemble.

- **Ouvrir sans connexion** : `VITE_ALLOW_OPEN=true` est le seul moyen. Il sert
  au travail local, dans `.env.local`. Les sites publiés l'épinglent à `'false'`
  (`scripts/build-sites.mjs`, pour tous les sites), et chaque build de banc qui a
  un backend pose sa propre valeur : une valeur égarée dans `.env.local` ou dans
  l'environnement ne change ni l'un ni l'autre.
- **Fondateur** : aucun compte ne devient souverain en s'inscrivant. Le fondateur
  crée son compte, puis s'inscrit souverain à la main dans le SQL Editor (voir
  « Mise en route auth »). La fonction `provision_first_staff`, qui le faisait au
  premier login, est supprimée par la migration 0235. Ensuite, l'écran
  « Se connecter » suffit ; les autres comptes sont rattachés par un souverain
  (« Accès & rôles », `authorize_staff`) ou entrent par la place que la direction
  leur a préparée (`rattacher_mon_compte`, 0109).
- **Deux tiroirs de session** : Ma Couronne garde sa session à part
  (`sb-mnd-couronne`) : `VITE_AUTH_SCOPE=couronne` au build publié, et à défaut
  la balise `<meta name="mnd-auth-scope" content="couronne">` de `couronne.html`,
  que lit `src/shared/supabase.ts`. La session du personnel au Trône et celle
  d'une cliente cohabitent donc sur localhost comme en ligne. `build-sites.mjs`
  épingle la portée pour chaque site publié (18 novembre 2026) : `couronne`
  pour Ma Couronne, vide pour tous les autres. Une valeur vide compte pour
  absente : le Trône publié garde le tiroir par défaut, quoi que dise
  l'environnement du poste ou un `.env.local`.
- **Modèle** : table `staff` (rôle souverain/gérant/maître + rubriques ERP) +
  `staff_branches`. Helpers RLS `is_staff()`, `has_rubric()`, `can_see_branch()`
  déjà en place pour le durcissement.

### La branche n'est PAS une frontière de sécurité (décision, 24 août 2026)

Les policies staff des tables métier sont gardées par `is_staff()` **global** :
un membre du personnel authentifié voit et écrit les données de **toutes** les
branches. `can_see_branch(branch_id)` existe mais n'est câblée sur **aucune**
policy active — c'est **volontaire**. `branch_id` organise l'INTERFACE (tout est
filtré par branche à l'affichage), il ne cloisonne pas les données au niveau
serveur.

Pourquoi : les branches de MND sont des lieux d'une **même maison, même
propriétaire** — pas des tenants indépendants. Câbler `can_see_branch` partout
serait invasif (il faudrait `staff_branches` parfaitement peuplée pour chacun,
sous peine d'enfermer un membre hors de sa branche) et casserait les gestes
inter-branches, pour un gain faible tant que c'est une seule maison. Le vrai
cloisonnement multi-tenant, c'est **LOKAA**, et il passera par un `org_id`
dédié (colonne + RLS), jamais par `can_see_branch`.

Corollaire de sécurité : **un seul compte staff compromis expose toutes les
branches.** C'est acceptable pour une maison unique ; ça ne le sera plus le jour
où deux gérants doivent être étanches l'un à l'autre — ce jour-là, ce sera
`org_id`, pas la branche.

### Mise en route auth
1. SQL Editor → exécuter `supabase/apply_auth.sql` (tables `staff` et
   `staff_branches`, helpers, RLS, déclencheur `staff_guard` ; supprime
   `provision_first_staff` si le projet la porte). Sur un projet qui a passé
   0109, il se refuse lui-même et ne touche à rien (voir son en-tête) : la
   migration 0235 suffit. Un projet monté en rejouant les migrations dans
   l'ordre passe 0235 à part, avant de créer le moindre compte (étape 0 de
   l'en-tête de `supabase/apply_rls_prod.sql`) ; le message d'arrêt de 0006,
   « le fondateur est provisionné automatiquement », est périmé depuis le
   17 novembre 2026.
2. Auth → **Email** : pour un dev fluide, désactiver « Confirm email » (sinon le
   fondateur saisit le code à 6 chiffres reçu par e-mail avant que la session
   s'ouvre — l'écran de connexion le demande).
3. **Créer le compte du fondateur, AVANT toute insertion** : au Trône, « Vous
   êtes de l'équipe ? Créer un compte » (ou Authentication → Users → Add user).
   Le Trône dit « Accès en attente » : c'est attendu, rien ne le rattache encore.
   Sans ce compte, l'étape 4 n'a personne à inscrire.
4. **L'inscrire souverain** : dans le SQL Editor (rôle postgres, celui par
   défaut), coller les lignes comprises entre « /* » et « */ » en tête de
   `supabase/apply_rls_prod.sql` (un bloc `do $$ … $$` et une lecture), l'e-mail
   remplacé. Le bloc s'arrête en nommant l'adresse si aucun compte ne la porte,
   refuse si `staff` n'est plus vide, et la lecture finit par afficher la ligne
   inscrite : aucune ligne affichée, rien n'est fait.
5. Recharger le Trône : le fondateur entre souverain. Les autres comptes se
   rattachent depuis le Trône (voir plus haut).

Pourquoi le SQL Editor passe et pas l'API. Le déclencheur `staff_guard` (0073,
repris en 0109) garde un cas « table vide », écrit pour l'ancienne fonction.
C'est par lui seul qu'entre l'inscription à la main : dans le SQL Editor,
`auth.uid()` est nul, aucun autre cas ne s'applique, d'où « une seule fois, pour
le premier membre ». Depuis l'API, il ne mène nulle part : la RLS de `staff`
refuse toute écriture directe d'un non-souverain (`staff_admin_write`, 0073), et
les fonctions qui écrivent `staff` se gardent elles-mêmes (`authorize_staff`
exige un souverain, `rattacher_mon_compte` n'écrit que `gerant` ou `maitre`). Le
déclencheur reste donc tel quel ; le détail est dans l'en-tête de la migration
0235.

Si `staff` n'est pas vide mais ne compte plus aucun souverain (son compte
supprimé, son rôle rétrogradé), le gabarit refuse, et ni le SQL Editor ni la
clé de service ne passent `staff_guard`, qui ne laisse écrire que dans une
table vide, un souverain connecté, ou une recrue à la place préparée pour elle.
Le recours est un SQL unique, écrit par la session pour ce cas et passé une
fois : remettre UN souverain choisi par la direction, dans une seule
transaction qui suspend puis rétablit le déclencheur, sans jamais le redéfinir
ni rouvrir une fonction qui se promeut elle-même.

### Ma Couronne — OTP téléphone (prêt, en attente de fournisseur)
`startPhoneOtp` / `verifyPhoneOtp` sont écrits et prêts. Ils n'enverront de code
qu'une fois un fournisseur configuré dans Supabase (Auth → Phone : Twilio,
MessageBird, ou WhatsApp). L'UI d'onboarding de Ma Couronne sera câblée à ce
moment-là.

> Sécurité : la clé `service_role` ne doit **jamais** entrer dans une variable
> `VITE_*` (elle serait embarquée dans le bundle navigateur). Seules `VITE_SUPABASE_URL`
> et `VITE_SUPABASE_ANON_KEY` sont publiques par conception.

## Prochaines briques backend (non incluses ici)

- **Paiements** : Edge Functions Supabase pour les webhooks KkiaPay (Mobile Money +
  carte) et PayPal → marquer `appointments`/`invoices`/consultation comme payés.
- **WhatsApp** : envoi des OTP, reçus et rappels (liens d'automatisation déjà
  configurables dans Paramètres).
- **Multi-tenant LOKAA** : ajouter `org_id` (colonne + RLS) pour le SaaS white-label.
- **Colonnes normalisées / vues** : le JSONB est requêtable ; des vues SQL pourront
  exposer des colonnes plates pour la BI si besoin.

## Les assistants reliés (31 octobre 2026, migration 0149)

Depuis le 15 décembre 2026, `assistants_pont` (0290, le pont des assistants : select `is_souverain()` ; écrite par la fonction seule, aucune politique d'écriture ni d'effacement côté client). Quatre tables réservées à la direction : `assistants` (select `is_souverain()` ; écrite par la fonction seule), `assistants_relais` (select, update, delete `is_souverain()` ; insert par la fonction), `assistants_decisions` (select et update du porteur seul : `assistants.porteur_user_id = auth.uid()` ; insert par la fonction), `assistants_prises` (aucune politique : service seule). La fonction `assistants-maison` (Verify JWT non) reconnaît un assistant à l'empreinte SHA-256 de son jeton d'appareil (en-tête `x-jeton-assistant`) et la direction à son JWT (`staff.role = 'souverain'`). Les notifications aux porteurs passent par `push-notify` mode `to-staff` (clé service ou JWT souverain) ; le chien de garde des assistants vit dans `staff-cron`.

## La consultation en affiches (18 novembre 2026, migrations 0216, 0219, 0222 à 0224, 0226, 0231)

Une seule règle : le bilan (lecture, prix, devis) se remet AU rendez-vous, et une place prise en ligne se tient deux heures avant de se confirmer. Ce que la base et les fonctions tiennent :

- **`visios` (0216)** : dix colonnes (`deplacements`, `deplacee_le`, `deplacee_de`, `annulee_le`, `annulee_par`, `rdv_id`, `branch_id`, `lien_etat`, `suite_vue_le`, `billet_hash`), l'index `visios_par_numero_et_debut`, le déclencheur `la_visio_dit_quand_elle_est_annulee` (l'heure d'une annulation à l'horloge de la base). La fonction **`visio-salle`** (générée : `node scripts/visio-salle-serveur.mjs`, `--verifie`) tient la limite (une visio par numéro tous les 90 jours, manquées comprises, `{ ok: false, raison: 'limite', motif, prochaineLe }` en 409), le billet (`billet`, `chemin` = `/couronne/#/visio/<id>.<billet>` : la page de la visio, jamais la salle ; le lien d'entrée ne part que par WhatsApp), `deplacer` (2 h avant, deux fois ; la Maison sans compter), `moments-privee` et `reserver-privee` (la consultation privée réglée se pose au Carnet par `pose_si_libre`, rendez-vous `rdv-privee-<id>`, 60 min, sans prestation ni argent ; la consultation reçoit `rdvId`, `rdv`, `momentFixe`, ou `momentVoulu` + `momentRefuse`), `suite` et `suite-vue` (les affiches d'après la visio, modèles `reservation_preparee` et `consultation_privee_proposee`). Verify JWT éteint.
- **`push-notify` · `tunnel-submit`** : l'identifiant d'une consultation est fait par le serveur (`cg-` + vingt signes) et rendu (`{ ok, id }`) ; un dépôt s'insère, il n'écrase rien ; d'un dépôt public sortent, à toute profondeur, l'estimation, les fourchettes, la lecture, les points, les paliers, tout prix et tout ce que le serveur seul écrit (règle `shared/depot-de-la-consultation-pur.ts`, bloc ⟨depot-de-la-consultation⟩). La lecture se fait au Trône (`shared/lecture-de-la-maison-pur.ts`).
- **`invoices` (0219)** : `piece_lisible_par_elle(data)` et `devis_perime(data)` (jumeaux de `lisibleParElle` et `estPerime`, `shared/devis-remis-pur.ts`) ; la règle RESTRICTIVE `devis_remis_seulement` (une cliente ne lit que ses pièces remises) ; le déclencheur `garde_de_la_piece_cliente_biud` (sur un devis remis et valable, ses trois gestes seulement ; rien d'autre ne s'écrit, la pièce d'avant revient). L'équipe, le serveur et les fonctions passent comme avant. Au Trône, la règle `peutEtreRemis` (visio tenue, privée faite, cliente déjà venue).
- **`appointments`, le rendez-vous en attente (0222)** : `pose_si_libre` reçoit la demande et rejoue sous un verrou par numéro les plafonds (`plafond_des_poses` : trois places non confirmées, cinq poses par 24 h ; `debit_permis` pour l'adresse), refuse avant 08:30 ; `rdv_en_attente` ; la tâche pg_cron `libere-les-places-en-attente` (toutes les cinq minutes, `libere_les_places_en_attente`) passe « annulé » une place restée sans son oui (`attenduJusquAu`), avec `placeLibereeLe`. La place naît « confirmé » + `suggereLe` + `attenduJusquAu` ; FERME = son oui (`confirmeeParLaClienteLe`) et `depositConfirmed` quand elle porte un acompte (`shared/rendez-vous-en-attente-pur.ts`, bloc recopié dans `demande-submit` et `confirmation-rdv`). La bascule : rien ne change tant que le secret `WA_TEMPLATE_ATTENTE` manque ou que `mnd_modeles_meta` ne dit pas le modèle approuvé.
- **Le TPE de poche (0246, 0247, 0248 ; fonction `tpe-de-poche`, Verify JWT éteint)** : `tpe_de_poche` (un membre de l'équipe par branche : autorisé, téléphone lié par l'empreinte de son jeton, `especes` ouvertes ou non) et `tpe_especes` (les espèces DÉCLARÉES sur un TPE, « à remettre », puis « reçue » quand la direction les a encaissées au Trône, ou « refusee » ; une seule en attente par séance). RLS : la direction lit (`est_direction`), aucune politique d'écriture, seule la fonction écrit. La fonction n'écrit aucun argent : KkiaPay (`regler-la-seance`) et MTN (`collecte-mtn`) l'inscrivent à leur confirmation, la direction encaisse les espèces par son écran habituel. Plafonds 300 000 F par paiement, 1 000 000 F par jour et par TPE (`shared/tpe-de-poche-pur.ts`, recopié par `scripts/tpe-copie-serveur.mjs`). `tpe_autres` (0248, lot 2b) : les « autres montants » (Gamme, acompte, motif) préparés sur un TPE, « en-cours », « payee » ou « abandonnee », une transaction KkiaPay une fois ; payé, c'est le SEUL argent que la fonction inscrive, et au registre `payments` seulement (`partnerId` `tpa-…`), après avoir redemandé la transaction à KkiaPay ; le comptoir le range sur une pièce par « C'est son paiement ». Le versement d'une séance ouverte sur un TPE et réglée dans les deux heures porte `encaissePar` « <prénom> · TPE de poche » (`regler-la-seance`, `collecte-mtn`). Banc `verifie-le-tpe-de-poche`.
- **La liste d'attente d'un jour plein (0252 ; fonction `demande-submit` `{ prevenir: 'place' }`, Verify JWT oui)** : `liste_d_attente (id, branch_id, data jsonb, updated_at)`. `data` : le jour attendu, le prénom, le téléphone (E.164), la fiche (Ma Couronne), les gestes voulus, la durée vue, `creeLe` (le rang), `statut` (attend, proposee, prise, pas-interessee, sans-reponse), `proposee` et `closeLe`. RLS : le personnel (`is_staff()`) lit et note ses gestes, rien pour anon ni pour une cliente ; la demande d'une cliente passe par la fonction (service role), relue par le bloc ⟨liste-d-attente⟩ (`shared/liste-d-attente-pur.ts`, recopié par `scripts/attente-copie-serveur.mjs`) : jour réel d'aujourd'hui à 124 jours, jour fermé refusé, trois jours vivants au plus par numéro. Aucun message ne part de la fonction. Banc `verifie-remplir-la-semaine`.
- **Le carnet des consultations (0302, 18 décembre 2026, Rubis lot 2c)** : `consultations_rubis (id, branch_id, data jsonb, updated_at)`, une ligne par tête et par jour (`cr-<fiche>-<AAAA-MM-JJ>`). `data` : la fiche (`clientId`), le jour, l'état de l'écran de Rubis (ses réponses, ses choix, ses prix ; sans les brouillons des autres têtes, la recherche, le nom et le numéro tapés), ce que la consultation a écrit (`ecrit` : identifiants et numéros du devis, du bilan, de la séance), `bilanNom`, `par`, `poste` (le poste qui l'a écrite en dernier), `commenceeLe`, `majLe`. RLS : le personnel seul (`is_staff()`), rien pour anon ni pour une cliente ; aucune fonction Edge n'y touche. Temps réel. Déclencheurs de 0262 posés. Règles dans `shared/consultations-rubis-pur.ts` ; banc `verifie-le-carnet-des-consultations`.
- **L'Étoile de l'Avent (0287, 9 décembre 2026 ; fonction `etoile-de-l-avent`, Verify JWT non)** : `etoiles_de_l_avent (id, branch_id, data jsonb, updated_at)`. `data` : la fiche, son appel et son prénom figés, son numéro WhatsApp, le cadeau choisi par la Maison, les créneaux proposés, le jeton du lien, la ligne d'envoi (`envoiId`), puis `reponse` (retrait ou adresse, créneau, position si donnée, `le`), `livreeLe`, `annuleeLe`. RLS : le personnel (`is_staff()`) crée, lit, note livrée ou annulée ; rien pour anon ni pour une cliente. La réponse passe par la fonction (service role) : `{ action: 'lire', jeton }` rend appel, prénom, cadeau, créneaux, réponse, jamais le numéro ; `{ action: 'repondre', jeton, retrait, adresse, creneau, position }` relit par le bloc ⟨etoile-de-l-avent⟩ (`shared/etoile-de-l-avent-pur.ts`, recopié par `scripts/etoile-copie-serveur.mjs`) : adresse de 3 à 240 signes ou retrait, un créneau PROPOSÉ, position lisible ; 30 appels par 10 min et par adresse (seau `etoile-avent`). Le message (`etoile_de_l_avent`, image en tête par lien, {{1}} l'appel, {{2}} le cadeau, bouton URL `/etoile/?e=` + jeton) est déposé par le Trône en salle d'attente, type `etoile-de-l-avent`, nature « nouvelle » (STOP, accord des nouvelles, plafond). Déclencheurs de 0262 posés. Banc `verifie-l-etoile-de-l-avent`.
- **`sauvegardes_hors_supabase` (0261)** : la note du dernier passage de la sauvegarde hors de Supabase : `(id text pk check in ('derniere','tentative'), branch_id null, data jsonb, updated_at)`. Écrite par `scripts/sauvegarde-hors-supabase.mjs` via l'API de gestion (rôle postgres) ; lue par la direction (`direction_lit`, `est_direction()`) ; aucune politique d'écriture. `data` : `quand, ok, octets, duree_s, tables, lignes, objets, archive, hors_de_la_machine, outil` (`derniere`) ; `quand, ok, etape` (`tentative`). Aucune donnée personnelle. **`sauvegarde_nuit_sql()`** garde désormais trois clichés (`jour < current_date - 2`), le reste inchangé depuis 0092 ; la place des clichés effacés ne revient que par un `CLUSTER` passé HORS de la transaction qui supprime (réglage du 1er décembre 2026). Banc `verifie-la-sauvegarde-hors-de-supabase`.
- **Les écritures qui ne changent rien (0262)** : sur chaque table de la forme de la Maison et `documents` (découvertes au passage, jamais repli_/menage_), `a_rien_a_ecrire` (premier BEFORE UPDATE) rend NULL pour un upsert REST identique qui ne relit pas sa réponse (Prefer resolution=merge-duplicates sans return=representation/headers-only/count, pg_trigger_depth() = 1 ; sans en-têtes, la ligne passe d'emblée) ; `z_l_heure_ne_bouge_pas` (dernier BEFORE UPDATE, seulement sous touch_updated_at) remet updated_at quand la ligne finale ne change pas. Toute autre écriture identique (PATCH sous condition, RPC, SQL, déclencheur) est écrite et rendue, heure inchangée. Une table née après 0262 pose ces deux déclencheurs elle-même. Le passage tient en une transaction avec `lock_timeout` 5 s et refuse de se poser si l'ordre est rompu. RÈGLE DE NOMMAGE : aucun déclencheur BEFORE UPDATE avant `a_rien_a_ecrire` ni après `z_l_heure_ne_bouge_pas`. `guet_des_ecritures` (RLS, lecture est_direction(), écriture par le guet seul) : `reglage` (seuilParHeure 500, silenceHeures 6), `releve` (n_tup_upd par table), `alerte-*` (90 jours) ; pg_cron `guet-des-ecritures` (7 * * * *) → `guette_les_ecritures()` (SECURITY DEFINER, révoquée aux rôles du navigateur) → push-notify `direction`. Banc `verifie-les-ecritures-inutiles`.
- **La place de la base (0263, 1er décembre 2026, audit A2)** : `place_de_la_base()` (security definer ; direction par `est_direction()` ou clé de service par `request.jwt.claims`, null sinon ; fermée à anon) rend `{octets (somme des bases du serveur), base, lourdes[3] {nom, octets}, lu_le}`, lue par Système › Paramètres et par `conseil-du-matin` (alerte à 400 Mo, `src/shared/place-de-la-base-pur.ts`). 0263 efface du journal les « modifie » sans champ de l'orage du 28 septembre au 1er octobre et de plus de 30 jours, et détruit 14 repli_ d'octobre ; la place est rendue par `reglage_la_place_du_journal_20261201.sql` (CLUSTER seul). RÈGLE : l'API de gestion passe un fichier en UNE transaction ; ne jamais mettre un CLUSTER dans la transaction qui efface (il recopie les lignes effacées) : un fichier à part, après. Banc `verifie-la-place-de-la-base`.
- **L'effacement réservé à la direction (0264, 1er décembre 2026, audit A4)** : règle RESTRICTIVE `effacement_par_la_direction` (for delete, to anon, authenticated) sur clients, families, appointments, invoices, payments, tips, credit_movements, cartes_cadeaux, subscribers, entrees_hors_activite, expenses, emprunts, avances_remboursements, cashboxes, coffre_movements, transferts_caisse : `est_direction()`, plus `est_ma_tete(data->>'clientId')` sur appointments et invoices (la cliente), `is_staff() and not piece_a_de_l_argent(data)` sur invoices, `is_staff() and validation.etat = 'attente'` sur expenses, et `pose_par_moi_a_l_instant(table, id)` (security definer : trace « pose » de ce compte depuis moins de 30 min) sur clients, et sur appointments sans argent (`rdv_a_de_l_argent`). Les règles permissives d'avant ne bougent pas. Un refus n'est pas une erreur mais zéro ligne : le Trône relit, remet la ligne et le dit. Essai : `supabase/essai_0264_a_blanc.sql` (tout annulé). Banc `verifie-l-effacement-de-la-direction`.
- **Une seule porte pour l'argent d'une pièce (0266, 1er décembre 2026, audit A6)** : `verse_sur_la_piece(p_piece_id text, p_versement jsonb)` et `range_au_registre(p_id text, p_cle text, p_xof numeric, p_raison text, p_detail jsonb)`, SECURITY DEFINER, `lock_timeout` 5 s, `search_path = public, pg_temp`, révoquées à public, anon et authenticated, données à service_role ; dedans, `porte_du_serveur()` refuse un jeton qui n'est pas le service (sans jeton — éditeur SQL, tâche de la base — elles passent). Les aides (`porte_nombre`, `porte_arrondi`, `reste_de_la_piece`, `partage_a_la_piece`, `porte_du_serveur`) sont retirées aux mêmes rôles. La première verrouille la pièce (`for update`), refuse D'ABORD un versement déjà posé (clé = identifiant du versement, sur la pièce puis dans `appointments.data.payments` de son `apptId`) — et, dans ce cas seulement, quand l'appel porte `rendsLeMerci` ou `merciSeulement`, que la clé commence par `kkia-<registre>` et que la pièce est une facture non annulée, passe la différence entre `pourboireChoisiXof` et le merci de la trace (`reglementsEnLigne[].pourboireXof`) de l'entrée `trop_percu` de cette clé (même `pieceId`) au `tipXof`, une fois ; `merciSeulement` ne pose ni ne range jamais rien d'autre (`pas_encore_pose`). Puis elle juge la pièce (absente ou annulée : rien n'est posé, l'argent est rangé `piece_introuvable`/`piece_annulee`), relit le reste (`reste_de_la_piece`, recopie en double précision de `resteDeLaPiece`/`invoiceTotal`, `porte_arrondi` = `Math.round`), partage (`partage_a_la_piece`, recopie de `partageALaPiece`, shared/une-seule-porte-pur) : le reste d'abord (un franc absorbé), le merci choisi dans ce que l'argent couvre, le surplus rangé sur la ligne de la transaction (`payments.data.aRapprocherDe.<clé>`, `aRapprocherXof`, `aRapprocher`) DANS LA MÊME TRANSACTION ; un argent court se pose en partie ; un surplus sans ligne au registre est refusé avant toute écriture (`registre_requis`, `registre_introuvable`). Écrit la forme de `pieceReglee`. Aucune table, aucun déclencheur, aucune donnée. Appelée par `regler-la-seance` (2026-12-01-b ; actions `lire`, `rattraper`, `veiller` — la veille du QR du Trône, seau `regler-veille` 150/10 min, ne pose qu'une transaction réussie depuis plus de 90 s, sans merci —, `regler` avec `rendsLeMerci`) ; `collecte-mtn` et `mnd-pay` gardent leur écriture conditionnelle (lot 2). `kkiapay-webhook` (2026-12-01-a) inscrit un paiement plus court que son dû avec `partnerId` vide, `cibleVisee`, `attenduXof`, `aRapprocher: 'sous_paye'` (forme de `range_au_registre`, sans l'appeler) ; `kkiapay-tpe` (2026-12-01-b) cherche la référence sous toutes ses formes et refuse une telle ligne. Essai : `supabase/essai_0266_a_blanc.sql` (sept étapes, tout annulé). Audit : `supabase/audit_une_seule_porte.sql` (lecture seule). Banc `verifie-une-seule-porte` (PGlite).
- **0269 — la Gamme sort du stock (1er décembre 2026, audit A11).** Déclencheur `la_gamme_sort_du_stock` APRÈS insert ou update sur `invoices` (aucun déclencheur AVANT : l'ordre de 0262 tient) : une facture qui devient « payée », hors `boutique` et hors devis, qui porte des lignes `produitId`, appelle `sors_la_gamme_de_la_piece(pièce, branche, data)` (security definer, `lock_timeout` 2 s, retirée à public, anon, authenticated). Pour chaque produit : lignes réunies (arrondi Math.round) moins les `sortie_vente` déjà écrites sous le numéro de la pièce (fiches liées au produit) ou sous `mvt-v-<pièce>-<produit>[-n]` ; le manque sort sur la fiche active de la maison d'abord, sous l'identifiant libre `mvt-v-<pièce>-<produit>`, `…-2`… ; sans fiche (ni éteinte, ni attention) : `stk-g-<produit>` et `mvt-ini-<produit>` comme `assureLaFiche` ; le miroir `catalog_products.data.stock` est recalculé (toutes fiches liées). Une erreur dedans ne fait pas tomber l'écriture de la pièce (`raise warning`). Les lignes écrites sont celles du Trône, champ pour champ : la synchronisation les saute (0262). `gamme_nombre(jsonb)` lit une quantité. Essai : `supabase/essai_0269_a_blanc.sql`. Banc `verifie-la-gamme-sort-du-stock`.
- **La relève du registre (0280, 3 décembre 2026, Portes du paiement L01)** : le réveil pg_cron `les-paiements-se-posent-seuls` (toutes les 5 min) appelle `regler-la-seance` `{"action":"poser-le-registre","source":"cron"}` par `appelle_fonction_edge` ; chaque appel garde son numéro de requête deux jours dans `releves_du_registre` (RLS sans règle, fermée à public, anon, authenticated) ; `guet_de_la_releve(heures)` (security definer, fermé à l'équipe) relit `net._http_response` : statut, version, comptes, la panne en clair. L'action (clé de service seule, bloc ⟨cle-du-cron⟩) pose par la porte (0266) les paiements KkiaPay `reg-<rdv>` et `reg-foyer-<jeton>` (foyer entier seulement) réussis depuis plus de 120 s et moins d'un jour, sans le merci choisi, 20 au plus, et marque `payments.data.poseLe`/`posePar`. ORDRE : la fonction 2026-12-02-a AVANT 0280. Repli : `cron.unschedule('les-paiements-se-posent-seuls')`. Banc `verifie-la-releve-du-registre` (PGlite).
- **Les références MTN (0281, 3 décembre 2026, Portes du paiement L12, D1)** : table `references_mtn (ref_normalisee PK, versement_id unique, piece_id, branch_id, lue, cree_le, cree_par, declare_par)`, RLS lecture `is_staff()`, écrite par les fonctions seules. `reserve_la_reference_mtn(p_ref, p_versement_id, p_piece_id, p_lue, p_branch_id, p_par)` et `libere_la_reference_mtn(p_versement_id, p_par)` (security definer, `lock_timeout` 5 s ; à authenticated et service_role) : l'équipe connectée (`is_staff`), ou la clé de service (`porte_du_serveur()` sans `auth.uid()`) qui doit dire qui a déclaré (`p_par`, sinon `sans_qui`) et ne touche qu'aux réservations du même déclarant. Refus : `illisible`, `collecte` (transaction d'un Payer par MTN), `prise` (un autre versement, réservé ou écrit : `trace.momo.ref`, note « Capture lue · réf. » ; `enCours` si jamais écrit), `pas_a_vous`, `versement_ecrit`. `references_mtn_en_suspens(minutes)` pour la liste du soir. Les deux comptes MTN de la Maison (MoMoPay Maison et MoMo Privé) portent la référence. Essai : `supabase/essai_0281_a_blanc.sql`. Banc `verifie-elle-l-a-deja-envoye` (PGlite).
- **Retirer un versement en ligne (0282, 3 décembre 2026, Portes du paiement L15)** : `retire_le_versement(p_piece, p_cle, p_raison)` (security definer ; `est_direction()` seule, motif obligatoire) retire un versement payé en ligne d'une facture, garde la trace du retrait sur la pièce et pose `mnd.retrait_de_versement` pour la transaction (la garde en base à venir, L16, la laissera passer). Le Trône (« Supprimer un encaissement ») s'en sert pour une clé du serveur ; la fusion des versements par identifiant (`fusion-des-champs.ts`) ne fait plus disparaître un versement du serveur sous une écriture du comptoir. Essai : `supabase/essai_0282_a_blanc.sql`. Banc `verifie-les-versements-se-reunissent` (PGlite).
- **`collecte-mtn` 2026-12-02-a (Portes du paiement L07)** : la pose passe par `verse_sur_la_piece` (clé `mtn-<référence>`, le montant de la pièce sans les frais ajoutés) ; « à rapprocher » dans `collectes_mtn.a_rapprocher`, sans les frais (L13). Dépend de 0266.
- **L'album de la tête (0275, 3 décembre 2026, audit B13)** : compartiment PRIVÉ `album` (4 Mo ; JPEG, PNG, WebP), noms `seances/<24 à 64 signes>.jpg`. Règles : `album_equipe_voit`, `album_equipe_depose` (le nom doit avoir cette forme), `album_equipe_retire` (`is_staff()`) ; `album_elle_voit` (`album_est_a_moi` : ses paires, foyer compris) ; `album_le_site_voit` (anon et authenticated, `album_peut_paraitre` : une paire choisie dont la fiche porte, à cet instant, un droit « vitrine » valable) ; aucune règle de mise à jour. Table `album_de_la_tete (id, branch_id, data jsonb, updated_at)` : `alb-<rendez-vous>`, `data` = `clientId`, `rdvId`, `jour`, `avant`/`apres` {`chemin`, `prisLe`, `par`, `octets`, `largeur`, `hauteur`}, `site` {`le`, `par`, `geste`, `detail`, `avant`, `apres`} ; RLS `album_equipe` (is_staff, ALL) et `album_elle_lit` (est_ma_tete) ; déclencheurs `album_de_la_tete_touch`, ceux de 0262 et `album_le_site_est_a_la_direction` (hors direction, `data.site` reprend sa valeur) ; temps réel. Juges jumeaux de `shared/album-de-la-tete-pur.ts` : `album_droit(fiche, usage, jour)` et `album_sur_le_site(paire, fiche, jour)` (avec `album_lis_le_jour`, `album_est_un_chemin`, `album_fin_du_droit`, `album_est_mineure`, `album_jour_du_salon`), fermés au navigateur ; `album_du_site()` (anon : au plus six paires, deux chemins, le geste, la durée). La garde (douze mois sans droit) se fait au Trône par l'API du compartiment : `storage.protect_objects_delete` refuse l'effacement par SQL. Banc `verifie-l-album-de-la-tete` (PGlite).
- **Les dix du lundi (document `mnd_les_dix_du_lundi`, aucune migration, 26 nov. 2026)** : les listes figées par branche et semaine ISO et les gestes des lignes, des identifiants seulement ; lu et écrit par l'équipe sous les règles `docs_staff_*` de 0130, jamais lu par le site ni Ma Couronne. Banc `verifie-les-dix-du-lundi`.
- **`regler-la-seance` 2026-11-26-b (l'accord des nouvelles)** : action `nouvelles` `{ jeton, oui }` (porte du jeton, ni invitée ni foyer), écrit `clients.data.nouvelles = { oui, le, par: 'reglement' }` sous condition `updated_at`, jamais par-dessus une réponse ; `lire` renvoie `accordADemander`. Banc `verifie-l-accord-d-un-bouton`.
- **`appointments`, le contrôle Sówà à J+7 (0245, 25 novembre 2026)** : la tâche pg_cron `pose-les-controles-sowa` (toutes les dix minutes, `pose_les_controles_sowa()`, SECURITY DEFINER, révoquée pour les rôles du navigateur) pose pour chaque Rituel Sówà™ ferme (`1740l5ysxj`, confirmé ou honoré, pas une place en attente de son oui) un `sv-sowa-controle` offert (0 F, 45 min) sept jours plus tard, à la même heure, chez Team : id `ctl-<rituel>`, `controleDe`, `controlePourLe`, `poseePar`. Jamais deux (un contrôle du rituel, même annulé ; un contrôle vivant de la cliente dans les trois semaines), jamais pour un essai ni dans le passé. Le contrôle suit son rituel (déplacé, annulé) tant qu'il est encore « confirmé » au septième jour du rituel tel qu'il était ; retouché à la main, il ne bouge plus. Écriture du serveur : `une_place_en_ligne` ne la juge pas, `pas_avant_l_ouverture` oui ; la confirmation et la veille partent comme pour tout rendez-vous. **0307 (28 décembre 2026)** : un contrôle EFFACÉ au Trône (trace « efface » de `ctl-<rituel>` dans `traces`) n'est jamais reposé, la suppression vaut l'annulation ; le banc `verifie-le-controle-sowa` lit 0307.
- **`deplace_si_libre` (0223)** : déplacer depuis le site, deux fois au plus, sous le verrou des poses ; le serveur refuse aussi une heure hors de la grille.
- **`garde_reservation_cliente` (0224)** : Ma Couronne pose par `demande-submit` `{ couronne: 'reserver' }` ; une écriture directe d'une cliente naît « en attente », au prix du serveur.
- **`a_eu_une_seance`, `signalement_de_cliente_valide` (0226)** : « Un souci avec vos locks ? » seulement après une séance faite (le personnel dépose toujours).
- **`documents` · `mnd_envies` (0231)** : lu par le site (anon), écrit par la direction seule (`est_direction()`, trois règles restrictives).
- **`documents` · `mnd_fiches_de_procedure` (0244)** : les fiches de procédure des soins (brouillon et version validée). Lu par l'équipe (`docs_staff_all`), jamais par le site ; écrit par la direction seule (`est_direction()`, trois règles restrictives).
- **La porte du site** (`demande-submit`) juge sur `famillesDeLaPorteDuSite` : le défaisage (`cat-defaisage`, `plt-45`) s'y réserve, pas sur WhatsApp. Les ateliers qui se réservent en ligne (⟨place-du-serveur⟩) : l'Entretien, la Coloration, La Transformation (la décoloration).
- **« Rendez-vous pris »** (`shared/rendez-vous-pris-pur.ts`, recopié dans `whatsapp-automate` et `diagnostic-locks`) : confirmé, aujourd'hui ou plus tard, pas une suggestion sans son oui, et une place prise en ligne seulement une fois ferme. **`diagnostic-locks`** : 403 « rendez-vous » sans rendez-vous pris ni séance faite, 429 « plafond » au-delà du plafond par cliente (`mnd_auto_config.diagnosticPhotoPlafond`).
- **Réglages en base, hors migrations** : `supabase/reglage_la_decoloration_se_reserve_20261117.sql` (`mnd_besoins`, `mnd_vitrine_config`), `supabase/reglage_le_gbata_suit_le_nombre_de_locks_20261118.sql` (`catalog_services` `sv-plt-45-std` : `scalesWithModel`, `consultationAvant`), `supabase/reglage_plus_d_avis_sur_photo_20261117.sql`. Rejouables.
