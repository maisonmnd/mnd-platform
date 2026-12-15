/* LES PAPIERS QUI SE SIGNENT À L'ÉCRAN — 15 décembre 2026 (lot 2 du
   personnel). Le texte d'un avenant ou d'une créance se compose UNE FOIS, à
   la préparation, et voyage avec la pièce du dossier (`texte`) : la
   direction le signe aussitôt, ou la personne le signe plus tard depuis
   Mon espace, et les deux chemins produisent le même PDF. Pur : la même
   fonction fait le papier et le banc. */
import { entreLesParties, numerote, piedDuContrat, enLettres, sommeLisible } from './contrats';
import type { TexteAPreparer } from './rh-pur';

export const VERSION_AVENANT = 'avenant de salaire · 9 décembre 2026';
export const VERSION_CREANCE = 'reconnaissance de dette · 15 décembre 2026';

const F = (n: number): string => `${Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ')} F CFA`;
const dateFr = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/');

/** L'avenant de salaire : objet, rémunération, autres clauses. */
export function texteDeLAvenant(o: {
  maison: string; raison?: string; ville?: string;
  nom: string; fonction?: string;
  deXof: number; aXof: number; effetLe: string; note?: string;
  signatureMaison?: { trace: string; nom: string } | null;
}): TexteAPreparer {
  const entete = entreLesParties({ maison: o.maison, raison: o.raison, ville: o.ville, autre: o.nom, qualiteAutre: o.fonction || 'membre de l’équipe' });
  const articles = numerote([
    { titre: 'Objet', lignes: ['Le présent avenant modifie la rémunération prévue au contrat de travail conclu entre les parties. Il en fait partie intégrante.'] },
    { titre: 'Rémunération', lignes: [
      `À compter du ${enLettres(o.effetLe)}, le salaire de base mensuel de ${o.nom} est porté de ${F(o.deXof)} à ${F(o.aXof)} (${sommeLisible(o.aXof)}).`,
      ...(o.note?.trim() ? [`Motif : ${o.note.trim()}.`] : []),
    ] },
    { titre: 'Autres clauses', lignes: ['Les autres clauses du contrat de travail demeurent inchangées et continuent de produire leurs effets.'] },
  ]);
  return {
    titre: 'Avenant au contrat de travail', sousTitre: 'Rémunération', entete, articles,
    pied: piedDuContrat({ maison: o.maison, ville: o.ville, version: VERSION_AVENANT }),
    qualiteSignataire: 'Lu et approuvé, signature :',
    fichier: `avenant-${o.effetLe.slice(0, 10)}.pdf`, version: VERSION_AVENANT,
    ...(o.signatureMaison ? { signatureMaison: o.signatureMaison } : {}),
  };
}

/** LA CRÉANCE ÉCRITE AU DÉPART (choix 4) : ce que le solde de tout compte
    n'a pas pu retenir reste dû, daté, reconnu. Aucun intérêt, jamais. */
export function texteDeLaCreance(o: {
  maison: string; raison?: string; ville?: string;
  nom: string; fonction?: string;
  pretXof: number; pretLe: string; rembourseXof: number; retenuXof: number; creanceXof: number; dernierJour: string;
  signatureMaison?: { trace: string; nom: string } | null;
}): TexteAPreparer {
  const entete = entreLesParties({ maison: o.maison, raison: o.raison, ville: o.ville, autre: o.nom, qualiteAutre: o.fonction || 'ancien membre de l’équipe' });
  const articles = numerote([
    { titre: 'Le prêt', lignes: [`La Maison a prêté à ${o.nom}, le ${dateFr(o.pretLe)}, la somme de ${F(o.pretXof)}, sans intérêt, remboursable par retenue sur salaire selon la lettre d’engagement signée.`] },
    { titre: 'Ce qui a été rendu', lignes: [
      `Au ${dateFr(o.dernierJour)}, dernier jour dans la Maison, ${F(o.rembourseXof)} ont été remboursés par les bulletins${o.retenuXof > 0 ? `, et ${F(o.retenuXof)} sont retenus sur le solde de tout compte, dans la limite du plafond légal` : ''}.`,
    ] },
    { titre: 'Ce qui reste dû', lignes: [
      `${o.nom} reconnaît devoir à la Maison la somme de ${F(o.creanceXof)} (${sommeLisible(o.creanceXof)}), sans intérêt.`,
      'Les parties conviennent des modalités de règlement par écrit ; à défaut, la somme est due dans les trois mois qui suivent la date ci-dessous.',
    ] },
  ]);
  return {
    titre: 'Reconnaissance de dette', sousTitre: 'Reste dû au départ', entete, articles,
    pied: piedDuContrat({ maison: o.maison, ville: o.ville, version: VERSION_CREANCE }),
    qualiteSignataire: 'Lu et approuvé, bon pour reconnaissance de dette :',
    fichier: `creance-${o.dernierJour.slice(0, 10)}.pdf`, version: VERSION_CREANCE,
    ...(o.signatureMaison ? { signatureMaison: o.signatureMaison } : {}),
  };
}
