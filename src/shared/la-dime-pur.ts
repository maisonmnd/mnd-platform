/* ══ LA DÎME, DE L'ESTIMÉE À LA VERSÉE · 15 décembre 2026 (lot 2) ═══════════
   Cahier des charges « Gestion intelligente de la dîme » (Yéman, 10 décembre
   2026), maquette `public/maquette-l-equilibre-du-dirigeant.html` v3, deux
   arbitrages tranchés le même jour :
     5. L'argent dort dans une enveloppe « Dîme » du Coffre, à côté de
        Réinvestissement et Réserve fiscale. Grenat prépare la mise de côté à la
        clôture du mois, la direction la confirme d'un geste. Le versement est
        un prélèvement du souverain, motif « Dîme », avec paroisse, moyen et
        pièce.
     6. Opale la rappelle sur son WhatsApp le 1er au matin, avec le montant
        arrêté et un toucher « Versée » ; le Conseil du matin ne porte que « un
        engagement du 1er à honorer », sans le mot ni le chiffre.

   LA VIE D'UNE DÎME, un mois après l'autre :
     estimée   le mois court ; l'écran L'équilibre la garde au document ;
     arrêtée   le 1er au matin, le serveur arrête la dernière estimée (ou la
               direction l'arrête à l'écran, sur les chiffres du jour) ;
     au Coffre la direction l'a mise de côté (enveloppe « Dîme ») ;
     versée    un prélèvement « Dîme » du mois existe, du montant arrêté ;
     sans dîme un mois nul ou négatif ; rien ne se reporte.

   JAMAIS DEUX FOIS : la mise de côté, la sortie du Coffre et le versement ont
   chacun un identifiant tiré de la maison et du mois. Les rejouer (deux
   touchers « Versée », l'écran et WhatsApp) réécrit la même ligne.
   JAMAIS UNE CHARGE : le versement est un prélèvement, il ne touche ni la
   Synthèse ni le dossier comptable ; il ne compte pas non plus dans ce que le
   foyer a pris (la dîme est réservée avant la rémunération).

   CE FICHIER EST PUR. Le bloc ⟨dime⟩ est recopié dans la fonction
   cloture-du-jour (l'arrêt du 1er, le rappel, le toucher « Versée » relayé
   par whatsapp-webhook) ; le Conseil du matin l'importe (scripts/serveur,
   mis en bundle) pour sa ligne. Le banc verifie-l-equilibre-du-dirigeant
   compare la copie. */

/* ⟨dime⟩ */

export const VERSION_DE_LA_DIME = '2026-12-15-c';

/** Le motif du prélèvement qui verse la dîme. */
export const MOTIF_DE_LA_DIME = 'Dîme';

/** Le préfixe du prélèvement qui verse la dîme d'un mois. */
export const PREFIXE_DU_VERSEMENT_DE_DIME = 'plv-dime-';

/** LES IDENTIFIANTS, tirés de la maison et du mois : un geste rejoué réécrit la même ligne. */
export const idDuVersementDeLaDime = (branchId: string, mois: string): string => `${PREFIXE_DU_VERSEMENT_DE_DIME}${branchId}-${mois}`;
/** La mise de côté : la forme des dotations du Coffre (`dotationId(branche, 'dime', mois)`). */
export const idDeLaMiseDeCote = (branchId: string, mois: string): string => `dot-${branchId}-dime-${mois}`;
/** La sortie du Coffre au versement. */
export const idDeLaSortieDuCoffre = (branchId: string, mois: string): string => `cof-dime-${branchId}-${mois}`;

const aPlatDime = (s: unknown): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** UN VERSEMENT DE DÎME : l'identifiant du Trône, ou le motif « Dîme » posé à la main. */
export const estUneDime = (p: { id?: unknown; motif?: unknown }): boolean =>
  String(p.id ?? '').startsWith(PREFIXE_DU_VERSEMENT_DE_DIME) || aPlatDime(p.motif) === 'dime';

/** LES OFFRANDES, LES DONS, LES INTENTIONS DE MESSE : un registre à part, jamais
    mêlé à la dîme. Ce sont des prélèvements du foyer comme les autres. */
export const estUneOffrande = (p: { motif?: unknown }): boolean =>
  /^(offrandes?|dons?|intentions? de messe|quete)\b/.test(aPlatDime(p.motif));

