/* LE FILET : LE REMETTRE À SON HEURE — 3 décembre 2026 (carte D-7 de « La
   dernière minute », validée par Yéman).

   Un rendez-vous d'aujourd'hui ou de demain laissé sans place plus de dix
   minutes prévient la direction (migration 0284, `guette_les_rendez_vous_en_danger`).
   La notification mène au Calendrier : dans « À reprogrammer », « Le
   remettre à son heure » le rétablit d'un toucher, À SA PLACE D'ORIGINE —
   sa date, son heure, son maître —, confirmé, s'il tient encore.

   LE CHEMIN DU COMPTOIR, PAS LE VERROU EN LIGNE. Le verrou de la reprise
   (`reprend_si_libre`, 0239 puis 0242) n'est ouvert qu'au service : le
   Trône ne l'appelle pas. Le geste suit donc la règle de pose du comptoir
   (audit A5, `jugeLaPlace`), puis relit la base (`creneaux_occupes`) avant
   d'écrire, comme le glisser du Calendrier. Une place qui ne tient plus se
   dit en une phrase ; « Remettre quand même » reste possible, sauf avant
   l'ouverture ou avant 08:30.

   CE MODULE EST PUR : ni magasin, ni réseau, ni React. */
import { estAReprogrammer, sansLeReport } from '../../../../shared/a-reprogrammer-pur';
import { jugeLaPlace, type Occupant, type Plage, type VerdictDeLaPlace } from '../../../../shared/la-regle-de-pose-pur';
import type { FenetreDuJour } from '../../../../shared/agenda-pur';

/** Le filet signale après dix minutes sans place (le même seuil que 0284). */
export const FILET_APRES_MIN = 10;

/** Le jour à Cotonou (UTC+1, sans heure d'été), AAAA-MM-JJ. */
export const jourDeCotonou = (ms: number): string => new Date(ms + 3_600_000).toISOString().slice(0, 10);
/** Les minutes depuis minuit à Cotonou. */
export const minuteDeCotonou = (ms: number): number => {
  const d = new Date(ms + 3_600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const lendemain = (iso: string): string => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const minutesDe = (hhmm: string): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN;
};

/** Ce que le filet lit d'un rendez-vous. */
export type RdvDuFilet = {
  id: string;
  status?: string;
  aReprogrammerDepuis?: string;
  date: string;
  time?: string;
  master?: string;
};

/** PEUT-IL REVENIR À SON HEURE ? À reprogrammer, aujourd'hui ou demain à
    Cotonou, et son heure n'a pas commencé. */
export function peutRevenirASonHeure(a: RdvDuFilet, maintenantMs: number): boolean {
  if (!estAReprogrammer(a)) return false;
  const debut = minutesDe(String(a.time ?? ''));
  if (!Number.isFinite(debut)) return false;
  const aujourdhui = jourDeCotonou(maintenantMs);
  if (a.date === lendemain(aujourdhui)) return true;
  return a.date === aujourdhui && debut > minuteDeCotonou(maintenantMs);
}

/** LE JUGE, À LA PLACE D'ORIGINE : sa date, son heure et son maître, jamais
    une autre. `occupes` : la journée sans lui (il est « annulé », il n'y
    figure déjà pas). */
export function laPlaceDOrigine(a: RdvDuFilet, o: {
  durationMin: number;
  ouverture: FenetreDuJour;
  occupes: readonly Occupant[];
  bloques: readonly Plage[];
  sieges: number;
  lourde?: boolean;
  /** La grâce de la fermeture de ce jour (`depassementDeLaFermeture`). Absente : 0. */
  depassementMin?: number;
}): { iso: string; heure: string; maitre: string; verdict: VerdictDeLaPlace } {
  const heure = String(a.time ?? '');
  const maitre = String(a.master ?? '');
  return {
    iso: a.date, heure, maitre,
    verdict: jugeLaPlace({ heure, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre, lourde: o.lourde, depassementMin: o.depassementMin }),
  };
}

/** L'ÉCRITURE : confirmé, à sa date, son heure et son maître d'origine ; les
    marques du report et de l'annulation tombent ; la reprise se note comme
    celle du comptoir (`reprogrammePar: 'trone'`), et le filet la signe. */
export function remiseASonHeure<T extends RdvDuFilet>(a: T, maintenantIso: string): T {
  const copie = { ...sansLeReport(a as T & Record<string, unknown>) } as Record<string, unknown>;
  delete copie.annuleeLe;
  delete copie.annuleePar;
  return {
    ...copie,
    status: 'confirmé',
    date: a.date,
    time: a.time,
    master: a.master,
    reprogrammeLe: maintenantIso,
    reprogrammePar: 'trone',
    reprogrammeDe: { date: a.date, time: a.time },
    remisASonHeureLe: maintenantIso,
  } as unknown as T;
}

/** La phrase du geste fait. */
export const ditLaRemise = (jourCourt: string, heure: string): string =>
  `Remis à son heure : ${jourCourt} · ${heure}, confirmé.`;
/** La phrase d'une place qui ne tient plus, avec l'issue. */
export const ditLaPlacePrise = (raison: string): string =>
  `${raison} Il reste à reprogrammer : reposez une date, ou remettez-le quand même.`;
/** La phrase d'une heure passée. */
export const HEURE_PASSEE = 'Son heure est passée : reposez une date.';
