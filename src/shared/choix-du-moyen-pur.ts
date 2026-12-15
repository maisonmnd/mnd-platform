/* ══ LE CHOIX DU MOYEN · 12 novembre 2026 ═══════════════════════════════
   Maquette « Le choix du moyen » (claude.ai DnRyTv95VLvgXosuEBzDF4,
   public/maquette-le-choix-du-moyen.html), « construis » de Yéman le
   12 novembre 2026. Aucun choix n'était coché au sélecteur : ce sont les six
   propositions de la maquette.

   · UNE SEULE TUILE « Mobile money » : le Trône choisit le moyen, la
     caissière peut changer d'un toucher (« Autre moyen ») ;
   · LA BASCULE SEULE : un prestataire qui ne répond pas est passé, et la
     fenêtre le dit en une ligne ;
   · l'affiche Chap Chap de KkiaPay est RETIRÉE (Tap & Go et « Payer par
     MTN » la remplacent, et se confirment seuls) ;
   · MTN MoMoPay en SECOURS : proposé seulement quand l'API MTN et FedaPay ne
     répondent pas ; il reste à portée de main pour un argent déjà reçu ;
   · à distance, rien à rebrancher ; l'argent des comptes : la paie du 5
     d'abord, le surplus à la banque le lundi (lots suivants).

   L'ORDRE, AU COMPTOIR. « Payer par MTN » d'abord : MTN confirme seul, et
   depuis le 20 novembre 2026 la cliente paie ses frais (1,6 %, réglés dans
   Paramètres › Paiements ; le 12 novembre, la Maison les gardait). Ensuite
   FedaPay (Moov, Celtiis, et MTN quand l'API MTN est fermée), puis Tap & Go
   (FedaPay, sans internet). La carte : le TPE de KkiaPay, puis le terminal
   de la banque.

   « ELLE L'A DÉJÀ ENVOYÉ » — 3 décembre 2026, les Portes du paiement (P6,
   choix M02 de la maquette RL9nsdpE…), DANS LE BLOC « LE PAIEMENT » DE LA
   VENTE SEULEMENT (`bloc`). L'ancien « MTN MoMoPay » y prend le nom du
   geste (L12) : l'argent est déjà arrivé, sur MoMoPay Maison ou sur le
   compte MTN perso, et le bloc demande sa référence ou un mot. Il vient
   JUSTE APRÈS « Payer par MTN », mais il n'est JAMAIS proposé d'office,
   même quand tout le reste se tait : c'est l'équipe qui dit que l'argent
   est là, jamais la règle. Un numéro Moov ou Celtiis : KkiaPay en tête, et
   « Payer par MTN » se GRISE, avec sa raison. Dans la vente de la Caisse,
   FedaPay et Tap & Go vivent sous « Autres », en attente de sa décision D3.
   DEPUIS V7 (15 décembre 2026), c'est LA règle : la fenêtre « Encaisser le
   rituel », qui les proposait sous Mobile money, est retirée ; plus aucun
   appel ne les met dans la voie (l'option `sansFedaPay` est partie).
   LES MOYENS DU SERVEUR DANS LA VENTE — 9 décembre 2026 (les Portes du
   paiement, V2, écran C). Payer par MTN, KkiaPay au Trône et le QR de son
   rendez-vous entrent dans la vente d'un rendez-vous qui n'a pas encore sa
   pièce : la vente émet la pièce du ticket, le serveur règle son reste.
   Sans rendez-vous, ils restent masqués (`railsDuServeur` faux, « sans
   rendez-vous ») ; quand le ticket n'égale pas le rituel (la Gamme, une
   remise, un code, une part, l'avoir : `peutDemanderAuServeur`), ils se
   GRISENT avec la raison (`serveurGrise`), comme hors ligne (`horsLigne`).
   LA FENÊTRE « ENCAISSER LE RITUEL » GARDE SA RÈGLE (contre-relecture du
   3 décembre 2026) : elle ne demande encore ni référence ni mot. Son
   « MTN MoMoPay » garde son nom, son code 909099 et sa place (en dernier,
   proposé en secours quand MTN et FedaPay se taisent), jusqu'à ce qu'elle
   passe au bloc (lot V3).

   LA CARTE PAR LE TPE KKIAPAY — 21 novembre 2026, au soir. « Quand on
   choisit carte, on va sur FedaPay, qui ne prend pas les cartes ; il n'y a
   que KkiaPay. Il faut écrire « carte par KkiaPay ». On a le TPE de
   KkiaPay, qui fait le tap to pay : elle tape sa carte et on collecte le
   paiement » (Yéman), puis « le TPE seul » au sélecteur. Le QR FedaPay de
   la carte est retiré. Le Trône ne parle pas au TPE (KkiaPay n'en publie
   pas l'API) : la caissière y passe le montant, frais de carte compris,
   elle pose sa carte, et le ticket donne le n° d'autorisation. L'argent
   arrive chez KkiaPay : le moyen « Carte · KkiaPay », la caisse KkiaPay.

   KKIAPAY POUR MTN, MOOV ET CELTIIS, ET LE QR DE SON RENDEZ-VOUS — 22 novembre
   2026. « Il reste le QR code du TPE ou de la carte, et KkiaPay MTN, Moov et
   Celtiis en paiement API » (Yéman), puis au sélecteur « après Payer par
   MTN » et « le QR de son rendez-vous ». KkiaPay ne publie pas d'API qui
   demande l'argent depuis un serveur : sa fenêtre de paiement s'ouvre sur
   le Trône, la caissière y tape son numéro, la demande part sur son
   téléphone. Les deux passent par le lien « Régler » de son rendez-vous
   (`regler-la-seance`) : le serveur redemande la vérité à KkiaPay et pose
   l'argent sur la pièce, caisse KkiaPay, comme « Payer par MTN ». Un
   numéro MTN : Payer par MTN, puis KkiaPay ; Moov ou Celtiis : KkiaPay
   d'abord ; FedaPay reste derrière. La carte : le TPE, puis le QR, puis le
   terminal de la banque. KkiaPay ajoute ses frais pour elle.

   Tout se décide ici, sans magasin ni React : `scripts/verifie-le-choix-du-moyen`
   le rejoue. L'écran (`clients/actions.tsx`) et la lecture de la santé
   (`clients/sante-des-moyens.ts`) ne font qu'appliquer. */
