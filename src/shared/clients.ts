import type { ChoixDeRecompense, ModeleDeCarte, ResumeParrainage, SoinOffert } from './parrainage-pur';
import type { ArchiveDesLunes, Graine } from './douze-lunes-pur';
import type { AccordDesNouvelles } from './audiences-pur';
import { createStore, useStore, uid, HOUSE_BLANK } from './store';
import { accordePour, type AccordImage } from './droit-image';
import { type EnvieKey } from './quiz';
/* Import sans cycle : accounts.ts n'importe d'ici que des TYPES (effacés à
   l'exécution) — le runtime ne boucle pas. */
import { estMineur } from './accounts';
import { cadeauxApresRemise } from './club-pur';
import type { ConnuePar } from './connue-par-pur';
import type { ChoixDuParcours } from './classement-pur';

/* Têtes couronnées — CRM 360. Toutes les entités portent `branchId` :
   la branche sélectionnée filtre tout. */

export type Client = {
  id: string;
  branchId: string;
  name: string;
  phone: string;
  /** Un second numéro, facultatif — un mari, une sœur, une ligne WhatsApp à
      part. Le premier reste le contact principal (messages, rappels) ; celui-ci
      n'est qu'un recours, appelable et joignable sur WhatsApp depuis la fiche. */
  phone2?: string;
  /** QUI RÉPOND À CHAQUE NUMÉRO — 27 octobre 2026 : « Maman », « Papa ». Sur la
      fiche d'un enfant, le rendez-vous propose de prévenir l'un ou l'autre ;
      le nom évite de choisir entre deux suites de chiffres. Facultatifs. */
  phoneNom?: string;
  phone2Nom?: string;
  email?: string;
  /** SA PROFESSION — 7 novembre 2026 (« rajoute la profession aux fiches clientes », Y.) : le métier qu'elle exerce, en clair
      (« Infirmière », « Avocate »), pour la connaître et lui parler juste. Facultative. */
  profession?: string;
  /** D'OÙ ELLE VIENT — 17 septembre 2026. Le site public dépose des prospects
      (`shared/demandes`) ; sans provenance, la Maison ne sait pas ce qui l'a
      menée à elle : ni la page, ni la campagne, ni le jour où elle a consenti.
      'whatsapp' · 9 octobre 2026 : née d'un rendez-vous pris sur WhatsApp. */
  source?: 'site' | 'consultation' | 'maison' | 'whatsapp';
  /** « COMMENT NOUS AVEZ-VOUS CONNUS ? » — 2 novembre 2026 (le socle de la
      Maison intelligente) : sa réponse au comptoir, fermée (shared/connue-par-pur),
      et le jour où elle a été notée. Autre chose que `source`, qui dit par où
      la fiche est née. */
  connuePar?: ConnuePar;
  connueParLe?: string;
  campagne?: string;
  pageOrigine?: string;
  consentementLe?: string;
  /** LES NOUVELLES DE LA MAISON — 21 octobre 2026. Oui ou non, daté, et d'où
      vient la réponse. Sans « oui », aucune campagne WhatsApp ne lui part,
      jamais (règle de WhatsApp, choix de Yéman). Les rappels, confirmations
      et reçus ne dépendent pas de cet accord. Voir `shared/audiences-pur`. */
  nouvelles?: AccordDesNouvelles;
  /** Quand la question des nouvelles a été posée sur WhatsApp : une seule fois,
      pour toujours (shared/accord-whatsapp-pur, 2 novembre 2026). */
  nouvellesDemandeesLe?: string;
  /** LE COMPTE MA COURONNE RATTACHÉ À CETTE FICHE.

      Ma Couronne reliait une cliente à son dossier par l'IDENTIFIANT : la
      fiche portait l'identifiant du compte. Cela marche pour une cliente qui
      naît en ligne, et seulement pour elle. Toutes celles que la Maison a
      inscrites elle-même au Trône portent un identifiant maison, et leurs
      rendez-vous avec — s'inscrire leur ouvrait une fiche NEUVE et vide, à
      côté de la leur, et elles ne voyaient rien de leur histoire.

      La fiche garde donc son identifiant, et c'est le compte qui vient s'y
      rattacher. Rien à re-clefer, aucun rendez-vous à déplacer. */
  authUserId?: string;
  city: string;
  /** LA VILLE DÉDUITE DU NUMÉRO — 20 novembre 2026 (« auto-remplis ce que tu
      sais », Yéman). Le pays d'un numéro étranger écrit dans `city` quand elle
      était vide (shared/classement-pur, `villeADeduire`), et le jour où il l'a
      été : jamais deux fois, même si l'équipe l'efface ensuite. */
  villeDeduiteLe?: string;
  /** LE PARCOURS CHOISI DANS LE DOSSIER — 20 novembre 2026 (Le classement).
      L'étape, le lieu, le rythme (« une » ou « deux fois par an ») et une note
      pour l'équipe : un choix posé passe avant les critères du classement. */
  parcours?: ChoixDuParcours;
  persona: string; // id de persona
  /** LA MAIN L'EMPORTE. Posé dès qu'une personne choisit l'archétype elle-même
      au CRM : la lecture automatique (`shared/persona.ts`) ne recalcule plus
      cette fiche. Sans ce verrou, l'intelligence effacerait à la nuit tombée le
      jugement qu'un maître a porté le matin — et personne ne referait deux fois
      un geste qu'une machine défait. Se relâche d'un clic sur la fiche. */
  personaFige?: boolean;
  since: string; // ISO date
  photo?: string | null;
  segments: string[];
  priceCoef: number; // Le Juste Prix — coefficient personnalisé
  loyaltyPoints: number;
  notes?: string;
  /** CE QUE LA MAISON OBSERVE D'ELLE — écrit à la main, en phrases libres.

      Le carnet dit ce qu'elle a PRIS ; il ne dira jamais comment elle l'a pris :
      si elle a demandé le prix trois fois, si elle regardait l'heure, si elle
      repart dans trois semaines. Cela, seul quelqu'un qui l'a reçue le voit.

      Lu comme un signal par `shared/persona.ts` (lexique + négation), et ce que
      la Maison y lit s'affiche sous le champ — une lecture invisible ne se
      corrige jamais. Distinct de `notes`, qui porte les notes de consultation. */
  observation?: string;
  /** SES AUTRES NOMS — 19 octobre 2026, le cahier papier rattrapé. Un surnom
      (« Steph »), une graphie du cahier (« Clarise ») : écrits quand la Maison
      rattache une ligne de cahier à cette fiche, lus par le rapprochement
      (`shared/ia-cahier-pur`) pour que la page suivante la reconnaisse seule.
      Jamais montrés à Claude. */
  aussiDit?: string[];
  archived?: boolean;
  /* LA CARTE DE MARRAINE — 28 septembre 2026. Son code (PRENOM-XXX), le
     modèle de sa carte, le résumé de ses filleules et ses soins offerts.
     Écrits par le Trône seul (useParrainageVivant, la caisse) ; la migration
     0110 les réimpose à toute autre écriture. */
  codeParrain?: string;
  carteModele?: ModeleDeCarte;
  parrainage?: ResumeParrainage;
  soinsOfferts?: SoinOffert[];
  /* LES AMBASSADRICES — 28 septembre 2026. Le code de celle qui l'a fait
     venir (posé au Trône, « Vient de la part de », ou tiré de sa réservation
     du site), et quand. Protégés par 0111. `choixRecompenses` est à ELLE :
     son choix entre un soin et une remise, écrit depuis Ma Couronne. */
  parraineePar?: string;
  parraineeLe?: string;
  choixRecompenses?: Record<string, ChoixDeRecompense>;
  /* DE MAIN EN MAIN — 9 octobre 2026 (shared/douze-lunes-pur). La Graine :
     son code, le jour de sa pose, le jour de sa Nᵉ visite, N. Une DÉCISION
     écrite par le Trône seul, jamais une déduction ; son code est le seul
     qui ouvre quelque chose (`codeActifDe`). L'archive garde ce que la fiche
     portait avant le lancement et sert au retour en arrière. Protégées par
     0124. */
  graine?: Graine;
  avantLesDouzeLunes?: ArchiveDesLunes;
  /** AU MASCULIN — 6 septembre 2026, pour les cartes de la Maison.

      Les cartes s'adressent à quelqu'un : « Chère » ou « Cher », « entourée »
      ou « entouré ». Le demander à chaque envoi, c'est se tromper une fois sur
      dix, et une carte au mauvais genre ne se rattrape pas une fois envoyée.

      ABSENT = FÉMININ, et c'est le bon défaut : presque toutes les têtes de la
      Maison le sont. Un champ, pas un segment, pour la raison habituelle. Il
      ne sert QU'À ÉCRIRE : aucun compte, aucun prix, aucune statistique ne le
      regarde. */
  auMasculin?: boolean;
  /** SA CIVILITÉ (2 octobre 2026, shared/civilite) : « Madame Naffi » dans les
      messages. Absente : Madame, ou Monsieur si la fiche est au masculin. */
  civilite?: 'madame' | 'mademoiselle' | 'monsieur';
  /** SON PRÉNOM D'USAGE (7 novembre 2026, shared/civilite `prenomDUsage`) :
      « on écrive toujours […] tout le prénom composé » (Yéman). Absent, le
      Trône le devine du nom (« Anne Marie GAYE » donne « Anne Marie ») ;
      noté, il fait foi dans chaque message, le rendez-vous et Ma Couronne. */
  prenomUsage?: string;
  /** SA LANGUE (3 octobre 2026, maquette « Ma Couronne, sombre et bilingue ») :
      celle qu'elle a choisie dans Ma Couronne, ou celle de son téléphone à
      sa première visite. Absente : français. Les messages automatiques la
      suivront quand leurs versions anglaises seront approuvées chez Meta. */
  langue?: 'fr' | 'en';
  /** SON AUTORISATION DE DROIT À L'IMAGE, signée — 6 septembre 2026.

      « Où est le contrat signé par la cliente ? » (Yéman). Les deux dates
      ci-dessous étaient posées PAR LA MAISON : c'est elle qui déclarait avoir
      demandé, pas la cliente qui avait accepté. Une case cochée par celui qui
      en profite ne vaut rien devant un litige.

      Le document, ses usages, sa signature et son terme vivent désormais dans
      `shared/droit-image`. Le juge unique est `accordePour`. */
  accordImage?: AccordImage;
  /** @deprecated Les deux dates d'avant la signature. Lues encore, pour ne pas
      perdre ce qui a été coché le matin du 6 septembre ; plus jamais écrites. */
  accordSimulation?: string;
  /** @deprecated Voir `accordImage`. */
  accordVitrine?: string;
  diaspora?: boolean;
  /** ELLE RESTE DE LA MAISON, QUOI QUE DISE LE CARNET — 11 septembre 2026.

      Le verrou de la cinquième rubrique. « Les inactives » se remplit toute
      seule en lisant l'histoire ; ce champ est le seul moyen de dire non.

      Même verrou que `personaFige` et `passagePose`, pour la même raison :
      UNE DÉCISION BAT UNE DÉDUCTION. Sans lui, la fiche ramenée à la main
      ressortirait à la passe suivante, et un bouton qui s'annule tout seul est
      pire que pas de bouton du tout.

      ABSENT = PAS DE VERROU, et c'est le bon défaut : on ne verrouille que ce
      qu'on a regardé. Se relâche d'un clic. */
  resteDeLaMaison?: boolean;
  /** ELLE A DÉFAIT SES LOCKS — 6 septembre 2026, demande de Yéman.

      SANS LOCKS, IL N'Y A RIEN À COMPTER. Une tête défaite restait dans
      « têtes non comptées » pour toujours : le compte est vide et le restera,
      et rien ne distinguait « on ne l'a pas encore comptée » de « il n'y a
      plus rien à compter ». La liste de travail portait donc un travail
      impossible, ce qui est la meilleure façon de faire cesser de la lire.

      UN CHAMP, PAS UN SEGMENT — la leçon de la Diaspora : un segment se
      renomme et s'efface depuis une liste, et le prédicat casse en silence.

      Elle continue de venir, et son argent compte comme celui des autres :
      seules les mesures de la couronne se taisent. */
  locksDefaits?: boolean;
  /** LE JOUR OÙ LA MAISON L'A SU — 20 novembre 2026. « Il y a des Gbàtà ou des
      locks défaits ailleurs » (Yéman). Sans ce jour, la marque posée à la main
      sur une tête CRÉÉE chez nous puis défaite ailleurs tombait à la passe
      suivante : la création au carnet passait pour plus récente que tout.
      Seule une création honorée APRÈS ce jour rend les locks. Date ISO (jour). */
  locksDefaitsLe?: string;
  /** Qui l'a dit, quand ce n'est pas la main du Trône (« Perle » : sa parole
      sur WhatsApp). */
  locksDefaitsPar?: string;
  /** ELLE RÈGLE POUR LES SIENS, ELLE NE SE COIFFE PAS À LA MAISON — 8 décembre
      2026. « La maman ne se coiffe pas au salon, juste la maman payeuse »
      (Yéman). Une fiche de parent payeur qui ne s'assoit jamais au fauteuil :
      elle porte le compte Ma Couronne et règle, c'est tout. Elle ne compte
      pas comme une TÊTE du foyer (barème famille : un parent et deux enfants
      font −10 %, pas −15 %), elle n'est pas posée avec les siens quand
      « elles viennent toujours ensemble », et le serveur la retire du compte
      des têtes de Ma Couronne (`nombre_de_tetes_de_mon_foyer`). Absent = elle
      se coiffe, comme toute fiche. Se dit et se relâche d'un clic, fiche ›
      Foyer, sur la fiche de la payeuse. */
  payeuseSeulement?: boolean;
  /** LA CLIENTE DE PASSAGE — venue une fois, sans relation engagée.

      On ne peut pas ne pas l'enregistrer : l'argent doit être tracé et le geste
      doit compter dans la production du maître. Mais la COMPTER comme une
      cliente fausse tout le reste — 178 têtes deviennent 400, la rétention
      s'effondre sans que rien n'ait changé dans la maison, et les relances
      partent vers des gens qui ne reviendront pas. Le tort n'est pas de les
      enregistrer, c'est de les compter.

      D'où la coupure, la même qu'entre encaisser et honorer :
      DANS le chiffre d'affaires et dans la production / les seuils du maître ;
      HORS des têtes actives, de la rétention et des relances.

      UN CHAMP, PAS UN SEGMENT. Un segment se renomme et s'efface depuis la
      liste — et le prédicat casserait en silence, comme il a failli le faire
      pour la Diaspora (`isDiaspora` lit le segment, `litSignaux` lit le champ
      `diaspora` : deux vérités pour une notion). Ici il n'y en a qu'une.

      Se lève tout seul au 2ᵉ passage (`usePassageVivant`) : là, la déduction
      est légitime — elle porte sur un fait observé, elle est revenue, et non
      sur une supposition quant à sa vie. */
  dePassage?: boolean;
  /** ELLE A DÉJÀ ÉTÉ DE PASSAGE — la mémoire de la marque (26 août).

      La marque ne savait que se lever : une facture supprimée, un rituel
      dés-honoré, et une tête revenue à UNE seule venue restait « de la Maison »,
      gonflant les têtes couronnées. La reposer sur tout le monde était exclu
      (une nouvelle inscrite n'a aucune venue sans être de passage pour autant,
      et un carnet mal chargé marquerait des fidèles).

      Ce témoin tranche : SEULE une tête qui l'a déjà été peut le redevenir, si
      ses venues retombent sous le seuil. Posé quand la marque est levée — par
      le hook comme à la main — et jamais retiré. */
  futDePassage?: boolean;
  /** LA MAIN A TRANCHÉ — 6 septembre 2026.

      `usePassageVivant` LÈVE la marque dès la deuxième venue, et il a raison :
      elle est revenue, c'est un fait observé. Mais la Maison veut parfois dire
      d'une tête qu'elle ne s'entretient pas, même vue trois fois — un dépannage,
      une accompagnante, une fiche qui n'est pas vraiment une relation. Sans ce
      verrou, le geste se défaisait tout seul à la passe suivante, et un bouton
      qui s'annule est pire que pas de bouton.

      Même verrou que `personaFige` et `jourPose` : une décision bat une
      déduction. Il se pose avec la marque, et se retire avec elle. */
  passagePose?: boolean;
  /** CE QU'ELLE PEUT EMPORTER SANS PAYER (26 août) — le plafond de crédit
      accordé à CETTE tête, en XOF. Le comptoir est prévenu quand un
      encaissement le ferait dépasser.

      ABSENT = AUCUN CRÉDIT, et c'est le bon défaut : le crédit s'accorde
      nommément, il ne se suppose pas. Une Maison qui autoriserait par défaut
      découvrirait ses créances après coup. */
  plafondCreditXof?: number;
  /** SES PRIX FERMES — un montant convenu avec ELLE, prestation par prestation.
      Clé = identifiant de prestation, valeur = prix en XOF.

      LE JUSTE PRIX EST UN COEFFICIENT, ET C'EST SA LIMITE : il multiplie ce que
      rend le barème, donc il ne sait pas dire « celle-ci paie 20 000 F, quoi
      qu'annonce le catalogue ». Pire, il s'applique à TOUTES ses prestations —
      le régler pour caler un seul geste déréglait tous les autres — et le prix
      « fixe » bougeait dès que le catalogue bougeait, puisqu'il n'était que
      proportionnel.

      Ce prix-ci est FERME : il passe AVANT le barème, le plancher, le tarif au
      lock et le coefficient (voir `personalPriceXof`). Ni son nombre de locks
      ni une révision du catalogue ne le déplacent. Une valeur ≤ 0 n'existe
      pas — un accord à zéro franc se dit « offert », pas « prix fixe ». */
  prixFixes?: Record<string, number>;
  /** SES PRIX TENUS TROIS MOIS — la bascule du 1er janvier 2027 : sa visite
      montait de plus de 10 %, chaque ligne qui monte garde son prix d'avant
      jusqu'au `jusquau`. Lus SOUS ses prix fermes (`avecLesPrixTenus`). */
  prixTenus?: { jusquau: string; services: Record<string, number>; poseLe?: string };
  /* — la couronne : partagé Trône (CRM 360) ↔ Ma Couronne (statut, suivi) — */
  crownStyle?: string; // Microlocks, Locks fines, Sisterlocks…
  /** SA LONGUEUR PAR DÉFAUT (évolution du 11 août 2026). La doctrine du 6 août
      la refusait sur la fiche — « la longueur repousse » — mais sans elle, Ma
      Couronne annonçait le prix de REPLI à une cliente dont la Maison connaît
      la longueur. Compromis : la fiche porte un POINT DE DÉPART, chaque
      rendez-vous FIGE toujours la sienne (`Appointment.longueur`) — relire un
      rituel de mars ne le retarife jamais — et le comptoir corrige à
      l'arrivée si elle a poussé. Mêmes valeurs que `LongueurId` (catalog). */
  longueur?: 'court' | 'mi-long' | 'long';
  lockCount?: number; // nombre de locks
  /** ── LES COMPTAGES POSÉS DEPUIS LA FICHE — 5 septembre 2026 ─────
      « Inclure le comptage de locks de manière indépendante au fil. Parfois je
      compte juste le total, pas le devant gauche, droite, derrière gauche,
      derrière » (Yéman).

      LE FIL EXIGE QUATRE QUADRANTS. C'est la bonne façon de compter une tête
      qu'on recompte quart par quart — et c'est trop demander quand on a juste
      le total en main. Un geste qui exige plus que ce qu'on sait finit par ne
      pas être fait, et le chiffre reste dans une note.

      UNE SEULE SÉRIE, DEUX ORIGINES : ces comptages-ci se lisent avec ceux du
      Fil (`serieDesComptages`), jamais à côté. `lockCount` reste le chiffre
      courant que tout le tarif consulte. */
  comptages?: ComptageLocks[];
  /** ── LE JOUR OÙ SON PROGRAMME DE POUSSE S'OUVRE — 5 septembre 2026 ─
      « Je dois voir le programme de pousse et modifier moi-même quand il doit
      s'ouvrir » (Yéman).

      IL S'OUVRAIT SUR LE DERNIER VÍVÍVÓ™ HONORÉ, et sur lui seul. Deviner
      juste ne suffit pas : une tête qui commence son programme après une
      conversation, ou le jour d'une reprise, n'a rien à quoi s'accrocher — et
      la Maison ne pouvait ni l'ouvrir ni le décaler.

      POSÉ, IL FAIT LOI. C'est une décision, et une décision passe avant une
      déduction. Absent, on retombe sur le VÍVÍVÓ™, qui reste juste neuf fois
      sur dix. */
  programmeDepuis?: string;
  /** SON ÉCART AUX PROTOCOLES DE LA MAISON — 6 septembre 2026.

      « Un pour la Maison, ajustable par tête » (arbitrage). Les jours, et rien
      d'autre : les soins restent ceux de la doctrine, sinon la Maison finirait
      avec trois cents protocoles que personne ne tient à jour.

      Un tableau parallèle aux étapes. Une case vide, ou égale au jour de la
      Maison, ne fait pas un écart. */
  ecartProtocole?: { couleur?: number[]; pousse?: number[] };
  /** LA MAISON A TRANCHÉ SON JOUR — 6 septembre 2026.

      Le jour favori se déduit de ses venues et se pose tout seul quand la
      fiche est muette. Mais une déduction ne doit JAMAIS revenir sur une
      décision : sans cette marque, une Maison qui remet « n'importe quel
      jour » le verrait se remplir à nouveau à la visite suivante, sans
      comprendre pourquoi. Vrai dès qu'une main touche le sélecteur. */
  /** SES JOURS — 6 septembre 2026, un ou deux.

      « Si elle a fait 4 fois le mardi et 4 fois le mercredi, sélectionne
      les deux : la cadence peut proposer l'un ou l'autre » (Yéman).

      DEUX AU PLUS. Trois jours ne sont plus une préférence, c'est une
      disponibilité — et la prédiction retomberait sur n'importe quel
      jour, ce qu'elle faisait déjà quand le champ était vide.

      `jourPrefere` reste lu pour les fiches d'avant, jamais écrit :
      `joursDeLaTete` est le seul juge. */
  joursPreferes?: number[];
  jourPose?: boolean;
  /** LA MAISON A POSÉ SA COURONNE À LA MAIN — 6 septembre 2026.

      « Quand une prestation de VÈKPÈ est choisie, remplir automatiquement
      la date de la couronne. Quand la date est modifiée, la réajuster »
      (Yéman). Le rattrapage du 19 août était IDEMPOTENT : il n'écrivait
      que sur une fiche muette, donc déplacer le rituel de création ne
      bougeait plus rien.

      La couronne suit désormais son premier VÈKPÈ honoré, et se réaligne
      quand il change. Cette marque est la seule chose qui l'arrête : une
      date posée par la Maison ne se réécrit jamais. */
  crownPose?: boolean;
  /** LES PROTOCOLES QUE LA MAISON LUI A POSÉS — 6 septembre 2026.

      « Allow me to add new protocoles and attribute it to clients. » La
      clé est l'identifiant du protocole, la valeur le jour où il s'ouvre
      pour elle. Un protocole sans date posée ne la concerne pas, à moins
      qu'une de ses prestations déclenchantes n'ait été honorée.

      `programmeDepuis` reste à part : c'est l'ouverture du programme de
      pousse, née avant cette liste, et trois écrans la lisent déjà. */
  protocolesPoses?: Record<string, string>;
  /** LE NOMBRE DE LOCKS QU'ELLE DÉCLARE ELLE-MÊME au tunnel de réservation,
      tant que la Maison n'a pas compté (`lockCount` vide). Il ne sert qu'à la
      DURÉE du créneau — jamais au prix : une cliente ne peut pas s'auto-tarifer.
      Le comptage de la Maison, quand il arrive, l'emporte sans discussion. */
  lockCountDeclare?: number;
  /** SA COURONNE : DES LOCKS, OU LE CHEVEU LIBRE — 7 décembre 2026.
      « Les clientes qui n'ont pas de locks, quand elles se connectent sur Ma
      Couronne, devraient juste voir des services du cheveu afro, pas de
      locks » (Yéman). Dit par la Maison sur la fiche, ou par la cliente
      elle-même (Ma Couronne, Profil et tunnel de réservation). ABSENT = la
      Maison ne sait pas, et un inconnu ne restreint rien ; les locks comptées
      ou déclarées disent alors « locks » d'elles-mêmes. Le juge est
      `verdictCheveu` (shared/cheveu-libre-pur). */
  cheveu?: 'locks' | 'libre';
  /** ── LA MARGE DE CALIBRE — 1er septembre 2026 ──────────────────
      « Une marge de 10 locks que je peux appliquer ou non sur la fiche des
      clientes pour qu'elles ne paient pas le prix supérieur » (Yéman).

      Portée à QUINZE locks le 1er septembre. Le chiffre vit dans
      `MARGE_CALIBRE_LOCKS`, jamais recopié ici.

      À 350 locks elle est Micro, à 351 elle est Nano et paie un cran plus
      cher pour UN lock. Le comptage n'a pas cette précision : deux personnes
      qui comptent la même tête ne tombent pas au lock près.

      ABSENT = PAS DE MARGE. C'est un geste qui se donne tête par tête, il ne
      s'applique jamais tout seul. Voir `calibreDeLaTete`. */
  margeCalibre?: boolean;
  crownSince?: string; // ISO — naissance de la couronne (≠ since, date d'entrée au CRM)
  /** LE JOUR OÙ ELLE PEUT VENIR — 16 août 2026, demande de Yéman : « il y a
      des clientes qui ne veulent venir que le samedi ». Un chiffre de la
      semaine JavaScript (0 = dimanche … 6 = samedi).

      Il ne BLOQUE rien : le comptoir pose un rendez-vous le jour qu'il veut, et
      elle réserve le créneau qu'elle veut sur Ma Couronne. Il commande la
      PRÉDICTION — « quand la Maison l'attend » se pose alors sur son jour, au
      premier qui suit l'échéance. Prédire un mardi à qui ne vient que le
      samedi, c'était relancer sur une date qu'elle allait refuser. */
  jourPrefere?: number;
  /** ══ SA CADENCE, ET LA REPRISE AUTOMATIQUE — 3 septembre 2026 ═══════

      « Lorsque je finis un RDV pour une cliente, est-ce que le RDV suivant,
      selon la programmation 4, 6, 8 ou 10 semaines, une fois coché, peut
      automatiquement poser le RDV suivant ? » (Yéman).

      LE RYTHME VIT SUR LA TÊTE, PAS SUR LE RENDEZ-VOUS. C'est une propriété
      d'elle — sa pousse, ses habitudes, son emploi du temps — et la reposer à
      chaque clôture reviendrait à la redemander douze fois par an.

      `rythmeSemaines` seul ne fait RIEN : il informe. C'est `repriseAuto` qui
      arme le geste. Les séparer laisse noter la cadence d'une tête sans lui
      poser des rendez-vous dans le dos, ce qui est le cas le plus fréquent. */
  rythmeSemaines?: number;
  repriseAuto?: boolean;
  /* LA REPRISE EST DEVENUE LE DÉFAUT — 9 septembre 2026. Dès qu'une cadence
     se lit (posée à la main, ou observée sur ses venues), la clôture pose le
     rendez-vous suivant. Ce champ est l'interrupteur INVERSE : il coupe la
     reprise pour cette tête. `repriseAuto` n'est plus lu nulle part — gardé
     pour les fiches qui le portent, jamais réécrit. */
  sansRepriseAuto?: boolean;
  /** PAS DE PAPIER PAR WHATSAPP — 4 novembre 2026 (« trop de messages »,
      Yéman) : ni le reçu d'un règlement ni la facture à régler ne partent
      seuls vers elle. La case de l'encaissement et celle de la Caisse sont
      décochées pour elle ; seul un renvoi exprès (« Renvoyer la facture »)
      part. Elle vaut pour la fiche qui reçoit le papier (la payeuse). */
  sansPapiersWa?: boolean;
  /** PASSE AU COMPTOIR — 6 novembre 2026 (« Terminer et régler », arbitrage
      de Yéman : « toutes les clientes ; une case "Passe au comptoir" sur la
      fiche pour l'éteindre »). Cochée, elle ne termine ni ne règle elle-même :
      ni le bouton de Ma Couronne, ni celui du site, ni le lien du WhatsApp de
      la Maison. La règle : shared/terminer-et-regler-pur.ts (`porteDeLaFin`). */
  passeAuComptoir?: boolean;
  /** FICHE D'ESSAI : 7 novembre 2026 (« des RDV test qui ne vont pas dans
      notre liste de RDV, ni dans le chiffre d'affaires », Yéman). Cochée par la
      direction : tout ce qui appartient à cette cliente (rendez-vous, pièces,
      versements, abonnements, avis) marche comme pour une vraie, mais ne compte
      nulle part dans la gestion. La règle : shared/essai-pur.ts. */
  essai?: boolean;
  /** LA REMISE DU RITUEL COMPLET — 5 novembre 2026 (« Celles que je coche »,
      Yéman) : quand elle fait le shampoing et la reprise au même rituel, le
      geste de la Maison réservé aux fiches cochées s'applique (5 000 F sur le
      shampoing). Voir `GesteOffert.fichesCochees`. */
  remiseDuRituelComplet?: boolean;
  preferredMaster?: string;
  recoProductId?: string; // produit de la Gamme recommandé par la maison — affiché au Carnet de Suivi
  /** CE QU'ELLE EST VENUE CHERCHER, dit par elle au quiz de Ma Couronne
      (longueur · éclat · protection · changement). La DERNIÈRE seulement : une
      envie est du jour, pas une étiquette qu'on empile — `envieAt` dit quand
      elle l'a dite, pour qu'une réponse de mars ne passe pas pour celle
      d'aujourd'hui. Écrite par la cliente, jamais par la Maison. */
  envie?: EnvieKey;
  envieAt?: string; // ISO
  birthday?: string; // ISO — anniversaire de la cliente (voir joursAvantAnniversaire)
  birthdayGiftAt?: string; // ISO — date du dernier cadeau anniversaire envoyé
  /** LE CLUB DES PETITES COURONNES — 21 octobre 2026 : les cadeaux de palier
      remis, par palier (1, 3, 6, 10), avec le jour et la main. Le reste du
      Club se lit sur ses rendez-vous (`club-pur.ts`), rien d'autre ne s'écrit. */
  clubCadeaux?: Record<string, { le: string; par?: string }>;
  geo?: { lat: number; lng: number }; // position GPS partagée (livraison Ma Couronne)
  /** Compte famille auquel la cliente est rattachée (ex. Famille A.). Le
      porte-monnaie d'avoir et le paiement des factures vivent alors sur le compte
      famille — c'est le parent payeur qui règle. Absent = compte individuel. */
  familyId?: string;
  /** Modules de Ma Couronne DÉSACTIVÉS pour cette cliente (réglés à la Vitrine du
      Trône) : 'reserver' · 'compose' · 'suivi' · 'gamme' · 'cercle' · 'offres'.
      Absent/vide = tout est ouvert. Accueil et Profil ne se coupent jamais. */
  hiddenModules?: string[];
  /** SON TAPIS DE CUIVRE (12 août) : les masques INDIVIDUELS de la vitrine —
      ateliers, prestations et produits que la régie éteint POUR ELLE. La
      config globale du miroir reste le socle de la Maison ; ces masques s'y
      ajoutent. Le juge unique est `catalogueVisiblePour` (shared/bridges). */
  vitrineMasques?: { categories?: string[]; services?: string[]; products?: string[]; plans?: string[] };
};

