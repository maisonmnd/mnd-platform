/* ══ LES PRIX, TOUT DE SUITE — 22 décembre 2026 ═══════════════════════════
   « J'aimerais avoir quelque part de rapide où je peux vérifier les prix de
   prestations pour les clients, quelle que soit la prestation, avant
   d'effectuer un devis. Parfois un client veut une réponse rapide et faire les
   simulations devient trop long » (Yéman).

   AUCUNE RÈGLE DE PRIX ICI. Chaque montant sort de `personalPriceXof` et des
   gestes de la Maison, les juges de la Caisse et du devis : la réponse donnée
   au téléphone est celle que le devis écrira.

   CE QUI MANQUE NE BLOQUE PAS. Sans nombre de locks ni longueur, on ne devine
   pas : on fait le tour des tranches et des trois longueurs, et on rend le
   tableau. Une prestation qui n'en dépend pas rend son prix, sans question.

   UNE TRANCHE EST UN INTERVALLE. Au tarif au lock, « de 151 à 250 locks » n'a
   pas un prix mais deux bornes : on dit les deux, jamais la plus basse seule. */
import { LONGUEURS, catsDansLOrdre, longueurLabel, mondeDeCat, type CatalogCategory, type LongueurId, type Monde, type Service } from './catalog';
import { priceModeOf } from './catalogue-pur';
import type { Client } from './clients';
import { netDeLaLigneDuDevis, type DevisPropose, type LigneDuDevis } from './devis-par-description-pur';
import {
  bandForService, modeleDit, personalDurationMin, personalPriceXof, pricingOf, prixFixeDe, regimeTarifaire, remiseGestePct, remiseGesteXof,
  servesBand, sortedBands, type ModelBand, type PersonalPricing,
} from './pricing';

export type Maison = {
  services: readonly Service[];
  produits: readonly { id: string; priceXof: number }[];
  cats: CatalogCategory[];
  bands: ModelBand[];
  sets: Record<string, ModelBand[]>;
};
/** De `min` à `max` locks inclus ; `max` null : sans plafond. Un comptage exact est une tranche d'un seul nombre. */
export type Tranche = { min: number; max: number | null };
/** Ce que la personne a dit d'elle. Tout est facultatif. */
export type Faits = { cliente?: Client; locks?: Tranche; longueur?: LongueurId };
/** Un montant, ou deux bornes. `des` : il monte encore au-delà (dernière tranche, prix variable). `jusqua` : la première
    tranche au tarif au lock, dont le bas ne veut rien dire. */
export type Valeur = { min: number; max: number; des?: boolean; jusqua?: boolean };
export type Ligne = { tranche?: Tranche; valeurs: (Valeur | null)[] };
export type Tableau = { longueurs: (LongueurId | undefined)[]; lignes: Ligne[] };
export type Reponse = {
  sv: Service;
  /** « prix » : le tableau répond. « devis » : le montant se convient. « hors » : n'existe pas pour ces locks. « sans » : aucun prix au Catalogue. */
  etat: 'prix' | 'devis' | 'hors' | 'sans';
  tableau?: Tableau;
  convenu?: boolean;
  /** Ce que la Maison doit savoir avant de répondre. */
  notes: string[];
};

export const exact = (n: number): Tranche => ({ min: n, max: n });
export const compte = (t?: Tranche): number | undefined => (t && t.min === t.max ? t.min : undefined);

const contexte = (m: Maison, f: Faits, locks?: number, longueur?: LongueurId): PersonalPricing =>
  pricingOf({ ...(f.cliente ?? {}), lockCount: locks, longueur } as Client, m.bands, m.sets, m.cats);

/** Le barème que suit une prestation : celui de son atelier, sinon celui de la Maison (la remontée de `bandForService`). */
const baremeDe = (m: Maison, sv: Service): ModelBand[] => {
  let id: string | undefined = sv.categoryId;
  for (let i = 0; id && i < 8; i += 1) {
    if (m.sets[id]?.length) return m.sets[id];
    id = m.cats.find((c) => c.id === id)?.parentId;
  }
  return m.bands;
};
const plafonds = (bands: ModelBand[]): number[] => bands.flatMap((b) => (b.maxLocks == null ? [] : [b.maxLocks]));
const paliers = (svs: readonly Service[]): number[] => svs.flatMap((s) => (s.paliersDeLocks ?? []).map((p) => p.auDela));