import { TAUX_AJOUTE_MTN_PCT, estUnNumeroMtn, msisdnDe } from './collecte-mtn-pur';
import { NOM_DU_MTN_NOTE } from './reference-mtn-pur';

/** La tuile que la caissière touche. */
export type Voie = 'mobile' | 'carte';
/** Les moyens du comptoir, tels que la règle les range. */
export type Rail = 'mtn' | 'kkiapay' | 'fedapay' | 'tapgo' | 'momopay' | 'tpeKkiapay' | 'qrKkiapay' | 'terminal';
/** Les prestataires que le Trône relit. */
export type Prestataire = 'mtn' | 'fedapay';

export type FicheDuRail = {
  nom: string;
  sous: string;
  voie: Voie;
  /** Le prestataire confirme lui-même : rien à pointer le soir. */
  seConfirmeSeul: boolean;
  prestataire?: Prestataire;
  /** Ce que la cliente paie en plus, dit en clair. */
  frais: string;
  /** Un moyen de secours : jamais proposé tant qu'un autre répond. */
  secours?: boolean;
};

export const RAILS: Record<Rail, FicheDuRail> = {
  mtn: { nom: 'Payer par MTN', sous: 'la demande part sur son téléphone', voie: 'mobile', seConfirmeSeul: true, prestataire: 'mtn', frais: 'frais MTN ajoutés pour elle' },
  kkiapay: { nom: 'KkiaPay', sous: 'la demande part sur son téléphone', voie: 'mobile', seConfirmeSeul: true, frais: 'KkiaPay ajoute ses frais pour elle' },
  fedapay: { nom: 'FedaPay', sous: 'la demande part sur son téléphone', voie: 'mobile', seConfirmeSeul: true, prestataire: 'fedapay', frais: 'frais FedaPay ajoutés pour elle' },
  tapgo: { nom: 'Tap & Go', sous: 'elle compose le code, tous réseaux, sans internet', voie: 'mobile', seConfirmeSeul: true, prestataire: 'fedapay', frais: 'frais Tap & Go ajoutés pour elle' },
  momopay: { nom: 'MTN MoMoPay', sous: 'code 909099', voie: 'mobile', seConfirmeSeul: false, frais: 'frais dans le code MoMo', secours: true },
  tpeKkiapay: { nom: 'Carte, par KkiaPay', sous: 'elle tape sa carte sur le TPE', voie: 'carte', seConfirmeSeul: false, frais: 'KkiaPay ajoute ses frais pour elle' },
  qrKkiapay: { nom: 'QR, par KkiaPay', sous: 'elle paie sur son téléphone, carte ou mobile money', voie: 'carte', seConfirmeSeul: true, frais: 'KkiaPay ajoute ses frais pour elle' },
  terminal: { nom: 'Terminal de la banque', sous: 'la carte tendue au terminal', voie: 'carte', seConfirmeSeul: false, frais: 'commission de la banque', secours: true },
};

