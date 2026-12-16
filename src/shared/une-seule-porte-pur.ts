/* ══ UNE SEULE PORTE POUR POSER L'ARGENT SUR UNE PIÈCE — 1er décembre 2026 ══

   L'audit du Trône (A6, « important »), validé par Yéman : sept chemins
   écrivaient un versement sur une facture. Le plus servi — le lien
   « Régler », Le Sceau, le TPE de poche, la fenêtre KkiaPay du Trône, tous
   par la fonction `regler-la-seance` — réécrivait la pièce entière, relue
   un instant plus tôt, sans regarder si elle avait bougé : un versement en
   espèces posé au comptoir dans cet intervalle pouvait disparaître. Et ce
   qui dépassait le reste devenait un pourboire, sans que personne le dise.

   LA PORTE VIT DANS LA BASE : `verse_sur_la_piece` (0266). Elle tient la
   pièce sous verrou, refuse un versement déjà posé (sa clé : l'identifiant
   du versement, qui porte celui de la transaction), relit le reste comme
   finance.ts le lit, pose ce qui est dû, garde le merci QUE LA CLIENTE A
   CHOISI sur sa page, et range ce qui dépasse « à rapprocher » sur la ligne
   de la transaction au registre `payments`. Jamais un pourboire deviné.

   CE FICHIER EST LE JUGE ÉCRIT EN CLAIR : la base le recopie en SQL
   (`partage_a_la_piece`, `reste_de_la_piece`), et le banc
   verifie-une-seule-porte rejoue les deux sur les mêmes cas, dans un
   Postgres en mémoire. Il dit aussi ce que le registre des encaissements
   lit d'une transaction « à rapprocher », et quelles transactions une pièce
   ou un rendez-vous portent déjà (une transaction ne se compte qu'une fois).

   Pur : aucun import. */

/** Pourquoi l'argent s'est partagé ainsi.
    `solde` : la pièce est réglée, le merci choisi gardé ;
    `partiel` : l'argent ne couvre pas le reste, tout va sur la pièce ;
    `trop_percu` : ce qui dépasse le reste et le merci choisi est à rapprocher ;
    `deja_reglee` : la pièce ne devait plus rien, tout est à rapprocher. */
export type RaisonDuPartage = 'solde' | 'partiel' | 'trop_percu' | 'deja_reglee';

export type PartageALaPiece = { versementXof: number; pourboireXof: number; aRapprocherXof: number; raison: RaisonDuPartage };

