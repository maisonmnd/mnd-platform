/* ══ LE PAIEMENT · la règle commune du bloc « Le paiement » — 3 décembre 2026
   Les Portes du paiement, P6 (lot V1), « construis » de la directrice le
   2 décembre 2026 (maquette RL9nsdpE…, ses choix M01 à M12).

   PREMIER TEMPS : UN DÉPLACEMENT. Les tuiles de la fenêtre « Encaisser le
   rituel » (clients/actions.tsx, 12 novembre 2026) vivaient dans le
   composant, privées. Elles viennent ici telles quelles, pour que la vente
   de la Caisse et la fenêtre lisent la même règle :
     · les tuiles d'avant (`TuileEnc`) et les six qu'on voit (`TuileVue`) ;
     · une part du paiement (`PartDuPaiement`, l'ancienne `PartEnc`) ;
     · le moyen écrit d'une tuile, et ce que la barre en dit ;
     · la capture qui préremplit une part ;
     · la caisse d'une part (`caisseDeLaPart`), PARAMÉTRÉE : elle lisait
       l'état de la fenêtre (ses moyens, ses caisses, la devise, la date du
       rendez-vous, la direction) ; elle les reçoit désormais.
   Rien n'a changé de comportement dans ce premier temps.

   Pur : aucun magasin, aucun React. `node scripts/verifie-le-paiement.mjs`
   le rejoue. */
import {
  CAISSE_ANNEES_PASSEES, MOYEN_KKIAPAY, MOYEN_MOMO_PRIVE, avecLesMoyensDeLaMaison, caisseProposee, deviseDuMoyen,
  estAnneeAnterieure, familleDuMoyen, peutChangerLaCaisse, type CaisseProposee,
} from './caisses-des-caissiers-pur';
import { MOYEN_CARTE_KKIAPAY, type Rail, type Voie } from './choix-du-moyen-pur';
import { CAISSE_MTN_COLLECTION } from './collecte-mtn-pur';
import { methodeDuMoyenLu, noteDeLaCapture, type MoyenLu } from './ia-capture-pur';
import { CAISSE_MND_PAY, type MoyenMndPay } from './mnd-pay-pur';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY_EN_LIGNE } from './regler-la-seance-pur';
import type { TraceDuMoyen } from './trace-du-moyen-pur';
import type { Cashbox } from './finance';

/** Un identifiant court, comme `uid` du magasin (shared/store), sans lui :
    ce module reste pur. */
const idNeuf = (): string => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

/** LES TUILES DE L'ENCAISSEMENT. « Écrire juste MTN MoMoPay, enlève Moov
    MoMoPay », « rajouter chèque » (17 octobre 2026), « Il faut également
    rajouter Momo Privé » (21 octobre 2026). Le reste de la liste des moyens
    (Paramètres, la sienne, plus « Reprise d'une année passée ») passe par
    « Autres ». Chaque tuile a sa caisse, à son nom, choisie d'office.
    « Payer par MTN » (`mtn`, 11 novembre 2026) se pose seul sur la pièce à
    la réponse de MTN, caisse « MTN Collection ». Le QR KkiaPay du comptoir
    (`kkiapay`, 24 octobre 2026) est retiré le 12 novembre ; la tuile reste
    connue pour les écritures d'avant. Depuis le 12 novembre, ces tuiles ne
    se voient plus : elles vivent derrière « Mobile money » et « Carte ». */
/* `carteKkiapay` (21 novembre 2026, au soir) : la carte passée au TPE KkiaPay,
   moyen « Carte · KkiaPay », caisse KkiaPay ; `carte` reste le terminal de la banque. */
/* `kkiapayTrone` et `kkiapayQr` (22 novembre 2026) : KkiaPay ouvert sur le Trône
   (Mobile money), et le QR de son rendez-vous (Carte). Le serveur pose
   l'argent lui-même sur la pièce, caisse KkiaPay, comme « Payer par MTN ». */
