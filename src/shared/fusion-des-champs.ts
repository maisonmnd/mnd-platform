/* ══ DEUX POSTES SUR LA MÊME FICHE — 20 novembre 2026 ══════════════════════
   « Corrige le problème des deux postes » (Yéman).

   CE QUI S'EST PASSÉ. Le 20 novembre, de 14 h 18 à 14 h 21, Yéman corrige
   sur son téléphone le nom et l'anniversaire d'une cliente ; sur le Mac du
   comptoir, le Trône porte encore la fiche d'avant, et Brice y fait signer
   l'autorisation de droit à l'image. Le Mac renvoie la fiche ENTIÈRE, sa
   copie d'avant : le nom et l'anniversaire reculent, puis reviennent, puis
   reculent encore, cinq écritures en deux minutes. L'état final était juste
   par chance.

   LA CAUSE. La synchronisation pesait la ligne entière : « le dernier geste
   gagne », et il gagnait TOUT, y compris les champs qu'il n'avait pas
   touchés. Une signature effaçait un nom.

   LA RÈGLE, À TROIS VOIES. Pour chaque champ (premier niveau de `data`), on
   compare trois versions : la BASE (ce que le poste savait du serveur quand
   il a fait son geste), la NÔTRE (le poste après son geste), la LEUR (le
   serveur maintenant).
     · le champ que nous avons changé prend notre valeur ;
     · celui que nous n'avons pas touché prend la leur ;
     · touché des deux côtés vers deux valeurs différentes, c'est une DISPUTE :
       le geste le plus récent la gagne, et le perdant est gardé en conflit,
       comme avant — mais pour ce champ seulement.
   Deux postes qui touchent deux champs différents de la même fiche ne se
   marchent donc plus dessus. Ce module est pur : `verifie-les-deux-postes`
   l'éprouve, et la synchronisation l'appelle.

   LES VERSEMENTS D'UNE FACTURE se réunissent par identifiant au lieu de se
   remplacer (2 décembre 2026, plus bas). */

import { reunisLesLiensDeReglement } from './lien-d-une-piece-pur';

type Objet = Record<string, unknown>;

const estObjet = (x: unknown): x is Objet => !!x && typeof x === 'object' && !Array.isArray(x);

/** Une valeur comparable : les clés rangées, à toute profondeur — jsonb rend
    les champs dans un autre ordre que le téléphone. `undefined` = absent. */
