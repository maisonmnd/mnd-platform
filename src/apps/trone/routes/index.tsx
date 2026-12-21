import { lazy, type LazyExoticComponent, type ComponentType } from 'react';
import { Gem, Sun, Sparkles, Smartphone, Coins, Compass, Bot, TrendingUp, UserRoundCheck, FolderKanban, ListTodo, Clapperboard, Activity, BadgeCheck, HeartHandshake, BarChart3, BookOpen, CalendarDays, ClipboardCheck, ClipboardList, Crown, Drama, FileSignature, FileText, FlaskConical, Gift, GraduationCap, Hammer, HandCoins, Handshake, MessageCircle, Handshake as PoigneeDeMain, HeartPulse, Inbox, KeyRound, Landmark, LayoutDashboard, Lightbulb, LineChart, ListChecks, MapPin, Megaphone, MessageSquare, MessagesSquare, Mic, MonitorPlay, NotebookPen, Palette, PieChart, CalendarClock, PiggyBank, QrCode, Radio, ReceiptText, Repeat, Scale, ScrollText, Settings, ShieldCheck, ShoppingBag, SquareKanban, Star, Store, Users, UsersRound, Wallet, type LucideIcon, UtensilsCrossed } from 'lucide-react';

/* Registre des routes du Trône, groupées par DÉPARTEMENT.
   Le module d'un écran (routes/<dossier>/) dit d'où il vient, pas où il se range :
   les dossiers n'ont pas bougé quand la barre a changé. */

export type TroneRoute = {
  path: string;
  /** Joignable, mais absent de la barre latérale. */
  horsMenu?: boolean;
  /** LA CLEF QUI OUVRE L'ÉCRAN, quand ce n'est pas celle de son groupe —
      23 novembre 2026. Un écran peut se RANGER dans un département sans
      s'OUVRIR par lui : le secrétariat vit sous Système et reste à la
      Direction ; le Juste Prix vit sous Vente et Caisse et reste à la
      Direction. Sans `acces`, la clef est celle du groupe (le cas de tous les
      autres écrans, et la règle d'avant). */
  acces?: string;
  label: string;
  icon: LucideIcon;
  Component: LazyExoticComponent<ComponentType>;
};

export type TroneGroup = { group: string; items: TroneRoute[] };

/* ── LA BARRE PAR DÉPARTEMENTS — 22 septembre 2026 ─────────────────────
   « Le menu mélange fréquence d'usage, fonction et type d'objet, et il
   déborde » (Yéman). Chaque rubrique devient un DÉPARTEMENT de la Maison, et
   chaque département un rôle qu'on donne aux personnes qui y travaillent.

   LE QUOTIDIEN N'EST PAS UN GROUPE DE LA BARRE — 22 septembre 2026, le
   soir même. « Enlève tout du quotidien et remets-les à leurs places.
   Permets-moi de déplacer selon mes envies ce que je veux vers le
   quotidien » (Yéman). Chaque écran vit dans son département ; le Quotidien
   est une liste que chaque poste remplit lui-même (Shell, mode rangement).

   LA RÈGLE DE PLACEMENT : « Vente & Caisse » couvre l'acte de vendre et
   d'encaisser ; « Finances » couvre ce qui arrive après, trésorerie, créances,
   dettes, charges. Les écrans sont placés d'après ce qu'ils FONT, lu dans
   leur code, pas d'après leur ancien dossier : les chemins et les modules ne
   bougent pas, seule la barre les range autrement. */
