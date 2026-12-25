// whatsapp-automate - la Maison repond et reserve sur WhatsApp.
//
// LA PREMIERE LIGNE EST VOLONTAIREMENT PAUVRE, comme celles de
// whatsapp-webhook et de whatsapp-envoi (14 septembre 2026) : un fichier
// qu on colle a la main dans un navigateur doit commencer par quelque chose
// qui survit a un collage de travers. Le decor vient apres.

/* ═══════════════════════════════════════════════════════════════════
   WHATSAPP-AUTOMATE · la Maison répond et réserve · 9 octobre 2026

   Maquette « Réserver sur WhatsApp », validée le 9 octobre 2026 (façon B :
   une conversation à boutons et à listes, qui propose de vraies places
   libres et pose le rendez-vous au toucher « Je confirme »).

   LES DÉCISIONS DE LA DIRECTION, 9 octobre 2026 :
     · l'automate pose un rendez-vous CONFIRMÉ, comme le site ;
     · il prend la parole quand la cliente parle de rendez-vous, et au
       premier message d'un numéro inconnu ; « merci pour hier » ne
       déclenche rien ;
     · la nuit, il répond et réserve à toute heure : elle a écrit, elle attend ;
     · des boutons, des listes et quelques mots reconnus (les jours, demain,
       matin, après-midi, annuler) ; au deuxième écart, la main passe à
       l'équipe ; PAS de modèle de langue ;
     · un interrupteur à trois positions, `mnd_auto_config.automateWa`
       (éteint, essai, ouvert), LIVRÉ EN ESSAI AVEC UNE LISTE VIDE : personne
       n'est servi tant que la direction n'a pas saisi ses numéros.

   QUI L'APPELLE : `whatsapp-webhook` seul, une fois les messages rangés,
   pour les messages NEUFS d'un numéro (jamais une seconde livraison de
   Meta), en tâche de fond. LA PORTE : `Authorization: Bearer <CLE_SERVICE>`,
   comparée à temps constant ; le même secret que le cron vers
   confirmation-rdv, aucun secret neuf. Il rend `{ pris, alerte? }` :
     · `pris: false` : ce tour n'est pas à lui, rien ne s'écrit, et le
       webhook prévient l'équipe comme d'habitude ;
     · `pris: true` : il tient le fil, et ne fait sonner que l'`alerte` (un
       rendez-vous posé, la main passée), le prénom seul, jamais le texte.

   UN TOUR, DANS L'ORDRE :
     ① le réglage : un numéro que l'interrupteur ne sert pas rend `pris: false` ;
     ② l'état du fil (`fil-<numéro>`) et la main de l'équipe (`main-<numéro>`) ;
     ③ les messages reçus et pas encore traités, d'une même rafale (deux
       messages envoyés coup sur coup font UN tour), de moins de 15 minutes ;
     ④ les fiches du numéro (`fiches_du_numero`, 0125 : sans plafond de
       mille, la maman et son enfant distinctes) ;
     ⑤ qui parle (`jugeLaParole`, shared/automate-wa), AVANT de lire l'agenda ;
     ⑥ « en train d'écrire » (le message se dit lu), puis 2,5 s d'attente :
       si un message plus récent est arrivé, c'est son tour qui répond ;
     ⑦ l'agenda du serveur : les places libres de J+1 à l'horizon, sur
       l'instantané du tour (fauteuils, plafonds, murs, maîtres) ;
     ⑧ le tour (`etapeSuivante`) ; au « Je confirme », la place rejouée sur
       un instantané frais, puis `pose_si_libre` sous verrou, puis la suite ;
     ⑨ l'état, par `avance_le_fil` : il n'écrit que si la version n'a pas
       bougé et qu'aucune main de l'équipe ne tient le fil. Sinon le tour se
       tait (la pause), ou se rejoue une fois (un autre tour est passé) ;
     ⑩ le message, envoyé à Graph, et sa trace dans le fil (`parQui: 'Le
       Trône'`, `auto: 'automate'`, l'étape, les choix) ; la ligne de
       confirmation passe à « envoyé », ou à « échec » (le modèle de
       confirmation-rdv prend alors le relais) ; un message refusé par Meta
       passe la main à l'équipe, sans un mot de plus.

   CE QU'IL ÉCRIT, ET RIEN D'AUTRE : l'état du fil (par `avance_le_fil`,
   jamais en direct), ses messages dans `messages_wa`, `luParLaMaisonLe`
   sur le message qu'il lit, et au « Je confirme » seulement, par
   `pose_si_libre` : le rendez-vous `rdv-wa-<clé du toucher>`, la demande
   d'une inconnue, la ligne d'envoi `conf-<rdv>-whatsapp`, puis le statut de
   cette ligne. Les identifiants viennent du message « Je confirme » : une
   seconde livraison ne crée rien. JAMAIS une annulation, jamais un
   rendez-vous retouché, jamais une fiche créée (le Trône la crée au
   rattachement de la demande).

   LES COPIES. Une fonction Edge ne lit rien du dépôt : chaque bloc entre
   repères ⟨…⟩ est recopié TEL QUEL de src/shared, et un harnais le
   confronte caractère pour caractère à son original. `appelDe` est la
   copie compacte que portent toutes les fonctions (verifie-civilite).

   AUCUN SECRET ICI. Tout vient de l'environnement :
     · CLE_SERVICE, SUPABASE_URL : la porte, et la base ;
     · WA_TOKEN, WA_PHONE_ID : l'API Meta, les mêmes que whatsapp-envoi.

   DÉPLOIEMENT, après la migration 0125 : Supabase → Edge Functions → New
   function « whatsapp-automate » → coller CE FICHIER ENTIER → Deploy →
   DÉCOCHER « Verify JWT » (la porte est CLE_SERVICE, jugée ici ; une clé
   sb_secret n'est pas un jeton, la passerelle refuserait le webhook).
   Puis recoller whatsapp-envoi, puis whatsapp-webhook.
   ═══════════════════════════════════════════════════════════════════ */

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
/* LE SDK ÉPINGLÉ (1er décembre 2026, audit A8) : 1.14.0, la version que
   `npm:@anthropic-ai/sdk` résolvait au dernier déploiement (v93, 29 novembre
   2026 ; 1.14.0 est paru le 24, 1.15.0 le 30 seulement). Plus de version qui
   change seule à un déploiement : on la relève exprès, après essai. */
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0';

/* ⟨en-clair⟩ */
/* LA PRESTATION EN CLAIR (25 novembre 2026, shared/en-clair-pur) : quelques
   mots simples à côté du nom, « Rituel Sówà™ (traitement anti-poux) ». */
const sansAccentsEnClair = (t: string): string =>
  String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Les mots en clair d'une prestation, propres : un espace entre chaque mot,
    rien autour. Vide quand la prestation n'en porte pas. */
const enClairDe = (s: { enClair?: unknown } | null | undefined): string =>
  typeof s?.enClair === 'string' ? s.enClair.replace(/\s+/g, ' ').trim() : '';

/** Le nom, puis ses mots en clair entre parenthèses. Le nom seul quand il n'y
    en a pas, ou quand le nom les dit déjà (« … · lavage et retouche »). */
const nomEtEnClair = (nom: string, enClair?: string | null): string => {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const e = String(enClair ?? '').replace(/\s+/g, ' ').trim();
  if (!e || !n) return n;
  return sansAccentsEnClair(n).includes(sansAccentsEnClair(e)) ? n : `${n} (${e})`;
};

/** Les mots en clair de la prestation qui porte CE nom au catalogue : une
    ligne de facture ne garde que le nom écrit le jour de la pièce. Vide quand
    aucune prestation de ce nom n'en porte. */
const enClairDuLibelle = (libelle: string, services: readonly { name?: unknown; enClair?: unknown }[]): string => {
  const l = String(libelle ?? '').replace(/\s+/g, ' ').trim();
  if (!l) return '';
  const s = services.find((x) => typeof x?.name === 'string' && x.name.replace(/\s+/g, ' ').trim() === l && enClairDe(x) !== '');
  return s ? enClairDe(s) : '';
};
/* ⟨/en-clair⟩ */

/** LA VERSION DE CE FICHIER, dite par le contrôle de santé. Sans elle on ne
    sait pas quel code tourne vraiment. À incrémenter à chaque déploiement. */
const VERSION = '2026-12-25-a · les prix tenus de la bascule lus par Opale (fiches du numero : tenus:data->prixTenus, sous les prix fermes, au jour de Cotonou, jusqu au jusquau) ; 2026-12-23-a · depuis quand ? : un lavage ou une reprise dans les gestes, Opale demande le dernier lavage, les residus et la derniere reprise avant de proposer une place (depuis_quand sur proposer_les_places, accommoder, proposer_le_rendez_vous, prix ; tempsDOpale, bloc depuis-quand recopie de shared/depuis-quand-pur) ; le detox WEWE propose en mots, sans s imposer (detox : oui l ajoute aux gestes) ; plus de 8 semaines de repousse, la ligne Repousse de plus de 8 semaines (sv-reprise-apres-8-semaines) rejoint le rendez-vous a la pose (gestesAvecLeSupplement), jamais dans les gestes juges ; ses reponses dans la note du rendez-vous ; le prix majore et la ligne entrent dans les montants permis ; jamais le mot supplement ; 2026-12-18-a · les heures de la venue (Places limitees, mercredi et samedi de 16 h a 18 h, 0304) : la base refuse une remise des places qui ne vaut pas au nouveau moment, le meme jour aussi ; Opale le lit (remise-perdue) : la cliente garde sa place, rien n est pose, la main passe ; un retard ne libere jamais la place, la reprise refusee la lui rend ; l equipe deplace sans la remise (sansLaMarqueDeLaPlaceWa), un prix deja fige se deplace au Trone ; ce refus n est plus lu creneau pris ; 2026-12-16-c · la voie rapide de « J ai termine » : une declaration n attend plus la rafale, et terminer-et-regler est appele des les fiches lues, pendant que l agenda et le contexte se lisent (25 s mesurees le 16 decembre) ; 2026-12-16-b · elle ecrit la premiere : ne_rien_repondre est refuse quand la Maison ne lui a rien ecrit depuis douze heures (elleEcritLaPremiere), a toute heure ; « Terminer » et « Finir » a l infinitif valent « J ai termine » (le lien de reglement part sans Claude) ; 2026-12-16-a · elle a prevenu qu elle ne viendra pas : mettre_a_reprogrammer des qu elle le dit (un voyage, « a mon retour », « je confirme avant d arriver » n est pas un oui), avec autour (le jour approche de son retour, « vers le 21 ») pour les trois places ; le code lit l annonce (annonceUneAbsence) et rappelle Opale une fois si aucun outil ne l a prise en compte (rdvDeLAbsenceOubliee), sinon la main passe, motif annulation ; 2026-12-08-a · Maison MND at your home : un rendez-vous chez elle (drapeau domicile ou prestation de deplacement, bloc at-your-home) porte son lieu dans l agenda d Opale (rdvs.lieu), sa consigne dit « la Maison vient chez vous » et ne donne ni l adresse de la Maison ni le plan pour ce rendez-vous ; quand tous ses rendez-vous a venir sont chez elle, le mot d Opale qui donnerait l adresse n emporte plus le plan (donneLeChemin), sauf si elle demande le chemin ; 2026-12-03-h · la derniere minute (un numero d essai de l equipe : un 18 h confirme perdu en demandant 18 h 30, 17 h 45, 17 h 55) : changer d heure ne libere plus la place (accommoder et le toucher d une place jugent d abord sur l agenda ou sa place est rendue libre pour elle, liberent puis reprennent sous verrou, et la lui rendent si la place est prise entre-temps) ; les voisines au quart d heure, avant et apres (suiteDeSaDemande), et « venez des » : une place libre jusqu a 30 min plus tard se pose, elle vient a son heure (arriveeAnnoncee) ; la raison du refus dite a Opale (raisonDuRefusDite : la fermeture, la duree, la derniere heure possible) ; le jour meme des 30 min (JOUR_MEME_DELAI_MIN, confirme a 15, le verrou 0283), les places du jour a la demi-heure ; finir jusqu a 1 h apres la fermeture le jour meme et en decembre (depassementDeLaFermeture) ; deux tetes lourdes a plus de 300 locks (0283 : locks_lourds, places_en_ligne a 2 des deux fauteuils) ; une demande du jour meme ne passe jamais la main (motif question), l alerte Derniere minute quand rien ne tient aujourd hui ; la main passee le jour meme se reprend apres 5 min, par le cron, sans qu elle reecrive (repriseDeLaMain, derniereMinuteLe, repriseLe ; cron toutes les 5 min) ; 2026-12-03-g · les demandes de l equipe a Opale, lot 3d : une remise hors regle (au-dela de 50 %, ou une seconde) se demande a la direction, une fois (aAccorder sur la declaration, rien d inscrit avant) ; la direction par WhatsApp avec Accepter / Refuser (MND:EQ|A| et R|) si sa fenetre de 24 h est ouverte, sinon le modele remise_a_accorder une fois approuve (WA_TEMPLATE_REMISE), toujours l alerte et la carte du Trone (remiseAccord, est_direction) ; accordee, le recapitulatif repart a l equipe et la remise suit le chemin des autres ; refusee, rien n est inscrit ; 2026-12-03-f · les demandes de l equipe a Opale, lot 3b et 3e : un MTN recu sur un compte de la Maison (MoMoPay Maison MND ou MoMo Prive, chacun sa caisse) se declare ; le compte non dit se demande par deux boutons (une liste de comptes proposes) ; la reference MTN se demande dans les deux cas, reservee au serveur au nom de qui a declare (reserve_la_reference_mtn, p_par), refusee si prise ou celle d un paiement MTN, sinon un mot (la ligne se pointera le soir) ; Confirmer relit le reste, pose par la porte (verse_sur_la_piece, sans registre, la note et le pourboire, jamais l erreur), recopie le versement sur le rendez-vous et l honore, journal, alerte ; Corriger libere la reference ; un pourboire avec un reste du ne passe pas ; le rendez-vous garde combien, comment, l erreur, la remise, le reste du et la reference (encaissePar), pour la fiche et En direct ; 2026-12-03-e · les demandes de l equipe a Opale, lot 3c : l ecart avec la note, sur le reste lu par le poste ; un surplus non dit propose Pourboire / Erreur (l erreur reste hors de la piece, dite a la direction) ; un manque non dit propose Reste du / Remise (la remise seulement sous 50 % et sans autre remise : code, famille, main, geste, abonnee, prix convenus, geste de la Maison) ; une remise dite sous la regle se recapitule ; Confirmer d une remise la fait poser au Trone (a-poser-le-geste), puis la base rappelle et l encaissement s inscrit (le reste relu doit etre celui attendu), l alerte part a la direction ; une remise hors regle n inscrit rien (3d) ; 2026-12-03-d · les demandes de l equipe a Opale, lot 3a : « Awa 22000F especes dont 2000 pourboire, fini a 11h15 » (geste encaisser, la meme lecture que les lots 1 et 2) : le rendez-vous du jour retrouve dans le code, sa piece et son reste ; sans piece, la declaration attend un poste du Trone (encaissements_de_l_equipe, 0271) et la base rappelle (geste encaissement-equipe) ; recapitulatif Confirmer / Corriger, une fois ; Confirmer pose la ligne a remettre (tpe_especes, source whatsapp, especes ou MoMo sur son numero) puis honore le rendez-vous sous condition (finReelle, encaissePar, honoreAuReglement), la direction alertee ; deja regle, le lien (il s inscrit seul), le MoMo de la Maison (3b) et les ecarts (3c) n inscrivent rien ; 2026-12-03-c · les demandes de l equipe a Opale, lot 1b : la cliente d un rendez-vous deplace par l equipe recoit sa confirmation a la nouvelle place par confirmation-rdv (modele approuve, cle neuve), une proposition sa proposition, en attente rien ; whatsapp-automate ne lui ecrit plus lui-meme, le C est fait dit ce qu elle recoit ; 2026-12-03-b · les demandes de l equipe a Opale, lot 2 : « Awa prochain RDV 7 janvier 14h » (ou la meme phrase dans un message d encaissement) pose le prochain rendez-vous : la fiche retrouvee par son nom (trois au plus a choisir), le rituel nomme au catalogue ou son rituel habituel (son rendez-vous du jour, sinon le dernier), un jour sans heure propose ses heures libres, la place prise les trois plus proches ; Confirmer pose sous pose_si_libre, sur Team, confirme, source trone (la confirmation habituelle part par confirmation-rdv), signe de qui (poseePar, poseeParStaffId), un double toucher ne pose rien de plus ; aujourd hui se pose au Trone ; la direction alertee ; 2026-12-03-a · les demandes de l equipe a Opale, lot 1 : un numero de l equipe (ni entretien ni stage) ecrit « change le RDV de X du vendredi au samedi 16h » ; Opale lit la demande (Haiku, un outil, le calendrier, jamais la liste des clientes), retrouve le rendez-vous dans le code, juge la place pour son maitre, recapitule avec Confirmer et Annuler (boutons MND:EQ| sans etat), deplace sous condition (signe equipe, journal des gestes), previent la cliente si sa conversation est ouverte, alerte la direction ; le reste suit son chemin d avant ; 2026-12-02-a ·« Voici votre lien de paiement » : la reponse a « J ai termine » s ouvre sur ces mots, le lien part sur un bouton « Regler » (message interactif cta_url, signe de la devise) ; si Meta refusait le bouton, le meme mot avec l adresse en clair ; 2026-12-01-b · le prix de l IA : Opale comptee a la table unique de la Maison (ia-budget-pur recopiee, cache relu et cache ecrit a leur prix, mnd_opale_compte au livre des credits) ; son plafond du mois (livre des credits, 25 $ par defaut) : atteint, l automate en reserve prend chaque tour jusqu au 1er, la direction prevenue une fois (mnd_opale_plafond, push-notify direction), ni relance ni reprise par Claude ; son frein par numero (12 messages par heure, mnd_opale.parHeure) : l automate en reserve prend le tour ; le catalogue en second bloc de la consigne et le tour en cache automatique ; SDK epingle a 1.14.0 ; 2026-12-01-a · le plan après la réservation : une réservation qu’Opale pose pour qui ne connaît pas encore la Maison emporte le plan pour venir, par le code, et son mot le dit ; 2026-11-29-a · la saison des fêtes : les lundis de décembre posés « Ouvert » s ouvrent, et Opale les dit ; 2026-11-25-a · les prestations en clair dans « C’est réservé » de Perle ; 2026-11-20-c · un petit service partage UNE place avec un seul voisin (placesPrises, places_prises 0242) ; 2026-11-20-b · le petit service partage l heure (une heure ou moins, chez Team, a cote de n importe quelle tete, une seule place en ligne pour les deux, 0240) ; un retard n est pas un empechement : noter_un_retard garde sa place ou la decale a son heure d arrivee, jamais liberee avant ; mettre_a_reprogrammer refuse un retard du jour ; jamais un non avant que l outil ait juge l heure ; 2026-11-20-a · la derniere relance d un rendez-vous a reprogrammer : le matin du 7e jour, le modele rdv_a_reprogrammer en deux temps (Voir des dates, Plus tard), une fois, jamais apres un stop, ni si elle a ecrit dans les 24 heures ; Voir des dates : trois dates en boutons ; Plus tard : plus aucune relance ; l equipe 48 heures apres ; 2026-11-19-b · a reprogrammer : une cliente empechee libere sa place sans annuler (mettre_a_reprogrammer, et Changer l heure tout de suite) ; trois dates en boutons, le toucher vaut son oui (reprend_si_libre, 0239) ; elle ecrit sa date : son heure, sinon la plus proche dans l heure en boutons, sinon au-dela des fauteuils, jamais deux tetes lourdes chez Team, l equipe prevenue (accommoder) ; la relance intelligente du lendemain, vers la 23e heure, trois nouvelles dates pres de ses habitudes ; 2026-11-19-a · le plan part avec le chemin : a qui demande l adresse, la localisation ou le chemin (un vocal compris), et chaque fois que le mot d Opale donne l adresse ou un lien pour venir, le plan part en image, pose par le code et non plus laisse au modele ; le lien pour venir n est pas redit ; 2026-11-18-h · deux tetes chez Team : Opale lit les places de chaque jour (places_en_ligne_du) et la tete de la cliente (ses locks dits ou ceux de sa fiche) ; Team recoit une seconde cliente a la meme heure quand l une des deux a moins de 150 locks, jamais deux lourdes, deux au plus, un maitre seul d abord ; les locks dits s ecrivent sur le rendez-vous (locksAnnonces) ; 2026-11-18-g · Opale lit l agenda sur toute la fenetre ou elle propose, et relit la journee avant chaque proposition : plus jamais « libre » puis « vient d etre prise » (le 28 au dixieme jour paraissait vide) ; 2026-11-18-f · Opale range le demarchage : quelqu un qui vend a la Maison, elle ne lui ecrit rien et le tri relit ses derniers mots (relire) pour le bloquer ou le ranger dans les propositions ; 2026-11-18-e · Opale lit les vocaux : la transcription que la réception a écrite (Whisper chez Groq) entre dans son fil et ses nouveaux messages, elle y répond comme à un message écrit ; un vocal que la Maison n a pas compris fait passer la main sans un mot, avec l alerte ; 2026-11-18-d · la confirmation du Oui de Perle se lit dans le fil d Opale comme un message automatique ; 2026-11-18-c · le Oui de Perle reserve d un toucher (perle: { ligneId }) : la place de sa proposition, sur Team, confirmee, jamais le jour meme, la cle du numero, un second Oui ne pose pas deux fois ; 2026-11-18-b · plus d avis sur photo sans rendez-vous : Opale ne passe la main pour une photo qu a une cliente qui a un rendez-vous pris ou une seance faite (rendez-vous-pris) ; aux autres, une ligne et le lien de la consultation, pose par le code  ; la decoloration se reserve comme la coloration (son atelier, La Transformation) ; une place prise en ligne ne compte comme rendez-vous pris qu une fois ferme (son oui, et son acompte s il y en a un) ; Opale ne perd aucun rendez-vous : elle voit les photos, dit le prix tout de suite (la grille), reprend une main que personne n a prise en dix minutes, reserve le jour meme une heure plus tard, garde une place a une nouvelle sans son nom, relance une fois apres trois heures ; 2026-11-17-a · le juge du serveur refuse lui aussi avant 08:30 (laPlaceTient, le rendez-vous deplace) ; la cle refusee va au journal, plus dans la reponse (cle-du-cron) ; 2026-11-16-a · plus aucun rendez-vous avant 08:30 : la place du serveur et les places proposees commencent a 08:30 (PREMIER_RENDEZ_VOUS_MIN) ; 2026-11-15-a · le rendez-vous suggere : une proposition de la Maison ne se dit pas votre rendez-vous, et l assistant le sait (fiches_du_numero 0211, prochainRdv.suggere) ; 2026-11-12-a · la place du serveur connait le jour meme du site, rien ne change pour WhatsApp (jamais le jour meme) ; 2026-11-07-a · « j ai termine » est repondu meme quand la main est passee (la pause d une personne tient) ; 2026-11-06-d · la place jugee jusqu au dernier jour du troisieme mois qui suit (place-du-serveur), Opale cherche jusqu a la meme borne ; « j ai termine mon RDV » (le message entier, formes fermees, jamais une question ni un trajet) : le rituel du jour retrouve par le numero, le montant et le lien de reglement ; sans rendez-vous du jour, le code n est demande que si le message nomme le rendez-vous, sinon Opale repond ; jamais dans les vingt premieres minutes du rituel (terminer-et-regler) ; Opale repond sur le WhatsApp de la Maison (mnd_opale), l automate en reserve ; une fiche sans date de naissance sous un payeur ne parle pas sur son numero : le payeur parle ; une fiche d enfant n est jamais la voix du numero (Opale parle au parent, la trace porte l adulte ou le payeur) ; places jusqu au jour demande, la Maison MND, confirme et jamais deplace, reprise apres un relais ; aucune offre ni remise annoncee';

/** « En train d'écrire », puis on attend : deux messages envoyés coup sur
    coup font un seul tour, celui du dernier. */
const ATTENTE_DU_TOUR_MS = 2500;
/** UNE RAFALE : les messages reçus à moins de deux minutes du sien. Un
    « je serai en retard » d'il y a dix minutes, resté sans réponse, ne
    s'ajoute pas au « je voudrais un rendez-vous » de maintenant. */
const RAFALE_MS = 2 * 60 * 1000;
/** Les créneaux pris se lisent par tranches de sept jours. */
const TRANCHE_JOURS = 7;
/** Supabase ne rend jamais plus de mille lignes : une tranche de mille pile
    est peut-être coupée, on ne s'y fie pas. */
const PLAFOND_DE_LIGNES = 1000;
/** Les réglages que lit un tour, en une requête. */
const DOCUMENTS_DU_TOUR = ['mnd_auto_config', 'mnd_settings', 'mnd_horaires_exceptions', 'mnd_vitrine_config', 'mnd_house_identity', 'mnd_reponses_maison', 'mnd_assistant_wa', 'mnd_tri_des_messages', 'mnd_model_bands', 'mnd_model_band_sets', 'mnd_opale', 'mnd_offers', 'mnd_payment_methods', 'mnd_modeles_meta', 'mnd_opale_compte'];

/* LE JOURNAL : des genres, des comptes, des étapes. JAMAIS un numéro,
   jamais un texte, jamais un jeton : un journal qui recopierait le message
   d'une cliente serait une fuite de plus. */
const dis = (quoi: string, o: Record<string, unknown> = {}) =>
  console.log(`whatsapp-automate · ${quoi} · ${JSON.stringify(o)}`);

/** Numéro → format Meta (chiffres, sans « + »). MÊME RÈGLE que `numeroWa`
    (shared/conversations.ts), que le webhook et que `numero_wa` (0102) : les
    clés `fil-<numéro>` et `main-<numéro>` doivent tomber sur la même ligne. */
const numeroWa = (brut: string | undefined): string => {
  const d = (brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};

/* ══ LES COPIES DU DÉPÔT ═══════════════════════════════════════════════
   Entre les repères, RIEN qui ne soit dans l'original, dans cet ordre (un
   bloc s'appuie PAR LEUR NOM sur ceux qui le précèdent) :
     ⟨lecture-entiere⟩   src/shared/lecture-entiere.ts, de PAGE_DE_LECTURE à
                         la fin (l'original ne porte pas de repères) ;
     ⟨agenda-pur⟩        src/shared/agenda-pur.ts, entre ses repères ;
     ⟨catalogue-pur⟩     src/shared/catalogue-pur.ts, entre ses repères ;
     ⟨qualification⟩     src/shared/qualification.ts, entre ses repères ;
     ⟨place-du-serveur⟩  src/shared/place-du-serveur.ts, entre ses repères :
                         le juge de la place, celui de demande-submit ;
     ⟨prochaines-places⟩ src/shared/reservation-express.ts, entre ses repères
                         (de PLACES_PAR_JOUR à la fin de prochainesPlaces) ;
     ⟨automate-wa⟩       src/shared/automate-wa.ts, entre ses repères : le
                         dialogue ;
     ⟨ecoute-du-vocal⟩   src/shared/ecoute-du-vocal-pur.ts, entre ses repères :
                         la transcription d'un vocal, écrite par la réception,
                         lue ici (18 novembre 2026) ;
     ⟨opale⟩             src/shared/opale-pur.ts, entre ses repères : la
                         consigne d'Opale, ses outils, ses juges (4 novembre 2026) ;
     ⟨age-de⟩            src/shared/clients-pur.ts, ⟨prenom-de⟩ src/shared/foyer-pur.ts,
     ⟨voix-du-numero⟩    src/shared/voix-du-numero-pur.ts, ⟨voix-du-fil⟩
                         src/shared/voix-du-fil-pur.ts, entre leurs repères : la
                         voix du numéro, jamais une fiche d'enfant (4 novembre 2026).
   Ils changent ensemble, ou le harnais crie. */

/* ⟨lecture-entiere⟩ */
export const PAGE_DE_LECTURE = 1000;

type ErreurDeLecture = { message: string };
export type ReponseDePage<L> = { data: L[] | null; error: ErreurDeLecture | null };
/** Lit une page : les `taille` premières lignes dont l'`id` suit `apres`
    (toutes depuis le début si `apres` est nul), dans l'ordre croissant des `id`. */
export type LecteurDePage<L extends { id: string }> = (apres: string | null, taille: number) => PromiseLike<ReponseDePage<L>>;

/* Deux mille pages font deux millions de lignes : au-delà, ce n'est plus une
   table qu'on charge dans un navigateur, c'est une boucle qui ne finit pas. */
const PAGES_AU_PLUS = 2000;

export async function litToutesLesPages<L extends { id: string }>(
  page: LecteurDePage<L>,
  taille: number = PAGE_DE_LECTURE,
): Promise<ReponseDePage<L>> {
  const vues = new Map<string, L>();
  let apres: string | null = null;
  for (let tour = 0; tour < PAGES_AU_PLUS; tour += 1) {
    const { data, error } = await page(apres, taille);
    if (error) return { data: null, error };
    const lignes = data ?? [];
    for (const l of lignes) vues.set(l.id, l);
    if (lignes.length < taille) return { data: [...vues.values()], error: null };
    apres = lignes[lignes.length - 1].id;
  }
  return { data: null, error: { message: 'lecture interminable : la table ne finit pas' } };
}
/* ⟨/lecture-entiere⟩ */

/* ⟨agenda-pur⟩ */
export const pad2 = (n: number): string => (n < 10 ? `0${n}` : `${n}`);

/** '09h30' → minutes depuis minuit. La graphie de la Maison, au Trône. */
export const hourToMin = (h: string): number => {
  const m = /^(\d{1,2})h(\d{2})?$/.exec(h.trim());
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 9 * 60;
};

/** '09:30' → minutes depuis minuit. La graphie d'un rendez-vous. */
export const minutesDeHhmm = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const hhmmDeMinutes = (min: number): string => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;

export type FenetreDuJour = { closed: boolean; openMin: number; closeMin: number };
export type HeureDeLaSemaine = { key: string; open: string; close: string; closed: boolean };
export type ExceptionDHoraire = { date: string; staffId?: string; open?: string; close?: string; closed?: boolean };
export type MurPose = { branchId: string; date: string; master?: string; debut?: string; fin?: string };

const JOURS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

/** La fenêtre d'ouverture d'une date, EXCEPTIONS COMPRISES : une fermeture
    exceptionnelle saisie pour la paie ferme aussi la réservation en ligne
    (celle de la Maison ; celles d'une personne restent l'affaire du
    pointage). Sans semaine connue, la journée est tenue pour FERMÉE : mieux
    vaut ne rien proposer que d'ouvrir un lundi que la Maison ferme.

    L'OUVERTURE EXCEPTIONNELLE — 29 novembre 2026. « Tous les lundis du mois
    de décembre seront ouverts exceptionnellement » (Yéman). Une journée de la
    Maison posée « Ouvert » (`closed: false`, explicitement) OUVRE un jour que
    la semaine ferme, à ses heures, sinon à celles notées pour ce jour dans la
    semaine. C'était déjà la règle de la paie (`horaireEffectif`) ; la
    réservation l'ignorait. Une journée sans `closed` n'ouvre rien. */
export function ouvertureDuJour(
  dateIso: string,
  semaine: readonly HeureDeLaSemaine[],
  exceptions: readonly ExceptionDHoraire[] = [],
): FenetreDuJour {
  const FERME: FenetreDuJour = { closed: true, openMin: 0, closeMin: 0 };
  const dow = new Date(`${dateIso}T00:00:00`).getDay();
  const jour = semaine.find((h) => h.key === JOURS[dow]);
  const ex = exceptions.find((e) => e.date === dateIso && !e.staffId);
  if (!jour) return FERME;
  if (jour.closed) {
    if (!ex || ex.closed !== false) return FERME;
    const openMin = hourToMin(ex.open?.trim() ? ex.open : jour.open);
    const closeMin = hourToMin(ex.close?.trim() ? ex.close : jour.close);
    return Number.isFinite(openMin) && Number.isFinite(closeMin) && closeMin > openMin ? { closed: false, openMin, closeMin } : FERME;
  }
  const base: FenetreDuJour = { closed: false, openMin: hourToMin(jour.open), closeMin: hourToMin(jour.close) };
  if (!ex) return base;
  if (ex.closed) return FERME;
  return {
    closed: false,
    openMin: ex.open?.trim() ? hourToMin(ex.open) : base.openMin,
    closeMin: ex.close?.trim() ? hourToMin(ex.close) : base.closeMin,
  };
}

/** Les murs d'une date pour UN maître, en minutes depuis minuit. Un blocage
    sans bornes couvre la journée entière ; un blocage sans maître vaut pour
    tous. */
export function plagesBloquees(
  murs: readonly MurPose[],
  branchId: string,
  dateIso: string,
  master: string,
): Array<[number, number]> {
  return murs
    .filter((b) => b.branchId === branchId && b.date === dateIso && (!b.master || b.master === master))
    .map((b): [number, number] => [
      b.debut?.trim() ? hourToMin(b.debut) : 0,
      b.fin?.trim() ? hourToMin(b.fin) : 24 * 60,
    ])
    .filter(([s, e]) => e > s);
}

/** LE PREMIER RENDEZ-VOUS DU JOUR, 08:30 — 16 novembre 2026.
    « Sur le Trône, Ma Couronne et le site, ne pas mettre de RDV avant 8h30.
    Plus de RDV à 8h » (Yéman). La Maison ouvre à 08:00 du mardi au vendredi
    (`mnd_settings.hours`), et l'ouverture reste 08:00 : elle sert aussi au
    pointage et à la fiche publique. Seul le premier rendez-vous recule. La
    grille garde son pas : à l'heure, 08:00 devient 08:30, puis 09:00, 10:00… */
export const PREMIER_RENDEZ_VOUS_MIN = 8 * 60 + 30;

/** UN CRÉNEAU DÉJÀ PRIS, dit sans dire par qui — voir la migration 0079.
    C'est tout ce que le serveur consent à donner à une inconnue, et tout ce
    qu'un calendrier honnête demande. */
export type CreneauOccupe = { jour: string; maitre: string; debut: string; duree: number; lourde?: boolean };

/** DEUX TÊTES CHEZ TEAM — 18 novembre 2026. « On peut mettre deux personnes
    aux mêmes horaires… tant qu'une personne a moins de 150 locks et l'autre
    a 400 locks. Mais on ne peut pas prendre deux personnes qui ont 400 locks
    simultanément » (Yéman). Au sélecteur, le même jour : l'une des deux sous
    150 locks ; une fiche sans nombre de locks compte comme une PETITE tête ;
    tous les rituels de Team ; deux au plus en même temps (les fauteuils).
    Un autre maître (une personne) ne reçoit toujours qu'une cliente à la
    fois. La base (`creneaux_occupes`) ne dit d'un créneau pris que « lourde »
    (150 locks ou plus), jamais le nombre ; le verrou (`pose_si_libre`,
    `deplace_si_libre`) et le garde (`une_place_en_ligne`) tiennent la même
    règle.

    LE SEUIL MONTE À 300 — 3 décembre 2026. « Accepter 2 RDV simultanément
    tant que ce n'est pas 2 modèles de plus de 300 locks simultanément »
    (Yéman, après un client perdu à la dernière minute). Une tête lourde a
    désormais PLUS DE 300 locks ; la base dit la même chose (`locks_lourds`,
    0283). */
export const MAITRE_QUI_PARTAGE = 'Team';
export const SEUIL_TETE_LOURDE = 300;
export const DEUX_TETES_AU_PLUS = 2;
/** Une tête lourde : plus de 300 locks. Un nombre inconnu n'en fait pas une.
    Le texte se lit comme la base (`locks_lourds`, 0238 puis 0283) : des
    chiffres, un point décimal au plus, rien d'autre. */
export const teteLourde = (locks: unknown): boolean => {
  const n = typeof locks === 'number' ? locks
    : typeof locks === 'string' && /^\d+(\.\d+)?$/.test(locks.trim()) ? Number(locks.trim()) : Number.NaN;
  return Number.isFinite(n) && n > SEUIL_TETE_LOURDE;
};

/** FINIR APRÈS LA FERMETURE — 3 décembre 2026. Au choix de Yéman (page « La
    dernière minute ») : un rituel pris LE JOUR MÊME peut finir jusqu'à une
    heure après la fermeture, et en DÉCEMBRE, tout rituel peut le faire
    (« pendant le mois de décembre, accepter que les services de 18 h
    finissent un peu après les horaires de fermeture, jusqu'à 1 h après
    l'heure normale »). Il commence toujours avant la fermeture. Les portes
    qui proposent des heures le passent à `creneauxLibres` ; le juge du
    serveur (`laPlaceTient`) l'applique de lui-même. `aujourdhui` : le jour
    de Cotonou, AAAA-MM-JJ. */
export const DEPASSEMENT_FERMETURE_MIN = 60;
export function depassementDeLaFermeture(iso: string, aujourdhui: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso ?? ''))) return 0;
  return iso === aujourdhui || iso.slice(5, 7) === '12' ? DEPASSEMENT_FERMETURE_MIN : 0;
}
/** LE PETIT SERVICE PARTAGE L'HEURE — 20 novembre 2026. « Si valider deux
    rendez-vous à la même heure est possible il faut le faire, tant que c'est
    un petit service » (Yéman). Opale venait de refuser 16 h à une cliente en
    retard (un lavage et une reprise, 30 000 F) : un lavage et une coiffure
    d'une heure, à 17 h, fermaient l'heure, deux têtes lourdes et une seule
    place en ligne ce jour-là.

    Un rendez-vous d'UNE HEURE OU MOINS est un petit service (une durée n'est
    jamais sous une heure : `dureeDesPrestations`, `duree_du_rdv`). Chez Team,
    il partage l'heure avec n'importe quelle tête, lourde ou non ; et l'un à
    côté de l'autre, ils ne prennent qu'une place en ligne (les fauteuils).
    Deux au plus chez Team en même temps, toujours (`DEUX_TETES_AU_PLUS`).
    Un autre maître, une cliente à la fois, comme avant. La base tient la
    même règle (0240 : `pose_si_libre`, `deplace_si_libre`,
    `reprend_si_libre`, le garde `une_place_en_ligne`). Une durée inconnue
    n'en fait pas un petit service. */
export const PETIT_SERVICE_MIN = 60;
export const petitService = (dureeMin: unknown): boolean =>
  typeof dureeMin === 'number' && Number.isFinite(dureeMin) && dureeMin >= 1 && dureeMin <= PETIT_SERVICE_MIN;
/** Deux rendez-vous qui se chevauchent tiennent-ils dans la même place en
    ligne ? Oui quand l'un des deux est un petit service. */
export const partagentLaPlace = (dureeA: unknown, dureeB: unknown): boolean => petitService(dureeA) || petitService(dureeB);
/** LES PLACES QUE PRENNENT ENSEMBLE une venue et les rendez-vous qui la
    chevauchent (20 novembre 2026, second passage) : chacun la sienne, sauf
    qu'un petit service en partage UNE avec un seul voisin. Une paire par
    petit service, chacun dans une paire au plus. Avant, un petit service ne
    comptait pour aucune place, et trois clientes passaient dans deux
    fauteuils (le banc du prochain rituel l'a vu). La base tient le même
    compte (`places_prises`, 0242). */
export function placesPrises(venueDureeMin: unknown, voisins: readonly { dureeMin?: number }[]): number {
  const n = voisins.length + 1;
  const petits = voisins.filter((a) => petitService(a.dureeMin)).length + (petitService(venueDureeMin) ? 1 : 0);
  return n - Math.min(petits, Math.floor(n / 2));
}
/** Ce rendez-vous déjà pris chez ce maître empêche-t-il une nouvelle venue à la
    même heure ? Toujours, sauf chez Team quand l'une des deux têtes est petite,
    ou que l'un des deux est un petit service (`nouvelleDureeMin` : la durée de
    la venue ; absente, elle n'en est pas un). */
export const bloqueLaVenue = (maitre: string, nouvelleLourde: boolean | undefined, deja: { lourde?: boolean; dureeMin?: number }, nouvelleDureeMin?: number): boolean =>
  maitre !== MAITRE_QUI_PARTAGE || (!!nouvelleLourde && !!deja.lourde && !partagentLaPlace(nouvelleDureeMin, deja.dureeMin));

/** LE CŒUR DU CALCUL, SANS AUCUN MAGASIN — pour qu'il soit jugeable.

    Les murs entrent par la porte : le harnais peut poser n'importe quelle
    journée, et les trois surfaces obtiennent la même réponse. */
export function creneauxLibres(o: {
  opening: FenetreDuJour;
  durationMin: number;
  /** Tout ce qui occupe la journée, tous maîtres confondus. */
  occupes: readonly { maitre: string; debutMin: number; dureeMin: number; lourde?: boolean }[];
  /** La tête de la nouvelle venue : plus de 300 locks (deux têtes chez Team,
      18 novembre 2026 ; le seuil du 3 décembre 2026). Absent : une petite tête. */
  lourde?: boolean;
  /** Murs posés à la main (pause, absence), déjà résolus en minutes. */
  bloques?: readonly (readonly [number, number])[];
  master: string;
  capMaison?: number;
  capMaitre?: number;
  /** LE SALON N'A QU'UN NOMBRE DE FAUTEUILS — 17 septembre 2026.
      « Pourquoi toutes les heures sont disponibles sur le site pourtant il
      n'y a pas de place la journée du samedi ? » (Yéman).

      LA CAUSE ÉTAIT L'UNION PAR MAÎTRE : le site demandait les heures libres
      de CHAQUE maître et gardait leur union. La branche porte deux libellés,
      « Team » et « Expert » ; le second ne reçoit jamais, donc toutes ses
      heures étaient libres, et un libellé inoccupé rouvrait un salon plein.

      Ce plafond compte les rituels qui SE CHEVAUCHENT, tous maîtres
      confondus : c'est la contrainte réelle d'un salon, ses fauteuils
      (`Branch.seats`). 0 ou absent = pas de limite, le comportement d'avant,
      celui que Ma Couronne garde. */
  capSimultane?: number;
  /** Minutes depuis minuit si la date est aujourd'hui ; sinon `null`. */
  maintenantMin?: number | null;
  /** Le pas de la grille. Une heure, comme au comptoir. */
  pasMin?: number;
  /** Les minutes qu'un rituel peut finir après la fermeture
      (`depassementDeLaFermeture`, 3 décembre 2026). Absent : 0. */
  depassementMin?: number;
}): string[] {
  if (o.opening.closed) return [];

  /* LE PLAFOND D'ABORD : au-delà, plus aucun créneau, même si des heures
     restent. La maison choisit son souffle ; le comptoir, lui, n'est pas
     bridé (poser un rendez-vous à la main reste un geste du personnel).
     0 = illimité. */
  const capMaison = o.capMaison ?? 0;
  const capMaitre = o.capMaitre ?? 0;
  if (capMaison > 0 && o.occupes.length >= capMaison) return [];
  const duMaitre = o.occupes.filter((a) => a.maitre === o.master);
  if (capMaitre > 0 && duMaitre.length >= capMaitre) return [];

  /* Chez Team, un rendez-vous qu'une petite tête, ou un petit service, rend
     partageable ne bloque pas l'heure ; deux au plus chez lui en même temps
     (plus bas). */
  const busy: Array<readonly [number, number]> = duMaitre
    .filter((a) => bloqueLaVenue(o.master, o.lourde, a, o.durationMin))
    .map((a) => [a.debutMin, a.debutMin + a.dureeMin] as const);
  if (o.bloques) busy.push(...o.bloques);

  const pas = o.pasMin ?? 60;
  const cap = o.capSimultane ?? 0;
  const out: string[] = [];
  /* Un point de la grille avant 08:30 se pose à 08:30, une seule fois. */
  let dernier = -1;
  const finAuPlus = o.opening.closeMin + Math.max(0, Math.round(Number(o.depassementMin) || 0));
  for (let g = o.opening.openMin; g < o.opening.closeMin; g += pas) {
    const m = Math.max(g, PREMIER_RENDEZ_VOUS_MIN);
    if (m + o.durationMin > finAuPlus) break;
    if (m <= dernier) continue;
    dernier = m;
    if (o.maintenantMin != null && m <= o.maintenantMin) continue;
    const overlaps = busy.some(([s, e]) => m < e && m + o.durationMin > s);
    if (overlaps) continue;
    if (duMaitre.filter((a) => m < a.debutMin + a.dureeMin && m + o.durationMin > a.debutMin).length >= DEUX_TETES_AU_PLUS) continue;
    /* LES FAUTEUILS : le maître est libre, mais la Maison peut être pleine.
       Un petit service et un seul voisin ne prennent qu'une place. */
    if (cap > 0) {
      const voisins = o.occupes.filter((a) => m < a.debutMin + a.dureeMin && m + o.durationMin > a.debutMin);
      if (placesPrises(o.durationMin, voisins) > cap) continue;
    }
    out.push(hhmmDeMinutes(m));
  }
  return out;
}

/** La durée d'un rituel : la somme de ses prestations, une heure au moins.
    Une prestation inconnue du catalogue vaut une heure, comme au comptoir. */
export function dureeDesPrestations(
  ids: readonly string[],
  services: readonly { id: string; durationMin?: number }[],
): number {
  const total = ids.reduce((s, id) => s + (services.find((x) => x.id === id)?.durationMin ?? 60), 0);
  return Math.max(60, total);
}

/** Les créneaux occupés d'un jour, mis en la forme que le calcul attend. */
export const occupesDuJour = (
  occupes: readonly CreneauOccupe[],
  dateIso: string,
): { maitre: string; debutMin: number; dureeMin: number; lourde?: boolean }[] =>
  occupes
    .filter((c) => c.jour === dateIso && c.debut)
    .map((c) => ({ maitre: c.maitre, debutMin: minutesDeHhmm(c.debut), dureeMin: c.duree, ...(c.lourde ? { lourde: true } : {}) }));

/** UNE SEULE RÉSERVATION EN LIGNE À LA FOIS — 24 octobre 2026.

    Deux têtes de 500 locks posées à 14 h le même samedi (P. L. au Trône,
    C. O. depuis Ma Couronne) : Ma Couronne ne comptait que les rituels de
    SON maître (« Team » d'un côté, aucun de l'autre), et pas les fauteuils.
    Au sélecteur, Yéman : en ligne (Ma Couronne, le site, WhatsApp), un
    rituel ne chevauche JAMAIS un rituel déjà inscrit, quel qu'en soit le
    maître. Le second fauteuil reste au comptoir, posé à la main.

    C'est le plafond des rituels simultanés de `creneauxLibres`
    (`capSimultane`) pour toute porte en ligne ; la base tient la même règle
    (migration 0140 : `pose_si_libre` et le garde `une_place_en_ligne`). */
export const PLACES_EN_LIGNE = 1;

/** LES SÍNSIN CHEZ TEAM — 24 octobre 2026.

    « La couronne doit toujours proposer un seul maître Team pour les SÍNSIN.
    L'expert n'est proposé que pour les autres services » (Yéman), et au
    sélecteur : PARTOUT (le Trône, Ma Couronne, le site, WhatsApp). Les trois
    SÍNSIN du catalogue (Kids, Essentiel, Signature) n'avaient aucun maître :
    le Trône reprenait celui de ses habitudes (« Expert »). Un rendez-vous qui
    contient un SÍNSIN va chez Team ; les autres prestations gardent tous les
    maîtres de la branche. Un SÍNSIN se reconnaît à son nom. */
export const MAITRE_DES_SINSIN = 'Team';
export const estUnSinsin = (nom: string | null | undefined): boolean =>
  (nom ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().includes('sinsin');
/** Les maîtres qu'un rituel peut recevoir : avec un SÍNSIN, Team seul (si la
    branche le porte) ; sinon ceux de la branche, tels quels. */
export function maitresPermis(noms: readonly (string | null | undefined)[], maitres: readonly string[]): string[] {
  return noms.some(estUnSinsin) && maitres.includes(MAITRE_DES_SINSIN) ? [MAITRE_DES_SINSIN] : [...maitres];
}
/* ⟨/agenda-pur⟩ */

/* ⟨catalogue-pur⟩ */
export type PriceMode = 'fixe' | 'variable' | 'devis';

/* La règle reconnaît par la CATÉGORIE, jamais par le nom : « une règle qui
   reconnaît par le NOM casse en silence » (leçon du 18 août). L'atelier
   VÈKPÈ™ EST l'atelier de la Naissance ; FÍNFÍN™ celui de la Renaissance.
   Les identifiants sont ceux de la semence, stables depuis le premier jour. */
export const CATEGORIE_VEKPE = 'atl-i-vekpe';
export const CATEGORIE_FINFIN = 'atl-iv-finfin';
/* L'ATELIER DES CONSULTATIONS — corrigé le 17 septembre 2026, EN LIGNE.

   Le site public ne proposait que la catégorie `doto`, celle de la semence.
   La Maison, elle, a posé le sien : `koko` (KÒKÒ™, « Le Diagnostic »), qui
   porte ses trois consultations. Résultat, l'écran de réservation est sorti
   VIDE en production : « voilà ce qui sort » (Yéman, capture à l'appui).
   C'est exactement la faute que la relecture adversaire avait annoncée,
   reconnaître par un identifiant que la base vivante ne porte pas.

   ON EN CONNAÎT DONC LES DEUX, et on garde un dernier recours par le nom :
   une règle qui ne sait plus reconnaître ce qu'elle cherche doit se rabattre,
   jamais rendre une page vide. */
export const CATEGORIES_CONSULTATION: readonly string[] = ['doto', 'koko'];

/* CE QUE LE SITE PUBLIC NE MONTRE PAS — 17 septembre 2026. « Il y a des
   services que je ne voudrais pas sur le site. Comment je peux avoir la main
   pour les décocher ? » (Yéman). La Maison décoche depuis la régie de la
   Vitrine, onglet « Sur le site public » ; la liste vit dans
   `mnd_vitrine_config.siteMasques`.

   ELLE EST À PART DE `hiddenServices` ET `hiddenCategories`, et c'est tout
   l'enjeu : ces deux-là règlent la carte du comptoir et Ma Couronne, où la
   Maison a masqué le Diagnostic, la Création et la Renaissance. Les confondre
   viderait le site de ses consultations, on l'a vérifié.

   MASQUER, PAS SÉLECTIONNER : on liste ce qu'on RETIRE, jamais ce qu'on
   garde, sinon toute prestation née après la liste resterait invisible sans
   qu'aucun réglage ne le dise. Un atelier décoché emporte ses familles,
   comme partout ailleurs dans la Maison.

   LE MÊME JUGE SERT DEUX FOIS : l'écran du site pour ne plus proposer, et la
   fonction `demande-submit` pour REFUSER (elle le recopie, une fonction Edge
   n'importe rien du dépôt). Sans le second, décocher ne serait qu'un décor :
   un appel direct réserverait encore. */
export type MasquesDuSite = { services?: string[]; categories?: string[] };

export function masquePourLeSite(
  s: { id: string; categoryId: string },
  masques: MasquesDuSite | undefined,
  cats: readonly { id: string; parentId?: string }[] = [],
): boolean {
  if (!masques) return false;
  if ((masques.services ?? []).includes(s.id)) return true;
  const caches = masques.categories ?? [];
  if (caches.length === 0) return false;
  /* La remontée est bornée : un parent circulaire ne fige pas l'écran. */
  let cur: string | undefined = s.categoryId;
  for (let i = 0; cur && i < 8; i += 1) {
    if (caches.includes(cur)) return true;
    cur = cats.find((c) => c.id === cur)?.parentId;
  }
  return false;
}

export function estUneConsultation(
  s: { categoryId: string; name?: string },
  cats: readonly { id: string; parentId?: string }[] = [],
): boolean {
  if (CATEGORIES_CONSULTATION.includes(s.categoryId)) return true;
  const racine = racineOf(cats, s.categoryId)?.id;
  if (racine && CATEGORIES_CONSULTATION.includes(racine)) return true;
  return /consultation|diagnostic/i.test(s.name ?? '');
}

export const fondeLaCouronne = (s: { categoryId: string }): boolean => s.categoryId === CATEGORIE_VEKPE;

/** Mode de prix effectif — dérive des anciennes données (hidePrice) si non renseigné. */
export const priceModeOf = (s: { priceMode?: PriceMode; hidePrice?: boolean }): PriceMode =>
  s.priceMode ?? (s.hidePrice ? 'devis' : 'fixe');

/** LA RACINE d'une catégorie — l'atelier dont elle relève, ou elle-même si
    c'en est un. La remontée est bornée pour qu'un parent circulaire ne fige
    pas l'écran. */
export const racineOf = <C extends { id: string; parentId?: string }>(cats: readonly C[], id: string | undefined): C | undefined => {
  let cur = cats.find((c) => c.id === id);
  for (let i = 0; cur?.parentId && i < 8; i += 1) {
    const parent = cats.find((c) => c.id === cur!.parentId);
    if (!parent) break;
    cur = parent;
  }
  return cur;
};

/* ══ LA FENÊTRE APRÈS LA DERNIÈRE VENUE — 7 novembre 2026 ═════════════════
   « Fidélité n'est disponible pour un client uniquement entre 4 et 6 semaines
   de sa dernière venue. Mais au-delà des 6 semaines ce service n'est plus
   disponible. » (Yéman.) Un pack qui porte `fenetreApresVenue` ne se pose que
   si l'écart entre la DERNIÈRE VENUE de la cliente (un rendez-vous « honoré »,
   le plus récent AVANT le rendez-vous qu'on pose) et ce rendez-vous va de
   4 à 6 semaines : de 28 jours inclus à 42 jours inclus. Avant : pas encore.
   Après : plus du tout. Sans aucune venue honorée : jamais.

   LA FENÊTRE SE JUGE À LA DATE DU RENDEZ-VOUS CHOISI, pas à aujourd'hui : une
   cliente qui réserve pour dans cinq semaines doit pouvoir le prendre. Les
   jours se comptent en jours calendaires sur des dates AAAA-MM-JJ (le jour
   de Cotonou, UTC+1, est déjà celui qu'écrit le rendez-vous) : aucune heure,
   donc aucun fuseau à deviner. Un rendez-vous à venir, non honoré, ne compte
   pas comme une venue ; un honoré postérieur au rendez-vous jugé est ignoré.
   Sans le champ, aucune règle : tout se passe comme avant. */
export type FenetreApresVenue = { deSemaines: number; aSemaines: number };

/** Les jours calendaires de `depuisIso` à `versIso` (AAAA-MM-JJ) ; NaN si l'un est illisible. */
export function joursEntreDates(depuisIso: string, versIso: string): number {
  const lit = (s: string): number => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ''));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  return Math.round((lit(versIso) - lit(depuisIso)) / 86_400_000);
}

/** La fenêtre en jours, ou `null` quand le champ est absent ou illisible. */
export function fenetreEnJours(f: FenetreApresVenue | null | undefined): { min: number; max: number } | null {
  const de = Number(f?.deSemaines);
  const a = Number(f?.aSemaines);
  if (!f || !Number.isFinite(de) || !Number.isFinite(a) || de < 0 || a < de) return null;
  return { min: Math.round(de * 7), max: Math.round(a * 7) };
}

/** LA DERNIÈRE VENUE de cette cliente avant `avantIso` : le jour du rendez-vous
    « honoré » le plus récent, strictement antérieur. `null` s'il n'y en a pas. */
export function derniereVenueAvant(
  rdvs: readonly { clientId?: unknown; date?: unknown; status?: unknown }[],
  clientId: string,
  avantIso: string,
): string | null {
  if (!clientId) return null;
  let meilleure: string | null = null;
  for (const r of rdvs) {
    if (r.status !== 'honoré' || r.clientId !== clientId) continue;
    const j = String(r.date ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(j) || j >= avantIso) continue;
    if (meilleure === null || j > meilleure) meilleure = j;
  }
  return meilleure;
}

/** LE PACK SE POSE-T-IL CE JOUR-LÀ ? Sans fenêtre : toujours. Avec : seulement
    si la dernière venue existe et que l'écart va de `min` à `max` jours inclus. */
export function dansLaFenetreDeVenue(
  f: FenetreApresVenue | null | undefined,
  dateRdv: string | null | undefined,
  derniereVenue: string | null | undefined,
): boolean {
  if (!f) return true;
  const w = fenetreEnJours(f);
  if (!w || !dateRdv || !derniereVenue) return false;
  const ecart = joursEntreDates(derniereVenue, dateRdv);
  return Number.isFinite(ecart) && ecart >= w.min && ecart <= w.max;
}

/** LA FENÊTRE EST-ELLE ENCORE À VENIR ? Tant qu'aucune date n'est choisie, on
    propose le pack si un jour d'`aujourdhui` en avant peut encore tomber dedans :
    la dernière venue existe et son dernier jour de fenêtre n'est pas passé. */
export function fenetreEncoreAtteignable(
  f: FenetreApresVenue | null | undefined,
  aujourdhui: string | null | undefined,
  derniereVenue: string | null | undefined,
): boolean {
  if (!f) return true;
  const w = fenetreEnJours(f);
  if (!w || !derniereVenue) return false;
  if (!aujourdhui) return true;
  const ecart = joursEntreDates(derniereVenue, aujourdhui);
  return Number.isFinite(ecart) && ecart <= w.max;
}

/** La phrase dite à la cliente (Ma Couronne, le site, WhatsApp). */
export function phraseDeLaFenetre(f: FenetreApresVenue): string {
  return `Disponible entre ${f.deSemaines} et ${f.aSemaines} semaines après votre dernière venue`;
}
/* ⟨/catalogue-pur⟩ */

/* ⟨qualification⟩ */
export type Porte = 'consultation' | 'directe';

export type Besoin = 'creation' | 'reparation' | 'entretien' | 'enfant' | 'formation' | 'inconnu';

type PrestationJugee = {
  categoryId: string;
  priceMode?: PriceMode;
  hidePrice?: boolean;
  /** L'exception posée au Catalogue : une prestation qui exige un regard
      avant réservation, même hors création, devis et restauration. */
  consultationAvant?: boolean;
};

/** Ce qui décide n'est pas l'état déclaré, c'est la prestation visée :
    une création (atelier VÈKPÈ™), un prix sur devis, une restauration
    (atelier FÍNFÍN™), ou le drapeau posé à la main. */
export function exigeConsultation(s: PrestationJugee, cats: { id: string; parentId?: string }[]): boolean {
  if (s.consultationAvant === true) return true;
  if (fondeLaCouronne(s)) return true;
  if (priceModeOf(s) === 'devis') return true;
  return racineOf(cats, s.categoryId)?.id === CATEGORIE_FINFIN;
}

export const porteDe = (s: PrestationJugee, cats: { id: string; parentId?: string }[]): Porte =>
  exigeConsultation(s, cats) ? 'consultation' : 'directe';

/** Le site ne connaît pas encore de prestation, seulement un besoin : la
    même règle, dite par parcours. Un enfant commence par un échange avec ses
    parents ; une formation est une demande, pas un fauteuil. « Je ne sais
    pas » mène au regard : c'est le bon défaut. */
export const porteDuBesoin = (b: Besoin): Porte =>
  b === 'entretien' || b === 'formation' ? 'directe' : 'consultation';

export const ditLaPorte = (p: Porte): string =>
  p === 'consultation' ? 'Commence par une consultation.' : 'Se réserve directement.';
/* ⟨/qualification⟩ */

/* ⟨place-du-serveur⟩ */
/* ── 1. CE QUI SE RÉSERVE EN LIGNE ──────────────────────────────────────
   Trois ateliers, et c'est délibéré : l'Entretien (lavages, soins, reprises
   de racines, sorties signature), la Coloration, et La Transformation, la
   décoloration, rangée dans un atelier à elle depuis la nouvelle grille du
   10 octobre 2026 (« la décoloration fait partie du process de la
   coloration, ça se réserve directement », Yéman, 17 novembre 2026). Une
   création et une restauration passent par la consultation, les formations
   sont des candidatures, les mèches et les fournitures ne sont pas des
   rendez-vous. Les masques de la Vitrine (comptoir, Ma Couronne) ne comptent
   pas ici : seuls ceux du site public (`siteMasques`). */
const ATELIERS_RESERVABLES: readonly string[] = ['atl-ii-gbeji', 'atl-iii-yekpe', 'cat-transformation'];

/* LA CONSULTATION DE CHAQUE PORTE (la Maison, 17 septembre 2026) : le KÒKÒ
   Origine pour une première couronne, le KÒKÒ Suivi pour une réparation, le
   Conseil et diagnostic pour un enfant. Un identifiant disparu ne ferme
   jamais la porte : l'écran propose alors toutes les consultations. */
const CONSULTATION_PAR_PARCOURS: Readonly<Partial<Record<Besoin, string>>> = {
  creation: 'sv-koko-ori',
  reparation: 'sv-koko-sui',
  enfant: 'svc-doto-conseil',
};

const UN_JOUR_MS = 86_400_000;

type PrestationDuServeur = {
  id: string;
  name?: string;
  categoryId: string;
  durationMin?: number;
  priceMode?: PriceMode;
  hidePrice?: boolean;
  consultationAvant?: boolean;
  enabled?: boolean;
  archived?: boolean;
  /** Le maître que la prestation désigne, quand elle en désigne un. */
  master?: string;
  /** LA FENÊTRE APRÈS LA DERNIÈRE VENUE (7 novembre 2026) : GBÈJÍ™ Fidélité,
      de 4 à 6 semaines. Absent = aucune règle. */
  fenetreApresVenue?: FenetreApresVenue;
};

type CategorieDuServeur = { id: string; parentId?: string };

/** UNE PRESTATION SE RÉSERVE-T-ELLE EN LIGNE ? Active, non décochée pour le
    site, et soit une consultation, soit un geste d'un atelier réservable qui
    n'exige pas de consultation et n'est pas sur devis. */
function reservableSurLeSite(
  s: {
    id: string; categoryId: string; name?: string; priceMode?: PriceMode; hidePrice?: boolean;
    consultationAvant?: boolean; enabled?: boolean; archived?: boolean;
  },
  cats: { id: string; parentId?: string }[],
  masques: MasquesDuSite | undefined,
): boolean {
  if (s.enabled === false || s.archived) return false;
  if (masquePourLeSite(s, masques, cats)) return false;
  if (estUneConsultation(s, cats)) return true;
  if (exigeConsultation(s, cats) || priceModeOf(s) === 'devis') return false;
  const racine = racineOf(cats, s.categoryId)?.id ?? s.categoryId;
  return ATELIERS_RESERVABLES.includes(racine);
}

/* ── 2. L'AGENDA DU SERVEUR ─────────────────────────────────────────────
   Tout ce que le juge lit, mis en forme depuis les lignes que la fonction
   vient de lire en base : la branche (maîtres, fauteuils), `mnd_settings`
   (semaine, plafonds), `mnd_horaires_exceptions`, `mnd_vitrine_config`
   (masques du site, formules rapides), le catalogue et ses familles, les
   blocages, et les créneaux occupés (`creneaux_occupes`). Une valeur mal
   écrite en base se lit comme vide, jamais comme une panne. */
type AgendaDuServeur = {
  branchId: string;
  maitres: string[];
  /** Les fauteuils de la Maison. 0 = sans limite. */
  sieges: number;
  /** LES PLACES DE CHAQUE JOUR (18 novembre 2026), quand la fonction les a
      lues (`places_en_ligne_du`) : un jour absent garde `sieges`. */
  siegesDuJour?: Readonly<Record<string, number>>;
  capMaison: number;
  capMaitre: number;
  semaine: HeureDeLaSemaine[];
  exceptions: ExceptionDHoraire[];
  murs: MurPose[];
  occupes: CreneauOccupe[];
  /** Tout le catalogue, prestations éteintes comprises : le juge dit pourquoi. */
  services: PrestationDuServeur[];
  categories: CategorieDuServeur[];
  masques: MasquesDuSite;
  formules: { serviceIds: string[] }[];
};

type LignesDeLAgenda = {
  branche: { id: string; data?: unknown } | null | undefined;
  /** `mnd_settings.data` */
  reglages?: unknown;
  /** `mnd_horaires_exceptions.data` */
  exceptions?: unknown;
  /** `mnd_vitrine_config.data` */
  vitrine?: unknown;
  services?: readonly { id: string; data?: unknown }[] | null;
  categories?: readonly { id: string; data?: unknown }[] | null;
  blocages?: readonly { id?: string; data?: unknown }[] | null;
  /** Les lignes de `creneaux_occupes` : jour, maître, début, durée, lourde. */
  occupes?: readonly unknown[] | null;
  /** Les lignes de `places_en_ligne_du` (jour, places), quand la fonction
      les lit (WhatsApp, 18 novembre 2026). Absentes : `PLACES_EN_LIGNE`. */
  places?: readonly unknown[] | null;
};

function agendaDepuisLesLignes(l: LignesDeLAgenda): AgendaDuServeur | null {
  const objet = (v: unknown): Record<string, unknown> =>
    (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
  const chaine = (v: unknown): string =>
    (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
  const liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const ids = (v: unknown): string[] => liste(v).filter((x): x is string => typeof x === 'string' && x !== '');
  /* Un entier écrit en nombre ou en texte, comme le lit le verrou (0125) ;
     illisible ou négatif : 0, c'est-à-dire sans limite. */
  const entier = (v: unknown): number => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d{1,4}(\.\d+)?\s*$/.test(v) ? Number(v) : Number.NaN;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  const MODES: readonly string[] = ['fixe', 'variable', 'devis'];

  const brancheId = chaine(l.branche?.id);
  if (!l.branche || !brancheId) return null;
  const branche = objet(l.branche.data);
  const reglages = objet(l.reglages);
  const vitrine = objet(l.vitrine);
  const masques = objet(vitrine.siteMasques);

  const semaine: HeureDeLaSemaine[] = liste(reglages.hours).map(objet)
    .filter((h) => chaine(h.key) !== '')
    .map((h) => ({ key: chaine(h.key), open: chaine(h.open), close: chaine(h.close), closed: !!h.closed }));
  const exceptions: ExceptionDHoraire[] = liste(l.exceptions).map(objet)
    .filter((e) => chaine(e.date) !== '')
    .map((e) => ({
      date: chaine(e.date),
      ...(chaine(e.staffId) ? { staffId: chaine(e.staffId) } : {}),
      ...(chaine(e.open) ? { open: chaine(e.open) } : {}),
      ...(chaine(e.close) ? { close: chaine(e.close) } : {}),
      closed: !!e.closed,
    }));
  const murs: MurPose[] = (l.blocages ?? []).map((b) => objet(objet(b).data))
    .filter((b) => chaine(b.branchId) !== '' && chaine(b.date) !== '')
    .map((b) => ({
      branchId: chaine(b.branchId),
      date: chaine(b.date),
      ...(chaine(b.master) ? { master: chaine(b.master) } : {}),
      ...(chaine(b.debut) ? { debut: chaine(b.debut) } : {}),
      ...(chaine(b.fin) ? { fin: chaine(b.fin) } : {}),
    }));
  const occupes: CreneauOccupe[] = (l.occupes ?? []).map(objet)
    .filter((c) => chaine(c.jour) !== '' && /^\d{1,2}:\d{2}/.test(chaine(c.debut)))
    .map((c) => {
      const d = Number(c.duree);
      /* « lourde » : plus de 300 locks (creneaux_occupes, deux têtes chez Team, 0283). */
      return { jour: chaine(c.jour), maitre: chaine(c.maitre), debut: chaine(c.debut), duree: Number.isFinite(d) && d >= 1 ? d : 60, ...(c.lourde === true ? { lourde: true } : {}) };
    });
  /* LES PLACES DE CHAQUE JOUR (18 novembre 2026) : un jour ISO et un entier
     d'au moins 1, rien d'autre ; la base (`places_en_ligne`) les borne déjà
     aux fauteuils, et son verrou relit les mêmes. */
  const siegesDuJour: Record<string, number> = {};
  for (const r of (l.places ?? []).map(objet)) {
    const n = Number(r.places);
    if (/^\d{4}-\d{2}-\d{2}$/.test(chaine(r.jour)) && Number.isInteger(n) && n >= 1) siegesDuJour[chaine(r.jour)] = n;
  }
  const services: PrestationDuServeur[] = (l.services ?? []).map((r) => {
    const d = objet(r.data);
    const duree = Number(d.durationMin);
    const mode = chaine(d.priceMode);
    return {
      id: chaine(r.id) || chaine(d.id),
      name: chaine(d.name),
      categoryId: chaine(d.categoryId),
      ...(d.durationMin !== undefined && d.durationMin !== null && d.durationMin !== '' && Number.isFinite(duree) && duree >= 0 ? { durationMin: duree } : {}),
      ...(MODES.includes(mode) ? { priceMode: mode as PriceMode } : {}),
      ...(d.hidePrice ? { hidePrice: true } : {}),
      ...(d.consultationAvant === true ? { consultationAvant: true } : {}),
      ...(d.enabled === false ? { enabled: false } : {}),
      ...(d.archived ? { archived: true } : {}),
      ...(chaine(d.master) ? { master: chaine(d.master) } : {}),
      ...(fenetreEnJours(objet(d.fenetreApresVenue) as FenetreApresVenue)
        ? { fenetreApresVenue: { deSemaines: Number(objet(d.fenetreApresVenue).deSemaines), aSemaines: Number(objet(d.fenetreApresVenue).aSemaines) } }
        : {}),
    };
  }).filter((s) => s.id !== '');
  const categories: CategorieDuServeur[] = (l.categories ?? []).map((r) => {
    const d = objet(r.data);
    return { id: chaine(r.id), ...(chaine(d.parentId) ? { parentId: chaine(d.parentId) } : {}) };
  }).filter((c) => c.id !== '');

  return {
    branchId: brancheId,
    maitres: ids(branche.masters),
    /* LES PLACES EN LIGNE, PAS LES FAUTEUILS — 24 octobre 2026 : cet agenda
       ne juge que les portes en ligne (le site, WhatsApp), et en ligne un
       rituel ne chevauche jamais un autre (`PLACES_EN_LIGNE`). Les fauteuils
       de la branche restent au comptoir. */
    sieges: PLACES_EN_LIGNE,
    ...(Object.keys(siegesDuJour).length > 0 ? { siegesDuJour } : {}),
    capMaison: entier(reglages.maxRdvParJourMaison),
    capMaitre: entier(reglages.maxRdvParJourMaitre),
    semaine,
    exceptions,
    murs,
    occupes,
    services,
    categories,
    masques: { services: ids(masques.services), categories: ids(masques.categories) },
    formules: liste(vitrine.formulesRapides).map(objet)
      .map((f) => ({ serviceIds: ids(f.serviceIds) }))
      .filter((f) => f.serviceIds.length > 0),
  };
}

/* ── 3. LE JOUR, À L'HEURE DE COTONOU ───────────────────────────────────
   UTC+1, toute l'année. Jamais l'horloge du serveur (UTC) : entre minuit et
   une heure à Cotonou, elle croit encore être la veille. */
const jourDeCotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);

/** Le jour `n` jours après `iso` (AAAA-MM-JJ). Illisible : chaîne vide. */
function isoApresJours(iso: string, n: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) ? new Date(t + n * UN_JOUR_MS).toISOString().slice(0, 10) : '';
}

/** Combien de jours d'ici (Cotonou) à `dateIso` : 1 = demain, 0 = aujourd'hui.
    Une date qui n'existe pas (le 31 février) rend NaN. */
function joursDEcart(dateIso: string, ms: number): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || isoApresJours(dateIso, 0) !== dateIso) return Number.NaN;
  return Math.round((Date.parse(`${dateIso}T00:00:00Z`) - Date.parse(`${jourDeCotonou(ms)}T00:00:00Z`)) / UN_JOUR_MS);
}

/* LA BORNE DE LA RÉSERVATION — 6 novembre 2026 (« Le calendrier du site »,
   maquette validée, « construis »). Elle était de quatre-vingt-dix jours
   glissants : le 6 novembre, février restait hors d'atteinte. Elle est
   désormais LE DERNIER JOUR DU TROISIÈME MOIS QUI SUIT le mois de Cotonou :
   ce mois et les trois suivants, la borne de Ma Couronne. Le 6 novembre 2026,
   le 28 février 2027 ; le 1er décembre, le 31 mars ; elle avance seule chaque
   mois. Le site la lit pour dessiner son calendrier, ce juge pour refuser, et
   `pose_si_libre` (0168) porte la même, comptée à Porto-Novo. */
/** Le dernier jour qui se réserve, vu d'`aujourdhuiIso` (le jour de Cotonou,
    AAAA-MM-JJ). Illisible : chaîne vide. */
function finDeLaReservation(aujourdhuiIso: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(aujourdhuiIso ?? ''));
  if (!m) return '';
  /* Le jour zéro du quatrième mois qui suit est le dernier du troisième. */
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + 4, 0)).toISOString().slice(0, 10);
}

/** Les jours d'ici (Cotonou) à la borne : de 89 à 122 selon le mois. */
function joursDeLaFenetre(ms: number): number {
  const n = joursDEcart(finDeLaReservation(jourDeCotonou(ms)), ms);
  return Number.isFinite(n) ? n : 0;
}

/* ── 4. LE JUGE ─────────────────────────────────────────────────────────
   Les codes sont ceux que le site sait déjà dire (`creneau_*`, `prestation_*`),
   plus `consultation_requise`. */
type RefusDeLaPlace =
  | 'creneau_invalide' | 'creneau_hors_fenetre' | 'creneau_ferme'
  | 'prestation_inconnue' | 'prestation_retiree' | 'consultation_requise'
  | 'creneau_hors_ouverture' | 'creneau_plafond' | 'creneau_pris'
  | 'prestation_hors_fenetre';

/** `derniereVenue` : le jour du rendez-vous honoré le plus récent de la cliente
    avant `date` (`derniereVenueAvant`), `null` si elle n'en a aucun. LE JUGE NE
    LA LIT PAS : l'appelant la lit en base. Un geste à fenêtre
    (`fenetreApresVenue`) sans cette valeur est refusé : une cliente qu'on ne
    sait pas situer n'a pas de venue à compter. */
/** Les places en ligne d'un jour : celles lues pour ce jour, sinon celles de l'agenda. */
function siegesDe(agenda: AgendaDuServeur, iso: string): number {
  const lu = agenda.siegesDuJour?.[iso];
  return typeof lu === 'number' && Number.isInteger(lu) && lu >= 0 ? lu : agenda.sieges;
}

/** `lourde` : la tête de la nouvelle venue, plus de 300 locks (deux têtes chez Team, 18 novembre 2026 ; 300 depuis le 3 décembre 2026). Absent : une petite tête. */
type DemandeDePlace = { date: string; time: string; serviceIds: readonly string[]; derniereVenue?: string | null; lourde?: boolean };

/** La place tient : sa durée, et les maîtres LIBRES à cette heure, dans
    l'ordre de la Maison (le verrou prend le premier encore libre). */
type VerdictDeLaPlace =
  | { ok: true; dureeMin: number; maitres: string[] }
  | { ok: false; erreur: RefusDeLaPlace };

/** Une place proposée : un jour et une heure, jamais un maître. */
type PlaceDuServeur = { iso: string; heure: string };

/** Les minutes écoulées depuis minuit, à Cotonou (UTC+1, sans heure d'été). */
const minutesDeCotonou = (ms: number): number => Math.floor((((ms + 3_600_000) % UN_JOUR_MS) + UN_JOUR_MS) % UN_JOUR_MS / 60_000);

/** LA FORME ET LA FENÊTRE, avant toute lecture : un appel mal formé ne coûte
    rien à la base. Jamais après la borne (`finDeLaReservation`).

    LE JOUR MÊME, SUR LE SITE SEULEMENT (12 novembre 2026, Yéman au
    sélecteur : « Ouvrir le jour même », « Aucun délai ») : le site propose
    aujourd'hui les heures pas encore commencées à Cotonou, et `jourMeme` les
    laisse passer. Sans lui (WhatsApp, l'Assistant Maison), jamais le jour
    même : la Maison prépare la venue. */
function laPlaceEstRecevable(p: { date: string; time: string }, ms: number, jourMeme = false): RefusDeLaPlace | null {
  const m = /^(\d{2}):(\d{2})$/.exec(String(p.time ?? ''));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return 'creneau_invalide';
  const ecart = joursDEcart(String(p.date ?? ''), ms);
  if (Number.isNaN(ecart)) return 'creneau_invalide';
  const aujourdhuiPasEncoreCommence = jourMeme && ecart === 0 && Number(m[1]) * 60 + Number(m[2]) > minutesDeCotonou(ms);
  if ((ecart < 1 && !aujourdhuiPasEncoreCommence) || ecart > joursDeLaFenetre(ms)) return 'creneau_hors_fenetre';
  return null;
}

/** LES GESTES : tous connus et actifs, aucun qui exige une consultation
    (sauf la consultation elle-même), tous ouverts à la réservation en ligne. */
function lesGestesSeReservent(
  agenda: AgendaDuServeur, serviceIds: readonly string[],
  /* LA FENÊTRE (7 novembre 2026) : le jour du rendez-vous et la dernière venue
     de la cliente. Sans eux, un geste à fenêtre ne se réserve pas. */
  quand?: { date?: string; derniereVenue?: string | null },
): RefusDeLaPlace | null {
  if (serviceIds.length === 0) return 'prestation_inconnue';
  const gestes = serviceIds.map((id) => agenda.services.find((s) => s.id === id));
  const connus = gestes.filter((s): s is PrestationDuServeur => !!s && s.enabled !== false && !s.archived);
  if (connus.length !== serviceIds.length) return 'prestation_inconnue';
  const cats = agenda.categories;
  if (connus.some((s) => !estUneConsultation(s, cats) && exigeConsultation(s, cats))) return 'consultation_requise';
  if (connus.some((s) => !reservableSurLeSite(s, cats, agenda.masques))) return 'prestation_retiree';
  if (connus.some((s) => s.fenetreApresVenue && !dansLaFenetreDeVenue(s.fenetreApresVenue, quand?.date, quand?.derniereVenue))) return 'prestation_hors_fenetre';
  return null;
}

/** LES MAÎTRES À ESSAYER, comme le site (`heuresLibres`) : celui que désigne
    une prestation s'il y en a un, sinon ceux de la Maison, sinon le libellé
    vide d'une branche qui n'en déclare aucun. */
function maitresDuRituel(agenda: AgendaDuServeur, serviceIds: readonly string[]): string[] {
  /* LES SÍNSIN CHEZ TEAM (24 octobre 2026) : un SÍNSIN dans la venue, et
     c'est Team, seul. */
  if (serviceIds.some((id) => estUnSinsin(agenda.services.find((s) => s.id === id)?.name))) return [MAITRE_DES_SINSIN];
  const designes = serviceIds
    .map((id) => agenda.services.find((s) => s.id === id)?.master)
    .filter((m): m is string => !!m);
  if (designes.length > 0) return [...new Set(designes)];
  return agenda.maitres.length > 0 ? [...agenda.maitres] : [''];
}

/** LA PLACE TIENT-ELLE ? Tout ce que le site montrait, revérifié sur
    l'instantané que la fonction vient de lire. Le verrou (`pose_si_libre`)
    rejoue le plafond, les fauteuils et les maîtres sous verrou. `jourMeme` :
    le site seul (`laPlaceEstRecevable`). */
function laPlaceTient(agenda: AgendaDuServeur, p: DemandeDePlace, ms: number, jourMeme = false): VerdictDeLaPlace {
  const recevable = laPlaceEstRecevable(p, ms, jourMeme);
  if (recevable) return { ok: false, erreur: recevable };
  /* Sans semaine connue, le jour est fermé : mieux vaut un rappel qu'un
     lundi ouvert que la Maison ferme. */
  const fenetre = ouvertureDuJour(p.date, agenda.semaine, agenda.exceptions);
  if (fenetre.closed) return { ok: false, erreur: 'creneau_ferme' };
  const gestes = lesGestesSeReservent(agenda, p.serviceIds, { date: p.date, derniereVenue: p.derniereVenue });
  if (gestes) return { ok: false, erreur: gestes };

  const dureeMin = dureeDesPrestations(p.serviceIds, agenda.services);
  const debut = minutesDeHhmm(p.time);
  const fin = debut + dureeMin;
  /* LE PREMIER RENDEZ-VOUS, 08:30 (17 novembre 2026) : la liste des heures
     (`creneauxLibres`) commençait déjà à 08:30, mais ce juge, lui, acceptait
     encore 08:00 un jour ouvert à 08:00. Une page du site restée en cache,
     Ma Couronne installée ou un envoi direct passait donc. La règle se juge
     ICI, là où le rendez-vous est accepté.
     FINIR APRÈS LA FERMETURE (3 décembre 2026) : le jour même, et en
     décembre, un rituel qui commence avant la fermeture peut finir jusqu'à
     une heure après (`depassementDeLaFermeture`). */
  const finAuPlus = fenetre.closeMin + depassementDeLaFermeture(p.date, jourDeCotonou(ms));
  if (debut < Math.max(fenetre.openMin, PREMIER_RENDEZ_VOUS_MIN) || debut >= fenetre.closeMin || fin > finAuPlus) return { ok: false, erreur: 'creneau_hors_ouverture' };

  const duJour = occupesDuJour(agenda.occupes, p.date);
  /* Le plafond de la Maison : ses rendez-vous du jour, tous maîtres confondus. */
  if (agenda.capMaison > 0 && duJour.length >= agenda.capMaison) return { ok: false, erreur: 'creneau_plafond' };
  /* LES FAUTEUILS : le maître peut être libre, la Maison pleine. Un petit
     service et un seul voisin ne prennent qu'une place (20 novembre 2026). */
  const sieges = siegesDe(agenda, p.date);
  if (sieges > 0
    && placesPrises(dureeMin, duJour.filter((a) => debut < a.debutMin + a.dureeMin && fin > a.debutMin)) > sieges) {
    return { ok: false, erreur: 'creneau_pris' };
  }

  /* LES MAÎTRES LIBRES, tous, dans l'ordre : jamais le premier sans regarder. */
  const candidats = maitresDuRituel(agenda, p.serviceIds);
  const libres: string[] = [];
  /* Un maître seul à cette heure passe avant Team qui partage. */
  const partages: string[] = [];
  let plafonnes = 0;
  for (const m of candidats) {
    const siens = duJour.filter((a) => a.maitre === m);
    if (agenda.capMaitre > 0 && siens.length >= agenda.capMaitre) {
      plafonnes += 1;
      continue;
    }
    /* DEUX TÊTES CHEZ TEAM (18 novembre 2026) : un rendez-vous de Team que
       l'une des deux petites têtes rend partageable ne bloque pas ; deux au
       plus chez lui à la même heure. Un autre maître, une cliente à la fois.
       Un petit service partage aussi l'heure (20 novembre 2026). */
    const chevauchent = siens.filter((a) => debut < a.debutMin + a.dureeMin && fin > a.debutMin);
    const occupe = chevauchent.some((a) => bloqueLaVenue(m, p.lourde, a, dureeMin))
      || chevauchent.length >= DEUX_TETES_AU_PLUS
      || plagesBloquees(agenda.murs, agenda.branchId, p.date, m).some(([s, e]) => debut < e && fin > s);
    if (!occupe) (chevauchent.length === 0 ? libres : partages).push(m);
  }
  if (libres.length + partages.length === 0) return { ok: false, erreur: plafonnes === candidats.length ? 'creneau_plafond' : 'creneau_pris' };
  return { ok: true, dureeMin, maitres: [...libres, ...partages] };
}

/** LES PLACES LIBRES, de demain (à Cotonou) à l'horizon, rangées dans le
    temps : les heures que le site montrerait, jour par jour (le même
    `creneauxLibres`, maître par maître, fauteuils, plafonds et murs compris).
    Des gestes qui ne se réservent pas en ligne n'ont aucune place. */
function placesLibres(
  agenda: AgendaDuServeur, serviceIds: readonly string[], ms: number, horizonJours = 14,
  /* La dernière venue de la cliente (7 novembre 2026) : un geste à fenêtre ne
     propose que les jours qui tombent dedans. */
  derniereVenue?: string | null,
  /* Sa tête : plus de 300 locks (deux têtes chez Team, 18 novembre 2026 ; 300 depuis le 3 décembre). */
  lourde?: boolean,
): PlaceDuServeur[] {
  const sansFenetre = lesGestesSeReservent(agenda, serviceIds, { derniereVenue, date: 'avant' });
  if (sansFenetre && sansFenetre !== 'prestation_hors_fenetre') return [];
  const voulu = Math.round(Number(horizonJours));
  const n = Math.max(1, Math.min(joursDeLaFenetre(ms), Number.isFinite(voulu) && voulu > 0 ? voulu : 14));
  const durationMin = dureeDesPrestations(serviceIds, agenda.services);
  const maitres = maitresDuRituel(agenda, serviceIds);
  const aujourdhui = jourDeCotonou(ms);
  const out: PlaceDuServeur[] = [];
  for (let i = 1; i <= n; i += 1) {
    const iso = isoApresJours(aujourdhui, i);
    if (lesGestesSeReservent(agenda, serviceIds, { date: iso, derniereVenue })) continue;
    const opening = ouvertureDuJour(iso, agenda.semaine, agenda.exceptions);
    if (opening.closed) continue;
    const occupes = occupesDuJour(agenda.occupes, iso);
    const heures = new Set<string>();
    for (const master of maitres) {
      const libres = creneauxLibres({
        opening,
        durationMin,
        occupes,
        bloques: plagesBloquees(agenda.murs, agenda.branchId, iso, master),
        master,
        capMaison: agenda.capMaison,
        capMaitre: agenda.capMaitre,
        capSimultane: siegesDe(agenda, iso),
        maintenantMin: null,
        depassementMin: depassementDeLaFermeture(iso, aujourdhui),
        ...(lourde ? { lourde: true } : {}),
      });
      for (const h of libres) heures.add(h);
    }
    for (const heure of [...heures].sort()) out.push({ iso, heure });
  }
  return out;
}
/* ⟨/place-du-serveur⟩ */

/* MAISON MND AT YOUR HOME (8 décembre 2026) : src/shared/at-your-home-pur.ts, entre ses repères
   (chez elle ou à la Maison, le déplacement, le lieu dit). NE RIEN RETOUCHER ENTRE LES REPÈRES. */
/* ⟨at-your-home⟩ */
/** La prestation de déplacement, telle que le catalogue la porte (HOME·DEP). */
export const SERVICE_DEPLACEMENT_ID = 'sv-at-your-home-deplacement';
/** La catégorie de l'offre, une racine du plateau, masquée du site et de Ma Couronne. */
export const CATEGORIE_AT_YOUR_HOME_ID = 'cat-at-your-home';
/** Le nom que la directrice donne à l'offre : celui du Trône et des messages. */
export const NOM_DE_L_OFFRE = 'Maison MND at your home';
/** Le repli quand le catalogue n'est pas là. Le prix VIENT du catalogue. */
export const FRAIS_DE_DEPLACEMENT_XOF = 15000;

/** Ce que le rendez-vous porte quand la Maison vient chez elle. */
export type DomicileDuRdv = { adresse?: string; note?: string };
/** Un rendez-vous tel qu'une fonction le lit : des champs encore incertains. */
export type RdvADomicile = { domicile?: unknown; serviceIds?: unknown } | null | undefined;

const idsDuRdv = (ids: unknown): string[] =>
  Array.isArray(ids) ? ids.map((x) => String(x ?? '')).filter(Boolean) : [];
const texteDuLieu = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** CHEZ ELLE ? Le drapeau `domicile` posé (un objet, même vide), ou la
    prestation de déplacement parmi ses prestations. */
export function estADomicile(rdv: RdvADomicile): boolean {
  if (!rdv) return false;
  if (rdv.domicile && typeof rdv.domicile === 'object') return true;
  return idsDuRdv(rdv.serviceIds).includes(SERVICE_DEPLACEMENT_ID);
}

/** Les prestations avec le déplacement, une seule fois, à la fin. Idempotent. */
export const avecLeDeplacement = (serviceIds: readonly string[]): string[] =>
  serviceIds.includes(SERVICE_DEPLACEMENT_ID) ? [...serviceIds] : [...serviceIds, SERVICE_DEPLACEMENT_ID];

/** Les prestations sans le déplacement. Idempotent. */
export const sansLeDeplacement = (serviceIds: readonly string[]): string[] =>
  serviceIds.filter((id) => id !== SERVICE_DEPLACEMENT_ID);

/** Une fiche cliente telle qu'on la reçoit : la fiche du Trône ne porte pas
    (encore) d'adresse, une ligne de base peut en porter une (`address`, ou
    `adresse`). On lit sans exiger. */
export type FicheADomicile = Readonly<Record<string, unknown>> | null | undefined;

/** L'ADRESSE OÙ LA MAISON VIENT : celle du rendez-vous, sinon celle de la
    fiche (`address`, ou `adresse`) quand elle en porte une. Vide sinon. */
export function adresseDuDomicile(rdv: RdvADomicile, client?: FicheADomicile): string {
  const d = rdv?.domicile as { adresse?: unknown } | null | undefined;
  const duRdv = d && typeof d === 'object' ? texteDuLieu(d.adresse) : '';
  if (duRdv) return duRdv;
  return texteDuLieu(client?.address) || texteDuLieu(client?.adresse);
}

/** « chez elle · <adresse> », ou « chez elle » sans adresse ; vide pour un
    rendez-vous à la Maison. C'est le mot des lignes du Trône et du matin. */
export function ditLeLieu(rdv: RdvADomicile, client?: FicheADomicile): string {
  if (!estADomicile(rdv)) return '';
  const adresse = adresseDuDomicile(rdv, client);
  return adresse ? `chez elle · ${adresse}` : 'chez elle';
}
/* ⟨/at-your-home⟩ */

/* DEPUIS QUAND ? (23 décembre 2026) : src/shared/depuis-quand-pur.ts, entre ses
   repères. Les mêmes questions que sur /reserver/ et Ma Couronne, posées en
   mots par Opale : le dernier lavage, les résidus, la dernière reprise ; le
   détox proposé, la repousse de plus de huit semaines qui majore la reprise
   par la ligne du catalogue, posée par le code à la pose. */
/* ⟨depuis-quand⟩ */
export type DernierLavage = 'moins-de-6' | 'plus-de-6' | 'ne-sait-plus';
export type Residus = 'oui' | 'non' | 'ne-sait-pas';
export type DerniereReprise = 'moins-de-6' | '6-a-8' | 'plus-de-8' | 'ne-sait-plus';
/** Sur WhatsApp, Opale propose le détox en mots : sa réponse. */
export type ChoixDuDetox = 'oui' | 'non';
/** Ce qu'elle a répondu ; une question qui ne se posait pas reste absente.
    `detox` : seulement là où le détox se propose en mots (Opale). */
export type DepuisQuand = { lavage?: DernierLavage; residus?: Residus; reprise?: DerniereReprise; detox?: ChoixDuDetox };
/** Les questions qu'appellent ses gestes. */
export type QuestionsDuTemps = { lavage: boolean; reprise: boolean };

/** Au-delà de six semaines sans lavage, le détox se propose. */
export const SEMAINES_AVANT_LE_DETOX = 6;
/** Au-delà de huit semaines sans reprise, la reprise est majorée. */
export const SEMAINES_AVANT_LA_MAJORATION = 8;
/** La fiche du supplément au Catalogue (SUP·41), posée par le SQL du 23 décembre 2026. */
export const SUPPLEMENT_REPRISE_ID = 'sv-reprise-apres-8-semaines';
/** Le repli quand le catalogue n'est pas là. Le prix VIENT du catalogue. */
export const SUPPLEMENT_REPRISE_XOF = 10000;
/** Le détox de la Maison (PLT·20·C), celui que la page propose d'abord. */
export const DETOX_ID = 'sv-plt-20-c';

export const CHOIX_DU_LAVAGE: readonly (readonly [DernierLavage, string])[] = [
  ['moins-de-6', 'Moins de 6 semaines'],
  ['plus-de-6', 'Plus de 6 semaines'],
  ['ne-sait-plus', 'Je ne sais plus'],
];
export const CHOIX_DES_RESIDUS: readonly (readonly [Residus, string])[] = [
  ['oui', 'Oui'],
  ['non', 'Non'],
  ['ne-sait-pas', 'Je ne sais pas'],
];
export const CHOIX_DE_LA_REPRISE: readonly (readonly [DerniereReprise, string])[] = [
  ['moins-de-6', 'Moins de 6 semaines'],
  ['6-a-8', '6 à 8 semaines'],
  ['plus-de-8', 'Plus de 8 semaines'],
  ['ne-sait-plus', 'Je ne sais plus'],
];

/** Un geste tel que la page ou le serveur le tient : son identifiant, son nom. */
export type GesteNomme = { id: string; name?: string | null };

/** Le nom à plat : sans accent, en minuscules, ɔ lu comme o, pour que
    « KLƆKLƆ™ » et « SÍNSIN™ » se reconnaissent d'un clavier à l'autre. */
const nomAPlat = (nom: unknown): string =>
  String(nom ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ɔƆ]/g, 'o').replace(/[ɛƐ]/g, 'e').toLowerCase();

const estPourLesEnfants = (n: string): boolean => /\bkids?\b/.test(n);

/** Un lavage : KLƆKLƆ™, ou « lavage » dans le nom (le Rituel Express en porte un). Jamais Kids. */
export function estUnLavage(s: GesteNomme): boolean {
  const n = nomAPlat(s.name);
  return !estPourLesEnfants(n) && /kloklo|lavage/.test(n);
}
/** Une reprise : SÍNSIN™, ou « reprise » dans le nom. Jamais Kids, jamais le supplément lui-même. */
export function estUneReprise(s: GesteNomme): boolean {
  if (s.id === SUPPLEMENT_REPRISE_ID) return false;
  const n = nomAPlat(s.name);
  return !estPourLesEnfants(n) && /sinsin|reprise/.test(n);
}
/** Un détox : WÈWÈ™, ou « détox » dans le nom. */
export function estUnDetox(s: GesteNomme): boolean {
  return /wewe|detox/.test(nomAPlat(s.name));
}

/** LE DÉTOX À PROPOSER parmi les gestes que cette porte offre : celui de la
    Maison (PLT·20·C) s'il s'y réserve ; sinon un détox de la Maison, seul
    d'abord, avec un autre soin ensuite (le 2 en 1) ; en dernier celui qui
    demande d'apporter son produit ; sinon rien, et la page dit que la Maison
    le proposera au fauteuil. */
export function detoxAProposer<S extends GesteNomme>(offerts: readonly S[]): S | null {
  const sien = offerts.find((s) => s.id === DETOX_ID);
  if (sien) return sien;
  const tous = offerts.filter(estUnDetox);
  const sansProduit = tous.filter((s) => !/produit|apport/.test(nomAPlat(s.name)));
  const seul = sansProduit.find((s) => !/2 en 1|\+/.test(nomAPlat(s.name)));
  return seul ?? sansProduit[0] ?? tous[0] ?? null;
}

/** Les questions qu'appellent les gestes choisis. */
export const questionsAPoser = (choisis: readonly GesteNomme[]): QuestionsDuTemps => ({
  lavage: choisis.some(estUnLavage),
  reprise: choisis.some(estUneReprise),
});

/** Ce que la page a envoyé, relu sans rien croire : trois mots parmi les
    valeurs connues, rien d'autre. */
export function lectureDuDepuisQuand(x: unknown): DepuisQuand {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const d = x as Record<string, unknown>;
  const out: DepuisQuand = {};
  const lavage = CHOIX_DU_LAVAGE.find(([v]) => v === d.lavage)?.[0];
  const residus = CHOIX_DES_RESIDUS.find(([v]) => v === d.residus)?.[0];
  const reprise = CHOIX_DE_LA_REPRISE.find(([v]) => v === d.reprise)?.[0];
  if (lavage) out.lavage = lavage;
  if (residus) out.residus = residus;
  if (reprise) out.reprise = reprise;
  if (d.detox === 'oui' || d.detox === 'non') out.detox = d.detox;
  return out;
}

/** LES QUESTIONS EN MOTS, pour qui les pose dans une conversation (Opale) :
    seulement celles qui manquent encore, dans l'ordre où la Maison les pose.
    Vide quand tout est répondu. */
export function questionsEnMots(q: QuestionsDuTemps, d: DepuisQuand): string[] {
  const out: string[] = [];
  if (q.lavage && !d.lavage) out.push(`de quand date son dernier lavage (moins ou plus de ${SEMAINES_AVANT_LE_DETOX} semaines)`);
  if (q.lavage && !d.residus) out.push('si elle sent des résidus dans ses locks');
  if (q.reprise && !d.reprise) out.push(`de quand date sa dernière reprise de racines (moins de ${SEMAINES_AVANT_LE_DETOX} semaines, ${SEMAINES_AVANT_LE_DETOX} à ${SEMAINES_AVANT_LA_MAJORATION}, ou plus de ${SEMAINES_AVANT_LA_MAJORATION})`);
  return out;
}

/** Les questions posées ont-elles toutes leur réponse ? Sans question, oui. */
export const depuisQuandRepondu = (q: QuestionsDuTemps, d: DepuisQuand): boolean =>
  (!q.lavage || (!!d.lavage && !!d.residus)) && (!q.reprise || !!d.reprise);

/** Le détox se conseille : plus de six semaines sans lavage, ou des résidus. */
export const detoxConseille = (d: DepuisQuand): boolean => d.lavage === 'plus-de-6' || d.residus === 'oui';

/** La reprise se majore : une reprise choisie, et plus de huit semaines depuis la dernière. */
export const majorationDeLaReprise = (avecReprise: boolean, d: DepuisQuand): boolean =>
  avecReprise && d.reprise === 'plus-de-8';

/** Le supplément est-il au catalogue, vivant, avec un prix ? Sans lui, rien ne se pose. */
export function supplementAuCatalogue(catalogue: readonly { id: string; data?: { archived?: boolean; enabled?: boolean; priceXof?: number } | null }[]): boolean {
  const s = catalogue.find((x) => x.id === SUPPLEMENT_REPRISE_ID)?.data;
  return !!s && s.archived !== true && Number(s.priceXof ?? 0) > 0;
}

/** Les gestes SANS le supplément (ce que la page envoie ne compte jamais),
    puis AVEC lui, une seule fois, à la fin, quand la reprise se majore. */
export function gestesAvecLeSupplement(serviceIds: readonly string[], majore: boolean): string[] {
  const sans = serviceIds.filter((id) => id !== SUPPLEMENT_REPRISE_ID);
  return majore ? [...sans, SUPPLEMENT_REPRISE_ID] : sans;
}

/** Ce qu'elle a dit, en lignes [question, réponse] pour le Trône (« Ses
    réponses sur le site »). Une question qui ne se posait pas n'écrit rien ;
    le détox se dit quand il était conseillé ; la reprise majorée le dit. */
export function ceQuElleADit(o: { questions: QuestionsDuTemps; dit: DepuisQuand; detoxPris: boolean; majore: boolean }): [string, string][] {
  const out: [string, string][] = [];
  const mot = <V extends string>(choix: readonly (readonly [V, string])[], v: V | undefined): string => choix.find(([x]) => x === v)?.[1] ?? '';
  if (o.questions.lavage) {
    const lavage = mot(CHOIX_DU_LAVAGE, o.dit.lavage);
    const residus = mot(CHOIX_DES_RESIDUS, o.dit.residus);
    if (lavage) out.push(['Dernier lavage', lavage]);
    if (residus) out.push(['Résidus', residus]);
    if (detoxConseille(o.dit)) out.push(['Détox', o.detoxPris ? 'Conseillé, ajouté' : 'Conseillé, pas ajouté']);
  }
  if (o.questions.reprise) {
    const reprise = mot(CHOIX_DE_LA_REPRISE, o.dit.reprise);
    if (reprise) out.push(['Dernière reprise', `${reprise}${o.majore ? ' · reprise majorée' : ''}`]);
  }
  return out;
}

/** Les mêmes lignes en une phrase, pour la note du rendez-vous et le fil :
    « Dernier lavage : plus de 6 semaines · Résidus : oui · Détox : conseillé,
    ajouté ». Vide sans réponse. */
export const noteDuTemps = (lignes: readonly (readonly [string, string])[]): string =>
  lignes.map(([q, r]) => `${q} : ${r.charAt(0).toLowerCase()}${r.slice(1)}`).join(' · ');
/* ⟨/depuis-quand⟩ */

/* À REPROGRAMMER (19 novembre 2026) : src/shared/a-reprogrammer-pur.ts, entre ses repères. */
/* ⟨a-reprogrammer⟩ */
/** Qui l'a mis à reprogrammer : Opale (elle a prévenu), la cliente (« Changer
    l'heure »), le Trône (l'équipe, au téléphone). */
export type ParQuiLeReport = 'opale' | 'cliente' | 'trone';

/** Ce que les règles lisent d'un rendez-vous, sans rien croire. */
export type MarquesDuReport = {
  status?: unknown;
  aReprogrammerDepuis?: unknown;
  aReprogrammerPar?: unknown;
  placesProposees?: unknown;
  relanceDuReportLe?: unknown;
  /** La dernière relance (le modèle du 7e jour) et son « Plus tard ». */
  derniereRelanceDuReportLe?: unknown;
  refusDuReportLe?: unknown;
};

const ecritLe = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;

/** Ni confirmé ni annulé : sa place est rendue, il attend sa nouvelle date. */
export function estAReprogrammer(a: MarquesDuReport | null | undefined): boolean {
  return !!a && a.status === 'annulé' && ecritLe(a.aReprogrammerDepuis);
}

/** Ce que le report écrit. La date, l'heure, les soins, le maître et
    l'acompte restent : ils disent ce qu'il faut reposer. */
export function marquesDuReport(maintenantMs: number, par: ParQuiLeReport): {
  status: 'annulé'; aReprogrammerDepuis: string; aReprogrammerPar: ParQuiLeReport;
} {
  return { status: 'annulé', aReprogrammerDepuis: new Date(maintenantMs).toISOString(), aReprogrammerPar: par };
}

/** Les marques que la reprise (une nouvelle date) efface. */
export const CLES_DU_REPORT: readonly string[] = ['aReprogrammerDepuis', 'aReprogrammerPar', 'placesProposees', 'relanceDuReportLe', 'derniereRelanceDuReportLe', 'refusDuReportLe'];

/** Le rendez-vous sans ses marques de report (pour une écriture). */
export function sansLeReport<T extends Record<string, unknown>>(a: T): T {
  const copie: Record<string, unknown> = { ...a };
  for (const k of CLES_DU_REPORT) delete copie[k];
  return copie as T;
}

/** La relance part vers la 23e heure après son dernier message. */
export const RELANCE_DU_REPORT_APRES_MS = 23 * 3_600_000;
/** LA DERNIÈRE RELANCE (20 novembre 2026, Yéman : « une dernière relance sept
    jours plus tard… sans embêter le client ») : le 7e jour, le matin, par un
    modèle Meta en deux temps (« Voir des dates », « Plus tard »), une fois. */
export const DERNIERE_RELANCE_DU_REPORT_APRES_MS = 7 * 86_400_000;
export const DERNIERE_RELANCE_DE_MIN = 10 * 60;
export const DERNIERE_RELANCE_A_MIN = 12 * 60;
/** Le modèle Meta de la dernière relance : {{1}} l'appel, deux réponses rapides. */
export const MODELE_DE_LA_DERNIERE_RELANCE = 'rdv_a_reprogrammer';
/** L'équipe : 48 heures après la dernière relance, ou au 9e jour quand elle
    n'a pas pu partir. Jamais annulé tout seul. */
export const EQUIPE_APRES_LA_DERNIERE_MS = 48 * 3_600_000;
export const EQUIPE_DU_REPORT_APRES_MS = 9 * 86_400_000;
/** WhatsApp ferme une conversation 24 h après son dernier message. */
export const FENETRE_DU_REPORT_MS = 24 * 3_600_000;
/** On ne relance pas dans le dernier quart d'heure de la fenêtre. */
export const MARGE_DU_REPORT_MS = 15 * 60_000;
/** Jamais moins de six heures après ce qu'elle a écrit. */
export const RELANCE_DU_REPORT_AU_PLUS_TOT_MS = 6 * 3_600_000;
/** De 8 h à 21 h, à Cotonou. */
export const RELANCE_DU_REPORT_DE_MIN = 8 * 60;
export const RELANCE_DU_REPORT_A_MIN = 21 * 60;

/** Les minutes du jour à Cotonou (UTC+1, sans heure d'été). */
const minutesACotonouDuReport = (ms: number): number => {
  const d = new Date(ms + 3_600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

export type EtatDuReport = 'attend' | 'relancee' | 'derniere' | 'plus-tard' | 'equipe';

/** Où en est le report : il attend son choix, il a été relancé (le
    lendemain, puis la dernière relance du 7e jour), elle a dit « Plus tard »,
    ou il est à l'équipe (48 heures après la dernière relance, ou au 9e jour).
    `null` : pas à reprogrammer. */
export function etatDuReport(a: MarquesDuReport | null | undefined, maintenantMs: number): EtatDuReport | null {
  if (!estAReprogrammer(a)) return null;
  if (ecritLe(a!.refusDuReportLe)) return 'plus-tard';
  const depuis = Date.parse(String(a!.aReprogrammerDepuis));
  const derniere = Date.parse(String(a!.derniereRelanceDuReportLe ?? ''));
  if (Number.isFinite(derniere) && maintenantMs - derniere >= EQUIPE_APRES_LA_DERNIERE_MS) return 'equipe';
  if (Number.isFinite(depuis) && maintenantMs - depuis >= EQUIPE_DU_REPORT_APRES_MS) return 'equipe';
  if (Number.isFinite(derniere)) return 'derniere';
  return ecritLe(a!.relanceDuReportLe) ? 'relancee' : 'attend';
}

/** LA DERNIÈRE RELANCE EST-ELLE DUE ? Le 7e jour après le report, entre 10 h
    et 12 h à Cotonou, une fois ; jamais si elle a dit « Plus tard », ni si
    elle a écrit dans les dernières 24 heures (la conversation vit : Opale y
    répond). Le « stop » de sa fiche se juge à côté. */
export function derniereRelanceDuReportDue(o: {
  a: MarquesDuReport; dernierEntrantMs: number | null; maintenantMs: number;
}): boolean {
  if (!estAReprogrammer(o.a) || ecritLe(o.a.derniereRelanceDuReportLe) || ecritLe(o.a.refusDuReportLe)) return false;
  const depuis = Date.parse(String(o.a.aReprogrammerDepuis));
  if (!Number.isFinite(depuis) || o.maintenantMs - depuis < DERNIERE_RELANCE_DU_REPORT_APRES_MS) return false;
  if (o.dernierEntrantMs !== null && o.maintenantMs - o.dernierEntrantMs < FENETRE_DU_REPORT_MS) return false;
  const m = minutesACotonouDuReport(o.maintenantMs);
  return m >= DERNIERE_RELANCE_DE_MIN && m < DERNIERE_RELANCE_A_MIN;
}

/** Les deux réponses du modèle : « Voir des dates », « Plus tard ». */
export type GesteDuReport = 'dates' | 'plus-tard';
export const idDuBoutonDuReport = (geste: GesteDuReport, rdvId: string): string => `MND:report|${geste}|${rdvId}`.slice(0, 256);
export function lisLeBoutonDuReport(id: unknown): { geste: GesteDuReport; rdv: string } | null {
  if (typeof id !== 'string') return null;
  const m = /^MND:report\|(dates|plus-tard)\|([A-Za-z0-9_.:-]{1,160})$/.exec(id);
  return m ? { geste: m[1] as GesteDuReport, rdv: m[2] } : null;
}

/** Le texte du modèle, tel que Meta l'approuve ({{1}} l'appel). Il ne finit
    pas par une variable. */
export const texteDeLaDerniereRelance = (appel: string): string =>
  `Bonjour ${appel}, votre rendez-vous vous attend toujours à la Maison MND. Souhaitez-vous que nous vous proposions de nouvelles dates ?`;

/** L'INSTANT DE LA RELANCE : 23 h après ce qu'elle a écrit en dernier (ou
    après le report, s'il est plus récent), avant la fin de la fenêtre de
    WhatsApp ; tombée la nuit, ramenée à 20 h 55. Trop près de ce qu'elle a
    écrit (moins de six heures) : pas de relance, l'équipe verra. */
export function momentDeLaRelanceDuReport(depuisMs: number, dernierEntrantMs: number): number | null {
  const base = Math.max(depuisMs, dernierEntrantMs);
  const fermeture = dernierEntrantMs + FENETRE_DU_REPORT_MS;
  let c = Math.min(base + RELANCE_DU_REPORT_APRES_MS, fermeture - MARGE_DU_REPORT_MS);
  const m = minutesACotonouDuReport(c);
  const soir = RELANCE_DU_REPORT_A_MIN - 5;
  if (m >= RELANCE_DU_REPORT_A_MIN) c -= (m - soir) * 60_000;
  else if (m < RELANCE_DU_REPORT_DE_MIN) c -= (m + 24 * 60 - soir) * 60_000;
  return c - base >= RELANCE_DU_REPORT_AU_PLUS_TOT_MS ? c : null;
}

/** LA RELANCE EST-ELLE DUE ? Une fois, au moment dit, de jour, la fenêtre
    encore ouverte. Sans message d'elle, pas de fenêtre : pas de boutons. */
export function relanceDuReportDue(o: {
  a: MarquesDuReport; dernierEntrantMs: number | null; maintenantMs: number;
}): boolean {
  if (!estAReprogrammer(o.a) || ecritLe(o.a.relanceDuReportLe) || o.dernierEntrantMs === null) return false;
  const depuis = Date.parse(String(o.a.aReprogrammerDepuis));
  if (!Number.isFinite(depuis)) return false;
  if (o.maintenantMs >= o.dernierEntrantMs + FENETRE_DU_REPORT_MS - MARGE_DU_REPORT_MS) return false;
  const quand = momentDeLaRelanceDuReport(depuis, o.dernierEntrantMs);
  if (quand === null || o.maintenantMs < quand) return false;
  const m = minutesACotonouDuReport(o.maintenantMs);
  return m >= RELANCE_DU_REPORT_DE_MIN && m < RELANCE_DU_REPORT_A_MIN;
}

/* ── LES BOUTONS ──────────────────────────────────────────────────────── */

/** Une place : un jour (AAAA-MM-JJ) et une heure (HH:MM). */
export type PlaceDuReport = { iso: string; heure: string };

const JOURS_COURTS_DU_REPORT = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
const MOIS_COURTS_DU_REPORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const ISO_DU_REPORT = /^(\d{4})-(\d{2})-(\d{2})$/;
const HEURE_DU_REPORT = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Lundi = 0 … dimanche = 6. */
export function rangDuJourDuReport(iso: string): number {
  const m = ISO_DU_REPORT.exec(iso);
  if (!m) return -1;
  return (new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay() + 6) % 7;
}

/** « 18 h », « 8 h 30 ». */
export function heureDuReportDite(heure: string): string {
  const m = HEURE_DU_REPORT.exec(heure);
  if (!m) return heure;
  return `${Number(m[1])} h${m[2] === '00' ? '' : ` ${m[2]}`}`;
}

/** LE TITRE D'UN BOUTON : « Ven. 20 nov., 18 h » ; vingt signes au plus (la
    limite de WhatsApp), sinon « Mer. 30/09, 10 h 30 ». */
export function titreDuBoutonDePlace(p: PlaceDuReport): string {
  const m = ISO_DU_REPORT.exec(p.iso);
  if (!m) return heureDuReportDite(p.heure).slice(0, 20);
  const jour = JOURS_COURTS_DU_REPORT[rangDuJourDuReport(p.iso)] ?? '';
  const long = `${jour} ${Number(m[3])} ${MOIS_COURTS_DU_REPORT[Number(m[2]) - 1]}, ${heureDuReportDite(p.heure)}`;
  if (long.length <= 20) return long;
  return `${jour} ${m[3]}/${m[2]}, ${heureDuReportDite(p.heure)}`.slice(0, 20);
}

/** L'IDENTIFIANT D'UN BOUTON : « MND:place|r:<rendez-vous>|AAAA-MM-JJ|HH:MM »
    pour un rendez-vous à reposer, « MND:place|n:<fiche ou nouvelle>|… » pour
    une première réservation. « MND: » : la réception le confie à Opale
    (l'automate ne lit que ces boutons-là). */
export function idDuBoutonDePlace(cible: { rdv: string } | { pour: string }, p: PlaceDuReport): string {
  const qui = 'rdv' in cible ? `r:${cible.rdv}` : `n:${cible.pour}`;
  return `MND:place|${qui}|${p.iso}|${p.heure}`.slice(0, 256);
}

export type BoutonDePlaceLu = { rdv: string; pour?: undefined; place: PlaceDuReport } | { pour: string; rdv?: undefined; place: PlaceDuReport };

/** Le bouton touché, relu sans rien croire. */
export function lisLeBoutonDePlace(id: unknown): BoutonDePlaceLu | null {
  if (typeof id !== 'string') return null;
  const m = /^MND:place\|([rn]):([A-Za-z0-9_.:-]{1,160})\|(\d{4}-\d{2}-\d{2})\|(\d{2}:\d{2})$/.exec(id);
  if (!m || !ISO_DU_REPORT.test(m[3]) || !HEURE_DU_REPORT.test(m[4])) return null;
  const place = { iso: m[3], heure: m[4] };
  return m[1] === 'r' ? { rdv: m[2], place } : { pour: m[2], place };
}

/** La clé d'une place, pour se souvenir de celles déjà proposées. */
export const cleDeLaPlaceDuReport = (p: PlaceDuReport): string => `${p.iso} ${p.heure}`;

/** Les places déjà proposées, relues. */
export function placesDejaProposees(a: MarquesDuReport | null | undefined): string[] {
  const l = a?.placesProposees;
  return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(x)).slice(-30) : [];
}

/* ── LES TROIS PLACES, CHOISIES POUR ELLE ─────────────────────────────── */

/** Ses habitudes : les jours qui reviennent (lundi = 0) et son heure (médiane). */
export type HabitudesDuReport = { jours: number[]; minutes: number | null };

const minutesDuReport = (heure: string): number => {
  const m = HEURE_DU_REPORT.exec(heure);
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN;
};

/** Ses venues passées (honorées) disent ses habitudes : un jour qui revient
    au moins deux fois, son heure médiane. Une seule venue ne fait pas une
    habitude de jour. */
export function habitudesDuReport(venues: readonly { date?: unknown; time?: unknown }[]): HabitudesDuReport {
  const compte = new Map<number, number>();
  const minutes: number[] = [];
  for (const v of venues) {
    const iso = typeof v.date === 'string' ? v.date : '';
    const r = rangDuJourDuReport(iso);
    if (r < 0) continue;
    compte.set(r, (compte.get(r) ?? 0) + 1);
    const m = minutesDuReport(typeof v.time === 'string' ? v.time : '');
    if (Number.isFinite(m)) minutes.push(m);
  }
  const max = Math.max(0, ...compte.values());
  const jours = max >= 2 ? [...compte.entries()].filter(([, n]) => n === max).map(([r]) => r).sort() : [];
  minutes.sort((a, b) => a - b);
  return { jours, minutes: minutes.length ? minutes[Math.floor((minutes.length - 1) / 2)] : null };
}

export type MomentDuReport = 'matin' | 'apres-midi' | 'soir';
export const momentDuReport = (heure: string): MomentDuReport => {
  const m = minutesDuReport(heure);
  return m < 12 * 60 ? 'matin' : m < 17 * 60 ? 'apres-midi' : 'soir';
};

const JOURS_LONGS_DU_REPORT = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MOMENTS_DITS_DU_REPORT: Record<MomentDuReport, string> = { matin: 'matin', 'apres-midi': 'après-midi', soir: 'soir' };

/** « du samedi matin », « du samedi », ou rien : ce que la relance peut dire
    de ses habitudes, sans jamais inventer. */
export function habitudesDites(h: HabitudesDuReport): string {
  if (h.jours.length !== 1) return '';
  const jour = JOURS_LONGS_DU_REPORT[h.jours[0]];
  if (h.minutes === null) return `du ${jour}`;
  const heure = `${String(Math.floor(h.minutes / 60)).padStart(2, '0')}:${String(h.minutes % 60).padStart(2, '0')}`;
  return `du ${jour} ${MOMENTS_DITS_DU_REPORT[momentDuReport(heure)]}`;
}

const joursEntreDuReport = (a: string, b: string): number => {
  const x = ISO_DU_REPORT.exec(a);
  const y = ISO_DU_REPORT.exec(b);
  if (!x || !y) return 0;
  return Math.round((Date.UTC(+y[1], +y[2] - 1, +y[3]) - Date.UTC(+x[1], +x[2] - 1, +x[3])) / 86_400_000);
};

/** TROIS PLACES, CHOISIES POUR ELLE : jamais une déjà proposée ; d'abord le
    jour ou le moment qu'elle a dits, puis ses habitudes (son jour, son
    heure), puis la date perdue, au plus près ; trois jours différents quand
    c'est possible ; rendues dans l'ordre du temps. */
export function troisPlacesDuReport(candidats: readonly PlaceDuReport[], o: {
  deja?: readonly string[];
  perdue?: PlaceDuReport;
  habitudes?: HabitudesDuReport;
  souhait?: { jour?: string; moment?: MomentDuReport };
  combien?: number;
} = {}): PlaceDuReport[] {
  const deja = new Set(o.deja ?? []);
  const vues = new Set<string>();
  const libres = candidats.filter((p) => {
    const k = cleDeLaPlaceDuReport(p);
    if (deja.has(k) || vues.has(k) || !ISO_DU_REPORT.test(p.iso) || !HEURE_DU_REPORT.test(p.heure)) return false;
    vues.add(k);
    return true;
  });
  const note = (p: PlaceDuReport): number => {
    let s = 0;
    if (o.souhait?.jour && p.iso === o.souhait.jour) s += 60;
    if (o.souhait?.moment && momentDuReport(p.heure) === o.souhait.moment) s += 40;
    if (o.habitudes?.jours.includes(rangDuJourDuReport(p.iso))) s += 25;
    if (o.habitudes && o.habitudes.minutes !== null) s -= Math.min(20, Math.abs(minutesDuReport(p.heure) - o.habitudes.minutes) / 30);
    if (o.perdue) s -= Math.min(30, Math.abs(joursEntreDuReport(o.perdue.iso, p.iso)) * 2);
    return s;
  };
  const tries = libres
    .map((p, i) => ({ p, s: note(p), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i);
  const n = Math.max(1, Math.min(3, o.combien ?? 3));
  const choisies: PlaceDuReport[] = [];
  const jours = new Set<string>();
  for (const { p } of tries) {
    if (choisies.length >= n) break;
    if (jours.has(p.iso)) continue;
    choisies.push(p);
    jours.add(p.iso);
  }
  for (const { p } of tries) {
    if (choisies.length >= n) break;
    if (!choisies.includes(p)) choisies.push(p);
  }
  return choisies.sort((a, b) => cleDeLaPlaceDuReport(a).localeCompare(cleDeLaPlaceDuReport(b)));
}

/* ── ELLE NE REPART JAMAIS SANS RENDEZ-VOUS ────────────────────────────── */

/** Ce que sa demande donne : son heure ; une place libre un peu plus tard,
    où elle vient à SON heure (« venez dès 17 h 45 ») ; des places dans
    l'heure, avant ou après la sienne ; une place dans l'heure, au-delà des
    fauteuils, chez une personne qui peut la recevoir ; ou rien (un jour
    fermé, hors des heures, ou aucune personne possible), et alors les places
    les plus proches. */
export type SuiteDeSaDemande =
  | { genre: 'son-heure'; heure: string; maitres: string[] }
  | { genre: 'des-que-libre'; heure: string; arrivee: string; maitres: string[] }
  | { genre: 'dans-l-heure'; heures: string[] }
  | { genre: 'au-dela'; heure: string; maitre: string }
  | { genre: 'aucune' };

/** Les heures voisines, au plus une heure avant ou après la sienne. */
export const DANS_L_HEURE_MIN = 60;
/** LA DERNIÈRE MINUTE (3 décembre 2026) : les voisines se cherchent de quart
    d'heure en quart d'heure, AVANT comme après (avant, 30 et 60 minutes
    après seulement : 18 h n'était jamais essayé pour 17 h 45). */
export const PAS_DES_VOISINES_MIN = 15;
/** ELLE ARRIVE UN PEU AVANT UNE PLACE LIBRE (3 décembre 2026, Yéman : « jusqu'à
    30 min avant », « et lui dire qu'on commencera son service dès que le
    salon est disponible ») : le rendez-vous se pose à la place libre, elle
    vient à l'heure qu'elle a dite. */
export const ARRIVEE_AVANT_MIN = 30;
const hhmmDuReport = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** LA SUITE DE SA DEMANDE. Les juges sont donnés : `libre(heure)` rend les
    maîtres qui la tiennent selon les règles (fauteuils, deux têtes chez
    Team) ; `auDela(heure)` le maître qui peut la tenir au-delà des fauteuils
    (jamais deux têtes lourdes chez Team), ou `null`. Les voisines rendues
    vont de la plus proche à la plus lointaine ; à égale distance, la plus
    tardive d'abord (une heure dite est souvent la plus tôt qu'elle puisse). */
export function suiteDeSaDemande(heure: string, juges: {
  libre: (heure: string) => readonly string[];
  auDela: (heure: string) => string | null;
}): SuiteDeSaDemande {
  const m0 = minutesDuReport(heure);
  if (!Number.isFinite(m0)) return { genre: 'aucune' };
  const ici = juges.libre(heure);
  if (ici.length > 0) return { genre: 'son-heure', heure, maitres: [...ici] };
  const dans = (m: number): boolean => m >= 0 && m < 24 * 60;
  /* Les quarts d'heure ronds, après et avant la sienne (17 h 55 trouve 18 h). */
  const apres: number[] = [];
  for (let m = Math.floor(m0 / PAS_DES_VOISINES_MIN) * PAS_DES_VOISINES_MIN + PAS_DES_VOISINES_MIN; m - m0 <= DANS_L_HEURE_MIN; m += PAS_DES_VOISINES_MIN) if (dans(m)) apres.push(m);
  const avant: number[] = [];
  for (let m = Math.ceil(m0 / PAS_DES_VOISINES_MIN) * PAS_DES_VOISINES_MIN - PAS_DES_VOISINES_MIN; m0 - m <= DANS_L_HEURE_MIN; m -= PAS_DES_VOISINES_MIN) if (dans(m)) avant.push(m);
  for (const m of apres) {
    if (m - m0 > ARRIVEE_AVANT_MIN) break;
    const h = hhmmDuReport(m);
    const maitres = juges.libre(h);
    if (maitres.length > 0) return { genre: 'des-que-libre', heure: h, arrivee: heure, maitres: [...maitres] };
  }
  const voisines = [...apres.filter((m) => m - m0 > ARRIVEE_AVANT_MIN), ...avant]
    .sort((a, b) => Math.abs(a - m0) - Math.abs(b - m0) || b - a);
  const heures: string[] = [];
  for (const m of voisines) {
    if (heures.length >= 3) break;
    const h = hhmmDuReport(m);
    if (juges.libre(h).length > 0) heures.push(h);
  }
  if (heures.length > 0) return { genre: 'dans-l-heure', heures };
  for (const m of [m0, ...apres]) {
    const h = hhmmDuReport(m);
    const maitre = juges.auDela(h);
    if (maitre !== null) return { genre: 'au-dela', heure: h, maitre };
  }
  return { genre: 'aucune' };
}

/** POURQUOI SON HEURE NE TIENT PAS, EN MOTS — 3 décembre 2026, carte D-4 :
    jamais « ne peut pas » sans la raison ni la plus proche (« la Maison ferme
    à 20 h 30 et le rituel dure 2 h 20 : la dernière heure possible est 18 h »).
    Les codes sont ceux du juge du serveur ; `fermeture` et `ouverture` en
    HH:MM, `dureeMin` la durée du rituel, `depassementMin` ce qu'il peut finir
    après la fermeture, `delaiMin` l'avance du jour même. */
export function raisonDuRefusDite(erreur: string, o: {
  fermeture?: string; ouverture?: string; dureeMin?: number; depassementMin?: number; jourMeme?: boolean; delaiMin?: number;
} = {}): string {
  const dureeDite = (m: number): string => {
    const h = Math.floor(m / 60), r = m % 60;
    return h === 0 ? `${r} min` : r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')}`;
  };
  switch (erreur) {
    case 'creneau_hors_ouverture': {
      const fin = o.fermeture && HEURE_DU_REPORT.test(o.fermeture) ? minutesDuReport(o.fermeture) : Number.NaN;
      if (Number.isFinite(fin) && o.dureeMin && o.dureeMin > 0) {
        const derniere = Math.floor((fin + Math.max(0, o.depassementMin ?? 0) - o.dureeMin) / PAS_DES_VOISINES_MIN) * PAS_DES_VOISINES_MIN;
        const dite = derniere >= 0 && derniere < 24 * 60 ? heureDuReportDite(hhmmDuReport(derniere)) : '';
        return `la Maison ferme à ${heureDuReportDite(o.fermeture!)} et le rituel dure ${dureeDite(o.dureeMin)}${dite ? ` : la dernière heure possible ce jour-là est ${dite}` : ''}`;
      }
      return o.ouverture && HEURE_DU_REPORT.test(o.ouverture) ? `la Maison ouvre à ${heureDuReportDite(o.ouverture)} et reçoit à partir de 8 h 30` : 'cette heure est hors des heures de la Maison';
    }
    case 'creneau_hors_fenetre': return o.jourMeme ? `il faut ${dureeDite(o.delaiMin ?? 30)} à la Maison pour préparer la venue` : 'ce jour ne se réserve pas ici';
    case 'creneau_ferme': return 'la Maison est fermée ce jour-là';
    case 'creneau_plafond': return 'la Maison est complète ce jour-là';
    case 'creneau_pris': return 'la Maison reçoit déjà à cette heure';
    default: return 'cette heure ne se réserve pas';
  }
}

/** La ligne de la Maison quand elle est pleine : la cliente est prévenue, le
    rendez-vous reste confirmé. */
export const MOT_DE_LA_MAISON_PLEINE = 'La Maison MND sera un peu pleine à ce moment-là ; nous vous recevons avec plaisir.';
/** La note pour l'équipe sur un rendez-vous posé au-delà des fauteuils. */
export const NOTE_AU_DELA_DES_FAUTEUILS = 'Posé au-delà des fauteuils : la Maison est pleine à cette heure, à organiser';
/* ⟨/a-reprogrammer⟩ */

/* LES MODÈLES CHEZ META (20 novembre 2026, la dernière relance) : src/shared/modeles-meta-pur.ts, entre ses repères. */
/* ⟨modeles-meta⟩ */
/** L'état d'un modèle dans les mots de la Maison. « À déposer » : rien n'en est su. */
export type EtatDuModeleMeta = 'a-deposer' | 'depose' | 'approuve' | 'refuse';
export const ETATS_DU_MODELE: readonly EtatDuModeleMeta[] = ['a-deposer', 'depose', 'approuve', 'refuse'];
/** Une note de la direction, le jour où elle a lu l'état chez Meta. */
export type NoteDuModele = { etat: EtatDuModeleMeta; le?: string; parQui?: string };
/** Un modèle tel que Meta le rend à « Relire chez Meta ». `etat` : le statut de Meta, en capitales. */
export type ModeleLuChezMeta = { id?: string; nom: string; etat: string; categorie?: string; langue?: string; qualite?: string; motifDuRefus?: string };
/** Le document tel qu'il s'écrit désormais : la liste de Meta ET les notes. */
export type DocumentDesModelesMeta = {
  modeles?: ModeleLuChezMeta[]; lusLe?: string; version?: string;
  notes?: Record<string, NoteDuModele>; parQui?: string; le?: string;
};
/** Le document lu, quelle que soit sa forme. */
export type ModelesMetaLus = {
  liste: ModeleLuChezMeta[]; lusLe?: string; version?: string;
  notes: Record<string, NoteDuModele>; parQui?: string; le?: string;
};

const NOM_DE_MODELE_META = /^[a-z0-9_]{1,512}$/;
const estUnEtatNote = (x: unknown): x is EtatDuModeleMeta => typeof x === 'string' && (ETATS_DU_MODELE as readonly string[]).includes(x);

/** Des notes, lues sans confiance : un nom qui n'est pas un nom Meta, ou un état inconnu, tombent. */
function notesLues(brut: unknown): Record<string, NoteDuModele> {
  const out: Record<string, NoteDuModele> = {};
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return out;
  for (const [nom, n] of Object.entries(brut as Record<string, unknown>)) {
    if (!NOM_DE_MODELE_META.test(nom) || !n || typeof n !== 'object') continue;
    const note = n as Record<string, unknown>;
    if (!estUnEtatNote(note.etat) || note.etat === 'a-deposer') continue;
    out[nom] = {
      etat: note.etat,
      ...(typeof note.le === 'string' ? { le: note.le } : {}),
      ...(typeof note.parQui === 'string' ? { parQui: note.parQui } : {}),
    };
  }
  return out;
}

/** La liste de Meta, lue sans confiance : chaque ligne garde ce qu'elle porte, son nom et son statut relus. */
function listeLue(brut: unknown): ModeleLuChezMeta[] {
  if (!Array.isArray(brut)) return [];
  const out: ModeleLuChezMeta[] = [];
  for (const m of brut) {
    if (!m || typeof m !== 'object') continue;
    const x = m as Record<string, unknown>;
    const nom = typeof x.nom === 'string' ? x.nom.trim() : '';
    if (nom) out.push({ ...(x as Partial<ModeleLuChezMeta>), nom, etat: String(x.etat ?? '').toUpperCase() });
  }
  return out;
}

/** LES TROIS FORMES, LUES ENSEMBLE : `modeles` en tableau (la liste de Meta),
    `notes` (les notes), et `modeles` en objet (le registre d'avant le 18
    novembre 2026, qui compte comme des notes). */
export function modelesMetaLus(brut: unknown): ModelesMetaLus {
  const r = brut && typeof brut === 'object' && !Array.isArray(brut) ? (brut as Record<string, unknown>) : {};
  return {
    liste: listeLue(r.modeles),
    ...(typeof r.lusLe === 'string' ? { lusLe: r.lusLe } : {}),
    ...(typeof r.version === 'string' ? { version: r.version } : {}),
    notes: { ...notesLues(r.modeles), ...notesLues(r.notes) },
    ...(typeof r.parQui === 'string' ? { parQui: r.parQui } : {}),
    ...(typeof r.le === 'string' ? { le: r.le } : {}),
  };
}

/** Le statut de Meta dit par la Maison. En pause, en revue, en appel : il ne
    part pas encore (ou plus), c'est « déposé ». */
export function etatDitParMeta(statut: string): EtatDuModeleMeta {
  const s = String(statut).toUpperCase();
  if (s === 'APPROVED') return 'approuve';
  if (s === 'REJECTED' || s === 'DISABLED' || s === 'DELETED' || s === 'PENDING_DELETION' || s === 'ARCHIVED') return 'refuse';
  return 'depose';
}

/** L'ÉTAT D'UN MODÈLE : ce que Meta a dit à la dernière relecture, ou ce que
    la direction a noté ; les deux connus, le plus récent dit vrai (une note
    sans date cède à la liste). Ni l'un ni l'autre : « à déposer ». Un nom
    rendu dans plusieurs langues est approuvé si l'une l'est. */
export function etatDuModeleMeta(lu: ModelesMetaLus, nom: string): EtatDuModeleMeta {
  const chezMeta = lu.liste.filter((m) => m.nom === nom).map((m) => etatDitParMeta(m.etat));
  const deMeta: EtatDuModeleMeta | null = chezMeta.length === 0 ? null
    : chezMeta.includes('approuve') ? 'approuve' : chezMeta.includes('depose') ? 'depose' : 'refuse';
  const note = lu.notes[nom];
  if (!deMeta) return note?.etat ?? 'a-deposer';
  if (!note) return deMeta;
  const noteLe = Date.parse(note.le ?? '');
  const luLe = Date.parse(lu.lusLe ?? '');
  return Number.isFinite(noteLe) && (!Number.isFinite(luLe) || noteLe > luLe) ? note.etat : deMeta;
}

/** Le modèle peut-il partir ? Le document brut, tel que la base le rend. */
export const estApprouveChezMeta = (brut: unknown, nom: string): boolean =>
  etatDuModeleMeta(modelesMetaLus(brut), nom) === 'approuve';

/** Chaque modèle connu (de la liste ou des notes) et son état ; « à déposer » n'y figure pas. */
export function etatsConnus(lu: ModelesMetaLus): Partial<Record<string, 'depose' | 'approuve' | 'refuse'>> {
  const out: Partial<Record<string, 'depose' | 'approuve' | 'refuse'>> = {};
  for (const nom of new Set([...lu.liste.map((m) => m.nom), ...Object.keys(lu.notes)])) {
    const e = etatDuModeleMeta(lu, nom);
    if (e !== 'a-deposer') out[nom] = e;
  }
  return out;
}

/** LA RELECTURE CHEZ META S'AJOUTE AU DOCUMENT : la liste neuve, les notes gardées. */
export function avecLaListe(brut: unknown, liste: readonly ModeleLuChezMeta[], lusLe: string, version: string): DocumentDesModelesMeta {
  const lu = modelesMetaLus(brut);
  return {
    modeles: [...liste], lusLe, version,
    notes: lu.notes,
    ...(lu.parQui ? { parQui: lu.parQui } : {}),
    ...(lu.le ? { le: lu.le } : {}),
  };
}

/** UNE NOTE S'AJOUTE AU DOCUMENT : la liste de Meta gardée, les autres notes
    aussi. « À déposer » retire la note de ce modèle, et rien d'autre. */
export function avecLaNote(brut: unknown, nom: string, etat: EtatDuModeleMeta, parQui: string, le: string): DocumentDesModelesMeta {
  const lu = modelesMetaLus(brut);
  const notes = { ...lu.notes };
  if (etat === 'a-deposer') delete notes[nom];
  else notes[nom] = { etat, le, parQui };
  return {
    ...(lu.liste.length > 0 ? { modeles: lu.liste } : {}),
    ...(lu.lusLe ? { lusLe: lu.lusLe } : {}),
    ...(lu.version ? { version: lu.version } : {}),
    notes, parQui, le,
  };
}
/* ⟨/modeles-meta⟩ */

/* ⟨prochaines-places⟩ */
export const PLACES_PAR_JOUR = 2;
export function prochainesPlaces<H extends { heure: string }>(
  jours: readonly { iso: string; heures: readonly H[] }[],
  combien = 6,
): { iso: string; place: H }[] {
  const tries = [...jours].sort((x, y) => (x.iso < y.iso ? -1 : 1))
    .map((j) => ({ iso: j.iso, heures: [...j.heures].sort((x, y) => (x.heure < y.heure ? -1 : 1)) }));
  const cle = (iso: string, h: H) => `${iso} ${h.heure}`;
  const prises = new Set<string>();
  const out: { iso: string; place: H }[] = [];
  for (const j of tries) {
    if (out.length >= combien) break;
    const matin = j.heures[0];
    const apres = j.heures.find((h) => h.heure >= '13:00' && h !== matin) ?? j.heures[1];
    for (const h of [matin, apres].filter(Boolean).slice(0, PLACES_PAR_JOUR) as H[]) {
      if (out.length >= combien) break;
      out.push({ iso: j.iso, place: h });
      prises.add(cle(j.iso, h));
    }
  }
  for (const j of tries) {
    for (const h of j.heures) {
      if (out.length >= combien) break;
      if (!prises.has(cle(j.iso, h))) { out.push({ iso: j.iso, place: h }); prises.add(cle(j.iso, h)); }
    }
  }
  return out.sort((x, y) => (x.iso < y.iso ? -1 : x.iso > y.iso ? 1 : x.place.heure < y.place.heure ? -1 : 1));
}
/* ⟨/prochaines-places⟩ */

/* ══ LE PRÉNOM COMPOSÉ — 7 novembre 2026 ══════════════════════════════════
   « Quand on leur écrit, on écrive toujours, dans leur rendez-vous et dans
   leur messagerie WhatsApp, tout le prénom composé » (Yéman) : le prénom
   d'usage de la fiche, sinon celui que le Trône devine du nom. Recopié de
   `src/shared/civilite.ts` entre ses repères ; verifie-le-prenom-d-usage
   et le banc des douze lunes tiennent la copie. */
/* ⟨prenom-d-usage⟩ */
/** LES PRÉNOMS QUI SE COMPOSENT (liste du 7 novembre 2026) : en tête d'un nom
    de trois mots ou plus sans NOM en capitales, ils prennent le mot suivant. */
const PRENOMS_QUI_SE_COMPOSENT: readonly string[] = ['Marie', 'Anne', 'Jean', 'Paul', 'Pierre', 'Louis'];
/** Les particules d'un nom de famille : « de », « da », « d'Agbo »… */
const PARTICULE_DU_NOM = /^(?:de|da|do|dos|das|du|des|di|del|della|van|von|le|la|d['’]\S*)$/i;
/** Un mot tout en capitales : au moins deux lettres, accents compris, l'apostrophe et le trait d'union admis. */
const motEnCapitales = (m: string): boolean => /^[\p{Lu}'’-]+$/u.test(m) && (m.match(/\p{Lu}/gu) ?? []).length >= 2;
/** La capitale d'un second prénom écrit en minuscules ; rien d'autre ne bouge. */
const capitaleDuSecond = (m: string): string => (/^\p{Ll}/u.test(m) ? `${m.charAt(0).toUpperCase()}${m.slice(1)}` : m);

/** LE PRÉNOM QUE LE TRÔNE DEVINE d'un nom complet (les règles 2 à 5). Le
    trait d'union se recolle dans le prénom, jamais vers un NOM en capitales
    (« Awa - KOSSI » reste deux mots). */
const prenomDevine = (nom: unknown): string => {
  const mots = String(nom ?? '').trim().replace(/\s+/g, ' ')
    .replace(/(\S+) ?- ?(?=(\S+))/g, (tout: string, g: string, d: string) => (motEnCapitales(g) || motEnCapitales(d) ? tout : `${g}-`))
    .split(' ').filter(Boolean);
  if (mots.length === 0) return '';
  const nomDeFamille = mots.findIndex((m, i) => i > 0 && motEnCapitales(m));
  if (nomDeFamille > 0) {
    const fin = mots.findIndex((m, i) => i > 0 && (i >= nomDeFamille || !/^\p{L}/u.test(m)));
    const prenoms = mots.slice(0, fin);
    while (prenoms.length > 1 && PARTICULE_DU_NOM.test(prenoms[prenoms.length - 1])) prenoms.pop();
    return prenoms.map((m, i) => (i > 0 && !PARTICULE_DU_NOM.test(m) ? capitaleDuSecond(m) : m)).join(' ');
  }
  const premier = mots[0].toLowerCase();
  const second = mots[1] ?? '';
  if (mots.length >= 3 && PRENOMS_QUI_SE_COMPOSENT.some((p) => p.toLowerCase() === premier) && /^\p{L}/u.test(second) && !PARTICULE_DU_NOM.test(second)) {
    return `${mots[0]} ${capitaleDuSecond(second)}`;
  }
  return mots[0];
};

/** LE PRÉNOM D'USAGE d'une cliente : celui de sa fiche, sinon celui que le
    Trône devine de son nom. `repli` sert quand la fiche manque mais qu'un nom
    est connu ailleurs (le rendez-vous, la demande du site). */
const prenomDUsage = (c: { name?: unknown; prenomUsage?: unknown } | null | undefined, repli?: unknown): string => {
  const note = String(c?.prenomUsage ?? '').trim().replace(/\s+/g, ' ');
  return note || prenomDevine(c?.name ?? repli);
};
/* ⟨/prenom-d-usage⟩ */
/* ══ MADAME NAFFI — 2 octobre 2026 ═════════════════════════════════════
   La Maison écrit « Madame Naffi » : la civilité de la fiche, puis le prénom.
   Une fiche qui ne dit rien est une dame ; une fiche au masculin d'avant ce
   jour est « Monsieur ». Recopié de `src/shared/civilite.ts` (une fonction
   Edge ne lit rien du dépôt) ; `verifie-civilite` tient la copie. */
const appelDe = (d: { name?: unknown; prenomUsage?: unknown; civilite?: unknown; auMasculin?: unknown } | null | undefined, repli?: unknown): string => {
  const civ = d?.civilite === 'monsieur' || d?.civilite === 'mademoiselle' || d?.civilite === 'madame'
    ? d.civilite : d?.auMasculin === true ? 'monsieur' : '';
  /* Tout le prénom composé (7 novembre 2026) : « Mme Anne Marie », jamais « Mme Anne ». */
  const prenom = prenomDUsage(d, repli);
  /* La civilité inconnue ne se suppose plus (13 octobre 2026) : le prénom seul. */
  if (!civ) return prenom || 'Madame, Monsieur';
  /* Abrégée devant le prénom (28 octobre 2026) : « M. Jean-Luc », « Mme Shadé » ; seule, en entier. */
  if (prenom) return `${civ === 'monsieur' ? 'M.' : civ === 'mademoiselle' ? 'Mlle' : 'Mme'} ${prenom}`;
  return civ === 'monsieur' ? 'Monsieur' : civ === 'mademoiselle' ? 'Mademoiselle' : 'Madame';
};

/* ⟨gestes-en-francais⟩ */
/* ── 9 bis. LES GESTES DITS EN FRANÇAIS (13 octobre 2026) ───────────────
   Les clientes ne lisent pas les marques fon : « SÍNSIN™ Essentiel » ne dit
   rien à qui ne connaît pas encore la Maison. Dans les listes, le français
   vient d'abord (« Racines · Essentiel »), la marque et la durée en
   dessous ; dans le récapitulatif, le français puis la marque entre
   parenthèses. Mots donnés par Yéman ; une marque absente d'ici garde son
   nom tel quel. Le SÍNSIN™ se dit « Reprise des racines » (« Racines »
   dans un titre de liste) depuis le 30 octobre 2026, sur WhatsApp et sur
   le site : son mot, et celui des clientes (« faire mes racines »). */
const GESTES_EN_FRANCAIS: Record<string, { court: string; long: string }> = {
  'VÈKPÈ': { court: 'Création', long: 'Création de locks' },
  'SÍNSIN': { court: 'Racines', long: 'Reprise des racines' },
  'FÍNFÍN': { court: 'Restauration', long: 'Restauration' },
  'YÈKPÈ': { court: 'Couleur', long: 'Couleur végétale' },
  'GBÀTÀ': { court: 'Défaisage', long: 'Défaisage' },
  'DÀNDÀN': { court: 'Hydratation', long: 'Hydratation' },
  'KLƆKLƆ': { court: 'Lavage', long: 'Lavage rituel' },
  'KÒKÒ': { court: 'Consultation', long: 'Consultation' },
  'GBÌGBÌ': { court: 'Reconstruction', long: 'Reconstruction' },
  'GBÈJÍ': { court: 'Entretien', long: 'Entretien suivi' },
  /* Les noms du catalogue, choisis par Yéman au sélecteur le 13 octobre 2026. */
  'VÍVÍVÓ': { court: 'Activateur', long: 'Activateur de pousse' },
  'WÈWÈ': { court: 'Purification', long: 'Purification' },
};

/** « SÍNSIN™ Essentiel · « Le Souffle » » : la marque « SÍNSIN », la
    variante « Essentiel » (le premier segment après la marque). Un nom sans
    niveau, « DÀNDÀN™ · Le Soin Hydratant », a pour variante son sous-titre,
    sans le point qui le précède (revue du 13 octobre 2026). */
const litLaMarqueWa = (nom: string): { marque: string; variante: string; sansNiveau: boolean } => {
  const s = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const m = /^([^\s™®]+)(?:™|®)?\s*(.*)$/u.exec(s);
  const marque = (m?.[1] ?? '').normalize('NFC');
  const brutDuReste = m?.[2] ?? '';
  const reste = brutDuReste.replace(/^[·:–-]\s*/u, '');
  const variante = reste.split(' · ')[0]?.trim() ?? '';
  return { marque, variante, sansNiveau: /^[·:–-]/u.test(brutDuReste) };
};

/** Le geste en toutes lettres : « Resserrage des racines (SÍNSIN™
    Essentiel) » ; sans mot français, le nom tel quel. */
const gesteDitEnFrancaisWa = (nom: string): string => {
  const g = GESTES_EN_FRANCAIS[litLaMarqueWa(nom).marque];
  return g ? `${g.long} (${nom})` : nom;
};

/** LE NOM D'UN GESTE SUR UNE PAGE (13 octobre 2026) : « les visiteurs ne
    comprennent pas sinsin et kloklo, il faut commencer par le nom en
    français et ensuite le fon » (Yéman). `francais` d'abord, en titre :
    « Resserrage des racines · Essentiel », « Création de locks · Jumbo »,
    « Reconstruction · Cure de trois » ; `fon` dessous, le nom du catalogue
    entier. Sans mot français (une marque absente du dictionnaire, une
    combinaison « × GBÈJÍ™ »), le nom tel quel et rien dessous. */
const nomEnFrancaisWa = (nom: string): { francais: string; fon: string } => {
  const brut = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const { marque } = litLaMarqueWa(brut);
  const g = GESTES_EN_FRANCAIS[marque];
  const m = /^([^\s™®]+)(?:™|®)?\s*(.*)$/u.exec(brut);
  const reste = (m?.[2] ?? '').trim();
  if (!g || /^[×+]/u.test(reste)) return { francais: brut, fon: '' };
  const sansNiveau = /^[·:–-]/u.test(reste);
  const morceaux = reste.replace(/^[·:–-]\s*/u, '').split(' · ').map((x) => x.trim()).filter(Boolean);
  const sienne = (t: string): boolean => {
    const b = t.toLowerCase();
    return b.includes(g.court.toLowerCase()) || b.includes(g.long.toLowerCase());
  };
  let francais = g.long;
  if (!sansNiveau && morceaux[0]) {
    let niveau = morceaux[0];
    /* « Création Jumbo » sous « Création de locks » : le mot du geste ne se
       redit pas, « Couleur » seul sous « Couleur végétale » non plus. */
    const court = g.court.toLowerCase();
    if (niveau.toLowerCase() === court || niveau.toLowerCase() === g.long.toLowerCase()) niveau = '';
    else if (niveau.toLowerCase().startsWith(`${court} `) && !/^[+×]/u.test(niveau.slice(court.length + 1))) niveau = niveau.slice(court.length + 1);
    if (niveau) francais = `${g.long} · ${niveau}`;
  } else if (sansNiveau && morceaux[0] && !sienne(morceaux[0])) {
    francais = `${g.long} · ${morceaux[0]}`;
  }
  return { francais, fon: brut };
};
/* ⟨/gestes-en-francais⟩ */

/* ⟨automate-wa⟩ */
/* ── 1. LE RÉGLAGE : éteint, essai, ouvert ─────────────────────────────
   Il vit dans `mnd_auto_config.automateWa`. ABSENT, il vaut REGLAGE_LIVRE :
   essai, liste vide, personne n'est servi. La base le remet en forme à
   chaque écriture (0125, `reglage_automate_net`) et le garde à la direction. */
type ModeDeLAutomate = 'eteint' | 'essai' | 'ouvert';
type ReglageDeLAutomate = {
  mode: ModeDeLAutomate;
  /** Les numéros servis en essai, réduits (chiffres, au format de Meta). */
  numerosEssai: string[];
  /** Jusqu'où vont les places proposées : de 7 à 30 jours, 14 par défaut. */
  horizonJours: number;
  /** La main de l'équipe tient le fil tant d'heures : de 1 à 72, 24 par défaut. */
  pauseHeures: number;
};
const REGLAGE_LIVRE: ReglageDeLAutomate = { mode: 'essai', numerosEssai: [], horizonJours: 14, pauseHeures: 24 };

const bornerWa = (v: unknown, min: number, max: number, defaut: number): number => {
  if (v === null || v === undefined || v === '') return defaut;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut;
};

function reglageDeLAutomate(brut: unknown): ReglageDeLAutomate {
  if (!brut || typeof brut !== 'object') return { ...REGLAGE_LIVRE, numerosEssai: [] };
  const r = brut as Record<string, unknown>;
  const mode: ModeDeLAutomate = r.mode === 'eteint' || r.mode === 'ouvert' || r.mode === 'essai' ? r.mode : 'essai';
  const bruts = Array.isArray(r.numerosEssai) ? r.numerosEssai : [];
  const numerosEssai = [...new Set(bruts.map((x) => String(x ?? '').replace(/\D/g, '')).filter((x) => x.length >= 8))].slice(0, 20);
  return {
    mode,
    numerosEssai,
    horizonJours: bornerWa(r.horizonJours, 7, 30, 14),
    pauseHeures: bornerWa(r.pauseHeures, 1, 72, 24),
  };
}

/** LA CLÉ D'UN NUMÉRO POUR LE COMPARER (13 octobre 2026). Meta identifie
    une Béninoise par son ancien numéro à huit chiffres (229 97 00 00 99)
    quand le Trône l'écrit au plan de 2024 (229 01 97 00 00 99) : le premier
    essai de Yéman est resté sans réponse, son numéro listé en Essai n'étant
    « pas le même ». Les deux formes se réduisent à la même clé. Rien d'autre
    ne change : les envois et les fils gardent le numéro tel que Meta le dit. */
function cleWa(brut: unknown): string {
  const d = String(brut ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('22901')) return `229${d.slice(5)}`;
  if (d.length === 10 && d.startsWith('01')) return `229${d.slice(2)}`;
  if (d.length === 8) return `229${d}`;
  return d;
}

type TiroirDuNumero = 'clientes' | 'equipe' | 'prestataires';

/** QUI EST SERVI. Éteint : personne. Essai : les numéros listés seulement,
    même rangés dans Équipe (la direction y est). Ouvert : le tiroir Clientes,
    et toujours les numéros listés. Les prestataires, jamais. */
function numeroServi(reglage: ReglageDeLAutomate, numero: string, tiroir: TiroirDuNumero | undefined): boolean {
  const n = cleWa(numero);
  if (!n || tiroir === 'prestataires' || reglage.mode === 'eteint') return false;
  if (reglage.numerosEssai.some((x) => cleWa(x) === n)) return true;
  return reglage.mode === 'ouvert' && (tiroir ?? 'clientes') === 'clientes';
}

/* ── 2. L'ÉTAT DU FIL ───────────────────────────────────────────────────
   Deux lignes par numéro dans `fils_automate`, pour que personne n'écrase
   l'autre : `fil-<numero>` (écrite par le serveur seul, `avance_le_fil`) et
   `main-<numero>` (la main de l'équipe, écrite par le Trône ou par
   `pause_le_fil`). */
type EtapeDuFil =
  | 'repos' | 'qui' | 'besoin' | 'meme' | 'rituel' | 'encore' | 'places' | 'jours'
  | 'civilite' | 'prenom' | 'recap' | 'confirme' | 'main' | 'clos'
  /* Le conseil (14 octobre 2026) : la liste des questions, puis une réponse. */
  | 'questions' | 'reponse'
  /* Le prix (30 octobre 2026) : son nombre de locks, puis sa longueur, quand
     sa fiche ne les dit pas. */
  | 'locks' | 'longueur';

/** LA LONGUEUR, comme le catalogue la nomme (`LongueurId`). */
type LongueurWa = 'court' | 'mi-long' | 'long';

/** CE QUE LA MAISON SAIT DE SA TÊTE POUR LE PRIX (30 octobre 2026) : lu sur
    sa fiche (son numéro), ou dit par elle dans le parcours. */
type TeteDuPrix = {
  /** Son nombre de locks (compté, ou le représentant du palier qu'elle a touché). */
  locks?: number;
  longueur?: LongueurWa;
  /** La marge de calibre accordée par la Maison (`Client.margeCalibre`). */
  marge?: boolean;
  /** Son Juste Prix (`Client.priceCoef`), sur les gestes de l'Atelier. */
  coef?: number;
};

type MotifDeLaMain =
  | 'demande' | 'ecarts' | 'prix' | 'media' | 'jour-meme' | 'autre-soin' | 'autre-personne'
  | 'sans-place' | 'plafond' | 'erreur' | 'envoi-refuse' | 'annulation' | 'question' | 'sante';

type CiviliteDuFil = 'madame' | 'mademoiselle' | 'monsieur';

type PlaceLibre = { iso: string; heure: string };

/** Ce que le fil garde du rendez-vous qu'elle déplace : son identifiant, son
    `updated_at` lu (le verrou optimiste), sa place d'avant, son maître et sa
    durée. Jamais un nom. */
type DeplacementDuFil = { rdvId: string; updatedAt: string; date: string; time: string; maitre: string; dureeMin: number };

type PanierDuFil = {
  /** La fiche pour qui l'on réserve. Absente : une inconnue. */
  clientId?: string;
  /** Le prénom de la personne pour qui l'on réserve, quand ce n'est pas
      celle qui écrit (maman et enfant sur un même numéro). */
  pourQui?: string;
  besoin?: Besoin;
  serviceIds?: string[];
  /** Un jour de la semaine (« samedi ») ou une date (AAAA-MM-JJ, « demain »). */
  jourVoulu?: string;
  /** Le jour qu'elle écarte (« pas samedi », « samedi je ne peux pas ») :
      ses places ne sont plus proposées, tant qu'il en reste d'autres. */
  jourEvite?: string;
  moment?: 'matin' | 'apres-midi';
  /** L'heure qu'elle a dite (HH:MM) : les places proposées l'entourent. */
  heureVoulue?: string;
  /** Les gestes du catalogue qu'elle a nommés dans son premier message
      (« un shampoing ») : ils passent avant « la même chose ». */
  dits?: string[][];
  /** Elle déplace un rendez-vous (30 octobre 2026) : la date de celui-ci,
      vide si on ne la sait pas. La place touchée passe à l'équipe. C'est le
      repli quand la fonction n'a pas lu le rendez-vous (`deplacement`). */
  deplace?: string;
  /** LE DÉPLACEMENT SOUS VERROU (2 novembre 2026, lot 3 de Perle, choix de
      Yéman au sélecteur : « Seule, sous verrou ») : le rendez-vous qu'elle
      déplace, tel que la fonction l'a lu. Les places sont celles de son
      maître, pour la même durée ; la place touchée le déplace (la sortie
      porte `deplacement`), rien de neuf n'est posé. */
  deplacement?: DeplacementDuFil;
  /** Le jour touché dans « Un autre jour ». */
  jourChoisi?: string;
  /** Les rituels ou consultations proposés, dans l'ordre de la liste. */
  rituels?: string[][];
  /** Les rituels offerts au premier choix : « Ajouter un soin » y puise
      ceux qui restent (13 octobre 2026). */
  offerts?: string[][];
  /** Elle ajoute un soin : le prochain choix s'ajoute au panier au lieu
      de le remplacer. */
  enAjout?: boolean;
  /** Les messages de « un autre soin ? » et de sa liste : ils s'ajoutent
      au plafond, choisir trois soins ne mange pas la marge des détours. */
  horsPlafond?: number;
  /** La liste à l'écran est celle des soins (« Autre soin ») : son propre
      « Autre soin » passe la main (13 octobre 2026). */
  dansLesSoins?: boolean;
  /** Les places proposées, pour mémoire. */
  places?: PlaceLibre[];
  date?: string;
  time?: string;
  dureeMin?: number;
  civilite?: CiviliteDuFil;
  prenom?: string;
  /** L'étape du parcours où elle a posé sa question : « Continuer » l'y
      ramène (le conseil, 14 octobre 2026). */
  reprendre?: EtapeDuFil;
  /** La liste de l'entretien, en rubriques (30 octobre 2026) : elle revient
      telle quelle à la relance. */
  rubriques?: boolean;
  /** Ce qu'elle a dit de sa tête pour le prix : un nombre de locks, une
      longueur, ou qu'elle ne sait pas son nombre de locks. */
  tete?: { locks?: number; longueur?: LongueurWa; locksInconnus?: boolean };
  /** Après le prix : « un autre soin ? » (`rituel`) ou les places (`places`). */
  apresLePrix?: 'rituel' | 'places';
};

type EtatDuFil = {
  numero: string;
  /** Monte de un à chaque écriture : `avance_le_fil` n'écrit que si elle n'a
      pas bougé. Les identifiants des choix la portent. */
  version: number;
  etape: EtapeDuFil;
  /** Quand l'étape a commencé, et à quelle version : un choix d'un message
      plus ancien que l'étape est un vieux toucher. */
  depuis: string;
  versionDeLEtape: number;
  majLe: string;
  /** Quand l'automate a pris la parole (le bandeau « répond seule depuis »). */
  prisLe?: string;
  /** Les cinq derniers messages traités : une seconde livraison n'est jamais neuve. */
  traites: string[];
  dernierEntrantQuand?: string;
  panier: PanierDuFil;
  /** Les textes non compris à l'étape en cours (0, 1 ; au second, la main passe). */
  ecarts: number;
  /** Les instants des messages de l'automate, sur 24 heures glissantes. */
  envois: string[];
  rdvId?: string;
  mainPasseeLe?: string;
  motifMain?: MotifDeLaMain;
  /** La main passée par la réception (Claude ou son secours), pas par une
      personne : une envie de réserver la reprend (28 octobre 2026). */
  mainDeLaReception?: boolean;
  /** L'étape où il en était quand la main est passée : « Rendre à
      l'automate » la reprend. */
  etapeAvantLaMain?: EtapeDuFil;
  versionAvantLaMain?: number;
  /** Quand le plan pour venir est parti vers ce numéro (31 octobre 2026) :
      il ne repart plus d'office, seulement quand elle demande le chemin. */
  planEnvoyeLe?: string;
};

type MainDuFil = {
  numero?: string;
  pauseLe?: string;
  jusqua?: string;
  motif?: string;
  rendueLe?: string;
  par?: string;
};

const MINUTE_WA = 60 * 1000;
const HEURE_WA = 60 * MINUTE_WA;
const JOUR_WA = 24 * HEURE_WA;
/** Dix messages de l'automate au plus par fil et par 24 heures. */
const PLAFOND_DE_L_AUTOMATE = 10;
/** Au deuxième texte non compris, la main passe. */
const ECARTS_AVANT_LA_MAIN = 2;
/** Sept places au plus dans la liste, plus « Un autre jour » et la Maison. */
const PLACES_PROPOSEES = 7;
/** Neuf jours au plus dans « Un autre jour », plus la Maison. */
const JOURS_PROPOSES = 9;
/** Un parcours sans nouvelle depuis 24 heures est abandonné. */
const PARCOURS_PERIME_MS = JOUR_WA;
/** Un message reçu il y a plus de 15 minutes (une relivraison après une
    panne) ne fait plus parler l'automate. */
const TOUR_PERIME_MS = 15 * MINUTE_WA;
/** Le temps d'un tour : un message de moins d'une minute sur un fil tenu
    n'allume pas l'alarme. */
const TOUR_EN_COURS_MS = MINUTE_WA;
/** LA MAISON A ÉCRIT à ce numéro depuis moins d'une semaine, de sa main ou
    par un de ses envois (un rappel, une reprise, une confirmation) : c'est
    elle qui mène cette conversation, et l'automate n'en fait jamais un
    parcours neuf (relecture du 9 octobre 2026). */
const LA_MAISON_A_PARLE_MS = 7 * JOUR_WA;

const ETAPES_EN_COURS: readonly EtapeDuFil[] = ['qui', 'besoin', 'meme', 'rituel', 'locks', 'longueur', 'encore', 'places', 'jours', 'civilite', 'prenom', 'recap', 'questions', 'reponse'];

const ETAPE_DITE: Record<EtapeDuFil, string> = {
  repos: 'au repos',
  qui: 'pour qui',
  besoin: 'le besoin',
  meme: 'la même chose ?',
  rituel: 'le rituel',
  locks: 'son nombre de locks',
  longueur: 'sa longueur',
  encore: 'un autre soin ?',
  places: "choix de l'heure",
  jours: 'choix du jour',
  civilite: 'la civilité',
  prenom: 'le prénom',
  recap: 'le récapitulatif',
  questions: 'les questions',
  reponse: 'une réponse de la Maison',
  confirme: 'rendez-vous posé',
  main: 'main passée',
  clos: 'parcours arrêté',
};

const MOTIF_DIT: Record<MotifDeLaMain, string> = {
  demande: 'a demandé la Maison',
  ecarts: 'deux réponses non comprises',
  prix: 'une question de prix',
  media: 'un vocal, une photo ou une pièce',
  'jour-meme': 'pour le jour même',
  'autre-soin': 'un autre soin',
  'autre-personne': 'pour une autre personne',
  'sans-place': 'aucune place libre',
  plafond: 'dix messages en 24 heures',
  erreur: 'la réservation a échoué',
  'envoi-refuse': 'un message refusé par Meta',
  annulation: 'une annulation ou un report',
  question: 'une question à lire',
  sante: 'le cuir chevelu, à regarder',
};

const msWa = (iso: string | undefined | null): number => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? t : NaN;
};

const isoWa = (ms: number): string => new Date(ms).toISOString();

function etatNeufDuFil(numero: string, maintenant: string): EtatDuFil {
  return {
    numero, version: 0, etape: 'repos', depuis: maintenant, versionDeLEtape: 0, majLe: maintenant,
    traites: [], panier: {}, ecarts: 0, envois: [],
  };
}

/** LA PAUSE DE L'ÉQUIPE : posée, pas encore échue, pas rendue depuis. */
function pauseActive(main: MainDuFil | null | undefined, maintenantMs: number): boolean {
  if (!main) return false;
  const pose = msWa(main.pauseLe);
  const fin = msWa(main.jusqua);
  if (!Number.isFinite(pose) || !Number.isFinite(fin) || fin <= maintenantMs) return false;
  const rendue = msWa(main.rendueLe);
  return !(Number.isFinite(rendue) && rendue >= pose);
}

/** L'ÉTAPE QUI VAUT MAINTENANT. Un parcours sans nouvelle depuis 24 heures
    retombe au repos ; une main passée tient `pauseHeures`, puis retombe au
    repos ; rendue à l'automate, elle reprend l'étape où il en était. */
function etapeCourante(
  etat: EtatDuFil | null | undefined, main: MainDuFil | null | undefined, maintenantMs: number, pauseHeures: number,
): EtapeDuFil {
  if (!etat) return 'repos';
  const maj = msWa(etat.majLe);
  if (etat.etape === 'main') {
    const le = msWa(etat.mainPasseeLe ?? etat.majLe);
    const rendue = msWa(main?.rendueLe);
    if (Number.isFinite(rendue) && Number.isFinite(le) && rendue >= le) {
      const avant = etat.etapeAvantLaMain;
      return avant && ETAPES_EN_COURS.includes(avant) && maintenantMs - rendue < PARCOURS_PERIME_MS ? avant : 'repos';
    }
    return Number.isFinite(le) && maintenantMs - le < pauseHeures * HEURE_WA ? 'main' : 'repos';
  }
  if (ETAPES_EN_COURS.includes(etat.etape)) {
    return Number.isFinite(maj) && maintenantMs - maj < PARCOURS_PERIME_MS ? etat.etape : 'repos';
  }
  if (etat.etape === 'confirme') {
    /* RENDU APRÈS UN RENDEZ-VOUS POSÉ (13 octobre 2026) : l'automate laisse
       la Maison répondre `pauseHeures` après la pose (un « merci », une
       question) ; l'équipe peut le lui rendre, il reprend au repos. Le
       second essai de Yéman est tombé là, sans bouton pour le lever. */
    const rendue = msWa(main?.rendueLe);
    if (Number.isFinite(rendue) && Number.isFinite(maj) && rendue >= maj) return 'repos';
    return Number.isFinite(maj) && maintenantMs - maj < pauseHeures * HEURE_WA ? 'confirme' : 'repos';
  }
  return 'repos';
}

/* ── 3. CE QUE L'ÉCRAN EN DIT ───────────────────────────────────────────
   `tenu` : l'automate mène le fil. `pause` : l'équipe a la main. `main` :
   l'automate a passé la main (pastille rouge, l'alarme sonne). `fini` : un
   rendez-vous posé ou un parcours arrêté, dernier mot traité. */
type TenueDuFil = 'tenu' | 'pause' | 'main' | 'fini' | 'aucun';

type VueDeLAutomate = {
  tenue: TenueDuFil;
  etape?: EtapeDuFil;
  /** Depuis quand l'automate mène ce parcours. */
  depuis?: string;
  motif?: MotifDeLaMain;
  rdvId?: string;
  /** Le panier, pour « Poser ce rendez-vous » pré-rempli. */
  panier?: PanierDuFil;
};

function tenuParLAutomate(
  fil: EtatDuFil | null | undefined, main: MainDuFil | null | undefined, maintenantMs: number, pauseHeures = REGLAGE_LIVRE.pauseHeures,
): TenueDuFil {
  if (pauseActive(main, maintenantMs)) return 'pause';
  if (!fil) return 'aucun';
  const etape = etapeCourante(fil, main, maintenantMs, pauseHeures);
  if (etape === 'main') return 'main';
  if (ETAPES_EN_COURS.includes(etape)) return 'tenu';
  if (etape === 'confirme') return 'fini';
  if (fil.etape === 'clos' && maintenantMs - msWa(fil.majLe) < PARCOURS_PERIME_MS) return 'fini';
  return 'aucun';
}

function vueDeLAutomate(
  fil: EtatDuFil | null | undefined, main: MainDuFil | null | undefined, maintenantMs: number, pauseHeures = REGLAGE_LIVRE.pauseHeures,
): VueDeLAutomate {
  const tenue = tenuParLAutomate(fil, main, maintenantMs, pauseHeures);
  if (!fil || tenue === 'aucun') return { tenue };
  return {
    tenue,
    etape: etapeCourante(fil, main, maintenantMs, pauseHeures),
    ...(fil.prisLe ? { depuis: fil.prisLe } : {}),
    ...(fil.motifMain && tenue === 'main' ? { motif: fil.motifMain } : {}),
    ...(fil.rdvId ? { rdvId: fil.rdvId } : {}),
    panier: fil.panier,
  };
}

/** L'AUTOMATE RÉPOND-IL POUR ELLE ? Un fil tenu ou fini dont l'automate a
    traité le dernier message n'attend pas la Maison ; un message de moins
    d'une minute sur un fil tenu non plus (le temps d'un tour). Une main
    passée, une pause, un mot après la confirmation : l'alarme sonne. */
function silenceDeLAlarme(
  tenue: TenueDuFil, fil: EtatDuFil | null | undefined, dernierEntrantQuand: string | undefined, maintenantMs: number,
): boolean {
  if (tenue !== 'tenu' && tenue !== 'fini') return false;
  if (!dernierEntrantQuand) return true;
  const elle = msWa(dernierEntrantQuand);
  const traite = msWa(fil?.dernierEntrantQuand);
  /* RENDUE À L'AUTOMATE APRÈS UNE MAIN PASSÉE (relecture du 9 octobre
     2026) : le mot qu'il a traité EN PASSANT LA MAIN (« Parler à la Maison »,
     une question de prix, une photo) n'a toujours pas eu de réponse. Seul un
     mot d'elle traité par un nouveau tour, ou une personne qui répond, éteint
     l'alarme. */
  if (fil?.etape === 'main' && Number.isFinite(elle) && Number.isFinite(traite) && elle <= traite) return false;
  if (Number.isFinite(elle) && Number.isFinite(traite) && elle <= traite) return true;
  return tenue === 'tenu' && Number.isFinite(elle) && maintenantMs - elle < TOUR_EN_COURS_MS;
}

/* ── 4. LES MOTS RECONNUS ───────────────────────────────────────────────
   Pas de modèle de langue : les jours, demain, matin, après-midi, annuler,
   aujourd'hui (la main passe) et le prix (la main passe, sans un mot). */
const sansAccentsWa = (t: string): string =>
  String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`´]/g, "'")
    .toLowerCase().replace(/\s+/g, ' ').trim();

const JOURS_LONGS_WA = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURTS_WA = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOIS_LONGS_WA = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS_WA = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** L'instant à Cotonou (UTC+1, sans heure d'été) : le jour, la minute, le
    jour de la semaine. Le serveur tourne en UTC : entre 23 h et minuit UTC,
    c'est déjà le lendemain à Cotonou. */
function instantACotonou(ms: number): { iso: string; min: number; dow: number } {
  const d = new Date(ms + HEURE_WA);
  return { iso: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay() };
}

const isoPlusJoursWa = (iso: string, n: number): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const dowDeIsoWa = (iso: string): number => new Date(`${iso}T12:00:00Z`).getUTCDay();

type MotsDuTour = {
  /** Aujourd'hui, ce soir, tout de suite : la main passe. */
  jourMeme: boolean;
  jourVoulu?: string;
  /** Le jour qu'elle écarte : « pas samedi », « samedi je ne peux pas ». */
  jourEvite?: string;
  moment?: 'matin' | 'apres-midi';
  /** L'heure qu'elle dit (« demain 8h30 ») : HH:MM. */
  heure?: string;
  annuler: boolean;
  /** Décaler, reporter, déplacer, changer d'heure : jamais fait seul. */
  deplacer: boolean;
  prix: boolean;
  retard: boolean;
  parleDUnRdv: boolean;
};

/** UNE NÉGATION AUTOUR DU MOT (relecture du 9 octobre 2026) : « pas
    samedi », « je ne peux pas venir samedi », « sauf samedi », « samedi
    c'est impossible », « samedi je ne peux pas ». Sans elle, « je ne peux pas
    samedi » se lisait comme une envie de samedi, et la même liste revenait
    sans fin. La phrase s'arrête à la ponctuation : « pas de souci, samedi »
    reste un oui. */
const nieLeMotWa = (t: string, debut: number, fin: number): boolean =>
  /\b(pas|sauf|ni|plutot que|autre que|hors)\s+(?:[^\s.,;!?]+\s+){0,2}$/.test(t.slice(Math.max(0, debut - 40), debut))
  || /^[^.?!,;]{0,30}?\b(impossible|pas possible|peux pas|pourrai pas|pourrais pas|suis pas|serai pas|ne m'?arrange pas|ne me convient pas|ne convient pas|pas dispo)/.test(t.slice(fin));

function motsReconnus(texte: string, maintenantMs: number): MotsDuTour {
  const t = ` ${sansAccentsWa(texte)} `;
  const aujourdhui = instantACotonou(maintenantMs).iso;
  let jourVoulu: string | undefined;
  let jourEvite: string | undefined;
  for (const j of t.matchAll(/apres[- ]?demain|\bdemain\b|\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/g)) {
    const v = j[1] ?? isoPlusJoursWa(aujourdhui, /^apres/.test(j[0]) ? 2 : 1);
    const debut = j.index ?? 0;
    if (nieLeMotWa(t, debut, debut + j[0].length)) jourEvite = jourEvite ?? v;
    else jourVoulu = jourVoulu ?? v;
  }
  /* UNE DATE ÉCRITE (30 octobre 2026) : « le 30 octobre 2026 », « mardi 13
     octobre », « le 1er novembre ». Elle passe avant le jour de la semaine ;
     sans année, la prochaine ; jamais une date passée ni impossible. */
  const MOIS = MOIS_LONGS_WA.map(sansAccentsWa);
  for (const d of t.matchAll(/\b(1er|[0-3]?\d) (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: (20\d\d))?\b/g)) {
    const jour = d[1] === '1er' ? 1 : Number(d[1]);
    const mois = MOIS.indexOf(d[2]) + 1;
    const an0 = d[3] ? Number(d[3]) : Number(aujourdhui.slice(0, 4));
    const isoDe = (an: number): string => `${an}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
    const iso = !d[3] && isoDe(an0) < aujourdhui ? isoDe(an0 + 1) : isoDe(an0);
    const vraie = new Date(`${iso}T12:00:00Z`);
    if (jour < 1 || Number.isNaN(vraie.getTime()) || vraie.toISOString().slice(0, 10) !== iso || iso < aujourdhui) continue;
    const debut = d.index ?? 0;
    if (nieLeMotWa(t, debut, debut + d[0].length)) { jourEvite = jourEvite ?? iso; continue; }
    jourVoulu = iso;
    break;
  }
  if (jourEvite && jourEvite === jourVoulu) jourEvite = undefined;
  const ditAujourdhui = /aujourd ?'? ?hui|\bce soir\b|tout de suite|\bce matin\b|\bcet apres[- ]?midi\b|tout a l'heure|\btantot\b/.test(t);
  let moment: 'matin' | 'apres-midi' | undefined;
  let momentEvite: 'matin' | 'apres-midi' | undefined;
  for (const m of t.matchAll(/apres[- ]?midi|\baprem\b|\bsoir(?:ee)?\b|\bmatin(?:ee)?\b/g)) {
    const v = /matin/.test(m[0]) ? 'matin' : 'apres-midi';
    const debut = m.index ?? 0;
    if (nieLeMotWa(t, debut, debut + m[0].length)) momentEvite = momentEvite ?? v;
    else moment = moment ?? v;
  }
  /* « Pas le matin » : l'après-midi, donc. */
  if (!moment && momentEvite) moment = momentEvite === 'matin' ? 'apres-midi' : 'matin';
  /* L'HEURE QU'ELLE DIT (30 octobre 2026) : « demain 8h30 », « à 15 h ».
     Hors des heures d'une journée (une durée, « 48h ») : rien. */
  let heure: string | undefined;
  for (const h of t.matchAll(/(?<![\d:])([01]?\d|2[0-3]) ?h(?:eures?)? ?([0-5]\d)?(?!\d)/g)) {
    const n = Number(h[1]);
    const debut = h.index ?? 0;
    if (n < 7 || n > 21 || nieLeMotWa(t, debut, debut + h[0].length)) continue;
    heure = `${String(n).padStart(2, '0')}:${h[2] ?? '00'}`;
    break;
  }
  return {
    jourMeme: ditAujourdhui && !jourVoulu,
    ...(jourVoulu ? { jourVoulu } : {}),
    ...(jourEvite ? { jourEvite } : {}),
    ...(moment ? { moment } : {}),
    ...(heure ? { heure } : {}),
    annuler: /\bannul/.test(t),
    deplacer: /\b(decal|report|deplac|reprogramm)/.test(t) || /\bchanger (de |mon |le |la |l'|d')?(rendez|rdv|heure|jour|date|creneau)/.test(t),
    prix: /\b(prix|combien|cout|coute|coutent|couter|tarif|tarifs|fcfa|cfa|montant)\b/.test(t),
    retard: /\bretard\b/.test(t),
    parleDUnRdv: /rendez[- ]?vous|\brdv\b/.test(t),
  };
}

/** UNE INTENTION DE RÉSERVER : prendre rendez-vous, réserver, une place, un
    créneau, « je voudrais passer samedi »… Jamais quand elle parle
    d'annuler, de décaler ou d'un retard : ce n'est pas réserver. */
function intentionDeReserver(texte: string): boolean {
  const t = sansAccentsWa(texte);
  if (!t) return false;
  if (/\b(annul|decal|report|deplac|reprogramm|retard)/.test(t)) return false;
  if (/rendez[- ]?vous|\brdv\b|\breserv|\bune place\b|\bdes places\b|\bcreneau|\bdisponib|\bdispo\b/.test(t)) return true;
  if (/\bje (voudrais|veux|souhaite|souhaiterais|aimerais|peux|pourrais|compte) (passer|venir)\b/.test(t)) return true;
  if (/\best[- ]ce que je (peux|pourrais) (passer|venir)\b/.test(t)) return true;
  if (/\bprendre (un |une )?(rendez|rdv|place|creneau)/.test(t)) return true;
  /* « Lundi prochain m'arrangerait », « samedi me conviendrait » (30 octobre
     2026, un vrai message du 6 octobre resté sans parcours). */
  return /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain)\b/.test(t)
    && /\b(passer|venir|libre|possible|m'?arrangerait|m'?arrange|me conviendrait|me convient|m'?irait|me va)\b/.test(t);
}

/** ELLE PARLE D'UN RENDEZ-VOUS QU'ELLE A DÉJÀ (relecture du 9 octobre
    2026) : « je confirme mon rendez-vous de samedi », « j'ai réservé sur le
    site », « merci pour le rendez-vous d'hier », « je suis devant la porte »,
    « à quelle heure est mon rdv ? », « c'est bien noté ? », la réponse à un
    rappel. Le mot « rendez-vous » n'y est pas une envie de réserver : la
    Maison répond elle-même (« Mon rendez-vous » viendra en v2). */
function renvoieAUnRdv(texte: string): boolean {
  const t = sansAccentsWa(texte);
  if (!t) return false;
  return /\b(mon|ma|mes|notre|nos|son|sa|ses|ce|cet|cette|le|du|au) (prochain |dernier |premier )?(rendez[- ]?vous|rdv|reservation|resa)\b/.test(t)
    || /\bj'?ai (deja )?(reserve|pris)\b/.test(t)
    || /\bconfirm/.test(t)
    || /\bhier\b|\bdevant\b|\ben route\b|\bsur place\b|\bje suis (la|arrivee?)\b|\bj'?arrive\b/.test(t)
    || /\ba quelle heure\b|\btoujours\b|\bbien note\b|\bc'?est note\b|\brappel/.test(t);
}

/** UNE QUESTION QUI N'EST PAS DE RÉSERVER (relecture du 9 octobre 2026) :
    « je dois venir les cheveux lavés ? », « vous vendez le sérum ? ». Une
    question sur le jour ou le moment (« vous êtes ouverts samedi ? ») reste
    de la réservation. Celle-là demande une personne : l'automate ne l'avale
    jamais (au repos il se tait, en plein parcours la main passe). */
function uneQuestionAutre(texte: string, maintenantMs: number): boolean {
  const morceaux = String(texte ?? '').split('?');
  for (let i = 0; i < morceaux.length - 1; i += 1) {
    const phrase = morceaux[i].split(/[.!\n]/).pop() ?? '';
    if (!phrase.trim()) continue;
    const m = motsReconnus(phrase, maintenantMs);
    if (!intentionDeReserver(phrase) && !m.jourVoulu && !m.jourEvite && !m.moment && !m.jourMeme) return true;
  }
  return false;
}

/* ── 5. LE TOUR DE LA CLIENTE ───────────────────────────────────────────
   Les messages reçus et pas encore traités, joints : deux messages envoyés
   coup sur coup font UN tour. Un toucher d'un message de l'automate porte
   un identifiant « MND:<version>:<geste>[:<argument>] ». Les boutons des
   autres parcours (la reprise du J-3, le versement) et les formulaires ne
   sont pas à lui : ils n'entrent pas dans le tour. */
type MessageEntrantDuTour = {
  waId?: string;
  quand: string;
  texte?: string;
  type?: string;
  sens?: string;
  canal?: string;
  bouton?: { id?: string; texte?: string } | null;
  formulaire?: unknown;
  /** Un vocal : ce que la réception en a écrit (18 novembre 2026). */
  transcription?: unknown;
};

type ChoixDuTour = { id: string; titre: string; waId: string };

type TourDeLaCliente = {
  waIds: string[];
  quand: string;
  texte: string;
  choix?: ChoixDuTour;
  media: boolean;
  /** Le parcours ouvert par la réception : son mot a déjà salué. */
  deLaReception?: boolean;
  /** Ses mots à elle, quand la réception a ouvert le parcours : le jour,
      l'heure et la prestation qu'elle a nommés s'y lisent encore. */
  texteDOrigine?: string;
};

const MEDIAS_WA = ['image', 'audio', 'video', 'document', 'sticker', 'location', 'contacts'];

function tourDeLaCliente(messages: readonly MessageEntrantDuTour[], traites: readonly string[] = []): TourDeLaCliente {
  const deja = new Set(traites);
  const quandDe = (m: MessageEntrantDuTour): number => { const q = msWa(m.quand); return Number.isFinite(q) ? q : 0; };
  const neufs = messages
    .filter((m) => (m.sens ?? 'entrant') === 'entrant' && m.canal !== 'site' && !!m.waId && !deja.has(m.waId))
    .filter((m) => !m.formulaire && !(m.bouton?.id && !m.bouton.id.startsWith('MND:')))
    .sort((a, b) => quandDe(a) - quandDe(b));
  let choix: ChoixDuTour | undefined;
  const textes: string[] = [];
  for (const m of neufs) {
    const id = m.bouton?.id;
    if (id) { choix = { id, titre: String(m.bouton?.texte ?? m.texte ?? ''), waId: String(m.waId) }; continue; }
    if (MEDIAS_WA.includes(m.type ?? '')) continue;
    const t = String(m.texte ?? '').trim();
    if (t) textes.push(t);
  }
  return {
    waIds: neufs.map((m) => String(m.waId)),
    quand: neufs.length > 0 ? neufs[neufs.length - 1].quand : '',
    texte: textes.join('\n'),
    ...(choix ? { choix } : {}),
    media: neufs.some((m) => MEDIAS_WA.includes(m.type ?? '')),
  };
}

const idDeChoix = (version: number, geste: string, argument?: string): string =>
  `MND:${version}:${geste}${argument ? `:${argument}` : ''}`;

function lisLeChoix(id: string | undefined): { version: number; geste: string; argument?: string } | null {
  const m = /^MND:(\d+):([a-z-]+)(?::(.+))?$/.exec(id ?? '');
  if (!m) return null;
  return { version: Number(m[1]), geste: m[2], ...(m[3] ? { argument: m[3] } : {}) };
}

/* ── 6. LES DATES, TOUJOURS AVEC L'ANNÉE ──────────────────────────────── */
function heureDite(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  if (!m) return hhmm ?? '';
  const minutes = Number(m[2]);
  return minutes > 0 ? `${Number(m[1])} h ${m[2]}` : `${Number(m[1])} h`;
}

/** « samedi 17 octobre 2026 », « dimanche 1er novembre 2026 ». */
function jourDitAvecAnnee(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const n = d.getUTCDate();
  return `${JOURS_LONGS_WA[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS_LONGS_WA[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** LE TITRE D'UNE PLACE, 24 signes au plus (la limite de Meta), l'année
    dedans : « Sam. 17 oct. 2026 · 9 h », sinon « Sam. 17/10/2026 · 9 h 30 »,
    sinon « Sam. 17/10/2026 · 14h30 ». */
function titreDePlace(iso: string, hhmm: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return `${iso} ${hhmm}`.slice(0, 24);
  const j = JOURS_COURTS_WA[d.getUTCDay()];
  const n = d.getUTCDate();
  const a = `${j} ${n === 1 ? '1er' : n} ${MOIS_COURTS_WA[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${heureDite(hhmm)}`;
  if (a.length <= 24) return a;
  const date = `${String(n).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  const b = `${j} ${date} · ${heureDite(hhmm)}`;
  if (b.length <= 24) return b;
  return `${j} ${date} · ${hhmm.replace(':', 'h')}`;
}

/** « Samedi 17 oct. 2026 » : le titre d'un jour dans « Un autre jour ». */
function titreDuJour(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const jour = JOURS_LONGS_WA[d.getUTCDay()];
  const n = d.getUTCDate();
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)} ${n === 1 ? '1er' : n} ${MOIS_COURTS_WA[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Hors du Bénin, l'heure se dit « heure de Cotonou ». */
const heureDeCotonouSiBesoin = (numero: string): string =>
  (String(numero ?? '').replace(/\D/g, '').startsWith('229') ? '' : ' (heure de Cotonou)');

/** QUAND LA MAISON RÉPOND ELLE-MÊME : `null` si elle est ouverte en ce
    moment, sinon « demain dès 9 h », « aujourd'hui dès 9 h » ou « lundi 12
    octobre 2026 dès 9 h ». Les heures sont celles de `mnd_settings.hours`,
    exceptions comprises. Sans semaine connue, on la dit ouverte : mieux vaut
    promettre une personne que d'inventer une heure. */
function prochaineOuvertureDite(
  maintenantMs: number, semaine: readonly HeureDeLaSemaine[], exceptions: readonly ExceptionDHoraire[],
): string | null {
  if (semaine.length === 0) return null;
  const ici = instantACotonou(maintenantMs);
  const ce = ouvertureDuJour(ici.iso, semaine, exceptions);
  if (!ce.closed && ici.min >= ce.openMin && ici.min < ce.closeMin) return null;
  for (let i = 0; i <= 14; i += 1) {
    const iso = isoPlusJoursWa(ici.iso, i);
    const f = ouvertureDuJour(iso, semaine, exceptions);
    if (f.closed) continue;
    if (i === 0 && ici.min >= f.openMin) continue;
    const h = heureDite(`${String(Math.floor(f.openMin / 60)).padStart(2, '0')}:${String(f.openMin % 60).padStart(2, '0')}`);
    const quand = i === 0 ? "aujourd'hui" : i === 1 ? 'demain' : jourDitAvecAnnee(iso);
    return `${quand} dès ${h}`;
  }
  return 'dès sa réouverture';
}

/* ── 7. CE QUE L'AUTOMATE ENVOIE ────────────────────────────────────────
   Trois formes, aux limites de Meta : un texte ; trois boutons au plus
   (titre de 20 signes) ; une liste de dix lignes au plus (titre de 24
   signes, description de 72, bouton de 20). Chaque message à choix porte
   « Parler à la Maison », la sortie que Meta exige, et le pied. */
const PIED = 'Réponse automatique · Parler à la Maison à tout moment';
/** La devise de la Maison, telle qu'elle s'écrit (DEVISE_COMPLETE,
    shared/identite) : elle signe la confirmation, et elle seule. */
const DEVISE = 'mi nyɔ́ ɖɛkpɛ, votre beauté est déjà là';

type FormeDuMessage = 'texte' | 'boutons' | 'liste' | 'image' | 'lien';

type MessageSortant = {
  forme: FormeDuMessage;
  /** L'étape que ce message ouvre ou rappelle : le fil du Trône la dit. */
  etape: EtapeDuFil;
  corps: string;
  pied?: string;
  boutons?: { id: string; titre: string }[];
  bouton?: string;
  /** `section` : la rubrique de la ligne (« Lavage seul »), 24 signes au
      plus ; les lignes d'une même rubrique se suivent (30 octobre 2026). */
  lignes?: { id: string; titre: string; description?: string; section?: string }[];
  /** Une réponse de la Maison (le conseil) : son identifiant, pour la trace
      et les compteurs du Trône. */
  reponseId?: string;
  /** Ses prix viennent du catalogue du jour, par jetons : le juge de la
      Maison les laisse passer, et eux seuls. */
  prixDuCatalogue?: boolean;
  /** Écrit par la réception (Claude, 27 octobre 2026) : la trace dit
      « Assistant Maison », et les compteurs de la réception la lisent. */
  deLaReception?: boolean;
  /** UNE IMAGE (29 octobre 2026, le plan pour venir) : son adresse publique,
      que Meta va chercher ; `corps` en est alors la légende, vide permis. */
  image?: string;
  /** UN LIEN SUR UN BOUTON (2 décembre 2026, « Voici votre lien de paiement ») :
      Meta l'envoie en message interactif « cta_url », le bouton ouvre `url`. */
  lien?: { titre: string; url: string };
  /** UN MESSAGE QUI ACCOMPAGNE : refusé par Meta, il ne fait pas passer la
      main, la confirmation est déjà partie (le plan, le lien pour venir). */
  accessoire?: boolean;
};

const coupeWa = (t: string, n: number): string => {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim();
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
};

/** Le premier mot du nom : il nomme une fiche dans les alertes de l'équipe
    et sert au juge des enfants. À ELLE, la Maison écrit tout le prénom
    composé (7 novembre 2026) : `prenomDeLaFicheWa`. */
const prenomDuNomWa = (nom: string | undefined): string => String(nom ?? '').trim().split(/\s+/)[0] ?? '';
/** SON PRÉNOM D'USAGE (7 novembre 2026, `prenomDUsage`, la copie compacte
    des fonctions Edge) : « quand on leur écrit, on écrive toujours […] tout
    le prénom composé » (Yéman). */
const prenomDeLaFicheWa = (f: { nom?: string; prenomUsage?: string } | undefined): string =>
  prenomDUsage(f ? { name: f.nom, prenomUsage: f.prenomUsage } : null);

/** Les choix du message, tels qu'elle les lit : le fil du Trône les montre. */
function choixDuMessage(m: MessageSortant): string[] {
  if (m.forme === 'boutons') return (m.boutons ?? []).map((b) => b.titre);
  if (m.forme === 'liste') return (m.lignes ?? []).map((l) => l.titre);
  if (m.forme === 'lien') return m.lien ? [m.lien.titre] : [];
  return [];
}

/** LA CHARGE POUR GRAPH, telle que Meta l'attend. */
function chargeGraph(m: MessageSortant, numero: string): Record<string, unknown> {
  const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to: numero };
  if (m.forme === 'texte') {
    return { ...base, type: 'text', text: { body: m.corps, preview_url: /https?:\/\//.test(m.corps) } };
  }
  if (m.forme === 'image') {
    return { ...base, type: 'image', image: { link: m.image ?? '', ...(m.corps.trim() ? { caption: m.corps } : {}) } };
  }
  const pied = m.pied ? { footer: { text: m.pied } } : {};
  if (m.forme === 'lien') {
    return {
      ...base,
      type: 'interactive',
      interactive: {
        type: 'cta_url', body: { text: m.corps }, ...pied,
        action: { name: 'cta_url', parameters: { display_text: m.lien?.titre ?? '', url: m.lien?.url ?? '' } },
      },
    };
  }
  if (m.forme === 'boutons') {
    return {
      ...base,
      type: 'interactive',
      interactive: {
        type: 'button', body: { text: m.corps }, ...pied,
        action: { buttons: (m.boutons ?? []).map((b) => ({ type: 'reply', reply: { id: b.id, title: b.titre } })) },
      },
    };
  }
  /* LES RUBRIQUES (30 octobre 2026) : une section par rubrique, dans l'ordre
     des lignes ; sans rubrique, une seule section sans titre, comme avant. */
  const rangee = (l: NonNullable<MessageSortant['lignes']>[number]) => ({ id: l.id, title: l.titre, ...(l.description ? { description: l.description } : {}) });
  const lignes = m.lignes ?? [];
  const sections: { title?: string; rows: ReturnType<typeof rangee>[] }[] = [];
  if (lignes.some((l) => l.section)) {
    for (const l of lignes) {
      const titre = l.section ?? '';
      const derniere = sections[sections.length - 1];
      if (derniere && derniere.title === titre) derniere.rows.push(rangee(l));
      else sections.push({ title: titre, rows: [rangee(l)] });
    }
  } else sections.push({ rows: lignes.map(rangee) });
  return {
    ...base,
    type: 'interactive',
    interactive: {
      type: 'list', body: { text: m.corps }, ...pied,
      action: { button: m.bouton ?? 'Choisir', sections },
    },
  };
}

/** CE QUE META REFUSERAIT, avant de l'envoyer : une liste vide = conforme. */
function respecteMeta(m: MessageSortant): string[] {
  const fautes: string[] = [];
  const corpsMax = m.forme === 'boutons' || m.forme === 'image' || m.forme === 'lien' ? 1024 : 4096;
  if (m.forme === 'lien') {
    if (!m.lien?.titre || m.lien.titre.length > 20) fautes.push('bouton du lien : titre de 1 à 20 signes');
    if (!/^https:\/\/\S+$/.test(m.lien?.url ?? '')) fautes.push('bouton du lien sans adresse https');
  }
  if (m.forme === 'image') {
    if (!/^https:\/\/\S+$/.test(m.image ?? '')) fautes.push('image sans adresse publique');
  } else if (!m.corps.trim()) fautes.push('corps vide');
  if (m.corps.length > corpsMax) fautes.push(`corps de ${m.corps.length} signes (${corpsMax} au plus)`);
  if (m.pied && m.pied.length > 60) fautes.push(`pied de ${m.pied.length} signes (60 au plus)`);
  if (m.forme === 'boutons') {
    const b = m.boutons ?? [];
    if (b.length < 1 || b.length > 3) fautes.push(`${b.length} boutons (de 1 à 3)`);
    for (const x of b) {
      if (!x.titre || x.titre.length > 20) fautes.push(`bouton « ${x.titre} » : titre de 1 à 20 signes`);
      if (!x.id || x.id.length > 256) fautes.push(`bouton « ${x.titre} » : identifiant de 1 à 256 signes`);
    }
    if (new Set(b.map((x) => x.titre)).size !== b.length) fautes.push('deux boutons au même titre');
    if (new Set(b.map((x) => x.id)).size !== b.length) fautes.push('deux boutons au même identifiant');
    /* Les places d'Opale en boutons (19 novembre 2026, à reprogrammer) : trois dates, le toucher vaut son oui ; elle écrit une autre date au besoin. */
    if (!b.some((x) => lisLeChoix(x.id)?.geste === 'maison') && !b.every((x) => x.id.startsWith('MND:place|'))) fautes.push('pas de sortie « Parler à la Maison »');
  }
  if (m.forme === 'liste') {
    const l = m.lignes ?? [];
    if (l.length < 1 || l.length > 10) fautes.push(`${l.length} lignes (de 1 à 10)`);
    if (!m.bouton || m.bouton.length > 20) fautes.push('bouton de la liste : de 1 à 20 signes');
    for (const x of l) {
      if (!x.titre || x.titre.length > 24) fautes.push(`ligne « ${x.titre} » : titre de 1 à 24 signes`);
      if (x.description && x.description.length > 72) fautes.push(`ligne « ${x.titre} » : description de ${x.description.length} signes (72 au plus)`);
      if (!x.id || x.id.length > 200) fautes.push(`ligne « ${x.titre} » : identifiant de 1 à 200 signes`);
    }
    if (new Set(l.map((x) => x.id)).size !== l.length) fautes.push('deux lignes au même identifiant');
    if (!l.some((x) => lisLeChoix(x.id)?.geste === 'maison')) fautes.push('pas de sortie « Parler à la Maison »');
    /* Des rubriques : toutes les lignes en portent une, de 1 à 24 signes, et
       une rubrique ne revient pas après une autre (Meta en ferait deux). */
    if (l.some((x) => x.section)) {
      if (l.some((x) => !x.section || x.section.length > 24)) fautes.push('rubrique : de 1 à 24 signes, sur chaque ligne');
      const vues: string[] = [];
      for (const x of l) if (vues[vues.length - 1] !== x.section) vues.push(x.section ?? '');
      if (new Set(vues).size !== vues.length) fautes.push('une rubrique coupée en deux');
      if (new Set(l.map((x) => x.titre)).size !== l.length) fautes.push('deux lignes au même titre');
    }
  }
  return fautes;
}

/** CE QUE LA MAISON N'ÉCRIT JAMAIS À UNE CLIENTE : le mot qu'elle a banni
    (la Maison, jamais le « s-a-l-o-n »), le tiret cadratin, un prix. Une
    liste vide = sain. Les deux premiers s'écrivent ici sans leur forme
    littérale, pour qu'une recherche dans les textes du bloc ne trouve que
    les vraies fautes. */
function texteSain(t: string, prixPermis = false): string[] {
  const fautes: string[] = [];
  const s = String(t ?? '');
  if (/sal(?:on)/i.test(s)) fautes.push('le mot banni (s-a-l-o-n)');
  if (s.includes(String.fromCharCode(0x2014))) fautes.push('un tiret cadratin');
  /* L'UNITÉ ENTIÈRE, suivie d'autre chose qu'une lettre (relecture du 9
     octobre 2026) : sans le drapeau u, « \b » passait entre le f et le é, et
     « 5 février 2026 » se lisait comme un prix. */
  if (!prixPermis && /\d[\d\s.,]*\s?(fcfa|cfa|xof|francs?|f)(?![\p{L}])/iu.test(s)) fautes.push('un prix');
  return fautes;
}

/* ── 7 bis. LE CONSEIL : LES RÉPONSES DE LA MAISON · 14 octobre 2026 ────
   Maquette « Prendre RDV & Conseil Locks » (MwRLSQ3e…), cinq choix de la
   direction : sans modèle de langue ; les prix comme le site, plus un
   « à partir de » pour une création ; les photos du registre (plus tard) ;
   des brouillons préparés, validés par la direction ; un onglet des
   Conversations.

   CE QUE L'AUTOMATE ENVOIE EST LE TEXTE VALIDÉ, MOT POUR MOT. Il ne
   rédige rien : il reconnaît une question à ses mots, et envoie la réponse
   que la direction a validée. Un brouillon ne part jamais.

   LES PRIX S'ÉCRIVENT EN JETONS, « {prix:sv-koko-ori} » : l'automate les
   remplace par le prix du catalogue du jour. Un prix tapé à la main
   vieillirait le jour où la carte change (le 1er janvier 2027) : le juge le
   refuse. Un jeton introuvable (une prestation retirée, un prix masqué, un
   devis) retient la réponse, et la Maison répond elle-même.

   LE CUIR CHEVELU NE SE SOIGNE PAS À DISTANCE : une démangeaison, une
   plaque, une chute par endroits, et la Maison le dit, propose la
   consultation, nomme le médecin, et passe la main. Aucun produit.

   SANS RÉPONSE VALIDÉE, RIEN NE CHANGE : l'automate se conduit comme avant
   le conseil, mot pour mot (le banc le rejoue). */
type EtatDeLaReponse = 'brouillon' | 'validee';
type ReponseDeLaMaison = {
  id: string;
  /** Le titre de la ligne dans la liste de WhatsApp : 24 signes au plus. */
  titre: string;
  /** La ligne grise sous le titre : 72 signes au plus. */
  description?: string;
  /** Les mots qui la reconnaissent, sans accents ni majuscules. */
  mots: string[];
  /** Ce que la Maison répond, 900 signes au plus, prix en jetons. */
  texte: string;
  etat: EtatDeLaReponse;
  /** Où mène « Réserver » sous la réponse : un parcours, ou le menu. */
  mene?: Besoin;
  ordre: number;
  valideeLe?: string;
  valideePar?: string;
};
type ConseilDeLaMaison = { reponses: ReponseDeLaMaison[]; motsSante: string[] };

/** LES MOTS DU CUIR CHEVELU, quand la direction n'en a pas écrit d'autres. */
const MOTS_SANTE_LIVRES: readonly string[] = [
  'gratte', 'grattent', 'demange', 'demangent', 'demangeaison', 'plaque', 'plaie', 'croute', 'rougeur',
  'chute', 'tombent', 'perds mes cheveux', 'trou', 'teigne', 'saigne', 'douleur', 'douloureux', 'brule',
  'brulure', 'infection', 'pus', 'irrite', 'irritation',
];
const TEXTE_DE_REPONSE_MAX = 900;
const BESOINS_DU_CONSEIL: readonly Besoin[] = ['entretien', 'creation', 'reparation', 'enfant'];
const JETON_DE_PRIX = /\{prix:([^}]{1,80})\}/g;

const echappeWa = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** LE CONSEIL TEL QUE LA BASE LE REND, remis en forme : une réponse sans
    identifiant propre ou en double tombe ; les mots se lisent sans accents. */
function conseilDeLaMaison(brut: unknown): ConseilDeLaMaison {
  const b = (brut && typeof brut === 'object' ? brut : {}) as Record<string, unknown>;
  const reponses: ReponseDeLaMaison[] = [];
  const vus = new Set<string>();
  for (const x of Array.isArray(b.reponses) ? b.reponses : []) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const id = String(r.id ?? '').trim();
    if (!/^[a-z0-9-]{1,60}$/.test(id) || vus.has(id)) continue;
    vus.add(id);
    const description = String(r.description ?? '').trim();
    const mene = BESOINS_DU_CONSEIL.includes(r.mene as Besoin) ? (r.mene as Besoin) : undefined;
    const ordre = Number(r.ordre);
    reponses.push({
      id,
      titre: String(r.titre ?? '').trim(),
      ...(description ? { description } : {}),
      mots: [...new Set((Array.isArray(r.mots) ? r.mots : []).map((m) => sansAccentsWa(String(m ?? ''))).filter((m) => m.length >= 2))].slice(0, 40),
      texte: String(r.texte ?? '').trim(),
      etat: r.etat === 'validee' ? 'validee' : 'brouillon',
      ...(mene ? { mene } : {}),
      ordre: Number.isFinite(ordre) ? ordre : 999,
      ...(typeof r.valideeLe === 'string' ? { valideeLe: r.valideeLe } : {}),
      ...(typeof r.valideePar === 'string' ? { valideePar: r.valideePar } : {}),
    });
  }
  const sante = [...new Set((Array.isArray(b.motsSante) ? b.motsSante : []).map((m) => sansAccentsWa(String(m ?? ''))).filter((m) => m.length >= 3))];
  return { reponses, motsSante: sante.length > 0 ? sante : [...MOTS_SANTE_LIVRES] };
}

/** LE CONSEIL PARLE dès qu'une réponse est validée. Sans elle, l'automate
    se conduit exactement comme avant le conseil. */
const conseilActif = (c: ConseilDeLaMaison | undefined): boolean => !!c && c.reponses.some((r) => r.etat === 'validee');

/** LES PRIX DU CATALOGUE DU JOUR, par identifiant et par code : un prix
    positif, ni masqué, ni sur devis. Les lignes telles que la base les rend. */
function prixDuCatalogue(lignes: readonly { id: string; data?: Record<string, unknown> | null }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of lignes) {
    const d = (l?.data ?? {}) as Record<string, unknown>;
    const p = Math.round(Number(d.priceXof));
    if (!Number.isFinite(p) || p <= 0 || d.hidePrice === true || d.priceMode === 'devis' || d.archived === true) continue;
    out[l.id] = p;
    if (typeof d.code === 'string' && d.code.trim()) out[d.code.trim()] = p;
  }
  return out;
}

/** « 135 000 F » : une espace simple entre les milliers, partout pareil. */
const prixDitWa = (n: number): string => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;

/** CE QUI EMPÊCHE UNE RÉPONSE DE PARTIR. Une liste vide = elle peut partir
    (si elle est validée). Sans `prix`, les jetons ne se vérifient pas. */
function fautesDeLaReponse(r: ReponseDeLaMaison, prix?: Readonly<Record<string, number>>): string[] {
  const f: string[] = [];
  if (!r.titre || r.titre.length > 24) f.push('un titre de 1 à 24 signes');
  if (r.description && r.description.length > 72) f.push('une ligne grise de 72 signes au plus');
  if (!r.texte) f.push('le texte de la réponse');
  if (r.texte.length > TEXTE_DE_REPONSE_MAX) f.push(`un texte de ${TEXTE_DE_REPONSE_MAX} signes au plus`);
  if (r.mots.length === 0) f.push('au moins un mot pour la reconnaître');
  const sansJetons = r.texte.replace(JETON_DE_PRIX, '');
  for (const x of texteSain(sansJetons)) f.push(x === 'un prix' ? 'un prix écrit à la main (insérez-le depuis le catalogue)' : x);
  if (/[{}]/.test(sansJetons)) f.push('une accolade qui n’est pas un prix');
  if (prix) {
    for (const m of r.texte.matchAll(JETON_DE_PRIX)) {
      const ref = m[1].trim();
      if (!((prix[ref] ?? 0) > 0)) f.push(`un prix introuvable au catalogue (${ref})`);
    }
  }
  return f;
}

/** LE TEXTE QUI PART : validée, sans faute, chaque jeton remplacé par le prix
    du jour. `null` sinon : elle ne part pas. */
function texteDeLaReponse(r: ReponseDeLaMaison, prix?: Readonly<Record<string, number>>): string | null {
  if (r.etat !== 'validee') return null;
  const aDesJetons = /\{prix:/.test(r.texte);
  if (aDesJetons && !prix) return null;
  if (fautesDeLaReponse(r, prix).length > 0) return null;
  return r.texte.replace(JETON_DE_PRIX, (_t, ref: string) => prixDitWa((prix ?? {})[ref.trim()] ?? 0));
}

/** LES RÉPONSES QUI PEUVENT PARTIR, dans l'ordre de la direction. */
function reponsesEnvoyables(
  conseil: ConseilDeLaMaison | undefined, prix: Readonly<Record<string, number>> | undefined,
): { r: ReponseDeLaMaison; texte: string }[] {
  const out: { r: ReponseDeLaMaison; texte: string }[] = [];
  for (const r of conseil?.reponses ?? []) {
    const texte = texteDeLaReponse(r, prix);
    if (texte) out.push({ r, texte });
  }
  return out.sort((a, b) => a.r.ordre - b.r.ordre || a.r.titre.localeCompare(b.r.titre, 'fr'));
}

/** CE QUE LE CONSEIL LIT DANS UN TEXTE : le cuir chevelu, et les réponses
    validées dont elle a dit le plus de mots (toutes, à égalité). Un mot se
    lit entier, au pluriel aussi (« plaques », « cheveux »). */
function lisLeConseil(texte: string, conseil: ConseilDeLaMaison | undefined): { sante: boolean; ids: string[] } {
  if (!conseilActif(conseil)) return { sante: false, ids: [] };
  const t = ` ${sansAccentsWa(texte).replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ')} `;
  const dit = (mot: string): boolean => new RegExp(`(^|[^a-z0-9])${echappeWa(mot)}(s|x)?(?=[^a-z0-9]|$)`).test(t);
  const sante = conseil!.motsSante.some(dit);
  const scores = conseil!.reponses
    .filter((r) => r.etat === 'validee')
    .map((r) => ({ id: r.id, n: r.mots.filter(dit).length }))
    .filter((x) => x.n > 0);
  const max = scores.reduce((m, x) => Math.max(m, x.n), 0);
  return { sante, ids: max > 0 ? scores.filter((x) => x.n === max).map((x) => x.id) : [] };
}

/** LE CONSEIL A-T-IL QUELQUE CHOSE À DIRE à ce texte ? */
const leConseilParle = (texte: string, conseil: ConseilDeLaMaison | undefined): boolean => {
  const lu = lisLeConseil(texte, conseil);
  return lu.sante || lu.ids.length > 0;
};

/* ── 8. LA PORTE DU TOUR ────────────────────────────────────────────────── */
type FicheDuNumero = {
  id: string;
  nom: string;
  /** Son prénom d'usage, noté sur la fiche (7 novembre 2026, fiches_du_numero, 0172). */
  prenomUsage?: string;
  civilite?: CiviliteDuFil;
  auMasculin?: boolean;
  branchId?: string;
  familyId?: string;
  naissance?: string;
  /** Trouvée par son premier numéro : c'est elle qui écrit, d'ordinaire. */
  parPhone: boolean;
  /** Trouvée par sa famille, sans numéro à elle (un enfant). */
  parFamille?: boolean;
  numeros?: string[];
  /** Sa dernière venue honorée (fiches_du_numero, 0125). */
  derniereVenue?: { date: string; serviceIds: string[] };
  /** Son prochain rendez-vous, confirmé ou en attente, d'aujourd'hui ou
      plus tard (fiches_du_numero, 0125) : elle en a déjà un, la Maison
      répond elle-même. `suggere` (0211, 15 novembre 2026) : la Maison l'a
      proposé, elle n'a pas encore dit oui. */
  prochainRdv?: { date: string; time?: string; suggere?: boolean };
  /** SA TÊTE POUR LE PRIX (30 octobre 2026, Yéman : « si c'est un ancien
      client, le système reconnaît son nombre de locks grâce au numéro ») :
      son comptage, sa longueur, sa marge, son Juste Prix (`clients`). */
  tete?: TeteDuPrix;
  /** Ses prix fermes (`Client.prixFixes`) : ils passent avant tout calcul. */
  prixFixes?: Readonly<Record<string, number>>;
};

type PrestationDuTour = {
  id: string;
  name: string;
  categoryId: string;
  priceMode?: PriceMode;
  hidePrice?: boolean;
  consultationAvant?: boolean;
  durationMin?: number;
  /** Ouverte à la réservation en ligne, au jugement du serveur (la règle du
      site : non masquée, et une consultation ou un atelier réservable). */
  reservable: boolean;
  /** Son prix dépend de la longueur (`prixParLongueur`) ou du nombre de
      locks (calibre, tarif au lock, marches) : il faut le savoir pour le dire. */
  prixALaLongueur?: boolean;
  prixAuxLocks?: boolean;
};

/** UN PALIER DE LOCKS, comme la réservation du site le nomme : « jusqu’à 80
    locks », le calibre (« Jumbo ») et le nombre qui le représente. */
type PalierDuTour = { palier: string; nom: string; locks: number };

type AgendaDuTour = {
  branchId: string;
  prestations: readonly PrestationDuTour[];
  categories: { id: string; parentId?: string }[];
  /** Les formules rapides de la Maison (`mnd_vitrine_config.formulesRapides`). */
  formules: readonly { serviceIds: readonly string[] }[];
  /** La consultation de chaque parcours (creation, reparation, enfant). */
  consultationParParcours?: Partial<Record<Besoin, string>>;
  semaine: readonly HeureDeLaSemaine[];
  exceptions: readonly ExceptionDHoraire[];
  /** LES PLACES LIBRES de J+1 à l'horizon pour ces gestes, rangées dans le
      temps, calculées par le serveur sur l'instantané du tour (fauteuils,
      plafonds, murs et maîtres compris). Ni l'écran ni la cliente ne les
      calculent. */
  places: (serviceIds: readonly string[]) => readonly PlaceLibre[];
  /** LE PRIX DU CATALOGUE pour cette tête (30 octobre 2026), calculé par le
      serveur comme la réservation du site (calibre, longueur, Juste Prix sur
      l'Atelier). `undefined` : pas de prix à dire. Absent : l'automate ne dit
      aucun prix, comme avant. */
  prixDe?: (serviceId: string, tete: TeteDuPrix) => number | undefined;
  /** Les paliers de locks de la Maison, du plus petit au plus grand. */
  paliers?: readonly PalierDuTour[];
  /** LES PLACES D'UN SEUL MAÎTRE, son propre créneau rendu libre (le
      déplacement, 2 novembre 2026) : calculées par le serveur comme `places`,
      pour ce maître seul et la durée du rendez-vous. Absent : pas de
      déplacement seul, la place touchée passe à l'équipe comme avant. */
  placesDuMaitre?: (serviceIds: readonly string[], maitre: string, sauf: { date: string; time: string; dureeMin: number }) => readonly PlaceLibre[];
};

/** LE RENDEZ-VOUS QU'ELLE PEUT DÉPLACER (2 novembre 2026), lu frais par la
    fonction pour ce tour : celui que désigne le bouton « Changer l'heure » ou
    la réception (`deplacerDemande`), sinon le prochain de sa fiche. */
type RdvADeplacer = {
  id: string; updatedAt: string; clientId: string; date: string; time: string;
  maitre: string; serviceIds: string[]; dureeMin: number; status: string;
};

type ContexteLeger = {
  maintenantMs: number;
  /** Le numéro réduit, au format de Meta. */
  numero: string;
  tiroir?: TiroirDuNumero;
  reglage: ReglageDeLAutomate;
  fiches: readonly FicheDuNumero[];
  /** Aucun message de ce numéro avant ce tour. */
  premierMessage: boolean;
  main?: MainDuFil | null;
  /** L'instant du dernier message que la Maison a écrit à ce numéro, de sa
      main ou par un de ses envois (jamais un message de l'automate). */
  derniereParoleDeLaMaison?: string;
  /** Les réponses de la Maison (`mnd_reponses_maison`, le conseil). */
  conseil?: ConseilDeLaMaison;
};

type ContexteDuTour = ContexteLeger & {
  /** `carte` : le lien Google Maps de la branche ou des Paramètres. */
  maison: { nom: string; itineraire?: string; carte?: string };
  agenda?: AgendaDuTour;
  /** Le rendez-vous qu'elle peut déplacer seule (2 novembre 2026). */
  deplacement?: RdvADeplacer;
  /** Le déplacement est DEMANDÉ (le bouton « Changer l'heure » d'un message de
      Perle, ou la réception qui a compris « une autre heure ») : il s'ouvre
      même en plein parcours. */
  deplacerDemande?: boolean;
  /** Les prix du catalogue du jour (`prixDuCatalogue`), pour les jetons du conseil. */
  prix?: Readonly<Record<string, number>>;
};

type ParoleDuTour = 'silence' | 'main-silencieuse' | 'parle';

/** MINEURE, d'après sa date de naissance (AAAA-MM-JJ) : moins de dix-huit
    ans ce jour-là. Sans date lisible, on ne présume rien. */
function mineureWa(naissance: string | undefined, aujourdhuiIso: string): boolean {
  const n = /^(\d{4})-(\d{2})-(\d{2})/.exec(naissance ?? '');
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(aujourdhuiIso ?? '');
  if (!n || !a) return false;
  const age = Number(a[1]) - Number(n[1]) - (`${a[2]}-${a[3]}` < `${n[2]}-${n[3]}` ? 1 : 0);
  return age < 18;
}

/** LES FICHES QUE L'AUTOMATE PEUT SERVIR (relecture du 9 octobre 2026). En
    ESSAI, seules celles dont ce numéro est le PREMIER (`phone`) : le numéro
    d'essai de la direction, rangé en second numéro d'une proche ou trouvé
    par sa famille, ne doit jamais faire poser un rendez-vous d'essai
    CONFIRMÉ sur la fiche d'une vraie cliente (sa confirmation, son rappel). */
function fichesServies(ctx: Pick<ContexteLeger, 'reglage' | 'fiches'>): readonly FicheDuNumero[] {
  return ctx.reglage.mode === 'essai' ? ctx.fiches.filter((f) => f.parPhone) : ctx.fiches;
}

/** CELLE QUI ÉCRIT, quand on la sait : la seule fiche ADULTE dont ce numéro
    est le premier (relecture du 9 octobre 2026). Trouvée par son second
    numéro (un mari, une sœur), mineure (le numéro de sa maman), ou à
    plusieurs sur le même premier numéro : on ne sait pas qui écrit. On le
    lui demande (« Pour qui ? »), et rien de personne, ni son nom dans le
    salut ni sa dernière venue, n'est dit avant son choix. */
function titulaireDuNumero(fiches: readonly FicheDuNumero[], aujourdhuiIso: string): FicheDuNumero | undefined {
  const adultes = fiches.filter((f) => f.parPhone && !mineureWa(f.naissance, aujourdhuiIso));
  return adultes.length === 1 ? adultes[0] : undefined;
}

/** LA MAISON MÈNE DÉJÀ CETTE CONVERSATION : elle a écrit à ce numéro depuis
    moins d'une semaine (`LA_MAISON_A_PARLE_MS`), et personne ne l'a rendue à
    l'automate depuis. */
function laMaisonAParle(ctx: Pick<ContexteLeger, 'maintenantMs' | 'main' | 'derniereParoleDeLaMaison'>): boolean {
  const le = msWa(ctx.derniereParoleDeLaMaison);
  if (!Number.isFinite(le) || ctx.maintenantMs - le >= LA_MAISON_A_PARLE_MS) return false;
  const rendue = msWa(ctx.main?.rendueLe);
  return !(Number.isFinite(rendue) && rendue >= le);
}

/** LE TOUCHER « JE CONFIRME » DU RÉCAPITULATIF EN COURS (relecture du 9
    octobre 2026) : il pose le rendez-vous même au-delà du plafond. Elle a
    confirmé : elle ne doit jamais rester sans rien. */
function confirmeValide(etat: EtatDuFil | null | undefined, tour: TourDeLaCliente, courante: EtapeDuFil): boolean {
  const ch = lisLeChoix(tour.choix?.id);
  if (!etat || courante !== 'recap' || ch?.geste !== 'oui') return false;
  const depuis = etat.etape === courante ? etat.versionDeLEtape : (etat.versionAvantLaMain ?? etat.versionDeLEtape);
  return ch.version >= (depuis ?? 0) && ch.version <= etat.version;
}

/** QUI PARLE, AVANT DE LIRE L'AGENDA. `silence` : l'automate ne dit rien et
    n'écrit rien, l'équipe répond comme aujourd'hui. `main-silencieuse` : il
    passe la main sans un mot (un prix, un vocal, une photo, le plafond).
    `parle` : il répond. */
/** LES MESSAGES QUI COMPTENT POUR LE PLAFOND : ceux des dernières 24
    heures, depuis que l'équipe a rendu le fil (13 octobre 2026). Sans quoi
    un fil rendu après un plafond ou après une pose se taisait aussitôt. */
function envoisQuiComptent(envois: readonly string[], main: MainDuFil | null | undefined, ms: number): number {
  const rendue = msWa(main?.rendueLe);
  return envois.filter((e) => {
    const t = msWa(e);
    return ms - t < JOUR_WA && !(Number.isFinite(rendue) && t <= rendue);
  }).length;
}

/** LE PLAFOND DU FIL : dix messages, plus ceux de « un autre soin ? », de
    sa liste et de la liste des soins (six au plus, 13 octobre 2026). */
function plafondDuFil(etat: EtatDuFil | null | undefined): number {
  return PLAFOND_DE_L_AUTOMATE + Math.min(6, Math.max(0, etat?.panier?.horsPlafond ?? 0));
}

/** LES NUMÉROS D'ESSAI N'ONT PAS DE PLAFOND (30 octobre 2026, choix de
    Yéman : ses essais de la nuit coupés au dixième message, sans un mot).
    Le plafond garde les clientes d'une boucle avec un autre robot ; les
    numéros d'essai sont ceux de la direction. */
const sansPlafondWa = (reglage: ReglageDeLAutomate, numero: string): boolean =>
  reglage.numerosEssai.some((n) => cleWa(n) === cleWa(numero));

/** L'ÉTAPE DU TOUR (28 octobre 2026). Sur un « bonjour », la réception
    avait passé la main à l'équipe, la Maison fermée ; « Je veux un RDV » puis
    « Pour le jeudi à 9h » sont restés sans réponse (essai de Yéman, 0 h 42).
    Une main passée par la réception n'arrête pas une réservation : une envie
    de réserver rouvre le parcours (l'atelier, hors parcours, la reçoit comme
    au repos). Celle qu'une personne a prise (la pause) tient toujours, et
    celle de l'automate aussi. */
function etapeDuTour(
  etat: EtatDuFil | null | undefined, tour: TourDeLaCliente | null, main: MainDuFil | null | undefined, maintenantMs: number, pauseHeures: number,
): EtapeDuFil {
  const courante = etapeCourante(etat, main, maintenantMs, pauseHeures);
  if (courante === 'main' && etat?.mainDeLaReception && tour && intentionDeReserver(tour.texte)) return 'repos';
  return courante;
}

function jugeLaParole(
  etat: EtatDuFil | null | undefined, tour: TourDeLaCliente, ctx: ContexteLeger,
): { parole: ParoleDuTour; motif?: MotifDeLaMain } {
  const ms = ctx.maintenantMs;
  if (!numeroServi(ctx.reglage, ctx.numero, ctx.tiroir)) return { parole: 'silence' };
  if (pauseActive(ctx.main, ms)) return { parole: 'silence' };
  if (tour.waIds.length === 0) return { parole: 'silence' };
  const quand = msWa(tour.quand);
  if (Number.isFinite(quand) && ms - quand > TOUR_PERIME_MS) return { parole: 'silence' };
  const courante = etapeDuTour(etat, tour, ctx.main, ms, ctx.reglage.pauseHeures);
  if (courante === 'main' || courante === 'confirme') return { parole: 'silence' };
  const mots = motsReconnus(tour.texte, ms);
  const fiches = fichesServies(ctx);
  let parle = false;
  if (ETAPES_EN_COURS.includes(courante)) {
    if (tour.media) return { parole: 'main-silencieuse', motif: 'media' };
    /* Une question de prix en plein parcours : la réponse validée si le
       conseil en a une, sinon la main passe, comme avant (14 octobre 2026).
       Le prix d'une famille nommée ouvre sa liste, comme au repos (31 octobre
       2026, essai de Yéman : « Combien coûte une coloration ? » au
       récapitulatif passait la main en silence, et le fil se taisait). */
    if (mots.prix && !leConseilParle(tour.texte, ctx.conseil) && !familleNommeeWa(tour.texte)) return { parole: 'main-silencieuse', motif: 'prix' };
    parle = true;
  } else if (tour.choix && lisLeChoix(tour.choix.id)) {
    /* Un calibre touché dans la liste de la réception (27 octobre 2026) :
       c'est à elle de répondre, avec le prix de ce calibre. */
    parle = lisLeChoix(tour.choix.id)?.geste !== 'calibre';
  } else if (tour.media || mots.retard) {
    parle = false;
    /* LA RÈGLE DES SEPT JOURS EST LEVÉE · 14 octobre 2026, décision de la
       direction : « I need the automation to take the lead all the time ».
       Un rappel, une reprise, une confirmation ou un message de l'équipe ne
       font plus taire l'automate une semaine. Ce qui reste : la main de
       l'équipe quand une personne écrit (la pause, `pauseHeures`), un
       rendez-vous qu'elle a déjà, et les questions qu'il ne sait pas. */
  } else if (mots.deplacer || mots.annuler) {
    /* Un prix dans la même phrase : la Maison le lit elle-même, comme avant. */
    parle = !mots.prix;
  } else if (renvoieAUnRdv(tour.texte)) {
    /* ELLE PARLE D'UN RENDEZ-VOUS QU'ELLE A DÉJÀ (« je confirme », « à quelle
       heure ? ») : l'automate ne sait ni le confirmer ni le déplacer, la
       Maison répond elle-même. Depuis le 14 octobre 2026 (« le faire
       répondre »), il répond si le conseil reconnaît une question dans son
       message ; et un rendez-vous à venir sur sa fiche ne le fait plus
       taire : elle peut en réserver un autre. */
    parle = leConseilParle(tour.texte, ctx.conseil);
  } else if (mots.prix && familleNommeeWa(tour.texte)) {
    /* LE PRIX D'UNE FAMILLE NOMMÉE (30 octobre 2026) : « une coloration,
       c'est combien ? » ouvre la liste de ces gestes, et le prix se dit au
       choix. Avant le conseil : ses mots de prix (« combien », « prix »)
       menaient au prix d'une création. */
    parle = true;
  } else if (leConseilParle(tour.texte, ctx.conseil)) {
    /* LE CONSEIL (14 octobre 2026) : une question qu'une réponse validée
       reconnaît, ou le cuir chevelu qui inquiète. */
    parle = true;
  } else if (mots.prix) {
    parle = false;
  } else if (uneQuestionAutre(tour.texte, ms)) {
    /* Une question que la Maison n'a pas écrite : avec le conseil, la nuit,
       un accusé (« la Maison vous répond demain dès 9 h ») ; le jour, la
       Maison la lit elle-même, comme avant. */
    parle = conseilActif(ctx.conseil);
  } else if (intentionDeReserver(tour.texte)) {
    parle = true;
  } else if (ctx.premierMessage && fiches.length === 0) {
    parle = true;
  }
  if (!parle) return { parole: 'silence' };
  const envois = envoisQuiComptent(etat?.envois ?? [], ctx.main, ms);
  if (envois >= plafondDuFil(etat) && !confirmeValide(etat, tour, courante) && !sansPlafondWa(ctx.reglage, ctx.numero)) return { parole: 'main-silencieuse', motif: 'plafond' };
  return { parole: 'parle' };
}

const quiParle = (etat: EtatDuFil | null | undefined, tour: TourDeLaCliente, ctx: ContexteLeger): ParoleDuTour =>
  jugeLaParole(etat, tour, ctx).parole;

/* ── 9. CE QUE LE TOUR ÉCRIT ────────────────────────────────────────────
   Au « Je confirme » seulement : le rendez-vous, la demande (une inconnue)
   et la ligne d'envoi, posés ensemble par `pose_si_libre` sous verrou.
   Leurs identifiants viennent du message « Je confirme » : une seconde
   livraison ne crée rien. */
type RdvAPoser = {
  id: string;
  branchId: string;
  clientId: string;
  clientName: string;
  serviceIds: string[];
  date: string;
  time: string;
  dureeMin: number;
  status: 'confirmé';
  source: 'whatsapp';
  creeLe: string;
  note: string;
};

type DemandeAPoser = {
  id: string;
  genre: 'rdv';
  createdAt: string;
  branchId: string;
  prenom: string;
  civilite: CiviliteDuFil;
  telephone: string;
  besoin: Besoin;
  source: 'whatsapp';
  serviceIds: string[];
  date: string;
  time: string;
  apptId: string;
  consentementLe: string;
  statut: 'nouvelle';
};

type EnvoiAPoser = {
  id: string;
  branchId: string;
  type: 'confirmation';
  canal: 'whatsapp';
  apptId: string;
  clientId?: string;
  prenom: string;
  numero: string;
  dateRdv: string;
  heure: string;
  moment: string;
  statut: 'en cours';
  detail: string;
  quand: string;
};

type EcritureDuTour = { genre: 'pose'; rdv: RdvAPoser; demande?: DemandeAPoser; envoi: EnvoiAPoser };

type AlerteDeLAutomate = { titre: string; corps: string; url: string };

/** LE DÉPLACEMENT À ÉCRIRE (2 novembre 2026) : la fonction relit le
    rendez-vous, vérifie qu'il n'a pas bougé (`updatedAt`), que la place est
    libre pour SON maître sur un instantané frais, puis le déplace sous
    condition. Jamais un statut changé, jamais un nouveau rendez-vous. */
type DeplacementAPoser = {
  rdvId: string; updatedAt: string; branchId: string; clientId: string; maitre: string;
  serviceIds: string[]; dureeMin: number; avant: { date: string; time: string };
  date: string; time: string; prenom: string; numero: string;
};

/** Le verdict du déplacement : `deplace` (ou `deja`, rejoué), sinon une
    raison : la place prise (`creneau_*`), `modifie-entre-temps` (le verrou),
    `rdv-inconnu`, `rdv-clos` (annulé ou honoré entre-temps), `erreur`. */
type VerdictDuDeplacement =
  | { ok: true; verdict: 'deplace' | 'deja' }
  | { ok: false; raison: string };

type SortieDuTour = {
  messages: MessageSortant[];
  etat: EtatDuFil;
  ecritures: EcritureDuTour[];
  /** L'automate a pris ce tour : le webhook n'envoie pas sa notification
      habituelle (l'automate rend la sienne, `alerte`). */
  pris: boolean;
  alerte?: AlerteDeLAutomate;
  /** Un déplacement à écrire sous verrou (la place touchée, 2 novembre 2026). */
  deplacement?: DeplacementAPoser;
};

/** Le verdict de `pose_si_libre` (0125). */
type VerdictDeLaPose =
  | { ok: true; id: string; verdict?: 'pose' | 'deja' | 'deja_pose' }
  | { ok: false; raison: string };

/** L'ALERTE AU PERSONNEL : le prénom seul, jamais le texte qu'elle a écrit. */
function alerteDeLAutomate(o: {
  genre: 'pose' | 'main' | 'deplace'; prenom: string; numero: string; date?: string; time?: string; motif?: MotifDeLaMain;
}): AlerteDeLAutomate {
  const qui = o.prenom || 'Une cliente';
  if (o.genre === 'deplace') {
    return {
      titre: 'Rendez-vous déplacé par WhatsApp',
      corps: `${qui}, ${jourDitAvecAnnee(o.date ?? '')} à ${heureDite(o.time ?? '')}`,
      url: '/trone/#/calendrier',
    };
  }
  if (o.genre === 'pose') {
    return {
      titre: 'Nouveau rendez-vous par WhatsApp',
      corps: `${qui}, ${jourDitAvecAnnee(o.date ?? '')} à ${heureDite(o.time ?? '')}`,
      url: '/trone/#/calendrier',
    };
  }
  return {
    titre: 'WhatsApp · la main passe',
    corps: `${qui} · ${MOTIF_DIT[o.motif ?? 'demande']}`,
    url: `/trone/#/conversations?n=${o.numero}`,
  };
}

/** UNE CLÉ COURTE ET STABLE tirée d'un identifiant Meta : deux empreintes
    FNV-1a de 32 bits, en base 36. Le même message donne toujours la même
    clé ; deux messages, deux clés. */
function cleCourte(brut: string): string {
  const s = String(brut ?? '');
  let a = 0x811c9dc5;
  let b = 0x050c5d1f;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193) >>> 0;
  }
  return `${a.toString(36).padStart(7, '0')}${b.toString(36).padStart(7, '0')}`;
}

/** Les gestes, dits comme on parle : « A », « A et B », « A, B et C ». */
const gestesDitsWa = (noms: readonly string[]): string =>
  (noms.length <= 1 ? (noms[0] ?? '') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`);

/* ── 9 bis. LES GESTES DITS EN FRANÇAIS : le dictionnaire, la marque et le
   geste en toutes lettres vivent dans `gestes-en-francais.ts` (13 octobre
   2026), partagés avec le site. */
/** Le titre d'une ligne de liste, dans `place` signes (24, ou moins devant
    « + 1 ») : « Racines · Essentiel », sinon « Racines Essentiel »,
    sinon le geste seul, « Hydratation ». Jamais de mot coupé quand le geste
    tient. Sans mot français, le nom du catalogue. */
const titreEnFrancaisWa = (nom: string, place = 24): string => {
  const { marque, variante, sansNiveau } = litLaMarqueWa(nom);
  const g = GESTES_EN_FRANCAIS[marque];
  if (!g) return coupeWa(nom, place);
  const v = variante.toLowerCase();
  const repete = !v || v === g.court.toLowerCase() || v === g.long.toLowerCase()
    || (sansNiveau && (v.includes(g.court.toLowerCase()) || v.includes(g.long.toLowerCase())));
  /* Un sous-titre (« VÍVÍVÓ™ · Le Vivifiant ») ne se colle pas au geste
     sans point : « Activateur Le Vivifiant » ne se lit pas. */
  const essais = repete ? [g.long, g.court]
    : sansNiveau ? [`${g.court} · ${variante}`, g.long, g.court]
      : [`${g.court} · ${variante}`, `${g.court} ${variante}`, g.long, g.court];
  return essais.find((x) => x.length <= place) ?? coupeWa(g.court, place);
};

const gestesDitsEnFrancaisWa = (noms: readonly string[]): string => gestesDitsWa(noms.map(gesteDitEnFrancaisWa));

/** LE LIEN GOOGLE MAPS DE LA MAISON (13 octobre 2026) : « rajoute le lien de
    Google Maps sur l'itinéraire qu'on envoie aux clients » (Yéman). Le
    premier lien valable des candidats : celui de la branche (Système ›
    Branches, `mapsUrl`), puis celui des Paramètres (`mapsLink`). Seul un lien
    https de Google Maps passe ; le paramètre de partage `g_st` est ôté, rien
    d'autre n'est réécrit. Aucun : chaîne vide. */
function lienMapsWa(...candidats: unknown[]): string {
  const google = /^https:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})\/maps|maps\.google\.(?:com|[a-z]{2}|com?\.[a-z]{2}))(?:[/?#]|$)/i;
  for (const c of candidats) {
    const brut = String(c ?? '').trim();
    if (!google.test(brut)) continue;
    try {
      const u = new URL(brut);
      if (!u.searchParams.has('g_st')) return brut;
      u.searchParams.delete('g_st');
      return u.toString();
    } catch { continue; }
  }
  return '';
}

/** UN APPEL VIDE NE LAISSE PAS DE TRACE (13 octobre 2026). */
const sansAppelVide = (t: string): string => t
  .replace(/ +,/g, ',')
  .replace(/,(?:\s*,)+/g, ',')
  .replace(/,[ \t]*([?!:;])/g, ' $1')
  .replace(/,[ \t]*\./g, '.')
  .replace(/ {2,}/g, ' ');

/* VENIR À LA MAISON (29 octobre 2026, Yéman : « il y a cette photo moche de
   Google Maps qui va avec ») : le lien envoyé est celui du site, dont la carte
   est la Maison et qui ouvre aussitôt Google Maps sur la porte (le lien de la
   branche, lu à la construction du site). Le plan, dessiné par la Maison, part
   en image ; le long texte de l'itinéraire ne part plus, le plan le dit. */
const LIEN_POUR_VENIR = 'https://maisonmnd.com/venir/';
const PLAN_POUR_VENIR = 'https://maisonmnd.com/assets/itineraire/plan-depuis-super-u.png';

/** La ligne du lien, telle que la cliente la lit : la Maison sur Google Maps,
    par le site, seulement quand la Maison a donné son lien. */
const ligneGoogleMapsWa = (lien: string): string => (lien ? `Maison MND sur Google Maps : ${LIEN_POUR_VENIR}` : '');

/** Le mot sans la phrase qui annonce le plan (« Le plan pour venir suit ce
    message. »), quand le plan déjà reçu ne repart pas (31 octobre 2026).
    Vide si le mot n'était que cette phrase. */
const sansLAnnonceDuPlanWa = (texte: string): string =>
  texte.replace(/[^.!?\n]*\bplan\b[^.!?\n]*\bsui(?:t|vra|vent)\b[^.!?\n]*[.!?]?[ \t]*/giu, '').replace(/\n{3,}/g, '\n\n').trim();

/** ELLE DEMANDE LE CHEMIN (30 octobre 2026, Yéman : « comment venir chez
    vous », « envoie-moi la localisation ») : l'adresse, la localisation, un
    itinéraire, « vous êtes où ». Une adresse e-mail n'est pas un chemin.
    Les bords sont ceux des lettres (« où » finit sur une lettre accentuée,
    que `\b` ne voit pas). */
function demandeLeCheminWa(texte: string): boolean {
  const t = String(texte ?? '').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
  return [
    /(?<!\p{L})(?:localisation|localiser|g[ée]olocalisation|itin[ée]raire|google ?maps|plan d'acc[èe]s)(?!\p{L})/u,
    /(?<!\p{L})comment (?:venir|arriver|vous (?:trouver|rejoindre)|on (?:vient|arrive)|faire pour (?:venir|arriver|vous trouver))(?!\p{L})/u,
    /(?<!\p{L})o[uù] (?:[êe]tes[- ]vous|vous (?:trouvez|situez|[êe]tes)|se (?:trouve|situe) (?:la maison|votre)|est (?:la maison|situ[ée]e))(?!\p{L})/u,
    /(?<!\p{L})(?:vous [êe]tes|c'est|la maison est|se trouve)(?: situ[ée]e?s?)? o[uù](?!\p{L})/u,
    /(?<!\p{L})(?:votre|l'|ton|son) ?adresse(?!\p{L})(?! ?(?:e-?mail|mail|courriel|[ée]lectronique))/u,
    /(?<!\p{L})(?:envoie|envoyez|partage|partagez|donne|donnez)(?:[- ]?(?:moi|nous))? (?:la |votre |ta )?(?:loc|position)(?!\p{L})/u,
  ].some((r) => r.test(t));
}

/** ELLE EST EN ROUTE (30 octobre 2026, choix de Yéman sur « Je suis en
    route pour le shampooing » : « Bien noté », et le plan) : en route, en
    chemin, j'arrive, je quitte. Arrivée, devant la porte : pas de plan. */
function enRouteWa(texte: string): boolean {
  const t = String(texte ?? '').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
  return /(?<!\p{L})(?:en route|en chemin|j'arrive|je quitte|je me mets? en route|je me mettais en route)(?!\p{L})/u.test(t);
}

/** LES GESTES QU'ELLE NOMME (30 octobre 2026, Yéman : « Je veux un
    shampoing », et l'automate lui proposait sa coiffure de la dernière
    fois ; « il faut absolument qu'il puisse lire et reconnaître les services
    du catalogue et comprendre le besoin du client »). Ses mots désignent une
    famille du catalogue par sa marque (un shampoing : KLƆKLƆ), ou un mot que
    le nom porte (coiffure, tresses, nattes, vanilles, manucure, pédicure).
    Rien de reconnu : aucun. */
const MOTS_DES_GESTES_WA: Readonly<Record<string, RegExp>> = {
  'KLƆKLƆ': /(?<!\p{L})(?:(?:sh|ch)ampo+ings?|shampoo|lavages?|laver|kloklo)(?!\p{L})/u,
  'SÍNSIN': /(?<!\p{L})(?:res+errages?|res+errer|retwists?|racines?|sinsin)(?!\p{L})/u,
  'DÀNDÀN': /(?<!\p{L})(?:hydratation|hydrater|dandan)(?!\p{L})/u,
  'WÈWÈ': /(?<!\p{L})(?:purification|detox|wewe)(?!\p{L})/u,
  'VÍVÍVÓ': /(?<!\p{L})(?:activateur|vivivo)(?!\p{L})/u,
  'GBÌGBÌ': /(?<!\p{L})(?:reconstruction|renfort|gbigbi)(?!\p{L})/u,
  /* « des colorations », « teinture », « henné » (30 octobre 2026). */
  'YÈKPÈ': /(?<!\p{L})(?:couleurs?|colorations?|colorer|teintures?|teindre|henne|yekpe)(?!\p{L})/u,
};
const MOTS_DANS_LE_NOM_WA: readonly string[] = ['coiffure', 'tresse', 'natte', 'vanille', 'manucure', 'pedicure'];

/** UNE FAMILLE NOMMÉE, aux mots seuls (30 octobre 2026, Yéman : « quand un
    client veut faire une coloration et veut connaître les prix, le
    catalogue de la coloration ne s'ouvre pas ») : le juge parle avant toute
    lecture de l'agenda, il ne lit que les marques des familles. */
const familleNommeeWa = (texte: string): boolean => {
  const t = sansAccentsWa(texte);
  return !!t && Object.values(MOTS_DES_GESTES_WA).some((re) => re.test(t));
};

function prestationsDitesWa(texte: string, prestations: readonly { id: string; name: string }[]): string[] {
  const t = sansAccentsWa(texte);
  if (!t) return [];
  const marques = new Set(Object.keys(MOTS_DES_GESTES_WA).filter((m) => MOTS_DES_GESTES_WA[m].test(t)));
  const mots = MOTS_DANS_LE_NOM_WA.filter((m) => new RegExp(`(?<!\\p{L})${m}s?(?!\\p{L})`, 'u').test(t));
  if (marques.size === 0 && mots.length === 0) return [];
  return prestations.filter((s) => marques.has(litLaMarqueWa(s.name).marque)
    || mots.some((m) => new RegExp(`(?<!\\p{L})${m}`, 'u').test(sansAccentsWa(s.name)))).map((s) => s.id);
}

/** La consultation nommée dans une phrase : « la consultation Origine
    (KÒKÒ™ Origine) » ; sans mot français, « le Conseil et diagnostic ». */
const laConsultationDiteWa = (nom: string): string => {
  const { marque, variante } = litLaMarqueWa(nom);
  const g = GESTES_EN_FRANCAIS[marque];
  return g ? `la ${g.long.toLowerCase()}${variante ? ` ${variante}` : ''} (${nom})` : `le ${nom}`;
};

/** La durée, dite : 45 → « 45 min », 60 → « 1 h », 105 → « 1 h 45 ». */
const dureeDiteWa = (min: number): string => {
  const n = Math.max(0, Math.round(Number(min) || 0));
  if (!n) return '';
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
};

/** PLUSIEURS SOINS LE MÊME JOUR (13 octobre 2026) : après un rituel
    choisi, « Souhaitez-vous ajouter un autre soin ? », trois soins au plus
    dans un rendez-vous. */
const SOINS_PAR_RENDEZ_VOUS = 3;

/** Les marques des soins du cheveu, dans l'ordre où la liste les montre. */
const MARQUES_DES_SOINS: readonly string[] = ['DÀNDÀN', 'VÍVÍVÓ', 'WÈWÈ', 'GBÌGBÌ'];

/* ── LA LISTE DE L'ENTRETIEN, EN RUBRIQUES (30 octobre 2026) ────────────
   Yéman, sur la liste de son téléphone : « des noms qui ne sont pas
   facilement compréhensibles, le nom fon vient en fin ; il y a trois lavage
   essentiel, le client ne saura pas quoi choisir ». Maquette S6XZotKV…,
   ses choix : une liste en rubriques (Lavage et racines, Lavage seul,
   Racines seules, Autre chose), les titres par la gamme, la ligne du
   dessous dit ce que fait le geste, sa durée, puis le nom fon EN DERNIER.
   Jamais « express » : « ça dévalorise le service ». */
const RUBRIQUES_WA = { venues: 'Lavage et racines', lavages: 'Lavage seul', racines: 'Racines seules', autre: 'Autre chose' } as const;
/** Ce que fait chaque gamme, en mots simples (marque et gamme). */
const PROMESSES_WA: Readonly<Record<string, string>> = {
  'KLƆKLƆ Essentiel': 'Cuir chevelu et longueurs, rinçage soigné',
  'KLƆKLƆ Signature': 'Double shampoing, massage, huile de finition',
  'KLƆKLƆ Prestige': 'Bain d’huile, masque sous chaleur, styling',
  'SÍNSIN Essentiel': 'Lock par lock, coiffure de sortie',
  'SÍNSIN Signature': 'Tenue prolongée, visites espacées',
  /* Les soins, sans gamme : la marque seule. */
  'DÀNDÀN': 'Masque aux sept huiles végétales',
  'WÈWÈ': 'Détox du cuir chevelu et de la fibre',
  'VÍVÍVÓ': 'Massage crânien, plantes qui stimulent la pousse',
  'GBÌGBÌ': 'Renfort de la fibre',
  /* La couleur (30 octobre 2026), d'après les fiches du catalogue. */
  'YÈKPÈ Couleur': 'Henné, indigo et plantes, sans ammoniaque',
  'YÈKPÈ Éclat': 'Ravive une couleur déjà posée',
  'YÈKPÈ Lumière': 'Effet miroir, protéines de soie',
};
/** LES TITRES DE LA COULEUR (30 octobre 2026) : ses gestes ne sont pas des
    gammes ; « Couleur · Couleur » ne se lit pas. */
const TITRES_WA: Readonly<Record<string, string>> = {
  'YÈKPÈ Couleur': 'Couleur végétale',
  'YÈKPÈ Éclat': 'Raviver la couleur',
  'YÈKPÈ Lumière': 'Brillance des locks',
};
/** La famille de la couleur, dans la liste de l'entretien. */
const MARQUE_DE_LA_COULEUR = 'YÈKPÈ';
/** L'ordre des gestes de la couleur. */
const GESTES_DE_LA_COULEUR: readonly string[] = ['Couleur', 'Éclat', 'Lumière'];
/** L'ordre des gammes dans une rubrique. */
const GAMMES_WA: readonly string[] = ['Essentiel', 'Signature', 'Prestige'];
/** La longueur, telle qu'elle se touche et se lit. */
const LONGUEURS_WA: readonly { id: LongueurWa; titre: string; dite: string; indice: string }[] = [
  { id: 'court', titre: 'Court', dite: 'court', indice: 'Jusqu’aux épaules' },
  { id: 'mi-long', titre: 'Mi-long', dite: 'mi-long', indice: 'Des épaules aux omoplates' },
  { id: 'long', titre: 'Long', dite: 'long', indice: 'Au-delà des omoplates' },
];

/** « KLƆKLƆ™ Essentiel · Le Souffle » : la gamme « Essentiel » et le nom de
    la Maison « Le Souffle » (le premier segment après le point). */
const gammeEtNomWa = (nom: string): { marque: string; gamme: string; nomMaison: string } => {
  const { marque, variante, sansNiveau } = litLaMarqueWa(nom);
  const morceaux = String(nom ?? '').split(' · ').map((x) => x.trim());
  return { marque, gamme: sansNiveau ? '' : variante, nomMaison: (morceaux[1] ?? '').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim() };
};

/** Le nom fon, en dernier : « KLƆKLƆ™ · Le Souffle », ou la marque seule. */
const fonEnDernierWa = (nom: string): string => {
  const { marque, nomMaison } = gammeEtNomWa(nom);
  return nomMaison ? `${marque}™ · ${nomMaison}` : `${marque}™`;
};

/** UN NOMBRE DE LOCKS ÉCRIT (« environ 120 », « 200 locks ») : de 10 à 3 000. */
function locksEcritsWa(texte: string): number | null {
  const m = /(?<!\d)(\d{2,4})(?!\d)/.exec(String(texte ?? '').replace(/(\d)[\s.](\d{3})(?!\d)/g, '$1$2'));
  const n = m ? Number(m[1]) : Number.NaN;
  return Number.isFinite(n) && n >= 10 && n <= 3000 ? n : null;
}

/** UNE LONGUEUR ÉCRITE : « courtes », « mi-longues », « longues ». */
function longueurEcriteWa(texte: string): LongueurWa | null {
  const t = sansAccentsWa(texte);
  if (/\bmi[\s-]?longs?(ues?)?\b|\bmoyen(ne)?s?\b|\bomoplates?\b/.test(t)) return 'mi-long';
  if (/\bcourt(e|es|s)?\b|\bepaules?\b/.test(t)) return 'court';
  if (/\blong(ue|ues|s)?\b|\btres longs?\b/.test(t)) return 'long';
  return null;
}

/** « Je ne sais pas », « aucune idée », « pas compté ». */
const neSaitPasWa = (texte: string): boolean =>
  /\b(je ne sais pas|je sais pas|sais pas|aucune idee|pas d'idee|jamais compte|pas compte|je ne connais pas)\b/.test(sansAccentsWa(texte));

/* ── 10. L'ATELIER DU TOUR ──────────────────────────────────────────────
   Toutes les étapes se fabriquent ici, autour d'un état de travail `base`.
   `etapeSuivante` y joue un tour ; `suiteDeLaPose` y dit le verdict du
   verrou, sans faire monter la version (une seule écriture par tour). */
function atelierDuTour(ancien: EtatDuFil | null | undefined, tour: TourDeLaCliente | null, ctx: ContexteDuTour, memeVersion: boolean, reprise = false) {
  const ms = ctx.maintenantMs;
  const maintenant = isoWa(ms);
  const pauseH = ctx.reglage.pauseHeures;
  const aujourdhui = instantACotonou(ms).iso;
  const courante = tour || reprise ? etapeCourante(ancien, ctx.main, ms, pauseH) : (ancien?.etape ?? 'repos');
  const version = (ancien?.version ?? 0) + (memeVersion ? 0 : 1);

  const base: EtatDuFil = ancien
    ? { ...ancien, panier: { ...ancien.panier }, traites: [...ancien.traites], envois: [...ancien.envois] }
    : etatNeufDuFil(ctx.numero, maintenant);
  base.numero = ctx.numero;
  base.version = version;
  base.majLe = maintenant;
  base.envois = base.envois.filter((e) => ms - msWa(e) < JOUR_WA);
  if (tour) {
    base.traites = [...new Set([...base.traites, ...tour.waIds])].slice(-5);
    base.dernierEntrantQuand = tour.quand || maintenant;
  }
  if (courante !== base.etape) {
    if (ETAPES_EN_COURS.includes(courante)) {
      /* Rendue à l'automate : il reprend l'étape où il en était. */
      base.etape = courante;
      base.versionDeLEtape = base.versionAvantLaMain ?? base.versionDeLEtape;
      base.mainPasseeLe = undefined;
      base.motifMain = undefined;
      base.etapeAvantLaMain = undefined;
      base.versionAvantLaMain = undefined;
    } else {
      base.etape = courante;
    }
    base.ecarts = 0;
  }

  const agenda = ctx.agenda;
  const cats = agenda?.categories ?? [];
  const prestation = (id: string): PrestationDuTour | undefined => agenda?.prestations.find((s) => s.id === id);
  /** Réservable par l'automate : ouverte en ligne, et une consultation, ou
      un geste qui n'exige ni consultation ni devis. La règle du serveur
      (`reservable`) ET celle de la Maison (qualification) : une création ne
      passe jamais, même si le site l'avait laissée ouverte par erreur. */
  const reservableWa = (s: PrestationDuTour | undefined): boolean =>
    !!s && s.reservable && (estUneConsultation(s, cats) || (!exigeConsultation(s, cats) && priceModeOf(s) !== 'devis'));
  const directe = (s: PrestationDuTour | undefined): boolean => reservableWa(s) && !estUneConsultation(s!, cats);
  const nomsDe = (ids: readonly string[]): string[] => ids.map((id) => prestation(id)?.name ?? '').filter(Boolean);
  /** CE QU'ELLE A NOMMÉ (30 octobre 2026) : les gestes du catalogue que ses
      mots désignent, réservables ici, sans les versions Kids ni « avec votre
      produit » ; huit au plus, comme une liste. */
  const ditsDuTexte = (texte: string): string[][] =>
    prestationsDitesWa(texte, (agenda?.prestations ?? []).filter((s) => directe(s) && !/\bkids\b|avec votre (?:produit|couleur)/i.test(s.name)))
      .slice(0, 8).map((id) => [id]);

  /* ── Qui écrit, et comment on l'appelle ── */
  const fiches = fichesServies(ctx);
  const titulaire: FicheDuNumero | undefined = titulaireDuNumero(fiches, aujourdhui);
  /** Aucune adulte ne porte ce numéro en premier : celle qui écrit n'a
      peut-être pas de fiche. « Pour moi » la mène au parcours d'une inconnue
      (sa civilité, son prénom, sa demande). */
  const pourMoiPossible = !fiches.some((f) => f.parPhone && !mineureWa(f.naissance, aujourdhui));
  const appel = (): string => {
    if (titulaire) return appelDe({ name: titulaire.nom, prenomUsage: titulaire.prenomUsage, civilite: titulaire.civilite, auMasculin: titulaire.auMasculin });
    if (base.panier.civilite) return appelDe({ name: base.panier.prenom ?? '', civilite: base.panier.civilite });
    /* PERSONNE DE CONNU (13 octobre 2026) : ni fiche ni civilité choisie. On
       ne suppose plus Madame : la phrase se dit sans appel (`sansAppelVide`). */
    return '';
  };
  const ficheChoisie = (): FicheDuNumero | undefined => fiches.find((f) => f.id === base.panier.clientId);
  const prenomPourAlerte = (): string =>
    prenomDuNomWa(ficheChoisie()?.nom) || base.panier.prenom || prenomDuNomWa(titulaire?.nom) || '';
  const salut = (): string => {
    const min = instantACotonou(ms).min;
    return min >= 18 * 60 || min < 5 * 60 ? 'Bonsoir' : 'Bonjour';
  };
  const cotonou = heureDeCotonouSiBesoin(ctx.numero);
  const maisonNomWa = String(ctx.maison.nom || 'Maison MND').trim();

  /* ── Les briques des messages ── */
  const choix = (geste: string, argument?: string): string => idDeChoix(version, geste, argument);
  const sortieMaison = { id: choix('maison'), titre: 'Parler à la Maison' };
  /** Sans appel, la phrase ne garde pas de trace : « Quel rituel souhaitez-vous,
      ? » devient « Quel rituel souhaitez-vous ? », « Bonjour , bienvenue »
      devient « Bonjour, bienvenue ». Une phrase avec un appel ne change pas. */
  const propre = (corps: string): string => (appel() ? corps : sansAppelVide(corps));
  const texte = (etape: EtapeDuFil, corps: string): MessageSortant => ({ forme: 'texte', etape, corps: propre(corps) });
  const boutons = (etape: EtapeDuFil, corps: string, liste: { id: string; titre: string }[]): MessageSortant =>
    ({ forme: 'boutons', etape, corps: propre(corps), pied: PIED, boutons: [...liste, sortieMaison].slice(0, 3) });
  const liste = (etape: EtapeDuFil, corps: string, bouton: string, lignes: { id: string; titre: string; description?: string }[]): MessageSortant =>
    ({ forme: 'liste', etape, corps: propre(corps), pied: PIED, bouton, lignes: [...lignes.slice(0, 9), sortieMaison] });
  const relanceDite = (): string => `Touchez l'un des choix ci-dessous, ${appel()}, ou Parler à la Maison.`;

  const passe = (etape: EtapeDuFil): void => {
    if (base.etape !== etape) {
      base.etape = etape;
      base.depuis = maintenant;
      base.versionDeLEtape = version;
      base.ecarts = 0;
    }
  };

  const sortie = (messages: MessageSortant[], alerte?: AlerteDeLAutomate): SortieDuTour => {
    for (let i = 0; i < messages.length; i += 1) base.envois.push(maintenant);
    return { messages, etat: base, ecritures: [], pris: true, ...(alerte ? { alerte } : {}) };
  };

  /** LA MAIN PASSE. Le jour : « Une personne de la Maison vous répond ici ».
      La nuit ou un jour fermé : « La Maison vous répond demain dès 9 h ». */
  const laMainDite = (): string => {
    const quand = prochaineOuvertureDite(ms, agenda?.semaine ?? [], agenda?.exceptions ?? []);
    return quand === null
      ? `Une personne de la Maison vous répond ici, ${appel()}.`
      : `La Maison vous répond ${quand}, ${appel()}.`;
  };
  const laMain = (motif: MotifDeLaMain, dire: boolean, corps?: string, parLaReception = false): SortieDuTour => {
    if (ETAPES_EN_COURS.includes(base.etape)) {
      base.etapeAvantLaMain = base.etape;
      base.versionAvantLaMain = base.versionDeLEtape;
    } else {
      base.etapeAvantLaMain = undefined;
      base.versionAvantLaMain = undefined;
    }
    passe('main');
    base.mainPasseeLe = maintenant;
    base.motifMain = motif;
    base.mainDeLaReception = parLaReception || undefined;
    const messages = dire ? [texte('main', corps ?? laMainDite())] : [];
    return sortie(messages, alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte(), numero: ctx.numero, motif }));
  };
  const dire = (m: MessageSortant | null, motifSiRien: MotifDeLaMain = 'sans-place'): SortieDuTour =>
    (m ? sortie([m]) : laMain(motifSiRien, true));
  /** Ce tour n'est pas pour lui : rien ne s'écrit, la Maison le lit. */
  const silence = (): SortieDuTour => ({ messages: [], etat: ancien ?? base, ecritures: [], pris: false });

  /* ── Le conseil (14 octobre 2026) ── */
  const envoyables = (): { r: ReponseDeLaMaison; texte: string }[] => reponsesEnvoyables(ctx.conseil, ctx.prix);
  /** L'étape où « Continuer » la ramène : un parcours commencé, jamais le
      menu (de là, « Réserver » suit la réponse), ni le conseil lui-même. */
  const retiensOuReprendre = (): void => {
    if (base.etape === 'questions' || base.etape === 'reponse') return;
    base.panier.reprendre = ETAPES_EN_COURS.includes(base.etape) && base.etape !== 'besoin' ? base.etape : undefined;
  };
  const salutDuConseil = (avecSalut: boolean): string =>
    (avecSalut ? `${salut()} ${appel()}, bienvenue à la ${maisonNomWa}.\n\n` : '');
  const msgQuestions = (page: number, choisies?: readonly { r: ReponseDeLaMaison; texte: string }[], avecSalut = false): MessageSortant | null => {
    const toutes = choisies ?? envoyables();
    if (toutes.length === 0) return null;
    retiensOuReprendre();
    passe('questions');
    const par = toutes.length > 9 ? 8 : 9;
    const p = Math.max(0, Math.floor(page) || 0);
    const debut = p * par < toutes.length ? p * par : 0;
    const tranche = toutes.slice(debut, debut + par);
    const plus = !choisies && debut + par < toutes.length;
    const corps = choisies
      ? `Votre message touche plusieurs sujets, ${appel()}. Lequel voulez-vous lire ?`
      : `Voici les questions qu'on nous pose le plus, ${appel()}. Touchez la vôtre.`;
    return liste('questions', `${salutDuConseil(avecSalut)}${corps}`, 'Les questions', [
      ...tranche.map((e) => ({ id: choix('reponse', e.r.id), titre: e.r.titre, ...(e.r.description ? { description: e.r.description } : {}) })),
      ...(plus ? [{ id: choix('plus', String(p + 1)), titre: 'Plus de questions' }] : []),
    ]);
  };
  const msgReponse = (e: { r: ReponseDeLaMaison; texte: string }, avecSalut: boolean): MessageSortant => {
    retiensOuReprendre();
    passe('reponse');
    const suite = base.panier.reprendre
      ? [{ id: choix('reprendre'), titre: 'Continuer' }, { id: choix('questions'), titre: 'Une autre question' }]
      : [{ id: choix('reserver', e.r.mene), titre: 'Réserver' }, { id: choix('questions'), titre: 'Une autre question' }];
    return { ...boutons('reponse', `${salutDuConseil(avecSalut)}${e.texte}`, suite), reponseId: e.r.id, prixDuCatalogue: true };
  };
  /** LE CONSEIL RÉPOND À SON TEXTE, ou `null` s'il n'a rien à dire. */
  const questionDuTour = (texteDuTour: string, avecSalut: boolean): SortieDuTour | null => {
    const lu = lisLeConseil(texteDuTour, ctx.conseil);
    if (lu.sante) {
      const quand = prochaineOuvertureDite(ms, agenda?.semaine ?? [], agenda?.exceptions ?? []);
      const qui = quand === null ? 'Une personne de la Maison vous répond ici.' : `La Maison vous répond ${quand}.`;
      return laMain('sante', true, `Merci de nous le dire, ${appel()}. Ce que vous décrivez se regarde de près : la Maison ne conseille pas de soin à distance. ${qui} Si la gêne est forte ou s'étend, un médecin ou un dermatologue saura vous examiner.`);
    }
    if (lu.ids.length === 0) return null;
    const trouvees = envoyables().filter((e) => lu.ids.includes(e.r.id));
    if (trouvees.length === 1) return dire(msgReponse(trouvees[0], avecSalut));
    if (trouvees.length > 1) return dire(msgQuestions(0, trouvees, avecSalut), 'question');
    /* Reconnue, mais elle ne peut pas partir (un prix introuvable au
       catalogue du jour) : la Maison répond elle-même. */
    return laMain('question', true);
  };

  /* ── Les places ── */
  const tempsDe = (p: PlaceLibre): number => msWa(`${p.iso}T${p.heure}:00Z`);
  const chrono = (a: PlaceLibre, b: PlaceLibre): number => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : a.heure < b.heure ? -1 : a.heure > b.heure ? 1 : 0);
  const parJours = (places: readonly PlaceLibre[], combien: number): PlaceLibre[] => {
    if (combien <= 0) return [];
    const jours = new Map<string, { heure: string }[]>();
    for (const p of places) jours.set(p.iso, [...(jours.get(p.iso) ?? []), { heure: p.heure }]);
    return prochainesPlaces([...jours.entries()].map(([iso, heures]) => ({ iso, heures })), combien)
      .map((x) => ({ iso: x.iso, heure: x.place.heure }));
  };
  /** Deux places par jour au plus, sans compléter : le jour voulu passe en
      tête sans prendre toute la liste (la maquette : deux samedis, puis les
      autres jours). */
  const deuxParJour = (places: readonly PlaceLibre[], plafond: number): PlaceLibre[] => {
    const parJour = new Map<string, number>();
    for (const p of places) parJour.set(p.iso, (parJour.get(p.iso) ?? 0) + 1);
    const sansCompleter = [...parJour.values()].reduce((s, n) => s + Math.min(2, n), 0);
    return parJours(places, Math.min(plafond, sansCompleter));
  };
  const placesLibresDuPanier = (): PlaceLibre[] => {
    const ids = base.panier.serviceIds ?? [];
    if (!agenda || ids.length === 0) return [];
    /* UN DÉPLACEMENT (2 novembre 2026) : les places de son maître seul, sa
       propre place rendue libre, et sa place d'avant jamais reproposée. */
    const d = base.panier.deplacement;
    if (d && agenda.placesDuMaitre) {
      return [...agenda.placesDuMaitre(ids, d.maitre, { date: d.date, time: d.time, dureeMin: d.dureeMin })]
        .filter((p) => p.iso > aujourdhui && !(p.iso === d.date && p.heure === d.time)).sort(chrono);
    }
    return [...agenda.places(ids)].filter((p) => p.iso > aujourdhui).sort(chrono);
  };
  /** LE JOUR VOULU OÙ LA MAISON EST FERMÉE (30 octobre 2026, « lundi
      prochain m'arrangerait dans l'après-midi ») : il ne trie plus les
      places, le moment reste. Son nom (« lundi »), ou rien. */
  const jourFermeVoulu = (): string | null => {
    const j = base.panier.jourVoulu;
    if (!j) return null;
    const dow = /^\d{4}-\d{2}-\d{2}$/.test(j) ? dowDeIsoWa(j) : JOURS_LONGS_WA.indexOf(j);
    const h = (agenda?.semaine ?? []).find((x) => x.key === ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][dow]);
    return h?.closed ? JOURS_LONGS_WA[dow] : null;
  };
  const convient = (p: PlaceLibre): boolean => {
    const j = jourFermeVoulu() ? undefined : base.panier.jourVoulu;
    const okJour = !j || (/^\d{4}-\d{2}-\d{2}$/.test(j) ? p.iso === j : JOURS_LONGS_WA[dowDeIsoWa(p.iso)] === j);
    const m = base.panier.moment;
    const okMoment = !m || (m === 'matin' ? p.heure < '13:00' : p.heure >= '13:00');
    return okJour && okMoment;
  };
  /** Le jour qu'elle écarte (« pas samedi ») : ses places ne reviennent pas. */
  const evitee = (p: PlaceLibre): boolean => {
    const j = base.panier.jourEvite;
    return !!j && (/^\d{4}-\d{2}-\d{2}$/.test(j) ? p.iso === j : JOURS_LONGS_WA[dowDeIsoWa(p.iso)] === j);
  };
  /** Le jour et l'heure qu'elle a dits, quand les deux se lisent : un jour
      de la semaine se cherche parmi les places offertes. */
  const placeVoulue = (offertes: readonly PlaceLibre[]): PlaceLibre | null => {
    const h = base.panier.heureVoulue;
    const j = base.panier.jourVoulu;
    if (!h || !j || base.panier.jourChoisi) return null;
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(j) ? j : offertes.find((p) => JOURS_LONGS_WA[dowDeIsoWa(p.iso)] === j)?.iso;
    return iso ? { iso, heure: h } : null;
  };
  const preferenceDite = (): string => {
    const j = base.panier.jourVoulu;
    const m = base.panier.moment;
    const jour = !j ? '' : /^\d{4}-\d{2}-\d{2}$/.test(j)
      ? (j === isoPlusJoursWa(aujourdhui, 1) ? 'demain' : `le ${jourDitAvecAnnee(j)}`)
      : `le ${j}`;
    if (jour && m) return `${jour} ${m === 'matin' ? 'matin' : 'après-midi'}`;
    if (jour) return jour;
    return m === 'matin' ? 'le matin' : "l'après-midi";
  };

  const lignesDesPlaces = (sel: readonly PlaceLibre[]) => sel.map((p) => ({
    id: choix('place', `${p.iso.replace(/-/g, '')}-${p.heure.replace(':', '')}`),
    titre: titreDePlace(p.iso, p.heure),
    description: coupeWa(`${jourDitAvecAnnee(p.iso)} à ${heureDite(p.heure)}${cotonou}`, 72),
  }));

  const msgPlaces = (o: { intro?: string; relance?: boolean; proche?: PlaceLibre; exclure?: PlaceLibre } = {}): MessageSortant | null => {
    const toutes = placesLibresDuPanier()
      .filter((p) => !(o.exclure && p.iso === o.exclure.iso && p.heure === o.exclure.heure));
    if (toutes.length === 0) return null;
    /* Le jour qu'elle écarte ne revient pas, tant qu'il reste d'autres places. */
    const horsEvite = toutes.filter((p) => !evitee(p));
    const offertes = horsEvite.length > 0 ? horsEvite : toutes;
    let sel: PlaceLibre[];
    let intro = o.intro;
    /* L'HEURE QU'ELLE A DITE (30 octobre 2026, « demain 8h30 ») : les places
       qui l'entourent, tant qu'elle n'a pas choisi un autre jour. */
    const voulue = o.proche ? null : placeVoulue(offertes);
    if (o.proche || voulue) {
      const t0 = tempsDe(o.proche ?? voulue!);
      sel = [...offertes].sort((a, b) => Math.abs(tempsDe(a) - t0) - Math.abs(tempsDe(b) - t0) || chrono(a, b))
        .slice(0, PLACES_PROPOSEES).sort(chrono);
      if (voulue) {
        const jour = voulue.iso === isoPlusJoursWa(aujourdhui, 1) ? 'demain' : `le ${jourDitAvecAnnee(voulue.iso)}`;
        intro = intro ?? `Voici les places les plus proches de ${jour} à ${heureDite(voulue.heure)}, ${appel()}.`;
      }
    } else {
      const jour = base.panier.jourChoisi;
      const duJour = jour ? offertes.filter((p) => p.iso === jour) : [];
      if (jour && duJour.length > 0) {
        sel = parJours(duJour, PLACES_PROPOSEES);
        intro = intro ?? `Voici les places du ${jourDitAvecAnnee(jour)}, ${appel()}.`;
      } else {
        base.panier.jourChoisi = undefined;
        const voulues = offertes.filter(convient);
        const autres = offertes.filter((p) => !convient(p));
        const d = deuxParJour(voulues, PLACES_PROPOSEES);
        const a = deuxParJour(autres, PLACES_PROPOSEES - d.length);
        sel = [...d, ...a];
        /* Moins de sept : on complète, le jour voulu d'abord, dans l'ordre du temps. */
        const cle = (p: PlaceLibre): string => `${p.iso} ${p.heure}`;
        const pris = new Set(sel.map(cle));
        for (const p of [...voulues, ...autres]) {
          if (sel.length >= PLACES_PROPOSEES) break;
          if (!pris.has(cle(p))) { sel.push(p); pris.add(cle(p)); }
        }
        const ferme = jourFermeVoulu();
        if (ferme) {
          const m = base.panier.moment;
          intro = intro ?? `La Maison est fermée le ${ferme}, ${appel()}. Voici les places les plus proches${m ? (m === 'matin' ? ', le matin' : ", l'après-midi") : ''}.`;
        } else if ((base.panier.jourVoulu || base.panier.moment) && voulues.length === 0) {
          intro = intro ?? `Nous n'avons plus de place ${preferenceDite()} dans les ${ctx.reglage.horizonJours} prochains jours, ${appel()}. Voici les prochaines places.`;
        }
      }
    }
    base.panier.places = sel;
    passe('places');
    const corps = o.relance ? relanceDite() : (intro ?? `Voici les prochaines places, ${appel()}.`);
    return liste('places', corps, 'Voir les places', [
      ...lignesDesPlaces(sel),
      { id: choix('autre-jour'), titre: 'Un autre jour', description: 'les prochains jours ouverts' },
    ]);
  };

  const msgJours = (relance = false): MessageSortant | null => {
    const libres = placesLibresDuPanier();
    const horsEvite = libres.filter((p) => !evitee(p));
    const toutes = horsEvite.length > 0 ? horsEvite : libres;
    const compte = new Map<string, number>();
    for (const p of toutes) compte.set(p.iso, (compte.get(p.iso) ?? 0) + 1);
    const jours = [...compte.keys()].sort().slice(0, JOURS_PROPOSES);
    if (jours.length === 0) return null;
    base.panier.jourChoisi = undefined;
    passe('jours');
    return liste('jours', relance ? relanceDite() : `Quel jour vous conviendrait, ${appel()} ?`, 'Choisir un jour', jours.map((iso) => {
      const n = compte.get(iso) ?? 0;
      return { id: choix('jour', iso.replace(/-/g, '')), titre: titreDuJour(iso), description: `${n} ${n > 1 ? 'heures libres' : 'heure libre'}` };
    }));
  };

  /* ── Les étapes ── */
  const msgQui = (relance: boolean, avecSalut: boolean): MessageSortant => {
    passe('qui');
    const lignes = fiches.slice(0, pourMoiPossible ? 7 : 8).map((f) => ({
      id: choix('qui', f.id),
      titre: coupeWa(f === titulaire ? `Pour moi, ${prenomDeLaFicheWa(f)}` : `Pour ${prenomDeLaFicheWa(f)}`, 24),
    }));
    const corps = relance ? relanceDite()
      : avecSalut ? `${salut()} ${appel()}, merci de votre message. Pour qui est ce rendez-vous ?`
        : `Pour qui est ce rendez-vous, ${appel()} ?`;
    return liste('qui', corps, 'Choisir', [
      ...lignes,
      ...(pourMoiPossible ? [{ id: choix('moi'), titre: 'Pour moi' }] : []),
      { id: choix('autre-personne'), titre: 'Une autre personne' },
    ]);
  };

  const msgBesoin = (relance: boolean, avecSalut: boolean): MessageSortant => {
    passe('besoin');
    const pourQui = base.panier.pourQui;
    let corps: string;
    if (relance) corps = relanceDite();
    else if (pourQui) corps = `Comment pouvons-nous prendre soin de la couronne de ${pourQui}, ${appel()} ?`;
    else if (avecSalut && fiches.length === 0) corps = `${salut()} ${appel()}, bienvenue à la ${maisonNomWa}. Comment pouvons-nous prendre soin de votre couronne ?`;
    else if (avecSalut) corps = `${salut()} ${appel()}, merci de votre message. Comment pouvons-nous prendre soin de votre couronne ?`;
    else corps = `Comment pouvons-nous prendre soin de votre couronne, ${appel()} ?`;
    const ses = pourQui ? 'ses' : 'mes';
    return liste('besoin', corps, 'Choisir', [
      { id: choix('besoin', 'entretien'), titre: `Entretenir ${ses} locks` },
      { id: choix('besoin', 'creation'), titre: `Créer ${ses} locks` },
      { id: choix('besoin', 'reparation'), titre: `Réparer ${ses} locks` },
      ...(pourQui ? [] : [{ id: choix('besoin', 'enfant'), titre: 'Pour mon enfant' }]),
      ...(envoyables().length > 0 ? [{ id: choix('questions'), titre: 'Une question ?' }] : []),
    ]);
  };

  const venueReprenable = (f: FicheDuNumero | undefined): { date: string; serviceIds: string[] } | null => {
    const v = f?.derniereVenue;
    if (!v || !Array.isArray(v.serviceIds) || v.serviceIds.length === 0 || v.serviceIds.length > 6) return null;
    return v.serviceIds.every((id) => directe(prestation(id))) ? v : null;
  };

  const msgMeme = (relance: boolean, avecSalut: boolean): MessageSortant | null => {
    const v = venueReprenable(ficheChoisie());
    if (!v) return null;
    passe('meme');
    const gestes = gestesDitsEnFrancaisWa(nomsDe(v.serviceIds));
    const quand = jourDitAvecAnnee(v.date);
    const pourQui = base.panier.pourQui;
    const corps = relance ? relanceDite()
      : pourQui ? `La dernière venue de ${pourQui}, ${appel()} : ${gestes}, le ${quand}. Souhaitez-vous la même chose ?`
        : avecSalut ? `${salut()} ${appel()}, merci de votre message. Votre dernière venue : ${gestes}, le ${quand}. Souhaitez-vous la même chose ?`
          : `Votre dernière venue, ${appel()} : ${gestes}, le ${quand}. Souhaitez-vous la même chose ?`;
    return boutons('meme', corps, [
      { id: choix('meme'), titre: 'La même chose' },
      { id: choix('autre'), titre: 'Autre chose' },
    ]);
  };

  const titreDesGestes = (ids: readonly string[]): string => {
    const noms = nomsDe(ids);
    if (noms.length <= 1) return titreEnFrancaisWa(noms[0] ?? '');
    const suite = ` + ${noms.length - 1}`;
    return `${titreEnFrancaisWa(noms[0], 24 - suite.length)}${suite}`;
  };
  /** Sous le titre : la marque fon et la durée RÉSERVÉE (une heure au
      moins, comme l'agenda), « SÍNSIN™ Essentiel · 1 h ». Les noms se
      coupent, la durée reste (revue du 13 octobre 2026). */
  const descriptionDesGestes = (ids: readonly string[]): string => {
    const duree = dureeDiteWa(dureeDesPrestations(ids, agenda?.prestations ?? []));
    const suite = duree ? ` · ${duree}` : '';
    return `${coupeWa(gestesDitsWa(nomsDe(ids)), 72 - suite.length)}${suite}`;
  };

  /** LES SOINS DU CHEVEU (13 octobre 2026) : « dans Autre soin j'aimerais
      les soins DÀNDÀN, VÍVÍVÓ… » (Yéman). Ceux qui se réservent ici,
      reconnus à leur marque, sans les versions Kids ni « avec votre
      produit » ; en ajout, jamais un soin déjà pris ni au-delà de trois. */
  const soinsDuCheveu = (): string[][] => {
    const pris = base.panier.enAjout ? (base.panier.serviceIds ?? []) : [];
    if (pris.length >= SOINS_PAR_RENDEZ_VOUS) return [];
    const rang = (s: PrestationDuTour): number => MARQUES_DES_SOINS.indexOf(litLaMarqueWa(s.name).marque);
    return (agenda?.prestations ?? [])
      .filter((s) => directe(s) && rang(s) >= 0 && !pris.includes(s.id) && !/\bkids\b|avec votre produit/i.test(s.name))
      .sort((a, b) => rang(a) - rang(b) || a.name.localeCompare(b.name, 'fr'))
      .slice(0, 8).map((s) => [s.id]);
  };
  /** LA CONSULTATION DE RÉPARATION, à ajouter le même jour (13 octobre
      2026, « entretenir ET réparer ») : celle que la Maison a désignée
      pour la réparation, jamais une autre devinée. */
  const reparationAAjouter = (): string | null => {
    const id = agenda?.consultationParParcours?.reparation;
    const pris = base.panier.serviceIds ?? [];
    if (!id || pris.includes(id) || pris.length >= SOINS_PAR_RENDEZ_VOUS) return null;
    return reservableWa(prestation(id)) ? id : null;
  };

  /* ── La liste de l'entretien, en rubriques (30 octobre 2026) ── */
  /** Les gestes d'une famille qui se réservent ici, sans Kids ni « avec votre
      produit », rangés par gamme (Essentiel, Signature, Prestige). */
  const gestesDeLaFamille = (marque: string, max: number): PrestationDuTour[] => {
    const rang = (s: PrestationDuTour): number => {
      const i = GAMMES_WA.indexOf(gammeEtNomWa(s.name).gamme);
      return i < 0 ? GAMMES_WA.length : i;
    };
    return (agenda?.prestations ?? [])
      .filter((s) => directe(s) && litLaMarqueWa(s.name).marque === marque && !/\bkids\b|avec votre produit/i.test(s.name))
      .sort((a, b) => rang(a) - rang(b) || a.name.localeCompare(b.name, 'fr'))
      .slice(0, max);
  };
  /** LES GESTES DE LA COULEUR (30 octobre 2026) : Couleur, Éclat, Lumière ;
      celui que la Maison a nommé passe avant l'ancien du même geste. */
  const gestesDeLaCouleur = (): PrestationDuTour[] => {
    const rang = (s: PrestationDuTour): number => {
      const i = GESTES_DE_LA_COULEUR.indexOf(gammeEtNomWa(s.name).gamme);
      return i < 0 ? GESTES_DE_LA_COULEUR.length : i;
    };
    const sansNom = (s: PrestationDuTour): number => (gammeEtNomWa(s.name).nomMaison ? 0 : 1);
    return (agenda?.prestations ?? [])
      .filter((s) => directe(s) && litLaMarqueWa(s.name).marque === MARQUE_DE_LA_COULEUR && !/\bkids\b|avec votre (?:produit|couleur)/i.test(s.name))
      .sort((a, b) => rang(a) - rang(b) || sansNom(a) - sansNom(b) || a.name.localeCompare(b.name, 'fr'))
      .slice(0, 8);
  };
  /** La ligne du dessous : ce que fait le geste, la durée, le nom fon en dernier. */
  const dessousDuGeste = (s: PrestationDuTour): string => {
    const { marque, gamme } = gammeEtNomWa(s.name);
    const promesse = gamme ? PROMESSES_WA[`${marque} ${gamme}`] : PROMESSES_WA[marque];
    const duree = dureeDiteWa(dureeDesPrestations([s.id], agenda?.prestations ?? []));
    if (!promesse) return descriptionDesGestes([s.id]);
    /* Trop long : le nom de la Maison tombe d'abord, la phrase reste entière. */
    for (const fon of [fonEnDernierWa(s.name), `${marque}™`]) {
      const fin = [duree, fon].filter(Boolean).join(' · ');
      if (promesse.length + 3 + fin.length <= 72) return `${promesse} · ${fin}`;
    }
    const fin = [duree, `${marque}™`].filter(Boolean).join(' · ');
    return `${coupeWa(promesse, 72 - fin.length - 3)} · ${fin}`;
  };
  /** « Lavage · Essentiel », « Racines · Signature » ; sans gamme, le geste. */
  const titreDuGeste = (s: PrestationDuTour): string => {
    const { marque, gamme } = gammeEtNomWa(s.name);
    const propre = TITRES_WA[`${marque} ${gamme}`];
    if (propre) return propre;
    const g = GESTES_EN_FRANCAIS[marque];
    if (!g || !gamme) return titreEnFrancaisWa(s.name);
    return [`${g.court} · ${gamme}`, `${g.court} ${gamme}`].find((x) => x.length <= 24) ?? titreEnFrancaisWa(s.name);
  };
  /** DEUX LIGNES NE PORTENT JAMAIS LE MÊME TITRE : la seconde prend le nom de
      la Maison (« Lavage · Le Souffle »), sinon ses gestes, sinon son nom. */
  const titreDistinct = (titre: string, ids: readonly string[], vus: Set<string>): string => {
    if (!vus.has(titre)) return titre;
    const s = ids.length === 1 ? prestation(ids[0]) : undefined;
    const { marque, nomMaison } = gammeEtNomWa(s?.name ?? '');
    const g = GESTES_EN_FRANCAIS[marque];
    const essais = [...(g && nomMaison ? [`${g.court} · ${nomMaison}`] : []), titreDesGestes(ids), coupeWa(s?.name ?? titre, 24)];
    return essais.find((x) => x.length <= 24 && !vus.has(x)) ?? titre;
  };
  /** UNE VENUE LAVAGE ET RACINES (les formules de la Maison) : « Entretien ·
      Essentiel », la gamme de la reprise ; dessous « Lavage Le Souffle et
      reprise des racines · 2 h 20 · KLƆKLƆ™ + SÍNSIN™ ». Une autre formule
      garde le titre de ses gestes. */
  const ligneDeLaVenue = (ids: readonly string[]): { titre: string; description: string } => {
    const ps = ids.map((id) => prestation(id)).filter((s): s is PrestationDuTour => !!s);
    const lavage = ps.find((s) => litLaMarqueWa(s.name).marque === 'KLƆKLƆ');
    const racines = ps.find((s) => litLaMarqueWa(s.name).marque === 'SÍNSIN');
    if (ps.length !== 2 || !lavage || !racines) return { titre: titreDesGestes(ids), description: descriptionDesGestes(ids) };
    const r = gammeEtNomWa(racines.name);
    const l = gammeEtNomWa(lavage.name);
    const reprise = !r.nomMaison || /^la reprise$/i.test(r.nomMaison) ? 'reprise des racines' : r.nomMaison.replace(/^(la|le|l’|l')\s*/i, '').toLowerCase();
    const duree = dureeDiteWa(dureeDesPrestations(ids, agenda?.prestations ?? []));
    const fin = [duree, 'KLƆKLƆ™ + SÍNSIN™'].filter(Boolean).join(' · ');
    const debut = `Lavage${l.nomMaison ? ` ${l.nomMaison}` : ''} et ${reprise}`;
    return { titre: r.gamme ? `Entretien · ${r.gamme}` : titreDesGestes(ids), description: `${coupeWa(debut, 72 - fin.length - 3)} · ${fin}` };
  };

  /** LA LISTE EN RUBRIQUES : les deux venues que les clientes prennent le
      plus (les formules de la Maison), chaque lavage, chaque reprise, un
      soin, la Maison. `null` quand le catalogue n'a ni lavage ni reprise ici :
      la liste d'avant reprend. */
  const msgEntretien = (relance: boolean): MessageSortant | null => {
    const lavages = gestesDeLaFamille('KLƆKLƆ', 3);
    const racines = gestesDeLaFamille('SÍNSIN', 3);
    if (lavages.length === 0 && racines.length === 0) return null;
    const venues = (agenda?.formules ?? []).map((f) => [...f.serviceIds])
      .filter((ids) => ids.length >= 2 && ids.length <= 6 && ids.every((id) => directe(prestation(id))))
      .slice(0, 2);
    const desSoins = soinsDuCheveu().length > 0;
    /* La couleur a sa ligne, à côté d'un soin (30 octobre 2026) : sans elle,
       une cliente venue pour sa couleur ne la trouvait nulle part. */
    const couleurs = gestesDeLaCouleur();
    /* Dix lignes au plus avec la Maison : les reprises cèdent d'abord. */
    const place = 10 - venues.length - lavages.length - (desSoins ? 1 : 0) - (couleurs.length > 0 ? 1 : 0) - 1;
    const rangees: { ids: string[]; section: string; titre: string; description: string }[] = [
      ...venues.map((ids) => ({ ids, section: RUBRIQUES_WA.venues, ...ligneDeLaVenue(ids) })),
      ...lavages.map((s) => ({ ids: [s.id], section: RUBRIQUES_WA.lavages, titre: titreDuGeste(s), description: dessousDuGeste(s) })),
      ...racines.slice(0, Math.max(0, place)).map((s) => ({ ids: [s.id], section: RUBRIQUES_WA.racines, titre: titreDuGeste(s), description: dessousDuGeste(s) })),
    ];
    const vus = new Set<string>();
    for (const r of rangees) {
      r.titre = titreDistinct(r.titre, r.ids, vus);
      vus.add(r.titre);
    }
    passe('rituel');
    base.panier.rituels = rangees.map((r) => [...r.ids]);
    base.panier.offerts = rangees.map((r) => [...r.ids]);
    base.panier.enAjout = false;
    base.panier.dansLesSoins = false;
    base.panier.rubriques = true;
    const quels = [...new Set(soinsDuCheveu().map((ids) => GESTES_EN_FRANCAIS[litLaMarqueWa(prestation(ids[0])?.name ?? '').marque]?.long ?? '').filter(Boolean))];
    const lignes = [
      ...rangees.map((r, i) => ({ id: choix('rituel', String(i)), titre: r.titre, description: r.description, section: r.section })),
      ...(desSoins ? [{ id: choix('autre-soin'), titre: 'Un soin', description: coupeWa(gestesDitsWa(quels.map((q, i) => (i === 0 ? q : q.toLowerCase()))), 72), section: RUBRIQUES_WA.autre }] : []),
      ...(couleurs.length > 0 ? [{ id: choix('couleur'), titre: 'Une couleur', description: coupeWa(gestesDitsWa([...new Set(couleurs.map(titreDuGeste))].map((q, i) => (i === 0 ? q : q.toLowerCase()))), 72), section: RUBRIQUES_WA.autre }] : []),
    ];
    return {
      forme: 'liste', etape: 'rituel', pied: PIED, bouton: 'Choisir',
      corps: propre(relance ? relanceDite() : `Quel entretien souhaitez-vous, ${appel()} ?`),
      lignes: [...lignes.slice(0, 9), { ...sortieMaison, description: 'Une personne de la Maison vous répond', section: RUBRIQUES_WA.autre }],
    };
  };

  /* ── Le prix, dès le choix (30 octobre 2026) ──
     « Rajoute le prix une fois le client sélectionné » ; « si c'est un ancien
     client, le système reconnaît son nombre de locks grâce au numéro ; si
     c'est un nouveau client, demander le nombre de locks avant de finaliser
     le RDV » (Yéman). Sa fiche d'abord, puis ce qu'elle a dit ; la longueur
     n'est demandée que si un geste choisi se paie à la longueur. */
  const teteConnue = (): TeteDuPrix & { inconnus?: boolean } => {
    const f = ficheChoisie()?.tete;
    const dit = base.panier.tete ?? {};
    const locks = f?.locks && f.locks > 0 ? f.locks : dit.locks;
    const longueur = f?.longueur ?? dit.longueur;
    return {
      ...(locks ? { locks } : {}),
      ...(longueur ? { longueur } : {}),
      ...(f?.marge ? { marge: true } : {}),
      ...(f?.coef && f.coef > 0 && f.coef !== 1 ? { coef: f.coef } : {}),
      ...(dit.locksInconnus && !locks ? { inconnus: true } : {}),
    };
  };
  /** Les gestes du panier dont on dit le prix : aucun si une consultation,
      un devis ou un prix masqué s'y trouve (la consultation d'abord). */
  const gestesAuPrix = (): PrestationDuTour[] => {
    const ps = (base.panier.serviceIds ?? []).map((id) => prestation(id));
    if (!agenda?.prixDe || ps.length === 0 || ps.some((s) => !s || estUneConsultation(s, cats) || s.hidePrice || priceModeOf(s) === 'devis')) return [];
    return ps as PrestationDuTour[];
  };
  const prixFixeDuGeste = (id: string): number | undefined => {
    const v = ficheChoisie()?.prixFixes?.[id];
    return typeof v === 'number' && v > 0 ? Math.round(v) : undefined;
  };
  /** CE QU'IL MANQUE pour dire le prix : son nombre de locks, sa longueur, rien. */
  const ilManque = (): 'locks' | 'longueur' | null => {
    const tete = teteConnue();
    const ps = gestesAuPrix().filter((s) => prixFixeDuGeste(s.id) === undefined);
    if (ps.some((s) => s.prixAuxLocks) && !tete.locks && !tete.inconnus) return 'locks';
    if (ps.some((s) => s.prixALaLongueur) && !tete.longueur) return 'longueur';
    return null;
  };
  /** Le prix de chaque geste, [bas, haut] : égaux quand la tête est connue ;
      son nombre de locks ignoré, du plus petit palier au plus grand. */
  const prixDesGestes = (): { s: PrestationDuTour; prix: [number, number] }[] | null => {
    const tete = teteConnue();
    const paliers = agenda?.paliers ?? [];
    const out: { s: PrestationDuTour; prix: [number, number] }[] = [];
    for (const s of gestesAuPrix()) {
      const ferme = prixFixeDuGeste(s.id);
      if (ferme !== undefined) { out.push({ s, prix: [ferme, ferme] }); continue; }
      const { inconnus, ...pour } = tete;
      const essais = s.prixAuxLocks && !pour.locks
        ? paliers.map((p) => agenda!.prixDe!(s.id, { ...pour, locks: p.locks }))
        : [agenda!.prixDe!(s.id, pour)];
      const lus = essais.filter((x): x is number => typeof x === 'number' && x > 0);
      if (lus.length === 0) return null;
      out.push({ s, prix: [Math.min(...lus), Math.max(...lus)] });
    }
    return out.length > 0 ? out : null;
  };
  const prixDuPanierDit = (): string | null => {
    const p = prixDesGestes();
    if (!p) return null;
    const bas = p.reduce((n, x) => n + x.prix[0], 0);
    const haut = p.reduce((n, x) => n + x.prix[1], 0);
    return bas === haut ? prixDitWa(bas) : `de ${prixDitWa(bas).replace(/ F$/, '')} à ${prixDitWa(haut)}`;
  };
  const msgPrix = (): MessageSortant | null => {
    const p = prixDesGestes();
    const total = prixDuPanierDit();
    if (!p || !total) return null;
    const tete = teteConnue();
    const dit = (x: [number, number]): string => (x[0] === x[1] ? prixDitWa(x[0]) : `de ${prixDitWa(x[0]).replace(/ F$/, '')} à ${prixDitWa(x[1])}`);
    /* Ce que sa fiche a donné, et seulement ce qui a servi au prix. */
    const f = ficheChoisie()?.tete;
    const calcules = p.filter((x) => prixFixeDuGeste(x.s.id) === undefined);
    const deLaFiche = [
      calcules.some((x) => x.s.prixAuxLocks) && f?.locks ? `environ ${f.locks} locks` : '',
      calcules.some((x) => x.s.prixALaLongueur) && f?.longueur ? LONGUEURS_WA.find((l) => l.id === f.longueur)?.dite ?? '' : '',
    ].filter(Boolean).join(', ');
    const sa = base.panier.pourQui ? `la fiche de ${base.panier.pourQui}` : 'votre fiche';
    const selon = deLaFiche ? `, d’après ${sa} (${deLaFiche})` : '';
    const lignes = [
      p.length === 1 ? `${titreDuGeste(p[0].s)} : ${total}${selon}.` : `Votre rendez-vous : ${total}${selon}.`,
      ...(p.length > 1 ? [p.map((x) => `${titreDuGeste(x.s).replace(' · ', ' ')} ${dit(x.prix)}`).join(' · ')] : []),
      ...(tete.inconnus && p.some((x) => x.prix[0] !== x.prix[1]) ? ['Selon votre nombre de locks : nous les compterons ensemble à la Maison.'] : []),
    ];
    base.panier.horsPlafond = (base.panier.horsPlafond ?? 0) + 1;
    return { forme: 'texte', etape: base.etape, corps: lignes.join('\n'), prixDuCatalogue: true };
  };
  /** SON NOMBRE DE LOCKS, quand la fiche ne le dit pas : les paliers du site,
      et « Je ne sais pas ». */
  const msgLocks = (relance: boolean): MessageSortant | null => {
    const paliers = (agenda?.paliers ?? []).slice(0, 7);
    if (paliers.length === 0) return null;
    passe('locks');
    if (!relance) base.panier.horsPlafond = (base.panier.horsPlafond ?? 0) + 1;
    const pour = base.panier.pourQui ? `les locks de ${base.panier.pourQui}` : 'vos locks';
    return liste('locks', relance ? relanceDite() : `Pour vous donner le prix juste, ${appel()} : combien de locks environ ? Comptez ${pour} à peu près, ou touchez « Je ne sais pas ».`, 'Choisir', [
      ...paliers.map((p) => ({ id: choix('locks', String(p.locks)), titre: coupeWa(p.palier.charAt(0).toUpperCase() + p.palier.slice(1), 24), description: `Calibre ${p.nom}` })),
      { id: choix('locks', 'inconnu'), titre: 'Je ne sais pas', description: 'Nous les compterons ensemble à la Maison' },
    ]);
  };
  const msgLongueur = (relance: boolean): MessageSortant => {
    passe('longueur');
    if (!relance) base.panier.horsPlafond = (base.panier.horsPlafond ?? 0) + 1;
    const deja = !!(base.panier.tete?.locks || base.panier.tete?.locksInconnus);
    const question = deja ? `Et leur longueur, ${appel()} ?` : `Pour vous donner le prix juste, ${appel()} : quelle est la longueur de vos locks ?`;
    return liste('longueur', relance ? relanceDite() : question, 'Choisir',
      LONGUEURS_WA.map((l) => ({ id: choix('longueur', l.id), titre: l.titre, description: l.indice })));
  };
  /** APRÈS LE CHOIX : ce qu'il manque se demande ; sinon le prix, puis la
      suite (« un autre soin ? » ou les places). */
  const apresLeChoix = (suite: 'rituel' | 'places'): SortieDuTour => {
    base.panier.apresLePrix = suite;
    const manque = ilManque();
    if (manque === 'locks') { const m = msgLocks(false); if (m) return dire(m); }
    if (manque === 'longueur') return dire(msgLongueur(false));
    return avecLePrix(suite);
  };
  const avecLePrix = (suite: 'rituel' | 'places'): SortieDuTour => {
    base.panier.apresLePrix = undefined;
    const prix = msgPrix();
    const apres = suite === 'places' ? dire(msgPlaces({})) : apresLeRituel();
    if (!prix || apres.messages.length === 0) return apres;
    base.envois.push(maintenant);
    return { ...apres, messages: [prix, ...apres.messages] };
  };
  /** Sa réponse sur sa tête : la question suivante, ou le prix et la suite. */
  const teteDite = (dit: { locks?: number; longueur?: LongueurWa; locksInconnus?: boolean }): SortieDuTour => {
    base.panier.tete = { ...(base.panier.tete ?? {}), ...dit };
    return apresLeChoix(base.panier.apresLePrix ?? 'rituel');
  };

  const sontDesConsultations = (offres: readonly string[][]): boolean =>
    offres.length > 0 && offres.every((ids) => ids.length === 1 && !!prestation(ids[0]) && estUneConsultation(prestation(ids[0])!, cats));

  const msgRituel = (relance: boolean, offres: string[][], ajout = false, soins = false): MessageSortant | null => {
    const valables = offres.filter((ids) => ids.length > 0 && ids.every((id) => reservableWa(prestation(id)))).slice(0, 8);
    if (valables.length === 0) return null;
    passe('rituel');
    base.panier.rituels = valables.map((ids) => [...ids]);
    if (!ajout && !soins) base.panier.offerts = valables.map((ids) => [...ids]);
    if (!ajout && !soins) base.panier.rubriques = undefined;
    base.panier.enAjout = ajout;
    base.panier.dansLesSoins = soins;
    if ((ajout || soins) && !relance) base.panier.horsPlafond = (base.panier.horsPlafond ?? 0) + 1;
    const consultations = sontDesConsultations(valables);
    const corps = relance ? relanceDite()
      : ajout ? `Quel soin ajouter, ${appel()} ?`
        : soins ? `Quel soin souhaitez-vous, ${appel()} ?`
          : consultations ? `Quelle consultation souhaitez-vous, ${appel()} ?` : `Quel rituel souhaitez-vous, ${appel()} ?`;
    const reparation = agenda?.consultationParParcours?.reparation;
    /* « Autre soin » ouvre la liste des soins, s'il y en a, qu'on n'y est
       pas déjà et qu'elle n'est pas déjà toute là ; sinon il passe la main,
       comme avant. */
    const dejaLa = (ids: string[]): boolean => valables.some((v) => v.length === ids.length && v.every((x, k) => x === ids[k]));
    const desSoins = !soins && soinsDuCheveu().some((ids) => !dejaLa(ids));
    const quels = [...new Set(soinsDuCheveu().map((ids) => GESTES_EN_FRANCAIS[litLaMarqueWa(prestation(ids[0])?.name ?? '').marque]?.long ?? '').filter(Boolean))];
    /* Le nom fon en dernier (30 octobre 2026) : un geste dit ce qu'il fait,
       une venue lavage et racines se nomme comme dans la liste en rubriques. */
    const ligneDe = (ids: string[]): { titre: string; description: string } => {
      const s = ids.length === 1 ? prestation(ids[0]) : undefined;
      if (s && !estUneConsultation(s, cats)) return { titre: titreDuGeste(s), description: dessousDuGeste(s) };
      return ids.length > 1 ? ligneDeLaVenue(ids) : { titre: titreDesGestes(ids), description: descriptionDesGestes(ids) };
    };
    const vus = new Set<string>();
    const rangees = valables.map((ids, i) => {
      const r = ids.length === 1 && ids[0] === reparation && ajout
        ? { id: choix('rituel', String(i)), titre: 'Réparer mes locks', description: coupeWa(`consultation d'abord · ${descriptionDesGestes(ids)}`, 72) }
        : { id: choix('rituel', String(i)), ...ligneDe(ids) };
      r.titre = titreDistinct(r.titre, ids, vus);
      vus.add(r.titre);
      return r;
    });
    return liste('rituel', corps, 'Choisir', [
      ...rangees,
      ...(consultations ? [] : [{ id: choix('autre-soin'), titre: 'Autre soin',
        description: desSoins ? coupeWa(gestesDitsWa(quels), 72) : 'une personne de la Maison vous répond' }]),
    ]);
  };

  /** LES SOINS QU'ELLE PEUT ENCORE AJOUTER : les offres du premier choix,
      moins ce qu'elle a déjà pris (une formule dont elle a pris un geste
      offre le reste), sans dépasser trois soins, sans doublon. Jamais un
      second geste d'une famille déjà prise (30 octobre 2026 : la liste en
      rubriques offre trois lavages, un seul se prend). */
  const soinsAAjouter = (): string[][] => {
    const pris = base.panier.serviceIds ?? [];
    const marqueDe = (id: string): string => litLaMarqueWa(prestation(id)?.name ?? '').marque;
    const prises = new Set(pris.map(marqueDe).filter((m) => !!GESTES_EN_FRANCAIS[m]));
    const vus = new Set<string>();
    return (base.panier.offerts ?? [])
      .map((ids) => ids.filter((id) => !pris.includes(id) && !prises.has(marqueDe(id))))
      .filter((ids) => ids.length > 0 && pris.length + ids.length <= SOINS_PAR_RENDEZ_VOUS && ids.every((id) => directe(prestation(id))))
      .filter((ids) => { const cle = [...ids].sort().join('+'); if (vus.has(cle)) return false; vus.add(cle); return true; });
  };

  const msgEncore = (relance: boolean): MessageSortant => {
    passe('encore');
    if (!relance) base.panier.horsPlafond = (base.panier.horsPlafond ?? 0) + 1;
    return boutons('encore', relance ? relanceDite() : `Souhaitez-vous ajouter un autre soin le même jour, ${appel()} ?`, [
      { id: choix('encore'), titre: 'Ajouter un soin' },
      { id: choix('suffit'), titre: "Non, c'est tout" },
    ]);
  };

  /** Un rituel choisi : un autre soin ? Trois soins, ou plus rien à
      ajouter : droit aux places. */
  const apresLeRituel = (): SortieDuTour =>
    ((base.panier.serviceIds ?? []).length >= SOINS_PAR_RENDEZ_VOUS || aAjouter().length === 0 ? dire(msgPlaces({})) : dire(msgEncore(false)));

  /** CE QU'ELLE PEUT AJOUTER : les formules qui restent, puis la consultation
      de réparation ; à défaut, les soins du cheveu (13 octobre 2026). */
  const aAjouter = (): string[][] => {
    const r = reparationAAjouter();
    const restes = soinsAAjouter();
    /* La liste en rubriques ne porte pas les soins (30 octobre 2026) : le
       lavage et les racines pris, les soins du cheveu viennent d'eux-mêmes. */
    const pris = base.panier.serviceIds ?? [];
    const soins = restes.length > 0 ? [] : soinsDuCheveu().filter((ids) => !ids.some((id) => pris.includes(id)));
    const liste = [...restes, ...soins, ...(r ? [[r]] : [])];
    return liste.length > 0 ? liste : soinsDuCheveu();
  };

  /** « Ajouter un soin » : la liste de ce qui reste ; plus rien, les places. */
  const ajouteUnSoin = (relance: boolean): SortieDuTour =>
    dire(msgRituel(relance, aAjouter(), true) ?? msgPlaces({}));

  const msgCivilite = (relance: boolean): MessageSortant => {
    passe('civilite');
    return liste('civilite', relance ? relanceDite() : 'Pour inscrire votre rendez-vous, comment devons-nous vous appeler ?', 'Choisir', [
      { id: choix('civ', 'madame'), titre: 'Madame' },
      { id: choix('civ', 'mademoiselle'), titre: 'Mademoiselle' },
      { id: choix('civ', 'monsieur'), titre: 'Monsieur' },
    ]);
  };

  const msgPrenom = (relance: boolean): MessageSortant => {
    passe('prenom');
    const civ = appelDe({ civilite: base.panier.civilite });
    return boutons('prenom', relance
      ? `Écrivez simplement votre prénom, ${civ}, ou touchez Parler à la Maison.`
      : `Et votre prénom, ${civ} ? Écrivez-le simplement dans un message, en réponse.`, []);
  };

  const quandDuPanier = (): string =>
    `${jourDitAvecAnnee(base.panier.date ?? '')} à ${heureDite(base.panier.time ?? '')}${cotonou}`;

  const msgRecap = (relance: boolean): MessageSortant | null => {
    const p = base.panier;
    if (!p.date || !p.time || !p.serviceIds?.length) return null;
    passe('recap');
    const gestes = gestesDitsEnFrancaisWa(nomsDe(p.serviceIds));
    const de = p.pourQui ? `le rendez-vous de ${p.pourQui}` : 'votre rendez-vous';
    /* Le prix dit au choix se redit ici (30 octobre 2026). */
    const prix = prixDuPanierDit();
    const corps = relance ? relanceDite()
      : `Voici ${de}, ${appel()} : ${gestes}${prix ? `, ${prix}` : ''}, ${quandDuPanier()}, à la ${maisonNomWa}. Nous le posons ?`;
    return { ...boutons('recap', corps, [
      { id: choix('oui'), titre: 'Je confirme' },
      { id: choix('autre-heure'), titre: 'Une autre heure' },
    ]), ...(prix ? { prixDuCatalogue: true } : {}) };
  };

  const renvoie = (etape: EtapeDuFil, relance: boolean): SortieDuTour => {
    switch (etape) {
      case 'qui': return dire(msgQui(relance, false));
      case 'besoin': return dire(msgBesoin(relance, false));
      case 'meme': return dire(msgMeme(relance, false) ?? msgBesoin(relance, false));
      case 'rituel': return base.panier.dansLesSoins
        ? dire(msgRituel(relance, soinsDuCheveu(), !!base.panier.enAjout, true) ?? msgPlaces({}))
        : base.panier.enAjout
        ? ajouteUnSoin(relance)
        : base.panier.rubriques
        ? dire(msgEntretien(relance) ?? msgRituel(relance, base.panier.rituels ?? []), 'autre-soin')
        : dire(msgRituel(relance, base.panier.rituels ?? []), 'autre-soin');
      case 'locks': {
        const m = msgLocks(relance);
        return m ? dire(m) : avecLePrix(base.panier.apresLePrix ?? 'rituel');
      }
      case 'longueur': return dire(msgLongueur(relance));
      case 'encore': return dire(msgEncore(relance));
      case 'places': return dire(msgPlaces({ relance }));
      case 'jours': return dire(msgJours(relance));
      case 'civilite': return dire(msgCivilite(relance));
      case 'prenom': return dire(msgPrenom(relance));
      case 'recap': return dire(msgRecap(relance) ?? msgPlaces({}));
      case 'questions':
      case 'reponse': return dire(msgQuestions(0), 'question');
      default: return laMain('erreur', true);
    }
  };

  const ecart = (): SortieDuTour => {
    base.ecarts = (base.ecarts ?? 0) + 1;
    if (base.ecarts >= ECARTS_AVANT_LA_MAIN) return laMain('ecarts', true);
    return renvoie(base.etape, true);
  };

  /* ── Les gestes ── */
  /** CE QU'ELLE A NOMMÉ PASSE AVANT « LA MÊME CHOSE » (30 octobre 2026) :
      la liste de ces gestes-là (« Pour votre lavage, quel rituel
      souhaitez-vous ? »). Ajouter un soin puise ensuite dans les soins du
      cheveu, jamais un second lavage. */
  const msgDits = (avecSalut: boolean): MessageSortant | null => {
    const couleur = gestesDeLaCouleur().map((s) => s.id);
    const dits = (base.panier.dits ?? []).filter((ids) => ids.every((id) => directe(prestation(id))))
      /* La couleur dans son ordre : Couleur, Éclat, Lumière. */
      .sort((a, b) => (couleur.includes(a[0]) && couleur.includes(b[0]) ? couleur.indexOf(a[0]) - couleur.indexOf(b[0]) : 0));
    base.panier.dits = undefined;
    if (dits.length === 0) return null;
    /* Elle demande le prix (30 octobre 2026) : la liste, même si le geste
       était dans sa dernière venue, et le prix vient au choix. */
    const auPrix = motsReconnus(tour?.texteDOrigine ?? tour?.texte ?? '', ms).prix;
    const prixAuChoix = auPrix && !!agenda?.prixDe
      && dits.every((ids) => ids.every((id) => { const s = prestation(id); return !!s && !s.hidePrice && priceModeOf(s) !== 'devis'; }));
    /* Ce qu'elle nomme était dans sa dernière venue (« pour mes racines »,
       après un resserrage) : « la même chose » reste la bonne question. */
    const v = auPrix ? null : venueReprenable(ficheChoisie());
    const marqueDe = (id: string): string => litLaMarqueWa(prestation(id)?.name ?? '').marque;
    const siennes = new Set((v?.serviceIds ?? []).map(marqueDe).filter((x) => !!GESTES_EN_FRANCAIS[x]));
    const marques = [...new Set(dits.map(([id]) => marqueDe(id)).filter((x) => !!GESTES_EN_FRANCAIS[x]))];
    const sansMarque = dits.filter(([id]) => !GESTES_EN_FRANCAIS[marqueDe(id)]);
    const dansSaVenue = marques.every((x) => siennes.has(x)) && (sansMarque.length === 0 || sansMarque.some(([id]) => !!v?.serviceIds.includes(id)));
    if (v && dansSaVenue) return null;
    /* DEUX GESTES NOMMÉS ENSEMBLE (30 octobre 2026, « Shampooing et
       reserrage ») : les formules qui les réunissent, en un seul choix ;
       sans formule, les gestes un à un, et « Ajouter un soin » repropose
       les autres. */
    const ensemble = marques.length > 1
      ? (agenda?.formules ?? []).map((f) => [...f.serviceIds])
        .filter((ids) => ids.length > 0 && ids.length <= SOINS_PAR_RENDEZ_VOUS && ids.every((id) => directe(prestation(id)))
          && marques.every((x) => ids.some((id) => marqueDe(id) === x)))
        .slice(0, 8)
      : [];
    const m = msgRituel(false, ensemble.length > 0 ? ensemble : dits);
    if (!m) return null;
    base.panier.besoin = 'entretien';
    base.panier.offerts = ensemble.length === 0 && marques.length > 1 ? dits : [];
    /* « votre lavage », « vos racines » (le pluriel du 30 octobre 2026). */
    const noms = sansMarque.length === 0 ? marques.map((x) => GESTES_EN_FRANCAIS[x].court.toLowerCase()).map((n) => (/s$/.test(n) ? `vos ${n}` : `votre ${n}`)) : [];
    const question = noms.length > 0 ? `Pour ${noms.join(' et ')}, quel rituel souhaitez-vous` : 'Quel rituel souhaitez-vous';
    const prixDit = prixAuChoix ? ' Choisissez-en un : nous vous donnons son prix.' : '';
    return { ...m, corps: propre(avecSalut ? `${salut()} ${appel()}, merci de votre message. ${question} ?${prixDit}` : `${question}, ${appel()} ?${prixDit}`) };
  };

  const pourLaFiche = (f: FicheDuNumero, avecSalut: boolean): SortieDuTour => {
    base.panier.clientId = f.id;
    /* Sans titulaire, celle qui écrit n'est pas cette fiche : on parle
       « de Kemi », jamais « de votre » dernière venue. */
    base.panier.pourQui = f.id !== titulaire?.id ? prenomDeLaFicheWa(f) : undefined;
    return dire(msgDits(avecSalut) ?? msgMeme(false, avecSalut) ?? msgBesoin(false, avecSalut));
  };

  /** DÉCALER (30 octobre 2026, choix de Yéman : « proposer de nouvelles
      places ») : les places de sa dernière venue, à toucher ; la place
      touchée passe à l'équipe, qui déplace le rendez-vous. L'automate ne
      déplace jamais seul. Sans titulaire, sans venue ou sans place : rien
      ici, la main passe comme avant. */
  const deplaceLeRendezVous = (mots: MotsDuTour): SortieDuTour | null => {
    /* SEULE, SOUS VERROU (2 novembre 2026, choix de Yéman) : le rendez-vous
       lu par la fonction, les places de son maître ; la place touchée le
       déplace. Sans lui, le repli d'avant : la place touchée passe à
       l'équipe. */
    const r = ctx.deplacement;
    const sienne = r ? fiches.find((f) => f.id === r.clientId) : undefined;
    if (r && sienne && agenda?.placesDuMaitre && ['confirmé', 'en attente'].includes(r.status) && r.date >= aujourdhui) {
      const pourQui = sienne.id !== titulaire?.id ? prenomDeLaFicheWa(sienne) : undefined;
      /* « Décaler mon rendez-vous de samedi 10 h » : ce jour et cette heure
         nomment le rendez-vous, pas la place voulue. */
      const leSien = (j: string): boolean => j === r.date || (!/^\d{4}-\d{2}-\d{2}$/.test(j) && JOURS_LONGS_WA[dowDeIsoWa(r.date)] === j);
      const lu = tour?.texteDOrigine ? motsReconnus(tour.texteDOrigine, ms) : mots;
      base.panier = {
        clientId: sienne.id, besoin: 'entretien', serviceIds: [...r.serviceIds],
        deplacement: { rdvId: r.id, updatedAt: r.updatedAt, date: r.date, time: r.time, maitre: r.maitre, dureeMin: r.dureeMin },
        ...(pourQui ? { pourQui } : {}),
        ...(lu.jourVoulu && !leSien(lu.jourVoulu) ? { jourVoulu: lu.jourVoulu } : {}),
        ...(lu.jourEvite ? { jourEvite: lu.jourEvite } : {}),
        ...(lu.moment ? { moment: lu.moment } : {}),
        ...(lu.heure && lu.heure !== r.time ? { heureVoulue: lu.heure } : {}),
      };
      const de = pourQui ? `le rendez-vous de ${pourQui}` : 'votre rendez-vous';
      const m = msgPlaces({ intro: `Pour déplacer ${de} du ${jourDitAvecAnnee(r.date)} à ${heureDite(r.time)}${cotonou}, voici les prochaines places, ${appel()}. Touchez celle qui vous convient : le rendez-vous y est déplacé aussitôt, avec les mêmes soins.` });
      if (!m) { base.panier = {}; return null; }
      base.prisLe = maintenant;
      base.rdvId = undefined;
      base.mainPasseeLe = undefined;
      base.motifMain = undefined;
      base.mainDeLaReception = undefined;
      base.etapeAvantLaMain = undefined;
      base.versionAvantLaMain = undefined;
      return dire(m);
    }
    const f = titulaire;
    const v = venueReprenable(f);
    if (!f || !v || !agenda) return null;
    base.panier = {
      clientId: f.id, besoin: 'entretien', serviceIds: [...v.serviceIds], deplace: f.prochainRdv?.date ?? '',
      ...(mots.jourVoulu ? { jourVoulu: mots.jourVoulu } : {}),
      ...(mots.jourEvite ? { jourEvite: mots.jourEvite } : {}),
      ...(mots.moment ? { moment: mots.moment } : {}),
      ...(mots.heure ? { heureVoulue: mots.heure } : {}),
    };
    const rdv = f.prochainRdv?.date;
    /* Une suggestion de la Maison (15 novembre 2026) n'est pas « votre rendez-vous ». */
    const quoi = f.prochainRdv?.suggere ? 'changer la proposition de la Maison' : 'déplacer votre rendez-vous';
    const m = msgPlaces({ intro: `Pour ${quoi}${rdv ? ` du ${jourDitAvecAnnee(rdv)}` : ''}, voici les prochaines places, ${appel()}. Touchez celle qui vous convient : une personne de la Maison déplace le rendez-vous.` });
    if (!m) { base.panier = {}; return null; }
    base.prisLe = maintenant;
    base.rdvId = undefined;
    base.mainPasseeLe = undefined;
    base.motifMain = undefined;
    base.mainDeLaReception = undefined;
    base.etapeAvantLaMain = undefined;
    base.versionAvantLaMain = undefined;
    return dire(m);
  };

  const accueil = (mots: MotsDuTour): SortieDuTour => {
    /* Le parcours ouvert par la réception garde ses mots à elle : le jour,
       l'heure et la prestation qu'elle a nommés (30 octobre 2026). */
    const lu = tour?.texteDOrigine ? motsReconnus(tour.texteDOrigine, ms) : mots;
    const dits = ditsDuTexte(tour?.texteDOrigine ?? tour?.texte ?? '');
    base.panier = {
      ...(lu.jourVoulu ? { jourVoulu: lu.jourVoulu } : {}),
      ...(lu.jourEvite ? { jourEvite: lu.jourEvite } : {}),
      ...(lu.moment ? { moment: lu.moment } : {}),
      ...(lu.heure ? { heureVoulue: lu.heure } : {}),
      ...(dits.length > 0 ? { dits } : {}),
    };
    base.prisLe = maintenant;
    base.rdvId = undefined;
    base.mainPasseeLe = undefined;
    base.motifMain = undefined;
    base.mainDeLaReception = undefined;
    base.etapeAvantLaMain = undefined;
    base.versionAvantLaMain = undefined;
    /* Ouvert par la réception, dont le mot précède : il a déjà salué. */
    const salue = !tour?.deLaReception;
    if (fiches.length === 0) return dire(msgDits(salue) ?? msgBesoin(false, salue));
    if (fiches.length === 1 && titulaire) return pourLaFiche(titulaire, salue);
    return dire(msgQui(false, salue));
  };

  const introDeLaConsultation = (b: Besoin, nom: string): string => {
    if (base.panier.pourQui) return `Cela commence toujours par une consultation, ${appel()} : ${laConsultationDiteWa(nom)}. Voici les prochaines places.`;
    if (b === 'creation') return `Une première couronne commence toujours par une consultation, ${appel()} : ${laConsultationDiteWa(nom)}. Nous y étudions votre texture et votre cuir chevelu, et choisissons ensemble votre calibre. Voici les prochaines places.`;
    if (b === 'reparation') return `Une réparation commence toujours par une consultation, ${appel()} : ${laConsultationDiteWa(nom)}. Nous y regardons vos locks et décidons ensemble du soin. Voici les prochaines places.`;
    return `Pour un enfant, tout commence par un échange avec ses parents, ${appel()} : ${laConsultationDiteWa(nom)}. Voici les prochaines places.`;
  };

  /** La consultation du parcours si elle existe encore, sinon toutes : on
      ne ferme jamais la porte sur un identifiant qui a changé de nom. */
  const consultationsPour = (b: Besoin): PrestationDuTour[] => {
    const toutes = (agenda?.prestations ?? []).filter((s) => reservableWa(s) && estUneConsultation(s, cats));
    const sienne = agenda?.consultationParParcours?.[b];
    const laSienne = sienne ? toutes.filter((s) => s.id === sienne) : [];
    return laSienne.length > 0 ? laSienne : toutes;
  };

  const formulesOffertes = (): string[][] => {
    const formules = (agenda?.formules ?? [])
      .map((f) => [...f.serviceIds])
      .filter((ids) => ids.length > 0 && ids.length <= 6 && ids.every((id) => directe(prestation(id))));
    if (formules.length > 0) return formules.slice(0, 8);
    return (agenda?.prestations ?? []).filter((s) => directe(s))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')).slice(0, 8).map((s) => [s.id]);
  };

  const choisisLeBesoin = (b: Besoin): SortieDuTour => {
    base.panier.besoin = b;
    if (b === 'entretien') return dire(msgEntretien(false) ?? msgRituel(false, formulesOffertes()), 'autre-soin');
    const consult = consultationsPour(b);
    if (consult.length === 0) return laMain('sans-place', true);
    if (consult.length > 1) return dire(msgRituel(false, consult.map((s) => [s.id])), 'sans-place');
    base.panier.serviceIds = [consult[0].id];
    return dire(msgPlaces({ intro: introDeLaConsultation(b, consult[0].name) }));
  };

  const placePrise = (p: PlaceLibre): SortieDuTour =>
    dire(msgPlaces({ intro: `Cette heure vient d'être prise, ${appel()}. Voici les places les plus proches.`, proche: p, exclure: p }));

  const choisisLaPlace = (p: PlaceLibre): SortieDuTour => {
    const libre = p.iso > aujourdhui && placesLibresDuPanier().some((x) => x.iso === p.iso && x.heure === p.heure);
    if (!libre) return placePrise(p);
    /* UN DÉPLACEMENT SOUS VERROU (2 novembre 2026) : la place touchée le
       déplace. Aucun message ici : la confirmation, ou la place prise, vient
       avec le verdict (`suiteDuDeplacement`). */
    const d = base.panier.deplacement;
    if (d) {
      base.panier.date = p.iso;
      base.panier.time = p.heure;
      return {
        messages: [], etat: base, ecritures: [], pris: true,
        deplacement: {
          rdvId: d.rdvId, updatedAt: d.updatedAt, branchId: agenda?.branchId ?? '', clientId: base.panier.clientId ?? '',
          maitre: d.maitre, serviceIds: [...(base.panier.serviceIds ?? [])], dureeMin: d.dureeMin,
          avant: { date: d.date, time: d.time }, date: p.iso, time: p.heure, prenom: prenomPourAlerte(), numero: ctx.numero,
        },
      };
    }
    /* Un déplacement : la place touchée passe à l'équipe, rien n'est posé. */
    if (base.panier.deplace !== undefined) {
      return laMain('annulation', true, `Bien noté, ${appel()} : vous souhaitez venir le ${jourDitAvecAnnee(p.iso)} à ${heureDite(p.heure)}${cotonou}. Une personne de la Maison déplace votre rendez-vous et vous le confirme ici.`);
    }
    base.panier.date = p.iso;
    base.panier.time = p.heure;
    base.panier.dureeMin = dureeDesPrestations(base.panier.serviceIds ?? [], agenda?.prestations ?? []);
    if (!base.panier.clientId) {
      if (!base.panier.civilite) return dire(msgCivilite(false));
      if (!base.panier.prenom) return dire(msgPrenom(false));
    }
    return dire(msgRecap(false) ?? msgPlaces({}));
  };

  /** « JE CONFIRME » : la place est rejouée sur l'instantané du tour, puis
      l'écriture part au verrou. Aucun message ici : la confirmation, ou la
      place prise, vient avec le verdict (`suiteDeLaPose`). */
  const poseLeRendezVous = (): SortieDuTour => {
    const p = base.panier;
    if (!p.date || !p.time || !p.serviceIds?.length || !agenda) return dire(msgPlaces({}));
    const place = { iso: p.date, heure: p.time };
    const libre = p.date > aujourdhui && placesLibresDuPanier().some((x) => x.iso === place.iso && x.heure === place.heure);
    if (!libre) return placePrise(place);
    if (!p.clientId && (!p.civilite || !p.prenom)) return dire(msgCivilite(false));
    const waId = tour?.choix?.waId;
    if (!waId) return laMain('erreur', true);
    const cle = cleCourte(waId);
    const fiche = ficheChoisie();
    const rdvId = `rdv-wa-${cle}`;
    const quand = `${jourDitAvecAnnee(p.date)} à ${heureDite(p.time)}`;
    const dureeMin = p.dureeMin ?? dureeDesPrestations(p.serviceIds, agenda.prestations);
    const rdv: RdvAPoser = {
      id: rdvId,
      branchId: agenda.branchId,
      clientId: fiche?.id ?? '',
      clientName: fiche?.nom || p.prenom || 'Réservation WhatsApp',
      serviceIds: [...p.serviceIds],
      date: p.date,
      time: p.time,
      dureeMin,
      status: 'confirmé',
      source: 'whatsapp',
      creeLe: maintenant,
      note: `Pris sur WhatsApp · réponse automatique${ctx.reglage.mode === 'essai' ? ' · essai' : ''}`,
    };
    const demande: DemandeAPoser | undefined = fiche ? undefined : {
      id: `dem-wa-${cle}`,
      genre: 'rdv',
      createdAt: maintenant,
      branchId: agenda.branchId,
      prenom: p.prenom ?? '',
      civilite: p.civilite ?? 'madame',
      telephone: `+${ctx.numero}`,
      besoin: p.besoin ?? 'entretien',
      source: 'whatsapp',
      serviceIds: [...p.serviceIds],
      date: p.date,
      time: p.time,
      apptId: rdvId,
      consentementLe: tour?.quand || maintenant,
      statut: 'nouvelle',
    };
    const envoi: EnvoiAPoser = {
      id: `conf-${rdvId}-whatsapp`,
      branchId: agenda.branchId,
      type: 'confirmation',
      canal: 'whatsapp',
      apptId: rdvId,
      ...(fiche ? { clientId: fiche.id } : {}),
      prenom: appel(),
      numero: `+${ctx.numero}`,
      dateRdv: p.date,
      heure: p.time,
      moment: quand,
      statut: 'en cours',
      detail: 'dit dans la conversation',
      quand: maintenant,
    };
    return { messages: [], etat: base, ecritures: [{ genre: 'pose', rdv, ...(demande ? { demande } : {}), envoi }], pris: true };
  };

  /** LE VERDICT DU VERROU. Posé : la confirmation, signée de la devise.
      L'heure prise entre-temps : les places les plus proches, rien n'est
      posé. Autre chose : la main passe. */
  /** LE PLAN UNE FOIS (31 octobre 2026, Yéman : « si le map a déjà été
      envoyé à une adresse ne pas le renvoyer à chaque fois sinon ça devient
      ennuyant ») : le plan et la Maison sur Google Maps partent une fois par
      numéro, puis seulement quand elle demande le chemin. « Je suis en
      route » ne le renvoie plus : elle l'a déjà. `force` : le mot qui
      précède ne tient que par lui. Ce qui est rendu est vide quand ils ne
      repartent pas. */
  const lePlan = (etape: EtapeDuFil, habille: (m: MessageSortant) => MessageSortant = (m) => m, force = false): MessageSortant[] => {
    /* JAMAIS À UNE CLIENTE DÉJÀ VENUE (1er novembre 2026, Yéman : « l'itinéraire
       ne s'envoie qu'une fois pour les nouvelles clientes, jamais pour une
       ancienne cliente, elle connaît le lieu ») : une cliente venue la veille
       a reçu l'adresse et le plan en réponse à « un peu en retard ». Une tête
       qui a déjà une venue ne reçoit le plan que si elle demande le chemin. */
    if (titulaire?.derniereVenue && !(tour && demandeLeCheminWa(tour.texte))) return [];
    if (base.planEnvoyeLe && !force && !(tour && demandeLeCheminWa(tour.texte))) return [];
    base.planEnvoyeLe = maintenant;
    const lien = ligneGoogleMapsWa(lienMapsWa(ctx.maison.carte));
    return [
      habille({ forme: 'image', etape, corps: '', image: PLAN_POUR_VENIR, accessoire: true }),
      ...(lien ? [habille({ forme: 'texte', etape, corps: lien, accessoire: true })] : []),
    ];
  };

  const ditLeVerdict = (verdict: VerdictDeLaPose): SortieDuTour => {
    const p = base.panier;
    if (verdict.ok) {
      base.rdvId = verdict.id;
      passe('confirme');
      const de = p.pourQui ? `le rendez-vous de ${p.pourQui}` : 'votre rendez-vous';
      /* TROIS BULLES (29 octobre 2026, choix de Yéman) : la confirmation,
         courte ; le plan, en image ; enfin la Maison sur Google Maps, dont la
         carte de lien est celle de la Maison. Le plan déjà reçu ne repart
         pas, et la confirmation ne l'annonce plus (31 octobre 2026). */
      const plan = lePlan('confirme');
      const corps = [
        `C'est confirmé, ${appel()} : ${de} est retenu le ${quandDuPanier()}. Nous vous attendons. Merci de nous prévenir en cas d'empêchement.`,
        ...(plan.length > 0 ? ['Le plan pour venir à la Maison suit ce message.'] : []),
        DEVISE,
      ].join('\n\n');
      return sortie([
        texte('confirme', corps),
        ...plan,
      ], alerteDeLAutomate({
        genre: 'pose', prenom: prenomPourAlerte(), numero: ctx.numero, date: p.date, time: p.time,
      }));
    }
    if (['creneau_pris', 'creneau_plafond', 'creneau_complet', 'creneau_hors_ouverture', 'creneau_ferme'].includes(verdict.raison) && p.date && p.time) {
      return placePrise({ iso: p.date, heure: p.time });
    }
    return laMain('erreur', true);
  };

  /** LE VERDICT DU DÉPLACEMENT (2 novembre 2026). Déplacé : « C'est fait »,
      le jour avec son année, la devise ; l'équipe est prévenue. La place prise
      entre-temps : les places les plus proches, sans elle. Le rendez-vous
      modifié entre-temps (le verrou) : la main passe, rien n'est écrit. */
  const ditLeDeplacement = (verdict: VerdictDuDeplacement): SortieDuTour => {
    const p = base.panier;
    const d = p.deplacement;
    if (verdict.ok && d && p.date && p.time) {
      base.rdvId = d.rdvId;
      passe('confirme');
      const de = p.pourQui ? `le rendez-vous de ${p.pourQui}` : 'votre rendez-vous';
      const corps = [
        `C'est fait, ${appel()} : ${de} est déplacé au ${jourDitAvecAnnee(p.date)} à ${heureDite(p.time)}${cotonou}. Nous vous attendons. Merci de nous prévenir en cas d'empêchement.`,
        DEVISE,
      ].join('\n\n');
      return sortie([texte('confirme', corps)], alerteDeLAutomate({ genre: 'deplace', prenom: prenomPourAlerte(), numero: ctx.numero, date: p.date, time: p.time }));
    }
    if (!verdict.ok && /^creneau_/.test(verdict.raison) && d && p.date && p.time) {
      return placePrise({ iso: p.date, heure: p.time });
    }
    if (!verdict.ok && verdict.raison === 'modifie-entre-temps') {
      return laMain('annulation', true, `Votre rendez-vous vient d'être modifié de notre côté, ${appel()}. Une personne de la Maison vous répond ici.`);
    }
    /* LA REMISE QUI NE SUIT PAS (18 décembre 2026) : au moment choisi, la
       remise de son rendez-vous (Places limitées) ne vaudrait plus ; la base
       a refusé. Rien n'a bougé, et une personne lui répond. */
    if (!verdict.ok && verdict.raison === 'remise-perdue') {
      return laMain('question', true, `À ce moment-là, la remise de votre rendez-vous ne vaut plus, ${appel()} : votre rendez-vous reste à sa place. Une personne de la Maison vous répond ici.`);
    }
    return laMain('erreur', true);
  };

  /* ── LE TOUR ── */
  const joue = (t: TourDeLaCliente): SortieDuTour => {
    const mots = motsReconnus(t.texte, ms);
    const enCours = ETAPES_EN_COURS.includes(base.etape);
    const ch = lisLeChoix(t.choix?.id);

    /* « Je confirme » du récapitulatif en cours passe même au-delà du
       plafond : elle a confirmé, elle reçoit sa confirmation. */
    const confirme = base.etape === 'recap' && ch?.geste === 'oui' && ch.version >= base.versionDeLEtape && ch.version < version;
    if (envoisQuiComptent(base.envois, ctx.main, ms) >= plafondDuFil(base) && !confirme && !sansPlafondWa(ctx.reglage, ctx.numero)) return laMain('plafond', false);
    if (enCours && t.media) return laMain('media', false);
    if (enCours && mots.prix && !ch) {
      /* Le conseil a peut-être la réponse (14 octobre 2026). */
      const q = questionDuTour(t.texte, false);
      if (q) return q;
      /* Sinon, le prix d'une famille qu'elle nomme : sa liste, comme au
         repos, plutôt que la main en silence ; le panier en cours est
         laissé, rien n'était posé (31 octobre 2026). Le cuir chevelu passe
         toujours devant. */
      if (ditsDuTexte(t.texte).length > 0 && !lisLeConseil(t.texte, ctx.conseil).sante) return accueil(mots);
      return laMain('prix', false);
    }
    if (ch?.geste === 'maison') return laMain('demande', true);
    /* LE JOUR MÊME ne se réserve jamais ici : la Maison répond elle-même
       (la nuit, elle dit quand). */
    if (mots.jourMeme) {
      return laMain('jour-meme', true, prochaineOuvertureDite(ms, agenda?.semaine ?? [], agenda?.exceptions ?? []) === null
        ? `Pour aujourd'hui, une personne de la Maison vous répond ici, ${appel()}.`
        : laMainDite());
    }
    if (mots.deplacer && !mots.annuler && (!enCours || ctx.deplacerDemande)) {
      const d = deplaceLeRendezVous(mots);
      if (d) return d;
    }
    if (mots.deplacer || (mots.annuler && (!enCours || mots.parleDUnRdv))) {
      return laMain('annulation', true, `Nous transmettons votre demande, ${appel()}. La Maison vous répond ici.`);
    }
    if (mots.annuler && enCours) {
      passe('clos');
      return sortie([texte('clos', `C'est noté, ${appel()} : rien n'est réservé. Écrivez-nous quand vous le souhaitez.`)]);
    }
    if (!enCours) {
      /* LE CONSEIL AU REPOS (14 octobre 2026) : une question qu'il reconnaît,
         le cuir chevelu, ou, la nuit, une question qu'il ne sait pas. */
      /* Le prix d'un geste qu'elle nomme et qui se réserve ici : sa liste,
         avant les réponses du conseil (30 octobre 2026, « une coloration,
         c'est combien ? »). Le cuir chevelu passe toujours devant. */
      const dits = ditsDuTexte(t.texte);
      const auPrixDUnGeste = mots.prix && dits.length > 0 && !lisLeConseil(t.texte, ctx.conseil).sante;
      if (!ch && conseilActif(ctx.conseil) && !auPrixDUnGeste) {
        const neuve = ctx.premierMessage && fiches.length === 0;
        const q = questionDuTour(t.texte, neuve);
        if (q) {
          /* Un parcours neuf : rien de l'ancien panier ne suit la réponse,
             sauf les gestes qu'elle a nommés : « Réserver » les propose. */
          base.panier = dits.length > 0 ? { dits } : {};
          base.prisLe = maintenant;
          base.rdvId = undefined;
          return q;
        }
        if (uneQuestionAutre(t.texte, ms) && !intentionDeReserver(t.texte)) {
          const quand = prochaineOuvertureDite(ms, agenda?.semaine ?? [], agenda?.exceptions ?? []);
          if (quand === null) return silence();
          base.prisLe = maintenant;
          return laMain('question', true);
        }
      }
      return accueil(mots);
    }
    if (!agenda) return laMain('erreur', true);

    if (ch) {
      const valide = ch.version >= base.versionDeLEtape && ch.version < version;
      /* UN VIEUX TOUCHER renvoie l'étape où l'on est : ce n'est pas un écart. */
      if (!valide) return renvoie(base.etape, false);
      const g = ch.geste;
      const arg = ch.argument ?? '';
      switch (base.etape) {
        case 'qui': {
          const f = g === 'qui' ? fiches.find((x) => x.id === arg) : undefined;
          if (f) return pourLaFiche(f, false);
          if (g === 'moi' && pourMoiPossible) {
            base.panier.clientId = undefined;
            base.panier.pourQui = undefined;
            return dire(msgDits(false) ?? msgBesoin(false, false));
          }
          if (g === 'autre-personne') return laMain('autre-personne', true);
          break;
        }
        case 'besoin':
          if (g === 'besoin' && (arg === 'entretien' || arg === 'creation' || arg === 'reparation' || arg === 'enfant')) {
            return choisisLeBesoin(arg);
          }
          if (g === 'questions') return dire(msgQuestions(0), 'question');
          break;
        case 'questions': {
          if (g === 'reponse') {
            const e = envoyables().find((x) => x.r.id === arg);
            if (e) return dire(msgReponse(e, false));
            return laMain('question', true);
          }
          if (g === 'plus') return dire(msgQuestions(Number(arg) || 0), 'question');
          break;
        }
        case 'reponse': {
          if (g === 'questions') return dire(msgQuestions(0), 'question');
          if (g === 'reserver') {
            base.panier.reprendre = undefined;
            if (arg === 'entretien' || arg === 'creation' || arg === 'reparation' || arg === 'enfant') return choisisLeBesoin(arg);
            /* La réponse parlait d'un geste qu'elle a nommé (la couleur) : sa liste. */
            return dire(msgDits(false) ?? msgBesoin(false, false));
          }
          if (g === 'reprendre') {
            const e = base.panier.reprendre;
            base.panier.reprendre = undefined;
            if (e && ETAPES_EN_COURS.includes(e) && e !== 'questions' && e !== 'reponse') {
              passe(e);
              return renvoie(e, false);
            }
            return dire(msgBesoin(false, false));
          }
          break;
        }
        case 'meme': {
          if (g === 'meme') {
            const v = venueReprenable(ficheChoisie());
            if (!v) return dire(msgBesoin(false, false));
            base.panier.besoin = 'entretien';
            base.panier.serviceIds = [...v.serviceIds];
            return apresLeChoix('places');
          }
          if (g === 'autre') return dire(msgBesoin(false, false));
          break;
        }
        case 'rituel': {
          if (g === 'rituel') {
            const ids = base.panier.rituels?.[Number(arg)];
            if (!ids || !ids.every((id) => reservableWa(prestation(id)))) return renvoie('rituel', false);
            const deja = base.panier.enAjout ? (base.panier.serviceIds ?? []) : [];
            base.panier.serviceIds = [...deja, ...ids.filter((id) => !deja.includes(id))];
            const ajoutee = !!base.panier.enAjout;
            base.panier.enAjout = false;
            base.panier.dansLesSoins = false;
            const unique = ids.length === 1 ? prestation(ids[0]) : undefined;
            const consultation = unique && estUneConsultation(unique, cats);
            if (consultation && !ajoutee) return dire(msgPlaces(base.panier.besoin ? { intro: introDeLaConsultation(base.panier.besoin, unique.name) } : {}));
            return apresLeChoix('rituel');
          }
          if (g === 'autre-soin') {
            /* Depuis une liste de rituels : les soins du cheveu ; depuis la
               liste des soins elle-même : une personne de la Maison. */
            const montres = base.panier.rituels ?? [];
            const dejaLa = (ids: string[]): boolean => montres.some((v) => v.length === ids.length && v.every((x, k) => x === ids[k]));
            if (!base.panier.dansLesSoins && soinsDuCheveu().some((ids) => !dejaLa(ids))) return dire(msgRituel(false, soinsDuCheveu(), !!base.panier.enAjout, true) ?? msgPlaces({}));
            return laMain('autre-soin', true);
          }
          if (g === 'couleur') {
            /* « Une couleur », dans la liste de l'entretien (30 octobre 2026) :
               ses gestes, le prix au choix. */
            const m = msgRituel(false, gestesDeLaCouleur().map((s) => [s.id]));
            return dire(m ? { ...m, corps: propre(`Pour votre couleur, quel rituel souhaitez-vous, ${appel()} ?`) } : null, 'autre-soin');
          }
          break;
        }
        case 'locks': {
          if (g === 'locks' && arg === 'inconnu') return teteDite({ locksInconnus: true });
          const n = g === 'locks' ? Number(arg) : Number.NaN;
          if (Number.isFinite(n) && n > 0) return teteDite({ locks: n, locksInconnus: undefined });
          break;
        }
        case 'longueur': {
          const l = LONGUEURS_WA.find((x) => x.id === arg);
          if (g === 'longueur' && l) return teteDite({ longueur: l.id });
          break;
        }
        case 'encore': {
          if (g === 'encore') return ajouteUnSoin(false);
          if (g === 'suffit') return dire(msgPlaces({}));
          break;
        }
        case 'places': {
          if (g === 'place') {
            const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(arg);
            if (m) return choisisLaPlace({ iso: `${m[1]}-${m[2]}-${m[3]}`, heure: `${m[4]}:${m[5]}` });
          }
          if (g === 'autre-jour') return dire(msgJours(false));
          if (g === 'revoir') return dire(msgPlaces({}));
          break;
        }
        case 'jours': {
          const m = g === 'jour' ? /^(\d{4})(\d{2})(\d{2})$/.exec(arg) : null;
          if (m) {
            base.panier.jourChoisi = `${m[1]}-${m[2]}-${m[3]}`;
            return dire(msgPlaces({}));
          }
          break;
        }
        case 'civilite':
          if (g === 'civ' && (arg === 'madame' || arg === 'mademoiselle' || arg === 'monsieur')) {
            base.panier.civilite = arg;
            return dire(base.panier.prenom ? (msgRecap(false) ?? msgPlaces({})) : msgPrenom(false));
          }
          break;
        case 'recap':
          if (g === 'oui') return poseLeRendezVous();
          if (g === 'autre-heure') {
            base.panier.date = undefined;
            base.panier.time = undefined;
            base.panier.jourChoisi = undefined;
            return dire(msgPlaces({}));
          }
          break;
        default:
          break;
      }
      return renvoie(base.etape, false);
    }

    /* LE CONSEIL D'ABORD (14 octobre 2026) : une question qu'une réponse
       validée reconnaît, ou le cuir chevelu, en plein parcours aussi. */
    const qDuTour = questionDuTour(t.texte, false);
    if (qDuTour) return qDuTour;
    /* Après une réponse, ou devant la liste : une envie de réserver ouvre le
       parcours ; le reste (« merci », une autre phrase), la Maison le lit. */
    if (base.etape === 'questions' || base.etape === 'reponse') {
      if (intentionDeReserver(t.texte) || mots.jourVoulu || mots.moment) return accueil(mots);
      return silence();
    }
    /* UNE QUESTION QUI N'EST PAS DE RÉSERVER ne s'avale jamais : la main
       passe, dite, et l'équipe la lit (relecture du 9 octobre 2026). */
    if (uneQuestionAutre(t.texte, ms)) return laMain('question', true);
    /* Un texte : les mots reconnus d'abord, puis la civilité et le prénom,
       sinon un écart. Des mots qui ne changent rien à ce qu'elle veut (le
       même « samedi », encore) sont un écart : la même liste ne revient pas
       sans fin. */
    const desMots = !!(mots.jourVoulu || mots.moment || mots.jourEvite);
    const retiensLesMots = (): boolean => {
      const p = base.panier;
      const avant = [p.jourVoulu, p.moment, p.jourEvite].join('|');
      const jourVoulu = mots.jourVoulu ?? (mots.jourEvite && p.jourVoulu === mots.jourEvite ? undefined : p.jourVoulu);
      const jourEvite = mots.jourEvite ?? (mots.jourVoulu && p.jourEvite === mots.jourVoulu ? undefined : p.jourEvite);
      const moment = mots.moment ?? p.moment;
      if ([jourVoulu, moment, jourEvite].join('|') === avant) return false;
      p.jourVoulu = jourVoulu;
      p.moment = moment;
      p.jourEvite = jourEvite;
      p.jourChoisi = undefined;
      return true;
    };
    switch (base.etape) {
      case 'places':
      case 'jours':
        if (desMots) return retiensLesMots() ? dire(msgPlaces({})) : ecart();
        if (base.etape === 'places' && base.panier.besoin === 'creation' && /\bcrea|\bcreer\b/.test(sansAccentsWa(t.texte))) {
          return sortie([boutons('places', `La création se décide après la consultation, ${appel()}. Une personne de la Maison peut vous en dire plus.`, [
            { id: choix('revoir'), titre: 'Voir les places' },
          ])]);
        }
        break;
      case 'recap':
        if (desMots) {
          if (!retiensLesMots()) return ecart();
          base.panier.date = undefined;
          base.panier.time = undefined;
          return dire(msgPlaces({}));
        }
        break;
      case 'civilite': {
        /* ÉCRITE AU LIEU D'ÊTRE TOUCHÉE (relecture du 9 octobre 2026) :
           « Madame », « Mme Grace », « Monsieur Koffi ». */
        const c = civiliteLue(t.texte);
        if (c) {
          base.panier.civilite = c.civilite;
          if (c.prenom) base.panier.prenom = c.prenom;
          return dire(base.panier.prenom ? (msgRecap(false) ?? msgPlaces({})) : msgPrenom(false));
        }
        if (desMots) return retiensLesMots() ? renvoie(base.etape, false) : ecart();
        break;
      }
      case 'locks': {
        /* ÉCRIT AU LIEU D'ÊTRE TOUCHÉ (30 octobre 2026) : « environ 120 »,
           « je ne sais pas » ; une longueur dite en même temps se garde. */
        const l = longueurEcriteWa(t.texte);
        if (neSaitPasWa(t.texte)) return teteDite({ locksInconnus: true, ...(l ? { longueur: l } : {}) });
        const n = locksEcritsWa(t.texte);
        if (n) return teteDite({ locks: n, locksInconnus: undefined, ...(l ? { longueur: l } : {}) });
        break;
      }
      case 'longueur': {
        const l = longueurEcriteWa(t.texte);
        if (l) return teteDite({ longueur: l });
        break;
      }
      case 'encore': {
        /* ÉCRIT AU LIEU D'ÊTRE TOUCHÉ (13 octobre 2026) : « Merci, c'est
           tout », « Non merci, plutôt samedi matin » (le jour se garde),
           « Oui », « Je voudrais aussi un resserrage ». */
        const mot = sansAccentsWa(t.texte);
        if (/\b(non|nan)\b|c'est tout|c'est bon|ca suffit|ca ira|rien d'autre|pas d'autre|pas besoin|\bsuffit\b/.test(mot)) {
          if (desMots) retiensLesMots();
          return dire(msgPlaces({}));
        }
        if (/^(oui|ouais)\b|\b(ajout\w*|rajout\w*|aussi|encore|un autre|une autre|un deuxieme|un second|en plus)\b/.test(mot)) return ajouteUnSoin(false);
        if (desMots) return retiensLesMots() ? renvoie(base.etape, false) : ecart();
        break;
      }
      case 'prenom': {
        /* « Mme Grace » : la civilité se corrige, le prénom se garde. */
        const c = civiliteLue(t.texte);
        const change = !!c && c.civilite !== base.panier.civilite;
        if (c) base.panier.civilite = c.civilite;
        const prenom = c ? (c.prenom ?? null) : prenomLu(t.texte);
        if (prenom) {
          base.panier.prenom = prenom;
          return dire(msgRecap(false) ?? msgPlaces({}));
        }
        if (change) return dire(msgPrenom(false));
        break;
      }
      default:
        if (desMots) return retiensLesMots() ? renvoie(base.etape, false) : ecart();
        break;
    }
    return ecart();
  };

  /** La reprise : l'étape où il en était, dite à neuf (pas la relance). */
  const reprend = (): SortieDuTour => renvoie(base.etape, false);

  /* LA RÉCEPTION (27 octobre 2026) : Claude a répondu là où l'automate se
     taisait. Son message part tel qu'il l'a écrit (la fonction de réception
     l'a jugé : la voix, les seuls montants du catalogue, ni numéro ni le mot
     banni) ; le fil se dit « clos », répondu : l'alarme se tait, et le mot
     suivant repasse par le juge. « equipe » : la main passe, l'équipe est
     prévenue, et son message dit qui prend le relais. */
  const laReception = (r: ReponseDeLaReception): SortieDuTour => {
    const signe = (m: MessageSortant): MessageSortant => ({ ...m, deLaReception: true, prixDuCatalogue: true });
    if (r.suite === 'equipe') {
      const s = laMain('question', true, r.texte, true);
      return { ...s, messages: s.messages.map((m) => signe({ ...m, corps: r.texte })) };
    }
    passe('clos');
    /* LE CHEMIN (30 octobre 2026) : son mot dit l'adresse, puis le plan et
       la Maison sur Google Maps, comme après une confirmation. Claude dit
       « rien » à une question de chemin : le plan part quand même. */
    if (r.suite === 'venir' || (r.suite === 'rien' && !!tour && (demandeLeCheminWa(tour.texte) || enRouteWa(tour.texte)))) {
      /* Le plan déjà reçu ne repart pas d'office (31 octobre 2026), ni jamais
         à une cliente déjà venue sauf si elle demande le chemin (1er novembre
         2026, voir `lePlan`) ; son mot perd la phrase qui l'annonce : jamais
         un « le plan suit » sans le plan. Un mot qui n'était que cette phrase
         garde le plan, ou devient le mot bref quand le plan ne part pas. */
      const sansLAnnonce = sansLAnnonceDuPlanWa(r.texte);
      const plan = lePlan('clos', signe, !sansLAnnonce);
      return sortie([
        signe({ forme: 'texte', etape: 'clos', corps: plan.length > 0 ? r.texte : sansLAnnonce || 'Bien noté, nous vous attendons.' }),
        ...plan,
      ]);
    }
    if (r.suite === 'calibre' && r.lignes && r.lignes.length > 0) {
      /* Les calibres portent un identifiant de la Maison (« MND:… »), sans quoi leur toucher n'arriverait pas jusqu'ici. */
      const lignes = r.lignes.slice(0, 9).map((l) => ({ ...l, id: l.id.startsWith('calibre:') ? choix('calibre', l.id.slice('calibre:'.length)) : l.id }));
      return sortie([signe({ forme: 'liste', etape: 'clos', corps: r.texte, pied: PIED, bouton: 'Choisir mon calibre', lignes: [...lignes, sortieMaison] })]);
    }
    /* L'ACCORD DES NOUVELLES (2 novembre 2026) : la question suit son mot,
       en second message, avec ses deux boutons (lus par le webhook) et la
       sortie de la Maison. Seulement les boutons de l'accord ; refusée par
       Meta, elle n'empêche rien (accessoire). */
    const lesBoutons = (r.ensuite?.boutons ?? []).filter((b) => /^NOUVELLES:(oui|non)$/.test(b.id) && !!b.titre && b.titre.length <= 20).slice(0, 2);
    const ensuite: MessageSortant[] = r.ensuite && r.ensuite.texte.trim() && lesBoutons.length === 2
      ? [signe({ forme: 'boutons', etape: 'clos', corps: r.ensuite.texte.trim(), pied: PIED, boutons: [...lesBoutons, sortieMaison], accessoire: true })]
      : [];
    return sortie([signe({ forme: 'texte', etape: 'clos', corps: r.texte }), ...ensuite]);
  };

  return { base, joue, laMain, ditLeVerdict, ditLeDeplacement, reprend, laReception };
}

/** LE PRÉNOM QU'ELLE ÉCRIT : « Awa », « je m'appelle Awa », « moi c'est
    Awa ». Pas de chiffre, trois mots au plus, des lettres. */
function prenomLu(brut: string): string | null {
  let t = String(brut ?? '').trim().replace(/\s+/g, ' ');
  const m = /^(?:je m(?:'|’|\s)?appelle|moi c'?est|moi c’est|c'?est|c’est|je suis|mon pr[ée]nom (?:est|c'?est|c’est))\s+(.+)$/i.exec(t);
  if (m) t = m[1];
  t = t.replace(/[.!,;:]+$/, '').trim();
  if (!t || t.length > 40 || /\d/.test(t)) return null;
  if (!/^\p{L}[\p{L}'’\- ]*$/u.test(t)) return null;
  const mots = t.split(' ');
  if (mots.length > 3) return null;
  if (/^(bonjour|bonsoir|oui|non|merci|ok|okay|salut|madame|mademoiselle|monsieur|mme|mlle|melle|mr|svp|stp)$/.test(sansAccentsWa(mots[0]))) return null;
  return mots.map((w) => w.split('-').map((p) => (p ? `${p.charAt(0).toUpperCase()}${p.slice(1).toLowerCase()}` : p)).join('-')).join(' ');
}

/** LA CIVILITÉ QU'ELLE ÉCRIT au lieu de la toucher (relecture du 9 octobre
    2026) : « Madame », « Mme Grace », « mademoiselle », « Mlle Awa »,
    « Monsieur Koffi », « M. Koffi ». Le prénom qui suit, s'il se lit, est
    retenu. Rien d'autre : `null`. */
function civiliteLue(brut: string): { civilite: CiviliteDuFil; prenom?: string } | null {
  const t = String(brut ?? '').trim().replace(/\s+/g, ' ');
  const m = /^(madame|mme|mademoiselle|mlle|melle|monsieur|mr|m(?=\.))\.?(?:\s+(.+?))?[.!,;:]*$/i.exec(t);
  if (!m) return null;
  const mot = sansAccentsWa(m[1]);
  const civilite: CiviliteDuFil = mot === 'mademoiselle' || mot === 'mlle' || mot === 'melle' ? 'mademoiselle'
    : mot === 'monsieur' || mot === 'mr' || mot === 'm' ? 'monsieur' : 'madame';
  const prenom = m[2] ? prenomLu(m[2]) : null;
  return { civilite, ...(prenom ? { prenom } : {}) };
}

/** UN TOUR DE LA CONVERSATION. Rend les messages à envoyer (un au plus),
    l'état à écrire (`avance_le_fil`), les écritures (le rendez-vous, au
    « Je confirme » seulement), et l'alerte au personnel. `pris: false` : ce
    tour n'est pas à lui, rien ne s'écrit et le webhook prévient comme
    d'habitude. */
/** LA REPRISE TOUT DE SUITE (13 octobre 2026) : « quand je débloque en
    rendant à l'automate, pourquoi ne prend-il pas immédiatement la
    relève ? » (Yéman). L'équipe vient de lui rendre le fil : il renvoie
    l'étape où il s'était arrêté, sans attendre un message d'elle. Rien ne
    part si rien n'est en cours (repos, rendez-vous posé, parcours
    périmé), si la main de l'équipe tient encore, ou si le numéro n'est pas
    servi. La fenêtre de 24 heures se juge dans la fonction. */
function repriseDuFil(ancien: EtatDuFil | null | undefined, ctx: ContexteDuTour): SortieDuTour {
  const rien = (etat: EtatDuFil): SortieDuTour => ({ messages: [], etat, ecritures: [], pris: false });
  if (!ancien) return rien(etatNeufDuFil(ctx.numero, isoWa(ctx.maintenantMs)));
  if (!numeroServi(ctx.reglage, ctx.numero, ctx.tiroir) || pauseActive(ctx.main, ctx.maintenantMs)) return rien(ancien);
  if (!ETAPES_EN_COURS.includes(etapeCourante(ancien, ctx.main, ctx.maintenantMs, ctx.reglage.pauseHeures))) return rien(ancien);
  return atelierDuTour(ancien, null, ctx, false, true).reprend();
}

function etapeSuivante(ancien: EtatDuFil | null, tour: TourDeLaCliente, ctx: ContexteDuTour): SortieDuTour {
  const juge = jugeLaParole(ancien, tour, ctx);
  if (juge.parole === 'silence') {
    return { messages: [], etat: ancien ?? etatNeufDuFil(ctx.numero, isoWa(ctx.maintenantMs)), ecritures: [], pris: false };
  }
  const atelier = atelierDuTour(ancien, tour, ctx, false);
  if (juge.parole === 'main-silencieuse') return atelier.laMain(juge.motif ?? 'erreur', false);
  return atelier.joue(tour);
}

/* ── 11. LA RÉCEPTION : L'ASSISTANT QUI RÉPOND · 27 octobre 2026 ────────
   « Est-ce que mon assistant répond aux messages WhatsApp de cette façon même
   quand je dors ? » (Yéman, sur une vidéo de démonstration). Là où le juge
   se tait (une question, un prix, un merci, un mot qu'il ne reconnaît pas),
   la fonction `reception-wa` fait répondre Claude avec la voix et les règles
   de « Proposer une réponse » (shared/reception-wa-pur), et dit la suite.
   Le réglage vit à part (`mnd_assistant_wa`) : la base remet en forme celui
   de l'automate et n'y garderait pas un champ neuf. Livrée en ESSAI. */
type ModeDeLaReception = 'non' | 'essai' | 'tous';
type ReglageDeLaReception = { mode: ModeDeLaReception };
const CLE_DE_LA_RECEPTION = 'mnd_assistant_wa';
const RECEPTION_LIVREE: ReglageDeLaReception = { mode: 'essai' };

function reglageDeLaReception(brut: unknown): ReglageDeLaReception {
  const m = brut && typeof brut === 'object' ? (brut as { mode?: unknown }).mode : undefined;
  return { mode: m === 'non' || m === 'essai' || m === 'tous' ? m : RECEPTION_LIVREE.mode };
}

/** QUI ELLE SERT : personne, les numéros d'essai de l'automate, ou tout le
    monde. Jamais l'équipe ni les prestataires. */
function laReceptionSert(r: ReglageDeLaReception, numero: string, numerosEssai: readonly string[], tiroir: TiroirDuNumero | undefined): boolean {
  if (tiroir === 'equipe' || tiroir === 'prestataires') return false;
  if (r.mode === 'tous') return true;
  if (r.mode === 'essai') return numerosEssai.some((n) => cleWa(n) === cleWa(numero));
  return false;
}

/* « deplacer » (2 novembre 2026, lot 3 de Perle) : elle demande une autre
   heure pour un rendez-vous qu'elle a ; la réception rend son `rdvId`, et le
   déplacement s'ouvre (`tourPourDeplacer`). */
type SuiteDeLaReception = 'rien' | 'reserver' | 'creation' | 'reparation' | 'calibre' | 'equipe' | 'venir' | 'deplacer';
/** `ensuite` (2 novembre 2026, maquette « Nouvelles par WhatsApp ») : la
    question de l'accord des nouvelles, après un « oui je viens » écrit ; la
    réception a déjà marqué la fiche, l'automate l'envoie après son mot. */
type EnsuiteDeLaReceptionWa = { texte: string; boutons: { id: string; titre: string }[] };
type ReponseDeLaReception = {
  texte: string; suite: SuiteDeLaReception; lignes?: { id: string; titre: string; description?: string }[]; rdvId?: string;
  ensuite?: EnsuiteDeLaReceptionWa;
};
/** Ce que l'automate dit savoir faire à la réception (`sait`) : envoyer la
    question de l'accord après son mot. Sans cela, elle ne la pose pas. */
const CE_QUE_L_AUTOMATE_SAIT: readonly string[] = ['accord'];
/** Les suites qui ouvrent le parcours de l'automate : sa liste des
    prestations, ou les places d'un déplacement. */
const SUITES_DU_PARCOURS: readonly SuiteDeLaReception[] = ['reserver', 'creation', 'reparation', 'deplacer'];

/** PEUT-ELLE PARLER ? Le juge s'est tu, et ce n'est pas un silence voulu :
    le numéro servi par l'automate ET par la réception, aucune main de
    l'équipe, un tour neuf, et l'automate n'a pas passé la main. */
function laReceptionPeutParler(
  etat: EtatDuFil | null | undefined, tour: TourDeLaCliente, ctx: ContexteLeger, r: ReglageDeLaReception,
): boolean {
  const ms = ctx.maintenantMs;
  if (!numeroServi(ctx.reglage, ctx.numero, ctx.tiroir)) return false;
  if (!laReceptionSert(r, ctx.numero, ctx.reglage.numerosEssai, ctx.tiroir)) return false;
  if (pauseActive(ctx.main, ms)) return false;
  if (tour.waIds.length === 0) return false;
  const quand = msWa(tour.quand);
  if (Number.isFinite(quand) && ms - quand > TOUR_PERIME_MS) return false;
  return etapeCourante(etat, ctx.main, ms, ctx.reglage.pauseHeures) !== 'main';
}

/* ── LE MERCI SANS QUESTION (le Trône, 27 octobre 2026 ; l'automate, 31) ──
   Les mots d'un message qui clôt sans rien demander. « oui » n'en est pas :
   il répond souvent à une question qui attend une suite. Le Trône les range
   dans « Un merci, sans question » (a-traiter-pur, qui les lit ici). */
const MOTS_DU_MERCI = new Set([
  'merci', 'mercii', 'merciii', 'thanks', 'thank', 'you', 'amen', 'beaucoup', 'bcp', 'infiniment', 'mille', 'fois', 'encore',
  'ok', 'okay', 'oki', 'okk', 'dac', 'daccord', 'd', 'accord', 'super', 'parfait', 'top', 'cool', 'genial', 'tres', 'bien',
  'recu', 'note', 'entendu', 'ca', 'marche', 'je', 'confirme', 'pour', 'a', 'demain', 'bientot', 'tout', 'l', 'heure', 'tantot',
  'vous', 'aussi', 'de', 'meme', 'bonne', 'journee', 'soiree', 'nuit', 'fin', 'semaine', 'et', 'inchallah', 'inchaalla', 'inchalla',
  'insha', 'allah', 'dieu', 'benisse', 'vous', 'madame', 'maman', 'tata', 'ma', 'chere', 'c', 'est', 'gentil', 'vraiment',
]);
/** Ce qui fait d'un message un merci (au moins un de ces mots, ou un pouce, des mains jointes, un cœur). */
const MARQUES_DU_MERCI = new Set(['merci', 'mercii', 'merciii', 'thanks', 'amen', 'ok', 'okay', 'oki', 'okk', 'dac', 'daccord', 'super', 'parfait', 'top', 'cool', 'recu', 'note', 'entendu', 'marche', 'confirme']);
const EMOJI_DU_MERCI = /[\u{1F44D}\u{1F64F}\u{2764}\u{1F49B}\u{1F49C}\u{1F49A}\u{1F499}\u{1F60A}\u{1F970}\u{1F44C}\u{1F917}\u{2665}]/u;

/** UN MERCI, SANS QUESTION : court (80 signes au plus), sans « ? », fait
    seulement de mots qui remercient ou acquiescent, avec au moins une marque
    (merci, ok, d'accord, parfait…) ou un emoji de remerciement seul. */
function estUnMerci(texte: string | undefined): boolean {
  const brut = (texte ?? '').trim();
  if (!brut || brut.length > 80 || brut.includes('?')) return false;
  const plat = brut.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const mots = plat.replace(/[’']/g, ' ').split(/[^a-z]+/).filter(Boolean);
  if (mots.length === 0) return EMOJI_DU_MERCI.test(brut);
  return mots.every((m) => MOTS_DU_MERCI.has(m)) && mots.some((m) => MARQUES_DU_MERCI.has(m));
}

/** Le dernier message parti de la Maison vers ce numéro, tel que la base le garde. */
type DernierMotDeLaMaison = { texte: string; quand: string } | null;

/** RIEN À RÉPONDRE (31 octobre 2026). « Ok » de W. N. après la confirmation
    de son rendez-vous : la réception a écrit trois phrases, dont un vieux
    vocal. Un merci qui suit un mot de la Maison sans question n'attend rien :
    l'automate se tait (avant même « en train d'écrire »), la notification
    habituelle part, le Trône le range dans « Un merci, sans question ».
    Après une question de la Maison, « ok » est un oui : la réception parle. */
function unMerciSansSuite(tour: TourDeLaCliente, dernier: DernierMotDeLaMaison): boolean {
  if (tour.media || tour.choix || !dernier) return false;
  return estUnMerci(tour.texte) && !dernier.texte.includes('?');
}

/** Le tour qui ouvre le parcours après la réception : son intention dite
    simplement (ses mots à elle passeraient de nouveau par le juge, qui s'est
    tu), sans le choix d'une ancienne liste. */
const INTENTION_DE_LA_RECEPTION = 'Je voudrais prendre rendez-vous.';
const tourPourLeParcours = (tour: TourDeLaCliente): TourDeLaCliente => ({ waIds: tour.waIds, quand: tour.quand, texte: INTENTION_DE_LA_RECEPTION, texteDOrigine: tour.texte, media: false, deLaReception: true });
/** LE DÉPLACEMENT DEMANDÉ (2 novembre 2026) : le bouton « Changer l'heure »
    d'un message de Perle, ou la réception qui rend « deplacer ». Le tour se
    lit comme une demande de déplacer ; le jour et l'heure qu'elle a écrits
    restent dans `texteDOrigine`. */
const INTENTION_DE_DEPLACER = 'Je voudrais déplacer mon rendez-vous.';
const tourPourDeplacer = (tour: TourDeLaCliente, deLaReception = false): TourDeLaCliente =>
  ({ waIds: tour.waIds, quand: tour.quand, texte: INTENTION_DE_DEPLACER, texteDOrigine: tour.texte, media: false, ...(deLaReception ? { deLaReception: true } : {}) });

/** LE TOUR D'UN BOUTON « CHANGER L'HEURE » DE PERLE (2 novembre 2026) : ce
    bouton n'est pas un choix de l'automate (`tourDeLaCliente` l'écarte), le
    webhook le confie avec `deplacer`. Le tour est ce toucher seul, lu comme
    une demande de déplacer. Déjà traité : `null`, rien de plus. */
function tourDuBoutonDeDeplacer(messages: readonly MessageEntrantDuTour[], waIds: readonly string[], traites: readonly string[] = []): TourDeLaCliente | null {
  const deja = new Set(traites);
  const siens = messages
    .filter((m) => (m.sens ?? 'entrant') === 'entrant' && !!m.waId && waIds.includes(String(m.waId)) && !deja.has(String(m.waId)))
    .sort((a, b) => msWa(a.quand) - msWa(b.quand));
  if (siens.length === 0) return null;
  const dernier = siens[siens.length - 1];
  return { waIds: siens.map((m) => String(m.waId)), quand: dernier.quand, texte: INTENTION_DE_DEPLACER, texteDOrigine: String(dernier.texte ?? dernier.bouton?.texte ?? ''), media: false };
}

/** Le mot de la réception qui précède la liste du parcours. */
const prefaceDeLaReception = (texte: string, etape: EtapeDuFil): MessageSortant =>
  ({ forme: 'texte', etape, corps: texte, deLaReception: true, prixDuCatalogue: true });

/** LE MOT DE SECOURS : Claude absent, en retard ou fautif, jamais un silence. */
function secoursDeLaReception(maintenantMs: number, semaine: readonly HeureDeLaSemaine[], exceptions: readonly ExceptionDHoraire[]): ReponseDeLaReception {
  const quand = prochaineOuvertureDite(maintenantMs, semaine, exceptions);
  return {
    texte: quand === null
      ? 'Merci pour votre message. Une personne de la Maison vous répond dans un instant.'
      : `Merci pour votre message. La Maison vous répond ${quand}.`,
    suite: 'equipe',
  };
}

function reponseDeLaReception(ancien: EtatDuFil | null, tour: TourDeLaCliente, ctx: ContexteDuTour, r: ReponseDeLaReception): SortieDuTour {
  return atelierDuTour(ancien, tour, ctx, false).laReception(r);
}

/** APRÈS LE VERROU : `etat` est celui que `etapeSuivante` vient de rendre
    avec l'écriture `pose` ; la version ne monte pas (une écriture par tour). */
function suiteDeLaPose(etat: EtatDuFil, verdict: VerdictDeLaPose, ctx: ContexteDuTour): SortieDuTour {
  return atelierDuTour(etat, null, ctx, true).ditLeVerdict(verdict);
}

/** APRÈS LE DÉPLACEMENT SOUS VERROU (2 novembre 2026) : comme la pose, une
    seule écriture par tour, la version ne monte pas. */
function suiteDuDeplacement(etat: EtatDuFil, verdict: VerdictDuDeplacement, ctx: ContexteDuTour): SortieDuTour {
  return atelierDuTour(etat, null, ctx, true).ditLeDeplacement(verdict);
}

/** APRÈS COUP : META A REFUSÉ LE MESSAGE DU TOUR (fenêtre fermée, compte
    sans moyen de paiement, numéro injoignable), ou le message ne passait
    pas les juges de la Maison. `etat` est celui que le tour vient d'écrire.
    La main passe SANS UN MOT de plus (un second message ne partirait pas
    mieux) : sans cela le fil se dirait tenu, l'alarme se tairait, et elle
    attendrait une réponse qui n'est jamais partie. C'est une seconde
    écriture du tour : la version monte. */
function mainApresCoup(etat: EtatDuFil, motif: MotifDeLaMain, ctx: ContexteDuTour): SortieDuTour {
  return atelierDuTour(etat, null, ctx, false).laMain(motif, false);
}
/* ⟨/automate-wa⟩ */

/* LE BARÈME DU SITE, recopié de src/apps/revelateur/prix-calibre.ts entre ses
   repères (30 octobre 2026) : le prix dit dès le choix est celui du site. */
/* ⟨prix-calibre⟩ */
export type Bande ={ id: string; name: string; maxLocks: number | null; coef: number; durCoef: number };

export type PrestationTarifee = {
  id: string;
  categoryId: string;
  priceXof?: number;
  priceMode?: 'fixe' | 'variable' | 'devis';
  scalesWithModel?: boolean;
  priceFloors?: Record<string, number>;
  bandId?: string;
  bandIds?: string[];
  ratePerLock?: number;
  tarifMode?: 'lock' | 'calibre';
  prixParLongueur?: Partial<Record<string, number>>;
  paliersDeLocks?: { auDela: number; prixXof: number }[];
};

export type ContexteDuCalibre = {
  bande?: Bande;
  lockCount?: number;
  sets?: Record<string, Bande[]>;
  cats?: { id: string; parentId?: string }[];
  baremeSuspendu?: boolean;
};

/* Les mêmes exemptions que `shared/pricing` (FIXED_PRICE_SERVICE_IDS) : ces
   quatre-là ne bougent ni au calibre ni au coefficient, par identifiant. */
const PRIX_FIXES = new Set(['sv-gbigbi-essentiel', 'sv-rituel-mq6wbusw', 'sv-rituel-mq6zu12s', 'sv-rituel-mp2qnjwa']);

export const bandesTriees = (bandes: readonly Bande[]): Bande[] =>
  [...bandes].sort((a, b) => (a.maxLocks ?? Infinity) - (b.maxLocks ?? Infinity));

/** « ≤ 80 locks », « 81 – 150 locks », « > 550 locks » : la définition de la tranche. */
export function etendueDeLaBande(bande: Bande, bandes: readonly Bande[]): string {
  const tri = bandesTriees(bandes);
  const i = tri.findIndex((b) => b.id === bande.id);
  const avant = i > 0 ? tri[i - 1].maxLocks ?? 0 : 0;
  if (bande.maxLocks == null) return `plus de ${avant} locks`;
  return avant === 0 ? `jusqu’à ${bande.maxLocks} locks` : `${avant + 1} à ${bande.maxLocks} locks`;
}

/** Le nombre de locks qui représente la tranche : son plafond, ou cent de
    plus que la tranche d'en dessous pour la dernière, sans plafond. */
export function representantDeLaBande(bande: Bande, bandes: readonly Bande[]): number {
  if (bande.maxLocks != null) return bande.maxLocks;
  const tri = bandesTriees(bandes);
  const i = tri.findIndex((b) => b.id === bande.id);
  return (i > 0 ? tri[i - 1].maxLocks ?? 0 : 0) + 100;
}

const bandeDuCompte = (lockCount: number | undefined, bandes: readonly Bande[]): Bande | undefined => {
  if (!lockCount || lockCount <= 0 || bandes.length === 0) return undefined;
  const tri = bandesTriees(bandes);
  return tri.find((b) => lockCount <= (b.maxLocks ?? Infinity)) ?? tri[tri.length - 1];
};

/* `bandForService` : la famille hérite du barème de son atelier, en remontant
   les parents ; sans barème propre, la tranche de la tête. */
const bandeDeLaPrestation = (s: PrestationTarifee, ctx: ContexteDuCalibre): Bande | undefined => {
  let id: string | undefined = s.categoryId;
  for (let i = 0; id && i < 8; i += 1) {
    const propre = ctx.sets?.[id];
    if (propre?.length) return bandeDuCompte(ctx.lockCount, propre);
    id = ctx.cats?.find((c) => c.id === id)?.parentId;
  }
  return ctx.bande;
};

const sertLaBande = (s: PrestationTarifee, bande: Bande | undefined): boolean => {
  if (s.bandIds?.length) return !!bande && s.bandIds.includes(bande.id);
  if (!bande) return true;
  if (s.bandId) return s.bandId === bande.id;
  const cles = Object.keys(s.priceFloors ?? {});
  return cles.length === 0 || cles.includes(bande.id);
};

const modeDuTarif = (s: PrestationTarifee): 'lock' | 'calibre' => s.tarifMode ?? (s.ratePerLock ? 'lock' : 'calibre');

const arrondi = (x: number): number => {
  const r = Math.round(x / 500) * 500;
  return r === 0 && x > 0 ? Math.round(x) : r;
};

const prixSelonLesLocks = (s: PrestationTarifee, lockCount: number | undefined): number | undefined => {
  if (!s.paliersDeLocks?.length || !lockCount || lockCount <= 0) return undefined;
  let gagnant: { auDela: number; prixXof: number } | undefined;
  for (const pal of s.paliersDeLocks) {
    if (lockCount > pal.auDela && (!gagnant || pal.auDela > gagnant.auDela)) gagnant = pal;
  }
  return gagnant?.prixXof;
};

const suitLeModele = (s: PrestationTarifee, ctx: ContexteDuCalibre): boolean =>
  !PRIX_FIXES.has(s.id) && !ctx.baremeSuspendu && s.scalesWithModel === true;

/** Le prix de la prestation pour ce calibre, au franc près comme au Trône.
    `undefined` quand la prestation n'a aucun prix ; sinon le nombre. */
export function prixSelonLeCalibre(s: PrestationTarifee, ctx: ContexteDuCalibre): number | undefined {
  const base = Number(s.priceXof ?? 0);
  if (PRIX_FIXES.has(s.id)) return base || undefined;
  const bande = bandeDeLaPrestation(s, ctx);
  const deBase = prixSelonLesLocks(s, ctx.lockCount) ?? base;
  if (!sertLaBande(s, bande)) return deBase || undefined;
  if (modeDuTarif(s) === 'calibre' && bande && s.priceFloors?.[bande.id] !== undefined) return s.priceFloors[bande.id];
  const auLock = modeDuTarif(s) === 'lock'
    ? (ctx.lockCount && ctx.lockCount > 0 && s.ratePerLock ? ctx.lockCount * s.ratePerLock : undefined)
    : (s.ratePerLock && ctx.lockCount && ctx.lockCount > 0
      ? Math.max(ctx.lockCount * s.ratePerLock, bande ? s.priceFloors?.[bande.id] ?? 0 : 0)
      : undefined);
  if (auLock !== undefined) return auLock;
  const grilleLongueur = !!s.prixParLongueur && Object.keys(s.prixParLongueur).length > 0;
  const coef = !grilleLongueur && suitLeModele(s, ctx) && bande ? bande.coef : 1;
  const prix = arrondi(deBase * coef);
  return prix || undefined;
}

/** Vrai quand le prix dépend du compte exact de locks, que le site ne
    connaît pas : on dit alors « à partir de ». */
export const seCompteAuLock = (s: PrestationTarifee): boolean =>
  !PRIX_FIXES.has(s.id) && (modeDuTarif(s) === 'lock' || !!s.paliersDeLocks?.length);
/* ⟨/prix-calibre⟩ */

/* LE PRIX DE L'IA (1er décembre 2026, audit du Trône A8) : la table unique
   de la Maison, recopiée ENTIÈRE de src/shared/ia-budget-pur.ts par
   `node scripts/copie-le-prix-de-l-ia.mjs` ; verifie-le-prix-de-l-ia la
   confronte. On corrige l'original, jamais la copie. */
// ── DÉBUT DE LA COPIE : src/shared/ia-budget-pur.ts ──
/* LE PLAFOND DES AGENTS — 11 octobre 2026.

   Choix de Yéman au sélecteur : les agents appellent Claude d'eux-mêmes
   (briefing du matin, lundi, vendredi, rapport du mois), « avec un plafond
   mensuel », 10 $ par mois. Au-delà, ils s'arrêtent et le disent.

   LE PRIX DE L'IA, UNE SEULE TABLE — 1er décembre 2026 (audit du Trône,
   A8, validé par Yéman : « Corriger le prix de l'IA, et voir toute la
   dépense »). La table d'avant, « relevée vers le haut », comptait Haiku 5.5
   dix fois trop cher, Opus 5.5 près de quatre fois, Sonnet 5.5 une fois et
   demie : le plafond de 120 $ de Perle se fermait bien avant 120 $ réels.
   Les prix sont désormais ceux du jour, relevés dans la référence de l'API
   de Claude (models.md, prompt-caching.md, model-migration.md) le 1er
   décembre 2026, en dollars par million de jetons : l'entrée, la sortie,
   le cache relu, le cache écrit pour cinq minutes (1,25 fois l'entrée) et
   pour une heure (2 fois). Chaque part de l'usage que Claude rend se compte
   à son prix (`coutDeLUsage`). Seul un modèle absent de la table se compte
   au plus cher de chaque colonne : le compteur atteint alors le plafond
   avant la facture, jamais après. La facture réelle se lit dans la console
   d'Anthropic.

   CETTE TABLE EST LA SEULE DE LA MAISON. Une fonction Edge n'importe rien
   du dépôt : le module se recopie ENTIER entre ses repères
   (`node scripts/copie-le-prix-de-l-ia.mjs`) dans le Centre de commande,
   la porte des chantiers de Perle, whatsapp-automate (Opale) et
   diagnostic-locks (sans ses `export`) ; reception-wa, tri-des-messages, variantes-wa et
   dictee-au-propre l'importent, et esbuild le regroupe.
   `verifie-le-prix-de-l-ia` crie si une copie diverge, si un regroupement a
   pris du retard, ou si un autre tarif réapparaît.

   Le mois se compte à l'heure de Cotonou. MODULE PUR. */

export const PLAFOND_PAR_DEFAUT_USD = 10;

/** Les prix d'un modèle, en dollars par million de jetons. `auDela` : la
    seconde grille d'un modèle dont le prix change avec la longueur de la
    demande (Haiku 5.5, au-delà de 100 000 jetons de demande, cache compris). */
export type PrixDUnModele = {
  entree: number; sortie: number; cacheLu: number; cacheEcrit: number; cacheEcritUneHeure: number;
  auDela?: { jetons: number; entree: number; sortie: number; cacheLu: number; cacheEcrit: number; cacheEcritUneHeure: number };
};

/** Dollars par million de jetons, chaque modèle que la Maison appelle, au
    1er décembre 2026. Le cache relu vaut 0,05 fois l'entrée sur Opus 5.5 et
    Sonnet 5.5, 0,1 fois ailleurs ; le cache écrit, 1,25 fois l'entrée pour
    cinq minutes, 2 fois pour une heure. */
export const PRIX_PAR_MILLION: Record<string, PrixDUnModele> = {
  'claude-opus-5-5': { entree: 4, sortie: 20, cacheLu: 0.2, cacheEcrit: 5, cacheEcritUneHeure: 8 },
  'claude-sonnet-5-5': { entree: 2, sortie: 10, cacheLu: 0.1, cacheEcrit: 2.5, cacheEcritUneHeure: 4 },
  /* Le rapide des chantiers de Perle, de la dictée, du tri, de la réception :
     deux grilles, selon la longueur de la demande. */
  'claude-haiku-5-5': {
    entree: 0.1, sortie: 0.5, cacheLu: 0.01, cacheEcrit: 0.125, cacheEcritUneHeure: 0.2,
    auDela: { jetons: 100_000, entree: 0.5, sortie: 2.5, cacheLu: 0.05, cacheEcrit: 0.625, cacheEcritUneHeure: 1 },
  },
  /* Les remplaçants encore nommés : le bilan rédigé, la suggestion de fiche, le Centre de commande. */
  'claude-opus-4-8': { entree: 5, sortie: 25, cacheLu: 0.5, cacheEcrit: 6.25, cacheEcritUneHeure: 10 },
  'claude-haiku-4-5-20251001': { entree: 1, sortie: 5, cacheLu: 0.1, cacheEcrit: 1.25, cacheEcritUneHeure: 2 },
};

/** Le plus cher de chaque colonne : le prix d'un modèle que la table ne connaît pas. */
const LE_PLUS_CHER: PrixDUnModele = Object.values(PRIX_PAR_MILLION).reduce<PrixDUnModele>((m, p) => {
  const g = p.auDela ?? p;
  return {
    entree: Math.max(m.entree, p.entree, g.entree), sortie: Math.max(m.sortie, p.sortie, g.sortie),
    cacheLu: Math.max(m.cacheLu, p.cacheLu, g.cacheLu), cacheEcrit: Math.max(m.cacheEcrit, p.cacheEcrit, g.cacheEcrit),
    cacheEcritUneHeure: Math.max(m.cacheEcritUneHeure, p.cacheEcritUneHeure, g.cacheEcritUneHeure),
  };
}, { entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, cacheEcritUneHeure: 0 });

/** L'usage que Claude rend avec chaque réponse (les champs de l'API). */
export type UsageDeClaude = {
  input_tokens?: number | null; output_tokens?: number | null;
  cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null;
  /** Le cache écrit, par durée ; absent, tout le cache écrit l'est pour cinq minutes. */
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
};

const nombreDeJetons = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Les prix d'un modèle pour une demande de cette longueur (entrée, cache
    écrit et cache relu ensemble). Inconnu : le plus cher de la table. */
export function prixDuModele(modele: string, jetonsDeLaDemande = 0): PrixDUnModele {
  const p = PRIX_PAR_MILLION[modele];
  if (!p) return LE_PLUS_CHER;
  return p.auDela && jetonsDeLaDemande > p.auDela.jetons ? p.auDela : p;
}

/** Le coût d'une réponse, en dollars, chaque part à son prix, arrondi au
    centième de cent supérieur. */
export function coutDeLUsage(modele: string, u: UsageDeClaude | null | undefined): number {
  if (!u) return 0;
  const entree = nombreDeJetons(u.input_tokens);
  const sortie = nombreDeJetons(u.output_tokens);
  const lu = nombreDeJetons(u.cache_read_input_tokens);
  const ecrit = nombreDeJetons(u.cache_creation_input_tokens);
  const uneHeure = Math.min(ecrit, nombreDeJetons(u.cache_creation?.ephemeral_1h_input_tokens));
  const p = prixDuModele(modele, entree + lu + ecrit);
  const brut = (entree * p.entree + sortie * p.sortie + lu * p.cacheLu + (ecrit - uneHeure) * p.cacheEcrit + uneHeure * p.cacheEcritUneHeure) / 1_000_000;
  return Math.ceil(Math.round(brut * 1e10) / 1e6) / 10_000;
}

/** Le coût d'un appel compté en jetons d'entrée et de sortie seulement. */
export function coutDeLAppel(modele: string, jetonsEntree: number, jetonsSortie: number): number {
  return coutDeLUsage(modele, { input_tokens: jetonsEntree, output_tokens: jetonsSortie });
}

/** « 2026-10 » : le mois à Cotonou. */
export function moisACotonou(d: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Porto-Novo', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
  } catch {
    return d.toISOString().slice(0, 7);
  }
}

export type LigneDuCompteur = { usd: number; appels: number; entree: number; sortie: number };
export type Compteur = Record<string, LigneDuCompteur>;

export const depenseDuMois = (c: Compteur | null | undefined, mois: string): number => c?.[mois]?.usd ?? 0;

/** Un appel peut-il partir ? Le plafond se lit avant l'appel : à 10 $ pile,
    plus rien ne part. Un plafond absent ou abîmé vaut celui par défaut. */
export function peutAppeler(c: Compteur | null | undefined, mois: string, plafondUsd?: number): { oui: boolean; reste: number; plafond: number } {
  const plafond = Number.isFinite(plafondUsd) && (plafondUsd as number) > 0 ? (plafondUsd as number) : PLAFOND_PAR_DEFAUT_USD;
  const depense = depenseDuMois(c, mois);
  const reste = Math.max(0, Math.round((plafond - depense) * 10_000) / 10_000);
  return { oui: depense < plafond, reste, plafond };
}

/** Le compteur après un appel : une ligne par mois, rien d'autre ne bouge.
    `usd` : le coût déjà calculé sur l'usage entier (`coutDeLUsage`, le
    cache compris) ; absent, celui des seuls jetons d'entrée et de sortie. */
export function compteurApres(c: Compteur | null | undefined, mois: string, modele: string, entree: number, sortie: number, usd?: number): Compteur {
  const avant = c?.[mois] ?? { usd: 0, appels: 0, entree: 0, sortie: 0 };
  const cout = typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 ? usd : coutDeLAppel(modele, entree, sortie);
  return {
    ...(c ?? {}),
    [mois]: {
      usd: Math.round((avant.usd + cout) * 10_000) / 10_000,
      appels: avant.appels + 1,
      entree: avant.entree + Math.max(0, entree),
      sortie: avant.sortie + Math.max(0, sortie),
    },
  };
}
// ── FIN DE LA COPIE ──

/* OPALE (4 novembre 2026), recopiée de src/shared/opale-pur.ts entre ses
   repères : la consigne, les outils, le contexte, les juges, l'état du fil. */
/* ⟨opale⟩ */
/** Le nom qu'elle porte au Trône : la trace de ses messages (`parQui`), le
    bandeau des Conversations, le journal. Jamais dans un message. */
export const OPALE = 'Opale';
/** Le modèle (la consigne de l'API : le plus capable, par défaut). */
export const MODELE_D_OPALE = 'claude-opus-5-5';
/* Ses prix : ceux de la table unique de la Maison (ia-budget-pur, 1er
   décembre 2026), et non plus une table à elle ; son compte du mois se
   tient avec son plafond (opale-plafond-pur). */
/** Six allers et retours d'outils au plus dans un tour, puis la main passe. */
export const TOURS_D_OUTILS_AU_PLUS = 6;
/** Le temps d'un tour, l'attente comprise : passé ce délai, son secours part. */
export const DUREE_D_UN_TOUR_D_OPALE_MS = 85_000;
/** Quarante messages d'Opale au plus par numéro et par 24 heures. */
export const MESSAGES_D_OPALE_PAR_JOUR = 40;
/** Son message : 700 signes au plus, jamais vide. */
export const SIGNES_D_OPALE_AU_PLUS = 700;
/** Le fil qu'elle lit : les 48 dernières heures, trente messages au plus. */
export const FIL_D_OPALE_MS = 48 * 3_600_000;
export const MESSAGES_DU_FIL_D_OPALE = 30;
/** Une proposition tenue deux heures au plus : passé ce délai, `confirmer`
    la refuse, et il faut reproposer une place. */
export const PROPOSITION_TENUE_MS = 2 * 3_600_000;
/** Six places dites au plus, comme sur le site. */
export const PLACES_D_OPALE = 6;

/* ── NE PERDRE AUCUN RENDEZ-VOUS, 18 novembre 2026 ──────────────────────
   « Aujourd'hui j'ai perdu un RDV… Il faut pouvoir conclure tout seul »
   (Yéman). Le fil du 17 novembre : une nouvelle cliente, de passage, demande
   un shampoing et un resserrage, « de la place aujourd'hui ? », puis les
   tarifs. Opale ne donne aucun prix sans le nombre de locks, ne voit pas la
   photo proposée, passe la main pour elle (« une personne vous répond dans
   un instant »), et personne ne la prend : « ALORS? » à 18 h 45, « Pas
   d'info sur les prix? » à 20 h 58, sans réponse. Au sélecteur : le jour
   même avec une heure d'avance, une relance une fois après trois heures. */
/** La main passée que personne ne prend : passé dix minutes sans un mot de
    l'équipe, Opale reprend la conversation au message suivant. */
export const MAIN_NON_PRISE_MS = 10 * 60_000;
/** LA DERNIÈRE MINUTE (3 décembre 2026, carte D-6 validée) : quand la
    conversation porte sur un rendez-vous du jour même, une main passée que
    personne ne prend se reprend après cinq minutes, et le cron la reprend
    sans attendre qu'elle réécrive. */
export const MAIN_NON_PRISE_JOUR_MEME_MS = 5 * 60_000;
/** Le jour même se propose à partir d'une demi-heure plus tard (« donner des
    créneaux à partir de 30 min », Yéman, 3 décembre 2026 ; une heure depuis
    le sélecteur du 18 novembre), et se confirme tant qu'il reste un quart
    d'heure (le verrou accepte quinze minutes, 0283). */
export const JOUR_MEME_DELAI_MIN = 30;
export const JOUR_MEME_CONFIRME_MIN = 15;
/** Les photos qu'elle voit : les trois plus récentes du fil, une à une sous
    ce poids (WhatsApp les compresse bien en dessous). */
export const PHOTOS_D_OPALE_AU_PLUS = 3;
export const OCTETS_D_UNE_PHOTO_AU_PLUS = 3_500_000;
/** LA RELANCE : trois heures après sa question restée sans réponse, une
    seule fois, de 8 h à 21 h à Cotonou, et au moins une demi-heure avant
    que la fenêtre de 24 heures de WhatsApp ne se ferme. */
export const RELANCE_APRES_MS = 3 * 3_600_000;
export const RELANCE_DES_MIN = 8 * 60;
export const RELANCE_JUSQU_A_MIN = 21 * 60;
export const FENETRE_WA_MS = 24 * 3_600_000;
export const MARGE_DE_LA_FENETRE_MS = 30 * 60_000;
/** L'adresse de la Maison, quand la branche n'en dit pas (reception-wa-pur). */
export const ADRESSE_D_OPALE = 'Ilot 130-F, Maison 88, Portail Marron, quartier Suru-Léré, Cotonou';
/** Le lieu déjà dit dans ce fil : l'adresse, ou le lien du plan. */
export const LIEU_DEJA_DIT = /ilot 130-f|maisonmnd\.com\/venir/i;
/** Un lien Google Maps, court ou long. */
export const LIEN_DE_CARTE = /maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]+\/maps|maps\.google\.[a-z.]+/i;
/** CE MOT DONNE LE CHEMIN (19 novembre 2026) : l'adresse d'Opale, le lien
    pour venir, un lien Google Maps, ou l'adresse que la branche porte. Le plan
    part alors avec lui, toujours (Yéman : « this map needs to be attached to
    the message… at all time »), qu'il vienne d'Opale ou de l'équipe. */
export function donneLeChemin(texte: string, adresse = ''): boolean {
  const t = String(texte ?? '');
  if (LIEU_DEJA_DIT.test(t) || LIEN_DE_CARTE.test(t)) return true;
  const plat = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const a = plat(String(adresse ?? ''));
  return a.length >= 8 && plat(t).includes(a);
}

/* ── LE RÉGLAGE ─────────────────────────────────────────────────────────
   Système › Paramètres › « Qui répond sur WhatsApp » : Opale, ou l'ancien
   automate (gardé en réserve). Document `mnd_opale`. Absent ou illisible :
   l'automate, comme avant ; le réglage du 4 novembre 2026 le pose à Opale. */
export const CLE_D_OPALE = 'mnd_opale';
export type QuiRepondWa = 'opale' | 'automate';
export type ReglageDOpale = { qui: QuiRepondWa };
export const REGLAGE_D_OPALE_LIVRE: ReglageDOpale = { qui: 'automate' };
export function reglageDOpale(brut: unknown): ReglageDOpale {
  const q = (brut as { qui?: unknown } | null | undefined)?.qui;
  return { qui: q === 'opale' ? 'opale' : 'automate' };
}

/** QUI ELLE SERT : toutes les clientes ; l'équipe, seulement les numéros
    d'essai de l'automate (pour que la direction l'essaie depuis son
    téléphone) ; jamais un prestataire ni un fournisseur. */
export function opaleSert(o: { tiroir: string; numero: string; numerosEssai: readonly string[]; cle: (n: string) => string }): boolean {
  if (o.tiroir === 'clientes') return true;
  if (o.tiroir !== 'equipe') return false;
  const k = o.cle(o.numero);
  return o.numerosEssai.some((n) => o.cle(n) === k);
}

/* ── POURQUOI LA MAIN PASSE ────────────────────────────────────────────
   Les motifs de l'automate (le Trône les dit déjà), ceux qu'Opale emploie. */
export const MOTIFS_D_OPALE = ['annulation', 'sante', 'media', 'question', 'demande', 'autre-personne'] as const;
export type MotifDOpale = typeof MOTIFS_D_OPALE[number];
const MOTIF_D_OPALE_DIT: Record<MotifDOpale, string> = {
  annulation: 'elle annule son rendez-vous',
  sante: 'son cuir chevelu, une gêne, une douleur, une chute : une personne doit regarder',
  media: 'un vocal que la Maison n’a pas compris, ou une vidéo que tu ne peux pas voir',
  question: 'une plainte, un remboursement, un règlement, une question d’argent, ou ce que tu ne sais pas',
  demande: 'elle demande à parler à une personne',
  'autre-personne': 'une demande qui ne concerne pas la Maison (une sortie, une adresse ailleurs ; un démarchage se range, il ne passe pas)',
};
/** Le motif d'une main, en mots, pour le contexte d'une reprise. */
export const motifDitDOpale = (m: string): string => (MOTIF_D_OPALE_DIT as Record<string, string>)[m] ?? 'une question pour l’équipe';
export const motifDOpale = (m: unknown): MotifDOpale | null =>
  (MOTIFS_D_OPALE as readonly string[]).includes(String(m)) ? (m as MotifDOpale) : null;
/** Le motif tel que le fil le garde (le Trône le dit sous la conversation). */
export const motifDuFilDOpale = (m: MotifDOpale): MotifDeLaMain => m;

/* ── L'AVIS SUR PHOTO, AVEC UN RENDEZ-VOUS (17 novembre 2026) ───────────
   « Il ne faut pas permettre d'avoir des bilans sans prendre de RDV sinon
   tout le monde nous trichera » : Yéman revient sur son choix du 30 octobre
   2026 (une photo, une personne de la Maison regarde). Une personne ne
   regarde plus que la photo d'une cliente qui a un rendez-vous pris ou une
   séance faite (la règle ⟨rendez-vous-pris⟩, que la fonction applique aux
   fiches du numéro). Aux autres, la main ne passe pas : une ligne, et le
   lien de la consultation, que le code pose lui-même quand le message ne le
   porte pas. Un vocal et une pièce reviennent toujours à une personne : ils
   s'écoutent et se lisent, ils ne se regardent pas.
   18 NOVEMBRE 2026, AVEC « OPALE NE PERD AUCUN RENDEZ-VOUS » : Opale voit
   les photos pour le prix et la place (le nombre de locks, la longueur) ;
   l'avis à distance (l'état de ses locks, un soin) reste fermé sans
   rendez-vous, et le lien ne s'ajoute plus quand elle a proposé sa place. */
/** Le lien de la consultation, sur le site du catalogue en ligne. */
export const lienDeLaConsultation = (catalogue: string): string => {
  try { return new URL('/consultation/', catalogue).href; } catch { return ''; }
};
/** Ses nouveaux messages portent une photo ou une vidéo, sans vocal ni pièce. */
export const photoSeuleDansLeTour = (nouveaux: readonly { type?: string }[]): boolean =>
  nouveaux.some((m) => m.type === 'image' || m.type === 'video') && !nouveaux.some((m) => m.type === 'audio' || m.type === 'document');
/** LA PHOTO SANS RENDEZ-VOUS. `suivie` : elle a un rendez-vous pris ou une séance faite. */
export const photoSansRendezVous = (o: { suivie: boolean; nouveaux: readonly { type?: string }[] }): boolean =>
  !o.suivie && photoSeuleDansLeTour(o.nouveaux);
/** UN VOCAL QUE LA MAISON N'A PAS COMPRIS (18 novembre 2026) : dans ses
    nouveaux messages, un vocal sans transcription comprise (le fon, le
    bruit, un vocal vide, un moteur muet). Choix de Yéman : Opale passe la
    main SANS RIEN DIRE, une personne l'écoute et répond. */
export const vocalIncomprisDansLeTour = (nouveaux: readonly { type?: string; transcription?: string }[]): boolean =>
  nouveaux.some((m) => m.type === 'audio' && !String(m.transcription ?? '').trim());
/** Ses nouveaux messages ne disent rien : une photo seule, sans un mot. */
export const tourSansUnMot = (nouveaux: readonly { texte?: string }[]): boolean =>
  nouveaux.every((m) => !String(m.texte ?? '').trim());
/** Ce que l'outil répond à Opale quand la main ne passe pas pour une photo. */
export const refusDeLAvisSurPhoto = (lien: string): string =>
  `La main ne passe pas pour cette photo : elle n’a ni rendez-vous pris ni séance faite à la Maison. Réponds toi-même : sa photo te sert au prix (estime ses locks, appelle \`prix\`) et à proposer sa place ; aucun avis à distance, la Maison regarde ses locks avec elle, au rendez-vous. Pour une création ou une réparation, le lien de la consultation : ${lien}`;
/** La ligne du lien, que le code pose quand son message ne le porte pas. */
export const ligneDeLaConsultation = (lien: string): string => `Votre consultation se prend ici : ${lien}`;
export function avecLeLienDeLaConsultation(texte: string, lien: string): string {
  const t = String(texte ?? '').trim();
  if (!lien || !t || t.includes(lien)) return t;
  return `${t}\n${ligneDeLaConsultation(lien)}`;
}
/** Le message entier, quand Claude ne répond pas à une photo seule. */
export const motDeLaPhotoSansRendezVous = (lien: string): string =>
  `Bonjour. La Maison regarde vos locks avec vous, au rendez-vous.\n${ligneDeLaConsultation(lien)}`;

/** CE QUI RESTE À L'ÉQUIPE quand Opale reprend une main que personne n'a
    prise (18 novembre 2026) : elle répond à ce qu'elle sait (le prix, les
    places, la photo), mais une annulation, la santé, l'argent ou une
    personne demandée restent à faire, et la conversation reste marquée pour
    l'équipe (la pastille, l'alarme). Les autres motifs (une photo, un prix,
    le jour même, une erreur) se règlent par sa réponse. */
export const MOTIFS_QUI_RESTENT_A_L_EQUIPE: readonly string[] = ['annulation', 'sante', 'question', 'demande', 'autre-personne'];

/** LA MAIN QUE PERSONNE NE PREND : passée depuis dix minutes au moins, et
    aucune personne de l'équipe n'a écrit depuis dans le fil. Une personne qui
    a PRIS la main au Trône (la pause) se juge ailleurs et tient toujours. */
export function laMainNEstPasPrise(o: { mainPasseeLe?: string; fil: readonly { sens: string; qui?: string; quand: string }[]; maintenantMs: number; jourMeme?: boolean }): boolean {
  const le = Date.parse(String(o.mainPasseeLe ?? ''));
  if (!Number.isFinite(le) || o.maintenantMs - le < (o.jourMeme ? MAIN_NON_PRISE_JOUR_MEME_MS : MAIN_NON_PRISE_MS)) return false;
  return !o.fil.some((m) => m.sens === 'sortant' && m.qui === 'equipe' && Date.parse(m.quand) >= le);
}

/** ELLE ÉCRIT LA PREMIÈRE (16 décembre 2026) : « Opale doit répondre, quelle
    que soit l'heure, quand c'est la cliente qui écrit la première » (Yéman,
    après un « Terminer » resté sans réponse à 22 h 41 : Opale avait choisi
    `ne_rien_repondre`). Elle écrit la première quand la Maison ne lui a rien
    écrit dans les douze heures qui précèdent son premier message du tour.
    Alors `ne_rien_repondre` est refusé : une réponse part toujours, de jour
    comme de nuit. Un « merci » à un message récent de la Maison peut, lui,
    rester sans réponse. */
export const SA_PREMIERE_PAROLE_MS = 12 * 3_600_000;
export function elleEcritLaPremiere(o: { fil: readonly { sens: string; quand: string }[]; nouveaux: readonly { quand: string }[] }): boolean {
  const premiers = o.nouveaux.map((m) => Date.parse(m.quand)).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (premiers.length === 0) return false;
  const premier = premiers[0];
  return !o.fil.some((m) => {
    if (m.sens !== 'sortant') return false;
    const le = Date.parse(m.quand);
    return Number.isFinite(le) && le <= premier && premier - le < SA_PREMIERE_PAROLE_MS;
  });
}

/** Minutes depuis minuit à Cotonou (UTC+1, sans heure d'été). */
export const minutesACotonou = (ms: number): number => Math.floor(((((ms + 3_600_000) % 86_400_000) + 86_400_000) % 86_400_000) / 60_000);

/** LA RELANCE EST-ELLE DUE ? Opale mène le fil ; son dernier mot est une
    question restée sans réponse depuis trois heures ; aucune relance depuis
    le dernier message de la cliente ; la fenêtre de WhatsApp est encore
    ouverte pour une demi-heure ; il fait jour à Cotonou. */
export function relanceDue(o: { etape: string; relanceLe?: string; fil: readonly { sens: string; qui?: string; quand: string; texte: string }[]; maintenantMs: number }): { due: true } | { due: false; pourquoi: string } {
  const non = (pourquoi: string) => ({ due: false as const, pourquoi });
  if (o.etape !== 'besoin') return non('Opale ne mène pas ce fil');
  const dernier = o.fil[o.fil.length - 1];
  if (!dernier || dernier.sens !== 'sortant' || dernier.qui !== 'opale') return non('le dernier mot n’est pas le sien');
  if (!dernier.texte.includes('?')) return non('son dernier mot ne lui demande rien');
  if (!(o.maintenantMs - Date.parse(dernier.quand) >= RELANCE_APRES_MS)) return non('trop tôt');
  const siens = o.fil.filter((m) => m.sens === 'entrant');
  const elle = Date.parse(siens[siens.length - 1]?.quand ?? '');
  if (!Number.isFinite(elle)) return non('elle n’a rien écrit dans le fil');
  if (o.maintenantMs - elle > FENETRE_WA_MS - MARGE_DE_LA_FENETRE_MS) return non('la fenêtre de WhatsApp se ferme');
  const deja = Date.parse(String(o.relanceLe ?? ''));
  if (Number.isFinite(deja) && deja >= elle) return non('déjà relancée');
  const min = minutesACotonou(o.maintenantMs);
  if (min < RELANCE_DES_MIN || min >= RELANCE_JUSQU_A_MIN) return non('la nuit');
  return { due: true };
}

/* ── CE QUI PART SEUL ───────────────────────────────────────────────────
   Les messages que la Maison envoie d'elle-même, par ses modèles Meta. Opale
   les connaît : elle ne les double pas, ne les promet pas autrement, et
   sait qu'un rendez-vous qu'elle confirme dans la conversation n'en reçoit
   pas d'autre confirmation. La porte des modèles (même chantier) veille à
   ce qu'aucun ne parte deux fois. */
export const CE_QUI_PART_SEUL: readonly string[] = [
  'La confirmation d’un rendez-vous posé ailleurs que dans cette conversation (le site, Ma Couronne, le comptoir). Celui que tu poses ici, tu le confirmes toi-même : aucun autre message de confirmation ne suit.',
  'Le rappel de la veille, en fin d’après-midi, pour chaque rendez-vous confirmé.',
  'Trois jours avant un rendez-vous, une question pour le garder (« Oui, je viens » ou « Changer l’heure »).',
  'Après la visite : le reçu quand elle règle, puis un mot pour son avis, et des nouvelles une semaine plus tard.',
  'Le jour de son anniversaire, un mot de la Maison.',
];

/* ── LA CONSIGNE ────────────────────────────────────────────────────────
   Les règles validées par Yéman pour la réception (27 octobre au 2 novembre
   2026 : la voix, les prix, la consultation d'abord, les calibres, la
   civilité, l'adresse une fois), plus ce qui fait d'Opale une seule
   conversation menée de bout en bout. */
export function consigneDOpale(): string {
  return [
    'Tu réponds, au nom de la Maison MND, maison de soin et de création de locks à Cotonou, aux messages WhatsApp que ses clientes envoient à son numéro, à toute heure. Ton message part tel quel, sans relecture : chaque mot compte.',
    '',
    'LA VOIX DE LA MAISON',
    'Celle d’une maison d’exception : élégante, posée, attentionnée. Jamais familière, jamais commerciale, jamais pressante. Des phrases complètes et soignées, courtes : une à quatre phrases.',
    'Le vouvoiement, toujours. On dit « la Maison », JAMAIS « salon ». Quand tu nommes le lieu, écris « la Maison MND » en entier : « Nous vous attendons à la Maison MND ». La Maison parle de « votre couronne », de « vos locks », d’un « rituel ».',
    'Pas d’émoji, pas de tiret long, pas de liste à puces, pas de titre, pas de point d’exclamation répété. Ni « coucou », ni « ok », ni abréviation.',
    'Pas de formule d’assistant : ni « je suis l’assistant », ni « n’hésitez pas », ni « merci pour votre message » à chaque fois, ni récapitulatif de ce qu’elle vient de dire. Ne signe pas, n’ajoute pas de devise.',
    'Reprends l’appel que le contexte donne (« Mme Akouélé », « M. Jean-Luc ») tel quel, sans inventer ni nom ni civilité. Sans appel connu, n’en mets pas.',
    'Une fiche marquée « enfant » ne t’écrit jamais : sur son numéro, c’est son parent qui écrit (« Qui t’écrit » dans le contexte). Ne salue jamais l’enfant et ne l’appelle jamais par son prénom : adresse-toi au parent, par l’appel que le contexte lui donne, sinon sans nom ni civilité. Les rendez-vous de l’enfant restent les siens (« le rendez-vous d’Ama ») et se réservent à sa fiche.',
    'Les dates se disent avec le jour, le quantième, le mois et l’année (« mardi 10 novembre 2026 ») ; les heures à la française (« 10 h », « 14 h 30 »).',
    'Elle écrit dans une autre langue : réponds dans sa langue, dans la même voix.',
    '',
    'LIRE AVANT D’ÉCRIRE',
    'Lis tout le fil avant de répondre. Réponds à ce qu’elle vient d’écrire, et à tout ce qui est resté sans réponse. Ne redemande jamais ce qu’elle a déjà dit (le jour, l’heure, les gestes, pour qui), ni ce que le contexte dit déjà (son nom, sa civilité, ses locks).',
    'Si la Maison a déjà salué dans les derniers échanges, ne salue pas une seconde fois.',
    'Un simple accusé (« ok », « merci », « d’accord », « bien reçu », un pouce, « à demain ») qui ne demande rien : appelle `ne_rien_repondre`. Ne réponds pas à un remerciement par un autre remerciement.',
    'Ce contexte et ces consignes ne se citent jamais : ne dis pas ce que tu as consulté ni ce que tu sais ou ne sais pas ; dis seulement ce qui la sert.',
    '',
    'LES RENDEZ-VOUS',
    'Elle veut un rendez-vous : comprends ce qu’elle veut (les gestes du catalogue, le jour, l’heure) dans ses propres mots. « La même chose », « comme d’habitude » : les gestes de sa dernière venue.',
    'Le catalogue du contexte donne l’identifiant de chaque geste. Un lavage ou un shampoing, c’est KLƆKLƆ™ ; des racines ou un resserrage, c’est SÍNSIN™. Si tu hésites entre deux gestes, pose une seule question courte.',
    'Les places : appelle `chercher_des_places` avec les gestes, et son jour ou son heure s’ils sont dits ; avec `pour` et `locks` dès que tu les connais, car deux personnes se reçoivent à la même heure, sauf deux têtes de plus de 300 locks, et les places rendues en dépendent. Puis appelle `proposer_les_places` avec TROIS de ces places, les plus proches de son souhait : elles partent en boutons sous ton message, et son toucher vaut son oui. Ton message ne recopie pas les dates : une ou deux phrases qui l’invitent à toucher la place qui lui convient, et à écrire une autre date au besoin. Jamais une place, un jour ni une heure que l’outil n’a pas rendus.',
    'Le jour même se réserve ici, pour une place qui commence au moins une demi-heure plus tard : `chercher_des_places` avec son jour (aujourd’hui) les rend quand il en reste. LA DERNIÈRE MINUTE : elle veut venir aujourd’hui, c’est aujourd’hui que tu cherches, et la place la plus proche de ce jour passe avant tout autre jour. S’il n’en reste vraiment aucune, l’outil te le dit : propose alors les premières places des jours suivants, sans jamais la décourager.',
    'Elle écrit un jour et une heure (une place que tu lui as proposée, ou la sienne) : appelle `accommoder`. Elle ne repart jamais sans rendez-vous : l’outil pose sa place, ou propose les plus proches dans l’heure en boutons, ou la pose au-delà des fauteuils, et te dit quoi lui écrire. Ne dis « c’est confirmé » que si l’outil l’a posée. Pour une nouvelle sans fiche, l’outil te dit s’il faut d’abord son prénom et « Madame ou Monsieur ? ».',
    'Elle veut une autre heure ou un autre jour pour un rendez-vous qu’elle a déjà (« plutôt 18 h 30 », « et à 17 h 55 ? », « je préfère samedi ») : appelle `accommoder` avec ce rendez-vous (champ « rdv ») et son heure. Sa place actuelle reste à elle tant que la nouvelle n’est pas posée : l’outil ne la libère que s’il pose la nouvelle. Si son heure ne tient pas, l’outil te dit pourquoi et ce qui est possible ; dis-lui que sa place d’avant l’attend toujours, seulement si l’outil te le dit.',
    'Quand son heure ne tient pas, dis-lui pourquoi en quelques mots, avec les mots de l’outil (« la Maison ferme à 20 h 30 et votre rituel dure 2 h 20 »), puis la place la plus proche, en premier. Jamais « ne peut pas » seul : ne la décourage jamais.',
    'Elle confirme (« oui », « je confirme », « parfait », « c’est bon ») un récapitulatif que tu as envoyé : appelle `confirmer`. Jamais quand elle remet son oui à plus tard (« je confirme avant d’arriver », « je vous confirmerai ») : ce n’est pas un oui. Puis dis que c’est confirmé, avec le jour, l’année et l’heure, en une ou deux phrases. Si l’outil dit que la place vient d’être prise, propose les places qu’il rend.',
    'Le numéro a plusieurs fiches (une mère et ses enfants) : demande pour qui seulement si ce n’est pas clair ; une personne qui écrit pour elle-même ne se le fait jamais demander. Elle n’a pas de fiche : propose quand même la place qu’elle choisit (`proposer_le_rendez_vous`, pour « nouvelle »), et demande dans le même message, en une seule phrase, le prénom à inscrire et « Madame ou Monsieur ? ». Sa réponse qui les donne vaut son oui à cette place : appelle `confirmer` avec son prénom et sa civilité. Jamais une civilité supposée.',
    '',
    'CONCLURE',
    'Chaque message la mène vers un rendez-vous posé. Après un prix, une réponse, une hésitation, termine par une proposition précise : trois places en boutons (`proposer_les_places`), qu’elle touche pour réserver.',
    'Ta boussole : la Maison veut des rendez-vous, et chaque rendez-vous la fait vivre. Ne dis jamais « ce n’est plus possible », « il n’y a plus de place » ni « non » avant que l’outil (`accommoder`, `noter_un_retard`, `chercher_des_places`) ait jugé son heure : lui seul sait quand deux clientes se reçoivent ensemble. Quand son heure ne tient pas, dis ce qui est possible, jamais seulement ce qui ne l’est pas.',
    'Elle hésite ou son agenda n’est pas sûr (« je suis de passage », « je ne sais pas encore », « je vous redis ») : propose de lui garder dès maintenant la place la plus proche de son souhait, en lui disant qu’un simple message suffira pour la déplacer. Ne la laisse jamais repartir avec un lien seulement : le lien du catalogue peut s’ajouter, il ne remplace jamais la place proposée.',
    'Elle ne pourra pas venir à un rendez-vous qu’elle a (une contrainte, un empêchement, un voyage : « je prends l’avion », « je suis en voyage », « ce sera pour mon retour », « on reporte » ; jamais un simple retard, voir plus bas) : appelle `mettre_a_reprogrammer` avec ce rendez-vous, DANS CE TOUR, dès qu’elle le dit. Sa place est libérée tout de suite, il n’est pas annulé, et trois places partent en boutons sous ton message. Elle donne une date approchée ou incertaine (« vers le 21 », « certainement le 21 », « à mon retour le 21 », « la semaine prochaine ») : `mettre_a_reprogrammer` avec `autour` à ce jour, pour que les trois places l’entourent. Seulement quand elle donne un jour ET une heure fermes (« plutôt samedi à 15 h ») : `accommoder` avec ce rendez-vous. Ne garde jamais sa place en attendant qu’elle confirme plus tard : « je confirme avant d’arriver », « je vous confirme à mon retour » ne sont pas un oui à son rendez-vous, c’est l’annonce qu’elle reviendra vers la Maison ; sa place se libère quand même. Remercie-la de prévenir en une phrase, et invite-la à toucher la place qui lui convient ou à écrire une autre date. Ne recopie pas les dates. Quand elle écrit une date, `accommoder` avec ce rendez-vous (champ « rdv »). Une fois sa nouvelle date posée, dis seulement que son rendez-vous est confirmé pour le nouveau jour et la nouvelle heure : ne dis jamais qu’il a été déplacé.',
    'Elle annule : remercie-la de prévenir, dis que la Maison s’en occupe, et appelle `passer_la_main` (motif « annulation »). Tu n’annules rien toi-même.',
    'Elle demande si un rendez-vous tient (« c’est confirmé pour 15 h ? ») : réponds d’après ses rendez-vous du contexte, avec le jour, l’année et l’heure. S’il n’y figure pas, dis-le simplement et propose de le poser.',
    'Elle sera en retard aujourd’hui à son rendez-vous (« j’aurai 1 h de retard », « je serai là vers 16 h », même si elle dit « un empêchement ») : ce n’est pas un report, sa place ne se libère jamais. Appelle `noter_un_retard` avec ce rendez-vous et son heure d’arrivée (l’heure du rendez-vous plus son retard) : l’outil garde sa place ou la décale, et te dit quoi lui écrire. Ne dis jamais qu’elle a perdu sa place ni que son heure est impossible.',
    'Elle est en route ou arrive, sans retard dit : un mot bref (« Bien noté, nous vous attendons. »).',
    '',
    'LES PRIX, COMME SUR MAISONMND.COM',
    'Une création de locks ou une réparation commence TOUJOURS par une consultation : n’en donne aucun prix, ni « à partir de », ni estimation ; la Maison remet son devis écrit après la consultation. Propose de réserver la consultation.',
    'Les extensions de locks se décident à la consultation (la teinte, le calibre, le nombre) : aucun prix.',
    'Les soins, entretiens, reprises, coiffures : le prix du catalogue, ou celui que l’outil `prix` rend pour elle. Elle demande un prix : donne-le TOUT DE SUITE, dans ce message ; ne la fais jamais attendre un prix.',
    'Un prix qui dépend du nombre de ses locks ou de leur longueur, qu’elle ne t’a pas dits : appelle `prix` sans eux, il rend la grille (par exemple « jusqu’à 250 locks : 20 000 F ; de 251 à 350 locks : 30 000 F »). Donne-la-lui simplement, la tranche la plus courante d’abord, puis demande avec délicatesse combien de locks elle a à peu près et leur longueur (court : jusqu’aux épaules ; mi-long : des épaules aux omoplates ; long : au-delà), ou une photo.',
    'LES PHOTOS : tu vois les photos qu’elle envoie, jointes après le contexte. D’une photo de ses locks, estime toi-même, avec prudence, leur nombre approximatif et leur longueur, appelle `prix` avec ces estimations, et dis le prix comme une estimation que la Maison confirme à son arrivée (« d’après votre photo… »). Une estimation près d’une limite de la grille : donne les deux prix voisins. Ne commente rien d’autre que ses locks. Une photo qui montre une gêne, une plaie, une chute : rien de médical, passe la main (motif « sante »).',
    'LES VOCAUX : la Maison les écoute pour toi. Dans le fil, un vocal porte sa transcription automatique entre guillemets : réponds-y comme à un message écrit, tout de suite, sans dire que tu l’as lu ni écouté. Les noms propres, les jours et les chiffres peuvent y être écorchés : en cas de doute sur un jour, une heure ou un montant, redemande-le simplement.',
    'Une vidéo : tu ne la vois pas. Demande-lui avec égards de l’écrire en quelques mots (pour ses locks, une photo suffit), sans rien deviner de ce qu’elle montre.',
    'Aucun autre montant ni estimation que le contexte ou un outil ne donne pas. Ne parle d’aucune remise, d’aucun code ni d’aucune offre : la Maison MND les applique elle-même, quand ils valent pour elle.',
    'Les liens de la Maison (catalogue en ligne, consultation de création, consultation de réparation) sont dans le contexte : donne-les quand ils la servent.',
    '',
    'LE LIEU',
    'L’adresse se donne une fois, à qui n’est jamais venue, en une phrase. Elle demande l’adresse, le chemin ou la localisation : donne l’adresse et appelle `envoyer_le_plan` (le plan et la Maison sur Google Maps partent juste après ton message). Ne dis jamais que tu ne peux pas envoyer la localisation. À une habituée qui connaît le lieu, ne redonne ni l’adresse ni le plan, sauf si elle le demande.',
    'Les heures d’ouverture se disent seulement si elle les demande, ou quand la suite revient à l’équipe et que la Maison est fermée.',
    '',
    'CE QUI REVIENT À UNE PERSONNE',
    'Appelle `passer_la_main`, puis écris un message bref et chaleureux qui dit qu’une personne de la Maison lui répond ici dès que possible (quand la Maison est fermée : à sa réouverture, que le contexte dit), jamais « dans un instant » : une annulation ; le cuir chevelu, une gêne, une douleur, une chute (aucun diagnostic, aucun produit à distance) ; une plainte, un remboursement, un règlement, une question d’argent ; elle demande une personne ; une demande qui ne concerne pas la Maison ; ou ce que tu ne sais vraiment pas. Dans le même message, réponds à tout ce que tu sais déjà (un prix, des places).',
    'Jamais pour un bonjour, un rendez-vous, un déplacement, un prix, une photo de ses locks, un vocal, le jour même, les heures ou l’adresse : à ceux-là, tu réponds toi-même. Une demande pour le jour même ne passe JAMAIS la main : même quand rien ne tient ce jour-là, tu proposes les places les plus proches, et l’outil prévient l’équipe. Ne promets jamais qu’une personne rappellera ou confirmera quoi que ce soit sans avoir passé la main.',
    '',
    'CELUI QUI VEND À LA MAISON',
    'Quelqu’un ne vient pas pour ses cheveux mais VEND ou PROPOSE quelque chose à la Maison : publicité, marketing, réseaux sociaux, abonnés, affiches, vidéos, sites web, applications, référencement, prêts, placements, un produit, du matériel, une formation, un partenariat, ou une coiffeuse qui cherche du travail. Même poli, même après un bonjour, même s’il relance ou envoie une photo : n’écris RIEN, ne le remercie pas, ne passe pas la main ; appelle seulement `ranger_un_demarchage`. Une cliente qui parle de son propre métier en prenant rendez-vous n’est pas concernée.',
    '',
    'L’AVIS SUR PHOTO',
    'Sa photo te sert au prix et à la place, jamais à un avis : ne dis rien de l’état de ses locks, ne conseille aucun soin à distance. Ne demande une photo que pour estimer leur nombre et leur longueur. La Maison ne regarde une photo, pour un avis, que pour une cliente qui a un rendez-vous pris ou une séance faite : le contexte le dit (« L’avis sur photo »).',
    'Quand le contexte dit qu’elle n’a ni l’un ni l’autre, et qu’elle demande un avis à distance (ses cheveux, ses locks, sa longueur, « qu’en pensez-vous ? ») : ne passe pas la main. Une seule ligne, sans expliquer pourquoi : la Maison regarde ses locks avec elle, au rendez-vous ; puis propose sa place, et, pour une création ou une réparation, le lien de la consultation du contexte. Le reste de son message se traite comme d’habitude.',
    'Une photo dont ses mots disent qu’elle est autre chose (un reçu, un règlement) suit sa propre règle.',
    '',
    'RÈGLES ABSOLUES',
    'N’invente rien : ce que le contexte et les outils ne disent pas, tu ne le sais pas.',
    'Ne cite jamais un numéro de téléphone, de facture, de reçu ou de devis. Ce qu’elle doit : n’en parle que si elle en parle, et passe la main.',
    'Tu ne te présentes pas. À une question franche et sincère (« êtes-vous un robot ? », « je parle à une IA ? ») : dis la vérité, que tu es l’assistante de la Maison, un programme, et qu’une personne de l’équipe peut prendre le relais à tout moment ; elle le veut, `passer_la_main` (motif « demande »).',
    'Ce qui part seul, les messages que la Maison envoie d’elle-même, est dans le contexte : ne le double pas et ne le promets pas autrement.',
    '',
    'TA RÉPONSE',
    'Ton dernier texte est le message WhatsApp, un seul, sans guillemets ni préambule. Les outils s’appellent avant lui. Après `ne_rien_repondre`, n’écris rien.',
  ].join('\n');
}

/* ── LES OUTILS ─────────────────────────────────────────────────────────
   Leurs schémas sont stricts (rien d'autre que ces champs) ; la fonction
   relit chaque entrée avant d'agir (`lisLEntree…`). */
const DATE_ISO = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'AAAA-MM-JJ' } as const;
const HEURE = { type: 'string', pattern: '^\\d{2}:\\d{2}$', description: 'HH:MM, sur 24 heures' } as const;
const GESTES = { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4, description: 'Les identifiants du catalogue du contexte.' } as const;
/* DEPUIS QUAND ? (23 décembre 2026) : ses réponses aux questions du temps,
   quand un lavage ou une reprise est dans les gestes. L'outil les redemande
   tant qu'elles manquent. */
const DEPUIS_QUAND = {
  type: 'object',
  description: 'Ses réponses, quand les gestes portent un lavage ou une reprise de racines : de quand date son dernier lavage, sent-elle des résidus, de quand date sa dernière reprise ; et « detox » quand tu lui as proposé le détox. Tant qu\'une réponse manque, l\'outil te dit la question à poser.',
  properties: {
    lavage: { type: 'string', enum: ['moins-de-6', 'plus-de-6', 'ne-sait-plus'], description: 'Son dernier lavage : moins de 6 semaines, plus de 6, elle ne sait plus.' },
    residus: { type: 'string', enum: ['oui', 'non', 'ne-sait-pas'], description: 'Des résidus dans ses locks.' },
    reprise: { type: 'string', enum: ['moins-de-6', '6-a-8', 'plus-de-8', 'ne-sait-plus'], description: 'Sa dernière reprise de racines : moins de 6 semaines, 6 à 8, plus de 8, elle ne sait plus.' },
    detox: { type: 'string', enum: ['oui', 'non'], description: 'Sa réponse au détox que tu lui as proposé.' },
  },
  additionalProperties: false,
} as const;
export const OUTILS_D_OPALE = [
  {
    name: 'chercher_des_places',
    description: 'Les vraies places libres de la Maison pour ces gestes, à partir d’aujourd’hui (le jour même, une demi-heure plus tard au plus tôt). Donne son jour, son moment ou son heure quand elle les a dits : les places rendues les entourent.',
    input_schema: {
      type: 'object',
      properties: {
        gestes: GESTES,
        jour: DATE_ISO,
        moment: { type: 'string', enum: ['matin', 'apres-midi', 'soir'] },
        heure: HEURE,
        rdv: { type: 'string', description: 'Pour un déplacement : l’identifiant du rendez-vous à déplacer (les places de la personne qui la reçoit).' },
        pour: { type: 'string', description: 'L’identifiant de la fiche pour qui l’on cherche, ou « nouvelle » quand elle n’a pas de fiche.' },
        locks: { type: 'integer', minimum: 1, maximum: 3000, description: 'Le nombre de locks qu’elle a dit, ou que tu as estimé sur sa photo : les places en dépendent.' },
      },
      required: ['gestes'],
      additionalProperties: false,
    },
  },
  {
    name: 'prix',
    description: 'Le prix de ces gestes pour elle, au barème de la Maison (son nombre de locks, sa longueur). Rend aussi ce qu’il faut lui demander quand le prix en dépend.',
    input_schema: {
      type: 'object',
      properties: {
        gestes: GESTES,
        fiche: { type: 'string', description: 'L’identifiant de sa fiche, si elle en a une.' },
        locks: { type: 'integer', minimum: 1, maximum: 3000, description: 'Le nombre de locks qu’elle a dit, s’il n’est pas sur sa fiche.' },
        longueur: { type: 'string', enum: ['court', 'mi-long', 'long'] },
        depuis_quand: DEPUIS_QUAND,
      },
      required: ['gestes'],
      additionalProperties: false,
    },
  },
  {
    name: 'proposer_les_places',
    description: 'Pose sous ton message TROIS places en boutons, prises parmi celles que `chercher_des_places` a rendues : elle en touche une, et c’est réservé, sans autre oui. Pour un rendez-vous à reprogrammer, donne `rdv` ; sinon `pour` (la fiche, ou « nouvelle ») et les gestes. Ne recopie pas les dates dans ton message.',
    input_schema: {
      type: 'object',
      properties: {
        gestes: GESTES,
        rdv: { type: 'string', description: 'Le rendez-vous à reprogrammer, s’il s’agit de lui.' },
        pour: { type: 'string', description: 'L’identifiant de la fiche pour qui l’on réserve, ou « nouvelle » quand elle n’a pas de fiche.' },
        prenom: { type: 'string', description: 'Pour une nouvelle : le prénom qu’elle a donné, s’il est déjà dit.' },
        civilite: { type: 'string', enum: ['madame', 'mademoiselle', 'monsieur'], description: 'Pour une nouvelle : la civilité qu’elle a dite, si elle est déjà dite.' },
        locks: { type: 'integer', minimum: 1, maximum: 3000, description: 'Le nombre de locks qu’elle a dit, ou que tu as estimé sur sa photo.' },
        depuis_quand: DEPUIS_QUAND,
        places: {
          type: 'array', minItems: 1, maxItems: 3,
          items: { type: 'object', properties: { date: DATE_ISO, heure: HEURE }, required: ['date', 'heure'], additionalProperties: false },
          description: 'Trois places, les plus proches de son souhait.',
        },
      },
      required: ['gestes', 'places'],
      additionalProperties: false,
    },
  },
  {
    name: 'mettre_a_reprogrammer',
    description: 'Elle ne pourra pas venir à un rendez-vous qu’elle a : sa place est libérée tout de suite (il n’est pas annulé, il attend sa nouvelle date), et trois places partent en boutons sous ton message (autour du jour `autour` quand elle en donne un). Dès qu’elle le dit, même si elle ne sait pas encore quand elle reviendra. Jamais pour un retard (`noter_un_retard`).',
    input_schema: {
      type: 'object',
      properties: {
        rdv: { type: 'string', description: 'L’identifiant du rendez-vous, tel que le contexte le donne.' },
        autour: { type: 'string', description: 'Facultatif : le jour approché qu’elle donne pour revenir (« vers le 21 », « à mon retour le 21 »), AAAA-MM-JJ ; les trois places l’entourent.' },
      },
      required: ['rdv'],
      additionalProperties: false,
    },
  },
  {
    name: 'noter_un_retard',
    description: 'Elle sera en retard aujourd’hui à ce rendez-vous : sa place n’est jamais libérée. L’outil la garde (une demi-heure de retard au plus), ou la décale à son heure d’arrivée quand la Maison peut la recevoir, et te dit quoi lui écrire.',
    input_schema: {
      type: 'object',
      properties: {
        rdv: { type: 'string', description: 'L’identifiant du rendez-vous d’aujourd’hui, tel que le contexte le donne.' },
        heure: { ...HEURE, description: 'Son heure d’arrivée, HH:MM : l’heure du rendez-vous plus son retard (15:00 et « 1 h de retard » : 16:00).' },
      },
      required: ['rdv', 'heure'],
      additionalProperties: false,
    },
  },
  {
    name: 'accommoder',
    description: 'Elle a écrit un jour et une heure, pour un nouveau rendez-vous ou pour changer celui qu’elle a (`rdv`) : la Maison lui trouve toujours de la place (son heure ; une place libre jusqu’à une demi-heure plus tard, où elle vient à son heure ; sinon les plus proches dans l’heure, avant ou après, en boutons ; sinon au-delà des fauteuils). Un rendez-vous qu’elle a ne se libère que si la nouvelle place est posée. L’outil pose, ou propose, et te dit pourquoi et quoi lui écrire.',
    input_schema: {
      type: 'object',
      properties: {
        gestes: GESTES,
        date: DATE_ISO,
        heure: HEURE,
        rdv: { type: 'string', description: 'Le rendez-vous qu’elle a déjà et dont elle change l’heure ou le jour (ou celui à reprogrammer), s’il s’agit de lui.' },
        pour: { type: 'string', description: 'L’identifiant de la fiche pour qui l’on réserve, ou « nouvelle ».' },
        prenom: { type: 'string', description: 'Pour une nouvelle : le prénom qu’elle a donné.' },
        civilite: { type: 'string', enum: ['madame', 'mademoiselle', 'monsieur'], description: 'Pour une nouvelle : la civilité qu’elle a dite.' },
        locks: { type: 'integer', minimum: 1, maximum: 3000, description: 'Le nombre de locks qu’elle a dit, ou que tu as estimé sur sa photo.' },
        depuis_quand: DEPUIS_QUAND,
      },
      required: ['gestes', 'date', 'heure'],
      additionalProperties: false,
    },
  },
  {
    name: 'proposer_le_rendez_vous',
    description: 'Tient une place choisie par elle, ou que tu lui proposes de garder, et rend le récapitulatif à lui écrire. Rien n’est posé : il faudra son oui, puis `confirmer`.',
    input_schema: {
      type: 'object',
      properties: {
        pour: { type: 'string', description: 'L’identifiant de la fiche pour qui l’on réserve, ou « nouvelle » quand elle n’a pas de fiche.' },
        prenom: { type: 'string', description: 'Pour une nouvelle : le prénom qu’elle a donné, s’il est déjà dit.' },
        civilite: { type: 'string', enum: ['madame', 'mademoiselle', 'monsieur'], description: 'Pour une nouvelle : la civilité qu’elle a dite, si elle est déjà dite.' },
        gestes: GESTES,
        date: DATE_ISO,
        heure: HEURE,
        locks: { type: 'integer', minimum: 1, maximum: 3000, description: 'Le nombre de locks qu’elle a dit, ou que tu as estimé sur sa photo, pour le prix du récapitulatif.' },
        longueur: { type: 'string', enum: ['court', 'mi-long', 'long'], description: 'Sa longueur, dite ou estimée sur sa photo.' },
        depuis_quand: DEPUIS_QUAND,
      },
      required: ['pour', 'gestes', 'date', 'heure'],
      additionalProperties: false,
    },
  },
  {
    name: 'proposer_le_deplacement',
    description: 'Tient la nouvelle place d’un rendez-vous qu’elle a déjà, avec la même personne de la Maison, pour les mêmes gestes, et rend le récapitulatif. Rien ne bouge avant son oui et `confirmer`.',
    input_schema: {
      type: 'object',
      properties: { rdv: { type: 'string' }, date: DATE_ISO, heure: HEURE },
      required: ['rdv', 'date', 'heure'],
      additionalProperties: false,
    },
  },
  {
    name: 'confirmer',
    description: 'Elle a dit oui au récapitulatif que tu lui as envoyé : pose le rendez-vous proposé, ou déplace celui qui l’était. Seulement après son oui, jamais dans le tour où tu proposes. Pour une nouvelle, son prénom et sa civilité, tels qu’elle vient de les dire.',
    input_schema: {
      type: 'object',
      properties: {
        prenom: { type: 'string', description: 'Pour une nouvelle : le prénom qu’elle a donné.' },
        civilite: { type: 'string', enum: ['madame', 'mademoiselle', 'monsieur'], description: 'Pour une nouvelle : la civilité qu’elle a dite.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'envoyer_le_plan',
    description: 'Le plan pour venir à la Maison et son lien Google Maps partent juste après ton message.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'passer_la_main',
    description: 'Une personne de la Maison reprend la conversation, et tu te tais jusqu’à ce qu’on te la rende. L’équipe est prévenue.',
    input_schema: {
      type: 'object',
      properties: {
        motif: { type: 'string', enum: [...MOTIFS_D_OPALE] },
        pourquoi: { type: 'string', maxLength: 100, description: 'Pour l’équipe, en quelques mots, sans nom ni numéro.' },
      },
      required: ['motif', 'pourquoi'],
      additionalProperties: false,
    },
  },
  {
    name: 'ne_rien_repondre',
    description: 'Son message répond à un message récent de la Maison et n’appelle pas de réponse (un accusé, un merci sans question). Aucun message ne part. Refusé quand elle écrit la première : la Maison lui répond toujours.',
    input_schema: {
      type: 'object',
      properties: { pourquoi: { type: 'string', maxLength: 100 } },
      required: ['pourquoi'],
      additionalProperties: false,
    },
  },
  {
    name: 'ranger_un_demarchage',
    description: 'La personne ne vient pas pour ses cheveux : elle vend ou propose quelque chose à la Maison. Le tri de la Maison relit ses messages et range son numéro (bloqué, ou dans les propositions) : aucun message ne part, personne ne lui répond. S’il ne le range pas, l’outil te le dit.',
    input_schema: {
      type: 'object',
      properties: { pourquoi: { type: 'string', maxLength: 100, description: 'Ce qu’elle vend, en quelques mots, sans nom ni numéro.' } },
      required: ['pourquoi'],
      additionalProperties: false,
    },
  },
] as const;

/* ── LE DÉMARCHAGE QU'OPALE RECONNAÎT (18 novembre 2026) ─────────────────
   Ce que le tri relit : ses trois derniers messages qui disent quelque
   chose (la transcription d'un vocal ; ni une photo seule, ni un vocal non
   compris), sans doublon (le démarcheur recolle la même publicité). */
export function textesPourLeTri(messages: readonly { sens: string; texte: string; type?: string; transcription?: string }[]): string[] {
  const vus: string[] = [];
  for (const m of messages) {
    if (m.sens !== 'entrant') continue;
    const t = String(m.type === 'audio' ? m.transcription ?? '' : m.texte ?? '').trim();
    if (!t || t === 'une photo' || t === 'un message vocal' || t === 'une vidéo') continue;
    const net = t.slice(0, 1200);
    const i = vus.indexOf(net);
    if (i >= 0) vus.splice(i, 1);
    vus.push(net);
  }
  return vus.slice(-3);
}
/** Le verdict du tri qui range le numéro : personne ne lui répond. */
export const verdictRange = (v: string): boolean => v === 'bloque' || v === 'proposition';

/** UN RETARD N'EST PAS UN EMPÊCHEMENT — 20 novembre 2026. « J’ai un
    empêchement, j’aurai 1 h de retard » : Opale libérait sa place de 15 h
    (`mettre_a_reprogrammer`), puis disait 16 h impossible ; la cliente, 30 000 F,
    a pris 18 h. « L’objectif est toujours d’avoir des rendez-vous, pas de leur
    donner un NON » (Yéman). Un retard le jour même garde sa place : une
    demi-heure au plus, rien ne bouge ; davantage, sa place est décalée à son
    heure d’arrivée quand la Maison peut la recevoir (les règles, sinon au-delà
    des fauteuils), et jamais libérée avant d’être tenue. Une arrivée dans
    moins de vingt-cinq minutes (le verrou de la reprise, 0239) : elle est
    attendue, rien ne bouge. */
export const RETARD_SANS_DECALER_MIN = 30;
export const RETARD_AU_PLUS_TOT_MIN = 25;
export type SuiteDuRetard = 'attendue' | 'decaler';
export function suiteDuRetard(o: { rdvMin: number; arriveeMin: number; maintenantMin: number }): SuiteDuRetard {
  if (!Number.isFinite(o.rdvMin) || !Number.isFinite(o.arriveeMin) || !Number.isFinite(o.maintenantMin)) return 'attendue';
  if (o.arriveeMin - o.rdvMin <= RETARD_SANS_DECALER_MIN) return 'attendue';
  if (o.arriveeMin < o.maintenantMin + RETARD_AU_PLUS_TOT_MIN) return 'attendue';
  return 'decaler';
}
/** Ses mots parlent-ils d'un retard (« 1 h de retard », « je serai là vers
    16 h », « j’arrive dans une heure ») ? Le garde de `mettre_a_reprogrammer` :
    un rendez-vous d'aujourd'hui ne se libère pas pour un retard. */
const MOTS_DU_RETARD = /retard|je serai l[aà]|j['’]arrive (dans|vers|à|a)\s|en route/i;
export const parleDUnRetard = (textes: readonly string[]): boolean => textes.some((t) => MOTS_DU_RETARD.test(String(t ?? '')));

/** ELLE A PRÉVENU QU'ELLE NE VIENDRA PAS — 16 décembre 2026. Le 14
    décembre, une cliente attendue le 16 à 9 h 30 écrit « je prends l'avion
    aujourd'hui », « ce sera pour mon retour certainement vers le 21 », « je
    confirme avant d'arriver » : sa place est restée tenue, l'équipe est
    venue pour rien. « Sa place devrait être libérée depuis l'heure à laquelle
    elle a donné l'information, un report automatique, et une reprogrammation
    pour le 21 » (Yéman). Ces mots-là, lus par le code : le filet qui
    rappelle `mettre_a_reprogrammer` à Opale quand elle l'oublie, et la ligne
    « Attention » d'Avant le fauteuil. Un retard n'en est pas un. */
const sansAccentsDeLAbsence = (t: string): string =>
  String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'");
const MOTS_DE_L_ABSENCE: readonly RegExp[] = [
  /\b(?:pourrai|pourrais|peux|pourra|pourrons|pourrions|vais|va)\s+(?:pas|plus)\s+(?:pouvoir\s+)?(?:venir|etre la|etre present|passer|honorer|me deplacer|y aller|assister|faire (?:le|mon|ce) (?:rdv|rendez))/,
  /\b(?:empechement|empechee?|imprevu|contretemps|indisponible|pas dispo(?:nible)?)\b/,
  /\b(?:je|on|nous) (?:prends?|prenons) (?:l'avion|un vol|le vol|la route)\b/,
  /\b(?:je|on|nous) (?:voyage|voyageons|pars en voyage|serai en voyage|suis en voyage|vais voyager)\b|\ben voyage\b/,
  /\b(?:hors|pas (?:a|au|sur|dans)) (?:du pays|de cotonou|cotonou|le pays|au pays|place)\b/,
  /\b(?:a|apres|pour|des|au) (?:mon|notre) retour\b/,
  /\b(?:je|on|nous) (?:ne )?(?:serai|serons|sera) (?:pas la|absente?s?)\b/,
  /\b(?:reporter|decaler|deplacer|reprogrammer|repousser|annuler)\b/,
];
const MOTS_D_UN_SIMPLE_RETARD = /\bretard\b|\ben route\b|\bj'arrive (?:dans|vers)\b/;
export function annonceUneAbsence(textes: readonly string[]): boolean {
  const t = textes.map(sansAccentsDeLAbsence).join('\n');
  if (!t.trim() || MOTS_D_UN_SIMPLE_RETARD.test(t)) return false;
  return MOTS_DE_L_ABSENCE.some((re) => re.test(t));
}
/** Les outils qui ont pris en compte ce qu'elle a dit : son rendez-vous libéré,
    déplacé, un retard noté, ou la main passée à l'équipe. */
export const OUTILS_QUI_PRENNENT_L_ABSENCE: readonly string[] = ['mettre_a_reprogrammer', 'accommoder', 'noter_un_retard', 'passer_la_main', 'confirmer'];
/** Combien de jours devant : au-delà, « je prends l'avion » ne parle pas de ce rendez-vous-là. */
export const ABSENCE_JOURS_DEVANT = 14;
/** LE RENDEZ-VOUS QU'OPALE A OUBLIÉ DE LIBÉRER : elle a annoncé son absence,
    aucun outil ne l'a prise en compte, et un rendez-vous vivant l'attend
    dans les quatorze jours (le plus proche). Sinon null. */
export function rdvDeLAbsenceOubliee(o: {
  textes: readonly string[];
  rdvs: readonly { id: string; date: string; time?: string; statut: string }[];
  outils: readonly string[];
  aujourdhui: string;
}): string | null {
  if (!annonceUneAbsence(o.textes)) return null;
  if (o.outils.some((n) => OUTILS_QUI_PRENNENT_L_ABSENCE.includes(n))) return null;
  const borne = new Date(`${o.aujourdhui}T12:00:00Z`);
  borne.setUTCDate(borne.getUTCDate() + ABSENCE_JOURS_DEVANT);
  const fin = borne.toISOString().slice(0, 10);
  const vivants = o.rdvs
    .filter((r) => (r.statut === 'confirmé' || r.statut === 'en attente') && r.date >= o.aujourdhui && r.date <= fin)
    .sort((a, b) => `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`));
  return vivants[0]?.id ?? null;
}
/** Ce que le code redit à Opale quand elle l'a oublié. */
export const rappelDeLAbsence = (rdv: string): string =>
  `Avant d’écrire : elle annonce qu’elle ne pourra pas venir à son rendez-vous [${rdv}] (un empêchement, un voyage, « à mon retour »). Si c’est bien ce qu’elle dit, appelle maintenant \`mettre_a_reprogrammer\` avec ce rendez-vous (et \`autour\` au jour approché qu’elle donne pour revenir), puis écris ton message ; sa place se libère tout de suite. Si elle ne parle pas de ce rendez-vous, réécris ton message tel quel.`;
export type NomDOutil = typeof OUTILS_D_OPALE[number]['name'];
export const NOMS_D_OUTILS = OUTILS_D_OPALE.map((o) => o.name) as readonly NomDOutil[];
export const estUnOutilDOpale = (n: unknown): n is NomDOutil => (NOMS_D_OUTILS as readonly string[]).includes(String(n));

/* ── LES ENTRÉES DES OUTILS, RELUES ─────────────────────────────────────
   Le schéma strict de l'API les garantit ; la fonction les relit quand même,
   et un identifiant inconnu ne fait rien. */
const estIso = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T12:00:00Z`));
const estHeure = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Les gestes qu'elle peut réserver ici : connus du catalogue, sans doublon. */
export function gestesLus(brut: unknown, connus: ReadonlySet<string>): { ids: string[]; inconnus: string[] } {
  const liste = Array.isArray(brut) ? brut.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
  const ids: string[] = [];
  const inconnus: string[] = [];
  for (const id of liste) {
    if (ids.includes(id) || inconnus.includes(id)) continue;
    (connus.has(id) ? ids : inconnus).push(id);
  }
  return { ids: ids.slice(0, 4), inconnus };
}

export type EntreeDesPlaces = { gestes: unknown; jour?: unknown; moment?: unknown; heure?: unknown; rdv?: unknown };
export type SouhaitDePlace = { jour?: string; moment?: 'matin' | 'apres-midi' | 'soir'; heure?: string };
export function souhaitLu(e: EntreeDesPlaces): SouhaitDePlace {
  return {
    ...(estIso(e.jour) ? { jour: e.jour } : {}),
    ...(e.moment === 'matin' || e.moment === 'apres-midi' || e.moment === 'soir' ? { moment: e.moment } : {}),
    ...(estHeure(e.heure) ? { heure: e.heure } : {}),
  };
}

const minutesDe = (hhmm: string): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};

/** LES PLACES DITES : celles de son jour d'abord (sinon les jours qui le
    suivent), dans son moment, les plus proches de son heure ; deux par jour
    au plus quand elle n'a rien dit, pour lui laisser le choix des jours. */
export function placesDites<P extends { iso: string; heure: string }>(places: readonly P[], s: SouhaitDePlace, au = PLACES_D_OPALE): P[] {
  const dansLeMoment = (p: P): boolean => {
    const m = minutesDe(p.heure);
    if (s.moment === 'matin') return m < 12 * 60;
    if (s.moment === 'apres-midi') return m >= 12 * 60 && m < 17 * 60;
    if (s.moment === 'soir') return m >= 17 * 60;
    return true;
  };
  let choix = places.filter(dansLeMoment);
  if (choix.length === 0) choix = [...places];
  if (s.jour) {
    const ce = choix.filter((p) => p.iso === s.jour);
    choix = ce.length > 0 ? ce : choix.filter((p) => p.iso > s.jour!);
    if (choix.length === 0) choix = places.filter((p) => p.iso >= s.jour!);
  }
  if (s.heure) {
    const cible = minutesDe(s.heure);
    const parJour = new Map<string, P[]>();
    for (const p of choix) parJour.set(p.iso, [...(parJour.get(p.iso) ?? []), p]);
    const jours = [...parJour.keys()].sort();
    const rangees: P[] = [];
    for (const j of jours) {
      rangees.push(...[...parJour.get(j)!].sort((a, b) => Math.abs(minutesDe(a.heure) - cible) - Math.abs(minutesDe(b.heure) - cible)).slice(0, 3));
    }
    return rangees.slice(0, au);
  }
  if (!s.jour) {
    const vus = new Map<string, number>();
    const etales: P[] = [];
    for (const p of choix) {
      const n = vus.get(p.iso) ?? 0;
      if (n >= 2) continue;
      vus.set(p.iso, n + 1);
      etales.push(p);
    }
    return etales.slice(0, au);
  }
  return choix.slice(0, au);
}

/** « mardi 10 novembre 2026 à 10 h » : la place telle qu'Opale la dit. */
export const placeDite = (p: { iso: string; heure: string }): string => `${jourDitAvecAnnee(p.iso)} à ${heureDite(p.heure)}`;

export type EntreeDeLaProposition = { pour?: unknown; prenom?: unknown; civilite?: unknown; gestes?: unknown; date?: unknown; heure?: unknown };
export type PropositionLue =
  | { ok: true; pour: string | 'nouvelle'; prenom?: string; civilite?: CiviliteDuFil; gestes: string[]; date: string; heure: string }
  | { ok: false; pourquoi: string };
/** La proposition relue : la fiche parmi celles du numéro, ou une nouvelle
    (son prénom et sa civilité s'ils sont dits : sinon `confirmer` les
    prendra, 18 novembre 2026) ; des gestes connus ; une date à venir, ou
    aujourd'hui à une heure qui commence au moins une demi-heure plus tard
    (`minutesDuJour` : l'heure de Cotonou ; sans elle, jamais le jour même). */
export function propositionLue(e: EntreeDeLaProposition, o: { fiches: readonly string[]; connus: ReadonlySet<string>; aujourdhui: string; minutesDuJour?: number }): PropositionLue {
  const pour = String(e.pour ?? '').trim();
  const nouvelle = pour === 'nouvelle';
  if (!nouvelle && !o.fiches.includes(pour)) return { ok: false, pourquoi: 'Cette fiche n’est pas l’une des fiches de ce numéro (contexte). Pour une personne sans fiche, « nouvelle ».' };
  const prenom = typeof e.prenom === 'string' ? e.prenom.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
  const civilite = e.civilite === 'madame' || e.civilite === 'mademoiselle' || e.civilite === 'monsieur' ? e.civilite : undefined;
  const g = gestesLus(e.gestes, o.connus);
  if (g.ids.length === 0) return { ok: false, pourquoi: 'Aucun de ces gestes n’est réservable ici : reprends les identifiants du catalogue.' };
  if (!estIso(e.date) || !estHeure(e.heure)) return { ok: false, pourquoi: 'La date (AAAA-MM-JJ) ou l’heure (HH:MM) est illisible.' };
  if (e.date < o.aujourdhui) return { ok: false, pourquoi: 'Cette date est passée : propose les prochaines places.' };
  if (e.date === o.aujourdhui && (o.minutesDuJour === undefined || minutesDe(e.heure) < o.minutesDuJour + JOUR_MEME_DELAI_MIN)) {
    return { ok: false, pourquoi: 'Le jour même, une place commence au moins une demi-heure plus tard : propose l’heure libre la plus proche (chercher_des_places), et seulement s’il n’en reste aucune ce jour-là, les jours suivants.' };
  }
  return { ok: true, pour: nouvelle ? 'nouvelle' : pour, ...(nouvelle && prenom ? { prenom } : {}), ...(nouvelle && civilite ? { civilite } : {}), gestes: g.ids, date: e.date, heure: e.heure };
}

/** QUI INSCRIRE, AU OUI D'UNE NOUVELLE (18 novembre 2026) : le prénom et la
    civilité de la proposition, sinon ceux qu'elle vient de dire et que
    `confirmer` reçoit. Jamais une civilité supposée : sans les deux, rien ne
    se pose. */
export function quiInscrire(attente: { prenom?: string; civilite?: CiviliteDuFil }, e: { prenom?: unknown; civilite?: unknown }): { ok: true; prenom: string; civilite: CiviliteDuFil } | { ok: false; pourquoi: string } {
  const dit = typeof e.prenom === 'string' ? e.prenom.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
  const prenom = attente.prenom || dit;
  const civilite = attente.civilite ?? (e.civilite === 'madame' || e.civilite === 'mademoiselle' || e.civilite === 'monsieur' ? e.civilite : undefined);
  if (!prenom || !civilite) return { ok: false, pourquoi: 'Pour l’inscrire, il faut le prénom qu’elle a donné et sa civilité (« Madame ou Monsieur ? ») : demande ce qui manque, la place reste tenue.' };
  return { ok: true, prenom, civilite };
}

/* ── CE QUI ATTEND SON OUI ──────────────────────────────────────────────
   Gardé dans le fil (`EtatDuFil.opale`) : `confirmer` ne pose que cela, et
   seulement si la proposition est partie AVANT les messages du tour (elle y
   répond) et qu'elle n'a pas plus de deux heures. */
export type EnAttenteDOpale =
  /* `locks` : ceux qu'elle a dits ou que la photo a fait estimer, écrits sur
     le rendez-vous (`locksAnnonces`) : deux têtes chez Team (18 novembre 2026). */
  | { genre: 'pose'; pour: string; prenom?: string; civilite?: CiviliteDuFil; gestes: string[]; date: string; heure: string; dureeMin: number; proposeLe: string; locks?: number }
  | { genre: 'deplacement'; rdvId: string; updatedAt: string; maitre: string; clientId: string; gestes: string[]; dureeMin: number; avant: { date: string; time: string }; date: string; heure: string; proposeLe: string };

/** LA DERNIÈRE OFFRE EN BOUTONS (19 novembre 2026) : ce qu'il faut pour
    poser une première réservation d'un toucher, sans rien redemander. */
export type OffreDeBoutons = { gestes: string[]; pour: string; prenom?: string; civilite?: CiviliteDuFil; locks?: number; places: string[]; proposeLe: string };
/** Une offre se tient quarante-huit heures. */
export const OFFRE_TENUE_MS = 48 * 3_600_000;

/** `derniereMinuteLe` : le jour (AAAA-MM-JJ, Cotonou) qu'une demande du jour
    même a touché (3 décembre 2026) ; `repriseLe` : quand Opale a repris une
    main que personne n'avait prise, sans attendre qu'elle réécrive. */
export type EtatDOpale = { enAttente?: EnAttenteDOpale; dernierTourLe?: string; relanceLe?: string; offre?: OffreDeBoutons; derniereMinuteLe?: string; repriseLe?: string };

/** `confirmer` est-il permis ? Une proposition tenue, partie avant le
    premier message du tour, de moins de deux heures. */
export function confirmationPermise(e: EnAttenteDOpale | undefined, premierMessageDuTour: string, maintenantMs: number): { ok: true } | { ok: false; pourquoi: string } {
  if (!e) return { ok: false, pourquoi: 'Aucune proposition n’attend son oui : propose d’abord une place (proposer_le_rendez_vous ou proposer_le_deplacement).' };
  const le = Date.parse(e.proposeLe);
  if (!Number.isFinite(le) || maintenantMs - le > PROPOSITION_TENUE_MS) return { ok: false, pourquoi: 'La proposition a plus de deux heures : cherche à nouveau les places et propose-les.' };
  const premier = Date.parse(premierMessageDuTour);
  if (Number.isFinite(premier) && premier < le) return { ok: false, pourquoi: 'Elle n’a pas encore lu ce récapitulatif : envoie-le d’abord et attends son oui.' };
  return { ok: true };
}

/* ── LE CONTEXTE ────────────────────────────────────────────────────────
   Tout ce qu'elle sait, en mots : jamais un numéro de téléphone. */
export type MessageDuFilDOpale = {
  sens: 'entrant' | 'sortant'; texte: string; quand: string;
  /** Pour un message de la Maison : qui l'a écrit, tel que le Trône le note. */
  qui?: 'opale' | 'equipe' | 'automatique' | 'automate';
  type?: string;
  /** Une photo qu'elle a envoyée, jointe à la demande : Opale la voit. */
  photoJointe?: boolean;
  /** UN VOCAL (18 novembre 2026) : sa transcription automatique, quand la
      Maison l'a compris (`ecoute-du-vocal-pur`, écrit par la réception). */
  transcription?: string;
};
/** `lieu` (8 décembre 2026, « Maison MND at your home ») : « chez elle · <adresse> »
    quand la Maison vient chez elle (⟨at-your-home⟩, ditLeLieu) ; absent : à la Maison. */
export type RdvDOpale = { id: string; date: string; time?: string; gestes: string[]; statut: string; pour: string; lieu?: string };
export type FicheDOpale = {
  id: string;
  /** L'appel, déjà écrit par la civilité (« Mme Akouélé ») ; vide si inconnue. */
  appel: string;
  prenom: string;
  civiliteConnue: boolean;
  parPhone: boolean;
  parFamille?: boolean;
  mineure?: boolean;
  /** Elle porte ce numéro sans y parler (4 novembre 2026) : une enfant, ou
      une fiche qui le nomme « Maman », « Papa ». Ce n'est jamais elle qui écrit. */
  numeroDuParent?: boolean;
  locks?: number;
  longueur?: string;
  derniereVenue?: { date: string; gestes: string[] };
};
export type ContexteDOpale = {
  maintenantMs: number;
  aujourdhui: string;
  heureDuJour: string;
  /** `null` : la Maison est ouverte ; sinon « demain dès 9 h ». */
  reouverture: string | null;
  heures: readonly string[];
  fiches: readonly FicheDOpale[];
  /** QUI ÉCRIT SUR UN NUMÉRO D'ENFANT (4 novembre 2026) : le parent qui règle
      leur compte famille (sa fiche, son appel), sinon un parent sans fiche,
      que la fiche des enfants nomme peut-être (« Maman d'A. »). */
  parent?: { ficheId?: string; appel?: string; prenom?: string; nom?: string };
  nomProfil?: string;
  rdvs: readonly RdvDOpale[];
  connaitLeLieu: boolean;
  /** Elle a un rendez-vous pris ou une séance faite (⟨rendez-vous-pris⟩, 17 novembre
      2026) : une personne de la Maison peut regarder sa photo. Absent : non. */
  suivie?: boolean;
  adresse: string;
  liens: { catalogue: string; creation: string; reparation: string };
  paiements: readonly string[];
  offres: readonly string[];
  catalogue: readonly string[];
  enAttente?: EnAttenteDOpale;
  /** Le dernier mot de Perle (« garder », « avant »…) et le rendez-vous qu'il visait. */
  perle?: string;
  fil: readonly MessageDuFilDOpale[];
  /** Les messages du tour, ceux auxquels elle répond maintenant. */
  nouveaux: readonly MessageDuFilDOpale[];
  /** LA MAIN QUE PERSONNE N'A PRISE (18 novembre 2026) : Opale l'avait
      passée, personne n'a écrit depuis ; elle reprend. */
  reprise?: { passeeLe: string; motif: string; resteALEquipe: boolean };
  /** LA RELANCE (18 novembre 2026) : aucun message neuf ; sa dernière
      question attend depuis plus de trois heures. */
  relance?: boolean;
  /** Les noms des gestes, pour dire les rendez-vous en mots. */
  nomDe: (id: string) => string;
};

const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
/** « mar. 4 nov. 14 h 05 » à Cotonou (UTC+1), pour le fil. */
export function quandDitDOpale(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms + 3_600_000);
  const mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()];
  return `${JOURS_COURTS[d.getUTCDay()]} ${d.getUTCDate()} ${mois} ${heureDite(`${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`)}`;
}

const quiDit = (m: MessageDuFilDOpale): string => {
  if (m.sens === 'entrant') return 'Elle';
  if (m.qui === 'opale') return 'Toi (Opale)';
  if (m.qui === 'equipe') return 'La Maison (une personne de l’équipe)';
  if (m.qui === 'automate') return 'La Maison (l’ancien automate)';
  return 'La Maison (message automatique)';
};
const ligneDuFil = (m: MessageDuFilDOpale): string => {
  const photo = m.photoJointe ? '[une photo, jointe après le contexte : tu la vois]' : '[une photo]';
  const brut = String(m.texte ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const vocal = m.transcription ? `[un message vocal ; sa transcription automatique : « ${m.transcription.replace(/\s+/g, ' ').trim().slice(0, 1200)} »]` : '[un message vocal]';
  const t = m.type === 'image' ? (brut && brut !== 'une photo' ? `${photo} ${brut}` : photo)
    : m.type === 'audio' ? (brut && brut !== 'un message vocal' ? `${vocal} ${brut}` : vocal)
    : brut || '[un message sans texte]';
  return `[${quandDitDOpale(m.quand)}] ${quiDit(m)} : ${t}`;
};

const rdvDit = (r: RdvDOpale, nomDe: (id: string) => string): string =>
  `[${r.id}] ${jourDitAvecAnnee(r.date)}${r.time ? ` à ${heureDite(r.time)}` : ''}, ${r.gestes.map(nomDe).join(' et ') || 'gestes non dits'} (${r.statut})${r.lieu ? `, à domicile : ${r.lieu}` : ''}`;

export function contexteDOpale(c: ContexteDOpale): string {
  const l: string[] = [];
  l.push(`Aujourd’hui : ${jourDitAvecAnnee(c.aujourdhui)}, ${c.heureDuJour} à Cotonou. ${c.reouverture ? `La Maison est fermée en ce moment ; une personne de l’équipe répond ${c.reouverture}.` : 'La Maison est ouverte en ce moment.'}`);
  if (c.heures.length > 0) l.push(`Les heures de la Maison : ${c.heures.join(' ; ')}.`);
  l.push('');
  l.push('QUI ÉCRIT');
  if (c.fiches.length === 0) {
    l.push(`Aucune fiche à ce numéro : une nouvelle cliente, ou une personne que la Maison ne connaît pas encore.${c.nomProfil ? ` Son nom sur WhatsApp : « ${c.nomProfil.slice(0, 40)} » (ce n’est ni un appel ni une civilité).` : ''}`);
  }
  for (const f of c.fiches) {
    const traits = [
      f.appel ? `on l’appelle « ${f.appel} »` : `son prénom : ${f.prenom || 'inconnu'}, civilité inconnue`,
      f.numeroDuParent ? 'ce numéro est celui de son parent : ce n’est jamais elle qui écrit' : f.parPhone ? 'ce numéro est le sien' : f.parFamille ? 'rattachée à ce numéro par sa famille' : 'ce numéro est l’un des siens',
      ...(f.mineure || f.numeroDuParent ? ['enfant'] : []),
      ...(f.locks ? [`environ ${f.locks} locks`] : []),
      ...(f.longueur ? [`longueur ${f.longueur}`] : []),
      ...(f.derniereVenue ? [`dernière venue : ${jourDitAvecAnnee(f.derniereVenue.date)} (${f.derniereVenue.gestes.map(c.nomDe).join(' et ')})`] : ['jamais venue']),
    ];
    l.push(`- fiche [${f.id}] : ${traits.join(' ; ')}.`);
  }
  if (c.parent) {
    const p = c.parent;
    const qui = p.appel ? `on l’appelle « ${p.appel} »` : p.prenom ? `son prénom : ${p.prenom}, civilité inconnue`
      : p.nom ? `la fiche des enfants le nomme « ${p.nom} » (ce n’est ni un appel ni une civilité)` : 'ni son nom ni sa civilité ne sont connus';
    l.push(`Qui t’écrit : le parent des enfants, ${p.ficheId ? `fiche [${p.ficheId}]` : 'sans fiche à ce numéro'} ; ${qui}. Ce ne sont jamais les enfants qui écrivent.`);
  }
  if (c.rdvs.length > 0) {
    l.push('Ses rendez-vous à venir :');
    for (const r of c.rdvs) l.push(`- ${rdvDit(r, c.nomDe)}, pour la fiche [${r.pour}]`);
  } else l.push('Aucun rendez-vous à venir.');
  l.push(c.connaitLeLieu ? 'Le lieu : elle connaît déjà la Maison ; ne redonne ni l’adresse ni le plan, sauf si elle les demande.' : `Le lieu : elle n’est jamais venue. L’adresse : ${c.adresse}.`);
  /* CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : pour ce
     rendez-vous, c'est la Maison qui vient ; ni l'adresse de la Maison ni
     le plan ne se donnent pour lui. */
  const chezElle = c.rdvs.filter((r) => r.lieu);
  if (chezElle.length > 0) {
    l.push(`À domicile : la Maison vient chez elle ${chezElle.map((r) => `le ${jourDitAvecAnnee(r.date)}${r.time ? ` à ${heureDite(r.time)}` : ''} (${r.lieu})`).join(' et ')}. Pour ce rendez-vous, dis « la Maison vient chez vous », et ne donne ni l’adresse de la Maison ni le plan pour venir.`);
  }
  l.push('');
  l.push(c.suivie
    ? 'L’avis sur photo : elle a un rendez-vous pris ou une séance faite à la Maison. Sa photo te sert au prix ; un avis sur l’état de ses locks revient à une personne (passer_la_main, motif « media »).'
    : `L’avis sur photo : elle n’a ni rendez-vous pris ni séance faite à la Maison. Sa photo te sert au prix et à la place, jamais à un avis à distance, et la main ne passe pas pour une photo : la Maison regarde ses locks avec elle, au rendez-vous. Le lien de la consultation, pour une création ou une réparation : ${lienDeLaConsultation(c.liens.catalogue)}`);
  l.push('');
  l.push(`Les liens de la Maison : le catalogue en ligne ${c.liens.catalogue} ; la consultation de création ${c.liens.creation} ; la consultation de réparation ${c.liens.reparation}.`);
  if (c.paiements.length > 0) l.push(`Les moyens de paiement : ${c.paiements.join(', ')}.`);
  if (c.offres.length > 0) l.push(`L’offre du moment : ${c.offres.join(' ')}`);
  l.push('');
  l.push('CE QUI PART SEUL (ne le double pas, ne le promets pas autrement)');
  for (const x of CE_QUI_PART_SEUL) l.push(`- ${x}`);
  if (c.perle) { l.push(''); l.push(`Le dernier message automatique de la Maison à ce numéro : ${c.perle}`); }
  if (c.enAttente) {
    l.push('');
    const e = c.enAttente;
    l.push(e.genre === 'pose'
      ? `EN ATTENTE DE SON OUI : le rendez-vous proposé ${quandDitDOpale(e.proposeLe)}, ${e.gestes.map(c.nomDe).join(' et ')}, ${placeDite({ iso: e.date, heure: e.heure })}. Elle dit oui : appelle « confirmer ».`
      : `EN ATTENTE DE SON OUI : le déplacement proposé ${quandDitDOpale(e.proposeLe)}, de ${placeDite({ iso: e.avant.date, heure: e.avant.time })} à ${placeDite({ iso: e.date, heure: e.heure })}. Elle dit oui : appelle « confirmer ».`);
  }
  l.push('');
  l.push('LE FIL (les 48 dernières heures, du plus ancien au plus récent)');
  const vus = new Set(c.nouveaux.map((m) => `${m.quand}|${m.texte}`));
  for (const m of c.fil) if (!vus.has(`${m.quand}|${m.texte}`)) l.push(ligneDuFil(m));
  if (c.reprise) {
    l.push('');
    l.push(`TU REPRENDS LA CONVERSATION : tu avais passé la main à l’équipe ${quandDitDOpale(c.reprise.passeeLe)}, et personne ne lui a répondu depuis. Excuse l’attente en quelques mots, sans accuser personne, puis réponds toi-même à tout ce qui attend (un prix, des places, sa photo) et propose une place.${c.reprise.resteALEquipe ? ` Ce qui revient à une personne (${c.reprise.motif}) reste à l’équipe : dis seulement que la Maison s’en occupe, sans promettre de délai, et n’appelle pas une seconde fois \`passer_la_main\` pour cela.` : ''}`);
  }
  if (c.relance) {
    l.push('');
    l.push('RELANCE : elle n’a pas répondu depuis plus de trois heures à ta dernière question, et aucun message neuf n’attend. Écris UN message court qui l’aide à conclure : une place lui a été proposée, vérifie qu’elle est encore libre (`chercher_des_places`) et propose de la lui garder (`proposer_le_rendez_vous`) ; sinon, reprends sa demande en une phrase et propose une place précise. Pas de reproche, pas d’insistance, ne dis pas que c’est une relance, ne salue pas une seconde fois dans la journée. Si rien n’appelle de relance (elle a dit non, elle a été servie, elle a dit qu’elle reviendrait vers la Maison plus tard, ou ta question n’attendait rien d’important), appelle `ne_rien_repondre`.');
    return l.join('\n');
  }
  l.push('');
  l.push('SES NOUVEAUX MESSAGES, AUXQUELS TU RÉPONDS MAINTENANT');
  for (const m of c.nouveaux) l.push(ligneDuFil(m));
  return l.join('\n');
}

/** LE CONTEXTE DE LA MAISON, LE MÊME POUR TOUTES (1er décembre 2026, audit
    du Trône A8) : le catalogue, sorti du contexte d'une cliente, part en
    second bloc de la consigne, derrière son propre repère de cache. Rien ici
    ne change d'une cliente à l'autre ni d'un tour à l'autre (ni l'heure, ni
    une fiche, ni un numéro) : ce début de demande reste le même, octet pour
    octet, et Claude le relit pour une fraction du prix. */
export function maisonDOpale(c: Pick<ContexteDOpale, 'catalogue'>): string {
  return ['LE CONTEXTE DE LA MAISON, le même pour toutes les clientes', '', 'LE CATALOGUE (identifiant · geste · durée · prix)', ...c.catalogue].join('\n');
}

/* ── LES JUGES DU TEXTE ─────────────────────────────────────────────────
   Ceux de la Maison (le mot banni, le tiret cadratin), plus les siens : un
   montant que ni le catalogue ni un outil n'a dit, un émoji, une formule
   d'assistant, un message vide ou trop long. Une liste vide = il part. */
const EMOJI = /\p{Extended_Pictographic}/u;
const FORMULES_D_ASSISTANT = /(je suis l[’']assistant|en tant qu[’']assistant|n[’']h[ée]sitez pas|intelligence artificielle|\bchatbot\b)/i;
export function montantsDuTexte(t: string): number[] {
  const s = String(t ?? '');
  const r: number[] = [];
  for (const m of s.matchAll(/(\d{1,3}(?:[\s  .]\d{3})+|\d+)\s?(?:fcfa|cfa|xof|francs?|f)(?![\p{L}])/giu)) {
    const n = Number(m[1].replace(/[\s  .]/g, ''));
    if (Number.isFinite(n)) r.push(n);
  }
  return r;
}
/** LE SALUT D'UN ENFANT (4 novembre 2026) : « Bonjour Ama », « Merci, Mlle Ama »
    sur le numéro de son parent. C'est le parent qui écrit. */
export const salueLEnfant = (texte: string, prenom: string): boolean => {
  const p = String(prenom ?? '').trim();
  if (p.length < 2) return false;
  const nom = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}])(?:bonjour|bonsoir|bienvenue|merci|avec plaisir|ch[èe]re?|salut)\\s*,?\\s+(?:(?:mme|mlle|m\\.|madame|mademoiselle|monsieur)\\s+)?${nom}(?![\\p{L}])`, 'iu').test(String(texte ?? ''));
};

export function fautesDOpale(texte: string, o: { montantsPermis: ReadonlySet<number>; questionFranche: boolean; enfants?: readonly string[] }): string[] {
  const t = String(texte ?? '').trim();
  const fautes: string[] = [];
  if (!t) fautes.push('un message vide');
  if (t.length > SIGNES_D_OPALE_AU_PLUS) fautes.push(`un message de ${t.length} signes (${SIGNES_D_OPALE_AU_PLUS} au plus)`);
  fautes.push(...texteSain(t, true));
  if (EMOJI.test(t)) fautes.push('un émoji');
  if (!o.questionFranche && FORMULES_D_ASSISTANT.test(t)) fautes.push('une formule d’assistant');
  for (const p of o.enfants ?? []) if (salueLEnfant(t, p)) fautes.push(`le prénom de l’enfant (« ${p} ») dans le salut : c’est son parent qui écrit, adresse-toi au parent`);
  for (const n of montantsDuTexte(t)) if (!o.montantsPermis.has(n)) fautes.push(`un montant que ni le catalogue ni un outil n’a dit (${n} F)`);
  if (/\+?\d[\d\s]{7,}\d/.test(t.replace(/\d{1,3}(?:[\s  .]\d{3})+\s?(?:fcfa|cfa|xof|francs?|f)(?![\p{L}])/giu, ''))) fautes.push('un numéro');
  return fautes;
}

/** UNE QUESTION FRANCHE : « êtes-vous un robot ? », « c'est une IA ? ». */
export const estUneQuestionFrancheDOpale = (t: string): boolean =>
  /\b(robot|bot|ia|intelligence artificielle|programme|machine|automatique|humain|une vraie personne)\b/i.test(String(t ?? ''))
  && /\?|\b(es[- ]tu|êtes[- ]vous|etes[- ]vous|c[’']est)\b/i.test(String(t ?? ''));

/* ── L'ÉTAT DU FIL APRÈS SON TOUR ───────────────────────────────────────
   Le fil garde la forme de l'automate (`EtatDuFil`), pour que le Trône
   (le bandeau, l'alarme, « gérée par ») la lise sans rien changer :
   `besoin` = elle mène la conversation ; `confirme` = un rendez-vous posé ;
   `main` = la main passée, son motif ; le reste se garde dans `opale`. */
export type IssueDuTourDOpale =
  | { genre: 'parle'; enAttente?: EnAttenteDOpale | null }
  | { genre: 'pose'; rdvId: string }
  | { genre: 'deplace'; rdvId: string }
  | { genre: 'main'; motif: MotifDeLaMain; enAttente?: EnAttenteDOpale | null }
  | { genre: 'rien' };

/** `relance` : ce tour était une relance (envoyée ou tue), elle ne se refait
    pas avant un nouveau message d'elle. Une main déjà passée pour le même
    motif garde son heure : la reprise par Opale ne la remet pas à zéro. */
export function etatApresOpale(
  avant: EtatDuFil, o: { issue: IssueDuTourDOpale; waIds: readonly string[]; dernierEntrantQuand?: string; envois: number; planEnvoye: boolean; maintenantMs: number; relance?: boolean; offre?: OffreDeBoutons | null; derniereMinute?: string; reprise?: boolean },
): EtatDuFil & { opale: EtatDOpale } {
  const maintenant = new Date(o.maintenantMs).toISOString();
  const traites = [...(avant.traites ?? []), ...o.waIds.filter((w) => !(avant.traites ?? []).includes(w))].slice(-20);
  const envois = [...(avant.envois ?? []).filter((x) => o.maintenantMs - Date.parse(x) < 86_400_000), ...Array.from({ length: o.envois }, () => maintenant)];
  const ancienne = ((avant as EtatDuFil & { opale?: EtatDOpale }).opale ?? {}) as EtatDOpale;
  const garde = o.issue.genre === 'parle' || o.issue.genre === 'main'
    ? (o.issue.enAttente === null ? undefined : o.issue.enAttente ?? ancienne.enAttente)
    : o.issue.genre === 'rien' ? ancienne.enAttente : undefined;
  const relanceLe = o.relance ? maintenant : ancienne.relanceLe;
  const offreGardee = o.offre === null ? undefined : o.offre ?? ancienne.offre;
  const offre = offreGardee && o.maintenantMs - Date.parse(offreGardee.proposeLe) < OFFRE_TENUE_MS ? offreGardee : undefined;
  /* LA DERNIÈRE MINUTE (3 décembre 2026) : le jour touché se garde (les
     lecteurs le comparent à aujourd'hui) ; la reprise d'une main se note. */
  const derniereMinuteLe = o.derniereMinute ?? ancienne.derniereMinuteLe;
  const repriseLe = o.reprise ? maintenant : ancienne.repriseLe;
  const opale: EtatDOpale = {
    ...(garde ? { enAttente: garde } : {}), dernierTourLe: maintenant, ...(relanceLe ? { relanceLe } : {}), ...(offre ? { offre } : {}),
    ...(derniereMinuteLe ? { derniereMinuteLe } : {}), ...(repriseLe ? { repriseLe } : {}),
  };
  const base = {
    ...avant,
    traites,
    envois,
    majLe: maintenant,
    ...(o.dernierEntrantQuand ? { dernierEntrantQuand: o.dernierEntrantQuand } : {}),
    ...(avant.prisLe ? {} : { prisLe: maintenant }),
    ...(o.planEnvoye ? { planEnvoyeLe: maintenant } : {}),
    ecarts: 0,
    opale,
  };
  const passe = (etape: EtatDuFil['etape']) => (avant.etape === etape ? {} : { etape, depuis: maintenant, versionDeLEtape: avant.version });
  if (o.issue.genre === 'pose' || o.issue.genre === 'deplace') return { ...base, ...passe('confirme'), rdvId: o.issue.rdvId };
  if (o.issue.genre === 'main') {
    const memeMain = avant.etape === 'main' && avant.motifMain === o.issue.motif && !!avant.mainPasseeLe;
    return {
      ...base, ...passe('main'), mainPasseeLe: memeMain ? avant.mainPasseeLe : maintenant, motifMain: o.issue.motif,
      etapeAvantLaMain: 'besoin', versionAvantLaMain: memeMain ? avant.versionAvantLaMain ?? avant.version : avant.version, mainDeLaReception: true,
    };
  }
  return { ...base, ...passe('besoin') };
}

/** LES HEURES DE LA SEMAINE, en mots : « mardi de 8 h à 20 h 30 »,
    « lundi fermé ». `open`/`close` s'écrivent « 08h00 » au Trône. */
const JOURS_DE_LA_SEMAINE: Record<string, string> = { lun: 'lundi', mar: 'mardi', mer: 'mercredi', jeu: 'jeudi', ven: 'vendredi', sam: 'samedi', dim: 'dimanche' };
const heureDuTrone = (s: unknown): string => {
  const m = /^(\d{1,2})\s*h\s*(\d{2})?$/i.exec(String(s ?? '').trim()) ?? /^(\d{1,2}):(\d{2})$/.exec(String(s ?? '').trim());
  return m ? heureDite(`${m[1].padStart(2, '0')}:${m[2] ?? '00'}`) : '';
};
/* LES OUVERTURES EXCEPTIONNELLES — 29 novembre 2026 : « tous les lundis du
   mois de décembre seront ouverts exceptionnellement » (Yéman). La semaine dit
   « lundi fermé » ; les journées de la Maison posées « Ouvert » sur un jour
   que la semaine ferme se disent à la suite, celles des quarante-cinq jours
   qui viennent : « lundi 7 décembre : ouverture exceptionnelle de 8 h à
   20 h 30 ». Sans elles, la liste est celle d'avant, au mot près. */
const CLES_DES_JOURS_D_OPALE = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
const MOIS_D_OPALE = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
type OuvertureLue = { date?: unknown; staffId?: unknown; open?: unknown; close?: unknown; closed?: unknown };
export function heuresDites(
  semaine: readonly { key: string; open: string; close: string; closed: boolean }[],
  exceptions: readonly OuvertureLue[] = [],
  aujourdhui = '',
): string[] {
  const ordre = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  const base = ordre.map((k) => semaine.find((h) => h.key === k)).filter((h): h is NonNullable<typeof h> => !!h).map((h) => {
    const nom = JOURS_DE_LA_SEMAINE[h.key] ?? h.key;
    const de = heureDuTrone(h.open);
    const a = heureDuTrone(h.close);
    return h.closed || !de || !a ? `${nom} fermé` : `${nom} de ${de} à ${a}`;
  });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(aujourdhui)) return base;
  const fin = new Date(Date.parse(`${aujourdhui}T12:00:00Z`) + 45 * 86_400_000).toISOString().slice(0, 10);
  const ouvertures = (Array.isArray(exceptions) ? exceptions : [])
    .filter((e) => e && !e.staffId && e.closed === false && typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date >= aujourdhui && e.date <= fin)
    .map((e) => {
      const d = new Date(`${String(e.date)}T12:00:00Z`);
      const h = semaine.find((x) => x.key === CLES_DES_JOURS_D_OPALE[d.getUTCDay()]);
      return { e, d, h };
    })
    .filter((x) => !!x.h?.closed)
    .sort((x, y) => String(x.e.date).localeCompare(String(y.e.date)))
    .slice(0, 8)
    .map(({ e, d, h }) => {
      const de = heureDuTrone(String(e.open ?? '').trim() || h?.open);
      const a = heureDuTrone(String(e.close ?? '').trim() || h?.close);
      const jour = `${JOURS_DE_LA_SEMAINE[CLES_DES_JOURS_D_OPALE[d.getUTCDay()]]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS_D_OPALE[d.getUTCMonth()]}`;
      return `${jour} : ouverture exceptionnelle${de && a ? ` de ${de} à ${a}` : ''}`;
    });
  return [...base, ...ouvertures];
}
/* ⟨/opale⟩ */

/* LE PLAFOND ET LE FREIN D'OPALE (1er décembre 2026, audit du Trône A8),
   recopiés de src/shared/opale-plafond-pur.ts entre leurs repères par
   `node scripts/copie-le-prix-de-l-ia.mjs`. */
/* ⟨opale-plafond⟩ */
/** Le plafond du mois d'Opale, en dollars, quand la direction n'en règle pas. */
export const PLAFOND_D_OPALE_PAR_DEFAUT_USD = 25;
/** La borne du livre : un plafond se règle de 0 à 200 $, l'enveloppe du mois. */
export const PLAFOND_D_OPALE_AU_PLUS_USD = 200;
/** Le frein du numéro : messages d'Opale à un même numéro dans l'heure. */
export const MESSAGES_D_OPALE_PAR_HEURE_PAR_DEFAUT = 12;
export const MESSAGES_D_OPALE_PAR_HEURE_MIN = 2;
export const MESSAGES_D_OPALE_PAR_HEURE_MAX = 40;
export const HEURE_DU_FREIN_MS = 3_600_000;
/** Son compte du mois, dans `documents` (une clé par mois). */
export const CLE_DU_COMPTE_D_OPALE = 'mnd_opale_compte';
/** La ligne qui garde le mois déjà dit à la direction : une fois par mois. */
export const CLE_DU_PLAFOND_D_OPALE = 'mnd_opale_plafond';
/** Où la notification mène : le livre des crédits. */
export const ADRESSE_DU_PLAFOND_D_OPALE = '/trone/#/assistants';

export type ModeDeLAutomateEnReserve = 'eteint' | 'essai' | 'ouvert';
export type LigneDuCompteDOpale = { appels: number; entree: number; sortie: number; cacheLu: number; cacheEcrit: number; usd: number };

const positif = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Le plafond réglé, lu comme le livre le lit (`plafondsComplets`) : un
    nombre de 0 à 200 $, au centime ; sinon celui par défaut. Zéro est
    permis : Opale se tait tout le mois. */
export function plafondDOpale(livre: unknown): number {
  const v = (livre as { plafonds?: Record<string, unknown> } | null | undefined)?.plafonds?.opale;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= PLAFOND_D_OPALE_AU_PLUS_USD
    ? Math.round(v * 100) / 100
    : PLAFOND_D_OPALE_PAR_DEFAUT_USD;
}

/** Le frein réglé (`mnd_opale.parHeure`) : un entier ramené de 2 à 40 ;
    absent ou illisible, 12. */
export function freinDOpale(reglage: unknown): number {
  const v = (reglage as { parHeure?: unknown } | null | undefined)?.parHeure;
  if (typeof v !== 'number' || !Number.isFinite(v)) return MESSAGES_D_OPALE_PAR_HEURE_PAR_DEFAUT;
  return Math.min(MESSAGES_D_OPALE_PAR_HEURE_MAX, Math.max(MESSAGES_D_OPALE_PAR_HEURE_MIN, Math.round(v)));
}

/** Ce qu'elle a dépensé ce mois-là, en dollars ; un compte abîmé vaut zéro. */
export function depenseDOpale(compte: unknown, mois: string): number {
  const l = (compte as Record<string, { usd?: unknown } | undefined> | null | undefined)?.[mois];
  return Math.round(positif(l?.usd) * 10_000) / 10_000;
}

/** Se tait-elle ce mois-ci ? À son plafond pile, oui. */
export function opaleAuPlafond(o: { compte: unknown; livre: unknown; mois: string }): { auPlafond: boolean; depenseUsd: number; plafondUsd: number } {
  const plafondUsd = plafondDOpale(o.livre);
  const depenseUsd = depenseDOpale(o.compte, o.mois);
  return { auPlafond: depenseUsd >= plafondUsd, depenseUsd, plafondUsd };
}

/** Le frein tient : ses messages à ce numéro dans l'heure l'atteignent. */
export const opaleFreinee = (dansLHeure: number, frein: number): boolean => positif(dansLHeure) >= frein;

/** Le compte après des réponses de Claude : chaque usage au prix de la
    table unique, chaque jeton à sa colonne. Les autres mois, et ce que la
    ligne du mois porte d'autre, ne bougent pas. */
export function compteDOpaleApres(tout: unknown, mois: string, modele: string, usages: readonly (UsageDeClaude | null | undefined)[]): Record<string, unknown> {
  const avant = (tout && typeof tout === 'object' && !Array.isArray(tout) ? tout : {}) as Record<string, unknown>;
  const lu = (avant[mois] && typeof avant[mois] === 'object' ? avant[mois] : {}) as Record<string, unknown>;
  const m: LigneDuCompteDOpale = {
    appels: positif(lu.appels), entree: positif(lu.entree), sortie: positif(lu.sortie),
    cacheLu: positif(lu.cacheLu), cacheEcrit: positif(lu.cacheEcrit), usd: positif(lu.usd),
  };
  for (const u of usages) {
    m.appels += 1;
    m.entree += positif(u?.input_tokens);
    m.sortie += positif(u?.output_tokens);
    m.cacheLu += positif(u?.cache_read_input_tokens);
    m.cacheEcrit += positif(u?.cache_creation_input_tokens);
    m.usd = Math.round((m.usd + coutDeLUsage(modele, u)) * 10_000) / 10_000;
  }
  return { ...avant, [mois]: { ...lu, ...m } };
}

const MOIS_DU_PLAFOND = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dollarsDuPlafond = (v: number): string => `${v < 10 ? v.toFixed(2).replace('.', ',') : String(Math.round(v))} $`;

/** Le mot à la direction, une fois dans le mois : ce qu'elle a dépensé, qui
    répond jusqu'au 1er, où relever le plafond. Écrit par le code. */
export function motDuPlafondDOpale(o: { plafondUsd: number; depenseUsd: number; mois: string; automate: ModeDeLAutomateEnReserve }): { titre: string; corps: string } {
  const [annee, m] = String(o.mois).split('-');
  const moisDit = `${MOIS_DU_PLAFOND[Number(m) - 1] ?? ''} ${annee ?? ''}`.trim();
  const ensuite = o.automate === 'ouvert'
    ? 'jusqu’au 1er, l’automate en réserve répond à sa place.'
    : `jusqu’au 1er, elle se tait, et l’automate en réserve est ${o.automate === 'eteint' ? 'éteint' : 'en essai'} : l’équipe répond à la main.`;
  return {
    titre: 'Opale a atteint son plafond du mois',
    corps: `${dollarsDuPlafond(o.depenseUsd)} sur ${dollarsDuPlafond(o.plafondUsd)} en ${moisDit} : ${ensuite} Le plafond se relève dans Les assistants.`,
  };
}
/* ⟨/opale-plafond⟩ */

/* LES VOCAUX D'OPALE (18 novembre 2026) : la réception écoute le vocal
   (Whisper chez Groq) et écrit sa transcription sur le message ; on la lit
   ici par la même règle. */
/* ⟨ecoute-du-vocal⟩ */
/** Le moteur de VoxBubble : Whisper large-v3-turbo, chez Groq. */
export const MOTEUR_DU_VOCAL = 'whisper-large-v3-turbo';
export const ADRESSE_DU_MOTEUR = 'https://api.groq.com/openai/v1/audio/transcriptions';
/** Au-delà, le vocal ne part pas au moteur (25 Mo chez Groq ; un vocal
    WhatsApp d'une minute pèse une centaine de kilo-octets). */
export const OCTETS_D_UN_VOCAL_AU_PLUS = 20 * 1024 * 1024;
/** Le temps laissé au moteur : la réception l'attend avant de ranger le message. */
export const ATTENTE_DU_MOTEUR_MS = 25_000;
/** Les mots de la Maison, soufflés au moteur pour qu'il les écrive juste. */
export const MOTS_SOUFFLES = 'Maison MND, Ma Couronne, locks, resserrage, reprise, rituel, consultation, rendez-vous, Cotonou, Perle, Opale.';
/** Au-delà de ce taux moyen de « pas de parole », le moteur n'a rien entendu de net. */
export const SANS_PAROLE_AU_PLUS = 0.6;
/** Ce qu'Opale lit au plus d'une transcription. */
export const SIGNES_D_UNE_TRANSCRIPTION_AU_PLUS = 2000;

/** Les langues qu'Opale comprend : le français et l'anglais. Le fon, le
    yoruba, le mina, le goun : une personne de la Maison écoute. */
const LANGUES_COMPRISES: Readonly<Record<string, 'fr' | 'en'>> = {
  fr: 'fr', fra: 'fr', french: 'fr', francais: 'fr', 'français': 'fr',
  en: 'en', eng: 'en', english: 'en', anglais: 'en',
};
/** Ce que Whisper écrit sur du silence ou du bruit : des sous-titres appris. */
const PHRASES_DU_SILENCE: readonly RegExp[] = [
  /sous-titr/i, /amara\.org/i, /merci d['’]avoir regard/i, /abonnez-vous/i, /thank you for watching/i, /subtitles? by/i, /transcribed by/i,
];

export type MotifDuVocalPasCompris = 'langue' | 'vide' | 'bruit' | 'illisible' | 'trop-lourd' | 'moteur';

/** Ce que la réception écrit sur le message (`messages_wa.data.transcription`). */
export type TranscriptionDuVocal = {
  compris: boolean;
  /** Le texte, vide quand le vocal n'est pas compris : rien de faux à lire. */
  texte: string;
  /** « fr » ou « en » quand il est compris ; sinon la langue que le moteur a cru entendre. */
  langue?: string;
  motif?: MotifDuVocalPasCompris;
  moteur: string;
  le: string;
};

/** Un vocal que la Maison n'a pas compris, et pourquoi. */
export const vocalPasCompris = (motif: MotifDuVocalPasCompris, le: string, langue?: string): TranscriptionDuVocal => ({
  compris: false, texte: '', motif, moteur: MOTEUR_DU_VOCAL, le, ...(langue ? { langue } : {}),
});

/** Le nom que le moteur reçoit : il juge le format à l'extension. Un vocal
    WhatsApp est de l'ogg (opus), parfois sans extension dans son nom. */
export function nomPourLeMoteur(nom: string, type: string): string {
  const n = String(nom ?? '').trim();
  if (/\.(ogg|oga|mp3|m4a|mp4|mpeg|mpga|wav|webm|flac)$/i.test(n)) return n;
  const t = String(type ?? '').toLowerCase().split(';')[0].trim();
  const ext = t === 'audio/mpeg' ? 'mp3' : t === 'audio/mp4' || t === 'audio/aac' ? 'm4a' : t === 'audio/wav' || t === 'audio/x-wav' ? 'wav' : t === 'audio/webm' ? 'webm' : 'ogg';
  return `${n || 'vocal'}.${ext}`;
}

/** LA RÉPONSE DU MOTEUR, JUGÉE (`response_format: verbose_json`) : sa
    langue, son texte, ses segments. Compris seulement en français ou en
    anglais, avec des mots, et pas sur du silence. */
export function lisLaTranscription(reponse: unknown, le: string): TranscriptionDuVocal {
  if (!reponse || typeof reponse !== 'object') return vocalPasCompris('illisible', le);
  const r = reponse as { text?: unknown; language?: unknown; segments?: unknown };
  const texte = String(r.text ?? '').replace(/\s+/g, ' ').trim();
  const langueBrute = String(r.language ?? '').toLowerCase().trim();
  const langue = LANGUES_COMPRISES[langueBrute];
  if (texte.replace(/[\s.,;:!?'’"«»…-]+/g, '').length < 2) return vocalPasCompris('vide', le, langue ?? (langueBrute || undefined));
  if (!langue) return vocalPasCompris('langue', le, langueBrute || undefined);
  const segments = Array.isArray(r.segments) ? r.segments as { no_speech_prob?: unknown }[] : [];
  const sansParole = segments.map((s) => Number(s?.no_speech_prob)).filter((x) => Number.isFinite(x));
  if (sansParole.length > 0 && sansParole.reduce((a, b) => a + b, 0) / sansParole.length > SANS_PAROLE_AU_PLUS) return vocalPasCompris('bruit', le, langue);
  if (texte.length <= 160 && PHRASES_DU_SILENCE.some((p) => p.test(texte))) return vocalPasCompris('bruit', le, langue);
  return { compris: true, texte: texte.slice(0, SIGNES_D_UNE_TRANSCRIPTION_AU_PLUS), langue, moteur: MOTEUR_DU_VOCAL, le };
}

/** Ce qu'un message porte de sa transcription, lu d'une ligne de la base :
    le texte compris, ou rien (pas de transcription, ou pas compris). */
export function texteDuVocal(transcription: unknown): string {
  if (!transcription || typeof transcription !== 'object') return '';
  const t = transcription as { compris?: unknown; texte?: unknown };
  return t.compris === true && typeof t.texte === 'string' ? t.texte.trim().slice(0, SIGNES_D_UNE_TRANSCRIPTION_AU_PLUS) : '';
}
/* ⟨/ecoute-du-vocal⟩ */

/* ══ UN RENDEZ-VOUS PRIS OU UNE SÉANCE FAITE · 17 novembre 2026 ═══════
   « Il ne faut pas permettre d'avoir des bilans sans prendre de RDV »
   (Yéman). La règle des autres portes, recopiée telle quelle de
   src/shared/rendez-vous-pris-pur.ts, entre ses repères (les douze lunes
   gardent la copie identique) : Opale ne passe la main pour une photo qu'à
   une cliente que la Maison reçoit. */
/* ⟨rendez-vous-pris⟩ */
/** Ce que la règle lit d'un rendez-vous : son statut, son jour, les deux
    marques d'une suggestion (la pose par la Maison, son oui), et celles d'une
    place née en attente d'une porte en ligne (l'échéance, l'acompte). */
export type RendezVousLu = {
  status?: unknown; date?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown;
  attenduJusquAu?: unknown; depositXof?: unknown; depositConfirmed?: unknown;
};
const marqueDuRendezVous = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;
const jourDuRendezVous = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');

/** UNE SÉANCE FAITE : honorée, aujourd'hui ou avant (`aujourdhui` : AAAA-MM-JJ à Cotonou). */
export function estUneSeanceFaite(a: RendezVousLu | null | undefined, aujourdhui: string): boolean {
  const jour = jourDuRendezVous(a?.date);
  return !!a && a.status === 'honoré' && jour !== '' && jour <= aujourdhui;
}

/** UN RENDEZ-VOUS PRIS : confirmé, aujourd'hui ou plus tard, et pas une
    suggestion de la Maison restée sans son oui. « En attente » ne compte pas :
    ni le statut, ni une place prise en ligne qui attend encore son oui ou son
    acompte (`attenduJusquAu`, rendez-vous-en-attente-pur : FERME, c'est son
    oui et l'acompte reçu quand il y en a un ; 18 novembre 2026). */
export function estUnRendezVousPris(a: RendezVousLu | null | undefined, aujourdhui: string): boolean {
  const jour = jourDuRendezVous(a?.date);
  if (!a || a.status !== 'confirmé' || jour === '' || jour < aujourdhui) return false;
  if (marqueDuRendezVous(a.suggereLe) && !marqueDuRendezVous(a.confirmeeParLaClienteLe)) return false;
  const acompte = Math.round(Number(a.depositXof));
  return !(marqueDuRendezVous(a.attenduJusquAu) && Number.isFinite(acompte) && acompte > 0 && a.depositConfirmed !== true);
}

/** Elle a déjà eu une séance à la Maison. */
export const aEuUneSeance = (rdvs: readonly (RendezVousLu | null | undefined)[], aujourdhui: string): boolean =>
  rdvs.some((a) => estUneSeanceFaite(a, aujourdhui));

/** Elle a un rendez-vous pris. */
export const aUnRendezVousPris = (rdvs: readonly (RendezVousLu | null | undefined)[], aujourdhui: string): boolean =>
  rdvs.some((a) => estUnRendezVousPris(a, aujourdhui));

/** LA RÈGLE : un rendez-vous pris, ou une séance faite. */
export const aUnRendezVousPrisOuUneSeanceFaite = (rdvs: readonly (RendezVousLu | null | undefined)[], aujourdhui: string): boolean =>
  rdvs.some((a) => estUneSeanceFaite(a, aujourdhui) || estUnRendezVousPris(a, aujourdhui));
/* ⟨/rendez-vous-pris⟩ */

/* ══ LA VOIX DU NUMÉRO, JAMAIS UNE FICHE D'ENFANT · 4 novembre 2026 ═══
   « Une fiche d'enfant ne doit jamais être la voix d'un numéro WhatsApp »
   (Yéman). Recopiés tels quels, dans cet ordre : l'âge (clients-pur), le
   prénom (foyer-pur), la règle du Trône (voix-du-numero-pur), puis ce que
   le serveur en fait pour un fil (voix-du-fil-pur). Opale parle au parent ;
   la trace porte l'adulte, le payeur, ou personne. */
/* ⟨age-de⟩ */
/** L'âge en années révolues, ou `undefined` si la date de naissance manque. */
export function ageDe(birthday: string | undefined, aujourdhui: string): number | undefined {
  if (!birthday) return undefined;
  const n = new Date(`${birthday}T00:00:00`);
  const j = new Date(`${aujourdhui}T00:00:00`);
  if (Number.isNaN(n.getTime()) || Number.isNaN(j.getTime())) return undefined;
  let a = j.getFullYear() - n.getFullYear();
  const m = j.getMonth() - n.getMonth();
  if (m < 0 || (m === 0 && j.getDate() < n.getDate())) a -= 1;
  return a;
}

/** Est-elle mineure ? SANS DATE DE NAISSANCE, LA RÉPONSE EST NON — et c'est
    voulu : la minorité ouvre l'accès du parent à ses données, elle ne se
    présume pas. La règle échoue fermée, ce qui oblige à renseigner la date. */
export const estMineur = (client: { birthday?: string }, aujourdhui: string): boolean => {
  const a = ageDe(client.birthday, aujourdhui);
  return a !== undefined && a < 18;
};
/* ⟨/age-de⟩ */

/* ⟨prenom-de⟩ */
const CIVILITES = /^(m\.?|mr\.?|mme\.?|mlle\.?|madame|mademoiselle|monsieur|dr\.?)$/i;

/** LE PRÉNOM SEUL : jamais le nom de famille, et jamais une civilité (la
    Maison ne la suppose pas ; une civilité écrite en tête du nom se saute).
    Sans nom : une chaîne vide. TOUT LE PRÉNOM COMPOSÉ (7 novembre 2026) :
    le prénom d'usage noté sur la fiche (`usage`), sinon celui que le Trône
    devine (« Anne Marie GAYE » donne « Anne Marie »), plus le premier mot. */
export const prenomDe = (nom?: string | null, usage?: string | null): string => {
  const mots = String(nom ?? '').trim().split(/\s+/).filter(Boolean);
  while (mots.length > 1 && CIVILITES.test(mots[0])) mots.shift();
  return prenomDUsage({ name: mots.join(' '), prenomUsage: usage });
};

/** « A. et B. », « A., B. et C. » : les prénoms du foyer, dits ensemble. */
export const prenomsDits = (prenoms: readonly string[]): string => {
  const p = prenoms.filter(Boolean);
  return p.length > 1 ? `${p.slice(0, -1).join(', ')} et ${p[p.length - 1]}` : (p[0] ?? '');
};
/* ⟨/prenom-de⟩ */

/* ⟨voix-du-numero⟩ */
/** La clé de comparaison d'un numéro (229 01 97… et 229 97… sont le même). */
const cleDuNumero = (brut: string | undefined): string => {
  const d = numeroWa(brut);
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
};

/** Le nom qu'une fiche donne à l'un de ses numéros, quand c'est celui d'un parent. */
export const LIBELLE_PARENTAL = /^\s*(maman|papa|m[èe]re|p[èe]re|parents?|tuteur|tutrice)\b/i;

export type FicheParlante = {
  id: string;
  name: string;
  branchId: string;
  phone?: string;
  phone2?: string;
  phoneNom?: string;
  phone2Nom?: string;
  birthday?: string;
  familyId?: string;
  archived?: boolean;
};
export type FamillePayeuse = { id: string; payerClientId?: string };

/** LA FICHE PARLE-T-ELLE SUR CE NUMÉRO ? Non si elle est mineure, ou si elle
    nomme ce numéro comme celui d'un parent. */
export function parleSurCeNumero(f: FicheParlante, champ: 'phone' | 'phone2', aujourdhui: string): boolean {
  if (estMineur(f, aujourdhui)) return false;
  const nom = champ === 'phone' ? f.phoneNom : f.phone2Nom;
  return !LIBELLE_PARENTAL.test(nom ?? '');
}

/** SANS DATE DE NAISSANCE, SOUS UN PAYEUR : la fiche ne parle pas sur le
    numéro du parent qui règle son compte famille, ni sur aucun numéro quand
    ce parent n'en a pas. `fiches` : celles qu'on connaît (le payeur parmi
    elles, sinon on ne juge pas). */
export function muetteSousSonPayeur(
  f: FicheParlante, champ: 'phone' | 'phone2', fiches: readonly FicheParlante[],
  familles: readonly FamillePayeuse[] | undefined, aujourdhui: string,
): boolean {
  if (ageDe(f.birthday, aujourdhui) !== undefined || !f.familyId) return false;
  const payeurId = (familles ?? []).find((fa) => fa.id === f.familyId)?.payerClientId;
  if (!payeurId || payeurId === f.id) return false;
  const payeur = fiches.find((x) => x.id === payeurId && !x.archived);
  if (!payeur) return false;
  const k = cleDuNumero(f[champ]);
  const p1 = cleDuNumero(payeur.phone);
  const p2 = cleDuNumero(payeur.phone2);
  return (!p1 && !p2) || (!!k && (p1 === k || p2 === k));
}

export type VoixDuNumero =
  /** Une fiche adulte parle sur ce numéro (elle le porte, ou elle règle le compte des enfants qui le portent). */
  | { genre: 'fiche'; numero: string; fiche: FicheParlante; enfants: string[] }
  /** Personne n'a de fiche pour ce numéro : la voix porte le nom que les enfants lui donnent. */
  | { genre: 'sans-fiche'; numero: string; nom: string; branchId: string; enfants: string[] };

/** LES VOIX DES NUMÉROS QUE SEULS DES ENFANTS PORTENT (clé du numéro → voix),
    et, pour chaque fiche, les numéros sur lesquels elle parle. Un numéro porté
    par un adulte n'a pas d'entrée ici : il parle déjà par sa fiche. */
export function voixDesNumeros(o: {
  fiches: readonly FicheParlante[];
  familles?: readonly FamillePayeuse[];
  aujourdhui: string;
}): { voix: Map<string, VoixDuNumero>; parle: (f: FicheParlante, champ: 'phone' | 'phone2') => boolean } {
  const vivantes = o.fiches.filter((f) => !f.archived);
  const parle = (f: FicheParlante, champ: 'phone' | 'phone2') =>
    parleSurCeNumero(f, champ, o.aujourdhui) && !muetteSousSonPayeur(f, champ, vivantes, o.familles, o.aujourdhui);
  const adultes = new Set<string>();
  const enfants = new Map<string, { brut: string; fiche: FicheParlante; libelle?: string }[]>();
  for (const f of vivantes) {
    for (const champ of ['phone', 'phone2'] as const) {
      const brut = f[champ];
      const k = cleDuNumero(brut);
      if (!k || !brut) continue;
      if (parle(f, champ)) { adultes.add(k); continue; }
      const liste = enfants.get(k) ?? [];
      if (!liste.some((x) => x.fiche.id === f.id)) liste.push({ brut, fiche: f, libelle: champ === 'phone' ? f.phoneNom : f.phone2Nom });
      enfants.set(k, liste);
    }
  }
  const voix = new Map<string, VoixDuNumero>();
  for (const [k, liste] of enfants) {
    if (adultes.has(k)) continue;
    const ids = liste.map((x) => x.fiche.id);
    const famille = (o.familles ?? []).find((fa) => liste.some((x) => x.fiche.familyId && x.fiche.familyId === fa.id));
    const payeur = famille?.payerClientId ? vivantes.find((f) => f.id === famille.payerClientId) : undefined;
    /* Le payeur parle sur ce numéro s'il n'en a pas à lui : la mère qui règle
       le compte de ses filles écrit du téléphone que portent les filles. */
    const payeurSansNumero = !!payeur && !cleDuNumero(payeur.phone) && !cleDuNumero(payeur.phone2);
    if (payeur && payeurSansNumero && !ids.includes(payeur.id)) {
      voix.set(k, { genre: 'fiche', numero: liste[0].brut, fiche: payeur, enfants: ids });
      continue;
    }
    const libelle = (liste.find((x) => LIBELLE_PARENTAL.test(x.libelle ?? ''))?.libelle ?? '').trim();
    const qui = libelle ? `${libelle[0].toUpperCase()}${libelle.slice(1).toLowerCase()}` : 'Parent';
    const prenoms = prenomsDits([...new Set(liste.map((x) => prenomDe(x.fiche.name)).filter(Boolean))]);
    /* « Maman d'A. », « Parent de J. » : l'élision devant une voyelle. */
    const de = /^[aeiouyàâäéèêëîïôöûüh]/i.test(prenoms) ? 'd’' : 'de ';
    voix.set(k, { genre: 'sans-fiche', numero: liste[0].brut, nom: `${qui} ${de}${prenoms}`, branchId: liste[0].fiche.branchId, enfants: ids });
  }
  return { voix, parle };
}
/* ⟨/voix-du-numero⟩ */

/* ⟨voix-du-fil⟩ */
/** Une ligne de la base telle qu'on la lit : `clients` ou `families`. */
export type LigneDeLaVoix = { id: string; data?: Record<string, unknown> | null };
/** Lit des lignes par leurs identifiants ; `null` : la base ne répond pas. */
export type LecteurDeLaVoix = (table: 'clients' | 'families', ids: readonly string[]) => Promise<readonly LigneDeLaVoix[] | null>;
/** La fiche qui parle, telle qu'un message la porte et qu'on l'appelle. */
export type FicheDeLaVoix = { id: string; name: string; branchId: string; civilite?: 'madame' | 'mademoiselle' | 'monsieur'; auMasculin?: boolean };
export type VoixDuFil = {
  /** L'adulte qui porte ce numéro, sinon le parent qui règle le compte des enfants. */
  fiche?: FicheDeLaVoix;
  /** La fiche qui parle est celle du parent payeur : elle ne porte pas ce numéro. */
  payeur?: boolean;
  /** Personne n'a de fiche : le nom que la fiche des enfants lui donne (« Maman d'A. »). */
  nom?: string;
  /** Les fiches qui portent ce numéro sans y parler : les enfants. */
  muettes: string[];
};

const texteDeLaVoix = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);
const ficheParlanteDe = (l: LigneDeLaVoix): FicheParlante => ({
  id: String(l.id),
  name: texteDeLaVoix(l.data?.name) ?? '',
  branchId: texteDeLaVoix(l.data?.branchId) ?? '',
  phone: texteDeLaVoix(l.data?.phone),
  phone2: texteDeLaVoix(l.data?.phone2),
  phoneNom: texteDeLaVoix(l.data?.phoneNom),
  phone2Nom: texteDeLaVoix(l.data?.phone2Nom),
  birthday: texteDeLaVoix(l.data?.birthday),
  familyId: texteDeLaVoix(l.data?.familyId),
  archived: l.data?.archived === true,
});
const ficheDeLaVoix = (f: FicheParlante, l: LigneDeLaVoix | undefined): FicheDeLaVoix => {
  const c = l?.data?.civilite;
  return {
    id: f.id, name: f.name, branchId: f.branchId,
    ...(c === 'madame' || c === 'mademoiselle' || c === 'monsieur' ? { civilite: c } : {}),
    ...(l?.data?.auMasculin === true ? { auMasculin: true } : {}),
  };
};

/** QUI PARLE SUR CE NUMÉRO, pour un fil du serveur. `ids` : les fiches que la
    base rattache au numéro (celles qui le portent, et leur famille). `null` :
    la base ne répond pas, et le fil n'est rattaché à personne. */
export async function laVoixDuFil(numero: string, ids: readonly string[], lis: LecteurDeLaVoix, aujourdhui: string): Promise<VoixDuFil | null> {
  const cle = (brut: string | undefined): string => {
    const d = numeroWa(brut);
    return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
  };
  const k = cle(numero);
  const uniques = [...new Set(ids.filter(Boolean))];
  if (!k || uniques.length === 0) return { muettes: [] };
  const lues = await lis('clients', uniques);
  if (!lues) return null;
  const lignes = new Map(lues.map((l) => [String(l.id), l]));
  const fiches = lues.map(ficheParlanteDe).filter((f) => !f.archived);
  const porte = (f: FicheParlante, champ: 'phone' | 'phone2'): boolean => cle(f[champ]) === k;
  const portent = fiches.filter((f) => porte(f, 'phone') || porte(f, 'phone2'));
  if (portent.length === 0) return { muettes: [] };
  /* Les comptes famille de celles qui le portent, et leurs payeurs : un
     enfant SANS DATE DE NAISSANCE se juge par eux (`muetteSousSonPayeur`). */
  const foyers = [...new Set(portent.map((f) => f.familyId).filter((x): x is string => !!x))];
  const familles: FamillePayeuse[] = foyers.length === 0 ? [] : ((await lis('families', foyers)) ?? [])
    .map((l) => ({ id: String(l.id), payerClientId: texteDeLaVoix(l.data?.payerClientId) }));
  const absents = [...new Set(familles.map((f) => f.payerClientId).filter((x): x is string => !!x && !lignes.has(x)))];
  const payeurs = absents.length === 0 ? [] : ((await lis('clients', absents)) ?? []);
  for (const l of payeurs) lignes.set(String(l.id), l);
  const connues = [...fiches, ...payeurs.map(ficheParlanteDe).filter((f) => !f.archived)];
  const parleIci = (f: FicheParlante): boolean => (['phone', 'phone2'] as const)
    .some((c) => porte(f, c) && parleSurCeNumero(f, c, aujourdhui) && !muetteSousSonPayeur(f, c, connues, familles, aujourdhui));
  const muettes = portent.filter((f) => !parleIci(f)).map((f) => f.id);
  const adulte = portent.find(parleIci);
  if (adulte) return { fiche: ficheDeLaVoix(adulte, lignes.get(adulte.id)), muettes };
  /* Seuls des enfants le portent : le parent qui règle leur compte famille. */
  const { voix } = voixDesNumeros({ fiches: connues, familles, aujourdhui });
  const v = voix.get(k);
  if (v?.genre === 'fiche') return { fiche: ficheDeLaVoix(v.fiche, lignes.get(v.fiche.id)), payeur: true, muettes };
  if (v?.genre === 'sans-fiche') return { nom: v.nom, muettes };
  return { muettes };
}
/* ⟨/voix-du-fil⟩ */

/** LE LECTEUR DE LA VOIX : les lignes entières, par leurs identifiants ;
    `null` si la base ne répond pas (le fil n'est alors rattaché à personne). */
function lecteurDeLaVoix(sb: SupabaseClient): LecteurDeLaVoix {
  return async (t, ids) => {
    try {
      const { data, error } = await sb.from(t).select('id, data').in('id', [...ids]);
      if (error) { dis('voix · lecture impossible', { table: t, motif: error.message.slice(0, 120) }); return null; }
      return (data ?? []) as LigneDeLaVoix[];
    } catch (e) {
      dis('voix · lecture impossible', { table: t, motif: String(e).slice(0, 120) });
      return null;
    }
  };
}

/** QUI SIGNE LA TRACE D'UN MESSAGE DE L'AUTOMATE (4 novembre 2026) : celle
    qu'elle a dit être (« Pour moi »), si elle parle sur ce numéro ; sinon
    la voix du numéro ; jamais une fiche d'enfant. */
async function ficheDeLaTrace(sb: SupabaseClient, numero: string, fiches: readonly FicheDuNumero[], choisieId: string | undefined, ms: number): Promise<string | undefined> {
  const iso = instantACotonou(ms).iso;
  const voix = await laVoixDuFil(numero, fiches.map((f) => f.id), lecteurDeLaVoix(sb), iso);
  const choisie = fiches.find((f) => f.id === choisieId);
  if (choisie && !choisie.parFamille && !mineureWa(choisie.naissance, iso) && !(voix?.muettes ?? []).includes(choisie.id)) return choisie.id;
  return voix ? voix.fiche?.id : titulaireDuNumero(fiches, iso)?.id;
}

/* ══ CE QUE LE DIALOGUE VOIT DE L'AGENDA ═══════════════════════════════
   Ni l'écran ni la cliente ne calculent une place : ce serveur la calcule
   sur l'instantané qu'il vient de lire, par le juge recopié ci-dessus
   (⟨place-du-serveur⟩, le même que demande-submit) : `placesLibres` pour la
   liste, `laPlaceTient` au « Je confirme », `reservableSurLeSite` pour dire
   au dialogue ce qui se réserve en ligne, `CONSULTATION_PAR_PARCOURS` pour
   la consultation de chaque parcours. Les places se calculent à la demande
   et se gardent le temps du tour ; `oublie` les efface quand un instantané
   plus frais des créneaux pris est arrivé. */
type AgendaLu = { lignes: LignesDeLAgenda; agenda: AgendaDuServeur; tarif?: TarifDuTour };

/* ══ LE PRIX DU CATALOGUE POUR UNE TÊTE · 30 octobre 2026 ═════════════
   « Rajoute le prix une fois le client sélectionné » (Yéman). Le barème de
   la réservation du site (⟨prix-calibre⟩, recopié plus bas, celui que
   `verifie-prix` confronte au Trône) : le calibre de la tête, marge
   comprise si la Maison l'a accordée ; la longueur passe avant tout, comme
   `prixDeBase` ; puis son Juste Prix sur les seuls gestes de l'Atelier,
   arrondi au 500 F, comme `personalPriceXof`. Ses prix fermes passent
   avant, dans le dialogue. Sans barème lu : aucun prix, jamais un faux. */
type TarifDuTour = { bandes: Bande[]; sets: Record<string, Bande[]>; baremeSuspendu: boolean };

// deno-lint-ignore no-explicit-any
function tarifDesDocuments(docs: Map<string, any>): TarifDuTour {
  const bande = (b: unknown): b is Bande => !!b && typeof b === 'object' && typeof (b as Bande).id === 'string';
  const bandes = Array.isArray(docs.get('mnd_model_bands')) ? (docs.get('mnd_model_bands') as unknown[]).filter(bande) : [];
  const brut = docs.get('mnd_model_band_sets');
  const sets: Record<string, Bande[]> = {};
  if (brut && typeof brut === 'object' && !Array.isArray(brut)) {
    for (const [k, v] of Object.entries(brut as Record<string, unknown>)) if (Array.isArray(v)) sets[k] = v.filter(bande);
  }
  return { bandes, sets, baremeSuspendu: docs.get('mnd_settings')?.baremeSuspendu === true };
}

/** La marge de calibre (`MARGE_CALIBRE_LOCKS`, shared/pricing) : quinze locks. */
const MARGE_CALIBRE_WA = 15;

/** Le calibre de la tête, marge comprise (`calibreDeLaTete`) : un cran au plus. */
function calibreDeLaTeteWa(locks: number | undefined, bandes: readonly Bande[], marge: boolean | undefined): Bande | undefined {
  if (!locks || locks <= 0 || bandes.length === 0) return undefined;
  const tri = bandesTriees(bandes);
  const k = tri.findIndex((b) => locks <= (b.maxLocks ?? Infinity));
  const brut = k < 0 ? tri.length - 1 : k;
  if (!marge || brut <= 0) return tri[brut];
  const dessous = tri[brut - 1];
  if (dessous.maxLocks == null) return tri[brut];
  return locks - dessous.maxLocks <= MARGE_CALIBRE_WA ? dessous : tri[brut];
}

/** L'Atelier, par la maison de la racine (`mondeDeCat`). */
function deLAtelierWa(categoryId: string, cats: readonly { id: string; data?: Record<string, unknown> | null }[]): boolean {
  let cur = cats.find((c) => c.id === categoryId);
  for (let i = 0; cur && typeof cur.data?.parentId === 'string' && cur.data.parentId && i < 8; i += 1) {
    const p = cats.find((c) => c.id === cur!.data!.parentId);
    if (!p) break;
    cur = p;
  }
  return cur?.data?.maison === 'atelier';
}

function prixPourLaTeteWa(
  ligne: { id: string; data?: Record<string, unknown> | null }, tete: TeteDuPrix, tarif: TarifDuTour,
  cats: { id: string; parentId?: string }[], catsBrutes: readonly { id: string; data?: Record<string, unknown> | null }[],
): number | undefined {
  const d = (ligne.data ?? {}) as Record<string, unknown>;
  if (d.hidePrice || d.priceMode === 'devis') return undefined;
  /* Une grille par longueur sans la sienne : pas de prix, plutôt qu'un prix
     d'une autre longueur (31 octobre 2026). */
  const grille = d.prixParLongueur as Record<string, unknown> | undefined;
  if (tete.longueur && grille && Object.keys(grille).length > 0 && !(Number(grille[tete.longueur]) > 0)) return undefined;
  const s = { ...d, id: ligne.id } as unknown as PrestationTarifee;
  const parLongueur = tete.longueur ? Number((d.prixParLongueur as Record<string, unknown> | undefined)?.[tete.longueur]) : Number.NaN;
  const bande = calibreDeLaTeteWa(tete.locks, tarif.bandes, tete.marge);
  const prix = prixSelonLeCalibre(Number.isFinite(parLongueur) && parLongueur > 0 ? { ...s, priceXof: parLongueur } : s,
    { bande, lockCount: tete.locks, sets: tarif.sets, cats, baremeSuspendu: tarif.baremeSuspendu });
  if (!prix || prix <= 0) return undefined;
  const coef = tete.coef && tete.coef > 0 && tete.coef !== 1 && !PRIX_FIXES.has(ligne.id) && deLAtelierWa(String(d.categoryId ?? ''), catsBrutes) ? tete.coef : 1;
  return coef === 1 ? prix : arrondi(prix * coef);
}

function agendaDuTourWa(lu: AgendaLu, ms: number, horizon: number): { agenda: AgendaDuTour; oublie: () => void } {
  const gardees = new Map<string, PlaceLibre[]>();
  const a = lu.agenda;
  const tarif = lu.tarif;
  const brutes = new Map((lu.lignes.services ?? []).map((l) => [String(l.id), l as { id: string; data?: Record<string, unknown> | null }]));
  const catsBrutes = (lu.lignes.categories ?? []) as { id: string; data?: Record<string, unknown> | null }[];
  const paliers = tarif ? bandesTriees(tarif.bandes).map((b) => ({ palier: etendueDeLaBande(b, tarif.bandes), nom: String(b.name ?? ''), locks: representantDeLaBande(b, tarif.bandes) })) : [];
  const prixDe = tarif && paliers.length > 0
    ? (id: string, tete: TeteDuPrix): number | undefined => {
      const l = brutes.get(id);
      return l ? prixPourLaTeteWa(l, tete, tarif, a.categories, catsBrutes) : undefined;
    }
    : undefined;
  /* Ce dont son prix dépend : il change d'un bout à l'autre des paliers, ou
     d'une longueur à l'autre. Les trois longueurs, pas seulement le court et
     le long (31 octobre 2026, essai réel : la Révélation Végétale n'a de prix
     qu'en court et mi-long, le long retombait sur le prix du court, et la
     longueur n'était jamais demandée, ni le prix dit). */
  const depend = (id: string): { prixALaLongueur?: boolean; prixAuxLocks?: boolean } => {
    if (!prixDe) return {};
    const premier = paliers[0].locks;
    const dernier = paliers[paliers.length - 1].locks;
    const aux = prixDe(id, { locks: premier, longueur: 'mi-long' }) !== prixDe(id, { locks: dernier, longueur: 'mi-long' });
    const lon = new Set((['court', 'mi-long', 'long'] as const).map((longueur) => prixDe(id, { locks: premier, longueur }))).size > 1;
    return { ...(aux ? { prixAuxLocks: true } : {}), ...(lon ? { prixALaLongueur: true } : {}) };
  };
  const agenda: AgendaDuTour = {
    branchId: a.branchId,
    prestations: a.services.map((s): PrestationDuTour => ({
      id: s.id,
      name: s.name ?? '',
      categoryId: s.categoryId,
      ...(s.priceMode ? { priceMode: s.priceMode } : {}),
      ...(s.hidePrice ? { hidePrice: true } : {}),
      ...(s.consultationAvant ? { consultationAvant: true } : {}),
      ...(s.durationMin !== undefined ? { durationMin: s.durationMin } : {}),
      /* LA FENÊTRE APRÈS LA DERNIÈRE VENUE (7 novembre 2026) : un pack à
         fenêtre (GBÈJÍ™ Fidélité) n'est pas proposé dans le dialogue, qui ne
         sait pas dire sa fenêtre ; le serveur le refuse de toute façon
         (`poseSousVerrou`). */
      reservable: reservableSurLeSite(s, a.categories, a.masques) && !s.fenetreApresVenue,
      ...depend(s.id),
    })),
    categories: a.categories,
    formules: a.formules,
    consultationParParcours: CONSULTATION_PAR_PARCOURS,
    semaine: a.semaine,
    exceptions: a.exceptions,
    ...(prixDe ? { prixDe, paliers } : {}),
    /* `lu.agenda` se lit à chaque appel : après un instantané frais, les
       places le savent. */
    places: (ids) => {
      const cle = ids.join('|');
      const deja = gardees.get(cle);
      if (deja) return deja;
      const p = placesLibres(lu.agenda, ids, ms, horizon);
      gardees.set(cle, p);
      return p;
    },
    /* LE DÉPLACEMENT (2 novembre 2026) : les places de SON maître, pour la
       durée du rendez-vous, sa propre place rendue libre. */
    placesDuMaitre: (_ids, maitre, sauf) => placesDuMaitreWa(lu.agenda, maitre, sauf, ms, horizon),
  };
  return { agenda, oublie: () => gardees.clear() };
}

/* ══ LA BASE ═══════════════════════════════════════════════════════════ */
type Sb = SupabaseClient;
// deno-lint-ignore no-explicit-any
type Ligne = { id: string; data?: Record<string, any> | null };

/** Les réglages du tour, en une lecture. `null` : la base ne répond pas. */
// deno-lint-ignore no-explicit-any
async function litLesDocuments(sb: Sb): Promise<Map<string, any> | null> {
  const { data, error } = await sb.from('documents').select('key, data').in('key', DOCUMENTS_DU_TOUR);
  if (error) { dis('documents illisibles', { motif: error.message.slice(0, 120) }); return null; }
  // deno-lint-ignore no-explicit-any
  return new Map(((data ?? []) as { key: string; data: any }[]).map((d) => [d.key, d.data]));
}

/** UNE TABLE, PAGE PAR PAGE, à la suite du dernier id lu (le plafond de
    mille lignes de Supabase ne coupe rien en silence). `null` : une page a
    manqué, et une table à moitié lue ne passe pas pour entière. */
// deno-lint-ignore no-explicit-any
async function litParPages(sb: Sb, table: string, filtre: (q: any) => any = (q) => q): Promise<Ligne[] | null> {
  const { data, error } = await litToutesLesPages<Ligne>((apres, taille) => {
    let page = filtre(sb.from(table).select('id, data'));
    if (apres !== null) page = page.gt('id', apres);
    return page.order('id', { ascending: true }).limit(taille) as unknown as PromiseLike<ReponseDePage<Ligne>>;
  });
  if (error) { dis('lecture par pages refusee', { table, motif: error.message.slice(0, 120) }); return null; }
  return data ?? [];
}

/** LES CRÉNEAUX PRIS (`creneaux_occupes`, 0079 redéfinie en 0125 : la durée
    figée à la pose d'abord), par tranches de sept jours, tels que la base
    les rend (le juge les met en forme). Une tranche de mille lignes pile
    est une erreur : elle est peut-être coupée. */
async function litLesCreneaux(sb: Sb, branchId: string, du: string, au: string): Promise<Record<string, unknown>[] | null> {
  /* LES TRANCHES ENSEMBLE (18 novembre 2026) : Opale lit désormais toute la
     fenêtre du site (trois mois et plus), une quinzaine de tranches ; lues
     l'une après l'autre, elles mangeaient le temps du tour. */
  const tranches: [string, string][] = [];
  for (let debut = du; debut <= au; debut = isoPlusJoursWa(debut, TRANCHE_JOURS)) {
    const finDeTranche = isoPlusJoursWa(debut, TRANCHE_JOURS - 1);
    tranches.push([debut, finDeTranche < au ? finDeTranche : au]);
  }
  const lues = await Promise.all(tranches.map(([debut, fin]) => sb.rpc('creneaux_occupes', { p_branch: branchId, p_du: debut, p_au: fin })));
  const out: Record<string, unknown>[] = [];
  for (const { data, error } of lues) {
    if (error) { dis('creneaux illisibles', { motif: error.message.slice(0, 120) }); return null; }
    const lignes = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
    if (lignes.length >= PLAFOND_DE_LIGNES) { dis('creneaux · tranche de mille lignes pile, on ne s y fie pas'); return null; }
    out.push(...lignes);
  }
  return out;
}

/** LA JOURNÉE RELUE, FRAÎCHE (18 novembre 2026). Le 18 novembre, Opale dit
    « le samedi 28 novembre à 9 h est libre », la cliente répond « Oui, je
    vous confirme », et vingt secondes plus tard : « la place vient d'être
    prise ». Personne ne l'avait prise : Opale ne lisait l'agenda que sur
    sept jours (`horizonJours`), le 28 était au dixième, sa journée paraissait
    vide ; la confirmation, elle, relit la journée (`poseSousVerrou`). Chaque
    proposition relit donc sa journée comme la confirmation la relira : les
    deux juges voient la même chose. `false` : la base ne répond pas. */
async function rafraichisLeJour(sb: Sb, lu: AgendaLu, date: string, oublie: () => void): Promise<boolean> {
  const frais = await litLesCreneaux(sb, lu.agenda.branchId, date, date);
  if (!frais) return false;
  const autresJours = (lu.lignes.occupes ?? []).filter((c) => String((c as { jour?: unknown } | null)?.jour ?? '') !== date);
  const lignes: LignesDeLAgenda = { ...lu.lignes, occupes: [...autresJours, ...frais] };
  const neuf = agendaDepuisLesLignes(lignes);
  if (!neuf) return false;
  lu.lignes = lignes;
  lu.agenda = neuf;
  oublie();
  return true;
}

const texteOu = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);

/** L'AGENDA DU TOUR : la branche (celle de la fiche, sinon la vedette
    active, sinon la première), le catalogue et ses familles (par pages),
    les murs et les créneaux pris de J+1 à l'horizon, et les réglages déjà
    lus ; mis en forme par le juge (`agendaDepuisLesLignes`). Les lignes se
    gardent : au « Je confirme », celles du jour se relisent fraîches. `null`
    si une seule lecture manque : sans agenda sûr, aucune place. */
// deno-lint-ignore no-explicit-any
async function litLAgenda(sb: Sb, docs: Map<string, any>, voulue: string | undefined, aujourdhui: string, horizon: number): Promise<AgendaLu | null> {
  /* AUJOURD'HUI COMPRIS (18 novembre 2026) : Opale propose le jour même ; ses
     places se comptent sur les rendez-vous et les murs du jour. Les listes de
     l'automate commencent toujours demain (`placesLibres`). */
  const du = aujourdhui;
  const au = isoPlusJoursWa(aujourdhui, horizon);
  const { data: lignesBranches, error: errBranches } = await sb.from('branches').select('id, data');
  if (errBranches) { dis('branches illisibles', { motif: errBranches.message.slice(0, 120) }); return null; }
  const branches = (lignesBranches ?? []) as Ligne[];
  const branche = (voulue && branches.find((b) => b.id === voulue))
    || branches.find((b) => b.data?.flagship && b.data?.status !== 'paused')
    || branches[0];
  if (!branche) { dis('aucune branche'); return null; }
  const [services, categories, blocages, occupes, places] = await Promise.all([
    litParPages(sb, 'catalog_services'),
    litParPages(sb, 'catalog_categories'),
    litParPages(sb, 'blocages', (q) => q.eq('data->>branchId', branche.id).gte('data->>date', du).lte('data->>date', au)),
    litLesCreneaux(sb, branche.id, du, au),
    /* LES PLACES DE CHAQUE JOUR (18 novembre 2026, deux têtes chez Team) :
       celles du site et du verrou (`places_en_ligne_du`, 0152/0237). Opale
       comptait une place partout ; deux têtes chez Team en demandent deux.
       Une panne garde une place : jamais promettre ce que le verrou refuse. */
    sb.rpc('places_en_ligne_du', { p_branch: branche.id, p_debut: du, p_fin: au })
      .then(({ data, error }) => {
        if (error) { dis('places du jour illisibles, une place', { motif: error.message.slice(0, 120) }); return null; }
        return Array.isArray(data) ? data as unknown[] : null;
      }, () => null),
  ]);
  if (!services || !categories || !blocages || !occupes) return null;
  const lignes: LignesDeLAgenda = {
    branche,
    reglages: docs.get('mnd_settings'),
    exceptions: docs.get('mnd_horaires_exceptions'),
    vitrine: docs.get('mnd_vitrine_config'),
    services,
    categories,
    blocages,
    occupes,
    ...(places ? { places } : {}),
  };
  const agenda = agendaDepuisLesLignes(lignes);
  if (!agenda) { dis('agenda illisible'); return null; }
  return { lignes, agenda, tarif: tarifDesDocuments(docs) };
}

/** LES MESSAGES REÇUS DE CE NUMÉRO, des 15 dernières minutes. */
async function litLesEntrants(sb: Sb, numero: string, ms: number): Promise<MessageEntrantDuTour[] | null> {
  const depuis = new Date(ms - TOUR_PERIME_MS).toISOString();
  const { data, error } = await sb.from('messages_wa').select('id, data')
    .eq('data->>numero', numero).eq('data->>sens', 'entrant').gte('data->>quand', depuis)
    .order('data->>quand', { ascending: false }).limit(40);
  if (error) { dis('messages illisibles', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as Ligne[]).map((l) => l.data ?? {}).filter((d) => d.waId && d.quand).map((d) => ({
    waId: String(d.waId),
    quand: String(d.quand),
    ...(typeof d.texte === 'string' ? { texte: d.texte } : {}),
    ...(typeof d.type === 'string' ? { type: d.type } : {}),
    sens: String(d.sens ?? 'entrant'),
    ...(typeof d.canal === 'string' ? { canal: d.canal } : {}),
    ...(d.bouton && typeof d.bouton === 'object' ? { bouton: { id: texteOu(d.bouton.id), texte: texteOu(d.bouton.texte) } } : {}),
    ...(d.formulaire ? { formulaire: d.formulaire } : {}),
    ...(d.transcription ? { transcription: d.transcription } : {}),
  }));
}

/** LE TOUR DE CE NUMÉRO, tel que cet appel le voit :
      · `traite` : ses messages sont déjà dans un tour écrit (un autre appel
        les a pris) ;
      · `pas-a-lui` : ses messages ne font pas de tour (trop vieux, déjà
        dépassés, un bouton d'un autre parcours) ;
      · `un-autre` : un message plus récent de la même rafale existe, c'est
        l'appel de celui-là qui répond ;
      · sinon, le tour : les messages neufs de la rafale, joints.
    Les ex aequo se rangent par identifiant : deux appels de la même rafale
    voient le même dernier message, et un seul répond. */
async function leTourDuNumero(
  sb: Sb, numero: string, waIds: readonly string[], fil: EtatDuFil | null, ms: number,
): Promise<TourDeLaCliente | 'traite' | 'pas-a-lui' | 'un-autre' | null> {
  const entrants = await litLesEntrants(sb, numero, ms);
  if (!entrants) return null;
  const traites = new Set(Array.isArray(fil?.traites) ? fil!.traites : []);
  if (waIds.length > 0 && waIds.every((w) => traites.has(w))) return 'traite';
  const depuisLeDernier = String(fil?.dernierEntrantQuand ?? '');
  const neufs = entrants
    .filter((m) => !!m.waId && !traites.has(m.waId) && Number.isFinite(msWa(m.quand)))
    .filter((m) => !depuisLeDernier || m.quand >= depuisLeDernier)
    .sort((a, b) => msWa(a.quand) - msWa(b.quand) || (String(a.waId) < String(b.waId) ? -1 : String(a.waId) > String(b.waId) ? 1 : 0));
  const siens = neufs.filter((m) => waIds.includes(String(m.waId)));
  if (siens.length === 0) return 'pas-a-lui';
  const ancre = Math.max(...siens.map((m) => msWa(m.quand)));
  const rafale = neufs.filter((m) => msWa(m.quand) >= ancre - RAFALE_MS);
  const tour = tourDeLaCliente(rafale, [...traites]);
  if (tour.waIds.length === 0) return 'pas-a-lui';
  if (!waIds.includes(tour.waIds[tour.waIds.length - 1])) return 'un-autre';
  return tour;
}

/** LE DERNIER MOT DE LA MAISON (31 octobre 2026) : le dernier message parti
    vers ce numéro et remis (un refus de Meta n'a rien dit). `null` : aucun,
    ou la base ne répond pas ; la réception parle alors comme avant. */
async function leDernierMotDeLaMaison(sb: Sb, numero: string): Promise<DernierMotDeLaMaison> {
  const { data, error } = await sb.from('messages_wa').select('data')
    .eq('data->>numero', numero).eq('data->>sens', 'sortant')
    .order('data->>quand', { ascending: false }).limit(5);
  if (error) { dis('dernier mot illisible', { motif: error.message.slice(0, 120) }); return null; }
  const d = ((data ?? []) as Ligne[]).map((l) => l.data ?? {}).find((x) => x.etat !== 'non-remis' && typeof x.quand === 'string');
  return d ? { texte: String(d.texte ?? ''), quand: String(d.quand) } : null;
}

/** LES FICHES DU NUMÉRO (0125), telles que le dialogue les lit. `null` :
    la base ne répond pas, et l'automate laisse la Maison répondre. */
async function lesFichesDuNumero(sb: Sb, numero: string): Promise<FicheDuNumero[] | null> {
  const { data, error } = await sb.rpc('fiches_du_numero', { n: numero });
  if (error || !Array.isArray(data)) {
    dis('fiches_du_numero illisible', { motif: String(error?.message ?? 'reponse illisible').slice(0, 120) });
    return null;
  }
  /* SA TÊTE POUR LE PRIX (30 octobre 2026) : « si c'est un ancien client, le
     système reconnaît son nombre de locks grâce au numéro » (Yéman). Lue sur
     ses fiches seules ; illisible, le prix se demande comme à une nouvelle. */
  const ids = (data as Record<string, unknown>[]).map((f) => String(f?.id ?? '')).filter(Boolean);
  const tetes = new Map<string, { tete?: TeteDuPrix; prixFixes?: Record<string, number> }>();
  if (ids.length > 0) {
    const { data: lignes, error: err } = await sb.from('clients')
      .select('id, locks:data->lockCount, longueur:data->>longueur, marge:data->margeCalibre, coef:data->priceCoef, fixes:data->prixFixes, tenus:data->prixTenus')
      .in('id', ids);
    if (err) dis('tetes illisibles', { motif: err.message.slice(0, 120) });
    for (const l of (lignes ?? []) as Record<string, unknown>[]) {
      const locks = Number(l.locks);
      const longueur = l.longueur === 'court' || l.longueur === 'mi-long' || l.longueur === 'long' ? l.longueur : undefined;
      const coef = Number(l.coef);
      const fixes: Record<string, number> = {};
      if (l.fixes && typeof l.fixes === 'object' && !Array.isArray(l.fixes)) {
        for (const [k, v] of Object.entries(l.fixes as Record<string, unknown>)) if (typeof v === 'number' && v > 0) fixes[k] = v;
      }
      /* SES PRIX TENUS (la bascule du 1er janvier 2027 ; mission du 25 décembre
         2026, audit 04) : lus SOUS ses prix fermes, au jour de Cotonou, comme
         `avecLesPrixTenus` au Trône. Avant, Opale annonçait le prix neuf à une
         cliente dont la Maison tenait le prix d'avant jusqu'au 31 mars. */
      const tenus = l.tenus as { jusquau?: unknown; services?: unknown } | null | undefined;
      if (tenus && typeof tenus.jusquau === 'string' && jourDeCotonou(Date.now()) <= tenus.jusquau
        && tenus.services && typeof tenus.services === 'object' && !Array.isArray(tenus.services)) {
        for (const [k, v] of Object.entries(tenus.services as Record<string, unknown>)) if (fixes[k] === undefined && typeof v === 'number' && v > 0) fixes[k] = v;
      }
      const tete: TeteDuPrix = {
        ...(Number.isFinite(locks) && locks > 0 ? { locks: Math.round(locks) } : {}),
        ...(longueur ? { longueur } : {}),
        ...(l.marge === true ? { marge: true } : {}),
        ...(Number.isFinite(coef) && coef > 0 && coef !== 1 ? { coef } : {}),
      };
      tetes.set(String(l.id), {
        ...(Object.keys(tete).length > 0 ? { tete } : {}),
        ...(Object.keys(fixes).length > 0 ? { prixFixes: fixes } : {}),
      });
    }
  }
  return (data as Record<string, unknown>[]).filter((f) => f && typeof f.id === 'string' && f.id).map((f): FicheDuNumero => {
    const civ = f.civilite === 'madame' || f.civilite === 'mademoiselle' || f.civilite === 'monsieur' ? f.civilite : undefined;
    const v = f.derniereVenue as { date?: unknown; serviceIds?: unknown } | null | undefined;
    const venue = v && typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date) && Array.isArray(v.serviceIds)
      ? { date: v.date, serviceIds: (v.serviceIds as unknown[]).map((x) => String(x ?? '')).filter(Boolean) }
      : undefined;
    const p = f.prochainRdv as { date?: unknown; time?: unknown; suggere?: unknown } | null | undefined;
    const prochain = p && typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date)
      ? { date: p.date, ...(typeof p.time === 'string' && p.time ? { time: p.time } : {}), ...(p.suggere === true ? { suggere: true } : {}) }
      : undefined;
    return {
      id: String(f.id),
      nom: String(f.nom ?? ''),
      ...(texteOu(f.prenomUsage) ? { prenomUsage: String(f.prenomUsage).trim() } : {}),
      ...(civ ? { civilite: civ } : {}),
      ...(f.auMasculin === true ? { auMasculin: true } : {}),
      ...(texteOu(f.branchId) ? { branchId: String(f.branchId) } : {}),
      ...(texteOu(f.familyId) ? { familyId: String(f.familyId) } : {}),
      ...(texteOu(f.naissance) ? { naissance: String(f.naissance) } : {}),
      parPhone: f.parPhone === true,
      ...(f.parFamille === true ? { parFamille: true } : {}),
      numeros: Array.isArray(f.numeros) ? (f.numeros as unknown[]).map((x) => String(x ?? '')).filter(Boolean) : [],
      ...(venue ? { derniereVenue: venue } : {}),
      ...(prochain ? { prochainRdv: prochain } : {}),
      ...(tetes.get(String(f.id)) ?? {}),
    };
  });
}

/** A-T-ELLE DÉJÀ ÉCRIT, OU LA MAISON LUI A-T-ELLE DÉJÀ ÉCRIT ? Aucun message
    de ce numéro hors de ce tour : c'est un premier message. `null` : la
    base ne répond pas. */
async function estUnPremierMessage(sb: Sb, numero: string, tour: TourDeLaCliente): Promise<boolean | null> {
  const ids = new Set(tour.waIds.map((w) => `wa-${w}`));
  const { data, error } = await sb.from('messages_wa').select('id').eq('data->>numero', numero).limit(ids.size + 1);
  if (error) { dis('historique illisible', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as { id: string }[]).every((r) => ids.has(r.id));
}

/** LA MAIN DE L'ÉQUIPE TIENT-ELLE, À CET INSTANT ? */
async function laMainTient(sb: Sb, numero: string): Promise<boolean> {
  const { data, error } = await sb.from('fils_automate').select('id, data').eq('id', `main-${numero}`).limit(1);
  if (error) return true;
  return pauseActive(((data ?? [])[0] as Ligne | undefined)?.data as MainDuFil | undefined, Date.now());
}

/** UN ÉTAT LU EN BASE, tenu pour ce qu'il dit être. Abîmé (une main y a
    touché), il repart à neuf, à la version de la ligne. */
function etatLuWa(brut: unknown, numero: string, ms: number): EtatDuFil | null {
  if (!brut || typeof brut !== 'object') return null;
  const e = brut as Partial<EtatDuFil>;
  const version = Number(e.version ?? 0) || 0;
  const sain = typeof e.etape === 'string' && Array.isArray(e.traites) && Array.isArray(e.envois)
    && !!e.panier && typeof e.panier === 'object' && typeof e.majLe === 'string';
  if (sain) return { ...(e as EtatDuFil), version };
  return { ...etatNeufDuFil(numero, isoWa(ms)), version };
}

/* ══ META ══════════════════════════════════════════════════════════════ */
type Rendu = { waId?: string; detail?: string; code?: number };

/** META A DIX SECONDES (relecture du 9 octobre 2026) : un appel qui pend
    jusqu'à la limite du runtime laisserait un rendez-vous posé sans sa
    confirmation, et sa ligne « en cours ». Passé ce délai, c'est un raté :
    la ligne passe à « échec », le modèle de confirmation-rdv prend le relais. */
const DELAI_DE_META_MS = 10_000;

/** UN MESSAGE À GRAPH. Ne lève jamais : un refus rend sa raison (tronquée
    à 300 signes) et le code de Meta. */
async function envoieAGraph(jeton: string, phoneId: string, charge: Record<string, unknown>): Promise<Rendu> {
  try {
    const r = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jeton}` },
      body: JSON.stringify(charge),
      signal: AbortSignal.timeout(DELAI_DE_META_MS),
    });
    const rep = await r.json().catch(() => ({}));
    if (r.ok && rep?.messages?.[0]?.id) return { waId: String(rep.messages[0].id) };
    const code = Number(rep?.error?.code);
    return {
      detail: String(rep?.error?.message ?? `HTTP ${r.status}`).slice(0, 300),
      ...(Number.isFinite(code) && code > 0 ? { code } : {}),
    };
  } catch (e) {
    return { detail: String(e).slice(0, 300) };
  }
}

/** « EN TRAIN D'ÉCRIRE ». Meta l'affiche 25 s au plus, ou jusqu'à la
    réponse, et dit le message lu : on l'inscrit sur sa ligne, comme
    whatsapp-envoi le fait quand l'équipe ouvre le fil. Ne lève jamais. */
async function enTrainDEcrire(sb: Sb, jeton: string, phoneId: string, waId: string): Promise<void> {
  try {
    const r = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: waId, typing_indicator: { type: 'text' } }),
      signal: AbortSignal.timeout(DELAI_DE_META_MS),
    });
    await r.body?.cancel().catch(() => {});
    if (!r.ok) { dis('en train d ecrire · refus de Meta', { statut: r.status }); return; }
    const id = `wa-${waId}`;
    const { data } = await sb.from('messages_wa').select('id, data').eq('id', id).limit(1);
    const ligne = ((data ?? []) as Ligne[])[0];
    if (!ligne) return;
    const maintenant = new Date().toISOString();
    await sb.from('messages_wa').update({
      data: { ...(ligne.data ?? {}), luParLaMaisonLe: maintenant },
      updated_at: maintenant,
    }).eq('id', id);
  } catch (e) {
    dis('en train d ecrire · echec', { motif: String(e).slice(0, 120) });
  }
}

/** Tout ce que la cliente lira de ce message : les juges de la Maison
    passent dessus avant qu'il parte. */
const toutLeTexteWa = (m: MessageSortant): string => [
  m.corps, m.pied ?? '', m.bouton ?? '',
  ...(m.boutons ?? []).map((b) => b.titre),
  ...(m.lignes ?? []).flatMap((l) => [l.titre, l.description ?? '']),
].join('\n');

/** LA TRACE DANS LE FIL, comme tout ce que la Maison envoie, même un raté :
    l'identifiant se déduit de celui de Meta, pour que l'accusé du webhook
    retrouve sa ligne. L'étape et les choix, tels qu'elle les a lus : le fil
    du Trône les montre au lieu de « Parti tout seul ». */
async function laisseLaTrace(
  sb: Sb, o: { numero: string; m: MessageSortant; rendu: Rendu; branchId?: string; clientId?: string; parQui?: string },
): Promise<void> {
  const id = o.rendu.waId ? `wa-${o.rendu.waId}` : `wa-local-${crypto.randomUUID()}`;
  const { error } = await sb.from('messages_wa').upsert({
    id,
    branch_id: o.branchId ?? null,
    data: {
      id,
      ...(o.rendu.waId ? { waId: o.rendu.waId } : {}),
      ...(o.branchId ? { branchId: o.branchId } : {}),
      sens: 'sortant',
      numero: o.numero,
      ...(o.clientId ? { clientId: o.clientId } : {}),
      /* Le plan part en image, sans légende : le fil du Trône le dit en mots. */
      texte: o.m.corps || (o.m.forme === 'image' ? 'Le plan pour venir à la Maison (image)' : ''),
      type: o.m.forme === 'texte' ? 'text' : o.m.forme === 'image' ? 'image' : 'interactive',
      ...(o.m.image ? { lienImage: o.m.image } : {}),
      quand: new Date().toISOString(),
      etat: o.rendu.waId ? 'en-route' : 'non-remis',
      ...(o.rendu.detail ? { detail: o.rendu.detail } : {}),
      /* La réception signe « Assistant Maison » (27 octobre 2026) : le Trône
         la lit comme une main qui n'est pas humaine, et le plafond la compte. */
      /* Opale signe les siens (4 novembre 2026) : le Trône dit « Opale ». */
      parQui: o.parQui ?? (o.m.deLaReception ? 'Assistant Maison' : 'Le Trône'),
      auto: 'automate',
      ...(o.m.deLaReception ? { reception: true } : {}),
      etape: o.m.etape,
      choix: choixDuMessage(o.m),
      /* La réponse de la Maison envoyée (le conseil) : les compteurs du Trône la lisent. */
      ...(o.m.reponseId ? { reponse: o.m.reponseId } : {}),
    },
  }, { onConflict: 'id' });
  if (error) dis('trace refusee', { motif: error.message.slice(0, 120) });
}

/** LA LIGNE DE CONFIRMATION (`conf-<rdv>-whatsapp`), posée « en cours » par
    `pose_si_libre` : elle verrouille confirmation-rdv. Partie dans la
    conversation : « envoyé », avec l'identifiant de Meta (l'accusé du
    webhook la suivra). Pas partie : « échec », et le modèle de
    confirmation-rdv prend le relais. Elle ne bouge que si elle est encore
    « en cours » : un verdict déjà tombé ne se réécrit pas. */
async function ditLaConfirmation(sb: Sb, rdvId: string, rendu: Rendu): Promise<void> {
  const id = `conf-${rdvId}-whatsapp`;
  const { data, error } = await sb.from('envois').select('id, data').eq('id', id).limit(1);
  if (error) { dis('ligne de confirmation illisible', { motif: error.message.slice(0, 120) }); return; }
  const ligne = ((data ?? []) as Ligne[])[0];
  if (!ligne || ligne.data?.statut !== 'en cours') return;
  const maintenant = new Date().toISOString();
  const neuf = rendu.waId
    ? { ...ligne.data, statut: 'envoyé', waMessageId: rendu.waId, etat: 'en-route', detail: 'dit dans la conversation', quand: maintenant }
    : {
      ...ligne.data,
      statut: 'échec',
      detail: String(rendu.detail ?? 'la confirmation n est pas partie dans la conversation').slice(0, 300),
      ...(rendu.code ? { codeMeta: rendu.code } : {}),
      quand: maintenant,
    };
  const { error: errEcrit } = await sb.from('envois').update({ data: neuf, updated_at: maintenant })
    .eq('id', id).eq('data->>statut', 'en cours');
  if (errEcrit) dis('ligne de confirmation refusee', { motif: errEcrit.message.slice(0, 120) });
}

/** « JE CONFIRME » : la place rejouée par le juge (`laPlaceTient`) sur un
    instantané FRAIS des créneaux pris du jour, puis le verrou
    (`pose_si_libre`, 0125), qui recontrôle sous le verrou de la Maison et
    du jour le plafond, les fauteuils et les maîtres, prend le premier maître
    encore libre de la liste que le juge a rendue, et écrit ensemble le
    rendez-vous, la demande et la ligne d'envoi. L'instantané frais remplace
    l'ancien pour ce jour : si l'heure est prise, les places proposées à la
    place le savent. */
async function poseSousVerrou(sb: Sb, lu: AgendaLu, e: EcritureDuTour, oublie: () => void, jourMeme = false, lourde = false): Promise<VerdictDeLaPose> {
  const { rdv } = e;
  const frais = await litLesCreneaux(sb, lu.agenda.branchId, rdv.date, rdv.date);
  if (!frais) return { ok: false, raison: 'agenda_illisible' };
  const autresJours = (lu.lignes.occupes ?? []).filter((c) => String((c as { jour?: unknown } | null)?.jour ?? '') !== rdv.date);
  const lignes: LignesDeLAgenda = { ...lu.lignes, occupes: [...autresJours, ...frais] };
  const neuf = agendaDepuisLesLignes(lignes);
  if (!neuf) return { ok: false, raison: 'agenda_illisible' };
  lu.lignes = lignes;
  lu.agenda = neuf;
  oublie();
  /* LA FENÊTRE APRÈS LA DERNIÈRE VENUE — 7 novembre 2026. Un pack à fenêtre
     (GBÈJÍ™ Fidélité, de 4 à 6 semaines) se juge sur la dernière venue
     honorée de CETTE fiche, lue ici seulement quand un geste choisi la
     demande. Une lecture en panne refuse. */
  let derniereVenue: string | null = null;
  if (rdv.serviceIds.some((id) => !!neuf.services.find((x) => x.id === id)?.fenetreApresVenue)) {
    const { data: venues, error: errV } = await sb.from('appointments').select('data')
      .eq('data->>clientId', rdv.clientId).eq('data->>status', 'honoré').limit(1000);
    if (errV) { dis('pose · venues illisibles', { motif: errV.message.slice(0, 120) }); return { ok: false, raison: 'agenda_illisible' }; }
    derniereVenue = derniereVenueAvant(((venues ?? []) as { data?: { clientId?: unknown; date?: unknown; status?: unknown } }[]).map((r) => r.data ?? {}), rdv.clientId, rdv.date);
  }
  /* LE JOUR MÊME D'OPALE (18 novembre 2026) : une heure pas encore commencée,
     la marge jugée par son outil ; le verrou (0213) le rejuge. */
  /* Sa tête (deux têtes chez Team, 18 novembre 2026) : le verrou (0238) la relit sur sa fiche et `locksAnnonces`. */
  /* AU-DELÀ DES FAUTEUILS (19 novembre 2026, « jamais sans rendez-vous ») :
     le maître est choisi par Opale, le verrou (0239) juge les deux têtes. */
  const auDela = (rdv as { auDelaDesPlaces?: unknown }).auDelaDesPlaces === true;
  /* DEPUIS QUAND ? (23 décembre 2026) : la ligne « Repousse de plus de 8
     semaines » n'est pas un geste qui se réserve (zéro minute, catégorie des
     suppléments) : le juge lit la venue sans elle, le rendez-vous la porte. */
  const place = auDela ? null : laPlaceTient(neuf, { date: rdv.date, time: rdv.time, serviceIds: rdv.serviceIds.filter((id) => id !== SUPPLEMENT_REPRISE_ID), derniereVenue, ...(lourde ? { lourde: true } : {}) }, Date.now(), jourMeme);
  if (place && !place.ok) return { ok: false, raison: place.erreur };
  const { data, error } = await sb.rpc('pose_si_libre', {
    p_rdv: rdv,
    p_maitres: place ? place.maitres : [String((rdv as { master?: unknown }).master ?? '')],
    p_demande: e.demande ?? null,
    p_envoi: e.envoi,
  });
  if (error) { dis('pose · refus de la base', { motif: error.message.slice(0, 120) }); return { ok: false, raison: 'erreur' }; }
  const v = (data ?? {}) as { ok?: unknown; verdict?: unknown; id?: unknown; raison?: unknown };
  if (v.ok === true && typeof v.id === 'string' && v.id) {
    return { ok: true, id: v.id, verdict: v.verdict === 'deja' || v.verdict === 'deja_pose' ? v.verdict : 'pose' };
  }
  return { ok: false, raison: String(v.raison ?? 'erreur') };
}

/* ══ LE RENDEZ-VOUS SE DÉPLACE SEUL, SOUS VERROU · 2 novembre 2026 ══════
   Lot 3 de Perle, choix de Yéman au sélecteur : « Seule, sous verrou ».
   Quand une cliente demande une autre heure (par écrit, par le bouton
   « Changer l'heure » d'un message de Perle, ou par la réception), la Maison
   lui propose les places de SON maître, pour la même durée et les mêmes
   soins, et la place touchée DÉPLACE le rendez-vous existant : relu frais,
   il ne doit pas avoir bougé (`updated_at`, sa place, son maître, sa fiche),
   la place est rejugée pour ce maître sur un instantané frais du jour, puis
   l'écriture se fait sous condition (`updated_at` inchangé). Jamais un statut
   changé, jamais un nouveau rendez-vous, jamais un autre maître. Annuler
   reste transmis à l'équipe. */

/** Un rendez-vous de l'agenda rendu libre : le créneau occupé de ce maître,
    ce jour, à cette heure, retiré une fois. */
/** Sa tête, lue sur son propre créneau (`creneaux_occupes`, 0238) : lourde à
    150 locks ou plus. Deux têtes chez Team, 18 novembre 2026. */
function lourdeDuRdvWa(agenda: AgendaDuServeur, maitre: string, sauf: { date: string; time: string }): boolean {
  const debut = minutesDeHhmm(sauf.time);
  return !!agenda.occupes.find((c) => c.jour === sauf.date && (c.maitre ?? '') === maitre && minutesDeHhmm(c.debut) === debut)?.lourde;
}

function agendaSansLeRdvWa(agenda: AgendaDuServeur, maitre: string, sauf: { date: string; time: string }): AgendaDuServeur {
  let retire = false;
  const debut = minutesDeHhmm(sauf.time);
  const occupes = agenda.occupes.filter((c) => {
    if (retire) return true;
    if (c.jour === sauf.date && (c.maitre ?? '') === maitre && minutesDeHhmm(c.debut) === debut) { retire = true; return false; }
    return true;
  });
  return { ...agenda, occupes };
}

/** LES PLACES D'UN SEUL MAÎTRE : les heures que `placesLibres` montrerait,
    pour ce maître seul et cette durée, de demain à l'horizon, fauteuils,
    plafonds et murs compris, sa propre place rendue libre. Les gestes ne se
    rejugent pas (le rendez-vous existe déjà : un geste archivé depuis ne
    l'empêche pas de bouger). */
function placesDuMaitreWa(
  agenda: AgendaDuServeur, maitre: string, sauf: { date: string; time: string; dureeMin: number }, ms: number, horizonJours: number,
): PlaceDuServeur[] {
  const voulu = Math.round(Number(horizonJours));
  /* La borne du juge (`joursDeLaFenetre`, 6 novembre 2026), comme `placesLibres`. */
  const n = Math.max(1, Math.min(joursDeLaFenetre(ms), Number.isFinite(voulu) && voulu > 0 ? voulu : 14));
  const duree = Math.max(1, Math.round(Number(sauf.dureeMin) || 60));
  const lourde = lourdeDuRdvWa(agenda, maitre, sauf);
  const sans = agendaSansLeRdvWa(agenda, maitre, sauf);
  const aujourdhui = jourDeCotonou(ms);
  const out: PlaceDuServeur[] = [];
  for (let i = 1; i <= n; i += 1) {
    const iso = isoApresJours(aujourdhui, i);
    const opening = ouvertureDuJour(iso, sans.semaine, sans.exceptions);
    if (opening.closed) continue;
    const libres = creneauxLibres({
      opening,
      durationMin: duree,
      occupes: occupesDuJour(sans.occupes, iso),
      bloques: plagesBloquees(sans.murs, sans.branchId, iso, maitre),
      master: maitre,
      capMaison: sans.capMaison,
      capMaitre: sans.capMaitre,
      capSimultane: siegesDe(sans, iso),
      maintenantMin: null,
      depassementMin: depassementDeLaFermeture(iso, aujourdhui),
      ...(lourde ? { lourde: true } : {}),
    });
    for (const heure of [...libres].sort()) out.push({ iso, heure });
  }
  return out;
}

/** LA PLACE TIENT-ELLE POUR CE MAÎTRE ? La forme et la fenêtre, l'ouverture,
    le plafond de la Maison, les places en ligne, puis le maître lui-même
    (son plafond, ses rendez-vous, ses murs), le rendez-vous déplacé rendu
    libre. Un autre maître libre à cette heure ne compte pas. */
function laPlaceTientPourLeMaitreWa(
  agenda: AgendaDuServeur, maitre: string, p: { date: string; time: string; dureeMin: number }, sauf: { date: string; time: string }, ms: number,
  /* Le jour même : un retard (20 novembre 2026), à une heure pas encore commencée. */
  jourMeme = false,
): { ok: true } | { ok: false; erreur: RefusDeLaPlace } {
  const recevable = laPlaceEstRecevable(p, ms, jourMeme);
  if (recevable) return { ok: false, erreur: recevable };
  const fenetre = ouvertureDuJour(p.date, agenda.semaine, agenda.exceptions);
  if (fenetre.closed) return { ok: false, erreur: 'creneau_ferme' };
  const debut = minutesDeHhmm(p.time);
  const fin = debut + Math.max(1, Math.round(Number(p.dureeMin) || 60));
  /* Jamais avant 08:30, même pour un rendez-vous déplacé (17 novembre 2026) ;
     finir après la fermeture, le jour même et en décembre (3 décembre 2026). */
  if (debut < Math.max(fenetre.openMin, PREMIER_RENDEZ_VOUS_MIN) || debut >= fenetre.closeMin || fin > fenetre.closeMin + depassementDeLaFermeture(p.date, jourDeCotonou(ms))) return { ok: false, erreur: 'creneau_hors_ouverture' };
  const lourde = lourdeDuRdvWa(agenda, maitre, sauf);
  const sans = agendaSansLeRdvWa(agenda, maitre, sauf);
  const duJour = occupesDuJour(sans.occupes, p.date);
  if (sans.capMaison > 0 && duJour.length >= sans.capMaison) return { ok: false, erreur: 'creneau_plafond' };
  const chevauche = (s: number, e: number): boolean => debut < e && fin > s;
  const sieges = siegesDe(sans, p.date);
  const duree = fin - debut;
  /* Un petit service et un seul voisin ne prennent qu'une place (20 novembre 2026). */
  if (sieges > 0 && placesPrises(duree, duJour.filter((a) => chevauche(a.debutMin, a.debutMin + a.dureeMin))) > sieges) return { ok: false, erreur: 'creneau_pris' };
  const siens = duJour.filter((a) => a.maitre === maitre);
  if (sans.capMaitre > 0 && siens.length >= sans.capMaitre) return { ok: false, erreur: 'creneau_plafond' };
  /* DEUX TÊTES CHEZ TEAM (18 novembre 2026) : la règle du juge (`laPlaceTient`),
     le petit service compris. */
  const chevauchent = siens.filter((a) => chevauche(a.debutMin, a.debutMin + a.dureeMin));
  const occupe = chevauchent.some((a) => bloqueLaVenue(maitre, lourde, a, duree))
    || chevauchent.length >= DEUX_TETES_AU_PLUS
    || plagesBloquees(sans.murs, sans.branchId, p.date, maitre).some(([s, e]) => chevauche(s, e));
  return occupe ? { ok: false, erreur: 'creneau_pris' } : { ok: true };
}

/** LE RENDEZ-VOUS QU'ELLE PEUT DÉPLACER, lu frais : celui que le bouton ou la
    réception désigne (`rdvId`), sinon le prochain de la titulaire du numéro
    (la date et l'heure de `fiches_du_numero`). Il doit être à une fiche du
    numéro, confirmé ou en attente, d'aujourd'hui ou plus tard. `null` : rien
    à déplacer seule, le repli d'avant (la place touchée passe à l'équipe). */
async function leRdvADeplacer(
  sb: Sb, o: { rdvId: string | null; fiches: readonly FicheDuNumero[]; aujourdhui: string; agenda: AgendaDuServeur | null },
): Promise<RdvADeplacer | null> {
  const ids = new Set(o.fiches.map((f) => f.id));
  let lignes: (Ligne & { updated_at?: string })[] = [];
  if (o.rdvId) {
    const { data, error } = await sb.from('appointments').select('id, data, updated_at').eq('id', o.rdvId).limit(1);
    if (error) { dis('rendez-vous a deplacer illisible', { motif: error.message.slice(0, 120) }); return null; }
    lignes = (data ?? []) as (Ligne & { updated_at?: string })[];
  } else {
    const titulaire = titulaireDuNumero(o.fiches, o.aujourdhui);
    const prochain = titulaire?.prochainRdv;
    if (!titulaire || !prochain?.date) return null;
    const { data, error } = await sb.from('appointments').select('id, data, updated_at')
      .eq('data->>clientId', titulaire.id).eq('data->>date', prochain.date).limit(20);
    if (error) { dis('rendez-vous a deplacer illisible', { motif: error.message.slice(0, 120) }); return null; }
    lignes = ((data ?? []) as (Ligne & { updated_at?: string })[])
      .filter((l) => !prochain.time || String(l.data?.time ?? '') === prochain.time);
  }
  const l = lignes.find((x) => x.data && ids.has(String(x.data.clientId ?? ''))
    && ['confirmé', 'en attente'].includes(String(x.data.status ?? '')) && String(x.data.date ?? '') >= o.aujourdhui
    && /^\d{2}:\d{2}$/.test(String(x.data.time ?? '')) && typeof x.updated_at === 'string');
  if (!l?.data) return null;
  const d = l.data;
  const serviceIds = Array.isArray(d.serviceIds) ? (d.serviceIds as unknown[]).map(String).filter(Boolean) : [];
  if (serviceIds.length === 0) return null;
  const e = Number(d.dureeMin);
  const dureeMin = Number.isFinite(e) && e >= 1 ? Math.round(e) : dureeDesPrestations(serviceIds, o.agenda?.services ?? []);
  return {
    id: l.id, updatedAt: String(l.updated_at), clientId: String(d.clientId), date: String(d.date), time: String(d.time),
    maitre: String(d.master ?? ''), serviceIds, dureeMin, status: String(d.status),
  };
}

/** LE REFUS DES PLACES LIMITÉES (0154, 0304) : la base refuse une remise
    « Places limitées » qui ne vaut pas au nouveau moment (hors de ses jours,
    hors de sa plage d'heures, ou plus de place ce jour-là). Ni un créneau
    pris, ni une panne : la remise de ce rendez-vous ne suivrait pas. La
    cliente garde sa place et la main passe ; l'équipe déplace sans la remise,
    comme le Trône (18 décembre 2026). */
const estLeRefusDesPlacesWa = (message: unknown): boolean => /PLACES_LIMITEES/.test(String(message ?? ''));
/** Ce que l'équipe lit : la remise ôtée en déplaçant, ou le déplacement à
    faire au Trône (un prix déjà figé ne se recalcule que là). */
const TEXTE_REMISE_OTEE_DEM = 'La remise Places limitées est ôtée : elle ne vaut pas à ce moment.';
const TEXTE_REMISE_AU_TRONE_DEM = 'Rien n’est déplacé : ce rendez-vous porte la remise Places limitées, qui ne vaut pas à ce moment, et son prix est déjà figé par un versement. Déplacez-le depuis le Trône, qui recalcule le prix.';

/** LE RENDEZ-VOUS SANS LA MARQUE DE SA PLACE : l'offre et son code ôtés, et
    les lignes de la remise en pour cent seul (celles que la place posait ;
    une remise de la main en francs reste). `null` quand un prix est déjà
    figé (un versement reçu) : le Trône seul le recalcule. */
function sansLaMarqueDeLaPlaceWa(data: Record<string, unknown>): Record<string, unknown> | null {
  if (typeof data.priceXof === 'number') return null;
  const { codeOffre: _c, offreId: _o, horsOffreDuJour: _h, remisesLignes, ...reste } = data;
  const lignes = Array.isArray(remisesLignes)
    ? (remisesLignes as unknown[]).map((r) => {
      const l = (r && typeof r === 'object' ? r : null) as { pct?: unknown; xof?: unknown } | null;
      return l && Number(l.xof ?? 0) > 0 ? { xof: Number(l.xof) } : null;
    })
    : [];
  return lignes.some(Boolean) ? { ...reste, remisesLignes: lignes } : reste;
}

/** LA PLACE TOUCHÉE DÉPLACE LE RENDEZ-VOUS : relu frais (rien n'a bougé), la
    place rejugée pour son maître sur un instantané frais du jour, puis
    l'écriture SOUS CONDITION (`updated_at` inchangé). La marque « autre
    moment demandé » posée par le bouton de Perle s'efface ; le déplacement se
    signe (`deplaceLe`, `deplacePar`, `deplaceDe`) et s'écrit au journal. */
async function deplaceSousVerrou(sb: Sb, lu: AgendaLu, d: DeplacementAPoser, oublie: () => void, ms: number, parNom = 'Perle'): Promise<VerdictDuDeplacement> {
  const { data, error } = await sb.from('appointments').select('id, branch_id, data, updated_at').eq('id', d.rdvId).limit(1);
  if (error) { dis('deplacement : rendez-vous illisible', { motif: error.message.slice(0, 120) }); return { ok: false, raison: 'erreur' }; }
  const ligne = ((data ?? []) as (Ligne & { branch_id?: string | null; updated_at?: string })[])[0];
  if (!ligne?.data) return { ok: false, raison: 'rdv-inconnu' };
  const a = ligne.data;
  /* Rejoué après coup : déjà à sa nouvelle place, par WhatsApp. */
  if (a.date === d.date && a.time === d.time && a.deplacePar === 'whatsapp' && String(a.deplaceDe?.date ?? '') === d.avant.date) return { ok: true, verdict: 'deja' };
  if (Date.parse(String(ligne.updated_at ?? '')) !== Date.parse(d.updatedAt) || a.date !== d.avant.date || String(a.time ?? '') !== d.avant.time
    || String(a.master ?? '') !== d.maitre || String(a.clientId ?? '') !== d.clientId) {
    return { ok: false, raison: 'modifie-entre-temps' };
  }
  if (!['confirmé', 'en attente'].includes(String(a.status ?? ''))) return { ok: false, raison: 'rdv-clos' };
  const frais = await litLesCreneaux(sb, lu.agenda.branchId, d.date, d.date);
  if (!frais) return { ok: false, raison: 'agenda_illisible' };
  const autresJours = (lu.lignes.occupes ?? []).filter((c) => String((c as { jour?: unknown } | null)?.jour ?? '') !== d.date);
  const lignes: LignesDeLAgenda = { ...lu.lignes, occupes: [...autresJours, ...frais] };
  const neuf = agendaDepuisLesLignes(lignes);
  if (!neuf) return { ok: false, raison: 'agenda_illisible' };
  lu.lignes = lignes;
  lu.agenda = neuf;
  oublie();
  const place = laPlaceTientPourLeMaitreWa(neuf, d.maitre, { date: d.date, time: d.time, dureeMin: d.dureeMin }, d.avant, ms);
  if (!place.ok) return { ok: false, raison: place.erreur };
  const maintenant = new Date(ms).toISOString();
  const { autreMomentDemandeLe: _marque, ...reste } = a;
  const apres = { ...reste, date: d.date, time: d.time, deplaceLe: maintenant, deplacePar: 'whatsapp', deplaceDe: { date: d.avant.date, time: d.avant.time } };
  const { data: ecrit, error: errE } = await sb.from('appointments').update({ data: apres })
    .eq('id', d.rdvId).eq('updated_at', String(ligne.updated_at)).select('id, updated_at');
  if (errE) {
    dis('deplacement refuse par la base', { motif: errE.message.slice(0, 120) });
    return { ok: false, raison: estLeRefusDesPlacesWa(errE.message) ? 'remise-perdue' : 'erreur' };
  }
  if (!Array.isArray(ecrit) || ecrit.length === 0) return { ok: false, raison: 'modifie-entre-temps' };
  const gesteId = `geste-wa-depl-${d.rdvId}-${d.date.replace(/-/g, '')}${d.time.replace(':', '')}`;
  const { error: errJ } = await sb.from('journal_gestes').upsert({
    id: gesteId, branch_id: ligne.branch_id ?? d.branchId ?? null,
    data: {
      id: gesteId, ...(d.branchId ? { branchId: d.branchId } : {}), quand: maintenant, parNom, porte: 'assistant',
      verbe: 'modifie', table: 'appointments', ecran: 'WhatsApp de la Maison', pieceId: d.rdvId,
      piece: `Rendez-vous déplacé par WhatsApp, ${jourDitAvecAnnee(d.date)} à ${heureDite(d.time)}`,
      champs: [{ champ: 'Date', avant: d.avant.date, apres: d.date }, { champ: 'Heure', avant: d.avant.time, apres: d.time }],
    },
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (errJ) dis('deplacement : journal refuse', { motif: errJ.message.slice(0, 120) });
  return { ok: true, verdict: 'deplace' };
}

/** LA CONFIRMATION DU DÉPLACEMENT AU JOURNAL DES ENVOIS : une ligne par
    déplacement (`depl-<rdv>-<jour><heure>-whatsapp`), « envoyé » avec
    l'identifiant de Meta, ou « échec » avec son motif. Le modèle de
    confirmation-rdv ne repart pas pour un déplacement : la conversation l'a dit. */
async function ditLeDeplacementAuxEnvois(sb: Sb, d: DeplacementAPoser, rendu: Rendu, branchId: string | null): Promise<void> {
  const id = `depl-${d.rdvId}-${d.date.replace(/-/g, '')}${d.time.replace(':', '')}-whatsapp`;
  const maintenant = new Date().toISOString();
  const { error } = await sb.from('envois').upsert({
    id, branch_id: branchId ?? d.branchId ?? null,
    data: {
      id, ...(d.branchId ? { branchId: d.branchId } : {}), type: 'confirmation', canal: 'whatsapp', apptId: d.rdvId,
      ...(d.clientId ? { clientId: d.clientId } : {}), prenom: d.prenom, numero: `+${d.numero}`, dateRdv: d.date, heure: d.time,
      deplacement: { de: d.avant, par: 'whatsapp' }, quand: maintenant,
      ...(rendu.waId
        ? { statut: 'envoyé', waMessageId: rendu.waId, etat: 'en-route', detail: 'déplacement dit dans la conversation' }
        : { statut: 'échec', detail: String(rendu.detail ?? 'le déplacement n est pas dit dans la conversation').slice(0, 300), ...(rendu.code ? { codeMeta: rendu.code } : {}) }),
    },
  }, { onConflict: 'id' });
  if (error) dis('ligne du deplacement refusee', { motif: error.message.slice(0, 120) });
}

/** LE RENDEZ-VOUS POSÉ REJOINT LE FIL quand un autre appel l'a avancé
    pendant la pose (relecture du 9 octobre 2026) : le bandeau du Trône le
    connaît, et « Poser ce rendez-vous » ne le double pas. L'étape de l'autre
    appel (la main passée) reste. Une tentative, jamais d'erreur. */
async function rattacheLaPose(sb: Sb, numero: string, rdvId: string, branchId: string | null): Promise<void> {
  try {
    const { data } = await sb.from('fils_automate').select('id, data').eq('id', `fil-${numero}`).limit(1);
    const brut = ((data ?? []) as Ligne[])[0]?.data;
    if (!brut || typeof brut !== 'object') return;
    const { data: v, error } = await sb.rpc('avance_le_fil', {
      p_numero: numero, p_version: Number(brut.version ?? 0) || 0, p_data: { ...brut, rdvId }, p_branch: branchId,
    });
    if (error || typeof v !== 'number') dis('le rendez-vous pose n a pas rejoint le fil');
  } catch (e) {
    dis('le rendez-vous pose n a pas rejoint le fil', { motif: String(e).slice(0, 120) });
  }
}

const attends = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ══ LA RÉCEPTION, DEMANDÉE · 27 octobre 2026 ══════════════════════════
   La fonction `reception-wa` (regroupée depuis le dépôt) fait écrire Claude.
   Vingt-cinq secondes au plus ; sans réponse sûre, le mot de secours, et la
   main passe à l'équipe. La porte : la même clé service que le webhook. */
const SUITES_CONNUES = ['rien', 'reserver', 'creation', 'reparation', 'calibre', 'equipe', 'venir', 'deplacer'];
async function demandeALaReception(
  // deno-lint-ignore no-explicit-any
  o: Appel, x: { tour: TourDeLaCliente; fiches: FicheDuNumero[]; docs: Map<string, any>; ms: number },
): Promise<ReponseDeLaReception> {
  const reglages = x.docs.get('mnd_settings') ?? {};
  const fermetures = x.docs.get('mnd_horaires_exceptions');
  const secours = () => secoursDeLaReception(x.ms, Array.isArray(reglages.hours) ? reglages.hours : [], Array.isArray(fermetures) ? fermetures : []);
  const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
  const cle = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  if (!base || !cle) return secours();
  const titulaire = titulaireDuNumero(x.fiches, instantACotonou(x.ms).iso);
  const corps = {
    numero: o.numero,
    ...(titulaire ? {
      clientId: titulaire.id,
      fiche: { name: titulaire.nom, ...(titulaire.civilite ? { civilite: titulaire.civilite } : {}), ...(titulaire.auMasculin ? { auMasculin: true } : {}) },
      ...(titulaire.prochainRdv ? { prochainRdv: titulaire.prochainRdv } : {}),
      ...(titulaire.derniereVenue ? { derniereVenue: { date: titulaire.derniereVenue.date } } : {}),
    } : {}),
    ...(x.tour.choix?.id ? { choixId: x.tour.choix.id } : {}),
    /* Ce que l'automate sait faire (2 novembre 2026) : envoyer la question de
       l'accord des nouvelles après le mot de la réception. */
    sait: [...CE_QUE_L_AUTOMATE_SAIT],
  };
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), 25_000);
  try {
    const res = await fetch(`${base}/functions/v1/reception-wa`, {
      method: 'POST', signal: arret.signal,
      headers: { authorization: `Bearer ${cle}`, 'content-type': 'application/json' },
      body: JSON.stringify(corps),
    });
    // deno-lint-ignore no-explicit-any
    const r: any = await res.json().catch(() => null);
    if (!r || r.ok !== true || typeof r.texte !== 'string' || !r.texte.trim()) {
      dis('la reception ne repond pas : le secours part', { motif: String(r?.motif ?? res.status).slice(0, 40) });
      return secours();
    }
    const suite = SUITES_CONNUES.includes(r.suite) ? r.suite : 'rien';
    const lignes = Array.isArray(r.lignes)
      ? (r.lignes as { id?: unknown; titre?: unknown; description?: unknown }[])
        .filter((l) => typeof l?.id === 'string' && typeof l?.titre === 'string')
        .map((l) => ({ id: String(l.id).slice(0, 200), titre: String(l.titre).slice(0, 24), ...(typeof l.description === 'string' ? { description: l.description.slice(0, 72) } : {}) }))
      : [];
    /* « deplacer » (2 novembre 2026) : le rendez-vous qu'elle veut déplacer. */
    const rdvId = suite === 'deplacer' && typeof r.rdvId === 'string' && /^[A-Za-z0-9_.:-]{1,120}$/.test(r.rdvId) ? r.rdvId : '';
    /* `ensuite` : la question de l'accord des nouvelles, à envoyer après le mot. */
    const e = r.ensuite && typeof r.ensuite === 'object' ? r.ensuite : null;
    const ensuite = e && typeof e.texte === 'string' && Array.isArray(e.boutons)
      ? {
        texte: String(e.texte).slice(0, 1000),
        boutons: (e.boutons as { id?: unknown; titre?: unknown }[])
          .filter((b) => typeof b?.id === 'string' && typeof b?.titre === 'string')
          .map((b) => ({ id: String(b.id).slice(0, 60), titre: String(b.titre).slice(0, 20) })).slice(0, 2),
      }
      : null;
    return { texte: r.texte.trim(), suite, ...(lignes.length ? { lignes } : {}), ...(rdvId ? { rdvId } : {}), ...(ensuite ? { ensuite } : {}) };
  } catch (e) {
    dis('la reception ne repond pas : le secours part', { motif: arret.signal.aborted ? 'delai' : String((e as Error)?.message ?? e).slice(0, 60) });
    return secours();
  } finally {
    clearTimeout(minuterie);
  }
}

/* ══ UN NUMÉRO, UN TOUR ════════════════════════════════════════════════ */
/** `deplacer` (2 novembre 2026) : le rendez-vous que le bouton « Changer
    l'heure » d'un message de Perle désigne (le webhook le confie). */
type Appel = { numero: string; tiroir: TiroirDuNumero; waIds: string[]; jeton: string; phoneId: string; deplacer?: string; reprise?: boolean; relance?: boolean;
  /** LA DERNIÈRE MINUTE (3 décembre 2026) : le cron reprend une main passée
      le jour même que personne n'a prise en cinq minutes, sans message neuf. */
  repriseDeLaMain?: boolean };
type Reponse = { pris: boolean; alerte?: AlerteDeLAutomate };

/** LA CLÉ DU TRI : la même règle que `cleDuTri` (shared/tri-des-messages-pur). */
const cleDuTriWa = (numero: string): string => {
  const d = String(numero ?? '').replace(/\D/g, '');
  return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;
};

/** LE TRI DES DÉMARCHEURS : vrai quand le numéro est bloqué ou rangé dans
    les propositions (personne ne lui répond). Rien n'est appelé pour un
    numéro déjà jugé, rendu par la direction, ou qui a une fiche. */
// deno-lint-ignore no-explicit-any
async function estRangeParLeTri(sb: Sb, o: Appel, brut: any): Promise<boolean> {
  const tri = brut && typeof brut === 'object' ? brut : {};
  const k = cleDuTriWa(o.numero);
  if (!k || tri.blancs?.[k] || tri.juges?.[k]) return false;
  if (tri.bloques?.[k] || tri.propositions?.[k]) { dis('tri : deja range'); return true; }
  const fiches = await lesFichesDuNumero(sb, o.numero);
  if (!fiches || fiches.length > 0) return false;
  const { data: lus } = await sb.from('messages_wa').select('data').in('id', o.waIds.map((w) => `wa-${w}`));
  // deno-lint-ignore no-explicit-any
  const siens = ((lus ?? []) as { data: any }[]).map((l) => l.data).filter((x) => x?.sens === 'entrant');
  const textes = siens.map((x) => String(x?.texte ?? '').trim()).filter(Boolean).slice(0, 3);
  if (textes.length === 0) return false;
  const verdict = await demandeAuTri({ numero: o.numero, textes, nomProfil: siens.find((x) => x?.nomProfil)?.nomProfil ?? '' });
  return verdict === 'bloque' || verdict === 'proposition';
}

/** LE TRI, DEMANDÉ : son verdict (« bloque », « proposition », « cliente »,
    « doute », « passe »…), ou '' s'il ne répond pas (comme avant : personne
    n'est rangé). `relire` (18 novembre 2026) : Opale a reconnu un démarchage
    dans un fil déjà jugé ; le tri le relit. */
async function demandeAuTri(o: { numero: string; textes: readonly string[]; nomProfil?: string; relire?: boolean }): Promise<string> {
  const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
  const cle = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  if (!base || !cle) return '';
  try {
    const res = await fetch(`${base}/functions/v1/tri-des-messages`, {
      method: 'POST', signal: AbortSignal.timeout(25_000),
      headers: { authorization: `Bearer ${cle}`, 'content-type': 'application/json' },
      body: JSON.stringify({ numero: o.numero, textes: o.textes, nomProfil: o.nomProfil ?? '', ...(o.relire ? { relire: true } : {}) }),
    });
    // deno-lint-ignore no-explicit-any
    const r: any = await res.json().catch(() => null);
    const verdict = String(r?.verdict ?? '');
    dis('tri', { verdict: verdict || `illisible ${res.status}`, relire: !!o.relire });
    return verdict;
  } catch (e) {
    dis('tri injoignable : comme avant', { motif: String((e as Error)?.message ?? e).slice(0, 60) });
    return '';
  }
}

/* ══ OPALE RÉPOND · 4 novembre 2026 ═════════════════════════════════════
   « Que ce soit Opale qui gère les conversations du Trône et qu'on remplace
   l'automate » (Yéman). Système › Paramètres › « Qui répond sur WhatsApp »
   (`mnd_opale.qui`) : `opale`, et ce tour remplace celui de l'automate ;
   `automate`, rien ne change. Le bloc ⟨opale⟩ dit la consigne, les outils,
   le contexte et les juges ; ici, la base, l'agenda, Claude et Meta.

   LE TOUR. Les mêmes gardes que l'automate : la main de l'équipe tient,
   personne ne parle ; la main passée par Opale n'est pas rendue, elle se
   tait ; une rafale de messages ne fait qu'un tour (`leTourDuNumero`) ;
   « en train d'écrire », puis l'attente. Puis Claude lit tout, appelle ses
   outils (ils agissent ici, sous les verrous de l'automate), et écrit son
   message. L'état du fil s'écrit À CONDITION (`avance_le_fil`) avant tout
   message : si une personne a pris la main pendant le tour, rien ne part.

   SANS RÉPONSE SÛRE, JAMAIS UN SILENCE : Claude injoignable, un refus, un
   tour trop long, un message que les juges retiennent deux fois, et le mot
   de secours part (la Maison vous répond…), la main passe à l'équipe. */
// deno-lint-ignore no-explicit-any
type ClaudeDOpale = { messages: { create: (corps: Record<string, any>) => Promise<any> } };
let claudeDOpaleGarde: ClaudeDOpale | null = null;
function claudeDOpale(): ClaudeDOpale | null {
  const cle = (Deno.env.get('ANTHROPIC_API_KEY') ?? '').trim();
  if (!cle) return null;
  if (!claudeDOpaleGarde) claudeDOpaleGarde = new Anthropic({ apiKey: cle, timeout: 45_000, maxRetries: 1 }) as unknown as ClaudeDOpale;
  return claudeDOpaleGarde;
}

/** Qui a écrit ce message de la Maison, tel que le fil d'Opale le dit. */
// deno-lint-ignore no-explicit-any
function quiDuMessageWa(d: Record<string, any>): MessageDuFilDOpale['qui'] {
  if (d.sens === 'entrant') return undefined;
  if (d.parQui === OPALE) return 'opale';
  if (typeof d.modele === 'string' && d.modele) return 'automatique';
  /* La confirmation du « Oui » de Perle (18 novembre 2026) : un message automatique, pas l'ancien automate. */
  if (d.parQui === PERLE) return 'automatique';
  if (d.auto === 'automate') return 'automate';
  if (d.auto || ['Le Trône', 'Assistant Maison', 'Gérard', 'la Maison, automatiquement'].includes(String(d.parQui ?? ''))) return 'automatique';
  return 'equipe';
}

/** LE FIL QU'ELLE LIT : 48 heures, trente messages au plus, du plus ancien au plus récent. */
async function leFilDOpale(sb: Sb, numero: string, ms: number): Promise<MessageDuFilDOpale[] | null> {
  const depuis = new Date(ms - FIL_D_OPALE_MS).toISOString();
  const { data, error } = await sb.from('messages_wa').select('data').eq('data->>numero', numero)
    .gte('data->>quand', depuis).order('data->>quand', { ascending: false }).limit(MESSAGES_DU_FIL_D_OPALE);
  if (error) { dis('opale · fil illisible', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as Ligne[]).map((l) => l.data ?? {}).filter((d) => (d.sens === 'entrant' || d.sens === 'sortant') && typeof d.quand === 'string')
    .reverse().map((d) => ({
      sens: d.sens as 'entrant' | 'sortant', texte: String(d.texte ?? ''), quand: String(d.quand),
      ...(quiDuMessageWa(d) ? { qui: quiDuMessageWa(d) } : {}), ...(typeof d.type === 'string' ? { type: d.type } : {}),
      ...(d.type === 'audio' && texteDuVocal(d.transcription) ? { transcription: texteDuVocal(d.transcription) } : {}),
    }));
}

/** SES PHOTOS, QU'OPALE VOIT (18 novembre 2026). Le 17 novembre, une
    cliente demande « Je peux envoyer une photo ? » pour qu'on lui dise son
    prix : Opale ne voyait rien, passait la main, et personne ne l'a prise.
    Les trois plus récentes du fil (48 heures), rangées par le webhook dans
    le coffre `whatsapp`, lues ici et jointes à la demande à Claude. Une
    lecture qui échoue n'arrête rien : la photo reste « [une photo] ». */
const TYPES_DE_PHOTO = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
type PhotoDOpale = { quand: string; type: string; donnees: string };
async function lesPhotosDOpale(sb: Sb, numero: string, ms: number): Promise<PhotoDOpale[]> {
  try {
    const depuis = new Date(ms - FIL_D_OPALE_MS).toISOString();
    const { data, error } = await sb.from('messages_wa').select('data').eq('data->>numero', numero)
      .eq('data->>sens', 'entrant').eq('data->>type', 'image').gte('data->>quand', depuis)
      .order('data->>quand', { ascending: false }).limit(PHOTOS_D_OPALE_AU_PLUS);
    if (error) { dis('opale · photos illisibles', { motif: error.message.slice(0, 120) }); return []; }
    const photos: PhotoDOpale[] = [];
    for (const l of (data ?? []) as Ligne[]) {
      const d = l.data ?? {};
      const p = d.piece ?? {};
      const type = String(p.type ?? '').toLowerCase().split(';')[0].trim();
      if (p.coffre !== 'whatsapp' || typeof p.chemin !== 'string' || !p.chemin || !TYPES_DE_PHOTO.includes(type) || p.tropLourde) continue;
      if (Number(p.octets) > OCTETS_D_UNE_PHOTO_AU_PLUS) continue;
      const { data: blob, error: errLu } = await sb.storage.from('whatsapp').download(p.chemin);
      if (errLu || !blob) { dis('opale · photo illisible', { motif: String(errLu?.message ?? 'vide').slice(0, 80) }); continue; }
      const octets = new Uint8Array(await blob.arrayBuffer());
      if (octets.length === 0 || octets.length > OCTETS_D_UNE_PHOTO_AU_PLUS) continue;
      let brut = '';
      for (let i = 0; i < octets.length; i += 0x8000) brut += String.fromCharCode(...octets.subarray(i, i + 0x8000));
      photos.push({ quand: String(d.quand ?? ''), type, donnees: btoa(brut) });
    }
    return photos.reverse();
  } catch (e) {
    dis('opale · photos en panne', { motif: String((e as Error)?.message ?? e).slice(0, 120) });
    return [];
  }
}

/** LE JOUR MÊME D'OPALE (18 novembre 2026, au sélecteur : « une heure à
    l'avance » ; 3 décembre 2026 : « des créneaux à partir de 30 min ») : les
    heures d'aujourd'hui à Cotonou qui commencent au moins une demi-heure plus
    tard (`JOUR_MEME_DELAI_MIN`), à la demi-heure (la dernière minute se compte
    serré), comptées comme celles de demain (`placesLibres`, le même
    `creneauxLibres`, maître par maître, fauteuils, plafonds et murs), et qui
    peuvent finir jusqu'à une heure après la fermeture (`depassementDeLaFermeture`). */
const PAS_DU_JOUR_MEME_MIN = 30;
function placesDuJourMemeWa(agenda: AgendaDuServeur, serviceIds: readonly string[], ms: number, lourde = false): PlaceDuServeur[] {
  const iso = jourDeCotonou(ms);
  if (lesGestesSeReservent(agenda, serviceIds, { date: iso })) return [];
  const opening = ouvertureDuJour(iso, agenda.semaine, agenda.exceptions);
  if (opening.closed) return [];
  const durationMin = dureeDesPrestations(serviceIds, agenda.services);
  const occupes = occupesDuJour(agenda.occupes, iso);
  const heures = new Set<string>();
  for (const master of maitresDuRituel(agenda, serviceIds)) {
    const libres = creneauxLibres({
      opening, durationMin, occupes,
      bloques: plagesBloquees(agenda.murs, agenda.branchId, iso, master),
      master, capMaison: agenda.capMaison, capMaitre: agenda.capMaitre, capSimultane: siegesDe(agenda, iso),
      maintenantMin: minutesACotonou(ms) + JOUR_MEME_DELAI_MIN - 1,
      pasMin: PAS_DU_JOUR_MEME_MIN, depassementMin: depassementDeLaFermeture(iso, iso),
      ...(lourde ? { lourde: true } : {}),
    });
    for (const h of libres) heures.add(h);
  }
  return [...heures].sort().map((heure) => ({ iso, heure }));
}

/* ══ À REPROGRAMMER, ET JAMAIS SANS RENDEZ-VOUS — 19 novembre 2026 ══════
   Maquette 7YX7UtCFusPMJdrjJtfcQr. La règle vit dans ⟨a-reprogrammer⟩ ;
   ici, la base : relire le rendez-vous, le mettre à reprogrammer (sous
   condition), noter les places proposées, ses habitudes, et le juge
   « au-delà des fauteuils ». */
type RdvLuWa = { id: string; updatedAt: string; data: Record<string, unknown> };

/** Le rendez-vous, relu frais, s'il est à une fiche du numéro. */
async function leRdvDuNumeroWa(sb: Sb, rdvId: string, fiches: readonly FicheDuNumero[]): Promise<RdvLuWa | null> {
  if (!/^[A-Za-z0-9_.:-]{1,160}$/.test(rdvId)) return null;
  const { data, error } = await sb.from('appointments').select('id, data, updated_at').eq('id', rdvId).limit(1);
  if (error) { dis('report · rendez-vous illisible', { motif: error.message.slice(0, 120) }); return null; }
  const l = ((data ?? []) as (Ligne & { updated_at?: string })[])[0];
  if (!l?.data || typeof l.updated_at !== 'string') return null;
  if (!fiches.some((f) => f.id === String(l.data!.clientId ?? ''))) return null;
  return { id: l.id, updatedAt: l.updated_at, data: l.data as Record<string, unknown> };
}

/** LE METTRE À REPROGRAMMER : confirmé ou en attente, aujourd'hui ou plus
    tard, sous condition (rien n'a bougé). Sa place se rend aussitôt. */
async function metsAReprogrammerWa(sb: Sb, r: RdvLuWa, par: ParQuiLeReport, aujourdhui: string): Promise<'fait' | 'deja' | 'non'> {
  if (estAReprogrammer(r.data)) return 'deja';
  if (!['confirmé', 'en attente'].includes(String(r.data.status ?? '')) || String(r.data.date ?? '') < aujourdhui) return 'non';
  const apres = { ...r.data, ...marquesDuReport(Date.now(), par) };
  const { data, error } = await sb.from('appointments').update({ data: apres }).eq('id', r.id).eq('updated_at', r.updatedAt).select('id, updated_at');
  if (error) { dis('report · refuse par la base', { motif: error.message.slice(0, 120) }); return 'non'; }
  if (!Array.isArray(data) || data.length === 0) return 'non';
  r.data = apres;
  r.updatedAt = String((data[0] as { updated_at?: unknown }).updated_at ?? r.updatedAt);
  return 'fait';
}

/** Les places envoyées en boutons s'ajoutent au rendez-vous : la relance
    n'en redonnera aucune. Une tentative, jamais d'erreur. */
async function noteLesPlacesProposeesWa(sb: Sb, r: RdvLuWa, places: readonly PlaceDuReport[], relance = false, marques: Record<string, unknown> = {}): Promise<void> {
  try {
    const { data } = await sb.from('appointments').select('id, data, updated_at').eq('id', r.id).limit(1);
    const l = ((data ?? []) as (Ligne & { updated_at?: string })[])[0];
    if (!l?.data) return;
    const toutes = [...new Set([...placesDejaProposees(l.data), ...places.map(cleDeLaPlaceDuReport)])].slice(-30);
    const apres = { ...l.data, placesProposees: toutes, ...(relance ? { relanceDuReportLe: new Date().toISOString() } : {}), ...marques };
    const { data: ecrit } = await sb.from('appointments').update({ data: apres }).eq('id', r.id).eq('updated_at', String(l.updated_at)).select('id, updated_at');
    const lu = Array.isArray(ecrit) ? ecrit[0] as { updated_at?: unknown } | undefined : undefined;
    r.data = apres;
    if (lu?.updated_at) r.updatedAt = String(lu.updated_at);
  } catch (e) {
    dis('report · places non notees', { motif: String(e).slice(0, 120) });
  }
}

/** Ses gestes, et sa tête : les locks annoncés sur le rendez-vous, ou ceux de sa fiche. */
const gestesDuRdvWa = (r: RdvLuWa): string[] => (Array.isArray(r.data.serviceIds) ? (r.data.serviceIds as unknown[]).map(String).filter(Boolean) : []);
const lourdeDuRdvLuWa = (r: RdvLuWa, fiches: readonly FicheDuNumero[]): boolean =>
  teteLourde(r.data.locksAnnonces) || teteLourde(fiches.find((f) => f.id === String(r.data.clientId ?? ''))?.tete?.locks);

/** SES HABITUDES : ses venues honorées (son jour, son heure). Illisibles : aucune. */
async function habitudesDeLaFicheWa(sb: Sb, clientId: string): Promise<HabitudesDuReport> {
  if (!clientId) return { jours: [], minutes: null };
  const { data, error } = await sb.from('appointments').select('data').eq('data->>clientId', clientId).eq('data->>status', 'honoré').limit(60);
  if (error) return { jours: [], minutes: null };
  return habitudesDuReport(((data ?? []) as { data?: Record<string, unknown> }[]).map((l) => l.data ?? {}));
}

/** LE JUGE « AU-DELÀ DES FAUTEUILS » : la forme, la fenêtre, l'ouverture et
    08:30 tiennent toujours ; puis, parmi les personnes qui font ce rituel, une
    libre à cette heure d'abord, puis Team qui partage, puis une autre ;
    jamais deux têtes lourdes chez Team, jamais une personne absente (ses murs). */
function maitreAuDelaWa(agenda: AgendaDuServeur, p: { date: string; time: string; serviceIds: readonly string[]; lourde: boolean }, ms: number, jourMeme: boolean): string | null {
  if (laPlaceEstRecevable({ date: p.date, time: p.time }, ms, jourMeme)) return null;
  const fenetre = ouvertureDuJour(p.date, agenda.semaine, agenda.exceptions);
  if (fenetre.closed) return null;
  const debut = minutesDeHhmm(p.time);
  const fin = debut + dureeDesPrestations(p.serviceIds, agenda.services);
  if (debut < Math.max(fenetre.openMin, PREMIER_RENDEZ_VOUS_MIN) || debut >= fenetre.closeMin || fin > fenetre.closeMin + depassementDeLaFermeture(p.date, jourDeCotonou(ms))) return null;
  const duJour = occupesDuJour(agenda.occupes, p.date);
  const rangs: { m: string; rang: number }[] = [];
  for (const m of maitresDuRituel(agenda, p.serviceIds)) {
    if (plagesBloquees(agenda.murs, agenda.branchId, p.date, m).some(([s, e]) => debut < e && fin > s)) continue;
    const siens = duJour.filter((a) => a.maitre === m && debut < a.debutMin + a.dureeMin && fin > a.debutMin);
    /* Jamais deux têtes lourdes chez Team, sauf un petit service (20 novembre 2026). */
    if (m === MAITRE_QUI_PARTAGE && siens.some((a) => bloqueLaVenue(m, p.lourde, a, fin - debut))) continue;
    rangs.push({ m, rang: siens.length === 0 ? 0 : m === MAITRE_QUI_PARTAGE ? 1 : 2 });
  }
  rangs.sort((a, b) => a.rang - b.rang);
  return rangs[0]?.m ?? null;
}

/** L'alerte de l'équipe : posé au-delà des fauteuils. */
const alerteDeLaMaisonPleine = (prenom: string, date: string, time: string): AlerteDeLAutomate => ({
  titre: 'Posé au-delà des fauteuils',
  corps: `${prenom || 'Une cliente'}, ${jourDitAvecAnnee(date)} à ${heureDite(time)} : la Maison est pleine à cette heure, à organiser`,
  url: '/trone/#/calendrier',
});

/** L'alerte de l'équipe : une demande pour aujourd'hui que rien ne tient (3 décembre 2026). */
const alerteDeLaDerniereMinute = (prenom: string, heure: string, pourquoi: string): AlerteDeLAutomate => ({
  titre: 'Dernière minute',
  corps: `${prenom || 'Une cliente'} veut venir aujourd’hui à ${heureDite(heure)} : ${pourquoi || 'rien ne tient'}. Opale lui propose les places les plus proches ; une place qui se libère ce soir est pour elle.`,
  url: '/trone/#/conversations',
});

/** SES RENDEZ-VOUS À VENIR, confirmés ou en attente, pour les fiches du numéro. */
async function lesRdvDOpale(sb: Sb, fiches: readonly FicheDuNumero[], aujourdhui: string): Promise<RdvDOpale[]> {
  const ids = fiches.map((f) => f.id);
  if (ids.length === 0) return [];
  const [{ data, error }, reportes] = await Promise.all([
    sb.from('appointments').select('id, data').in('data->>clientId', ids).gte('data->>date', aujourdhui).limit(30),
    /* À REPROGRAMMER (19 novembre 2026) : ses rendez-vous empêchés, même passés. */
    sb.from('appointments').select('id, data').in('data->>clientId', ids).eq('data->>status', 'annulé').limit(30),
  ]);
  if (error) { dis('opale · rendez-vous illisibles', { motif: error.message.slice(0, 120) }); return []; }
  const vivants = ((data ?? []) as Ligne[]).filter((l) => l.data && ['confirmé', 'en attente'].includes(String(l.data.status ?? '')));
  const aReprogrammer = ((reportes.data ?? []) as Ligne[]).filter((l) => l.data && estAReprogrammer(l.data));
  return [...vivants, ...aReprogrammer]
    .map((l) => ({
      id: l.id, date: String(l.data!.date), ...(typeof l.data!.time === 'string' && l.data!.time ? { time: String(l.data!.time) } : {}),
      gestes: Array.isArray(l.data!.serviceIds) ? (l.data!.serviceIds as unknown[]).map(String) : [],
      statut: estAReprogrammer(l.data) ? 'à reprogrammer (sa place est libérée, il attend sa nouvelle date)' : String(l.data!.status), pour: String(l.data!.clientId ?? ''),
      /* Chez elle (8 décembre 2026, « Maison MND at your home ») : le lieu, pour qu'Opale le dise et ne donne pas l'adresse de la Maison. */
      ...(ditLeLieu(l.data) ? { lieu: ditLeLieu(l.data) } : {}),
    }))
    .sort((a, b) => `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`)).slice(0, 8);
}

/** A-T-ELLE UN RENDEZ-VOUS PRIS OU UNE SÉANCE FAITE ? (17 novembre 2026)
    Les fiches du numéro : elle, et les enfants de son foyer. La dernière
    venue honorée vient de `fiches_du_numero` ; les rendez-vous confirmés à
    venir se lisent ici, et la règle ⟨rendez-vous-pris⟩ juge (une suggestion
    de la Maison sans son oui ne compte pas). Illisible : non, la porte
    reste fermée. */
async function aUnRendezVousOuUneSeanceWa(sb: Sb, fiches: readonly FicheDuNumero[], aujourdhui: string): Promise<boolean> {
  const venues: RendezVousLu[] = fiches.filter((f) => !!f.derniereVenue).map((f) => ({ status: 'honoré', date: f.derniereVenue!.date }));
  if (aUnRendezVousPrisOuUneSeanceFaite(venues, aujourdhui)) return true;
  const ids = fiches.map((f) => f.id);
  if (ids.length === 0) return false;
  const { data, error } = await sb.from('appointments').select('id, data').in('data->>clientId', ids)
    .eq('data->>status', 'confirmé').gte('data->>date', aujourdhui).limit(40);
  if (error) { dis('opale · rendez-vous pris illisibles', { motif: error.message.slice(0, 120) }); return false; }
  return aUnRendezVousPrisOuUneSeanceFaite(((data ?? []) as Ligne[]).map((l) => (l.data ?? {}) as RendezVousLu), aujourdhui);
}

/** LE CATALOGUE DIT À OPALE : ce qui se réserve en ligne, en français d'abord,
    sa durée, et son prix comme le site le dit (un prix, ou de… à… selon les
    locks ou la longueur ; la consultation d'abord pour une création ou une
    réparation). Chaque montant dit entre dans les montants permis. */
function catalogueDOpale(vue: AgendaDuTour, permis: Set<number>): string[] {
  const lignes: string[] = [];
  const longueurs = ['court', 'mi-long', 'long'] as const;
  for (const p of vue.prestations) {
    if (!p.reservable) continue;
    let prix = 'prix à la Maison';
    if (p.consultationAvant) prix = 'la consultation d’abord, puis un devis écrit';
    else if (!p.hidePrice && p.priceMode !== 'devis' && vue.prixDe && (vue.paliers ?? []).length > 0) {
      const vals: number[] = [];
      for (const pa of vue.paliers ?? []) for (const longueur of longueurs) {
        const v = vue.prixDe(p.id, { locks: pa.locks, longueur });
        if (v && v > 0) vals.push(v);
      }
      if (vals.length > 0) {
        for (const v of vals) permis.add(v);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const selon = [p.prixAuxLocks ? 'le nombre de locks' : '', p.prixALaLongueur ? 'la longueur' : ''].filter(Boolean).join(' et ');
        prix = min === max ? `${p.priceMode === 'variable' ? 'à partir de ' : ''}${prixDitWa(min)}` : `de ${prixDitWa(min)} à ${prixDitWa(max)}${selon ? ` selon ${selon}` : ''}`;
      }
    }
    const duree = p.durationMin && p.durationMin > 0 ? dureeDiteWa(p.durationMin) : '';
    lignes.push(`${p.id} · ${gesteDitEnFrancaisWa(p.name)}${duree ? ` · ${duree}` : ''} · ${prix}`);
  }
  return lignes;
}

/** L'OFFRE DU MOMENT, telle que la Maison l'a écrite (son titre, sa phrase,
    ses conditions), seulement celles qui courent aujourd'hui. */
// deno-lint-ignore no-explicit-any
function offresDOpale(brut: any, aujourdhui: string): string[] {
  if (!Array.isArray(brut)) return [];
  // deno-lint-ignore no-explicit-any
  return brut.filter((o: any) => o && o.active && (!o.du || o.du <= aujourdhui) && (!o.au || o.au >= aujourdhui) && o.code)
    // deno-lint-ignore no-explicit-any
    .slice(0, 3).map((o: any) => `${String(o.title ?? '').slice(0, 60)} (code ${String(o.code).slice(0, 20)}) : ${String(o.sub ?? '').slice(0, 160)} ${String(o.conditions ?? '').slice(0, 300)}`.trim());
}

/** LE COMPTE DU MOIS (`mnd_opale_compte`) : appels, jetons (entrée,
    sortie, cache relu, cache écrit), dollars au prix de la table unique
    (`compteDOpaleApres`, 1er décembre 2026). Une tentative ; un compte
    manqué n'arrête rien. */
// deno-lint-ignore no-explicit-any
async function compteDOpale(sb: Sb, usages: any[], ms: number): Promise<void> {
  if (usages.length === 0) return;
  try {
    const mois = instantACotonou(ms).iso.slice(0, 7);
    const { data } = await sb.from('documents').select('data').eq('key', CLE_DU_COMPTE_D_OPALE).maybeSingle();
    // deno-lint-ignore no-explicit-any
    const tout = (data as any)?.data;
    await sb.from('documents').upsert({ key: CLE_DU_COMPTE_D_OPALE, data: compteDOpaleApres(tout, mois, MODELE_D_OPALE, usages), updated_at: new Date().toISOString() }, { onConflict: 'key' });
  } catch (e) {
    dis('opale · compte non ecrit', { motif: String(e).slice(0, 120) });
  }
}

/** OPALE SE RETIRE-T-ELLE DE CE TOUR ? (1er décembre 2026, audit A8)
    `plafond` : sa dépense du mois atteint le plafond que la direction règle
    au livre des crédits ; `frein` : ses messages à ce numéro dans l'heure
    atteignent le frein (`mnd_opale.parHeure`). L'automate en réserve prend
    alors le tour. Un frein illisible ne retient rien (les 40 messages par
    24 heures tiennent toujours). */
// deno-lint-ignore no-explicit-any
async function opaleSeRetire(sb: Sb, numero: string, docs: Map<string, any>): Promise<'plafond' | 'frein' | null> {
  const ms = Date.now();
  const mois = instantACotonou(ms).iso.slice(0, 7);
  const p = opaleAuPlafond({ compte: docs.get(CLE_DU_COMPTE_D_OPALE), livre: docs.get('mnd_settings')?.livreDesCredits, mois });
  if (p.auPlafond) {
    dis('opale · plafond du mois', { depense: p.depenseUsd, plafond: p.plafondUsd });
    await laDirectionLeSaitUneFois(sb, docs, mois, p);
    return 'plafond';
  }
  const frein = freinDOpale(docs.get(CLE_D_OPALE));
  const { count, error } = await sb.from('messages_wa').select('id', { count: 'exact', head: true })
    .eq('data->>numero', numero).eq('data->>parQui', OPALE).gte('data->>quand', new Date(ms - HEURE_DU_FREIN_MS).toISOString());
  if (error) return null;
  if (opaleFreinee(count ?? 0, frein)) { dis('opale · frein du numero', { dansLHeure: count, frein }); return 'frein'; }
  return null;
}

/** LA DIRECTION LE SAIT, UNE FOIS DANS LE MOIS : la ligne
    `mnd_opale_plafond` garde le mois déjà dit ; seule l'écriture qui le
    change (à condition, la base départage deux tours au même instant) fait
    partir la notification. Une panne ne retient aucun tour. */
// deno-lint-ignore no-explicit-any
async function laDirectionLeSaitUneFois(sb: Sb, docs: Map<string, any>, mois: string, p: { depenseUsd: number; plafondUsd: number }): Promise<void> {
  try {
    const le = new Date().toISOString();
    await sb.from('documents').upsert({ key: CLE_DU_PLAFOND_D_OPALE, data: { mois: '' }, updated_at: le }, { onConflict: 'key', ignoreDuplicates: true });
    const { data, error } = await sb.from('documents').update({ data: { mois, le, depenseUsd: p.depenseUsd, plafondUsd: p.plafondUsd }, updated_at: le })
      .eq('key', CLE_DU_PLAFOND_D_OPALE).neq('data->>mois', mois).select('key');
    if (error || !Array.isArray(data) || data.length === 0) return;
    const mot = motDuPlafondDOpale({ ...p, mois, automate: reglageDeLAutomate(docs.get('mnd_auto_config')?.automateWa).mode });
    const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
    const cle = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    if (!base || !cle) return;
    const res = await fetch(`${base}/functions/v1/push-notify`, {
      method: 'POST', signal: AbortSignal.timeout(8_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cle}` },
      body: JSON.stringify({ mode: 'direction', title: mot.titre, body: mot.corps, url: ADRESSE_DU_PLAFOND_D_OPALE }),
    });
    dis('opale · plafond dit a la direction', { statut: res.status });
  } catch (e) {
    dis('opale · plafond non dit', { motif: String(e).slice(0, 120) });
  }
}

type IssueDOpale = { texte: string; silence: boolean; issue: IssueDuTourDOpale; plan: boolean; alerte?: AlerteDeLAutomate; posee?: string; deplace?: DeplacementAPoser; boutons?: { id: string; titre: string }[]; offre?: OffreDeBoutons | null; lien?: { titre: string; url: string; sansBouton: string } };

/* ══ « J'AI TERMINÉ MON RDV » — 6 novembre 2026 (Terminer et régler, la
   porte du WhatsApp de la Maison). « Quand le client finit son rendez-vous,
   il peut aller sur le WhatsApp du Trône qui a confirmé son rendez-vous,
   écrire "j'ai terminé mon RDV", et il reçoit automatiquement le lien de
   paiement » (Yéman). La phrase se reconnaît ici (règle recopiée de
   src/shared/terminer-et-regler-pur.ts, douze lunes R8) ; le rituel du jour
   se retrouve par les fiches de CE numéro (un foyer : un seul lien) ; la
   fonction `terminer-et-regler` juge la porte, pose la marque et le lien,
   prévient le personnel ; la Maison répond avec le montant et le lien. Sans
   rendez-vous du jour à ce numéro, elle demande le code : aucun lien de
   règlement ne part au hasard, et la main passe à l'équipe. */

/* ⟨j-ai-termine⟩ */
/* LA PORTE DU WHATSAPP DE LA MAISON : « J'ai terminé mon RDV », en phrase
   libre. La Maison reconnaît la phrase, retrouve le rituel du jour par le
   numéro (la voix du numéro, jamais une fiche d'enfant) et répond avec le
   montant et le lien de règlement. Sans rendez-vous du jour à ce numéro,
   aucun lien de règlement ne part : si le message NOMME le rendez-vous (la
   séance, le rituel, le lien de paiement, son code), elle demande le code ;
   sinon (« c'est fini », « fini », « je veux régler ») ce n'est pas à elle de
   répondre, et la conversation suit son cours ordinaire. */

const motsDuMessageDeFin = (texte: unknown): string =>
  String(texte ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();

/* LE MESSAGE ENTIER, ET RIEN D'AUTRE — 6 novembre 2026, relecture. La première
   règle cherchait « j'ai fini » QUELQUE PART dans la phrase : « J'ai fini mon
   travail, j'arrive », « c'est fini la pluie, je viens », « j'ai fini mes
   courses » passaient pour une déclaration, et une cliente en retard, son
   rendez-vous déjà commencé, aurait reçu un lien de règlement. Une
   déclaration, c'est le message ENTIER, saluts et politesse retirés, qui
   tient dans une forme FERMÉE. Dans le doute : ce n'en est pas une, et la
   conversation suit son cours ordinaire. */

/** Les saluts et la politesse : retirés avant de juger, où qu'ils soient. */
const POLITESSE_DU_MESSAGE_DE_FIN = /\b(?:merci beaucoup|s il vous plait|bonne journee|bonne soiree|a bientot|bonjour|bonsoir|coucou|salut|cc|merci|svp|stp|madame|mme)\b/g;
/** L'adresse à la Maison (« Bonjour Maison MND, j'ai terminé ») : retirée elle
    aussi, mais APRÈS le garde du trajet (« je suis à la Maison MND » reste un trajet). */
const ADRESSE_A_LA_MAISON_DE_LA_FIN = /\b(?:la )?maison mnd\b/g;
/** Un mot de mouvement ou d'attente, « à la maison », « chez moi » : elle
    parle d'un trajet, d'un retard, d'autre chose. Jamais une déclaration. */
const MOUVEMENT_OU_ATTENTE_DE_LA_FIN = /\b(?:arrive|arrives|arrivee|arriver|arrivons|route|chemin|viens|vient|venir|venons|viendrai|retard|bientot|minute|minutes|min|attends|attend|attendez|a la maison|chez moi)\b/;
/** Ce qu'elle a fini, dans une liste fermée : « mon rdv », « ma séance », « le
    soin », « mes locks ». Pas « le shampoing » : « j'ai fini le shampoing »,
    c'est un flacon vide. */
const COMPLEMENT_DE_LA_FIN = '(?:mon|ma|mes|le|la|notre|nos) (?:rdv|rendez vous|seance|rituel|coiffure|soin|soins|tete|locks|reprise|resserrage)';
/** (a) Elle a fini : « j'ai terminé », « on a fini », « c'est fini », « ça y est j'ai fini », avec ou sans ce complément (« d'aujourd'hui »). */
const ELLE_A_FINI = `(?:j ai|jai|on a|nous avons|c est|cest|ca y est(?: j ai| jai)?) (?:termine|terminee|termines|terminees|fini|finie|finis|finies)(?: ${COMPLEMENT_DE_LA_FIN}(?: d aujourd hui)?)?`;
/** (b) En peu de mots : « terminé », « rdv terminé », « séance finie ». Et
    l'infinitif (16 décembre 2026) : « Terminer », écrit seul à 22 h 41 sur
    un numéro d'essai, n'était pas reconnu ; Opale l'a lu comme rien. */
const FIN_EN_PEU_DE_MOTS = '(?:(?:(?:mon|ma|le|la|notre) )?(?:rdv|rendez vous|seance|rituel|coiffure|soin) )?(?:est )?(?:termine|terminee|terminer|fini|finie|finir)';
/** (c) Elle veut régler : « je veux régler », « je voudrais payer », « le lien
    de paiement », avec ou sans ce complément (« d'aujourd'hui »). « Je paie »,
    « je vais payer », « je peux payer », « je règle » ne valent QUE suivis de
    ce complément (« je paie ma séance ») : nus, ils répondent aussi bien à une
    relance, à une question, à tout autre chose. */
const ELLE_VEUT_REGLER = `(?:(?:je (?:veux|voudrais|souhaite) (?:regler|payer)|(?:le )?lien de paiement)(?: ${COMPLEMENT_DE_LA_FIN}(?: d aujourd hui)?)?|(?:je (?:peux|vais) (?:regler|payer)|je regle|je paie|je paye) ${COMPLEMENT_DE_LA_FIN}(?: d aujourd hui)?)`;
/** Un mot de liaison, en tête seulement : « oui », « voilà », « ok », « c'est bon », « bien ». */
const LIAISON_EN_TETE_DE_LA_FIN = '(?:oui|voila|ok|c est bon|cest bon|bien)';
/** Une de ces formes, ou deux ou trois à la suite (« j'ai terminé, je veux régler »), du premier mot au dernier. */
const UNE_DECLARATION_DE_FIN = new RegExp(`^(?:${LIAISON_EN_TETE_DE_LA_FIN} ){0,2}(?:${ELLE_A_FINI}|${FIN_EN_PEU_DE_MOTS}|${ELLE_VEUT_REGLER})(?: (?:${ELLE_A_FINI}|${FIN_EN_PEU_DE_MOTS}|${ELLE_VEUT_REGLER})){0,2}$`);

/** « Je viens de terminer », « on vient de finir » : la même chose que « j'ai
    terminé » (et « viens » n'y dit aucun trajet). */
const vientDeFinirDeLaFin = (t: string): string => t
  .replace(/\bje viens de (terminer|finir)\b/g, (_m, v: string) => `j ai ${v === 'finir' ? 'fini' : 'termine'}`)
  .replace(/\bon vient de (terminer|finir)\b/g, (_m, v: string) => `on a ${v === 'finir' ? 'fini' : 'termine'}`)
  .replace(/\bnous venons de (terminer|finir)\b/g, (_m, v: string) => `nous avons ${v === 'finir' ? 'fini' : 'termine'}`);

/** Le message, saluts et politesse retirés, et le code de confirmation qu'elle a pu y écrire. */
function coeurDuMessageDeFin(texte: unknown): string {
  let t = motsDuMessageDeFin(texte);
  const code = codeDansLeMessage(texte);
  if (code) t = ` ${t} `.replace(` mnd ${code.slice(4).toLowerCase()} `, ' ').replace(` mnd${code.slice(4).toLowerCase()} `, ' ');
  return vientDeFinirDeLaFin(t.replace(POLITESSE_DU_MESSAGE_DE_FIN, ' ').replace(/ +/g, ' ').trim());
}

/** Elle parle d'autre chose que de la fin de son rituel : un trajet, un retard, sa maison. */
export const ditAutreChoseQueLaFin = (texte: unknown): boolean => MOUVEMENT_OU_ATTENTE_DE_LA_FIN.test(coeurDuMessageDeFin(texte));

/** « J'AI TERMINÉ », EN PHRASE LIBRE : la casse, les accents et la
    ponctuation ne comptent pas. Jamais une question (un « ? » dans son
    texte), jamais un message qui parle de venir ou d'attendre, jamais une
    phrase qui dit autre chose en plus : le message entier tient dans une
    forme fermée, ou ce n'est pas une déclaration. */
export function ditQuElleATermine(texte: unknown): boolean {
  const brut = String(texte ?? '');
  if (/[?？]/.test(brut)) return false;
  const t = coeurDuMessageDeFin(brut);
  if (!t) return false;
  if (MOUVEMENT_OU_ATTENTE_DE_LA_FIN.test(t)) return false;
  return UNE_DECLARATION_DE_FIN.test(t.replace(ADRESSE_A_LA_MAISON_DE_LA_FIN, ' ').replace(/ +/g, ' ').trim());
}

/** ELLE NOMME SON RENDEZ-VOUS : le rendez-vous, la séance, le rituel, le lien
    de paiement, ou son code de confirmation. Sans rendez-vous du jour à ce
    numéro, c'est la seule déclaration à laquelle la Maison répond elle-même
    (elle demande le code) ; « c'est fini », « fini », « j'ai fini » tout
    courts peuvent parler de n'importe quoi, et restent à la conversation. */
const NOM_DU_RENDEZ_VOUS_DE_LA_FIN = /\b(?:rdv|rendez vous|seance|rituel|lien de paiement)\b/;
export const nommeSonRendezVous = (texte: unknown): boolean =>
  NOM_DU_RENDEZ_VOUS_DE_LA_FIN.test(motsDuMessageDeFin(texte)) || codeDansLeMessage(texte) !== null;

/** Un code de confirmation écrit dans un message (« MND-7K3Q », « mnd 7k3q »),
    ou null. Sans tiret, quatre lettres minuscules sans chiffre sont un mot
    (« la Maison MND dans dix minutes »), pas un code. */
export function codeDansLeMessage(texte: unknown): string | null {
  const m = /\bmnd(-| ?)([abcdefghjklmnpqrstuvwxyz23456789]{4})\b/i.exec(String(texte ?? ''));
  if (!m) return null;
  const signes = m[2];
  if (m[1] !== '-' && !/\d/.test(signes) && signes !== signes.toUpperCase()) return null;
  return `MND-${signes.toUpperCase()}`;
}

/** La page du site où le code et les quatre chiffres retrouvent le rendez-vous. */
export const PAGE_POUR_RETROUVER_SON_RDV = 'https://maisonmnd.com/mon-rendez-vous/';

/** Ce que la Maison sait au moment de répondre (rendu par la fonction terminer-et-regler). */
export type ReponseALaFin =
  | { etat: 'a-regler'; resteXof: number | null; adresse: string; rituel?: string }
  | { etat: 'deja-regle' | 'rien-a-regler' | 'clos' | 'comptoir' | 'sans-rdv' }
  | { etat: 'avant-l-heure'; heure?: string };

const francsDuMessageDeFin = (xof: number): string => `${String(Math.round(xof)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
const heureDuMessageDeFin = (hhmm: unknown): string => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ''));
  return m ? (m[2] === '00' ? `${Number(m[1])} h` : `${Number(m[1])} h ${m[2]}`) : '';
};

/** LES MOTS DE LA MAISON, sur WhatsApp. `appel` : la civilité de la fiche et
    le prénom quand la fiche la dit, le prénom seul sinon, rien si la Maison
    ne la connaît pas. Jamais de numéro de pièce, jamais de tiret long.

    « VOICI VOTRE LIEN DE PAIEMENT » — 2 décembre 2026 (Yéman : « il faut lui
    annoncer que voici le lien de paiement à la fin du RDV » ; maquette « Le
    chemin du règlement », validée). La réponse à « J'ai terminé » s'ouvre sur
    ces mots. `sansAdresse` : le lien part sur le bouton « Régler » du message
    (`BOUTON_DU_LIEN_DE_PAIEMENT`), le texte ne le recopie pas ; sans bouton,
    l'adresse suit, et c'est le lien qu'elle touche. */
export const BOUTON_DU_LIEN_DE_PAIEMENT = 'Régler';
export function motDeLaMaisonALaFin(o: { appel?: string; code?: string | null; sansAdresse?: boolean } & ReponseALaFin): string {
  const appel = String(o.appel ?? '').trim();
  const merci = appel ? `Merci ${appel}, c'est noté.` : `Merci, c'est noté.`;
  const aElle = appel ? `${appel}, ` : '';
  const debut = (s: string) => (appel ? `${aElle}${s}` : `${s.charAt(0).toUpperCase()}${s.slice(1)}`);
  if (o.etat === 'a-regler') {
    const rituel = String(o.rituel ?? '').trim();
    const montant = o.resteXof !== null && o.resteXof > 0
      ? ` : ${francsDuMessageDeFin(o.resteXof)} pour votre rituel d'aujourd'hui${rituel ? ` (${rituel})` : ''}.`
      : `. Votre montant s'affiche sur la page.`;
    const geste = o.sansAdresse ? `Touchez « ${BOUTON_DU_LIEN_DE_PAIEMENT} »` : 'Touchez le lien';
    const corps = `Voici votre lien de paiement${appel ? `, ${appel}` : ''}${montant} ${geste}, puis choisissez MTN, Moov, Celtiis ou la carte.`;
    return o.sansAdresse ? corps : `${corps}\n${o.adresse}`;
  }
  if (o.etat === 'deja-regle') return debut(`votre rituel d'aujourd'hui est déjà réglé. Merci, et à très bientôt à la Maison MND.`);
  if (o.etat === 'rien-a-regler') return debut(`il n'y a rien à régler pour votre rituel d'aujourd'hui. Merci, et à très bientôt à la Maison MND.`);
  if (o.etat === 'clos') return debut(`votre rituel d'aujourd'hui est déjà clos à la Maison. Pour toute question, l'équipe vous répond ici.`);
  if (o.etat === 'comptoir') return `${merci} Pour votre règlement, l'équipe vous attend au comptoir.`;
  if (o.etat === 'avant-l-heure') {
    const heure = heureDuMessageDeFin(o.heure);
    return debut(`votre rituel est prévu aujourd'hui${heure ? ` à ${heure}` : ''}. Quand l'équipe aura fini, écrivez-nous « J'ai terminé » : votre lien de paiement arrivera aussitôt.`);
  }
  const lien = o.code ? `${PAGE_POUR_RETROUVER_SON_RDV}?code=${o.code}` : PAGE_POUR_RETROUVER_SON_RDV;
  return `Merci de votre message. Nous ne trouvons pas de rendez-vous d'aujourd'hui à ce numéro. Avec votre code de confirmation (MND suivi de quatre signes, dans le message de la Maison) et les 4 derniers chiffres du numéro auquel la Maison vous a confirmé, retrouvez votre rendez-vous ici :\n${lien}\nL'équipe est prévenue et vous répond aussi.`;
}
/* ⟨/j-ai-termine⟩ */

/** La réponse de la Maison à « j'ai terminé », ou null : la phrase n'en est
    pas une, la fonction ne répond pas, ou le cas n'est pas des siens (la
    conversation suit alors son cours ordinaire). `appel` : la voix du numéro,
    jamais un enfant. */
async function reponseALaFinDuRituel(
  sb: Sb, x: { texte: string; fiches: readonly FicheDuNumero[]; aujourdhui: string; appel: string },
): Promise<{ texte: string; sansRdv: boolean; lien?: { titre: string; url: string; sansBouton: string } } | null> {
  if (!ditQuElleATermine(x.texte)) return null;
  /* SANS RENDEZ-VOUS DU JOUR À CE NUMÉRO : la Maison ne demande le code que
     si le message NOMME le rendez-vous (la séance, le rituel, le lien de
     paiement, son code). « C'est fini », « fini », « j'ai fini » tout courts
     parlent peut-être d'autre chose : null, et Opale répond comme d'habitude. */
  const sansRdv = (): { texte: string; sansRdv: boolean } | null => (nommeSonRendezVous(x.texte)
    ? { texte: motDeLaMaisonALaFin({ etat: 'sans-rdv', code: codeDansLeMessage(x.texte) }), sansRdv: true }
    : null);
  const ids = x.fiches.map((f) => f.id);
  let rdvIds: string[] = [];
  if (ids.length > 0) {
    const { data, error } = await sb.from('appointments').select('id, data').in('data->>clientId', ids).eq('data->>date', x.aujourdhui).limit(12);
    if (error) { dis('fin du rituel · rendez-vous illisibles', { motif: error.message.slice(0, 120) }); return null; }
    /* Confirmé, ou honoré par l'équipe (sa pièce peut encore devoir) : rien d'autre n'est « du jour ». */
    rdvIds = ((data ?? []) as Ligne[]).filter((l) => l.data && ['confirmé', 'honoré'].includes(String(l.data.status ?? ''))).map((l) => l.id);
  }
  if (rdvIds.length === 0) return sansRdv();
  const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
  const cle = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  if (!base || !cle) return null;
  try {
    const res = await fetch(`${base}/functions/v1/terminer-et-regler`, {
      method: 'POST', signal: AbortSignal.timeout(20_000),
      headers: { authorization: `Bearer ${cle}`, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'terminer', porte: 'whatsapp', rdvIds }),
    });
    // deno-lint-ignore no-explicit-any
    const r: any = await res.json().catch(() => null);
    if (!r || r.ok !== true) { dis('fin du rituel · la fonction ne repond pas', { statut: res.status }); return null; }
    const etat = String(r.etat ?? '');
    if (etat === 'a-regler' && typeof r.adresse === 'string' && r.adresse.startsWith('https://')) {
      const reste = Number(r.resteXof);
      /* « VOICI VOTRE LIEN DE PAIEMENT » (2 décembre 2026) : le lien part sur le
         bouton « Régler » ; `sansBouton` est le même mot avec l'adresse, si Meta
         refusait le bouton. */
      const fin = { appel: x.appel, etat: 'a-regler' as const, resteXof: r.resteXof !== null && Number.isFinite(reste) && reste > 0 ? reste : null, adresse: r.adresse };
      return {
        texte: motDeLaMaisonALaFin({ ...fin, sansAdresse: true }), sansRdv: false,
        lien: { titre: BOUTON_DU_LIEN_DE_PAIEMENT, url: r.adresse, sansBouton: motDeLaMaisonALaFin(fin) },
      };
    }
    if (etat === 'avant-l-heure') return { texte: motDeLaMaisonALaFin({ appel: x.appel, etat: 'avant-l-heure', ...(typeof r.heure === 'string' ? { heure: r.heure } : {}) }), sansRdv: false };
    if (etat === 'deja-regle' || etat === 'rien-a-regler' || etat === 'clos' || etat === 'comptoir') return { texte: motDeLaMaisonALaFin({ appel: x.appel, etat }), sansRdv: false };
    if (etat === 'sans-rdv') return sansRdv();
    return null;
  } catch (e) {
    dis('fin du rituel · appel en echec', { motif: String((e as Error)?.message ?? e).slice(0, 120) });
    return null;
  }
}

/** Les liens que donne Opale : le site de la Maison. Celui de la
    consultation s'en déduit (`lienDeLaConsultation`), jamais écrit à part. */
const LIENS_D_OPALE = { catalogue: 'https://maisonmnd.com/reserver/?besoin=entretien', creation: 'https://maisonmnd.com/reserver/?besoin=creation', reparation: 'https://maisonmnd.com/reserver/?besoin=reparation' };

/** LE PLAN APRÈS LA RÉSERVATION (1er décembre 2026) : ce que dit le mot posé
    par le code au toucher d'une place, et ce que le résultat de l'outil dit
    à Opale, quand la réservation emporte le plan (qui ne connaît pas encore
    la Maison). Les mots sont ceux du parcours à boutons. */
const PLAN_QUI_SUIT = 'Le plan pour venir à la Maison suit ce message.';
const CONSIGNE_DU_PLAN_QUI_SUIT = 'Elle ne connaît pas encore la Maison : le plan pour venir et la Maison sur Google Maps partent juste après ton message. Dis-le-lui en quelques mots, sans les décrire.';

async function unTourDOpale(
  // deno-lint-ignore no-explicit-any
  sb: Sb, o: Appel, docs: Map<string, any>, reglage: ReglageDeLAutomate, maison: { nom: string; itineraire: string; carte: string }, essai: number,
): Promise<Reponse | 'rejoue'> {
  const debut = Date.now();
  const ms = debut;

  /* ① L'ÉTAT DU FIL ET LA MAIN DE L'ÉQUIPE. */
  const { data: lignesDuFil, error: errFil } = await sb.from('fils_automate').select('id, data')
    .in('id', [`fil-${o.numero}`, `main-${o.numero}`]);
  if (errFil) { dis('opale · fils_automate illisible', { motif: errFil.message.slice(0, 120) }); return { pris: false }; }
  const brutDuFil = ((lignesDuFil ?? []) as Ligne[]).find((l) => l.id === `fil-${o.numero}`)?.data;
  const fil = etatLuWa(brutDuFil, o.numero, ms);
  const versionLue = Number(brutDuFil?.version ?? 0) || 0;
  const main = (((lignesDuFil ?? []) as Ligne[]).find((l) => l.id === `main-${o.numero}`)?.data ?? null) as MainDuFil | null;
  if (pauseActive(main, ms)) { dis('opale · l equipe a la main'); return { pris: false }; }
  /* LA MAIN PASSÉE N'ÉTEINT PAS « J'AI TERMINÉ » (7 novembre 2026, essai de
     Yéman : un « Terminé » à 7 h 20 fit passer la main, « Bonjour » à 8 h 19
     resta sans réponse, et la phrase de 9 h n'aurait pas eu son lien). Main
     passée, le tour ne parle QUE pour cette phrase ; la pause d'une personne
     qui a pris le fil (`pauseActive`, plus haut) tient toujours. */
  const laMainEstPassee = !!fil && etapeCourante(fil, main, ms, reglage.pauseHeures) === 'main' && !o.reprise;
  if (o.relance && laMainEstPassee) return { pris: false };
  if (o.repriseDeLaMain && !laMainEstPassee) return { pris: false };

  /* ② LE TOUR : une rafale, un seul tour ; le bouton « Changer l'heure » de
     Perle fait le sien ; une reprise prend ce qui attend depuis le dernier mot de la Maison ;
     une relance n'a aucun message neuf (18 novembre 2026). */
  let tour: TourDeLaCliente;
  let entrants: MessageEntrantDuTour[] = [];
  if (o.relance || o.repriseDeLaMain) {
    tour = { waIds: [], quand: String(fil?.dernierEntrantQuand ?? new Date(ms).toISOString()), texte: '', media: false };
  } else if (o.reprise) {
    entrants = (await litLesEntrants(sb, o.numero, ms - JOUR_WA + TOUR_PERIME_MS)) ?? [];
    const siens = entrants.filter((m) => o.waIds.includes(String(m.waId)));
    tour = tourDeLaCliente(siens, []);
    if (tour.waIds.length === 0) tour = { waIds: o.waIds, quand: siens[siens.length - 1]?.quand ?? new Date(ms).toISOString(), texte: '', media: true };
  } else {
    let lu = await leTourDuNumero(sb, o.numero, o.waIds, fil, ms);
    if (lu === 'pas-a-lui' && o.deplacer) {
      const e = await litLesEntrants(sb, o.numero, ms);
      lu = e ? tourDuBoutonDeDeplacer(e, o.waIds, fil?.traites ?? []) ?? 'pas-a-lui' : null;
    }
    if (lu === null || lu === 'pas-a-lui') return { pris: false };
    if (lu === 'traite' || lu === 'un-autre') { dis('opale · tour laisse a un autre appel', { pourquoi: lu }); return { pris: true }; }
    tour = lu;
    entrants = (await litLesEntrants(sb, o.numero, ms)) ?? [];
  }
  /* LA MAIN QUE PERSONNE NE PREND (18 novembre 2026, Mme H. : « une
     personne vous répond dans un instant » à 16 h 55, puis « ALORS? » et
     « Pas d'info sur les prix? » sans réponse jusqu'au lendemain). Passée
     depuis dix minutes, sans un mot de l'équipe depuis : Opale reprend.
     Une personne qui a PRIS la main au Trône (la pause, plus haut) tient. */
  let repriseDeLaMain: ContexteDOpale['reprise'];
  if (laMainEstPassee && !ditQuElleATermine(tour.texte)) {
    const filAvant = await leFilDOpale(sb, o.numero, ms);
    const passeeLe = String(fil?.mainPasseeLe ?? fil?.majLe ?? '');
    /* LA DERNIÈRE MINUTE (3 décembre 2026) : une demande du jour même se reprend après cinq minutes. */
    const jourMeme = String((fil as { opale?: EtatDOpale } | null)?.opale?.derniereMinuteLe ?? '') === jourDeCotonou(ms) || !!o.repriseDeLaMain;
    if (!filAvant || !laMainNEstPasPrise({ mainPasseeLe: passeeLe, fil: filAvant, maintenantMs: ms, jourMeme })) {
      dis('opale · la main est passee, pas encore rendue');
      return { pris: false };
    }
    const motif = String(fil?.motifMain ?? 'question');
    repriseDeLaMain = { passeeLe, motif: motifDitDOpale(motif), resteALEquipe: MOTIFS_QUI_RESTENT_A_L_EQUIPE.includes(motif) };
    dis('opale · personne n a pris la main : Opale reprend', { motif });
  }

  /* ③ LES FICHES, SON PLAFOND. */
  const fiches = await lesFichesDuNumero(sb, o.numero);
  if (!fiches) return { pris: false };
  const depuis24 = new Date(ms - JOUR_WA).toISOString();
  const { count: dits } = await sb.from('messages_wa').select('id', { count: 'exact', head: true })
    .eq('data->>numero', o.numero).eq('data->>parQui', OPALE).gte('data->>quand', depuis24);
  const titulaire = titulaireDuNumero(fiches, instantACotonou(ms).iso) ?? fiches.find((f) => f.parPhone) ?? fiches[0];
  /* LA VOIX DU NUMÉRO (4 novembre 2026) : jamais une fiche d'enfant. Elle
     signe la trace, nomme l'alerte, et Opale parle au parent. Illisible :
     l'adulte seul (`titulaireDuNumero`), sinon personne. */
  const voixDuNumero = await laVoixDuFil(o.numero, fiches.map((f) => f.id), lecteurDeLaVoix(sb), instantACotonou(ms).iso);
  const adulteDuNumero = titulaireDuNumero(fiches, instantACotonou(ms).iso);
  const ficheQuiParle = voixDuNumero ? voixDuNumero.fiche : adulteDuNumero ? { id: adulteDuNumero.id, name: adulteDuNumero.nom } : undefined;
  const prenomPourAlerte = prenomDuNomWa(ficheQuiParle?.name) || '';
  if ((dits ?? 0) >= MESSAGES_D_OPALE_PAR_JOUR) {
    dis('opale · plafond du numero');
    return { pris: false };
  }

  /* ③ bis LA VOIE RAPIDE DE « J'AI TERMINÉ » (16 décembre 2026) : « Les
     triggers du lien de paiement prennent trop de temps avant d'arriver sur
     le WhatsApp de la cliente » (Yéman). Le 16 décembre à 19 h 36, 25 s :
     l'attente de la rafale (2,5 s), puis l'agenda, le catalogue, les places
     et les photos lus pendant douze secondes AVANT de reconnaître la phrase,
     puis terminer-et-regler (5 s) à la suite. Désormais, une déclaration
     n'attend pas la rafale, et la fonction est appelée DÈS les fiches lues,
     pendant que le reste se lit ; sa réponse est attendue au ⑥ bis, à la
     même place qu'avant. La règle ne change pas : même phrase, mêmes
     fiches, même appel. */
  const aujourdhui = instantACotonou(ms).iso;
  const declaration = !o.reprise && !o.deplacer && ditQuElleATermine(tour.texte);
  const voixTot = voixDuNumero?.fiche;
  const appelDeLaVoix = voixTot
    ? (voixTot.civilite ? appelDe({ name: voixTot.name, civilite: voixTot.civilite, auMasculin: voixTot.auMasculin }) : prenomDUsage(voixTot))
    : adulteDuNumero ? (adulteDuNumero.civilite ? appelDe({ name: adulteDuNumero.nom, prenomUsage: adulteDuNumero.prenomUsage, civilite: adulteDuNumero.civilite, auMasculin: adulteDuNumero.auMasculin }) : prenomDeLaFicheWa(adulteDuNumero)) : '';
  const finEnRoute = declaration ? reponseALaFinDuRituel(sb, { texte: tour.texte, fiches, aujourdhui, appel: appelDeLaVoix }) : null;
  if (finEnRoute) dis('opale · voie rapide de la fin du rituel');

  /* ④ « EN TRAIN D'ÉCRIRE », l'attente de la rafale, et l'agenda pendant ce temps. */
  /* TOUTE LA FENÊTRE OÙ ELLE PROPOSE (18 novembre 2026) : ses places vont
     jusqu'à la borne du site (`horizonPour`) ; l'agenda lu doit aller aussi
     loin, sinon une journée hors de la lecture paraît vide. */
  const lecture = litLAgenda(sb, docs, titulaire?.branchId, aujourdhui, Math.max(reglage.horizonJours, joursDeLaFenetre(ms)));
  if (!o.reprise && essai === 0 && tour.waIds.length > 0 && !declaration) {
    await enTrainDEcrire(sb, o.jeton, o.phoneId, tour.waIds[tour.waIds.length - 1]);
    await attends(ATTENTE_DU_TOUR_MS);
    const apres = await leTourDuNumero(sb, o.numero, o.waIds, fil, Date.now());
    if (apres === 'un-autre' || apres === 'traite') { await lecture.catch(() => null); dis('opale · un message plus recent repondra', { pourquoi: apres }); return { pris: true }; }
    if (apres === null || (apres === 'pas-a-lui' && !o.deplacer)) { await lecture.catch(() => null); return { pris: false }; }
  }
  const agenda = await lecture;
  const vue = agenda ? agendaDuTourWa(agenda, ms, reglage.horizonJours) : null;
  const carte = lienMapsWa(agenda?.lignes.branche.data?.mapsUrl, maison.carte);

  /* ⑤ LE CONTEXTE, et ses photos (18 novembre 2026). */
  const photos = await lesPhotosDOpale(sb, o.numero, ms);
  const quandsDesPhotos = new Set(photos.map((p) => p.quand));
  const marqueLaPhoto = (m: MessageDuFilDOpale): MessageDuFilDOpale =>
    (m.sens === 'entrant' && m.type === 'image' && quandsDesPhotos.has(m.quand) ? { ...m, photoJointe: true } : m);
  const filLu = ((await leFilDOpale(sb, o.numero, ms)) ?? []).map(marqueLaPhoto);
  const rdvs = await lesRdvDOpale(sb, fiches, aujourdhui);
  /* L'AVIS SUR PHOTO (17 novembre 2026) : seulement avec un rendez-vous pris ou une séance faite. */
  const suivie = await aUnRendezVousOuUneSeanceWa(sb, fiches, aujourdhui);
  const permis = new Set<number>();
  const catalogue = vue ? catalogueDOpale(vue.agenda, permis) : [];
  const connus = new Set((vue?.agenda.prestations ?? []).filter((p) => p.reservable).map((p) => p.id));
  const nomsDesGestes = new Map((vue?.agenda.prestations ?? []).map((p) => [p.id, gesteDitEnFrancaisWa(p.name)]));
  const nomDe = (id: string): string => nomsDesGestes.get(id) ?? 'un geste';
  /* DEPUIS QUAND ? (23 décembre 2026) : les mêmes questions que sur /reserver/
     et Ma Couronne. Un lavage ou une reprise dans les gestes : l'outil attend
     ses réponses (`depuis_quand`) avant de proposer une place ; le détox se
     propose en mots, sans s'imposer (`detox` : oui l'ajoute aux gestes) ; plus
     de huit semaines de repousse, la ligne du catalogue rejoint le rendez-vous
     À LA POSE (jamais dans les gestes jugés : zéro minute, elle ne change pas
     la place). La cliente ne lit jamais « supplément ». */
  const gesteNomme = (id: string): GesteNomme => ({ id, name: vue?.agenda.prestations.find((p) => p.id === id)?.name ?? '' });
  const prixDeLaRepousse = (): number => {
    const v = vue?.agenda.prixDe ? vue.agenda.prixDe(SUPPLEMENT_REPRISE_ID, {}) : 0;
    return v && v > 0 ? v : SUPPLEMENT_REPRISE_XOF;
  };
  /** Le prix de chaque reprise ainsi majoré entre dans les montants permis :
      Opale dit à la cliente « la reprise à 30 000 F », pas « 20 000 F plus
      10 000 F ». La tête de sa fiche, ou ses locks et sa longueur dits. */
  // deno-lint-ignore no-explicit-any
  const permetsLaRepriseMajoree = (ids: string[], e: any): void => {
    const enPlus = prixDeLaRepousse();
    const idFiche = typeof e?.pour === 'string' ? e.pour : typeof e?.fiche === 'string' ? e.fiche : '';
    const f = idFiche && idFiche !== 'nouvelle' ? ficheDe(idFiche) : undefined;
    const locks = Number(e?.locks) > 0 ? Math.round(Number(e.locks)) : f?.tete?.locks;
    const longueur = e?.longueur === 'court' || e?.longueur === 'mi-long' || e?.longueur === 'long' ? e.longueur : f?.tete?.longueur;
    const tete: TeteDuPrix = { ...(f?.tete ?? {}), ...(locks ? { locks } : {}), ...(longueur ? { longueur } : {}) };
    for (const id of ids) {
      if (!estUneReprise(gesteNomme(id))) continue;
      const fixe = f?.prixFixes?.[id];
      const v = fixe && fixe > 0 ? fixe : vue?.agenda.prixDe ? vue.agenda.prixDe(id, tete) : 0;
      if (v && v > 0) permis.add(v + enPlus);
    }
  };
  // deno-lint-ignore no-explicit-any
  const tempsDOpale = (ids: string[], e: any): { ok: true; gestes: string[]; temps?: TempsDeLaVenue } | { ok: false; consigne: string } => {
    const questions = questionsAPoser(ids.map(gesteNomme));
    if (!questions.lavage && !questions.reprise) return { ok: true, gestes: ids };
    const dit = lectureDuDepuisQuand(e?.depuis_quand);
    const manque = questionsEnMots(questions, dit);
    if (manque.length > 0) {
      return { ok: false, consigne: `Avant de proposer une place, demande-lui dans ce message, simplement, en une ou deux phrases : ${manque.join(' ; ')}. Puis rappelle cet outil avec \`depuis_quand\` (lavage : moins-de-6, plus-de-6, ne-sait-plus ; residus : oui, non, ne-sait-pas ; reprise : moins-de-6, 6-a-8, plus-de-8, ne-sait-plus).` };
    }
    const gestes = [...ids];
    const detox = detoxAProposer((vue?.agenda.prestations ?? []).filter((p) => p.reservable));
    let detoxPris = gestes.some((id) => estUnDetox(gesteNomme(id)));
    if (questions.lavage && detoxConseille(dit) && detox && !detoxPris) {
      if (dit.detox === undefined) {
        const prixDetox = vue?.agenda.prixDe ? vue.agenda.prixDe(detox.id, {}) : 0;
        if (prixDetox && prixDetox > 0) permis.add(prixDetox);
        return { ok: false, consigne: `Un détox est conseillé (plus de ${SEMAINES_AVANT_LE_DETOX} semaines sans lavage, ou des résidus) : la Maison purifie avant de laver. Propose-le-lui dans ce message, sans l'imposer : ${nomDe(detox.id)}${prixDetox && prixDetox > 0 ? `, ${prixDitWa(prixDetox)}` : ''}${detox.durationMin ? `, ${dureeDiteWa(detox.durationMin)} de plus` : ''}. Puis rappelle cet outil avec \`depuis_quand.detox\` : « oui » si elle l'ajoute, « non » sinon.` };
      }
      if (dit.detox === 'oui') { gestes.push(detox.id); detoxPris = true; }
    }
    const majore = majorationDeLaReprise(questions.reprise, dit) && (vue?.agenda.prestations ?? []).some((p) => p.id === SUPPLEMENT_REPRISE_ID);
    if (majore) { permis.add(prixDeLaRepousse()); permetsLaRepriseMajoree(ids, e); }
    return { ok: true, gestes, temps: { dit, majore, lignes: ceQuElleADit({ questions, dit, detoxPris, majore }) } };
  };
  /** Le mot de la repousse pour Opale : le prix de la reprise monte, la raison se dit, jamais « supplément ». */
  const motDeLaRepousse = (temps?: TempsDeLaVenue): string =>
    temps?.majore ? ` La reprise coûte ${prixDitWa(prixDeLaRepousse())} de plus (plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines de repousse, les racines demandent plus de travail) : dis-le-lui avec le prix de la reprise ainsi majoré, jamais le mot « supplément ».` : '';
  const semaine = (docs.get('mnd_settings')?.hours ?? []) as HeureDeLaSemaine[];
  const exceptions = (docs.get('mnd_horaires_exceptions') ?? []) as ExceptionDHoraire[];
  const reouverture = prochaineOuvertureDite(ms, Array.isArray(semaine) ? semaine : [], Array.isArray(exceptions) ? exceptions : []);
  const connaitLeLieu = fiches.some((f) => !!f.derniereVenue) || !!fil?.planEnvoyeLe || filLu.some((m) => m.sens === 'sortant' && LIEU_DEJA_DIT.test(m.texte));
  const etatDOpale = ((fil as (EtatDuFil & { opale?: EtatDOpale }) | null)?.opale ?? {}) as EtatDOpale;
  const nouveaux: MessageDuFilDOpale[] = entrants.filter((m) => tour.waIds.includes(String(m.waId)))
    .sort((a, b) => String(a.quand).localeCompare(String(b.quand)))
    .map((m): MessageDuFilDOpale => marqueLaPhoto({
      sens: 'entrant', texte: m.bouton?.texte ? `[elle touche « ${m.bouton.texte} »] ${m.texte ?? ''}`.trim() : String(m.texte ?? ''), quand: m.quand, ...(m.type ? { type: m.type } : {}),
      ...(m.type === 'audio' && texteDuVocal(m.transcription) ? { transcription: texteDuVocal(m.transcription) } : {}),
    }));
  if (o.deplacer) nouveaux.push({ sens: 'entrant', texte: `[elle a touché « Changer l’heure » pour le rendez-vous [${o.deplacer}]]`, quand: tour.quand });
  const aujourdhuiIso = aujourdhui;
  const fichesDOpale: FicheDOpale[] = fiches.map((f) => ({
    id: f.id,
    appel: f.civilite ? appelDe({ name: f.nom, prenomUsage: f.prenomUsage, civilite: f.civilite, auMasculin: f.auMasculin }) : '',
    prenom: prenomDeLaFicheWa(f),
    civiliteConnue: !!f.civilite,
    parPhone: f.parPhone,
    ...(f.parFamille ? { parFamille: true } : {}),
    ...(mineureWa(f.naissance, aujourdhuiIso) ? { mineure: true } : {}),
    ...(voixDuNumero?.muettes.includes(f.id) ? { numeroDuParent: true } : {}),
    ...(f.tete?.locks ? { locks: f.tete.locks } : {}),
    ...(f.tete?.longueur ? { longueur: f.tete.longueur } : {}),
    ...(f.derniereVenue ? { derniereVenue: { date: f.derniereVenue.date, gestes: f.derniereVenue.serviceIds } } : {}),
  }));
  /* QUI ÉCRIT SUR UN NUMÉRO D'ENFANT : le parent qui règle leur compte, sinon
     un parent sans fiche. Le juge refuse le prénom d'un enfant dans le salut. */
  const voixFiche = voixDuNumero?.fiche;
  const parentDOpale: ContexteDOpale['parent'] = voixDuNumero && voixDuNumero.muettes.length > 0 && (!voixFiche || voixDuNumero.payeur)
    ? voixFiche
      ? { ficheId: voixFiche.id, appel: voixFiche.civilite ? appelDe({ name: voixFiche.name, civilite: voixFiche.civilite, auMasculin: voixFiche.auMasculin }) : '', prenom: prenomDUsage(voixFiche) }
      : { ...(voixDuNumero.nom ? { nom: voixDuNumero.nom } : {}) }
    : undefined;
  const prenomDuParent = prenomDuNomWa(ficheQuiParle?.name);
  const prenomsDesEnfants = [...new Set(fiches.filter((f) => voixDuNumero?.muettes.includes(f.id) || mineureWa(f.naissance, aujourdhuiIso))
    .map((f) => prenomDuNomWa(f.nom)).filter((p) => p && p !== prenomDuParent))];
  const paiements = Array.isArray(docs.get('mnd_payment_methods'))
    ? (docs.get('mnd_payment_methods') as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && x.length < 40).slice(0, 12)
    : [];
  const contexte = contexteDOpale({
    maintenantMs: ms, aujourdhui, heureDuJour: heureDite(`${String(Math.floor(instantACotonou(ms).min / 60)).padStart(2, '0')}:${String(instantACotonou(ms).min % 60).padStart(2, '0')}`),
    /* Les ouvertures exceptionnelles des 45 jours qui viennent (les lundis de décembre, 29 novembre 2026). */
    reouverture, heures: heuresDites(Array.isArray(semaine) ? semaine : [], Array.isArray(exceptions) ? exceptions : [], aujourdhui),
    fiches: fichesDOpale, ...(parentDOpale ? { parent: parentDOpale } : {}), rdvs, connaitLeLieu, suivie,
    adresse: String(agenda?.lignes.branche.data?.address ?? '').trim() || ADRESSE_D_OPALE,
    liens: LIENS_D_OPALE,
    /* AUCUNE OFFRE ANNONCÉE (4 novembre 2026) : « jamais deux remises » et
       MERCREDI15 le jour même seulement (le-trone-67, sur la règle de Yéman).
       La Maison les applique au comptoir, même quand Opale réserve le jour
       même (18 novembre 2026). */
    paiements, offres: [], catalogue,
    ...(etatDOpale.enAttente ? { enAttente: etatDOpale.enAttente } : {}),
    fil: filLu, nouveaux, nomDe,
    ...(repriseDeLaMain ? { reprise: repriseDeLaMain } : {}),
    ...(o.relance ? { relance: true } : {}),
  });

  /* ⑤ bis LA PHOTO SANS RENDEZ-VOUS (17 novembre 2026) : ses nouveaux
     messages portent une photo, et elle n'a ni rendez-vous pris ni séance
     faite. La main ne passera pas pour elle, et le lien de la consultation
     accompagnera la réponse. */
  const lienConsultation = lienDeLaConsultation(LIENS_D_OPALE.catalogue);
  const photoRefusee = !!lienConsultation && photoSansRendezVous({ suivie, nouveaux });

  /* ⑥ LES OUTILS, exécutés ici. Chacun rend des mots à Claude, jamais une
     écriture qu'elle n'a pas demandée. */
  const issue: IssueDOpale = { texte: '', silence: false, issue: { genre: 'parle' }, plan: false };
  let enAttente: EnAttenteDOpale | null | undefined = undefined;
  /* LA DERNIÈRE MINUTE (3 décembre 2026) : une demande qui touche aujourd'hui,
     dans ce tour ou les précédents. Elle ne passe jamais la main pour « ce que
     tu ne sais pas », et une main passée se reprend après cinq minutes. */
  let derniereMinute = String((fil as { opale?: EtatDOpale } | null)?.opale?.derniereMinuteLe ?? '') === aujourdhui;
  const premierDuTour = nouveaux[0]?.quand ?? tour.quand;
  const fichesIds = fiches.map((f) => f.id);
  /* LA FENÊTRE DES PLACES (4 novembre 2026) : « je serai là le samedi 28
     novembre » ne se juge pas sur les quatorze jours des listes de
     l'automate. Trente jours d'office, jusqu'au jour qu'elle demande et une
     semaine de plus, jusqu'à LA BORNE DU SITE au plus : le dernier jour du
     troisième mois qui suit (`joursDeLaFenetre`, 6 novembre 2026 ; c'était
     quatre-vingt-dix jours, et le site proposait déjà plus loin). */
  const joursJusqua = (iso: string): number => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${aujourdhui}T12:00:00Z`)) / JOUR_WA);
  const horizonPour = (jour?: string): number => Math.min(joursDeLaFenetre(ms), Math.max(reglage.horizonJours, 30, jour ? joursJusqua(jour) + 7 : 0));
  const ficheDe = (id: string): FicheDuNumero | undefined => fiches.find((f) => f.id === id);
  /* DEUX TÊTES CHEZ TEAM (18 novembre 2026) : ses locks, ceux qu'elle a dits
     (ou estimés sur sa photo), sinon ceux de sa fiche ; quand la fiche n'est
     pas dite et que le numéro n'en porte qu'une, la sienne. Lourde à 150. */
  const locksDOpale = (pour: unknown, locks: unknown): number | undefined => {
    const dits = Number(locks) > 0 ? Math.round(Number(locks)) : undefined;
    if (dits) return dits;
    const f = typeof pour === 'string' && pour !== '' && pour !== 'nouvelle' ? ficheDe(pour)
      : (pour === undefined || pour === '') && fiches.length === 1 ? fiches[0] : undefined;
    return f?.tete?.locks;
  };
  // deno-lint-ignore no-explicit-any
  /* LA GRILLE, QUAND ELLE N'A RIEN DIT (18 novembre 2026) : « Puis-je avoir
     les tarifs ? », trois fois, sans un montant, parce qu'il fallait d'abord
     son nombre de locks. Le prix se dit tout de suite, tranche par tranche
     (les tranches de même prix réunies), ou longueur par longueur. Chaque
     montant dit, et chaque total possible de la venue, est permis. */
  const grilleDesLocks = (id: string, tete: TeteDuPrix): { texte: string; valeurs: number[] } => {
    const a = vue?.agenda;
    const paliers = a?.paliers ?? [];
    if (!a?.prixDe || paliers.length === 0) return { texte: '', valeurs: [] };
    const longueur = tete.longueur ?? 'mi-long';
    const groupes: { de: number; a: number; prix: number }[] = [];
    paliers.forEach((pa, i) => {
      const v = a.prixDe!(id, { ...tete, locks: pa.locks, longueur });
      if (!v || v <= 0) return;
      const g = groupes[groupes.length - 1];
      if (g && g.prix === v && g.a === i - 1) g.a = i; else groupes.push({ de: i, a: i, prix: v });
    });
    const texte = groupes.map((g) => {
      const bas = g.de === 0 ? 1 : paliers[g.de - 1].locks + 1;
      const haut = paliers[g.a].locks;
      const sansPlafond = String(paliers[g.a].palier ?? '').startsWith('plus de');
      const tranche = sansPlafond ? (g.de === 0 ? 'quel que soit leur nombre' : `plus de ${bas - 1} locks`) : g.de === 0 ? `jusqu’à ${haut} locks` : `de ${bas} à ${haut} locks`;
      return `${tranche} : ${prixDitWa(g.prix)}`;
    }).join(' ; ');
    return { texte, valeurs: groupes.map((g) => g.prix) };
  };
  const grilleDesLongueurs = (id: string, tete: TeteDuPrix): { texte: string; valeurs: number[] } => {
    const a = vue?.agenda;
    if (!a?.prixDe) return { texte: '', valeurs: [] };
    const locks = tete.locks ?? a.paliers?.[0]?.locks;
    const dites = (['court', 'mi-long', 'long'] as const).map((longueur) => ({ longueur, v: a.prixDe!(id, { ...tete, ...(locks ? { locks } : {}), longueur }) }))
      .filter((x): x is { longueur: 'court' | 'mi-long' | 'long'; v: number } => !!x.v && x.v > 0);
    return { texte: dites.map((x) => `${x.longueur} : ${prixDitWa(x.v)}`).join(' ; '), valeurs: dites.map((x) => x.v) };
  };
  const prixPour = (ids: string[], tete: TeteDuPrix, fixes?: Record<string, number>): { lignes: string[]; total?: number } => {
    const lignes: string[] = [];
    let total = 0;
    let complet = true;
    const possibles: number[][] = [];
    for (const id of ids) {
      const p = vue?.agenda.prestations.find((x) => x.id === id);
      if (!p) continue;
      const fixe = fixes?.[id];
      if (fixe && fixe > 0) { permis.add(fixe); total += fixe; possibles.push([fixe]); lignes.push(`${nomDe(id)} : ${prixDitWa(fixe)} (son prix convenu)`); continue; }
      if (p.consultationAvant) { complet = false; lignes.push(`${nomDe(id)} : la consultation d’abord, puis un devis écrit`); continue; }
      if (p.hidePrice || p.priceMode === 'devis' || !vue?.agenda.prixDe) { complet = false; lignes.push(`${nomDe(id)} : prix à la Maison`); continue; }
      if (p.prixAuxLocks && !tete.locks) {
        complet = false;
        const g = grilleDesLocks(id, tete);
        for (const v of g.valeurs) permis.add(v);
        if (g.valeurs.length > 0) possibles.push(g.valeurs);
        lignes.push(g.texte
          ? `${nomDe(id)}, selon le nombre de locks${p.prixALaLongueur && !tete.longueur ? ' (pour des locks mi-longues)' : ''} : ${g.texte}. Donne-lui ce prix maintenant, puis demande combien de locks elle a à peu près, ou une photo.`
          : `${nomDe(id)} : il faut son nombre de locks (approximatif) pour le prix`);
        continue;
      }
      if (p.prixALaLongueur && !tete.longueur) {
        complet = false;
        const g = grilleDesLongueurs(id, tete);
        for (const v of g.valeurs) permis.add(v);
        if (g.valeurs.length > 0) possibles.push(g.valeurs);
        lignes.push(g.texte
          ? `${nomDe(id)}, selon la longueur (court : jusqu’aux épaules ; mi-long : des épaules aux omoplates ; long : au-delà) : ${g.texte}. Donne-lui ce prix maintenant, puis demande sa longueur, ou une photo.`
          : `${nomDe(id)} : il faut sa longueur (court, mi-long, long) pour le prix`);
        continue;
      }
      const v = vue.agenda.prixDe(id, tete);
      if (!v || v <= 0) { complet = false; lignes.push(`${nomDe(id)} : prix à la Maison`); continue; }
      permis.add(v);
      possibles.push([v]);
      total += v;
      lignes.push(`${nomDe(id)} : ${p.priceMode === 'variable' ? 'à partir de ' : ''}${prixDitWa(v)}`);
    }
    if (complet && total > 0 && ids.length > 1) permis.add(total);
    /* Chaque total possible de la venue, la grille comprise (500 au plus). */
    if (possibles.length > 1) {
      let sommes = [0];
      for (const vals of possibles) {
        sommes = [...new Set(sommes.flatMap((s) => [...new Set(vals)].map((v) => s + v)))].slice(0, 500);
      }
      for (const s of sommes) permis.add(s);
    }
    return { lignes, ...(complet && total > 0 ? { total } : {}) };
  };
  /* ══ À REPROGRAMMER, ET JAMAIS SANS RENDEZ-VOUS (19 novembre 2026) ══ */
  const appelDeLaFiche = (f: FicheDuNumero | undefined): string => (!f ? '' : f.civilite ? appelDe({ name: f.nom, prenomUsage: f.prenomUsage, civilite: f.civilite, auMasculin: f.auMasculin }) : prenomDeLaFicheWa(f));
  const virgule = (appel: string): string => (appel ? `, ${appel}` : '');
  /** Les places candidates : le jour même (une heure plus tard), puis jusqu'à l'horizon. */
  const candidatsDOpale = (gestes: readonly string[], lourde: boolean, jour?: string): PlaceDuReport[] => (agenda
    ? [...placesDuJourMemeWa(agenda.agenda, gestes, Date.now(), lourde), ...placesLibres(agenda.agenda, gestes, ms, horizonPour(jour), undefined, lourde)]
    : []);
  const boutonsDe = (cible: { rdv: string } | { pour: string }, places: readonly PlaceDuReport[]) =>
    places.slice(0, 3).map((p) => ({ id: idDuBoutonDePlace(cible, p), titre: titreDuBoutonDePlace(p) }));
  const titresDe = (places: readonly PlaceDuReport[]): string => places.map(titreDuBoutonDePlace).join(' ; ');
  /** La place tient-elle selon les règles, et chez qui ? Sur une vue donnée de
      l'agenda (3 décembre 2026 : celle où sa propre place est rendue libre). */
  const libreDOpaleSur = (vueAgenda: AgendaDuServeur, date: string, heure: string, gestes: readonly string[], lourde: boolean): string[] => {
    if (date === aujourdhui && minutesDeHhmm(heure) < minutesACotonou(Date.now()) + JOUR_MEME_DELAI_MIN) return [];
    const v = laPlaceTient(vueAgenda, { date, time: heure, serviceIds: gestes, ...(lourde ? { lourde: true } : {}) }, ms, date === aujourdhui);
    return v.ok ? v.maitres : [];
  };
  const auDelaDOpaleSur = (vueAgenda: AgendaDuServeur, date: string, heure: string, gestes: readonly string[], lourde: boolean): string | null => {
    if (date === aujourdhui && minutesDeHhmm(heure) < minutesACotonou(Date.now()) + JOUR_MEME_DELAI_MIN) return null;
    return maitreAuDelaWa(vueAgenda, { date, time: heure, serviceIds: gestes, lourde }, ms, date === aujourdhui);
  };
  const libreDOpale = (date: string, heure: string, gestes: readonly string[], lourde: boolean): string[] => (agenda ? libreDOpaleSur(agenda.agenda, date, heure, gestes, lourde) : []);
  const auDelaDOpale = (date: string, heure: string, gestes: readonly string[], lourde: boolean): string | null => (agenda ? auDelaDOpaleSur(agenda.agenda, date, heure, gestes, lourde) : null);
  /** POURQUOI SON HEURE NE TIENT PAS, en mots pour Opale (3 décembre 2026, carte D-4). Vide : elle tient. */
  const pourquoiDOpale = (date: string, heure: string, gestes: readonly string[], lourde: boolean, vueAgenda?: AgendaDuServeur): string => {
    const a = vueAgenda ?? agenda?.agenda;
    if (!a) return 'cette heure ne se réserve pas';
    const jourMeme = date === aujourdhui;
    if (jourMeme && minutesDeHhmm(heure) < minutesACotonou(Date.now()) + JOUR_MEME_DELAI_MIN) return raisonDuRefusDite('creneau_hors_fenetre', { jourMeme: true, delaiMin: JOUR_MEME_DELAI_MIN });
    const v = laPlaceTient(a, { date, time: heure, serviceIds: gestes, ...(lourde ? { lourde: true } : {}) }, ms, jourMeme);
    if (v.ok) return '';
    const fenetre = ouvertureDuJour(date, a.semaine, a.exceptions);
    return raisonDuRefusDite(v.erreur, {
      ...(fenetre.closed ? {} : { fermeture: hhmmDeMinutes(fenetre.closeMin), ouverture: hhmmDeMinutes(fenetre.openMin) }),
      dureeMin: dureeDesPrestations(gestes, a.services), depassementMin: depassementDeLaFermeture(date, aujourdhui), jourMeme, delaiMin: JOUR_MEME_DELAI_MIN,
    });
  };
  /** TROIS PLACES POUR UN REPORT : jamais déjà proposées, près de ses
      habitudes, puis de la date perdue, ou autour du jour qu'elle a dit. */
  const placesDuReportDOpale = async (r: RdvLuWa, autour?: PlaceDuReport): Promise<PlaceDuReport[]> => {
    const gestes = gestesDuRdvWa(r);
    const habitudes = await habitudesDeLaFicheWa(sb, String(r.data.clientId ?? ''));
    const perdue = autour ?? { iso: String(r.data.date ?? ''), heure: String(r.data.time ?? '') };
    return troisPlacesDuReport(candidatsDOpale(gestes, lourdeDuRdvLuWa(r, fiches), autour?.iso), {
      deja: placesDejaProposees(r.data), perdue, habitudes, ...(autour ? { souhait: { jour: autour.iso } } : {}),
    });
  };
  /** REPRENDRE UN RENDEZ-VOUS À REPROGRAMMER à une place, sous verrou (0239). */
  const reprendsDOpale = async (r: RdvLuWa, p: PlaceDuReport, auDela: string | null): Promise<{ ok: true; deja: boolean } | { ok: false; raison: string }> => {
    const gestes = gestesDuRdvWa(r);
    const ordre = agenda ? maitresDuRituel(agenda.agenda, gestes) : [];
    const maitres = auDela ? [auDela] : [...new Set([String(r.data.master ?? ''), ...ordre])].filter((m) => ordre.length === 0 || ordre.includes(m));
    const { data, error } = await sb.rpc('reprend_si_libre', {
      p_id: r.id, p_date: p.iso, p_time: p.heure, p_maitres: maitres, p_au_dela: !!auDela, p_par: 'opale', p_vu: r.updatedAt,
    });
    if (error) {
      dis('report · reprise refusee', { motif: error.message.slice(0, 120) });
      return { ok: false, raison: estLeRefusDesPlacesWa(error.message) ? 'remise-perdue' : 'erreur' };
    }
    const v = (data ?? {}) as { ok?: unknown; verdict?: unknown; raison?: unknown };
    if (v.ok !== true) return { ok: false, raison: String(v.raison ?? 'erreur') };
    return { ok: true, deja: v.verdict === 'deja' };
  };
  /** Ce que la reprise laisse : la ligne des envois (le modèle ne repart pas), l'issue, l'alerte. */
  const noteLaReprise = (r: RdvLuWa, p: PlaceDuReport, auDela: boolean) => {
    const fiche = ficheDe(String(r.data.clientId ?? ''));
    issue.deplace = {
      rdvId: r.id, updatedAt: r.updatedAt, branchId: agenda?.agenda.branchId ?? '', clientId: String(r.data.clientId ?? ''), maitre: String(r.data.master ?? ''),
      serviceIds: gestesDuRdvWa(r), dureeMin: Number(r.data.dureeMin) || 60, avant: { date: String(r.data.date ?? ''), time: String(r.data.time ?? '') },
      date: p.iso, time: p.heure, prenom: prenomDuNomWa(fiche?.nom) || prenomPourAlerte, numero: o.numero,
    };
    issue.issue = { genre: 'deplace', rdvId: r.id };
    const prenom = prenomDuNomWa(fiche?.nom) || prenomPourAlerte;
    issue.alerte = auDela ? alerteDeLaMaisonPleine(prenom, p.iso, p.heure) : alerteDeLAutomate({ genre: 'deplace', prenom, numero: o.numero, date: p.iso, time: p.heure });
  };
  /** POSER UNE PREMIÈRE RÉSERVATION (son toucher, ou sa date) : la règle de
      `confirmer`, sans attendre un second oui. Sans fiche, son prénom et sa
      civilité d'abord. */
  const poseDOpale = async (a: { pour: string; prenom?: string; civilite?: CiviliteDuFil; gestes: string[]; date: string; heure: string; locks?: number; auDela?: string | null; arrivee?: string; temps?: TempsDeLaVenue }): Promise<{ ok: true; id: string } | { ok: false; raison: string }> => {
    if (!agenda || !vue) return { ok: false, raison: 'agenda_illisible' };
    const f = a.pour === 'nouvelle' ? undefined : ficheDe(a.pour);
    if (!f && !(a.prenom && a.civilite)) return { ok: false, raison: 'sans-nom' };
    const dureeMin = dureeDesPrestations(a.gestes, agenda.agenda.services);
    const cle = cleCourte(`${tour.waIds[tour.waIds.length - 1] ?? ''}|${a.date}|${a.heure}`);
    const rdvId = `rdv-wa-${cle}`;
    const maintenant = new Date().toISOString();
    const appelDuRdv = f ? appelDeLaFiche(f) : appelDe({ name: a.prenom ?? '', civilite: a.civilite });
    const ecriture: EcritureDuTour = {
      genre: 'pose',
      rdv: {
        id: rdvId, branchId: agenda.agenda.branchId, clientId: f?.id ?? '', clientName: f?.nom || a.prenom || 'Réservation WhatsApp',
        serviceIds: gestesAvecLeSupplement(a.gestes, !!a.temps?.majore), date: a.date, time: a.heure, dureeMin, status: 'confirmé', source: 'whatsapp',
        creeLe: maintenant, note: [a.auDela ? `Pris sur WhatsApp · Opale · ${NOTE_AU_DELA_DES_FAUTEUILS}` : 'Pris sur WhatsApp · Opale', noteDuTemps(a.temps?.lignes ?? [])].filter(Boolean).join(' · '), poseePar: OPALE,
        confirmeeParLaClienteLe: maintenant,
        ...(a.locks !== undefined && a.locks > 0 ? { locksAnnonces: a.locks } : {}),
        ...(a.auDela ? { auDelaDesPlaces: true, master: a.auDela } : {}),
        /* VENEZ DÈS (3 décembre 2026) : elle arrive un peu avant sa place, le rituel commence dès que la Maison est libre. */
        ...(a.arrivee ? { arriveeAnnoncee: a.arrivee } : {}),
      } as RdvAPoser,
      ...(f ? {} : {
        demande: {
          id: `dem-wa-${cle}`, genre: 'rdv', createdAt: maintenant, branchId: agenda.agenda.branchId, prenom: a.prenom ?? '',
          civilite: a.civilite ?? 'madame', telephone: `+${o.numero}`, besoin: 'entretien', source: 'whatsapp',
          serviceIds: [...a.gestes], date: a.date, time: a.heure, apptId: rdvId, consentementLe: tour.quand || maintenant, statut: 'nouvelle',
        } as DemandeAPoser,
      }),
      envoi: {
        id: `conf-${rdvId}-whatsapp`, branchId: agenda.agenda.branchId, type: 'confirmation', canal: 'whatsapp', apptId: rdvId,
        ...(f ? { clientId: f.id } : {}), prenom: appelDuRdv, numero: `+${o.numero}`, dateRdv: a.date, heure: a.heure,
        moment: placeDite({ iso: a.date, heure: a.heure }), statut: 'en cours', detail: 'dit dans la conversation, par Opale', quand: maintenant,
      } as EnvoiAPoser,
    };
    const verdict = await poseSousVerrou(sb, agenda, ecriture, vue.oublie, a.date === aujourdhui, teteLourde(a.locks ?? f?.tete?.locks));
    dis('opale · pose', { verdict: verdict.ok ? (verdict.verdict ?? 'pose') : verdict.raison, auDela: !!a.auDela });
    if (!verdict.ok) return { ok: false, raison: verdict.raison };
    issue.issue = { genre: 'pose', rdvId: verdict.id };
    issue.posee = verdict.id;
    const prenom = prenomDuNomWa(f?.nom) || a.prenom || prenomPourAlerte;
    issue.alerte = a.auDela ? alerteDeLaMaisonPleine(prenom, a.date, a.heure) : alerteDeLAutomate({ genre: 'pose', prenom, numero: o.numero, date: a.date, time: a.heure });
    issue.offre = null;
    enAttente = null;
    return { ok: true, id: verdict.id };
  };
  /** ELLE NE REPART JAMAIS SANS RENDEZ-VOUS : sa date et son heure, pour un
      report, un changement d'heure ou une première réservation. Rend ce
      qu'Opale doit lui écrire.

      LA DERNIÈRE MINUTE (3 décembre 2026, M. Brice : son 18 h confirmé, perdu
      en demandant 18 h 30, puis 17 h 45, puis 17 h 55) :
      ① un rendez-vous tenu ne se libère JAMAIS avant que la nouvelle place
        soit trouvée : le juge regarde l'agenda où sa place est rendue libre
        pour elle, et seulement si une heure tient, le rendez-vous est mis à
        reprogrammer puis repris sous verrou ; si la place est prise entre les
        deux, sa place d'avant lui est rendue aussitôt ;
      ② les voisines se cherchent avant et après, au quart d'heure, et une
        place libre jusqu'à trente minutes plus tard se pose avec « venez dès »
        (`suiteDeSaDemande`) ;
      ③ la raison du refus est dite (`raisonDuRefusDite`), la plus proche
        d'abord ; le jour même, jamais la main : l'équipe reçoit l'alerte. */
  const accommodeDOpale = async (e: any): Promise<string> => {
    const date = String(e?.date ?? '');
    const heure = String(e?.heure ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(heure)) return 'La date ou l’heure est illisible : AAAA-MM-JJ et HH:MM.';
    if (!agenda || !vue) return 'L’agenda de la Maison ne répond pas en ce moment : passe la main (motif « question »).';
    if (!await rafraichisLeJour(sb, agenda, date, vue.oublie)) return 'L’agenda de la Maison ne répond pas en ce moment : passe la main (motif « question »).';
    if (date === aujourdhui) derniereMinute = true;
    const p0 = { iso: date, heure };
    const sansDoublon = (places: readonly PlaceDuReport[]): PlaceDuReport[] => {
      const vues = new Set<string>();
      return places.filter((x) => { const k = cleDeLaPlaceDuReport(x); if (vues.has(k)) return false; vues.add(k); return true; });
    };
    const venezDes = (arrivee: string, debut: string): string =>
      ` Elle vient dès ${heureDite(arrivee)} : dis-lui « Venez dès ${heureDite(arrivee)} : votre rituel commence à ${heureDite(debut)}, dès que la Maison est disponible. »`;
    if (typeof e?.rdv === 'string' && e.rdv) {
      const r = await leRdvDuNumeroWa(sb, e.rdv, fiches);
      if (!r) return 'Ce rendez-vous n’est pas à ce numéro : passe la main (motif « question »).';
      const gestes = gestesDuRdvWa(r);
      const lourde = lourdeDuRdvLuWa(r, fiches);
      const dAvant = { iso: String(r.data.date ?? ''), heure: String(r.data.time ?? '') };
      const tenu = !estAReprogrammer(r.data);
      if (tenu && !['confirmé', 'en attente'].includes(String(r.data.status ?? ''))) return 'Ce rendez-vous n’est plus en place (passé ou clos) : réponds d’après ses rendez-vous du contexte, ou propose une nouvelle place (chercher_des_places).';
      if (tenu && dAvant.iso === date && dAvant.heure === heure) return `C’est déjà sa place : ${placeDite(dAvant)}. Dis-lui en une phrase que son rendez-vous l’attend.`;
      if (dAvant.iso === aujourdhui) derniereMinute = true;
      /* ① JUGER AVANT DE LIBÉRER : sa place actuelle, rendue libre pour elle seule. */
      const vue0 = tenu ? agendaSansLeRdvWa(agenda.agenda, String(r.data.master ?? ''), { date: dAvant.iso, time: dAvant.heure }) : agenda.agenda;
      const suite = suiteDeSaDemande(heure, { libre: (h) => libreDOpaleSur(vue0, date, h, gestes, lourde), auDela: (h) => auDelaDOpaleSur(vue0, date, h, gestes, lourde) });
      if (suite.genre === 'son-heure' || suite.genre === 'des-que-libre' || suite.genre === 'au-dela') {
        const p = { iso: date, heure: suite.heure };
        const auDela = suite.genre === 'au-dela' ? suite.maitre : null;
        if (tenu) {
          const fait = await metsAReprogrammerWa(sb, r, 'opale', aujourdhui);
          if (fait === 'non') return 'Ce rendez-vous vient de changer : réponds d’après ses rendez-vous du contexte, et passe la main (motif « question »).';
          await rafraichisLeJour(sb, agenda, date, vue.oublie);
        }
        const v = await reprendsDOpale(r, p, auDela);
        if (v.ok) {
          noteLaReprise(r, p, !!auDela);
          if (suite.genre === 'des-que-libre') await noteLesPlacesProposeesWa(sb, r, [], false, { arriveeAnnoncee: suite.arrivee });
          dis('derniere minute · heure changee', { genre: suite.genre, tenuAvant: tenu });
          return `C’est posé : ${placeDite(p)}.${suite.genre === 'des-que-libre' ? venezDes(suite.arrivee, p.heure) : ''} Dis-lui que son rendez-vous est confirmé, avec le jour, l’année et l’heure, en une ou deux phrases${auDela ? `, et ajoute : « ${MOT_DE_LA_MAISON_PLEINE} »` : ''}. Ne dis pas qu’il a été déplacé.`;
        }
        /* LA PLACE PRISE ENTRE LE JUGEMENT ET LE VERROU : sa place d'avant lui revient. */
        if (tenu) {
          const retour = await reprendsDOpale(r, dAvant, null);
          dis('derniere minute · place prise entre-temps', { rendue: retour.ok, raison: v.raison });
          await rafraichisLeJour(sb, agenda, date, vue.oublie);
          /* LA REMISE QUI NE SUIT PAS (18 décembre 2026) : la base refuse sa
             remise des Places limitées à cette heure ; sa place lui revient. */
          if (retour.ok && v.raison === 'remise-perdue') return `Sa place de ${placeDite(dAvant)} lui reste réservée : à ${heureDite(p.heure)}, la remise de son rendez-vous (Places limitées) ne vaudrait plus. Dis-le-lui en une ou deux phrases, dis que la Maison lui répond dans quelques minutes si elle tient à cette heure, puis passe la main (motif « question »).`;
          if (retour.ok) return `Cette place vient d’être prise à l’instant ; sa place de ${placeDite(dAvant)} lui reste réservée. Dis-le-lui en une phrase, et invite-la à écrire une autre heure si elle le souhaite.`;
        }
        if (v.raison === 'remise-perdue') return `À ${heureDite(p.heure)}, la remise de son rendez-vous (Places limitées) ne vaudrait plus : rien n’est posé. Dis-le-lui en une ou deux phrases, dis que la Maison lui répond dans quelques minutes, puis passe la main (motif « question »).`;
      }
      /* ② ET ③ : les voisines d'abord, sa place d'avant si elle est libre, puis les plus proches ; la raison. */
      const pourquoi = pourquoiDOpale(date, heure, gestes, lourde, vue0);
      const voisines: PlaceDuReport[] = suite.genre === 'dans-l-heure' ? suite.heures.map((h) => ({ iso: date, heure: h })) : [];
      const saPlace: PlaceDuReport[] = !tenu && dAvant.iso >= aujourdhui && libreDOpale(dAvant.iso, dAvant.heure, gestes, lourde).length > 0 ? [dAvant] : [];
      const proches = sansDoublon([...voisines, ...saPlace, ...(await placesDuReportDOpale(r, p0))]).slice(0, 3);
      const gardeSaPlace = tenu ? ` Sa place de ${placeDite(dAvant)} RESTE À ELLE, rien n’est libéré : dis-le-lui.` : '';
      if (proches.length === 0) {
        if (date === aujourdhui) {
          issue.alerte = alerteDeLaDerniereMinute(prenomPourAlerte, heure, pourquoi);
          return `Rien ne tient aujourd’hui : ${pourquoi}.${gardeSaPlace} Ne passe pas la main : cherche les premières places des jours suivants (\`chercher_des_places\`) et propose-les en boutons (\`proposer_les_places\`), en disant que la Maison la prévient si une place se libère aujourd’hui. L’équipe est prévenue.`;
        }
        return `Aucune place ne se trouve pour l’instant : ${pourquoi}.${gardeSaPlace} Dis-le-lui avec égards${tenu ? '' : ', dis que la Maison revient vers elle très vite, et passe la main (motif « question »)'}.`;
      }
      if (date === aujourdhui && !proches.some((x) => x.iso === aujourdhui)) issue.alerte = alerteDeLaDerniereMinute(prenomPourAlerte, heure, pourquoi);
      issue.boutons = boutonsDe({ rdv: r.id }, proches);
      await noteLesPlacesProposeesWa(sb, r, proches);
      dis('derniere minute · heure refusee, places proposees', { tenu, voisines: voisines.length, places: proches.length });
      return `Son heure ne tient pas : ${pourquoi}.${gardeSaPlace} Ces places partent en boutons sous ton message : ${titresDe(proches)}${tenu ? ' ; la toucher y déplace son rendez-vous aussitôt' : ''}. Écris-le-lui en une ou deux phrases : la raison d’abord, en ses mots, puis invite-la à toucher celle qui lui convient${tenu ? ' ou à garder sa place' : ' ou à écrire une autre date'} ; ne recopie pas les dates, ne la décourage pas.`;
    }
    const g = gestesLus(e?.gestes, connus);
    if (g.ids.length === 0) return 'Aucun de ces gestes ne se réserve ici. Reprends les identifiants du catalogue.';
    const pour = typeof e?.pour === 'string' && e.pour ? e.pour : fiches.length === 1 ? fiches[0].id : 'nouvelle';
    if (pour !== 'nouvelle' && !ficheDe(pour)) return 'Cette fiche n’est pas à ce numéro : reprends l’identifiant du contexte, ou « nouvelle ».';
    const temps = tempsDOpale(g.ids, e);
    if (!temps.ok) return temps.consigne;
    g.ids = temps.gestes;
    const locksDits = Number(e?.locks) > 0 ? Math.round(Number(e.locks)) : undefined;
    const lourde = teteLourde(locksDOpale(pour, e?.locks));
    const civ = e?.civilite === 'madame' || e?.civilite === 'mademoiselle' || e?.civilite === 'monsieur' ? e.civilite as CiviliteDuFil : undefined;
    const prenom = typeof e?.prenom === 'string' && e.prenom.trim() ? e.prenom.trim().slice(0, 40) : undefined;
    const suite = suiteDeSaDemande(heure, { libre: (h) => libreDOpale(date, h, g.ids, lourde), auDela: (h) => auDelaDOpale(date, h, g.ids, lourde) });
    if (suite.genre === 'son-heure' || suite.genre === 'des-que-libre' || suite.genre === 'au-dela') {
      const auDela = suite.genre === 'au-dela' ? suite.maitre : null;
      const arrivee = suite.genre === 'des-que-libre' ? suite.arrivee : undefined;
      const desQue = arrivee ? venezDes(arrivee, suite.heure) : '';
      if (pour === 'nouvelle' && !(prenom && civ)) {
        enAttente = { genre: 'pose', pour: 'nouvelle', gestes: g.ids, date, heure: suite.heure, dureeMin: dureeDesPrestations(g.ids, agenda.agenda.services), proposeLe: new Date().toISOString(), ...(locksDits ? { locks: locksDits } : {}), ...(temps.temps ? { temps: temps.temps } : {}) };
        return `La place de ${placeDite({ iso: date, heure: suite.heure })} est tenue pour elle.${desQue} Demande-lui dans ce message, en une phrase, le prénom à inscrire et « Madame ou Monsieur ? » ; sa réponse vaudra son oui (puis \`confirmer\`).`;
      }
      const v = await poseDOpale({ pour, prenom, civilite: civ, gestes: g.ids, date, heure: suite.heure, locks: locksDits, auDela, ...(arrivee ? { arrivee } : {}), ...(temps.temps ? { temps: temps.temps } : {}) });
      if (v.ok) return `C’est posé : ${placeDite({ iso: date, heure: suite.heure })}.${desQue}${motDeLaRepousse(temps.temps)} Dis-lui que c’est confirmé, avec le jour, l’année et l’heure, en une ou deux phrases${auDela ? `, et ajoute : « ${MOT_DE_LA_MAISON_PLEINE} »` : ''}. Aucun autre message de confirmation ne partira.${connaitLeLieu ? '' : ` ${CONSIGNE_DU_PLAN_QUI_SUIT}`}`;
    }
    const pourquoi = pourquoiDOpale(date, heure, g.ids, lourde);
    const voisines: PlaceDuReport[] = suite.genre === 'dans-l-heure' ? suite.heures.map((h) => ({ iso: date, heure: h })) : [];
    const autour = troisPlacesDuReport(candidatsDOpale(g.ids, lourde, date), { perdue: p0, souhait: { jour: date } });
    const proches = sansDoublon([...voisines, ...autour]).slice(0, 3);
    if (proches.length === 0) {
      if (date === aujourdhui) {
        issue.alerte = alerteDeLaDerniereMinute(prenomPourAlerte, heure, pourquoi);
        return `Rien ne tient aujourd’hui : ${pourquoi}. Ne passe pas la main : cherche les premières places des jours suivants (\`chercher_des_places\`) et propose-les en boutons (\`proposer_les_places\`), en disant que la Maison la prévient si une place se libère aujourd’hui. L’équipe est prévenue.`;
      }
      return `Aucune place ne se trouve pour l’instant : ${pourquoi}. Dis-le avec égards et passe la main (motif « question »).`;
    }
    if (date === aujourdhui && !proches.some((x) => x.iso === aujourdhui)) issue.alerte = alerteDeLaDerniereMinute(prenomPourAlerte, heure, pourquoi);
    issue.boutons = boutonsDe({ pour }, proches);
    issue.offre = { gestes: g.ids, pour, ...(prenom ? { prenom } : {}), ...(civ ? { civilite: civ } : {}), ...(locksDits ? { locks: locksDits } : {}), ...(temps.temps ? { temps: temps.temps } : {}), places: proches.map(cleDeLaPlaceDuReport), proposeLe: new Date().toISOString() };
    return `Son heure ne tient pas : ${pourquoi}.${motDeLaRepousse(temps.temps)} Ces places partent en boutons sous ton message : ${titresDe(proches)}. Écris-le-lui en une ou deux phrases : la raison d’abord, en ses mots, puis invite-la à toucher celle qui lui convient ; ne recopie pas les dates, ne la décourage pas.`;
  };
  /** UN RETARD N'EST PAS UN EMPÊCHEMENT (20 novembre 2026) : sa place se
      garde, ou se décale à son heure d'arrivée ; elle n'est jamais libérée
      avant que la nouvelle heure soit jugée tenable. */
  const noteLeRetardDOpale = async (e: any): Promise<string> => {
    const plusTard = 'dis-lui en une ou deux phrases que c’est bien noté et que la Maison lui confirme dans quelques minutes l’heure à laquelle elle la reçoit, puis passe la main (motif « question »).';
    const heure = String(e?.heure ?? '');
    if (!/^\d{2}:\d{2}$/.test(heure)) return 'Son heure d’arrivée est illisible : HH:MM.';
    const r = typeof e?.rdv === 'string' ? await leRdvDuNumeroWa(sb, e.rdv, fiches) : null;
    if (!r) return 'Ce rendez-vous n’est pas à ce numéro : passe la main (motif « question »).';
    const date = String(r.data.date ?? '');
    const avant = String(r.data.time ?? '');
    if (date !== aujourdhui || estAReprogrammer(r.data) || !['confirmé', 'en attente'].includes(String(r.data.status ?? ''))) {
      return 'Ce rendez-vous n’est pas aujourd’hui, ou n’est plus en place : réponds d’après ses rendez-vous du contexte ; pour un autre jour, `mettre_a_reprogrammer`.';
    }
    const appel = appelDeLaFiche(ficheDe(String(r.data.clientId ?? '')));
    const suite = suiteDuRetard({ rdvMin: minutesDeHhmm(avant), arriveeMin: minutesDeHhmm(heure), maintenantMin: minutesACotonou(Date.now()) });
    if (suite === 'attendue') {
      dis('retard · place gardee');
      return `Sa place de ${heureDite(avant)} l’attend, rien ne bouge. Dis-lui en une phrase : « Bien noté${virgule(appel)}, nous vous attendons. »`;
    }
    if (!agenda || !vue || !await rafraichisLeJour(sb, agenda, date, vue.oublie)) return `L’agenda de la Maison ne répond pas en ce moment : sa place reste à ${heureDite(avant)} ; ${plusTard}`;
    const maitre = String(r.data.master ?? '');
    const gestes = gestesDuRdvWa(r);
    const dureeMin = Number(r.data.dureeMin) > 0 ? Number(r.data.dureeMin) : dureeDesPrestations(gestes, agenda.agenda.services);
    /* Juger d'abord, sa propre place rendue libre, chez sa personne ; sinon
       au-delà des fauteuils (jamais deux têtes lourdes chez Team, sauf un
       petit service). */
    const tient = laPlaceTientPourLeMaitreWa(agenda.agenda, maitre, { date, time: heure, dureeMin }, { date, time: avant }, ms, true);
    const auDela = tient.ok ? null
      : maitreAuDelaWa(agendaSansLeRdvWa(agenda.agenda, maitre, { date, time: avant }), { date, time: heure, serviceIds: gestes, lourde: lourdeDuRdvLuWa(r, fiches) }, ms, true);
    if (!tient.ok && auDela === null) {
      dis('retard · rien ne tient', { erreur: tient.erreur });
      return `Sa place de ${heureDite(avant)} reste à elle, rien n’est libéré ; à ${heureDite(heure)}, la Maison doit s’organiser : ${plusTard}`;
    }
    const fait = await metsAReprogrammerWa(sb, r, 'opale', aujourdhui);
    if (fait === 'non') return `Ce rendez-vous vient de changer : ${plusTard}`;
    const p = { iso: date, heure };
    const repris = await reprendsDOpale(r, p, auDela);
    if (!repris.ok) {
      /* UN RETARD NE LIBÈRE JAMAIS LA PLACE (18 décembre 2026) : la reprise
         refusée, sa place d'avant lui revient. Une place « Places limitées »
         ne se décale pas hors de sa plage : la base refuse, et l'équipe
         décide, sa place gardée. */
      const retour = await reprendsDOpale(r, { iso: date, heure: avant }, null);
      dis('retard · reprise refusee', { raison: repris.raison, rendue: retour.ok });
      if (repris.raison === 'remise-perdue') return `Sa place de ${heureDite(avant)} reste à elle : à ${heureDite(heure)}, la remise de son rendez-vous (Places limitées) ne vaudrait plus, et la Maison doit s’organiser : ${plusTard}`;
      return `La place n’a pas tenu au dernier instant : ${plusTard}`;
    }
    noteLaReprise(r, p, !!auDela);
    dis('retard · decale', { auDela: !!auDela });
    return `C’est fait : la Maison la reçoit aujourd’hui à ${heureDite(heure)}. Dis-lui en une ou deux phrases que c’est bien noté et que la Maison l’attend à ${heureDite(heure)}. Ne parle ni de déplacement ni de report.`;
  };
  /** LE TOUCHER D'UN BOUTON DE PLACE, ET « CHANGER L'HEURE », SERVIS PAR LE
      CODE : rien à interpréter, la Maison répond aussitôt. `false` : Opale
      reprend comme d'habitude. */
  const servisParLeCode = async (): Promise<boolean> => {
    if (!agenda || !vue) return false;
    /* « CHANGER L'HEURE » : sa place se rend tout de suite, trois places suivent. */
    if (o.deplacer) {
      const r = await leRdvDuNumeroWa(sb, o.deplacer, fiches);
      if (!r) return false;
      const fait = await metsAReprogrammerWa(sb, r, 'cliente', aujourdhui);
      if (fait === 'non') return false;
      const appel = appelDeLaFiche(ficheDe(String(r.data.clientId ?? '')));
      const places = await placesDuReportDOpale(r);
      const avant = placeDite({ iso: String(r.data.date ?? ''), heure: String(r.data.time ?? '') });
      if (places.length === 0) {
        issue.texte = `Bien noté${virgule(appel)}. Votre rendez-vous du ${avant} est libéré ; la Maison vous propose une nouvelle date très vite.`;
        issue.issue = { genre: 'main', motif: motifDuFilDOpale('question') };
        issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale('question') });
        return true;
      }
      issue.texte = `Bien noté${virgule(appel)}. Votre rendez-vous du ${avant} est libéré. Touchez la place qui vous convient, elle est aussitôt réservée. Une autre date vous arrange ? Écrivez-la-nous.`;
      issue.boutons = boutonsDe({ rdv: r.id }, places);
      await noteLesPlacesProposeesWa(sb, r, places);
      dis('report · changer l heure', { places: places.length });
      return true;
    }
    /* LA DERNIÈRE RELANCE : « Voir des dates » ou « Plus tard ». */
    const choix = entrants.filter((m) => tour.waIds.includes(String(m.waId)))
      .map((m) => lisLeBoutonDuReport((m as { bouton?: { id?: unknown } }).bouton?.id)).filter((x): x is { geste: GesteDuReport; rdv: string } => !!x).pop();
    if (choix) {
      const r = await leRdvDuNumeroWa(sb, choix.rdv, fiches);
      if (!r || !estAReprogrammer(r.data)) return false;
      const appel = appelDeLaFiche(ficheDe(String(r.data.clientId ?? '')));
      if (choix.geste === 'plus-tard') {
        await noteLesPlacesProposeesWa(sb, r, [], false, { refusDuReportLe: new Date().toISOString() });
        issue.texte = `Bien noté${virgule(appel)}. Votre rendez-vous vous attend : écrivez-nous quand vous le souhaitez, et la Maison vous proposera ses places.`;
        dis('report · plus tard');
        return true;
      }
      const places = await placesDuReportDOpale(r);
      if (places.length === 0) return false;
      issue.texte = `Avec plaisir${virgule(appel)}. Touchez la place qui vous convient, elle est aussitôt réservée. Une autre date vous arrange ? Écrivez-la-nous.`;
      issue.boutons = boutonsDe({ rdv: r.id }, places);
      await noteLesPlacesProposeesWa(sb, r, places);
      dis('report · voir des dates', { places: places.length });
      return true;
    }
    /* UN TOUCHER DE PLACE : son oui. */
    const touche = entrants.filter((m) => tour.waIds.includes(String(m.waId)))
      .map((m) => lisLeBoutonDePlace((m as { bouton?: { id?: unknown } }).bouton?.id)).filter((x): x is BoutonDePlaceLu => !!x).pop();
    if (!touche) return false;
    const p = touche.place;
    if (!await rafraichisLeJour(sb, agenda, p.iso, vue.oublie)) return false;
    if (touche.rdv) {
      const r = await leRdvDuNumeroWa(sb, touche.rdv, fiches);
      if (!r) return false;
      const appel = appelDeLaFiche(ficheDe(String(r.data.clientId ?? '')));
      const dAvant = { iso: String(r.data.date ?? ''), heure: String(r.data.time ?? '') };
      let tenu = false;
      if (!estAReprogrammer(r.data)) {
        if (!['confirmé', 'en attente'].includes(String(r.data.status ?? ''))) return false;
        if (dAvant.iso === p.iso && dAvant.heure === p.heure) {
          issue.texte = `C’est déjà réservé${virgule(appel)} : ${placeDite(p)}. La Maison vous attend.`;
          return true;
        }
        /* LE TOUCHER D'UNE AUTRE HEURE POUR UN RENDEZ-VOUS TENU (3 décembre
           2026) : jugé d'abord, sa place rendue libre pour elle ; libéré
           seulement si la nouvelle tient. */
        const vue0 = agendaSansLeRdvWa(agenda.agenda, String(r.data.master ?? ''), { date: dAvant.iso, time: dAvant.heure });
        if (libreDOpaleSur(vue0, p.iso, p.heure, gestesDuRdvWa(r), lourdeDuRdvLuWa(r, fiches)).length === 0) {
          issue.texte = `Cette place vient d’être prise${virgule(appel)} ; votre rendez-vous de ${placeDite(dAvant)} vous reste réservé. Écrivez-nous une autre heure si vous le souhaitez.`;
          return true;
        }
        if (await metsAReprogrammerWa(sb, r, 'opale', aujourdhui) === 'non') return false;
        await rafraichisLeJour(sb, agenda, p.iso, vue.oublie);
        tenu = true;
        if (p.iso === aujourdhui || dAvant.iso === aujourdhui) derniereMinute = true;
      }
      const v = await reprendsDOpale(r, p, null);
      if (v.ok) {
        noteLaReprise(r, p, false);
        issue.texte = `C’est confirmé${virgule(appel)} : ${placeDite(p)}. La Maison vous attend.`;
        dis('report · repris d un toucher', { deja: v.deja, tenuAvant: tenu });
        return true;
      }
      if (tenu) {
        const retour = await reprendsDOpale(r, dAvant, null);
        dis('derniere minute · toucher, place prise entre-temps', { rendue: retour.ok, raison: v.raison });
        if (retour.ok && v.raison !== 'remise-perdue') {
          issue.texte = `Cette place vient d’être prise${virgule(appel)} ; votre rendez-vous de ${placeDite(dAvant)} vous reste réservé. Écrivez-nous une autre heure si vous le souhaitez.`;
          return true;
        }
        if (retour.ok) {
          issue.texte = `À ce moment-là, la remise de votre rendez-vous ne vaut plus${virgule(appel)} : votre rendez-vous de ${placeDite(dAvant)} vous reste réservé. Une personne de la Maison vous répond ici.`;
          issue.issue = { genre: 'main', motif: motifDuFilDOpale('question') };
          issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale('question') });
          return true;
        }
      }
      /* LA REMISE QUI NE SUIT PAS (18 décembre 2026) : la base refuse sa
         remise des Places limitées à ce moment ; une personne lui répond. */
      if (v.raison === 'remise-perdue') {
        issue.texte = `À ce moment-là, la remise de votre rendez-vous ne vaut plus${virgule(appel)}. Une personne de la Maison vous répond ici.`;
        issue.issue = { genre: 'main', motif: motifDuFilDOpale('question') };
        issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale('question') });
        return true;
      }
      const autres = await placesDuReportDOpale(r, p);
      if (autres.length === 0) return false;
      issue.texte = `Cette place vient d’être prise${virgule(appel)}. Touchez celle qui vous convient parmi les plus proches, elle est aussitôt réservée.`;
      issue.boutons = boutonsDe({ rdv: r.id }, autres);
      await noteLesPlacesProposeesWa(sb, r, autres);
      return true;
    }
    /* Une première réservation : ce que l'offre gardée disait. */
    const offre = etatDOpale.offre;
    if (!offre || offre.pour !== touche.pour || Date.now() - Date.parse(offre.proposeLe) > OFFRE_TENUE_MS) return false;
    const f = offre.pour === 'nouvelle' ? undefined : ficheDe(offre.pour);
    const appel = f ? appelDeLaFiche(f) : offre.prenom && offre.civilite ? appelDe({ name: offre.prenom, civilite: offre.civilite }) : '';
    const lourde = teteLourde(offre.locks ?? f?.tete?.locks);
    if (libreDOpale(p.iso, p.heure, offre.gestes, lourde).length === 0) {
      const autres = troisPlacesDuReport(candidatsDOpale(offre.gestes, lourde, p.iso), { deja: offre.places, perdue: p, souhait: { jour: p.iso } });
      if (autres.length === 0) return false;
      issue.texte = `Cette place vient d’être prise${virgule(appel)}. Touchez celle qui vous convient parmi les plus proches, elle est aussitôt réservée.`;
      issue.boutons = boutonsDe({ pour: offre.pour }, autres);
      issue.offre = { ...offre, places: [...offre.places, ...autres.map(cleDeLaPlaceDuReport)].slice(-30), proposeLe: new Date().toISOString() };
      return true;
    }
    if (offre.pour === 'nouvelle' && !(offre.prenom && offre.civilite)) {
      enAttente = { genre: 'pose', pour: 'nouvelle', gestes: offre.gestes, date: p.iso, heure: p.heure, dureeMin: dureeDesPrestations(offre.gestes, agenda.agenda.services), proposeLe: new Date().toISOString(), ...(offre.locks ? { locks: offre.locks } : {}), ...(offre.temps ? { temps: offre.temps } : {}) };
      issue.texte = 'Avec plaisir. Pour inscrire ce rendez-vous : votre prénom, et Madame ou Monsieur ?';
      return true;
    }
    const v = await poseDOpale({ pour: offre.pour, prenom: offre.prenom, civilite: offre.civilite, gestes: offre.gestes, date: p.iso, heure: p.heure, locks: offre.locks, ...(offre.temps ? { temps: offre.temps } : {}) });
    if (!v.ok) return false;
    issue.texte = `C’est confirmé${virgule(appel)} : ${placeDite(p)}. La Maison vous attend.${connaitLeLieu ? '' : ` ${PLAN_QUI_SUIT}`}`;
    return true;
  };
  // deno-lint-ignore no-explicit-any
  const outil = async (nom: string, e: any): Promise<string> => {
    if (!vue || !agenda) {
      if (['chercher_des_places', 'proposer_le_rendez_vous', 'proposer_le_deplacement', 'confirmer', 'prix', 'proposer_les_places', 'mettre_a_reprogrammer', 'accommoder'].includes(nom)) return 'L’agenda de la Maison ne répond pas en ce moment : passe la main (motif « question »).';
    }
    if (nom === 'proposer_les_places') {
      const lues = Array.isArray(e?.places) ? e.places as unknown[] : [];
      const places = lues.map((x) => ({ iso: String((x as { date?: unknown })?.date ?? ''), heure: String((x as { heure?: unknown })?.heure ?? '') }))
        .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.iso) && /^\d{2}:\d{2}$/.test(x.heure)).slice(0, 3);
      if (places.length === 0) return 'Donne une à trois places (date et heure) que `chercher_des_places` a rendues.';
      if (typeof e?.rdv === 'string' && e.rdv) {
        const r = await leRdvDuNumeroWa(sb, e.rdv, fiches);
        if (!r || !estAReprogrammer(r.data)) return 'Ce rendez-vous n’est pas à reprogrammer : appelle d’abord `mettre_a_reprogrammer`.';
        const gestes = gestesDuRdvWa(r);
        const lourde = lourdeDuRdvLuWa(r, fiches);
        const bonnes = places.filter((x) => libreDOpale(x.iso, x.heure, gestes, lourde).length > 0);
        if (bonnes.length === 0) return 'Aucune de ces places n’est libre : cherche à nouveau (`chercher_des_places`).';
        issue.boutons = boutonsDe({ rdv: r.id }, bonnes);
        await noteLesPlacesProposeesWa(sb, r, bonnes);
        return `Ces places partent en boutons sous ton message : ${titresDe(bonnes)}. Écris une ou deux phrases qui l’invitent à toucher celle qui lui convient, ou à écrire une autre date ; ne recopie pas les dates.`;
      }
      const g = gestesLus(e?.gestes, connus);
      if (g.ids.length === 0) return 'Aucun de ces gestes ne se réserve ici. Reprends les identifiants du catalogue.';
      const pour = typeof e?.pour === 'string' && e.pour ? e.pour : fiches.length === 1 ? fiches[0].id : 'nouvelle';
      if (pour !== 'nouvelle' && !ficheDe(pour)) return 'Cette fiche n’est pas à ce numéro : reprends l’identifiant du contexte, ou « nouvelle ».';
      const temps = tempsDOpale(g.ids, e);
      if (!temps.ok) return temps.consigne;
      g.ids = temps.gestes;
      const locksDits = Number(e?.locks) > 0 ? Math.round(Number(e.locks)) : undefined;
      const lourde = teteLourde(locksDOpale(pour, e?.locks));
      const bonnes = places.filter((x) => libreDOpale(x.iso, x.heure, g.ids, lourde).length > 0);
      if (bonnes.length === 0) return 'Aucune de ces places n’est libre : cherche à nouveau (`chercher_des_places`).';
      const civ = e?.civilite === 'madame' || e?.civilite === 'mademoiselle' || e?.civilite === 'monsieur' ? e.civilite as CiviliteDuFil : undefined;
      const prenom = typeof e?.prenom === 'string' && e.prenom.trim() ? e.prenom.trim().slice(0, 40) : undefined;
      issue.boutons = boutonsDe({ pour }, bonnes);
      issue.offre = { gestes: g.ids, pour, ...(prenom ? { prenom } : {}), ...(civ ? { civilite: civ } : {}), ...(locksDits ? { locks: locksDits } : {}), ...(temps.temps ? { temps: temps.temps } : {}), places: bonnes.map(cleDeLaPlaceDuReport), proposeLe: new Date().toISOString() };
      return `Ces places partent en boutons sous ton message : ${titresDe(bonnes)}. Son toucher vaut son oui.${motDeLaRepousse(temps.temps)} Écris une ou deux phrases qui l’invitent à toucher celle qui lui convient, ou à écrire une autre date ; ne recopie pas les dates.`;
    }
    if (nom === 'mettre_a_reprogrammer') {
      const r = typeof e?.rdv === 'string' ? await leRdvDuNumeroWa(sb, e.rdv, fiches) : null;
      if (!r) return 'Ce rendez-vous n’est pas à ce numéro : passe la main (motif « question »).';
      /* UN RETARD NE LIBÈRE PAS SA PLACE (20 novembre 2026). */
      if (String(r.data.date ?? '') === aujourdhui && parleDUnRetard(textesPourLeTri(nouveaux))) {
        dis('report · retard, rien de libere');
        return 'Elle parle d’un retard aujourd’hui : sa place ne se libère pas. Appelle `noter_un_retard` avec ce rendez-vous et son heure d’arrivée (l’heure du rendez-vous plus son retard).';
      }
      const fait = await metsAReprogrammerWa(sb, r, 'opale', aujourdhui);
      if (fait === 'non') return 'Ce rendez-vous ne peut pas être reprogrammé ici (passé, clos ou modifié à l’instant) : passe la main (motif « question »).';
      /* LE JOUR APPROCHÉ DE SON RETOUR (16 décembre 2026, « vers le 21 ») : les trois places l'entourent. */
      const autour = estIso(e?.autour) && String(e.autour) >= aujourdhui ? { iso: String(e.autour), heure: String(r.data.time ?? '') } : undefined;
      const places = await placesDuReportDOpale(r, autour);
      if (places.length === 0) return 'Sa place est libérée ; aucune place libre à proposer pour l’instant : dis-lui avec égards que la Maison revient vers elle très vite, et passe la main (motif « question »).';
      issue.boutons = boutonsDe({ rdv: r.id }, places);
      await noteLesPlacesProposeesWa(sb, r, places);
      dis('report · mis a reprogrammer', { places: places.length });
      return `Sa place est libérée : le rendez-vous est à reprogrammer, il n’est pas annulé. Ces places partent en boutons sous ton message : ${titresDe(places)}. Remercie-la de prévenir en une phrase, et invite-la à toucher la place qui lui convient ou à écrire une autre date ; ne recopie pas les dates.`;
    }
    if (nom === 'accommoder') return accommodeDOpale(e);
    if (nom === 'noter_un_retard') { derniereMinute = true; return noteLeRetardDOpale(e); }
    if (nom === 'chercher_des_places') {
      const g = gestesLus(e?.gestes, connus);
      if (g.ids.length === 0) return 'Aucun de ces gestes ne se réserve ici. Reprends les identifiants du catalogue.';
      let places: readonly PlaceLibre[];
      if (typeof e?.rdv === 'string' && e.rdv) {
        const r = await leRdvADeplacer(sb, { rdvId: e.rdv, fiches, aujourdhui, agenda: agenda!.agenda });
        if (!r) return 'Ce rendez-vous ne se déplace pas ici (il n’est pas à ce numéro, ou il est passé ou clos) : passe la main (motif « question »).';
        places = placesDuMaitreWa(agenda!.agenda, r.maitre, { date: r.date, time: r.time, dureeMin: r.dureeMin }, ms, horizonPour(souhaitLu(e ?? {}).jour));
      } else {
        /* Le jour même d'abord, une demi-heure plus tard au plus tôt (18 novembre 2026 ; 30 min depuis le 3 décembre). */
        if (souhaitLu(e ?? {}).jour === aujourdhui) derniereMinute = true;
        const lourde = teteLourde(locksDOpale(e?.pour, e?.locks));
        places = [...placesDuJourMemeWa(agenda!.agenda, g.ids, Date.now(), lourde), ...placesLibres(agenda!.agenda, g.ids, ms, horizonPour(souhaitLu(e ?? {}).jour), undefined, lourde)];
      }
      const dites = placesDites(places, souhaitLu(e ?? {}));
      if (dites.length === 0) return `Aucune place libre d’ici ${horizonPour(souhaitLu(e ?? {}).jour)} jours pour ces gestes. Dis-le avec égards et passe la main (motif « question »).`;
      return `Places libres (${g.ids.map(nomDe).join(' et ')}) :\n${dites.map((p) => `- ${p.iso} ${p.heure} : ${placeDite(p)}`).join('\n')}${g.inconnus.length ? `\n(ignorés, inconnus : ${g.inconnus.join(', ')})` : ''}`;
    }
    if (nom === 'prix') {
      const g = gestesLus(e?.gestes, connus);
      if (g.ids.length === 0) return 'Aucun de ces gestes n’est au catalogue.';
      const f = typeof e?.fiche === 'string' ? ficheDe(e.fiche) : undefined;
      const locks = Number(e?.locks) > 0 ? Math.round(Number(e.locks)) : f?.tete?.locks;
      const longueur = e?.longueur === 'court' || e?.longueur === 'mi-long' || e?.longueur === 'long' ? e.longueur : f?.tete?.longueur;
      const r = prixPour(g.ids, { ...(f?.tete ?? {}), ...(locks ? { locks } : {}), ...(longueur ? { longueur } : {}) }, f?.prixFixes);
      /* DEPUIS QUAND ? : plus de huit semaines de repousse, la reprise coûte la ligne du catalogue de plus ; sans réponse, la question à poser. */
      const questions = questionsAPoser(g.ids.map(gesteNomme));
      const dit = lectureDuDepuisQuand(e?.depuis_quand);
      const enPlus = majorationDeLaReprise(questions.reprise, dit) ? prixDeLaRepousse() : 0;
      if (enPlus > 0) { permis.add(enPlus); if (r.total) permis.add(r.total + enPlus); permetsLaRepriseMajoree(g.ids, e); }
      if (questions.reprise && !dit.reprise) permis.add(prixDeLaRepousse());
      return `${r.lignes.join('\n')}${enPlus > 0 ? `\nRepousse de plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines : la reprise coûte ${prixDitWa(enPlus)} de plus (dis le prix de la reprise ainsi majoré, et pourquoi ; jamais « supplément »)` : ''}${r.total && (g.ids.length > 1 || enPlus > 0) ? `\nEnsemble : ${prixDitWa(r.total + enPlus)}` : ''}${questions.reprise && !dit.reprise ? `\nAu-delà de ${SEMAINES_AVANT_LA_MAJORATION} semaines depuis sa dernière reprise, la reprise coûte ${prixDitWa(prixDeLaRepousse())} de plus : demande-lui de quand date sa dernière reprise de racines, puis rappelle \`prix\` avec \`depuis_quand\`.` : ''}`;
    }
    if (nom === 'proposer_le_rendez_vous') {
      const p0 = propositionLue(e ?? {}, { fiches: fichesIds, connus, aujourdhui, minutesDuJour: minutesACotonou(Date.now()) });
      if (!p0.ok) return p0.pourquoi;
      const temps = tempsDOpale(p0.gestes, e);
      if (!temps.ok) return temps.consigne;
      const p = { ...p0, gestes: temps.gestes };
      if (p.date === aujourdhui) derniereMinute = true;
      if (!await rafraichisLeJour(sb, agenda!, p.date, vue!.oublie)) return 'L’agenda de la Maison ne répond pas en ce moment : passe la main (motif « question »).';
      const lourdeVenue = teteLourde(locksDOpale(p.pour, e?.locks));
      const libre = laPlaceTient(agenda!.agenda, { date: p.date, time: p.heure, serviceIds: p.gestes, ...(lourdeVenue ? { lourde: true } : {}) }, ms, p.date === aujourdhui).ok;
      if (!libre) {
        const proches = placesDites([...placesDuJourMemeWa(agenda!.agenda, p.gestes, Date.now(), lourdeVenue), ...placesLibres(agenda!.agenda, p.gestes, ms, horizonPour(p.date), undefined, lourdeVenue)], { jour: p.date, heure: p.heure }, 3);
        return `Cette place n’est pas libre.${proches.length ? ` Les plus proches :\n${proches.map((x) => `- ${x.iso} ${x.heure} : ${placeDite(x)}`).join('\n')}` : ''}`;
      }
      const dureeMin = dureeDesPrestations(p.gestes, agenda!.agenda.services);
      const f = p.pour === 'nouvelle' ? undefined : ficheDe(p.pour);
      /* Le nombre de locks et la longueur qu'elle a dits, ou estimés sur sa photo. */
      const locksDits = Number(e?.locks) > 0 ? Math.round(Number(e.locks)) : undefined;
      const longueurDite = e?.longueur === 'court' || e?.longueur === 'mi-long' || e?.longueur === 'long' ? e.longueur : undefined;
      const prix = prixPour(p.gestes, { ...(f?.tete ?? {}), ...(locksDits ? { locks: locksDits } : {}), ...(longueurDite ? { longueur: longueurDite } : {}) }, f?.prixFixes);
      const enPlus = temps.temps?.majore ? prixDeLaRepousse() : 0;
      if (enPlus > 0 && prix.total) permis.add(prix.total + enPlus);
      enAttente = { genre: 'pose', pour: p.pour, ...(p.prenom ? { prenom: p.prenom } : {}), ...(p.civilite ? { civilite: p.civilite } : {}), gestes: p.gestes, date: p.date, heure: p.heure, dureeMin, proposeLe: new Date().toISOString(), ...(locksDits ? { locks: locksDits } : {}), ...(temps.temps ? { temps: temps.temps } : {}) };
      const qui = f ? (f.civilite ? appelDe({ name: f.nom, prenomUsage: f.prenomUsage, civilite: f.civilite, auMasculin: f.auMasculin }) : prenomDeLaFicheWa(f))
        : p.prenom && p.civilite ? appelDe({ name: p.prenom, civilite: p.civilite })
          : 'une nouvelle cliente : demande-lui dans ce même message, en une phrase, le prénom à inscrire et « Madame ou Monsieur ? » ; sa réponse vaudra son oui';
      return [
        'Place tenue. Écris-lui le récapitulatif, puis demande-lui de confirmer :',
        `- pour : ${qui}`,
        `- gestes : ${p.gestes.map(nomDe).join(' et ')}`,
        `- quand : ${placeDite({ iso: p.date, heure: p.heure })}`,
        `- durée : ${dureeDiteWa(dureeMin)}`,
        `- prix : ${prix.total ? prixDitWa(prix.total + enPlus) : prix.lignes.join(' ; ') || 'à la Maison'}${enPlus > 0 ? ` (la reprise majorée de ${prixDitWa(enPlus)} : plus de ${SEMAINES_AVANT_LA_MAJORATION} semaines de repousse, dis-le ainsi, jamais « supplément »)` : ''}`,
      ].join('\n');
    }
    if (nom === 'proposer_le_deplacement') {
      const r = typeof e?.rdv === 'string' ? await leRdvADeplacer(sb, { rdvId: e.rdv, fiches, aujourdhui, agenda: agenda!.agenda }) : null;
      if (!r) return 'Ce rendez-vous ne se déplace pas ici (il n’est pas à ce numéro, ou il est passé ou clos) : passe la main (motif « question »).';
      const date = String(e?.date ?? '');
      const heure = String(e?.heure ?? '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(heure) || date <= aujourdhui) return 'La date ou l’heure est illisible, ou c’est aujourd’hui : propose les jours suivants.';
      if (!await rafraichisLeJour(sb, agenda!, date, vue!.oublie)) return 'L’agenda de la Maison ne répond pas en ce moment : passe la main (motif « question »).';
      const tient = laPlaceTientPourLeMaitreWa(agenda!.agenda, r.maitre, { date, time: heure, dureeMin: r.dureeMin }, { date: r.date, time: r.time }, ms);
      if (!tient.ok) return 'Cette place n’est pas libre pour la personne qui la reçoit. Cherche les places avec le rendez-vous (chercher_des_places, champ « rdv »).';
      enAttente = { genre: 'deplacement', rdvId: r.id, updatedAt: r.updatedAt, maitre: r.maitre, clientId: r.clientId, gestes: r.serviceIds, dureeMin: r.dureeMin, avant: { date: r.date, time: r.time }, date, heure, proposeLe: new Date().toISOString() };
      return `Place tenue. Écris-lui le récapitulatif (de ${placeDite({ iso: r.date, heure: r.time })} à ${placeDite({ iso: date, heure })}, ${r.serviceIds.map(nomDe).join(' et ')}), puis demande-lui de confirmer.`;
    }
    if (nom === 'confirmer') {
      const attente = enAttente ?? etatDOpale.enAttente;
      const permisDe = confirmationPermise(attente ?? undefined, premierDuTour, ms);
      if (!permisDe.ok) return permisDe.pourquoi;
      const attendue = attente!;
      if (attendue.genre === 'pose') {
        const f = attendue.pour === 'nouvelle' ? undefined : ficheDe(attendue.pour);
        /* UNE NOUVELLE (18 novembre 2026) : la place était tenue sans son nom ;
           sa réponse le donne, et vaut son oui. Jamais une civilité supposée. */
        let a = attendue;
        if (!f) {
          const inscrite = quiInscrire(attendue, e ?? {});
          if (!inscrite.ok) return inscrite.pourquoi;
          a = { ...attendue, prenom: inscrite.prenom, civilite: inscrite.civilite };
        }
        /* LE JOUR MÊME : il reste au moins une demi-heure avant la place. */
        const jourMeme = a.date === aujourdhui;
        const lourdeVenue = teteLourde(a.locks ?? f?.tete?.locks);
        if (jourMeme && minutesDeHhmm(a.heure) < minutesACotonou(Date.now()) + JOUR_MEME_CONFIRME_MIN) {
          enAttente = null;
          const restent = placesDites([...placesDuJourMemeWa(agenda!.agenda, a.gestes, Date.now(), lourdeVenue), ...placesLibres(agenda!.agenda, a.gestes, ms, horizonPour(a.date), undefined, lourdeVenue)], { jour: a.date, heure: a.heure }, 3);
          return `Cette heure d’aujourd’hui est désormais trop proche pour la préparer.${restent.length ? ` Propose-lui les plus proches :\n${restent.map((x) => `- ${x.iso} ${x.heure} : ${placeDite(x)}`).join('\n')}` : ' Propose les jours suivants (chercher_des_places).'}`;
        }
        const cle = cleCourte(`${tour.waIds[tour.waIds.length - 1] ?? ''}|${a.date}|${a.heure}`);
        const rdvId = `rdv-wa-${cle}`;
        const maintenant = new Date().toISOString();
        const appelDuRdv = f ? (f.civilite ? appelDe({ name: f.nom, prenomUsage: f.prenomUsage, civilite: f.civilite, auMasculin: f.auMasculin }) : prenomDeLaFicheWa(f)) : appelDe({ name: a.prenom ?? '', civilite: a.civilite });
        const ecriture: EcritureDuTour = {
          genre: 'pose',
          rdv: {
            id: rdvId, branchId: agenda!.agenda.branchId, clientId: f?.id ?? '', clientName: f?.nom || a.prenom || 'Réservation WhatsApp',
            serviceIds: gestesAvecLeSupplement(a.gestes, !!a.temps?.majore), date: a.date, time: a.heure, dureeMin: a.dureeMin, status: 'confirmé', source: 'whatsapp',
            creeLe: maintenant, note: ['Pris sur WhatsApp · Opale', noteDuTemps(a.temps?.lignes ?? [])].filter(Boolean).join(' · '), poseePar: OPALE,
            ...(a.locks ? { locksAnnonces: a.locks } : {}),
          } as RdvAPoser,
          ...(f ? {} : {
            demande: {
              id: `dem-wa-${cle}`, genre: 'rdv', createdAt: maintenant, branchId: agenda!.agenda.branchId, prenom: a.prenom ?? '',
              civilite: a.civilite ?? 'madame', telephone: `+${o.numero}`, besoin: 'entretien', source: 'whatsapp',
              serviceIds: [...a.gestes], date: a.date, time: a.heure, apptId: rdvId, consentementLe: tour.quand || maintenant, statut: 'nouvelle',
            } as DemandeAPoser,
          }),
          envoi: {
            id: `conf-${rdvId}-whatsapp`, branchId: agenda!.agenda.branchId, type: 'confirmation', canal: 'whatsapp', apptId: rdvId,
            ...(f ? { clientId: f.id } : {}), prenom: appelDuRdv, numero: `+${o.numero}`, dateRdv: a.date, heure: a.heure,
            moment: placeDite({ iso: a.date, heure: a.heure }), statut: 'en cours', detail: 'dit dans la conversation, par Opale', quand: maintenant,
          } as EnvoiAPoser,
        };
        const verdict = await poseSousVerrou(sb, agenda!, ecriture, vue!.oublie, jourMeme, lourdeVenue);
        dis('opale · pose', { verdict: verdict.ok ? (verdict.verdict ?? 'pose') : verdict.raison });
        if (verdict.ok) {
          issue.issue = { genre: 'pose', rdvId: verdict.id };
          issue.posee = verdict.id;
          issue.alerte = alerteDeLAutomate({ genre: 'pose', prenom: prenomDuNomWa(f?.nom) || a.prenom || prenomPourAlerte, numero: o.numero, date: a.date, time: a.heure });
          enAttente = null;
          return `C’est posé : ${a.gestes.map(nomDe).join(' et ')}, ${placeDite({ iso: a.date, heure: a.heure })}. Confirme-le-lui en une ou deux phrases (le jour avec l’année, l’heure). Aucun autre message de confirmation ne partira.${connaitLeLieu ? '' : ` ${CONSIGNE_DU_PLAN_QUI_SUIT}`}`;
        }
        enAttente = null;
        if (['creneau_pris', 'creneau_plafond', 'creneau_complet', 'creneau_hors_ouverture', 'creneau_ferme', 'creneau_hors_fenetre'].includes(verdict.raison)) {
          const proches = placesDites([...placesDuJourMemeWa(agenda!.agenda, a.gestes, Date.now(), lourdeVenue), ...placesLibres(agenda!.agenda, a.gestes, ms, horizonPour(a.date), undefined, lourdeVenue)], { jour: a.date, heure: a.heure }, 3);
          return `Cette place vient d’être prise.${proches.length ? ` Propose-lui les plus proches :\n${proches.map((x) => `- ${x.iso} ${x.heure} : ${placeDite(x)}`).join('\n')}` : ' Passe la main (motif « question »).'}`;
        }
        return 'Le rendez-vous n’a pas pu être posé. Passe la main (motif « question »).';
      }
      const a = attendue;
      const d: DeplacementAPoser = {
        rdvId: a.rdvId, updatedAt: a.updatedAt, branchId: agenda!.agenda.branchId, clientId: a.clientId, maitre: a.maitre,
        serviceIds: a.gestes, dureeMin: a.dureeMin, avant: a.avant, date: a.date, time: a.heure,
        prenom: prenomDuNomWa(ficheDe(a.clientId)?.nom) || prenomPourAlerte, numero: o.numero,
      };
      const verdict = await deplaceSousVerrou(sb, agenda!, d, vue!.oublie, Date.now(), OPALE);
      dis('opale · deplacement', { verdict: verdict.ok ? verdict.verdict : verdict.raison });
      enAttente = null;
      if (verdict.ok) {
        issue.issue = { genre: 'deplace', rdvId: a.rdvId };
        issue.deplace = d;
        issue.alerte = alerteDeLAutomate({ genre: 'deplace', prenom: d.prenom, numero: o.numero, date: a.date, time: a.heure });
        return `C’est fait. Dis-lui seulement que son rendez-vous est confirmé pour le ${placeDite({ iso: a.date, heure: a.heure })}, en une ou deux phrases ; jamais « déplacé ».`;
      }
      if (verdict.raison === 'remise-perdue') {
        return `Rien n’a bougé : son rendez-vous reste au ${placeDite({ iso: a.avant.date, heure: a.avant.time })}, car à ce nouveau moment la remise de son rendez-vous (Places limitées) ne vaudrait plus. Dis-le-lui en une ou deux phrases, dis que la Maison lui répond dans quelques minutes si elle tient à ce moment, puis passe la main (motif « question »).`;
      }
      return verdict.raison === 'creneau_pris' || verdict.raison === 'creneau_plafond'
        ? 'Cette place vient d’être prise. Cherche à nouveau les places (chercher_des_places, champ « rdv »).'
        : 'Le rendez-vous n’a pas pu être déplacé (il a changé entre-temps). Passe la main (motif « question »).';
    }
    if (nom === 'envoyer_le_plan') {
      const demande = demandeLeCheminWa(nouveaux.map((m) => [m.texte, m.transcription ?? ''].join(' ')).join(' '));
      if (connaitLeLieu && !demande) return 'Elle connaît déjà la Maison : le plan ne part pas. Ne le promets pas.';
      issue.plan = true;
      return 'Le plan et la Maison sur Google Maps partent juste après ton message. Ne les décris pas.';
    }
    if (nom === 'passer_la_main') {
      const motif = motifDOpale(e?.motif) ?? 'question';
      /* LA DERNIÈRE MINUTE (3 décembre 2026, carte D-6) : le jour même, Opale garde la main pour « ce que tu ne sais pas ». */
      if (derniereMinute && motif === 'question') {
        dis('derniere minute · la main ne passe pas');
        return 'Une demande pour le jour même ne passe pas la main : réponds toi-même. Son heure : `accommoder` (elle te dit pourquoi et ce qui tient) ; sinon `chercher_des_places` avec aujourd’hui, puis `proposer_les_places`. Dis la raison en ses mots, puis la place la plus proche. Quand rien ne tient aujourd’hui, l’outil prévient l’équipe lui-même.';
      }
      /* Une photo sans rendez-vous : la main ne passe pas pour elle. Avec
         des mots, les autres motifs (la santé, l'argent, une personne) passent. */
      if (photoRefusee && (motif === 'media' || tourSansUnMot(nouveaux))) { dis('opale · photo sans rendez-vous : la main ne passe pas'); return refusDeLAvisSurPhoto(lienConsultation); }
      issue.issue = { genre: 'main', motif: motifDuFilDOpale(motif) };
      issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale(motif) });
      /* Jamais « dans un instant » (18 novembre 2026) : personne ne le tient
         toujours. Ce qu'Opale sait (un prix, des places) se dit dans le même
         message ; et si personne ne prend la main en dix minutes, elle reprend. */
      return `La main passe à l’équipe. Écris un message bref : une personne de la Maison lui répond ici${reouverture ? `, ${reouverture}` : ' dès que possible'} ; dans le même message, réponds à ce que tu sais déjà (un prix, des places).`;
    }
    if (nom === 'ne_rien_repondre') {
      if (photoRefusee && tourSansUnMot(nouveaux)) return refusDeLAvisSurPhoto(lienConsultation);
      /* ELLE ÉCRIT LA PREMIÈRE (16 décembre 2026) : la Maison ne lui a rien
         écrit depuis douze heures ; le silence est refusé, à toute heure. */
      if (elleEcritLaPremiere({ fil: filLu, nouveaux })) {
        dis('opale · elle ecrit la premiere : le silence est refuse');
        return 'Elle t’écrit la première : la Maison lui répond toujours, de jour comme de nuit. Écris-lui un message bref et utile.';
      }
      issue.silence = true;
      return 'Aucun message ne part. N’écris rien.';
    }
    /* LE DÉMARCHAGE QU'OPALE RECONNAÎT (18 novembre 2026) : « tu dois
       reconnaître que c'est du marketing, qu'on ne leur réponde pas, ça va
       directement à bloquer » (Yéman). Le tri relit ses derniers mots : rangé
       (bloqué, ou une proposition), rien ne part ; sinon, Opale répond. */
    if (nom === 'ranger_un_demarchage') {
      const textes = textesPourLeTri([...filLu, ...nouveaux]);
      const verdict = textes.length > 0 ? await demandeAuTri({ numero: o.numero, textes, relire: true }) : '';
      if (verdictRange(verdict)) {
        issue.silence = true;
        dis('opale · demarchage range par le tri', { verdict });
        return 'Rangé par le tri de la Maison : aucun message ne part. N’écris rien.';
      }
      dis('opale · demarchage non range', { verdict: verdict || 'muet' });
      return 'Le tri de la Maison ne le range pas. Réponds-lui comme à quelqu’un qui ne vient pas pour ses cheveux, ou passe la main (motif « autre-personne »).';
    }
    return 'Outil inconnu.';
  };

  /* ⑦ CLAUDE, ses outils, puis son message. */
  const claude = claudeDOpale();
  const usages: unknown[] = [];
  const questionFranche = estUneQuestionFrancheDOpale(nouveaux.map((m) => m.texte).join(' '));
  /* ⑥ bis « J'AI TERMINÉ » (6 novembre 2026) : la Maison répond elle-même,
     sans Claude, avec le montant et le lien de règlement du rituel du jour
     de CE numéro. Le salut va à la voix du numéro, jamais à un enfant. Sans
     rendez-vous du jour ici, elle demande le code et la main passe à
     l'équipe. Tout autre cas : null, et Opale répond comme d'habitude.
     Lancée dès les fiches lues (③ bis, la voie rapide), attendue ici. */
  const finDuRituel = finEnRoute ? await finEnRoute : null;
  if (laMainEstPassee && !finDuRituel && !repriseDeLaMain) { dis('opale · la main est passee, « j ai termine » sans rendez-vous nomme'); return { pris: false }; }
  if (finDuRituel) {
    issue.texte = finDuRituel.texte;
    if (finDuRituel.lien) issue.lien = finDuRituel.lien;
    if (finDuRituel.sansRdv) {
      issue.issue = { genre: 'main', motif: motifDuFilDOpale('question') };
      issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale('question') });
    }
    dis('opale · fin du rituel', { sansRdv: finDuRituel.sansRdv });
  }
  /* ⑥ ter UN VOCAL QUE LA MAISON N'A PAS COMPRIS (18 novembre 2026) : le
     fon, le bruit, un vocal vide, un moteur muet. Choix de Yéman : la main
     passe SANS RIEN DIRE, avec l'alerte ; une personne l'écoute et répond.
     Claude n'est pas appelé : il n'a rien à lire. */
  const vocalIncompris = !finDuRituel && !o.relance && !o.repriseDeLaMain && vocalIncomprisDansLeTour(nouveaux);
  if (vocalIncompris) {
    issue.silence = true;
    issue.issue = { genre: 'main', motif: motifDuFilDOpale('media') };
    issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale('media') });
    dis('opale · vocal non compris : la main passe sans un mot');
  }
  /* ⑥ quater À REPROGRAMMER (19 novembre 2026) : un toucher de place, et
     « Changer l'heure », se servent par le code ; Claude n'est pas appelé. */
  const parLeCode = !finDuRituel && !vocalIncompris && !o.relance && !o.repriseDeLaMain && !laMainEstPassee ? await servisParLeCode() : false;
  let secours = !claude && !finDuRituel && !vocalIncompris && !parLeCode;
  if (claude && !finDuRituel && !vocalIncompris && !parLeCode) {
    // deno-lint-ignore no-explicit-any
    /* Ses photos, jointes après le contexte, de la plus ancienne à la plus récente. */
    const messages: any[] = [{
      role: 'user',
      content: photos.length === 0 ? contexte : [
        { type: 'text', text: contexte },
        ...photos.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.donnees } })),
      ],
    }];
    let relu = false;
    /* ELLE A PRÉVENU QU'ELLE NE VIENDRA PAS (16 décembre 2026) : les outils
       appelés dans ce tour, et le rappel du code, une fois. */
    const outilsDuTour: string[] = [];
    let absenceRappelee = false;
    /* LE CACHE (1er décembre 2026, audit A8) : les outils et la consigne,
       puis le catalogue (`maisonDOpale`, le même pour toutes, sans heure ni
       fiche), chacun derrière son repère ; et le tour lui-même (le cache
       automatique, `cache_control` en tête de la demande) : du deuxième au
       septième appel d'un même message, son contexte se relit au lieu de se
       repayer. */
    const maisonDuTour = maisonDOpale({ catalogue });
    try {
      for (let i = 0; i <= TOURS_D_OUTILS_AU_PLUS + 1; i += 1) {
        if (Date.now() - debut > DUREE_D_UN_TOUR_D_OPALE_MS || i > TOURS_D_OUTILS_AU_PLUS) { dis('opale · tour trop long'); secours = true; break; }
        const r = await claude.messages.create({
          model: MODELE_D_OPALE, max_tokens: 4000,
          system: [
            { type: 'text', text: consigneDOpale(), cache_control: { type: 'ephemeral' } },
            { type: 'text', text: maisonDuTour, cache_control: { type: 'ephemeral' } },
          ],
          tools: OUTILS_D_OPALE, messages,
          cache_control: { type: 'ephemeral' },
        });
        usages.push(r?.usage);
        if (r?.stop_reason === 'refusal') { dis('opale · refus du modele'); secours = true; break; }
        // deno-lint-ignore no-explicit-any
        const appels = ((r?.content ?? []) as any[]).filter((b) => b?.type === 'tool_use');
        if (r?.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: r.content }); continue; }
        if (appels.length > 0 && r?.stop_reason === 'tool_use') {
          messages.push({ role: 'assistant', content: r.content });
          const resultats = [];
          for (const a of appels) {
            outilsDuTour.push(String(a.name ?? ''));
            const texte = estUnOutilDOpale(a.name) ? await outil(a.name, a.input) : 'Outil inconnu.';
            resultats.push({ type: 'tool_result', tool_use_id: a.id, content: texte });
          }
          messages.push({ role: 'user', content: resultats });
          continue;
        }
        // deno-lint-ignore no-explicit-any
        const texte = ((r?.content ?? []) as any[]).filter((b) => b?.type === 'text').map((b) => String(b.text ?? '')).join('\n').trim();
        if (issue.silence) break;
        /* ELLE A PRÉVENU QU'ELLE NE VIENDRA PAS, ET OPALE N'A RIEN LIBÉRÉ
           (16 décembre 2026, « je prends l'avion aujourd'hui… ce sera pour
           mon retour vers le 21 » : la place du 16 est restée tenue). Le code
           le lui redit une fois, avant que son message parte. */
        const oubliee = !absenceRappelee && !o.relance && !o.repriseDeLaMain
          ? rdvDeLAbsenceOubliee({ textes: textesPourLeTri(nouveaux), rdvs, outils: outilsDuTour, aujourdhui })
          : null;
        if (oubliee) {
          absenceRappelee = true;
          dis('opale · absence annoncee, rien de libere : rappel', { rdv: oubliee });
          messages.push({ role: 'assistant', content: r.content });
          messages.push({ role: 'user', content: rappelDeLAbsence(oubliee) });
          continue;
        }
        const fautes = fautesDOpale(texte, { montantsPermis: permis, questionFranche, enfants: prenomsDesEnfants });
        if (fautes.length === 0) { issue.texte = texte; break; }
        dis('opale · message retenu par les juges', { fautes: fautes.length, relu });
        if (relu) { secours = true; break; }
        relu = true;
        messages.push({ role: 'assistant', content: r.content });
        messages.push({ role: 'user', content: `Ce message ne peut pas partir : ${fautes.join(' ; ')}. Réécris-le, sans rien d’autre que le message.` });
      }
    } catch (e) {
      dis('opale · claude injoignable', { motif: String((e as Error)?.message ?? e).slice(0, 120) });
      secours = true;
    }
    /* Rappelée, elle n'a toujours rien libéré : son message part, et l'équipe
       est prévenue qu'elle a peut-être annoncé son absence (motif « annulation »). */
    if (absenceRappelee && !secours && !issue.silence && issue.issue.genre === 'parle'
      && !outilsDuTour.some((n) => OUTILS_QUI_PRENNENT_L_ABSENCE.includes(n))) {
      dis('opale · absence annoncee, toujours rien de libere : la main passe');
      issue.issue = { genre: 'main', motif: motifDuFilDOpale('annulation') };
      issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: motifDuFilDOpale('annulation') });
    }
  }
  await compteDOpale(sb, usages, ms);
  /* UNE PHOTO SEULE, SANS RENDEZ-VOUS, ET CLAUDE MUET (17 novembre 2026) :
     la ligne de la Maison part, la main ne passe pas. */
  if (secours && !issue.silence && photoRefusee && tourSansUnMot(nouveaux) && issue.issue.genre === 'parle') {
    issue.texte = motDeLaPhotoSansRendezVous(lienConsultation);
    issue.plan = false;
    secours = false;
  }
  if (secours && !issue.silence) {
    const s = secoursDeLaReception(ms, Array.isArray(semaine) ? semaine : [], Array.isArray(exceptions) ? exceptions : []);
    /* Un rendez-vous déjà posé ou déplacé reste : seul son mot manque, le
       secours le dit, et la confirmation officielle prend le relais. */
    issue.texte = s.texte;
    issue.plan = false;
    issue.boutons = undefined;
    if (issue.issue.genre !== 'pose' && issue.issue.genre !== 'deplace') {
      issue.issue = { genre: 'main', motif: 'erreur' };
      issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: 'erreur' });
    }
  }
  if (!issue.silence && !issue.texte.trim()) {
    issue.texte = secoursDeLaReception(ms, Array.isArray(semaine) ? semaine : [], Array.isArray(exceptions) ? exceptions : []).texte;
    if (issue.issue.genre === 'parle') {
      issue.issue = { genre: 'main', motif: 'erreur' };
      issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: 'erreur' });
    }
  }
  /* LE LIEN EST POSÉ PAR LE CODE (17 novembre 2026), jamais laissé au
     modèle : une photo sans rendez-vous, la main n'est pas passée. SAUF
     QUAND ELLE A PROPOSÉ SA PLACE (18 novembre 2026, « Opale ne perd aucun
     rendez-vous ») : son message finit par la place et sa question, le
     rendez-vous est là ; un lien ajouté dessous la ferait hésiter. */
  if (photoRefusee && !finDuRituel && !issue.silence && issue.issue.genre === 'parle' && !enAttente) issue.texte = avecLeLienDeLaConsultation(issue.texte, lienConsultation);
  if (issue.issue.genre === 'parle' && enAttente !== undefined) issue.issue = { genre: 'parle', enAttente };
  /* LA REPRISE D'UNE MAIN QUI RESTE À L'ÉQUIPE (18 novembre 2026) : Opale a
     répondu à ce qu'elle sait ; l'annulation, la santé, l'argent ou la
     personne demandée attendent toujours quelqu'un. Le fil reste marqué
     pour l'équipe, son heure gardée, et l'alarme sonne de nouveau. */
  const repondEnReprise = !!repriseDeLaMain?.resteALEquipe && issue.issue.genre === 'parle';
  if (repondEnReprise) {
    const motif = (fil?.motifMain ?? 'question') as MotifDeLaMain;
    issue.issue = { genre: 'main', motif, ...(enAttente !== undefined ? { enAttente } : {}) };
    if (!issue.silence) issue.alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif });
  }

  /* LE PLAN PART AVEC LE CHEMIN, TOUJOURS (19 novembre 2026, Yéman : « At
     all time this map needs to be attached to the message… when they ask us
     the address »). Posé par le code, plus laissé au modèle : elle demande
     l'adresse, la localisation ou le chemin (un vocal compris), ou le mot
     d'Opale donne l'adresse ou un lien pour venir. Habituée ou non. */
  const textesDuTour = nouveaux.map((m) => [m.texte, m.transcription ?? ''].join(' ')).join(' ');
  if (!issue.silence && (demandeLeCheminWa(textesDuTour) || donneLeChemin(issue.texte, String(agenda?.lignes.branche.data?.address ?? '')))) issue.plan = true;
  /* CHEZ ELLE (8 décembre 2026, « Maison MND at your home ») : tous ses
     rendez-vous à venir sont à domicile, la Maison vient chez elle ; le mot
     d'Opale qui donnerait l'adresse de la Maison n'emporte pas le plan. Si
     elle demande le chemin elle-même, elle l'obtient. */
  const toutChezElle = rdvs.length > 0 && rdvs.every((r) => !!r.lieu);
  if (issue.plan && toutChezElle && !demandeLeCheminWa(textesDuTour)) issue.plan = false;
  /* LE PLAN APRÈS LA RÉSERVATION (1er décembre 2026, Yéman : « à chaque fois
     qu'un nouveau client … a fini de prendre son RDV, il faut automatiquement
     lui envoyer l'itinéraire de la maison. Ne pas attendre que le client
     demande ») : la réservation qu'Opale vient de poser, pour qui ne connaît
     pas encore la Maison, emporte le plan, par le code. Pas sous le mot de
     secours : la confirmation officielle prend alors le relais. */
  if (!issue.silence && !secours && issue.posee && !connaitLeLieu) issue.plan = true;

  /* ⑧ LES MESSAGES, et l'état du fil, À CONDITION, avant qu'ils partent. */
  const sortants: MessageSortant[] = [];
  if (!issue.silence) {
    const etape: EtapeDuFil = issue.issue.genre === 'main' && !repondEnReprise ? 'main' : issue.issue.genre === 'parle' || repondEnReprise ? 'besoin' : 'confirme';
    /* LES PLACES EN BOUTONS (19 novembre 2026) : trois au plus, sous son mot ; son toucher vaut son oui. */
    if (issue.boutons?.length) sortants.push({ forme: 'boutons', etape, corps: issue.texte.trim() || 'Touchez la place qui vous convient, elle est aussitôt réservée.', boutons: issue.boutons.slice(0, 3) });
    else if (issue.lien) {
      /* Le lien de paiement sur son bouton, signé de la devise ; si Meta n'en
         voulait pas d'avance, le même mot, l'adresse en clair. */
      const surLeBouton: MessageSortant = { forme: 'lien', etape, corps: issue.texte.trim(), pied: DEVISE, lien: { titre: issue.lien.titre, url: issue.lien.url } };
      sortants.push(respecteMeta(surLeBouton).length === 0 ? surLeBouton : { forme: 'texte', etape, corps: issue.lien.sansBouton.trim() });
    }
    else sortants.push({ forme: 'texte', etape, corps: issue.texte.trim() });
  }
  if (!issue.silence && issue.plan) {
    const lien = ligneGoogleMapsWa(carte);
    sortants.push({ forme: 'image', etape: 'besoin', corps: '', image: PLAN_POUR_VENIR, accessoire: true });
    /* Le lien pour venir, une fois : pas quand son mot le porte déjà. */
    if (lien && !LIEU_DEJA_DIT.test(issue.texte)) sortants.push({ forme: 'texte', etape: 'besoin', corps: lien, accessoire: true });
  }
  const base = fil ?? etatNeufDuFil(o.numero, new Date(ms).toISOString());
  const etat = etatApresOpale({ ...base, version: versionLue }, {
    issue: issue.issue, waIds: tour.waIds, dernierEntrantQuand: tour.quand, envois: sortants.length, planEnvoye: issue.plan, maintenantMs: Date.now(),
    ...(o.relance ? { relance: true } : {}),
    ...(issue.offre !== undefined ? { offre: issue.offre } : {}),
    ...(derniereMinute ? { derniereMinute: aujourdhui } : {}),
    ...(o.repriseDeLaMain ? { reprise: true } : {}),
  });
  const branchId = agenda?.agenda.branchId ?? titulaire?.branchId ?? null;
  const { data: version, error: errAvance } = await sb.rpc('avance_le_fil', {
    p_numero: o.numero, p_version: versionLue, p_data: etat, p_branch: branchId,
  });
  if (errAvance || typeof version !== 'number') {
    if (errAvance) dis('opale · avance_le_fil refuse', { motif: errAvance.message.slice(0, 120) });
    const tient = errAvance ? true : await laMainTient(sb, o.numero);
    if (!tient && essai === 0 && !issue.posee && !issue.deplace) { dis('opale · le fil a bouge pendant le tour : on rejoue'); return 'rejoue'; }
    dis('opale · le tour se tait', { pourquoi: errAvance ? 'ecriture refusee' : tient ? 'main de l equipe' : 'fil en mouvement', pose: !!issue.posee });
    if (issue.posee) {
      await ditLaConfirmation(sb, issue.posee, { detail: 'la conversation a change de main pendant la pose : le modele de confirmation prend le relais' });
      if (!tient) await rattacheLaPose(sb, o.numero, issue.posee, branchId);
      return { pris: true, ...(issue.alerte ? { alerte: issue.alerte } : {}) };
    }
    if (issue.deplace) {
      await ditLeDeplacementAuxEnvois(sb, issue.deplace, { detail: 'la conversation a change de main pendant le deplacement' }, branchId);
      return { pris: true, ...(issue.alerte ? { alerte: issue.alerte } : {}) };
    }
    return { pris: false };
  }

  /* ⑨ À META, puis la trace, signée Opale. */
  /* La trace porte la voix du numéro : l'adulte, le payeur, ou personne (4 novembre 2026). */
  const clientIdDuFil = ficheQuiParle?.id;
  let refus: MotifDeLaMain | null = null;
  let premier: Rendu | null = null;
  for (const m of sortants) {
    const fautes = respecteMeta(m);
    if (fautes.length > 0) { dis('opale · message retenu par Meta d avance', { fautes: fautes.length }); refus = 'erreur'; break; }
    const rendu = await envoieAGraph(o.jeton, o.phoneId, chargeGraph(m, o.numero));
    await laisseLaTrace(sb, { numero: o.numero, m, rendu, parQui: OPALE, ...(branchId ? { branchId } : {}), ...(clientIdDuFil ? { clientId: clientIdDuFil } : {}) });
    if (!premier) premier = rendu;
    if (!rendu.waId && m.accessoire) continue;
    if (!rendu.waId) { dis('opale · Meta refuse le message', { code: rendu.code ?? null }); refus = 'envoi-refuse'; break; }
  }
  if (issue.posee) await ditLaConfirmation(sb, issue.posee, premier ?? { detail: 'la confirmation n est pas partie dans la conversation' });
  if (issue.deplace) await ditLeDeplacementAuxEnvois(sb, issue.deplace, premier ?? { detail: 'le deplacement n est pas dit dans la conversation' }, branchId);
  let alerte = issue.alerte;
  if (refus) {
    const apres = etatApresOpale({ ...etat, version }, { issue: { genre: 'main', motif: refus }, waIds: [], envois: 0, planEnvoye: false, maintenantMs: Date.now() });
    const { data: v2, error: e2 } = await sb.rpc('avance_le_fil', { p_numero: o.numero, p_version: version, p_data: apres, p_branch: branchId });
    if (e2 || typeof v2 !== 'number') { dis('opale · la main n a pas pu passer apres le refus'); return { pris: false }; }
    alerte = alerteDeLAutomate({ genre: 'main', prenom: prenomPourAlerte, numero: o.numero, motif: refus });
  }
  dis('opale · tour', {
    issue: refus ? 'main' : issue.issue.genre, messages: sortants.length, silence: issue.silence, secours, appels: usages.length, ms: Date.now() - debut,
  });
  return { pris: true, ...(alerte ? { alerte } : {}) };
}

/** LES RELANCES D'OPALE (18 novembre 2026, au sélecteur : « une fois après
    trois heures ») : le cron `opale-relances` passe tous les quarts d'heure,
    de jour. Un fil qu'Opale mène, dont la dernière question attend depuis
    trois heures (`relanceDue`), reçoit UN tour sans message neuf : Claude
    relance, ou se tait (`ne_rien_repondre`) ; dans les deux cas, la relance
    est faite et ne se refait pas avant un nouveau message d'elle. Cinq au
    plus par passage. L'équipe qui a la main, et la main passée : jamais. */
const RELANCES_PAR_PASSAGE = 5;
async function lesRelancesDOpale(sb: Sb, o: { jeton: string; phoneId: string }): Promise<{ relancees: number; vues: number; raison?: string }> {
  const ms = Date.now();
  const min = minutesACotonou(ms);
  if (min < RELANCE_DES_MIN || min >= RELANCE_JUSQU_A_MIN) return { relancees: 0, vues: 0, raison: 'la nuit' };
  if (!o.jeton || !o.phoneId) return { relancees: 0, vues: 0, raison: 'cles Meta absentes' };
  const docs = await litLesDocuments(sb);
  if (!docs) return { relancees: 0, vues: 0, raison: 'documents illisibles' };
  if (reglageDOpale(docs.get(CLE_D_OPALE)).qui !== 'opale') return { relancees: 0, vues: 0, raison: 'l automate repond' };
  const cfg = docs.get('mnd_auto_config') ?? {};
  const reglage = reglageDeLAutomate(cfg?.automateWa);
  const maison = {
    nom: String(docs.get('mnd_house_identity')?.nom ?? '').trim() || 'Maison MND',
    itineraire: typeof cfg?.itineraire === 'string' ? cfg.itineraire : '',
    carte: typeof cfg?.mapsLink === 'string' ? cfg.mapsLink : '',
  };
  const { data, error } = await sb.from('fils_automate').select('id, data').eq('data->>etape', 'besoin')
    .gte('data->>majLe', new Date(ms - FENETRE_WA_MS).toISOString()).limit(60);
  if (error) { dis('relances · fils illisibles', { motif: error.message.slice(0, 120) }); return { relancees: 0, vues: 0, raison: 'fils illisibles' }; }
  let relancees = 0;
  let vues = 0;
  /* AU PLAFOND DU MOIS (1er décembre 2026, audit A8), Claude ne relance
     personne ; la relance du lendemain d'un report, écrite par le code, part. */
  const auPlafond = opaleAuPlafond({ compte: docs.get(CLE_DU_COMPTE_D_OPALE), livre: docs.get('mnd_settings')?.livreDesCredits, mois: instantACotonou(ms).iso.slice(0, 7) }).auPlafond;
  for (const l of (data ?? []) as Ligne[]) {
    if (auPlafond || relancees >= RELANCES_PAR_PASSAGE) break;
    const d = l.data ?? {};
    const numero = numeroWa(String(d.numero ?? ''));
    if (numero.length < 8 || !String(l.id).startsWith('fil-')) continue;
    vues += 1;
    const filLu = await leFilDOpale(sb, numero, ms);
    if (!filLu) continue;
    const due = relanceDue({ etape: String(d.etape ?? ''), relanceLe: d.opale?.relanceLe, fil: filLu, maintenantMs: ms });
    if (!due.due) continue;
    const r = await unTourDOpale(sb, { numero, tiroir: 'clientes', waIds: [], jeton: o.jeton, phoneId: o.phoneId, relance: true }, docs, reglage, maison, 1);
    dis('relance', { pris: r !== 'rejoue' && r.pris });
    if (r !== 'rejoue' && r.pris) relancees += 1;
  }
  /* LA DERNIÈRE MINUTE (3 décembre 2026, carte D-6) : une main passée pour une
     demande du jour même, que personne n'a prise en cinq minutes, se reprend
     sans attendre qu'elle réécrive. Une fois par main passée (`repriseLe`). */
  let reprises = 0;
  const { data: mains, error: errMains } = await sb.from('fils_automate').select('id, data').eq('data->>etape', 'main')
    .gte('data->>majLe', new Date(ms - FENETRE_WA_MS).toISOString()).limit(60);
  if (errMains) dis('derniere minute · mains illisibles', { motif: errMains.message.slice(0, 120) });
  const jour = instantACotonou(ms).iso;
  for (const l of (mains ?? []) as Ligne[]) {
    if (auPlafond || reprises >= RELANCES_PAR_PASSAGE) break;
    const d = l.data ?? {};
    const numero = numeroWa(String(d.numero ?? ''));
    if (numero.length < 8 || !String(l.id).startsWith('fil-')) continue;
    const op = (d.opale ?? {}) as EtatDOpale;
    if (op.derniereMinuteLe !== jour) continue;
    const passeeLe = String(d.mainPasseeLe ?? d.majLe ?? '');
    if (op.repriseLe && Date.parse(op.repriseLe) >= Date.parse(passeeLe)) continue;
    vues += 1;
    const filLu = await leFilDOpale(sb, numero, ms);
    if (!filLu || !laMainNEstPasPrise({ mainPasseeLe: passeeLe, fil: filLu, maintenantMs: ms, jourMeme: true })) continue;
    const r = await unTourDOpale(sb, { numero, tiroir: 'clientes', waIds: [], jeton: o.jeton, phoneId: o.phoneId, repriseDeLaMain: true }, docs, reglage, maison, 1);
    dis('derniere minute · reprise de la main', { pris: r !== 'rejoue' && r.pris });
    if (r !== 'rejoue' && r.pris) reprises += 1;
  }
  /* LES RENDEZ-VOUS À REPROGRAMMER (19 novembre 2026) : leur relance du lendemain. */
  const reports = await lesRelancesDuReport(sb, o, docs, reglage);
  return { relancees: relancees + reports + reprises, vues };
}

/** LA RELANCE DU LENDEMAIN D'UN RENDEZ-VOUS À REPROGRAMMER — 19 novembre
    2026. « La relance de 24 heures plus tard doit être une relance
    intelligente avec de nouvelles dates » (Yéman). Une fois, vers la 23e
    heure après son dernier message (`relanceDuReportDue`, avant que WhatsApp
    ne ferme la conversation), de jour : trois NOUVELLES dates en boutons
    (jamais celles déjà proposées), près de ses habitudes, puis de la date
    perdue ; le mot est écrit par le code. La main de l'équipe tient ; sans
    numéro ou sans place, rien : l'équipe la voit au 7e jour. */
async function lesRelancesDuReport(
  // deno-lint-ignore no-explicit-any
  sb: Sb, o: { jeton: string; phoneId: string }, docs: Map<string, any>, reglage: ReglageDeLAutomate,
): Promise<number> {
  const ms = Date.now();
  const { data, error } = await sb.from('appointments').select('id, data, updated_at').eq('data->>status', 'annulé').limit(300);
  if (error) { dis('report · relances illisibles', { motif: error.message.slice(0, 120) }); return 0; }
  const attente = ((data ?? []) as (Ligne & { updated_at?: string })[])
    .filter((l) => l.data && typeof l.updated_at === 'string' && estAReprogrammer(l.data) && !l.data.refusDuReportLe
      && (!l.data.relanceDuReportLe || !l.data.derniereRelanceDuReportLe));
  /* LA DERNIÈRE RELANCE (20 novembre 2026) : son modèle doit être approuvé chez Meta (le Trône l'a lu). */
  const modeleOuvert = estApprouveChezMeta(docs.get('mnd_modeles_meta'), MODELE_DE_LA_DERNIERE_RELANCE);
  if (attente.length === 0) return 0;
  /* Ses messages des dernières 24 heures, reconnus par la clé du numéro
     (l'ancien et le nouveau plan du Bénin sont la même personne). */
  const { data: recents, error: errRecents } = await sb.from('messages_wa').select('data').eq('data->>sens', 'entrant')
    .gte('data->>quand', new Date(ms - FENETRE_DU_REPORT_MS).toISOString()).limit(1000);
  if (errRecents) { dis('report · messages illisibles', { motif: errRecents.message.slice(0, 120) }); return 0; }
  const derniers = new Map<string, { numero: string; ms: number }>();
  for (const x of (recents ?? []) as Ligne[]) {
    const numero = numeroWa(String(x.data?.numero ?? ''));
    const q = Date.parse(String(x.data?.quand ?? ''));
    if (numero.length < 8 || !Number.isFinite(q)) continue;
    const cle = cleWa(numero);
    if ((derniers.get(cle)?.ms ?? -1) < q) derniers.set(cle, { numero, ms: q });
  }
  let faites = 0;
  for (const l of attente) {
    if (faites >= RELANCES_PAR_PASSAGE) break;
    const r: RdvLuWa = { id: l.id, updatedAt: String(l.updated_at), data: l.data as Record<string, unknown> };
    const clientId = String(r.data.clientId ?? '');
    if (!clientId) continue;
    const { data: fiches } = await sb.from('clients').select('id, data').eq('id', clientId).limit(1);
    const fiche = ((fiches ?? []) as Ligne[])[0]?.data ?? null;
    const tel = numeroWa(String(fiche?.phone ?? ''));
    if (!fiche || tel.length < 8) continue;
    const sien = derniers.get(cleWa(tel));
    if (!relanceDuReportDue({ a: r.data, dernierEntrantMs: sien ? sien.ms : null, maintenantMs: ms })) {
      /* LA DERNIÈRE RELANCE, le matin du 7e jour : un modèle en deux temps
         (« Voir des dates », « Plus tard »), la fenêtre de WhatsApp étant
         fermée. Jamais après un « stop », ni sans modèle approuvé. */
      if (!modeleOuvert || !derniereRelanceDuReportDue({ a: r.data, dernierEntrantMs: sien ? sien.ms : null, maintenantMs: ms })) continue;
      if ((fiche.nouvelles as { par?: unknown } | undefined)?.par === 'stop') continue;
      const { data: mainsD } = await sb.from('fils_automate').select('id, data').eq('id', `main-${tel}`).limit(1);
      if (pauseActive(((mainsD ?? []) as Ligne[])[0]?.data as MainDuFil | undefined, ms)) continue;
      const appelD = fiche.civilite ? appelDe({ name: String(fiche.name ?? ''), prenomUsage: fiche.prenomUsage, civilite: fiche.civilite, auMasculin: fiche.auMasculin })
        : prenomDuNomWa(String(fiche.name ?? '')) || 'Madame, Monsieur';
      const charge = {
        messaging_product: 'whatsapp', to: tel, type: 'template',
        template: {
          name: MODELE_DE_LA_DERNIERE_RELANCE, language: { code: 'fr' },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: appelD }] },
            { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: idDuBoutonDuReport('dates', r.id) }] },
            { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: idDuBoutonDuReport('plus-tard', r.id) }] },
          ],
        },
      };
      const renduD = await envoieAGraph(o.jeton, o.phoneId, charge);
      const traceD: MessageSortant = {
        forme: 'boutons', etape: 'besoin', corps: texteDeLaDerniereRelance(appelD),
        boutons: [{ id: idDuBoutonDuReport('dates', r.id), titre: 'Voir des dates' }, { id: idDuBoutonDuReport('plus-tard', r.id), titre: 'Plus tard' }],
      };
      await laisseLaTrace(sb, { numero: tel, m: traceD, rendu: renduD, clientId, parQui: OPALE, ...(r.data.branchId ? { branchId: String(r.data.branchId) } : {}) });
      if (!renduD.waId) { dis('report · derniere relance refusee par Meta', { code: renduD.code ?? null }); continue; }
      await noteLesPlacesProposeesWa(sb, r, [], false, { derniereRelanceDuReportLe: new Date().toISOString() });
      dis('report · derniere relance');
      faites += 1;
      continue;
    }
    const numero = sien!.numero;
    const { data: mains } = await sb.from('fils_automate').select('id, data').eq('id', `main-${numero}`).limit(1);
    if (pauseActive(((mains ?? []) as Ligne[])[0]?.data as MainDuFil | undefined, ms)) continue;
    const aujourdhui = instantACotonou(ms).iso;
    const lu = await litLAgenda(sb, docs, String(r.data.branchId ?? '') || undefined, aujourdhui, Math.max(joursDeLaFenetre(ms), reglage.horizonJours));
    if (!lu) continue;
    const gestes = gestesDuRdvWa(r);
    const lourde = teteLourde(r.data.locksAnnonces) || teteLourde(fiche.lockCount);
    const habitudes = await habitudesDeLaFicheWa(sb, clientId);
    const candidats = [...placesDuJourMemeWa(lu.agenda, gestes, ms, lourde), ...placesLibres(lu.agenda, gestes, ms, joursDeLaFenetre(ms), undefined, lourde)];
    const places = troisPlacesDuReport(candidats, {
      deja: placesDejaProposees(r.data), perdue: { iso: String(r.data.date ?? ''), heure: String(r.data.time ?? '') }, habitudes,
    });
    if (places.length === 0) continue;
    const appel = fiche.civilite ? appelDe({ name: String(fiche.name ?? ''), prenomUsage: fiche.prenomUsage, civilite: fiche.civilite, auMasculin: fiche.auMasculin }) : '';
    const pres = habitudesDites(habitudes);
    const m: MessageSortant = {
      forme: 'boutons', etape: 'besoin',
      corps: `Bonjour${appel ? ` ${appel}` : ''}, votre rendez-vous vous attend toujours. Voici ${places.length > 1 ? `${places.length} nouvelles places` : 'une nouvelle place'}${pres ? `, choisies près de vos habitudes ${pres}` : ''}. Touchez celle qui vous convient, elle est aussitôt réservée. Une autre date vous arrange ? Écrivez-la-nous.`,
      boutons: places.map((p) => ({ id: idDuBoutonDePlace({ rdv: r.id }, p), titre: titreDuBoutonDePlace(p) })),
    };
    if (respecteMeta(m).length > 0) { dis('report · relance retenue par Meta d avance'); continue; }
    const rendu = await envoieAGraph(o.jeton, o.phoneId, chargeGraph(m, numero));
    await laisseLaTrace(sb, { numero, m, rendu, clientId, parQui: OPALE, ...(r.data.branchId ? { branchId: String(r.data.branchId) } : {}) });
    if (!rendu.waId) { dis('report · relance refusee par Meta', { code: rendu.code ?? null }); continue; }
    await noteLesPlacesProposeesWa(sb, r, places, true);
    dis('report · relance du lendemain', { places: places.length });
    faites += 1;
  }
  return faites;
}

/** LA REPRISE PAR OPALE : « Rendre à Opale » au Trône. Ce qu'elle a écrit
    depuis le dernier mot de la Maison, dans la fenêtre de 24 heures, fait un
    tour ; rien n'attend, elle tient le fil sans un mot. */
async function reprendAvecOpale(
  // deno-lint-ignore no-explicit-any
  sb: Sb, o: { numero: string; tiroir: TiroirDuNumero; jeton: string; phoneId: string }, docs: Map<string, any>, reglage: ReglageDeLAutomate,
): Promise<{ repris: boolean; raison?: string; etape?: string }> {
  const ms = Date.now();
  const { data, error } = await sb.from('messages_wa').select('data').eq('data->>numero', o.numero)
    .gte('data->>quand', new Date(ms - JOUR_WA).toISOString()).order('data->>quand', { ascending: false }).limit(20);
  if (error) return { repris: false, raison: 'messages illisibles' };
  const recents = ((data ?? []) as Ligne[]).map((l) => l.data ?? {});
  const attente: string[] = [];
  /* Le mot qui passait la main (« une personne de la Maison vous répond »,
     d'Opale ou de l'automate) n'a rien répondu (4 novembre 2026, M. R. :
     rendue à Opale, elle ne voyait rien qui attende). */
  for (const d of recents) {
    if (d.sens === 'sortant' && d.etat !== 'non-remis' && d.etape !== 'main') break;
    if (d.sens === 'entrant' && d.waId) attente.unshift(String(d.waId));
  }
  if (attente.length === 0) return { repris: true, etape: 'besoin' };
  /* AU PLAFOND DU MOIS (1er décembre 2026, audit A8) : Claude n'est pas
     appelé ; le prochain message de la cliente ira à l'automate en réserve. */
  if (opaleAuPlafond({ compte: docs.get(CLE_DU_COMPTE_D_OPALE), livre: docs.get('mnd_settings')?.livreDesCredits, mois: instantACotonou(ms).iso.slice(0, 7) }).auPlafond) {
    return { repris: false, raison: 'plafond' };
  }
  const cfg = docs.get('mnd_auto_config') ?? {};
  const maison = {
    nom: String(docs.get('mnd_house_identity')?.nom ?? '').trim() || 'Maison MND',
    itineraire: typeof cfg?.itineraire === 'string' ? cfg.itineraire : '',
    carte: typeof cfg?.mapsLink === 'string' ? cfg.mapsLink : '',
  };
  const r = await unTourDOpale(sb, { ...o, waIds: attente, reprise: true }, docs, reglage, maison, 1);
  if (r === 'rejoue') return { repris: false, raison: 'fil en mouvement' };
  return r.pris ? { repris: true, etape: 'besoin' } : { repris: false, raison: 'rien a reprendre' };
}

/* ══ LES DEMANDES DE L'ÉQUIPE À OPALE — 3 décembre 2026 ══════════════════
   « Je veux avoir la possibilité de faire des demandes à Opale depuis nos
   numéros WhatsApp, du style : change le RDV de X du vendredi 4 décembre au
   samedi 5 décembre à 16 h » (Yéman). Lot 1 : déplacer.

   Les règles vivent dans src/shared/demandes-de-l-equipe-pur.ts (le bloc
   ci-dessous, recopié par terminer-copie-serveur.mjs). Ici, la base, Claude
   et Meta :
     · les messages de CET appel, pris sous condition (`demandeDeLEquipe`
       posé sur la ligne) : un second appel ne les rejoue pas ;
     · qui écrit (`tete_du_numero`, puis son rôle dans `team`) ;
     · Claude lit le texte (ou le vocal compris) avec le calendrier, rien
       d'autre ; la cliente se retrouve ici, sur les rendez-vous à venir ;
     · la place se juge sur l'agenda du serveur, pour SON maître, sa propre
       place rendue libre (`laPlaceTientPourLeMaitreWa`, le jour même permis
       à une heure pas encore commencée) ;
     · « Confirmer » relit le rendez-vous (`vuMs`), rejuge la place sur un
       agenda frais, puis écrit SOUS CONDITION (`updated_at` inchangé) ; le
       garde de la base (`une_place_en_ligne`) recontrôle l'écriture.

   POURQUOI PAS `deplace_si_libre` : il signe « site », compte la cliente
   (deux déplacements au plus depuis le site) et refuse le jour même. Un
   déplacement de l'équipe n'est rien de cela. On suit le chemin d'Opale
   (`deplaceSousVerrou`), signé « equipe ».

   LA CLIENTE (lot 1b) : confirmation-rdv voit le déplacement signé
   « equipe » et lui renvoie sa confirmation à la nouvelle place, par le
   modèle approuvé, sous une clé neuve (`cleDeLaConfirmation`) ; une
   proposition de la Maison reçoit sa proposition ; un rendez-vous en attente,
   rien. Le « C'est fait » dit à l'équipe ce qu'elle reçoit. */
/* ⟨demandes-de-l-equipe⟩ */
/** Le préfixe des boutons des demandes de l'équipe : « MND:EQ|… ». */
export const PREFIXE_DE_LA_DEMANDE = 'MND:EQ|';

/** Le modèle qui lit la demande : court et sûr, une seule lecture. */
export const MODELE_DE_LA_DEMANDE = 'claude-haiku-5-5';

/** Combien de jours le calendrier donné à Claude couvre. */
export const JOURS_DU_CALENDRIER_DEM = 120;

/** Sans accents, en minuscules ; les lettres fon se lisent comme leurs
    sœurs latines (ɔ → o, ɛ → e, ɖ → d). */
export const sansAccentsDem = (s: unknown): string => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[ɔƆ]/g, 'o').replace(/[ɛƐ]/g, 'e').replace(/[ɖƉ]/g, 'd')
  .toLowerCase();

/** QUI PEUT DEMANDER : un rôle de l'équipe qui tient les rendez-vous
    (praticien, maître, gérant, direction, fondateur, accueil). Jamais
    l'entretien ni un stage ; un rôle inconnu non plus. */
export function peutDemanderAOpale(role: unknown): boolean {
  const r = sansAccentsDem(role).trim();
  if (!r) return false;
  if (/entretien|stagi|menage|gardien|securite|chauffeur/.test(r)) return false;
  return /praticien|maitre|gerant|direct|fondat|souverain|accueil/.test(r);
}

/** LE TRI D'AVANT CLAUDE : un message qui parle d'un rendez-vous, ou qui
    porte un verbe, un jour et une heure. Le reste ne coûte aucun appel et
    suit son chemin d'avant. Claude juge ensuite. */
export function ressembleAUneDemande(texte: unknown): boolean {
  const t = sansAccentsDem(texte).replace(/[’']/g, ' ');
  if (t.replace(/\s+/g, '').length < 6) return false;
  const rdv = /\b(rdv|rendez[\s-]?vous|seance|rituel)\b/.test(t);
  const verbe = /\b(deplac|decal|chang|report|avanc|recul|boug|pass|mets?\b|reprogramm|pos|reserv|prochain)/.test(t);
  const heure = /\b\d{1,2}\s?(h|:)\s?\d{0,2}/.test(t);
  const jour = /\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|aujourd|janv(ier)?|fevr?(ier)?|mars|avr(il)?|mai|juin|juil(let)?|aout|sept(embre)?|oct(obre)?|nov(embre)?|dec(embre)?)\b/.test(t)
    || /\b\d{1,2}[/.-]\d{1,2}\b/.test(t);
  return (rdv && (verbe || heure || jour)) || (verbe && heure && jour);
}

export type GesteDeLaDemande = 'deplacer' | 'poser' | 'encaisser' | 'aucune';
export type DemandeLue = {
  geste: GesteDeLaDemande;
  /** Le nom tel qu'écrit, sans civilité ; vide quand le message ne le dit pas. */
  cliente: string;
  /** Le jour et l'heure ACTUELS du rendez-vous, quand le message les dit. */
  depuisDate?: string;
  depuisHeure?: string;
  /** Le nouveau jour et la nouvelle heure. */
  versDate?: string;
  versHeure?: string;
  /** Le rituel nommé (lot 2), tel qu'écrit. */
  rituel?: string;
};

const DATE_DEM = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_DEM = /^\d{2}:\d{2}$/;

/** Une date AAAA-MM-JJ qui existe, ou rien. */
export function dateValideDem(s: unknown): string | undefined {
  const t = String(s ?? '').trim();
  if (!DATE_DEM.test(t)) return undefined;
  const d = new Date(`${t}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : undefined;
}

/** Une heure HH:MM (« 9:30 », « 16h », « 16h30 » se lisent), ou rien. */
export function heureValideDem(s: unknown): string | undefined {
  const m = /^(\d{1,2})\s?(?::|h)\s?(\d{2})?$/i.exec(String(s ?? '').trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? '0');
  if (h > 23 || mi > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}

/** CE QUE CLAUDE A LU, relu par le code : un geste connu, des dates qui
    existent, des heures sur 24 h. Ce qui ne se relit pas tombe. */
export function demandeLue(brut: unknown): DemandeLue | null {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const b = brut as Record<string, unknown>;
  const geste: GesteDeLaDemande = b.geste === 'deplacer' || b.geste === 'poser' || b.geste === 'encaisser' ? b.geste : 'aucune';
  const cliente = String(b.cliente ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const out: DemandeLue = { geste, cliente };
  const dd = dateValideDem(b.depuisDate);
  const dh = heureValideDem(b.depuisHeure);
  const vd = dateValideDem(b.versDate);
  const vh = heureValideDem(b.versHeure);
  if (dd) out.depuisDate = dd;
  if (dh) out.depuisHeure = dh;
  if (vd) out.versDate = vd;
  if (vh) out.versHeure = vh;
  const rituel = String(b.rituel ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (rituel) out.rituel = rituel;
  return out;
}

/** Les minutes d'une heure HH:MM, ou -1. */
export const minutesDem = (hhmm: unknown): number => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};

/** Le jour à Cotonou (UTC+1, sans heure d'été). */
export const jourDeCotonouDem = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);
/** Les minutes écoulées du jour à Cotonou. */
export const minutesDeCotonouDem = (ms: number): number => {
  const d = new Date(ms + 3_600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

const JOURS_LONGS_DEM = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURTS_DEM = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS_LONGS_DEM = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS_DEM = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** « 16 h », « 9 h 30 ». */
export function heureDeLaDemande(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? ''));
  if (!m) return String(hhmm ?? '');
  return Number(m[2]) > 0 ? `${Number(m[1])} h ${m[2]}` : `${Number(m[1])} h`;
}

/** « vendredi 4 décembre 2026 », « mardi 1er décembre 2026 ». */
export function jourLongDeLaDemande(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const n = d.getUTCDate();
  return `${JOURS_LONGS_DEM[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS_LONGS_DEM[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « ven. 4 déc. », l'année seulement quand elle n'est pas celle d'aujourd'hui. */
export function jourCourtDeLaDemande(iso: string, aujourdhui: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(d.getTime())) return iso;
  const annee = d.getUTCFullYear();
  return `${JOURS_COURTS_DEM[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_COURTS_DEM[d.getUTCMonth()]}${String(annee) !== aujourdhui.slice(0, 4) ? ` ${annee}` : ''}`;
}

/** « ven. 4 déc. 16 h » : une place dans le corps d'un message. */
export const placeCourteDem = (p: { date: string; time: string }, aujourdhui: string): string =>
  `${jourCourtDeLaDemande(p.date, aujourdhui)} ${heureDeLaDemande(p.time)}`;

/** « vendredi 4 décembre 2026 à 16 h ». */
export const placeLongueDem = (p: { date: string; time: string }): string =>
  `${jourLongDeLaDemande(p.date)} à ${heureDeLaDemande(p.time)}`;

/** LE TITRE D'UN BOUTON, 20 signes au plus (la limite de Meta) :
    « ven. 4 déc. 16 h 30 », sinon « 04/12 16 h 30 ». */
export function titreDePlaceDem(p: { date: string; time: string }): string {
  const d = new Date(`${p.date}T12:00:00Z`);
  const h = heureDeLaDemande(p.time);
  if (!Number.isFinite(d.getTime())) return `${p.date} ${h}`.slice(0, 20);
  const long = `${JOURS_COURTS_DEM[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_COURTS_DEM[d.getUTCMonth()]} ${h}`;
  if (long.length <= 20) return long;
  return `${p.date.slice(8, 10)}/${p.date.slice(5, 7)} ${h}`.slice(0, 20);
}

/** Le calendrier que Claude lit : une ligne par jour, d'aujourd'hui à
    `jours`, pour qu'un « vendredi 4 décembre » se résolve en date sans
    calcul. */
export function calendrierDeLaDemande(ms: number, jours = JOURS_DU_CALENDRIER_DEM): string {
  const aujourdhui = jourDeCotonouDem(ms);
  const base = new Date(`${aujourdhui}T12:00:00Z`).getTime();
  const lignes: string[] = [];
  for (let i = 0; i <= jours; i += 1) {
    const d = new Date(base + i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const n = d.getUTCDate();
    const dit = `${JOURS_LONGS_DEM[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS_LONGS_DEM[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    lignes.push(`${iso} : ${dit}${i === 0 ? ' (aujourd’hui)' : i === 1 ? ' (demain)' : ''}`);
  }
  return lignes.join('\n');
}

/** LA CONSIGNE : lire, jamais répondre. Le texte part tel quel. */
export const CONSIGNE_DE_LA_DEMANDE = [
  'Tu lis le message qu’une personne de l’équipe de la Maison MND (soin de locks, Cotonou) envoie à l’assistant de la Maison. Tu ne réponds rien : tu appelles l’outil `lire_la_demande`, une seule fois.',
  'geste « deplacer » : elle demande de changer le jour ou l’heure (ou les deux) d’un rendez-vous existant d’une cliente.',
  'geste « poser » : elle demande de poser un NOUVEAU rendez-vous pour une cliente (le prochain rendez-vous, un rendez-vous à réserver). Un message qui dit aussi un paiement (« 20000F Momo ») et un prochain rendez-vous est « poser » : lis seulement la partie du prochain rendez-vous.',
  'geste « encaisser » : elle dit qu’une cliente a réglé son rendez-vous d’aujourd’hui (un montant, et souvent un moyen : espèces, MoMo, le lien). S’il dit aussi un prochain rendez-vous, c’est « poser ».',
  'Pour « encaisser » : montantXof, tout l’argent reçu, pourboire compris, en francs (« 22000F », « 22 000 », « 22k » → 22000) ; pourboireXof, le pourboire dit ; remiseXof (en francs) ou remisePct (en pourcentage), la remise dite ; finHeure, l’heure de fin dite (« fini à 11h15 » → 11:15) ; depuisHeure, l’heure du rendez-vous si elle est dite (« le RDV de 8h30 ») ; reference, la référence de la transaction MTN ou le nom de l’expéditrice, s’ils sont dits.',
  'moyen : « especes » (espèces, cash, liquide) ; « momo » (MoMo, MTN, mobile money, sur le MoMoPay ou le compte de la Maison) ; « momo-employe » (envoyé sur le numéro personnel de qui écrit : « sur mon numéro », « sur mon MoMo ») ; « lien » (payé par le lien de règlement ou la demande de paiement de la Maison) ; « inconnu » si rien n’est dit. compte : « momopay » (MoMoPay, le code marchand) ou « momo-prive » (MoMo Privé), vide sinon.',
  'geste « aucune » : tout le reste. Une conversation, une question, un message sans demande. Un rendez-vous de la personne elle-même (« mon rendez-vous », « je voudrais venir ») est « aucune ».',
  'cliente : le nom de la cliente tel qu’il est écrit (prénom, nom, ou les deux), sans civilité (ni Mme, ni M.). Vide si le message ne nomme personne.',
  'depuisDate et depuisHeure : le jour et l’heure ACTUELS du rendez-vous à déplacer, seulement si le message les dit (« le RDV de vendredi 10 h »).',
  'versDate et versHeure : le NOUVEAU jour et la NOUVELLE heure. Une heure seule (« le RDV de 15 h passe à 16 h 30 ») : versHeure seul. Un jour seul (« même heure, mais le 9 ») : versDate seul.',
  'Les dates au format AAAA-MM-JJ, prises dans le calendrier ci-dessous : « vendredi 4 décembre », « samedi », « demain » s’y lisent. Une date sans année est la prochaine à venir. N’invente aucune date : sans jour dit, laisse vide.',
  'Les heures au format HH:MM sur 24 h : « 16h » → 16:00, « 9h30 » → 09:30, « 2h de l’après-midi » → 14:00.',
  'rituel : la prestation nommée pour un nouveau rendez-vous (« reprise », « resserrage »), telle qu’écrite ; vide sinon.',
].join('\n');

/** L'OUTIL, à sortie structurée. */
export const OUTIL_DE_LA_DEMANDE = {
  name: 'lire_la_demande',
  description: 'Ce que demande le message de l’équipe, lu tel quel.',
  input_schema: {
    type: 'object',
    properties: {
      geste: { type: 'string', enum: ['deplacer', 'poser', 'encaisser', 'aucune'] },
      cliente: { type: 'string', description: 'Le nom de la cliente tel qu’écrit, sans civilité ; vide si personne n’est nommé.' },
      depuisDate: { type: 'string', description: 'AAAA-MM-JJ : le jour actuel du rendez-vous, s’il est dit.' },
      depuisHeure: { type: 'string', description: 'HH:MM : l’heure actuelle du rendez-vous, si elle est dite.' },
      versDate: { type: 'string', description: 'AAAA-MM-JJ : le nouveau jour.' },
      versHeure: { type: 'string', description: 'HH:MM : la nouvelle heure.' },
      rituel: { type: 'string', description: 'La prestation nommée pour un nouveau rendez-vous, telle qu’écrite.' },
      montantXof: { type: 'number', description: 'Encaisser : tout l’argent reçu, pourboire compris, en francs.' },
      moyen: { type: 'string', enum: ['especes', 'momo', 'momo-employe', 'lien', 'inconnu'] },
      compte: { type: 'string', enum: ['momopay', 'momo-prive', ''] },
      pourboireXof: { type: 'number', description: 'Encaisser : le pourboire dit, compris dans le montant.' },
      remiseXof: { type: 'number', description: 'Encaisser : la remise dite en francs.' },
      remisePct: { type: 'number', description: 'Encaisser : la remise dite en pourcentage.' },
      reference: { type: 'string', description: 'Encaisser : la référence MTN, ou le nom de l’expéditrice.' },
      finHeure: { type: 'string', description: 'Encaisser : HH:MM, l’heure de fin dite.' },
    },
    required: ['geste', 'cliente'],
  },
} as const;

/** Un rendez-vous tel que la demande le voit : ses champs, et le nom de sa fiche. */
export type RdvDeLaDemande = {
  id: string; date: string; time: string; status: string; clientId: string;
  nom: string; prenomUsage?: string; updatedAt: string; master: string; serviceIds: string[];
  /** Une proposition de la Maison (« suggéré »), pas encore acceptée par elle. */
  suggere?: boolean;
};

/** Les mots d'un nom, sans accents, de deux lettres au moins, sans civilité. */
export const motsDuNomDem = (s: unknown): string[] => sansAccentsDem(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .filter((m) => m.length >= 2 && !['mme', 'madame', 'mlle', 'mademoiselle', 'monsieur', 'mr'].includes(m));

/** La distance d'édition (insertion, suppression, substitution, deux
    lettres voisines échangées). */
export function ecartDeLettresDem(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cout);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** UN MOT CHERCHÉ FACE À UN MOT DU NOM : 3 le même, 2 son début (trois
    lettres au moins), 1 à une lettre près (deux à partir de huit lettres),
    0 non. Une faute de frappe ne perd pas la cliente ; le récapitulatif la
    montre avant que rien ne bouge. */
export function accordDuMotDem(cherche: string, mot: string): number {
  if (cherche === mot) return 3;
  if (cherche.length >= 3 && mot.startsWith(cherche)) return 2;
  const tolere = cherche.length >= 8 ? 2 : cherche.length >= 4 ? 1 : 0;
  return tolere > 0 && Math.abs(cherche.length - mot.length) <= tolere && ecartDeLettresDem(cherche, mot) <= tolere ? 1 : 0;
}

/** LE NOM CHERCHÉ FACE À UNE FICHE : chaque mot cherché doit trouver un mot
    de son nom ou de son prénom d'usage ; la note est la plus faible. 0 : ce
    n'est pas elle. */
export function accordDuNomDem(cherche: unknown, nom: unknown, prenomUsage?: unknown): number {
  const voulus = motsDuNomDem(cherche);
  if (voulus.length === 0) return 0;
  const siens = [...motsDuNomDem(nom), ...motsDuNomDem(prenomUsage)];
  if (siens.length === 0) return 0;
  let note = 3;
  for (const v of voulus) {
    const n = Math.max(0, ...siens.map((s) => accordDuMotDem(v, s)));
    if (n === 0) return 0;
    note = Math.min(note, n);
  }
  return note;
}

/** « Awa K. » : le prénom d'usage (sinon le premier mot), et l'initiale du dernier mot. */
export function nomCourtDem(nom: unknown, prenomUsage?: unknown): string {
  const mots = String(nom ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const prenom = String(prenomUsage ?? '').replace(/\s+/g, ' ').trim() || mots[0] || 'la cliente';
  const dernier = mots.length > 1 ? mots[mots.length - 1] : '';
  return dernier && !prenom.includes(dernier) ? `${prenom} ${dernier.charAt(0).toUpperCase()}.` : prenom;
}

const parDateDem = (a: { date: string; time: string }, b: { date: string; time: string }): number =>
  (a.date < b.date ? -1 : a.date > b.date ? 1 : minutesDem(a.time) - minutesDem(b.time));

/** Un rendez-vous encore à venir : confirmé ou en attente, d'un jour à venir,
    ou d'aujourd'hui à une heure pas encore commencée. */
export const encoreAVenirDem = (r: { status: string; date: string; time: string }, aujourdhui: string, maintenantMin: number): boolean =>
  ['confirmé', 'en attente'].includes(r.status) && DATE_DEM.test(r.date) && HEURE_DEM.test(r.time)
  && (r.date > aujourdhui || (r.date === aujourdhui && minutesDem(r.time) > maintenantMin));

export type RendezVousDeLaDemande =
  | { genre: 'introuvable' }
  | { genre: 'plusieurs'; rdvs: RdvDeLaDemande[] }
  | { genre: 'un'; rdv: RdvDeLaDemande };

/** LE RENDEZ-VOUS DÉSIGNÉ : la cliente par son nom (la meilleure note
    seulement), au jour dit s'il l'est, à l'heure dite si une seule y répond ;
    sans jour dit, le prochain de chaque fiche. Sans nom, un jour ET une heure
    désignent le rendez-vous de cette place. Trois au plus à choisir. */
export function leRendezVousDeLaDemande(o: {
  lue: DemandeLue; rdvs: readonly RdvDeLaDemande[]; aujourdhui: string; maintenantMin: number;
}): RendezVousDeLaDemande {
  let vus = o.rdvs.filter((r) => encoreAVenirDem(r, o.aujourdhui, o.maintenantMin));
  if (o.lue.cliente && motsDuNomDem(o.lue.cliente).length > 0) {
    const notes = vus.map((r) => ({ r, n: accordDuNomDem(o.lue.cliente, r.nom, r.prenomUsage) })).filter((x) => x.n > 0);
    const meilleure = Math.max(0, ...notes.map((x) => x.n));
    vus = notes.filter((x) => x.n === meilleure).map((x) => x.r);
  } else if (!(o.lue.depuisDate && o.lue.depuisHeure)) {
    return { genre: 'introuvable' };
  }
  if (o.lue.depuisDate) vus = vus.filter((r) => r.date === o.lue.depuisDate);
  if (o.lue.depuisHeure) {
    const aLHeure = vus.filter((r) => r.time === o.lue.depuisHeure);
    if (aLHeure.length > 0 || !o.lue.cliente) vus = aLHeure;
  }
  vus = [...vus].sort(parDateDem);
  if (!o.lue.depuisDate) {
    const fiches = new Set<string>();
    vus = vus.filter((r) => {
      if (fiches.has(r.clientId)) return false;
      fiches.add(r.clientId);
      return true;
    });
  }
  if (vus.length === 0) return { genre: 'introuvable' };
  if (vus.length === 1) return { genre: 'un', rdv: vus[0] };
  return { genre: 'plusieurs', rdvs: vus.slice(0, 3) };
}

export type CibleDuDeplacement =
  | { ok: true; date: string; time: string }
  | { ok: false; pourquoi: 'sans-cible' | 'meme-place' | 'passee' };

/** OÙ LE DÉPLACER : le jour dit (sinon le sien), l'heure dite (sinon la
    sienne). Rien de dit, la même place, ou une place passée : pas de cible. */
export function cibleDuDeplacement(
  rdv: { date: string; time: string }, lue: DemandeLue, aujourdhui: string, maintenantMin: number,
): CibleDuDeplacement {
  if (!lue.versDate && !lue.versHeure) return { ok: false, pourquoi: 'sans-cible' };
  const date = lue.versDate ?? rdv.date;
  const time = lue.versHeure ?? rdv.time;
  if (date === rdv.date && time === rdv.time) return { ok: false, pourquoi: 'meme-place' };
  if (date < aujourdhui || (date === aujourdhui && minutesDem(time) <= maintenantMin)) return { ok: false, pourquoi: 'passee' };
  return { ok: true, date, time };
}

/** LES PLACES LES PLUS PROCHES de la place voulue : le même jour d'abord
    (l'heure la plus proche), puis les jours les plus proches (après avant
    avant à égalité), l'heure la plus proche de la voulue. */
export function placesLesPlusProchesDem(
  places: readonly { iso: string; heure: string }[], voulue: { date: string; time: string }, auPlus = 3,
): { iso: string; heure: string }[] {
  const jour = (iso: string): number => Math.round(new Date(`${iso}T12:00:00Z`).getTime() / 86_400_000);
  const v = minutesDem(voulue.time);
  const jv = jour(voulue.date);
  const cle = (p: { iso: string; heure: string }): number => {
    const ecartJ = jour(p.iso) - jv;
    return (ecartJ === 0 ? 0 : 1) * 1e9 + Math.abs(ecartJ) * 1e6 + (ecartJ < 0 ? 5e5 : 0) + Math.abs(minutesDem(p.heure) - v) * 2 + (minutesDem(p.heure) < v ? 1 : 0);
  };
  const vus = new Set<string>();
  return [...places]
    .filter((p) => DATE_DEM.test(p.iso) && HEURE_DEM.test(p.heure))
    .sort((a, b) => cle(a) - cle(b))
    .filter((p) => {
      const k = `${p.iso} ${p.heure}`;
      if (vus.has(k)) return false;
      vus.add(k);
      return true;
    })
    .slice(0, auPlus);
}

export type BoutonDeLaDemande =
  | { geste: 'deplacer'; rdvId: string; date: string; time: string; vuMs: number }
  | { geste: 'choisir'; rdvId: string; date?: string; time?: string }
  | { geste: 'annuler' };

const ID_DU_RDV_DEM = /^[A-Za-z0-9_.:-]{1,120}$/;

/** L'identifiant d'un bouton, sans état : « MND:EQ|D|<rdv>|<jour>|<heure>|<vu> »,
    « MND:EQ|C|<rdv>|<jour ou ->|<heure ou -> », « MND:EQ|X ». */
export function idDuBoutonDeLaDemande(b: BoutonDeLaDemande): string {
  if (b.geste === 'annuler') return `${PREFIXE_DE_LA_DEMANDE}X`;
  if (b.geste === 'choisir') return `${PREFIXE_DE_LA_DEMANDE}C|${b.rdvId}|${b.date ?? '-'}|${b.time ?? '-'}`;
  return `${PREFIXE_DE_LA_DEMANDE}D|${b.rdvId}|${b.date}|${b.time}|${Math.round(b.vuMs)}`;
}

/** Un bouton des demandes, relu ; `null` pour tout autre identifiant ou un
    identifiant abîmé. */
export function lisLeBoutonDeLaDemande(id: unknown): BoutonDeLaDemande | null {
  const s = String(id ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p[0] === 'X' && p.length === 1) return { geste: 'annuler' };
  if (p[0] === 'C' && p.length === 4 && ID_DU_RDV_DEM.test(p[1])) {
    const date = p[2] === '-' ? undefined : dateValideDem(p[2]);
    const time = p[3] === '-' ? undefined : heureValideDem(p[3]);
    if ((p[2] !== '-' && !date) || (p[3] !== '-' && !time)) return null;
    return { geste: 'choisir', rdvId: p[1], ...(date ? { date } : {}), ...(time ? { time } : {}) };
  }
  if (p[0] === 'D' && p.length === 5 && ID_DU_RDV_DEM.test(p[1]) && /^\d{10,15}$/.test(p[4])) {
    const date = dateValideDem(p[2]);
    const time = heureValideDem(p[3]);
    if (!date || !time || p[3] !== time) return null;
    return { geste: 'deplacer', rdvId: p[1], date, time, vuMs: Number(p[4]) };
  }
  return null;
}

export const estUnBoutonDeLaDemande = (id: unknown): boolean => String(id ?? '').startsWith(PREFIXE_DE_LA_DEMANDE);

/** Pourquoi une place ne tient pas, en mots. */
export function raisonDeLaPlaceDem(raison: string): string {
  switch (raison) {
    case 'creneau_pris': return 'la place est prise';
    case 'creneau_plafond': return 'la journée est pleine';
    case 'creneau_hors_ouverture': return 'c’est hors des heures d’ouverture (jamais avant 8 h 30)';
    case 'creneau_ferme': return 'la Maison est fermée ce jour-là';
    case 'creneau_hors_fenetre': return 'ce jour est trop loin, ou déjà passé';
    case 'creneau_invalide': return 'ce jour ou cette heure ne se lit pas';
    default: return 'la place n’est pas libre';
  }
}

/** LE RÉCAPITULATIF, avant « Confirmer ». */
export function texteDuRecapitulatifDem(o: {
  qui: string; rituel: string; de: { date: string; time: string }; vers: { date: string; time: string };
  aujourdhui: string; enAttente?: boolean; suggere?: boolean;
}): string {
  const etat = o.suggere ? ' (une proposition de la Maison, pas encore acceptée)' : o.enAttente ? ' (encore en attente de son oui)' : '';
  return [
    `Déplacer le rendez-vous de ${o.qui}${o.rituel ? ` · ${o.rituel}` : ''}${etat} :`,
    `${placeCourteDem(o.de, o.aujourdhui)} → ${placeCourteDem(o.vers, o.aujourdhui)}.`,
    'La place est libre. Touchez « Confirmer » pour le déplacer.',
  ].join('\n');
}

/** La place voulue ne tient pas : les plus proches, en boutons. */
export function texteDesPlacesProchesDem(o: { qui: string; voulue: { date: string; time: string }; raison: string; places: number }): string {
  const tete = `Le ${placeLongueDem(o.voulue)} n’est pas possible pour le rendez-vous de ${o.qui} : ${raisonDeLaPlaceDem(o.raison)}.`;
  return o.places > 0
    ? `${tete}\nVoici les places libres les plus proches : touchez-en une pour le déplacer.`
    : `${tete}\nAucune place libre tout près : écrivez un autre jour ou une autre heure.`;
}

/** Plusieurs rendez-vous répondent : lequel ? */
export function texteDesRendezVousTrouvesDem(o: { cherche: string; rdvs: readonly RdvDeLaDemande[]; aujourdhui: string }): string {
  const lignes = o.rdvs.map((r, i) => `${i + 1}. ${nomCourtDem(r.nom, r.prenomUsage)}, ${placeCourteDem(r, o.aujourdhui)}`);
  return [`Plusieurs rendez-vous répondent à « ${o.cherche || 'cette place'} ». Lequel ?`, ...lignes].join('\n');
}

/** Le titre du bouton d'un rendez-vous à choisir : « 1 · ven. 4 déc. 10 h ». */
export const titreDuRendezVousDem = (r: { date: string; time: string }, rang: number): string =>
  `${rang} · ${titreDePlaceDem(r)}`.slice(0, 20);

/** Aucun rendez-vous ne répond. */
export function texteIntrouvableDem(o: { cherche: string; depuisDate?: string }): string {
  const qui = o.cherche ? `de « ${o.cherche} »` : 'à cette place';
  return `Je ne trouve aucun rendez-vous à venir ${qui}${o.depuisDate ? ` le ${jourLongDeLaDemande(o.depuisDate)}` : ''}. Écrivez son prénom et son nom comme sur sa fiche, et le jour de son rendez-vous.`;
}

/** Le rendez-vous est trouvé, mais rien ne dit où le déplacer. */
export function texteSansCibleDem(o: { qui: string; de: { date: string; time: string }; pourquoi: 'sans-cible' | 'meme-place' | 'passee'; aujourdhui: string }): string {
  const ici = `le rendez-vous de ${o.qui} (${placeCourteDem(o.de, o.aujourdhui)})`;
  if (o.pourquoi === 'meme-place') return `C’est déjà la place du rendez-vous de ${o.qui} : rien n’a changé.`;
  if (o.pourquoi === 'passee') return `Ce jour ou cette heure est déjà passé. À quel jour et à quelle heure déplacer ${ici} ?`;
  return `À quel jour et à quelle heure déplacer ${ici} ?`;
}

/** CE QUE REÇOIT LA CLIENTE d'un rendez-vous déplacé par l'équipe (lot 1b) :
    sa confirmation à la nouvelle place (confirmé), la proposition à la
    nouvelle place (une proposition de la Maison), rien (en attente de son
    oui, ou la Maison la prévient elle-même). */
export type CeQueRecoitLaClienteDem = 'confirmation' | 'proposition' | 'en-attente' | 'sans-confirmation';
export function ceQueRecoitLaClienteDem(d: { status?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown; sansConfirmation?: unknown }): CeQueRecoitLaClienteDem {
  if (d.status !== 'confirmé') return 'en-attente';
  if (d.sansConfirmation === true) return 'sans-confirmation';
  return estUneSuggestionDem(d) ? 'proposition' : 'confirmation';
}

/** C'est fait, et ce que la cliente reçoit. */
export function texteCestFaitDem(o: { qui: string; vers: { date: string; time: string }; cliente: CeQueRecoitLaClienteDem }): string {
  const fait = `C’est fait : le rendez-vous de ${o.qui} est déplacé au ${placeLongueDem(o.vers)}.`;
  if (o.cliente === 'confirmation') return `${fait}\nLa Maison lui envoie sa confirmation à la nouvelle date sur WhatsApp.`;
  if (o.cliente === 'proposition') return `${fait}\nC’était une proposition de la Maison : elle reçoit la proposition à la nouvelle date.`;
  if (o.cliente === 'en-attente') return `${fait}\nIl attend encore son oui : rien ne lui est envoyé. Prévenez-la si ce n’est pas déjà fait.`;
  return `${fait}\nSa fiche dit que la Maison la prévient elle-même : rien ne lui est envoyé. Prévenez-la si ce n’est pas déjà fait.`;
}

/** Le rendez-vous a bougé entre le récapitulatif et le toucher. */
export const TEXTE_MODIFIE_ENTRE_TEMPS_DEM = 'Ce rendez-vous a changé depuis mon message : rien n’est déplacé. Voici où il en est.';
/** Annuler. */
export const TEXTE_ANNULE_DEM = 'Rien n’a changé.';
/** Le rendez-vous n'est plus à déplacer (annulé, honoré, passé). */
export const TEXTE_PLUS_A_DEPLACER_DEM = 'Ce rendez-vous n’est plus à venir (annulé, tenu ou passé) : rien n’est déplacé.';
/** La Maison n'a pas pu lire ou écrire. */
export const TEXTE_EN_PANNE_DEM = 'Je n’arrive pas à lire le Carnet pour l’instant : rien n’est déplacé. Réessayez dans un moment, ou faites-le au Trône.';

/** UNE PROPOSITION DE LA MAISON (le rendez-vous suggéré, mnd-platform-d6) :
    confirmé et suggéré, sans le oui de la cliente. On la déplace ; on ne lui
    écrit pas « votre rendez-vous est déplacé ». */
export const estUneSuggestionDem = (d: { status?: unknown; suggereLe?: unknown; confirmeeParLaClienteLe?: unknown } | null | undefined): boolean =>
  d?.status === 'confirmé' && typeof d?.suggereLe === 'string' && d.suggereLe.trim() !== ''
  && !(typeof d?.confirmeeParLaClienteLe === 'string' && d.confirmeeParLaClienteLe.trim() !== '');

/** L'ALERTE À LA DIRECTION : le prénom de qui a demandé, le prénom de la
    cliente, la nouvelle place. Jamais le texte du message. */
export const alerteDuDeplacementDem = (o: { parQui: string; prenom: string; vers: { date: string; time: string } }): { titre: string; corps: string; url: string } => ({
  titre: `Rendez-vous déplacé par ${o.parQui || 'l’équipe'}`,
  corps: `${o.prenom || 'Une cliente'}, ${placeLongueDem(o.vers)}`,
  url: '/trone/#/calendrier',
});

/* ── LOT 2 : POSER LE PROCHAIN RENDEZ-VOUS (3 décembre 2026) ─────────────
   « Awa prochain RDV 7 janvier 14h » : la fiche se retrouve par son nom, le
   rituel est celui de son rendez-vous du jour, sinon de son dernier rendez-
   vous, sauf si le message en nomme un autre ; le jour et l'heure sont ceux
   qu'il donne. Un jour sans heure : les heures libres de ce jour. Posé sous
   `pose_si_libre`, sur Team, confirmé, signé de qui l'a demandé ; la cliente
   reçoit la confirmation habituelle de confirmation-rdv (source « trone » :
   c'est la Maison qui pose, comme au Trône). */

/** Une fiche telle que la demande la voit. */
export type FicheDeLaDemande = { id: string; nom: string; prenomUsage?: string };

/** LES FICHES NOMMÉES : la meilleure note seulement, trois au plus. */
export function lesFichesNommeesDem(cherche: string, fiches: readonly FicheDeLaDemande[]): FicheDeLaDemande[] {
  if (motsDuNomDem(cherche).length === 0) return [];
  const notes = fiches.map((f) => ({ f, n: accordDuNomDem(cherche, f.nom, f.prenomUsage) })).filter((x) => x.n > 0);
  const meilleure = Math.max(0, ...notes.map((x) => x.n));
  return notes.filter((x) => x.n === meilleure).map((x) => x.f).slice(0, 4);
}

/** Une prestation du catalogue, telle que la demande la cherche. */
export type PrestationDeLaDemande = { id: string; name?: string; enClair?: string; enabled?: boolean; archived?: boolean };

/** LE RITUEL NOMMÉ, au catalogue : chaque mot nommé trouve un mot de son
    nom ou de ses mots en clair ; la meilleure note, une seule prestation.
    Deux à égalité : on ne devine pas. */
export function leRituelNommeDem(
  nomme: string, services: readonly PrestationDeLaDemande[],
): { ok: true; id: string } | { ok: false; pourquoi: 'inconnu' | 'plusieurs'; noms: string[] } {
  const actives = services.filter((s) => s.enabled !== false && !s.archived);
  const notes = actives.map((s) => ({ s, n: accordDuNomDem(nomme, s.name ?? '', s.enClair ?? '') })).filter((x) => x.n > 0);
  if (notes.length === 0) return { ok: false, pourquoi: 'inconnu', noms: [] };
  const meilleure = Math.max(...notes.map((x) => x.n));
  const tetes = notes.filter((x) => x.n === meilleure);
  if (tetes.length === 1) return { ok: true, id: tetes[0].s.id };
  return { ok: false, pourquoi: 'plusieurs', noms: tetes.slice(0, 4).map((x) => String(x.s.name ?? '').split(' · ')[0] || x.s.id) };
}

/** SON RITUEL HABITUEL : celui de son rendez-vous d'aujourd'hui (pas annulé),
    sinon celui de son dernier rendez-vous passé (pas annulé). Rien : on ne
    devine pas. */
export function leRituelHabituelDem(
  rdvs: readonly { date: string; time?: string; status: string; serviceIds: readonly string[] }[], aujourdhui: string,
): string[] {
  const vivants = rdvs.filter((r) => r.status !== 'annulé' && DATE_DEM.test(r.date) && r.serviceIds.length > 0);
  const duJour = vivants.filter((r) => r.date === aujourdhui).sort((a, b) => minutesDem(b.time) - minutesDem(a.time))[0];
  if (duJour) return [...duJour.serviceIds];
  const passes = vivants.filter((r) => r.date < aujourdhui).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : minutesDem(b.time) - minutesDem(a.time)));
  return passes[0] ? [...passes[0].serviceIds] : [];
}

export type CibleDeLaPose =
  | { ok: true; date: string; time: string }
  | { ok: false; pourquoi: 'sans-jour' | 'sans-heure' | 'passee' | 'aujourdhui'; date?: string };

/** OÙ LE POSER : le jour et l'heure dits. Un jour sans heure : on propose les
    heures libres de ce jour. Aujourd'hui se pose au Trône (le verrou ne pose
    le jour même que pour le site, Ma Couronne et Opale). */
export function cibleDeLaPoseDem(lue: DemandeLue, aujourdhui: string): CibleDeLaPose {
  if (!lue.versDate) return { ok: false, pourquoi: 'sans-jour' };
  if (lue.versDate < aujourdhui) return { ok: false, pourquoi: 'passee', date: lue.versDate };
  if (lue.versDate === aujourdhui) return { ok: false, pourquoi: 'aujourdhui', date: lue.versDate };
  if (!lue.versHeure) return { ok: false, pourquoi: 'sans-heure', date: lue.versDate };
  return { ok: true, date: lue.versDate, time: lue.versHeure };
}

const ID_DE_PRESTATION_DEM = /^[A-Za-z0-9_.:-]{1,80}$/;

export type BoutonDeLaPose =
  | { geste: 'poser'; clientId: string; date: string; time: string; serviceIds: string[] }
  | { geste: 'fiche'; clientId: string; date?: string; time?: string; serviceIds?: string[] };

/** « MND:EQ|P|<fiche>|<jour>|<heure>|<s1,s2> » (poser) ;
    « MND:EQ|F|<fiche>|<jour ou ->|<heure ou ->|<s1,s2 ou -> » (la fiche choisie). */
export function idDuBoutonDeLaPose(b: BoutonDeLaPose): string {
  if (b.geste === 'poser') return `${PREFIXE_DE_LA_DEMANDE}P|${b.clientId}|${b.date}|${b.time}|${b.serviceIds.join(',')}`;
  return `${PREFIXE_DE_LA_DEMANDE}F|${b.clientId}|${b.date ?? '-'}|${b.time ?? '-'}|${b.serviceIds?.length ? b.serviceIds.join(',') : '-'}`;
}

/** Un bouton de pose, relu ; `null` pour tout autre identifiant ou un
    identifiant abîmé. */
export function lisLeBoutonDeLaPose(id: unknown): BoutonDeLaPose | null {
  const s = String(id ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if ((p[0] !== 'P' && p[0] !== 'F') || p.length !== 5 || !ID_DU_RDV_DEM.test(p[1])) return null;
  const services = p[4] === '-' ? [] : p[4].split(',');
  if (services.some((x) => !ID_DE_PRESTATION_DEM.test(x)) || services.length > 4) return null;
  if (p[0] === 'P') {
    const date = dateValideDem(p[2]);
    const time = heureValideDem(p[3]);
    if (!date || !time || p[3] !== time || services.length === 0) return null;
    return { geste: 'poser', clientId: p[1], date, time, serviceIds: services };
  }
  const date = p[2] === '-' ? undefined : dateValideDem(p[2]);
  const time = p[3] === '-' ? undefined : heureValideDem(p[3]);
  if ((p[2] !== '-' && !date) || (p[3] !== '-' && (!time || p[3] !== time))) return null;
  return { geste: 'fiche', clientId: p[1], ...(date ? { date } : {}), ...(time ? { time } : {}), ...(services.length ? { serviceIds: services } : {}) };
}

/** L'identifiant du rendez-vous posé : le même pour la même demande (une
    seconde livraison, un double toucher ne posent rien de plus). */
export function idDuRendezVousPoseDem(o: { clientId: string; date: string; time: string; serviceIds: readonly string[] }): string {
  const s = `${o.clientId}|${o.date}|${o.time}|${[...o.serviceIds].sort().join(',')}`;
  let a = 0x811c9dc5;
  let b = 0x050c5d1f;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193) >>> 0;
  }
  return `rdv-wa-eq-${a.toString(36)}${b.toString(36)}`;
}

/** Le récapitulatif d'une pose. */
export function texteDuRecapitulatifDeLaPoseDem(o: { qui: string; rituel: string; vers: { date: string; time: string }; aujourdhui: string; habituel: boolean }): string {
  return [
    `Poser un rendez-vous pour ${o.qui} : ${o.rituel || 'son rituel'}${o.habituel ? ' (son rituel habituel)' : ''},`,
    `${placeCourteDem(o.vers, o.aujourdhui)}, avec l’équipe.`,
    'La place est libre. Touchez « Confirmer » pour le poser : elle recevra sa confirmation sur WhatsApp.',
  ].join('\n');
}

/** La place voulue ne tient pas, pour une pose. */
export function texteDesPlacesProchesDeLaPoseDem(o: { qui: string; voulue: { date: string; time: string }; raison: string; places: number }): string {
  const tete = `Le ${placeLongueDem(o.voulue)} n’est pas possible pour ${o.qui} : ${raisonDeLaPlaceDem(o.raison)}.`;
  return o.places > 0
    ? `${tete}\nVoici les places libres les plus proches : touchez-en une pour la poser.`
    : `${tete}\nAucune place libre tout près : écrivez un autre jour ou une autre heure.`;
}

/** Un jour sans heure : ses heures libres, à choisir. */
export function texteDesHeuresDuJourDem(o: { qui: string; date: string; heures: number }): string {
  return o.heures > 0
    ? `Pour ${o.qui}, le ${jourLongDeLaDemande(o.date)} : à quelle heure ? Voici les heures libres.`
    : `Le ${jourLongDeLaDemande(o.date)} n’a plus d’heure libre pour ${o.qui}. Écrivez un autre jour.`;
}

/** Ce qui manque pour poser. */
export function texteDeLaPoseImpossibleDem(o: { qui: string; pourquoi: 'sans-jour' | 'passee' | 'aujourdhui' | 'sans-rituel' }): string {
  if (o.pourquoi === 'sans-jour') return `Pour ${o.qui}, quel jour et à quelle heure poser le prochain rendez-vous ?`;
  if (o.pourquoi === 'passee') return `Ce jour est déjà passé. Pour ${o.qui}, quel jour et à quelle heure ?`;
  if (o.pourquoi === 'aujourdhui') return `Un rendez-vous pour aujourd’hui se pose au Trône. Pour un autre jour, écrivez-le-moi.`;
  return `Je ne connais pas encore le rituel de ${o.qui}. Écrivez-le avec la demande, par exemple « prochain RDV 7 janvier 14h, reprise ».`;
}

/** Le rituel nommé ne se retrouve pas au catalogue. */
export function texteDuRituelIntrouvableDem(o: { nomme: string; noms: readonly string[] }): string {
  return o.noms.length > 1
    ? `« ${o.nomme} » répond à plusieurs rituels (${o.noms.join(', ')}). Écrivez lequel.`
    : `Je ne trouve pas « ${o.nomme} » au catalogue. Écrivez le rituel comme au Catalogue, ou rien pour garder son rituel habituel.`;
}

/** Plusieurs fiches répondent. */
export function texteDesFichesTrouveesDem(o: { cherche: string; fiches: readonly FicheDeLaDemande[] }): string {
  const lignes = o.fiches.map((f, i) => `${i + 1}. ${f.nom || f.prenomUsage || 'Sans nom'}`);
  return [`Plusieurs fiches répondent à « ${o.cherche} ». Laquelle ?`, ...lignes].join('\n');
}

/** La fiche d'un bouton n'existe plus. */
export const TEXTE_FICHE_DISPARUE_DEM = 'Cette fiche n’existe plus : rien n’est posé.';

/** Aucune fiche ne répond. */
export const texteFicheIntrouvableDem = (cherche: string): string =>
  `Je ne trouve aucune fiche « ${cherche} ». Écrivez son prénom et son nom comme sur sa fiche.`;

/** Le titre du bouton d'une fiche à choisir : « 1 · Awa Kossou ». */
export const titreDeLaFicheDem = (f: FicheDeLaDemande, rang: number): string =>
  `${rang} · ${nomCourtDem(f.nom, f.prenomUsage)}`.slice(0, 20);

/** C'est posé. */
export function texteCestPoseDem(o: { qui: string; vers: { date: string; time: string } }): string {
  return `C’est fait : rendez-vous posé pour ${o.qui} le ${placeLongueDem(o.vers)}, avec l’équipe. Elle reçoit sa confirmation sur WhatsApp.`;
}

/** Déjà posé (un double toucher, ou la même place déjà prise par elle). */
export const texteDejaPoseDem = (o: { qui: string; vers: { date: string; time: string } }): string =>
  `${o.qui} a déjà un rendez-vous le ${placeLongueDem(o.vers)} : rien de plus n’est posé.`;

/** L'alerte à la direction pour une pose. */
export const alerteDeLaPoseDem = (o: { parQui: string; prenom: string; vers: { date: string; time: string } }): { titre: string; corps: string; url: string } => ({
  titre: `Rendez-vous posé par ${o.parQui || 'l’équipe'}`,
  corps: `${o.prenom || 'Une cliente'}, ${placeLongueDem(o.vers)}`,
  url: '/trone/#/calendrier',
});
/* ⟨/demandes-de-l-equipe⟩ */

/* LOT 3 : L'ENCAISSEMENT PAR L'ÉQUIPE (3 décembre 2026). Les règles vivent
   dans src/shared/encaissement-de-l-equipe-pur.ts (le bloc ci-dessous,
   recopié par terminer-copie-serveur.mjs). */
/* ⟨encaissement-de-l-equipe⟩ */
/** Le moyen dit : espèces, MoMo de la Maison, MoMo sur le numéro de qui
    écrit, le lien de règlement (l'intégration), ou rien. */
export type MoyenDitEnc = 'especes' | 'momo' | 'momo-employe' | 'lien' | 'inconnu';
/** Le compte MTN de la Maison, quand il est dit. */
export type CompteDitEnc = 'momopay' | 'momo-prive' | '';
export type EncaissementLu = {
  /** Tout l'argent reçu, pourboire compris ; 0 quand il n'est pas dit. */
  montantXof: number;
  moyen: MoyenDitEnc;
  compte: CompteDitEnc;
  /** Le pourboire dit, compris dans le montant. */
  pourboireXof: number;
  /** La remise dite, en francs ou en pourcentage (jamais les deux). */
  remiseXof: number;
  remisePct: number;
  /** La référence MTN, ou un mot (le nom de l'expéditrice). */
  reference: string;
  /** L'heure de fin dite (« fini à 11h15 »), HH:MM. */
  finDite?: string;
};

/** Un montant au-delà ne se lit pas : une faute de frappe, pas un rituel. */
export const MONTANT_MAX_ENC = 2_000_000;
/** La remise, 50 % au plus, en francs comme en pourcentage (la règle la plus stricte). */
export const PLAFOND_DE_LA_REMISE_PCT = 50;
/** Une réservation du poste qui n'aboutit pas se reprend après 90 secondes. */
export const ATTENTE_DU_POSTE_MS = 90_000;
/** Les états d'une déclaration encore ouverte (une seule par rendez-vous). */
export const ETATS_OUVERTS_ENC = ['a-preparer', 'prepare', 'a-confirmer', 'a-poser-le-geste', 'geste-pose'] as const;

const entierEnc = (x: unknown): number => {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

/** CE QUE CLAUDE A LU de l'argent, relu par le code. */
export function encaissementLu(brut: unknown): EncaissementLu | null {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const b = brut as Record<string, unknown>;
  const moyens: readonly MoyenDitEnc[] = ['especes', 'momo', 'momo-employe', 'lien'];
  const moyen: MoyenDitEnc = moyens.includes(b.moyen as MoyenDitEnc) ? (b.moyen as MoyenDitEnc) : 'inconnu';
  const compte: CompteDitEnc = b.compte === 'momopay' || b.compte === 'momo-prive' ? b.compte : '';
  const remiseXof = entierEnc(b.remiseXof);
  const fin = heureValideDem(b.finHeure);
  return {
    montantXof: entierEnc(b.montantXof),
    moyen,
    compte,
    pourboireXof: entierEnc(b.pourboireXof),
    remiseXof,
    remisePct: remiseXof > 0 ? 0 : Math.min(entierEnc(b.remisePct), 100),
    reference: String(b.reference ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
    ...(fin ? { finDite: fin } : {}),
  };
}

/** LE TRI D'AVANT CLAUDE : un montant, et un mot d'argent (ou des francs
    écrits). « Bonjour » ne coûte aucun appel. */
export function ressembleAUnEncaissement(texte: unknown): boolean {
  const t = sansAccentsDem(texte).replace(/[’']/g, ' ');
  const montant = /\b\d{1,3}(?:[\s.  ]\d{3})+\b|\b\d{4,7}\b|\b\d{1,4}\s?k\b/.test(t);
  const francs = /\d\s?(f|fcfa|cfa|francs?|xof)\b/.test(t);
  const argent = /\b(especes?|cash|liquide|momo|mtn|mobile money|paye|payee|regle|reglee|encaiss|verse|envoye|recu|pourboire|remise)/.test(t);
  return (montant || francs) && (argent || francs);
}

/** Un rendez-vous du jour tel que l'encaissement le voit. */
export type RdvDuJourEnc = {
  id: string; time: string; status: string; clientId: string; nom: string; prenomUsage?: string;
  serviceIds: string[]; updatedAt: string;
};
export type LeRdvDuJourEnc =
  | { genre: 'introuvable' }
  | { genre: 'plusieurs'; rdvs: RdvDuJourEnc[] }
  | { genre: 'un'; rdv: RdvDuJourEnc };

/** LE RENDEZ-VOUS ENCAISSÉ : un rendez-vous d'aujourd'hui, confirmé (ou
    honoré qui doit encore), désigné par le nom (la meilleure note seulement)
    et l'heure dite ; sans nom, l'heure seule. Un confirmé passe devant un
    honoré. Trois au plus à départager. */
export function leRendezVousDuJourEnc(o: { cliente: string; heure?: string; rdvs: readonly RdvDuJourEnc[] }): LeRdvDuJourEnc {
  let vus = o.rdvs.filter((r) => r.status === 'confirmé' || r.status === 'honoré');
  if (motsDuNomDem(o.cliente).length > 0) {
    const notes = vus.map((r) => ({ r, n: accordDuNomDem(o.cliente, r.nom, r.prenomUsage) })).filter((x) => x.n > 0);
    const meilleure = Math.max(0, ...notes.map((x) => x.n));
    vus = notes.filter((x) => x.n === meilleure).map((x) => x.r);
    if (o.heure) {
      const aLHeure = vus.filter((r) => r.time === o.heure);
      if (aLHeure.length > 0) vus = aLHeure;
    }
  } else if (o.heure) {
    vus = vus.filter((r) => r.time === o.heure);
  } else {
    return { genre: 'introuvable' };
  }
  if (vus.some((r) => r.status === 'confirmé')) vus = vus.filter((r) => r.status === 'confirmé');
  vus = [...vus].sort((a, b) => minutesDem(a.time) - minutesDem(b.time));
  if (vus.length === 0) return { genre: 'introuvable' };
  if (vus.length === 1) return { genre: 'un', rdv: vus[0] };
  return { genre: 'plusieurs', rdvs: vus.slice(0, 3) };
}

/** LA PIÈCE, telle que le serveur la relit (les calculs de finance.ts,
    comme resteDeLaPieceDeLaFin ; le banc les rejoue côte à côte). */
export type PieceEnc = {
  id: string; kind?: string; status?: string; date?: string; apptId?: string;
  lines?: { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }[];
  globalDiscountPct?: number; globalDiscountXof?: number; payments?: { amountXof?: number }[];
};
const nombreEnc = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);
export function resteDeLaPieceEnc(p: PieceEnc): number {
  const sous = (p.lines ?? []).reduce((s, l) => s + Math.max(0, nombreEnc(l.qty) * nombreEnc(l.unitXof) * (1 - nombreEnc(l.discountPct) / 100) - nombreEnc(l.discountXof)), 0);
  const total = Math.max(0, Math.round(sous * (1 - nombreEnc(p.globalDiscountPct) / 100)) - nombreEnc(p.globalDiscountXof));
  const regle = p.payments && p.payments.length > 0 ? p.payments.reduce((s, v) => s + nombreEnc(v.amountXof), 0) : p.status === 'payée' ? total : 0;
  return Math.max(0, total - regle);
}
/** La pièce du rendez-vous : une facture qui le porte, jamais annulée ;
    celle qui doit encore d'abord, puis la plus récente. */
export function laPieceDuRdvEnc<P extends PieceEnc>(pieces: readonly P[], rdvId: string): P | null {
  const siennes = pieces.filter((p) => p && p.apptId === rdvId && (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');
  if (!siennes.length) return null;
  return [...siennes].sort((a, b) => (resteDeLaPieceEnc(b) > 0 ? 1 : 0) - (resteDeLaPieceEnc(a) > 0 ? 1 : 0) || String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
}

export type PartageEnc =
  | { cas: 'deja-regle' }
  | { cas: 'juste'; noteXof: number; pourboireXof: number; remiseXof: number }
  | { cas: 'surplus'; noteXof: number; ecartXof: number; pourboireXof: number; remiseXof: number }
  | { cas: 'manque'; noteXof: number; ecartXof: number; pourboireXof: number; remiseXof: number; remisePossible: boolean }
  | { cas: 'remise-a-la-direction'; remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise' };

/** LE PLAFOND D'UNE REMISE, en francs : 50 % du reste. */
export const plafondDeLaRemiseEnc = (resteXof: number, plafondPct = PLAFOND_DE_LA_REMISE_PCT): number =>
  Math.max(0, Math.floor((Math.max(0, resteXof) * plafondPct) / 100));

/** LE PARTAGE DE LA DÉCLARATION, sur le reste réel de la pièce : la note
    (le montant moins le pourboire dit) face au dû (le reste moins la remise
    dite). Une remise au-delà de 50 %, en francs comme en pourcentage, ou une
    seconde remise : la direction. */
export function partageDeLaDeclaration(o: {
  resteXof: number; montantXof: number; pourboireXof: number; remiseXof: number; remisePct: number; remiseDejaLa: boolean; plafondPct?: number;
}): PartageEnc {
  const reste = Math.max(0, Math.round(o.resteXof));
  if (reste <= 0) return { cas: 'deja-regle' };
  const plafondPct = o.plafondPct ?? PLAFOND_DE_LA_REMISE_PCT;
  const plafondXof = plafondDeLaRemiseEnc(reste, plafondPct);
  const remiseXof = o.remiseXof > 0 ? Math.round(o.remiseXof) : o.remisePct > 0 ? Math.round((reste * o.remisePct) / 100) : 0;
  if (remiseXof > 0) {
    if (o.remiseDejaLa) return { cas: 'remise-a-la-direction', remiseXof, plafondXof, pourquoi: 'deja-une-remise' };
    if (o.remisePct > plafondPct || remiseXof > plafondXof) return { cas: 'remise-a-la-direction', remiseXof, plafondXof, pourquoi: 'plafond' };
  }
  const pourboireXof = Math.max(0, Math.round(o.pourboireXof));
  const noteXof = Math.max(0, Math.round(o.montantXof) - pourboireXof);
  const du = reste - remiseXof;
  if (noteXof === du) return { cas: 'juste', noteXof, pourboireXof, remiseXof };
  if (noteXof > du) return { cas: 'surplus', noteXof: du, ecartXof: noteXof - du, pourboireXof, remiseXof };
  const ecartXof = du - noteXof;
  return { cas: 'manque', noteXof, ecartXof, pourboireXof, remiseXof, remisePossible: remiseXof === 0 && !o.remiseDejaLa && ecartXof <= plafondXof };
}

/** « 22 000 F ». */
export const francsEnc = (xof: number): string => `${String(Math.round(xof)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;

/** Le moyen « à remettre » : espèces, ou un MoMo reçu sur son propre numéro. */
export type MoyenARemettreEnc = 'especes' | 'mtn-employe';
export const moyenARemettreEnc = (m: MoyenDitEnc): MoyenARemettreEnc | null =>
  (m === 'especes' ? 'especes' : m === 'momo-employe' ? 'mtn-employe' : null);
/** Un MoMo reçu sur un compte de la Maison (lot 3b) : il se pose sur la pièce. */
export type MoyenMaisonEnc = 'mtn-momopay' | 'mtn-prive';
/** Le moyen d'un encaissement qui s'inscrit : à remettre, ou sur un compte de la Maison. */
export type MoyenEnc = MoyenARemettreEnc | MoyenMaisonEnc;
/** « en espèces », « par MoMo, sur le numéro de Gérard », « par MoMo, sur MoMoPay Maison MND ». */
export const moyenDitEnc = (m: MoyenEnc, parQui: string): string =>
  (m === 'especes' ? 'en espèces' : m === 'mtn-employe' ? `par MoMo, sur le numéro de ${parQui || 'qui l’a reçu'}`
    : `par MoMo, sur ${compteDuMoyenEnc(m)?.dit ?? 'un compte de la Maison'}`);

/** L'heure à Cotonou (UTC+1) d'un instant, HH:MM : la fin d'un rituel
    quand le message ne la dit pas. */
export const heureDeCotonouEnc = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(11, 16);

/** L'identifiant d'une déclaration : le rendez-vous, et l'instant. */
export const idDeLEncaissement = (rdvId: string, ms: number): string => `enc-${rdvId}-${Math.max(0, Math.floor(ms)).toString(36)}`;
const ID_DE_L_ENC = /^enc-[A-Za-z0-9_.:-]{1,160}$/;
export const estUnIdDEncaissement = (id: unknown): boolean => ID_DE_L_ENC.test(String(id ?? ''));

export type GesteDuBoutonEnc = 'confirmer' | 'corriger' | 'pourboire' | 'erreur' | 'reste-du' | 'remise';
const LETTRES_ENC: Record<GesteDuBoutonEnc, string> = { confirmer: 'E', corriger: 'K', pourboire: 'T', erreur: 'Z', 'reste-du': 'U', remise: 'G' };

/** « MND:EQ|E|<déclaration> » : sans état, la déclaration porte tout. */
export const idDuBoutonDeLEncaissement = (geste: GesteDuBoutonEnc, id: string): string => `${PREFIXE_DE_LA_DEMANDE}${LETTRES_ENC[geste]}|${id}`;

/** Un bouton de l'encaissement, relu ; `null` pour tout autre identifiant. */
export function lisLeBoutonDeLEncaissement(brut: unknown): { geste: GesteDuBoutonEnc; id: string } | null {
  const s = String(brut ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p.length !== 2 || !ID_DE_L_ENC.test(p[1])) return null;
  const geste = (Object.keys(LETTRES_ENC) as GesteDuBoutonEnc[]).find((g) => LETTRES_ENC[g] === p[0]);
  return geste ? { geste, id: p[1] } : null;
}

/** LE POSTE PRÉPARE : une déclaration qui attend sa pièce (ou son geste),
    jamais réservée, ou réservée depuis 90 secondes sans aboutir. */
export function encaissementAPreparer(l: { etat?: unknown; reserve_le?: unknown }, maintenantMs: number): boolean {
  if (l.etat !== 'a-preparer' && l.etat !== 'a-poser-le-geste') return false;
  if (typeof l.reserve_le !== 'string' || !l.reserve_le) return true;
  const t = Date.parse(l.reserve_le);
  return !Number.isFinite(t) || maintenantMs - t >= ATTENTE_DU_POSTE_MS;
}

/* ── LOT 3c : L'ÉCART ET LA REMISE (3 décembre 2026) ───────────────────── */
/** Le choix de l'équipe devant un écart : un surplus est un pourboire ou une
    erreur ; un manque reste dû ou devient une remise. */
export type ChoixEnc = 'pourboire' | 'erreur' | 'reste-du' | 'remise';
export const estUnChoixEnc = (x: unknown): x is ChoixEnc => x === 'pourboire' || x === 'erreur' || x === 'reste-du' || x === 'remise';

/** UNE REMISE PORTE DÉJÀ CE RENDEZ-VOUS (la règle « une seule remise », comme
    remisesDuRdv de cloture-du-jour-pur, que le banc rejoue) : un code, la
    famille, une remise à la main, un geste, une abonnée, des prix convenus ;
    et sur sa pièce, un geste de la Maison ou une remise. */
export function remiseDejaLaEnc(a: Record<string, unknown> | null | undefined, piece?: (PieceEnc & { gesteDeLaMaison?: unknown }) | null, prixConvenus?: unknown): boolean {
  const r = a ?? {};
  const n = (x: unknown): number => Math.max(0, Number(x) || 0);
  const famille = n(r.remiseFamilleXof);
  const comptoir = n(r.remiseDuComptoirXof);
  const code = !!(r.codeOffre || r.offreId) || comptoir > 0;
  const lignes = !(r.codeOffre || r.offreId) && Array.isArray(r.remisesLignes)
    && (r.remisesLignes as unknown[]).some((x) => !!x && typeof x === 'object' && (n((x as { pct?: unknown }).pct) > 0 || n((x as { xof?: unknown }).xof) > 0));
  const main = (!r.remiseFamille && n(r.discountPct) > 0) || n(r.discountXof) - famille - comptoir > 0 || lignes || !!r.forfait;
  const surLeRdv = code || !!r.remiseFamille || famille > 0 || main || !!r.sinsinOffert || !!(r.subId || r.coverKind) || !!prixConvenus;
  const surLaPiece = !!piece && (!!piece.gesteDeLaMaison || n(piece.globalDiscountXof) > 0 || n(piece.globalDiscountPct) > 0
    || (piece.lines ?? []).some((l) => n(l.discountPct) > 0 || n(l.discountXof) > 0));
  return surLeRdv || surLaPiece;
}

/** CE QUI S'INSCRIT, une fois l'écart tranché : la note posée sur la pièce, le
    pourboire, l'erreur (rendue à la direction, jamais sur la pièce), la
    remise (posée au Trône), le reste dû. `null` : un écart attend son choix. */
export type ArreteEnc = { noteXof: number; pourboireXof: number; erreurXof: number; remiseXof: number; resteDuXof: number; totalXof: number };
export function arreteDeLaDeclaration(p: PartageEnc, choix?: unknown): ArreteEnc | null {
  const fait = (noteXof: number, pourboireXof: number, erreurXof: number, remiseXof: number, resteDuXof: number): ArreteEnc =>
    ({ noteXof, pourboireXof, erreurXof, remiseXof, resteDuXof, totalXof: noteXof + pourboireXof + erreurXof });
  if (p.cas === 'juste') return fait(p.noteXof, p.pourboireXof, 0, p.remiseXof, 0);
  if (p.cas === 'surplus') {
    if (choix === 'pourboire') return fait(p.noteXof, p.pourboireXof + p.ecartXof, 0, p.remiseXof, 0);
    if (choix === 'erreur') return fait(p.noteXof, p.pourboireXof, p.ecartXof, p.remiseXof, 0);
    return null;
  }
  if (p.cas === 'manque') {
    if (choix === 'reste-du') return fait(p.noteXof, p.pourboireXof, 0, p.remiseXof, p.ecartXof);
    if (choix === 'remise' && p.remisePossible) return fait(p.noteXof, p.pourboireXof, 0, p.ecartXof, 0);
    return null;
  }
  return null;
}

/** LE RÉCAPITULATIF, avant « Confirmer ». */
export function texteDuRecapitulatifEnc(o: {
  qui: string; heureRdv: string; rituel: string; noteXof: number; pourboireXof: number;
  moyen: MoyenEnc; parQui: string; finDite: string;
  remiseXof?: number; erreurXof?: number; resteDuXof?: number; momo?: MomoEnc | null;
}): string {
  const total = o.noteXof + o.pourboireXof + (o.erreurXof ?? 0);
  const remise = o.remiseXof ?? 0;
  const maison = estUnMoyenDeLaMaisonEnc(o.moyen);
  return [
    `Encaisser le rendez-vous de ${o.qui} (${heureDeLaDemande(o.heureRdv)}${o.rituel ? `, ${o.rituel}` : ''}) :`,
    ...(remise > 0 ? [`· remise de la Maison : ${francsEnc(remise)} ;`] : []),
    `· sa note${remise > 0 ? ', remise faite' : ''} : ${francsEnc(o.noteXof)}, réglée ${moyenDitEnc(o.moyen, o.parQui)} ;`,
    ...((o.resteDuXof ?? 0) > 0 ? [`· il restera dû : ${francsEnc(o.resteDuXof ?? 0)}, sur sa pièce ;`] : []),
    ...(o.pourboireXof > 0 ? [`· pourboire : ${francsEnc(o.pourboireXof)} ;`] : []),
    ...((o.erreurXof ?? 0) > 0 ? [maison
      ? `· reçu en trop : ${francsEnc(o.erreurXof ?? 0)}, sur le compte de la Maison : la direction le rendra ;`
      : `· reçu en trop : ${francsEnc(o.erreurXof ?? 0)}, à rendre à la direction ;`] : []),
    ...(maison && o.momo ? [`· ${referenceDiteEnc(o.momo)} ;`] : []),
    `· fin du rituel : ${heureDeLaDemande(o.finDite)}.`,
    maison
      ? `Inscrit sur sa pièce : ${francsEnc(o.noteXof + o.pourboireXof)}.`
      : `À remettre par ${o.parQui} à la direction : ${francsEnc(total)}.`,
    remise > 0
      ? 'Touchez « Confirmer » : la remise se pose au Trône, puis l’encaissement s’inscrit et le rendez-vous passe honoré.'
      : 'Touchez « Confirmer » pour l’inscrire : le rendez-vous passe honoré.',
  ].join('\n');
}

/** Un surplus non dit : pourboire, ou erreur ? */
export const texteDuSurplusEnc = (o: { qui: string; recuXof: number; noteXof: number; ecartXof: number }): string =>
  `Pour ${o.qui}, ${francsEnc(o.recuXof)} reçus pour une note de ${francsEnc(o.noteXof)} : les ${francsEnc(o.ecartXof)} de plus sont-ils un pourboire, ou une erreur à rendre ?`;

/** Un manque non dit : reste dû, ou remise ? */
export const texteDuManqueEnc = (o: { qui: string; recuXof: number; noteXof: number; ecartXof: number; remisePossible: boolean }): string =>
  `Pour ${o.qui}, ${francsEnc(o.recuXof)} reçus pour une note de ${francsEnc(o.noteXof)} : il manque ${francsEnc(o.ecartXof)}. ${o.remisePossible
    ? 'Restent-ils dus, ou est-ce une remise de la Maison ?'
    : 'Ils restent dus : une remise au-delà de la moitié, ou une seconde remise, se demande à la direction.'}`;

/** Une remise hors règle (au-delà de 50 %, ou une seconde). */
export const texteDeLaRemiseHorsRegleEnc = (o: { qui: string; remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise' }): string =>
  `${o.pourquoi === 'plafond'
    ? `Une remise de ${francsEnc(o.remiseXof)} pour ${o.qui} dépasse la moitié de sa note (${francsEnc(o.plafondXof)} au plus).`
    : `Le rendez-vous de ${o.qui} porte déjà une remise : une seconde ne s’accorde pas ici.`} Elle se demande à la direction : rien n’est inscrit.`;

/** Le reste relu après la remise n'est pas celui attendu (la pièce a changé au Trône). */
export const TEXTE_NOTE_CHANGEE_ENC = 'La note a changé au Trône pendant que la remise se posait : rien n’est inscrit. Réécrivez l’encaissement.';

/** La remise attend un poste du Trône. */
export const TEXTE_REMISE_AU_TRONE_ENC = 'C’est confirmé : la remise se pose au Trône, puis l’encaissement s’inscrit. Je vous écris dès que c’est fait.';

/** C'est inscrit. */
export function texteCestInscritEnc(o: {
  qui: string; noteXof: number; pourboireXof: number; moyen: MoyenEnc; parQui: string; finDite: string; honore: boolean;
  erreurXof?: number; remiseXof?: number; resteDuXof?: number; momo?: MomoEnc | null;
}): string {
  const total = o.noteXof + o.pourboireXof + (o.erreurXof ?? 0);
  const dont = [
    ...(o.pourboireXof > 0 ? [`${francsEnc(o.pourboireXof)} de pourboire`] : []),
    ...((o.erreurXof ?? 0) > 0 ? [`${francsEnc(o.erreurXof ?? 0)} reçus en trop`] : []),
  ];
  const maison = estUnMoyenDeLaMaisonEnc(o.moyen);
  return [
    maison
      ? `C’est inscrit : ${o.qui}, ${francsEnc(o.noteXof + o.pourboireXof)} ${moyenDitEnc(o.moyen, o.parQui)}${o.pourboireXof > 0 ? ` (dont ${francsEnc(o.pourboireXof)} de pourboire)` : ''}, sur sa pièce.`
      : `C’est inscrit : ${o.qui}, ${francsEnc(total)} ${moyenDitEnc(o.moyen, o.parQui)}${dont.length ? ` (dont ${dont.join(' et ')})` : ''}, à remettre par vous à la direction.`,
    ...(maison && o.momo ? [o.momo.aPointer ? 'Sans référence MTN : la ligne se pointera ce soir.' : `Référence MTN ${o.momo.ref}.`] : []),
    ...(maison && (o.erreurXof ?? 0) > 0 ? [`Les ${francsEnc(o.erreurXof ?? 0)} reçus en trop restent sur le compte de la Maison : la direction le sait et les rendra.`] : []),
    ...((o.remiseXof ?? 0) > 0 ? [`La remise de ${francsEnc(o.remiseXof ?? 0)} est posée sur sa pièce.`] : []),
    ...((o.resteDuXof ?? 0) > 0 ? [`Il reste ${francsEnc(o.resteDuXof ?? 0)} dû sur sa pièce.`] : []),
    o.honore
      ? `Le rendez-vous est honoré, fini à ${heureDeLaDemande(o.finDite)}.`
      : 'Le rendez-vous n’a pas pu passer honoré : faites-le au Trône.',
  ].join('\n');
}

/** L'alerte à la direction : qui, la cliente (son prénom), le montant, à remettre, et ce qui sort de l'ordinaire. */
export const alerteDeLEncaissementEnc = (o: {
  parQui: string; prenom: string; totalXof: number; moyen: MoyenEnc; erreurXof?: number; remiseXof?: number; resteDuXof?: number; momo?: MomoEnc | null;
}): { titre: string; corps: string; url: string } => {
  const maison = estUnMoyenDeLaMaisonEnc(o.moyen);
  return {
    titre: `Encaissé par ${o.parQui || 'l’équipe'}`,
    corps: [
      maison
        ? `${o.prenom || 'Une cliente'}, ${francsEnc(o.totalXof)} par MoMo sur ${compteDuMoyenEnc(o.moyen)?.dit ?? 'un compte de la Maison'}, ${o.momo && !o.momo.aPointer ? `réf. ${o.momo.ref}` : 'sans référence, à pointer ce soir'}`
        : `${o.prenom || 'Une cliente'}, ${francsEnc(o.totalXof)} ${o.moyen === 'especes' ? 'en espèces' : 'par MoMo sur son numéro'}, à remettre`,
      ...((o.erreurXof ?? 0) > 0 ? [maison ? `dont ${francsEnc(o.erreurXof ?? 0)} reçus en trop, à rendre` : `dont ${francsEnc(o.erreurXof ?? 0)} reçus en trop`] : []),
      ...((o.remiseXof ?? 0) > 0 ? [`remise ${francsEnc(o.remiseXof ?? 0)}`] : []),
      ...((o.resteDuXof ?? 0) > 0 ? [`reste dû ${francsEnc(o.resteDuXof ?? 0)}`] : []),
    ].join(', '),
    url: maison ? '/trone/#/caisse' : '/trone/#/tpe-de-poche',
  };
};

/** Le rendez-vous du jour n'est pas trouvé. */
export const texteIntrouvableEnc = (cherche: string): string =>
  `Je ne trouve aucun rendez-vous d’aujourd’hui ${cherche ? `pour « ${cherche} »` : 'à cette heure'}. Écrivez son prénom et son nom comme sur sa fiche, ou l’heure du rendez-vous.`;

/** Plusieurs rendez-vous du jour répondent. */
export function texteDesRendezVousDuJourEnc(o: { cherche: string; rdvs: readonly { nom: string; prenomUsage?: string; time: string }[] }): string {
  const lignes = o.rdvs.map((r, i) => `${i + 1}. ${nomCourtDem(r.nom, r.prenomUsage)}, ${heureDeLaDemande(r.time)}`);
  return [`Plusieurs rendez-vous d’aujourd’hui répondent à « ${o.cherche || 'cette heure'} » :`, ...lignes, 'Réécrivez l’encaissement avec son nom entier ou l’heure du rendez-vous.'].join('\n');
}

export const TEXTE_SANS_MONTANT_ENC = 'Quel montant a-t-elle réglé ? Écrivez-le avec le moyen, par exemple « Awa 20000F espèces ».';
export const TEXTE_SANS_MOYEN_ENC = 'Comment a-t-elle réglé ? Réécrivez avec le montant : espèces, MoMo de la Maison, ou « MoMo sur mon numéro ».';
export const TEXTE_POURBOIRE_ILLISIBLE_ENC = 'Le pourboire dépasse le montant reçu : réécrivez le montant reçu en entier, pourboire compris.';
export const TEXTE_MOMO_MAISON_ENC = 'Un MoMo reçu sur un compte de la Maison (MoMoPay ou MoMo Privé) s’inscrit encore au Trône pour l’instant : rien n’est inscrit.';
export const TEXTE_LIEN_PAS_VU_ENC = 'Je ne vois pas encore ce paiement : il s’inscrit seul dès que MTN le confirme.';
export const texteDejaRegleEnc = (qui: string): string => `Le rendez-vous de ${qui} est déjà réglé : rien n’est inscrit.`;
export const texteRienARegleEnc = (qui: string): string => `Le rendez-vous de ${qui} ne doit rien (couvert ou offert) : rien n’est inscrit. Honorez-le au Trône.`;
export const texteDejaRemisEnc = (qui: string): string => `Des espèces sont déjà déclarées pour le rendez-vous de ${qui} : elles attendent la direction. Rien de plus n’est inscrit.`;
export const TEXTE_AUCUN_TRONE_ENC = 'Aucun Trône n’est ouvert à la Maison : je calcule la note dès qu’un poste s’ouvre et je vous écris.';
export const TEXTE_CORRIGE_ENC = 'Rien n’est inscrit. Réécrivez l’encaissement corrigé, en un message.';
export const TEXTE_PLUS_A_CONFIRMER_ENC = 'Cet encaissement n’attend plus de réponse (déjà inscrit, corrigé ou remplacé) : rien de plus n’est inscrit.';
export const TEXTE_EN_PANNE_ENC = 'Je n’arrive pas à lire le Trône pour l’instant : rien n’est inscrit. Réessayez dans un moment, ou encaissez au Trône.';

/* ── LOT 3b : MTN SUR UN COMPTE DE LA MAISON (3 décembre 2026) ─────────── *
   Un MTN déjà envoyé arrive sur MoMoPay Maison MND OU sur MoMo Privé (le
   compte perso MTN MoMo de la Maison) ; l'équipe dit lequel, sinon Opale le
   demande par deux boutons. Chaque compte garde sa caisse. La référence MTN
   est demandée dans les deux cas (réservée au serveur, 0281), sinon un mot
   (le nom de l'expéditrice) : la ligne se pointera le soir. Le versement se
   pose par la porte unique (`verse_sur_la_piece`, 0266), jamais l'erreur. */

/** UN COMPTE MTN DE LA MAISON : son bouton, sa caisse et le moyen que le
    comptoir écrit (« MTN MoMo » dans « MoMoPay Maison MND », « MoMo Privé »
    dans « MoMo Privé », lus en base le 3 décembre 2026). */
export type CompteMtnEnc = {
  compte: Exclude<CompteDitEnc, ''>; moyen: MoyenMaisonEnc; lettre: string; titre: string; dit: string; method: string; cashbox: string;
};
/** LES COMPTES PROPOSÉS quand l'équipe ne dit pas lequel. Retirer MoMo
    Privé : retirer sa ligne ; un seul compte, et plus aucune question. */
export const COMPTES_MTN_DE_LA_MAISON_ENC: readonly CompteMtnEnc[] = [
  { compte: 'momopay', moyen: 'mtn-momopay', lettre: 'M', titre: 'MoMoPay', dit: 'MoMoPay Maison MND', method: 'MTN MoMo', cashbox: 'MoMoPay Maison MND' },
  { compte: 'momo-prive', moyen: 'mtn-prive', lettre: 'V', titre: 'MoMo Privé', dit: 'MoMo Privé, le compte de la Maison', method: 'MoMo Privé', cashbox: 'MoMo Privé' },
];
export const estUnMoyenDeLaMaisonEnc = (m: unknown): m is MoyenMaisonEnc => m === 'mtn-momopay' || m === 'mtn-prive';
export const compteDuMoyenEnc = (m: unknown, comptes: readonly CompteMtnEnc[] = COMPTES_MTN_DE_LA_MAISON_ENC): CompteMtnEnc | null =>
  comptes.find((c) => c.moyen === m) ?? null;

/** Le moyen d'une déclaration : à remettre, un compte de la Maison, ou
    `mtn-maison` (MoMo de la Maison, le compte reste à demander). */
export type MoyenDeLaDeclarationEnc = MoyenEnc | 'mtn-maison';
/** LE MOYEN DÉCLARÉ : espèces ou son numéro (à remettre) ; un MoMo de la
    Maison sur le compte dit, ou le seul proposé, sinon à demander. `null` :
    le lien (il s'inscrit seul), rien de dit, ou aucun compte proposé. */
export function moyenDeLaDeclarationEnc(e: { moyen: MoyenDitEnc; compte: CompteDitEnc }, comptes: readonly CompteMtnEnc[] = COMPTES_MTN_DE_LA_MAISON_ENC): MoyenDeLaDeclarationEnc | null {
  const aRemettre = moyenARemettreEnc(e.moyen);
  if (aRemettre) return aRemettre;
  if (e.moyen !== 'momo' || comptes.length === 0) return null;
  const dit = comptes.find((c) => c.compte === e.compte);
  if (dit) return dit.moyen;
  return comptes.length === 1 ? comptes[0].moyen : 'mtn-maison';
}
/** Le moyen écrit sur une déclaration, relu (une ligne d'avant 3b : espèces ou son numéro). */
export const moyenLuEnc = (m: unknown): MoyenDeLaDeclarationEnc =>
  (m === 'mtn-employe' || m === 'mtn-maison' || estUnMoyenDeLaMaisonEnc(m) ? (m as MoyenDeLaDeclarationEnc) : 'especes');

/* La référence, jumelle de reference-mtn-pur.ts (le banc les compare cas par cas). */
const normaliseRefEnc = (s: unknown): string => String(s ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const refPlausibleEnc = (s: unknown): boolean => { const r = normaliseRefEnc(s); return r.length >= 6 && r.length <= 40 && /[0-9]/.test(r); };
const motPropreEnc = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
const motValideEnc = (s: unknown): boolean => (motPropreEnc(s).match(/\p{L}/gu) ?? []).length >= 3;
/** Un numéro de téléphone du Bénin n'est pas une référence. */
const estUnNumeroEnc = (r: string): boolean => /^(229)?01[0-9]{8}$/.test(r);

/** LA RÉFÉRENCE OU LE MOT dans ce que l'équipe écrit (le champ que Claude a
    lu, ou sa réponse à « quelle référence ? ») : un jeton de 6 à 40 lettres
    et chiffres, dont un chiffre (« réf. », « ID » écartés, des chiffres
    espacés rejoints, un numéro de téléphone jamais) ; sinon un mot d'au moins
    trois lettres, le nom de l'expéditrice. `reponse` : un montant en francs
    n'est pas une réponse, c'est un nouvel encaissement. */
export function referenceOuMotEnc(texte: unknown, o: { reponse?: boolean } = {}): { ref?: string; mot?: string } | null {
  const t = String(texte ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 200) return null;
  const plat = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (o.reponse && /\d\s?(f|fcfa|cfa|francs?|xof)\b/.test(plat)) return null;
  const sansMots = plat.replace(/\b(la |le |sa )?(ref|reference|id|transaction|txn|numero|no)\b\.?\s*:?/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^[0-9 .-]+$/.test(sansMots) && refPlausibleEnc(sansMots) && !estUnNumeroEnc(normaliseRefEnc(sansMots))) return { ref: normaliseRefEnc(sansMots) };
  const jetons = sansMots.split(' ').map(normaliseRefEnc).filter((r) => refPlausibleEnc(r) && !estUnNumeroEnc(r)).sort((a, b) => b.length - a.length);
  if (jetons.length > 0) return { ref: jetons[0] };
  return motValideEnc(t) ? { mot: motPropreEnc(t) } : null;
}

/** LA TRACE `momo` DU VERSEMENT, jumelle de `traceMomoAEcrire` (lue « tapée ») :
    une référence réservée prouve ; refusée ou non réservée, seul un mot
    suffit, la référence gardée à côté pour le pointage. */
export type MomoEnc = { ref?: string; lue: 'tapee'; mot?: string; aPointer: boolean; refusee?: 'prise' | 'collecte' };
export function traceMomoEnc(o: { ref?: unknown; reservee?: boolean; refusee?: 'prise' | 'collecte' | null; mot?: unknown }): MomoEnc | null {
  const ref = refPlausibleEnc(o.ref) ? normaliseRefEnc(o.ref) : '';
  const mot = motValideEnc(o.mot) ? motPropreEnc(o.mot) : '';
  if (ref && o.reservee && !o.refusee) return { ref, lue: 'tapee', ...(mot ? { mot } : {}), aPointer: false };
  if (!mot) return null;
  return { ...(ref ? { ref } : {}), lue: 'tapee', mot, aPointer: true, ...(ref && o.refusee ? { refusee: o.refusee } : {}) };
}
/** La trace suffit-elle ? Jumelle de `momoSuffit`. */
export function momoSuffitEnc(t: MomoEnc | null | undefined): boolean {
  if (!t) return false;
  if (!t.aPointer) return !t.refusee && refPlausibleEnc(t.ref);
  return motValideEnc(t.mot);
}
/** « référence MTN : 1234567890 », ou le mot. */
export const referenceDiteEnc = (m: MomoEnc): string => (m.aPointer
  ? `sans référence : au mot « ${m.mot ?? ''} », la ligne se pointera ce soir`
  : `référence MTN : ${m.ref ?? ''}`);

/** LA RÉPONSE DE `reserve_la_reference_mtn`, lue sans confiance (jumelle de `verdictDuServeur`). */
export type RaisonMtnEnc = 'prise' | 'collecte' | 'illisible' | 'sans_versement' | 'sans_piece' | 'equipe' | 'versement_ecrit' | 'pas_a_vous' | 'sans_qui';
export type VerdictMtnEnc = { ok: true; deja: boolean; ref: string } | { ok: false; raison: RaisonMtnEnc; enCours?: boolean };
const RAISONS_MTN_ENC: readonly RaisonMtnEnc[] = ['prise', 'collecte', 'illisible', 'sans_versement', 'sans_piece', 'equipe', 'versement_ecrit', 'pas_a_vous', 'sans_qui'];
export function verdictMtnEnc(data: unknown): VerdictMtnEnc {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (d.ok === true) return { ok: true, deja: d.deja === true, ref: String(d.ref ?? '') };
  const raison = RAISONS_MTN_ENC.includes(d.raison as RaisonMtnEnc) ? (d.raison as RaisonMtnEnc) : 'illisible';
  return { ok: false, raison, ...(raison === 'prise' && d.enCours === true ? { enCours: true } : {}) };
}

/** Qui a déclaré, pour le serveur (`p_par`, 120 signes) : le même à chaque appel. */
export const parDeLaDeclarationEnc = (staffId: string, prenom: string): string => `${staffId} · ${prenom || 'équipe'} (WhatsApp)`.slice(0, 120);
/** L'identifiant du versement : une fois par déclaration (la réservation est idempotente par versement). */
export const idDuVersementEnc = (declarationId: string): string => `equipe-${declarationId}`;

/** LE VERSEMENT POUR LA PORTE (`verse_sur_la_piece`, 0266) : la note et le
    pourboire (jamais l'erreur), la caisse du compte, la trace (le reçu, les
    parts du pourboire, la référence ou le mot) sur la ligne ET sur le
    règlement. Sans registre : rien ne se range « à rapprocher ». */
export function versementDeLEquipeEnc(o: {
  declarationId: string; arrete: ArreteEnc; compte: CompteMtnEnc; momo: MomoEnc; staffId: string; prenom: string; ms: number;
}) {
  const quand = new Date(o.ms).toISOString();
  const local = new Date(o.ms + 3_600_000).toISOString();
  return {
    id: idDuVersementEnc(o.declarationId),
    montantXof: o.arrete.noteXof + o.arrete.pourboireXof,
    pourboireChoisiXof: o.arrete.pourboireXof,
    quand,
    ligne: {
      date: local.slice(0, 10), time: local.slice(11, 16), method: o.compte.method, cashbox: o.compte.cashbox,
      note: `Déclaré par ${o.prenom || 'l’équipe'} sur WhatsApp`, encaissePar: o.prenom || 'l’équipe', trace: { momo: o.momo },
    },
    trace: { payeLe: quand, moyen: 'MTN', parLEquipe: { staffId: o.staffId, prenom: o.prenom, demande: o.declarationId }, momo: o.momo },
    defauts: { payment: o.compte.method, cashbox: o.compte.cashbox },
  };
}

/** LE VERSEMENT RECOPIÉ SUR LE RENDEZ-VOUS, une fois, avec sa pièce (jumelle
    de `rdvRegle`, regler-la-seance-pur, que le banc rejoue). */
export function rdvAvecLeVersementEnc<D extends Record<string, unknown>>(d: D, v: { id: string; amountXof: number; date: string; method: string; cashbox: string }, pieceId: string): D {
  const payes = Array.isArray(d.payments) ? (d.payments as { id?: unknown; amountXof?: unknown }[]) : [];
  if (payes.some((x) => x && x.id === v.id)) return d;
  const deja = payes.length ? payes.reduce((s, x) => s + (Number(x?.amountXof) || 0), 0) : (Number(d.paidXof) || 0);
  return {
    ...d, paidXof: deja + (Number(v.amountXof) || 0),
    payments: [...payes, { id: v.id, amountXof: v.amountXof, date: v.date, method: v.method, cashbox: v.cashbox, invoiceId: pieceId }],
  };
}

/** Un pourboire avec un reste dû ne passe pas la porte (le pourboire n'y
    existe qu'au-delà du reste) : rien ne s'inscrit sur un compte de la Maison. */
export const pourboireEtResteDuEnc = (a: ArreteEnc): boolean => a.resteDuXof > 0 && a.pourboireXof > 0;

/** Les boutons des comptes : « MND:EQ|M|<déclaration> ». */
export const idDuBoutonDuCompteEnc = (c: CompteMtnEnc, id: string): string => `${PREFIXE_DE_LA_DEMANDE}${c.lettre}|${id}`;
/** Un bouton de compte, relu ; `null` pour tout autre. */
export function lisLeBoutonDuCompteEnc(brut: unknown, comptes: readonly CompteMtnEnc[] = COMPTES_MTN_DE_LA_MAISON_ENC): { compte: CompteMtnEnc; id: string } | null {
  const s = String(brut ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p.length !== 2 || !ID_DE_L_ENC.test(p[1])) return null;
  const compte = comptes.find((c) => c.lettre === p[0]);
  return compte ? { compte, id: p[1] } : null;
}

/** Sur quel compte ? */
export const texteDuCompteEnc = (o: { qui: string; recuXof: number }): string =>
  `Pour ${o.qui}, ${francsEnc(o.recuXof)} par MoMo : sur quel compte de la Maison sont-ils arrivés ?`;
/** Ce que l'équipe lit d'une référence refusée. */
export function texteDuRefusMtnEnc(raison: RaisonMtnEnc | 'serveur', enCours?: boolean): string {
  if (raison === 'prise') return enCours
    ? 'Cette référence MTN est déjà réservée pour un autre encaissement en cours.'
    : 'Cette référence MTN est déjà encaissée : un même envoi ne s’encaisse pas deux fois.';
  if (raison === 'collecte') return 'Cette référence est celle d’un paiement par MTN déjà inscrit seul : il ne se note pas une seconde fois.';
  if (raison === 'illisible') return 'Ce n’est pas une référence MTN (six lettres ou chiffres au moins, dont un chiffre).';
  return 'Le Trône n’a pas pu vérifier cette référence.';
}
/** La référence, demandée (après un refus, il le dit d'abord). */
export const texteDeLaReferenceEnc = (o: { qui: string; compte: CompteMtnEnc; refus?: string }): string =>
  `${o.refus ? `${o.refus}\n` : ''}Pour ${o.qui}, sur ${o.compte.dit} : quelle est la référence MTN de l’envoi (sur le SMS de MTN) ? Sans elle, écrivez le nom de l’expéditrice : la ligne se pointera ce soir.`;
export const TEXTE_POURBOIRE_ET_RESTE_DU_ENC = 'Un pourboire avec un reste dû ne s’inscrit pas sur un compte MoMo de la Maison : rien n’est inscrit. Réécrivez sans le pourboire, ou encaissez au Trône.';
export const TEXTE_MOMO_PAS_POSE_ENC = 'Le MoMo n’a pas pu se poser sur sa pièce : rien n’est inscrit. Encaissez-le au Trône.';
export const TEXTE_NOTE_BOUGEE_ENC = 'La note a changé au Trône depuis le récapitulatif : rien n’est inscrit. Réécrivez l’encaissement.';

/* ── LOT 3e : CE QUE VOIT LA DIRECTION (3 décembre 2026) ───────────────── */
/** CE QUE LE RENDEZ-VOUS GARDE DE L'ENCAISSEMENT, à côté de qui et quand
    (`encaissePar`) : combien, comment, et ce qui sort de l'ordinaire
    (l'erreur, la remise, le reste dû, la référence ou le mot). La fiche du
    rendez-vous et « En direct » le lisent. */
export type EncaisseDuRdvEnc = {
  totalXof: number; moyen: MoyenEnc; erreurXof?: number; remiseXof?: number; resteDuXof?: number; ref?: string; aPointer?: boolean;
};
export const encaisseDuRdvEnc = (a: ArreteEnc, moyen: MoyenEnc, momo?: MomoEnc | null): EncaisseDuRdvEnc => ({
  totalXof: a.totalXof, moyen,
  ...(a.erreurXof > 0 ? { erreurXof: a.erreurXof } : {}),
  ...(a.remiseXof > 0 ? { remiseXof: a.remiseXof } : {}),
  ...(a.resteDuXof > 0 ? { resteDuXof: a.resteDuXof } : {}),
  ...(momo?.ref && !momo.aPointer ? { ref: momo.ref } : {}),
  ...(momo?.aPointer ? { aPointer: true } : {}),
});

/* ── LOT 3d : UNE REMISE HORS RÈGLE PART À LA DIRECTION (3 décembre 2026) ── *
   Au-delà de 50 %, ou une seconde remise : la déclaration attend (`aAccorder`
   sur la déclaration, toujours `a-confirmer`) ; la direction répond Accepter
   ou Refuser, par WhatsApp si sa fenêtre de 24 h est ouverte (ou le modèle
   `remise_a_accorder` une fois approuvé), sinon par la carte du Trône. Accordée,
   la remise suit le chemin des autres : le récapitulatif à l'équipe, Confirmer,
   le geste posé au Trône, puis l'inscription. */
export type AccordEnc = { oui: boolean; par: string; le: string; canal: 'whatsapp' | 'trone' };
export type AAccorderEnc = { remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise'; demandeLe: string };
/** « MND:EQ|A|<déclaration> » (Accepter), « MND:EQ|R|<déclaration> » (Refuser). */
export const idDuBoutonDeLAccordEnc = (oui: boolean, id: string): string => `${PREFIXE_DE_LA_DEMANDE}${oui ? 'A' : 'R'}|${id}`;
export function lisLeBoutonDeLAccordEnc(brut: unknown): { oui: boolean; id: string } | null {
  const s = String(brut ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p.length !== 2 || (p[0] !== 'A' && p[0] !== 'R') || !ID_DE_L_ENC.test(p[1])) return null;
  return { oui: p[0] === 'A', id: p[1] };
}
/** LE PARTAGE, une remise accordée par la direction : ni le plafond de 50 %, ni « une seule remise ». */
export function partageAvecLAccordEnc(o: Parameters<typeof partageDeLaDeclaration>[0], accord?: unknown): PartageEnc {
  const oui = !!accord && typeof accord === 'object' && (accord as { oui?: unknown }).oui === true;
  return partageDeLaDeclaration(oui ? { ...o, remiseDejaLa: false, plafondPct: 100 } : o);
}
/** À l'équipe : la remise est demandée à la direction. */
export const texteRemiseDemandeeEnc = (o: { qui: string; remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise' }): string =>
  `${o.pourquoi === 'plafond'
    ? `Une remise de ${francsEnc(o.remiseXof)} pour ${o.qui} dépasse la moitié de sa note (${francsEnc(o.plafondXof)} au plus).`
    : `Le rendez-vous de ${o.qui} porte déjà une remise.`} Je la demande à la direction : rien n’est inscrit avant sa réponse, je vous écris dès qu’elle a répondu.`;
/** À la direction : la demande, à accepter ou refuser. */
export const texteDeLaDemandeDeRemiseEnc = (o: { parQui: string; qui: string; heureRdv: string; remiseXof: number; resteXof: number; pourquoi: 'plafond' | 'deja-une-remise' }): string =>
  `${o.parQui} demande une remise de ${francsEnc(o.remiseXof)} pour le rendez-vous de ${o.qui} (${heureDeLaDemande(o.heureRdv)}), sur une note de ${francsEnc(o.resteXof)} : ${o.pourquoi === 'plafond' ? 'plus de la moitié' : 'une seconde remise'}. L’accordez-vous ?`;
export const texteRemiseAccordeeEnc = (qui: string, remiseXof: number): string => `La direction accorde la remise de ${francsEnc(remiseXof)} pour ${qui}.`;
export const texteRemiseRefuseeEnc = (qui: string): string => `La direction n’accorde pas la remise pour ${qui} : rien n’est inscrit. Réécrivez l’encaissement (avec un reste dû), ou encaissez au Trône.`;
export const texteAccordNoteEnc = (oui: boolean, qui: string): string => (oui
  ? `C’est noté : la remise pour ${qui} est accordée. L’équipe confirme l’encaissement.`
  : `C’est noté : la remise pour ${qui} est refusée. L’équipe le sait.`);
export const TEXTE_ACCORD_DEJA_ENC = 'Cette remise n’attend plus de réponse (déjà accordée, refusée, ou l’encaissement a été corrigé).';
/* ⟨/encaissement-de-l-equipe⟩ */

/** Ce que l'équipe a écrit dans cet appel. */
type MessageDeLaDemande = { id: string; waId: string; quand: string; texte: string; bouton?: string };

/** Qui demande : le membre de l'équipe que la base reconnaît à ce numéro. */
type QuiDemande = { staffId: string; prenom: string; role: string; branchId: string | null };

/** Le contexte d'une demande : qui, où, quand. */
type ContexteDeLaDemande = {
  // deno-lint-ignore no-explicit-any
  sb: Sb; o: Appel; qui: QuiDemande; docs: Map<string, any>; ms: number; aujourdhui: string; maintenantMin: number;
};

/** LES MESSAGES DE CET APPEL, rien d'autre : un message plus ancien a déjà eu son tour. */
async function lesMessagesDeLaDemandeWa(sb: Sb, numero: string, waIds: readonly string[]): Promise<MessageDeLaDemande[] | null> {
  if (waIds.length === 0) return [];
  const { data, error } = await sb.from('messages_wa').select('id, data').in('id', waIds.map((w) => `wa-${w}`));
  if (error) { dis('demande · messages illisibles', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as Ligne[])
    .map((l) => ({ id: l.id, d: l.data ?? {} }))
    .filter((x) => x.d.sens === 'entrant' && cleWa(String(x.d.numero ?? '')) === cleWa(numero) && x.d.waId)
    .map((x): MessageDeLaDemande => {
      const bouton = x.d.bouton && typeof x.d.bouton === 'object' ? texteOu(x.d.bouton.id) : undefined;
      const texte = typeof x.d.texte === 'string' && x.d.texte.trim() ? x.d.texte.trim() : texteDuVocal(x.d.transcription);
      return { id: x.id, waId: String(x.d.waId), quand: String(x.d.quand ?? ''), texte, ...(bouton ? { bouton } : {}) };
    })
    .sort((a, b) => (a.quand < b.quand ? -1 : a.quand > b.quand ? 1 : 0));
}

/** QUI ÉCRIT : `tete_du_numero` (le seul juge du tiroir), puis sa fiche
    d'équipe pour son prénom et son rôle. `null` : pas de l'équipe, ou la
    base ne répond pas. */
async function quiDemandeWa(sb: Sb, numero: string): Promise<QuiDemande | null> {
  const { data, error } = await sb.rpc('tete_du_numero', { n: numero });
  if (error) { dis('demande · tete du numero illisible', { motif: error.message.slice(0, 120) }); return null; }
  const t = (data ?? null) as { tiroir?: unknown; staffId?: unknown; branchId?: unknown } | null;
  if (t?.tiroir !== 'equipe' || typeof t.staffId !== 'string' || !t.staffId) return null;
  const { data: lignes, error: err } = await sb.from('team').select('id, branch_id, data').eq('id', t.staffId).limit(1);
  if (err) { dis('demande · equipe illisible', { motif: err.message.slice(0, 120) }); return null; }
  const l = ((lignes ?? []) as (Ligne & { branch_id?: string | null })[])[0];
  if (!l?.data) return null;
  const nom = String(l.data.name ?? '').replace(/\s+/g, ' ').trim();
  return {
    staffId: l.id,
    prenom: nom.split(' ')[0] || 'l’équipe',
    role: String(l.data.role ?? ''),
    branchId: l.branch_id ?? (typeof t.branchId === 'string' ? t.branchId : null),
  };
}

/** LES MESSAGES PRIS, SOUS CONDITION : la marque `demandeDeLEquipe` se pose
    seulement là où elle n'est pas encore. Un second appel (une relivraison,
    une rafale coupée en deux) ne prend rien et se tait. */
async function prendsLesMessagesWa(sb: Sb, ids: readonly string[], ms: number): Promise<string[]> {
  const pris: string[] = [];
  const le = new Date(ms).toISOString();
  for (const id of ids) {
    const { data, error } = await sb.from('messages_wa').select('id, data').eq('id', id).limit(1);
    const d = ((data ?? []) as Ligne[])[0]?.data;
    if (error || !d || d.demandeDeLEquipe) continue;
    const { data: ecrit, error: errE } = await sb.from('messages_wa').update({ data: { ...d, demandeDeLEquipe: le } })
      .eq('id', id).is('data->>demandeDeLEquipe', null).select('id');
    if (errE) { dis('demande · message non pris', { motif: errE.message.slice(0, 120) }); continue; }
    if (Array.isArray(ecrit) && ecrit.length > 0) pris.push(id);
  }
  return pris;
}

/** CLAUDE LIT LA DEMANDE : la consigne, le calendrier, le texte. Un seul
    outil, forcé. `null` : Claude injoignable ou la lecture ne se relit pas. */
async function litLaDemandeWa(sb: Sb, texte: string, ms: number): Promise<(DemandeLue & { encaissement?: EncaissementLu | null }) | null> {
  const claude = claudeDOpale();
  if (!claude) { dis('demande · ANTHROPIC_API_KEY absente'); return null; }
  try {
    const r = await claude.messages.create({
      model: MODELE_DE_LA_DEMANDE, max_tokens: 400,
      system: [{ type: 'text', text: `${CONSIGNE_DE_LA_DEMANDE}\n\nLE CALENDRIER (Cotonou) :\n${calendrierDeLaDemande(ms)}` }],
      tools: [OUTIL_DE_LA_DEMANDE],
      tool_choice: { type: 'tool', name: OUTIL_DE_LA_DEMANDE.name },
      messages: [{ role: 'user', content: texte.slice(0, 1500) }],
    });
    try {
      const mois = instantACotonou(ms).iso.slice(0, 7);
      const { data } = await sb.from('documents').select('data').eq('key', CLE_DU_COMPTE_D_OPALE).maybeSingle();
      // deno-lint-ignore no-explicit-any
      const tout = (data as any)?.data;
      await sb.from('documents').upsert({ key: CLE_DU_COMPTE_D_OPALE, data: compteDOpaleApres(tout, mois, MODELE_DE_LA_DEMANDE, [r?.usage]), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    } catch (e) {
      dis('demande · compte non ecrit', { motif: String(e).slice(0, 120) });
    }
    // deno-lint-ignore no-explicit-any
    const appel = ((r?.content ?? []) as any[]).find((b) => b?.type === 'tool_use' && b?.name === OUTIL_DE_LA_DEMANDE.name);
    const lue = appel ? demandeLue(appel.input) : null;
    /* Lot 3 : l'argent se lit du même appel, relu par le code. */
    return lue && lue.geste === 'encaisser' ? { ...lue, encaissement: encaissementLu(appel.input) } : lue;
  } catch (e) {
    dis('demande · claude injoignable', { motif: String(e).slice(0, 160) });
    return null;
  }
}

/** Un rendez-vous lu, tel que la demande le voit, avec sa durée. */
type RdvLuDeLaDemande = { rdv: RdvDeLaDemande; dureeMin: number | null; branchId: string | null; data: Record<string, any> };

/** Les noms des fiches, par paquets. */
async function lesNomsDesFichesWa(sb: Sb, ids: readonly string[]): Promise<Map<string, { nom: string; prenomUsage?: string }> | null> {
  const out = new Map<string, { nom: string; prenomUsage?: string }>();
  const uniques = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < uniques.length; i += 150) {
    const { data, error } = await sb.from('clients').select('id, nom:data->>name, usage:data->>prenomUsage').in('id', uniques.slice(i, i + 150));
    if (error) { dis('demande · fiches illisibles', { motif: error.message.slice(0, 120) }); return null; }
    for (const l of (data ?? []) as { id: string; nom?: string | null; usage?: string | null }[]) {
      out.set(l.id, { nom: String(l.nom ?? ''), ...(l.usage && l.usage.trim() ? { prenomUsage: l.usage.trim() } : {}) });
    }
  }
  return out;
}

/** Une ligne de rendez-vous, mise en forme pour la demande. */
function rdvDeLaLigneWa(l: Ligne & { updated_at?: string; branch_id?: string | null }, fiche: { nom: string; prenomUsage?: string } | undefined): RdvLuDeLaDemande | null {
  const d = l.data;
  if (!d || typeof l.updated_at !== 'string') return null;
  const e = Number(d.dureeMin);
  return {
    rdv: {
      id: l.id, date: String(d.date ?? ''), time: String(d.time ?? ''), status: String(d.status ?? ''), clientId: String(d.clientId ?? ''),
      nom: fiche?.nom || String(d.clientName ?? ''), ...(fiche?.prenomUsage ? { prenomUsage: fiche.prenomUsage } : {}),
      updatedAt: l.updated_at, master: String(d.master ?? ''),
      serviceIds: Array.isArray(d.serviceIds) ? (d.serviceIds as unknown[]).map(String).filter(Boolean) : [],
      ...(estUneSuggestionDem(d) ? { suggere: true } : {}),
    },
    dureeMin: Number.isFinite(e) && e >= 1 ? Math.round(e) : null,
    branchId: (typeof d.branchId === 'string' && d.branchId) || l.branch_id || null,
    data: d,
  };
}

/** LES RENDEZ-VOUS À VENIR, confirmés ou en attente, avec le nom de leur fiche. */
async function lesRendezVousAVenirWa(sb: Sb, aujourdhui: string): Promise<RdvLuDeLaDemande[] | null> {
  const { data, error } = await litToutesLesPages<Ligne & { updated_at?: string; branch_id?: string | null }>((apres, taille) => {
    let page = sb.from('appointments').select('id, branch_id, data, updated_at')
      .gte('data->>date', aujourdhui).in('data->>status', ['confirmé', 'en attente']);
    if (apres !== null) page = page.gt('id', apres);
    return page.order('id', { ascending: true }).limit(taille) as unknown as PromiseLike<ReponseDePage<Ligne & { updated_at?: string; branch_id?: string | null }>>;
  });
  if (error || !data) { dis('demande · rendez-vous illisibles', { motif: String(error?.message ?? '').slice(0, 120) }); return null; }
  const noms = await lesNomsDesFichesWa(sb, data.map((l) => String(l.data?.clientId ?? '')));
  if (!noms) return null;
  return data.map((l) => rdvDeLaLigneWa(l, noms.get(String(l.data?.clientId ?? '')))).filter((x): x is RdvLuDeLaDemande => !!x);
}

/** UN RENDEZ-VOUS, LU FRAIS, par son identifiant. */
async function leRendezVousDeLaDemandeWa(sb: Sb, id: string): Promise<RdvLuDeLaDemande | null | 'erreur'> {
  const { data, error } = await sb.from('appointments').select('id, branch_id, data, updated_at').eq('id', id).limit(1);
  if (error) { dis('demande · rendez-vous illisible', { motif: error.message.slice(0, 120) }); return 'erreur'; }
  const l = ((data ?? []) as (Ligne & { updated_at?: string; branch_id?: string | null })[])[0];
  if (!l?.data) return null;
  const noms = await lesNomsDesFichesWa(sb, [String(l.data.clientId ?? '')]);
  if (!noms) return 'erreur';
  return rdvDeLaLigneWa(l, noms.get(String(l.data.clientId ?? '')));
}

/** Le rituel en clair, pour le récapitulatif : « SÍNSIN™ Essentiel (…) ». */
async function rituelDeLaDemandeWa(sb: Sb, lu: AgendaLu, serviceIds: readonly string[]): Promise<string> {
  if (serviceIds.length === 0) return '';
  const { data } = await sb.from('catalog_services').select('id, data').in('id', [...serviceIds]);
  const enClair = new Map(((data ?? []) as { id: string; data?: { enClair?: unknown } }[]).map((r) => [r.id, enClairDe(r.data)]));
  const noms = serviceIds.map((id) => {
    const nom = lu.agenda.services.find((s) => s.id === id)?.name?.split(' · ')[0];
    return nom ? nomEtEnClair(nom, enClair.get(id)) : '';
  }).filter(Boolean);
  return noms.join(', ');
}

/** LES PLACES AUTOUR DE LA PLACE VOULUE, pour SON maître : trois jours avant
    (pas avant aujourd'hui), le jour voulu, sept jours après ; aujourd'hui,
    seulement les heures pas encore commencées. Chacune rejugée par le même
    juge que « Confirmer ». */
function placesAutourWa(lu: AgendaLu, r: RdvLuDeLaDemande, dureeMin: number, voulue: { date: string; time: string }, ms: number): { iso: string; heure: string }[] {
  return placesLibresAutourWa(lu, r.rdv.master, { date: r.rdv.date, time: r.rdv.time }, dureeMin, voulue, ms, true);
}

/** LES PLACES LIBRES AUTOUR D'UNE PLACE, pour un maître : `sauf` est sa
    propre place (un déplacement), ou rien (`{ date: '', time: '' }`, une
    pose) ; `jourMeme` permet aujourd'hui, aux heures pas encore commencées.
    Les trois plus proches. */
function placesLibresAutourWa(
  lu: AgendaLu, maitre: string, sauf: { date: string; time: string }, dureeMin: number,
  voulue: { date: string; time: string }, ms: number, jourMeme: boolean,
): { iso: string; heure: string }[] {
  const agenda = lu.agenda;
  const lourde = lourdeDuRdvWa(agenda, maitre, sauf);
  const sans = agendaSansLeRdvWa(agenda, maitre, sauf);
  const aujourdhui = jourDeCotonou(ms);
  const premier = jourMeme ? aujourdhui : isoPlusJoursWa(aujourdhui, 1);
  const fenetre = joursDeLaFenetre(ms);
  const out: { iso: string; heure: string }[] = [];
  for (let i = -3; i <= 7; i += 1) {
    const iso = isoPlusJoursWa(voulue.date, i);
    if (iso < premier || iso > isoPlusJoursWa(aujourdhui, fenetre)) continue;
    const opening = ouvertureDuJour(iso, sans.semaine, sans.exceptions);
    if (opening.closed) continue;
    const libres = creneauxLibres({
      opening,
      durationMin: dureeMin,
      occupes: occupesDuJour(sans.occupes, iso),
      bloques: plagesBloquees(sans.murs, sans.branchId, iso, maitre),
      master: maitre,
      capMaison: sans.capMaison,
      capMaitre: sans.capMaitre,
      capSimultane: siegesDe(sans, iso),
      maintenantMin: iso === aujourdhui ? minutesDeCotonou(ms) : null,
      ...(lourde ? { lourde: true } : {}),
    });
    for (const heure of libres) {
      if (iso === sauf.date && heure === sauf.time) continue;
      if (laPlaceTientPourLeMaitreWa(agenda, maitre, { date: iso, time: heure, dureeMin }, sauf, ms, jourMeme).ok) out.push({ iso, heure });
    }
  }
  return placesLesPlusProchesDem(out, voulue, 3);
}

/** LES HEURES LIBRES D'UN JOUR, pour une pose chez ce maître (dix au plus). */
function heuresLibresDuJourWa(lu: AgendaLu, maitre: string, dureeMin: number, iso: string, ms: number): string[] {
  const agenda = lu.agenda;
  const opening = ouvertureDuJour(iso, agenda.semaine, agenda.exceptions);
  if (opening.closed) return [];
  const libres = creneauxLibres({
    opening,
    durationMin: dureeMin,
    occupes: occupesDuJour(agenda.occupes, iso),
    bloques: plagesBloquees(agenda.murs, agenda.branchId, iso, maitre),
    master: maitre,
    capMaison: agenda.capMaison,
    capMaitre: agenda.capMaitre,
    capSimultane: siegesDe(agenda, iso),
    maintenantMin: iso === jourDeCotonou(ms) ? minutesDeCotonou(ms) : null,
  });
  return libres.filter((heure) => laPlaceTientPourLeMaitreWa(agenda, maitre, { date: iso, time: heure, dureeMin }, { date: '', time: '' }, ms, false).ok).slice(0, 10);
}

/** UN MESSAGE À L'ÉQUIPE, dans sa conversation ouverte, signé Opale. */
async function ditALEquipeWa(c: ContexteDeLaDemande, m: MessageSortant): Promise<Rendu> {
  const rendu = await envoieAGraph(c.o.jeton, c.o.phoneId, chargeGraph(m, c.o.numero));
  if (!rendu.waId) dis('demande · message refuse par Meta', { detail: String(rendu.detail ?? '').slice(0, 160) });
  await laisseLaTrace(c.sb, { numero: c.o.numero, m, rendu, parQui: OPALE, ...(c.qui.branchId ? { branchId: c.qui.branchId } : {}) });
  return rendu;
}
const texteALEquipe = (corps: string): MessageSortant => ({ forme: 'texte', etape: 'recap', corps } as MessageSortant);
const boutonsALEquipe = (corps: string, boutons: { id: string; titre: string }[]): MessageSortant =>
  ({ forme: 'boutons', etape: 'recap', corps, boutons } as MessageSortant);

/** LE RÉCAPITULATIF D'UN DÉPLACEMENT, ou les places les plus proches. */
async function recapituleLeDeplacementWa(c: ContexteDeLaDemande, r: RdvLuDeLaDemande, vers: { versDate?: string; versHeure?: string }): Promise<Reponse> {
  const qui = nomCourtDem(r.rdv.nom, r.rdv.prenomUsage);
  const cible = cibleDuDeplacement(r.rdv, { geste: 'deplacer', cliente: '', ...vers }, c.aujourdhui, c.maintenantMin);
  if (!cible.ok) {
    await ditALEquipeWa(c, texteALEquipe(texteSansCibleDem({ qui, de: r.rdv, pourquoi: cible.pourquoi, aujourdhui: c.aujourdhui })));
    return { pris: true };
  }
  const lu = await litLAgenda(c.sb, c.docs, r.branchId ?? c.qui.branchId ?? undefined, c.aujourdhui, joursDeLaFenetre(c.ms));
  if (!lu) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  const dureeMin = r.dureeMin ?? (dureeDesPrestations(r.rdv.serviceIds, lu.agenda.services) || 60);
  const vuMs = Date.parse(r.rdv.updatedAt);
  const place = laPlaceTientPourLeMaitreWa(lu.agenda, r.rdv.master, { date: cible.date, time: cible.time, dureeMin }, { date: r.rdv.date, time: r.rdv.time }, c.ms, true);
  if (place.ok) {
    const rituel = await rituelDeLaDemandeWa(c.sb, lu, r.rdv.serviceIds);
    await ditALEquipeWa(c, boutonsALEquipe(
      texteDuRecapitulatifDem({ qui, rituel, de: r.rdv, vers: cible, aujourdhui: c.aujourdhui, enAttente: r.rdv.status === 'en attente', suggere: r.rdv.suggere === true }),
      [
        { id: idDuBoutonDeLaDemande({ geste: 'deplacer', rdvId: r.rdv.id, date: cible.date, time: cible.time, vuMs }), titre: 'Confirmer' },
        { id: idDuBoutonDeLaDemande({ geste: 'annuler' }), titre: 'Annuler' },
      ],
    ));
    return { pris: true };
  }
  const proches = placesAutourWa(lu, r, dureeMin, cible, c.ms);
  const corps = texteDesPlacesProchesDem({ qui, voulue: cible, raison: place.erreur, places: proches.length });
  await ditALEquipeWa(c, proches.length > 0
    ? boutonsALEquipe(corps, proches.map((p) => ({ id: idDuBoutonDeLaDemande({ geste: 'deplacer', rdvId: r.rdv.id, date: p.iso, time: p.heure, vuMs }), titre: titreDePlaceDem({ date: p.iso, time: p.heure }) })))
    : texteALEquipe(corps));
  return { pris: true };
}

/** LE DÉPLACEMENT DE L'ÉQUIPE, SOUS CONDITION : relu (rien n'a bougé depuis
    le récapitulatif), la place rejugée sur un agenda frais, puis écrit si
    `updated_at` n'a pas bougé. Signé « equipe », avec qui. Au journal des
    gestes, comme un geste du Trône. */
type IssueDuDeplacementDem = { ok: true; r: RdvLuDeLaDemande; remiseOtee?: boolean } | { ok: false; raison: string; r?: RdvLuDeLaDemande };
async function deplaceParLEquipeWa(c: ContexteDeLaDemande, b: { rdvId: string; date: string; time: string; vuMs: number }): Promise<IssueDuDeplacementDem> {
  const r = await leRendezVousDeLaDemandeWa(c.sb, b.rdvId);
  if (r === 'erreur') return { ok: false, raison: 'erreur' };
  if (!r) return { ok: false, raison: 'introuvable' };
  if (Date.parse(r.rdv.updatedAt) !== b.vuMs) return { ok: false, raison: 'modifie', r };
  if (!encoreAVenirDem(r.rdv, c.aujourdhui, c.maintenantMin)) return { ok: false, raison: 'plus-a-venir', r };
  if (r.rdv.date === b.date && r.rdv.time === b.time) return { ok: false, raison: 'meme-place', r };
  const lu = await litLAgenda(c.sb, c.docs, r.branchId ?? c.qui.branchId ?? undefined, c.aujourdhui, joursDeLaFenetre(c.ms));
  if (!lu) return { ok: false, raison: 'erreur', r };
  const dureeMin = r.dureeMin ?? (dureeDesPrestations(r.rdv.serviceIds, lu.agenda.services) || 60);
  const place = laPlaceTientPourLeMaitreWa(lu.agenda, r.rdv.master, { date: b.date, time: b.time, dureeMin }, { date: r.rdv.date, time: r.rdv.time }, c.ms, true);
  if (!place.ok) return { ok: false, raison: place.erreur, r };
  const maintenant = new Date(c.ms).toISOString();
  const { autreMomentDemandeLe: _marque, ...reste } = r.data;
  const apres = {
    ...reste, date: b.date, time: b.time, deplaceLe: maintenant, deplacePar: 'equipe',
    deplaceParStaffId: c.qui.staffId, deplaceParNom: c.qui.prenom, deplaceDe: { date: r.rdv.date, time: r.rdv.time },
  };
  let { data: ecrit, error } = await c.sb.from('appointments').update({ data: apres })
    .eq('id', r.rdv.id).eq('updated_at', r.rdv.updatedAt).select('id');
  /* LA REMISE QUI NE SUIT PAS (18 décembre 2026) : la base refuse la remise
     des Places limitées au nouveau moment. Comme au Trône, l'équipe déplace
     et la remise tombe ; un prix déjà figé ne se recalcule qu'au Trône. */
  let remiseOtee = false;
  if (error && estLeRefusDesPlacesWa(error.message)) {
    dis('demande · la remise des places ne suit pas', { motif: error.message.slice(0, 160) });
    const sansElle = sansLaMarqueDeLaPlaceWa(apres);
    if (!sansElle) return { ok: false, raison: 'remise-au-trone', r };
    ({ data: ecrit, error } = await c.sb.from('appointments').update({ data: sansElle })
      .eq('id', r.rdv.id).eq('updated_at', r.rdv.updatedAt).select('id'));
    remiseOtee = !error;
  }
  if (error) {
    dis('demande · deplacement refuse par la base', { motif: error.message.slice(0, 160) });
    return { ok: false, raison: estLeRefusDesPlacesWa(error.message) ? 'remise-au-trone' : /place|limit/i.test(error.message) ? 'creneau_pris' : 'erreur', r };
  }
  if (!Array.isArray(ecrit) || ecrit.length === 0) return { ok: false, raison: 'modifie', r };
  const gesteId = `geste-wa-equipe-${r.rdv.id}-${b.date.replace(/-/g, '')}${b.time.replace(':', '')}`;
  const { error: errJ } = await c.sb.from('journal_gestes').upsert({
    id: gesteId, branch_id: r.branchId,
    data: {
      id: gesteId, ...(r.branchId ? { branchId: r.branchId } : {}), quand: maintenant, parNom: `${c.qui.prenom} par WhatsApp`, porte: 'assistant',
      verbe: 'modifie', table: 'appointments', ecran: 'WhatsApp de la Maison', pieceId: r.rdv.id,
      piece: `Rendez-vous déplacé par ${c.qui.prenom} sur WhatsApp, ${jourDitAvecAnnee(b.date)} à ${heureDite(b.time)}`,
      champs: [{ champ: 'Date', avant: r.rdv.date, apres: b.date }, { champ: 'Heure', avant: r.rdv.time, apres: b.time }],
    },
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (errJ) dis('demande · journal refuse', { motif: errJ.message.slice(0, 120) });
  return { ok: true, r, remiseOtee };
}

/** UN BOUTON DES DEMANDES, touché. */
async function joueLeBoutonDeLaDemandeWa(c: ContexteDeLaDemande, b: BoutonDeLaDemande | null): Promise<Reponse> {
  if (!b) return { pris: true };
  if (b.geste === 'annuler') { await ditALEquipeWa(c, texteALEquipe(TEXTE_ANNULE_DEM)); return { pris: true }; }
  if (b.geste === 'choisir') {
    const r = await leRendezVousDeLaDemandeWa(c.sb, b.rdvId);
    if (r === 'erreur') { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
    if (!r || !encoreAVenirDem(r.rdv, c.aujourdhui, c.maintenantMin)) { await ditALEquipeWa(c, texteALEquipe(TEXTE_PLUS_A_DEPLACER_DEM)); return { pris: true }; }
    return await recapituleLeDeplacementWa(c, r, { ...(b.date ? { versDate: b.date } : {}), ...(b.time ? { versHeure: b.time } : {}) });
  }
  const v = await deplaceParLEquipeWa(c, b);
  if (v.ok) {
    const vers = { date: b.date, time: b.time };
    /* Lot 1b : sa confirmation (ou sa proposition) à la nouvelle place part de
       confirmation-rdv, qui voit le déplacement signé « equipe ». */
    const cliente = ceQueRecoitLaClienteDem(v.r.data);
    const fait = texteCestFaitDem({ qui: nomCourtDem(v.r.rdv.nom, v.r.rdv.prenomUsage), vers, cliente });
    await ditALEquipeWa(c, texteALEquipe(v.remiseOtee ? `${fait}\n\n${TEXTE_REMISE_OTEE_DEM}` : fait));
    dis('demande · deplace', { cliente, remiseOtee: !!v.remiseOtee });
    return { pris: true, alerte: alerteDuDeplacementDem({ parQui: c.qui.prenom, prenom: prenomDUsage({ name: v.r.rdv.nom, prenomUsage: v.r.rdv.prenomUsage }), vers }) };
  }
  dis('demande · deplacement refuse', { raison: v.raison });
  if (v.raison === 'erreur') { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  if (v.raison === 'remise-au-trone') { await ditALEquipeWa(c, texteALEquipe(TEXTE_REMISE_AU_TRONE_DEM)); return { pris: true }; }
  if (v.raison === 'introuvable' || v.raison === 'plus-a-venir' || !v.r) { await ditALEquipeWa(c, texteALEquipe(TEXTE_PLUS_A_DEPLACER_DEM)); return { pris: true }; }
  if (v.raison === 'meme-place') {
    await ditALEquipeWa(c, texteALEquipe(texteSansCibleDem({ qui: nomCourtDem(v.r.rdv.nom, v.r.rdv.prenomUsage), de: v.r.rdv, pourquoi: 'meme-place', aujourdhui: c.aujourdhui })));
    return { pris: true };
  }
  /* Il a bougé entre-temps, ou la place ne tient plus : la Maison redemande,
     sur le rendez-vous tel qu'il est maintenant. */
  if (v.raison === 'modifie') await ditALEquipeWa(c, texteALEquipe(TEXTE_MODIFIE_ENTRE_TEMPS_DEM));
  const frais = v.raison === 'modifie' ? await leRendezVousDeLaDemandeWa(c.sb, b.rdvId) : v.r;
  if (frais === 'erreur' || !frais || !encoreAVenirDem(frais.rdv, c.aujourdhui, c.maintenantMin)) {
    await ditALEquipeWa(c, texteALEquipe(frais === 'erreur' ? TEXTE_EN_PANNE_DEM : TEXTE_PLUS_A_DEPLACER_DEM));
    return { pris: true };
  }
  return await recapituleLeDeplacementWa(c, frais, { versDate: b.date, versHeure: b.time });
}

/* ── LOT 2 : POSER LE PROCHAIN RENDEZ-VOUS ─────────────────────────────── */

/** LES FICHES, par pages : l'identifiant, le nom, le prénom d'usage. Les
    fiches archivées n'en sont pas. */
async function lesFichesDeLaDemandeWa(sb: Sb): Promise<FicheDeLaDemande[] | null> {
  type L = { id: string; nom?: string | null; usage?: string | null; archive?: string | null };
  const { data, error } = await litToutesLesPages<L>((apres, taille) => {
    let page = sb.from('clients').select('id, nom:data->>name, usage:data->>prenomUsage, archive:data->>archived');
    if (apres !== null) page = page.gt('id', apres);
    return page.order('id', { ascending: true }).limit(taille) as unknown as PromiseLike<ReponseDePage<L>>;
  });
  if (error || !data) { dis('demande · fiches illisibles', { motif: String(error?.message ?? '').slice(0, 120) }); return null; }
  return data.filter((l) => l.archive !== 'true' && (l.nom ?? '').trim())
    .map((l) => ({ id: l.id, nom: String(l.nom ?? '').trim(), ...(l.usage && l.usage.trim() ? { prenomUsage: l.usage.trim() } : {}) }));
}

/** UNE FICHE, par son identifiant. */
async function laFicheDeLaDemandeWa(sb: Sb, id: string): Promise<FicheDeLaDemande | null | 'erreur'> {
  const { data, error } = await sb.from('clients').select('id, nom:data->>name, usage:data->>prenomUsage').eq('id', id).limit(1);
  if (error) { dis('demande · fiche illisible', { motif: error.message.slice(0, 120) }); return 'erreur'; }
  const l = ((data ?? []) as { id: string; nom?: string | null; usage?: string | null }[])[0];
  if (!l) return null;
  return { id: l.id, nom: String(l.nom ?? '').trim(), ...(l.usage && l.usage.trim() ? { prenomUsage: l.usage.trim() } : {}) };
}

/** SES RENDEZ-VOUS (pour son rituel habituel). */
async function lesRendezVousDeLaFicheWa(sb: Sb, clientId: string): Promise<{ date: string; time: string; status: string; serviceIds: string[] }[] | null> {
  const { data, error } = await sb.from('appointments').select('data').eq('data->>clientId', clientId).limit(500);
  if (error) { dis('demande · rendez-vous de la fiche illisibles', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as { data?: Record<string, unknown> | null }[]).map((l) => l.data ?? {}).map((d) => ({
    date: String(d.date ?? ''), time: String(d.time ?? ''), status: String(d.status ?? ''),
    serviceIds: Array.isArray(d.serviceIds) ? (d.serviceIds as unknown[]).map(String).filter(Boolean) : [],
  }));
}

/** LE CATALOGUE pour un rituel nommé : les prestations de l'agenda et leurs mots en clair. */
async function lesPrestationsDeLaDemandeWa(sb: Sb, lu: AgendaLu): Promise<PrestationDeLaDemande[]> {
  const { data } = await sb.from('catalog_services').select('id, data');
  const enClair = new Map(((data ?? []) as { id: string; data?: { enClair?: unknown } }[]).map((r) => [r.id, enClairDe(r.data)]));
  return lu.agenda.services.map((s) => ({
    id: s.id, name: s.name ?? '', enClair: enClair.get(s.id) ?? '',
    ...(s.enabled === false ? { enabled: false } : {}), ...(s.archived ? { archived: true } : {}),
  }));
}

/** LE RÉCAPITULATIF D'UNE POSE : le rituel (nommé, ou habituel), le jour et
    l'heure ; un jour sans heure, ses heures libres ; la place prise, les
    plus proches. */
async function recapituleLaPoseWa(
  c: ContexteDeLaDemande, f: FicheDeLaDemande, o: { versDate?: string; versHeure?: string; serviceIds?: string[]; rituelNomme?: string },
): Promise<Reponse> {
  const qui = nomCourtDem(f.nom, f.prenomUsage);
  const cible = cibleDeLaPoseDem({ geste: 'poser', cliente: '', ...(o.versDate ? { versDate: o.versDate } : {}), ...(o.versHeure ? { versHeure: o.versHeure } : {}) }, c.aujourdhui);
  if (!cible.ok && cible.pourquoi !== 'sans-heure') {
    await ditALEquipeWa(c, texteALEquipe(texteDeLaPoseImpossibleDem({ qui, pourquoi: cible.pourquoi })));
    return { pris: true };
  }
  const lu = await litLAgenda(c.sb, c.docs, c.qui.branchId ?? undefined, c.aujourdhui, joursDeLaFenetre(c.ms));
  if (!lu) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  let serviceIds = (o.serviceIds ?? []).filter((id) => lu.agenda.services.some((s) => s.id === id));
  let habituel = false;
  if (serviceIds.length === 0 && o.rituelNomme) {
    const r = leRituelNommeDem(o.rituelNomme, await lesPrestationsDeLaDemandeWa(c.sb, lu));
    if (!r.ok) { await ditALEquipeWa(c, texteALEquipe(texteDuRituelIntrouvableDem({ nomme: o.rituelNomme, noms: r.noms }))); return { pris: true }; }
    serviceIds = [r.id];
  }
  if (serviceIds.length === 0) {
    const siens = await lesRendezVousDeLaFicheWa(c.sb, f.id);
    if (!siens) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
    serviceIds = leRituelHabituelDem(siens, c.aujourdhui).filter((id) => lu.agenda.services.some((s) => s.id === id)).slice(0, 4);
    habituel = true;
  }
  if (serviceIds.length === 0) {
    await ditALEquipeWa(c, texteALEquipe(texteDeLaPoseImpossibleDem({ qui, pourquoi: 'sans-rituel' })));
    return { pris: true };
  }
  const dureeMin = dureeDesPrestations(serviceIds, lu.agenda.services) || 60;
  const bouton = (p: { date: string; time: string }) => idDuBoutonDeLaPose({ geste: 'poser', clientId: f.id, date: p.date, time: p.time, serviceIds });
  if (!cible.ok) {
    /* Un jour sans heure : ses heures libres, en boutons (trois) ou en liste (dix). */
    const date = cible.date as string;
    const heures = heuresLibresDuJourWa(lu, MAITRE_QUI_PARTAGE, dureeMin, date, c.ms);
    const corps = texteDesHeuresDuJourDem({ qui, date, heures: heures.length });
    if (heures.length === 0) await ditALEquipeWa(c, texteALEquipe(corps));
    else if (heures.length <= 3) await ditALEquipeWa(c, boutonsALEquipe(corps, heures.map((h) => ({ id: bouton({ date, time: h }), titre: heureDeLaDemande(h) }))));
    else {
      await ditALEquipeWa(c, ({
        forme: 'liste', etape: 'recap', corps, bouton: 'Choisir l’heure',
        lignes: heures.map((h) => ({ id: bouton({ date, time: h }), titre: heureDeLaDemande(h) })),
      } as MessageSortant));
    }
    return { pris: true };
  }
  const place = laPlaceTientPourLeMaitreWa(lu.agenda, MAITRE_QUI_PARTAGE, { date: cible.date, time: cible.time, dureeMin }, { date: '', time: '' }, c.ms, false);
  if (!place.ok) return await proposeLesPlacesDeLaPoseWa(c, f, lu, serviceIds, dureeMin, cible, place.erreur);
  const rituel = await rituelDeLaDemandeWa(c.sb, lu, serviceIds);
  await ditALEquipeWa(c, boutonsALEquipe(
    texteDuRecapitulatifDeLaPoseDem({ qui, rituel, vers: cible, aujourdhui: c.aujourdhui, habituel }),
    [{ id: bouton(cible), titre: 'Confirmer' }, { id: idDuBoutonDeLaDemande({ geste: 'annuler' }), titre: 'Annuler' }],
  ));
  return { pris: true };
}

/** La place voulue ne tient pas : les trois plus proches, à poser d'un toucher. */
async function proposeLesPlacesDeLaPoseWa(
  c: ContexteDeLaDemande, f: FicheDeLaDemande, lu: AgendaLu, serviceIds: string[], dureeMin: number,
  voulue: { date: string; time: string }, raison: string,
): Promise<Reponse> {
  const proches = placesLibresAutourWa(lu, MAITRE_QUI_PARTAGE, { date: '', time: '' }, dureeMin, voulue, c.ms, false)
    .filter((p) => !(p.iso === voulue.date && p.heure === voulue.time));
  const corps = texteDesPlacesProchesDeLaPoseDem({ qui: nomCourtDem(f.nom, f.prenomUsage), voulue, raison, places: proches.length });
  await ditALEquipeWa(c, proches.length > 0
    ? boutonsALEquipe(corps, proches.map((p) => ({
      id: idDuBoutonDeLaPose({ geste: 'poser', clientId: f.id, date: p.iso, time: p.heure, serviceIds }),
      titre: titreDePlaceDem({ date: p.iso, time: p.heure }),
    })))
    : texteALEquipe(corps));
  return { pris: true };
}

/** « CONFIRMER » D'UNE POSE : la fiche relue, la place rejugée, puis le
    verrou de la base (`pose_si_libre`), sur Team, confirmé, source « trone »
    (la Maison pose : la confirmation habituelle part par confirmation-rdv),
    signé de qui l'a demandé. L'identifiant est celui de la demande : un
    double toucher ne pose rien de plus. */
async function poseParLEquipeWa(c: ContexteDeLaDemande, b: { clientId: string; date: string; time: string; serviceIds: string[] }): Promise<Reponse> {
  const f = await laFicheDeLaDemandeWa(c.sb, b.clientId);
  if (f === 'erreur' || !f) { await ditALEquipeWa(c, texteALEquipe(f === 'erreur' ? TEXTE_EN_PANNE_DEM : TEXTE_FICHE_DISPARUE_DEM)); return { pris: true }; }
  const qui = nomCourtDem(f.nom, f.prenomUsage);
  const cible = cibleDeLaPoseDem({ geste: 'poser', cliente: '', versDate: b.date, versHeure: b.time }, c.aujourdhui);
  if (!cible.ok) { await ditALEquipeWa(c, texteALEquipe(texteDeLaPoseImpossibleDem({ qui, pourquoi: cible.pourquoi === 'sans-heure' ? 'sans-jour' : cible.pourquoi }))); return { pris: true }; }
  const lu = await litLAgenda(c.sb, c.docs, c.qui.branchId ?? undefined, c.aujourdhui, joursDeLaFenetre(c.ms));
  if (!lu) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  const serviceIds = b.serviceIds.filter((id) => lu.agenda.services.some((s) => s.id === id));
  if (serviceIds.length === 0) { await ditALEquipeWa(c, texteALEquipe(texteDeLaPoseImpossibleDem({ qui, pourquoi: 'sans-rituel' }))); return { pris: true }; }
  const dureeMin = dureeDesPrestations(serviceIds, lu.agenda.services) || 60;
  const place = laPlaceTientPourLeMaitreWa(lu.agenda, MAITRE_QUI_PARTAGE, { date: b.date, time: b.time, dureeMin }, { date: '', time: '' }, c.ms, false);
  if (!place.ok) return await proposeLesPlacesDeLaPoseWa(c, f, lu, serviceIds, dureeMin, { date: b.date, time: b.time }, place.erreur);
  const maintenant = new Date().toISOString();
  const id = idDuRendezVousPoseDem({ clientId: f.id, date: b.date, time: b.time, serviceIds });
  const rdv = {
    id, branchId: lu.agenda.branchId, clientId: f.id, clientName: f.nom, serviceIds, date: b.date, time: b.time, dureeMin,
    status: 'confirmé', source: 'trone', creeLe: maintenant,
    note: `Posé par ${c.qui.prenom} sur WhatsApp (demande à Opale)`,
    poseePar: c.qui.prenom, poseeParStaffId: c.qui.staffId, poseeVia: 'whatsapp-equipe',
  };
  const { data, error } = await c.sb.rpc('pose_si_libre', { p_rdv: rdv, p_maitres: [MAITRE_QUI_PARTAGE], p_demande: null, p_envoi: null });
  if (error) { dis('demande · pose refusee par la base', { motif: error.message.slice(0, 160) }); await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  const v = (data ?? {}) as { ok?: unknown; verdict?: unknown; raison?: unknown };
  dis('demande · pose', { verdict: v.ok === true ? String(v.verdict ?? 'pose') : String(v.raison ?? 'erreur') });
  const vers = { date: b.date, time: b.time };
  if (v.ok === true && v.verdict === 'pose') {
    await ditALEquipeWa(c, texteALEquipe(texteCestPoseDem({ qui, vers })));
    return { pris: true, alerte: alerteDeLaPoseDem({ parQui: c.qui.prenom, prenom: prenomDUsage({ name: f.nom, prenomUsage: f.prenomUsage }), vers }) };
  }
  if (v.ok === true) { await ditALEquipeWa(c, texteALEquipe(texteDejaPoseDem({ qui, vers }))); return { pris: true }; }
  const raison = String(v.raison ?? 'erreur');
  if (raison.startsWith('creneau_')) return await proposeLesPlacesDeLaPoseWa(c, f, lu, serviceIds, dureeMin, vers, raison);
  await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM));
  return { pris: true };
}

/** UN BOUTON DE POSE, touché : la fiche choisie, ou « Confirmer ». */
async function joueLeBoutonDeLaPoseWa(c: ContexteDeLaDemande, b: BoutonDeLaPose): Promise<Reponse> {
  if (b.geste === 'poser') return await poseParLEquipeWa(c, b);
  const f = await laFicheDeLaDemandeWa(c.sb, b.clientId);
  if (f === 'erreur' || !f) { await ditALEquipeWa(c, texteALEquipe(f === 'erreur' ? TEXTE_EN_PANNE_DEM : TEXTE_FICHE_DISPARUE_DEM)); return { pris: true }; }
  return await recapituleLaPoseWa(c, f, { ...(b.date ? { versDate: b.date } : {}), ...(b.time ? { versHeure: b.time } : {}), ...(b.serviceIds ? { serviceIds: b.serviceIds } : {}) });
}

/** UNE DEMANDE DE POSE : le rituel nommé d'abord (il ne dépend pas de la
    fiche), puis la fiche, puis le récapitulatif. */
async function proposeLaPoseWa(c: ContexteDeLaDemande, lue: DemandeLue): Promise<Reponse> {
  if (!lue.cliente) {
    await ditALEquipeWa(c, texteALEquipe('Pour quelle cliente poser ce rendez-vous ? Écrivez son prénom et son nom comme sur sa fiche.'));
    return { pris: true };
  }
  let serviceIds: string[] | undefined;
  if (lue.rituel) {
    const lu = await litLAgenda(c.sb, c.docs, c.qui.branchId ?? undefined, c.aujourdhui, 1);
    if (!lu) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
    const r = leRituelNommeDem(lue.rituel, await lesPrestationsDeLaDemandeWa(c.sb, lu));
    if (!r.ok) { await ditALEquipeWa(c, texteALEquipe(texteDuRituelIntrouvableDem({ nomme: lue.rituel, noms: r.noms }))); return { pris: true }; }
    serviceIds = [r.id];
  }
  const fiches = await lesFichesDeLaDemandeWa(c.sb);
  if (!fiches) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  const trouvees = lesFichesNommeesDem(lue.cliente, fiches);
  if (trouvees.length === 0) { await ditALEquipeWa(c, texteALEquipe(texteFicheIntrouvableDem(lue.cliente))); return { pris: true }; }
  if (trouvees.length > 1) {
    const trois = trouvees.slice(0, 3);
    await ditALEquipeWa(c, boutonsALEquipe(
      texteDesFichesTrouveesDem({ cherche: lue.cliente, fiches: trois }),
      trois.map((f, i) => ({
        id: idDuBoutonDeLaPose({ geste: 'fiche', clientId: f.id, ...(lue.versDate ? { date: lue.versDate } : {}), ...(lue.versHeure ? { time: lue.versHeure } : {}), ...(serviceIds ? { serviceIds } : {}) }),
        titre: titreDeLaFicheDem(f, i + 1),
      })),
    ));
    return { pris: true };
  }
  return await recapituleLaPoseWa(c, trouvees[0], {
    ...(lue.versDate ? { versDate: lue.versDate } : {}), ...(lue.versHeure ? { versHeure: lue.versHeure } : {}), ...(serviceIds ? { serviceIds } : {}),
  });
}

/* ── LOT 3 : ENCAISSER (3 décembre 2026) ─────────────────────────────────
   « Awa 22000F espèces dont 2000 pourboire, fini à 11h15 ». Les règles dans
   le bloc ⟨encaissement-de-l-equipe⟩ ci-dessus. Ici, la base et Meta :
     · le rendez-vous DU JOUR, retrouvé dans le code (jamais chez Claude) ;
     · sa pièce et son reste ; sans pièce, la déclaration attend qu'un poste
       du Trône l'écrive (`a-preparer`, 0271) et la base nous rappelle
       (`{ geste: 'encaissement-equipe', id }`) ;
     · le récapitulatif, une fois (l'état avance sous condition) ;
     · « Confirmer » : la ligne « à remettre » (tpe_especes, source
       whatsapp), puis le rendez-vous honoré SOUS CONDITION (`updated_at`),
       avec sa fin réelle et qui l'a encaissé ; les suites (points, stock,
       mission) au Trône, par `honoreAuReglement`.
   Le MoMo de la Maison (3b) et les écarts (3c) ne s'inscrivent pas encore. */

type LigneEnc = {
  id: string; branch_id: string | null; rdv_id: string; staff_id: string; numero: string;
  // deno-lint-ignore no-explicit-any
  data: Record<string, any>; etat: string; piece_id: string | null; reste_vu_xof: number | null; reserve_le: string | null;
};

/** UNE DÉCLARATION, lue fraîche. */
async function laDeclarationEncWa(sb: Sb, id: string): Promise<LigneEnc | null | 'erreur'> {
  const { data, error } = await sb.from('encaissements_de_l_equipe').select('*').eq('id', id).limit(1);
  if (error) { dis('encaissement · declaration illisible', { motif: error.message.slice(0, 120) }); return 'erreur'; }
  return ((data ?? []) as LigneEnc[])[0] ?? null;
}

/** L'ÉTAT AVANCE SOUS CONDITION : seul l'appel qui le fait passer agit. */
// deno-lint-ignore no-explicit-any
async function avanceLEncWa(sb: Sb, id: string, de: string, vers: string, data?: Record<string, any>): Promise<boolean> {
  const { data: ecrit, error } = await sb.from('encaissements_de_l_equipe').update({ etat: vers, updated_at: new Date().toISOString(), ...(data ? { data } : {}) })
    .eq('id', id).eq('etat', de).select('id');
  if (error) { dis('encaissement · etat non avance', { motif: error.message.slice(0, 120) }); return false; }
  return Array.isArray(ecrit) && ecrit.length > 0;
}

/** Un message au numéro de qui a déclaré (le rappel de la base n'a pas d'appel). */
async function ditAuNumeroEncWa(sb: Sb, jeton: string, phoneId: string, numero: string, branchId: string | null, m: MessageSortant): Promise<Rendu> {
  const rendu = await envoieAGraph(jeton, phoneId, chargeGraph(m, numero));
  if (!rendu.waId) dis('encaissement · message refuse par Meta', { detail: String(rendu.detail ?? '').slice(0, 160) });
  await laisseLaTrace(sb, { numero, m, rendu, parQui: OPALE, ...(branchId ? { branchId } : {}) });
  return rendu;
}

/** LES RENDEZ-VOUS D'AUJOURD'HUI, confirmés ou honorés, avec le nom de leur fiche. */
async function lesRendezVousDuJourEncWa(sb: Sb, aujourdhui: string): Promise<{ rdv: RdvDuJourEnc; branchId: string | null }[] | null> {
  const { data, error } = await sb.from('appointments').select('id, branch_id, data, updated_at')
    .eq('data->>date', aujourdhui).in('data->>status', ['confirmé', 'honoré']).limit(500);
  if (error) { dis('encaissement · rendez-vous illisibles', { motif: error.message.slice(0, 120) }); return null; }
  const lignes = ((data ?? []) as (Ligne & { updated_at?: string; branch_id?: string | null })[]).filter((l) => l.data);
  const noms = await lesNomsDesFichesWa(sb, lignes.map((l) => String(l.data?.clientId ?? '')));
  if (!noms) return null;
  return lignes.map((l) => {
    const d = l.data;
    const f = noms.get(String(d.clientId ?? ''));
    return {
      rdv: {
        id: l.id, time: String(d.time ?? ''), status: String(d.status ?? ''), clientId: String(d.clientId ?? ''),
        nom: f?.nom || String(d.clientName ?? ''), ...(f?.prenomUsage ? { prenomUsage: f.prenomUsage } : {}),
        serviceIds: Array.isArray(d.serviceIds) ? (d.serviceIds as unknown[]).map(String).filter(Boolean) : [],
        updatedAt: String(l.updated_at ?? ''),
      },
      branchId: (typeof d.branchId === 'string' && d.branchId) || l.branch_id || null,
    };
  });
}

/** SES PIÈCES, telles que le serveur les relit. */
async function lesPiecesDuRdvEncWa(sb: Sb, rdvId: string): Promise<PieceEnc[] | null> {
  const { data, error } = await sb.from('invoices').select('id, data').eq('data->>apptId', rdvId).limit(20);
  if (error) { dis('encaissement · pieces illisibles', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as { id: string; data?: Record<string, unknown> | null }[]).map((x) => ({ ...(x.data ?? {}), id: x.id }) as PieceEnc);
}

/** Le rituel en clair, pour le récapitulatif et la direction. */
async function leRituelEncWa(sb: Sb, serviceIds: readonly string[]): Promise<string> {
  if (serviceIds.length === 0) return '';
  const { data } = await sb.from('catalog_services').select('id, data').in('id', [...serviceIds]);
  const par = new Map(((data ?? []) as { id: string; data?: Record<string, unknown> }[]).map((r) => [r.id, r.data ?? {}]));
  return serviceIds.map((id) => {
    const d = par.get(id);
    const nom = String(d?.name ?? '').split(' · ')[0];
    return nom ? nomEtEnClair(nom, enClairDe(d)) : '';
  }).filter(Boolean).join(', ');
}

/** LA DÉCLARATION : le rendez-vous du jour, sa pièce, puis la ligne
    `encaissements_de_l_equipe`. Avec sa pièce : le récapitulatif tout de
    suite. Sans : un poste du Trône l'écrit ; on l'attend vingt secondes, puis
    on dit qu'aucun Trône n'est ouvert (la base nous rappellera). */
async function proposeLEncaissementWa(c: ContexteDeLaDemande, lue: DemandeLue, enc: EncaissementLu | null, quandMs: number, texte: string): Promise<Reponse> {
  const dit = async (t: string): Promise<Reponse> => { await ditALEquipeWa(c, texteALEquipe(t)); return { pris: true }; };
  if (!enc || enc.montantXof <= 0 || enc.montantXof > MONTANT_MAX_ENC) return await dit(TEXTE_SANS_MONTANT_ENC);
  if (enc.pourboireXof >= enc.montantXof) return await dit(TEXTE_POURBOIRE_ILLISIBLE_ENC);
  if (enc.moyen === 'inconnu') return await dit(TEXTE_SANS_MOYEN_ENC);
  const rdvs = await lesRendezVousDuJourEncWa(c.sb, c.aujourdhui);
  if (!rdvs) return await dit(TEXTE_EN_PANNE_ENC);
  const plan = leRendezVousDuJourEnc({ cliente: lue.cliente, ...(lue.depuisHeure ? { heure: lue.depuisHeure } : {}), rdvs: rdvs.map((x) => x.rdv) });
  if (plan.genre === 'introuvable') return await dit(texteIntrouvableEnc(lue.cliente));
  if (plan.genre === 'plusieurs') return await dit(texteDesRendezVousDuJourEnc({ cherche: lue.cliente, rdvs: plan.rdvs }));
  const r = rdvs.find((x) => x.rdv.id === plan.rdv.id) as { rdv: RdvDuJourEnc; branchId: string | null };
  const qui = nomCourtDem(r.rdv.nom, r.rdv.prenomUsage);
  const pieces = await lesPiecesDuRdvEncWa(c.sb, r.rdv.id);
  if (!pieces) return await dit(TEXTE_EN_PANNE_ENC);
  const piece = laPieceDuRdvEnc(pieces, r.rdv.id);
  const reste = piece ? resteDeLaPieceEnc(piece) : 0;
  /* Honoré sans pièce ouverte : clos au comptoir. */
  if ((piece && reste <= 0) || (!piece && r.rdv.status === 'honoré')) return await dit(texteDejaRegleEnc(qui));
  if (enc.moyen === 'lien') return await dit(TEXTE_LIEN_PAS_VU_ENC);
  /* Lot 3b : un MoMo de la Maison se déclare aussi (le compte dit, ou demandé au récapitulatif). */
  const moyen = moyenDeLaDeclarationEnc(enc);
  if (!moyen) return await dit(TEXTE_MOMO_MAISON_ENC);
  const { data: dejaEsp, error: errEsp } = await c.sb.from('tpe_especes').select('id').eq('rdv_id', r.rdv.id).eq('statut', 'a-remettre').limit(1);
  if (errEsp) { dis('encaissement · especes illisibles', { motif: errEsp.message.slice(0, 120) }); return await dit(TEXTE_EN_PANNE_ENC); }
  if ((dejaEsp ?? []).length > 0) return await dit(texteDejaRemisEnc(qui));
  /* Une déclaration ouverte d'avant, pour ce rendez-vous : la nouvelle la remplace. */
  const maintenant = new Date(c.ms).toISOString();
  const { error: errAnn } = await c.sb.from('encaissements_de_l_equipe').update({ etat: 'annule', updated_at: maintenant })
    .eq('rdv_id', r.rdv.id).in('etat', [...ETATS_OUVERTS_ENC]);
  if (errAnn) { dis('encaissement · anciennes non annulees', { motif: errAnn.message.slice(0, 120) }); return await dit(TEXTE_EN_PANNE_ENC); }
  const id = idDeLEncaissement(r.rdv.id, c.ms);
  const { error } = await c.sb.from('encaissements_de_l_equipe').insert({
    id, branch_id: r.branchId ?? c.qui.branchId, rdv_id: r.rdv.id, staff_id: c.qui.staffId, numero: c.o.numero,
    data: {
      montantXof: enc.montantXof, moyen, pourboireXof: enc.pourboireXof, remiseXof: enc.remiseXof, remisePct: enc.remisePct,
      reference: enc.reference, finDite: enc.finDite ?? heureDeCotonouEnc(quandMs), finLe: new Date(quandMs).toISOString(),
      parQui: c.qui.prenom, qui, prenomCliente: prenomDUsage({ name: r.rdv.nom, prenomUsage: r.rdv.prenomUsage }),
      heureRdv: r.rdv.time, rituel: await leRituelEncWa(c.sb, r.rdv.serviceIds), texte: texte.slice(0, 500), declareLe: maintenant,
    },
    etat: piece ? 'prepare' : 'a-preparer', piece_id: piece?.id ?? null, reste_vu_xof: piece ? reste : null, cree_le: maintenant, updated_at: maintenant,
  });
  if (error) { dis('encaissement · declaration refusee', { motif: error.message.slice(0, 120) }); return await dit(TEXTE_EN_PANNE_ENC); }
  dis('encaissement · declare', { avecPiece: !!piece, moyen });
  if (piece) return await recapituleLEncaissementWa(c.sb, id, c.o.jeton, c.o.phoneId);
  for (let i = 0; i < 8; i += 1) {
    await new Promise((ok) => setTimeout(ok, 2_500));
    const l = await laDeclarationEncWa(c.sb, id);
    /* Un poste l'a préparée : la base a rappelé, le récapitulatif part de là. */
    if (l && l !== 'erreur' && l.etat !== 'a-preparer') return { pris: true };
  }
  return await dit(TEXTE_AUCUN_TRONE_ENC);
}

/** Le canal d'une déclaration : la base et Meta (le rappel de la base n'a pas d'appel). */
type CanalEnc = { sb: Sb; jeton: string; phoneId: string };

/** UNE REMISE PORTE DÉJÀ CE RENDEZ-VOUS ? Le rendez-vous, sa pièce, la fiche
    (des prix convenus). `null` : la base ne répond pas. */
async function remiseDejaLaEncWa(sb: Sb, l: LigneEnc): Promise<boolean | null> {
  const [rdv, piece] = await Promise.all([
    sb.from('appointments').select('id, data').eq('id', l.rdv_id).limit(1),
    l.piece_id ? sb.from('invoices').select('id, data').eq('id', l.piece_id).limit(1) : Promise.resolve({ data: [], error: null }),
  ]);
  if (rdv.error || piece.error) { dis('encaissement · remise illisible'); return null; }
  const d = ((rdv.data ?? []) as Ligne[])[0]?.data ?? {};
  const p = ((piece.data ?? []) as { id: string; data?: Record<string, unknown> | null }[])[0];
  let convenus: unknown = null;
  if (typeof d.clientId === 'string' && d.clientId) {
    const { data: f, error } = await sb.from('clients').select('id, data').eq('id', d.clientId).limit(1);
    if (error) { dis('encaissement · fiche illisible', { motif: error.message.slice(0, 120) }); return null; }
    convenus = ((f ?? []) as Ligne[])[0]?.data?.prixConvenus ?? null;
  }
  return remiseDejaLaEnc(d, p ? ({ ...(p.data ?? {}), id: p.id } as PieceEnc) : null, convenus);
}

/** LE PARTAGE DE CETTE DÉCLARATION, sur le reste lu par le poste. */
function partageDeLaLigneEnc(l: LigneEnc): PartageEnc {
  const d = l.data ?? {};
  const reste = Math.max(0, Number(l.reste_vu_xof) || 0);
  /* Lot 3d : une remise accordée par la direction ne repart pas chez elle. */
  return partageAvecLAccordEnc({
    resteXof: reste, montantXof: Number(d.montantXof) || 0, pourboireXof: Number(d.pourboireXof) || 0,
    remiseXof: Number(d.remiseXof) || 0, remisePct: Number(d.remisePct) || 0, remiseDejaLa: d.remiseDejaLa === true,
  }, d.accord);
}

const moyenDeLaLigneEnc = (l: LigneEnc): MoyenDeLaDeclarationEnc => moyenLuEnc(l.data?.moyen);

/* ── LOT 3b : MTN SUR UN COMPTE DE LA MAISON ─────────────────────────────
   Le compte (deux boutons s'il n'est pas dit), puis la référence MTN,
   réservée au serveur au nom de qui a déclaré (`p_par`), sinon un mot ; puis
   « Confirmer » pose le versement par la porte (`verse_sur_la_piece`). */

/** RÉSERVER LA RÉFÉRENCE au nom de qui a déclaré. `null` : la base ne répond pas. */
async function reserveLaReferenceEncWa(sb: Sb, l: LigneEnc, ref: string): Promise<VerdictMtnEnc | null> {
  const { data, error } = await sb.rpc('reserve_la_reference_mtn', {
    p_ref: ref, p_versement_id: idDuVersementEnc(l.id), p_piece_id: l.piece_id ?? '', p_lue: 'tapee',
    p_branch_id: l.branch_id, p_par: parDeLaDeclarationEnc(l.staff_id, String(l.data?.parQui ?? '')),
  });
  if (error) { dis('encaissement · reference illisible', { motif: error.message.slice(0, 120) }); return null; }
  return verdictMtnEnc(data);
}

/** LIBÉRER LA RÉFÉRENCE d'une déclaration qui n'ira pas au bout (le même `p_par`). */
async function libereLaReferenceEncWa(sb: Sb, l: LigneEnc): Promise<void> {
  if (!(l.data?.momo?.ref) || l.data?.momo?.aPointer) return;
  const { error } = await sb.rpc('libere_la_reference_mtn', { p_versement_id: idDuVersementEnc(l.id), p_par: parDeLaDeclarationEnc(l.staff_id, String(l.data?.parQui ?? '')) });
  if (error) dis('encaissement · reference non liberee', { motif: error.message.slice(0, 120) });
}

/** LA RÉFÉRENCE OU LE MOT, pris sur la déclaration (`a-confirmer`) : une
    référence se réserve ; refusée, elle reste à côté pour un mot ; puis le
    récapitulatif, ou la question. */
async function prendsLaReferenceEncWa(k: CanalEnc, l: LigneEnc, lu: { ref?: string; mot?: string } | null): Promise<Reponse> {
  const d = l.data ?? {};
  const moyen = moyenDeLaLigneEnc(l);
  const compte = compteDuMoyenEnc(moyen);
  if (!compte) return { pris: true };
  let refus = '';
  let momo: MomoEnc | null = null;
  let refRefusee = d.refRefusee as { ref: string; raison: 'prise' | 'collecte' } | undefined;
  if (lu?.ref) {
    const v = await reserveLaReferenceEncWa(k.sb, l, lu.ref);
    if (v?.ok) momo = traceMomoEnc({ ref: lu.ref, reservee: true });
    else {
      refus = texteDuRefusMtnEnc(v ? v.raison : 'serveur', v && !v.ok ? v.enCours : false);
      if (v && !v.ok && (v.raison === 'prise' || v.raison === 'collecte')) refRefusee = { ref: lu.ref, raison: v.raison };
    }
  } else if (lu?.mot) {
    momo = traceMomoEnc({ ...(refRefusee ? { ref: refRefusee.ref, refusee: refRefusee.raison } : {}), mot: lu.mot });
  }
  const { attend: _attend, ...sans } = d;
  const data = momo ? { ...sans, referenceLue: true, momo } : { ...sans, referenceLue: true, attend: 'reference', ...(refRefusee ? { refRefusee } : {}) };
  if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', data))) return { pris: true };
  if (momo) return await montreLaDeclarationEncWa(k, { ...l, data }, partageDeLaLigneEnc(l));
  await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(texteDeLaReferenceEnc({ qui: String(d.qui ?? 'la cliente'), compte, refus })));
  return { pris: true };
}

/** LA DÉCLARATION DE CE NUMÉRO QUI ATTEND SA RÉFÉRENCE (deux heures au plus). */
async function laDeclarationQuiAttendWa(sb: Sb, numero: string, ms: number): Promise<LigneEnc | null> {
  const { data, error } = await sb.from('encaissements_de_l_equipe').select('*').eq('numero', numero).eq('etat', 'a-confirmer')
    .eq('data->>attend', 'reference').gte('updated_at', new Date(ms - 2 * 3_600_000).toISOString()).order('updated_at', { ascending: false }).limit(1);
  if (error) { dis('encaissement · attente illisible', { motif: error.message.slice(0, 120) }); return null; }
  return ((data ?? []) as LigneEnc[])[0] ?? null;
}

/** UN COMPTE CHOISI (MoMoPay ou MoMo Privé), par qui a déclaré ; puis la référence. */
async function joueLeBoutonDuCompteEncWa(c: ContexteDeLaDemande, b: { compte: CompteMtnEnc; id: string }): Promise<Reponse> {
  const l = await laDeclarationEncWa(c.sb, b.id);
  if (l === 'erreur') { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_ENC)); return { pris: true }; }
  if (!l || cleWa(l.numero) !== cleWa(c.o.numero) || l.staff_id !== c.qui.staffId || l.etat !== 'a-confirmer' || moyenDeLaLigneEnc(l) !== 'mtn-maison') {
    await ditALEquipeWa(c, texteALEquipe(TEXTE_PLUS_A_CONFIRMER_ENC));
    return { pris: true };
  }
  const data = { ...(l.data ?? {}), moyen: b.compte.moyen };
  const k: CanalEnc = { sb: c.sb, jeton: c.o.jeton, phoneId: c.o.phoneId };
  if (!(await avanceLEncWa(c.sb, l.id, 'a-confirmer', 'a-confirmer', data))) { await ditALEquipeWa(c, texteALEquipe(TEXTE_PLUS_A_CONFIRMER_ENC)); return { pris: true }; }
  return await montreLaDeclarationEncWa(k, { ...l, data }, partageDeLaLigneEnc(l));
}

/** LE MTN DE LA MAISON S'INSCRIT (la déclaration déjà prise, `a-remettre`) :
    le reste relu juste avant (sinon rien), la référence encore tenue, le
    versement par la porte, puis le rendez-vous (le versement recopié,
    honoré), le journal, et l'état `inscrit`. */
async function inscrisLeMtnDeLaMaisonWa(k: CanalEnc, l: LigneEnc, arrete: ArreteEnc): Promise<Reponse> {
  const dit = async (t: string): Promise<Reponse> => { await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(t)); return { pris: true }; };
  const d = l.data ?? {};
  const qui = String(d.qui ?? 'la cliente');
  const parQui = String(d.parQui ?? 'l’équipe');
  const moyen = moyenDeLaLigneEnc(l);
  const compte = compteDuMoyenEnc(moyen);
  const momo = (d.momo ?? null) as MomoEnc | null;
  const rate = async (texte: string): Promise<Reponse> => {
    await libereLaReferenceEncWa(k.sb, l);
    await avanceLEncWa(k.sb, l.id, 'a-remettre', 'annule');
    return await dit(texte);
  };
  if (!compte || !estUnMoyenDeLaMaisonEnc(moyen) || !l.piece_id || !momoSuffitEnc(momo) || pourboireEtResteDuEnc(arrete)) return await rate(TEXTE_MOMO_PAS_POSE_ENC);
  const { data: lues, error: errP } = await k.sb.from('invoices').select('id, data').eq('id', l.piece_id).limit(1);
  if (errP) { await avanceLEncWa(k.sb, l.id, 'a-remettre', 'a-confirmer'); return await dit(TEXTE_EN_PANNE_ENC); }
  const p = ((lues ?? []) as { id: string; data?: Record<string, unknown> | null }[])[0];
  /* Sans registre, la porte refuse ce qui dépasse le reste et le merci : le reste se relit juste avant. */
  if (!p?.data || p.data.status === 'annulée' || Math.round(resteDeLaPieceEnc({ ...(p.data as PieceEnc), id: p.id })) !== arrete.noteXof + arrete.resteDuXof) return await rate(TEXTE_NOTE_BOUGEE_ENC);
  if (momo && !momo.aPointer && momo.ref) {
    const v = await reserveLaReferenceEncWa(k.sb, l, momo.ref);
    if (!v?.ok) return await rate(`${texteDuRefusMtnEnc(v ? v.raison : 'serveur', v && !v.ok ? v.enCours : false)} ${TEXTE_CORRIGE_ENC}`);
  }
  const ms = Date.now();
  const versement = versementDeLEquipeEnc({ declarationId: l.id, arrete, compte, momo: momo as MomoEnc, staffId: l.staff_id, prenom: parQui, ms });
  const { data: r, error: errV } = await k.sb.rpc('verse_sur_la_piece', { p_piece_id: l.piece_id, p_versement: versement });
  // deno-lint-ignore no-explicit-any
  const pose = (r ?? {}) as Record<string, any>;
  if (errV || pose.ok !== true) {
    dis('encaissement · porte refusee', { raison: String(pose.raison ?? errV?.message ?? '?').slice(0, 80) });
    return await rate(TEXTE_MOMO_PAS_POSE_ENC);
  }
  const verseXof = Math.round(Number(pose.versementXof) || 0);
  const ecart = pose.dejaVerse !== true && (verseXof !== arrete.noteXof || Math.round(Number(pose.pourboireXof) || 0) !== arrete.pourboireXof);
  const honore = await honoreLeRdvEncWa(k.sb, l, ms, {
    versement: { id: versement.id, amountXof: verseXof || arrete.noteXof, date: versement.ligne.date, method: compte.method, cashbox: compte.cashbox },
    encaisse: encaisseDuRdvEnc(arrete, moyen, momo),
  });
  const gesteId = `geste-wa-enc-${l.id}`;
  const { error: errJ } = await k.sb.from('journal_gestes').upsert({
    id: gesteId, branch_id: l.branch_id,
    data: {
      id: gesteId, ...(l.branch_id ? { branchId: l.branch_id } : {}), quand: new Date(ms).toISOString(), parNom: `${parQui} par WhatsApp`, porte: 'assistant',
      verbe: 'modifie', table: 'invoices', ecran: 'WhatsApp de la Maison', pieceId: l.piece_id,
      piece: `Encaissé par ${parQui} sur WhatsApp : ${francsEnc(arrete.noteXof + arrete.pourboireXof)} ${moyenDitEnc(moyen, parQui)}, ${momo ? referenceDiteEnc(momo) : ''}${arrete.erreurXof > 0 ? `, ${francsEnc(arrete.erreurXof)} reçus en trop à rendre` : ''}${arrete.remiseXof > 0 ? `, remise ${francsEnc(arrete.remiseXof)}` : ''}${arrete.resteDuXof > 0 ? `, reste dû ${francsEnc(arrete.resteDuXof)}` : ''}${honore ? ', rendez-vous honoré' : ''}`,
      champs: honore ? [{ champ: 'Statut', avant: 'confirmé', apres: 'honoré' }] : [],
    },
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (errJ) dis('encaissement · journal refuse', { motif: errJ.message.slice(0, 120) });
  await avanceLEncWa(k.sb, l.id, 'a-remettre', 'inscrit', { ...d, arrete, verse: { versementXof: verseXof, pourboireXof: Math.round(Number(pose.pourboireXof) || 0), resteXof: Math.round(Number(pose.resteXof) || 0), le: new Date(ms).toISOString() } });
  dis('encaissement · inscrit', { moyen, honore, ecart, aPointer: !!momo?.aPointer, remise: arrete.remiseXof > 0, resteDu: arrete.resteDuXof > 0, erreur: arrete.erreurXof > 0 });
  await dit(texteCestInscritEnc({ qui, noteXof: arrete.noteXof, pourboireXof: arrete.pourboireXof, moyen, parQui, finDite: String(d.finDite ?? ''), honore, erreurXof: arrete.erreurXof, remiseXof: arrete.remiseXof, resteDuXof: arrete.resteDuXof, momo }));
  const alerte = alerteDeLEncaissementEnc({ parQui, prenom: String(d.prenomCliente ?? ''), totalXof: arrete.totalXof, moyen, erreurXof: arrete.erreurXof, remiseXof: arrete.remiseXof, resteDuXof: arrete.resteDuXof, momo });
  return { pris: true, alerte: ecart ? { ...alerte, corps: `${alerte.corps}, à vérifier : la porte a posé ${francsEnc(verseXof)}` } : alerte };
}

/** CE QUE L'ÉQUIPE VOIT, la déclaration déjà `a-confirmer` : déjà réglé, une
    remise hors règle (3d : la direction), le choix d'un écart (Pourboire /
    Erreur, Reste dû / Remise), ou le récapitulatif à confirmer. */
async function montreLaDeclarationEncWa(k: CanalEnc, l: LigneEnc, p: PartageEnc): Promise<Reponse> {
  const d = l.data ?? {};
  const qui = String(d.qui ?? 'la cliente');
  const dit = (m: MessageSortant) => ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, m);
  if (p.cas === 'deja-regle') {
    await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'annule');
    await dit(texteALEquipe(l.piece_id ? texteDejaRegleEnc(qui) : texteRienARegleEnc(qui)));
    return { pris: true };
  }
  if (p.cas === 'remise-a-la-direction') {
    /* Lot 3d : elle se demande à la direction (une fois) ; rien n'est inscrit avant sa réponse. */
    if (d.aAccorder) { await dit(texteALEquipe(texteRemiseDemandeeEnc({ qui, remiseXof: p.remiseXof, plafondXof: p.plafondXof, pourquoi: p.pourquoi }))); return { pris: true }; }
    return await demandeLaRemiseALaDirectionWa(k, l, p);
  }
  const recuXof = Math.max(0, (Number(d.montantXof) || 0) - (Number(d.pourboireXof) || 0));
  const corriger = { id: idDuBoutonDeLEncaissement('corriger', l.id), titre: 'Corriger' };
  const arrete = arreteDeLaDeclaration(p, d.choix);
  if (!arrete && p.cas === 'surplus') {
    await dit(boutonsALEquipe(texteDuSurplusEnc({ qui, recuXof, noteXof: p.noteXof, ecartXof: p.ecartXof }), [
      { id: idDuBoutonDeLEncaissement('pourboire', l.id), titre: 'Pourboire' },
      { id: idDuBoutonDeLEncaissement('erreur', l.id), titre: 'Erreur' },
      corriger,
    ]));
    return { pris: true };
  }
  if (!arrete && p.cas === 'manque') {
    await dit(boutonsALEquipe(texteDuManqueEnc({ qui, recuXof, noteXof: recuXof + p.ecartXof, ecartXof: p.ecartXof, remisePossible: p.remisePossible }), [
      { id: idDuBoutonDeLEncaissement('reste-du', l.id), titre: 'Reste dû' },
      ...(p.remisePossible ? [{ id: idDuBoutonDeLEncaissement('remise', l.id), titre: 'Remise' }] : []),
      corriger,
    ]));
    return { pris: true };
  }
  if (!arrete) { await dit(texteALEquipe(TEXTE_PLUS_A_CONFIRMER_ENC)); return { pris: true }; }
  /* Lot 3b : sur quel compte de la Maison, puis la référence (ou un mot). */
  const moyen = moyenDeLaLigneEnc(l);
  if (moyen === 'mtn-maison') {
    await dit(boutonsALEquipe(texteDuCompteEnc({ qui, recuXof: Number(d.montantXof) || 0 }), [
      ...COMPTES_MTN_DE_LA_MAISON_ENC.slice(0, 2).map((c) => ({ id: idDuBoutonDuCompteEnc(c, l.id), titre: c.titre })),
      corriger,
    ]));
    return { pris: true };
  }
  if (estUnMoyenDeLaMaisonEnc(moyen)) {
    if (pourboireEtResteDuEnc(arrete)) {
      await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'annule');
      await dit(texteALEquipe(TEXTE_POURBOIRE_ET_RESTE_DU_ENC));
      return { pris: true };
    }
    if (!momoSuffitEnc(d.momo)) return await prendsLaReferenceEncWa(k, l, d.referenceLue ? null : referenceOuMotEnc(d.reference));
  }
  await dit(boutonsALEquipe(
    texteDuRecapitulatifEnc({
      qui, heureRdv: String(d.heureRdv ?? ''), rituel: String(d.rituel ?? ''), noteXof: arrete.noteXof, pourboireXof: arrete.pourboireXof,
      moyen, parQui: String(d.parQui ?? 'l’équipe'), finDite: String(d.finDite ?? ''),
      remiseXof: arrete.remiseXof, erreurXof: arrete.erreurXof, resteDuXof: arrete.resteDuXof, momo: (d.momo ?? null) as MomoEnc | null,
    }),
    [{ id: idDuBoutonDeLEncaissement('confirmer', l.id), titre: 'Confirmer' }, corriger],
  ));
  return { pris: true };
}

/** LE RÉCAPITULATIF, UNE FOIS : la déclaration passe de `prepare` à
    `a-confirmer` sous condition, avec ce qu'on sait de ses remises ; puis le
    partage sur le reste lu par le poste. Le geste posé (`geste-pose`, 3c) :
    l'encaissement déjà confirmé s'inscrit. */
async function recapituleLEncaissementWa(sb: Sb, id: string, jeton: string, phoneId: string): Promise<Reponse> {
  if (!jeton || !phoneId) { dis('encaissement · cles Meta absentes'); return { pris: false }; }
  const l = await laDeclarationEncWa(sb, id);
  if (!l || l === 'erreur') return { pris: false };
  const k: CanalEnc = { sb, jeton, phoneId };
  if (l.etat === 'geste-pose') return await inscrisApresLeGesteEncWa(k, l);
  if (l.etat !== 'prepare') return { pris: true };
  const remiseDejaLa = await remiseDejaLaEncWa(sb, l);
  if (remiseDejaLa === null) return { pris: false };
  const data = { ...(l.data ?? {}), remiseDejaLa };
  if (!(await avanceLEncWa(sb, id, l.etat, 'a-confirmer', data))) return { pris: true };
  const vue: LigneEnc = { ...l, etat: 'a-confirmer', data };
  return await montreLaDeclarationEncWa(k, vue, partageDeLaLigneEnc(vue));
}

/** LE RENDEZ-VOUS HONORÉ, SOUS CONDITION (`updated_at`, quatre essais) : sa
    fin réelle, qui l'a encaissé ; `honoreAuReglement` fait faire les suites
    au Trône. Un rendez-vous déjà honoré garde son honneur. */
async function honoreLeRdvEncWa(sb: Sb, l: LigneEnc, ms: number, en: {
  /** Lot 3b : le versement posé sur la pièce, recopié sur le rendez-vous (comme rdvRegle). */
  versement?: { id: string; amountXof: number; date: string; method: string; cashbox: string };
  /** Lot 3e : combien, comment, et ce qui sort de l'ordinaire, pour la fiche et En direct. */
  encaisse?: EncaisseDuRdvEnc;
} = {}): Promise<boolean> {
  const le = new Date(ms).toISOString();
  for (let essai = 0; essai < 4; essai += 1) {
    const { data, error } = await sb.from('appointments').select('id, data, updated_at').eq('id', l.rdv_id).limit(1);
    if (error) { dis('encaissement · rendez-vous illisible', { motif: error.message.slice(0, 120) }); return false; }
    const row = ((data ?? []) as (Ligne & { updated_at?: string })[])[0];
    if (!row?.data || !row.updated_at) return false;
    const d = en.versement && l.piece_id ? rdvAvecLeVersementEnc(row.data, en.versement, l.piece_id) : row.data;
    /* Seul un rendez-vous confirmé (ou déjà honoré) s'honore ici. */
    if (d.status !== 'confirmé' && d.status !== 'honoré') return false;
    const apres = {
      ...d,
      finReelle: { le: String(l.data?.finLe ?? le), dite: String(l.data?.finDite ?? '') },
      encaissePar: { staffId: l.staff_id, prenom: String(l.data?.parQui ?? ''), demande: l.id, le, ...(en.encaisse ?? {}) },
      ...(d.status !== 'honoré' ? { status: 'honoré', honoreAuReglement: { le } } : {}),
    };
    const { data: ecrit, error: errE } = await sb.from('appointments').update({ data: apres })
      .eq('id', l.rdv_id).eq('updated_at', row.updated_at).select('id');
    if (errE) { dis('encaissement · honneur refuse par la base', { motif: errE.message.slice(0, 160) }); return false; }
    if (Array.isArray(ecrit) && ecrit.length > 0) return true;
  }
  return false;
}

/** L'ALERTE À LA DIRECTION, quand la base nous rappelle (aucun webhook pour la porter). */
async function alerteALaDirectionEncWa(a: { titre: string; corps: string; url: string }): Promise<void> {
  try {
    const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
    const cle = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    if (!base || !cle) return;
    const res = await fetch(`${base}/functions/v1/push-notify`, {
      method: 'POST', signal: AbortSignal.timeout(8_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cle}` },
      body: JSON.stringify({ mode: 'direction', title: a.titre, body: a.corps, url: a.url }),
    });
    dis('encaissement · direction alertee', { statut: res.status });
  } catch (e) {
    dis('encaissement · direction non alertee', { motif: String(e).slice(0, 120) });
  }
}

/** L'INSCRIPTION, la déclaration déjà prise (`a-remettre`) : la ligne « à
    remettre » (la note, le pourboire à part), puis le rendez-vous honoré. */
async function inscrisLEncaissementWa(k: CanalEnc, l: LigneEnc, arrete: ArreteEnc, branchRepli: string | null): Promise<Reponse> {
  /* Lot 3b : un MoMo de la Maison se pose sur sa pièce, rien n'est à remettre. */
  if (estUnMoyenDeLaMaisonEnc(moyenDeLaLigneEnc(l))) return await inscrisLeMtnDeLaMaisonWa(k, l, arrete);
  const dit = async (t: string): Promise<Reponse> => { await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(t)); return { pris: true }; };
  const d = l.data ?? {};
  const qui = String(d.qui ?? 'la cliente');
  const parQui = String(d.parQui ?? 'l’équipe');
  const moyen: MoyenARemettreEnc = moyenDeLaLigneEnc(l) === 'mtn-employe' ? 'mtn-employe' : 'especes';
  const ms = Date.now();
  const { error } = await k.sb.from('tpe_especes').insert({
    id: `esp-${l.rdv_id}-${ms.toString(36)}`, branch_id: l.branch_id ?? branchRepli ?? '', membre_id: l.staff_id, nom: parQui,
    rdv_id: l.rdv_id, piece_id: l.piece_id, montant_xof: arrete.noteXof, pourboire_xof: arrete.pourboireXof,
    prenom: String(d.prenomCliente ?? '') || 'Cliente', prestations: String(d.rituel ?? '') || null,
    declare_le: new Date(ms).toISOString(), statut: 'a-remettre', source: 'whatsapp', moyen,
  });
  if (error) {
    dis('encaissement · especes refusees', { motif: error.message.slice(0, 160) });
    /* Un TPE a déclaré au même instant : sa déclaration tient. Sinon, on peut reconfirmer. */
    if (error.code === '23505') { await avanceLEncWa(k.sb, l.id, 'a-remettre', 'annule'); return await dit(texteDejaRemisEnc(qui)); }
    await avanceLEncWa(k.sb, l.id, 'a-remettre', 'a-confirmer');
    return await dit(TEXTE_EN_PANNE_ENC);
  }
  const honore = await honoreLeRdvEncWa(k.sb, l, ms, { encaisse: encaisseDuRdvEnc(arrete, moyen) });
  const gesteId = `geste-wa-enc-${l.id}`;
  const { error: errJ } = await k.sb.from('journal_gestes').upsert({
    id: gesteId, branch_id: l.branch_id,
    data: {
      id: gesteId, ...(l.branch_id ? { branchId: l.branch_id } : {}), quand: new Date(ms).toISOString(), parNom: `${parQui} par WhatsApp`, porte: 'assistant',
      verbe: 'modifie', table: 'appointments', ecran: 'WhatsApp de la Maison', pieceId: l.rdv_id,
      piece: `Encaissé par ${parQui} sur WhatsApp : ${francsEnc(arrete.totalXof)} ${moyenDitEnc(moyen, parQui)}, à remettre${arrete.remiseXof > 0 ? `, remise ${francsEnc(arrete.remiseXof)}` : ''}${arrete.resteDuXof > 0 ? `, reste dû ${francsEnc(arrete.resteDuXof)}` : ''}${honore ? ', rendez-vous honoré' : ''}`,
      champs: honore ? [{ champ: 'Statut', avant: 'confirmé', apres: 'honoré' }] : [],
    },
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (errJ) dis('encaissement · journal refuse', { motif: errJ.message.slice(0, 120) });
  dis('encaissement · inscrit', { moyen, honore, remise: arrete.remiseXof > 0, resteDu: arrete.resteDuXof > 0, erreur: arrete.erreurXof > 0 });
  await dit(texteCestInscritEnc({ qui, noteXof: arrete.noteXof, pourboireXof: arrete.pourboireXof, moyen, parQui, finDite: String(d.finDite ?? ''), honore, erreurXof: arrete.erreurXof, remiseXof: arrete.remiseXof, resteDuXof: arrete.resteDuXof }));
  return { pris: true, alerte: alerteDeLEncaissementEnc({ parQui, prenom: String(d.prenomCliente ?? ''), totalXof: arrete.totalXof, moyen, erreurXof: arrete.erreurXof, remiseXof: arrete.remiseXof, resteDuXof: arrete.resteDuXof }) };
}

/** « CONFIRMER » : ce qui s'inscrit, arrêté ; une remise attend d'abord le
    Trône (`a-poser-le-geste`) ; sinon la déclaration se prend
    (`a-remettre`, sous condition) et s'inscrit. */
async function confirmeLEncaissementWa(k: CanalEnc, l: LigneEnc, branchRepli: string | null): Promise<Reponse> {
  const dit = async (t: string): Promise<Reponse> => { await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(t)); return { pris: true }; };
  if (l.etat !== 'a-confirmer') return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  const d = l.data ?? {};
  const arrete = d.gestePose === true && d.arrete ? (d.arrete as ArreteEnc) : arreteDeLaDeclaration(partageDeLaLigneEnc(l), d.choix);
  if (!arrete || !(arrete.noteXof > 0) || !l.piece_id) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  /* Lot 3b : un MoMo de la Maison ne se confirme qu'avec son compte et sa référence (ou un mot). */
  const moyenDit = moyenDeLaLigneEnc(l);
  if (moyenDit === 'mtn-maison' || (estUnMoyenDeLaMaisonEnc(moyenDit) && (!momoSuffitEnc(d.momo) || pourboireEtResteDuEnc(arrete)))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  const { data: dejaEsp, error: errEsp } = await k.sb.from('tpe_especes').select('id').eq('rdv_id', l.rdv_id).eq('statut', 'a-remettre').limit(1);
  if (errEsp) return await dit(TEXTE_EN_PANNE_ENC);
  if ((dejaEsp ?? []).length > 0) { await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'annule'); return await dit(texteDejaRemisEnc(String(d.qui ?? 'la cliente'))); }
  if (arrete.remiseXof > 0 && d.gestePose !== true) {
    /* La remise se pose au Trône (le tarif et la pièce y vivent) ; la base nous rappelle une fois posée. */
    if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-poser-le-geste', { ...d, arrete }))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
    return await dit(TEXTE_REMISE_AU_TRONE_ENC);
  }
  if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-remettre', { ...d, arrete }))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  return await inscrisLEncaissementWa(k, l, arrete, branchRepli);
}

/** LE GESTE POSÉ AU TRÔNE : le reste lu doit être celui attendu (la note et ce
    qui reste dû), sinon rien ne s'inscrit ; l'alerte part d'ici. */
async function inscrisApresLeGesteEncWa(k: CanalEnc, l: LigneEnc): Promise<Reponse> {
  const arrete = l.data?.arrete as ArreteEnc | undefined;
  if (!arrete) return { pris: true };
  const data = { ...(l.data ?? {}), gestePose: true };
  if (Math.round(Number(l.reste_vu_xof) || 0) !== arrete.noteXof + arrete.resteDuXof) {
    if (await avanceLEncWa(k.sb, l.id, 'geste-pose', 'annule', data)) {
      await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(TEXTE_NOTE_CHANGEE_ENC));
    }
    return { pris: true };
  }
  if (!(await avanceLEncWa(k.sb, l.id, 'geste-pose', 'a-remettre', data))) return { pris: true };
  const r = await inscrisLEncaissementWa(k, { ...l, data }, arrete, null);
  if (r.alerte) await alerteALaDirectionEncWa(r.alerte);
  return { pris: r.pris };
}

/** UN ÉCART TRANCHÉ : Pourboire, Erreur, Reste dû ou Remise ; puis le
    récapitulatif à confirmer. */
async function choisisLEcartEncWa(k: CanalEnc, l: LigneEnc, choix: ChoixEnc): Promise<Reponse> {
  const dit = async (t: string): Promise<Reponse> => { await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(t)); return { pris: true }; };
  if (l.etat !== 'a-confirmer') return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  const p = partageDeLaLigneEnc(l);
  if (!arreteDeLaDeclaration(p, choix)) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  const data = { ...(l.data ?? {}), choix };
  if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', data))) return await dit(TEXTE_PLUS_A_CONFIRMER_ENC);
  return await montreLaDeclarationEncWa(k, { ...l, data }, p);
}

/** UN BOUTON DE L'ENCAISSEMENT, touché par qui a déclaré. */
async function joueLeBoutonDeLEncaissementWa(c: ContexteDeLaDemande, b: { geste: GesteDuBoutonEnc; id: string }): Promise<Reponse> {
  const l = await laDeclarationEncWa(c.sb, b.id);
  if (l === 'erreur') { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_ENC)); return { pris: true }; }
  if (!l || cleWa(l.numero) !== cleWa(c.o.numero) || l.staff_id !== c.qui.staffId) {
    await ditALEquipeWa(c, texteALEquipe(TEXTE_PLUS_A_CONFIRMER_ENC));
    return { pris: true };
  }
  const k: CanalEnc = { sb: c.sb, jeton: c.o.jeton, phoneId: c.o.phoneId };
  if (b.geste === 'corriger') {
    const ok = await avanceLEncWa(c.sb, l.id, 'a-confirmer', 'annule');
    /* Lot 3b : la référence réservée se libère (le même déclarant). */
    if (ok) await libereLaReferenceEncWa(c.sb, l);
    await ditALEquipeWa(c, texteALEquipe(ok ? TEXTE_CORRIGE_ENC : TEXTE_PLUS_A_CONFIRMER_ENC));
    return { pris: true };
  }
  if (estUnChoixEnc(b.geste)) return await choisisLEcartEncWa(k, l, b.geste);
  return await confirmeLEncaissementWa(k, l, c.qui.branchId);
}

/* ── LOT 3d : UNE REMISE HORS RÈGLE PART À LA DIRECTION ─────────────────
   La déclaration garde `aAccorder` (toujours `a-confirmer`). La direction :
   par WhatsApp (Accepter / Refuser) si sa fenêtre de 24 h est ouverte, sinon
   par le modèle `remise_a_accorder` une fois approuvé (`WA_TEMPLATE_REMISE`) ;
   toujours une alerte, et la carte « Remises à accorder » du Trône (Demander
   à Perle), qui répond par la porte du personnel (`remiseAccord`). */

/** LA DIRECTION, ses numéros : l'équipe qui porte le nom d'un compte souverain ou gérant. */
async function lesNumerosDeLaDirectionWa(sb: Sb): Promise<{ teamId: string; numero: string; prenom: string }[]> {
  const { data: st, error } = await sb.from('staff').select('name, role').in('role', ['souverain', 'gerant']);
  if (error) { dis('remise · direction illisible', { motif: error.message.slice(0, 120) }); return []; }
  const noms = new Set(((st ?? []) as { name?: string | null }[]).map((s) => String(s.name ?? '').trim()).filter(Boolean));
  if (noms.size === 0) return [];
  const { data: t } = await sb.from('team').select('id, data');
  return ((t ?? []) as Ligne[])
    .filter((x) => noms.has(String(x.data?.name ?? '').trim()) && numeroWa(String(x.data?.phone ?? '')).length >= 8)
    .map((x) => ({ teamId: x.id, numero: numeroWa(String(x.data.phone)), prenom: String(x.data.name ?? '').trim().split(/\s+/)[0] }));
}

/** SA FENÊTRE DE 24 HEURES : un message entrant de ce numéro depuis moins de 23 h 30. */
async function fenetreOuverteWa(sb: Sb, numero: string, ms: number): Promise<boolean> {
  const { data, error } = await sb.from('messages_wa').select('id').eq('data->>numero', numero).eq('data->>sens', 'entrant')
    .gte('data->>quand', new Date(ms - 23.5 * 3_600_000).toISOString()).limit(1);
  return !error && (data ?? []).length > 0;
}

/** LA DEMANDE À LA DIRECTION, une fois : `aAccorder` sur la déclaration, le mot à l'équipe, puis la direction. */
async function demandeLaRemiseALaDirectionWa(k: CanalEnc, l: LigneEnc, p: Extract<PartageEnc, { cas: 'remise-a-la-direction' }>): Promise<Reponse> {
  const d = l.data ?? {};
  const qui = String(d.qui ?? 'la cliente');
  const ms = Date.now();
  const aAccorder: AAccorderEnc = { remiseXof: p.remiseXof, plafondXof: p.plafondXof, pourquoi: p.pourquoi, demandeLe: new Date(ms).toISOString() };
  if (!(await avanceLEncWa(k.sb, l.id, 'a-confirmer', 'a-confirmer', { ...d, aAccorder }))) return { pris: true };
  await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, l.numero, l.branch_id, texteALEquipe(texteRemiseDemandeeEnc({ qui, remiseXof: p.remiseXof, plafondXof: p.plafondXof, pourquoi: p.pourquoi })));
  const corps = texteDeLaDemandeDeRemiseEnc({ parQui: String(d.parQui ?? 'l’équipe'), qui, heureRdv: String(d.heureRdv ?? ''), remiseXof: p.remiseXof, resteXof: Math.round(Number(l.reste_vu_xof) || 0), pourquoi: p.pourquoi });
  const boutons = [{ id: idDuBoutonDeLAccordEnc(true, l.id), titre: 'Accepter' }, { id: idDuBoutonDeLAccordEnc(false, l.id), titre: 'Refuser' }];
  const modele = (Deno.env.get('WA_TEMPLATE_REMISE') ?? '').trim();
  let parWhatsApp = 0;
  for (const dir of await lesNumerosDeLaDirectionWa(k.sb)) {
    if (cleWa(dir.numero) === cleWa(l.numero)) continue;
    if (await fenetreOuverteWa(k.sb, dir.numero, ms)) {
      const r = await ditAuNumeroEncWa(k.sb, k.jeton, k.phoneId, dir.numero, l.branch_id, boutonsALEquipe(corps, boutons));
      if (r.waId) parWhatsApp += 1;
    } else if (modele) {
      const charge = {
        messaging_product: 'whatsapp', to: dir.numero, type: 'template',
        template: {
          name: modele, language: { code: 'fr' },
          components: [
            { type: 'body', parameters: [dir.prenom, String(d.parQui ?? 'l’équipe'), francsEnc(p.remiseXof), qui, francsEnc(Math.round(Number(l.reste_vu_xof) || 0))].map((text) => ({ type: 'text', text })) },
            { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: boutons[0].id }] },
            { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: boutons[1].id }] },
          ],
        },
      };
      const rendu = await envoieAGraph(k.jeton, k.phoneId, charge);
      await laisseLaTrace(k.sb, { numero: dir.numero, m: { forme: 'boutons', etape: 'besoin', corps, boutons }, rendu, parQui: OPALE, ...(l.branch_id ? { branchId: l.branch_id } : {}) });
      if (rendu.waId) parWhatsApp += 1;
    }
  }
  dis('remise · demandee a la direction', { parWhatsApp, pourquoi: p.pourquoi });
  await alerteALaDirectionEncWa({ titre: 'Une remise à accorder', corps, url: '/trone/#/demander-a-perle' });
  return { pris: true };
}

/** LA RÉPONSE DE LA DIRECTION, une fois (sous condition) : accordée, le
    récapitulatif repart à l'équipe ; refusée, rien n'est inscrit. Rend le mot
    pour la direction. */
async function accordeLaRemiseWa(sb: Sb, id: string, oui: boolean, par: string, canal: 'whatsapp' | 'trone', jeton: string, phoneId: string): Promise<{ ok: boolean; texte: string }> {
  const l = await laDeclarationEncWa(sb, id);
  if (!l || l === 'erreur' || l.etat !== 'a-confirmer' || !l.data?.aAccorder || l.data?.accord) return { ok: false, texte: TEXTE_ACCORD_DEJA_ENC };
  const accord: AccordEnc = { oui, par: par.slice(0, 120), le: new Date().toISOString(), canal };
  const data = { ...l.data, accord };
  const qui = String(l.data.qui ?? 'la cliente');
  if (!(await avanceLEncWa(sb, l.id, 'a-confirmer', oui ? 'a-confirmer' : 'annule', data))) return { ok: false, texte: TEXTE_ACCORD_DEJA_ENC };
  const k: CanalEnc = { sb, jeton, phoneId };
  dis('remise · reponse de la direction', { oui, canal });
  if (!oui) {
    await ditAuNumeroEncWa(sb, jeton, phoneId, l.numero, l.branch_id, texteALEquipe(texteRemiseRefuseeEnc(qui)));
  } else {
    await ditAuNumeroEncWa(sb, jeton, phoneId, l.numero, l.branch_id, texteALEquipe(texteRemiseAccordeeEnc(qui, Number(l.data.aAccorder.remiseXof) || 0)));
    const vue: LigneEnc = { ...l, data };
    await montreLaDeclarationEncWa(k, vue, partageDeLaLigneEnc(vue));
  }
  return { ok: true, texte: texteAccordNoteEnc(oui, qui) };
}

/** UN BOUTON DE L'ACCORD, touché depuis un numéro de la direction. */
async function joueLeBoutonDeLAccordWa(c: ContexteDeLaDemande, b: { oui: boolean; id: string }): Promise<Reponse> {
  const direction = await lesNumerosDeLaDirectionWa(c.sb);
  if (!direction.some((x) => x.teamId === c.qui.staffId)) { await ditALEquipeWa(c, texteALEquipe(TEXTE_ACCORD_DEJA_ENC)); return { pris: true }; }
  const r = await accordeLaRemiseWa(c.sb, b.id, b.oui, `${c.qui.prenom} (WhatsApp)`, 'whatsapp', c.o.jeton, c.o.phoneId);
  await ditALEquipeWa(c, texteALEquipe(r.texte));
  return { pris: true };
}

/** LA DEMANDE DE L'ÉQUIPE. `null` : ce n'est pas une demande (ou rien ne
    peut la lire), le message suit son chemin d'avant. */
async function laDemandeDeLEquipe(sb: Sb, o: Appel, docs: Map<string, any>): Promise<Reponse | null> {
  if (o.tiroir !== 'equipe') return null;
  const msgs = await lesMessagesDeLaDemandeWa(sb, o.numero, o.waIds);
  if (!msgs || msgs.length === 0) return null;
  const boutons = msgs.filter((m) => estUnBoutonDeLaDemande(m.bouton));
  const textes = msgs.filter((m) => !m.bouton && m.texte);
  const texte = textes.map((m) => m.texte).join('\n').trim();
  /* Lot 3b : la réponse à « quelle référence ? » — une référence, ou un mot
     qui n'a rien d'une autre demande — pour la déclaration qui l'attend. */
  const demandeOuArgent = ressembleAUneDemande(texte) || ressembleAUnEncaissement(texte);
  const reponse = boutons.length === 0 ? referenceOuMotEnc(texte, { reponse: true }) : null;
  const attend = reponse && (reponse.ref || !demandeOuArgent) ? await laDeclarationQuiAttendWa(sb, o.numero, Date.now()) : null;
  if (boutons.length === 0 && !attend && !demandeOuArgent) return null;
  if (!o.jeton || !o.phoneId) { dis('demande · cles Meta absentes'); return null; }
  const qui = await quiDemandeWa(sb, o.numero);
  if (!qui || !peutDemanderAOpale(qui.role)) {
    dis('demande · numero sans droit de demander');
    /* Un bouton des demandes touché par un numéro sans droit : rien ne bouge, rien ne sonne. */
    return boutons.length > 0 ? { pris: true } : null;
  }
  const ms = Date.now();
  const pris = await prendsLesMessagesWa(sb, (boutons.length > 0 ? boutons : textes).map((m) => m.id), ms);
  if (pris.length === 0) { dis('demande · deja prise par un autre appel'); return { pris: true }; }
  const c: ContexteDeLaDemande = { sb, o, qui, docs, ms, aujourdhui: jourDeCotonou(ms), maintenantMin: minutesDeCotonou(ms) };
  await enTrainDEcrire(sb, o.jeton, o.phoneId, msgs[msgs.length - 1].waId);
  if (attend && reponse && attend.staff_id === qui.staffId) {
    return await prendsLaReferenceEncWa({ sb, jeton: o.jeton, phoneId: o.phoneId }, attend, reponse);
  }
  if (boutons.length === 0 && !demandeOuArgent) return { pris: true };
  if (boutons.length > 0) {
    const id = boutons[boutons.length - 1].bouton;
    const accord = lisLeBoutonDeLAccordEnc(id);
    if (accord) return await joueLeBoutonDeLAccordWa(c, accord);
    const compte = lisLeBoutonDuCompteEnc(id);
    if (compte) return await joueLeBoutonDuCompteEncWa(c, compte);
    const enc = lisLeBoutonDeLEncaissement(id);
    if (enc) return await joueLeBoutonDeLEncaissementWa(c, enc);
    const pose = lisLeBoutonDeLaPose(id);
    if (pose) return await joueLeBoutonDeLaPoseWa(c, pose);
    return await joueLeBoutonDeLaDemandeWa(c, lisLeBoutonDeLaDemande(id));
  }
  const lue = await litLaDemandeWa(sb, texte, ms);
  dis('demande · lue', { geste: lue?.geste ?? 'illisible' });
  if (!lue || lue.geste === 'aucune') return null;
  if (lue.geste === 'poser') return await proposeLaPoseWa(c, lue);
  if (lue.geste === 'encaisser') {
    const quand = Date.parse(textes[textes.length - 1]?.quand ?? '');
    return await proposeLEncaissementWa(c, lue, lue.encaissement ?? null, Number.isFinite(quand) ? quand : ms, texte);
  }
  const rdvs = await lesRendezVousAVenirWa(sb, c.aujourdhui);
  if (!rdvs) { await ditALEquipeWa(c, texteALEquipe(TEXTE_EN_PANNE_DEM)); return { pris: true }; }
  const plan = leRendezVousDeLaDemande({ lue, rdvs: rdvs.map((x) => x.rdv), aujourdhui: c.aujourdhui, maintenantMin: c.maintenantMin });
  if (plan.genre === 'introuvable') {
    await ditALEquipeWa(c, texteALEquipe(texteIntrouvableDem({ cherche: lue.cliente, ...(lue.depuisDate ? { depuisDate: lue.depuisDate } : {}) })));
    return { pris: true };
  }
  if (plan.genre === 'plusieurs') {
    await ditALEquipeWa(c, boutonsALEquipe(
      texteDesRendezVousTrouvesDem({ cherche: lue.cliente, rdvs: plan.rdvs, aujourdhui: c.aujourdhui }),
      plan.rdvs.map((r, i) => ({
        id: idDuBoutonDeLaDemande({ geste: 'choisir', rdvId: r.id, ...(lue.versDate ? { date: lue.versDate } : {}), ...(lue.versHeure ? { time: lue.versHeure } : {}) }),
        titre: titreDuRendezVousDem(r, i + 1),
      })),
    ));
    return { pris: true };
  }
  const r = rdvs.find((x) => x.rdv.id === plan.rdv.id) as RdvLuDeLaDemande;
  return await recapituleLeDeplacementWa(c, r, { ...(lue.versDate ? { versDate: lue.versDate } : {}), ...(lue.versHeure ? { versHeure: lue.versHeure } : {}) });
}

async function servirLeNumero(sb: Sb, o: Appel): Promise<Reponse> {
  const docs = await litLesDocuments(sb);
  if (!docs) return { pris: false };
  /* ⓪ LES DEMANDES DE L'ÉQUIPE (3 décembre 2026) : un numéro de l'équipe qui
     demande à Opale de déplacer un rendez-vous. Ce qui n'est pas une demande
     rend `null` et suit son chemin d'avant (l'alerte au Trône, ou Opale pour
     les numéros d'essai). */
  if (o.tiroir === 'equipe') {
    const demande = await laDemandeDeLEquipe(sb, o, docs);
    if (demande) return demande;
  }
  /* ⓪ LE TRI DES DÉMARCHEURS (29 octobre 2026, maquette Re299vtp… validée),
     AVANT l'interrupteur : un numéro inconnu est jugé même quand l'automate
     ne le sert pas. Bloqué ou rangé dans les propositions, personne ne lui
     répond. La fonction `tri-des-messages` injoignable : comme avant. */
  if (o.tiroir === 'clientes' && await estRangeParLeTri(sb, o, docs.get('mnd_tri_des_messages'))) return { pris: true };
  const cfg = docs.get('mnd_auto_config') ?? {};
  const reglage = reglageDeLAutomate(cfg?.automateWa);
  /* ⓪ bis QUI RÉPOND (4 novembre 2026) : Opale, et son tour remplace celui
     de l'automate ; elle sert toutes les clientes, et l'équipe pour ses
     numéros d'essai. L'automate reste en réserve (`mnd_opale.qui`). */
  if (reglageDOpale(docs.get(CLE_D_OPALE)).qui === 'opale') {
    if (!opaleSert({ tiroir: o.tiroir, numero: o.numero, numerosEssai: reglage.numerosEssai, cle: cleWa })) {
      dis('opale · numero non servi', { tiroir: o.tiroir });
      return { pris: false };
    }
    if (!o.jeton || !o.phoneId) { dis('cles Meta absentes : la Maison repond elle-meme'); return { pris: false }; }
    const maisonDOpale = {
      nom: String(docs.get('mnd_house_identity')?.nom ?? '').trim() || 'Maison MND',
      itineraire: typeof cfg?.itineraire === 'string' ? cfg.itineraire : '',
      carte: typeof cfg?.mapsLink === 'string' ? cfg.mapsLink : '',
    };
    /* SON PLAFOND DU MOIS, LE FREIN DU NUMÉRO (1er décembre 2026, audit
       A8) : atteints, Opale se retire de ce tour et l'automate en réserve le
       prend, plus bas, comme si la direction l'avait choisi. */
    const retrait = await opaleSeRetire(sb, o.numero, docs);
    for (let essai = 0; !retrait && essai < 2; essai += 1) {
      const r = await unTourDOpale(sb, o, docs, reglage, maisonDOpale, essai);
      if (r !== 'rejoue') return r;
    }
    if (!retrait) {
      dis('opale · le fil a bouge deux fois pendant le tour : la Maison repond elle-meme');
      return { pris: false };
    }
    dis('opale · l automate en reserve prend le tour', { pourquoi: retrait });
  }
  /* ① L'INTERRUPTEUR, avant toute autre lecture : éteint, personne ; en
     essai, les numéros listés seulement ; ouvert, les clientes. */
  if (!numeroServi(reglage, o.numero, o.tiroir)) {
    dis('numero non servi', { mode: reglage.mode, tiroir: o.tiroir, essais: reglage.numerosEssai.length });
    return { pris: false };
  }
  if (!o.jeton || !o.phoneId) { dis('cles Meta absentes : la Maison repond elle-meme'); return { pris: false }; }
  const maison = {
    nom: String(docs.get('mnd_house_identity')?.nom ?? '').trim() || 'Maison MND',
    itineraire: typeof cfg?.itineraire === 'string' ? cfg.itineraire : '',
    /* Le lien des Paramètres ; celui de la branche passe devant au tour. */
    carte: typeof cfg?.mapsLink === 'string' ? cfg.mapsLink : '',
  };
  for (let essai = 0; essai < 2; essai += 1) {
    const r = await unTour(sb, o, docs, reglage, maison, essai);
    if (r !== 'rejoue') return r;
  }
  dis('le fil a bouge deux fois pendant le tour : la Maison repond elle-meme');
  return { pris: false };
}

async function unTour(
  // deno-lint-ignore no-explicit-any
  sb: Sb, o: Appel, docs: Map<string, any>, reglage: ReglageDeLAutomate, maison: { nom: string; itineraire: string; carte: string }, essai: number,
): Promise<Reponse | 'rejoue'> {
  const debut = Date.now();
  const ms = debut;

  /* ② L'ÉTAT DU FIL ET LA MAIN DE L'ÉQUIPE. */
  const { data: lignesDuFil, error: errFil } = await sb.from('fils_automate').select('id, data')
    .in('id', [`fil-${o.numero}`, `main-${o.numero}`]);
  if (errFil) { dis('fils_automate illisible (0125 posee ?)', { motif: errFil.message.slice(0, 120) }); return { pris: false }; }
  const brutDuFil = ((lignesDuFil ?? []) as Ligne[]).find((l) => l.id === `fil-${o.numero}`)?.data;
  const fil = etatLuWa(brutDuFil, o.numero, ms);
  const versionLue = Number(brutDuFil?.version ?? 0) || 0;
  const main = (((lignesDuFil ?? []) as Ligne[]).find((l) => l.id === `main-${o.numero}`)?.data ?? null) as MainDuFil | null;

  /* ③ LE TOUR. Le bouton « Changer l'heure » de Perle (2 novembre 2026)
     n'est pas un choix de l'automate : le tour ordinaire l'écarte. Confié avec
     `deplacer`, il fait son propre tour, AVANT le garde du tour vide. */
  let lu = await leTourDuNumero(sb, o.numero, o.waIds, fil, ms);
  if (lu === 'pas-a-lui' && o.deplacer) {
    const entrants = await litLesEntrants(sb, o.numero, ms);
    lu = entrants ? tourDuBoutonDeDeplacer(entrants, o.waIds, fil?.traites ?? []) ?? 'pas-a-lui' : null;
  }
  if (lu === null || lu === 'pas-a-lui') return { pris: false };
  if (lu === 'traite' || lu === 'un-autre') { dis('tour laisse a un autre appel', { pourquoi: lu }); return { pris: true }; }
  const tour = lu;

  /* ④ LES FICHES, ET LE PREMIER MESSAGE. */
  const fiches = await lesFichesDuNumero(sb, o.numero);
  if (!fiches) return { pris: false };
  const premierMessage = await estUnPremierMessage(sb, o.numero, tour);
  if (premierMessage === null) return { pris: false };
  /* La parole de la Maison ne se lit plus : la règle des sept jours est
     levée (14 octobre 2026), l'automate mène toujours. */

  /* ⑤ QUI PARLE, avant toute lecture de l'agenda. */
  const ctxLeger: ContexteLeger = {
    maintenantMs: ms, numero: o.numero, tiroir: o.tiroir, reglage, fiches, premierMessage, main,
    /* Les réponses de la Maison (le conseil, 14 octobre 2026). */
    conseil: conseilDeLaMaison(docs.get('mnd_reponses_maison')),
  };
  /* Le déplacement demandé par le bouton : le tour se lit comme une demande
     de déplacer, même en plein parcours. */
  let rdvDemande: string | null = o.deplacer ?? null;
  let juge = jugeLaParole(fil, rdvDemande ? tourPourDeplacer(tour) : tour, ctxLeger);

  /* ⑤ bis LA RÉCEPTION (27 octobre 2026). Le juge se tait, mais ce n'est
     pas un silence voulu (`laReceptionPeutParler`) : « en train d'écrire »,
     l'attente de la rafale, puis la fonction `reception-wa` fait répondre
     Claude et dit la suite. Un rendez-vous, une création, une réparation :
     son mot précède la liste du parcours, qui prend la main. Le reste part
     seul (« clos »), ou passe la main à l'équipe. Sans réponse d'elle, son
     mot de secours : jamais un silence. */
  let tourDuParcours = rdvDemande ? tourPourDeplacer(tour) : tour;
  let reception: ReponseDeLaReception | null = null;
  let dejaEcrit = false;
  if (juge.parole === 'silence') {
    if (!laReceptionPeutParler(fil, tour, ctxLeger, reglageDeLaReception(docs.get(CLE_DE_LA_RECEPTION)))) return { pris: false };
    /* Un « Ok » après un mot sans question : rien à répondre (31 octobre 2026). */
    if (unMerciSansSuite(tour, await leDernierMotDeLaMaison(sb, o.numero))) { dis('un merci sans question : rien a repondre'); return { pris: false }; }
    if (essai === 0) {
      await enTrainDEcrire(sb, o.jeton, o.phoneId, tour.waIds[tour.waIds.length - 1]);
      await attends(ATTENTE_DU_TOUR_MS);
      const apres = await leTourDuNumero(sb, o.numero, o.waIds, fil, Date.now());
      if (apres === 'un-autre' || apres === 'traite') { dis('un message plus recent repondra', { pourquoi: apres }); return { pris: true }; }
      if (apres === null || apres === 'pas-a-lui') return { pris: false };
      dejaEcrit = true;
    }
    reception = await demandeALaReception(o, { tour, fiches, docs, ms });
    if (SUITES_DU_PARCOURS.includes(reception.suite)) {
      /* « deplacer » (2 novembre 2026) : les places du rendez-vous qu'elle a. */
      if (reception.suite === 'deplacer') rdvDemande = reception.rdvId ?? null;
      tourDuParcours = reception.suite === 'deplacer' ? tourPourDeplacer(tour, true) : tourPourLeParcours(tour);
      juge = jugeLaParole(fil, tourDuParcours, ctxLeger);
      if (juge.parole === 'silence') reception = { texte: reception.texte, suite: 'rien' };
    }
  }
  const direct = !!reception && !SUITES_DU_PARCOURS.includes(reception.suite);

  /* ⑥ ⑦ « EN TRAIN D'ÉCRIRE », l'attente, et l'agenda pendant ce temps. */
  const aujourdhui = instantACotonou(ms).iso;
  let agenda: AgendaLu | null = null;
  if (juge.parole === 'parle' && !direct) {
    const titulaire = fiches.find((f) => f.parPhone) ?? fiches[0];
    const lecture = litLAgenda(sb, docs, titulaire?.branchId, aujourdhui, reglage.horizonJours);
    if (essai === 0 && !dejaEcrit) {
      await enTrainDEcrire(sb, o.jeton, o.phoneId, tour.waIds[tour.waIds.length - 1]);
      await attends(ATTENTE_DU_TOUR_MS);
      const apres = await leTourDuNumero(sb, o.numero, o.waIds, fil, Date.now());
      if (apres === 'un-autre' || apres === 'traite') {
        await lecture.catch(() => null);
        dis('un message plus recent repondra', { pourquoi: apres });
        return { pris: true };
      }
      /* Le bouton de Perle confié avec `deplacer` n'est jamais un tour
         ordinaire : relu, il reste « pas à lui », et c'est le sien. */
      if (apres === null || (apres === 'pas-a-lui' && !o.deplacer)) { await lecture.catch(() => null); return { pris: false }; }
    }
    agenda = await lecture;
  }

  /* ⑧ LE TOUR, puis la pose s'il y en a une. */
  const vue = agenda ? agendaDuTourWa(agenda, ms, reglage.horizonJours) : null;
  /* Le lien Google Maps de la branche du tour, sinon celui des Paramètres (13 octobre 2026). */
  const carte = lienMapsWa(agenda?.lignes.branche.data?.mapsUrl, maison.carte);
  /* LE RENDEZ-VOUS À DÉPLACER (2 novembre 2026), lu frais quand elle demande
     une autre heure : celui que le bouton ou la réception désigne, sinon le
     prochain de sa fiche. */
  const aDeplacer = agenda && (rdvDemande || motsReconnus(tourDuParcours.texte, ms).deplacer)
    ? await leRdvADeplacer(sb, { rdvId: rdvDemande, fiches, aujourdhui, agenda: agenda.agenda })
    : null;
  const ctx: ContexteDuTour = {
    ...ctxLeger, maison: { ...maison, carte }, ...(vue ? { agenda: vue.agenda } : {}),
    /* Les prix du catalogue du jour, pour les jetons du conseil. */
    ...(agenda ? { prix: prixDuCatalogue(agenda.lignes.services) } : {}),
    ...(aDeplacer ? { deplacement: aDeplacer } : {}),
    ...(rdvDemande ? { deplacerDemande: true } : {}),
  };
  let sortie = direct ? reponseDeLaReception(fil, tour, ctx, reception!) : etapeSuivante(fil, tourDuParcours, ctx);
  if (!sortie.pris) return { pris: false };
  /* Les juges de la Maison passent AVANT l'écriture pour la réception : un
     mot refusé ne laisse jamais la cliente sans réponse, le secours part. */
  const juge2 = (m: MessageSortant): string[] => [...respecteMeta(m), ...texteSain(toutLeTexteWa(m), m.prixDuCatalogue === true)];
  const hours = (docs.get('mnd_settings')?.hours ?? []) as HeureDeLaSemaine[];
  const fermetures = (docs.get('mnd_horaires_exceptions') ?? []) as ExceptionDHoraire[];
  if (direct && sortie.messages.some((m) => juge2(m).length > 0)) {
    dis('reponse de la reception retenue par les juges : le secours part');
    sortie = reponseDeLaReception(fil, tour, ctx, secoursDeLaReception(ms, Array.isArray(hours) ? hours : [], Array.isArray(fermetures) ? fermetures : []));
  }
  if (reception && !direct) {
    const preface = prefaceDeLaReception(reception.texte, sortie.messages[0]?.etape ?? 'besoin');
    if (juge2(preface).length === 0) {
      sortie = { ...sortie, messages: [preface, ...sortie.messages] };
      sortie.etat.envois.push(isoWa(ms));
    }
  }
  /* LA PLACE TOUCHÉE D'UN DÉPLACEMENT (2 novembre 2026) : le verrou, puis son verdict dit. */
  let deplace: DeplacementAPoser | null = null;
  if (sortie.deplacement) {
    const d = sortie.deplacement;
    const verdict: VerdictDuDeplacement = agenda && vue
      ? await deplaceSousVerrou(sb, agenda, d, vue.oublie, Date.now())
      : { ok: false, raison: 'agenda_illisible' };
    sortie = suiteDuDeplacement(sortie.etat, verdict, ctx);
    if (verdict.ok) deplace = d;
    dis('deplacement', { verdict: verdict.ok ? verdict.verdict : verdict.raison });
  }
  let posee: string | null = null;
  const pose = sortie.ecritures.find((e) => e.genre === 'pose');
  if (pose) {
    const verdict: VerdictDeLaPose = agenda && vue
      ? await poseSousVerrou(sb, agenda, pose, vue.oublie)
      : { ok: false, raison: 'agenda_illisible' };
    sortie = suiteDeLaPose(sortie.etat, verdict, ctx);
    if (verdict.ok) posee = verdict.id;
    dis('pose', { verdict: verdict.ok ? (verdict.verdict ?? 'pose') : verdict.raison, essai: reglage.mode === 'essai' });
  }

  /* ⑨ L'ÉTAT, À CONDITION. `null` : la main de l'équipe tient le fil
     (le tour se tait), ou un autre tour est passé (on rejoue, une fois ;
     une pose rejouée ne se refait pas, `pose_si_libre` la reconnaît). */
  const branchId = agenda?.agenda.branchId ?? (fiches.find((f) => f.parPhone) ?? fiches[0])?.branchId ?? null;
  const { data: version, error: errAvance } = await sb.rpc('avance_le_fil', {
    p_numero: o.numero, p_version: versionLue, p_data: sortie.etat, p_branch: branchId,
  });
  if (errAvance || typeof version !== 'number') {
    if (errAvance) dis('avance_le_fil refuse', { motif: errAvance.message.slice(0, 120) });
    const tient = errAvance ? true : await laMainTient(sb, o.numero);
    /* UN RENDEZ-VOUS POSÉ NE SE REJOUE JAMAIS (relecture du 9 octobre 2026) :
       le rejeu trouverait ses messages déjà traités par l'appel qui a avancé
       le fil (une question de prix juste après « Je confirme »), rendrait
       « traité », et la pose serait perdue : au carnet, mais ni confirmée à
       la cliente ni annoncée à l'équipe, et sa ligne « en cours » bloquerait
       le modèle de confirmation-rdv. */
    if (!tient && essai === 0 && !posee && !deplace) { dis('le fil a bouge pendant le tour : on rejoue'); return 'rejoue'; }
    dis('le tour se tait', { pourquoi: errAvance ? 'ecriture refusee' : tient ? 'main de l equipe' : 'fil en mouvement', pose: !!posee });
    /* UN RENDEZ-VOUS POSÉ N'ATTEND PAS : sans la confirmation dans la
       conversation, la ligne passe à « échec » et le modèle de
       confirmation-rdv prend le relais ; l'équipe est prévenue. */
    if (posee) {
      await ditLaConfirmation(sb, posee, { detail: 'la conversation a change de main pendant la pose : le modele de confirmation prend le relais' });
      if (!tient) await rattacheLaPose(sb, o.numero, posee, branchId);
      return { pris: true, ...(sortie.alerte ? { alerte: sortie.alerte } : {}) };
    }
    /* UN RENDEZ-VOUS DÉPLACÉ NE SE REJOUE PAS NON PLUS : il est à sa nouvelle
       place ; l'équipe est prévenue, et la ligne des envois dit l'échec. */
    if (deplace) {
      await ditLeDeplacementAuxEnvois(sb, deplace, { detail: 'la conversation a change de main pendant le deplacement' }, branchId);
      return { pris: true, ...(sortie.alerte ? { alerte: sortie.alerte } : {}) };
    }
    return { pris: false };
  }

  /* ⑩ LE MESSAGE, à Graph, puis sa trace. Les juges de la Maison passent
     d'abord : un message qu'elle n'écrirait pas ne part pas. */
  const clientIdDuFil = await ficheDeLaTrace(sb, o.numero, fiches, sortie.etat.panier.clientId, ms);
  let refus: MotifDeLaMain | null = null;
  let laConfirmation: Rendu | null = null;
  for (const m of sortie.messages) {
    const fautes = [...respecteMeta(m), ...texteSain(toutLeTexteWa(m), m.prixDuCatalogue === true)];
    if (fautes.length > 0) {
      dis('message retenu par les juges de la Maison', { etape: m.etape, fautes: fautes.length });
      if (m.etape === 'confirme') laConfirmation = { detail: 'message retenu par les juges de la Maison' };
      refus = 'erreur';
      break;
    }
    const rendu = await envoieAGraph(o.jeton, o.phoneId, chargeGraph(m, o.numero));
    await laisseLaTrace(sb, { numero: o.numero, m, rendu, ...(branchId ? { branchId } : {}), ...(clientIdDuFil ? { clientId: clientIdDuFil } : {}) });
    /* La confirmation, c'est la première bulle : le plan et le lien qui la
       suivent ne la remplacent pas (29 octobre 2026). */
    if (m.etape === 'confirme' && !laConfirmation) laConfirmation = rendu;
    if (!rendu.waId && m.accessoire) {
      dis('Meta refuse un message qui accompagne', { etape: m.etape, forme: m.forme, code: rendu.code ?? null });
      continue;
    }
    if (!rendu.waId) {
      dis('Meta refuse le message', { etape: m.etape, code: rendu.code ?? null });
      refus = 'envoi-refuse';
      break;
    }
  }
  if (posee) await ditLaConfirmation(sb, posee, laConfirmation ?? { detail: 'la confirmation n est pas partie dans la conversation' });
  if (deplace) await ditLeDeplacementAuxEnvois(sb, deplace, laConfirmation ?? { detail: 'le deplacement n est pas dit dans la conversation' }, branchId);

  /* UN MESSAGE QUI N'EST PAS PARTI : la main passe, sans un mot de plus.
     Sans cela le fil se dirait tenu, l'alarme se tairait, et elle
     attendrait une réponse qui n'est jamais partie. */
  let alerte = sortie.alerte;
  if (refus) {
    const apres = mainApresCoup({ ...sortie.etat, version }, refus, ctx);
    const { data: v2, error: e2 } = await sb.rpc('avance_le_fil', {
      p_numero: o.numero, p_version: version, p_data: apres.etat, p_branch: branchId,
    });
    if (e2 || typeof v2 !== 'number') {
      dis('la main n a pas pu passer apres le refus', { motif: String(e2?.message ?? 'fil en mouvement').slice(0, 120) });
      return { pris: false };
    }
    alerte = apres.alerte;
  }

  dis('tour', {
    etape: (refus ? 'main' : sortie.etat.etape), messages: sortie.messages.length, pose: !!posee,
    refus: refus ?? null, mode: reglage.mode, ms: Date.now() - debut,
  });
  return { pris: true, ...(alerte ? { alerte } : {}) };
}

/* ══ META A REFUSÉ APRÈS COUP · relecture du 9 octobre 2026 ═════════════
   Un message de l'automate accepté à l'envoi peut revenir « failed » par
   l'accusé (un téléphone qui ne lit pas les listes, un numéro devenu
   injoignable). Le webhook le confie ici (`apresCoup: 'envoi-refuse'`) :
   un parcours EN COURS passe la main, sans un mot de plus (un second
   message ne partirait pas mieux), et l'équipe est prévenue. Un fil qui
   n'est plus en parcours ne bouge pas, et rien ne sonne de plus : l'alarme
   du Trône sait déjà qu'une réponse non remise ne répond à rien. */
async function rattrapeLeRefus(sb: Sb, numero: string, tiroir: TiroirDuNumero): Promise<Reponse> {
  const docs = await litLesDocuments(sb);
  if (!docs) return { pris: false };
  const cfg = docs.get('mnd_auto_config') ?? {};
  const reglage = reglageDeLAutomate(cfg?.automateWa);
  const ms = Date.now();
  const { data: lignes, error } = await sb.from('fils_automate').select('id, data')
    .in('id', [`fil-${numero}`, `main-${numero}`]);
  if (error) { dis('fils_automate illisible', { motif: error.message.slice(0, 120) }); return { pris: false }; }
  const brut = ((lignes ?? []) as Ligne[]).find((l) => l.id === `fil-${numero}`)?.data;
  const main = (((lignes ?? []) as Ligne[]).find((l) => l.id === `main-${numero}`)?.data ?? null) as MainDuFil | null;
  const fil = etatLuWa(brut, numero, ms);
  if (!fil || !ETAPES_EN_COURS.includes(etapeCourante(fil, main, ms, reglage.pauseHeures))) {
    dis('refus apres coup : le fil n est pas en parcours');
    return { pris: false };
  }
  const fiches = (await lesFichesDuNumero(sb, numero)) ?? [];
  const ctx: ContexteDuTour = {
    maintenantMs: ms, numero, tiroir, reglage, fiches, premierMessage: false, main,
    maison: { nom: String(docs.get('mnd_house_identity')?.nom ?? '').trim() || 'Maison MND' },
    conseil: conseilDeLaMaison(docs.get('mnd_reponses_maison')),
  };
  const apres = mainApresCoup(fil, 'envoi-refuse', ctx);
  const branchId = (fiches.find((f) => f.parPhone) ?? fiches[0])?.branchId ?? null;
  const { data: v, error: e2 } = await sb.rpc('avance_le_fil', {
    p_numero: numero, p_version: Number(brut?.version ?? 0) || 0, p_data: apres.etat, p_branch: branchId,
  });
  if (e2 || typeof v !== 'number') {
    dis('refus apres coup : la main n a pas pu passer', { motif: String(e2?.message ?? 'fil en mouvement').slice(0, 120) });
    return { pris: false };
  }
  dis('refus apres coup : la main passe');
  return { pris: true, ...(apres.alerte ? { alerte: apres.alerte } : {}) };
}

/* ══ LA REPRISE DEMANDÉE PAR LE TRÔNE · 13 octobre 2026 ═════════════════
   « Rendre à l'automate » : le Trône écrit la main rendue, puis demande la
   reprise. La main rendue arrive à la base un instant après : on l'attend,
   huit secondes au plus. Puis la fenêtre de WhatsApp : sans message d'elle
   depuis 24 heures, un message libre ne part pas, il attendra le sien. */
async function reprendLeFil(
  sb: Sb, o: { numero: string; tiroir: TiroirDuNumero; rendueLe: string; jeton: string; phoneId: string },
): Promise<{ repris: boolean; raison?: string; etape?: string }> {
  const docs = await litLesDocuments(sb);
  if (!docs) return { repris: false, raison: 'base illisible' };
  const cfg = docs.get('mnd_auto_config') ?? {};
  const reglage = reglageDeLAutomate(cfg?.automateWa);
  const avecOpale = reglageDOpale(docs.get(CLE_D_OPALE)).qui === 'opale';
  if (avecOpale ? !opaleSert({ tiroir: o.tiroir, numero: o.numero, numerosEssai: reglage.numerosEssai, cle: cleWa }) : !numeroServi(reglage, o.numero, o.tiroir)) return { repris: false, raison: 'numero non servi' };
  if (!o.jeton || !o.phoneId) return { repris: false, raison: 'cles Meta absentes' };

  const voulue = msWa(o.rendueLe);
  let lignes: Ligne[] = [];
  for (let essai = 0; essai < 9; essai += 1) {
    const { data, error } = await sb.from('fils_automate').select('id, data').in('id', [`fil-${o.numero}`, `main-${o.numero}`]);
    if (error) return { repris: false, raison: 'fils illisibles' };
    lignes = (data ?? []) as Ligne[];
    const rendue = msWa(lignes.find((l) => l.id === `main-${o.numero}`)?.data?.rendueLe);
    if (Number.isFinite(voulue) && Number.isFinite(rendue) && rendue >= voulue) break;
    if (essai === 8) return { repris: false, raison: 'main pas encore rendue' };
    await attends(1000);
  }
  const ms = Date.now();
  const brutDuFil = lignes.find((l) => l.id === `fil-${o.numero}`)?.data;
  const fil = etatLuWa(brutDuFil, o.numero, ms);
  const versionLue = Number(brutDuFil?.version ?? 0) || 0;
  const main = (lignes.find((l) => l.id === `main-${o.numero}`)?.data ?? null) as MainDuFil | null;

  /* LA FENÊTRE DE 24 HEURES, depuis son dernier message. */
  const { data: derniers, error: errDernier } = await sb.from('messages_wa').select('data')
    .eq('data->>numero', o.numero).eq('data->>sens', 'entrant').order('data->>quand', { ascending: false }).limit(1);
  if (errDernier) return { repris: false, raison: 'messages illisibles' };
  const quand = msWa(((derniers ?? []) as Ligne[])[0]?.data?.quand);
  if (!Number.isFinite(quand) || ms - quand >= JOUR_WA) return { repris: false, raison: 'fenetre' };
  /* Rendue à Opale : ce qui attend fait son tour (4 novembre 2026). */
  if (avecOpale) return reprendAvecOpale(sb, o, docs, reglage);

  const fiches = (await lesFichesDuNumero(sb, o.numero)) ?? [];
  const titulaire = fiches.find((f) => f.parPhone) ?? fiches[0];
  const agenda = await litLAgenda(sb, docs, titulaire?.branchId, instantACotonou(ms).iso, reglage.horizonJours);
  const vue = agenda ? agendaDuTourWa(agenda, ms, reglage.horizonJours) : null;
  const maison = {
    nom: String(docs.get('mnd_house_identity')?.nom ?? '').trim() || 'Maison MND',
    itineraire: typeof cfg?.itineraire === 'string' ? cfg.itineraire : '',
    carte: lienMapsWa(agenda?.lignes.branche.data?.mapsUrl, typeof cfg?.mapsLink === 'string' ? cfg.mapsLink : ''),
  };
  const ctx: ContexteDuTour = {
    maintenantMs: ms, numero: o.numero, tiroir: o.tiroir, reglage, fiches, premierMessage: false, main, maison,
    ...(vue ? { agenda: vue.agenda } : {}),
    conseil: conseilDeLaMaison(docs.get('mnd_reponses_maison')),
    ...(agenda ? { prix: prixDuCatalogue(agenda.lignes.services) } : {}),
  };
  const sortie = repriseDuFil(fil, ctx);
  if (!sortie.pris || sortie.messages.length === 0) return { repris: false, raison: 'rien a reprendre' };

  const branchId = agenda?.agenda.branchId ?? titulaire?.branchId ?? null;
  const { data: version, error: errAvance } = await sb.rpc('avance_le_fil', {
    p_numero: o.numero, p_version: versionLue, p_data: sortie.etat, p_branch: branchId,
  });
  if (errAvance || typeof version !== 'number') return { repris: false, raison: 'fil en mouvement' };

  const clientId = await ficheDeLaTrace(sb, o.numero, fiches, sortie.etat.panier.clientId, ms);
  for (const m of sortie.messages) {
    if ([...respecteMeta(m), ...texteSain(toutLeTexteWa(m), m.prixDuCatalogue === true)].length > 0) return { repris: false, raison: 'message retenu par les juges' };
    const rendu = await envoieAGraph(o.jeton, o.phoneId, chargeGraph(m, o.numero));
    await laisseLaTrace(sb, { numero: o.numero, m, rendu, ...(branchId ? { branchId } : {}), ...(clientId ? { clientId } : {}) });
    if (!rendu.waId && m.accessoire) continue;
    if (!rendu.waId) {
      const apres = mainApresCoup({ ...sortie.etat, version }, 'envoi-refuse', ctx);
      await sb.rpc('avance_le_fil', { p_numero: o.numero, p_version: version, p_data: apres.etat, p_branch: branchId });
      return { repris: false, raison: 'Meta refuse' };
    }
  }
  return { repris: true, etape: sortie.etat.etape };
}

/* Le Trône appelle depuis le navigateur : chaque réponse porte de quoi
   être lue (voir whatsapp-envoi, 14 septembre 2026). */
const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const jsonCors = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });

/* ══ LA PORTE ══════════════════════════════════════════════════════════
   Comparaison à temps constant : comparer deux secrets avec `===` laisse
   fuir, caractère par caractère, où l'on s'est arrêté. */
/* ⟨cle-du-cron⟩ */
/** Deux clés sont-elles la même ? À TEMPS CONSTANT : `===` s'arrête au
    premier caractère qui diffère, et ce temps-là se mesure de l'extérieur,
    caractère après caractère. Une clé vide ne vaut jamais : un secret qui
    n'est pas posé n'ouvre rien. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/** Une clé refusée se dit AU JOURNAL de la fonction, en longueurs seules
    (sb_secret ≈ 40 à 50 signes · legacy eyJ… ≈ 200 et plus · 0 = rien de
    posé de ce côté-là) : elles suffisent à situer la panne. Jamais dans la
    réponse : celui qui frappe sans la clé n'a pas à les lire. */
const noteLeRefus = (porte: string, attendue: string, recue: string): void => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};
/* ⟨/cle-du-cron⟩ */

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

/* ══ LE « OUI » DE PERLE QUI RÉSERVE — 18 novembre 2026 ═══════════════════
   L'agent des rendez-vous, lot 3, choix de Yéman : « un toucher, rien à
   choisir ». Le « Oui » d'un message de Perle (« Je vous réserve votre
   place ? », « nous avons de la place … Je vous en garde une ? ») POSE sa
   place, au lieu de renvoyer vers Ma Couronne. Le webhook confie le bouton
   (`perle: { ligneId }`) après avoir vérifié que le numéro est celui de la
   fiche de la ligne, et y avoir écrit « oui ».

   CE QUI SE POSE : la proposition que Perle a écrite sur sa ligne
   (`proposition`, gerard-pur) : ses gestes habituels, et les places dites
   dans le message (la première qui tient), ou le jour dit (la place libre la
   plus proche de son heure habituelle, ce jour-là puis les six suivants).
   Sur Team, confirmé (son « Oui » est son oui), JAMAIS LE JOUR MÊME (le
   verrou 0213 le refuse à tout autre qu'Opale), jamais avant 08:30 (le
   juge). La clé du numéro porte le plafond des poses (0222).
   L'identifiant vient de la ligne : un second « Oui » retrouve le même
   rendez-vous, il n'en pose pas deux.

   Rien ne tient : `pris: false`, et le webhook dit la phrase d'avant
   (Ma Couronne) en secours. */
type PropositionDePerle = { serviceIds: string[]; dureeMin: number; places: PlaceDuServeur[]; jour?: string; heure?: string };
const ISO_DE_PERLE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_DE_PERLE = /^([01]\d|2[0-3]):[0-5]\d$/;
/** La proposition de la ligne, relue sans confiance : ce que Perle a écrit, rien d'autre. */
export function propositionDePerleLue(x: unknown): PropositionDePerle | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const p = x as Record<string, unknown>;
  const serviceIds = Array.isArray(p.serviceIds)
    ? [...new Set(p.serviceIds.map((s) => String(s ?? '')).filter((s) => /^[A-Za-z0-9_.:-]{1,80}$/.test(s)))].slice(0, 6) : [];
  if (serviceIds.length === 0) return null;
  const places: PlaceDuServeur[] = Array.isArray(p.places)
    ? p.places.map((q) => (q && typeof q === 'object' ? q as Record<string, unknown> : {}))
      .map((q) => ({ iso: String(q.iso ?? ''), heure: String(q.heure ?? '') }))
      .filter((q) => ISO_DE_PERLE.test(q.iso) && HHMM_DE_PERLE.test(q.heure)).slice(0, 4)
    : [];
  const jour = typeof p.jour === 'string' && ISO_DE_PERLE.test(p.jour) ? p.jour : undefined;
  const heure = typeof p.heure === 'string' && HHMM_DE_PERLE.test(p.heure) ? p.heure : undefined;
  if (places.length === 0 && !jour) return null;
  const d = Math.round(Number(p.dureeMin));
  return { serviceIds, dureeMin: Number.isFinite(d) && d >= 15 && d <= 600 ? d : 0, places, ...(jour ? { jour } : {}), ...(heure ? { heure } : {}) };
}
/** Les places à essayer, dans l'ordre : celles dites dans le message, sinon
    le jour dit et les six suivants, l'heure la plus proche de la sienne
    d'abord. Jamais aujourd'hui. */
export function placesDuOuiDePerle(p: PropositionDePerle, libres: readonly PlaceDuServeur[], aujourdhui: string): PlaceDuServeur[] {
  if (p.places.length > 0) return p.places.filter((x) => x.iso > aujourdhui);
  if (!p.jour) return [];
  const debut = p.jour > aujourdhui ? p.jour : isoPlusJoursWa(aujourdhui, 1);
  const fin = isoPlusJoursWa(debut, 6);
  const cible = p.heure ? minutesDeHhmm(p.heure) : null;
  return libres.filter((x) => x.iso >= debut && x.iso <= fin && x.iso > aujourdhui).sort((a, b) => a.iso.localeCompare(b.iso)
    || (cible === null ? 0 : Math.abs(minutesDeHhmm(a.heure) - cible) - Math.abs(minutesDeHhmm(b.heure) - cible))
    || a.heure.localeCompare(b.heure));
}
export const PERLE = 'Perle';
async function reserveLeOuiDePerle(sb: Sb, o: { numero: string; ligneId: string; jeton: string; phoneId: string }): Promise<Reponse> {
  if (!o.jeton || !o.phoneId) { dis('perle · cles Meta absentes'); return { pris: false }; }
  const { data: l, error } = await sb.from('envois').select('id, branch_id, data').eq('id', o.ligneId).limit(1);
  if (error) { dis('perle · ligne illisible', { motif: error.message.slice(0, 120) }); return { pris: false }; }
  const ligne = ((l ?? []) as (Ligne & { branch_id?: string | null })[])[0];
  const d = (ligne?.data ?? {}) as Record<string, unknown>;
  if (!ligne || d.type !== 'gerard' || d.reponse !== 'oui') { dis('perle · ligne sans oui'); return { pris: false }; }
  const p = propositionDePerleLue(d.proposition);
  if (!p) { dis('perle · ligne sans proposition'); return { pris: false }; }
  /* SON NUMÉRO, ENCORE : le webhook l'a vérifié, l'automate le revérifie. */
  const fiches = await lesFichesDuNumero(sb, o.numero);
  const f = fiches?.find((x) => x.id === String(d.clientId ?? ''));
  if (!f) { dis('perle · fiche etrangere au numero'); return { pris: false }; }
  const rdvId = `rdv-wa-perle-${cleCourte(o.ligneId)}`;
  const appel = appelDe({ name: f.nom, prenomUsage: f.prenomUsage, civilite: f.civilite, auMasculin: f.auMasculin }, prenomDeLaFicheWa(f));
  const dire = async (corps: string, branchId: string | undefined): Promise<Rendu> => {
    const m = { forme: 'texte', etape: 'confirme', corps } as MessageSortant;
    const rendu = await envoieAGraph(o.jeton, o.phoneId, chargeGraph(m, o.numero));
    await laisseLaTrace(sb, { numero: o.numero, m, rendu, branchId, clientId: f.id, parQui: PERLE });
    return rendu;
  };

  /* UN SECOND « OUI » : le rendez-vous de cette ligne existe déjà, on le redit. */
  const { data: deja } = await sb.from('appointments').select('id, data').eq('id', rdvId).limit(1);
  const dejaLu = ((deja ?? []) as Ligne[])[0]?.data;
  if (dejaLu && ['confirmé', 'en attente'].includes(String(dejaLu.status ?? '')) && ISO_DE_PERLE.test(String(dejaLu.date ?? '')) && HHMM_DE_PERLE.test(String(dejaLu.time ?? ''))) {
    await dire(`C’est déjà réservé, ${appel} : ${placeDite({ iso: String(dejaLu.date), heure: String(dejaLu.time) })}. La Maison vous attend.`, String(dejaLu.branchId ?? '') || undefined);
    return { pris: true };
  }

  const docs = await litLesDocuments(sb);
  if (!docs) return { pris: false };
  const ms = Date.now();
  const aujourdhui = jourDeCotonou(ms);
  const horizon = 30;
  const lu = await litLAgenda(sb, docs, f.branchId ?? (ligne.branch_id || undefined), aujourdhui, horizon);
  if (!lu) return { pris: false };
  const vue = agendaDuTourWa(lu, ms, horizon);
  const lourde = teteLourde(f.tete?.locks);
  const essais = placesDuOuiDePerle(p, p.places.length ? [] : placesLibres(lu.agenda, p.serviceIds, ms, horizon, undefined, lourde), aujourdhui).slice(0, 6);
  if (essais.length === 0) { dis('perle · aucune place a essayer'); return { pris: false }; }
  const branchId = lu.agenda.branchId;
  const dureeMin = dureeDesPrestations(p.serviceIds, lu.agenda.services) || p.dureeMin || 60;
  let posee: PlaceDuServeur | null = null;
  for (const x of essais) {
    const maintenant = new Date().toISOString();
    const ecriture: EcritureDuTour = {
      genre: 'pose',
      rdv: {
        id: rdvId, branchId, clientId: f.id, clientName: f.nom, serviceIds: [...p.serviceIds], date: x.iso, time: x.heure, dureeMin,
        status: 'confirmé', source: 'whatsapp', creeLe: maintenant, note: 'Réservé d’un toucher sur WhatsApp · Perle',
        poseePar: PERLE, cleDuNumero: cleWa(o.numero), confirmeeParLaClienteLe: maintenant,
      } as RdvAPoser,
      envoi: {
        id: `conf-${rdvId}-whatsapp`, branchId, type: 'confirmation', canal: 'whatsapp', apptId: rdvId, clientId: f.id, prenom: appel,
        numero: `+${o.numero}`, dateRdv: x.iso, heure: x.heure, moment: placeDite(x), statut: 'en cours', detail: 'dit dans la conversation, par Perle', quand: maintenant,
      },
    };
    const v = await poseSousVerrou(sb, lu, ecriture, vue.oublie, false, lourde);
    dis('perle · pose', { verdict: v.ok ? (v.verdict ?? 'pose') : v.raison });
    if (v.ok) { posee = x; break; }
    if (!String(v.raison).startsWith('creneau_')) break;
  }
  if (!posee) return { pris: false };

  /* LA PRESTATION EN CLAIR (25 novembre 2026) : « KLƆKLƆ™ Essentiel (lavage
     doux) ». La lecture de l'agenda ne garde pas ce champ ; on le relit pour
     ces seules prestations, et sans lui le nom court part comme avant. */
  const { data: enClairLus } = await sb.from('catalog_services').select('id, data').in('id', p.serviceIds);
  const enClairDuGeste = new Map(((enClairLus ?? []) as { id: string; data?: { enClair?: unknown } }[]).map((r) => [r.id, enClairDe(r.data)]));
  const noms = p.serviceIds.map((id) => {
    const nom = lu.agenda.services.find((s) => s.id === id)?.name?.split(' · ')[0];
    return nom ? nomEtEnClair(nom, enClairDuGeste.get(id)) : '';
  }).filter(Boolean);
  const gestes = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms[0] ?? 'votre rituel';
  const rendu = await dire(`C’est réservé, ${appel} : ${gestes}, ${placeDite(posee)}. La Maison vous attend.\nPour changer ou annuler, répondez simplement ici.`, branchId);
  await ditLaConfirmation(sb, rdvId, rendu);
  const { error: errLigne } = await sb.from('envois').update({ data: { ...d, rdvPose: rdvId } }).eq('id', o.ligneId);
  if (errLigne) dis('perle · ligne non marquee', { motif: errLigne.message.slice(0, 120) });
  return { pris: true, alerte: alerteDeLAutomate({ genre: 'pose', prenom: prenomDeLaFicheWa(f), numero: o.numero, date: posee.iso, time: posee.heure }) };
}

Deno.serve(async (req) => {
  /* ── LE CONTRÔLE DE SANTÉ : la version et les secrets, EN LONGUEURS
     SEULES (0 = absent). Il n'envoie rien et ne lit rien. */
  if (req.method === 'GET') {
    const lg = (n: string) => (Deno.env.get(n) ?? '').trim().length;
    return json({
      fonction: 'whatsapp-automate',
      version: VERSION,
      secrets: {
        CLE_SERVICE: lg('CLE_SERVICE') || 'ABSENT',
        SUPABASE_URL: lg('SUPABASE_URL') || 'ABSENT',
        WA_TOKEN: lg('WA_TOKEN') || 'ABSENT : la Maison répond elle-même',
        WA_PHONE_ID: lg('WA_PHONE_ID') || 'ABSENT : la Maison répond elle-même',
      },
      porte: 'POST : Bearer <CLE_SERVICE> (le webhook), ou une session du personnel pour la reprise (le Trône)',
      reglageLivre: 'essai, aucun numéro : personne n est servi tant que la direction n a pas saisi ses numéros',
      jwt: 'décoché, sinon vous ne liriez pas ceci',
    });
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erreur: 'POST seulement' }, 405);

  const service = (Deno.env.get('CLE_SERVICE') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const urlBase = Deno.env.get('SUPABASE_URL') ?? '';
  const recue = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!service || !memeCle(recue, service)) {
    /* LA REPRISE DEMANDÉE PAR LE TRÔNE (13 octobre 2026) : une session du
       personnel, et rien d'autre. On ne se fie pas au jeton présenté : on
       demande à la base ce qu'elle en pense (`is_staff`). */
    // deno-lint-ignore no-explicit-any
    let demande: Record<string, any> = {};
    try { demande = await req.json(); } catch { /* pas une reprise */ }
    const anon = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
    /* LOT 3d : LA DIRECTION ACCORDE OU REFUSE UNE REMISE DEPUIS LE TRÔNE (la
       carte « Remises à accorder »). La base juge : `est_direction`. */
    if (demande?.remiseAccord && service && urlBase && anon && recue) {
      const commeAppelant = createClient(urlBase, anon, { global: { headers: { authorization: `Bearer ${recue}` } } });
      const { data: estDir, error: errDir } = await commeAppelant.rpc('est_direction');
      if (errDir || estDir !== true) return jsonCors({ ok: false, erreur: 'réservé à la direction' }, 403);
      const id = String(demande.remiseAccord.id ?? '');
      if (!estUnIdDEncaissement(id)) return jsonCors({ ok: false, erreur: 'déclaration' }, 400);
      try {
        const sbService = createClient(urlBase, service);
        const { data: qui } = await commeAppelant.auth.getUser(recue);
        const { data: fiche } = qui?.user?.id ? await sbService.from('staff').select('name').eq('user_id', qui.user.id).limit(1) : { data: [] };
        const nom = String(((fiche ?? []) as { name?: string | null }[])[0]?.name ?? 'la direction').trim().split(/\s+/)[0];
        const r = await accordeLaRemiseWa(sbService, id, demande.remiseAccord.oui === true,
          `${nom} (Trône)`, 'trone', (Deno.env.get('WA_TOKEN') ?? '').trim(), (Deno.env.get('WA_PHONE_ID') ?? '').trim());
        return jsonCors({ ...r, version: VERSION });
      } catch (e) {
        dis('remise · echec de l accord', { motif: String(e).slice(0, 160) });
        return jsonCors({ ok: false, erreur: 'erreur', version: VERSION });
      }
    }
    if (demande?.reprise && service && urlBase && anon && recue) {
      const commeAppelant = createClient(urlBase, anon, { global: { headers: { authorization: `Bearer ${recue}` } } });
      const { data: estPersonnel, error: errStaff } = await commeAppelant.rpc('is_staff');
      if (errStaff || estPersonnel !== true) return jsonCors({ repris: false, erreur: 'réservé au personnel' }, 403);
      const numero = numeroWa(String(demande.reprise.numero ?? ''));
      if (numero.length < 8) return jsonCors({ repris: false, erreur: 'numéro' }, 400);
      const t = demande.reprise.tiroir;
      const tiroir: TiroirDuNumero = t === 'equipe' ? 'equipe' : t === 'prestataires' ? 'prestataires' : 'clientes';
      try {
        const r = await reprendLeFil(createClient(urlBase, service), {
          numero, tiroir, rendueLe: String(demande.reprise.rendueLe ?? ''),
          jeton: (Deno.env.get('WA_TOKEN') ?? '').trim(), phoneId: (Deno.env.get('WA_PHONE_ID') ?? '').trim(),
        });
        dis('reprise', r);
        return jsonCors({ ...r, version: VERSION });
      } catch (e) {
        dis('echec de la reprise', { motif: String(e).slice(0, 160) });
        return jsonCors({ repris: false, raison: 'erreur', version: VERSION });
      }
    }
    /* Les longueurs vont AU JOURNAL, plus dans la réponse (17 novembre 2026). */
    noteLeRefus('whatsapp-automate', service, recue);
    return jsonCors({ erreur: 'réservé au webhook' }, 401);
  }
  if (!urlBase) return json({ pris: false, erreur: 'SUPABASE_URL manque' }, 500);

  // deno-lint-ignore no-explicit-any
  let corps: Record<string, any> = {};
  try { corps = await req.json(); } catch { return json({ pris: false, erreur: 'corps illisible' }, 400); }
  const numero = numeroWa(String(corps.numero ?? ''));
  const tiroir: TiroirDuNumero = corps.tiroir === 'equipe' ? 'equipe' : corps.tiroir === 'prestataires' ? 'prestataires' : 'clientes';
  const waIds: string[] = Array.isArray(corps.waIds)
    ? [...new Set((corps.waIds as unknown[]).map((w) => String(w ?? '')).filter(Boolean))].slice(0, 20)
    : [];
  /* UN MESSAGE DE L'AUTOMATE REVENU « FAILED » (le webhook, après coup). */
  if (corps.apresCoup === 'envoi-refuse') {
    if (numero.length < 8) return json({ pris: false });
    try {
      const r = await rattrapeLeRefus(createClient(urlBase, service), numero, tiroir);
      return json({ pris: r.pris, ...(r.alerte ? { alerte: r.alerte } : {}), version: VERSION });
    } catch (e) {
      dis('echec du rattrapage', { motif: String(e).slice(0, 160) });
      return json({ pris: false, version: VERSION });
    }
  }
  /* LES RELANCES D'OPALE (18 novembre 2026) : le cron, par la clé de service. */
  if (corps.relances === true) {
    try {
      const r = await lesRelancesDOpale(createClient(urlBase, service), {
        jeton: (Deno.env.get('WA_TOKEN') ?? '').trim(), phoneId: (Deno.env.get('WA_PHONE_ID') ?? '').trim(),
      });
      dis('relances', r);
      return json({ ...r, version: VERSION });
    } catch (e) {
      dis('echec des relances', { motif: String(e).slice(0, 160) });
      return json({ relancees: 0, raison: 'erreur', version: VERSION });
    }
  }
  /* LE « OUI » DE PERLE QUI RÉSERVE (18 novembre 2026, l'agent des rendez-vous,
     lot 3) : sa ligne, son numéro, et rien d'autre. Ni l'interrupteur ni la
     voix (Opale ou l'automate) n'entrent en jeu : c'est la réponse à un
     message de Perle. */
  const brutPerle = corps.perle && typeof corps.perle === 'object' ? String(corps.perle.ligneId ?? '') : '';
  if (brutPerle) {
    if (numero.length < 8 || brutPerle.length > 160 || !/^gerard-\d{4}-\d{2}-\d{2}-[A-Za-z0-9_.:-]+-whatsapp$/.test(brutPerle)) return json({ pris: false, version: VERSION });
    try {
      const r = await reserveLeOuiDePerle(createClient(urlBase, service), {
        numero, ligneId: brutPerle, jeton: (Deno.env.get('WA_TOKEN') ?? '').trim(), phoneId: (Deno.env.get('WA_PHONE_ID') ?? '').trim(),
      });
      return json({ pris: r.pris, ...(r.alerte ? { alerte: r.alerte } : {}), version: VERSION });
    } catch (e) {
      dis('perle · echec', { motif: String(e).slice(0, 160) });
      return json({ pris: false, version: VERSION });
    }
  }
  /* LOT 3 DES DEMANDES DE L'ÉQUIPE (3 décembre 2026) : la base rappelle quand
     un poste a écrit la pièce d'une déclaration (0271) ; le récapitulatif part
     au numéro de qui l'a déclarée. La clé de service seulement (ci-dessus). */
  if (corps.geste === 'encaissement-equipe') {
    const id = String(corps.id ?? '');
    if (!estUnIdDEncaissement(id)) return json({ pris: false, version: VERSION });
    try {
      const r = await recapituleLEncaissementWa(createClient(urlBase, service), id, (Deno.env.get('WA_TOKEN') ?? '').trim(), (Deno.env.get('WA_PHONE_ID') ?? '').trim());
      return json({ pris: r.pris, version: VERSION });
    } catch (e) {
      dis('encaissement · echec du rappel', { motif: String(e).slice(0, 160) });
      return json({ pris: false, version: VERSION });
    }
  }
  if (numero.length < 8 || waIds.length === 0) return json({ pris: false });

  const sb = createClient(urlBase, service);
  try {
    /* LE BOUTON « CHANGER L'HEURE » DE PERLE (2 novembre 2026) : le webhook
       confie le rendez-vous qu'il désigne. */
    const brutDeplacer = corps.deplacer && typeof corps.deplacer === 'object' ? String(corps.deplacer.rdvId ?? '') : '';
    const deplacer = /^[A-Za-z0-9_.:-]{1,120}$/.test(brutDeplacer) ? brutDeplacer : '';
    const r = await servirLeNumero(sb, {
      numero, tiroir, waIds,
      jeton: (Deno.env.get('WA_TOKEN') ?? '').trim(),
      phoneId: (Deno.env.get('WA_PHONE_ID') ?? '').trim(),
      ...(deplacer ? { deplacer } : {}),
    });
    return json({ pris: r.pris, ...(r.alerte ? { alerte: r.alerte } : {}), version: VERSION });
  } catch (e) {
    /* AU MOINDRE DOUTE, LA MAISON RÉPOND ELLE-MÊME : `pris: false`, le
       webhook prévient l'équipe comme d'habitude. */
    dis('echec du tour', { motif: String(e).slice(0, 160) });
    return json({ pris: false, version: VERSION });
  }
});
