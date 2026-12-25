/* LA PAGE « RÉGLER SA SÉANCE » PARLE À SA FONCTION — 25 octobre 2026.
   La cliente n'a pas de compte : la fonction Edge `regler-la-seance` (Verify
   JWT éteint) lit le lien et pose le règlement. Le montant se décide au
   serveur, jamais ici. Voir regler-la-seance-pur.ts. */
import type { EtatDuLien } from './regler-la-seance-pur';

const URL_PROJET = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const CLE_ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const FONCTION_DU_REGLEMENT = 'regler-la-seance';

export type PageDuLien = {
  etat: EtatDuLien;
  prenom: string;
  maitre: string;
  jour: string;
  lignes: { label: string; montantXof: number; produitId?: string }[];
  totalXof: number;
  recuXof: number;
  resteXof: number;
  /** Le geste offert par la Maison, déjà retranché du total (22 novembre 2026). */
  gesteXof?: number;
  pourboire: boolean;
  reference: string;
  branchId: string;
  tapgo?: { parametre: string; totalXof: number };
  /** Le foyer (28 octobre 2026) : chaque tête, son jour, ses lignes, son reste. */
  tetes?: { prenom: string; jour: string; lignes: { label: string; montantXof: number; produitId?: string }[]; resteXof: number }[];
  /** ON VIENT DU LIEN DE L'INVITÉE (23 novembre 2026) : la page ne propose
      pas, à son tour, de « régler à deux ». */
  parInvitee?: boolean;
  /** SA PROCHAINE PLACE (23 novembre 2026) : proposée par la Maison, à la
      sortie du sceau. */
  prochainRituel?: { jour: string; heure: string; autres?: { jour: string; heure: string }[]; reponse?: 'confirmee' | 'plus-tard'; retenue?: { jour: string; heure: string } };
  /** LE JETON DE SES ÉTOILES (23 novembre 2026) : quand la Maison a déjà
      déposé sa demande d'avis pour cette pièce, la page ouvre le vrai
      bouton ; sinon elle dit « ce soir ». */
  etoilesJeton?: string;
  /** L'invitée qu'elle a nommée, et quand (le Trône le voit aussi). */
  invitee?: { nom: string; le: string };
  /** Elle a terminé elle-même (6 novembre 2026) : sa pièce se prépare au Trône, la page attend. */
  enPreparation?: boolean;
  /** Régler avant et après (7 novembre 2026) : un rendez-vous SANS PIÈCE que
      Ma Couronne a ouvert, réglé d'avance ou après coup, sur lui-même. */
  sansPiece?: 'avance' | 'apres';
  /** Les frais MTN offerts par la Maison (Portes du paiement, VS, 16 décembre
      2026) : la direction les a offerts sur ce rendez-vous ; Payer par MTN ne
      les ajoute pas. KkiaPay garde les siens. */
  fraisMtnOfferts?: boolean;
  /** LA PORTE D'UNE PIÈCE (17 décembre 2026, les Portes du paiement, vague E) :
      le lien d'une facture seule, avec ou sans rendez-vous. La page n'y
      propose ni la Gamme, ni le règlement à deux, ni le sceau, ni la place
      suivante : ils tiennent au rendez-vous. */
  porte?: 'piece';
};

/** `accordADemander` (26 novembre 2026, 2026-11-26-b) : la question des
    nouvelles se pose à sa fiche ; `lire` le dit à côté de la page, jamais la
    réponse déjà là. */
/** `enVerification` (relecture A6, 1er décembre 2026) : un paiement réussi
    chez KkiaPay pour ce lien, que la pièce ne porte pas encore ; tant qu'il
    est là, aucune fenêtre KkiaPay ne se rouvre (`avantDeRouvrir`). */
export type Reponse = { ok?: boolean; error?: string; version?: string; page?: PageDuLien; accordADemander?: boolean; enVerification?: { montantXof: number }; [k: string]: unknown };