/** « ELLE L'A DÉJÀ ENVOYÉ » : le rail MoMoPay tel que le bloc « Le paiement »
    le montre (P6, 3 décembre 2026). Jamais un secours : jamais proposé. */
export const RAIL_DU_MTN_NOTE: FicheDuRail = { nom: NOM_DU_MTN_NOTE, sous: 'l’argent est arrivé par MTN', voie: 'mobile', seConfirmeSeul: false, frais: 'aucun frais' };
/** La fiche d'un rail, dans le bloc « Le paiement » (`bloc`) ou dans la fenêtre. */
export const ficheDuRail = (r: Rail, o: { bloc?: boolean } = {}): FicheDuRail => (o.bloc && r === 'momopay' ? RAIL_DU_MTN_NOTE : RAILS[r]);

/** LE MOYEN ÉCRIT SUR LA PIÈCE pour une carte passée au TPE KkiaPay. Il dit
    « carte » (la trace : la référence du reçu, ou sa photo) et « KkiaPay »
    (`familleDuMoyen` le range chez KkiaPay avant la carte : l'argent est
    sur le compte KkiaPay, il va dans la caisse KkiaPay). */
export const MOYEN_CARTE_KKIAPAY = 'Carte · KkiaPay';
/** LES FRAIS DE KKIAPAY SUR UNE CARTE, 2,3 % : KkiaPay les ajoute LUI-MÊME
    au paiement, pour la cliente (son reçu du 21 novembre 2026 : opération
    64 480 F, frais de transaction 2,3 % 1 484 F, total payé 65 964 F). Le
    Trône n'ajoute donc rien à la part : il dit seulement ce qu'elle paiera. */
export const FRAIS_KKIAPAY_CARTE_PCT = 2.3;
/** LES FRAIS DE KKIAPAY SUR LE MOBILE MONEY, 1,5 % : la tarification du compte
    de la Maison, lue chez KkiaPay le 22 novembre 2026 (MTN, Moov et Celtiis à
    1,5 %, « payés par la cliente ») ; la page « Régler » disait 1,9 %. KkiaPay
    les ajoute lui-même, lui aussi. */
export const FRAIS_KKIAPAY_MOBILE_PCT = 1.5;
/** Ce que KkiaPay ajoute à un taux donné, au franc supérieur comme sur son reçu
    (1 483,04 → 1 484). Le taux se règle dans Paramètres › Paiements (22 novembre 2026). */
export function fraisKkiapayXof(montantXof: number, pct: number): number {
  const m = Math.round(Number(montantXof) || 0);
  const p = Number(pct) || 0;
  if (m <= 0 || p <= 0) return 0;
  /* Les centimes de l'arithmétique flottante ne font pas monter d'un franc. */
  return Math.ceil(Math.round(m * p * 100) / 10000);
}
/** Ce que KkiaPay ajoute à une carte : 2,3 % tant que la direction n'a rien posé. */
export const fraisKkiapayDeCarteXof = (montantXof: number, pct: number = FRAIS_KKIAPAY_CARTE_PCT): number =>
  fraisKkiapayXof(montantXof, pct);
/** Un taux dit à la française : « 1,6 », jamais « 1.6 ». */
const dit = (pct: number): string => String(pct).replace('.', ',');

/** Au-delà, la demande MTN ne se propose pas (le plafond que `collecte-mtn` refuse). */
export const PLAFOND_MTN_XOF = 2_000_000;

