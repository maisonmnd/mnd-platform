import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import {
  clePriveeDepuisPem, clePubliqueDe, depotQuiContient, dossiersOneDrive, empreinte, estSous, genereLaPaire,
  lisLaCleDeSecours, ouvreUnBloc, phraseAuHasard, scelleUnBloc,
} from './sauvegarde-commun.mjs';

/* LA CLÉ DES SAUVEGARDES (26 novembre 2026). Un geste, UNE FOIS.

     node scripts/sauvegarde-cle.mjs genere      la paire de la Maison
     node scripts/sauvegarde-cle.mjs empreinte   l'empreinte de la clé posée

   La clé PUBLIQUE scelle chaque nuit ; elle peut se montrer à tous.
   La clé PRIVÉE rouvre ; sans elle, aucune sauvegarde ne s'ouvre, ni pour
   Supabase, ni pour personne. Elle s'écrit dans %USERPROFILE%\.mnd, JAMAIS
   dans le dépôt (public) ni dans OneDrive (c'est là que dorment les
   archives : la clé et le coffre ne vivent pas ensemble). Elle est chiffrée
   par une phrase : MND_SAUVEGARDE_PHRASE, sinon demandée sans écho, sinon
   tirée au hasard (25 signes) et écrite seulement sur la fiche de secours.

   LA FICHE DE SECOURS (sauvegarde-fiche-de-secours.txt) porte la clé privée
   en 17 groupes de 4 signes, et la phrase : elle s'imprime (ou se recopie à
   la main), se range hors du PC, puis s'efface du disque. Rien de secret ne
   s'affiche jamais à l'écran. Une clé déjà posée ne se remplace pas : les
   archives déjà faites deviendraient illisibles. */

const MAISON = path.join(os.homedir(), '.mnd');
export const NOMS = {
  privee: 'sauvegarde-cle-privee.pem',
  publique: 'sauvegarde-cle-publique.pem',
  fiche: 'sauvegarde-fiche-de-secours.txt',
};

/** Le dossier des clés : ni dans OneDrive, ni dans un dépôt git. */
export function verifieLeDossierDesCles(dossier, env = process.env) {
  const abs = path.resolve(dossier);
  if (dossiersOneDrive(env).some((o) => estSous(abs, o, path.sep))) {
    throw new Error(`la clé privée ne s'écrit jamais dans OneDrive (${abs}) : c'est là que dorment les archives.`);
  }
  const depot = depotQuiContient(abs);
  if (depot) throw new Error(`la clé privée ne s'écrit jamais dans un dépôt de code (${depot}).`);
  return abs;
}

function demandeSansEcho(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const rl = readline.createInterface({ input: process.stdin, output: new Writable({ write(_c, _e, cb) { cb(); } }), terminal: true });
    rl.question('', (r) => { rl.close(); process.stdout.write('\n'); resolve(r); });
  });
}

async function laPhrase(env, tty) {
  if (env.MND_SAUVEGARDE_PHRASE) return { phrase: env.MND_SAUVEGARDE_PHRASE, tiree: false };
  if (tty) {
    const a = await demandeSansEcho('Phrase de la clé (douze signes au moins, rien ne s\'affiche) : ');
    const b = await demandeSansEcho('La même, une seconde fois : ');
    if (a !== b) throw new Error('les deux phrases diffèrent.');
    return { phrase: a, tiree: false };
  }
  return { phrase: phraseAuHasard(), tiree: true };
}

function laFiche({ secours, phrase, tiree, empreinteDeLaCle, quand }) {
  return [
    'MAISON MND · CLÉ DE SECOURS DES SAUVEGARDES',
    '',
    `Faite le ${quand}. Empreinte de la clé : ${empreinteDeLaCle.match(/.{4}/g).join(' ')}`,
    '',
    'LA CLÉ PRIVÉE (17 groupes de 4 signes ; le dernier groupe est un contrôle) :',
    '',
    `    ${secours.split(' ').slice(0, 9).join(' ')}`,
    `    ${secours.split(' ').slice(9).join(' ')}`,
    '',
    tiree ? `LA PHRASE du fichier sauvegarde-cle-privee.pem :  ${phrase}` : 'LA PHRASE du fichier sauvegarde-cle-privee.pem : celle que vous avez choisie.',
    '',
    'Cette feuille ouvre TOUTES les sauvegardes de la Maison. Sans elle (ou sans',
    'le fichier de la clé et sa phrase), aucune sauvegarde ne peut être rouverte,',
    'par personne.',
    '',
    '1. Imprimez cette feuille (ou recopiez-la à la main, lisiblement).',
    '2. Rangez-la avec les papiers importants, hors du salon si possible.',
    '3. Copiez le fichier sauvegarde-cle-privee.pem sur une clé USB rangée à part.',
    '4. Effacez ce fichier-ci du PC.',
    '',
    'Pour rouvrir une sauvegarde avec cette feuille :',
    '  MND_SAUVEGARDE_CLE_DE_SECOURS="<les 17 groupes>" node scripts/sauvegarde-restaure.mjs verifie <archive>',
    '',
  ].join('\r\n');
}

