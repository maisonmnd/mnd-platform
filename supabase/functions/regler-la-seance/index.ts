// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/* ⟨en-clair⟩ */
/* LA PRESTATION EN CLAIR (25 novembre 2026, shared/en-clair-pur) : quelques
   mots simples à côté du nom, « Rituel Sówà™ (traitement anti-poux) ». */
const sansAccentsEnClair = (t: string): string =>
  String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Les mots en clair d'une prestation, propres : un espace entre chaque mot,
    rien autour. Vide quand la prestation n'en porte pas. */
const enClairDe = (s: { enClair?: unknown } | null | undefined): string =>
  typeof s?.enClair === 'string' ? s.enClair.replace(/\s+/g, ' ').trim() : '';

/** Le nom, puis ses mots en clair entre parenthèses. Le nom seul quand il n'y
    en a pas, ou quand le nom les dit déjà (« … · lavage et retouche »). */
const nomEtEnClair = (nom: string, enClair?: string | null): string => {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const e = String(enClair ?? '').replace(/\s+/g, ' ').trim();
  if (!e || !n) return n;
  return sansAccentsEnClair(n).includes(sansAccentsEnClair(e)) ? n : `${n} (${e})`;
};

/** Les mots en clair de la prestation qui porte CE nom au catalogue : une
    ligne de facture ne garde que le nom écrit le jour de la pièce. Vide quand
    aucune prestation de ce nom n'en porte. */
const enClairDuLibelle = (libelle: string, services: readonly { name?: unknown; enClair?: unknown }[]): string => {
  const l = String(libelle ?? '').replace(/\s+/g, ' ').trim();
  if (!l) return '';
  const s = services.find((x) => typeof x?.name === 'string' && x.name.replace(/\s+/g, ' ').trim() === l && enClairDe(x) !== '');
  return s ? enClairDe(s) : '';
};
/* ⟨/en-clair⟩ */

/* regler-la-seance — la cliente règle sa séance depuis son téléphone
 * (25 octobre 2026).
 *
 * « Quand je marque terminer la séance, le client reçoit un message avec le
 * paiement de sa séance en direct sur son WhatsApp » (Yéman). Le bouton
 * « Régler » du message mène à payer.html?tg=r-<jeton>, qui ouvre la page
 * regler.html ; la page parle ici :
 *
 *   lire       — le jeton dit le rendez-vous ; on relit SA pièce et l'on rend
 *                le juste reste, le prénom, les lignes. Rien d'autre (ni
 *                numéro, ni nom de famille). La première ouverture se note
 *                sur le rendez-vous (`lienDeReglement.ouvertLe`) : le Trône
 *                la voit. Au passage, un paiement que seul le filet de
 *                KkiaPay a vu (page fermée trop tôt) se pose sur la pièce.
 *   regler     — après le widget KkiaPay : redemande la vérité à KkiaPay,
 *                inscrit la transaction au registre `payments` (référence
 *                reg-<rendez-vous>), pose le versement kkia-<id> sur la pièce
 *                ET sur le rendez-vous, caisse KkiaPay. Depuis le 1er
 *                décembre 2026 (0266), la pièce passe par la porte de la base
 *                `verse_sur_la_piece` : le merci est celui que la page a
 *                choisi (tipXof), ce qui dépasse encore est « à rapprocher »
 *                au registre. Rejouable : un rejeu ne double rien.
 *   rattraper  — comme lire, sans noter d'ouverture (le Trône s'en sert).
 *   poser-le-registre — la tâche de la base, toutes les cinq minutes (0280),
 *                à la seule clé de service : pose ce que le registre a reçu
 *                d'une page Régler fermée trop tôt (2 décembre 2026).
 *
 * LE FOYER (28 octobre 2026, « le bouton lien de paiement doit mener au
 * bouton Régler pour passer par KkiaPay ») : un jeton posé sur plusieurs
 * rendez-vous (`lienDuFoyer`). Lire rend chaque tête et un seul montant ;
 * régler répartit l'argent pièce par pièce, dans l'ordre des rendez-vous
 * (référence reg-foyer-<jeton> au registre). Un jeton de rendez-vous passe
 * toujours d'abord : rien ne change pour lui.
 *
 * RÉGLER AVANT ET APRÈS (7 novembre 2026, « pourquoi je ne peux pas faire un
 * paiement d'un RDV sur ma couronne à n'importe quel moment ? ») : un jeton
 * que Ma Couronne a ouvert (`lienDeReglement.depuisLaCouronne`, posé par
 * terminer-et-regler) sur un rendez-vous SANS PIÈCE se lit et se règle au
 * prix figé moins l'argent déjà reçu, d'avance (avant l'heure du rituel) ou
 * après coup (dès le lendemain). Le versement kkia-<id> s'inscrit sur le
 * rendez-vous, sans pièce nommée ; le rendez-vous reste comme il est (jamais
 * « honoré ») ; le personnel l'apprend. Avec une pièce, rien ne change. Une
 * transaction déjà posée sur le rendez-vous ne se pose JAMAIS sur la pièce
 * du jour venu, qui l'a reprise en « Acompte ».
 *
 * Verify JWT : ÉTEINT (la cliente n'a pas de compte). Secrets : ceux de
 * kkiapay-verify (KKIAPAY_PUBLIC_KEY, KKIAPAY_PRIVATE_KEY, KKIAPAY_SECRET_KEY,
 * KKIAPAY_API_BASE) et SERVICE_KEY, déjà posés sur le projet : rien à ajouter.
 */

/* LA VERSION DIT LE CODE SERVI — 23 novembre 2026. Elle était restée à
   2026-11-11-a à travers quatre lots (LE SCEAU, RÉGLER À DEUX) : le GET ne
   pouvait donc pas prouver quel code répondait, et une mise en ligne qui
   n'avait pas pris se lisait comme une mise en ligne réussie. Elle suit
   désormais chaque changement de comportement. */
/* 2026-11-25-a : les mots en clair à côté des lignes de la page (avecLesMotsEnClair). */
/* 2026-11-26-a : le nom de l'employée sur le versement d'une séance encaissée par son TPE de poche (leTpeDuReglement). */
/* 2026-11-26-b : l'accord des nouvelles d'un bouton, à la sortie (`lire` dit `accordADemander`, l'action `nouvelles` l'écrit, source `reglement`). */
/* 2026-12-01-a : une seule porte (audit A6, 0266). L'argent se pose sur la pièce par `verse_sur_la_piece`, sous verrou ;
   le merci est celui que la page dit avoir choisi (`pourboireXof`), ce qui dépasse est « à rapprocher » au registre ;
   un argent plus court que le reste se pose en partie ; le rendez-vous suit sous condition. */
/* 2026-12-01-b : la relecture d'A6. Le filet pose tout de suite (le merci voyage avec chaque lecture), `lire` dit un
   paiement arrivé et pas posé (`enVerification`), les rejeux redonnent son versement au rendez-vous, le surplus d'un
   rendez-vous sans pièce se range (ou s'efface) avant l'écriture, le foyer dit `partiel`. Jamais servie en -a. */
/* 2026-12-01-c : la Gamme en rayon (audit A11, 0269). La page ne propose plus un produit au seuil ou en dessous (le journal des fiches
   de la maison, bloc ⟨la-gamme-en-rayon⟩) ; elle retire ce qu'elle a pris même s'il ne se propose plus. La sortie se fait dans la base. */
/* 2026-12-01-d : la Gamme au bon moment (audit B7). La lecture de la Gamme rend jusqu'à trois propositions et leur raison
   (bloc ⟨la-gamme-au-bon-moment⟩), notées une fois sur le rendez-vous ; le catalogue commun (sans maison) entre enfin sur l'étagère. */
/* 2026-12-02-a : la relève du registre (les Portes du paiement, P5). L'action `poser-le-registre`, à la seule clé de service (bloc
   ⟨cle-du-cron⟩), pose toutes les cinq minutes (0280) un paiement KkiaPay d'une page Régler fermée trop tôt, par les chemins du
   filet, sans le merci ; toute ligne que l'argent couvre (posée, ou rangée « à rapprocher » : `rangee`) est marquée au
   registre (`poseLe`) et ne repasse plus. La chance de sa page et le jour de la vérification vivent dans la copie de
   regler-la-seance-pur.ts. */
/* 2026-12-16-a : les frais MTN offerts par la Maison (les Portes du paiement, VS). Quand la direction a coché « Offrir les
   frais » sur le rendez-vous (`fraisOfferts`, `fraisOffertsDuRdv`), la page reçoit `fraisMtnOfferts` et ne montre plus les
   1,6 % de MTN ; collecte-mtn relit la même marque et demande sans eux. KkiaPay garde ses frais : rien ne change pour lui.
   Même version, après la contre-relecture : la marque ne vaut que SCELLÉE par collecte-mtn pour CE rendez-vous (bloc
   ⟨sceau-des-frais⟩, le même dans les deux fonctions, un HMAC dérivé de la clé de service) ; sans sceau, au sceau faux ou
   retouchée, la page ne dit rien d'offert. */
/* 2026-12-16-b : le merci payé en ligne se pose à son jour (les Portes du paiement, M1). La copie de `pieceReglee`
   pose le merci au jour et dans la caisse de CE versement (`pourboiresPoses`, `lesPosesAvecLeMerci`). Dans la
   fonction, rien ne bouge : l'argent passe par `verse_sur_la_piece`, et c'est la base qui pose ce merci (migration
   0297, `pose_le_merci_a_son_jour`, la même règle). */
/* 2026-12-17-a : la quatrième porte, le lien d'une pièce (les Portes du paiement, vague E, L03). Un jeton de la table
   `liens_de_reglement` (0301, porte « piece », tiré par terminer-et-regler, action `lien`) ouvre la page d'UNE facture,
   avec ou sans rendez-vous : `lire` rend `pageDeLaPiece` (porte « piece »), `regler` pose l'argent par
   `verse_sur_la_piece` sous la référence `reg-lien-<jeton>`, le filet et la relève du registre la reprennent (genre
   « lien »). Un jeton d'avant (`lienDeReglement.anciens`, critique #8) ouvre encore son rendez-vous. Sans la table (la
   fonction avant 0301), aucun lien de pièce : jamais une panne. Porte aussi M1 (2026-12-16-b), jamais déployée seule. */
