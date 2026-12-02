/* LE BANC DE FACTURES ET DEVIS SIMPLIFIÉS — `node scripts/banc-les-factures-simplifiees.mjs [dossier des captures]`.

   2 décembre 2026, maquette FtT3eSDPXyrktVotoKf4ck, « construis ».
   `verifie-les-factures-simplifiees` éprouve les règles ; ce banc construit le
   VRAI Trône (serveur Supabase injoignable), l'ouvre dans un vrai Chrome avec
   une session de la direction et des pièces inventées, et joue la page :
     1. l'accueil : trois chiffres, une ligne par pièce, son état en mots, un bouton ;
     2. la recherche ;
     3. une facture en quatre blocs, le papier d'un toucher, « Encaisser le reste »
        qui écrit le versement (son moyen habituel, la caisse du moyen) ;
     4. au retour, les chiffres ont suivi, le message ne suit pas ; un seul lien ;
     5. l'éditeur : plus de « Payée » à la main, la remise en francs ;
     6. le coffre ne prend pas deux fois la même somme ;
     7. « Plus » : les mois d'avant, une facture à la main, les outils de la direction ;
     8. les devis : trois chiffres, leurs groupes, un devis avec son papier ;
     9. /factures?id= ouvre sa pièce ;
    10. au téléphone, rien ne déborde, le règlement vient en premier.
   L'horloge est figée au mercredi 2 décembre 2026, 11 h à Cotonou. Le Chrome du
   banc choisit son port (port 0, lu dans son profil). Toutes les données sont
   inventées. */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, statSync, renameSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const racine = path.resolve(import.meta.dirname, '..');
const captures = process.argv[2] || '';
if (captures) mkdirSync(captures, { recursive: true });
const dejaConstruit = process.env.BANC_CONSTRUIT || '';
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-factures-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-factures-sans-fichier-${process.pid}.mjs`);
  writeFileSync(prechargement, `import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const temp = path.resolve(os.tmpdir());
