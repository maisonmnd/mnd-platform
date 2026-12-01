import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LE STOCK SIMPLIFIÉ, ÉPROUVÉ — 1er décembre 2026.
   « Revisite l'UI stock achat de inventaire, gamme, à revisiter complètement »,
   « et que toutes les autres rubriques suivent le même format et la même
   architecture » (Yéman ; maquette P1M8MT7L6FrNnvea6qftET, puis « construis »).
   Ce banc vérifie :
   · TOUT PRODUIT A SA FICHE : une vente, un +, une correction font naître la
     fiche d'un produit de la Gamme qui n'en avait pas (le compteur du jour en
     stock de départ, négatif compris) ; jamais pour une attention à la carte,
     jamais sans branche, jamais deux fois, jamais à côté d'une fiche éteinte ;
     deux postes n'écrivent pas deux stocks de départ ;
   · UN PRODUIT, UNE LIGNE : la Gamme et les fiches réunies en trois rayons,
     l'état en mots, « À racheter » qui compte comme la liste de courses des
     Achats, un modèle et ses cases ;
   · À REGARDER : sans fiche, sans prix d'achat, sous zéro, en double, pas à
     la caisse, vendu à zéro, vendu à perte ;
   · COMPTER (le silence n'est pas un zéro, l'écart en francs, la perte) et
     LES SOINS (les prestations les plus faites) ;
   · les branchements : quatre onglets, le stock s'ouvre, la caisse et le
     Catalogue font naître la fiche, aucun texte en cuivre.
   `--prouve` plante des pannes À LA CONSTRUCTION (rien n'est écrit dans le
   dépôt) et exige que chacune fasse crier le banc.
   Lance : node scripts/verifie-le-stock-simplifie.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** Le fichier, avec la panne du moment quand elle le vise. */
const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8');
  return panne && panne.fichier === rel ? t.split(panne.cherche).join(panne.remplace) : t;
};

const STOCK = 'src/shared/stock.ts';
const PUR = 'src/shared/le-stock-pur.ts';
const PAGE = 'src/apps/trone/routes/vente/HomeRituals.tsx';
const LISTE = 'src/apps/trone/routes/vente/stock/LeStock.tsx';
const FICHE = 'src/apps/trone/routes/vente/stock/FicheDuStock.tsx';
const COMPTER = 'src/apps/trone/routes/vente/stock/Compter.tsx';
const SOINS = 'src/apps/trone/routes/vente/stock/LesSoins.tsx';
const CATALOGUE = 'src/apps/trone/routes/vente/Catalogue.tsx';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const CSS = 'src/apps/trone/routes/vente/vente.css';