const NAV_DES_ECRANS: TroneGroup[] = [
  {
    /* CE QUI SE LIT POUR DÉCIDER. Le Juste Prix est une analyse de prix, pas
       une écriture ; À faire dit où mettre son temps, en nombres et en
       boutons : c'est la direction qui le lit. */
    group: 'Direction',
    items: [
      /* LE TABLEAU DE BORD QUITTE L'ENTRÉE — 1er décembre 2026 (« La prochaine
         action », choix C01 : « Toute l'équipe ouvre Le Trône sur Aujourd'hui.
         Le Tableau de bord reste sous Direction »). Il prend sa propre adresse ;
         `/` est à Aujourd'hui. */
      { path: '/tableau-de-bord', label: 'Tableau de bord', icon: LayoutDashboard, Component: lazy(() => import('./pilotage/Dashboard')) },
      /* DEMANDER À PERLE (21 novembre 2026) — l'assistante à qui la direction
         pose ses questions, et le fil « En direct ». Maquette 7XvdzJ99… ; son
         entrée est en tête de la barre (Shell), pas dans un département ; la
         direction seule (ROUTES_DIRECTION). */
      { path: '/demander', horsMenu: true, label: 'Demander à Perle', icon: Sparkles, Component: lazy(() => import('./pilotage/DemanderAPerle')) },
      /* LE CENTRE DE COMMANDE (11 octobre 2026) — cahier « Maison MND AI
         Operating System », phase 1 : l'orchestrateur, la mémoire, les
         missions, la validation, les briefings. Réservé aux fondateurs. */
      { path: '/centre-de-commande', label: 'Centre de commande', icon: Compass, Component: lazy(() => import('./pilotage/CentreDeCommande')) },
      /* LES PRÉVISIONS (26 octobre 2026) — en rendez-vous : ce qui viendra
         sans rien faire, le plafond atteignable, ce que le marketing peut
         remplir à ses taux mesurés. Maquette 1opRHqoV… ; rangées sous le
         Centre de commande (choix du sélecteur). */
      { path: '/previsions', label: 'Les prévisions', icon: TrendingUp, Component: lazy(() => import('./pilotage/Previsions')) },
      /* L'OCCUPATION DES FAUTEUILS (26 novembre 2026, audit B3) : onglet des prévisions (REUNIONS), aucune rubrique de plus. */
      { path: '/occupation', label: 'L’occupation', icon: CalendarClock, Component: lazy(() => import('./pilotage/Occupation')) },
      /* LES PROJETS (24 octobre 2026) — planifier, confier, suivre. Maquette
         VJ5PJEGUPDbYKUgEdMUNbS ; rangés sous Direction (choix du sélecteur).
         Une tâche reste une demande du Fil : le projet ne fait que les grouper. */
      { path: '/projets', label: 'Les projets', icon: FolderKanban, Component: lazy(() => import('./pilotage/Projets')) },
      /* LES AGENTS (24 octobre 2026) — onglet du Centre de commande, les
         souverains seuls : À valider, les agents (encaissements, reprises),
         les processus et l'assistant qui les construit. Maquette VJ5PJEGU…. */
      { path: '/agents', label: 'Les agents', icon: Bot, Component: lazy(() => import('./pilotage/Agents')) },
      { path: '/bilan-mensuel', label: 'Bilan mensuel', icon: BarChart3, Component: lazy(() => import('./pilotage/BilanMensuel')) },
      { path: '/synthese', label: 'Synthèse & résultat', icon: PieChart, Component: lazy(() => import('./finances/Synthese')) },
      { path: '/analytics', label: 'Analytics', icon: LineChart, Component: lazy(() => import('./pilotage/Analytics')) },
      /* LA CADENCE (16 août) — la salle des prédictions. Le juge existait déjà
         (`shared/cadence.ts`) mais ne parlait qu'à l'oreille d'UNE fiche ;
         personne ne voyait la charge qui vient, ni qui a glissé. */
      { path: '/cadence', label: 'La Cadence', icon: Activity, Component: lazy(() => import('./pilotage/Predictions')) },
      /* À FAIRE (6 septembre 2026) — le Trône sait déjà presque tout faire ;
         ce qui manque, c'est de savoir ce qui manque. La page dit où mettre
         son temps, en nombres et en boutons, jamais en phrases. */
      { path: '/a-faire', label: 'À faire', icon: ListChecks, Component: lazy(() => import('./pilotage/AFaire')) },
      { path: '/recommandations', label: 'Recommandations IA', icon: Lightbulb, Component: lazy(() => import('./equipe/Recommandations')) },
    ],
  },
  {
    /* CE QUI ARRIVE DU DEHORS, ET QUI APPELLE UNE RÉPONSE : appels,
       conversations, demandes. Le Carnet est le registre des rendez-vous et
       de leur règlement, « ce qu'on vient chercher au comptoir » : il vit
       avec la clientèle, pas avec la caisse. */
    group: 'Clientèle',
    items: [
      /* AUJOURD'HUI — 1er décembre 2026 (« La prochaine action », lot 1, choix
         C01 à C05). L'écran d'entrée de toute l'équipe : ce qu'il y a à traiter,
         pour qui, par qui, pour quand, et les rendez-vous du jour. Il se range
         ici parce que tout ce qu'il montre vient des clientes ; il s'OUVRE à
         tous d'office et se referme un par un, comme Mon mois
         (ROUTES_MAITRE_FERMABLES). Ce qu'on y voit suit les accès : chaque
         ligne ne paraît que si son geste mène à un écran ouvert. */
      { path: '/', label: 'Aujourd’hui', icon: Sun, Component: lazy(() => import('./aujourdhui/Aujourdhui')) },
      /* Ordre voulu par la maison : le jour d'abord, la lignée ensuite. */
      { path: '/calendrier', label: 'Calendrier', icon: CalendarDays, Component: lazy(() => import('./clients/Calendrier')) },
      /* LE DEVIS EN DIRECT, SON MODULE (3 décembre 2026, maquette 943RhFtE…) : la file
         du jour, le composeur, ce qu'elle voit. Entrée du haut, à côté des Rendez-vous. */
      { path: '/devis-en-direct', label: 'Devis en direct', icon: FileSignature, Component: lazy(() => import('./clients/LeDevisEnDirect')) },
      { path: '/customers', label: 'Clientes', icon: Users, Component: lazy(() => import('./clients/Customers')) },
      /* L'AUDIENCE (27 octobre 2026, lot 3 de l'Assistant Maison) : à qui la
         Maison peut écrire, segments et audiences calculées. C'était un onglet
         du Marketing ; le Marketing quitte la barre, l'audience vit avec les
         Clientes, en onglet (REUNIONS). « Écrire » mène à l'Assistant. */
      { path: '/audience', label: 'Audience', icon: Radio, Component: lazy(() => import('./clients/Audience')) },
      /* LE CLASSEMENT DES CLIENTES (20 novembre 2026) : chaque cliente rangée par
         étape, lieu, rythme et marques, selon des critères réglés ici ; onglet
         des Clientes (REUNIONS). */
      { path: '/classement', label: 'Le classement', icon: SquareKanban, Component: lazy(() => import('./clients/Classement')) },
      /* D'OÙ ELLES VIENNENT (1er décembre 2026, audit B5) : onglet des Clientes, direction seule (ROUTES_DIRECTION). */
      { path: '/d-ou-elles-viennent', horsMenu: true, label: 'D’où elles viennent', icon: Compass, Component: lazy(() => import('./clients/DOuEllesViennent')) },
      /* LES PARRAINAGES, 28 septembre 2026 : marraines, filleules, cadeaux.
         Hors de la barre depuis le Cercle réuni (29 septembre) ; depuis le
         27 octobre 2026, onglet « Ambassadrices » des Clientes : le Cercle
         quitte la barre, les ambassadrices restent à portée de main, et
         l'adresse reste (les alertes du site y mènent). */
      { path: '/parrainages', horsMenu: true, label: 'Ambassadrices', icon: HeartHandshake, Component: lazy(() => import('./equipe/Parrainages')) },
      /* GÉRARD (26 octobre 2026) — l'assistant qui écrit aux clientes : le
         fil entre deux séances, les RDV gardés, les jours creux, les
         relances. Maquette 4bPVFik1… ; rangé sous Clientes, comme la
         maquette le montrait. Lot 1 : le plan et les réglages. */
      /* « Assistant Maison » dans la barre le 26 octobre 2026 ; « Perle » du 2 au 6 novembre ;
         CONVERSATIONS depuis le 6 novembre 2026 (« Renomme Perle à son nom d'origine,
         Conversations », Yéman) : l'endroit unique où se tiennent toutes les conversations avec
         les clientes. PERLE reste le nom de l'assistant qui leur écrit, dans la carte de la
         Maison intelligente. L'ADRESSE EST `/perle` DEPUIS LE 15 DÉCEMBRE 2026 (« Pourquoi dans
         l'adresse je vois gerard ? Il faut me changer cela de façon définitive », Yéman) : `/gerard`
         n'y mène plus que par la redirection de main.tsx (`VersPerle`), pour les alertes déjà parties. */
      { path: '/perle', label: 'Conversations', icon: UserRoundCheck, Component: lazy(() => import('./clients/Gerard')) },
      /* LES REPAS ET BOISSONS (21 décembre 2026) : ce que les rendez-vous commandent, jusqu'au service ; onglet de Rendez-vous. */
      { path: '/repas', label: 'Repas et boissons', icon: UtensilsCrossed, Component: lazy(() => import('./clients/Repas')) },
      { path: '/carnet', label: 'Le Carnet', icon: NotebookPen, Component: lazy(() => import('./clients/Carnet')) },
      /* LES ENVOIS PROGRAMMÉS (13 novembre 2026) : « Les appels » devient la file des WhatsApp programmés ; l'adresse `/appels` reste. */
      { path: '/appels', label: 'Les envois programmés', icon: CalendarClock, Component: lazy(() => import('./clients/Appels')) },
      { path: '/conversations', label: 'Conversations', icon: MessagesSquare, Component: lazy(() => import('./clients/Conversations')) },
      /* LE CHAT DU SITE (19 octobre 2026, maquette BPWmpyyw… validée) : la bulle de maisonmnd.com, à qui l'on répond en direct. */
      { path: '/discussions', label: 'Discussions', icon: MessageCircle, Component: lazy(() => import('./clients/Discussions')) },
      /* ENTRE DEUX SÉANCES (15 octobre 2026, maquette EfhgzxjA… validée) : ce que les clientes disent de leurs locks jusqu'au prochain rendez-vous. */
      { path: '/entre-deux', label: 'Entre deux séances', icon: HeartPulse, Component: lazy(() => import('./clients/EntreDeuxSeances')) },
      { path: '/demandes', label: 'Les demandes', icon: Inbox, Component: lazy(() => import('./clients/Demandes')) },
      { path: '/consultations', label: 'Consultations', icon: ClipboardList, Component: lazy(() => import('./clients/Consultations')) },
      /* RUBIS, LA CONSULTATION QUI CONSTRUIT SON DEVIS (18 décembre 2026, maquette validée en dix-neuf passes) : la cliente
         s'assoit, cinq bilans, le devis se compose à mesure, puis son choix, sa séance, son bilan. Le moteur : shared/rubis-vue-pur. */
      { path: '/la-consultation', label: 'La consultation', icon: Gem, Component: lazy(() => import('./clients/rubis/LaConsultation')) },
      /* LES RÈGLES DU DEVIS (Rubis, lot 4c, 18 décembre 2026) : ce que la consultation applique, dit court ; les prix
         du Catalogue, les frais des Paramètres, les nombres du moteur. Lecture seule. Le contenu : shared/regles-du-devis-pur. */
      { path: '/regles-du-devis', label: 'Les règles du devis', icon: BookOpen, Component: lazy(() => import('./clients/rubis/LesRegles')) },
    ],
  },
  {
    /* CE QUE LA MAISON FABRIQUE ET TIENT EN RÉSERVE. Le Laboratoire lie ses
       ingrédients aux fiches d'inventaire et FABRIQUER consomme le stock :
       c'est de la production, pas de la vente, même si la préparation se
       facture ensuite. Les Fournisseurs sont l'autre lecture des Dépenses,
       rangées par maison : placés ici avec les achats, à la demande de la
       direction, alors que la règle de placement les mettrait aux Finances. */
    group: 'Atelier',
    items: [
      { path: '/catalogue', label: 'Catalogue', icon: BookOpen, Component: lazy(() => import('./vente/Catalogue')) },
      { path: '/laboratoire', label: 'Le Laboratoire', icon: FlaskConical, Component: lazy(() => import('./vente/Laboratoire')) },
      { path: '/home-rituals', label: 'Stock & Achats', icon: ShoppingBag, Component: lazy(() => import('./vente/HomeRituals')) },
      { path: '/fournisseurs', label: 'Fournisseurs', icon: Store, Component: lazy(() => import('./finances/Fournisseurs')) },
    ],
  },
  {
    /* L'ACTE DE VENDRE ET D'ENCAISSER. Les Comptes & Avoirs s'y consomment
       au moment de régler ; les Abonnements se vendent. */
    group: 'Vente & Caisse',
    items: [
      { path: '/caisse', label: 'Caisse POS', icon: Wallet, Component: lazy(() => import('./vente/Caisse')) },
      { path: '/factures', label: 'Facturation', icon: FileText, Component: lazy(() => import('./vente/Factures')) },
      /* Les cartes cadeaux, réglées en ligne ou à la Maison (2 octobre 2026). */
      { path: '/cartes-cadeaux', label: 'Cartes cadeaux', icon: Gift, Component: lazy(() => import('./vente/CartesCadeaux')) },
      { path: '/encaissements', label: 'Encaissements', icon: BadgeCheck, Component: lazy(() => import('./finances/Encaissements')) },
      { path: '/comptes', label: 'Comptes & Avoirs', icon: HandCoins, Component: lazy(() => import('./finances/Comptes')) },
      /* LE POINT FINANCIER D'UNE CLIENTE (21 novembre 2026, maquette GqBogAWn…) :
         ouvert par « Le point » sur sa fiche (`/point?id=…`) ; le département
         Vente & Caisse l'ouvre à un maître, la direction le voit. AU MENU depuis
         le 25 novembre 2026 (« oui ajoute le point dans le menu », Yéman) :
         ouvert sans cliente, il la fait choisir (`ChoisirPourLePoint`). */
      { path: '/point', label: 'Le point', icon: HandCoins, Component: lazy(() => import('./clients/LePoint')) },
      /* LE TPE DE POCHE (25 novembre 2026, « Create a terminal of payment for
         the Trône… give the access to certain employees », Yéman) : qui peut
         encaisser sur son téléphone, l'activation par QR, « Couper », et le
         journal du jour. Réservé à la direction (ROUTES_DIRECTION). */
      { path: '/tpe-de-poche', label: 'TPE de poche', icon: Smartphone, Component: lazy(() => import('./vente/TpeDePoche')) },
      { path: '/abonnements', label: 'Abonnements', icon: Repeat, Component: lazy(() => import('./equipe/Abonnements')) },
      /* LE JUSTE PRIX se range ici depuis le 23 novembre 2026 : c'est un
         jugement de prix, il vit avec la vente. Il s'OUVRE toujours par la
         Direction (`acces`) : le ranger ailleurs ne l'a ouvert à personne. */
      { path: '/juste-prix', acces: 'dept-direction', label: 'Le Juste Prix', icon: Scale, Component: lazy(() => import('./finances/JustePrix')) },
    ],
  },
  {
    /* CE QUI ARRIVE APRÈS LA VENTE : trésorerie, créances, dettes, charges.
       Les Engagements y descendent de « Vente » : c'est ce que la Maison
       COMMANDE à un prestataire, devis reçus, retenue, avances versées, une
       dette de la Maison, pas une vente. Salon & Foyer reste au souverain
       seul, quel que soit le département (ROUTES_SOUVERAIN). */
    group: 'Finances',
    items: [
      /* LES CAISSES ONT LEUR ÉCRAN — 22 août 2026. Elles vivaient sous
         « Dépenses » par accident d'histoire : une caisse n'appartient pas
         aux dépenses, c'est le tiroir par lequel TOUT passe. */
      /* LA JOURNÉE (4 novembre 2026, maquette 9KCMgAb1…) : la clôture de
         Grenat en haut, la caisse du jour en bas (le journal de la Caisse
         déplacé), sur une seule page. Première des Finances : c'est là que
         la journée se ferme. */
      { path: '/la-journee', label: 'La journée', icon: ClipboardCheck, Component: lazy(() => import('./finances/LaJournee')) },
      { path: '/caisses', label: 'Les caisses', icon: Wallet, Component: lazy(() => import('./finances/Caisses')) },
      /* MTN MOMO, UNE PAGE À PART (11 novembre 2026, Yéman) : la collecte et le décaissement, hors d'Encaissements ; la direction seule. */
      { path: '/mtn', label: 'MTN MoMo', icon: Smartphone, Component: lazy(() => import('./finances/MtnMoMo')) },
      { path: '/coffre', label: 'Coffre-fort', icon: Landmark, Component: lazy(() => import('./finances/Coffre')) },
      /* LA TRÉSORERIE (1er décembre 2026, audit B8) : la position de la Maison, le rapprochement MTN, la courbe des 30 jours ; la direction seule. Un onglet de « Caisses & coffre », sans rubrique de plus. */
      { path: '/tresorerie', horsMenu: true, label: 'La trésorerie', icon: Coins, Component: lazy(() => import('./finances/Tresorerie')) },
      /* LES CRÉANCES (26 août) — ce que la Maison attend, rangé par ÂGE. Le dû
         se lisait rituel par rituel dans le Carnet : on savait qu'on attendait
         de l'argent, jamais depuis quand ni de qui d'abord. */
      { path: '/creances', label: 'Les créances', icon: HandCoins, Component: lazy(() => import('./finances/Creances')) },
      /* LE CHIFFRE DES PRESTATIONS (14 octobre 2026, maquette EvcUQJUB…) : chaque
         prestation, famille ou maison, sur la période choisie ; direction et
         département Finances. */
      { path: '/chiffre-des-prestations', label: 'Le chiffre des prestations', icon: BarChart3, Component: lazy(() => import('./finances/ChiffreDesPrestations')) },
      /* LES PRÊTS ONT LEUR ÉCRAN — 23 août 2026. Ils vivaient sous
         « Comptes & Avoirs » : un avoir est de l'argent que la Maison DOIT à
         une cliente, un prêt de l'argent qu'on lui doit, et l'emprunteur n'est
         pas forcément une cliente. Les mêler faisait lire le titre pour savoir
         de quel côté penchait la somme. */
      { path: '/prets', label: 'Les prêts', icon: PoigneeDeMain, Component: lazy(() => import('./finances/Prets')) },
      /* LE COMPTE COURANT D'ASSOCIÉ — 27 septembre 2026 au soir, la veille du
         passage en société. Ce que la Maison avance pour un associé, ce qu'il
         rend, ce que ses bulletins retiennent. Pas dans ANCIENS_DOMAINES :
         cette table est une photographie, le département « Finances » ouvre
         l'écran. */
      { path: '/compte-courant', label: 'Compte courant', icon: Landmark, Component: lazy(() => import('./finances/CompteCourant')) },
      /* Ce que la Maison commande à un prestataire — 15 septembre 2026. */
      { path: '/engagements', label: 'Les engagements', icon: Hammer, Component: lazy(() => import('./vente/Engagements')) },
      { path: '/depenses', label: 'Dépenses', icon: ReceiptText, Component: lazy(() => import('./finances/Depenses')) },
      /* L'ÉQUILIBRE DU DIRIGEANT (15 décembre 2026, arbitrage 4) : d'où vient
         l'argent, où il va vraiment, la dîme, ce que la Maison peut verser ;
         le souverain seul (ROUTES_SOUVERAIN). Hôte d'une réunion qui absorbe
         Maison & Foyer et le Compte courant (REUNIONS). */
      { path: '/equilibre', label: 'L’équilibre', icon: Scale, Component: lazy(() => import('./finances/Equilibre')) },
      /* Le libellé ne porte plus le mot banni (27 octobre 2026) : Accès & rôles
         et Trouver le montrent encore, hors barre. Le chemin ne bouge pas. */
      { path: '/salon-foyer', label: 'Maison & Foyer', icon: PiggyBank, Component: lazy(() => import('./finances/SalonFoyer')) },
    ],
  },
  {
    group: 'Marketing & Fidélité',
    items: [
      { path: '/marketing', label: 'Marketing', icon: Megaphone, Component: lazy(() => import('./equipe/Marketing')) },
      /* L'ÉTOILE DE L'AVENT — 9 décembre 2026 (La Couronne de l'Avent) : la
         Maison choisit qui reçoit l'Étoile par WhatsApp, livre, coche. */
      { path: '/etoile-de-l-avent', label: 'L’Étoile de l’Avent', icon: Star, Component: lazy(() => import('./equipe/EtoileDeLAvent')) },
      /* L'ATELIER DES CONTENUS — 11 octobre 2026 : la phase 2 du système
         d'agents (réseaux, Journal, photo, vidéo, usine). Fondateurs seuls. */
      { path: '/atelier-des-contenus', label: 'Atelier des contenus', icon: Clapperboard, Component: lazy(() => import('./equipe/AtelierDesContenus')) },
      /* LE CERCLE RÉUNI — 29 septembre 2026 : le Cercle et les ambassadrices,
         un seul écran à deux onglets. */
      { path: '/cercle', label: 'Le Cercle MND', icon: Crown, Component: lazy(() => import('./equipe/Cercle')) },
      /* Les parrainages (`/parrainages`) vivent en Clientèle depuis le 27 octobre 2026. */
      { path: '/personas', label: 'Personas', icon: Drama, Component: lazy(() => import('./clients/Personas')) },
      { path: '/vitrine', label: 'Les vitrines', icon: MonitorPlay, Component: lazy(() => import('./clients/Vitrine')) },
      /* LES AVIS GOOGLE, UNE RUBRIQUE À PART — 26 octobre 2026 (maquette
         YaWfiqou…, « Tout me va ») : sous « Les vitrines », dont l'onglet des
         avis devient un lien vers elle. Reçoit, apprête, publie. */
      { path: '/avis-google', label: 'Les avis Google', icon: Star, Component: lazy(() => import('./clients/AvisGoogle')) },
      /* « QR de la Maison » depuis le 27 octobre 2026 (spec de l'Assistant Maison, §11) : le chemin ne bouge pas. */
      { path: '/qr-codes', label: 'QR de la Maison', icon: QrCode, Component: lazy(() => import('./clients/QrCodes')) },
    ],
  },
  {
    group: 'Équipe',
    items: [
      /* LE FIL — le registre interne. Il vit avec l'équipe parce que c'est
         d'elle qu'il parle. Le Tableau n'a pas de table à lui : une carte EST
         une demande du Fil, c'est le même registre vu autrement. */
      { path: '/fil', label: 'Le Fil', icon: MessageSquare, Component: lazy(() => import('./equipe/Fil')) },
      { path: '/tableau', label: 'Le Tableau', icon: SquareKanban, Component: lazy(() => import('./equipe/Tableau')) },
      /* MES TÂCHES (24 octobre 2026) — vue 7 de la maquette des projets : la
         liste de qui travaille, au pouce. Chaque ligne est une demande du Fil. */
      { path: '/mes-taches', label: 'Mes tâches', icon: ListTodo, Component: lazy(() => import('./equipe/MesTaches')) },
      { path: '/mon-mois', label: 'Mon mois', icon: BadgeCheck, Component: lazy(() => import('./equipe/MonMois')) },
      { path: '/personnel', label: 'Ressources humaines', icon: UsersRound, Component: lazy(() => import('./equipe/Personnel')) },
      /* LES POURBOIRES (5 novembre 2026, maquette 2e4ZNFxyREv6mxG4vakuh5) :
         le tableau de l'équipe, son évolution mois par mois et le fil des
         pourboires. « C'est quelque part dans l'encaissement, et ce n'est pas
         facile à voir » (Yéman) : il prend une rubrique, à la direction
         seule (ROUTES_DIRECTION) ; la Caisse et Encaissements y mènent. */
      { path: '/pourboires', label: 'Les pourboires', icon: Coins, Component: lazy(() => import('./equipe/Pourboires')) },
      /* LES ASSISTANTS RELIÉS (31 octobre 2026) — Opale et Onyx : qui veille,
         les décisions en attente, les relais, le journal du jour, les jetons.
         Maquette TtHPKpjCqovrn8nookJ7eu ; les souverains seuls.

         CHEZ L'ÉQUIPE DEPUIS LE 23 NOVEMBRE 2026 : ce sont des personnes, avec
         un porteur et un métier ; ils se lisaient sous Direction par accident
         d'histoire. Le groupe ne change pas qui les ouvre — ils restent dans
         `ROUTES_SOUVERAIN` — il change seulement où on les trouve. */
      { path: '/assistants', label: 'Les assistants', icon: Radio, Component: lazy(() => import('./pilotage/Assistants')) },
      /* LES PRÊTS AU PERSONNEL — 14 octobre 2026, décision de la direction :
         les prêts consentis à l'équipe vivent aux Ressources humaines, à côté
         de la paie qui les rembourse ; le même écran des prêts, lu pour
         l'équipe seule. La direction et le département Finances y gardent
         l'accès (`peutVoir`). */
      { path: '/prets-personnel', horsMenu: true, label: 'Les prêts au personnel', icon: PoigneeDeMain, Component: lazy(() => import('./finances/Prets')) },
      /* LES PAIEMENTS (5 novembre 2026, maquette maquette-les-paiements.html
         v5, « construis ») : un mois, un tableau, un toucher. Les salaires du
         run (la paie du 5), les prêts, les pourboires en espèces, les
         prestataires et les entreprises, chacun à sa date. Un onglet des
         Ressources humaines, au souverain seul (ROUTES_SOUVERAIN), comme la
         paie ; les écrans d'avant restent (« Réglages »). */
      { path: '/paiements', horsMenu: true, label: 'Les paiements', icon: HandCoins, Component: lazy(() => import('./equipe/LesPaiements')) },
      { path: '/prestataires', label: 'Prestataires', icon: Handshake, Component: lazy(() => import('./equipe/Prestataires')) },
      /* LA DICTÉE MND (31 octobre 2026) — hors menu : on la tient par le
         bouton « Dicter » de la barre du haut, sur chaque écran, et par le
         raccourci du téléphone. Maquette F7LksMC3… ; ouverte à toute l'équipe
         (ROUTES_MAITRE_FERMABLES), les réglages dans Paramètres › Dictée. */
      { path: '/dictee', label: 'Dictée MND', icon: Mic, horsMenu: true, Component: lazy(() => import('./equipe/Dictee')) },
      /* L'ACADÉMIE — 23 novembre 2026 : une rubrique seule ne fait pas un
         département dans la barre. Elle se range chez l'Équipe (c'est la
         Maison qui se forme) et garde SA clef : donner « Académie » ouvre
         l'écran, et le donner ne donne rien d'autre. */
      { path: '/academie', acces: 'dept-academie', label: 'Académie', icon: GraduationCap, Component: lazy(() => import('./equipe/Academie')) },
    ],
  },
  {
    group: 'Système',
    items: [
      { path: '/parametres', label: 'Paramètres', icon: Settings, Component: lazy(() => import('./systeme/Parametres')) },
      /* BESOINS ET RÈGLES — 13 novembre 2026 (la Consultation, lot 1) : les
         besoins de la cliente, leurs points, leurs prestations, les seuils. */
      { path: '/besoins', label: 'Besoins et règles', icon: ListChecks, Component: lazy(() => import('./systeme/BesoinsEtRegles')) },
      /* LES TEXTES DE LA MAISON — hors menu, comme le Comptoir. On y va depuis
         Paramètres et depuis Personnel & paie, là où l'on tient les fiches et
         où l'on remet le règlement ; une barre de vingt-cinq entrées ne gagne
         rien à en porter une vingt-sixième qu'on ouvre trois fois par an.
         Le département reste « Système » : le groupe le donne, rien à déclarer. */
      { path: '/textes', label: 'Les textes de la Maison', icon: FileSignature, horsMenu: true, Component: lazy(() => import('./systeme/Textes')) },
      /* LE COMPTOIR N'EST PLUS DANS LE MENU. Un écran qu'on ouvre trois fois
         par an n'a pas sa place entre Paramètres et Accès : il encombrait une
         barre déjà longue. Il reste joignable depuis Paramètres, là où l'on
         règle la preuve de présence — et le code du jour se lit désormais
         directement dans « Mon mois », sur le compte du gérant. */
      { path: '/comptoir', label: 'Comptoir · code du jour', icon: KeyRound, horsMenu: true, Component: lazy(() => import('../routes/equipe/Comptoir')) },
      /* ACCÈS & RÔLES — renommé le 22 septembre 2026 : on y donne des
         départements à des personnes, c'est-à-dire des rôles. */
      { path: '/acces', label: 'Accès & rôles', icon: ShieldCheck, Component: lazy(() => import('./systeme/Acces')) },
      { path: '/journal', label: 'Journal des gestes', icon: ScrollText, Component: lazy(() => import('./systeme/Journal')) },
      /* LE SECRÉTARIAT (6 octobre 2026) — lettres, attestations, notes et
         contrats sur papier à en-tête, numérotés et signés. Maquette
         StpDQGL3HE1nHyyjSRNU9r validée.

         RANGÉ ICI LE 23 NOVEMBRE 2026 : les papiers de la Maison ne sont pas
         une décision de direction, ils sont un bureau. Il s'OUVRE toujours par
         la Direction (`acces`) — le ranger ne l'a ouvert à personne. */
      { path: '/secretariat', acces: 'dept-direction', label: 'Le secrétariat', icon: FileSignature, Component: lazy(() => import('./pilotage/Secretariat')) },
      { path: '/branches', label: 'Branches', icon: MapPin, Component: lazy(() => import('./systeme/Branches')) },
      { path: '/marque', label: 'Marque & thème', icon: Palette, Component: lazy(() => import('./systeme/Marque')) },
    ],
  },
];