export type TuileEnc = 'especes' | 'mtn' | 'momo' | 'momoPrive' | 'kkiapay' | 'carte' | 'carteKkiapay' | 'kkiapayTrone' | 'kkiapayQr' | 'cheque' | 'mndpay' | 'avoir' | 'autre';
/* ══ LES TUILES QU'ON VOIT · LE CHOIX DU MOYEN, 12 novembre 2026 ═══════
   Maquette « Le choix du moyen » (DnRyTv95…), « construis » : six tuiles au
   lieu de neuf. « Mobile money » remplace Payer par MTN, MTN MoMoPay, KkiaPay
   (le QR Chap Chap, retiré) et FedaPay : le Trône propose le moyen
   (`leChoixDuMoyen`), la caissière peut changer d'un toucher. « Carte »
   propose le TPE de KkiaPay (21 novembre 2026 : FedaPay ne prend pas les
   cartes), puis le terminal de la banque. Derrière, chaque
   part garde sa tuile d'avant (`TuileEnc`) : caisses, traces et versements
   ne changent pas. */
export type TuileVue = 'especes' | 'mobile' | 'carte' | 'cheque' | 'avoir' | 'autre';
export const TUILES_VUES: { id: TuileVue; nom: string; sous: string }[] = [
  { id: 'especes', nom: 'Espèces', sous: 'au comptoir' },
  { id: 'mobile', nom: 'Mobile money', sous: 'le Trône choisit' },
  { id: 'carte', nom: 'Carte', sous: 'TPE KkiaPay' },
  { id: 'cheque', nom: 'Chèque', sous: 'à déposer' },
  { id: 'avoir', nom: 'Avoir', sous: 'crédit du compte' },
  { id: 'autre', nom: 'Autres', sous: 'les autres moyens' },
];
/** La tuile d'avant que porte un moyen de la règle. */
export const tuileDuRail = (r: Rail): TuileEnc => (r === 'mtn' ? 'mtn' : r === 'momopay' ? 'momo' : r === 'terminal' ? 'carte' : r === 'tpeKkiapay' ? 'carteKkiapay'
  : r === 'kkiapay' ? 'kkiapayTrone' : r === 'qrKkiapay' ? 'kkiapayQr' : 'mndpay');
/** La tuile qu'on voit allumée pour une part. */
export const vueDeLaPart = (p: PartDuPaiement): TuileVue => {
  if (p.voie) return p.voie;
  if (p.tuile === 'carteKkiapay' || p.tuile === 'kkiapayQr') return 'carte';
  if (p.tuile === 'kkiapayTrone') return 'mobile';
  if (p.tuile === 'mtn' || p.tuile === 'momo' || p.tuile === 'momoPrive' || p.tuile === 'kkiapay' || p.tuile === 'mndpay') return 'mobile';
  return p.tuile;
};

const estCarte = (m: string) => familleDuMoyen(m) === 'carte';
const estCheque = (m: string) => familleDuMoyen(m) === 'cheque';
/** Les moyens de sa liste qu'aucune tuile ne porte, plus « Reprise d'une
    année passée » (21 octobre 2026). */
export const autresMethodes = (methods: readonly string[]): string[] => avecLesMoyensDeLaMaison(methods).filter((m) => {
  const f = familleDuMoyen(m);
  return f !== 'especes' && f !== 'momo' && f !== 'momoPrive' && f !== 'kkiapay' && f !== 'avoir' && f !== 'mndpay' && f !== 'carte' && f !== 'cheque';
});
/** Le moyen que « Autres » prend d'office : le premier qui reste en francs
    (Zelle, Interac, Revolut, PayPal ouvrent une devise : on les choisit). */
