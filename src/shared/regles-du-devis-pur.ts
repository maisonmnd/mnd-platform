/* LES RÈGLES DU DEVIS — Rubis, lot 4c (18 décembre 2026).

   Ce que la consultation applique, dit court, pour l'équipe et pour la
   direction : l'onglet « Les règles » de Demandes. RIEN N'Y EST RECOPIÉ :
   les prix du cheveu viennent du Catalogue (ses fiches, sinon les prix
   propres de Rubis tant qu'elles manquent), les frais des Paramètres, les
   nombres du moteur (cibles, remise, paquet), de l'acompte et de la relance.
   Un nombre changé à sa source change la page.

   On n'y dit que ce que le Trône fait VRAIMENT. Les lectures encore ouvertes
   de la maquette (« Cela vous va ? ») n'y entrent pas tant qu'elles ne sont
   pas construites.

   Module PUR : ni React, ni magasin, ni horloge. */
import { CIBLES_DE_RUBIS, LOCKS_PAR_PAQUET, REMISE_D_AVANCE_PCT, REMISE_SANS_LA_DIRECTION_PCT } from './rubis-vue-pur';
import { BLOCS_COMMUNS_RUBIS } from './rubis-fiches-pur';
import { ACOMPTE_DE_RUBIS_PCT } from './rubis-effets-pur';
import { PAQUET_DE_CHEVEUX_NATURELS, PRIX_PROPRES_DE_RUBIS, ficheDeLaCle } from './rubis-catalogue-pur';
import { HEURE_DE_LA_RELANCE_DU_DEVIS, JOURS_AVANT_LA_RELANCE } from './relance-du-devis-pur';

/** Ce que la page lit d'une fiche du Catalogue. */
export type FicheDesRegles = {
  id: string; code?: string; name: string; archived?: boolean;
  priceXof: number; ratePerLock?: number; prixParLongueur?: Partial<Record<'court' | 'mi-long' | 'long', number>>;
};
export type SourcesDesRegles = {
  fiches: readonly FicheDesRegles[];
  produits: readonly { id: string; priceXof: number }[];
  /** les frais que la cliente paie de plus, aux taux des Paramètres */
  frais: readonly { nom: string; pct: number }[];
  /** un montant dit dans la devise de la branche */
  argent: (xof: number) => string;
};

/** Une ligne de prix : ce qu'on dit, ce que ça coûte, d'où ça vient. */
export type PrixDesRegles = { quoi: string; prix: string; source: 'fiche' | 'propre' | 'gamme' | 'absent' };
export type SectionDesRegles = { id: string; titre: string; lignes: string[]; prix?: PrixDesRegles[] };

const pct = (x: number): string => `${String(x).replace('.', ',')} %`;
const ecart = (coef: number): string => `+ ${Math.round((coef - 1) * 100)} %`;

/** Le prix d'une fiche, dit : un montant, ou « de … à … » s'il suit la longueur. */
function prixDeLaFiche(f: FicheDesRegles, argent: (xof: number) => string): string {
  const xs = Object.values(f.prixParLongueur ?? {}).filter((x): x is number => typeof x === 'number' && x > 0);
  if (xs.length > 1 && Math.min(...xs) !== Math.max(...xs)) return `de ${argent(Math.min(...xs))} à ${argent(Math.max(...xs))}`;
  return argent(xs[0] ?? f.priceXof);
}

/** Les rythmes que la consultation propose, lus sur sa question. */
export function rythmesProposes(): number[] {
  const q = BLOCS_COMMUNS_RUBIS.flatMap((b: { ch?: { id: string; o?: string[] }[] }) => b.ch ?? []).find((c: { id: string }) => c.id === 'rythme_choisi');
  return ((q?.o ?? []) as string[]).map((o) => parseInt(o, 10)).filter((n) => Number.isFinite(n));
}