/* ══ LA BARRE RÉUNIE — 14 octobre 2026 ═══════════════════════════════════
   « Il y a certaines rubriques dans la barre qui peuvent être fusionnées »
   (Yéman). Analyse 7tZF49MT…, quatorze fusions cochées sur quinze (les
   vitrines et les QR codes restent séparés), et les prêts au personnel aux
   Ressources humaines : 53 rubriques deviennent 39.

   UN ÉCRAN RÉUNI EST UNE BARRE D'ONGLETS AU-DESSUS DES ÉCRANS D'AVANT,
   inchangés. Chaque onglet garde SON adresse : les liens, les alertes, les
   notifications et les fonctions qui menaient à `/tableau` ou `/consultations`
   y mènent toujours, et la garde d'écran (`peutVoir`) juge chaque onglet comme
   elle jugeait l'écran. D'où le choix de la direction, tenu sans rien
   ajouter : chacun garde exactement ce qu'il voyait, onglet par onglet.

   La rubrique de la barre prend le titre de la réunion et mène au premier
   onglet que la personne peut ouvrir (`cheminOuvert`). Les écrans absorbés
   restent dans NAV, hors de la barre : un ancien domaine ne cite jamais un
   écran disparu (verifie-porte). Les Recommandations, vides depuis toujours,
   quittent seulement la barre. */