/** Compte famille — regroupe plusieurs clientes sous un même compte payeur. */
/** UN COMPTAGE POSÉ AU COMPTOIR : un jour, un total, et de quoi s'en souvenir. */
export type ComptageLocks = {
  /** Le jour où l'on a compté, pas celui de la saisie : on compte au fauteuil
      et l'on saisit parfois le soir. */
  iso: string;
  locks: number;
  /** LA LONGUEUR D'UNE MÈCHE TÉMOIN, EN CENTIMÈTRES — 5 septembre 2026.

      « Donner aux clients des informations sur la pousse de leurs locks suite à
      un resserrage » (Yéman).

      LA FICHE NE CONNAÎT QUE COURT · MI-LONG · LONG, et l'on ne trace pas une
      pousse avec trois marches : entre deux resserrages une couronne gagne deux
      ou trois centimètres, et les trois marches ne bougent pas d'un cran en un
      an.

      ELLE SE PREND DANS LE MÊME GESTE QUE LE COMPTAGE : demander une seconde
      visite au fauteuil pour un seul chiffre, c'est s'assurer qu'il ne sera
      jamais pris. Facultative — un comptage sans elle reste un comptage. */
  longueurCm?: number;
  note?: string;
  par?: string;
};

export type Family = {
  id: string;
  branchId: string;
  name: string; // « Famille A. »
  payerClientId?: string; // le parent payeur (une des clientes rattachées, ou une fiche dédiée)
  note?: string;
  /** LA REMISE FAMILLE (%) — l'avantage du compte, posé d'office sur les
      rendez-vous de ses membres (HORS FORFAITS, déjà réduits) et nommé
      « Remise famille » partout où il s'écrit (modale RDV, facture).
      ABSENT = le BARÈME DU FOYER décide (1 enfant → 10, 2 et plus → 15).
      Un taux posé est une remise PERSONNALISÉE et fait foi ;
      0 = ce compte n'a pas de remise. Le juge unique est `remiseFamillePct`. */
  remisePct?: number;
  /** « ELLES VIENNENT TOUJOURS ENSEMBLE » — 4 novembre 2026 (le parcours du
      foyer, arbitrage 5). Cochée, poser pour une tête ajoute les autres à la
      même heure, sur l'autre fauteuil, avec les gestes de leur âge et un
      `foyerId` commun. ABSENTE = la règle d'avant, chacune à part. Le juge
      est `compagnesAPoser` (shared/foyer-pur.ts). */
  toujoursEnsemble?: boolean;
};

