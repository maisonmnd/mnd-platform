/* ══ LA MARGE RÉELLE DE CHAQUE PRESTATION — 2 décembre 2026 ═══════════
   Audit du Trône, point B9, validé par Yéman (« construis ») : « Le coût
   matière d'une recette est calculé, mais il ne s'affiche que dans Stock et
   Achats. On ne sait donc pas quelle prestation rapporte le plus une fois
   les produits et les frais de paiement payés. » La marge par prestation
   dans le Juste Prix et dans la Synthèse, avec les frais réels de chaque
   moyen de paiement ; « À faire » compte les recettes qui manquent encore.

   LA RÈGLE, EN TROIS LIGNES.
     marge = prix − produits de sa recette − frais de paiement
     produits : la recette de la branche (`coutMatiereXof`, shared/stock.ts),
       passée par l'écran ; « selon ses locks », sur la tête de la cliente
       (au Juste Prix, la tête moyenne de la recette).
     frais : le prix × le taux moyen que la Maison paie ELLE-MÊME, pondéré par
       les moyens réellement utilisés dans l'encaissé des 90 derniers jours.

   UNE PRESTATION SANS RECETTE NE COÛTE PAS RIEN. Sans recette, ou avec un
   produit sans prix d'achat, aucune marge ne se dit : la ligne porte
   « recette à poser » (ou « prix d'achat à saisir ») et, à part, ce qui se
   sait sans elle, nommé comme tel : « avant produits » (prix moins frais).
   Un zéro aurait fait passer la prestation pour la plus rentable de la
   Maison.

   LES FRAIS QUE LA MAISON PAIE VRAIMENT. Le Trône fait payer les frais à la
   cliente presque partout (frais-des-moyens-pur.ts) : MTN ajoute 1,6 % pour
   elle et en retient 1,2 % (la Maison ne paie que l'écart, s'il y en a un) ;
   KkiaPay ajoute lui-même les siens ; FedaPay et Tap & Go sont ajoutés ; le
   code MoMoPay de la facture les comprend ; la carte au terminal porte sa
   ligne de frais. Ce que la banque retient sur la carte, ou ce que coûte un
   virement, n'est écrit nulle part : la direction le pose ici, 0 tant
   qu'elle n'a rien posé. Les espèces ne coûtent rien.

   LE CHIFFRE DU MOIS PASSE PAR LA PORTE UNIQUE (audit A10). Le « Gagné »
   d'un rendez-vous est celui de `honoresDuMois` (shared/chiffres-du-mois-pur),
   lu rendez-vous par rendez-vous : la séance d'une formule et la suite d'une
   série n'apportent rien ce jour-là, mais leurs produits se consomment. Le
   mélange des moyens se lit sur `lignesEncaissees` : la même définition de
   l'encaissé que partout.

   Pur : aucun magasin, aucun React. `node scripts/verifie-la-marge-reelle.mjs`
   le rejoue. */

import { familleDuMoyen } from './caisses-des-caissiers-pur';
import { CAISSE_MTN_COLLECTION } from './collecte-mtn-pur';
import { estLaCaisseFedaPay } from './mnd-pay-pur';
import { tauxDe, tauxLu, type FraisDesMoyens } from './frais-des-moyens-pur';
import {
  honoresDuMois, lignesEncaissees,
  type DonneesDesChiffres, type PorteurDeReglements, type RdvDesChiffres, type RdvHonore,
} from './chiffres-du-mois-pur';
import { plusJours } from './occupation-pur';

/* ══ LES MOYENS ET LEURS FRAIS ═════════════════════════════════════════ */

/** Les moyens tels que la marge les distingue : un par règle de frais. */
export type MoyenDeLaMarge = 'especes' | 'mtn' | 'momopay' | 'momo' | 'kkiapay' | 'fedapay' | 'carte' | 'autres';

/** Ceux dont la direction pose le taux (les autres se lisent ailleurs). */
export type MoyenReglable = Exclude<MoyenDeLaMarge, 'especes' | 'mtn'>;

/** Ce que la direction a posé, en pour cent de ce qui passe par le moyen :
    la part des frais que la Maison paie elle-même. Absent : 0. */
export type FraisALaChargeDeLaMaison = Partial<Record<MoyenReglable, number>>;

/** Ce que les réglages portent pour la marge. */
export type ReglagesDeLaMarge = { frais?: FraisDesMoyens; fraisALaChargeDeLaMaison?: FraisALaChargeDeLaMaison };