/* LA BARRE À VINGT-HUIT, 27 octobre 2026, lot 3 de l'Assistant Maison
   (spec §3, maquette validée). Quarante-quatre rubriques le matin, vingt-huit
   après : seize quittent la barre (RETIRES_DE_LA_BARRE), toutes gardent leur
   adresse (hors ligne, liens profonds, notifications). Trois réunions
   grandissent : Synthèse reçoit le chiffre des prestations, les Ressources
   humaines les prestataires, et les Clientes gagnent deux onglets, l'Audience
   (venue du Marketing) et les Ambassadrices (venues du Cercle).

   Cinq hôtes de réunion quittent la barre avec leurs onglets (le Centre de
   commande, les Tendances, Conversations, Demandes, Marketing) : leurs écrans
   restent joignables par l'adresse, avec la barre d'onglets. */
export type Reunion = { hote: string; titre: string; onglets: { path: string; label: string }[] };
export const REUNIONS: readonly Reunion[] = [
  { hote: '/centre-de-commande', titre: 'Centre de commande', onglets: [{ path: '/centre-de-commande', label: 'Le centre' }, { path: '/agents', label: 'Les agents' }, { path: '/atelier-des-contenus', label: 'Les contenus' }] },
  /* LA SYNTHÈSE À CINQ, 23 novembre 2026 — « un peu moins d'encombrement, un
     peu plus de clarté » (Yéman). Les Tendances étaient une réunion à part,
     retirée de la barre le 27 octobre : leurs deux onglets rejoignent la
     Synthèse, qui répond déjà à la même question — le mois. Quatre entrées
     déclarées, une seule dans la barre. */
  { hote: '/synthese', titre: 'Synthèse & bilan', onglets: [{ path: '/synthese', label: 'Le résultat' }, { path: '/bilan-mensuel', label: 'Le mois jour par jour' }, { path: '/chiffre-des-prestations', label: 'Les prestations' }, { path: '/analytics', label: 'L’analyse' }, { path: '/cadence', label: 'La cadence' }] },
  /* LES CLIENTES (27 octobre 2026) : le registre, l'audience, les ambassadrices. */
  { hote: '/customers', titre: 'Clientes', onglets: [{ path: '/customers', label: 'Les clientes' }, { path: '/classement', label: 'Le classement' }, { path: '/audience', label: 'Audience' }, { path: '/parrainages', label: 'Ambassadrices' }, { path: '/d-ou-elles-viennent', label: 'D’où elles viennent' }] },
  /* LE CHAT DU SITE (19 octobre 2026) entre dans Conversations, sans rubrique de plus : tout ce que les clientes écrivent au même endroit. */
  { hote: '/conversations', titre: 'Conversations', onglets: [{ path: '/conversations', label: 'WhatsApp' }, { path: '/discussions', label: 'Le chat du site' }, { path: '/appels', label: 'Les envois programmés' }] },
  /* DEMANDES, REVENUE DANS LA BARRE — 1er décembre 2026 (« La prochaine
     action », choix C02) : une des cinq entrées du haut, sous son nom court. */
  /* RUBIS (18 décembre 2026) : la consultation qui construit son devis entre ici en onglet, à côté des consultations
     qu'elle remplace peu à peu. Pas une rubrique de plus dans la barre. */
  { hote: '/demandes', titre: 'Demandes', onglets: [{ path: '/demandes', label: 'Les demandes' }, { path: '/consultations', label: 'Les consultations' }, { path: '/la-consultation', label: 'Nouvelle consultation' }, { path: '/regles-du-devis', label: 'Les règles' }] },
  /* RENDEZ-VOUS — 1er décembre 2026 (choix C02) : le Calendrier et le Carnet
     sous une seule entrée, deux onglets, les mêmes écrans sans rien leur
     retirer. Chacun garde son adresse et sa clef. */
  { hote: '/calendrier', titre: 'Rendez-vous', onglets: [{ path: '/calendrier', label: 'Le calendrier' }, { path: '/carnet', label: 'Carnet' }, { path: '/repas', label: 'Repas et boissons' }] },
  { hote: '/home-rituals', titre: 'Stock & Achats', onglets: [{ path: '/home-rituals', label: 'Stock & achats' }, { path: '/fournisseurs', label: 'Les fournisseurs' }] },
  { hote: '/comptes', titre: 'Avoirs & cartes cadeaux', onglets: [{ path: '/comptes', label: 'Comptes & avoirs' }, { path: '/cartes-cadeaux', label: 'Les cartes cadeaux' }] },
  { hote: '/caisses', titre: 'Caisses & coffre', onglets: [{ path: '/caisses', label: 'Les caisses' }, { path: '/coffre', label: 'Le coffre' }, { path: '/tresorerie', label: 'La trésorerie' }] },
  /* L'ÉQUILIBRE DU DIRIGEANT (15 décembre 2026, arbitrage 4) : un écran qui
     absorbe Maison & Foyer et le Compte courant en onglets ; le compte courant
     quitte la réunion des prêts, qui redevient un écran seul (Les prêts). */
  { hote: '/equilibre', titre: 'L’équilibre', onglets: [{ path: '/equilibre', label: 'L’équilibre' }, { path: '/salon-foyer', label: 'Le foyer' }, { path: '/compte-courant', label: 'Le compte courant' }] },
  { hote: '/marketing', titre: 'Marketing', onglets: [{ path: '/marketing', label: 'Le marketing' }, { path: '/personas', label: 'Les personas' }] },
  { hote: '/fil', titre: 'Le Fil', onglets: [{ path: '/fil', label: 'Le fil' }, { path: '/tableau', label: 'Le tableau' }, { path: '/mes-taches', label: 'Mes tâches' }] },
  { hote: '/personnel', titre: 'Ressources humaines', onglets: [{ path: '/personnel', label: 'Ressources humaines' }, { path: '/paiements', label: 'Les paiements' }, { path: '/prets-personnel', label: 'Les prêts au personnel' }, { path: '/prestataires', label: 'Les prestataires' }] },
  { hote: '/parametres', titre: 'Paramètres', onglets: [{ path: '/parametres', label: 'Les réglages' }, { path: '/marque', label: 'La marque et le thème' }, { path: '/branches', label: 'Les branches' }] },
  /* L'OCCUPATION DES FAUTEUILS (26 novembre 2026, audit B3) : à côté de ce qui viendra, ce qui remplit. */
  { hote: '/previsions', titre: 'Les prévisions', onglets: [{ path: '/previsions', label: 'Les prévisions' }, { path: '/occupation', label: 'L’occupation' }] },
];
/** Hors de la barre : l'adresse reste, l'écran aussi, et la réunion s'il en
    a une. Les Recommandations depuis le 14 octobre 2026 ; les seize autres
    depuis le 27 octobre 2026 (audit du 26 : 13 mort-nées, 17 dormantes ;
    « jamais une rubrique sans geste en 14 jours qui reste dans la barre »). */
