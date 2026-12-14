import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

/* UNE SEULE REGLE DE POSE AU COMPTOIR, EPROUVEE — 1er decembre 2026 (audit A5).
   `node scripts/verifie-une-seule-regle-de-pose.mjs` (et `--prouve`)

   Le banc (`verifie-une-seule-regle-de-pose.harnais.ts`) tourne dans un
   PROCESSUS FILS ; son dossier temporaire s'efface dans un `finally`.

   `--prouve` remet chaque faute UNE A UNE et exige que le banc crie, sur le
   bon constat (« ECHEC #<n> »). LA FAUTE NE S'ECRIT JAMAIS DANS LE DEPOT :
   elle est servie a esbuild au chargement du fichier, et au banc quand il lit
   une source ; l'empreinte md5 de chaque fichier est comparee avant et apres,
   dans un `finally`. Une faute dont le texte ne se trouve plus (exactement
   une fois) fait echouer la preuve : elle ne prouverait rien. */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');

const R = 'src/shared/la-regle-de-pose-pur.ts';
const P = 'src/apps/trone/routes/clients/rdv-fluide-pur.ts';
const C = 'src/apps/trone/routes/clients/_shared.tsx';
const K = 'src/apps/trone/routes/clients/Calendrier.tsx';
const F = 'src/apps/trone/routes/clients/RdvFoyer.tsx';
const H = 'src/apps/trone/routes/clients/LaPlaceALaBase.tsx';
const B = 'src/shared/la-place-a-la-base.ts';
const A = 'src/shared/agenda.ts';

