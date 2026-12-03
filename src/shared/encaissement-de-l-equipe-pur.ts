/* L'ENCAISSEMENT PAR L'ÉQUIPE — lot 3 des demandes de l'équipe à Opale,
   3 décembre 2026.

   « Awa 22000F espèces dont 2000 pourboire, fini à 11h15 » : un membre de
   l'équipe écrit au numéro de la Maison. Opale lit le message (le même appel
   à Claude que les lots 1 et 2, le geste `encaisser`), la Maison retrouve le
   rendez-vous DU JOUR dans le code, lit le reste de sa pièce, et répond par
   un récapitulatif avec Confirmer et Corriger. RIEN NE S'INSCRIT AVANT
   « CONFIRMER ».

   LA PIÈCE : le serveur ne connaît pas le tarif d'une tête. Sans pièce, la
   déclaration attend (`a-preparer`) qu'un poste du Trône ouvert l'écrive
   (useLesEncaissementsDeLEquipe, le même geste que « J'ai terminé ») ; la
   base appelle alors whatsapp-automate, qui envoie le récapitulatif.

   L'ARGENT (précision de Yéman, 3 décembre) : « Momo, c'est tous les MTN
   confondus » — MoMoPay Maison MND, MTN Collection, MoMo Privé, tous à la
   Maison. Seuls les espèces, et un MoMo envoyé sur le numéro PERSONNEL de
   qui écrit (s'il le dit), sont « à remettre par <prénom> » : une ligne
   `tpe_especes` que la direction encaisse au TPE de poche. Le MoMo de la
   Maison (3b) attend la référence MTN de L12. L'intégration s'inscrit seule.

   L'ÉCART se calcule toujours sur le reste réel de la pièce (l'acompte, une
   remise famille ou un code le changent), jamais sur le prix seul.

   Ce bloc est recopié dans whatsapp-automate entre ses repères par
   `node scripts/terminer-copie-serveur.mjs` ; le banc
   verifie-l-encaissement-de-l-equipe et les douze lunes (R8) les comparent.
   Exemples fictifs seulement (dépôt public). */
import { PREFIXE_DE_LA_DEMANDE, accordDuNomDem, heureDeLaDemande, heureValideDem, minutesDem, motsDuNomDem, nomCourtDem, sansAccentsDem } from './demandes-de-l-equipe-pur';

/* ⟨encaissement-de-l-equipe⟩ */
/** Le moyen dit : espèces, MoMo de la Maison, MoMo sur le numéro de qui
    écrit, le lien de règlement (l'intégration), ou rien. */
export type MoyenDitEnc = 'especes' | 'momo' | 'momo-employe' | 'lien' | 'inconnu';
/** Le compte MTN de la Maison, quand il est dit. */
export type CompteDitEnc = 'momopay' | 'momo-prive' | '';
export type EncaissementLu = {
  /** Tout l'argent reçu, pourboire compris ; 0 quand il n'est pas dit. */
  montantXof: number;
  moyen: MoyenDitEnc;
  compte: CompteDitEnc;
  /** Le pourboire dit, compris dans le montant. */
  pourboireXof: number;
  /** La remise dite, en francs ou en pourcentage (jamais les deux). */
  remiseXof: number;
  remisePct: number;
  /** La référence MTN, ou un mot (le nom de l'expéditrice). */
  reference: string;
  /** L'heure de fin dite (« fini à 11h15 »), HH:MM. */
  finDite?: string;
};

/** Un montant au-delà ne se lit pas : une faute de frappe, pas un rituel. */
export const MONTANT_MAX_ENC = 2_000_000;
/** La remise, 50 % au plus, en francs comme en pourcentage (la règle la plus stricte). */
export const PLAFOND_DE_LA_REMISE_PCT = 50;
/** Une réservation du poste qui n'aboutit pas se reprend après 90 secondes. */
export const ATTENTE_DU_POSTE_MS = 90_000;
/** Les états d'une déclaration encore ouverte (une seule par rendez-vous). */
export const ETATS_OUVERTS_ENC = ['a-preparer', 'prepare', 'a-confirmer', 'a-poser-le-geste', 'geste-pose'] as const;

