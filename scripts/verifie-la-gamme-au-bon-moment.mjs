import { build, transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* LA GAMME AU BON MOMENT, ÉPROUVÉE —
   `node scripts/verifie-la-gamme-au-bon-moment.mjs [--prouve]`.

   1er décembre 2026, l'audit du Trône (B7), validé par Yéman : « Proposer
   le produit de la recette du soin du jour, ou celui qu'elle a acheté il y
   a quelques semaines et qui doit être fini. Au fauteuil comme sur la page
   « Régler ». Proposer aussi l'hydratation aux habituées du shampoing. »

   Le harnais (`verifie-la-gamme-au-bon-moment.harnais.ts`) juge la règle
   pure, la vraie fonction `regler-la-seance` sur une base simulée, et le
   câblage du fauteuil, de la page et de Stock & Achats.

   `--prouve` pose chaque panne EN MÉMOIRE (jamais dans le dépôt : les
   textes, la fonction transpilée et le bundle du harnais la portent) et
   montre que le banc crie à chacune. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const travail = mkdtempSync(path.join(tmpdir(), 'bon-moment-'));

const PUR = 'src/shared/la-gamme-au-bon-moment-pur.ts';
const STORE = 'src/shared/la-gamme-au-bon-moment.ts';
const REG = 'supabase/functions/regler-la-seance/index.ts';
/* Le fauteuil encaisse dans la vente (la fenêtre retirée, Portes V7). */
const ACTIONS = 'src/apps/trone/routes/vente/Caisse.tsx';
const CHAISE = 'src/apps/trone/routes/clients/LaGammeAuBonMoment.tsx';
const PAGE = 'src/apps/regler/App.tsx';
const STOCK = 'src/apps/trone/routes/vente/stock/LeStock.tsx';
const AGENDA = 'src/shared/agenda.ts';

const TEXTES = [PUR, STORE, REG, ACTIONS, CHAISE, PAGE, STOCK, AGENDA];

/* LES PANNES : le code d'avant, ou l'erreur qu'on ferait, une à une. Une
   panne de la règle se pose aussi dans la copie de la fonction (`aussi`). */
const PANNES = [
  { nom: 'la recette du soin du jour est oubliee', fichier: PUR, aussi: REG, avant: '  for (const sid of o.serviceIds ?? []) {\n    const nomDuSoin', apres: '  for (const sid of [] as string[]) {\n    const nomDuSoin' },
  { nom: 'la fiche de soin ne passe plus par son modele', fichier: PUR, aussi: REG, avant: '    if (!f.modeleId) return \'\';', apres: '    if (f.modeleId || !f.modeleId) return \'\';' },
  { nom: 'ce qui est fini oublie la fenetre d un an', fichier: PUR, aussi: REG, avant: '.filter((x) => x.n > 0 && x.age !== null && x.age >= x.n && x.age <= FINI_DEPUIS_AU_PLUS_JOURS)', apres: '.filter((x) => x.n > 0 && x.age !== null && x.age >= x.n)' },
  { nom: 'un bonnet se finit comme une brume', fichier: PUR, aussi: REG, avant: '  return rachetes.has(produitId) ? DUREE_D_USAGE_PAR_DEFAUT_JOURS : 0;', apres: '  return DUREE_D_USAGE_PAR_DEFAUT_JOURS;' },
  { nom: 'un produit achete hier se repropose', fichier: PUR, aussi: REG, avant: '    if (!o.seVend(id) || recent(id)) return null;', apres: '    if (!o.seVend(id)) return null;' },
  { nom: 'un produit au seuil se propose', fichier: PUR, aussi: REG, avant: '    if (!o.seVend(id) || recent(id)) return null;', apres: '    if (recent(id)) return null;' },
  { nom: 'une attention se propose', fichier: PUR, aussi: REG, avant: "export const CATEGORIES_JAMAIS_PROPOSEES: readonly string[] = ['attentions', 'meches'];", apres: "export const CATEGORIES_JAMAIS_PROPOSEES: readonly string[] = ['meches'];" },
  { nom: 'un soin compagnon se propose a un enfant', fichier: PUR, aussi: REG, avant: '  if (!o.enfant) {\n    for (const c of reglage.compagnons) {', apres: '  if (o.enfant || !o.enfant) {\n    for (const c of reglage.compagnons) {' },
  { nom: 'le compagnon se propose a qui l a deja eu', fichier: PUR, aussi: REG, avant: '      if (dejaEu || joursSi.size < c.fois) continue;', apres: '      if (joursSi.size < c.fois) continue;' },
  { nom: 'plus de trois propositions', fichier: PUR, aussi: REG, avant: 'export const PROPOSITIONS_AU_PLUS = 3;', apres: 'export const PROPOSITIONS_AU_PLUS = 4;' },
  { nom: 'le compagnon retire par la direction revient', fichier: PUR, aussi: REG, avant: '  const compagnons: CompagnonDuBonMoment[] = Array.isArray(r.compagnons)', apres: '  const compagnons: CompagnonDuBonMoment[] = Array.isArray(r.compagnons) && (r.compagnons as unknown[]).length' },
  { nom: 'la note se reecrit a chaque lecture', fichier: PUR, aussi: REG, avant: '  if (!neufs.length) return a;\n', apres: '  if (!neufs.length) return { ...a };\n' },
  { nom: 'la mesure confond la page et le fauteuil', fichier: PUR, avant: "(ou === 'page' ? estUneLigneDeLaPage(l.id, id) : !estUneLigneDeLaPage(l.id, id))", apres: 'true' },
  { nom: 'un rendez-vous annule compte comme soin pris', fichier: PUR, avant: " && x.status !== 'annulé' && (x.serviceIds ?? []).includes(id));", apres: ' && (x.serviceIds ?? []).includes(id));' },
  { nom: 'la page ne voit pas le catalogue commun', fichier: REG, avant: "  const lus = [...siens, ...(await lesProduitsCommuns()).filter((c) => !siens.some((l) => l.id === c.id))];", apres: '  const lus = siens;' },
  { nom: 'la raison de l equipe part sur la page', fichier: REG, avant: "proposes.map(({ genre, id, nom, xof, raisonCliente }) => ({ genre, id, nom, xof, raison: raisonCliente }))", apres: "proposes.map(({ genre, id, nom, xof, raison }) => ({ genre, id, nom, xof, raison }))" },
  { nom: 'la page ne note pas ce qu elle propose', fichier: REG, avant: '    if (proposes.length) await noteLaPageDuBonMoment(rdv.id, proposes.map((x) => x.id));\n', apres: '' },
  { nom: 'une seance reglee propose encore', fichier: REG, avant: "    if (!piece || piece.data?.status === 'payée' || resteDeLaPiece({ ...(piece.data ?? {}), id: piece.id }) <= 0) return [];", apres: '    if (!piece) return [];' },
  { nom: 'une lecture refusee propose sur des achats a moitie lus', fichier: REG, avant: "    if (sv.error || rec.error || fi.error || pi.error || rv.error) return [];\n", apres: '' },
  { nom: 'une lecture qui jette fait tomber la page', fichier: REG, avant: '  } catch {\n    return [];\n  }\n}\n\n/** CE QUI A ÉTÉ PROPOSÉ SUR LA PAGE', apres: '  } catch (e) {\n    throw e;\n  }\n}\n\n/** CE QUI A ÉTÉ PROPOSÉ SUR LA PAGE' },
  { nom: 'la page oublie le parent qui regle', fichier: REG, avant: "      if (typeof fam?.data?.payerClientId === 'string' && fam.data.payerClientId) payeur = fam.data.payerClientId;", apres: '' },
  { nom: 'la note de la page ecrase sans condition', fichier: REG, avant: "      if (r.updated_at) q = q.eq('updated_at', r.updated_at);\n      const { data: ecrites, error: e2 } = await q.select('id');\n      if (e2 || (ecrites ?? []).length) return;", apres: "      const { data: ecrites, error: e2 } = await q.select('id');\n      if (e2 || (ecrites ?? []).length) return;" },
  { nom: 'la version de regler-la-seance ne bouge pas', fichier: REG, avant: "const VERSION = '2026-12-17-a';", apres: "const VERSION = '2026-12-01-c';" },
  { nom: 'le bloc recopie a derive', fichier: REG, avant: 'export const FINI_DEPUIS_AU_PLUS_JOURS = 365;', apres: 'export const FINI_DEPUIS_AU_PLUS_JOURS = 366;' },
  { nom: 'le fauteuil ne montre pas la carte', fichier: ACTIONS, avant: '              <AuBonMoment propositions={auBonMoment} panier={panierGamme} auPanier={auPanierGamme} currency={currency} />\n', apres: '' },
  { nom: 'l encaissement ne note pas la proposition', fichier: ACTIONS, avant: "          ...(auBonMoment.length > 0 ? { gammeAuBonMoment: noteLaProposition(a.gammeAuBonMoment, 'fauteuil', auBonMoment.map((x) => x.id), dateVente) } : {}),\n", apres: '' },
  { nom: 'le fauteuil propose ce qui est au seuil', fichier: CHAISE, avant: '      seVend: (id) => seProposeEnLigne(enRayon.get(id)),', apres: '      seVend: () => true,' },
  { nom: 'le fauteuil oublie l enfant', fichier: CHAISE, avant: "(fiche.segments ?? []).includes('Enfant') || estMineur(fiche, jour)", apres: 'false' },
  { nom: 'la page propose a l invitee', fichier: PAGE, avant: ' && !ecran.page.parInvitee && !ecran.page.porte && !auTpe();', apres: ' && !ecran.page.porte && !auTpe();' },
  { nom: 'la page propose sur la facture seule', fichier: PAGE, avant: ' && !ecran.page.parInvitee && !ecran.page.porte && !auTpe();', apres: ' && !ecran.page.parInvitee && !auTpe();' },
  { nom: 'l etagere perd ce qui n est pas propose', fichier: PAGE, avant: '{produits.filter((x) => !proposes.some((q) => q.id === x.id)).map((x) => {', apres: '{produits.filter((x) => proposes.some((q) => q.id === x.id)).map((x) => {' },
  { nom: 'Stock & Achats perd sa ligne', fichier: STOCK, avant: '      <LaGammeAuBonMomentDuMois />\n', apres: '' },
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
    if (panne && (panne.fichier === f || panne.aussi === f)) {
      if (!t.includes(panne.avant)) throw new Error(`panne « ${panne.nom} » : texte introuvable dans ${f}`);
      t = t.split(panne.avant).join(panne.apres);
      posee = true;
    }
    return t;
  };
  const env = { ...process.env };
  const textes = path.join(travail, `textes-${k}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lit(f)]))));
  env.BON_MOMENT_TEXTES = textes;
  {
    const src = lit(REG).replace(/^﻿/, '').replace(/^import \{ createClient \} from 'https:\/\/esm\.sh\/@supabase\/supabase-js@2';$/m, '');
    const { code } = await transform(src, { loader: 'ts', format: 'cjs', target: 'es2022' });
    const sortie = path.join(travail, `regler-${k}.cjs`);
    writeFileSync(sortie, code);
    env.BON_MOMENT_REGLER = sortie;
  }
  const bundle = path.join(travail, `harnais-${k}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-la-gamme-au-bon-moment.harnais.ts')],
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
    const r = JSON.parse(ligne.slice(9));
    return { ko: r.ko, n: r.n, sortie };
  } catch (e) {
    return { ko: 1, sortie: `${e?.stdout ?? ''}\n${e?.stderr ?? ''}\n${e?.message ?? e}`, tombe: true };
  }
}

