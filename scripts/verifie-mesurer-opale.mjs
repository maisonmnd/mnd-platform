import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* MESURER OPALE, ÉPROUVÉ · 2 décembre 2026 (audit du Trône B10, validé par
   Yéman). La règle vit dans src/shared/mesurer-opale-pur.ts ; elle est pure.
   Le banc lit aussi l'écran (Pilotage › Les assistants, sous le livre des
   crédits), sa feuille et sa place.
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/mesurer-opale-pur.ts';
const ECRAN = 'src/apps/trone/routes/pilotage/MesurerOpale.tsx';
const ASSISTANTS = 'src/apps/trone/routes/pilotage/Assistants.tsx';
const CSS = 'src/apps/trone/routes/pilotage/mesurer-opale.css';
const PANNES = [
  ['les messages d Opale se lisent comme ceux de l automate', PUR, "  if (par === OPALE) return 'opale';", "  if (par === OPALE && !m.auto) return 'opale';"],
  ['une demande du site compte comme un message WhatsApp', PUR, "  if (m.canal === 'site') return null;\n", ''],
  ['les rendez-vous de l automate comptent pour Opale', PUR, "  if (s === 'whatsapp') return par === OPALE ? 'opale' : par === 'Perle' ? 'perle' : 'automate';", "  if (s === 'whatsapp') return par === 'Perle' ? 'perle' : 'opale';"],
  ['l Opale de l ordinateur compte pour celle du WhatsApp', PUR, "  if (s === 'assistant') return 'assistants';", "  if (s === 'assistant') return par === OPALE ? 'opale' : 'assistants';"],
  ['les numeros de l equipe comptent', PUR, 'if (!auteur || !cle || !Number.isFinite(ms) || ecartes.has(cle)) continue;', 'if (!auteur || !cle || !Number.isFinite(ms)) continue;'],
  ['une autre branche compte', PUR, 'boolean => !branchId || !b || b === branchId;', 'boolean => true;'],
  ['trente et un jours au lieu de trente', PUR, "du: jourDuSalonPlus(aujourdhui, -(JOURS_PAR_DEFAUT - 1))", 'du: jourDuSalonPlus(aujourdhui, -JOURS_PAR_DEFAUT)'],
  ['le jour se lit a Greenwich, pas a Cotonou', PUR, 'l.push({ cle, auteur, ms, jour: momentDuSalon(ms).jour,', 'l.push({ cle, auteur, ms, jour: new Date(ms).toISOString().slice(0, 10),'],
  ['une relance d Opale sans un mot d elle fait une demande', PUR, "    if (!ici.some((m) => m.auteur === 'cliente')) continue;", '    if (!ici.length) continue;'],
  ['un rappel parti tout seul passe pour une reponse', PUR, "      if (m.auteur === 'automatique') continue;\n", ''],
  ['l echange ne s arrete plus aux 24 heures de silence', PUR, 'if (k < i && l[k + 1].ms - l[k].ms > SILENCE_QUI_CLOT_UN_ECHANGE_MS) break;', 'if (false) break;'],
  ['la main de l automate passe pour celle d Opale', PUR, 'const deLOpale = !!f.opale && f.mainDeLaReception === true && Number.isFinite(tour) && mainMs <= tour + 60_000;', 'const deLOpale = !!f.opale;'],
  ['un motif d un autre mois se garde', PUR, 'const filIci = !!fil && fil.deLOpale && dans(fil.mainJour, p);', 'const filIci = !!fil && fil.deLOpale;'],
  ['la main sans un mot ne se compte pas', PUR, 'const silencieuse = filIci &&', 'const silencieuse = false &&'],
  ['le plan du meme tour passe pour une reprise', PUR, " && m.ms - t > MEME_TOUR_MS)));", ')));'],
  ['une main d il y a une heure se dit sans reprise', PUR, '    } else if (maintenantMs - t < REPRISE_AU_PLUS_MS) reprises.attente += 1;\n', '    }\n'],
  ['le taux compte les deplacements', PUR, 'Math.round((rdv.poses / demandes) * 1000) / 1000', 'Math.round((conclues / demandes) * 1000) / 1000'],
  ['un rendez-vous annule compte dans la valeur', PUR, "valeurXof: d_opale.filter((r) => r.status !== 'annulé').reduce(", 'valeurXof: d_opale.reduce('],
  ['un mois sans rendez-vous dit un cout par rendez-vous', PUR, 'parRendezVous: m.rdv.poses > 0 ? auCentimeDeCent(usd / m.rdv.poses) : null,', 'parRendezVous: m.rdv.poses > 0 ? auCentimeDeCent(usd / m.rdv.poses) : usd,'],
  ['novembre se dit compte par la table unique', PUR, "prix: mois < PREMIER_MOIS_DE_LA_TABLE_UNIQUE ? 'table-d-opale' : 'table-unique',", "prix: 'table-unique',"],
  ['l ecran lit l horloge du poste', ECRAN, 'const aujourdhui = momentDuSalon(maintenant).jour;', 'const aujourdhui = new Date().toISOString().slice(0, 10);'],
  ['les numeros d essai de l equipe comptent', ECRAN, '    ...reglageDeLAutomate(configAuto.automateWa).numerosEssai.map((n) => cleWa(n)),\n', ''],
  ['l ecran tait comment novembre a ete compte', ECRAN, "{avantLaTable.map((c) => ` ${moisDit(c.mois)} : ${NOTE_DES_PRIX[c.prix]}.`).join('')}", ''],
  ['l ecran montre un numero', ECRAN, '<span className="mop-tuile__l">Demandes</span>', '<span className="mop-tuile__l">Demandes {messages[0]?.numero}</span>'],
  ['le tableau s ouvre a toute l equipe', ASSISTANTS, '{(!monProfil || estSouverain) && <MesurerOpale maintenant={maintenant} />}', '<MesurerOpale maintenant={maintenant} />'],
  ['du cuivre en texte', CSS, '.mop-tuile__v { font: 300 34px/1.05 var(--font-serif); color: var(--color-indigo);', '.mop-tuile__v { font: 300 34px/1.05 var(--font-serif); color: var(--color-copper);'],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (prouve) {
  const propre = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8' });
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout, propre.stderr); process.exit(1); }
  const fichiers = [...new Set(PANNES.map((x) => x[1]))];
  const gardes = new Map(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let muettes = 0;
  let absentes = 0;
  try {
    for (const [nom, f, a, b] of PANNES) {
      const brut = gardes.get(f).toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`ABSENTE  ${nom} (le texte a remettre n est plus dans ${f})`); absentes++; continue; }
      const neuf = texte.replace(a, b);
      writeFileSync(path.join(racine, f), crlf ? neuf.replace(/\n/g, '\r\n') : neuf);
      const r = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8' });
      writeFileSync(path.join(racine, f), gardes.get(f));
      if (r.status === 0) { console.log(`MUETTE   ${nom}`); muettes++; } else console.log(`CRIEE    ${nom}`);
    }
  } finally {
    for (const [f, b] of gardes) writeFileSync(path.join(racine, f), b);
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f));
  console.log(`\n${PANNES.length - muettes - absentes}/${PANNES.length} fautes criees${intacts ? ', fichiers rendus intacts' : ', FICHIERS ALTERES'}.`);
  process.exit(muettes || absentes || !intacts ? 1 : 0);
}

const dossier = path.join(racine, 'node_modules/.cache', `verifie-mesurer-opale-${process.pid}`);
const sortie = path.join(dossier, 'harnais.mjs');
mkdirSync(dossier, { recursive: true });
try {
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-mesurer-opale.harnais.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: sortie,
    logLevel: 'error',
    loader: { '.css': 'empty' },
  });
  await import(pathToFileURL(sortie).href);
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