/** D'où vient le taux d'un moyen. `fixe` : aucun frais n'existe ; `derive` :
    il se lit sur les frais des moyens de paiement (Paramètres › Paiements) ;
    `reglage` : la direction le pose ici, 0 par défaut. */
export type SourceDuTaux = 'fixe' | 'derive' | 'reglage';

export type MoyenDit = { id: MoyenDeLaMarge; nom: string; source: SourceDuTaux; sous: string };

/** LES MOYENS, DANS L'ORDRE DE L'ÉCRAN, avec ce que le code sait de leurs frais. */
export const MOYENS_DE_LA_MARGE: readonly MoyenDit[] = [
  { id: 'especes', nom: 'Espèces', source: 'fixe', sous: 'Aucun frais.' },
  { id: 'mtn', nom: 'Payer par MTN', source: 'derive', sous: 'Ce que MTN retient, moins ce que la cliente paie en plus : les deux taux de Paramètres › Paiements.' },
  { id: 'momopay', nom: 'MoMoPay de la Maison', source: 'reglage', sous: 'Le code de la facture comprend les frais de MTN : la cliente les paie.' },
  { id: 'momo', nom: 'Mobile money sur un numéro', source: 'reglage', sous: 'Aucun frais écrit dans le Trône.' },
  { id: 'kkiapay', nom: 'KkiaPay', source: 'reglage', sous: 'KkiaPay ajoute lui-même ses frais pour la cliente.' },
  { id: 'fedapay', nom: 'FedaPay et Tap & Go', source: 'reglage', sous: 'Ajoutés pour la cliente ; ceux qu’une caissière offre sont déjà des dépenses.' },
  { id: 'carte', nom: 'Carte, au terminal de la banque', source: 'reglage', sous: 'La Maison ajoute ses frais pour la cliente ; ce que la banque retient n’est écrit nulle part.' },
  { id: 'autres', nom: 'Virement, chèque, Wave, devises, autres', source: 'reglage', sous: 'Aucun frais écrit dans le Trône.' },
];

export const MOYENS_REGLABLES: readonly MoyenReglable[] =
  MOYENS_DE_LA_MARGE.filter((m) => m.source === 'reglage').map((m) => m.id as MoyenReglable);

const plat = (s: unknown): string =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** LE MOYEN D'UN VERSEMENT, lu sur son moyen et sa caisse. `null` : un avoir,
    qui n'est pas de l'argent (aucun frais, et il ne pèse pas dans le mélange). */
export function moyenDuVersement(v: { method?: string | null; cashbox?: string | null }): MoyenDeLaMarge | null {
  const methode = String(v.method ?? '');
  const caisse = String(v.cashbox ?? '');
  const f = familleDuMoyen(methode);
  if (f === 'avoir') return null;
  if (plat(methode) === plat(CAISSE_MTN_COLLECTION) || (caisse === CAISSE_MTN_COLLECTION && (f === 'momo' || f === 'autre'))) return 'mtn';
  if (f === 'kkiapay') return 'kkiapay';
  if (f === 'mndpay' || /tap ?(&|and|et) ?go/.test(plat(methode))) return 'fedapay';
  if (f === 'especes') return 'especes';
  if (/momo ?pay/.test(plat(methode)) || /momo ?pay/.test(plat(caisse))) return 'momopay';
  if (/kkiapay/.test(plat(caisse))) return 'kkiapay';
  if (estLaCaisseFedaPay(caisse)) return 'fedapay';
  if (f === 'carte') return 'carte';
  if (f === 'momo' || f === 'momoPrive') return 'momo';
  return 'autres';
}

/** LE TAUX QUE LA MAISON PAIE ELLE-MÊME sur un moyen, en pour cent.
    · Espèces : 0, il n'y a pas de frais.
    · Payer par MTN : ce que MTN retient moins ce que la cliente ajoute,
      jamais moins de zéro (`fraisALaChargeDeLaMaison`, collecte-mtn-pur) :
      rien, aux taux d'aujourd'hui.
    · Les autres : le taux posé par la direction, de 0 à 10 % ; 0 sinon. */
