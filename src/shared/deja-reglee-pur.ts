/* ══ « RÉGLÉE À HH:MM PENDANT QUE VOUS ENCAISSIEZ » — 2 décembre 2026 ══════
   Les Portes du paiement, P5 (lot L15), validé par Yéman sur la page
   https://claude.ai/artifact/5Pxy947fL9UqqgmFdM8pDn.

   CE QUI ARRIVAIT. Le comptoir ouvre la vente d'un rendez-vous ; pendant
   qu'il compte les billets, la cliente règle sur la page « Régler »
   (KkiaPay, la porte de 0266) ou par MTN, ou un autre poste encaisse le même
   rituel. La Caisse ne relisait rien : elle écrivait sa pièce et son
   versement par-dessus, et la cliente avait payé deux fois.

   LA RÈGLE. À l'ouverture de la vente, le poste retient les identifiants
   des versements que portent le rendez-vous et sa pièce. Ensuite :
     · un versement NOUVEAU vu pendant la vente (le direct l'apporte) : le
       bouton se ferme, un bandeau le dit ;
     · juste avant d'écrire, le poste relit le rendez-vous et sa pièce au
       serveur : le reste à 0, ou un versement inconnu, et rien n'est écrit ;
     · le serveur ne répond pas (hors ligne, cinq secondes) : « inconnu »,
       le poste écrit comme avant, et le dit.
   L'heure vient de la ligne du versement (`time`), sinon de sa trace en
   ligne (`reglementsEnLigne[].payeLe`, à l'heure de Cotonou).

   CE FICHIER DÉCIDE, sans magasin ni réseau : `scripts/verifie-les-versements-se-reunissent`
   l'éprouve. La lecture au serveur est dans `deja-reglee.ts`. */
import { heureDeCotonou } from './regler-la-seance-pur';

export type VersementVu = { id?: unknown; amountXof?: unknown; time?: unknown; date?: unknown; invoiceId?: unknown };
export type TraceVue = { id?: unknown; payeLe?: unknown };
export type RdvVu = { id: string; invoiceId?: string; payments?: readonly VersementVu[] | null };
export type PieceVue = {
  id: string; kind?: string; status?: string; apptId?: string;
  payments?: readonly VersementVu[] | null; reglementsEnLigne?: readonly TraceVue[] | null;
};

/** Ce qu'a dit la garde. `libre` : rien de nouveau, on peut écrire.
    `deja-reglee` et `versement` : rien ne s'écrit. `inconnu` : le serveur
    n'a pas répondu, on écrit comme avant en le disant. */
export type VerdictDeLaVente =
  | { k: 'libre' }
  | { k: 'deja-reglee'; heure: string | null }
  | { k: 'versement'; heure: string | null; montantXof: number }
  | { k: 'inconnu' };

export const LIBRE: VerdictDeLaVente = { k: 'libre' };

const idDe = (v: VersementVu | TraceVue | null | undefined): string => (typeof v?.id === 'string' ? v.id.trim() : '');
const montant = (x: unknown): number => (Number.isFinite(Number(x)) ? Math.round(Number(x)) : 0);
const tableau = <X>(t: readonly X[] | null | undefined): readonly X[] => (Array.isArray(t) ? t : []);

/** Les pièces de ce rendez-vous (les factures qu'il porte ou qui le
    nomment), comme `pieceDuRendezVous` et la fenêtre d'encaissement. */
export function piecesDuRdv<P extends PieceVue>(rdv: RdvVu, pieces: readonly P[]): P[] {
  const parVersement = new Set(tableau(rdv.payments).map((p) => (typeof p.invoiceId === 'string' ? p.invoiceId : '')).filter(Boolean));
  return pieces.filter((i) => (i.kind ?? 'facture') === 'facture' && i.status !== 'annulée'
    && (i.apptId === rdv.id || (!!rdv.invoiceId && i.id === rdv.invoiceId) || parVersement.has(i.id)));
}

/** Ce que la garde regarde : le rendez-vous et ses pièces, SAUF la pièce
    que la vente elle-même réserve (`sauf`, l'identifiant du ticket) et les
    versements du rendez-vous qui la nomment. Ce que la vente écrit, ou ce
    que FedaPay confirme pour elle, n'est jamais « arrivé pendant la vente ». */
export function ceQueVoitLaGarde<R extends RdvVu, P extends PieceVue>(rdv: R, pieces: readonly P[], sauf?: string): { rdv: R; pieces: P[] } {
  const s = typeof sauf === 'string' ? sauf.trim() : '';
  if (!s) return { rdv, pieces: piecesDuRdv(rdv, pieces) };
  const r = Array.isArray(rdv.payments)
    ? { ...rdv, payments: rdv.payments.filter((v) => v?.invoiceId !== s) } : rdv;
  return { rdv: r, pieces: piecesDuRdv(r, pieces).filter((p) => p.id !== s) };
}

/** Les identifiants des versements du rendez-vous et de ses pièces. */
export function lesVersementsVus(rdv: RdvVu | null | undefined, pieces: readonly PieceVue[]): string[] {
  const ids = new Set<string>();
  for (const v of tableau(rdv?.payments)) { const id = idDe(v); if (id) ids.add(id); }
  for (const p of pieces) for (const v of tableau(p.payments)) { const id = idDe(v); if (id) ids.add(id); }
  return [...ids];
}

