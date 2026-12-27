import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA LISTE PERDUE (27 décembre 2026) : un poste qui a perdu sa liste de
   clientes ne réécrit plus les fiches de la Maison à vide.

   Usage : node scripts/verifie-la-liste-perdue.mjs
           node scripts/verifie-la-liste-perdue.mjs --prouve
   La preuve retire les garde-fous DANS LA CONSTRUCTION, jamais sur le disque. */

const racine = path.resolve(import.meta.dirname, '..');
const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-liste-perdue-'));
const PLAFOND = 'if (missing.size > FICHES_MANQUANTES_AU_PLUS) return;';
const TEMOIN = 'if (temoin.error || !temoin.data?.length) return;';

async function construit(nom, sansCes) {
  const sortie = path.join(dossier, `${nom}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-liste-perdue.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
    loader: { '.css': 'empty', '.woff2': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.ttf': 'empty', '.webp': 'empty', '.mp3': 'empty' },
    banner: { js: "import { createRequire as __c } from 'node:module'; const require = __c(import.meta.url);" },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: 'http://faux', VITE_SUPABASE_ANON_KEY: 'faux', BASE_URL: '/trone/' }) },
    plugins: [{
      name: 'le-faux-monde',
      setup(b) {
        b.onResolve({ filter: /\/supabase$/ }, (a) => (a.importer.replace(/\\/g, '/').includes('/src/')
          ? { path: path.join(racine, 'scripts/faux-supabase.ts') } : undefined));
        b.onResolve({ filter: /^auth-vrai$/ }, () => ({ path: path.join(racine, 'src/shared/auth.ts') }));
        b.onResolve({ filter: /shared\/auth$/ }, (a) => (a.importer.includes('useReconcileClients')
          ? { path: 'auth', namespace: 'faux' } : undefined));
        b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'faux' }));
        b.onLoad({ filter: /.*/, namespace: 'faux' }, (a) => ({
          loader: 'js', resolveDir: racine,
          contents: a.path === 'auth'
            ? "export const useAuth = () => ({ session: { user: { id: 'u1', email: 'essai@exemple.test' } }, loading: false });"
            /* Un crochet se joue une fois, tout de suite : c'est le passage qu'on éprouve. */
            : `const R = require(${JSON.stringify(path.join(racine, 'node_modules/react/index.js'))});
module.exports = { ...R, useEffect: (f) => { f(); }, useMemo: (f) => f(), useCallback: (f) => f,
  useRef: (v) => ({ current: v }), useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
  useSyncExternalStore: (_s, lit) => lit() };`,
        }));
        b.onLoad({ filter: /useReconcileClients\.ts$/ }, (a) => {
          let contents = readFileSync(a.path, 'utf8');
          for (const garde of sansCes) {
            if (!contents.includes(garde)) throw new Error(`Garde-fou introuvable : ${garde}`);
            contents = contents.replace(garde, '');
          }
          return { contents, loader: 'ts' };
        });
      },
    }],
  });
  return sortie;
}

function joue(fichier, combien, perdue) {
  const x = spawnSync(process.execPath, [fichier], {
    encoding: 'utf8', timeout: 90_000,
    env: { ...process.env, LISTE_COMBIEN: String(combien), LISTE_PERDUE: perdue ? '1' : '0' },
  });
  const ligne = x.stdout.split('\n').find((l) => l.startsWith('RENDU '));
  if (!ligne) throw new Error(`La scène n'a rien rendu.\n${x.stdout.slice(-800)}\n${x.stderr.slice(-1200)}`);
  return JSON.parse(ligne.slice(6));
}

let rouges = 0;
const dit = (vrai, texte, vu) => { if (!vrai) rouges += 1; console.log(`${vrai ? 'OK   ' : 'ROUGE'} ${texte}${vrai ? '' : ` : ${JSON.stringify(vu)}`}`); };

try {
  const vrai = await construit('vrai', []);
  const grande = joue(vrai, 5, true);
  dit(grande.lues === 5 && grande.rdv === 5 && grande.avant === 0, 'la scène est bien posée : cinq fiches lues, puis la liste perdue', grande);
  dit(grande.telephones === 5 && grande.total === 5, 'cinq fiches manquent d’un coup : aucune n’est réécrite', grande);
  const petite = joue(vrai, 2, true);
  dit(petite.avant === 0 && petite.telephones === 2, 'deux fiches manquent, la base ne montre rien : aucune n’est réécrite', petite);
  const une = joue(vrai, 2, false);
  dit(une.orpheline && une.telephones === 2 && une.total === 3, 'une vraie orpheline garde sa fiche créée, les autres intactes', une);

  if (process.argv.includes('--prouve')) {
    const nu = joue(await construit('nu', [PLAFOND, TEMOIN]), 5, true);
    dit(nu.telephones === 0, 'PREUVE sans aucun garde-fou, la panne du 22 décembre revient', nu);
    const sansTemoin = joue(await construit('sans-temoin', [TEMOIN]), 2, true);
    dit(sansTemoin.telephones === 0, 'PREUVE sans le témoin, deux fiches sont vidées', sansTemoin);
    const sansPlafond = joue(await construit('sans-plafond', [PLAFOND]), 5, true);
    dit(sansPlafond.telephones === 5, 'le témoin seul suffit aussi sur cinq fiches', sansPlafond);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
console.log(rouges ? `${rouges} épreuve(s) en échec.` : 'Tout passe.');
process.exitCode = rouges ? 1 : 0;
