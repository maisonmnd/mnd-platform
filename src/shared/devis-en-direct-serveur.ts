/* LE DEVIS EN DIRECT, VU DU TÉLÉPHONE — 22 novembre 2026.
   La page ne décide d'aucun montant : elle relit sa page au serveur à chaque
   geste (`devis-en-direct`), et c'est la fonction qui recalcule la pièce.
   Trois boutons, à ses mots, un par page : « Valider », « Oui, j'accepte le
   devis », « Oui, je confirme ma place ». */
import type { pageDuDevisEnDirect } from './devis-en-direct';

const URL_PROJET = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const CLE_ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const FONCTION_DU_DEVIS = 'devis-en-direct';

/** Ce que la fonction rend : la page, et rien d'autre. `recuXof` (16 décembre
    2026, contre-relecture A1, m5) : l'argent reçu pour ce devis que la Maison
    a mis de côté (il ne se pose pas tout seul) ; jamais montré comme payé. */
export type PageDuDevis = ReturnType<typeof pageDuDevisEnDirect> & { recuXof?: number };

/** Une erreur rend aussi la page relue (M5) : la page la prend à la place de l'ancienne. */
export type ReponseDuDevis = { ok?: boolean; error?: string; version?: string; page?: PageDuDevis; deja?: boolean };

