import { createStore, useStore } from './store';
import { bindDocument } from './sync';
import { CLE_DE_L_EQUILIBRE, EQUILIBRE_PAR_DEFAUT, type EquilibreDuDirigeant } from './equilibre-du-dirigeant-pur';

/* L'ÉQUILIBRE DU DIRIGEANT, GARDÉ — 15 décembre 2026. Un document de la table
   `documents` : le taux de la dîme, les règles apprises par la direction, la
   dîme estimée ou arrêtée de chaque mois. RÉSERVÉ AU SOUVERAIN (0291, règle
   restrictive sur cette seule clé, `is_souverain()`) : il parle du foyer et
   d'un engagement spirituel ; ni l'équipe ni le gérant ne le lisent. Pour
   eux la ligne n'existe pas : rien ne descend, l'essai d'amorçage est refusé
   sans bruit. La déconnexion efface la copie du poste (auth.ts,
   SENSITIVE_KEYS). Les règles : equilibre-du-dirigeant-pur. */
/* La clé en toutes lettres : verifie-cles-uniques lit chaque createStore. */
export const equilibreStore = createStore<EquilibreDuDirigeant>('mnd_equilibre_du_dirigeant', EQUILIBRE_PAR_DEFAUT);
bindDocument(equilibreStore, CLE_DE_L_EQUILIBRE);
export const useEquilibre = () => useStore(equilibreStore);
