import { createStore, useStore } from './store';
import type { LongueurId } from './catalog';
import type { LigneGamme } from './gamme';
import type { SuiviDuRepas } from './repas-pur';
import type { LienDeReglement, LienDuFoyer } from './regler-la-seance-pur';
import type { PieceEnvoyee } from './avant-le-fauteuil-pur';
import type { MarqueDeLaFin, MarqueDeLHonneur } from './terminer-et-regler-pur';
import type { MarqueDuCaissier } from './le-caissier-pur';
import type { PropositionsNotees } from './la-gamme-au-bon-moment-pur';
import type { OffreDuDevis } from './devis-en-direct';
import type { LigneLibre } from './ligne-libre-pur';

/* Le Carnet — rendez-vous multi-services, 08:00–18:00.
   Les semences sont générées autour d'aujourd'hui : le carnet vit toujours. */

/** Un versement encaissé sur un rendez-vous — avance sur une séance à venir, ou
    solde au comptoir. Une AVANCE n'honore pas le rendez-vous : le rituel reste
    « confirmé » tant qu'il n'est pas fait, mais l'argent, lui, est bien entré. */
export type ApptPayment = {
  id: string;
  amountXof: number;
  date: string; // ISO AAAA-MM-JJ — le jour où l'argent est ENTRÉ, jamais celui du rituel
  /** L'heure (HH:MM) où l'argent est entré — 2 décembre 2026 (P5, L15) : la
      garde d'un autre poste dit « Réglée à HH:MM pendant que vous encaissiez ». */
  time?: string;
  method?: string; // espèces · Mobile Money · carte…
  cashbox?: string; // caisse créditée
  note?: string;
  /** LA PIÈCE QUE CE VERSEMENT A FAIT NAÎTRE. Un règlement émet une facture ;
      sans ce lien, rien ne dit LAQUELLE — le rendez-vous ne retient que la
      dernière, et un rituel réglé en deux fois en compte deux. Le registre des
      encaissements s'en sert pour dater la pièce au jour où l'argent est
      vraiment entré, et la suppression d'une facture pour reprendre SES
      versements plutôt que les plus récents. Absent sur les journaux d'avant. */
  invoiceId?: string;
};