/** Les tranches de la Maison, pour les boutons. */
export const tranchesDe = (bands: ModelBand[]): { nom: string; tranche: Tranche }[] => {
  const tri = sortedBands(bands);
  return tri.map((b, i) => ({ nom: b.name ?? '', tranche: { min: i === 0 ? 1 : (tri[i - 1].maxLocks ?? 0) + 1, max: b.maxLocks } }));
};
const decoupe = (bornes: number[]): Tranche[] => {
  const tri = [...new Set(bornes)].sort((a, b) => a - b);
  return [...tri.map((b, i) => ({ min: i === 0 ? 1 : tri[i - 1] + 1, max: b as number | null })), { min: (tri[tri.length - 1] ?? 0) + 1, max: null }];
};

type Mesure = (p: PersonalPricing) => number | null;
/** Les comptages où un prix peut changer de pente ou sauter, à l'intérieur d'une tranche. */
const pointsDe = (m: Maison, svs: readonly Service[], t: Tranche): number[] => {
  const bornes = [
    ...plafonds(m.bands), ...Object.values(m.sets).flatMap(plafonds),
    ...paliers(svs), ...paliers(m.services.filter((s) => svs.some((x) => x.includes?.some((i) => i.serviceId === s.id)))),
    ...svs.flatMap((s) => (s.auDelaDesLocks ? [s.auDelaDesLocks.seuil] : [])),
  ].flatMap((b) => [b, b + 1]);
  const haut = t.max ?? Infinity;
  return [...new Set([t.min, ...bornes.filter((b) => b > t.min && b < haut), ...(t.max === null ? [] : [t.max])])];
};
const surLaTranche = (m: Maison, f: Faits, svs: readonly Service[], mesure: Mesure, t: Tranche | undefined, l?: LongueurId): Valeur | null => {
  if (!t) {
    const v = mesure(contexte(m, f, undefined, l));
    return v === null ? null : { min: v, max: v };
  }
  const vus = pointsDe(m, svs, t).map((n) => mesure(contexte(m, f, n, l))).filter((v): v is number => v !== null);
  if (!vus.length) return null;
  const min = Math.min(...vus);
  const max = Math.max(...vus);
  if (t.max === null) {
    const loin = mesure(contexte(m, f, Math.max(...pointsDe(m, svs, t)) + 500, l));
    return loin !== null && loin > max ? { min, max: min, des: true } : { min, max };
  }
  return t.min === 1 && t.max > 1 && min !== max ? { min, max, jusqua: true } : { min, max };
};
const pareille = (a: Valeur | null, b: Valeur | null): boolean =>
  (a === null || b === null ? a === b : a.min === b.min && a.max === b.max && !a.des && !b.des && !a.jusqua && !b.jusqua);
const ferme = (v: Valeur | null): boolean => !!v && v.min === v.max;

function tableauDe(m: Maison, f: Faits, svs: readonly Service[], mesure: Mesure): Tableau | null {
  const toutes = LONGUEURS.map((x) => x.id);
  const lignesPour = (longueurs: (LongueurId | undefined)[]): Ligne[] => {
    if (f.locks) return [{ tranche: f.locks, valeurs: longueurs.map((l) => surLaTranche(m, f, svs, mesure, f.locks, l)) }];
    const tranches = decoupe([...svs.flatMap((s) => plafonds(baremeDe(m, s))), ...paliers(svs)]);
    const lignes: Ligne[] = [];
    for (const tranche of tranches) {
      const valeurs = longueurs.map((l) => surLaTranche(m, f, svs, mesure, tranche, l));
      const avant = lignes[lignes.length - 1];
      /* LES TRANCHES DE MÊME PRIX SE RÉUNISSENT ; deux tranches à deux bornes, non : elles ne se suivent pas au même prix. */
      if (avant?.tranche && valeurs.every((v, i) => (v === null || ferme(v)) && pareille(v, avant.valeurs[i]))) avant.tranche = { min: avant.tranche.min, max: tranche.max };
      else lignes.push({ tranche, valeurs });
    }
    const utiles = lignes.filter((x) => x.valeurs.some((v) => v !== null));
    /* UNE SEULE LIGNE POUR TOUTES LES TÊTES : le nombre de locks ne compte pas, on ne le demande pas. */
    return utiles.length === 1 && lignes.length === 1 && utiles[0].valeurs.every(ferme) ? [{ valeurs: utiles[0].valeurs }] : utiles;
  };
  const longueurs = f.longueur ? [f.longueur] : toutes;
  const lignes = lignesPour(longueurs);
  if (!lignes.length || lignes.every((x) => x.valeurs.every((v) => v === null))) return null;
  const memePartout = !f.longueur && lignes.every((x) => x.valeurs.every((v) => JSON.stringify(v) === JSON.stringify(x.valeurs[0])));
  return memePartout ? { longueurs: [undefined], lignes: lignes.map((x) => ({ ...x, valeurs: [x.valeurs[0]] })) } : { longueurs, lignes };
}

