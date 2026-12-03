/* ══ FACTURES ET DEVIS SIMPLIFIÉS — 2 décembre 2026 ═════════════════════════
   « Construis » (Yéman), sur la maquette du 1er décembre : la page prend le
   plan des Achats, du Stock et de la Caisse. Trois chiffres en tête, une ligne
   par pièce avec son état en mots et un seul bouton, une pièce en blocs.

   Ici, la lecture seule : l'état d'une pièce dit en français, les groupes de
   l'accueil et les trois chiffres. Aucune règle d'argent n'est réécrite : le
   total, les versements et le reste viennent de `finance-pur`, tels quels.

   L'ENCAISSÉ SE COMPTE VERSEMENT PAR VERSEMENT (choix « mois ») : chaque
   versement au jour où l'argent est entré, comme La journée et la Synthèse.
   L'ancien « perçu » d'un mois rangeait tous les versements au mois de la
   facture : une facture d'octobre réglée en novembre gonflait octobre. */
import type { Invoice } from './finance';
import { invoiceReglements, invoiceRegleXof, invoiceResteXof, invoiceTotal } from './finance-pur';

/** Les tons de la Maison pour un état, ceux du Stock et de la Caisse
    (`.trv-stk-etat--<ton>`) : vert, ambre, brique, gris, indigo. */
export type TonDeLEtat = 'assez' | 'bientot' | 'rupture' | 'neutre' | 'non_suivi';

export type EtatDeLaPiece<R extends string> = {
  rang: R;
  /** L'état en mots, tel que l'équipe le lit sur la ligne. */
  mot: string;
  /** Le seul bouton de la ligne. Il ouvre toujours la pièce. */
  bouton: string;
  ton: TonDeLEtat;
  /** Le bouton est-il le geste principal (cuivre) ? */
  plein: boolean;
};

/** Le jour ISO décalé de `n` jours, sans fuseau : « 2026-12-02 » − 29. */
export function jourDecale(jour: string, n: number): string {
  const [a, m, j] = jour.split('-').map(Number);
  if (!a || !m || !j) return jour;
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}

/* ── LES MOTS DES ÉTATS ───────────────────────────────────────────────────
   Le code garde ses statuts (« envoyée », « acceptée », « estimé ») ; l'écran
   les dit accordés à la pièce : une facture est « Envoyée », un devis
   « Envoyé ». Choix « mots ». */
const MOTS_DE_LA_FACTURE: Record<Invoice['status'], string> = {
  brouillon: 'Brouillon', estimé: 'Estimée', 'à valider': 'À valider', envoyée: 'Envoyée',
  acceptée: 'Acceptée', confirmé: 'Confirmée', payée: 'Payée', refusée: 'Refusée',
};
const MOTS_DU_DEVIS: Record<Invoice['status'], string> = {
  brouillon: 'Brouillon', estimé: 'Estimé', 'à valider': 'À valider', envoyée: 'Envoyé',
  acceptée: 'Accepté', confirmé: 'Confirmé', payée: 'Réglé', refusée: 'Refusé',
};
export const etatDit = (kind: Invoice['kind'], status: Invoice['status']): string =>
  (kind === 'devis' ? MOTS_DU_DEVIS : MOTS_DE_LA_FACTURE)[status] ?? status;

/** Une cliente sans fiche, au comptoir : jamais « Walk-in » à l'écran. */
export const CLIENTE_DE_PASSAGE = 'Cliente de passage';
export const nomDePassage = (nom: string | undefined): string | undefined =>
  !nom ? nom : /^walk-?in$/i.test(nom.trim()) ? CLIENTE_DE_PASSAGE : nom;

/* ── CE QU'ELLE A PRIS, EN UNE LIGNE ─────────────────────────────────────
   Le nom court de chaque prestation (ce qui suit le dernier « · » de son nom
   de catalogue), ses mots en clair entre parenthèses, « ×2 » s'il y en a
   deux. Au-delà de trois lignes, les deux premières et « et N autres ». */
