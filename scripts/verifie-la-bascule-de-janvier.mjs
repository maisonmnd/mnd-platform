import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LA BASCULE DU 1er JANVIER 2027, ANNULÉE ET ÉPROUVÉE — 30 décembre 2026.
   `node scripts/verifie-la-bascule-de-janvier.mjs` : le banc, dans un processus fils
   (le dossier temporaire s'efface dans un finally).
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune.
   Rien ne bascule, et ce qu'un poste resté sur l'ancienne version poserait se
   défait : la carte, les formules, les masques. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

function lanceLeBanc() {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-bascule-de-janvier-'));
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    return build({
      entryPoints: [path.join(racine, 'scripts/verifie-la-bascule-de-janvier.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      /* Le moteur des prix tire des magasins : un stockage et un navigateur
         d'opérette, et pas de serveur (même banc que verifie-prix). */
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: { js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };` },
    }).then(() => spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' }))
      .finally(() => rmSync(dossier, { recursive: true, force: true }));
  } catch (e) {
    rmSync(dossier, { recursive: true, force: true });
    throw e;
  }
}
const PANNES = [
  /* L'annulation */
  ['janvier bascule encore', 'src/shared/nouvelle-grille-pur.ts', "export const phaseDeLaGrille = (_jour?: string): Temps => 'maintenant';", "export const phaseDeLaGrille = (_jour?: string): Temps => ((_jour ?? '') >= '2027-01-01' ? 'janvier' : 'maintenant');"],
  ['on defait sans preuve', 'src/shared/nouvelle-grille-pur.ts', '  if (!carteDeJanvierPosee(services)) return null;\n', ''],
  ['on defait un geste de la Maison', 'src/shared/nouvelle-grille-pur.ts', "r.id !== f.id || !deja(f, r.pose)) continue;", "r.id !== f.id) continue;"],
  ['l archive garde sa date', 'src/shared/nouvelle-grille-pur.ts', '      if (r.pose.archived === true) delete f.archivedLe;\n', ''],
  ['les fiches nees restent en vente', 'src/shared/nouvelle-grille-pur.ts', 'return { ...f, archived: true, archivedLe: jour };', 'return { ...f };'],
  ['la Cure VIVIVO reste montree', 'src/shared/nouvelle-grille-pur.ts', 'const ids = [...MASQUEES_JUSQUEN_JANVIER, ...DEMASQUEES_EN_JANVIER];', 'const ids = [...MASQUEES_JUSQUEN_JANVIER];'],
  ['une formule fermee a la main se rouvre', 'src/shared/bascule-de-janvier-pur.ts', '    if (p.fermeeParLaBascule !== true) return p;', '    if (p.fermee !== true) return p;'],
  ['la formule rouverte garde sa marque', 'src/shared/bascule-de-janvier-pur.ts', 'delete q.fermeeParLaBascule;', ''],
  /* Le renouvellement */
  ['le renouvellement se reprend sans fin', 'src/shared/bascule-de-janvier-pur.ts', '  return avant && !apres;', '  return avant;'],
  ['une formule fermee a la main se reprend', 'src/shared/bascule-de-janvier-pur.ts', "plan.fermee !== true || plan.fermeeParLaBascule !== true", "plan.fermee !== true"],
  ['le debut ignore le jour de la vente', 'src/shared/bascule-de-janvier-pur.ts', "(s.startIso ?? s.sinceIso ?? '')", "(s.startIso ?? '')"],
  ['une reprise recopie le prix de la bascule', 'src/shared/reprise-nue.ts', "  'prixFigeParLaBascule',\n", ''],
  /* Les prix tenus */
  ['les prix tenus durent toujours', 'src/shared/bascule-de-janvier-pur.ts', "t && jour.slice(0, 10) <= t.jusquau && ", "t && "],
  ['le prix tenu ecrase le prix ferme', 'src/shared/bascule-de-janvier-pur.ts', '{ ...actifs, ...(prixFixes ?? {}) }', '{ ...(prixFixes ?? {}), ...actifs }'],
  ['pricingOf ignore les prix tenus', 'src/shared/pricing.ts', '  prixFixes: avecLesPrixTenus(client?.prixFixes, client?.prixTenus, jour ?? jourLocal()),', '  prixFixes: client?.prixFixes,'],
  ['le tarif de la tete lit aujourd hui', 'src/apps/trone/routes/clients/_shared.tsx', 'pricingOf(ctx.client, ctx.bands, ctx.sets, ctx.cats, appt.date?.slice(0, 10))', 'pricingOf(ctx.client, ctx.bands, ctx.sets, ctx.cats)'],
  /* La creation par tranches */
  ['les tranches s ignorent', 'src/shared/pricing.ts', '? Math.max(locksAuTarif(sv, p.lockCount, p.longueur as LongueurId, tarifLong), plancherLong ?? 0)', '? Math.max(p.lockCount * tarifLong, plancherLong ?? 0)'],
  ['le seuil compte au tarif fin', 'src/shared/pricing.ts', '|| locks <= fin.seuil) return locks * tarif;', '|| locks < fin.seuil) return locks * tarif;\n  if (locks === fin.seuil) return locks * tarifFin;'],
  ['le tarif fin pour tous les locks', 'src/shared/pricing.ts', '  return fin.seuil * tarif + (locks - fin.seuil) * tarifFin;', '  return locks * tarifFin;'],
  ['le des du Mini depasse son premier lock', 'src/shared/nouvelle-grille-pur.ts', "prixParLongueur: { court: 170000, 'mi-long': 200000, long: 230000 }", "prixParLongueur: { court: 175000, 'mi-long': 200000, long: 230000 }"],
  ['le plancher du Jumbo baisse', 'src/shared/nouvelle-grille-pur.ts', "auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 80000, 'mi-long': 100000, long: 120000 } },", "auDelaDesLocks: AU_DELA_DE_250, prixParLongueur: { court: 80000, 'mi-long': 100000, long: 100000 } },"],
  ['le tarif de base reste celui d avant', 'src/shared/nouvelle-grille-pur.ts', "export const TARIF_DE_BASE = { court: 1150, 'mi-long': 1350, long: 1550 };", "export const TARIF_DE_BASE = { court: 1100, 'mi-long': 1350, long: 1550 };"],
  ['la Nano ne bascule pas', 'src/shared/nouvelle-grille-pur.ts', "SV('sv-atl-i-nan', { tarifLockParLongueur: TARIF_D_AVANT_FIN,", "SV('sv-atl-i-nan', { tarifLockParLongueur: undefined,"],
  /* Le lanceur et les ecrans */
  ['la marque de l ancien ne se pose pas', 'src/apps/trone/shell/bascule-annulee.ts', "const MARQUE_DE_L_ANCIEN = 'mnd_bascule_de_janvier_2027_v1';", "const MARQUE_DE_L_ANCIEN = 'mnd_bascule_annulee';"],
  ['sans session on ecrit', 'src/apps/trone/shell/bascule-annulee.ts', '      if (!(await sb.auth.getSession()).data.session) return;\n', ''],
  ['les formules non attendues', 'src/apps/trone/shell/bascule-annulee.ts', 'catalog_services: false, plans: false', 'catalog_services: false'],
  ['la vitrine non relue', 'src/apps/trone/shell/bascule-annulee.ts', ".eq('key', 'mnd_vitrine_config')", ".eq('key', 'autre')"],
  ['le Trone ne lance pas l annulation', 'src/apps/trone/main.tsx', '\nannuleLaBasculeDeJanvier();\n', '\n'],
  ['la vente oublie le renouvellement', 'src/apps/trone/routes/equipe/Abonnements.tsx', '|| peutReprendreSonAncienne(p, subForm.clientId, subs)).map(', ').map('],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (!prouve) {
  const r = await lanceLeBanc();
  process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
  process.exitCode = r.status ?? 1;
} else {
  const propre = await lanceLeBanc();
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout); process.exit(1); }
  const fichiers = [...new Set(PANNES.map((p) => p[1]))];
  const avant = Object.fromEntries(fichiers.map((f) => [f, md5(f)]));
  let muettes = 0;
  for (const [nom, fichier, a, b] of PANNES) {
    const p = path.join(racine, fichier);
    const brut = readFileSync(p, 'utf8');
    try {
      const s = brut.replace(/\r\n/g, '\n');
      if (s.split(a).length !== 2) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const faute = s.replace(a, b);
      writeFileSync(p, brut.includes('\r\n') ? faute.replace(/\n/g, '\r\n') : faute);
      const r = await lanceLeBanc();
      const crie = r.status !== 0 && /ECHEC/.test(r.stdout || '');
      console.log(`${crie ? 'CRIE ' : 'MUET '} ${nom}`);
      if (!crie) muettes++;
    } finally {
      writeFileSync(p, brut);
    }
  }
  const apres = Object.fromEntries(fichiers.map((f) => [f, md5(f)]));
  const identiques = fichiers.every((f) => avant[f] === apres[f]);
  console.log(identiques ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier differe apres la preuve.');
  console.log(muettes === 0 && identiques ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exitCode = muettes === 0 && identiques ? 0 : 1;
}