/** SES JOURS, D'OÙ QU'ILS VIENNENT — 6 septembre 2026.

    Un seul juge pour la liste neuve et le champ d'hier : sans lui, deux
    lectures d'une même préférence finiraient par diverger, et la prédiction ne
    tomberait pas au même endroit selon l'écran. */
export const joursDeLaTete = (
  c: Pick<Client, 'joursPreferes' | 'jourPrefere'>,
): number[] => {
  if (c.joursPreferes && c.joursPreferes.length > 0) return c.joursPreferes.slice(0, 2);
  return c.jourPrefere === undefined ? [] : [c.jourPrefere];
};

/** DEPUIS QUAND ELLE EST À LA MAISON — 6 septembre 2026.

    « Le nombre de jours où le client est dans la Maison dépend du RDV le plus
    ancien dans la plateforme, pas de la date d'inscription » (Yéman).

    `since` EST LA DATE OÙ LA FICHE A ÉTÉ CRÉÉE, pas celle où elle est devenue
    cliente. La reprise de 2025 l'a rendu criant : une tête venue douze fois en
    2025 s'affichait « à la Maison depuis 6 jours », parce que sa fiche datait
    de la semaine dernière. Une ancienneté fausse fausse tout ce qui s'y
    appuie — la fidélité qu'on croit devoir, le ton qu'on prend au téléphone.

    ON GARDE LA PLUS ANCIENNE DES DEUX. Le carnet fait foi quand il remonte plus
    loin ; `since` reste quand aucun rituel n'a encore eu lieu, ou quand la
    fiche est plus vieille que le premier rendez-vous — une cliente inscrite en
    janvier et venue en mars est cliente depuis janvier.

    UN RITUEL ANNULÉ COMPTE : il n'a pas eu lieu, mais il prouve qu'on se
    connaissait ce jour-là. */
