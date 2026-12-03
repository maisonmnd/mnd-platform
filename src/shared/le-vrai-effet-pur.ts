/* ══ LE VRAI EFFET DES RELANCES — 3 décembre 2026 (audit du Trône, B12) ═══
   « Ce que ça rapporte » comptait « venue gagnée » tout rendez-vous pris
   dans les quatorze jours après un message. Le groupe témoin
   (`groupe-temoin-pur`) dit ce qui serait arrivé sans message : l'écart
   entre les deux groupes est le vrai effet.

   DEUX MESURES, CHACUNE À SA RÈGLE, LA MÊME POUR LES DEUX GROUPES :
     · PERLE, 14 JOURS : le jour où la relance serait partie (noté au
       passage du matin pour les deux groupes, `mnd_groupe_temoin`), puis un
       rendez-vous PRIS (`creeLe`) dans les quatorze jours qui suivent,
       honoré ; l'argent réglé de ces rendez-vous ;
     · LES DIX DU LUNDI, 60 JOURS : le lundi où la liste s'est figée ; pour
       les relancées, ses lignes (pas celles entrées à la place d'une
       témoin) ; pour le témoin, celles qui auraient été des dix ; puis la
       règle de B2 (`retourDuContact`) : pris après, daté dans les soixante
       jours, honoré.

   EN INTENTION DE RELANCER : une relancée compte même si la relance n'est
   jamais partie (une ligne à la main que personne n'a touchée). C'est la
   seule comparaison honnête : compter seulement celles qui l'ont reçue
   choisirait les relancées. L'écran dit à côté combien l'ont vraiment reçue.

   UNE FENÊTRE OUVERTE NE COMPTE PAS ENCORE : tant que ses jours ne sont pas
   passés (ou qu'un rendez-vous pris dedans attend sa date), elle est « en
   cours ». On ne compare que des fenêtres closes.

   TROP TÔT POUR CONCLURE tant que le témoin n'a pas TRENTE fenêtres closes
   (et les relancées autant) : sous trente, une seule venue de plus ou de
   moins y déplace le taux de plus de trois points, et l'écart lu ne dirait
   que le hasard. Au-delà, l'écart des taux porte son intervalle à 95 %
   (Newcombe, par les intervalles de Wilson, juste pour de petits groupes) ;
   il n'est « net » que si l'intervalle ne passe pas par zéro. L'argent par
   cliente porte le sien (Welch), dit à titre indicatif : quelques gros
   tickets le font bouger.

   Pur : `scripts/verifie-le-groupe-temoin.mjs` le prouve. */
import { RELANCES, plusJours } from './gerard-pur';
import { retourDuContact, RETOUR_DANS_LES_JOURS, type ListeDuLundi, type RdvDuRetour } from './les-dix-du-lundi-pur';
import { JOURS_DE_REPONSE } from './previsions-pur';
import type { DocumentDuTemoin } from './groupe-temoin-pur';

/** La fenêtre de Perle : celle de « Ce que ça rapporte ». */
export const FENETRE_DE_PERLE_JOURS = JOURS_DE_REPONSE;
/** La fenêtre des dix : celle de B2. */
export const FENETRE_DES_DIX_JOURS = RETOUR_DANS_LES_JOURS;
/** Le seuil prudent : trente fenêtres closes dans chaque groupe. */
export const FENETRES_POUR_CONCLURE = 30;
/** 95 % de confiance. */
export const Z_95 = 1.96;

/** Un rendez-vous tel que la mesure le lit ; `regleXof` : ce qui a été réglé (pièce ou versements). */
export type RdvDeLaMesure = { id: string; clientId: string; date: string; status: string; creeLe?: string; regleXof: number };
/** Une ligne `envois`, pour savoir si une relance est vraiment partie. */
export type EnvoiDeLaMesure = { type?: string; clientId?: string; genre?: string; statut?: string; deposeLe?: string; quand?: string };

