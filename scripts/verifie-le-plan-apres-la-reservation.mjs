import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE PLAN APRES LA RESERVATION, EPROUVE (1er decembre 2026).
   `node scripts/verifie-le-plan-apres-la-reservation.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/plan-apres-la-reservation-pur.ts';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const WA = 'supabase/functions/whatsapp-automate/index.ts';
const EN = 'src/shared/envois.ts';

const PANNES = [
  { nom: 'une ancienne cliente le recoit aussi', fichier: PUR,
    r: [["  if (!(o.venues === 0)) return { part: false, pourquoi: 'elle connaît déjà la Maison' };\n", '']] },
  { nom: 'le plan repart a chaque confirmation', fichier: PUR,
    r: [["  if (o.dejaRecu) return { part: false, pourquoi: 'le plan est déjà à ce numéro' };\n", '']] },
  { nom: 'le plan part avant la confirmation (deposee)', fichier: PUR,
    r: [["c.canal !== 'whatsapp' || c.statut !== 'envoyé')", "c.canal !== 'whatsapp')"]] },
  { nom: 'une confirmation ancienne se suit encore', fichier: PUR,
    r: [['if (depuis > PLAN_APRES_CONFIRMATION_MS || depuis < -5 * 60_000)', 'if (depuis < -5 * 60_000)']] },
  { nom: 'la conversation d Opale recoit un second plan', fichier: PUR,
    r: [["  if (r.source === 'whatsapp') return { part: false, pourquoi: 'pris dans la conversation : Opale y donne le plan' };\n", '']] },
  { nom: 'un rendez-vous passe recoit le plan', fichier: PUR,
    r: [['`${jour} ${heure}` <= minuteDuSalonDuPlan(o.maintenantMs)', 'false']] },
  { nom: 'les heures calmes sont ignorees', fichier: PUR,
    r: [["  if (o.calme && depuis > PLAN_AUX_HEURES_CALMES_MS) return { part: false, pourquoi: 'heures calmes' };\n", '']] },
  { nom: 'la fenetre de WhatsApp passe a 48 heures', fichier: PUR,
    r: [['export const FIL_OUVERT_MS = 23.5 * 3_600_000;', 'export const FIL_OUVERT_MS = 47.5 * 3_600_000;']] },
  { nom: 'sans modele, la fenetre fermee tente quand meme', fichier: PUR,
    r: [["  if (String(o.modele ?? '').trim()) return { part: true, voie: 'modele' };", "  return { part: true, voie: 'modele' };"]] },
  { nom: 'une phrase qui parle du plan vaut le plan', fichier: PUR,
    r: [["  if (m.type !== 'image' && m.type !== 'document') return false;\n", '']] },
  { nom: 'le 01 du nouveau plan de numerotation n est plus reduit', fichier: PUR,
    r: [["return d.length === 13 && d.startsWith('22901') ? `229${d.slice(5)}` : d;\n}\n\n/** Les formes", "return d;\n}\n\n/** Les formes"]] },
  { nom: 'la copie de confirmation-rdv diverge', fichier: CR,
    r: [['export const FIL_OUVERT_MS = 23.5 * 3_600_000;', 'export const FIL_OUVERT_MS = 24 * 3_600_000;']] },
  { nom: 'rien a confirmer : le plan ne suit plus la salle', fichier: CR,
    r: [['dejaDits: rdvs.length, push: 0, whatsapp: 0, ...(await lesPlans()) }', 'dejaDits: rdvs.length, push: 0, whatsapp: 0 }']] },
  { nom: 'le plan part sans prendre sa ligne', fichier: CR,
    r: [["    if (errT || !tenue?.length) { retiens('pris par un autre passage'); continue; }\n", '']] },
  { nom: 'le plan ignore les venues des autres tetes du foyer', fichier: CR,
    r: [['venues: c.tetes.reduce((n, t) => n + (venues.get(t.clientId) ?? 0), 0),', 'venues: venues.get(c.porteur.clientId) ?? 0,']] },
  { nom: 'Opale laisse encore le plan au modele', fichier: WA,
    r: [['  if (!issue.silence && !secours && issue.posee && !connaitLeLieu) issue.plan = true;\n', '']] },
  { nom: 'le mot du toucher ne dit plus que le plan suit', fichier: WA,
    r: [["La Maison vous attend.${connaitLeLieu ? '' : ` ${PLAN_QUI_SUIT}`}`;", 'La Maison vous attend.`;']] },
  { nom: 'le journal du Trone ne nomme plus la ligne', fichier: EN,
    r: [["  plan: 'Le plan pour venir',\n", '']] },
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-plan-apres-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-le-plan-apres-la-reservation.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.PLAN_PANNE_FICHIER;
    delete env.PLAN_PANNE_COPIE;
    /* Une panne de la regle pure ne touche que le bundle : le harnais relit
       la source intacte pour juger la copie, et c'est le comportement qui
       doit crier, pas la copie qui differe. */
    if (panne && panne.fichier !== PUR) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.PLAN_PANNE_FICHIER = panne.fichier;
      env.PLAN_PANNE_COPIE = copie;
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
