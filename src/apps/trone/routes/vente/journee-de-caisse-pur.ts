/* ══ LA CAISSE SIMPLIFIÉE — la journée, sans magasin ni écran — 1er décembre 2026 ══
   « Fais la maquette de la Caisse sur le même plan », puis « construis »
   (Yéman ; maquette https://claude.ai/artifact/USxu8CioroPpJoacuzdVRu, ses
   douze « oui »). La Caisse ouvre sur LA JOURNÉE : trois chiffres (à
   encaisser, encaissé aujourd'hui, restes dus), puis une ligne par cliente
   du jour, son état en mots, un seul bouton.

   Du 1er septembre au 30 novembre 2026 : 150 tickets sur 160 venaient d'un
   rendez-vous du jour. La page commence donc par eux.

   CE FICHIER NE CHANGE AUCUNE RÈGLE D'ARGENT. Il lit : ce qui est dû sur un
   rendez-vous (`apptDueXof`, passé par l'appelant), ce qui reste sur une
   pièce (`invoiceResteXof`), les versements d'une pièce
   (`invoiceReglements`). Sans magasin ni React :
   `scripts/verifie-la-caisse-simplifiee` l'éprouve. */
import type { Appointment } from '../../../../shared/agenda';
import type { Invoice } from '../../../../shared/finance';
import { invoiceReglements, invoiceResteXof } from '../../../../shared/finance-pur';

const minutesDe = (hhmm: string | undefined): number => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number.POSITIVE_INFINITY;
};
const jourDe = (d: string | undefined): string => (d ?? '').slice(0, 10);

/** « 08:30 » se dit « 8 h 30 », « 14:00 » se dit « 14 h ». */
export const heureDite = (hhmm: string | undefined): string => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  return m ? `${Number(m[1])} h${m[2] === '00' ? '' : ` ${m[2]}`}` : '';
};

/* ───────── La pièce d'un rendez-vous ───────── */

type RdvLu = Pick<Appointment, 'id' | 'date' | 'time' | 'status' | 'clientId' | 'invoiceId' | 'payments'>;
type PieceLue = Pick<Invoice, 'id' | 'kind' | 'apptId'>;

/** La facture qui porte ce rendez-vous : la même reconnaissance que
    `aDejaSaPiece` (encaissement-pur), mais elle rend la pièce. */
export function pieceDuRendezVous<P extends PieceLue>(a: Pick<Appointment, 'id' | 'invoiceId' | 'payments'>, pieces: readonly P[]): P | undefined {
  return pieces.find((i) => i.kind === 'facture'
    && (i.apptId === a.id || (!!a.invoiceId && i.id === a.invoiceId) || (a.payments ?? []).some((p) => p.invoiceId === i.id)));
}

/* ───────── Une ligne par cliente du jour ───────── */

export type EtatDuJour = 'a_encaisser' | 'au_fauteuil' | 'reste' | 'attendue' | 'reglee';

/** Le rang de l'état dans la page : au comptoir, plus tard, réglés. */
export const RANG_DE_L_ETAT: Record<EtatDuJour, 'comptoir' | 'plus_tard' | 'regles'> = {
  a_encaisser: 'comptoir', au_fauteuil: 'comptoir', reste: 'comptoir', attendue: 'plus_tard', reglee: 'regles',
};

export type LigneDuJour<A, P> = {
  rdv: A;
  etat: EtatDuJour;
  /** Ce qui reste à encaisser pour elle : le dû du rendez-vous, ou le reste de sa pièce. */
  duXof: number;
  /** Sa facture, quand elle existe déjà : son règlement s'y inscrit. */
  piece?: P;
};

/** LES RENDEZ-VOUS DU JOUR, chacun avec son état. Du jour, avec une cliente,
    pas annulé. Celui qui a déjà sa pièce est réglé, ou garde le reste de sa
    pièce. Sans pièce : rien de dû, il est réglé (offert, couvert) ; honoré,
    il est à encaisser ; commencé à l'heure qu'il est, elle est au fauteuil ;
    sinon elle n'est pas encore arrivée. Le plus ancien en premier. */
export function lignesDeLaJournee<A extends RdvLu, P extends PieceLue & Pick<Invoice, 'lines' | 'payments' | 'payment' | 'status' | 'date' | 'globalDiscountPct'>>(
  rdvs: readonly A[],
  e: { aujourdhui: string; maintenantMin: number; pieces: readonly P[]; duXof: (a: A) => number; resteXof?: (p: P) => number },
): LigneDuJour<A, P>[] {
  const reste = e.resteXof ?? ((p: P) => invoiceResteXof(p as unknown as Invoice));
  return rdvs
    .filter((a) => a.date === e.aujourdhui && !!a.clientId && a.status !== 'annulé')
    .map((a): LigneDuJour<A, P> => {
      const piece = pieceDuRendezVous(a, e.pieces);
      if (piece) {
        const r = Math.max(0, Math.round(reste(piece)));
        return { rdv: a, etat: r > 0 ? 'reste' : 'reglee', duXof: r, piece };
      }
      const du = Math.max(0, Math.round(e.duXof(a)));
      if (du <= 0) return { rdv: a, etat: 'reglee', duXof: 0 };
      if (a.status === 'honoré') return { rdv: a, etat: 'a_encaisser', duXof: du };
      return { rdv: a, etat: minutesDe(a.time) <= e.maintenantMin ? 'au_fauteuil' : 'attendue', duXof: du };
    })
    .sort((x, y) => minutesDe(x.rdv.time) - minutesDe(y.rdv.time));
}