type LigneLue = { label: string; qty: number };
export function nomCourt(label: string): string {
  const morceaux = String(label ?? '').split(' · ').map((s) => s.trim()).filter(Boolean);
  return morceaux.length ? morceaux[morceaux.length - 1] : String(label ?? '').trim();
}
export function quoiDeLaPiece<L extends LigneLue>(lignes: readonly L[], clairDe: (l: L) => string | undefined = () => undefined): string {
  const dites = lignes.map((l) => {
    const clair = clairDe(l)?.trim();
    const nom = nomCourt(l.label);
    return `${nom}${clair && clair.toLowerCase() !== nom.toLowerCase() ? ` (${clair})` : ''}${l.qty > 1 ? ` ×${l.qty}` : ''}`;
  }).filter(Boolean);
  if (dites.length === 0) return 'Aucune prestation';
  if (dites.length <= 3) return dites.join(' + ');
  return `${dites.slice(0, 2).join(' + ')} et ${dites.length - 2} autres`;
}

/* ── L'ÉTAT D'UNE FACTURE ─────────────────────────────────────────────── */
export type RangDeLaFacture = 'a-finir' | 'a-regler' | 'reglee';

/** Le jour du dernier versement, sinon celui de la pièce. */
export function jourDuReglement(f: Invoice): string {
  const jours = invoiceReglements(f).filter((p) => p.amountXof > 0).map((p) => p.date).filter(Boolean).sort();
  return jours.length ? jours[jours.length - 1] : f.date;
}

export function etatDeLaFacture(f: Invoice, argent: (xof: number) => string): EtatDeLaPiece<RangDeLaFacture> & { resteXof: number } {
  const reste = invoiceResteXof(f);
  if (f.status === 'brouillon') {
    return { rang: 'a-finir', mot: 'Brouillon · pas envoyée', bouton: 'Finir', ton: 'neutre', plein: false, resteXof: reste };
  }
  if (invoiceTotal(f) <= 0) {
    return { rang: 'reglee', mot: 'Soldée · rien à encaisser', bouton: 'Voir', ton: 'assez', plein: false, resteXof: 0 };
  }
  if (reste <= 0) {
    const vers = invoiceReglements(f).filter((p) => p.amountXof > 0);
    const mot = vers.length > 1 ? `Réglée · ${vers.length} versements` : `Réglée · ${vers[0]?.method ?? f.payment ?? 'payée'}`;
    return { rang: 'reglee', mot, bouton: 'Voir', ton: 'assez', plein: false, resteXof: 0 };
  }
  /* UN PAIEMENT SIGNALÉ ATTEND (3 décembre 2026, Facturation F05) : la ligne
     le dit avant tout, c'est lui qu'il faut traiter. Le reste, lui, ne compte
     que les versements confirmés. */
  const signale = (f.signales ?? []).filter((s) => !s.confirme && !s.refuse && s.amountXof > 0).reduce((s, x) => s + x.amountXof, 0);
  if (signale > 0) {
    return { rang: 'a-regler', mot: `À vérifier · ${argent(signale)}`, bouton: 'Vérifier le versement', ton: 'bientot', plein: true, resteXof: reste };
  }
  if (invoiceRegleXof(f) <= 0) {
    return { rang: 'a-regler', mot: `Rien reçu · ${argent(reste)}`, bouton: 'Faire régler', ton: 'rupture', plein: true, resteXof: reste };
  }
  return { rang: 'a-regler', mot: `Reste ${argent(reste)}`, bouton: 'Faire régler', ton: 'bientot', plein: true, resteXof: reste };
}

/** Qui doit : la payeuse de la pièce (sa fiche, sinon son nom). */
const quiDoit = (f: Invoice): string => f.clientId || f.clientName || f.id;

/* ── LES TROIS CHIFFRES DES FACTURES ─────────────────────────────────────
   `factures` : les factures de la branche (pas les devis). */
export type ChiffresDesFactures = {
  pasSoldeesXof: number;
  pasSoldees: number;
  clientes: number;
  encaisseXof: number;
  especesXof: number;
  /** Les factures qui ont reçu au moins un versement dans la fenêtre. */
  pieces: number;
};
export function chiffresDesFactures(factures: readonly Invoice[], aujourdhui: string, jours = 30): ChiffresDesFactures {
  const debut = jourDecale(aujourdhui, -(jours - 1));
  let pasSoldeesXof = 0; let pasSoldees = 0; let encaisseXof = 0; let especesXof = 0; let pieces = 0;
  const qui = new Set<string>();
  for (const f of factures) {
    if (f.kind !== 'facture') continue;
    if (f.status !== 'brouillon' && invoiceTotal(f) > 0) {
      const reste = invoiceResteXof(f);
      if (reste > 0) { pasSoldeesXof += reste; pasSoldees += 1; qui.add(quiDoit(f)); }
    }
    let touchee = false;
    for (const p of invoiceReglements(f)) {
      if (!(p.amountXof > 0) || !p.date || p.date < debut || p.date > aujourdhui) continue;
      encaisseXof += p.amountXof;
      if (p.method === 'Espèces') especesXof += p.amountXof;
      touchee = true;
    }
    if (touchee) pieces += 1;
  }
  return { pasSoldeesXof, pasSoldees, clientes: qui.size, encaisseXof, especesXof, pieces };
}

