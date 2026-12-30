import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { dansLaFenetreDeVenue, fenetreEncoreAtteignable } from './catalogue-pur';
import { mondeDeCat, priceModeOf, type CatalogCategory, type GesteOffert, type LongueurId, type Service } from './catalog';
import type { Client } from './clients';
import { settingsStore } from './settings';
import { avecLesPrixTenus } from './bascule-de-janvier-pur';
import { arrondiAuCinqCents, prixApresRemisePct } from './arrondi-des-remises-pur';

/** Le jour local (AAAA-MM-JJ) : un prix tenu se lit au jour de Cotonou. */
const jourLocal = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* L'intelligence des prix — le prix d'une cliente dépend de son MODÈLE (nombre
   de locks : 100, 204, 450…) et de son Juste Prix (coefficient personnel).

       prix personnalisé = prix catalogue × coef du modèle × Juste Prix
       durée personnalisée = durée catalogue × coef de durée du modèle

   Le modèle est porté par un BARÈME PAR TRANCHES (éditable au Juste Prix) : une
   tranche de locks → un coefficient de prix et un coefficient de durée. Seules
   les prestations qui « suivent le modèle » sont concernées (interrupteur par
   prestation au Catalogue ; par défaut : entretien, resserrage et soins — les
   créations VÈKPÈ ont déjà leurs variantes par taille). Le prix personnalisé se
   FIGE sur le rendez-vous dès la réservation (invariant : le prix d'origine
   fait foi) — retoucher le barème ne réécrit jamais l'histoire. */

export type ModelBand = {
  id: string;
  /** Nom du calibre — « Jumbo », « Micro », « Galaxy ». La Maison parle en calibres,
      pas en tranches : sans ce nom, l'écran n'afficherait que « 251 – 400 locks ». */
  name?: string;
  /** Borne haute de la tranche (nombre de locks inclus) — null = dernière tranche, sans plafond. */
  maxLocks: number | null;
  coef: number; // coefficient de PRIX
  durCoef: number; // coefficient de DURÉE
};

/** LES CALIBRES — colonne vertébrale de l'arborescence v6 : le même langage de
    taille commande la création VÈKPÈ™, le resserrage SÍNSIN™ et la lecture des prix.
    Le calibre se constate au KÒKÒ™ et s'inscrit sur la fiche cliente ; il ne se
    rediscute pas en caisse.

    Les coefficients sont calés sur le SÍNSIN™ Essentiel de v6 (20 · 25 · 35 · 45 ·
    55 000 F), le Medium servant de base ×1. GALAXY n'est pas dans v6 : il a été
    ajouté parce qu'une cliente réelle porte 700 locks — et que son resserrage a été
    facturé 70 000 F, soit exactement 2,8 × la base. Sans plafond, aucune cliente ne
    peut sortir du barème. */
export const MODEL_BANDS_SEED: ModelBand[] = [
  /* SEPT CALIBRES depuis le 13 août (bornes revues par Yéman aux Paramètres,
     PICO ajouté entre Nano et Galaxy — coefficients interpolés). La dernière
     tranche reste SANS PLAFOND : une cliente réelle porte 700 locks, et
     aucune tête ne doit pouvoir sortir du barème. */
  { id: 'cal-jumbo', name: 'Jumbo', maxLocks: 80, coef: 0.8, durCoef: 0.7 },
  { id: 'cal-medium', name: 'Medium', maxLocks: 150, coef: 1, durCoef: 1 },
  { id: 'cal-mini', name: 'Mini', maxLocks: 250, coef: 1.4, durCoef: 1.4 },
  { id: 'cal-micro', name: 'Micro', maxLocks: 350, coef: 1.8, durCoef: 1.9 },
  { id: 'cal-nano', name: 'Nano', maxLocks: 450, coef: 2.2, durCoef: 2.4 },
  { id: 'cal-pico', name: 'Pico', maxLocks: 550, coef: 2.5, durCoef: 2.6 },
  { id: 'cal-galaxy', name: 'Galaxy', maxLocks: null, coef: 2.8, durCoef: 2.8 },
];

export const modelBandsStore = createStore<ModelBand[]>('mnd_model_bands', MODEL_BANDS_SEED);
export const useModelBands = () => useStore(modelBandsStore);
bindDocument(modelBandsStore, 'mnd_model_bands');

/** UNE TRANCHE (CALIBRE) SE DÉFINIT UNE SEULE FOIS pour toute la Maison :
    renommer, déplacer une borne, ajouter ou retirer un calibre s'applique au
    barème de la Maison ET à chaque barème d'atelier. Sans cela, un atelier
    finirait avec des calibres différents des autres et le même nombre de locks
    tomberait dans deux tranches selon la prestation. Les COEFFICIENTS, eux,
    restent propres à chaque barème (Le Juste Prix). La déclaration de
    `bandSetsStore` vit plus bas — d'où la fonction, appelée après coup. */
export const ecrisCalibresPartout = (fn: (prev: ModelBand[]) => ModelBand[]): void => {
  modelBandsStore.set(fn);
  bandSetsStore.set((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, fn(v)])));
};

/** BARÈME PROPRE À VÈKPÈ™ · LA NAISSANCE.

    Une création ne progresse pas comme un resserrage. Sur les tarifs v6, en
    prenant Medium pour base :

      calibre   SÍNSIN™ (GBÈJÍ)     VÈKPÈ™ (création)
      Jumbo     ×0,8   (20 000)     ×0,53  ( 80 000)
      Medium    ×1     (25 000)     ×1     (150 000)
      Mini      ×1,4   (35 000)     ×1,33  (200 000)
      Micro     ×1,8   (45 000)     ×2,33  (350 000)
      Nano      ×2,2   (55 000)     ×3,33  (500 000)

    L'écart n'est pas un détail : appliquer le barème de GBÈJÍ™ à une création
    Nano la sous-facturerait d'un tiers. Poser des locks fines coûte du temps de
    façon bien plus que proportionnelle ; les resserrer, non.

    Les coefficients de DURÉE suivent les durées annoncées (3–4 h en Jumbo,
    2 jours en Micro et Nano). GALAXY est extrapolé — v6 s'arrête à 600 locks. */
export const VEKPE_BANDS_SEED: ModelBand[] = [
  { id: 'cal-jumbo', name: 'Jumbo', maxLocks: 80, coef: 0.53, durCoef: 0.74 },
  { id: 'cal-medium', name: 'Medium', maxLocks: 150, coef: 1, durCoef: 1 },
  { id: 'cal-mini', name: 'Mini', maxLocks: 250, coef: 1.33, durCoef: 1.32 },
  { id: 'cal-micro', name: 'Micro', maxLocks: 350, coef: 2.33, durCoef: 2.11 },
  { id: 'cal-nano', name: 'Nano', maxLocks: 450, coef: 3.33, durCoef: 2.53 },
  { id: 'cal-pico', name: 'Pico', maxLocks: 550, coef: 3.75, durCoef: 2.75 },
  { id: 'cal-galaxy', name: 'Galaxy', maxLocks: null, coef: 4.2, durCoef: 3 },
];

/** LES BARÈMES PAR ATELIER — clé = identifiant de CATÉGORIE du catalogue.
    Une catégorie absente de cette table suit le barème de la Maison
    (`modelBandsStore`). C'est ce qui permet à VÈKPÈ™ d'avoir ses propres
    coefficients sans que GBÈJÍ™ ni le plateau ne bougent. */
export const bandSetsStore = createStore<Record<string, ModelBand[]>>('mnd_model_band_sets', {
  'atl-i-vekpe': VEKPE_BANDS_SEED,
});
export const useBandSets = () => useStore(bandSetsStore);
bindDocument(bandSetsStore, 'mnd_model_band_sets');

/** ── LE BARÈME DES ABONNEMENTS — 1er septembre 2026 ────────────────────
    « Je dois avoir un juste prix pour les services, un pour les abonnements »
    (Yéman).

    UN ABONNEMENT EMPRUNTAIT LE COEFFICIENT DES PRESTATIONS, EN SILENCE. Depuis
    la veille, une formule qui « suit le calibre » se multipliait par le
    coefficient écrit pour le fauteuil. Personne ne l'avait décidé, et rien à
    l'écran ne l'annonçait.

    OR LES DEUX NE SE MAJORENT PAS PAREIL. Au fauteuil, une tête Pico prend
    deux fois et demie le temps d'une Medium, et le coefficient le dit. Sur un
    engagement de dix mois, le même ×2,5 ferait fuir : personne ne signe. La
    Maison a besoin d'une seconde main sur ce cadran.

    LA CLÉ EST RÉSERVÉE : `bandSetsStore` est indexé par identifiant de
    catégorie, et aucune catégorie ne s'appelle ainsi. Le barème des
    abonnements vit donc dans la même table, hérite des mêmes TRANCHES
    (`ecrisCalibresPartout` les tient communes) et n'a que ses coefficients à
    lui. */