const VERSION = '2026-12-25-a';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const KKIA_BASE = Deno.env.get('KKIAPAY_API_BASE') ?? 'https://api.kkiapay.me';
const KKIA_VERIFY_PATH = '/api/v1/transactions/status';

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (obj: unknown, status = 200) =>
  new Response(JSON.stringify({ version: VERSION, ...(obj as object) }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ── DEBUT copie de shared/regler-la-seance-pur.ts (verifie-regler-la-seance la compare, mot pour mot)
export const ALPHABET_DU_JETON = '23456789abcdefghjkmnpqrstuvwxyz';

export const LONGUEUR_DU_JETON = 14;

export const PREFIXE_DU_PARAMETRE = 'r-';

export const PREFIXE_DE_LA_REFERENCE = 'reg-';

export const PREFIXE_DU_VERSEMENT = 'kkia-';

export const CAISSE_EN_LIGNE = 'KkiaPay';

export const DECALAGE_DE_COTONOU_MS = 3_600_000;

export type LienDeReglement = {
  jeton: string;
  creeLe: string;
  /** Le message parti (le Trône l'écrit quand WhatsApp l'a pris). */
  envoyeLe?: string;
  /** Première ouverture de la page par la cliente (écrite par le serveur). */
  ouvertLe?: string;
  /** Le dernier règlement reçu par ce lien. */
  payeLe?: string;
  /** LE SCEAU POSÉ — 22 novembre 2026. L'instant du geste, et le moyen
      qu'elle a choisi sur sa note. Ce n'est PAS un paiement : la page le dit
      à la fonction (`action: 'sceau'`), le Trône voit « Elle règle » à la
      seconde, et l'argent ne s'écrit qu'à la confirmation de MTN ou de
      KkiaPay. Ni nom, ni montant ici. */
  sceauLe?: string;
  moyen?: string;
  /** Tap & Go proposé à côté, tant que le reste n'a pas bougé. */
  tapgo?: { resteXof: number; parametre: string; totalXof: number };
  /** L'INVITÉE DU « RÉGLER À DEUX » — 23 novembre 2026 (Le Sceau, suite ;
      maquette : « Qui règle avec vous ? », « un seul lien à la fois, l'ancien
      s'éteint »). Le prénom qu'elle a tapé, et quand. L'argent, lui, se
      partage comme avant : le reste d'abord, le pourboire au-delà. */
  invitee?: { nom: string; le: string };
  /** LA FENÊTRE KKIAPAY SANS SUITE — 25 décembre 2026. Le sceau disait
      « elle règle par carte », puis plus rien : la fenêtre refermée, un
      refus, ou KkiaPay muet, et le Trône ne voyait qu'un sceau posé sans
      argent (trois sceaux « carte », aucun paiement, les 25 novembre et
      23 décembre). La page le dit à la fonction (`action: 'fenetre'`), qui
      ne garde que la DERNIÈRE fenêtre : l'instant, l'issue, et le motif
      que KkiaPay a donné, en clair, sans numéro ni nom. Ce n'est ni un
      paiement ni un refus de la cliente : le Trône le lit pour encaisser
      au comptoir ou lui renvoyer la note. */
  fenetre?: { le: string; issue: 'fermee' | 'echec' | 'panne'; moyen?: string; dit?: string };
};

export type ReglementEnLigne = {
  id: string;
  transactionId: string;
  payeLe: string;
  montantXof: number;
  pourboireXof: number;
  fraisXof: number;
  moyen?: string;
  partsLe?: string;
  recuLe?: string;
};

export type LigneLue = { label?: string; qty?: number; unitXof?: number; discountPct?: number; discountXof?: number };

export type VersementLu = { id: string; amountXof: number; date?: string; method?: string; cashbox?: string; time?: string; note?: string; invoiceId?: string };

export type PieceLue = {
  id: string; kind?: string; status?: string; number?: string; date?: string;
  clientId?: string; forClientId?: string; clientName?: string; apptId?: string;
  lines?: LigneLue[]; globalDiscountPct?: number; globalDiscountXof?: number;
  payments?: VersementLu[]; payment?: string; cashbox?: string; time?: string;
  tipXof?: number; reglementsEnLigne?: ReglementEnLigne[];
  /** LE GESTE DE LA MAISON — 22 novembre 2026 (« le geste offert : marquer le
      montant ou le pourcentage soi-même », Yéman). Le Trône le pose sur la
      pièce : le montant en francs entre dans `globalDiscountXof` (la seule
      remise que le total connaît), et ce champ garde de quoi le RETIRER
      sans toucher aux autres remises qu'elle porterait. */
  gesteDeLaMaison?: { xof?: number; mode?: 'xof' | 'pct'; dit?: number; quand?: string; par?: string };
};

export type RdvLu = {
  id: string; clientId?: string; clientName?: string; date?: string; time?: string;
  master?: string; status?: string; payments?: VersementLu[]; paidXof?: number;
  lienDeReglement?: LienDeReglement;
  lienDuFoyer?: LienDuFoyer;
  /** Elle a déclaré avoir terminé (6 novembre 2026, terminer-et-regler-pur.ts) :
      sa pièce se prépare au Trône, la page l'attend au lieu de renoncer. */
  termineParElle?: { le?: string } | null;
  /** SA PROCHAINE PLACE — 23 novembre 2026 (Le Sceau, la sortie). Le Trône
      propose, à côté du règlement ; elle confirme ou choisit une autre des
      places proposées, puis la Maison pose le rendez-vous. */
  prochainRituel?: ProchainRituelPropose;
};

export type LienDuFoyer = {
  jeton: string;
  /** Les rendez-vous que le lien règle ensemble, tels que le Trône les a cochés. */
  apptIds: string[];
  creeLe: string;
  envoyeLe?: string;
  ouvertLe?: string;
  payeLe?: string;
};

export type LienDInvitee = {
  jeton: string;
  creeLe: string;
  nom: string;
};

export const nomDInviteePropre = (nom: unknown): string =>
  String(nom ?? '').replace(/\s+/g, ' ').trim().slice(0, 18);

export function jetonDe(aleas: ArrayLike<number>): string {
  let t = '';
  for (let i = 0; i < LONGUEUR_DU_JETON; i++) t += ALPHABET_DU_JETON[Math.abs(Math.floor(Number(aleas[i] ?? 0))) % ALPHABET_DU_JETON.length];
  return t;
}

export const estUnJeton = (s: unknown): s is string =>
  typeof s === 'string' && s.length === LONGUEUR_DU_JETON && [...s].every((c) => ALPHABET_DU_JETON.includes(c));

export const parametreDuLien = (jeton: string): string => `${PREFIXE_DU_PARAMETRE}${jeton}`;

export function jetonDuParametre(tg: unknown): string | null {
  const s = String(tg ?? '');
  if (!s.startsWith(PREFIXE_DU_PARAMETRE)) return null;
  const j = s.slice(PREFIXE_DU_PARAMETRE.length);
  return estUnJeton(j) ? j : null;
}

export const referenceDuRdv = (rdvId: string): string => `${PREFIXE_DE_LA_REFERENCE}${rdvId}`;

export const referenceDuFoyer = (jeton: string): string => `${PREFIXE_DE_LA_REFERENCE}foyer-${jeton}`;

export const referenceDuLien = (jeton: string): string => `${PREFIXE_DE_LA_REFERENCE}lien-${jeton}`;

export const jourDeCotonou = (d: Date): string => new Date(d.getTime() + DECALAGE_DE_COTONOU_MS).toISOString().slice(0, 10);

export const heureDeCotonou = (d: Date): string => new Date(d.getTime() + DECALAGE_DE_COTONOU_MS).toISOString().slice(11, 16);

const n = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);

export const netDeLaLigne = (l: LigneLue): number =>
  Math.max(0, n(l.qty) * n(l.unitXof) * (1 - n(l.discountPct) / 100) - n(l.discountXof));

export const totalDeLaPiece = (p: PieceLue): number => {
  const sub = (p.lines ?? []).reduce((s, l) => s + netDeLaLigne(l), 0);
  return Math.max(0, Math.round(sub * (1 - n(p.globalDiscountPct) / 100)) - n(p.globalDiscountXof));
};

export const regleDeLaPiece = (p: PieceLue): number => {
  if (p.payments && p.payments.length > 0) return p.payments.reduce((s, v) => s + n(v.amountXof), 0);
  return p.status === 'payée' ? totalDeLaPiece(p) : 0;
};

export const resteDeLaPiece = (p: PieceLue): number => Math.max(0, totalDeLaPiece(p) - regleDeLaPiece(p));

export function laPieceDuRdv(pieces: readonly PieceLue[], rdvId: string): PieceLue | null {
  const siennes = pieces.filter((p) => p && p.apptId === rdvId && (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');
  if (!siennes.length) return null;
  return [...siennes].sort((a, b) => (resteDeLaPiece(b) > 0 ? 1 : 0) - (resteDeLaPiece(a) > 0 ? 1 : 0) || String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
}

export type EtatDuLien = 'introuvable' | 'annule' | 'sans-piece' | 'reglee' | 'a-regler';

export function etatDuLien(rdv: RdvLu | null, piece: PieceLue | null): { etat: EtatDuLien; totalXof: number; recuXof: number; resteXof: number } {
  if (!rdv) return { etat: 'introuvable', totalXof: 0, recuXof: 0, resteXof: 0 };
  if (rdv.status === 'annulé') return { etat: 'annule', totalXof: 0, recuXof: 0, resteXof: 0 };
  if (!piece) return { etat: 'sans-piece', totalXof: 0, recuXof: 0, resteXof: 0 };
  const totalXof = totalDeLaPiece(piece);
  const recuXof = regleDeLaPiece(piece);
  const resteXof = resteDeLaPiece(piece);
  return { etat: resteXof > 0 ? 'a-regler' : 'reglee', totalXof, recuXof, resteXof };
}

export function partageDuPaiement(payeXof: number, attenduXof: number):
  { ok: true; versementXof: number; pourboireXof: number } | { ok: false; raison: 'deja_reglee' | 'montant' } {
  const paye = Math.round(n(payeXof));
  const attendu = Math.round(n(attenduXof));
  if (attendu <= 0) return { ok: false, raison: 'deja_reglee' };
  if (paye + 1 < attendu) return { ok: false, raison: 'montant' };
  return { ok: true, versementXof: attendu, pourboireXof: Math.max(0, paye - attendu) };
}

export const moyenDit = (source: unknown): string => {
  const s = String(source ?? '').toUpperCase();
  if (s.includes('CARD')) return 'carte';
  if (s.includes('MTN')) return 'MTN';
  if (s.includes('MOOV')) return 'Moov';
  if (s.includes('CELTIIS')) return 'Celtiis';
  return s ? 'Mobile Money' : '';
};

export function versementEnLigne(o: { transactionId: string; montantXof: number; source?: string; quand: Date }): VersementLu {
  const moyen = moyenDit(o.source);
  return {
    id: `${PREFIXE_DU_VERSEMENT}${o.transactionId}`,
    date: jourDeCotonou(o.quand),
    time: heureDeCotonou(o.quand),
    amountXof: Math.round(n(o.montantXof)),
    method: CAISSE_EN_LIGNE,
    cashbox: CAISSE_EN_LIGNE,
    note: `Réglé en ligne par la cliente${moyen ? ` · ${moyen}` : ''} · transaction ${o.transactionId}`,
  };
}

export const dejaInscrit = (p: PieceLue, transactionId: string): boolean =>
  (p.payments ?? []).some((v) => v.id === `${PREFIXE_DU_VERSEMENT}${transactionId}`);

export type PoseDuMerci = { jour: string; caisse: string; xof: number; versementId: string };

export function lesPosesAvecLeMerci(piece: unknown, versement: unknown, merciXof: unknown): unknown[] | null {
  const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
  const p = objet(piece) ? piece : {};
  const v = objet(versement) ? versement : {};
  const xof = Math.round(n(merciXof));
  const cle = typeof v.id === 'string' ? v.id : '';
  const jour = typeof v.date === 'string' ? v.date.slice(0, 10) : '';
  const caisse = typeof v.cashbox === 'string' ? v.cashbox : '';
  if (!(xof > 0) || !cle || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(jour) || !caisse.trim()) return null;
  if (objet(p.fx) || objet(v.fx) || v.method === 'Avoir' || v.method === 'Acompte') return null;
  const avant = p.pourboiresPoses;
  if (avant !== undefined && avant !== null && !Array.isArray(avant)) return null;
  const pose: PoseDuMerci = { jour, caisse, xof, versementId: cle };
  return [...(Array.isArray(avant) ? avant : []).filter((x) => !(objet(x) && x.versementId === cle)), pose];
}

export function pieceReglee(p: PieceLue, v: VersementLu, pourboireXof: number, trace: ReglementEnLigne): PieceLue {
  const payments = [...(p.payments ?? []), v];
  const suivante: PieceLue = { ...p, payments };
  const solde = resteDeLaPiece(suivante) <= 0;
  const poses = pourboireXof > 0 ? lesPosesAvecLeMerci(p, v, pourboireXof) : null;
  return {
    ...suivante,
    status: solde ? 'payée' : p.status,
    payment: p.payment ?? CAISSE_EN_LIGNE,
    cashbox: p.cashbox ?? CAISSE_EN_LIGNE,
    time: p.time ?? v.time,
    ...(pourboireXof > 0 ? { tipXof: n(p.tipXof) + Math.round(pourboireXof) } : {}),
    ...(poses ? { pourboiresPoses: poses } : {}),
    reglementsEnLigne: [...(p.reglementsEnLigne ?? []).filter((r) => r.id !== trace.id), trace],
  };
}

export function rdvRegle(r: RdvLu, v: VersementLu, pieceId: string, parLeFoyer = false): RdvLu {
  if ((r.payments ?? []).some((x) => x.id === v.id)) return r;
  const payes = r.payments?.length ? r.payments.reduce((s, x) => s + n(x.amountXof), 0) : n(r.paidXof);
  const payeLe = `${v.date}T${v.time ?? '00:00'}`;
  return {
    ...r,
    paidXof: payes + n(v.amountXof),
    payments: [...(r.payments ?? []), { id: v.id, amountXof: v.amountXof, date: v.date, method: v.method, cashbox: v.cashbox, invoiceId: pieceId }],
    ...(!parLeFoyer && r.lienDeReglement ? { lienDeReglement: { ...r.lienDeReglement, payeLe } } : {}),
    ...(parLeFoyer && r.lienDuFoyer ? { lienDuFoyer: { ...r.lienDuFoyer, payeLe } } : {}),
  };
}

export const prenomDe = (nom: unknown): string => String(nom ?? '').trim().split(/\s+/)[0] ?? '';

export const maitreDit = (master: unknown): string => {
  const p = prenomDe(master);
  return /^team$/i.test(p) ? '' : p;
};

export const lignesDites = (p: PieceLue): { label: string; montantXof: number }[] =>
  (p.lines ?? []).filter((l) => String(l.label ?? '').trim()).map((l) => ({ label: String(l.label).trim(), montantXof: Math.round(netDeLaLigne(l)) }));

export type FraisOffertsDuRdv = { par: string; le: string; sceau: string };

export function laMarqueDesFrais(rdv: unknown): FraisOffertsDuRdv | null {
  const f = rdv && typeof rdv === 'object' ? (rdv as { fraisOfferts?: unknown }).fraisOfferts : null;
  if (!f || typeof f !== 'object' || Array.isArray(f)) return null;
  const m = f as { par?: unknown; le?: unknown; sceau?: unknown };
  const sceau = typeof m.sceau === 'string' ? m.sceau.trim() : '';
  if (!sceau) return null;
  const le = typeof m.le === 'string' ? m.le.trim() : '';
  if (!le || !Number.isFinite(Date.parse(le))) return null;
  const par = typeof m.par === 'string' ? m.par.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  return { par: par || 'la direction', le, sceau };
}

export function fraisOffertsDuRdv(rdv: unknown, scellee: boolean): FraisOffertsDuRdv | null {
  return scellee === true ? laMarqueDesFrais(rdv) : null;
}

export function pageDuLien(o: { rdv: RdvLu | null; piece: PieceLue | null; nomDeLaCliente?: string; prenom?: string; branchId?: string; maintenant: Date; parInvitee?: boolean; etoilesJeton?: string; fraisScelles?: boolean }) {
  const e = etatDuLien(o.rdv, o.piece);
  const lien = o.rdv?.lienDeReglement;
  const tapgo = lien?.tapgo && e.etat === 'a-regler' && Math.round(n(lien.tapgo.resteXof)) === e.resteXof
    ? { parametre: lien.tapgo.parametre, totalXof: Math.round(n(lien.tapgo.totalXof)) }
    : undefined;
  return {
    etat: e.etat,
    /* Le prénom d'usage que le serveur a lu sur sa fiche (11 novembre 2026),
       sinon le premier mot, comme avant. */
    prenom: String(o.prenom ?? '').trim().replace(/\s+/g, ' ') || prenomDe(o.nomDeLaCliente ?? o.rdv?.clientName),
    maitre: maitreDit(o.rdv?.master),
    jour: o.rdv?.date ?? '',
    lignes: o.piece ? lignesDites(o.piece) : [],
    totalXof: e.totalXof,
    recuXof: e.recuXof,
    resteXof: e.resteXof,
    /* LE GESTE OFFERT, à part de la ligne du rituel : la page le montre en
       moins, pour que le total s'explique tout seul. Il est DÉJÀ dans le
       total (c'est un `globalDiscountXof`) : la page ne le retranche pas. */
    gesteXof: n((o.piece as PieceLue | null)?.gesteDeLaMaison?.xof),
    pourboire: !!o.piece && !(n(o.piece.tipXof) > 0),
    reference: o.rdv ? referenceDuRdv(o.rdv.id) : '',
    /* ON VIENT DU LIEN DE L'INVITÉE (23 novembre 2026) : la page le dit,
       pour qu'elle ne propose pas à son tour de « régler à deux ». */
    ...(o.parInvitee ? { parInvitee: true } : {}),
    ...(o.rdv?.lienDeReglement?.invitee ? { invitee: o.rdv.lienDeReglement.invitee } : {}),
    /* SA PROCHAINE PLACE (23 novembre 2026) : à la sortie, et seulement une
       fois scellée. */
    ...(e.etat === 'reglee' && o.rdv?.prochainRituel ? { prochainRituel: o.rdv.prochainRituel } : {}),
    /* LE JETON DE SES ÉTOILES (23 novembre 2026) : celui que la Maison a
       déjà déposé pour cette pièce, quand il existe. La page peut alors
       ouvrir le vrai bouton ; sinon elle dit « ce soir ». */
    ...(o.etoilesJeton ? { etoilesJeton: o.etoilesJeton } : {}),
    branchId: o.branchId ?? '',
    ...(tapgo ? { tapgo } : {}),
    /* Elle a terminé elle-même et sa pièce n'est pas encore écrite : le
       Trône la prépare, la page attend (6 novembre 2026). */
    ...(e.etat === 'sans-piece' && o.rdv?.termineParElle?.le ? { enPreparation: true } : {}),
    /* LES FRAIS MTN OFFERTS PAR LA MAISON (16 décembre 2026) : la page ne
       les ajoute pas ; le serveur de MTN relit la même marque. Sans le
       verdict du sceau (`fraisScelles`, calculé par la fonction), rien. */
    ...(e.etat === 'a-regler' && fraisOffertsDuRdv(o.rdv, o.fraisScelles === true) ? { fraisMtnOfferts: true } : {}),
  };
}

export type LienDUnePieceLu = { jeton: string; tapgo?: { resteXof?: unknown; parametre?: unknown; totalXof?: unknown } | null };

export function pageDeLaPiece(o: {
  piece: PieceLue | null; lien: LienDUnePieceLu; nomDeLaCliente?: string; prenom?: string; branchId?: string; maintenant: Date;
}) {
  const p = o.piece && (o.piece.kind ?? 'facture') === 'facture' ? o.piece : null;
  const vivante = p && p.status !== 'annulée' ? p : null;
  const totalXof = vivante ? totalDeLaPiece(vivante) : 0;
  const recuXof = vivante ? regleDeLaPiece(vivante) : 0;
  const resteXof = vivante ? resteDeLaPiece(vivante) : 0;
  const etat: EtatDuLien = !p ? 'introuvable' : !vivante ? 'annule' : resteXof > 0 ? 'a-regler' : 'reglee';
  const t = o.lien.tapgo;
  const tapgo = t && etat === 'a-regler' && Math.round(n(t.resteXof)) === resteXof && typeof t.parametre === 'string' && t.parametre
    ? { parametre: t.parametre, totalXof: Math.round(n(t.totalXof)) }
    : undefined;
  return {
    etat,
    /* LA PORTE : la page sait qu'elle règle une facture, pas une séance. */
    porte: 'piece' as const,
    prenom: String(o.prenom ?? '').trim().replace(/\s+/g, ' ') || prenomDe(o.nomDeLaCliente ?? p?.clientName),
    maitre: '',
    jour: p?.date ?? '',
    lignes: vivante ? lignesDites(vivante) : [],
    totalXof,
    recuXof,
    resteXof,
    gesteXof: n(vivante?.gesteDeLaMaison?.xof),
    pourboire: !!vivante && !(n(vivante.tipXof) > 0),
    reference: referenceDuLien(o.lien.jeton),
    branchId: o.branchId ?? '',
    ...(tapgo ? { tapgo } : {}),
  };
}

export function repartitionDuFoyer(payeXof: number, restes: readonly { id: string; resteXof: number }[]):
  { ok: true; parts: { id: string; montantXof: number }[]; pourboireXof: number } | { ok: false; raison: 'deja_reglee' | 'montant' } {
  const paye = Math.round(n(payeXof));
  const parts = restes.map((r) => ({ id: r.id, montantXof: Math.round(n(r.resteXof)) })).filter((r) => r.montantXof > 0);
  const total = parts.reduce((s, r) => s + r.montantXof, 0);
  if (total <= 0) return { ok: false, raison: 'deja_reglee' };
  if (paye + 1 < total) return { ok: false, raison: 'montant' };
  return { ok: true, parts, pourboireXof: Math.max(0, paye - total) };
}

export const idDuVersementDuFoyer = (transactionId: string, pieceId: string): string =>
  `${PREFIXE_DU_VERSEMENT}${transactionId}-${pieceId}`;

export function jourCourtDit(iso: string): string {
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const j = Number((iso ?? '').slice(8, 10)); const m = Number((iso ?? '').slice(5, 7));
  if (!j || !m || m > 12) return '';
  return `${j === 1 ? '1er' : j} ${mois[m - 1]} ${iso.slice(0, 4)}`;
}

export type TeteDuFoyer = { prenom: string; jour: string; lignes: { label: string; montantXof: number; produitId?: string }[]; resteXof: number };

export function pageDuFoyer(o: {
  tetes: readonly { rdv: RdvLu; piece: PieceLue | null; nom?: string; prenom?: string }[]; jeton: string; branchId?: string; maintenant: Date;
}) {
  const vivantes = o.tetes.filter((t) => t.rdv.status !== 'annulé');
  const avecPiece = vivantes.filter((t) => !!t.piece);
  const etats = avecPiece.map((t) => etatDuLien(t.rdv, t.piece));
  const totalXof = etats.reduce((s, e) => s + e.totalXof, 0);
  const recuXof = etats.reduce((s, e) => s + e.recuXof, 0);
  const resteXof = etats.reduce((s, e) => s + e.resteXof, 0);
  /* UNE TÊTE QUI A TERMINÉ ELLE-MÊME ET N'A PAS ENCORE SA PIÈCE (6 novembre
     2026) : le Trône l'écrit dans l'instant. La page attend toutes les
     pièces du foyer : un total à moitié prêt ferait régler la moitié. */
  const enPreparation = vivantes.some((t) => !t.piece && !!t.rdv.termineParElle?.le);
  const etat: EtatDuLien = o.tetes.length === 0 ? 'introuvable'
    : vivantes.length === 0 ? 'annule'
      : avecPiece.length === 0 || enPreparation ? 'sans-piece'
        : resteXof > 0 ? 'a-regler' : 'reglee';
  const tetes: TeteDuFoyer[] = avecPiece.map((t, i) => ({
    prenom: String(t.prenom ?? '').trim().replace(/\s+/g, ' ') || prenomDe(t.nom ?? t.rdv.clientName), jour: t.rdv.date ?? '', lignes: lignesDites(t.piece!), resteXof: etats[i].resteXof,
  }));
  const jours = [...new Set(tetes.map((t) => t.jour).filter(Boolean))];
  /* Plusieurs jours (le point d'un compte, 28 octobre 2026) : chaque ligne dit le sien. */
  const plusieursJours = jours.length > 1;
  return {
    etat,
    prenom: '',
    maitre: '',
    jour: jours.length === 1 ? jours[0] : '',
    lignes: tetes.flatMap((t) => t.lignes.map((l) => ({
      label: [t.prenom, plusieursJours ? jourCourtDit(t.jour) : '', l.label].filter(Boolean).join(' · '), montantXof: l.montantXof,
    }))),
    totalXof,
    recuXof,
    resteXof,
    pourboire: avecPiece.length > 0 && !avecPiece.some((t) => n(t.piece!.tipXof) > 0),
    reference: referenceDuFoyer(o.jeton),
    branchId: o.branchId ?? '',
    tetes,
    ...(enPreparation ? { enPreparation: true } : {}),
  };
}

export const LA_CHANCE_DE_SA_PAGE_MS = 90_000;

export const LA_RELEVE_ATTEND_MS = Math.max(2 * 60_000, LA_CHANCE_DE_SA_PAGE_MS);

export const PAIEMENT_EN_VERIFICATION_MS = 24 * 60 * 60_000;

export const PLAFOND_DE_LA_RELEVE = 20;

export type GenreDeLaReference = 'foyer' | 'lien' | 'rdv';

export const PREFIXES_DE_LA_RELEVE: readonly (readonly [GenreDeLaReference, string])[] = [
  ['foyer', `${PREFIXE_DE_LA_REFERENCE}foyer-`],
  ['lien', `${PREFIXE_DE_LA_REFERENCE}lien-`],
  ['rdv', PREFIXE_DE_LA_REFERENCE],
];

export function genreDeLaReference(reference: unknown): { genre: GenreDeLaReference; cle: string } | null {
  const r = String(reference ?? '').trim();
  for (const [genre, prefixe] of PREFIXES_DE_LA_RELEVE) {
    if (!r.startsWith(prefixe)) continue;
    const cle = r.slice(prefixe.length);
    if (genre === 'foyer' || genre === 'lien') return estUnJeton(cle) ? { genre, cle } : null;
    return cle ? { genre, cle } : null;
  }
  return null;
}

export type LigneDuRegistre = {
  id: string;
  data?: {
    provider?: unknown; status?: unknown; partnerId?: unknown; amountXof?: unknown; at?: unknown;
    origine?: unknown; poseLe?: unknown; aRapprocherXof?: unknown;
  } | null;
  porteXof?: number;
};

export type LigneAPoser = { id: string; genre: GenreDeLaReference; cle: string; montantXof: number; recuLe: number };

export type LigneAMarquer = LigneAPoser & { rangee: boolean };

type VersementDuRegistre = { id?: unknown; amountXof?: unknown };

type TraceDuRegistre = { id?: unknown; pourboireXof?: unknown };

export function porteDeLaTransaction(
  transactionId: string,
  pieces: readonly ({ payments?: readonly VersementDuRegistre[] | null; reglementsEnLigne?: readonly TraceDuRegistre[] | null } | null | undefined)[],
  rdvs: readonly ({ payments?: readonly VersementDuRegistre[] | null } | null | undefined)[],
): number {
  const tx = String(transactionId ?? '').trim();
  if (!tx) return 0;
  const cle = `${PREFIXE_DU_VERSEMENT}${tx}`;
  const sienne = (id: unknown): boolean => { const s = String(id ?? ''); return s === cle || s.startsWith(`${cle}-`); };
  const versements = new Map<string, number>();
  let merci = 0;
  const lis = (liste: readonly VersementDuRegistre[] | null | undefined) => {
    for (const v of Array.isArray(liste) ? liste : []) {
      if (sienne(v?.id) && !versements.has(String(v.id))) versements.set(String(v.id), Math.max(0, Math.round(n(v.amountXof))));
    }
  };
  for (const p of pieces) {
    lis(p?.payments);
    for (const t of Array.isArray(p?.reglementsEnLigne) ? p!.reglementsEnLigne! : []) if (sienne(t?.id)) merci += Math.max(0, Math.round(n(t.pourboireXof)));
  }
  for (const r of rdvs) lis(r?.payments);
  return [...versements.values()].reduce((s, x) => s + x, 0) + merci;
}

function laLigneDeLaReleve(l: LigneDuRegistre, t: number): { ligne: LigneAPoser; porteXof: number; aRapprocherXof: number } | null {
  const d = l?.data ?? {};
  const id = String(l?.id ?? '').trim();
  if (!id) return null;
  if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') return null;
  if (String(d.origine ?? '') === 'tpe') return null;
  if (String(d.poseLe ?? '').trim()) return null;
  const g = genreDeLaReference(d.partnerId);
  if (!g) return null;
  const recuLe = Date.parse(String(d.at ?? ''));
  if (!Number.isFinite(recuLe)) return null;
  if (t - recuLe < LA_RELEVE_ATTEND_MS || t - recuLe >= PAIEMENT_EN_VERIFICATION_MS) return null;
  const montantXof = Math.round(n(d.amountXof));
  if (!(montantXof > 0)) return null;
  return {
    ligne: { id, genre: g.genre, cle: g.cle, montantXof, recuLe },
    porteXof: Math.max(0, Math.round(n(l.porteXof))),
    aRapprocherXof: Math.max(0, Math.round(n(d.aRapprocherXof))),
  };
}

function lesPlusRecentes<T extends LigneAPoser>(gardees: T[], plafond: number): T[] {
  const combien = plafond === Infinity ? gardees.length : Math.max(0, Math.floor(n(plafond)));
  return gardees.sort((a, b) => b.recuLe - a.recuLe || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, combien);
}

export function lignesAPoser(lignes: readonly LigneDuRegistre[], maintenant: Date | number, plafond: number = PLAFOND_DE_LA_RELEVE): LigneAPoser[] {
  const t = typeof maintenant === 'number' ? maintenant : maintenant.getTime();
  const gardees: LigneAPoser[] = [];
  for (const l of lignes) {
    const x = laLigneDeLaReleve(l, t);
    if (x && x.porteXof + x.aRapprocherXof < x.ligne.montantXof) gardees.push(x.ligne);
  }
  return lesPlusRecentes(gardees, plafond);
}

export function lignesAMarquer(lignes: readonly LigneDuRegistre[], maintenant: Date | number, plafond: number = PLAFOND_DE_LA_RELEVE): LigneAMarquer[] {
  const t = typeof maintenant === 'number' ? maintenant : maintenant.getTime();
  const gardees: LigneAMarquer[] = [];
  for (const l of lignes) {
    const x = laLigneDeLaReleve(l, t);
    if (x && x.porteXof + x.aRapprocherXof >= x.ligne.montantXof) gardees.push({ ...x.ligne, rangee: x.porteXof <= 0 });
  }
  return lesPlusRecentes(gardees, plafond);
}

export function leFoyerEstEntier(rdvs: readonly { id: string; data?: { lienDuFoyer?: { apptIds?: unknown } | null } | null }[]): boolean {
  if (rdvs.length === 0) return false;
  const trouves = new Set(rdvs.map((r) => String(r.id)));
  return rdvs.every((r) => {
    const noms = r.data?.lienDuFoyer?.apptIds;
    return Array.isArray(noms) && noms.length === trouves.size && noms.every((x) => trouves.has(String(x)));
  });
}

export const ISSUES_DE_LA_FENETRE: readonly IssueDeLaFenetre[] = ['fermee', 'echec', 'panne'];

export type IssueDeLaFenetre = FenetreDuLien['issue'];

export type FenetreDuLien = NonNullable<LienDeReglement['fenetre']>;

export const motifDeLaFenetre = (dit: unknown): string | undefined => {
  const s = String(dit ?? '').replace(/\d{4,}/g, '…').replace(/\s+/g, ' ').trim().slice(0, 80);
  return s || undefined;
};
// ── FIN copie de shared/regler-la-seance-pur.ts

/** LA PRESTATION EN CLAIR SUR LA PAGE — 25 novembre 2026. Une ligne de la
    pièce ne garde que le nom écrit ce jour-là ; ses mots simples se
    retrouvent par la prestation de ce nom au catalogue d'aujourd'hui, et se
    posent à côté (« Rituel Sówà™ (traitement anti-poux) »). La ligne d'un
    foyer porte le prénom devant (« Keli · Rituel Sówà™ ») : elle se reconnaît
    par sa fin. Un produit de la Gamme, ou une lecture du catalogue en échec,
    laisse la page telle qu'elle était. */
type LigneDeLaPage = { label: string; montantXof: number; produitId?: string };
async function avecLesMotsEnClair<P extends { lignes?: LigneDeLaPage[]; tetes?: { lignes: LigneDeLaPage[] }[] }>(page: P): Promise<P> {
  const { data, error } = await admin.from('catalog_services').select('id, data');
  if (error || !data) return page;
  const catalogue = (data as { data?: { name?: unknown; enClair?: unknown } }[])
    .map((r) => ({ name: typeof r.data?.name === 'string' ? r.data.name.replace(/\s+/g, ' ').trim() : '', enClair: enClairDe(r.data) }))
    .filter((s) => s.name !== '' && s.enClair !== '')
    .sort((a, b) => b.name.length - a.name.length);
  const dit = (l: LigneDeLaPage): LigneDeLaPage => {
    if (l.produitId) return l;
    const label = String(l.label ?? '').replace(/\s+/g, ' ').trim();
    const s = catalogue.find((x) => label === x.name || label.endsWith(` · ${x.name}`));
    return s ? { ...l, label: nomEtEnClair(label, s.enClair) } : l;
  };
  return {
    ...page,
    ...(page.lignes ? { lignes: page.lignes.map(dit) } : {}),
    ...(page.tetes ? { tetes: page.tetes.map((t) => ({ ...t, lignes: t.lignes.map(dit) })) } : {}),
  };
}

/** LE JETON DE SES ÉTOILES, quand la demande existe déjà — 23 novembre 2026.
    `avis-google` dépose LA SIENNE, pour la pièce du jour, avec le jeton que
    porte son bouton (la ligne `env-<facture>-wa-avis`, 0043). On le LIT ici :
    on ne dépose rien, et on n'invente pas de lien quand il n'y en a pas — la
    page dira alors « ce soir », ce qui est vrai. */
async function leJetonDesEtoiles(pieceId: string): Promise<string | undefined> {
  const { data } = await admin.from('envois').select('data').eq('id', `env-${pieceId}-wa-avis`).limit(1);
  const j = (data?.[0]?.data as { jeton?: unknown } | undefined)?.jeton;
  return typeof j === 'string' && j.length > 0 ? j : undefined;
}

/* ══ HONORÉ QUAND ELLE A RÉGLÉ — 6 novembre 2026 (« Terminer et régler ») ══
   La cliente a déclaré avoir terminé (`termineParElle`, posé par la fonction
   terminer-et-regler) ; le rendez-vous passe « honoré » ici, au règlement
   qui solde sa pièce, jamais à sa déclaration. La marque `honoreAuReglement`
   dit au Trône d'en faire les suites (points, stock, mission), comme pour un
   honneur posé par Grenat. Sans déclaration, rien ne change : le chemin du
   25 octobre 2026 honore au comptoir. La règle est recopiée à l'identique de
   src/shared/terminer-et-regler-pur.ts (douze lunes, R8). */

/* ⟨honneur-au-reglement⟩ */
/** Par quelle porte elle a déclaré avoir terminé. */
export type PorteDeLaFin = 'couronne' | 'site' | 'whatsapp';
/** La marque posée sur le rendez-vous à sa déclaration (le serveur seul
    l'écrit). `pieceLe` : un poste du Trône a réservé l'écriture de sa pièce
    (une écriture conditionnelle, un seul poste la fait). */
export type MarqueDeLaFin = { le: string; par: PorteDeLaFin; pieceLe?: string };
/** La marque posée au règlement : le serveur passe « honoré », un poste du
    Trône réserve les suites (`suitesLe`) et les fait, comme au comptoir. */
export type MarqueDeLHonneur = { le: string; suitesLe?: string };
/** Cotonou : UTC+1 toute l'année. */
export const DECALAGE_DE_LA_FIN_MS = 3_600_000;
export const jourDeLaFin = (ms: number): string => new Date(ms + DECALAGE_DE_LA_FIN_MS).toISOString().slice(0, 10);

/** HONORÉ QUAND ELLE A RÉGLÉ. Rend la marque à poser, ou null : elle n'a
    rien déclaré (le chemin d'avant ne bouge pas), le rendez-vous n'est plus
    « confirmé », il reste à régler, ou le rituel est à venir. Un reste
    illisible n'honore jamais. */
export function honneurAuReglement(o: {
  rdv: { status?: string; date?: string; termineParElle?: MarqueDeLaFin | null } | null;
  resteXof: number;
  maintenantMs: number;
}): MarqueDeLHonneur | null {
  const r = o.rdv;
  if (!r || !r.termineParElle || !r.termineParElle.le) return null;
  if (r.status !== 'confirmé') return null;
  const reste = Number(o.resteXof);
  if (!Number.isFinite(reste) || Math.round(reste) > 0) return null;
  const jour = String(r.date ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour > jourDeLaFin(o.maintenantMs)) return null;
  return { le: new Date(o.maintenantMs).toISOString() };
}
/* ⟨/honneur-au-reglement⟩ */

/* ══ RÉGLER AVANT ET APRÈS — 7 novembre 2026 ══════════════════════════════
   « Pourquoi je ne peux pas faire un paiement d'un RDV sur ma couronne à
   n'importe quel moment ? » (Yéman). Un rendez-vous SANS PIÈCE se règle
   d'avance (avant l'heure du rituel) ou après coup (dès le lendemain), au
   prix figé moins l'argent déjà reçu : le versement s'inscrit sur le
   rendez-vous, jamais « honoré ». Les deux blocs sont recopiés à l'identique
   de src/shared/terminer-et-regler-pur.ts (douze lunes, R8). */

/* ⟨reste-du-rdv⟩ */
/* CE QUE LE RENDEZ-VOUS ET SA PIÈCE DISENT DE L'ARGENT. Sorti de
   ⟨terminer-et-regler⟩ le 7 novembre 2026, mot pour mot, pour servir aussi à
   ⟨regler-avant-apres⟩ : régler d'avance ou après coup se juge sur le même
   reste que la porte de la fin. Recopié dans terminer-et-regler et dans
   regler-la-seance. */

/** Le rendez-vous tel que la règle le lit. */
export type RdvDeLaFin = {
  id: string; date?: string; time?: string; status?: string; clientId?: string; numeroAPrevenir?: string;
  priceXof?: unknown; seriesIndex?: number; forfait?: { totalXof?: number } | null;
  discountPct?: number; discountXof?: number;
  payments?: { amountXof?: number }[]; paidXof?: number;
  depositXof?: number; depositConfirmed?: boolean; coveredBySub?: boolean;
  termineParElle?: MarqueDeLaFin | null; honoreAuReglement?: MarqueDeLHonneur | null;
  lienDeReglement?: { jeton?: string; creeLe?: string } | null;
  lienDuFoyer?: { jeton?: string; apptIds?: string[]; creeLe?: string } | null;
  /** Elle n'est pas venue (le Trône le marque) : rien ne se règle après coup. */
  absente?: unknown;
};

/** L'instant du rituel, à l'heure de Cotonou ; NaN si la date ou l'heure ne se lisent pas. */
export function instantDuRituel(date: unknown, time: unknown): number {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''));
  const h = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ''));
  if (!d || !h) return NaN;
  return Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(h[1]), Number(h[2])) - DECALAGE_DE_LA_FIN_MS;
}

/** Le prix net d'un rendez-vous au prix FIGÉ, la lecture d'`apptNetXof` :
    séance de suite à zéro, forfait, prix moins la remise du rendez-vous.
    Sans prix figé : `undefined`. Le serveur ne devine pas le tarif d'une tête. */
export function prixFigeDeLaFin(a: Pick<RdvDeLaFin, 'priceXof' | 'seriesIndex' | 'forfait' | 'discountPct' | 'discountXof'>): number | undefined {
  if (a.seriesIndex && a.seriesIndex > 1) return 0;
  if (a.forfait) return Math.max(0, Math.round(Number(a.forfait.totalXof) || 0));
  if (typeof a.priceXof !== 'number' || !Number.isFinite(a.priceXof)) return undefined;
  return Math.max(0, Math.round(a.priceXof * (1 - (Number(a.discountPct) || 0) / 100)) - (Number(a.discountXof) || 0));
}

/** L'argent déjà reçu sur le rendez-vous : le journal des versements, sinon
    `paidXof`, et l'acompte seulement s'il est reconnu reçu. */
export const argentRecuDeLaFin = (a: Pick<RdvDeLaFin, 'payments' | 'paidXof' | 'depositXof' | 'depositConfirmed'>): number =>
  (a.payments && a.payments.length > 0 ? a.payments.reduce((s, p) => s + (Number(p.amountXof) || 0), 0) : Number(a.paidXof) || 0)
  + (a.depositConfirmed ? Math.max(0, Number(a.depositXof) || 0) : 0);

/** L'ACOMPTE DEMANDÉ QUE LA MAISON N'A PAS ENCORE VÉRIFIÉ (relecture du 6
    novembre 2026) : son montant, ou zéro. Tant que l'équipe ne l'a pas
    reconnu reçu, le serveur ne sait pas ce qu'elle doit vraiment (elle l'a
    peut-être versé) : la porte reste fermée, son règlement se fait au
    comptoir, et le personnel l'apprend. */
export const acompteAVerifier = (r: Pick<RdvDeLaFin, 'depositXof' | 'depositConfirmed'> | null): number =>
  (r && !r.depositConfirmed ? Math.max(0, Math.round(Number(r.depositXof) || 0)) : 0);

/** Ce qui reste dû, quand le prix est figé ; null sinon. */
export function resteConnuDeLaFin(a: RdvDeLaFin): number | null {
  const prix = prixFigeDeLaFin(a);
  return prix === undefined ? null : Math.max(0, prix - argentRecuDeLaFin(a));
}

/* LA PIÈCE, telle que la fonction la relit : les calculs de finance.ts, que
   regler-la-seance-pur.ts porte déjà (le banc les rejoue côte à côte). */
export type PieceDeLaFin = {
  id: string; kind?: string; status?: string; date?: string; apptId?: string;
  lines?: { qty?: number; unitXof?: number; discountPct?: number; discountXof?: number }[];
  globalDiscountPct?: number; globalDiscountXof?: number; payments?: { amountXof?: number }[];
};
const nombreDeLaFin = (x: unknown): number => (Number.isFinite(Number(x)) ? Number(x) : 0);
export function resteDeLaPieceDeLaFin(p: PieceDeLaFin): number {
  const sous = (p.lines ?? []).reduce((s, l) => s + Math.max(0, nombreDeLaFin(l.qty) * nombreDeLaFin(l.unitXof) * (1 - nombreDeLaFin(l.discountPct) / 100) - nombreDeLaFin(l.discountXof)), 0);
  const total = Math.max(0, Math.round(sous * (1 - nombreDeLaFin(p.globalDiscountPct) / 100)) - nombreDeLaFin(p.globalDiscountXof));
  const regle = p.payments && p.payments.length > 0 ? p.payments.reduce((s, v) => s + nombreDeLaFin(v.amountXof), 0) : p.status === 'payée' ? total : 0;
  return Math.max(0, total - regle);
}
/** La pièce du rendez-vous : une facture qui porte son identifiant, jamais
    annulée ; celle qui doit encore d'abord, puis la plus récente. */
