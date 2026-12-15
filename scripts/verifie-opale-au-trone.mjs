import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CIBLE, fichierAttendu } from './assistants-maison-serveur.mjs';

/* OPALE AU TRONE, EPROUVEE - 15 decembre 2026, sur le modele de verifie-le-pont.mjs.
   `node scripts/verifie-opale-au-trone.mjs` : le fichier de la fonction assistants-maison doit etre
   a jour avec le depot, puis le harnais (verifie-opale-au-trone.harnais.ts) tourne : le module pur,
   la fonction regroupee depuis les sources du moment contre une base et un Claude simules, le cablage.
   `--prouve` : chaque panne est posee EN MEMOIRE (les modules par un greffon d esbuild, les textes lus
   par le harnais), jamais sur le disque du depot. Le banc doit crier a chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const PUR = 'src/shared/opale-au-trone-pur.ts';
const SERVEUR = 'scripts/serveur/assistants-maison.ts';
const SQL = 'supabase/migrations/0292_opale_au_trone.sql';
const ECRAN = 'src/apps/trone/routes/pilotage/ConsigneAuxAssistants.tsx';
const CHARTE = 'docs/ASSISTANTS.md';

const PANNES = [
  // ce que la cliente recoit (15 decembre 2026)
  ['sent lu comme aucun message', SERVEUR, "    return pourClaude(resultatDuGeste(avecLeDit(c), 'deplace', { ...l.data, numero: chaine(l.data.numeroAPrevenir) || chaine(fiche?.phone) }));", '    return pourClaude(avecLeDit(c));'],
  ['la consigne d Opale tait la confirmation', PUR, ' ; redis-le tel quel, sans rien promettre ni nier d’autre.', '.'],
  ['un refus dit ce qui part', PUR, '  if (reste.ok !== true) return reste;\n', ''],
  ['la phrase promet a tout rendez-vous', PUR, '  const rien = etat ? aucuneConfirmationSeule(etat) : null;', '  const rien = null;'],
  ['une decochee promet une confirmation', PUR, "  if (r.sansConfirmation === true) return 'Aucune confirmation ne part seule : la Maison la prévient elle-même.';", ''],
  ['une place ferme se croit en attente', PUR, '  if (marquee(r.attenduJusquAu) && !ferme)', '  if (marquee(r.attenduJusquAu))'],
  ['le deplacement ignore la fiche', SERVEUR, " || chaine(fiche?.phone) }));", ' }));'],
  ['deja posee dit rien n a change', PUR, "    if (geste === 'pose') return 'Le rendez-vous est déjà posé : sa confirmation suit son cours.';", ''],
  // le cerveau pur
  ['un envoi programme se prend au Trone', PUR, '  if (c.pour !== OPALE_AU_TRONE || estUnEnvoiProgramme(c.texte)) return false;', '  if (c.pour !== OPALE_AU_TRONE) return false;'],
  ['les essais sans limite', PUR, '  if (essais >= ESSAIS_AU_TRONE_AU_PLUS) return false;\n', ''],
  ['une consigne lue par l ordinateur se prend', PUR, "  if (c.statut === 'lue') return Number.isFinite(prise) && maintenantMs - prise >= BAIL_DU_TRONE_MS;", "  if (c.statut === 'lue') return !Number.isFinite(prise) || maintenantMs - prise >= BAIL_DU_TRONE_MS;"],
  ['le bail oublie', PUR, "  if (c.statut === 'envoyee' || c.statut === 'passee') return !Number.isFinite(prise) || maintenantMs - prise >= BAIL_DU_TRONE_MS;", "  if (c.statut === 'envoyee' || c.statut === 'passee') return true;"],
  ['l ordinateur lit ce que le Trone allume tient', PUR, '  return troneAllume || maintenantMs - prise < BAIL_DU_TRONE_MS;', '  return maintenantMs - prise < BAIL_DU_TRONE_MS;'],
  ['eteinte par defaut', PUR, '  return { actif: actif !== false };', '  return { actif: actif === true };'],
  ['un numero passe dans la reponse', PUR, "  if (porteUnNumero(reponse)) return { ok: false, motif: 'jamais un numéro de téléphone dans la réponse' };\n", ''],
  ['passer a soi-meme ou a un inconnu', PUR, "const PASSABLES = ['grenat', 'topaze', 'perle', 'jade', 'onyx'];", "const PASSABLES = ['grenat', 'topaze', 'perle', 'jade', 'onyx', 'opale', 'lapis'];"],
  ['la place ignore sa propre place', PUR, '  const sans = agendaSansLeRdv(agenda, maitre, sauf);\n  const duJour = occupesDuJour(sans.occupes, p.date);', '  const sans = agenda;\n  const duJour = occupesDuJour(sans.occupes, p.date);'],
  ['la place ignore les rendez-vous du maitre', PUR, '  const occupe = chevauchent.some((a) => bloqueLaVenue(maitre, lourde, a, duree))', '  const occupe = false'],
  ['un outil pour envoyer un message', PUR, "export const NOMS_DES_OUTILS = [\n  'chercher_fiche',", "export const NOMS_DES_OUTILS = [\n  'envoyer_message', 'chercher_fiche',"],
  ['la consigne de Claude oublie l interdit', PUR, "'CE QUE TU NE FAIS JAMAIS : envoyer un message", "'CE QUE TU PEUX FAIRE : envoyer un message"],
  // la fonction
  ['la fonction garde son ancienne version', SERVEUR, "const VERSION = '2026-12-15-c · Opale au Trône", "const VERSION = '2026-12-15-a · Opale au Trône"],
  ['un assistant ouvre le tour', SERVEUR, "      if (!p || (p.genre !== 'cron' && p.genre !== 'souverain')) {", '      if (!p) {'],
  ['la cle refusee ne se note plus', SERVEUR, "        if (recue) noteLeRefus('assistants-maison', service, recue);\n", ''],
  ['eteinte ignoree', SERVEUR, "  if (!reglageDOpaleAuTrone(reglages).actif) return rendu({ opale: 'eteinte' });\n", ''],
  ['le plafond oublie', SERVEUR, '  if (p.auPlafond) {', '  if (false) {'],
  ['plus de deux consignes par passage', SERVEUR, '.filter((l) => seprendAuTrone(vue(l), ms)).slice(0, CONSIGNES_PAR_PASSAGE);', '.filter((l) => seprendAuTrone(vue(l), ms));'],
  ['les consignes tombees ne sont plus rendues', SERVEUR, "  for (const l of aRendre) await consigneRepondre(s, moi, { id: l.id, statut: 'en-attente', reponse: REPONSE_DU_TRONE_QUI_REND });\n", ''],
  ['la prise sans condition', SERVEUR, ".eq('id', l.id).eq('pour', OPALE_AU_TRONE).eq('statut', l.statut);", ".eq('id', l.id).eq('pour', OPALE_AU_TRONE);"],
  ['un geste fait se rejoue', SERVEUR, '  if (e.gestes.length > 0 || essais >= ESSAIS_AU_TRONE_AU_PLUS) {', '  if (essais >= ESSAIS_AU_TRONE_AU_PLUS) {'],
  ['le Defaire sur une consigne en attente', SERVEUR, "const defaire = fin.statut === 'faite' && e.gestes.length ? e.gestes : undefined;", 'const defaire = e.gestes.length ? e.gestes : undefined;'],
  ['le compte n est plus ecrit', SERVEUR, '  await compteDOpaleAuTrone(s, usages);\n', ''],
  ['plus de relance sans outil', SERVEUR, '      if (relance || contenu.length === 0) { panne = \'sans-fin\'; break; }', "      if (true) { panne = 'sans-fin'; break; }"],
  ['le deplacement ne juge plus la place', SERVEUR, '    if (!place.ok) return refusPourClaude(place.erreur, { heuresLibres: heuresLibresDuMaitre(lu.agenda, maitre, date, dureeMin, sauf, ms) });\n    const c = await enJson(await rdvDeplacer(', '    const c = await enJson(await rdvDeplacer('],
  ['un deplacement ne se signe plus equipe', SERVEUR, "  const signeEquipe = d.signe === 'equipe';", '  const signeEquipe = false;'],
  ['la journee lue donne le nom de famille', SERVEUR, 'cliente: prenomSeul(l.data.clientName),', 'cliente: l.data.clientName,'],
  ['l ordinateur ne filtre plus', SERVEUR, '.filter((l) => !estOpale || !tenueParLeTrone(', '.filter((l) => true || !tenueParLeTrone('],
  ['l ordinateur garde la prise du Trone', SERVEUR, "update({ statut: 'lue', lue_le: maintenant, au_trone_le: null })", "update({ statut: 'lue', lue_le: maintenant })"],
  ['le travail n est plus en fond', SERVEUR, '  if (d.attendre === true || !enFond(travail))', '  if (true)'],
  // la base
  ['la fonction de la base ouverte a tous', SQL, 'revoke execute on function public.opale_au_trone_a_du_travail() from public, anon, authenticated;\n', ''],
  ['le cron toutes les cinq minutes', SQL, "select cron.schedule('opale-au-trone', '* * * * *',", "select cron.schedule('opale-au-trone', '*/5 * * * *',"],
  ['la base appelle pour un envoi programme', SQL, "              and ltrim(c.texte) not like 'Envoi programmé%'\n", ''],
  ['la base attend un autre bail', SQL, "(c.au_trone_le is null or c.au_trone_le < now() - interval '5 minutes'))", "(c.au_trone_le is null or c.au_trone_le < now() - interval '15 minutes'))"],
  ['la base compte trois essais', SQL, 'coalesce(c.au_trone_essais, 0) < 2', 'coalesce(c.au_trone_essais, 0) < 3'],
  // l ecran, la charte
  ['l interrupteur quitte l ecran', ECRAN, 'data-consigne="au-trone"', 'data-consigne="autre"'],
  ['la charte oublie Opale au Trone', CHARTE, '## 24. Opale au Trône', '## 24. Opale'],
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
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-opale-au-trone-'));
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
      entryPoints: [path.join(racine, 'scripts/verifie-opale-au-trone.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' }, plugins: [greffon(panne)],
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    });
    return spawnSync(process.execPath, [sortie], {
      cwd: racine, encoding: 'utf8', timeout: 120_000,
      env: { ...process.env, OPALE_FONCTION: fonction, ...(panne ? { OPALE_PANNE: JSON.stringify(panne) } : {}) },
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
