import { build, transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CIBLE as FONCTION_DU_CONSEIL, fichierAttendu } from './conseil-du-matin-serveur.mjs';

/* LA GAMME SORT DU STOCK, ÉPROUVÉE —
   `node scripts/verifie-la-gamme-sort-du-stock.mjs [--prouve]`.

   1er décembre 2026, l'audit du Trône (A11), validé par Yéman : « La Gamme
   vendue par téléphone ne sort pas du stock ». La sortie se fait une fois,
   quand la pièce qui porte le produit est réglée (0269, dans la base) ; le
   Trône écrit la même ligne ; la page « Régler » ne propose plus ce qui est
   au seuil ou en dessous ; le Conseil du matin dit la rupture.

   Le harnais (`verifie-la-gamme-sort-du-stock.harnais.ts`) juge les règles
   pures, le Trône sur ses vrais magasins, la base JOUÉE dans PGlite
   (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> ; sans
   lui, cette partie SAUTE, dite), la vraie fonction `regler-la-seance` sur
   une base simulée, et le câblage. Le lanceur vérifie d'abord que le
   fichier de `conseil-du-matin` suit le dépôt.

   `--prouve` pose chaque panne EN MÉMOIRE (jamais dans le dépôt : les
   textes, la fonction transpilée et le bundle du harnais la portent) et
   montre que le banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'la-gamme-sort-'));
const AVEC_PGLITE = !!process.env.BANC_PGLITE;

const MIG = 'supabase/migrations/0269_la_gamme_sort_du_stock.sql';
const ESSAI = 'supabase/essai_0269_a_blanc.sql';
const REG = 'supabase/functions/regler-la-seance/index.ts';
const PUR = 'src/shared/la-gamme-sort-du-stock-pur.ts';
const STOCK = 'src/shared/stock.ts';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const ACTIONS = 'src/apps/trone/routes/clients/actions.tsx';
const VITRINE = 'src/apps/trone/routes/clients/VitrineBoutique.tsx';
const SERVEUR = 'scripts/serveur/conseil-du-matin.ts';
const CONSEIL = 'src/shared/conseil-du-matin-pur.ts';

const TEXTES = [MIG, ESSAI, REG, PUR, STOCK, CAISSE, ACTIONS, VITRINE, SERVEUR, CONSEIL, FONCTION_DU_CONSEIL];

/* LES PANNES : le code d'avant (ou son effet), une à une. `pglite` : elle ne
   se voit que dans la base jouée. */
