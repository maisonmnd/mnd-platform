import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CIBLE, fichierAttendu } from './assistants-maison-serveur.mjs';

/* LE PONT DES ASSISTANTS, EPROUVE - 15 decembre 2026, sur le modele de verifie-les-consignes.mjs.
   `node scripts/verifie-le-pont.mjs` : le fichier de la fonction assistants-maison doit etre a jour
   avec le depot, puis le harnais (verifie-le-pont.harnais.ts) tourne : le module pur, la fonction
   regroupee depuis les sources du moment contre une base simulee, la ligne de commande, le guetteur
   lance pour de vrai contre un serveur local, le cablage.
   `--prouve` : chaque panne est posee EN MEMOIRE (les modules par un greffon d esbuild, les textes lus
   par le harnais, les scripts lances par une copie hors de l arbre), jamais sur le disque du depot.
   Le banc doit crier a chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const PUR = 'src/shared/pont-pur.ts';
const CONTRAT = 'src/shared/assistants-pur.ts';
const SERVEUR = 'scripts/serveur/assistants-maison.ts';
const CLI = 'scripts/assistants-maison.mjs';
const GUET = 'scripts/guetteur-des-assistants.mjs';
const SQL = 'supabase/migrations/0290_le_pont_des_assistants.sql';
const ECRAN = 'src/apps/trone/routes/pilotage/Assistants.tsx';
const PANNEAU = 'src/apps/trone/routes/pilotage/PontDesAssistants.tsx';
const CSS = 'src/apps/trone/routes/pilotage/pont.css';
const CHARTE = 'docs/ASSISTANTS.md';
const ONYX = 'scripts/onyx-installe.sh';

const PANNES = [
  // le cerveau pur
  ['une citation passe le filtre du pont', PUR, "  if (/[«»\"“”„]/.test(x)) return { ok: false, motif: `${quoi}-cite`, detail: `${quoi} : des guillemets ; un pont ne cite jamais un message` };\n", ''],
  ['un numero passe le filtre du pont', PUR, "  if (aUnNumero(x)) return { ok: false, motif: `${quoi}-numero`, detail: `${quoi} : un numéro ; la clé du numéro a son champ` };\n", ''],
  ['une date passe pour un numero', PUR, "  /\\d{8,}/.test(t.replace(/\\b\\d{4}-\\d{2}-\\d{2}(?:T[\\d:.]+Z?)?\\b/g, ' ').replace(/[\\s.-]/g, ''));", "  /\\d{8,}/.test(t.replace(/[\\s.-]/g, ''));"],
  ['un message recu redevient nouveau', PUR, "export const STATUTS_NOUVEAUX_DU_PONT: readonly StatutDuPont[] = ['depose'];", "export const STATUTS_NOUVEAUX_DU_PONT: readonly StatutDuPont[] = ['depose', 'recu'];"],
  ['un message clos se rouvre', PUR, "  if (estClosSurLePont(o.actuel)) return { ok: false, motif: 'deja-clos', detail: `le message est ${STATUT_DU_PONT_DIT[o.actuel as StatutDuPont] ?? o.actuel}` };\n", ''],
  ['apres le oui, tout passe', PUR, "  if (o.actuel === 'oui-attendu' && statut !== 'fait' && statut !== 'refuse') {", '  if (false) {'],
  ['le oui attendu sans sa carte passe', PUR, "  if (statut === 'oui-attendu' && !decisionId) return { ok: false, motif: 'decision-manquante', detail: 'la carte déposée par decision deposer' };\n", ''],
  ['un fait sans compte rendu passe', PUR, "  } else if (statut !== 'en-cours') {\n    return { ok: false, motif: 'compte-rendu-vide'", "  } else if (false) {\n    return { ok: false, motif: 'compte-rendu-vide'"],
  ['un numero dans les faits hors de son champ passe', PUR, "    if (!CLES_DE_NUMERO.has(cle) && aUnNumero(t)) return `${cle} : un numéro hors de son champ`;\n", ''],
  ['un pont vers soi-meme', PUR, "  if (pour === o.moi) return { ok: false, motif: 'pour-invalide', detail: 'un pont ne se tend pas vers soi-même' };\n", ''],
  ['une information faite ne dit plus prise en compte', PUR, "      if (m.genre === 'information' || m.genre === 'changement') return { pastille: 'Pris en compte', ton: 'fait' };\n", ''],
  ['la ligne du guetteur du pont change de forme', PUR, '  `pont ${m.id} de ${m.de} : ${m.genre} · ${debutDeLObjet(m.objet)}`;', '  `pont ${m.id} : ${debutDeLObjet(m.objet)}`;'],
  ['la notification porte l objet', PUR, "  ({ titre: `Un message pressé attend ${nomPour}`, corps: `${nomDe} a déposé un message sur le pont ; ${nomPour} dort. Relancez-le d'un clic.` });", "  ({ titre: `Un message pressé attend ${nomPour}`, corps: `${nomDe} : Awa Banc, jeudi.` });"],
  // le contrat
  ['le contrat oublie pont.repondre', CONTRAT, "  'pont.deposer', 'pont.lire', 'pont.repondre',", "  'pont.deposer', 'pont.lire',"],
  // la fonction
  ['la fonction garde son ancienne version', SERVEUR, "const VERSION = '2026-12-15-a · le pont des assistants", "const VERSION = '2026-11-05-a · le pont des assistants"],
  ['regarder le pont marque quand meme', SERVEUR, "  /* `marquer: false` : le guetteur regarde sans rien marquer ; la session, elle, marque « reçu » et « retour vu ». */\n  const marquer = d.marquer !== false;", "  const marquer = true;"],
  ['lire rend les messages des autres', SERVEUR, ".from('assistants_pont').select('*').eq('pour', moi.id).in('statut', [...STATUTS_OUVERTS_DU_PONT]).order('quand'", ".from('assistants_pont').select('*').in('statut', [...STATUTS_OUVERTS_DU_PONT]).order('quand'"],
  ['repondre au message d un autre', SERVEUR, "  if (m.pour !== moi.id) return refus('pas-a-toi', 403);\n  const juge = reponseDuPont(", '  const juge = reponseDuPont('],
  ['la carte d un autre assistant passe sur le pont', SERVEUR, "    if ((dec as { assistant?: string }).assistant !== moi.id) return refus('pas-ta-carte', 403);\n  }\n  const maintenant = new Date().toISOString();\n  const clos", "  }\n  const maintenant = new Date().toISOString();\n  const clos"],
  ['le retour ne revient plus a celui qui a depose', SERVEUR, '    statut: r.statut, recu_le: m.recu_le ?? maintenant, retour_le: maintenant, retour_vu_le: null,', '    statut: r.statut, recu_le: m.recu_le ?? maintenant, retour_le: maintenant,'],
  ['la notification sonne la nuit', SERVEUR, '    if (dort && notificationPermise(aCotonou(maintenantMs).heure)) {', '    if (dort) {'],
  ['la notification sonne aussi pour un assistant eveille', SERVEUR, "  const dort = e.etat !== 'eveille';", '  const dort = true;'],
  ['un message normal sonne aussi', SERVEUR, "  if (v.priorite === 'pressee') {\n    if (dort && notificationPermise", "  if (true) {\n    if (dort && notificationPermise"],
  ['on repond dans le fil d un autre', SERVEUR, "    if (p.de !== moi.id && p.pour !== moi.id) return refus('pas-ton-fil', 403);\n", ''],
  ['le journal de la fonction porte l objet', SERVEUR, "  dis('pont', { de: moi.id, pour: pour.id, genre: v.genre, priorite: v.priorite, notifie });", "  dis('pont', { de: moi.id, pour: pour.id, genre: v.genre, objet: v.objet, notifie });"],
  ['le passage ne compte plus le pont', SERVEUR, '    s.pontAuPassage(moi, maintenantMs),\n', '    Promise.resolve({ nouveaux: 0, ouverts: 0, retours: 0 }),\n'],
  // la ligne de commande et le guetteur
  ['la ligne de commande marque en regardant le pont', CLI, "      return options.regarder === true ? { action: 'pont.lire', marquer: false } : { action: 'pont.lire' };", "      return { action: 'pont.lire' };"],
  ['l aide oublie pont repondre', CLI, '  pont repondre --id <id> --statut en-cours|fait|refuse|question|oui-attendu [--compte-rendu "..."]', '  pont repondre --id <id>'],
  ['le guetteur marque', GUET, "      body: JSON.stringify({ action, marquer: false }),", "      body: JSON.stringify({ action }),"],
  ['le guetteur redit un message du pont', GUET, "          const cle = `pont|${m.id}`;\n          if (vues.has(cle)) continue;\n", "          const cle = `pont|${m.id}`;\n"],
  ['le guetteur ne regarde plus le pont', GUET, "  if (!o['sans-pont']) regards.push('pont.lire');", "  if (false) regards.push('pont.lire');"],
  ['le guetteur ecrit le jeton', GUET, "const sortie = (ligne) => process.stdout.write(`${masque(ligne)}\\n`);", "const sortie = (ligne) => process.stdout.write(`${ligne} ${jetonLu}\\n`);"],
  // la base
  ['la table sans RLS', SQL, 'alter table public.assistants_pont enable row level security;\n', ''],
  ['la base oublie un statut', SQL, "  constraint assistants_pont_statut check (statut in ('depose', 'recu', 'en-cours', 'fait', 'refuse', 'question', 'oui-attendu')),", "  constraint assistants_pont_statut check (statut in ('depose', 'recu', 'en-cours', 'fait', 'refuse', 'oui-attendu')),"],
  ['la base oublie un genre', SQL, "  constraint assistants_pont_genre check (genre in ('information', 'changement', 'instruction', 'question')),", "  constraint assistants_pont_genre check (genre in ('information', 'changement', 'instruction')),"],
  ['la direction ecrit sur le pont', SQL, '-- Pas de politique INSERT, UPDATE ni DELETE', "create policy assistants_pont_ecrire on public.assistants_pont for insert to authenticated with check (public.is_souverain());\n-- Pas de politique INSERT, UPDATE ni DELETE"],
  // l ecran, la charte, l installateur
  ['le panneau n est plus sur l ecran', ECRAN, '      {(!monProfil || estSouverain) && <PontDesAssistants maintenant={maintenant} />}\n', ''],
  ['le panneau ouvert a tous', ECRAN, '      {(!monProfil || estSouverain) && <PontDesAssistants', '      {<PontDesAssistants'],
  ['un vert sur le panneau', CSS, '.pnt-pastille.est-fait { background: var(--indigo-50, #E7E8F2); color: var(--color-indigo); }', '.pnt-pastille.est-fait { background: #0A7A6C; color: white; }'],
  ['la charte oublie le pont', CHARTE, '## 23. Le pont des assistants', '## 23. Les ponts'],
  ['onyx ne telecharge plus le guetteur', ONYX, 'curl -fsSL -o guetteur-des-assistants.mjs "$DEPOT/scripts/guetteur-des-assistants.mjs"\n\n# 4.', '\n# 4.'],
];