export type Appointment = {
  /** SA PROCHAINE PLACE — 23 novembre 2026 (Le Sceau, la sortie). Le Trône propose, la cliente confirme sur son téléphone, et la place se pose ici (`SonProchainRituel`). Une réponse ne se réécrit pas. */
  prochainRituel?: { jour: string; heure: string; autres?: { jour: string; heure: string }[]; reponse?: 'confirmee' | 'plus-tard'; le?: string; retenue?: { jour: string; heure: string } };
  id: string;
  branchId: string;
  clientId: string;
  /** LE DEVIS QUI L'A FAIT NAÎTRE — 13 novembre 2026. Le lien se lit aussi de
      ce côté : le 13 novembre, un devis accepté a perdu son `apptId` et
      l'enregistrer de nouveau aurait ouvert un second rendez-vous. Avec les
      deux sens, la création vérifie l'un ou l'autre avant d'agir. */
  devisId?: string;
  /** LE DEVIS EN DIRECT À RELIRE — 3 décembre 2026 (le module, choix D3) :
      un maître qui ne voit pas les prix compose le devis de sa consultation ;
      il attend ici que l'accueil le relise et l'envoie. L'envoi crée la pièce
      (`lienDuDevis`) et efface cette marque. Rien ne part vers elle avant. */
  devisARelire?: { offre: OffreDuDevis; par?: string; le: string };
  /** LA DEMANDE QUI L'A FAIT NAÎTRE — 1er décembre 2026 (« La prochaine
      action ») : l'identifiant du dossier (`Dossier.id`, une ligne
      `demandes`) quand le rendez-vous est pris depuis sa demande
      (`VERS.nouveauRendezVous`). Le Calendrier le pose ; Rendez-vous dit
      alors « Sa demande ». Absent : un rendez-vous pris sans demande. */
  dossierId?: string;
  /** CHEZ ELLE — 8 décembre 2026 (« Maison MND at your home », Yéman : la
      Maison vient chez la cliente, mêmes prestations à la carte, mêmes prix,
      plus 15 000 F de déplacement). Posé par l'interrupteur « Chez elle » de
      la fenêtre du rendez-vous, avec l'adresse où la Maison vient ; la
      prestation de déplacement (HOME·DEP) rejoint alors `serviceIds`, et
      s'en va avec lui. La règle : `shared/at-your-home-pur` (`estADomicile`
      lit l'un OU l'autre). Absent : à la Maison. */
  domicile?: { adresse?: string; note?: string };
  /** LES FRAIS MTN OFFERTS — 16 décembre 2026 (Portes du paiement, VS ;
      décisions D7 et M10). La direction seule coche « Offrir les frais » dans
      la fiche du rendez-vous : toute demande MTN pour lui (la vente, la page
      Régler, le lien) part sans les 1,6 %, et la page Régler ne les montre
      pas ; KkiaPay garde les siens. `collecte-mtn` relit cette marque en
      base. Le trio vient TOUJOURS du serveur (`sceller-les-frais`) : `par`
      son nom en base, `le` son heure, `sceau` son HMAC pour ce rendez-vous.
      Sans sceau, la marque vaut absente partout (`laMarqueDesFrais`) ; le
      serveur vérifie en plus le sceau (`fraisOffertsDuRdv` et son verdict,
      shared/regler-la-seance-pur). Absent : la cliente paie les frais MTN. */
  fraisOfferts?: { par: string; le: string; sceau: string };
  /** Nom de la cliente au moment du RDV — porté depuis Ma Couronne pour que Le Trône
      l'affiche même si la fiche n'est pas (encore) synchronisée, et pour l'auto-réparation. */
  clientName?: string;
  serviceIds: string[]; // RDV multi-services
  /** LES MAINS — qui a réellement exécuté chaque prestation, par identifiant de
      membre du personnel. Tableau PARALLÈLE à `serviceIds` : `mains[i]` liste
      ceux qui ont fait `serviceIds[i]`.

      Parallèle et non indexé par prestation, parce qu'un rituel peut porter
      deux fois le même geste — deux modules de soin dans la même visite — et
      qu'ils ne sont pas forcément faits par les mêmes personnes.

      `master` reste le maître ASSIGNÉ, celui qui répond du rendez-vous. Il ne
      dit pas qui a travaillé : un KLƆKLƆ se fait à deux mains, une reprise
      rarement à moins, et la coiffure souvent par une troisième. Sans ce
      champ, une commission ne peut aller qu'à un seul nom, et c'est le mauvais
      dès que la journée se partage.

      Absent ou vide pour une ligne = on retombe sur `master`. */
  mains?: string[][];
  /** LA REMISE D'UNE PRESTATION — 17 août 2026, demande de Yéman :
      « créer les remises en lignes % ou F, à personnaliser ».

      Tableau PARALLÈLE à `serviceIds`, comme `mains` — et pour la même raison :
      un rituel peut porter deux fois le même geste, et l'un peut être offert
      quand l'autre ne l'est pas. Indexer par prestation les confondrait.

      Le POURCENTAGE s'applique d'abord, les FRANCS ensuite — l'ordre de la
      remise globale, pour qu'une seule règle s'apprenne. Les deux étages se
      cumulent avec la remise globale du rendez-vous (décision de Yéman) : la
      ligne d'abord, l'ensemble ensuite.

      Vide ou absent sur une ligne = pas de remise. */
  remisesLignes?: ({ pct?: number; xof?: number } | null)[];
  /** LA LIGNE EXCEPTIONNELLE — 27 décembre 2026 (Yéman : « Rajoute-moi une
      ligne exceptionnelle sur le RDV avec le prix que je définis »). Un
      libellé et un prix posés à la main dans la fenêtre du rendez-vous, hors
      catalogue : elle entre dans le prix du rituel (`brutDuRituel`,
      `apptTotalXof`), sur sa pièce (une ligne à son nom) et au ticket de la
      Caisse (clef « x:<i> »). Ni remise de ligne, ni main, ni durée. La règle
      et ce qui s'enregistre : `shared/ligne-libre-pur`. */
  lignesLibres?: LigneLibre[];
  /** LE CODE TAPÉ SUR LE SITE, tel que `demande-submit` l'écrit sur le
      rendez-vous (ROSE15, un code de marraine) ; ses remises sont dans
      `remisesLignes`. Lu depuis le 23 octobre 2026 pour l'arrondi du code
      au millier (`arrondiDuCodeAuRdv`). */
  codeOffre?: string;
  /** L'OFFRE QUI PORTE CE CODE, par son identifiant : `demande-submit`
      l'écrit depuis le 24 septembre 2026, Ma Couronne et la fenêtre du
      rendez-vous aussi depuis le 2 novembre 2026 (le mercredi de la Maison,
      posé d'office sur un rendez-vous de ce jour). */
  offreId?: string;
  /** LA MAISON A ÉCARTÉ L'OFFRE DU JOUR DE LA VENUE de ce rendez-vous — 2
      novembre 2026. « Le comptoir garde la main » (maquette « Remplir les
      fauteuils ») : « Ne pas l'appliquer » dans la fenêtre du rendez-vous ou
      à la Caisse, et le mercredi de la Maison ne se repose plus de lui-même,
      ni à la réouverture ni à l'encaissement. */
  horsOffreDuJour?: boolean;
  /** LA LONGUEUR TRAVAILLÉE CE JOUR-LÀ. Elle commande le prix et la durée des
      prestations qui se facturent à la longueur (voir `prixParLongueur`).

      Elle vit sur le rendez-vous et non sur la fiche cliente parce qu'elle
      change : une tête coupée en mars n'est plus la même en septembre. Inscrite
      ici, chaque rituel garde la longueur qu'il a réellement travaillée, et
      relire un rendez-vous de mars ne le retarife pas à la longueur d'aujourd'hui. */
  longueur?: LongueurId;
  /** ── LA DURÉE SE FIGE À LA POSE — 1er septembre 2026 ────────────
      « Le coefficient durée ne sert à rien, on dirait qu'il ne bouge pas du
      tout » (Yéman). Il ne parlait qu'à Ma Couronne : le comptoir, le
      calendrier et la Caisse lisaient la durée du catalogue, sans jamais
      regarder le calibre. Un resserrage annoncé 1 h prend 1 h 55 sur une tête
      Micro, et la suivante était posée cinquante-cinq minutes trop tôt.

      POURQUOI L'ÉCRIRE PLUTÔT QUE LA DÉDUIRE. La durée se déduisait du
      catalogue à chaque affichage. Y brancher le calibre aurait fait changer
      de hauteur TOUS les rendez-vous passés le jour de la mise en ligne, et
      les aurait fait rebouger à chaque coefficient touché. Pire : une tête qui
      grossit de 340 à 360 locks aurait allongé, rétrospectivement, tous ses
      rendez-vous de l'année. LE CALENDRIER DE MARS N'EST PAS UNE PRÉVISION,
      C'EST UN COMPTE RENDU.

      C'est déjà la règle du prix et de la longueur travaillée, qui se figent à
      la pose pour la même raison. La durée rejoint la même famille.

      ABSENT = LES RENDEZ-VOUS D'AVANT, qui gardent leur calcul d'origine. */
  dureeMin?: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  /** LE NUMÉRO À PRÉVENIR — 27 octobre 2026. Sur la fiche d'un enfant à deux
      numéros (papa, maman), celui du parent qui a pris le rendez-vous : la
      confirmation et le rappel y partent. Absent : le premier numéro de la
      fiche, comme avant. Voir shared/numero-a-prevenir-pur.ts. */
  numeroAPrevenir?: string;
  /** LA CONFIRMATION DÉCOCHÉE au « + RDV » (28 octobre 2026) : confirmation-rdv
      ne l'envoie pas ; le rappel de la veille suit comme pour toutes. */
  sansConfirmation?: boolean;
  /** LES ASSISTANTS RELIÉS — 31 octobre 2026 (docs/ASSISTANTS.md). Un rendez-vous
      posé par Opale ou Onyx (fonction assistants-maison) dit POUR QUI il est
      (`pourMaitre`, l identifiant team du maître attendu : `master` n est que le
      calendrier de la branche), QUI l a posé (`poseePar`, le nom de l assistant),
      et s il n est qu une PLACE TENUE sur le fauteuil de l autre : `tenue` porte
      l échéance en heures ouvrées, le poseur, l assistant visé, puis l heure où
      l autre porteur a confirmé ou refusé d un toucher. `hermine` dit que la
      coiffeuse des tresses a été prévenue, par qui et quand : une seule fois. */
  pourMaitre?: string;
  poseePar?: string;
  tenue?: { jusqua: string; par: string; pour?: string; confirmeeLe?: string; refuseeLe?: string };
  hermine?: { prevenueLe: string; par: string; reponse?: string };
  master: string;
  status: 'confirmé' | 'en attente' | 'honoré' | 'annulé';
  /** Acompte Mobile Money DEMANDÉ (montant). Tant que `depositConfirmed` n'est
      pas vrai, il n'est PAS déduit du dû : une réservation en ligne le pose au
      clic, sans preuve de paiement — le comptoir doit le vérifier puis le
      confirmer avant qu'il ne compte comme reçu. */
  depositXof?: number;
  /** L'acompte a été VÉRIFIÉ reçu (MoMo contrôlé au comptoir) — lui seul se déduit. */
  depositConfirmed?: boolean;
  /** Jour où l'acompte a été RECONNU reçu (ISO). Un acompte entre dans la caisse
      ce jour-là, pas le jour du rendez-vous : sans cette date, le registre des
      encaissements daterait l'argent du mauvais mois. Absent sur les acomptes
      confirmés avant son introduction — on retombe alors sur la date du RDV. */
  depositConfirmedAt?: string;
  /** L'ACOMPTE EST SUR LE DEVIS (Rubis, lot 3a, 18 décembre 2026) : l'identifiant
      du devis dont le versement (réglé sur sa page, ou au comptoir sur la pièce)
      fait l'acompte de cette séance. La séance le compte reçu (`depositConfirmed`)
      pour ce qu'elle doit ; le registre, lui, le compte DÉJÀ au versement du
      devis (①) et ne le recompte pas (③). Posé par `acompteDuDevisALaSeance`
      au Trône et par `devis-en-direct` quand l'argent arrive après la séance. */
  depositSurLeDevis?: string;
  /** UNE VENUE D'APRÈS (Rubis, lot 3b) : ce rendez-vous est la venue de la
      semaine N du devis `devisId` (absent ou 0 : la séance). Rien de ce qui
      cherche la séance d'un devis ne le prend (`seanceDuDevis`). Il peut porter
      la part de l'acompte qui dépasse la séance (L37), avec `depositSurLeDevis`. */
  semaineDuDevis?: number;
  paidXof?: number; // total encaissé au salon (hors acompte) — suit les paiements partiels
  /** JOURNAL DES VERSEMENTS — chaque règlement avec SA date. `paidXof` n'en donne
      que la somme, et une somme ne sait pas dire quand l'argent est entré : une
      cliente qui verse 100 000 F le 23 avril puis 300 000 F le 30 avril pour un
      rituel du 2 mai a payé 400 000 F EN AVRIL. Sans le journal, ces 400 000 F
      basculaient sur mai et faussaient deux mois d'un coup.
      Quand ce journal existe, il FAIT FOI ; `paidXof` reste le repli des
      rendez-vous d'avant (voir `apptPaidXof`). */
  payments?: ApptPayment[];
  /** LE LIEN « RÉGLER SA SÉANCE » (25 octobre 2026) : un jeton par rendez-vous,
      posé par le Trône à « Terminer la séance » ; la fonction
      `regler-la-seance` y note la première ouverture et le règlement. */
  lienDeReglement?: LienDeReglement;
  /** LE LIEN DU FOYER (28 octobre 2026) : un jeton commun à plusieurs
      rendez-vous, qu'un seul paiement KkiaPay règle ensemble. */
  lienDuFoyer?: LienDuFoyer;
  /** QUI A OFFERT CE RITUEL — l'identifiant de celle qui l'a payé pour une
      autre.

      Rhanda, belle-sœur d'Ahmed, lui a offert sa première visite : 110 000 F, le
      2 mai 2026. La Maison savait déjà dire « payé par X, pour Y » — mais
      seulement par un COMPTE FAMILLE, un lien permanent. Une belle-sœur qui
      offre une fois ne doit pas devenir son payeur à vie.

      Le geste vit sur le RENDEZ-VOUS, et non sur la facture : le rendez-vous
      est ce que tout le monde relit — le Carnet, sa fiche, la Vitrine. Une
      facture, personne ne la rouvre.

      CE QUE CE CHAMP DÉPLACE : la dépense et les points de fidélité vont à
      celle qui a payé (`apptPayeurId`) — c'est elle qui a sorti l'argent, c'est
      elle que la Maison reconnaît. Le rituel, lui, reste au parcours de celle
      qui a été soignée.

      CE QU'IL NE DÉPLACE PAS : un franc de la caisse. Le chiffre d'affaires, le
      Bilan, le registre des encaissements et les commissions somment les
      rendez-vous sans regarder à qui ils appartiennent — nommer un geste ne
      réécrit pas la comptabilité. */
  offertPar?: string;
  /** LE FORFAIT PONCTUEL — un total négocié pour l'ENSEMBLE des gestes de ce
      rituel, décidé une fois, pour une cliente : « les quatre gestes pour
      60 000 F ».

      À ne pas confondre avec le forfait du catalogue (`Service.includes` +
      `forfaitRemisePct`), qui est un produit durable qu'on réserve. Celui-ci
      naît au comptoir, ou à la prise du rendez-vous.

      IL NE TOUCHE JAMAIS AUX PRESTATIONS. Le montant par prestation porte les
      mains et donc la production, les seuils, les primes, les commissions des
      maîtres et la ventilation par maison du Bilan. Effondrer les lignes en une
      seule « Forfait — 60 000 F » effacerait tout cela d'un coup. Le forfait ne
      fixe donc que le NET du rituel : la Maison répartit ensuite ce net entre
      les gestes au prorata de ce que chacun vaut pour cette tête
      (`splitByWeights`), exactement comme elle le fait déjà pour une remise.
      Rien d'autre dans la Maison n'a besoin de connaître ce champ.

      Il FAIT FOI : ni le pourcentage ni la remise en CFA ne s'y ajoutent — on
      ne remise pas un prix déjà négocié. */
  forfait?: {
    /** Le nom que la cliente lira sur sa facture. Vide = « Forfait ». */
    nom?: string;
    /** LE TOTAL VOULU, net, pour l'ensemble du rituel. */
    totalXof: number;
    /** Le prix plein au moment où il a été consenti. Sert à dire au comptoir
        que la composition a changé depuis, et à reproposer le même taux : un
        forfait posé à la réservation sur trois gestes ne dit plus rien de juste
        quand un quatrième s'ajoute au fauteuil. */
    baseXof: number;
    /** Jour où il a été consenti (ISO). */
    poseAt: string;
  };
  /** LE MOMENT EN TROIS VENUES — 7 novembre 2026. « Le Moment se paie en 3
      fois, il faut diviser le paiement en 3 venues » (Yéman). Trois
      rendez-vous posés ensemble (le Moment, puis deux venues d'entretien), un
      tiers attaché à chacun : le plan, le rang, le prix figé et les trois
      tiers. Le tiers de CE rendez-vous est aussi son `forfait` (c'est lui qui
      commande son net, donc l'encaissement, la fin et Ma Couronne le lisent
      sans rien savoir du plan). Voir shared/le-moment-en-trois-pur.ts. */
  /** LA MARQUE D'UN MOMENT PROGRAMMÉ EN « COMPTANT » — 7 novembre 2026. « Quand je prends Le Moment pour un client, ça
      doit automatiquement programmer les séances à venir » (Yéman). Les venues d'un Moment réglé comptant se posent
      aussi (à 0 F, déjà réglées), avec la marque du plan : le même `planId`, le `rang` (1 à N) et `n`. SANS ARGENT :
      aucun tiers, aucun forfait (c'est `momentEnTrois` qui porte les parts d'un plan payé en plusieurs venues). */
  momentProgramme?: { planId: string; rang: number; n: number };
  momentEnTrois?: {
    planId: string;
    rang: number;
    total: number;
    tiers: number[];
    /** Le plafond d'une venue (Moment cuir chevelu : 45 000 F), remise comprise. 7 novembre 2026. */
    plafondParVenueXof?: number;
  };
  /** CE QU'ELLE EMPORTE — la Gamme DÒDÒ posée dès la prise du rendez-vous
      (5 septembre 2026, maquette validée).

      La Gamme ne vivait qu'au comptoir : un produit promis à la réservation
      n'existait nulle part avant que la cliente soit devant vous. Trois
      semaines de mémoire pour un flacon.

      C'EST UNE INTENTION, PAS DE L'ARGENT. Le règlement se fait toujours à La
      Caisse, le stock ne bouge qu'à la vente, et le carnet ne solde que la part
      prestation. `apptNetXof` NE LA COMPTE DONC PAS : y verser la Gamme la
      ferait entrer dans la production des maîtres, les primes, les commissions
      et la ventilation par maison — un flacon vendu ne fait pas une prime de
      fauteuil. Elle se lit à part, par `apptGammeXof`.

      Le prix unitaire y est FIGÉ à la pose, comme celui d'un geste. Voir
      `shared/gamme.ts` pour tout le calcul. */
  gamme?: LigneGamme[];
  /** SON REPAS (21 décembre 2026) : les lignes sont dans `gamme` ; ici, ce qui
      les suit jusqu'à la table (l'heure, l'accord du traiteur, l'envoi, la
      réception, le service). Voir `shared/repas-pur.ts`. */
  repas?: SuiviDuRepas;
  /** LA GAMME AU BON MOMENT (1er décembre 2026, audit B7) : ce qui lui a été
      proposé, au fauteuil (à l'encaissement) et sur la page « Régler » (à sa
      première lecture). Sert la mesure de Stock & Achats, rien d'autre. */
  gammeAuBonMoment?: PropositionsNotees;
  discountPct?: number; // remise appliquée au RDV (0–100)
  /** Remise manuelle en CFA, retranchée APRÈS la remise en %. Geste de comptoir
      (fidélité, arrangement) que le pourcentage ne sait pas exprimer. */
  discountXof?: number;
  /** `discountPct` est LA REMISE FAMILLE du compte de la cliente (voir
      `remiseFamillePct`, shared/clients). Le montant ne change pas — seule
      l'étiquette : la modale et la facture disent « Remise famille » pour que
      la cliente sache d'où vient son avantage. */
  remiseFamille?: boolean;
  /** LA PART FAMILLE DE `discountXof`, en francs — 10 octobre 2026. La
      fenêtre fige la remise famille DANS `discountXof`, avec la remise
      manuelle saisie au même écran ; le comptoir y ajoute ensuite la remise
      d'un code. La visite suivante ne doit hériter que de la part famille
      (`remiseFamilleQuiSuit`) : ce champ la tient à part. L'écrivent la
      fenêtre du Trône et la réservation de Ma Couronne (Booking). Absent sur
      les rendez-vous posés avant le 10 octobre 2026 et sur ceux qui portent
      la remise famille en pourcentage (le foyer, RdvFoyer) : la visite
      suivante les lit alors par l'ancienne voie, le cumul moins la part du
      comptoir. */
  remiseFamilleXof?: number;
  /** LA PART DE `discountXof` ÉCRITE PAR LE COMPTOIR — 10 octobre 2026. La
      remise d'un code honoré à la Caisse, ou reportée d'une pièce
      (« Reporter la remise au rendez-vous »), s'ajoute à `discountXof` ; ce
      marqueur dit combien. L'argent rendu (annulation, pièce supprimée) la
      retire avec lui : la pièce qui la justifiait n'existe plus
      (`remiseDuComptoirRendue`, shared/offres-pur). */
  remiseDuComptoirXof?: number;
  /** Prix du rituel FIGÉ au moment où il a été facturé, avant remise.
      Le catalogue vit : ses tarifs changent. Sans ce champ, un rituel de mars se
      relirait au tarif d'aujourd'hui et l'historique se réécrirait tout seul —
      sur les RDV repris de l'ancien ERP, l'écart atteignait 3 M F.
      Absent (le cas courant) → le total se calcule sur le catalogue, comme avant. */
  priceXof?: number;
  /** LE PRIX QUE L'ARGENT A FIGÉ — 10 octobre 2026, décision de la direction.
      Posé avec `priceXof` quand un versement (écran d'encaissement ou Caisse)
      fige le prix d'un rendez-vous qui n'en avait pas. Annuler l'encaissement
      rend alors le rendez-vous au tarif de sa tête, mais seulement si
      `priceXof` vaut encore ce montant et que le rituel n'est pas honoré : un
      prix retouché dans la fenêtre n'est jamais effacé, un rituel qui a eu
      lieu garde le sien. */
  prixFigeParLArgent?: number;
  /** LE PRIX FIGÉ PAR LA BASCULE DU 1er JANVIER 2027 : un rendez-vous pris
      avant garde le prix du catalogue d'avant (`shared/bascule-de-janvier-pur`).
      Posé avec `priceXof`, du même montant ; il dit pourquoi. */
  prixFigeParLaBascule?: number;
  /** Prestations sur lesquelles l'acompte est calculé (défaut : toutes). */
  depositServiceIds?: string[];
  /** UNE PRESTATION REMPLACÉE APRÈS COUP (26 octobre 2026) : les prestations
      d'avant, pour le défaire (remplacer-une-prestation-pur.ts). */
  remplacements?: { le: string; serviceIds: string[]; depositServiceIds?: string[] }[];
  /** Série multi-séances : les RDV liés partagent cet identifiant. */
  /** LE FOYER QUI VIENT ENSEMBLE — 2 septembre 2026.

      « Comment je peux prendre des RDV dans un foyer pour 2 personnes au
      minimum ? » (Yéman). La mère et ses deux filles demandaient trois fois le
      même formulaire, et rien ensuite ne disait que ces trois rendez-vous
      n'en faisaient qu'un.

      DEUX RENDEZ-VOUS, PAS UN À DEUX TÊTES. Le calendrier, les mains, les
      commissions et le suivi comptent tous PAR TÊTE : un objet à deux têtes
      casserait les quatre d'un coup. On pose donc des rendez-vous ordinaires,
      liés par cet identifiant, exactement comme les séances d'une série. */
  /** LE RITUEL DONT CELUI-CI EST LA REPRISE — 3 septembre 2026.

      Il sert de VERROU autant que de trace : ré-honorer un rituel déjà clos
      est un geste courant, et sans ce lien chaque passage poserait une reprise
      de plus. Il dit aussi, sur la fiche, d'où vient ce rendez-vous que
      personne ne se souvient d'avoir pris. */
  repriseDe?: string;
  /** LA RETOUCHE COMPRISE dans une création, posée d'office (10 octobre 2026,
      la genèse des prix) : sa suite est la première venue, pas une autre
      retouche. Voir `shared/retouche-comprise-pur`. */
  retoucheComprise?: boolean;
  /** Sur une Retouche comprise d'une Mini, d'une Nano ou d'une Pico : la venue
      qui la suit offre le SÍNSIN™ Essentiel promis à la création. */
  sinsinOffert?: boolean;
  /** LE REGARD DÉDUIT (10 octobre 2026) : le KÒKÒ™ réglé qui a été déduit de
      cet acte, et combien. Voir `shared/regard-deduit-pur`. */
  regardDeduit?: { apptId: string; xof: number };
  /** Sur un Regard : l'acte dont il a été déduit. Un Regard ne se déduit qu'une fois. */
  deduitSur?: string;
  /** SA REPRISE A ÉTÉ EFFACÉE À LA MAIN — 2 octobre 2026. Elle ne se repose
      plus jamais toute seule (voir `pourquoiPasDeRepriseIci`). */
  repriseRetiree?: boolean;
  /** LA RELANCE J-3 EST FAITE — posée d'un geste depuis À faire, elle sort
      la ligne de la liste des reprises à relancer. */
  relanceFaite?: boolean;
  /** SA RÉPONSE AU MESSAGE J-3 — 29 septembre 2026 (« la réservation en 30
      secondes »). « Je confirme » pose la date et éteint la relance ; « Un
      autre moment » pose la sienne et laisse la ligne allumée dans À faire :
      la Maison lui propose une autre heure. Écrits par le webhook WhatsApp. */
  confirmeeParLaClienteLe?: string;
  autreMomentDemandeLe?: string;
  /** LE RENDEZ-VOUS SUGGÉRÉ — 15 novembre 2026 (maquette
      PeiD4o4yfCY4GajdGJ52Ez, `shared/rendez-vous-suggere-pur.ts`). L'instant
      où la seconde étape de « C'est réglé » l'a posé « Suggéré par la
      Maison » : elle ne l'a pas pris. Il reste une suggestion (pointillés au
      Carnet, « proposition » dans chaque message, aucun rappel de la veille)
      tant que `confirmeeParLaClienteLe` n'est pas posé, par son « Je
      confirme » ou par le comptoir (« Elle a dit oui »). Le statut reste
      « confirmé » : la place est tenue. Absent : tout ce qui précède. */
  suggereLe?: string;
  /** SUGGÉRÉ À FROID — 2 décembre 2026 (`shared/suggerer-un-rendez-vous-pur.ts`) :
      posé depuis la fiche ou Aujourd'hui, sans séance. confirmation-rdv lui
      envoie `proposition_retour` (« votre dernier rituel date de … »), JAMAIS
      `proposition_rituel` (« merci pour votre visite »). */
  suggereAFroid?: boolean;
  /** LE RENDEZ-VOUS EN ATTENTE (17 novembre 2026, rendez-vous-en-attente-pur) :
      né d'une porte en ligne, la place est tenue jusqu'à cette échéance sans
      son oui (ni son acompte) ; passée, la base la libère (`placeLibereeLe`,
      le rendez-vous annulé). `cleDuNumero` : la clé du numéro qui l'a pris,
      pour le plafond. `deplacements` : ses déplacements depuis le site (deux
      au plus). `remiseRetireeLe` : une remise qui n'a pas suivi un autre jour.
      Posées par le serveur seul. */
  attenduJusquAu?: string;
  placeLibereeLe?: string;
  cleDuNumero?: string;
  deplacements?: number;
  remiseRetireeLe?: string;
  /** Qui a noté son oui, quand ce n'est pas elle d'un toucher : le comptoir. */
  ouiNoteParLeComptoir?: boolean;
  /** « JE NE PEUX PLUS » sous le message « garder » — 2 novembre 2026 (lot 3
      de Perle) : rien n'est annulé, la Maison reprend la conversation ; À
      faire dit « ne peut plus venir ». Écrit par le webhook WhatsApp. */
  empecheeDitLe?: string;
  /** Le message J-3 est parti (rappels-j1) : À faire le dit, et garde la
      ligne tant qu'elle n'a pas répondu. */
  repriseProposeeLe?: string;
  /** SON ENVIE POUR CETTE SÉANCE — 17 octobre 2026 (Entre deux séances,
      sur WhatsApp) : un soin, une coloration, une coiffure spéciale, ou autre
      chose, dite sept jours avant. Écrite par le webhook WhatsApp. */
  envieAvantSeance?: { envie: 'soin' | 'coloration' | 'coiffure' | 'autre'; quand: string };
  /** CE QU'ELLE A ENVOYÉ POUR CETTE SÉANCE : 31 octobre 2026, « Avant le
      fauteuil » (« Credo vient le 13 novembre, il faut que je me souvienne
      de relire notre conversation », Yéman). Une photo ou une vidéo reçue
      vit dans le coffre `pieces-des-clientes` et s'attache ici ; un lien
      Facebook, TikTok ou Instagram est gardé avec son titre, jamais copié.
      Posées par Opale depuis son WhatsApp personnel, par les Conversations
      de la Maison, ou à la main. Le type vit dans
      `shared/avant-le-fauteuil-pur.ts`, qui n'importe rien d'ici. */
  pieces?: PieceEnvoyee[];
  foyerId?: string;
  seriesId?: string;
  seriesIndex?: number; // n° de la séance (1..N)
  seriesTotal?: number; // nombre total de séances de la série
  note?: string;
  /* 'whatsapp' · 9 octobre 2026 : posé confirmé par la réponse automatique
     de WhatsApp (`shared/automate-wa`), au toucher « Je confirme ». */
  /* 'assistant' · 31 octobre 2026 : posé par la fonction assistants-maison au nom
     d Opale ou d Onyx ; la confirmation officielle suit la fenêtre des poses du
     Trône, et la fonction dépose elle-même la pièce d une place tenue confirmée. */
  source?: 'trone' | 'couronne' | 'consultation' | 'site' | 'whatsapp' | 'assistant';
  /** QUAND LA RÉSERVATION A ÉTÉ PRISE — 5 septembre 2026.

      « J'ai besoin de voir plus d'informations quand le client a fait la
      réservation en ligne » (Yéman).

      Une réservation reçue ne disait pas son âge. Or l'âge décide : une demande
      posée il y a deux heures s'appelle, une demande posée il y a six jours et
      jamais reçue est un manquement de la Maison. Absent sur tout ce qui
      précède — on ne l'invente pas, faute de le savoir. */
  creeLe?: string;
  /** Points de fidélité déjà attribués à l'honneur du RDV (évite le double comptage). */
  pointsAwarded?: boolean;
  /** Numéro de la facture émise à l'encaissement du RDV. */
  invoiceId?: string;
  /** Rituel COUVERT par l'abonnement de la cliente : rien à facturer (prix 0) et
      décompté de son allocation du cycle (voir `subServiceUsage`, equipe/data.ts).
      Ne jamais compter un RDV couvert dans le chiffre d'affaires. */
  coveredBySub?: boolean;
  /** PAR QUOI la seance est couverte. `coveredBySub` dit qu'elle est deja
      payee ; ce champ dit par quoi — un abonnement mensuel n'est pas un forfait
      vendu d'un coup, et les confondre au comptoir empeche de savoir ce que
      chaque formule rapporte reellement. Absent sur l'historique : on retombe
      alors sur « abonnement », seul mecanisme qui existait avant le 3 aout. */
  coverKind?: 'abonnement' | 'forfait';
  /** Le forfait qui couvre cette seance — l'identifiant de la prestation
      vendue, pour remonter du suivi a la vente qui l'a promis. */
  coverServiceId?: string;
  /** QUEL abonnement couvre ce rituel. Sans lui, la couverture se rattache à la
      CLIENTE — et une cliente qui porte deux packs voit ses rendez-vous décomptés
      deux fois, une fois sur chaque. Carolle O. en portait deux simultanément
      dans l'ancien ERP ; c'est ce qui a rendu ce champ nécessaire.
      Il affranchit aussi le décompte des dates : un pack saisi après coup couvre
      des séances antérieures à son enregistrement, et le lien explicite les
      rattache quand une fenêtre de dates les aurait perdues. */
  subId?: string;

  /* ── LES FAITS DE LA SÉANCE — 20 octobre 2026 (le relevé de l'abonnée) ──
     Le juge unique (`shared/abonnee-pur`) lit l'état d'une séance sur ces
     faits, jamais sur un état stocké. Tous facultatifs : absents, la séance
     se lit comme avant. */
  /** L'INSTANT de l'annulation (ISO avec heure). Une trace : depuis le
      6 novembre 2026, aucune annulation ne compte la séance. */
  annuleeLe?: string;
  /** Qui a annulé. Une trace, elle aussi. */
  annuleePar?: 'cliente' | 'maison';
  /** À REPROGRAMMER — 19 novembre 2026 (`shared/a-reprogrammer-pur.ts`) :
      elle a prévenu qu'elle ne viendra pas. Le statut est « annulé » (la
      place se rend partout), la marque dit qu'il n'est PAS annulé : il
      attend sa nouvelle date. `placesProposees` : les places déjà envoyées
      en boutons (« AAAA-MM-JJ HH:MM ») ; `relanceDuReportLe` : la relance du
      lendemain. La reprise efface ces marques et garde `reprogrammeDe`. */
  aReprogrammerDepuis?: string;
  aReprogrammerPar?: 'opale' | 'cliente' | 'trone';
  placesProposees?: string[];
  relanceDuReportLe?: string;
  reprogrammeLe?: string;
  reprogrammePar?: string;
  reprogrammeDe?: { date?: string; time?: string };
  /** Posé au-delà des fauteuils (Opale, « jamais sans rendez-vous ») : la
      Maison était pleine à cette heure, l'équipe s'organise. */
  auDelaDesPlaces?: boolean;
  /** Elle n'est pas venue : « Absente », au comptoir. La séance d'une formule
      revient à la formule. */
  absente?: { le: string; par?: string };
  /** PASSÉ « HONORÉ » PAR GRENAT (4 novembre 2026, la clôture de la journée) :
      un rendez-vous réglé en entier, encore « confirmé » après sa fin. Les
      suites (points, stock, mission, reprise) se font au Trône
      (`useLaMainDeGrenat`), par un seul poste, qui réserve `suitesLe`. */
  honoreParGrenat?: { le: string; moment?: string; suitesLe?: string };
  /** LE CAISSIER DE GRENAT (13 novembre 2026, shared/le-caissier-pur.ts) :
      le comptoir prévenu (`demandeLe`), posé par la fonction
      `cloture-du-jour`. Les lignes du 13 novembre 2026 au soir portent aussi
      `pieceDemandeeLe` et `pieceLe` (la facture demandée au Trône, retirée le
      14 novembre : aucune facture ne part sans la direction) ; plus rien ne
      les lit. */
  caissier?: MarqueDuCaissier;
  /** ELLE A TERMINÉ ELLE-MÊME — 6 novembre 2026 (« Terminer et régler »). La
      cliente a déclaré avoir terminé, par Ma Couronne, le site ou le WhatsApp
      de la Maison : la fonction `terminer-et-regler` pose cette marque, le
      serveur seul. Un poste du Trône écrit alors sa pièce au tarif de sa tête
      (`useLaFinDuRituel`), sans honorer : le rendez-vous passe honoré quand
      elle a réglé. Voir shared/terminer-et-regler-pur.ts. */
  termineParElle?: MarqueDeLaFin;
  /** PASSÉ « HONORÉ » À SON RÈGLEMENT (6 novembre 2026) : la fonction
      `regler-la-seance` l'écrit quand la pièce d'un rendez-vous qu'elle a
      terminé est soldée. Les suites (points, stock, mission) se font au
      Trône, par un seul poste, qui réserve `suitesLe`, comme pour Grenat. */
  honoreAuReglement?: MarqueDeLHonneur;
  /** LA FIN RÉELLE DU RITUEL (3 décembre 2026, lot 3 des demandes de
      l'équipe) : l'heure dite par l'équipe sur WhatsApp (« fini à 11h15 »),
      sinon celle de son message. */
  finReelle?: { le: string; dite?: string };
  /** QUI L'A ENCAISSÉ PAR WHATSAPP : le membre, sa déclaration, l'instant ;
      depuis le lot 3e (3 décembre 2026), combien, comment, et ce qui sort de
      l'ordinaire (l'erreur reçue en trop, la remise, le reste dû, la
      référence MTN ou « à pointer »). */
  encaissePar?: {
    staffId: string; prenom: string; demande: string; le: string;
    totalXof?: number; moyen?: string; erreurXof?: number; remiseXof?: number; resteDuXof?: number; ref?: string; aPointer?: boolean;
  };
  /** DÉPLACÉ PAR L'ÉQUIPE SUR WHATSAPP (lot 1 des demandes à Opale). */
  deplacePar?: string;
  deplaceLe?: string;
  deplaceParNom?: string;
  deplaceDe?: { date: string; time: string };
  /** POSÉ PAR L'ÉQUIPE SUR WHATSAPP (lot 2) : `whatsapp-equipe`. */
  poseeVia?: string;
  /** Une trace d'avant le 6 novembre 2026 (« la séance rendue ») : plus rien
      ne la lit, il n'y a plus de séance manquée à rendre. */
  rendue?: { le: string; motif: string; par?: string };
  /** Proposée par la Maison (la cadence posée d'avance), en attente d'elle. */
  proposeeLe?: string;
  /** LA COUVERTURE RETIRÉE AU COMPTOIR, avec son motif (geste sensible). La
      séance revient à la formule et se règle au tarif de sa tête ; Ma
      Couronne le dit à la cliente, le motif reste au Trône. */
  couvertureRetiree?: { le: string; motif: string; par?: string };
};

