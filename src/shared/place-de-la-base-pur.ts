/* ── LA PLACE DE LA BASE — 1er décembre 2026 ─────────────────────────
   « Libérer la base avant son plafond de 500 Mo » (audit du Trône, A2,
   validé par Yéman). Au-delà de 500 Mo, le plan gratuit de Supabase passe
   la base en LECTURE SEULE : plus aucun rendez-vous, plus aucun paiement ne
   s'enregistre. Le 1er décembre elle pesait 329 Mo, dont 128 Mo pour le
   seul journal des gestes ; 0263 en rend une centaine.

   La base dit son poids par `place_de_la_base()` (0263) : la somme des bases
   du serveur (un compte large, jamais en dessous de ce que Supabase peut
   compter) et ses trois tables les plus lourdes, par leur nom. Aucune
   donnée personnelle.

   Deux lecteurs, une seule règle, ici :
     - Système › Paramètres (la direction) : une ligne, en rouge à 400 Mo ;
     - le Conseil du matin (Saphir, 7 h, à la direction) : un point qui
       presse à 400 Mo, chaque matin tant que la base ne s'est pas allégée.
   L'équipe n'en entend jamais parler : ce n'est pas son affaire.

   Les Mo sont ceux de Postgres et de l'écran de Supabase (1 Mo = 1 048 576
   octets). Si Supabase comptait en Mo décimaux, le plafond tomberait à
   477 de ces Mo : l'alerte de 400 laisse encore plus de 75 Mo de marge.

   Module PUR : ni Supabase, ni DOM (il entre aussi dans la fonction
   `conseil-du-matin`). */

export const OCTETS_PAR_MO = 1024 * 1024;
/** Le plafond du plan gratuit : au-delà, la base ne s'écrit plus. */
export const PLAFOND_DE_LA_BASE_MO = 500;
/** Le seuil d'alerte validé par Yéman (A2) : la direction est prévenue. */
export const ALERTE_DE_LA_BASE_MO = 400;

/** Ce que rend `place_de_la_base()`. */
export type PlaceDeLaBase = {
  octets?: unknown;
  lourdes?: unknown;
};

export type LigneDeLaPlace = {
  texte: string;
  /** À partir de 400 Mo : la ligne passe en rouge, le Conseil le dit. */
  alerte: boolean;
  /** À partir de 500 Mo : la base ne s'écrit plus. */
  pleine: boolean;
  mo: number;
};

/** Le poids en Mo entiers, ou null si la base n'a rien dit de lisible. */
export function moDeLaBase(p: PlaceDeLaBase | null | undefined): number | null {
  const o = typeof p?.octets === 'number' ? p.octets : typeof p?.octets === 'string' && /^\d{1,15}$/.test(p.octets) ? Number(p.octets) : NaN;
  if (!Number.isFinite(o) || o <= 0) return null;
  return Math.round(o / OCTETS_PAR_MO);
}

/** Les tables que la direction connaît, dites en français. */
const NOMS_DES_TABLES: Record<string, string> = {
  'public.journal_gestes': 'le journal des gestes',
  'public.sauvegardes_nuit': 'les clichés de nuit',
  'public.traces': 'les traces',
  'cron.job_run_details': 'le registre des tâches du serveur',
  'public.messages_wa': 'les messages WhatsApp',
};

/** La plus lourde, par son nom (jamais un texte libre de la base). */
export function laPlusLourde(p: PlaceDeLaBase | null | undefined): string | null {
  const l = Array.isArray(p?.lourdes) ? p.lourdes[0] : null;
  if (!l || typeof l !== 'object') return null;
  const nom = String((l as { nom?: unknown }).nom ?? '');
  const octets = Number((l as { octets?: unknown }).octets);
  if (!/^[a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62}$/.test(nom) || !Number.isFinite(octets) || octets <= 0) return null;
  const dit = NOMS_DES_TABLES[nom] ?? `la table ${nom.replace(/^public\./, '')}`;
  return `${dit}, ${Math.round(octets / OCTETS_PAR_MO)} Mo`;
}

/** La ligne de Système › Paramètres. Null quand la base n'a rien dit
    (avant 0263, hors direction) : on se tait plutôt que d'inventer. */
export function ligneDeLaPlace(p: PlaceDeLaBase | null | undefined): LigneDeLaPlace | null {
  const mo = moDeLaBase(p);
  if (mo === null) return null;
  const part = Math.round((mo / PLAFOND_DE_LA_BASE_MO) * 100);
  const tete = `Place de la base : ${mo} Mo sur les ${PLAFOND_DE_LA_BASE_MO} du plan gratuit (${part} %).`;
  const lourde = laPlusLourde(p);
  if (mo >= PLAFOND_DE_LA_BASE_MO) {
    return {
      texte: `${tete} Elle est pleine : Supabase la passe en lecture seule, plus aucun rendez-vous ni paiement ne s’enregistre. Il faut libérer de la place tout de suite.${lourde ? ` Le plus lourd : ${lourde}.` : ''}`,
      alerte: true, pleine: true, mo,
    };
  }
  if (mo >= ALERTE_DE_LA_BASE_MO) {
    return {
      texte: `${tete} Au-delà de ${PLAFOND_DE_LA_BASE_MO} Mo, elle passe en lecture seule : plus aucun rendez-vous ni paiement ne s’enregistre.${lourde ? ` Le plus lourd : ${lourde}.` : ''}`,
      alerte: true, pleine: false, mo,
    };
  }
  return { texte: tete, alerte: false, pleine: false, mo };
}

/** Le point du Conseil du matin, à partir de 400 Mo ; null en dessous. */
export function alerteDuMatin(p: PlaceDeLaBase | null | undefined): string | null {
  const l = ligneDeLaPlace(p);
  if (!l || !l.alerte) return null;
  return l.pleine
    ? `La base est pleine (${l.mo} Mo sur ${PLAFOND_DE_LA_BASE_MO}) : plus aucun rendez-vous ni paiement ne s’enregistre. Système › Paramètres en dit le détail.`
    : `La base pèse ${l.mo} Mo sur ${PLAFOND_DE_LA_BASE_MO} : au-delà, plus aucun rendez-vous ni paiement ne s’enregistre. Système › Paramètres en dit le détail.`;
}
