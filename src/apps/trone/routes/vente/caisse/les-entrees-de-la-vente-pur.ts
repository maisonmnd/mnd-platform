/* ══ LES ENTRÉES OUVRENT LA VENTE — les Portes du paiement, V6 ═════════════
   15 décembre 2026. Plan V6 (D5, M04, M05, M11) et sa critique (5.1, 5.2).
   Chaque « Encaisser » d'un rendez-vous mène à la vente de la Caisse
   (`adresseDeLaVente`), avec son retour : la vente dit « Retour au
   Calendrier », « Retour à sa fiche »… et y ramène, après « Encaissé » comme
   en quittant (M04, M05). La fenêtre « Encaisser le rituel » reste dans le
   code (V7 la retirera) et ne garde que ce que la vente ne sait pas faire.

   CE FICHIER DÉCIDE, SANS MAGASIN NI ÉCRAN : les retours que les écrans
   passent, et les deux entrées qui ne vont PAS toujours à la vente :
   · une ligne des Encaissements ouvre la PIÈCE, pour voir et corriger
     (critique 5.1) ; un rituel réglé sans pièce reçoit d'abord la sienne ;
     sinon la fiche du rendez-vous ;
   · une collecte MTN « à rapprocher » garde la fenêtre : l'argent est déjà
     dans MTN Collection, la vente le compterait une seconde fois, dans la
     caisse MTN MoMoPay (critique 5.2).
   `scripts/verifie-les-entrees-de-la-vente` l'éprouve. */

/** LE RETOUR DU CALENDRIER : son jour, et sa vue quand ce n'est pas la vue
    jour (plan V6, risque 2 : revenir ne perd plus la semaine). */
export function retourDuCalendrier(jour: string, vue: 'jour' | 'semaine' | 'mois'): string {
  return `/calendrier?jour=${encodeURIComponent(jour)}${vue === 'jour' ? '' : `&vue=${vue}`}`;
}

/** LE RETOUR À SA FICHE : la section Compte ouverte (plan V6, risque 2). */
export function retourALaFiche(clientId: string): string {
  return `/customers?id=${encodeURIComponent(clientId)}&focus=compte`;
}

/** La vue du Calendrier que l'adresse demande (`&vue=`), sinon la vue jour. */
export function vueDemandee(v: string | null | undefined): 'jour' | 'semaine' | 'mois' {
  return v === 'semaine' || v === 'mois' ? v : 'jour';
}

/* ── LES ENCAISSEMENTS (critique 5.1) ──────────────────────────────────── */

export type OuMeneLaLigne =
  /** La pièce, pour voir et corriger ses versements (Factures). */
  | { vers: 'facture'; pieceId: string }
  /** Un rituel réglé qui n'a pas de pièce : on l'émet d'abord, puis Factures. */
  | { vers: 'emettre-puis-facture'; rdvId: string }
  /** La fiche du rendez-vous (rien de réglé, pas de pièce). */
  | { vers: 'rdv'; rdvId: string }
  /** Un rendez-vous que ce poste n'a pas : le Carnet. */
  | { vers: 'carnet' }
  | { vers: 'rien' };

/** OÙ MÈNE UNE LIGNE DES ENCAISSEMENTS : JAMAIS vers `/factures?id=` sans une
    pièce que ce poste porte ; jamais vers la vente (on y corrige, on n'y
    encaisse pas). */
export function ouMeneLaLigne(
  r: { apptId?: string; invoiceId?: string },
  o: {
    pieceExiste: (id: string) => boolean;
    rdvExiste: (id: string) => boolean;
    /** La pièce qui porte ce rendez-vous (`pieceDuRendezVous`), si ce poste l'a. */
    pieceDuRdv: (rdvId: string) => string | undefined;
    /** Ce que le carnet du rendez-vous a reçu (`apptPaidXof`). */
    payeXof: (rdvId: string) => number;
  },
): OuMeneLaLigne {
  if (r.invoiceId && o.pieceExiste(r.invoiceId)) return { vers: 'facture', pieceId: r.invoiceId };
  if (r.apptId && o.rdvExiste(r.apptId)) {
    const p = o.pieceDuRdv(r.apptId);
    if (p && o.pieceExiste(p)) return { vers: 'facture', pieceId: p };
    if (Math.round(o.payeXof(r.apptId)) > 0) return { vers: 'emettre-puis-facture', rdvId: r.apptId };
    return { vers: 'rdv', rdvId: r.apptId };
  }
  if (r.apptId) return { vers: 'carnet' };
  return { vers: 'rien' };
}

