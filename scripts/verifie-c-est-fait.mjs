import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* « C'EST FAIT » ET « SUPPRIMER », EPROUVES - 2 decembre 2026 (sur le modele
   de verifie-aujourdhui).
   `node scripts/verifie-c-est-fait.mjs` : le banc, dans un processus fils (le
   paquet s'ecrit sous node_modules/.cache et s'efface dans un finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve : `git status` (OneDrive peut
   verrouiller un fichier et lui laisser sa panne). */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-c-est-fait');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-c-est-fait.harnais.ts')],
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

const PUR = 'src/shared/actions-faites-pur.ts';
const DOSSIERS = 'src/shared/dossiers-pur.ts';
const AUJ = 'src/apps/trone/routes/aujourdhui/Aujourdhui.tsx';
const PANNES = [
  ['une ligne changee reste rangee', PUR, 'if (!f || f.sig !== signatureDeLAction(a)) return false;', 'if (!f) return false;'],
  ['une ligne sans naissance rangee pour toujours', PUR, '  if (a.depuis) return true;\n', '  return true;\n'],
  ['une demande se range sans se clore', PUR, "a.sorte !== 'rendez-vous' && a.sorte !== 'demande'", "a.sorte !== 'rendez-vous'"],
  ['C est fait ecrit pour un rendez-vous du jour', PUR, 'if (!a.cle || !seRange(a)) return suivant;', 'if (!a.cle) return suivant;'],
  ['les vieilles marques ne tombent plus', PUR, 'if (Number.isFinite(t) && maintenant - t < GARDE_DES_FAITES_MS) out[cle] = f;', 'out[cle] = f;'],
  ['une demande supprimee fait encore son dossier', DOSSIERS, '    if (d.supprimeeLe) continue;\n', ''],
  ['un dossier ne avant sa consultation s efface et renait', DOSSIERS, ' || /^dem-(cons|visio)-/.test(id);', ';'],
  ['les lecteurs d avant voient la supprimee', DOSSIERS, '    ...(d.archiveeLe ? {} : { archiveeLe: le }),\n', ''],
  ['la liste commune garde les faites', 'src/apps/trone/prochaine-action/useActions.ts', ', prisesDesBoites), faites, maintenant);', ', prisesDesBoites), {}, maintenant);'],
  /* 3 décembre 2026 (deux colonnes) : le bouton de la ligne est discret ; le plein est celui de la priorité. */
  ['Aujourd hui remet Je m en occupe a la place du geste', AUJ,
    '<button type="button" className="tra-auj__btn" onClick={() => fais(a)}>{a.geste.libelle}</button>',
    '{libre && moi ? <button type="button" onClick={() => prendsLAction(a, moi)}>Je m’en occupe</button> : <button type="button" className="tra-auj__btn" onClick={() => fais(a)}>{a.geste.libelle}</button>}'],  ['une demande close autrement que tout est fait', AUJ, "closLeDossier(d, 'fait', ctx);", "closLeDossier(d, 'autre', ctx);"],
  ['Demandes perd Supprimer sur la ligne', 'src/apps/trone/routes/clients/Demandes.tsx', ' data-tdm="supprimer" onClick={() => void supprime(d)}', ' onClick={() => navigate(VERS.demande(d.id))}'],
  ['supprimer efface tout, meme ce qui renaitrait', 'src/apps/trone/prochaine-action/gestes-du-dossier.ts', 'if (seSupprimeEnMarquant(d.id, ligne)) {', 'if (false) {'],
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
  process.exitCode = muettes === 0 && intacts ? 0 : 1;
}
