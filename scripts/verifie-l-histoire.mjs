import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LA FICHE ET LA LISTE, EPROUVEES - 1er decembre 2026 (La prochaine action, lot 2 ;
   sur le modele de verifie-qui-tient).
   `node scripts/verifie-l-histoire.mjs` : le banc, dans un processus fils (le
   paquet s'ecrit sous node_modules/.cache et s'efface dans un finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve : `git status`. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', `verifie-l-histoire-${process.pid}`);
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-histoire.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', external: ['esbuild'],
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const RE = 'src/shared/recherche-des-clientes-pur.ts';
const HI = 'src/shared/histoire-pur.ts';
const CU = 'src/apps/trone/routes/clients/Customers.tsx';
const SH = 'src/apps/trone/routes/clients/fiche/SonHistoire.tsx';
const PANNES = [
  ['les accents comptent', RE, ".normalize('NFD')", ''],
  ['les lettres fon oubliees', RE, ".replace(/[ɛƐ]/g, 'e')", ''],
  ['le 01 beninois exige', RE, "if (c.length === 10 && c.startsWith('01')) f.add(c.slice(2));", ''],
  ['l indicatif exige', RE, 'if (c.startsWith(INDICATIF_DE_LA_MAISON) && c.length >= 11) { c = c.slice(3); f.add(c); }', ''],
  ['le second numero oublie', RE, '(numeroRepond(c.phone, chiffres) || numeroRepond(c.phone2, chiffres))', 'numeroRepond(c.phone, chiffres)'],
  ['huit chiffres sans leur 01', RE, 'if (c.length === 8) return `${INDICATIF_DE_LA_MAISON}01${c}`;', ''],
  ['un message, une ligne', HI, 'const jour = aCotonou(m.quand).slice(0, 10);', 'const jour = aCotonou(m.quand);'],
  ['le jour pris en UTC', HI, 'new Date(t + HEURE_DE_COTONOU_MS)', 'new Date(t)'],
  ['la facture d une seance en double', HI, "if (p.kind === 'facture' && p.rdvId) continue; // lue sur sa séance", ''],
  ['l ordre renverse', HI, 'return evs.sort((a, b) => b.quand.localeCompare(a.quand)', 'return evs.sort((a, b) => a.quand.localeCompare(b.quand)'],
  ['la note du fauteuil sous Rendez-vous', HI, "sorte: 'note-rdv', filtre: 'note'", "sorte: 'note-rdv', filtre: 'rdv'"],
  ['la recherche reste dans le registre', CU, 'const base = rechercheEnCours(q) ? clients :', 'const base = false ? clients :'],
  ['Depense montre a tous', CU, 'prixVisibles && colonnes.depense', 'colonnes.depense'],
  ['la fiche ne declare plus son contexte', CU, 'useDeclareLeContexte({ clientId: client.id', 'void ({ clientId: client.id'],
  ['l histoire sans limite', SH, 'PAR_PAGE_DE_L_HISTOIRE', '9999'],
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
      const casse = texte.split(a).join(b);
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
  process.exitCode = muettes === 0 && intacts ? 0 : 1;
}