/** `n()` de regler-la-seance-pur : un nombre lisible, sinon zéro. */
const nombre = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** LE PARTAGE DE L'ARGENT REÇU, sous le verrou de la pièce. Le reste d'abord
    (un franc d'arrondi absorbé, la règle de `partageDuPaiement`), puis le
    merci, seulement celui qu'elle a choisi et seulement ce que l'argent
    couvre, puis le reste « à rapprocher ». Un argent qui ne couvre pas le
    reste va tout entier sur la pièce : un merci ne passe jamais avant ce
    qu'elle doit. */
export function partageALaPiece(o: { montantXof: unknown; resteXof: unknown; pourboireChoisiXof?: unknown }): PartageALaPiece {
  const montant = Math.max(0, Math.round(nombre(o.montantXof)));
  const reste = Math.max(0, Math.round(nombre(o.resteXof)));
  const choisi = Math.max(0, Math.round(nombre(o.pourboireChoisiXof)));
  if (reste <= 0) return { versementXof: 0, pourboireXof: 0, aRapprocherXof: montant, raison: 'deja_reglee' };
  if (montant + 1 < reste) return { versementXof: montant, pourboireXof: 0, aRapprocherXof: 0, raison: 'partiel' };
  const auDela = Math.max(0, montant - reste);
  const pourboire = Math.min(choisi, auDela);
  const aRapprocher = auDela - pourboire;
  return { versementXof: reste, pourboireXof: pourboire, aRapprocherXof: aRapprocher, raison: aRapprocher > 0 ? 'trop_percu' : 'solde' };
}

/* ── LE REGISTRE : CE QUI RESTE « À RAPPROCHER » ────────────────────────
   La base écrit sur la ligne de la transaction (`payments`) :
     `aRapprocherDe` : { <clé du versement> : { xof, raison, le, … } } ;
     `aRapprocherXof` : leur somme ; `aRapprocher` : la raison principale.
   Le même mot que `collectes_mtn.a_rapprocher` (MTN) et `aRapprocher` de
   FedaPay : l'argent reste chez le prestataire, la direction le rapproche. */

/** Les raisons que la Maison écrit, en mots. */
export const RAISON_A_RAPPROCHER_DITE: Record<string, string> = {
  trop_percu: 'trop-perçu en ligne',
  deja_reglee: 'séance déjà réglée',
  sous_paye: 'paiement plus court que le dû',
  montant: 'paiement plus court que le dû',
  piece_introuvable: 'pièce introuvable au paiement',
  piece_annulee: 'pièce annulée au paiement',
  /* Les paiements en ligne se posent (16 décembre 2026, les Portes du paiement, A1) :
     ce que devis-en-direct et boutique rangent quand l'argent ne peut pas se poser. */
  devis_sans_place: 'acompte d’un devis sans place tenue',
  devis_deja_regle: 'devis déjà réglé',
  commande_deja_reglee: 'commande de la Boutique déjà réglée',
};

export type ARapprocher = { xof: number; raison: string };

/** Ce que la ligne du registre garde « à rapprocher », ou null. */
export function aRapprocherDuRegistre(p: { aRapprocher?: unknown; aRapprocherXof?: unknown } | null | undefined): ARapprocher | null {
  const raison = String(p?.aRapprocher ?? '').trim();
  const xof = Math.max(0, Math.round(nombre(p?.aRapprocherXof)));
  if (!raison && xof <= 0) return null;
  return { xof, raison: raison || 'trop_percu' };
}

/** Le libellé d'une ligne « à rapprocher » au registre des encaissements. */
export const libelleARapprocher = (raison: string): string => {
  const dit = RAISON_A_RAPPROCHER_DITE[raison];
  return dit ? `À rapprocher : ${dit}` : 'À rapprocher';
};

/* ── LA LIGNE MISE À PART PAR LA RELÈVE (16 décembre 2026, contre-relecture
   A1, M2 et m8) ─────────────────────────────────────────────────────────
   Les relèves de devis-en-direct et de boutique relisent KkiaPay avant de
   poser. Une ligne qu'il ne confirme pas (`releve: 'refusee'`), ou dont la
   transaction est portée par une autre pièce (`releve: 'ignoree'`), n'est
   jamais posée : elle se montre « à rapprocher », et l'équipe tranche. */
export const RAISON_DE_LA_RELEVE_DITE: Record<string, string> = {
  inconnue_de_kkiapay: 'KkiaPay ne connaît pas cette transaction',
  pas_reussie_chez_kkiapay: 'KkiaPay ne la dit pas réussie',
  montant_different: 'KkiaPay dit un autre montant',
  pas_pour_cette_piece: 'KkiaPay la rattache à une autre pièce',
  portee_ailleurs: 'déjà portée par une autre pièce',
};

/** La ligne est-elle mise à part par la relève ? Sa marque, ou rien. */
export const miseAPartParLaReleve = (p: { releve?: unknown } | null | undefined): 'refusee' | 'ignoree' | null =>
  p?.releve === 'refusee' || p?.releve === 'ignoree' ? p.releve : null;

/** Le libellé d'une ligne mise à part par la relève. */
export const libelleDeLaReleve = (releve: 'refusee' | 'ignoree', raison: string): string =>
  `À rapprocher : mise à part par la relève (${RAISON_DE_LA_RELEVE_DITE[raison] ?? (releve === 'ignoree' ? RAISON_DE_LA_RELEVE_DITE.portee_ailleurs : 'KkiaPay ne la confirme pas')})`;

/* ── UNE TRANSACTION NE SE COMPTE QU'UNE FOIS ───────────────────────────
   Une transaction du registre est déjà comptée quand une pièce ou un
   rendez-vous la porte :
     · le versement `kkia-<transaction>` (une pièce réglée en ligne, la
       Boutique, un rendez-vous réglé d'avance ou après coup) ;
     · `kkia-<transaction>-<pièce>` (le foyer : un versement par pièce) ;
     · la référence d'un TPE KkiaPay rangée dans la trace du versement
       (« C'est son paiement », ou la référence tapée), sous ses deux formes :
       « 7757… » et « rcp_7757… » (24 novembre 2026). */

/** Les deux formes d'une référence de TPE (la règle d'`identifiantsPossibles`). */
const formesDeLaReference = (ref: string): string[] => {
  const r = ref.replace(/\s+/g, '').trim();
  if (!r) return [];
  return [r, /^rcp_/i.test(r) ? r.replace(/^rcp_/i, '') : `rcp_${r}`];
};

type VersementPorte = { id?: unknown; amountXof?: unknown; trace?: { kkiapay?: { ref?: unknown; repondSous?: unknown } | null } | null };
type VersementDuRdv = { id?: unknown; amountXof?: unknown; invoiceId?: unknown };

/** CE QUE LES PIÈCES ET LES RENDEZ-VOUS PORTENT DÉJÀ, transaction par
    transaction, en francs. Une ligne de rendez-vous ne compte que SANS pièce
    nommée (`invoiceId`, relecture A6) : la ligne qu'un rendez-vous garde en
    miroir de sa pièce n'est pas une preuve — si la pièce a perdu son
    versement (effacée par la direction, ou réécrite par un poste), l'argent
    reçu doit se voir encore, pas disparaître. */
export function montantsPortes(o: {
  pieces: readonly { id: string; payments?: readonly VersementPorte[] | null }[];
  rdvs?: readonly { payments?: readonly VersementDuRdv[] | null }[];
}): Map<string, number> {
  const m = new Map<string, number>();
  const ajoute = (tx: string, xof: unknown) => m.set(tx, (m.get(tx) ?? 0) + Math.max(0, nombre(xof)));
  const parLeVersement = (id: unknown, xof: unknown, pieceId?: string) => {
    const v = String(id ?? '');
    if (!v.startsWith('kkia-') || v.length <= 5) return;
    const tx = v.slice(5);
    ajoute(tx, xof);
    if (pieceId && tx.endsWith(`-${pieceId}`)) ajoute(tx.slice(0, tx.length - pieceId.length - 1), xof);
  };
  for (const p of o.pieces) {
    for (const v of Array.isArray(p.payments) ? p.payments : []) {
      parLeVersement(v?.id, v?.amountXof, p.id);
      const k = v?.trace?.kkiapay;
      const formes = new Set([k?.ref, k?.repondSous].flatMap((r) => formesDeLaReference(String(r ?? ''))));
      for (const f of formes) ajoute(f, v?.amountXof);
    }
  }
  for (const r of o.rdvs ?? []) {
    for (const v of Array.isArray(r.payments) ? r.payments : []) if (!String(v?.invoiceId ?? '').trim()) parLeVersement(v?.id, v?.amountXof);
  }
  return m;
}

type TraceDuReglement = { id?: unknown; transactionId?: unknown; pourboireXof?: unknown };

/** LE MERCI QUE CHAQUE TRANSACTION A DÉJÀ DONNÉ (seconde relecture A6), lu
    dans la trace du règlement (`reglementsEnLigne`), transaction par
    transaction. Le merci se compte sur sa ligne à lui (« Pourboire ») : la
    part « à rapprocher » d'une transaction ne le recompte pas — un merci
    rendu après coup ne double pas la caisse, même quand la ligne du
    registre, relue un instant plus tôt, dit encore l'ancien surplus. */
export function merciDesTransactions(pieces: readonly { id: string; reglementsEnLigne?: readonly TraceDuReglement[] | null }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of pieces) {
    for (const t of Array.isArray(p.reglementsEnLigne) ? p.reglementsEnLigne : []) {
      const parId = String(t?.id ?? '');
      let tx = String(t?.transactionId ?? '').trim();
      if (!tx && parId.startsWith('kkia-') && parId.length > 5) {
        tx = parId.slice(5);
        if (tx.endsWith(`-${p.id}`)) tx = tx.slice(0, tx.length - p.id.length - 1);
      }
      const xof = Math.max(0, nombre(t?.pourboireXof));
      if (tx && xof > 0) m.set(tx, (m.get(tx) ?? 0) + xof);
    }
  }
  return m;
}

