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
   et à la page, la migration ; depuis la contre-relecture d'A1, la page du
   devis (la page rendue, relue), les mots de la Boutique et leur anglais, le
   registre du Trône devant une ligne mise à part.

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
/* La contre-relecture d'A1 (16 décembre 2026) : la page du devis, les mots de la Boutique (et leur anglais), le registre du Trône. */
const APP = 'src/apps/devis/App.tsx';
const BSRV = 'src/shared/boutique-serveur.ts';
const BEN = 'src/apps/couronne/i18n/en-boutique.ts';
const REC = 'src/shared/receipts.ts';
const LUS = [DEV, BOU, MIG, TABLE, CLE_PUR, CLE_BANC, PORTE, DIT, APP, BSRV, BEN, REC];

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
  /* La contre-relecture d'A1 : le lien prouvé avec la pièce, la limite d'essais, la relève qui relit KkiaPay et met à part. */
  'function porteParLaPiece(', 'function lienDeLaTransaction(', 'function laReferenceDeKkiaPay(', 'async function tropDeRefus(',
  'async function noteUnRefus(', 'async function metsLaLigneAPart(', 'async function ceQueKkiaPayDitDeLaLigne(', 'function enTacheDeFond(',
];
const LIGNES_COMMUNES = [
  'const LA_CHANCE_DE_SA_PAGE_MS = ', 'const LA_RELEVE_ATTEND_MS = ', 'const PAIEMENT_EN_VERIFICATION_MS = ', 'const PLAFOND_DE_LA_RELEVE = ',
  'const ESSAIS_D_ECRITURE = ', 'const enFrancs = ', 'const versementDe = ', 'const lesPlusRecentes = ',
  'const jetonDeLaRequete = ', 'const clesDuService = ',
  'const MARGE_DES_HORLOGES_MS = ', 'const REFUS_PAR_PIECE_ET_PAR_HEURE = ', 'const LA_RELEVE_REND_LA_MAIN_MS = ',
  'type Encaissement = ', 'type LienDeLaTransaction =',
];
/* Une phrase d'un dictionnaire de mots, par sa clé (`  clé: '…',`). */
const phraseDe = (t, cle) => { const m = new RegExp(`^  ${cle}: '([^']*)',$`, 'm').exec(t); return m ? m[1] : null; };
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
  ['C5 l ordre de payer (devis) : la limite, KkiaPay, le lien prouve avec CE devis, portee ailleurs, puis le registre, puis seulement la pose ; un seul refus de montant avant le registre, SANS reference prouvee ; chaque refus rend la page', (l) => {
    const p = sansCommentaires(fonctionDe(l(DEV), 'async function payer(') ?? '');
    const avantLeRegistre = p.slice(0, p.indexOf('await inscrisAuRegistre('));
    const apresLaPage = p.slice(p.indexOf('  const refuse = async (corps'));
    return dansLOrdre(p, ['  const refuse = async (corps: Record<string, unknown>, status: number) => json({ ...corps, page: await laPageRelue(jeton) }, status);',
      'await tropDeRefus(SEAU_DES_REFUS, piece.id)', 'await transaction(transactionId)', "!== 'SUCCESS'", 'lienDeLaTransaction(tx, reference, devisDe(piece).lienDuDevis?.creeLe)',
      'if (!lien.ok) return await refusCompte({ error: lien.refus }, 409);', 'await porteeAilleurs(transactionId, piece.id)',
      "if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu) return await refusCompte({ error: 'montant', attendu }, 402);",
      'await inscrisAuRegistre(', "if (!e) return await refusCompte({ error: 'transaction_deja_utilisee' }, 409);", 'await poseLAcompte(piece.id, e)'])
      && !/acompteDe\(|placeEncoreTenue\(|accepteLe|libere/.test(avantLeRegistre)
      && (avantLeRegistre.match(/'montant'/g) ?? []).length === 1
      && !/return json\(\{ error/.test(apresLaPage);
  }],
  ['C6 l ordre de regler (Boutique) : la limite, KkiaPay, le lien prouve avec CETTE commande, portee ailleurs, puis le registre, puis seulement le du ; les lignes figees, jamais le catalogue', (l) => {
    const p = sansCommentaires(fonctionDe(l(BOU), 'async function regler(') ?? '');
    const avantLeRegistre = p.slice(0, p.indexOf('await inscrisAuRegistre('));
    const r = sansCommentaires(fonctionDe(l(BOU), 'async function regleLaCommande(') ?? '');
    return dansLOrdre(p, ['await tropDeRefus(SEAU_DES_REFUS, commandeId)', 'await transaction(transactionId)', "!== 'SUCCESS'", 'lienDeLaTransaction(tx, reference, d.boutique?.creeLe)',
      'if (!lien.ok) return await refusCompte({ error: lien.refus }, 409);', 'await porteeAilleurs(transactionId, commandeId)',
      "if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu) {", 'await inscrisAuRegistre(',
      "if (!e) return await refusCompte({ error: 'transaction_deja_utilisee' }, 409);", 'await regleLaCommande(commandeId, e)'])
      && !/catalogue\(/.test(avantLeRegistre) && (avantLeRegistre.match(/'montant'/g) ?? []).length === 1
      && r.length > 0 && !/catalogue\(/.test(r) && r.includes('  const { du, attendu } = ceQueDoitLaCommande(d);')
      && l(BOU).includes('  const du = duDeLaPiece(d?.lines ?? [], () => 0);');
  }],
  ['C7 chaque ecriture d une piece se fait sous condition (updated_at) ; une seule par fonction', (l) => {
    const d = sansCommentaires(l(DEV)); const b = sansCommentaires(l(BOU));
    return (d.match(/\.from\('invoices'\)\.update\(/g) ?? []).length === 1
      && d.includes("  let q = admin.from('invoices').update({ data }).eq('id', p.id);\n  if (p.updated_at) q = q.eq('updated_at', p.updated_at);")
      && (b.match(/\.from\('invoices'\)\.update\(/g) ?? []).length === 1
      && b.includes("    let q = admin.from('invoices').update({ data: neuf }).eq('id', commandeId);\n    if (row.updated_at) q = q.eq('updated_at', row.updated_at);")
      && [d, b].every((t) => t.includes("    let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);\n    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);")
        && t.includes("    let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), releve, releveRaison: raison, releveLe: le } }).eq('id', transactionId);\n    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);"));
  }],
  ['C8 la lecture du devis n ecrit que la marque d ouverture, une fois ; plus rien ne libere une place en lisant', (l) => {
    const r = sansCommentaires(fonctionDe(l(DEV), 'async function lire(') ?? '');
    return (r.match(/ecris\(/g) ?? []).length === 1
      && r.includes("  if (noterLOuverture && lienLu && !lienLu.ouvertLe) {\n    await ecris(piece, { ...(piece.data ?? {}), lienDuDevis: { ...lienLu, ouvertLe: new Date().toISOString() } });")
      && !/libere|\.update\(/i.test(r) && !l(DEV).includes('libereLaPlaceSiTropTard');
  }],
  ['C9 les releves lisent ce que portent les pieces AVANT le plafond, comptent les traitees, rendent la main a temps, mettent a part, RELISENT KKIAPAY, posent par le chemin de la page, previennent en tache de fond', (l) =>
    [[DEV, '      const pose = await poseLAcompte(l.pieceId, { ...l, ...(kkia.payeLe ? { payeLe: kkia.payeLe } : {}) });', 'referenceDuDevis(l.pieceId)'],
      [BOU, '      const r = await regleLaCommande(l.pieceId, { ...l, ...(kkia.payeLe ? { payeLe: kkia.payeLe } : {}) });', 'referenceDePaiement(l.pieceId)']].every(([f, chemin, reference]) => {
      const r = laReleve(l(f));
      return dansLOrdre(r, ['  for (const l of enLice) l.porteXof = porteParLaPiece(pieces.get(l.pieceId)?.data, l.transactionId);', '  const aPoser = lesPlusRecentes(', '  if (b?.aBlanc === true) {',
        '    if (traitees >= PLAFOND_DE_LA_RELEVE || Date.now() - maintenant > LA_RELEVE_REND_LA_MAIN_MS) break;', '      if (await porteeAilleurs(l.transactionId, l.pieceId)) {',
        "metsAPartSansTomber(l.transactionId, le, 'ignoree', 'portee_ailleurs')", `      const kkia = await ceQueKkiaPayDitDeLaLigne(l, ${reference});`,
        "metsAPartSansTomber(l.transactionId, le, 'refusee', kkia.raison)", chemin, 'await marqueSansTomber(l.transactionId, le, rangee)'])
        && !/\.(insert|upsert|delete)\(/.test(sansCommentaires(r)) && !/await annonce/.test(sansCommentaires(r))
        && l(f).includes("  if (String(d.releve ?? '').trim()) return null;");
    })],
  /* La version des devis peut monter (18 décembre 2026, Rubis, lot 2 : 2026-12-18-a), jamais redescendre sous A1. */
  ['C10 les versions 2026-12-16-a (ou plus recente pour les devis)', (l) =>
    (/const VERSION = '(\d{4}-\d{2}-\d{2}-[a-z]) · /.exec(l(DEV))?.[1] ?? '') >= '2026-12-16-a' && l(BOU).includes("const VERSION = '2026-12-16-a';")],
  ['C11 les raisons et les refus sont dits : au Trone (encaissements, la releve) et sur la page du devis, sans jamais « Reessayez » apres un debit', (l) => {
    const p = l(PORTE); const t = l(DIT);
    const apresUnDebit = ['paiement_a_ranger', 'paiement_en_cours', 'montant', 'pas_pour_cette_piece', 'avant_la_piece', 'trop_d_essais', 'kkiapay', 'transaction_deja_utilisee'];
    return ["  devis_sans_place: '", "  devis_deja_regle: '", "  commande_deja_reglee: '"].every((x) => p.includes(x))
      && ['inconnue_de_kkiapay', 'pas_reussie_chez_kkiapay', 'montant_different', 'pas_pour_cette_piece', 'portee_ailleurs'].every((x) => phraseDe(p, x))
      && ['paiement_a_ranger', 'paiement_en_cours', 'transaction_deja_utilisee', 'ecriture', 'transaction_introuvable'].every((x) => phraseDe(t, x))
      && apresUnDebit.every((x) => { const ph = phraseDe(t, x); return !!ph && !/R[ée]essayez/.test(ph); })
      && phraseDe(t, 'paiement_a_ranger') === 'Votre paiement est bien reçu. La Maison le vérifie et vous écrit.'
      && /const PAIEMENT_PAS_ENCORE_VERIFIE = '[^']*Ne payez pas une seconde fois\.';/.test(t) && !/const PAIEMENT_PAS_ENCORE_VERIFIE = '[^']*R[ée]essayez/.test(t)
      && t.includes('export const ditLeRefusDuPaiement = (e?: string): string => DIT_DU_PAIEMENT[e ?? \'\'] ?? DIT_DU_DEVIS[e ?? \'\'] ?? PAIEMENT_PAS_ENCORE_VERIFIE;')
      && l(DEV).includes("const RAISON_SANS_PLACE = 'devis_sans_place';") && l(DEV).includes("const RAISON_DEJA_REGLE = 'devis_deja_regle';")
      && l(BOU).includes("const RAISON_COMMANDE_REGLEE = 'commande_deja_reglee';");
  }],
  ['C13 la page du devis prend la page rendue avec une erreur, se relit sans elle, dit le refus d un paiement sans « Reessayez », et tait le sceau sous un argent recu', (l) => {
    const a = l(APP);
    return a.includes('    if (r.page) setPage(r.page);\n    if (!r.ok || !r.page) { setErreur(dire(r.error)); return false; }')
      && dansLOrdre(a, ['      const r = await paieLAcompte(jeton, transactionId);', '      if (!r.ok && !r.page) {', '        const relue = await lisLeDevis(jeton);', '      applique(r, ditLeRefusDuPaiement);'])
      && a.includes('          {page.acompteXof > 0 && (page.recuXof ?? 0) > 0 ? (');
  }],
  ['C14 la Boutique dit chaque refus du reglement (ecriture comprise, m12), en francais et en anglais', (l) => {
    const s = l(BSRV); const en = l(BEN);
    const codes = ['ecriture', 'paiement_en_cours', 'paiement_a_ranger', 'deja_reglee', 'commande_introuvable', 'pas_pour_cette_piece', 'avant_la_piece',
      'transaction_deja_utilisee', 'transaction_introuvable', 'trop_d_essais', 'echec', 'kkiapay'];
    const phrases = [...s.matchAll(/^ {4}case '[^']+':(?: case '[^']+':)* return '([^']+)';$/gm)].map((m) => m[1]);
    return codes.every((c) => new RegExp(`case '${c}':`).test(s))
      && s.includes("    case 'ecriture': case 'paiement_en_cours': return '")
      && phrases.length >= 20 && phrases.every((ph) => en.includes(`  "${ph}": "`));
  }],
  ['C15 le registre du Trone montre « a rapprocher » une ligne mise a part par la releve, avant de la prendre pour un acompte', (l) =>
    dansLOrdre(l(REC), ['    const miseAPart = miseAPartParLaReleve(p);', '    if (miseAPart) {', "    if (marque || !String(p.partnerId ?? '').trim()) {"])
      && l(PORTE).includes("export const miseAPartParLaReleve = (p: { releve?: unknown } | null | undefined): 'refusee' | 'ignoree' | null =>")],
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
      && m.includes("set local lock_timeout = '5s';")
      && m.includes('  ignorees  integer,\n  refusees  integer,\n  erreurs   integer,')
      && m.includes("      when coalesce(refusees, 0) > 0 then 'une ligne au moins refusée : KkiaPay ne la confirme pas (à rapprocher au Trône)'");
  }],
];

/* LES PANNES : chacune doit faire crier le banc. `pglite` : elle ne se voit
   que la migration jouée. */
const PANNES = [
  // le devis : la page paie
  { nom: 'le registre du devis prend la transaction d une autre reference', fichier: DEV, avant: "  if (String(d.partnerId ?? '') !== o.reference) return null;\n", apres: '' },
  { nom: 'le devis prend une transaction portee ailleurs', fichier: DEV, avant: "    if (await porteeAilleurs(transactionId, piece.id)) return await refusCompte({ error: 'transaction_deja_utilisee' }, 409);\n", apres: '' },
  { nom: 'la reference d un TPE n est pas lue (devis)', fichier: DEV, avant: "    ...formes.map((f): [string, Record<string, unknown>] => ['invoices', { payments: [{ trace: { kkiapay: { ref: f } } }] }]),\n", apres: '' },
  { nom: 'le devis refuse avant le registre un paiement court a la reference prouvee', fichier: DEV, avant: "    if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu)", apres: '    if (attendu > 0 && enFrancs(tx.amount) + 1 < attendu)' },
  { nom: 'un paiement court sans reference s inscrit (devis)', fichier: DEV, avant: "    if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu) return await refusCompte({ error: 'montant', attendu }, 402);\n", apres: '' },
  { nom: 'un refus de la pose n est pas range', fichier: DEV, avant: '    if (!j.pose) return await range(j.raison, j.attenduXof);\n', apres: "    if (!j.pose) return { issue: 'rangee', raison: j.raison, attenduXof: j.attenduXof, piece, neuf: false };\n" },
  { nom: 'la place se juge a la pose, pas a l arrivee', fichier: DEV, avant: 'payee: !!l.paiement?.le, maintenant: arrivee })) {', apres: 'payee: !!l.paiement?.le, maintenant: Date.now() })) {' },
  { nom: 'le surplus se perd', fichier: DEV, avant: "    await rangeAuRegistre(e.transactionId, cle, j.surplusXof, 'trop_percu', { pieceId });\n", apres: "    await rangeAuRegistre(e.transactionId, cle, 0, 'trop_percu', { pieceId });\n" },
  { nom: 'l acompte prend tout', fichier: DEV, avant: '  const pose = Math.min(montantXof, attendu);\n', apres: '  const pose = montantXof;\n' },
  { nom: 'le paiement court du devis se pose', fichier: DEV, avant: "  if (montantXof + 1 < attendu) return { pose: false, raison: 'sous_paye', attenduXof: attendu };\n", apres: '' },
  { nom: 'le devis s ecrit sans condition', fichier: DEV, avant: "  if (p.updated_at) q = q.eq('updated_at', p.updated_at);\n", apres: '' },
  { nom: 'un acompte deja pose se double', fichier: DEV, avant: '    if (dejaPorte > 0) {\n      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte)', apres: '    if (false) {\n      await rangeAuRegistre(e.transactionId, cle, Math.max(0, e.montantXof - dejaPorte)' },
  { nom: 'un devis deja regle reprend un paiement', fichier: DEV, avant: "  if (l.paiement?.moyen === 'en-ligne') return { pose: false, raison: RAISON_DEJA_REGLE, attenduXof: 0 };\n", apres: '' },
  { nom: 'l equipe n est pas prevenue', fichier: DEV, avant: '      enTacheDeFond(annonceLAcompte(pose.piece, pose.montantXof));\n      return json({ ok: true, paiementXof', apres: '      return json({ ok: true, paiementXof' },
  { nom: 'la trace du reglement manque', fichier: DEV, avant: '      reglementsEnLigne: [...traces, trace],\n', apres: '' },
  // le devis : le lien avec la pièce, la limite, ce qui est déjà ailleurs (contre-relecture A1)
  { nom: 'le lien ignore la reference que porte KkiaPay', fichier: DEV, avant: "  if (saReference) return saReference === reference ? { ok: true, preuve: 'reference', payeLe } : { ok: false, refus: 'pas_pour_cette_piece' };\n", apres: "  if (saReference) return { ok: true, preuve: 'reference', payeLe };\n" },
  { nom: 'une vieille transaction regle une piece neuve', fichier: DEV, avant: "  if (Number.isFinite(paye) && Number.isFinite(nee) && paye + MARGE_DES_HORLOGES_MS < nee) return { ok: false, refus: 'avant_la_piece' };\n", apres: '' },
  { nom: 'la limite d essais du devis saute', fichier: DEV, avant: "  if (await tropDeRefus(SEAU_DES_REFUS, piece.id)) return await refuse({ error: 'trop_d_essais' }, 429);\n", apres: '' },
  { nom: 'les champs de KkiaPay se journalisent avec leurs valeurs', fichier: DEV, avant: '    champs: Object.keys(tx as object).sort(),', apres: '    champs: tx,' },
  { nom: 'l autre forme du numero au registre n est pas lue', fichier: DEV, avant: '  return (sousLAutreForme ?? []).length > 0;\n', apres: '  return false;\n' },
  { nom: 'la reference d un TPE sous son autre forme n est pas lue', fichier: DEV, avant: '  const formes = [tx, autre];\n', apres: '  const formes = [tx];\n' },
  { nom: 'ce que porte la piece ignore l autre forme du TPE', fichier: DEV, avant: "  const formes = [tx, /^rcp_/i.test(tx) ? tx.replace(/^rcp_/i, '') : `rcp_${tx}`];\n", apres: '  const formes = [tx];\n' },
  { nom: 'le rendez-vous du devis se dit porte ailleurs', fichier: DEV, avant: " && String(v?.invoiceId ?? '') !== pieceId)))", apres: ')))' },
  { nom: 'l argent deja range se pose', fichier: DEV, avant: "    if (e.dejaRangee) return { issue: 'rangee', raison: 'deja_rangee', attenduXof: 0, piece, neuf: false };\n", apres: '' },
  { nom: 'l acompte depasse le reste du', fichier: DEV, avant: '  return acompte > 0 ? Math.min(acompte, reste) : reste;', apres: '  return acompte > 0 ? acompte : reste;' },
  { nom: 'un devis paye redescend a confirme', fichier: DEV, avant: "      status: String(piece.data?.status ?? '') === 'payée' ? 'payée' : 'confirmé',", apres: "      status: 'confirmé'," },
  { nom: 'l arrivee se juge a l inscription, pas a KkiaPay', fichier: DEV, avant: '    const arrivee = Date.parse(String(e.payeLe || e.recuLe));', apres: '    const arrivee = Date.parse(String(e.recuLe));' },
  { nom: 'l argent mis de cote n est pas annonce (devis)', fichier: DEV, avant: '    if (pose.neuf) enTacheDeFond(annonceLArgentMisDeCote(pose.piece, e.montantXof, pose.raison));\n', apres: '' },
  { nom: 'un refus du paiement ne rend pas la page', fichier: DEV, avant: 'json({ ...corps, page: await laPageRelue(jeton) }, status);', apres: 'json(corps, status);' },
  // le devis : la lecture, la place
  { nom: 'la lecture libere la place', fichier: DEV, avant: '  const vu = await devisVu(piece);\n  const lienLu', apres: "  const vu = await devisVu(piece);\n  { const d = vu.d; if (d.lienDuDevis?.place && !placeEncoreTenue({ placeLe: d.lienDuDevis.placeLe, payee: !!d.lienDuDevis.paiement?.le, maintenant: Date.now() })) await ecris(piece, { ...(piece.data ?? {}), status: 'acceptée', lienDuDevis: { ...(piece.data?.lienDuDevis as Record<string, unknown>), place: undefined, placeLe: undefined } }); }\n  const lienLu" },
  { nom: 'l ouverture se reecrit a chaque lecture', fichier: DEV, avant: '  if (noterLOuverture && lienLu && !lienLu.ouvertLe) {', apres: '  if (noterLOuverture && lienLu) {' },
  { nom: 'la page ne voit pas l argent qui attend', fichier: DEV, avant: '  if (!posable) return { d, attente, recuXof };', apres: '  if (posable || !posable) return { d, attente, recuXof };' },
  { nom: 'la page prend la premiere attente, posable ou non', fichier: DEV, avant: 'attente.find((x) => jugeLaPose(d, x.montantXof, x.arriveeMs).pose)', apres: 'attente[0]' },
  { nom: 'la page montre l argent porte par une autre piece', fichier: DEV, avant: '    if (await porteeAilleurs(String(l.id), piece.id)) continue;\n', apres: '' },
  { nom: 'la place tombe pendant que l argent attend', fichier: DEV, avant: '  if (l.place && (l.paiement?.le || attente.length > 0 || placeEncoreTenue(', apres: '  if (l.place && (l.paiement?.le || placeEncoreTenue(' },
  { nom: 'une place tombee ne se remplace plus', fichier: DEV, avant: 'l.paiement?.le || attente.length > 0 || placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() })', apres: 'l.paiement?.le || attente.length > 0 || true' },
  { nom: 'une place tombee se confirme a l accueil', fichier: DEV, avant: "    if (!l.place || !placeEncoreTenue({ placeLe: l.placeLe, payee: false, maintenant: Date.now() })) return json({ error: 'pas_place' }, 409);", apres: "    if (!l.place) return json({ error: 'pas_place' }, 409);" },
  // le devis : la relève
  { nom: 'la releve des devis sans cle', fichier: DEV, avant: "  if (!parLeService(req)) {\n    noteLeRefus('devis-en-direct',", apres: "  if (false) {\n    noteLeRefus('devis-en-direct'," },
  { nom: 'la cle des devis comparee avec ===', fichier: DEV, avant: '  return clesDuService().some((cle) => memeCle(recu, cle));', apres: '  return clesDuService().some((cle) => recu === cle);' },
  { nom: 'la releve des devis n attend pas sa page', fichier: DEV, avant: 'maintenant - recuMs < LA_RELEVE_ATTEND_MS || ', apres: '' },
  { nom: 'la releve des devis pose le TPE', fichier: DEV, avant: "  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return null;\n  /* Mise à part par une relève", apres: "  if (String(d.poseLe ?? '').trim()) return null;\n  /* Mise à part par une relève" },
  { nom: 'la releve des devis passe le jour', fichier: DEV, avant: ' || maintenant - recuMs >= PAIEMENT_EN_VERIFICATION_MS) return null;', apres: ') return null;' },
  { nom: 'la releve des devis prend les plus anciennes d abord', fichier: DEV, avant: 'b.recuMs - a.recuMs ||', apres: 'a.recuMs - b.recuMs ||' },
  { nom: 'le plafond des devis saute', fichier: DEV, avant: '    if (traitees >= PLAFOND_DE_LA_RELEVE || Date.now()', apres: '    if (Date.now()' },
  { nom: 'la releve des devis ne rend jamais la main', fichier: DEV, avant: '    if (traitees >= PLAFOND_DE_LA_RELEVE || Date.now() - maintenant > LA_RELEVE_REND_LA_MAIN_MS) break;', apres: '    if (traitees >= PLAFOND_DE_LA_RELEVE) break;' },
  { nom: 'ce que portent les devis n est pas lu avant le plafond', fichier: DEV, avant: '  for (const l of enLice) l.porteXof = porteParLaPiece(pieces.get(l.pieceId)?.data, l.transactionId);\n', apres: '' },
  { nom: 'une ligne portee ailleurs se pose quand meme', fichier: DEV, avant: '        else erreurs += 1;\n        continue;\n      }\n      /* KkiaPay relu', apres: '        else erreurs += 1;\n      }\n      /* KkiaPay relu' },
  { nom: 'la releve des devis ne relit pas KkiaPay', fichier: DEV, avant: '      const kkia = await ceQueKkiaPayDitDeLaLigne(l, referenceDuDevis(l.pieceId));\n', apres: "      const kkia = { ok: true, payeLe: undefined, raison: '' };\n" },
  { nom: 'la releve pose une ligne que KkiaPay rattache a une autre piece', fichier: DEV, avant: "  if (saReference && saReference !== reference) return { ok: false, raison: 'pas_pour_cette_piece' };\n", apres: '' },
  { nom: 'la releve pose un autre montant que celui de KkiaPay', fichier: DEV, avant: "  if (Math.abs(enFrancs(tx.amount) - l.montantXof) > 1) return { ok: false, raison: 'montant_different' };\n", apres: '' },
  { nom: 'une ligne mise a part repasse', fichier: DEV, avant: "  if (String(d.releve ?? '').trim()) return null;\n", apres: '' },
  { nom: 'la releve des devis attend ses annonces', fichier: DEV, avant: "      if (pose.issue === 'posee') enTacheDeFond(annonceLAcompte(pose.piece, pose.montantXof));", apres: "      if (pose.issue === 'posee') await annonceLAcompte(pose.piece, pose.montantXof);" },
  { nom: 'la releve des devis ne marque pas', fichier: DEV, avant: '      if (!(await marqueSansTomber(l.transactionId, le, rangee))) { erreurs += 1; continue; }\n      if (rangee) rangees += 1;\n      else posees += 1;\n    } catch (e) {\n      erreurs += 1;\n      console.error(\'devis-en-direct', apres: '      if (rangee) rangees += 1;\n      else posees += 1;\n    } catch (e) {\n      erreurs += 1;\n      console.error(\'devis-en-direct' },
  { nom: 'la marque des devis sans condition', fichier: DEV, avant: "posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);\n    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);\n", apres: "posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);\n" },
  { nom: 'la mise a part des devis sans condition', fichier: DEV, avant: "releveLe: le } }).eq('id', transactionId);\n    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);\n", apres: "releveLe: le } }).eq('id', transactionId);\n" },
  { nom: 'la marque des devis ecrase la ligne', fichier: DEV, avant: "update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve',", apres: "update({ data: { poseLe: le, posePar: 'releve'," },
  { nom: 'une ligne rangee par la releve des devis se dit posee', fichier: DEV, avant: "      const rangee = pose.issue === 'rangee';", apres: '      const rangee = false;' },
  { nom: 'la releve des devis a blanc pose quand meme', fichier: DEV, avant: '  if (b?.aBlanc === true) {', apres: '  if (false) {' },
  { nom: 'l action des devis n est pas branchee', fichier: DEV, avant: "    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n", apres: '' },
  { nom: 'la version des devis redescend', fichier: DEV, avant: "const VERSION = '2026-12-18-a · ", apres: "const VERSION = '2026-12-03-a · " },
  { nom: 'le bloc de la cle retouche dans les devis', fichier: DEV, avant: '  return diff === 0 && x.length > 0;', apres: '  return diff === 0;' },
  // la Boutique
  { nom: 'la Boutique refuse avant le registre un paiement court a la reference prouvee', fichier: BOU, avant: "    if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu) {\n", apres: '    if (attendu > 0 && enFrancs(tx.amount) + 1 < attendu) {\n' },
  { nom: 'un paiement court sans reference s inscrit (Boutique)', fichier: BOU, avant: "    if (lien.preuve !== 'reference' && attendu > 0 && enFrancs(tx.amount) + 1 < attendu) {\n      return await refusCompte({ error: 'montant', payeXof: enFrancs(tx.amount), attenduXof: attendu }, 402);\n    }\n", apres: '' },
  { nom: 'le registre de la Boutique prend la transaction d une autre reference', fichier: BOU, avant: "  if (String(d.partnerId ?? '') !== o.reference) return null;\n", apres: '' },
  { nom: 'la Boutique prend une transaction portee ailleurs', fichier: BOU, avant: "    if (await porteeAilleurs(transactionId, commandeId)) return await refusCompte({ error: 'transaction_deja_utilisee' }, 409);\n", apres: '' },
  { nom: 'la limite d essais de la Boutique saute', fichier: BOU, avant: "  if (await tropDeRefus(SEAU_DES_REFUS, commandeId)) return json({ error: 'trop_d_essais' }, 429);\n", apres: '' },
  { nom: 'le surplus de la Boutique se perd', fichier: BOU, avant: "    await rangeAuRegistre(e.transactionId, cle, surplus, 'trop_percu',", apres: "    await rangeAuRegistre(e.transactionId, cle, 0, 'trop_percu'," },
  { nom: 'la Boutique encaisse tout', fichier: BOU, avant: '    const montant = Math.min(e.montantXof, attendu);', apres: '    const montant = e.montantXof;' },
  { nom: 'la Boutique relit le prix du catalogue', fichier: BOU, avant: '  const du = duDeLaPiece(d?.lines ?? [], () => 0);', apres: '  const du = duDeLaPiece(d?.lines ?? [], () => 13000);' },
  { nom: 'l argent mis de cote n est pas annonce (Boutique)', fichier: BOU, avant: '    if (r.neuf) enTacheDeFond(annonceLArgentMisDeCote(r.piece, e.montantXof, r.raison));\n', apres: '' },
  { nom: 'la releve de la Boutique ne relit pas KkiaPay', fichier: BOU, avant: '      const kkia = await ceQueKkiaPayDitDeLaLigne(l, referenceDePaiement(l.pieceId));\n', apres: "      const kkia = { ok: true, payeLe: undefined, raison: '' };\n" },
  { nom: 'la Boutique pose le paiement court', fichier: BOU, avant: "    if (e.montantXof + 1 < attendu) return await range('sous_paye', attendu);\n", apres: '' },
  { nom: 'une commande reglee reprend un paiement', fichier: BOU, avant: '    if (attendu <= 0) return await range(RAISON_COMMANDE_REGLEE);\n', apres: '' },
  { nom: 'la Boutique s ecrit sans condition', fichier: BOU, avant: "    if (row.updated_at) q = q.eq('updated_at', row.updated_at);\n", apres: '' },
  { nom: 'la releve de la Boutique sans cle', fichier: BOU, avant: "  if (!parLeService(req)) {\n    noteLeRefus('boutique',", apres: "  if (false) {\n    noteLeRefus('boutique'," },
  { nom: 'la releve de la Boutique n attend pas sa page', fichier: BOU, avant: 'maintenant - recuMs < LA_RELEVE_ATTEND_MS || ', apres: '' },
  { nom: 'la releve de la Boutique pose le TPE', fichier: BOU, avant: "  if (String(d.origine ?? '') === 'tpe' || String(d.poseLe ?? '').trim()) return null;", apres: "  if (String(d.poseLe ?? '').trim()) return null;" },
  { nom: 'la releve de la Boutique ne pose pas', fichier: BOU, avant: '      const r = await regleLaCommande(l.pieceId, { ...l, ...(kkia.payeLe ? { payeLe: kkia.payeLe } : {}) });\n', apres: "      const r = { issue: 'rangee' };\n" },
  { nom: 'la releve de la Boutique a blanc pose quand meme', fichier: BOU, avant: '  if (b?.aBlanc === true) {', apres: '  if (false) {' },
  { nom: 'l action de la Boutique n est pas branchee', fichier: BOU, avant: "    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n", apres: '' },
  { nom: 'la version de la Boutique ne bouge pas', fichier: BOU, avant: "const VERSION = '2026-12-16-a';", apres: "const VERSION = '2026-10-22-a';" },
  { nom: 'le bloc de la cle retouche dans la Boutique', fichier: BOU, avant: '  return diff === 0 && x.length > 0;', apres: '  return diff === 0;' },
  // les tables, les mots
  { nom: 'les devis sortent de la table des copies de la cle', fichier: TABLE, avant: "    'supabase/functions/devis-en-direct/index.ts',\n", apres: '' },
  { nom: 'le banc de la cle oublie la Boutique', fichier: CLE_BANC, avant: "  'boutique': 'refuse',\n", apres: '' },
  { nom: 'la raison d un devis sans place n est pas dite au Trone', fichier: PORTE, avant: "  devis_sans_place: '", apres: "  devis_sans_place_: '" },
  { nom: 'la page du devis ne dit pas le paiement mis de cote', fichier: DIT, avant: '  paiement_a_ranger: ', apres: '  paiement_a_ranger_: ' },
  { nom: 'apres un debit, la page dit « Reessayez »', fichier: DIT, avant: 'il se pose sur votre devis dans quelques minutes. Ne payez pas une seconde fois.', apres: 'il se pose sur votre devis dans quelques minutes. Réessayez dans un instant.' },
  { nom: 'la raison d une ligne refusee par la releve n est pas dite au Trone', fichier: PORTE, avant: "  inconnue_de_kkiapay: '", apres: "  inconnue_de_kkiapay_: '" },
  { nom: 'la page du devis ignore la page rendue avec l erreur', fichier: APP, avant: '    if (r.page) setPage(r.page);\n', apres: '' },
  { nom: 'la page du devis ne se relit pas apres une erreur', fichier: APP, avant: '        const relue = await lisLeDevis(jeton);', apres: '        const relue = { page: undefined };' },
  { nom: 'la Boutique ne dit pas l ecriture disputee', fichier: BSRV, avant: "    case 'ecriture': case 'paiement_en_cours': return '", apres: "    case 'paiement_en_cours': return '" },
  { nom: 'l anglais de la Boutique perd une phrase', fichier: BEN, avant: '  "Votre paiement est bien reçu. La Maison le vérifie et vous écrit.": ', apres: '  "Votre paiement est bien recu. La Maison le verifie et vous ecrit.": ' },
  { nom: 'le Trone prend une ligne mise a part pour un acompte', fichier: REC, avant: '    if (miseAPart) {', apres: '    if (false) {' },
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
  { nom: 'le guet tait les refusees', fichier: MIG, pglite: true, avant: "    refusees := case when (v_rep ->> 'refusees') ~ '^\\d{1,9}$' then (v_rep ->> 'refusees')::integer end;\n", apres: '' },
  { nom: 'le guet ne dit pas la panne des refusees', fichier: MIG, pglite: true, avant: "      when coalesce(refusees, 0) > 0 then 'une ligne au moins refusée : KkiaPay ne la confirme pas (à rapprocher au Trône)'\n", apres: '' },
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
