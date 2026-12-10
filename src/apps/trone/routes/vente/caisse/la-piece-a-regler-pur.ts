/* ══ LA PIÈCE À RÉGLER — 9 décembre 2026 (les Portes du paiement, V2) ═════
   Écrans C et G de la maquette RL9nsdpE… (« construis » du 2 décembre),
   plan V2 et sa critique (2.1 à 2.5). Payer par MTN, KkiaPay (au Trône et
   le QR) et « Envoyer le lien Régler » entrent dans la vente de la Caisse,
   pour un rituel qui n'a PAS ENCORE sa pièce. Le serveur (`collecte-mtn`,
   `regler-la-seance`) règle LE RESTE D'UNE PIÈCE : la vente doit donc
   émettre, avant toute demande, une pièce « envoyée » qui ressemble au
   ticket, et le serveur ne bouge pas.

   DEUX RÈGLES, ICI, SANS MAGASIN NI REACT :

   1. `pieceARegler` : la pièce que la vente émet. Son identifiant est celui
      du ticket (réservé à l'ouverture : l'émission est idempotente), elle
      nomme le rendez-vous (`apptId`), porte les lignes que `checkout`
      écrirait, et LES VERSEMENTS DÉJÀ REÇUS (critique 2.1 : le serveur
      demande `resteDeLaPiece` ; sans l'acompte vérifié et le carnet d'avant
      sur la pièce, MTN redemandait l'acompte en entier). Son reste égale ce
      que le ticket demande. Elle naît « envoyée », jamais « payée » : rien
      de payé ne s'écrit sans argent.

   2. `peutDemanderAuServeur` : les moyens du serveur ne s'offrent que si LE
      TICKET ÉGALE LE RITUEL (critique 2.2 et 2.3) : le serveur ajoute tout
      le versement au carnet du rendez-vous (`rdvRegle`) ; l'argent de la
      Gamme le rendrait « surpayé », une remise du comptoir ou un code ne
      s'écriraient pas sur lui, et le stock ne sortirait pas. Aucun produit,
      aucune formation, aucune remise, aucun code, aucune part déjà posée,
      aucun avoir ; les prestations du ticket sont celles du rendez-vous, et
      ce que le ticket demande est ce que le rendez-vous doit. Sinon, la
      raison à dire : « … : encaissez au comptoir, ou retirez-la ».

   `scripts/verifie-les-moyens-du-serveur-dans-la-vente` rejoue tout. */
import type { Invoice, InvoiceLine, InvoicePayment } from '../../../../../shared/finance';
import { invoiceReglements, invoiceResteXof } from '../../../../../shared/finance-pur';
import { HORS_LIGNE } from '../../../../../shared/choix-du-moyen-pur';

const f = (x: number): number => Math.max(0, Math.round(Number.isFinite(x) ? x : 0));

/* ───────── 2. Peut-on demander au serveur ? ───────── */

/** La raison dite quand la vente n'a pas de rendez-vous (les moyens sont alors masqués). */
export const SANS_RENDEZ_VOUS = 'sans rendez-vous';

export type CauseDuRefus =
  | 'sans-rendez-vous' | 'piece-emise' | 'hors-ligne' | 'devise'
  | 'gamme' | 'formation' | 'remise' | 'code' | 'part' | 'avoir'
  | 'prestations' | 'montant' | 'rien';

export type VerdictDuServeur = { ok: true } | { ok: false; cause: CauseDuRefus; raison: string };

/** La raison de chaque refus, dans les mots du bloc (« encaissez au comptoir, ou retirez-la »). */
export const RAISON_DU_REFUS: Record<CauseDuRefus, string> = {
  'sans-rendez-vous': SANS_RENDEZ_VOUS,
  'piece-emise': 'sa pièce est déjà émise : encaissez au comptoir, sur sa pièce',
  'hors-ligne': HORS_LIGNE,
  devise: 'le serveur ne prend que des francs',
  gamme: 'la Gamme est au ticket : encaissez-la au comptoir, ou retirez-la',
  formation: 'une formation est au ticket : encaissez-la au comptoir, ou retirez-la',
  remise: 'une remise du comptoir est posée : encaissez au comptoir, ou retirez-la',
  code: 'un code est posé : encaissez au comptoir, ou retirez-le',
  part: 'une part est déjà posée : encaissez le reste au comptoir, ou retirez-la',
  avoir: 'l’avoir est pris : encaissez le reste au comptoir, ou rendez-le',
  prestations: 'le ticket ne porte pas les prestations du rendez-vous : encaissez au comptoir',
  montant: 'le ticket ne demande pas ce que le rendez-vous doit : encaissez au comptoir',
  rien: 'rien à demander : le rendez-vous ne doit plus rien',
};

