/* ══ LA PASTILLE DES REÇUS — 6 novembre 2026 ═════════════════════════════
   « J'ai vraiment besoin de voir quand un message arrive, parce que c'est
   pas possible : je les loupe toujours » (Yéman). Sur le modèle de la
   pastille de la salle d'attente : elle vit dans la barre du Trône, sur tous
   les écrans, s'allume dès qu'une conversation est reçue (recus-pur : son
   dernier message, que personne de la Maison n'a encore ouvert), dit combien
   et l'heure de la plus récente, et un clic ouvre cette conversation.

   ELLE NE SONNE PAS. La sonnerie des Conversations existe et sonne déjà pour
   ce qui arrive : une seule sonnerie dans la Maison.

   HORS DE L'EN-TÊTE DEPUIS LE 1er DÉCEMBRE 2026 (« La prochaine action »,
   choix C03 : quatre éléments). Chaque conversation reçue devient une ligne
   d'Aujourd'hui (« Lire son message », `actionsDesMessages`), qui l'ouvre de
   la même façon ; le compte reste sur l'entrée « Conversations ». Le
   composant reste ici, prêt. */

import { useNavigate } from 'react-router-dom';
import { motDeLaPastille, plusRecente, type Recu } from '../../../shared/recus-pur';

export function PastilleDesRecus({ recus }: { recus: readonly Recu[] }) {
  const navigate = useNavigate();
  const premiere = plusRecente(recus);
  if (!premiere) return null;
  return (
    <button
      type="button"
      className="tr-top__salle tr-top__recus"
      /* `ouvre=1` (7 novembre 2026) : ce clic est une ouverture de la main, la conversation se dit lue. */
      onClick={() => navigate(`/gerard?vue=conversations${premiere.adresse ? `&${premiere.adresse}` : ''}&ouvre=1`)}
      title={`Ouvrir la conversation reçue la plus récente : ${premiere.nom}`}
    >
      {motDeLaPastille(recus, Date.now())}
    </button>
  );
}
