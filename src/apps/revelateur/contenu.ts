/* LE SITE RÉVÉLATEUR : SON CONTENU, EN DONNÉES. 17 septembre 2026.

   La voix vient de `docs/site-revelateur/voix-du-site.md`, raccourcie de moitié
   au moins (« trop de lecture, synthétise ») ; les balises titre, descriptions,
   H1 et appels à l'action viennent de `docs/site-revelateur/plan-seo.md` ; la
   concision est celle de `public/maquette-le-site-revelateur.html`.
   Un lien WhatsApp s'écrit `whatsapp:<besoin>` ; un chemin du site porte sa
   barre finale ; aucune adresse absolue, aucun prix, aucun témoignage. */

import type { Accueil, Commun, Galerie, Page } from './contenu-types';
import { PARRAINAGE } from './communaute';
import { situationDe } from './offres-de-la-maison';
import { REGISTRE_MAISON_MND } from '../../shared/registre';

/* La communauté, le parrainage, les ingrédients, l'avant / après : 28 septembre 2026. */
export * from './communaute';

export const COMMUN: Commun = {
  nom: 'Maison MND',
  ville: 'Cotonou',
  /* Recopié de l'extrait du RCCM du 9 octobre 2026, sans rien de ce qui est
     personnel : ni nom de personne (décision du 10 octobre, « juste Maison
     MND »), ni naissance, ni domicile, ni téléphone privé. L'adresse reste
     celle que le site emploie depuis septembre : celle du registre nomme le
     propriétaire des murs, elle ne sort jamais d'ici. Le nom, la forme, le
     RCCM, l'IFU et le greffe viennent du module du registre, la seule
     source. */
  editeur: {
    nomCommercial: REGISTRE_MAISON_MND.nom,
    forme: REGISTRE_MAISON_MND.forme,
    rccm: REGISTRE_MAISON_MND.rccm,
    ifu: REGISTRE_MAISON_MND.ifu,
    greffe: REGISTRE_MAISON_MND.greffe,
    adresse: 'Ilot 130-F, quartier Suru-Léré, 06 BP 2076, Cotonou, Bénin',
    /* DEUX ADRESSES POUR UN SEUL LIEU — 22 septembre 2026, demandé par Yéman.
       `adresse` est celle du registre : elle signe les mentions légales et le
       paragraphe qui prouve la Maison à Meta, et elle ne prend pas de repère.
       `adresseComplete` est celle qu'on donne à une cliente qui cherche la
       porte, numéro de maison et couleur du portail compris. Une couleur de
       portail dans un texte légal détonnerait ; une adresse sans repère fait
       tourner une cliente dans Suru-Léré. */
    adresseComplete: 'Ilot 130-F, Maison 88, Portail Marron, quartier Suru-Léré, 06 BP 2076, Cotonou, Bénin',
    /* Les mêmes parts, pour la fiche que lit Google : elles étaient recopiées
       à la main dans le générateur, à côté d'un commentaire qui jurait le
       contraire. Elles vivent ici désormais. */
    rue: 'Ilot 130-F, quartier Suru-Léré',
    boitePostale: '06 BP 2076',
    telephone: '+229 01 51 99 77 99',
    email: 'contact@maisonmnd.com',
  },
  /* La fiche Google est celle de la Maison (inscrite sous son ancien nom,
     « M Natural Dreadlocks », jusqu'au renommage) ; l'identifiant de lieu
     est public, il vit dans l'adresse. Instagram et Facebook s'écriront ici
     le jour où Yéman donnera l'adresse de la Page sous le nom Maison MND.

     L'ADRESSE A CHANGÉ DE FORME LE 26 SEPTEMBRE 2026, ET CE N'EST PAS UN
     DÉTAIL. Elle s'écrivait `maps/place/?q=place_id:…`. Sur un téléphone,
     l'application Maps l'attrape avant le navigateur, prend l'identifiant
     pour du TEXTE À CHERCHER, et affiche « No results found » : Yéman est
     tombé dessus. Le format ci-dessous est celui que Google documente pour
     ouvrir une fiche (« Search for a place using a place ID ») ; `api=1` et
     `query` y sont l'un et l'autre obligatoires.

     `query` PORTE LES COORDONNÉES, PAS LE NOM, et c'est délibéré. Ce champ
     est le repli : si l'identifiant n'est pas honoré, il décide seul de ce
     qu'on trouve. Un nom y mettrait « M Natural Dreadlocks », celui que la
     Maison quitte, et l'écrirait dans une adresse publique. Les coordonnées
     ne portent aucun nom et tombent sur la porte. Elles sont celles de
     `position`, ci-dessous, à six décimales, et `verifie-la-vitrine` refuse
     qu'elles s'en écartent. */
  comptes: {
    google: 'https://www.google.com/maps/search/?api=1&query=6.376295,2.463199'
      + '&query_place_id=ChIJbwIfV9hVIxARgS3WzgGq9kM',
  },
  /* La position de la porte, lue par Yéman sur Google Maps le 24 septembre
     2026 (clic droit sur l'épingle de la Maison) : la fiche structurée la
     porte en `geo`, ce que Google lit pour « salon de locks Cotonou ». */
  position: { latitude: 6.376295137272732, longitude: 2.463199119044698 },
  /* LES MARQUES QUE LA MAISON UTILISE ET VEND — 27 septembre 2026 : « Aroma-
     Zone, Arganicare, Dr. Bronner's, L'Oréal, T444Z, Shea Moisture » (Yéman).
     Quatre logos officiels pris sur les sites des marques ; T444Z et
     SheaMoisture ne se laissent pas atteindre depuis ici, leur nom tient la
     place en lettres jusqu'au fichier. Le défilé les porte dans cet ordre. */
  marques: [
    { cle: 'aroma-zone', nom: 'Aroma-Zone', logo: 'aroma-zone.png' },
    { cle: 'arganicare', nom: 'Arganicare', logo: 'arganicare.png' },
    { cle: 'dr-bronners', nom: 'Dr. Bronner’s', logo: 'dr-bronners.svg' },
    { cle: 'loreal', nom: 'L’Oréal', logo: 'loreal.svg' },
    { cle: 't444z', nom: 'T444Z' },
    { cle: 'shea-moisture', nom: 'SheaMoisture' },
  ],
  nav: [
    /* LA MAISON REVISITÉE — 27 septembre 2026, maquette validée. « Mon
       parcours » devient le diagnostic, la carte cadeau entre au menu
       (« Offrir »), les offres descendent au pied de page : l'accueil les
       montre déjà. */
    /* LE DIAGNOSTIC DU MENU EST FERMÉ — 17 novembre 2026. « Il ne faut pas
       permettre d'avoir des bilans sans prendre de RDV sinon tout le monde
       nous trichera » (Yéman). L'entrée mène à la consultation ; la routine
       en trois temps se remet avec le rendez-vous, par la Maison. */
    { texte: 'Consultation', vers: '/consultation/' },
    /* « NOS OFFRES » AU MENU — 1er décembre 2026 (« Quel rendez-vous pour vos
       locks ? »). L'entrée s'appelait « Services » ; elle mène à la même
       section de l'accueil, qui part désormais de la situation de la cliente. */
    { texte: 'Nos offres', vers: '/#portes' },
    { texte: 'Offrir', vers: '/offrir/' },
    /* LA BOUTIQUE — 22 octobre 2026. Écrite dans le menu de chaque page mais
       cachée : main.ts la révèle le jour où la Boutique ouvre, à la date
       posée au Trône (Les vitrines). Avant, personne ne la voit. */
    { texte: 'La Boutique', vers: '/boutique/', revele: 'boutique' },
    /* LA CINQUIEME ENTREE — 18 septembre 2026, demandée par Yéman. Placée
       après Services, là où l'œil se pose, sans déplacer « Mon parcours »
       qui reste la porte d'entrée du site. Sous 860 pixels la barre cache
       tout le menu et ne garde que le bouton de rendez-vous : cette entrée
       ne change donc rien sur téléphone. */
    { texte: 'La Maison', vers: '/maison-mnd/' },
    /* « RAJOUTER NOTRE HISTOIRE » AU MENU (Yéman, 30 septembre 2026). */
    { texte: 'Notre histoire', vers: '/notre-histoire/' },
    /* La galerie s'intercale entre la Maison et le Journal : on regarde
       avant de lire. Sous 860 pixels la barre cache tout le menu, cette
       entrée ne change donc rien sur téléphone ; le pied de page la porte
       aussi, et c'est par là qu'on l'atteint depuis un téléphone. */
    { texte: 'Galerie', vers: '/galerie/' },
    { texte: 'Journal', vers: '/journal/' },
    /* « METTRE ÇA DANS LA BARRE DE NAVIGATION : MES RDV » (Yéman, 7 novembre
       2026). La porte du code de confirmation (Terminer et régler, lot 1) :
       retrouver son rendez-vous, le terminer et le régler. En dernier, juste
       avant « Réserver » ; au téléphone, dans le menu à trois traits. */
    { texte: 'Mes RDV', vers: '/mon-rendez-vous/' },
  ],
  pied: {
    phrase: 'La Maison MND, Cotonou. Locks créées, réparées, entretenues, depuis 2010.',
    colonnes: [
      {
        titre: 'Nos offres',
        liens: [
          { texte: 'Première Couronne', vers: '/premiere-couronne/' },
          { texte: 'Réparation', vers: '/reparation-locks/' },
          { texte: 'Entretien', vers: '/entretien-locks/' },
          { texte: 'Soins', vers: '/soins-locks/' },
          { texte: 'Couleur végétale', vers: '/couleur-locks/' },
          { texte: 'MND Kids', vers: '/mnd-kids/' },
          { texte: 'Abonnements', vers: '/abonnements/' },
          { texte: 'Formations', vers: '/formations/' },
          /* « Nos offres » nomme désormais les six rendez-vous de la Maison
             (1er décembre 2026) : les remises de saison se disent « du moment »,
             comme le titre de leur page, pour que les deux ne se confondent pas. */
          { texte: 'Les offres du moment', vers: '/les-offres/' },
          { texte: 'La Couronne à domicile', vers: '/couronne-a-domicile/' },
        ],
      },
      {
        titre: 'La Maison',
        liens: [
          { texte: 'La Maison MND', vers: '/maison-mnd/' },
          { texte: 'Brice et Yéman', vers: '/brice-et-yeman/' },
          { texte: 'Notre histoire', vers: '/notre-histoire/' },
          { texte: 'Le Journal', vers: '/journal/' },
          { texte: 'Vos questions', vers: '/faq/' },
          { texte: 'La consultation', vers: '/consultation/' },
          { texte: 'Offrir la Maison', vers: '/offrir/' },
          { texte: 'Parrainer une amie', vers: '/parrainage/' },
          { texte: 'Nos ingrédients', vers: '/ingredients/' },
          { texte: 'Nos engagements', vers: '/engagements/' },
        ],
      },
      {
        titre: 'Contact',
        liens: [
          { texte: 'WhatsApp', vers: 'whatsapp:inconnu' },
          { texte: 'Nous écrire', vers: '/contact/' },
          { texte: 'Me faire rappeler', vers: '/rappel/' },
          /* Le code de confirmation et les 4 derniers chiffres (6 novembre 2026). */
          { texte: 'Retrouver mon rendez-vous', vers: '/mon-rendez-vous/' },
        ],
      },
    ],
    legal: [
      /* LES LIBELLES DEMANDES PAR LA MAISON — 18 septembre 2026. Les pages
         existaient deja sous des noms courts ; Yéman les veut nommees en
         entier, comme le fait un site de salon. Les chemins ne changent PAS,
         donc rien de ce qui est indexe ne se casse. */
      { texte: 'Mentions légales', vers: '/mentions-legales/' },
      { texte: 'Plan du site', vers: '/plan-du-site/' },
      { texte: 'CGU Conditions générales prise de rendez-vous en ligne', vers: '/conditions/' },
      { texte: 'Politique de Gestion des Données Personnelles', vers: '/confidentialite/' },
    ],
  },
  /* « JE VEUX… », 28 septembre 2026 : derrière « Nous écrire », la cliente
     choisit, et le message part déjà écrit. */
  envies: [
    { texte: 'Entretenir mes locks', message: 'Bonjour MND, je veux entretenir mes locks.', besoin: 'entretien' },
    { texte: 'Une coloration', message: 'Bonjour MND, je veux une coloration sur mes locks.', besoin: 'entretien' },
    { texte: 'Un détox', message: 'Bonjour MND, je veux un détox pour mes locks.', besoin: 'entretien' },
    { texte: 'Un soin', message: 'Bonjour MND, je veux un soin pour mes locks.', besoin: 'entretien' },
    { texte: 'Réparer mes locks', message: 'Bonjour MND, je veux réparer mes locks.', besoin: 'reparation' },
    { texte: 'Créer mes locks', message: 'Bonjour MND, je veux créer mes locks.', besoin: 'creation' },
  ],
  messages: {
    creation: "Bonjour MND, je viens du parcours Première Couronne et je souhaite être accompagnée pour créer mes locks.",
    reparation: "Bonjour MND, je viens du parcours Réparation et je souhaite faire diagnostiquer ma couronne.",
    entretien: "Bonjour MND, je viens du parcours Entretien et je souhaite réserver un rendez-vous pour mes locks.",
    enfant: "Bonjour MND, je viens du parcours MND Kids et je souhaite organiser une visite pour mon enfant.",
    formation: "Bonjour MND, je viens du parcours Formations et je souhaite en savoir plus sur les formations MND.",
    inconnu: "Bonjour MND, je veux : entretenir mes locks, une coloration, un détox, un soin, réparer mes locks ou créer mes locks. Je garde ce qui me convient.",
  },
  formulaire: {
    titre: 'Un prénom, un numéro. Nous vous rappelons.',
    ligne: 'Dites-nous simplement où vous en êtes. Nous vous répondons personnellement.',
    prenom: 'Votre prénom',
    /* LE NOM, DANS SA CASE — 15 octobre 2026 : « créer des cases séparées
       pour le nom et le prénom lors de la prise de RDV » (Yéman). */
    nom: 'Votre nom',
    numero: 'Votre WhatsApp ou téléphone',
    besoin: 'Ce dont vous avez besoin',
    profil: 'Vous êtes',
    consentement: "MND peut me contacter au sujet de ma demande et garder mes coordonnées pour cela. Rien d'autre.",
    bouton: 'Envoyer ma demande',
    besoins: [
      { valeur: 'creation', texte: 'Créer ma couronne' },
      { valeur: 'reparation', texte: 'Réparer ma couronne' },
      { valeur: 'entretien', texte: 'Entretenir ma couronne' },
      { valeur: 'enfant', texte: 'Pour mon enfant' },
      { valeur: 'formation', texte: 'Apprendre le métier' },
      { valeur: 'inconnu', texte: 'Je ne sais pas encore' },
    ],
    profils: [
      "Je n'ai pas encore de locks",
      "J'ai des locks créées chez MND",
      "J'ai des locks créées ailleurs",
      'Je suis parent',
      'Je suis coiffeuse ou coiffeur',
      'Autre',
    ],
    erreurNumero: 'Il nous manque votre numéro pour vous répondre.',
    merci: {
      titre: 'Merci. Nous vous rappelons.',
      texte: "Sur WhatsApp ou par téléphone, pendant les heures d'ouverture de la Maison.",
    },
    /* L'ORDRE SUIT CE QUI SE PASSE VRAIMENT — 17 septembre 2026 :
       « corrige l'ordre, elle n'est plus juste, on fait maintenant une
       réservation » (Yéman). Ces trois lignes dataient du simple rappel :
       elles ouvraient sur « Nous vous rappelons », alors que la visiteuse
       vient de choisir son geste, son jour et son heure. Le rappel n'est
       plus le premier geste de la Maison, c'est le deuxième. */
    /* PLUS « DANS LA SECONDE » — 11 octobre 2026 (maquette de la réservation
       validée). La confirmation part quand Meta l'accepte : presque toujours
       tout de suite, pas toujours. La page ne promet que ce que le serveur
       lui dit avoir fait (voir `accuse` dans Reserver.tsx). */
    /* LA PLACE EST TENUE, ELLE SE CONFIRME — 18 novembre 2026. Depuis que le
       modèle `rdv_a_confirmer` est approuvé et son secret posé, une place prise
       ici naît « en attente » : tenue deux heures, confirmée par « Je confirme »
       sur WhatsApp. « C'est réservé, le créneau est à votre nom dès l'envoi »
       promettait une place ferme qu'elle n'est pas encore. Peu de mots
       (Yéman veut des textes publics courts). Si le serveur rend la place
       ferme (`etat: 'confirme'` : attente éteinte, ou message qui ne part
       pas), l'îlot pose `est-ferme` sur la page et `suiteFerme` se montre
       seule : la page dit ce que le serveur a fait. */
    suite: [
      ['Votre place est tenue', 'Deux heures, à votre nom.'],
      ['Vous confirmez sur WhatsApp', 'Touchez « Je confirme » : sans réponse, la place se libère.'],
      ['Vous venez', 'Votre espace Ma Couronne s’ouvre à votre premier rendez-vous.'],
    ],
    suiteFerme: [
      ['Votre place est confirmée', 'Elle est à votre nom.'],
      ['La confirmation arrive sur WhatsApp', 'La Maison choisit qui s’occupe de vous.'],
      ['Vous venez', 'Votre espace Ma Couronne s’ouvre à votre premier rendez-vous.'],
    ],
    /* LA SUITE DU RAPPEL, À PART — 11 octobre 2026. La page du rappel servait
       la suite de la réservation (« C'est réservé », « Le calendrier se
       charge ») alors qu'aucune place n'y existe. */
    suiteRappel: [
      ['Votre demande est reçue', 'Elle arrive à la Maison dès l’envoi, avec votre prénom et votre numéro.'],
      ['La Maison vous rappelle', 'Sur WhatsApp ou par téléphone, pendant ses heures d’ouverture.'],
      ['Vous fixez l’heure ensemble', 'Et votre espace Ma Couronne s’ouvre à votre premier rendez-vous.'],
    ],
    /* LE NUMÉRO, AVEC SON INDICATIF — 11 octobre 2026. Un numéro étranger tapé
       sans indicatif devenait un faux numéro béninois : la confirmation partait
       vers personne. +229 par défaut, modifiable, et un exemple. */
    numeroExemple: '01 51 99 77 99',
    numeroAide: 'WhatsApp de préférence : la confirmation y arrive. Hors Bénin, changez l’indicatif.',
    /* POUR QUI — deux têtes du même numéro à la même heure sont deux venues. */
    pourQui: [['moi', 'Moi'], ['enfant', 'Mon enfant'], ['autre', 'Quelqu’un d’autre']],
    pourQuiAide: 'Son prénom dans le mot, et le vôtre ci-dessous : c’est vous que la Maison appelle.',
    /* LA CIVILITÉ — 13 octobre 2026 : la Maison écrivait « Madame » à tout le
       monde, un monsieur compris. Elle se choisit, comme au Trône. */
    civilite: 'Civilité',
    erreurCivilite: 'Dites-nous comment vous appeler : Madame, Mademoiselle ou Monsieur.',
    /* AVANT DE VENIR, UNE LIGNE PAR PORTE — 11 octobre 2026, validées par
       Yéman au sélecteur, telles quelles. Chaque phrase ne dit que ce que le
       site affirme ailleurs (les lavages clarifiants avant une pose, le
       diagnostic zone par zone, le devis écrit, le règlement à la Maison,
       prévenir en cas d'empêchement). Une porte sans ligne ne montre rien. */
    avantDeVenir: {
      entretien: 'Rien à apporter. Venez à l’heure dite, la durée affichée est celle de votre venue, comptée sur place ; le règlement se fait à la Maison. Un empêchement ? Un mot sur WhatsApp suffit.',
      creation: 'Venez avec vos cheveux tels qu’ils sont, sans tresses ni extensions si possible, pour que la Maison les voie. La pose, elle, se prépare par deux ou trois lavages clarifiants, sans produit lourd : vous le saurez avec votre devis, écrit avant tout geste.',
      reparation: 'Venez avec vos locks telles qu’elles sont, sans les resserrer avant : la Maison les regarde zone par zone, puis écrit le devis. Rien ne commence sans votre oui.',
      /* L'ENFANT (1er décembre 2026) : rien de neuf, les promesses de la page
         MND Kids (un échange avec vous d'abord, un parent toujours présent,
         l'enfant libre de dire non). */
      enfant: 'Venez avec votre enfant : la visite commence par un échange avec vous, et vous restez à ses côtés du début à la fin. Il reste libre de dire non.',
    } as Partial<Record<'creation' | 'reparation' | 'entretien' | 'enfant' | 'formation' | 'inconnu', string>>,
  },
};