/** Le prix plein et le geste, à l'écriture du devis. */
const ligneAuPrix = (m: Maison, sv: Service, p: PersonalPricing, panier: readonly Service[]): Pick<LigneDuDevis, 'qty' | 'unitXof' | 'gestePct' | 'gesteXof'> => ({
  qty: 1,
  unitXof: personalPriceXof(sv, p, m.services, m.produits),
  gestePct: remiseGestePct(sv, p, panier),
  gesteXof: remiseGesteXof(sv, p, panier),
});
const sert = (sv: Service, p: PersonalPricing): boolean => !p.lockCount || prixFixeDe(sv, p) !== undefined || servesBand(sv, bandForService(sv, p));
const netDe = (m: Maison, sv: Service, panier: readonly Service[]): Mesure => (p) => (sert(sv, p) ? netDeLaLigneDuDevis(ligneAuPrix(m, sv, p, panier)) : null);

const notesDe = (sv: Service): string[] => [
  ...(sv.consultationAvant ? ['Consultation d’abord.'] : []),
  ...(sv.desVenue ? [`À partir de sa ${sv.desVenue}e venue.`] : []),
  ...(sv.fenetreApresVenue ? [`Entre ${sv.fenetreApresVenue.deSemaines} et ${sv.fenetreApresVenue.aSemaines} semaines après sa dernière venue.`] : []),
  ...(sv.reserveFamilles ? ['Réservé aux comptes famille.'] : []),
  ...(sv.reserveEnfants ? ['Réservé aux enfants.'] : []),
];

/** Ce que vaut une prestation pour ces faits. `panier` : les prestations prises ensemble, pour les gestes de la Maison. */
export function reponsePour(m: Maison, f: Faits, sv: Service, panier: readonly Service[] = [sv]): Reponse {
  const notes = notesDe(sv);
  const convenu = prixFixeDe(sv, contexte(m, f, compte(f.locks), f.longueur)) !== undefined;
  const mode = priceModeOf(sv);
  if (!convenu && (mode === 'devis' || regimeTarifaire(sv).k === 'devis')) return { sv, etat: 'devis', notes };
  const tableau = tableauDe(m, f, [sv], netDe(m, sv, panier));
  if (!tableau) return { sv, etat: 'hors', notes };
  const plein = tableauDe(m, f, [sv], (p) => (sert(sv, p) ? personalPriceXof(sv, p, m.services, m.produits) : null));
  if (plein?.lignes.every((l) => l.valeurs.every((v) => !v || v.max <= 0))) return { sv, etat: 'sans', notes };
  if (!convenu && mode === 'variable') {
    for (const l of tableau.lignes) l.valeurs = l.valeurs.map((v) => (v ? { min: v.min, max: v.min, des: true } : v));
  }
  return { sv, etat: 'prix', tableau, ...(convenu ? { convenu } : {}), notes };
}

/** Le total des prestations choisies : celles qui ont un prix pour ces faits. Les autres sont dites à part, jamais comptées pour zéro. */
export function totalPour(m: Maison, f: Faits, choisies: readonly Service[]): { tableau: Tableau | null; aPart: Reponse[]; comptees: Service[] } {
  const reponses = choisies.map((sv) => reponsePour(m, f, sv, choisies));
  const comptees = reponses.filter((r) => r.etat === 'prix').map((r) => r.sv);
  const juges = comptees.map((sv) => netDe(m, sv, choisies));
  const variable = reponses.some((r) => r.etat === 'prix' && !r.convenu && priceModeOf(r.sv) === 'variable');
  const tableau = comptees.length === 0 ? null : tableauDe(m, f, comptees, (p) => {
    let somme = 0;
    for (const j of juges) { const v = j(p); if (v === null) return null; somme += v; }
    return somme;
  });
  if (tableau && variable) for (const l of tableau.lignes) l.valeurs = l.valeurs.map((v) => (v ? { min: v.min, max: v.min, des: true } : v));
  return { tableau, aPart: reponses.filter((r) => r.etat !== 'prix'), comptees };
}