export const SCOPE_ABONNEMENTS = 'abonnements';

/** Le barème des abonnements, ou celui de la Maison tant qu'il n'a pas été
    écarté. NAÎTRE IDENTIQUE EST LA GARDE : le jour de la mise en ligne, aucun
    prix ne bouge, et l'écart se creuse quand la Maison le décide. */
export const bandsAbonnements = (
  sets: Record<string, ModelBand[]>,
  maison: ModelBand[],
): ModelBand[] => (sets[SCOPE_ABONNEMENTS]?.length ? sets[SCOPE_ABONNEMENTS] : maison);

/** Le barème qui s'applique à une catégorie : le sien s'il existe, sinon celui
    de la Maison. */
export const bandsForCategory = (
  categoryId: string,
  sets: Record<string, ModelBand[]>,
  defauts: ModelBand[],
): ModelBand[] => (sets[categoryId]?.length ? sets[categoryId] : defauts);

/** Tranches triées par plafond croissant (la sans-plafond en dernier). */
export const sortedBands = (bands: ModelBand[]): ModelBand[] =>
  [...bands].sort((a, b) => (a.maxLocks ?? Infinity) - (b.maxLocks ?? Infinity));

/** Étendue d'une tranche — « 181 – 250 locks », « > 600 locks ». */
export const bandRange = (band: ModelBand, bands: ModelBand[]): string => {
  const sorted = sortedBands(bands);
  const i = sorted.findIndex((b) => b.id === band.id);
  const prevMax = i > 0 ? sorted[i - 1].maxLocks ?? 0 : 0;
  if (band.maxLocks == null) return `> ${prevMax} locks`;
  return prevMax === 0 ? `≤ ${band.maxLocks} locks` : `${prevMax + 1} – ${band.maxLocks} locks`;
};

/** LES BORNES D'UN MODÈLE (16 octobre 2026) : « je ne veux plus que les
    clientes voient leur nombre précis de locks, juste la marge du modèle »
    (Yéman). Le plancher est le plafond de la tranche du dessous, plus un ; la
    première n'a pas de plancher, la dernière pas de plafond (null). */
export const bornesDuModele = (band: ModelBand, bands: ModelBand[]): { min: number | null; max: number | null } => {
  const sorted = sortedBands(bands);
  const i = sorted.findIndex((b) => b.id === band.id);
  const dessous = i > 0 ? sorted[i - 1].maxLocks : null;
  return { min: dessous == null ? null : dessous + 1, max: band.maxLocks ?? null };
};
/** La fourchette dite en toutes lettres (le Trône, le bilan) : « de 181 à 250 locks »,
    « jusqu’à 180 locks », « plus de 1 200 locks ». Jamais le compte de la tête. */
export function fourchetteDite(band: ModelBand, bands: ModelBand[]): string {
  const { min, max } = bornesDuModele(band, bands);
  const n = (v: number) => v.toLocaleString('fr-FR');
  if (min === null) return max === null ? '' : `jusqu’à ${n(max)} locks`;
  if (max === null) return `plus de ${n(min - 1)} locks`;
  return `de ${n(min)} à ${n(max)} locks`;
}
/** Le modèle d'une tête dit pour la cliente : « Micro, de 251 à 350 locks »,
    marge comprise. Sans comptage, rien (le bilan ne l'invente pas). */
export function modeleDit(lockCount: number | undefined, bands: ModelBand[], margeAccordee?: boolean): string | undefined {
  const b = calibreDeLaTete(lockCount, bands, margeAccordee);
  const nom = b?.name?.trim();
  if (!b || !nom) return undefined;
  const f = fourchetteDite(b, bands);
  return f ? `${nom}, ${f}` : nom;
}

/** Libellé lisible — « Mini · 181 – 250 locks ». Le nom du calibre passe devant :
    c'est lui qu'on prononce au fauteuil, l'étendue n'est que sa définition. */
export const bandLabel = (band: ModelBand, bands: ModelBand[]): string =>
  band.name ? `${band.name} · ${bandRange(band, bands)}` : bandRange(band, bands);

/** La tranche d'un modèle (nombre de locks) — undefined si modèle inconnu ou barème vide. */
export const bandOf = (lockCount: number | undefined, bands: ModelBand[]): ModelBand | undefined => {
  if (!lockCount || lockCount <= 0 || bands.length === 0) return undefined;
  const sorted = sortedBands(bands);
  return sorted.find((b) => lockCount <= (b.maxLocks ?? Infinity)) ?? sorted[sorted.length - 1];
};

/* Prestations HORS Juste Prix (décision maison) — prix catalogue FERME : jamais
   modulé par le modèle NI par le coefficient personnel, sur toutes les surfaces.
   Par identifiant (stable) — un renommage ne le casse pas. Cette exemption prime
   sur l'interrupteur ◈ du Catalogue : pour ces trois-là, le prix ne bouge pas. */
export const FIXED_PRICE_SERVICE_IDS = new Set<string>([
  'sv-gbigbi-essentiel', // FÍNFÍN™ Éveil
  'sv-rituel-mq6wbusw',  // SÍNSIN™ La Reprise Frontal
  'sv-rituel-mq6zu12s',  // SÍNSIN™ La Reprise Réveil Frontal +
  'sv-rituel-mp2qnjwa',  // FÍNFÍN™ Sublimation
]);
export const isFixedPrice = (sv: { id?: string }): boolean => !!sv.id && FIXED_PRICE_SERVICE_IDS.has(sv.id);

/** Une prestation suit-elle le modèle ? Hors Juste Prix → non. Sinon UNIQUEMENT
    si l'interrupteur est posé au Catalogue — jamais déduit du libellé. */
export const scalesWithModel = (s: Pick<Service, 'name' | 'categoryId'> & { id?: string; scalesWithModel?: boolean }): boolean => {
  if (isFixedPrice(s)) return false;
  /* LE COMPORTEMENT TARIFAIRE NE SE DEDUIT PLUS DU NOM. La regle precedente
     lisait le libelle : toute prestation contenant « resserrage » ou
     « entretien » etait indexee sur le nombre de locks, meme a prix fixe. Quatre
     forfaits et deux formations de l'Academie tombaient dedans par accident —
     « Les 3 Premiers Entretiens » a 380 000 F etait facture 1 265 500 F a une
     cliente Nano, et le prix d'une formation dependait du nombre de locks de
     l'eleve. Les identifiants de la liste ('sinsin', 'finfin', 'cat-finfin')
     ne correspondaient d'ailleurs a aucune categorie reelle du catalogue v6.
     Seul le champ explicite fait foi desormais. */
  if (baremeSuspendu()) return false;
  return suitLeModeleRegle(s);
};

/** LE RÉGLAGE, ET NON SON EFFET. Deux écrans doivent lire l'interrupteur tel
    qu'il est POSÉ, sans tenir compte de la suspension : le Catalogue, dont le
    bouton ◈ le bascule — sinon suspendre l'aurait fait mentir sur toutes les
    lignes, et un clic aurait rallumé ce qui était déjà allumé — et la page du
    Juste Prix, qui choisit sa prestation témoin parmi celles qui suivent le
    modèle. Suspendre ne doit pas vider la page qui sert à suspendre. */
export const suitLeModeleRegle = (s: Pick<Service, 'name' | 'categoryId'> & { id?: string; scalesWithModel?: boolean }): boolean =>
  !isFixedPrice(s) && s.scalesWithModel === true;

/** LE BARÈME EST-IL SUSPENDU ? Un seul verrou, ici, parce que les quatorze
    endroits qui demandent « cette prestation suit-elle le modèle ? » passent
    tous par `scalesWithModel`. Suspendre en un point qu'aucun appelant ne peut
    oublier vaut mieux qu'un drapeau à faire circuler dans dix signatures : le
    jour où l'on en oublie une, un seul écran garderait l'ancien prix, et c'est
    l'écart qu'on ne voit pas.

    Lu paresseusement pour ne pas nouer les modules au chargement. */
function baremeSuspendu(): boolean {
  try { return settingsStore.get().baremeSuspendu === true; } catch { return false; }
}

/** Arrondi commercial — au 500 F, un prix se dit sans virgule au comptoir.

    L'ARRONDI NE FAIT JAMAIS DISPARAÎTRE UN PRIX — 1er septembre 2026.
    « J'essaie de changer le prix de deux services à 150 francs et ça me met
    0 franc systématiquement. Il prend les services à partir de 500 francs »
    (Yéman).

    Sous 250 F, l'arrondi au millier de billets rendait ZÉRO : une consultation
    à 150 F s'affichait « 0 F » au tunnel, à la modale de rendez-vous et à la
    caisse — donc OFFERTE, et encaissable telle quelle. La règle avait été
    écrite quand tout se comptait en dizaines de milliers ; un petit prix la
    prenait en défaut, et personne ne pouvait deviner que le coupable était un
    arrondi, puisque la fiche, elle, portait bien 150.

    SOUS LE PAS DE L'ARRONDI, LE PRIX EXACT FAIT FOI. On ne le pousse pas à 500
    non plus : ce serait facturer trois fois ce que la Maison a écrit, en
    silence. Un prix qui existe se dit tel qu'il est. */
