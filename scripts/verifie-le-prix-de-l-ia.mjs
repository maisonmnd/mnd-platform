import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE PRIX DE L'IA, ÉPROUVÉ : `node scripts/verifie-le-prix-de-l-ia.mjs` (et
   `--prouve` pour planter les pannes une à une).

   1er décembre 2026, audit du Trône A8. Le harnais
   (verifie-le-prix-de-l-ia.harnais.ts) importe les vrais modules purs (la
   table unique ia-budget-pur, le plafond d'Opale, son contexte, le livre
   des crédits) et lit les fonctions, leurs sources regroupées et le Trône.
   Puis le banc demande aux scripts de copie et de regroupement si chaque
   fonction est à jour. Chaque panne se plante EN MÉMOIRE (au chargement
   d'un module, ou à la lecture d'un fichier par le harnais, `__PANNE__`) :
   l'arbre n'est jamais touché, l'empreinte de chaque fichier est comparée
   avant et après. Une panne dont le texte ne se trouve pas exactement une
   fois fait échouer la preuve : elle ne prouverait rien. Le comportement
   de la vraie fonction whatsapp-automate (le plafond, le frein, le cache,
   le compte) se prouve dans verifie-opale, section 12. */

const racine = path.resolve(import.meta.dirname, '..');
const HARNAIS = path.join(racine, 'scripts/verifie-le-prix-de-l-ia.harnais.ts');
const IB = 'src/shared/ia-budget-pur.ts';
const OP = 'src/shared/opale-plafond-pur.ts';
const OPU = 'src/shared/opale-pur.ts';
const MI = 'src/shared/maison-intelligente-pur.ts';
const AU = 'supabase/functions/whatsapp-automate/index.ts';
const IA = 'supabase/functions/ia-maison/index.ts';