export const premierAutre = (autres: readonly string[]): string | undefined => autres.find((m) => !deviseDuMoyen(m)) ?? autres[0];
/** Le nom du moyen écrit sur la pièce : celui de SA liste quand il y est. */
export function methodeDeLaTuile(t: TuileEnc, methods: readonly string[], autre?: string): string {
  switch (t) {
    case 'especes': return methods.find((m) => familleDuMoyen(m) === 'especes') ?? 'Espèces';
    case 'momo': return methods.find((m) => familleDuMoyen(m) === 'momo') ?? 'MTN MoMo';
    case 'momoPrive': return methods.find((m) => familleDuMoyen(m) === 'momoPrive') ?? MOYEN_MOMO_PRIVE;
    case 'kkiapay': return methods.find((m) => familleDuMoyen(m) === 'kkiapay') ?? MOYEN_KKIAPAY;
    case 'carte': return methods.find(estCarte) ?? 'Carte';
    case 'carteKkiapay': return MOYEN_CARTE_KKIAPAY;
    case 'kkiapayTrone': case 'kkiapayQr': return MOYEN_KKIAPAY;
    case 'cheque': return methods.find(estCheque) ?? 'Chèque';
    case 'avoir': return 'Avoir';
    case 'mndpay': return 'FedaPay';
    case 'mtn': return 'MTN Collection';
    default: return autre || premierAutre(autresMethodes(methods)) || 'Virement bancaire';
  }
}
export const DIT_LA_TUILE: Record<TuileEnc, string> = {
  especes: 'en espèces', mtn: 'par MTN', momo: 'en MTN MoMoPay', momoPrive: 'en MoMo Privé', kkiapay: 'par KkiaPay', carte: 'par carte', carteKkiapay: 'par carte, au TPE KkiaPay', kkiapayTrone: 'par KkiaPay', kkiapayQr: 'par KkiaPay, sur son téléphone', cheque: 'par chèque', mndpay: 'par FedaPay', avoir: 'sur l’avoir', autre: '',
};
/** UNE PART DU RÈGLEMENT : sa tuile, son montant, et la caisse qu'une main
    de la direction a choisie à la place de celle qui se propose. `mnd` : la
    part MND PAY payée (le vert de FedaPay est venu). */
export type PartDuPaiement = {
  id: string; tuile: TuileEnc; montantStr: string; autre?: string; caisseChoisie?: string; choixOuvert?: boolean; mnd?: { id: string; methode: string }; trace?: TraceDuMoyen; note?: string;
  /** LE CHOIX DU MOYEN (12 novembre 2026) : la tuile touchée (« Mobile
      money » ou « Carte ») ; la règle en tire la tuile d'avant. */
  voie?: Voie;
  /** Le moyen que la caissière a touché sous la proposition. */
  aLaMain?: Rail;
  /** Une demande est partie (MTN ou FedaPay) : la part ne bascule plus. */
  engage?: boolean;
  /** Le moyen que le panneau FedaPay ouvre. */
  moyenFeda?: MoyenMndPay;
  /** LES FRAIS DE LA CARTE DÉCOCHÉS (21 novembre 2026) : la part au terminal
      ne porte pas ses frais cette fois. Absent = les frais s'ajoutent. */
  sansFrais?: boolean;
};
export const partNeuve = (tuile: TuileEnc, montant: number | ''): PartDuPaiement =>
  ({ id: `pt-${idNeuf()}`, tuile, montantStr: montant === '' ? '' : String(Math.max(0, Math.round(montant))) });
/** LA CAPTURE LUE PRÉREMPLIT L'ÉCRAN (19 octobre 2026, chantier `capture`) :
    le montant lu, le moyen lu (MTN → la tuile MoMoPay, dont la caisse de la
    Maison se propose ; Moov, Celtiis, virement → « Autres », le moyen de sa
    liste qui lui ressemble, et on choisit la caisse), le jour du transfert
    comme jour du versement, la référence en note du versement (c'est elle
    qui reconnaît ensuite une capture déjà inscrite). L'écran garde ses
    règles : rien n'est écrit d'avance. */
export type PreremplissageEnc = { montantXof: number; moyen: MoyenLu; jourDuPaiement: string; reference?: string };
export const partDeLaLecture = (l: PreremplissageEnc, methods: readonly string[]): PartDuPaiement => {
  const autre = l.moyen === 'mtn' ? undefined : methodeDuMoyenLu(l.moyen, methods);
  /* L'argent est déjà arrivé par MTN : « Mobile money », MoMoPay touché à la main. */
  const mtn = l.moyen === 'mtn' ? { voie: 'mobile' as const, aLaMain: 'momopay' as const } : {};
  return { ...partNeuve(l.moyen === 'mtn' ? 'momo' : 'autre', l.montantXof), ...mtn, ...(autre ? { autre } : {}), note: noteDeLaCapture(l.reference) };
};
/** Où va l'argent d'une part : son moyen écrit, sa caisse, ce que la règle
    proposait, et si la main présente peut la changer. */