export function tauxALaChargeDeLaMaison(m: MoyenDeLaMarge, r: ReglagesDeLaMarge | null | undefined): number {
  if (m === 'especes') return 0;
  if (m === 'mtn') return Math.max(0, Math.round((tauxDe(r?.frais, 'mtnRetenuPct') - tauxDe(r?.frais, 'mtnAjoutePct')) * 100) / 100);
  return tauxLu(r?.fraisALaChargeDeLaMaison?.[m]) ?? 0;
}

/** La saisie d'une case de la direction : vide, le taux s'efface (0) ;
    illisible ou hors de 0 à 10 % : `null`, rien ne bouge. */
export function fraisApresSaisie(m: MoyenReglable, saisie: string, f: FraisALaChargeDeLaMaison | undefined): FraisALaChargeDeLaMaison | null {
  const vide = saisie.trim() === '';
  const t = vide ? undefined : tauxLu(saisie);
  if (!vide && t === undefined) return null;
  const n: FraisALaChargeDeLaMaison = { ...(f ?? {}) };
  if (t === undefined || t === 0) delete n[m]; else n[m] = t;
  return n;
}

/* ══ LE MÉLANGE DES MOYENS, SUR 90 JOURS ═══════════════════════════════ */

/** La fenêtre où se lit le mélange des moyens, aujourd'hui compris. */
export const JOURS_DU_MELANGE = 90;

export type PartDuMoyen = { moyen: MoyenDeLaMarge; xof: number; part: number; tauxPct: number };
export type MelangeDesMoyens = {
  du: string;
  au: string;
  /** Les moyens rencontrés, du plus gros au plus petit. `part` de 0 à 1. */
  parts: PartDuMoyen[];
  /** L'argent dont le moyen se lit. */
  connuXof: number;
  /** L'argent sans moyen dit (règlement de formation ou d'abonnement, rituel
      réglé sans versement inscrit) : il ne pèse pas dans le taux. */
  inconnuXof: number;
  /** Ce que la Maison paie en moyenne sur un franc encaissé, en pour cent
      (au centième). 0 sans argent connu. */
  tauxMoyenPct: number;
};

/** Ce que le mélange lit d'un rendez-vous : ses versements, avec leur moyen. */
export type VersementDuRdv = { invoiceId?: string; method?: string; cashbox?: string; amountXof?: number };
export type RdvDuMelange = RdvDesChiffres & { payments?: readonly VersementDuRdv[] };

/** LE MÉLANGE DES MOYENS d'une fenêtre, sur les lignes de l'encaissé
    (`lignesEncaissees`). Un versement de pièce se range par son moyen ; un
    rituel réglé sans pièce, par ses versements, au prorata ; le reste est
    « sans moyen dit ». Un avoir n'est pas de l'argent : il n'y entre pas. */
export function melangeDesMoyens<R extends RdvDuMelange, P extends PorteurDeReglements>(
  d: DonneesDesChiffres<R, P>, du: string, au: string, r: ReglagesDeLaMarge | null | undefined,
): MelangeDesMoyens {
  const par = new Map<MoyenDeLaMarge, number>();
  let inconnuXof = 0;
  const ajoute = (m: MoyenDeLaMarge, x: number) => { if (x > 0) par.set(m, (par.get(m) ?? 0) + x); };
  for (const l of lignesEncaissees(d, du, au)) {
    if (l.montant <= 0) continue;
    if (l.genre === 'versement') {
      const m = moyenDuVersement(l.versement);
      if (m) ajoute(m, l.montant);
      continue;
    }
    if (l.genre === 'rituel') {
      const vs = ((l.rdv.payments ?? []) as readonly VersementDuRdv[]).filter((v) => !v.invoiceId && (Number(v.amountXof) || 0) > 0);
      const somme = vs.reduce((s, v) => s + (Number(v.amountXof) || 0), 0);
      if (somme <= 0) { inconnuXof += l.montant; continue; }
      let reparti = 0;
      for (const v of vs) {
        const m = moyenDuVersement(v);
        const x = Math.min(l.montant - reparti, Math.round((l.montant * (Number(v.amountXof) || 0)) / somme));
        reparti += x;
        if (m) ajoute(m, x);
      }
      if (l.montant > reparti) inconnuXof += l.montant - reparti;
      continue;
    }
    inconnuXof += l.montant;
  }
  const connuXof = [...par.values()].reduce((s, x) => s + x, 0);
  const parts = [...par.entries()]
    .map(([moyen, xof]) => ({ moyen, xof, part: connuXof > 0 ? xof / connuXof : 0, tauxPct: tauxALaChargeDeLaMaison(moyen, r) }))
    .sort((a, b) => b.xof - a.xof);
  const tauxMoyenPct = connuXof > 0
    ? Math.round(parts.reduce((s, p) => s + p.part * p.tauxPct, 0) * 100) / 100
    : 0;
  return { du, au, parts, connuXof, inconnuXof, tauxMoyenPct };
}