/* ───────── L'argent entré aujourd'hui ───────── */

const estEnEspeces = (m: string | undefined): boolean => /esp[eè]ces|cash|liquide/i.test(m ?? '');

export type VersementDuJour = { invoiceId: string; xof: number; methode: string; enEspeces: boolean };

/** LES VERSEMENTS DU JOUR sur les factures de la branche : ce qui est
    réellement entré ce jour-là. L'avoir et l'acompte ne sont pas de l'argent
    du jour (la même règle que les pourboires, `caisse-du-jour-pur`). Un
    versement sans date prend celle de sa pièce. */
export function versementsDuJour(pieces: readonly Invoice[], branchId: string, jour: string): VersementDuJour[] {
  const out: VersementDuJour[] = [];
  for (const i of pieces) {
    if (i.branchId !== branchId || i.kind !== 'facture') continue;
    for (const p of invoiceReglements(i)) {
      if (p.method === 'Avoir' || p.method === 'Acompte' || !(p.amountXof > 0)) continue;
      if (jourDe(p.date || i.date) !== jour) continue;
      out.push({ invoiceId: i.id, xof: Math.round(p.amountXof), methode: p.method ?? '', enEspeces: estEnEspeces(p.method) });
    }
  }
  return out;
}

/** Les ventes du jour sans rendez-vous : un produit seul, une cliente de
    passage. Elles rejoignent « Réglés » à côté des rendez-vous. */
export function ventesLibresDuJour<P extends Pick<Invoice, 'id' | 'kind' | 'apptId' | 'branchId' | 'date'>>(
  pieces: readonly P[], branchId: string, jour: string, rdvs: readonly Pick<Appointment, 'id' | 'invoiceId' | 'payments'>[],
): P[] {
  return pieces.filter((i) => i.branchId === branchId && i.kind === 'facture' && jourDe(i.date) === jour && !i.apptId
    && !rdvs.some((a) => (!!a.invoiceId && a.invoiceId === i.id) || (a.payments ?? []).some((p) => p.invoiceId === i.id)));
}

/* ───────── Les trois chiffres ───────── */

export type ChiffresDuJour = {
  aEncaisserXof: number; auComptoir: number;
  encaisseXof: number; tickets: number; especesXof: number;
};

export function chiffresDeLaJournee(lignes: readonly Pick<LigneDuJour<unknown, unknown>, 'etat' | 'duXof'>[], versements: readonly VersementDuJour[]): ChiffresDuJour {
  const comptoir = lignes.filter((l) => RANG_DE_L_ETAT[l.etat] === 'comptoir');
  return {
    aEncaisserXof: comptoir.reduce((t, l) => t + l.duXof, 0),
    auComptoir: comptoir.length,
    encaisseXof: versements.reduce((t, v) => t + v.xof, 0),
    tickets: new Set(versements.map((v) => v.invoiceId)).size,
    especesXof: versements.filter((v) => v.enEspeces).reduce((t, v) => t + v.xof, 0),
  };
}

/* ───────── Les restes dus ───────── */

export type ResteDu<A, P> =
  | { genre: 'piece'; cle: string; piece: P; resteXof: number; date: string; clientId: string }
  | { genre: 'rituel'; cle: string; rdv: A; resteXof: number; date: string; clientId: string };

/** CE QUI RESTE DÛ, le plus ancien en premier. La règle des « Impayés » du
    tableau de bord : les factures de la branche qui gardent un reste, et les
    rituels honorés avant aujourd'hui, sans pièce, avec quelque chose de dû.
    Un rituel qui a déjà sa pièce n'est pas compté deux fois : son reste est
    celui de sa pièce. */
export function restesDus<A extends RdvLu, P extends PieceLue & Pick<Invoice, 'branchId' | 'date' | 'clientId'>>(
  pieces: readonly P[],
  rdvs: readonly A[],
  e: { branchId: string; aujourdhui: string; duXof: (a: A) => number; resteXof?: (p: P) => number },
): ResteDu<A, P>[] {
  const reste = e.resteXof ?? ((p: P) => invoiceResteXof(p as unknown as Invoice));
  const out: ResteDu<A, P>[] = [];
  for (const i of pieces) {
    if (i.branchId !== e.branchId || i.kind !== 'facture') continue;
    const r = Math.round(reste(i));
    if (r > 0) out.push({ genre: 'piece', cle: `p:${i.id}`, piece: i, resteXof: r, date: jourDe(i.date), clientId: i.clientId ?? '' });
  }
  for (const a of rdvs) {
    if (a.status !== 'honoré' || a.invoiceId || !(a.date < e.aujourdhui) || pieceDuRendezVous(a, pieces)) continue;
    const du = Math.round(e.duXof(a));
    if (du > 0) out.push({ genre: 'rituel', cle: `r:${a.id}`, rdv: a, resteXof: du, date: a.date, clientId: a.clientId ?? '' });
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}

/** Le total des restes, et le nombre de clientes qui doivent. */
export const sommeDesRestes = (restes: readonly Pick<ResteDu<unknown, unknown>, 'resteXof' | 'clientId' | 'cle'>[]): { xof: number; clientes: number } => ({
  xof: restes.reduce((t, r) => t + r.resteXof, 0),
  clientes: new Set(restes.map((r) => r.clientId || r.cle)).size,
});