/* LE MERCI EN VOL (relecture A6, 1er décembre 2026). Avant d'ouvrir KkiaPay,
   la page (ou la fenêtre KkiaPay du Trône) note ici le merci qu'elle a
   choisi et le reste qu'elle affichait ; chaque lecture du lien les porte
   ensuite au serveur. Si la fenêtre se referme et que le paiement aboutit
   sur son téléphone, le filet de la fonction le pose dès la lecture
   suivante, avec ce merci — sans attendre, donc sans laisser la page dire
   « à régler » pendant que l'argent est déjà parti. */
const choixEnVol = new Map<string, { pourboireXof?: number; resteVuXof?: number }>();
export const noteLeChoix = (jeton: string, choix: { pourboireXof?: number; resteVuXof?: number }): void => { choixEnVol.set(jeton, choix); };
const champsDuChoix = (choix: { pourboireXof?: number; resteVuXof?: number } | undefined) => ({
  ...(choix && Number(choix.pourboireXof) > 0 ? { pourboireXof: Math.round(Number(choix.pourboireXof)) } : {}),
  ...(choix && choix.resteVuXof !== undefined && Number.isFinite(Number(choix.resteVuXof)) ? { resteVuXof: Math.round(Number(choix.resteVuXof)) } : {}),
});

async function appel(corps: Record<string, unknown>): Promise<Reponse> {
  if (!URL_PROJET) return { error: 'hors_ligne' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: 'hors_ligne' };
  try {
    const r = await fetch(`${URL_PROJET}/functions/v1/${FONCTION_DU_REGLEMENT}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CLE_ANON, Authorization: `Bearer ${CLE_ANON}` },
      body: JSON.stringify(corps),
    });
    return (await r.json().catch(() => ({ error: `http_${r.status}` }))) as Reponse;
  } catch {
    return { error: 'reseau' };
  }
}

export const lisLeLien = (jeton: string) => appel({ action: 'lire', jeton, ...champsDuChoix(choixEnVol.get(jeton)) });
/** LA VEILLE DU TRÔNE (seconde relecture A6, 1er décembre 2026) : le QR du
    Trône relit le lien pour voir « réglé », sans rien poser (un paiement
    posé sans le merci qu'elle avait choisi rangeait ce merci « à
    rapprocher »), et sur son propre seau : ses lectures n'épuisent plus
    celles de la page cliente sur le Wi-Fi de la Maison. */
export const veilleLeLien = (jeton: string) => appel({ action: 'veiller', jeton });
/** LA GAMME AU FAUTEUIL — 23 novembre 2026. Elle voit les produits de sa
    maison (geste: 'lire'), en ajoute un ('ajouter'), le retire. Les prix
    et les noms viennent du catalogue au serveur ; la page ne dit qu'un
    identifiant. */
export const laGamme = (jeton: string) => appel({ action: 'gamme', jeton, geste: 'lire' });
export const ajouteALaGamme = (jeton: string, produitId: string) => appel({ action: 'gamme', jeton, geste: 'ajouter', produitId });
export const retireDeLaGamme = (jeton: string, produitId: string) => appel({ action: 'gamme', jeton, geste: 'retirer', produitId });
export const rattrapeLeLien = (jeton: string) => appel({ action: 'rattraper', jeton, ...champsDuChoix(choixEnVol.get(jeton)) });
/** UNE SEULE PORTE (1er décembre 2026, A6) : la page dit le merci qu'elle a
    choisi et le reste qu'elle affichait ; la base en juge, sous le verrou de
    la pièce. Sans merci dit, ce qui dépasse le reste est « à rapprocher »,
    jamais un pourboire deviné. Une fonction d'avant ignore ces deux champs. */
export const regleLeLien = (jeton: string, transactionId: string, choix?: { pourboireXof?: number; resteVuXof?: number }) =>
  appel({ action: 'regler', jeton, transactionId, ...champsDuChoix(choix ?? choixEnVol.get(jeton)) });
/** LE SCEAU POSÉ — 22 novembre 2026. La page dit le moyen qu'elle a choisi ;
    la fonction le note sur le lien, le Trône voit « Elle règle » à l'instant.
    Ni montant, ni nom : l'argent ne s'écrit qu'à la confirmation de MTN ou de
    KkiaPay (`regleLeLien`). */
export const poseLeSceau = (jeton: string, moyen: string) => appel({ action: 'sceau', jeton, moyen });
/** LA FENÊTRE SANS SUITE (25 décembre 2026) : refermée, refusée ou jamais
    ouverte, la page le dit au serveur, qui l'écrit sur le lien. Le Trône le
    lit ; rien d'autre ne s'écrit. */
export const noteLaFenetre = (jeton: string, issue: 'fermee' | 'echec' | 'panne', moyen: string, dit?: string) =>
  appel({ action: 'fenetre', jeton, issue, moyen, ...(dit ? { dit } : {}) });
/** RÉGLER À DEUX — 23 novembre 2026. Elle nomme son invitée ; la fonction
    tire un nouveau jeton pour elle (le précédent s'éteint) et rend ce jeton. */
export const inviteAUnePart = (jeton: string, nom: string) => appel({ action: 'inviter', jeton, nom });
/** SA PROCHAINE PLACE — 23 novembre 2026. geste : « confirmer » la place
    proposée, « choisir » une des autres (jour et heure donnés), ou
    « plus-tard ». Une réponse ne se réécrit pas. */
export const repondsAuProchainRituel = (jeton: string, geste: 'confirmer' | 'choisir' | 'plus-tard', place?: { jour: string; heure: string }) =>
  appel({ action: 'prochain', jeton, geste, ...(place ? { jour: place.jour, heure: place.heure } : {}) });
/** L'ACCORD DES NOUVELLES — 26 novembre 2026. Sa réponse (« Oui, volontiers »
    ou « Non merci »), écrite par la fonction sur la fiche du rendez-vous de
    ce jeton, jamais par-dessus une réponse déjà là. */
export const repondsAuxNouvelles = (jeton: string, oui: boolean) => appel({ action: 'nouvelles', jeton, oui });

/** La version que la fonction dit (GET, sans clé de service), ou '' si elle
    n'est pas encore posée : le Trône n'envoie le lien que quand elle répond. */
let versionLue: Promise<string> | null = null;
export function versionDuReglement(): Promise<string> {
  if (versionLue) return versionLue;
  versionLue = (async () => {
    if (!URL_PROJET) return '';
    try {
      const r = await fetch(`${URL_PROJET}/functions/v1/${FONCTION_DU_REGLEMENT}`, { headers: { apikey: CLE_ANON, Authorization: `Bearer ${CLE_ANON}` } });
      if (!r.ok) return '';
      const j = (await r.json().catch(() => ({}))) as { version?: string };
      return String(j.version ?? '');
    } catch {
      return '';
    }
  })();
  /* Un échec ne se garde pas : la prochaine fin de séance redemande. */
  void versionLue.then((v) => { if (!v) versionLue = null; });
  return versionLue;
}

/** La fonction répond, et sait régler une séance après coup (lot 1). */
export const saitRegler = (v: string): boolean => v >= '2026-10-25-a';

/** Elle sait régler un foyer d'un seul paiement (28 octobre 2026). */
export const saitReglerLeFoyer = (v: string): boolean => v >= '2026-10-28-a';

/** Elle sait régler le point d'un compte sur PLUSIEURS jours : chaque ligne
    porte son jour, chaque prénom une fois (28 octobre 2026, 2026-10-28-b).
    Avant elle, un point de plusieurs jours garde le Tap & Go du total. */
export const saitReglerLePoint = (v: string): boolean => v >= '2026-10-28-b';

/** Elle sait ouvrir la page d'UNE PIÈCE, par son lien à elle (17 décembre
    2026, les Portes du paiement, vague E, 2026-12-17-a). Avant elle, le
    Trône ne demande pas le lien d'une pièce au serveur : une pièce sans
    rendez-vous garde Tap & Go, comme avant. */
export const saitReglerLaPiece = (v: string): boolean => v >= '2026-12-17-a';