export const depuisQuandALaMaison = (
  client: Pick<Client, 'id' | 'since'>,
  venues: readonly { clientId: string; date: string }[],
): string | undefined => {
  let plusVieux = client.since || undefined;
  for (const a of venues) {
    if (a.clientId !== client.id || !a.date) continue;
    if (!plusVieux || a.date < plusVieux) plusVieux = a.date;
  }
  return plusVieux;
};

/** Le plafond du barème — et le taux proposé par défaut dans l'éditeur. */
export const REMISE_FAMILLE_DEFAUT = 15;

/** LE juge de la remise famille — toute surface qui l'applique passe par ici.
    Pas de famille → 0. Un taux POSÉ fait foi (personnalisé, 0 = coupée).
    Famille muette → LE BARÈME DU FOYER (14 août, décision de Yéman) :
    1 enfant mineur rattaché → 10 %, 2 et plus → 15 %, aucun → 0.
    Elle ne porte JAMAIS sur les forfaits — déjà réduits par construction ;
    ce sont les surfaces d'application qui excluent leur part (part hors
    forfaits × taux, en francs exacts). */
/* ══ LE FOYER, POUR TOUTES LES TÊTES — 10 octobre 2026 ══════════════════
   La genèse des prix, décision de Yéman au sélecteur : « dès la deuxième tête
   du foyer, adulte ou enfant : 10 % ; dès la troisième : 15 % ». Deux sœurs,
   une mère et sa grande fille n'avaient rien : seuls les enfants mineurs
   ouvraient le barème. Les têtes se comptent PAYEUR COMPRIS, rattaché ou non
   (un parent et un enfant gardent leurs 10 %, un parent et deux enfants leurs
   15 % : personne ne perd rien). */
