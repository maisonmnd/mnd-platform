import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L'ETOILE DE L'AVENT, EPROUVEE (9 decembre 2026).
   `node scripts/verifie-l-etoile-de-l-avent.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/etoile-de-l-avent-pur.ts';
const FN = 'supabase/functions/etoile-de-l-avent/index.ts';
const NAT = 'src/shared/peut-on-lui-ecrire-pur.ts';

const PANNES = [
  { nom: 'le dimanche recoit des creneaux', fichier: PUR,
    r: [['    if (jourDeLaSemaine(jour) === 0) continue;\n', '']] },
  { nom: 'une adresse de deux lettres passe', fichier: PUR,
    r: [['  if (!retrait && adresse.length < 3) return { ok: false, raison: \'adresse\' };', '  if (!retrait && adresse.length < 1) return { ok: false, raison: \'adresse\' };']] },
  { nom: 'un creneau que la Maison n a pas propose passe', fichier: PUR,
    r: [['  if (!c || !proposes.some((p) => memeCreneau(p, c))) return { ok: false, raison: \'creneau\' };', '  if (!c) return { ok: false, raison: \'creneau\' };']] },
  { nom: 'l Etoile part sans l accord des nouvelles', fichier: PUR,
    r: [['  if (n?.oui !== true) return { ouverte: false, raison: \'sans-accord\' };\n', '']] },
  { nom: 'l Etoile part apres un STOP', fichier: PUR,
    r: [['  if (n?.par === \'stop\' && n.oui !== true) return { ouverte: false, raison: \'stop\' };\n', '']] },
  { nom: 'deux Etoiles a la meme cliente', fichier: PUR,
    r: [['  if (o.dejaUneEtoile) return { ouverte: false, raison: \'deja\' };\n', '']] },
  { nom: 'une fiche archivee est candidate', fichier: PUR,
    r: [['    if (f.branchId !== o.branchId || f.archived) continue;', '    if (f.branchId !== o.branchId) continue;']] },
  { nom: 'le bouton du message ne porte plus le jeton', fichier: PUR,
    r: [['parameters: [{ type: \'text\' as const, text: o.jeton }] },', 'parameters: [{ type: \'text\' as const, text: \'\' }] },']] },
  { nom: 'personne n est jamais a appeler', fichier: PUR,
    r: [['  if (Number.isFinite(partiLe) && maintenantMs - partiLe >= APPEL_APRES_H * 3_600_000) return \'a-appeler\';\n', '']] },
  { nom: 'la copie serveur diverge de la source', fichier: FN,
    r: [['  if (!retrait && adresse.length < 3) return { ok: false, raison: \'adresse\' };', '  if (!retrait && adresse.length < 2) return { ok: false, raison: \'adresse\' };']] },
  /* La page refaite le 15 decembre 2026. */
  { nom: 'la position deja jointe se perd a la lecture', fichier: PUR,
    r: [['  const positionRep = rep && rep.retrait !== true ? positionLue(rep.position) : null;', '  const positionRep = rep ? positionLue(null) : null;']] },
  { nom: 'les creneaux ne sont plus ranges par jour et par heure', fichier: PUR,
    r: [['[...creneaux].sort((x, y) => x.jour.localeCompare(y.jour) || x.de.localeCompare(y.de))', '[...creneaux]']] },
  { nom: 'un refus du navigateur se dit autrement', fichier: PUR,
    r: [['  code === 1 ? \'refusee\' : code === 2', '  code === 9 ? \'refusee\' : code === 2']] },
  { nom: 'la page reparle du telephone sur un ordinateur', fichier: PUR,
    r: [['    introuvable: \'Cet appareil ne trouve pas sa position. Le repère suffit.\',', '    introuvable: \'Le téléphone ne trouve pas sa position. Le repère suffit.\',']] },
  { nom: 'la fonction ne rend plus la position deja jointe', fichier: FN,
    r: [[', ...(e.reponse.position && e.reponse.retrait !== true ? { position: e.reponse.position } : {})', '']] },
  { nom: 'les creneaux redeviennent des boutons ronds', fichier: 'src/apps/revelateur/ilots/EtoileDeLAvent.tsx',
    r: [['<button key={c.de} type="button" className={`heure${on ? \' est-choisie\' : \'\'}`}', '<input key={c.de} type="radio" className="creneau"']] },
  { nom: 'la position introuvable ne se retente pas', fichier: 'src/apps/revelateur/ilots/EtoileDeLAvent.tsx',
    r: [['        if (haute && e.code !== 1) { essai(false); return; }\n', '']] },
  { nom: 'l Etoile n est plus une nouvelle pour Opale', fichier: NAT,
    r: [['  \'etoile-de-l-avent\': \'nouvelle\',', '  \'etoile-de-l-avent\': \'service\',']] },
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-l-etoile-de-l-avent-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-l-etoile-de-l-avent.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.ETOILE_PANNE_FICHIER;
    delete env.ETOILE_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.ETOILE_PANNE_FICHIER = panne.fichier;
      env.ETOILE_PANNE_COPIE = copie;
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