export const roundPrice = (x: number): number => {
  const r = Math.round(x / 500) * 500;
  return r === 0 && x > 0 ? Math.round(x) : r;
};

/** `lockCount` est porté ici — et pas seulement résumé par `band` — parce que les
    prestations au lock comptent le nombre EXACT de locks, là où la tranche ne
    donne qu'un coefficient. Le transporter dans le contexte évite de toucher aux
    dizaines d'appels existants à `personalPriceXof`. */
export type PersonalPricing = {
  band?: ModelBand;
  /** La Maison lui accorde-t-elle la marge de calibre ? Portée jusqu'ici pour
      que les barèmes PROPRES à un atelier la respectent aussi. */
  margeCalibre?: boolean;
  clientCoef: number;
  lockCount?: number;
  /** SES PRIX FERMES, prestation par prestation (voir `Client.prixFixes`).
      Portés dans le contexte pour que `personalPriceXof` les applique sans
      qu'aucun appelant ait à le savoir — la réservation, la Caisse, la Vitrine
      et Ma Couronne passent tous par lui. */
  prixFixes?: Record<string, number>;
  /** Barèmes par atelier, s'il y en a. Portés ici pour que `personalPriceXof`
      choisisse la bonne tranche SANS que chaque appelant ait à le savoir. */
  sets?: Record<string, ModelBand[]>;
  /** L'arbre des categories — pour remonter d'une famille a son atelier. Le
      bareme est attache a l'ATELIER : sans cette remontee, une prestation
      rangee sous SINSIN cesserait de suivre le bareme de GBEJI. `maison` sert
      au juge des mondes : le Juste Prix ne touche que l'ATELIER (13 août). */
  cats?: Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>[];
  /** LA LONGUEUR TRAVAILLÉE. Depuis le 11 août, la fiche porte un DÉFAUT que
      `pricingOf` hérite (Ma Couronne montre ainsi SES prix) ; l'écran qui
      réserve pose la sienne par-dessus, et le rendez-vous la fige. Absente,
      une prestation à prix par longueur retombe sur son prix catalogue. */
  longueur?: LongueurId;
  /** SA FICHE COCHE « la remise du rituel complet » (5 novembre 2026) : les
      gestes réservés aux fiches cochées s'appliquent à elle. */
  rituelComplet?: boolean;
};

/** LE PRIX FERME QUI CHANGE UNE FOIS, au-delà d'un compte de locks.

    « Le rituel complet pour les Kids de 25 000 F fonctionne quand le kids a
    moins de 250 locks ; au-delà il passe à 30 000 F » (Yéman, 7 septembre).

    LA MARCHE LA PLUS HAUTE QUI SOIT FRANCHIE gagne, quel que soit l'ordre dans
    lequel les paliers ont été saisis. Se fier à l'ordre du tableau ferait
    dépendre le prix d'une tête de la façon dont quelqu'un a rempli un écran.

    SANS COMPTAGE, RIEN : on ne facture pas plus cher sur une supposition. */
export const prixSelonLesLocks = (
  sv: Pick<Service, 'paliersDeLocks'>, lockCount: number | undefined,
): number | undefined => {
  if (!sv.paliersDeLocks?.length || !lockCount || lockCount <= 0) return undefined;
  let gagnant: { auDela: number; prixXof: number } | undefined;
  for (const pal of sv.paliersDeLocks) {
    /* AU-DELÀ SE COMPTE STRICTEMENT : à exactement 250 locks, on reste au prix
       bas. Au bord, on tranche en faveur de la cliente. */
    if (lockCount > pal.auDela && (!gagnant || pal.auDela > gagnant.auDela)) gagnant = pal;
  }
  return gagnant?.prixXof;
};

/** Le prix de base d'une prestation POUR CETTE LONGUEUR — son prix catalogue
    quand elle n'en a qu'un, ou quand la longueur n'est pas connue.

    LA LONGUEUR PASSE AVANT LA MARCHE : elle se choisit rendez-vous par
    rendez-vous, donc elle est la plus précise des deux. Une prestation ne porte
    de toute façon jamais les deux aujourd'hui. */
export const prixDeBase = (
  sv: Pick<Service, 'priceXof' | 'prixParLongueur' | 'paliersDeLocks'>, p: PersonalPricing,
): number =>
  (p.longueur ? sv.prixParLongueur?.[p.longueur] : undefined)
  ?? prixSelonLesLocks(sv, p.lockCount)
  ?? sv.priceXof;

/** Le contexte tarifaire d'une cliente : sa tranche de modèle + son Juste Prix.
    `sets` est facultatif : sans lui, tout suit le barème de la Maison, comme avant. */
export const pricingOf = (
  client: Pick<Client, 'lockCount' | 'priceCoef' | 'prixFixes' | 'longueur' | 'margeCalibre' | 'prixTenus' | 'remiseDuRituelComplet'> | undefined,
  bands: ModelBand[],
  sets?: Record<string, ModelBand[]>,
  /* L'arbre des categories : sans lui, une prestation rangee sous une famille
     ne trouverait pas le bareme de son atelier. Facultatif — absent, tout se
     comporte comme avant la mise en place des familles. */
  cats?: Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>[],
  /* LE JOUR DU PRIX (la bascule de janvier 2027) : ses prix tenus valent pour
     un rendez-vous daté jusqu'au 31 mars 2027. Absent : aujourd'hui. */
  jour?: string,
): PersonalPricing => ({
  /* LA MARGE ENTRE ICI, à la source : `pricingOf` est l'entonnoir de tous les
     prix personnels du Trône et de la Caisse. La poser plus bas obligerait
     chaque écran à y penser, et l'un d'eux l'oublierait. */
  band: calibreDeLaTete(client?.lockCount, bands, client?.margeCalibre),
  margeCalibre: client?.margeCalibre,
  clientCoef: client?.priceCoef && client.priceCoef > 0 ? client.priceCoef : 1,
  lockCount: client?.lockCount,
  prixFixes: avecLesPrixTenus(client?.prixFixes, client?.prixTenus, jour ?? jourLocal()),
  /* SA longueur par défaut — les écrans qui posent la leur (modale RDV,
     Caisse) l'écrasent par l'étalement `{ ...pricingOf(...), longueur }` ;
     Ma Couronne, qui n'a pas de sélecteur, montre ainsi SES prix. */
  longueur: client?.longueur,
  /* La coche de la fiche : les gestes réservés aux fiches cochées (5 novembre 2026). */
  rituelComplet: client?.remiseDuRituelComplet === true,
  sets,
  cats,
});

/** LE JUSTE PRIX NE TOUCHE QUE L'ATELIER (13 août, décision de Yéman). Le
    coefficient personnel a été pensé pour la couronne — appliqué en global, il
    remisait aussi une manucure du Studio et le Module Création de l'Académie
    (180 000 F). Le coefficient EFFECTIF d'une prestation est donc :
      · son monde est l'ATELIER → le coefficient de la cliente ;
      · plateau, Studio, Académie, ou monde introuvable → ×1 (on échoue fermé :
        pas de remise silencieuse sur une prestation mal rangée) ;
      · contexte SANS arbre de catégories (harnais, appels nus) → comportement
        global d'avant, pour ne déplacer aucun prix à l'aveugle. */
export const coefJustePrix = (sv: Pick<Service, 'categoryId'>, p: PersonalPricing): number => {
  if (p.clientCoef === 1) return 1;
  if (!p.cats?.length) return p.clientCoef;
  const cat = p.cats.find((c) => c.id === sv.categoryId);
  if (!cat) return 1;
  return mondeDeCat(cat, p.cats) === 'atelier' ? p.clientCoef : 1;
};

/** ── LA MARGE DE CALIBRE — 1er septembre 2026 ─────────────────────────
    « Crée-moi une marge de 10 locks que je peux appliquer ou non sur la fiche
    des clientes pour qu'elles ne paient pas le prix supérieur. Exemple :
    351 locks l'emmène dans les tarifs Nano, pourtant la cliente peut rester en
    Micro » (Yéman).

    UNE BORNE EST UN MUR, ET UN MUR NE SAIT PAS COMPTER. À 350 locks elle est
    Micro, à 351 elle est Nano et paie un cran plus cher pour UN lock. Le
    comptage lui-même n'a pas cette précision : deux personnes qui comptent la
    même tête ne tombent pas au lock près. Facturer un saut de calibre sur cet
    écart-là, c'est facturer une imprécision de mesure.

    LA MARGE NE S'APPLIQUE JAMAIS TOUTE SEULE. C'est un geste de la Maison,
    tête par tête (`Client.margeCalibre`) : une faveur qui se donne se voit et
    se retire, une règle automatique se serait appliquée aux 550 comme aux 351
    sans que personne ne l'ait décidé. */
