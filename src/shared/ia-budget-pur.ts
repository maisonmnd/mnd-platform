/* LE PLAFOND DES AGENTS — 11 octobre 2026.

   Choix de Yéman au sélecteur : les agents appellent Claude d'eux-mêmes
   (briefing du matin, lundi, vendredi, rapport du mois), « avec un plafond
   mensuel », 10 $ par mois. Au-delà, ils s'arrêtent et le disent.

   LE PRIX DE L'IA, UNE SEULE TABLE — 1er décembre 2026 (audit du Trône,
   A8, validé par Yéman : « Corriger le prix de l'IA, et voir toute la
   dépense »). La table d'avant, « relevée vers le haut », comptait Haiku 5.5
   dix fois trop cher, Opus 5.5 près de quatre fois, Sonnet 5.5 une fois et
   demie : le plafond de 120 $ de Perle se fermait bien avant 120 $ réels.
   Les prix sont désormais ceux du jour, relevés dans la référence de l'API
   de Claude (models.md, prompt-caching.md, model-migration.md) le 1er
   décembre 2026, en dollars par million de jetons : l'entrée, la sortie,
   le cache relu, le cache écrit pour cinq minutes (1,25 fois l'entrée) et
   pour une heure (2 fois). Chaque part de l'usage que Claude rend se compte
   à son prix (`coutDeLUsage`). Seul un modèle absent de la table se compte
   au plus cher de chaque colonne : le compteur atteint alors le plafond
   avant la facture, jamais après. La facture réelle se lit dans la console
   d'Anthropic.

   CETTE TABLE EST LA SEULE DE LA MAISON. Une fonction Edge n'importe rien
   du dépôt : le module se recopie ENTIER entre ses repères
   (`node scripts/copie-le-prix-de-l-ia.mjs`) dans le Centre de commande,
   la porte des chantiers de Perle, whatsapp-automate (Opale) et
   diagnostic-locks (sans ses `export`) ; reception-wa, tri-des-messages, variantes-wa et
   dictee-au-propre l'importent, et esbuild le regroupe.
   `verifie-le-prix-de-l-ia` crie si une copie diverge, si un regroupement a
   pris du retard, ou si un autre tarif réapparaît.

   Le mois se compte à l'heure de Cotonou. MODULE PUR. */

export const PLAFOND_PAR_DEFAUT_USD = 10;

/** Les prix d'un modèle, en dollars par million de jetons. `auDela` : la
    seconde grille d'un modèle dont le prix change avec la longueur de la
    demande (Haiku 5.5, au-delà de 100 000 jetons de demande, cache compris). */
export type PrixDUnModele = {
  entree: number; sortie: number; cacheLu: number; cacheEcrit: number; cacheEcritUneHeure: number;
  auDela?: { jetons: number; entree: number; sortie: number; cacheLu: number; cacheEcrit: number; cacheEcritUneHeure: number };
};

/** Dollars par million de jetons, chaque modèle que la Maison appelle, au
    1er décembre 2026. Le cache relu vaut 0,05 fois l'entrée sur Opus 5.5 et
    Sonnet 5.5, 0,1 fois ailleurs ; le cache écrit, 1,25 fois l'entrée pour
    cinq minutes, 2 fois pour une heure. */
export const PRIX_PAR_MILLION: Record<string, PrixDUnModele> = {
  'claude-opus-5-5': { entree: 4, sortie: 20, cacheLu: 0.2, cacheEcrit: 5, cacheEcritUneHeure: 8 },
  'claude-sonnet-5-5': { entree: 2, sortie: 10, cacheLu: 0.1, cacheEcrit: 2.5, cacheEcritUneHeure: 4 },
  /* Le rapide des chantiers de Perle, de la dictée, du tri, de la réception :
     deux grilles, selon la longueur de la demande. */
  'claude-haiku-5-5': {
    entree: 0.1, sortie: 0.5, cacheLu: 0.01, cacheEcrit: 0.125, cacheEcritUneHeure: 0.2,
    auDela: { jetons: 100_000, entree: 0.5, sortie: 2.5, cacheLu: 0.05, cacheEcrit: 0.625, cacheEcritUneHeure: 1 },
  },
  /* Les remplaçants encore nommés : le bilan rédigé, la suggestion de fiche, le Centre de commande. */
  'claude-opus-4-8': { entree: 5, sortie: 25, cacheLu: 0.5, cacheEcrit: 6.25, cacheEcritUneHeure: 10 },
  'claude-haiku-4-5-20251001': { entree: 1, sortie: 5, cacheLu: 0.1, cacheEcrit: 1.25, cacheEcritUneHeure: 2 },
};

