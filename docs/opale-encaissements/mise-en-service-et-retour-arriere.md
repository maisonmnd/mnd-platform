# Opale · encaissements — mise en service progressive et retour arrière

Rien de ce qui suit n'a été fait par la session : la mission demandait de ne rien déployer sans l'accord final de la direction. Chaque pas est indépendant et réversible. L'outil est `scripts/mise-en-ligne.mjs` (voir `docs/MISE-EN-LIGNE.md`).

## 0. Avant tout

- La branche `opale-encaissements` est poussée, non fusionnée. La fusionner dans `main` (ou publier depuis une copie détachée de son sommet).
- Bancs à relancer sur la copie qui part : `npm run typecheck`, `verifie-le-bureau-d-opale`, `verifie-le-prix-explique`, `verifie-les-ecritures-une-fois`, `verifie-la-cloture-du-jour`, `verifie-le-caissier`, `verifie-l-equilibre-du-dirigeant`, `verifie-revue-serveur-wa`, `verifie-l-accuse-a-meta`, `verifie-opale`, `verifie-la-caisse-simplifiee`, `verifie-l-ordre-de-la-sortie`, `verifie-le-paiement`, `bureau-d-opale-copie-serveur --verifie`.

## 1. Le Trône seul (le panneau, la caisse compacte, le prix expliqué)

Pas : `publie.mjs trone` depuis le sommet. Effet : le panneau du bureau paraît dans Aujourd'hui, La journée et la Caisse ; la Caisse est compacte ; « Dire le prix » et la mémoire des prix sont là ; rien ne change au serveur. Les documents `mnd_bureau_demandes`, `mnd_bureau_faits` et `mnd_memoire_des_prix` se créent d'eux-mêmes au premier geste (RLS de 0130).

Retour arrière : republier le Trône depuis une copie détachée au sommet d'avant (`verifie-le-servi` pour s'en assurer). Les trois documents peuvent rester : rien ne les lit sans le panneau. Un prix dit « cette cliente » ou « le catalogue » a aussi écrit la fiche ou le Catalogue : ces écritures restent après le retour arrière, comme si la main les avait faites (elles se relisent dans la mémoire, qui dit qui et quand).

## 2. Les fonctions, en mode « essai »

Pas : `mise-en-ligne.mjs fonction cloture-du-jour` (version « 2026-12-25-a »), `mise-en-ligne.mjs fonction whatsapp-webhook` (« 2026-12-25-a »), `mise-en-ligne.mjs fonction whatsapp-automate` (« 2026-12-25-a », les prix tenus). Contrôle : le GET de `cloture-du-jour` dit `bureau: '2026-12-25-b'` et `modeleDeLaQuestion: false` tant que le secret manque.

Effet : la clôture du soir est inchangée ; le moment « bureau » n'est appelé par personne tant que 0305 n'est pas passée ; le webhook reconnaît les boutons `BUREAU_VENUE:` (aucun ne circule encore).

Retour arrière : `mise-en-ligne.mjs fonction <nom> --commit <sha d'avant>` pour chacune.

## 3. Le cron (0305)

Pas : `mise-en-ligne.mjs sql supabase/migrations/0305_le_bureau_d_opale.sql`. Vérifier d'abord que 0305 est bien le numéro libre sur toutes les branches (`git ls-remote`, le journal des migrations). La migration ne pose que le cron ; aucune table.

Effet : chaque heure de 7 h à 20 h, en mode « essai », un compte rendu par maison dans `clotures_de_grenat` (`<maison>|<jour>|bureau-<HH>`), lisible par `mise-en-ligne.mjs requete "select id, data->>'resume' from clotures_de_grenat where id like '%bureau%' order by id desc limit 20" --montre`. Rien d'écrit ailleurs.

Retour arrière : `select cron.unschedule('le-bureau-d-opale');` (ou « Éteinte » dans le panneau, qui fait répondre « éteint » sans rien lire).

## 4. Le mode « actif »

FAIT le 25 décembre 2026, 17 h 40 UTC, par `supabase/reglage_bureau_actif_20261225.sql` (repli_ d'abord), sans la question (secret retiré, voir §5). Pas : la direction passe « Active » dans le panneau du bureau (Aujourd'hui, à droite). Rien d'autre.

Effet : la routine fait seule les gestes sûrs (honoré, relier, le reçu, l'état dit par l'équipe). Elle n'émet aucune facture, n'envoie aucune facture non réglée, ne touche à aucun prix.

Retour arrière : « Essai » ou « Éteinte » dans le panneau. Les gestes déjà faits sont au journal (`mnd_bureau_faits`) et se défont au Trône comme n'importe quel geste de Grenat.

## 5. La question à l'équipe (modèle Meta)

FAIT le 25 décembre 2026 : modèle déposé et approuvé chez Meta (ID 1164695959636944), secret posé, coché au Trône (`supabase/reglage_rdv_a_eu_lieu_approuve_20261225.sql`). PUIS RETIRÉ le même jour (`node scripts/mise-en-ligne.mjs secret WA_TEMPLATE_RDV_A_EU_LIEU --retire`), sur sa décision « Actif, sans la question » : 56 questions seraient parties d'un coup. Le garde-fou est EN LIGNE depuis le 26 décembre 2026 (57efb7325, cloture-du-jour v61) : sept derniers jours seulement, cinq par personne et par passage, les plus anciens à l'arbitrage de la direction. REMIS le 26 décembre 2026 à 08:29Z sur son « oui, remets le secret » : la question à l'équipe est ouverte. Le pas était : déposer le modèle `rdv_a_eu_lieu` chez Meta (texte et boutons dans `configuration-et-routines.md`, §5) ; une fois approuvé, `printf '%s' "rdv_a_eu_lieu" | node scripts/mise-en-ligne.mjs secret WA_TEMPLATE_RDV_A_EU_LIEU` ; cocher le modèle au Trône. Essai réel : un rendez-vous d'essai passé sans état, le maître reçoit la question sur son WhatsApp, touche « Venue », le Carnet dit « honoré » et le fil dit « c'est noté ».

Effet : en mode actif, chaque rendez-vous passé sans état reçoit une question, une fois ; la réponse écrit l'état.

Retour arrière : retirer le secret (la fonction répond « le modèle n'est pas posé », rien ne part) ; les questions déjà déposées en salle et non parties se retirent de `envois` (`type = 'bureau-d-opale'`, `statut = 'en-attente'`).

## 6. L'émission seule (O03)

Pas : cocher « Opale émet seule les prix sûrs » dans le panneau. Au Trône seulement.

Retour arrière : décocher. Une facture déjà émise se traite comme toute facture.

## 7. Ce qui n'est pas prêt à partir

- La migration 0305 n'a été jouée nulle part (PGlite absent sur ce poste) ; la relire avant de la passer.
- Le brouillon `brouillon-avoir-for-update.sql` n'est pas une migration : à numéroter et à jouer après relecture de `pg_policy` et de 0015.
- `clients_protege_tarif` : absent de la base, à réarmer (audit 04, §6) avant de laisser l'équipe toucher les tarifs par une porte quelconque.