/* PORTÉE À QUINZE LE 1er septembre 2026, sur décision de Yéman. Le chiffre
   vit ICI et nulle part ailleurs : l'écran, la phrase d'explication et le
   harnais le lisent tous, et le jour où il bouge encore, ils suivent. */
export const MARGE_CALIBRE_LOCKS = 15;

/** Le calibre d'une tête, marge comprise si la Maison l'a accordée.

    ELLE NE RECULE QUE D'UN CRAN, jamais deux. Deux calibres serrés à moins
    d'une marge l'un de l'autre feraient descendre une tête de deux paliers :
    la faveur se retournerait en trou. */
export const calibreDeLaTete = (
  lockCount: number | undefined,
  bands: ModelBand[],
  margeAccordee?: boolean,
): ModelBand | undefined => {
  const brut = bandOf(lockCount, bands);
  if (!margeAccordee || !brut || !lockCount) return brut;
  const tri = sortedBands(bands);
  const i = tri.findIndex((b) => b.id === brut.id);
  /* Le premier calibre n'a rien en dessous : on ne descend pas sous le barème. */
  if (i <= 0) return brut;
  const dessous = tri[i - 1];
  /* Une tranche sans plafond ne peut pas être « dépassée de peu ». */
  if (dessous.maxLocks == null) return brut;
  return lockCount - dessous.maxLocks <= MARGE_CALIBRE_LOCKS ? dessous : brut;
};

/** La marge a-t-elle CHANGÉ QUELQUE CHOSE pour cette tête ? L'écran doit le
    dire : une faveur muette ne se relit pas, et personne ne saurait pourquoi
    deux têtes de 351 locks ne paient pas le même prix. */
export const margeAJoue = (
  lockCount: number | undefined,
  bands: ModelBand[],
  margeAccordee?: boolean,
): boolean => margeAccordee === true
  && calibreDeLaTete(lockCount, bands, true)?.id !== bandOf(lockCount, bands)?.id;

/** LE CALIBRE SE COMPTE, IL NE SE CHOISIT PAS (13 août, décision de Yéman —
    le champ « style de couronne » est retiré du système). Le calibre affiché
    sur la fiche 360 et dans Ma Couronne SE DÉDUIT du comptage par le barème :
    une seule vérité pour la taille d'une tête. Sans comptage → undefined,
    et l'écran dit « à compter ». */
export const calibreDe = (
  lockCount: number | undefined,
  bands: ModelBand[],
  /* La marge suit le calibre PARTOUT où il se lit : l'afficher sans elle
     dirait « Nano » à une tête que la Maison facture en Micro. */
  margeAccordee?: boolean,
): string | undefined => {
  const b = calibreDeLaTete(lockCount, bands, margeAccordee);
  return b?.name?.trim() || undefined;
};

/** Le prix ferme convenu avec CETTE cliente pour CETTE prestation, s'il existe.
    Zéro et les valeurs négatives ne comptent pas : un rituel offert se dit
    « offert » sur le rendez-vous, il ne se déguise pas en prix fixe à 0 F. */
export const prixFixeDe = (sv: Pick<Service, 'id'>, p: PersonalPricing): number | undefined => {
  const v = p.prixFixes?.[sv.id];
  return typeof v === 'number' && v > 0 ? Math.round(v) : undefined;
};

/** La tranche qui s'applique À CETTE prestation : celle de son atelier si
    l'atelier a son barème, sinon celle de la Maison déjà calculée. */
export const bandForService = (sv: Pick<Service, 'categoryId'>, p: PersonalPricing): ModelBand | undefined => {
  /* On cherche le bareme sur la categorie, puis en remontant ses parents : une
     famille herite du bareme de son atelier, elle ne le redefinit pas. */
  let id: string | undefined = sv.categoryId;
  for (let i = 0; id && i < 8; i += 1) {
    const propre = p.sets?.[id];
    /* Un atelier qui porte SON barème doit accorder la même marge : sans
       cela, la faveur vaudrait sur la couronne et pas sur la couleur. */
    if (propre?.length) return calibreDeLaTete(p.lockCount, propre, p.margeCalibre);
    id = p.cats?.find((c) => c.id === id)?.parentId;
  }
  return p.band;
};

/** Y a-t-il quelque chose à personnaliser — modèle connu, Juste Prix ≠ 1, ou un
    PRIX FERME convenu avec elle ? Ce dernier a failli manquer : une cliente
    sans modèle ni coefficient n'était pas « personnalisée », le rendez-vous
    retombait sur le prix catalogue, et l'accord écrit sur sa fiche restait
    lettre morte au moment précis où il devait s'appliquer. */
export const isPersonalized = (p: PersonalPricing): boolean =>
  !!p.band || p.clientCoef !== 1 || Object.keys(p.prixFixes ?? {}).length > 0;

/** Prix AU LOCK — `lockCount × ratePerLock`, sans borne. Rend undefined si la
    prestation n'est pas au lock ou si le modèle est inconnu : l'appelant retombe
    alors sur le prix catalogue (« à partir de »).

    PAS de plancher ni de plafond, et pas d'arrondi commercial : le contrôle sur
    les rendez-vous de l'ancien ERP a tranché — 13 sur 16 au franc près avec la
    règle nue, contre 7 sur 16 dès qu'on borne. Les prix « affichés » du catalogue
    (15 000 → 25 000 F) ne sont qu'une fourchette de vitrine, jamais une limite :
    455 locks ont été facturés 500 500 F. Borner ici aurait plafonné à 110 000 F. */
/** LES LOCKS AU TARIF DE LEUR TRANCHE — 1er janvier 2027 (la genèse des
    prix). Sans `auDelaDesLocks`, ou sous le seuil : `locks × tarif`, comme
    avant. Au-delà : les `seuil` premiers au tarif de base, les suivants au
    tarif fin de la longueur. */
export const locksAuTarif = (
  sv: Pick<Service, 'auDelaDesLocks' | 'arrondi500'>, locks: number, longueur: LongueurId, tarif: number,
): number => {
  const fin = sv.auDelaDesLocks;
  const tarifFin = fin?.tarifParLongueur?.[longueur];
  const brut = !fin || tarifFin === undefined || !(fin.seuil > 0) || locks <= fin.seuil
    ? locks * tarif
    : fin.seuil * tarif + (locks - fin.seuil) * tarifFin;
  return sv.arrondi500 ? arrondiAuCinqCents(brut) : brut;
};

export const perLockPriceXof = (
  sv: Pick<Service, 'ratePerLock' | 'priceFloors'>,
  lockCount: number | undefined,
  band?: ModelBand,
): number | undefined => {
  if (!sv.ratePerLock || !lockCount || lockCount <= 0) return undefined;
  const brut = lockCount * sv.ratePerLock;
  /* Plancher du calibre — jamais de plafond : 455 locks ont bien été facturés
     500 500 F dans l'ancien ERP, très au-delà du prix « affiché ». */
  const plancher = band ? sv.priceFloors?.[band.id] ?? 0 : 0;
  return Math.max(brut, plancher);
};

/** Prix personnalisé d'une prestation. Trois régimes, dans cet ordre :
    ① prix ferme (hors Juste Prix) — rien ne le module ;
    ② tarif AU LOCK — compté lock par lock, le coefficient de tranche ne s'y
       applique pas (il ferait double emploi et quantifierait un prix continu) ;
    ③ prix catalogue × coefficient de tranche.
    Le Juste Prix de la cliente s'applique aux régimes ② et ③. */
/** La prestation sert-elle le calibre de cette cliente ? Une création liée à un
    calibre n'existe pas ailleurs : ni plus chère, ni moins — hors sujet. */
/** Le calibre auquel une prestation est LIÉE.

    Explicite via `bandId`, ou DÉDUIT de ses planchers : une prestation qui n'a
    qu'un seul plancher n'existe que dans ce calibre-là. C'est le cas des cinq
    créations VÈKPÈ™ — un Jumbo, c'est 50 à 100 locks, au-delà il n'existe pas.
    Le SÍNSIN™, lui, porte six planchers : il sert tous les calibres.

    La déduction compte autant que le champ : le catalogue en base a été importé
    avant que `bandId` n'existe, et attendre une migration pour que l'écran dise
    la vérité n'avait pas de sens. */
export const bandIdOf = (sv: Pick<Service, 'bandId' | 'priceFloors'>): string | undefined => {
  if (sv.bandId) return sv.bandId;
  const cles = Object.keys(sv.priceFloors ?? {});
  return cles.length === 1 ? cles[0] : undefined;
};

/** LES CALIBRES SERVIS SONT CEUX QUI ONT UN PLANCHER. Un seul plancher = la
    prestation n'existe que dans ce calibre (les créations VÈKPÈ™). Plusieurs
    planchers = elle sert exactement ceux-là, et pas les autres — c'est ce qui
    permet d'étendre une création au-delà de son calibre d'origine sans la
    proposer à tout le monde. Aucun plancher = elle sert tout le monde. */
