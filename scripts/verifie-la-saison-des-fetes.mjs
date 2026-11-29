import { build } from 'esbuild';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LA SAISON DES FÊTES, ÉPROUVÉE — 29 novembre 2026.
   « Tous les lundis du mois de décembre seront ouverts exceptionnellement.
   Poser ce système comme mode de fonctionnement dans le Trône » (Yéman ;
   lundis de 08h00 à 20h30, reprise toujours le 6 janvier).
   Ce banc vérifie :
   · les trois juges du jour ouvert (la réservation `ouvertureDuJour`, le
     matin de l'équipe, la clôture du soir) : une journée de la Maison posée
     « Ouvert » ouvre un lundi, à ses heures ou à celles de la semaine ; sans
     `closed: false`, ou pour une seule personne, rien ne s'ouvre ;
   · Opale dit les ouvertures exceptionnelles des 45 jours qui viennent, et
     rien de plus sans elles ;
   · le mode : la saison de l'année, ses lundis, sa fermeture ; l'alignement
     n'ajoute que ce qui manque, respecte ce que la main a posé, ne rouvre
     jamais un lundi passé « Fermé », ne touche pas au passé ; idempotent ;
   · les copies dans les fonctions, caractère pour caractère, et les
     branchements (le Trône pose seul, la carte des Paramètres, Opale).
   `--prouve` plante des pannes dans une copie et exige que chacune fasse
   crier le banc.
   Lance : node scripts/verifie-la-saison-des-fetes.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const lis = (rel) => readFileSync(path.join(racine, rel), 'utf8');
const d = mkdtempSync(path.join(tmpdir(), 'saison-'));
const MODULES = {
  agenda: 'src/shared/agenda-pur.ts',
  saison: 'src/shared/saison-des-fetes-pur.ts',
  matin: 'src/shared/equipe-du-matin-pur.ts',
  cloture: 'src/shared/cloture-du-jour-pur.ts',
  opale: 'src/shared/opale-pur.ts',
};
const COPIES = [
  ['agenda-pur', MODULES.agenda, ['demande-submit', 'whatsapp-automate']],
  ['equipe-du-matin', MODULES.matin, ['equipe-du-matin']],
  ['cloture-du-jour', MODULES.cloture, ['cloture-du-jour']],
  ['opale', MODULES.opale, ['whatsapp-automate']],
];
const BRANCHEMENTS = [
  ['le Trône pose la saison seul', 'src/apps/trone/shell/Shell.tsx', /^\s*useSaisonDesFetes\(\);/m],
  ['la carte des Paramètres', 'src/apps/trone/routes/systeme/Parametres.tsx', /<SaisonDesFetesCarte \/>/],
  ['le crochet suit la règle pure', 'src/apps/trone/shell/useSaisonDesFetes.ts', /alignementDeLaSaison\(\{ aujourdhui: jourISO\(\), mode, exceptions: exceptions \?\? \[\] \}\)/],
  ['le crochet attend ce qui est descendu', 'src/apps/trone/shell/useSaisonDesFetes.ts', /documentDescendu\('mnd_settings'\) \|\| !documentDescendu\('mnd_horaires_exceptions'\)/],
  ['Opale reçoit les ouvertures', 'supabase/functions/whatsapp-automate/index.ts', /heures: heuresDites\(Array\.isArray\(semaine\) \? semaine : \[\], Array\.isArray\(exceptions\) \? exceptions : \[\], aujourdhui\)/],
];
const entre = (s, nom) => {
  const a = s.indexOf(`/* ⟨${nom}⟩ */`);
  const b = s.indexOf(`/* ⟨/${nom}⟩ */`);
  return a < 0 || b < 0 ? null : s.slice(a, b);
};

/* Les sources importées par les modules, recopiées dans le dossier d'essai. */
function sourcesDe(depart, textes) {
  const vus = {};
  const suit = (rel) => {
    if (vus[rel] !== undefined) return;
    const texte = textes[rel] ?? lis(rel);
    vus[rel] = texte;
    for (const m of texte.matchAll(/from '(\.[^']+)'/g)) {
      const cible = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
      for (const ext of ['.ts', '.tsx', '/index.ts']) {
        if (existsSync(path.join(racine, cible + ext))) { suit(cible + ext); break; }
      }
    }
  };
  for (const r of depart) suit(r);
  return vus;
}