/** { nom, fichier, avant, apres } */
const PANNES = [
  /* ① et ② la table, chaque part à son prix */
  { nom: 'Haiku 5.5 revient a 1 $ et 5 $', fichier: IB, avant: "  'claude-haiku-5-5': {\n    entree: 0.1, sortie: 0.5,", apres: "  'claude-haiku-5-5': {\n    entree: 1, sortie: 5," },
  { nom: 'Opus 5.5 revient a 15 $ et 75 $', fichier: IB, avant: "'claude-opus-5-5': { entree: 4, sortie: 20,", apres: "'claude-opus-5-5': { entree: 15, sortie: 75," },
  { nom: 'le cache relu se paie au prix de l entree', fichier: IB, avant: 'lu * p.cacheLu', apres: 'lu * p.entree' },
  { nom: 'le cache d une heure se paie au prix de cinq minutes', fichier: IB, avant: 'uneHeure * p.cacheEcritUneHeure', apres: 'uneHeure * p.cacheEcrit' },
  { nom: 'la seconde grille de Haiku 5.5 s oublie', fichier: IB, avant: '  return p.auDela && jetonsDeLaDemande > p.auDela.jetons ? p.auDela : p;', apres: '  return p;' },
  { nom: 'un modele inconnu se compte au moins cher', fichier: IB, avant: '  if (!p) return LE_PLUS_CHER;', apres: "  if (!p) return PRIX_PAR_MILLION['claude-haiku-5-5'];" },
  { nom: 'le cout s arrondit vers le bas', fichier: IB, avant: 'return Math.ceil(Math.round(brut * 1e10) / 1e6) / 10_000;', apres: 'return Math.floor(Math.round(brut * 1e10) / 1e6) / 10_000;' },
  { nom: 'le compteur oublie le cout de l usage entier', fichier: IB, avant: "  const cout = typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 ? usd : coutDeLAppel(modele, entree, sortie);", apres: '  const cout = coutDeLAppel(modele, entree, sortie);' },
  { nom: 'un modele nouveau sans prix', fichier: 'src/shared/ia-maison-pur.ts', avant: "  texte: ['claude-haiku-5-5', 'claude-sonnet-5-5'],", apres: "  texte: ['claude-haiku-6', 'claude-sonnet-5-5']," },
  /* ③ les copies */
  { nom: 'la copie de whatsapp-automate derive', fichier: AU, avant: 'export const PLAFOND_PAR_DEFAUT_USD = 10;', apres: 'export const PLAFOND_PAR_DEFAUT_USD = 11;' },
  { nom: 'la copie de diagnostic-locks derive', fichier: 'supabase/functions/diagnostic-locks/index.ts', avant: 'const PLAFOND_PAR_DEFAUT_USD = 10;', apres: 'const PLAFOND_PAR_DEFAUT_USD = 11;' },
  { nom: 'la copie du plafond d Opale derive', fichier: AU, avant: 'export const PLAFOND_D_OPALE_PAR_DEFAUT_USD = 25;', apres: 'export const PLAFOND_D_OPALE_PAR_DEFAUT_USD = 50;' },
  /* ④ et ⑤ les regroupées, aucun autre tarif */
  { nom: 'la reception garde son tarif', fichier: 'scripts/serveur/reception-wa.ts', avant: '      usd: Math.round(((m.usd ?? 0) + coutDeLUsage(modele, usage)) * 10_000) / 10_000,', apres: '      usd: Math.round(((m.usd ?? 0) + (e * 1 + so * 5) / 1_000_000) * 10_000) / 10_000,' },
  { nom: 'le fichier regroupe du tri a pris du retard', fichier: 'supabase/functions/tri-des-messages/index.ts', avant: '"claude-opus-5-5": { entree: 4, sortie: 20,', apres: '"claude-opus-5-5": { entree: 15, sortie: 75,' },
  { nom: 'Opale retrouve un tarif a elle', fichier: OPU, avant: "export const MODELE_D_OPALE = 'claude-opus-5-5';", apres: "export const MODELE_D_OPALE = 'claude-opus-5-5';\nexport const TARIF_D_OPALE = { entree: 4, sortie: 20, cacheLu: 0.2, cacheEcrit: 5 } as const;" },
  /* ⑥ Opale : son compte, son plafond, son frein */
  { nom: 'le plafond par defaut n est plus celui du livre', fichier: OP, avant: 'export const PLAFOND_D_OPALE_PAR_DEFAUT_USD = 25;', apres: 'export const PLAFOND_D_OPALE_PAR_DEFAUT_USD = 30;' },
  { nom: 'le plafond a zero ne se lit plus comme au livre', fichier: OP, avant: 'v >= 0 && v <= PLAFOND_D_OPALE_AU_PLUS_USD', apres: 'v > 0 && v <= PLAFOND_D_OPALE_AU_PLUS_USD' },
  { nom: 'au plafond pile, Opale parle encore', fichier: OP, avant: 'auPlafond: depenseUsd >= plafondUsd', apres: 'auPlafond: depenseUsd > plafondUsd' },
  { nom: 'le frein descend sous deux', fichier: OP, avant: 'Math.max(MESSAGES_D_OPALE_PAR_HEURE_MIN, Math.round(v))', apres: 'Math.round(v)' },
  { nom: 'le frein laisse passer un message de trop', fichier: OP, avant: 'positif(dansLHeure) >= frein', apres: 'positif(dansLHeure) > frein' },
  { nom: 'le compte d Opale oublie le cache ecrit', fichier: OP, avant: '    m.cacheEcrit += positif(u?.cache_creation_input_tokens);\n', apres: '' },
  { nom: 'le compte d Opale oublie le prix du cache', fichier: OP, avant: 'coutDeLUsage(modele, u)) * 10_000', apres: 'coutDeLUsage(modele, { input_tokens: u?.input_tokens, output_tokens: u?.output_tokens })) * 10_000' },
  /* ⑦ le livre */
  { nom: 'Opale sort du livre', fichier: MI, avant: "  { cle: 'mnd_opale_compte', parChantier: false, professionnel: 'opale', dit: 'Opale sur le WhatsApp de la Maison' },\n", apres: '' },
  { nom: 'le livre garde Opale a zero', fichier: MI, avant: '  opale: 25, onyx: 0, cristal: 5,', apres: '  opale: 0, onyx: 0, cristal: 5,' },
  { nom: 'l agent des rendez-vous retombe dans la reserve', fichier: MI, avant: "  'rendez-vous': 'perle',\n", apres: '' },
  { nom: 'l ecran du livre dit encore Opale dans l abonnement', fichier: 'src/apps/trone/routes/pilotage/Assistants.tsx', avant: 'son plafond est une vraie coupure', apres: 'Opale et Onyx tournent dans l’abonnement' },
  /* ⑧ whatsapp-automate */
  { nom: 'le SDK n est plus epingle', fichier: AU, avant: "import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0';", apres: "import Anthropic from 'npm:@anthropic-ai/sdk';" },
  { nom: 'le tour ne lit pas le compte d Opale', fichier: AU, avant: "'mnd_modeles_meta', 'mnd_opale_compte'];", apres: "'mnd_modeles_meta'];" },
  { nom: 'le retrait ne se juge pas', fichier: AU, avant: '    const retrait = await opaleSeRetire(sb, o.numero, docs);', apres: '    const retrait = null;' },
  { nom: 'Opale parle malgre le retrait', fichier: AU, avant: 'for (let essai = 0; !retrait && essai < 2; essai += 1) {', apres: 'for (let essai = 0; essai < 2; essai += 1) {' },
  { nom: 'le plafond du mois ne retient rien', fichier: AU, avant: '  if (p.auPlafond) {\n', apres: '  if (false) {\n' },
  { nom: 'le frein du numero ne retient rien', fichier: AU, avant: '  if (opaleFreinee(count ?? 0, frein)) {', apres: '  if (false) {' },
  { nom: 'la direction est prevenue a chaque message', fichier: AU, avant: ".neq('data->>mois', mois).select('key');", apres: ".select('key');" },
  { nom: 'tout le personnel est prevenu', fichier: AU, avant: "body: JSON.stringify({ mode: 'direction', title: mot.titre", apres: "body: JSON.stringify({ mode: 'staff', title: mot.titre" },
  { nom: 'au plafond, Claude relance encore', fichier: AU, avant: '    if (auPlafond || relancees >= RELANCES_PAR_PASSAGE) break;', apres: '    if (relancees >= RELANCES_PAR_PASSAGE) break;' },
  { nom: 'au plafond, Claude reprend encore', fichier: AU, avant: "    return { repris: false, raison: 'plafond' };\n", apres: '' },
  { nom: 'le compte d Opale au prix d un autre modele', fichier: AU, avant: 'compteDOpaleApres(tout, mois, MODELE_D_OPALE, usages)', apres: "compteDOpaleApres(tout, mois, 'claude-haiku-5-5', usages)" },
  { nom: 'le catalogue sort du cache', fichier: AU, avant: "{ type: 'text', text: maisonDuTour, cache_control: { type: 'ephemeral' } },", apres: "{ type: 'text', text: maisonDuTour }," },
  { nom: 'le tour n est pas en cache', fichier: AU, avant: "tools: OUTILS_D_OPALE, messages,\n          cache_control: { type: 'ephemeral' },", apres: 'tools: OUTILS_D_OPALE, messages,' },
  { nom: 'le catalogue revient dans le contexte de chaque cliente', fichier: OPU, avant: "  l.push('');\n  l.push('LE FIL (les 48", apres: "  l.push('LE CATALOGUE (identifiant · geste · durée · prix)');\n  for (const x of c.catalogue) l.push(x);\n  l.push('');\n  l.push('LE FIL (les 48" },
  { nom: 'le contexte de la Maison porte la date', fichier: OPU, avant: "  return ['LE CONTEXTE DE LA MAISON, le même pour toutes les clientes', '',", apres: "  return [`LE CONTEXTE DE LA MAISON, ${new Date().toISOString()}`, ''," },
  /* ⑨ ia-maison et le Trône */
  { nom: 'ia-maison compte le cache au prix de l entree', fichier: IA, avant: 'const coutDesJetons = Math.round(comptes.reduce((s, u) => s + coutDeLUsage(modele, u), 0) * 10_000) / 10_000;', apres: 'const coutDesJetons = coutDeLAppel(modele, entree, sortie);' },
  { nom: 'le reglage d Opale efface le frein', fichier: 'src/apps/trone/routes/systeme/Parametres.tsx', avant: 'opaleStore.set({ ...(brut ?? {}), qui });', apres: 'opaleStore.set({ qui });' },
  { nom: 'le Trone ne dit pas le plafond a la reprise', fichier: 'src/apps/trone/routes/clients/ComposeurWhatsApp.tsx', avant: "        else if (r.raison === 'plafond') toast(", apres: '        else if (false) toast(' },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');

const panneDuModule = (panne) => ({
  name: 'panne-du-banc',
  setup(b) {
    b.onLoad({ filter: /\.(ts|tsx|mjs)$/ }, (a) => {
      const rel = path.relative(racine, a.path).split(path.sep).join('/');
      if (!panne || panne.fichier !== rel) return undefined;
      const src = readFileSync(a.path, 'utf8').replace(/\r\n/g, '\n');
      if (src.split(panne.avant).length !== 2) throw new Error(`PANNE INTROUVABLE : ${panne.nom}`);
      return { contents: src.replace(panne.avant, panne.apres), loader: a.path.endsWith('.mjs') ? 'js' : a.path.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
    });
  },
});

async function tourne(panne) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-prix-de-l-ia-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    await build({
      entryPoints: [HARNAIS], bundle: true, format: 'esm', platform: 'node', target: 'es2022',
      outfile: sortie, logLevel: 'silent', plugins: [panneDuModule(panne)],
      define: { __PANNE__: JSON.stringify(panne ?? null), 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      loader: { '.css': 'empty' },
    });
    /* Lancé par un fichier à part : un script de copie empaqueté (copie-dans-le-centre) se croirait lancé lui-même. */
    const lance = path.join(dossier, 'lance.mjs');
    writeFileSync(lance, "await import('./harnais.mjs');\n");
    const r = spawnSync(process.execPath, [lance], { cwd: racine, encoding: 'utf8' });
    return { code: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } catch (e) {
    return { code: 1, sortie: String(e?.message ?? e) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const net = await tourne(null);
process.stdout.write(net.sortie);
let rouge = net.code !== 0;

/* LES FICHIERS DES FONCTIONS, À JOUR SUR LE DISQUE : les copies de la table
   et les quatre fonctions regroupées qui l'importent (et les deux qui lisent
   le livre des crédits). */
const AJOUR = [
  ['les copies du prix de l IA', 'scripts/copie-le-prix-de-l-ia.mjs'],
  ['reception-wa regroupee', 'scripts/reception-wa-serveur.mjs'],
  ['tri-des-messages regroupee', 'scripts/tri-des-messages-serveur.mjs'],
  ['variantes-wa regroupee', 'scripts/variantes-wa-serveur.mjs'],
  ['dictee-au-propre regroupee', 'scripts/dictee-au-propre-serveur.mjs'],
  ['conseil-du-matin regroupee (le livre des credits)', 'scripts/conseil-du-matin-serveur.mjs'],
  ['assistants-maison regroupee (le registre des compteurs)', 'scripts/assistants-maison-serveur.mjs'],
];
for (const [nom, script] of AJOUR) {
  const r = spawnSync(process.execPath, [path.join(racine, script), '--verifie'], { cwd: racine, encoding: 'utf8' });
  const ok = r.status === 0;
  if (!ok) rouge = true;
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom} : le fichier de la fonction est a jour${ok ? '' : ` -> ${(r.stdout ?? '').trim()}`}`);
}
if (rouge) { console.log('\nECHEC : le prix de l IA ne tient pas.'); process.exit(1); }

if (process.argv.includes('--prouve')) {
  let muettes = 0;
  for (const p of PANNES) {
    const texte = readFileSync(path.join(racine, p.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(p.avant).length - 1;
    const avant = md5(p.fichier);
    let verdict;
    if (fois !== 1) verdict = `INTROUVABLE (${fois} fois)`;
    else verdict = (await tourne(p)).code !== 0 ? 'CRIE ' : 'MUETTE';
    if (md5(p.fichier) !== avant) verdict = `LE FICHIER A CHANGE (${verdict})`;
    if (verdict !== 'CRIE ') muettes++;
    console.log(`${verdict} ${p.nom}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) ou introuvable(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