export const servesBand = (sv: Pick<Service, 'bandId' | 'bandIds' | 'priceFloors'>, band: ModelBand | undefined): boolean => {
  /* PLUSIEURS CALIBRES, EXPLICITES : le forfait GBÈJÍ™ Fidélité sert Micro ET
     Nano. Quand la liste est posée, elle fait foi — et un modèle INCONNU ne
     passe pas : une prestation réservée à des calibres ne se propose pas à
     une tête qu'on n'a pas encore mesurée. */
  if (sv.bandIds?.length) return !!band && sv.bandIds.includes(band.id);
  if (!band) return true;
  if (sv.bandId) return sv.bandId === band.id;
  const cles = Object.keys(sv.priceFloors ?? {});
  return cles.length === 0 || cles.includes(band.id);
};

/** La prestation est-elle OUVERTE à cette tête, vu ses venues honorées ?
    `desVenue: 3` s'ouvre quand elle a DÉJÀ 2 venues — celle qu'on réserve est
    la 3ᵉ. Sans fiche cliente (vente au comptoir), une prestation à seuil ne
    se propose pas : on ne sait pas compter les venues de personne. */
export const ouverteDesVenue = (sv: Pick<Service, 'desVenue'>, venuesAcquises: number): boolean =>
  !sv.desVenue || venuesAcquises >= sv.desVenue - 1;

/** Qui commande le prix de cette prestation — le comptage ou la tranche.
    Sans choix explicite, on garde le comportement historique : le tarif au lock
    s'il existe, la tranche sinon. Rien ne bouge tant que la Maison n'a pas
    bascule l'interrupteur au Catalogue. */
export const tarifModeOf = (sv: Pick<Service, 'tarifMode' | 'ratePerLock'>): 'lock' | 'calibre' =>
  sv.tarifMode ?? (sv.ratePerLock ? 'lock' : 'calibre');

/** Le prix de cette prestation est-il EXACTEMENT connu pour cette cliente ?

    Vrai des que son modele permet de trancher : un tarif au lock avec un
    comptage, ou un prix par calibre avec un calibre. Dans ces cas l'ecran doit
    afficher le montant ferme, pas « des X F » — annoncer une fourchette sur un
    prix qu'on sait calculer fait ressaisir a la main un montant deja connu. */
export const prixFerme = (sv: Service, p: PersonalPricing): boolean => {
  /* Un prix convenu avec elle est le plus ferme de tous : l'écran ne doit
     jamais l'annoncer « dès X F », ni réclamer un montant au fauteuil. */
  if (prixFixeDe(sv, p) !== undefined) return true;
  /* UNE PRESTATION « SUR DEVIS » OU « VARIABLE » N'EST JAMAIS FERME (12 août).
     Le repli `!scalesWithModel` ci-dessous est vrai pour tout service sans
     l'interrupteur — dont « Création Microlocks sur mesure » (devis, 0 F) :
     déclarée ferme, la modale RDV n'ouvrait plus son champ de montant et la
     Caisse la basculait en « fixe » en contournant le garde devisMissing —
     rituel réservé ET facturé à 0 F. Le mode du Catalogue prime : seul un
     prix FIXE peut être exactement connu ; devis et variable se conviennent
     au fauteuil (sauf prix convenu sur la fiche, jugé au-dessus). */
  if (priceModeOf(sv) !== 'fixe') return false;
  if (isFixedPrice(sv)) return true;
  const bande = bandForService(sv, p);
  if (tarifModeOf(sv) === 'calibre') {
    if (!!bande && sv.priceFloors?.[bande.id] !== undefined) return true;
    /* SANS grille par calibre NI tarif au lock, le prix ne dépend de rien
       d'inconnu : c'est `prixDeBase × coef de tranche × Juste Prix`, que
       `personalPriceXof` rend au franc près. Le déclarer « pas ferme »
       faisait RÉCLAMER un montant pour un shampoing à 10 000 F affiché en
       clair — la caissière ressaisissait un prix que l'écran connaissait déjà
       (11 août : « un prix fixe est fixe »). Ferme dès que le
       coefficient est connu : modèle renseigné, ou prestation qui ne suit
       pas le modèle du tout. */
    /* Une grille par longueur est un prix SAISI — et elle NEUTRALISE le
       modèle (voir personalPriceXof) : le prix est connu quel que soit le
       comptage. */
    if (sv.prixParLongueur && Object.keys(sv.prixParLongueur).length > 0) return true;
    if (!sv.ratePerLock) return !scalesWithModel(sv) || !!bande;
    return false;
  }
  return !!p.lockCount;
};

/** CE QUI FAIT LE PRIX DE CETTE PRESTATION — dit en une phrase, dans l'ORDRE
    même du moteur (`personalPriceXof`). Le Catalogue l'affiche sur chaque
    ligne : la Maison doit distinguer d'un regard ce qui dépend du comptage,
    du plancher par calibre, d'une grille par longueur ou du Juste Prix — les
    réglages se lisaient champ par champ, jamais comme une règle (13 août).
    `justePrix` dit si le coefficient personnel de la cliente s'appliquera. */
export type RegimeClef = 'ferme' | 'forfait' | 'devis' | 'longueur' | 'calibre' | 'lock' | 'modele' | 'variable' | 'fixe';
export type RegimeTarifaire = { k: RegimeClef; mots: string; justePrix: boolean };
const regimeBrut = (sv: Service): RegimeTarifaire => {
  if (isFixedPrice(sv)) return { k: 'ferme', mots: 'prix ferme du catalogue', justePrix: false };
  /* PORTER UNE COMPOSITION N'EST PAS ÊTRE PRICÉ PAR ELLE (15 août). La
     condition est celle de `forfaitPriceXof`, mot pour mot : sans remise posée
     et avec un prix propre, la composition NE COMMANDE PAS — le moteur retombe
     sur les régimes du dessous (grille par longueur, calibre, comptage…). Le
     juge, lui, annonçait « composition du forfait » sur trois fiches que le
     moteur tarifait à la grille par longueur : la fiche disait un prix, la
     caisse en sonnait un autre, et le Catalogue fermait à ces fiches le
     modèle de prix qui les faisait vraiment vivre. */
  if (sv.includes?.length && (sv.forfaitRemisePct !== undefined || sv.priceXof === 0)) {
    return { k: 'forfait', mots: 'composition du forfait − sa remise, aux prix de la cliente', justePrix: true };
  }
  if (priceModeOf(sv) === 'devis') return { k: 'devis', mots: 'sur devis, montant convenu au fauteuil', justePrix: false };
  /* LE COMPTAGE AU TARIF DE LA LONGUEUR passe AVANT la grille de prix : quand
     les deux coexistent, c'est le comptage qui commande et la grille qui sert
     de plancher (voir `personalPriceXof`). Dire « grille par longueur » ici
     ferait lire à la Maison l'inverse de ce que la caisse calcule. */
  if (sv.tarifLockParLongueur && Object.keys(sv.tarifLockParLongueur).length > 0) {
    return {
      k: 'lock',
      mots: sv.auDelaDesLocks
        ? `comptage par tranches : les ${sv.auDelaDesLocks.seuil} premiers locks au tarif de sa longueur, les suivants au tarif fin, jamais sous le prix affiché`
        : 'comptage, locks × le tarif de sa longueur, jamais sous le prix affiché',
      justePrix: true,
    };
  }
  if (sv.prixParLongueur && Object.keys(sv.prixParLongueur).length > 0) {
    return { k: 'longueur', mots: 'grille par longueur (court · mi-long · long), prix saisis', justePrix: true };
  }
  const planchers = Object.keys(sv.priceFloors ?? {}).length > 0;
  if (tarifModeOf(sv) === 'calibre' && planchers) {
    return { k: 'calibre', mots: 'prix par calibre, le plancher de la tranche EST le prix', justePrix: true };
  }
  /* LE TARIF AU LOCK, MÊME À ZÉRO (23 décembre 2026). Les fiches des tiges
     naissent au tarif au lock avec un taux à poser : à 0, le juge les disait
     « prix fixe », le Catalogue ouvrait leur fiche en prix fixe, et poser le
     prix là effaçait le mode — le devis comptait n tiges, le Carnet et la
     Caisse un seul montant. Le mode choisi commande ; le taux vient après. */
  if (sv.tarifMode === 'lock') {
    return { k: 'lock', mots: sv.ratePerLock ? 'comptage, locks × tarif, sans plancher' : 'comptage, locks × tarif, le tarif au lock reste à poser', justePrix: true };
  }
  if (sv.ratePerLock) {
    return {
      k: 'lock',
      mots: planchers ? 'comptage, locks × tarif, plancher par calibre en filet' : 'comptage, locks × tarif',
      justePrix: true,
    };
  }
  if (scalesWithModel(sv)) return { k: 'modele', mots: 'prix de base × coefficient du calibre', justePrix: true };
  if (priceModeOf(sv) === 'variable') return { k: 'variable', mots: 'prix de départ « dès », montant convenu au fauteuil', justePrix: true };
  return { k: 'fixe', mots: 'prix fixe du catalogue', justePrix: true };
};

