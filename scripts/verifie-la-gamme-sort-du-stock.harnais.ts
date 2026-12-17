/* LA GAMME SORT DU STOCK, ÉPROUVÉE — `node scripts/verifie-la-gamme-sort-du-stock.mjs [--prouve]`
   (1er décembre 2026, audit du Trône A11, validé par Yéman).

   ① LES RÈGLES PURES (shared/la-gamme-sort-du-stock-pur) : l'identifiant de
      la sortie, la ligne libre, les quantités par produit, ce qui reste à
      sortir, la pièce qui fait sortir, la Gamme en rayon (comme Stock &
      Achats), la page qui ne propose que ce qui est au-dessus du seuil, le
      point du Conseil du matin ;
   ② LE TRÔNE (shared/stock, ses vrais magasins) : la vente du comptoir sort
      une fois, un rejeu ne double rien, la ligne que la base a écrite d'abord
      n'est pas réécrite, une vente de plus sur la même pièce prend la ligne
      suivante, un rituel dés-honoré garde sa Gamme sortie, une pièce effacée
      rembobine tout ;
   ③ LA BASE (0269), JOUÉE dans PGlite quand BANC_PGLITE le permet : la vente
      en ligne sort une fois, la ligne de la base est celle du Trône champ
      pour champ, le comptoir d'abord ou après, l'ancienne sortie sous le
      numéro, la fiche qui naît comme au Trône, la fiche éteinte, l'attention,
      la Boutique, le devis, la pièce effacée, le paiement qui passe toujours,
      la maison d'abord, l'essai à blanc ;
   ④ LA VRAIE FONCTION `regler-la-seance` (la Gamme au fauteuil) contre une
      base simulée : ce qui se propose, ce qui ne se propose plus, ce qu'elle
      retire, le journal illisible, la version, le bloc recopié ;
   ⑤ LE CÂBLAGE, lu dans les fichiers.
   Les textes viennent du lanceur (GAMME_TEXTES), avec la panne posée en
   mémoire sous `--prouve`. Sortie ASCII : la console de Windows. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  idDeLaSortieDeVente, idLibreDeLaSortie, quantitesParProduit, aSortirDeLaPiece, laPieceFaitSortir,
  laGammeEnRayon, seProposeEnLigne, pointDuStockDuMatin, SEUIL_DE_LA_GAMME_SANS_FICHE, CATEGORIES_HORS_DU_STOCK,
  PREFIXE_DE_LA_SORTIE_DE_VENTE, type EtatEnRayon,
} from '../src/shared/la-gamme-sort-du-stock-pur';
import { SEUIL_SANS_FICHE } from '../src/shared/le-stock-pur';
import {
  produitsStockStore, mouvementsStockStore, consommationsStore, venteGamme, venteDeLaPiece, retirerParReferences,
  consommerPourRituel, rembobinerRituel, CATEGORIES_SANS_FICHE, stockDe, type ProduitStock, type MouvementStock,
} from '../src/shared/stock';
import { productsStore, type Product } from '../src/shared/catalog';
import { ecrisLeConseil, faitsVides } from '../src/shared/conseil-du-matin-pur';
import { jetonDe } from '../src/shared/regler-la-seance-pur';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const TEXTES: Record<string, string> = JSON.parse(readFileSync(process.env.GAMME_TEXTES as string, 'utf8'));
const lis = (f: string): string => {
  const t = TEXTES[f];
  if (t === undefined) throw new Error(`texte absent du lanceur : ${f}`);
  return t.replace(/\r\n/g, '\n');
};
const sansCommentaires = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let ko = 0;
let n = 0;
const ascii = (v: unknown): string =>
  (JSON.stringify(v) ?? 'undefined').replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom: string, attendu: unknown, obtenu: unknown) => {
  n++;
  const ok = JSON.stringify(attendu) === JSON.stringify(obtenu);
  if (!ok) ko++;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${ok ? '' : ` -> ${ascii(obtenu)}`}`);
  if (!ok) console.log(`       attendu ${ascii(attendu)}`);
};
/** Un JSON aux clés rangées : la base rend ses objets dans son ordre à elle. */
const range = (v: unknown): unknown => (Array.isArray(v) ? v.map(range)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, range((v as Any)[k])])) : v);

const J = '2026-12-01';
const BR = 'b1';

/* ══ ① LES RÈGLES PURES ═════════════════════════════════════════════════ */
dit('P1 la sortie porte la piece et le produit', 'mvt-v-f1-p1', idDeLaSortieDeVente('f1', 'p1'));
{
  const la = new Set(['mvt-v-f1-p1', 'mvt-v-f1-p1-2']);
  dit('P2 la ligne libre : la base, puis -2, -3', ['mvt-v-f1-p2', 'mvt-v-f1-p1-3'],
    [idLibreDeLaSortie('f1', 'p2', (id) => la.has(id)), idLibreDeLaSortie('f1', 'p1', (id) => la.has(id))]);
}
dit('P3 une sortie par produit : ses lignes reunies, arrondies, rien pour zero, une ligne sans produit ou abimee',
  [['a', 3], ['b', 2]],
  [...quantitesParProduit([{ produitId: 'a', qty: 1 }, { produitId: ' a ', qty: '2' }, { produitId: 'b', qty: 1.6 }, { produitId: '', qty: 4 }, { qty: 2 }, { produitId: 'c', qty: 0 }, { produitId: 'd', qty: -1 }, null as Any])]);
dit('P4 ce qui reste a sortir : la piece moins ce qui est deja sorti, jamais negatif', [['a', 2]],
  [...aSortirDeLaPiece([{ produitId: 'a', qty: 3 }, { produitId: 'b', qty: 1 }, { produitId: 'c', qty: 1 }], new Map([['a', 1], ['b', 1], ['c', 4]]))]);