export function pieceDuRdvDeLaFin<P extends PieceDeLaFin>(pieces: readonly P[], rdvId: string): P | null {
  const siennes = pieces.filter((p) => p && p.apptId === rdvId && (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');
  if (!siennes.length) return null;
  return [...siennes].sort((a, b) => (resteDeLaPieceDeLaFin(b) > 0 ? 1 : 0) - (resteDeLaPieceDeLaFin(a) > 0 ? 1 : 0) || String(b.date ?? '').localeCompare(String(a.date ?? '')))[0];
}
/* ⟨/reste-du-rdv⟩ */

/* ⟨regler-avant-apres⟩ */
/* RÉGLER AVANT ET APRÈS, DANS MA COURONNE — 7 novembre 2026.
   « Pourquoi je ne peux pas faire un paiement d'un RDV sur ma couronne à
   n'importe quel moment ? » (Yéman, 7 h 45). Tranché au sélecteur : « Avant
   et après ».

   TROIS MOMENTS, SANS CHEVAUCHEMENT (`momentDuReglement`) :
   · D'AVANCE, de sa réservation jusqu'à l'heure du rituel : « Régler
     d'avance » le prix connu. Le rendez-vous reste « confirmé » : il n'est
     honoré que quand elle vient. Un soin ajouté pendant la séance se règle
     en plus le jour même (la porte de la fin relit le reste).
   · LE JOUR MÊME, dès l'heure : la porte de la fin (⟨terminer-et-regler⟩),
     qui ne change pas.
   · APRÈS, dès le lendemain : un rendez-vous passé qui doit encore reste
     payable, sans limite de temps. Régler après ne pose JAMAIS « honoré » :
     on règle la pièce (ou, sans pièce, le rendez-vous) ; l'honneur reste au
     comptoir, ou à la règle de la fin quand elle avait déclaré avoir terminé.

   LE MONTANT VIENT TOUJOURS DU SERVEUR : le reste de SA pièce quand elle
   existe (elle fait foi), sinon le prix figé moins l'argent déjà reçu
   (⟨reste-du-rdv⟩). Sans pièce, le versement s'inscrit sur le rendez-vous
   (kkia-…, comme tout versement en ligne), sans nommer de pièce : la pièce du
   jour venu le reprend en « Acompte », à sa date, comme la Caisse le fait
   pour l'argent reçu au Carnet. Les noms portent « AvantApres ». */

/** Le moment du règlement : d'avance (avant l'heure du rituel), le jour même
    (dès l'heure, jusqu'à minuit à Cotonou), ou après (un jour d'après). Rien
    quand la date ou l'heure ne se lisent pas. */
export type MomentDuReglement = 'avance' | 'jour-meme' | 'apres';
export function momentDuReglement(r: Pick<RdvDeLaFin, 'date' | 'time'>, maintenantMs: number): MomentDuReglement | null {
  const jour = String(r.date ?? '').slice(0, 10);
  const debut = instantDuRituel(jour, r.time);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !Number.isFinite(debut)) return null;
  if (maintenantMs < debut) return 'avance';
  return jour < jourDeLaFin(maintenantMs) ? 'apres' : 'jour-meme';
}

/** Pourquoi « Régler d'avance » ou « Régler » (après) est ouvert, ou fermé. */
export type RaisonAvantApres =
  | 'ouverte' | 'introuvable' | 'annule' | 'pas-le-moment' | 'couvert' | 'absente' | 'comptoir'
  | 'pas-confirme' | 'clos' | 'en-preparation' | 'sans-prix' | 'deja-regle' | 'rien-a-regler';
/** `resteXof` : ce qu'elle réglera, quand la porte est ouverte (zéro quand
    tout est réglé) ; `surLaPiece` : il se règle sur sa pièce, sinon sur le
    rendez-vous. */
export type PorteAvantApres = { ouverte: boolean; raison: RaisonAvantApres; resteXof: number | null; surLaPiece: boolean };

/** LA PORTE D'AVANT ET D'APRÈS. Fermée, dans cet ordre : un annulé ; hors de
    son moment ; couvert par une formule ; absente ; « Passe au comptoir » sur
    sa fiche, ou un acompte demandé que la Maison n'a pas vérifié (le juste
    reste ne se connaît pas). Avec une pièce : son reste fait foi (soldée,
    « déjà réglé ») ; le rendez-vous doit être confirmé ou honoré. Sans pièce :
    seulement un rendez-vous « confirmé » (un honoré sans pièce a été clos au
    comptoir), dont elle n'a pas déclaré la fin (sa pièce se prépare au
    Trône), au prix FIGÉ ; sans prix figé, rien ne se devine. */
export function porteAvantApres(o: {
  quand: 'avance' | 'apres';
  rdv: RdvDeLaFin | null;
  maintenantMs: number;
  passeAuComptoir?: boolean;
  piece?: { resteXof: number } | null;
}): PorteAvantApres {
  const ferme = (raison: RaisonAvantApres, resteXof: number | null = null): PorteAvantApres => ({ ouverte: false, raison, resteXof, surLaPiece: false });
  const r = o.rdv;
  if (!r) return ferme('introuvable');
  if (r.status === 'annulé') return ferme('annule');
  if (momentDuReglement(r, o.maintenantMs) !== o.quand) return ferme('pas-le-moment');
  if (r.coveredBySub) return ferme('couvert');
  if (r.absente) return ferme('absente');
  if (o.passeAuComptoir === true || acompteAVerifier(r) > 0) return ferme('comptoir');
  if (o.piece) {
    const reste = Number(o.piece.resteXof);
    if (!Number.isFinite(reste)) return ferme('clos');
    if (Math.round(reste) <= 0) return ferme('deja-regle', 0);
    if (r.status !== 'confirmé' && r.status !== 'honoré') return ferme('pas-confirme');
    return { ouverte: true, raison: 'ouverte', resteXof: Math.round(reste), surLaPiece: true };
  }
  if (r.status === 'honoré') return ferme('clos');
  if (r.status !== 'confirmé') return ferme('pas-confirme');
  if (r.termineParElle?.le) return ferme('en-preparation');
  const reste = resteConnuDeLaFin(r);
  if (reste === null) return ferme('sans-prix');
  if (Math.round(reste) <= 0) return ferme(argentRecuDeLaFin(r) > 0 ? 'deja-regle' : 'rien-a-regler', 0);
  return { ouverte: true, raison: 'ouverte', resteXof: Math.round(reste), surLaPiece: false };
}

/** SANS PIÈCE, SEULEMENT CE QUE MA COURONNE A OUVERT. La page « Régler » ne
    règle un rendez-vous sans pièce (sur lui-même) que si son lien a été
    ouvert depuis Ma Couronne (`depuisLaCouronne`, posé par la fonction
    terminer-et-regler, que la base garde, 0172). Un lien posé au Trône
    (« Terminer la séance », « Envoyer le lien ») attend sa pièce comme avant :
    une cliente qui l'ouvre dans les secondes où la pièce voyage encore ne
    règle pas deux fois. */
export const ouvertDepuisLaCouronne = (r: { lienDeReglement?: { depuisLaCouronne?: { le?: string } | null } | null } | null): boolean =>
  !!r?.lienDeReglement?.depuisLaCouronne?.le;

/** L'ARGENT VERSÉ SUR LE RENDEZ-VOUS LUI-MÊME : son journal, sinon `paidXof`,
    sans l'acompte (la lecture d'`argentRecuDeLaFin`, l'acompte en moins). La
    base porte la même lecture (`argent_verse_sur_le_rdv`, 0172). */
export const argentVerseSurLeRdv = (a: Pick<RdvDeLaFin, 'payments' | 'paidXof'>): number =>
  (a.payments && a.payments.length > 0 ? a.payments.reduce((s, p) => s + (Number(p.amountXof) || 0), 0) : Number(a.paidXof) || 0);

/** RÉGLÉ D'AVANCE, IL NE S'ANNULE PAS PAR ELLE (7 novembre 2026). Un
    rendez-vous qui porte de l'argent versé (en ligne ou au Carnet) ne
    s'annule pas depuis Ma Couronne : aucun remboursement ne part tout seul.
    Elle écrit à la Maison, qui annule au Trône et décide. L'acompte seul ne
    change rien (il reste acquis, comme avant). Déplacer, lui, reste permis :
    le versement suit le rendez-vous. */
export const annulationParElle = (r: Pick<RdvDeLaFin, 'payments' | 'paidXof'> | null): 'permise' | 'ecrire-a-la-maison' =>
  (r && Math.round(argentVerseSurLeRdv(r)) > 0 ? 'ecrire-a-la-maison' : 'permise');

/** UNE TÊTE DE SON FOYER : la fiche d'un mineur de la famille dont elle est
    la payeuse, jamais archivée. La règle de la base (`est_ma_tete`, 0036),
    qui ouvre déjà ces rendez-vous dans Ma Couronne : moins de dix-huit ans
    révolus, une date de naissance lisible (la minorité ne se présume pas). */
export function teteDuCompte(o: {
  parents: readonly string[];
  tete: { familyId?: unknown; birthday?: unknown; archived?: unknown } | null;
  payeur: unknown;
  aujourdhui: string;
}): boolean {
  const t = o.tete;
  const payeur = String(o.payeur ?? '');
  const naissance = String(t?.birthday ?? '').slice(0, 10);
  const jour = /^(\d{4})-(\d{2}-\d{2})$/.exec(String(o.aujourdhui ?? '').slice(0, 10));
  if (!t || !String(t.familyId ?? '') || t.archived === true || t.archived === 'true') return false;
  if (!payeur || !o.parents.includes(payeur) || !jour || !/^\d{4}-\d{2}-\d{2}$/.test(naissance)) return false;
  return naissance > `${Number(jour[1]) - 18}-${jour[2]}`;
}

/** LE VERSEMENT POSÉ SUR LE RENDEZ-VOUS, quand il n'a pas de pièce : celui de
    la transaction vérifiée chez KkiaPay (kkia-…), à sa date, sans nommer de
    pièce (la pièce du jour venu le reprend en « Acompte » ; un versement qui
    nommerait une pièce ferait croire au Trône qu'elle existe), `paidXof` à
    jour, et le lien qui dit quand il a servi. Un rejeu ne double rien. */
export function versementSurLeRdv<R extends Pick<RdvDeLaFin, 'payments' | 'paidXof' | 'lienDeReglement'>>(
  r: R,
  v: { id: string; amountXof: number; date: string; time?: string; method?: string; cashbox?: string; note?: string },
  quand: 'avance' | 'apres',
): R {
  if ((r.payments ?? []).some((x) => (x as { id?: string }).id === v.id)) return r;
  const montant = Math.round(Number(v.amountXof) || 0);
  const dit = quand === 'avance' ? 'D’avance' : 'Après le rituel';
  return {
    ...r,
    paidXof: Math.round(argentVerseSurLeRdv(r)) + montant,
    payments: [...(r.payments ?? []), { id: v.id, amountXof: montant, date: v.date, method: v.method, cashbox: v.cashbox, note: v.note ? `${dit} · ${v.note}` : dit }],
    ...(r.lienDeReglement ? { lienDeReglement: { ...r.lienDeReglement, payeLe: `${v.date}T${v.time ?? '00:00'}` } } : {}),
  } as R;
}

/** La date d'une page ou d'une notification : « 12 novembre 2026 », l'année toujours. */
const MOIS_AVANT_APRES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function jourDitAvantApres(iso: unknown): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return '';
  return `${Number(m[3]) === 1 ? '1er' : Number(m[3])} ${MOIS_AVANT_APRES[Number(m[2]) - 1]} ${m[1]}`;
}
const francsAvantApres = (xof: number): string => `${String(Math.round(xof)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;

/** LA PAGE « RÉGLER » D'UN RENDEZ-VOUS SANS PIÈCE (d'avance, ou passé au prix
    figé) : la forme de la page qui existe, le total annoncé, ce qui est déjà
    reçu, le reste. Aucun merci pour l'équipe ici : il se donne le jour du
    rituel, sur sa pièce. Aucun nom de maître : la Maison choisit qui
    s'occupe d'elle. Tout réglé : « réglée ». */
export function pageSansPiece(o: {
  rdv: RdvDeLaFin; porte: PorteAvantApres; quand: 'avance' | 'apres';
  prenom: string; reference: string; branchId?: string;
}) {
  const prix = prixFigeDeLaFin(o.rdv) ?? 0;
  const reste = o.porte.ouverte ? Math.max(0, Math.round(o.porte.resteXof ?? 0)) : 0;
  return {
    etat: (o.porte.ouverte && reste > 0 ? 'a-regler' : 'reglee') as 'a-regler' | 'reglee',
    prenom: String(o.prenom ?? '').trim().replace(/\s+/g, ' '),
    maitre: '',
    jour: String(o.rdv.date ?? '').slice(0, 10),
    lignes: [{ label: 'Total annoncé', montantXof: prix }],
    totalXof: prix,
    recuXof: Math.round(argentRecuDeLaFin(o.rdv)),
    resteXof: reste,
    pourboire: false,
    reference: o.reference,
    branchId: o.branchId ?? '',
    sansPiece: o.quand,
  };
}

/** LE PERSONNEL L'APPREND, une fois par versement : le prénom, le rituel, le
    montant ; et ce qui dépasse le reste, gardé au registre, à rapprocher.
    Aucun pronom : la civilité ne se suppose pas. */
export function notificationAvantApres(o: { prenom: string; quand: 'avance' | 'apres'; jour: string; heure?: string; montantXof: number; enPlusXof: number }): { titre: string; corps: string; url: string } {
  const nom = String(o.prenom ?? '').trim() || 'Une cliente';
  const h = /^(\d{1,2}):(\d{2})/.exec(String(o.heure ?? ''));
  const heure = h ? (h[2] === '00' ? ` à ${Number(h[1])} h` : ` à ${Number(h[1])} h ${h[2]}`) : '';
  const plus = o.enPlusXof > 0 ? ` ${francsAvantApres(o.enPlusXof)} de plus, gardés au registre : à rapprocher.` : '';
  return {
    titre: o.quand === 'avance' ? `${nom} a réglé d’avance` : `${nom} a réglé un rituel passé`,
    corps: `Rituel du ${jourDitAvantApres(o.jour)}${heure} : ${francsAvantApres(o.montantXof)} en ligne, inscrits sur le rendez-vous.`
      + (o.quand === 'avance' ? ' Le rendez-vous reste confirmé ; le jour venu, ce versement compte à sa pièce.' : ' La pièce se fait au Trône, le versement y compte.')
      + plus,
    url: '/trone/#/carnet',
  };
}
/* ⟨/regler-avant-apres⟩ */

/** Le rendez-vous après le règlement : son versement (s'il y en a un à
    poser), puis l'honneur si elle avait déclaré avoir terminé et que sa pièce
    est soldée. Rend la ligne à écrire, ou `avant` si rien ne change. */
function rdvApresLeReglement(avant: RdvLu, v: VersementLu | null, pieceId: string, resteXof: number, quand: Date, parLeFoyer = false, parLaPiece = false): RdvLu {
  const regleBrut = v ? rdvRegle(avant, v, pieceId, parLeFoyer) : avant;
  /* Payé par le lien d'une de ses factures (M3, 18 décembre) : le lien du
     rendez-vous ne se dit pas payé — il règle encore l'autre facture. */
  const regle = parLaPiece && regleBrut !== avant && avant.lienDeReglement ? ({ ...regleBrut, lienDeReglement: avant.lienDeReglement } as RdvLu) : regleBrut;
  const honneur = honneurAuReglement({ rdv: regle as any, resteXof, maintenantMs: quand.getTime() });
  return honneur ? ({ ...regle, status: 'honoré', honoreAuReglement: honneur } as RdvLu) : regle;
}

/* ── La limite de débit, la même table que les demandes du site (0007) ── */
const ipOf = (req: Request): string => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
async function permis(ip: string, seau: string, plafond: number): Promise<boolean> {
  const depuis = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count, error } = await admin.from('edge_rate_limits').select('*', { count: 'exact', head: true })
    .eq('bucket', seau).eq('ip', ip).gte('at', depuis);
  if (error) return true; // table absente : ne pas bloquer un règlement
  if ((count ?? 0) >= plafond) return false;
  await admin.from('edge_rate_limits').insert({ bucket: seau, ip });
  return true;
}

type Ligne = { id: string; branch_id: string; data: any };

/** LE RENDEZ-VOUS DU JETON — celui de la cliente, OU celui de son invitée
    (23 novembre 2026, « régler à deux »). Le second ne sert qu'à payer le
    reste ; la fonction dit laquelle des deux portes on a poussée. */
async function leRdvDuJetonOuDeLInvitee(jeton: string): Promise<{ rdv: Ligne; parInvitee: boolean } | null> {
  const direct = await leRdvDuJeton(jeton);
  if (direct) return { rdv: direct, parInvitee: false };
  const { data, error } = await admin.from('appointments').select('id,branch_id,data')
    .eq('data->lienDInvitee->>jeton', jeton).limit(2);
  if (error) throw new Error(error.message);
  const lues = (data ?? []) as Ligne[];
  return lues.length === 1 ? { rdv: lues[0], parInvitee: true } : null;
}

/** Le rendez-vous du jeton : un seul, sinon personne. UN JETON D'AVANT
    (17 décembre 2026, critique #8) : deux postes avaient tiré chacun le leur,
    la fusion a gardé l'un et rangé l'autre dans `anciens` ; le message déjà
    parti avec le second ouvre encore la même séance (sa référence est celle
    du rendez-vous, pas du jeton). */
async function leRdvDuJeton(jeton: string): Promise<Ligne | null> {
  const { data, error } = await admin.from('appointments').select('id,branch_id,data')
    .eq('data->lienDeReglement->>jeton', jeton).limit(2);
  if (error) throw new Error(error.message);
  if (data && data.length > 0) return data.length === 1 ? (data[0] as Ligne) : null;
  const { data: dAvant, error: refus } = await admin.from('appointments').select('id,branch_id,data')
    .filter('data->lienDeReglement->anciens', 'cs', JSON.stringify([jeton])).limit(2);
  if (refus) throw new Error(refus.message);
  return dAvant && dAvant.length === 1 ? (dAvant[0] as Ligne) : null;
}

/* ══ LA QUATRIÈME PORTE : LE LIEN D'UNE PIÈCE — 17 décembre 2026 ═════════
   Les Portes du paiement, vague E (L03). Une facture sans rendez-vous, ou
   l'une de plusieurs factures ouvertes d'un rendez-vous, a son lien dans
   `liens_de_reglement` (0301), porte « piece », cible l'identifiant de la
   pièce. Le jeton se tire au seul serveur (terminer-et-regler, action
   `lien`) ; ici on le lit. Un jeton remplacé (`remplace_par`) mène au
   vivant ; un jeton d'avant (`anciens`) aussi. La table absente (la
   fonction servie avant 0301) ne fait rien tomber : aucun lien de pièce.
   LE JETON DEMANDÉ VA JUSQU'AU REGISTRE (contre-relecture du 18 décembre,
   M6) : sa page ouverte sur A, A remplacé par B pendant qu'elle paie, le
   registre reçoit `reg-lien-A`. Le lien lu garde donc le jeton demandé
   (`demande`) et toute sa chaîne (`chaine` : le vivant, ses jetons d'avant,
   ceux qu'il a remplacés) ; la porte inscrit la référence demandée et
   accepte une ligne de la chaîne, le filet et la page lisent la chaîne
   entière. */
type LienDUnePiece = { jeton: string; porte: string; cible: string; branch_id: string | null; tapgo: any; anciens?: string[] | null; remplace_par?: string | null; data: any; demande?: string; chaine?: string[] };
const CHAMPS_DU_LIEN = 'jeton,porte,cible,branch_id,tapgo,anciens,remplace_par,data';
/** La table n'est pas encore là : rien à lire, jamais une panne. */
const sansLaTableDesLiens = (e: { code?: string; message?: string } | null | undefined): boolean =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(String(e.message ?? '')));
/** LA CHAÎNE D'UN LIEN VIVANT : lui, ses jetons d'avant, ceux qu'il a remplacés (trois pas au plus), le jeton demandé. */
async function laChaineDuLien(vivant: LienDUnePiece, demande: string, parcourus: readonly string[]): Promise<string[]> {
  const chaine = new Set<string>([vivant.jeton, demande, ...parcourus, ...(Array.isArray(vivant.anciens) ? vivant.anciens : [])].filter((j) => estUnJeton(j)));
  let front = [vivant.jeton];
  for (let pas = 0; pas < 3 && front.length > 0; pas++) {
    const { data, error } = await admin.from('liens_de_reglement').select('jeton').eq('porte', 'piece').in('remplace_par', front).limit(20);
    if (error) { if (sansLaTableDesLiens(error)) break; throw new Error(error.message); }
    front = ((data ?? []) as { jeton: string }[]).map((x) => String(x.jeton)).filter((j) => estUnJeton(j) && !chaine.has(j));
    for (const j of front) chaine.add(j);
  }
  return [...chaine];
}
/** Les références au registre de toute la chaîne du lien. */
const lesReferencesDuLien = (lien: LienDUnePiece): string[] => [...new Set([lien.jeton, ...(lien.chaine ?? [])])].map(referenceDuLien);
async function leLienDuJeton(jeton: string): Promise<LienDUnePiece | null> {
  let cherche = jeton;
  const parcourus: string[] = [];
  for (let pas = 0; pas < 3; pas++) {
    const { data, error } = await admin.from('liens_de_reglement').select(CHAMPS_DU_LIEN).eq('jeton', cherche).eq('porte', 'piece').maybeSingle();
    if (error) { if (sansLaTableDesLiens(error)) return null; throw new Error(error.message); }
    if (!data) break;
    const l = data as LienDUnePiece;
    if (!l.remplace_par) return { ...l, demande: jeton, chaine: await laChaineDuLien(l, jeton, parcourus) };
    parcourus.push(cherche);
    cherche = String(l.remplace_par);
  }
  if (cherche !== jeton) return null;
  const { data: dAvant, error: refus } = await admin.from('liens_de_reglement').select(CHAMPS_DU_LIEN)
    .eq('porte', 'piece').is('remplace_par', null).contains('anciens', [jeton]).limit(2);
  if (refus) { if (sansLaTableDesLiens(refus)) return null; throw new Error(refus.message); }
  if (!dAvant || dAvant.length !== 1) return null;
  const vivant = dAvant[0] as LienDUnePiece;
  return { ...vivant, demande: jeton, chaine: await laChaineDuLien(vivant, jeton, []) };
}
/** La pièce du lien, relue à l'instant. */
async function laPieceDuLien(lien: LienDUnePiece): Promise<Ligne | null> {
  const { data, error } = await admin.from('invoices').select('id,branch_id,data').eq('id', lien.cible).maybeSingle();
  if (error) throw new Error(error.message);
  return (data ?? null) as Ligne | null;
}

/** Les pièces du rendez-vous, relues à l'instant. */
async function lesPiecesDuRdv(rdvId: string): Promise<Ligne[]> {
  const { data, error } = await admin.from('invoices').select('id,branch_id,data').eq('data->>apptId', rdvId).limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []) as Ligne[];
}

async function laPiece(rdvId: string): Promise<Ligne | null> {
  const lignes = await lesPiecesDuRdv(rdvId);
  const choisie = laPieceDuRdv(lignes.map((l) => ({ ...(l.data ?? {}), id: l.id })), rdvId);
  return choisie ? lignes.find((l) => l.id === choisie.id) ?? null : null;
}

/* LE PRÉNOM D'USAGE (11 novembre 2026, « écrire tout le prénom Anne-Marie »,
   Y.) : la page du rendez-vous disait « Merci, Anne ». Copie du bloc de
   `src/shared/civilite.ts` entre ses repères ; verifie-le-prenom-d-usage
   la compare, caractère pour caractère. */
/* ⟨prenom-d-usage⟩ */
/** LES PRÉNOMS QUI SE COMPOSENT (liste du 7 novembre 2026) : en tête d'un nom
    de trois mots ou plus sans NOM en capitales, ils prennent le mot suivant. */
const PRENOMS_QUI_SE_COMPOSENT: readonly string[] = ['Marie', 'Anne', 'Jean', 'Paul', 'Pierre', 'Louis'];
/** Les particules d'un nom de famille : « de », « da », « d'Agbo »… */
const PARTICULE_DU_NOM = /^(?:de|da|do|dos|das|du|des|di|del|della|van|von|le|la|d['’]\S*)$/i;
/** Un mot tout en capitales : au moins deux lettres, accents compris, l'apostrophe et le trait d'union admis. */
const motEnCapitales = (m: string): boolean => /^[\p{Lu}'’-]+$/u.test(m) && (m.match(/\p{Lu}/gu) ?? []).length >= 2;
/** La capitale d'un second prénom écrit en minuscules ; rien d'autre ne bouge. */
const capitaleDuSecond = (m: string): string => (/^\p{Ll}/u.test(m) ? `${m.charAt(0).toUpperCase()}${m.slice(1)}` : m);

/** LE PRÉNOM QUE LE TRÔNE DEVINE d'un nom complet (les règles 2 à 5). Le
    trait d'union se recolle dans le prénom, jamais vers un NOM en capitales
    (« Awa - KOSSI » reste deux mots). */
const prenomDevine = (nom: unknown): string => {
  const mots = String(nom ?? '').trim().replace(/\s+/g, ' ')
    .replace(/(\S+) ?- ?(?=(\S+))/g, (tout: string, g: string, d: string) => (motEnCapitales(g) || motEnCapitales(d) ? tout : `${g}-`))
    .split(' ').filter(Boolean);
  if (mots.length === 0) return '';
  const nomDeFamille = mots.findIndex((m, i) => i > 0 && motEnCapitales(m));
  if (nomDeFamille > 0) {
    const fin = mots.findIndex((m, i) => i > 0 && (i >= nomDeFamille || !/^\p{L}/u.test(m)));
    const prenoms = mots.slice(0, fin);
    while (prenoms.length > 1 && PARTICULE_DU_NOM.test(prenoms[prenoms.length - 1])) prenoms.pop();
    return prenoms.map((m, i) => (i > 0 && !PARTICULE_DU_NOM.test(m) ? capitaleDuSecond(m) : m)).join(' ');
  }
  const premier = mots[0].toLowerCase();
  const second = mots[1] ?? '';
  if (mots.length >= 3 && PRENOMS_QUI_SE_COMPOSENT.some((p) => p.toLowerCase() === premier) && /^\p{L}/u.test(second) && !PARTICULE_DU_NOM.test(second)) {
    return `${mots[0]} ${capitaleDuSecond(second)}`;
  }
  return mots[0];
};

/** LE PRÉNOM D'USAGE d'une cliente : celui de sa fiche, sinon celui que le
    Trône devine de son nom. `repli` sert quand la fiche manque mais qu'un nom
    est connu ailleurs (le rendez-vous, la demande du site). */
const prenomDUsage = (c: { name?: unknown; prenomUsage?: unknown } | null | undefined, repli?: unknown): string => {
  const note = String(c?.prenomUsage ?? '').trim().replace(/\s+/g, ' ');
  return note || prenomDevine(c?.name ?? repli);
};
/* ⟨/prenom-d-usage⟩ */

/** Son prénom d'usage : celui de sa fiche, sinon deviné de son nom ou du nom du rendez-vous. */
async function prenomDUsageDe(clientId: unknown, repli: unknown): Promise<string> {
  if (!clientId) return prenomDUsage(null, repli);
  const { data } = await admin.from('clients').select('data').eq('id', String(clientId)).maybeSingle();
  return prenomDUsage((data?.data as { name?: unknown; prenomUsage?: unknown } | undefined) ?? null, repli);
}

/* ── RÉGLER AVANT ET APRÈS (7 novembre 2026) : un rendez-vous sans pièce ── */

/** « Passe au comptoir » sur la fiche de la tête du rendez-vous. */
async function passeAuComptoirDe(clientId: unknown): Promise<boolean> {
  if (!clientId) return false;
  const { data } = await admin.from('clients').select('data').eq('id', String(clientId)).maybeSingle();
  return data?.data?.passeAuComptoir === true;
}

/** LA PORTE D'UN RENDEZ-VOUS SANS PIÈCE, d'avance ou après coup, telle que la
    règle la juge (⟨regler-avant-apres⟩) ; null quand ce n'est pas son chemin :
    son lien n'a pas été ouvert depuis Ma Couronne (un lien du Trône attend sa
    pièce, comme avant), ou c'est le jour même dès l'heure (la porte de la
    fin). Elle a déclaré avoir terminé : la règle ferme (« en-preparation »),
    le Trône écrit sa pièce et la page l'attend, comme avant. */
async function laPorteSansPiece(l: { id: string; data: any }, maintenantMs: number): Promise<{ porte: PorteAvantApres; moment: 'avance' | 'apres' } | null> {
  const r = { ...(l.data ?? {}), id: l.id };
  if (!ouvertDepuisLaCouronne(r)) return null;
  const moment = momentDuReglement(r, maintenantMs);
  if (moment !== 'avance' && moment !== 'apres') return null;
  const porte = porteAvantApres({ quand: moment, rdv: r, maintenantMs, passeAuComptoir: await passeAuComptoirDe(r.clientId), piece: null });
  return { porte, moment };
}

/** Le personnel est prévenu, une fois par versement : la notification existante (push-notify, mode `staff`). */
async function previensLePersonnel(n: { titre: string; corps: string; url: string }): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/push-notify`, {
      method: 'POST', signal: AbortSignal.timeout(6000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${SERVICE_KEY}` },
      body: JSON.stringify({ mode: 'staff', title: n.titre, body: n.corps, url: n.url }),
    });
  } catch (e) {
    console.error('regler-la-seance: notification', String((e as Error)?.message ?? e).slice(0, 120));
  }
}

/** L'ARGENT D'UN RENDEZ-VOUS SANS PIÈCE : le registre est déjà écrit (par
    `appliquer`) ; la porte se rejuge sur le rendez-vous relu à l'instant ;
    fermée, l'argent reste au registre, « à rapprocher » au comptoir, comme un
    argent qui ne couvre pas le reste. Ouverte : le versement kkia-<id>
    s'inscrit sur le rendez-vous, sous condition (le Trône écrit les mêmes
    lignes), sans nommer de pièce ; le statut ne bouge pas (jamais honoré) ;
    le personnel l'apprend. Un rejeu ne double rien. */
async function appliquerSansPiece(rdv: Ligne, t: { id: string; amountXof: number; feesXof: number; source?: string }): Promise<
  { ok: true; deja?: boolean; versementXof: number; pourboireXof: number; honore?: boolean } | { ok: false; erreur: string; status: number }
> {
  const id = `${PREFIXE_DU_VERSEMENT}${t.id}`;
  for (let essai = 0; essai < 3; essai++) {
    const { data: frais, error } = await admin.from('appointments').select('id,branch_id,data,updated_at').eq('id', rdv.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!frais) return { ok: false, erreur: 'sans_piece', status: 409 };
    const r = { ...(frais.data ?? {}), id: frais.id };
    if ((r.payments ?? []).some((x: any) => x?.id === id)) return { ok: true, deja: true, versementXof: 0, pourboireXof: 0, honore: false };
    const quand = new Date();
    const sp = await laPorteSansPiece(frais, quand.getTime());
    if (!sp || !sp.porte.ouverte || !sp.porte.resteXof) {
      return { ok: false, erreur: sp?.porte.raison === 'deja-regle' ? 'deja_reglee' : 'sans_piece', status: 409 };
    }
    const partage = partageDuPaiement(t.amountXof, sp.porte.resteXof);
    if (!partage.ok) return { ok: false, erreur: partage.raison, status: 409 };
    const v = versementEnLigne({ transactionId: t.id, montantXof: partage.versementXof, source: t.source, quand });
    /* CE QUI DÉPASSE, RANGÉ (1er décembre 2026, 0266) : le rendez-vous porte
       la transaction, le registre ne la compte donc plus entière ; le surplus
       que la notification dit « à rapprocher » s'y écrit, sous la clé du
       versement. TOUJOURS, et AVANT l'écriture du rendez-vous (relecture
       A6) : zéro efface une entrée d'avant sous la même clé (« pièce
       annulée », « pièce introuvable »), qui sinon ferait compter l'argent
       deux fois une fois le rendez-vous porteur. Idempotent : rejoué à
       l'essai suivant, il n'écrit rien de plus. */
    await rangeAuRegistre(t.id, v.id, partage.pourboireXof, 'trop_percu', { rdvId: rdv.id, le: quand.toISOString() });
    const neuf = versementSurLeRdv(r, v, sp.moment);
    let q = admin.from('appointments').update({ data: neuf }).eq('id', rdv.id);
    if (frais.updated_at) q = q.eq('updated_at', frais.updated_at);
    const { data: ecrites, error: refus } = await q.select('id');
    if (refus) throw new Error(refus.message);
    /* La ligne a bougé entre la lecture et l'écriture : on relit, on rejuge. */
    if (!(ecrites ?? []).length) continue;
    await previensLePersonnel(notificationAvantApres({
      prenom: await prenomDUsageDe(r.clientId, r.clientName), quand: sp.moment, jour: String(r.date ?? ''), heure: String(r.time ?? ''),
      montantXof: partage.versementXof, enPlusXof: partage.pourboireXof,
    }));
    return { ok: true, versementXof: partage.versementXof, pourboireXof: partage.pourboireXof, honore: false };
  }
  return { ok: false, erreur: 'ecriture', status: 409 };
}

type KkiaTransaction = { status?: string; amount?: number; fees?: number; source?: string; failureMessage?: string };
async function transaction(transactionId: string): Promise<KkiaTransaction> {
  const res = await fetch(`${KKIA_BASE}${KKIA_VERIFY_PATH}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': Deno.env.get('KKIAPAY_PUBLIC_KEY') ?? '',
      'x-private-key': Deno.env.get('KKIAPAY_PRIVATE_KEY') ?? '',
      'x-secret-key': Deno.env.get('KKIAPAY_SECRET_KEY') ?? '',
    },
    body: JSON.stringify({ transactionId }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(res.status === 404 ? 'transaction_introuvable' : `kkiapay_${res.status} ${detail.slice(0, 160)}`);
  }
  return (await res.json()) as KkiaTransaction;
}

