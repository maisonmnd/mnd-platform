/* ══ LES DEMANDES DE LA MAISON (DOSSIERS) · 1er décembre 2026 ═════════════
   SOCLE DU LOT 3 : la forme d'un dossier et les deux fonctions que les autres
   lots appellent. Le lot 3 (« Demandes ») remplit les corps ; tant qu'il n'a
   pas atterri, ils rendent une liste vide et rien ne casse.

   Un dossier, c'est un projet d'une cliente, de sa première question au suivi :
   une cliente peut en avoir plusieurs en même temps (un entretien confirmé et
   une réparation qui attend son devis). Chacun garde sa propre étape, ses
   réponses, son responsable, ses rendez-vous, son devis et sa prochaine action.
   Il est porté par une ligne de la table `demandes` (choix C07 : tout ce qui
   arrive du site ou de WhatsApp en ouvre un). */
import type { Action, Etape, Offre } from './prochaine-action-pur';

export type Dossier = {
  /** L'identifiant de la ligne `demandes` qui le porte. */
  id: string;
  clientId?: string;
  /** La cliente, telle que l'écran l'affiche (le parent pour MND Kids, avec `pour`). */
  nom: string;
  /** MND Kids : l'enfant pour qui c'est. */
  pour?: string;
  offre?: Offre;
  /** Ce qu'elle veut, en une ligne : « Retrouver du volume au sommet ». */
  titre: string;
  etape: Etape;
  /** Ce qu'elle attend, en mots : « Son devis, promis sous 48 h ». */
  attend: string;
  /** Ce que la Maison doit faire maintenant ; absent quand c'est à elle ou que tout est posé. */
  aFaire?: string;
  /** Le nom tel que l'équipe le lit ; absent : « À attribuer ». */
  responsable?: string;
  echeance?: string;
  /** ISO : l'arrivée de la demande. */
  depuis: string;
  /** Ce qui lui a été dit ou promis (le résumé de la visio, le devis envoyé). */
  promis?: string;
  liens: { consultationId?: string; visioId?: string; devisId?: string; rdvIds: string[] };
};

/** Les dossiers encore ouverts d'une cliente, les plus pressants d'abord. */
export function dossiersOuvertsDe(dossiers: readonly Dossier[], clientId: string): Dossier[] {
  return dossiers.filter((d) => d.clientId === clientId && d.etape !== 'close');
}

/** Une action par dossier où la Maison doit agir (lot 3). */
export function actionsDesDossiers(_dossiers: readonly Dossier[], _maintenant: number): Action[] {
  return [];
}
