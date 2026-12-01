/* L'EFFACEMENT RÉSERVÉ À LA DIRECTION — 1er décembre 2026 (audit du Trône,
   A4, « réserver l'effacement à la direction, dans la base », validé par
   Yéman).

   CE QUI MANQUAIT : par la base, tout compte de l'équipe pouvait effacer les
   fiches clientes, les rendez-vous, les dépenses, les paiements. Les gardes
   ne vivaient que dans le navigateur ; un téléphone d'employée perdu
   suffisait à tout effacer, et rien ne l'aurait refusé.

   LA BASE LE GARDE DÉSORMAIS (migration 0264) : sur les tables des clientes,
   de l'argent et de l'agenda, une règle RESTRICTIVE réserve l'effacement à
   la direction (`est_direction()`, souverain ou gérant). Lire, poser et
   modifier ne changent pas. Trois portes restent ouvertes, et ce sont les
   règles que la Maison s'était déjà données :
     · une facture où aucun argent n'est entré (règle du 4 novembre, 0156) ;
     · une dépense encore en attente du oui (règle du 31 août) ;
     · ce qu'une main vient de poser, elle l'efface pendant trente minutes :
       un rendez-vous sans argent, une fiche cliente. La base le sait par sa
       trace (qui l'a posé, et quand), que personne ne peut écrire.
   La cliente, dans Ma Couronne, garde exactement ses droits.

   CE MODULE DIT LA MÊME RÈGLE À L'ÉCRAN, sans la juger à la place de la base :
   la liste des tables gardées (recopiée dans 0264, le banc compare), les
   phrases qui disent le refus, et la question qu'un écran pose AVANT
   d'ouvrir un geste qui efface (`refusAvantDEffacer`) : mieux vaut ne pas
   commencer une suppression qui emporte des pièces avec elle que de la
   voir refusée à moitié.

   Pur : ni magasin, ni réseau. Éprouvé par `verifie-l-effacement-de-la-direction`. */

/** La direction : souverain ou gérant, comme `est_direction()` en base. */
export const estDeLaDirection = (role: string | undefined): boolean => role === 'souverain' || role === 'gerant';

/** La fenêtre où une main efface ce qu'elle vient de poser, en minutes. Recopiée dans 0264. */
export const FENETRE_DE_LA_MAIN_MIN = 30;

type Chose = {
  /** La chose, au singulier puis au pluriel. */
  un: string;
  des: string;
  /** Pour accorder « remis » et le pronom. */
  feminin: boolean;
  /** Ce qu'on peut faire à la place, au singulier puis au pluriel. */
  sinon?: readonly [string, string];
};

/** CE QUE LA DIRECTION SEULE EFFACE, table par table, et pourquoi.
    RECOPIÉ DANS 0264, dans le même ordre : le banc compare les deux listes. */
export const TABLES_GARDEES: Readonly<Record<string, Chose>> = {
  /* Les clientes : leur fiche et leurs familles (le parent payeur y vit). */
  clients: { un: 'une fiche cliente', des: 'des fiches clientes', feminin: true, sinon: ['Archivez-la : elle sort des listes sans rien perdre.', 'Archivez-les : elles sortent des listes sans rien perdre.'] },
  families: { un: 'une famille', des: 'des familles', feminin: true },
  /* L'agenda et son histoire. */
  appointments: { un: 'un rendez-vous', des: 'des rendez-vous', feminin: false, sinon: ['Annulez-le, ou mettez-le à reprogrammer.', 'Annulez-les, ou mettez-les à reprogrammer.'] },
  /* L'argent qui entre. */
  invoices: { un: 'une facture où de l’argent est entré', des: 'des factures où de l’argent est entré', feminin: true },
  payments: { un: 'un paiement reçu', des: 'des paiements reçus', feminin: false },
  tips: { un: 'un pourboire', des: 'des pourboires', feminin: false },
  credit_movements: { un: 'un mouvement d’avoir', des: 'des mouvements d’avoir', feminin: false },
  cartes_cadeaux: { un: 'une carte cadeau', des: 'des cartes cadeaux', feminin: true },
  subscribers: { un: 'un contrat d’abonnement', des: 'des contrats d’abonnement', feminin: false },
  entrees_hors_activite: { un: 'une entrée d’argent', des: 'des entrées d’argent', feminin: true },
  /* L'argent qui sort. */
  expenses: { un: 'une dépense qui n’est plus en attente', des: 'des dépenses qui ne sont plus en attente', feminin: true },
  emprunts: { un: 'un emprunt', des: 'des emprunts', feminin: false },
  avances_remboursements: { un: 'un remboursement d’avance', des: 'des remboursements d’avance', feminin: false },
  /* Les tiroirs, le coffre, et ce qui passe de l'un à l'autre. */
  cashboxes: { un: 'une caisse', des: 'des caisses', feminin: true },
  coffre_movements: { un: 'un mouvement du coffre', des: 'des mouvements du coffre', feminin: false },
  transferts_caisse: { un: 'un virement entre caisses', des: 'des virements entre caisses', feminin: false },
};

export const estGardee = (table: string): boolean => Object.prototype.hasOwnProperty.call(TABLES_GARDEES, table);

