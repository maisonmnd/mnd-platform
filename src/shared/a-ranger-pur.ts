/* ══ À RANGER CE SOIR — Portes du paiement, vague D, 17 décembre 2026 ══════
   Tout argent arrivé sans place évidente se range en UN seul endroit, le
   soir, dans La journée : la carte « À ranger ce soir ».

   Ce qui y entre :
   · au registre KkiaPay, chaque part « à rapprocher » (`aRapprocherDe`, 0266) :
     un trop-perçu, un paiement plus court que son dû, une pièce introuvable
     ou annulée au paiement, le surplus d'un devis, une commande déjà réglée ;
   · la ligne mise à part par la relève (`releve`), et la transaction sur
     aucune pièce (un TPE KkiaPay que personne n'a rangé) : entières ;
   · au compte de collecte MTN, le règlement reçu que rien n'a posé, celui
     « à rapprocher », et l'excédent d'une collecte rapprochée (trop-perçu) ;
   · côté Trône seulement : l'argent FedaPay « à rattacher » (JournalMndPay)
     et le MTN noté « à pointer » contre le relevé collé (L14).

   Qui fait quoi (décision de la directrice) : la carte se voit de quiconque
   ouvre La journée ; l'équipe POSE (une part sur la pièce de SA cliente, au
   plus son reste), la direction TRANCHE (le reste : un trop-perçu, une autre
   cliente, « pas à elle », l'excédent d'une collecte). La liste ne bloque
   JAMAIS « Clôturer ».

   Le serveur, c'est la fonction `a-ranger` (verify_jwt) : elle juge le rôle,
   lit en service_role (seule la direction lit `collectes_mtn`, RLS) et ne
   rend jamais un numéro de téléphone. Le geste passe par
   `range_sur_sa_piece` (0300), qui consomme la part au registre dans la même
   transaction.

   Le bloc ⟨a-ranger⟩ est COPIÉ, caractère pour caractère, dans
   supabase/functions/a-ranger/index.ts (scripts/a-ranger-copie-serveur.mjs
   le réécrit ; le banc verifie-a-ranger le compare). Le reste du fichier est
   au Trône seul : les pièces proposées, le droit de l'équipe, les mots. */

/* ⟨a-ranger⟩ */
/** Une part du registre KkiaPay, telle que la carte la montre. */
type EntreeDuRegistre = {
  genre: 'part' | 'mise-a-part' | 'entiere';
  /** La transaction (payments.id). */
  registre: string;
  /** La clé de la part dans `aRapprocherDe` ; vide pour une ligne entière. */
  cle: string;
  xof: number;
  /** La raison écrite par le serveur (trop_percu, sous_paye, piece_introuvable…). */
  raison: string;
  /** Quand la part a été mise de côté, et quand l'argent est arrivé. */
  le: string;
  at: string;
  /** La transaction entière, en francs. */
  montantXof: number;
  pieceId?: string;
  numero?: string;
  clientId?: string;
  cibleVisee?: string;
  methode?: string;
  origine?: string;
  sansMaison?: boolean;
  /** « Pas à elle » : l'équipe l'a dit, la direction tranche. */
  pasAElle?: { par: string; le: string; mot: string };
};

/** Un règlement MTN à ranger. JAMAIS son numéro. */
type CollecteARanger = {
  genre: 'mtn-a-poser' | 'mtn-a-rapprocher' | 'mtn-excedent';
  reference: string;
  xof: number;
  jour: string;
  le: string;
  rdvId?: string;
  pieceId?: string;
  raison?: string;
};

/** Une part se range-t-elle de l'équipe ? Ce que l'entrée seule permet de
    dire (la pièce, le serveur la relit au geste). */
type DroitDeLEquipe = { ok: true } | { ok: false; pourquoi: 'trop_percu' | 'pas_a_elle' | 'cliente_inconnue' | 'ligne_entiere' };