/** Les identifiants de transaction que les pièces et les rendez-vous portent déjà. */
export function transactionsPortees(o: Parameters<typeof montantsPortes>[0]): Set<string> {
  return new Set(montantsPortes(o).keys());
}

/* ── AVANT DE ROUVRIR KKIAPAY (relecture A6, 1er décembre 2026) ──────────
   La page relit sa note avant toute fenêtre, une fois qu'elle en a refermé
   une ou que la fonction a dit un paiement « en vérification » : réglée,
   elle le dit ; un paiement arrivé chez KkiaPay et pas encore posé, elle ne
   rouvre rien (deux fenêtres, c'est deux prélèvements) ; sinon, la fenêtre
   s'ouvre. UNE LECTURE EN PANNE NE LAISSE PLUS FAIRE (seconde relecture
   A6) : `relire` — la page dit « réessayez dans un instant » ; ouvrir à
   l'aveugle, c'était rouvrir KkiaPay sur un paiement peut-être arrivé. */
export type AvantDeRouvrir = 'reglee' | 'en-verification' | 'relire' | 'ouvrir';
export function avantDeRouvrir(r: { ok?: boolean; page?: { etat?: string } | null; enVerification?: { montantXof?: unknown } | null } | null | undefined): AvantDeRouvrir {
  if (!r?.ok || !r.page) return 'relire';
  if (r.page.etat === 'reglee') return 'reglee';
  if (nombre(r.enVerification?.montantXof) > 0) return 'en-verification';
  return 'ouvrir';
}