export type TicketPourLeServeur = {
  /** La vente solde un rendez-vous (sinon : vente au comptoir, masqués). */
  rendezVous: boolean;
  /** Le rituel a déjà sa pièce (V3, la reprise) : pas dans ce lot. */
  pieceReprise?: boolean;
  horsLigne?: boolean;
  enDevise?: boolean;
  /** Les lignes du ticket : leur genre, leur clé (`s:<id>`), leur quantité, leur remise effective. */
  lignes: readonly { kind: string; key: string; qty: number; discEff?: number }[];
  /** `serviceIds` du rendez-vous. */
  serviceIdsDuRituel: readonly string[];
  remisePct: number;
  remiseXof: number;
  promoXof: number;
  nbParts: number;
  avoirXof: number;
  /** Ce que le ticket demande (net moins l'acompte imputé), et ce que le rendez-vous doit encore. */
  aPayerXof: number;
  duDuRituelXof: number;
};

const refus = (cause: CauseDuRefus): VerdictDuServeur => ({ ok: false, cause, raison: RAISON_DU_REFUS[cause] });

/** Le multi-ensemble des prestations du ticket égale-t-il celui du rendez-vous ? */
const memesPrestations = (lignes: TicketPourLeServeur['lignes'], ids: readonly string[]): boolean => {
  const compte = new Map<string, number>();
  for (const id of ids) compte.set(id, (compte.get(id) ?? 0) + 1);
  for (const l of lignes) {
    if (l.kind !== 'service') continue;
    const id = l.key.startsWith('s:') ? l.key.slice(2) : l.key;
    compte.set(id, (compte.get(id) ?? 0) - f(l.qty));
  }
  return [...compte.values()].every((n) => n === 0);
};

/** LE TICKET ÉGALE-T-IL LE RITUEL ? Les moyens du serveur ne se proposent qu'alors. */
export function peutDemanderAuServeur(t: TicketPourLeServeur): VerdictDuServeur {
  if (!t.rendezVous) return refus('sans-rendez-vous');
  if (t.pieceReprise) return refus('piece-emise');
  if (t.horsLigne) return refus('hors-ligne');
  if (t.enDevise) return refus('devise');
  if (t.lignes.some((l) => l.kind === 'product')) return refus('gamme');
  if (t.lignes.some((l) => l.kind === 'formation')) return refus('formation');
  if (f(t.remisePct) > 0 || f(t.remiseXof) > 0 || t.lignes.some((l) => f(l.discEff ?? 0) > 0)) return refus('remise');
  if (f(t.promoXof) > 0) return refus('code');
  if (t.nbParts > 0) return refus('part');
  if (f(t.avoirXof) > 0) return refus('avoir');
  if (!memesPrestations(t.lignes, t.serviceIdsDuRituel)) return refus('prestations');
  if (f(t.aPayerXof) <= 0) return refus('rien');
  if (f(t.aPayerXof) !== f(t.duDuRituelXof)) return refus('montant');
  return { ok: true };
}

/* ───────── 1. La pièce émise ───────── */

