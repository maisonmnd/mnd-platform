import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE PRIX EXPLIQUE, EPROUVE - 25 decembre 2026 (mission Opale, phase D).
   `node scripts/verifie-le-prix-explique.mjs` : le banc. `--prouve` : chaque
   faute est remise une a une dans le vrai fichier, et le banc doit crier.
   Apres un --prouve : `git status`. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const MODULE = 'src/shared/prix-explique-pur.ts';
const AU = 'supabase/functions/whatsapp-automate/index.ts';

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-le-prix-explique');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-le-prix-explique.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' }, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const PANNES = [
  ['l explication calcule son propre franc (sans le catalogue)', MODULE, 'const xof = personalPriceXof(sv, p, ctx.catalogue, ctx.produits);', 'const xof = personalPriceXof(sv, p);'],
  ['le prix tenu passe pour un prix ferme', MODULE, '    if (parLaBascule) {\n', '    if (false) {\n'],
  ['le conflit ferme contre tenu se tait', MODULE, "      conflits.push(`Un prix tenu de ${F(tenu)} existe aussi ; son prix ferme ${F(ferme)} l’emporte.`);\n", ''],
  ['le comptage sans locks ne recommande plus rien', MODULE, "    const reco = sv.ratePerLock ? 'Compter ses locks : le prix est un comptage.' : 'Poser le tarif au lock au Catalogue.';", "    const reco = sv.ratePerLock ? undefined : 'Poser le tarif au lock au Catalogue.';"],
  ['un prix qui pose une question se dit sur', MODULE, 'sur: sur && recommandation === undefined, justePrix };', 'sur, justePrix };'],
  ['le rituel est sur des qu une ligne l est', MODULE, 'totalXof, sur: lignes.every((l) => l.sur), lignes,', 'totalXof, sur: lignes.some((l) => l.sur), lignes,'],
  ['le tarif au lock muet sous le calibre n est plus un conflit', MODULE, "    if (sv.ratePerLock) conflits.push(`Un tarif au lock de ${F(sv.ratePerLock)} est inscrit mais ne commande pas : le Catalogue a choisi le calibre.`);\n", ''],
  ['le plancher de la longueur n est plus dit', MODULE, "      if (plancherLong !== undefined && plancherLong > brut) etapes.push(`Jamais sous le prix affiché pour cette longueur : ${F(plancherLong)}.`);\n", ''],
  ['le Juste Prix applique n est plus dit', MODULE, '      etapes.push(`Juste Prix de la cliente × ${justePrix.toLocaleString(\'fr-FR\')}.`);\n', ''],
  /* Opale et les prix tenus (audit 04). */
  ['Opale ne lit plus les prix tenus', AU, "fixes:data->prixFixes, tenus:data->prixTenus')", "fixes:data->prixFixes')"],
  ['un prix tenu echu vaut encore', AU, "typeof tenus.jusquau === 'string' && jourDeCotonou(Date.now()) <= tenus.jusquau", "typeof tenus.jusquau === 'string'"],
  ['le prix tenu ecrase le prix ferme', AU, "if (fixes[k] === undefined && typeof v === 'number' && v > 0) fixes[k] = v;", "if (typeof v === 'number' && v > 0) fixes[k] = v;"],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (!prouve) {
  const r = await lanceLeBanc();
  process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
  process.exitCode = r.status ?? 1;
} else {
  const propre = await lanceLeBanc();
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout); console.log(propre.stderr); process.exit(1); }
  const fichiers = [...new Set(PANNES.map((p) => p[1]))];
  const avant = Object.fromEntries(fichiers.map((f) => [f, md5(f)]));
  const gardes = Object.fromEntries(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  let muettes = 0;
  try {
    for (const [nom, fichier, a, b] of PANNES) {
      const brut = gardes[fichier].toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const casse = texte.replace(a, b);
      writeFileSync(path.join(racine, fichier), crlf ? casse.replace(/\n/g, '\r\n') : casse);
      try {
        const r = await lanceLeBanc();
        if (r.status === 0) { console.log(`MUETTE ${nom}`); muettes++; } else console.log(`CRIE  ${nom}`);
      } finally {
        writeFileSync(path.join(racine, fichier), gardes[fichier]);
      }
    }
  } finally {
    for (const f of fichiers) writeFileSync(path.join(racine, f), gardes[f]);
  }
  const intacts = fichiers.every((f) => md5(f) === avant[f]);
  console.log(intacts ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier n est pas revenu a l identique.');
  console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exit(muettes === 0 && intacts ? 0 : 1);
}