export const RETIRES_DE_LA_BARRE: readonly string[] = [
  '/recommandations',
  '/centre-de-commande', '/analytics', '/a-faire', '/juste-prix',
  /* `/demandes` en est ressortie le 1er décembre 2026 : elle est une des cinq
     entrées du haut (« La prochaine action », choix C02). */
  '/conversations', '/entre-deux',
  '/laboratoire',
  '/encaissements',
  '/creances', '/chiffre-des-prestations', '/salon-foyer',
  '/marketing', '/cercle', '/avis-google',
  '/prestataires',
];

/* Les écrans d'avant, gardés pour l'écran réuni qui les montre en onglets. */
const ECRANS_D_AVANT = new Map<string, LazyExoticComponent<ComponentType>>();
const EcranReuni = lazy(() => import('./_reuni'));

function reunisLaBarre(nav: TroneGroup[]): TroneGroup[] {
  const reunionDuChemin = new Map<string, Reunion>();
  for (const r of REUNIONS) for (const o of r.onglets) reunionDuChemin.set(o.path, r);
  return nav.map((g) => ({
    ...g,
    items: g.items.map((it) => {
      /* UN HÔTE RETIRÉ GARDE SES ONGLETS, 27 octobre 2026. Le retrait
         rendait l'écran avant la réunion : un hôte retiré (le Centre de
         commande, Conversations…) perdait l'écran réuni et ses onglets ne
         trouvaient plus l'écran d'avant (`_reuni.tsx` rendait null). On juge
         d'abord la réunion, puis le retrait ne touche que `horsMenu`. */
      const retire = RETIRES_DE_LA_BARRE.includes(it.path);
      const r = reunionDuChemin.get(it.path);
      if (!r) return retire ? { ...it, horsMenu: true } : it;
      ECRANS_D_AVANT.set(it.path, it.Component);
      return r.hote === it.path
        ? { ...it, label: r.titre, horsMenu: retire || it.horsMenu, Component: EcranReuni }
        : { ...it, horsMenu: true, Component: EcranReuni };
    }),
  }));
}