const canonique = (v: unknown): string => (v === undefined ? '\u0000absent' : JSON.stringify(v, (_k, x) =>
  (estObjet(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x)));

export type FusionDesChamps<T> = {
  /** La ligne fusionnée. */
  ligne: T;
  /** Les champs touchés des deux côtés, vers deux valeurs différentes. */
  disputes: string[];
  /** Parmi eux, ceux où NOTRE valeur a perdu (gardée en conflit par l'appelant). */
  perdus: string[];
  /** Ce que l'appelant garde en conflit quand une dispute est perdue : la
      ligne fusionnée portant NOS valeurs sur les champs perdus (le panneau
      ne montre qu'eux). Les versements d'une facture y restent RÉUNIS :
      seuls les versements disputés prennent notre valeur (3 décembre 2026,
      plus bas). Sans dispute perdue : la ligne fusionnée. */
  gardee: T;
};

/* ══ LES VERSEMENTS SE RÉUNISSENT AU LIEU DE SE REMPLACER — 2 décembre 2026 ══
   Les Portes du paiement, P5 (lot L15), validé par Yéman.

   CE QUI SE PERDAIT. Les versements d'une pièce (`payments`) et la trace de
   ses règlements en ligne (`reglementsEnLigne`) sont des TABLEAUX : pour la
   règle à trois voies, un seul champ. Le serveur pose un versement
   `kkia-…` (la page Régler, la porte de 0266) pendant qu'un poste en
   inscrit un au comptoir : les deux ont changé le même champ, c'est une
   dispute, et le plus récent emportait le tableau ENTIER. Le versement du
   serveur sortait de la pièce, ou celui du comptoir.

   LA RÈGLE, ÉLÉMENT PAR ÉLÉMENT, PAR IDENTIFIANT (seulement quand les deux
   côtés ont changé le tableau ; sinon, la règle du champ, telle quelle) :
     · un élément de la base que le poste a retiré sort — il l'avait vu, il
       a voulu le retirer ;
     · ce que le serveur a ajouté depuis reste, ce que le poste a ajouté
       reste ;
     · un même identifiant changé des deux côtés suit la règle du champ :
       le plus récent gagne, et le nôtre perdu est gardé en conflit ;
     · un tableau qui ne se prête pas à la réunion (un élément sans
       identifiant, un identifiant en double, autre chose qu'un tableau)
       se tranche comme avant.
   Les factures seules (`invoices`), ces deux champs seuls ; tous les autres
   champs, et les autres tables, gardent la règle du champ (les rendez-vous,
   `appointments.payments`, compris). La table est un argument OBLIGATOIRE :
   un appelant qui l'oublierait ne compile pas. Les quatre appelants (l'envoi,
   ce que l'écran absorbe après l'envoi, le direct, et l'arbitre de la file
   hors ligne) la nomment ; le banc `verifie-les-versements-se-reunissent`
   le prouve sur la vraie synchronisation.

   LA BASE FAIT TOUT. « Retiré par le poste » et « ajouté par le serveur » ne
   se distinguent que par elle : la dernière ligne que le poste tient du
   serveur (`lastPushed` à l'envoi, la base du geste `b` dans la file et au
   direct). Un élément absent de la base n'a pas pu être retiré par le
   poste : il reste.

   LE CONFLIT GARDE LE TABLEAU RÉUNI (3 décembre 2026, revue du lot). Une
   dispute perdue sur un versement gardait en conflit NOTRE tableau entier ;
   « Reprendre ma version » le reposait comme un geste neuf, sur une base qui
   portait déjà le versement KkiaPay du serveur : le poste semblait l'avoir
   retiré, et il sortait de la pièce sans rien dire. Le conflit garde donc
   le tableau réuni où seuls les versements disputés prennent notre valeur
   (`gardee`) : reprendre sa version ne retire rien que le serveur a posé. */
const PAR_IDENTIFIANT: ReadonlyMap<string, readonly string[]> = new Map([
  ['invoices', ['payments', 'reglementsEnLigne']],
]);

/** Les champs qui se réunissent par identifiant dans cette table. */
export const champsParIdentifiant = (table: string | undefined): readonly string[] =>
  (table ? PAR_IDENTIFIANT.get(table) ?? [] : []);

/** Les éléments d'un tableau, par identifiant ; absent = vide ; `null` quand
    le tableau ne se prête pas à la réunion. */
function parIdentifiant(v: unknown): Map<string, Objet> | null {
  if (v === undefined || v === null) return new Map();
  if (!Array.isArray(v)) return null;
  const m = new Map<string, Objet>();
  for (const x of v) {
    if (!estObjet(x) || typeof x.id !== 'string' || x.id === '' || m.has(x.id)) return null;
    m.set(x.id, x);
  }
  return m;
}

/** Réunit deux tableaux changés des deux côtés depuis `base`, élément par
    élément (voir plus haut). `null` : ils ne se réunissent pas. */
function reunisParIdentifiant(base: unknown, notre: unknown, leur: unknown, leurGagneLesDisputes: boolean):
  { valeur: unknown; dispute: boolean } | null {
  const B = parIdentifiant(base);
  const N = parIdentifiant(notre);
  const L = parIdentifiant(leur);
  if (!B || !N || !L) return null;
  let dispute = false;
  const garde = (id: string): Objet | undefined => {
    const b = canonique(B.get(id));
    const n = canonique(N.get(id));
    const l = canonique(L.get(id));
    const nousAvonsChange = n !== b;
    const ilsOntChange = l !== b;
    if (nousAvonsChange && ilsOntChange && n !== l) {
      dispute = true;
      return leurGagneLesDisputes ? L.get(id) : N.get(id);
    }
    return nousAvonsChange ? N.get(id) : L.get(id);
  };
  /* L'ordre : le nôtre, puis ce que le serveur a ajouté, dans le sien. */
  const reunis: Objet[] = [];
  for (const id of N.keys()) { const x = garde(id); if (x) reunis.push(x); }
  for (const id of L.keys()) { if (N.has(id)) continue; const x = garde(id); if (x) reunis.push(x); }
  const c = canonique(reunis);
  const valeur = c === canonique(notre) ? notre
    : c === canonique(leur) ? leur
      : reunis.length === 0 && (notre === undefined || notre === null) ? notre
        : reunis;
  return { valeur, dispute };
}

/**
 * Fusionne champ par champ ce que NOUS avons changé depuis `base` sur ce que
 * le serveur porte (`leur`). Sans base ou sans leur ligne (ligne neuve,
 * supprimée ailleurs, forme inattendue), rien ne se fusionne : notre ligne
 * part telle quelle, comme avant.
 * `leurGagneLesDisputes` : leur écriture est plus récente que notre geste.
 * `table` : la table de la ligne (obligatoire) ; elle dit les champs qui se
 * réunissent par identifiant (`champsParIdentifiant`), les versements d'une
 * facture. `undefined` : aucun, la règle du champ partout.
 */
export function fusionneLesChamps<T>(base: unknown, notre: T, leur: unknown, leurGagneLesDisputes: boolean, table: string | undefined): FusionDesChamps<T> {
  if (!estObjet(base) || !estObjet(notre) || !estObjet(leur)) return { ligne: notre, disputes: [], perdus: [], gardee: notre };
  const cles = new Set([...Object.keys(base), ...Object.keys(notre), ...Object.keys(leur)]);
  const parId = champsParIdentifiant(table);
  const ligne: Objet = {};
  /* Ce que garde le conflit : la ligne, NOS valeurs sur les champs perdus. */
  const nous: Objet = {};
  const disputes: string[] = [];
  const perdus: string[] = [];
  for (const k of cles) {
    const b = canonique(base[k]);
    const n = canonique(notre[k]);
    const l = canonique(leur[k]);
    const nousAvonsChange = n !== b;
    const ilsOntChange = l !== b;
    let v: unknown;
    let w: unknown;
    const reunis = nousAvonsChange && ilsOntChange && n !== l && parId.includes(k)
      ? reunisParIdentifiant(base[k], notre[k], leur[k], leurGagneLesDisputes) : null;
    if (reunis) {
      /* Les versements des deux côtés restent ; seul un même versement
         changé des deux côtés est une dispute, tranchée comme le champ. */
      if (reunis.dispute) {
        disputes.push(k);
        if (leurGagneLesDisputes) perdus.push(k);
      }
      v = reunis.valeur;
      /* Perdue, la dispute garde en conflit le tableau RÉUNI où seuls les
         versements disputés prennent notre valeur — jamais notre tableau
         entier, qui retirerait ce que le serveur a posé. */
      w = reunis.dispute && leurGagneLesDisputes
        ? (reunisParIdentifiant(base[k], notre[k], leur[k], false)?.valeur ?? v) : v;
    } else if (nousAvonsChange && ilsOntChange && n !== l && table === 'appointments' && k === 'lienDeReglement'
      && reunisLesLiensDeReglement(leurGagneLesDisputes ? leur[k] : notre[k], leurGagneLesDisputes ? notre[k] : leur[k])
        !== (leurGagneLesDisputes ? leur[k] : notre[k])) {
      /* DEUX POSTES, DEUX JETONS (17 décembre 2026, les Portes du paiement,
         vague E, critique #8) : un poste hors ligne a tiré son jeton pendant
         que le serveur en posait un autre. Le lien du gagnant reste ; le
         jeton du perdant entre dans ses `anciens`, que la page « Régler »
         lit aussi : les deux messages partis mènent à la même séance. Rien
         ne se garde en conflit : aucun lien parti ne se perd. */
      disputes.push(k);
      v = reunisLesLiensDeReglement(leurGagneLesDisputes ? leur[k] : notre[k], leurGagneLesDisputes ? notre[k] : leur[k]);
      w = v;
    } else if (nousAvonsChange && ilsOntChange && n !== l) {
      disputes.push(k);
      if (leurGagneLesDisputes) perdus.push(k);
      v = leurGagneLesDisputes ? leur[k] : notre[k];
      w = notre[k];
    } else {
      v = nousAvonsChange ? notre[k] : leur[k];
      w = v;
    }
    if (v !== undefined) ligne[k] = v;
    if (w !== undefined) nous[k] = w;
  }
  /* L'ordre des champs suit le nôtre, puis les nouveaux : l'écran ne
     redessine pas une fiche pour un ordre. */
  const range = (x: Objet): T => {
    const r: Objet = {};
    for (const k of Object.keys(notre)) if (k in x) r[k] = x[k];
    for (const k of Object.keys(x)) if (!(k in r)) r[k] = x[k];
    return r as T;
  };
  const rangee = range(ligne);
  return { ligne: rangee, disputes: disputes.sort(), perdus: perdus.sort(), gardee: perdus.length ? range(nous) : rangee };
}

/** Deux lignes portent le même contenu, champs rangés autrement. */
export const memeLigne = (a: unknown, b: unknown): boolean => canonique(a) === canonique(b);
