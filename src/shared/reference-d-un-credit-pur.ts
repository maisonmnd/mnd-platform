/* ══ LA RÉFÉRENCE D'UN CRÉDIT — 17 décembre 2026 (Portes du paiement, vague C)
   Depuis V5, la vente de la Caisse encaisse une échéance de formule, une
   carte cadeau, un avoir à verser : aucune pièce à eux. « Elle l'a déjà
   envoyé » (MTN noté), « KkiaPay, déjà reçu » et le TPE KkiaPay y étaient
   masqués, faute d'un endroit où garder la référence : un même transfert
   aurait pu régler une carte, puis un rituel.

   LA RÈGLE, ICI (sans magasin ni écran) :
   · LE PORTEUR du crédit (`porteurDuCredit`) : le contrat (l'échéance, la
     RPC 0148 écrit son versement sous l'identifiant du geste), la carte (son
     crédit `cre-<carte>`, `idDuCredit`), le dépôt (l'identifiant du geste,
     sur le compte crédité). C'est par lui que le serveur juge « écrite »
     (`reference_ecrite_selon_le_porteur`, 0299).
   · LA RÉFÉRENCE EST EXIGÉE (`avantDeReserverLeCredit`) : pour une pièce, un
     MTN noté sans référence passe au mot et se pointe le soir ; pour un
     crédit, jamais. Rien ne le relirait au soir (ni pièce, ni versement à
     pointer), et la référence n'est gardée qu'au serveur : hors ligne, ou
     avant 0299, la vente refuse en clair, et propose les autres moyens.
   · LA RÉPONSE DU SERVEUR, lue sans confiance (`verdictDuCredit`), et dite
     en clair (`ditLeRefusDuCredit`) : déjà prise, et PAR QUOI quand on le
     sait (la facture, une échéance de formule, une carte cadeau, un avoir
     versé) ; en cours ; un paiement KkiaPay en ligne ; un « Payer par MTN ».
   · LA TRACE ÉCRITE (`traceDuCredit`) : celle d'un MTN noté réservé
     (`aPointer: false`), ou celle de KkiaPay telle que le bloc l'a prouvée.

   L'appel est dans `reference-d-un-credit.ts`. Le banc :
   scripts/verifie-la-reference-d-un-credit.mjs. */
import { idDuCredit } from './cartes-cadeaux-pur';
import { normaliseLaReference, referencePlausible, traceMomoAEcrire } from './reference-mtn-pur';
import { normaliseLaReferenceKkiapay, referenceKkiapayPlausible } from './tpe-kkiapay-pur';
import { traceAEcrire, type TraceDuMoyen } from './trace-du-moyen-pur';

export type Fournisseur = 'mtn' | 'kkiapay';
export type Porteur = 'piece' | 'contrat' | 'carte' | 'depot';
export type PorteurDuCredit = { porteur: Exclude<Porteur, 'piece'>; porteurId: string; versementId: string };

/** LE PORTEUR D'UN CRÉDIT DE LA VENTE, ou null quand il manque de quoi le
    nommer (la vente n'écrit alors rien). */
export function porteurDuCredit(
  g: { genre: 'echeance'; subId: string } | { genre: 'carte'; carteId: string | null } | { genre: 'verser-avoir' },
  o: { idDuGeste: string; compte?: { type: string; id: string } | null },
): PorteurDuCredit | null {
  const geste = String(o.idDuGeste ?? '').trim();
  if (!geste) return null;
  if (g.genre === 'echeance') return g.subId ? { porteur: 'contrat', porteurId: g.subId, versementId: geste } : null;
  /* La carte neuve naît sous l'identifiant du geste ; son crédit est `cre-<carte>`. */
  if (g.genre === 'carte') { const c = g.carteId ?? geste; return { porteur: 'carte', porteurId: c, versementId: idDuCredit(c) }; }
  return o.compte?.id ? { porteur: 'depot', porteurId: `${o.compte.type}:${o.compte.id}`, versementId: geste } : null;
}

