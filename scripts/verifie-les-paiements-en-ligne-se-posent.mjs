import { build, transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LES PAIEMENTS EN LIGNE SE POSENT, ÉPROUVÉS —
   `node scripts/verifie-les-paiements-en-ligne-se-posent.mjs [--prouve] [--seulement=…]`.

   16 décembre 2026, les Portes du paiement, vague A1 : L09 (l'acompte du
   devis en direct) et L08 (la Boutique). Un paiement KkiaPay réussi entre
   d'abord au registre `payments`, sous la référence de SA pièce et d'aucune
   autre ; seulement ensuite l'accord, la place, le montant ; un refus après
   un paiement réussi range l'argent « à rapprocher » (`range_au_registre`) ;
   le surplus d'un acompte reste au registre ; chaque écriture se fait sous
   condition ; la lecture du devis n'écrit plus ; et la base (0294) appelle
   la relève de chacune (`poser-le-registre`) toutes les cinq minutes.

   Le harnais (`verifie-les-paiements-en-ligne-se-posent.harnais.ts`) joue
   les DEUX VRAIES fonctions sur une base simulée, et la migration dans
   PGlite (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> ;
   sans lui, cette partie SAUTE, dite). Ce lanceur lit en plus LES
   BRANCHEMENTS : l'action branchée, la clé de service (le bloc
   ⟨cle-du-cron⟩ recopié, ses tables), l'ordre de `payer` et de `regler`,
   les textes communs aux deux fonctions, l'écriture sous condition, la
   lecture qui n'écrit que l'ouverture, les versions, les mots dits au Trône
   et à la page, la migration.

   `--prouve` pose chaque panne EN MÉMOIRE (les textes et les fonctions
   transpilées la portent ; rien n'est écrit dans le dépôt) et montre que le
   banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'paiements-en-ligne-'));
const AVEC_PGLITE = !!process.env.BANC_PGLITE;

const DEV = 'supabase/functions/devis-en-direct/index.ts';
const BOU = 'supabase/functions/boutique/index.ts';
const MIG = 'supabase/migrations/0294_les_paiements_en_ligne_se_posent.sql';
const TABLE = 'scripts/terminer-copie-serveur.mjs';
const CLE_PUR = 'src/shared/cle-du-cron-pur.ts';
const CLE_BANC = 'scripts/verifie-la-cle-du-cron.mjs';
const PORTE = 'src/shared/une-seule-porte-pur.ts';
const DIT = 'src/shared/devis-en-direct-serveur.ts';
const LUS = [DEV, BOU, MIG, TABLE, CLE_PUR, CLE_BANC, PORTE, DIT];

/* Le texte d'un bloc entre ses repères (la forme de terminer-copie-serveur). */
const entre = (t, nom) => {
  const a = `/* ⟨${nom}⟩ */\n`; const b = `\n/* ⟨/${nom}⟩ */`;
  const i = t.indexOf(a); const k = t.indexOf(b, i);
  return i < 0 || k < 0 ? null : t.slice(i + a.length, k);
};
/* Une fonction de premier niveau, de sa signature à son accolade fermante en début de ligne. */
const fonctionDe = (t, signature) => {
  const i = t.indexOf(signature);
  if (i < 0) return null;
  const k = t.indexOf('\n}\n', i);
  return k < 0 ? null : t.slice(i, k + 2);
};
/* Une déclaration d'une ligne (ou continuée), jusqu'au point-virgule de fin de ligne. */
const ligneDe = (t, debut) => {
  const i = t.indexOf(debut);
  if (i < 0) return null;
  const k = t.indexOf(';\n', i);
  return k < 0 ? null : t.slice(i, k + 1);
};
/* Les textes qui doivent vivre À L'IDENTIQUE dans les deux fonctions. */
const COMMUNS = [
  'async function porteeAilleurs(', 'async function inscrisAuRegistre(', 'async function rangeAuRegistre(',
  'async function marqueLaLigne(', 'async function lesPieces(',
];
const LIGNES_COMMUNES = [
  'const LA_CHANCE_DE_SA_PAGE_MS = ', 'const LA_RELEVE_ATTEND_MS = ', 'const PAIEMENT_EN_VERIFICATION_MS = ', 'const PLAFOND_DE_LA_RELEVE = ',
  'const ESSAIS_D_ECRITURE = ', 'const enFrancs = ', 'const versementDe = ', 'const porteParLaPiece = ', 'const lesPlusRecentes = ',
  'const jetonDeLaRequete = ', 'const clesDuService = ',
];
/* Le corps d'une relève : de sa signature à la porte d'entrée. */
const laReleve = (t) => { const i = t.indexOf('async function poserLeRegistre('); const k = t.indexOf('\nDeno.serve(', i); return i < 0 || k < 0 ? '' : t.slice(i, k); };
const sansCommentaires = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/* Les positions, dans l'ordre : toutes trouvées, et croissantes. */
const dansLOrdre = (t, morceaux) => {
  let avant = -1;
  for (const m of morceaux) { const i = t.indexOf(m); if (i < 0 || i <= avant) return false; avant = i; }
  return true;
};