export type GroupeMesure = {
  /** Les fois où une cliente était due (une relance, ou une place dans les dix). */
  dues: number;
  /** Celles dont la fenêtre est close : elles seules se comparent. */
  closes: number;
  enCours: number;
  revenues: number;
  /** revenues ÷ closes ; null sans fenêtre close. */
  taux: number | null;
  francs: number;
  francsParCliente: number | null;
  /** Celles qui ont vraiment reçu une relance (toutes les fois dues) : pour
      les relancées, ce qui est parti ; pour le témoin, ce qui n'aurait pas dû
      partir (un poste resté sur l'ancien code) : visé 0. */
  recues: number;
};
export type EtatDuVraiEffet = 'pas-commence' | 'trop-tot' | 'pas-net' | 'net-positif' | 'net-negatif';
export type EcartMesure = {
  /** En points de pourcentage : relancées moins témoin. */
  points: number; bas: number; haut: number;
  francsParCliente: number; francsBas: number | null; francsHaut: number | null;
};
export type VraiEffet = { relancees: GroupeMesure; temoin: GroupeMesure; ecart: EcartMesure | null; etat: EtatDuVraiEffet; manque: number; dit: string };

/* ── LES INTERVALLES ─────────────────────────────────────────────────── */

/** L'intervalle de Wilson d'une proportion x / n. */
export function wilson(x: number, n: number, z = Z_95): [number, number] {
  if (n <= 0) return [0, 1];
  const p = x / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const demi = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, centre - demi), Math.min(1, centre + demi)];
}

/** L'ÉCART DE DEUX PROPORTIONS et son intervalle (Newcombe, méthode 10). */
export function ecartDesTaux(x1: number, n1: number, x2: number, n2: number, z = Z_95): { d: number; bas: number; haut: number } {
  const p1 = n1 > 0 ? x1 / n1 : 0;
  const p2 = n2 > 0 ? x2 / n2 : 0;
  const [l1, u1] = wilson(x1, n1, z);
  const [l2, u2] = wilson(x2, n2, z);
  const d = p1 - p2;
  return { d, bas: d - Math.sqrt((p1 - l1) ** 2 + (u2 - p2) ** 2), haut: d + Math.sqrt((u1 - p1) ** 2 + (p2 - l2) ** 2) };
}

/** L'ÉCART DE DEUX MOYENNES et son intervalle (Welch) ; null sous deux valeurs de chaque côté. */
export function ecartDesMoyennes(a: readonly number[], b: readonly number[], z = Z_95): { d: number; bas: number; haut: number } | null {
  if (a.length < 2 || b.length < 2) return null;
  const moy = (x: readonly number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const vari = (x: readonly number[], m: number) => x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1);
  const ma = moy(a); const mb = moy(b);
  const se = Math.sqrt(vari(a, ma) / a.length + vari(b, mb) / b.length);
  const d = ma - mb;
  return { d, bas: d - z * se, haut: d + z * se };
}

/* ── UNE FOIS DUE, SON ISSUE ─────────────────────────────────────────── */

type Issue = { close: boolean; revenue: boolean; francs: number; recue: boolean };

const debutDuJour = (jour: string): number => Date.parse(`${jour}T00:00:00+01:00`);
const finDuJour = (jour: string): number => Date.parse(`${jour}T23:59:59.999+01:00`);
const PARTIES = new Set(['envoyé', 'remis', 'lu', 'à-la-main']);

/** PERLE : un rendez-vous pris dans les quatorze jours, honoré. Close quand
    la fenêtre est passée et qu'aucun rendez-vous pris dedans n'attend sa date. */