/** L'ordre de la règle, voie par voie. LA FENÊTRE « Encaisser le rituel » :
    un numéro MTN (ou aucun), Payer par MTN, KkiaPay, FedaPay, Tap & Go,
    puis MoMoPay ; Moov ou Celtiis, KkiaPay, FedaPay, Tap & Go, MoMoPay.
    LE BLOC « Le paiement » (`bloc`, M02, 3 décembre 2026) : un numéro MTN,
    Payer par MTN, « Elle l'a déjà envoyé », KkiaPay, puis FedaPay et Tap &
    Go ; Moov ou Celtiis, KkiaPay d'abord, « Elle l'a déjà envoyé », FedaPay,
    Tap & Go, et Payer par MTN en dernier, grisé (`horsDuRail`).
    FEDAPAY ET TAP & GO NE SONT JAMAIS DANS LA VOIE (Portes, V7) : ils
    vivent sous « Autres » (D3) ; l'option `sansFedaPay` qui les en tirait
    pour la vente est devenue la règle, la fenêtre étant retirée. */
export function ordreDuComptoir(voie: Voie, telephone?: string | null, o: { bloc?: boolean } = {}): Rail[] {
  if (voie === 'carte') return ['tpeKkiapay', 'qrKkiapay', 'terminal'];
  const m = msisdnDe(telephone ?? '');
  if (!o.bloc) {
    if (m && !estUnNumeroMtn(m)) return ['kkiapay', 'momopay'];
    return ['mtn', 'kkiapay', 'momopay'];
  }
  if (m && !estUnNumeroMtn(m)) return ['kkiapay', 'momopay', 'mtn'];
  return ['mtn', 'momopay', 'kkiapay'];
}

/** Les moyens que le serveur pose lui-même sur la pièce d'un rendez-vous :
    dans la vente de la Caisse depuis le lot V2 (9 décembre 2026), pour un
    rendez-vous seulement. */
export const RAILS_DU_SERVEUR: readonly Rail[] = ['mtn', 'kkiapay', 'qrKkiapay'];
/** Pourquoi Payer par MTN se grise pour un numéro Moov ou Celtiis (M02). */
export const PAS_CHEZ_MTN = 'son numéro n’est pas chez MTN';

/** CE QUE LE TRÔNE SAIT D'UN PRESTATAIRE.
    `ouvert` : branché et allumé (un moyen fermé n'est pas en panne, il
    n'est simplement pas proposé) ; `repond` : sa fonction répond, et aucune
    demande n'a échoué depuis moins de dix minutes. */
export type EtatDuPrestataire = { ouvert: boolean; repond: boolean; pourquoi?: string; depuis?: string };
export type SanteDesMoyens = Record<Prestataire, EtatDuPrestataire>;

/** Une panne vue sur une vraie demande se retient dix minutes, à moins
    qu'une demande ne repasse avant. */
export const PANNE_RETENUE_MS = 10 * 60_000;
/** Le Trône relit les prestataires toutes les minutes, fenêtre ouverte. */
export const RELECTURE_DE_LA_SANTE_MS = 60_000;

const NOM_DU_PRESTATAIRE: Record<Prestataire, string> = { mtn: 'MTN', fedapay: 'FedaPay' };
/** Le poste n'a pas de réseau : ce n'est la panne d'aucun prestataire. */
export const HORS_LIGNE = 'le Trône est hors ligne';

/** « 14 h 02 », heure de Cotonou (UTC+1, sans heure d'été). */
export function heureDite(ms: number): string {
  const d = new Date(ms + 60 * 60_000);
  const h = d.getUTCHours();
  const mn = d.getUTCMinutes();
  return `${h} h ${String(mn).padStart(2, '0')}`;
}

/** Ce que la fonction du prestataire a répondu à sa dernière lecture
    (`null` : elle n'a pas répondu). Pour MTN : `pret` (les clés et le
    relais), `ouvert` (l'interrupteur de la direction) ; pour FedaPay :
    `pret` (la clé posée). */
export type LectureDuPrestataire = { pret: boolean; ouvert?: boolean; le: number } | null;
/** Une demande qui a échoué faute de réponse (pas un refus de la cliente). */
export type EchecDuPrestataire = { depuis: number; le: number } | null;

