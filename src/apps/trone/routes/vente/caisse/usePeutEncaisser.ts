import { useStore } from '../../../../../shared/store';
import { useStaff } from '../../../../../shared/auth';
import { staffAccessStore } from '../../equipe/data';
import { peutEncaisser } from '../../index';

/* « ENCAISSER » NE SE MONTRE QU'À QUI OUVRE LA CAISSE — les Portes du
   paiement, V6 (15 décembre 2026). Chaque « Encaisser » d'un rendez-vous mène
   désormais à la vente : la personne connectée doit voir les prix ET ouvrir
   la Caisse (`peutEncaisser`, routes/index). Le même juge partout. */
export function usePeutEncaisser(): boolean {
  const moi = useStaff();
  const [acces] = useStore(staffAccessStore);
  return peutEncaisser(moi?.role, acces[moi?.user_id ?? ''] ?? {});
}
