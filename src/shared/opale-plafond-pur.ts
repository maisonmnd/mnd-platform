import { coutDeLUsage, type UsageDeClaude } from './ia-budget-pur';

/* LE PLAFOND ET LE FREIN D'OPALE — 1er décembre 2026 (audit du Trône, A8,
   validé par Yéman : « Corriger le prix de l'IA, et voir toute la
   dépense »).

   Opale répond sur le WhatsApp de la Maison avec Claude Opus 5.5, le plus
   cher des modèles de la Maison, jusqu'à six allers et retours d'outils par
   message. Elle n'avait ni plafond du mois ni frein par numéro, et sa
   dépense n'entrait pas au livre des crédits.

   ① LE PLAFOND DU MOIS est celui que la direction règle pour Opale dans le
      livre des crédits (Pilotage › Les assistants, « Régler les plafonds » :
      `mnd_settings.livreDesCredits.plafonds.opale`), lu exactement comme le
      livre le lit (de 0 à 200 $, au centime ; sinon celui par défaut). Au
      plafond pile, Opale se tait jusqu'au 1er : l'automate en réserve prend
      chaque tour, comme si la direction l'avait choisi dans « Qui répond sur
      WhatsApp » (son interrupteur à lui décide qui il sert). La direction le
      sait une fois dans le mois (push-notify, mode direction).
   ② LE FREIN DU NUMÉRO : au plus N messages d'Opale à un même numéro dans
      l'heure qui précède (`mnd_opale.parHeure`, de 2 à 40). Au-delà,
      l'automate en réserve prend le tour ; s'il ne sert pas ce numéro,
      l'équipe est prévenue du message comme de tout message qu'aucun
      automate ne prend. Les 40 messages par numéro et par 24 heures tiennent
      toujours.
   ③ SON COMPTE DU MOIS (`mnd_opale_compte`), au prix de la table unique
      (ia-budget-pur) : appels, jetons d'entrée, de sortie, de cache relu et
      de cache écrit, dollars. Le livre des crédits le rend à Opale.

   LES DÉFAUTS, À VALIDER PAR YÉMAN (relevé de la base du 1er décembre 2026,
   en lecture seule, des comptes et rien d'autre) : en novembre, Opale a
   coûté 7,92 $ pour 252 appels à Claude, du 4 au 30 (ses prix étaient déjà
   justes) ; 25 $, trois fois ce mois, laissent passer un mois de fêtes
   chargé et arrêtent une boucle bien avant qu'elle ne mange l'enveloppe de
   200 $. Sur les trente derniers jours, le numéro le plus servi a reçu 8
   messages d'Opale dans une même heure (un numéro 7, trois numéros 6) :
   12 par heure n'aurait arrêté aucune vraie conversation.

   MODULE PUR, recopié entre ses repères dans whatsapp-automate ;
   verifie-le-prix-de-l-ia confronte la copie. Le plafond par défaut est
   aussi celui du livre (PLAFONDS_PAR_DEFAUT.opale, maison-intelligente-pur) :
   le même banc les compare. */
/* ⟨opale-plafond⟩ */
/** Le plafond du mois d'Opale, en dollars, quand la direction n'en règle pas. */
export const PLAFOND_D_OPALE_PAR_DEFAUT_USD = 25;
/** La borne du livre : un plafond se règle de 0 à 200 $, l'enveloppe du mois. */
export const PLAFOND_D_OPALE_AU_PLUS_USD = 200;
/** Le frein du numéro : messages d'Opale à un même numéro dans l'heure. */
export const MESSAGES_D_OPALE_PAR_HEURE_PAR_DEFAUT = 12;
export const MESSAGES_D_OPALE_PAR_HEURE_MIN = 2;
export const MESSAGES_D_OPALE_PAR_HEURE_MAX = 40;
export const HEURE_DU_FREIN_MS = 3_600_000;
/** Son compte du mois, dans `documents` (une clé par mois). */
export const CLE_DU_COMPTE_D_OPALE = 'mnd_opale_compte';
/** La ligne qui garde le mois déjà dit à la direction : une fois par mois. */
export const CLE_DU_PLAFOND_D_OPALE = 'mnd_opale_plafond';
/** Où la notification mène : le livre des crédits. */
export const ADRESSE_DU_PLAFOND_D_OPALE = '/trone/#/assistants';

export type ModeDeLAutomateEnReserve = 'eteint' | 'essai' | 'ouvert';
export type LigneDuCompteDOpale = { appels: number; entree: number; sortie: number; cacheLu: number; cacheEcrit: number; usd: number };

const positif = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Le plafond réglé, lu comme le livre le lit (`plafondsComplets`) : un
    nombre de 0 à 200 $, au centime ; sinon celui par défaut. Zéro est
    permis : Opale se tait tout le mois. */
