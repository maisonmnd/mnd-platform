/* ══ CE QUE SAVAIT LA FENÊTRE — les Portes du paiement, V7 (15 décembre 2026) ══
   La fenêtre « Encaisser le rituel » (`PayAppointmentModal`) quitte le Trône :
   une seule fenêtre encaisse, la vente de la Caisse (D5). Ce qu'elle savait
   faire et que la vente ne savait pas encore vit ici, sans magasin ni écran
   (`scripts/verifie-ce-que-savait-la-fenetre` l'éprouve) :
   · LE RITUEL OFFERT (`offertPar`) : la pièce va à celle qui offre, la soignée
     en mention (`forClientId`) ; le reçu à la payeuse (la règle de V4) ;
   · LE FORFAIT QUI A BOUGÉ : la composition a changé depuis qu'il a été
     consenti. Le total promis tient ; « Reporter le même taux » le recalcule
     sur le prix d'aujourd'hui. L'encaissement écrit le forfait sur le
     rendez-vous, son prix plein d'aujourd'hui en base, comme la fenêtre ;
   · UNE COLLECTE MTN « À RAPPROCHER » : l'argent est sur le compte MTN, aucun
     tiroir ne le porte. La direction le pose sur la pièce du rendez-vous, dans
     la caisse « MTN Collection », sous l'identifiant que le serveur lui aurait
     donné (`mtn-<référence>`) : rien ne se pose deux fois, et le Trône lit
     désormais cette collecte comme rapprochée (la table `collectes_mtn` ne
     s'écrit que par le serveur, 0200).
   La Gamme réglée par un autre moyen n'a pas de règle à elle : la vente le
   fait par ses parts (V1), chacune avec sa caisse et sa trace. */
import {
  depenseDesFraisMtn, entreeDesFraisGardes, fraisALaChargeDeLaMaison, fraisDeMtn, fraisMtnGardes, tauxMtnDesReglages,
} from '../../../../../shared/collecte-mtn-pur';

/** QUI PAIE LE RITUEL DE CETTE VENTE : celle qui l'offre (`offertPar`), le geste
    posé sur CE rendez-vous ; sinon le payeur du compte (le parent payeur d'un
    foyer) ; sinon la cliente. Le même juge que la fenêtre (actions.tsx, « QUI
    EST FACTURÉ ») et que `apptPayeurId`. */
export function payeuseDuRituel(o: { offertPar?: string | null; payeurDuCompte?: string | null; cliente?: string | null }): string {
  const offert = String(o.offertPar ?? '').trim();
  if (offert) return offert;
  return String(o.payeurDuCompte ?? '').trim() || String(o.cliente ?? '').trim();
}

/** À QUI PART LE REÇU (la règle de V4, décision du 14 décembre 2026, constat
    5) : la pièce porte le nom de la payeuse, le papier part sur SON téléphone ;
    sans numéro sur sa fiche (ou sans sa fiche sur le poste), la soignée. */
export function destinataireDuRecu<C extends { id: string; phone?: string | null }>(payeuse: C | undefined, soignee: C | undefined): C | undefined {
  return payeuse && payeuse.phone?.trim() ? payeuse : soignee;
}

/** LE FORFAIT QUI A BOUGÉ (la bande de la fenêtre) : il portait sur `baseXof`,
    le rituel en vaut `brutXof` aujourd'hui. Le total promis (`promisXof`)
    tient ; reporter le même taux donne `reporteXof`. Un Moment payé en
    plusieurs venues n'a pas « bougé » : sa part vaut son tiers par
    construction (`forfaitDuTiers`). */
export type ForfaitQuiABouge = { nom: string; baseXof: number; brutXof: number; promisXof: number; tauxPct: number; reporteXof: number };
export function leForfaitABouge(
  a: { forfait?: { nom?: string; totalXof: number; baseXof: number } | null; momentEnTrois?: unknown },
  brutXof: number,
): ForfaitQuiABouge | null {
  const f = a.forfait;
  if (!f || a.momentEnTrois) return null;
  const base = Math.round(Number(f.baseXof) || 0);
  const brut = Math.round(Number(brutXof) || 0);
  if (base === brut) return null;
  const promis = Math.max(0, Math.round(Number(f.totalXof) || 0));
  /* Le taux de `forfaitTauxPct` (_shared) : ce que le total retire au prix plein consenti. */
  const taux = base > 0 ? Math.max(0, (1 - promis / base) * 100) : 0;
  return { nom: f.nom?.trim() || 'Forfait', baseXof: base, brutXof: brut, promisXof: promis, tauxPct: taux, reporteXof: Math.max(0, Math.round(brut * (1 - taux / 100))) };
}
/** Le taux dit à l'écran, au dixième. */
export const tauxDuForfaitDit = (pct: number): string => String(Math.round(pct * 10) / 10).replace('.', ',');