async function charge(textes, nom) {
  const dossier = path.join(d, nom);
  for (const [rel, texte] of Object.entries(sourcesDe(Object.values(MODULES), textes))) {
    const f = path.join(dossier, rel);
    mkdirSync(path.dirname(f), { recursive: true });
    writeFileSync(f, texte);
  }
  const entree = path.join(dossier, 'entree.ts');
  writeFileSync(entree, [
    `export { ouvertureDuJour } from './${MODULES.agenda.replace(/\.ts$/, '')}';`,
    `export * from './${MODULES.saison.replace(/\.ts$/, '')}';`,
    `export { ouvertureDuMatin } from './${MODULES.matin.replace(/\.ts$/, '')}';`,
    `export { laMaisonEstFermee } from './${MODULES.cloture.replace(/\.ts$/, '')}';`,
    `export { heuresDites } from './${MODULES.opale.replace(/\.ts$/, '')}';`,
  ].join('\n'));
  const out = path.join(dossier, 'entree.mjs');
  await build({ entryPoints: [entree], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href);
}

/* La semaine de la Maison, telle qu'en base le 29 novembre 2026. */
const SEMAINE = [
  { key: 'lun', open: '08h00', close: '19h00', closed: true },
  { key: 'mar', open: '08h00', close: '20h30', closed: false },
  { key: 'mer', open: '08h00', close: '20h30', closed: false },
  { key: 'jeu', open: '08h00', close: '20h30', closed: false },
  { key: 'ven', open: '08h00', close: '20h30', closed: false },
  { key: 'sam', open: '09h00', close: '20h00', closed: false },
  { key: 'dim', open: '10h00', close: '16h00', closed: true },
];
/* La fermeture de janvier 2027, posée le 6 novembre (identifiants à elle). */
const JANVIER = [1, 2, 3, 4, 5].map((j) => ({ id: `hx-main-${j}`, date: `2027-01-0${j}`, note: 'Fermeture annuelle', open: '', close: '', closed: true }));

function epreuves(m, textes) {
  const echecs = [];
  const dit = (nom, attendu, obtenu) => {
    if (JSON.stringify(attendu) !== JSON.stringify(obtenu)) echecs.push(`${nom} : attendu ${JSON.stringify(attendu)}, obtenu ${JSON.stringify(obtenu)}`);
  };
  const vrai = (nom, ok) => { if (!ok) echecs.push(nom); };
  const lundi = '2026-12-07';
  const ouvre = { date: lundi, open: '08h00', close: '20h30', closed: false };

  /* ── Les trois juges ── */
  dit('un lundi sans journée reste fermé', true, m.ouvertureDuJour(lundi, SEMAINE, []).closed);
  dit('un lundi posé « Ouvert » s’ouvre à ses heures', { closed: false, openMin: 480, closeMin: 1230 }, m.ouvertureDuJour(lundi, SEMAINE, [ouvre]));
  dit('sans heures, celles notées pour le lundi', { closed: false, openMin: 480, closeMin: 1140 }, m.ouvertureDuJour(lundi, SEMAINE, [{ date: lundi, closed: false }]));
  dit('sans closed:false, rien ne s’ouvre', true, m.ouvertureDuJour(lundi, SEMAINE, [{ date: lundi, open: '08h00', close: '20h30' }]).closed);
  dit('la journée d’une seule personne n’ouvre pas la Maison', true, m.ouvertureDuJour(lundi, SEMAINE, [{ ...ouvre, staffId: 'p1' }]).closed);
  dit('un mardi ordinaire ne bouge pas', { closed: false, openMin: 480, closeMin: 1230 }, m.ouvertureDuJour('2026-12-08', SEMAINE, [ouvre]));
  dit('la fermeture de janvier ferme toujours', true, m.ouvertureDuJour('2027-01-05', SEMAINE, JANVIER).closed);
  dit('la reprise le 6 janvier', false, m.ouvertureDuJour('2027-01-06', SEMAINE, JANVIER).closed);
  dit('sans semaine connue, fermé même posé « Ouvert »', true, m.ouvertureDuJour(lundi, [], [ouvre]).closed);
  dit('le matin : un lundi posé « Ouvert » reçoit sa journée', 480, m.ouvertureDuMatin(SEMAINE, [ouvre], lundi));
  dit('le matin : un lundi ordinaire, rien', null, m.ouvertureDuMatin(SEMAINE, [], lundi));
  dit('le matin : la journée d’une personne n’ouvre rien', null, m.ouvertureDuMatin(SEMAINE, [{ ...ouvre, staffId: 'p1' }], lundi));
  dit('le soir : un lundi posé « Ouvert » se clôture', false, m.laMaisonEstFermee(lundi, SEMAINE, [ouvre]));
  dit('le soir : un lundi ordinaire est fermé', true, m.laMaisonEstFermee(lundi, SEMAINE, []));
  dit('le soir : la fermeture de janvier', true, m.laMaisonEstFermee('2027-01-04', SEMAINE, JANVIER));

  /* ── Opale ── */
  const sans = m.heuresDites(SEMAINE);
  dit('Opale, sans ouvertures : la semaine seule', 7, sans.length);
  dit('Opale, sans date : la semaine seule', sans, m.heuresDites(SEMAINE, [ouvre]));
  const avec = m.heuresDites(SEMAINE, [ouvre, { date: '2026-12-08', closed: false, open: '08h00', close: '22h00' }, { date: '2027-03-01', closed: false }], '2026-11-29');
  dit('Opale dit le lundi 7 décembre', 'lundi 7 décembre : ouverture exceptionnelle de 8 h à 20 h 30', avec[7]);
  dit('Opale ne dit que les jours que la semaine ferme, dans les 45 jours', 8, avec.length);

  /* ── Le mode ── */
  const mode = m.saisonLue(undefined);
  dit('le mode par défaut', { actif: true, lundisDeDecembre: { actif: true, open: '08h00', close: '20h30' }, fermeture: { actif: true, du: 1, au: 5 } }, mode);
  dit('la reprise le 6 janvier', 6, m.repriseDeLaSaison(mode));
  dit('la saison de novembre', 2026, m.anneeDeLaSaison('2026-11-29'));
  dit('la saison de janvier', 2026, m.anneeDeLaSaison('2027-01-03'));
  dit('aucune saison en juin', null, m.anneeDeLaSaison('2026-06-01'));
  const journees = m.journeesDeLaSaison(2026, mode);
  dit('les lundis de décembre 2026', ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'], journees.filter((j) => j.closed === false).map((j) => j.date));
  dit('la fermeture de janvier 2027', ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'], journees.filter((j) => j.closed === true).map((j) => j.date));
  vrai('les lundis portent leurs heures et leur note', journees.filter((j) => j.closed === false).every((j) => j.open === '08h00' && j.close === '20h30' && j.note === m.NOTE_DES_LUNDIS && j.id === `${m.PREFIXE_DU_MODE}${j.date}`));

  const a1 = m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode, exceptions: JANVIER });
  dit('aujourd’hui : les quatre lundis seulement (janvier est déjà posé à la main)', ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'], a1.ajouter.map((j) => j.date));
  dit('rien à retirer ni à modifier', [[], []], [a1.retirer, a1.modifier]);
  const apres = [...JANVIER, ...a1.ajouter];
  dit('idempotent', { ajouter: [], retirer: [], modifier: [] }, m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode, exceptions: apres }));
  const fermeALaMain = apres.map((x) => (x.date === '2026-12-14' ? { ...x, closed: true, open: '', close: '' } : x));
  dit('un lundi passé « Fermé » à la main n’est pas rouvert', { ajouter: [], retirer: [], modifier: [] }, m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode, exceptions: fermeALaMain }));
  const coupe = m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode: { ...mode, lundisDeDecembre: { ...mode.lundisDeDecembre, actif: false } }, exceptions: fermeALaMain });
  dit('lundis coupés : le mode retire ses lundis ouverts, garde celui fermé à la main', ['hx-fetes-2026-12-07', 'hx-fetes-2026-12-21', 'hx-fetes-2026-12-28'], coupe.retirer.sort());
  const toutCoupe = m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode: { ...mode, actif: false }, exceptions: apres });
  vrai('mode coupé : jamais la fermeture posée à la main', !toutCoupe.retirer.some((id) => id.startsWith('hx-main-')));
  const heures = m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode: { ...mode, lundisDeDecembre: { actif: true, open: '09h00', close: '20h00' } }, exceptions: apres });
  dit('les heures changées suivent sur les lundis du mode', 4, heures.modifier.filter((x) => x.open === '09h00' && x.close === '20h00').length);
  const milieu = m.alignementDeLaSaison({ aujourdhui: '2026-12-15', mode, exceptions: JANVIER });
  dit('le passé ne bouge plus', ['2026-12-21', '2026-12-28'], milieu.ajouter.map((j) => j.date));
  const janvier = m.alignementDeLaSaison({ aujourdhui: '2027-01-03', mode, exceptions: [] });
  dit('en janvier, les derniers jours fermés seulement', ['2027-01-03', '2027-01-04', '2027-01-05'], janvier.ajouter.map((j) => j.date));
  dit('en juin, rien', { ajouter: [], retirer: [], modifier: [] }, m.alignementDeLaSaison({ aujourdhui: '2026-06-01', mode, exceptions: [] }));
  const personne = m.alignementDeLaSaison({ aujourdhui: '2026-11-29', mode, exceptions: [...JANVIER, { id: 'hx-p', date: '2026-12-07', staffId: 'p1', closed: true }] });
  vrai('la journée d’une personne n’empêche pas le lundi de la Maison', personne.ajouter.some((j) => j.date === '2026-12-07'));

  /* ── Copies et branchements ── */
  for (const [repere, source, fonctions] of COPIES) {
    const juge = entre(textes[source], repere);
    vrai(`${source} porte ses repères ${repere}`, !!juge);
    for (const f of fonctions) vrai(`${f} porte la copie de ${repere}`, entre(textes[`supabase/functions/${f}/index.ts`], repere) === juge);
  }
  for (const [nom, rel, motif] of BRANCHEMENTS) vrai(`branché : ${nom}`, motif.test(textes[rel]));
  return echecs;
}

