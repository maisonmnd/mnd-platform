/* ══ UN AVOIR À VERSER, PAR LA VENTE — les Portes du paiement, V5 ══════════
   14 décembre 2026, écran E (« Avoir à verser »). Le corps de
   `DepositModal.save` (finances/Comptes.tsx, 19 août 2026 : « Verser un avoir
   doit aller dans une caisse et être retracé »), sorti de l'écran pour que la
   vente de la Caisse l'écrive avec SON bloc « Le paiement » : le moyen, la
   caisse du moyen, la date du jour (D8), qui encaisse.

   L'IDENTIFIANT EST RÉSERVÉ À L'OUVERTURE DE LA VENTE, pas au clic : un double
   clic, une seconde tentative après une erreur, un rejeu ne posent qu'UN
   dépôt (`depotDeLAvoir` ne réécrit jamais un identifiant déjà présent).
   Aucune pièce, aucun chiffre d'affaires : c'est un crédit du compte.

   QUI PEUT VERSER (plan V5, risque 4) : DepositModal n'avait aucun garde,
   et Comptes s'ouvre à la direction et à qui a le département Finances (ou
   l'écran). La règle reste celle-là : toute l'équipe qui ouvre Comptes, et
   désormais la vente exige « qui encaisse » (`encaissePar`) comme pour tout
   argent qui entre ; la date et la caisse, la direction seule (D8).

   Le registre des avoirs ne se relit pas au serveur : la garde L15 ne s'y
   applique pas, l'identifiant stable tient lieu de garde. */
import type { CreditHolder, CreditMovement } from './finance';

export type DepotAVerser = {
  /** Réservé à l'ouverture de la vente. */
  id: string;
  branchId: string;
  holder: CreditHolder;
  amountXof: number;
  /** Le jour de la vente (aujourd'hui, sauf la direction). */
  date: string;
  cashbox: string;
  method: string;
  /** Qui encaisse : sur le dépôt comme sur un versement de pièce (la note le porte). */
  encaissePar?: string;
  note?: string;
  fx?: { code: string; rate: number; amount: number };
  /** Un versement sur la Cagnotte du Foyer : le dépôt la nomme. */
  cagnotteId?: string;
};

export const NOTE_CAGNOTTE = 'Cagnotte du Foyer · versement';

/** LE DÉPÔT, tel qu'il s'écrit au registre. La note dit qui a encaissé quand
    le registre ne le porte pas ailleurs. */
export function depotAEcrire(d: DepotAVerser): CreditMovement {
  const notes = [d.note?.trim() || (d.cagnotteId ? NOTE_CAGNOTTE : ''), d.encaissePar ? `encaissé par ${d.encaissePar}` : ''].filter(Boolean);
  return {
    id: d.id, branchId: d.branchId, holderType: d.holder.type, holderId: d.holder.id, kind: 'depot',
    amountXof: Math.max(0, Math.round(d.amountXof)), date: d.date, cashbox: d.cashbox, method: d.method,
    ...(d.fx ? { fx: d.fx } : {}),
    ...(notes.length ? { note: notes.join(' · ') } : {}),
    ...(d.cagnotteId ? { cagnotteId: d.cagnotteId } : {}),
  };
}

/** POSE LE DÉPÔT UNE FOIS : un identifiant déjà présent ne se réécrit pas
    (un double clic, un rejeu). Rend le registre et si le dépôt a été posé. */
export function depotDeLAvoir(prev: readonly CreditMovement[], d: DepotAVerser): { registre: CreditMovement[]; pose: boolean } {
  if (!(d.amountXof > 0) || !d.holder.id) return { registre: [...prev], pose: false };
  if (prev.some((m) => m.id === d.id)) return { registre: [...prev], pose: false };
  return { registre: [...prev, depotAEcrire(d)], pose: true };
}

/** Ce que porte le compte, sans ce dépôt puis avec : la phrase de l'écran. */
export function soldeApresLeDepot(soldeAvantXof: number, amountXof: number): number {
  return Math.round(soldeAvantXof) + Math.max(0, Math.round(amountXof));
}