/* ── LES SÉANCES DE SUITE (15 août) ───────────────────────────────────
   « Il a pris un soin de reconstruction intensive 2 séances. Il va payer une
   séance et réserver sa deuxième aujourd'hui sans payer. » — et « ça peut
   arriver qu'on finisse en 1 séance ».

   Le nombre de séances ne se sait donc PAS à la prise : le poser d'avance
   ferait promettre une venue qui n'aura peut-être pas lieu. La série se
   construit à mesure — on rattache la séance suivante au rituel déjà facturé,
   le jour où l'on sait qu'elle est nécessaire.

   La règle de valeur existait déjà (`apptTotalXof` : une séance 2+ vaut zéro,
   partout) ; ce qui manquait, c'était le geste pour la poser au comptoir. */

/* ══ ASSEOIR UN FOYER — 2 septembre 2026 ═════════════════════════════
   Deux têtes au même créneau demandent DEUX MAÎTRES. Sinon elles passent l'une
   après l'autre, et c'est la durée de la première qui décide de l'heure de la
   seconde.

   LE CALCUL EST PUR : il ne lit ni le magasin ni l'horloge, il place. L'écran
   lui dit qui vient, combien de temps, et quels maîtres sont libres. */

const minVersHeure = (m: number): string =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const heureVersMin = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** Deux rendez-vous se chevauchent-ils ? Bornes ouvertes : finir à 14:00 et
    commencer à 14:00 ne se chevauche pas, c'est le fauteuil qui se libère. */
