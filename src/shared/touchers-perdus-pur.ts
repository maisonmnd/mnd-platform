/* UN TOUCHER DE PERLE SANS SUITE · 18 décembre 2026.

   « Pose l'alerte » (Yéman), sur ce que la relecture de Perle avait trouvé le
   15 décembre : un bouton d'un message de Perle (ses modèles, les deux de
   l'accord) n'est pris ni par l'automate ni par l'alerte des messages, c'est
   ⑤ bis·4 du webhook qui le traite. Quand il ne le pouvait pas (la ligne
   introuvable, un numéro absent de la fiche de la ligne, la réponse refusée
   par la base, un accord qui n'écrit sur aucune fiche), le toucher se perdait
   sans bruit : ni réponse, ni automate, ni alerte. La direction est désormais
   prévenue sur son téléphone, au prénom, jamais le texte (la règle de
   l'alerte des messages : un écran verrouillé se lit par-dessus l'épaule).

   Le webhook n'importe rien du dépôt : il recopie ce bloc entre ses bornes,
   et le banc de Perle (verifie-gerard) compare les deux textes. Le prénom
   vient de `prenomDe` (foyer-pur), que le webhook recopie aussi (⟨prenom-de⟩).
   Module PUR. */
import { prenomDe } from './foyer-pur';

/* ⟨touchers-perdus⟩ */
export type ToucherPerdu = { numero: string; nom: string };
/** L'alerte de la direction pour les touchers sans suite d'une livraison ; rien de perdu, null. */
export function alerteDesTouchersPerdus(perdus: readonly ToucherPerdu[]): { titre: string; corps: string; url: string } | null {
  const numeros = [...new Set(perdus.map((p) => p.numero))];
  if (numeros.length === 0) return null;
  if (numeros.length === 1) {
    const p = perdus.find((x) => x.numero === numeros[0]) as ToucherPerdu;
    return {
      titre: `${prenomDe(p.nom) || p.numero} a répondu à Perle`,
      corps: 'Perle n’a pas pu y donner suite. Vous avez 24 h pour lui répondre librement.',
      url: `/trone/#/perle?vue=conversations&n=${p.numero}&ouvre=1`,
    };
  }
  return {
    titre: `${numeros.length} réponses à Perle sans suite`,
    corps: 'Perle n’a pas pu y donner suite. Vous avez 24 h pour leur répondre librement.',
    url: '/trone/#/perle?vue=conversations',
  };
}
/* ⟨/touchers-perdus⟩ */
