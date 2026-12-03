import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* LE DOSSIER COMPTABLE, ÉPROUVÉ · 3 décembre 2026 (audit du Trône B14,
   validé par Yéman). La règle vit dans src/shared/dossier-comptable-pur.ts ;
   elle est pure. Le banc lit aussi l'écran (la Synthèse, la direction seule),
   le réglage, le PDF de la Maison et la feuille.
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const PUR = 'src/shared/dossier-comptable-pur.ts';
const ECRAN = 'src/apps/trone/routes/finances/DossierComptable.tsx';
const SYNTHESE = 'src/apps/trone/routes/finances/Synthese.tsx';
const PDF = 'src/shared/pdf.ts';
const REGLAGES = 'src/shared/settings.ts';
const CSS = 'src/apps/trone/routes/finances/dossier-comptable.css';
const PANNES = [
  ['une vente desequilibree', PUR, 'lignes: [debit(COMPTE.clients, total), ...[...parCompte]', 'lignes: [debit(COMPTE.clients, total + 1), ...[...parCompte]'],
  ['la facture en brouillon se vend', PUR, "if (!dedans(j) || inv.status === 'brouillon') continue;", 'if (!dedans(j)) continue;'],
  ['le rituel qui a sa piece se vend deux fois', PUR, "if (a.status !== 'honoré' || a.branchId !== d.branchId || !dedans(j) || aSaPiece(a)) continue;", "if (a.status !== 'honoré' || a.branchId !== d.branchId || !dedans(j)) continue;"],
  ['l avoir consomme passe pour de l argent en caisse', PUR, "if (v.method === 'Avoir') {", "if (v.method === 'Avoir-x') {"],
  ['l acompte passe pour de l argent en caisse', PUR, "} else if (v.method === 'Acompte') {", "} else if (v.method === 'Acompte-x') {"],
  ['la depense avancee vide le tiroir', PUR, 'const auTiroir = !e.avancee && dedans(j) ?', 'const auTiroir = dedans(j) ?'],
  ['la part hors de la Maison devient une charge', PUR, '    if (e.horsMaison) {', '    if (false && e.horsMaison) {'],
  ['le salaire ne passe plus par 422', PUR, "if (compteCharge.startsWith('661') || compteCharge.startsWith('663')) {", 'if (false) {'],
  ['le fournisseur ne passe plus par 401', PUR, "if (e.fournisseur && compteCharge.startsWith('6')) {", 'if (false) {'],
  ['les cotisations ignorent l interrupteur', PUR, 'const allumees = reglages?.cotisations === true;', 'const allumees = true;'],
  ['l impot non retenu passe pour du brut', PUR, 'const cIts = entier(l.retenu.its) > 0 ? COMPTE.remunerations : COMPTE.impotsSurSalaires;', 'const cIts = COMPTE.remunerations;'],
  ['la prestataire paie des cotisations', PUR, '      if (l.prestataire) continue;\n', ''],
  ['la caisse hors bilan recoit un compte de caisse', PUR, "  if (c.horsBilan || c.role === 'foyer') return COMPTE.attente;\n", ''],
  ['MoMo devient une caisse d especes', PUR, "/.test(tout)) return '552';", "/.test(tout)) return '5711';"],
  ['KkiaPay devient de la monnaie electronique', PUR, "if (/kkia|feda|mnd pay/.test(tout)) return '585';", "if (/kkia|feda|mnd pay/.test(tout)) return '552';"],
  ['Divers recoit un compte invente', PUR, "  divers: '471',", "  divers: '658',"],
  ['un numero invalide passe', PUR, '/^[1-8]\\d{1,7}$/.test(v.trim())', '/^.+$/.test(v.trim())'],
  ['la correction d une categorie est ignoree', PUR, "  const pose = (s ? poses[cleDeCategorie(categorie ?? '', sous)] : undefined) ?? poses[cleDeCategorie(categorie ?? '')];", '  const pose = undefined as string | undefined;'],
  ['l apport sans caisse de depart va a l associe', PUR, "credit(COMPTE.attente, entre, { attente: { motif: 'apport' } })", 'credit(COMPTE.associe, entre)'],
  ['le controle des tiroirs ne compare rien', PUR, 'if (journal !== entier(t.mouvement)) ecarts.push(', 'if (false) ecarts.push('],
  ['le reglement d abonnement se compte deux fois', PUR, '      if (reste >= l.montant) { parAbonnement.set(k, reste - l.montant); doublonsDAbonnement += l.montant; continue; }\n', ''],
  ['la synthese tait les depenses en attente', PUR, "...(dossier.depensesEnAttente.nombre ? [{ label:", "...(false ? [{ label:"],
  ['l ecran ne compte plus les depenses en attente', ECRAN, 'depensesEnAttente: { nombre: enAttente.length, xof: enAttente.reduce((s, e) => s + expenseTotal(e), 0) },', ''],
  ['l encaisse ne se compte plus au tableau de bord', PUR, 'const tableau = entier(encaisseDuMois(d.chiffres, d.mois, { jusquAu: enCours ? d.aujourdhui : null }));', 'const tableau = 0;'],
  ['les formules du tableur ne sont plus neutralisees', PUR, "  if (/^[=+\\-@\\t\\r]/.test(s)) s = `'${s}`;\n", ''],
  ['sans marque UTF-8', PUR, "export const MARQUE_UTF8 = '\\uFEFF';", "export const MARQUE_UTF8 = '';"],
  ['la virgule comme separateur', PUR, "export const SEPARATEUR = ';';", "export const SEPARATEUR = ',';"],
  ['les dates du journal en ISO', PUR, 'lignes.push([dateFr(e.jour), e.journal,', 'lignes.push([e.jour, e.journal,'],
  ['les fichiers d une meme piece s ecrasent', PUR, "return `${piece}${rang > 0 ? `-${rang + 1}` : ''}.${ext}`;", 'return `${piece}.${ext}`;'],
  ['le paquet oublie son plafond', PUR, 'if (cumul + t <= plafond) {', 'if (true) {'],
  ['la synthese tait qu aucune paie n est enregistree', PUR, 'Aucune paie n’est enregistrée au Trône pour', 'Pas de paie pour'],
  ['l ecran s ouvre a toute l equipe', ECRAN, '  if (!estDirection) return null;\n', ''],
  ['l ecran lit l horloge du poste', ECRAN, 'const aujourdhui = momentDuSalon().jour;', 'const aujourdhui = new Date().toISOString().slice(0, 10);'],
  ['les cotisations se calculent interrupteurs eteints', ECRAN, '{ ...parametresDeLaLigne(l, p), cnssActive: true, itsActive: true }', 'parametresDeLaLigne(l, p)'],
  ['les caisses a code fermees parlent', ECRAN, 'const fermees = tiroirs.branchBoxes.filter((c) => c.codeHash && !soldeVisible(c, tiroirs.ouvertes) && bougees.has(c.name));', 'const fermees: typeof tiroirs.branchBoxes = [];'],
  ['le controle des tiroirs n est plus nourri', ECRAN, '      tiroirs: tiroirsDuTrone,\n', ''],
  ['le dossier quitte la Synthese', SYNTHESE, '      <LeDossierDuMois month={month} monthName={monthName} />\n', ''],
  ['le resume se telecharge au lieu de se ranger', PDF, "  if (o.recoit) { o.recoit(new Uint8Array(doc.output('arraybuffer'))); return o.filename; }\n", ''],
  ['le reglage disparait', REGLAGES, '  dossierComptable?: ReglagesDuDossierComptable;\n', ''],
  ['du cuivre en texte', CSS, '.tdc-num { font-variant-numeric: tabular-nums; color: var(--ink); }', '.tdc-num { font-variant-numeric: tabular-nums; color: var(--copper-400); }'],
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

const dossier = path.join(racine, 'node_modules/.cache', `verifie-le-dossier-comptable-${process.pid}`);
const sortie = path.join(dossier, 'harnais.mjs');
mkdirSync(dossier, { recursive: true });
try {
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-le-dossier-comptable.harnais.ts')],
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