/* ── LES COLLECTES MTN (critique 5.2) ──────────────────────────────────── */

export type OuMeneLaCollecte =
  /** L'argent est sur le compte MTN et rien ne le porte (« à rapprocher ») :
      la vente, où la direction le pose sur la pièce, moyen fixe « MTN
      Collection, déjà reçu » (`&collecte=<référence>`, Portes V7 ; la
      fenêtre où elle le faisait à la main est retirée). */
  | { vers: 'rapprocher'; rdvId: string; reference: string }
  /** Rien de reçu et un reste dû : la vente. */
  | { vers: 'vente'; rdvId: string }
  /** Ce qui est reçu se lit sur la pièce. */
  | { vers: 'facture'; pieceId: string }
  | { vers: 'rien'; dit: string };

export function ouMeneLaCollecte(
  c: { reference?: string; rdv_id?: string | null; etat: string; a_rapprocher?: string | null },
  /** `rapprocheeSur` : la pièce qui porte déjà son versement `mtn-<référence>` (V7 : rapprochée par la direction). */
  o: { rdvExiste: boolean; resteXof: number; pieceId?: string; rapprocheeSur?: string },
): OuMeneLaCollecte {
  const rdvId = (c.rdv_id ?? '').trim();
  if (!rdvId) return { vers: 'rien', dit: 'Ce règlement MTN ne nomme aucun rendez-vous.' };
  if (!o.rdvExiste) return { vers: 'rien', dit: 'Ce rendez-vous n’est pas encore sur ce poste : rouvrez dans un instant.' };
  /* DÉJÀ RAPPROCHÉE (V7) : son versement est sur une pièce ; on la montre, rien ne se pose deux fois. */
  if (o.rapprocheeSur) return { vers: 'facture', pieceId: o.rapprocheeSur };
  if (c.etat === 'recu' && c.a_rapprocher) return { vers: 'rapprocher', rdvId, reference: String(c.reference ?? '').trim().toLowerCase() };
  if (c.etat !== 'recu' && Math.round(o.resteXof) > 0) return { vers: 'vente', rdvId };
  if (o.pieceId) return { vers: 'facture', pieceId: o.pieceId };
  if (c.etat === 'recu') return { vers: 'rien', dit: 'Le paiement MTN se pose sur la pièce de la séance : rouvrez dans un instant.' };
  return { vers: 'rien', dit: 'Ce rendez-vous ne doit plus rien.' };
}

/* ══ LA CONTRE-RELECTURE DU 15 DÉCEMBRE 2026 (V6) ══════════════════════════ */

/* ── EFFACER UN ENCAISSEMENT : LE SOUVERAIN SEUL (constat 1) ──────────────
   « Annuler l'encaissement » et la suppression d'un rendez-vous encaissé
   effacent ses pièces payées. La base les réserve au souverain (0156,
   `garde_des_pieces_payees`) : ouvert au gérant, la pièce serait refusée mais
   le rendez-vous, les pourboires et l'avoir changeraient quand même. L'ouvrir
   au gérant serait une migration, à décider avec la directrice. */
export const peutEffacerUnEncaissement = (role: string | undefined): boolean => role === 'souverain';

/** UN ARGENT REÇU EN LIGNE (constat 8) : MTN ou KkiaPay, posé par le serveur
    (`mtn-…`, `kkia-…`, `reg-…`, ou une trace en ligne sur la pièce). Il ne
    s'efface pas en réécrivant la pièce : `retire_le_versement` (0282) le
    retire, avec un motif, depuis les Encaissements. */