export const baremeDuFoyer = (tetes: number): number => (tetes >= 3 ? 15 : tetes === 2 ? 10 : 0);
/** ELLE S'ASSOIT AU FAUTEUIL : ni archivée, ni « payeuse seulement ». */
export const seCoiffe = (c: Pick<Client, 'archived' | 'payeuseSeulement'>): boolean =>
  !c.archived && c.payeuseSeulement !== true;

/** Les têtes d'un foyer : ses membres non archivés, et son payeur. UNE PAYEUSE
    QUI NE SE COIFFE PAS N'EST PAS UNE TÊTE (8 décembre 2026) : rattachée ou
    désignée, elle ne compte pas. */
export const nombreDeTetesDuFoyer = (
  f: Pick<Family, 'id' | 'payerClientId'>,
  clients: readonly Pick<Client, 'id' | 'familyId' | 'archived' | 'payeuseSeulement'>[],
): number => {
  const tetes = new Set(clients.filter((c) => c.familyId === f.id && seCoiffe(c)).map((c) => c.id));
  if (f.payerClientId) {
    const p = clients.find((c) => c.id === f.payerClientId);
    if (!p || seCoiffe(p)) tetes.add(f.payerClientId);
  }
  return tetes.size;
};

export const remiseFamillePct = (
  f: Family | null | undefined,
  clients: readonly Pick<Client, 'id' | 'familyId' | 'birthday' | 'archived' | 'payeuseSeulement'>[],
  aujourdhui: string,
  /* LA RÈGLE DU FOYER, OU CELLE D'HIER (10 octobre 2026). Ma Couronne ne voit
     que ce que le serveur lui montre : un payeur y voit ses enfants mineurs,
     jamais une sœur adulte. Elle compterait donc moins de têtes que le
     comptoir et annoncerait une autre remise. Elle garde la règle des
     mineurs jusqu'à ce que le serveur lui donne le compte exact (kit de
     janvier) ; le Trône, qui voit tout le foyer, applique la nouvelle. */
  regle: 'foyer' | 'mineurs' = 'foyer',
): number => {
  if (!f) return 0;
  const p = Number(f.remisePct);
  if (Number.isFinite(p)) return Math.max(0, Math.min(100, Math.round(p)));
  if (regle === 'foyer') return baremeDuFoyer(nombreDeTetesDuFoyer(f, clients));
  const enfants = clients.filter((c) =>
    c.familyId === f.id && c.id !== f.payerClientId && !c.archived && estMineur(c, aujourdhui)).length;
  return enfants >= 2 ? 15 : enfants === 1 ? 10 : 0;
};

/** LA REMISE FAMILLE QUAND LE SERVEUR DONNE LE COMPTE (0127) : Ma Couronne ne
    voit pas une sœur adulte, le serveur lui rend le nombre de têtes de son
    foyer. Un taux posé sur le compte l'emporte, comme partout. */
export const remiseFamillePourTetes = (f: Family | null | undefined, tetes: number): number => {
  if (!f) return 0;
  const p = Number(f.remisePct);
  if (Number.isFinite(p)) return Math.max(0, Math.min(100, Math.round(p)));
  return baremeDuFoyer(tetes);
};

/** Styles de couronne par défaut — la liste est éditable (crownStylesStore).
    LA NOMENCLATURE DE LA MAISON (Yéman, 13 août) : la finesse des locks,
    du plus épais au plus fin — les mêmes mots que les calibres du Juste
    Prix, plus les Traditionnelles. La liste d'usine du prototype proposait
    des couronnes que le salon ne pratique pas. */
export const CROWN_STYLES_DEFAULT = [
  'Jumbo', 'Traditionnelles', 'Medium', 'Mini', 'Micro', 'Nano', 'Galaxy',
];

/** Liste gérable des styles de couronne (Paramètres / CRM), synchronisée Supabase. */
export const crownStylesStore = createStore<string[]>('mnd_crown_styles', CROWN_STYLES_DEFAULT);
export const useCrownStyles = () => useStore(crownStylesStore);

/** Segments de clientèle par défaut — la liste est éditable (segmentsStore). */
export const SEGMENTS_DEFAULT = [
  'Prospect', 'VIP', 'Abonnée', 'Nouvelle', 'Diaspora', 'Famille', 'Cercle', 'Régulier', 'Dormante', 'Ma Couronne',
];

/** Liste gérable des segments de clientèle (Paramètres / CRM), synchronisée Supabase. */
export const segmentsStore = createStore<string[]>('mnd_segments', SEGMENTS_DEFAULT);
export const useSegments = () => useStore(segmentsStore);

/** Alias rétro-compatible (liste par défaut). Préférer `useCrownStyles()`. */
export const CROWN_STYLES = CROWN_STYLES_DEFAULT;

export type Persona = {
  id: string;
  name: string;
  essence: string; // une phrase — comment la maison l'accueille
  builtin: boolean;
  /** CE QUE LE QUIZ PROPOSE AUX TÊTES DE CET ARCHÉTYPE, envie par envie.

      La désignation vivait à la Régie, une seule pour toute la Maison : la même
      réponse à une Initiée qui découvre et à une Souveraine de dix ans. Elle
      vit ici parce qu'un persona, c'est précisément ce qui distingue une
      cliente d'une autre — six réglages au lieu de cent quatre-vingt-six, et
      une nouvelle cliente hérite du sien dès qu'elle est classée.

      Rien de désigné = on retombe sur la Régie (`VitrineConfig.recoParEnvie`),
      puis sur rien du tout. Voir `shared/reco.ts` pour la cascade complète. */
  recoParEnvie?: Partial<Record<EnvieKey, string>>;
};

/* ---------- Gestion des segments — la liste ET les fiches taguées ----------
   Un segment n'existe pas qu'en liste : il est recopié dans `client.segments`.
   Toute opération sur la liste doit donc décider du sort des fiches, sinon on
   laisse des libellés orphelins que plus rien ne sait retrouver. */

/** Ajoute un segment (trim + dédoublonnage insensible à la casse). */
export function addSegment(name: string): void {
  const t = name.trim();
  if (!t) return;
  segmentsStore.set((prev) => (prev.some((s) => s.toLowerCase() === t.toLowerCase()) ? prev : [...prev, t]));
}

/** Renomme un segment PARTOUT : la liste et les fiches déjà taguées.
    Sans la migration des fiches, un renommage laisserait chaque cliente porter
    l'ancien libellé — absent de la liste, donc introuvable et infiltrable. */
export function renameSegment(from: string, to: string): void {
  const next = to.trim();
  if (!next || next === from) return;
  /* Le renommage peut faire tomber sur un segment existant : on dédoublonne
     plutôt que de créer deux entrées identiques. */
  segmentsStore.set((prev) => Array.from(new Set(prev.map((s) => (s === from ? next : s)))));
  clientsStore.set((prev) =>
    prev.map((c) =>
      c.segments.includes(from)
        ? { ...c, segments: Array.from(new Set(c.segments.map((s) => (s === from ? next : s)))) }
        : c,
    ),
  );
}

/** Retire un segment de la liste. `alsoFromClients` le retire aussi des fiches
    (sinon elles le gardent — c'est une trace, pas une erreur). */
export function removeSegment(name: string, alsoFromClients = false): void {
  segmentsStore.set((prev) => prev.filter((s) => s !== name));
  if (!alsoFromClients) return;
  clientsStore.set((prev) =>
    prev.map((c) => (c.segments.includes(name) ? { ...c, segments: c.segments.filter((s) => s !== name) } : c)),
  );
}

/** Persona d'accueil — toute nouvelle tête couronnée entre par là, avant que la
    maison ne la nomme autrement. `builtin` : fourni par la maison, pas né de l'usage. */
export const INITIE_PERSONA: Persona = {
  id: 'p-initie',
  name: 'Initiée',
  essence: 'Elle franchit le seuil, la maison l’accueille, l’observe, et attend de la connaître.',
  builtin: true,
};

/* Maison neuve — une seule exception à la coquille vierge : le persona d'accueil,
   sans quoi une nouvelle fiche naîtrait sans identité. */
export const PERSONAS_SEED: Persona[] = [INITIE_PERSONA];

/* Reconnaît le persona d'accueil quelle que soit sa graphie (Initié / Initiée /
   Initie) : une maison déjà en service peut avoir créé le sien à la main. */
const isInitie = (p: Persona): boolean =>
  p.id === INITIE_PERSONA.id || /^\s*initi/i.test(p.name);

/** Id du persona d'accueil s'il existe — n'écrit JAMAIS. À utiliser partout où
    le code peut tourner côté cliente : la RLS réserve l'écriture des personas
    au personnel, une tentative depuis Ma Couronne serait rejetée. */
export const initiePersonaId = (): string => personasStore.get().find(isInitie)?.id ?? '';

/** Garantit le persona d'accueil et renvoie son id (idempotent).
    ÉCRIT si absent → réservé au Trône (personnel). */
