/* LE STOCK SIMPLIFIÉ, ÉPROUVÉ — la part qui tourne. Lancé par
   `node scripts/verifie-le-stock-simplifie.mjs` (voir ce fichier). Il importe
   la vraie couche de données (`stock.ts`) et le juge pur (`le-stock-pur`). */
import {
  produitsStockStore, mouvementsStockStore,
  assureLaFiche, idDeLaFicheDeGamme, CATEGORIES_SANS_FICHE,
  venteGamme, bougerStockGamme, corrigerStockGamme, creerProduitStock, stockDe, stocksParProduit, reappro,
  type ProduitStock,
} from '../src/shared/stock';
import { productsStore, type CatalogCategory, type Product } from '../src/shared/catalog';
import { CATEGORIE_DES_ATTENTIONS } from '../src/shared/attentions';
import {
  lignesDuStock, etatDeLaLigne, ficheARacheter, margeDeLaLigne, valeurEnRayon, pointsARegarder, rayonDeLaFamille,
  mouvementDit, ecartDuComptage, etatDuComptage, valeurDeLEcart, estUnePerte, noteDuComptage, dernierComptage,
  prestationsFaites, partDuPrix, partDeLaJauge,
} from '../src/shared/le-stock-pur';

const J = '2026-12-01';
const BR = 'br';
let n = 0;
let ko = 0;
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n += 1;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko += 1;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} -> ${JSON.stringify(obtenu)}`);
  if (!ok) console.log(`       attendu ${JSON.stringify(attendu)}`);
};
const stock = (id: string) => stockDe(id, mouvementsStockStore.get());
const fichesDe = (gid: string) => produitsStockStore.get().filter((p) => p.catalogProductId === gid);
const miroir = (gid: string) => productsStore.get().find((g) => g.id === gid)?.stock;
const prod = (id: string, name: string, priceXof: number, st: number, order: number, categoryId = 'home-rituals'): Product => ({ id, categoryId, name, priceXof, stock: st, order });

/* ══ 1. TOUT PRODUIT A SA FICHE ═════════════════════════════════════ */
productsStore.set(() => [
  prod('g1', 'Chapeau de douche', 2000, 4, 1),
  prod('g2', 'T444Z', 25000, -2, 2),
  prod('g0', 'Trousse', 18000, 0, 3),
  prod('att1', 'Jus de bissap', 1000, 5, 4, CATEGORIE_DES_ATTENTIONS),
  prod('g5', 'Bonnet', 7000, 7, 5),
  prod('g6', 'Durag', 5000, 3, 6),
]);
dit('les attentions sont la categorie sans fiche', [CATEGORIE_DES_ATTENTIONS], [...CATEGORIES_SANS_FICHE]);
dit('une vente sans fiche ecrit quand meme au journal', true, venteGamme('g1', 1, 'F-2026-900', J, BR));
dit('... la fiche est nee, a l identifiant du produit, liee, en Revente', [idDeLaFicheDeGamme('g1'), 'revente', 'PRD-REV-01', true],
  fichesDe('g1').map((p) => [p.id, p.famille, p.code, p.actif])[0]);
dit('... le compteur du jour devient le stock de depart, puis la vente', [[4, 'Inventaire initial'], [-1, 'F-2026-900']],
  mouvementsStockStore.get().filter((m) => m.produitId === idDeLaFicheDeGamme('g1')).map((m) => [m.quantite, m.note ?? m.reference]));
dit('... le stock derive et le miroir de la caisse disent 3', [3, 3], [stock(idDeLaFicheDeGamme('g1')), miroir('g1')]);
dit('sans branche, la fiche ne nait pas : l ancien chemin', [false, 0], [venteGamme('g0', 1, 'F-2026-901', J), fichesDe('g0').length]);
dit('un + au comptoir cree la fiche, le compteur negatif garde', [true, -1, -1],
  [bougerStockGamme('g2', 1, 'Un de plus, au comptoir', J, BR), stock(idDeLaFicheDeGamme('g2')), miroir('g2')]);
dit('une attention a la carte ne recoit jamais de fiche', [false, 0], [venteGamme('att1', 1, 'F-2026-902', J, BR), fichesDe('att1').length]);
dit('un produit que la Gamme ne connait pas rend la main', false, venteGamme('nulle-part', 1, 'F-2026-903', J, BR));
dit('redemandee, la fiche est la meme : une seule, un seul stock de depart', [idDeLaFicheDeGamme('g1'), 1, 1],
  [assureLaFiche('g1', BR, J)?.id, fichesDe('g1').length, mouvementsStockStore.get().filter((m) => m.produitId === idDeLaFicheDeGamme('g1') && m.note === 'Inventaire initial').length]);
/* Deux postes : l'autre a déjà écrit le stock de départ, sa fiche pas encore descendue. */
mouvementsStockStore.set((prev) => [...prev, { id: 'mvt-ini-g5', branchId: BR, date: J, type: 'ajustement', produitId: idDeLaFicheDeGamme('g5'), quantite: 7, note: 'Inventaire initial' }]);
dit('deux postes : le stock de depart ne s ecrit pas deux fois', [idDeLaFicheDeGamme('g5'), 7], [assureLaFiche('g5', BR, J)?.id, stock(idDeLaFicheDeGamme('g5'))]);
/* Une fiche liée mais désactivée : on n'en refait pas une seconde. */
produitsStockStore.set((prev) => [...prev, {
  id: 'stk-vieille', branchId: BR, code: 'PRD-REV-90', nom: 'Durag', famille: 'revente', unite: 'pièce', prixAchatXof: 0, seuilAlerte: 3, stockCible: 6, actif: false, catalogProductId: 'g6',
}]);
dit('une fiche liee desactivee ne se double pas', [undefined, false, 1], [assureLaFiche('g6', BR, J)?.id, venteGamme('g6', 1, 'F-2026-904', J, BR), fichesDe('g6').length]);
dit('corriger un produit sans fiche la fait naitre, puis ecrit l ecart', [true, 5, 5], [corrigerStockGamme('g0', 5, 'Comptage du 1 déc.', J, BR), stock(idDeLaFicheDeGamme('g0')), miroir('g0')]);

/* « À racheter » compte comme la liste de courses des Achats. */
creerProduitStock(BR, { nom: 'Gel', famille: 'consommable', unite: 'pot', seuilAlerte: 1, stockCible: 1 }, 1, J);
creerProduitStock(BR, { nom: 'Shampooing', famille: 'consommable', unite: 'flacon', seuilAlerte: 2, stockCible: 10 }, 2, J);
{
  const fiches = produitsStockStore.get();
  const mvts = mouvementsStockStore.get();
  const st = stocksParProduit(mvts);
  const courses = [...reappro(fiches, mvts, BR).values()].reduce((t, l) => t + l.length, 0);
  const aRacheter = fiches.filter((p) => p.actif && p.branchId === BR && ficheARacheter(p, st.get(p.id) ?? 0)).length;
  dit('A racheter du stock = la liste de courses des Achats', courses, aRacheter);
}

/* ══ 2. UN PRODUIT, UNE LIGNE ═══════════════════════════════════════ */
const fiche = (id: string, x: Partial<ProduitStock>): ProduitStock => ({
  id, branchId: BR, code: `PRD-${id}`, nom: id, famille: 'revente', unite: 'pièce', prixAchatXof: 0, seuilAlerte: 3, stockCible: 6, actif: true, ...x,
});
const cats: CatalogCategory[] = [
  { id: 'home-rituals', code: 'HR', fon: 'À la maison', label: 'Le soin à la maison', enabled: true, produits: true, order: 30 },
  { id: 'meches', code: 'MCH', fon: 'Mèches & Extensions', label: '', enabled: true, produits: true, order: 31 },
] as CatalogCategory[];
const gamme: Product[] = [
  prod('p1', 'Perfectodil 5 %', 25000, 0, 1),
  prod('p2', 'Chapeau de douche', 2000, 2, 2),
  prod('p3', 'Extensions 30 cm', 15000, 0, 1, 'meches'),
  prod('p5', 'Vieux spray', 5000, 9, 3),
  prod('p6', 'Recharge Spray', 6000, 0, 4),
  prod('p7', 'Gel Edge control', 0, 1, 5),
  { ...prod('p8', 'Brume hydratante', 0, 0, 6), boutique: { rayon: 'quotidien' } } as Product,
  prod('p9', 'Perles bois clair, sachet', 1000, 10, 7),
  prod('pA', 'Extensions naturelles', 15000, 11, 2, 'meches'),
  prod('pB', 'Extensions naturelles', 1500, 14, 3, 'meches'),
  prod('att', 'Jus', 1000, 3, 9, CATEGORIE_DES_ATTENTIONS),
];
const fiches: ProduitStock[] = [
  fiche('f1', { nom: 'Perfectodil 5 %', catalogProductId: 'p1', prixAchatXof: 12000, seuilAlerte: 3, stockCible: 8 }),
  fiche('f3a', { nom: 'Extensions 30 cm, fine', catalogProductId: 'p3', prixAchatXof: 9000, seuilAlerte: 1, stockCible: 3 }),
  fiche('f3b', { nom: 'Extensions 30 cm, moyenne', catalogProductId: 'p3', prixAchatXof: 11000, seuilAlerte: 1, stockCible: 3 }),
  fiche('f4', { nom: 'Huile de Baobab', prixAchatXof: 4000, seuilAlerte: 0, stockCible: 0 }),
  fiche('f5', { nom: 'Vieux spray', catalogProductId: 'p5', actif: false }),
  fiche('f6', { nom: 'Recharge Spray', catalogProductId: 'p6' }),
  fiche('f6b', { nom: 'Recharge Spray', seuilAlerte: 3, stockCible: 12 }),
  fiche('f7', { nom: 'Gel Edge control', catalogProductId: 'p7', prixAchatXof: 2500 }),
  fiche('f8', { nom: 'Brume hydratante', catalogProductId: 'p8', prixAchatXof: 3000 }),
  fiche('fA', { nom: 'Extensions naturelles', catalogProductId: 'pA', prixAchatXof: 9000 }),
  fiche('fB', { nom: 'Extensions naturelles', catalogProductId: 'pB', prixAchatXof: 900 }),
  fiche('c1', { nom: 'Gel Eco Styler', famille: 'consommable', unite: 'pot', prixAchatXof: 1500, seuilAlerte: 1, stockCible: 1 }),
  fiche('c2', { nom: 'Shampooing mentholé', famille: 'consommable', unite: 'flacon', prixAchatXof: 800, seuilAlerte: 2, stockCible: 10 }),
  fiche('c3', { nom: 'Perles bois clair, sachet', famille: 'consommable', unite: 'sachet', prixAchatXof: 3500, seuilAlerte: 1, stockCible: 1 }),
  fiche('m1', { nom: 'Mèches X-Pression', famille: 'meches', unite: 'paquet', prixAchatXof: 2500, seuilAlerte: 1, stockCible: 2 }),
  fiche('j1', { nom: 'Gants', famille: 'jetable', unite: 'boîte', prixAchatXof: 3000, seuilAlerte: 0, stockCible: 0 }),
  fiche('e1', { nom: 'Enseigne R1', famille: 'equipement', seuilAlerte: 0, stockCible: 0 }),
  fiche('x1', { nom: 'Autre maison', famille: 'consommable', branchId: 'autre' }),
  fiche('x2', { nom: 'Perfectodil 5 %', catalogProductId: 'p1', branchId: 'autre', prixAchatXof: 1 }),
];
const stocks = new Map<string, number>([
  ['f1', 7], ['f3a', 1], ['f3b', 4], ['f4', 4], ['f5', 9], ['f6', 11], ['f6b', 12], ['f7', 1], ['f8', 0], ['fA', 11], ['fB', -1],
  ['c1', 1], ['c2', 2], ['c3', 1], ['m1', 2], ['j1', 0], ['e1', 0], ['x1', 50], ['x2', 99],
]);
const lignes = lignesDuStock({ gamme, fiches, stocks, categories: cats, branchId: BR, sansFiche: CATEGORIES_SANS_FICHE });
const L = (cle: string) => lignes.find((l) => l.cle === cle)!;
const etat = (cle: string) => etatDeLaLigne(L(cle), stocks);

dit('un equipement n a pas de rayon, une attention n a pas de ligne, l autre maison non plus', [null, false, false, false],
  [rayonDeLaFamille('equipement'), lignes.some((l) => l.cle === 'f:e1'), lignes.some((l) => l.cle === 'g:att'), lignes.some((l) => l.cle === 'f:x1')]);
dit('les rayons : revente a vendre, consommable et meches aux soins, jetable et fourniture au materiel', ['vendre', 'soins', 'soins', 'materiel', 'materiel'],
  [rayonDeLaFamille('revente'), rayonDeLaFamille('consommable'), rayonDeLaFamille('meches'), rayonDeLaFamille('jetable'), rayonDeLaFamille('fourniture')]);
dit('un produit vendu et sa fiche font UNE ligne : prix, cout, marge, stock', [1, 25000, 12000, 52, 7, 8, 'assez'],
  [L('g:p1').fiches.length, L('g:p1').venteXof, L('g:p1').achatXof, margeDeLaLigne(L('g:p1')), L('g:p1').stock, L('g:p1').cible, etat('g:p1')]);
dit('... la fiche d une autre maison ne compte pas dans celle-ci', ['f1'], L('g:p1').fiches.map((x) => x.id));
dit('sans fiche : le compteur de la caisse, bientot a racheter a 3 ou moins', [0, 2, 'bientot', false], [L('g:p2').fiches.length, L('g:p2').stock, etat('g:p2'), L('g:p2').ficheAilleurs]);
dit('un modele et ses cases : le stock s additionne, le cout se pese par le stock', [2, 5, 10600], [L('g:p3').fiches.length, L('g:p3').stock, L('g:p3').achatXof]);
dit('une fiche a vendre sans produit : sa ligne, pas a la caisse', ['vendre', undefined, 4, 'assez'], [L('f:f4').rayon, L('f:f4').produit?.id, L('f:f4').stock, etat('f:f4')]);
dit('une fiche liee desactivee : la ligne garde le compteur, sans etre « sans fiche »', [0, true, 9], [L('g:p5').fiches.length, L('g:p5').ficheAilleurs, L('g:p5').stock]);
dit('prevenir a 1, racheter jusqu a 1, il en reste 1 : rien a racheter', ['assez', false], [etat('f:c1'), ficheARacheter(fiches.find((x) => x.id === 'c1')!, 1)]);
dit('au seuil avec de quoi racheter : bientot', 'bientot', etat('f:c2'));
dit('les etats : sous zero a recompter, zero non suivi, zero suivi en rupture', ['recompter', 'non_suivi', 'rupture'], [etat('g:pB'), etat('f:j1'), etat('g:p8')]);
dit('la jauge : le stock contre la quantite visee, bornee', [87.5, 100, 0], [partDeLaJauge(L('g:p1')), partDeLaJauge({ stock: 9, cible: 6 }), partDeLaJauge({ stock: -1, cible: 6 })]);
dit('l ordre : a vendre, puis les soins, puis le materiel', ['vendre', 'soins', 'materiel'], [...new Set(lignes.map((l) => l.rayon))]);
dit('a vendre en rayon : le stock positif au prix de vente', 7 * 25000 + 2 * 2000 + 5 * 15000 + 9 * 5000 + 11 * 6000 + 10 * 1000 + 11 * 15000,
  valeurEnRayon(lignes.filter((l) => !['g:p7', 'f:f4', 'f:f6b'].includes(l.cle))).xof);

/* ══ 3. À REGARDER ══════════════════════════════════════════════════ */
const points = pointsARegarder(lignes);
const point = <K extends string>(cle: K) => points.filter((p) => p.cle === cle);
dit('sans fiche : le produit de la caisse jamais repris, pas celui dont la fiche est eteinte', [['g:p2', 'g:p9']],
  point('sans_fiche').map((p) => ('lignes' in p ? p.lignes.map((l) => l.cle) : [])));
dit('sans prix d achat : les lignes dont une fiche n en porte pas', ['g:p6', 'f:f6b'],
  point('sans_prix_achat').flatMap((p) => ('lignes' in p ? p.lignes.map((l) => l.cle) : [])));
dit('sous zero', ['g:pB'], point('sous_zero').flatMap((p) => ('lignes' in p ? p.lignes.map((l) => l.cle) : [])));
dit('en double : un produit et une fiche seule, on sait laquelle garder ; deux produits, non',
  [['Recharge Spray', 'g:p6', 'f:f6b'], ['Extensions naturelles', undefined, undefined]],
  point('en_double').map((p) => (p.cle === 'en_double' ? [p.nom, p.aGarder, p.aRanger] : [])));
dit('pas a la caisse : la fiche a vendre seule, sauf celle deja dite en double', ['f:f4'],
  point('pas_a_la_caisse').flatMap((p) => ('lignes' in p ? p.lignes.map((l) => l.cle) : [])));
dit('vendu a zero : le produit du comptoir, pas l article « Bientot » de la Boutique', ['g:p7'],
  point('vendu_a_zero').flatMap((p) => ('lignes' in p ? p.lignes.map((l) => l.cle) : [])));
dit('a perte : le meme nom s achete plus cher aux soins qu il ne se vend', [['g:p9', 1000, 3500, 'f:c3']],
  point('a_perte').map((p) => (p.cle === 'a_perte' ? [p.ligne.cle, p.venteXof, p.achatXof, p.ailleurs?.cle] : [])));

/* ══ 4. CORRIGER ET COMPTER ═════════════════════════════════════════ */
dit('une case vide ne compte pas : le silence n est pas un zero', [null, 0, -2, 3], [ecartDuComptage(5, null), ecartDuComptage(5, 5), ecartDuComptage(5, 3), ecartDuComptage(-1, 2)]);
dit('l etat d un comptage, en mots', ['Pas compté', 'Juste', 'Il en manque 2', '3 de trop'],
  [etatDuComptage(null).mot, etatDuComptage(0).mot, etatDuComptage(-2).mot, etatDuComptage(3).mot]);
dit('l ecart vaut au prix d achat, sinon au prix de vente', [-24000, -50000, 0], [valeurDeLEcart({ achatXof: 12000, venteXof: 25000 }, -2), valeurDeLEcart({ venteXof: 25000 }, -2), valeurDeLEcart({}, -2)]);
dit('abime ou perdu, en moins, est une perte ; en plus, une correction', [true, false, false], [estUnePerte('Abîmé ou perdu', -1), estUnePerte('Abîmé ou perdu', 1), estUnePerte('Offert', -1)]);
dit('la note d un comptage dit son jour et sa raison', 'Comptage du 1 déc. · Offert', noteDuComptage('1 déc.', 'Offert'));
dit('le dernier comptage : les notes de comptage de la maison, pas les autres', '2026-11-20', dernierComptage([
  { type: 'ajustement', note: 'Inventaire du 31 oct. · casse', date: '2026-10-31', branchId: BR },
  { type: 'perte', note: 'Comptage du 20 nov. · Abîmé ou perdu', date: '2026-11-20', branchId: BR },
  { type: 'ajustement', note: 'Un de plus, au comptoir', date: '2026-11-28', branchId: BR },
  { type: 'ajustement', note: 'Comptage du 30 nov. · Offert', date: '2026-11-30', branchId: 'autre' },
  { type: 'sortie_vente', note: 'Comptage du 29 nov.', date: '2026-11-29', branchId: BR },
], BR));
dit('l historique en mots', ['Stock de départ', 'Correction · Offert', 'Vendu à la caisse', 'Reçu', 'Comptage du 1 déc. · Offert', 'Perte · casse'], [
  mouvementDit({ type: 'ajustement', note: 'Inventaire initial' }), mouvementDit({ type: 'ajustement', note: 'Offert' }),
  mouvementDit({ type: 'sortie_vente', note: 'ignorée' }), mouvementDit({ type: 'entree_achat' }),
  mouvementDit({ type: 'ajustement', note: 'Comptage du 1 déc. · Offert' }), mouvementDit({ type: 'perte', note: 'casse' }),
]);

/* ══ 5. LES SOINS ═══════════════════════════════════════════════════ */
const faites = prestationsFaites([
  { branchId: BR, date: '2026-11-10', status: 'honoré', serviceIds: ['souffle', 'reprise'] },
  { branchId: BR, date: '2026-11-12', status: 'honoré', serviceIds: ['souffle'] },
  { branchId: BR, date: '2026-11-14', status: 'confirmé', serviceIds: ['souffle'] },
  { branchId: BR, date: '2026-08-01', status: 'honoré', serviceIds: ['souffle'] },
  { branchId: 'autre', date: '2026-11-15', status: 'honoré', serviceIds: ['souffle'] },
  { branchId: BR, date: '2026-11-16', status: 'annulé' },
], BR, '2026-09-02');
dit('les plus faites : les rendez-vous honores de la maison, depuis trois mois', [['souffle', 2], ['reprise', 1]], [...faites.entries()]);
dit('la part du prix : rien sans prix', [10, undefined], [partDuPrix(800, 8000), partDuPrix(800, 0)]);

console.log(`\n${n - ko}/${n} epreuves : un produit, une ligne, une fiche.`);
if (ko) { console.log(`${ko} ECHEC(S).`); process.exit(1); }