export type PieceAEmettre = {
  /** Le rendez-vous que la pièce nomme. */
  apptId: string;
  /** Les lignes que `checkout` écrirait (figées), dans l'ordre du ticket. */
  lignes: readonly InvoiceLine[];
  /** La remise globale du ticket (pct écrit en pct, francs en francs) ; vide pour le serveur (2.2). */
  remise?: { pct?: number; xof?: number; label?: string };
  /** LES VERSEMENTS DÉJÀ REÇUS (critique 2.1) : `versementsDuTicket` avec
      `comptantXof` 0 (l'acompte vérifié, le carnet d'avant), chacun à son jour. */
  dejaRecu: readonly InvoicePayment[];
  /** L'acompte imputé au ticket (`ticket.acompteXof`) : la pièce le dit. */
  acompteXof: number;
  encaissePar?: string;
};

/** LA PIÈCE À RÉGLER : la coquille de `nouvelleFacture` (son numéro, sa
    série, sa date au jour du rituel, son identifiant = celui du ticket),
    habillée du ticket. « Envoyée », jamais « payée » ; sans moyen ni caisse :
    c'est le serveur qui les posera avec l'argent. Idempotente : deux appels
    sur la même coquille donnent la même pièce (les identifiants viennent de
    la coquille et des lignes reçues). */
export function pieceARegler(coquille: Invoice, o: PieceAEmettre): Invoice {
  const pct = Math.max(0, Math.min(100, f(o.remise?.pct ?? 0)));
  const xof = f(o.remise?.xof ?? 0);
  const dejaRecu = o.dejaRecu.filter((v) => f(v.amountXof) > 0);
  const { payment: _p, cashbox: _c, ...sansMoyen } = coquille;
  return {
    ...sansMoyen,
    apptId: o.apptId,
    lines: [...o.lignes],
    globalDiscountPct: pct,
    globalDiscountXof: xof > 0 ? xof : undefined,
    discountLabel: pct > 0 || xof > 0 ? o.remise?.label : undefined,
    ...(dejaRecu.length > 0 ? { payments: dejaRecu } : { payments: [] }),
    depositCreditXof: f(o.acompteXof) > 0 ? f(o.acompteXof) : undefined,
    ...(o.encaissePar ? { encaissePar: o.encaissePar } : {}),
    status: 'envoyée',
  };
}

/** CE QUE LE SERVEUR DEMANDERA : le reste de la pièce, au franc. */
export const resteDeLaPieceEmise = (piece: Invoice): number => f(invoiceResteXof(piece));

/** Les versements que la pièce porte à l'émission : ce que la vente connaît
    déjà, pour reconnaître ensuite l'argent arrivé. */
export const versementsConnus = (piece: Invoice): string[] => invoiceReglements(piece).map((v) => v.id);

/** L'ARGENT ARRIVÉ SUR LA PIÈCE ÉMISE depuis l'émission : les versements que
    la vente ne connaissait pas, ni acompte ni avoir (le serveur pose MTN,
    KkiaPay ou la carte). `sommeXof` : ce qu'« Encaissé » dit. */
export function lArgentArrive(piece: Invoice | null | undefined, connus: readonly string[]): { versements: InvoicePayment[]; sommeXof: number } {
  if (!piece) return { versements: [], sommeXof: 0 };
  const deja = new Set(connus);
  const versements = invoiceReglements(piece).filter((v) => !deja.has(v.id) && v.method !== 'Acompte' && v.method !== 'Avoir' && f(v.amountXof) > 0);
  return { versements, sommeXof: versements.reduce((n, v) => n + f(v.amountXof), 0) };
}

/* ═══ L'ARGENT ARRIVÉ, JUGÉ (contre-relecture du 10 décembre 2026, constats
   1 et 8). La vente ne dit « Encaissé », n'honore et ne partage le pourboire
   QUE quand un versement DU MOYEN DEMANDÉ est posé sur la pièce émise ET la
   solde. Un versement étranger (les espèces d'un autre poste sur cette
   pièce), un versement partiel : jamais. ═══ */
export type MoyenDuServeur = 'mtn' | 'kkiapay' | 'qrKkiapay' | 'lien';

/** Le versement vient-il du moyen demandé ? MTN pose `mtn-…`, caisse et
    moyen « MTN Collection » ; KkiaPay (au Trône, le QR, la page « Régler »)
    pose `kkia-…`, caisse et moyen « KkiaPay ». Le lien Régler mène à la page
    de KkiaPay (carte ou mobile money) : c'est KkiaPay qui pose. */