const FAUTES = [
  /* #1 : le juge oublie 08:30, l'ouverture, la fermeture, les murs, les fauteuils, le maitre, les deux tetes. */
  { n: 1, fichier: R, avant: '    else if (debut < PREMIER_RENDEZ_VOUS_MIN) motifs.push({ genre: \'avant-le-premier\' });', apres: '' },
  { n: 1, fichier: R, avant: '    if (debut < o.ouverture.openMin) motifs.push', apres: '    if (false) motifs.push' },
  { n: 1, fichier: R, avant: '    if (debut >= o.ouverture.closeMin || fin > o.ouverture.closeMin + grace) {', apres: '    if (false) {' },
  /* La grace oubliee : le juge refuse encore apres la fermeture (14 decembre 2026). */
  { n: 1, fichier: R, avant: '    if (debut >= o.ouverture.closeMin || fin > o.ouverture.closeMin + grace) {', apres: '    if (debut >= o.ouverture.closeMin || fin > o.ouverture.closeMin) {' },
  { n: 5, fichier: R, avant: '    if (m + duree > finAuPlus) break;', apres: '    if (m + duree > ouverture.closeMin) break;' },
  { n: 2, fichier: P, avant: '  const depassementMin = depassementDeLaFermeture(o.iso, o.aujourdhui);', apres: '  const depassementMin = 0;' },
  { n: 1, fichier: R, avant: "  if (o.bloques.some(([s, e]) => debut < e && fin > s)) motifs.push({ genre: 'bloque' });", apres: '' },
  { n: 1, fichier: R, avant: '  if (sieges > 0 && placesPrises(duree, ensemble) > sieges)', apres: '  if (sieges > 0 && ensemble.length + 1 > sieges)' },
  { n: 1, fichier: R, avant: '    const genants = chezLui.filter((a) => bloqueLaVenue(m, o.lourde, a, duree));', apres: '    const genants: Occupant[] = [];' },
  { n: 1, fichier: R, avant: '    } else if (chezLui.length >= DEUX_TETES_AU_PLUS) {', apres: '    } else if (false) {' },
  /* #2 : les places et la raison ne viennent plus du meme juge. */
  { n: 2, fichier: P, avant: "      heure: h, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre: o.maitre, lourde: o.lourde, depassementMin,\n    }).libre);", apres: "      heure: h, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, depassementMin,\n    }).libre);" },
  { n: 2, fichier: P, avant: "      heure: h, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre: o.maitre, lourde: o.lourde, depassementMin,\n    }).libre);", apres: "      heure: h, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre: o.maitre, lourde: o.lourde,\n    }).libre);" },
  { n: 2, fichier: P, avant: '    heure: o.heure, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre, lourde: o.lourde, depassementMin: o.depassementMin,\n  });', apres: '    heure: o.heure, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre, depassementMin: o.depassementMin,\n  });' },
  { n: 2, fichier: P, avant: '    heure: o.heure, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre, lourde: o.lourde, depassementMin: o.depassementMin,\n  });', apres: '    heure: o.heure, durationMin: o.durationMin, ouverture: o.ouverture, occupes: o.occupes, bloques: o.bloques, sieges: o.sieges, maitre, lourde: o.lourde,\n  });' },
  { n: 2, fichier: R, avant: '    if (m <= dernier) continue;\n    dernier = m;\n    out.push(hhmmDeMinutes(m));\n  }\n  return out;\n}\n\n/** LES HEURES D', apres: '    dernier = m;\n    out.push(hhmmDeMinutes(m));\n  }\n  return out;\n}\n\n/** LES HEURES D' },
  /* #3 : la raison perd sa phrase, son issue, son autre maitre, ou la main passe outre 08:30. */
  { n: 3, fichier: R, avant: '    return { bloque: true, sansPasseDroit: true, texte: `Avant ${h} :', apres: '    return { bloque: true, texte: `Avant ${h} :' },
  { n: 3, fichier: R, avant: "  if (avecIssue && !o.sansIssue) dits.push(", apres: '  if (false) dits.push(' },
  { n: 3, fichier: R, avant: '    if (o.autreMaitreLibre) dits.push(', apres: '    if (false) dits.push(' },
  { n: 3, fichier: P, avant: '  if ((e.force && !e.raison?.sansPasseDroit) ||', apres: '  if (e.force ||' },
  { n: 3, fichier: P, avant: '    || (e.maitre !== undefined && e.relu.maitre !== undefined && e.relu.maitre !== e.maitre);', apres: ';' },
  /* #4 : la base ne retire pas la place d'avant, oublie ce qu'on pose avec, ou se dit muette. */
  { n: 4, fichier: R, avant: '    if (i >= 0) restants.splice(i, 1);', apres: '' },
  { n: 4, fichier: R, avant: '    ...(o.avec ?? []),\n  ];', apres: '  ];' },
  { n: 4, fichier: R, avant: '      retirer: o.retirer, avec: o.poses.slice(0, i).filter((x) => x.iso === p.iso).map(enOccupant),', apres: '      retirer: o.retirer, avec: [],' },
  /* #5 : le foyer refuse deux tetes chez Team, oublie le maitre seul d'abord, ou ignore le SINSIN. */
  { n: 5, fichier: R, avant: '    return ordre.find((m) => seulALHeure(heure, t.dureeMin, m) && juge(t, heure, m).libre)\n      ?? ordre.find((m) => juge(t, heure, m).libre)\n      ?? null;', apres: '    return ordre.find((m) => seulALHeure(heure, t.dureeMin, m) && juge(t, heure, m).libre)\n      ?? null;' },
  { n: 5, fichier: R, avant: '    return ordre.find((m) => seulALHeure(heure, t.dureeMin, m) && juge(t, heure, m).libre)\n      ?? ordre.find', apres: '    return ordre.find((m) => juge(t, heure, m).libre) ?? ordre.find' },
  { n: 5, fichier: R, avant: '    const candidats = (t.permis.length ? t.permis : o.maitres).filter((m) => !!m);', apres: '    const candidats = o.maitres.filter((m) => !!m);' },
  /* #6 : les occupants comptent un annule, une heure d'office, ou oublient la tete lourde. */
  { n: 6, fichier: R, avant: ".filter((a) => a.date === iso && a.status !== 'annulé' &&", apres: '.filter((a) => a.date === iso &&' },
  { n: 6, fichier: R, avant: '      dureeMin: o.dureeDe(a),', apres: '      dureeMin: 60,' },
  { n: 6, fichier: R, avant: '      lourde: teteLourde(a.locksAnnonces) || ', apres: '      lourde: ' },
  { n: 6, fichier: A, avant: '  const duree = o.dureeDe ?? ((a: Appointment) => a.dureeMin || 60);', apres: '  const duree = (a: Appointment) => a.dureeMin || 60;' },
  /* #7 : la depose passe avant 08:30, Defaire efface et recree, un honore se glisse. */
  { n: 7, fichier: R, avant: '  const de = Math.max(o.ouverture.closed ? o.grilleDeMin : o.ouverture.openMin, PREMIER_RENDEZ_VOUS_MIN);', apres: '  const de = o.grilleDeMin;' },
  { n: 7, fichier: R, avant: "export const peutGlisser = (a: { status?: string }): boolean => a.status !== 'honoré';", apres: 'export const peutGlisser = (_a: { status?: string }): boolean => true;' },
  { n: 7, fichier: R, avant: '  return rdvs.map((a) => {\n    const x = parId.get(a.id);\n    if (!x) return a;\n    const { foyerId', apres: '  return rdvs.filter((a) => !parId.has(a.id)).map((a) => {\n    const x = parId.get(a.id);\n    if (!x) return a;\n    const { foyerId' },
  /* #8 : les ecrans perdent la regle ou la base. */
  { n: 8, fichier: C, avant: '      maitre: master,\n      lourde: lourdeIci,\n    });\n  };', apres: '    });\n  };' },
  { n: 8, fichier: C, avant: '    if (aRelireALaBase(chosenStatus) && !laBase.peutEcrire(', apres: '    if (false && !laBase.peutEcrire(' },
  { n: 8, fichier: C, avant: '  useEffect(() => { laBase.oublie(); setForcePlein(false); }', apres: '  useEffect(() => { setForcePlein(false); }' },
  { n: 8, fichier: H, avant: '    if (vue.current === cle) return true;', apres: '    return true;' },
  { n: 8, fichier: B, avant: "sb.rpc('creneaux_occupes', { p_branch: branchId, p_du: du, p_au: au })", apres: "sb.rpc('places_en_ligne_du', { p_branch: branchId, p_debut: du, p_fin: au })" },
];

