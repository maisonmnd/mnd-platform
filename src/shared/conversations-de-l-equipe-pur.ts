/* ══ L'ÉQUIPE À PART DES CLIENTES DANS LES CONVERSATIONS, LE PUR · 9 décembre 2026 ══
   « Dans Conversations, les communications avec l'équipe doivent être
   séparées de celles avec les clientes. Faire une distinction claire pour
   recevoir les notifications. » (Yéman, 9 décembre 2026.)

   CE QU'IL Y AVAIT. La base range chaque message WhatsApp dans son tiroir
   (0102 : équipe d'abord, puis prestataires, sinon clientes), et les tiroirs
   réservés ne s'ouvrent qu'à la direction. Mais l'écran Conversations de
   Perle ne montrait QUE le tiroir des clientes : les 150 messages que les
   huit personnes de l'équipe ont écrits à la Maison en soixante jours n'y
   paraissaient pas, aucun compte ne les disait, et l'alerte du téléphone
   les annonçait sans nom (« Un message WhatsApp réservé à la direction »),
   vers l'ancien écran.

   CE QUE CE FICHIER JUGE, et rien d'autre :
   · quels fils l'écran montre (`filsVus`) : les clientes à tout le monde,
     les tiroirs réservés à la direction seule ; un fil privé reste replié
     sauf quand un lien le désigne ;
   · le PARTAGE des boîtes en deux listes (`partageLesBoites`) : les
     clientes d'un côté, l'équipe et les prestataires de l'autre, jamais
     mêlés dans une même rangée ;
   · le RANGEMENT de la liste de l'équipe (`rangeLEquipe`) : ses reçus en
     tête, puis l'équipe, puis les prestataires et fournisseurs, chaque
     groupe du plus récent au plus ancien ;
   · ses REÇUS (`recusDeLEquipe`) : la même règle que les clientes
     (recus-pur), mais rien d'avant ce jour, sinon deux mois de messages
     jamais ouverts dans cet écran remonteraient d'un coup le premier matin ;
   · les MOTS : l'étiquette d'une ligne (« Équipe », « Prestataire »), le
     sous-titre de la conversation, le titre de la rangée des reçus, le mot
     de la pastille de la barre, et celui de la sonnette (« Équipe · Awa vous
     écrit. »).

   Ce fichier ne touche ni au juge « attend une réponse », ni à la sonnette
   elle-même (une seule dans la Maison), ni aux droits : la base les tient.

   Pur : `scripts/verifie-les-conversations-de-l-equipe.mjs` le prouve (et `--prouve`). */

import { estReserve, TIROIR_DIT, type Tiroir } from './conversations';
import type { Boite } from './boite-unique-pur';
import { recusDesBoites, type ConversationsLues, type Recu } from './recus-pur';

/* ── LES FILS QUE L'ÉCRAN MONTRE ─────────────────────────────────────────── */

type FilVu = { tiroir: Tiroir; numero: string; prive?: boolean };

/** Les clientes à tout le monde ; l'équipe et les prestataires à la
    direction seule (la base les lui réserve déjà : ici on ne fait que ne pas
    les cacher). Un fil privé reste replié, sauf celui qu'un lien désigne. */
export function filsVus<F extends FilVu>(fils: readonly F[], o: { direction: boolean; nDemande?: string }): F[] {
  return fils.filter((f) => (f.tiroir === 'clientes' || o.direction) && (!f.prive || (!!o.nDemande && f.numero === o.nDemande)));
}

/* ── LE PARTAGE ──────────────────────────────────────────────────────────── */

/** Une boîte de l'équipe ou d'un prestataire : jamais dans la liste des clientes. */
export const estDeLEquipe = (b: Pick<Boite, 'tiroir'>): boolean => estReserve(b.tiroir);

/** Deux listes, dans l'ordre reçu : les clientes, puis l'équipe et les prestataires. */
export function partageLesBoites<B extends Pick<Boite, 'tiroir'>>(boites: readonly B[]): { clientes: B[]; equipe: B[] } {
  const clientes: B[] = [];
  const equipe: B[] = [];
  for (const b of boites) (estDeLEquipe(b) ? equipe : clientes).push(b);
  return { clientes, equipe };
}

/* ── SES REÇUS ───────────────────────────────────────────────────────────── */