export const NAV: TroneGroup[] = reunisLaBarre(NAV_DES_ECRANS);

/** L'écran d'avant d'un chemin réuni (l'écran réuni le montre en onglet). */
export const ecranDAvant = (path: string): LazyExoticComponent<ComponentType> | undefined => ECRANS_D_AVANT.get(path);
/** La réunion dont ce chemin est un onglet, s'il l'est. */
export const reunionDe = (path: string): Reunion | undefined => REUNIONS.find((r) => r.onglets.some((o) => o.path === path));

/* ── CE QU'UN RÔLE OUVRE ────────────────────────────────────────────────
   La barre affichait les vingt-cinq écrans à quiconque se connectait. Le
   modèle portait pourtant des rubriques par domaine et trois rôles depuis
   toujours — rien ne les appliquait. Donner un compte à un maître pour qu'il
   pointe, c'était lui ouvrir le Coffre-fort, les Finances, et les bulletins
   de paie de ses collègues.

   UN MAÎTRE VOIT SON MOIS ET LE CALENDRIER, et le calendrier sans les
   montants — décision du 6 août. Il vient y lire sa journée, pas le chiffre
   d'affaires de la Maison.

   La liste est BLANCHE, jamais noire : un écran nouveau n'est pas ouvert par
   défaut. Ajouter une route ne peut donc pas élargir un accès par distraction. */
/* LE FIL ET LE TABLEAU sont à TOUT le personnel — c'est leur raison d'être :
   « parfois c'est Gérard qui compte, pas moi ; il n'a pas accès aux fiches,
   mais ils ont accès à leurs fils » (18 août). Ce que chacun y VOIT est réglé
   dedans (`messageVisible`, `demandesDuTableau`, `sansPrix`) — la porte peut
   donc être ouverte : elle ne donne que sur ce qui regarde la personne. */
/* ── CE QUI EST OUVERT D'OFFICE, ET CE QUI SE FERME — 31 août 2026 ──
   « Je veux sélectionner si je veux Mon mois, Mon fil ou Mon tableau sur tous
   les comptes employés » (Yéman).

   Ces quatre écrans étaient ouverts à TOUT le personnel, sans recours : la
   matrice les excluait même de ses cases. Impossible de fermer Le Fil à une
   concierge qui n'a rien à y lire, ni Mon mois à quelqu'un dont la production
   ne le regarde pas.

   `/calendrier` RESTE OUVERT À TOUS : c'est le minimum d'un poste de travail,
   et un compte sans un seul écran ouvrirait une application vide, sans même
   pouvoir dire pourquoi.

   Les trois autres passent en OUVERTS PAR DÉFAUT, FERMABLES À LA MAIN. Le
   défaut compte : la matrice des comptes déjà autorisés ne porte aucune case
   pour eux, et les rendre fermés d'un coup les retirerait à tout le monde du
   jour au lendemain. L'ABSENCE vaut donc « ouvert », et seul un `false`
   explicitement posé ferme. */
/* LE CALENDRIER SE FERME AUSSI — 31 août 2026. « Kabirou est un employé qui
   n'est pas au fauteuil, il n'a pas besoin du calendrier » (Yéman). Il était
   gardé comme minimum d'un poste de travail ; mais un poste peut n'avoir rien
   à faire du carnet de rendez-vous, et laisser une porte ouverte « au cas où »
   n'est pas un minimum, c'est un oubli.

   PLUS AUCUN ÉCRAN N'EST IMPOSÉ. Un compte peut donc n'en avoir aucun — le
   Shell le dit alors en toutes lettres au lieu d'ouvrir une application vide
   (voir `premierEcranVisible`). */
export const ROUTES_MAITRE: string[] = [];

/** Ouverts d'office, mais qu'un souverain peut refermer un par un. */
/* AUJOURD'HUI (`/`) S'Y AJOUTE le 1er décembre 2026 : « tout le monde entre
   par Aujourd'hui » (C01), et rien n'est imposé (31 août) ; un refus posé à
   la main le referme, et la personne entre alors par son premier écran. */
/* LE DEVIS EN DIRECT (3 décembre 2026, choix D3) : le maître y compose, même
   sans les prix ; l'accueil relit et envoie. */
export const ROUTES_MAITRE_FERMABLES = ['/', '/mon-mois', '/calendrier', '/fil', '/tableau', '/mes-taches', '/dictee', '/devis-en-direct'];

/* ── DEUX CASQUETTES, UN SEUL COMPTE ────────────────────────────────────
   Gerard tient le secrétariat et le fauteuil. Lui donner deux comptes
   couperait la personne en deux : deux pointages, deux productions, deux
   parts de pourboire — et le partage le compterait deux fois.

   Son rôle reste donc `maitre`, et on lui OUVRE des départements en plus. La
   matrice existait dans le modèle depuis toujours (`staffAccessStore`) sans
   que rien ne la lise ; elle commande la barre depuis le 31 août.

   ── UN DÉPARTEMENT EST UN RÔLE — 22 septembre 2026 ──────────────────────
   Chaque groupe de la barre est un département, et chaque département une
   clef de la matrice : donner « Clientèle » à quelqu'un, c'est lui ouvrir les
   écrans de ce groupe. Une personne cumule autant de départements qu'il en
   faut. Le souverain voit tout, et reste seul sur la paie côté serveur : cette
   garde est en base (`is_souverain()`), pas ici, et rien ne la touche.

   TROIS SORTES DE CLEFS DANS LA MATRICE, chacune se reconnaît à sa forme :
     « /caisse »        un écran seul ;
     « dept-finances »  un département, donné depuis Accès & rôles ;
     « finances »       un ANCIEN domaine, tel qu'il a été coché avant ce jour.
   Les anciennes clefs restent lues et gardent EXACTEMENT leur ancienne
   portée : ni migration, ni élargissement. Reprendre « finances » pour le
   nouveau département aurait ouvert les Engagements à quiconque avait coché
   l'ancien domaine, sans que personne ne l'ait décidé. */
export const DEPARTEMENTS: { k: string; l: string }[] = [
  { k: 'dept-direction', l: 'Direction' },
  { k: 'dept-clientele', l: 'Clientèle' },
  { k: 'dept-atelier', l: 'Atelier' },
  { k: 'dept-vente-caisse', l: 'Vente & Caisse' },
  { k: 'dept-finances', l: 'Finances' },
  { k: 'dept-marketing', l: 'Marketing & Fidélité' },
  { k: 'dept-equipe', l: 'Équipe' },
  { k: 'dept-academie', l: 'Académie' },
  { k: 'dept-systeme', l: 'Système' },
];

/** La clef d'un département, d'après le libellé de son groupe dans la barre :
    la correspondance se lit, elle ne se maintient pas dans un second tableau. */
export const departementDuGroupe = (groupe: string): string | undefined =>
  DEPARTEMENTS.find((d) => d.l === groupe)?.k;

/** Le département d'un écran — celui qui l'OUVRE. Gardé sous son ancien nom :
    c'est ce que lit Accès & rôles, et le nom disait déjà la bonne chose.
    Depuis le 23 novembre 2026, un écran peut porter sa propre clef (`acces`),
    distincte du département où il se range. */