const BRANCHEMENTS = [
  ['C1 l action poser-le-registre est branchee dans les deux fonctions, en POST', (l) =>
    [DEV, BOU].every((f) => l(f).includes("    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n    return json({ error: 'action' }, 400);"))],
  ['C2 la cle de service seule : refusee, notee au journal a son nom, 401 sans rien dire de plus', (l) =>
    [[DEV, 'devis-en-direct'], [BOU, 'boutique']].every(([f, nom]) =>
      l(f).includes(`  if (!parLeService(req)) {\n    noteLeRefus('${nom}', clesDuService()[0] ?? '', jetonDeLaRequete(req));\n    return json({ ok: false, error: 'reserve' }, 401);\n  }`)
      && l(f).includes("const clesDuService = (): string[] => [Deno.env.get('CLE_SERVICE'), Deno.env.get('SERVICE_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]")
      && l(f).includes('  return clesDuService().some((cle) => memeCle(recu, cle));'))],
  ['C3 le bloc cle-du-cron est l original dans les deux, la table des copies et le banc de la cle les nomment', (l) => {
    const original = entre(l(CLE_PUR), 'cle-du-cron');
    return original !== null && entre(l(DEV), 'cle-du-cron') === original && entre(l(BOU), 'cle-du-cron') === original
      && /\{ bloc: 'cle-du-cron', source: 'src\/shared\/cle-du-cron-pur\.ts', cibles: \[[^\]]*'supabase\/functions\/devis-en-direct\/index\.ts',\n {4}'supabase\/functions\/boutique\/index\.ts',\n {2}\] \},/.test(l(TABLE))
      && l(CLE_BANC).includes("  'devis-en-direct': 'refuse',\n  'boutique': 'refuse',\n");
  }],
  ['C4 les textes communs (le registre d abord, la marque, les delais) sont les memes dans les deux fonctions', (l) => {
    const d = l(DEV); const b = l(BOU);
    return COMMUNS.every((s) => { const x = fonctionDe(d, s); return x !== null && x === fonctionDe(b, s); })
      && LIGNES_COMMUNES.every((s) => { const x = ligneDe(d, s); return x !== null && x === ligneDe(b, s); })
      && (d.match(/^async function porteeAilleurs\(/gm) ?? []).length === 1 && (b.match(/^async function porteeAilleurs\(/gm) ?? []).length === 1;
  }],
  ['C5 l ordre de payer (devis) : KkiaPay, puis portee ailleurs, puis le registre, puis seulement la pose ; aucun refus d argent avant le registre', (l) => {
    const p = sansCommentaires(fonctionDe(l(DEV), 'async function payer(') ?? '');
    const avantLeRegistre = p.slice(0, p.indexOf('await inscrisAuRegistre('));
    return dansLOrdre(p, ['await transaction(transactionId)', "!== 'SUCCESS'", 'await porteeAilleurs(transactionId, piece.id)', 'await inscrisAuRegistre(', "if (!e) return json({ error: 'transaction_deja_utilisee' }, 409);", 'await poseLAcompte(piece.id, e)'])
      && !/acompteDe\(|placeEncoreTenue\(|accepteLe|'montant'|libere/.test(avantLeRegistre);
  }],
  ['C6 l ordre de regler (Boutique) : KkiaPay, puis portee ailleurs, puis le registre, puis seulement le du ; aucun refus d argent avant le registre', (l) => {
    const p = sansCommentaires(fonctionDe(l(BOU), 'async function regler(') ?? '');
    const avantLeRegistre = p.slice(0, p.indexOf('await inscrisAuRegistre('));
    return dansLOrdre(p, ['await transaction(transactionId)', "!== 'SUCCESS'", 'await porteeAilleurs(transactionId, commandeId)', 'await inscrisAuRegistre(', "if (!e) return json({ error: 'transaction_deja_utilisee' }, 409);", 'await regleLaCommande(commandeId, e)'])
      && !/duDeLaPiece\(|catalogue\(|'montant'/.test(avantLeRegistre);
  }],
  ['C7 chaque ecriture d une piece se fait sous condition (updated_at) ; une seule par fonction', (l) => {
    const d = sansCommentaires(l(DEV)); const b = sansCommentaires(l(BOU));
    return (d.match(/\.from\('invoices'\)\.update\(/g) ?? []).length === 1
      && d.includes("  let q = admin.from('invoices').update({ data }).eq('id', p.id);\n  if (p.updated_at) q = q.eq('updated_at', p.updated_at);")
      && (b.match(/\.from\('invoices'\)\.update\(/g) ?? []).length === 1
      && b.includes("    let q = admin.from('invoices').update({ data: neuf }).eq('id', commandeId);\n    if (row.updated_at) q = q.eq('updated_at', row.updated_at);")
      && [d, b].every((t) => t.includes("    let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);\n    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);"));
  }],
  ['C8 la lecture du devis n ecrit que la marque d ouverture, une fois ; plus rien ne libere une place en lisant', (l) => {
    const r = sansCommentaires(fonctionDe(l(DEV), 'async function lire(') ?? '');
    return (r.match(/ecris\(/g) ?? []).length === 1
      && r.includes("  if (noterLOuverture && lienLu && !lienLu.ouvertLe) {\n    await ecris(piece, { ...(piece.data ?? {}), lienDuDevis: { ...lienLu, ouvertLe: new Date().toISOString() } });")
      && !/libere|\.update\(/i.test(r) && !l(DEV).includes('libereLaPlaceSiTropTard');
  }],
  ['C9 les releves lisent ce que portent les pieces AVANT le plafond, et posent par le chemin de la page', (l) =>
    [[DEV, '      const pose = await poseLAcompte(l.pieceId, l);'], [BOU, '      const r = await regleLaCommande(l.pieceId, l);']].every(([f, chemin]) => {
      const r = laReleve(l(f));
      return dansLOrdre(r, ['  for (const l of enLice) l.porteXof = porteParLaPiece(pieces.get(l.pieceId)?.data, l.transactionId);', '  const aPoser = lesPlusRecentes(', '  if (b?.aBlanc === true) {', '      if (await porteeAilleurs(l.transactionId, l.pieceId)) {', chemin, 'await marqueSansTomber(l.transactionId, le, rangee)'])
        && !/\.(insert|upsert|delete)\(/.test(sansCommentaires(r));
    })],
  ['C10 les versions 2026-12-16-a', (l) =>
    l(DEV).includes("const VERSION = '2026-12-16-a · ") && l(BOU).includes("const VERSION = '2026-12-16-a';")],
  ['C11 les raisons et les refus sont dits : au Trone (encaissements) et sur la page du devis', (l) => {
    const p = l(PORTE); const t = l(DIT);
    return ["  devis_sans_place: '", "  devis_deja_regle: '", "  commande_deja_reglee: '"].every((x) => p.includes(x))
      && ['  paiement_a_ranger: ', '  paiement_en_cours: ', '  transaction_deja_utilisee: ', '  ecriture: '].every((x) => t.includes(x))
      && l(DEV).includes("const RAISON_SANS_PLACE = 'devis_sans_place';") && l(DEV).includes("const RAISON_DEJA_REGLE = 'devis_deja_regle';")
      && l(BOU).includes("const RAISON_COMMANDE_REGLEE = 'commande_deja_reglee';");
  }],
  ['C12 la migration : chaque reveil retire puis repose, toutes les cinq minutes, l appel exact et sa fonction notee, la table et le guet fermes, le repli dit', (l) => {
    const m = l(MIG);
    return [['les-devis-se-posent-seuls', 'devis-en-direct'], ['la-boutique-se-pose-seule', 'boutique']].every(([job, fn]) =>
      m.includes(`select cron.unschedule(jobid) from cron.job where jobname = '${job}';\nselect cron.schedule('${job}', '*/5 * * * *',`)
      && m.includes(`    values (public.appelle_fonction_edge('${fn}', '{"action":"poser-le-registre","source":"cron"}'::jsonb), '${fn}');$$);`)
      && m.includes(`--   select cron.unschedule('${job}');`))
      && m.includes('alter table public.releves_en_ligne enable row level security;')
      && m.includes('revoke all on table public.releves_en_ligne from public, anon, authenticated;')
      && m.includes('drop function if exists public.guet_des_paiements_en_ligne(integer);')
      && m.includes('revoke execute on function public.guet_des_paiements_en_ligne(integer) from public, anon, authenticated;')
      && m.includes("set local lock_timeout = '5s';");
  }],
];

/* LES PANNES : chacune doit faire crier le banc. `pglite` : elle ne se voit
   que la migration jouée. */
const PANNES = [
  // le devis : la page paie
  { nom: 'le registre du devis prend la transaction d une autre reference', fichier: DEV, avant: "  if (String(d.partnerId ?? '') !== o.reference) return null;\n", apres: '' },
  { nom: 'le devis prend une transaction portee ailleurs', fichier: DEV, avant: "  if (await porteeAilleurs(transactionId, piece.id)) return json({ error: 'transaction_deja_utilisee' }, 409);\n", apres: '' },
  { nom: 'la reference d un TPE n est pas lue (devis)', fichier: DEV, avant: "    ...formes.map((f): [string, Record<string, unknown>] => ['invoices', { payments: [{ trace: { kkiapay: { ref: f } } }] }]),\n", apres: '' },
  { nom: 'le devis refuse un paiement court avant le registre', fichier: DEV, avant: '  /* ② La transaction à SON devis', apres: "  if (enFrancs(tx.amount) + 1 < acompteDe(devisDe(piece))) return json({ error: 'montant', attendu: acompteDe(devisDe(piece)) }, 402);\n  /* ② La transaction à SON devis" },
  { nom: 'le paiement sans place est refuse sans etre range', fichier: DEV, avant: '      return await range(RAISON_SANS_PLACE);\n', apres: "      return { issue: 'rangee', raison: RAISON_SANS_PLACE, attenduXof: 0 };\n" },
  { nom: 'la place se juge a la pose, pas a l arrivee', fichier: DEV, avant: 'payee: !!l.paiement?.le, maintenant: quand.getTime() })) {', apres: 'payee: !!l.paiement?.le, maintenant: Date.now() })) {' },
  { nom: 'le surplus se perd', fichier: DEV, avant: "    await rangeAuRegistre(e.transactionId, cle, surplusXof, 'trop_percu', { pieceId });\n", apres: '' },
  { nom: 'l acompte prend tout', fichier: DEV, avant: '    const montantXof = attendu > 0 ? Math.min(e.montantXof, attendu) : e.montantXof;\n', apres: '    const montantXof = e.montantXof;\n' },
  { nom: 'le paiement court du devis se pose', fichier: DEV, avant: "    if (attendu > 0 && e.montantXof + 1 < attendu) return await range('sous_paye', attendu);\n", apres: '' },
  { nom: 'le paiement court du devis se perd', fichier: DEV, avant: "    if (attendu > 0 && e.montantXof + 1 < attendu) return await range('sous_paye', attendu);\n", apres: "    if (attendu > 0 && e.montantXof + 1 < attendu) return { issue: 'rangee', raison: 'sous_paye', attenduXof: attendu };\n" },
  { nom: 'le devis s ecrit sans condition', fichier: DEV, avant: "  if (p.updated_at) q = q.eq('updated_at', p.updated_at);\n", apres: '' },
  { nom: 'un acompte deja pose se double', fichier: DEV, avant: '    if (dejaPorte > 0) {\n      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte)', apres: '    if (false) {\n      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte)' },
  { nom: 'un devis deja regle reprend un paiement', fichier: DEV, avant: "    if (l.paiement?.moyen === 'en-ligne') return await range(RAISON_DEJA_REGLE);\n", apres: '' },
  { nom: 'l equipe n est pas prevenue', fichier: DEV, avant: "    await annonceLAcompte(pose.piece, pose.montantXof);\n    return json({ ok: true, paiementXof", apres: '    return json({ ok: true, paiementXof' },
  { nom: 'la trace du reglement manque', fichier: DEV, avant: '      reglementsEnLigne: [...traces, trace],\n', apres: '' },
  // le devis : la lecture, la place
  { nom: 'la lecture libere la place', fichier: DEV, avant: '  const { d } = await devisVu(piece);\n  const lienLu', apres: "  const { d } = await devisVu(piece);\n  if (d.lienDuDevis?.place && !placeEncoreTenue({ placeLe: d.lienDuDevis.placeLe, payee: !!d.lienDuDevis.paiement?.le, maintenant: Date.now() })) await ecris(piece, { ...(piece.data ?? {}), status: 'acceptée', lienDuDevis: { ...(piece.data?.lienDuDevis as Record<string, unknown>), place: undefined, placeLe: undefined } });\n  const lienLu" },
  { nom: 'l ouverture se reecrit a chaque lecture', fichier: DEV, avant: '  if (noterLOuverture && lienLu && !lienLu.ouvertLe) {', apres: '  if (noterLOuverture && lienLu) {' },
  { nom: 'la page ne voit pas l argent qui attend', fichier: DEV, avant: '  if (!couvre) return { d, attente };', apres: '  if (couvre || !couvre) return { d, attente };' },
  { nom: 'la place tombe pendant que l argent attend', fichier: DEV, avant: '  if (l.place && (l.paiement?.le || attente.length > 0 || placeEncoreTenue(', apres: '  if (l.place && (l.paiement?.le || placeEncoreTenue(' },
  { nom: 'une place tombee ne se remplace plus', fichier: DEV, avant: 'l.paiement?.le || attente.length > 0 || placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() })', apres: 'l.paiement?.le || attente.length > 0 || true' },
  { nom: 'une place tombee se confirme a l accueil', fichier: DEV, avant: "    if (!l.place || !placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() })) return json({ error: 'pas_place' }, 409);", apres: "    if (!l.place) return json({ error: 'pas_place' }, 409);" },
  // le devis : la relève
  { nom: 'la releve des devis sans cle', fichier: DEV, avant: "  if (!parLeService(req)) {\n    noteLeRefus('devis-en-direct',", apres: "  if (false) {\n    noteLeRefus('devis-en-direct'," },
  { nom: 'la cle des devis comparee avec ===', fichier: DEV, avant: '  return clesDuService().some((cle) => memeCle(recu, cle));', apres: '  return clesDuService().some((cle) => recu === cle);' },
  { nom: 'la releve des devis n attend pas sa page', fichier: DEV, avant: 'maintenant - recuMs < LA_RELEVE_ATTEND_MS || ', apres: '' },
  { nom: 'la releve des devis pose le TPE', fichier: DEV, avant: "  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return null;\n  const recuMs", apres: "  if (String(d.poseLe ?? '').trim()) return null;\n  const recuMs" },
  { nom: 'la releve des devis passe le jour', fichier: DEV, avant: ' || maintenant - recuMs >= PAIEMENT_EN_VERIFICATION_MS) return null;', apres: ') return null;' },
  { nom: 'la releve des devis prend les plus anciennes d abord', fichier: DEV, avant: 'b.recuMs - a.recuMs ||', apres: 'a.recuMs - b.recuMs ||' },
  { nom: 'le plafond des devis saute', fichier: DEV, avant: ')).slice(0, PLAFOND_DE_LA_RELEVE);', apres: '));' },
  { nom: 'ce que portent les devis n est pas lu avant le plafond', fichier: DEV, avant: '  for (const l of enLice) l.porteXof = porteParLaPiece(pieces.get(l.pieceId)?.data, l.transactionId);\n', apres: '' },
  { nom: 'une ligne portee ailleurs se pose quand meme', fichier: DEV, avant: '        ignorees += 1;\n        continue;\n      }\n      const pose', apres: '        ignorees += 1;\n      }\n      const pose' },
  { nom: 'la releve des devis ne marque pas', fichier: DEV, avant: '      if (!(await marqueSansTomber(l.transactionId, le, rangee))) { erreurs += 1; continue; }\n      if (rangee) rangees += 1;\n      else posees += 1;\n    } catch (e) {\n      erreurs += 1;\n      console.error(\'devis-en-direct', apres: '      if (rangee) rangees += 1;\n      else posees += 1;\n    } catch (e) {\n      erreurs += 1;\n      console.error(\'devis-en-direct' },
  { nom: 'la marque des devis sans condition', fichier: DEV, avant: "    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);\n", apres: '' },
  { nom: 'la marque des devis ecrase la ligne', fichier: DEV, avant: "update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve',", apres: "update({ data: { poseLe: le, posePar: 'releve'," },
  { nom: 'une ligne rangee par la releve des devis se dit posee', fichier: DEV, avant: "      const rangee = pose.issue === 'rangee';", apres: '      const rangee = false;' },
  { nom: 'la releve des devis a blanc pose quand meme', fichier: DEV, avant: '  if (b?.aBlanc === true) {', apres: '  if (false) {' },
  { nom: 'l action des devis n est pas branchee', fichier: DEV, avant: "    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n", apres: '' },
  { nom: 'la version des devis ne bouge pas', fichier: DEV, avant: "const VERSION = '2026-12-16-a · ", apres: "const VERSION = '2026-12-03-a · " },
  { nom: 'le bloc de la cle retouche dans les devis', fichier: DEV, avant: '  return diff === 0 && x.length > 0;', apres: '  return diff === 0;' },
  // la Boutique
  { nom: 'la Boutique refuse le paiement court avant le registre', fichier: BOU, avant: "  /* ② Le registre d'abord", apres: "  { const du = duDeLaPiece(d.lines ?? [], () => 0); if (enFrancs(tx.amount) + 1 < du) return json({ error: 'montant', attenduXof: du }, 402); }\n  /* ② Le registre d'abord" },
  { nom: 'le registre de la Boutique prend la transaction d une autre reference', fichier: BOU, avant: "  if (String(d.partnerId ?? '') !== o.reference) return null;\n", apres: '' },
  { nom: 'la Boutique prend une transaction portee ailleurs', fichier: BOU, avant: "  if (await porteeAilleurs(transactionId, commandeId)) return json({ error: 'transaction_deja_utilisee' }, 409);\n", apres: '' },
  { nom: 'la Boutique pose le paiement court', fichier: BOU, avant: "    if (e.montantXof + 1 < attendu) return await range('sous_paye', attendu);\n", apres: '' },
  { nom: 'une commande reglee reprend un paiement', fichier: BOU, avant: '    if (attendu <= 0) return await range(RAISON_COMMANDE_REGLEE);\n', apres: '' },
  { nom: 'la Boutique s ecrit sans condition', fichier: BOU, avant: "    if (row.updated_at) q = q.eq('updated_at', row.updated_at);\n", apres: '' },
  { nom: 'la releve de la Boutique sans cle', fichier: BOU, avant: "  if (!parLeService(req)) {\n    noteLeRefus('boutique',", apres: "  if (false) {\n    noteLeRefus('boutique'," },
  { nom: 'la releve de la Boutique n attend pas sa page', fichier: BOU, avant: 'maintenant - recuMs < LA_RELEVE_ATTEND_MS || ', apres: '' },
  { nom: 'la releve de la Boutique pose le TPE', fichier: BOU, avant: "  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return null;", apres: "  if (String(d.poseLe ?? '').trim()) return null;" },
  { nom: 'la releve de la Boutique ne pose pas', fichier: BOU, avant: '      const r = await regleLaCommande(l.pieceId, l);\n', apres: "      const r = { issue: 'rangee' };\n" },
  { nom: 'la releve de la Boutique a blanc pose quand meme', fichier: BOU, avant: '  if (b?.aBlanc === true) {', apres: '  if (false) {' },
  { nom: 'l action de la Boutique n est pas branchee', fichier: BOU, avant: "    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n", apres: '' },
  { nom: 'la version de la Boutique ne bouge pas', fichier: BOU, avant: "const VERSION = '2026-12-16-a';", apres: "const VERSION = '2026-10-22-a';" },
  { nom: 'le bloc de la cle retouche dans la Boutique', fichier: BOU, avant: '  return diff === 0 && x.length > 0;', apres: '  return diff === 0;' },
  // les tables, les mots
  { nom: 'les devis sortent de la table des copies de la cle', fichier: TABLE, avant: "    'supabase/functions/devis-en-direct/index.ts',\n", apres: '' },
  { nom: 'le banc de la cle oublie la Boutique', fichier: CLE_BANC, avant: "  'boutique': 'refuse',\n", apres: '' },
  { nom: 'la raison d un devis sans place n est pas dite au Trone', fichier: PORTE, avant: "  devis_sans_place: '", apres: "  devis_sans_place_: '" },
  { nom: 'la page du devis ne dit pas le paiement mis de cote', fichier: DIT, avant: '  paiement_a_ranger: ', apres: '  paiement_a_ranger_: ' },
  // la migration
  { nom: 'le reveil des devis toutes les heures', fichier: MIG, avant: "select cron.schedule('les-devis-se-posent-seuls', '*/5 * * * *',", apres: "select cron.schedule('les-devis-se-posent-seuls', '0 * * * *'," },
  { nom: 'le reveil de la Boutique se double', fichier: MIG, avant: "select cron.unschedule(jobid) from cron.job where jobname = 'la-boutique-se-pose-seule';\n", apres: '' },
  { nom: 'l appel de la Boutique se note sous les devis', fichier: MIG, avant: "'::jsonb), 'boutique');$$);", apres: "'::jsonb), 'devis-en-direct');$$);" },
  { nom: 'le guet ouvert a l equipe', fichier: MIG, avant: 'revoke execute on function public.guet_des_paiements_en_ligne(integer) from public, anon, authenticated;', apres: 'revoke execute on function public.guet_des_paiements_en_ligne(integer) from public;' },
  { nom: 'la table des appels sans RLS', fichier: MIG, avant: 'alter table public.releves_en_ligne enable row level security;\n', apres: '' },
  { nom: 'le guet d avant reste', fichier: MIG, avant: 'drop function if exists public.guet_des_paiements_en_ligne(integer);\n', apres: '' },
  { nom: 'le guet tait le delai', fichier: MIG, pglite: true, avant: "      when r.status_code is null and coalesce(r.timed_out, false) then 'délai dépassé : la base n''a pas attendu la réponse'\n", apres: '' },
  { nom: 'le guet tait l action inconnue', fichier: MIG, pglite: true, avant: "      when r.status_code = 400 and v_rep ->> 'error' = 'action' then 'action inconnue : la fonction n''est pas encore en 2026-12-16-a'\n", apres: '' },
  { nom: 'le guet tait les ignorees', fichier: MIG, pglite: true, avant: "    ignorees := case when (v_rep ->> 'ignorees') ~ '^\\d{1,9}$' then (v_rep ->> 'ignorees')::integer end;\n", apres: '' },
  { nom: 'les vieux appels restent', fichier: MIG, pglite: true, avant: "with oubli as (delete from public.releves_en_ligne where le < now() - interval '2 days')", apres: 'with oubli as (select 1)' },
  { nom: 'le guet dit l avenir avant le passe', fichier: MIG, pglite: true, avant: '     order by j.le desc, j.requete desc', apres: '     order by j.le, j.requete' },
  { nom: 'le guet s en tient a toujours', fichier: MIG, pglite: true, avant: '     where j.le > now() - make_interval(hours => v_nb)\n', apres: '' },
];

/* Une fonction Edge, prête pour le harnais : sans l'import du client (le harnais le donne), transpilée en cjs. */
async function transpile(texte, sortie) {
  const src = texte.replace(/^﻿/, '').replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
  const { code } = await transform(src, { loader: 'ts', format: 'cjs', target: 'es2022' });
  writeFileSync(sortie, code);
  return sortie;
}

let bundle = null;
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
  writeFileSync(textes, JSON.stringify(Object.fromEntries(LUS.map((f) => [f, lit(f)]))));
  env.PAIEMENTS_TEXTES = textes;
  env.PAIEMENTS_DEVIS = await transpile(lit(DEV), path.join(travail, `devis-${k}.cjs`));
  env.PAIEMENTS_BOUTIQUE = await transpile(lit(BOU), path.join(travail, `boutique-${k}.cjs`));
  if (!bundle) {
    bundle = path.join(travail, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-les-paiements-en-ligne-se-posent.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
    });
  }
  let sortie = '';
  let ko = 0;
  try {
    sortie = execFileSync(process.execPath, [bundle], { env, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT '));
    ko = ligne ? JSON.parse(ligne.slice(9)).ko : 1;
  } catch (e) {
    sortie = `${e?.stdout ?? ''}\n${e?.stderr ?? ''}\n${e?.message ?? e}`;
    ko = 1;
  }
  if (!posee) throw new Error(`panne « ${panne.nom} » : rien n'a été posé`);
  const lignes = [];
  for (const [nom, juge] of BRANCHEMENTS) {
    let tient = false;
    try { tient = !!juge(lit); } catch { tient = false; }
    lignes.push(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ko += 1;
  }
  return { ko, sortie: `${sortie}\n${lignes.join('\n')}` };
}

let code = 0;
try {
  if (!prouve) {
    const r = await seance(null, 0);
    process.stdout.write(`${r.sortie.split('\n').filter((l) => !l.startsWith('RESULTAT ')).join('\n')}\n`);
    console.log(r.ko ? `\nLES PAIEMENTS EN LIGNE : ${r.ko} echec(s).` : '\nLes paiements en ligne se posent : tout tient.');
    code = r.ko ? 1 : 0;
  } else {
    const temoin = await seance(null, 0);
    if (temoin.ko) {
      process.stdout.write(`${temoin.sortie.split('\n').filter((l) => l.startsWith('ECHEC') || l.startsWith('       attendu')).join('\n')}\n`);
      console.log('Le banc est rouge sans panne : rien a prouver.');
      code = 1;
    } else {
      let prouvees = 0;
      let jouees = 0;
      const seulement = (process.argv.find((a) => a.startsWith('--seulement=')) ?? '').slice('--seulement='.length).split(',').filter(Boolean);
      for (const [i, panne] of PANNES.entries()) {
        if (seulement.length && !seulement.some((m) => panne.nom.includes(m))) continue;
        if (panne.pglite && !AVEC_PGLITE) { console.log(`SAUTE      ${panne.nom} (PGlite absent : BANC_PGLITE=…)`); continue; }
        jouees += 1;
        let r;
        try { r = await seance(panne, i + 1); } catch (e) { console.log(`INTROUVABLE ${panne.nom} : ${e?.message ?? e}`); code = 1; continue; }
        const cris = r.sortie.split('\n').filter((l) => l.startsWith('ECHEC')).map((l) => l.slice(6, 96));
        if (r.ko > 0) prouvees += 1;
        console.log(`${r.ko > 0 ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${panne.nom} (${cris.length} cri(s) : ${cris[0] ?? ''})`);
      }
      console.log(prouvees === jouees ? `PROUVÉ : ${prouvees}/${jouees} pannes font crier le banc.` : `NON PROUVÉ : ${jouees - prouvees} panne(s) passent le banc.`);
      if (prouvees !== jouees) code = 1;
    }
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}
process.exit(code);
