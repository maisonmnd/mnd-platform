/* ══ QUE L'ÉQUIPE VOIE SES TÂCHES ET SA PROGRESSION — 3 décembre 2026 ══════
   Audit du Trône, point B15, « construis » de Yéman. Le constat : « Mes
   tâches » était le troisième onglet du Fil, Mon mois empilait neuf blocs,
   la progression vers la prime se calculait sans que l'employée la voie, et
   aucun compte de l'équipe ne s'était connecté depuis trente jours.

   Mon mois s'ouvre désormais sur trois blocs, dans cet ordre :
     1. SES TÂCHES, chacune avec son geste direct et « C'est fait » (l'usage de
        « C'est fait, d'un toucher », 2 décembre 2026) ;
     2. SA PROGRESSION VERS LA PRIME (la règle de Personnel & paie, sortie
        dans `primes-de-seuil-pur.ts` : un seul calcul) ;
     3. L'OBJECTIF DE L'ÉQUIPE sur l'encaissé du mois, le chiffre du tableau
        de bord (`encaisseDuMois`, shared/chiffres-du-mois-pur, audit A10).

   ICI, LES RÈGLES DE CES TROIS BLOCS : l'ordre des tâches et leur geste, la
   marque « C'est fait », l'objectif retenu pour l'équipe, la jauge et ce
   qu'elle dit. Pur : aucun magasin, aucune base, aucun React. Les jours sont
   ceux du salon (`momentDuSalon`), passés par l'écran. */

import { VERS } from './prochaine-action-pur';
import { ajouteJours, dateCourte } from './projets-pur';
import { objectifDuMois, type ObjectifsDuMois } from './prevision-du-mois-pur';
import { compteDit, type CibleSeuil, type ProgressionVersLaPrime } from './primes-de-seuil-pur';

/* ══ 1. LES TÂCHES ══════════════════════════════════════════════════════ */

/** Ce que Mon mois lit d'une demande du Fil (`FilMessage`, shared/fil.ts). */
export type TacheLue = {
  id: string;
  branchId: string;
  texte: string;
  at: string;
  auteurNom?: string;
  demandePour?: string;
  faitAt?: string;
  faitPar?: string;
  echeance?: string;
  priorite?: 'haute' | 'moyenne' | 'basse';
  piece?: { kind: 'facture' | 'rituel' | 'cliente'; id: string; label?: string };
  canal?: string;
  projetId?: string;
};

/** La sentinelle « à prendre » du Fil (`A_PRENDRE`, shared/fil.ts) : une
    demande sans destinataire. Le banc vérifie qu'elles ne divergent pas. */
export const A_PRENDRE_DU_FIL = '*';

/** LES DEMANDES D'UNE PERSONNE, la même lecture que Mes tâches : celles de sa
    branche qu'elle a le droit de lire (`visible`, la règle du Fil), adressées
    à SON adresse ; ouvertes (`ouverte`, la règle du Fil : ni faite, ni sa
    facture soldée) ; et celles à prendre. */
export function lesTachesDe<T extends TacheLue>(
  tous: readonly T[],
  o: { branchId: string; monMail: string; visible: (t: T) => boolean; ouverte: (t: T) => boolean },
): { miennes: T[]; ouvertes: T[]; aPrendre: T[] } {
  const moi = o.monMail.trim().toLowerCase();
  const demandes = tous.filter((t) => t.branchId === o.branchId && !!t.demandePour && o.visible(t));
  const miennes = moi ? demandes.filter((t) => (t.demandePour ?? '').toLowerCase() === moi) : [];
  return {
    miennes,
    ouvertes: miennes.filter(o.ouverte),
    aPrendre: demandes.filter((t) => t.demandePour === A_PRENDRE_DU_FIL && o.ouverte(t)),
  };
}

export type EtatDeLaTache = 'retard' | 'jour' | 'semaine' | 'plus-tard' | 'sans-date';

/** Où tombe une tâche ouverte : en retard (échéance passée), aujourd'hui,
    dans les 7 jours, plus tard, ou sans date. */
export function etatDeLaTache(t: Pick<TacheLue, 'echeance'>, aujourdhui: string): EtatDeLaTache {
  if (!t.echeance) return 'sans-date';
  if (t.echeance < aujourdhui) return 'retard';
  if (t.echeance === aujourdhui) return 'jour';
  return t.echeance <= ajouteJours(aujourdhui, 6) ? 'semaine' : 'plus-tard';
}

