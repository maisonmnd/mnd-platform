import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA MARGE RÉELLE DE CHAQUE PRESTATION, ÉPROUVÉE —
   `node scripts/verifie-la-marge-reelle.mjs [--prouve]`.

   2 décembre 2026, l'audit du Trône (B9), validé par Yéman : « La marge par
   prestation dans le Juste Prix et dans la Synthèse, avec les frais réels de
   chaque moyen de paiement. À faire compte les recettes qui manquent
   encore. »

   Le harnais (`verifie-la-marge-reelle.harnais.ts`) juge la règle pure
   (shared/marge-reelle-pur), la vraie couche de données (`coutMatiereXof`,
   `splitByWeights`, le « Gagné » de la porte unique A10) et le câblage du
   Juste Prix, de la Synthèse, d'À faire et de Stock & Achats.

   `--prouve` pose chaque panne EN MÉMOIRE (jamais dans le dépôt : les
   textes et le bundle du harnais la portent) et montre que le banc crie à
   chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'marge-reelle-'));

const PUR = 'src/shared/marge-reelle-pur.ts';
const UI = 'src/apps/trone/routes/finances/LaMargeReelle.tsx';
const JP = 'src/apps/trone/routes/finances/JustePrix.tsx';
const SY = 'src/apps/trone/routes/finances/Synthese.tsx';
const AF = 'src/apps/trone/routes/pilotage/AFaire.tsx';
const HR = 'src/apps/trone/routes/vente/HomeRituals.tsx';
const ST = 'src/shared/settings.ts';

const TEXTES = [PUR, UI, JP, SY, AF, HR, ST];