function issueDePerle(le: string, rdvs: readonly RdvDeLaMesure[], envois: readonly EnvoiDeLaMesure[], aujourdhui: string): Issue {
  const dernierJour = plusJours(le, FENETRE_DE_PERLE_JOURS);
  const de = debutDuJour(le); const a = finDuJour(dernierJour);
  const dedans = (iso: string | undefined) => { const t = Date.parse(iso ?? ''); return Number.isFinite(t) && t >= de && t <= a; };
  const pris = rdvs.filter((r) => dedans(r.creeLe) && r.status !== 'annulé');
  const honores = pris.filter((r) => r.status === 'honoré');
  const attend = pris.some((r) => r.status !== 'honoré' && r.date.slice(0, 10) >= aujourdhui);
  const recue = envois.some((e) => e.type === 'gerard' && RELANCES.includes(String(e.genre ?? '') as (typeof RELANCES)[number])
    && PARTIES.has(String(e.statut ?? '')) && dedans(e.deposeLe ?? e.quand));
  return { close: aujourdhui > dernierJour && !attend, revenue: honores.length > 0, francs: honores.reduce((s, r) => s + Math.max(0, r.regleXof), 0), recue };
}

/** LES DIX : la règle de B2, du moment où la liste s'est figée. */
function issueDesDix(figeeLe: string, rdvs: readonly RdvDeLaMesure[], aujourdhui: string): Issue {
  const dernierJour = plusJours(figeeLe.slice(0, 10), FENETRE_DES_DIX_JOURS);
  const r = retourDuContact({ contactLe: figeeLe, rdvs: rdvs.map((x): RdvDuRetour => ({ id: x.id, clientId: x.clientId, date: x.date, status: x.status, creeLe: x.creeLe, encaisseXof: x.regleXof })), aujourdhui });
  return { close: aujourdhui > dernierJour, revenue: r?.etat === 'revenue', francs: r?.etat === 'revenue' ? r.encaisseXof : 0, recue: false };
}

/* ── LES DEUX GROUPES, L'ÉCART, LE VERDICT ───────────────────────────── */

const arrondi = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

function groupe(issues: readonly Issue[]): GroupeMesure & { francsDesCloses: number[] } {
  const closes = issues.filter((i) => i.close);
  const revenues = closes.filter((i) => i.revenue).length;
  const francs = closes.reduce((s, i) => s + i.francs, 0);
  return {
    dues: issues.length, closes: closes.length, enCours: issues.length - closes.length, revenues,
    taux: closes.length ? revenues / closes.length : null,
    francs, francsParCliente: closes.length ? Math.round(francs / closes.length) : null,
    recues: issues.filter((i) => i.recue).length,
    francsDesCloses: closes.map((i) => i.francs),
  };
}