let code = 0;
try {
  if (!prouve) {
    const r = await seance(null, 0);
    process.stdout.write(r.sortie.split('\n').filter((l) => !l.startsWith('RESULTAT ')).join('\n'));
    console.log(r.ko ? `\n${r.ko} controle(s) en echec sur ${r.n ?? '?'}.` : `\n${r.n}/${r.n} controles verts : la Gamme au bon moment.`);
    code = r.ko ? 1 : 0;
  } else {
    let prouvees = 0;
    for (const [i, panne] of PANNES.entries()) {
      const r = await seance(panne, i + 1);
      const cris = r.sortie.split('\n').filter((l) => l.startsWith('ECHEC')).map((l) => l.slice(6, 90));
      const prouvee = r.ko > 0;
      if (prouvee) prouvees++;
      console.log(`${prouvee ? 'PROUVÉ    ' : 'NON PROUVÉ'} ${panne.nom}${r.tombe ? ' (le harnais tombe)' : ` (${cris.length} cri(s) : ${cris[0] ?? ''})`}`);
    }
    console.log(prouvees === PANNES.length ? `PROUVÉ : ${prouvees}/${PANNES.length} pannes font crier le banc.` : `NON PROUVÉ : ${PANNES.length - prouvees} panne(s) passent le banc.`);
    code = prouvees === PANNES.length ? 0 : 1;
  }
} finally {
  rmSync(travail, { recursive: true, force: true });
}
process.exit(code);