/* LE TPE DE POCHE SUR LE VERSEMENT — lot 2b, 26 novembre 2026. La séance
   qu'une employée a ouverte sur son TPE (`lienDeReglement.tpe`, posé par
   `tpe-de-poche`) et réglée dans les deux heures porte son nom : « encaissé
   par Brice · TPE de poche », comme une main du comptoir (Revenu du jour, la
   Caisse le disent déjà). Au-delà, la cliente a pu régler seule par son lien :
   le versement se tait plutôt que de deviner. Tenue aussi dans collecte-mtn. */
const FENETRE_DU_TPE_SUR_LE_VERSEMENT_MS = 2 * 60 * 60_000;
function leTpeDuReglement(lien: unknown, quandMs: number): { encaissePar: string; tpe: { membreId: string; nom: string } } | null {
  const m = ((lien ?? {}) as { tpe?: { nom?: unknown; membreId?: unknown; le?: unknown } }).tpe;
  const nom = String(m?.nom ?? '').trim();
  const membreId = String(m?.membreId ?? '').trim();
  const le = Date.parse(String(m?.le ?? ''));
  if (!nom || !membreId || !Number.isFinite(le)) return null;
  const ecart = quandMs - le;
  if (ecart < -5 * 60_000 || ecart > FENETRE_DU_TPE_SUR_LE_VERSEMENT_MS) return null;
  return { encaissePar: `${nom} · TPE de poche`, tpe: { membreId, nom } };
}

/* ══ UNE SEULE PORTE — 1er décembre 2026 (audit du Trône, A6, 0266) ══════
   La pièce ne se réécrit plus ici. Avant, la fonction relisait la pièce,
   calculait la pièce réglée, puis l'écrivait entière, sans condition : un
   versement posé au comptoir entre les deux disparaissait, et ce qui
   dépassait le reste devenait un pourboire sans que personne le dise.
   `verse_sur_la_piece` (la base) tient la pièce sous verrou, refuse un
   versement déjà posé, relit le reste, pose ce qui est dû, garde le merci
   que la page dit avoir choisi, et range le reste « à rapprocher » sur la
   ligne de la transaction au registre. La fonction ne garde que ce qui
   vient d'elle : la ligne du versement (le moyen, la note, le TPE), la
   trace, et le rendez-vous qui suit. */
type PoseALaPiece = {
  ok: boolean; raison?: string; dejaVerse?: boolean; surLeRdv?: boolean; pieceId?: string;
  versementXof?: number; pourboireXof?: number; aRapprocherXof?: number; resteXof?: number; statut?: string;
};
async function verseSurLaPiece(pieceId: string, versement: Record<string, unknown>): Promise<PoseALaPiece> {
  const { data, error } = await admin.rpc('verse_sur_la_piece', { p_piece_id: pieceId, p_versement: versement });
  if (error) throw new Error(`verse_sur_la_piece : ${error.message}`);
  return ((data ?? null) as PoseALaPiece | null) ?? { ok: false, raison: 'sans_reponse' };
}
/** SON MERCI RENDU À UN VERSEMENT DÉJÀ POSÉ (seconde relecture A6) : la porte
    passe la différence de l'entrée « à rapprocher » de ce versement au
    merci de la pièce, une fois (la trace le dit) ; `merciSeulement` : un
    versement absent n'est jamais posé par cet appel. Rend le merci passé. */
