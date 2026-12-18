import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LA RELANCE DU DEVIS, EPROUVEE (18 decembre 2026, Rubis, lot 2b).
   `node scripts/verifie-la-relance-du-devis.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/relance-du-devis-pur.ts';
const EP = 'supabase/functions/envois-partent/index.ts';
const DEPOT = 'src/shared/relance-du-devis.ts';

const PANNES = [
  { nom: 'un devis accepte sur son telephone est relance', fichier: PUR,
    r: [["  if (lien.paiement?.le || lien.place?.jour || lien.accepteLe) return 'elle a déjà accepté son devis';\n", '']] },
  { nom: 'un devis refuse ne dit plus pourquoi', fichier: PUR,
    r: [["  if (d.status === 'refusée') return 'le devis est refusé';\n", '']] },
  { nom: 'un devis accepte au fauteuil est relance', fichier: PUR,
    r: [["  if (d.status !== 'envoyée') return 'le devis n’attend plus sa réponse';\n", '']] },
  { nom: 'la relance a la main ne la tait plus', fichier: PUR,
    r: [["  if (Number.isFinite(relance) && (!Number.isFinite(depose) || relance >= depose)) return 'l’équipe l’a déjà relancée';\n", '']] },
  { nom: 'un autre lien est relance', fichier: PUR,
    r: [["  if (!lien?.jeton || lien.jeton !== String(l.jeton ?? '')) return 'son lien a changé';", "  if (!lien?.jeton) return 'son lien a changé';"]] },
  { nom: 'le dimanche n est plus saute', fichier: PUR,
    r: [['  if (jour.getUTCDay() === 0) jour.setUTCDate(jour.getUTCDate() + 1);\n', '']] },
  { nom: 'le jour se compte en UTC', fichier: PUR,
    r: [['  const jour = new Date(maintenantMs + decalage);', '  const jour = new Date(maintenantMs);']] },
  { nom: 'le bouton ne porte plus le jeton', fichier: PUR,
    r: [["parameters: [{ type: 'text' as const, text: o.parametre }] },", "parameters: [{ type: 'text' as const, text: '' }] },"]] },
  { nom: 'la copie du facteur diverge', fichier: EP,
    r: [["  if (d.status === 'refusée') return 'le devis est refusé';", "  if (d.status === 'refusée') return 'refusé';"]] },
  { nom: 'le facteur ne relit plus le devis', fichier: EP,
    r: [["      if (motifDuDevis) { await ecris({ statut: 'périmé', detail: motifDuDevis }); perimes++; continue; }\n", '']] },
  { nom: 'la marque ne se pose plus', fichier: EP,
    r: [["        if (l.data.type === TYPE_DE_LA_RELANCE_DU_DEVIS && typeof l.data.devisId === 'string' && l.data.devisId) await marqueLaRelanceDuDevis(sb, l.data.devisId);\n", '']] },
  { nom: 'le Trone depose sans modele approuve', fichier: DEPOT,
    r: [["  if (!estApprouveChezMeta(modelesMetaStore.get(), MODELE_DES_PROPOSITIONS)) return 'sans-modele';\n", '']] },
  { nom: 'la relance n est plus un rappel pour la porte', fichier: 'src/shared/porte-des-modeles-pur.ts',
    r: [["    appel: 1, rdv: false, rappel: true, unParTete: false, porte: 'toutes',\n  },\n];", "    appel: 1, rdv: false, rappel: false, unParTete: false, porte: 'toutes',\n  },\n];"]] },
  { nom: 'la relance devient une sollicitation', fichier: 'src/shared/peut-on-lui-ecrire-pur.ts',
    r: [["  'relance-devis': 'service',", "  'relance-devis': 'sollicitation',"]] },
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-la-relance-du-devis-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-la-relance-du-devis.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.RELANCE_PANNE_FICHIER;
    delete env.RELANCE_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.RELANCE_PANNE_FICHIER = panne.fichier;
      env.RELANCE_PANNE_COPIE = copie;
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