function lesTextes() {
  const t = {};
  for (const r of Object.values(MODULES)) t[r] = lis(r);
  for (const [, , fonctions] of COPIES) for (const f of fonctions) t[`supabase/functions/${f}/index.ts`] = lis(`supabase/functions/${f}/index.ts`);
  for (const [, rel] of BRANCHEMENTS) t[rel] = lis(rel);
  return t;
}

const PANNES = [
  ['la réservation n’ouvre plus le lundi', MODULES.agenda, '    if (!ex || ex.closed !== false) return FERME;', '    return FERME;'],
  ['n’importe quelle journée ouvre', MODULES.agenda, '    if (!ex || ex.closed !== false) return FERME;', '    if (!ex) return FERME;'],
  ['le matin ignore l’ouverture', MODULES.matin, '  if (h.closed === true && !(ex && ex.closed === false)) return null;', '  if (h.closed === true) return null;'],
  ['le soir ignore l’ouverture', MODULES.cloture, '  if (j.closed) return ex?.closed !== false;', '  if (j.closed) return true;'],
  ['Opale tait les ouvertures', MODULES.opale, '  return [...base, ...ouvertures];', '  return base;'],
  ['le mode écrase ce que la main a posé', MODULES.saison, '  const ajouter = [...voulues.values()].filter((j) => aVenir(j.date) && !deLaMaison.has(j.date));', '  const ajouter = [...voulues.values()].filter((j) => aVenir(j.date));'],
  ['le mode rouvre un lundi fermé à la main', MODULES.saison, "    .filter((x) => !(x.closed === true && new Date(`${x.date}T12:00:00Z`).getUTCMonth() === 11))\n", ''],
  ['le mode touche au passé', MODULES.saison, '  const aVenir = (date: string) => date >= o.aujourdhui;', '  const aVenir = (date: string) => date.length > 0;'],
  ['la reprise au 5', MODULES.saison, 'export const repriseDeLaSaison = (mode: SaisonDesFetes): number => mode.fermeture.au + 1;', 'export const repriseDeLaSaison = (mode: SaisonDesFetes): number => mode.fermeture.au;'],
  ['le Trône ne pose plus la saison', 'src/apps/trone/shell/Shell.tsx', '  useSaisonDesFetes();', '  // useSaisonDesFetes();'],
  ['une copie de la réservation s’écarte', 'supabase/functions/whatsapp-automate/index.ts', '    if (!ex || ex.closed !== false) return FERME;', '    return FERME;'],
];