/* ── LES GROUPES DE L'ACCUEIL ────────────────────────────────────────────
   À régler, la plus ancienne d'abord ; à finir ; réglées ces derniers jours,
   la plus récente d'abord. Une recherche ouvre tout le registre : les
   réglées n'y sont plus bornées aux derniers jours. */
export type GroupesDesFactures = {
  aRegler: Invoice[];
  aFinir: Invoice[];
  reglees: Invoice[];
  /** Les réglées des trente derniers jours qui ne sont pas montrées. */
  autresReglees: number;
};
export function groupesDesFactures(
  factures: readonly Invoice[], aujourdhui: string,
  o: { joursDesReglees?: number; tout?: boolean } = {},
): GroupesDesFactures {
  const argent = (n: number) => String(n);
  const recent = jourDecale(aujourdhui, -((o.joursDesReglees ?? 7) - 1));
  const mois = jourDecale(aujourdhui, -29);
  const aRegler: Invoice[] = []; const aFinir: Invoice[] = []; const reglees: Invoice[] = [];
  let autresReglees = 0;
  for (const f of factures) {
    if (f.kind !== 'facture') continue;
    const e = etatDeLaFacture(f, argent);
    if (e.rang === 'a-regler') aRegler.push(f);
    else if (e.rang === 'a-finir') aFinir.push(f);
    else {
      const jour = jourDuReglement(f);
      if (o.tout || jour >= recent) reglees.push(f);
      else if (jour >= mois) autresReglees += 1;
    }
  }
  const parDate = (a: Invoice, b: Invoice) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number);
  aRegler.sort(parDate);
  aFinir.sort((a, b) => parDate(b, a));
  reglees.sort((a, b) => jourDuReglement(b).localeCompare(jourDuReglement(a)) || parDate(b, a));
  return { aRegler, aFinir, reglees, autresReglees };
}

/* ── LES MOIS D'AVANT ────────────────────────────────────────────────────
   Chaque mois où la Maison a écrit une facture : combien de pièces (à leur
   date), et l'encaissé du mois, versement par versement. */
export type MoisDesFactures = { cle: string; pieces: number; encaisseXof: number };
export function moisDesFactures(factures: readonly Invoice[]): MoisDesFactures[] {
  const m = new Map<string, MoisDesFactures>();
  const de = (cle: string) => { const x = m.get(cle) ?? { cle, pieces: 0, encaisseXof: 0 }; m.set(cle, x); return x; };
  for (const f of factures) {
    if (f.kind !== 'facture') continue;
    const cle = (f.date ?? '').slice(0, 7);
    if (cle) de(cle).pieces += 1;
    for (const p of invoiceReglements(f)) {
      const c = (p.date ?? '').slice(0, 7);
      if (c && p.amountXof > 0) de(c).encaisseXof += p.amountXof;
    }
  }
  return [...m.values()].sort((a, b) => b.cle.localeCompare(a.cle));
}

/* ── L'ÉTAT D'UN DEVIS ───────────────────────────────────────────────────
   Le devis lui-même est celui de « La prochaine action » (devis-lisible-pur) :
   ici, seulement le mot de sa ligne et son groupe. `seanceAPoser` et `relance`
   viennent des juges de devis-lisible-pur, lus par l'écran. */
export type RangDuDevis = 'maison' | 'elle' | 'faits' | 'boutique';
const ETATS_DE_LA_BOUTIQUE: Record<string, string> = { 'a-preparer': 'À préparer', prete: 'Prête', remise: 'Remise' };
export const estUneCommande = (d: Invoice): boolean => {
  const b = (d as Invoice & { boutique?: unknown }).boutique;
  return typeof b === 'object' && b !== null;
};