/** LE FORFAIT QUE L'ENCAISSEMENT ÉCRIT SUR LE RENDEZ-VOUS (la fenêtre, « LE
    FORFAIT S'INSCRIT SUR LE RITUEL ») : le total choisi (promis, ou reporté),
    le prix plein d'aujourd'hui en base (c'est contre lui que la Maison vient
    de consentir ce total) ; la date de pose ne change que si le total change.
    Le forfait commande le net : les mains, les primes, les commissions et le
    Bilan le suivent. */
export function leForfaitEcrit<F extends { nom?: string; totalXof: number; baseXof: number; poseAt?: string }>(
  f: F,
  o: { brutXof: number; totalXof: number; aujourdhui: string },
): { nom?: string; totalXof: number; baseXof: number; poseAt: string } {
  const total = Math.max(0, Math.round(Number(o.totalXof) || 0));
  const nom = f.nom?.trim();
  const poseAt = (Math.round(Number(f.totalXof) || 0) === total ? f.poseAt : undefined) || o.aujourdhui;
  return { ...(nom ? { nom } : {}), totalXof: total, baseXof: Math.max(0, Math.round(Number(o.brutXof) || 0)), poseAt };
}

/* ── LA COLLECTE MTN À RAPPROCHER ─────────────────────────────────────────── */

/** Le nom de la caisse et du moyen d'un règlement par MTN (collecte-mtn-pur). */
export const MTN_COLLECTION = 'MTN Collection';
/** L'identifiant du versement d'une collecte : celui que le serveur pose (`idDuVersementMtn`). */
export const idDeLaCollecte = (reference: string): string => `mtn-${String(reference).trim().toLowerCase()}`;

/** Ce que la vente reçoit d'une collecte à rapprocher. `montantXof` : ce que la
    pièce peut recevoir pour le rituel (le reste que la demande disait), SANS
    les frais ajoutés pour elle (1,6 %) ni le merci, qui se pose à part en
    pourboire. `fraisMtnXof` (ceux que MTN a retenus, `frais_xof`) et
    `fraisAjoutesXof` (les 1,6 % payés par la cliente) : de quoi écrire ses
    frais au rapprochement (contre-relecture V7, A4). */
export type CollecteDeLaVente = { reference: string; montantXof: number; pourboireXof: number; raison: string; fraisMtnXof: number; fraisAjoutesXof: number };

/** Une collecte telle que l'adresse la lit (`collectes_mtn`, 0200, la direction seule). */
export type CollecteLue = {
  reference: string; rdv_id?: string | null; etat?: string; a_rapprocher?: string | null; pose_le?: string | null;
  montant_xof?: number | null; frais_ajoutes_xof?: number | null; pourboire_xof?: number | null; frais_xof?: number | null;
  /** Rapprochée, écrit par le serveur (collecte-mtn 2026-12-17-a, 0300, vague D). */
  rapprochee?: { pieceId?: string; ecartXof?: number } | null;
};

/** CE QUE LA COLLECTE APPORTE À LA PIÈCE (`montantPourLaPiece` du serveur, moins le merci). */
export function laCollecteDeLaVente(c: CollecteLue): CollecteDeLaVente {
  const n = (x: unknown) => Math.max(0, Math.round(Number(x) || 0));
  const pourLaPiece = Math.max(0, n(c.montant_xof) - n(c.frais_ajoutes_xof));
  const merci = Math.min(n(c.pourboire_xof), pourLaPiece);
  /* Les frais de MTN : ceux que le serveur a notés à la réception, sinon le taux de la Maison. */
  const fraisMtn = n(c.frais_xof) > 0 ? n(c.frais_xof) : fraisDeMtn(n(c.montant_xof));
  return {
    reference: String(c.reference).trim().toLowerCase(), montantXof: pourLaPiece - merci, pourboireXof: merci, raison: String(c.a_rapprocher ?? ''),
    fraisMtnXof: fraisMtn, fraisAjoutesXof: n(c.frais_ajoutes_xof),
  };
}

/** LES FRAIS D'UNE COLLECTE RAPPROCHÉE (contre-relecture V7, A4) : ceux que le
    serveur aurait écrits s'il l'avait posée (`collecte-mtn`, « POSÉ »), aux
    MÊMES identifiants (`exp-mtn-<référence>`, `hors-mtn-<référence>`) : un
    rejeu, ou le serveur après coup, ne les double jamais. La dépense : la part
    des frais de MTN que les 1,6 % ne couvrent pas ; l'entrée « Frais MTN
    gardés » : ce que les 1,6 % laissent après eux. Au jour du rapprochement,
    dans la caisse MTN Collection. */
export function lesFraisDeLaCollecte(c: Pick<CollecteDeLaVente, 'reference' | 'fraisMtnXof' | 'fraisAjoutesXof'>, o: { branchId: string; jour: string; reglages?: unknown }): {
  depense: ReturnType<typeof depenseDesFraisMtn> | null;
  entree: ReturnType<typeof entreeDesFraisGardes> | null;
} {
  const aSaCharge = fraisALaChargeDeLaMaison(c.fraisMtnXof, c.fraisAjoutesXof);
  const gardes = fraisMtnGardes(c.fraisMtnXof, c.fraisAjoutesXof);
  const taux = tauxMtnDesReglages(o.reglages ?? null);
  return {
    depense: aSaCharge > 0 && o.branchId ? depenseDesFraisMtn({ reference: c.reference, branchId: o.branchId, fraisXof: aSaCharge, jour: o.jour }) : null,
    entree: gardes > 0 && o.branchId ? entreeDesFraisGardes({ reference: c.reference, branchId: o.branchId, gardesXof: gardes, jour: o.jour, ajoutePct: taux.ajoutePct, retenuPct: taux.retenuPct }) : null,
  };
}

