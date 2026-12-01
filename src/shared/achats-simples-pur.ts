/* ══ LES ACHATS SIMPLIFIÉS — la règle, sans magasin — 1er décembre 2026 ══
   « Maintenant que je teste achat c'est trop compliqué, il faut simplifier le
   process » ; « le tableau de bord, tout doit être facile à lire » (Yéman,
   29 novembre 2026). Maquette VXRPZy553qme39Kbg2pF9k, ses choix notés, puis
   « construis ».

   UN ACHAT = UN FOURNISSEUR. C'est un scénario de la Centrale à une seule
   source, puis son bon : le calcul (coût de revient, coût moyen, recalcul au
   réel) ne change pas. Ici, seulement ce que l'écran dit : l'étape d'un achat
   en toutes lettres, ce qui reste à payer, les lignes d'une grille de mèches,
   la nature d'un frais posé d'un bouton.

   LES BROUILLONS RESTENT DES ACHATS (« tout maintenir comme achat ») : un
   scénario au brouillon, même vide, est un achat « à commander ». */
import { nomComparable, type FicheNeuve, type NatureFrais, type Usage } from './centrale-d-achat-pur';

/* ═══════════ L'ÉTAPE D'UN ACHAT ═══════════ */

export type EtapeAchat = 'a_commander' | 'a_payer' | 'a_recevoir' | 'termine' | 'annule';

export const ETAPES: Record<EtapeAchat, { nom: string; bouton: string }> = {
  a_commander: { nom: 'À commander', bouton: 'Ouvrir' },
  a_payer: { nom: 'À payer', bouton: 'Payer' },
  a_recevoir: { nom: 'À recevoir', bouton: 'Recevoir' },
  termine: { nom: 'Terminé', bouton: 'Voir' },
  annule: { nom: 'Annulé', bouton: 'Voir' },
};

/** CE QUI RESTE À PAYER sur un bon : la marchandise pas encore réglée, puis,
    nature par nature, l'estimé des frais que le réel n'a pas encore couvert.
    Un frais payé plus cher que prévu ne rend rien négatif : il est payé. */
export function resteAPayer(o: {
  marchandiseXof: number;
  payeMarchandiseXof: number;
  frais?: readonly { estimeXof: number; reelXof: number }[];
}): number {
  const m = Math.max(0, Math.round(o.marchandiseXof) - Math.round(o.payeMarchandiseXof));
  const f = (o.frais ?? []).reduce((t, x) => t + Math.max(0, Math.round(x.estimeXof) - Math.round(x.reelXof)), 0);
  return m + f;
}

/** L'ÉTAPE, lue sur l'état du bon et sur ce qu'il reste à payer. Un bon dont
    on ne suit pas les paiements (né avant la Centrale) passe directement à la
    réception : on ne dit pas « à payer » sur ce qu'on ne sait pas. */
export function etapeDeLAchat(o: {
  statut: 'scenario' | 'brouillon' | 'envoyee' | 'partielle' | 'recue' | 'annulee';
  resteXof: number;
  suiviDesPaiements: boolean;
}): EtapeAchat {
  if (o.statut === 'annulee') return 'annule';
  if (o.statut === 'scenario' || o.statut === 'brouillon') return 'a_commander';
  if (o.suiviDesPaiements && o.resteXof > 0) return 'a_payer';
  if (o.statut === 'envoyee' || o.statut === 'partielle') return 'a_recevoir';
  return 'termine';
}

/** L'étape en toutes lettres, pour la pastille du tableau de bord. */
export function etapeDite(e: EtapeAchat, resteXof: number, fmt: (xof: number) => string): string {
  return e === 'a_payer' ? `À payer : ${fmt(resteXof)}` : ETAPES[e].nom;
}

/* ═══════════ LES FRAIS D'UN BOUTON ═══════════ */

export type BoutonDeFrais = 'transport' | 'douane' | 'transitaire' | 'autre';

export const BOUTONS_DE_FRAIS: Record<BoutonDeFrais, string> = {
  transport: 'Transport', douane: 'Douane', transitaire: 'Transitaire', autre: 'Autre',
};

/** La nature que le calcul connaît, lue sur le bouton : le transport d'un
    achat à l'étranger est le fret (il entre dans la valeur en douane), celui
    d'un achat d'ici est la course jusqu'au salon. */
export const natureDuBouton = (b: BoutonDeFrais, international: boolean): NatureFrais =>
  b === 'transport' ? (international ? 'transport_international' : 'transport_local')
    : b === 'douane' ? 'douane' : b === 'transitaire' ? 'transit' : 'divers';

/* ═══════════ LES LIGNES SIMPLES ═══════════ */

/** CE QUE L'ÉCRAN DEMANDE D'UN ARTICLE : son nom, combien, à quel prix. */
export type LigneSimple = {
  id: string;
  nom: string;
  /** La fiche du stock, ou vide : la fiche naîtra à la commande. */
  produitId?: string;
  quantite: number;
  /** Le prix d'une unité, dans la devise du fournisseur. */
  prix: number;
  unite: string;
  usage: Usage;
  ficheNeuve?: FicheNeuve;
};

/** POUR QUOI UN ARTICLE NOUVEAU, en trois mots que tout le monde dit. */
export const USAGES_SIMPLES: { usage: Usage; nom: string }[] = [
  { usage: 'consommation', nom: 'Pour les soins' },
  { usage: 'revente', nom: 'À vendre' },
  { usage: 'usage_pro', nom: 'Pour le salon' },
];

/** La fiche qui répond à un nom tapé : le même nom, à la casse et aux
    accents près. Aucune devinette au-delà : un nom proche n'est pas le même
    article, et la mauvaise fiche fausserait le stock. */