/* LA PHRASE DU REGISTRE — 10 octobre 2026. Elle disait « Maison MND est le
   nom commercial sous lequel exerce ACIA 1, entreprise individuelle de … » ;
   la Maison est immatriculée à son nom depuis le 9, et la direction a décidé
   le 10 qu'elle se nomme seule, sans nom de personne. Une seule phrase pour
   les deux endroits qui la portent (« Qui est la Maison MND », « Qui signe ce
   site ») : elles ne divergeront plus. Relecture du même jour : « Maison
   MND est à la fois son enseigne » faisait de la Maison sa propre enseigne ;
   « « Maison MND » en est l'enseigne » dit juste. */
const ED = COMMUN.editeur;
export const PHRASE_DU_REGISTRE = `${ED.nomCommercial} est une ${ED.forme} immatriculée au registre du commerce et du crédit mobilier de ${ED.greffe} sous le numéro ${ED.rccm}, IFU ${ED.ifu}. « ${ED.nomCommercial} » en est à la fois l’enseigne et le nom commercial. Établissement principal : ${ED.adresse}. Téléphone et WhatsApp : ${ED.telephone}. Courriel : ${ED.email}.`;

/** LA PHRASE DU REGISTRE NE SE RETOUCHE PAS (relecture du 10 octobre 2026).
    Les deux paragraphes du registre sont des champs de pages : l'éditeur du
    site du Trône peut les retoucher, et le générateur applique les retouches
    publiées par-dessus. Une retouche d'avant le 10 (l'ancienne phrase, qui
    nommait ACIA 1 et son exploitante) ou d'après (un nom ajouté) aurait
    servi autre chose que le texte vérifié. Le générateur appelle donc ceci
    APRÈS les retouches : tout paragraphe marqué `cle: 'registre'` reprend la
    phrase. Rend le nombre de paragraphes remis. */
export function remetsLaPhraseDuRegistre(pages: Page[]): number {
  let n = 0;
  for (const p of pages) {
    for (const s of p.sections ?? []) {
      if (s.type === 'texte' && s.cle === 'registre' && s.corps !== PHRASE_DU_REGISTRE) { s.corps = PHRASE_DU_REGISTRE; n++; }
    }
  }
  return n;
}

export const ACCUEIL: Accueil = {
  titre: 'Dreadlocks à Cotonou, soin et création · Maison MND',
  description: 'Découvrez la Maison MND à Cotonou : création, réparation, entretien et soins des dreadlocks afro. Trouvez le parcours qui convient à votre couronne.',
  /* LA TRADUCTION DE LA DEVISE, CHANGÉE LE 25 SEPTEMBRE 2026.
     Elle a dit « Vous êtes belle », puis « Nous sommes beaux, et nous le
     savons » le 24 septembre, et elle dit « vous » depuis le 25. Ce ne sont
     pas des corrections de traduction : en fon, « mi » porte les deux
     personnes, « vous » et « nous » s'y disent pareil (Yéman). La phrase fon
     ne tranche pas, c'est le français qui choisit à qui elle parle.

     ICI LA TRADUCTION ENTIÈRE, ET C'EST VOULU. La signature des papiers et
     des messages prolonge le fon sans le traduire (« mi nyɔ́ ɖɛkpɛ, et vous
     le savez ») ; cette page-ci est celle où l'on rencontre la Maison pour la
     première fois, et une demi-phrase dans une langue qu'on ne lit pas n'y
     accueille personne. */
  devise: { fon: 'Mi nyɔ́ ɖɛkpɛ', sens: 'Vous êtes beaux, votre beauté est déjà là.' },
  /* Six mots, trois lignes : « la phrase est beaucoup trop longue, encore plus
     de fluidité » (Yéman, 22 septembre 2026). La liste des parcours est partie
     du paragraphe, les cinq portes la disent juste dessous. */
  /* L'ACCROCHE D, CHOISIE PAR YÉMAN LE 27 SEPTEMBRE 2026 parmi quatre
     posées en place dans la maquette (« on va garder la version D »). « Votre
     couronne, comprise » n'était pas clair ; il fallait « une découverte
     d'une vérité sur les locks, comme une coiffure révélatrice ». La ligne
     du dessous est de lui, mot pour mot : « la maison de référence des locks
     premium à Cotonou », ÊTRE et non devenir. */
  h1: 'Révélez ce que vous avez de plus beau.',
  /* LE 30 SEPTEMBRE 2026, LA MAISON NE SE DIT PLUS « LA RÉFÉRENCE » : « la
     maison n'a pas besoin de dire qu'elle est la référence : elle dit ce
     qu'elle est, et la personne conclut » (Yéman, avec le récit). */
  bande: ['Locks créées', 'Locks réparées', 'Locks soignées', 'Une maison de famille pour les locks, à Cotonou'],
  boutons: [
    /* LA CONSULTATION GRATUITE PREND LA PREMIÈRE PLACE — 13 novembre 2026 (la
       Consultation, lot 2) : besoins, lecture, estimation, sans payer. Le
       diagnostic en cinq questions reste en ligne, la consultation y renvoie. */
    { texte: 'Ma consultation gratuite', vers: '/consultation/' },
    { texte: 'Réserver', vers: '/reserver/' },
  ],
  /* 11 OCTOBRE 2026, maquette de l'accueil à trois entrées validée par
     Yéman : l'accroche reste la sienne, cette phrase la porte. */
  appui: 'Des locks pensées pour durer. Des soins qui commencent par vous.',
  /* LA LIGNE DU MÉTIER EST PARTIE DU PREMIER ÉCRAN le 27 septembre 2026 au
     soir (Yéman) : la ligne sous l'accroche dit déjà les locks et Cotonou. */
  /* TROIS PROMESSES, TOUTES TENUES PAR LE SITE AUJOURD'HUI, vérifiées dans
     le code avant d'être écrites : la réservation en trois pas sans compte
     (îlot reserver), la confirmation sur WhatsApp (formulaire.suite), rien à
     payer en ligne (/conditions/). On ne promet pas « votre place est tenue »
     ni un délai d'annulation : le site ne les tient pas. */
  /* LES SECTIONS DE L'ACCUEIL REVISITÉ — 27 septembre 2026. Les trois
     promesses sont parties avec l'épure ; l'objectif dit ce que la Maison
     EST, le diagnostic se joue sur la page même, l'univers montre les huit
     maisons, les marques défilent, la carte cadeau s'annonce, la galerie
     donne quatre photos et mène à la sienne. */
  objectif: {
    /* « NOTRE OBJECTIF » ANNONÇAIT UN PLAN D'ENTREPRISE, PAS UNE MAISON — 30
       septembre 2026. Le titre et le texte sont ceux de Yéman (« Textes pour
       le site », section 4) : la Maison dit ce qu'elle est, sans se vanter. */
    sur: 'La Maison',
    titre: 'Une maison de famille pour les locks. Depuis 2010, à Cotonou.',
    ligne: "On ne vient pas ici pour une coiffure. On vient s'asseoir, déposer ce que l'on porte, et repartir avec sa couronne. Ce savoir-faire est né sur une terrasse d'Akpakpa. Il voyage aujourd'hui avec notre Académie et nos produits, sans jamais quitter ses racines.",
    piliers: [
      { titre: "Regarder d'abord", ligne: "Un diagnostic avant tout geste. On ne resserre pas ce qu'on n'a pas vu." },
      { titre: 'Faire durer', ligne: "Des locks qu'on garde des années, pas des mois. C'est cela, le vrai luxe." },
      { titre: 'Transmettre', ligne: 'Une Académie, pour que la méthode voyage plus loin que nos mains.' },
    ],
    /* LE PASSAGE VERS LES PORTES EST PARTI le 11 octobre 2026 : les trois
       entrées passent AU-DESSUS de la Maison (maquette validée), la phrase
       qui y menait n'a plus rien à annoncer. Le premier pilier, « un
       diagnostic avant tout geste », mène au diagnostic qui suit. */
  },
  /* LE DIAGNOSTIC NE SE JOUE PLUS SUR L'ACCUEIL — 17 novembre 2026. Les cinq
     questions rendaient une porte et une routine à qui passait, sans
     rendez-vous. La carte mène à la consultation ; la routine se remet au
     rendez-vous. */
  diagnostic: {
    sur: 'La consultation',
    titre: 'Cinq questions. Votre rendez-vous.',
    ligne: 'Pour qui, vos locks, vos envies. La Maison vous reçoit.',
    note: 'Votre routine de soins vous est remise au rendez-vous.',
    bouton: { texte: 'Ma consultation', vers: '/consultation/' },
  },
  marques: {
    sur: 'Les marques que nous choisissons',
    titre: 'Ce que nous avons éprouvé sur nos propres couronnes.',
    ligne: "À la Maison, et bientôt à la Boutique MND, rien n'entre sans avoir été essayé sur des locks, longtemps.",
  },
  offrir: {
    sur: 'La carte cadeau',
    titre: 'Offrez une couronne.',
    ligne: 'Un geste de la Maison, ou un montant de votre choix, remis à qui vous voulez. La personne réserve quand elle veut, sur toute prestation, pendant douze mois.',
    bouton: { texte: 'Composer une carte', vers: '/offrir/' },
  },
  galerie: {
    sur: 'La galerie',
    titre: 'Ce que la Maison fait de ses mains.',
    /* Quatre visages déjà servis ailleurs sur le site et inscrits au
       registre ; la galerie d'hier, avec son défilé, reste telle quelle et
       c'est là que mène le bouton. */
    /* 1er octobre 2026, au matin : « change la première photo avec celle
       attachée » (Yéman). cliente-17 ouvre la bande ; c'est la femme du premier
       écran, dans la robe de `regard.jpg`, et c'est voulu. cliente-16 reste
       à la galerie. */
    /* Le même matin : « rechanger la photo 1 avec cette image plutôt » (Yéman). cliente-6
       prend la première place ; cliente-17 passe à la galerie. */
    images: ['cliente-6.jpg', 'cliente-7.jpg', 'cliente-13.jpg', 'trois-couronnes.jpg'],
    bouton: { texte: 'Voir la galerie', vers: '/galerie/' },
  },
  /* LES OFFRES SUR L'ACCUEIL, À LA MANIÈRE DES « DEALS » — 22 septembre 2026.
     Une promesse en grand, un mécanisme en une phrase, un bouton, les
     conditions dépliées dans la carte. Aucun prix en francs : la voix du
     site l'interdit, et c'est ce qui protège le premium. Les offres viennent
     de `mnd_offers`, composées au Trône ; rien n'est écrit ici. */
  /* DES MOTS QUI AFFIRMENT — 22 septembre 2026, au soir. « Évite les mots ou
     textes négatifs » (Yéman) : le titre ne dit plus « et à quelles
     conditions », la phrase sur l'absence de prix est partie, la note sur ce
     que la Maison « ne solde pas » aussi. Les conditions restent, dépliées
     dans chaque carte, là où elles servent. */
  offres: {
    sur: 'Les offres de la Maison',
    titre: 'Ce que la Maison vous offre.',
  },
  /* LES COURONNES DE LA MAISON, 23 septembre 2026, ramenées à deux le soir
     même (« garde 2 photos au-dessus des avis Google », Yéman).

     Pourquoi ces deux-là : la bande sert de preuve juste au-dessus des avis
     d'un salon de locks, et cliente-2 et cliente-3 sont les seules dont les
     locks sont indiscutables. Les trois autres portent un TWA, des cheveux
     tirés, ou un plan en pied où le visage fait huit pour cent du cadre ;
     elles sont descendues au Journal, recadrées en 16/10 (journal-4 à 6).

     À deux, la bande n'est plus une rangée mais une paire posée à côté du
     titre : voir `.couronnes` dans revelateur.css, qui passe en deux colonnes.

     L'accord reste celui que Yéman a répondu au sélecteur (registre des
     photos), et les figures n'ont pas de texte de remplacement : la ligne
     ci-dessous les couvre toutes les deux, et rien dans ces images n'est
     nommable séparément sans nommer une femme. */
  /* TROIS ENTRÉES JUSTE APRÈS LE PREMIER ÉCRAN — 11 octobre 2026, maquette
     validée par Yéman au sélecteur (canevas « Accueil à trois entrées ») :
     Créer, Réparer, Entretenir, chacune avec son mot en grand, son accroche
     et son bouton vers le calendrier de son parcours ; les Soins et MND Kids
     restent sur l'accueil, en petites cartes sous « Et aussi ». La carte
     n'est jamais un seul grand lien : le mot (et sa photo) mène à la page,
     le bouton réserve, et rien ne s'imbrique. */
  /* NOS OFFRES, À PARTIR DE LA SITUATION — 1er décembre 2026 (demande de
     Yéman : « Quel rendez-vous pour vos locks ? »). La structure du 11 octobre
     tient (trois grandes entrées, trois petites) ; ce qui change : la section
     s'ouvre sur une question, chaque carte dit une situation à la première
     personne, son bouton mène à la page de l'offre (« Découvrir… »), et la
     réservation directe reste, en second, pour celle qui connaît déjà son
     offre. L'aide au choix se lit dès le haut de la section. */
  portes: {
    sur: 'Nos offres',
    titre: 'Quel rendez-vous pour vos locks ?',
    ligne: 'Vous souhaitez commencer vos locks, vous avez remarqué un changement qui vous inquiète, ou vous cherchez à les entretenir ? Choisissez l’offre qui correspond à votre situation. Vous découvrirez comment se déroule le rendez-vous et par quoi commencer.',
    aussi: 'Et aussi',
    aide: {
      court: 'Vous hésitez ?',
      texte: 'Répondez à quelques questions sur vos locks et ce que vous souhaitez. Nous vous orienterons vers l’offre qui correspond à votre situation.',
    },
    /* LES CINQ PORTES DE LA MAQUETTE VALIDÉE (27 septembre 2026) : la
       Première Couronne, la Réparation, l'Entretien, les Soins, MND Kids. La
       formation garde sa page et son entrée au pied ; sur l'accueil, on ne
       vend plus le métier entre deux soins. Les photos : le portrait sur la
       première porte (la femme des cauris tient déjà le premier écran, on ne
       la remet pas ici), le regard sur la réparation, l'entretien, l'attention
       sur les soins, la mère et l'enfant sur MND Kids. */
    cartes: [
      { titre: 'La Première Couronne', mot: 'Créer', pour: situationDe('creer'), accroche: 'Donner vie à votre première couronne.', ligne: 'Vos premières locks, préparées puis posées.', comment: 'Consultation · Préparation · Création · Premier suivi', decouvrir: 'Découvrir la création', reserver: 'Réserver ma consultation', porte: 'Commence par une consultation, réservée en ligne.', suite: 'La Première Couronne', vers: '/premiere-couronne/', image: 'portrait-accueil.jpg' },
      { titre: 'La réparation', mot: 'Réparer', pour: situationDe('reparer'), accroche: 'Rendre à vos locks leur force et leur équilibre.', ligne: 'Casse, amincissement, racines : on regarde d’abord, zone par zone.', comment: 'Consultation · Devis · Réparation', decouvrir: 'Découvrir la réparation', reserver: 'Réserver ma consultation', porte: 'Commence par une consultation, réservée en ligne.', suite: 'La réparation', vers: '/reparation-locks/', image: 'regard.jpg' },
      { titre: 'L’entretien', mot: 'Entretenir', pour: situationDe('entretenir'), accroche: 'Garder leur beauté, saison après saison.', ligne: 'Leur rendez-vous, au rythme de votre couronne.', comment: 'Lavage · Reprise des racines · Coiffure de sortie', decouvrir: 'Découvrir l’entretien', reserver: 'Réserver mon entretien', porte: 'Se réserve directement, sans consultation.', suite: 'L’entretien', vers: '/entretien-locks/', image: 'entretien.jpg' },
      { titre: 'Soins', pour: situationDe('soins'), ligne: 'Hydrater, purifier, renforcer : chaque soin répond à un besoin.', comment: 'Purifier · Nourrir · Sceller · Couronner', decouvrir: 'Découvrir les soins', suite: 'Les soins', vers: '/soins-locks/', image: 'attention.jpg', famille: 'soins' },
      /* LA COULEUR (30 octobre 2026, au sélecteur : « oui, sans photo ») :
         le nuancier tient la place de la photo, jusqu'à celle que la Maison
         choisira, avec l'accord de la personne et sa ligne au registre. */
      { titre: 'Couleur végétale', pour: situationDe('couleur'), ligne: 'Henné, indigo et plantes, sans ammoniaque.', comment: 'Couleur · Éclat · Brillance', decouvrir: 'Découvrir la couleur végétale', suite: 'La couleur', vers: '/couleur-locks/', nuancier: true, famille: 'couleur' },
      { titre: 'MND Kids', pour: situationDe('kids'), ligne: 'Pour votre enfant, tout va plus doucement.', comment: 'Un échange avec vous · Une séance courte · Le temps qu’il faut', decouvrir: 'Découvrir MND Kids', suite: 'MND Kids', vers: '/mnd-kids/', image: 'mnd-kids.jpg' },
    ],
    /* L'AIDE AU CHOIX mène à la consultation en affiches (17 novembre 2026) :
       cinq questions, puis le rendez-vous. La note dit ce qui se passe après
       les questions, parce que ces questions préparent un rendez-vous : elles
       ne rendent pas un bilan (« pas de bilan sans rendez-vous », Yéman). */
    repli: 'Vous hésitez sur le bon rendez-vous ?',
    repliNote: 'Cinq questions, puis la Maison vous propose votre rendez-vous : votre rituel à réserver, une visio gratuite ou une consultation à la Maison.',
    repliBouton: { texte: 'M’aider à choisir', vers: '/consultation/' },
  },
  confiance: {
    sur: 'Entre de bonnes mains',
    citation: "Vous n'avez pas besoin de savoir ce qu'il vous faut. Nous sommes là pour vous aider à le déterminer.",
    gages: [
      { titre: 'Consultation', ligne: 'Comprendre avant de proposer.' },
      { titre: 'Devis', ligne: 'Rien ne commence sans votre oui.' },
      { titre: 'Hygiène', ligne: 'Outils désinfectés, linge propre, pour chacune.' },
      { titre: 'Suivi', ligne: 'Après le geste, nous restons là.' },
    ],
  },
  fondateurs: {
    /* L'HISTOIRE, RACONTÉE — 27 septembre 2026 au soir : « refais le
       storytelling de Brice et Yéman » (Yéman). Rien d'inventé : 2010,
       Cotonou, une maison de famille, ses mains, sa direction, l'Académie
       née de leurs gestes, les couronnes qui reviennent. */
    sur: 'Notre histoire',
    /* ALIGNÉ SUR LE RÉCIT DES FONDATEURS — 30 septembre 2026. Leurs
       phrases, coupées, jamais réécrites ; le bouton mène au récit entier. */
    titre: 'Nous avons commencé sur une terrasse.',
    ligne: "Nous étions deux jeunes amoureux de 26 ans qui cherchaient leur chemin. Les locks sont entrées dans notre vie comme on entre dans une maison : sans frapper très fort, et pour rester. Seize ans plus tard, on vient chez nous s'asseoir, déposer ce que l'on porte, et repartir avec sa couronne.",
    /* LA PHRASE DE BRICE — 30 septembre 2026. L'ancienne citation parlait de
       formation ; sous la photo des deux, la note forte du récit est celle
       qui a tenu la maison debout, les soirs sans clients. */
    message: 'Accroche-toi. Les beaux jours sont encore devant nous.',
    legende: 'Brice à Yéman, les soirs sans clients.',
    trois: ['Prendre soin', 'Transformer', 'Transmettre'],
    image: 'fondateurs.jpg',
  },
  journal: { sur: 'Le Journal MND', titre: 'Comprendre sa couronne' },
  /* LA FIN DE L'ACCUEIL EST LA DEVISE, EN GRAND — 27 septembre 2026. Le
     rappel garde sa page et sa place au pied ; ici, la Maison signe. */
  appel: {
    titre: 'Mi nyɔ́ ɖɛkpɛ.',
    ligne: 'Vous êtes beaux, votre beauté est déjà là.',
    boutons: [
      { texte: 'Réserver', vers: '/reserver/' },
      { texte: 'Ma consultation', vers: '/consultation/' },
    ],
  },
};

