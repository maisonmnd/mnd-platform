/* ══ LA CENTRALE D'ACHAT — LA LECTURE DES CATALOGUES — 29 novembre 2026 ══
   Le cahier : « des PDF, des tableurs, des images, des captures, des devis,
   des liens ; Claude en tire des brouillons à relire ; n'invente jamais ce
   qui manque ; repère les doublons ».

   LA MÊME PORTE QUE L'ACHAT PAR PHOTOS. Le chantier `achat` d'ia-maison
   (mêmes départements : la vente et les finances) : aucune fonction neuve à
   poser. Le Trône rend lui-même les pages d'un PDF en images (pdfjs) et un
   tableur en texte (fflate) ; un lien se lit par le texte qu'on colle,
   jamais en allant chercher le site à sa place.

   RIEN N'EST INVENTÉ, ET CE MODULE NE CROIT RIEN. Chaque champ rendu porte
   sa source (« page 2 », « ligne 14 ») ; un champ sans source n'a pas été
   lu, il est refusé (`champHonnete`). Une devise devient l'un des codes que
   la Maison connaît, une unité son nom court, un nombre un nombre. Ce que
   le document ne dit pas reste vide : l'écran le montre « à compléter ».
   MODULE PUR, éprouvé par `verifie-la-centrale`. */
import type { ChantierIa, UsageIa } from './ia-maison-pur';
import { champHonnete, uniteNormale, type BrouillonProduit, type ChampLu, type Emballage } from './centrale-d-achat-pur';

export const CHANTIER_DU_CATALOGUE: ChantierIa = 'achat';
export const usageDuCatalogue = (avecPages: boolean): UsageIa => (avecPages ? 'image' : 'texte');
/** Six pages par lecture : le plafond d'images de la fonction ia-maison. */
export const PAGES_MAX = 6;
/** Le texte d'un tableur ou d'une page collée, au plus (la fonction en
    accepte 40 000 avec la consigne). */
export const SIGNES_MAX_DU_TEXTE = 30_000;
export const PRODUITS_MAX = 40;
/** Ce que la réponse tient (4 000 jetons au plus, chaque champ avec sa
    source) : vingt produits par lecture, la suite à la lecture suivante. */
export const PRODUITS_PAR_LECTURE = 20;

export type FicheDuCatalogue = { id: string; nom: string };

export function consigneDuCatalogue(o: { fiches: readonly FicheDuCatalogue[]; fournisseur?: string; nature: 'pages' | 'texte' }): string {
  return [
    `Tu lis ${o.nature === 'pages' ? 'les pages' : 'le texte'} d’un catalogue, d’un devis ou d’une liste de prix${o.fournisseur ? ` du fournisseur « ${o.fournisseur} »` : ''}, pour la Maison MND, maison de soin et de création de locks à Cotonou.`,
    'Pour chaque produit distinct proposé, rends une ligne. CHAQUE CHAMP est un objet { valeur, source } :',
    '- valeur : ce que le document dit, tel quel (un nombre s’écrit en chiffres) ;',
    `- source : où tu l’as lu, court et précis (${o.nature === 'pages' ? '« page 2 », « page 3, tableau »' : '« ligne 14 », « colonne Prix, ligne 14 »'}).`,
    'SI LE DOCUMENT NE DIT PAS UN CHAMP, valeur et source sont des chaînes vides. N’INVENTE RIEN : ni prix, ni quantité, ni poids, ni minimum, ni délai, ni devise que le document n’écrit pas. Un champ deviné est pire qu’un champ vide.',
    'Les champs :',
    '- nom : le nom du produit, sa variante comprise (couleur, longueur, modèle) ;',
    '- reference : la référence du fournisseur (SKU, code article) ;',
    '- categorie : le genre de produit, en un ou deux mots français (« Mèches », « Shampoing », « Chouchou », « Casque ») ;',
    '- prix : le prix d’UN colis tel que vendu, en chiffres ; un prix dégressif : le prix de la plus petite quantité, et les autres paliers dans les remarques ;',
    '- devise : le code de la devise (XOF pour franc CFA ou F CFA, USD, EUR, CNY, NGN, GHS) ;',
    '- emballage : ce qui se commande (pièce, paquet, lot, carton, boîte, flacon, sachet, rouleau, set) ;',
    '- quantiteParColis : combien d’unités dans ce colis, en chiffres ;',
    '- uniteStock : ce que comptent ces unités (pièce, paquet, ml, g, flacon…) ;',
    '- moq : le minimum de commande, en colis ;',
    '- poids : le poids d’un colis en kilos, s’il est écrit ;',
    '- delaiJours : le délai de fabrication ou de livraison, en jours ;',
    '- image : si une photo du produit se voit, sa description courte, et sa page en source ;',
    '- attributs : les caractéristiques écrites (couleur, longueur, contenance, matière, marque, taille), chacune { valeur, source }.',
    `Au plus ${PRODUITS_PAR_LECTURE} produits par lecture : s’il y en a davantage, rends les ${PRODUITS_PAR_LECTURE} premiers et dis dans les remarques combien il en reste et à partir de quelle page ou de quelle ligne. Le même produit vu deux fois ne fait qu’une ligne. Dans les remarques aussi : ce qui empêche de lire, les paliers de prix, les conditions (acompte, frais de port).`,
    ...(o.fiches.length ? ['', 'LES FICHES QUE LA MAISON A DÉJÀ (pour t’aider à nommer pareil, rien de plus) :', ...o.fiches.slice(0, 150).map((f) => `- ${f.nom}`)] : []),
  ].join('\n');
}