const entierEnc = (x: unknown): number => {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(/[\s  ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

/** CE QUE CLAUDE A LU de l'argent, relu par le code. */
export function encaissementLu(brut: unknown): EncaissementLu | null {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const b = brut as Record<string, unknown>;
  const moyens: readonly MoyenDitEnc[] = ['especes', 'momo', 'momo-employe', 'lien'];
  const moyen: MoyenDitEnc = moyens.includes(b.moyen as MoyenDitEnc) ? (b.moyen as MoyenDitEnc) : 'inconnu';
  const compte: CompteDitEnc = b.compte === 'momopay' || b.compte === 'momo-prive' ? b.compte : '';
  const remiseXof = entierEnc(b.remiseXof);
  const fin = heureValideDem(b.finHeure);
  return {
    montantXof: entierEnc(b.montantXof),
    moyen,
    compte,
    pourboireXof: entierEnc(b.pourboireXof),
    remiseXof,
    remisePct: remiseXof > 0 ? 0 : Math.min(entierEnc(b.remisePct), 100),
    reference: String(b.reference ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
    ...(fin ? { finDite: fin } : {}),
  };
}

/** LE TRI D'AVANT CLAUDE : un montant, et un mot d'argent (ou des francs
    écrits). « Bonjour » ne coûte aucun appel. */
export function ressembleAUnEncaissement(texte: unknown): boolean {
  const t = sansAccentsDem(texte).replace(/[’']/g, ' ');
  const montant = /\b\d{1,3}(?:[\s.  ]\d{3})+\b|\b\d{4,7}\b|\b\d{1,4}\s?k\b/.test(t);
  const francs = /\d\s?(f|fcfa|cfa|francs?|xof)\b/.test(t);
  const argent = /\b(especes?|cash|liquide|momo|mtn|mobile money|paye|payee|regle|reglee|encaiss|verse|envoye|recu|pourboire|remise)/.test(t);
  return (montant || francs) && (argent || francs);
}

/** Un rendez-vous du jour tel que l'encaissement le voit. */
export type RdvDuJourEnc = {
  id: string; time: string; status: string; clientId: string; nom: string; prenomUsage?: string;
  serviceIds: string[]; updatedAt: string;
};
export type LeRdvDuJourEnc =
  | { genre: 'introuvable' }
  | { genre: 'plusieurs'; rdvs: RdvDuJourEnc[] }
  | { genre: 'un'; rdv: RdvDuJourEnc };

/** LE RENDEZ-VOUS ENCAISSÉ : un rendez-vous d'aujourd'hui, confirmé (ou
    honoré qui doit encore), désigné par le nom (la meilleure note seulement)
    et l'heure dite ; sans nom, l'heure seule. Un confirmé passe devant un
    honoré. Trois au plus à départager. */
export function leRendezVousDuJourEnc(o: { cliente: string; heure?: string; rdvs: readonly RdvDuJourEnc[] }): LeRdvDuJourEnc {
  let vus = o.rdvs.filter((r) => r.status === 'confirmé' || r.status === 'honoré');
  if (motsDuNomDem(o.cliente).length > 0) {
    const notes = vus.map((r) => ({ r, n: accordDuNomDem(o.cliente, r.nom, r.prenomUsage) })).filter((x) => x.n > 0);
    const meilleure = Math.max(0, ...notes.map((x) => x.n));
    vus = notes.filter((x) => x.n === meilleure).map((x) => x.r);
    if (o.heure) {
      const aLHeure = vus.filter((r) => r.time === o.heure);
      if (aLHeure.length > 0) vus = aLHeure;
    }
  } else if (o.heure) {
    vus = vus.filter((r) => r.time === o.heure);
  } else {
    return { genre: 'introuvable' };
  }
  if (vus.some((r) => r.status === 'confirmé')) vus = vus.filter((r) => r.status === 'confirmé');
  vus = [...vus].sort((a, b) => minutesDem(a.time) - minutesDem(b.time));
  if (vus.length === 0) return { genre: 'introuvable' };
  if (vus.length === 1) return { genre: 'un', rdv: vus[0] };
  return { genre: 'plusieurs', rdvs: vus.slice(0, 3) };
}

/** LA PIÈCE, telle que le serveur la relit (les calculs de finance.ts,
    comme resteDeLaPieceDeLaFin ; le banc les rejoue côte à côte). */
export type PieceEnc = {
  id: string; kind?: string; status?: string; date?: string; apptId?: string;
  lines?: { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }[];
  globalDiscountPct?: number; globalDiscountXof?: number; payments?: { amountXof?: number }[];
};
const nombreEnc = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);
export function resteDeLaPieceEnc(p: PieceEnc): number {
  const sous = (p.lines ?? []).reduce((s, l) => s + Math.max(0, nombreEnc(l.qty) * nombreEnc(l.unitXof) * (1 - nombreEnc(l.discountPct) / 100) - nombreEnc(l.discountXof)), 0);
  const total = Math.max(0, Math.round(sous * (1 - nombreEnc(p.globalDiscountPct) / 100)) - nombreEnc(p.globalDiscountXof));
  const regle = p.payments && p.payments.length > 0 ? p.payments.reduce((s, v) => s + nombreEnc(v.amountXof), 0) : p.status === 'payée' ? total : 0;
  return Math.max(0, total - regle);
}
/** La pièce du rendez-vous : une facture qui le porte, jamais annulée ;
    celle qui doit encore d'abord, puis la plus récente. */
export function laPieceDuRdvEnc<P extends PieceEnc>(pieces: readonly P[], rdvId: string): P | null {
  const siennes = pieces.filter((p) => p && p.apptId === rdvId && (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');
  if (!siennes.length) return null;
  return [...siennes].sort((a, b) => (resteDeLaPieceEnc(b) > 0 ? 1 : 0) - (resteDeLaPieceEnc(a) > 0 ? 1 : 0) || String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
}

export type PartageEnc =
  | { cas: 'deja-regle' }
  | { cas: 'juste'; noteXof: number; pourboireXof: number; remiseXof: number }
  | { cas: 'surplus'; noteXof: number; ecartXof: number; pourboireXof: number; remiseXof: number }
  | { cas: 'manque'; noteXof: number; ecartXof: number; pourboireXof: number; remiseXof: number; remisePossible: boolean }
  | { cas: 'remise-a-la-direction'; remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise' };

/** LE PLAFOND D'UNE REMISE, en francs : 50 % du reste. */
export const plafondDeLaRemiseEnc = (resteXof: number, plafondPct = PLAFOND_DE_LA_REMISE_PCT): number =>
  Math.max(0, Math.floor((Math.max(0, resteXof) * plafondPct) / 100));

/** LE PARTAGE DE LA DÉCLARATION, sur le reste réel de la pièce : la note
    (le montant moins le pourboire dit) face au dû (le reste moins la remise
    dite). Une remise au-delà de 50 %, en francs comme en pourcentage, ou une
    seconde remise : la direction. */
export function partageDeLaDeclaration(o: {
  resteXof: number; montantXof: number; pourboireXof: number; remiseXof: number; remisePct: number; remiseDejaLa: boolean; plafondPct?: number;
}): PartageEnc {
  const reste = Math.max(0, Math.round(o.resteXof));
  if (reste <= 0) return { cas: 'deja-regle' };
  const plafondPct = o.plafondPct ?? PLAFOND_DE_LA_REMISE_PCT;
  const plafondXof = plafondDeLaRemiseEnc(reste, plafondPct);
  const remiseXof = o.remiseXof > 0 ? Math.round(o.remiseXof) : o.remisePct > 0 ? Math.round((reste * o.remisePct) / 100) : 0;
  if (remiseXof > 0) {
    if (o.remiseDejaLa) return { cas: 'remise-a-la-direction', remiseXof, plafondXof, pourquoi: 'deja-une-remise' };
    if (o.remisePct > plafondPct || remiseXof > plafondXof) return { cas: 'remise-a-la-direction', remiseXof, plafondXof, pourquoi: 'plafond' };
  }
  const pourboireXof = Math.max(0, Math.round(o.pourboireXof));
  const noteXof = Math.max(0, Math.round(o.montantXof) - pourboireXof);
  const du = reste - remiseXof;
  if (noteXof === du) return { cas: 'juste', noteXof, pourboireXof, remiseXof };
  if (noteXof > du) return { cas: 'surplus', noteXof: du, ecartXof: noteXof - du, pourboireXof, remiseXof };
  const ecartXof = du - noteXof;
  return { cas: 'manque', noteXof, ecartXof, pourboireXof, remiseXof, remisePossible: remiseXof === 0 && !o.remiseDejaLa && ecartXof <= plafondXof };
}

/** « 22 000 F ». */
export const francsEnc = (xof: number): string => `${String(Math.round(xof)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;

/** Le moyen « à remettre » : espèces, ou un MoMo reçu sur son propre numéro. */
export type MoyenARemettreEnc = 'especes' | 'mtn-employe';
export const moyenARemettreEnc = (m: MoyenDitEnc): MoyenARemettreEnc | null =>
  (m === 'especes' ? 'especes' : m === 'momo-employe' ? 'mtn-employe' : null);
/** Un MoMo reçu sur un compte de la Maison (lot 3b) : il se pose sur la pièce. */
export type MoyenMaisonEnc = 'mtn-momopay' | 'mtn-prive';
/** Le moyen d'un encaissement qui s'inscrit : à remettre, ou sur un compte de la Maison. */
export type MoyenEnc = MoyenARemettreEnc | MoyenMaisonEnc;
/** « en espèces », « par MoMo, sur le numéro de Gérard », « par MoMo, sur MoMoPay Maison MND ». */
export const moyenDitEnc = (m: MoyenEnc, parQui: string): string =>
  (m === 'especes' ? 'en espèces' : m === 'mtn-employe' ? `par MoMo, sur le numéro de ${parQui || 'qui l’a reçu'}`
    : `par MoMo, sur ${compteDuMoyenEnc(m)?.dit ?? 'un compte de la Maison'}`);

/** L'heure à Cotonou (UTC+1) d'un instant, HH:MM : la fin d'un rituel
    quand le message ne la dit pas. */
export const heureDeCotonouEnc = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(11, 16);

/** L'identifiant d'une déclaration : le rendez-vous, et l'instant. */
export const idDeLEncaissement = (rdvId: string, ms: number): string => `enc-${rdvId}-${Math.max(0, Math.floor(ms)).toString(36)}`;
const ID_DE_L_ENC = /^enc-[A-Za-z0-9_.:-]{1,160}$/;
export const estUnIdDEncaissement = (id: unknown): boolean => ID_DE_L_ENC.test(String(id ?? ''));

export type GesteDuBoutonEnc = 'confirmer' | 'corriger' | 'pourboire' | 'erreur' | 'reste-du' | 'remise';
const LETTRES_ENC: Record<GesteDuBoutonEnc, string> = { confirmer: 'E', corriger: 'K', pourboire: 'T', erreur: 'Z', 'reste-du': 'U', remise: 'G' };

/** « MND:EQ|E|<déclaration> » : sans état, la déclaration porte tout. */
export const idDuBoutonDeLEncaissement = (geste: GesteDuBoutonEnc, id: string): string => `${PREFIXE_DE_LA_DEMANDE}${LETTRES_ENC[geste]}|${id}`;

/** Un bouton de l'encaissement, relu ; `null` pour tout autre identifiant. */
export function lisLeBoutonDeLEncaissement(brut: unknown): { geste: GesteDuBoutonEnc; id: string } | null {
  const s = String(brut ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p.length !== 2 || !ID_DE_L_ENC.test(p[1])) return null;
  const geste = (Object.keys(LETTRES_ENC) as GesteDuBoutonEnc[]).find((g) => LETTRES_ENC[g] === p[0]);
  return geste ? { geste, id: p[1] } : null;
}

/** LE POSTE PRÉPARE : une déclaration qui attend sa pièce (ou son geste),
    jamais réservée, ou réservée depuis 90 secondes sans aboutir. */
export function encaissementAPreparer(l: { etat?: unknown; reserve_le?: unknown }, maintenantMs: number): boolean {
  if (l.etat !== 'a-preparer' && l.etat !== 'a-poser-le-geste') return false;
  if (typeof l.reserve_le !== 'string' || !l.reserve_le) return true;
  const t = Date.parse(l.reserve_le);
  return !Number.isFinite(t) || maintenantMs - t >= ATTENTE_DU_POSTE_MS;
}

/* ── LOT 3c : L'ÉCART ET LA REMISE (3 décembre 2026) ───────────────────── */
/** Le choix de l'équipe devant un écart : un surplus est un pourboire ou une
    erreur ; un manque reste dû ou devient une remise. */
export type ChoixEnc = 'pourboire' | 'erreur' | 'reste-du' | 'remise';
export const estUnChoixEnc = (x: unknown): x is ChoixEnc => x === 'pourboire' || x === 'erreur' || x === 'reste-du' || x === 'remise';

/** UNE REMISE PORTE DÉJÀ CE RENDEZ-VOUS (la règle « une seule remise », comme
    remisesDuRdv de cloture-du-jour-pur, que le banc rejoue) : un code, la
    famille, une remise à la main, un geste, une abonnée, des prix convenus ;
    et sur sa pièce, un geste de la Maison ou une remise. */
export function remiseDejaLaEnc(a: Record<string, unknown> | null | undefined, piece?: (PieceEnc & { gesteDeLaMaison?: unknown }) | null, prixConvenus?: unknown): boolean {
  const r = a ?? {};
  const n = (x: unknown): number => Math.max(0, Number(x) || 0);
  const famille = n(r.remiseFamilleXof);
  const comptoir = n(r.remiseDuComptoirXof);
  const code = !!(r.codeOffre || r.offreId) || comptoir > 0;
  const lignes = !(r.codeOffre || r.offreId) && Array.isArray(r.remisesLignes)
    && (r.remisesLignes as unknown[]).some((x) => !!x && typeof x === 'object' && (n((x as { pct?: unknown }).pct) > 0 || n((x as { xof?: unknown }).xof) > 0));
  const main = (!r.remiseFamille && n(r.discountPct) > 0) || n(r.discountXof) - famille - comptoir > 0 || lignes || !!r.forfait;
  const surLeRdv = code || !!r.remiseFamille || famille > 0 || main || !!r.sinsinOffert || !!(r.subId || r.coverKind) || !!prixConvenus;
  const surLaPiece = !!piece && (!!piece.gesteDeLaMaison || n(piece.globalDiscountXof) > 0 || n(piece.globalDiscountPct) > 0
    || (piece.lines ?? []).some((l) => n(l.discountPct) > 0 || n(l.discountXof) > 0));
  return surLeRdv || surLaPiece;
}

/** CE QUI S'INSCRIT, une fois l'écart tranché : la note posée sur la pièce, le
    pourboire, l'erreur (rendue à la direction, jamais sur la pièce), la
    remise (posée au Trône), le reste dû. `null` : un écart attend son choix. */
export type ArreteEnc = { noteXof: number; pourboireXof: number; erreurXof: number; remiseXof: number; resteDuXof: number; totalXof: number };
export function arreteDeLaDeclaration(p: PartageEnc, choix?: unknown): ArreteEnc | null {
  const fait = (noteXof: number, pourboireXof: number, erreurXof: number, remiseXof: number, resteDuXof: number): ArreteEnc =>
    ({ noteXof, pourboireXof, erreurXof, remiseXof, resteDuXof, totalXof: noteXof + pourboireXof + erreurXof });
  if (p.cas === 'juste') return fait(p.noteXof, p.pourboireXof, 0, p.remiseXof, 0);
  if (p.cas === 'surplus') {
    if (choix === 'pourboire') return fait(p.noteXof, p.pourboireXof + p.ecartXof, 0, p.remiseXof, 0);
    if (choix === 'erreur') return fait(p.noteXof, p.pourboireXof, p.ecartXof, p.remiseXof, 0);
    return null;
  }
  if (p.cas === 'manque') {
    if (choix === 'reste-du') return fait(p.noteXof, p.pourboireXof, 0, p.remiseXof, p.ecartXof);
    if (choix === 'remise' && p.remisePossible) return fait(p.noteXof, p.pourboireXof, 0, p.ecartXof, 0);
    return null;
  }
  return null;
}

/** LE RÉCAPITULATIF, avant « Confirmer ». */
export function texteDuRecapitulatifEnc(o: {
  qui: string; heureRdv: string; rituel: string; noteXof: number; pourboireXof: number;
  moyen: MoyenEnc; parQui: string; finDite: string;
  remiseXof?: number; erreurXof?: number; resteDuXof?: number; momo?: MomoEnc | null;
}): string {
  const total = o.noteXof + o.pourboireXof + (o.erreurXof ?? 0);
  const remise = o.remiseXof ?? 0;
  const maison = estUnMoyenDeLaMaisonEnc(o.moyen);
  return [
    `Encaisser le rendez-vous de ${o.qui} (${heureDeLaDemande(o.heureRdv)}${o.rituel ? `, ${o.rituel}` : ''}) :`,
    ...(remise > 0 ? [`· remise de la Maison : ${francsEnc(remise)} ;`] : []),
    `· sa note${remise > 0 ? ', remise faite' : ''} : ${francsEnc(o.noteXof)}, réglée ${moyenDitEnc(o.moyen, o.parQui)} ;`,
    ...((o.resteDuXof ?? 0) > 0 ? [`· il restera dû : ${francsEnc(o.resteDuXof ?? 0)}, sur sa pièce ;`] : []),
    ...(o.pourboireXof > 0 ? [`· pourboire : ${francsEnc(o.pourboireXof)} ;`] : []),
    ...((o.erreurXof ?? 0) > 0 ? [maison
      ? `· reçu en trop : ${francsEnc(o.erreurXof ?? 0)}, sur le compte de la Maison : la direction le rendra ;`
      : `· reçu en trop : ${francsEnc(o.erreurXof ?? 0)}, à rendre à la direction ;`] : []),
    ...(maison && o.momo ? [`· ${referenceDiteEnc(o.momo)} ;`] : []),
    `· fin du rituel : ${heureDeLaDemande(o.finDite)}.`,
    maison
      ? `Inscrit sur sa pièce : ${francsEnc(o.noteXof + o.pourboireXof)}.`
      : `À remettre par ${o.parQui} à la direction : ${francsEnc(total)}.`,
    remise > 0
      ? 'Touchez « Confirmer » : la remise se pose au Trône, puis l’encaissement s’inscrit et le rendez-vous passe honoré.'
      : 'Touchez « Confirmer » pour l’inscrire : le rendez-vous passe honoré.',
  ].join('\n');
}

/** Un surplus non dit : pourboire, ou erreur ? */
export const texteDuSurplusEnc = (o: { qui: string; recuXof: number; noteXof: number; ecartXof: number }): string =>
  `Pour ${o.qui}, ${francsEnc(o.recuXof)} reçus pour une note de ${francsEnc(o.noteXof)} : les ${francsEnc(o.ecartXof)} de plus sont-ils un pourboire, ou une erreur à rendre ?`;

/** Un manque non dit : reste dû, ou remise ? */
export const texteDuManqueEnc = (o: { qui: string; recuXof: number; noteXof: number; ecartXof: number; remisePossible: boolean }): string =>
  `Pour ${o.qui}, ${francsEnc(o.recuXof)} reçus pour une note de ${francsEnc(o.noteXof)} : il manque ${francsEnc(o.ecartXof)}. ${o.remisePossible
    ? 'Restent-ils dus, ou est-ce une remise de la Maison ?'
    : 'Ils restent dus : une remise au-delà de la moitié, ou une seconde remise, se demande à la direction.'}`;

/** Une remise hors règle (au-delà de 50 %, ou une seconde). */
export const texteDeLaRemiseHorsRegleEnc = (o: { qui: string; remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise' }): string =>
  `${o.pourquoi === 'plafond'
    ? `Une remise de ${francsEnc(o.remiseXof)} pour ${o.qui} dépasse la moitié de sa note (${francsEnc(o.plafondXof)} au plus).`
    : `Le rendez-vous de ${o.qui} porte déjà une remise : une seconde ne s’accorde pas ici.`} Elle se demande à la direction : rien n’est inscrit.`;

/** Le reste relu après la remise n'est pas celui attendu (la pièce a changé au Trône). */
export const TEXTE_NOTE_CHANGEE_ENC = 'La note a changé au Trône pendant que la remise se posait : rien n’est inscrit. Réécrivez l’encaissement.';

/** La remise attend un poste du Trône. */
export const TEXTE_REMISE_AU_TRONE_ENC = 'C’est confirmé : la remise se pose au Trône, puis l’encaissement s’inscrit. Je vous écris dès que c’est fait.';

/** C'est inscrit. */
export function texteCestInscritEnc(o: {
  qui: string; noteXof: number; pourboireXof: number; moyen: MoyenEnc; parQui: string; finDite: string; honore: boolean;
  erreurXof?: number; remiseXof?: number; resteDuXof?: number; momo?: MomoEnc | null;
}): string {
  const total = o.noteXof + o.pourboireXof + (o.erreurXof ?? 0);
  const dont = [
    ...(o.pourboireXof > 0 ? [`${francsEnc(o.pourboireXof)} de pourboire`] : []),
    ...((o.erreurXof ?? 0) > 0 ? [`${francsEnc(o.erreurXof ?? 0)} reçus en trop`] : []),
  ];
  const maison = estUnMoyenDeLaMaisonEnc(o.moyen);
  return [
    maison
      ? `C’est inscrit : ${o.qui}, ${francsEnc(o.noteXof + o.pourboireXof)} ${moyenDitEnc(o.moyen, o.parQui)}${o.pourboireXof > 0 ? ` (dont ${francsEnc(o.pourboireXof)} de pourboire)` : ''}, sur sa pièce.`
      : `C’est inscrit : ${o.qui}, ${francsEnc(total)} ${moyenDitEnc(o.moyen, o.parQui)}${dont.length ? ` (dont ${dont.join(' et ')})` : ''}, à remettre par vous à la direction.`,
    ...(maison && o.momo ? [o.momo.aPointer ? 'Sans référence MTN : la ligne se pointera ce soir.' : `Référence MTN ${o.momo.ref}.`] : []),
    ...(maison && (o.erreurXof ?? 0) > 0 ? [`Les ${francsEnc(o.erreurXof ?? 0)} reçus en trop restent sur le compte de la Maison : la direction le sait et les rendra.`] : []),
    ...((o.remiseXof ?? 0) > 0 ? [`La remise de ${francsEnc(o.remiseXof ?? 0)} est posée sur sa pièce.`] : []),
    ...((o.resteDuXof ?? 0) > 0 ? [`Il reste ${francsEnc(o.resteDuXof ?? 0)} dû sur sa pièce.`] : []),
    o.honore
      ? `Le rendez-vous est honoré, fini à ${heureDeLaDemande(o.finDite)}.`
      : 'Le rendez-vous n’a pas pu passer honoré : faites-le au Trône.',
  ].join('\n');
}

/** L'alerte à la direction : qui, la cliente (son prénom), le montant, à remettre, et ce qui sort de l'ordinaire. */
export const alerteDeLEncaissementEnc = (o: {
  parQui: string; prenom: string; totalXof: number; moyen: MoyenEnc; erreurXof?: number; remiseXof?: number; resteDuXof?: number; momo?: MomoEnc | null;
}): { titre: string; corps: string; url: string } => {
  const maison = estUnMoyenDeLaMaisonEnc(o.moyen);
  return {
    titre: `Encaissé par ${o.parQui || 'l’équipe'}`,
    corps: [
      maison
        ? `${o.prenom || 'Une cliente'}, ${francsEnc(o.totalXof)} par MoMo sur ${compteDuMoyenEnc(o.moyen)?.dit ?? 'un compte de la Maison'}, ${o.momo && !o.momo.aPointer ? `réf. ${o.momo.ref}` : 'sans référence, à pointer ce soir'}`
        : `${o.prenom || 'Une cliente'}, ${francsEnc(o.totalXof)} ${o.moyen === 'especes' ? 'en espèces' : 'par MoMo sur son numéro'}, à remettre`,
      ...((o.erreurXof ?? 0) > 0 ? [maison ? `dont ${francsEnc(o.erreurXof ?? 0)} reçus en trop, à rendre` : `dont ${francsEnc(o.erreurXof ?? 0)} reçus en trop`] : []),
      ...((o.remiseXof ?? 0) > 0 ? [`remise ${francsEnc(o.remiseXof ?? 0)}`] : []),
      ...((o.resteDuXof ?? 0) > 0 ? [`reste dû ${francsEnc(o.resteDuXof ?? 0)}`] : []),
    ].join(', '),
    url: maison ? '/trone/#/caisse' : '/trone/#/tpe-de-poche',
  };
};

/** Le rendez-vous du jour n'est pas trouvé. */
export const texteIntrouvableEnc = (cherche: string): string =>
  `Je ne trouve aucun rendez-vous d’aujourd’hui ${cherche ? `pour « ${cherche} »` : 'à cette heure'}. Écrivez son prénom et son nom comme sur sa fiche, ou l’heure du rendez-vous.`;

/** Plusieurs rendez-vous du jour répondent. */
export function texteDesRendezVousDuJourEnc(o: { cherche: string; rdvs: readonly { nom: string; prenomUsage?: string; time: string }[] }): string {
  const lignes = o.rdvs.map((r, i) => `${i + 1}. ${nomCourtDem(r.nom, r.prenomUsage)}, ${heureDeLaDemande(r.time)}`);
  return [`Plusieurs rendez-vous d’aujourd’hui répondent à « ${o.cherche || 'cette heure'} » :`, ...lignes, 'Réécrivez l’encaissement avec son nom entier ou l’heure du rendez-vous.'].join('\n');
}

export const TEXTE_SANS_MONTANT_ENC = 'Quel montant a-t-elle réglé ? Écrivez-le avec le moyen, par exemple « Awa 20000F espèces ».';
export const TEXTE_SANS_MOYEN_ENC = 'Comment a-t-elle réglé ? Réécrivez avec le montant : espèces, MoMo de la Maison, ou « MoMo sur mon numéro ».';
export const TEXTE_POURBOIRE_ILLISIBLE_ENC = 'Le pourboire dépasse le montant reçu : réécrivez le montant reçu en entier, pourboire compris.';
export const TEXTE_MOMO_MAISON_ENC = 'Un MoMo reçu sur un compte de la Maison (MoMoPay ou MoMo Privé) s’inscrit encore au Trône pour l’instant : rien n’est inscrit.';
export const TEXTE_LIEN_PAS_VU_ENC = 'Je ne vois pas encore ce paiement : il s’inscrit seul dès que MTN le confirme.';
export const texteDejaRegleEnc = (qui: string): string => `Le rendez-vous de ${qui} est déjà réglé : rien n’est inscrit.`;
export const texteRienARegleEnc = (qui: string): string => `Le rendez-vous de ${qui} ne doit rien (couvert ou offert) : rien n’est inscrit. Honorez-le au Trône.`;
export const texteDejaRemisEnc = (qui: string): string => `Des espèces sont déjà déclarées pour le rendez-vous de ${qui} : elles attendent la direction. Rien de plus n’est inscrit.`;
export const TEXTE_AUCUN_TRONE_ENC = 'Aucun Trône n’est ouvert à la Maison : je calcule la note dès qu’un poste s’ouvre et je vous écris.';
export const TEXTE_CORRIGE_ENC = 'Rien n’est inscrit. Réécrivez l’encaissement corrigé, en un message.';
export const TEXTE_PLUS_A_CONFIRMER_ENC = 'Cet encaissement n’attend plus de réponse (déjà inscrit, corrigé ou remplacé) : rien de plus n’est inscrit.';
export const TEXTE_EN_PANNE_ENC = 'Je n’arrive pas à lire le Trône pour l’instant : rien n’est inscrit. Réessayez dans un moment, ou encaissez au Trône.';

/* ── LOT 3b : MTN SUR UN COMPTE DE LA MAISON (3 décembre 2026) ─────────── *
   Un MTN déjà envoyé arrive sur MoMoPay Maison MND OU sur MoMo Privé (le
   compte perso MTN MoMo de la Maison) ; l'équipe dit lequel, sinon Opale le
   demande par deux boutons. Chaque compte garde sa caisse. La référence MTN
   est demandée dans les deux cas (réservée au serveur, 0281), sinon un mot
   (le nom de l'expéditrice) : la ligne se pointera le soir. Le versement se
   pose par la porte unique (`verse_sur_la_piece`, 0266), jamais l'erreur. */

/** UN COMPTE MTN DE LA MAISON : son bouton, sa caisse et le moyen que le
    comptoir écrit (« MTN MoMo » dans « MoMoPay Maison MND », « MoMo Privé »
    dans « MoMo Privé », lus en base le 3 décembre 2026). */
export type CompteMtnEnc = {
  compte: Exclude<CompteDitEnc, ''>; moyen: MoyenMaisonEnc; lettre: string; titre: string; dit: string; method: string; cashbox: string;
};
/** LES COMPTES PROPOSÉS quand l'équipe ne dit pas lequel. Retirer MoMo
    Privé : retirer sa ligne ; un seul compte, et plus aucune question. */
export const COMPTES_MTN_DE_LA_MAISON_ENC: readonly CompteMtnEnc[] = [
  { compte: 'momopay', moyen: 'mtn-momopay', lettre: 'M', titre: 'MoMoPay', dit: 'MoMoPay Maison MND', method: 'MTN MoMo', cashbox: 'MoMoPay Maison MND' },
  { compte: 'momo-prive', moyen: 'mtn-prive', lettre: 'V', titre: 'MoMo Privé', dit: 'MoMo Privé, le compte de la Maison', method: 'MoMo Privé', cashbox: 'MoMo Privé' },
];
export const estUnMoyenDeLaMaisonEnc = (m: unknown): m is MoyenMaisonEnc => m === 'mtn-momopay' || m === 'mtn-prive';
export const compteDuMoyenEnc = (m: unknown, comptes: readonly CompteMtnEnc[] = COMPTES_MTN_DE_LA_MAISON_ENC): CompteMtnEnc | null =>
  comptes.find((c) => c.moyen === m) ?? null;

/** Le moyen d'une déclaration : à remettre, un compte de la Maison, ou
    `mtn-maison` (MoMo de la Maison, le compte reste à demander). */
export type MoyenDeLaDeclarationEnc = MoyenEnc | 'mtn-maison';
/** LE MOYEN DÉCLARÉ : espèces ou son numéro (à remettre) ; un MoMo de la
    Maison sur le compte dit, ou le seul proposé, sinon à demander. `null` :
    le lien (il s'inscrit seul), rien de dit, ou aucun compte proposé. */
export function moyenDeLaDeclarationEnc(e: { moyen: MoyenDitEnc; compte: CompteDitEnc }, comptes: readonly CompteMtnEnc[] = COMPTES_MTN_DE_LA_MAISON_ENC): MoyenDeLaDeclarationEnc | null {
  const aRemettre = moyenARemettreEnc(e.moyen);
  if (aRemettre) return aRemettre;
  if (e.moyen !== 'momo' || comptes.length === 0) return null;
  const dit = comptes.find((c) => c.compte === e.compte);
  if (dit) return dit.moyen;
  return comptes.length === 1 ? comptes[0].moyen : 'mtn-maison';
}
/** Le moyen écrit sur une déclaration, relu (une ligne d'avant 3b : espèces ou son numéro). */
export const moyenLuEnc = (m: unknown): MoyenDeLaDeclarationEnc =>
  (m === 'mtn-employe' || m === 'mtn-maison' || estUnMoyenDeLaMaisonEnc(m) ? (m as MoyenDeLaDeclarationEnc) : 'especes');

/* La référence, jumelle de reference-mtn-pur.ts (le banc les compare cas par cas). */
const normaliseRefEnc = (s: unknown): string => String(s ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const refPlausibleEnc = (s: unknown): boolean => { const r = normaliseRefEnc(s); return r.length >= 6 && r.length <= 40 && /[0-9]/.test(r); };
const motPropreEnc = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
const motValideEnc = (s: unknown): boolean => (motPropreEnc(s).match(/\p{L}/gu) ?? []).length >= 3;
/** Un numéro de téléphone du Bénin n'est pas une référence. */
const estUnNumeroEnc = (r: string): boolean => /^(229)?01[0-9]{8}$/.test(r);

/** LA RÉFÉRENCE OU LE MOT dans ce que l'équipe écrit (le champ que Claude a
    lu, ou sa réponse à « quelle référence ? ») : un jeton de 6 à 40 lettres
    et chiffres, dont un chiffre (« réf. », « ID » écartés, des chiffres
    espacés rejoints, un numéro de téléphone jamais) ; sinon un mot d'au moins
    trois lettres, le nom de l'expéditrice. `reponse` : un montant en francs
    n'est pas une réponse, c'est un nouvel encaissement. */
export function referenceOuMotEnc(texte: unknown, o: { reponse?: boolean } = {}): { ref?: string; mot?: string } | null {
  const t = String(texte ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 200) return null;
  const plat = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (o.reponse && /\d\s?(f|fcfa|cfa|francs?|xof)\b/.test(plat)) return null;
  const sansMots = plat.replace(/\b(la |le |sa )?(ref|reference|id|transaction|txn|numero|no)\b\.?\s*:?/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^[0-9 .-]+$/.test(sansMots) && refPlausibleEnc(sansMots) && !estUnNumeroEnc(normaliseRefEnc(sansMots))) return { ref: normaliseRefEnc(sansMots) };
  const jetons = sansMots.split(' ').map(normaliseRefEnc).filter((r) => refPlausibleEnc(r) && !estUnNumeroEnc(r)).sort((a, b) => b.length - a.length);
  if (jetons.length > 0) return { ref: jetons[0] };
  return motValideEnc(t) ? { mot: motPropreEnc(t) } : null;
}

/** LA TRACE `momo` DU VERSEMENT, jumelle de `traceMomoAEcrire` (lue « tapée ») :
    une référence réservée prouve ; refusée ou non réservée, seul un mot
    suffit, la référence gardée à côté pour le pointage. */
export type MomoEnc = { ref?: string; lue: 'tapee'; mot?: string; aPointer: boolean; refusee?: 'prise' | 'collecte' };
export function traceMomoEnc(o: { ref?: unknown; reservee?: boolean; refusee?: 'prise' | 'collecte' | null; mot?: unknown }): MomoEnc | null {
  const ref = refPlausibleEnc(o.ref) ? normaliseRefEnc(o.ref) : '';
  const mot = motValideEnc(o.mot) ? motPropreEnc(o.mot) : '';
  if (ref && o.reservee && !o.refusee) return { ref, lue: 'tapee', ...(mot ? { mot } : {}), aPointer: false };
  if (!mot) return null;
  return { ...(ref ? { ref } : {}), lue: 'tapee', mot, aPointer: true, ...(ref && o.refusee ? { refusee: o.refusee } : {}) };
}
/** La trace suffit-elle ? Jumelle de `momoSuffit`. */
export function momoSuffitEnc(t: MomoEnc | null | undefined): boolean {
  if (!t) return false;
  if (!t.aPointer) return !t.refusee && refPlausibleEnc(t.ref);
  return motValideEnc(t.mot);
}
/** « référence MTN : 1234567890 », ou le mot. */
export const referenceDiteEnc = (m: MomoEnc): string => (m.aPointer
  ? `sans référence : au mot « ${m.mot ?? ''} », la ligne se pointera ce soir`
  : `référence MTN : ${m.ref ?? ''}`);

/** LA RÉPONSE DE `reserve_la_reference_mtn`, lue sans confiance (jumelle de `verdictDuServeur`). */
export type RaisonMtnEnc = 'prise' | 'collecte' | 'illisible' | 'sans_versement' | 'sans_piece' | 'equipe' | 'versement_ecrit' | 'pas_a_vous' | 'sans_qui';
export type VerdictMtnEnc = { ok: true; deja: boolean; ref: string } | { ok: false; raison: RaisonMtnEnc; enCours?: boolean };
const RAISONS_MTN_ENC: readonly RaisonMtnEnc[] = ['prise', 'collecte', 'illisible', 'sans_versement', 'sans_piece', 'equipe', 'versement_ecrit', 'pas_a_vous', 'sans_qui'];
export function verdictMtnEnc(data: unknown): VerdictMtnEnc {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (d.ok === true) return { ok: true, deja: d.deja === true, ref: String(d.ref ?? '') };
  const raison = RAISONS_MTN_ENC.includes(d.raison as RaisonMtnEnc) ? (d.raison as RaisonMtnEnc) : 'illisible';
  return { ok: false, raison, ...(raison === 'prise' && d.enCours === true ? { enCours: true } : {}) };
}

/** Qui a déclaré, pour le serveur (`p_par`, 120 signes) : le même à chaque appel. */
export const parDeLaDeclarationEnc = (staffId: string, prenom: string): string => `${staffId} · ${prenom || 'équipe'} (WhatsApp)`.slice(0, 120);
/** L'identifiant du versement : une fois par déclaration (la réservation est idempotente par versement). */
export const idDuVersementEnc = (declarationId: string): string => `equipe-${declarationId}`;

/** LE VERSEMENT POUR LA PORTE (`verse_sur_la_piece`, 0266) : la note et le
    pourboire (jamais l'erreur), la caisse du compte, la trace (le reçu, les
    parts du pourboire, la référence ou le mot) sur la ligne ET sur le
    règlement. Sans registre : rien ne se range « à rapprocher ». */
export function versementDeLEquipeEnc(o: {
  declarationId: string; arrete: ArreteEnc; compte: CompteMtnEnc; momo: MomoEnc; staffId: string; prenom: string; ms: number;
}) {
  const quand = new Date(o.ms).toISOString();
  const local = new Date(o.ms + 3_600_000).toISOString();
  return {
    id: idDuVersementEnc(o.declarationId),
    montantXof: o.arrete.noteXof + o.arrete.pourboireXof,
    pourboireChoisiXof: o.arrete.pourboireXof,
    quand,
    ligne: {
      date: local.slice(0, 10), time: local.slice(11, 16), method: o.compte.method, cashbox: o.compte.cashbox,
      note: `Déclaré par ${o.prenom || 'l’équipe'} sur WhatsApp`, encaissePar: o.prenom || 'l’équipe', trace: { momo: o.momo },
    },
    trace: { payeLe: quand, moyen: 'MTN', parLEquipe: { staffId: o.staffId, prenom: o.prenom, demande: o.declarationId }, momo: o.momo },
    defauts: { payment: o.compte.method, cashbox: o.compte.cashbox },
  };
}

/** LE VERSEMENT RECOPIÉ SUR LE RENDEZ-VOUS, une fois, avec sa pièce (jumelle
    de `rdvRegle`, regler-la-seance-pur, que le banc rejoue). */
export function rdvAvecLeVersementEnc<D extends Record<string, unknown>>(d: D, v: { id: string; amountXof: number; date: string; method: string; cashbox: string }, pieceId: string): D {
  const payes = Array.isArray(d.payments) ? (d.payments as { id?: unknown; amountXof?: unknown }[]) : [];
  if (payes.some((x) => x && x.id === v.id)) return d;
  const deja = payes.length ? payes.reduce((s, x) => s + (Number(x?.amountXof) || 0), 0) : (Number(d.paidXof) || 0);
  return {
    ...d, paidXof: deja + (Number(v.amountXof) || 0),
    payments: [...payes, { id: v.id, amountXof: v.amountXof, date: v.date, method: v.method, cashbox: v.cashbox, invoiceId: pieceId }],
  };
}

/** Un pourboire avec un reste dû ne passe pas la porte (le pourboire n'y
    existe qu'au-delà du reste) : rien ne s'inscrit sur un compte de la Maison. */
export const pourboireEtResteDuEnc = (a: ArreteEnc): boolean => a.resteDuXof > 0 && a.pourboireXof > 0;

/** Les boutons des comptes : « MND:EQ|M|<déclaration> ». */
export const idDuBoutonDuCompteEnc = (c: CompteMtnEnc, id: string): string => `${PREFIXE_DE_LA_DEMANDE}${c.lettre}|${id}`;
/** Un bouton de compte, relu ; `null` pour tout autre. */
export function lisLeBoutonDuCompteEnc(brut: unknown, comptes: readonly CompteMtnEnc[] = COMPTES_MTN_DE_LA_MAISON_ENC): { compte: CompteMtnEnc; id: string } | null {
  const s = String(brut ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p.length !== 2 || !ID_DE_L_ENC.test(p[1])) return null;
  const compte = comptes.find((c) => c.lettre === p[0]);
  return compte ? { compte, id: p[1] } : null;
}

/** Sur quel compte ? */
export const texteDuCompteEnc = (o: { qui: string; recuXof: number }): string =>
  `Pour ${o.qui}, ${francsEnc(o.recuXof)} par MoMo : sur quel compte de la Maison sont-ils arrivés ?`;
/** Ce que l'équipe lit d'une référence refusée. */
export function texteDuRefusMtnEnc(raison: RaisonMtnEnc | 'serveur', enCours?: boolean): string {
  if (raison === 'prise') return enCours
    ? 'Cette référence MTN est déjà réservée pour un autre encaissement en cours.'
    : 'Cette référence MTN est déjà encaissée : un même envoi ne s’encaisse pas deux fois.';
  if (raison === 'collecte') return 'Cette référence est celle d’un paiement par MTN déjà inscrit seul : il ne se note pas une seconde fois.';
  if (raison === 'illisible') return 'Ce n’est pas une référence MTN (six lettres ou chiffres au moins, dont un chiffre).';
  return 'Le Trône n’a pas pu vérifier cette référence.';
}
/** La référence, demandée (après un refus, il le dit d'abord). */
export const texteDeLaReferenceEnc = (o: { qui: string; compte: CompteMtnEnc; refus?: string }): string =>
  `${o.refus ? `${o.refus}\n` : ''}Pour ${o.qui}, sur ${o.compte.dit} : quelle est la référence MTN de l’envoi (sur le SMS de MTN) ? Sans elle, écrivez le nom de l’expéditrice : la ligne se pointera ce soir.`;
export const TEXTE_POURBOIRE_ET_RESTE_DU_ENC = 'Un pourboire avec un reste dû ne s’inscrit pas sur un compte MoMo de la Maison : rien n’est inscrit. Réécrivez sans le pourboire, ou encaissez au Trône.';
export const TEXTE_MOMO_PAS_POSE_ENC = 'Le MoMo n’a pas pu se poser sur sa pièce : rien n’est inscrit. Encaissez-le au Trône.';
export const TEXTE_NOTE_BOUGEE_ENC = 'La note a changé au Trône depuis le récapitulatif : rien n’est inscrit. Réécrivez l’encaissement.';

/* ── LOT 3e : CE QUE VOIT LA DIRECTION (3 décembre 2026) ───────────────── */
/** CE QUE LE RENDEZ-VOUS GARDE DE L'ENCAISSEMENT, à côté de qui et quand
    (`encaissePar`) : combien, comment, et ce qui sort de l'ordinaire
    (l'erreur, la remise, le reste dû, la référence ou le mot). La fiche du
    rendez-vous et « En direct » le lisent. */
export type EncaisseDuRdvEnc = {
  totalXof: number; moyen: MoyenEnc; erreurXof?: number; remiseXof?: number; resteDuXof?: number; ref?: string; aPointer?: boolean;
};
export const encaisseDuRdvEnc = (a: ArreteEnc, moyen: MoyenEnc, momo?: MomoEnc | null): EncaisseDuRdvEnc => ({
  totalXof: a.totalXof, moyen,
  ...(a.erreurXof > 0 ? { erreurXof: a.erreurXof } : {}),
  ...(a.remiseXof > 0 ? { remiseXof: a.remiseXof } : {}),
  ...(a.resteDuXof > 0 ? { resteDuXof: a.resteDuXof } : {}),
  ...(momo?.ref && !momo.aPointer ? { ref: momo.ref } : {}),
  ...(momo?.aPointer ? { aPointer: true } : {}),
});

/* ── LOT 3d : UNE REMISE HORS RÈGLE PART À LA DIRECTION (3 décembre 2026) ── *
   Au-delà de 50 %, ou une seconde remise : la déclaration attend (`aAccorder`
   sur la déclaration, toujours `a-confirmer`) ; la direction répond Accepter
   ou Refuser, par WhatsApp si sa fenêtre de 24 h est ouverte (ou le modèle
   `remise_a_accorder` une fois approuvé), sinon par la carte du Trône. Accordée,
   la remise suit le chemin des autres : le récapitulatif à l'équipe, Confirmer,
   le geste posé au Trône, puis l'inscription. */
export type AccordEnc = { oui: boolean; par: string; le: string; canal: 'whatsapp' | 'trone' };
export type AAccorderEnc = { remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise'; demandeLe: string };
/** « MND:EQ|A|<déclaration> » (Accepter), « MND:EQ|R|<déclaration> » (Refuser). */
export const idDuBoutonDeLAccordEnc = (oui: boolean, id: string): string => `${PREFIXE_DE_LA_DEMANDE}${oui ? 'A' : 'R'}|${id}`;
export function lisLeBoutonDeLAccordEnc(brut: unknown): { oui: boolean; id: string } | null {
  const s = String(brut ?? '');
  if (!s.startsWith(PREFIXE_DE_LA_DEMANDE) || s.length > 256) return null;
  const p = s.slice(PREFIXE_DE_LA_DEMANDE.length).split('|');
  if (p.length !== 2 || (p[0] !== 'A' && p[0] !== 'R') || !ID_DE_L_ENC.test(p[1])) return null;
  return { oui: p[0] === 'A', id: p[1] };
}
/** LE PARTAGE, une remise accordée par la direction : ni le plafond de 50 %, ni « une seule remise ». */
export function partageAvecLAccordEnc(o: Parameters<typeof partageDeLaDeclaration>[0], accord?: unknown): PartageEnc {
  const oui = !!accord && typeof accord === 'object' && (accord as { oui?: unknown }).oui === true;
  return partageDeLaDeclaration(oui ? { ...o, remiseDejaLa: false, plafondPct: 100 } : o);
}
/** À l'équipe : la remise est demandée à la direction. */
export const texteRemiseDemandeeEnc = (o: { qui: string; remiseXof: number; plafondXof: number; pourquoi: 'plafond' | 'deja-une-remise' }): string =>
  `${o.pourquoi === 'plafond'
    ? `Une remise de ${francsEnc(o.remiseXof)} pour ${o.qui} dépasse la moitié de sa note (${francsEnc(o.plafondXof)} au plus).`
    : `Le rendez-vous de ${o.qui} porte déjà une remise.`} Je la demande à la direction : rien n’est inscrit avant sa réponse, je vous écris dès qu’elle a répondu.`;
/** À la direction : la demande, à accepter ou refuser. */
export const texteDeLaDemandeDeRemiseEnc = (o: { parQui: string; qui: string; heureRdv: string; remiseXof: number; resteXof: number; pourquoi: 'plafond' | 'deja-une-remise' }): string =>
  `${o.parQui} demande une remise de ${francsEnc(o.remiseXof)} pour le rendez-vous de ${o.qui} (${heureDeLaDemande(o.heureRdv)}), sur une note de ${francsEnc(o.resteXof)} : ${o.pourquoi === 'plafond' ? 'plus de la moitié' : 'une seconde remise'}. L’accordez-vous ?`;
export const texteRemiseAccordeeEnc = (qui: string, remiseXof: number): string => `La direction accorde la remise de ${francsEnc(remiseXof)} pour ${qui}.`;
export const texteRemiseRefuseeEnc = (qui: string): string => `La direction n’accorde pas la remise pour ${qui} : rien n’est inscrit. Réécrivez l’encaissement (avec un reste dû), ou encaissez au Trône.`;
export const texteAccordNoteEnc = (oui: boolean, qui: string): string => (oui
  ? `C’est noté : la remise pour ${qui} est accordée. L’équipe confirme l’encaissement.`
  : `C’est noté : la remise pour ${qui} est refusée. L’équipe le sait.`);
export const TEXTE_ACCORD_DEJA_ENC = 'Cette remise n’attend plus de réponse (déjà accordée, refusée, ou l’encaissement a été corrigé).';
/* ⟨/encaissement-de-l-equipe⟩ */

/** LA CARTE « REMISES À ACCORDER » du Trône (lot 3d) : une déclaration qui
    attend la direction, dite comme la demande WhatsApp. */
export type DemandeDeRemiseLue = { id: string; etat?: string; reste_vu_xof?: number | null; data?: Record<string, unknown> | null };
export function carteDeLaRemiseAAccorder(l: DemandeDeRemiseLue): { texte: string; remiseXof: number } {
  const d = (l.data ?? {}) as Record<string, unknown>;
  const a = (d.aAccorder ?? {}) as Partial<AAccorderEnc>;
  const remiseXof = Math.max(0, Math.round(Number(a.remiseXof) || 0));
  return {
    remiseXof,
    texte: texteDeLaDemandeDeRemiseEnc({
      parQui: String(d.parQui ?? 'l’équipe'), qui: String(d.qui ?? 'la cliente'), heureRdv: String(d.heureRdv ?? ''),
      remiseXof, resteXof: Math.round(Number(l.reste_vu_xof) || 0), pourquoi: a.pourquoi === 'deja-une-remise' ? 'deja-une-remise' : 'plafond',
    }),
  };
}

/** AVANT D'EFFACER UN RENDEZ-VOUS ENCAISSÉ PAR L'ÉQUIPE SUR WHATSAPP (Trône
    seul, 3 décembre 2026) : en espèces ou sur son numéro, sa ligne ne porte
    ni versement ni pièce, l'argent attend la direction au TPE de poche ; la
    fenêtre « Supprimer ce rendez-vous » le dit (Carnet et fiche). */
export function encaisseParLEquipeAvantDEffacer(a: { encaissePar?: { prenom?: string; moyen?: string } | null } | null | undefined): string {
  const e = a?.encaissePar;
  if (!e?.prenom) return '';
  return estUnMoyenDeLaMaisonEnc(e.moyen)
    ? `Encaissé par ${e.prenom} sur WhatsApp, par MoMo sur ${compteDuMoyenEnc(e.moyen)?.dit ?? 'un compte de la Maison'} : sa pièce et son versement restent.`
    : `Encaissé par ${e.prenom} sur WhatsApp : sa pièce et l’argent à remettre restent, à recevoir au TPE de poche.`;
}