export function reglesDuDevis(s: SourcesDesRegles): SectionDesRegles[] {
  const { argent } = s;
  const leCheveu = (cle: string, quoi: string): PrixDesRegles => {
    const f = ficheDeLaCle(cle, s.fiches);
    if (f && !f.archived) return { quoi, prix: prixDeLaFiche(f, argent), source: 'fiche' };
    if (f?.archived) return { quoi, prix: 'retiré du Catalogue', source: 'absent' };
    return { quoi, prix: argent(PRIX_PROPRES_DE_RUBIS[cle].xof), source: 'propre' };
  };
  /* Un prix par tige : zéro veut dire qu'il reste à poser. */
  const laTige = (cle: string, quoi: string): PrixDesRegles => {
    const f = ficheDeLaCle(cle, s.fiches);
    if (f?.archived) return { quoi, prix: 'retiré du Catalogue', source: 'absent' };
    const xof = f?.ratePerLock ?? f?.priceXof ?? 0;
    return xof > 0 ? { quoi, prix: argent(xof), source: 'fiche' } : { quoi, prix: 'prix à poser', source: 'absent' };
  };
  const paquet = s.produits.find((p) => p.id === PAQUET_DE_CHEVEUX_NATURELS);
  const rythmes = rythmesProposes();
  const [conf, sig] = [CIBLES_DE_RUBIS.confort, CIBLES_DE_RUBIS.signature];

  return [
    {
      id: 'propositions', titre: 'Les propositions',
      lignes: [
        `De 2 à 4 : Essentiel, Confort (${ecart(conf)}), Signature (${ecart(sig)}), et la Sur mesure.`,
        'Sur mesure : « Envoyer 4 » la montre. « Ajuster », puis chercher : toute ligne du Catalogue ou de la Gamme s’y pose. Faite à la main, elle part toujours.',
        `Une création de locks : l’Essentiel est la création seule ; le Confort y ajoute trois entretiens GBÈJÍ™ à 6, 12 et 18 semaines ; la Signature en ajoute trois autres et un soin offert un entretien sur deux, sublimation ou soin hydratant.`,
        `Ces entretiens, réglés d’avance, portent − ${REMISE_D_AVANCE_PCT} %. La création garde son prix.`,
        'La création se compte au nombre de locks et à la longueur, quelle que soit la taille : VÈKPÈ™ avec ses seuls cheveux, VÈKPÈ™ Extensions quand des tiges se posent.',
        'Chaque ligne vient du Catalogue. La Maison calcule le total, la remise et l’écart réel.',
        'Réparer ou recommencer (Restauration) : dès deux « Voies à comparer », chaque proposition est une voie : réparation douce, complète, reconstruction intensive, nouveau départ. Le lavage et la reprise y sont les mêmes.',
        'Le nouveau départ : défaisage, puis création comptée sur les locks souhaitées. Un défaisage ne se répare pas.',
        'Réparer ou recommencer : chaque réparation porte le nettoyage des locks, un détox WÈWÈ™, en plus et à son prix. Pas sur une nouvelle création : les locks sont défaites. Une remise s’accorde sur le devis.',
        'L’ordre des gestes : le shampoing, la réparation, puis la reprise des racines.',
        'Une création après un défaisage porte quatre gestes : le défaisage, le shampoing, la création, la reprise des racines. Son total les additionne tous.',
        'Nouveau projet : la consultation prise dans les 30 jours se déduit d’elle-même, une seule fois. Un toucher sur « Consultation réglée » la retire si elle n’a pas été réglée.',
        'Réparer ou recommencer : la consultation ne se déduit que du Nouveau départ, jamais d’une réparation.',
        'Défaisage et création : deux journées. La place choisie est celle du défaisage ; la création se pose ensuite au Carnet.',
        'Elle change d’avis : « Le chemin », puis « Recommencer ». La Création s’ouvre avec ses réponses, et « Revenir à la réparation » la ramène.',
        'Un devis par consultation.',
      ],
    },
    {
      id: 'cheveu', titre: 'Le cheveu',
      lignes: [
        'Pour une cliente : sur sa réponse, dans la consultation.',
        'Pour toutes : au Catalogue (Suppléments), ou « Garder pour toutes » dans la consultation. La direction seule.',
        'Le prix par tige : au Catalogue seulement. La taille touchée prend le prix de sa fiche.',
      ],
      prix: [
        leCheveu('OPT·VOL', 'Cheveux volumineux'),
        leCheveu('OPT·FIN', 'Cheveux fins'),
        paquet
          ? { quoi: `Cheveux naturels, le paquet de ${LOCKS_PAR_PAQUET} locks`, prix: argent(paquet.priceXof), source: 'gamme' }
          : { quoi: `Cheveux naturels, le paquet de ${LOCKS_PAR_PAQUET} locks`, prix: 'absent de la Gamme', source: 'absent' },
        leCheveu('NAT·FOR', 'Cheveux naturels, moins d’un paquet'),
        laTige('OPT·UNI', 'Uniformisation d’une tige qu’elle apporte, fixation offerte'),
        laTige('OPT·TIG·C', 'Création d’une tige par la Maison, court, fixation offerte'),
        laTige('OPT·TIG·M', 'Création d’une tige par la Maison, mi-long, fixation offerte'),
        laTige('OPT·TIG·L', 'Création d’une tige par la Maison, long, fixation offerte'),
      ],
    },
    {
      id: 'remise', titre: 'La remise',
      lignes: [
        'Une case au bas du devis : un pourcentage, un montant ou un code. Elle porte sur tout le devis.',
        `Au-delà de ${pct(REMISE_SANS_LA_DIRECTION_PCT)} : la direction.`,
        'Sur une ligne, en ajustant : « Remise », un pourcentage ou un montant. Elle suit la prestation dans chaque proposition, et la pièce l’écrit en francs à côté du prix. Même limite.',
      ],
    },
    {
      id: 'argent', titre: 'L’acompte et les venues',
      lignes: [
        `Acompte : ${pct(ACOMPTE_DE_RUBIS_PCT)} de ce qui reste dû.`,
        'À chaque venue, l’acompte compte d’abord sur la séance. Ce qui dépasse passe à la venue suivante.',
        'Chaque venue règle ce qu’on y fait, le jour même.',
        ...(s.frais.length
          ? [`Frais pour la cliente, aux taux des Paramètres : ${s.frais.map((f) => `${f.nom} ${pct(f.pct)}`).join(' · ')}.`]
          : []),
      ],
    },
    {
      id: 'relance', titre: 'La relance',
      lignes: [
        `Une seule, ${JOURS_AVANT_LA_RELANCE} jours après l’envoi, à ${HEURE_DE_LA_RELANCE_DU_DEVIS} h (le dimanche passe au lundi).`,
        'Elle ne part pas si la cliente a écrit, accepté ou refusé, ni si l’équipe a déjà relancé.',
      ],
    },
    {
      id: 'gardes', titre: 'Les gardes',
      lignes: [
        'Sans rendez-vous, rien ne part chez elle.',
        ...(rythmes.length ? [`Le rythme : de ${Math.min(...rythmes)} à ${Math.max(...rythmes)} semaines.`] : []),
        'Chez la cliente, on dit « cheveux naturels » et « la Maison ».',
      ],
    },
  ];
}
