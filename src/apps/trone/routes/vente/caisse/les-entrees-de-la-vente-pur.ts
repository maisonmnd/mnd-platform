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
  /** L'argent est déjà dans MTN Collection et rien ne le porte : la fenêtre,
      où la direction le rapproche (la caisse MTN Collection choisie à la
      main), jusqu'à un moyen « MTN Collection, déjà reçu » dans la vente. */
  | { vers: 'fenetre'; rdvId: string }
  /** Rien de reçu et un reste dû : la vente. */
  | { vers: 'vente'; rdvId: string }
  /** Ce qui est reçu se lit sur la pièce. */
  | { vers: 'facture'; pieceId: string }
  | { vers: 'rien'; dit: string };

export function ouMeneLaCollecte(
  c: { rdv_id?: string | null; etat: string; a_rapprocher?: string | null },
  o: { rdvExiste: boolean; resteXof: number; pieceId?: string },
): OuMeneLaCollecte {
  const rdvId = (c.rdv_id ?? '').trim();
  if (!rdvId) return { vers: 'rien', dit: 'Ce règlement MTN ne nomme aucun rendez-vous.' };
  if (!o.rdvExiste) return { vers: 'rien', dit: 'Ce rendez-vous n’est pas encore sur ce poste : rouvrez dans un instant.' };
  if (c.etat === 'recu' && c.a_rapprocher) return { vers: 'fenetre', rdvId };
  if (c.etat !== 'recu' && Math.round(o.resteXof) > 0) return { vers: 'vente', rdvId };
  if (o.pieceId) return { vers: 'facture', pieceId: o.pieceId };
  if (c.etat === 'recu') return { vers: 'rien', dit: 'Le paiement MTN se pose sur la pièce de la séance : rouvrez dans un instant.' };
  return { vers: 'rien', dit: 'Ce rendez-vous ne doit plus rien.' };
}
