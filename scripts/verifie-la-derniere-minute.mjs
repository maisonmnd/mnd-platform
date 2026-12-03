import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LA DERNIERE MINUTE, EPROUVEE (3 decembre 2026).
   `node scripts/verifie-la-derniere-minute.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const AG = 'src/shared/agenda-pur.ts';
const AR = 'src/shared/a-reprogrammer-pur.ts';
const OP = 'src/shared/opale-pur.ts';
const WA = 'supabase/functions/whatsapp-automate/index.ts';
const SQL = 'supabase/migrations/0283_la_derniere_minute.sql';

const PANNES = [
  { nom: 'le seuil revient a 300 ou plus', fichier: AG,
    r: [['return Number.isFinite(n) && n > SEUIL_TETE_LOURDE;', 'return Number.isFinite(n) && n >= SEUIL_TETE_LOURDE;']] },
  { nom: 'plus aucune grace apres la fermeture', fichier: AG,
    r: [["return iso === aujourdhui || iso.slice(5, 7) === '12' ? DEPASSEMENT_FERMETURE_MIN : 0;", 'return 0;']] },
  { nom: 'la grille des heures ignore la grace', fichier: AG,
    r: [['if (m + o.durationMin > finAuPlus) break;', 'if (m + o.durationMin > o.opening.closeMin) break;']] },
  { nom: 'plus de « venez des »', fichier: AR,
    r: [["if (maitres.length > 0) return { genre: 'des-que-libre', heure: h, arrivee: heure, maitres: [...maitres] };", '']] },
  { nom: 'les voisines seulement apres la sienne', fichier: AR,
    r: [['const voisines = [...apres.filter((m) => m - m0 > ARRIVEE_AVANT_MIN), ...avant]', 'const voisines = [...apres.filter((m) => m - m0 > ARRIVEE_AVANT_MIN)]']] },
  { nom: 'les voisines au pas de m0 (17 h 55 ne trouve plus 18 h)', fichier: AR,
    r: [['for (let m = Math.floor(m0 / PAS_DES_VOISINES_MIN) * PAS_DES_VOISINES_MIN + PAS_DES_VOISINES_MIN;', 'for (let m = m0 + PAS_DES_VOISINES_MIN;']] },
  { nom: 'la raison sans la derniere heure possible', fichier: AR,
    r: [['${dite ? ` : la dernière heure possible ce jour-là est ${dite}` : \'\'}', '']] },
  { nom: 'le jour meme a une heure d avance', fichier: OP,
    r: [['export const JOUR_MEME_DELAI_MIN = 30;', 'export const JOUR_MEME_DELAI_MIN = 60;']] },
  { nom: 'la main passee le jour meme attend dix minutes', fichier: OP,
    r: [['(o.jourMeme ? MAIN_NON_PRISE_JOUR_MEME_MS : MAIN_NON_PRISE_MS)', 'MAIN_NON_PRISE_MS']] },
  { nom: 'le jour touche s oublie au tour suivant', fichier: OP,
    r: [['const derniereMinuteLe = o.derniereMinute ?? ancienne.derniereMinuteLe;', 'const derniereMinuteLe = o.derniereMinute;']] },
  { nom: 'la consigne laisse passer la main le jour meme', fichier: OP,
    r: [[' Une demande pour le jour même ne passe JAMAIS la main : même quand rien ne tient ce jour-là, tu proposes les places les plus proches, et l’outil prévient l’équipe.', '']] },
  { nom: 'la fonction libere avant de juger (la place d avant n est plus rendue)', fichier: WA,
    r: [['          const retour = await reprendsDOpale(r, dAvant, null);\n          dis(\'derniere minute · place prise entre-temps\', { rendue: retour.ok });', '          const retour = { ok: false };']] },
  { nom: 'la fonction passe la main le jour meme', fichier: WA,
    r: [["if (derniereMinute && motif === 'question') {", 'if (false) {']] },
  { nom: 'le cron ne reprend plus la main', fichier: WA,
    r: [['if (!filLu || !laMainNEstPasPrise({ mainPasseeLe: passeeLe, fil: filLu, maintenantMs: ms, jourMeme: true })) continue;', 'continue;']] },
  { nom: 'les places du jour a l heure', fichier: WA,
    r: [['pasMin: PAS_DU_JOUR_MEME_MIN, depassementMin: depassementDeLaFermeture(iso, iso),', 'depassementMin: depassementDeLaFermeture(iso, iso),']] },
  { nom: 'la base garde 150', fichier: SQL,
    r: [['then btrim(p)::numeric > 300 else false end', 'then btrim(p)::numeric >= 150 else false end']] },
  { nom: 'le verrou garde vingt-cinq minutes a la reprise', fichier: SQL,
    r: [["+ extract(minute from now() at time zone 'Africa/Porto-Novo'))::int + 15) then", "+ extract(minute from now() at time zone 'Africa/Porto-Novo'))::int + 25) then"]] },
  { nom: 'le cron reste au quart d heure', fichier: SQL,
    r: [["cron.schedule('opale-relances', '*/5 7-19 * * *',", "cron.schedule('opale-relances', '*/15 7-19 * * *',"]] },
];

const lisLF = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
const applique = (panne) => {
  let t = lisLF(panne.fichier);
  for (const [avant, apres] of panne.r) {
    if (!t.includes(avant)) throw new Error(`panne introuvable : ${panne.nom} (${avant.slice(0, 60)})`);
    t = t.replace(avant, () => apres);
  }
  return t;
};

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-derniere-minute-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    const texte = panne ? applique(panne) : null;
    const cible = panne ? path.normalize(path.join(racine, panne.fichier)) : null;
    const greffon = {
      name: 'panne',
      setup(b) {
        if (!panne) return;
        b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
          if (path.normalize(args.path) !== cible) return undefined;
          return { contents: texte, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
        });
      },
    };
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-la-derniere-minute.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.DM_PANNE_FICHIER;
    delete env.DM_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.DM_PANNE_FICHIER = panne.fichier;
      env.DM_PANNE_COPIE = copie;
    }
    return spawnSync(process.execPath, [sortie], { cwd: racine, env, encoding: 'utf8' });
  } finally {
    setTimeout(() => rmSync(dossier, { recursive: true, force: true }), 0);
  }
};

const prouve = process.argv.includes('--prouve');
const net = await lance(null);
process.stdout.write(net.stdout);
if (net.status !== 0) { process.stderr.write(net.stderr); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    const r = await lance(p);
    const epreuve = (r.stdout ?? '').split('\n').find((l) => l.startsWith('ECHEC'));
    const crie = r.status !== 0 && !!epreuve;
    if (!crie) muettes++;
    console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${p.nom}${epreuve ? `  (${epreuve.slice(6).split(' -> ')[0].trim()})` : r.status !== 0 ? '  (le harnais tombe)' : ''}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
