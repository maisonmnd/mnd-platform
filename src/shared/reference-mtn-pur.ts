/* ══ « ELLE L'A DÉJÀ ENVOYÉ » : LE MTN NOTÉ, PROUVÉ — 2 décembre 2026 ═════
   Les Portes du paiement, lot L12 (P3, décision D1), validé par la
   directrice sur la page des Portes du paiement.

   AU COMPTOIR, un MTN arrive sur le téléphone de la Maison (MoMoPay, code
   909099), puis se note à la main : le rail « MTN MoMoPay » touché dans la
   fenêtre « Encaisser le rituel », la tuile « MTN MoMo » de la Caisse.
   Jusqu'ici, rien ne le prouvait : une même capture pouvait s'encaisser deux
   fois (le 18 octobre 2026), un MTN jamais arrivé pouvait se noter.
   Désormais, le geste s'appelle « Elle l'a déjà envoyé », et il demande :
     · LA RÉFÉRENCE MTN, préremplie par la capture lue (`noteDeLaCapture`),
       ou tapée. Une référence déjà prise est refusée tout de suite à
       l'écran (le pré-contrôle sur les pièces, ici) et TRANCHÉE par le
       serveur (`reserve_la_reference_mtn`, migration 0281) ;
     · SANS RÉFÉRENCE, un mot d'au moins trois lettres (le nom de
       l'expéditrice) : la trace porte `momo { ref?, lue, mot?, aPointer }`,
       et la ligne attend le pointage du soir (lot L14).
   Hors ligne, le serveur ne peut rien trancher : seul le mot reste.

   LA FAMILLE DE TRACE « momo » SE TIRE DU GESTE, JAMAIS DU TEXTE DU MOYEN.
   Le serveur pose lui-même des versements « MTN Collection » (Payer par
   MTN, collecte-mtn) : leur moyen ressemble à un MTN, ils ne doivent rien
   exiger. Seuls le rail touché à la main (`aLaMain === 'momopay'`) et la
   tuile MTN MoMo de la Caisse portent cette famille.

   PAS D'ÉCRAN DANS CE LOT : la directrice a validé le 2 décembre la refonte
   du bloc « Le paiement » (P6) et la fin de la fenêtre « Encaisser le
   rituel » (P9) ; le champ « Référence MTN » / « Un mot » se posera dans le
   nouveau bloc, avec ces règles. La caisse suit le moyen (`caisseProposee`,
   D8) ; la date d'un MTN lu sur capture reste le jour du transfert.

   POUR P6 (le bloc « Le paiement »), revue du 3 décembre 2026 :
     · l'identifiant du versement se tire UNE fois par part et sert à chaque
       nouvelle tentative : la réservation est idempotente par versement ;
     · `referenceDejaPrise` sur les pièces du poste ET sur les autres parts
       du même paiement, AVANT `reserveLaReference` : deux parts ne portent
       pas un même envoi, et une pièce écrite mais pas encore partie au
       serveur ne se voit qu'ici ;
     · un refus `prise` avec `enCours` : la réservation d'un encaissement
       jamais écrit ; l'écran le dit (`ditLeRefus(…, { enCours })`) et offre
       « Libérer » (`libereLaReference(versementId)` : le serveur ne le
       permet qu'à celle qui l'a faite, ou à la direction). Passé 15 minutes,
       la même personne, sur la même pièce, la reprend d'elle-même ;
     · un refus `prise`/`collecte` puis un mot : `traceMomoAEcrire({ refusee })`
       garde la référence, marquée, pour le pointage.
   POUR L14 et P6/P9 (« Marquer payée » de Factures écrit un MTN sans trace) :
   le pointage suit `etatDuMtnNote` / `lesMtnNotesAPointer`, jamais le seul
   drapeau `aPointer`.

   Tout se décide ici, sans magasin ni React : `scripts/verifie-elle-l-a-
   deja-envoye.mjs` le rejoue, la base comprise (PGlite). */

import { avecLesMoyensDeLaMaison, familleDuMoyen } from './caisses-des-caissiers-pur';
import { familleDeTrace, type FamilleDeTrace, type MomoDeLaTrace } from './trace-du-moyen-pur';
import type { Rail } from './choix-du-moyen-pur';