async function rendsSonMerci(pieceId: string, versementId: string, t: { id: string; amountXof: number }, choix: ChoixDeLaPage): Promise<number> {
  if (!(choix.pourboireXof > 0) || !(t.amountXof > 0)) return 0;
  /* Une porte en panne ne fait pas tomber un règlement déjà posé : le merci reste « à rapprocher ». */
  try {
    const pose = await verseSurLaPiece(pieceId, { id: versementId, montantXof: t.amountXof, pourboireChoisiXof: choix.pourboireXof, registre: t.id, merciSeulement: true });
    return pose.ok && pose.dejaVerse ? Math.max(0, Math.round(Number(pose.pourboireXof) || 0)) : 0;
  } catch (e) {
    console.error('regler-la-seance : le merci n a pas ete rendu', t.id.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    return 0;
  }
}
/** « À rapprocher » sur la ligne de la transaction au registre (une clé, une fois). */
async function rangeAuRegistre(transactionId: string, cle: string, xof: number, raison: string, detail: Record<string, unknown> = {}): Promise<void> {
  const { data, error } = await admin.rpc('range_au_registre', { p_id: transactionId, p_cle: cle, p_xof: Math.max(0, Math.round(xof)), p_raison: raison, p_detail: detail });
  if (error) throw new Error(`range_au_registre : ${error.message}`);
  if ((data as { ok?: boolean } | null)?.ok !== true) console.error('regler-la-seance : registre', (data as { raison?: string } | null)?.raison ?? '?');
}

/** CE QUE LA PAGE A CHOISI ET VU (1er décembre 2026) : le merci qu'elle a
    choisi (zéro sans merci) et le reste qu'elle affichait. Rien d'autre ne
    vient d'elle : le montant vient de KkiaPay, le reste de la pièce relue
    sous verrou. Une page d'avant ne dit rien : tout ce qui dépasse le reste
    est alors « à rapprocher », jamais un merci deviné. */
type ChoixDeLaPage = { pourboireXof: number; resteVuXof?: number };
const SANS_CHOIX: ChoixDeLaPage = { pourboireXof: 0 };
function choixDeLaPage(b: any): ChoixDeLaPage {
  const p = Math.floor(Number(b?.pourboireXof));
  const r = Math.round(Number(b?.resteVuXof));
  return { pourboireXof: Number.isFinite(p) && p > 0 ? Math.min(p, 1_000_000) : 0, ...(Number.isFinite(r) && r >= 0 && b?.resteVuXof !== undefined && b?.resteVuXof !== null ? { resteVuXof: r } : {}) };
}

/* ══ L'ARGENT POSÉ ═══════════════════════════════════════════════════════
   Le registre d'abord (sa clé est la transaction : elle ne règle qu'UN
   rendez-vous), puis la pièce par la porte de la base, puis le rendez-vous.
   Une transaction déjà posée ne se pose plus ; un argent plus court que le
   reste se pose en partie (la page relit ce qui reste) ; ce qui dépasse le
   reste et le merci choisi est « à rapprocher » au registre : on ne perd
   jamais un franc reçu, on n'en devine aucun. */
async function appliquer(rdv: Ligne, t: { id: string; amountXof: number; feesXof: number; source?: string }, choix: ChoixDeLaPage = SANS_CHOIX, parSonPaiement = false): Promise<
  { ok: true; deja?: boolean; versementXof: number; pourboireXof: number; aRapprocherXof?: number; resteXof?: number; honore?: boolean } | { ok: false; erreur: string; status: number }
> {
  const reference = referenceDuRdv(rdv.id);
  const r = rdv.data ?? {};
  const { error: insErr } = await admin.from('payments').insert({
    id: t.id, branch_id: rdv.branch_id,
    data: {
      id: t.id, branchId: rdv.branch_id, provider: 'kkiapay', amountXof: t.amountXof, feesXof: t.feesXof,
      method: t.source ?? undefined, partnerId: reference, clientId: r.clientId || undefined, status: 'success', at: new Date().toISOString(),
    },
  });
  if (insErr) {
    if (insErr.code !== '23505') throw new Error(insErr.message);
    const { data: inscrit } = await admin.from('payments').select('data').eq('id', t.id).maybeSingle();
    if (String(inscrit?.data?.partnerId ?? '') !== reference) return { ok: false, erreur: 'transaction_deja_utilisee', status: 409 };
  }

  const pieceLigne = await laPiece(rdv.id);
  /* Sans pièce (7 novembre 2026) : d'avance ou après coup, sur le rendez-vous, si Ma Couronne l'a ouvert ; sinon 409 comme avant. */
  if (!pieceLigne) return await appliquerSansPiece(rdv, t);
  const piece: PieceLue = { ...(pieceLigne.data ?? {}), id: pieceLigne.id };
  /* RÉGLÉE SANS PIÈCE, PUIS LA PIÈCE EST VENUE (7 novembre 2026) : la
     transaction est déjà sur le rendez-vous (d'avance, ou après coup), et la
     pièce l'a reprise en « Acompte ». Le filet la relit à chaque ouverture :
     elle ne se pose JAMAIS une seconde fois sur la pièce. */
  if (dejaInscrit(piece, t.id) || (r.payments ?? []).some((x: any) => x?.id === `${PREFIXE_DU_VERSEMENT}${t.id}`)) {
    /* SON MERCI, QUAND UN AUTRE L'A POSÉ D'ABORD (seconde relecture A6) : un
       autre lecteur (l'invitée, un second onglet, le Trône) a posé ce
       paiement sans le merci qu'elle avait choisi ; son règlement, qui
       nomme CETTE transaction, le lui rend (`merciSeulement` : la porte ne
       pose jamais rien d'autre). Une lecture ne le fait pas : son merci en
       vol peut être celui d'une autre fenêtre. */
    const pourboireXof = parSonPaiement && dejaInscrit(piece, t.id) ? await rendsSonMerci(piece.id, `${PREFIXE_DU_VERSEMENT}${t.id}`, t, choix) : 0;
    /* Un rejeu : l'argent est posé. Si l'honneur, ou le versement du rendez-vous, n'avaient pas pu s'écrire, ils s'écrivent. */
    const honore = await suisLeRdv(rdv.id, versementPose(piece, `${PREFIXE_DU_VERSEMENT}${t.id}`), piece.id, resteDeLaPiece(piece), new Date());
    return { ok: true, deja: true, versementXof: 0, pourboireXof, honore };
  }

  const quand = new Date();
  const parLeTpe = leTpeDuReglement(r.lienDeReglement, quand.getTime());
  const v = { ...versementEnLigne({ transactionId: t.id, montantXof: t.amountXof, source: t.source, quand }), ...(parLeTpe ?? {}) };
  const { id: _cle, amountXof: _montant, ...ligne } = v;
  const pose = await verseSurLaPiece(piece.id, {
    id: v.id, montantXof: t.amountXof, pourboireChoisiXof: choix.pourboireXof,
    ...(choix.resteVuXof !== undefined ? { resteVuXof: choix.resteVuXof } : {}),
    quand: quand.toISOString(), ligne,
    trace: { transactionId: t.id, payeLe: quand.toISOString(), fraisXof: t.feesXof, ...(moyenDit(t.source) ? { moyen: moyenDit(t.source) } : {}) },
    defauts: { payment: CAISSE_EN_LIGNE, cashbox: CAISSE_EN_LIGNE },
    registre: t.id,
    /* Posé à l'instant par un autre lecteur : son règlement lui rend son merci (seconde relecture A6). */
    ...(parSonPaiement ? { rendsLeMerci: true } : {}),
  });
  if (!pose.ok) {
    /* La pièce a disparu ou s'est annulée sous le verrou : l'argent est rangé « à rapprocher ». */
    if (pose.raison === 'piece_introuvable' || pose.raison === 'piece_annulee') return { ok: false, erreur: 'sans_piece', status: 409 };
    throw new Error(`verse_sur_la_piece : ${pose.raison ?? '?'}`);
  }
  if (pose.dejaVerse) {
    /* Un autre appel l'a posée entre-temps (le filet, ou un second toucher) :
       rien de plus sur la pièce ; le rendez-vous suit la ligne qu'elle porte,
       relue (relecture A6 : sans elle, un rendez-vous resté sans son versement
       se disait impayé). */
    const { data: relue } = await admin.from('invoices').select('data').eq('id', piece.id).maybeSingle();
    const honore = await suisLeRdv(rdv.id, versementPose(relue?.data, v.id), piece.id, Number(pose.resteXof) || 0, quand);
    return { ok: true, deja: true, versementXof: 0, pourboireXof: Math.max(0, Math.round(Number(pose.pourboireXof) || 0)), honore };
  }
  const verse = Math.round(Number(pose.versementXof) || 0);
  /* La pièce ne devait plus rien : tout est « à rapprocher », la page le dit comme avant. */
  if (verse <= 0) return { ok: false, erreur: 'deja_reglee', status: 409 };
  const honore = await suisLeRdv(rdv.id, { ...v, amountXof: verse }, piece.id, Number(pose.resteXof) || 0, quand);
  return {
    ok: true, versementXof: verse, pourboireXof: Math.round(Number(pose.pourboireXof) || 0),
    aRapprocherXof: Math.round(Number(pose.aRapprocherXof) || 0), resteXof: Math.round(Number(pose.resteXof) || 0), honore,
  };
}

/** LE RENDEZ-VOUS SUIT SA PIÈCE, relu à l'instant : le versement, puis
    l'honneur quand elle avait déclaré avoir terminé (`rdvApresLeReglement`).
    Rend vrai quand le rendez-vous porte l'honneur du règlement (posé ici ou
    déjà là) : la page dit alors « vous pouvez partir ». SOUS CONDITION
    (1er décembre 2026, A6) : le Trône écrit les mêmes lignes ; une ligne qui
    a bougé entre la lecture et l'écriture se relit et se rejuge, jamais
    écrasée (la forme de `collecte-mtn`). */
async function suisLeRdv(rdvId: string, v: VersementLu | null, pieceId: string, resteXof: number, quand: Date, parLeFoyer = false, parLaPiece = false): Promise<boolean> {
  for (let essai = 0; essai < 4; essai++) {
    /* Une ligne qui bouge se laisse un instant avant d'être relue (relecture A6). */
    if (essai > 0) await new Promise((ok) => setTimeout(ok, 150 * essai));
    const { data: frais, error: lecture } = await admin.from('appointments').select('id,data,updated_at').eq('id', rdvId).maybeSingle();
    if (lecture) throw new Error(lecture.message);
    if (!frais) return false;
    const avant: RdvLu = { ...(frais.data ?? {}), id: frais.id };
    const apres = rdvApresLeReglement(avant, v, pieceId, resteXof, quand, parLeFoyer, parLaPiece);
    const honore = !!(apres as { honoreAuReglement?: { le?: string } }).honoreAuReglement?.le;
    if (apres === avant) return honore;
    let q = admin.from('appointments').update({ data: apres }).eq('id', rdvId);
    if (frais.updated_at) q = q.eq('updated_at', frais.updated_at);
    const { data: ecrites, error } = await q.select('id');
    if (error) throw new Error(error.message);
    if ((ecrites ?? []).length) return honore;
  }
  console.error('regler-la-seance : le rendez-vous bouge sans cesse, il suivra au prochain passage', rdvId);
  return false;
}

/** LE VERSEMENT QU'UNE PIÈCE PORTE DÉJÀ, sous cet identifiant (relecture
    A6) : un rejeu le redonne au rendez-vous s'il ne l'a pas, au lieu de ne
    rien lui passer — un rendez-vous resté sans lui se disait impayé. */
function versementPose(p: { payments?: unknown } | null | undefined, id: string): VersementLu | null {
  const v = (Array.isArray(p?.payments) ? (p!.payments as VersementLu[]) : []).find((x) => x?.id === id);
  return v ? { id: v.id, amountXof: Math.round(n(v.amountXof)), date: v.date, time: v.time, method: v.method, cashbox: v.cashbox } : null;
}

/* LE FILET N'ATTEND PAS (relecture A6, 1er décembre 2026). Une première
   version laissait deux minutes à la page avant de poser un paiement que
   seul KkiaPay avait vu : la fenêtre refermée pendant que le Mobile Money
   attendait, elle approuvait sur son téléphone, la page relisait « à
   régler »… et un second « Régler » rouvrait KkiaPay — un second
   prélèvement. Le filet pose donc tout de suite, comme avant A6, avec le
   merci que la page dit à chaque lecture (`choixDeLaPage`, envoyé par
   `lisLeLien`) ; sans lui, le surplus va « à rapprocher », jamais un
   prélèvement de plus. */

/* LA VEILLE DU TRÔNE POSE CE QUE SA PAGE N'A PAS POSÉ (troisième relecture
   A6) : sa page s'est fermée, ou a perdu le réseau, entre le succès KkiaPay
   et `regler` ; le filet de KkiaPay a écrit le registre, et plus aucun
   lecteur ne posait — le panneau du Trône attendait sans fin, et le
   comptoir pouvait encaisser une seconde fois. La veille pose donc une
   transaction réussie depuis plus de quatre-vingt-dix secondes (sa page a
   eu sa chance), sans merci : le surplus va « à rapprocher », comme avant.
   `LA_CHANCE_DE_SA_PAGE_MS` vit dans la copie de regler-la-seance-pur.ts
   depuis le 2 décembre 2026 : la relève du registre attend plus qu'elle. */
/** Une ligne du registre assez vieille pour être posée par la veille (sans heure : oui). */
function assezVieux(d: { at?: unknown }, plusVieuxQueMs: number): boolean {
  if (!(plusVieuxQueMs > 0)) return true;
  const le = Date.parse(String(d.at ?? ''));
  return !Number.isFinite(le) || Date.now() - le >= plusVieuxQueMs;
}

/** LE FILET : les transactions du registre pour ce rendez-vous (posées par
    kkiapay-webhook quand la page s'est fermée trop tôt), pas encore sur la pièce.
    `releve` (la relève du registre, 2 décembre 2026) : une seule transaction,
    et la panne qui l'a arrêtée (une pièce verrouillée) se dit. */
async function rattrapeLeRegistre(rdv: Ligne, choix: ChoixDeLaPage = SANS_CHOIX, plusVieuxQueMs = 0, releve?: LaReleve): Promise<number> {
  const { data } = await admin.from('payments').select('id,data').eq('data->>partnerId', referenceDuRdv(rdv.id)).limit(20);
  let poses = 0;
  for (const row of data ?? []) {
    const d = row.data ?? {};
    if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') continue;
    if (releve && String(row.id) !== releve.transactionId) continue;
    if (!assezVieux(d, plusVieuxQueMs)) continue;
    /* Une porte en panne n'empêche pas la page de se lire : la transaction
       reste au registre, et `lire` la dit « en vérification » (relecture A6). */
    try {
      if (releve) releve.essayee = true;
      const r = await appliquer(rdv, { id: String(row.id), amountXof: Math.round(Number(d.amountXof) || 0), feesXof: Math.round(Number(d.feesXof) || 0), source: d.method }, choix);
      if (r.ok && !r.deja) poses += 1;
    } catch (e) {
      console.error('regler-la-seance : le filet n a pas pose', String(row.id).slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
      if (releve) releve.panne = e instanceof Error ? e.message.slice(0, 160) : String(e);
    }
  }
  return poses;
}

/* UN PAIEMENT ARRIVÉ, PAS ENCORE POSÉ (relecture A6, 1er décembre 2026).
   Une transaction réussie au registre pour CETTE référence, que ni la pièce
   ni le rendez-vous ne portent (le foyer payé trop court, une pièce absente,
   une porte en panne), reçue depuis moins d'un jour : `lire` le dit
   (`enVerification`), et la page ne rouvre pas KkiaPay — la Maison vérifie,
   elle ne paie pas deux fois. Après un jour, la page se rouvre : la
   direction a eu le temps de le rapprocher. Une ligne sans heure compte
   comme fraîche. `PAIEMENT_EN_VERIFICATION_MS` vit dans la copie de
   regler-la-seance-pur.ts (2 décembre 2026) : la relève s'arrête au même jour. */
async function paiementEnVerification(reference: string | readonly string[], portes: (id: string) => boolean): Promise<{ montantXof: number } | null> {
  /* Une liste (M6, 18 décembre) : toute la chaîne du lien d'une pièce. */
  const { data } = typeof reference === 'string'
    ? await admin.from('payments').select('id,data').eq('data->>partnerId', reference).limit(20)
    : await admin.from('payments').select('id,data').in('data->>partnerId', [...reference]).limit(20);
  let montant = 0;
  for (const row of data ?? []) {
    const d = row.data ?? {};
    if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') continue;
    const le = Date.parse(String(d.at ?? ''));
    if (Number.isFinite(le) && Date.now() - le > PAIEMENT_EN_VERIFICATION_MS) continue;
    if (portes(String(row.id))) continue;
    montant += Math.round(Number(d.amountXof) || 0);
  }
  return montant > 0 ? { montantXof: montant } : null;
}
const lesIdsPortes = (lignes: readonly { data?: any }[]): string[] =>
  lignes.flatMap((l) => (Array.isArray(l?.data?.payments) ? l.data.payments : []).map((v: any) => String(v?.id ?? '')));

/* ══ LE FOYER : UN JETON, PLUSIEURS RENDEZ-VOUS (28 octobre 2026) ═════════ */

/** Les rendez-vous du jeton du foyer, dans l'ordre du jour et de l'heure :
    ceux qui portent ce jeton ET se nomment dans sa liste. */
async function lesRdvsDuFoyer(jeton: string): Promise<Ligne[]> {
  const { data, error } = await admin.from('appointments').select('id,branch_id,data')
    .eq('data->lienDuFoyer->>jeton', jeton).limit(12);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Ligne[])
    .filter((l) => Array.isArray(l.data?.lienDuFoyer?.apptIds) && l.data.lienDuFoyer.apptIds.includes(l.id))
    .sort((a, b) => `${a.data?.date ?? ''} ${a.data?.time ?? ''} ${a.id}`.localeCompare(`${b.data?.date ?? ''} ${b.data?.time ?? ''} ${b.id}`));
}

/** L'ARGENT DU FOYER POSÉ : le registre d'abord (référence du foyer), puis
    chaque pièce reçoit sa part par la porte de la base (`verse_sur_la_piece`,
    1er décembre 2026), dans l'ordre ; ce qui dépasse le tout va avec la
    dernière part, où la porte garde le merci choisi et range le reste « à
    rapprocher ». Une pièce où la transaction est déjà posée ne se repose pas
    (un rejeu ne double rien) ; un argent qui ne couvre pas le tout reste au
    registre, « à rapprocher » au comptoir. */
async function appliquerAuFoyer(jeton: string, rdvs: Ligne[], t: { id: string; amountXof: number; feesXof: number; source?: string }, choix: ChoixDeLaPage = SANS_CHOIX, parSonPaiement = false): Promise<
  { ok: true; deja?: boolean; versementXof: number; pourboireXof: number; aRapprocherXof?: number; honore?: boolean } | { ok: false; erreur: string; status: number }
> {
  const reference = referenceDuFoyer(jeton);
  const { error: insErr } = await admin.from('payments').insert({
    id: t.id, branch_id: rdvs[0]?.branch_id,
    data: {
      id: t.id, branchId: rdvs[0]?.branch_id, provider: 'kkiapay', amountXof: t.amountXof, feesXof: t.feesXof,
      method: t.source ?? undefined, partnerId: reference, status: 'success', at: new Date().toISOString(),
    },
  });
  if (insErr) {
    if (insErr.code !== '23505') throw new Error(insErr.message);
    const { data: inscrit } = await admin.from('payments').select('data').eq('id', t.id).maybeSingle();
    if (String(inscrit?.data?.partnerId ?? '') !== reference) return { ok: false, erreur: 'transaction_deja_utilisee', status: 409 };
  }

  const pieces: { rdv: Ligne; piece: PieceLue }[] = [];
  for (const rdv of rdvs) {
    const pl = await laPiece(rdv.id);
    if (pl) pieces.push({ rdv, piece: { ...(pl.data ?? {}), id: pl.id } });
  }
  if (pieces.length === 0) return { ok: false, erreur: 'sans_piece', status: 409 };
  const posee = (p: PieceLue) => (p.payments ?? []).filter((v) => v.id === idDuVersementDuFoyer(t.id, p.id));
  const dejaRecu = pieces.reduce((s, x) => s + posee(x.piece).reduce((a, v) => a + n(v.amountXof), 0), 0);
  const aPoser = pieces.filter((x) => posee(x.piece).length === 0);
  /* Un rejeu : l'argent est posé. L'honneur qui n'aurait pas pu s'écrire s'écrit, tête par tête. */
  const rejeu = async () => {
    let honore = true;
    for (const x of pieces) honore = (await suisLeRdv(x.rdv.id, versementPose(x.piece, idDuVersementDuFoyer(t.id, x.piece.id)), x.piece.id, resteDeLaPiece(x.piece), new Date(), true)) && honore;
    /* SON MERCI, QUAND UN AUTRE L'A POSÉ D'ABORD (seconde relecture A6) : sur
       la pièce où le surplus est rangé « trop-perçu », son règlement le rend. */
    let pourboireXof = 0;
    if (parSonPaiement && choix.pourboireXof > 0) {
      /* Sur la pièce de la DERNIÈRE PART (celle qui portait le surplus, sa
         trace le dit), et seulement ce que les traces du foyer n'ont pas
         déjà rendu pour cette transaction : un second règlement ne rend
         rien de plus (troisième relecture A6). */
      const traceDe = (p: PieceLue) => ((p.reglementsEnLigne ?? []) as { id?: unknown; pourboireXof?: unknown; derniereDuFoyer?: unknown }[])
        .find((r) => r?.id === idDuVersementDuFoyer(t.id, p.id));
      const dejaRendu = pieces.reduce((s, y) => s + Math.max(0, n(traceDe(y.piece)?.pourboireXof)), 0);
      const resteARendre = choix.pourboireXof - dejaRendu;
      const x = pieces.find((y) => posee(y.piece).length > 0 && traceDe(y.piece)?.derniereDuFoyer === true);
      if (x && resteARendre > 0) {
        pourboireXof = await rendsSonMerci(x.piece.id, idDuVersementDuFoyer(t.id, x.piece.id), t,
          { ...choix, pourboireXof: Math.max(0, n(traceDe(x.piece)?.pourboireXof)) + resteARendre });
      }
    }
    return { ok: true as const, deja: true, versementXof: 0, pourboireXof, honore };
  };
  if (dejaRecu > 0 && aPoser.every((x) => resteDeLaPiece(x.piece) <= 0)) return await rejeu();
  /* Ce que la porte a déjà rangé « à rapprocher » pour une pièce de ce foyer
     (un passage interrompu entre deux pièces) ne se redistribue pas. */
  const { data: auRegistre } = await admin.from('payments').select('data').eq('id', t.id).maybeSingle();
  const ranges = (auRegistre?.data?.aRapprocherDe ?? {}) as Record<string, { xof?: unknown }>;
  const dejaRange = pieces.reduce((s, x) => s + n(ranges[idDuVersementDuFoyer(t.id, x.piece.id)]?.xof), 0);
  const rep = repartitionDuFoyer(t.amountXof - dejaRecu - dejaRange, aPoser.map((x) => ({ id: x.piece.id, resteXof: resteDeLaPiece(x.piece) })));
  if (!rep.ok) {
    if (dejaRecu > 0 || dejaRange > 0) return await rejeu();
    /* Le foyer ne prend rien : l'argent entier reste au registre, et il y est dit (1er décembre 2026). */
    await rangeAuRegistre(t.id, 'foyer', t.amountXof, rep.raison, { le: new Date().toISOString() });
    return { ok: false, erreur: rep.raison, status: 409 };
  }

  const quand = new Date();
  const derniere = rep.parts[rep.parts.length - 1].id;
  let verse = 0;
  let pourboire = 0;
  let aRapprocher = 0;
  /* Une pièce qui a grandi sous le verrou (un soin ajouté pendant qu'elle
     payait) garde un reste : la page le relit (relecture A6). */
  let resteDuFoyer = 0;
  let tousHonores = true;
  for (const part of rep.parts) {
    const x = aPoser.find((y) => y.piece.id === part.id);
    if (!x) continue;
    const estLaDerniere = part.id === derniere;
    const v = { ...versementEnLigne({ transactionId: t.id, montantXof: part.montantXof, source: t.source, quand }), id: idDuVersementDuFoyer(t.id, x.piece.id) };
    const { id: _cle, amountXof: _montant, ...ligne } = v;
    /* La dernière part porte ce qui dépasse le tout : la porte y garde le
       merci choisi et range le reste « à rapprocher ». */
    const pose = await verseSurLaPiece(x.piece.id, {
      id: v.id, montantXof: part.montantXof + (estLaDerniere ? rep.pourboireXof : 0),
      pourboireChoisiXof: estLaDerniere ? choix.pourboireXof : 0,
      ...(estLaDerniere && choix.resteVuXof !== undefined ? { resteVuXof: choix.resteVuXof } : {}),
      quand: quand.toISOString(), ligne,
      trace: {
        transactionId: t.id, payeLe: quand.toISOString(), fraisXof: estLaDerniere ? t.feesXof : 0, ...(moyenDit(t.source) ? { moyen: moyenDit(t.source) } : {}),
        /* La part qui porte le surplus : son merci, s'il arrive après, revient ici (troisième relecture A6). */
        ...(estLaDerniere ? { derniereDuFoyer: true } : {}),
      },
      defauts: { payment: CAISSE_EN_LIGNE, cashbox: CAISSE_EN_LIGNE },
      registre: t.id,
    });
    if (!pose.ok) {
      if (pose.raison === 'piece_introuvable' || pose.raison === 'piece_annulee') { aRapprocher += Math.round(Number(pose.aRapprocherXof) || 0); continue; }
      throw new Error(`verse_sur_la_piece : ${pose.raison ?? '?'}`);
    }
    if (pose.dejaVerse) continue;
    const vp = Math.round(Number(pose.versementXof) || 0);
    pourboire += Math.round(Number(pose.pourboireXof) || 0);
    aRapprocher += Math.round(Number(pose.aRapprocherXof) || 0);
    resteDuFoyer += Math.max(0, Math.round(Number(pose.resteXof) || 0));
    if (vp <= 0) continue;
    tousHonores = (await suisLeRdv(x.rdv.id, { ...v, amountXof: vp }, x.piece.id, Number(pose.resteXof) || 0, quand, true)) && tousHonores;
    verse += vp;
  }
  /* Un passage d'avant avait dit « rien ne se pose » : posé, il ne l'est plus. */
  if (n(ranges.foyer?.xof) > 0) await rangeAuRegistre(t.id, 'foyer', 0, 'montant');
  return { ok: true, versementXof: verse, pourboireXof: pourboire, aRapprocherXof: aRapprocher, resteXof: resteDuFoyer, honore: tousHonores };
}

/** LE FILET DU FOYER : les transactions du registre à sa référence, pas encore posées.
    `releve` : comme pour le rendez-vous, une seule transaction, et sa panne dite. */
async function rattrapeLeFoyer(jeton: string, rdvs: Ligne[], choix: ChoixDeLaPage = SANS_CHOIX, plusVieuxQueMs = 0, releve?: LaReleve): Promise<number> {
  const { data } = await admin.from('payments').select('id,data').eq('data->>partnerId', referenceDuFoyer(jeton)).limit(20);
  let poses = 0;
  for (const row of data ?? []) {
    const d = row.data ?? {};
    if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') continue;
    if (releve && String(row.id) !== releve.transactionId) continue;
    if (!assezVieux(d, plusVieuxQueMs)) continue;
    try {
      if (releve) releve.essayee = true;
      const r = await appliquerAuFoyer(jeton, rdvs, { id: String(row.id), amountXof: Math.round(Number(d.amountXof) || 0), feesXof: Math.round(Number(d.feesXof) || 0), source: d.method }, choix);
      if (r.ok && !r.deja) poses += 1;
    } catch (e) {
      console.error('regler-la-seance : le filet du foyer n a pas pose', String(row.id).slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
      if (releve) releve.panne = e instanceof Error ? e.message.slice(0, 160) : String(e);
    }
  }
  return poses;
}

async function lireLeFoyer(jeton: string, rdvsLus: Ligne[], noteLOuverture: boolean, choix: ChoixDeLaPage = SANS_CHOIX, veille = false) {
  let rdvs = rdvsLus;
  const rattrapes = veille ? await rattrapeLeFoyer(jeton, rdvs, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS) : await rattrapeLeFoyer(jeton, rdvs, choix);
  if (rattrapes > 0) rdvs = await lesRdvsDuFoyer(jeton);
  if (noteLOuverture) {
    const ouvert = new Date().toISOString();
    for (const rdv of rdvs) {
      const lien = rdv.data?.lienDuFoyer;
      if (lien && !lien.ouvertLe) await admin.from('appointments').update({ data: { ...(rdv.data ?? {}), lienDuFoyer: { ...lien, ouvertLe: ouvert } } }).eq('id', rdv.id);
    }
  }
  const tetes: { rdv: RdvLu; piece: PieceLue | null; prenom?: string }[] = [];
  for (const rdv of rdvs) {
    const r: RdvLu = { ...(rdv.data ?? {}), id: rdv.id };
    const pl = await laPiece(rdv.id);
    tetes.push({ rdv: r, piece: pl ? { ...(pl.data ?? {}), id: pl.id } : null, prenom: await prenomDUsageDe(r.clientId, r.clientName) });
  }
  /* Un paiement du foyer arrivé et pas posé (payé trop court, une pièce absente) : la page ne rouvre pas KkiaPay. */
  const portes = new Set([...lesIdsPortes(tetes.map((x) => ({ data: x.piece }))), ...lesIdsPortes(rdvs)]);
  const enVerification = await paiementEnVerification(referenceDuFoyer(jeton),
    (tx) => portes.has(`${PREFIXE_DU_VERSEMENT}${tx}`) || [...portes].some((id) => id.startsWith(`${PREFIXE_DU_VERSEMENT}${tx}-`)));
  return json({ ok: true, rattrapes, page: await avecLesMotsEnClair(pageDuFoyer({ tetes, jeton, branchId: rdvs[0]?.branch_id, maintenant: new Date() })), ...(enVerification ? { enVerification } : {}) });
}

/** UN CONTRAT PORTE-T-IL LA PIÈCE ? (contre-relecture du 18 décembre, G1) :
    sa ligne le dit (`subId`), ou un abonnement la nomme (`data->>invoiceId`,
    la lecture de `leContratDeLaDemande` dans mnd-pay). L'argent d'un contrat
    se pose par `verse_sur_l_abonnement` (son cycle, ses échéances), que
    `verse_sur_la_piece` ne connaît pas : cette porte ne le pose jamais. */
async function unContratPorteLaPiece(pieceLigne: Ligne | null): Promise<boolean> {
  if (!pieceLigne?.id) return false;
  if (String(pieceLigne.data?.subId ?? '').trim() !== '') return true;
  const { data, error } = await admin.from('subscribers').select('id').eq('data->>invoiceId', pieceLigne.id).limit(1);
  if (error) throw new Error(`subscribers : ${error.message}`);
  return (data ?? []).length > 0;
}

/** LE RENDEZ-VOUS SUIT LA PIÈCE PAYÉE PAR SON LIEN (contre-relecture du
    18 décembre, M3) : une facture d'un rendez-vous vivant, réglée par son
    lien, inscrit son versement sur le rendez-vous comme la porte du
    rendez-vous (sinon le Carnet disait « reste à régler »). L'honneur de la
    sortie (« J'ai terminé ») se juge sur le reste de TOUTES les factures
    vivantes du rendez-vous, relues : une seconde facture payée ne l'honore
    pas tant que la première doit encore. Le lien du rendez-vous, lui, ne se
    dit pas payé (`parLaPiece`). Une panne ici ne défait rien : l'argent est
    sur la pièce, un rejeu (le filet, la relève) refait ce pas. */
async function suisLeRdvDeLaPiece(pieceLigne: Ligne | null, v: VersementLu | null, quand: Date): Promise<boolean> {
  const rdvId = String(pieceLigne?.data?.apptId ?? '').trim();
  if (!pieceLigne || !rdvId || !v) return false;
  try {
    const { data: rdv } = await admin.from('appointments').select('id,data').eq('id', rdvId).maybeSingle();
    if (!rdv || String(rdv.data?.status ?? '') === 'annulé') return false;
    const vivantes = (await lesPiecesDuRdv(rdvId))
      .map((l) => ({ ...(l.data ?? {}), id: l.id }) as PieceLue)
      .filter((p) => p.apptId === rdvId && (p.kind ?? 'facture') === 'facture' && p.status !== 'annulée');
    const resteDuRdv = vivantes.reduce((s, p) => s + resteDeLaPiece(p), 0);
    return await suisLeRdv(rdvId, v, pieceLigne.id, resteDuRdv, quand, false, true);
  } catch (e) {
    console.error('regler-la-seance : le rendez-vous n a pas suivi sa piece', rdvId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    return false;
  }
}

/** L'ARGENT D'UNE PIÈCE POSÉ (17 décembre 2026, vague E) : le registre
    d'abord, à la référence du lien DEMANDÉ (`reg-lien-<jeton>`, M6), puis la
    pièce par la porte de la base (`verse_sur_la_piece`), comme le
    rendez-vous, puis son rendez-vous vivant s'il en a un (M3). Une pièce
    disparue ou annulée : la porte range l'argent « à rapprocher ». Une pièce
    de contrat (G1) : rien n'est posé, l'argent est rangé « contrat ».
    `referenceDemandee` : la ligne du registre que relit le filet ou la
    relève (une référence de la chaîne du lien). */
async function appliquerALaPiece(lien: LienDUnePiece, t: { id: string; amountXof: number; feesXof: number; source?: string }, choix: ChoixDeLaPage = SANS_CHOIX, parSonPaiement = false, referenceDemandee?: string): Promise<
  { ok: true; deja?: boolean; versementXof: number; pourboireXof: number; aRapprocherXof?: number; resteXof?: number; honore?: boolean } | { ok: false; erreur: string; status: number }
> {
  const reference = referenceDemandee ?? referenceDuLien(estUnJeton(lien.demande ?? '') ? String(lien.demande) : lien.jeton);
  const references = new Set([reference, ...lesReferencesDuLien(lien)]);
  const pieceLigne = await laPieceDuLien(lien);
  /* `||` (m10) : une branche vide du lien ne masque pas celle de la pièce. */
  const branche = lien.branch_id || pieceLigne?.branch_id || null;
  const { error: insErr } = await admin.from('payments').insert({
    id: t.id, branch_id: branche,
    data: {
      id: t.id, branchId: branche || undefined, provider: 'kkiapay', amountXof: t.amountXof, feesXof: t.feesXof,
      method: t.source ?? undefined, partnerId: reference, clientId: pieceLigne?.data?.clientId || undefined, pieceId: lien.cible,
      status: 'success', at: new Date().toISOString(),
    },
  });
  if (insErr) {
    if (insErr.code !== '23505') throw new Error(insErr.message);
    const { data: inscrit } = await admin.from('payments').select('data').eq('id', t.id).maybeSingle();
    if (!references.has(String(inscrit?.data?.partnerId ?? ''))) return { ok: false, erreur: 'transaction_deja_utilisee', status: 409 };
  }
  const piece: PieceLue | null = pieceLigne ? { ...(pieceLigne.data ?? {}), id: pieceLigne.id } : null;
  if (piece && dejaInscrit(piece, t.id)) {
    /* Un rejeu, ou un autre lecteur l'a posée sans son merci : son règlement le lui rend (seconde relecture A6). */
    const pourboireXof = parSonPaiement ? await rendsSonMerci(piece.id, `${PREFIXE_DU_VERSEMENT}${t.id}`, t, choix) : 0;
    /* Le rendez-vous n'avait pas suivi (une panne, une écriture qui bougeait) : il suit (M3). */
    const honore = await suisLeRdvDeLaPiece(pieceLigne, versementPose(piece, `${PREFIXE_DU_VERSEMENT}${t.id}`), new Date());
    return { ok: true, deja: true, versementXof: 0, pourboireXof, honore };
  }
  /* LA PIÈCE D'UN CONTRAT (G1) : jamais `verse_sur_la_piece` ; l'argent reste
     au registre, « à rapprocher » au nom du contrat, comme mnd-pay. */
  if (await unContratPorteLaPiece(pieceLigne)) {
    await rangeAuRegistre(t.id, `${PREFIXE_DU_VERSEMENT}${t.id}`, t.amountXof, 'contrat', { pieceId: lien.cible, le: new Date().toISOString() });
    return { ok: false, erreur: 'contrat', status: 409 };
  }
  const quand = new Date();
  const v = versementEnLigne({ transactionId: t.id, montantXof: t.amountXof, source: t.source, quand });
  const { id: _cle, amountXof: _montant, ...ligne } = v;
  const pose = await verseSurLaPiece(lien.cible, {
    id: v.id, montantXof: t.amountXof, pourboireChoisiXof: choix.pourboireXof,
    ...(choix.resteVuXof !== undefined ? { resteVuXof: choix.resteVuXof } : {}),
    quand: quand.toISOString(), ligne,
    trace: { transactionId: t.id, payeLe: quand.toISOString(), fraisXof: t.feesXof, parLeLien: lien.jeton, ...(moyenDit(t.source) ? { moyen: moyenDit(t.source) } : {}) },
    defauts: { payment: CAISSE_EN_LIGNE, cashbox: CAISSE_EN_LIGNE },
    registre: t.id,
    ...(parSonPaiement ? { rendsLeMerci: true } : {}),
  });
  if (!pose.ok) {
    if (pose.raison === 'piece_introuvable' || pose.raison === 'piece_annulee') return { ok: false, erreur: 'sans_piece', status: 409 };
    throw new Error(`verse_sur_la_piece : ${pose.raison ?? '?'}`);
  }
  if (pose.dejaVerse) {
    /* Posée entre-temps par un autre lecteur : le rendez-vous suit la ligne qu'elle porte, relue (M3). */
    const { data: relue } = await admin.from('invoices').select('id,branch_id,data').eq('id', lien.cible).maybeSingle();
    const honore = await suisLeRdvDeLaPiece((relue ?? null) as Ligne | null, versementPose(relue?.data, v.id), quand);
    return { ok: true, deja: true, versementXof: 0, pourboireXof: Math.max(0, Math.round(Number(pose.pourboireXof) || 0)), honore };
  }
  const verse = Math.round(Number(pose.versementXof) || 0);
  if (verse <= 0) return { ok: false, erreur: 'deja_reglee', status: 409 };
  /* Le lien sait qu'il a servi (le Trône le lit) ; une écriture manquée ne défait rien. */
  const { error: note } = await admin.from('liens_de_reglement')
    .update({ data: { ...(lien.data ?? {}), payeLe: quand.toISOString() }, updated_at: quand.toISOString() }).eq('jeton', lien.jeton);
  if (note) console.error('regler-la-seance : le lien n a pas note son reglement', note.message.slice(0, 160));
  /* Son rendez-vous vivant porte le versement, et l'honneur s'il n'y a plus rien à devoir (M3). */
  const honore = await suisLeRdvDeLaPiece(pieceLigne, { ...v, amountXof: verse }, quand);
  return {
    ok: true, versementXof: verse, pourboireXof: Math.round(Number(pose.pourboireXof) || 0),
    aRapprocherXof: Math.round(Number(pose.aRapprocherXof) || 0), resteXof: Math.round(Number(pose.resteXof) || 0), honore,
  };
}

/** LE FILET DU LIEN D'UNE PIÈCE : les transactions du registre à TOUTE la
    chaîne du lien (M6 : le jeton demandé, remplacé pendant qu'elle payait,
    reste le sien), pas encore posées. */
async function rattrapeLaPiece(lien: LienDUnePiece, choix: ChoixDeLaPage = SANS_CHOIX, plusVieuxQueMs = 0, releve?: LaReleve): Promise<number> {
  const { data } = await admin.from('payments').select('id,data').in('data->>partnerId', lesReferencesDuLien(lien)).limit(20);
  let poses = 0;
  for (const row of data ?? []) {
    const d = row.data ?? {};
    if (String(d.status ?? '') !== 'success' || String(d.provider ?? 'kkiapay') !== 'kkiapay') continue;
    if (releve && String(row.id) !== releve.transactionId) continue;
    if (!assezVieux(d, plusVieuxQueMs)) continue;
    try {
      if (releve) releve.essayee = true;
      const r = await appliquerALaPiece(lien, { id: String(row.id), amountXof: Math.round(Number(d.amountXof) || 0), feesXof: Math.round(Number(d.feesXof) || 0), source: d.method }, choix, false, String(d.partnerId ?? '') || undefined);
      if (r.ok && !r.deja) poses += 1;
    } catch (e) {
      console.error('regler-la-seance : le filet du lien n a pas pose', String(row.id).slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
      if (releve) releve.panne = e instanceof Error ? e.message.slice(0, 160) : String(e);
    }
  }
  return poses;
}

/** LA PAGE DU LIEN D'UNE PIÈCE : le filet d'abord, puis la pièce relue, son
    prénom, et un paiement arrivé pas encore posé, sur toute la chaîne du
    lien (M6). Pas de frais offerts sur cette porte (contre-relecture du
    18 décembre, m2) : la marque n'est pas lue. */
async function lireLaPiece(lien: LienDUnePiece, noteLOuverture: boolean, choix: ChoixDeLaPage = SANS_CHOIX, veille = false) {
  const rattrapes = veille ? await rattrapeLaPiece(lien, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS) : await rattrapeLaPiece(lien, choix);
  if (noteLOuverture && !lien.data?.ouvertLe) {
    const le = new Date().toISOString();
    const { error } = await admin.from('liens_de_reglement').update({ data: { ...(lien.data ?? {}), ouvertLe: le }, updated_at: le }).eq('jeton', lien.jeton);
    if (error) console.error('regler-la-seance : l ouverture du lien n a pas ete notee', error.message.slice(0, 160));
  }
  const pieceLigne = await laPieceDuLien(lien);
  const piece: PieceLue | null = pieceLigne ? { ...(pieceLigne.data ?? {}), id: pieceLigne.id } : null;
  const prenom = piece ? await prenomDUsageDe(piece.clientId, piece.clientName) : '';
  const portes = new Set(lesIdsPortes([{ data: piece }]));
  const enVerification = await paiementEnVerification(lesReferencesDuLien(lien), (tx) => portes.has(`${PREFIXE_DU_VERSEMENT}${tx}`));
  const page = pageDeLaPiece({
    piece, lien: { jeton: lien.jeton, tapgo: lien.tapgo ?? null }, prenom, branchId: lien.branch_id || pieceLigne?.branch_id || '',
    maintenant: new Date(),
  });
  return json({ ok: true, rattrapes, page: await avecLesMotsEnClair(page), ...(enVerification ? { enVerification } : {}) });
}

/* LA VEILLE DU TRÔNE (seconde relecture A6, 1er décembre 2026) : le QR du
   Trône relit le lien toutes les cinq secondes pour voir « réglé ». Cette
   lecture-là (`veille`) laisse d'abord poser sa page : poser tout de suite,
   sans le merci qu'elle a choisi, rangeait son merci « à rapprocher ». Elle
   ne pose qu'après quatre-vingt-dix secondes (`LA_CHANCE_DE_SA_PAGE_MS`,
   troisième relecture). Et elle a son propre seau : cent
   vingt lectures en dix minutes, sur le Wi-Fi de la Maison (une seule
   adresse), épuisaient les soixante de la page cliente, dont la relecture
   avant de rouvrir KkiaPay tombait alors en panne. */
async function lire(req: Request, b: any, noteLOuverture: boolean, veille = false) {
  if (veille) {
    if (!(await permis(ipOf(req), 'regler-veille', 150))) return json({ error: 'trop' }, 429);
  } else if (!(await permis(ipOf(req), 'regler-lire', 60))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!estUnJeton(jeton)) return json({ error: 'lien' }, 400);
  const porte = await leRdvDuJetonOuDeLInvitee(jeton);
  let rdv = porte?.rdv ?? null;
  const parInvitee = porte?.parInvitee === true;
  /* LE MERCI QU'ELLE A CHOISI, DIT À CHAQUE LECTURE (relecture A6) : le filet
     pose tout de suite, avec lui. */
  const choix = choixDeLaPage(b);
  if (!rdv) {
    const foyer = await lesRdvsDuFoyer(jeton);
    if (foyer.length > 0) return await lireLeFoyer(jeton, foyer, noteLOuverture, choix, veille);
    /* La quatrième porte (17 décembre 2026) : le lien d'une pièce. */
    const lienDUnePiece = await leLienDuJeton(jeton);
    if (lienDUnePiece) return await lireLaPiece(lienDUnePiece, noteLOuverture, choix, veille);
    return json({ ok: true, page: pageDuLien({ rdv: null, piece: null, maintenant: new Date() }) });
  }
  const rattrapes = veille ? await rattrapeLeRegistre(rdv, SANS_CHOIX, LA_CHANCE_DE_SA_PAGE_MS) : await rattrapeLeRegistre(rdv, choix);
  if (rattrapes > 0) rdv = (await leRdvDuJeton(jeton)) ?? rdv;
  const r: RdvLu = { ...(rdv.data ?? {}), id: rdv.id };
  if (noteLOuverture && r.lienDeReglement && !r.lienDeReglement.ouvertLe) {
    const lien = { ...r.lienDeReglement, ouvertLe: new Date().toISOString() };
    await admin.from('appointments').update({ data: { ...(rdv.data ?? {}), lienDeReglement: lien } }).eq('id', rdv.id);
  }
  const pieceLigne = await laPiece(rdv.id);
  const piece: PieceLue | null = pieceLigne ? { ...(pieceLigne.data ?? {}), id: pieceLigne.id } : null;
  const prenom = await prenomDUsageDe(r.clientId, r.clientName);
  /* SES ÉTOILES, S'IL Y A DÉJÀ UNE DEMANDE (23 novembre 2026) : `avis-google`
     dépose la sienne pour la pièce du jour, avec un jeton que son bouton
     porte. On le LIT — on ne dépose rien ici, et on n'invente pas de lien
     quand il n'y en a pas : la page dira « ce soir ». */
  const etoilesJeton = pieceLigne ? await leJetonDesEtoiles(pieceLigne.id) : undefined;
  /* L'ACCORD DES NOUVELLES (26 novembre 2026) : la page apprend seulement si
     la question se pose, jamais la réponse déjà là ; jamais par le lien de
     l'invitée, qui paie et ne répond pas pour elle. */
  const accord = !parInvitee && await laQuestionDesNouvelles(r.clientId) ? { accordADemander: true } : {};
  /* UN PAIEMENT ARRIVÉ ET PAS POSÉ (relecture A6) : la page ne rouvre pas KkiaPay. */
  const portes = new Set(lesIdsPortes([{ data: piece }, rdv]));
  const enVerification = await paiementEnVerification(referenceDuRdv(rdv.id), (tx) => portes.has(`${PREFIXE_DU_VERSEMENT}${tx}`));
  const verif = enVerification ? { enVerification } : {};
  /* RÉGLER AVANT ET APRÈS (7 novembre 2026) : sans pièce, un rendez-vous que
     Ma Couronne a ouvert se règle sur lui-même, au reste du serveur ; tout
     réglé, la page dit « réglée ». Sinon, la page d'avant (elle attend sa pièce). */
  if (!piece) {
    const sp = await laPorteSansPiece(rdv, Date.now());
    if (sp && (sp.porte.ouverte || sp.porte.raison === 'deja-regle')) {
      return json({ ok: true, rattrapes, page: pageSansPiece({ rdv: r as any, porte: sp.porte, quand: sp.moment, prenom, reference: referenceDuRdv(rdv.id), branchId: rdv.branch_id }), ...accord, ...verif });
    }
  }
  /* LES FRAIS MTN OFFERTS (2026-12-16-a, après la contre-relecture) : la
     page ne les dit offerts que d'une marque SCELLÉE par le serveur pour CE
     rendez-vous (bloc ⟨sceau-des-frais⟩) ; la règle reçoit le verdict. */
  const fraisScelles = await marqueScellee(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', rdv.id, rdv.data);
  return json({ ok: true, rattrapes, page: await avecLesMotsEnClair(pageDuLien({ rdv: r, piece, prenom, branchId: rdv.branch_id, maintenant: new Date(), parInvitee, fraisScelles, ...(etoilesJeton ? { etoilesJeton } : {}) })), ...accord, ...verif });
}

async function regler(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'regler-payer', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  const transactionId = String(b.transactionId ?? '').trim();
  if (!estUnJeton(jeton) || !transactionId) return json({ error: 'bad_request' }, 400);
  const rdv = (await leRdvDuJetonOuDeLInvitee(jeton))?.rdv ?? null;
  const foyer = rdv ? [] : await lesRdvsDuFoyer(jeton);
  /* La quatrième porte (17 décembre 2026) : le lien d'une pièce. */
  const lienDUnePiece = rdv || foyer.length > 0 ? null : await leLienDuJeton(jeton);
  if (!rdv && foyer.length === 0 && !lienDUnePiece) return json({ error: 'lien_introuvable' }, 404);
  const tx = await transaction(transactionId);
  if ((tx.status ?? '').toUpperCase() !== 'SUCCESS') return json({ error: 'echec', detail: tx.failureMessage ?? tx.status ?? '' }, 402);
  const argent = { id: transactionId, amountXof: Math.round(Number(tx.amount ?? 0)), feesXof: Math.round(Number(tx.fees ?? 0)), source: tx.source };
  /* Le merci qu'elle a choisi et le reste qu'elle voyait (1er décembre 2026) : la page les dit, la porte en juge. */
  const choix = choixDeLaPage(b);
  const r = rdv ? await appliquer(rdv, argent, choix, true)
    : lienDUnePiece ? await appliquerALaPiece(lienDUnePiece, argent, choix, true)
      : await appliquerAuFoyer(jeton, foyer, argent, choix, true);
  if (!r.ok) return json({ error: r.erreur }, r.status);
  /* `honore` : elle avait terminé elle-même et tout est réglé, le rendez-vous
     vient de passer honoré. La page lui dit qu'elle peut partir.
     `partiel` (1er décembre 2026) : l'argent ne couvrait pas le reste (un
     soin ajouté pendant qu'elle payait) ; il est posé, la page relit ce qui
     reste. `aRapprocherXof` : ce que la Maison rapprochera. */
  const reste = 'resteXof' in r ? Math.round(Number(r.resteXof) || 0) : 0;
  return json({
    ok: true, deja: !!r.deja, versementXof: r.versementXof, pourboireXof: r.pourboireXof, moyen: moyenDit(tx.source), honore: !!r.honore,
    ...(Number(r.aRapprocherXof) > 0 ? { aRapprocherXof: Math.round(Number(r.aRapprocherXof)) } : {}),
    ...(!r.deja && reste > 0 ? { partiel: true, resteXof: reste } : {}),
  });
}

/* ══ LE SCEAU POSÉ — 22 novembre 2026 ═══════════════════════════════════
   La page cliente dit le moyen qu'elle a choisi sur sa note (`mtn`, `moov`,
   `celtiis`, `carte`), la fonction le note sur le lien du rendez-vous : le
   Trône voit « Elle règle » dans la seconde, et l'écran du fauteuil dit par
   où elle paie. RIEN D'AUTRE N'EST ÉCRIT ICI : l'argent ne s'écrit qu'avec
   `regler`, sur la confirmation de KkiaPay (ou par le webhook de MTN). Un
   second sceau ne réécrit pas l'heure du premier. Les quatre moyens sont
   ceux de `shared/le-sceau-pur.ts` (`MOYENS_DU_SCEAU`), plus `kkiapay` : par
   la fenêtre KkiaPay, le réseau ne se sait qu'à la fin, avec l'argent. */
const MOYENS_DU_SCEAU = ['mtn', 'moov', 'celtiis', 'carte', 'kkiapay'];

async function sceau(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'regler-sceau', 30))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  const moyen = String(b.moyen ?? '').trim().toLowerCase();
  if (!estUnJeton(jeton) || !MOYENS_DU_SCEAU.includes(moyen)) return json({ error: 'bad_request' }, 400);
  const rdv = await leRdvDuJeton(jeton);
  if (!rdv) return json({ error: 'lien_introuvable' }, 404);
  const d = rdv.data ?? {};
  /* Le foyer a son propre lien : son sceau se pose sur chaque rendez-vous
     (`lienDuFoyer`), pas ici — la page du foyer n'en pose pas encore. */
  if (!d.lienDeReglement) return json({ error: 'lien_introuvable' }, 404);
  /* ELLE CHANGE DE MOYEN (25 novembre 2026). Depuis le lien « Changer de
     moyen » de sa note, elle peut passer de la carte à Moov ; le Trône, lui,
     disait toujours « Elle règle · par carte », et envoyait le maître
     chercher une fenêtre qu'elle avait refermée. Un second sceau ne réécrit
     toujours pas l'heure du premier : il ne dit que le moyen neuf. Rien si
     c'est le même moyen, rien non plus une fois la séance payée. */
  if (d.lienDeReglement.sceauLe) {
    if (d.lienDeReglement.moyen === moyen || d.lienDeReglement.payeLe) return json({ ok: true, deja: true });
    const autre = { ...d.lienDeReglement, moyen };
    const { error: refus } = await admin.from('appointments').update({ data: { ...d, lienDeReglement: autre } }).eq('id', rdv.id);
    if (refus) throw new Error(refus.message);
    return json({ ok: true, change: true });
  }
  const lien = { ...d.lienDeReglement, sceauLe: new Date().toISOString(), moyen };
  const { error } = await admin.from('appointments').update({ data: { ...d, lienDeReglement: lien } }).eq('id', rdv.id);
  if (error) throw new Error(error.message);
  return json({ ok: true });
}

/* ══ LA FENÊTRE SANS SUITE — 25 décembre 2026 ═══════════════════════════
   Diagnostic du 25 décembre : trois sceaux « carte » (25 novembre, 23
   décembre deux fois), aucun paiement, et le Trône n'en savait rien — la
   fenêtre KkiaPay s'était refermée, ou KkiaPay avait dit non, et seule la
   page l'avait vu. La page le dit ici, en un mot (`fermee`, `echec`,
   `panne`), avec le moyen et le motif traduit que KkiaPay a donné, sans
   numéro. La fonction n'en garde que la DERNIÈRE sur le lien (`fenetre`) :
   ce n'est ni un paiement ni un refus de la cliente, et RIEN D'AUTRE ne
   s'écrit. Une séance déjà payée n'en garde pas. Le journal de la fonction
   le dit aussi, pour relire un incident daté. */
async function fenetre(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'regler-fenetre', 30))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  const issue = String(b.issue ?? '').trim().toLowerCase();
  const moyen = String(b.moyen ?? '').trim().toLowerCase();
  if (!estUnJeton(jeton) || !(ISSUES_DE_LA_FENETRE as readonly string[]).includes(issue)) return json({ error: 'bad_request' }, 400);
  const rdv = await leRdvDuJeton(jeton);
  if (!rdv) return json({ error: 'lien_introuvable' }, 404);
  const d = rdv.data ?? {};
  if (!d.lienDeReglement) return json({ error: 'lien_introuvable' }, 404);
  if (d.lienDeReglement.payeLe) return json({ ok: true, deja: true });
  const dit = motifDeLaFenetre(b.dit);
  const f: FenetreDuLien = {
    le: new Date().toISOString(), issue: issue as IssueDeLaFenetre,
    ...(MOYENS_DU_SCEAU.includes(moyen) ? { moyen } : {}),
    ...(dit ? { dit } : {}),
  };
  const { error } = await admin.from('appointments').update({ data: { ...d, lienDeReglement: { ...d.lienDeReglement, fenetre: f } } }).eq('id', rdv.id);
  if (error) throw new Error(error.message);
  console.warn(`regler-la-seance: fenêtre KkiaPay sans suite (${issue}${f.moyen ? `, ${f.moyen}` : ''}${dit ? ` : ${dit}` : ''})`);
  return json({ ok: true });
}

/* ══ RÉGLER À DEUX — 23 novembre 2026 ══════════════════════════════════
   « Qui règle avec vous ? », puis « un seul lien à la fois, l'ancien
   s'éteint » (maquette LK7GvACWPzWgJ7WNZeZigp). La cliente nomme son
   invitée ; la fonction tire un SECOND jeton (`lienDInvitee`) et l'écrit sur
   le rendez-vous. Chaque invitation en tire un neuf : le précédent ne
   retrouve plus rien, c'est ainsi que l'ancien lien s'éteint. L'invitée
   ouvre la même page, paie le reste par KkiaPay, et l'argent se partage
   comme toujours. Une séance déjà réglée n'invite plus personne. */
async function inviter(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'regler-inviter', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!estUnJeton(jeton)) return json({ error: 'lien' }, 400);
  const nom = nomDInviteePropre(b.nom);
  if (!nom) return json({ error: 'nom' }, 400);
  const rdv = await leRdvDuJeton(jeton);
  if (!rdv) return json({ error: 'lien_introuvable' }, 404);
  const d = rdv.data ?? {};
  const lien: LienDeReglement | undefined = d.lienDeReglement;
  if (!lien) return json({ error: 'lien_introuvable' }, 404);
  if (lien.payeLe) return json({ error: 'deja_reglee' }, 409);
  const quand = new Date();
  const neuf: LienDInvitee = { jeton: jetonDe(crypto.getRandomValues(new Uint8Array(LONGUEUR_DU_JETON))), creeLe: quand.toISOString(), nom };
  const neuve = { ...d, lienDInvitee: neuf, lienDeReglement: { ...lien, invitee: { nom, le: quand.toISOString() } } };
  const { error } = await admin.from('appointments').update({ data: neuve }).eq('id', rdv.id);
  if (error) throw new Error(error.message);
  return json({ ok: true, jeton: neuf.jeton, nom });
}

