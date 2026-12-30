import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE DEVIS LISIBLE, EPROUVE - 1er decembre 2026 (La prochaine action, lot 4a, C12 ;
   sur le modele de verifie-qui-tient).
   `node scripts/verifie-le-devis-lisible.mjs` : le banc, dans un processus
   fils (le paquet s'ecrit sous node_modules/.cache et s'efface dans un
   finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve, `git status` : OneDrive peut
   verrouiller un fichier et lui laisser sa panne. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-le-devis-lisible');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-le-devis-lisible.harnais.ts')],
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

const PUR = 'src/shared/devis-lisible-pur.ts';
const REMIS = 'src/shared/devis-remis-pur.ts';
const FA = 'src/apps/trone/routes/vente/Factures.tsx';
const RDV = 'src/apps/trone/routes/clients/_shared.tsx';
const PANNES = [
  /* A. refuse */
  ['le refus oublie qui l a note', PUR, "...(par?.trim() ? { par: par.trim() } : {}), ...(r ? { raison: r } : {}) } };", "...(r ? { raison: r } : {}) } };"],
  ['un devis confirme se refuse', PUR, "const SE_REFUSE = ['estimé', 'à valider', 'envoyée', 'acceptée'];", "const SE_REFUSE = ['estimé', 'à valider', 'envoyée', 'acceptée', 'confirmé'];"],
  ['un devis refuse se facture', PUR, "export const seFacture = (d: Pick<Invoice, 'kind' | 'status'>): boolean => !(d.kind === 'devis' && d.status === 'refusée');", "export const seFacture = (_d: Pick<Invoice, 'kind' | 'status'>): boolean => true;"],
  ['la copie garde la remise faite a la cliente', PUR, "remisLe: _remisLe, remisPar: _remisPar,", "remisPar: _remisPar,"],
  ['la copie garde le refus', PUR, "refus: _refus, envoye: _envoye,", "envoye: _envoye,"],
  ['un devis refuse reste celui de sa consultation', REMIS, "p.consultationId === consultationId && p.id !== saufId && p.status !== 'refusée'", "p.consultationId === consultationId && p.id !== saufId"],
  ['l ecran facture un devis refuse', FA, "{selected.kind === 'devis' ? (seFacture(selected) &&", "{selected.kind === 'devis' ? (true &&"],
  /* B. la seance */
  ['la seance se pose d office', PUR, "    ...(place?.jour ? { date: place.jour } : {}),\n    ...(place?.heure ? { time: place.heure } : {}),", "    date: place?.jour ?? '', time: place?.heure ?? '09:00',"],
  ['le fauteuil du devis en direct pris pour sa seance', PUR, "  const duFauteuil = d.lienDuDevis ? d.apptId : undefined;", "  const duFauteuil = undefined as string | undefined;"],
  ['une seance annulee ferme le devis', PUR, "  const vivant = (a: R) => a.status !== 'annulé';", "  const vivant = (_a: R) => true;"],
  ['la visio comptee comme une prestation', PUR, "    .filter((l) => !l.evaluation)\n    .map((l) => l.serviceId ?? idDuNom(l.label))", "    .map((l) => l.serviceId ?? idDuNom(l.label))"],
  ['la seance posee ne prend pas son rendez-vous', PUR, "    ...(d.lienDuDevis && d.apptId ? {} : { apptId: rdvId }),", ""],
  ['la fenetre n ecrit pas le devis sur le rendez-vous', RDV, "        ...(initial?.devisId ? { devisId: initial.devisId } : {}),\n", ""],
  ['l ecran pose le rendez-vous sans ouvrir la fenetre', FA, "    setSeanceDe({ devisId: devis.id, initial: seanceDuDevisAPoser(devis, (nom) => services.find((s) => s.name === nom)?.id) });", "    appointmentsStore.set((prev) => [...prev, estampilleLaPose({ id: `apt-${uid()}`, branchId: branch.id, clientId: devis.clientId, serviceIds: [], date: todayISO(), time: '09:00', master: '', status: 'en attente' })]);"],
  ['le soin offert se paie au Carnet', PUR, "net <= 0 ? { pct: 100 } : { xof: plein - net }", "net <= 0 ? null : { xof: plein - net }"],
  ['l entretien d avance perd sa remise au Carnet', PUR, "net <= 0 ? { pct: 100 } : { xof: plein - net }", "net <= 0 ? { pct: 100 } : null"],
  ['la fenetre reprend le prix du Catalogue', RDV, "prixFixes: { ...rdvClient.prixFixes, ...initial.prixDuDevis }", "prixFixes: { ...rdvClient.prixFixes }"],
  /* C. la visio, la privee */
  ['la visio se paie', PUR, "    return { couvre: 'L’évaluation, à part du prix de l’intervention', tarif: 'offerte', montant: argent(0), montantXof: 0 };", "    return { couvre: 'L’évaluation, à part du prix de l’intervention', tarif: argent(0), montant: argent(0), montantXof: 0 };"],
  ['la deduction reste dans les remises', PUR, "  const deduite = nommee ? Math.min(portee, francs) : 0;", "  const deduite = 0;"],
  ['le sous-total du papier garde la deduction', PUR, "    subtotal: argent(Math.round(brut - deduiteXof)),", "    subtotal: argent(Math.round(brut)),"],
  ['l editeur oublie la ligne de la privee', FA, "lines: [...lignesDeLEstimation(c), ...(deduction ? ligneDeSaPrivee(c) : ligneDeSaVisio(c.visio?.id, c.visio?.debut))],", "lines: lignesDeLEstimation(c),"],
  /* D. le prix convenu */
  ['le prix convenu ne devient pas le tarif', PUR, "    unitXof: convenu ?? sansAccord,", "    unitXof: sansAccord,"],
  ['le prix convenu sans « au lieu de »', PUR, "  return `Prix convenu : ${argent(p.xof)} au lieu de ${argent(p.sansAccordXof)}${raison}${quand}`;", "  return `Prix convenu : ${argent(p.xof)}${raison}${quand}`;"],
  ['la ligne oublie ce qu elle couvre', PUR, "    ...(enClair ? { enClair } : {}),\n    ...(convenu !== undefined", "    ...(convenu !== undefined"],
  ['l editeur pose le tarif du catalogue sur un devis', FA, "    if (editing?.draft.kind === 'devis') {\n      const tete = editing.draft.forClientId ?? editing.draft.clientId;", "    if (false as boolean) {\n      const tete = editing!.draft.forClientId ?? editing!.draft.clientId;"],
  ['la raison de l assistant se perd', FA, "            ...(l.raison?.trim() ? { raison: l.raison.trim() } : {}),\n", ""],
  /* E. la version envoyee */
  ['une sortie du meme devis reecrit l envoi', PUR, "  if (d.envoye && !changeDepuisLEnvoi(d)) return {};", ""],
  ['la version envoyee partage les lignes de la piece', PUR, "    lines: d.lines.map((l) => ({ ...l })),\n    globalDiscountPct: d.globalDiscountPct ?? 0,", "    lines: d.lines,\n    globalDiscountPct: d.globalDiscountPct ?? 0,"],
  ['un changement de tarif passe inapercu', PUR, "JSON.stringify(lines.map((l) => [l.label, l.qty, l.unitXof,", "JSON.stringify(lines.map((l) => [l.label, l.qty,"],
  ['le PDF ne fige pas sa sortie', FA, "    setWaHint('PDF téléchargé.');\n    figeLaSortie(doc);", "    setWaHint('PDF téléchargé.');"],
  /* F. la relance */
  ['la relance a deux jours', PUR, "export const RELANCE_DU_DEVIS_MS = 3 * JOUR_MS;", "export const RELANCE_DU_DEVIS_MS = 2 * JOUR_MS;"],
  ['la relance oublie la derniere relance', PUR, "  const depuis = Number.isFinite(relance) && relance > parti ? relance : parti;", "  const depuis = parti;"],
  ['un devis accepte se relance', PUR, "  d.status === 'envoyée' || (d.status === 'à valider' && d.aValiderPar === 'cliente');", "  d.status === 'envoyée' || d.status === 'acceptée' || (d.status === 'à valider' && d.aValiderPar === 'cliente');"],
  ['un jour seul lu a minuit universel', PUR, "return Date.parse(`${s}T00:00:00.000Z`) - DECALAGE_DE_COTONOU_MS;", "return Date.parse(`${s}T00:00:00.000Z`);"],
  /* G. la suite */
  ['la suite promet deux dates', PUR, "      return `${accepter} : la Maison vous écrit ensuite pour fixer le jour de votre séance.`;\n    case 'acceptée':", "      return `${accepter} : la Maison vous propose deux dates.`;\n    case 'acceptée':"],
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
