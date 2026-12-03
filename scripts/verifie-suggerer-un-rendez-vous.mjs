import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* SUGGÉRER UN RENDEZ-VOUS, ÉPROUVÉ (2 décembre 2026).
   `node scripts/verifie-suggerer-un-rendez-vous.mjs` lance le harnais ;
   `--prouve` le relance sur chaque panne ci-dessous, et chaque panne doit le
   faire crier. Les pannes vivent dans la mémoire du paquet (un greffon
   d'esbuild remplace le texte lu), jamais dans le dépôt : l'empreinte de
   chaque fichier est comparée avant et après (OneDrive ne voit rien
   bouger). Une panne dont le texte ne se trouve pas exactement une fois dans
   chacun de ses fichiers fait échouer la preuve. Une panne qui vise le bloc
   ⟨suggestion-a-froid⟩ le casse dans l'original ET dans sa copie de
   confirmation-rdv, comme une règle fausse au dépôt le serait partout.
   `--voir <n>` : la sortie du banc sous la panne n. */

const racine = path.resolve(import.meta.dirname, '..');
const HARNAIS = path.join(racine, 'scripts/verifie-suggerer-un-rendez-vous.harnais.ts');
const PUR = 'src/shared/suggerer-un-rendez-vous-pur.ts';
const CR = 'supabase/functions/confirmation-rdv/index.ts';
const AUJ = 'src/shared/aujourdhui-pur.ts';
const LDL = 'src/shared/les-dix-du-lundi-pur.ts';
const SPR = 'src/apps/trone/routes/vente/SonProchainRituel.tsx';
const CUS = 'src/apps/trone/routes/clients/Customers.tsx';
const UA = 'src/apps/trone/prochaine-action/useActions.ts';
const BLOC = [PUR, CR];

/** { nom, mutations: [{ fichiers, avant, apres }] } */
const p = (nom, fichiers, avant, apres) => ({ nom, mutations: [{ fichiers, avant, apres }] });
const PANNES = [
  /* Le bloc recopié : depuis quand, le texte, les boutons, le choix du modèle. */
  p('les semaines arrondies au lieu de pleines', BLOC, 'const s = Math.floor(j / 7);', 'const s = Math.round(j / 7);'),
  p('les mois oublies apres douze semaines', BLOC, 'if (j <= 84) {', 'if (j <= 90) {'),
  p('venue aujourd hui se dit « 0 jours »', BLOC, 'if (!Number.isFinite(j) || j < 1) return null;', 'if (!Number.isFinite(j) || j < 0) return null;'),
  p('le retour perd sa question finale', BLOC, 'nous vous proposons le ${o.quand} : ${o.gestes}. Cette date vous convient-elle ?`;', 'nous vous proposons le ${o.quand} : ${o.gestes}.`;'),
  p('les boutons du retour s inversent', BLOC,
    "text: o.depuis }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },\n    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_OK:${o.apptId}` }] },",
    "text: o.depuis }, { type: 'text', text: o.quand }, { type: 'text', text: o.gestes }] },\n    { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `REPRISE_AUTRE:${o.apptId}` }] },"),
  p('depuis quand et le moment echanges', BLOC, "{ type: 'text', text: o.depuis }, { type: 'text', text: o.quand }", "{ type: 'text', text: o.quand }, { type: 'text', text: o.depuis }"),
  p('a froid, le modele d apres la seance', BLOC, 'if (!estUneSuggestionAFroid(a)) return o.rituel ?', 'if (true) return o.rituel ?'),
  p('sans son secret, proposition_rituel a sa place', BLOC, "if (!o.retour) return { part: false, aFroid: true, pourquoi: 'sans-modele' };", 'if (!o.retour) return { part: true, modele: o.rituel, aFroid: true, depuis };'),
  p('une seance a clore comptee comme une venue', BLOC, "if (!a || a.status !== 'honoré' || typeof a.clientId", "if (!a || a.status === 'annulé' || typeof a.clientId"),
  /* confirmation-rdv. */
  p('sans son modele, la ligne se tait', [CR], 'if (silence.oui && choix.aFroid && !choix.part && WA_TOKEN', 'if (false && choix.aFroid && !choix.part && WA_TOKEN'),
  p('la ligne a froid perd sa marque', [CR], '...(choix.aFroid ? { aFroid: true } : {}) };', '};'),
  p('le fil dit le texte d apres la seance', [CR], 'const texte = choix.aFroid ? texteDuRetour(', 'const texte = false ? texteDuRetour('),
  /* Qui peut en recevoir une. */
  p('un rendez-vous a venir ignore', [PUR], '  if (aVenir) {\n', '  if (false) {\n'),
  p('un rendez-vous en attente ne tient pas sa place', [PUR], "(a.status === 'confirmé' || a.status === 'en attente')", "a.status === 'confirmé'"),
  p('le STOP de sa fiche oublie', [PUR], 'if (aDitStop(f) || enStop) return', 'if (enStop) return'),
  p('le STOP de son numero oublie', [PUR], 'if (aDitStop(f) || enStop) return', 'if (aDitStop(f)) return'),
  p('la fiche d essai dans Aujourd hui', [PUR], "if (o.depuis === 'aujourdhui' && f.essai === true)", 'if (false && f.essai === true)'),
  p('venue aujourd hui, suggeree quand meme', [PUR], "if (derniere.date >= A) return non('venue-aujourdhui'", "if (false) return non('venue-aujourdhui'"),
  p('sept jours de silence au lieu de quatorze', [PUR], 'export const SILENCE_AVANT_SUGGESTION_JOURS = 14;', 'export const SILENCE_AVANT_SUGGESTION_JOURS = 7;'),
  p('les dix du lundi ignores dans Aujourd hui', [PUR], "if (o.depuis === 'aujourdhui' && voix) return", 'if (false) return'),
  p('« plus tard » ignore', [PUR], "if (voix?.raison === 'plus-tard') return", 'if (false) return'),
  /* Les dix d'Aujourd'hui. */
  p('un retard de moins de sept jours', [PUR], 'retard < RETARD_POUR_AUJOURDHUI_JOURS) continue;', 'retard < 0) continue;'),
  p('plus de dix par jour', [PUR], '.slice(0, SUGGESTIONS_PAR_JOUR);', '.slice(0);'),
  p('les moins en retard d abord', [PUR], 'b.retardJours - a.retardJours', 'a.retardJours - b.retardJours'),
  p('une Inactive proposee', [PUR], '    if (dortDepuisLongtemps(f, v.derniere.date, o.aujourdhui)) continue;\n', ''),
  p('une cliente deux fois', [PUR], 'if (!f?.id || vues.has(f.id)) continue;', 'if (!f?.id) continue;'),
  /* Le jour et l'heure. */
  p('le jour d office tombe aujourd hui', [PUR], "if (r >= demain) return { vise: r, selon: 'rythme' };", "if (r >= o.aujourdhui) return { vise: r, selon: 'rythme' };"),
  p('le jour meme permis', [PUR], 'test(iso) && iso > aujourdhui;', 'test(iso) && iso >= aujourdhui;'),
  p('avant 08:30 permis', [PUR], 'Number(m[1]) * 60 + Number(m[2]) >= PREMIER_RENDEZ_VOUS_MIN;', 'Number(m[1]) * 60 + Number(m[2]) >= 0;'),
  p('la place ne garde pas les heures', [PUR], 'return { ferme: p.ferme, heures: p.heures.filter(estUneHeurePermiseAFroid) };', 'return { ferme: p.ferme, heures: p.heures };'),
  /* Aujourd'hui. */
  p('le geste ouvre la fiche sans la carte', [AUJ], "geste: { libelle: 'Suggérer un rendez-vous', vers: VERS.suggerer(x.clientId) }", "geste: { libelle: 'Suggérer un rendez-vous', vers: VERS.fiche(x.clientId) }"),
  p('le Calendrier oublie', [AUJ], "    if (x.cle.startsWith('suggerer:') && !o.peut('/calendrier')) continue;\n", ''),
  p('la source absente de l assemblage', [AUJ], '    ...actionsASuggerer(s),\n', ''),
  p('une echeance posee', [AUJ], "      quoi: 'Suggérer un rendez-vous',\n", "      quoi: 'Suggérer un rendez-vous',\n      echeance: '2026-12-01T19:30:00.000Z',\n"),
  p('les dix du lundi disent « revenue seule » d une suggestion', [LDL], "  if (r?.suggere) return { etat: 'a-repris', date: r.date, suggere: true };\n", ''),
  /* Les branchements du Trône. */
  p('la carte oublie la marque a froid', [SPR], 'return froid ? { ...rdv, suggereAFroid: true } : rdv;', 'return rdv;'),
  p('la carte lit l approbation de proposition_rituel', [SPR], "useModeleApprouve(froid ? MODELE_DU_RETOUR : 'proposition_rituel')", "useModeleApprouve('proposition_rituel')"),
  p('la carte pose pour aujourd hui', [SPR], 'if (froid && !estUnJourPermisAFroid(p.iso, aujourdhui)) {', 'if (false) {'),
  p('la carte a froid perd son maitre', [SPR], "const maitre = maitreDuRituel || (froid && rituel ? rituel.maitre : '');", 'const maitre = maitreDuRituel;'),
  p('la fiche n ouvre pas la carte par l adresse', [CUS], "if (paramsDeLaFiche.get('suggerer') !== '1' || !suggestionPrete) return;", 'if (true) return;'),
  p('Aujourd hui sans la source', [UA], '      aSuggerer,\n    });', '    });'),
  p('Aujourd hui propose avant que tout soit descendu', [UA], 'if (!suggestionPrete) return [];', 'if (false) return [];'),
];

const CIBLES = /(suggerer-un-rendez-vous-pur|aujourdhui-pur|les-dix-du-lundi-pur)\.ts$|confirmation-rdv[\\/]index\.ts$/;

const greffon = (panne) => ({
  name: 'faux-et-pannes',
  setup(b) {
    const sourceAvecLaPanne = (chemin) => {
      const rel = path.relative(racine, chemin).replace(/\\/g, '/');
      let src = readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
      for (const m of panne?.mutations ?? []) {
        if (!m.fichiers.includes(rel)) continue;
        if (src.split(m.avant).length !== 2) throw new Error(`PANNE INTROUVABLE : ${panne.nom} dans ${rel}`);
        src = src.replace(m.avant, m.apres);
      }
      return src;
    };
    b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: 'faux' }));
    b.onLoad({ filter: /.*/, namespace: 'faux' }, () => ({ loader: 'js', contents: 'export const createClient = (...a) => globalThis.__faux.client(...a);' }));
    b.onResolve({ filter: /\?texte$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?texte$/, '')), namespace: 'texte' }));
    b.onLoad({ filter: /.*/, namespace: 'texte' }, (a) => ({ contents: sourceAvecLaPanne(a.path), loader: 'text' }));
    b.onLoad({ filter: CIBLES }, (a) => ({ contents: sourceAvecLaPanne(a.path), loader: 'ts' }));
  },
});