/** La fenêtre des 90 derniers jours, jusqu'au jour du salon compris. */
export const fenetreDuMelange = (aujourdhui: string): { du: string; au: string } =>
  ({ du: plusJours(aujourdhui, -(JOURS_DU_MELANGE - 1)), au: aujourdhui });

/** Les frais d'un montant au taux moyen, au franc. */
export const fraisDuMontant = (xof: number, tauxPct: number): number =>
  (xof > 0 && tauxPct > 0 ? Math.round((xof * tauxPct) / 100) : 0);

/* ══ LES RECETTES ═══════════════════════════════════════════════════════ */

/** `posee` : chaque produit a son prix d'achat ; `prix-a-saisir` : un de ses
    produits n'en a pas (ou a disparu) ; `a-poser` : aucune recette. */
export type EtatDeLaRecette = 'posee' | 'prix-a-saisir' | 'a-poser';

export const ETAT_DE_LA_RECETTE_DIT: Record<EtatDeLaRecette, string> = {
  posee: 'recette posée',
  'prix-a-saisir': 'prix d’achat à saisir',
  'a-poser': 'recette à poser',
};

/** L'état de la recette de chaque prestation de la branche. Une prestation
    absente de la table n'a pas de recette : `etatDe` le dit. */
export function etatsDesRecettes(
  recettes: readonly { serviceId: string; branchId: string; produitId: string }[],
  produits: readonly { id: string; prixAchatXof?: number }[],
  branchId: string,
): Map<string, EtatDeLaRecette> {
  const prix = new Map(produits.map((p) => [p.id, Number(p.prixAchatXof) || 0]));
  const etats = new Map<string, EtatDeLaRecette>();
  for (const c of recettes) {
    if (c.branchId !== branchId) continue;
    const complet = (prix.get(c.produitId) ?? 0) > 0;
    if (!complet) etats.set(c.serviceId, 'prix-a-saisir');
    else if (!etats.has(c.serviceId)) etats.set(c.serviceId, 'posee');
  }
  return etats;
}

export const etatDe = (etats: ReadonlyMap<string, EtatDeLaRecette>, serviceId: string): EtatDeLaRecette =>
  etats.get(serviceId) ?? 'a-poser';

/** Ce que la marge lit d'une prestation du catalogue. */
export type PrestationLue = { id: string; name: string; priceXof: number; archived?: boolean; includes?: readonly unknown[] };

/** UNE PRESTATION SE MESURE si elle est active, n'est pas une composition
    (forfait, abonnement : ses gestes ont leurs recettes) et a un prix (le
    « sur devis » n'en a pas). */
export const seMesure = (p: PrestationLue): boolean =>
  !p.archived && !(p.includes?.length) && (Number(p.priceXof) || 0) > 0;

/** LES RECETTES QUI MANQUENT, pour « À faire » : les prestations mesurables
    faites dans la fenêtre (`fois`) qui n'ont aucune recette. Celles dont un
    produit attend son prix d'achat sont déjà dans le geste des prix d'achat. */
export function recettesAPoser(o: {
  prestations: readonly PrestationLue[];
  etats: ReadonlyMap<string, EtatDeLaRecette>;
  fois: ReadonlyMap<string, number>;
}): { combien: number; faites: number; ids: string[] } {
  const faites = o.prestations.filter((p) => seMesure(p) && (o.fois.get(p.id) ?? 0) > 0);
  const ids = faites
    .filter((p) => etatDe(o.etats, p.id) === 'a-poser')
    .sort((a, b) => (o.fois.get(b.id) ?? 0) - (o.fois.get(a.id) ?? 0))
    .map((p) => p.id);
  return { combien: ids.length, faites: faites.length, ids };
}

/* ══ LA MARGE AU PRIX DU CATALOGUE (le Juste Prix) ══════════════════════ */