export function estDuMoyenDemande(v: Pick<InvoicePayment, 'id' | 'method' | 'cashbox'>, moyen: MoyenDuServeur): boolean {
  const id = String(v.id ?? '');
  const caisse = String(v.cashbox ?? '');
  const dit = String(v.method ?? '');
  if (moyen === 'mtn') return id.startsWith('mtn-') || caisse === 'MTN Collection' || dit === 'MTN Collection';
  return id.startsWith('kkia-') || caisse === 'KkiaPay' || dit === 'KkiaPay';
}

export type VerdictDeLArgent =
  | { k: 'rien' }
  /** Le moyen demandé a posé et la pièce est soldée : la vente se ferme sur « Encaissé ». */
  | { k: 'regle'; sommeXof: number; versements: InvoicePayment[] }
  /** Le moyen demandé a posé, mais la pièce doit encore : rien ne se ferme, la vente le dit. */
  | { k: 'partiel'; sommeXof: number; resteXof: number }
  /** Un versement d'un autre moyen (un autre poste) : réglée ailleurs pendant la vente, rien ne se ferme. */
  | { k: 'etranger'; sommeXof: number; moyens: string[] };

/** LE JUGEMENT : ce que la pièce émise a reçu depuis l'émission, lu contre le moyen demandé. */
export function jugeLArgentArrive(piece: Invoice | null | undefined, connus: readonly string[], moyen: MoyenDuServeur): VerdictDeLArgent {
  const arrive = lArgentArrive(piece, connus);
  if (!piece || arrive.versements.length === 0) return { k: 'rien' };
  const etrangers = arrive.versements.filter((v) => !estDuMoyenDemande(v, moyen));
  if (etrangers.length > 0) {
    return { k: 'etranger', sommeXof: etrangers.reduce((n, v) => n + f(v.amountXof), 0), moyens: [...new Set(etrangers.map((v) => String(v.method ?? 'un autre moyen')))] };
  }
  const reste = f(invoiceResteXof(piece));
  if (reste > 0 && piece.status !== 'payée') return { k: 'partiel', sommeXof: arrive.sommeXof, resteXof: reste };
  return { k: 'regle', sommeXof: arrive.sommeXof, versements: arrive.versements };
}

/** Ce que la vente dit quand l'argent n'est pas celui attendu (le verrou reste, « Rouvrir » reprend la pièce). */
export function ditLArgentInattendu(v: VerdictDeLArgent, argent: (xof: number) => string): string | null {
  if (v.k === 'partiel') return `Reçu ${argent(v.sommeXof)} par le serveur, mais la pièce doit encore ${argent(v.resteXof)} : rien n’est encaissé ici. Rouvrez le ticket, la vente reprendra sa pièce.`;
  if (v.k === 'etranger') return `Un versement de ${argent(v.sommeXof)} (${v.moyens.join(', ')}) est arrivé sur cette pièce pendant la vente, par un autre chemin : rien n’est encaissé ici, et le pourboire ne se partage pas. Rouvrez le ticket pour voir ce qui reste.`;
  return null;
}

/** LA PIÈCE JUMELLE AU SERVEUR (constat 3) : une autre pièce de ce
    rendez-vous, vivante, déjà au serveur (un autre poste l'a émise) : la
    vente n'émet pas la sienne. `null` : aucune. */
export function pieceJumelleAuServeur<P extends { id: string; apptId?: string; status?: string; kind?: string }>(pieces: readonly P[], rdvId: string, ticketId: string): P | null {
  return pieces.find((p) => p.apptId === rdvId && p.id !== ticketId && p.status !== 'annulée' && (p.kind ?? 'facture') === 'facture') ?? null;
}

/** LE NUMÉRO DU LIEN RÉGLER (constat 10) : la payeuse du compte, si elle est
    une autre fiche avec un numéro (la règle de la facture) ; sinon le numéro
    à prévenir du rendez-vous (`numeroAPrevenir`, le parent qui l'a pris),
    sinon le premier numéro de la fiche. Sans numéro : la raison est dite. */