/** LE NUMÉRO AU FORMAT DE META (la règle de `numeroWa`, shared/conversations). */
export const numeroDeMeta = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00229')) return d.slice(2);
  if (d.startsWith('229')) return d;
  if (d.length === 10 && d.startsWith('01')) return `229${d}`;
  if (d.length === 8) return `22901${d}`;
  return d;
};
/** LA CLÉ D'UN NUMÉRO, pour comparer l'ancien (8 chiffres) et le nouveau (01…) : la règle de `cleWa`. */
export const cleDuNumero = (brut: unknown): string => {
  const d = String(brut ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('22901')) return `229${d.slice(5)}`;
  if (d.length === 10 && d.startsWith('01')) return `229${d.slice(2)}`;
  if (d.length === 8) return `229${d}`;
  return d;
};

/** CE QUE LE FIL DE WHATSAPP GARDE du rappel et de sa réponse : la conversation
    du souverain se lit aussi par un gérant (0102) ; le Trône n'y écrit ni le
    mot ni le chiffre. Le message parti, lui, les porte. */
export const TRACE_DU_RAPPEL = 'Un engagement du 1er à honorer (le détail au Trône, réservé au souverain).';
export const TRACE_DE_LA_REPONSE = 'Engagement du 1er noté au Trône.';

/** Le mois d'avant (aaaa-mm). */
/** Le jour d'un instant à Cotonou (UTC+1, sans heure d'été), aaaa-mm-jj :
    l'écran écrit l'instant en UTC, une dîme arrêtée à 0 h 30 est du jour même
    à Cotonou. Un instant illisible garde ses dix premiers signes. */
export function jourDeLArret(iso?: string | null): string {
  const t = Date.parse(String(iso ?? ''));
  return Number.isFinite(t) ? new Date(t + 3_600_000).toISOString().slice(0, 10) : String(iso ?? '').slice(0, 10);
}

export function moisPrecedent(mk: string): string {
  const [y, m] = String(mk).split('-').map(Number);
  if (!y || !m) return '';
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** LE MOIS QU'UN VERSEMENT ACQUITTE : celui qu'il porte ; sinon, posé à la main,
    le mois d'avant sa date (la dîme d'un mois se verse au début du suivant). */
export const moisAcquitte = (p: { date?: unknown; dime?: { mois?: unknown } | null }): string =>
  String(p.dime?.mois ?? '').match(/^\d{4}-\d{2}$/) ? String(p.dime?.mois) : moisPrecedent(String(p.date ?? '').slice(0, 7));

const MOIS_DE_LA_DIME = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « novembre 2026 ». */
export const moisDit = (mk: string): string => {
  const [y, m] = String(mk).split('-').map(Number);
  return y && m >= 1 && m <= 12 ? `${MOIS_DE_LA_DIME[m - 1]} ${y}` : String(mk);
};

