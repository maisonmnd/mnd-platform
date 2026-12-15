import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* L'EQUILIBRE DU DIRIGEANT, EPROUVE (15 decembre 2026).
   `node scripts/verifie-l-equilibre-du-dirigeant.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier. Meme facture que verifie-les-depenses-preparees : les pannes
   de la regle vivent dans la memoire du bundle, celles des fichiers que le
   harnais LIT dans un depot fantome ; l'empreinte de chaque fichier est
   comparee avant et apres. A ne lancer que dans un arbre a soi. */

const racine = path.resolve(import.meta.dirname, '..');
const P = 'src/shared/equilibre-du-dirigeant-pur.ts';
const CLOTURE = 'supabase/functions/cloture-du-jour/index.ts';
const FINANCE = 'src/shared/finance.ts';
const FOYER = 'src/shared/foyer.ts';
const AUTH = 'src/shared/auth.ts';
const MAGASIN = 'src/shared/equilibre-du-dirigeant.ts';
const SQL = 'supabase/migrations/0291_l_equilibre_du_dirigeant.sql';
const ROUTES = 'src/apps/trone/routes/index.tsx';
const ECRAN = 'src/apps/trone/routes/finances/Equilibre.tsx';
const PHRASE = 'src/shared/depense-en-une-phrase-pur.ts';
const CASE = 'src/apps/trone/routes/finances/DepenseEnUnePhrase.tsx';
const SERVEUR = 'scripts/serveur/assistants-maison.ts';
/* Tout ce que le harnais LIT (readFileSync). */
const LUS = [P, CLOTURE, FINANCE, FOYER, AUTH, MAGASIN, SQL, ROUTES, ECRAN, PHRASE, CASE, SERVEUR];

const PANNES = [
  /* La regle. */
  { nom: 'le taux hors bornes passe', fichier: P, avant: 'const t = Number(', apres: 'const t = 150 + 0 * Number(' },
  { nom: 'le salon ne l emporte plus sur le marche', fichier: P, avant: "if (mots.some((m) => MOTS_DE_LA_MAISON.has(m) && m !== 'maison')) return null;", apres: '' },
  { nom: 'l equipe entend aussi les mots probables', fichier: P, avant: 'if (o.seulementSur && !l.sur) continue;', apres: '' },
  { nom: 'la regle la plus precise ne passe plus devant', fichier: P, avant: '.sort((a, b) => b.mots.length - a.mots.length || String(b.apprisLe).localeCompare(String(a.apprisLe)));', apres: '.sort(() => 0);' },
  { nom: 'l avance de sa poche devient la Maison', fichier: P, avant: "if (e.avancee) return 'perso';", apres: '' },
  { nom: 'la caisse du foyer devient la Maison', fichier: P, avant: "if (c && (c.role === 'foyer' || c.horsBilan)) return 'foyer';", apres: '' },
  { nom: '« hors Maison » oublie', fichier: P, avant: 'if (e.horsMaison) {', apres: 'if (false) {' },
  { nom: 'la regle apprise se tait', fichier: P, avant: 'const regle = regleQuiParle(e.label, ctx.regles);', apres: 'const regle = null;' },
  { nom: 'un mot probable compte comme sur', fichier: P, avant: "confiance: foyer.sur || provenance === 'foyer' ? 82 : 60 }", apres: 'confiance: 82 }' },
  { nom: 'le marche de la caisse du foyer reste a trancher', fichier: P, avant: "confiance: foyer.sur || provenance === 'foyer' ? 82 : 60 }", apres: 'confiance: foyer.sur ? 82 : 60 }' },
  { nom: 'un mot mixte compte pour la Maison', fichier: P, avant: 'const mixte = motifMixteDesMots(mots);', apres: 'const mixte = null;' },
  { nom: 'Divers passe pour une categorie connue', fichier: P, avant: "&& aPlat(e.category) !== 'divers';", apres: ';' },
  { nom: 'des parts qui ne font pas cent passent', fichier: P, avant: '.reduce((s, p) => s + p.pct, 0) === 100', apres: '.reduce((s, p) => s + p.pct, 0) > 0' },
  { nom: 'une proposition incertaine sort des charges', fichier: P, avant: "c.parQui !== 'direction' && !(c.confiance >= CONFIANCE_SUFFISANTE) ? 1 : partMaison(c);", apres: 'partMaison(c);' },
  { nom: 'le miroir se compte deux fois au pris', fichier: P, avant: '.filter((p) => !estUnMiroir(p.id) && p.provenance', apres: '.filter((p) => p.provenance' },
  { nom: 'le miroir se compte deux fois a la separation', fichier: P, avant: '    if (estUnMiroir(p.id)) continue;\n', apres: '' },
  { nom: 'le pris compte l argent de sa poche', fichier: P, avant: "    if (c.provenance !== 'maison') return s;\n", apres: '' },
  { nom: 'la direction tranche sans confiance pleine', fichier: P, avant: "    parQui: 'direction',\n    le: maintenant,\n    confiance: 100,", apres: "    parQui: 'direction',\n    le: maintenant,\n    confiance: 90," },
  { nom: 'le tranche oublie l ancien', fichier: P, avant: '...(avant ? { avant: { provenance: avant.provenance,', apres: '...(false ? { avant: { provenance: avant.provenance,' },
  { nom: 'on apprend une regle de la Maison', fichier: P, avant: "  if (c.destination === 'maison') return null;\n", apres: '' },
  { nom: 'la regle apprise garde les nombres', fichier: P, avant: ' && !/^\\d+$/.test(m)', apres: '' },
  { nom: 'deux regles des memes mots', fichier: P, avant: "return [...regles.filter((x) => x.mots.join(' ') !== cle), r];", apres: 'return [...regles, r];' },
  { nom: 'la ligne tranchee se redemande', fichier: P, avant: "  if (c.parQui === 'direction') return null;\n  if (c.destination === 'mixte'", apres: "  if (c.destination === 'mixte'" },
  { nom: 'la dime d un mois en perte', fichier: P, avant: 'resultatReelXof > 0 && taux > 0 ?', apres: 'taux > 0 ?' },
  { nom: 'la dime apres La Cour et Le Grenier', fichier: P, avant: 'const solde = Math.max(0, resultat - dime);', apres: 'const solde = Math.max(0, resultat);' },
  { nom: 'la remuneration peut etre negative', fichier: P, avant: 'const soutenable = Math.max(0, solde - cour - grenier - tenue);', apres: 'const soutenable = solde - cour - grenier - tenue;' },
  { nom: 'une estimee remplace une arretee', fichier: P, avant: "if (ancienne && ancienne.etat === 'arretee' && d.etat === 'estimee') return [...dimes];", apres: '' },
  { nom: 'le besoin compte un mois non clos', fichier: P, avant: '      if (!gardes.has(l.mois)) continue;\n', apres: '' },
  { nom: 'le confort ne comprend plus l equilibre', fichier: P, avant: "const confort = equilibre + somme((x) => x === 'confort');", apres: "const confort = somme((x) => x === 'confort');" },
  { nom: 'l equipe entend les regles de la direction', fichier: P, avant: 'const regle = o.seulementSur ? null : regleQuiParle(phrase, regles);', apres: 'const regle = regleQuiParle(phrase, regles);' },
  { nom: '« de ma poche » se perd', fichier: P, avant: "/\\b(ma poche|de ma poche|mon argent|momo perso|momo prive|perso|prive|privee)\\b/.test(p) ? 'perso'", apres: "false ? 'perso'" },
  /* Les fichiers que le harnais lit. */
  { nom: 'Grenat n a plus la copie de la regle', fichier: CLOTURE, avant: 'return Math.round(desDepenses + desPrelevements);', apres: 'return Math.round(desDepenses);', disque: true },
  { nom: 'Grenat ecrit sans condition', fichier: CLOTURE, avant: ".eq('id', l.id).eq('updated_at', l.updated_at).select('id');", apres: ".eq('id', l.id).select('id');", disque: true },
  { nom: 'Grenat reclasse une depense classee', fichier: CLOTURE, avant: "          if (d.classement && typeof d.classement === 'object') continue;\n", apres: '', disque: true },
  { nom: 'Grenat classe une refusee', fichier: CLOTURE, avant: "          if ((d.validation as { etat?: string } | null | undefined)?.etat === 'refusee') continue;\n", apres: '', disque: true },
  { nom: 'Grenat ecrit a l essai', fichier: CLOTURE, avant: "if (essai) { faits.push({ genre: 'classer-la-depense'", apres: "if (false) { faits.push({ genre: 'classer-la-depense'", disque: true },
  { nom: 'Grenat classe au matin', fichier: CLOTURE, avant: 'const classeAujourdhui = !matin && !caisse && ici.heure === heureDesDepenses;', apres: 'const classeAujourdhui = !caisse;', disque: true },
  { nom: 'Grenat lit les caisses de toutes les maisons', fichier: CLOTURE, avant: 'caissesLues.filter((c) => c.branchId === branche)', apres: 'caissesLues', disque: true },
  { nom: 'la depense perd son classement', fichier: FINANCE, avant: '  classement?: Classement;\n', apres: '', disque: true },
  { nom: 'le prelevement perd sa provenance', fichier: FOYER, avant: "provenance?: 'maison' | 'perso' | 'foyer';", apres: 'provenance?: string;', disque: true },
  { nom: 'le document reste sur le poste a la deconnexion', fichier: AUTH, avant: "'mnd_equilibre_du_dirigeant',", apres: '', disque: true },
  { nom: 'le magasin change de cle', fichier: MAGASIN, avant: "createStore<EquilibreDuDirigeant>('mnd_equilibre_du_dirigeant',", apres: "createStore<EquilibreDuDirigeant>('mnd_equilibre',", disque: true },
  { nom: '0291 : la regle devient permissive', fichier: SQL, avant: '  as restrictive\n', apres: '  as permissive\n', disque: true },
  { nom: '0291 : le gerant lit le document', fichier: SQL, avant: '  using (not (key = any(public.cles_du_souverain())) or public.is_souverain())\n', apres: '  using (not (key = any(public.cles_du_souverain())) or public.est_direction())\n', disque: true },
  { nom: 'l ecran sort de la liste du souverain', fichier: ROUTES, avant: "export const ROUTES_SOUVERAIN = ['/salon-foyer', '/equilibre', ", apres: "export const ROUTES_SOUVERAIN = ['/salon-foyer', ", disque: true },
  { nom: 'l ecran s ouvre a tous', fichier: ECRAN, avant: '  if (!souverain) {\n', apres: '  if (false) {\n', disque: true },
  { nom: 'la dime s ecrit avant la descente du document', fichier: ECRAN, avant: 'if (!souverain || !moisEnCours || !descendu) return;', apres: 'if (!souverain || !moisEnCours) return;', disque: true },
  { nom: 'le classement s ecrit avant la descente', fichier: ECRAN, avant: 'if (!x || !descendu) return;', apres: 'if (!x) return;', disque: true },
  { nom: 'le miroir perd son nom', fichier: ECRAN, avant: 'const idPlv = idDuMiroir(e.id);', apres: 'const idPlv = `plv-${e.id}`;', disque: true },
  { nom: 'le besoin compte le miroir', fichier: ECRAN, avant: '|| estUnMiroir(p.id)) continue;', apres: ') continue;', disque: true },
  { nom: 'le besoin retire une proposition incertaine', fichier: ECRAN, avant: 'const part = 1 - partMaisonRetenue(c);', apres: 'const part = 1 - partMaison(c);', disque: true },
  { nom: 'la phrase de l equipe entend tout le foyer', fichier: PHRASE, avant: ', { seulementSur: !ctx.foyerAccepte })', apres: ')', disque: true },
  { nom: 'le prelevement devient une dette au Compte courant', fichier: CASE, avant: "label: 'Prélèvement de la direction', amountXof: p.amountXof, cashbox: lecture.caisse,", apres: "label: 'Prélèvement de la direction', amountXof: p.amountXof, cashbox: lecture.caisse, staffId: maFiche?.id,", disque: true },
  { nom: 'Opale refuse le marche du salon', fichier: SERVEUR, avant: ', { seulementSur: true });', apres: ');', disque: true },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');
const applique = (texte, p) => {
  let t = texte.split(p.avant).join(p.apres);
  if (p.plus) t = t.split(p.plus.avant).join(p.plus.apres);
  return t;
};

const lance = async (panne) => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-l-equilibre-du-dirigeant-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    let cwd = racine;
    if (panne?.disque) {
      cwd = path.join(dossier, 'depot');
      for (const rel of LUS) {
        const texte = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
        const cible = path.join(cwd, rel);
        mkdirSync(path.dirname(cible), { recursive: true });
        writeFileSync(cible, rel === panne.fichier ? applique(texte, panne) : texte);
      }
    }
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-l-equilibre-du-dirigeant.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      plugins: panne && !panne.disque ? [{
        name: 'panne',
        setup(b) {
          b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== panne.fichier) return undefined;
            const contents = applique(readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n'), panne);
            return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
          });
        },
      }] : [],
    });
    return spawnSync(process.execPath, [sortie], { cwd, encoding: 'utf8' });
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
};

const prouve = process.argv.includes('--prouve');
const net = await lance(null);
process.stdout.write(net.stdout ?? '');
if (net.status !== 0) { process.stderr.write(net.stderr ?? ''); process.exit(1); }
if (prouve) {
  let muettes = 0;
  for (const p of PANNES) {
    const texte = readFileSync(path.join(racine, p.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(p.avant).length - 1;
    const foisPlus = p.plus ? texte.split(p.plus.avant).length - 1 : 1;
    const avant = md5(p.fichier);
    let verdict;
    if (fois !== 1 || foisPlus !== 1) verdict = `INTROUVABLE (${fois} fois${p.plus ? `, ${foisPlus}` : ''})`;
    else {
      const r = await lance(p);
      verdict = r.status !== 0 ? 'CRIE ' : 'MUETTE';
    }
    if (md5(p.fichier) !== avant) verdict = `LE FICHIER A CHANGE (${verdict})`;
    if (verdict !== 'CRIE ') muettes++;
    console.log(`${verdict} ${p.nom}`);
  }
  if (muettes) { console.log(`\n${muettes} panne(s) muette(s) ou introuvable(s) : le banc ne voit pas tout.`); process.exit(1); }
  console.log(`\nLes ${PANNES.length} pannes crient.`);
}
