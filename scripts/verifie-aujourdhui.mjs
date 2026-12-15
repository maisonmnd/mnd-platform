import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* AUJOURD'HUI, EPROUVE - 1er decembre 2026 (« La prochaine action », lot 1 ;
   sur le modele de verifie-qui-tient).
   `node scripts/verifie-aujourdhui.mjs` : le banc, dans un processus fils (le
   paquet s'ecrit sous node_modules/.cache et s'efface dans un finally).
   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres un --prouve : `git status` (OneDrive peut
   verrouiller un fichier et lui laisser sa panne). */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

async function lanceLeBanc() {
  const dossier = path.join(racine, 'node_modules', '.cache', 'verifie-aujourdhui');
  mkdirSync(dossier, { recursive: true });
  try {
    const sortie = path.join(dossier, 'harnais.mjs');
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-aujourdhui.harnais.ts')],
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

const PUR = 'src/shared/aujourdhui-pur.ts';
const SOCLE = 'src/shared/prochaine-action-pur.ts';
const PRISES = 'src/shared/prises-pur.ts';
const TABLEAU = 'src/shared/a-traiter-du-tableau-pur.ts';
const INDEX = 'src/apps/trone/routes/index.tsx';
const CROCHET = 'src/apps/trone/prochaine-action/useActions.ts';
const PANNES = [
  ['un message de l equipe deja lu fait encore une ligne', PUR, '    if (!s.recusDeLEquipe?.has(b.cle)) continue;\n', ''],
  ['le prestataire se dit Equipe', PUR, "const mot = b.tiroir === 'equipe' ? 'Équipe' : 'Prestataire';", "const mot = 'Équipe';"],
  ['le message de l equipe sans delai', PUR, '...(base ? { echeance: plus(base, DELAIS.messageMs), depuis: base } : {}),', '...(base ? { depuis: base } : {}),'],
  ['un numero trie de l equipe fait une ligne', PUR, "if (b.tri || b.tiroir === 'clientes') continue;", "if (b.tiroir === 'clientes') continue;"],
  ['une cliente passee parmi l equipe fait une ligne', PUR, "if (b.tri || b.tiroir === 'clientes') continue;", 'if (b.tri) continue;'],
  ['Aujourd hui oublie l equipe', PUR, '    ...actionsDesMessagesDeLEquipe(s),\n', ''],
  ['le personnel recoit les messages de l equipe', CROCHET, 'const boitesDeLEquipe = direction ? boitesDeLEquipeToutes : AUCUNE_BOITE;', 'const boitesDeLEquipe = boitesDeLEquipeToutes;'],
  ['le crochet ne passe pas les recus de l equipe', CROCHET, '      recusDeLEquipe: recusEquipe,\n', ''],
  ['un message sans delai d une heure', PUR, 'const delai = ecrit || appel ? DELAIS.messageMs : JOUR_MS;', 'const delai = JOUR_MS;'],
  ['une demande du site devient une ligne ici', PUR, "const pourquoi = b.pourquoi.filter((p) => p !== 'demande');", 'const pourquoi = b.pourquoi;'],
  ['un demarcheur trie fait une ligne', PUR, '    if (b.tri) continue;\n', ''],
  ['qui la tient oublie', PUR, "...(t.qui === 'equipe' ? { responsable: t.nom } : {}),", ''],
  ['la salle retenue sans delai', PUR, '...(r.tenus > 0 ? { echeance: finDeJournee(new Date(s.maintenant).toISOString()) } : {}),', ''],
  ['un rendez-vous annule parmi ceux du jour', PUR, "if (a.date !== s.aujourdhui || a.status === 'annulé' || estAReprogrammer(a)) continue;", 'if (a.date !== s.aujourdhui || estAReprogrammer(a)) continue;'],
  ['la place tenue sans son heure', PUR, "detail: `Attend son « Je confirme »${jusqua ? ` jusqu’à ${jusqua}` : ''}`", "detail: 'Attend son « Je confirme »'"],
  ['le site n est plus dit', PUR, "a.source === 'site' ? 'Réservé sur le site' : ''", "''"],
  ['les restes sans la semaine', PUR, ': finDeJournee(plus(midiDe(v.plusAncien), 7 * JOUR_MS)),', ': finDeJournee(midiDe(v.plusAncien)),'],
  ['une ligne d argent montree sans les prix', PUR, 'if (estDArgent(a) && !o.voitLesPrix) continue;', ''],
  ['un ecran ferme laisse sa ligne', PUR, 'if (!o.peut(cheminDe(x.geste.vers))) continue;', ''],
  ['encaisser tendu sans les prix', PUR, "if (a.sorte === 'rendez-vous' && a.geste.libelle === 'Encaisser' && !(o.voitLesPrix && o.peut('/caisse'))) {", 'if (false) {'],
  ['un devis de dossier relance ici', PUR, " || s.devisDesDossiers?.has(d.id)) continue;", ') continue;'],
  ['la relance du devis ne lit plus la regle du lot 4a', PUR, 'const due = relanceDuDevisDue(d, s.maintenant);', "const due = { depuis: d.date, echeance: d.date, perime: false };"],
  ['un devis de demande (dossierId) relance ici', PUR, "d.branchId !== s.branchId || d.dossierId || s.devisDesDossiers?.has(d.id)", 'd.branchId !== s.branchId || s.devisDesDossiers?.has(d.id)'],
  ['Mes actions garde celles des autres', SOCLE, '(!a.responsable || estAMoi(a.responsable, moi))', 'true'],
  ['estAMoi sans le prenom seul', SOCLE, "return r === m || r.split(/\\s+/)[0] === m.split(/\\s+/)[0];", 'return r === m;'],
  /* « en retard d abord » est deja garanti par l echeance croissante : la panne utile est l ordre des echeances. */
  ['le plus ancien retard pas en tete', SOCLE, 'if (ea !== eb) return ea - eb;', 'if (ea !== eb) return eb - ea;'],
  ['le menage avale les rendez-vous', SOCLE, "(age > DELAIS.ancienneMs && a.sorte !== 'rendez-vous' ? anciennes : recentes)", '(age > DELAIS.ancienneMs ? anciennes : recentes)'],
  ['la famille soins oubliee', SOCLE, "if (d.besoin === 'entretien' && (d.famille === 'soins' || d.famille === 'couleur')) return d.famille;", ''],
  ['la fin de journee sans le lendemain', SOCLE, 'return new Date(d.getTime() > fin ? fin + JOUR_MS : fin).toISOString();', 'return new Date(fin).toISOString();'],
  ['un rendez-vous se prend', PRISES, "export const sePrend = (a: Pick<Action, 'sorte'>): boolean => a.sorte !== 'rendez-vous';", "export const sePrend = (a: Pick<Action, 'sorte'>): boolean => !!a.sorte;"],
  ['la prise passe devant le responsable porte', PRISES, 'if (a.responsable?.trim()) return a.responsable.trim();', ''],
  ['le message cherche sa prise au mauvais document', PRISES, 'const prise = boite ? prisesDesBoites?.[boite] : prises?.[a.cle];', 'const prise = prises?.[a.cle];'],
  ['les anomalies plus en tete', TABLEAU, 'return [...toutes.filter((t) => t.ko), ...toutes.filter((t) => !t.ko)];', 'return toutes;'],
  ['un maitre entre encore par Mon mois', INDEX, "export const accueilDe = (_role?: string | undefined): string => '/';", "export const accueilDe = (_role?: string | undefined): string => (_role === 'maitre' ? '/mon-mois' : '/');"],
  ['Aujourd hui imposee, plus fermable', INDEX, "export const ROUTES_MAITRE_FERMABLES = ['/', '/mon-mois',", "export const ROUTES_MAITRE_FERMABLES = ['/mon-mois',"],
  ['pilotage perd le Tableau de bord', INDEX, "pilotage: ['/tableau-de-bord',", "pilotage: ['/',"],
  ['une entree du haut repetee dans son departement', INDEX, '.filter((it) => !it.horsMenu && !enHaut.has(it.path) && cheminOuvert(role, it.path, acces) !== null),', '.filter((it) => !it.horsMenu && cheminOuvert(role, it.path, acces) !== null),'],
  /* 3 décembre 2026, en deux colonnes (A01 à A09). */
  ['une seance a encaisser hors de la liste a traiter', PUR, "vue.rendezVous.filter((a) => a.geste.libelle === 'Encaisser')", 'vue.rendezVous.filter(() => false)'],
  ['la seance a encaisser apres les echeances au lieu d apres les retards', PUR, 'return [...retards, ...aEncaisser, ...reste];', 'return [...retards, ...reste, ...aEncaisser];'],
  ['un reste du range sous Relances', PUR, "case 'point': case 'rendez-vous': return 'paiements';", "case 'rendez-vous': return 'paiements';"],
  ['les retards des chips oublies', PUR, 'out[f].n++; out[f].tard += tard;', 'out[f].n++;'],
  ['la bascule revient : chacun ne voit que les siennes', 'src/apps/trone/routes/aujourdhui/Aujourdhui.tsx', 'equipe: true }), [actions, maintenant, moi?.name]', 'equipe: false }), [actions, maintenant, moi?.name]'],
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