export function porteUnArgentEnLigne(
  pieces: readonly { reglementsEnLigne?: readonly unknown[] | null; payments?: readonly { id?: string }[] | null }[],
  versementsDuRdv: readonly { id?: string }[] = [],
): boolean {
  const enLigne = (id?: string) => /^(?:kkia|mtn|reg)-/.test(String(id ?? ''));
  return pieces.some((p) => (p.reglementsEnLigne?.length ?? 0) > 0 || (p.payments ?? []).some((v) => enLigne(v.id)))
    || versementsDuRdv.some((v) => enLigne(v.id));
}
export const DIT_DE_L_ARGENT_EN_LIGNE = 'Il porte un paiement reçu en ligne (MTN ou KkiaPay) : il ne s’annule pas d’ici. Retirez d’abord ce versement dans Encaissements, « Supprimer », avec un motif.';

/** « ANNULER L'ENCAISSEMENT » DANS LA FICHE DU RENDEZ-VOUS : caché à qui
    n'est pas le souverain et sur un rendez-vous qui n'a rien reçu ; refusé,
    avec sa phrase, sur un argent reçu en ligne. */
export type AnnulerLEncaissement = { geste: 'cache' } | { geste: 'offert' } | { geste: 'en-ligne'; dit: string };
export function annulerLEncaissement(o: { role: string | undefined; payeXof: number; enLigne: boolean }): AnnulerLEncaissement {
  if (!peutEffacerUnEncaissement(o.role) || Math.round(Number(o.payeXof) || 0) <= 0) return { geste: 'cache' };
  if (o.enLigne) return { geste: 'en-ligne', dit: DIT_DE_L_ARGENT_EN_LIGNE };
  return { geste: 'offert' };
}

/* ── LES ESPÈCES D'UN TPE (constats 3 et 4) ─────────────────────────────── */

/** L'IDENTIFIANT DE LA PART EN ESPÈCES, tiré de la déclaration : rejouée, la
    vente ne pose jamais une seconde part ; l'adresse refuse une déclaration
    dont une pièce porte déjà ce versement. */
export const partDesEspeces = (ligneId: string): string => `esp-${ligneId}`;

/** LA DÉCLARATION SE POSE, OU LA VENTE DIT POURQUOI NON (constat 4) : au
    montant déclaré, jamais ramenée en silence ; au-delà de ce qui reste dû,
    rien n'est posé et l'écart se règle avec la directrice. */
export function lesEspecesSePosent(declareXof: number, resteXof: number, argent: (n: number) => string): { pose: number } | { refus: string } {
  const d = Math.max(0, Math.round(Number(declareXof) || 0));
  const r = Math.max(0, Math.round(Number(resteXof) || 0));
  if (d <= 0) return { refus: 'La déclaration ne porte aucun montant : rien n’est posé.' };
  if (r <= 0) return { refus: `${argent(d)} déclarés, rien ne reste à encaisser sur ce rituel : réglez l’écart avec la directrice. Rien n’est posé.` };
  if (d > r) return { refus: `${argent(d)} déclarés, ${argent(r)} dus : réglez l’écart avec la directrice. Rien n’est posé.` };
  return { pose: d };
}

/** CE QU'UNE DÉCLARATION À REMETTRE OFFRE AU TPE DE POCHE (constat 3) :
    « Encaisser » ; ou, quand une pièce porte déjà sa part (une vente déjà
    écrite, la déclaration restée « à remettre ») ou que le rituel ne doit
    plus rien, « Marquer reçue », sans rien écrire d'autre. */
export function ceQueLaDeclarationOffre(o: { partPosee: boolean; resteXof: number | null }): 'encaisser' | 'marquer-recue' {
  return o.partPosee || (o.resteXof !== null && Math.round(o.resteXof) <= 0) ? 'marquer-recue' : 'encaisser';
}

/* ── LA CAPTURE N'EST « INSCRITE » QUE SI SON ARGENT EST ÉCRIT (constat 11) ──
   Un versement neuf sur la pièce (absent quand la capture a été posée), de
   l'argent (ni avoir ni acompte), au moyen lu quand on l'a lu. */
export function laCaptureEstEcrite(o: { versements: readonly { id: string; method?: string; amountXof?: number }[]; connus: ReadonlySet<string>; methode?: string }): boolean {
  return o.versements.some((v) => !o.connus.has(v.id) && Math.round(Number(v.amountXof) || 0) > 0
    && v.method !== 'Avoir' && v.method !== 'Acompte' && (!o.methode || v.method === o.methode));
}