/** L'ÉTAT D'UN PRESTATAIRE, de ce que le Trône a lu et vu. */
export function etatDuPrestataire(p: Prestataire, o: {
  enLigne: boolean;
  /** FedaPay seulement : allumé dans Paramètres. */
  allume?: boolean;
  lecture?: LectureDuPrestataire;
  echec?: EchecDuPrestataire;
  maintenantMs: number;
}): EtatDuPrestataire {
  const nom = NOM_DU_PRESTATAIRE[p];
  if (!o.enLigne) return { ouvert: true, repond: false, pourquoi: HORS_LIGNE };
  if (p === 'fedapay' && o.allume === false) return { ouvert: false, repond: true, pourquoi: 'FedaPay n’est pas allumé (Paramètres › FedaPay)' };
  if (o.lecture === null) return { ouvert: true, repond: false, pourquoi: `${nom} ne répond pas` };
  if (o.lecture && !o.lecture.pret) {
    return { ouvert: false, repond: true, pourquoi: p === 'mtn' ? 'MTN n’est pas encore branché' : 'la clé FedaPay n’est pas posée' };
  }
  if (p === 'mtn' && o.lecture && o.lecture.ouvert === false) {
    return { ouvert: false, repond: true, pourquoi: 'le règlement par MTN n’est pas encore ouvert (Finances › MTN MoMo)' };
  }
  const e = o.echec;
  if (e && o.maintenantMs - e.le < PANNE_RETENUE_MS) {
    return { ouvert: true, repond: false, pourquoi: `${nom} ne répond pas depuis ${heureDite(e.depuis)}`, depuis: heureDite(e.depuis) };
  }
  return { ouvert: true, repond: true };
}

/** UNE PANNE DE PLUS : la première fixe « depuis », les suivantes la prolongent. */
export function echecSuivant(avant: EchecDuPrestataire | undefined, maintenantMs: number): EchecDuPrestataire {
  if (avant && maintenantMs - avant.le < PANNE_RETENUE_MS) return { depuis: avant.depuis, le: maintenantMs };
  return { depuis: maintenantMs, le: maintenantMs };
}

export type ContexteDuChoix = {
  voie: Voie;
  /** Le numéro de sa fiche (ou celui qu'on vient de taper). */
  telephone?: string | null;
  /** Ce que cette part règle. */
  montantXof: number;
  sante: SanteDesMoyens;
  /** Tap & Go ouvert dans Paramètres, et le serveur le sait. */
  tapGoOuvert: boolean;
  /** Une autre part passe déjà par FedaPay : une seule demande FedaPay par encaissement. */
  fedapayPris?: boolean;
  /** Plusieurs parts : MTN règle tout le reste de la pièce en une fois. */
  plusieursParts?: boolean;
  /** Un moyen en devise : ni MTN ni FedaPay. */
  enDevise?: boolean;
  /** Le moyen que la caissière a touché elle-même. */
  aLaMain?: Rail;
  /** KKIAPAY (22 novembre 2026) : sa fenêtre peut-elle s'ouvrir sur ce poste
      (la clé publique au Trône, le réseau, pas de panne vue depuis dix
      minutes) ? Absent : oui. Il n'est pas un « prestataire » relu par une
      fonction ; ses pannes ne s'inscrivent pas en base. */
  kkiapay?: { ouvert: boolean; pourquoi?: string };
  /** LES TAUX QUE LES PHRASES DISENT (22 novembre 2026, Paramètres ›
      Paiements › Les frais des moyens de paiement). Absents : ceux d'avant. */
  taux?: { mtnAjoutePct?: number; kkiapayCartePct?: number; kkiapayMobilePct?: number };
  /** LES MOYENS QUE LE SERVEUR POSE (3 décembre 2026) : Payer par MTN, KkiaPay
      au Trône et le QR de son rendez-vous. Faux : ils ne paraissent pas (la
      vente SANS rendez-vous, depuis le lot V2 du 9 décembre 2026 : une vente
      au comptoir, une échéance, une carte, un avoir n'ont pas de pièce de
      rendez-vous à régler). Absent : oui (la fenêtre « Encaisser le rituel »,
      la vente d'un rendez-vous). */
  railsDuServeur?: boolean;
  /** LES MOYENS DU SERVEUR GRISÉS, AVEC LEUR RAISON (V2, critique 2.2) : la
      vente a un rendez-vous, mais le ticket ne l'égale pas (la Gamme, une
      remise, un code, une part, l'avoir : `peutDemanderAuServeur`). Ils se
      montrent grisés, la raison à côté, sans compter pour une panne. */
  serveurGrise?: string;
  /** Le poste n'a pas de réseau : les moyens du serveur se grisent (`HORS_LIGNE`). */
  horsLigne?: boolean;
  /** LE BLOC « LE PAIEMENT » DE LA VENTE (P6, M02) : l'ordre de M02, Payer
      par MTN grisé pour un numéro Moov ou Celtiis, « Elle l'a déjà envoyé »
      jamais proposé d'office et nommé par son geste. Absent : la règle de la
      fenêtre « Encaisser le rituel », inchangée (contre-relecture du
      3 décembre 2026 : elle ne demande ni référence ni mot). */
  bloc?: boolean;
};

