import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/* LE SITE VERS LE TRONE, EPROUVE - 1er decembre 2026 (« La prochaine action »,
   lot 4b ; choix C06, C07, C09 : oui de Yeman).

   `node scripts/verifie-le-site-vers-le-trone.mjs`            le banc
   `node scripts/verifie-le-site-vers-le-trone.mjs --prouve`   puis chaque faute

   Le harnais (verifie-le-site-vers-le-trone.harnais.ts) importe les vrais
   modules (envies-pur, parcours-en-affiches-pur, offres-de-la-maison, le
   socle prochaine-action-pur, depot-de-la-consultation-pur, le contenu du
   site) et fait tourner les VRAIES fonctions demande-submit et push-notify :
   esbuild remplace leurs imports `npm:` par une base, un Meta et un Deno
   simules. Il relit l'ilot, « Votre moment », la reservation, Vos envies et
   les pages generees (revelateur/, si elles sont la).

   LE REGLAGE (supabase/reglage_reparer_deux_chemins_20261201.sql) se joue
   pour de vrai quand PGlite est la :
     BANC_PGLITE=<dossier qui porte node_modules/@electric-sql/pglite> node scripts/verifie-le-site-vers-le-trone.mjs
   Sans PGlite, cette partie se saute et le dit ; sa lettre reste tenue.

   `--prouve` : chaque faute est remise une a une dans le vrai fichier (copie
   gardee, restauration dans un finally, empreintes comparees), et le banc
   doit crier a chacune. Apres une preuve : `git status` (OneDrive peut
   verrouiller un fichier). Sortie ASCII : la console de Windows. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const ENVIES = 'src/shared/envies-pur.ts';
const PUR = 'src/apps/revelateur/parcours-en-affiches-pur.ts';
const OFFRES = 'src/apps/revelateur/offres-de-la-maison.ts';
const ILOT = 'src/apps/revelateur/ilots/Consultation.tsx';
const PORTES = 'src/apps/revelateur/ilots/PortesDeLaConsultation.tsx';
const RESERVER = 'src/apps/revelateur/ilots/Reserver.tsx';
const TRONE = 'src/apps/trone/routes/systeme/VosEnvies.tsx';
const DS = 'supabase/functions/demande-submit/index.ts';
const PN = 'supabase/functions/push-notify/index.ts';
const SQL = 'supabase/reglage_reparer_deux_chemins_20261201.sql';

const PANNES = [
  /* La regle des soucis */
  ['La Retouche nait en Visio', ENVIES, "{ besoin: SOUCI_A_REPRENDRE, chemin: 'rituel', rituels: ['sv-retouches-post-reprise'], zone: false }", "{ besoin: SOUCI_A_REPRENDRE, chemin: 'visio', rituels: ['sv-retouches-post-reprise'], zone: false }"],
  ['la zone ne se demande plus', ENVIES, "{ besoin: SOUCI_D_UNE_ZONE, chemin: 'visio', rituels: [], zone: true }", "{ besoin: SOUCI_D_UNE_ZONE, chemin: 'visio', rituels: [], zone: false }"],
  ['les regles du document sont ignorees', ENVIES, 'soucis: Array.isArray(o.soucis) ? soucisSurs(o.soucis) : base.soucis,', 'soucis: base.soucis,'],
  ['un chemin illisible mene au rituel', ENVIES, "chemin: s.chemin === 'rituel' ? 'rituel' : 'visio'", "chemin: s.chemin === 'visio' ? 'visio' : 'rituel'"],
  ['le site ne lit plus la regle', ENVIES, "    if (regle.chemin === 'rituel') {", '    if (true) {'],
  ['un rituel que le serveur refuserait est propose', ENVIES, "const p = porteeDe({ id, nom: id, groupes: ['rituel'], rituels: regle.rituels }, c);", 'const p = { rituel: regle.rituels } as { rituel: string[] };'],
  ['un souci au regard se perd derriere le rituel', ENVIES, 'if (rituel && chemins.aVoir.length === 0) return { rituel, regard: null };', 'if (rituel) return { rituel, regard: null };'],
  ['la zone ne se demande jamais', ENVIES, 'besoins.some((id) => regleDuSouci(r, id).zone);', 'false;'],
  ['une regle revenue au defaut reste ecrite', ENVIES, "const parDefaut = neuve.chemin === 'visio' && !neuve.zone && neuve.rituels.length === 0;", 'const parDefaut = false;'],
  ['un souci de la Maison au regard propose la privee', ENVIES, "  if (reponse === 'maison') return { rituel, regard: { envies, ...rendezVousDe([['visio']], c.visioOuverte) } };", "  if (reponse === 'maison') return { rituel, regard: { envies, ...rendezVousDe([['visio', 'privee']], c.visioOuverte) } };"],
  /* L'offre de la consultation et ce que le Trone lit */
  ['un enfant n est plus MND Kids', PUR, "  if (r.pour === 'enfant') return 'kids';\n", ''],
  ['des locks a defaire passent en Creer', PUR, "if (parcours === 'defaire') return offreDeLEnvie('defaire');", "if (parcours === 'defaire') return offreDeLEnvie('creer');"],
  ['l offre ne suit plus le rendez-vous', PUR, 'for (const id of [...envies, ...r.envies]) {', 'for (const id of [...r.envies]) {'],
  ['ce qu elle observe se perd', PUR, 'observe: souci ? o.besoins.map((b) => b.mots) : [],', 'observe: [],'],
  ['la zone ne part pas dans answers', PUR, '      ...(souci && r.zone ? { zone: r.zone } : {}),\n', ''],
  ['le rendez-vous pris reprend la cle reservation', PUR, '    rendezVousPris: { genre: o.rendezVous,', '    reservation: { genre: o.rendezVous,'],
  ['« Je ne sais pas » part tel quel', PUR, "(souhait.id === 'inconnu' ? A_VOIR : souhait.nom)", 'souhait.nom'],
  ['la ligne Ou disparait', PUR, "        ['Où', souci ? nomDe(ZONES, r.zone)?.nom ?? '' : ''] as [string, string],\n", ''],
  ['le rendez-vous recommande oublie la visio', PUR, "  ...(a.regard?.visio ? { visio: true as const } : {}),\n", ''],
  /* L'offre de la reservation */
  ['la famille ne compte plus', OFFRES, "return (parFamille ?? OFFRES_DE_LA_MAISON.find((o) => o.besoin === besoin && !o.famille))?.cle ?? '';", "return OFFRES_DE_LA_MAISON.find((o) => o.besoin === besoin && !o.famille)?.cle ?? '';"],
  ['une page d une autre origine passe', OFFRES, "if (u.origin !== origine || u.pathname === ici) return '';", "if (u.pathname === ici) return '';"],
  /* Les branchements */
  ['l ilot ne passe plus ses soucis', ILOT, '(souci ? affichesDuSouci(r, rep.locks, contexte, rep.besoins) : enForme())', '(souci ? affichesDuSouci(r, rep.locks, contexte) : enForme())'],
  ['l ilot ne demande jamais la zone', ILOT, 'const avecZone = zoneDemandee(r, rep.besoins);', 'const avecZone = false;'],
  ['Continuer passe sans la zone', ILOT, 'disabled={rep.besoins.length === 0 || zoneManque}', 'disabled={rep.besoins.length === 0}'],
  ['la consultation part sans son offre', ILOT, 'offre: offreDeLaConsultation(parcours, rep, affiches.regard?.envies), ', ''],
  ['le rituel d un souci se dit Premiere visite', ILOT, "nom={parcours === 'envies' && !souci ? nomDuRituel(rep.locks) : 'Votre rituel'}", "nom={parcours === 'envies' ? nomDuRituel(rep.locks) : 'Votre rituel'}"],
  ['la zone part sans le souci qui la demande', ILOT, 'return (r.zone || r.souhait) && !(souci && zoneDemandee(d.envies, r.besoins)) ? { ...r, zone: null, souhait: null } : r;', 'return r;'],
  ['le rituel part sans ce que le Trone lit', PORTES, '          ...(transmis ?? {}),\n', ''],
  ['le rituel oublie sa consultation', PORTES, '          ...(depot ? { consultationId: depot } : {}),\n', ''],
  ['la reservation part sans son offre', RESERVER, '...(cleOffre ? { offre: cleOffre } : {}),', ''],
  ['la reservation part sans sa famille', RESERVER, '...(familleOuverte ? { famille: familleOuverte } : {}),', ''],
  ['la reservation part sans sa page d origine', RESERVER, '...(venueDe() ? { pageDOrigine: venueDe() } : {}),', ''],
  ['Vos envies ne change plus le chemin', TRONE, 'onClick={() => pose((d) => poseUnSouci(d, b.id, { chemin: c.id }))}', 'onClick={() => undefined}'],
  ['Vos envies montre les besoins de toutes les familles', TRONE, "b.famille === ENVIE_A_REPARER && typeof b.mots === 'string'", "typeof b.mots === 'string'"],
  ['Vos envies sort de la direction', TRONE, '        <section className="tbs-carte" aria-label="Un souci">', '      </fieldset>\n        <section className="tbs-carte" aria-label="Un souci">'],
  ['l ilot nomme La Retouche en dur', ILOT, "  const souci = parcours === 'envies' && rep.etat === 'souci';", "  const souci = parcours === 'envies' && rep.etat === 'souci';\n  void 'sv-retouches-post-reprise';"],
  /* Les fonctions */
  ['demande-submit laisse passer une offre inconnue', DS, 'if (OFFRES_DU_SITE.includes(o)) return o;', 'if (o) return o;'],
  ['demande-submit oublie l offre d une page d avant', DS, "return OFFRE_DU_BESOIN[d.besoin] ?? '';", "return '';"],
  ['demande-submit oublie la famille', DS, "  if (d.besoin === 'entretien' && (d.famille === 'soins' || d.famille === 'couleur')) return d.famille;\n", ''],
  ['demande-submit n ecrit pas l offre', DS, '    ...(offre ? { offre } : {}),\n', ''],
  ['demande-submit garde une adresse entiere', DS, "(typeof x === 'string' && /^\\/[A-Za-z0-9/_.~%-]{0,119}$/.test(x) ? x : '');", "(typeof x === 'string' ? x : '');"],
  ['demande-submit garde un montant', DS, "    if (typeof v === 'string') { const m = mot(v); if (m) out[k] = m; continue; }", "    if (typeof v === 'string' || typeof v === 'number') { out[k] = v; continue; }"],
  ['demande-submit oublie la consultation', DS, '    ...(consultationId ? { consultationId } : {}),\n', ''],
  ['demande-submit garde des lignes boiteuses', DS, '.filter((l): l is unknown[] => Array.isArray(l) && l.length === 2)', '.filter((l): l is unknown[] => Array.isArray(l))'],
  ['le fil dit encore le besoin', DS, '${offre ? NOM_DE_L_OFFRE_DU_SITE[offre] : BESOIN_DIT[besoin] ?? besoin}', '${BESOIN_DIT[besoin] ?? besoin}'],
  ['demande-submit garde sa version', DS, "const VERSION = '2026-12-01-s ·", "const VERSION = '2026-11-29-c ·"],
  ['push-notify laisse passer une offre inconnue', PN, "    if (!OFFRES_DE_LA_MAISON.includes(String(propre.data.offre ?? ''))) delete propre.data.offre;\n", ''],
  ['push-notify garde une page qui n est pas un chemin', PN, "/^\\/[A-Za-z0-9/_.~%-]{0,119}$/.test(propre.data.pageDOrigine)", 'true'],
  ['push-notify garde sa version', PN, "const VERSION = '2026-12-01-s';", "const VERSION = '2026-11-18-b';"],
  /* Le reglage */
  ['le reglage pose les soucis a la fin', SQL, "  select coalesce((select min(ord) from el where e->>'famille' = 'reparer'\n                     and e->>'id' not in ('bs-souci-reprendre', 'bs-souci-zone')) - 0.5,", '  select coalesce(null::numeric,'],
  ['le reglage recopie un souci deja la', SQL, "       where not exists (select 1 from el where el.e->>'id' = neufs.e->>'id')\n    ) as x", '    ) as x'],
  ['le reglage ecrase la regle de la direction', SQL, "   and not (d.data ? 'soucis');", ';'],
  ['le reglage pose la zone eteinte', SQL, '{"besoin":"bs-souci-zone","chemin":"visio","rituels":[],"zone":true}', '{"besoin":"bs-souci-zone","chemin":"visio","rituels":[],"zone":false}'],
  ['le repli sans RLS', SQL, 'alter table public.repli_reparer_deux_chemins_20261201 enable row level security;', ''],
];