/* Un paiement d'une pièce déjà réglée (séance, devis, commande) est, pour
   l'argent, un trop-perçu : rendre, laisser en avoir ou avancer sur une
   autre séance revient à la direction (contre-relecture, M1). */
const RAISONS_DE_LA_DIRECTION = new Set(['trop_percu', 'deja_reglee', 'devis_deja_regle', 'commande_deja_reglee']);
/** Une ligne entière se regarde dans cette fenêtre ; au-delà, la Trésorerie la garde. */
const JOURS_DE_LA_LIGNE_ENTIERE = 45;
/** Un règlement MTN reçu se pose dans la vente : la carte l'attend un quart d'heure. */
const MINUTES_AVANT_A_POSER = 15;

const texteAR = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');
const francsAR = (x: unknown): number => {
  const v = Math.round(Number(x));
  return Number.isFinite(v) && v > 0 ? v : 0;
};
const msAR = (x: unknown): number => {
  const v = Date.parse(texteAR(x));
  return Number.isFinite(v) ? v : NaN;
};
const objetAR = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null;

/** LES PARTS D'UNE LIGNE DU REGISTRE (la ligne telle que la table la garde :
    `id`, `branch_id`, `data`). Rien pour une ligne qui n'est pas un paiement
    KkiaPay réussi, ni pour une autre maison. */
function entreesDuRegistre(
  row: { id?: unknown; branch_id?: unknown; data?: unknown },
  o: { branchId: string; recoitLesSansMaison: boolean; maintenantMs: number },
): EntreeDuRegistre[] {
  const d = objetAR(row.data) ?? {};
  const registre = texteAR(row.id) || texteAR(d.id);
  if (!registre) return [];
  if ((texteAR(d.provider) || 'kkiapay') !== 'kkiapay' || (texteAR(d.status) || 'success') !== 'success') return [];
  const maison = texteAR(row.branch_id) || texteAR(d.branchId);
  const sansMaison = !maison;
  if (sansMaison ? !o.recoitLesSansMaison : maison !== o.branchId) return [];
  const pas = objetAR(d.pasAElle) ?? {};
  const commun = {
    registre,
    at: texteAR(d.at),
    montantXof: francsAR(d.amountXof),
    ...(texteAR(d.clientId) ? { clientId: texteAR(d.clientId) } : {}),
    ...(texteAR(d.cibleVisee) || texteAR(d.partnerId) ? { cibleVisee: texteAR(d.cibleVisee) || texteAR(d.partnerId) } : {}),
    ...(texteAR(d.method) ? { methode: texteAR(d.method) } : {}),
    ...(texteAR(d.origine) ? { origine: texteAR(d.origine) } : {}),
    ...(sansMaison ? { sansMaison: true } : {}),
  };
  const marque = (cle: string) => {
    const m = objetAR(pas[cle]);
    return m && texteAR(m.mot) ? { pasAElle: { par: texteAR(m.par), le: texteAR(m.le), mot: texteAR(m.mot) } } : {};
  };
  const parts = objetAR(d.aRapprocherDe);
  const out: EntreeDuRegistre[] = [];
  if (parts) {
    for (const cle of Object.keys(parts).sort()) {
      const p = objetAR(parts[cle]);
      const xof = francsAR(p?.xof);
      if (!p || xof <= 0) continue;
      out.push({
        genre: 'part', cle, xof,
        raison: texteAR(p.raison) || texteAR(d.aRapprocher) || 'trop_percu',
        le: texteAR(p.le) || texteAR(d.at),
        ...commun,
        ...(texteAR(p.pieceId) ? { pieceId: texteAR(p.pieceId) } : {}),
        ...(texteAR(p.numero) ? { numero: texteAR(p.numero) } : {}),
        ...marque(cle),
      });
    }
  }
  if (out.length) return out;
  /* Une ligne marquée « à rapprocher » sans détail (une écriture d'avant 0266). */
  const xofSansDetail = francsAR(d.aRapprocherXof);
  if (xofSansDetail > 0) {
    return [{ genre: 'entiere', cle: '', xof: xofSansDetail, raison: texteAR(d.aRapprocher) || 'trop_percu', le: texteAR(d.at), ...commun }];
  }
  /* Mise à part par la relève : entière, l'équipe ne la pose pas seule. */
  if (d.releve === 'refusee' || d.releve === 'ignoree') {
    return [{ genre: 'mise-a-part', cle: '', xof: francsAR(d.amountXof), raison: texteAR(d.releveRaison) || String(d.releve), le: texteAR(d.releveLe) || texteAR(d.at), ...commun }];
  }
  /* Sur aucune pièce : ni cible, ni pose, ni rangement, récente. */
  if (texteAR(d.partnerId) || texteAR(d.cibleVisee) || d.rangee === true || texteAR(d.poseLe)) return [];
  const ms = msAR(d.at);
  if (!Number.isFinite(ms) || o.maintenantMs - ms > JOURS_DE_LA_LIGNE_ENTIERE * 86_400_000) return [];
  return [{ genre: 'entiere', cle: '', xof: francsAR(d.amountXof), raison: 'sur_aucune_piece', le: texteAR(d.at), ...commun }];
}