/** Un moyen de la voie. `hors` : pourquoi il n'est pas proposé ; `grise` : il
    se montre grisé, sa raison à côté, sans jamais compter pour une panne
    (Payer par MTN pour un numéro Moov ou Celtiis, M02). */
export type LigneDuChoix = { rail: Rail; hors?: string; grise?: boolean };
export type LeChoix = {
  /** Le moyen proposé (ou celui qu'elle a choisi) ; `null` : aucun ne répond. */
  rail: Rail | null;
  ordre: LigneDuChoix[];
  /** Pourquoi ce moyen, en une phrase. */
  pourquoi: string;
  /** La panne à dire au-dessus des tuiles, s'il y en a une. */
  panne?: string;
  aLaMain: boolean;
};

/** POURQUOI UN MOYEN N'EST PAS PROPOSÉ ; '' : il l'est. */
export function horsDuRail(r: Rail, c: ContexteDuChoix): string {
  const fiche = RAILS[r];
  /* LES MOYENS DU SERVEUR, DANS LA VENTE (V2) : hors ligne, ou un ticket qui
     n'égale pas le rituel, les grisent avec leur raison, avant toute autre. */
  if (RAILS_DU_SERVEUR.includes(r)) {
    if (c.horsLigne) return HORS_LIGNE;
    if (c.serveurGrise) return c.serveurGrise;
  }
  if (r === 'mtn') {
    const m = msisdnDe(c.telephone ?? '');
    if (c.bloc && m && !estUnNumeroMtn(m)) return PAS_CHEZ_MTN;
    if (c.enDevise) return 'MTN ne prend que des francs';
    if (c.plusieursParts) return 'MTN règle tout le reste en une seule fois';
    if (c.montantXof > PLAFOND_MTN_XOF) return 'au-delà de 2 000 000 F';
  }
  if (fiche.prestataire === 'fedapay') {
    if (c.enDevise) return 'FedaPay ne prend que des francs';
    if (c.fedapayPris) return 'une autre part passe déjà par FedaPay';
    if (r === 'tapgo' && !c.tapGoOuvert) return 'Tap & Go n’est pas ouvert';
  }
  if (r === 'momopay' && c.enDevise) return 'MoMoPay ne prend que des francs';
  if (r === 'tpeKkiapay' && c.enDevise) return 'le TPE KkiaPay ne prend que des francs';
  if (r === 'kkiapay' || r === 'qrKkiapay') {
    if (c.enDevise) return 'KkiaPay ne prend que des francs';
    if (c.plusieursParts) return 'KkiaPay règle tout le reste en une seule fois';
    if (c.kkiapay && !c.kkiapay.ouvert) return c.kkiapay.pourquoi ?? 'KkiaPay ne répond pas';
  }
  if (fiche.prestataire) {
    const s = c.sante[fiche.prestataire];
    if (!s.ouvert || !s.repond) return s.pourquoi ?? `${NOM_DU_PRESTATAIRE[fiche.prestataire]} ne répond pas`;
  }
  return '';
}

const RAISON_DU_PREMIER: Record<Rail, (c: ContexteDuChoix) => string> = {
  mtn: (c) => (msisdnDe(c.telephone ?? '')
    ? `Son numéro est chez MTN : la demande part sur son téléphone (frais de ${dit(c.taux?.mtnAjoutePct ?? TAUX_AJOUTE_MTN_PCT)} % ajoutés pour elle), et MTN confirme seul.`
    : `Pas de numéro sur sa fiche : tapez-le. Par MTN, frais de ${dit(c.taux?.mtnAjoutePct ?? TAUX_AJOUTE_MTN_PCT)} % ajoutés pour elle, et MTN confirme seul.`),
  kkiapay: (c) => `Son numéro n’est pas chez MTN : KkiaPay s’ouvre ici, tapez son numéro ; elle confirme sur son téléphone, et KkiaPay confirme seul. Ses frais (${dit(c.taux?.kkiapayMobilePct ?? FRAIS_KKIAPAY_MOBILE_PCT)} %) s’ajoutent pour elle.`,
  fedapay: () => 'Son numéro n’est pas chez MTN : FedaPay lui envoie la demande (Moov ou Celtiis) et confirme seul.',
  tapgo: () => 'Elle compose le code sur son téléphone, n’importe quel réseau ; le Trône reconnaît son paiement au montant.',
  momopay: () => 'MoMoPay, à pointer le soir sur le relevé.',
  tpeKkiapay: (c) => `Passez au TPE KkiaPay le montant du rituel : KkiaPay ajoute lui-même ses ${dit(c.taux?.kkiapayCartePct ?? FRAIS_KKIAPAY_CARTE_PCT)} % pour elle. Elle pose sa carte (tap to pay) ; notez la référence du reçu.`,
  qrKkiapay: () => 'Elle scanne le QR : la page « Régler » de son rendez-vous s’ouvre sur son téléphone, elle paie par KkiaPay, et KkiaPay confirme seul.',
  terminal: () => 'Le terminal de la banque, à pointer sur le relevé.',
};
/** « Elle l'a déjà envoyé », touché dans le bloc (P6). */
export const RAISON_DU_MTN_NOTE = 'L’argent est déjà arrivé par MTN : sa référence, ou un mot ; la ligne se pointe le soir.';