/* ── APRÈS UNE FENÊTRE KKIAPAY (seconde relecture A6, 1er décembre 2026) ──
   Une fenêtre KkiaPay refermée — ou la page rechargée — juste après son
   ouverture : la demande de Mobile Money peut encore attendre sur son
   téléphone, et l'approuver plus tard paierait. Quatre-vingt-dix secondes,
   aucun rail ne se rouvre (KkiaPay, MTN, FedaPay), et la page le dit.
   L'instant de l'ouverture est gardé dans le stockage de la page : un
   rechargement le retrouve. */
export const ATTENTE_APRES_KKIAPAY_MS = 90_000;
export const ATTENTE_APRES_KKIAPAY_DITE = 'Votre paiement est peut-être en attente sur votre téléphone : vérifiez-le avant de payer à nouveau.';
/** La fin de l'attente (instant, en ms), ou null : rien d'ouvert, ou il y a
    plus de quatre-vingt-dix secondes. Un instant venu de loin dans le futur
    (une horloge qui a sauté) ne bloque rien. */
export function finDeLAttente(ouvertLe: unknown, maintenant: number): number | null {
  const o = Number(ouvertLe);
  if (!Number.isFinite(o) || o <= 0 || o > maintenant + 60_000) return null;
  const fin = Math.min(o, maintenant) + ATTENTE_APRES_KKIAPAY_MS;
  return fin > maintenant ? fin : null;
}

/** LA GARDE DE L'INSTANT D'OUVERTURE (troisième relecture A6) : le stockage
    de la page d'abord (un rechargement le retrouve), ET un repli en
    mémoire pour l'onglet — en navigation privée, dans un navigateur
    intégré (WhatsApp, Instagram), le stockage refuse ou jette : le verrou
    ne s'ouvre pas pour autant. Chaque accès au stockage est gardé. */
export type StockageDeLaPage = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
export function gardeDeLOuverture(stockage: () => StockageDeLaPage | null | undefined, enMemoire: Map<string, number> = new Map()) {
  const sur = <T>(f: (s: StockageDeLaPage) => T): T | null => {
    try { const s = stockage(); return s ? f(s) : null; } catch { return null; }
  };
  return {
    note(cle: string, quand: number): void {
      enMemoire.set(cle, quand);
      sur((s) => s.setItem(cle, String(quand)));
    },
    lis(cle: string, maintenant: number): number | null {
      const fins = [sur((s) => s.getItem(cle)), enMemoire.get(cle)]
        .map((o) => finDeLAttente(o, maintenant)).filter((f): f is number => f !== null);
      return fins.length ? Math.max(...fins) : null;
    },
    oublie(cle: string): void {
      enMemoire.delete(cle);
      sur((s) => s.removeItem(cle));
    },
  };
}