const PANNES = [
  { nom: 'la sortie se refait a chaque ecriture d une piece payee', fichier: MIG, pglite: true, avant: "     or (tg_op = 'UPDATE' and coalesce(old.data ->> 'status', '') = 'payée')\n", apres: '' },
  { nom: 'la sortie du comptoir sous le numero est oubliee', fichier: MIG, pglite: true, avant: "            or (v_numero is not null and m.data ->> 'reference' = v_numero", apres: "            or (false and m.data ->> 'reference' = v_numero" },
  { nom: 'la Boutique sort au paiement', fichier: MIG, pglite: true, avant: "     or jsonb_typeof(new.data -> 'boutique') = 'object'\n", apres: '' },
  { nom: 'un devis sort du stock', fichier: MIG, pglite: true, avant: "  if coalesce(new.data ->> 'kind', 'facture') <> 'facture'\n     or ", apres: '  if ' },
  { nom: 'l identifiant de la base est tire au hasard', fichier: MIG, pglite: true, avant: "    v_base := 'mvt-v-' || p_piece_id || '-' || r.produit;", apres: "    v_base := 'mvt-v-' || p_piece_id || '-' || r.produit || '-' || substr(md5(random()::text), 1, 6);" },
  { nom: 'une sortie qui echoue refuse le paiement', fichier: MIG, pglite: true, avant: "  exception when others then\n    raise warning 'la_gamme_sort_du_stock", apres: "  exception when no_data_found then\n    raise warning 'la_gamme_sort_du_stock" },
  { nom: 'une attention recoit une fiche', fichier: MIG, pglite: true, avant: "      continue when coalesce(v_produit ->> 'categoryId', '') = any (array['attentions']);\n", apres: '' },
  { nom: 'une fiche eteinte se double', fichier: MIG, pglite: true, avant: "      continue when exists (select 1 from public.stock_produits s where s.data ->> 'catalogProductId' = r.produit);\n", apres: '' },
  { nom: 'le miroir de la vitrine ne suit pas', fichier: MIG, pglite: true, avant: "     where id = r.produit and (data -> 'stock') is distinct from to_jsonb(v_total);", apres: "     where false and id = r.produit;" },
  { nom: 'la fiche d une autre maison passe d abord', fichier: MIG, pglite: true, avant: "     order by coalesce(coalesce(nullif(s.data ->> 'branchId', ''), s.branch_id) = v_branche, false) desc, s.id collate \"C\"", apres: '     order by s.id collate "C"' },
  { nom: 'la sortie ouverte a l equipe', fichier: MIG, pglite: true, avant: 'revoke all on function public.sors_la_gamme_de_la_piece(text, text, jsonb) from public, anon, authenticated;', apres: 'revoke all on function public.sors_la_gamme_de_la_piece(text, text, jsonb) from public, anon;' },
  { nom: 'la page propose ce qui est sous son seuil', fichier: PUR, avant: "export const seProposeEnLigne = (e: EnRayon | null | undefined): boolean => !!e && e.etat === 'en_rayon';", apres: "export const seProposeEnLigne = (e: EnRayon | null | undefined): boolean => !!e && (e.etat === 'en_rayon' || e.etat === 'sous_le_seuil');" },
  { nom: 'le seuil atteint se propose encore', fichier: PUR, avant: "        : stock <= seuil ? 'sous_le_seuil'", apres: "        : stock < seuil ? 'sous_le_seuil'" },
  { nom: 'la fiche d une autre maison compte', fichier: PUR, avant: "!!f.actif && String(f.branchId ?? '') === o.branchId);", apres: '!!f.actif);' },
  { nom: 'deux lignes du meme produit ne se reunissent pas', fichier: PUR, avant: '    brut.set(id, (brut.get(id) ?? 0) + nombreDeLaLigne(l.qty));', apres: '    brut.set(id, nombreDeLaLigne(l.qty));' },
  { nom: 'le Conseil du matin tait la rupture', fichier: PUR, avant: "  const rupture = tri('rupture');", apres: "  const rupture: string[] = [];" },
  { nom: 'le journal du Trone ecrit deux fois le meme identifiant', fichier: STOCK, avant: '      if (vus.has(id)) continue;\n', apres: '' },
  { nom: 'la vente oublie sa piece', fichier: STOCK, avant: '  if (!piece.enPlus) return idDeLaSortieDeVente(piece.pieceId, catalogProductId);', apres: '  if (!piece.enPlus) return undefined;' },
  { nom: 'une vente de plus se confond avec la premiere', fichier: STOCK, avant: '  const ids = new Set(mouvementsStockStore.get().map((m) => m.id));\n  return idLibreDeLaSortie(', apres: '  const ids = new Set<string>();\n  return idLibreDeLaSortie(' },
  { nom: 'un poste froid perd l identifiant', fichier: STOCK, avant: "      mettreEnAttente({ k: 'vente', catalogProductId, quantite, reference, date, branchId, ...(id ? { id } : {}) });", apres: "      mettreEnAttente({ k: 'vente', catalogProductId, quantite, reference, date, branchId });" },
  { nom: 'la Caisse vend sans sa piece', fichier: CAISSE, avant: 'venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id, { pieceId: inv.id })', apres: 'venteGamme(l.key.slice(2), l.qty, inv.number, dateVente, branch.id)' },
  { nom: 'la Caisse confond la piece reprise', fichier: CAISSE, avant: '{ pieceId: inv.id, enPlus: !!pieceRelue }', apres: '{ pieceId: inv.id }' },
  /* La fenêtre est retirée (Portes, V7) : la vente seule, sur une pièce reprise. */
  { nom: 'Encaisser confond la piece reprise', fichier: CAISSE, avant: '{ pieceId: inv.id, enPlus: !!pieceRelue }', apres: '{ pieceId: inv.id }' },
  { nom: 'la Boutique vend ligne par ligne', fichier: VITRINE, avant: 'const sansFiche = venteDeLaPiece(p, sorties, todayISO(), branchId);', apres: 'const sansFiche = venteDeLaPiece(p, sorties, todayISO(), branchId); sorties.forEach((l) => venteGamme(l.produitId!, l.qty, p.number, todayISO(), branchId));' },
  { nom: 'la page propose encore au compteur', fichier: REG, avant: '    .filter((p) => p.nom && p.xof > 0 && seProposeEnLigne(enRayon.get(p.id)))', apres: '    .filter((p) => p.nom && p.xof > 0 && Number(lus.find((l) => l.id === p.id)?.data?.stock) > 0)' },
  { nom: 'elle ne peut plus retirer ce qui ne se propose plus', fichier: REG, avant: "(geste === 'retirer' && voulu ? { id: voulu, nom: '', xof: 0 } : undefined);", apres: "undefined;" },
  { nom: 'un journal illisible fait tomber la page', fichier: REG, avant: '  } catch {\n    return { fiches: [], mouvements: [] };\n  }', apres: '  } catch (e) {\n    throw e;\n  }' },
  { nom: 'le bloc recopie a derive', fichier: REG, avant: "export const SEUIL_DE_LA_GAMME_SANS_FICHE = 3;", apres: "export const SEUIL_DE_LA_GAMME_SANS_FICHE = 2;" },
  { nom: 'la version de regler-la-seance ne bouge pas', fichier: REG, avant: "const VERSION = '2026-12-02-a';", apres: "const VERSION = '2026-12-01-b';" },
  { nom: 'le Conseil du matin ne lit plus la Gamme', fichier: SERVEUR, avant: '    gammeEnRayon,\n    lacunes:', apres: '    lacunes:' },
  { nom: 'la page du matin oublie la Gamme', fichier: CONSEIL, avant: '  if (gamme) points.push({ rang: 5, ton: gamme.ton, texte: gamme.texte });', apres: '' },
];

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' }, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function seance(panne, k) {
  let posee = !panne;
  const lit = (f) => {
    let t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
    if (panne && panne.fichier === f) {
      if (!t.includes(panne.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${f}`);
      t = t.split(panne.avant).join(panne.apres);
      posee = true;
    }
    return t;
  };
  const env = { ...process.env };
  const textes = path.join(travail, `textes-${k}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lit(f)]))));
  env.GAMME_TEXTES = textes;
  {
    const src = lit(REG).replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
    const { code } = await transform(src, { loader: 'ts', format: 'cjs', target: 'es2022' });
    const sortie = path.join(travail, `regler-${k}.cjs`);
    writeFileSync(sortie, code);
    env.GAMME_REGLER = sortie;
  }
  const bundle = path.join(travail, `harnais-${k}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-gamme-sort-du-stock.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: { js: BANNIERE },
    plugins: [{
      name: 'panne-en-memoire',
      setup(b) {
        if (!panne || !/\.tsx?$/.test(panne.fichier) || panne.fichier.startsWith('supabase/')) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          if (path.relative(racine, a.path).split(path.sep).join('/') !== panne.fichier) return undefined;
          return { contents: lit(panne.fichier), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
        });
      },
    }],
  });
  if (!posee) throw new Error(`panne « ${panne.nom} » : rien n'a été posé`);
  /* Le fichier de la fonction du Conseil suit sa source : une panne posée
     dans la source se voit aussi dans le fichier regroupé. */
  let ko = 0;
  let enTete = '';
  if (!panne || panne.fichier === SERVEUR || panne.fichier === CONSEIL || panne.fichier === PUR) {
    const voulu = panne ? null : await fichierAttendu(racine);
    const present = lit(FONCTION_DU_CONSEIL);
    if (voulu !== null && present !== voulu) { ko += 1; enTete = `ECHEC ${FONCTION_DU_CONSEIL} a pris du retard sur le depot : node scripts/conseil-du-matin-serveur.mjs\n`; }
    else if (voulu !== null) enTete = `OK    ${FONCTION_DU_CONSEIL} suit le depot\n`;
  }
  try {
    const sortie = execFileSync(process.execPath, [bundle], { env, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
    if (!ligne) return { ko: 1, sortie: enTete + sortie };
    const r = JSON.parse(ligne.slice(9));
    return { ko: r.ko + ko, n: r.n + (enTete ? 1 : 0), sortie: enTete + sortie };
  } catch (e) {
    return { ko: 1, sortie: `${enTete}${e?.stdout ?? ''}\n${e?.stderr ?? ''}\n${e?.message ?? e}`, tombe: true };
  }
}

let code = 0;
try {
  if (!prouve) {
    const r = await seance(null, 0);
    process.stdout.write(r.sortie.split('\n').filter((l) => !l.startsWith('RESULTAT ')).join('\n'));
    if (r.ko) console.log(`\n${r.ko} controle(s) en echec.`);
    code = r.ko ? 1 : 0;
  } else {
    let prouvees = 0;
    let jouees = 0;
    for (const [i, panne] of PANNES.entries()) {
      if (panne.pglite && !AVEC_PGLITE) { console.log(`SAUTE      ${panne.nom} (PGlite absent : BANC_PGLITE=…)`); continue; }
      jouees++;
      const r = await seance(panne, i + 1);
      const cris = r.sortie.split('\n').filter((l) => l.startsWith('ECHEC')).map((l) => l.slice(6, 90));
      const prouvee = r.ko > 0;
      if (prouvee) prouvees++;
      console.log(`${prouvee ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${panne.nom}${r.tombe ? ' (le harnais tombe)' : ` (${cris.length} cri(s) : ${cris[0] ?? ''})`}`);
    }
    console.log(prouvees === jouees ? `PROUVÉ : ${prouvees}/${jouees} pannes font crier le banc.` : `NON PROUVÉ : ${jouees - prouvees} panne(s) passent le banc.`);
    code = prouvees === jouees ? 0 : 1;
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}
process.exit(code);
