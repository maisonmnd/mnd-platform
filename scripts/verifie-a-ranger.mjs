import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ecartsDesCopies as ecartsDeARanger } from './a-ranger-copie-serveur.mjs';
import { ecartsDesCopies as ecartsDeLaCollecte } from './collecte-copie-serveur.mjs';

/* À RANGER CE SOIR, ÉPROUVÉ — Portes du paiement, vague D, 17 décembre 2026
   (migration 0300, fonctions a-ranger et collecte-mtn 2026-12-17-a, la carte
   de La journée, L14 resserré, le pourboire supprimé).

   Ce banc vérifie :
   · LE TEXTE : la migration (en-tête, verrou, fonctions du serveur seul, la
     clé dérivée, la part consommée dans la même transaction, la critique #6,
     la règle de l'équipe), son essai (le même bloc) ; la fonction a-ranger
     (le rôle lu en base, `poser` toujours en équipe, `trancher` à la
     direction, jamais un numéro) ; collecte-mtn (l'action `rapprochee` de la
     direction, la lecture du jour) ; les copies ; le Trône (la carte dans La
     journée, qui ne touche pas la clôture ; la vente qui dit « rapprochée » ;
     le relevé ; le pourboire supprimé) ;
   · LES RÈGLES ET LE VRAI SQL, par le harnais (`verifie-a-ranger.harnais.ts`,
     construit par esbuild ; BANC_PGLITE pour la partie PGlite, sinon elle
     SAUTE, dite).
   `--prouve` pose des pannes EN MÉMOIRE (migration et essai ensemble, ou un
   fichier du Trône dans le regroupement) et exige que chacune fasse crier le
   banc ; rien n'est écrit dans le dépôt.
   Lance : node scripts/verifie-a-ranger.mjs [--prouve] */

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const MIG = 'supabase/migrations/0300_le_soir_range.sql';
const ESSAI = 'supabase/essai_0300_a_blanc.sql';
const FN = 'supabase/functions/a-ranger/index.ts';
const MTN = 'supabase/functions/collecte-mtn/index.ts';
const PUR = 'src/shared/a-ranger-pur.ts';
const CARTE = 'src/apps/trone/routes/finances/ARangerCeSoir.tsx';
const JOURNEE = 'src/apps/trone/routes/finances/LaJournee.tsx';
const CAISSE = 'src/apps/trone/routes/vente/Caisse.tsx';
const ENC = 'src/apps/trone/routes/finances/Encaissements.tsx';
const REVENU = 'src/apps/trone/routes/finances/RevenuDuJour.tsx';

const lis = (rel, panne) => {
  const t = readFileSync(path.join(racine, rel), 'utf8').replace(/\r\n/g, '\n');
  if (!panne) return t;
  if (rel === panne.fichier || (panne.fichier === MIG && rel === ESSAI)) return t.split(panne.cherche).join(panne.remplace);
  return t;
};
const sansCommentairesSql = (s) => s.replace(/--[^\n]*/g, '');
const sansCommentaires = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const bloc = (sql) => { const i = sql.indexOf('-- ⟨0300⟩\n'); const k = sql.indexOf('-- ⟨/0300⟩'); return i >= 0 && k > i ? sql.slice(i, k + '-- ⟨/0300⟩'.length) : ''; };
const fonctionSql = (sql, nom) => { const i = sql.indexOf(`create or replace function public.${nom}(`); const k = sql.indexOf('end $$;', i); return i < 0 ? '' : sql.slice(i, k + 7); };
const fonctionTs = (src, nom) => { const i = src.indexOf(`async function ${nom}(`); const k = src.indexOf('\n}\n', i); return i < 0 ? '' : src.slice(i, k + 2); };