export type MargeDUnePrestation = {
  serviceId: string;
  nom: string;
  prixXof: number;
  /** Combien de fois elle a été faite dans la fenêtre. */
  fois: number;
  recette: EtatDeLaRecette;
  /** Le coût de sa recette ; `null` tant qu'elle n'est pas complète. */
  produitsXof: number | null;
  fraisXof: number;
  /** Prix moins frais : ce qui se sait sans la recette, nommé comme tel. */
  avantProduitsXof: number;
  /** Prix − produits − frais ; `null` sans recette complète. */
  margeXof: number | null;
  /** La marge sur le prix, en pour cent entier ; `null` sans recette complète. */
  margePct: number | null;
};

/** LA MARGE DE CHAQUE PRESTATION AU PRIX DU CATALOGUE. Celles qui ont leur
    recette d'abord, de la plus rentable à la moins rentable ; les autres
    ensuite, les plus faites d'abord. `coutDe` : le coût de la recette (la
    tête moyenne), `coutMatiereXof` à l'écran. */
export function margesDuCatalogue(o: {
  prestations: readonly PrestationLue[];
  etats: ReadonlyMap<string, EtatDeLaRecette>;
  coutDe: (serviceId: string) => number;
  tauxPct: number;
  fois: ReadonlyMap<string, number>;
}): MargeDUnePrestation[] {
  const lignes = o.prestations.filter(seMesure).map((p): MargeDUnePrestation => {
    const prixXof = Math.round(Number(p.priceXof) || 0);
    const recette = etatDe(o.etats, p.id);
    const fraisXof = fraisDuMontant(prixXof, o.tauxPct);
    const produitsXof = recette === 'posee' ? Math.round(o.coutDe(p.id)) : null;
    const margeXof = produitsXof === null ? null : prixXof - produitsXof - fraisXof;
    return {
      serviceId: p.id, nom: p.name, prixXof, fois: o.fois.get(p.id) ?? 0, recette,
      produitsXof, fraisXof, avantProduitsXof: prixXof - fraisXof, margeXof,
      margePct: margeXof === null || prixXof <= 0 ? null : Math.round((margeXof / prixXof) * 100),
    };
  });
  return lignes.sort((a, b) => {
    if ((a.margeXof === null) !== (b.margeXof === null)) return a.margeXof === null ? 1 : -1;
    if (a.margeXof !== null && b.margeXof !== null && a.margeXof !== b.margeXof) return b.margeXof - a.margeXof;
    return b.fois - a.fois || a.nom.localeCompare(b.nom, 'fr');
  });
}

/* ══ LA MARGE DU MOIS (la Synthèse) ═════════════════════════════════════ */

export type LigneDuMois = {
  serviceId: string;
  nom: string;
  fois: number;
  /** Sa part du « Gagné » des rendez-vous, au prorata des prix du catalogue. */
  gagneXof: number;
  recette: EtatDeLaRecette;
  produitsXof: number | null;
  fraisXof: number;
  avantProduitsXof: number;
  margeXof: number | null;
};

export type MargeDuMois = {
  lignes: LigneDuMois[];
  /** Le « Gagné » des rituels honorés (`honoresDuMois`) : la somme des lignes,
      plus ce qu'un rendez-vous sans prestation connue a rapporté. */
  gagneXof: number;
  rituels: number;
  /** Les lignes dont la recette est complète : leur vraie marge. */
  mesure: { prestations: number; fois: number; gagneXof: number; produitsXof: number; fraisXof: number; margeXof: number };
  /** Les lignes sans recette complète : seulement « avant produits ». */
  sansRecette: { prestations: number; fois: number; gagneXof: number; fraisXof: number; avantProduitsXof: number };
  /** Ce qu'ont rapporté des rendez-vous sans aucune prestation au catalogue. */
  horsPrestationXof: number;
};

/** Ce que la marge du mois lit d'un rendez-vous. */
export type RdvDeLaMarge = RdvHonore & { branchId: string; serviceIds: readonly string[] };

/** LA MARGE DES PRESTATIONS D'UN MOIS, arrêté à `jusquAu`. Chaque rendez-vous
    honoré de la branche apporte son « Gagné » (`honoresDuMois`, la porte
    unique), ventilé sur ses prestations au prorata de leurs prix
    (`partage`, `splitByWeights` à l'écran, comme le chiffre par maison) ;
    chaque prestation consomme sa recette (`coutDe`, sur la tête de la
    cliente) et paie les frais du taux moyen sur sa part. */