export const chevauche = (debutA: string, dureeA: number, debutB: string, dureeB: number): boolean => {
  const a = heureVersMin(debutA);
  const b = heureVersMin(debutB);
  return a < b + Math.max(1, dureeB) && b < a + Math.max(1, dureeA);
};

/** LES MAÎTRES LIBRES À CETTE HEURE-LÀ, ce jour-là.

    UN RENDEZ-VOUS ANNULÉ NE TIENT PLUS LE FAUTEUIL. Le compter ferait refuser
    « ensemble » pour une place qui est libre, et la Maison proposerait deux
    créneaux à la suite sans raison. */
export function maitresLibres(o: {
  appts: readonly Appointment[];
  branchId: string;
  dateIso: string;
  heure: string;
  dureeMin: number;
  maitres: readonly string[];
  /** Les rendez-vous qu'on est en train de poser, et qui tiennent déjà. */
  dejaPoses?: readonly { master: string; time: string; dureeMin: number }[];
  /** LA VRAIE DURÉE D'UN RENDEZ-VOUS (1er décembre 2026, audit A5) : celle que
      l'écran lit (`apptDurationMin`, la grille et le catalogue). Sans elle,
      une heure pour un rendez-vous sans durée écrite, comme avant. */
  dureeDe?: (a: Appointment) => number;
}): string[] {
  const duJour = o.appts.filter((a) => a.branchId === o.branchId && a.date === o.dateIso && a.status !== 'annulé');
  const duree = o.dureeDe ?? ((a: Appointment) => a.dureeMin || 60);
  return o.maitres.filter((m) => {
    const pris = duJour.some((a) => a.master === m && chevauche(o.heure, o.dureeMin, a.time, duree(a)));
    if (pris) return false;
    return !(o.dejaPoses ?? []).some((d) => d.master === m && chevauche(o.heure, o.dureeMin, d.time, d.dureeMin));
  });
}