const nombre = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?[0-9]+(\.[0-9]+)?$/.test(v) ? Number(v) : 0;
  return Number.isFinite(n) ? n : 0;
};
const versements = (d: Record<string, unknown>): Record<string, unknown>[] =>
  (Array.isArray(d.payments) ? d.payments : []).filter((v): v is Record<string, unknown> => !!v && typeof v === 'object');

/** De l'argent est-il entré sur cette pièce ? Le miroir de `piece_a_de_l_argent` (0156). */
export const pieceADeLArgent = (d: Record<string, unknown>): boolean =>
  d.status === 'payée' || versements(d).some((v) => nombre(v.amountXof) > 0);

/** De l'argent est-il entré sur ce rendez-vous ? Le miroir de `rdv_a_de_l_argent` (0264). */
export const rdvADeLArgent = (d: Record<string, unknown>): boolean =>
  pieceADeLArgent(d) || nombre(d.paidXof) > 0;

/** Posé il y a moins de trente minutes, selon l'heure de pose que l'écran
    connaît (`creeLe`). La base, elle, juge sur sa trace : qui l'a posé, et
    quand. L'écran ne fait que prévenir. */
export const poseALInstant = (creeLe: unknown, maintenantMs: number): boolean => {
  const t = typeof creeLe === 'string' ? Date.parse(creeLe) : NaN;
  if (!Number.isFinite(t)) return false;
  const age = maintenantMs - t;
  /* Deux minutes de tolérance pour une horloge de téléphone en avance. */
  return age > -2 * 60_000 && age < FENETRE_DE_LA_MAIN_MIN * 60_000;
};

/** Ce compte (hors direction) peut-il effacer cette ligne sans que la base la garde ? */
export function effacableSansLaDirection(table: string, ligne: Record<string, unknown>, maintenantMs: number): boolean {
  if (!estGardee(table)) return true;
  if (table === 'invoices') return !pieceADeLArgent(ligne);
  if (table === 'expenses') {
    const v = ligne.validation as { etat?: unknown } | undefined;
    return !!v && v.etat === 'attente';
  }
  if (table === 'appointments') return poseALInstant(ligne.creeLe, maintenantMs) && !rdvADeLArgent(ligne);
  /* Une fiche cliente posée à l'instant s'efface aussi en base ; l'écran ne
     connaît pas son heure de pose, il ne la promet donc pas. */
  return false;
}

const accorde = (c: Chose, n: number): { quoi: string; remis: string; sinon: string } => {
  const pluriel = n > 1;
  return {
    quoi: pluriel ? c.des : c.un,
    remis: pluriel
      ? `${n} sont ${c.feminin ? 'remises' : 'remis'} à leur place`
      : `${c.feminin ? 'elle est remise' : 'il est remis'} à sa place`,
    sinon: c.sinon ? ` ${c.sinon[pluriel ? 1 : 0]}` : '',
  };
};

/** LA QUESTION D'AVANT LE GESTE : `null` quand ce compte peut effacer ces
    lignes, sinon la phrase à dire au lieu d'ouvrir la suppression.
    `direction` : souverain ou gérant (`estDeLaDirection`, `useEstDirection`). */
export function refusAvantDEffacer(
  direction: boolean,
  table: string,
  lignes: readonly object[],
  maintenantMs: number,
): string | null {
  if (direction || !estGardee(table)) return null;
  if (lignes.length > 0 && lignes.every((l) => effacableSansLaDirection(table, l as Record<string, unknown>, maintenantMs))) return null;
  const c = TABLES_GARDEES[table];
  const { quoi, sinon } = accorde(c, 1);
  const precision = table === 'appointments' ? ` posé il y a plus de ${FENETRE_DE_LA_MAIN_MIN} minutes, ou encaissé` : '';
  return `Seule la direction supprime ${quoi}${precision}.${sinon}`;
}

/** LA PHRASE D'APRÈS : la base a gardé ce que ce poste voulait supprimer, et
    la ligne est revenue à sa place. Elle se dit, au lieu de revenir en
    silence au prochain rechargement. */
export function phraseDuRefusDEffacement(table: string, n: number): string {
  const combien = Math.max(1, Math.floor(n));
  if (!estGardee(table)) {
    return combien > 1
      ? `La base a gardé ${combien} lignes que ce poste voulait supprimer : ce compte n’a pas ce droit. Elles sont remises à leur place.`
      : 'La base a gardé une ligne que ce poste voulait supprimer : ce compte n’a pas ce droit. Elle est remise à sa place.';
  }
  const { quoi, remis, sinon } = accorde(TABLES_GARDEES[table], combien);
  const precision = table === 'appointments' ? (combien > 1 ? ' que vous n’avez pas posés à l’instant' : ' que vous n’avez pas posé à l’instant') : '';
  return `Seule la direction peut supprimer ${quoi}${precision} : ${remis}.${sinon}`;
}

/** FUSIONNER DEUX FICHES EFFACE L'UNE D'ELLES : la direction seule. */
export const REFUS_DE_LA_FUSION = 'Fusionner deux fiches efface l’une d’elles : seule la direction le fait. Signalez le doublon à la direction.';

/** « CE QUI EFFACE » DANS LES PARAMÈTRES : vider les rendez-vous, annuler les
    encaissements, remplacer ou réinitialiser toute la Maison. Le mot EFFACER
    ne suffit plus : la souveraine seule voit ces gestes (A4). */
export const ceQuiEffaceSOuvre = (role: string | undefined, motEcrit: boolean): boolean => role === 'souverain' && motEcrit;