/** UN RÈGLEMENT MTN À RANGER, ou rien. Reçu par MTN et rien de posé depuis
    un quart d'heure ; « à rapprocher » et pas encore rapproché ; rapproché
    avec un écart que la direction n'a pas tranché. */
function collecteARanger(
  c: {
    reference?: unknown; genre?: unknown; etat?: unknown; rdv_id?: unknown; piece_id?: unknown;
    montant_xof?: unknown; repondu_le?: unknown; demande_le?: unknown; pose_le?: unknown;
    a_rapprocher?: unknown; rapprochee?: unknown;
  },
  o: { maintenantMs: number },
): CollecteARanger | null {
  const reference = texteAR(c.reference);
  if (!reference || c.genre !== 'reglement' || c.etat !== 'recu') return null;
  const le = texteAR(c.repondu_le) || texteAR(c.demande_le);
  const ms = msAR(le);
  const jour = Number.isFinite(ms) ? new Date(ms + 3_600_000).toISOString().slice(0, 10) : '';
  const base = {
    reference, le, jour,
    ...(texteAR(c.rdv_id) ? { rdvId: texteAR(c.rdv_id) } : {}),
    ...(texteAR(c.piece_id) ? { pieceId: texteAR(c.piece_id) } : {}),
  };
  const r = objetAR(c.rapprochee);
  if (texteAR(c.a_rapprocher)) {
    if (!r) return { genre: 'mtn-a-rapprocher', xof: francsAR(c.montant_xof), raison: texteAR(c.a_rapprocher), ...base };
    const ecart = francsAR(r.ecartXof);
    if (ecart > 0 && !objetAR(r.excedent)) return { genre: 'mtn-excedent', xof: ecart, ...base, ...(texteAR(r.pieceId) ? { pieceId: texteAR(r.pieceId) } : {}) };
    return null;
  }
  if (texteAR(c.pose_le)) return null;
  if (Number.isFinite(ms) && o.maintenantMs - ms < MINUTES_AVANT_A_POSER * 60_000) return null;
  return { genre: 'mtn-a-poser', xof: francsAR(c.montant_xof), ...base };
}

/** Ce que l'entrée seule permet à l'équipe (le serveur refait tout au geste). */
function droitDeLEquipe(e: Pick<EntreeDuRegistre, 'genre' | 'raison' | 'pasAElle' | 'clientId'>): DroitDeLEquipe {
  if (e.genre !== 'part') return { ok: false, pourquoi: 'ligne_entiere' };
  if (RAISONS_DE_LA_DIRECTION.has(e.raison)) return { ok: false, pourquoi: 'trop_percu' };
  if (e.pasAElle) return { ok: false, pourquoi: 'pas_a_elle' };
  if (!e.clientId) return { ok: false, pourquoi: 'cliente_inconnue' };
  return { ok: true };
}
/* ⟨/a-ranger⟩ */

