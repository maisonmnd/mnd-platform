import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE RETOUR AU PAYS, EPROUVE (26 novembre 2026).
   `node scripts/verifie-le-retour-au-pays.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/retour-au-pays-pur.ts';
const DS = 'supabase/functions/demande-submit/index.ts';
const RES = 'src/apps/revelateur/ilots/Reserver.tsx';
const TR = 'src/apps/trone/routes/clients/RetourAuPays.tsx';
const ASM = 'src/apps/revelateur/agenda-assemble.ts';

const PANNES = [
  { nom: 'la saison des fetes ne passe pas le 31 decembre', fichier: PUR,
    r: [['  au: `${f.au >= f.du ? annee : annee + 1}-${f.au}`,', '  au: `${annee}-${f.au}`,']] },
  { nom: 'une saison eteinte garde ses fenetres', fichier: PUR,
    r: [['  if (r.eteinte === true) return [];\n', '']] },
  { nom: 'la saison commence un jour trop tard', fichier: PUR,
    r: [['      if (jour >= s.du && jour <= s.au) return s;', '      if (jour > s.du && jour <= s.au) return s;']] },
  { nom: 'l acompte de la saison pour toutes les places du site', fichier: PUR,
    r: [['  if (o.parcours !== PARCOURS_DU_RETOUR || !saisonDuJour(o.jour, o.reglage)) return o.tauxDeLaMaison;', '  if (!saisonDuJour(o.jour, o.reglage)) return o.tauxDeLaMaison;']] },
  { nom: 'un acompte de saison par defaut', fichier: PUR,
    r: [['  const pct = Number(r.acomptePct);', '  const pct = Number(r.acomptePct ?? 30);']] },
  { nom: 'le taux de la saison efface un taux plus haut de la Maison', fichier: PUR,
    r: [['  for (const id of o.serviceIds) taux[id] = Math.max(taux[id] ?? 0, pct);', '  for (const id of o.serviceIds) taux[id] = pct;']] },
  { nom: 'un sejour de six mois passe', fichier: PUR,
    r: [['export const SEJOUR_AU_PLUS_JOURS = 120;', 'export const SEJOUR_AU_PLUS_JOURS = 200;']] },
  { nom: 'le reste du sejour s ouvre un mois trop tot', fichier: PUR,
    r: [['  const m = Number(jour.slice(5, 7)) - 1 - 3;', '  const m = Number(jour.slice(5, 7)) - 1 - 4;']] },
  { nom: 'la carte de Ma Couronne a toutes les clientes', fichier: PUR,
    r: [['  return s && vitALEtranger(c, aujourdhui) ? s : null;', '  return s;']] },
  { nom: 'le message part apres un STOP', fichier: PUR,
    r: [["  if (c.stop) return { ouverte: false, raison: 'stop' };\n", '']] },
  { nom: 'le message part deux fois dans la saison', fichier: PUR,
    r: [["    return { ouverte: false, raison: 'deja-ecrite' };", "    return { ouverte: true };"]] },
  { nom: 'la promesse des deux nouvelles oubliee', fichier: PUR,
    r: [["  if (dePerle + autres >= PLAFOND_DES_NOUVELLES_PAR_MOIS) return { ouverte: false, raison: 'plafond' };\n", '']] },
  { nom: 'les quatorze jours oublies', fichier: PUR,
    r: [["  if (c.dernierHorsService && ecart(c.dernierHorsService, o.aujourdhui) < ECART_MIN) return { ouverte: false, raison: 'trop-tot' };\n", '']] },
  { nom: 'un rendez-vous annule compte comme une venue', fichier: PUR,
    r: [["    if (!(r.status === 'confirmé' || r.status === 'en attente')) continue;\n", '']] },
  { nom: 'le message propose une remise', fichier: PUR,
    r: [["    'La Maison vous garde votre place pendant votre séjour : vos dates, votre rituel, et vous réservez d’où vous êtes, aux heures de Cotonou.',", "    'La Maison vous garde votre place pendant votre séjour, avec une remise de 10 % : vos dates, votre rituel, et vous réservez d’où vous êtes, aux heures de Cotonou.',"]] },
  { nom: 'la ligne au journal ne compte pas dans la promesse', fichier: PUR,
    r: [["clientId: o.clientId, quand: o.maintenantIso, deposeLe: o.maintenantIso, genre: 'nouvelles',", "clientId: o.clientId, quand: o.maintenantIso, deposeLe: o.maintenantIso, genre: 'retour',"]] },
  { nom: 'demande-submit : la copie diverge', fichier: DS,
    r: [['  for (const id of o.serviceIds) taux[id] = Math.max(taux[id] ?? 0, pct);', '  for (const id of o.serviceIds) taux[id] = pct;']] },
  { nom: 'demande-submit : l acompte ignore la saison', fichier: DS,
    r: [['      }), tauxDeLaSaison({ reglage: reglagesDeLaMaison?.saisonDuRetour, parcours: d.parcours, jour: date, serviceIds, tauxDeLaMaison: reglagesDeLaMaison?.depositPctByService }));', '      }), reglagesDeLaMaison?.depositPctByService);']] },
  { nom: 'la reservation ne garde plus les jours du sejour', fichier: RES,
    r: [['  const jours = useMemo(() => joursDuSite.filter((j) => dansLeSejour(sejourDuRetour, j.iso)), [joursDuSite, sejourDuRetour]);', '  const jours = joursDuSite;']] },
  { nom: 'la reservation n envoie plus la porte du retour', fichier: RES,
    r: [['            ...(estLaPageDuRetour() ? { parcours: PARCOURS_DU_RETOUR } : {}),\n', '']] },
  { nom: 'le Trone ne note plus le message au journal', fichier: TR,
    r: [['onClick={() => noteLEnvoi(l.clientId, texte)}', 'onClick={() => undefined}']] },
  { nom: 'l agenda du site perd la saison', fichier: ASM,
    r: [['saisonDuRetour: (reglages as { saisonDuRetour?: unknown }).saisonDuRetour', 'autre: (reglages as { saisonDuRetour?: unknown }).saisonDuRetour']] },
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-retour-au-pays-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-le-retour-au-pays.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      plugins: [greffon],
    });
    const env = { ...process.env };
    delete env.RETOUR_PANNE_FICHIER;
    delete env.RETOUR_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.RETOUR_PANNE_FICHIER = panne.fichier;
      env.RETOUR_PANNE_COPIE = copie;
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