/* Chaque branchement : son nom, puis ce que le texte doit dire (vrai) . */
const BRANCHEMENTS = [
  ['quatre onglets : Achats, Le stock, Compter, Les soins', (l) => {
    const p = sansCommentaires(l(PAGE));
    return ['>Le stock</Chip>', '>Compter</Chip>', '>Les soins</Chip>', "Achats{bcOuverts ? ` · ${bcOuverts} en cours` : ''}"].every((x) => p.includes(x))
      && (p.match(/<Chip /g) ?? []).length === 4;
  }],
  ['le stock s ouvre le premier', (l) => sansCommentaires(l(PAGE)).includes("useState<Onglet>('stock')")],
  ['les anciens onglets ont quitte la page (Gamme, Vue d ensemble, Inventaire, Recettes, Journal)', (l) => !/OngletGamme|OngletVue|OngletComptage|OngletRecettes|OngletJournal|La Gamme<|Vue d’ensemble|>Journal</.test(sansCommentaires(l(PAGE)))],
  ['la page monte Le stock, Compter et Les soins, et le comptage demande suit', (l) => {
    const p = sansCommentaires(l(PAGE));
    return p.includes('<LeStock') && p.includes('<Compter seulement={aCompter}') && p.includes('<LesSoins />') && p.includes('onCompter={(cles) => { setACompter(cles); setOnglet(\'compter\'); }}');
  }],
  ['Le stock lit le juge pur, et A racheter compte comme les Achats', (l) => {
    const p = sansCommentaires(l(LISTE));
    return p.includes('pointsARegarder(s.lignes)') && p.includes('reappro(s.fiches, s.mouvements, s.branch.id)') && p.includes('etatDeLaLigne(l, stocks)');
  }],
  ['le + et le - passent par le journal (bougerStockGamme, ecrireMouvements)', (l) => {
    const p = sansCommentaires(l(LISTE));
    return p.includes('bougerStockGamme(l.produit.id, delta, note, jour(), branch.id)') && p.includes("ecrireMouvements([{ branchId: fiche.branchId, date: jour(), type: 'ajustement', produitId: fiche.id, quantite: delta, note }])");
  }],
  ['A regarder cree les fiches par assureLaFiche', (l) => sansCommentaires(l(LISTE)).includes('assureLaFiche(x.produit.id, branch.id, jour())')],
  ['un produit ajoute nait avec sa fiche liee', (l) => /creerProduitStock\(branch\.id, \{[^}]*catalogProductId: id,/s.test(sansCommentaires(l(LISTE)))],
  ['la fiche corrige par le journal, une perte est une perte, jamais un chiffre pose sur une fiche', (l) => {
    const p = sansCommentaires(l(FICHE));
    return p.includes('estUnePerte(raison, ecart) ? declarerPerte(fiche, -ecart, raison, jour()) : ajusterStock(fiche, n, raison, jour())')
      && p.includes('corrigerStockGamme(produit.id, n, raison, jour(), branch.id)') && p.includes("refus('Dites pourquoi : l’historique le gardera.')");
  }],
  ['Compter ecrit par ajusterStock ou declarerPerte, exige la raison, rien sans comptage', (l) => {
    const p = sansCommentaires(l(COMPTER));
    return p.includes('estUnePerte(raison, e) ? declarerPerte(x.fiche, -e, note, jour()) : ajusterStock(x.fiche, n, note, jour())')
      && p.includes('if (sansRaison.length)') && p.includes("if (!comptees.length) { toast('Rien n’est compté : rien à écrire.'); return; }");
  }],
  ['Les soins rangent par prestationsFaites et gardent la recette selon les locks', (l) => {
    const p = sansCommentaires(l(SOINS));
    return p.includes('prestationsFaites(rdvs, branch.id, ilYA(JOURS_REGARDES))') && p.includes('recetteSelonLesLocks(c, e.target.value === \'locks\')') && p.includes('poserRecette(branch.id, serviceId, p,');
  }],
  ['la caisse vend avec sa branche : la fiche peut naitre a la vente', (l) => sansCommentaires(l(CAISSE)).includes('venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })')],
  ['le Catalogue fait naitre la fiche avec le produit', (l) => /setProducts\(\(prev\) => \[\.\.\.prev, \{ id, categoryId[^\n]*\n\s*assureLaFiche\(id, branch\.id, todayISO\(\)\);/.test(sansCommentaires(l(CATALOGUE)).replace(/\r/g, ''))],
  ['les trois gestes de la Gamme passent par assureLaFiche', (l) => (sansCommentaires(l(STOCK)).match(/const fiche = assureLaFiche\(catalogProductId, branchId, date\);/g) ?? []).length === 3
    && sansCommentaires(l(STOCK)).includes('const fiche = assureLaFiche(g.catalogProductId, g.branchId, g.date);')],
  ['aucun texte en cuivre dans les styles du stock', (l) => {
    const css = l(CSS);
    const bloc = css.slice(css.indexOf('LE STOCK SIMPLIFIÉ'));
    return bloc.includes('.trv-stk-ligne') && !/(^|[;{\s])color:\s*var\(--color-copper\)/.test(bloc);
  }],
];

/* Les pannes : chacune doit faire crier le banc. Une seule ligne chacune,
   pour que les fins de ligne du poste ne les cachent pas. */
const PANNES = [
  ['le stock de depart tire son identifiant au hasard (deux postes, deux stocks)', STOCK, 'const mid = `mvt-ini-${catalogProductId}`;', 'const mid = `mvt-ini-${uid()}`;'],
  ['une attention a la carte recoit une fiche', STOCK, 'if (!g || CATEGORIES_SANS_FICHE.includes(g.categoryId)) return undefined;', 'if (!g) return undefined;'],
  ['le compteur negatif se perd a la naissance de la fiche', STOCK, 'if (g.stock !== 0) {', 'if (g.stock > 0) {'],
  ['le premier geste ne fait plus naitre la fiche', STOCK, 'const fiche = assureLaFiche(catalogProductId, branchId, date);', 'const fiche = fichePourGamme(catalogProductId, branchId);'],
  ['une fiche eteinte se double', STOCK, 'if (existants.some((p) => p.catalogProductId === catalogProductId)) return undefined;', ''],
  ['la fiche nait sans branche', STOCK, "if (!branchId || !tablePrete('stock_produits') || journalFroid()) return undefined;", "if (!tablePrete('stock_produits') || journalFroid()) return undefined; branchId = branchId ?? 'br';"],
  ['A racheter oublie la quantite visee', PUR, 'stock <= f.seuilAlerte && f.stockCible - stock > 0;', 'stock <= f.seuilAlerte;'],
  ['un stock sous zero ne se dit plus a recompter', PUR, "if (l.stock < 0) return 'recompter';", ''],
  ['une fiche eteinte passe pour « sans fiche »', PUR, 'l.produit && !l.fiches.length && !l.ficheAilleurs', 'l.produit && !l.fiches.length'],
  ['un equipement entre au rayon du materiel', PUR, "f === 'equipement' ? null : 'materiel'", "'materiel'"],
  ['la fiche d une autre maison entre dans la ligne', PUR, 'liees.filter((f) => f.actif && f.branchId === e.branchId)', 'liees.filter((f) => f.actif)'],
  ['une attention a la carte entre au stock', PUR, 'if (sansFiche.has(g.categoryId)) continue;', ''],
  ['une case vide compte pour zero', PUR, '(compte === null || !Number.isFinite(compte) ? null :', '(compte === null || !Number.isFinite(compte) ? 0 - theorique :'],
  ['l ecart ne se chiffre plus au prix d achat', PUR, 'ecart * ((prix.achatXof ?? 0) > 0 ? prix.achatXof! : prix.venteXof ?? 0);', 'ecart * (prix.venteXof ?? 0);'],
  ['un article « Bientot » de la Boutique est dit vendu a zero', PUR, '!(l.produit.priceXof > 0) && !l.produit.boutique', '!(l.produit.priceXof > 0)'],
  ['deux produits du meme nom se reunissent d office', PUR, 'groupe.length === 2 && caisse.length === 1 && seules.length === 1', 'groupe.length === 2'],
  ['une fiche en double est aussi dite pas a la caisse', PUR, '!l.produit && !enDouble.has(l.cle)', '!l.produit'],
  ['le meme nom plus cher aux soins ne se voit plus', PUR, 'if (ailleurs) points.push(', 'if (ailleurs && ailleurs.rayon === l.rayon) points.push('],
  ['les soins comptent les rendez-vous non honores', PUR, "r.branchId !== branchId || r.status !== 'honoré' || r.date < depuis", 'r.branchId !== branchId || r.date < depuis'],
  ['le dernier comptage lit n importe quelle correction', PUR, "&& /^(Comptage|Inventaire) du /.test(m.note ?? '') && (!d || m.date > d) ? m.date : d), undefined);", '&& (!d || m.date > d) ? m.date : d), undefined);'],
  ['la page s ouvre encore sur les achats', PAGE, "useState<Onglet>('stock')", "useState<Onglet>('lesachats')"],
  ['un cinquieme onglet revient', PAGE, "<Chip actif={onglet === 'soins'} onClick={() => va('soins')}>Les soins</Chip>", "<Chip actif={onglet === 'soins'} onClick={() => va('soins')}>Les soins</Chip><Chip actif={false} onClick={() => va('soins')}>La Gamme</Chip>"],
  ['le Catalogue cree un produit sans fiche', CATALOGUE, 'assureLaFiche(id, branch.id, todayISO());', ''],
  ['la caisse vend sans dire sa branche', CAISSE, 'venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })', 'venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, undefined, { pieceId: inv.id })'],
  ['le comptage n exige plus la raison', COMPTER, 'if (sansRaison.length)', 'if (false)'],
  ['la fiche pose une perte comme une correction', FICHE, 'estUnePerte(raison, ecart) ? declarerPerte(fiche, -ecart, raison, jour()) : ajusterStock(fiche, n, raison, jour())', 'ajusterStock(fiche, n, raison, jour())'],
  ['A racheter du stock ne compte plus comme les Achats', LISTE, 'reappro(s.fiches, s.mouvements, s.branch.id)', 'reappro(s.fiches, [], s.branch.id)'],
  ['un texte passe en cuivre', CSS, '.trv-stk-sous { font-size: 13px; color: var(--ink-soft);', '.trv-stk-sous { font-size: 13px; color: var(--color-copper);'],
].map(([nom, fichier, cherche, remplace]) => ({ nom, fichier, cherche, remplace }));

const dossier = mkdtempSync(path.join(tmpdir(), 'stock-simplifie-'));

/** Une passe : la part qui tourne (le harnais, construit avec la panne du
    moment), puis les branchements. Rend vrai quand tout tient. */
async function passe(panne, muet) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-le-stock-simplifie.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
    plugins: panne ? [{
      name: 'la-panne',
      setup(b) {
        b.onLoad({ filter: /\.tsx?$/ }, (args) => {
          const rel = path.relative(racine, args.path).split(path.sep).join('/');
          if (rel !== panne.fichier) return null;
          return { contents: lis(rel, panne), loader: args.path.endsWith('x') ? 'tsx' : 'ts' };
        });
      },
    }] : [],
  });
  const r = spawnSync(process.execPath, [sortie], { encoding: 'utf8' });
  if (!muet) process.stdout.write(r.stdout ?? '');
  if (!muet && r.stderr) process.stderr.write(r.stderr);
  let ok = r.status === 0;
  for (const [nom, juge] of BRANCHEMENTS) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  return ok;
}

let code = 0;
try {
  if (!prouve) {
    const ok = await passe(null, false);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else {
    if (!await passe(null, true)) { console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1; }
    else {
      let vues = 0;
      for (const p of PANNES) {
        if (!readFileSync(path.join(racine, p.fichier), 'utf8').includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
        const tient = await passe(p, true);
        console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
        if (tient) code = 1; else vues += 1;
      }
      console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
    }
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