export async function genere({ dossier = MAISON, env = process.env, dis = console.log, tty = !!process.stdin.isTTY } = {}) {
  const abs = verifieLeDossierDesCles(dossier, env);
  mkdirSync(abs, { recursive: true });
  const chemins = Object.fromEntries(Object.entries(NOMS).map(([k, v]) => [k, path.join(abs, v)]));
  if (existsSync(chemins.privee) || existsSync(chemins.publique)) {
    throw new Error(`une clé est déjà posée dans ${abs} : la remplacer rendrait illisibles les sauvegardes déjà faites. Rien n'a été touché.`);
  }
  const { phrase, tiree } = await laPhrase(env, tty);
  const paire = genereLaPaire(phrase);
  /* L'essai avant d'écrire : la clé privée relue avec sa phrase, et avec la
     clé de secours, rouvre ce que la publique a scellé. */
  const essai = scelleUnBloc(clePubliqueDe(paire.publique), Buffer.from('essai'));
  if (ouvreUnBloc(essai, clePriveeDepuisPem(paire.privee, phrase)).toString() !== 'essai'
    || ouvreUnBloc(essai, lisLaCleDeSecours(paire.secours)).toString() !== 'essai') {
    throw new Error('la clé générée ne rouvre pas ce qu\'elle scelle : rien n\'a été écrit.');
  }
  writeFileSync(chemins.privee, paire.privee, { flag: 'wx', mode: 0o600 });
  writeFileSync(chemins.publique, paire.publique, { flag: 'wx' });
  writeFileSync(chemins.fiche, laFiche({
    secours: paire.secours, phrase, tiree, empreinteDeLaCle: paire.empreinte,
    quand: new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Porto-Novo' }),
  }), { flag: 'wx', mode: 0o600 });
  dis('La clé des sauvegardes est posée.');
  dis(`  clé publique (scelle chaque nuit)   ${chemins.publique}`);
  dis(`  clé privée (chiffrée par la phrase) ${chemins.privee}`);
  dis(`  fiche de secours (à imprimer)       ${chemins.fiche}`);
  dis(`  empreinte                           ${paire.empreinte.match(/.{4}/g).join(' ')}`);
  dis('');
  dis('À FAIRE, UNE FOIS, PAR YÉMAN :');
  dis('  1. Imprimer la fiche de secours (ou la recopier à la main) et la ranger hors du PC.');
  dis('  2. Copier sauvegarde-cle-privee.pem sur une clé USB rangée à part.');
  dis('  3. Effacer ensuite la fiche du PC.');
  dis('  Sans cette clé, les sauvegardes sont illisibles pour tout le monde.');
  if (tiree) dis('  (La phrase a été tirée au hasard : elle n\'est écrite que sur la fiche.)');
  return { chemins, empreinte: paire.empreinte };
}

export function montreLEmpreinte({ dossier = MAISON, dis = console.log } = {}) {
  const f = path.join(dossier, NOMS.publique);
  if (!existsSync(f)) throw new Error(`aucune clé publique dans ${dossier}.`);
  const e = empreinte(clePubliqueDe(readFileSync(f, 'utf8')));
  dis(`Empreinte de la clé publique : ${e.match(/.{4}/g).join(' ')}`);
  return e;
}

export async function principal(argv = process.argv.slice(2), env = process.env) {
  const i = argv.indexOf('--dossier');
  const dossier = i >= 0 ? argv[i + 1] : (env.MND_SAUVEGARDE_CLES ?? MAISON);
  try {
    if (argv[0] === 'genere') { await genere({ dossier, env }); return 0; }
    if (argv[0] === 'empreinte') { montreLEmpreinte({ dossier }); return 0; }
    throw new Error('action : genere ou empreinte.');
  } catch (e) {
    console.error(`ÉCHEC  ${e?.message ?? e}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await principal();
}