/** LA COLLECTE EST-ELLE DÉJÀ SUR UNE PIÈCE ? Son versement (`mtn-<référence>`)
    porté par une pièce du poste : posée par le serveur, ou rapprochée par la
    direction. Rend la pièce, et ce qu'elle en porte. */
export function laPieceDeLaCollecte<P extends { id: string; payments?: readonly { id: string; amountXof: number }[] | null }>(
  reference: string, pieces: readonly P[],
): { piece: P; montantXof: number } | null {
  const id = idDeLaCollecte(reference);
  for (const p of pieces) {
    const v = (p.payments ?? []).find((x) => x.id === id);
    if (v) return { piece: p, montantXof: Math.max(0, Math.round(Number(v.amountXof) || 0)) };
  }
  return null;
}

/** LA PART QUE LA DIRECTION POSE : au plus ce que la vente doit encore ; ce
    que la collecte porte de plus reste sur le compte MTN, et la vente le dit.
    Rien à poser (la séance ne doit plus rien) : la vente le dit, rien n'est posé. */
export function laCollecteSePose(
  c: CollecteDeLaVente, resteXof: number, argent: (n: number) => string,
): { pose: number; ecartXof: number; dit: string } | { refus: string } {
  const m = Math.max(0, Math.round(Number(c.montantXof) || 0));
  const r = Math.max(0, Math.round(Number(resteXof) || 0));
  if (m <= 0) return { refus: 'Ce règlement MTN ne porte rien pour la séance : rien n’est posé.' };
  if (r <= 0) return { refus: `${argent(m)} reçus par MTN, rien ne reste à encaisser sur ce rituel : versez-les en avoir sur son compte (Comptes), ou rendez-les. Rien n’est posé.` };
  const pose = Math.min(m, r);
  const ecart = m - pose;
  return {
    pose, ecartXof: ecart,
    dit: ecart > 0
      ? `${argent(m)} reçus par MTN, ${argent(r)} dus : ${argent(pose)} se posent sur la pièce, dans la caisse ${MTN_COLLECTION}. Les ${argent(ecart)} de plus restent sur le compte MTN : versez-les en avoir sur son compte (Comptes), ou rendez-les.`
      : `${argent(pose)} reçus par MTN se posent sur la pièce, dans la caisse ${MTN_COLLECTION}, sans frais.`,
  };
}

/** La note du versement rapproché : la référence de la collecte, et la main qui l'a rapproché. */
export const noteDeLaCollecte = (reference: string): string =>
  `Réglé par MTN, rapproché par la direction · référence ${String(reference).trim().toLowerCase()}`;

/** CE QUE LA PAGE MTN LIT D'UNE COLLECTE « À RAPPROCHER » : déjà sur une
    pièce (rapprochée), ou encore à rapprocher, et ce qu'il en reste. */
export function etatDuRapprochement(
  c: CollecteLue, pieces: readonly { id: string; number?: string; payments?: readonly { id: string; amountXof: number }[] | null }[],
): { rapprochee: false } | { rapprochee: true; pieceId: string; numero?: string; resteXof: number } {
  const lue = laPieceDeLaCollecte(c.reference, pieces);
  if (!lue) return { rapprochee: false };
  const attendu = laCollecteDeLaVente(c).montantXof;
  return { rapprochee: true, pieceId: lue.piece.id, ...(lue.piece.number ? { numero: lue.piece.number } : {}), resteXof: Math.max(0, attendu - lue.montantXof) };
}

/** LES COLLECTES TELLES QUE LE RAPPROCHEMENT MTN LES LIT (contre-relecture V7,
    A3) : le serveur n'efface jamais `a_rapprocher` ; une collecte que la
    direction a rapprochée (son versement `mtn-<référence>` sur une pièce du
    poste) se lit désormais réglée. Sans cela, la trésorerie l'expliquait
    encore « arrivée chez MTN, sur aucune pièce » alors que le tiroir la
    porte : un écart négatif que rien n'explique. */
export function lesCollectesDuRapprochement<C extends CollecteLue>(
  collectes: readonly C[], pieces: readonly { id: string; number?: string; payments?: readonly { id: string; amountXof: number }[] | null }[],
): C[] {
  /* Vague D : la marque du serveur (`rapprochee`) suffit, même quand la pièce
     n'est pas sur ce poste. */
  return collectes.map((c) => (c.a_rapprocher && (!!c.rapprochee || etatDuRapprochement(c, pieces).rapprochee) ? { ...c, a_rapprocher: null } : c));
}