const RANG_DE_L_ETAT: Record<EtatDeLaTache, number> = { retard: 0, jour: 1, semaine: 2, 'plus-tard': 3, 'sans-date': 4 };
const RANG_DE_LA_PRIORITE = (p: TacheLue['priorite']): number => (p === 'haute' ? 0 : p === 'moyenne' ? 1 : p === 'basse' ? 3 : 2);

/** L'ORDRE DE MON MOIS : ce qui presse d'abord. Le retard (la plus vieille
    échéance en tête), puis aujourd'hui, les 7 jours, plus tard, sans date ;
    à égalité, la priorité haute d'abord, puis la demande la plus ancienne. */
export function ordreDesTaches<T extends TacheLue>(taches: readonly T[], aujourdhui: string): T[] {
  return [...taches].sort((a, b) =>
    RANG_DE_L_ETAT[etatDeLaTache(a, aujourdhui)] - RANG_DE_L_ETAT[etatDeLaTache(b, aujourdhui)]
    || (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999')
    || RANG_DE_LA_PRIORITE(a.priorite) - RANG_DE_LA_PRIORITE(b.priorite)
    || a.at.localeCompare(b.at));
}

/** Combien de tâches Mon mois montre en tête ; le reste se compte, et
    « Toutes mes tâches » mène à la liste entière. */
export const TACHES_EN_TETE = 5;

export function tachesEnTete<T extends TacheLue>(
  ouvertes: readonly T[], aujourdhui: string, combien = TACHES_EN_TETE,
): { montrees: T[]; reste: number; enRetard: number; duJour: number } {
  const rangees = ordreDesTaches(ouvertes, aujourdhui);
  return {
    montrees: rangees.slice(0, Math.max(0, combien)),
    reste: Math.max(0, rangees.length - Math.max(0, combien)),
    enRetard: rangees.filter((t) => etatDeLaTache(t, aujourdhui) === 'retard').length,
    duJour: rangees.filter((t) => etatDeLaTache(t, aujourdhui) === 'jour').length,
  };
}

/** Ce que la ligne dit de l'échéance. */
export function quandDeLaTache(t: Pick<TacheLue, 'echeance'>, aujourdhui: string): string {
  const e = etatDeLaTache(t, aujourdhui);
  if (e === 'sans-date') return '';
  if (e === 'retard') return `prévue le ${dateCourte(t.echeance!)}`;
  if (e === 'jour') return 'pour aujourd’hui';
  return `pour le ${dateCourte(t.echeance!)}`;
}

export type GesteDeLaTache = { libelle: string; vers: string };

/** LE GESTE DIRECT D'UNE TÂCHE : ouvrir ce dont elle parle. La facture, le
    rendez-vous, la fiche de la cliente (sa pièce, ou le fil de la cliente
    où elle est écrite), le projet ; sinon le Fil, pour répondre. `peut` est
    la garde des écrans (`peutVoir`) : un écran fermé ne s'offre pas, et la
    ligne garde seulement « C'est fait ». */
export function gesteDeLaTache(t: Pick<TacheLue, 'piece' | 'canal' | 'projetId'>, peut: (chemin: string) => boolean): GesteDeLaTache | null {
  const p = t.piece;
  if (p?.kind === 'facture') return peut('/factures') ? { libelle: 'Ouvrir la facture', vers: `/factures?id=${encodeURIComponent(p.id)}` } : null;
  if (p?.kind === 'rituel') return peut('/calendrier') ? { libelle: 'Voir le rendez-vous', vers: VERS.rendezVous(p.id) } : null;
  const cliente = p?.kind === 'cliente' ? p.id : t.canal?.startsWith('cliente:') ? t.canal.slice('cliente:'.length) : '';
  if (cliente) return peut('/customers') ? { libelle: 'Ouvrir la fiche', vers: VERS.fiche(cliente) } : null;
  if (t.projetId) return peut('/projets') ? { libelle: 'Voir le projet', vers: `/projets?p=${encodeURIComponent(t.projetId)}` } : null;
  return peut('/fil') ? { libelle: 'Écrire au Fil', vers: '/fil' } : null;
}

/** La minute du salon telle que le Fil l'écrit (« AAAA-MM-JJTHH:MM »). */
export const minuteDuSalonDite = (m: { jour: string; minutes: number }): string =>
  `${m.jour}T${String(Math.floor(m.minutes / 60)).padStart(2, '0')}:${String(m.minutes % 60).padStart(2, '0')}`;

/** « C'EST FAIT » : la marque que pose aussi Mes tâches (`faitAt`, `faitPar`).
    La demande quitte la liste ; le Fil et le Tableau la voient faite. */
export const marqueFaite = <T extends TacheLue>(t: T, le: string, par: string): T => ({ ...t, faitAt: le, faitPar: par });

/** « Annuler » / « Rouvrir » : la marque s'efface, la demande revient. */
export const marqueRouverte = <T extends TacheLue>(t: T): T => ({ ...t, faitAt: undefined, faitPar: undefined });

/* ══ 2. LA PROGRESSION VERS LA PRIME ═══════════════════════════════════ */

/** Ce qu'une règle compte, dit à l'employée : la règle se lit avant le chiffre. */
export function ceQueCompteLaRegle(
  cible: CibleSeuil, noms: { service?: (id: string) => string | undefined; famille?: (id: string) => string | undefined } = {},
): string {
  if (cible.kind === 'tetes') return 'les têtes (un rituel compte une fois)';
  if (cible.kind === 'tout') return 'tous les gestes';
  if (cible.kind === 'service') return noms.service?.(cible.id) ?? 'une prestation';
  return `la famille ${noms.famille?.(cible.id) ?? ''}`.trim();
}

/** CE QUE DIT UNE JAUGE DE PRIME, à la personne qui la lit, et à elle seule :
    son palier atteint, ce qui manque pour le suivant, et ce qu'il vaut. Les
    montants passent par `fmt` (`fmtMoney`). `unite` : « points » pour la prime
    des points ; rien pour un compte de gestes ou de têtes. */
export function phraseDeLaProgression(p: ProgressionVersLaPrime, fmt: (xof: number) => string, unite = ''): string {
  const u = unite ? ` ${unite}` : '';
  if (!p.paliers.length) return 'Aucun palier réglé.';
  if (p.atteint && p.suivant) {
    return `Palier de ${compteDit(p.atteint.seuil)}${u} atteint : ${fmt(p.atteint.montantXof)} acquis. Encore ${compteDit(p.manque)}${u} pour ${fmt(p.suivant.montantXof)}.`;
  }
  if (p.atteint) return `Palier de ${compteDit(p.atteint.seuil)}${u} atteint : ${fmt(p.atteint.montantXof)} acquis, la direction l’inscrit dans la paie.`;
  return `Encore ${compteDit(p.manque)}${u} pour ${fmt(p.suivant!.montantXof)}.`;
}

/* ══ 3. L'OBJECTIF DE L'ÉQUIPE ═════════════════════════════════════════ */

/** L'objectif MONTRÉ À L'ÉQUIPE, posé par la direction dans Mon mois : par
    branche, puis par mois (« aaaa-mm » → francs). 0 : rien n'est montré ce
    mois-là. Absent : l'équipe voit l'objectif du mois des Prévisions, s'il y
    en a un. Il ne se reporte pas d'un mois sur l'autre : sans objectif
    propre, c'est celui des Prévisions qui parle. */
export type ObjectifsDeLEquipe = Record<string, Record<string, number>>;

export type ObjectifRetenu = { xof: number; source: 'equipe' | 'previsions' } | null;

/** LE DÉFAUT PRUDENT : celui que la direction a posé pour l'équipe ce mois-ci ;
    sinon l'objectif du mois des Prévisions (`objectifDuMois`, qui se reporte
    jusqu'à ce qu'elle le change) ; sinon rien, et rien ne s'affiche. */
export function objectifDeLEquipe(
  equipe: ObjectifsDeLEquipe | null | undefined,
  previsions: ObjectifsDuMois | null | undefined,
  branchId: string,
  mk: string,
): ObjectifRetenu {
  const pose = equipe?.[branchId]?.[mk];
  if (pose !== undefined && pose !== null) {
    const v = Number(pose);
    return Number.isFinite(v) && v > 0 ? { xof: Math.round(v), source: 'equipe' } : null;
  }
  const deLaMaison = objectifDuMois(previsions, mk);
  return deLaMaison ? { xof: Math.round(deLaMaison), source: 'previsions' } : null;
}

/** Le document après un geste de la direction : `xof` > 0 le pose, 0 le tait
    pour ce mois, `null` rend la parole aux Prévisions. Les autres branches et
    les autres mois ne bougent pas. */
export function avecLObjectifDeLEquipe(
  doc: ObjectifsDeLEquipe | null | undefined, branchId: string, mk: string, xof: number | null,
): ObjectifsDeLEquipe {
  const avant = doc ?? {};
  const branche = { ...(avant[branchId] ?? {}) };
  if (xof === null) delete branche[mk];
  else branche[mk] = Number.isFinite(xof) && xof > 0 ? Math.round(xof) : 0;
  return { ...avant, [branchId]: branche };
}

/** Le dernier jour d'un mois « aaaa-mm ». */
const finDuMoisDe = (mk: string): string => {
  const [a, m] = mk.split('-').map(Number);
  return `${mk}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;
};

/** LES JOURS D'OUVERTURE DU MOIS : combien restent (aujourd'hui compris),
    combien en tout. Les jours fermés (horaires de la Maison et leurs
    exceptions, `openingForIso`) ne comptent pas. */
export function joursDOuverture(
  aujourdhui: string, ouvertureDe: (jour: string) => { closed: boolean } | null | undefined,
): { restants: number; total: number } {
  const mk = aujourdhui.slice(0, 7);
  const fin = finDuMoisDe(mk);
  let restants = 0; let total = 0;
  for (let j = `${mk}-01`; j <= fin; j = ajouteJours(j, 1)) {
    const o = ouvertureDe(j);
    if (!o || o.closed) continue;
    total += 1;
    if (j >= aujourdhui) restants += 1;
  }
  return { restants, total };
}

export type JaugeDeLEquipe = {
  /** Le pourcentage atteint, arrondi vers le bas (99,6 % ne se dit pas 100 %). */
  pct: number;
  /** La longueur de la jauge, de 0 à 1. */
  part: number;
  atteint: boolean;
  /** Ce qui reste à encaisser pour l'atteindre (0 une fois atteint). */
  resteXof: number;
  restants: number;
  total: number;
  /** Où en est le mois, en jours d'ouverture passés, de 0 à 1 : le trait sur la jauge. */
  partDuMois: number;
};

export function jaugeDeLEquipe(o: {
  encaisseXof: number; objectifXof: number; aujourdhui: string;
  ouvertureDe: (jour: string) => { closed: boolean } | null | undefined;
}): JaugeDeLEquipe {
  const objectif = Math.max(0, Math.round(o.objectifXof));
  const encaisse = Math.max(0, Math.round(o.encaisseXof));
  const { restants, total } = joursDOuverture(o.aujourdhui, o.ouvertureDe);
  const ratio = objectif > 0 ? encaisse / objectif : 0;
  return {
    pct: Math.floor(ratio * 100),
    part: Math.max(0, Math.min(1, ratio)),
    atteint: objectif > 0 && encaisse >= objectif,
    resteXof: Math.max(0, objectif - encaisse),
    restants,
    total,
    partDuMois: total > 0 ? (total - restants) / total : 0,
  };
}

/** CE QUE DIT LA JAUGE. L'équipe lit le pourcentage et les jours qui
    restent ; les francs ne se disent qu'à qui voit déjà les prix au Trône
    (`voitLesPrix` : la direction, le comptoir) — `fmt` absent, aucun montant.
    Un maître ne lit jamais l'encaissé de la Maison ailleurs : la jauge ne
    rouvre pas cette porte par la bande. */
export function phrasesDeLaJauge(j: JaugeDeLEquipe, o: { encaisseXof: number; objectifXof: number; fmt?: (xof: number) => string }): {
  titre: string; jours: string; francs: string | null;
} {
  const titre = j.atteint
    ? `Objectif atteint : ${j.pct} %`
    : `${j.pct} % de l’objectif du mois`;
  const jours = j.restants === 0
    ? 'Le mois est fini : plus aucun jour d’ouverture.'
    : j.restants === 1
      ? 'Encore 1 jour d’ouverture, aujourd’hui compris.'
      : `Encore ${j.restants} jours d’ouverture, aujourd’hui compris.`;
  const francs = o.fmt
    ? `${o.fmt(Math.max(0, Math.round(o.encaisseXof)))} encaissés sur ${o.fmt(Math.max(0, Math.round(o.objectifXof)))}${j.atteint ? '' : ` · reste ${o.fmt(j.resteXof)}`}`
    : null;
  return { titre, jours, francs };
}