dit('P5 la piece qui fait sortir : une facture qui devient payee, hors Boutique et devis',
  [true, true, false, false, false, false, false],
  [laPieceFaitSortir(null, { status: 'payée' }), laPieceFaitSortir({ status: 'envoyée' }, { status: 'payée', kind: 'facture' }),
    laPieceFaitSortir({ status: 'payée' }, { status: 'payée' }), laPieceFaitSortir({ status: 'envoyée' }, { status: 'envoyée' }),
    laPieceFaitSortir(null, { status: 'payée', kind: 'devis' }), laPieceFaitSortir(null, { status: 'payée', boutique: { origine: 'site' } }),
    laPieceFaitSortir(undefined, null)]);
dit('P6 le seuil sans fiche est celui de Stock & Achats, les attentions sont celles de stock.ts', [true, true],
  [SEUIL_DE_LA_GAMME_SANS_FICHE === SEUIL_SANS_FICHE, JSON.stringify([...CATEGORIES_HORS_DU_STOCK]) === JSON.stringify([...CATEGORIES_SANS_FICHE])]);
{
  const fiche = (id: string, produit: string, seuil: number, cible = 6, o: Record<string, unknown> = {}) =>
    ({ id, branchId: BR, catalogProductId: produit, actif: true, seuilAlerte: seuil, stockCible: cible, ...o });
  const mv = (produitId: string, quantite: number) => ({ produitId, quantite });
  const enRayon = laGammeEnRayon({
    branchId: BR,
    produits: [
      { id: 'assez', stock: 99 }, { id: 'seuil', stock: 99 }, { id: 'sous', stock: 99 }, { id: 'rupture', stock: 99 }, { id: 'recompter', stock: 99 },
      { id: 'sans', stock: 5 }, { id: 'sans3', stock: 3 }, { id: 'nonsuivi', stock: 0 }, { id: 'att', stock: 2, categoryId: 'attentions' },
      { id: 'ailleurs', stock: 7 }, { id: 'eteinte', stock: 1 }, { id: 'cases', stock: 0 },
    ],
    fiches: [
      fiche('f-assez', 'assez', 3), fiche('f-seuil', 'seuil', 3), fiche('f-sous', 'sous', 3), fiche('f-rupture', 'rupture', 3), fiche('f-recompter', 'recompter', 3),
      fiche('f-ns', 'nonsuivi', 0, 0), fiche('f-ailleurs', 'ailleurs', 1, 6, { branchId: 'b2' }), fiche('f-eteinte', 'eteinte', 0, 0, { actif: false }),
      fiche('f-c1', 'cases', 1), fiche('f-c2', 'cases', 1),
    ],
    mouvements: [mv('f-assez', 5), mv('f-seuil', 3), mv('f-sous', 4), mv('f-sous', -2), mv('f-rupture', 1), mv('f-rupture', -1), mv('f-recompter', -2),
      mv('f-c1', 2), mv('f-c2', '2' as Any), mv('f-ailleurs', 0)],
  });
  const etats = Object.fromEntries([...enRayon].map(([id, e]) => [id, [e.stock, e.seuil, e.etat]]));
  dit('P7 la Gamme en rayon : le journal des fiches actives de la maison et leurs seuils, sinon le compteur et son seuil de 3', {
    assez: [5, 3, 'en_rayon'], seuil: [3, 3, 'sous_le_seuil'], sous: [2, 3, 'sous_le_seuil'], rupture: [0, 3, 'rupture'], recompter: [-2, 3, 'rupture'],
    sans: [5, 3, 'en_rayon'], sans3: [3, 3, 'sous_le_seuil'], nonsuivi: [0, 0, 'non_suivi'], att: [2, 0, 'en_rayon'],
    ailleurs: [7, 3, 'en_rayon'], eteinte: [1, 3, 'sous_le_seuil'], cases: [4, 2, 'en_rayon'],
  }, etats);
  dit('P8 la page ne propose que ce qui est au-dessus de son seuil (au seuil : non)', ['assez', 'sans', 'att', 'ailleurs', 'cases'],
    [...enRayon.values()].filter((e) => seProposeEnLigne(e)).map((e) => e.id));
  dit('P9 rien d inconnu ne se propose', [false, false], [seProposeEnLigne(undefined), seProposeEnLigne(null)]);
}
const g = (nom: string, etat: EtatEnRayon, horsDuStock?: boolean) => ({ nom, etat, ...(horsDuStock ? { horsDuStock } : {}) });
dit('M1 rien ne presse quand tout est en rayon (un produit non suivi ou une attention ne se dit pas)', [null, null],
  [pointDuStockDuMatin([]), pointDuStockDuMatin([g('Huile', 'en_rayon'), g('Muse', 'non_suivi'), g('Bissap', 'rupture', true)])]);
dit('M2 la rupture et le seuil, en une ligne, en alerte', { texte: 'La Gamme : un produit en rupture (Huile de Nuit) et 2 sous leur seuil (Beurre et Spray), à racheter dans Stock & Achats.', ton: 'alerte' },
  pointDuStockDuMatin([g('Spray', 'sous_le_seuil'), g('Huile  de Nuit', 'rupture'), g('Beurre', 'sous_le_seuil'), g('Bain', 'en_rayon')]));
dit('M3 le seuil seul : en attention', { texte: 'La Gamme : un produit sous son seuil (Beurre), à racheter dans Stock & Achats.', ton: 'attention' },
  pointDuStockDuMatin([g('Beurre', 'sous_le_seuil')]));
