import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LES DOSSIERS DE LA MAISON, EPROUVES - 1er decembre 2026 (La prochaine
   action, lot 3), sur le modele de verifie-qui-tient.
   `node scripts/verifie-les-dossiers.mjs` : le banc, dans un processus fils
   (le paquet s'ecrit sous node_modules/.cache et s'efface dans un finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve : `git status` (OneDrive peut
   verrouiller un fichier). */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-les-dossiers');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-les-dossiers.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', external: ['esbuild'],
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
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const PUR = 'src/shared/dossiers-pur.ts';
const BOITE = 'src/shared/boite-unique-pur.ts';
const PANNES = [
  ['une visio reservee passee tenue pour planifiee', PUR, "if (v.statut === 'réservée' && !visioPassee) {", "if (v.statut === 'réservée') {"],
  ['la visio a noter oubliee', PUR, 'const visioANoter = !!v && !resume', 'const visioANoter = !v && !resume'],
  ['le devis apres la visio a trois jours au lieu de 48 h', PUR, "echeance: plus(v.debut, DELAIS.devisApresVisioMs),", "echeance: plus(v.debut, DELAIS.relanceDevisMs),"],
  ['le rituel propose sans seance a planifier', PUR, "if (resume.rituel?.serviceIds.length && resume.suite !== 'devis') {", 'if (false) {'],
  ['la relance du lot 4a ignoree', PUR, 'if (relance.due) {', 'if (true) {'],
  ['la version partie ignoree', PUR, 'const le = devis.envoye?.le || devis.remisLe ||', 'const le = devis.remisLe ||'],
  ['le devis du dossier perdu', PUR, 'if (x.dossierId === id || (c && x.consultationId === c.id)) devis.set(x.id, x);', 'if (c && x.consultationId === c.id) devis.set(x.id, x);'],
  ['le refus sans sa raison', PUR, "detail: devis.refus?.raison ?? titre,", 'detail: titre,'],
  ['le devis accepte oublie', PUR, "const DEVIS_ACCEPTE = new Set(['acceptée', 'confirmé', 'payée']);", "const DEVIS_ACCEPTE = new Set(['payée']);"],
  ['la place tenue sans elle', PUR, "{ etape: 'rdv-confirme', qui: 'cliente', pastille: 'Place tenue',", "{ etape: 'rdv-confirme', pastille: 'Place tenue',"],
  ['une reservation faite qui ne se clot pas', PUR, "if (!projet) return { etape: 'close'", "if (false) return { etape: 'close'"],
  ['le suivi sans fin a J+7', PUR, 'instantDuRdv(derniere) + 7 * JOUR_MS', 'instantDuRdv(derniere) + 70 * JOUR_MS'],
  ['le numero compare tel quel', PUR, 'let memes = vivantes.filter((c) => numeroWa(c.phone) === numero);', 'let memes = vivantes.filter((c) => c.phone === o.telephone);'],
  ['un homonyme tu', PUR, 'if (homonymes.length > 0) {', 'if (homonymes.length > 99) {'],
  ['deux fiches possibles sans a verifier', PUR, "if (!lien.clientId && lien.candidats?.length && l.etape !== 'close' && l.etape !== 'rdv-confirme') {", 'if (false) {'],
  ['l enfant garde sa fiche', PUR, 'if (parent && !parent.archived) return { clientId: parent.id, nom: parent.name, pour: f.name };', ''],
  ['la soeur adulte rangee sous le payeur', PUR, 'estEnfantDUnFoyer(c, familles, aujourdhui, kids)?.payerClientId ?? c.id', '(c.familyId ? familles.get(c.familyId)?.payerClientId : undefined) ?? c.id'],
  ['une demande ecartee rouverte', PUR, "if (d.statut === 'ecartee') return { etape: 'close'", "if (false) return { etape: 'close'"],
  ['la consultation de la privee dedoublee', PUR, 'if (lignesParConsultation.has(c.id) || ids.has(id)) continue;', 'if (ids.has(id)) continue;'],
  ['les anciennes retouches remises a relire', PUR, '&& Date.parse(d.createdAt) >= Date.parse(DEBUT_DES_DOSSIERS);', ';'],
  ['un essai clos traite', PUR, "const ecarte = raison === 'essai' ||", "const ecarte = raison === 'jamais' ||"],
  ['l enfant de la consultation oublie', PUR, "if (c.couronne?.pour === 'enfant' || a.pour === 'enfant') return 'kids';", ''],
  ['la ligne du virtuel change d adresse', PUR, "id: d.id,\n    genre: 'prospect',\n    createdAt: d.depuis,", "id: `x-${d.id}`,\n    genre: 'prospect',\n    createdAt: d.depuis,"],
  ['la visio proposee qui reclame encore', PUR, ".filter((e) => e.geste === 'visio-proposee'", ".filter((e) => e.geste === 'jamais'"],
  ['la suite choisie ignoree', PUR, "if (choisie.etape === 'visio-a-planifier') return visioAPlanifier(titre, choisie.le);", ''],
  ['la privee faite sans devis', PUR, "if (privee?.status === 'honoré') {", 'if (false) {'],
  ['une action quand c est a elle', PUR, "quiAgitDans(d) === 'maison' && !!d.geste;", "(!!d.geste || quiAgitDans(d) !== 'personne');"],
  ['une ligne nee au trone fait une bulle', BOITE, 'if (d.neeAuTrone) continue;', ''],
  ['une demande convertie hier close sans reponse', PUR, "d.statut === 'convertie' && Date.parse(d.createdAt) < Date.parse(DEBUT_DES_DOSSIERS)) {", "d.statut === 'convertie') {"],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (!prouve) {
  const r = await lanceLeBanc();
  process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
  process.exitCode = r.status ?? 1;
} else {
  const propre = await lanceLeBanc();
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout); console.log(propre.stderr); process.exit(1); }
  const fichiers = [...new Set(PANNES.map((p) => p[1]))];
  const avant = Object.fromEntries(fichiers.map((f) => [f, md5(f)]));
  const gardes = Object.fromEntries(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  let muettes = 0;
  try {
    for (const [nom, fichier, a, b] of PANNES) {
      const brut = gardes[fichier].toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const casse = texte.replace(a, b);
      writeFileSync(path.join(racine, fichier), crlf ? casse.replace(/\n/g, '\r\n') : casse);
      try {
        const r = await lanceLeBanc();
        if (r.status === 0) { console.log(`MUETTE ${nom}`); muettes++; } else console.log(`CRIE  ${nom}`);
      } finally {
        writeFileSync(path.join(racine, fichier), gardes[fichier]);
      }
    }
  } finally {
    for (const f of fichiers) writeFileSync(path.join(racine, f), gardes[f]);
  }
  const intacts = fichiers.every((f) => md5(f) === avant[f]);
  console.log(intacts ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier n est pas revenu a l identique.');
  console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exitCode = muettes === 0 && intacts ? 0 : 1;
}
