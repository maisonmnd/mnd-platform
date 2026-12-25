import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE BUREAU D'OPALE, EPROUVE - 25 decembre 2026 (mission « Opale, pilotage
   autonome des encaissements » ; sur le modele de verifie-aujourdhui).
   `node scripts/verifie-le-bureau-d-opale.mjs` : le banc, dans un processus
   fils. `--prouve` : chaque faute est remise une a une dans le vrai fichier
   (copie gardee, restauration dans un finally, empreintes comparees), et le
   banc doit crier a chacune. Apres un --prouve : `git status`. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-le-bureau-d-opale');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-le-bureau-d-opale.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', external: ['esbuild'],
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const PUR = 'src/shared/bureau-d-opale-pur.ts';
const PANNES = [
  ['la facture non reglee part seule (regle du 14 novembre)', PUR, "    if (d.boite === 'a-transmettre') continue; // la règle du 14 novembre\n", ''],
  ['la facture s emet seule sans l accord de la charte', PUR, "    if (g.genre === 'emettre-la-facture' && !o.emissionSeule) continue;\n", ''],
  ['un vieux recu part seul', PUR, "  if (age > o.rattrapageJours) return { etat: 'a-autoriser'", "  if (false) return { etat: 'a-autoriser'"],
  ['une remise de 60 % jugee sure', PUR, '  if (pct > PLAFOND_DE_REMISE_PCT) pourquoi.push', '  if (false) pourquoi.push'],
  ['deux remises jugees sures', PUR, '  if (natures.length > 1) pourquoi.push', '  if (false) pourquoi.push'],
  ['le prix relu du tarif chez une cliente a prix convenus juge sur', PUR, "  if (!a.prixFige && fiche?.prixConvenus) pourquoi.push", '  if (false) pourquoi.push'],
  ['une orpheline reliee malgre deux candidates', PUR, '      if (candidates.length === 1) {\n        const p = candidates[0];\n        piecesVues.add(p.id);', '      if (candidates.length >= 1) {\n        const p = candidates[0];\n        piecesVues.add(p.id);'],
  ['l horizon oublie', PUR, '    if (age < 0 || age > horizon) continue;\n    const etatRdv', '    if (age < 0) continue;\n    const etatRdv'],
  ['un rendez-vous a venir fait un dossier', PUR, "    if (etatRdv === 'a-venir' || etatRdv === 'en-cours') continue;\n", ''],
  ['une decision tranchee revient', PUR, '      if (tranchees.has(`sans-facture:${a.id}`)) continue;\n', ''],
  ['la demande a l equipe reposee chaque jour', PUR, "        ...(demande ? {} : { gesteSur: { genre: 'demander-a-l-equipe'", "        ...(false ? {} : { gesteSur: { genre: 'demander-a-l-equipe'"],
  ['l ordre des priorites renverse', PUR, 'return out.sort((x, y) => y.priorite - x.priorite', 'return out.sort((x, y) => x.priorite - y.priorite'],
  ['le reste du en partie compte en entier', PUR, "      const argent = typeof reste === 'number' ? reste : (a.prixXof ?? 0);", "      const argent = a.prixXof ?? 0;"],
  ['un acompte d un annule oublie', PUR, '      if (recu > 0 && !tranchees.has(`acompte:${a.id}`)) {', '      if (false) {'],
  ['la collecte rangee seule', PUR, "      proposition: candidates.length === 1 ? `Ranger sur ${candidates[0].number ?? candidates[0].id} (votre oui : un paiement ne se rapproche jamais seul).`", "      proposition: candidates.length === 1 ? `Ranger sur ${candidates[0].number ?? candidates[0].id}.`"],
  ['un devis dont le rendez-vous existe ressort', PUR, '    if (aSonRdv || rdvParDevis) continue;\n', ''],
  ['le rapport nomme mal les boites', PUR, "  if (c.arbitrage.n) morceaux.push(nombreDit(c.arbitrage.n, 'arbitrage', 'arbitrages'));\n", ''],
  ['le prix confirme par la direction ne vaut rien', PUR, "      const surete = tranchees.has(`prix-confirme:${a.id}`) ? { sur: true, pourquoi: ['Prix confirmé par la direction'] } : prixEstSur(a, fiche);\n      const argent = a.prixXof ?? recu;", "      const surete = prixEstSur(a, fiche);\n      const argent = a.prixXof ?? recu;"],
  ['le solde a recouvrer fait une ligne de plus', PUR, "export const BOITES_A_TRAITER: readonly Boite[] = ['pret', 'arbitrage', 'attend', 'a-verifier', 'a-transmettre'];", "export const BOITES_A_TRAITER: readonly Boite[] = ['pret', 'arbitrage', 'attend', 'a-verifier', 'a-transmettre', 'a-recouvrer'];"],
  ['la ligne de la boite se range a la main', 'src/shared/actions-faites-pur.ts', "a.sorte !== 'rendez-vous' && a.sorte !== 'demande' && a.sorte !== 'encaissement'", "a.sorte !== 'rendez-vous' && a.sorte !== 'demande'"],
  ['la boite n est plus de l argent', 'src/shared/aujourdhui-pur.ts', "a.sorte === 'point' || a.sorte === 'encaissement'", "a.sorte === 'point'"],
  ['le trop percu tranche revient', PUR, "    if (paiement.etat === 'trop-percu' && !tranchees.has(`trop-percu:${a.id}`)) {", "    if (paiement.etat === 'trop-percu') {"],
  ['un geste relu vaut toujours', PUR, "  return dossiersDuBureau(f).some((d) => d.gesteSur?.cle === g.cle && d.gesteSur.genre === g.genre", '  return true || dossiersDuBureau(f).some((d) => d.gesteSur?.cle === g.cle && d.gesteSur.genre === g.genre'],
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