/** Le plus cher de chaque colonne : le prix d'un modèle que la table ne connaît pas. */
const LE_PLUS_CHER: PrixDUnModele = Object.values(PRIX_PAR_MILLION).reduce<PrixDUnModele>((m, p) => {
  const g = p.auDela ?? p;
  return {
    entree: Math.max(m.entree, p.entree, g.entree), sortie: Math.max(m.sortie, p.sortie, g.sortie),
    cacheLu: Math.max(m.cacheLu, p.cacheLu, g.cacheLu), cacheEcrit: Math.max(m.cacheEcrit, p.cacheEcrit, g.cacheEcrit),
    cacheEcritUneHeure: Math.max(m.cacheEcritUneHeure, p.cacheEcritUneHeure, g.cacheEcritUneHeure),
  };
}, { entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, cacheEcritUneHeure: 0 });

/** L'usage que Claude rend avec chaque réponse (les champs de l'API). */
export type UsageDeClaude = {
  input_tokens?: number | null; output_tokens?: number | null;
  cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null;
  /** Le cache écrit, par durée ; absent, tout le cache écrit l'est pour cinq minutes. */
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
};

const nombreDeJetons = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Les prix d'un modèle pour une demande de cette longueur (entrée, cache
    écrit et cache relu ensemble). Inconnu : le plus cher de la table. */
export function prixDuModele(modele: string, jetonsDeLaDemande = 0): PrixDUnModele {
  const p = PRIX_PAR_MILLION[modele];
  if (!p) return LE_PLUS_CHER;
  return p.auDela && jetonsDeLaDemande > p.auDela.jetons ? p.auDela : p;
}

/** Le coût d'une réponse, en dollars, chaque part à son prix, arrondi au
    centième de cent supérieur. */
export function coutDeLUsage(modele: string, u: UsageDeClaude | null | undefined): number {
  if (!u) return 0;
  const entree = nombreDeJetons(u.input_tokens);
  const sortie = nombreDeJetons(u.output_tokens);
  const lu = nombreDeJetons(u.cache_read_input_tokens);
  const ecrit = nombreDeJetons(u.cache_creation_input_tokens);
  const uneHeure = Math.min(ecrit, nombreDeJetons(u.cache_creation?.ephemeral_1h_input_tokens));
  const p = prixDuModele(modele, entree + lu + ecrit);
  const brut = (entree * p.entree + sortie * p.sortie + lu * p.cacheLu + (ecrit - uneHeure) * p.cacheEcrit + uneHeure * p.cacheEcritUneHeure) / 1_000_000;
  return Math.ceil(Math.round(brut * 1e10) / 1e6) / 10_000;
}

/** Le coût d'un appel compté en jetons d'entrée et de sortie seulement. */
export function coutDeLAppel(modele: string, jetonsEntree: number, jetonsSortie: number): number {
  return coutDeLUsage(modele, { input_tokens: jetonsEntree, output_tokens: jetonsSortie });
}

/** « 2026-10 » : le mois à Cotonou. */
export function moisACotonou(d: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Porto-Novo', year: 'numeric', month: '2-digit' }).format(d).slice(0, 7);
  } catch {
    return d.toISOString().slice(0, 7);
  }
}

export type LigneDuCompteur = { usd: number; appels: number; entree: number; sortie: number };
export type Compteur = Record<string, LigneDuCompteur>;

export const depenseDuMois = (c: Compteur | null | undefined, mois: string): number => c?.[mois]?.usd ?? 0;

/** Un appel peut-il partir ? Le plafond se lit avant l'appel : à 10 $ pile,
    plus rien ne part. Un plafond absent ou abîmé vaut celui par défaut. */
export function peutAppeler(c: Compteur | null | undefined, mois: string, plafondUsd?: number): { oui: boolean; reste: number; plafond: number } {
  const plafond = Number.isFinite(plafondUsd) && (plafondUsd as number) > 0 ? (plafondUsd as number) : PLAFOND_PAR_DEFAUT_USD;
  const depense = depenseDuMois(c, mois);
  const reste = Math.max(0, Math.round((plafond - depense) * 10_000) / 10_000);
  return { oui: depense < plafond, reste, plafond };
}

/** Le compteur après un appel : une ligne par mois, rien d'autre ne bouge.
    `usd` : le coût déjà calculé sur l'usage entier (`coutDeLUsage`, le
    cache compris) ; absent, celui des seuls jetons d'entrée et de sortie. */
export function compteurApres(c: Compteur | null | undefined, mois: string, modele: string, entree: number, sortie: number, usd?: number): Compteur {
  const avant = c?.[mois] ?? { usd: 0, appels: 0, entree: 0, sortie: 0 };
  const cout = typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 ? usd : coutDeLAppel(modele, entree, sortie);
  return {
    ...(c ?? {}),
    [mois]: {
      usd: Math.round((avant.usd + cout) * 10_000) / 10_000,
      appels: avant.appels + 1,
      entree: avant.entree + Math.max(0, entree),
      sortie: avant.sortie + Math.max(0, sortie),
    },
  };
}