export type CaisseDeLaPart = { methode: string; caisse: string; proposee: CaisseProposee; peutChanger: boolean };

/** CE QUE LA CAISSE D'UNE PART LIT, que la fenêtre tenait dans son état :
    ses moyens (Paramètres), les caisses où l'argent PEUT entrer (la
    branche, la date, la devise déjà filtrées), toutes celles de la branche
    (rangées comprises), la devise, le jour du rendez-vous, et la main
    présente (sa fiche, la direction). */
export type ContexteDeLaCaisse = {
  methods: readonly string[];
  eligibleBoxes: readonly Cashbox[];
  branchBoxes: readonly Cashbox[];
  branchId: string;
  fxOn: boolean;
  /** Le jour du rendez-vous (une année antérieure : les années passées). */
  dateDuRdv?: string;
  aujourdhui: string;
  staffId?: string;
  estDirection: boolean;
};

/** LA CAISSE D'UNE PART : celle que le prestataire pose lui-même (FedaPay,
    KkiaPay, MTN), sinon celle que la règle propose pour son moyen, ou celle
    que la direction a choisie quand elle est valide. */
export function caisseDeLaPart(pt: PartDuPaiement, c: ContexteDeLaCaisse): CaisseDeLaPart {
  if (pt.tuile === 'avoir') return { methode: 'Avoir', caisse: '', proposee: { pourquoi: 'L’avoir ne passe par aucune caisse.' }, peutChanger: false };
  if (pt.tuile === 'mndpay') {
    return {
      methode: pt.mnd?.methode ?? 'FedaPay', caisse: pt.mnd ? CAISSE_MND_PAY : '',
      proposee: { caisse: CAISSE_MND_PAY, pourquoi: 'L’argent est chez FedaPay jusqu’au reversement.' }, peutChanger: false,
    };
  }
  /* « PAYER PAR MTN » : le serveur pose lui-même l'argent dans « MTN
     Collection » à la réponse de MTN. La barre le disait « → MoMoPay
     Maison MND » (la caisse que le nom du moyen évoquait) : vu à l'essai
     réel du 12 novembre 2026, quand Mobile money a proposé MTN d'office. */
  /* KKIAPAY SUR LE TRÔNE OU PAR LE QR (22 novembre 2026) : le serveur pose l'argent
     lui-même sur la pièce, caisse KkiaPay, à la réponse de KkiaPay. */
  if (pt.tuile === 'kkiapayTrone' || pt.tuile === 'kkiapayQr') {
    return {
      methode: MOYEN_KKIAPAY, caisse: CAISSE_KKIAPAY_EN_LIGNE,
      proposee: { caisse: CAISSE_KKIAPAY_EN_LIGNE, pourquoi: 'KkiaPay pose l’argent lui-même, à sa réponse.' }, peutChanger: false,
    };
  }
  if (pt.tuile === 'mtn') {
    return {
      methode: 'MTN Collection', caisse: CAISSE_MTN_COLLECTION,
      proposee: { caisse: CAISSE_MTN_COLLECTION, pourquoi: 'MTN pose l’argent lui-même, à sa réponse.' }, peutChanger: false,
    };
  }
  const anneePassee = estAnneeAnterieure(c.dateDuRdv, c.aujourdhui);
  const methode = methodeDeLaTuile(pt.tuile, c.methods, pt.autre);
  const proposee = caisseProposee({
    methode, dateDuRdv: c.dateDuRdv, aujourdhui: c.aujourdhui, boxes: c.eligibleBoxes, toutes: c.branchBoxes, branchId: c.branchId, staffId: c.staffId, enDevise: c.fxOn,
  });
  const peut = peutChangerLaCaisse(c.estDirection, proposee);
  const valide = (nom?: string) => !!nom && (c.eligibleBoxes.some((b) => b.name === nom) || (nom === CAISSE_ANNEES_PASSEES && anneePassee));
  const choisie = peut && valide(pt.caisseChoisie) ? pt.caisseChoisie! : '';
  return { methode, caisse: choisie || proposee.caisse || '', proposee, peutChanger: peut };
}