const greffon = (panne) => ({
  name: 'panne-en-memoire',
  setup(b) {
    if (!panne || !panne.fichier.endsWith('.ts')) return;
    const cible = path.join(racine, panne.fichier).replace(/\\/g, '/');
    b.onLoad({ filter: /\.ts$/ }, (args) => {
      if (args.path.replace(/\\/g, '/') !== cible) return undefined;
      return { contents: readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').replace(panne.avant, panne.apres), loader: 'ts' };
    });
  },
});

async function lance(panne) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-pont-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  const fonction = path.join(dossier, 'assistants-maison.js');
  try {
    const f = await build({
      entryPoints: [path.join(racine, SERVEUR)],
      bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', write: false,
      external: ['npm:*'], charset: 'utf8', legalComments: 'none', logLevel: 'silent', mainFields: ['module', 'main'], plugins: [greffon(panne)],
    });
    writeFileSync(fonction, f.outputFiles[0].text);
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-le-pont.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' }, plugins: [greffon(panne)],
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    });
    return spawnSync(process.execPath, [sortie], {
      cwd: racine, encoding: 'utf8', timeout: 120_000,
      env: { ...process.env, PONT_FONCTION: fonction, ...(panne ? { PONT_PANNE: JSON.stringify(panne) } : {}) },
    });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const present = (() => { try { return readFileSync(path.join(racine, CIBLE), 'utf8').replace(/\r\n/g, '\n'); } catch { return ''; } })();
if (present !== await fichierAttendu(racine)) {
  console.log(`ECHEC ${CIBLE} a pris du retard sur le depot : node scripts/assistants-maison-serveur.mjs`);
  process.exit(1);
}
const net = await lance(null);
process.stdout.write(net.stdout ?? '');
if (net.status !== 0) { process.stderr.write(net.stderr ?? ''); process.exit(1); }
if (!prouve) process.exit(0);

let muettes = 0;
for (const [nom, fichier, avant, apres] of PANNES) {
  const texte = readFileSync(path.join(racine, fichier), 'utf8').replace(/\r\n/g, '\n');
  if (texte.split(avant).length !== 2) { muettes += 1; console.log(`MUETTE introuvable : ${nom}`); continue; }
  const r = await lance({ fichier, avant, apres });
  if (r.status === 0) { muettes += 1; console.log(`MUETTE ${nom}`); } else console.log(`CRIE  ${nom}`);
}
console.log(muettes === 0 ? `\nLa preuve tient : ${PANNES.length} pannes, le banc crie a chacune.` : `\n${muettes} panne(s) muette(s).`);
process.exit(muettes ? 1 : 0);
