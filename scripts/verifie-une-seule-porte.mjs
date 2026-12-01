import { build, transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* UNE SEULE PORTE POUR POSER L'ARGENT SUR UNE PIÈCE, ÉPROUVÉE —
   `node scripts/verifie-une-seule-porte.mjs [--prouve]`.

   1er décembre 2026, l'audit du Trône (A6), validé par Yéman : sept chemins
   écrivaient un versement sur une facture ; le plus servi (la page
   « Régler », Le Sceau, le TPE de poche, `regler-la-seance`) réécrivait la
   pièce entière sans regarder si elle avait bougé, et ce qui dépassait le
   reste devenait un pourboire sans le dire. La porte est dans la base
   (`verse_sur_la_piece`, migration 0266).

   Le harnais (`verifie-une-seule-porte.harnais.ts`) juge la règle pure, le
   registre des encaissements, la porte JOUÉE dans PGlite contre le modèle
   en mémoire que les autres bancs utilisent (BANC_PGLITE=<dossier qui porte
   node_modules/@electric-sql/pglite> ; sans lui, cette partie SAUTE, dite),
   les vraies fonctions `regler-la-seance` et `kkiapay-webhook` sur une base
   simulée, et le câblage des écrans.

   `--prouve` pose chaque panne EN MÉMOIRE (jamais dans le dépôt : les
   textes, les fonctions transpilées et le bundle du harnais la portent) et
   montre que le banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'une-seule-porte-'));
const AVEC_PGLITE = !!process.env.BANC_PGLITE;

const MIG = 'supabase/migrations/0266_une_seule_porte.sql';
const REG = 'supabase/functions/regler-la-seance/index.ts';
const WEB = 'supabase/functions/kkiapay-webhook/index.ts';
const PUR = 'src/shared/une-seule-porte-pur.ts';
const REC = 'src/shared/receipts.ts';
const TPE = 'src/shared/tpe-kkiapay-pur.ts';
const APP = 'src/apps/regler/App.tsx';
const TRONE = 'src/apps/trone/routes/clients/KkiapayAuTrone.tsx';
const ENC = 'src/apps/trone/routes/finances/Encaissements.tsx';

/* Ce que le harnais lit en texte. */
const TEXTES = [MIG, 'supabase/essai_0266_a_blanc.sql', REG, WEB, 'supabase/functions/kkiapay-verify/index.ts', APP, TRONE, 'src/shared/regler-la-seance-serveur.ts', ENC,
  'src/apps/trone/routes/finances/_shared.tsx', 'supabase/functions/collecte-mtn/index.ts', 'supabase/functions/mnd-pay/index.ts'];

/* LES PANNES : le code d'avant (ou son effet), une à une. `pglite` : elle ne
   se voit que la base jouée. */