export function ensureInitiePersona(): string {
  if (HOUSE_BLANK) return ''; // Maison à blanc — aucune semence
  const existing = initiePersonaId();
  if (existing) return existing;
  personasStore.set((prev) => [...prev, INITIE_PERSONA]);
  return INITIE_PERSONA.id;
}

/* ── LES PRIX CONVENUS — 22 août 2026 ───────────────────────────────
   Un prix convenu (`prixFixes`) est un accord passé avec UNE tête, prestation
   par prestation : il passe AVANT le barème, le plancher, le tarif au lock et
   le Juste Prix. C'est un engagement de la Maison — et un engagement se relit.

   UN SEUL PRÉDICAT POUR TOUTE LA MAISON, comme `estDePassage` : le filtre du
   CRM, un futur relevé des accords et tout écran qui posera la question
   doivent répondre le même nombre. Deux comptages, ce serait deux vérités.

   Une valeur ≤ 0 n'est pas un accord : à zéro franc, cela se dit « offert »,
   pas « prix fixe ». Une fiche dont tous les accords ont été remis à zéro sort
   donc de la liste d'elle-même, sans qu'on ait à nettoyer le champ. */
export const comptePrixConvenus = (c: Pick<Client, 'prixFixes'>): number =>
  Object.values(c.prixFixes ?? {}).filter((v) => typeof v === 'number' && v > 0).length;

export const aUnPrixConvenu = (c: Pick<Client, 'prixFixes'>): boolean =>
  comptePrixConvenus(c) > 0;

/** Nombre de venues honorées à partir duquel une tête cesse d'être de passage. */
export const VENUES_POUR_REVENIR = 2;

export type TetePassage = Pick<Client, 'id' | 'dePassage' | 'futDePassage' | 'passagePose'>;

/** CE QUE LA MARQUE « DE PASSAGE » DOIT DEVENIR (26 août) — décision PURE, pour
    qu'elle soit éprouvée par un harnais plutôt que devinée dans un effet React.

    Trois mouvements, et pas un de plus :
    · elle revient (≥ seuil) → la marque se lève, et la Maison s'en souvient ;
    · elle retombe (< seuil) ET l'a déjà portée → la marque revient ;
    · elle la porte sans souvenir → on note le souvenir, sans rien changer.

    Une tête qui n'a JAMAIS été de passage n'est jamais marquée par cette
    machine : c'est ce qui protège les nouvelles inscrites et les fidèles dont
    le carnet aurait mal chargé. */
export function mouvementsDePassage(
  clients: readonly TetePassage[],
  venuesDe: (id: string) => number,
  seuil: number = VENUES_POUR_REVENIR,
): { promues: Set<string>; rendues: Set<string>; aMemoriser: Set<string> } {
  const promues = new Set<string>();
  const rendues = new Set<string>();
  const aMemoriser = new Set<string>();
  for (const c of clients) {
    /* CE QUE LA MAIN A POSÉ, LA MACHINE N'Y TOUCHE PAS. Sans ce verrou, une
       tête marquée de passage à la main redevenait « de la Maison » à la passe
       suivante dès qu'elle avait deux venues — le geste se défaisait tout
       seul, et personne ne comprenait pourquoi. */
    if (c.passagePose) continue;
    const venues = venuesDe(c.id);
    if (horsDesTetes(c)) {
      if (venues >= seuil) promues.add(c.id);
      else if (!c.futDePassage) aMemoriser.add(c.id);
    } else if (c.futDePassage && venues < seuil) {
      rendues.add(c.id);
    }
  }
  return { promues, rendues, aMemoriser };
}

/* ---------- Les clientes de passage, sans locks, d'ailleurs, endormies ----------
   Leurs prédicats vivent dans `clients-pur.ts` depuis le 27 octobre 2026 : la
   fonction serveur de l'Assistant Maison les lit sans la synchronisation. Ils
   restent exportés d'ici, aucun écran ne change d'import. */
import { aDefaitSesLocks, dortDepuisLongtemps, estDePassage, estDiaspora, horsDesTetes, MOIS_AVANT_SORTIE, moisAvant } from './clients-pur';
export { aDefaitSesLocks, dortDepuisLongtemps, estDePassage, estDiaspora, horsDesTetes, MOIS_AVANT_SORTIE, moisAvant };


/* ── CE QU'ELLE AUTORISE — 6 septembre 2026 ───────────────────
   Décidé AVANT l'outil qui s'en servira : « le consentement d'abord, l'IA plus
   tard » (Yéman).

   DEUX ACCORDS, PAS UN. Montrer sa photo dans la vitrine de la Maison et
   l'envoyer à un service d'images à l'étranger ne se demandent pas ensemble :
   une cliente peut très bien accepter d'être montrée au salon et refuser que son
   visage sorte du pays. Un seul interrupteur pour les deux lui ferait dire oui
   à ce qu'elle n'a pas lu.

   ILS PORTENT LEUR DATE, pas un booléen. Un consentement sans date ne se
   défend pas : on ne saurait ni quand il a été donné, ni sur quelle version de
   ce qu'on lui expliquait. La date est la preuve, pas la pastille allumée.

   LE JUGE EST UNIQUE, et tout ce qui publiera ou simulera devra y passer. Une
   fonctionnalité qui interrogerait le champ directement finirait par oublier
   l'autre. */

export type QuoiAccorde = 'simulation' | 'vitrine';

/* Le document signé vit dans son propre fichier : il porte un texte, des
   articles et un terme, et rien de tout cela n'a sa place dans le modèle des
   fiches. */


export const accordDonneLe = (
  c: { accordSimulation?: string; accordVitrine?: string },
  quoi: QuoiAccorde,
): string | undefined => {
  const d = quoi === 'simulation' ? c.accordSimulation : c.accordVitrine;
  return d && d.trim() ? d : undefined;
};

/** A-T-ELLE ACCORDÉ CET USAGE ? LE JUGE UNIQUE de toute la Maison.

    Il lit d'abord le document signé, et retombe sur les deux anciennes dates
    pour les fiches cochées avant qu'il existe : perdre un accord déjà donné
    obligerait à redemander à des clientes qui ont déjà dit oui. Rien n'écrit
    plus ces dates-là. */
export const aAccorde = (
  c: { accordImage?: AccordImage; accordSimulation?: string; accordVitrine?: string },
  quoi: QuoiAccorde,
  o: { mineure?: boolean } = {},
): boolean => {
  if (c.accordImage) {
    return accordePour(c.accordImage, quoi === 'simulation' ? 'simulation' : 'vitrine', o);
  }
  return accordDonneLe(c, quoi) !== undefined;
};


/* ══ LES INACTIVES — LA CINQUIÈME RUBRIQUE · 11 septembre 2026 ═══════
   « Quand une cliente a fait le Gbata, le défaisage, elle n'a plus de locks
   donc ce n'est plus une cliente de l'atelier MND. Il faut les sortir et leur
   créer une rubrique. Même chose pour les clients qui ont déjà fait plus de
   5 mois sans venir au salon et qui ne sont pas de la diaspora. » (Yéman).

   SORTIR N'EST PAS EFFACER. C'est la coupure de la cliente de passage, mot
   pour mot : le tort n'est pas de les garder, c'est de les COMPTER. Elle sort
   des têtes couronnées, de la rétention, des prédictions et des relances ;
   elle reste dans le chiffre d'affaires, dans la production de la maîtresse
   qui l'a reçue, dans son carnet et dans la recherche. Réécrire le passé
   parce que la relation s'est arrêtée ferait mentir tous les mois clos.

   DEUX RAISONS, JAMAIS CONFONDUES, parce qu'elles ne commandent pas le même
   geste : celle qui n'a plus de locks peut aller au STUDIO (les tresses, le
   cheveu libre, les grands jours n'en demandent pas) ; celle qui dort en
   porte encore, et lui proposer des tresses serait lui dire qu'on a renoncé
   à sa couronne.

   LA DIASPORA EST ÉPARGNÉE PAR LA SECONDE, PAS PAR LA PREMIÈRE. On ne compte
   pas les mois de quelqu'un qui vit ailleurs, elle vient quand elle est au
   pays. Mais un Gbàtà est un Gbàtà : sans locks, c'est sans locks, où qu'elle
   habite. */


/** POURQUOI CETTE TÊTE EST SORTIE — ou `null` si elle est bien de la Maison.

    UN SEUL JUGE, comme `estDiaspora` et `estDePassage`. Le registre s'en sert
    pour lister, les compteurs pour ne plus compter, les relances pour se
    taire : trois lectures différentes donneraient trois vérités, et un
    compteur qui annonce 1 quand la Maison en reconnaît cinquante.

    L'ORDRE DES RAISONS N'EST PAS INDIFFÉRENT : une tête peut porter les deux,
    et c'est « sans locks » qu'il faut montrer, parce que c'est la seule qui
    ouvre une porte — celle du Studio. */
export type RaisonSortie = 'sans-locks' | 'dort';