/* LA GALERIE. Les dix de la boîte sont choisies pour la PROFONDEUR : deux
   grandes au premier plan, deux moyennes de part et d'autre, six petites qui
   s'éloignent. Ce n'est pas un classement, c'est un étagement. La grille du
   dessous, elle, montre tout.

   `cliente-1`, `cliente-3`, `cliente-4` et `cliente-5` y reprennent du
   service : elles étaient publiées sans être servies nulle part depuis le
   23 septembre, ce qui est précisément ce qu'on s'interdit pour les photos du
   Journal. La galerie leur rend un emploi. */
export const GALERIE: Galerie = {
  titre: 'La galerie · Maison MND',
  description: 'Regardez les couronnes créées, réparées et entretenues par la Maison MND à Cotonou, en images.',
  sur: 'La galerie',
  h1: 'Ce que la Maison fait de ses mains.',
  ligne: 'Des couronnes créées, réparées, entretenues à Cotonou.',
  boite: [
    'creation.jpg', 'cliente-4.jpg', 'regard.jpg', 'cliente-1.jpg', 'mnd-kids.jpg',
    'entretien.jpg', 'cliente-5.jpg', 'attention.jpg', 'enfant-jardin.jpg', 'cliente-3.jpg',
  ],
  photos: [
    'creation.jpg', 'cliente-7.jpg', 'regard.jpg', 'cliente-6.jpg', 'attention.jpg',
    'cliente-9.jpg', 'entretien.jpg', 'cliente-10.jpg', 'mnd-kids.jpg', 'cliente-11.jpg',
    'enfant-jardin.jpg', 'cliente-12.jpg', 'trois-couronnes.jpg', 'cliente-13.jpg',
    'cliente-1.jpg', 'cliente-3.jpg', 'cliente-4.jpg', 'cliente-5.jpg',
    /* Trois portraits remis par Yéman le 1er octobre 2026, accord des trois. */
    'cliente-16.jpg', 'cliente-14.jpg', 'cliente-15.jpg', 'cliente-17.jpg',
  ],
};