/** Avec l'arbre des catégories, le juge applique la règle des mondes : LE
    JUSTE PRIX NE TOUCHE QUE L'ATELIER (même règle que `coefJustePrix`) —
    une prestation du plateau, du Studio ou de l'Académie dit « Juste Prix :
    non » quel que soit son régime. Sans arbre : le régime brut, comme avant. */
export const regimeTarifaire = (
  sv: Service,
  cats?: readonly Pick<CatalogCategory, 'id' | 'parentId' | 'maison'>[],
): RegimeTarifaire => {
  const r = regimeBrut(sv);
  if (!cats?.length || !r.justePrix) return r;
  const cat = cats.find((c) => c.id === sv.categoryId);
  const atelier = !!cat && mondeDeCat(cat, cats) === 'atelier';
  return atelier ? r : { ...r, justePrix: false };
};

/** LE PRIX D'UN FORFAIT POUR CETTE TETE. Somme de ses prestations au prix de la
    cliente, moins la remise du forfait. Une ligne « selon le calibre » se resout
    ici comme a la reservation : on prend la prestation de l'atelier qui sert son
    modele.

    `profondeur` arrete une composition qui se contiendrait elle-meme : un
    forfait ne peut pas se calculer a partir de lui-meme. */
export const forfaitPriceXof = (
  sv: Service,
  p: PersonalPricing,
  catalogue: readonly Service[],
  /* LES PRODUITS DE LA COMPOSITION (12 août). Le moteur les sautait en silence
     (`serviceId: ''` → find raté → continue) pendant que l'aperçu du Catalogue
     les comptait : le composeur voyait un prix qu'aucune caisse ne sonnait —
     9 600 F d'écart par vente sur un flacon à 12 000 F remisé 20 %. Le modèle
     de données a toujours dit qu'ils comptent (« il se compte dans la valeur
     du forfait ») ; leur prix est ferme, aucune personnalisation à faire. */
  produits?: readonly { id: string; priceXof: number }[],
  profondeur = 0,
): number | undefined => {
  if (!sv.includes?.length || profondeur > 2) return undefined;
  /* Un forfait SANS prix propre vaut sa composition. Poser 0 F en attendant que
     le calcul prenne le relais laissait le forfait se vendre... zero franc :
     l'intention etait claire, l'application ne la lisait pas. Remise absente et
     prix a zero = remise nulle, le forfait vaut la somme de ses prestations. */
  const remise = sv.forfaitRemisePct ?? (sv.priceXof === 0 ? 0 : undefined);
  if (remise === undefined) return undefined;
  let somme = 0;
  for (const inc of sv.includes) {
    /* LA LIGNE OFFERTE (10 octobre 2026) : elle se pose au carnet, elle ne se
       paie pas. */
    if (inc.offert) continue;
    if (inc.productId) {
      const pr = produits?.find((x) => x.id === inc.productId);
      if (pr) somme += pr.priceXof;
      continue;
    }
    const cible = inc.categoryId
      ? catalogue.find((x) => x.categoryId === inc.categoryId && servesBand(x, bandForService(x, p)))
      : catalogue.find((x) => x.id === inc.serviceId);
    if (!cible) continue;
    /* LA REMISE DE LA LIGNE (30 décembre 2026) : la création garde son prix, ses entretiens portent la leur. */
    somme += prixApresRemisePct(
      forfaitPriceXof(cible, p, catalogue, produits, profondeur + 1) ?? personalPriceXof(cible, p),
      inc.remisePct ?? 0,
    );
  }
  if (somme <= 0) return undefined;
  /* 7 novembre 2026 : le prix du forfait monte au 500 F supérieur (pas de
     monnaie), jamais au-delà de sa composition. */
  return prixApresRemisePct(somme, remise);
};

/** LA PRESTATION EST-ELLE PROPOSABLE À CETTE TÊTE ? Le juge UNIQUE de
    l'éligibilité — calibre servi ET seuil de venues atteint. Quatre surfaces
    le composaient chacune à la main (modale RDV, Caisse, tunnel et reco
    Ma Couronne) et la reco avait oublié le seuil : le forfait « dès la 3ᵉ
    venue » se recommandait — et se réservait — à la première visite. */
/* `aFamille` (14 août — le Pack Famille) : une prestation `reserveFamilles`
   ne se propose qu'aux têtes rattachées à un compte famille. Le défaut FERMÉ
   (false) protège les appels qui ne se prononcent pas : un pack famille ne
   fuit jamais vers une tête seule par oubli d'un écran. */
/* ── LES GESTES DE LA MAISON (15 août) ────────────────────────────────
   Une prestation dont le prix baisse — jusqu'à zéro — parce qu'une AUTRE est
   au même rituel : le shampoing OFFERT aux Pico et Galaxy qui viennent pour
   une Reprise, à MOITIÉ PRIX dès qu'une coloration est au rituel.

   La règle dépend du PANIER, pas de la seule fiche : elle ne peut donc pas
   vivre dans `personalPriceXof`, qui ne voit qu'une prestation à la fois.
   Toutes les surfaces qui totalisent un rituel passent par ici — comptoir,
   tunnel de Ma Couronne, acompte — pour que le prix dit soit le prix payé. */

/** Les gestes d'une prestation, quelle que soit la forme stockée. La forme
    objet est celle d'avant le pourcentage : elle vaut 100 %. */
export const gestesDe = (sv: Service): GesteOffert[] => {
  const r = sv.offertAvec;
  if (!r) return [];
  return (Array.isArray(r) ? r : [r]).filter((g) => g?.serviceIds?.length);
};

/** LE GESTE QUI S'APPLIQUE, en % du prix — 0 si aucun. Quand plusieurs
    règles tombent ensemble (une Reprise ET une coloration au même rituel),
    c'est LA PLUS GÉNÉREUSE qui gagne : elles ne se cumulent pas, sans quoi
    deux gestes de 50 et 100 % feraient un prix négatif. */
/** UNE SEULE FAVEUR À LA FOIS — 16 août 2026, décision de Yéman.

    « Quand un compte famille réserve un service qui a un déclencheur et qui est
    offert, elle ne bénéficie pas de la remise supplémentaire du compte famille.
    Ça ferait 2 remises et ça nous ferait perdre beaucoup trop d'argent. Donc
    c'est l'une ou l'autre, jamais les 2 à la fois. »

    Le geste de la Maison — un shampoing offert parce qu'une Reprise est au
    rituel — EST déjà l'avantage. Y ajouter le pourcentage du compte famille,
    c'est faire deux cadeaux pour une venue. La remise famille s'efface donc
    devant le geste, et sur TOUT le rituel : c'est le sens de « l'une ou
    l'autre ». Même esprit que la règle du 14 août, où la remise famille ne
    porte jamais sur la part forfaits — ce qui est déjà réduit ne se remise pas
    une seconde fois.

    Ce que la Maison donne reste la faveur la PLUS GÉNÉREUSE dans les faits :
    un shampoing à 10 000 F offert pèse plus que 15 % sur une reprise. */
export const unGesteDansLePanier = (panier: readonly Service[], p: PersonalPricing): boolean =>
  panier.some((sv) => remiseGestePct(sv, p, panier) > 0);

/** ══ LES TAUX DE REMISE DE LA MAISON — 6 septembre 2026 ═══════════════

    « Rajouter la remise de 50 % et de 100 % au comptoir POS » (Yéman).

    LE COMPTOIR N'ALLAIT QUE JUSQU'À 20 %, quand la modale du rendez-vous
    offrait déjà 25, 50 et 100. Le geste le plus courant de la Maison — offrir
    une prestation — se tapait donc à la main dans la case en francs, et une
    remise calculée de tête se relit mal sur une pièce.

    UNE SEULE ÉCHELLE, PARTOUT : la ligne comme l'ensemble, le comptoir comme
    le rendez-vous. Deux écrans qui offrent des taux différents obligent à
    apprendre deux fois, et celui qui manque se tape toujours de travers.

    LE ZÉRO N'EN FAIT PAS PARTIE : il n'est pas une remise, c'est son retrait.
    Les écrans qui l'offrent le posent devant, à part. */
/* ══ 50 % ET 100 % : LA DIRECTION SEULEMENT — 10 octobre 2026 ═══════════
   La genèse des prix, correction 10 (décidée au sélecteur) : « plus de prix
   barré permanent ; 50 % et 100 % au comptoir sur décision de la direction
   seulement ». Une remise de moitié ou un geste offert est de l'argent qui
   sort : l'équipe propose jusqu'à 49 %, la direction (souveraine, gérante)
   au-delà. */