/* ── LE TEXTE ─────────────────────────────────────────────────────────── */
const TEXTE = [
  ['T1 l en-tête de 0300 dit ce qu elle fait, ce qu elle suppose, son retour arrière', (l) =>
    /CE QUE FAIT CE FICHIER/.test(l(MIG)) && /CE QU'ELLE SUPPOSE/.test(l(MIG)) && /RETOUR ARRIÈRE/.test(l(MIG))
      && /drop function if exists public\.range_sur_sa_piece\(text, text, text, jsonb\);/.test(l(MIG))],
  ['T2 un verrou court, une seule transaction ; aucune fonction existante remplacée (pas de garde d empreinte à poser)', (l) =>
    /^set local lock_timeout = '5s';$/m.test(l(MIG))
      && !/create or replace function public\.(verse_sur_la_piece|range_au_registre|partage_a_la_piece|reste_de_la_piece|garde_les_versements_du_serveur)\(/.test(l(MIG))],
  ['T3 les deux fonctions : security definer, search_path, au serveur seul (retirées à public, anon, authenticated)', (l) =>
    ['range_sur_sa_piece(text, text, text, jsonb)', 'marque_pas_a_elle(text, text, jsonb, text)'].every((f) => {
      const nom = f.slice(0, f.indexOf('('));
      return /security definer\s*set search_path = public, pg_temp\s*set lock_timeout = '5s'/.test(fonctionSql(l(MIG), nom))
        && l(MIG).includes(`revoke all on function public.${f} from public, anon, authenticated;`)
        && l(MIG).includes(`grant execute on function public.${f} to service_role;`)
        && /if not public\.porte_du_serveur\(\) then\s*return jsonb_build_object\('ok', false, 'raison', 'reserve_au_serveur'\);/.test(fonctionSql(l(MIG), nom));
    })],
  ['T4 la clé dérivée, et la part consommée DANS la même transaction (une erreur annule tout)', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return f.includes("v_cle := 'kkia-' || v_reg || '-' || v_piece_id;")
      && /public\.range_au_registre\(v_reg, v_cle_in, 0::numeric, null, null\)/.test(f)
      && /exception when sqlstate 'MNRAN' then/.test(f);
  }],
  ['T5 la critique #6 : la pièce ou son rendez-vous qui porte déjà la transaction refuse', (l) =>
    /'porte_deja_la_transaction'/.test(fonctionSql(l(MIG), 'range_sur_sa_piece'))],
  ['T6 la règle de l équipe en base : trop-perçu, pas à elle, cliente inconnue, autre cliente, reste dépassé', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return ["'pourquoi', 'trop_percu'", "'pourquoi', 'pas_a_elle'", "'pourquoi', 'cliente_inconnue'", "'autre_cliente'", "'depasse_le_reste'"].every((x) => f.includes(x));
  }],
  ['T7 la ligne rangée perd sa cible (les relèves et les rejeux ne la reposent pas) et garde sa trace', (l) => {
    const f = fonctionSql(l(MIG), 'range_sur_sa_piece');
    return f.includes("set data = (v_ld - 'partnerId' - 'pasAElle' - 'rangeDe')") && f.includes("'partnerId', ''") && f.includes("'rangee', true") && f.includes("'rangeDe'");
  }],
  ['T8 la colonne rapprochee, et l essai qui porte le même bloc et dit TIENT', (l) =>
    /alter table public\.collectes_mtn add column if not exists rapprochee jsonb;/.test(l(MIG))
      && bloc(l(MIG)).length > 1000 && bloc(l(MIG)) === bloc(l(ESSAI)) && l(ESSAI).includes("'ESSAI 0300 : TIENT (tout est annulé)'")],
  ['T9 a-ranger : 2026-12-17-a ; le rôle lu en base (staff par l identifiant de la session), jamais la clé de service', (l) => {
    const f = sansCommentaires(l(FN));
    return f.includes("const VERSION = '2026-12-17-a';") && /base\(`staff\?user_id=eq\.\$\{uid\}&select=role,name&limit=1`\)/.test(f)
      && /if \(!jwt \|\| CLES_DE_SERVICE\(\)\.some\(\(cle\) => memeCle\(jwt, cle\)\)\) return null;/.test(f)
      && /if \(!moi\) return json\(\{ ok: false, raison: 'personnel_seulement' \}, 401\);/.test(f);
  }],
  ['T10 a-ranger : `poser` toujours en équipe ; `trancher` à la direction seule', (l) => {
    const f = sansCommentaires(l(FN));
    return /const enEquipe = \{ par: moi\.par, direction: false \};/.test(f)
      && /if \(action === 'trancher'\) \{\s*if \(!moi\.direction\) return json\(\{ ok: false, raison: 'reserve_a_la_direction' \}, 403\);/.test(f)
      && /if \(!moi\.direction && mot\.length < 3\) return json\(\{ ok: false, raison: 'mot_trop_court' \}\);/.test(f);
  }],
  ['T11 a-ranger : jamais un numéro de téléphone lu ni rendu ; aucune écriture d argent hors des deux fonctions de la base', (l) => {
    const f = sansCommentaires(l(FN));
    return !/msisdn|telephone|phone/i.test(f) && !/rest\/v1\/invoices|`invoices\?/.test(f)
      && /method: 'PATCH'/.test(fonctionTs(f, 'excedent')) && (f.match(/method: 'PATCH'/g) ?? []).length === 1;
  }],
  ['T12 collecte-mtn : 2026-12-17-a, l action `rapprochee` de la direction, conditionnée (une fois), et la lecture du jour', (l) => {
    const f = sansCommentaires(l(MTN));
    const r = fonctionTs(f, 'rapprochee');
    return f.includes("const VERSION = '2026-12-17-a';") && /const qui = await direction\(req\);\s*if \(!qui\)/.test(r)
      && r.includes('&rapprochee=is.null`') && f.includes("if (action === 'rapprochee') return rapprochee(req, corps);")
      && f.includes("const LUES = 'select=etat,genre,demande_le,repondu_le,rdv_id,pose_le,a_rapprocher,rapprochee';");
  }],
  ['T13 les copies : a-ranger et collecte-mtn à jour de leurs originaux', () => ecartsDeARanger(racine).length === 0 && ecartsDeLaCollecte(racine).length === 0],
  ['T14 La journée porte la carte ; la carte ne touche pas la clôture (ni pourquoiPasEncore, ni useClotureDuJour)', (l) =>
    /<ARangerCeSoir aujourdhui=\{aujourdhui\} \/>/.test(l(JOURNEE)) && !/Cloture|cloture|pourquoiPasEncore/.test(sansCommentaires(l(CARTE)))],
  ['T15 la carte : tout montant par fmtMoney, le rôle du serveur d abord, les gestes existants (vente, MTN, relevé, journal MND PAY)', (l) => {
    const c = sansCommentaires(l(CARTE));
    return /const f = \(x: number\) => fmtMoney\(x, currency\);/.test(c) && !/toLocaleString|F CFA|XOF/.test(c)
      && c.includes("lecture.liste.role === 'direction'") && c.includes("navigate('/mtn')") && c.includes("navigate('/encaissements?releve=1')")
      && c.includes("navigate('/caisse')") && c.includes('[data-mnd-pay="journal"]');
  }],
  ['T16 la vente dit « rapprochée » au serveur, après les frais, sur la pièce qui porte la part', (l) =>
    /const porteuse = lesPiecesDuMagasin\.get\(\)\.find\(\(i\) => \(i\.payments \?\? \[\]\)\.some\(\(x\) => x\.id === v\.partMtn\)\);\s*if \(porteuse\) \{\s*void rapprocheeAuServeur\(v\.collecte\.reference, porteuse\.id\)/.test(l(CAISSE))],
  ['T17 Encaissements : le pourboire supprimé garde le merci en ligne et dit ce qui reste ; `?releve=1` ouvre le relevé', (l) => {
    const e = l(ENC);
    return /const e = pourboireEfface\(i\);\s*return \{ \.\.\.i, tipXof: e\.tipXof, pourboiresPoses: e\.pourboiresPoses as Invoice\['pourboiresPoses'\] \};/.test(e)
      && e.includes('data-retrait="merci-en-ligne"') && e.includes("useState(() => parametres.get('releve') === '1')");
  }],
  ['T18 le revenu du jour : « Au relevé » au lieu de « Pointer » pour un MTN noté sans référence', (l) =>
    /e === 'a-pointer' && r\.aPointerAuReleve \? \(/.test(l(REVENU)) && l(REVENU).includes("navigate('/encaissements?releve=1')")],
];

/* ── LES PANNES ───────────────────────────────────────────────────────── */
const P = (nom, cherche, remplace, fichier = MIG) => ({ nom, cherche, remplace, fichier });
const PANNES = [
  P('la part n est plus consommée', '    v_range := public.range_au_registre(v_reg, v_cle_in, 0::numeric, null, null);', "    v_range := jsonb_build_object('ok', true);"),
  P('la critique #6 ne voit plus la clé dérivée sur la pièce', "            or starts_with(coalesce(x ->> 'id', ''), 'kkia-' || v_reg || '-')\n            or regexp_replace", '            or regexp_replace'),
  P('l équipe range un trop-perçu', "    if v_raison = 'trop_percu' then\n      return jsonb_build_object('ok', false, 'raison', 'pour_la_direction', 'pourquoi', 'trop_percu');", "    if false then\n      return jsonb_build_object('ok', false, 'raison', 'pour_la_direction', 'pourquoi', 'trop_percu');"),
  P('l équipe dépasse le reste', '    if v_xof > round(v_reste::numeric) then', '    if false then'),
  P('l équipe range sur une autre cliente', "       and v_client is distinct from nullif(btrim(coalesce(v_pd ->> 'forClientId', '')), '') then\n      return jsonb_build_object('ok', false, 'raison', 'autre_cliente');", "       and false then\n      return jsonb_build_object('ok', false, 'raison', 'autre_cliente');"),
  P('la ligne rangée garde sa cible', "set data = (v_ld - 'partnerId' - 'pasAElle' - 'rangeDe')", "set data = (v_ld - 'pasAElle' - 'rangeDe')"),
  P('la fonction ouverte à l équipe', 'revoke all on function public.range_sur_sa_piece(text, text, text, jsonb) from public, anon, authenticated;', 'revoke all on function public.range_sur_sa_piece(text, text, text, jsonb) from public, anon;'),
  P('l essai ne dit plus TIENT', "'ESSAI 0300 : TIENT (tout est annulé)'", "'ESSAI 0300 : FINI'", ESSAI),
  P('la carte laisse l équipe dépasser le reste', '  return e.xof <= Math.round(p.resteXof);', '  return true;', PUR),
  P('la carte offre un trop-perçu à l équipe', "const RAISONS_DE_LA_DIRECTION = new Set(['trop_percu']);", 'const RAISONS_DE_LA_DIRECTION = new Set<string>([]);', PUR),
  P('la carte remontre une ligne rangée en entière', "  if (texteAR(d.partnerId) || texteAR(d.cibleVisee) || d.rangee === true || texteAR(d.poseLe)) return [];", "  if (texteAR(d.partnerId) || texteAR(d.cibleVisee) || texteAR(d.poseLe)) return [];", PUR),
  P('la carte garde une collecte rapprochée', "    if (!r) return { genre: 'mtn-a-rapprocher'", "    if (true) return { genre: 'mtn-a-rapprocher'", PUR),
  P('a-ranger pose en direction', '    const enEquipe = { par: moi.par, direction: false };', '    const enEquipe = { par: moi.par, direction: moi.direction };', FN),
  P('a-ranger laisse l équipe trancher', "    if (!moi.direction) return json({ ok: false, raison: 'reserve_a_la_direction' }, 403);\n    if (geste === 'ranger')", "    if (geste === 'ranger')", FN),
  P('a-ranger lit le numéro', 'select=reference,genre,etat,rdv_id,piece_id,', 'select=reference,genre,etat,msisdn,rdv_id,piece_id,', FN),
  P('collecte-mtn : le jour reste bloqué après le rapprochement', ' && !!c.a_rapprocher && !c.rapprochee && jourDeLaCollecte(c) === jour);', ' && !!c.a_rapprocher && jourDeLaCollecte(c) === jour);', 'src/shared/collecte-mtn-pur.ts'),
  P('collecte-mtn : l équipe rapproche', "async function rapprochee(req: Request, corps: any) {\n  const qui = await direction(req);", "async function rapprochee(req: Request, corps: any) {\n  const qui = await personnel(req);", MTN),
  P('le rapprochement du Trône ignore la marque du serveur', '(c.a_rapprocher && (!!c.rapprochee || etatDuRapprochement(c, pieces).rapprochee)', '(c.a_rapprocher && (etatDuRapprochement(c, pieces).rapprochee)', 'src/apps/trone/routes/vente/caisse/ce-que-savait-la-fenetre-pur.ts'),
  P('le pourboire supprimé remet tout à zéro', '  const tipXof = Math.min(merciEnLigne, francs(piece.tipXof));', '  const tipXof = 0 * merciEnLigne;', 'src/shared/pourboire-efface-pur.ts'),
  P('le pourboire supprimé laisse la ligne du comptoir', "    if (!objet(x) || typeof x.versementId !== 'string') return false;", '    if (!objet(x)) return false;\n    if (typeof x.versementId !== \'string\') return true;', 'src/shared/pourboire-efface-pur.ts'),
  P('une coche à la main pointe le MTN sans référence', "  if (p && !(p.comment === 'main' && r.aPointerAuReleve)) return p.comment;", '  if (p) return p.comment;', 'src/shared/caisse-du-soir-pur.ts'),
  P('le registre ne marque plus le MTN sans référence', '        ...(p.trace?.momo?.aPointer === true && !p.trace.momo.pointeLe ? { aPointerAuReleve: true } : {}),\n', '', 'src/shared/receipts.ts'),
  P('la vente ne dit plus « rapprochée »', '        void rapprocheeAuServeur(v.collecte.reference, porteuse.id)', '        void Promise.resolve({ ok: true, deja: true, raison: undefined, erreur: undefined })', CAISSE),
  P('la carte quitte La journée', '      <ARangerCeSoir aujourdhui={aujourdhui} />', '', JOURNEE),
];

/* ── LE HARNAIS ───────────────────────────────────────────────────────── */
const dossier = mkdtempSync(path.join(tmpdir(), 'a-ranger-'));
const PGLITE = process.env.BANC_PGLITE ?? '';
const TEXTES = [MIG, ESSAI, 'supabase/migrations/0266_une_seule_porte.sql', 'supabase/migrations/0282_retire_le_versement.sql', 'supabase/migrations/0295_la_garde_des_versements.sql', 'supabase/migrations/0297_le_merci_a_son_jour.sql', 'supabase/migrations/0262_les_ecritures_qui_ne_changent_rien.sql'];

async function construis(panne) {
  const sortie = path.join(dossier, `harnais-${Math.random().toString(36).slice(2)}.mjs`);
  await build({
    entryPoints: [path.join(racine, 'scripts/verifie-a-ranger.harnais.ts')],
    bundle: true, format: 'esm', platform: 'node', outfile: sortie, logLevel: 'error', loader: { '.css': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }) },
    banner: {
      js: `const __m = new Map();
globalThis.localStorage = { getItem: (k) => (__m.has(k) ? __m.get(k) : null), setItem: (k, v) => __m.set(k, String(v)), removeItem: (k) => __m.delete(k) };
globalThis.window = { addEventListener() {}, dispatchEvent() {}, location: { href: '' } };
globalThis.document = { body: { dataset: {} }, addEventListener() {} };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };`,
    },
    plugins: [{
      name: 'panne',
      setup(b) {
        if (!panne || !/\.tsx?$/.test(panne.fichier)) return;
        b.onLoad({ filter: /\.tsx?$/ }, (a) => {
          const rel = path.relative(racine, a.path).split(path.sep).join('/');
          if (rel !== panne.fichier) return undefined;
          return { contents: lis(rel, panne), loader: a.path.endsWith('x') ? 'tsx' : 'ts', resolveDir: path.dirname(a.path) };
        });
      },
    }],
  });
  return sortie;
}