/** « 14:05 » : l'heure de la ligne, sinon celle de sa trace en ligne. */
export function heureDuVersement(v: VersementVu, pieces: readonly PieceVue[]): string | null {
  const t = typeof v.time === 'string' ? v.time.trim() : '';
  if (/^\d{2}:\d{2}/.test(t)) return t.slice(0, 5);
  const id = idDe(v);
  for (const p of pieces) {
    for (const r of tableau(p.reglementsEnLigne)) {
      if (idDe(r) !== id || typeof r.payeLe !== 'string') continue;
      const quand = Date.parse(r.payeLe);
      if (Number.isFinite(quand)) return heureDeCotonou(new Date(quand));
    }
  }
  return null;
}

export type ArriveeDeVersement = { id: string; montantXof: number; heure: string | null };

/** Les versements qui n'étaient pas là à l'ouverture de la vente. Le même
    argent sur le rendez-vous et sur sa pièce (le miroir : le même
    identifiant pour le serveur, un versement du carnet qui nomme la pièce
    pour le comptoir) ne compte qu'une fois : celui de la pièce. */
export function lesVersementsArrives(connus: ReadonlySet<string> | readonly string[], rdv: RdvVu | null | undefined, pieces: readonly PieceVue[]): ArriveeDeVersement[] {
  const deja = connus instanceof Set ? connus : new Set(connus as readonly string[]);
  const vus = new Map<string, ArriveeDeVersement>();
  const parLaPiece = new Set(pieces.map((p) => p.id));
  const regarde = (v: VersementVu, miroir: boolean) => {
    const id = idDe(v);
    if (!id || deja.has(id) || vus.has(id)) return;
    vus.set(id, { id, montantXof: miroir ? 0 : montant(v.amountXof), heure: heureDuVersement(v, pieces) });
  };
  for (const p of pieces) for (const v of tableau(p.payments)) regarde(v, false);
  for (const v of tableau(rdv?.payments)) {
    regarde(v, typeof v.invoiceId === 'string' && parLaPiece.has(v.invoiceId));
  }
  return [...vus.values()];
}

/** La plus tardive des heures connues. */
const laDerniere = (a: readonly ArriveeDeVersement[]): string | null =>
  a.map((x) => x.heure).filter((h): h is string => !!h).sort().pop() ?? null;

/**
 * LE JUGEMENT. `lu` : le rendez-vous et ses pièces viennent bien du serveur
 * (ou du magasin, pendant la vente) ; faux = le serveur n'a pas répondu.
 * `resteXof` : ce qui reste à régler sur ce rendez-vous (sa pièce, sinon
 * lui), `null` quand on ne le sait pas. `resteAvantXof` : ce qui restait à
 * l'ouverture de la vente ; un rendez-vous qui ne devait déjà rien (couvert
 * par sa formule, la vente ne fait que lier ses produits) n'est pas « réglé
 * pendant la vente » sans un versement nouveau.
 */
export function jugeLaVente(o: {
  connus: ReadonlySet<string> | readonly string[];
  rdv: RdvVu | null | undefined;
  pieces: readonly PieceVue[];
  resteXof: number | null;
  resteAvantXof?: number;
  lu: boolean;
}): VerdictDeLaVente {
  if (!o.lu) return { k: 'inconnu' };
  const arrives = lesVersementsArrives(o.connus, o.rdv, o.pieces);
  const heure = laDerniere(arrives);
  const devait = o.resteAvantXof === undefined || Math.round(o.resteAvantXof) > 0;
  if (o.resteXof !== null && Math.round(o.resteXof) <= 0 && (devait || arrives.length > 0)) return { k: 'deja-reglee', heure };
  if (arrives.length > 0) return { k: 'versement', heure, montantXof: arrives.reduce((n, a) => n + a.montantXof, 0) };
  return LIBRE;
}

/** La garde ferme-t-elle le bouton ? */
export const laVenteEstFermee = (v: VerdictDeLaVente): boolean => v.k === 'deja-reglee' || v.k === 'versement';

/** Ce que dit le bandeau. `argent` : la somme dite par `fmtMoney`. */
export function ditLaVente(v: VerdictDeLaVente, argent: (xof: number) => string): string | null {
  if (v.k === 'deja-reglee') {
    return `${v.heure ? `Réglée à ${v.heure}` : 'Réglée'} pendant que vous encaissiez : rien n’a été encaissé ici.`;
  }
  if (v.k === 'versement') {
    const somme = v.montantXof > 0 ? `Un règlement de ${argent(v.montantXof)}` : 'Un règlement';
    return `${somme} est arrivé${v.heure ? ` à ${v.heure}` : ''} pendant que vous encaissiez : rien n’a été encaissé ici. Rouvrez la vente pour voir ce qui reste.`;
  }
  if (v.k === 'inconnu') {
    return 'Hors ligne : encaissé sans avoir pu relire au serveur qu’elle n’avait pas déjà réglé.';
  }
  return null;
}

/** FedaPay confirme une demande partie AVANT que la vente se ferme (3 décembre
    2026, revue du lot) : l'argent est pris, la vente s'écrit, et « Encaissé »
    dit le double règlement au lieu de le taire. `null` : la vente n'était
    pas fermée. */
export function ditLeDoubleReglement(v: VerdictDeLaVente): string | null {
  if (!laVenteEstFermee(v)) return null;
  const heure = v.k === 'deja-reglee' || v.k === 'versement' ? v.heure : null;
  return `Un règlement était arrivé${heure ? ` à ${heure}` : ''} pendant la vente, et FedaPay a encaissé aussi : elle a peut-être payé deux fois. Dites-le à la direction.`;
}