const CHAMP = { type: 'object', properties: { valeur: { type: 'string' }, source: { type: 'string' } }, required: ['valeur', 'source'] };

export const SCHEMA_DU_CATALOGUE: Record<string, unknown> = {
  type: 'object',
  properties: {
    produits: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nom: CHAMP, reference: CHAMP, categorie: CHAMP, prix: CHAMP, devise: CHAMP, emballage: CHAMP,
          quantiteParColis: CHAMP, uniteStock: CHAMP, moq: CHAMP, poids: CHAMP, delaiJours: CHAMP, image: CHAMP,
          attributs: { type: 'object', additionalProperties: CHAMP },
        },
        required: ['nom', 'prix', 'devise', 'emballage', 'quantiteParColis', 'uniteStock'],
      },
    },
    remarques: { type: 'array', items: { type: 'string' } },
  },
  required: ['produits', 'remarques'],
};

/* ── LIRE CE QUE CLAUDE A RENDU ─────────────────────────────────────────── */

/** « 1 200 », « 12,50 », « $12.5 », « 3 500 F », « 1,200 », « 1.200.000 »
    → un nombre ; sinon null. Les règles, dans l'ordre :
    ① les espaces sont des milliers ;
    ② virgule ET point : le dernier des deux sépare les décimales ;
    ③ des groupes de trois chiffres après une virgule (« 1,200 », « 12,500,000 »)
       sont des milliers, une autre virgule sépare les décimales (« 12,50 ») ;
    ④ plusieurs points en groupes de trois (« 1.200.000 ») sont des milliers,
       un seul point sépare les décimales (« 12.5 »). */
export function lisUnNombre(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').replace(/[\s  ]/g, '').replace(/[^0-9.,-]/g, '');
  if (!/\d/.test(s)) return null;
  const virgule = s.lastIndexOf(','); const point = s.lastIndexOf('.');
  let n = s;
  if (virgule >= 0 && point >= 0) n = virgule > point ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (virgule >= 0) n = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (point >= 0 && /^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) n = s.replace(/\./g, '');
  const x = parseFloat(n);
  return Number.isFinite(x) ? x : null;
}

const DEVISES_CONNUES: Record<string, string> = {
  XOF: 'XOF', F: 'XOF', FCFA: 'XOF', CFA: 'XOF', 'F CFA': 'XOF', FRANCS: 'XOF', FRANC: 'XOF',
  USD: 'USD', $: 'USD', 'US$': 'USD', DOLLAR: 'USD', DOLLARS: 'USD',
  EUR: 'EUR', '€': 'EUR', EURO: 'EUR', EUROS: 'EUR',
  CNY: 'CNY', RMB: 'CNY', '¥': 'CNY', YUAN: 'CNY',
  NGN: 'NGN', NAIRA: 'NGN', '₦': 'NGN', GHS: 'GHS', CEDI: 'GHS', GBP: 'GBP', '£': 'GBP', XAF: 'XAF',
};
export const deviseLue = (v: unknown): string | null => DEVISES_CONNUES[String(v ?? '').trim().toUpperCase()] ?? null;

const texteCourt = (max: number) => (v: unknown): string | null => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
const positif = (v: unknown): number | null => { const n = lisUnNombre(v); return n != null && n > 0 ? n : null; };
const entierPositif = (v: unknown): number | null => { const n = lisUnNombre(v); return n != null && n > 0 ? Math.round(n) : null; };
const entierOuZero = (v: unknown): number | null => { const n = lisUnNombre(v); return n != null && n >= 0 ? Math.round(n) : null; };
const unite = (v: unknown): string | null => { const s = String(v ?? '').trim(); return s ? uniteNormale(s).slice(0, 30) : null; };

type Rendu = { produits?: unknown; remarques?: unknown };
type ChampRendu = { valeur?: unknown; source?: unknown } | undefined;

/** LA LECTURE D'UN RENDU : des brouillons (sans identifiant ni branche,
    posés par l'appelant), et les remarques. Une ligne sans nom ne fait pas
    de brouillon : on ne relit pas un produit dont on ne sait pas ce qu'il est. */
