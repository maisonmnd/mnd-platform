import { build, transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DEBUT, FIN, NOMS, declarations } from './regler-copie-serveur.mjs';

/* LA RELÈVE DU REGISTRE, ÉPROUVÉE —
   `node scripts/verifie-la-releve-du-registre.mjs [--prouve]`.

   2 décembre 2026, les Portes du paiement (P5), validées par la direction
   (https://claude.ai/artifact/5Pxy947fL9UqqgmFdM8pDn). Un paiement KkiaPay
   réussi d'une page Régler fermée trop tôt se pose seul sur sa pièce, par
   la porte de la base, sans page ni panneau du Trône ouverts : la base
   appelle `regler-la-seance` (action `poser-le-registre`) toutes les cinq
   minutes (migration 0280).

   Le harnais (`verifie-la-releve-du-registre.harnais.ts`) juge la règle pure
   (`lignesAPoser`, `porteDeLaTransaction`, `leFoyerEstEntier`), la VRAIE
   fonction sur une base simulée, et la migration jouée dans PGlite
   (BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> ; sans
   lui, cette partie SAUTE, dite). Ce lanceur lit en plus LES BRANCHEMENTS :
   l'action branchée, la clé de service (le bloc ⟨cle-du-cron⟩ recopié, ses
   tables), les chemins du filet sans merci, aucun chemin d'écriture neuf,
   la copie de la règle dans la fonction, la version, la migration.

   `--prouve` pose chaque panne EN MÉMOIRE (les textes, la fonction
   transpilée et le harnais regroupé la portent ; rien n'est écrit dans le
   dépôt) et montre que le banc crie à chacune. Une panne de la règle se
   pose aussi dans sa copie de la fonction : la comparaison des copies ne
   crie donc pas, c'est le comportement qui doit crier. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'releve-du-registre-'));
const AVEC_PGLITE = !!process.env.BANC_PGLITE;

const PUR = 'src/shared/regler-la-seance-pur.ts';
const REG = 'supabase/functions/regler-la-seance/index.ts';
const MIG = 'supabase/migrations/0280_les_paiements_se_posent_seuls.sql';
const TABLE = 'scripts/terminer-copie-serveur.mjs';
const CLE_PUR = 'src/shared/cle-du-cron-pur.ts';
const CLE_BANC = 'scripts/verifie-la-cle-du-cron.mjs';
const COPIE = 'scripts/regler-copie-serveur.mjs';
const LUS = [PUR, REG, MIG, TABLE, CLE_PUR, CLE_BANC, COPIE];

/* Le texte d'un bloc entre ses repères (la forme de terminer-copie-serveur). */
const entre = (t, nom) => {
  const a = `/* ⟨${nom}⟩ */\n`; const b = `\n/* ⟨/${nom}⟩ */`;
  const i = t.indexOf(a); const k = t.indexOf(b, i);
  return i < 0 || k < 0 ? null : t.slice(i + a.length, k);
};
/* Le corps de la relève dans la fonction : de ses aides à la porte d'entrée. */
const laReleve = (t) => { const i = t.indexOf('async function lesLignesOu<T>('); const k = t.indexOf('\nDeno.serve(', i); return i < 0 || k < 0 ? '' : t.slice(i, k); };

