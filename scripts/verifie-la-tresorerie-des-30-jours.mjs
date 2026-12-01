import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* LA TRÉSORERIE DES 30 JOURS, ÉPROUVÉE · 1er décembre 2026 (audit du Trône B8,
   validé par Yéman). Les règles vivent dans src/shared/position-de-la-maison-
   pur.ts, rapprochement-mtn-pur.ts et tresorerie-30-jours-pur.ts ; elles sont
   pures. Le banc lit aussi l'écran (Finances › La trésorerie), ses lectures
   et sa place au registre des routes.
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const POSITION = 'src/shared/position-de-la-maison-pur.ts';
const RAPPROCHEMENT = 'src/shared/rapprochement-mtn-pur.ts';
const TRESORERIE = 'src/shared/tresorerie-30-jours-pur.ts';
const ECRAN = 'src/apps/trone/routes/finances/Tresorerie.tsx';
const DONNEES = 'src/apps/trone/routes/finances/tresorerie-donnees.ts';
const ROUTES = 'src/apps/trone/routes/index.tsx';
const CSS = 'src/apps/trone/routes/finances/tresorerie.css';
const PANNES = [
  ['la carte sombre delavee (degrade et opacite)', CSS, '  background: var(--color-indigo); color: var(--color-ivoire);', '  background: var(--grad-indigo); opacity: 0.85; color: var(--color-ivoire);'],
  ['du cuivre en texte sur la carte', CSS, '.trs-courbe__etiquette { font-family: var(--font-sans); font-size: 11.5px; fill: var(--color-ivoire); }', '.trs-courbe__etiquette { font-family: var(--font-sans); font-size: 11.5px; fill: var(--copper-200); }'],
  ['le compte de collecte compte deux fois (lu et son tiroir)', POSITION, '    else if (mtn && collecteLue) pourquoiHors =', '    else if (false) pourquoiHors ='],
  ['une caisse discrete fermee montre son solde', POSITION, '      montant: cache ? null : Math.round(t.solde * 100) / 100,', '      montant: Math.round(t.solde * 100) / 100,'],
  ['un tiroir en dollars s additionne aux francs', POSITION, '    if (t.devise !== o.devise) pourquoiHors =', '    if (false) pourquoiHors ='],
  ['l argent a rapprocher entre dans le total', POSITION, 'devise: o.devise, lignes, totalXof: Math.round(totalXof), parPoche,', 'devise: o.devise, lignes, totalXof: Math.round(totalXof) + o.aPart.reduce((s, a) => s + a.montantXof, 0), parPoche,'],
  ['MoMoPay compte comme la poche MTN', POSITION, "  if (estLeTiroirMtnCollection(t.nom)) return 'mtn';", "  if (estLeTiroirMtnCollection(t.nom) || /mtn/i.test(t.nom)) return 'mtn';"],
  ['le coffre verrouille se compte', POSITION, '      source: ECRANS.coffre, compte: o.coffre.ouvert,', '      source: ECRANS.coffre, compte: true,'],
  ['KkiaPay se dit lu, pas calcule', POSITION, "      nature: kkia ? 'calcule' : 'livre',", "      nature: 'livre',"],
  ['les mercis oublies dans l ecart', RAPPROCHEMENT, '  if (mercisXof > 0) {', '  if (false) {'],
  ['un refus de MTN explique l ecart', RAPPROCHEMENT, "  const recues = o.collectes.filter((c) => c && c.etat === 'recu');", '  const recues = o.collectes.filter((c) => !!c);'],
  ['les frais de MTN non retires de ce qu il credite', RAPPROCHEMENT, '  return Math.max(0, entier(c.montant_xof) - frais);', '  return Math.max(0, entier(c.montant_xof));'],
  ['le compte de paie compte le mois d avant', RAPPROCHEMENT, "jourDe(e.repondu_le ?? e.programme_le) >= o.envoisDepuis);", "true);"],
  ['le taux d honneur s ecarte de la prevision du mois', TRESORERIE, '  return total < 10 ? TAUX_D_HONNEUR_PAR_DEFAUT : h.honores / total;', '  return total < 10 ? 1 : h.honores / total;'],
  ['une ligne de paie payee ressort', TRESORERIE, ".filter((l) => l && !String(l.payeLe ?? '').trim());", '.filter((l) => !!l);'],
  ['les pourboires partent par MTN', TRESORERIE, '      const especes = Math.min(net, pourboiresEnEspecesXof(l));', '      const especes = 0;'],
  ['une paie Moov part par MTN', TRESORERIE, "      const mtn = o.voieDe(l.employeeId) === 'MTN';", '      const mtn = true;'],
  ['la prestataire payee le 5 au lieu de sa date', TRESORERIE, '      if (l.prestataire) jour = dateDePaie(', '      if (false) jour = dateDePaie('],
  ['un mois prepare par Grenat compte deux fois', TRESORERIE, '      if (m < e.depuis || faits.has(m)) continue;', '      if (m < e.depuis) continue;'],
  ['une mensuelle reprise par un engagement compte encore', TRESORERIE, 'd.stopped || d.paused || o.reprises.has(d.id) ||', 'd.stopped || d.paused ||'],
  ['une echeance d emprunt echue disparait', TRESORERIE, '      if (x.regleeLe || !(entier(x.totalXof) > 0) || x.dueIso > o.au) continue;', '      if (x.regleeLe || !(entier(x.totalXof) > 0) || x.dueIso > o.au || x.dueIso < o.du) continue;'],
  ['un dossier en euros se lit en francs sans conversion', TRESORERIE, "    const xof = devise === 'XOF' ? entier(v.montantXof) : entier(o.enFrancs(Number(v.montantXof) || 0, devise));", '    const xof = entier(v.montantXof);'],
  ['une echeance d abonnement en retard se compte', TRESORERIE, "(e.statut === 'a-venir' || e.statut === 'a-regler-aujourdhui')", "(e.statut === 'a-venir' || e.statut === 'a-regler-aujourdhui' || e.statut === 'en-retard')"],
  ['la poche ne se debite pas', TRESORERIE, '      if (m.poche) poches[m.poche] += signe * m.xof;', '      if (m.poche) poches[m.poche] += 0;'],
  ['le manque d une poche se tait', TRESORERIE, '      if (j.parPoche[p] < 0 && sorties.length) {', '      if (j.parPoche[p] < -1e15 && sorties.length) {'],
  ['une sortie d une caisse hors du total pese sur la courbe', TRESORERIE, '(m.caisse && !caisseComptee(m.caisse) ? ecartes : gardes)', '(false ? ecartes : gardes)'],
  ['la courbe ne trie plus les caisses comptees', DONNEES, 'horsDuTotal(mouvements, (nom) => garde.has(nom))', 'horsDuTotal(mouvements, () => true)'],
  ['le solde du soir oublie la veille', TRESORERIE, '    solde += e - s;', '    solde = Math.round(o.depart.totalXof) + e - s;'],
  ['la phrase dit rien ne manque quand il manque', TRESORERIE, '  const m = t.manques[0];', '  const m = t.manques[1];'],
  ['l ecran s ouvre a toute l equipe', ECRAN, '  if (!d.direction) {', '  if (false) {'],
  ['la ligne ne mene plus a son ecran', ECRAN, 'onClick={() => navigate(source.chemin)}', 'onClick={() => undefined}'],
  ['le gerant lit la paie', DONNEES, 'runs: souverain ? (runs as readonly RunVu[]) : null', 'runs: runs as readonly RunVu[]'],
  ['l horloge du poste au lieu du salon', DONNEES, 'const aujourdhui = momentDuSalon().jour;', 'const aujourdhui = new Date().toISOString().slice(0, 10);'],
  ['les especes des TPE a remettre oubliees', DONNEES, "if (e.statut !== 'a-remettre') continue;", 'continue;'],
  ['une place a reprogrammer comptee comme annulation', DONNEES, "a.status === 'annulé' && !estAReprogrammer(a)", "a.status === 'annulé'"],
  ['la trésorerie quitte la direction', ROUTES, "'/tpe-de-poche', '/tresorerie'];", "'/tpe-de-poche'];"],
  ['la trésorerie quitte Caisses & coffre', ROUTES, ", { path: '/tresorerie', label: 'La trésorerie' }] },", '] },'],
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

const dossier = path.join(racine, 'node_modules/.cache', `verifie-la-tresorerie-des-30-jours-${process.pid}`);
const sortie = path.join(dossier, 'harnais.mjs');
mkdirSync(dossier, { recursive: true });
try {
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-tresorerie-des-30-jours.harnais.ts')],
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