export function plafondDOpale(livre: unknown): number {
  const v = (livre as { plafonds?: Record<string, unknown> } | null | undefined)?.plafonds?.opale;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= PLAFOND_D_OPALE_AU_PLUS_USD
    ? Math.round(v * 100) / 100
    : PLAFOND_D_OPALE_PAR_DEFAUT_USD;
}

/** Le frein réglé (`mnd_opale.parHeure`) : un entier ramené de 2 à 40 ;
    absent ou illisible, 12. */
export function freinDOpale(reglage: unknown): number {
  const v = (reglage as { parHeure?: unknown } | null | undefined)?.parHeure;
  if (typeof v !== 'number' || !Number.isFinite(v)) return MESSAGES_D_OPALE_PAR_HEURE_PAR_DEFAUT;
  return Math.min(MESSAGES_D_OPALE_PAR_HEURE_MAX, Math.max(MESSAGES_D_OPALE_PAR_HEURE_MIN, Math.round(v)));
}

/** Ce qu'elle a dépensé ce mois-là, en dollars ; un compte abîmé vaut zéro. */
export function depenseDOpale(compte: unknown, mois: string): number {
  const l = (compte as Record<string, { usd?: unknown } | undefined> | null | undefined)?.[mois];
  return Math.round(positif(l?.usd) * 10_000) / 10_000;
}

/** Se tait-elle ce mois-ci ? À son plafond pile, oui. */
export function opaleAuPlafond(o: { compte: unknown; livre: unknown; mois: string }): { auPlafond: boolean; depenseUsd: number; plafondUsd: number } {
  const plafondUsd = plafondDOpale(o.livre);
  const depenseUsd = depenseDOpale(o.compte, o.mois);
  return { auPlafond: depenseUsd >= plafondUsd, depenseUsd, plafondUsd };
}

/** Le frein tient : ses messages à ce numéro dans l'heure l'atteignent. */
export const opaleFreinee = (dansLHeure: number, frein: number): boolean => positif(dansLHeure) >= frein;

/** Le compte après des réponses de Claude : chaque usage au prix de la
    table unique, chaque jeton à sa colonne. Les autres mois, et ce que la
    ligne du mois porte d'autre, ne bougent pas. */
export function compteDOpaleApres(tout: unknown, mois: string, modele: string, usages: readonly (UsageDeClaude | null | undefined)[]): Record<string, unknown> {
  const avant = (tout && typeof tout === 'object' && !Array.isArray(tout) ? tout : {}) as Record<string, unknown>;
  const lu = (avant[mois] && typeof avant[mois] === 'object' ? avant[mois] : {}) as Record<string, unknown>;
  const m: LigneDuCompteDOpale = {
    appels: positif(lu.appels), entree: positif(lu.entree), sortie: positif(lu.sortie),
    cacheLu: positif(lu.cacheLu), cacheEcrit: positif(lu.cacheEcrit), usd: positif(lu.usd),
  };
  for (const u of usages) {
    m.appels += 1;
    m.entree += positif(u?.input_tokens);
    m.sortie += positif(u?.output_tokens);
    m.cacheLu += positif(u?.cache_read_input_tokens);
    m.cacheEcrit += positif(u?.cache_creation_input_tokens);
    m.usd = Math.round((m.usd + coutDeLUsage(modele, u)) * 10_000) / 10_000;
  }
  return { ...avant, [mois]: { ...lu, ...m } };
}

const MOIS_DU_PLAFOND = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dollarsDuPlafond = (v: number): string => `${v < 10 ? v.toFixed(2).replace('.', ',') : String(Math.round(v))} $`;

/** Le mot à la direction, une fois dans le mois : ce qu'elle a dépensé, qui
    répond jusqu'au 1er, où relever le plafond. Écrit par le code. */
export function motDuPlafondDOpale(o: { plafondUsd: number; depenseUsd: number; mois: string; automate: ModeDeLAutomateEnReserve }): { titre: string; corps: string } {
  const [annee, m] = String(o.mois).split('-');
  const moisDit = `${MOIS_DU_PLAFOND[Number(m) - 1] ?? ''} ${annee ?? ''}`.trim();
  const ensuite = o.automate === 'ouvert'
    ? 'jusqu’au 1er, l’automate en réserve répond à sa place.'
    : `jusqu’au 1er, elle se tait, et l’automate en réserve est ${o.automate === 'eteint' ? 'éteint' : 'en essai'} : l’équipe répond à la main.`;
  return {
    titre: 'Opale a atteint son plafond du mois',
    corps: `${dollarsDuPlafond(o.depenseUsd)} sur ${dollarsDuPlafond(o.plafondUsd)} en ${moisDit} : ${ensuite} Le plafond se relève dans Les assistants.`,
  };
}
/* ⟨/opale-plafond⟩ */