/** Le seul montant du tableau, quand il n'y en a qu'un et qu'il est sûr. */
export const montantFerme = (t: Tableau | null | undefined): number | null => {
  if (!t || t.lignes.length !== 1 || t.lignes[0].valeurs.length !== 1) return null;
  const v = t.lignes[0].valeurs[0];
  return v && v.min === v.max && !v.des ? v.min : null;
};

export const dureePour = (m: Maison, f: Faits, choisies: readonly Service[]): Valeur | null => {
  const t = tableauDe(m, f, choisies, (p) => choisies.reduce((n, sv) => n + personalDurationMin(sv, p), 0));
  const vs = t?.lignes.flatMap((l) => l.valeurs).filter((v): v is Valeur => !!v) ?? [];
  return vs.length ? { min: Math.min(...vs.map((v) => v.min)), max: Math.max(...vs.map((v) => v.max)) } : null;
};

/** UNE CATÉGORIE ET SES PRESTATIONS. `parent` : l'atelier d'une famille. Sans `cat`, les prestations que rien ne range. */
export type Rayon = { cat?: CatalogCategory; parent?: CatalogCategory; monde?: Monde; services: Service[] };
/** LA LISTE DANS L'ORDRE DU CATALOGUE (« toute la liste des prix est dans le désordre », Yéman, 22 décembre 2026) : la même
    suite de catégories et de prestations qu'au Catalogue, au rendez-vous et à la Caisse. Une catégorie vide ne paraît pas ;
    une prestation sans catégorie ferme la marche, elle ne se perd pas. */
export function rayonsDe(cats: CatalogCategory[], services: readonly Service[]): Rayon[] {
  const range = (l: Service[]) => l.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fr'));
  const rayons: Rayon[] = catsDansLOrdre(cats).map((cat) => ({
    cat, parent: cats.find((c) => c.id === cat.parentId), monde: mondeDeCat(cat, cats), services: range(services.filter((s) => s.categoryId === cat.id)),
  }));
  const seules = range(services.filter((s) => !cats.some((c) => c.id === s.categoryId)));
  return [...rayons, { services: seules }].filter((x) => x.services.length > 0);
}

/* ── LES MOTS ─────────────────────────────────────────────────────── */
type Argent = (xof: number) => string;
export const trancheDite = (t: Tranche): string => {
  const n = (v: number) => v.toLocaleString('fr-FR');
  if (t.min === t.max) return `${n(t.min)} locks`;
  if (t.max === null) return t.min === 1 ? 'tous les comptages' : `plus de ${n(t.min - 1)} locks`;
  return t.min === 1 ? `jusqu’à ${n(t.max)} locks` : `de ${n(t.min)} à ${n(t.max)} locks`;
};
export const valeurDite = (v: Valeur | null, argent: Argent): string => {
  if (!v) return 'n’existe pas';
  if (v.des) return `dès ${argent(v.min)}`;
  if (v.min === v.max) return argent(v.min);
  return v.jusqua ? `jusqu’à ${argent(v.max)}` : `de ${argent(v.min)} à ${argent(v.max)}`;
};
/** Le tableau en une ligne, pour la liste. */
export const resumeDuTableau = (t: Tableau, argent: Argent): string => {
  const vs = t.lignes.flatMap((l) => l.valeurs).filter((v): v is Valeur => !!v);
  if (vs.length === 1) return valeurDite(vs[0], argent);
  const min = Math.min(...vs.map((v) => v.min));
  const max = Math.max(...vs.map((v) => v.max));
  if (vs.some((v) => v.jusqua)) return 'selon ses locks';
  return vs.some((v) => v.des) ? `dès ${argent(min)}` : valeurDite({ min, max }, argent);
};
/** Ce qu'il faudrait savoir pour n'avoir qu'un prix. */
export const ceQuiManque = (t: Tableau | null, f: Faits): string => {
  if (!t) return '';
  const locks = t.lignes.length > 1 || t.lignes.some((l) => l.valeurs.some((v) => v && v.min !== v.max)) || (compte(f.locks) === undefined && t.lignes.some((l) => l.tranche && l.valeurs.some((v) => v?.des)));
  const longueur = t.longueurs.length > 1;
  if (locks && longueur) return 'son nombre de locks et sa longueur';
  return locks ? 'son nombre de locks' : longueur ? 'sa longueur' : '';
};
export const etatDit = (r: Reponse): string =>
  (r.etat === 'devis' ? 'sur devis' : r.etat === 'hors' ? 'n’existe pas pour ce nombre de locks' : r.etat === 'sans' ? 'aucun prix au Catalogue' : '');

