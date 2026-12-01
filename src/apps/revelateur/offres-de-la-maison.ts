/* LES SIX OFFRES DE LA MAISON, ET LA SITUATION QUI Y MÈNE — 1er décembre 2026.

   « Quel rendez-vous pour vos locks ? » (demande de Yéman). Une cliente ne
   cherche pas « un service » : elle reconnaît sa situation, dite à la
   première personne, et la Maison lui nomme l'offre qui y répond. Les mêmes
   six phrases se lisent à trois endroits : les cartes de l'accueil, la tête
   de chaque page d'offre, et la porte de la réservation quand on y arrive
   sans avoir rien choisi. Elles vivent ici, une seule fois, pour que les
   trois ne divergent jamais.

   `besoin` et `famille` disent où l'offre se réserve : le parcours que lit
   `/reserver/?besoin=`, et la famille qu'il ouvre seule (`&famille=`), pour
   les soins et la couleur, qui sont des gestes de l'entretien.

   PUR : des mots et des clefs, rien d'autre. */
import type { Besoin } from './contenu-types';

export type CleDOffre = 'creer' | 'reparer' | 'entretenir' | 'soins' | 'couleur' | 'kids';
export type FamilleDOffre = 'couleur' | 'soins';
export type OffreDeLaMaison = {
  cle: CleDOffre;
  /** Le nom de l'offre, tel qu'il reste visible pendant la réservation. */
  nom: string;
  /** La situation, à la première personne. */
  situation: string;
  besoin: Besoin;
  famille?: FamilleDOffre;
  /** Ce qui se passe en entrant : une ligne, sous la situation, à la porte de la réservation. */
  porte: string;
};

export const OFFRES_DE_LA_MAISON: readonly OffreDeLaMaison[] = [
  { cle: 'creer', nom: 'Créer · La Première Couronne', situation: 'Je veux commencer mes locks.', besoin: 'creation', porte: 'Commence par une consultation : choisissez son heure en ligne.' },
  { cle: 'reparer', nom: 'Réparer', situation: 'Mes locks s’affinent, cassent ou se fragilisent.', besoin: 'reparation', porte: 'Une consultation d’abord. Le devis vient après, et vous décidez ensuite.' },
  { cle: 'entretenir', nom: 'Entretenir', situation: 'Je cherche un entretien régulier pour mes locks.', besoin: 'entretien', porte: 'Lavage, reprise des racines : votre heure en ligne, sans consultation.' },
  { cle: 'soins', nom: 'Soins', situation: 'Je souhaite prendre soin de mon cuir chevelu ou de mes longueurs.', besoin: 'entretien', famille: 'soins', porte: 'Le soin de votre choix, sans consultation.' },
  { cle: 'couleur', nom: 'Couleur végétale', situation: 'Je souhaite colorer mes locks avec une coloration végétale.', besoin: 'entretien', famille: 'couleur', porte: 'Couleur, Éclat ou Lumière, sans consultation.' },
  { cle: 'kids', nom: 'MND Kids', situation: 'Je cherche un rendez-vous adapté à mon enfant.', besoin: 'enfant', porte: 'La visite commence par un échange avec vous.' },
];

export const situationDe = (cle: CleDOffre): string => OFFRES_DE_LA_MAISON.find((o) => o.cle === cle)?.situation ?? '';

/** La famille lue dans l'adresse (`&famille=`), ou rien : jamais une famille inconnue. */
export const familleLue = (brut: string | null | undefined): FamilleDOffre | '' => (brut === 'couleur' || brut === 'soins' ? brut : '');

/** Le nom de l'offre en cours de réservation : celui de sa famille quand elle
    en a ouvert une (les soins, la couleur), sinon celui de son parcours. Un
    parcours sans offre (une formation, « à choisir ») rend une chaîne vide. */
export function nomDeLOffre(besoin: Besoin, famille: FamilleDOffre | ''): string {
  const parFamille = famille ? OFFRES_DE_LA_MAISON.find((o) => o.besoin === besoin && o.famille === famille) : undefined;
  return (parFamille ?? OFFRES_DE_LA_MAISON.find((o) => o.besoin === besoin && !o.famille))?.nom ?? '';
}

/** L'OFFRE TRANSMISE AU TRÔNE — 1er décembre 2026 (« La prochaine action »,
    choix C06 et C07). La clé de l'offre en cours de réservation, la même que
    le Trône range (`Offre`, shared/prochaine-action-pur) : celle de sa
    famille quand elle en a ouvert une, sinon celle de son parcours. Une
    formation, « à choisir » : rien, le serveur juge par le besoin. */
export function cleDeLOffre(besoin: Besoin, famille: FamilleDOffre | ''): CleDOffre | '' {
  const parFamille = famille ? OFFRES_DE_LA_MAISON.find((o) => o.besoin === besoin && o.famille === famille) : undefined;
  return (parFamille ?? OFFRES_DE_LA_MAISON.find((o) => o.besoin === besoin && !o.famille))?.cle ?? '';
}

/** LA PAGE D'ORIGINE : le chemin de la page du site d'où elle arrive (la
    page d'une offre, l'accueil), lu dans `document.referrer`. Une autre
    origine, la page elle-même, ou rien de lisible : vide. Jamais d'adresse
    entière ni de paramètres : un chemin, cent vingt signes au plus. */
export function pageDOrigine(referrer: string, origine: string, ici: string): string {
  try {
    if (!referrer) return '';
    const u = new URL(referrer);
    if (u.origin !== origine || u.pathname === ici) return '';
    return /^\/[^\s?#]*$/.test(u.pathname) ? u.pathname.slice(0, 120) : '';
  } catch { return ''; }
}

/** Les quatre étapes de la réservation, telles que la cliente les lit. */
export const ETAPES_DE_LA_RESERVATION = ['Mon offre', 'Mon créneau', 'Mes coordonnées', 'Confirmation'] as const;