export type TeteAPlacer = { clientId: string; dureeMin: number };
export type PlaceDuFoyer = { clientId: string; time: string; master: string };

/** OÙ S'ASSEOIT CHAQUE TÊTE DU FOYER.

    `ensemble` : chacune prend un maître libre à elle, toutes à la même heure.
    S'il manque un maître, LES SURNUMÉRAIRES PASSENT À LA SUITE plutôt que
    d'être refusées : une famille qui s'est déplacée ne repart pas parce que la
    Maison n'a que deux fauteuils.

    `à la suite` : toutes chez le premier maître, l'une après l'autre, chacune
    décalée de la durée de celle d'avant.

    ON NE MET JAMAIS DEUX TÊTES CHEZ LE MÊME MAÎTRE À LA MÊME HEURE. C'est la
    seule règle qui ne se négocie pas : elle ferait promettre un fauteuil qui
    n'existe pas, et la faute se découvre à l'arrivée, devant la famille.

    PLUS UTILISÉE PAR LE TRÔNE depuis le 1er décembre 2026 (audit A5) : la
    fenêtre du foyer place ses têtes par `placeLeFoyerALaRegle`
    (shared/la-regle-de-pose-pur.ts), la règle de la Maison, où Team reçoit
    deux têtes quand l'une a moins de 150 locks. Gardée pour son banc. */
export function placeLeFoyer(o: {
  tetes: readonly TeteAPlacer[];
  maitresLibres: readonly string[];
  maitreParDefaut: string;
  heure: string;
  ensemble: boolean;
}): PlaceDuFoyer[] {
  if (o.tetes.length === 0) return [];
  const places: PlaceDuFoyer[] = [];
  if (o.ensemble && o.maitresLibres.length > 0) {
    /* CHACUNE SON MAÎTRE, tant qu'il y en a. */
    const front = o.tetes.slice(0, o.maitresLibres.length);
    front.forEach((t, i) => places.push({ clientId: t.clientId, time: o.heure, master: o.maitresLibres[i] }));
    /* LES SUIVANTES REPRENNENT LE PREMIER MAÎTRE, à la suite de sa tête. */
    let curseur = heureVersMin(o.heure) + (front[0]?.dureeMin ?? 60);
    for (const t of o.tetes.slice(o.maitresLibres.length)) {
      places.push({ clientId: t.clientId, time: minVersHeure(curseur), master: o.maitresLibres[0] });
      curseur += Math.max(1, t.dureeMin);
    }
    return places;
  }
  /* À LA SUITE, chez un seul maître. */
  const maitre = o.maitresLibres[0] ?? o.maitreParDefaut;
  let curseur = heureVersMin(o.heure);
  for (const t of o.tetes) {
    places.push({ clientId: t.clientId, time: minVersHeure(curseur), master: maitre });
    curseur += Math.max(1, t.dureeMin);
  }
  return places;
}

