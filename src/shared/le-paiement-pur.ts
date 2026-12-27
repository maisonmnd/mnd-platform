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

   SECOND TEMPS : LA RÈGLE NEUVE (ses choix M01 à M12, les propositions de
   la maquette, la page n'ayant pas gardé ses réponses) :
     · `tuilesOffertes` : six tuiles, dans l'ordre (M01) ; « Avoir » ne
       paraît que si son compte en porte ; « Mobile money » se cache en
       devise ;
     · `autresDuComptoir` : la liste typée de « Autres » (M03) ;
     · `tuileDuMoyenEcrit` : un versement écrit relu dans sa tuile ;
     · `fraisDuMoyen` : les frais d'un moyen en francs, la phrase qui les
       dit, et le montant du bouton (M06), sans réécrire aucun des quatre
       calculs d'avant ni leurs arrondis ;
     · `peutOffrirLesFrais` : la direction seule (M10, D7).

   Pur : aucun magasin, aucun React. `node scripts/verifie-le-paiement.mjs`
   le rejoue. */
import {
  CAISSE_ANNEES_PASSEES, MOYEN_AUTRES, MOYEN_KKIAPAY, MOYEN_MOMO_PRIVE, MOYEN_REPRISE, MOYENS_EN_DEVISE, avecLesMoyensDeLaMaison, caisseProposee, deviseDuMoyen,
  estAnneeAnterieure, familleDuMoyen, peutChangerLaCaisse, type CaisseProposee,
} from './caisses-des-caissiers-pur';
import { MOYEN_CARTE_KKIAPAY, fraisKkiapayXof, type Rail, type Voie } from './choix-du-moyen-pur';
import { CAISSE_MTN_COLLECTION, fraisAjoutesMtn } from './collecte-mtn-pur';
import { methodeDuMoyenLu, noteDeLaCapture, type MoyenLu } from './ia-capture-pur';
import { CAISSE_MND_PAY, fraisPour, type MoyenMndPay, type ReglagesMndPay } from './mnd-pay-pur';
import { CAISSE_EN_LIGNE as CAISSE_KKIAPAY_EN_LIGNE } from './regler-la-seance-pur';
import { refKkiapayPropre, type FamilleDeTrace, type MomoDeLaTrace, type TraceDuMoyen } from './trace-du-moyen-pur';
import type { Cashbox } from './finance';
import { fraisDeCarteXof, tauxDit } from './frais-de-carte-pur';
import { tauxDe, tauxFedapayMobile, tauxTapGo, type FraisDesMoyens } from './frais-des-moyens-pur';
import {
  NOM_DU_MTN_NOTE, ditCeQuiManqueAuMtnNote, ditLeRefus, estUnCompteMtnDeLaMaison, familleDeTraceDuGeste, lueDe, motPropre, motValide, normaliseLaReference, referenceDejaPrise, referencePlausible, traceMomoAEcrire,
  type DejaPrise, type PieceVue, type VerdictDuServeur,
} from './reference-mtn-pur';
import { fmtMoney } from './currency';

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

/* ══ LA RÈGLE NEUVE — 3 décembre 2026 (P6, lot V1) ═══════════════════════ */

/** LES TUILES OFFERTES (M01) : Espèces, Mobile money, Carte, Chèque, Avoir,
    Autres, dans cet ordre. « Avoir » ne paraît que si son compte en porte ;
    « Mobile money » se cache quand l'argent arrive en devise (tout y est en
    francs). */
export function tuilesOffertes(o: { avoirXof: number; enDevise: boolean }): { id: TuileVue; nom: string; sous: string }[] {
  return TUILES_VUES.filter((t) => (t.id !== 'mobile' || !o.enDevise) && (t.id !== 'avoir' || Math.round(Number(o.avoirXof) || 0) > 0));
}

const platDe = (s: string): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Ce que FedaPay et Tap & Go portent sous « Autres » tant que sa décision
    D3 attend (garder FedaPay, ou le retirer du comptoir). */
export const EN_ATTENTE_D3 = 'en attente de votre décision D3';
/** Le libellé du moyen sans nom (« Autres », sa caisse « Autres »). */
export const UN_AUTRE_MOYEN = 'Un autre moyen';

/** UN MOYEN SOUS « AUTRES ». `methode` : ce qui s'écrit sur le versement ;
    `panneau` : FedaPay ou Tap & Go, qui s'encaissent par la confirmation du
    prestataire (le panneau FedaPay), jamais d'un bouton ; `direction` : la
    direction seule le voit. */
export type AutreDuComptoir = {
  methode: string;
  nom: string;
  sous?: string;
  devise?: string;
  panneau?: 'fedapay' | 'tapgo';
  enAttente?: string;
  direction?: true;
};

const DEVISE_DITE: Record<string, string> = { USD: 'en dollars', CAD: 'en dollars canadiens', EUR: 'en euros' };

/** « AUTRES », DANS L'ORDRE DE M03 : Wave, Virement bancaire, Zelle, Interac,
    Revolut, PayPal (chacun avec sa devise), les autres moyens de SA liste,
    « Un autre moyen » ; puis FedaPay et Tap & Go, quand ils sont ouverts,
    marqués « en attente de votre décision D3 » ; puis la Reprise d'une
    année passée, pour la direction seule. Jamais : « Lien WhatsApp » (il
    écrivait une pièce payée sans argent), Moov ni Celtiis (21 octobre 2026),
    MoMo Privé (le second compte de « Elle l'a déjà envoyé »), ni ce qu'une
    tuile porte déjà (espèces, MTN, KkiaPay, carte, chèque, avoir). Les
    pièces d'avant gardent ces moyens : ils restent lisibles
    (`familleDuMoyen`), on ne les offre plus. */
export function autresDuComptoir(methods: readonly string[], o: { estDirection: boolean; mndOn?: boolean; tapGoOuvert?: boolean }): AutreDuComptoir[] {
  const out: AutreDuComptoir[] = [];
  const pris = new Set<string>();
  const pose = (a: AutreDuComptoir) => { if (!pris.has(platDe(a.methode))) { pris.add(platDe(a.methode)); out.push(a); } };
  const saListe = (re: RegExp, defaut: string) => methods.find((m) => re.test(platDe(m))) ?? defaut;
  pose({ methode: saListe(/\bwave\b/, 'Wave'), nom: 'Wave' });
  pose({ methode: saListe(/virement/, 'Virement bancaire'), nom: 'Virement bancaire' });
  for (const f of ['zelle', 'interac', 'revolut', 'paypal'] as const) {
    const c = MOYENS_EN_DEVISE[f];
    const methode = methods.find((m) => familleDuMoyen(m) === f) ?? c.nom;
    pose({ methode, nom: c.nom, sous: `${DEVISE_DITE[c.devise] ?? 'en devise'} (${c.devise})`, devise: c.devise });
  }
  /* Le reste de SA liste (Paramètres) : ce qu'aucune tuile ne porte. */
  for (const m of methods) {
    const p = platDe(m);
    if (!p || /lien ?whatsapp/.test(p) || /moov|celti/.test(p)) continue;
    if (p === platDe(MOYEN_AUTRES) || familleDuMoyen(m) !== 'autre') continue;
    pose({ methode: m, nom: m });
  }
  pose({ methode: MOYEN_AUTRES, nom: UN_AUTRE_MOYEN, sous: 'le moyen reste écrit sur le versement' });
  if (o.mndOn) {
    out.push({ methode: 'FedaPay', nom: 'FedaPay', sous: 'la demande part sur son téléphone', panneau: 'fedapay', enAttente: EN_ATTENTE_D3 });
    if (o.tapGoOuvert) out.push({ methode: 'FedaPay', nom: 'Tap & Go', sous: 'elle compose le code, tous réseaux', panneau: 'tapgo', enAttente: EN_ATTENTE_D3 });
  }
  if (o.estDirection) out.push({ methode: MOYEN_REPRISE, nom: MOYEN_REPRISE, sous: 'son argent va aux années passées', direction: true });
  return out;
}

/** LA TUILE D'UN VERSEMENT ÉCRIT (une pièce d'avant, le moyen habituel) :
    MTN MoMo, MTN Collection, MoMo Privé et KkiaPay → Mobile money ;
    « Carte · KkiaPay » → Carte ; FedaPay, un moyen en devise, la Reprise et
    tout ce qui n'a pas de tuile → Autres. L'acompte n'en a aucune. */
export function tuileDuMoyenEcrit(methode: string | null | undefined): TuileVue | null {
  const m = String(methode ?? '').trim();
  if (!m || m === 'Acompte') return null;
  /* « Carte · KkiaPay » se range chez KkiaPay pour sa caisse : sa tuile reste la carte. */
  if (platDe(m) === platDe(MOYEN_CARTE_KKIAPAY)) return 'carte';
  switch (familleDuMoyen(m)) {
    case 'especes': return 'especes';
    case 'momo': case 'momoPrive': case 'kkiapay': return 'mobile';
    case 'carte': return 'carte';
    case 'cheque': return 'cheque';
    case 'avoir': return 'avoir';
    default: return 'autre';
  }
}

/** LES MOYENS DONT ON DIT LES FRAIS : ceux de la règle, plus les espèces,
    le chèque, l'avoir, un autre moyen, et « KkiaPay, déjà reçu » (le QR
    Chap Chap du comptoir, saisi à la main : critique 1.3). */
export type MoyenDesFrais = Rail | 'especes' | 'cheque' | 'avoir' | 'autre' | 'kkiapayRecu';

/** LES FRAIS D'UN MOYEN, EN FRANCS (M06). `qui` : la Maison les ajoute
    (le terminal, Payer par MTN, FedaPay, Tap & Go), KkiaPay les ajoute
    lui-même, la direction les offre, ou aucun. `boutonXof` : ce que la
    Maison demande pour la part, frais compris quand c'est elle qui les
    ajoute (MTN 25 400 F, terminal 25 575 F), SANS eux pour KkiaPay
    (25 000 F) ; `elleTendXof` : ce qu'elle paie en tout, pourboire et
    frais de KkiaPay compris ; `phrase` : ce que l'écran dit. */
export type FraisDuMoyen = {
  fraisXof: number;
  qui: 'maison' | 'kkiapay' | 'offerts' | 'aucun';
  boutonXof: number;
  elleTendXof: number;
  phrase: string;
  tauxPct?: number;
};

/** LES FRAIS D'UN MOYEN : chacun des quatre calculs d'avant, appelé tel
    quel (leurs arrondis diffèrent, et le serveur `collecte-mtn` garde sa
    copie de celui de MTN) :
      · le terminal de la banque : `fraisDeCarteXof`, au taux des Paramètres,
        sur la part seule ;
      · Payer par MTN : `fraisAjoutesMtn`, sur la part et le pourboire ;
      · KkiaPay (son numéro, le TPE) : `fraisKkiapayXof`, qu'il ajoute
        lui-même ;
      · FedaPay et Tap & Go : `fraisPour`, sur la part et le pourboire.
    `offerts` : la direction les offre (`peutOffrirLesFrais` le dit) ; la
    Maison ne les demande pas, la phrase le dit. `devise` : la devise de la
    maison, pour dire les montants (`fmtMoney`). */
export function fraisDuMoyen(moyen: MoyenDesFrais, o: {
  montantXof: number; pourboireXof?: number;
  reglages?: { frais?: FraisDesMoyens; mndPay?: ReglagesMndPay };
  offerts?: boolean; devise?: string; moyenFeda?: MoyenMndPay;
}): FraisDuMoyen {
  const montant = Math.max(0, Math.round(Number(o.montantXof) || 0));
  const tip = Math.max(0, Math.round(Number(o.pourboireXof) || 0));
  const F = (x: number) => fmtMoney(x, o.devise ?? 'XOF');
  const frais = o.reglages?.frais;
  const aucun = (phrase: string): FraisDuMoyen => ({ fraisXof: 0, qui: 'aucun', boutonXof: montant, elleTendXof: montant + tip, phrase });
  /* La Maison les ajoute : le bouton les compte ; offerts, ni le bouton ni elle. */
  const parLaMaison = (fraisXof: number, pct: number, dit: { ajoutes: (total: number) => string; offerts: (total: number) => string }): FraisDuMoyen => {
    if (fraisXof <= 0) return { fraisXof: 0, qui: 'aucun', boutonXof: montant, elleTendXof: montant + tip, phrase: dit.ajoutes(montant + tip), tauxPct: pct };
    if (o.offerts) return { fraisXof, qui: 'offerts', boutonXof: montant, elleTendXof: montant + tip, phrase: dit.offerts(montant + tip), tauxPct: pct };
    return { fraisXof, qui: 'maison', boutonXof: montant + fraisXof, elleTendXof: montant + tip + fraisXof, phrase: dit.ajoutes(montant + tip + fraisXof), tauxPct: pct };
  };
  /* KkiaPay les ajoute lui-même : le bouton reste sans eux. */
  const parKkiapay = (fraisXof: number, pct: number, phrase: string): FraisDuMoyen =>
    ({ fraisXof, qui: fraisXof > 0 ? 'kkiapay' : 'aucun', boutonXof: montant, elleTendXof: montant + tip + fraisXof, phrase, tauxPct: pct });
  const avecTip = tip > 0 ? ', pourboire compris' : '';
  switch (moyen) {
    case 'especes': return aucun('Espèces : aucun frais.');
    case 'cheque': return aucun('Chèque : aucun frais.');
    case 'avoir': return aucun('L’avoir : aucun frais, il ne passe par aucune caisse.');
    case 'autre': return aucun('La Maison n’ajoute aucun frais.');
    case 'momopay': return aucun(`${NOM_DU_MTN_NOTE} : aucun frais. La référence MTN prouve l’argent.`);
    case 'kkiapayRecu': return aucun('KkiaPay, déjà reçu : ses frais étaient à sa charge, la Maison n’ajoute rien.');
    case 'terminal': {
      const pct = tauxDe(frais, 'carteTerminalPct');
      const f = fraisDeCarteXof(montant, pct);
      return parLaMaison(f, pct, {
        ajoutes: (total) => (f > 0
          ? `Frais de carte ${tauxDit(pct)} %, le taux des Paramètres : + ${F(f)}. À passer au terminal : ${F(total)}${avecTip}.`
          : `Le terminal de la banque : aucun frais. À passer au terminal : ${F(total)}${avecTip}.`),
        offerts: (total) => `Frais de carte offerts par la direction (${F(f)}) : à passer au terminal ${F(total)}${avecTip}.`,
      });
    }
    case 'mtn': {
      const pct = tauxDe(frais, 'mtnAjoutePct');
      const f = fraisAjoutesMtn(montant + tip, pct);
      return parLaMaison(f, pct, {
        ajoutes: (total) => `Frais MTN ${tauxDit(pct)} % : + ${F(f)}. La demande part à ${F(total)} sur son téléphone ; elle valide avec son code secret, et MTN confirme seul.`,
        offerts: (total) => `Frais MTN offerts par la direction (${F(f)}) : la demande part à ${F(total)} sur son téléphone.`,
      });
    }
    case 'fedapay': case 'tapgo': {
      const m: MoyenMndPay = moyen === 'tapgo' ? 'tapgo' : (o.moyenFeda ?? 'mtn');
      const pct = m === 'tapgo' ? tauxTapGo(o.reglages?.mndPay) : tauxFedapayMobile(o.reglages?.mndPay);
      const f = fraisPour(montant + tip, m, o.reglages?.mndPay);
      const nom = moyen === 'tapgo' ? 'Tap & Go' : 'FedaPay';
      return parLaMaison(f, pct, {
        ajoutes: (total) => `${nom} : frais ${tauxDit(pct)} % pour elle, + ${F(f)}. Elle paie ${F(total)}.`,
        offerts: (total) => `${nom} : frais offerts par la direction (${F(f)}). Elle paie ${F(total)}.`,
      });
    }
    case 'kkiapay': {
      const pct = tauxDe(frais, 'kkiapayMobilePct');
      const f = fraisKkiapayXof(montant + tip, pct);
      return parKkiapay(f, pct, `KkiaPay ajoute lui-même ses ${tauxDit(pct)} % : + ${F(f)}, elle paie ${F(montant + tip + f)}. La Maison n’ajoute rien.`);
    }
    case 'tpeKkiapay': {
      const pct = tauxDe(frais, 'kkiapayCartePct');
      const f = fraisKkiapayXof(montant + tip, pct);
      return parKkiapay(f, pct, `Passez ${F(montant + tip)} au TPE KkiaPay. KkiaPay ajoute ses ${tauxDit(pct)} % : + ${F(f)}, elle paie ${F(montant + tip + f)}. La Maison n’ajoute rien.`);
    }
    case 'qrKkiapay':
      return parKkiapay(0, tauxDe(frais, 'kkiapayMobilePct'), 'Elle paie sur son téléphone : KkiaPay ajoute ses frais pour elle, selon ce qu’elle choisit. La Maison n’ajoute rien.');
  }
}

/** QUI PEUT OFFRIR LES FRAIS (M10, D7) : la direction seule, au comptoir.
    Le terminal de la banque, la case de FedaPay et de Tap & Go (ouverte à
    toute l'équipe depuis le 18 octobre 2026), et, depuis le lot VS
    (16 décembre 2026), Payer par MTN : le serveur `collecte-mtn` ne croit
    l'offre que d'une session de la direction. Rien pour KkiaPay : il les
    ajoute lui-même. */
export function peutOffrirLesFrais(estDirection: boolean, moyen: MoyenDesFrais | null | undefined): boolean {
  return estDirection && (moyen === 'terminal' || moyen === 'fedapay' || moyen === 'tapgo' || moyen === 'mtn');
}

/* ══ L'AVOIR DE LA VENTE (M12, revue du lot 1.5) ══════════════════════════
   La tuile « Avoir » se prend comme une part, mais n'en est pas une : elle
   alimente l'avoir de la vente, une seule fois, et c'est lui qui écrit la
   pièce, le versement « Avoir », le mouvement « usage » du compte et ce que
   le rendez-vous reçoit. CONTRE-RELECTURE DU 3 DÉCEMBRE 2026 : l'avoir se
   plafonnait au net à payer sans voir les parts déjà posées. Un rituel à
   25 000 F, 10 000 F en espèces posés, puis la tuile Avoir : 25 000 F pris
   sur le compte, une pièce de 25 000 F qui en recevait 35 000. Il se
   plafonne donc au solde ET au reste après les parts. */

/** CE QUE L'AVOIR PREND DANS LA VENTE. `maxXof` : le solde du compte, au
    plus le reste après les parts ; `prisXof` : la somme tapée, ramenée dans
    ces bornes ; `comptantXof` : ce que la vente encaisse autrement (parts
    comprises) ; `resteXof` : ce qu'il reste à régler après les parts ;
    `debordeXof` : ce que les parts posées dépassent (le net a baissé après
    elles) : la vente ne s'encaisse pas tant qu'il en reste. */
/** Ce que la vente dit quand ses parts dépassent le net. */
export const PARTS_QUI_DEBORDENT = 'Les parts déjà posées dépassent le net à payer : retirez-en une avant d’encaisser.';

export function lAvoirDeLaVente(o: { soldeXof: number; aPayerXof: number; partsXof: number; saisieStr: string }): {
  maxXof: number; prisXof: number; comptantXof: number; resteXof: number; debordeXof: number;
} {
  const positif = (x: number) => Math.max(0, Math.round(Number(x) || 0));
  const solde = positif(o.soldeXof);
  const aPayer = positif(o.aPayerXof);
  const parts = positif(o.partsXof);
  const maxXof = Math.min(solde, Math.max(0, aPayer - parts));
  const prisXof = Math.min(maxXof, positif(Number(o.saisieStr)));
  const comptantXof = aPayer - prisXof;
  return { maxXof, prisXof, comptantXof, resteXof: Math.max(0, comptantXof - parts), debordeXof: Math.max(0, parts - comptantXof) };
}

/* ══ LA LIGNE DU CHOIX, DANS LA VENTE (M02) ══════════════════════════════
   Sous « Mobile money » : les moyens de la règle (`leChoixDuMoyen`, sans
   ceux que le serveur pose tant que V2 n'est pas là), puis « KkiaPay, déjà
   reçu » : la tuile KkiaPay saisie à la main de la Caisse (le QR Chap Chap
   du 24 octobre), qui reste, avec SA trace KkiaPay (critique 1.3 : la
   cacher aurait reculé). Sous « Carte » : le TPE KkiaPay, puis le terminal
   de la banque. */

/** Une option touchable sous une tuile. */
export type OptionDuChoix = MoyenDesFrais;

/** « KkiaPay, déjà reçu » : le QR Chap Chap du comptoir, l'argent sur le compte KkiaPay. */
export const KKIAPAY_RECU = { nom: 'KkiaPay, déjà reçu', sous: 'le QR Chap Chap du comptoir : son paiement reçu, ou sa référence' } as const;

/** Les options d'une voie dans la vente, dans l'ordre : celles de la règle
    (proposées, à portée de main ou grisées avec leur raison), puis
    « KkiaPay, déjà reçu » pour le mobile. */
export function optionsDeLaVoie(voie: Voie, ordre: readonly { rail: Rail; hors?: string; grise?: boolean }[]): { option: OptionDuChoix; hors?: string; grise?: boolean }[] {
  const out: { option: OptionDuChoix; hors?: string; grise?: boolean }[] = ordre.map((l) => ({ option: l.rail, ...(l.hors ? { hors: l.hors } : {}), ...(l.grise ? { grise: true } : {}) }));
  if (voie === 'mobile') out.push({ option: 'kkiapayRecu' });
  return out;
}

/** LES DEUX COMPTES MTN DE LA MAISON (décision du 3 décembre 2026) : où
    l'argent de « Elle l'a déjà envoyé » est arrivé. */
export type CompteMtn = 'maison' | 'perso';
export const COMPTES_MTN: readonly { id: CompteMtn; nom: string }[] = [
  { id: 'maison', nom: 'MoMoPay Maison' },
  { id: 'perso', nom: 'Compte MTN perso' },
];

/** LA TUILE D'AVANT ET LE MOYEN ÉCRIT d'une option de la vente. « Elle l'a
    déjà envoyé » suit le compte touché : MoMoPay Maison → « MTN MoMo » (sa
    caisse MTN MoMoPay), le compte perso → « MoMo Privé » (sa caisse). */
export function moyenDeLOption(option: OptionDuChoix, o: { methods: readonly string[]; compte?: CompteMtn; autre?: string }): { tuile: TuileEnc; methode: string } {
  const de = (tuile: TuileEnc) => ({ tuile, methode: methodeDeLaTuile(tuile, o.methods, o.autre) });
  switch (option) {
    case 'especes': return de('especes');
    case 'cheque': return de('cheque');
    case 'avoir': return de('avoir');
    case 'autre': return de('autre');
    case 'momopay': return de(o.compte === 'perso' ? 'momoPrive' : 'momo');
    case 'kkiapayRecu': return de('kkiapay');
    case 'fedapay': case 'tapgo': return de('mndpay');
    default: return de(tuileDuRail(option));
  }
}

/** L'OPTION QU'UN MOYEN ÉCRIT ALLUME DANS LA VENTE : la ligne du choix la
    montre allumée, les frais la lisent. Le moyen n'y est jamais écrit que
    par un geste (une option touchée, une capture lue, une pastille de
    compte). `tapGo` : FedaPay ouvert sur Tap & Go sous « Autres ». */
export function optionDuMoyenDeLaVente(methode: string, o: { tapGo?: boolean } = {}): OptionDuChoix | null {
  const m = String(methode ?? '');
  if (!m) return null;
  if (m === 'FedaPay') return o.tapGo ? 'tapgo' : 'fedapay';
  if (m === MOYEN_CARTE_KKIAPAY) return 'tpeKkiapay';
  switch (familleDuMoyen(m)) {
    case 'momo': case 'momoPrive': return 'momopay';
    case 'kkiapay': return 'kkiapayRecu';
    case 'carte': return 'terminal';
    case 'especes': return 'especes';
    case 'cheque': return 'cheque';
    default: return 'autre';
  }
}

/** LA TRACE QUE LA VENTE DEMANDE pour le moyen choisi (contre-relecture du
    3 décembre 2026). « Elle l'a déjà envoyé » demande la référence MTN ou
    un mot dès que l'OPTION est touchée, sur l'un ou l'autre compte de la
    Maison, que SA liste des Paramètres porte un moyen MTN ou non : la
    famille se tirait de la tuile de sa liste, et une liste sans MTN
    écrivait « MTN MoMo » sans aucune trace (la même capture encaissable
    deux fois). Le texte « MTN Collection » (Payer par MTN, le serveur) ne
    demande jamais rien. « KkiaPay, déjà reçu » garde SA trace KkiaPay
    (revue du lot, 1.3) ; FedaPay et Tap & Go se confirment seuls. */
export function familleDeLaVente(methode: string, option: OptionDuChoix | null, methods: readonly string[]): FamilleDeTrace | null {
  if (!methode || option === 'fedapay' || option === 'tapgo') return null;
  if (methode === methodeDeLaTuile('kkiapay', methods)) return 'kkiapay';
  const geste = option === 'momopay' && estUnCompteMtnDeLaMaison(methode);
  return familleDeTraceDuGeste({ methode, aLaMain: geste ? 'momopay' : null, tuileDeLaCaisse: methode, methods });
}

/* ══ « ELLE L'A DÉJÀ ENVOYÉ » DANS LA VENTE — 3 décembre 2026 ════════════
   La règle de L12 (reference-mtn-pur.ts) appliquée au bloc « Le paiement » :
     · l'écran tient un BROUILLON (`brouillonDuMtnNote`) : la référence lue
       sur la capture ou tapée, le mot ; le pré-contrôle sur les pièces du
       poste ET les autres parts du même paiement le refuse tout de suite ;
     · au moment d'encaisser, `avantDeReserver` dit s'il faut réserver la
       référence au serveur (l'identifiant du versement est tiré UNE fois
       par part, avant : revue du lot, 1.6), écrire la trace telle quelle
       (le mot), ou refuser en nommant la pièce ;
     · `apresLaReservation` lit la réponse du serveur : réservée, la trace
       est prouvée ; prise par une autre pièce, le refus la nomme, sans
       passe-droit (la ligne n'encaisse qu'avec un mot, la référence gardée
       à côté, marquée refusée) ; hors ligne, le mot seul. */

/** LE BROUILLON : une référence plausible, libre et vérifiable se tient
    « à réserver » (`aPointer` faux) ; sinon la ligne attend le pointage
    (`aPointer` vrai) et ne passe qu'avec un mot. Une référence prise ou
    refusée reste écrite à côté, marquée. Le brouillon ne s'écrit JAMAIS
    tel quel : `apresLaReservation` en tire la trace. */
export function brouillonDuMtnNote(o: {
  ref: string; mot: string; refDeLaCapture?: string;
  prise?: DejaPrise | null; refusee?: 'prise' | 'collecte' | null; horsLigne?: boolean;
}): MomoDeLaTrace {
  const lue = lueDe(o.ref, o.refDeLaCapture);
  const ref = referencePlausible(o.ref) ? normaliseLaReference(o.ref) : '';
  const mot = motPropre(o.mot);
  const marque: 'prise' | 'collecte' | null = o.refusee ?? (o.prise ? (o.prise.ou === 'collecte' ? 'collecte' : 'prise') : null);
  if (ref && !marque && !o.horsLigne) return { ref, lue, ...(mot ? { mot } : {}), aPointer: false };
  return { ...(ref ? { ref } : {}), lue, ...(mot ? { mot } : {}), aPointer: true, ...(ref && marque ? { refusee: marque } : {}) };
}

/** LES PARTS DÉJÀ POSÉES DE CE PAIEMENT, vues comme une pièce : deux parts
    ne portent pas un même envoi. */
export function pieceDesParts(ticketId: string, parts: readonly { id: string; trace?: TraceDuMoyen }[]): PieceVue {
  return { id: ticketId, payments: parts.map((p) => ({ id: p.id, trace: p.trace?.momo ? { momo: { ref: p.trace.momo.ref } } : null })) };
}

/** Les paiements KkiaPay que les autres parts de ce paiement portent déjà
    (relecture de V1, mineur 8) : une part et le reste ne portent pas un même
    paiement reçu, comme pour MTN. */
export function refsKkiapayDesParts(parts: readonly { trace?: TraceDuMoyen }[]): Set<string> {
  const out = new Set<string>();
  for (const p of parts) {
    const r = refKkiapayPropre(p.trace?.kkiapay?.ref);
    if (r) out.add(r);
  }
  return out;
}

/** Ce qu'il reste à faire d'une part « Elle l'a déjà envoyé » au moment
    d'encaisser. */
export type IssueDuMtnNote =
  | { k: 'reserver'; ref: string; lue: 'capture' | 'tapee' }
  | { k: 'ecrire'; trace: MomoDeLaTrace }
  | { k: 'refus'; message: string; refusee?: 'prise' | 'collecte' };

/** AVANT DE RÉSERVER : le pré-contrôle (les pièces du poste, les autres
    parts), puis réserver la référence, ou écrire le mot. `nomDe` nomme la
    pièce qui porte déjà la référence. */
export function avantDeReserver(b: MomoDeLaTrace | undefined, o: {
  pieces: readonly PieceVue[]; sauf: string; branchId?: string; horsLigne: boolean; nomDe: (p: DejaPrise) => string;
}): IssueDuMtnNote {
  /* 27 DÉCEMBRE 2026 : RIEN N'EST EXIGÉ AVANT D'ENCAISSER (Yéman : « pour le
     MoMo, supprime-moi les références MTN avant validation, trop compliqué »).
     Sans trace, la ligne s'écrit à pointer ce soir ; une référence lue sur la
     capture se réserve en silence ; déjà prise, elle reste à côté, marquée, et
     le pointage du soir la montre (`etatDuMtnNote` : « refusee »). Plus aucun
     refus ne retient la vente ; `o.nomDe` et le message restent pour le crédit. */
  if (!b) return { k: 'ecrire', trace: { lue: 'tapee', aPointer: true } };
  if (!b.aPointer && b.ref) {
    const prise = referenceDejaPrise(b.ref, o.pieces, { sauf: o.sauf, branchId: o.branchId });
    if (prise) {
      const raison = prise.ou === 'collecte' ? 'collecte' : 'prise';
      return { k: 'ecrire', trace: traceMomoAEcrire({ ref: b.ref, reservee: false, refusee: raison, lue: b.lue, mot: b.mot })! };
    }
    if (o.horsLigne) return { k: 'ecrire', trace: traceMomoAEcrire({ ref: b.ref, reservee: false, lue: b.lue, mot: b.mot })! };
    return { k: 'reserver', ref: b.ref, lue: b.lue };
  }
  return { k: 'ecrire', trace: traceMomoAEcrire({ ref: b.ref, reservee: false, refusee: b.refusee ?? null, lue: b.lue, mot: b.mot })! };
}

/** APRÈS LA RÉSERVATION : la réponse du serveur, lue. `nomDe` nomme une
    pièce par son identifiant (le serveur ne rend que lui). */
export function apresLaReservation(b: MomoDeLaTrace, v: VerdictDuServeur | { ok: false; raison: 'hors-ligne' | 'absente' | 'serveur'; erreur?: string }, nomDe: (pieceId?: string) => string | undefined): IssueDuMtnNote {
  if (v.ok) return { k: 'ecrire', trace: traceMomoAEcrire({ ref: b.ref, reservee: true, lue: b.lue, mot: b.mot })! };
  /* 27 décembre 2026 : un refus du serveur ne retient plus la vente. La
     référence reste à côté, marquée « refusée » (prise, collecte) : le pointage
     du soir la montre, avec la pièce qui la porte. Sans réponse (hors ligne,
     base d'avant 0281, serveur muet) ou pour toute autre raison, elle reste à
     côté, à pointer. `nomDe` reste dans la signature : le crédit a sa propre
     relecture (`apresLaReservationDuCredit`). */
  if (v.raison === 'prise' || v.raison === 'collecte') {
    return { k: 'ecrire', trace: traceMomoAEcrire({ ref: b.ref, reservee: false, refusee: v.raison, lue: b.lue, mot: b.mot })! };
  }
  return { k: 'ecrire', trace: traceMomoAEcrire({ ref: b.ref, reservee: false, lue: b.lue, mot: b.mot })! };
}

/** LA PIÈCE QUI PORTE DÉJÀ LA RÉFÉRENCE, nommée pour le refus (M07) :
    son numéro, ou « une autre part de ce paiement ». */
export function nomDeLaPieceQuiPorte(p: { pieceId?: string; numero?: string; annulee?: boolean } | null | undefined, ticketId: string): string | undefined {
  if (!p?.pieceId) return undefined;
  if (p.pieceId === ticketId) return 'une autre part de ce paiement';
  const n = p.numero ? `la facture ${p.numero}` : 'une autre pièce';
  return p.annulee ? `${n}, annulée` : n;
}