const vraie = fs.writeFile;
fs.writeFile = function (fichier, ...reste) {
  const rappel = reste[reste.length - 1];
  if (typeof fichier === 'string' && typeof rappel === 'function' && path.basename(fichier).startsWith('esbuild-') && path.resolve(path.dirname(fichier)) === temp) {
    queueMicrotask(() => rappel(new Error('pas de fichier temporaire sur ce poste')));
    return;
  }
  return vraie.call(this, fichier, ...reste);
};
`);
  try {
    execSync(`npx vite build --outDir "${construit}" --emptyOutDir --logLevel error`, {
      cwd: racine, stdio: 'ignore',
      env: {
        ...process.env, VITE_APPS: 'trone', VITE_SUPABASE_URL: 'http://127.0.0.1:9', VITE_SUPABASE_ANON_KEY: 'faux', VITE_ALLOW_OPEN: 'false', VITE_BUILD_ID: 'banc', VITE_BASE: '/',
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${pathToFileURL(prechargement).href}`.trim(),
      },
    });
  } finally {
    rmSync(prechargement, { force: true });
  }
  renameSync(path.join(construit, 'trone.html'), path.join(construit, 'index.html'));
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const serveur = createServer((req, res) => {
  let f = path.join(construit, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(path.resolve(construit)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
const origine = `http://127.0.0.1:${serveur.address().port}`;
const profil = mkdtempSync(path.join(tmpdir(), 'banc-factures-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
/* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL (1er décembre 2026) : un port tiré au
   hasard entre 9300 et 9800 tombait parfois sur le Chrome d'un autre banc lancé au même
   moment par une autre session, et ce banc-ci pilotait alors la page de l'autre. */
let cible;
let dbg = 0;
for (let i = 0; i < 50 && !cible; i++) {
  await attend(300);
  try {
    if (!dbg) dbg = Number(readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').trim().split(String.fromCharCode(10))[0].trim()) || 0;
    if (dbg) cible = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t) => t.type === 'page');
  } catch { /* pas encore */ }
}
if (!cible) { console.error('Chrome ne repond pas.'); chrome.kill(); process.exit(2); }
const ws = new WebSocket(cible.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const enCours = new Map(); const erreurs = [];
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

/* ── L'HORLOGE FIGÉE ET LA SESSION ── */
const INSTANT = Date.UTC(2026, 11, 2, 10, 0, 0);
const UID = 'u-banc-factures';
const CLE = 'sb-127-auth-token';
const session = () => {
  const le = new Date(INSTANT - 86_400_000).toISOString();
  return {
    [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(INSTANT / 1000) - 7200,
      user: { id: UID, email: 'direction@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: le } },
    [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le },
    [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le, tete: { user_id: UID, name: 'Direction du banc', role: 'souverain', rubrics: [] } },
  };
};
const ENTETES = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' }, { name: 'Content-Type', value: 'application/json' }];
const rend = (requestId, code, corps) => cdp('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: ENTETES, body: Buffer.from(JSON.stringify(corps)).toString('base64') });
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && enCours.has(m.id)) { enCours.get(m.id)(m); enCours.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  if (request.method === 'OPTIONS') { void rend(requestId, 200, {}); return; }
  if (/\/auth\/v1\/token/.test(request.url)) { void rend(requestId, 200, { ...session()[CLE], access_token: 'faux-renouvele', refresh_token: 'faux-renouvele', expires_at: Math.floor(INSTANT / 1000) + 3600 }); return; }
  if (/\/auth\/v1\/user/.test(request.url)) { void rend(requestId, 200, session()[CLE].user); return; }
  if (/\/rest\/v1\/staff/.test(request.url)) {
    const ligne = { user_id: UID, name: 'Direction du banc', role: 'souverain', rubrics: [] };
    const veut = Object.entries(request.headers ?? {}).find(([k]) => k.toLowerCase() === 'accept')?.[1] ?? '';
    void rend(requestId, 200, /vnd\.pgrst\.object/.test(veut) ? ligne : [ligne]); return;
  }
  if (/\/rest\/v1\/documents/.test(request.url) && /key=eq\.mnd_staff_access/.test(request.url)) {
    const veut = Object.entries(request.headers ?? {}).find(([k]) => k.toLowerCase() === 'accept')?.[1] ?? '';
    const ligne = { data: { [UID]: {} }, updated_at: new Date(INSTANT).toISOString() };
    void rend(requestId, 200, /vnd\.pgrst\.object/.test(veut) ? ligne : [ligne]); return;
  }
  void cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
});
await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await cdp('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Porto-Novo' });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const Vraie = Date; const fige = ${INSTANT};
  class Figee extends Vraie { constructor(...a) { if (a.length === 0) super(fige); else super(...a); } static now() { return fige; } }
  globalThis.Date = Figee;
})();` });
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' }] });

let ko = 0;
const ascii = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`)); };
const plat = (s) => String(s ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const photo = async (nom, l = 1360, h = 900, mobile = false) => {
  if (!captures) return;
  await cdp('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await attend(700);
  const img = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64'));
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
};

/* ── LES PIÈCES INVENTÉES ── */
const M = 'maison';
const AUJ = '2026-12-02';
const SV = (sid, nom, prix, duree) => ({ id: sid, categoryId: '', name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const CL = (cid, nom, phone = '') => ({ id: cid, branchId: M, name: nom, phone, city: '', persona: '', since: '2025-01-10', segments: [] });
const LIGNE = (label, prix, x = {}) => ({ id: `l-${label}-${prix}`, qty: 1, label, unitXof: prix, discountPct: 0, ...x });
const FAC = (fid, numero, date, cid, nom, lignes, x = {}) => ({ id: fid, branchId: M, kind: 'facture', number: numero, status: 'envoyée', date, clientId: cid, clientName: nom, lines: lignes, payments: [], globalDiscountPct: 0, theme: 'Aube', ...x });
const VERS = (vid, xof, method, date, cashbox) => ({ id: vid, amountXof: xof, method, date, ...(cashbox ? { cashbox } : {}) });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-a', 'Awa du banc', '+229 01 00 00 00 01'), CL('cl-b', 'Bintou du banc'), CL('cl-c', 'Chantal du banc'), CL('cl-d', 'Dona du banc')],
  'trone::mnd_catalog_services': [SV('sv-reprise', 'Reprise du banc', 20000, 60), SV('sv-souffle', 'Souffle du banc', 8000, 30)],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [],
  'trone::mnd_coffre': [],
  'trone::mnd_invoices': [
    FAC('inv-a', 'F-2026-0301', '2026-08-14', 'cl-a', 'Awa du banc', [LIGNE('Reprise du banc', 20000)]),
    FAC('inv-b', 'F-2026-0310', '2026-11-28', 'cl-b', 'Bintou du banc', [LIGNE('Reprise du banc', 20000), LIGNE('Souffle du banc', 8000, { discountXof: 3000 })],
      { payments: [VERS('pb1', 10000, 'Espèces', '2026-11-28', 'Caisse du banc')] }),
    FAC('inv-c', 'MND-2026-0188', '2026-11-30', 'cl-c', 'Chantal du banc', [LIGNE('Souffle du banc', 8000)], { status: 'brouillon' }),
    FAC('inv-d', 'F-2026-0320', '2026-12-01', 'cl-d', 'Dona du banc', [LIGNE('Souffle du banc', 12000)],
      { status: 'payée', payments: [VERS('pd1', 12000, 'Espèces', '2026-12-01', 'Caisse du banc')] }),
    /* Une facture d'octobre réglée en novembre : son argent compte dans les trente derniers jours. */
    FAC('inv-o', 'F-2026-0290', '2026-10-20', 'cl-d', 'Dona du banc', [LIGNE('Reprise du banc', 30000)],
      { status: 'payée', payments: [VERS('po1', 30000, 'MTN MoMo', '2026-11-10', 'Caisse du banc')] }),
    { ...FAC('dv-1', 'MND-D-2026-0004', '2026-11-29', 'cl-c', 'Chantal du banc', [LIGNE('Reprise du banc', 20000)]), kind: 'devis', status: 'brouillon' },
    { ...FAC('dv-2', 'MND-D-2026-0003', '2026-11-20', 'cl-b', 'Bintou du banc', [LIGNE('Souffle du banc', 8000)]), kind: 'devis', status: 'envoyée',
      envoye: { le: '2026-11-20T10:00:00.000Z', totalXof: 8000, lines: [LIGNE('Souffle du banc', 8000)], globalDiscountPct: 0 } },
  ],
};
const seme = () => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(${JSON.stringify(DONNEES)})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(2200); };
const tape = (sel, valeur) => evalue(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(valeur))}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(libelle)} && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(600); return ok; };
/** Le bouton d'une ligne, trouvée par le nom de la cliente. */
const cliqueSurLaLigne = async (nom, libelle) => { const ok = await evalue(`(() => { const l = [...document.querySelectorAll('.trv-fac-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)}); const b = l && [...l.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(libelle)}); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
const attendQue = async (expr, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
const ligneDe = async (nom) => plat(await evalue(`([...document.querySelectorAll('.trv-fac-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)})?.textContent) || ''`));
/** Les noms des clientes sous un intertitre de l'accueil. */
const sous = async (titre) => (await evalue(`(() => { const h = [...document.querySelectorAll('.trv-stk-groupe__t h4')].find((x) => x.textContent.trim() === ${JSON.stringify(titre)}); return h ? [...h.closest('.trv-stk-groupe').querySelectorAll('.trv-fac-ligne .trv-stk-nom')].map((x) => x.textContent) : null; })()`)) ?? null;
const titresDesGroupes = () => textes('.trv-stk-groupe__t h4');
const titresDesBlocs = () => textes('.trv-fac-blocs .trv-stk-bloc__t');

/* ── 1. L'ACCUEIL : TROIS CHIFFRES, UNE LIGNE PAR PIÈCE ── */
await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/factures');
await attendQue(`document.querySelectorAll('.trv-ach-tuile').length === 3`);
dit('la page ouvre sur ses factures', (await textes('.trv-ach-bonjour'))[0] === 'Voici vos factures.', (await textes('.trv-ach-bonjour'))[0]);
const tuiles = await textes('.trv-ach-tuile');
dit('trois chiffres : pas soldees 35 000, encaisse en trente jours 52 000 dont 22 000 en especes, deux devis a suivre', tuiles.length === 3
  && tuiles[0] === 'Pas soldées35 000 F2 factures chez 2 clientes' && tuiles[1] === 'Les 30 derniers jours52 000 Fencaissés sur 3 factures, dont 22 000 F en espèces'
  && tuiles[2] === 'Devis à suivre21 sans réponse, 1 à faire par la MaisonVoir', JSON.stringify(tuiles));
dit('les groupes : a regler (la plus ancienne d abord), a finir, reglees ces derniers jours', JSON.stringify(await titresDesGroupes()) === JSON.stringify(['À régler, la plus ancienne d’abord', 'À finir', 'Réglées ces derniers jours'])
  && JSON.stringify([await sous('À régler, la plus ancienne d’abord'), await sous('À finir'), await sous('Réglées ces derniers jours')]) === JSON.stringify([['Awa du banc', 'Bintou du banc'], ['Chantal du banc'], ['Dona du banc']]),
  JSON.stringify([await titresDesGroupes(), await sous('À régler, la plus ancienne d’abord'), await sous('À finir'), await sous('Réglées ces derniers jours')]));
dit('une ligne : la date avec son annee, la cliente, ce qu elle a pris, le montant, l etat en mots, un bouton',
  (await ligneDe('Awa du banc')) === '14 août 2026Awa du bancReprise du banc · F-2026-030120 000 FRien reçu · 20 000 FFaire régler'
  && (await ligneDe('Bintou du banc')).endsWith('25 000 FReste 15 000 FFaire régler') && (await ligneDe('Chantal du banc')).endsWith('Brouillon · pas envoyéeFinir')
  && (await ligneDe('Dona du banc')).endsWith('Réglée · EspècesVoir')
  && (await evalue(`[...document.querySelectorAll('.trv-fac-ligne')].every((l) => l.querySelectorAll('button').length === 1)`)),
  `${await ligneDe('Awa du banc')} | ${await ligneDe('Bintou du banc')} | ${await ligneDe('Chantal du banc')} | ${await ligneDe('Dona du banc')}`);
dit('les reglees plus anciennes se comptent, sans s afficher', (await evalue(`document.body.innerText.includes('Et 1 autre facture réglée en trente jours')`)) === true);
await photo('factures-accueil');

/* ── 2. LA RECHERCHE ── */
await tape('.trv-ach input[type="search"]', 'bintou');
await attend(500);
dit('la recherche trouve une cliente, sans casse', JSON.stringify(await sous('À régler, la plus ancienne d’abord')) === JSON.stringify(['Bintou du banc']), JSON.stringify(await sous('À régler, la plus ancienne d’abord')));
await tape('.trv-ach input[type="search"]', '');
await attend(400);

/* ── 3. UNE FACTURE EN QUATRE BLOCS, ET « ENCAISSER LE RESTE » ── */
dit('« Faire régler » sur la ligne de Bintou', await cliqueSurLaLigne('Bintou du banc', 'Faire régler'));
await attendQue(`document.querySelectorAll('.trv-fac-blocs .trv-stk-bloc').length === 4`);
dit('sa facture s ouvre : son nom, son etat, quatre blocs dans l ordre', (await textes('.trv-stk-fichetete__nom'))[0] === 'Bintou du banc'
  && /Reste 15 000 F/.test((await textes('.trv-stk-fichetete .trv-stk-etat'))[0] ?? '')
  && JSON.stringify(await titresDesBlocs()) === JSON.stringify(['Ce qu’elle a pris', 'Le règlement', 'Elle la reçoit', 'Son compte']), JSON.stringify([await textes('.trv-stk-fichetete__nom'), await titresDesBlocs()]));
dit('ce qu elle a pris : chaque ligne, sa remise en francs, le total', (await textes('.trv-fac-blocs .trv-stk-bloc'))[0].startsWith('Ce qu’elle a prisReprise du banc20 000 FSouffle du bancremise −3 000 F5 000 FTotal25 000 F'),
  (await textes('.trv-fac-blocs .trv-stk-bloc'))[0]);
dit('le papier ne se montre que d un toucher', (await evalue(`document.querySelectorAll('.trv-doc').length`)) === 0 && await clique('Voir le papier', '.trv-ach-lien')
  && (await evalue(`document.querySelectorAll('.trv-doc').length`)) === 1, String(await evalue(`document.querySelectorAll('.trv-doc').length`)));
await clique('Cacher le papier', '.trv-ach-lien');
dit('« Faire régler » ouvre l encaissement : son moyen habituel, la caisse du moyen, le montant du reste',
  (await evalue(`document.querySelector('.trv-fac-encart select')?.value`)) === 'Espèces' && (await textes('.trv-fac-encart button')).includes('Encaisser 15 000 F'),
  JSON.stringify([await evalue(`document.querySelector('.trv-fac-encart select')?.value`), await textes('.trv-fac-encart button')]));
dit('« Marquer payée » a disparu ; un seul « Encaisser le reste »', (await evalue(`document.body.innerText.includes('Marquer payée')`)) === false
  && (await evalue(`[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Encaisser le reste').length`)) === 1);
await photo('factures-une-facture');
dit('« Encaisser 15 000 F »', await clique('Encaisser 15 000 F', '.trv-fac-encart button'));
await attend(900);
const b = ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-b');
dit('le versement est ecrit : le reste, en especes, du jour, dans une caisse ; la piece est payee', b?.status === 'payée' && b?.payments?.length === 2
  && b.payments[1].amountXof === 15000 && b.payments[1].method === 'Espèces' && b.payments[1].date === AUJ && !!b.payments[1].cashbox, JSON.stringify(b?.payments));
dit('la fiche le dit : reglee en deux versements, le message de l encaissement', /Réglée · 2 versements/.test((await textes('.trv-stk-fichetete .trv-stk-etat'))[0] ?? '')
  && (await textes('.trv-pdf-hint'))[0] === 'Encaissé : 15 000 F en Espèces. La facture est soldée.', JSON.stringify([await textes('.trv-stk-fichetete .trv-stk-etat'), await textes('.trv-pdf-hint')]));

/* ── 4. RETOUR : LES CHIFFRES ONT SUIVI, LE MESSAGE NE SUIT PAS ── */
dit('« Revenir aux factures »', await clique('Revenir aux factures', '.trv-ach-lien'));
await attend(500);
const t2 = await textes('.trv-ach-tuile');
dit('les chiffres bougent : 20 000 pas soldes, 67 000 encaisses dont 37 000 en especes', t2[0] === 'Pas soldées20 000 F1 facture chez 1 cliente' && t2[1] === 'Les 30 derniers jours67 000 Fencaissés sur 3 factures, dont 37 000 F en espèces', JSON.stringify(t2));
await cliqueSurLaLigne('Awa du banc', 'Faire régler');
await attend(500);
dit('la facture suivante n herite pas du message de la precedente', (await textes('.trv-pdf-hint')).length === 0, JSON.stringify(await textes('.trv-pdf-hint')));
dit('un seul bouton de lien pour regler (elle a un numero)', (await evalue(`[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Envoyer un lien pour régler').length`)) === 1
  && (await evalue(`document.body.innerText.includes('Un lien de paiement')`)) === false);
dit('son nom ouvre sa fiche', (await evalue(`!!document.querySelector('.trv-stk-fichetete__nom .trv-fac-nom')`)) === true);

/* ── 5. L'ÉDITEUR : NI « PAYÉE » À LA MAIN, ET LA REMISE EN FRANCS ── */
dit('« Corriger » ouvre l editeur', await clique('Corriger', '.trv-ach-lien'));
await attend(700);
const etats = await evalue(`[...document.querySelectorAll('select')].map((s) => [...s.options].map((o) => o.textContent)).find((o) => o.includes('Envoyée'))`);
dit('le menu de l etat : brouillon ou envoyee, plus jamais « Payée »', JSON.stringify(etats) === JSON.stringify(['Brouillon', 'Envoyée']), JSON.stringify(etats));
dit('chaque ligne montre sa remise en francs', (await evalue(`document.querySelectorAll('input[aria-label="Remise en francs sur cette ligne"]').length`)) === 1);
await clique('Annuler');
await attend(500);
await clique('Revenir aux factures', '.trv-ach-lien');
await attend(500);

/* ── 6. LE COFFRE NE PREND PAS DEUX FOIS ── */
await cliqueSurLaLigne('Dona du banc', 'Voir');
await attend(500);
await evalue(`document.querySelector('.trv-fac-plus')?.setAttribute('open', '')`);
await attend(300);
dit('« Mettre au coffre, 12 000 F » sous Plus', await clique('Mettre au coffre, 12 000 F', '.trv-fac-plus .trv-ach-lien'));
await attend(500);
await evalue(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Verser au coffre'); if (b) { b.click(); b.click(); } return !!b; })()`);
await attend(800);
const coffre = (await lu('mnd_coffre')) ?? [];
dit('un double toucher ne depose qu une fois', coffre.length === 1 && coffre[0].amountXof === 12000 && coffre[0].note === 'Facture F-2026-0320', JSON.stringify(coffre));
await evalue(`document.querySelector('.trv-fac-plus')?.setAttribute('open', '')`);
await attend(300);
dit('ensuite, plus rien a mettre au coffre pour cette facture', (await evalue(`[...document.querySelectorAll('.trv-fac-plus .trv-ach-lien')].some((b) => b.textContent.startsWith('Mettre au coffre'))`)) === false
  && (await evalue(`document.body.innerText.includes('L’argent de cette facture est au coffre')`)) === true);
await clique('Revenir aux factures', '.trv-ach-lien');
await attend(500);

/* ── 7. PLUS ── */
await clique('Plus', '.trv-ach-tete .trv-ach-lien');
await attend(600);
dit('« Plus » : les mois d avant, une facture a la main, les outils de la direction', (await textes('.trv-ach-bonjour'))[0] === 'Ce qui sert moins souvent.'
  && (await evalue(`document.body.innerText.includes('Une facture à la main') && document.body.innerText.includes('Conformité au rituel') && document.body.innerText.includes('Rassembler les pièces d’un rituel')`)) === true,
  (await textes('.trv-ach-bonjour'))[0]);
const mois = await evalue(`[...(document.querySelector('select[aria-label="Le mois"]')?.options ?? [])].map((o) => o.textContent)`);
dit('les mois d avant, du plus recent au plus ancien', JSON.stringify(mois) === JSON.stringify(['Décembre 2026 · 1 facture', 'Novembre 2026 · 2 factures', 'Octobre 2026 · 1 facture', 'Août 2026 · 1 facture']), JSON.stringify(mois));
await photo('factures-plus');
await clique('Revenir aux factures', '.trv-ach-lien');
await attend(500);

/* ── 8. LES DEVIS ── */
await clique('Devis', '.trv-tab');
await attend(700);
const td = await textes('.trv-ach-tuile');
dit('les devis : trois chiffres, a finir, sans reponse, a planifier', (await textes('.trv-ach-bonjour'))[0] === 'Voici vos devis.'
  && td[0] === 'À finir11 devis à relire et envoyer' && td[1] === 'Sans réponse1la relance se propose après trois jours' && td[2] === 'À planifier0Rien à poser.', JSON.stringify(td));
dit('les groupes des devis : a faire par la Maison, on attend sa reponse', JSON.stringify([await sous('À faire par la Maison'), await sous('On attend sa réponse')]) === JSON.stringify([['Chantal du banc'], ['Bintou du banc']])
  && (await ligneDe('Bintou du banc')).includes('Envoyé · sans réponse depuis le 20 nov. 2026') && (await ligneDe('Bintou du banc')).endsWith('Relancer'), `${await ligneDe('Bintou du banc')}`);
await photo('factures-devis');
await cliqueSurLaLigne('Chantal du banc', 'Finir');
await attend(700);
dit('un devis s ouvre avec son papier, ou il en est, la suite', (await evalue(`document.querySelectorAll('.trv-doc').length`)) === 1
  && JSON.stringify(await titresDesBlocs()) === JSON.stringify(['Où il en est', 'La suite']) && (await textes('.trv-fac-blocs button')).includes('Envoyer à Chantal'),
  JSON.stringify([await titresDesBlocs(), await textes('.trv-fac-blocs button')]));
await clique('Revenir aux devis', '.trv-ach-lien');
await attend(500);

/* ── 9. UNE ADRESSE OUVRE SA PIÈCE ── */
await ouvre('#/factures?id=inv-d');
await attend(600);
dit('/factures?id= ouvre la piece', (await textes('.trv-stk-fichetete__nom'))[0] === 'Dona du banc' && /Réglée · Espèces/.test((await textes('.trv-stk-fichetete .trv-stk-etat'))[0] ?? ''),
  JSON.stringify([await textes('.trv-stk-fichetete__nom'), await textes('.trv-stk-fichetete .trv-stk-etat')]));
await clique('Revenir aux factures', '.trv-ach-lien');
await attend(500);

/* ── 10. AU TÉLÉPHONE ── */
const deborde = async () => evalue(`(() => { const z = document.querySelector('.trv-ach'); return z ? [...z.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length : -1; })()`);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(800);
dit('au telephone, rien ne deborde dans l accueil', (await deborde()) === 0, String(await deborde()));
await cliqueSurLaLigne('Awa du banc', 'Faire régler');
await attend(700);
dit('au telephone, le reglement vient en premier quand elle doit encore, et rien ne deborde', (await deborde()) === 0
  && (await evalue(`(() => { const r = document.querySelector('.trv-fac-reglement'); const p = [...document.querySelectorAll('.trv-fac-blocs .trv-stk-bloc')][0]; return !!r && r.getBoundingClientRect().top < p.getBoundingClientRect().top; })()`)) === true, String(await deborde()));
await photo('factures-telephone', 390, 844, true);
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nFactures et devis tiennent : trois chiffres, une ligne par piece, quatre blocs, un seul encaissement, Plus, les devis.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