export const domaineDe = (path: string): string | undefined => {
  const g = NAV.find((x) => x.items.some((i) => i.path === path));
  const it = g?.items.find((i) => i.path === path);
  return it?.acces ?? departementDuGroupe(g?.group ?? '');
};

/* LES ANCIENS DOMAINES, TELS QU'ILS ÉTAIENT LE 21 SEPTEMBRE 2026. Une case
   cochée avant ce jour ouvre encore les mêmes écrans, et seulement ceux-là.
   Cette table ne se met pas à jour : c'est une photographie, pas une règle. */
/* LA PHOTOGRAPHIE NOMME DES ÉCRANS, PAS DES ADRESSES — 1er décembre 2026. Le
   Tableau de bord vivait à `/` ; il passe à `/tableau-de-bord` et `/` est à
   Aujourd'hui (C01). « pilotage » ouvrait le Tableau de bord : il l'ouvre
   encore, à sa nouvelle adresse, et n'ouvre rien de plus. Aucune matrice ne
   portait la clef d'écran `/` ce jour-là (lu en base : 0 compte sur 3). */
export const ANCIENS_DOMAINES: Record<string, string[]> = {
  pilotage: ['/tableau-de-bord', '/bilan-mensuel', '/a-faire', '/analytics', '/cadence'],
  clients: ['/calendrier', '/appels', '/conversations', '/carnet', '/customers', '/consultations', '/demandes', '/personas', '/vitrine', '/qr-codes'],
  vente: ['/catalogue', '/caisse', '/home-rituals', '/factures', '/engagements', '/laboratoire'],
  finances: ['/synthese', '/encaissements', '/creances', '/caisses', '/coffre', '/comptes', '/prets', '/juste-prix', '/depenses', '/fournisseurs', '/salon-foyer'],
  equipe: ['/fil', '/tableau', '/mon-mois', '/personnel', '/prestataires', '/marketing', '/cercle', '/abonnements', '/recommandations', '/academie'],
  systeme: ['/parametres', '/textes', '/comptoir', '/acces', '/journal', '/branches', '/marque'],
};

/* LES ÉCRANS NÉS APRÈS LA PHOTOGRAPHIE — 28 septembre 2026. Un écran créé
   après le 21 septembre n'a pas d'ancien domaine, et ne doit pas en recevoir
   un : la table ci-dessus ne se met pas à jour. Il s'ouvre par son
   département seul. On les NOMME ici, pour que la barre et la photographie
   restent vérifiables : un écran absent des deux listes est un oubli. */
export const ECRANS_NES_APRES_LES_DEPARTEMENTS: readonly string[] = ['/la-consultation', '/regles-du-devis', '/d-ou-elles-viennent', '/tpe-de-poche', '/compte-courant', '/equilibre', '/point', '/parrainages', '/cartes-cadeaux', '/secretariat', '/centre-de-commande', '/atelier-des-contenus', '/chiffre-des-prestations', '/prets-personnel', '/entre-deux', '/discussions', '/projets', '/mes-taches', '/agents', '/avis-google', '/previsions', '/perle', '/audience', '/dictee', '/assistants', '/la-journee', '/paiements', '/pourboires', '/mtn', '/besoins', '/classement', '/demander', '/occupation', '/', '/tresorerie', '/devis-en-direct', '/repas'];

/** L'ancien domaine d'un écran, celui d'avant les départements. */
export const ancienDomaineDe = (path: string): string | undefined =>
  Object.keys(ANCIENS_DOMAINES).find((k) => ANCIENS_DOMAINES[k].includes(path));

/** Un écran est-il ouvert par un département ou un ancien domaine coché ? */
const ouvertParSonGroupe = (path: string, acces: Record<string, boolean>): boolean => {
  const d = domaineDe(path);
  if (d && acces[d] === true) return true;
  const ancien = ancienDomaineDe(path);
  return !!ancien && acces[ancien] === true;
};

/* ── OUVRIR UN ÉCRAN, PAS UN DOMAINE ────────────────────────────────────
   Cocher « Clients & Agenda » ouvrait onze écrans d'un coup — les
   consultations, les personas, la vitrine — là où un secrétaire n'a besoin
   que du calendrier, du carnet et des clientes. Une porte trop large est une
   porte ouverte.

   La matrice accepte donc les deux : la CLÉ D'UN DOMAINE ouvre tout le
   domaine, le CHEMIN D'UN ÉCRAN ouvre cet écran seul. Les chemins commencent
   par « / », les domaines non : rien ne se confond, et les réglages posés
   avant ce jour continuent de valoir. */
/* ── SALON & FOYER EST L'AFFAIRE DU COUPLE ──────────────────────────────
   Prélèvements du foyer, dette des associés, caisses indépendantes : réservé
   au SOUVERAIN, comme la paie — un gérant qui tient le comptoir n'a pas à
   lire le budget maison de Brice et Yéman. Ceci n'est qu'une garde d'écran ;
   la vraie barrière est la RLS (`is_souverain()`, migration 0038). */
/* LE CENTRE DE COMMANDE AUSSI (11 octobre 2026) : Yéman ou Brice valident,
   il porte les chiffres du mois et les décisions de la Maison. L'atelier des
   contenus de même : ce qui part au nom de la Maison passe par eux. */
/* LES PAIEMENTS (5 novembre 2026) : le souverain seul, comme la paie (la
   base garde les runs au souverain) ; Yéman ou Brice valident le mois. */
/* L'ÉQUILIBRE DU DIRIGEANT (15 décembre 2026) : le foyer et la dîme, le souverain seul. */
export const ROUTES_SOUVERAIN = ['/salon-foyer', '/equilibre', '/centre-de-commande', '/atelier-des-contenus', '/agents', '/assistants', '/paiements'];

/* Le journal dit qui fait quoi : le rendre lisible de tous changerait le
   climat de la Maison — on ne travaille pas pareil quand chaque geste est
   public. Le personnel sait qu'il existe ; la DIRECTION le consulte.
   S'OUVRE AU GÉRANT le 13 septembre 2026 (« souverain et gérant »), avec la
   trace signée par la base : sa vraie barrière est la RLS de 0092
   (`est_direction()`). L'ancien journal écrit par l'application, lui, reste
   lisible du souverain seul (0070). */
/* LES POURBOIRES DE L'ÉQUIPE (5 novembre 2026) : « réservé à la direction »,
   le choix de Yéman ; chacun lit SA part en tête de Mon mois. */
/* DEMANDER À PERLE (21 novembre 2026) : « la direction seule », le choix de
   Yéman ; la porte `ia-maison` le redit (chantier « question »). */
/* LE TPE DE POCHE (25 novembre 2026) : la direction donne et coupe les TPE ;
   la table elle-même ne se lit que par elle (RLS `est_direction`, 0246). */
/* LA TRÉSORERIE (1er décembre 2026, audit B8) : les soldes de tous les tiroirs et des comptes MTN. */
export const ROUTES_DIRECTION = ['/d-ou-elles-viennent', '/journal', '/pourboires', '/mtn', '/demander', '/tpe-de-poche', '/tresorerie'];

export const peutVoir = (
  role: string | undefined,
  path: string,
  acces: Record<string, boolean> = {},
): boolean => {
  /* LES PRÊTS AU PERSONNEL (14 octobre 2026) s'ouvrent à qui ouvre les prêts :
     la direction et le département Finances, même si le reste des RH leur
     est fermé. */
  if (path === '/prets-personnel') return peutVoir(role, '/prets', acces);
  /* LA JOURNÉE (4 novembre 2026) s'ouvre aussi à qui ouvre la Caisse : le
     journal de caisse en vient, et la personne au comptoir le perdrait
     sinon. Son département (Finances) l'ouvre comme les autres. */
  if (path === '/la-journee' && peutVoir(role, '/caisse', acces)) return true;
  if (ROUTES_SOUVERAIN.includes(path)) return role === 'souverain';
  if (ROUTES_DIRECTION.includes(path)) return role === 'souverain' || role === 'gerant';
  if (role !== 'maitre') return true;
  if (ROUTES_MAITRE.includes(path)) return true;
  /* OUVERT SAUF REFUS EXPLICITE. `undefined` vaut oui — sans quoi tous les
     comptes déjà autorisés perdraient ces écrans le jour de la mise en ligne. */
  if (ROUTES_MAITRE_FERMABLES.includes(path)) return acces[path] !== false;
  if (acces[path] === true) return true;
  return ouvertParSonGroupe(path, acces);
};

