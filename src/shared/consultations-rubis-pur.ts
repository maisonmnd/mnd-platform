/* LE CARNET DES CONSULTATIONS — 18 décembre 2026 (Rubis, lot 2c).

   Jusqu'ici, une consultation ne vivait que sur le poste qui la menait : son
   état (le brouillon) et ce qu'elle avait écrit (son devis, son bilan, sa
   séance) dans le navigateur. Un second poste ne la voyait pas, et créait un
   second devis ; la consultation suivante repartait de rien.

   La table `consultations_rubis` (0302, personnel seul) garde UNE LIGNE PAR
   TÊTE ET PAR JOUR (`idDeLaConsultation`) : l'état, ce qui a été écrit, qui
   l'a menée, quand. Trois usages :
     · LA REPRISE SUR UN AUTRE POSTE : choisir la tête reprend sa
       consultation du jour (`repriseDuJour`) et ce qu'elle a écrit : la
       consultation reprise retouche le même devis, jamais un second ;
     · LE PRÉREMPLISSAGE : ce qui ne change pas d'une venue à l'autre (qui
       lave, la nature du cuir chevelu, la texture, le volume, la nuit, ses
       produits, ses sensibilités…) revient de sa dernière réponse, sous
       l'étiquette « Sa fiche » de la maquette (`ceQueSaFicheSait`). Ce qui se
       décide ce jour-là (longueur voulue, budget, rythme choisi, la reprise),
       ce qui se mesure (les jauges, la mèche témoin), ce qui date (le
       dernier détox) et ce qu'un projet a changé (« déjà eu des locks »)
       ne revient jamais ;
     · L'HISTORIQUE : sa dernière consultation, dite dans sa carte
       (`derniereConsultationDite`).

   Module PUR : ni Supabase, ni DOM, ni horloge (le jour se donne). */

export const TABLE_DES_CONSULTATIONS = 'consultations_rubis';

import type { PropositionsArchivees } from './rubis-effets-pur';

/** Ce que la consultation a écrit pour cette tête, ce jour. */
export type EcritDeLaConsultation = {
  signature?: string; clientId?: string; devisId?: string; devisNumero?: string; devisRemis?: boolean;
  bilanId?: string; bilanNumero?: string; note?: string; rdvId?: string; code?: string; whatsapp?: string;
  ficheCreee?: boolean; seanceProposee?: boolean;
  /** LES PROPOSITIONS EN PDF (24 décembre 2026) : les propositions telles que l'écran les a montrées,
      pour que la fiche cliente ouvre chacune au papier de la Maison, sans le moteur. */
  propositions?: PropositionsArchivees;
};

/** Une consultation de Rubis : une tête, un jour. */
export type ConsultationRubis = {
  id: string;
  branchId: string;
  clientId: string;
  /** AAAA-MM-JJ, le jour de Cotonou */
  jour: string;
  /** l'état de l'écran (le brouillon de Rubis), tel quel */
  etat: Record<string, unknown>;
  ecrit?: EcritDeLaConsultation;
  /** le nom du bilan choisi, pour l'historique */
  bilanNom?: string;
  par?: string;
  /** le poste qui l'a écrite en dernier : un poste ne reprend pas son propre écho */
  poste?: string;
  commenceeLe: string;
  majLe: string;
};