const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');

if (prouve) {
  const propre = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', env: process.env });
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout, propre.stderr); process.exit(1); }
  const fichiers = [...new Set(PANNES.map((x) => x[1]))];
  const gardes = new Map(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const avant = new Map(fichiers.map((f) => [f, md5(f)]));
  let muettes = 0;
  try {
    for (const [nom, f, a, b] of PANNES) {
      const garde = gardes.get(f);
      const brut = garde.toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (!texte.includes(a)) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const casse = texte.replace(a, b);
      writeFileSync(path.join(racine, f), crlf ? casse.replace(/\n/g, '\r\n') : casse);
      try {
        const r = spawnSync(process.execPath, [import.meta.filename], { encoding: 'utf8', env: process.env });
        if (r.status === 0) { console.log(`MUETTE ${nom}`); muettes++; } else console.log(`CRIE  ${nom}`);
      } finally {
        writeFileSync(path.join(racine, f), garde);
      }
    }
  } finally {
    for (const [f, g] of gardes) writeFileSync(path.join(racine, f), g);
  }
  const intacts = fichiers.every((f) => md5(f) === avant.get(f));
  console.log(intacts ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier n est pas revenu a l identique.');
  console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exit(muettes === 0 && intacts ? 0 : 1);
}

/* Les imports `npm:` des fonctions Edge : une base, un Meta, un web-push simules. */
const fauxModules = {
  name: 'faux-du-banc',
  setup(b) {
    b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: 'faux' }));
    b.onLoad({ filter: /.*/, namespace: 'faux' }, (a) => ({
      loader: 'js',
      contents: a.path.startsWith('npm:@supabase/supabase-js')
        ? 'export const createClient = (...a) => globalThis.__faux.client(...a);'
        : 'export default { setVapidDetails() {}, async sendNotification() { return {}; } };',
    }));
  },
};

process.chdir(racine);
const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-le-site-vers-le-trone-'));
let statut = 1;
try {
  const sortie = path.join(dossier, 'harnais.mjs');
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-le-site-vers-le-trone.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', target: 'es2022', outfile: sortie, logLevel: 'error', loader: { '.css': 'empty' },
    plugins: [fauxModules],
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = globalThis.window ?? { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = globalThis.document ?? { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = globalThis.CustomEvent ?? class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
  });
  const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8', env: process.env });
  process.stdout.write(r.stdout ?? '');
  if (r.stderr) process.stdout.write(r.stderr);
  statut = r.status ?? 1;
} catch (e) {
  /* Une faute qui ne se construit plus (un type casse, une importation perdue) est une faute criee. */
  console.log(`ECHEC : le harnais ne se construit pas : ${String(e?.message ?? e).split('\n')[0]}`);
  statut = 1;
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(statut);
