import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

/* LA PIÈCE REPRISE, ÉPROUVÉE · 3 décembre 2026 (les Portes du paiement, V3,
   P9 au comptoir, écran F). Un rituel qui a déjà sa pièce s'encaisse dans la
   vente de la Caisse, et le versement s'inscrit sur CETTE pièce : jamais de
   pièce jumelle. La règle vit dans vente/encaissement-pur.ts
   (`repriseDeLaPiece`, `verseSurLaPiece`, `separeLaGamme`, `lAcompteAMonter`),
   vente/caisse/lignes-du-rituel-pur.ts (sortie de la fenêtre), shared/
   caisse-du-versement.ts (`inscritAuCarnet`) et shared/une-piece-un-message-pur.ts
   (`cleDuRecu`). Le harnais la JOUE sur des données, puis lit le câblage.
   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restauration dans un finally, empreintes comparées), et le banc
   doit crier à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const ENC = 'src/apps/trone/routes/vente/encaissement-pur.ts';
const LIGNES = 'src/apps/trone/routes/vente/caisse/lignes-du-rituel-pur.ts';
const VERSEMENT = 'src/shared/caisse-du-versement.ts';
const MESSAGE = 'src/shared/une-piece-un-message-pur.ts';
const ACTIONS = 'src/apps/trone/routes/clients/actions.tsx';
const PANNES = [
  /* I. Le déplacement */
  ['le Moment ventile sur les prix pleins', LIGNES, '  if (o.moment) return [ligneFacture(nomForfait || libelle, net)];\n', ''],
  ['la remise de ligne prend l index de la liste retrouvee', LIGNES, '    const r = o.remiseDe(posRituel[idx] >= 0 ? posRituel[idx] : idx);', '    const r = o.remiseDe(idx);'],
  ['le contenu du forfait n est plus grave', LIGNES, '    if (dedans.length > 0) ligne.detail = dedans;\n', ''],
  ['plus d ajustement au-dessus des prix pleins', LIGNES, "  if (net > grossSum) l.push(ligneFacture('Ajustement · prix consenti ce jour-là', net - grossSum));\n", ''],
  ['la remise globale sans prestation', LIGNES, '  return avecPrestations && netDesLignes > netXof ? netDesLignes - netXof : 0;', '  return netDesLignes > netXof ? netDesLignes - netXof : 0;'],
  ['la fenetre garde sa fermeture', ACTIONS, '      const lines = lignesDuRituel({', '      const lignesDuRituel = (): InvoiceLine[] => [];\n      const lines = lignesDuRituel() && lignesDuRituelPur({'],
  /* II. La reprise */
  ['le journal d avant oublie', ENC, '  const journal = [...invoiceReglements(piece), ...r.versements];', '  const journal = [...r.versements];'],
  ['le journal sans la piece d avant le journal', ENC, '  const journal = [...invoiceReglements(piece), ...r.versements];', '  const journal = [...(piece.payments ?? []), ...r.versements];'],
  ['le statut avec la tolerance de 1 F', ENC, "  return { ...neuve, status: invoiceSoldee(neuve) ? 'payée' : 'envoyée' };", "  return { ...neuve, status: invoiceResteXof(neuve) <= 1 ? 'payée' : 'envoyée' };"],
  ['la piece reprise toujours payee', ENC, "  return { ...neuve, status: invoiceSoldee(neuve) ? 'payée' : 'envoyée' };", "  return { ...neuve, status: 'payée' };"],
  ['la Gamme d avant perdue', ENC, '        ...piece.lines.filter((l) => !estLigneDeFraisDeCarte(l) && gamme(l)),\n', ''],
  ['les frais d avant perdus', ENC, '        ...fraisDAvant,\n        ...fraisEnPlus,\n      ],', '        ...fraisEnPlus,\n      ],'],
  ['le moyen du dernier versement', ENC, '  const premier = journal[0];', '  const premier = journal[journal.length - 1];'],
  ['l acompte ne se cumule plus', ENC, "    depositCreditXof: ((piece.depositCreditXof ?? 0) + f(r.acompteXof ?? 0)) || undefined,", "    depositCreditXof: f(r.acompteXof ?? 0) || undefined,"],
  ['le pourboire ne se cumule plus', ENC, "    tipXof: ((piece.tipXof ?? 0) + f(r.pourboireXof ?? 0)) || undefined,", "    tipXof: f(r.pourboireXof ?? 0) || undefined,"],
  ['la reprise prend une piece jumelle', ENC, '  return prev.some((x) => x.id === piece.id) ? prev.map((x) => (x.id === piece.id ? piece : x)) : [piece, ...prev];', '  return [piece, ...prev];'],
  ['la piece effacee perd l argent', ENC, '  return prev.some((x) => x.id === piece.id) ? prev.map((x) => (x.id === piece.id ? piece : x)) : [piece, ...prev];', '  return prev.map((x) => (x.id === piece.id ? piece : x));'],
  ['une seance de serie ecrit des zeros', ENC, '      lines: [...sansFrais, ...enPlus, ...fraisDAvant, ...fraisEnPlus],', '      lines: [...sansFrais.map((l) => ({ ...l, unitXof: 0 })), ...enPlus, ...fraisDAvant, ...fraisEnPlus],'],
  ['le pourcentage d une serie mord la Gamme du jour', ENC, '      globalDiscountPct: 0,\n      globalDiscountXof: xof > 0 ? xof : undefined,', '      globalDiscountPct: pct,\n      globalDiscountXof: (piece.globalDiscountXof ?? 0) || undefined,'],
  ['la reprise reecrit l argent deja recu en Acompte', ENC, '  for (const d of v.reprise ? [] : v.dejaRecu ?? []) {', '  for (const d of v.dejaRecu ?? []) {'],
  ['l acompte monte deux fois', ENC, '): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ?', '): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 ?'],
  ['l acompte non verifie monte', ENC, '): number => (a.depositConfirmed && f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ?', '): number => (f(Number(a.depositXof) || 0) > 0 && !acompteDejaSurLaPiece(piece) ?'],
  ['la Gamme se taille dans les premiers versements', ENC, '  for (let i = versements.length - 1; i >= 0 && reste > 0; i--) {', '  for (let i = 0; i < versements.length && reste > 0; i++) {'],
  ['la Gamme se taille dans l acompte', ENC, "    if (v.method === 'Acompte' || v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\\b/.test(v.note ?? '')) continue;", "    if (v.method === 'Avoir' || estVersementDeFraisDeCarte(v) || /^Gamme\\b/.test(v.note ?? '')) continue;"],
  ['la part de Gamme garde l identifiant du versement', ENC, "{ ...sansTrace, id: nouvelId(), amountXof: m, note: NOTE_DE_LA_GAMME }", "{ ...sansTrace, id: v.id, amountXof: m, note: NOTE_DE_LA_GAMME }"],
  ['Marquer payee ne verse plus le reste', ENC, '  const versements: InvoicePayment[] = reste > 0\n    ? [{', '  const versements: InvoicePayment[] = reste < 0\n    ? [{'],
  /* Le carnet, le reçu */
  ['Inscrire au carnet oublie paidXof', VERSEMENT, '      paidXof: (appt.paidXof ?? 0) + somme,', '      paidXof: appt.paidXof ?? 0,'],
  ['Inscrire au carnet ne nomme plus la piece', VERSEMENT, '...(p.cashbox ? { cashbox: p.cashbox } : {}), invoiceId: piece.id,\n      }))],', '...(p.cashbox ? { cashbox: p.cashbox } : {}),\n      }))],'],
  ['le recu d une reprise sous la cle de la piece', MESSAGE, '  (o.reprise && o.versementId ? CLE_DU_VERSEMENT(o.pieceId, o.versementId) : CLE_DE_LA_PIECE(o.pieceId));', '  CLE_DE_LA_PIECE(o.pieceId);'],
  ['la cle du versement ne nomme pas la piece', MESSAGE, 'export const CLE_DU_VERSEMENT = (pieceId: string, versementId: string): string => `piece-${pieceId}-versement-${versementId}`;', 'export const CLE_DU_VERSEMENT = (pieceId: string, versementId: string): string => `versement-${versementId}`;'],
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

const dossier = path.join(racine, 'node_modules/.cache', `verifie-la-piece-reprise-${process.pid}`);
const sortie = path.join(dossier, 'harnais.mjs');
mkdirSync(dossier, { recursive: true });
let echec = false;
try {
  try {
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-la-piece-reprise.harnais.ts')],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: sortie,
      logLevel: 'error',
      loader: { '.css': 'empty' },
      /* La vente (encaissement-pur) tire le magasin : un localStorage de banc, sans réseau. */
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
globalThis.document = globalThis.document ?? {
  body: { dataset: {}, appendChild() {} }, addEventListener() {}, removeEventListener() {}, visibilityState: 'visible',
  createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [],
};`,
      },
    });
  } catch {
    /* Une panne qui casse la compilation est une panne criée. */
    echec = true;
  }
  if (!echec) {
    process.chdir(racine);
    await import(pathToFileURL(sortie).href);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(echec || process.exitCode ? 1 : 0);
