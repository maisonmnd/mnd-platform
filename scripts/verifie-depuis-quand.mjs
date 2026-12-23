import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* DEPUIS QUAND ?, ÉPROUVÉ : `node scripts/verifie-depuis-quand.mjs`.

   23 décembre 2026 : le dernier lavage et les résidus (le détox se propose),
   la dernière reprise de racines (plus de huit semaines : le supplément du
   catalogue, posé par le serveur). Le harnais (verifie-depuis-quand.harnais.ts)
   éprouve les règles pures, la copie du bloc dans demande-submit, les
   branchements du serveur et de la page, le SQL de la fiche, puis plante des
   pannes EN MÉMOIRE et vérifie que chacune est criée. Aucun framework de
   test : un échec sort en code 1. */

const racine = path.resolve(import.meta.dirname, '..');
const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-depuis-quand-'));
const sortie = path.join(dossier, 'harnais.mjs');

try {
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-depuis-quand.harnais.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: sortie,
    logLevel: 'error',
    loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
  });
  process.chdir(racine);
  await import(pathToFileURL(sortie).href);
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