/** Le fournisseur d'une famille de trace : MTN noté, ou KkiaPay (reçu ou TPE). */
export const fournisseurDe = (famille: string | null | undefined): Fournisseur | null =>
  famille === 'momo' ? 'mtn' : famille === 'kkiapay' ? 'kkiapay' : null;

/** LA RÉFÉRENCE NORMALISÉE, comme le serveur la garde. */
export const referenceGardee = (f: Fournisseur, ref: unknown): string =>
  (f === 'mtn' ? normaliseLaReference(ref) : normaliseLaReferenceKkiapay(ref));
export const referenceLisible = (f: Fournisseur, ref: unknown): boolean =>
  (f === 'mtn' ? referencePlausible(ref) : referenceKkiapayPlausible(ref));

/** LA TRACE SUFFIT-ELLE, POUR UN CRÉDIT ? Le MTN noté : une référence lisible,
    pas déjà refusée (le mot seul ne suffit pas). KkiaPay : la règle du bloc
    (`traceSuffit`), que la Caisse applique déjà. */
export function laReferenceDuCreditSuffit(f: Fournisseur, t: TraceDuMoyen | undefined): boolean {
  if (f === 'mtn') return !!t?.momo && referencePlausible(t.momo.ref) && !t.momo.refusee;
  return referenceKkiapayPlausible(t?.kkiapay?.ref);
}

/** Ce que l'écran dit quand la référence manque. */
export const REFERENCE_EXIGEE: Record<Fournisseur, string> = {
  mtn: 'Pour une échéance, une carte cadeau ou un avoir, la référence MTN de l’envoi est exigée (lue sur la capture, ou tapée) : un mot ne suffit pas, rien ne la pointerait le soir.',
  kkiapay: 'Pour une échéance, une carte cadeau ou un avoir, choisissez son paiement KkiaPay, ou tapez la référence du reçu.',
};

export type IssueAvantLeCredit =
  | { k: 'refus'; message: string }
  | { k: 'reserver'; fournisseur: Fournisseur; ref: string; lue: 'capture' | 'tapee' | 'recu' };

/** AVANT DE RÉSERVER : la référence, lue ; hors ligne, rien ne se garde. */
export function avantDeReserverLeCredit(f: Fournisseur, t: TraceDuMoyen | undefined, o: { horsLigne: boolean }): IssueAvantLeCredit {
  if (f === 'mtn') {
    const m = t?.momo;
    if (!m || !referencePlausible(m.ref)) return { k: 'refus', message: REFERENCE_EXIGEE.mtn };
    if (m.refusee) return { k: 'refus', message: ditLeRefusDuCredit({ ok: false, raison: m.refusee === 'collecte' ? 'collecte' : 'prise' }, 'mtn') };
    if (o.horsLigne) return { k: 'refus', message: ditLeRefusDuCredit({ ok: false, raison: 'hors-ligne' }, 'mtn') };
    return { k: 'reserver', fournisseur: 'mtn', ref: normaliseLaReference(m.ref), lue: m.lue === 'capture' ? 'capture' : 'tapee' };
  }
  const k = t?.kkiapay;
  if (!k || !referenceKkiapayPlausible(k.ref)) return { k: 'refus', message: REFERENCE_EXIGEE.kkiapay };
  if (o.horsLigne) return { k: 'refus', message: ditLeRefusDuCredit({ ok: false, raison: 'hors-ligne' }, 'kkiapay') };
  return { k: 'reserver', fournisseur: 'kkiapay', ref: normaliseLaReferenceKkiapay(k.ref), lue: k.choisi ? 'recu' : 'tapee' };
}

/* ── LA RÉPONSE DU SERVEUR ─────────────────────────────────────────────── */