async function appel(corps: Record<string, unknown>): Promise<ReponseDuDevis> {
  if (!URL_PROJET) return { error: 'hors_ligne' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: 'hors_ligne' };
  try {
    const r = await fetch(`${URL_PROJET}/functions/v1/${FONCTION_DU_DEVIS}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CLE_ANON, Authorization: `Bearer ${CLE_ANON}` },
      body: JSON.stringify(corps),
    });
    return (await r.json().catch(() => ({ error: `http_${r.status}` }))) as ReponseDuDevis;
  } catch {
    return { error: 'reseau' };
  }
}

export const lisLeDevis = (jeton: string) => appel({ action: 'lire', jeton });
/** `version` : la marque de l'offre qu'elle a lue (Rubis, 18 décembre 2026).
    Un devis ajusté depuis par la Maison se relit avant de se valider. */
export const valideLeDevis = (jeton: string, modele: string, options: string[], version?: string) =>
  appel({ action: 'valider', jeton, modele, options, ...(version ? { version } : {}) });
export const accepteLeDevis = (jeton: string) => appel({ action: 'accepter', jeton });
export const confirmeLaPlace = (jeton: string, jour: string, heure: string) => appel({ action: 'confirmer', jeton, jour, heure });
/** L'ACOMPTE EN LIGNE — 23 novembre 2026. La page ne dit qu'une chose : la
    transaction KkiaPay qu'elle vient de faire. La fonction la relit chez
    KkiaPay et calcule le montant elle-même. */
export const paieLAcompte = (jeton: string, transactionId: string) => appel({ action: 'payer', jeton, transactionId });
/** « Je règle à l'accueil » : la place se confirme sans argent. */
export const regleraALAccueil = (jeton: string) => appel({ action: 'accueil', jeton });

/** Ce que la page dit d'un refus, en clair. */
export const DIT_DU_DEVIS: Record<string, string> = {
  lien: 'Ce lien est incomplet. Demandez-en un nouveau à la Maison.',
  lien_introuvable: 'Ce devis n’est plus là. Demandez-en un nouveau à la Maison.',
  choix: 'Ce choix n’est plus celui du devis. Relisez-le, ou écrivez à la Maison.',
  devis_change: 'La Maison vient d’ajuster votre devis. Relisez-le, puis validez.',
  pas_valide: 'Validez d’abord vos choix : le devis se lit avant de s’accepter.',
  deja_accepte: 'Ce devis est déjà accepté : écrivez à la Maison pour le changer.',
  place: 'Cette place n’est plus proposée. Choisissez-en une autre.',
  /* SA PROPRE DATE (3 décembre 2026) : ce que le serveur refuse d'un jour choisi par elle. */
  place_passee: 'Cette heure est déjà passée. Choisissez-en une autre.',
  place_trop_loin: 'La Maison ne réserve pas encore si loin. Choisissez une date plus proche.',
  jour_ferme: 'La Maison est fermée ce jour-là. Choisissez-en un autre.',
  heure_hors_ouverture: 'Le rituel ne tient pas dans les heures d’ouverture ce jour-là. Choisissez une autre heure.',
  pas_accepte: 'Acceptez d’abord le devis : la place vient après.',
  pas_place: 'Choisissez d’abord votre place : l’acompte la confirme.',
  /* Vrai dans les deux cas (contre-relecture A1, M5) : le paiement court mis
     de côté à la Maison, ou resté chez KkiaPay faute de preuve qu'il est le sien. */
  montant: 'Ce paiement ne couvre pas l’acompte du devis. Il n’est pas perdu : la Maison le vérifie et vous écrit. Ne payez pas une seconde fois.',
  echec: 'KkiaPay n’a pas confirmé ce paiement. Vous pouvez recommencer, ou régler à l’accueil.',
  deja: 'Cet acompte est déjà réglé.',
  /* LES PAIEMENTS EN LIGNE SE POSENT (16 décembre 2026, les Portes du paiement, A1) :
     l'argent reçu n'est jamais perdu ; ces mots le lui disent, sans l'inviter à payer deux fois.
     Après un débit réussi, jamais « Réessayez » (contre-relecture A1, M5). */
  paiement_a_ranger: 'Votre paiement est bien reçu. La Maison le vérifie et vous écrit.',
  paiement_en_cours: 'Votre paiement est bien reçu : il se pose sur votre devis dans quelques minutes. Ne payez pas une seconde fois.',
  transaction_deja_utilisee: 'Ce paiement appartient déjà à une autre pièce de la Maison. Écrivez à la Maison.',
  pas_pour_cette_piece: 'KkiaPay rattache ce paiement à une autre pièce de la Maison, pas à ce devis. Il n’est pas perdu : écrivez à la Maison.',
  avant_la_piece: 'Ce paiement date d’avant ce devis : il ne peut pas le régler. Écrivez à la Maison si c’est une erreur.',
  transaction_introuvable: 'KkiaPay ne retrouve pas ce paiement. Si votre compte a été débité, écrivez à la Maison avec le reçu de KkiaPay ; sinon, vous pouvez recommencer, ou régler à l’accueil.',
  trop_d_essais: 'Trop d’essais de paiement sur ce devis : la page se repose une heure. Un paiement déjà fait n’est pas perdu : la Maison le vérifie et vous écrit.',
  kkiapay: 'KkiaPay ne répond pas pour l’instant. Si votre paiement est passé, il n’est pas perdu : la Maison le vérifie et vous écrit. Ne payez pas une seconde fois.',
  ecriture: 'La Maison écrivait sur ce devis au même instant. Réessayez dans un moment.',
  trop: 'Beaucoup de demandes d’un coup. Réessayez dans un instant.',
  reseau: 'Pas de réseau pour l’instant. Réessayez dans un moment.',
  hors_ligne: 'Pas de réseau pour l’instant. Réessayez dans un moment.',
};
export const ditLeRefus = (e?: string): string => DIT_DU_DEVIS[e ?? ''] ?? 'La page ne répond pas pour l’instant. Réessayez dans un moment.';

/** LE REFUS D'UN PAIEMENT (contre-relecture A1, M5) : KkiaPay a peut-être déjà
    débité son compte. Les refus qui disent « Réessayez » ailleurs (le réseau,
    la limite par adresse, une page muette) se disent ici sans l'inviter à
    payer deux fois ; tout code inconnu aussi. */
const PAIEMENT_PAS_ENCORE_VERIFIE = 'Votre paiement n’a pas encore pu être vérifié. S’il est passé, il n’est pas perdu : la Maison le vérifie et vous écrit. Ne payez pas une seconde fois.';
const DIT_DU_PAIEMENT: Record<string, string> = {
  trop: PAIEMENT_PAS_ENCORE_VERIFIE, reseau: PAIEMENT_PAS_ENCORE_VERIFIE, hors_ligne: PAIEMENT_PAS_ENCORE_VERIFIE, ecriture: PAIEMENT_PAS_ENCORE_VERIFIE,
};
export const ditLeRefusDuPaiement = (e?: string): string => DIT_DU_PAIEMENT[e ?? ''] ?? DIT_DU_DEVIS[e ?? ''] ?? PAIEMENT_PAS_ENCORE_VERIFIE;

/** L'argent reçu et mis de côté, dit à part (m5) : jamais comme payé. */
export const ditLArgentRecu = (recuXof: number): string =>
  `Votre paiement de ${Math.round(recuXof).toLocaleString('fr-FR').replace(/ | /g, ' ')} F est bien reçu. La Maison le vérifie et vous écrit.`;