/** Le rituel qui PORTE le prix d'une série — sa séance 1. */
export const teteDeSerie = (l: readonly Appointment[], sid: string): Appointment | undefined =>
  l.filter((a) => a.seriesId === sid).sort((a, b) => (a.seriesIndex ?? 1) - (b.seriesIndex ?? 1))[0];

/** RATTACHER une séance à un rituel déjà facturé. Le parent devient la séance 1
    s'il ne l'était pas encore, la nouvelle prend le rang suivant, et TOUS les
    membres voient leur total remis à jour — sans quoi le carnet dirait
    « séance 3/2 ». Pure : elle rend la nouvelle liste. */
export const attacheSeance = (
  l: readonly Appointment[], apptId: string, parentId: string,
): Appointment[] => {
  const enfant = l.find((a) => a.id === apptId);
  const parent = l.find((a) => a.id === parentId);
  if (!enfant || !parent || parent.id === enfant.id) return [...l];
  /* La série du parent, ou une série qui naît sur lui. */
  const sid = parent.seriesId ?? parent.id;
  const membres = l.filter((a) => a.seriesId === sid && a.id !== apptId);
  const rangs = membres.map((a) => a.seriesIndex ?? 1);
  /* Le parent n'était pas encore en série : il en devient la tête. */
  const rangMax = rangs.length ? Math.max(...rangs) : 1;
  const rang = rangMax + 1;
  return l.map((a) => {
    if (a.id === apptId) return { ...a, seriesId: sid, seriesIndex: rang, seriesTotal: rang };
    if (a.id === parent.id && !parent.seriesId) return { ...a, seriesId: sid, seriesIndex: 1, seriesTotal: rang };
    if (a.seriesId === sid) return { ...a, seriesTotal: rang };
    return a;
  });
};

/** DÉTACHER une séance — elle redevient un rituel qui se facture. Les restants
    se renumérotent, et une série retombée à UN membre n'en est plus une : ses
    marques s'effacent, sinon le carnet afficherait « séance 1/1 · incluse » sur
    un rituel parfaitement encaissable. */
export const detacheSeance = (l: readonly Appointment[], apptId: string): Appointment[] => {
  const enfant = l.find((a) => a.id === apptId);
  const sid = enfant?.seriesId;
  if (!enfant || !sid) return [...l];
  const restants = l
    .filter((a) => a.seriesId === sid && a.id !== apptId)
    .sort((a, b) => (a.seriesIndex ?? 1) - (b.seriesIndex ?? 1));
  const total = restants.length;
  const rangDe = new Map(restants.map((a, i) => [a.id, i + 1]));
  return l.map((a) => {
    if (a.id === apptId) {
      const { seriesId: _s, seriesIndex: _i, seriesTotal: _t, ...nu } = a;
      return nu as Appointment;
    }
    if (a.seriesId !== sid) return a;
    if (total <= 1) {
      const { seriesId: _s, seriesIndex: _i, seriesTotal: _t, ...nu } = a;
      return nu as Appointment;
    }
    return { ...a, seriesIndex: rangDe.get(a.id) ?? a.seriesIndex, seriesTotal: total };
  });
};

/** QUI PORTE CE RITUEL AU COMPTE — celle qui a payé quand quelqu'un l'a offert,
    la cliente sinon. Un seul juge : la dépense de la fiche, les points de
    fidélité et le nom porté par la facture doivent désigner la même personne,
    sans quoi la Maison remercierait l'une et facturerait l'autre. */
export const apptPayeurId = (a: Pick<Appointment, 'offertPar' | 'clientId'>): string =>
  a.offertPar || a.clientId;

/** COMBIEN DE FOIS ELLE EST VENUE — des VENUES, jamais des lignes.

    Deux rituels le même jour font une seule visite : la Maison a coiffé et posé
    une couleur dans la foulée. Compter les lignes ferait « revenir » quelqu'un
    qui n'est jamais reparti. Et seulement l'HONORÉ : un rendez-vous pris puis
    manqué ne dit rien d'une relation.

    Un seul compteur pour toute la Maison, parce que deux seuils s'y adossent —
    la marque « de passage » qui se lève au 2ᵉ passage, et l'entrée au Cercle au
    3ᵉ. S'ils comptaient chacun à leur façon, la fiche dirait deux chiffres pour
    la même personne et personne ne saurait lequel croire.

    `parPayeur` juge par celle qui PAIE (`apptPayeurId`) plutôt que par celle qui
    s'assied : c'est la clé des points de fidélité, et l'entrée au Cercle doit se
    compter avec la même — sinon on ouvrirait le Cercle à l'une et on
    créditerait l'autre. */
/** LES TÊTES QUE LA MAISON A RÉELLEMENT COURONNÉES — celles qui se sont assises
    au moins une fois. Un SET, construit d'une passe : la question se pose pour
    tout le CRM à la fois (têtes couronnées, têtes actives, audiences), et
    interroger `venuesHonorees` par cliente relirait le carnet entier à chaque
    fiche.

    POURQUOI CE COMPTEUR EXISTE (11 août 2026). Ouvrir un compte sur Ma Couronne
    créait une fiche pleine (`ensureClient`) : des inconnus qui n'étaient jamais
    venus comptaient parmi les têtes couronnées, et chaque inscription faussait
    un peu plus la rétention. « Tête couronnée » ne veut plus dire « fiche
    existante » mais « venue au moins une fois » — ce qui ne demande aucun
    champ, aucun entretien, et se corrige tout seul le jour où elle s'assied. */
export const tetesVenues = (appts: readonly Appointment[]): Set<string> => {
  const s = new Set<string>();
  for (const a of appts) if (a.status === 'honoré' && a.clientId) s.add(a.clientId);
  return s;
};

export const venuesHonorees = (
  appts: readonly Appointment[],
  clientId: string,
  parPayeur = false,
): number => {
  if (!clientId) return 0;
  const jours = new Set<string>();
  for (const a of appts) {
    if (a.status !== 'honoré') continue;
    if ((parPayeur ? apptPayeurId(a) : a.clientId) !== clientId) continue;
    jours.add(a.date);
  }
  return jours.size;
};

/* LES VENUES DE L'ANNÉE — 29 septembre 2026. « Calcule les venues par an,
   pas de cumul » (Yéman) : le Cercle se gagne et se garde sur les DOUZE
   DERNIERS MOIS, glissants, pour que personne ne sorte du Cercle un 1ᵉʳ
   janvier. Une venue = un jour où un rituel de CETTE tête a été honoré. Les
   autres compteurs (passage, réservation, caisse) restent au cumul. */