export type RaisonDuCredit =
  | 'prise' | 'collecte' | 'en_ligne' | 'illisible' | 'sans_versement' | 'sans_piece' | 'sans_porteur' | 'porteur' | 'fournisseur'
  | 'equipe' | 'versement_ecrit' | 'pas_a_vous' | 'sans_qui';
const RAISONS: readonly RaisonDuCredit[] = ['prise', 'collecte', 'en_ligne', 'illisible', 'sans_versement', 'sans_piece', 'sans_porteur', 'porteur', 'fournisseur', 'equipe', 'versement_ecrit', 'pas_a_vous', 'sans_qui'];
const PORTEURS: readonly Porteur[] = ['piece', 'contrat', 'carte', 'depot'];

export type VerdictDuCredit =
  | { ok: true; deja: boolean; ref: string; reprisDe?: string }
  | { ok: false; raison: RaisonDuCredit; pieceId?: string; versementId?: string; porteur?: Porteur; porteurId?: string; cible?: string; enCours?: boolean };
/** Ce que l'appel rend : le verdict, ou ce qui l'a empêché. */
export type IssueDuCredit =
  | VerdictDuCredit
  | { ok: false; raison: 'hors-ligne' }
  /** 0299 n'est pas encore passée. */
  | { ok: false; raison: 'absente' }
  | { ok: false; raison: 'serveur'; erreur?: string; delai?: true };

const texte = (x: unknown): string | undefined => (typeof x === 'string' && x ? x : undefined);

/** La réponse de `reserve_la_reference_d_un_credit` / `libere_…`, lue sans
    confiance : un objet illisible est un refus « illisible ». */
export function verdictDuCredit(data: unknown): VerdictDuCredit {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (d.ok === true) return { ok: true, deja: d.deja === true, ref: String(d.ref ?? ''), ...(texte(d.reprisDe) ? { reprisDe: d.reprisDe as string } : {}) };
  const raison = RAISONS.includes(d.raison as RaisonDuCredit) ? (d.raison as RaisonDuCredit) : 'illisible';
  return {
    ok: false, raison,
    ...(texte(d.pieceId) ? { pieceId: d.pieceId as string } : {}),
    ...(texte(d.versementId) ? { versementId: d.versementId as string } : {}),
    ...(PORTEURS.includes(d.porteur as Porteur) ? { porteur: d.porteur as Porteur } : {}),
    ...(texte(d.porteurId) ? { porteurId: d.porteurId as string } : {}),
    ...(texte(d.cible) ? { cible: d.cible as string } : {}),
    ...(raison === 'prise' && d.enCours === true ? { enCours: true } : {}),
  };
}

/** Le serveur a peut-être réservé : réservée, ou sans réponse à temps. Elle
    se rend si la vente est abandonnée. */
export const peutEtreReserveeAuCredit = (v: IssueDuCredit): boolean => v.ok || (v.raison === 'serveur' && 'delai' in v && v.delai === true);

/** QUI TIENT LA RÉFÉRENCE, en clair : la pièce (nommée par l'écran s'il la
    connaît), ou le crédit qui la porte. */
export function quiLaTient(v: { pieceId?: string; porteur?: Porteur }, nomDeLaPiece?: (id: string) => string | undefined): string | undefined {
  if (v.pieceId) return nomDeLaPiece?.(v.pieceId) ?? 'une autre pièce';
  switch (v.porteur) {
    case 'contrat': return 'une échéance de formule';
    case 'carte': return 'une carte cadeau';
    case 'depot': return 'un avoir versé';
    default: return undefined;
  }
}