export function lisLeCatalogue(rendu: unknown, documentId: string): { brouillons: Omit<BrouillonProduit, 'id'>[]; remarques: string[] } {
  const r = (rendu && typeof rendu === 'object' ? rendu : {}) as Rendu;
  const liste = Array.isArray(r.produits) ? r.produits.slice(0, PRODUITS_MAX) : [];
  const brouillons: Omit<BrouillonProduit, 'id'>[] = [];
  for (const brut of liste) {
    if (!brut || typeof brut !== 'object') continue;
    const p = brut as Record<string, ChampRendu>;
    const nom = champHonnete(p.nom, texteCourt(140));
    if (nom.valeur == null) continue;
    const attributs: Record<string, ChampLu<string>> = {};
    const a = (brut as Record<string, unknown>).attributs;
    if (a && typeof a === 'object') {
      for (const [k, v] of Object.entries(a as Record<string, ChampRendu>).slice(0, 12)) {
        const cle = k.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
        const c = champHonnete(v, texteCourt(60));
        if (cle && c.valeur != null) attributs[cle] = c;
      }
    }
    brouillons.push({
      documentId,
      nom,
      reference: champHonnete(p.reference, texteCourt(60)),
      categorie: champHonnete(p.categorie, texteCourt(40)),
      attributs,
      prix: champHonnete(p.prix, positif),
      devise: champHonnete(p.devise, deviseLue),
      emballage: champHonnete(p.emballage, unite),
      quantiteParColis: champHonnete(p.quantiteParColis, positif),
      uniteStock: champHonnete(p.uniteStock, unite),
      moq: champHonnete(p.moq, entierPositif),
      poids: champHonnete(p.poids, positif),
      delaiJours: champHonnete(p.delaiJours, entierOuZero),
      image: champHonnete(p.image, texteCourt(120)),
    });
  }
  const remarques = Array.isArray(r.remarques) ? r.remarques.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, 10).map((x) => x.slice(0, 300)) : [];
  return { brouillons, remarques };
}

/** L'EMBALLAGE D'UN BROUILLON, pour son offre : un lot de 50 pièces devient
    { unite: 'lot', contient: [{ 50, 'pièce' }] } ; un colis qui est déjà
    l'unité (une pièce vendue à la pièce) ne contient rien. Null tant que
    l'emballage ou ce qu'il contient manque : on ne le devine pas. */
export function emballageDuBrouillon(b: Pick<BrouillonProduit, 'emballage' | 'quantiteParColis' | 'uniteStock'>): Emballage | null {
  const colis = b.emballage.valeur; const n = b.quantiteParColis.valeur; const u = b.uniteStock?.valeur ?? null;
  if (!colis || n == null) return null;
  const unit = u ?? colis;
  if (uniteNormale(unit) === uniteNormale(colis) && n === 1) return { unite: colis, contient: [] };
  return { unite: colis, contient: [{ quantite: n, unite: unit }] };
}

/* ── LE TEXTE D'UN TABLEUR ─────────────────────────────────────────────── */

/** Les cellules d'une feuille Excel (XML d'`xl/worksheets/sheetN.xml`) en
    lignes de texte séparées par des tabulations, avec les chaînes partagées.
    Assez pour qu'on le lise ; on n'en fait pas un tableur. */
export function lignesDeLaFeuille(feuille: string, partagees: readonly string[]): string[] {
  const lignes: string[] = [];
  const reLigne = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  const reCellule = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let m: RegExpExecArray | null;
  while ((m = reLigne.exec(feuille))) {
    const cellules: string[] = [];
    let c: RegExpExecArray | null;
    reCellule.lastIndex = 0;
    while ((c = reCellule.exec(m[1]))) {
      const attrs = c[1] ?? ''; const corps = c[2] ?? '';
      const t = /\bt="([^"]+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(corps)?.[1];
      const enLigne = /<t[^>]*>([\s\S]*?)<\/t>/.exec(corps)?.[1];
      let x = '';
      if (t === 's' && v != null) x = partagees[Number(v)] ?? '';
      else if (t === 'inlineStr' && enLigne != null) x = enLigne;
      else if (v != null) x = v;
      cellules.push(decodeXml(x).replace(/[\t\r\n]+/g, ' ').trim());
    }
    if (cellules.some(Boolean)) lignes.push(cellules.join('\t'));
  }
  return lignes;
}

/** Les chaînes partagées d'un classeur (`xl/sharedStrings.xml`). */
export function chainesPartagees(xml: string): string[] {
  const sortie: string[] = [];
  const reSi = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = reSi.exec(xml))) {
    const morceaux = [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]);
    sortie.push(decodeXml(morceaux.join('')));
  }
  return sortie;
}

const decodeXml = (s: string): string =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d))).replace(/&amp;/g, '&');

/** Un texte trop long se coupe, et le dit. */
export function texteBorne(t: string): { texte: string; coupe: boolean } {
  return t.length > SIGNES_MAX_DU_TEXTE ? { texte: t.slice(0, SIGNES_MAX_DU_TEXTE), coupe: true } : { texte: t, coupe: false };
}