export type { EntreeDuRegistre, CollecteARanger, DroitDeLEquipe };
export { entreesDuRegistre, collecteARanger, droitDeLEquipe, JOURS_DE_LA_LIGNE_ENTIERE, MINUTES_AVANT_A_POSER };

/* ══ AU TRÔNE SEUL ═══════════════════════════════════════════════════════ */

/** Une pièce que la carte peut proposer (la forme de finance.ts, réduite). */
export type PieceProposable = {
  id: string; number?: string; kind?: string; status?: string; clientId?: string; forClientId?: string;
  branchId?: string; date?: string; fx?: unknown; resteXof: number;
};

/** LES PIÈCES PROPOSÉES pour une part : celle que le serveur nomme si elle
    doit encore, puis les factures de la même cliente (payeuse ou soignée) qui
    doivent encore, la plus proche du jour de l'argent d'abord, puis celle
    dont le reste approche le plus la part. Trois au plus. */
export function piecesProposees(e: Pick<EntreeDuRegistre, 'pieceId' | 'clientId' | 'at' | 'le' | 'xof'>, pieces: readonly PieceProposable[]): PieceProposable[] {
  const vivante = (p: PieceProposable) => (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée' && !p.fx && p.resteXof > 0;
  const nommee = e.pieceId ? pieces.find((p) => p.id === e.pieceId && vivante(p)) : undefined;
  const jourDeLArgent = (e.at || e.le || '').slice(0, 10);
  const ecartDeJours = (d?: string) => {
    const a = Date.parse(`${jourDeLArgent}T12:00:00Z`); const b = Date.parse(`${String(d ?? '').slice(0, 10)}T12:00:00Z`);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.abs(a - b) / 86_400_000 : 9_999;
  };
  const siennes = e.clientId
    ? pieces.filter((p) => vivante(p) && p.id !== nommee?.id && (p.clientId === e.clientId || p.forClientId === e.clientId))
    : [];
  siennes.sort((a, b) => ecartDeJours(a.date) - ecartDeJours(b.date) || Math.abs(a.resteXof - e.xof) - Math.abs(b.resteXof - e.xof) || a.id.localeCompare(b.id));
  return [...(nommee ? [nommee] : []), ...siennes].slice(0, 3);
}

/** L'équipe peut-elle poser CETTE part sur CETTE pièce ? (le serveur refait la même règle) */
export function lEquipePeutPoser(e: Pick<EntreeDuRegistre, 'genre' | 'raison' | 'pasAElle' | 'clientId' | 'xof'>, p: Pick<PieceProposable, 'clientId' | 'forClientId' | 'resteXof'>): boolean {
  const d = droitDeLEquipe(e);
  if (!d.ok) return false;
  if (p.clientId !== e.clientId && p.forClientId !== e.clientId) return false;
  return e.xof <= Math.round(p.resteXof);
}

/** Les raisons du serveur, en mots (la carte les dit telles quelles). */
const RAISONS_DITES: Record<string, string> = {
  trop_percu: 'trop-perçu',
  sous_paye: 'paiement plus court que le dû',
  montant: 'paiement plus court que le dû',
  deja_reglee: 'séance déjà réglée',
  piece_introuvable: 'pièce introuvable au paiement',
  piece_annulee: 'pièce annulée au paiement',
  devis_sans_place: 'acompte d’un devis sans place tenue',
  devis_deja_regle: 'devis déjà réglé',
  commande_deja_reglee: 'commande de la Boutique déjà réglée',
  sur_aucune_piece: 'sur aucune pièce',
  refusee: 'mise à part par la relève',
  ignoree: 'portée par une autre pièce',
  inconnue_de_kkiapay: 'KkiaPay ne la connaît pas',
  pas_reussie_chez_kkiapay: 'KkiaPay ne la dit pas réussie',
  montant_different: 'KkiaPay dit un autre montant',
  pas_pour_cette_piece: 'KkiaPay la rattache à une autre pièce',
  portee_ailleurs: 'déjà portée par une autre pièce',
};
export const raisonDite = (raison: string): string => RAISONS_DITES[raison] ?? 'à regarder';

/** Les refus du serveur, en mots. */
const REFUS_DITS: Record<string, string> = {
  meme_piece: 'Ce surplus vient de cette pièce : il ne s’y range pas. Choisissez une autre pièce, ou rendez-le.',
  versement_non_pose: 'Le versement ne s’est pas posé sur la pièce : rien n’a bougé.',
  deja_verse: 'Cette pièce porte déjà ce versement : rien n’a bougé.',
  rien_de_pose: 'Rien ne s’est posé : rien n’a bougé.',
  caisse_inconnue: 'Cette caisse n’existe pas dans cette maison, ou n’est pas en francs.',
  geste_inconnu: 'Ce geste n’existe pas.',
  sans_maison: 'Cette ligne n’a pas de maison : ouvrez la maison principale.',
  cliente_inconnue: 'La cliente de cet argent est inconnue : l’avoir n’a pas de compte où aller.',
  collecte_introuvable: 'Cette collecte n’est plus au registre.',
  autre_maison_du_personnel: 'Vous ne travaillez pas dans cette maison.',
  pas_sur_la_piece: 'La pièce ne porte pas encore la part MTN : le serveur la relira.',
  pas_encore_ouverte: 'Le serveur ne sait pas encore marquer une collecte rapprochée.',
  reserve_au_serveur: 'Le serveur seul range.',
  registre_introuvable: 'Cette transaction n’est plus au registre.',
  pas_un_paiement_kkiapay: 'Ce n’est pas un paiement KkiaPay réussi.',
  entree_introuvable: 'Cette part est déjà rangée.',
  piece_introuvable: 'Cette pièce n’existe pas.',
  pas_une_facture: 'Un devis ne reçoit pas d’argent : choisissez une facture.',
  piece_annulee: 'Cette pièce est annulée.',
  piece_en_devise: 'Cette pièce est en devise : la direction la règle à la main.',
  autre_maison: 'Cette pièce est d’une autre maison.',
  porte_deja_la_transaction: 'Cette pièce porte déjà cette transaction.',
  piece_deja_reglee: 'Cette pièce est déjà réglée.',
  pour_la_direction: 'Cette part se tranche par la direction.',
  autre_cliente: 'Cette pièce est celle d’une autre cliente : la direction tranche.',
  depasse_le_reste: 'La part dépasse ce que la pièce doit encore : la direction tranche.',
  mot_trop_court: 'Dites en quelques mots pourquoi.',
  reserve_a_la_direction: 'Ce geste est celui de la direction.',
  deja_tranche: 'C’est déjà tranché.',
  pas_d_excedent: 'Cette collecte n’a pas d’excédent.',
  hors_ligne: 'Sans réseau : rien n’a bougé. Réessayez.',
};
export const refusDit = (raison?: string, pourquoi?: string): string =>
  (pourquoi && REFUS_DITS[pourquoi]) || REFUS_DITS[raison ?? ''] || 'Le serveur a refusé : rien n’a bougé.';

/* ══ LA COLLECTE « POSÉE, À MARQUER » (contre-relecture, G1) ══════════════
   La vente a posé la part MTN (`mtn-<référence>`) sur une pièce, mais le
   serveur ne l'a pas lue rapprochée (la pièce n'était pas encore poussée, le
   réseau a manqué). La carte le voit sur les pièces du poste et offre à la
   direction de la marquer d'un toucher ; `liste` n'écrit rien. */
export function laPieceQuiPorteLaCollecte<P extends { id: string; number?: string; payments?: readonly { id: string }[] | null }>(
  reference: string, pieces: readonly P[],
): P | undefined {
  const cle = `mtn-${String(reference).trim().toLowerCase()}`;
  return pieces.find((p) => (p.payments ?? []).some((x) => String(x?.id ?? '').trim().toLowerCase() === cle));
}

/* ══ LA PATIENCE (G1) ═════════════════════════════════════════════════════
   La vente écrit la pièce sur le poste, et la poussée part ensuite : le
   serveur qui la relit trop tôt répond « pas sur la pièce ». On réessaie, à
   1 s, 4 s, 15 s ; un seul souci à la fin, si tout a manqué. */
export const ATTENTES_DE_LA_PATIENCE = [1000, 4000, 15000] as const;
/** On ne réessaie que « pas sur la pièce » (409) : tout autre refus est dit tout de suite. */
export const pasEncoreSurLaPiece = (r: { ok?: boolean; deja?: boolean; erreur?: string }): boolean =>
  !r.ok && !r.deja && r.erreur === 'pas_sur_la_piece';
export async function avecPatience<T>(
  appel: () => Promise<T>,
  encore: (r: T) => boolean,
  o: { attentes?: readonly number[]; dors?: (ms: number) => Promise<void> } = {},
): Promise<{ r: T; essais: number }> {
  const dors = o.dors ?? ((ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); }));
  let r = await appel();
  let essais = 1;
  for (const ms of o.attentes ?? ATTENTES_DE_LA_PATIENCE) {
    if (!encore(r)) break;
    await dors(ms);
    r = await appel();
    essais += 1;
  }
  return { r, essais };
}