/** LE CHOIX : l'ordre de la voie, chaque moyen jugé, le premier qui
    répond proposé, sauf si la caissière en a touché un autre qui répond. */
export function leChoixDuMoyen(c: ContexteDuChoix): LeChoix {
  const sansServeur = c.railsDuServeur === false;
  const bloc = c.bloc === true;
  /** Le nom d'un rail là où on le dit (le bloc nomme MoMoPay par son geste). */
  const nom = (r: Rail): string => ficheDuRail(r, { bloc }).nom;
  const ordre: LigneDuChoix[] = ordreDuComptoir(c.voie, c.telephone, { bloc })
    /* La vente de la Caisse ne porte pas encore ce que le serveur pose (V2). */
    .filter((rail) => !(sansServeur && RAILS_DU_SERVEUR.includes(rail)))
    .map((rail) => {
      const hors = horsDuRail(rail, c);
      /* Grisé, jamais une panne : MTN pour un numéro Moov (M02) ; les moyens du
         serveur quand le ticket n'égale pas le rituel, ou hors ligne (V2). */
      const griseServeur = RAILS_DU_SERVEUR.includes(rail) && !!hors && (hors === c.serveurGrise || (!!c.horsLigne && hors === HORS_LIGNE));
      return !hors ? { rail } : hors === PAS_CHEZ_MTN || griseServeur ? { rail, hors, grise: true } : { rail, hors };
    });
  /* Tous les moyens du serveur de la voie sont grisés par la raison du ticket (V2). */
  const serveurGrise = !!c.serveurGrise && ordre.some((l) => RAILS_DU_SERVEUR.includes(l.rail)) && ordre.filter((l) => RAILS_DU_SERVEUR.includes(l.rail)).every((l) => l.grise && l.hors === c.serveurGrise);
  const libres = ordre.filter((l) => !l.hors);
  const m = msisdnDe(c.telephone ?? '');
  const horsMtn = !!m && !estUnNumeroMtn(m);
  /* DANS LE BLOC, « ELLE L'A DÉJÀ ENVOYÉ » N'EST JAMAIS PROPOSÉ D'OFFICE
     (3 décembre 2026, revue du lot, 1.2) : même quand MTN, KkiaPay et
     FedaPay se taisent, ou dans la vente qui ne les porte pas encore. Il
     reste à portée de main : c'est l'équipe qui dit que l'argent est arrivé.
     DANS LA FENÊTRE, comme avant : MoMoPay ne prend que MTN ; il reste à
     portée de main (elle peut payer depuis un autre téléphone), mais ne se
     propose pas pour un numéro Moov ou Celtiis. */
  const premier = libres.find((l) => (bloc ? l.rail !== 'momopay' : !(l.rail === 'momopay' && horsMtn)))?.rail ?? null;
  const pris = c.aLaMain && libres.some((l) => l.rail === c.aLaMain) ? c.aLaMain : null;
  const rail = pris ?? premier;

  /* La panne se dit seulement pour un prestataire de cette voie qui ne
     répond pas (un moyen fermé n'est pas une panne ; un moyen grisé, comme
     MTN pour un numéro Moov, n'en dit pas non plus). */
  const prestataires = [...new Set(ordre.filter((l) => !l.grise).map((l) => RAILS[l.rail].prestataire).filter((p): p is Prestataire => !!p))];
  const enPanne = prestataires.filter((p) => c.sante[p].ouvert && !c.sante[p].repond);
  const raisons = [...new Set(enPanne.map((p) => c.sante[p].pourquoi ?? `${NOM_DU_PRESTATAIRE[p]} ne répond pas`))];
  const panne = !raisons.length
    ? undefined
    : raisons.includes(HORS_LIGNE)
      ? 'Le Trône est hors ligne : les demandes MTN et FedaPay attendent le retour du réseau.'
      : `${raisons.map((r) => r.replace(/^./, (x) => x.toUpperCase())).join('. ')}. ${enPanne.length > 1
        ? 'Le Trône les relit chaque minute et les reprend dès qu’ils répondent.'
        : 'Le Trône le relit chaque minute et le reprend dès qu’il répond.'}`;

  let pourquoi: string;
  const noteLibre = libres.some((l) => l.rail === 'momopay');
  if (!rail) {
    pourquoi = c.voie === 'carte'
      ? 'Aucun moyen de carte ne répond : encaissez autrement.'
      : !bloc
        /* La fenêtre, comme avant. */
        ? (horsMtn && noteLibre
          ? 'FedaPay ne répond pas, et son numéro n’est pas chez MTN : encaissez autrement (MoMoPay seulement si elle paie depuis un numéro MTN).'
          : 'Aucun moyen ne répond pour ce cas : encaissez en espèces, ou par un autre moyen.')
        : sansServeur && noteLibre
          ? `Le Trône ne choisit rien d’office ici : touchez « ${NOM_DU_MTN_NOTE} » quand l’argent est arrivé par MTN, sa référence ou un mot à l’appui.`
          : serveurGrise
            /* V2 : le ticket n'égale pas le rituel, la raison se dit une fois, au-dessus des moyens grisés. */
            ? `Payer par MTN et KkiaPay ne se proposent pas : ${c.serveurGrise}.${noteLibre ? ` Touchez « ${NOM_DU_MTN_NOTE} » si l’argent est arrivé par MTN ; sinon, les espèces ou un autre moyen.` : ''}`
          : horsMtn && noteLibre
            ? `Aucun moyen ne se confirme seul pour l’instant, et son numéro n’est pas chez MTN : « ${NOM_DU_MTN_NOTE} » seulement si elle a payé depuis un numéro MTN ; sinon, encaissez autrement.`
            : noteLibre
              ? `Aucun moyen ne se confirme seul pour l’instant : si l’argent est déjà arrivé par MTN, touchez « ${NOM_DU_MTN_NOTE} » ; sinon, les espèces ou un autre moyen.`
              : 'Aucun moyen ne répond pour ce cas : encaissez en espèces, ou par un autre moyen.';
  } else if (pris === 'momopay' && bloc) {
    /* Dans le bloc, le geste de l'équipe ne se compare à aucune proposition. */
    pourquoi = RAISON_DU_MTN_NOTE;
  } else if (pris && pris !== premier) {
    pourquoi = `Choisi à la main. Le Trône proposait ${premier ? nom(premier) : 'un autre moyen'}.`;
  } else if (ordre[0] && rail === ordre[0].rail) {
    pourquoi = RAISON_DU_PREMIER[rail](c);
  } else {
    const tete = ordre[0];
    /* « À pointer le soir » se dit déjà à côté du moyen : pas ici une seconde fois. */
    pourquoi = `${nom(tete.rail)} n’est pas proposé : ${tete.hors}. ${nom(rail)} prend sa place.`;
  }
  return { rail, ordre, pourquoi, ...(panne ? { panne } : {}), aLaMain: !!pris && pris !== premier };
}

/** LES AUTRES MOYENS qu'on peut toucher sous la proposition : ceux qui
    répondent, sauf celui qui est pris. */
export const autresMoyens = (ch: LeChoix): Rail[] => ch.ordre.filter((l) => !l.hors && l.rail !== ch.rail).map((l) => l.rail);

/** LA PANNE VUE SUR UNE VRAIE DEMANDE. Un refus de la cliente (code
    secret, solde) n'en est pas une ; un serveur muet ou en erreur, si. */
export function estUnePanne(o: { status?: number; horsLigne?: boolean; code?: string }): boolean {
  if (o.horsLigne) return false;
  if (o.code && ['indisponible', 'SANS_SERVEUR'].includes(o.code)) return true;
  return typeof o.status === 'number' && (o.status === 0 || o.status >= 500);
}