async function tourne(panne) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-suggerer-un-rendez-vous-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    for (const m of panne?.mutations ?? []) {
      for (const f of m.fichiers) {
        const t = readFileSync(path.join(racine, f), 'utf8').replace(/\r\n/g, '\n');
        if (t.split(m.avant).length !== 2) return { code: 3, sortie: `PANNE INTROUVABLE : ${panne.nom} dans ${f}\n` };
      }
    }
    await build({
      entryPoints: [HARNAIS], bundle: true, format: 'esm', platform: 'node', target: 'es2022',
      outfile: sortie, logLevel: 'silent', plugins: [greffon(panne)], loader: { '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
      banner: {
        js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
      },
    });
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { code: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } catch (e) {
    return { code: 3, sortie: String(e?.message ?? e) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');
const SURVEILLES = ['scripts/verifie-suggerer-un-rendez-vous.harnais.ts', PUR, CR, AUJ, LDL, SPR, CUS, UA];
const empreintes = Object.fromEntries(SURVEILLES.map((f) => [f, md5(f)]));

const voir = process.argv.indexOf('--voir');
if (voir > 0) {
  const r = await tourne(PANNES[Number(process.argv[voir + 1]) - 1] ?? null);
  process.stdout.write(r.sortie);
  process.exit(0);
}

const juste = await tourne(null);
process.stdout.write(juste.sortie);
if (juste.code !== 0) process.exitCode = 1;

if (process.argv.includes('--prouve')) {
  let criees = 0;
  for (const panne of PANNES) {
    const r = await tourne(panne);
    const introuvable = /PANNE INTROUVABLE/.test(r.sortie);
    const criee = !introuvable && r.code !== 0 && /ECHEC/.test(r.sortie);
    if (criee) criees++;
    else process.exitCode = 1;
    console.log(`${criee ? 'CRIEE  ' : introuvable ? 'ABSENTE' : 'MUETTE '} ${panne.nom}${criee ? ` (${(r.sortie.match(/^ECHEC.*$/m) ?? [''])[0].slice(6, 90)})` : introuvable ? ` : ${r.sortie.trim().slice(0, 140)}` : ''}`);
  }
  console.log(`\n${criees} pannes criees sur ${PANNES.length}.`);
  const touches = Object.entries(empreintes).filter(([f, h]) => md5(f) !== h).map(([f]) => f);
  if (touches.length) { console.log(`L ARBRE A BOUGE : ${touches.join(', ')}`); process.exitCode = 1; }
  else console.log('Aucun fichier du depot n a bouge.');
}
