import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA LIGNE EXCEPTIONNELLE DU RENDEZ-VOUS, EPROUVEE — 27 decembre 2026.
   `node scripts/verifie-la-ligne-exceptionnelle.mjs`

   Le banc (`verifie-la-ligne-exceptionnelle.harnais.ts`) tourne dans un
   PROCESSUS FILS ; son dossier temporaire s'efface dans un `finally`.

   `--prouve` remet chaque faute UNE A UNE et exige que le banc crie, sur le
   bon constat (« ECHEC #<n> »). LA FAUTE NE S'ECRIT JAMAIS DANS LE DEPOT :
   elle est servie a esbuild au chargement du fichier, et au banc quand il lit
   une source ; l'empreinte md5 de chaque fichier est comparee avant et apres.
   (Patron de verifie-arrondi-des-remises.mjs.) */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/ligne-libre-pur.ts';
const SH = 'src/apps/trone/routes/clients/_shared.tsx';
const LR = 'src/apps/trone/routes/vente/caisse/lignes-du-rituel-pur.ts';
const CA = 'src/apps/trone/routes/vente/Caisse.tsx';
const AC = 'src/apps/trone/routes/clients/actions.tsx';
const FD = 'src/apps/trone/routes/clients/FactureDepliee.tsx';

const FAUTES = [
  /* #1 : une ligne au prix sans libelle tombe ; le prix accepte une virgule. */
  { n: 1, fichier: PUR, avant: 'if (!libelle && prixXof === 0) return [];', apres: 'if (!libelle) return [];' },
  { n: 1, fichier: PUR, avant: 'Math.max(0, Math.round(Number(l.prixXof) || 0))', apres: 'Math.max(0, Number(l.prixXof) || 0)' },
  /* #2 : le brut, le total sans prix fige, les parts, le prix fige au ticket, le libelle. */
  { n: 2, fichier: SH, avant: 'return lignesAuTarif(rituel, byId, tarifs).reduce((n, l) => n + l.net, 0) + lignesLibresXof(rituel);', apres: 'return lignesAuTarif(rituel, byId, tarifs).reduce((n, l) => n + l.net, 0);' },
  { n: 2, fichier: SH, avant: '  }, 0) + lignesLibresXof(a);\n};', apres: '  }, 0);\n};' },
  { n: 2, fichier: SH, avant: "if (typeof a.priceXof === 'number') return splitByWeights(Math.max(0, a.priceXof - libresXof), poids);", apres: "if (typeof a.priceXof === 'number') return splitByWeights(a.priceXof, poids);" },
  { n: 2, fichier: SH, avant: "    const auComptoir = auTicket.get(`x:${i}`);\n    total += auComptoir === undefined ? prixDeLaLigneLibre(l) : Math.max(0, Math.round(auComptoir));", apres: '    total += prixDeLaLigneLibre(l);' },
  { n: 2, fichier: SH, avant: '[...apptServices(a, byId).map((s) => s.name), ...lignesLibresPropres(a.lignesLibres).map((l) => l.libelle)].join', apres: "apptServices(a, byId).map((s) => s.name).join" },
  /* #3 : la piece oublie la ligne. */
  { n: 3, fichier: LR, avant: '  for (const x of libres) l.push(ligneFacture(x.libelle, x.prixXof));\n', apres: '' },
  { n: 3, fichier: LR, avant: 'if (services.length === 0 && libres.length === 0) return', apres: 'if (services.length === 0) return' },
  /* #4 : le cablage. */
  { n: 4, fichier: CA, avant: '      if (!fige) (a.lignesLibres ?? []).forEach((l, i) => {', apres: '      if (false) (a.lignesLibres ?? []).forEach((l, i) => {' },
  { n: 4, fichier: CA, avant: "        if (l.kind === 'service') auTicket.set(cleAuTicket(l.key), (auTicket.get(cleAuTicket(l.key)) ?? 0) + l.unit * l.qty);\n", apres: "        if (l.kind === 'service') auTicket.set(l.key.slice(2), (auTicket.get(l.key.slice(2)) ?? 0) + l.unit * l.qty);\n" },
  { n: 4, fichier: AC, avant: "(appt.lignesLibres ?? []).map((l) => ({ nom: l.libelle, pleinXof: Math.max(0, Math.round(l.prixXof)), remisePct: 0, remiseXof: 0 }))", apres: '[]' },
  { n: 4, fichier: FD, avant: "libres.forEach((l, i) => lignes.push({ cle: `x-${i}`, nom: l.libelle, montant: parLigne ? l.prixXof : undefined }));\n", apres: '' },
  { n: 4, fichier: SH, avant: 'lignesLibres: libresPropres.length > 0 ? libresPropres : undefined,', apres: '' },
  { n: 4, fichier: SH, avant: 'data-ligne-libre-panier-ajout onClick={ajouteUneLigneLibre}', apres: "data-ligne-libre-panier-ajout onClick={() => ouvreLeVolet('quoi')}" },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, location: { href: '', hash: '' }, setTimeout: () => 0 };
globalThis.document = { body: { dataset: {}, appendChild() {} }, addEventListener() {}, createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [] };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function banc(faute) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-ligne-exceptionnelle-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-la-ligne-exceptionnelle.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      plugins: faute ? [{
        name: 'la-faute-remise',
        setup(b) {
          b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== faute.fichier) return undefined;
            const contents = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').split(faute.avant).join(faute.apres);
            return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
          });
        },
      }] : [],
      define: {
        'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }),
        __FAUTE__: JSON.stringify(faute ?? null),
      },
      banner: { js: BANNIERE },
    });
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { status: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

if (!prouve) {
  const r = await banc(null);
  process.stdout.write(r.sortie);
  process.exitCode = r.status ?? 1;
} else {
  let tiennent = 0;
  for (const f of FAUTES) {
    const texte = readFileSync(path.join(racine, f.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(f.avant).length - 1;
    const avant = md5(f.fichier);
    let verdict;
    try {
      if (fois !== 1) {
        verdict = `LA FAUTE NE SE POSE PLUS (${fois} occurrence(s) du texte)`;
      } else {
        const r = await banc(f);
        const ligne = r.sortie.split(/\r?\n/).find((l) => l.startsWith(`ECHEC #${f.n} `));
        verdict = r.status !== 0 && ligne ? `crie (${ligne.slice(0, 110)})` : `NE CRIE PAS (statut ${r.status})`;
      }
    } finally {
      if (md5(f.fichier) !== avant) verdict = `LE FICHIER A CHANGE PENDANT LA PREUVE (${verdict})`;
    }
    const ok = verdict.startsWith('crie');
    if (ok) tiennent++;
    console.log(`${ok ? 'OK   ' : 'ECHEC'} faute #${f.n} ${f.avant.slice(0, 60).replace(/[^\x20-\x7e]/g, '?')} : ${verdict}`);
  }
  console.log(`${tiennent}/${FAUTES.length} fautes font crier le banc.`);
  if (tiennent !== FAUTES.length) process.exitCode = 1;
}