/* ══ SA PROCHAINE PLACE — 23 novembre 2026 (Le Sceau, la sortie) ═══════
   « Confirmer cette place » ou « Modifier », jamais « Garder cette place »
   (Yéman). Le Trône propose la place et deux autres ; elle répond sur son
   téléphone — et une réponse ne se réécrit pas. La place se POSE au Trône
   (`SonProchainRituel`), pas ici : cette fonction ne crée aucun rendez-vous. */
async function prochain(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'regler-prochain', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!estUnJeton(jeton)) return json({ error: 'lien' }, 400);
  const porte = await leRdvDuJetonOuDeLInvitee(jeton);
  if (!porte) return json({ error: 'lien_introuvable' }, 404);
  /* SEULE ELLE RÉPOND : le lien de l'invitée ne choisit pas sa prochaine place. */
  if (porte.parInvitee) return json({ error: 'lien_introuvable' }, 404);
  const d = porte.rdv.data ?? {};
  const propose: ProchainRituelPropose | undefined = d.prochainRituel;
  if (!propose) return json({ error: 'pas_de_place' }, 404);
  if (propose.reponse) return json({ ok: true, deja: true });
  const geste = String(b.geste ?? '').trim();
  const quand = new Date().toISOString();
  let reponse: ProchainRituelPropose;
  if (geste === 'plus-tard') {
    reponse = { ...propose, reponse: 'plus-tard', le: quand };
  } else if (geste === 'confirmer' || geste === 'choisir') {
    const jour = geste === 'confirmer' ? propose.jour : String(b.jour ?? '').trim();
    const heure = geste === 'confirmer' ? propose.heure : String(b.heure ?? '').trim();
    const permises = [{ jour: propose.jour, heure: propose.heure }, ...(propose.autres ?? [])];
    if (!permises.some((x) => x.jour === jour && x.heure === heure)) return json({ error: 'place' }, 400);
    reponse = { ...propose, reponse: 'confirmee', retenue: { jour, heure }, le: quand };
  } else {
    return json({ error: 'bad_request' }, 400);
  }
  const { error } = await admin.from('appointments').update({ data: { ...d, prochainRituel: reponse } }).eq('id', porte.rdv.id);
  if (error) throw new Error(error.message);
  return json({ ok: true, prochainRituel: reponse });
}

/* ══ LA GAMME AU FAUTEUIL — 23 novembre 2026 ══════════════════════════
   « Elle vise un soin sur l'étagère : il entre dans sa note. Le Trône dit
   quoi lui remettre » (maquette LK7GvACWPzWgJ7WNZeZigp ; Yéman : « fais la
   gamme »). Elle voit les produits de SA maison — ceux du catalogue, jamais
   inventés —, en touche un, et sa note grandit à l'instant : le Trône le
   voit, et le sceau aussi, qui relit le reste.

   LE PRIX VIENT DU CATALOGUE, au serveur. La page ne dit qu'un identifiant ;
   la fonction lit `catalog_products` (la branche du rendez-vous), prend le
   prix et le nom, et pose la ligne avec son `produitId` — c'est lui qui fait
   sortir le produit de la réserve à l'encaissement, comme au comptoir.
   Une seule ligne par produit : deux touchers ne vendent pas deux huiles.
   Une séance réglée n'ajoute plus rien.

   CE QUI EST EN RAYON, AU-DESSUS DE SON SEUIL (1er décembre 2026, audit
   A11) : le stock se lit au journal des fiches de la maison, comme Stock &
   Achats (bloc ⟨la-gamme-en-rayon⟩) ; au seuil ou en dessous, le produit ne
   se propose plus, la dernière pièce reste au comptoir. La sortie se fait à
   la pièce réglée, dans la base (0269). Un journal illisible : l'ancien
   compteur et son seuil.

   LE CATALOGUE COMMUN (1er décembre 2026, audit B7) : en base, les produits
   de la Gamme ne portent pas de maison (`branch_id` vide : le catalogue est
   celui de toutes, comme au Trône). Lus par maison seule, ils ne rendaient
   rien : l'étagère de la page disait « Rien n'est proposé pour l'instant »
   depuis le 23 novembre. Les produits de la maison, puis ceux de toutes. */
async function laGammeDeLaMaison(branchId: string): Promise<{ id: string; nom: string; xof: number; categoryId?: string }[]> {
  const { data, error } = await admin.from('catalog_products').select('id,data').eq('branch_id', branchId).limit(200);
  if (error) return [];
  const siens = (data ?? []) as Ligne[];
  const lus = [...siens, ...(await lesProduitsCommuns()).filter((c) => !siens.some((l) => l.id === c.id))];
  const enRayon = laGammeEnRayon({
    produits: lus.map((l) => ({ id: l.id, stock: l.data?.stock, categoryId: l.data?.categoryId })),
    ...(await leJournalDeLaGamme(lus.map((l) => l.id))),
    branchId,
  });
  return lus
    .map((l) => ({ id: l.id, nom: String(l.data?.name ?? '').trim(), xof: Math.round(Number(l.data?.priceXof) || 0), ordre: Number(l.data?.order) || 0, categoryId: String(l.data?.categoryId ?? '') }))
    .filter((p) => p.nom && p.xof > 0 && seProposeEnLigne(enRayon.get(p.id)))
    .sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom))
    .map(({ id, nom, xof, categoryId }) => ({ id, nom, xof, categoryId }));
}

/** Les produits du catalogue commun (sans maison). Une lecture manquée n'en rend aucun. */
async function lesProduitsCommuns(): Promise<Ligne[]> {
  try {
    const { data, error } = await admin.from('catalog_products').select('id,data').is('branch_id', null).limit(200);
    return error ? [] : ((data ?? []) as Ligne[]);
  } catch {
    return [];
  }
}

/** Les fiches liées à ces produits et leur journal, par pages de mille. Une
    lecture manquée rend un journal vide : chaque produit retombe sur
    l'ancien compteur, avec son seuil. */
async function leJournalDeLaGamme(produitIds: string[]): Promise<{ fiches: FicheEnRayon[]; mouvements: MouvementEnRayon[] }> {
  if (!produitIds.length) return { fiches: [], mouvements: [] };
  try {
    const { data: f, error: e1 } = await admin.from('stock_produits').select('id,data').in('data->>catalogProductId', produitIds).limit(1000);
    if (e1) throw new Error(e1.message);
    const fiches = ((f ?? []) as Ligne[]).map((l) => ({ ...(l.data ?? {}), id: l.id })) as FicheEnRayon[];
    const ids = fiches.map((x) => x.id);
    const mouvements: MouvementEnRayon[] = [];
    for (let de = 0; ids.length && de < 20_000; de += 1000) {
      const { data: m, error: e2 } = await admin.from('stock_mouvements').select('id,data').in('data->>produitId', ids).order('id').range(de, de + 999);
      if (e2) throw new Error(e2.message);
      const lot = (m ?? []) as Ligne[];
      mouvements.push(...lot.map((l) => (l.data ?? {}) as MouvementEnRayon));
      if (lot.length < 1000) break;
    }
    return { fiches, mouvements };
  } catch {
    return { fiches: [], mouvements: [] };
  }
}

/* ⟨la-gamme-en-rayon⟩ */
/** Le seuil d'un produit de la Gamme sans fiche : celui de l'ancien compteur
    (`SEUIL_SANS_FICHE`, le-stock-pur ; le banc les compare). */
export const SEUIL_DE_LA_GAMME_SANS_FICHE = 3;
/** Leur réserve se compte chez elles (`CATEGORIES_SANS_FICHE`, stock.ts) :
    l'ancien compteur seul, sans seuil, et jamais au Conseil du matin. */
export const CATEGORIES_HORS_DU_STOCK: readonly string[] = ['attentions'];

export type ProduitEnRayon = { id: string; stock?: unknown; categoryId?: unknown };
export type FicheEnRayon = { id: string; branchId?: unknown; catalogProductId?: unknown; actif?: unknown; seuilAlerte?: unknown; stockCible?: unknown };
export type MouvementEnRayon = { produitId?: unknown; quantite?: unknown };
export type EtatEnRayon = 'en_rayon' | 'sous_le_seuil' | 'rupture' | 'non_suivi';
export type EnRayon = { id: string; stock: number; seuil: number; etat: EtatEnRayon; horsDuStock?: boolean };

const nombreEnRayon = (v: unknown): number => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : NaN;
  return Number.isFinite(x) ? x : 0;
};

/** CE QUE LA MAISON A EN RAYON, produit par produit : la règle de
    `lignesDuStock` (le-stock-pur). Avec ses fiches actives de la maison : la
    somme de leur journal et de leurs seuils ; sans : l'ancien compteur
    (le miroir) et le seuil de l'ancien compteur. Une fiche « 0, prévenir à 0,
    racheter jusqu'à 0 » n'est pas suivie. */
export function laGammeEnRayon(o: {
  produits: readonly ProduitEnRayon[];
  fiches: readonly FicheEnRayon[];
  mouvements: readonly MouvementEnRayon[];
  branchId: string;
}): Map<string, EnRayon> {
  const parFiche = new Map<string, number>();
  for (const m of o.mouvements ?? []) {
    const id = String(m?.produitId ?? '');
    if (id) parFiche.set(id, (parFiche.get(id) ?? 0) + nombreEnRayon(m.quantite));
  }
  const rendu = new Map<string, EnRayon>();
  for (const p of o.produits ?? []) {
    if (!p || !p.id) continue;
    const compteur = Math.round(nombreEnRayon(p.stock) * 1000) / 1000;
    if (CATEGORIES_HORS_DU_STOCK.includes(String(p.categoryId ?? ''))) {
      rendu.set(p.id, { id: p.id, stock: compteur, seuil: 0, etat: compteur > 0 ? 'en_rayon' : 'rupture', horsDuStock: true });
      continue;
    }
    const siennes = (o.fiches ?? []).filter((f) => !!f && String(f.catalogProductId ?? '') === p.id && !!f.actif && String(f.branchId ?? '') === o.branchId);
    const stock = siennes.length
      ? Math.round(siennes.reduce((t, f) => t + (parFiche.get(f.id) ?? 0), 0) * 1000) / 1000
      : compteur;
    const seuil = siennes.length ? siennes.reduce((t, f) => t + nombreEnRayon(f.seuilAlerte), 0) : SEUIL_DE_LA_GAMME_SANS_FICHE;
    const cible = siennes.reduce((t, f) => t + nombreEnRayon(f.stockCible), 0);
    const etat: EtatEnRayon = siennes.length && stock === 0 && seuil === 0 && cible === 0 ? 'non_suivi'
      : stock <= 0 ? 'rupture'
        : stock <= seuil ? 'sous_le_seuil'
          : 'en_rayon';
    rendu.set(p.id, { id: p.id, stock, seuil, etat });
  }
  return rendu;
}

/** LA PAGE « RÉGLER » NE PROPOSE QUE CE QUI EST EN RAYON, au-dessus de son
    seuil : au seuil ou en dessous, la dernière pièce reste au comptoir. */
export const seProposeEnLigne = (e: EnRayon | null | undefined): boolean => !!e && e.etat === 'en_rayon';
/* ⟨/la-gamme-en-rayon⟩ */

/* ══ LA GAMME AU BON MOMENT — 1er décembre 2026 (audit B7) ═══════════════
   « Proposer le produit de la recette du soin du jour, ou celui qu'elle a
   acheté il y a quelques semaines et qui doit être fini. Au fauteuil comme
   sur la page « Régler ». Proposer aussi l'hydratation aux habituées du
   shampoing » (audit, validé par Yéman). La lecture de la Gamme (`gamme`,
   geste `lire`) rend, avec l'étagère, jusqu'à trois propositions et leur
   raison pour ELLE ; la page les montre sur sa note. La règle est le bloc
   ⟨la-gamme-au-bon-moment⟩ de src/shared/la-gamme-au-bon-moment-pur.ts,
   recopié par scripts/la-gamme-au-bon-moment-copie-serveur.mjs : le
   fauteuil et la page proposent la même chose. Le réglage de la direction
   est le document `mnd_gamme_au_bon_moment`.

   RIEN NE FAIT TOMBER LA PAGE : une lecture manquée, et la page garde
   l'étagère d'avant, sans proposition. Seulement sur une séance qui a sa
   pièce et qui n'est pas réglée. Ce qui a été proposé se note sur le
   rendez-vous (`gammeAuBonMoment.page`), une fois, sous condition : la
   mesure de Stock & Achats le compte. Pas de STOP ici : rien n'est envoyé,
   c'est une page qu'elle a ouverte. */
