import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA PIECE PREPAREE, EPROUVEE — 16 decembre 2026.
   `node scripts/verifie-la-piece-preparee.mjs`

   Le banc (`verifie-la-piece-preparee.harnais.ts`) tourne dans un PROCESSUS
   FILS ; son dossier temporaire s'efface dans un `finally`. Le chemin du
   serveur, rejoue contre une base simulee, est dans verifie-terminer-et-regler
   (section PP).

   `--prouve` remet chaque faute UNE A UNE et exige que le banc crie, sur le
   bon constat (« ECHEC #<n> »). LA FAUTE NE S'ECRIT JAMAIS DANS LE DEPOT :
   elle est servie a esbuild au chargement du fichier, et au banc quand il lit
   une source ; l'empreinte md5 de chaque fichier est comparee avant et apres. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/piece-preparee-pur.ts';
const TRO = 'src/apps/trone/shell/piece-preparee.ts';
const HOOK = 'src/apps/trone/shell/useLaFinDuRituel.ts';
const ACT = 'src/apps/trone/routes/clients/actions.tsx';
const TER = 'supabase/functions/terminer-et-regler/index.ts';

/* Deux gardes doubles ne sont pas des fautes : `prixAFiger` lit le prix sur la
   vue d'avant, et la copie au prix figé le relit ; « rien à régler » se juge
   deux fois (le dû, puis une pièce née soldée). Retirer l'une ne change rien. */
const FAUTES = [
  { n: 'A1', fichier: PUR, avant: "const cles = Object.keys(o).filter((k) => o[k] !== undefined && typeof o[k] !== 'function').sort();", apres: "const cles = Object.keys(o).filter((k) => typeof o[k] !== 'function');" },
  { n: 'A4', fichier: PUR, avant: "export const CHAMPS_DE_LA_DECLARATION: readonly string[] = ['termineParElle', 'lienDeReglement', 'lienDuFoyer'];", apres: "export const CHAMPS_DE_LA_DECLARATION: readonly string[] = ['termineParElle'];" },
  { n: 'A5', fichier: PUR, avant: "const lus = champs === '*' ? Object.keys(o ?? {}).filter((k) => (o ?? {})[k] !== undefined) : [...champs];", apres: "const lus = champs === '*' ? [] : [...champs];" },
  { n: 'A6', fichier: PUR, avant: "export const CHAMPS_DE_LA_FICHE_TOUJOURS: readonly string[] = ['archived', 'branchId', 'familyId'];", apres: "export const CHAMPS_DE_LA_FICHE_TOUJOURS: readonly string[] = [];" },
  { n: 'B3', fichier: PUR, avant: "if (marque && typeof marque.pieceLe === 'string' && marque.pieceLe) return { ok: false, raison: 'reservee' };", apres: '' },
  { n: 'B3', fichier: PUR, avant: "if (nommeDejaUnePiece(rdv)) return { ok: false, raison: 'deja-une-piece' };", apres: '' },
  { n: 'B3', fichier: PUR, avant: "if (rdv.status !== 'confirmé') return { ok: false, raison: 'statut' };", apres: '' },
  { n: 'B3', fichier: PUR, avant: "if (!o.fiche || String(rdv.clientId ?? '') !== n.fiche.id\n      || ", apres: 'if (' },
  { n: 'B2', fichier: PUR, avant: "depositCreditXof: (Number(facture.depositCreditXof) || 0) + dejaXof }", apres: 'depositCreditXof: Number(facture.depositCreditXof) || 0 }' },
  { n: 'B5', fichier: PUR, avant: "|| facture.kind !== 'facture' || facture.status !== 'envoyée' ||", apres: '||' },
  { n: 'C2', fichier: PUR, avant: 'let k = max + 1;', apres: 'let k = max;' },
  { n: 'D1', fichier: PUR, avant: "    has(cible, cle) {\n      if (typeof cle === 'string') lus.add(cle);", apres: '    has(cible, cle) {' },
  { n: 'D2', fichier: PUR, avant: '    ownKeys(cible) {\n      tout = true;', apres: '    ownKeys(cible) {' },
  { n: 'E5', fichier: TRO, avant: "const champsRdv: ChampsLus = avant === '*' || apres === '*' ? '*' : [...new Set([...avant, ...apres])].sort();", apres: "const champsRdv: ChampsLus = avant === '*' ? '*' : [...avant];" },
  { n: 'E1', fichier: TRO, avant: 'const deja = versementsDejaRecus({', apres: 'const deja = [] as typeof dejaVide; const dejaVide = versementsDejaRecus({' },
  { n: 'F1', fichier: HOOK, avant: 'if (avant === signature) continue;', apres: '' },
  { n: 'F2', fichier: HOOK, avant: "if (a.status === 'confirmé' && !a.termineParElle && !aDejaSaPiece(a, invoices)) {", apres: "if (a.status === 'confirmé') {" },
  { n: 'F3', fichier: ACT, avant: 'const inv = nouvelleFacture(factureNeuveDuRituel(appt, byId, branchId, prixPlein, gesteOf));', apres: 'const inv = nouvelleFacture({ ...factureNeuveDuRituel(appt, byId, branchId, prixPlein, gesteOf) });' },
  { n: 'F5', fichier: TER, avant: 'enTacheDeFond(previensLePersonnel(notificationDeLaFin(', apres: 'await (previensLePersonnel(notificationDeLaFin(' },
  { n: 'F6', fichier: TER, avant: "if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);", apres: '' },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, location: { href: '', hash: '' }, setTimeout: () => 0 };
globalThis.document = { body: { dataset: {}, appendChild() {} }, addEventListener() {}, createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [] };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function banc(faute) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-piece-preparee-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-la-piece-preparee.harnais.ts')],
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