export function numeroDuLienRegler(o: {
  rdv: { numeroAPrevenir?: string } | null | undefined;
  tete: { id?: string; phone?: string } | null | undefined;
  payeuse?: { id?: string; phone?: string } | null;
}): { numero: string; raison?: string } {
  const chiffres = (s?: string) => (s ?? '').replace(/\D/g, '');
  const payeuse = o.payeuse && o.payeuse.id !== o.tete?.id ? chiffres(o.payeuse.phone) : '';
  if (payeuse) return { numero: payeuse };
  const aPrevenir = chiffres(o.rdv?.numeroAPrevenir);
  if (aPrevenir) return { numero: aPrevenir };
  const fiche = chiffres(o.tete?.phone);
  if (fiche) return { numero: fiche };
  return { numero: '', raison: 'aucun numéro sur sa fiche : le lien n’a personne à qui partir' };
}

/** LE BOUTON DE PAYER PAR MTN (constat 9) : la part frais compris, et le
    pourboire à côté, parce que la demande les réunit (« Encaisser 25 416 F
    + 1 000 F de pourboire »). */
export const libelleDuBoutonMtn = (boutonXof: number, pourboireXof: number, argent: (xof: number) => string): string =>
  `Encaisser ${argent(boutonXof)}${f(pourboireXof) > 0 ? ` + ${argent(f(pourboireXof))} de pourboire` : ''}`;

/** CE QUE DIT LE LIEN RÉGLER SUR LA PIÈCE REPRISE (constat 5) : « envoyé »
    seulement si l'envoi est noté (le chemin de la fenêtre, qui envoie
    lui-même) ; la vente, elle, ouvre la conversation avec le message à
    relire : le lien est « préparé », jamais dit envoyé. */
export function ditLeLienRegler(lien: { creeLe?: string; envoyeLe?: string } | null | undefined, heure: (iso: string) => string): string | null {
  if (!lien) return null;
  if (lien.envoyeLe) return `À régler · lien Régler envoyé à ${heure(lien.envoyeLe)} sur son WhatsApp. Elle est revenue ? Encaissez ici.`;
  if (lien.creeLe) return `À régler · lien Régler préparé à ${heure(lien.creeLe)}, à relire et envoyer depuis sa conversation. Elle est revenue ? Encaissez ici.`;
  return null;
}

/** LE POURBOIRE À PARTAGER, UNE FOIS (critique 2.4) : le serveur écrit
    `tipXof` sur la pièce mais ne partage rien ; la vente partage à
    l'arrivée de l'argent, SEULEMENT s'il n'existe encore aucune part pour
    cette pièce (la même garde que « Reconstruire les parts »). Tant que la
    synchro n'a pas ramené `tipXof`, le pourboire demandé fait foi. */
export function pourboireAPartager(piece: Pick<Invoice, 'id' | 'tipXof'>, parts: readonly { invoiceId?: string }[], demandeXof: number): number {
  if (parts.some((t) => t.invoiceId === piece.id)) return 0;
  const sur = f(piece.tipXof ?? 0);
  return sur > 0 ? sur : f(demandeXof);
}

/** CE QUE LE VERROU DIT : après l'émission, plus rien ne bouge au ticket.
    `enVol` : une demande part ou attend sa réponse ; « Rouvrir » attend. */
export function ditLeVerrou(o: { numero: string; moyen: 'mtn' | 'kkiapay' | 'qrKkiapay' | 'lien'; enVol: boolean }): { phrase: string; rouvrir: string | null } {
  const par = o.moyen === 'mtn' ? 'Payer par MTN' : o.moyen === 'kkiapay' ? 'KkiaPay' : o.moyen === 'qrKkiapay' ? 'le QR de son rendez-vous' : 'le lien Régler';
  return {
    phrase: `La pièce ${o.numero} est émise pour ${par} : le ticket est verrouillé, rien ne s’ajoute ni ne se retire. La vente se fermera seule quand l’argent arrivera.`,
    rouvrir: o.enVol ? 'Une demande est en vol : attendez sa réponse avant de rouvrir.' : null,
  };
}