/** « 114 000 F » : les milliers séparés d'une espace. */
export const francsDime = (n: number): string => `${Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;

/** LA DÎME D'UN MOIS, telle que le document la garde (`dimes`). */
export type DimeGardee = {
  mois: string;
  resultatReelXof: number;
  dimeXof: number;
  taux: number;
  etat: 'estimee' | 'arretee';
  calculeeLe: string;
  calculeePar: string;
  /** La maison du calcul (une seule aujourd'hui). */
  branchId?: string;
  arreteeLe?: string;
  arreteePar?: string;
  /** L'arrêt d'avant, quand la direction arrête de nouveau : rien de muet. */
  avant?: { dimeXof: number; resultatReelXof: number; arreteeLe?: string; arreteePar?: string };
  /** Le rappel du 1er est parti (une fois). */
  rappelLe?: string;
};

/** L'ARRÊT D'UNE DÎME. La direction arrête sur les chiffres du jour ; le serveur,
    le 1er au matin, sur la dernière estimée. Un arrêt qui en remplace un autre
    garde l'ancien en clair ; le rappel déjà parti reste parti. */
export function dimeArretee(prec: DimeGardee | null | undefined, o: {
  mois: string; resultatReelXof: number; dimeXof: number; taux: number; maintenant: string; par: string; branchId?: string;
}): DimeGardee {
  return {
    mois: o.mois,
    resultatReelXof: Math.round(o.resultatReelXof),
    dimeXof: Math.max(0, Math.round(o.dimeXof)),
    taux: o.taux,
    etat: 'arretee',
    calculeeLe: prec?.calculeeLe ?? o.maintenant,
    calculeePar: prec?.calculeePar ?? o.par,
    ...(o.branchId ?? prec?.branchId ? { branchId: o.branchId ?? prec?.branchId } : {}),
    arreteeLe: o.maintenant,
    arreteePar: o.par,
    ...(prec && prec.etat === 'arretee'
      ? { avant: { dimeXof: prec.dimeXof, resultatReelXof: prec.resultatReelXof, ...(prec.arreteeLe ? { arreteeLe: prec.arreteeLe } : {}), ...(prec.arreteePar ? { arreteePar: prec.arreteePar } : {}) } }
      : {}),
    ...(prec?.rappelLe ? { rappelLe: prec.rappelLe } : {}),
  };
}

/** L'ARRÊT DU 1er, au serveur : la dîme du mois d'avant, encore estimée, devient
    arrêtée sur ses propres chiffres. Rien à arrêter : `null` (déjà arrêtée,
    jamais estimée, ou le mois n'est pas fini). */
export function arretDuPremier(dimes: readonly DimeGardee[], moisCourant: string, maintenant: string): DimeGardee[] | null {
  const mois = moisPrecedent(moisCourant);
  const d = dimes.find((x) => x.mois === mois);
  if (!mois || !d || d.etat !== 'estimee') return null;
  const arretee = dimeArretee(d, { mois, resultatReelXof: d.resultatReelXof, dimeXof: d.dimeXof, taux: d.taux, maintenant, par: 'Grenat', ...(d.branchId ? { branchId: d.branchId } : {}) });
  return [...dimes.filter((x) => x.mois !== mois), arretee].sort((a, b) => a.mois.localeCompare(b.mois));
}

export type EtatDeLaDime = 'en-cours' | 'a-arreter' | 'sans-dime' | 'arretee' | 'au-coffre' | 'versee';

export const ETAT_DE_LA_DIME_DIT: Record<EtatDeLaDime, string> = {
  'en-cours': 'Estimée, le mois court',
  'a-arreter': 'À arrêter',
  'sans-dime': 'Sans dîme',
  arretee: 'Arrêtée, à mettre de côté',
  'au-coffre': 'Au Coffre, à verser',
  versee: 'Versée',
};

/** L'ÉTAT D'UNE DÎME, lu sur le document, le Coffre et les versements du mois.
    `auCoffreXof` : ce que porte l'enveloppe pour ce mois (mise de côté moins
    sortie) ; `verseXof` : les versements qui acquittent ce mois. */
export function etatDeLaDime(o: {
  mois: string; moisCourant: string; dime?: DimeGardee | null; auCoffreXof: number; verseXof: number;
}): { etat: EtatDeLaDime; dimeXof: number; resteXof: number; aMettreDeCoteXof: number } {
  const dimeXof = Math.max(0, Math.round(o.dime?.dimeXof ?? 0));
  if (o.mois >= o.moisCourant) return { etat: 'en-cours', dimeXof, resteXof: 0, aMettreDeCoteXof: 0 };
  if (!o.dime || o.dime.etat !== 'arretee') return { etat: 'a-arreter', dimeXof, resteXof: 0, aMettreDeCoteXof: 0 };
  if (dimeXof <= 0) return { etat: 'sans-dime', dimeXof: 0, resteXof: 0, aMettreDeCoteXof: 0 };
  const resteXof = Math.max(0, dimeXof - Math.max(0, Math.round(o.verseXof)));
  if (resteXof === 0) return { etat: 'versee', dimeXof, resteXof: 0, aMettreDeCoteXof: 0 };
  const aMettreDeCoteXof = Math.max(0, resteXof - Math.max(0, Math.round(o.auCoffreXof)));
  return { etat: aMettreDeCoteXof === 0 ? 'au-coffre' : 'arretee', dimeXof, resteXof, aMettreDeCoteXof };
}

/* ── LE RAPPEL DU 1er ─────────────────────────────────────────────────────── */

/** Pas avant 7 h (le Conseil du matin), jamais après 21 h. */
export const HEURE_DU_RAPPEL = 7;
export const HEURE_LIMITE_DU_RAPPEL = 21;

/** LE RAPPEL PART-IL ? La dîme du mois d'avant, arrêtée, non nulle, pas versée,
    pas encore rappelée, et l'heure du matin. Arrêtée par Grenat (le 1er au
    matin) : dès 7 h. Arrêtée à l'écran par la direction : le matin suivant,
    jamais le jour même (elle vient de la voir). `jour` : aaaa-mm-jj à Cotonou. */
export function rappelAFaire(o: { moisCourant: string; jour: string; heure: number; dime?: DimeGardee | null; verseXof: number }): boolean {
  const d = o.dime;
  if (!d || d.mois !== moisPrecedent(o.moisCourant)) return false;
  if (o.heure < HEURE_DU_RAPPEL || o.heure >= HEURE_LIMITE_DU_RAPPEL) return false;
  const avantAujourdhui = d.arreteePar === 'Grenat' || jourDeLArret(d.arreteeLe) < String(o.jour);
  return d.etat === 'arretee' && d.dimeXof > 0 && !d.rappelLe && avantAujourdhui && Math.round(o.verseXof) < d.dimeXof;
}

/** Le rappel noté au document, pour ne jamais repartir. */
export const avecLeRappel = (dimes: readonly DimeGardee[], mois: string, le: string): DimeGardee[] =>
  dimes.map((x) => (x.mois === mois ? { ...x, rappelLe: le } : x));

/** Le libellé du toucher, et son identifiant (« dime-versee:<maison>:<aaaa-mm> »). */
export const BOUTON_VERSEE = 'Versée';
export const PREFIXE_DU_BOUTON_VERSEE = 'dime-versee:';
export const idDuBoutonVersee = (branchId: string, mois: string): string => `${PREFIXE_DU_BOUTON_VERSEE}${branchId}:${mois}`;
export function lisLeBoutonVersee(id: unknown): { branchId: string; mois: string } | null {
  const m = String(id ?? '').match(/^dime-versee:([A-Za-z0-9_-]{1,80}):(\d{4}-(0[1-9]|1[0-2]))$/);
  return m ? { branchId: m[1], mois: m[2] } : null;
}

/** LE RAPPEL, dans la voix de la Maison : le mois, le montant arrêté, où il dort. */
export function texteDuRappel(o: { prenom?: string; mois: string; dimeXof: number; auCoffreXof: number }): string {
  const ou = o.auCoffreXof >= o.dimeXof
    ? 'Elle attend au Coffre, enveloppe Dîme.'
    : o.auCoffreXof > 0
      ? `${francsDime(o.auCoffreXof)} attendent au Coffre, enveloppe Dîme.`
      : 'Elle n’est pas encore mise de côté au Coffre.';
  return `${o.prenom ? `Bonjour ${o.prenom}, l` : 'L'}a dîme de ${moisDit(o.mois)} est arrêtée : ${francsDime(o.dimeXof)}. ${ou} Touchez « ${BOUTON_VERSEE} » une fois versée.`;
}

/** LE MODÈLE META, hors de la fenêtre de 24 heures (secret WA_TEMPLATE_DIME,
    fiche docs/modeles-whatsapp-la-dime.md) : « Bonjour {{1}}, la dîme de {{2}}
    est arrêtée : {{3}}. Touchez « Versée » une fois versée. », une réponse
    rapide « Versée » qui porte l'identifiant du toucher. */
export function composantsDuRappel(o: { prenom: string; mois: string; dimeXof: number; branchId: string }): unknown[] {
  return [
    { type: 'body', parameters: [o.prenom || 'Madame', moisDit(o.mois), francsDime(o.dimeXof)].map((text) => ({ type: 'text', text })) },
    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: idDuBoutonVersee(o.branchId, o.mois) }] },
  ];
}

/** La notification du rappel, sur l'écran verrouillé : ni le mot, ni le chiffre. */
export const NOTIFICATION_DU_RAPPEL = { titre: 'Un engagement du 1er', corps: 'À honorer : Finances › L’équilibre.' };

/** Le mot rendu au toucher « Versée ». */
export function texteApresVersee(o: { mois: string; dimeXof: number; deja: boolean }): string {
  if (o.deja) return `La dîme de ${moisDit(o.mois)} est déjà notée versée.`;
  return `Notée versée : la dîme de ${moisDit(o.mois)}, ${francsDime(o.dimeXof)}. La paroisse, le moyen et la pièce se complètent au Trône, Finances › L’équilibre.`;
}
export const TEXTE_DIME_INTROUVABLE = 'Cette dîme n’est plus à verser au Trône. Rien n’est noté.';

/** LA LIGNE DU CONSEIL DU MATIN : sans le mot, sans le chiffre. Elle paraît tant
    que la dîme du mois d'avant, arrêtée, attend son versement. */
export const LIGNE_DU_CONSEIL = 'Un engagement du 1er à honorer.';
export function ligneDuConseil(o: { moisCourant: string; dime?: DimeGardee | null; verseXof: number }): string | null {
  const d = o.dime;
  if (!d || d.mois !== moisPrecedent(o.moisCourant) || d.etat !== 'arretee' || !(d.dimeXof > 0)) return null;
  return Math.round(o.verseXof) < d.dimeXof ? LIGNE_DU_CONSEIL : null;
}

/* ── LES LIGNES QU'ON ÉCRIT ───────────────────────────────────────────────── */

/** Ce que dit un versement de dîme, en plus d'un prélèvement. */
export type DetailDuVersement = { mois: string; paroisse?: string; moyen?: string; piece?: string; par: string; le: string };

/** LE VERSEMENT : un prélèvement du souverain, motif « Dîme ». La provenance est
    la Maison (l'argent sort de l'enveloppe du Coffre ou d'une caisse). */
export function versementDeLaDime(o: {
  branchId: string; mois: string; dimeXof: number; date: string; paroisse?: string; moyen?: string; piece?: string; par: string; le: string;
}): { id: string; branchId: string; date: string; beneficiaire: string; motif: string; note: string; amountXof: number; provenance: 'maison'; dime: DetailDuVersement } {
  const court = (s?: string) => String(s ?? '').trim().slice(0, 80);
  const paroisse = court(o.paroisse);
  const moyen = court(o.moyen);
  const piece = court(o.piece);
  return {
    id: idDuVersementDeLaDime(o.branchId, o.mois),
    branchId: o.branchId,
    date: o.date,
    beneficiaire: paroisse || 'Paroisse',
    motif: MOTIF_DE_LA_DIME,
    note: `Dîme de ${moisDit(o.mois)}`,
    amountXof: Math.max(0, Math.round(o.dimeXof)),
    provenance: 'maison',
    dime: { mois: o.mois, ...(paroisse ? { paroisse } : {}), ...(moyen ? { moyen } : {}), ...(piece ? { piece } : {}), par: o.par, le: o.le },
  };
}

/** LA SORTIE DU COFFRE au versement : ce que l'enveloppe porte pour ce mois, pas plus. */
export function sortieDuCoffre(o: { branchId: string; mois: string; montantXof: number; date: string; paroisse?: string }): {
  id: string; branchId: string; kind: 'virement'; amountXof: number; date: string; bank: string; note: string; origine: 'reserve'; enveloppe: 'dime';
} | null {
  const montant = Math.round(o.montantXof);
  if (!(montant > 0)) return null;
  return {
    id: idDeLaSortieDuCoffre(o.branchId, o.mois), branchId: o.branchId, kind: 'virement', amountXof: montant, date: o.date,
    bank: String(o.paroisse ?? '').trim().slice(0, 80) || 'Paroisse', note: `Réserve · Dîme · versée (${moisDit(o.mois)})`,
    origine: 'reserve', enveloppe: 'dime',
  };
}

/** CE QUE L'ENVELOPPE PORTE POUR UN MOIS : sa mise de côté moins sa sortie. */
export function auCoffrePourLeMois(lignes: readonly { id?: unknown; kind?: unknown; amountXof?: unknown; enveloppe?: unknown }[], branchId: string, mois: string): number {
  const dot = idDeLaMiseDeCote(branchId, mois);
  const sortie = idDeLaSortieDuCoffre(branchId, mois);
  let n = 0;
  for (const l of lignes) {
    if (l.enveloppe !== 'dime') continue;
    const x = Math.round(Number(l.amountXof) || 0);
    if (l.id === dot && l.kind === 'depot') n += x;
    else if (l.id === sortie) n -= x;
  }
  return Math.max(0, n);
}

/** CE QUI A ÉTÉ VERSÉ POUR UN MOIS : les versements de dîme qui l'acquittent. */
export const verseePourLeMois = (prelevements: readonly { id?: unknown; motif?: unknown; date?: unknown; amountXof?: unknown; branchId?: unknown; dime?: { mois?: unknown } | null }[], branchId: string, mois: string): number =>
  Math.round(prelevements
    .filter((p) => (p.branchId === undefined || p.branchId === branchId) && estUneDime(p) && moisAcquitte(p) === mois)
    .reduce((s, p) => s + (Number(p.amountXof) || 0), 0));

/* ⟨/dime⟩ */
