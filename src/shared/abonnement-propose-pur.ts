/* ══ L'ABONNEMENT PROPOSÉ — 25 décembre 2026 (mission « Opale, pilotage
   autonome des encaissements » ; choix O08 de la maquette, première option :
   « Opale prépare un brouillon (formule existante d'abord), vous validez,
   puis il part à la cliente ». Construit sur son « construis le reste »).

   DEPUIS SON HISTORIQUE, RIEN D'AUTRE. Une cliente venue plusieurs fois en
   trois mois, sans formule qui court, dont les rituels tiennent dans une
   formule EXISTANTE du catalogue qui lui aurait coûté moins : Opale écrit
   le brouillon, la direction le lit au bureau et dit oui (il part par la
   salle d'attente, au nom de Perle) ou « pas pour elle ». Jamais
   d'engagement sans elle, jamais une formule taillée sur mesure ici : la
   formule la plus utile est celle que `formuleLaPlusUtile` (abonnements.ts,
   la même règle que Ma Couronne) désigne, et elle ne se propose que si
   l'économie est réelle.

   UNE SEULE PROPOSITION PAR CLIENTE ET PAR FORMULE, puis le silence : une
   proposition partie se tait quatre-vingt-dix jours (clé
   `abonnement-propose:<cliente>:<formule>` dans les décisions tranchées) ;
   un « pas pour elle » la tait cent quatre-vingts jours
   (`abonnement-ecarte:<cliente>`). Le serveur n'en fait rien : la routine
   ne lit ni les formules ni les brouillons. Pur : ni magasin, ni horloge. */

import { formuleLaPlusUtile, type Plan, type RituelPasse } from './abonnements';

export const FENETRE_DE_L_HISTORIQUE_JOURS = 92;
export const MOIS_OBSERVES = 3;
export const VENUES_MINIMUM = 3;
export const SILENCE_APRES_PROPOSITION_JOURS = 90;
export const SILENCE_APRES_ECART_JOURS = 180;

export type VenueLue = { clientId?: string; date: string; status?: string; serviceIds?: readonly string[]; prixXof?: number };
export type DecisionLueDuBureau = { cle: string; le?: string };

export type BrouillonDAbonnement = {
  /** `enc:abonnement:<cliente>:<formule>` : la référence du dossier au bureau. */
  reference: string;
  clientId: string;
  plan: Plan;
  venues: number;
  depenseXof: number;
  auraitCouteXof: number;
  economieXof: number;
  /** Les prestations vues, par identifiant, les plus fréquentes d'abord. */
  serviceIds: string[];
  /** Le jour de la dernière venue comptée. */
  derniereVenue: string;
  clePropose: string;
  cleEcarte: string;
};

export const cleDeLaProposition = (clientId: string, planId: string): string => `abonnement-propose:${clientId}:${planId}`;
export const cleDeLEcart = (clientId: string): string => `abonnement-ecarte:${clientId}`;

const joursEntreIso = (de: string, a: string): number => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);

/** Une clé tranchée il y a moins de `jours` tait la proposition ; sans date, elle la tait pour toujours. */
export function taitEncore(decisions: readonly DecisionLueDuBureau[], cle: string, aujourdhui: string, jours: number): boolean {
  return decisions.some((d) => d.cle === cle && (!d.le || joursEntreIso(d.le.slice(0, 10), aujourdhui) < jours));
}