export const SEUIL_DE_LA_DIRECTION_PCT = 50;
export const tauxPermis = (estDirection: boolean): number[] =>
  TAUX_DE_REMISE.filter((p) => estDirection || p < SEUIL_DE_LA_DIRECTION_PCT);
export const plafondDeRemisePct = (estDirection: boolean): number => (estDirection ? 100 : SEUIL_DE_LA_DIRECTION_PCT - 1);
/** Le plafond d'une remise en francs sur un montant : la moitié moins un franc pour l'équipe. */
export const plafondDeRemiseXof = (estDirection: boolean, baseXof: number): number =>
  estDirection ? Number.POSITIVE_INFINITY : Math.max(0, Math.floor((baseXof * (SEUIL_DE_LA_DIRECTION_PCT - 1)) / 100));
export const TAUX_DE_REMISE = [5, 10, 15, 20, 25, 50, 100] as const;

/* LE GESTE QUI GAGNE, en pourcentage ET en francs — 5 novembre 2026. Un geste
   en francs (`GesteOffert.xof`) se dit en pourcentage du prix de SA tête,
   sans arrondi, pour que tous les totaux qui multiplient par (1 − pct) tombent
   au franc près ; ses francs, eux, se lisent par `remiseGesteXof` (la ligne
   de facture, l'affichage). Le plus généreux gagne, comme avant. */
const leGesteQuiGagne = (sv: Service, p: PersonalPricing, panier: readonly Service[]): { pct: number; xof: number } => {
  let mieux = { pct: 0, xof: 0 };
  let prix: number | undefined;
  for (const g of gestesDe(sv)) {
    /* Bornée à des calibres ? La tête doit en être — un calibre inconnu ne
       donne rien : on n'offre pas sur une supposition. */
    if (g.bandIds?.length) {
      const band = bandForService(sv, p);
      if (!band || !g.bandIds.includes(band.id)) continue;
    }
    /* Réservé aux fiches cochées : sans la coche, rien. */
    if (g.fichesCochees && !p.rituelComplet) continue;
    if (!panier.some((x) => x.id !== sv.id && g.serviceIds.includes(x.id))) continue;
    const francs = Number(g.xof);
    if (Number.isFinite(francs) && francs > 0) {
      prix ??= personalPriceXof(sv, p);
      if (!(prix > 0)) continue;
      const xof = Math.min(Math.round(francs), prix);
      const pct = (100 * xof) / prix;
      if (pct > mieux.pct) mieux = { pct, xof };
      continue;
    }
    const pct = Number.isFinite(Number(g.pct)) ? Math.max(0, Math.min(100, Math.round(Number(g.pct)))) : 100;
    if (pct > mieux.pct) mieux = { pct, xof: 0 };
  }
  return mieux;
};

export const remiseGestePct = (sv: Service, p: PersonalPricing, panier: readonly Service[]): number =>
  leGesteQuiGagne(sv, p, panier).pct;

/** LES FRANCS DU GESTE QUI GAGNE, quand c'est un geste en francs ; 0 sinon. */
export const remiseGesteXof = (sv: Service, p: PersonalPricing, panier: readonly Service[]): number =>
  leGesteQuiGagne(sv, p, panier).xof;

/** LE JUGE DU GESTE QUE LES ÉCRANS SE PASSENT : il rend le pourcentage, et
    porte ses francs (`xof`) pour les pièces, qui écrivent une remise de
    ligne en francs plutôt qu'un pourcentage à virgule. */
export type JugeDuGeste = ((sv: Service) => number) & { xof?: (sv: Service) => number };
export const francsDuGeste = (juge: (sv: Service) => number, sv: Service): number =>
  Math.max(0, Math.round((juge as JugeDuGeste).xof?.(sv) ?? 0));

/** Offerte tout court — le geste vaut 100 %. */
export const estOfferte = (sv: Service, p: PersonalPricing, panier: readonly Service[]): boolean =>
  remiseGestePct(sv, p, panier) >= 100;

/** LE PRIX D'UNE PRESTATION DANS SON RITUEL — son prix personnel, diminué du
    geste qui s'applique. C'est ce juge que les totaux doivent appeler. */
export const prixDansPanier = (
  sv: Service,
  p: PersonalPricing,
  panier: readonly Service[],
  catalogue?: readonly Service[],
  produits?: readonly { id: string; priceXof: number }[],
): number => {
  const plein = personalPriceXof(sv, p, catalogue, produits);
  const pct = remiseGestePct(sv, p, panier);
  return pct > 0 ? Math.round(plein * (1 - pct / 100)) : plein;
};

/** LA TÊTE A-T-ELLE UN CALIBRE ? — 10 septembre 2026.

    Sans comptage de locks ni tranche posée, la Maison ne l'a pas encore
    mesurée. Ce n'est pas « hors calibre », c'est « inconnu », et les deux ne
    se traitent pas pareil. */
export const calibreConnu = (p: Pick<PersonalPricing, 'lockCount' | 'band'>): boolean =>
  (p.lockCount ?? 0) > 0 || !!p.band;

export const estProposable = (
  sv: Service, p: PersonalPricing, venuesAcquises: number, aFamille = false,
  /* MND KIDS — 3 septembre 2026. Trois réponses, pas deux : une fiche sans date
     de naissance est une INCONNUE, pas une adulte. On la laisse passer et
     l'écran la signale, plutôt que de lui refuser le tarif enfant en silence.
     Par défaut « inconnu », pour que les appelants qui n'ont pas encore de tête
     ne se voient rien retirer. */
  kids: 'oui' | 'non' | 'inconnu' = 'inconnu',
  /* LA FENÊTRE APRÈS LA DERNIÈRE VENUE — 7 novembre 2026 (`fenetreApresVenue`).
     Absent = la règle n'est pas jugée (le comptoir, qui avertit mais
     n'interdit pas). Posé par toute surface de la CLIENTE : sa dernière venue
     (`null` = aucune), le rendez-vous choisi (`dateRdv`), sinon `aujourdhui`
     pour dire si la fenêtre est encore à venir. */
  fenetre?: { derniereVenue: string | null; dateRdv?: string | null; aujourdhui?: string | null },
): boolean =>
  /* ══ UN CALIBRE INCONNU NE VIDE PAS LA MAISON — 10 septembre 2026 ══
     « À chaque fois qu'un nouveau client s'inscrit sur Ma Couronne, il ne
     voit que les services MND Kids » (Yéman).

     `servesBand` refuse une prestation bornée à des calibres quand la tête
     n'a pas de tranche — et au COMPTOIR c'est juste : on ne cote pas un
     Micro sur une tête qu'on n'a pas comptée. Mais une inscrite de Ma
     Couronne n'a JAMAIS de comptage : le sien se fait au fauteuil, à sa
     première venue. Toutes les prestations à calibres disparaissaient donc,
     et il ne restait que celles qui n'en portent pas — les MND Kids, qui se
     tarifent aux paliers de locks. Une maison entière réduite à sa section
     enfants, sur l'écran de la personne qu'on veut accueillir.

     LA MAISON A DÉJÀ ÉCRIT CETTE RÈGLE POUR L'ÂGE : « un âge INCONNU ne
     restreint rien » (`catalogueDeLaTete`, 3 septembre). Elle vaut mot pour
     mot ici. Le calibre inconnu INFORME le prix — la prestation s'affiche au
     tarif du catalogue, « dès X F » — il ne retire rien de la carte.
     Mesurée et HORS de ses calibres, en revanche, elle disparaît toujours :
     là on sait, et proposer serait mentir. */
  /* ARCHIVÉE (10 octobre 2026) : fermée à la vente partout, jamais effacée. */
  sv.archived !== true
  && (servesBand(sv, bandForService(sv, p)) || !calibreConnu(p))
  && ouverteDesVenue(sv, venuesAcquises)
  && (!sv.reserveFamilles || aFamille)
  && (!sv.reserveEnfants || kids !== 'non')
  && (!sv.fenetreApresVenue || !fenetre
    || (fenetre.dateRdv
      ? dansLaFenetreDeVenue(sv.fenetreApresVenue, fenetre.dateRdv, fenetre.derniereVenue)
      : fenetreEncoreAtteignable(sv.fenetreApresVenue, fenetre.aujourdhui, fenetre.derniereVenue)));

/** L'AVERTISSEMENT DU TRÔNE — 7 novembre 2026. Une personne de la Maison peut
    toujours poser un pack hors de sa fenêtre (`fenetreApresVenue`) : elle est
    prévenue, jamais empêchée. `null` quand le pack n'a pas de fenêtre ou que le
    rendez-vous tombe dedans. La cliente, elle, n'a pas cette porte
    (`estProposable` avec sa fenêtre, et le serveur qui refuse). */