const md5 = (rel) => createHash('md5').update(readFileSync(path.join(racine, rel))).digest('hex');

const BANNIERE = `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, location: { href: '', hash: '' }, setTimeout: () => 0 };
globalThis.document = { body: { dataset: {}, appendChild() {} }, addEventListener() {}, createElement: () => ({ setAttribute() {}, style: {}, classList: { add() {} }, remove() {} }), querySelectorAll: () => [] };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`;

async function banc(faute) {
  const dossier = mkdtempSync(path.join(tmpdir(), 'verifie-une-seule-regle-de-pose-'));
  const sortie = path.join(dossier, 'harnais.mjs');
  try {
    await build({
      entryPoints: [path.join(racine, 'scripts/verifie-une-seule-regle-de-pose.harnais.ts')],
      bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error',
      loader: { '.css': 'empty' },
      plugins: faute ? [{
        name: 'la-faute-remise',
        setup(b) {
          b.onLoad({ filter: /\.(ts|tsx)$/ }, (args) => {
            const rel = path.relative(racine, args.path).split(path.sep).join('/');
            if (rel !== faute.fichier) return undefined;
            const contents = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n').split(faute.avant).join(faute.apres);
            return { contents, loader: rel.endsWith('.tsx') ? 'tsx' : 'ts', resolveDir: path.dirname(args.path) };
          });
        },
      }] : [],
      define: {
        'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', BASE_URL: '/' }),
        __FAUTE__: JSON.stringify(faute ?? null),
      },
      banner: { js: BANNIERE },
    });
    const r = spawnSync(process.execPath, [sortie], { cwd: racine, encoding: 'utf8' });
    return { status: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

if (!prouve) {
  const r = await banc(null);
  process.stdout.write(r.sortie);
  process.exitCode = r.status ?? 1;
} else {
  let tiennent = 0;
  for (const f of FAUTES) {
    const texte = readFileSync(path.join(racine, f.fichier), 'utf8').replace(/\r\n/g, '\n');
    const fois = texte.split(f.avant).length - 1;
    const avant = md5(f.fichier);
    let verdict;
    try {
      if (fois !== 1) {
        verdict = `LA FAUTE NE SE POSE PLUS (${fois} occurrence(s) du texte)`;
      } else {
        const r = await banc(f);
        const ligne = r.sortie.split(/\r?\n/).find((l) => l.startsWith(`ECHEC #${f.n} `));
        verdict = r.status !== 0 && ligne ? `crie (${ligne.slice(0, 110)})` : `NE CRIE PAS (statut ${r.status})`;
      }
    } finally {
      if (md5(f.fichier) !== avant) verdict = `LE FICHIER A CHANGE PENDANT LA PREUVE (${verdict})`;
    }
    const ok = verdict.startsWith('crie');
    if (ok) tiennent++;
    console.log(`${ok ? 'OK   ' : 'ECHEC'} faute #${f.n} ${f.avant.slice(0, 60).replace(/[^\x20-\x7e]/g, '?').replace(/\n/g, ' ')} : ${verdict}`);
  }
  console.log(`${tiennent}/${FAUTES.length} fautes font crier le banc.`);
  if (tiennent !== FAUTES.length) process.exitCode = 1;
}
