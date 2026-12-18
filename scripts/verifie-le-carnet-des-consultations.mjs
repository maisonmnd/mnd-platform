import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE CARNET DES CONSULTATIONS, EPROUVE (18 decembre 2026, Rubis, lot 2c).
   `node scripts/verifie-le-carnet-des-consultations.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/consultations-rubis-pur.ts';
const PAGE = 'src/apps/trone/routes/clients/rubis/LaConsultation.tsx';
const SQL = 'supabase/migrations/0302_le_carnet_des_consultations.sql';

const PANNES = [
  { nom: 'la ligne garde les brouillons des autres tetes', fichier: PUR,
    r: [['  const { brouillons: _b, recherche: _r, onglet: _o, nomN: _n, telN: _t, ...garde } = etat ?? {};', '  const { recherche: _r, onglet: _o, nomN: _n, telN: _t, ...garde } = etat ?? {};']] },
  { nom: 'la ligne garde le numero tape', fichier: PUR,
    r: [['  const { brouillons: _b, recherche: _r, onglet: _o, nomN: _n, telN: _t, ...garde } = etat ?? {};', '  const { brouillons: _b, recherche: _r, onglet: _o, nomN: _n, ...garde } = etat ?? {};']] },
  { nom: 'l heure de debut bouge', fichier: PUR,
    r: [['    commenceeLe: avant?.id === id && avant.commenceeLe ? avant.commenceeLe : o.quand,', '    commenceeLe: o.quand,']] },
  { nom: 'l empreinte suit l ordre des cles', fichier: PUR,
    r: [['  return JSON.stringify(range([etatPourLaLigne(', '  return JSON.stringify(([etatPourLaLigne(']] },
  { nom: 'un poste en avance est ecrase', fichier: PUR,
    r: [['  if (tr !== tl) return tr > tl;\n', '']] },
  { nom: 'la ligne apprend plus que le poste ne sait', fichier: PUR,
    r: [['  const r: EcritDeLaConsultation = { ...(ligne ?? {}) };\n  for (const [k, v] of Object.entries(local ?? {})) if (!vide(v)) (r as Record<string, unknown>)[k] = v;',
         '  const r: EcritDeLaConsultation = { ...(local ?? {}) };\n  for (const [k, v] of Object.entries(ligne ?? {})) if (!vide(v)) (r as Record<string, unknown>)[k] = v;']] },
  { nom: 'la reponse du jour remplit sa fiche', fichier: PUR,
    r: [["c.jour < aujourdhui)", "c.jour <= aujourdhui)"]] },
  { nom: 'le budget revient d une venue a l autre', fichier: PUR,
    r: [["  'f2_exposition', 'f2_nuit', 'f2_produits', 'f2_sensibilites',\n];", "  'f2_exposition', 'f2_nuit', 'f2_produits', 'f2_sensibilites', 'f1_budget',\n];"]] },
  { nom: 'la tete ne porte plus ce que sa fiche sait', fichier: 'src/shared/rubis-effets-pur.ts',
    r: [['    sait: { ...(t.sait ?? {}) },', '    sait: {},']] },
  { nom: 'la carte ne dit plus la derniere consultation', fichier: 'src/shared/rubis-vue-pur.ts',
    r: [[".concat(H.consult ? [{ k: 'Dernière consultation', v: H.consult }] : [])", '']] },
  { nom: 'la table s ouvre a anon', fichier: SQL,
    r: [['-- Aucune politique pour anon, ni pour une cliente.\n', "create policy consultations_rubis_site on public.consultations_rubis for select to anon using (true);\n"]] },
  { nom: 'le chargement ecrit', fichier: PAGE,
    r: [['    if (derniereEcrite.current === null) { derniereEcrite.current = empreinteLocale; return undefined; }\n', '']] },
  { nom: 'le poste reprend son propre echo', fichier: PAGE,
    r: [['    if (!ligneDuJour || ligneDuJour.poste === monPoste()) return;', '    if (!ligneDuJour) return;']] },
  { nom: 'choisir la tete ne reprend plus', fichier: PAGE,
    r: [['        const ligne = repriseDuJour(consultationsRubisStore.get(), m.client, aujourdhui);', '        const ligne = null as ConsultationRubis | null;']] },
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-carnet-des-consultations-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-le-carnet-des-consultations.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.CARNET_PANNE_FICHIER;
    delete env.CARNET_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.CARNET_PANNE_FICHIER = panne.fichier;
      env.CARNET_PANNE_COPIE = copie;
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