export function etatDuDevis(
  d: Invoice,
  o: { seanceAPoser: boolean; relanceDepuis?: string; seanceDite?: string },
): EtatDeLaPiece<RangDuDevis> {
  if (estUneCommande(d)) {
    const etat = String((d as Invoice & { boutique?: { etat?: string } }).boutique?.etat ?? 'a-preparer');
    return { rang: 'boutique', mot: ETATS_DE_LA_BOUTIQUE[etat] ?? 'À préparer', bouton: 'Voir', ton: etat === 'remise' ? 'assez' : 'bientot', plein: false };
  }
  const relance = o.relanceDepuis ? ` · sans réponse depuis le ${o.relanceDepuis}` : '';
  switch (d.status) {
    case 'brouillon': return { rang: 'maison', mot: 'Brouillon · à finir', bouton: 'Finir', ton: 'neutre', plein: true };
    case 'estimé': return { rang: 'maison', mot: 'Estimé · à finir', bouton: 'Finir', ton: 'neutre', plein: true };
    case 'à valider':
      return d.aValiderPar === 'cliente'
        ? { rang: 'elle', mot: `Chez elle · à valider${relance}`, bouton: o.relanceDepuis ? 'Relancer' : 'Voir', ton: o.relanceDepuis ? 'bientot' : 'non_suivi', plein: false }
        : { rang: 'maison', mot: 'À valider par la Maison', bouton: 'Relire', ton: 'bientot', plein: true };
    case 'envoyée':
      return { rang: 'elle', mot: o.relanceDepuis ? `Envoyé${relance}` : 'Envoyé · sa réponse attendue', bouton: o.relanceDepuis ? 'Relancer' : 'Voir', ton: o.relanceDepuis ? 'bientot' : 'non_suivi', plein: false };
    case 'acceptée':
      return o.seanceAPoser
        ? { rang: 'maison', mot: 'Accepté · séance à planifier', bouton: 'Planifier la séance', ton: 'non_suivi', plein: true }
        : { rang: 'faits', mot: 'Accepté', bouton: 'Voir', ton: 'assez', plein: false };
    case 'confirmé':
      return o.seanceAPoser
        ? { rang: 'maison', mot: 'Confirmé · séance à planifier', bouton: 'Planifier la séance', ton: 'non_suivi', plein: true }
        : { rang: 'faits', mot: o.seanceDite ? `Confirmé · séance le ${o.seanceDite}` : 'Confirmé', bouton: 'Voir', ton: 'assez', plein: false };
    case 'refusée': return { rang: 'faits', mot: 'Refusé', bouton: 'Voir', ton: 'neutre', plein: false };
    default: return { rang: 'faits', mot: etatDit('devis', d.status), bouton: 'Voir', ton: 'assez', plein: false };
  }
}

/** Les trois chiffres des devis, lus sur les états de leurs lignes. */
export function chiffresDesDevis(etats: readonly { d: Invoice; e: EtatDeLaPiece<RangDuDevis> }[]): { aFinir: number; sansReponse: number; aPlanifier: number } {
  let aFinir = 0; let sansReponse = 0; let aPlanifier = 0;
  for (const { d, e } of etats) {
    if (e.rang === 'boutique') continue;
    if (e.rang === 'elle') sansReponse += 1;
    else if (e.rang === 'maison') {
      if (d.status === 'acceptée' || d.status === 'confirmé') aPlanifier += 1;
      else aFinir += 1;
    }
  }
  return { aFinir, sansReponse, aPlanifier };
}

/* ── LE COFFRE NE PREND PAS DEUX FOIS LA MÊME SOMME ─────────────────────
   Choix « défauts » : « Mettre au coffre » pouvait déposer deux fois l'argent
   d'une même facture. Le dépôt porte la note « Facture <numéro> » depuis le
   17 août ; ce qui est déjà au coffre pour cette pièce se retranche de ce
   qu'on peut encore y mettre. */
type DepotLu = { branchId: string; kind: string; amountXof: number; note?: string; flechage?: true };
export function dejaAuCoffre(depots: readonly DepotLu[], branchId: string, numero: string): number {
  const note = `Facture ${numero}`;
  return depots
    .filter((m) => m.branchId === branchId && m.kind === 'depot' && !m.flechage && (m.note ?? '').trim() === note)
    .reduce((s, m) => s + (Number(m.amountXof) || 0), 0);
}
export const resteAMettreAuCoffre = (recuXof: number, dejaXof: number): number => Math.max(0, recuXof - dejaXof);
