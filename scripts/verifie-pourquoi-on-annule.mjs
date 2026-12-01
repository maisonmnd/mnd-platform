import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* POURQUOI ON ANNULE, EPROUVE - 1er decembre 2026 (audit du Trone, B4 ; sur le
   modele de verifie-repasser-en-suggestion).
   `node scripts/verifie-pourquoi-on-annule.mjs` : le banc, dans un processus
   fils (le paquet s'ecrit sous node_modules/.cache et s'efface).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve : `git status`. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-pourquoi-on-annule');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-pourquoi-on-annule.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', external: ['esbuild'],
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' }, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const PUR = 'src/shared/annulations-pur.ts';
const CI = 'src/apps/trone/routes/clients/carnet-intelligent-pur.ts';
const CARNET = 'src/apps/trone/routes/clients/Carnet.tsx';
const FICHE = 'src/apps/trone/routes/clients/_shared.tsx';
const POURQUOI = 'src/apps/trone/routes/clients/pourquoi-annuler.tsx';
const JOURNEE = 'src/apps/trone/routes/finances/LaJournee.tsx';
const VISIO = 'scripts/serveur/visio-salle.ts';
const BILAN = 'src/apps/trone/routes/pilotage/BilanMensuel.tsx';
const BLOC = 'src/apps/trone/routes/pilotage/LesAnnulationsDuMois.tsx';
const PANNES = [
  ['un report lu comme une annulation', PUR, "  if (ecrit(a.aReprogrammerDepuis)) return 'reportee';\n", ''],
  ['elle a annule lu sans motif', PUR, "  if (a.annuleePar === 'cliente') return 'elle';", "  if (a.annuleePar === 'cliente') return 'non-dit';"],
  ['absente proposee pour un rendez-vous a venir', PUR, '&& t <= maintenantMs) out.push', '&& t > 0) out.push'],
  ['l heure du rendez-vous lue en UTC', PUR, '`${jour}T${h}:00+01:00`', '`${jour}T${h}:00Z`'],
  ['absente garde un auteur', PUR, "return { status: 'annulé', annuleeLe, annuleePar: undefined, absente:", "return { status: 'annulé', annuleeLe, annuleePar: 'cliente', absente:"],
  ['retablir garde l absence', PUR, '  return { annuleeLe: undefined, annuleePar: undefined, absente: undefined };', '  return { annuleeLe: undefined, annuleePar: undefined };'],
  ['un taux d acompte invente', PUR, '    acomptePct: entier(r?.acomptePct, 1, 100),', '    acomptePct: entier(r?.acomptePct, 1, 100) ?? 30,'],
  ['toute annulation comptee comme absence', PUR, "a.date.slice(0, 10) <= aujourdhui && estUneAbsence(a))", "a.date.slice(0, 10) <= aujourdhui && a.status === 'annulé')"],
  ['la fenetre ignoree', PUR, 'typeof a.date === \'string\' && a.date >= debut && ', 'typeof a.date === \'string\' && '],
  ['le seuil decale d une absence', PUR, '  if (n < o.reglage.seuil) return null;', '  if (n <= o.reglage.seuil) return null;'],
  ['« pas cette fois » sans effet', PUR, '  if (o.sansCetteFois) {', '  if (false) {'],
  ['le taux remplace celui de la Maison', PUR, 'Math.max(pctDeLaMaison, a.pct)', 'a.pct'],
  ['un report compte dans les taux', PUR, "    if (motif === 'reportee') { reportes += 1; ajoute('reportee', 0); continue; }", "    if (motif === 'reportee') { reportes += 1; ajoute('reportee', 0); }"],
  ['une seance de formule comptee comme perte', PUR, 'const xof = a.couvert ? 0 : Math.max', 'const xof = Math.max'],
  ['le mois en cours non borne', PUR, "&& (!borne || iso.slice(0, 10) <= borne)", ''],
  ['un repris dans le mois oublie', PUR, "if (motif !== 'reportee' && a.reprogrammeDe && dedans(a.reprogrammeDe.date)) { reportes += 1; ajoute('reportee', 0); }", ''],
  ['le motif apres coup invente un instant', PUR, "  return { annuleePar: motif === 'maison' ? 'maison' : 'cliente', absente: undefined };", "  return { annuleeLe: 'x', annuleePar: motif === 'maison' ? 'maison' : 'cliente', absente: undefined } as never;"],
  ['le Carnet ne propose plus de dire le motif', CARNET, "{motifDeLAnnulation(a) === 'non-dit' && (", "{false && ("],
  ['le risque compte les annulations', CI, 'if (histoire.absences >= reglage.seuil)', 'if (histoire.annules >= reglage.seuil)'],
  ['une absence comptee sans la marque', CI, "if (a.absente && a.status === 'annulé' && a.date >= debut", "if (a.status === 'annulé' && a.date >= debut"],
  ['le signal ignore le reglage', CI, 'risqueDAbsence(a, ctx.historiques.get(a.clientId), ctx.absences)', 'risqueDAbsence(a, ctx.historiques.get(a.clientId))'],
  ['le Carnet ne lit plus les absences', CARNET, '    absente: estUneAbsence(a),\n', ''],
  ['le Carnet annule sans motif', CARNET, 'const motif = await demandeLeMotif({ qui, motifs: motifsAuComptoir(a) });', "const motif = 'elle' as const;"],
  ['le Carnet retablit avec la trace', CARNET, "{ ...marquesDuRetablissement(a), ...marquesDeLaRepriseAuTrone(a) }", 'marquesDeLaRepriseAuTrone(a)'],
  ['la fiche n attend plus le motif', FICHE, "if (appt && chosenStatus === 'annulé' && appt.status !== 'annulé' && !motifIci) {", 'if (false) {'],
  ['la fiche ne propose plus l acompte', FICHE, 'const depositXof = Math.min(acompteDuPanier(chosen, discountPct, pctAcompte), totalXof);', 'const depositXof = Math.min(depositForServices(chosen, discountPct), totalXof);'],
  ['l acompte change un rendez-vous deja pose', FICHE, '    if (appt || !clientId) return null;', '    if (!clientId) return null;'],
  ['le bouton de la fiche annule sans motif', FICHE, '    const motif = await demandeLeMotif({\n      qui: prenomIci,', "    const motif = 'maison' as MotifDAnnulation | null; void ({\n      qui: prenomIci,"],
  ['ecrisLeMotif annule un honore', POURQUOI, "(x.id === aussi || (x.status !== 'annulé' && x.status !== 'honoré'))", "(x.id === aussi || x.status !== 'annulé')"],
  ['Echap choisit un motif', POURQUOI, "      e.preventDefault();\n      repond(null);", "      e.preventDefault();\n      repond('elle');"],
  ['La journee : absente muette', JOURNEE, "      ecrisLeMotif([id], 'absente');", "      appointmentsStore.set((prev) => prev.map((x) => (x.id === id ? { ...x, status: 'annulé' } : x)));"],
  ['la visio qu elle annule se tait', VISIO, "{ status: 'annulé', annuleeLe: le, annuleePar: 'cliente' }", "{ status: 'annulé' }"],
  ['le Bilan sans le bloc', BILAN, '      <LesAnnulationsDuMois mois={month} />\n', ''],
  ['le bloc lit l horloge du poste', BLOC, 'const aujourdhui = momentDuSalon().jour;', 'const aujourdhui = new Date().toISOString().slice(0, 10);'],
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
  console.log(`\n${PANNES.length - muettes}/${PANNES.length} pannes criees${intacts ? ', fichiers restaures a l identique' : ', FICHIERS ALTERES'}.`);
  process.exitCode = muettes || !intacts ? 1 : 0;
}