const pointsDits = (x: number): string => { const n = Math.round(x); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} point${Math.abs(n) > 1 ? 's' : ''}`; };

/** LE VERDICT, en une phrase de forme fixe. */
export function phraseDuVraiEffet(v: Pick<VraiEffet, 'etat' | 'ecart' | 'manque' | 'temoin'>): string {
  switch (v.etat) {
    case 'pas-commence': return 'Rien à comparer encore : le groupe témoin commence au premier passage de Perle après la mise en ligne.';
    case 'trop-tot': return `Trop tôt pour conclure : ${v.temoin.closes} cliente${v.temoin.closes > 1 ? 's' : ''} témoin sur les ${FENETRES_POUR_CONCLURE} qu’il faut, fenêtres closes.`;
    case 'pas-net': return `Pas d’écart net : ${pointsDits(v.ecart!.points)}, entre ${pointsDits(v.ecart!.bas)} et ${pointsDits(v.ecart!.haut)}.`;
    case 'net-positif': return `Les relances font revenir : ${pointsDits(v.ecart!.points)} (entre ${pointsDits(v.ecart!.bas)} et ${pointsDits(v.ecart!.haut)}).`;
    case 'net-negatif': return `Les relances font moins revenir que le silence : ${pointsDits(v.ecart!.points)} (entre ${pointsDits(v.ecart!.bas)} et ${pointsDits(v.ecart!.haut)}).`;
  }
}

function compare(relancees: Issue[], temoin: Issue[]): VraiEffet {
  const r = groupe(relancees);
  const t = groupe(temoin);
  const { francsDesCloses: fr, ...gr } = r;
  const { francsDesCloses: ft, ...gt } = t;
  let etat: EtatDuVraiEffet;
  let ecart: EcartMesure | null = null;
  if (gr.dues + gt.dues === 0) etat = 'pas-commence';
  else if (gt.closes < FENETRES_POUR_CONCLURE || gr.closes < FENETRES_POUR_CONCLURE) etat = 'trop-tot';
  else {
    const e = ecartDesTaux(gr.revenues, gr.closes, gt.revenues, gt.closes);
    const m = ecartDesMoyennes(fr, ft);
    ecart = {
      points: arrondi(e.d * 100), bas: arrondi(e.bas * 100), haut: arrondi(e.haut * 100),
      francsParCliente: Math.round((gr.francsParCliente ?? 0) - (gt.francsParCliente ?? 0)),
      francsBas: m ? Math.round(m.bas) : null, francsHaut: m ? Math.round(m.haut) : null,
    };
    etat = e.bas > 0 ? 'net-positif' : e.haut < 0 ? 'net-negatif' : 'pas-net';
  }
  const manque = Math.max(0, FENETRES_POUR_CONCLURE - gt.closes);
  const v = { relancees: gr, temoin: gt, ecart, etat, manque, dit: '' };
  return { ...v, dit: phraseDuVraiEffet(v) };
}

/** PERLE, 14 JOURS : les clientes dues notées au passage du matin, une
    branche ; `exclues` : les fiches d'essai, jamais mesurées. */
export function vraiEffetDePerle(o: {
  doc: DocumentDuTemoin; branchId: string; rdvs: readonly RdvDeLaMesure[]; envois: readonly EnvoiDeLaMesure[]; aujourdhui: string; exclues?: ReadonlySet<string>;
}): VraiEffet & { depuis: string | null; joursNotes: number } {
  const b = o.doc.branches[o.branchId];
  const rdvsDe = parCliente(o.rdvs);
  const envoisDe = new Map<string, EnvoiDeLaMesure[]>();
  for (const e of o.envois) if (e.clientId) { const l = envoisDe.get(e.clientId); if (l) l.push(e); else envoisDe.set(e.clientId, [e]); }
  const relancees: Issue[] = [];
  const temoin: Issue[] = [];
  for (const e of b?.eligibles ?? []) {
    if (o.exclues?.has(e.c)) continue;
    const i = issueDePerle(e.le, rdvsDe.get(e.c) ?? [], envoisDe.get(e.c) ?? [], o.aujourdhui);
    (e.t ? temoin : relancees).push(i);
  }
  return { ...compare(relancees, temoin), depuis: o.doc.depuis ?? null, joursNotes: b?.jours.length ?? 0 };
}

/** LES DIX DU LUNDI, 60 JOURS : les listes figées sous le tirage, une branche. */
export function vraiEffetDesDix(o: {
  listes: readonly ListeDuLundi[]; branchId: string; rdvs: readonly RdvDeLaMesure[]; aujourdhui: string; exclues?: ReadonlySet<string>;
}): VraiEffet & { listes: number } {
  const rdvsDe = parCliente(o.rdvs);
  const relancees: Issue[] = [];
  const temoin: Issue[] = [];
  let listes = 0;
  for (const l of o.listes) {
    if (l.branchId !== o.branchId || !l.avecTemoin || !l.figeeLe) continue;
    listes += 1;
    for (const x of l.lignes) {
      if (x.remplacante || o.exclues?.has(x.clientId)) continue;
      const i = issueDesDix(l.figeeLe, rdvsDe.get(x.clientId) ?? [], o.aujourdhui);
      relancees.push({ ...i, recue: x.geste?.quoi === 'envoye' });
    }
    for (const x of l.temoins ?? []) {
      if (o.exclues?.has(x.clientId)) continue;
      temoin.push(issueDesDix(l.figeeLe, rdvsDe.get(x.clientId) ?? [], o.aujourdhui));
    }
  }
  return { ...compare(relancees, temoin), listes };
}

function parCliente(rdvs: readonly RdvDeLaMesure[]): Map<string, RdvDeLaMesure[]> {
  const m = new Map<string, RdvDeLaMesure[]>();
  for (const r of rdvs) { const l = m.get(r.clientId); if (l) l.push(r); else m.set(r.clientId, [r]); }
  return m;
}
