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
/** « en espèces », « par MoMo, sur le numéro de Gérard ». */
export const moyenDitEnc = (m: MoyenARemettreEnc, parQui: string): string =>
  (m === 'especes' ? 'en espèces' : `par MoMo, sur le numéro de ${parQui || 'qui l’a reçu'}`);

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

/** LE RÉCAPITULATIF, avant « Confirmer ». */
export function texteDuRecapitulatifEnc(o: {
  qui: string; heureRdv: string; rituel: string; noteXof: number; pourboireXof: number;
  moyen: MoyenARemettreEnc; parQui: string; finDite: string;
}): string {
  const total = o.noteXof + o.pourboireXof;
  return [
    `Encaisser le rendez-vous de ${o.qui} (${heureDeLaDemande(o.heureRdv)}${o.rituel ? `, ${o.rituel}` : ''}) :`,
    `· sa note : ${francsEnc(o.noteXof)}, réglée ${moyenDitEnc(o.moyen, o.parQui)} ;`,
    ...(o.pourboireXof > 0 ? [`· pourboire : ${francsEnc(o.pourboireXof)} ;`] : []),
    `· fin du rituel : ${heureDeLaDemande(o.finDite)}.`,
    `À remettre par ${o.parQui} à la direction : ${francsEnc(total)}.`,
    'Touchez « Confirmer » pour l’inscrire : le rendez-vous passe honoré.',
  ].join('\n');
}

/** C'est inscrit. */
export function texteCestInscritEnc(o: { qui: string; noteXof: number; pourboireXof: number; moyen: MoyenARemettreEnc; parQui: string; finDite: string; honore: boolean }): string {
  const total = o.noteXof + o.pourboireXof;
  return [
    `C’est inscrit : ${o.qui}, ${francsEnc(total)} ${moyenDitEnc(o.moyen, o.parQui)}${o.pourboireXof > 0 ? ` (dont ${francsEnc(o.pourboireXof)} de pourboire)` : ''}, à remettre par vous à la direction.`,
    o.honore
      ? `Le rendez-vous est honoré, fini à ${heureDeLaDemande(o.finDite)}.`
      : 'Le rendez-vous n’a pas pu passer honoré : faites-le au Trône.',
  ].join('\n');
}

/** Le montant ne fait pas la note : ce qui attend encore (lot 3c). */
export function texteDeLEcartEnc(o: { qui: string; resteXof: number; noteXof: number; cas: 'surplus' | 'manque' | 'remise' }): string {
  const tete = o.cas === 'remise'
    ? `Une remise pour ${o.qui} s’accorde encore au Trône pour l’instant.`
    : `Pour ${o.qui}, ${francsEnc(o.noteXof)} ne fait pas la note : il reste ${francsEnc(o.resteXof)} à régler.`;
  return `${tete}\nRien n’est inscrit. Réécrivez le montant juste, ou encaissez au Trône.`;
}

/** L'alerte à la direction : qui, la cliente (son prénom), le montant, à remettre. */
export const alerteDeLEncaissementEnc = (o: { parQui: string; prenom: string; totalXof: number; moyen: MoyenARemettreEnc }): { titre: string; corps: string; url: string } => ({
  titre: `Encaissé par ${o.parQui || 'l’équipe'}`,
  corps: `${o.prenom || 'Une cliente'}, ${francsEnc(o.totalXof)} ${o.moyen === 'especes' ? 'en espèces' : 'par MoMo sur son numéro'}, à remettre`,
  url: '/trone/#/tpe-de-poche',
});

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
/* ⟨/encaissement-de-l-equipe⟩ */