export function margeDuMois<R extends RdvDeLaMarge>(o: {
  rdvs: readonly R[];
  branchId: string;
  mois: string;
  jusquAu: string | null;
  netDe: (a: R) => number;
  partage: (total: number, poids: number[]) => number[];
  poidsDe: (serviceId: string) => number;
  etats: ReadonlyMap<string, EtatDeLaRecette>;
  coutDe: (serviceId: string, a: R) => number;
  tauxPct: number;
  nomDe: (serviceId: string) => string;
}): MargeDuMois {
  const par = new Map<string, { fois: number; gagneXof: number; produitsXof: number }>();
  let gagneXof = 0;
  let rituels = 0;
  let horsPrestationXof = 0;
  for (const a of o.rdvs) {
    if (a.branchId !== o.branchId) continue;
    const h = honoresDuMois([a], o.mois, o.jusquAu, o.netDe);
    if (h.nombre === 0) continue;
    rituels += 1;
    gagneXof += h.xof;
    const ids = (a.serviceIds ?? []).filter((id) => !!id);
    if (!ids.length) { horsPrestationXof += h.xof; continue; }
    const parts = o.partage(h.xof, ids.map((id) => Math.max(0, Number(o.poidsDe(id)) || 0)));
    ids.forEach((id, i) => {
      const cur = par.get(id) ?? { fois: 0, gagneXof: 0, produitsXof: 0 };
      cur.fois += 1;
      cur.gagneXof += parts[i] ?? 0;
      if (etatDe(o.etats, id) === 'posee') cur.produitsXof += Math.round(o.coutDe(id, a));
      par.set(id, cur);
    });
  }
  const lignes = [...par.entries()].map(([serviceId, x]): LigneDuMois => {
    const recette = etatDe(o.etats, serviceId);
    const fraisXof = fraisDuMontant(x.gagneXof, o.tauxPct);
    const produitsXof = recette === 'posee' ? x.produitsXof : null;
    return {
      serviceId, nom: o.nomDe(serviceId), fois: x.fois, gagneXof: x.gagneXof, recette,
      produitsXof, fraisXof, avantProduitsXof: x.gagneXof - fraisXof,
      margeXof: produitsXof === null ? null : x.gagneXof - produitsXof - fraisXof,
    };
  }).sort((a, b) => b.gagneXof - a.gagneXof || b.fois - a.fois || a.nom.localeCompare(b.nom, 'fr'));
  const avec = lignes.filter((l) => l.margeXof !== null);
  const sans = lignes.filter((l) => l.margeXof === null);
  const somme = (ls: LigneDuMois[], k: 'fois' | 'gagneXof' | 'fraisXof' | 'avantProduitsXof') => ls.reduce((s, l) => s + l[k], 0);
  return {
    lignes, gagneXof, rituels, horsPrestationXof,
    mesure: {
      prestations: avec.length, fois: somme(avec, 'fois'), gagneXof: somme(avec, 'gagneXof'),
      produitsXof: avec.reduce((s, l) => s + (l.produitsXof ?? 0), 0), fraisXof: somme(avec, 'fraisXof'),
      margeXof: avec.reduce((s, l) => s + (l.margeXof ?? 0), 0),
    },
    sansRecette: {
      prestations: sans.length, fois: somme(sans, 'fois'), gagneXof: somme(sans, 'gagneXof'),
      fraisXof: somme(sans, 'fraisXof'), avantProduitsXof: somme(sans, 'avantProduitsXof'),
    },
  };
}

/* ══ LA BARRE D'UNE MARGE ═══════════════════════════════════════════════ */

/** Les trois morceaux d'un prix, en parts de 0 à 1 qui somment à 1 au plus :
    les produits, les frais, ce qui reste. Une marge négative se dit
    `perte` : la barre est pleine de coûts, et le reste vaut zéro. */
export function morceauxDuPrix(prixXof: number, produitsXof: number, fraisXof: number): { produits: number; frais: number; reste: number; perte: boolean } {
  const p = Math.max(0, prixXof);
  if (p <= 0) return { produits: 0, frais: 0, reste: 0, perte: produitsXof + fraisXof > 0 };
  const cout = Math.max(0, produitsXof) + Math.max(0, fraisXof);
  const base = Math.max(p, cout);
  const produits = Math.max(0, produitsXof) / base;
  const frais = Math.max(0, fraisXof) / base;
  return { produits, frais, reste: cout > p ? 0 : Math.max(0, 1 - produits - frais), perte: cout > p };
}
