import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* MAISON MND AT YOUR HOME, EPROUVE (8 decembre 2026).
   `node scripts/verifie-at-your-home.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge.
   Voir verifie-at-your-home.harnais.ts. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/at-your-home-pur.ts';
const PLAN = 'src/shared/plan-apres-la-reservation-pur.ts';
const MATIN = 'src/shared/equipe-du-matin-pur.ts';
const OPALE = 'src/shared/opale-pur.ts';
const SQL = 'supabase/catalogue_at_your_home_20261208.sql';
const MODALE = 'src/apps/trone/routes/clients/_shared.tsx';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const RJ = 'supabase/functions/rappels-j1/index.ts';
const WA = 'supabase/functions/whatsapp-automate/index.ts';
const EM = 'supabase/functions/equipe-du-matin/index.ts';

const PANNES = [
  { nom: 'la prestation seule ne dit plus chez elle', fichier: PUR,
    r: [['  return idsDuRdv(rdv.serviceIds).includes(SERVICE_DEPLACEMENT_ID);\n}', '  return false;\n}']] },
  { nom: 'le drapeau seul ne dit plus chez elle', fichier: PUR,
    r: [["  if (rdv.domicile && typeof rdv.domicile === 'object') return true;\n", '']] },
  { nom: 'le deplacement se pose deux fois', fichier: PUR,
    r: [['serviceIds.includes(SERVICE_DEPLACEMENT_ID) ? [...serviceIds] : [...serviceIds, SERVICE_DEPLACEMENT_ID];', '[...serviceIds, SERVICE_DEPLACEMENT_ID];']] },
  { nom: 'le lieu oublie l adresse', fichier: PUR,
    r: [["  return adresse ? `chez elle · ${adresse}` : 'chez elle';", "  return 'chez elle';"]] },
  { nom: 'l adresse de la fiche n est plus lue', fichier: PUR,
    r: [['  return texteDuLieu(client?.address) || texteDuLieu(client?.adresse);', "  return '';"]] },
  { nom: 'un forfait se vend chez elle', fichier: PUR,
    r: [['    if (Array.isArray(s.includes) && s.includes.length > 0) return false;\n', '']] },
  { nom: 'une creation, une restauration, un devis se vendent chez elle', fichier: PUR,
    r: [['    if (!estUneConsultation(s, cats) && exigeConsultation(s, [...cats])) return false;\n', '']] },
  { nom: 'une transformation se vend chez elle', fichier: PUR,
    r: [['    if ((racine?.id ?? s.categoryId) === CATEGORIE_TRANSFORMATION) return false;\n', '']] },
  { nom: 'le prix de repli n est plus celui de la directrice', fichier: PUR,
    r: [['export const FRAIS_DE_DEPLACEMENT_XOF = 15000;', 'export const FRAIS_DE_DEPLACEMENT_XOF = 10000;']] },
  { nom: 'le SQL perd son on conflict', fichier: SQL,
    r: [["  'durationMin', 0))\non conflict (id) do nothing;", "  'durationMin', 0));"]] },
  { nom: 'le SQL remet la remise sur le deplacement', fichier: SQL,
    r: [["  'sansRemise', true,\n", '']] },
  { nom: 'la categorie redevient visible des clientes', fichier: SQL,
    r: [["          'enabled', false", "          'enabled', true"]] },
  { nom: 'la categorie prend un parent (le site la reserverait)', fichier: SQL,
    r: [["          'enabled', false", "          'enabled', false,\n          'parentId', 'atl-ii-gbeji'"]] },
  { nom: 'la fenetre n ecrit plus domicile a la creation', fichier: MODALE,
    r: [['        /* Chez elle (Maison MND at your home), comme sur la branche de modification. */\n        domicile: domicileAEcrire,\n', '']] },
  { nom: 'la ligne du rituel enumere le deplacement au lieu de dire chez elle', fichier: MODALE,
    r: [[".filter((s) => s.id !== SERVICE_DEPLACEMENT_ID).map(nomDuSoinDit)", '.map(nomDuSoinDit)']] },
  { nom: 'le plan part chez elle', fichier: PLAN,
    r: [["  if (o.aDomicile === true) return { part: false, pourquoi: 'écarté : à domicile, la Maison vient chez elle' };\n", '']] },
  { nom: 'confirmation-rdv ne juge plus chez elle', fichier: CR,
    r: [['      aDomicile: estADomicile(c.porteur) || c.tetes.some((t) => estADomicile(t)),\n', '']] },
  { nom: 'rappels-j1 se met a porter le plan', fichier: RJ,
    r: [["const VERSION = '2026-12-08-a", "const MODELE_DU_PLAN_ICI = 'plan_pour_venir';\nconst VERSION = '2026-12-08-a"]] },
  { nom: 'Opale donne le chemin de la Maison a qui la recoit chez elle', fichier: WA,
    r: [['  if (issue.plan && toutChezElle && !demandeLeCheminWa(textesDuTour)) issue.plan = false;\n', '']] },
  { nom: 'la consigne d Opale tait le lieu', fichier: OPALE,
    r: [['  const chezElle = c.rdvs.filter((r) => r.lieu);', '  const chezElle: typeof c.rdvs = [];']] },
  { nom: 'la ligne du matin tait le lieu', fichier: MATIN,
    r: [["${main}${lieu ? `, ${lieu}` : ''}`;", '${main}`;']] },
  { nom: 'la copie du matin diverge', fichier: EM,
    r: [["export const NOM_DE_L_OFFRE = 'Maison MND at your home';", "export const NOM_DE_L_OFFRE = 'Maison MND chez vous';"]] },
  { nom: 'le script des copies oublie le bloc', fichier: 'scripts/terminer-copie-serveur.mjs',
    r: [["  { bloc: 'at-your-home', source: 'src/shared/at-your-home-pur.ts', cibles: [", "  { bloc: 'at-your-home-x', source: 'src/shared/at-your-home-pur.ts', cibles: ["]] },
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-at-your-home-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-at-your-home.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      plugins: [greffon],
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
    const env = { ...process.env };
    delete env.AYH_PANNE_FICHIER;
    delete env.AYH_PANNE_COPIE;
    /* Une panne d'un module pur ne touche que le bundle : le harnais relit la
       source intacte pour juger la copie, et c'est le comportement qui doit
       crier. Une panne d'un fichier LU se pose en copie hors du depot. */
    if (panne && ![PUR, PLAN, MATIN, OPALE].includes(panne.fichier)) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.AYH_PANNE_FICHIER = panne.fichier;
      env.AYH_PANNE_COPIE = copie;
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