const PANNES = [
  { nom: 'la piece sans verrou', fichier: MIG, avant: '  select * into v_piece from public.invoices where id = p_piece_id for update;', apres: '  select * into v_piece from public.invoices where id = p_piece_id;' },
  { nom: 'la porte attend un verrou sans limite', fichier: MIG, avant: "set lock_timeout = '5s'\nas $$\ndeclare\n  v_piece", apres: "as $$\ndeclare\n  v_piece" },
  { nom: 'le meme versement se pose deux fois', fichier: MIG, pglite: true, avant: '  if v_existant is not null\n     or (v_rdv', apres: '  if false and v_existant is not null\n     or (v_rdv' },
  { nom: 'la transaction d avance se pose une seconde fois', fichier: MIG, pglite: true, avant: '     or (v_rdv is not null and exists (', apres: '     or (false and v_rdv is not null and exists (' },
  { nom: 'la transaction d avance se pose une seconde fois (le modele)', fichier: 'scripts/une-seule-porte.modele.ts', pglite: true, avant: '  const surLeRdv = !!rdvId && (db.appointments ?? [])', apres: '  const surLeRdv = false && !!rdvId && (db.appointments ?? [])' },
  { nom: 'le surplus devient un pourboire', fichier: MIG, pglite: true, avant: '  pourboire := least(choisi, au_dela);', apres: '  pourboire := au_dela;' },
  { nom: 'la porte ouverte a l equipe', fichier: MIG, pglite: true, avant: 'revoke all on function public.verse_sur_la_piece(text, jsonb) from public, anon, authenticated;', apres: 'revoke all on function public.verse_sur_la_piece(text, jsonb) from public, anon;' },
  { nom: 'le reste oublie la remise en francs', fichier: MIG, pglite: true, avant: "\n                       - public.porte_nombre(d -> 'globalDiscountXof'));", apres: ');' },
  { nom: 'l arrondi au pair', fichier: MIG, pglite: true, avant: '  select floor(x) + case when x - floor(x) >= 0.5 then 1 else 0 end;', apres: '  select round(x);' },
  { nom: 'un surplus sans place au registre', fichier: MIG, pglite: true, avant: '  if v_rapproche > 0 and (v_registre is null or not exists', apres: '  if false and v_rapproche > 0 and (v_registre is null or not exists' },
  { nom: 'un argent court ne se pose pas', fichier: MIG, pglite: true, avant: "    return jsonb_build_object('versementXof', montant, 'pourboireXof', 0, 'aRapprocherXof', 0, 'raison', 'partiel');", apres: "    return jsonb_build_object('versementXof', 0, 'pourboireXof', 0, 'aRapprocherXof', montant, 'raison', 'partiel');" },
  { nom: 'l equipe passe la porte', fichier: MIG, pglite: true, avant: "  return v_claims is null or coalesce(v_claims ->> 'role', '') = 'service_role';", apres: '  return true;' },
  { nom: 'un versement repris garde son entree a rapprocher', fichier: MIG, pglite: true, avant: '  if v_registre is not null and (v_rapproche > 0 or exists (', apres: '  if v_registre is not null and (v_rapproche > 0 or false and exists (' },
  { nom: 'la regle donne tout le surplus en merci', fichier: PUR, avant: '  const pourboire = Math.min(choisi, auDela);', apres: '  const pourboire = auDela;' },
  { nom: 'le foyer se compte deux fois', fichier: PUR, avant: '    if (pieceId && tx.endsWith(`-${pieceId}`)) s.add(tx.slice(0, tx.length - pieceId.length - 1));\n', apres: '' },
  { nom: 'le TPE sous sa seconde reference se compte deux fois', fichier: PUR, avant: "  return [r, /^rcp_/i.test(r) ? r.replace(/^rcp_/i, '') : `rcp_${r}`];", apres: '  return [r];' },
  { nom: 'une transaction portee se compte encore', fichier: REC, avant: '    if (portees.has(p.id)) {', apres: '    if (false) {' },
  { nom: 'le paiement sans maison reste invisible', fichier: REC, avant: '    if (sansMaison ? !s.recoitLesSansMaison : p.branchId !== s.branchId) continue;', apres: '    if (p.branchId !== s.branchId) continue;' },
  { nom: 'l argent a rapprocher compte au chiffre d affaires', fichier: REC, avant: "  'a-rapprocher': false,\n};", apres: "  'a-rapprocher': true,\n};" },
  { nom: 'le TPE de poche propose un paiement court', fichier: TPE, avant: "  if (String(d.cibleVisee ?? '').trim()) return null;\n", apres: '' },
  { nom: 'la piece reecrite entiere avant la porte', fichier: REG, avant: '  const pose = await verseSurLaPiece(piece.id, {', apres: "  await admin.from('invoices').update({ data: piece }).eq('id', piece.id);\n  const pose = await verseSurLaPiece(piece.id, {" },
  { nom: 'le merci devine', fichier: REG, avant: 'pourboireChoisiXof: choix.pourboireXof,', apres: 'pourboireChoisiXof: t.amountXof,' },
  { nom: 'le rendez-vous ecrase', fichier: REG, avant: "    if (frais.updated_at) q = q.eq('updated_at', frais.updated_at);\n    const { data: ecrites, error } = await q.select('id');", apres: "    const { data: ecrites, error } = await q.select('id');" },
  { nom: 'le filet passe avant la page', fichier: REG, avant: '    if (tropFraiche(d.at)) continue;\n', apres: '' },
  { nom: 'la version de regler-la-seance ne bouge pas', fichier: REG, avant: "const VERSION = '2026-12-01-a';", apres: "const VERSION = '2026-11-26-b';" },
  { nom: 'la Gamme ecrit sans condition', fichier: REG, avant: "    if (piece.updated_at) q = q.eq('updated_at', piece.updated_at);\n", apres: '' },
  { nom: 'le paiement court accuse en silence', fichier: WEB, avant: '        if (paid > 0) await noteLeSousPaiement(admin, { transactionId, tx, partnerId, branchId, clientId: state?.clientId, attenduXof: expected });\n', apres: '' },
  { nom: 'le paiement court porte sa cible', fichier: WEB, avant: "method: o.tx.source ?? undefined, partnerId: '', cibleVisee: o.partnerId,", apres: 'method: o.tx.source ?? undefined, partnerId: o.partnerId, cibleVisee: o.partnerId,' },
  { nom: 'la page tait son merci', fichier: APP, avant: '    const r = await regleLeLien(jeton, transactionId, { pourboireXof: p.pourboire ? pourboire : 0, resteVuXof: p.resteXof });', apres: '    const r = await regleLeLien(jeton, transactionId);' },
  { nom: 'le Trone tait le merci du comptoir', fichier: TRONE, avant: 'regleLeLien(prep.jeton, transactionId, { pourboireXof: pourboire, resteVuXof: prep.page.resteXof })', apres: 'regleLeLien(prep.jeton, transactionId)' },
  { nom: 'Encaissements sans le segment a rapprocher', fichier: ENC, avant: "  { k: 'a-rapprocher', l: 'À rapprocher' },\n", apres: '' },
];

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' }, setInterval() { return 0; }, clearInterval() {} };
globalThis.document = { body: { dataset: {} }, addEventListener() {}, removeEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function seance(panne, k) {
  let posee = !panne;
  const lit = (f) => {
    let t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
    if (panne && panne.fichier === f) {
      if (!t.includes(panne.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${f}`);
      t = t.split(panne.avant).join(panne.apres);
      posee = true;
    }
    return t;
  };
  const env = { ...process.env };
  const textes = path.join(travail, `textes-${k}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lit(f)]))));
  env.PORTE_TEXTES = textes;
  for (const [f, cle] of [[REG, 'PORTE_REGLER'], [WEB, 'PORTE_WEBHOOK']]) {
    const src = lit(f).replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
    const { code } = await transform(src, { loader: 'ts', format: 'cjs', target: 'es2022' });
    const sortie = path.join(travail, `${cle}-${k}.cjs`);
    writeFileSync(sortie, code);
    env[cle] = sortie;
  }
  const bundle = path.join(travail, `harnais-${k}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-une-seule-porte.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: { js: BANNIERE },
    plugins: [{
      name: 'panne-en-memoire',
      setup(b) {
        if (!panne || !/\.tsx?$/.test(panne.fichier) || panne.fichier.startsWith('supabase/')) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          if (path.relative(racine, a.path).split(path.sep).join('/') !== panne.fichier) return undefined;
          return { contents: lit(panne.fichier), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
        });
      },
    }],
  });
  if (!posee) throw new Error(`panne « ${panne.nom} » : rien n'a été posé`);
  try {
    const sortie = execFileSync(process.execPath, [bundle], { env, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
    if (!ligne) return { ko: 1, sortie };
    return { ...JSON.parse(ligne.slice(9)), sortie };
  } catch (e) {
    /* Le harnais tombé : c'est un cri, dit tel quel. */
    return { ko: 1, sortie: `${e?.stdout ?? ''}\n${e?.stderr ?? ''}\n${e?.message ?? e}`, tombe: true };
  }
}

let code = 0;
try {
  if (!prouve) {
    const r = await seance(null, 0);
    process.stdout.write(r.sortie.split('\n').filter((l) => !l.startsWith('RESULTAT ')).join('\n'));
    code = r.ko ? 1 : 0;
  } else {
    let prouvees = 0;
    let jouees = 0;
    for (const [i, panne] of PANNES.entries()) {
      if (panne.pglite && !AVEC_PGLITE) { console.log(`SAUTE      ${panne.nom} (PGlite absent : BANC_PGLITE=…)`); continue; }
      jouees++;
      const r = await seance(panne, i + 1);
      const cris = r.sortie.split('\n').filter((l) => l.startsWith('ECHEC')).map((l) => l.slice(6, 90));
      const prouvee = r.ko > 0;
      if (prouvee) prouvees++;
      console.log(`${prouvee ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${panne.nom}${r.tombe ? ' (le harnais tombe)' : ` (${cris.length} cri(s) : ${cris[0] ?? ''})`}`);
    }
    console.log(prouvees === jouees ? `PROUVÉ : ${prouvees}/${jouees} pannes font crier le banc.` : `NON PROUVÉ : ${jouees - prouvees} panne(s) passent le banc.`);
    code = prouvees === jouees ? 0 : 1;
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}
process.exit(code);