dit('M4 au-dela de trois noms, ils se comptent', 'La Gamme : 5 produits en rupture (A, B, C et 2 autres), à racheter dans Stock & Achats.',
  pointDuStockDuMatin(['E', 'D', 'C', 'B', 'A'].map((x) => g(x, 'rupture')))?.texte);
{
  const MATIN = Date.UTC(2026, 11, 2, 6, 0);
  const page = ecrisLeConseil({ ...faitsVides(), gammeEnRayon: [g('Huile', 'rupture'), g('Spray', 'en_rayon')] }, MATIN);
  dit('M5 le Conseil du matin le dit dans ce qui presse, en alerte', [1, 'La Gamme : un produit en rupture (Huile), à racheter dans Stock & Achats.', 'alerte'],
    [page.pressentEnTout, page.presse[0]?.texte, page.presse[0]?.ton]);
  dit('M6 une lecture manquee se dit', 'Saphir n\'a pas pu lire le stock de la Gamme ce matin : la page est incomplète.',
    ecrisLeConseil({ ...faitsVides(), lacunes: ['gamme'] }, MATIN).presse[0]?.texte);
}

/* ══ ② LE TRÔNE ═════════════════════════════════════════════════════════ */
const prod = (id: string, name: string, priceXof: number, stock: number, categoryId = 'home-rituals'): Product => ({ id, categoryId, name, priceXof, stock, order: 1 });
const ficheT = (id: string, produit: string, o: Partial<ProduitStock> = {}): ProduitStock => ({
  id, branchId: BR, code: `PRD-REV-0${id.slice(-1)}`, nom: produit, famille: 'revente', unite: 'pièce', prixAchatXof: 0, seuilAlerte: 3, stockCible: 6, actif: true, catalogProductId: produit, ...o,
});
const mvT = (id: string, produitId: string, quantite: number, o: Partial<MouvementStock> = {}): MouvementStock => ({ id, branchId: BR, date: J, type: 'ajustement', produitId, quantite, ...o });
const sorties = (pref: string) => mouvementsStockStore.get().filter((m) => m.id.startsWith(pref));
productsStore.set(() => [prod('g1', 'Huile', 3000, 5), prod('g2', 'Spray', 2000, 4), prod('g3', 'Neuf', 1500, 2)]);
produitsStockStore.set(() => [ficheT('stk-1', 'g1'), ficheT('stk-2', 'g2')]);
mouvementsStockStore.set(() => [mvT('i1', 'stk-1', 5), mvT('i2', 'stk-2', 4)]);
dit('T1 la vente du comptoir sort une fois, sous l identifiant de sa piece', [true, ['mvt-v-tk1-g1'], -1, 4],
  [venteGamme('g1', 1, 'MND-2026-0001', J, BR, { pieceId: 'tk1' }), sorties('mvt-v-tk1-').map((m) => m.id), sorties('mvt-v-tk1-')[0]?.quantite, stockDe('stk-1', mouvementsStockStore.get())]);
venteGamme('g1', 1, 'MND-2026-0001', J, BR, { pieceId: 'tk1' });
dit('T2 rejouee, elle ne sort rien de plus', [1, 4], [sorties('mvt-v-tk1-').length, stockDe('stk-1', mouvementsStockStore.get())]);
mouvementsStockStore.set((p) => [...p, mvT('mvt-v-tk2-g2', 'stk-2', -1, { type: 'sortie_vente', reference: 'MND-2026-0002' })]);
venteGamme('g2', 1, 'MND-2026-0002', J, BR, { pieceId: 'tk2' });
dit('T3 la base l a sortie d abord (la piece reglee) : le Trone ne la recrit pas', [1, 3], [sorties('mvt-v-tk2-').length, stockDe('stk-2', mouvementsStockStore.get())]);
{
  const sans = venteDeLaPiece({ id: 'tk3', number: 'N3' }, [{ produitId: 'g1', qty: 1 }, { produitId: 'g1', qty: 2 }, { produitId: 'g2', qty: 0 }], J, BR);
  dit('T4 une piece : ses lignes du meme produit reunies, une sortie', [[['mvt-v-tk3-g1', -3, 'N3']], 0],
    [sorties('mvt-v-tk3-').map((m) => [m.id, m.quantite, m.reference]), sans.size]);
}
{
  const avant = sorties('mvt-v-tk3-').length;
  venteGamme('g1', 1, 'N3', J, BR, { pieceId: 'tk3', enPlus: true });
  venteGamme('g1', 2, 'N3', J, BR, { pieceId: 'tk3', enPlus: true });
  venteGamme('g1', 1, 'N3', J, BR, { pieceId: 'tk3' });
  dit('T5 une vente de plus sur la meme piece (Encaisser qui la reprend) prend la ligne suivante ; sans le dire, rien de plus',
    [1, ['mvt-v-tk3-g1', 'mvt-v-tk3-g1-2', 'mvt-v-tk3-g1-3'], [-3, -1, -2]],
    [avant, sorties('mvt-v-tk3-').map((m) => m.id), sorties('mvt-v-tk3-').map((m) => m.quantite)]);
}
{
  const sans = venteDeLaPiece({ id: 'tk4', number: 'N4' }, [{ produitId: 'g3', qty: 1 }], J, BR);
  dit('T6 un produit sans fiche : sa fiche nait, son stock de depart, sa sortie, aux identifiants que la base ecrit aussi',
    [0, true, 2, ['mvt-v-tk4-g3', -1, 'stk-g-g3']],
    [sans.size, produitsStockStore.get().some((f) => f.id === 'stk-g-g3'), mouvementsStockStore.get().find((m) => m.id === 'mvt-ini-g3')?.quantite,
      ((m) => [m?.id, m?.quantite, m?.produitId])(sorties('mvt-v-tk4-')[0])]);
}
{
  consommationsStore.set(() => [{ id: 'rec1', branchId: BR, serviceId: 's1', produitId: 'stk-2', quantite: 1, unite: 'pièce' }]);
  const avant = mouvementsStockStore.get().filter((m) => m.type === 'sortie_vente').length;
  consommerPourRituel({ id: 'r1', branchId: BR, serviceIds: ['s1'] }, J);
  rembobinerRituel('r1');
  dit('T7 un rituel des-honore rembobine sa recette, pas la Gamme vendue sur sa piece', [avant, 0],
    [mouvementsStockStore.get().filter((m) => m.type === 'sortie_vente').length, mouvementsStockStore.get().filter((m) => m.reference === 'rdv:r1').length]);
}
retirerParReferences(['N3']);
dit('T8 la piece effacee rembobine toutes ses sorties (la base comme le Trone les range sous son numero)', [[], 4],
  [sorties('mvt-v-tk3-').map((m) => m.id), stockDe('stk-1', mouvementsStockStore.get())]);