/** Le nom du geste, et ce qu'il dit dessous (le QR et le code 909099 restent : D3). */
export const NOM_DU_MTN_NOTE = 'Elle l’a déjà envoyé';
export const SOUS_DU_MTN_NOTE = 'reçu sur MoMoPay Maison (code 909099) ou sur le compte MTN MoMo perso : sa référence MTN, ou un mot';

/** Le moyen que le serveur écrit pour Payer par MTN (collecte-mtn) : jamais une tuile. */
const MOYEN_DU_SERVEUR = 'MTN Collection';

/** Une référence MTN : de 6 à 40 lettres et chiffres, une fois normalisée. */
export const REF_MTN_MIN = 6;
export const REF_MTN_MAX = 40;
/** Le mot qui remplace la référence : trois lettres au moins, 80 signes au plus. */
export const MOT_LETTRES_MIN = 3;
export const MOT_MAX = 80;

/** LA RÉFÉRENCE NORMALISÉE : sans espaces ni ponctuation, en majuscules
    (« 12 34-56.78 » et « 12345678 » sont la même). Les signes hors de
    A-Z, a-z, 0-9 tombent D'ABORD, puis les majuscules : la base fait
    exactement pareil (`normalise_reference_mtn`), au signe près. */
export function normaliseLaReference(s: unknown): string {
  return String(s ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/** Une référence plausible : de 6 à 40 signes, au moins un chiffre (un nom
    tapé dans le mauvais champ n'en est pas une). Égalité stricte ensuite :
    ABC n'égale jamais ABCD. */
export function referencePlausible(s: unknown): boolean {
  const r = normaliseLaReference(s);
  return r.length >= REF_MTN_MIN && r.length <= REF_MTN_MAX && /[0-9]/.test(r);
}

/** Le mot, nettoyé (espaces resserrés, 80 signes au plus). */
export const motPropre = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MOT_MAX);
/** Un mot qui suffit : trois lettres au moins (des chiffres seuls ne disent pas qui l'a envoyé). */
export function motValide(s: unknown): boolean {
  return (motPropre(s).match(/\p{L}/gu) ?? []).length >= MOT_LETTRES_MIN;
}

/* ── LA FAMILLE « momo », TIRÉE DU GESTE ─────────────────────────────── */

/** LES DEUX COMPTES MTN DE LA MAISON — 3 décembre 2026. « Momo c'est tous
    les MTN confondus, le MoMoPay, celui de l'intégration ou le compte perso
    MTN MoMo » (la directrice) ; à la question directe, elle a tranché : un
    MTN noté arrive sur MoMoPay Maison MND OU sur le compte perso MTN MoMo
    (MoMo Privé) ; l'équipe dit lequel, chacun garde sa caisse, et la
    référence est demandée dans les deux cas. MoMo Privé reste donc offert,
    comme compte d'arrivée. */
export const estUnCompteMtnDeLaMaison = (moyen: string): boolean => {
  /* « MTN Collection » est le moyen que le serveur écrit (Payer par MTN) : jamais noté à la main. */
  if (String(moyen ?? '').trim() === MOYEN_DU_SERVEUR) return false;
  const f = familleDuMoyen(moyen);
  return f === 'momo' || f === 'momoPrive';
};

/** La tuile d'un compte MTN de la Maison à la Caisse (« MTN MoMo » ou
    « MoMo Privé ») : un moyen de SA liste offert à la Caisse
    (`avecLesMoyensDeLaMaison`), jamais le moyen que le serveur écrit. */
export function estLaTuileMtnMomo(tuile: string | null | undefined, methods: readonly string[]): boolean {
  const t = String(tuile ?? '');
  if (!t) return false;
  /* « MTN Collection » (le serveur) tombe dans `estUnCompteMtnDeLaMaison`. */
  return avecLesMoyensDeLaMaison(methods).includes(t) && estUnCompteMtnDeLaMaison(t);
}

/** LE GESTE QUI EXIGE LA RÉFÉRENCE OU LE MOT. La fenêtre « Encaisser le
    rituel » : le rail « momopay » (MTN MoMoPay, code 909099), touché à la
    main (`aLaMain`) ou proposé par la règle en secours (`rail`, quand MTN
    et FedaPay ne répondent pas : l'argent arrive aussi sur le téléphone de
    la Maison). La Caisse : la tuile touchée (`tuileDeLaCaisse`), seulement
    la tuile MTN MoMo de sa liste. Le moyen écrit sur un versement ne compte
    jamais : « Payer par MTN » (rail `mtn`) se confirme seul. */
export function exigeLaTraceMomo(g: {
  aLaMain?: Rail | null; rail?: Rail | null; tuileDeLaCaisse?: string | null; methods?: readonly string[];
}): boolean {
  if (g.aLaMain === 'momopay') return true;
  if (!g.aLaMain && g.rail === 'momopay') return true;
  return estLaTuileMtnMomo(g.tuileDeLaCaisse, g.methods ?? []);
}

/** LA TRACE QU'UNE PART DEMANDE, pour le bloc « Le paiement » (P6) : « momo »
    quand le GESTE l'exige, sinon celle que le moyen écrit demande (chèque,
    carte, TPE KkiaPay : `familleDeTrace`), sinon aucune. Le texte du moyen
    ne rend jamais « momo » : « MTN Collection », « MTN MoMo » écrits sur un
    versement ne demandent rien. */
export function familleDeTraceDuGeste(g: {
  methode?: string; aLaMain?: Rail | null; rail?: Rail | null; tuileDeLaCaisse?: string | null; methods?: readonly string[];
}): FamilleDeTrace | 'momo' | null {
  if (exigeLaTraceMomo(g)) return 'momo';
  return familleDeTrace(g.methode);
}

/* ── LE PRÉ-CONTRÔLE SUR LES PIÈCES DE LA MAISON ─────────────────────── */

type VersementVu = { id?: string; note?: string | null; trace?: { momo?: { ref?: string } | null } | null };
type ReglementVu = { id?: string; transactionId?: string; moyen?: string; referenceMtn?: string };
export type PieceVue = {
  id: string;
  number?: string;
  status?: string;
  branchId?: string;
  payments?: readonly VersementVu[] | null;
  reglementsEnLigne?: readonly ReglementVu[] | null;
};

/** Où la référence est déjà prise : la trace d'un MTN noté, la note d'une
    capture encaissée (« Capture lue · réf. … »), ou un règlement MTN posé
    par le serveur (sa transaction). */
export type DejaPrise = { pieceId: string; numero?: string; versementId?: string; ou: 'trace' | 'capture' | 'collecte'; annulee?: boolean };

/** LES RÉFÉRENCES POSSIBLES d'une note de capture (`noteDeLaCapture`) :
    « Capture lue · réf. X », suivie ou non d'autre chose, comme le lit
    `dejaInscriteParSaReference`. Une référence lue peut porter des espaces
    (« 12 34 56 ») : chaque début de la note qui s'arrête à un espace est
    une candidate, normalisée. Jamais un morceau de mot : ABC n'est pas ABCD.
    La base fait la même lecture (`references_de_la_note`, migration 0281). */
export function referencesDeLaNote(note: string | null | undefined): string[] {
  const m = /^\s*Capture lue · réf\. ([\s\S]+)$/i.exec(String(note ?? ''));
  if (!m) return [];
  const queue = m[1].split(' · ')[0];
  const mots = queue.trim().split(/\s+/);
  const out: string[] = [];
  for (let k = 1; k <= mots.length; k += 1) {
    const r = normaliseLaReference(mots.slice(0, k).join(' '));
    if (r && !out.includes(r)) out.push(r);
  }
  return out;
}

/** LA RÉFÉRENCE DÉJÀ PRISE, sur les pièces que l'écran connaît (la maison
    entière, ou la branche si `branchId`). `sauf` : le versement qu'on est en
    train d'écrire (une relecture ne se refuse pas elle-même). Une pièce
    annulée la garde aussi : le serveur ne la rend pas (seule la direction
    tranche). Rien de plausible : rien n'est pris. */
export function referenceDejaPrise(ref: unknown, pieces: readonly PieceVue[], o: { sauf?: string; branchId?: string } = {}): DejaPrise | null {
  const r = normaliseLaReference(ref);
  if (!referencePlausible(r)) return null;
  for (const p of pieces) {
    if (o.branchId && p.branchId && p.branchId !== o.branchId) continue;
    const base = { pieceId: p.id, ...(p.number ? { numero: p.number } : {}), ...(p.status === 'annulée' ? { annulee: true } : {}) };
    for (const v of p.payments ?? []) {
      if (o.sauf && v.id === o.sauf) continue;
      if (v.trace?.momo?.ref && normaliseLaReference(v.trace.momo.ref) === r) return { ...base, ...(v.id ? { versementId: v.id } : {}), ou: 'trace' };
      if (referencesDeLaNote(v.note).includes(r)) return { ...base, ...(v.id ? { versementId: v.id } : {}), ou: 'capture' };
    }
    for (const t of p.reglementsEnLigne ?? []) {
      if (!/^mtn$/i.test(String(t.moyen ?? '')) && !t.referenceMtn) continue;
      if (normaliseLaReference(t.transactionId) === r) return { ...base, ...(t.id ? { versementId: t.id } : {}), ou: 'collecte' };
    }
  }
  return null;
}

/* ── LA TRACE DU MTN NOTÉ ────────────────────────────────────────────── */

/** D'où vient la référence : la capture lue (la même, normalisée), ou tapée.
    Sans référence : « capture » si une capture a été lue, sinon « tapée ». */
export function lueDe(refSaisie: unknown, refDeLaCapture: unknown): 'capture' | 'tapee' {
  const a = normaliseLaReference(refSaisie);
  const b = normaliseLaReference(refDeLaCapture);
  if (!a) return b ? 'capture' : 'tapee';
  return a === b ? 'capture' : 'tapee';
}

/** LA TRACE À ÉCRIRE sur le versement, ou null quand rien ne suffit.
    · une référence plausible que le serveur a réservée : prouvée, `aPointer` faux ;
    · une référence que le serveur a REFUSÉE (`refusee` : déjà prise, ou
      celle d'un règlement par MTN) ne prouve jamais rien : sans mot, rien ne
      s'écrit ; avec un mot, la ligne attend le pointage, et la référence
      RESTE écrite à côté, marquée `refusee` : le pointage du soir la
      retrouve au relevé et voit le doublon (l'effacer perdait la vraie
      référence, revue du 3 décembre 2026) ;
    · sinon un mot valide : `aPointer` vrai, la ligne attend le pointage du
      soir ; la référence qu'on n'a pas pu réserver (hors ligne) reste à côté,
      pour le pointage, mais ne prouve rien. */
export function traceMomoAEcrire(o: {
  ref?: unknown; reservee?: boolean; refusee?: 'prise' | 'collecte' | null; lue: 'capture' | 'tapee'; mot?: unknown;
}): MomoDeLaTrace | null {
  const ref = referencePlausible(o.ref) ? normaliseLaReference(o.ref) : '';
  const mot = motValide(o.mot) ? motPropre(o.mot) : '';
  if (ref && o.reservee && !o.refusee) return { ref, lue: o.lue, ...(mot ? { mot } : {}), aPointer: false };
  /* 27 décembre 2026 : sans mot, la ligne s'écrit quand même, à pointer ce
     soir — la Caisse ne demande plus rien avant d'encaisser (`traceSuffit`). */
  return { ...(ref ? { ref } : {}), lue: o.lue, ...(mot ? { mot } : {}), aPointer: true, ...(ref && o.refusee ? { refusee: o.refusee } : {}) };
}

/** La trace prouve-t-elle l'envoi (référence réservée), ou le porte-t-elle au
    pointage avec un mot ? Jusqu'au 27 décembre 2026, c'était la condition pour
    encaisser ; depuis, la Caisse n'exige rien (`traceSuffit`, famille « momo »)
    et ceci ne dit plus que l'état. Le pointage du soir, lui, lit `etatDuMtnNote`. */
export function momoSuffit(t: MomoDeLaTrace | null | undefined): boolean {
  if (!t) return false;
  if (!t.aPointer) return !t.refusee && referencePlausible(t.ref);
  return motValide(t.mot);
}

/* ── LE POINTAGE DU SOIR (règle pour le lot L14) ─────────────────────── *
   Revue du 3 décembre 2026 : la trace ne suffit pas à dire qu'une ligne est
   prouvée. Un MTN noté SANS trace (« Marquer payée » de Factures, la tuile
   de la Caisse avant P6, un onglet ouvert avant la publication) ne doit pas
   échapper au pointage ; et `aPointer: false` n'est qu'un booléen écrit par
   le poste. Le pointage prend donc TOUT versement noté à la main de la
   famille MTN MoMo (hors règlements posés par le serveur : « MTN
   Collection », `mtn-…`, ceux de `reglementsEnLigne`), et ne le tient pour
   prouvé que si `references_mtn` porte bien SA référence pour CE versement
   (`lesReservationsDesVersements`, reference-mtn.ts). */

/** Les réservations que le serveur tient : versement → référence normalisée. */
export type ReservationsMtn = ReadonlyMap<string, string>;

export type VersementPointable = {
  id?: string; date?: string; amountXof?: number; method?: string; cashbox?: string;
  trace?: { momo?: MomoDeLaTrace | null } | null;
};
export type PiecePointable = {
  id: string; number?: string; branchId?: string;
  payments?: readonly VersementPointable[] | null;
  reglementsEnLigne?: readonly { id?: string }[] | null;
};

/** Où en est un MTN noté : `pointee` (pointé le soir), `prouvee` (sa
    référence réservée au serveur pour ce versement), ou ce qui le laisse à
    pointer : `sans-trace`, `au-mot`, `refusee`, `non-reservee` (la trace se
    dit prouvée, le serveur ne la tient pas), `a-verifier` (les réservations
    n'ont pas pu être lues). */
export type EtatDuMtnNote = 'pointee' | 'prouvee' | 'sans-trace' | 'au-mot' | 'refusee' | 'non-reservee' | 'a-verifier';

/** Un règlement que le serveur a posé (Payer par MTN) : il se pointe seul.
    Un versement qui porte `trace.momo` est noté à la main, même passé par la
    porte (l'équipe qui déclare par WhatsApp, lot 3b du 3 décembre 2026 :
    `verse_sur_la_piece` met sa trace dans `reglementsEnLigne`). */
const estMtnDuServeur = (v: VersementPointable, duServeur: ReadonlySet<string>): boolean =>
  String(v.method ?? '').trim() === MOYEN_DU_SERVEUR || String(v.cashbox ?? '').trim() === MOYEN_DU_SERVEUR
  || /^mtn-/.test(String(v.id ?? '')) || (!!v.id && duServeur.has(v.id) && !v.trace?.momo);

/** L'état d'un versement au pointage, ou null s'il n'est pas un MTN noté à
    la main (un autre moyen, un règlement du serveur). Les DEUX comptes MTN
    de la Maison comptent : MoMoPay Maison et le compte perso (MoMo Privé),
    décision du 3 décembre 2026.
    `reservees` : null quand la lecture n'a pas pu se faire (hors ligne). */
export function etatDuMtnNote(v: VersementPointable, o: { reservees: ReservationsMtn | null; duServeur?: ReadonlySet<string> }): EtatDuMtnNote | null {
  if (!estUnCompteMtnDeLaMaison(String(v.method ?? ''))) return null;
  if (estMtnDuServeur(v, o.duServeur ?? new Set())) return null;
  const m = v.trace?.momo;
  if (m?.pointeLe) return 'pointee';
  if (!m) return 'sans-trace';
  if (m.refusee) return 'refusee';
  if (m.aPointer !== false) return 'au-mot';
  const ref = normaliseLaReference(m.ref);
  if (!referencePlausible(ref) || !v.id) return 'non-reservee';
  if (!o.reservees) return 'a-verifier';
  return o.reservees.get(v.id) === ref ? 'prouvee' : 'non-reservee';
}

/** La ligne attend-elle le pointage du soir ? Tout MTN noté qui n'est ni
    pointé ni prouvé par le serveur. */
export function attendLePointage(v: VersementPointable, o: { reservees: ReservationsMtn | null; duServeur?: ReadonlySet<string> }): boolean {
  const e = etatDuMtnNote(v, o);
  return e !== null && e !== 'pointee' && e !== 'prouvee';
}

export type MtnAPointer = {
  pieceId: string; numero?: string; versementId?: string; date?: string; montantXof: number;
  etat: Exclude<EtatDuMtnNote, 'pointee' | 'prouvee'>; ref?: string; mot?: string;
};

/** LES MTN NOTÉS À POINTER, sur les pièces (jamais les rendez-vous : un
    versement s'y recopie sous le même identifiant), du jour `du` au jour
    `au` compris (AAAA-MM-JJ), d'une maison si `branchId`. Deux passes pour
    L14 : la première avec `reservees: null` rend en `a-verifier` les
    versements à lire dans `references_mtn` ; la seconde, avec ce qui a été
    lu, ne garde que ce qui attend vraiment. */
export function lesMtnNotesAPointer(pieces: readonly PiecePointable[], o: {
  reservees: ReservationsMtn | null; du?: string; au?: string; branchId?: string;
}): MtnAPointer[] {
  const out: MtnAPointer[] = [];
  for (const p of pieces) {
    if (o.branchId && p.branchId && p.branchId !== o.branchId) continue;
    const duServeur = new Set((p.reglementsEnLigne ?? []).map((t) => String(t.id ?? '')).filter(Boolean));
    for (const v of p.payments ?? []) {
      const jour = String(v.date ?? '').slice(0, 10);
      if (o.du && jour < o.du) continue;
      if (o.au && jour > o.au) continue;
      const etat = etatDuMtnNote(v, { reservees: o.reservees, duServeur });
      if (etat === null || etat === 'pointee' || etat === 'prouvee') continue;
      const m = v.trace?.momo;
      out.push({
        pieceId: p.id, ...(p.number ? { numero: p.number } : {}), ...(v.id ? { versementId: v.id } : {}), ...(jour ? { date: jour } : {}),
        montantXof: Math.round(Number(v.amountXof) || 0), etat,
        ...(m?.ref ? { ref: normaliseLaReference(m.ref) } : {}), ...(m?.mot ? { mot: m.mot } : {}),
      });
    }
  }
  return out;
}

/* ── CE QUE LE SERVEUR RÉPOND ────────────────────────────────────────── */

/** `sans_qui` : le serveur (clé de service) a réservé sans dire qui a déclaré. */
export type RaisonDuRefus = 'prise' | 'collecte' | 'illisible' | 'sans_versement' | 'sans_piece' | 'equipe' | 'versement_ecrit' | 'pas_a_vous' | 'sans_qui';
/** `reprisDe` : la réservation restée en route (jamais écrite) que la même
    personne reprend, sur la même pièce, pour son nouveau versement.
    `enCours` : la référence est réservée pour un versement pas encore écrit
    sur sa pièce ; l'écran ne dit pas « déjà encaissée ». */
export type VerdictDuServeur =
  | { ok: true; deja: boolean; ref: string; reprisDe?: string }
  | { ok: false; raison: RaisonDuRefus; pieceId?: string; versementId?: string; enCours?: boolean; parUnCredit?: true };

const RAISONS: readonly RaisonDuRefus[] = ['prise', 'collecte', 'illisible', 'sans_versement', 'sans_piece', 'equipe', 'versement_ecrit', 'pas_a_vous', 'sans_qui'];
/** Les porteurs d'un crédit (0299) : une échéance, une carte cadeau, un avoir versé. */
const PORTEURS_D_UN_CREDIT = ['contrat', 'carte', 'depot'];

/** La réponse de `reserve_la_reference_mtn` / `libere_la_reference_mtn`,
    lue sans confiance : un objet illisible est un refus « illisible ». */
export function verdictDuServeur(data: unknown): VerdictDuServeur {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (d.ok === true) {
    return { ok: true, deja: d.deja === true, ref: String(d.ref ?? ''), ...(typeof d.reprisDe === 'string' && d.reprisDe ? { reprisDe: d.reprisDe } : {}) };
  }
  const raison = RAISONS.includes(d.raison as RaisonDuRefus) ? (d.raison as RaisonDuRefus) : 'illisible';
  return {
    ok: false, raison,
    ...(typeof d.pieceId === 'string' && d.pieceId ? { pieceId: d.pieceId } : {}),
    ...(typeof d.versementId === 'string' && d.versementId ? { versementId: d.versementId } : {}),
    ...(raison === 'prise' && d.enCours === true ? { enCours: true } : {}),
    /* m4 (contre-relecture de la vague C) : sous 0299, un crédit (son porteur)
       peut tenir la référence ; la pièce ne la libère pas d'ici. */
    ...(raison === 'prise' && !d.pieceId && PORTEURS_D_UN_CREDIT.includes(String(d.porteur ?? '')) ? { parUnCredit: true as const } : {}),
  };
}

/** CE QUE L'ÉCRAN DIT D'UN REFUS, en clair. `nomDeLaPiece` nomme la pièce
    qui porte déjà la référence (son numéro), quand l'écran la connaît.
    `enCours` : réservée pour un encaissement jamais écrit (pas « encaissée »).
    `parUnCredit` : un crédit la tient (0299) ; on ne dit pas « libérez-la ». */
export function ditLeRefus(raison: RaisonDuRefus | 'hors-ligne' | 'serveur' | 'absente', nomDeLaPiece?: string, o: { enCours?: boolean; parUnCredit?: boolean } = {}): string {
  const sur = nomDeLaPiece ? ` (${nomDeLaPiece})` : '';
  if (raison === 'prise' && o.parUnCredit) {
    return o.enCours
      ? 'Cette référence MTN est gardée pour une échéance, une carte cadeau ou un avoir pas encore inscrit : elle ne se libère pas d’ici. Vérifiez-la ; sinon, écrivez un mot : la ligne se pointera ce soir.'
      : 'Cette référence MTN est déjà encaissée (une échéance, une carte cadeau ou un avoir) : un même envoi ne s’encaisse pas deux fois.';
  }
  switch (raison) {
    case 'prise': return o.enCours
      ? `Cette référence MTN est réservée pour un encaissement pas encore écrit${sur}. Si c’est le vôtre et qu’il a échoué, libérez-la ; sinon, écrivez un mot : la ligne se pointera ce soir.`
      : `Cette référence MTN est déjà encaissée${sur} : un même envoi ne s’encaisse pas deux fois.`;
    case 'collecte': return `Cette référence MTN est celle d’un règlement par MTN déjà posé${sur} : il ne se note pas une seconde fois.`;
    case 'illisible': return 'Cette référence ne ressemble pas à une référence MTN : six lettres ou chiffres au moins, dont un chiffre. Sans elle, écrivez un mot (le nom de l’expéditrice).';
    case 'hors-ligne': return 'Hors ligne, la référence ne peut pas être vérifiée : écrivez un mot (le nom de l’expéditrice) ; la ligne se pointera ce soir.';
    case 'absente': return 'Le serveur ne vérifie pas encore les références MTN : écrivez un mot ; la ligne se pointera ce soir.';
    case 'versement_ecrit': return 'Ce versement est déjà écrit sur sa pièce : sa référence reste prise.';
    case 'pas_a_vous': return 'Cette référence a été réservée par une autre personne : seule elle, ou la direction, peut la libérer.';
    case 'equipe': return 'Seule l’équipe de la Maison peut réserver une référence MTN.';
    case 'sans_versement': case 'sans_piece': return 'La référence n’a pas pu être réservée : le versement n’est pas encore prêt.';
    case 'sans_qui': return 'La référence n’a pas pu être réservée : la déclaration ne dit pas qui a encaissé.';
    default: return 'Le serveur n’a pas pu vérifier la référence : écrivez un mot, ou réessayez.';
  }
}

/** Ce qui manque à l'écran, en une phrase. */
export const ditCeQuiManqueAuMtnNote = (horsLigne: boolean): string => (horsLigne
  ? ditLeRefus('hors-ligne')
  : 'Notez la référence MTN de l’envoi (lue sur la capture, ou tapée) ; sans elle, un mot : le nom de l’expéditrice.');