/** Minuit à Cotonou, le 9 décembre 2026 : rien d'avant ne se reçoit pour l'équipe. */
export const DEBUT_DES_RECUS_DE_L_EQUIPE = '2026-12-09T00:00:00+01:00';
const DEBUT_MS = Date.parse(DEBUT_DES_RECUS_DE_L_EQUIPE);
const ms = (iso: string | undefined): number => (iso ? Date.parse(iso) : NaN);

type BoiteRecevable = Parameters<typeof recusDesBoites>[0][number];

/** Les boîtes de l'équipe reçues (recus-pur), sans celles d'avant ce jour ; la plus récente en tête. */
export function recusDeLEquipe(boites: readonly BoiteRecevable[], lues: Readonly<ConversationsLues> | null | undefined): Recu[] {
  return recusDesBoites(boites, lues).filter((r) => ms(r.quand) >= DEBUT_MS);
}

/* ── LE RANGEMENT DE SA LISTE ────────────────────────────────────────────── */

type BoiteRangeable = Pick<Boite, 'cle' | 'tiroir'> & { derniere?: { quand: string } };
const parRecence = <B extends BoiteRangeable>(x: B, y: B): number => (y.derniere?.quand ?? '').localeCompare(x.derniere?.quand ?? '');

/** Les reçus en tête, puis l'équipe, puis les prestataires et fournisseurs,
    chacun du plus récent au plus ancien ; une boîte reçue ne paraît qu'une fois. */
export function rangeLEquipe<B extends BoiteRangeable>(boites: readonly B[], recus: readonly Pick<Recu, 'cle'>[]): { recues: B[]; equipe: B[]; prestataires: B[] } {
  const parCle = new Map(boites.map((b) => [b.cle, b]));
  const recues = recus.map((r) => parCle.get(r.cle)).filter((b): b is B => !!b);
  const dejaLa = new Set(recues.map((b) => b.cle));
  const reste = boites.filter((b) => !dejaLa.has(b.cle));
  return {
    recues,
    equipe: reste.filter((b) => b.tiroir === 'equipe').sort(parRecence),
    prestataires: reste.filter((b) => b.tiroir === 'prestataires').sort(parRecence),
  };
}

/* ── LES MOTS ────────────────────────────────────────────────────────────── */

/** L'étiquette d'une ligne : « Équipe », « Prestataire » ; rien pour une cliente. */
export const etiquetteDuTiroir = (t: Tiroir | undefined): string => (t === 'equipe' ? TIROIR_DIT.equipe : t === 'prestataires' ? 'Prestataire' : '');

/** Sous le nom, dans la conversation : « équipe · direction seule ». */
export const sousTitreDuTiroir = (t: Tiroir | undefined): string => (estReserve(t) ? `${etiquetteDuTiroir(t).toLowerCase()} · direction seule` : '');

/** Le titre de la puce et des rangées : « Équipe », « Prestataires et fournisseurs ». */
export const TITRE_DE_L_EQUIPE = TIROIR_DIT.equipe;
export const TITRE_DES_PRESTATAIRES = 'Prestataires et fournisseurs';

/** « Reçus de l’équipe · 2 » en tête de sa liste. */
export const titreDesRecusDeLEquipe = (n: number): string => `Reçus de l’équipe · ${n}`;

/** Le mot de la pastille de la barre : « 2 messages de l’équipe à lire ». */
export const motDeLaPastilleDeLEquipe = (n: number): string => (n > 0 ? `${n} message${n > 1 ? 's' : ''} de l’équipe à lire` : '');

/** Ce que la sonnette dit, UNE fois par rafale : « Équipe · Awa vous écrit. »,
    « Awa vous écrit. », « 3 messages viennent d’arriver, dont 1 de l’équipe. » */
export function motDeLaSonnette(o: { nom: string; tiroir?: Tiroir; nombre: number; deLEquipe?: number }): string {
  if (o.nombre <= 1) return estReserve(o.tiroir) ? `${etiquetteDuTiroir(o.tiroir)} · ${o.nom} vous écrit.` : `${o.nom} vous écrit.`;
  const k = o.deLEquipe ?? 0;
  return `${o.nombre} messages viennent d’arriver${k > 0 ? `, dont ${k} de l’équipe` : ''}.`;
}