function lanceLeHarnais(bundle, panne, muet) {
  const textes = path.join(dossier, `textes-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(textes, JSON.stringify(Object.fromEntries(TEXTES.map((f) => [f, lis(f, panne)]))));
  const r = spawnSync(process.execPath, [bundle], {
    encoding: 'utf8', timeout: 300_000,
    env: { ...process.env, RANGER_TEXTES: textes, RANGER_RACINE: racine, BANC_PGLITE: PGLITE },
  });
  if (!muet) { process.stdout.write(r.stdout ?? ''); if (r.stderr) process.stderr.write(r.stderr); }
  return r.status === 0;
}

function leTexte(panne, muet) {
  let ok = true; let n = 0;
  for (const [nom, juge] of TEXTE) {
    let tient = false;
    try { tient = !!juge((rel) => lis(rel, panne)); } catch { tient = false; }
    n += 1;
    if (!muet) console.log(`${tient ? 'OK   ' : 'ECHEC'} ${nom}`);
    if (!tient) ok = false;
  }
  if (!muet) console.log(`(${n} controles de texte)`);
  return ok;
}

async function passe(panne, muet) {
  /* Les copies se jugent sur le disque : une panne de l original les fait diverger, elle est vue là aussi. */
  let ok = leTexte(panne, muet);
  if (muet && !ok) return false;
  const bundle = await construis(panne);
  if (!lanceLeHarnais(bundle, panne, muet)) ok = false;
  return ok;
}

let code = 0;
try {
  if (!PGLITE) console.log('(BANC_PGLITE absent : la migration et l essai ne seront pas joués, et les pannes que seul le SQL voit resteront muettes)');
  if (!prouve) {
    const ok = await passe(null, false);
    console.log(ok ? '\nTOUT EST VERT.' : '\nDES ECHECS.');
    if (!ok) code = 1;
  } else if (!await passe(null, true)) {
    console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1;
  } else {
    let vues = 0;
    for (const p of PANNES) {
      if (!lis(p.fichier).includes(p.cherche)) { console.log(`INTROUVABLE ${p.nom} (${p.fichier})`); code = 1; continue; }
      const tient = await passe(p, true);
      console.log(`${tient ? 'MUETTE ' : 'VUE    '} ${p.nom}`);
      if (tient) code = 1; else vues += 1;
    }
    console.log(`\n${vues} panne(s) vue(s) sur ${PANNES.length}.${code ? ' DES PANNES MUETTES OU INTROUVABLES.' : ' TOUT EST VERT (preuve).'}`);
  }
} finally {
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(code);
