import { createStore, useStore } from '../../../../shared/store';
import { bindDocument } from '../../../../shared/sync';
import type { ReglePrime } from '../../../../shared/primes-de-seuil-pur';

/* LE BARÈME DE SEUILS, son magasin — sorti de Personnel.tsx le 3 décembre
   2026 (audit B15) : Mon mois le lit aussi, pour que chacun voie où il en
   est. Un seul magasin, une seule liaison au document `mnd_seuils_primes`
   (la direction l'écrit dans Paramètres de paie ; l'équipe le lit, règles
   `docs_staff_*` de 0130). La règle, elle, vit dans
   `shared/primes-de-seuil-pur.ts`. */

export const seuilsStore = createStore<ReglePrime[]>('mnd_seuils_primes', []);
bindDocument(seuilsStore, 'mnd_seuils_primes');
export const useSeuils = () => useStore(seuilsStore);