/** Les brouillons qu'Opale prépare, une cliente à la fois, la plus grande économie d'abord. */
export function brouillonsDAbonnement(o: {
  aujourdhui: string;
  venues: readonly VenueLue[];
  plans: readonly Plan[];
  /** Les clientes dont une formule court déjà (retenue, en cours, en pause, épuisée). */
  abonnees: ReadonlySet<string>;
  decisions?: readonly DecisionLueDuBureau[];
  fenetreJours?: number;
  venuesMinimum?: number;
}): BrouillonDAbonnement[] {
  const fenetre = o.fenetreJours ?? FENETRE_DE_L_HISTORIQUE_JOURS;
  const minimum = o.venuesMinimum ?? VENUES_MINIMUM;
  const ouvertes = o.plans.filter((p) => !p.fermee && p.mode !== 'pack' && (p.included ?? []).length > 0);
  if (!ouvertes.length) return [];
  const parCliente = new Map<string, VenueLue[]>();
  for (const v of o.venues) {
    if (!v.clientId || v.status !== 'honoré' || !v.date) continue;
    const age = joursEntreIso(v.date, o.aujourdhui);
    if (age < 0 || age > fenetre) continue;
    if (!(v.serviceIds ?? []).length) continue;
    const siennes = parCliente.get(v.clientId) ?? [];
    siennes.push(v);
    parCliente.set(v.clientId, siennes);
  }
  const out: BrouillonDAbonnement[] = [];
  for (const [clientId, siennes] of parCliente) {
    if (siennes.length < minimum || o.abonnees.has(clientId)) continue;
    if (taitEncore(o.decisions ?? [], cleDeLEcart(clientId), o.aujourdhui, SILENCE_APRES_ECART_JOURS)) continue;
    const rituels: RituelPasse[] = siennes.map((v) => ({ serviceIds: v.serviceIds ?? [], netXof: Math.max(0, v.prixXof ?? 0) }));
    const s = formuleLaPlusUtile({ plans: ouvertes, rituels, moisObserves: MOIS_OBSERVES });
    if (!s || s.rituels < minimum) continue;
    const clePropose = cleDeLaProposition(clientId, s.plan.id);
    if (taitEncore(o.decisions ?? [], clePropose, o.aujourdhui, SILENCE_APRES_PROPOSITION_JOURS)) continue;
    const comptes = new Map<string, number>();
    for (const v of siennes) for (const id of v.serviceIds ?? []) comptes.set(id, (comptes.get(id) ?? 0) + 1);
    const serviceIds = [...comptes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
    out.push({
      reference: `enc:abonnement:${clientId}:${s.plan.id}`, clientId, plan: s.plan, venues: s.rituels,
      depenseXof: s.depenseXof, auraitCouteXof: s.auraitCouteXof, economieXof: s.economieXof, serviceIds,
      derniereVenue: siennes.map((v) => v.date).sort().slice(-1)[0], clePropose, cleEcarte: cleDeLEcart(clientId),
    });
  }
  return out.sort((a, b) => b.economieXof - a.economieXof || a.clientId.localeCompare(b.clientId));
}

const F = (xof: number): string => `${Math.round(xof).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0')}\u00a0F`;

/** Ce que la carte du bureau dit de ce brouillon : les faits, courts. */
export function faitsDuBrouillon(b: BrouillonDAbonnement, nomDe: (serviceId: string) => string | undefined): string[] {
  const soins = b.serviceIds.map((id) => nomDe(id) ?? 'une prestation').slice(0, 3).join(', ');
  return [
    `${b.venues} venues en ${MOIS_OBSERVES} mois : ${soins}`,
    `${F(b.depenseXof)} payés à la carte ; « ${b.plan.name} » aurait coûté ${F(b.auraitCouteXof)} (${F(b.plan.priceXof)} par mois)`,
    `${F(b.economieXof)} de moins pour elle, une formule existante du catalogue`,
  ];
}

/** Le message qui part sur son oui, au nom de Perle. `{prénom}` reste à poser ; la devise se pose par `signeLeMessage`. */
export function messageDuBrouillon(b: BrouillonDAbonnement, o: { nomDe: (serviceId: string) => string | undefined; lienCouronne?: string }): string {
  const soins = b.serviceIds.map((id) => o.nomDe(id)).filter((x): x is string => !!x).slice(0, 2);
  const quoi = soins.length ? ` pour ${soins.join(' et ')}` : '';
  const lien = o.lienCouronne ? ` Elle vous attend dans Ma Couronne, onglet Ma formule : ${o.lienCouronne}` : '';
  return `Bonjour {prénom}. Vous êtes venue ${b.venues} fois à la Maison ces ${MOIS_OBSERVES} derniers mois${quoi}. La formule « ${b.plan.name} », à ${F(b.plan.priceXof)} par mois, couvre ces soins et vous aurait fait garder ${F(b.economieXof)}. Si elle vous tente, répondez simplement oui : la Maison la prépare pour votre prochaine venue.${lien}`;
}
