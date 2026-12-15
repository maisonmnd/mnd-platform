import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L'ACCUSE A META, EPROUVE - 15 decembre 2026 (sur le modele de verifie-l-ecoute-des-vocaux).
   « Oui, la reception confirme d'abord a Meta, construis » (Yeman).
   `node scripts/verifie-l-accuse-a-meta.mjs` : le banc, dans un processus
   fils (le paquet s'ecrit sous node_modules/.cache et s'efface dans un finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune.
   `--prouve --seulement=garde,reprise` : les seules fautes dont le nom porte
   l'un de ces mots. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const seulement = (process.argv.find((a) => a.startsWith('--seulement=')) ?? '').slice('--seulement='.length).split(',').filter(Boolean);

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-l-accuse-a-meta');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-accuse-a-meta.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', external: ['esbuild'],
    });
    return spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8', timeout: 900_000 });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const HOOK = 'supabase/functions/whatsapp-webhook/index.ts';
const SQL = 'supabase/migrations/0293_la_reception_accuse_d_abord.sql';
/* [nom, fichier, chaine exacte, remplacement] : chaque panne doit faire crier le banc. */
const PANNES = [
  /* ── La garde et l accuse ── */
  ['la garde ne part plus', HOOK, '  const enFondDeLAppel = tacheDeFond();\n', '  const enFondDeLAppel = null as ReturnType<typeof tacheDeFond>;\n'],
  ['l accuse attend le traitement', HOOK,
    '      enFondDeLAppel(traiteEnFond({ urlBase, service, jetonMeta, phoneIdMeta, flowConge }, issue.livraison, charge, arrivee));',
    '      await traiteEnFond({ urlBase, service, jetonMeta, phoneIdMeta, flowConge }, issue.livraison, charge, arrivee);'],
  ['la garde injoignable passe au chemin d avant', HOOK, '    if (!garde.instable) {\n      dis(\'livraison · pas de boîte', '    if (true) {\n      dis(\'livraison · pas de boîte'],
  ['la garde change de p_par au second essai', HOOK, 'p_par: par, p_bail_s: BAIL_S,', 'p_par: crypto.randomUUID(), p_bail_s: BAIL_S,'],
  ['la garde attend une minute', HOOK, 'const DELAI_DE_LA_GARDE_MS = 6_000;', 'const DELAI_DE_LA_GARDE_MS = 60_000;'],
  ['en_file passe au chemin d avant', HOOK, "    if (issue.etat === 'deja' || issue.etat === 'en_file') {", "    if (issue.etat === 'deja') {"],
  /* ── La borne ── */
  ['un appel a la base sans borne', HOOK, 'const r = await fetch(entree, { ...init, signal: AbortSignal.timeout(ms) });', 'const r = await fetch(entree, init);'],
  ['un 5xx ne marque pas la base', HOOK, '      if (r.status >= 500) enPanne(', '      if (r.status >= 600) enPanne('],
  ['le coffre marque la base', HOOK, '      if (coffre) return;\n', ''],
  ['la lecture par pages malgre la base instable', HOOK, '      if (garde?.instable) {', '      if (false) {'],
  /* ── Rien ne se joue, un geste une fois ── */
  ['le rangement manque sans rien dire', HOOK, '    if (error && boite && rangementManque) {', '    if (false) {'],
  ['une erreur 4xx du rangement retentee', HOOK, '    if (error && boite && rangementManque) {', '    if (error && boite) {'],
  ['un corps coupe passe pour une erreur 4xx', HOOK, ' > pannesAvant || !status || status >= 500;', ' > pannesAvant;'],
  ['la reprise garde un porteur pour la minute', HOOK,
    '  let vues = 0;\n  while (Date.now() - debut < DEPART_AU_PLUS_TARD_MS) {\n    const par = crypto.randomUUID();\n',
    '  let vues = 0;\n  const par = crypto.randomUUID();\n  while (Date.now() - debut < DEPART_AU_PLUS_TARD_MS) {\n'],
  ['la borne d apres le rangement oubliee', HOOK, '    if (!error && boite) boite.garde.delaiMs = DELAI_APRES_LE_RANGEMENT_MS;\n', ''],
  ['la marque de la livraison oubliee', HOOK, '          ...(boite ? { livraison: boite.livraison.jeton } : {}),\n', ''],
  ['les neufs de la livraison ignores', HOOK, '      if (boite) neufs = await lesNeufsDeLaLivraison(', '      if (false) neufs = await lesNeufsDeLaLivraison('],
  ['le geste rejoue', HOOK, ".eq('id', l.id).eq('jeton', l.jeton).or(`rangee_le.is.null,rangee_par.eq.${l.par}`).select('id');", ".eq('id', l.id).eq('jeton', l.jeton).select('id');"],
  ['le porteur ne se reconnait pas', HOOK, ".or(`rangee_le.is.null,rangee_par.eq.${l.par}`)", ".is('rangee_le', null)"],
  ['le geste pris n est pas rendu', HOOK, "  if (issue.instable) {\n    await sb.from('livraisons_wa').update({ rangee_le: null, rangee_par: null })", "  if (false) {\n    await sb.from('livraisons_wa').update({ rangee_le: null, rangee_par: null })"],
  ['l essai manque ne se dit pas', HOOK, '    await noteLEssaiManque(base, l, issue.motif);\n', ''],
  ['la livraison retentee apres ses gestes', HOOK, '  if (garde.instable && !boite.aJoue && !tolerant) {', '  if (garde.instable && !tolerant) {'],
  ['la tolerance oubliee', HOOK, '  const tolerant = Date.now() - l.recueLe > TOLERANCE_APRES_MS;', '  const tolerant = false;'],
  /* ── La tache de fond et la reprise ── */
  ['le depart au plus tard oublie', HOOK, 'const DEPART_AU_PLUS_TARD_MS = 25_000;', 'const DEPART_AU_PLUS_TARD_MS = 250_000;'],
  ['la reprise insiste sur une base malade', HOOK, '    if (issue.instable) break;\n', ''],
  ['la porte de la reprise sans cle', HOOK, '    if (!memeCle(cleRecue, cleDeService)) {', '    if (false) {'],
  ['jamais de cote apres trois plantages', HOOK, '    || plantages >= PLANTAGES_AVANT_ABANDON\n', ''],
  ['les prises comptees pour des plantages', HOOK, '  const plantages = l.plantages + (issue.instable || issue.definitif === true ? 0 : 1);', '  const plantages = l.essais;'],
  ['jamais de cote apres un jour', HOOK, '    || Date.now() - l.recueLe > ABANDON_APRES_MS;', '    ;'],
  /* ── Les accuses et la sante ── */
  ['le journal des envois recule', HOOK, "    if (ligne && (rangDuJournal[a.etat] ?? 0) >= (rangDuJournal[String(ligne.data.etat ?? '')] ?? 0)) {", '    if (ligne) {'],
  ['la sante tait la boite', HOOK, '      boite: await etatDeLaBoite(', '      boiteTue: await etatDeLaBoite('],
  ['la version d hier', HOOK, "const VERSION = '2026-12-15-b · la réception accuse d abord", "const VERSION = '2026-12-15-a · la réception accuse d abord"],
  /* ── 0293 ── */
  ['la boite ouverte a anon', SQL, 'revoke all on public.livraisons_wa from anon, authenticated;\n', ''],
  ['la garde tait les plantages', SQL, "    'plantages', r.plantages,\n", ''],
  ['le cron appelle sans attente', SQL, '\n     where public.livraisons_wa_en_souffrance();$$);', '$$);'],
];

const aProuver = PANNES.filter((x) => seulement.length === 0 || seulement.some((mot) => x[0].includes(mot)));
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
    for (const [nom, fichier, a, b] of aProuver) {
      const brut = gardes[fichier].toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      if (texte.indexOf(a) !== texte.lastIndexOf(a)) { console.log(`AMBIGUE ${nom}`); muettes++; continue; }
      const casse = texte.replace(a, () => b);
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
  console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${aProuver.length} fautes${seulement.length ? ` (les seules « ${seulement.join(', ')} », ${PANNES.length} en tout)` : ''}, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exitCode = muettes === 0 && intacts ? 0 : 1;
}
