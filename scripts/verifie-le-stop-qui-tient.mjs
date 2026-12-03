import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* UN STOP QUI TIENT SA PROMESSE, ÉPROUVÉ (1er décembre 2026, audit A9).
   `node scripts/verifie-le-stop-qui-tient.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier. Les pannes vivent dans la mémoire du bundle (un greffon
   d'esbuild remplace le texte lu), jamais dans le dépôt : l'empreinte de
   chaque fichier est comparée avant et après. Une panne dont le texte ne se
   trouve pas exactement une fois dans chacun de ses fichiers fait échouer la
   preuve : elle ne prouverait rien. Une panne qui vise la règle la casse dans
   l'original ET dans ses six copies, comme une règle fausse au dépôt le
   serait partout (la comparaison des copies ne la voit donc pas : seuls les
   effets parlent). `--voir <n>` : la sortie du banc sous la panne n. */

const racine = path.resolve(import.meta.dirname, '..');
const HARNAIS = path.join(racine, 'scripts/verifie-le-stop-qui-tient.harnais.ts');
const PUR = 'src/shared/peut-on-lui-ecrire-pur.ts';
const EP = 'supabase/functions/envois-partent/index.ts';
const RJ = 'supabase/functions/rappels-j1/index.ts';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const AG = 'supabase/functions/avis-google/index.ts';
const FC = 'supabase/functions/fete-de-couronne/index.ts';
const WE = 'supabase/functions/whatsapp-envoi/index.ts';
const ENVOIS = 'src/shared/envois.ts';
const PARTOUT = [PUR, EP, RJ, CR, AG, FC, WE];

/** { nom, mutations: [{ fichiers, avant, apres }] } */
const PANNES = [
  { nom: 'un STOP ne tait plus rien', mutations: [{ fichiers: PARTOUT,
    avant: "return !!n && typeof n === 'object' && n.par === 'stop' && n.oui !== true;", apres: 'return false;' }] },
  { nom: 'le STOP du numero oublie', mutations: [{ fichiers: PARTOUT,
    avant: ' || (!!numero && !!d.numerosEnStop && d.numerosEnStop.has(numero))', apres: '' }] },
  { nom: 'les etoiles traitees comme un service', mutations: [{ fichiers: PARTOUT, avant: "  'avis-google': 'sollicitation',", apres: "  'avis-google': 'service'," }] },
  { nom: 'la fete de couronne traitee comme un service', mutations: [{ fichiers: PARTOUT, avant: "  'fete-de-couronne': 'sollicitation',", apres: "  'fete-de-couronne': 'service'," }] },
  { nom: 'le merci a la marraine traite comme un service', mutations: [{ fichiers: PARTOUT, avant: "  'merci-marraine': 'sollicitation',", apres: "  'merci-marraine': 'service'," }] },
  { nom: 'la proposition traitee comme un service', mutations: [{ fichiers: PARTOUT, avant: "  proposition: 'sollicitation',", apres: "  proposition: 'service'," }] },
  { nom: 'le rappel de la veille tu par un STOP (une promesse trahie dans l autre sens)', mutations: [{ fichiers: PARTOUT, avant: "  'rappel-j1': 'service',", apres: "  'rappel-j1': 'sollicitation'," }] },
  { nom: 'une fiche archivee sollicitee', mutations: [{ fichiers: PARTOUT,
    avant: "  if (d.fiche?.archived === true || d.destinataire?.archived === true) return non('archivee');\n", apres: '' }] },
  { nom: 'une campagne sans accord des nouvelles', mutations: [{ fichiers: PARTOUT,
    avant: "&& qui?.nouvelles?.oui !== true) return non('sans-accord');", apres: '&& false) return non(\'sans-accord\');' }] },
  { nom: 'la cle du rappel reprise sans « non remis »', mutations: [{ fichiers: PARTOUT,
    avant: "  return String(avant?.etat ?? '') === 'non-remis';", apres: '  return true;' }] },
  { nom: 'le facteur ne relit pas le STOP', mutations: [{ fichiers: [EP],
    avant: "if (natureDeLaLigne === 'sollicitation' || natureDeLaLigne === 'nouvelle') {", apres: 'if (false) {' }] },
  { nom: 'le facteur ne prend pas la cle du rappel', mutations: [{ fichiers: [EP],
    avant: "const cleDuRappel = l.data.type === 'rappel-j1' ? await reserveLeRappelDeLaVeille(sb, {", apres: "const cleDuRappel = l.data.type === 'jamais' ? await reserveLeRappelDeLaVeille(sb, {" }] },
  { nom: 'le facteur porte un rappel dont la cle est prise', mutations: [{ fichiers: [EP],
    avant: "if (cleDuRappel && 'refus' in cleDuRappel) { await ecris(", apres: "if (cleDuRappel && 'refus' in cleDuRappel && false) { await ecris(" }] },
  { nom: 'le secours de rappels-j1 ne prend pas la cle', mutations: [{ fichiers: [RJ],
    avant: 'const cle = ecrire.oui ? await reserveLeRappelDeLaVeille(sb, {',
    apres: 'const cle = ecrire.oui ? await (async (..._x: unknown[]) => ({ id: \'sans-cle\', data: {} as Record<string, unknown> }))(sb, {' }] },
  { nom: 'le secours de rappels-j1 parle malgre la cle prise', mutations: [{ fichiers: [RJ],
    avant: "} else if ('refus' in cle) {", apres: "} else if ('refus' in cle && false) {" }] },
  { nom: 'avis-google ne relit pas le STOP', mutations: [{ fichiers: [AG],
    avant: "const silence = peutOnLuiEcrire({ type: 'avis-google', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop });",
    apres: "const silence = peutOnLuiEcrire({ type: 'rappel-j1', canal: 'whatsapp', fiche: fiche ?? null, numero: tel, numerosEnStop });" }] },
  { nom: 'confirmation-rdv propose a qui a dit STOP', mutations: [{ fichiers: [CR],
    avant: "const silence = peutOnLuiEcrire({ type: 'proposition',", apres: "const silence = peutOnLuiEcrire({ type: 'confirmation'," }] },
  { nom: 'confirmation-rdv tait le WhatsApp mais notifie quand meme', mutations: [{ fichiers: [CR],
    avant: "if (!deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) consigne('push', a, String(tue.statut)", apres: "if (false) consigne('push', a, String(tue.statut)" },
  { fichiers: [CR], avant: "if (silence.oui && enSalle && !deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) {", apres: 'if (enSalle && !deja.has(`conf-${cleDeLaConfirmation(a)}-push`)) {' }] },
  { nom: 'fete-de-couronne fete malgre le STOP du parent', mutations: [{ fichiers: [FC],
    avant: "type: 'fete-de-couronne', canal: 'whatsapp', fiche: enfant,", apres: "type: 'rappel-j1', canal: 'whatsapp', fiche: enfant," }] },
  { nom: 'le point d apres seance part malgre le STOP', mutations: [{ fichiers: [RJ],
    avant: "peutOnLuiEcrire({ type: `point-${p.type}`, canal: 'whatsapp', fiche, numero: tel, numerosEnStop })", apres: "peutOnLuiEcrire({ type: 'point-avant', canal: 'whatsapp', fiche, numero: tel, numerosEnStop })" }] },
  { nom: 'whatsapp-envoi ne juge plus le merci', mutations: [{ fichiers: [WE],
    avant: "{ parrainage_merci: 'merci-marraine',", apres: "{ parrainage_merci_x: 'merci-marraine'," }] },
  { nom: 'le Trone dit « ecarte a la main » pour un STOP', mutations: [{ fichiers: [ENVOIS],
    avant: "  if (e.statut === ECARTE && (e.detail ?? '').startsWith(MARQUE_DU_SILENCE)) return (e.detail ?? '').trim();\n", apres: '' }] },
];

const CIBLES = /(peut-on-lui-ecrire-pur|shared[\\/]envois)\.ts$|supabase[\\/]functions[\\/](envois-partent|rappels-j1|confirmation-rdv|avis-google|fete-de-couronne|whatsapp-envoi)[\\/]index\.ts$/;

const greffon = (panne) => ({
  name: 'faux-et-pannes',
  setup(b) {
    /* Le texte d'un fichier, panne comprise : les branchements le lisent par `?texte`. */
    const sourceAvecLaPanne = (chemin) => {
      const rel = path.relative(racine, chemin).replace(/\\/g, '/');
      let src = readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
      for (const m of panne?.mutations ?? []) {
        if (!m.fichiers.includes(rel)) continue;
        if (src.split(m.avant).length !== 2) throw new Error(`PANNE INTROUVABLE : ${panne.nom} dans ${rel}`);
        src = src.replace(m.avant, m.apres);
      }
      return src;
    };
    b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: 'faux' }));
    b.onLoad({ filter: /.*/, namespace: 'faux' }, () => ({ loader: 'js', contents: 'export const createClient = (...a) => globalThis.__faux.client(...a);' }));
    b.onResolve({ filter: /\?texte$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?texte$/, '')), namespace: 'texte' }));
    b.onLoad({ filter: /.*/, namespace: 'texte' }, (a) => ({ contents: sourceAvecLaPanne(a.path), loader: 'text' }));
    b.onLoad({ filter: CIBLES }, (a) => ({ contents: sourceAvecLaPanne(a.path), loader: 'ts' }));
  },
});

async function tourne(panne) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-stop-qui-tient-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    /* Chaque fichier visé doit porter le texte de la panne : vérifié avant le bundle. */
    for (const m of panne?.mutations ?? []) {
      for (const f of m.fichiers) {
        const t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
        if (t.split(m.avant).length !== 2) return { code: 3, sortie: `PANNE INTROUVABLE : ${panne.nom} dans ${f}\n` };
      }
    }
    await build({
      entryPoints: [HARNAIS], bundle: true, format: 'esm', platform: 'node', target: 'es2022',
      outfile: sortie, logLevel: 'silent', plugins: [greffon(panne)],
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    });
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { code: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } catch (e) {
    return { code: 3, sortie: String(e?.message ?? e) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');
const SURVEILLES = ['scripts/verifie-le-stop-qui-tient.harnais.ts', PUR, EP, RJ, CR, AG, FC, WE, ENVOIS];
const empreintes = Object.fromEntries(SURVEILLES.map((f) => [f, md5(f)]));

const voir = process.argv.indexOf('--voir');
if (voir > 0) {
  const r = await tourne(PANNES[Number(process.argv[voir + 1]) - 1] ?? null);
  process.stdout.write(r.sortie);
  process.exit(0);
}

const juste = await tourne(null);
process.stdout.write(juste.sortie);
if (juste.code !== 0) process.exitCode = 1;

if (process.argv.includes('--prouve')) {
  let criees = 0;
  for (const panne of PANNES) {
    const r = await tourne(panne);
    const introuvable = /PANNE INTROUVABLE/.test(r.sortie);
    const criee = !introuvable && r.code !== 0 && /ECHEC/.test(r.sortie);
    if (criee) criees++;
    else process.exitCode = 1;
    console.log(`${criee ? 'CRIEE  ' : introuvable ? 'ABSENTE' : 'MUETTE '} ${panne.nom}${criee ? ` (${(r.sortie.match(/^ECHEC.*$/m) ?? [''])[0].slice(6, 90)})` : introuvable ? ` : ${r.sortie.trim().slice(0, 140)}` : ''}`);
  }
  console.log(`\n${criees} pannes criees sur ${PANNES.length}.`);
  const touches = Object.entries(empreintes).filter(([f, h]) => md5(f) !== h).map(([f]) => f);
  if (touches.length) { console.log(`L ARBRE A BOUGE : ${touches.join(', ')}`); process.exitCode = 1; }
  else console.log('Aucun fichier du depot n a bouge.');
}