const BRANCHEMENTS = [
  ['C1 l action est branchee, et seulement en POST', (l) =>
    l(REG).includes("    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n    return json({ error: 'action' }, 400);")],
  ['C2 la cle de service seule : refusee, notee au journal en longueurs, 401 sans rien dire de plus', (l) =>
    l(REG).includes("  if (!parLeService(req)) {\n    noteLeRefus('regler-la-seance', clesDuService()[0] ?? '', jetonDeLaRequete(req));\n    return json({ ok: false, error: 'reserve' }, 401);\n  }")
    && l(REG).includes("const clesDuService = (): string[] => [Deno.env.get('CLE_SERVICE'), Deno.env.get('SERVICE_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]")
    && l(REG).includes('  return clesDuService().some((cle) => memeCle(recu, cle));')],
  ['C3 le bloc cle-du-cron est l original, la table des copies et le banc de la cle nomment la fonction', (l) => {
    const original = entre(l(CLE_PUR), 'cle-du-cron');
    return original !== null && entre(l(REG), 'cle-du-cron') === original
      && /\{ bloc: 'cle-du-cron', source: 'src\/shared\/cle-du-cron-pur\.ts', cibles: \[[^\]]*'supabase\/functions\/regler-la-seance\/index\.ts',\n[^\]]*\] \},/.test(l(TABLE))
      && l(CLE_BANC).includes("  'regler-la-seance': 'refuse',\n");
  }],
  ['C4 par les chemins du filet, sans le merci : rattrapeLeRegistre et rattrapeLeFoyer, apres le foyer entier', (l) => {
    const r = laReleve(l(REG));
    return r.includes('        if (!leFoyerEstEntier(rdvs)) { ignorees += 1; continue; }\n        await rattrapeLeFoyer(l.cle, rdvs, SANS_CHOIX, LA_RELEVE_ATTEND_MS, releve);')
      && r.includes('        await rattrapeLeRegistre(rdv as Ligne, SANS_CHOIX, LA_RELEVE_ATTEND_MS, releve);')
      && !r.includes('choixDeLaPage(');
  }],
  ['C5 aucun chemin d ecriture neuf : une seule ecriture, la marque au registre (rangee comprise), sous condition', (l) => {
    const r = laReleve(l(REG)).replace(/\/\*[\s\S]*?\*\//g, '');
    return r.length > 0 && (r.match(/\.update\(/g) ?? []).length === 1 && !/\.(insert|upsert|delete|rpc)\(/.test(r)
      && r.includes("let q = admin.from('payments').update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } }).eq('id', transactionId);\n    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);");
  }],
  ['C6 ce que les pieces portent est lu AVANT le plafond pour toutes les lignes en lice, et la marque suit ce qu elles portent apres', (l) => {
    const r = laReleve(l(REG));
    return r.includes('  const enLice = [...lignesAPoser(lignes, maintenant, Infinity), ...lignesAMarquer(lignes, maintenant, Infinity)];\n  const porte = enLice.length ? await ceQuiEstPorte(enLice) : new Map<string, number>();')
      && r.includes('  const aPoser = lignesAPoser(avecCeQuiEstPorte, maintenant);\n  const aMarquer = lignesAMarquer(avecCeQuiEstPorte, maintenant);')
      && r.includes('    const apres = await ceQuiEstPorte(relues);');
  }],
  ['C7 la fonction porte la copie EXACTE de la regle, releve comprise', (l) => {
    const d = declarations(l(PUR));
    if (NOMS.some((x) => !d.has(x))) return false;
    const t = l(REG); const a = t.indexOf(DEBUT); const b = t.indexOf(FIN);
    return a >= 0 && b > a && t.slice(a + DEBUT.length, b).trim() === NOMS.map((x) => d.get(x)).join('\n\n')
      /* La liste se termine par la releve ; depuis le 25 decembre 2026, la fenetre sans suite la suit, juste avant la borne. */
      && l(COPIE).includes("  'porteDeLaTransaction', 'laLigneDeLaReleve', 'lesPlusRecentes', 'lignesAPoser', 'lignesAMarquer', 'leFoyerEstEntier',\n")
      && l(COPIE).includes("  'ISSUES_DE_LA_FENETRE', 'IssueDeLaFenetre', 'FenetreDuLien', 'motifDeLaFenetre',\n];");
  }],
  ['C8 la version 2026-12-25-a ; la chance de sa page et le jour de verification ne vivent qu une fois', (l) =>
    l(REG).includes("const VERSION = '2026-12-25-a';")
    && (l(REG).match(/const LA_CHANCE_DE_SA_PAGE_MS = /g) ?? []).length === 1
    && (l(REG).match(/const PAIEMENT_EN_VERIFICATION_MS = /g) ?? []).length === 1],
  ['C9 la migration : retiree puis reposee, toutes les cinq minutes, l appel exact, la table et le guet fermes, le repli dit', (l) => {
    const m = l(MIG);
    return m.includes("select cron.unschedule(jobid) from cron.job where jobname = 'les-paiements-se-posent-seuls';\nselect cron.schedule('les-paiements-se-posent-seuls', '*/5 * * * *',")
      && m.includes("values (public.appelle_fonction_edge('regler-la-seance', '{\"action\":\"poser-le-registre\",\"source\":\"cron\"}'::jsonb));$$);")
      && m.includes('alter table public.releves_du_registre enable row level security;')
      && m.includes('revoke all on table public.releves_du_registre from public, anon, authenticated;')
      && m.includes('revoke execute on function public.guet_de_la_releve(integer) from public, anon, authenticated;')
      && m.includes("--   select cron.unschedule('les-paiements-se-posent-seuls');")
      && m.includes("set local lock_timeout = '5s';");
  }],
];

/* LES PANNES : chacune doit faire crier le banc. `pglite` : elle ne se voit
   que la migration jouée. Une panne de la RÈGLE se pose aussi dans sa copie
   de la fonction, comme la réécrirait regler-copie-serveur : c'est le
   comportement qui doit crier, pas seulement la comparaison des copies (C7). */
const PANNES = [
  // la règle pure (et sa copie dans la fonction)
  { nom: 'la releve n attend pas sa page', fichier: PUR, avant: '  if (t - recuLe < LA_RELEVE_ATTEND_MS || t - recuLe >= PAIEMENT_EN_VERIFICATION_MS) return null;', apres: '  if (t - recuLe >= PAIEMENT_EN_VERIFICATION_MS) return null;' },
  { nom: 'l attente de la releve tombe a la chance de sa page', fichier: PUR, avant: 'export const LA_RELEVE_ATTEND_MS = Math.max(2 * 60_000, LA_CHANCE_DE_SA_PAGE_MS);', apres: 'export const LA_RELEVE_ATTEND_MS = LA_CHANCE_DE_SA_PAGE_MS;' },
  { nom: 'la releve pose passe le jour', fichier: PUR, avant: '  if (t - recuLe < LA_RELEVE_ATTEND_MS || t - recuLe >= PAIEMENT_EN_VERIFICATION_MS) return null;', apres: '  if (t - recuLe < LA_RELEVE_ATTEND_MS) return null;' },
  { nom: 'le TPE se pose', fichier: PUR, avant: "  if (String(d.origine ?? '') === 'tpe') return null;\n", apres: '' },
  { nom: 'une ligne marquee repasse', fichier: PUR, avant: "  if (String(d.poseLe ?? '').trim()) return null;\n", apres: '' },
  { nom: 'ce que portent les pieces ne compte pas', fichier: PUR, avant: 'if (x && x.porteXof + x.aRapprocherXof < x.ligne.montantXof) gardees.push(x.ligne);', apres: 'if (x && x.aRapprocherXof < x.ligne.montantXof) gardees.push(x.ligne);' },
  { nom: 'une transaction rangee en partie ne se reprend plus', fichier: PUR, avant: 'if (x && x.porteXof + x.aRapprocherXof < x.ligne.montantXof) gardees.push(x.ligne);', apres: 'if (x && !(x.aRapprocherXof > 0) && x.porteXof < x.ligne.montantXof) gardees.push(x.ligne);' },
  { nom: 'une ligne couverte en partie se marque', fichier: PUR, avant: 'if (x && x.porteXof + x.aRapprocherXof >= x.ligne.montantXof) gardees.push({ ...x.ligne, rangee: x.porteXof <= 0 });', apres: 'if (x && (x.porteXof > 0 || x.aRapprocherXof > 0)) gardees.push({ ...x.ligne, rangee: x.porteXof <= 0 });' },
  { nom: 'une ligne rangee se dit posee', fichier: PUR, avant: 'gardees.push({ ...x.ligne, rangee: x.porteXof <= 0 });', apres: 'gardees.push({ ...x.ligne, rangee: false });' },
  { nom: 'les plus anciennes d abord', fichier: PUR, avant: 'b.recuLe - a.recuLe ||', apres: 'a.recuLe - b.recuLe ||' },
  { nom: 'reg-lien- lu comme un rendez-vous', fichier: PUR, avant: "  ['lien', `${PREFIXE_DE_LA_REFERENCE}lien-`],\n", apres: '' },
  /* Le lien d'une pièce (17 décembre 2026, vague E) : il se pose désormais, son jeton lisible seulement. */
  { nom: 'le lien d une piece ne se pose plus', fichier: PUR, avant: '  if (!g) return null;\n  const recuLe', apres: "  if (!g || g.genre === 'lien') return null;\n  const recuLe" },
  { nom: 'un lien au jeton illisible se lit', fichier: PUR, avant: "if (genre === 'foyer' || genre === 'lien') return estUnJeton(cle) ? { genre, cle } : null;", apres: "if (genre === 'foyer') return estUnJeton(cle) ? { genre, cle } : null;" },
  { nom: 'la reference du lien perd son prefixe', fichier: PUR, avant: 'export const referenceDuLien = (jeton: string): string => `${PREFIXE_DE_LA_REFERENCE}lien-${jeton}`;', apres: 'export const referenceDuLien = (jeton: string): string => `${PREFIXE_DE_LA_REFERENCE}${jeton}`;' },
  { nom: 'le merci ne compte pas dans ce qui est porte', fichier: PUR, avant: 'if (sienne(t?.id)) merci += Math.max(0, Math.round(n(t.pourboireXof)));', apres: 'if (sienne(t?.id)) merci += 0;' },
  { nom: 'le foyer se pose sans etre entier (la regle)', fichier: PUR, avant: 'noms.length === trouves.size && ', apres: '' },
  { nom: 'le plafond saute', fichier: PUR, avant: 'const combien = plafond === Infinity ? gardees.length : Math.max(0, Math.floor(n(plafond)));', apres: 'const combien = gardees.length;' },
  // la fonction
  { nom: 'la releve sans cle', fichier: REG, avant: "  if (!parLeService(req)) {\n    noteLeRefus('regler-la-seance',", apres: "  if (false) {\n    noteLeRefus('regler-la-seance'," },
  { nom: 'la cle comparee avec ===', fichier: REG, avant: '  return clesDuService().some((cle) => memeCle(recu, cle));', apres: '  return clesDuService().some((cle) => recu === cle);' },
  { nom: 'la releve devine un merci', fichier: REG, avant: 'await rattrapeLeRegistre(rdv as Ligne, SANS_CHOIX, LA_RELEVE_ATTEND_MS, releve);', apres: 'await rattrapeLeRegistre(rdv as Ligne, { pourboireXof: 1_000_000 }, LA_RELEVE_ATTEND_MS, releve);' },
  { nom: 'le foyer se pose sans etre entier (la fonction)', fichier: REG, avant: '        if (!leFoyerEstEntier(rdvs)) { ignorees += 1; continue; }\n', apres: '' },
  { nom: 'la releve pose tout le registre du rendez-vous', fichier: REG, avant: '    if (releve && String(row.id) !== releve.transactionId) continue;\n    if (!assezVieux(d, plusVieuxQueMs)) continue;\n    /* Une porte en panne', apres: '    if (!assezVieux(d, plusVieuxQueMs)) continue;\n    /* Une porte en panne' },
  { nom: 'une piece verrouillee se tait', fichier: REG, avant: "String(row.id).slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));\n      if (releve) releve.panne = e instanceof Error ? e.message.slice(0, 160) : String(e);\n    }\n  }\n  return poses;\n}\n\n/* UN PAIEMENT", apres: "String(row.id).slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : String(e));\n    }\n  }\n  return poses;\n}\n\n/* UN PAIEMENT" },
  { nom: 'la marque sans condition', fichier: REG, avant: "    if (ligne.updated_at) q = q.eq('updated_at', ligne.updated_at);\n", apres: '' },
  { nom: 'la marque ecrase la ligne', fichier: REG, avant: "update({ data: { ...(ligne.data ?? {}), poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } })", apres: "update({ data: { poseLe: le, posePar: 'releve', ...(rangee ? { rangee: true } : {}) } })" },
  { nom: 'une ligne rangee par la releve n est pas marquee', fichier: REG, avant: '      const rangee = porteXof <= 0;\n', apres: '      const rangee = porteXof <= 0;\n      if (rangee) { rangees += 1; continue; }\n' },
  { nom: 'une ligne deja couverte n est pas marquee', fichier: REG, avant: '  for (const l of aMarquer) {\n', apres: '  for (const l of aMarquer.slice(0, 0)) {\n' },
  { nom: 'la marque ne dit pas rangee', fichier: REG, avant: "posePar: 'releve', ...(rangee ? { rangee: true } : {}) } })", apres: "posePar: 'releve' } })" },
  { nom: 'ce que portent les pieces n est pas lu avant le plafond', fichier: REG, avant: '  const porte = enLice.length ? await ceQuiEstPorte(enLice) : new Map<string, number>();', apres: '  const porte = new Map<string, number>();' },
  { nom: 'l action n est pas branchee', fichier: REG, avant: "    if (b.action === 'poser-le-registre') return await poserLeRegistre(req, b);\n", apres: '' },
  { nom: 'a blanc pose quand meme', fichier: REG, avant: '  if (b?.aBlanc === true) {', apres: '  if (false) {' },
  { nom: 'la version ne bouge pas', fichier: REG, avant: "const VERSION = '2026-12-25-a';", apres: "const VERSION = '2026-12-16-b';" },
  /* La quatrième porte (17 décembre 2026, vague E), dans la fonction. */
  { nom: 'la releve ignore le lien d une piece', fichier: REG, avant: '        const lien = await leLienDuJeton(l.cle);\n        if (!lien) { ignorees += 1; continue; }', apres: '        const lien = null;\n        if (!lien) { ignorees += 1; continue; }' },
  { nom: 'la table absente fait tomber la page', fichier: REG, avant: '    if (error) { if (sansLaTableDesLiens(error)) return null; throw new Error(error.message); }', apres: '    if (error) throw new Error(error.message);' },
  { nom: 'un jeton d avant de piece n ouvre rien', fichier: REG, avant: '  if (cherche !== jeton) return null;\n', apres: '  return null;\n' },
  { nom: 'un jeton remplace ne mene pas au vivant', fichier: REG, avant: '    cherche = String(l.remplace_par);', apres: '    return null;' },
  { nom: 'le jeton d avant d un rendez-vous n ouvre rien', fichier: REG, avant: '  return dAvant && dAvant.length === 1 ? (dAvant[0] as Ligne) : null;', apres: '  return null;' },
  { nom: 'la porte de la piece ne se lit pas', fichier: REG, avant: '    if (lienDUnePiece) return await lireLaPiece(lienDUnePiece, noteLOuverture, choix, veille);\n', apres: '' },
  { nom: 'le reglement de la piece cherche un rendez-vous', fichier: REG, avant: '  const lienDUnePiece = rdv || foyer.length > 0 ? null : await leLienDuJeton(jeton);', apres: '  const lienDUnePiece = null;' },
  { nom: 'le lien ne note pas son reglement', fichier: REG, avant: ".update({ data: { ...(lien.data ?? {}), payeLe: quand.toISOString() }, updated_at: quand.toISOString() })", apres: ".update({ data: { ...(lien.data ?? {}) }, updated_at: quand.toISOString() })" },
  /* La contre-relecture du 18 décembre 2026 (vague E) : G1, M3, M6. */
  { nom: 'la piece d un contrat se pose (G1)', fichier: REG, avant: '  if (await unContratPorteLaPiece(pieceLigne)) {', apres: '  if (false && await unContratPorteLaPiece(pieceLigne)) {' },
  { nom: 'le contrat se lit sans le subId de la piece (G1)', fichier: REG, avant: "  if (String(pieceLigne.data?.subId ?? '').trim() !== '') return true;\n", apres: '' },
  { nom: 'la piece d un contrat ne range pas son argent (G1)', fichier: REG, avant: "    await rangeAuRegistre(t.id, `${PREFIXE_DU_VERSEMENT}${t.id}`, t.amountXof, 'contrat', { pieceId: lien.cible, le: new Date().toISOString() });\n", apres: '' },
  { nom: 'le rendez-vous ne suit pas sa facture (M3)', fichier: REG, avant: '  const honore = await suisLeRdvDeLaPiece(pieceLigne, { ...v, amountXof: verse }, quand);', apres: '  const honore = false;' },
  { nom: 'un rejeu ne rattrape pas le rendez-vous de la facture (M3)', fichier: REG, avant: '    const honore = await suisLeRdvDeLaPiece(pieceLigne, versementPose(piece, `${PREFIXE_DU_VERSEMENT}${t.id}`), new Date());', apres: '    const honore = false;' },
  { nom: 'l honneur se juge sur la seule facture payee (M3)', fichier: REG, avant: '    const resteDuRdv = vivantes.reduce((s, p) => s + resteDeLaPiece(p), 0);', apres: '    const resteDuRdv = 0;' },
  { nom: 'le lien du rendez-vous se dit paye par la facture (M3)', fichier: REG, avant: '  const regle = parLaPiece && regleBrut !== avant && avant.lienDeReglement ? ({ ...regleBrut, lienDeReglement: avant.lienDeReglement } as RdvLu) : regleBrut;', apres: '  const regle = regleBrut;' },
  { nom: 'le filet ne lit que le jeton vivant (M6)', fichier: REG, avant: ".in('data->>partnerId', lesReferencesDuLien(lien)).limit(20);", apres: ".eq('data->>partnerId', referenceDuLien(lien.jeton)).limit(20);" },
  { nom: 'la reference demandee se perd (M6)', fichier: REG, avant: "  const reference = referenceDemandee ?? referenceDuLien(estUnJeton(lien.demande ?? '') ? String(lien.demande) : lien.jeton);", apres: '  const reference = referenceDemandee ?? referenceDuLien(lien.jeton);' },
  { nom: 'une transaction de la chaine est refusee (M6)', fichier: REG, avant: "    if (!references.has(String(inscrit?.data?.partnerId ?? ''))) return", apres: "    if (String(inscrit?.data?.partnerId ?? '') !== reference) return" },
  { nom: 'la chaine ne remonte pas les jetons remplaces (M6)', fichier: REG, avant: ".in('remplace_par', front).limit(20);", apres: ".in('remplace_par', []).limit(20);" },
  { nom: 'la copie de la regle derive dans la fonction', fichier: REG, avant: "  if (String(d.origine ?? '') === 'tpe') return null;\n", apres: '' },
  { nom: 'le bloc de la cle retouche dans la fonction', fichier: REG, avant: '  return diff === 0 && x.length > 0;', apres: '  return diff === 0;' },
  { nom: 'la fonction sort de la table des copies de la cle', fichier: TABLE, avant: "    'supabase/functions/regler-la-seance/index.ts',\n", apres: '' },
  { nom: 'le banc de la cle oublie la fonction', fichier: CLE_BANC, avant: "  'regler-la-seance': 'refuse',\n", apres: '' },
  // la migration
  { nom: 'le reveil toutes les heures', fichier: MIG, avant: "'*/5 * * * *'", apres: "'0 * * * *'" },
  { nom: 'le reveil se double', fichier: MIG, avant: "select cron.unschedule(jobid) from cron.job where jobname = 'les-paiements-se-posent-seuls';\n", apres: '' },
  { nom: 'le guet ouvert a l equipe', fichier: MIG, avant: 'revoke execute on function public.guet_de_la_releve(integer) from public, anon, authenticated;', apres: 'revoke execute on function public.guet_de_la_releve(integer) from public;' },
  { nom: 'la table sans RLS', fichier: MIG, avant: 'alter table public.releves_du_registre enable row level security;\n', apres: '' },
  { nom: 'le guet tait le delai', fichier: MIG, pglite: true, avant: "      when r.status_code is null and coalesce(r.timed_out, false) then 'délai dépassé : la base n''a pas attendu la réponse'\n", apres: '' },
  { nom: 'l appel ne se note pas', fichier: MIG, pglite: true, avant: '    insert into public.releves_du_registre (requete)\n    values (public.appelle_fonction_edge(', apres: '    select (public.appelle_fonction_edge(' },
  { nom: 'les vieux appels restent', fichier: MIG, pglite: true, avant: "with oubli as (delete from public.releves_du_registre where le < now() - interval '2 days')", apres: 'with oubli as (select 1)' },
  { nom: 'le guet dit l avenir avant le passe', fichier: MIG, pglite: true, avant: '     order by j.le desc, j.requete desc', apres: '     order by j.le, j.requete' },
  { nom: 'le guet tait les marquees', fichier: MIG, pglite: true, avant: "    marquees := case when (v_rep ->> 'marquees') ~ '^\\d{1,9}$' then (v_rep ->> 'marquees')::integer end;\n", apres: '' },
  { nom: 'le guet d avant reste', fichier: MIG, pglite: true, avant: 'drop function if exists public.guet_de_la_releve(integer);\n', apres: '' },
];

async function seance(panne, k) {
  let posee = !panne;
  const lit = (f) => {
    let t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
    if (panne && panne.fichier === f) {
      if (!t.includes(panne.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${f}`);
      t = t.split(panne.avant).join(panne.apres);
      posee = true;
    }
    /* La panne de la règle, posée aussi dans sa copie (entre ses bornes, et là seulement). */
    if (panne && panne.fichier === PUR && f === REG) {
      const a = t.indexOf(DEBUT); const b = t.indexOf(FIN);
      const copie = a >= 0 && b > a ? t.slice(a, b) : '';
      if (!copie.includes(panne.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans la copie de ${REG}`);
      t = `${t.slice(0, a)}${copie.split(panne.avant).join(panne.apres)}${t.slice(b)}`;
    }
    return t;
  };
  const env = { ...process.env };
  const textes = path.join(travail, `textes-${k}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(LUS.map((f) => [f, lit(f)]))));
  env.RELEVE_TEXTES = textes;
  const src = lit(REG).replace(/^﻿/, '').replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
  const { code } = await transform(src, { loader: 'ts', format: 'cjs', target: 'es2022' });
  env.RELEVE_FONCTION = path.join(travail, `fonction-${k}.cjs`);
  writeFileSync(env.RELEVE_FONCTION, code);
  const bundle = path.join(travail, `harnais-${k}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-releve-du-registre.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error',
    plugins: [{
      name: 'panne-en-memoire',
      setup(b) {
        if (!panne || panne.fichier !== PUR) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          if (path.relative(racine, a.path).split(path.sep).join('/') !== PUR) return undefined;
          return { contents: lit(PUR), loader: 'ts', resolveDir: path.dirname(a.path) };
        });
      },
    }],
  });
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
    console.log(r.ko ? `\nLA RELEVE : ${r.ko} echec(s).` : '\nLa releve du registre : tout tient.');
    code = r.ko ? 1 : 0;
  } else {
    const temoin = await seance(null, 0);
    if (temoin.ko) {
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
