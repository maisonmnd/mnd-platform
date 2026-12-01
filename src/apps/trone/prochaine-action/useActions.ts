/* SOCLE DU LOT 1 : toutes les actions ouvertes de la Maison (Aujourd'hui,
   « Ce qui l'attend » dans la liste des clientes, la fiche). Le lot 1 remplit
   ce corps à partir de `aujourdhui-pur.ts` et de `actionsDesDossiers` ;
   d'ici là, aucune action, et rien ne casse. */
import type { Action } from '../../../shared/prochaine-action-pur';

export function useActions(): Action[] {
  return [];
}
