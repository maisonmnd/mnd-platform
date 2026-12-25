import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L ABONNEMENT PROPOSE, EPROUVE - 25 decembre 2026 (mission Opale, O08).
   `node scripts/verifie-l-abonnement-propose.mjs` : le banc. `--prouve` : chaque
   faute est remise une a une dans le vrai fichier, et le banc doit crier.
   Apres un --prouve : `git status`. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const MODULE = 'src/shared/abonnement-propose-pur.ts';
const PRISE = 'src/apps/trone/routes/finances/useLeBureauDOpale.ts';
const GESTES = 'src/apps/trone/routes/finances/useGestesDuBureau.ts';
const PANNEAU = 'src/apps/trone/routes/finances/BureauDOpale.tsx';

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-l-abonnement-propose');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-abonnement-propose.harnais.ts')],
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
  ['deux venues suffisent', MODULE, 'export const VENUES_MINIMUM = 3;', 'export const VENUES_MINIMUM = 2;'],
  ['une abonnee recoit un brouillon', MODULE, '    if (siennes.length < minimum || o.abonnees.has(clientId)) continue;', '    if (siennes.length < minimum) continue;'],
  ['une venue non honoree compte', MODULE, "    if (!v.clientId || v.status !== 'honoré' || !v.date) continue;", "    if (!v.clientId || !v.date) continue;"],
  ['une formule fermee se propose', MODULE, "const ouvertes = o.plans.filter((p) => !p.fermee && p.mode !== 'pack' && (p.included ?? []).length > 0);", "const ouvertes = o.plans.filter((p) => p.mode !== 'pack' && (p.included ?? []).length > 0);"],
  ['la proposition d hier revient', MODULE, '    if (taitEncore(o.decisions ?? [], clePropose, o.aujourdhui, SILENCE_APRES_PROPOSITION_JOURS)) continue;\n', ''],
  ['l ecart ne tait plus', MODULE, '    if (taitEncore(o.decisions ?? [], cleDeLEcart(clientId), o.aujourdhui, SILENCE_APRES_ECART_JOURS)) continue;\n', ''],
  ['une cle sans date ne tait plus', MODULE, '(!d.le || joursEntreIso(d.le.slice(0, 10), aujourdhui) < jours)', '(!!d.le && joursEntreIso(d.le.slice(0, 10), aujourdhui) < jours)'],
  ['le message oublie le simple oui', MODULE, 'Si elle vous tente, répondez simplement oui : la Maison la prépare pour votre prochaine venue.', 'La Maison la prépare pour votre prochaine venue.'],
  ['le brouillon porte un geste sur', PRISE, "          decision: { genre: 'trancher', dit: 'Proposer cette formule ?' },", "          gesteSur: { genre: 'passer-honore', cle: b.clePropose, rdvId: '', dit: '' },\n          decision: { genre: 'trancher', dit: 'Proposer cette formule ?' },"],
  ['l equipe voit les brouillons', PRISE, '    if (direction) {\n      const abonnees', '    if (true) {\n      const abonnees'],
  ['la proposition part sans numero', GESTES, "    if (!numero) return { reference: d.reference, ok: false, dit: 'Pas de numéro WhatsApp sur sa fiche : rien ne part.' };\n", ''],
  ['la proposition se repete chaque mois', GESTES, "repeter: 'jamais',\n      agent: 'perle'", "repeter: 'mois',\n      agent: 'perle'"],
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