/** CE QUE L'ÉCRAN DIT D'UN REFUS, pour un crédit. */
export function ditLeRefusDuCredit(v: Exclude<IssueDuCredit, { ok: true }> | { ok: false; raison: RaisonDuCredit | 'hors-ligne' | 'absente' | 'serveur'; pieceId?: string; porteur?: Porteur; enCours?: boolean }, f: Fournisseur, nomDeLaPiece?: (id: string) => string | undefined): string {
  const nom = f === 'mtn' ? 'référence MTN' : 'référence KkiaPay';
  const qui = quiLaTient(v as { pieceId?: string; porteur?: Porteur }, nomDeLaPiece);
  const sur = qui ? ` (${qui})` : '';
  switch (v.raison) {
    case 'prise': return 'enCours' in v && v.enCours
      ? `Cette ${nom} est réservée pour un encaissement pas encore écrit${sur}. Si c’est le vôtre et qu’il a échoué, quittez la vente pour la rendre ; sinon, vérifiez la référence.`
      : `Cette ${nom} est déjà encaissée${sur} : un même paiement ne règle qu’une chose.`;
    case 'collecte': return `Cette référence MTN est celle d’un règlement « Payer par MTN » déjà posé${sur} : il ne se note pas une seconde fois.`;
    case 'en_ligne': return 'Cette référence est un paiement KkiaPay en ligne (un acompte, une formule, une carte cadeau…) : il est déjà compté ailleurs.';
    case 'illisible': return f === 'mtn'
      ? 'Cette référence ne ressemble pas à une référence MTN : six lettres ou chiffres au moins, dont un chiffre.'
      : 'Une référence KkiaPay : lettres et chiffres, six au moins.';
    case 'hors-ligne': return `Hors ligne, la ${nom} ne peut pas être gardée par le serveur : encaissez par un autre moyen (espèces, chèque…), ou attendez le réseau.`;
    case 'absente': return `Le serveur ne garde pas encore la ${nom} d’une échéance, d’une carte ou d’un avoir : encaissez par un autre moyen.`;
    case 'serveur': return `Le serveur n’a pas pu garder la ${nom} : réessayez, ou encaissez par un autre moyen.`;
    case 'pas_a_vous': return `Cette ${nom} a été réservée par une autre personne pour ce versement : seule elle, ou la direction, peut la changer.`;
    case 'versement_ecrit': return `Ce versement est déjà écrit : sa ${nom} reste prise.`;
    case 'equipe': return `Seule l’équipe de la Maison peut garder une ${nom}.`;
    case 'sans_qui': return `La ${nom} n’a pas pu être gardée : la déclaration ne dit pas qui a encaissé.`;
    default: return `La ${nom} n’a pas pu être gardée : le versement n’est pas encore prêt.`;
  }
}

/** APRÈS LA RÉSERVATION : la trace à écrire, ou le refus en clair. Jamais le
    mot seul : sans réponse du serveur, rien ne s'écrit. */
export function apresLaReservationDuCredit(
  f: Fournisseur, t: TraceDuMoyen | undefined, v: IssueDuCredit, nomDeLaPiece?: (id: string) => string | undefined,
): { k: 'ecrire'; trace: TraceDuMoyen } | { k: 'refus'; message: string } {
  if (!v.ok) return { k: 'refus', message: ditLeRefusDuCredit(v, f, nomDeLaPiece) };
  const trace = traceDuCredit(f, t);
  return trace ? { k: 'ecrire', trace } : { k: 'refus', message: REFERENCE_EXIGEE[f] };
}

/** LA TRACE DU CRÉDIT, telle qu'elle s'écrit : le MTN noté réservé
    (`aPointer: false`), ou la trace KkiaPay du bloc. */
export function traceDuCredit(f: Fournisseur, t: TraceDuMoyen | undefined): TraceDuMoyen | undefined {
  if (f === 'mtn') {
    const m = t?.momo ? traceMomoAEcrire({ ref: t.momo.ref, reservee: true, lue: t.momo.lue, mot: t.momo.mot }) : null;
    return m && !m.aPointer ? { momo: m } : undefined;
  }
  const k = traceAEcrire('kkiapay', t);
  return k?.kkiapay ? k : undefined;
}