/* ⟨la-gamme-au-bon-moment⟩ */
/** La clé du réglage dans `documents` : le Trône l'écrit, la fonction le lit. */
export const CLE_DU_BON_MOMENT = 'mnd_gamme_au_bon_moment';
/** Jamais plus de trois propositions : la carte reste lisible au comptoir. */
export const PROPOSITIONS_AU_PLUS = 3;
/** LA DURÉE D'USAGE PAR DÉFAUT d'un produit qui se rachète. Lue en base le
    1er décembre 2026 : les six rachats d'un même produit par une même
    cliente se sont faits à 47, 51, 70, 85, 166 et 280 jours (médiane 77) ;
    les dix rachats des brumes et de leur recharge, à 47 jours au plus tôt
    (médiane 74). Soixante jours : avant que la moitié rachète ailleurs,
    jamais un flacon encore plein. */
export const DUREE_D_USAGE_PAR_DEFAUT_JOURS = 60;
/** Au-delà d'un an, ce n'est plus « il y a quelques semaines ». */
export const FINI_DEPUIS_AU_PLUS_JOURS = 365;
/** Jamais proposées : les attentions (leur rayon se compte chez elles) et
    les mèches (elles se posent au fauteuil, avec leur soin). */
export const CATEGORIES_JAMAIS_PROPOSEES: readonly string[] = ['attentions', 'meches'];
/** Le compagnon de l'audit : Le Souffle (« KLƆKLƆ™ Essentiel ») deux fois au
    moins, jamais l'hydratation aux sept huiles (« DÀNDÀN™ »). */
export const COMPAGNONS_PAR_DEFAUT: readonly CompagnonDuBonMoment[] = [
  { si: ['sv-plt-05-ess-c'], fois: 2, alors: 'sv-plt-10-m' },
];

export type GenreDuBonMoment = 'produit' | 'soin';
export type RegleDuBonMoment = 'recette' | 'fini' | 'compagnon';
export type PropositionDuBonMoment = {
  genre: GenreDuBonMoment;
  /** Le produit du catalogue, ou la prestation. */
  id: string;
  nom: string;
  /** Le prix du catalogue d'un produit ; 0 pour un soin (il se règle à sa venue). */
  xof: number;
  regle: RegleDuBonMoment;
  /** Pour l'équipe, au fauteuil. */
  raison: string;
  /** Pour elle, sur la page « Régler » : vouvoiement, rien d'inventé. */
  raisonCliente: string;
};
export type CompagnonDuBonMoment = { si: readonly string[]; fois: number; alors: string };
export type ReglageDuBonMoment = {
  actif: boolean;
  /** Produit → jours d'usage ; 0 = ne se finit pas. Absent : la règle par défaut. */
  durees: Record<string, number>;
  compagnons: CompagnonDuBonMoment[];
  /** Produits que la direction ne veut jamais voir proposés. */
  jamais: string[];
};
export type ProduitDuBonMoment = { id: string; nom: string; xof: number; categoryId?: string };
export type SoinDuBonMoment = { id: string; nom: string; archive?: boolean };
export type RecetteDuBonMoment = { serviceId: string; produitId: string };
export type FicheDuBonMoment = { id: string; catalogProductId?: string; modeleId?: string; actif?: boolean };
/** Un produit sur une pièce (ni devis, ni pièce refusée). */
export type AchatDuBonMoment = { clientId: string; produitId: string; jour: string; pieceId: string };
/** Une venue honorée et ses prestations. */
export type VenueDuBonMoment = { jour: string; serviceIds: readonly string[] };
/** CE QUI A ÉTÉ PROPOSÉ, noté sur le rendez-vous : au fauteuil (à
    l'encaissement) et sur la page « Régler » (à sa première lecture). La
    mesure en compte les ajouts. */
export type PlaceDuBonMoment = 'fauteuil' | 'page';
export type PropositionsNotees = Partial<Record<PlaceDuBonMoment, { le: string; ids: string[] }>>;

const entierDuBonMoment = (v: unknown): number | null => {
  const x = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : NaN;
  return Number.isFinite(x) ? Math.round(x) : null;
};
const idsDuBonMoment = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))] : [];

/** LE RÉGLAGE LU, tel que la base le rend (ou rien) : actif par défaut, les
    durées entre 0 et deux ans, des compagnons complets. Un réglage sans
    `compagnons` garde celui de l'audit ; une liste vide (la direction l'a
    retiré) n'en garde aucun. */
export function reglageDuBonMoment(brut: unknown): ReglageDuBonMoment {
  const r = brut && typeof brut === 'object' && !Array.isArray(brut) ? (brut as Record<string, unknown>) : {};
  const durees: Record<string, number> = {};
  if (r.durees && typeof r.durees === 'object' && !Array.isArray(r.durees)) {
    for (const [id, v] of Object.entries(r.durees as Record<string, unknown>)) {
      const n = entierDuBonMoment(v);
      if (id.trim() && n !== null && n >= 0 && n <= 730) durees[id.trim()] = n;
    }
  }
  const compagnons: CompagnonDuBonMoment[] = Array.isArray(r.compagnons)
    ? (r.compagnons as unknown[]).flatMap((c) => {
      const x = c && typeof c === 'object' ? (c as Record<string, unknown>) : {};
      const si = idsDuBonMoment(x.si);
      const alors = typeof x.alors === 'string' ? x.alors.trim() : '';
      const fois = entierDuBonMoment(x.fois);
      return si.length && alors && !si.includes(alors) && fois !== null && fois >= 1 && fois <= 50 ? [{ si, fois, alors }] : [];
    })
    : COMPAGNONS_PAR_DEFAUT.map((c) => ({ si: [...c.si], fois: c.fois, alors: c.alors }));
  return { actif: r.actif !== false, durees, compagnons, jamais: idsDuBonMoment(r.jamais) };
}

/** Le nombre de jours de `a` à `b` (AAAA-MM-JJ), au calendrier ; null s'ils ne se lisent pas. */
export function joursDuBonMoment(a: string, b: string): number | null {
  const lu = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
  const x = lu(a);
  const y = lu(b);
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86_400_000) : null;
}

const MOIS_DU_BON_MOMENT = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 12 septembre », l'année quand elle n'est pas celle du jour. */
export function dateDuBonMoment(iso: string, jour: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return String(iso ?? '');
  const dit = `${Number(m[3]) === 1 ? '1er' : Number(m[3])} ${MOIS_DU_BON_MOMENT[Number(m[2]) - 1] ?? ''}`;
  return m[1] === String(jour ?? '').slice(0, 4) ? dit : `${dit} ${m[1]}`;
}

/** Le nom court d'une prestation : ce qui suit son dernier « · »
    (« KLƆKLƆ™ Essentiel · Le Souffle » → « Le Souffle »). */
export const nomCourtDuBonMoment = (nom: string): string => {
  const n = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const i = n.lastIndexOf(' · ');
  return i >= 0 && n.slice(i + 3).trim() ? n.slice(i + 3).trim() : n;
};

/** Un nom au milieu d'une phrase : son article en minuscule
    (« jamais l’hydratation aux sept huiles »), le reste tel quel. */
export const auMilieuDuBonMoment = (nom: string): string =>
  /^(L[’']|La |Le |Les )/.test(nom) ? `${nom.charAt(0).toLowerCase()}${nom.slice(1)}` : nom;

/** LES ACHATS D'UNE LISTE DE PIÈCES : chaque ligne qui porte un produit, sur
    une facture (jamais un devis), ni brouillon ni refusée. */
export function achatsDesPieces(pieces: readonly { id?: unknown; clientId?: unknown; date?: unknown; kind?: unknown; status?: unknown; lines?: unknown }[]): AchatDuBonMoment[] {
  const rendu: AchatDuBonMoment[] = [];
  for (const p of pieces ?? []) {
    if (!p || typeof p !== 'object') continue;
    if (p.kind === 'devis' || p.status === 'brouillon' || p.status === 'refusée') continue;
    const jour = typeof p.date === 'string' ? p.date.slice(0, 10) : '';
    const clientId = typeof p.clientId === 'string' ? p.clientId : '';
    if (!jour || !clientId || !Array.isArray(p.lines)) continue;
    for (const l of p.lines as { produitId?: unknown }[]) {
      const produitId = l && typeof l.produitId === 'string' ? l.produitId.trim() : '';
      if (produitId) rendu.push({ clientId, produitId, jour, pieceId: String(p.id ?? '') });
    }
  }
  return rendu;
}

/** CE QUI SE RACHÈTE : les produits qu'une même cliente a achetés deux jours
    différents au moins. Sans réglage, seuls eux « se finissent ». */
export function produitsRachetes(achats: readonly AchatDuBonMoment[]): Set<string> {
  const jours = new Map<string, Set<string>>();
  for (const a of achats ?? []) {
    const cle = `${a.produitId}\u0000${a.clientId}`;
    jours.set(cle, (jours.get(cle) ?? new Set<string>()).add(a.jour));
  }
  const rendu = new Set<string>();
  for (const [cle, j] of jours) if (j.size >= 2) rendu.add(cle.split('\u0000')[0]);
  return rendu;
}

/** SES VENUES HONORÉES, avant ce jour : ses prestations, une venue par rendez-vous. */
export function venuesDuBonMoment(rdvs: readonly { clientId?: unknown; date?: unknown; status?: unknown; serviceIds?: unknown }[], clientId: string, avant: string): VenueDuBonMoment[] {
  return (rdvs ?? []).flatMap((r) => (
    r && r.clientId === clientId && r.status === 'honoré' && typeof r.date === 'string' && r.date.slice(0, 10) < avant
      ? [{ jour: r.date.slice(0, 10), serviceIds: idsDuBonMoment(r.serviceIds) }]
      : []
  ));
}

/** LA DURÉE D'USAGE d'un produit : celle de la direction, sinon soixante
    jours pour ce qui se rachète ; 0 = ne se finit pas. */
export function dureeDUsage(produitId: string, reglage: ReglageDuBonMoment, rachetes: ReadonlySet<string>): number {
  const posee = reglage.durees[produitId];
  if (typeof posee === 'number') return posee;
  return rachetes.has(produitId) ? DUREE_D_USAGE_PAR_DEFAUT_JOURS : 0;
}

/** LES PROPOSITIONS DU JOUR, trois au plus, dans l'ordre de la règle. */
export function laGammeAuBonMoment(o: {
  /** Le jour du salon (AAAA-MM-JJ). */
  jour: string;
  /** Le soin du jour : les prestations du rendez-vous. */
  serviceIds: readonly string[];
  /** Celles dont les achats comptent : la payeuse, et l'enfant s'il y en a un. */
  pourIds: readonly string[];
  /** La fiche du rendez-vous est celle d'un enfant : la proposition va au parent, sans soin compagnon. */
  enfant: boolean;
  produits: readonly ProduitDuBonMoment[];
  soins: readonly SoinDuBonMoment[];
  /** Ce qui se propose : en rayon, au-dessus de son seuil (la règle d'A11). */
  seVend: (produitId: string) => boolean;
  recettes: readonly RecetteDuBonMoment[];
  fiches: readonly FicheDuBonMoment[];
  /** Les achats de toute la maison : les siens, et ce qui se rachète. */
  achats: readonly AchatDuBonMoment[];
  /** Les pièces du rendez-vous du jour : leurs lignes ne sont pas « déjà achetées ». */
  piecesDuJour: readonly string[];
  /** Ses venues honorées d'avant ce jour. */
  venues: readonly VenueDuBonMoment[];
  reglage: ReglageDuBonMoment;
}): PropositionDuBonMoment[] {
  const reglage = o.reglage;
  if (!reglage.actif) return [];
  const produitDe = new Map((o.produits ?? []).map((p) => [p.id, p]));
  const soinDe = new Map((o.soins ?? []).map((s) => [s.id, s]));
  const rachetes = produitsRachetes(o.achats ?? []);
  const pour = new Set((o.pourIds ?? []).filter(Boolean));
  const horsDuJour = new Set(o.piecesDuJour ?? []);
  const siens = (o.achats ?? []).filter((a) => pour.has(a.clientId) && !horsDuJour.has(a.pieceId) && a.jour <= o.jour);
  const dernierAchat = new Map<string, string>();
  for (const a of siens) if (!dernierAchat.has(a.produitId) || a.jour > dernierAchat.get(a.produitId)!) dernierAchat.set(a.produitId, a.jour);
  const duree = (id: string) => dureeDUsage(id, reglage, rachetes);
  /** Acheté dans sa durée d'usage (soixante jours pour ce qui ne se finit pas). */
  const recent = (id: string): boolean => {
    const d = dernierAchat.get(id);
    if (!d) return false;
    const age = joursDuBonMoment(d, o.jour);
    const n = duree(id) > 0 ? duree(id) : DUREE_D_USAGE_PAR_DEFAUT_JOURS;
    return age !== null && age < n;
  };
  const proposable = (id: string): ProduitDuBonMoment | null => {
    const p = produitDe.get(id);
    if (!p || !(Math.round(Number(p.xof) || 0) > 0) || !String(p.nom ?? '').trim()) return null;
    if (CATEGORIES_JAMAIS_PROPOSEES.includes(String(p.categoryId ?? '')) || reglage.jamais.includes(id)) return null;
    if (!o.seVend(id) || recent(id)) return null;
    return p;
  };
  const rendu: PropositionDuBonMoment[] = [];
  const pris = new Set<string>();
  const pose = (x: PropositionDuBonMoment) => {
    if (rendu.length >= PROPOSITIONS_AU_PLUS || pris.has(x.id)) return;
    pris.add(x.id);
    rendu.push(x);
  };
  const produitDit = (p: ProduitDuBonMoment) => String(p.nom).replace(/\s+/g, ' ').trim();

  /* (a) LA RECETTE DU SOIN DU JOUR. */
  const ficheDe = new Map((o.fiches ?? []).map((f) => [f.id, f]));
  const produitDeLaFiche = (ficheId: string): string => {
    const f = ficheDe.get(ficheId);
    if (!f) return '';
    if (f.catalogProductId) return String(f.catalogProductId);
    if (!f.modeleId) return '';
    const soeur = (o.fiches ?? []).filter((x) => x.id !== f.id && x.modeleId === f.modeleId && x.actif !== false && !!x.catalogProductId)
      .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))[0];
    return soeur ? String(soeur.catalogProductId) : '';
  };
  for (const sid of o.serviceIds ?? []) {
    const nomDuSoin = nomCourtDuBonMoment(soinDe.get(sid)?.nom ?? '');
    const ids = [...new Set((o.recettes ?? []).filter((r) => r.serviceId === sid).map((r) => produitDeLaFiche(r.produitId)).filter(Boolean))]
      .map((id) => proposable(id)).filter((p): p is ProduitDuBonMoment => !!p)
      .sort((x, y) => produitDit(x).localeCompare(produitDit(y)));
    for (const p of ids) {
      pose({
        genre: 'produit', id: p.id, nom: produitDit(p), xof: Math.round(Number(p.xof)), regle: 'recette',
        raison: nomDuSoin ? `Employé pendant son soin du jour (${nomDuSoin}).` : 'Employé pendant son soin du jour.',
        raisonCliente: o.enfant ? 'Le produit du soin d’aujourd’hui.' : 'Le produit de votre soin d’aujourd’hui.',
      });
    }
  }

  /* (b) CE QUI DOIT ÊTRE FINI : le plus récemment terminé d'abord. */
  const finis = [...dernierAchat.entries()]
    .map(([id, d]) => ({ id, d, age: joursDuBonMoment(d, o.jour), n: duree(id) }))
    .filter((x) => x.n > 0 && x.age !== null && x.age >= x.n && x.age <= FINI_DEPUIS_AU_PLUS_JOURS)
    .sort((x, y) => (x.age! - x.n) - (y.age! - y.n) || (x.id < y.id ? -1 : 1));
  for (const x of finis) {
    const p = proposable(x.id);
    if (!p) continue;
    const le = dateDuBonMoment(x.d, o.jour);
    pose({
      genre: 'produit', id: p.id, nom: produitDit(p), xof: Math.round(Number(p.xof)), regle: 'fini',
      raison: `Acheté le ${le} : il dure environ ${x.n} jours.`,
      raisonCliente: `Votre ${produitDit(p)} date du ${le} : il doit toucher à sa fin.`,
    });
  }

  /* (c) LE COMPAGNON : jamais sur la fiche d'un enfant. */
  if (!o.enfant) {
    for (const c of reglage.compagnons) {
      if (rendu.length >= PROPOSITIONS_AU_PLUS) break;
      const joursSi = new Set<string>();
      let dejaEu = (o.serviceIds ?? []).includes(c.alors);
      for (const v of o.venues ?? []) {
        if (v.serviceIds.some((s) => c.si.includes(s))) joursSi.add(v.jour);
        if (v.serviceIds.includes(c.alors)) dejaEu = true;
      }
      if ((o.serviceIds ?? []).some((s) => c.si.includes(s))) joursSi.add(o.jour);
      for (const a of (o.achats ?? []).filter((x) => pour.has(x.clientId))) {
        if (c.si.includes(a.produitId)) joursSi.add(a.jour);
        if (a.produitId === c.alors) dejaEu = true;
      }
      if (dejaEu || joursSi.size < c.fois) continue;
      const si = c.si.map((id) => nomCourtDuBonMoment(soinDe.get(id)?.nom ?? produitDe.get(id)?.nom ?? '')).find(Boolean) ?? '';
      const fois = `${joursSi.size} fois`;
      const soin = soinDe.get(c.alors);
      if (soin) {
        if (soin.archive) continue;
        const nom = auMilieuDuBonMoment(nomCourtDuBonMoment(soin.nom));
        pose({
          genre: 'soin', id: soin.id, nom: soin.nom, xof: 0, regle: 'compagnon',
          raison: si ? `${si} ${fois}, jamais ${nom} : pour sa prochaine venue.` : `Jamais ${nom} : pour sa prochaine venue.`,
          raisonCliente: si ? `Vous avez pris ${si} ${fois}, jamais ${nom}. À votre prochaine venue, demandez-le à l’accueil.` : `À votre prochaine venue, demandez ${nom} à l’accueil.`,
        });
        continue;
      }
      const p = proposable(c.alors);
      if (!p) continue;
      const nomP = auMilieuDuBonMoment(produitDit(p));
      pose({
        genre: 'produit', id: p.id, nom: produitDit(p), xof: Math.round(Number(p.xof)), regle: 'compagnon',
        raison: si ? `${si} ${fois}, jamais ${nomP}.` : `Jamais ${nomP}.`,
        raisonCliente: si ? `Vous avez pris ${si} ${fois}, jamais ${nomP}.` : `Vous n’avez jamais pris ${nomP}.`,
      });
    }
  }
  return rendu;
}

/** NOTER CE QUI A ÉTÉ PROPOSÉ, à une place : les identifiants s'ajoutent, le
    premier jour reste. Rend la même valeur quand rien n'est neuf (rien à
    écrire). */
export function noteLaProposition(avant: unknown, ou: PlaceDuBonMoment, ids: readonly string[], le: string): PropositionsNotees {
  const a: PropositionsNotees = avant && typeof avant === 'object' && !Array.isArray(avant) ? (avant as PropositionsNotees) : {};
  const deja = a[ou] && typeof a[ou] === 'object' ? a[ou]! : undefined;
  const avantIds = idsDuBonMoment(deja?.ids);
  const neufs = idsDuBonMoment(ids).filter((id) => !avantIds.includes(id));
  if (!neufs.length) return a;
  return { ...a, [ou]: { le: typeof deja?.le === 'string' && deja.le ? deja.le : le, ids: [...avantIds, ...neufs] } };
}
/* ⟨/la-gamme-au-bon-moment⟩ */

/** LES PROPOSITIONS DE CE RENDEZ-VOUS, lues en base. Rien sur une lecture manquée. */
async function laGammeAuBonMomentDuRdv(rdv: Ligne, produits: { id: string; nom: string; xof: number; categoryId?: string }[]): Promise<PropositionDuBonMoment[]> {
  try {
    const d = rdv.data ?? {};
    const jour = String(d.date ?? '').slice(0, 10);
    const clientId = String(d.clientId ?? '');
    if (!jour || !clientId || produits.length === 0) return [];
    const { data: doc } = await admin.from('documents').select('data').eq('key', CLE_DU_BON_MOMENT).maybeSingle();
    const reglage = reglageDuBonMoment(doc?.data);
    if (!reglage.actif) return [];
    const piece = await laPiece(rdv.id);
    if (!piece || piece.data?.status === 'payée' || resteDeLaPiece({ ...(piece.data ?? {}), id: piece.id }) <= 0) return [];
    /* L'ENFANT : la proposition va au parent qui règle, sans soin compagnon. */
    const { data: cl } = await admin.from('clients').select('id,data').eq('id', clientId).maybeSingle();
    const fiche = (cl?.data ?? {}) as Record<string, any>;
    const enfant = estUneTeteDEnfant({ segments: Array.isArray(fiche.segments) ? fiche.segments : [], birthday: fiche.birthday ?? null }, jour);
    let payeur = String(d.offertPar ?? '') || clientId;
    if (!d.offertPar && typeof fiche.familyId === 'string' && fiche.familyId) {
      const { data: fam } = await admin.from('families').select('id,data').eq('id', fiche.familyId).maybeSingle();
      if (typeof fam?.data?.payerClientId === 'string' && fam.data.payerClientId) payeur = fam.data.payerClientId;
    }
    const [sv, rec, fi, pi, rv] = await Promise.all([
      admin.from('catalog_services').select('id,data').limit(2000),
      admin.from('consommations').select('id,data').eq('branch_id', rdv.branch_id).limit(5000),
      admin.from('stock_produits').select('id,data').eq('branch_id', rdv.branch_id).limit(2000),
      admin.from('invoices').select('id,data').eq('branch_id', rdv.branch_id).ilike('data->>lines', '%produitId%').limit(5000),
      admin.from('appointments').select('id,data').eq('data->>clientId', clientId).limit(2000),
    ]);
    if (sv.error || rec.error || fi.error || pi.error || rv.error) return [];
    const pieces = ((pi.data ?? []) as Ligne[]).map((l) => ({ ...(l.data ?? {}), id: l.id }));
    const vendus = new Set(produits.map((p) => p.id));
    return laGammeAuBonMoment({
      jour,
      serviceIds: Array.isArray(d.serviceIds) ? d.serviceIds.filter((s: unknown) => typeof s === 'string') : [],
      pourIds: [...new Set([payeur, clientId])],
      enfant,
      produits: produits.map((p) => ({ id: p.id, nom: p.nom, xof: p.xof, categoryId: p.categoryId })),
      soins: ((sv.data ?? []) as Ligne[]).map((l) => ({ id: l.id, nom: String(l.data?.name ?? ''), archive: l.data?.archived === true })),
      seVend: (id) => vendus.has(id),
      recettes: ((rec.data ?? []) as Ligne[]).map((l) => ({ serviceId: String(l.data?.serviceId ?? ''), produitId: String(l.data?.produitId ?? '') })),
      fiches: ((fi.data ?? []) as Ligne[]).map((l) => ({
        id: l.id, catalogProductId: typeof l.data?.catalogProductId === 'string' ? l.data.catalogProductId : undefined,
        modeleId: typeof l.data?.modeleId === 'string' ? l.data.modeleId : undefined, actif: l.data?.actif !== false,
      })),
      achats: achatsDesPieces(pieces),
      piecesDuJour: pieces.filter((p: any) => p.apptId === rdv.id || p.id === d.invoiceId).map((p) => p.id),
      venues: venuesDuBonMoment(((rv.data ?? []) as Ligne[]).map((l) => l.data ?? {}), clientId, jour),
      reglage,
    });
  } catch {
    return [];
  }
}

/** CE QUI A ÉTÉ PROPOSÉ SUR LA PAGE, noté une fois sur le rendez-vous, sous
    condition (l'heure de la ligne) : un geste du comptoir au même instant
    n'est jamais écrasé. Rien de neuf, rien d'écrit ; un échec ne dit rien. */
async function noteLaPageDuBonMoment(rdvId: string, ids: string[]): Promise<void> {
  try {
    for (let essai = 0; essai < 2; essai++) {
      const { data: r, error } = await admin.from('appointments').select('id,data,updated_at').eq('id', rdvId).maybeSingle();
      if (error || !r) return;
      const avant = r.data?.gammeAuBonMoment;
      const apres = noteLaProposition(avant, 'page', ids, jourDeCotonou(new Date()));
      if (apres === avant) return;
      let q = admin.from('appointments').update({ data: { ...(r.data ?? {}), gammeAuBonMoment: apres } }).eq('id', rdvId);
      if (r.updated_at) q = q.eq('updated_at', r.updated_at);
      const { data: ecrites, error: e2 } = await q.select('id');
      if (e2 || (ecrites ?? []).length) return;
    }
  } catch { /* la mesure ne fait jamais tomber la page */ }
}

const idDeLaLigneGamme = (produitId: string): string => `gam-${produitId}`;

async function gamme(req: Request, b: any) {
  const jeton = String(b.jeton ?? '').trim();
  if (!estUnJeton(jeton)) return json({ error: 'lien' }, 400);
  const geste = String(b.geste ?? 'lire').trim();
  if (!(await permis(ipOf(req), `regler-gamme-${geste === 'ajouter' || geste === 'retirer' ? 'ecrire' : 'lire'}`, geste === 'lire' ? 60 : 30))) {
    return json({ error: 'trop' }, 429);
  }
  const rdv = await leRdvDuJeton(jeton);
  if (!rdv) return json({ error: 'lien_introuvable' }, 404);
  const produits = await laGammeDeLaMaison(rdv.branch_id);
  if (geste === 'lire') {
    /* LA GAMME AU BON MOMENT (audit B7) : ses propositions, avec la raison
       écrite pour ELLE ; celle de l'équipe reste au Trône. */
    const proposes = await laGammeAuBonMomentDuRdv(rdv, produits);
    if (proposes.length) await noteLaPageDuBonMoment(rdv.id, proposes.map((x) => x.id));
    return json({
      ok: true,
      produits: produits.map(({ id, nom, xof }) => ({ id, nom, xof })),
      proposes: proposes.map(({ genre, id, nom, xof, raisonCliente }) => ({ genre, id, nom, xof, raison: raisonCliente })),
    });
  }
  const voulu = String(b.produitId ?? '').trim();
  /* Elle RETIRE ce qu'elle a pris, même si le produit ne se propose plus
     (passé sous son seuil entre-temps, 1er décembre 2026) : seule la ligne
     de sa pièce compte. */
  const produit = produits.find((p) => p.id === voulu) ?? (geste === 'retirer' && voulu ? { id: voulu, nom: '', xof: 0 } : undefined);
  if (!produit) return json({ error: 'produit' }, 400);
  const trouvee = await laPiece(rdv.id);
  if (!trouvee) return json({ error: 'sans_piece' }, 409);
  if (geste !== 'ajouter' && geste !== 'retirer') return json({ error: 'bad_request' }, 400);
  const id = idDeLaLigneGamme(produit.id);
  /* SOUS CONDITION (1er décembre 2026, audit A6) : la pièce se relit avec son
     heure, et ne se réécrit que si elle n'a pas bougé entre-temps ; sinon
     elle se relit et se rejuge. Avant, la pièce entière repartait telle que
     lue : un versement posé au comptoir pendant qu'elle touchait un produit
     disparaissait. */
  for (let essai = 0; essai < 3; essai++) {
    const { data: piece, error: lecture } = await admin.from('invoices').select('id,data,updated_at').eq('id', trouvee.id).maybeSingle();
    if (lecture) throw new Error(lecture.message);
    if (!piece) return json({ error: 'sans_piece' }, 409);
    const d = piece.data ?? {};
    if (d.status === 'payée' || resteDeLaPiece({ ...d, id: piece.id }) <= 0) return json({ error: 'deja_reglee' }, 409);
    const lignes: any[] = Array.isArray(d.lines) ? d.lines : [];
    let suivantes: any[];
    if (geste === 'ajouter') {
      if (lignes.some((l) => l.id === id)) return json({ ok: true, deja: true });
      const ligne = { id, label: produit.nom, qty: 1, unitXof: produit.xof, discountPct: 0, produitId: produit.id };
      suivantes = [...lignes, ligne];
    } else {
      if (!lignes.some((l) => l.id === id)) return json({ ok: true, deja: true });
      suivantes = lignes.filter((l) => l.id !== id);
    }
    let q = admin.from('invoices').update({ data: { ...d, lines: suivantes } }).eq('id', piece.id);
    if (piece.updated_at) q = q.eq('updated_at', piece.updated_at);
    const { data: ecrites, error } = await q.select('id');
    if (error) throw new Error(error.message);
    if (!(ecrites ?? []).length) continue;
    return json(geste === 'ajouter' ? { ok: true, produit: { id: produit.id, nom: produit.nom, xof: produit.xof } } : { ok: true });
  }
  return json({ error: 'ecriture' }, 409);
}

