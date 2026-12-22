/* ══ LES NATURES D'UNE FACTURE, SÉPARÉES — 22 décembre 2026 ═════════════
   « Faire la différence sur la facture. Bien faire part des choses entre le
   RDV et le repas, et les produits. Avec des sous-totaux et un grand total »
   (Yéman, la facture MND-2026-0213).

   Le PDF écrivait tout sous une seule bande « PRESTATION » : une coiffure, une
   pédicure, un plat et un bissap se ressemblaient. Trois sections disent
   désormais leur nature — le rendez-vous, le repas, les produits — et une
   quatrième, les frais de carte, apparaît seulement quand la pièce en porte.

   LA RÈGLE LIT LES NOMS DU CATALOGUE, jamais la feuille de vente : les
   anciennes pièces n'ont pas toutes le `produitId` de leurs lignes (`Le Man de
   Tata`, `Le Rubis`), et ce sont justement celles qu'on relit. Une ligne
   reconnue comme une prestation va au rendez-vous, un produit de la catégorie
   des repas au repas, un autre produit aux produits. Sans nom reconnu, elle
   reste au rendez-vous : c'est le défaut historique de la pièce. Un produit
   qui porte encore sa fiche n'est jamais pris pour une prestation.

   Le classement ne change aucun montant : les sous-totaux sont la somme des
   lignes de leur section, avant les remises. */
import type { InvoiceLine } from './finance';

export type GroupeDeFacture = 'rdv' | 'repas' | 'produit' | 'frais';

export type NomsDesGroupes = {
  services: readonly string[];
  repas: readonly string[];
  produits: readonly string[];
};

/** L'ordre de lecture de la facture, du geste au produit et aux frais. */
export const ORDRE_DES_GROUPES: readonly GroupeDeFacture[] = ['rdv', 'repas', 'produit', 'frais'];

export const LIBELLES_DES_GROUPES: Record<GroupeDeFacture, string> = {
  rdv: 'RENDEZ-VOUS',
  repas: 'REPAS',
  produit: 'PRODUITS',
  frais: 'FRAIS',
};

/** Le nom du sous-total d'une section, tel qu'il s'écrit sous ses lignes. */
export const SOUS_TOTAL_DU_GROUPE: Record<GroupeDeFacture, string> = {
  rdv: 'Sous-total rendez-vous',
  repas: 'Sous-total repas',
  produit: 'Sous-total produits',
  frais: 'Sous-total frais',
};

export const groupeDuneLigne = (
  l: Pick<InvoiceLine, 'label' | 'frais' | 'produitId'>,
  noms: NomsDesGroupes,
): GroupeDeFacture => {
  if (l.frais === 'carte') return 'frais';
  const label = l.label.trim();
  if (noms.services.includes(label)) return 'rdv';
  if (noms.repas.includes(label)) return 'repas';
  if (noms.produits.includes(label)) return 'produit';
  if (l.produitId) return 'produit';
  return 'rdv';
};
