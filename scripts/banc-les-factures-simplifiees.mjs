/* LE BANC DE LA FACTURATION (3 décembre 2026, recalé ; né « Factures et devis simplifiés ») — `node scripts/banc-les-factures-simplifiees.mjs [dossier des captures]`.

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
    /* Un paiement signalé (F05) : elle dit avoir envoyé 5 000 F par MTN le 30 novembre. */
    FAC('inv-b', 'F-2026-0310', '2026-11-28', 'cl-b', 'Bintou du banc', [LIGNE('Reprise du banc', 20000), LIGNE('Souffle du banc', 8000, { discountXof: 3000 })],
      { payments: [VERS('pb1', 10000, 'Espèces', '2026-11-28', 'Caisse du banc')],
        signales: [{ id: 'sg1', date: '2026-11-30', amountXof: 5000, method: 'MTN MoMo', reference: 'MP261130.1', signaleLe: '2026-11-30T09:00:00.000Z', signalePar: 'elle' }] }),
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

/* ── LES AIDES DE LA FACTURATION (3 décembre 2026) ── */
const cliqueOnglet = async (nom) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-tab')].find((x) => x.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(nom)})); if (b) b.click(); return !!b; })()`); await attend(700); return ok; };
/** La première ligne dont le texte contient ce morceau. */
const ligneQui = async (morceau) => plat(await evalue(`([...document.querySelectorAll('.trv-fac-ligne')].find((x) => x.textContent.includes(${JSON.stringify(morceau)}))?.textContent) || ''`));
const cliqueSurLaLigneQui = async (morceau, libelle) => { const ok = await evalue(`(() => { const l = [...document.querySelectorAll('.trv-fac-ligne')].find((x) => x.textContent.includes(${JSON.stringify(morceau)})); const b = l && [...l.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(libelle)}); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
const choisit = (sel, valeur) => evalue(`(() => { const s = document.querySelector(${JSON.stringify(sel)}); if (!s) return false; s.value = ${JSON.stringify(valeur)}; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const panneauOuvert = () => evalue(`!!document.querySelector('.trv-facn--ouvert .trv-facn__panneau')`);
const listeVisible = () => evalue(`(() => { const l = document.querySelector('.trv-facn__liste'); return !!l && getComputedStyle(l).display !== 'none'; })()`);
const ongletActif = async () => plat(await evalue(`document.querySelector('.trv-tab.is-active')?.textContent || ''`));
const trio = () => textes('.trv-facn-indic');
const nomDuPanneau = async () => (await textes('.trv-facn__panneau .trv-stk-fichetete__nom'))[0] ?? '';
const etatDuPanneau = async () => (await textes('.trv-facn__panneau .trv-stk-fichetete .trv-stk-etat'))[0] ?? '';

/* ── 1. À TRAITER : TROIS CHIFFRES, QUATRE ONGLETS, UNE LIGNE PAR CHOSE ── */
await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/factures');
await attendQue(`document.querySelectorAll('.trv-facn-indic').length === 3`);
dit('la page s appelle Facturation et ouvre sur A traiter, quatre onglets', (await textes('.tr-page-head h2'))[0] === 'Facturation.' && (await ongletActif()) === 'À traiter 4'
  && JSON.stringify(await textes('.trv-tab')) === JSON.stringify(['À traiter 4', 'Devis', 'Factures', 'Paiements 1']), JSON.stringify([await textes('.tr-page-head h2'), await textes('.trv-tab')]));
const t1 = await trio();
dit('trois chiffres de decembre : facture 12 000 a l emission, encaisse 12 000, reste 35 000 dont 20 000 en retard', t1.length === 3
  && t1[0] === 'Facturé sur la période12 000 F1 facture émise, à la date d’émission' && t1[1] === 'Encaissé sur la période12 000 F1 versement, au jour de chacun'
  && t1[2] === 'Reste dû en fin de période35 000 Fdont 20 000 F en retard', JSON.stringify(t1));
dit('a traiter : en retard puis aujourd hui, classes par echeance', JSON.stringify(await titresDesGroupes()) === JSON.stringify(['En retard', 'Aujourd’hui'])
  && JSON.stringify([await sous('En retard'), await sous('Aujourd’hui')]) === JSON.stringify([['Awa du banc', 'Bintou du banc', 'Chantal du banc'], ['Bintou du banc']]),
  JSON.stringify([await titresDesGroupes(), await sous('En retard'), await sous('Aujourd’hui')]));
dit('une ligne a traiter : l echeance en mots, la cliente, ce qui attend, le montant, l etat, un verbe',
  /^en retard de 96 jAwa du bancFacture échue · F-2026-0301 du 14 août 2026 · reste 20 000 F20 000 FRien reçu · 20 000 FOuvrir la facture$/.test(await ligneDe('Awa du banc'))
  && (await ligneQui('Relance due')).endsWith('Relancer') && (await ligneQui('Devis à finir')).endsWith('Finir le devis')
  && (await ligneQui('Paiement à vérifier')) === 'aujourd’huiBintou du bancPaiement à vérifier · 5 000 F par MTN MoMo, réf. MP261130.1 · F-2026-031025 000 FÀ vérifier · 5 000 FVérifier le versement'
  && (await evalue(`[...document.querySelectorAll('.trv-fac-ligne')].every((l) => l.querySelectorAll('button').length === 1)`)),
  `${await ligneDe('Awa du banc')} | ${await ligneQui('Paiement à vérifier')}`);
dit('« Créer » propose un devis et une facture hors caisse', await clique('+ Créer') && JSON.stringify(await textes('.trv-facn-creer__liste button')) === JSON.stringify(['Nouveau devis', 'Facture hors caisse']), JSON.stringify(await textes('.trv-facn-creer__liste button')));
await clique('+ Créer');
await photo('facturation-a-traiter');

/* ── 2. LE PANNEAU : UN PAIEMENT A VERIFIER, CONFIRME ── */
dit('« Vérifier le versement » ouvre la facture dans son panneau, la liste reste, l onglet aussi', await cliqueSurLaLigneQui('Paiement à vérifier', 'Vérifier le versement')
  && await attendQue(`!!document.querySelector('.trv-facn--ouvert .trv-facn__panneau')`) && (await nomDuPanneau()) === 'Bintou du banc' && (await listeVisible()) === true && (await ongletActif()) === 'À traiter 4',
  JSON.stringify([await panneauOuvert(), await nomDuPanneau(), await listeVisible(), await ongletActif()]));
const recap = plat((await textes('.trv-facn__panneau .trv-fac-recap'))[0] ?? '');
dit('le recapitulatif : total, acompte confirme, signale, reste a regler, l echeance', recap.startsWith('Total facturé25 000 FAcompte confirmé par Espèces · le 28 nov. 202610 000 FSignalé par MTN MoMo, à vérifier5 000 FReste à régler15 000 FÉchéanceà régler avant le 12 déc. 2026 · quatorze jours après l’émission'), recap);
dit('le signale se lit dans Le reglement, avec ses deux gestes', (await textes('.trv-facn__panneau .trv-fac-signale'))[0]?.startsWith('5 000 F par MTN MoMo, signalé le 30 nov. 2026 par elleRéférence MP261130.1 · compté au 30 nov. 2026 s’il est confirméÀ vérifierConfirmer le versementRien reçu') === true,
  (await textes('.trv-facn__panneau .trv-fac-signale'))[0]);
await photo('facturation-panneau-a-verifier');
dit('« Confirmer le versement »', await clique('Confirmer le versement', '.trv-facn__panneau button'));
await attend(800);
let b = ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-b');
dit('le versement est ecrit AU JOUR DE L ARGENT, sa reference en note ; le signale porte sa confirmation ; la piece garde son reste',
  b?.payments?.length === 2 && b.payments[1].amountXof === 5000 && b.payments[1].date === '2026-11-30' && b.payments[1].method === 'MTN MoMo' && b.payments[1].note === 'Référence MP261130.1'
  && !!b.signales?.[0]?.confirme?.versementId && b.status === 'envoyée', JSON.stringify([b?.payments, b?.signales, b?.status]));
dit('la fiche le dit : reste 10 000, le message de la confirmation', (await etatDuPanneau()) === 'Reste 10 000 F' && /^Confirmé : 5 000 F par MTN MoMo, compté au 30 nov\. 2026/.test((await textes('.trv-facn__panneau .trv-pdf-hint'))[0] ?? ''),
  JSON.stringify([await etatDuPanneau(), await textes('.trv-facn__panneau .trv-pdf-hint')]));
dit('la ligne a verifier a quitte A traiter, l onglet compte trois', (await ligneQui('Paiement à vérifier')) === '' && (await ongletActif()) === 'À traiter 3', await ongletActif());

/* ── 3. ENCAISSER UNE PARTIE, PUIS LE RESTE : PAR LA VENTE DE LA CAISSE (Portes, V4, 10 décembre 2026) ──
   « Encaisser le reste » n'ouvre plus un encart ici : il ouvre LA vente de la
   Caisse sur la pièce (/caisse?facture=), qui accepte une partie ou tout, écrit
   le versement sur la MÊME pièce, et « Retour à la facture » ramène ici. */
const touche = async (nom) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-paiement__tuiles .trv-pay')].find((x) => x.querySelector('.n')?.textContent === ${JSON.stringify(nom)}); if (b) b.click(); return !!b; })()`); await attend(400); return ok; };
const boutonDuPied = () => evalue(`[...document.querySelectorAll('.trv-ticket__pied button')].map((b) => b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim())[0] ?? ''`);
dit('« Encaisser le reste » ouvre la vente de la Caisse, verrouillee sur la facture, 10 000 F a payer', await clique('Encaisser le reste', '.trv-facn__panneau button')
  && (await attendQue(`!!document.querySelector('[data-caisse="reste-de-la-piece"][data-piece="inv-b"]')`)) && /10 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''),
  JSON.stringify([await evalue('location.hash'), await textes('.trv-stk-fichetete__n')]));
await touche('Espèces');
await tape('#caisse-donne', '4000');
await attend(300);
dit('elle ne donne que 4 000 F : sa part en especes, puis « Encaisser 4 000 F · il restera 6 000 F »', await clique('Encaisser ses 4 000 F en espèces, le reste par un autre moyen')
  && (await attendQue(`[...document.querySelectorAll('[data-caisse="paiement-en-partie"] button')].some((b) => b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim() === 'Encaisser 4 000 F · il restera 6 000 F')`, 3000)),
  JSON.stringify(await textes('[data-caisse="paiement-en-partie"] button')));
await photo('facturation-encaisser-une-partie');
await evalue(`document.querySelector('[data-caisse="paiement-en-partie"] button')?.click()`);
await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 9000);
await attend(500);
b = ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-b');
dit('une partie : un versement de 4 000 du jour, en especes, dans une caisse, sur la MEME piece, qui garde son reste', b?.payments?.length === 3 && b.payments[2].amountXof === 4000 && b.payments[2].method === 'Espèces' && b.payments[2].date === AUJ && !!b.payments[2].cashbox && b.status === 'envoyée'
  && ((await lu('mnd_invoices')) ?? []).filter((i) => i.clientId === 'cl-b' && i.kind === 'facture').length === 1,
  JSON.stringify([b?.payments?.[2], b?.status]));
dit('« Retour a la facture » ramene a la facture : reste 6 000', (await clique('Retour à la facture', '.trv-reussite__boutons button') || await clique('Terminer sans rendez-vous', '.trv-prochain__lien') || true) && (await attendQue(`location.hash.startsWith('#/factures') && !!document.querySelector('.trv-facn__panneau')`, 12000))
  && (await attendQue(`(document.querySelector('.trv-facn__panneau .trv-stk-fichetete .trv-stk-etat')?.textContent || '').replace(/[\\u00a0\\u202f]/g, ' ') === 'Reste 6 000 F'`, 12000)), JSON.stringify([await evalue('location.hash'), await etatDuPanneau()]));
dit('« Encaisser 6 000 F », tout le reste, dans la vente : la piece est payee', await clique('Encaisser le reste', '.trv-facn__panneau button')
  && (await attendQue(`!!document.querySelector('[data-caisse="reste-de-la-piece"][data-piece="inv-b"]')`)) && await touche('Espèces') && /^Encaisser 6 000 F$/.test(await boutonDuPied())
  && await evalue(`(() => { const b = [...document.querySelectorAll('.trv-ticket__pied button')].find((x) => /^Encaisser 6 000 F$/.test(x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim()) && !x.disabled); if (b) b.click(); return !!b; })()`)
  && (await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 9000))
  && ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-b')?.status === 'payée',
  JSON.stringify([await boutonDuPied(), ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-b')?.status]));
dit('« Retour a la facture » : la fiche dit Reglee', (await clique('Retour à la facture', '.trv-reussite__boutons button') || await clique('Terminer sans rendez-vous', '.trv-prochain__lien') || true) && (await attendQue(`document.querySelector('.trv-facn__panneau .trv-stk-fichetete .trv-stk-etat')?.textContent.includes('Réglée')`, 5000)), await etatDuPanneau());
dit('l historique dit tout, du plus ancien au plus recent', JSON.stringify(await textes('.trv-facn__panneau .trv-fac-histo > div')).includes('5 000 F par MTN MoMo signalé par elle, référence MP261130.1 : à vérifier.')
  && (await evalue(`[...document.querySelectorAll('.trv-facn__panneau .trv-fac-histo > div')].map((d) => d.textContent).join('|').includes('confirmé')`)) === true, JSON.stringify(await textes('.trv-facn__panneau .trv-fac-histo > div')));

/* ── 4. FERMER : LA LISTE EST RESTEE, LES CHIFFRES ONT SUIVI ── */
dit('« Fermer » rend la liste telle quelle, sans panneau, meme onglet', await clique('Fermer', '.trv-facn__panneau .trv-ach-lien') && (await panneauOuvert()) === false && (await ongletActif()) === 'À traiter 3', await ongletActif());
const t2 = await trio();
dit('les chiffres bougent : encaisse 22 000 sur 3 versements, reste 20 000 dont 20 000 en retard', t2[1] === 'Encaissé sur la période22 000 F3 versements, au jour de chacun' && t2[2] === 'Reste dû en fin de période20 000 Fdont 20 000 F en retard', JSON.stringify(t2));
await cliqueSurLaLigne('Awa du banc', 'Ouvrir la facture');
await attend(500);
dit('la facture suivante n herite pas du message de la precedente ; un seul lien pour regler', (await textes('.trv-facn__panneau .trv-pdf-hint')).length === 0
  && (await evalue(`[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Envoyer un lien pour régler').length`)) === 1, JSON.stringify(await textes('.trv-facn__panneau .trv-pdf-hint')));
dit('« Elle dit avoir payé » note un signale, a verifier ; le reste ne bouge pas', await clique('Elle dit avoir payé', '.trv-facn__panneau .trv-ach-lien') && await tape('.trv-facn__panneau input[aria-label="Montant signalé"]', '20000')
  && await clique('Noter, à vérifier', '.trv-facn__panneau button') && (await etatDuPanneau()) === 'À vérifier · 20 000 F'
  && ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-a')?.signales?.length === 1 && ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-a')?.payments?.length === 0,
  JSON.stringify([await etatDuPanneau(), ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-a')?.signales]));
dit('« Rien reçu » refuse le signale ; la facture garde son reste', await evalue(`(() => { const b = [...document.querySelectorAll('.trv-facn__panneau button')].find((x) => x.textContent.trim() === 'Rien reçu'); if (b) b.click(); return !!b; })()`)
  && await attendQue(`!!document.querySelector('.mnd-dem[role="alertdialog"]')`, 3000) && await evalue(`(() => { const b = [...document.querySelectorAll('.mnd-dem button')].find((x) => x.textContent.trim() === 'Rien reçu'); if (b) b.click(); return !!b; })()`)
  && await attendQue(`(document.querySelector('.trv-facn__panneau .trv-stk-fichetete .trv-stk-etat')?.textContent || '').startsWith('Rien reçu')`, 4000)
  && !!((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-a')?.signales?.[0]?.refuse, JSON.stringify([await etatDuPanneau(), ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'inv-a')?.signales]));
await clique('Fermer', '.trv-facn__panneau .trv-ach-lien');
await attend(400);

/* ── 5. FACTURES : LES GROUPES, LES FILTRES, UN CHIFFRE TOUCHE ── */
await cliqueOnglet('Factures');
dit('Factures : a regler, a finir, reglees ces derniers jours', JSON.stringify(await titresDesGroupes()) === JSON.stringify(['À régler, la plus ancienne d’abord', 'À finir', 'Réglées ces derniers jours'])
  && JSON.stringify([await sous('À régler, la plus ancienne d’abord'), await sous('À finir'), await sous('Réglées ces derniers jours')]) === JSON.stringify([['Awa du banc'], ['Chantal du banc'], ['Bintou du banc', 'Dona du banc']]),
  JSON.stringify([await titresDesGroupes(), await sous('À régler, la plus ancienne d’abord'), await sous('Réglées ces derniers jours')]));
await choisit('select[aria-label="Le statut"]', 'reglees');
await attend(500);
dit('le filtre du statut : reglees seules', JSON.stringify(await titresDesGroupes()) === JSON.stringify(['À régler, la plus ancienne d’abord', 'Réglées']) && JSON.stringify(await sous('Réglées')) === JSON.stringify(['Bintou du banc', 'Dona du banc', 'Dona du banc']), JSON.stringify([await titresDesGroupes(), await sous('Réglées')]));
await choisit('select[aria-label="Le statut"]', 'tous');
await attend(400);
await tape('.trv-facn-filtres input[type="search"]', 'awa');
await attend(500);
dit('la recherche trouve une cliente, sans casse', JSON.stringify(await sous('À régler, la plus ancienne d’abord')) === JSON.stringify(['Awa du banc']) && (await ongletActif()) === 'Factures', JSON.stringify(await sous('À régler, la plus ancienne d’abord')));
await tape('.trv-facn-filtres input[type="search"]', '');
await attend(400);
dit('« Facturé sur la période » touche : les factures emises en decembre', await evalue(`(() => { const b = [...document.querySelectorAll('.trv-facn-indic')][0]; b.click(); return true; })()`) && await attendQue(`[...document.querySelectorAll('.trv-stk-groupe__t h4')].some((h) => h.textContent.includes('Émises sur la période'))`)
  && JSON.stringify(await sous('Émises sur la période, la plus récente d’abord')) === JSON.stringify(['Dona du banc']) && (await evalue(`document.querySelector('.trv-facn-indic[aria-pressed="true"]')?.textContent.startsWith('Facturé')`)) === true,
  JSON.stringify([await titresDesGroupes(), await sous('Émises sur la période, la plus récente d’abord')]));
await evalue(`[...document.querySelectorAll('.trv-facn-indic')][0].click(); true`);
await attend(500);
dit('touche de nouveau, le chiffre rend la liste', (await evalue(`!document.querySelector('.trv-facn-indic[aria-pressed="true"]')`)) === true && (await titresDesGroupes())[0] === 'À régler, la plus ancienne d’abord');
await photo('facturation-factures');

/* ── 6. PAIEMENTS : CHAQUE VERSEMENT, LA PERIODE, LE MOYEN ── */
await cliqueOnglet('Paiements');
dit('Paiements de decembre : trois versements confirmes, 22 000 F, et le signale refuse du jour', (await textes('.trv-ach > .trv-stk-sous'))[0] === 'Décembre 2026 : 3 versements confirmés, 22 000 F, comptés au jour où l’argent est entré.'
  && (await evalue(`document.querySelectorAll('.trv-fac-ligne').length`)) === 4 && (await ligneQui('Refusé')).endsWith('20 000 FRefuséVoir la pièce'), JSON.stringify([await textes('.trv-ach > .trv-stk-sous'), await ligneQui('Refusé')]));
await choisit('select[aria-label="La période"]', '2026-11');
await attend(600);
dit('novembre : le versement confirme ce matin compte au 30 novembre, avec sa reference', (await textes('.trv-ach > .trv-stk-sous'))[0] === 'Novembre 2026 : 3 versements confirmés, 45 000 F, comptés au jour où l’argent est entré.'
  && (await ligneQui('réf. MP261130.1')).startsWith('30 nov. 2026Bintou du bancMTN MoMo · réf. MP261130.1 · MTN MoMoPay · facture F-2026-0310') && (await ligneQui('réf. MP261130.1')).endsWith('5 000 FConfirméVoir la pièce'),
  JSON.stringify([await textes('.trv-ach > .trv-stk-sous'), await ligneQui('réf. MP261130.1')]));
await choisit('select[aria-label="Le moyen de paiement"]', 'MTN MoMo');
await attend(500);
dit('le filtre du moyen : MTN seul, deux lignes', (await evalue(`document.querySelectorAll('.trv-fac-ligne').length`)) === 2, String(await evalue(`document.querySelectorAll('.trv-fac-ligne').length`)));
const t3 = await trio();
dit('les trois chiffres suivent la periode : novembre, facture 25 000, encaisse 45 000, reste au 30', t3[0] === 'Facturé sur la période25 000 F1 facture émise, à la date d’émission' && t3[1] === 'Encaissé sur la période45 000 F3 versements, au jour de chacun'
  && t3[2].startsWith('Reste dû en fin de période30 000 F'), JSON.stringify(t3));
await choisit('select[aria-label="Le moyen de paiement"]', 'tous');
await choisit('select[aria-label="La période"]', '2026-12');
await attend(500);
await photo('facturation-paiements');

/* ── 7. LES DEVIS : LE PROJET, LA FICHE DANS SON PANNEAU ── */
await cliqueOnglet('Devis');
dit('les devis : trois chiffres, leurs groupes', JSON.stringify([await sous('À faire par la Maison'), await sous('On attend sa réponse')]) === JSON.stringify([['Chantal du banc'], ['Bintou du banc']])
  && (await ligneDe('Bintou du banc')).includes('Envoyé · sans réponse depuis le 20 nov. 2026') && (await ligneDe('Bintou du banc')).endsWith('Relancer'), `${await ligneDe('Bintou du banc')}`);
await cliqueSurLaLigne('Chantal du banc', 'Finir');
await attend(700);
dit('un devis s ouvre dans son panneau : ou il en est, la suite, l historique, son papier', (await panneauOuvert()) === true && JSON.stringify(await titresDesBlocs()) === JSON.stringify(['Où il en est', 'La suite', 'Historique'])
  && (await textes('.trv-fac-blocs button')).includes('Envoyer à Chantal') && (await evalue(`document.querySelectorAll('.trv-facn__panneau .trv-doc').length`)) === 1 && (await evalue(`document.body.innerText.includes('Convertir en facture')`)) === false,
  JSON.stringify([await titresDesBlocs(), await textes('.trv-fac-blocs button')]));
await evalue(`document.querySelector('.trv-facn__panneau .trv-fac-plus')?.setAttribute('open', '')`);
await attend(300);
dit('« Modifier le devis » ouvre l editeur, avec le projet en trois phrases', await clique('Modifier le devis', '.trv-fac-plus .trv-ach-lien') && await attendQue(`document.querySelectorAll('textarea').length >= 4`)
  && (await evalue(`[...document.querySelectorAll('textarea')].filter((t) => /tempes|collées|volume/.test(t.placeholder)).length`)) === 3, String(await evalue(`document.querySelectorAll('textarea').length`)));
await evalue(`(() => { const t = [...document.querySelectorAll('textarea')].find((x) => x.placeholder.startsWith('Les tempes')); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'Les tempes du banc.'); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
await attend(300);
dit('le projet s ecrit sur le papier a mesure', (await evalue(`document.querySelector('.trv-doc__projet')?.textContent`)) === 'Votre projetLa zone concernée : Les tempes du banc.', String(await evalue(`document.querySelector('.trv-doc__projet')?.textContent`)));
await clique('Enregistrer les modifications');
await attend(800);
dit('enregistre : le projet se lit sur la fiche du devis, et la piece le porte', (await textes('.trv-facn__panneau .trv-fac-projet'))[0] === 'Le projetLa zone concernée : Les tempes du banc.'
  && ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'dv-1')?.projet?.zone === 'Les tempes du banc.', JSON.stringify([await textes('.trv-facn__panneau .trv-fac-projet'), ((await lu('mnd_invoices')) ?? []).find((i) => i.id === 'dv-1')?.projet]));
await photo('facturation-devis');
await clique('Fermer', '.trv-facn__panneau .trv-ach-lien');
await attend(400);

/* ── 8. PLUS, ET UNE ADRESSE QUI OUVRE SA PIECE ── */
/* « Plus » vit dans l'en-tête de la page depuis le 25 décembre 2026 (la période, « Créer » et « Plus » à côté du titre). */
await clique('Plus', '.tr-page-head__actions .trv-ach-lien');
await attend(600);
dit('« Plus » : les mois d avant, la facture hors caisse, les outils de la direction', (await textes('.trv-ach-bonjour'))[0] === 'Ce qui sert moins souvent.'
  && (await evalue(`document.body.innerText.includes('Facture hors caisse') && document.body.innerText.includes('Conformité au rituel') && document.body.innerText.includes('Rassembler les pièces d’un rituel') && !document.body.innerText.includes('Une facture à la main')`)) === true,
  (await textes('.trv-ach-bonjour'))[0]);
await clique('Revenir à la Facturation', '.trv-ach-lien');
await attend(500);
await ouvre('#/factures?id=inv-d');
await attend(600);
dit('/factures?id= ouvre la piece dans son panneau ; venue des devis, elle amene son onglet Factures', (await nomDuPanneau()) === 'Dona du banc' && /Réglée · Espèces/.test(await etatDuPanneau()) && (await ongletActif()) === 'Factures',
  JSON.stringify([await nomDuPanneau(), await etatDuPanneau(), await ongletActif()]));
await clique('Fermer', '.trv-facn__panneau .trv-ach-lien');
await attend(500);
await cliqueOnglet('À traiter');
await attendQue(`!document.querySelector('.trv-facn--ouvert')`, 3000);

/* ── 9. AU TÉLÉPHONE ── */
const deborde = async () => evalue(`(() => { const z = document.querySelector('.trv-facn'); return z ? [...z.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length : -1; })()`);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(800);
dit('au telephone, rien ne deborde dans A traiter', (await deborde()) === 0, String(await deborde()));
await photo('facturation-telephone-liste', 390, 844, true);
/* Le plus étroit des téléphones de la Maison (360 px) : rien ne déborde non plus. */
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
await attend(500);
dit('a 360 px, rien ne deborde dans A traiter', (await deborde()) === 0, String(await deborde()));
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(300);
await cliqueSurLaLigne('Awa du banc', 'Ouvrir la facture');
await attend(700);
dit('au telephone, la piece prend l ecran : la liste se cache, rien ne deborde', (await panneauOuvert()) === true && (await listeVisible()) === false && (await deborde()) === 0, JSON.stringify([await listeVisible(), await deborde()]));
await photo('facturation-telephone', 390, 844, true);
dit('« Fermer » au telephone rend la liste', await clique('Fermer', '.trv-facn__panneau .trv-ach-lien') && (await listeVisible()) === true && (await panneauOuvert()) === false);
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLa Facturation tient : A traiter, trois chiffres, le panneau, le paiement a verifier, une partie du reste, Paiements, le projet du devis, le telephone.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
