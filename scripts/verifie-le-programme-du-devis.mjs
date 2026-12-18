import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE PROGRAMME DU DEVIS, EPROUVE (18 decembre 2026, Rubis, lots 3a et 3b).
   `node scripts/verifie-le-programme-du-devis.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier par une epreuve. Les pannes vivent dans la memoire du bundle
   (un greffon d'esbuild remplace le texte lu) ou dans une copie hors du depot
   pour les fichiers que le harnais LIT : rien de l'arbre partage ne bouge. */

const racine = path.resolve(import.meta.dirname, '..');
const PUR = 'src/shared/programme-du-devis-pur.ts';
const PANNES = [
  { nom: 'L37 a l envers : le credit part de la derniere venue', fichier: PUR,
    r: [['  for (const w of semaines) {\n    const p = entier(prix.get(w));', '  for (const w of [...semaines].reverse()) {\n    const p = entier(prix.get(w));']] },
  { nom: 'la remise oubliee', fichier: PUR,
    r: [['  let remise = entier(remiseXof);', '  let remise = 0;']] },
  { nom: 'l acompte monte sur la facture recompte', fichier: PUR,
    r: [[".filter((p) => p.method !== 'Acompte').reduce((x, p) => x + entier(p.amountXof), 0), 0);", ".reduce((x, p) => x + entier(p.amountXof), 0), 0);"]] },
  { nom: 'la seance marquee recompte l argent du devis', fichier: PUR,
    r: [['seance.depositConfirmed && !seance.depositSurLeDevis ? entier(seance.depositXof) : 0;', 'seance.depositConfirmed ? entier(seance.depositXof) : 0;']] },
  { nom: 'l acompte du devis ecrase celui du comptoir', fichier: PUR,
    r: [['  if (rdv.depositConfirmed && rdv.depositSurLeDevis !== d.id) return null;\n', '']] },
  { nom: 'une seance faite prend l acompte', fichier: PUR,
    r: [["  if (rdv.status === 'annulé' || rdv.status === 'honoré') return null;", "  if (rdv.status === 'annulé') return null;"]] },
  { nom: 'un avoir passe pour un acompte', fichier: PUR,
    r: [[".filter((p) => entier(p.amountXof) > 0 && p.method !== 'Avoir');", ".filter((p) => entier(p.amountXof) > 0);"]] },
  { nom: 'le jour des venues compte en jours', fichier: PUR,
    r: [['ajouteJours(jourSeance, 7 * w)', 'ajouteJours(jourSeance, w)']] },
  { nom: 'ses mots laissent passer extensions', fichier: PUR,
    r: [[".replace(/\\bextensions?\\b/gi, 'cheveux naturels')\n", '']] },
  { nom: 'le registre compte deux fois l acompte du devis', fichier: 'src/shared/receipts.ts',
    r: [['    if (a.depositSurLeDevis) continue;\n', '']] },
  { nom: 'chaque venue redevient une ligne x n', fichier: 'src/shared/rubis-effets-pur.ts',
    r: [['ws.length > 1 && l.u * ws.length === l.xof', 'ws.length > 99 && l.u * ws.length === l.xof']] },
  { nom: 'la Facturation ne porte plus l acompte', fichier: 'src/apps/trone/routes/vente/Factures.tsx',
    r: [['      if (porte) {\n        appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...porte } : a)));\n', '      if (porte) {\n']] },
  { nom: 'la consultation ne porte plus l acompte', fichier: 'src/apps/trone/routes/clients/rubis/LaConsultation.tsx',
    r: [['    const porte = acompteDuDevisALaSeance(d, rdv);', '    const porte = null as ReturnType<typeof acompteDuDevisALaSeance>;']] },
  { nom: 'la consultation recompte l acompte de la facture', fichier: 'src/apps/trone/routes/clients/rubis/LaConsultation.tsx',
    r: [["if (p.amountXof > 0 && p.method !== 'Acompte') v.push", 'if (p.amountXof > 0) v.push']] },
  { nom: 'la fiche ne montre plus le programme', fichier: 'src/apps/trone/routes/clients/Customers.tsx',
    r: [['        <ProgrammesDeLaFiche clientId={client.id}', '        <ProgrammesDeLaFicheX clientId={client.id}']] },
  { nom: 'Ma Couronne nomme les soins sans ses mots', fichier: 'src/apps/couronne/VotreProgramme.tsx',
    r: [['nomDe: (l) => motsPourElle(libelleDit(l.label, services))', 'nomDe: (l) => libelleDit(l.label, services)']] },
  { nom: 'la fonction ne porte plus au paiement pose', fichier: 'supabase/functions/devis-en-direct/index.ts',
    r: [['    await porteALaSeance({ ...piece, data: neuve });\n', '']] },
  { nom: 'la fonction porte sur une seance faite', fichier: 'supabase/functions/devis-en-direct/index.ts',
    r: [["      if (!r || String(r.data?.status ?? '') === 'honoré') return;", '      if (!r) return;']] },
  /* Lot 3b : les venues d'après et le surplus de l'acompte. */
  { nom: 'une venue d apres passe pour la seance', fichier: 'src/shared/devis-lisible-pur.ts',
    r: [["  const vivant = (a: R) => a.status !== 'annulé' && !estUneVenueDApres(a);", "  const vivant = (a: R) => a.status !== 'annulé';"]] },
  { nom: 'la venue proposee ne compte pas depuis la seance', fichier: 'src/shared/devis-lisible-pur.ts',
    r: [['new Date(t + w * 7 * 86400000)', 'new Date(t + w * 86400000)']] },
  { nom: 'la seance prend tout l acompte, meme ce qui la depasse', fichier: PUR,
    r: [['  return { depositXof: part, depositConfirmed: true, ...(recu.le', '  return { depositXof: recu.montantXof, depositConfirmed: true, ...(recu.le']] },
  { nom: 'la venue ne prend pas sa part de l acompte', fichier: PUR,
    r: [['  const part = partageL37(v.semaines, v.prix, v.remiseXof, acompteXof).get(w)?.acompteXof ?? 0;', '  const part = 0;']] },
  { nom: 'le programme ne lit pas la venue posee', fichier: PUR,
    r: [['    const rdv = w === 0 ? seance : venueDuDevis(d, o.rdvs, w);', '    const rdv = w === 0 ? seance : undefined;']] },
  { nom: 'le lien de l acompte vise une venue', fichier: 'src/shared/devis-remis-pur.ts',
    r: [['rdvs.find((a) => a.devisId === d.id && !((Number(a.semaineDuDevis) || 0) > 0))', 'rdvs.find((a) => a.devisId === d.id)']] },
  { nom: 'la fenetre de la venue demande un acompte', fichier: 'src/apps/trone/routes/clients/_shared.tsx',
    r: [['        depositXof: effCovered || estVenueDApres ? 0 : depositXof,', '        depositXof: effCovered ? 0 : depositXof,']] },
  { nom: 'la fenetre oublie la semaine de la venue', fichier: 'src/apps/trone/routes/clients/_shared.tsx',
    r: [['        ...(initial?.devisId && estVenueDApres ? { semaineDuDevis: Math.round(Number(initial.semaineDuDevis)) } : {}),\n', '']] },
  { nom: 'la Facturation ne porte plus la part de la venue', fichier: 'src/apps/trone/routes/vente/Factures.tsx',
    r: [['    if (porte) appointmentsStore.set((prev) => prev.map((a) => (a.id === rdv.id ? { ...a, ...porte } : a)));\n    setWaHint(porte', '    setWaHint(porte']] },
  { nom: 'Creer la facture change un programme en une seule facture', fichier: 'src/apps/trone/routes/vente/Factures.tsx',
    r: [['seFacture(selected) && !factureDeLaSeance && semainesDApres(selected).length === 0 &&', 'seFacture(selected) && !factureDeLaSeance &&']] },
  { nom: 'la consultation prend une venue pour la seance', fichier: 'src/apps/trone/routes/clients/rubis/LaConsultation.tsx',
    r: [['a.devisId === s.devisId && !estUneVenueDApres(a));', 'a.devisId === s.devisId);']] },
  { nom: 'la fonction prend une venue pour la seance', fichier: 'supabase/functions/devis-en-direct/index.ts',
    r: [[" && !((Number(x.data?.semaineDuDevis) || 0) > 0));", ');']] },
  { nom: 'la fonction porte tout l acompte a la seance', fichier: 'supabase/functions/devis-en-direct/index.ts',
    r: [['  return Math.max(0, Math.min(Math.round(Number(recuXof) || 0), aPayer));', '  return Math.max(0, Math.round(Number(recuXof) || 0));']] },
];

/* LA RÈGLE DE LA FONCTION, CALCULÉE (lot 3b) : le harnais importe
   `virtuel:fonction-du-devis`, les deux aides pures de la fonction
   (le total de la pièce, la part de la séance) découpées dans son fichier,
   tel qu'il est ou avec sa panne. */
const FONCTION = 'supabase/functions/devis-en-direct/index.ts';
const decoupeLaFonction = (texte) => {
  const debut = texte.indexOf('/** LE TOTAL DE LA PIÈCE');
  const fin = texte.indexOf("/** L'ACOMPTE ATTENDU");
  if (debut < 0 || fin < debut) throw new Error('les aides pures de la fonction sont introuvables');
  return texte.slice(debut, fin);
};

const lisLF = (rel) => readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
const applique = (panne) => {
  let t = lisLF(panne.fichier);
  for (const [avant, apres] of panne.r) {
    if (!t.includes(avant)) throw new Error(`panne introuvable : ${panne.nom} (${avant.slice(0, 60)})`);
    t = t.replace(avant, () => apres);
  }
  return t;
};

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-programme-du-devis-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    const texte = panne ? applique(panne) : null;
    const cible = panne ? path.normalize(path.join(racine, panne.fichier)) : null;
    const fonction = decoupeLaFonction(panne && panne.fichier === FONCTION ? texte : lisLF(FONCTION));
    const greffon = {
      name: 'panne',
      setup(b) {
        b.onResolve({ filter: /^virtuel:fonction-du-devis$/ }, () => ({ path: 'fonction-du-devis', namespace: 'virtuel' }));
        b.onLoad({ filter: /.*/, namespace: 'virtuel' }, () => ({ contents: fonction, loader: 'ts' }));
        if (!panne) return;
        b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
          if (path.normalize(args.path) !== cible) return undefined;
          return { contents: texte, loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' };
        });
      },
    };
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-le-programme-du-devis.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      plugins: [greffon],
      /* Le registre (receipts) lit les magasins du Trône : une mémoire à la place du navigateur. */
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
    });
    const env = { ...process.env };
    delete env.PROGRAMME_PANNE_FICHIER;
    delete env.PROGRAMME_PANNE_COPIE;
    if (panne) {
      const copie = path.join(dossier, 'copie', panne.fichier);
      mkdirSync(path.dirname(copie), { recursive: true });
      writeFileSync(copie, texte);
      env.PROGRAMME_PANNE_FICHIER = panne.fichier;
      env.PROGRAMME_PANNE_COPIE = copie;
    }
    return spawnSync(process.execPath, [sortie], { cwd: racine, env, encoding: 'utf8' });
  } finally {
    setTimeout(() => rmSync(dossier, { recursive: true, force: true }), 0);
  }
};

const prouve = process.argv.includes('--prouve');
const net = await lance(null);
process.stdout.write(net.stdout);
if (net.status !== 0) { process.stderr.write(net.stderr); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    const r = await lance(p);
    const epreuve = (r.stdout ?? '').split('\n').find((l) => l.startsWith('ECHEC'));
    const crie = r.status !== 0 && !!epreuve;
    if (!crie) muettes++;
    console.log(`${crie ? 'CRIE ' : 'MUETTE'} ${p.nom}${epreuve ? `  (${epreuve.slice(6).split(' -> ')[0].trim()})` : r.status !== 0 ? '  (le harnais tombe)' : ''}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