/* ══ UN VERSEMENT RANGÉ NE SE RETIRE PAS PAR « RETIRER » (M2) ═════════════
   Le retrait (0282) ne rend pas l'argent au registre : un versement rangé
   depuis le registre, retiré, laisserait l'argent nulle part. La phrase dit
   pourquoi ; le vrai « Défaire le rangement » reste à écrire (REPRENDRE). */
export function retraitRefusePourRangement(v: { rangeDe?: unknown } | null | undefined): string | null {
  const r = v?.rangeDe && typeof v.rangeDe === 'object' ? (v.rangeDe as { le?: unknown }) : null;
  if (!r) return null;
  const le = typeof r.le === 'string' ? Date.parse(r.le) : NaN;
  const quand = Number.isFinite(le) ? new Date(le + 3_600_000).toISOString().slice(0, 10).split('-').reverse().join('/') : '';
  return `Rangé depuis le registre${quand ? ` le ${quand}` : ''} : il ne se retire pas ici. Demandez à la direction.`;
}

/* ══ LE JOUR DE L'ARGENT, ET SA CLÔTURE (m2) ══════════════════════════════
   Le versement rangé porte le jour d'ARRIVÉE de l'argent, au jour de
   Cotonou. Si la caisse KkiaPay de ce jour est déjà clôturée, la carte le
   dit AVANT le geste. */
export function jourDeCotonou(iso: string): string {
  const ms = Date.parse(String(iso ?? ''));
  return Number.isFinite(ms) ? new Date(ms + 3_600_000).toISOString().slice(0, 10) : '';
}
export function jourDejaClos(
  e: Pick<EntreeDuRegistre, 'at' | 'le'>, clotures: readonly { branchId: string; cashbox: string; date: string }[], branchId: string, caisse = 'KkiaPay',
): string | null {
  const jour = jourDeCotonou(e.at || e.le);
  if (!jour) return null;
  return clotures.some((c) => c.branchId === branchId && c.cashbox === caisse && String(c.date).slice(0, 10) === jour) ? jour : null;
}

/** L'excédent tranché d'une collecte, en mots (la carte, la trésorerie). */
export function excedentDit(x: { geste?: string; mot?: string } | null | undefined): string {
  if (!x) return '';
  if (x.geste === 'rendu') return 'rendu à la cliente';
  if (x.geste === 'avoir') return 'mis en avoir';
  return `noté, rien n’est sorti de la caisse${x.mot ? ` (« ${x.mot} »)` : ''}`;
}