/* ══ ③ LA BASE, DANS PGLITE ═════════════════════════════════════════════ */
const MIGRATION = lis('supabase/migrations/0269_la_gamme_sort_du_stock.sql');
const ESSAI = lis('supabase/essai_0269_a_blanc.sql');
const MAISON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  create table public.branches (id text primary key, data jsonb);
  create table public.invoices (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.catalog_products (id text primary key, branch_id text, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
  create table public.stock_produits (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create table public.stock_mouvements (id text primary key, branch_id text, data jsonb not null, updated_at timestamptz not null default now());
  create trigger invoices_touch before update on public.invoices for each row execute function public.touch_updated_at();
  create trigger catalog_products_touch before update on public.catalog_products for each row execute function public.touch_updated_at();
  insert into public.branches values ('b1', '{}');
`;
async function laBase(): Promise<Any> {
  const dossier = process.env.BANC_PGLITE;
  if (!dossier) return null;
  try {
    const m = await import(pathToFileURL(path.join(dossier, 'node_modules/@electric-sql/pglite/dist/index.js')).href);
    return m?.PGlite ?? null;
  } catch { return null; }
}
const fenetre = (globalThis as Any).window;
const docu = (globalThis as Any).document;
delete (globalThis as Any).window;
delete (globalThis as Any).document;
const PGlite = await laBase();
if (!PGlite) {
  console.log('SAUTE la base jouee dans PGlite : PGlite absent (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite>)');
} else {
  const base = new PGlite();
  await base.exec(MAISON);
  /* La base est debout : les magasins du Trône retrouvent leur fenêtre. */
  (globalThis as Any).window = fenetre;
  (globalThis as Any).document = docu;
  let erreur: string | null = null;
  try { await base.exec(MIGRATION); } catch (e) { erreur = String((e as Error)?.message ?? e); }
  dit('B0 la migration passe, banc interieur compris', null, erreur);
  if (!erreur) {
    const q = async (sql: string, p: unknown[] = []) => (await base.query(sql, p)).rows as Any[];
    const un = async (sql: string, p: unknown[] = []) => (await q(sql, p))[0];
    const produit = (id: string, stock: number, o: Record<string, unknown> = {}) =>
      q('insert into public.catalog_products (id, branch_id, data) values ($1, $2, $3::jsonb)', [id, o.branchId ?? BR, JSON.stringify({ id, name: `Produit ${id}`, priceXof: 2000, stock, categoryId: 'home-rituals', order: 1, ...o })]);
    const fiche = (id: string, prodId: string, o: Record<string, unknown> = {}) =>
      q('insert into public.stock_produits (id, branch_id, data) values ($1, $2, $3::jsonb)', [id, o.branchId ?? BR, JSON.stringify({ id, branchId: BR, code: 'PRD-REV-07', nom: `Produit ${prodId}`, famille: 'revente', unite: 'pièce', prixAchatXof: 0, seuilAlerte: 3, stockCible: 6, actif: true, catalogProductId: prodId, ...o })]);
    const mvt = (id: string, ficheId: string, quantite: number, o: Record<string, unknown> = {}) =>
      q('insert into public.stock_mouvements (id, branch_id, data) values ($1, $2, $3::jsonb)', [id, BR, JSON.stringify({ id, branchId: BR, date: J, type: 'ajustement', produitId: ficheId, quantite, ...o })]);
    const ligne = (produitId: string, qty: unknown) => ({ id: `gam-${produitId}`, label: produitId, qty, unitXof: 2000, discountPct: 0, produitId });
    const piece = (id: string, status: string, lignes: Any[], o: Record<string, unknown> = {}) =>
      q('insert into public.invoices (id, branch_id, data) values ($1, $2, $3::jsonb)', [id, BR, JSON.stringify({
        id, branchId: BR, kind: 'facture', status, number: `N-${id}`, date: '2026-11-30', lines: [{ id: 'l0', label: 'Rituel', qty: 1, unitXof: 10000, discountPct: 0 }, ...lignes], globalDiscountPct: 0, payments: [], ...o,
      })]);
    const pose = (id: string, champs: Record<string, unknown>) => q('update public.invoices set data = data || $2::jsonb where id = $1', [id, JSON.stringify(champs)]);
    const sousLeNumero = async (num: string) => (await q("select id, data from public.stock_mouvements where data->>'reference' = $1 order by id", [num])).map((r) => [r.id, Number(r.data.quantite)]);
    const miroirB = async (id: string) => Number((await un('select data->>\'stock\' as s from public.catalog_products where id = $1', [id]))?.s);

    await produit('p1', 5);
    await fiche('fp1', 'p1');
    await mvt('m-ini-1', 'fp1', 5);
    /* B1 · La vente en ligne : la cliente prend le produit sur la page, la pièce passe « payée ». */
    await piece('i1', 'envoyée', [ligne('p1', 1)]);
    await pose('i1', { status: 'payée' });
    dit('B1 la vente en ligne sort une fois, sous le numero de la piece, sur la fiche, et le miroir suit', [[['mvt-v-i1-p1', -1]], 4],
      [await sousLeNumero('N-i1'), await miroirB('p1')]);
    /* La même vente au Trône : les mêmes champs. */
    productsStore.set(() => [prod('p1', 'Produit p1', 2000, 5)]);
    produitsStockStore.set(() => [ficheT('fp1', 'p1', { code: 'PRD-REV-07', nom: 'Produit p1' })]);
    mouvementsStockStore.set(() => [mvT('m-ini-1', 'fp1', 5)]);
    venteGamme('p1', 1, 'N-i1', '2026-11-30', BR, { pieceId: 'i1' });
    const auTrone = mouvementsStockStore.get().find((m) => m.id === 'mvt-v-i1-p1');
    dit('B1 la ligne de la base est celle du Trone, champ pour champ (la synchronisation n y change rien)', range(auTrone),
      range((await un("select data from public.stock_mouvements where id = 'mvt-v-i1-p1'"))?.data));
    /* B2 · Rejoué, réécrit, repassé « envoyée » puis « payée ». */
    await pose('i1', { note: 'reecrite' });
    await pose('i1', { status: 'envoyée' });
    await pose('i1', { status: 'payée' });
    await pose('i1', { status: 'payée' });
    dit('B2 la piece rejouee, reecrite, repassee envoyee puis payee : toujours une sortie', [['mvt-v-i1-p1', -1]], await sousLeNumero('N-i1'));
    /* B3 · Le comptoir d'abord (la Caisse ou « Encaisser » écrit sa sortie avant que la pièce n'arrive). */
    await mvt('mvt-v-i3-p1', 'fp1', -1, { type: 'sortie_vente', reference: 'N-i3' });
    await piece('i3', 'payée', [ligne('p1', 1)]);
    dit('B3 le comptoir d abord : la base ne sort rien de plus', [['mvt-v-i3-p1', -1]], await sousLeNumero('N-i3'));
    /* B3 bis · La base d'abord, puis la ligne du Trône (même identifiant). */
    await piece('i4', 'payée', [ligne('p1', 1)]);
    await q("insert into public.stock_mouvements (id, branch_id, data) values ('mvt-v-i4-p1', 'b1', $1::jsonb) on conflict (id) do update set data = excluded.data",
      [JSON.stringify({ id: 'mvt-v-i4-p1', branchId: BR, date: '2026-11-30', type: 'sortie_vente', produitId: 'fp1', quantite: -1, reference: 'N-i4' })]);
    dit('B3 la base d abord, puis la ligne du Trone : une seule sortie', [['mvt-v-i4-p1', -1]], await sousLeNumero('N-i4'));
    /* B4 · Une ancienne sortie du comptoir, sous le numéro et un autre identifiant. */
    await mvt('mvt-ancienne', 'fp1', -1, { type: 'sortie_vente', reference: 'N-i5' });
    await piece('i5', 'envoyée', [ligne('p1', 1)]);
    await pose('i5', { status: 'payée' });
    dit('B4 une sortie deja ecrite sous le numero de la piece compte : rien ne double', [['mvt-ancienne', -1]], await sousLeNumero('N-i5'));
    /* B5 · Ce qui manque seulement : la pièce porte deux, une est déjà sortie. */
    await mvt('mvt-v-i6-p1', 'fp1', -1, { type: 'sortie_vente', reference: 'N-i6' });
    await piece('i6', 'envoyée', [ligne('p1', 1), { ...ligne('p1', '1'), id: 'autre' }]);
    await pose('i6', { status: 'payée' });
    dit('B5 ce qui manque seulement, sur la ligne suivante', [['mvt-v-i6-p1', -1], ['mvt-v-i6-p1-2', -1]], await sousLeNumero('N-i6'));
    /* B6 · Un produit sans fiche. */
    await produit('p2', 3, { name: 'Neuf' });
    await piece('i7', 'payée', [ligne('p2', 1)]);
    const ficheB = (await un("select data from public.stock_produits where id = 'stk-g-p2'"))?.data;
    produitsStockStore.set(() => [ficheT('fp1', 'p1', { code: 'PRD-REV-07' })]);
    productsStore.set(() => [prod('p1', 'Produit p1', 2000, 5), prod('p2', 'Neuf', 2000, 3)]);
    mouvementsStockStore.set(() => []);
    venteGamme('p2', 1, 'N-i7', '2026-11-30', BR, { pieceId: 'i7' });
    dit('B6 un produit sans fiche : la base fait naitre la fiche que le Trone ferait naitre (code suivant de la maison)',
      [range(produitsStockStore.get().find((f) => f.id === 'stk-g-p2')), 'PRD-REV-08'], [range(ficheB), ficheB?.code]);
    dit('B6 ... son stock de depart (le compteur) et sa sortie, comme au Trone ; le miroir', [
      range(mouvementsStockStore.get().find((m) => m.id === 'mvt-ini-p2')), range(mouvementsStockStore.get().find((m) => m.id === 'mvt-v-i7-p2')), 2,
    ], [range((await un("select data from public.stock_mouvements where id = 'mvt-ini-p2'"))?.data), range((await un("select data from public.stock_mouvements where id = 'mvt-v-i7-p2'"))?.data), await miroirB('p2')]);
    /* B7 · Une fiche éteinte, une attention, la Boutique, un devis : rien. */
    await produit('p3', 4); await fiche('fp3', 'p3', { actif: false });
    await produit('p4', 4, { categoryId: 'attentions' });
    await piece('i8', 'payée', [ligne('p3', 1), ligne('p4', 1)]);
    await piece('i9', 'payée', [ligne('p1', 1)], { boutique: { origine: 'couronne', remise: 'retrait', paiement: 'kkiapay', totalXof: 2000 } });
    await piece('i10', 'payée', [ligne('p1', 1)], { kind: 'devis' });
    dit('B7 une fiche eteinte, une attention, la Boutique (elle sort a la remise), un devis : rien ne sort, aucune fiche ne nait', [[], [], [], 0],
      [await sousLeNumero('N-i8'), await sousLeNumero('N-i9'), await sousLeNumero('N-i10'),
        Number((await un("select count(*)::int as k from public.stock_produits where id in ('stk-g-p3', 'stk-g-p4')")).k)]);
    /* B8 · La pièce effacée : le Trône rembobine par le numéro ; rien ne revient. */
    await q("delete from public.stock_mouvements where data->>'reference' = 'N-i1'");
    await q("delete from public.invoices where id = 'i1'");
    await q("delete from public.stock_mouvements where data->>'reference' = 'N-i3'");
    await pose('i3', { note: 'autre geste' });
    await pose('i4', { status: 'envoyée' });
    await pose('i4', { status: 'payée' });
    dit('B8 la piece effacee et rembobinee ne revient pas ; une sortie rembobinee ne revient pas a la reecriture de sa piece payee ; une piece rejouee ne double pas',
      [[], [], [['mvt-v-i4-p1', -1]]], [await sousLeNumero('N-i1'), await sousLeNumero('N-i3'), await sousLeNumero('N-i4')]);
    /* B9 · Le paiement passe toujours, même si la sortie échoue. */
    await piece('i11', 'envoyée', [ligne('p1', 1)]);
    await base.exec('alter table public.stock_mouvements rename to stock_mouvements_cache');
    let refus: string | null = null;
    try { await pose('i11', { status: 'payée' }); } catch (e) { refus = String((e as Error)?.message ?? e); }
    const statut = (await un("select data->>'status' as s from public.invoices where id = 'i11'"))?.s;
    await base.exec('alter table public.stock_mouvements_cache rename to stock_mouvements');
    dit('B9 une sortie qui echoue ne refuse jamais le paiement', [null, 'payée'], [refus, statut]);
    /* B10 · Deux lignes, un texte de nombre : une sortie de trois. */
    await piece('i12', 'payée', [ligne('p1', 1), { ...ligne('p1', '2'), id: 'bis' }]);
    dit('B10 deux lignes du meme produit, un texte de nombre : une sortie de trois', [['mvt-v-i12-p1', -3]], await sousLeNumero('N-i12'));
    /* B11 · La maison d'abord. */
    await produit('p5', 0);
    await fiche('fp5-a', 'p5', { branchId: 'b2' }); await fiche('fp5-b', 'p5');
    await piece('i13', 'payée', [ligne('p5', 1)]);
    dit('B11 la fiche de la maison de la piece d abord', 'fp5-b', (await un("select data->>'produitId' as p from public.stock_mouvements where id = 'mvt-v-i13-p5'"))?.p);
    /* B12 · Hors de portée du dehors. */
    dit('B12 ni anon ni l equipe n appellent la sortie', [false, false],
      [(await un("select has_function_privilege('anon', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute') as x")).x,
        (await un("select has_function_privilege('authenticated', 'public.sors_la_gamme_de_la_piece(text, text, jsonb)', 'execute') as x")).x]);
    /* B13 · L'essai à blanc, tel que la mise en ligne le jouera. */
    let essai = '';
    try { await base.exec(ESSAI); essai = 'aucune exception'; } catch (e) { essai = String((e as Error)?.message ?? e); }
    dit('B13 l essai a blanc tient, et tout est annule', [true, false, 0],
      [/ESSAI 0269 : TIENT/.test(essai), /NE TIENT PAS/.test(essai), Number((await un("select count(*)::int as k from public.invoices where id like 'essai-0269-%'")).k)]);
    if (!/ESSAI 0269 : TIENT/.test(essai)) console.log(`       ${ascii(essai.slice(0, 300))}`);
  }
}
(globalThis as Any).window = fenetre;
(globalThis as Any).document = docu;

/* ══ ④ LA VRAIE FONCTION `regler-la-seance` ═════════════════════════════ */
type Row = { id?: string; branch_id?: string; data?: Any; updated_at?: string; [k: string]: Any };
const db: Record<string, Row[]> = {};
let tic = 0;
let journalIllisible = false;
const litCol = (r: Row, col: string): unknown => {
  if (!col.startsWith('data')) return r[col];
  let x: Any = r.data;
  for (const p of col.replace(/^data/, '').split(/->>?/).filter(Boolean)) x = x?.[p];
  return x;
};
class Requete {
  filtres: ((r: Row) => boolean)[] = [];
  mode: 'select' | 'insert' | 'update' = 'select';
  valeur: Any = null; de = 0; a = Infinity; seul = false; compte = false; rend = false;
  constructor(public table: string) {}
  select(_c?: string, o?: { count?: string }) { if (this.mode !== 'select') this.rend = true; if (o?.count) this.compte = true; return this; }
  eq(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') === String(v)); return this; }
  /* Vague E (17 décembre 2026) : la quatrième porte lit un jeton d'avant (`anciens`, « cs ») et le lien vivant (`is null`). */
  filter(c: string, op: string, v: string) { const voulu = JSON.parse(v) as unknown[]; this.filtres.push((r) => { const y = litCol(r, c); return op === 'cs' && Array.isArray(y) && voulu.every((z) => y.includes(z)); }); return this; }
  contains(c: string, vs: unknown[]) { this.filtres.push((r) => { const y = litCol(r, c); return Array.isArray(y) && vs.every((z) => y.includes(z)); }); return this; }
  is(c: string, v: unknown) { this.filtres.push((r) => (litCol(r, c) ?? null) === v); return this; }
  gte(c: string, v: unknown) { this.filtres.push((r) => String(litCol(r, c) ?? '') >= String(v)); return this; }
  in(c: string, vs: unknown[]) { this.filtres.push((r) => vs.map(String).includes(String(litCol(r, c) ?? ''))); return this; }
  order() { return this; }
  range(de: number, a: number) { this.de = de; this.a = a; return this; }
  limit(k: number) { this.a = this.de + k - 1; return this; }
  maybeSingle() { this.seul = true; return this; }
  insert(row: Row) { this.mode = 'insert'; this.valeur = row; return this; }
  update(o: Any) { this.mode = 'update'; this.valeur = o; return this; }
  then(ok: (x: Any) => Any, ko2?: (e: Any) => Any) { return Promise.resolve(this.fais()).then(ok, ko2); }
  fais(): Any {
    if (journalIllisible && (this.table === 'stock_produits' || this.table === 'stock_mouvements')) return { data: null, error: { message: 'permission denied' } };
    const t = (db[this.table] ??= []);
    if (this.mode === 'insert') { t.push({ ...structuredClone(this.valeur), updated_at: `t${++tic}` }); return { data: null, error: null }; }
    const lus = t.filter((r) => this.filtres.every((f) => f(r)));
    if (this.mode === 'update') {
      for (const r of lus) { Object.assign(r, structuredClone(this.valeur)); r.updated_at = `t${++tic}`; }
      return { data: this.rend ? lus.map((r) => ({ id: r.id })) : null, error: null };
    }
    if (this.compte) return { count: lus.length, error: null };
    const data = structuredClone(lus.slice(this.de, Number.isFinite(this.a) ? this.a + 1 : undefined));
    return { data: this.seul ? (data[0] ?? null) : data, error: null };
  }
}
const admin = { from: (t: string) => new Requete(t), rpc: async () => ({ data: null, error: { message: 'rpc' } }) };
const env: Record<string, string> = { SUPABASE_URL: 'http://base', SERVICE_KEY: 'service', KKIAPAY_PUBLIC_KEY: 'pk', KKIAPAY_PRIVATE_KEY: 'pv', KKIAPAY_SECRET_KEY: 'sk' };
let regler: ((req: Request) => Promise<Response>) | null = null;
{
  const module = { exports: {} as Record<string, unknown> };
  new Function('createClient', 'Deno', 'fetch', 'module', 'exports', readFileSync(process.env.GAMME_REGLER as string, 'utf8'))(
    () => admin, { env: { get: (k: string) => env[k] }, serve: (x: typeof regler) => { regler = x; } }, async () => new Response('{}', { status: 404 }), module, module.exports,
  );
}
let ip = 0;
const appelle = async (corps?: Record<string, unknown>) => {
  const r = await regler!(new Request('http://f/x', corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'x-forwarded-for': `9.9.${++ip % 250}.1` } } : { method: 'GET' }));
  return { status: r.status, corps: await r.json() as Any };
};
const JETON = jetonDe([3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7]);
const cat = (id: string, stock: number, order: number, o: Record<string, unknown> = {}): Row => ({ id, branch_id: BR, data: { id, name: `Produit ${id}`, priceXof: 3000, stock, order, categoryId: 'home-rituals', ...o } });
const fi = (id: string, produit: string, seuil: number): Row => ({ id, branch_id: BR, data: { id, branchId: BR, catalogProductId: produit, actif: true, seuilAlerte: seuil, stockCible: 6, code: 'X', famille: 'revente' } });
const mo = (id: string, fiche: string, q: number): Row => ({ id, branch_id: BR, data: { id, produitId: fiche, quantite: q, type: 'ajustement', date: J } });
db.appointments = [{ id: 'r1', branch_id: BR, data: { id: 'r1', clientId: 'c1', date: J, time: '10:00', status: 'honoré', lienDeReglement: { jeton: JETON, creeLe: 'x' } } }];
db.invoices = [{ id: 'f1', branch_id: BR, updated_at: 't0', data: { id: 'f1', kind: 'facture', status: 'envoyée', apptId: 'r1', date: J, number: 'N-f1', lines: [{ id: 'l0', label: 'Rituel', qty: 1, unitXof: 10000, discountPct: 0 }], globalDiscountPct: 0, payments: [] } }];
db.edge_rate_limits = [];
db.catalog_products = [cat('assez', 99, 1), cat('seuil', 99, 2), cat('sans', 5, 3), cat('sans3', 3, 4), cat('gratuit', 9, 5, { priceXof: 0 }), cat('rupture', 99, 6)];
db.stock_produits = [fi('f-assez', 'assez', 3), fi('f-seuil', 'seuil', 3), fi('f-rupture', 'rupture', 3)];
db.stock_mouvements = [mo('m1', 'f-assez', 5), mo('m2', 'f-seuil', 3), mo('m3', 'f-rupture', 0)];
const lire = async () => ((await appelle({ action: 'gamme', jeton: JETON, geste: 'lire' })).corps.produits ?? []).map((p: Any) => p.id);
dit('F1 la page ne propose que ce qui est au-dessus de son seuil, au journal de la fiche ou au compteur sans fiche', ['assez', 'sans'], await lire());
const refus = await appelle({ action: 'gamme', jeton: JETON, geste: 'ajouter', produitId: 'seuil' });
dit('F2 un produit au seuil ne s ajoute pas', [400, 'produit'], [refus.status, refus.corps.error]);
const prise = await appelle({ action: 'gamme', jeton: JETON, geste: 'ajouter', produitId: 'assez' });
dit('F3 un produit en rayon entre dans sa note', [true, ['l0', 'gam-assez']], [prise.corps.ok, db.invoices[0].data.lines.map((l: Any) => l.id)]);
db.stock_mouvements.push(mo('m4', 'f-assez', -2));
const retire = await appelle({ action: 'gamme', jeton: JETON, geste: 'retirer', produitId: 'assez' });
dit('F4 passe sous son seuil, il ne se propose plus, et elle peut encore le retirer de sa note', [['sans'], true, ['l0']],
  [await lire(), retire.corps.ok, db.invoices[0].data.lines.map((l: Any) => l.id)]);
journalIllisible = true;
db.catalog_products.find((r) => r.id === 'seuil')!.data.stock = 3;
db.catalog_products.find((r) => r.id === 'rupture')!.data.stock = 0;
dit('F5 un journal illisible : chaque produit retombe sur l ancien compteur et son seuil', ['assez', 'sans'], await lire());
journalIllisible = false;
dit('F6 la fonction dit sa version', '2026-12-17-a', (await appelle()).corps.version);
{
  const fn = lis('supabase/functions/regler-la-seance/index.ts');
  const bloc = (t: string) => { const a = t.indexOf('/* ⟨la-gamme-en-rayon⟩ */'); const b = t.indexOf('/* ⟨/la-gamme-en-rayon⟩ */'); return a >= 0 && b > a ? t.slice(a, b) : null; };
  const original = bloc(lis('src/shared/la-gamme-sort-du-stock-pur.ts'));
  dit('F7 la fonction porte le bloc de la regle, mot pour mot', [true, true], [bloc(fn) !== null, original !== null && bloc(fn) === original]);
}

/* ══ ⑤ LE CÂBLAGE ═══════════════════════════════════════════════════════ */
{
  const caisse = sansCommentaires(lis('src/apps/trone/routes/vente/Caisse.tsx'));
  const actions = sansCommentaires(lis('src/apps/trone/routes/clients/actions.tsx'));
  const vitrine = sansCommentaires(lis('src/apps/trone/routes/clients/VitrineBoutique.tsx'));
  const stockTs = sansCommentaires(lis('src/shared/stock.ts'));
  dit('C1 la Caisse vend sous l identifiant de sa piece', true, caisse.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })'));
  /* La fenêtre « Encaisser le rituel » est retirée (Portes, V7, 15 décembre
     2026) : elle ne vend plus rien ; la vente de la Caisse, seule, vend (C1, C2 bis). */
  dit('C2 « Encaisser » est la vente : la fenetre ne vend plus rien', false,
    actions.includes('venteGamme('));
  /* La vente de la Caisse reprend la pièce d'un rituel (Portes, V3, 3 décembre
     2026) : sa Gamme sort sous la même pièce, sur la ligne suivante. */
  dit('C2 bis la Caisse, sur une piece reprise, prend la ligne suivante', true,
    caisse.includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id, enPlus: !!pieceRelue })'));
  dit('C3 la remise d une commande de la Boutique sort une fois par produit, sous sa piece', [true, false],
    [vitrine.includes('const sansFiche = venteDeLaPiece(p, sorties, todayISO(), branchId);'), /venteGamme\(/.test(vitrine)]);
  dit('C4 la sortie porte son identifiant jusque dans la file d un poste froid, et le journal ne l ecrit qu une fois', [true, true, true],
    [stockTs.includes("mettreEnAttente({ k: 'vente', catalogProductId, quantite, reference, date, branchId, ...(id ? { id } : {}) });"),
      stockTs.includes('...(g.id ? { id: g.id } : {}),'), stockTs.includes('if (vus.has(id)) continue;')]);
  const fn = sansCommentaires(lis('supabase/functions/regler-la-seance/index.ts'));
  dit('C5 la page « Regler » filtre par la Gamme en rayon, plus par le compteur seul', [true, false],
    [fn.includes('.filter((p) => p.nom && p.xof > 0 && seProposeEnLigne(enRayon.get(p.id)))'), /p\.stock > 0/.test(fn)]);
  const mig = lis('supabase/migrations/0269_la_gamme_sort_du_stock.sql');
  dit('C6 0269 : un declencheur APRES (l ordre des declencheurs AVANT de 0262 ne bouge pas), la piece passe toujours, la sortie reservee au serveur',
    [true, false, true, true, true],
    [/create trigger la_gamme_sort_du_stock\n\s+after insert or update on public\.invoices/.test(mig), /before update/i.test(mig.replace(/--.*$/gm, '')),
      /exception when others then\n\s+raise warning/.test(mig), /revoke all on function public\.sors_la_gamme_de_la_piece\(text, text, jsonb\) from public, anon, authenticated;/.test(mig),
      mig.includes("set local lock_timeout = '5s';")]);
  dit('C7 0269 ecrit l identifiant du Trone', [true, true],
    [mig.includes(`v_base := '${PREFIXE_DE_LA_SORTIE_DE_VENTE}' || p_piece_id || '-' || r.produit;`), mig.includes("v_fiche := 'stk-g-' || r.produit;") && mig.includes("'mvt-ini-' || r.produit")]);
  const serveur = lis('scripts/serveur/conseil-du-matin.ts');
  dit('C8 le Conseil du matin lit la Gamme, ses fiches et leur journal, et dit sa version', [true, true, true, true],
    [["sb.from('catalog_products')", "sb.from('stock_produits')", "sb.from('stock_mouvements')"].every((x) => serveur.includes(x)),
      serveur.includes('    gammeEnRayon,\n'), (serveur.match(/const VERSION = '([^']+)';/)?.[1] ?? '') >= '2026-12-01-d',
      /* 15 decembre 2026 : la -d ou une suivante (le lot 2 de L'equilibre l'a portee plus loin), le fichier regroupe la suit. */
      lis('supabase/functions/conseil-du-matin/index.ts').includes(`var VERSION = "${serveur.match(/const VERSION = '([^']+)';/)?.[1] ?? '?'}";`)]);
  dit('C9 la page du matin pose le point de la Gamme', true, sansCommentaires(lis('src/shared/conseil-du-matin-pur.ts')).includes('const gamme = pointDuStockDuMatin(f.gammeEnRayon);'));
}

console.log(`\n${n - ko}/${n} controles verts${ko ? `, ${ko} en echec` : ''}.`);
console.log(`RESULTAT ${JSON.stringify({ ko, n })}`);
process.exit(0);