/** Une ligne par tête et par jour : deux postes écrivent la même. */
export const idDeLaConsultation = (clientId: string, jour: string): string =>
  `cr-${clientId}-${jour}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 160);

/** CE QUI NE CHANGE PAS D'UNE VENUE À L'AUTRE : seules ces réponses
    reviennent d'une consultation passée. Tout le reste se redemande. */
export const REPONSES_QUI_RESTENT: readonly string[] = [
  'lavage_qui', 'lavage_sait', 'lavage_rythme',
  'hydra_chez_elle',
  'cuir_nature',
  'f1_texture', 'f1_volume',
  'f2_exposition', 'f2_nuit', 'f2_produits', 'f2_sensibilites',
];

const vide = (v: unknown): boolean => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** Les consultations passées d'une tête (avant ce jour), la plus récente d'abord. */
export function sesConsultationsPassees(lignes: readonly ConsultationRubis[], clientId: string, aujourdhui: string): ConsultationRubis[] {
  return lignes
    .filter((c) => c && c.clientId === clientId && typeof c.jour === 'string' && c.jour < aujourdhui)
    .sort((a, b) => b.jour.localeCompare(a.jour) || String(b.majLe ?? '').localeCompare(String(a.majLe ?? '')));
}

/** CE QUE SA FICHE SAIT : pour chaque réponse qui reste, la plus récente
    donnée lors d'une consultation passée. */
export function ceQueSaFicheSait(lignes: readonly ConsultationRubis[], clientId: string, aujourdhui: string): Record<string, unknown> {
  const sait: Record<string, unknown> = {};
  for (const c of sesConsultationsPassees(lignes, clientId, aujourdhui)) {
    const rep = (c.etat?.rep ?? {}) as Record<string, unknown>;
    for (const k of REPONSES_QUI_RESTENT) {
      if (k in sait || vide(rep[k])) continue;
      sait[k] = Array.isArray(rep[k]) ? [...(rep[k] as unknown[])] : rep[k];
    }
  }
  return sait;
}

/** SA CONSULTATION DU JOUR, à reprendre sur ce poste, ou `null`. */
export function repriseDuJour(lignes: readonly ConsultationRubis[], clientId: string, jour: string): ConsultationRubis | null {
  const id = idDeLaConsultation(clientId, jour);
  return lignes.find((c) => c && c.id === id && c.clientId === clientId) ?? null;
}

/** CE QUI NE VA PAS DANS LA LIGNE : les brouillons des AUTRES têtes (gardés
    sur ce poste), la recherche tapée (un autre nom, parfois), l'onglet, et le
    nom et le numéro tapés pour une nouvelle venue (ils sont sur sa fiche). */
export function etatPourLaLigne(etat: Record<string, unknown>): Record<string, unknown> {
  const { brouillons: _b, recherche: _r, onglet: _o, nomN: _n, telN: _t, ...garde } = etat ?? {};
  return garde;
}

/** L'ÉTAT REPRIS : celui de la ligne, sur la tête de la ligne ; ce poste garde
    ses brouillons (sans celui de cette tête), sa recherche et son onglet. */
export function etatRepris(local: Record<string, unknown>, ligne: ConsultationRubis): Record<string, unknown> {
  const brouillons = { ...((local.brouillons ?? {}) as Record<string, unknown>) };
  delete brouillons[ligne.clientId];
  return {
    ...etatPourLaLigne(ligne.etat ?? {}),
    client: ligne.clientId,
    jour: ligne.jour,
    brouillons,
    recherche: local.recherche ?? '',
    onglet: local.onglet ?? 0,
  };
}

/** Ce que l'écran dit en reprenant : court. `minutes` : l'heure du salon où
    elle a commencé, en minutes depuis minuit. */
export function repriseDite(ligne: ConsultationRubis, monPoste: string, minutes: number): string {
  const h = Number.isFinite(minutes) && minutes >= 0 ? `${Math.floor(minutes / 60)} h ${String(Math.floor(minutes % 60)).padStart(2, '0')}` : '';
  const ailleurs = !!ligne.poste && ligne.poste !== monPoste;
  return `Consultation reprise${h ? ` : commencée à ${h}` : ''}${ailleurs ? ' sur un autre poste' : ''}.`;
}

/** Faut-il reprendre l'état d'un autre poste ? Oui si ce poste n'en est pas
    au même point de CETTE tête : une autre tête à l'écran, ou moins avancé
    (un temps plus tôt, ou moins de réponses au même temps). */
export function etatAReprendre(local: Record<string, unknown>, ligne: ConsultationRubis | null): boolean {
  if (!ligne || !ligne.etat) return false;
  if (String(local.client ?? '') !== ligne.clientId) return true;
  const tl = Number(local.temps ?? 0); const tr = Number(ligne.etat.temps ?? 0);
  if (tr !== tl) return tr > tl;
  const nl = Object.keys((local.rep ?? {}) as object).length; const nr = Object.keys((ligne.etat.rep ?? {}) as object).length;
  return nr > nl;
}

/** Ce qui a été écrit, réuni : le poste ne perd rien de ce qu'il sait, la
    ligne lui apprend ce qu'un autre poste a écrit (son devis d'abord). */
export const ecritsReunis = (local: EcritDeLaConsultation | undefined, ligne: EcritDeLaConsultation | undefined): EcritDeLaConsultation | undefined => {
  if (!local && !ligne) return undefined;
  const r: EcritDeLaConsultation = { ...(ligne ?? {}) };
  for (const [k, v] of Object.entries(local ?? {})) if (!vide(v)) (r as Record<string, unknown>)[k] = v;
  return r;
};

/** LA LIGNE À ÉCRIRE : la même tête, le même jour ; `commenceeLe` ne bouge
    plus une fois posé. `null` sans fiche (une nouvelle venue avant sa
    fiche ne s'écrit pas : elle n'a pas encore d'identifiant). */
export function ligneDeLaConsultation(avant: ConsultationRubis | null | undefined, o: {
  branchId: string; clientId: string; jour: string; etat: Record<string, unknown>;
  ecrit?: EcritDeLaConsultation; bilanNom?: string; par?: string; poste?: string; quand: string;
}): ConsultationRubis | null {
  if (!o.clientId || !o.branchId || !/^\d{4}-\d{2}-\d{2}$/.test(o.jour)) return null;
  const id = idDeLaConsultation(o.clientId, o.jour);
  return {
    id, branchId: o.branchId, clientId: o.clientId, jour: o.jour,
    etat: etatPourLaLigne(o.etat),
    ...(o.ecrit && Object.keys(o.ecrit).length ? { ecrit: o.ecrit } : avant?.ecrit ? { ecrit: avant.ecrit } : {}),
    ...(o.bilanNom ? { bilanNom: o.bilanNom } : avant?.bilanNom ? { bilanNom: avant.bilanNom } : {}),
    ...(o.par ? { par: o.par } : avant?.par ? { par: avant.par } : {}),
    ...(o.poste ? { poste: o.poste } : {}),
    commenceeLe: avant?.id === id && avant.commenceeLe ? avant.commenceeLe : o.quand,
    majLe: o.quand,
  };
}

/** Les clés rangées : la base (jsonb) ne garde pas l'ordre des clés. */
const range = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(range);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => [k, range(o[k])]));
  }
  return v;
};

/** Ce qui compte pour l'écrire : l'état sans ce qui ne bouge qu'à l'écran. */
export function empreinteDeLaConsultation(c: Pick<ConsultationRubis, 'etat' | 'ecrit' | 'bilanNom'>): string {
  return JSON.stringify(range([etatPourLaLigne((c.etat ?? {}) as Record<string, unknown>), c.ecrit ?? null, c.bilanNom ?? null]));
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** SA DERNIÈRE CONSULTATION, en une ligne courte : « 12 novembre 2026 ·
    Suivi · devis MND-D-0042 ». Vide s'il n'y en a pas. */
export function derniereConsultationDite(lignes: readonly ConsultationRubis[], clientId: string, aujourdhui: string): string {
  const passees = sesConsultationsPassees(lignes, clientId, aujourdhui);
  const d = passees[0];
  if (!d) return '';
  const jour = `${+d.jour.slice(8, 10)} ${MOIS[+d.jour.slice(5, 7) - 1] ?? ''} ${d.jour.slice(0, 4)}`;
  const autres = passees.length > 1 ? ` (${passees.length} en tout)` : '';
  return [jour + autres, d.bilanNom ?? '', d.ecrit?.devisNumero ? `devis ${d.ecrit.devisNumero}` : ''].filter(Boolean).join(' · ');
}

/* ── L'ARCHIVE : RETROUVER ET ROUVRIR — 23 décembre 2026 ─────────────────
   « À chaque fois que je finis une consultation, pouvoir la retrouver en
   archive […] la modifier ou réajuster depuis le formulaire » (Yéman).
   Jusqu'ici l'écran ne rouvrait que la consultation DU JOUR ; la veille, il
   n'en restait qu'une ligne dans la carte et le préremplissage.
     · LA FICHE CLIENTE liste ses consultations (`sesConsultations`,
       `consultationDite`), chacune avec « Rouvrir » ;
     · ROUVRIR charge l'état de ce jour-là dans l'écran, qui travaille alors
       sur CE jour (`jourDeLaConsultation`) : la même ligne du carnet, le
       même devis (jamais un second), le bilan daté du jour d'origine ; la
       ligne garde son jour et note la retouche (`majLe`). Le devis, lui,
       porte la date du jour où il s'écrit ;
     · la carte de la cliente, au premier temps, rouvre la dernière d'un
       toucher. */

const jourDit = (iso: string): string => `${+iso.slice(8, 10)} ${MOIS[+iso.slice(5, 7) - 1] ?? ''} ${iso.slice(0, 4)}`;

/** Toutes ses consultations, la plus récente d'abord (celle du jour comprise). */
export function sesConsultations(lignes: readonly ConsultationRubis[], clientId: string): ConsultationRubis[] {
  return lignes
    .filter((c) => c && c.clientId === clientId && typeof c.jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.jour))
    .sort((a, b) => b.jour.localeCompare(a.jour) || String(b.majLe ?? '').localeCompare(String(a.majLe ?? '')));
}

/** Une consultation en une ligne pour la fiche : son jour, puis ce qu'on en
    sait (le bilan, qui l'a menée, le devis, le bilan remis, la retouche). */
export function consultationDite(c: ConsultationRubis, aujourdhui: string): { titre: string; details: string[]; duJour: boolean; terminee: boolean } {
  const duJour = c.jour === aujourdhui;
  const terminee = !!(c.ecrit && (c.ecrit.devisId || c.ecrit.bilanId || c.ecrit.signature));
  const retouche = typeof c.majLe === 'string' && c.majLe.slice(0, 10) > c.jour ? c.majLe.slice(0, 10) : '';
  const details = [
    c.bilanNom ?? '',
    c.par ? `par ${c.par}` : '',
    c.ecrit?.devisNumero ? `devis ${c.ecrit.devisNumero}` : '',
    c.ecrit?.bilanNumero ? `bilan ${c.ecrit.bilanNumero}` : '',
    terminee ? '' : 'en cours, pas terminée',
    retouche ? `retouchée le ${jourDit(retouche)}` : '',
  ].filter(Boolean);
  return { titre: duJour ? `${jourDit(c.jour)} · aujourd’hui` : jourDit(c.jour), details, duJour, terminee };
}

/** Le jour sur lequel l'écran travaille : celui d'une consultation rouverte
    pour la tête assise, sinon ce jour-ci. */
const JOUR_ISO = /^\d{4}-\d{2}-\d{2}$/;
/* LA VEILLE REMISE RESTE LA VEILLE — 24 décembre 2026. Une consultation remise
   le 23 au soir, encore à l'écran après minuit : le brouillon ne portait pas
   son jour, l'écran l'a prise pour celle du 24 et lui a réécrit un devis et un
   bilan (doublons retirés à la main). Désormais le brouillon porte `jour`
   (posé quand la tête s'assoit) ; remis (temps ≥ 3) un jour passé, il reste
   ce jour-là. Un brouillon d'avant cette date n'a pas de `jour` : on lit
   alors les jours déjà écrits pour cette tête (les écrits du poste, les
   lignes du carnet qui portent un écrit) ; s'il n'y en a pas pour ce jour-ci
   et qu'il y en a d'avant, c'est le dernier d'avant. */
export function jourDeLaConsultation(
  rouverte: { clientId: string; jour: string } | null | undefined, client: unknown, aujourdhui: string,
  brouillon?: { jour?: unknown; temps?: unknown } | null, joursEcrits?: readonly string[],
): string {
  if (rouverte && typeof client === 'string' && rouverte.clientId === client && JOUR_ISO.test(rouverte.jour)) return rouverte.jour;
  if (typeof client === 'string' && Number(brouillon?.temps) >= 3) {
    const j = brouillon?.jour;
    if (typeof j === 'string' && JOUR_ISO.test(j)) return j < aujourdhui ? j : aujourdhui;
    if (j == null) {
      const jours = (joursEcrits ?? []).filter((d) => JOUR_ISO.test(d));
      const dAvant = jours.filter((d) => d < aujourdhui).sort().pop();
      if (dAvant && !jours.includes(aujourdhui)) return dAvant;
    }
  }
  return aujourdhui;
}

/** Les jours où cette tête a déjà un écrit : les clés `<tête>|<jour>` du poste, et les lignes du carnet qui portent un écrit. */
export function joursEcritsDe(client: string, cles: readonly string[], lignes: readonly { clientId?: string; jour?: string; ecrit?: unknown }[]): string[] {
  const prefixe = `${client}|`;
  const s = new Set<string>();
  for (const k of cles) if (k.startsWith(prefixe) && JOUR_ISO.test(k.slice(prefixe.length))) s.add(k.slice(prefixe.length));
  for (const l of lignes) if (l && l.clientId === client && typeof l.jour === 'string' && JOUR_ISO.test(l.jour) && l.ecrit && typeof l.ecrit === 'object') s.add(l.jour);
  return [...s].sort();
}

/** Ce que l'écran dit d'une consultation rouverte : court. */
export const rouvertureDite = (jour: string): string => `Consultation du ${jourDit(jour)}, rouverte : ce qu’elle réécrit retouche le même devis.`;