export const raisonDeLaSortie = (
  c: Pick<Client, 'diaspora' | 'segments' | 'locksDefaits' | 'resteDeLaMaison' | 'dePassage' | 'payeuseSeulement'>,
  o: { derniereVenue?: string; aujourdhui: string; rdvAVenir?: boolean },
): RaisonSortie | null => {
  /* ① LA MAIN D'ABORD. « La ramener dans la Maison » bat tous les faits ;
     sans ce verrou le geste se déferait à la passe suivante. */
  if (c.resteDeLaMaison) return null;
  /* ② LA PASSANTE N'EST PAS UNE SORTIE. Elle n'a jamais été une relation :
     rien ne peut la rendre inactive, elle ne l'a jamais été activement. Son
     registre la tient déjà, et deux registres pour une tête, c'est un nom qui
     s'affiche deux fois. */
  if (horsDesTetes(c)) return null;
  /* ③ SANS LOCKS — le champ porte la vérité, écrit par la main depuis
     « celles qui ont glissé » OU par la lecture du carnet
     (`mouvementsSansLocks`). Un seul champ, donc une seule vérité. */
  if (aDefaitSesLocks(c)) return 'sans-locks';
  /* ④ UN RENDEZ-VOUS À VENIR RÉVEILLE. Dès qu'une date est inscrite, la
     Maison l'attend de nouveau — la dire sortie pendant qu'on la garde au
     carnet serait se contredire à une page d'intervalle. */
  if (o.rdvAVenir) return null;
  if (dortDepuisLongtemps(c, o.derniereVenue, o.aujourdhui)) return 'dort';
  return null;
};

/** LE CARNET RÉDUIT À CE QU'IL FAUT POUR JUGER — on ne noue pas les couches
    pour trois champs : n'importe quel rendez-vous satisfait cette forme, et
    `clients.ts` continue d'ignorer l'agenda. */
export type RituelPourSortie = { clientId: string; date: string; status: string };

/** LA CARTE DES SORTIES — la porte unique, celle que lisent le registre des
    Clientes, le Tableau de bord et l'Analytique.

    Chacun la calculait pour soi, il y a une heure encore, et c'est exactement
    ainsi que naissent deux vérités pour une notion : le registre en montrait
    quatorze, le tableau de bord en comptait douze, et personne n'aurait su
    lequel avait raison. Un seul calcul, donc, et trois lecteurs.

    ELLE NE PREND QUE DES TÊTES DE LA MAISON. Sortir suppose d'être entrée :
    une passante n'a jamais été une relation, une visiteuse ne s'est jamais
    assise, et leurs registres les tiennent déjà. */
export function sortiesDeLaMaison(
  clients: readonly Client[],
  rituels: readonly RituelPourSortie[],
  aujourdhui: string,
): Map<string, RaisonSortie> {
  const derniere = new Map<string, string>();
  const aVenir = new Set<string>();
  for (const a of rituels) {
    if (!a.clientId) continue;
    if (a.status === 'honoré') {
      const d = derniere.get(a.clientId);
      if (!d || a.date > d) derniere.set(a.clientId, a.date);
    } else if (a.status !== 'annulé' && a.date >= aujourdhui) {
      aVenir.add(a.clientId);
    }
  }
  /* LES VENUES SONT CELLES DU CARNET — la même définition que `tetesVenues`
     (shared/agenda.ts) : un rituel honoré, et rien d'autre. */
  const venues = new Set(derniere.keys());
  const m = new Map<string, RaisonSortie>();
  for (const c of clients) {
    if (!estDeLaMaison(c, venues)) continue;
    const r = raisonDeLaSortie(c, {
      derniereVenue: derniere.get(c.id),
      aujourdhui,
      rdvAVenir: aVenir.has(c.id),
    });
    if (r) m.set(c.id, r);
  }
  return m;
}

/** Elle est sortie de la base des têtes actives. */
export const estSortie = (
  c: Pick<Client, 'diaspora' | 'segments' | 'locksDefaits' | 'resteDeLaMaison' | 'dePassage' | 'payeuseSeulement'>,
  o: { derniereVenue?: string; aujourdhui: string; rdvAVenir?: boolean },
): boolean => raisonDeLaSortie(c, o) !== null;

/* ── CE QUE LE CARNET DIT DES LOCKS ───────────────────────────────────
   La règle est PURE ici, et éprouvée par `verifie-sortie`, plutôt que devinée
   dans un effet React. Même découpe que `mouvementsDePassage` : la décision
   d'un côté, l'écriture de l'autre.

   ELLE REVIENT TOUTE SEULE — c'est ce qui rend le basculement automatique
   acceptable. Une tête sortie n'est jamais enterrée : un VÈKPÈ™ honoré lui
   rend ses locks au moment du geste, et un VÈKPÈ™ DÉJÀ AU CARNET la retient
   avant même qu'elle sorte. Celle qui défait mardi pour refaire le mois
   prochain ne bouge donc pas d'une heure. */

export type TeteLocks = Pick<Client, 'id' | 'locksDefaits' | 'locksDefaitsLe' | 'resteDeLaMaison'>;

/* ── DÉFAITES AILLEURS — 20 novembre 2026 ─────────────────────────────
   « Les clientes qui ont défait leurs locks, je veux les rendre inactives.
   Il y a des Gbàtà ou des locks défaits ailleurs » (Yéman).

   Le carnet ne voit que ce qui se passe au fauteuil. Celle qui défait chez
   elle ou dans un autre salon, la Maison l'apprend de vive voix, et la main
   pose la marque. Mais la règle lisait « une création au carnet, aucun
   défaisage » comme « elle a ses locks » : la marque d'une tête créée chez
   nous puis défaite ailleurs tombait à la passe suivante, et elle revenait
   d'elle-même parmi les actives. UN BOUTON QUI S'ANNULE TOUT SEUL.

   D'où le jour de la marque : la création qui rend les locks est celle qui
   vient APRÈS, pas celle qui précède. */

/** Ce que la main écrit pour dire « sans locks ». Elle relâche aussi le verrou
    « Gardée dans la Maison » : la dernière décision de la main est celle-ci,
    et une tête gardée resterait parmi les actives malgré la marque. */
export const marqueSansLocks = (jour: string): Pick<Client, 'locksDefaits' | 'locksDefaitsLe' | 'locksDefaitsPar' | 'resteDeLaMaison'> => ({
  locksDefaits: true, locksDefaitsLe: jour.slice(0, 10), locksDefaitsPar: undefined, resteDeLaMaison: undefined,
});

/** Ce qu'on écrit pour retirer la marque : le jour part avec elle, sinon une
    marque reposée plus tard hériterait d'un jour ancien. */
export const RELACHE_SANS_LOCKS: Pick<Client, 'locksDefaits' | 'locksDefaitsLe' | 'locksDefaitsPar'> = {
  locksDefaits: undefined, locksDefaitsLe: undefined, locksDefaitsPar: undefined,
};

/** Ce que le carnet sait des locks d'une tête. Les dates sont ISO. */
export type LectureDesLocks = {
  /** Dernier GBÀTÀ™ honoré. */
  gbata?: string;
  /** Dernier VÈKPÈ™ honoré. */
  vekpe?: string;
  /** Une création inscrite au carnet, pas encore honorée ni annulée. */
  vekpeAVenir?: boolean;
};

export function mouvementsSansLocks(
  clients: readonly TeteLocks[],
  lire: (id: string) => LectureDesLocks,
  /** Le jour de la passe : il date une marque posée sans jour. Absent, on ne
      date rien. */
  aujourdhui?: string,
): { sorties: Set<string>; rendues: Set<string>; aDater: Map<string, string> } {
  const sorties = new Set<string>();
  const rendues = new Set<string>();
  /* LES MARQUES À DATER — celles que le carnet pose (son jour : le
     défaisage) et celles qu'une main a posées sans jour (le jour de la passe,
     le premier où la Maison la voit). Une fois datée, une marque ne l'est
     plus : la passe suivante n'écrit rien. */
  const aDater = new Map<string, string>();
  for (const c of clients) {
    /* CE QUE LA MAIN A POSÉ, LA MACHINE N'Y TOUCHE PAS — ni pour sortir une
       tête ramenée, ni pour ramener une tête que la Maison a sortie. */
    if (c.resteDeLaMaison) continue;
    const l = lire(c.id);
    /* LE CARNET DIT SANS LOCKS : un défaisage honoré, aucune création après,
       et rien de prévu. Les trois conditions comptent — il en manque une et
       la règle sort une tête qui revient dans quinze jours. */
    const carnetDitSansLocks = !!l.gbata
      && (!l.vekpe || l.vekpe < l.gbata)
      && !l.vekpeAVenir;

    if (!c.locksDefaits) {
      if (carnetDitSansLocks) { sorties.add(c.id); aDater.set(c.id, l.gbata!); }
      continue;
    }

    /* ELLE PORTE LA MARQUE. Depuis quand ? Le jour écrit avec la marque, ou
       le défaisage du carnet s'il est plus tard. Sans jour écrit (les marques
       d'avant le 20 novembre), le défaisage du carnet ; et sans défaisage au
       carnet, on ne sait pas : défaite ailleurs, la marque ne tombe pas sur
       une création dont on ignore si elle vient avant ou après. */
    const le = c.locksDefaitsLe?.slice(0, 10);
    const depuis = le && (!l.gbata || le > l.gbata) ? le : l.gbata;
    /* LE CARNET LA CONTREDIT : une création honorée APRÈS la marque, ou une
       création au carnet. Le fauteuil a parlé depuis, la marque tombe. Une
       création d'AVANT ne dit rien : c'est celle qu'elle a défaite. */
    const carnetRendLesLocks = !!l.vekpeAVenir || (!!l.vekpe && !!depuis && l.vekpe > depuis);

    if (carnetRendLesLocks) rendues.add(c.id);
    else if (!le) {
      const jour = carnetDitSansLocks ? l.gbata : aujourdhui;
      if (jour) aDater.set(c.id, jour);
    }
  }
  return { sorties, rendues, aDater };
}