/* ══ L'ACCORD DES NOUVELLES, D'UN BOUTON — 26 novembre 2026 ═════════════
   L'audit du Trône (B1, « construis » de Yéman) : une poignée de fiches
   seulement avait répondu à la question des nouvelles. Sur cette page, une
   fois la séance réglée (le merci), la question de la Maison, ses deux
   boutons (shared/accord-whatsapp-pur). `lire` dit seulement si elle se pose
   (`accordADemander`) ; `nouvelles` écrit la réponse sur la fiche du
   rendez-vous que CE jeton ouvre, et sur elle seule : jamais par-dessus une
   réponse déjà là (ni oui, ni non, ni STOP), jamais pour un enfant ni une
   fiche archivée, jamais par le lien de l'invitée de « régler à deux », ni
   par celui d'un foyer (il n'ouvre aucune fiche seule). Source `reglement`,
   le jour de Cotonou. La fiche se relit et ne se réécrit que si personne ne
   l'a touchée entre-temps ; le geste s'inscrit au journal, sans texte. La
   règle est le bloc ⟨accord-des-nouvelles⟩ de
   src/shared/accord-des-nouvelles-pur.ts, recopié par
   scripts/accord-copie-serveur.mjs. */
/* ⟨accord-des-nouvelles⟩ */
/** D'où vient la réponse : la liste de `AccordDesNouvelles['par']`
    (shared/audiences-pur). `reglement` (26 novembre 2026) : sur la page
    « Régler », après le paiement de sa séance. */
export type SourceDeLAccord = 'comptoir' | 'site' | 'couronne' | 'stop' | 'whatsapp' | 'reglement';
export const SOURCES_DE_L_ACCORD: readonly SourceDeLAccord[] = ['comptoir', 'reglement', 'couronne', 'whatsapp', 'site', 'stop'];

/** La réponse posée sur la fiche : oui ou non, le jour du salon, d'où elle vient. */
export type AccordPose = { oui: boolean; le: string; par: SourceDeLAccord };

/** Ce que la règle lit d'une fiche. */
export type FicheDeLAccord = {
  nouvelles?: { oui?: unknown; le?: unknown; par?: unknown } | null;
  archived?: boolean | null;
  segments?: readonly string[] | null;
  birthday?: string | null;
};

/** Mineure ce jour-là (AAAA-MM-JJ), d'après sa date de naissance. Sans date
    lisible, non : la règle de `estMineur` (shared/clients-pur), qui échoue
    fermée. */
export function mineureLe(naissance: unknown, jour: string): boolean {
  const n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(naissance ?? '').slice(0, 10));
  const j = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(jour ?? '').slice(0, 10));
  if (!n || !j) return false;
  let age = Number(j[1]) - Number(n[1]);
  if (Number(j[2]) * 100 + Number(j[3]) < Number(n[2]) * 100 + Number(n[3])) age -= 1;
  return age < 18;
}

/** Elle a déjà répondu : oui, non, ou STOP. */
export const aDejaRepondu = (f: FicheDeLAccord | null | undefined): boolean =>
  !!f && !!f.nouvelles && typeof f.nouvelles === 'object';

/** Un enfant ne répond pas : l'accord se donne par le parent, sur sa fiche à lui. */
export const estUneTeteDEnfant = (f: FicheDeLAccord, jour: string): boolean =>
  (f.segments ?? []).includes('Enfant') || mineureLe(f.birthday, jour);

/** LA QUESTION SE POSE-T-ELLE ? Jamais à qui a répondu (un STOP compris),
    jamais sur une fiche archivée, jamais pour un enfant. `jour` : le jour du
    salon, pour juger l'âge. */
export function laQuestionSePose(f: FicheDeLAccord | null | undefined, jour: string): boolean {
  if (!f) return false;
  if (aDejaRepondu(f)) return false;
  if (f.archived === true) return false;
  if (estUneTeteDEnfant(f, jour)) return false;
  return true;
}

/** LA RÉPONSE À ÉCRIRE, ou rien : jamais par-dessus une réponse déjà là (ni
    oui, ni non, ni STOP), jamais sur une fiche où la question ne se pose pas.
    Le jour est celui du salon (AAAA-MM-JJ). */
export function accordAPoser(f: FicheDeLAccord | null | undefined, oui: boolean, jour: string, par: SourceDeLAccord): AccordPose | null {
  if (typeof oui !== 'boolean') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(jour ?? ''))) return null;
  if (!laQuestionSePose(f, jour)) return null;
  return { oui, le: jour, par };
}
/* ⟨/accord-des-nouvelles⟩ */

/** La question se pose-t-elle à la fiche de ce rendez-vous ? Sans fiche lisible : non. */
async function laQuestionDesNouvelles(clientId: unknown): Promise<boolean> {
  if (!clientId) return false;
  const { data } = await admin.from('clients').select('data').eq('id', String(clientId)).maybeSingle();
  return laQuestionSePose((data?.data as FicheDeLAccord | undefined) ?? null, jourDeCotonou(new Date()));
}

async function nouvelles(req: Request, b: any) {
  if (!(await permis(ipOf(req), 'regler-nouvelles', 20))) return json({ error: 'trop' }, 429);
  const jeton = String(b.jeton ?? '').trim();
  if (!estUnJeton(jeton) || typeof b.oui !== 'boolean') return json({ error: 'bad_request' }, 400);
  const porte = await leRdvDuJetonOuDeLInvitee(jeton);
  /* SEULE ELLE RÉPOND : l'invitée paie, elle ne donne pas l'accord d'une autre. */
  if (!porte || porte.parInvitee) return json({ error: 'lien_introuvable' }, 404);
  const d = porte.rdv.data ?? {};
  if (d.status === 'annulé') return json({ error: 'annule' }, 409);
  const clientId = String(d.clientId ?? '').trim();
  if (!clientId) return json({ error: 'fiche' }, 404);
  for (let essai = 0; essai < 3; essai++) {
    const { data: fiche, error } = await admin.from('clients').select('id,branch_id,data,updated_at').eq('id', clientId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!fiche) return json({ error: 'fiche' }, 404);
    const f = (fiche.data ?? {}) as FicheDeLAccord;
    /* Elle a déjà répondu (ailleurs, ou d'un second toucher) : rien ne
       s'écrit, et la page n'apprend pas ce qui était là. */
    if (aDejaRepondu(f)) return json({ ok: true, deja: true });
    const accord = accordAPoser(f, b.oui, jourDeCotonou(new Date()), 'reglement');
    if (!accord) return json({ error: 'pas_demandable' }, 409);
    let q = admin.from('clients').update({ data: { ...(fiche.data ?? {}), nouvelles: accord } }).eq('id', clientId);
    if (fiche.updated_at) q = q.eq('updated_at', fiche.updated_at);
    const { data: ecrites, error: refus } = await q.select('id');
    if (refus) throw new Error(refus.message);
    /* La fiche a bougé entre la lecture et l'écriture : on relit, on rejuge. */
    if (!(ecrites ?? []).length) continue;
    const geste = `geste-${crypto.randomUUID()}`;
    try {
      await admin.from('journal_gestes').insert({
        id: geste, branch_id: fiche.branch_id ?? null,
        data: {
          id: geste, ...(fiche.branch_id ? { branchId: fiche.branch_id } : {}), quand: new Date().toISOString(), parNom: 'La cliente', porte: 'consultation',
          verbe: 'modifie', table: 'clients', ecran: 'Page « Régler »', pieceId: clientId,
          piece: `Accord des nouvelles : ${accord.oui ? 'oui' : 'non'}, en réglant sa séance`,
          champs: [{ champ: 'Nouvelles', avant: 'pas encore', apres: accord.oui ? 'oui' : 'non' }],
        },
      });
    } catch { /* le journal ne fait jamais tomber la réponse */ }
    return json({ ok: true, oui: accord.oui });
  }
  return json({ error: 'ecriture' }, 409);
}

/* ══ LA RELÈVE DU REGISTRE — 2 décembre 2026 (les Portes du paiement, P5) ══
   « La pièce se soldera seule », promettait le panneau KkiaPay du Trône :
   c'était vrai tant que quelqu'un rouvrait le lien ou le panneau. Sa page
   Régler fermée trop tôt, personne derrière : le filet de KkiaPay écrivait
   le registre, et l'argent attendait. Toutes les cinq minutes, la base
   (0280, pg_cron) appelle `poser-le-registre` avec la clé de service ; la
   relève choisit ses lignes (`lignesAPoser`, la règle de
   regler-la-seance-pur.ts) et les pose par les chemins du filet, rien
   d'autre : `rattrapeLeRegistre` pour un rendez-vous, `rattrapeLeFoyer`
   pour un foyer entier (un jeton remplacé ne pose rien), toujours sans le
   merci choisi. La porte de la base (`verse_sur_la_piece`) range le
   surplus « à rapprocher » ; son règlement le lui rend si sa page revient.
   TOUTE LIGNE QUE L'ARGENT COUVRE est marquée au registre (`poseLe`,
   `posePar: 'releve'`, et `rangee: true` quand rien n'est sur une pièce) et
   ne repasse plus : posée ici, déjà posée par sa page ou le Trône, rangée
   « à rapprocher » par la porte (ici ou par sa page). La relève ne voit que
   les pièces que nomme la référence : sans la marque, une ligne dont
   l'argent est parti ensuite sur la pièce d'un autre rendez-vous (son
   entrée « à rapprocher » remise à zéro, « À ranger ce soir ») lui
   paraîtrait neuve. Une ligne couverte en partie, une pièce verrouillée,
   une porte en panne : rien n'est marqué, la ligne repasse au passage
   suivant. `aBlanc: true` dit ce qu'elle poserait, sans rien poser. */

/* LA CLÉ COMPARÉE SANS RIEN LAISSER FUIR : copie du bloc de
   src/shared/cle-du-cron-pur.ts, réécrite par scripts/terminer-copie-serveur.mjs ;
   scripts/verifie-la-cle-du-cron.mjs la compare. */
/* ⟨cle-du-cron⟩ */
/** Deux clés sont-elles la même ? À TEMPS CONSTANT : `===` s'arrête au
    premier caractère qui diffère, et ce temps-là se mesure de l'extérieur,
    caractère après caractère. Une clé vide ne vaut jamais : un secret qui
    n'est pas posé n'ouvre rien. */
const memeCle = (a: string, b: string): boolean => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0 && x.length > 0;
};

/** Une clé refusée se dit AU JOURNAL de la fonction, en longueurs seules
    (sb_secret ≈ 40 à 50 signes · legacy eyJ… ≈ 200 et plus · 0 = rien de
    posé de ce côté-là) : elles suffisent à situer la panne. Jamais dans la
    réponse : celui qui frappe sans la clé n'a pas à les lire. */
const noteLeRefus = (porte: string, attendue: string, recue: string): void => {
  console.error(`${porte} : clé refusée`, { attendueLg: attendue.length, recueLg: recue.length });
};
/* ⟨/cle-du-cron⟩ */

/* LE SCEAU DES FRAIS OFFERTS (2026-12-16-a, après la contre-relecture) :
   copie du bloc de src/shared/sceau-des-frais.ts, réécrite par
   scripts/collecte-copie-serveur.mjs (la même que dans collecte-mtn, qui
   le pose). Ici, il ne fait que vérifier : la page Régler ne dit « frais
   MTN offerts » que d'une marque scellée pour CE rendez-vous. */
/* ⟨sceau-des-frais⟩ */
/** Le HMAC-SHA256 d'un message (Web Crypto : Deno, Node, navigateur). */
async function hmacDuSceau(cle: BufferSource, message: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', cle, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message));
}
/** En base64url, sans remplissage. */
const base64urlDuSceau = (b: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** LE SCEAU D'UNE MARQUE : base64url(HMAC-SHA256(k, « frais-offerts|rdvId|le|par »)),
    où k = HMAC-SHA256(clé de service, « mnd-frais-offerts-v1 »). Sans clé ou
    sans rendez-vous, rien ne se scelle (null). */
async function sceauDesFrais(cleDeService: string, rdvId: string, le: string, par: string): Promise<string | null> {
  if (!cleDeService || !rdvId) return null;
  const k = await hmacDuSceau(new TextEncoder().encode(cleDeService), 'mnd-frais-offerts-v1');
  return base64urlDuSceau(await hmacDuSceau(k, `frais-offerts|${rdvId}|${le}|${par}`));
}
/** LA MARQUE DE CE RENDEZ-VOUS EST-ELLE SCELLÉE PAR LE SERVEUR ? Le sceau
    recalculé pour CE `rdvId`, avec `le` et `par` tels qu'ils sont écrits,
    comparé à temps constant. Le verdict seul sort d'ici : la règle pure
    (`fraisOffertsDuRdv`) le reçoit. Le moindre doute vaut non. */
async function marqueScellee(cleDeService: string, rdvId: string, rdv: unknown): Promise<boolean> {
  const f = rdv && typeof rdv === 'object' ? (rdv as { fraisOfferts?: unknown }).fraisOfferts : null;
  if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
  const m = f as { par?: unknown; le?: unknown; sceau?: unknown };
  if (typeof m.par !== 'string' || typeof m.le !== 'string' || typeof m.sceau !== 'string' || !m.sceau) return false;
  try {
    const attendu = await sceauDesFrais(cleDeService, rdvId, m.le, m.par);
    return attendu !== null && memeCle(attendu, m.sceau);
  } catch {
    return false;
  }
}
/* ⟨/sceau-des-frais⟩ */

const jetonDeLaRequete =(req: Request): string => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
/** Les clés de service posées, dans l'ordre où la porte les essaie. */
const clesDuService = (): string[] => [Deno.env.get('CLE_SERVICE'), Deno.env.get('SERVICE_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]
  .map((cle) => (cle ?? '').trim()).filter(Boolean);
/** La clé de service (la tâche de la base), comparée à temps constant ; jamais une valeur écrite. */
const parLeService = (req: Request): boolean => {
  const recu = jetonDeLaRequete(req);
  if (!recu) return false;
  return clesDuService().some((cle) => memeCle(recu, cle));
};

/** CE QUI EST ARRIVÉ À UNE TRANSACTION DE LA RELÈVE dans le filet : relue, et la panne qui l'a arrêtée. */
type LaReleve = { transactionId: string; essayee?: boolean; panne?: string };

/** Les lignes d'une table dont la colonne vaut une de ces valeurs, cinquante par lecture. */
async function lesLignesOu<T>(table: string, colonne: string, valeurs: readonly string[], champs: string): Promise<T[]> {
  const uniques = [...new Set(valeurs.map(String))].filter(Boolean);
  const lues: T[] = [];
  for (let i = 0; i < uniques.length; i += 50) {
    const { data, error } = await admin.from(table).select(champs).in(colonne, uniques.slice(i, i + 50));
    if (error) throw new Error(error.message);
    lues.push(...((data ?? []) as T[]));
  }
  return lues;
}

/** CE QUE PORTENT DÉJÀ LES PIÈCES ET LES RENDEZ-VOUS de ces lignes, par
    transaction (`porteDeLaTransaction`) : trois lectures, quel que soit leur nombre. */
async function ceQuiEstPorte(lignes: readonly LigneAPoser[]): Promise<Map<string, number>> {
  const parId = await lesLignesOu<Ligne>('appointments', 'id', lignes.filter((l) => l.genre === 'rdv').map((l) => l.cle), 'id,branch_id,data');
  const duFoyer = await lesLignesOu<Ligne>('appointments', 'data->lienDuFoyer->>jeton', lignes.filter((l) => l.genre === 'foyer').map((l) => l.cle), 'id,branch_id,data');
  const pieces = await lesLignesOu<{ id: string; data: any }>('invoices', 'data->>apptId',
    [...lignes.filter((l) => l.genre === 'rdv').map((l) => l.cle), ...duFoyer.map((r) => r.id)], 'id,data');
  /* LE LIEN D'UNE PIÈCE (17 décembre 2026) : son jeton dit sa pièce, la pièce dit ce qu'elle porte. */
  const jetonsDesLiens = lignes.filter((l) => l.genre === 'lien').map((l) => l.cle);
  let liens: { jeton: string; cible: string }[] = [];
  if (jetonsDesLiens.length) {
    try {
      liens = await lesLignesOu<{ jeton: string; cible: string }>('liens_de_reglement', 'jeton', jetonsDesLiens, 'jeton,cible');
    } catch (e) {
      if (!sansLaTableDesLiens({ message: e instanceof Error ? e.message : String(e) })) throw e;
    }
  }
  const piecesDesLiens = liens.length ? await lesLignesOu<{ id: string; data: any }>('invoices', 'id', liens.map((x) => x.cible), 'id,data') : [];
  const porte = new Map<string, number>();
  for (const l of lignes) {
    if (l.genre === 'lien') {
      const cible = liens.find((x) => x.jeton === l.cle)?.cible;
      porte.set(l.id, porteDeLaTransaction(l.id, piecesDesLiens.filter((p) => p.id === cible).map((p) => p.data), []));
      continue;
    }
    const rdvs = l.genre === 'rdv' ? parId.filter((r) => r.id === l.cle) : duFoyer.filter((r) => String(r.data?.lienDuFoyer?.jeton ?? '') === l.cle);
    const ids = new Set(l.genre === 'rdv' ? [l.cle] : rdvs.map((r) => r.id));
    const siennes = pieces.filter((p) => ids.has(String(p.data?.apptId ?? '')));
    porte.set(l.id, porteDeLaTransaction(l.id, siennes.map((p) => p.data), rdvs.map((r) => r.data)));
  }
  return porte;
}

/** LA MARQUE AU REGISTRE : `poseLe` et `posePar`, et `rangee` quand rien
    n'est sur une pièce ; sous condition (la ligne relue, rien d'autre de
    `data` ne bouge) ; une ligne qui bouge se relit. Une marque déjà là
    (un autre chemin l'a posée) reste telle quelle. Rend vrai quand la
    ligne porte la marque. */
async function marqueLaLigne(transactionId: string, le: string, rangee: boolean): Promise<boolean> {
  for (let essai = 0; essai < 3; essai++) {
    const { data: ligne, error } = await admin.from('payments').select('id,data,updated_at').eq('id', transactionId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!ligne) return false;
    if (String(ligne.data?.poseLe ?? '').trim()) return true;
    let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);
    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);
    const { data: ecrites, error: refus } = await q.select('id');
    if (refus) throw new Error(refus.message);
    if ((ecrites ?? []).length) return true;
  }
  return false;
}

/** La marque, sans faire tomber le passage : une marque qui ne prend pas
    se dit au journal, et la ligne repassera. */
async function marqueSansTomber(transactionId: string, le: string, rangee: boolean): Promise<boolean> {
  try {
    return await marqueLaLigne(transactionId, le, rangee);
  } catch (e) {
    console.error('regler-la-seance : la marque de la releve n a pas pris', transactionId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));
    return false;
  }
}

async function poserLeRegistre(req: Request, b: any) {
  if (!parLeService(req)) {
    noteLeRefus('regler-la-seance', clesDuService()[0] ?? '', jetonDeLaRequete(req));
    return json({ ok: false, error: 'reserve' }, 401);
  }
  const maintenant = Date.now();
  /* Le registre d'un jour (et une heure de marge : `updated_at` suit la dernière écriture, jamais avant l'arrivée). */
  const depuis = new Date(maintenant - PAIEMENT_EN_VERIFICATION_MS - 60 * 60_000).toISOString();
  const { data: lues, error } = await admin.from('payments').select('id,data')
    .like('data->>partnerId', `${PREFIXE_DE_LA_REFERENCE}%`).gte('updated_at', depuis).order('updated_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  const lignes = (lues ?? []) as LigneDuRegistre[];
  /* Ce que les pièces portent déjà, lu pour TOUTES les lignes en lice (à
     poser et déjà couvertes, autant qu'on le sait sans lui), AVANT le
     plafond : une transaction posée par sa page ne prend jamais la place
     d'une neuve, et une ligne couverte se marque avec ce qui la couvre. */
  const enLice = [...lignesAPoser(lignes, maintenant, Infinity), ...lignesAMarquer(lignes, maintenant, Infinity)];
  const porte = enLice.length ? await ceQuiEstPorte(enLice) : new Map<string, number>();
  const avecCeQuiEstPorte = lignes.map((l) => ({ ...l, porteXof: porte.get(String(l.id)) ?? 0 }));
  const aPoser = lignesAPoser(avecCeQuiEstPorte, maintenant);
  const aMarquer = lignesAMarquer(avecCeQuiEstPorte, maintenant);
  if (b?.aBlanc === true) {
    return json({
      ok: true, aBlanc: true, vues: aPoser.length, posees: 0, rangees: 0, marquees: 0, ignorees: 0, erreurs: 0, aMarquer: aMarquer.length,
      lignes: aPoser.map((l) => ({ transaction: l.id.slice(0, 8), genre: l.genre, montantXof: l.montantXof, depuisMin: Math.round((maintenant - l.recuLe) / 60_000) })),
    });
  }

  let ignorees = 0;
  let erreurs = 0;
  const relues: LigneAPoser[] = [];
  for (const l of aPoser) {
    const releve: LaReleve = { transactionId: l.id };
    try {
      if (l.genre === 'foyer') {
        const rdvs = await lesRdvsDuFoyer(l.cle);
        /* Un jeton remplacé (la liste du foyer a changé) : rien ne se pose, la ligne attend la liste du soir. */
        if (!leFoyerEstEntier(rdvs)) { ignorees += 1; continue; }
        await rattrapeLeFoyer(l.cle, rdvs, SANS_CHOIX, LA_RELEVE_ATTEND_MS, releve);
      } else if (l.genre === 'lien') {
        /* Le lien d'une pièce (17 décembre 2026) : son jeton relu, par les chemins de son filet. */
        const lien = await leLienDuJeton(l.cle);
        if (!lien) { ignorees += 1; continue; }
        await rattrapeLaPiece(lien, SANS_CHOIX, LA_RELEVE_ATTEND_MS, releve);
      } else {
        const { data: rdv, error: lecture } = await admin.from('appointments').select('id,branch_id,data').eq('id', l.cle).maybeSingle();
        if (lecture) throw new Error(lecture.message);
        if (!rdv) { ignorees += 1; continue; }
        await rattrapeLeRegistre(rdv as Ligne, SANS_CHOIX, LA_RELEVE_ATTEND_MS, releve);
      }
    } catch (e) {
      releve.panne = e instanceof Error ? e.message.slice(0, 160) : String(e);
      console.error('regler-la-seance : la releve n a pas pose', l.id.slice(0, 8), releve.panne);
    }
    if (releve.panne) { erreurs += 1; continue; }
    if (!releve.essayee) { ignorees += 1; continue; }
    relues.push(l);
  }

  /* LA MARQUE SUIT CE QUI COUVRE LA LIGNE, relu après le passage : posée
     ici, rejouée (déjà posée par un autre), rangée en partie et posée pour
     le reste — ou tout « à rapprocher », rien sur une pièce (`rangee`) :
     marquée aussi, sinon une entrée remise à zéro plus tard la ferait
     reposer ici. Rien de couvert, ou en partie : elle repassera. */
  let posees = 0;
  let rangees = 0;
  const le = new Date().toISOString();
  if (relues.length) {
    const apres = await ceQuiEstPorte(relues);
    const registre = await lesLignesOu<{ id: string; data: any }>('payments', 'id', relues.map((l) => l.id), 'id,data');
    for (const l of relues) {
      const porteXof = apres.get(l.id) ?? 0;
      const aRapprocherXof = Math.max(0, Math.round(Number(registre.find((r) => r.id === l.id)?.data?.aRapprocherXof) || 0));
      if (porteXof + aRapprocherXof < l.montantXof) { ignorees += 1; continue; }
      const rangee = porteXof <= 0;
      if (!(await marqueSansTomber(l.id, le, rangee))) erreurs += 1;
      else if (rangee) rangees += 1;
      else posees += 1;
    }
  }

  /* LES LIGNES DÉJÀ COUVERTES AVANT LE PASSAGE, marquées sans rien poser :
     posées par leur page ou le Trône, rangées « à rapprocher » par la porte. */
  let marquees = 0;
  for (const l of aMarquer) {
    if (await marqueSansTomber(l.id, le, l.rangee)) marquees += 1;
    else erreurs += 1;
  }
  return json({ ok: true, vues: aPoser.length, posees, rangees, marquees, ignorees, erreurs });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    return json({
      fonction: 'regler-la-seance', ok: true,
      secrets: {
        public: !!Deno.env.get('KKIAPAY_PUBLIC_KEY'), private: !!Deno.env.get('KKIAPAY_PRIVATE_KEY'),
        secret: !!Deno.env.get('KKIAPAY_SECRET_KEY'), service: !!SERVICE_KEY,
      },
    });
  }
  try {
    const b = await req.json().catch(() => ({}));
    if (b.action === 'lire') return await lire(req, b, true);
    if (b.action === 'rattraper') return await lire(req, b, false);
    if (b.action === 'veiller') return await lire(req, b, false, true);
    if (b.action === 'regler') return await regler(req, b);
    if (b.action === 'sceau') return await sceau(req, b);
    if (b.action === 'fenetre') return await fenetre(req, b);
    if (b.action === 'inviter') return await inviter(req, b);
    if (b.action === 'prochain') return await prochain(req, b);
    if (b.action === 'gamme') return await gamme(req, b);
    if (b.action === 'nouvelles') return await nouvelles(req, b);
    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);
    return json({ error: 'action' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