export const avertissementDeFenetre = (
  sv: Pick<Service, 'name' | 'fenetreApresVenue'>,
  dateRdv: string,
  derniereVenue: string | null,
): string | null => {
  const f = sv.fenetreApresVenue;
  if (!f || dansLaFenetreDeVenue(f, dateRdv, derniereVenue)) return null;
  const jj = (iso: string) => iso.split('-').reverse().join('/');
  return `${sv.name} : hors de la fenêtre de ${f.deSemaines} à ${f.aSemaines} semaines, `
    + (derniereVenue ? `dernière venue le ${jj(derniereVenue)}.` : 'aucune venue honorée avant ce rendez-vous.');
};

export const personalPriceXof = (sv: Service, p: PersonalPricing, catalogue?: readonly Service[], produits?: readonly { id: string; priceXof: number }[]): number => {
  /* SON PRIX FERME PASSE AVANT TOUT — avant le forfait, le calibre, le tarif au
     lock, le plancher, la longueur et le Juste Prix. C'est le sens même d'un
     prix convenu avec quelqu'un : rien de ce que la Maison recalcule ensuite
     n'a le droit de le déplacer. Le laisser passer après le coefficient, par
     exemple, l'aurait multiplié — et le montant écrit sur la fiche n'aurait
     plus été celui qu'elle paie. */
  const ferme = prixFixeDe(sv, p);
  if (ferme !== undefined) return ferme;
  if (catalogue) {
    const forfait = forfaitPriceXof(sv, p, catalogue, produits);
    /* PAS de Juste Prix ici : la composition est DÉJÀ au prix de la cliente
       (`forfaitPriceXof` somme des `personalPriceXof`, qui l'appliquent).
       Le multiplier encore l'appliquait DEUX FOIS — une cliente à ×0,5
       payait le quart au lieu de la moitié (attrapé par le harnais, 11 août). */
    if (forfait !== undefined) return forfait;
  }
  if (isFixedPrice(sv)) return sv.priceXof; // hors Juste Prix — prix catalogue ferme
  /* Hors de son calibre : on rend le prix catalogue, sans personnalisation.
     Calculer « 200 locks × 1 100 F » sur un Jumbo donnait 220 000 F pour les
     cinq créations à la fois — un prix identique du Jumbo au Nano, qui ne
     voulait rien dire. */
  const bande = bandForService(sv, p);
  /* Hors de son calibre : prix catalogue, sans personnalisation. */
  if (!servesBand(sv, bande)) return prixDeBase(sv, p);

  /* PRIX PAR CALIBRE — quand l'interrupteur du Catalogue le dit. Le plancher
     de la tranche EST le prix, pas un minimum ; le tarif au lock reste inscrit
     sur la fiche mais ne commande pas.

     Avant cette regle, le tarif au lock etait de toute facon inerte : a 100 F
     le lock, le plafond du calibre Medium donnait 18 000 F contre un plancher
     a 25 000 F. Le plancher gagnait partout sauf au-dela de 550 locks, et deux
     clientes a 105 et 180 locks payaient le meme prix sans que rien ne le dise. */
  /* Le Juste Prix EFFECTIF de cette prestation — ×1 hors de l'Atelier. */
  const justePrix = coefJustePrix(sv, p);
  if (tarifModeOf(sv) === 'calibre' && bande && sv.priceFloors?.[bande.id] !== undefined) {
    const parCalibre = sv.priceFloors[bande.id];
    return justePrix === 1 ? parCalibre : roundPrice(parCalibre * justePrix);
  }

  /* LE COMPTAGE COMMANDE, choisi explicitement au Catalogue : le prix est
     `locks x tarif`, sans plancher. Les `priceFloors` sont les prix PAR TRANCHE,
     pas des minimums — les appliquer ici annulerait le choix : a 100 F le lock,
     le plancher Medium a 25 000 F ecrasait les 12 500 F d'une tete a 125 locks,
     et basculer l'interrupteur ne changeait rien.

     En mode automatique (aucun choix pose), on garde le comportement historique
     — `max(comptage, plancher)` — pour ne pas deplacer un prix tout seul. */
  /* LE TARIF AU LOCK PEUT DÉPENDRE DE LA LONGUEUR (16 août) — le même lock ne
     coûte pas le même geste sur une couronne courte et sur une longue. Quand
     la grille de tarifs porte la longueur du rendez-vous, elle PRIME sur le
     tarif unique, et le prix affiché pour cette longueur devient le PLANCHER :
     le comptage ne fait jamais descendre sous ce que la Maison annonçait
     (décision de Yéman). Sans comptage, on retombe plus bas sur ce même prix —
     la tête pas encore comptée garde donc un prix connu. */
  const tarifLong = p.longueur ? sv.tarifLockParLongueur?.[p.longueur] : undefined;
  const plancherLong = p.longueur ? sv.prixParLongueur?.[p.longueur] : undefined;
  const auLock = tarifLong !== undefined
    ? (p.lockCount && p.lockCount > 0
      ? Math.max(locksAuTarif(sv, p.lockCount, p.longueur as LongueurId, tarifLong), plancherLong ?? 0)
      : undefined)
    : sv.tarifMode === 'lock'
      ? (p.lockCount && p.lockCount > 0 && sv.ratePerLock ? p.lockCount * sv.ratePerLock : undefined)
      : perLockPriceXof(sv, p.lockCount, bande);
  /* Pas d'arrondi au 500 sur un prix au lock non modulé : 113 locks font
     11 300 F, et l'arrondi commercial les transformerait en 11 500 F — un écart
     inventé sur chaque cliente dont le compte de locks n'est pas rond. L'arrondi
     ne revient que si le Juste Prix personnel entre en jeu et produit une décimale. */
  if (auLock !== undefined) return justePrix === 1 ? auLock : roundPrice(auLock * justePrix);
  /* UNE GRILLE PAR LONGUEUR REMPLACE LE MODÈLE (11 août 2026). WÈWÈ™ La
     Purification porte 25 000 F en Mi-Long — et l'interrupteur « suit le
     modèle » : pour une tête Nano (coef 2,5), l'écran annonçait 62 500 F.
     Deux graduations de taille s'empilaient, alors que la grille par longueur
     EST déjà celle de ce soin : trois prix SAISIS par la Maison, pas une base
     à multiplier. Dès qu'une prestation porte cette grille, le coefficient de
     tranche ne s'applique plus — ni sur le prix de la longueur choisie, ni
     sur le prix de repli quand la longueur n'est pas encore connue. Le Juste
     Prix personnel, lui, reste : c'est un accord par CLIENTE, pas une taille. */
  const grilleLongueur = !!sv.prixParLongueur && Object.keys(sv.prixParLongueur).length > 0;
  const modelCoef = !grilleLongueur && scalesWithModel(sv) && bande ? bande.coef : 1;
  /* PRIX PAR LONGUEUR — un prix SAISI, pas un calcul. Tant que le Juste Prix
     ne le module pas, il sort au franc près : l'arrondi commercial au 500 F a
     du sens sur un produit de multiplication, aucun sur un montant que la
     Maison a écrit elle-même. */
  const parLongueur = p.longueur ? sv.prixParLongueur?.[p.longueur] : undefined;
  if (parLongueur !== undefined && justePrix === 1) return parLongueur;
  return roundPrice(prixDeBase(sv, p) * modelCoef * justePrix);
};

/** Durée personnalisée d'une prestation — calée au quart d'heure, jamais nulle. */
export const personalDurationMin = (sv: Service, p: PersonalPricing): number => {
  /* La durée suit la longueur AVANT tout le reste : un soin Long ne prend pas
     45 minutes parce que la fiche annonce 45 minutes pour le Court. */
  const base = (p.longueur ? sv.dureeParLongueur?.[p.longueur] : undefined) ?? sv.durationMin;
  if (isFixedPrice(sv)) return base; // hors Juste Prix — durée annoncée
  const bande = bandForService(sv, p);
  /* VÈKPÈ™, une fiche pour toutes les tailles : la durée se lit au calibre, puis à la longueur. */
  const duCalibre = bande ? sv.dureeParCalibre?.[bande.id]?.[p.longueur ?? 'mi-long'] : undefined;
  if (duCalibre) return duCalibre;
  const c = scalesWithModel(sv) && bande ? bande.durCoef : 1;
  return Math.max(15, Math.round((base * c) / 15) * 15);
};

/** Répartit un TOTAL en parts entières proportionnelles à des poids — la dernière
    part absorbe l'arrondi pour que la somme égale EXACTEMENT le total. Sert à
    ventiler un prix (figé ou net) par prestation de façon IDENTIQUE au rendez-vous
    et à la facture : chacune pèse selon son prix personnalisé, jamais le catalogue.
    Poids nuls/absents → parts égales. */
export const splitByWeights = (total: number, weights: number[]): number[] => {
  const n = weights.length;
  if (n === 0) return [];
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  let acc = 0;
  return weights.map((w, i) => {
    if (i === n - 1) return total - acc; // la dernière solde le reste (somme exacte)
    const share = sum > 0 ? Math.round((total * Math.max(0, w)) / sum) : Math.round(total / n);
    acc += share;
    return share;
  });
};
