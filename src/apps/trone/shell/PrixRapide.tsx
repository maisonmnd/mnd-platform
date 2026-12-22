import { lazy, Suspense, useState } from 'react';
import { Tag } from 'lucide-react';
import { peutVoir, voitLesPrix } from '../routes/index';
import { staffAccessStore } from '../routes/equipe/data';
import { useStore } from '../../../shared/store';
import { useStaff } from '../../../shared/auth';

/* LE BOUTON DES PRIX — 22 décembre 2026. Dans la barre du haut, à côté de
   Trouver : une cliente est au téléphone, on ne cherche pas un écran. La
   fenêtre se charge au premier toucher, et repart de zéro à chaque ouverture :
   la tête d'avant ne doit jamais teinter le prix de la suivante. Même juge que
   la Caisse pour savoir qui voit les montants. */
const LaFenetreDesPrix = lazy(() => import('./LaFenetreDesPrix'));

export default function PrixRapide() {
  const staff = useStaff();
  const mesDomaines = useStore(staffAccessStore)[0][staff?.user_id ?? ''] ?? {};
  const [ouvert, setOuvert] = useState(false);
  if (!staff || !voitLesPrix(staff.role, mesDomaines)) return null;
  return (
    <>
      <button type="button" className="trf-trigger" onClick={() => setOuvert(true)} title="Vérifier un prix">
        <Tag size={14} />
        <span>Prix</span>
      </button>
      {ouvert && (
        <Suspense fallback={null}>
          <LaFenetreDesPrix
            surFermer={() => setOuvert(false)}
            avecLesClientes={peutVoir(staff.role, '/customers', mesDomaines)}
            avecLeDevis={peutVoir(staff.role, '/factures', mesDomaines)}
          />
        </Suspense>
      )}
    </>
  );
}