/* LES PANNES : l'erreur qu'on ferait, une à une. */
const PANNES = [
  { nom: 'une prestation sans recette compte zero de produits', fichier: PUR, avant: "    const produitsXof = recette === 'posee' ? Math.round(o.coutDe(p.id)) : null;", apres: '    const produitsXof = Math.round(o.coutDe(p.id));' },
  { nom: 'un produit sans prix d achat passe pour une recette complete', fichier: PUR, avant: '    const complet = (prix.get(c.produitId) ?? 0) > 0;', apres: '    const complet = true;' },
  { nom: 'le mois donne une marge sans recette complete', fichier: PUR, avant: "    const produitsXof = recette === 'posee' ? x.produitsXof : null;", apres: '    const produitsXof = x.produitsXof;' },
  { nom: 'la Maison paie tout ce que MTN retient', fichier: PUR, avant: "(tauxDe(r?.frais, 'mtnRetenuPct') - tauxDe(r?.frais, 'mtnAjoutePct'))", apres: "(tauxDe(r?.frais, 'mtnRetenuPct'))" },
  { nom: 'un frais invente par defaut', fichier: PUR, avant: '  return tauxLu(r?.fraisALaChargeDeLaMaison?.[m]) ?? 0;', apres: '  return tauxLu(r?.fraisALaChargeDeLaMaison?.[m]) ?? 1.2;' },
  { nom: 'les especes coutent comme un autre moyen', fichier: PUR, avant: "  if (m === 'especes') return 0;\n", apres: '' },
  { nom: 'un avoir pese comme de l argent', fichier: PUR, avant: "  if (f === 'avoir') return null;", apres: "  if (f === 'avoir') return 'autres';" },
  { nom: 'le MoMoPay se confond avec un transfert', fichier: PUR, avant: "  if (/momo ?pay/.test(plat(methode)) || /momo ?pay/.test(plat(caisse))) return 'momopay';\n", apres: '' },
  { nom: 'Payer par MTN se confond avec un transfert', fichier: PUR, avant: "  if (plat(methode) === plat(CAISSE_MTN_COLLECTION) || (caisse === CAISSE_MTN_COLLECTION && (f === 'momo' || f === 'autre'))) return 'mtn';\n", apres: '' },
  { nom: 'le melange oublie sa fenetre', fichier: PUR, avant: '  for (const l of lignesEncaissees(d, du, au)) {', apres: "  for (const l of lignesEncaissees(d, '0000-01-01', au)) {" },
  { nom: 'le rituel sans piece perd son moyen', fichier: PUR, avant: "      if (somme <= 0) { inconnuXof += l.montant; continue; }", apres: '      if (somme >= 0) { inconnuXof += l.montant; continue; }' },
  { nom: 'la fenetre ne fait plus 90 jours', fichier: PUR, avant: 'export const JOURS_DU_MELANGE = 90;', apres: 'export const JOURS_DU_MELANGE = 30;' },
  { nom: 'les frais se calculent faux', fichier: PUR, avant: '  (xof > 0 && tauxPct > 0 ? Math.round((xof * tauxPct) / 100) : 0);', apres: '  (xof > 0 && tauxPct > 0 ? Math.round((xof * tauxPct) / 1000) : 0);' },
  { nom: 'le Gagne du mois se recalcule hors de la porte unique', fichier: PUR, avant: '    const h = honoresDuMois([a], o.mois, o.jusquAu, o.netDe);', apres: "    const h = { nombre: a.status === 'honoré' && a.date.slice(0, 7) === o.mois ? 1 : 0, xof: o.netDe(a) };" },
  { nom: 'la seance de formule ne consomme plus ses produits', fichier: PUR, avant: '    if (h.nombre === 0) continue;', apres: '    if (h.nombre === 0 || h.xof === 0) continue;' },
  { nom: 'la marge du mois melange les branches', fichier: PUR, avant: '    if (a.branchId !== o.branchId) continue;\n    const h', apres: '    const h' },
  { nom: 'A faire compte les prix a saisir comme des recettes a poser', fichier: PUR, avant: ".filter((p) => etatDe(o.etats, p.id) === 'a-poser')", apres: ".filter((p) => etatDe(o.etats, p.id) !== 'posee')" },
  { nom: 'A faire compte les prestations jamais faites', fichier: PUR, avant: 'seMesure(p) && (o.fois.get(p.id) ?? 0) > 0', apres: 'seMesure(p)' },
  { nom: 'un forfait se mesure comme un geste', fichier: PUR, avant: '  !p.archived && !(p.includes?.length) && (Number(p.priceXof) || 0) > 0;', apres: '  !p.archived && (Number(p.priceXof) || 0) > 0;' },
  { nom: 'les lignes sans recette passent devant', fichier: PUR, avant: '    if ((a.margeXof === null) !== (b.margeXof === null)) return a.margeXof === null ? 1 : -1;', apres: '    if ((a.margeXof === null) !== (b.margeXof === null)) return a.margeXof === null ? -1 : 1;' },
  { nom: 'une perte laisse un reste dans la barre', fichier: PUR, avant: 'reste: cout > p ? 0 : Math.max(0, 1 - produits - frais)', apres: 'reste: Math.max(0.1, 1 - produits - frais)' },
  { nom: 'le Juste Prix perd la marge', fichier: JP, avant: '      <LaMargeAuJustePrix />\n\n      {/* APERÇU PAR CLIENTE */}', apres: '      {/* APERÇU PAR CLIENTE */}' },
  { nom: 'la Synthese perd la marge du mois', fichier: SY, avant: '      <LaMargeDuMois month={month} monthName={monthName} />\n', apres: '' },
  { nom: 'la marge du mois s ouvre a tous', fichier: UI, avant: '  if (!estDirection) return null;\n\n  const vues = toutes ? r.lignes', apres: '\n  const vues = toutes ? r.lignes' },
  { nom: 'A faire perd le geste des recettes', fichier: AF, avant: '        <GesteDesRecettes />\n', apres: '' },
  { nom: 'Stock & Achats ne s ouvre plus sur Les soins', fichier: HR, avant: "  useEffect(() => { if (params.get('onglet') === 'soins') setOnglet('soins'); }, [params]);\n", apres: '' },
  { nom: 'le cout d une recette lit toutes les branches', fichier: UI, avant: 'coutMatiereXof(serviceId, consommations, fiches, branch.id, locks)', apres: 'coutMatiereXof(serviceId, consommations, fiches, undefined, locks)' },
  { nom: 'la marge du mois oublie la tete de la cliente', fichier: UI, avant: '      coutDe: (id, a) => m.coutDe(id, locksDe.get(a.clientId)),', apres: '      coutDe: (id) => m.coutDe(id),' },
  { nom: 'le Gagne du mois lit le catalogue au lieu du net', fichier: UI, avant: '      netDe: (a) => apptNetXof(a, m.byId),', apres: '      netDe: (a) => a.serviceIds.reduce((s, id) => s + (m.byId.get(id)?.priceXof ?? 0), 0),' },
  { nom: 'une ligne sans recette affiche zero', fichier: UI, avant: '{l.produitsXof === null ? <Manque etat={l.recette} /> : f(l.produitsXof)}', apres: '{f(l.produitsXof ?? 0)}' },
  { nom: 'le jour vient du poste', fichier: UI, avant: '  const aujourdhui = momentDuSalon().jour;', apres: '  const aujourdhui = new Date().toISOString().slice(0, 10);' },
  { nom: 'le reglage se pose sans etre la direction', fichier: UI, avant: "    if (!estDirection) { toast('Ce réglage appartient à la direction.'); return; }\n", apres: '' },
  { nom: 'le reglage n est plus garde', fichier: ST, avant: '  fraisALaChargeDeLaMaison?: FraisALaChargeDeLaMaison;\n', apres: '' },
];

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' }, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function seance(panne, k) {
  let posee = !panne;
  const lit = (f) => {
    let t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
    if (panne && panne.fichier === f) {
      if (!t.includes(panne.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${f}`);
      t = t.split(panne.avant).join(panne.apres);
      posee = true;
    }
    return t;
  };
  const env = { ...process.env };
  const textes = path.join(travail, `textes-${k}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lit(f)]))));
  env.MARGE_TEXTES = textes;
  const bundle = path.join(travail, `harnais-${k}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-marge-reelle.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: { js: BANNIERE },
    plugins: [{
      name: 'panne-en-memoire',
      setup(b) {
        if (!panne || !/\.tsx?$/.test(panne.fichier)) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          if (path.relative(racine, a.path).split(path.sep).join('/') !== panne.fichier) return undefined;
          return { contents: lit(panne.fichier), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
        });
      },
    }],
  });
  if (!posee) throw new Error(`panne « ${panne.nom} » : rien n'a été posé`);
  try {
    const sortie = execFileSync(process.execPath, [bundle], { env, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
    if (!ligne) return { ko: 1, sortie };
    const r = JSON.parse(ligne.slice(9));
    return { ko: r.ko, n: r.n, sortie };
  } catch (e) {
    return { ko: 1, sortie: `${e?.stdout ?? ''}\n${e?.stderr ?? ''}\n${e?.message ?? e}`, tombe: true };
  }
}

let code = 0;
try {
  if (!prouve) {
    const r = await seance(null, 0);
    process.stdout.write(r.sortie.split('\n').filter((l) => !l.startsWith('RESULTAT ')).join('\n'));
    console.log(r.ko ? `\n${r.ko} controle(s) en echec sur ${r.n ?? '?'}.` : `\n${r.n}/${r.n} controles verts : la marge reelle de chaque prestation.`);
    code = r.ko ? 1 : 0;
  } else {
    let prouvees = 0;
    for (const [i, panne] of PANNES.entries()) {
      const r = await seance(panne, i + 1);
      const cris = r.sortie.split('\n').filter((l) => l.startsWith('ECHEC')).map((l) => l.slice(6, 90));
      const prouvee = r.ko > 0;
      if (prouvee) prouvees++;
      console.log(`${prouvee ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${panne.nom}${r.tombe ? ' (le harnais tombe)' : ` (${cris.length} cri(s) : ${cris[0] ?? ''})`}`);
    }
    console.log(prouvees === PANNES.length ? `PROUVÉ : ${prouvees}/${PANNES.length} pannes font crier le banc.` : `NON PROUVÉ : ${PANNES.length - prouvees} panne(s) passent le banc.`);
    code = prouvees === PANNES.length ? 0 : 1;
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}
process.exit(code);