export const PAGES: Page[] = [
  {
    /* LA CONSULTATION EN AFFICHES — 17 novembre 2026 (maquette validée par
       Yéman : « trop d'écriture », « pas de bilan sans rendez-vous »). Cinq
       questions, puis le rendez-vous : la page ne promet plus ni lecture ni
       estimation, le bilan se remet au rendez-vous. Ses envies viennent du
       Trône (Besoins et règles › Vos envies), ses prix du catalogue. */
    chemin: '/consultation/',
    titre: 'Ma consultation gratuite · Maison MND Cotonou',
    description: 'Cinq questions sur vos locks, puis votre rendez-vous à la Maison MND, Cotonou : votre rituel, une visio gratuite, ou une consultation privée.',
    h1: 'Ma consultation gratuite',
    sur: 'Consultation',
    /* CE QUI SE PASSE APRÈS LES QUESTIONS, DIT DÈS LE DÉPART — 1er décembre
       2026. Ces questions préparent un rendez-vous, elles ne rendent pas un
       bilan : la ligne le dit, en une phrase. */
    ligne: 'Cinq questions, puis votre rendez-vous : votre rituel à réserver, une visio gratuite ou une consultation à la Maison.',
    besoin: 'inconnu',
    ilot: 'consultation',
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Consultation',
  },
  /* /mon-parcours/ N'EST PLUS UNE PAGE DU PLAN — 17 novembre 2026. Le
     diagnostic en cinq questions est fermé (arbitrage D de la consultation
     en affiches). Son adresse reste, pour qui l'a gardée : le générateur y
     écrit une page qui mène à /consultation/, hors des moteurs et hors du
     plan (voir « L'ANCIEN DIAGNOSTIC » dans genere-revelateur). La routine en
     trois temps vit dans `shared/routine-de-soins-pur` ; la Maison la remet
     depuis la fiche d'une cliente. */
  {
    chemin: '/premiere-couronne/',
    titre: 'Création de dreadlocks à Cotonou · Maison MND',
    description: 'Créez vos premières dreadlocks à Cotonou avec la Maison MND : consultation, choix du calibre, création VÈKPÈ™ lock par lock, suivi des premières semaines.',
    h1: 'La première couronne : créer ses dreadlocks à Cotonou',
    sur: 'Créer · La Première Couronne',
    ligne: "Vous n'avez jamais porté de locks ? Vous n'avez pas besoin de tout savoir avant de commencer.",
    image: 'portrait-accueil.jpg',
    besoin: 'creation',
    cta: { texte: 'Réserver ma consultation', note: "Le premier pas, et le seul à faire aujourd'hui." },
    /* LE PARCOURS DE L'OFFRE — 1er décembre 2026. Rien de neuf sur le fond :
       chaque phrase reprend ce que le site affirmait déjà (les six pas, « avant
       de venir », la foire aux questions), rangé en trois questions et trois
       temps. La durée et le prix de la consultation se lisent au catalogue. */
    offre: {
      situation: situationDe('creer'),
      pourMoi: 'Oui, si vous n’avez pas encore de locks. Cheveux fins, courts ou fragilisés : la consultation sert justement à voir ce qui est possible pour vous.',
      premierRdv: 'Une consultation, à la Maison. Elle précède toujours la pose : nous regardons vos cheveux, la méthode se choisit avec vous, et vous repartez avec un devis écrit.',
      reserver: 'En ligne : choisissez le jour et l’heure de votre consultation. Votre place est tenue deux heures, vous la confirmez sur WhatsApp.',
      premier: { lu: 'porte' },
      tarif: 'La création se chiffre ensuite, par devis écrit.',
      reperes: [
        ['Condition', 'La consultation est requise avant la pose.'],
        ['À prévoir', 'Vos cheveux tels qu’ils sont, sans tresses ni extensions si possible.'],
      ],
      avant: [
        ['Vous réservez la consultation', 'En ligne, à l’heure qui vous convient.'],
        ['Vous venez comme vous êtes', 'Vos cheveux tels qu’ils sont, sans tresses ni extensions si possible, pour que la Maison les voie.'],
      ],
      pendant: [
        ['Nous vous écoutons', 'Votre envie, votre quotidien, l’histoire de vos cheveux.'],
        ['Nous regardons vos cheveux', 'Leur texture, votre cuir chevelu, tels qu’ils sont.'],
        ['La méthode se choisit ensemble', 'Le calibre de vos locks et la méthode sont arrêtés pendant la consultation.'],
        ['Vous repartez avec un devis écrit', 'Le prix et la durée de la pose, avant tout geste. Vous décidez ensuite.'],
      ],
      apres: [
        ['Vous préparez la pose', 'Deux ou trois lavages clarifiants, sans produit lourd : tout est précisé avec votre devis.'],
        ['Le jour de la pose', 'VÈKPÈ™, la création : quelques heures ou une journée, selon la méthode et vos cheveux.'],
        /* LA RETOUCHE COMPRISE, ANNONCÉE — 1er décembre 2026 (« l'annoncer », Yéman,
           au sélecteur). La règle vit au Trône : shared/retouche-comprise-pur,
           SEMAINES_DE_LA_RETOUCHE = 4, la Retouche · contours et racines. */
        ['La Retouche, comprise', 'Quatre semaines après la pose, la Maison reprend contours et racines : c’est compris.'],
        ['Le suivi', 'Les premières semaines comptent : nous restons présents.'],
      ],
    },
    geste: 'La création porte un nom : <b>VÈKPÈ™</b>. Elle pose le premier palier de votre chemin, <b>Fondation</b>.',
    temps: true,
    pas: {
      sur: 'Comment cela se passe',
      titre: 'Six pas',
      items: [
        ['Consultation', 'Nous vous écoutons.'],
        ['Diagnostic', "Nous regardons vos cheveux tels qu'ils sont."],
        ['Méthode', 'Nous la choisissons ensemble.'],
        ['Devis', 'Écrit, clair, avant tout geste.'],
        ['Atelier Création', 'Le jour de VÈKPÈ™, votre couronne prend forme.'],
        ['Suivi', 'Les premières semaines comptent, nous restons présents.'],
      ],
    },
    rassure: 'Cheveux fins, courts ou fragilisés : la consultation sert justement à voir ce qui est possible pour vous.',
    faq: [
      ["J'ai les cheveux fins. Puis-je avoir des locks ?", "Cela dépend de vos cheveux, pas d'une règle. C'est ce que la consultation permet de voir."],
      ['Combien de temps dure une création ?', 'Quelques heures ou une journée, selon la méthode et vos cheveux. Vous le saurez avec votre devis.'],
      ['Pourquoi certains prix sont-ils sur devis ?', 'Une création ou une réparation se chiffre après la consultation, par écrit ; un entretien ou un soin se réserve au prix de la carte, visible au moment de réserver.'],
    ],
    jsonld: 'service',
    court: 'Première Couronne',
  },
  {
    chemin: '/reparation-locks/',
    titre: 'Réparation de dreadlocks à Cotonou · Maison MND',
    description: 'Réparez vos locks abîmées, collées ou cassantes à Cotonou : bilan écrit, restauration FÍNFÍN™, plan de soin. Commencez par un diagnostic de la Maison MND.',
    h1: 'Réparer des locks abîmées : la restauration FÍNFÍN™',
    sur: 'Réparer',
    ligne: "Une réparation commence par un diagnostic. Votre couronne raconte déjà une histoire : nous l'écoutons d'abord.",
    image: 'regard.jpg',
    besoin: 'reparation',
    cta: { texte: 'Réserver ma consultation Réparation', note: 'Le diagnostic a lieu pendant la consultation Réparation.' },
    offre: {
      situation: situationDe('reparer'),
      pourMoi: 'Oui, si vos locks cassent, s’amincissent, se collent ou vous inquiètent. Créées à la Maison ou ailleurs, nous les prenons là où elles en sont.',
      premierRdv: 'Une consultation Réparation, à la Maison. Nous regardons vos locks zone par zone avant de proposer quoi que ce soit.',
      reserver: 'En ligne : choisissez le jour et l’heure. Le devis vient après la consultation, et rien ne commence sans votre accord.',
      premier: { lu: 'porte' },
      tarif: 'La réparation se chiffre ensuite, par devis écrit.',
      reperes: [
        ['Condition', 'La consultation est requise avant toute réparation.'],
        ['À prévoir', 'Vos locks telles qu’elles sont, sans les resserrer avant.'],
        /* LE JOUR MÊME — 1er décembre 2026 (« oui, souvent le jour même », Yéman, au sélecteur). */
        ['Le jour même', 'Si le temps le permet, la réparation peut commencer le jour même, après votre oui.'],
      ],
      signes: {
        sur: 'Reconnaître les signes',
        titre: 'Ce qui peut vous amener à consulter',
        items: [
          'Des locks qui cassent, ou qui tombent.',
          'Des locks qui s’amincissent, à la racine ou sur la longueur.',
          'Des locks collées entre elles.',
          'Des racines fragilisées.',
          'Des locks abîmées après une coloration chimique, ou après une longue absence de soin.',
        ],
      },
      avant: [
        ['Vous réservez la consultation', 'En ligne, à l’heure qui vous convient.'],
        ['Vous ne resserrez rien avant', 'Venez avec vos locks telles qu’elles sont : c’est leur état réel que la Maison regarde.'],
      ],
      pendant: [
        ['Vous racontez', 'Nous écoutons, sans juger.'],
        ['Nous regardons, zone par zone', 'Racines, corps des locks, pointes, cuir chevelu.'],
        ['Les options vous sont présentées', 'Ce qui se restaure, ce qui demande du temps : le plan de réparation se dit pendant la consultation.'],
      ],
      apres: [
        ['Le devis, par écrit', 'Le tarif est établi après la consultation, avant toute intervention. Rien ne commence sans votre oui.'],
        ['L’intervention', 'Souvent le jour même, si le temps le permet. Sinon à votre rythme, en une ou plusieurs séances.'],
        ['Le suivi', 'Nous regardons comment votre couronne réagit, et ajustons.'],
      ],
    },
    geste: 'La restauration porte un nom : <b>FÍNFÍN™</b>. Selon le diagnostic, un <b>SÍNSIN™</b> pour resserrer, un <b>DÀNDÀN™</b> pour hydrater ou un <b>GBÀTÀ™</b> pour défaire l\'accompagne.',
    pas: {
      sur: 'Comment cela se passe',
      titre: 'Six pas',
      items: [
        ['Consultation Réparation', 'Vous racontez, nous écoutons sans juger.'],
        ['Diagnostic', 'Racines, corps des locks, pointes, cuir chevelu.'],
        ['Plan de réparation', 'Ce qui se restaure, ce qui demande du temps.'],
        ['Devis', 'Écrit, avant de dire oui.'],
        ['Intervention', 'À votre rythme, en une ou plusieurs séances.'],
        ['Suivi', 'Nous regardons comment votre couronne réagit, et ajustons.'],
      ],
    },
    rassure: 'Nous ne promettons pas une couronne neuve. Nous regardons honnêtement, et rien ne se fait sans votre accord.',
    faq: [
      ['Mes locks ont été créées ailleurs. Puis-je venir ?', 'Oui, bienvenue quand même. Nous prenons votre couronne là où elle en est.'],
      ['La consultation est-elle obligatoire ?', 'Pour une réparation, oui : nous ne faisons pas de geste important sans avoir regardé.'],
      ['Que se passe-t-il si je dois annuler ?', 'Prévenez-nous au moins 24 heures avant, et nous déplaçons votre rendez-vous sans frais.'],
    ],
    jsonld: 'service',
    court: 'Réparation',
  },
  {
    chemin: '/entretien-locks/',
    titre: 'Entretien de dreadlocks à Cotonou · Maison MND',
    description: 'Entretenez vos dreadlocks à Cotonou : reprise des racines SÍNSIN™, resserrage de précision, contours nets. Réservez votre entretien à la Maison MND.',
    h1: "L'entretien des locks : la reprise des racines SÍNSIN™",
    sur: 'Entretenir',
    ligne: 'Vos locks ont été créées ailleurs ? Bienvenue quand même. Nous prenons votre couronne là où elle en est.',
    image: 'entretien.jpg',
    besoin: 'entretien',
    cta: { texte: 'Réserver mon entretien', note: 'Se réserve directement, sans consultation.' },
    offre: {
      situation: situationDe('entretenir'),
      pourMoi: 'Oui, si vos locks vont bien et attendent leur rendez-vous régulier. Créées ailleurs ? Bienvenue : nous prenons votre couronne là où elle en est.',
      premierRdv: 'Votre entretien, directement, sans consultation : la reprise des racines, seule ou avec un lavage.',
      reserver: 'En ligne, en trois pas : votre venue, votre créneau, vos coordonnées. Le prix suit le nombre de vos locks et s’affiche avant de réserver.',
      /* La reprise des racines « Essentiel » : le rituel que « Vos envies »
         pose pour l'entretien (shared/envies-pur). Absente du catalogue, la
         page tait la durée et le prix, et garde ses mots. */
      premier: { lu: 'geste', id: 'sv-atl-ii-e' },
      tarif: 'Selon le nombre de vos locks, affiché avant de réserver.',
      reperes: [
        ['Condition', 'Aucune : l’entretien se réserve sans consultation.'],
        ['À prévoir', 'Rien à apporter. Le règlement se fait à la Maison.'],
      ],
      avant: [
        ['Vous choisissez votre venue', 'La reprise des racines, seule ou avec un lavage. Un soin ou une coiffure peuvent s’y ajouter.'],
        ['Rien à apporter', 'Venez à l’heure dite. Un empêchement ? Un mot sur WhatsApp suffit.'],
      ],
      pendant: [
        ['La reprise des racines · SÍNSIN™', 'Lock par lock, régulière, sans excès, pour une repousse propre.'],
        ['Les contours', 'Tempes, nuque et lisière, repris avec précision.'],
        ['La coiffure de sortie', 'Comprise, au choix : chignon, demi-attache ou détaché structuré.'],
      ],
      apres: [
        ['Votre rythme', 'Nous vous conseillons la fréquence qui convient à votre couronne après l’avoir vue, pas une règle générale.'],
        ['Votre prochain rendez-vous', 'Il se réserve en ligne, quand vous le voulez.'],
        ['Ma Couronne', 'Votre espace s’ouvre à votre premier rendez-vous : vos venues et votre suivi.'],
      ],
      renvoi: {
        titre: 'Vos locks cassent ou s’amincissent ?',
        ligne: 'L’entretien ne suffit plus : commencez par une consultation Réparation.',
        bouton: { texte: 'Découvrir la réparation', vers: '/reparation-locks/' },
      },
    },
    geste: 'Chaque entretien suit les quatre temps de la méthode MND.',
    temps: true,
    pas: {
      sur: 'Les gestes',
      titre: 'Ce que nous faisons',
      liste: true,
      items: [
        ['La reprise de racines · SÍNSIN™', 'Régulière, sans excès, pour une repousse propre.'],
        ['Les contours', 'Tempes, nuque et lisière, repris avec précision.'],
        ['La coiffure', 'Pour tous les jours ou pour une occasion.'],
        ['La cadence', 'Celle qui convient à votre couronne, pas une règle.'],
      ],
    },
    rassure: 'Nous vous conseillons la fréquence qui convient à votre couronne, pas une règle générale.',
    faq: [
      ['À quelle fréquence entretenir mes locks ?', "Votre couronne a son propre rythme. Nous vous le disons après l'avoir vue."],
      ['Faut-il une consultation ?', 'Non. Un entretien se réserve directement.'],
      ["Quand l'entretien ne suffit plus ?", 'Si quelque chose vous inquiète, commencez par une consultation Réparation.'],
    ],
    jsonld: 'service',
    court: 'Entretien',
  },
  {
    chemin: '/soins-locks/',
    titre: 'Soins des dreadlocks, lavage et hydratation · Maison MND',
    description: 'Prenez soin de vos locks à Cotonou : lavage rituel KLƆKLƆ™, hydratation DÀNDÀN™, couleur végétale YÈKPÈ™. Les gestes de soin de la Maison MND.',
    image: 'attention.jpg',
    h1: 'Les soins des locks : laver, hydrater, colorer',
    sur: 'Soins',
    ligne: 'Des gestes simples, répétés avec soin, qui gardent votre couronne propre, souple et bien tenue.',
    besoin: 'entretien',
    cta: { texte: 'Réserver mon soin', note: 'Se réserve directement, sans consultation.', famille: 'soins' },
    offre: {
      situation: situationDe('soins'),
      pourMoi: 'Oui, si vos locks sont sèches, ternes ou chargées de résidus, ou si votre cuir chevelu demande de l’attention.',
      premierRdv: 'Le soin de votre choix, directement, sans consultation. Il se réserve seul, ou dans la même venue qu’un lavage ou une reprise des racines.',
      reserver: 'En ligne : cochez votre soin, puis votre créneau. La durée et le prix s’additionnent sous vos yeux.',
      premier: { lu: 'famille', nom: 'soins' },
      tarif: 'Selon le soin et la longueur de vos locks, affiché avant de réserver.',
      reperes: [
        ['Condition', 'Aucune : un soin se réserve sans consultation.'],
        ['À prévoir', 'Rien à apporter. Le règlement se fait à la Maison.'],
      ],
      besoins: {
        sur: 'Comment choisir',
        titre: 'Chaque soin, son besoin',
        ligne: 'Partez de ce que vous constatez : chaque soin dit quand le choisir.',
      },
      avant: [
        ['Vous choisissez votre soin', 'Chacun dit à quel besoin il répond. Vous hésitez ? « M’aider à choisir » vous oriente en cinq questions.'],
        ['Rien à apporter', 'Venez à l’heure dite. Un empêchement ? Un mot sur WhatsApp suffit.'],
      ],
      pendant: [
        ['Les quatre temps de la méthode MND', 'Purifier, Nourrir, Sceller, Couronner : nous vous expliquons le geste qui vous concerne.'],
        ['Votre soin', 'En profondeur, sans agresser, de la racine à la pointe.'],
      ],
      apres: [
        ['À la maison', 'Des gestes simples entre deux visites.'],
        ['La suite', 'Un soin se refait quand vos locks le demandent : nous vous le disons après les avoir vues.'],
      ],
    },
    geste: 'Chaque soin suit les quatre temps de la méthode MND.',
    temps: true,
    pas: {
      sur: 'Les gestes',
      titre: 'Ce que nous faisons',
      liste: true,
      items: [
        ['Le lavage · KLƆKLƆ™', 'En profondeur, sans agresser.'],
        ["L'hydratation · DÀNDÀN™", 'Sept huiles, de la racine à la pointe.'],
        ['La couleur végétale · YÈKPÈ™', 'Réservée aux couronnes saines, après un regard. Ses gestes et ses prix ont leur page, Couleur végétale.'],
        ['Les soins', 'Selon ce que votre couronne demande ce jour-là.'],
        ['À la maison', 'Des gestes simples entre deux visites.'],
      ],
    },
    rassure: 'Si vous préférez un avis avant de réserver, la consultation reste possible.',
    faq: [
      ['Proposez-vous la coloration végétale ?', "Oui, avec YÈKPÈ™, après un regard sur l'état de vos locks."],
      ['Quelle méthode utilisez-vous ?', 'Quatre temps : Purifier, Nourrir, Sceller, Couronner. Nous vous expliquons le geste qui vous concerne.'],
      ["Comment se passe l'hygiène à la Maison ?", 'Outils désinfectés entre chaque personne, linge propre pour chacune.'],
    ],
    jsonld: 'service',
    court: 'Soins',
  },
  /* LA COULEUR VÉGÉTALE A SA PAGE — 30 octobre 2026. « En ligne, la couleur
     n'est pas évidente, on ne voit pas ses services » (Yéman). Maquette
     8BpT93dX…, au sélecteur : une page à elle. Ses gestes et leurs prix se
     lisent au catalogue à chaque construction ; les mots de chaque geste
     viennent de ses fiches (test sur mèche, DÀNDÀN™ post couleur, tenue de
     la brillance). Sans photo : le nuancier, jusqu'à la photo choisie. */
  {
    chemin: '/couleur-locks/',
    titre: 'Coloration végétale des locks à Cotonou · Maison MND',
    description: 'Colorez vos locks à Cotonou avec YÈKPÈ™, la couleur végétale de la Maison MND : henné, indigo et plantes, sans ammoniaque. Gestes et prix.',
    h1: 'La couleur végétale des locks, à Cotonou',
    sur: 'Couleur végétale',
    ligne: 'Henné, indigo et plantes africaines, sans ammoniaque. Un test sur mèche se fait avant ; la couleur demande une couronne saine.',
    besoin: 'entretien',
    cta: { texte: 'Réserver ma couleur', note: 'Se réserve directement, sans consultation.', famille: 'couleur' },
    offre: {
      situation: situationDe('couleur'),
      pourMoi: 'Oui, si vos locks sont saines. Henné, indigo et plantes, sans ammoniaque : la couleur végétale se pose sur une couronne en bonne santé.',
      premierRdv: 'Votre couleur, directement, sans consultation. Le test sur mèche se fait au début du rendez-vous, avant la première couleur.',
      reserver: 'En ligne : choisissez votre geste (Couleur, Éclat ou Lumière), puis votre créneau.',
      premier: { lu: 'famille', nom: 'couleur' },
      tarif: 'Selon le geste et la longueur de vos locks : le détail est plus bas.',
      reperes: [
        /* LE TEST SUR MÈCHE, LE JOUR MÊME — 1er décembre 2026 (Yéman, au sélecteur). */
        ['Conditions', 'Une couronne saine. Le test sur mèche se fait le jour même, avant la première couleur.'],
        ['À prévoir', 'Dites-nous votre couleur actuelle et ce que vos locks ont déjà reçu.'],
      ],
      avant: [
        ['Dites-nous d’où vous partez', 'Votre couleur de départ et ce que vos locks ont déjà reçu (coloration, décoloration, henné) : un mot suffit, au moment de réserver.'],
        ['Une seule venue', 'Le test sur mèche se fait le jour même : pas de rendez-vous à part.'],
      ],
      pendant: [
        ['Le test sur mèche', 'Au début du rendez-vous, avant la première couleur : ce qui est possible dépend de votre couleur de départ et de l’histoire de vos locks.'],
        ['Nous regardons vos locks', 'La couleur se pose sur une couronne saine. Fragiles, elles se soignent d’abord.'],
        ['La couleur', 'Henné, indigo et plantes, sans ammoniaque, sur toute la couronne.'],
        ['L’hydratation et la coiffure de sortie', 'Comprises avec la Couleur et avec l’Éclat.'],
      ],
      apres: [
        ['Votre carte colorimétrique', 'Comprise avec la Couleur.'],
        ['Entre deux colorations', 'L’Éclat ravive une couleur déjà posée.'],
        ['La brillance', 'Lumière : une tenue de 3 à 4 semaines.'],
      ],
    },
    nuancier: true,
    couleur: {
      sur: 'Les gestes',
      titre: 'La couleur, ses gestes et leurs prix',
      gestes: {
        Couleur: 'Sur toute la couronne, après un test sur mèche. L’hydratation DÀNDÀN™, votre carte colorimétrique et la coiffure de sortie sont comprises.',
        'Éclat': 'Entre deux colorations : ravive une couleur déjà posée et referme la cuticule. L’hydratation et la coiffure de sortie sont comprises.',
        'Lumière': 'Effet miroir, protéines de soie, finition à l’huile. Tenue de 3 à 4 semaines.',
      },
    },
    rassure: 'Vos locks sont fragiles, ou vous hésitez ? Commencez par une consultation : la couleur se pose sur une couronne saine.',
    faq: [
      ['La couleur abîme-t-elle les locks ?', 'YÈKPÈ™ est végétale, sans ammoniaque. Elle demande une couronne saine, et un test sur mèche se fait avant la première couleur.'],
      ['Combien de temps tient la brillance ?', 'De 3 à 4 semaines.'],
      ['Faites-vous la décoloration ?', 'La décoloration n’est pas une couleur végétale : elle ne se réserve pas en ligne. Écrivez-nous, la Maison regarde d’abord vos locks.'],
    ],
    jsonld: 'service',
    court: 'Couleur végétale',
  },
  {
    chemin: '/mnd-kids/',
    titre: 'Dreadlocks pour enfants à Cotonou · MND Kids',
    description: 'Offrez à votre enfant le Club des Petites Couronnes à Cotonou : un collier de cauris, un carnet, des soins doux pour ses locks. Organisez votre visite.',
    h1: 'MND Kids : les dreadlocks des enfants, à Cotonou',
    sur: 'MND Kids',
    /* SA PROPRE PHOTO DEPUIS LE 24 SEPTEMBRE 2026 : la page et la porte de
       l'accueil montraient la même image. L'enfant au jardin tient seul sur
       cette page, où son échelle de visage n'a personne à côté de qui se
       régler. Accord de sa mère, donné à Yéman ; son prénom n'est écrit nulle
       part, ici pas plus qu'ailleurs. */
    image: 'mnd-kids.jpg',
    ligne: "Un enfant a besoin de temps, de douceur, et d'une main qui ne tire pas. Vous restez à ses côtés.",
    besoin: 'enfant',
    cta: { texte: 'Voir les créneaux MND Kids', note: 'La visite commence par un échange avec vous.' },
    /* LE PARCOURS, DIT AU PARENT — 1er décembre 2026. Chaque phrase vient de la
       voix des parents déjà validée le 21 octobre (première visite sans
       toucher, de 3 à 15 ans, un parent toujours présent, sa vie privée). */
    offre: {
      situation: situationDe('kids'),
      pourMoi: 'Oui, si votre enfant a entre 3 et 15 ans, qu’il porte déjà des locks ou qu’il en ait envie. Rien ne se crée sans en avoir parlé avec vous, et sans qu’il le souhaite lui-même.',
      premierRdv: 'Un échange avec vous, à la Maison : ses cheveux, son âge, son envie. Votre enfant découvre l’atelier et choisit son fauteuil ; on ne touche pas encore à ses cheveux.',
      reserver: 'En ligne : choisissez le jour et l’heure. Vous restez à ses côtés du début à la fin.',
      premier: { lu: 'porte' },
      reperes: [
        ['Pour qui', 'Les enfants de 3 à 15 ans.'],
        ['Votre place', 'Un parent toujours présent, à ses côtés.'],
      ],
      avant: [
        ['Vous réservez', 'La première visite commence par un échange avec vous.'],
        ['Vous lui en parlez', 'Il vient parce qu’il en a envie : votre enfant reste libre de dire non.'],
      ],
      pendant: [
        ['À son rythme', 'Une séance plus longue plutôt qu’un enfant qui a mal : une pause, une histoire, un moment.'],
        ['Il choisit', 'Une histoire, une musique ou le silence. Il peut demander une pause quand il veut.'],
        ['Vous êtes là', 'Un parent toujours présent, à ses côtés.'],
      ],
      apres: [
        ['Son carnet et son collier', 'Il repart avec son carnet, son cordon et son premier cauris : le Club des Petites Couronnes est offert.'],
        ['Ses prochaines visites', 'Dans votre espace Ma Couronne : sa prochaine visite, et son rappel la veille.'],
        ['Sa vie privée', 'Jamais son prénom ni sa photo sur le site ou les réseaux sans votre accord écrit.'],
      ],
    },
    /* LA PAGE À DEUX VOIX — 21 octobre 2026. « Un enfant est venu sur le
       site, tout fier, et voulait savoir en quoi consistait le programme de
       MND Kids. Je n'avais pas grande réponse pour lui » (Yéman). Le Club des
       Petites Couronnes a été dessiné ce soir-là et validé au sélecteur :
       « Pour toi » parle à l'enfant (tu), « Pour tes parents » aux parents
       (vous). Les cinq promesses passent dans la voix des parents. Les
       paliers et leurs cadeaux sont ceux de la règle du Club (shared/club-pur
       au Trône) : on les change ensemble. Aucun prix : le Club est offert. */
    sectionsAvant: [
      {
        type: 'club-enfant',
        sur: 'Pour toi · Le Club des Petites Couronnes',
        titre: 'Ici, ta couronne grandit avec toi.',
        ligne: 'À la Maison, chaque enfant fait partie du Club des Petites Couronnes. C’est offert, et voici ce qui t’attend.',
        moments: [
          { icone: 'decouvre', titre: 'Je découvre', texte: 'La première fois, on ne touche pas à tes cheveux. Tu visites l’atelier, tu touches les peignes, tu choisis ton fauteuil. Et tu repars avec ton carnet.' },
          { icone: 'choisis', titre: 'Je choisis', texte: 'À chaque visite, c’est toi qui choisis : une histoire, une musique, ou le silence. Tu peux demander une pause quand tu veux.' },
          { icone: 'collectionne', titre: 'Je collectionne', texte: 'À chaque visite, un cauris de plus sur ton collier, et un tampon dans ton carnet.' },
          { icone: 'soin', titre: 'Je prends soin', texte: 'Le soir, ton bonnet. Deux fois par semaine, ta brume. Chaque geste, un autocollant.' },
          { icone: 'fete', titre: 'Je fête', texte: 'Chaque année, l’anniversaire de ta couronne : une photo, un diplôme, et une coiffure de fête si tu veux.' },
        ],
        collier: {
          titre: 'Ton collier de cauris',
          texte: 'Le jour de ta première visite, la Maison te donne un cordon. À chaque visite, tu y enfiles un cauris. Quand ton collier est plein, tu es une Petite Couronne.',
          paliers: [
            { cauris: 1, titre: 'Bienvenue', cadeau: 'Le cordon, le carnet et l’écusson du Club.' },
            { cauris: 3, titre: 'Le premier rang', cadeau: 'Un bonnet de nuit en satin, à ta taille.' },
            { cauris: 6, titre: 'La moitié du collier', cadeau: 'La trousse « Mon kit de couronne ».' },
            { cauris: 10, titre: 'Petite Couronne', cadeau: 'Le cauris d’or, le diplôme Petite Couronne et ta photo dans le carnet.' },
          ],
        },
        apres: [
          { titre: 'Ton carnet', texte: 'Le Carnet de la Petite Couronne : ton nom de couronne, que tu inventes toi-même, un tampon à chaque visite, ton rituel du soir avec un autocollant par geste, et les photos de ta couronne qui grandit.' },
          { titre: 'Ta fête de couronne', texte: 'Chaque année, l’anniversaire de ta Première Couronne : une photo pour ton carnet, un diplôme, et une coiffure de fête si tu veux.' },
        ],
      },
      {
        type: 'club-parents',
        sur: 'Pour tes parents',
        titre: 'Ce que vous pouvez attendre de la Maison.',
        promesses: [
          ['Douceur', "Une séance plus longue plutôt qu'un enfant qui a mal."],
          ['Sécurité', 'Un parent toujours présent.'],
          ['Patience', 'Une pause, une histoire, un moment.'],
          ['Hygiène', 'Comme pour les adultes, sans exception.'],
          ['Famille', 'Les rendez-vous peuvent se suivre.'],
        ],
        items: [
          { titre: 'La première visite, sans toucher', texte: 'Un échange avec vous d’abord : ses cheveux, son âge, son envie. Votre enfant découvre l’atelier et choisit son fauteuil ; on ne touche pas encore à ses cheveux. Il repart avec son carnet, son cordon et son premier cauris.' },
          { titre: 'De 3 à 15 ans', texte: 'Un enfant s’assied au fauteuil de la Maison à partir de 3 ans. Le Club l’accompagne jusqu’à 15 ans.' },
          {
            titre: 'Ce que la Maison propose',
            texte: 'Le Club est offert à chaque enfant ; il ne change rien aux soins.',
            liste: [
              'La Première Couronne et ses trois premières venues',
              'La retouche après la création',
              'La reprise des racines',
              'Le shampoing « Le Souffle »',
              'La sublimation et le renfort durable',
              'Le rituel complet',
            ],
          },
          { titre: 'Dans Ma Couronne', texte: 'Dans votre espace, la tête de votre enfant montre son collier : ses cauris, et le prochain palier. Sa prochaine visite y est aussi, avec son rappel la veille.' },
          { titre: 'Sa fête de couronne', texte: 'Chaque année, au jour de sa Première Couronne, la Maison vous écrit un mot. À sa visite suivante : une photo pour son carnet et son diplôme.' },
          { titre: 'Sa vie privée', texte: 'Jamais son prénom ni sa photo sur le site ou les réseaux sans votre accord écrit.' },
        ],
      },
    ],
    rassure: "Nous ne créons pas de locks sur un enfant sans en avoir parlé avec ses parents, et sans qu'il le souhaite lui-même.",
    faq: [
      ['À partir de quel âge ?', "Il n'y a pas d'âge fixe. Cela dépend de l'enfant, de ses cheveux et de son envie. Au fauteuil, la Maison accueille les enfants dès 3 ans."],
      ['Que proposez-vous ?', "Premières locks, entretien, reprise de racines, coiffures d'école ou de fête."],
      ['Combien coûte le Club ?', 'Rien. Il est offert à chaque enfant qui vient à la Maison ; les soins gardent leurs prix habituels.'],
      ['Mon enfant est déjà venu : ses visites comptent ?', 'Oui. Son collier part avec toutes ses visites à la Maison. S’il a déjà passé un palier, il reçoit le cadeau du plus haut à sa prochaine visite.'],
    ],
    jsonld: 'service',
    court: 'MND Kids',
  },
  /* LA PAGE ABONNEMENTS, REFAITE — 8 novembre 2026 (lot 5 de l'abonnement
     refait ; maquette `public/maquette-l-abonnement-refait.html`, « La page
     Abonnements du site », et « Ce que l'attention ne sera pas »). Quatre
     blocs, peu de mots, le ton de la Maison : ce que c'est, trois façons de
     venir (les noms des formules ouvertes, JAMAIS UN PRIX : « le prix dépend
     de la tête, il se lit dans Ma Couronne ou se dit de vive voix »), ce que
     reçoit une abonnée, un seul geste (« Voir ma formule » vers Ma Couronne,
     « En parler à la Maison » vers WhatsApp). Puis ce que l'attention ne
     sera pas. Aucune photo nouvelle : la photo d'avant, déjà au registre.
     « Une petite surprise à chaque fois » (Yéman). */
  {
    chemin: '/abonnements/',
    titre: "Abonnements d'entretien des locks · Maison MND",
    description: 'Découvrez les formules d’entretien des locks de la Maison MND à Cotonou : vos séances prêtes, votre place sur votre jour, une attention à chaque séance.',
    h1: 'Les abonnements : une cadence pour votre couronne',
    sur: 'Entre deux visites',
    besoin: 'entretien',
    sections: [
      {
        type: 'texte',
        sur: 'Ce que c’est',
        titre: 'Votre couronne a son rythme.',
        corps: 'Vos séances sont prêtes, à votre jour et à votre heure, et une attention vous attend à chacune.',
        image: 'cliente-14.jpg',
      },
      {
        type: 'facons',
        sur: 'Trois façons de venir',
        titre: 'Chaque lune, par carnet, ou après une création.',
        ligne: 'Sans prix sur cette page : le prix dépend de la tête. Il se lit dans Ma Couronne, ou se dit de vive voix à la Maison MND.',
        items: [
          { cle: 'lune', titre: 'Chaque lune', texte: 'Votre venue chaque lune, réglée lune par lune, sans engagement.' },
          { cle: 'carnet', titre: 'Par carnet', texte: 'Vos venues prises d’avance, la dernière offerte.' },
          { cle: 'creation', titre: 'Après une création', texte: 'Les premières venues d’une couronne qui vient de naître.' },
        ],
      },
      {
        type: 'grille',
        sur: 'Ce que reçoit une abonnée',
        items: [
          { titre: 'Ses séances au meilleur prix', texte: 'Les mêmes gestes, les mêmes mains : le prix d’une abonnée.' },
          { titre: 'Sa place sur son jour', texte: 'Votre jour, votre heure, gardés d’une séance à l’autre.' },
          { titre: 'Une attention à chaque séance', texte: 'Un présent et sa carte, remis au fauteuil dès votre arrivée. Dans Ma Couronne, le pli reste scellé jusque-là.' },
        ],
      },
      {
        type: 'grille',
        sur: 'Ce que l’attention ne sera pas',
        style: 'lignes',
        items: [
          { titre: 'Pas un jeu de hasard', texte: 'Chaque attention est choisie pour vous, à partir de ce que la Maison sait de votre couronne. Rien n’est tiré au sort.' },
          { titre: 'Pas des points', texte: 'Ni compteur à gagner, ni classement entre clientes.' },
          { titre: 'Pas une remise', texte: 'Jamais un montant sur la carte, et elle ne s’ajoute pas aux avantages de votre formule.' },
          { titre: 'Pas un message de plus', texte: 'Elle voyage avec les messages de votre rendez-vous. Aucune relance.' },
        ],
      },
      {
        type: 'appel',
        titre: 'Un seul geste',
        ligne: 'Vous avez Ma Couronne : votre formule vous y attend. Sinon, parlons-en.',
        boutons: [
          { texte: 'Voir ma formule', vers: 'soeur:couronne' },
          { texte: 'En parler à la Maison', vers: 'message:entretien:Bonjour Maison MND, je souhaite en savoir plus sur les formules d’entretien pour ma couronne.' },
        ],
      },
    ],
    jsonld: 'service',
    court: 'Abonnements',
  },
  {
    chemin: '/maison-mnd/',
    titre: 'La Maison MND, maison de famille pour les locks à Cotonou',
    description: "Découvrez la Maison MND à Cotonou, une maison de famille où l'on crée, répare et soigne les dreadlocks : ses gestes, sa méthode, son Académie.",
    h1: 'La Maison MND, à Cotonou',
    sur: 'Depuis 2010',
    besoin: 'inconnu',
    sections: [
      /* LA MAISON REVISITÉE — 27 septembre 2026 : « rajoute des sections
         notre histoire, notre objectif, notre univers » (Yéman). L'objectif
         dit ce que la Maison EST, l'histoire est celle des fondateurs, mot
         pour mot celle de leur page, l'univers montre les huit maisons, les
         marques défilent. Les quatre portes d'avant (Ma Couronne, le Trône…)
         se lisent désormais dans l'univers. */
      {
        type: 'texte',
        sur: 'La Maison',
        titre: 'Une maison de famille pour les locks. Depuis 2010, à Cotonou.',
        corps: "On ne vient pas ici pour une coiffure. On vient s'asseoir, déposer ce que l'on porte, et repartir avec sa couronne. Ce savoir-faire est né sur une terrasse d'Akpakpa. Il voyage aujourd'hui avec notre Académie et nos produits, sans jamais quitter ses racines.",
        image: 'regard.jpg',
      },
      {
        type: 'piliers',
        items: [
          { titre: "Regarder d'abord", ligne: "Un diagnostic avant tout geste. On ne resserre pas ce qu'on n'a pas vu." },
          { titre: 'Faire durer', ligne: "Des locks qu'on garde des années, pas des mois. C'est cela, le vrai luxe." },
          { titre: 'Transmettre', ligne: 'Une Académie, pour que la méthode voyage plus loin que nos mains.' },
        ],
      },
      {
        type: 'texte',
        sur: 'Notre histoire',
        titre: 'Nous avons commencé sur une terrasse.',
        corps: '<p>Nous n’étions pas deux entrepreneurs visionnaires. Nous étions deux jeunes amoureux de 26 ans qui cherchaient leur chemin. Les locks sont arrivées presque par hasard, et elles sont entrées dans notre vie comme on entre dans une maison : sans frapper très fort, et pour rester.</p><p>Nous avons commencé sur une terrasse, à Akpakpa. Nous avons perdu un enfant, et nous avons continué à travailler, une tête après l’autre, parce qu’on peut toujours faire quelque chose de ses mains. Dix ans plus tard, nous sommes revenus dans la maison où tout avait commencé.</p><p>Nous avons quatre garçons, tous en locks. De cette famille sont nés nos symboles : la Couronne, le Trône, la Maison. Aujourd’hui, les personnes qui viennent chez nous déposent ce qu’elles portent, et repartent avec leur couronne.</p>',
        image: 'fondateurs.jpg',
      },
      {
        type: 'citation',
        texte: 'Accroche-toi. Les beaux jours sont encore devant nous.',
        qui: 'Brice à Yéman, les soirs sans clients.',
      },
      /* « NOTRE UNIVERS » EST PARTI LE 30 SEPTEMBRE 2026 (« retire notre
         univers », Yéman) : la gamme des huit maisons ne se montre plus ici,
         comme elle avait quitté l'accueil le 27. Les marques défilent
         toujours, et le sur-titre de la page reste « L'univers MND ». */
      {
        type: 'marques',
        sur: 'Les marques que nous choisissons',
        titre: 'Ce que nous avons éprouvé sur nos propres couronnes.',
        ligne: "À la Maison, et bientôt à la Boutique MND, rien n'entre sans avoir été essayé sur des locks, longtemps.",
      },
      {
        type: 'citation',
        texte: 'Tout est relié. Ce que nous faisons à la Maison nourrit ce que nous enseignons. Une seule méthode, la même exigence.',
      },
      { type: 'confiance' },
      {
        type: 'appel',
        titre: "Vous êtes où aujourd'hui ?",
        ligne: 'Il existe un chemin pour vous. Nous commençons par vous écouter.',
        boutons: [
          { texte: 'Ma consultation', vers: '/consultation/' },
          { texte: 'Brice et Yéman', vers: '/brice-et-yeman/' },
          { texte: 'Notre histoire', vers: '/notre-histoire/' },
        ],
      },
      {
        type: 'texte',
        sur: 'La Maison',
        titre: 'Qui est la Maison MND',
        corps: PHRASE_DU_REGISTRE,
        cle: 'registre',
      },
    ],
    jsonld: 'maison',
    court: 'La Maison',
  },
  {
    chemin: '/brice-et-yeman/',
    titre: 'Brice et Yéman, fondateurs de la Maison MND',
    description: 'Rencontrez Brice et Yéman, les fondateurs de la Maison MND à Cotonou : leur parcours, leur méthode et leur regard sur le soin des dreadlocks afro.',
    h1: 'Brice et Yéman',
    sur: 'Derrière MND',
    besoin: 'inconnu',
    sections: [
      {
        type: 'texte',
        titre: 'Brice et Yéman Ahouansou',
        /* Le récit, en trois paragraphes (27 septembre 2026 au soir). */
        corps: '<p>Nous n’étions pas deux entrepreneurs visionnaires. Nous étions deux jeunes amoureux de 26 ans qui cherchaient leur chemin. Les locks sont arrivées presque par hasard, et elles sont entrées dans notre vie comme on entre dans une maison : sans frapper très fort, et pour rester.</p><p>Nous avons commencé sur une terrasse, à Akpakpa. Nous avons perdu un enfant, et nous avons continué à travailler, une tête après l’autre, parce qu’on peut toujours faire quelque chose de ses mains. Dix ans plus tard, nous sommes revenus dans la maison où tout avait commencé.</p><p>Nous avons quatre garçons, tous en locks. De cette famille sont nés nos symboles : la Couronne, le Trône, la Maison. Aujourd’hui, les personnes qui viennent chez nous déposent ce qu’elles portent, et repartent avec leur couronne.</p>',
        image: 'fondateurs.jpg',
      },
      {
        type: 'grille',
        sur: "Quatre manières d'être là",
        items: [
          { titre: 'Praticiens', texte: "Chaque jour, des couronnes passent entre nos mains. C'est là que tout commence." },
          { titre: 'Parents', texte: 'Quatre garçons, tous en locks. Notre première transmission.' },
          { titre: 'Formateurs', texte: 'Nous enseignons la méthode MND à celles et ceux qui veulent en faire leur métier.' },
          { titre: 'Accompagnateurs', texte: 'Nous restons présents après le geste : conseils, suivi, écoute.' },
        ],
      },
      {
        type: 'citation',
        texte: 'Accroche-toi. Les beaux jours sont encore devant nous.',
        qui: 'Brice à Yéman, les soirs sans clients.',
      },
      {
        type: 'appel',
        titre: 'Votre couronne commence ici.',
        ligne: 'Une création débute par une consultation. Rien d\'autre à décider aujourd\'hui.',
        boutons: [
          { texte: 'Réserver', vers: '/reserver/' },
          { texte: 'Lire notre histoire', vers: '/notre-histoire/' },
          { texte: 'Ma consultation', vers: '/consultation/' },
        ],
      },
    ],
    jsonld: 'maison',
    court: 'Brice et Yéman',
  },
  {
    /* NOTRE HISTOIRE — 30 septembre 2026. Le récit fondateur, écrit par
       Brice et Yéman (« Récit fondateur de Maison MND », douze chapitres),
       raccourci d’un quart à leur demande, sans une phrase réécrite : on a
       coupé, pas reformulé. Il se lit une fois, en une colonne. Les deux
       phrases mises en respiration sont les leurs. Il nomme Kolétan : c’est
       leur choix, et il ne vaut que pour cette page, jamais pour une
       publicité. */
    chemin: '/notre-histoire/',
    titre: 'Notre histoire · Brice, Yéman et la Maison MND',
    description: "Lisez le récit fondateur de la Maison MND : deux jeunes amoureux, une terrasse à Cotonou, un fils, Kolétan, et le retour à la maison d'Akpakpa.",
    /* LE RÉCIT EN RESPIRATIONS — 1er octobre 2026. « Une lecture fluide, ne même
       pas sentir que le texte est long » (Yéman). Une ouverture plein écran,
       puis le texte entier, mot pour mot, une ou deux phrases par bloc : ce
       qui vient est voilé, ce qui arrive à hauteur des yeux se révèle, et un
       fil cuivre en haut avance avec la lecture. Plus de numéros de chapitre. */
    h1: 'Nous avons commencé sur une terrasse.',
    sur: 'Notre histoire',
    /* « Refais la phrase » (Yéman, 1er octobre 2026) : « la vérité sur » sonnait comme une
       révélation, et « eux » parlait d'eux de loin dans un récit qui dit « nous ». */
    ligne: 'Brice et Yéman racontent, avec leurs mots.',
    ouverture: true,
    besoin: 'inconnu',
    sections: [
      {
        type: 'recit',
        signature: 'Brice et Yéman\nAkpakpa, Cotonou, depuis 2010',
        chapitres: [
          {
            id: 'avant', titre: 'Avant Maison MND',
            lignes: [
              'Nous n’étions pas deux entrepreneurs visionnaires.',
              'Nous étions deux jeunes amoureux de 26 ans qui cherchaient leur chemin.',
              'Nous avions des diplômes. Nous avions des rêves. Nous avions nos familles, et des enfants qui allaient arriver.',
              'Mais nous ne savions pas encore quelle vie nous voulions construire.',
              'Alors nous avons essayé. Puis essayé autre chose. Puis encore autre chose.',
              'Des petits commerces, des petits boulots, du travail aux côtés de nos parents. Nous ne comptons plus les tentatives, et ce n’est pas grave.',
              'Rien de tout cela n’était notre place.',
              'Mais pendant ce temps, sans que nous le sachions, quelque chose se construisait déjà.',
            ],
          },
          {
            id: 'rencontre', titre: 'La rencontre',
            lignes: [
              'Les locks sont arrivées presque par hasard.',
              'Nous ne les avons pas choisies comme on choisit un métier. Elles sont entrées dans notre vie comme on entre dans une maison\u00a0: sans frapper très fort, et pour rester.',
              'Au début, c’était simplement quelque chose que nous aimions faire.',
              'Prendre une tête entre nos mains. Prendre le temps. Voir quelqu’un se regarder autrement en partant.',
              'Nous ne savions pas encore que nous construisions une entreprise.',
              'Nous faisions quelque chose que nous aimions, et c’était déjà beaucoup.',
            ],
          },
          {
            id: 'terrasse', titre: 'La terrasse',
            lignes: [
              'Nous n’avons pas commencé dans une grande maison.',
              'Nous avons commencé sur une terrasse.',
              'Nous abordions les gens dans la rue. Nous distribuions des flyers. Nous comptions sur le bouche-à-oreille.',
              'Et nous passions presque quatre heures sur une tête pour 5\u00a0000 francs.',
              'Ce jour-là, nous avons ressenti tout en même temps\u00a0: la fierté, la joie, la peur, la surprise, l’espoir.',
              'Et une phrase qui tournait dans nos têtes\u00a0: quelqu’un est prêt à nous payer pour ce que nous savons faire avec nos mains.',
              'Nous n’effacerons jamais cette période.',
              'Ces 5\u00a0000 francs racontent plus de vérité sur nous que n’importe quel chiffre à venir.',
            ],
          },
          {
            id: 'koletan', titre: 'Kolétan Bright',
            lignes: [
              /* DANS LA JOIE — 22 octobre 2026. « Je veux l'inverse. Je veux une
                 version dans la joie » (Yéman) : son texte, mot pour mot, remplace
                 le chapitre ; rien de l'ancien n'est gardé (son choix). */
              'Notre fils Kolétan était calme et doux, joyeux.',
              'Il aimait les beaux moments et les belles choses, et il allait au bout de tout ce qu’il commençait.',
              'Son prénom veut dire l’abondance.',
              'En 2014, il nous a quittés.',
              'Dans cette épreuve, nous avons appris une chose simple : quand la vie nous éprouve, nous avons besoin que d’autres prennent soin de nous.',
              'C’est devenu la raison d’être de la Maison.',
              'Chaque personne qui entre chez nous doit se sentir au calme, aimée, comprise, précieuse.',
              { souffle: 'Kolétan, c’est mettre de la lumière dans les cœurs, sans condition et en abondance.' },
            ],
          },
          {
            id: 'mains', titre: 'Les mains',
            lignes: [
              'Nous avons continué à travailler. Une tête, puis une autre.',
              'Des locks abîmées que l’on nous demandait de réparer. Des cheveux fragiles que l’on nous demandait de préserver.',
              'Des personnes qui arrivaient fatiguées et repartaient un peu plus légères.',
              'Nous avons appris à réparer. Nous avons appris à prendre soin, comme Kolé nous l’avait appris\u00a0: avec une attention particulière, sans condition.',
              'Et sans le dire, en réparant les locks des autres, nous avons commencé à nous reconstruire.',
            ],
          },
          {
            id: 'annees-difficiles', titre: 'Les années difficiles',
            lignes: [
              'Les années qui ont suivi ont été longues.',
              'Trois choses les ont rendues difficiles\u00a0: le regard des autres, les journées vides, et le doute qui venait avec.',
              'Le regard des autres, d’abord. Nous étions diplômés. Autour de nous, des amis prenaient de grands postes. Nous, nous étions penchés sur des locks.',
              'Et les gens nous le disaient\u00a0: «\u00a0Vous allez continuer jusqu’à quand\u00a0? Faites autre chose. Vous devez vous occuper de vos garçons. Avec les locks, vous n’y arriverez jamais.\u00a0»',
              'Alors parfois, nous avons eu honte. Pas de nous aimer, pas de notre famille. Honte de ne pas ressembler à ce que la société attendait de nous.',
              'Les journées vides, ensuite. Il y a eu des jours sans clients.',
              'Des jours où l’on attend, où l’on range, où l’on recompte, et où l’on rentre avec la même question qu’au matin\u00a0: est-ce que ça vaut la peine de continuer\u00a0?',
              'Le doute, enfin. Il ne venait pas d’un coup. Il s’installait, un jour sans client après l’autre, une remarque après l’autre.',
              'Nous aurions pu écouter.',
              'Nous avons continué. Pas parce que nous savions que nous allions réussir. Parce que nous n’avions pas encore fini de croire.',
            ],
          },
          {
            id: 'amour', titre: 'L’amour',
            lignes: [
              'Si l’on nous demande ce qui nous a sauvés, la réponse tient en un mot.',
              'Pas le travail. Pas le courage. L’amour.',
              'Il y a eu des soirs où Yéman voulait tout arrêter. Poser les peignes, fermer la porte, faire enfin «\u00a0autre chose\u00a0» comme tout le monde le conseillait.',
              'Et chaque fois, Brice était là. Il ne discutait pas. Il ne faisait pas de grands discours.',
              { souffle: 'Il disait simplement\u00a0: «\u00a0Accroche-toi. Les beaux jours sont encore devant nous.\u00a0»' },
              'Et il y croyait. Sur une terrasse, avec 5\u00a0000 francs en poche, il parlait déjà d’une Maison MND internationale. Des défilés. Des galas. Des foires. Une académie.',
              'Il voyait le royaume avant même que la maison soit construite.',
              'On aurait pu le prendre pour un rêveur. C’était un homme qui refusait de laisser sa femme perdre espoir.',
              'Yéman, elle, donnait ce que Brice ne savait pas donner. Le rire. La chaleur. La conversation qui détend les épaules.',
              'Cette façon de mettre les gens à l’aise dès qu’ils passent la porte, jusqu’à ce qu’ils oublient qu’ils sont chez un coiffeur et se sentent chez quelqu’un.',
              'Brice regardait l’horizon. Yéman faisait en sorte que les gens se sentent chez eux.',
              'L’un croyait quand l’autre n’y croyait plus. L’autre créait le lien que le premier ne savait pas créer.',
              'C’est cela, notre amour\u00a0: pas deux personnes qui se ressemblent, mais deux personnes qui se complètent.',
              'Et c’est de cet amour-là, avant tout le reste, que Maison MND est née.',
            ],
          },
          {
            id: 'pardon', titre: 'Le pardon',
            lignes: [
              'Mais l’amour ne suffit pas toujours à tout porter.',
              'Il y a des poids qu’il faut d’abord apprendre à poser.',
              'Le deuil de Kolétan n’a pas duré quelques mois. Il a duré presque dix ans.',
              'Et dans ces dix années, il n’y avait pas que de la tristesse. Il y avait aussi de la colère.',
              'Ce jour-là, Brice était responsable. Yéman n’était pas là.',
              'Il a fallu vivre avec cette réalité, chacun de son côté d’abord, sans savoir comment la partager.',
              'Le pardon ne s’est pas décidé un matin. Il s’est appris.',
              'Une journée après l’autre, une tête coiffée après l’autre, un silence après l’autre. Jusqu’au jour où la colère a fini par céder la place à quelque chose de plus grand.',
              'C’est dans ces années-là que nous avons compris ce que Kolétan nous avait laissé\u00a0: tous les jours étaient le moment.',
              'Le moment d’aimer. Le moment de pardonner. Le moment de dire je t’aime, parce qu’on ne sait jamais si l’on aura demain pour le dire.',
              'Et nous avons compris autre chose. Dans l’épreuve, on a besoin de l’attention des autres. On a besoin que quelqu’un prenne soin de nous.',
              'Ceux qui l’ont fait pour nous, nous ne les avons pas oubliés. Et nous avons voulu, à notre tour, être ces personnes-là pour d’autres.',
              'Nous n’avons jamais lâché. Nous n’avons jamais cessé de croire en lui, ni en nous.',
              'Et quand nous avons enfin été prêts, nous avons fait ce que nous n’avions pas osé faire depuis dix ans.',
            ],
          },
          {
            id: 'retour', titre: 'Le retour à la maison',
            lignes: [
              'Nous sommes revenus.',
              'Après Kolétan, nous avions quitté la maison. Chaque pièce portait un souvenir, et nous n’avions pas la force de les regarder en face.',
              'Alors nous sommes partis, comme on s’éloigne d’une blessure pour ne plus la sentir.',
              'Dix ans plus tard, nous avons poussé la même porte.',
              'La maison n’avait pas changé. Nous, oui.',
              'Nous n’étions plus deux jeunes qui fuyaient. Nous étions deux parents, deux artisans, un couple qui avait appris à rester.',
              'Revenir, ce n’était pas oublier. C’était accepter que tout ait commencé là\u00a0: notre couple, nos enfants, la terrasse, les premières locks, le deuil, la reconstruction.',
              'C’était dire à cette maison qu’elle n’était pas seulement le lieu où nous avions perdu, mais aussi le lieu où nous avions aimé.',
              'Et c’est à ce moment-là, en rentrant chez nous, que Maison MND a cessé d’être le rêve de Brice pour devenir le nôtre.',
              'Une maison où l’on mettrait de la lumière dans les cœurs, comme Kolé l’avait fait dans le nôtre.',
            ],
          },
          {
            id: 'quatre-k', titre: 'Les quatre K',
            lignes: [
              'Une maison, ce sont d’abord ceux qui l’habitent. Chez nous, ce sont quatre garçons.',
              'Quatre fils, et une même lettre pour ouvrir chacun de leurs prénoms. Nous les voyons grandir.',
              'Et il y a Kolétan, qui portait ce K lui aussi, et qui grandit autrement\u00a0: dans nos mémoires et dans nos gestes.',
              'Les quatre K, c’est notre famille telle qu’elle est aujourd’hui, et Kolétan y a toujours sa place.',
              'Les locks que Kolétan portait, ses frères les portent encore. C’est notre première transmission, avant même la première cliente.',
              'Et depuis, chaque tête que nous coiffons reçoit un peu de cette histoire, sans que nous ayons besoin de la raconter.',
              'De cette famille sont nés nos symboles.',
              'La Couronne, parce que les locks ne sont pas une coiffure mais ce que l’on porte sur la tête avec dignité.',
              'Le Trône, parce que la personne qui s’assoit chez nous mérite qu’on lui donne du temps et de l’attention.',
              'Et la Maison, parce que tout est parti de là, et que tout y revient.',
              'Ces symboles ne sont pas un logo dessiné dans un bureau. Ce sont nos enfants, notre métier et notre foyer, réunis dans un même nom.',
            ],
          },
          {
            id: 'maison-mnd', titre: 'Maison MND',
            lignes: [
              'Alors nous avons construit une maison pour chacun de nous.',
              'Pas une adresse\u00a0: un endroit où l’on peut déposer ce que l’on porte.',
              'Les personnes qui viennent chez nous arrivent souvent chargées. Des soucis, de la fatigue, une douleur qu’elles ne nomment pas.',
              'Elles laissent tout cela dehors. Elles s’assoient.',
              'Nous prenons leur tête entre nos mains, nous prenons le temps, nous parlons ou nous nous taisons. Et elles repartent avec quelque chose de différent.',
              'Nous savons ce que c’est, porter quelque chose de lourd. Nous savons aussi ce que ça fait, quand quelqu’un prend soin de vous à ce moment-là.',
              'C’est pour cela que cette maison existe.',
              'Chaque moment passé ici doit réveiller en elle ce sentiment d’être bien, d’être attendue, d’être à sa place.',
              'Pas pour prouver quelque chose à ceux qui nous regardaient de haut. Pas même pour montrer que nous avons réussi.',
              'Pour faire ce que Kolétan nous a appris\u00a0: mettre de la lumière dans les cœurs, sans condition, et en abondance.',
              'Elle existe parce qu’après tout ce chemin, nous avons quelque chose à donner.',
              'De l’amour. Du respect. Du pardon. De la beauté. De l’attention.',
              'Et une manière de dire à quelqu’un, sans un mot, en prenant soin de sa couronne\u00a0: tu es précieux, tu peux encore te retrouver.',
              'Deux personnes qui pensaient devoir avoir honte d’être devenues coiffeurs ont fini par comprendre qu’elles avaient simplement trouvé ce qu’elles étaient venues faire au monde.',
              'Aujourd’hui, nous regardons notre parcours sans honte. Avant les défilés, avant l’international, c’est cela, notre premier succès.',
            ],
          },
          {
            id: 'futur', titre: 'Le futur',
            lignes: [
              'Brice avait raison. Les beaux jours étaient devant nous.',
              'Ce qu’il voyait depuis la terrasse, avec 5\u00a0000 francs en poche, nous le construisons aujourd’hui\u00a0: une maison qui forme, qui transmet, et qui porte les locks du Bénin vers le monde.',
              'Les défilés, les galas, l’académie ne sont plus des rêves que l’on se raconte pour tenir. Ce sont des étapes, et nous les prenons une par une.',
              'Mais nous ne partirons pas.',
              'Nos racines sont ici\u00a0: au Bénin, dans la langue fon, dans une famille de quatre garçons, dans une maison d’Akpakpa où tout a commencé.',
              'Aller vers le monde sans quitter ses racines, c’est exactement ce qu’une lock sait faire.',
              'Certaines histoires commencent par un rêve. La nôtre a commencé par l’amour, a traversé l’épreuve, et a choisi de devenir une maison.',
              'Un endroit qui met de la lumière dans les cœurs, sans condition, et en abondance.',
              'Elle ne s’arrête pas ici. Elle continue dans nos garçons, dans nos mains, et dans chaque personne qui repart de chez nous un peu plus légère.',
              'Tant qu’il y aura une tête à coiffer et un cœur à éclairer, Maison MND restera ouverte.',
              { fin: 'Ce qu’un enfant nous a donné, nous vous le partageons aujourd’hui.\nVous êtes précieux. Vous êtes attendus. Entrez.' },
            ],
          },
        ],
      },
      /* CE QUE LE RÉCIT PORTE — 30 septembre 2026. Si la Maison est l’endroit
         où l’on dépose ce que l’on porte, chaque offre en découle. Seules les
         offres qui EXISTENT sont ici ; le Moment attend son forfait au Trône
         (sa page est écrite, en attente), la Couronne à domicile et la Cour
         sont là depuis le 30 septembre au soir. */
      {
        type: 'grille',
        sur: 'Ce que le récit porte',
        titre: 'Chaque offre est une façon de prendre soin, de transformer ou de transmettre.',
        items: [
          { titre: 'La consultation', texte: 'On commence par regarder. C’est la porte d’entrée de tout, et le seul endroit où l’on dit non.', vers: '/consultation/' },
          { titre: 'La réparation', texte: 'Le chapitre des mains. Des locks abîmées que l’on répare, comme nous nous sommes réparés.', vers: '/reparation-locks/' },
          { titre: 'La Première Couronne', texte: 'Une couronne qu’on porte des années. Elle commence par une consultation, jamais par un geste.', vers: '/premiere-couronne/' },
          { titre: 'L’entretien et les soins', texte: 'Revenir. Toutes les cinq semaines, la place est là, et la Maison vous attend.', vers: '/entretien-locks/' },
          { titre: 'MND Kids', texte: 'Les quatre K. Ce n’est pas une ligne de plus : c’est la plus légitime de toutes.', vers: '/mnd-kids/' },
          { titre: 'Offrir la Maison', texte: 'Offrir un moment à quelqu’un qui porte trop.', vers: '/offrir/' },
          { titre: 'Parrainer', texte: 'On ne parraine pas un client. On ramène quelqu’un chez soi.', vers: '/parrainage/' },
          { titre: 'L’Académie', texte: 'La transmission. Former celles et ceux qui feront ce métier sans avoir honte.', vers: '/formations/' },
          { titre: 'La Couronne à domicile', texte: 'Quand c’est la Maison qui vient. Les mêmes mains, chez vous.', vers: '/couronne-a-domicile/' },
          { titre: 'La Cour MND', texte: 'La maison, agrandie. Ce qui vient, sans date, et l’on vous prévient.', vers: '/la-cour/' },
        ],
      },
      {
        type: 'appel',
        titre: 'Venez déposer ce que vous portez.',
        ligne: 'Une couronne, une réparation, un soin. On prend le temps.',
        sombre: true,
        boutons: [
          { texte: 'Réserver', vers: '/reserver/' },
          { texte: 'Brice et Yéman', vers: '/brice-et-yeman/' },
        ],
      },
    ],
    jsonld: 'maison',
    court: 'Notre histoire',
  },
  /* LES TROIS OFFRES QUI SORTENT DU RÉCIT — 30 septembre 2026, tranchées au
     sélecteur par Yéman. Le Moment attend son forfait au catalogue du Trône
     (Vente → Catalogue → Combinaisons officielles → nouveau forfait, trois
     lignes : le lavage, les racines, le soin, remise 0 % : la somme des
     gestes) ; le jour où il existe, on efface `enAttente` et la page paraît. */
  {
    chemin: '/le-moment/',
    titre: 'Le Moment · deux heures pour votre couronne · Maison MND',
    description: 'Réservez le Moment à la Maison MND, Cotonou : le lavage, la reprise des racines, le soin, et le temps qu’il faut entre chaque geste. Sans consultation.',
    h1: 'Le Moment : deux heures pour votre couronne, et pour vous.',
    sur: 'Je veux que le temps s’arrête',
    ligne: 'On ne vient pas ici pour une coiffure. On vient s’asseoir, déposer ce que l’on porte, et repartir avec sa couronne. Le Moment, c’est ce rendez-vous-là, en entier.',
    image: 'regard.jpg',
    besoin: 'entretien',
    cta: { texte: 'Réserver mon Moment', note: 'Se réserve directement, sans consultation. Une personne à la fois.' },
    geste: 'Le Moment réunit trois gestes de la Maison : <b>KLƆKLƆ™</b> le lavage, <b>SÍNSIN™</b> les racines, <b>DÀNDÀN™</b> le soin. Il coûte ce que coûtent ses gestes, au calibre de votre couronne. Le temps est offert.',
    temps: true,
    pas: {
      sur: 'Ce que nous faisons',
      titre: 'Cinq temps, sans horloge',
      liste: true,
      items: [
        ['Le portail', 'On vous attend, par votre prénom. Vous déposez ce que vous portez.'],
        ['Le lavage · KLƆKLƆ™', 'La tête se pose, les mains prennent le relais.'],
        ['Les racines · SÍNSIN™', 'Racine par racine, sans hâte. On parle, ou on se tait.'],
        ['Le soin · DÀNDÀN™', 'L’hydratation, ou ce que votre couronne demande ce jour-là.'],
        ['Le miroir', 'On regarde ensemble. Le prochain rendez-vous se pose avant de partir.'],
      ],
    },
    rassure: 'Si vous ne voulez que la reprise des racines, l’entretien classique reste là. Le Moment est pour les jours où il faut tout.',
    faq: [
      ['Est-ce un entretien ?', 'C’est un entretien complet, avec le soin, et sans horloge.'],
      ['Faut-il une consultation ?', 'Non. Le Moment se réserve directement. Si vos locks vous inquiètent, commencez par une consultation Réparation.'],
      ['Peut-on l’offrir ?', 'Oui. La carte cadeau de la Maison porte le Moment : offrir un moment à quelqu’un qui porte trop.'],
    ],
    jsonld: 'service',
    court: 'Le Moment',
    enAttente: 'le forfait « Le Moment » n’existe pas encore au catalogue du Trône',
  },
  {
    chemin: '/couronne-a-domicile/',
    titre: 'La Couronne à domicile · la Maison MND vient chez vous',
    description: 'Demandez la Couronne à domicile à Cotonou : un entretien ou un soin de la Maison MND chez vous, avec les mêmes mains, les mêmes outils et la même hygiène.',
    h1: 'La Couronne à domicile : quand c’est la Maison qui vient.',
    sur: 'Je préfère que la Maison vienne',
    ligne: 'Une naissance, un deuil, une convalescence, ou simplement un jour où sortir est de trop. La Maison vient à vous, avec ce qu’il faut, et le même soin.',
    image: 'hero.jpg',
    besoin: 'entretien',
    cta: { texte: 'Demander la Maison chez moi', note: 'Une demande sur WhatsApp, un rappel de la Maison, et l’on fixe le jour ensemble.', vers: 'message:entretien:Bonjour MND, j’aimerais la Couronne à domicile. Voici mon quartier et le geste que je souhaite :' },
    geste: 'Le geste est au prix de la Maison. Le déplacement s’ajoute, et son montant vous est dit <b>avant</b> de confirmer, jamais après.',
    pas: {
      sur: 'Comment cela se passe',
      titre: 'Cinq pas',
      items: [
        ['La demande', 'Vous dites où vous êtes et ce que vous souhaitez. Sans justificatif.'],
        ['Le rappel', 'La Maison vous rappelle, dit le déplacement, et fixe le jour avec vous.'],
        ['Chez vous', 'Une chaise, un point d’eau, une prise. La Maison apporte le reste : outils désinfectés, linge propre, produits.'],
        ['Le geste', 'Un entretien ou un soin. Une création ou une réparation demandent l’atelier.'],
        ['Le suivi', 'Le prochain rendez-vous se pose avant de partir, chez vous ou à la Maison.'],
      ],
    },
    rassure: 'Si vous pouvez venir, la Maison vous attend : c’est là que le temps s’arrête. Si vous ne pouvez pas, elle vient.',
    faq: [
      ['Qui vient ?', 'Une main de la Maison, formée à la méthode MND, avec les mêmes outils et la même hygiène qu’à Akpakpa.'],
      ['Jusqu’où venez-vous ?', 'Cotonou et ses environs. Dites votre quartier dans la demande : la Maison vous répond avec le déplacement.'],
      ['Puis-je demander une création à domicile ?', 'Non. Une création et une réparation demandent l’atelier, ses outils et son temps. Elles commencent par une consultation à la Maison.'],
    ],
    jsonld: 'service',
    court: 'À domicile',
  },
  {
    chemin: '/la-cour/',
    titre: 'La Cour MND, la maison agrandie · Maison MND',
    description: 'Découvrez ce que prépare la Maison MND à Cotonou : la Cour, un seul lieu pour prendre soin, apprendre et trouver ce que la Maison met sur les têtes. Soyez prévenue.',
    h1: 'La Cour MND : la maison, agrandie.',
    sur: 'Ce qui vient',
    ligne: 'Tout est parti d’une terrasse à Akpakpa, et tout y revient. La Cour est la suite de cette maison : un seul lieu où l’on prend soin, où l’on apprend, où l’on trouve ce que la Maison met sur les têtes.',
    besoin: 'inconnu',
    sections: [
      {
        type: 'pas',
        sur: 'Ce qu’on y trouvera',
        titre: 'Une cour, quatre portes',
        liste: true,
        items: [
          ['La Maison', 'Les fauteuils, le portail, le temps qui s’arrête.'],
          ['L’Académie', 'Les formations, dans le lieu même où la méthode est née.'],
          ['La Boutique', 'Les produits que la Maison met vraiment sur les têtes. Peu de références.'],
          ['La Cour', 'Des plantes, des livres, un banc. L’endroit où l’on attend sans attendre.'],
        ],
      },
      {
        type: 'texte',
        corps: 'La Cour n’a pas encore de date, et la Maison ne promet que ce qu’elle fait. Elle vous écrira le jour où la Cour ouvre, et rien d’autre.',
      },
      {
        type: 'appel',
        titre: 'Être prévenue à l’ouverture.',
        ligne: 'Un message, et la Maison garde votre prénom pour ce jour-là.',
        boutons: [
          { texte: 'Prévenez-moi', vers: 'message:inconnu:Bonjour MND, prévenez-moi à l’ouverture de la Cour.' },
          { texte: 'Lire notre histoire', vers: '/notre-histoire/' },
        ],
      },
    ],
    jsonld: 'aucun',
    court: 'La Cour',
  },
  {
    chemin: '/formations/',
    titre: 'Formation dreadlocks au Bénin · Maison MND',
    description: "Apprenez le métier de locticienne au Bénin à l'Académie de la Maison MND : parcours pour débutantes et professionnelles, gestes de la Maison, certificat.",
    h1: 'Les formations : apprendre les gestes de la Maison',
    sur: 'Je veux apprendre le métier',
    ligne: "La méthode, les gestes et la tenue d'une maison, transmis par celles et ceux qui les pratiquent chaque jour.",
    image: 'brice.jpg',
    besoin: 'formation',
    /* LA PAGE CONDUIT, ELLE NE CÈDE PAS SA PLACE — 18 septembre 2026.
       « Est-ce que je peux ouvrir l'adresse de la page de formation que nous
       avons construite » (Yéman), en parlant du site Académie. Arbitrage
       rendu au sélecteur : la carte des quatre portes continue de mener ICI,
       et c'est cette page qui conduit à l'Académie. On garde ainsi la page
       indexée et sa fiche de cours déclarée à Google, et la visiteuse lit ce
       que la Maison forme avant d'aller s'inscrire. */
    cta: { texte: 'Voir le programme et s’inscrire', note: 'Le programme et l’inscription vous attendent à l’Académie ; une session s’ouvre quand le groupe est constitué.', vers: 'soeur:academie' },
    geste: 'Trois paliers : <b>Fondation</b>, <b>Élévation</b>, <b>Souveraineté</b>.',
    pas: {
      sur: 'Les portes',
      titre: 'Trois entrées',
      liste: true,
      items: [
        ['Débutante', 'Apprendre proprement, du premier geste.'],
        ['Professionnelle', 'Se spécialiser, structurer son activité.'],
        ['Certifiante', 'Le référentiel MND, reconnu par la Maison.'],
      ],
    },
    rassure: 'Nous ne voulons pas seulement faire pour vous. Nous voulons aussi transmettre.',
    faq: [
      ['Puis-je me former sans expérience ?', "Oui. Un parcours s'adresse à celles et ceux qui débutent."],
      ['Je suis déjà coiffeuse. Est-ce pour moi ?', 'Oui. Des parcours courts vous spécialisent selon la méthode MND.'],
      ["Comment se passe l'inscription ?", "Une demande, un rappel de la Maison, puis un entretien d'admission."],
    ],
    jsonld: 'course',
    court: 'Formations',
  },
  {
    chemin: '/journal/',
    titre: 'Le Journal des locks · Maison MND',
    description: 'Lisez les conseils de la Maison MND pour commencer, entretenir, laver, hydrater et réparer vos dreadlocks. Des réponses simples, écrites depuis Cotonou.',
    h1: 'Le Journal',
    sur: 'Le Journal MND',
    ligne: 'Comprendre sa couronne, un conseil à la fois.',
    besoin: 'inconnu',
    sections: [],
    jsonld: 'aucun',
    court: 'Journal',
  },
  {
    chemin: '/faq/',
    titre: 'Questions fréquentes sur les dreadlocks · Maison MND',
    description: 'Trouvez les réponses aux questions posées à la Maison MND : commencer des locks, les laver, les entretenir, les réparer, les enfants, les rendez-vous.',
    h1: "Les questions que l'on nous pose",
    sur: 'Vos questions, nos réponses',
    besoin: 'inconnu',
    sections: [
      {
        type: 'faq',
        items: [
          ['Mes locks ont été créées ailleurs. Puis-je venir chez MND ?', 'Oui, bienvenue quand même. Pour un entretien, réservez directement ; si quelque chose vous inquiète, commencez par une consultation Réparation.'],
          ["J'ai les cheveux fins. Puis-je avoir des locks ?", "Cela dépend de vos cheveux, pas d'une règle générale. La consultation sert justement à voir ce qui est possible et quelle méthode convient."],
          ['À partir de quel âge un enfant peut-il avoir des locks ?', "Il n'y a pas d'âge fixe : cela dépend de l'enfant, de ses cheveux et de son envie. Nous en parlons d'abord avec vous, et l'enfant reste libre de dire non."],
          ['Combien de temps dure une création ?', 'Quelques heures ou une journée entière, selon la méthode, la longueur et la densité de vos cheveux. Vous connaîtrez la durée prévue avec votre devis.'],
          ['Pourquoi certains prix sont-ils sur devis ?', 'Parce que deux couronnes ne demandent jamais la même chose : une création ou une réparation se chiffre après la consultation, par écrit, avant toute intervention. Un entretien ou un soin se réserve au prix de la carte, visible au moment de réserver.'],
          ["Comment se passe l'hygiène à la Maison ?", 'Outils désinfectés entre chaque personne, linge propre pour chacune, espace nettoyé chaque jour. Nous en parlons volontiers si vous avez des questions.'],
          ['Quelle méthode utilisez-vous ?', "La méthode MND suit quatre temps : Purifier, Nourrir, Sceller, Couronner. Chaque geste porte un nom en fon : VÈKPÈ™ la création, SÍNSIN™ le resserrage, FÍNFÍN™ la restauration, YÈKPÈ™ la couleur végétale, GBÀTÀ™ le défaisage, DÀNDÀN™ l'hydratation, KLƆKLƆ™ le lavage."],
          ['La consultation est-elle obligatoire ?', 'Pour une création ou une réparation, oui : nous ne faisons pas de geste important sans avoir regardé. Pour un entretien simple, non, vous réservez directement.'],
          ['Que se passe-t-il si je dois annuler ?', 'Prévenez-nous au moins 24 heures avant, sur WhatsApp ou par téléphone, et nous déplaçons votre rendez-vous sans frais. Passé ce délai, un acompte déjà versé reste à la Maison.'],
          ['À quelle fréquence entretenir mes locks ?', "Votre couronne a son propre rythme, selon vos cheveux, votre quotidien et l'âge de vos locks. Nous vous conseillons la fréquence qui lui convient après l'avoir vue."],
          ['Proposez-vous la coloration végétale ?', "Oui, avec YÈKPÈ™, notre couleur végétale, qui demande une couronne saine. Parlez-en lors d'un entretien ou d'une consultation."],
          ['Puis-je me former chez MND ?', "Oui : l'Académie MND s'adresse à celles et ceux qui débutent comme aux professionnels qui veulent se spécialiser. Écrivez-nous pour connaître les prochaines sessions."],
        ],
      },
      {
        type: 'appel',
        titre: 'Vous hésitez encore ?',
        ligne: 'Écrivez-nous, nous vous répondons simplement.',
        boutons: [
          { texte: 'Ma consultation', vers: '/consultation/' },
          { texte: 'Parler à MND sur WhatsApp', vers: 'whatsapp:inconnu' },
        ],
      },
    ],
    jsonld: 'faq',
    court: 'Vos questions',
  },
  {
    chemin: '/contact/',
    titre: 'Contacter la Maison MND à Cotonou',
    description: 'Écrivez à la Maison MND à Cotonou par WhatsApp ou en demandant un rappel, et préparez votre visite : où nous trouver, quand venir, comment réserver.',
    h1: 'Nous écrire, nous trouver',
    ligne: 'La Maison vous reçoit à Cotonou. Écrivez sur WhatsApp, appelez, ou venez nous voir pendant les heures d’ouverture.',
    sur: 'Contact',
    besoin: 'inconnu',
    /* TROIS CARTES AVANT TOUT LE RESTE — 21 septembre 2026. La page posait
       deux fois le surtitre « Contact », n'offrait rien de cliquable, et
       taisait ses horaires : le numéro, l'adresse et le courriel dormaient au
       milieu du paragraphe du registre du commerce. L'îlot `joindre` répond
       aux trois questions qu'on vient poser ici, et le générateur le place
       AVANT les sections, juste sous le titre. */
    ilot: 'joindre',
    sections: [
      /* L'APPEL PASSE AVANT LE REGISTRE. Qui arrive ici veut joindre la
         Maison, pas lire son immatriculation : les trois cartes répondent,
         cette bande propose l'heure, et le registre ferme la marche. */
      {
        type: 'appel',
        titre: 'Vous savez déjà ce que vous voulez ?',
        ligne: 'Choisissez votre heure en ligne, sans nous écrire. Vous recevez la confirmation sur WhatsApp.',
        boutons: [
          { texte: 'Prendre rendez-vous', vers: '/reserver/' },
          { texte: 'Parler à MND sur WhatsApp', vers: 'whatsapp:inconnu' },
        ],
      },
      /* QUI SIGNE LA MAISON — 21 septembre 2026. « Maison MND » est le nom
         commercial, « ACIA 1 » le nom au registre : rien ne le disait hors des
         mentions légales, et Meta a refusé deux fois le nom affiché de WhatsApp
         faute de le trouver sur le site. Il se lit désormais là où l'on cherche
         une maison, sa page de contact et sa page de présentation. Le texte vient
         de `COMMUN.editeur`, jamais recopié à la main.

         10 OCTOBRE 2026 : la Maison a son propre registre (RCCM et IFU à son
         nom, sans nom de personne). Le paragraphe dit désormais CE registre ;
         la fiche Business de Meta, qui dit encore ACIA 1, est à mettre au même
         nom, sinon l'examen bute sur un désaccord.

         IL A DESCENDU LA PAGE LE 21 AU SOIR, sans rien perdre de sa lettre :
         il prouve la Maison à Meta et à Google, il ne renseigne pas la
         cliente, et il occupait la place des heures d'ouverture. */
      {
        type: 'texte',
        sur: 'La Maison',
        titre: 'Qui signe ce site',
        corps: PHRASE_DU_REGISTRE,
        cle: 'registre',
      },
    ],
    jsonld: 'maison',
    court: 'Contact',
  },
  {
    /* LES OFFRES DE SAISON — 18 septembre 2026. Une page à deux onglets,
       l'offre en cours et celles qui viennent. Elle ne porte aucun chiffre
       en dur : tout vient de `mnd_offers`, et seules les offres que la Maison
       a activées la remplissent. */
    chemin: '/les-offres/',
    titre: 'Les offres du moment · Maison MND',
    description: 'Les offres de la Maison MND à Cotonou : l’offre en cours et celles qui arrivent, sur les soins, la couleur, les lavages et les reprises de racines.',
    h1: 'Les offres de la Maison',
    sur: 'Les offres',
    besoin: 'inconnu',
    ilot: 'offres',
    sections: [
      {
        type: 'texte',
        corps: 'La Maison marque les saisons. Voici ce qui court en ce moment, et ce qui vient.',
      },
    ],
    jsonld: 'aucun',
    court: 'Les offres',
  },
  /* LA BOUTIQUE DE LA MAISON — 22 octobre 2026, maquette validée
     (https://claude.ai/artifact/8dE2BEatDd94pn2CfWZRaP). La page porte un
     îlot et rien d'autre : les articles, leurs prix et leur stock se lisent à
     l'exécution, dans le catalogue du Trône. Avant l'ouverture, l'îlot renvoie
     à l'accueil ; le texte écrit ici ne dit donc rien de ce qui s'y vend. */
  {
    chemin: '/boutique/',
    titre: 'La Boutique · Maison MND',
    description: 'Retrouvez les soins que la Maison MND met sur les locks, et ses t-shirts : à retirer à la Maison, ou livrés dans Cotonou.',
    h1: 'La Boutique',
    sur: 'Maison MND',
    ligne: 'Ce que la Maison met sur les têtes, et ce qu’elle porte.',
    court: 'La Boutique',
    ilot: 'boutique',
    /* La toile ivoire de la Maison : les flacons et les t-shirts y ont été dessinés. */
    ton: 'maison',
    sections: [],
    jsonld: 'aucun',
    horsDesMoteurs: 'La Boutique ouvre à la date posée au Trône. Effacer ce champ à la publication qui suit l’ouverture, pour la rendre aux moteurs et au plan du site.',
  },
  /* OFFRIR — 27 septembre 2026, maquette validée. La carte cadeau : trois
     modèles sur les motifs de la Maison, un geste ou un montant, et la
     commande qui arrive au Trône comme une demande. Aucun montant n'est
     suggéré, la voix du site n'écrit pas de prix.
     RÉGLÉE EN LIGNE depuis le 2 octobre 2026 (maquette « La carte cadeau en
     ligne ») : un MONTANT se règle par KkiaPay et la carte s'affiche avec son
     code ; un geste se règle avec la Maison. Le texte dit les deux portes. */
  {
    chemin: '/offrir/',
    titre: 'Carte cadeau · Offrir la Maison MND',
    description: 'Offrez un geste de la Maison MND ou un montant de votre choix : la carte cadeau se réserve sur toute prestation, pendant douze mois, à Cotonou.',
    h1: 'Offrez une couronne.',
    sur: 'La carte cadeau',
    ligne: 'Un geste de la Maison, ou un montant de votre choix, remis à qui vous voulez. La personne réserve quand elle veut, sur toute prestation, pendant douze mois.',
    besoin: 'inconnu',
    ilot: 'offrir',
    sections: [
      {
        type: 'pas',
        sur: 'Comment ça se passe',
        titre: 'Trois pas, et la carte arrive.',
        items: [
          ['Vous choisissez', 'Un geste (un entretien, un soin, une Première Couronne) ou un montant. Un prénom, un mot.'],
          ['Vous réglez', 'Un montant se règle tout de suite, par Mobile Money, Wave ou carte. Un geste, ou si vous préférez, se règle avec la Maison, qui vous écrit sur WhatsApp.'],
          ['La carte arrive', "Réglée en ligne, elle s'affiche aussitôt avec son code, à garder ou à transmettre. La Maison l'envoie aussi sur WhatsApp, ou l'imprime à retirer à la Maison."],
        ],
      },
      {
        type: 'faq',
        sur: 'Bon à savoir',
        items: [
          ['Combien de temps la carte est-elle valable ?', 'Douze mois à partir du jour où elle est réglée, sur toute prestation de la Maison.'],
          ['La personne doit-elle présenter quelque chose ?', "Son code, à sa première visite. La Maison porte alors la carte sur son compte : ensuite, elle n'a plus rien à présenter."],
          ['Peut-on offrir un montant précis ?', "Oui, celui que vous choisissez. Il reste disponible jusqu'à épuisement, sur une ou plusieurs visites."],
          ['Le paiement en ligne est-il sûr ?', "Il passe par KkiaPay, qui encaisse pour la Maison. La carte et son code ne naissent qu'une fois le paiement vérifié par la Maison."],
        ],
      },
    ],
    jsonld: 'aucun',
    court: 'Offrir',
  },
  {
    /* LE RAPPEL PROMIS EXISTE — 22 septembre 2026. « Me faire rappeler » et
       « Laisser mes coordonnées » menaient au calendrier, qui n'offrait que
       des consultations à choisir : le formulaire de rappel était écrit, mais
       aucune page ne le montait. Celle-ci le porte, et c'est aussi la porte
       des consultations, qui se prennent de vive voix. */
    chemin: '/rappel/',
    titre: 'Être rappelée par la Maison MND · Cotonou',
    description: 'Laissez votre prénom et votre numéro : la Maison MND vous rappelle pendant ses heures d’ouverture, pour fixer votre consultation ou répondre à votre question.',
    h1: 'Vous préférez qu’on vous rappelle ?',
    sur: 'Rappel',
    ligne: 'Un prénom, un numéro. La Maison vous rappelle pendant ses heures d’ouverture. Aucun compte à créer.',
    besoin: 'inconnu',
    ilot: 'demande',
    jsonld: 'aucun',
    court: 'Rappel',
  },
  {
    chemin: '/reserver/',
    titre: 'Réserver une consultation ou un entretien · Maison MND',
    description: 'Réservez votre entretien à la Maison MND à Cotonou en moins de trente secondes : votre venue, votre place, votre numéro. La confirmation arrive sur WhatsApp.',
    /* LA QUESTION D'ABORD — 11 octobre 2026 : un seul titre, une seule ligne,
       puis la question. « Réserver » se lit dans le surtitre et le bouton. */
    h1: 'Choisissez votre place.',
    sur: 'Réserver',
    ligne: 'Le geste, le jour, l\u2019heure, et votre numéro pour confirmer. Aucun compte à créer, rien à payer aujourd\u2019hui.',
    besoin: 'inconnu',
    ilot: 'reserver',
    /* LA TOILE INDIGO CLAIR (tons.ts) : « plus fraîche, plus vivante », demandée
       et confirmée par Yéman sur la maquette du 11 octobre 2026. */
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Réserver',
  },
  /* ── LE RETOUR AU PAYS — 26 novembre 2026 ─────────────────────────────
     « La diaspora, avant les fêtes » (audit du Trône, validé par Yéman). La
     même réservation que /reserver/, avec en tête la saison et les dates de
     son séjour à Cotonou (îlot `reserver`, bloc SejourDuRetour) : les jours
     proposés sont ceux de son séjour, aux heures de Cotonou. Le lien se
     partage, depuis le Trône (Classement › Le retour au pays) et Ma Couronne. */
  {
    chemin: '/retour-au-pays/',
    titre: 'Le retour au pays : réserver de l’étranger · Maison MND',
    description: 'Réservez votre place à la Maison MND depuis l’étranger : vos dates de séjour à Cotonou, votre rituel, aux heures de Cotonou. Pour les fêtes et l’été.',
    h1: 'Vous rentrez à Cotonou ?',
    sur: 'Le retour au pays',
    ligne: 'Vos dates de séjour, votre rituel, votre place : tout se réserve d’ici, aux heures de Cotonou.',
    besoin: 'inconnu',
    ilot: 'reserver',
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Retour au pays',
  },
  /* ── LA PAGE DU RENDEZ-VOUS — 3 novembre 2026 ─────────────────────────
     « Add a "Déplacer/Annuler" WhatsApp link to the confirmation message »
     et « an .ics calendar link » (Yéman). Les deux boutons du modèle
     `confirmation_rdv_liens` mènent ici avec le jeton signé du rendez-vous
     (`?v=`) : l'îlot `rdv` (MonRendezVous) le lit, montre le rendez-vous,
     propose Déplacer, Annuler et l'agenda. Elles ne servent qu'à la cliente
     qui a le lien : hors des moteurs et du plan, pour toujours. */
  {
    chemin: '/rdv/',
    titre: 'Votre rendez-vous · Maison MND',
    description: 'Retrouvez votre rendez-vous à la Maison MND : le jour, l’heure et votre référence. Déplacez-le, annulez-le ou ajoutez-le à votre agenda.',
    h1: 'Votre rendez-vous.',
    sur: 'Maison MND',
    ligne: 'Le jour, l\u2019heure et votre référence. Un empêchement : un mot à la Maison suffit.',
    besoin: 'inconnu',
    ilot: 'rdv',
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Votre rendez-vous',
    horsDesMoteurs: 'La page du bouton « Déplacer ou annuler » de la confirmation WhatsApp : elle ne sert qu’à la cliente qui a le lien, jamais aux moteurs ni au plan du site.',
  },
  {
    chemin: '/rdv/agenda/',
    titre: 'Ajouter votre rendez-vous à l’agenda · Maison MND',
    description: 'Ajoutez votre rendez-vous à la Maison MND à l’agenda de votre téléphone : le jour, l’heure, l’adresse et votre référence, en un fichier.',
    h1: 'Votre rendez-vous, dans votre agenda.',
    sur: 'Maison MND',
    ligne: 'Le fichier se télécharge de lui-même. S\u2019il ne s\u2019ouvre pas, le bouton le reprend.',
    besoin: 'inconnu',
    ilot: 'rdv',
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Votre agenda',
    horsDesMoteurs: 'La page du bouton « Ajouter à mon agenda » de la confirmation WhatsApp : elle ne sert qu’à la cliente qui a le lien, jamais aux moteurs ni au plan du site.',
  },
  /* ── RETROUVER MON RENDEZ-VOUS — 6 novembre 2026 (« Terminer et régler »,
     la porte du site). « Il peut aller sur maisonmnd.com, mettre son code de
     confirmation et passer au règlement. Un peu comme sur les sites d'avion »
     (Yéman). Son code ET les 4 derniers chiffres de son numéro : le même
     îlot `rdv` (genre « retrouver ») appelle la fonction terminer-et-regler,
     qui rend le jeton signé de /rdv/ ; la page y mène. Elle ne sert qu'à
     celle qui a déjà un rendez-vous : hors des moteurs et du plan. */
  {
    chemin: '/mon-rendez-vous/',
    titre: 'Retrouver mon rendez-vous · Maison MND',
    description: 'Retrouvez votre rendez-vous à la Maison MND avec votre code de confirmation et les 4 derniers chiffres de votre numéro : le régler, le déplacer, l’ajouter à votre agenda.',
    h1: 'Retrouver mon rendez-vous.',
    sur: 'Maison MND',
    ligne: 'Votre code de confirmation et les 4 derniers chiffres de votre numéro.',
    besoin: 'inconnu',
    ilot: 'rdv',
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Mon rendez-vous',
    horsDesMoteurs: 'La page où une cliente retrouve son rendez-vous avec son code de confirmation : elle ne sert qu’à celle qui a déjà un rendez-vous, jamais aux moteurs ni au plan du site.',
  },
  /* ── L'ÉTOILE DE L'AVENT — 9 décembre 2026 (La Couronne de l'Avent). Le
     bouton « Choisir ma livraison » du message WhatsApp mène ici, avec le
     jeton de son Étoile (`?e=`) : l'îlot `etoile` lit son cadeau et les
     créneaux de la Maison, elle donne son adresse dans Cotonou (ou le retrait)
     et son créneau. Elle ne sert qu'à celle qui a le lien : hors des moteurs
     et du plan. */
  {
    chemin: '/etoile/',
    titre: 'Votre Étoile · Maison MND',
    description: 'Vous avez trouvé l’Étoile de la Couronne de l’Avent : dites à la Maison MND où vous livrer votre cadeau dans Cotonou, et quand.',
    h1: 'Votre Étoile.',
    sur: 'La Couronne de l’Avent',
    ligne: 'Un cadeau à votre nom. Dites-nous où vous le livrer, et quand.',
    besoin: 'inconnu',
    ilot: 'etoile',
    ton: 'reservation',
    jsonld: 'aucun',
    court: 'Votre Étoile',
    horsDesMoteurs: 'La page du bouton « Choisir ma livraison » du message de l’Étoile : elle ne sert qu’à la cliente qui a le lien, jamais aux moteurs ni au plan du site.',
  },
  /* ── LA COMMUNAUTÉ MND — 28 septembre 2026 (maquette validée) ────── */
  /* DE MAIN EN MAIN — 9 octobre 2026 : la page garde son adresse et se
     réécrit. La carte se gagne à la Maison, le site ne donne plus de code ;
     plus d'écho récompensé, plus de « votre numéro vous rend toujours le
     même code ». Le nombre de visites ne se dit pas. */
  {
    chemin: '/parrainage/',
    titre: 'De main en main, parrainer une amie · Maison MND',
    description: 'Au fil de vos visites, votre carte de marraine arrive dans Ma Couronne. Votre amie reçoit un cadeau de bienvenue à sa première visite, et vous choisissez le vôtre quand elle est venue.',
    h1: PARRAINAGE.titre,
    sur: PARRAINAGE.sur,
    ligne: PARRAINAGE.ligne,
    besoin: 'inconnu',
    ilot: 'parrainer',
    sections: [
      {
        type: 'faq',
        sur: 'Bon à savoir',
        items: [
          ['Comment devient-on marraine ?', 'La carte se gagne à la Maison : au fil de vos visites, votre Graine arrive dans Ma Couronne, avec votre code. La Maison vous la remet d’elle-même.'],
          ['Qui peut être filleule ?', 'Une personne qui vient à la Maison pour la première fois. Le code ne vaut pas pour une cliente déjà connue, ni pour la marraine elle-même.'],
          ['Quand reçoit-on les cadeaux ?', 'Celui de votre amie l’attend à sa première visite. Le vôtre vous attend dès que sa visite est passée : vous le choisissez dans Ma Couronne ou à l’accueil, un soin offert ou une remise sur un produit.'],
          ['Et les amies de mes amies ?', 'Elles font grandir votre arbre, que vous voyez dans Ma Couronne. Les récompenses, elles, viennent de vos amies : une pour chaque amie venue.'],
          ['J’avais déjà un code. Vaut-il encore ?', 'Les codes donnés avant De main en main ne courent plus. Votre Graine arrive dans Ma Couronne avec un code neuf, et c’est lui qui se partage.'],
          ['Combien d’amies puis-je parrainer ?', 'Autant que vous voulez : une récompense pour chaque amie venue.'],
        ],
      },
    ],
    jsonld: 'aucun',
    court: 'Parrainage',
  },
  {
    chemin: '/testeuse/',
    titre: 'Devenir testeuse · Maison MND',
    description: 'Essayez les nouveaux soins de la Maison MND avant tout le monde et dites-nous ce que vous en pensez. Inscription en une minute, à Cotonou.',
    h1: 'Devenez testeuse.',
    sur: 'La communauté MND',
    ligne: 'Essayez nos nouveaux soins avant tout le monde, et dites-nous ce que vous en pensez. Votre avis façonne ce que la Maison propose ensuite.',
    besoin: 'inconnu',
    ilot: 'testeuse',
    sections: [
      {
        type: 'pas',
        sur: 'Comment ça se passe',
        titre: 'Trois pas, et votre avis compte.',
        items: [
          ['Vous vous inscrivez', 'Votre prénom, votre numéro, et vos locks en quelques mots.'],
          ['La Maison vous appelle', 'Quand un soin nouveau sort de notre Laboratoire et convient à votre couronne, nous vous le proposons.'],
          ['Vous nous dites tout', 'Ce qui vous a plu, ce qui vous a gênée. Sans détour : c’est pour cela que nous vous le demandons.'],
        ],
      },
    ],
    jsonld: 'aucun',
    court: 'Testeuse',
  },
  {
    chemin: '/engagements/',
    titre: 'Nos engagements · Maison MND',
    description: 'Ce que la Maison MND promet à chaque couronne : des produits éprouvés, une hygiène sans faille, un regard avant chaque geste et la vérité sur le temps.',
    h1: 'Nos engagements.',
    sur: 'La communauté MND',
    ligne: 'Ce que nous promettons à chaque couronne qui passe notre porte.',
    besoin: 'inconnu',
    ilot: 'engagements',
    jsonld: 'aucun',
    court: 'Engagements',
  },
  {
    chemin: '/ingredients/',
    titre: 'Nos ingrédients · Maison MND',
    description: 'Aloès, hibiscus, baobab, karité, neem, moringa : les plantes d’Afrique qui entrent dans les soins de la Maison MND, et l’histoire de chacune.',
    h1: 'Ce qui entre dans nos soins.',
    sur: 'Nos ingrédients',
    ligne: 'Des plantes d’Afrique, choisies une à une, et chacune avec son histoire. Touchez-en une pour la lire.',
    besoin: 'inconnu',
    ilot: 'ingredients',
    jsonld: 'aucun',
    court: 'Ingrédients',
  },
];

export const PAGE_PAR_CHEMIN: Record<string, Page> = Object.fromEntries(PAGES.map((page) => [page.chemin, page]));