let code = 0;
try {
  const textes = lesTextes();
  const passe = async (t, nom) => epreuves(await charge(t, nom), t);
  const echecs = await passe(textes, 'depot');
  if (echecs.length) {
    console.error(`ÉCHEC — ${echecs.length} épreuve(s) :`);
    for (const e of echecs) console.error(`  · ${e}`);
    code = 1;
  } else {
    console.log('La saison des fêtes : toutes les épreuves passent.');
  }
  if (process.argv.includes('--prouve') && code === 0) {
    let crie = 0;
    for (const [i, [nom, rel, brutAvant, brutApres]] of PANNES.entries()) {
      const crlf = !textes[rel].includes(brutAvant) && textes[rel].includes(brutAvant.replace(/\n/g, '\r\n'));
      const avant = crlf ? brutAvant.replace(/\n/g, '\r\n') : brutAvant;
      const apres = crlf ? brutApres.replace(/\n/g, '\r\n') : brutApres;
      if (!textes[rel].includes(avant)) { console.error(`  panne introuvable : ${nom}`); code = 1; continue; }
      const t = { ...textes, [rel]: textes[rel].replace(avant, apres) };
      let e;
      try { e = await passe(t, `panne-${i}`); } catch (err) { e = [String(err)]; }
      if (e.length) crie++; else { console.error(`  la panne « ${nom} » passe sans bruit`); code = 1; }
    }
    console.log(`--prouve : ${crie}/${PANNES.length} pannes font crier le banc.`);
  }
} finally {
  rmSync(d, { recursive: true, force: true });
}
process.exit(code);