/* ---------- Les VISITEURS — un compte, aucune venue ----------

   Ouvrir un compte sur Ma Couronne crée une fiche pleine (`ensureClient`) :
   quelqu'un qui s'inscrit, regarde et s'en va entrait au CRM comme une
   fidèle. Ces fiches gonflaient « Têtes couronnées » et écrasaient la
   rétention — constaté le 11 août 2026 sur une vingtaine de comptes.

   ON NE POSE AUCUNE MARQUE, on corrige la DÉFINITION : une tête est
   couronnée quand la Maison l'a réellement couronnée, c'est-à-dire quand elle
   s'est assise au moins une fois. Rien à entretenir, rien à migrer, et le
   visiteur devient une tête le jour de sa première venue — sans qu'on ait à
   y penser.

   `venues` est le SET rendu par `tetesVenues` (shared/agenda.ts) ; on le
   passe en argument plutôt que d'importer l'agenda ici, pour ne pas nouer
   les deux couches. */

export const estCouronnee = (c: Pick<Client, 'id' | 'dePassage' | 'payeuseSeulement'>, venues: ReadonlySet<string>): boolean =>
  !horsDesTetes(c) && venues.has(c.id);

/** JOURS AVANT LE PROCHAIN ANNIVERSAIRE — 0 le jour même, en dates LOCALES
    (jamais un slice d'UTC : à Cotonou la nuit comptable ne se coupe pas en
    deux). UN seul juge : la liste des Clientes (badge « ANNIV. J-N ») et le
    rappel « joyeux anniversaire » de Ce qui presse doivent compter pareil. */
export const joursAvantAnniversaire = (birthdayIso: string): number => {
  const [, m, d] = birthdayIso.split('-').map((x) => parseInt(x, 10));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = new Date(today.getFullYear(), (m || 1) - 1, d || 1);
  if (next.getTime() < today.getTime()) next.setFullYear(today.getFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
};

/** Un compte sans aucune venue — ni tête couronnée, ni passante.
    UNE FICHE RATTACHÉE À UNE FAMILLE N'EST JAMAIS « VISITEUR » (12 août) :
    un enfant déclaré et validé (Ezra, Togni, Tobi…) n'a encore aucune venue,
    mais il est une tête de la Maison par son foyer — le classer visiteur le
    faisait DISPARAÎTRE du registre La Maison avec les comptes anonymes. */
export const estVisiteur = (c: Pick<Client, 'id' | 'dePassage' | 'familyId' | 'payeuseSeulement'>, venues: ReadonlySet<string>): boolean =>
  !horsDesTetes(c) && !venues.has(c.id) && !c.familyId;

/** Une tête du REGISTRE de la Maison : couronnée (venue au moins une fois),
    OU membre d'un compte famille pas encore assis — la relation existe par le
    foyer. Ne gonfle PAS le compteur des têtes couronnées, qui reste
    `estCouronnee` : ici on liste la relation, là-bas on compte les venues. */
export const estDeLaMaison = (c: Pick<Client, 'id' | 'dePassage' | 'familyId' | 'payeuseSeulement'>, venues: ReadonlySet<string>): boolean =>
  estCouronnee(c, venues) || (!!c.familyId && !horsDesTetes(c) && !venues.has(c.id));

/** LES TÊTES DU MENU — 4 octobre 2026. « Que la liste des clientes me montre
    que les clientes régulières, actives de MND, avec la possibilité de créer
    des clientes de passage. Les autres, les ramener si j'écris les lettres qui
    les concernent » (Yéman).

    UN SEUL JUGE, CELUI DU REGISTRE : une tête de la Maison (`estDeLaMaison`),
    qui n'en est pas sortie (`sortiesDeLaMaison` : sans locks, ou endormie
    sans rendez-vous à venir), et pas archivée. La passante, la visiteuse et
    la sortie ne se perdent pas : la recherche les retrouve toutes. */
export function tetesRegulieres(
  clients: readonly Client[],
  rituels: readonly RituelPourSortie[],
  aujourdhui: string,
): Set<string> {
  const venues = new Set<string>();
  for (const a of rituels) if (a.status === 'honoré' && a.clientId) venues.add(a.clientId);
  const sorties = sortiesDeLaMaison(clients, rituels, aujourdhui);
  return new Set(clients.filter((c) => !c.archived && estDeLaMaison(c, venues) && !sorties.has(c.id)).map((c) => c.id));
}

/** IDENTITÉ MINIMALE — prénom et téléphone, rien d'autre.

    Demander une date de naissance à qui ne reviendra pas gaspille le seul
    moment où elle est là. Les champs absents ne sont pas vides par oubli :
    ils sont vides parce qu'on n'a pas le droit de retenir le comptoir pour
    les remplir. Ils se complètent d'eux-mêmes si elle revient. */
export function clienteDePassage(input: {
  branchId: string;
  name: string;
  phone?: string;
  city?: string;
  since: string;
  persona: string;
}): Client {
  return {
    id: uid(),
    branchId: input.branchId,
    name: input.name.trim(),
    phone: (input.phone ?? '').trim(),
    city: (input.city ?? '').trim(),
    persona: input.persona,
    since: input.since,
    segments: [],
    priceCoef: 1,
    loyaltyPoints: 0,
    dePassage: true,
    futDePassage: true,
  };
}

/* Maison neuve — aucune donnée de démonstration ; tout naît de l’usage. */
export const CLIENTS_SEED: Client[] = [];

export const clientsStore = createStore<Client[]>('mnd_clients', CLIENTS_SEED);
export const personasStore = createStore<Persona[]>('mnd_personas', PERSONAS_SEED);
/* Maison neuve — aucun compte famille au départ ; ils naissent de l'usage. */
export const familiesStore = createStore<Family[]>('mnd_families', []);

export const useClients = () => useStore(clientsStore);
export const usePersonas = () => useStore(personasStore);
export const useFamilies = () => useStore(familiesStore);

import { bindCollection, bindDocument } from './sync';
bindCollection(clientsStore, 'clients');
bindCollection(personasStore, 'personas');
bindCollection(familiesStore, 'families');
bindDocument(crownStylesStore, 'mnd_crown_styles');
bindDocument(segmentsStore, 'mnd_segments');

/* ══ POSER UN COMPTAGE DEPUIS LA FICHE — 5 septembre 2026 ═══════════
   Voir `Client.comptages`. Le Fil garde son geste à quatre quadrants ; celui-ci
   prend le total, pour les jours où c'est tout ce qu'on a. */

/** LE DERNIER FAIT FOI, ET LE TARIF SUIT. Ne pas mettre `lockCount` à jour
    obligerait à recopier le nombre à la main dans le profil, et deux chiffres
    finiraient par se contredire.

    C'EST LA DATE QUI DÉCIDE, JAMAIS L'ORDRE DE SAISIE : saisir après coup un
    comptage de l'an dernier ne doit pas rajeunir la fiche de ce qu'on savait
    déjà.

    UN MÊME JOUR NE SE COMPTE QU'UNE FOIS : recompter corrige, il n'empile pas.
    Deux lignes au même jour ne se départageraient que par leur ordre d'écriture.

    LE PASSÉ NE SE RETARIFE PAS : les rendez-vous déjà posés portent leur prix
    figé, et un comptage d'aujourd'hui ne les touche pas. */
export function poseUnComptage(clientId: string, champs: ComptageLocks): void {
  const locks = Math.max(0, Math.round(champs.locks));
  if (!clientId || locks <= 0 || !champs.iso) return;
  clientsStore.set((prev) => prev.map((c) => {
    if (c.id !== clientId) return c;
    const sans = (c.comptages ?? []).filter((x) => x.iso !== champs.iso);
    const suite = [...sans, { ...champs, locks }].sort((a, b) => a.iso.localeCompare(b.iso));
    return { ...c, comptages: suite, lockCount: suite[suite.length - 1].locks };
  }));
}

/** LE CADEAU DU CLUB REMIS — 21 octobre 2026 : un palier du collier (1, 3, 6
    ou 10) marqué remis, avec le jour et la main. Remis deux fois, le premier
    jour reste : le geste ne réécrit pas l'histoire. */
export function poseLeCadeauDuClub(clientId: string, palier: number, le: string, par?: string): void {
  if (!clientId || !palier || !le) return;
  clientsStore.set((prev) => prev.map((c) => (c.id !== clientId || c.clubCadeaux?.[String(palier)]
    ? c
    : { ...c, clubCadeaux: cadeauxApresRemise(c, palier, le, par) })));
}

/** RETIRER UN COMPTAGE MAL SAISI. Le chiffre courant retombe sur celui d'avant ;
    s'il n'en reste aucun, `lockCount` est laissé tel quel — effacer une ligne
    d'historique ne doit pas effacer ce que la Maison sait de la tête. */
export function retireUnComptage(clientId: string, iso: string): void {
  clientsStore.set((prev) => prev.map((c) => {
    if (c.id !== clientId) return c;
    const suite = (c.comptages ?? []).filter((x) => x.iso !== iso);
    const dernier = suite[suite.length - 1];
    return { ...c, comptages: suite, ...(dernier ? { lockCount: dernier.locks } : {}) };
  }));
}
