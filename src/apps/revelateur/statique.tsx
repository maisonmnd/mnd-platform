/* CE QUE LA CONSTRUCTION ÉCRIT DANS LA PAGE — 24 septembre 2026.

   `genere-revelateur.mjs` empaquette ce module avec esbuild, comme il le
   fait du contenu, et l'appelle avec les offres lues dans la base. Le rendu
   est celui du MÊME composant que l'îlot monte ensuite : ce que Google et
   les aperçus de partage lisent est, au caractère près, ce que la visiteuse
   voit avant que le script ne tourne. */
import { renderToString } from 'react-dom/server';
import Offres from './ilots/Offres';
import type { OffreDuSite } from './maison';

export { offresDuTrottoir } from '../../shared/offres-pur';
export { horairesStructures } from './schema-pur';
export { semaineResumee } from './heures';
/* L'AGENDA ÉCRIT DANS LA PAGE DE RÉSERVATION — 11 octobre 2026 : la même
   règle d'assemblage que le navigateur, sans réseau, et l'élagage pour la page. */
export { assembleLAgenda, elagueLAgenda } from './agenda-assemble';
/* La remise qui revient (11 octobre 2026) : la construction écrit les remises par la même règle que le navigateur. */
export { remisesAEcrire, REMISE_EXCLUE, FENETRE_RETENUE, jourACotonou } from './remise-pure';
/* La couleur a sa page (30 octobre 2026) : ses gestes et leurs prix, lus au catalogue à la construction. */
export { gestesDeLaCouleurPourLaPage, GESTES_DE_LA_COULEUR_DITS } from './couleur-pure';
export { fmtMoney } from '../../shared/currency';
/* Le premier rendez-vous de chaque offre, et les soins un par un (1er décembre
   2026) : lus au catalogue à la construction, par la règle de la réservation. */
export { premierRendezVous, soinsPourLaPage } from './offre-pure';

export function rendsLesOffres(offres: OffreDuSite[], genre?: string): string {
  return renderToString(<Offres genre={genre} initiales={offres} />);
}

/* Le JSON posé dans un <script> ne doit jamais pouvoir le fermer.
   LES ÉCHAPPEMENTS SONT DOUBLÉS — 10 octobre 2026 (revue de code). Écrit
   avec une seule barre, le littéral de remplacement valait le caractère
   lui-même (« < ») : chaque remplacement rendait la même chaîne, et une offre
   dont le texte portait « </script> » fermait la balise de la page générée.
   Avec deux barres, ce sont les six caractères de l'échappement qui
   s'écrivent, et JSON.parse les relit en « < ». */
export function jsonPourLaPage(valeur: unknown): string {
  return JSON.stringify(valeur).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