/** LES MONTANTS SE TAISENT POUR UN MAÎTRE — sauf s'il tient aussi le comptoir.
    Un secrétaire qui encaisse a besoin des prix ; un praticien qui vient
    pointer, non. C'est le domaine ouvert qui tranche, pas le rôle. */
export const voitLesPrix = (role: string | undefined, acces: Record<string, boolean> = {}): boolean =>
  role !== 'maitre'
  || acces['dept-vente-caisse'] === true || acces['dept-finances'] === true
  || acces.vente === true || acces.finances === true
  /* Ouvrir la Caisse ou les Factures sans les montants n'aurait aucun sens :
     l'écran lui-même vaut autorisation de voir les prix. */
  || acces['/caisse'] === true || acces['/factures'] === true;

/** « ENCAISSER » MÈNE À LA CAISSE — les Portes du paiement, V6 (15 décembre
    2026). Chaque « Encaisser » d'un rendez-vous ouvre désormais la vente de la
    Caisse : il ne se montre qu'à qui voit les prix ET ouvre la Caisse. Celui
    qui voyait le bouton sans avoir la Caisse était renvoyé à son accueil. */
export const peutEncaisser = (role: string | undefined, acces: Record<string, boolean> = {}): boolean =>
  voitLesPrix(role, acces) && peutVoir(role, '/caisse', acces);

/** L'écran d'accueil d'un rôle — celui vers lequel on renvoie quand la route
    demandée ne lui est pas ouverte.

    TOUT LE MONDE ENTRE PAR AUJOURD'HUI — 1er décembre 2026 (« La prochaine
    action », choix C01). La direction entrait par le Tableau de bord, un
    maître par Mon mois ; chacun ouvre désormais Aujourd'hui, avec ce que ses
    accès lui ouvrent. Le rôle reste en paramètre : les appels ne changent pas. */
export const accueilDe = (_role?: string | undefined): string => '/';

/* ══ LA BARRE EN CINQ ENTRÉES — 1er décembre 2026 ══════════════════════════
   « La prochaine action », choix C02 : cinq entrées en haut (Aujourd'hui,
   Clientes, Demandes, Rendez-vous, Conversations), le reste replié par
   département. LA DÉCISION DU 23 NOVEMBRE TIENT (« La barre claire ») : ce
   rangement ne change AUCUNE clef. Les entrées du haut restent des écrans de
   la Clientèle, les départements gardent leur libellé (la matrice les lit par
   lui) ; seuls leur ordre et leur titre DANS LA BARRE changent ici. */
export type EntreeDuHaut = {
  path: string;
  label: string;
  /** Absente de la barre du bas au téléphone, qui garde ses cinq cases (3 décembre 2026). */
  pasAuTelephone?: boolean;
};
export const ENTREES_DU_HAUT: readonly EntreeDuHaut[] = [
  { path: '/', label: 'Aujourd’hui' },
  { path: '/customers', label: 'Clientes' },
  { path: '/demandes', label: 'Demandes' },
  { path: '/calendrier', label: 'Rendez-vous' },
  /* LE DEVIS EN DIRECT, SON MODULE — 3 décembre 2026 : « Une entrée « Devis
     en direct » sous Clientes, à côté des Rendez-vous » (Yéman, maquette
     943RhFtE…, choix D1). Une sixième ligne dans la barre latérale ; la barre
     du bas au téléphone garde ses cinq cases (C02). */
  { path: '/devis-en-direct', label: 'Devis en direct', pasAuTelephone: true },
  { path: '/perle', label: 'Conversations' },
];
/** L'ordre des départements repliés, et leur titre court dans la barre. */
export const RANGEMENT_DE_LA_BARRE: readonly { groupe: string; titre: string }[] = [
  { groupe: 'Clientèle', titre: 'Clientèle' },
  { groupe: 'Atelier', titre: 'Atelier' },
  { groupe: 'Vente & Caisse', titre: 'Caisse' },
  { groupe: 'Finances', titre: 'Finances' },
  { groupe: 'Équipe', titre: 'Équipe' },
  { groupe: 'Direction', titre: 'Direction' },
  { groupe: 'Marketing & Fidélité', titre: 'Marketing' },
  { groupe: 'Système', titre: 'Système' },
];
/** Une entrée du haut est-elle « là » ? Son écran, un onglet de sa réunion,
    ou une adresse qui lui appartient (les Conversations ont deux portes). */
export const entreeAllumee = (entree: string, pathname: string): boolean => {
  if (entree === '/') return pathname === '/';
  if (pathname === entree) return true;
  const r = reunionDe(pathname);
  if (r?.hote === entree) return true;
  return entree === '/perle' && reunionDe('/conversations')?.onglets.some((o) => o.path === pathname) === true;
};

export type LaBarre = {
  haut: (EntreeDuHaut & { vers: string })[];
  groupes: { group: string; titre: string; items: TroneRoute[] }[];
};
/** CE QUE LA BARRE MONTRE À UNE PERSONNE. Les entrées du haut qu'elle peut
    ouvrir (pour une réunion, le premier onglet ouvert), puis chaque
    département replié, sans ces entrées ni les écrans hors menu. Le Shell la
    dessine ; la barre du bas du téléphone en prend le haut. */
export function laBarre(role: string | undefined, acces: Record<string, boolean> = {}): LaBarre {
  const enHaut = new Set(ENTREES_DU_HAUT.map((e) => e.path));
  const haut = ENTREES_DU_HAUT
    .map((e) => ({ ...e, vers: cheminOuvert(role, e.path, acces) ?? '' }))
    .filter((e) => !!e.vers);
  const groupes = RANGEMENT_DE_LA_BARRE
    .map(({ groupe, titre }) => ({
      group: groupe,
      titre,
      items: (NAV.find((g) => g.group === groupe)?.items ?? [])
        .filter((it) => !it.horsMenu && !enHaut.has(it.path) && cheminOuvert(role, it.path, acces) !== null),
    }))
    .filter((g) => g.items.length > 0);
  return { haut, groupes };
}

/** LES GESTES QU'ON PEUT ENCORE TENDRE À QUELQU'UN — 31 août 2026.

    LE SHELL ET LA BARRE DOIVENT RÉPONDRE LA MÊME CHOSE : c'est lui qui réserve
    les 78 px du bas (`tr-shell--barre`), elle qui les remplit. Deux règles
    écrites séparément auraient fini par diverger, et une bande vide serait
    restée sous la dernière ligne des écrans. */
export const gestesRapides = (
  role: string | undefined,
  acces: Record<string, boolean>,
): { monMois: boolean; calendrier: boolean; caisse: boolean; aucun: boolean } => {
  const monMois = role === 'maitre' && peutVoir('maitre', '/mon-mois', acces);
  const calendrier = role === 'maitre' && peutVoir('maitre', '/calendrier', acces);
  const caisse = role === 'maitre' && peutVoir('maitre', '/caisse', acces);
  return { monMois, calendrier, caisse, aucun: !monMois && !calendrier && !caisse };
};

/** LE PREMIER ÉCRAN QU'IL PEUT VOIR, ou `null` s'il n'en a aucun.

    LE PIÈGE ÉTAIT UNE BOUCLE : le Shell renvoyait vers `accueilDe(role)`, soit
    `/mon-mois` pour un maître. Le jour où l'on ferme cet écran, la redirection
    l'y renvoie, la garde le refuse, elle l'y renvoie encore — l'application
    tourne sur elle-même et personne ne peut plus entrer. On choisit donc une
    destination QU'IL PEUT ATTEINDRE, ou aucune. */
export const premierEcranVisible = (
  role: string | undefined,
  acces: Record<string, boolean> = {},
): string | null => {
  const accueil = accueilDe(role);
  if (peutVoir(role, accueil, acces)) return accueil;
  for (const g of NAV) {
    for (const it of g.items) {
      const ou = it.horsMenu ? null : cheminOuvert(role, it.path, acces);
      if (ou) return ou;
    }
  }
  return null;
};

/** OÙ MÈNE UNE RUBRIQUE DE LA BARRE (14 octobre 2026) : son chemin s'il est
    ouvert ; pour un écran réuni, le premier onglet que la personne peut
    ouvrir ; `null` si aucun. */
export const cheminOuvert = (
  role: string | undefined,
  path: string,
  acces: Record<string, boolean> = {},
): string | null => {
  const r = REUNIONS.find((x) => x.hote === path);
  if (!r) return peutVoir(role, path, acces) ? path : null;
  return r.onglets.find((o) => peutVoir(role, o.path, acces))?.path ?? null;
};
