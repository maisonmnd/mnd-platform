import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* QUE L'EQUIPE VOIE SES TACHES ET SA PROGRESSION, EPROUVE - 3 decembre 2026
   (audit du Trone B15, sur le modele de verifie-c-est-fait).
   `node scripts/verifie-l-equipe-voit-son-mois.mjs` : le banc, dans un
   processus fils (le paquet s'ecrit dans un dossier temporaire du systeme et
   s'efface dans un finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve : `git status` (OneDrive peut
   verrouiller un fichier et lui laisser sa panne). */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-l-equipe-voit-son-mois-'));
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-equipe-voit-son-mois.harnais.ts')],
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

const PUR = 'src/shared/l-equipe-voit-son-mois-pur.ts';
const PRIMES = 'src/shared/primes-de-seuil-pur.ts';
const COMP = 'src/apps/trone/routes/equipe/LEquipeVoitSonMois.tsx';
const MON_MOIS = 'src/apps/trone/routes/equipe/MonMois.tsx';
const PERSONNEL = 'src/apps/trone/routes/equipe/Personnel.tsx';
const MES_TACHES = 'src/apps/trone/routes/equipe/MesTaches.tsx';
const PANNES = [
  /* La regle des taches */
  ['le retard ne passe plus en tete', PUR, 'const RANG_DE_L_ETAT: Record<EtatDeLaTache, number> = { retard: 0, jour: 1,', 'const RANG_DE_L_ETAT: Record<EtatDeLaTache, number> = { retard: 2, jour: 1,'],
  ['les taches ignorent les droits du Fil', PUR, '!!t.demandePour && o.visible(t)', '!!t.demandePour'],
  ['la facture s ouvre a qui n ouvre pas les factures', PUR, "if (p?.kind === 'facture') return peut('/factures') ?", "if (p?.kind === 'facture') return true ?"],
  ['C est fait oublie qui l a fait', PUR, '({ ...t, faitAt: le, faitPar: par })', '({ ...t, faitAt: le })'],
  /* L'objectif */
  ['0 pose pour l equipe ne tait plus rien', PUR, "return Number.isFinite(v) && v > 0 ? { xof: Math.round(v), source: 'equipe' } : null;", "if (Number.isFinite(v) && v > 0) return { xof: Math.round(v), source: 'equipe' };"],
  ['la jauge arrondit 99,6 a 100', PUR, 'pct: Math.floor(ratio * 100),', 'pct: Math.round(ratio * 100),'],
  ['un jour ferme compte comme ouvert', PUR, 'if (!o || o.closed) continue;', 'if (!o) continue;'],
  /* La prime */
  ['un geste partage compte entier', PRIMES, 'v.gestes += 1 / mains.length;', 'v.gestes += 1;'],
  ['le maitre assigne ne reprend plus un rendez-vous sans mains', PRIMES, ': o.equipe.filter((x) => sameName(x.name, a.master)).map((x) => x.id);', ': [];'],
  ['une famille oublie ce qui est range sous elle', PRIMES, 'const famille = sousArbre ?? new Set([regle.cible.id]);', 'const famille = new Set([regle.cible.id]);'],
  ['la prime retient le plus bas palier', PRIMES, '[...regle.paliers].sort((a, b) => b.seuil - a.seuil)', '[...regle.paliers].sort((a, b) => a.seuil - b.seuil)'],
  /* Le cablage */
  ['Personnel & paie recompte a sa facon', PERSONNEL, 'const production = useMemo(() => productionDuMois(appts, {', 'const production = useMemo(() => productionDuMois([...appts], {'],
  ['les taches ne sont plus en tete de Mon mois', MON_MOIS, '      <MesTachesEnTete />\n', ''],
  ['un bloc d avant disparait', MON_MOIS, '      <MesPourboiresEnDirect moi={moi} />\n', ''],
  ['Mon mois tutoie de nouveau', MON_MOIS, 'le pointage vérifie que vous êtes au salon', 'le pointage vérifie que tu es au salon'],
  ['la progression lit la fiche d une autre', COMP, 'const maFiche = production.get(moi.id);', 'const maFiche = [...production.values()][0];'],
  ['l encaisse n est plus celui du tableau de bord', COMP, '}, mk, { cut: aujourdhui })', '}, mk, {})'],
  ['l equipe lit les francs', COMP, 'fmt: voitLesFrancs ? fmt : undefined', 'fmt'],
  ['l equipe voit un bloc vide sans objectif', COMP, '  if (!objectif && !direction) return null;\n', ''],
  ['Annuler ne dure plus dix secondes', COMP, 'window.setTimeout(() => setRangee(null), 10_000)', 'window.setTimeout(() => setRangee(null), 1_000)'],
  ['Mes taches garde une demande dont la facture est soldee', MES_TACHES, 'ouverte: (m) => demandeOuverte(m, invoices),', 'ouverte: () => true,'],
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
