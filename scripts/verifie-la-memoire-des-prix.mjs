import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LA MEMOIRE DES PRIX, EPROUVEE - 25 decembre 2026 (mission Opale, phase G, O06).
   `node scripts/verifie-la-memoire-des-prix.mjs` : le banc. `--prouve` : chaque
   faute est remise une a une dans le vrai fichier, et le banc doit crier.
   Apres un --prouve : `git status`. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const MODULE = 'src/shared/memoire-des-prix-pur.ts';
const GESTES = 'src/apps/trone/routes/finances/useGestesDuBureau.ts';
const PANNEAU = 'src/apps/trone/routes/finances/BureauDOpale.tsx';

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-la-memoire-des-prix');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-la-memoire-des-prix.harnais.ts')],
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
  ['un prix sans raison se garde', MODULE, "  if (!p.raison.trim()) return 'Dire pourquoi : la raison se garde avec le prix.';\n", ''],
  ['un prix a virgule passe', MODULE, '|| Math.round(p.prixXof) !== p.prixXof) return', ') return'],
  ['deux prestations font un prix convenu', MODULE, '  if (p.serviceIds.length !== 1) return', '  if (p.serviceIds.length === 0) return'],
  ['un comptage change au catalogue d un mot', MODULE, "  return o.prixFixe === false ? 'Cette prestation se compte", "  return false ? 'Cette prestation se compte"],
  ['deux decisions sur la meme cle', MODULE, 'decisions: [...m.decisions.filter((x) => x.id !== d.id), neuve] };', 'decisions: [...m.decisions, neuve] };'],
  ['l ancienne decision se perd', MODULE, "    ? { ...d, avant: { prixXof: ancienne.prixXof, par: ancienne.par, le: ancienne.le, raison: ancienne.raison } }", '    ? d'],
  ['le menage oublie aussi les accords', MODULE, "const decisions = m.decisions.filter((d) => d.portee !== 'rendez-vous' || !(Date.parse(d.le) < limite));", 'const decisions = m.decisions.filter((d) => !(Date.parse(d.le) < limite));'],
  ['la carte tait ce que le bureau lisait', MODULE, "  const avant = typeof d.avantXof === 'number' && d.avantXof !== d.prixXof ? `, le bureau lisait ${F(d.avantXof)}` : '';", "  const avant = '';"],
  ['la carte dit plus de trois lignes', MODULE, '  return lignes.slice(0, 3);', '  return lignes;'],
  ['le geste ecrit avant de refuser', GESTES, "    const refus = refusDuPrixDit(dit, { prixFixe });\n    if (refus) return { reference: d.reference, ok: false, dit: refus };\n    const le = new Date().toISOString();\n    appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id && x.priceXof !== o.prixXof ? { ...x, priceXof: o.prixXof } : x)));", "    const le = new Date().toISOString();\n    appointmentsStore.set((prev) => prev.map((x) => (x.id === a.id && x.priceXof !== o.prixXof ? { ...x, priceXof: o.prixXof } : x)));\n    const refus = refusDuPrixDit(dit, { prixFixe });\n    if (refus) return { reference: d.reference, ok: false, dit: refus };"],
  ['la portee cliente n ecrit plus la fiche', GESTES, "prixFixes: { ...(c.prixFixes ?? {}), [sv.id]: o.prixXof }", "prixFixes: { ...(c.prixFixes ?? {}) }"],
  ['le bouton Dire le prix s ouvre a l equipe', PANNEAU, "d.decision?.genre === 'prix' && direction && d.cleDeDecision && d.rdvId && (", "d.decision?.genre === 'prix' && d.cleDeDecision && d.rdvId && ("],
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