export function ficheDuNom<T extends { id: string; nom: string; actif?: boolean }>(nom: string, fiches: readonly T[]): T | undefined {
  const n = nomComparable(nom);
  if (!n) return undefined;
  return fiches.find((f) => f.actif !== false && nomComparable(f.nom) === n);
}

/* ═══════════ LA RECETTE AU NOMBRE DE LOCKS ═══════════
   « Si je dois savoir de combien de paquets de mèches il faut selon le nombre
   de locks, comment je pose l'écriture ? » (Yéman, 29 novembre 2026). La
   recette ne dit plus « 4 paquets » pour toutes : la fiche dit combien de
   locks fait UN paquet (sa case : épaisseur × longueur), la recette dit
   « selon ses locks », et le Trône divise le nombre de locks de la cliente,
   arrondi au paquet du dessus. Sans comptage, la quantité posée vaut (celle
   d'une tête moyenne) : on ne devine pas une tête. */

/** Les paquets pour une tête : ses locks divisés par ce que fait un paquet,
    arrondi au-dessus. 230 locks, 25 par paquet : 10 paquets. */
export const paquetsPourLaTete = (locks: number, locksParPaquet: number): number =>
  locks > 0 && locksParPaquet > 0 ? Math.ceil(locks / locksParPaquet - 1e-9) : 0;

/** La quantité d'une ligne de recette pour une tête donnée. */
export function quantitePourLaTete(
  c: { quantite: number; selonLesLocks?: boolean },
  locksParPaquet: number | undefined,
  locks: number | undefined,
): number {
  if (c.selonLesLocks && (locksParPaquet ?? 0) > 0 && (locks ?? 0) > 0) return paquetsPourLaTete(locks as number, locksParPaquet as number);
  return c.quantite;
}

/** Le nombre de locks d'une fiche cliente, s'il est compté (un texte de
    chiffres se lit, le reste non). */
export const locksComptes = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/* ═══════════ LA GRILLE DES MÈCHES ═══════════ */

/** UN MODÈLE À CASES : une ligne par longueur (son prix d'achat, et son prix
    de vente quand les mèches se vendent), une colonne par épaisseur, la
    quantité de chaque case. */
export type Grille = {
  modele: string;
  couleur?: string;
  /** Vendues aux clientes (fiche Revente liée à la Gamme) ou posées en
      prestation (fiche Mèches, sans prix de vente). */
  vendues: boolean;
  unite: string;
  epaisseurs: string[];
  longueurs: { nom: string; achat: number; vente?: number }[];
  /** quantites[longueur][epaisseur] */
  quantites: number[][];
  categorieId?: string;
  categorieGamme?: string;
};

/** Le nom d'une case : le modèle, la couleur, la longueur, l'épaisseur. */
export const nomDeLaCase = (g: Pick<Grille, 'modele' | 'couleur'>, longueur: string, epaisseur: string): string =>
  [g.modele.trim(), (g.couleur ?? '').trim(), longueur.trim(), epaisseur.trim().toLowerCase()].filter(Boolean).join(' · ');

/** Le modèle qui réunit les cases : un identifiant stable, lu sur son nom. */
export const modeleIdDe = (g: Pick<Grille, 'modele' | 'couleur'>): string =>
  `mod-${nomComparable([g.modele, g.couleur ?? ''].join(' ')).replace(/\s+/g, '-').slice(0, 60)}`;

/** Les lignes d'une grille : une par case remplie. Une case dont la fiche
    existe déjà (même nom) la reprend : son stock continue. Les autres
    portent ce que leur fiche sera : famille, catégorie, longueur, épaisseur,
    modèle, et le produit de la Gamme de leur longueur. */
export function lignesDeLaGrille<F extends { id: string; nom: string; actif?: boolean }>(
  g: Grille, fiches: readonly F[], nouvelId: () => string,
): LigneSimple[] {
  const lignes: LigneSimple[] = [];
  const modeleId = modeleIdDe(g);
  g.longueurs.forEach((l, i) => {
    g.epaisseurs.forEach((e, j) => {
      const q = Math.round(Number(g.quantites[i]?.[j]) || 0);
      if (q <= 0) return;
      const nom = nomDeLaCase(g, l.nom, e);
      const connue = ficheDuNom(nom, fiches);
      const cm = Number.parseFloat(l.nom.replace(',', '.'));
      const usage: Usage = g.vendues ? 'revente' : 'consommation';
      lignes.push({
        id: nouvelId(), nom: connue?.nom ?? nom, quantite: q, prix: Math.max(0, Number(l.achat) || 0), unite: g.unite || 'paquet', usage,
        ...(connue ? { produitId: connue.id } : {
          ficheNeuve: {
            famille: g.vendues ? 'revente' : 'meches',
            ...(g.categorieId ? { categorieId: g.categorieId } : {}),
            attributs: {
              ...(Number.isFinite(cm) ? { longueur: cm } : { longueur: l.nom.trim() }),
              epaisseur: e.trim(),
              ...((g.couleur ?? '').trim() ? { couleur: (g.couleur ?? '').trim() } : {}),
            },
            modeleId,
            ...(g.vendues && (l.vente ?? 0) > 0 ? {
              gamme: { nom: [g.modele.trim(), (g.couleur ?? '').trim(), l.nom.trim()].filter(Boolean).join(' · '), prixXof: Math.round(l.vente as number), categorieGamme: g.categorieGamme ?? 'meches' },
            } : {}),
          },
        }),
      });
    });
  });
  return lignes;
}
