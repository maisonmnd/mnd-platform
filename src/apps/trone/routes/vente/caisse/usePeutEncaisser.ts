import { useStore } from '../../../../../shared/store';
import { useStaff } from '../../../../../shared/auth';
import { staffAccessStore } from '../../equipe/data';
import { peutEncaisser, peutVoir, voitLesPrix } from '../../index';
import { peutEffacerUnEncaissement } from './les-entrees-de-la-vente-pur';

/* « ENCAISSER » NE SE MONTRE QU'À QUI OUVRE LA CAISSE — les Portes du
   paiement, V6 (15 décembre 2026). Chaque « Encaisser » d'un rendez-vous mène
   désormais à la vente : la personne connectée doit voir les prix ET ouvrir
   la Caisse (`peutEncaisser`, routes/index). Le même juge partout. */
export function usePeutEncaisser(): boolean {
  return useDroitsDeLaCaisse().peutEncaisser;
}

/** CE QUE LA PERSONNE CONNECTÉE PEUT FAIRE DE L'ARGENT D'UN RENDEZ-VOUS
    (contre-relecture du 15 décembre 2026, constats 1, 5 et 13) : voir les
    prix ; encaisser (la Caisse) ; ouvrir Factures ; effacer un encaissement
    (le souverain seul, comme la base : 0156 lui réserve l'effacement d'une
    pièce payée). Lu dans la fiche du rendez-vous, quel que soit l'écran qui
    l'ouvre. */
export type DroitsDeLaCaisse = { role: string | undefined; voitLesPrix: boolean; peutEncaisser: boolean; ouvreFactures: boolean; effaceUnEncaissement: boolean };
export function useDroitsDeLaCaisse(): DroitsDeLaCaisse {
  const moi = useStaff();
  const [acces] = useStore(staffAccessStore);
  const siens = acces[moi?.user_id ?? ''] ?? {};
  return {
    role: moi?.role,
    voitLesPrix: voitLesPrix(moi?.role, siens),
    peutEncaisser: peutEncaisser(moi?.role, siens),
    ouvreFactures: voitLesPrix(moi?.role, siens) && peutVoir(moi?.role, '/factures', siens),
    effaceUnEncaissement: peutEffacerUnEncaissement(moi?.role),
  };
}