export const debutDeLAnnee = (aujourdhui: string): string => {
  const d = new Date(`${aujourdhui.slice(0, 10)}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
};
export const venuesDeLAnnee = (
  appts: readonly Pick<Appointment, 'status' | 'clientId' | 'date'>[],
  clientId: string,
  aujourdhui: string = new Date().toISOString().slice(0, 10),
): number => {
  if (!clientId) return 0;
  const debut = debutDeLAnnee(aujourdhui);
  const jours = new Set<string>();
  for (const a of appts) {
    if (a.status !== 'honoré' || a.clientId !== clientId) continue;
    if (a.date <= debut || a.date > aujourdhui) continue;
    jours.add(a.date);
  }
  return jours.size;
};

/* Total réellement encaissé sur un rendez-vous : `agenda-pur.ts` le porte
   depuis le 27 octobre 2026 (la fonction serveur de l'Assistant le lit). */
import { apptPaidXof } from './agenda-pur';
export { apptPaidXof };

/** Ce qui est entré CE JOUR-LÀ sur ce rendez-vous — la brique de la recette du
    jour et du registre des encaissements. Un rituel de mai payé d'avance en avril
    n'apporte rien à la recette de mai : tout est déjà tombé en avril.
    L'acompte vérifié compte lui aussi, à la date où il a été reconnu reçu. */
export const apptCashOnDay = (a: Appointment, iso: string): number => {
  const versements = (a.payments ?? []).filter((p) => p.date === iso).reduce((s, p) => s + (Number(p.amountXof) || 0), 0);
  const acompte = a.depositConfirmed && (a.depositConfirmedAt ?? a.date) === iso ? Number(a.depositXof) || 0 : 0;
  /* Sans journal, on ne sait pas dater les versements : le total tombe le jour du
     rituel, comme avant. C'est le comportement d'origine, conservé tel quel. */
  const sansJournal = !a.payments?.length && a.date === iso ? Number(a.paidXof) || 0 : 0;
  return versements + acompte + sansJournal;
};

/** Reste dû sur un rendez-vous, acompte vérifié déduit. Jamais négatif : un
    trop-perçu est un pourboire ou une erreur de saisie, pas une dette de la Maison. */
export const apptDueXof = (a: Appointment, totalXof: number): number =>
  Math.max(0, totalXof - apptPaidXof(a) - (a.depositConfirmed ? Number(a.depositXof) || 0 : 0));

/** Date ISO à J+offset (calculée au chargement — le carnet suit le présent). */
const dOff = (offset: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/* Maison neuve — aucune donnée de démonstration ; tout naît de l’usage. */
export const APPOINTMENTS_SEED: Appointment[] = [];

export const appointmentsStore = createStore<Appointment[]>('mnd_appointments', APPOINTMENTS_SEED);
export const useAppointments = () => useStore(appointmentsStore);

import { bindCollection, bindDocument } from './sync';
import { supabase } from './supabase';
bindCollection(appointmentsStore, 'appointments');

/** ÉCRIRE UN RENDEZ-VOUS ET LE SAVOIR — 16 août 2026.

    Un rituel annulé depuis Ma Couronne n'est JAMAIS revenu annulé au Trône
    (constaté par Yéman sur son rendez-vous du 19 août). Le geste écrivait dans
    le magasin, le magasin poussait, et la cliente lisait « Rendez-vous
    annulé » — pendant que le salon gardait le créneau.

    Deux silences se prêtaient main-forte : ① une poussée REFUSÉE par les
    droits était comptée comme réussie (voir `sync.ts`), donc jamais retentée ;
    ② un `update` que la RLS écarte ne lève AUCUNE erreur — il touche zéro
    ligne, et zéro ligne ressemble à un succès.

    D'où ce chemin, pour les gestes qui ENGAGENT la Maison (annuler, déplacer) :
    on écrit, puis on DEMANDE au serveur ce qu'il a vraiment fait. `.select()`
    rend la ligne touchée ; aucune ligne rendue = rien n'est arrivé, et l'écran
    doit le dire au lieu de féliciter. Sans backend (Maison en local), il n'y a
    rien à transmettre : c'est un succès. */
export async function ecrisRendezVous(
  id: string,
  patch: Partial<Appointment>,
): Promise<boolean> {
  appointmentsStore.set((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  if (!supabase) return true;
  const a = appointmentsStore.get().find((x) => x.id === id);
  if (!a) return false;
  try {
    const { data, error } = await supabase
      .from('appointments')
      .update({ id: a.id, branch_id: a.branchId ?? null, data: a })
      .eq('id', id)
      .select('id');
    if (error) {
      console.warn('[mnd] écriture du rendez-vous refusée :', error.message);
      return false;
    }
    return (data?.length ?? 0) === 1;
  } catch (e) {
    console.warn('[mnd] écriture du rendez-vous injoignable :', e);
    return false;
  }
}

/* EFFACEMENT VOLONTAIRE de TOUS les rendez-vous — chemin dédié qui SUPPRIME
   directement côté serveur (l'app est connectée en staff, la RLS l'autorise),
   CONTOURNANT à dessein le garde-fou anti-suppression-de-masse de la synchro
   (fait pour bloquer les vidages ACCIDENTELS, pas les volontaires).
   ⚠ Irréversible : il n'existe PLUS de filet côté base. Les tables `import_*`,
   zone d'atterrissage de la migration de l'ancien ERP, ont été vidées puis
   retirées du schéma le 30-07-2026 (supabase/drop_import_tables.sql) — la copie
   de référence de ces rendez-vous vit dans l'ancien ERP, hors de cette base.
   Le seul filet restant est l'export JSON de Système · Paramètres.

   DEUX CORRECTIONS, apprises à la dure le 30-07-2026.

   ① ON N'EFFACE PLUS PAR BRANCHE. Le filtre `.eq('branch_id', …)` laissait
      derrière tout rendez-vous rattaché à une branche SUPPRIMÉE : 385 sur 792
      portaient `br-xrnyd4nh7x`, une branche qui n'existe plus. Le carnet
      paraissait vidé, et la moitié de l'histoire dormait encore au serveur —
      invisible partout sauf sous « Toutes les branches » d'Analytics.
      `branchId` est conservé en paramètre pour la trace de l'appelant.

   ② ON VIDE AUSSI LE CACHE LOCAL, sinon l'effacement se défait tout seul.
      À l'hydratation, une table serveur VIDE est traitée comme une maison
      neuve à amorcer : la synchro repousse alors le contenu du navigateur
      (voir `bindCollection`, branche `else`). Serveur vide + cache plein =
      les 792 rendez-vous remontent au rechargement. Le commentaire d'origine
      affirmait le contraire ; il avait tort.

      On écrit `[]` DANS localStorage plutôt que d'effacer la clé : une clé
      absente fait repartir la SEMENCE du code, qui génère des rendez-vous
      autour d'aujourd'hui. Et on écrit directement, sans passer par le
      magasin, pour ne pas déclencher une poussée de 792 suppressions que le
      garde-fou refuserait de toute façon — bruyamment. */
export async function wipeAppointments(_branchId: string): Promise<number> {
  const count = appointmentsStore.get().length;
  if (supabase) {
    /* `not id is null` = toutes les lignes, quelle que soit leur branche. */
    const { error } = await supabase.from('appointments').delete().not('id', 'is', null);
    if (error) throw new Error(error.message);
    localStorage.setItem(appointmentsStore.key, '[]');
  } else {
    // Mode local (sans backend) : le magasin est la seule vérité.
    appointmentsStore.set(() => []);
  }
  return count;
}

/* ----- Rappels WhatsApp déjà envoyés -----
   Une trace SYNCHRONISÉE (le comptoir et le téléphone du maître doivent voir le
   même carnet de rappels : sans ça, la cliente en reçoit deux, ou aucun).
   Clé = `<id du RDV>:<date du RDV>:<j1|h1>` — la DATE est dans la clé à dessein :
   un rendez-vous déplacé redevient « à rappeler », son ancien rappel ne vaut plus.
   Les clés de plus d'une semaine sont élaguées à chaque écriture (le document
   reste petit sans jamais qu'on ait à le purger à la main).
   ⚠ Document (LWW) et non collection : deux appareils qui marquent un rappel à la
   même seconde peuvent en perdre un — le pire des cas est un rappel envoyé deux
   fois, jamais une perte d'argent. */
export type ReminderKind = 'j1' | 'h1';

export const remindersSentStore = createStore<string[]>('mnd_reminders_sent', []);
bindDocument(remindersSentStore, 'mnd_reminders_sent');
export const useRemindersSent = () => useStore(remindersSentStore);

export const reminderKey = (apptId: string, date: string, kind: ReminderKind): string =>
  `${apptId}:${date}:${kind}`;

/** Date (AAAA-MM-JJ) portée par une clé de rappel — '' si la clé est d'un autre âge. */
const keyDate = (k: string): string => k.split(':')[1] ?? '';

export function markReminderSent(apptId: string, date: string, kind: ReminderKind): void {
  const key = reminderKey(apptId, date, kind);
  const floor = dOff(-8); // au-delà d'une semaine, un rappel n'apprend plus rien
  remindersSentStore.set((prev) =>
    prev.includes(key) ? prev : [...prev.filter((k) => keyDate(k) >= floor), key]);
}

/* LES BORNES DE REPLI DU CALENDRIER — 8 h à 18 h.

   Elles étaient la SEULE vérité de la grille, alors que la Maison porte par
   ailleurs des horaires par jour (`mnd_salon_hours`) que « Mon mois » lit pour
   juger la ponctualité. Deux vérités qui s'ignorent : le calendrier ouvrait à
   8 h quand le pointage attendait 9 h, et personne ne pouvait les accorder —
   aucun écran ne réglait les heures du salon.

   Ces constantes ne servent plus que de repli, quand les heures du salon ne
   disent rien. Voir `bornesDuSalon`. */
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 18;

/** L'amplitude à couvrir par la grille : la plus large de la semaine, arrondie
    à l'heure. Une grille par jour ferait sauter la hauteur des blocs d'un jour
    à l'autre ; une amplitude commune garde la semaine lisible. */
export const bornesDuSalon = (
  horaires: Record<string, { open: string; close: string; closed: boolean }>,
): { ouverture: number; fermeture: number } => {
  const heure = (t: string | undefined): number | undefined => {
    const m = /^(\d{1,2})\s*[h:]\s*(\d{2})?$/.exec((t ?? '').trim());
    return m ? Number(m[1]) : undefined;
  };
  let min: number | undefined;
  let max: number | undefined;
  for (const j of Object.values(horaires ?? {})) {
    if (!j || j.closed) continue;
    const o = heure(j.open);
    const f = heure(j.close);
    if (o !== undefined) min = min === undefined ? o : Math.min(min, o);
    if (f !== undefined) max = max === undefined ? f : Math.max(max, f);
  }
  return {
    ouverture: min ?? OPEN_HOUR,
    /* +1 pour que la dernière heure d'ouverture reste cliquable. */
    fermeture: Math.max((max ?? CLOSE_HOUR), (min ?? OPEN_HOUR) + 1),
  };
};

/** ══ QUAND CE RENDEZ-VOUS A ÉTÉ POSÉ — 5 septembre 2026 ═══════════

    « Je ne comprends toujours pas quand est-ce que les RDV ont été pris, à
    quelle heure, sur Le Trône ou sur Ma Couronne par le client lui-même ? »
    (Yéman).

    HUIT CHEMINS POSENT DES RENDEZ-VOUS : la modale du carnet, la fiche d'une
    cliente, le foyer, la cadence d'un abonnement, la reprise à la clôture, la
    reprogrammation à l'encaissement, la pièce d'un rituel, et Ma Couronne. Un
    seul les estampillait. Chacun passe désormais par ici : c'est la seule façon
    qu'aucun n'oublie, et que le neuvième, écrit dans six mois, n'oublie pas non
    plus.

    ON N'ESTAMPILLE JAMAIS DEUX FOIS. Une reprogrammation modifie un rendez-vous
    existant : réécrire son heure de pose effacerait le seul témoin de sa
    naissance, et le comptoir croirait la demande toute fraîche. */
export const estampilleLaPose = <T extends Appointment>(a: T): T =>
  (a.creeLe ? a : { ...a, creeLe: new Date().toISOString() });

/** La même chose pour une fournée — une série, un foyer, une cadence. */
export const estampilleLesPoses = <T extends Appointment>(as: readonly T[]): T[] =>
  as.map(estampilleLaPose);

/** ══ POSER UN RENDEZ-VOUS NEUF, UN SEUL GESTE — 2 novembre 2026 ══════
    Le geste d'écriture de « Poser le rendez-vous » dans la fenêtre du
    rendez-vous, sorti pour que « Son prochain rituel » à la Caisse passe
    par le MÊME : la pose estampillée (et ses séances incluses), puis la
    série rattachée s'il y a lieu. Rien d'autre ne part d'ici : la
    confirmation WhatsApp, c'est la fonction confirmation-rdv qui balaie le
    carnet toutes les dix minutes et confirme ce qui est neuf, confirmé,
    sans `sansConfirmation`, posé avant son heure. Un rendez-vous écrit par
    ce chemin reçoit donc exactement ce que reçoit celui de la fenêtre. */
export function poseUnRendezVous(
  rdv: Appointment,
  o: { suites?: readonly Appointment[]; attache?: (l: Appointment[]) => Appointment[] } = {},
): Appointment {
  appointmentsStore.set((prev) => {
    const avec = [...prev, estampilleLaPose(rdv), ...estampilleLesPoses(o.suites ?? [])];
    return o.attache ? o.attache(avec) : avec;
  });
  return appointmentsStore.get().find((x) => x.id === rdv.id) ?? rdv;
}

/* ══ UN RENDEZ-VOUS POSÉ APRÈS SON HEURE NE SE DIT À PERSONNE — 13 sept. 2026 ══
   « Chaque fois que je pose un rendez-vous dans le passé, n'envoie aucun
   WhatsApp, aucun rappel, rien à la cliente par l'API » (Yéman).

   Un rituel saisi après coup (une venue sans rendez-vous, un carnet rattrapé
   le soir) n'est pas une réservation : ni confirmation, ni rappel, ni demande
   d'avis. LE JUGE : l'instant du rendez-vous, à l'heure du salon, comparé à
   l'instant où il a été POSÉ, signé par la base (0092) sinon `creeLe`. Un
   rendez-vous déplacé ensuite vers l'avenir redevient une réservation, et
   retrouve ses messages.

   RECOPIÉ À L'IDENTIQUE dans les fonctions confirmation-rdv et avis-google
   (une fonction Edge n'importe rien du dépôt) ; éprouvé par `verifie-envois`. */

/** L'instant du rendez-vous, à l'heure du salon (UTC+1, sans heure d'été).
    Sans heure lisible, la fin du jour : un rendez-vous du jour sans heure
    n'est pas encore passé. */
export const momentDuRdv = (a: { date: string; time?: string }): number => {
  const h = /^\d{1,2}:\d{2}$/.test(a.time ?? '') ? (a.time as string).padStart(5, '0') : '23:59';
  return new Date(`${a.date}T${h}:00+01:00`).getTime();
};

/** Posé à son heure ou après ? `poseLe` = l'heure signée par la base, qui
    l'emporte sur l'horloge de l'appareil. Sans aucune date de pose, on ne
    présume rien. */
export const poseApresSonHeure = (a: { date: string; time?: string; creeLe?: string }, poseLe?: string): boolean => {
  const quand = Date.parse(poseLe ?? a.creeLe ?? '');
  return Number.isFinite(quand) && momentDuRdv(a) <= quand;
};

/* ══ « C'EST CONFIRMÉ » NE SE DIT QUE D'UN RENDEZ-VOUS CONFIRMÉ — 18 sept. 2026 ══
   Arbitrage de Yéman (maquette `maquette-le-journal-des-envois.html`) : un
   rendez-vous posé « en attente », qu'il vienne du site ou du Trône, reçoit sa
   confirmation le jour où il passe à « confirmé », jamais avant. Avant, tout
   rendez-vous non annulé la recevait, et la cliente du site lisait « c'est
   confirmé » sur une place que la Maison n'avait pas encore acceptée.
   Sans fiche, pas de numéro : il attend sa fiche (`rattachementsAFaire`,
   shared/demandes). À venir, jugé à l'heure du salon.

   RECOPIÉ À L'IDENTIQUE dans la fonction confirmation-rdv ; éprouvé par
   `verifie-envois`. */
export const estAConfirmer = (
  a: { status: string; clientId?: string; date: string; time?: string },
  maintenantMs: number,
): boolean => a.status === 'confirmé' && !!a.clientId && momentDuRdv(a) > maintenantMs;

/* ══ UNE CONFIRMATION NE RATTRAPE JAMAIS LE PASSÉ — 21 septembre 2026 ══
   « Pourquoi tous ces messages sont partis aujourd'hui à 18 h ? Je veux
   juste les rappels du lendemain, pas tous les rendez-vous d'ici 2027 »
   (Yéman). Ce soir-là, une écriture en bloc a touché des rendez-vous
   d'octobre ; le balayage les a crus neufs et chaque cliente a reçu « c'est
   confirmé » des semaines après avoir pris sa place.

   LA FAUTE ÉTAIT DE REGARDER LA DERNIÈRE ÉCRITURE : elle bouge à chaque
   geste, à chaque synchronisation, à chaque réparation. ON REGARDE DONC
   L'HEURE DE POSE, qui ne bouge jamais : celle que signe la base (trace
   0092), à défaut `creeLe`. Sans aucune heure de pose, on ne confirme pas :
   un rendez-vous d'avant ces traces n'a pas à recevoir un mot aujourd'hui.

   LA RÉSERVATION DU SITE FAIT EXCEPTION, et c'est tout son objet : elle naît
   « en attente » le soir, la Maison la confirme le lendemain matin, et c'est
   à ce moment-là que la cliente doit être prévenue.

   WHATSAPP AUSSI — 9 octobre 2026 : une inconnue qui réserve sur WhatsApp
   n'a pas encore de fiche, son rendez-vous attend le rattachement comme
   celui du site. La ligne `conf-<rdv>-whatsapp` posée avec lui verrouille
   le modèle payant ; une parole échouée laisse le modèle prendre le relais.

   RECOPIÉ À L'IDENTIQUE dans la fonction confirmation-rdv ; éprouvé par
   `verifie-envois`. */
export const confirmationEstNeuve = (
  a: { source?: string; creeLe?: string },
  poseLe: string | undefined,
  maintenantMs: number,
  fenetreMs: number,
): boolean => {
  if (a.source === 'site' || a.source === 'whatsapp') return true;
  const pose = Date.parse(poseLe ?? a.creeLe ?? '');
  return Number.isFinite(pose) && maintenantMs - pose <= fenetreMs;
};

/* ══ CE QUE LA MAISON A ÉCRIT DANS UNE NOTE — 5 septembre 2026 ══════
   « Quand je prends RDV et je mets une note, est-ce que cela peut apparaître
   quelque part sur la fiche du client aussi ? » (Yéman).

   UNE NOTE MÊLE DEUX ÉCRITURES. La Maison y met une observation — « comptage
   de locks ce jour : 445 » — et les automatismes y ajoutent leur comptabilité :
   « Cadence de l'abonnement », « Séance 2/3 », « Reprise posée à la clôture ».
   Les premières valent pour la TÊTE et méritent la fiche ; les secondes
   expliquent pourquoi le rendez-vous existe, et n'apprennent rien d'elle.

   ON NE CACHE RIEN LÀ OÙ LE DÉTAIL VIT : le fil du parcours montre la note
   entière, technique comprise. Ce juge sert à choisir CE QU'ON MET EN AVANT,
   et rend une chaîne vide quand la note ne dit rien de la tête.

   ERRER DU CÔTÉ DE MONTRER : un fragment inconnu est tenu pour humain. Rater
   une observation coûte plus cher qu'afficher une ligne de trop. */
const FRAGMENTS_DE_MACHINE: RegExp[] = [
  /^cadence de l['’]abonnement$/i,
  /^ABO-\d{4}-\d+$/i,
  /^reprise posée à la clôture/i,
  /^reprogrammé depuis l['’]encaissement$/i,
  /^date proposée le /i,
  /^séance \d+\s*\/\s*\d+$/i,
  /^forfait$/i,
  /^toutes les \d+ semaines$/i,
  /^reprise \d{4}$/i,
];

export const noteDeLaMaison = (note?: string): string =>
  (note ?? '')
    .split('·')
    .map((t) => t.trim())
    .filter((t) => t !== '' && !FRAGMENTS_DE_MACHINE.some((r) => r.test(t)))
    .join(' · ');