const lignesDites = (t: Tableau, argent: Argent, f: Faits): string[] => {
  const dite = (l: Ligne): string => {
    if (l.valeurs.length === 1) return valeurDite(l.valeurs[0], argent);
    return l.valeurs.flatMap((v, i) => (v ? [`${longueurLabel(t.longueurs[i]).toLowerCase()} ${valeurDite(v, argent)}`] : [])).join(', ');
  };
  return t.lignes.map((l) => (l.tranche && !f.locks ? `${trancheDite(l.tranche)} : ${dite(l)}` : dite(l)));
};

/** Le message à la cliente. Rien d'interne : ni note, ni prix absent du Catalogue. */
export function messageDesPrix(m: Maison, f: Faits, choisies: readonly Service[], argent: Argent, nomDe: (sv: Service) => string): string {
  const { tableau, comptees } = totalPour(m, f, choisies);
  const blocs = choisies.flatMap((sv) => {
    const r = reponsePour(m, f, sv, choisies);
    if (r.etat === 'devis') return [`${nomDe(sv)} : sur devis, après avoir vu vos locks`];
    if (!r.tableau) return [];
    const l = lignesDites(r.tableau, argent, f);
    return [l.length === 1 ? `${nomDe(sv)} : ${l[0]}` : `${nomDe(sv)}\n${l.map((x) => `- ${x}`).join('\n')}`];
  });
  if (!blocs.length) return '';
  const total = tableau && comptees.length > 1 ? lignesDites(tableau, argent, f) : [];
  /* JAMAIS LE COMPTE PRÉCIS À LA CLIENTE : la marge de son modèle (la décision du 16 octobre 2026, `modeleDit`). */
  const base = [f.locks ? modeleDit(f.locks.max ?? f.locks.min, m.bands, f.cliente?.margeCalibre) ?? trancheDite(f.locks) : '', f.longueur ? `longueur : ${longueurLabel(f.longueur).toLowerCase()}` : ''].filter(Boolean).join(', ');
  const manque = ceQuiManque(tableau, f);
  return [
    `Bonjour, voici nos prix${base ? ` (${base})` : ''} :`,
    blocs.join('\n'),
    ...(total.length ? [total.length === 1 ? `Total : ${total[0]}` : `Total\n${total.map((x) => `- ${x}`).join('\n')}`] : []),
    ...(manque ? [`Pour un prix exact, dites-nous ${manque.replace(/\bson\b/, 'votre').replace(/\bsa\b/, 'votre')}.`] : []),
  ].join('\n\n');
}

/** Le brouillon du devis, aux prix affichés. Vide tant qu'un prix reste à préciser : un devis n'a pas deux bornes.
    Ce qui est sur devis part à zéro, avec sa raison : la Maison pose le montant. */
export function devisDepuisLesPrix(m: Maison, f: Faits, choisies: readonly Service[]): DevisPropose | null {
  const reponses = choisies.map((sv) => reponsePour(m, f, sv, choisies));
  if (!choisies.length || reponses.some((r) => r.etat === 'hors' || (r.etat === 'prix' && (!r.tableau || ceQuiManque(r.tableau, f) !== '')))) return null;
  const locks = compte(f.locks);
  /* Le prix est le même partout, `ceQuiManque` vient de le dire : n'importe quel comptage de la tranche le rend. Sans
     comptage du tout, le moteur retomberait sur le prix du Catalogue, qui peut être un autre. */
  const p = contexte(m, f, locks ?? f.locks?.max ?? f.locks?.min ?? 1, f.longueur ?? 'mi-long');
  const lignes: LigneDuDevis[] = reponses.map((r) => ({
    serviceId: r.sv.id,
    label: r.sv.name,
    raison: r.etat === 'prix' ? '' : 'Montant à convenir.',
    locks: locks && regimeTarifaire(r.sv).k === 'lock' ? locks : 0,
    ...(r.etat === 'prix' ? ligneAuPrix(m, r.sv, p, choisies) : { qty: 1, unitXof: 0, gestePct: 0, gesteXof: 0 }),
  }));
  const brutXof = lignes.reduce((n, l) => n + netDeLaLigneDuDevis(l), 0);
  return { lignes, brutXof, remiseXof: 0, totalXof: brutXof, totalVoulu: 0, longueur: f.longueur ?? '', avertissements: [] };
}
