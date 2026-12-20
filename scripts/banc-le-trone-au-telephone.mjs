/* LE BANC DU TRÔNE AU TÉLÉPHONE — `node scripts/banc-le-trone-au-telephone.mjs [dossier des captures] [largeur]`.

   20 décembre 2026, « Make RDV, POS et encaisser completely phone responsive.
   I need to see all pages dans la totalité » (Yéman) : sur son téléphone, le
   bas de la vente se cachait sous la barre « Net à payer », la barre du
   rendez-vous prenait un tiers de l'écran, le rond « + » couvrait la barre du
   bas. Ce banc ouvre le VRAI Trône (serveur injoignable, journée inventée) dans
   un Chrome sans tête, à la largeur d'un téléphone (390 px, ou celle donnée),
   et vérifie que TOUT se lit :
     - Calendrier (jour, semaine, mois) : rien ne sort de l'écran ; au bout du
       défilement, le rond « + » ne couvre pas le dernier « Encaisser » ;
     - le rendez-vous (la modale) : sa barre collante laisse au moins 500 px à
       lire, le corps ne défile pas de côté ;
     - la Caisse : la journée, la vente d'une ligne (Encaisser), le catalogue,
       une vente sans rendez-vous : au bout du défilement, le dernier bloc se
       lit entièrement au-dessus de la barre du pouce ;
     - Encaissements : les segments se replient, aucun bouton hors de l'écran.
   `captures` (facultatif) : chaque écran en tranches <dossier>/<nom>-<n>.png.
   `BANC_CONSTRUIT` : un Trône déjà construit (index.html ou trone.html). */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, statSync, renameSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const racine = path.resolve(import.meta.dirname, '..');
const captures = process.argv[2] || '';
const LARGEUR = Number(process.argv[3] || 390);
const HAUTEUR = 844;
if (captures) mkdirSync(captures, { recursive: true });
const dejaConstruit = process.env.BANC_CONSTRUIT || '';
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-tel-'));
if (!dejaConstruit || !(existsSync(path.join(construit, 'index.html')) || existsSync(path.join(construit, 'trone.html')))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-tel-sans-fichier-${process.pid}.mjs`);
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
const page = existsSync(path.join(construit, 'index.html')) ? 'index.html' : 'trone.html';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const serveur = createServer((req, res) => {
  let f = path.join(construit, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, page);
  if (!f.startsWith(path.resolve(construit)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
const origine = `http://127.0.0.1:${serveur.address().port}`;
const profil = mkdtempSync(path.join(tmpdir(), 'banc-tel-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
  `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible; let dbg = 0;
for (let i = 0; i < 60 && !cible; i++) {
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

/* ── L'HORLOGE FIGÉE ET LA SESSION (comme banc-la-caisse-simplifiee) ── */
const INSTANT = Date.UTC(2026, 11, 1, 10, 0, 0);
const UID = 'u-banc-telephone';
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
await cdp('Emulation.setDeviceMetricsOverride', { width: LARGEUR, height: HAUTEUR, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
await cdp('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Porto-Novo' });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const Vraie = Date; const fige = ${INSTANT};
  class Figee extends Vraie { constructor(...a) { if (a.length === 0) super(fige); else super(...a); } static now() { return fige; } }
  globalThis.Date = Figee;
})();` });
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' }] });

/* ── LA JOURNÉE INVENTÉE ── */
const M = 'maison';
const AUJ = '2026-12-01';
const SV = (sid, nom, prix, duree, cat = 'cat-soins') => ({ id: sid, categoryId: cat, name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const CL = (cid, nom, tel = '') => ({ id: cid, branchId: M, name: nom, phone: tel, city: 'Cotonou', persona: '', since: '2025-01-10', segments: [] });
const RDV = (rid, cid, heure, statut, sids, prix, x = {}) => ({ id: rid, branchId: M, clientId: cid, serviceIds: sids, date: AUJ, time: heure, status: statut, master: 'Expert', priceXof: prix, ...x });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }, { id: 'st-b', branchId: M, name: 'Team', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-a', 'Awa Du Banc Longnom', '+22990000001'), CL('cl-b', 'Bintou du banc', '+22990000002'), CL('cl-c', 'Chantal du banc'), CL('cl-d', 'Dona du banc', '+22990000004'), CL('cl-e', 'Estelle du banc')],
  'trone::mnd_catalog_categories': [{ id: 'cat-soins', name: 'Soins du cuir chevelu', order: 1 }, { id: 'cat-reprise', name: 'Reprise des racines', order: 2 }],
  'trone::mnd_catalog_services': [SV('sv-reprise', 'Reprise des racines du banc, cheveux mi-longs', 25000, 60, 'cat-reprise'), SV('sv-souffle', 'Le Souffle du banc', 8000, 30), SV('sv-soin', 'Soin profond du banc', 15000, 45), SV('sv-coiff', 'Coiffure du banc', 12000, 40)],
  'trone::mnd_catalog_products': [{ id: 'pr-brume', categoryId: 'home-rituals', name: 'Brume du banc', priceXof: 6000, stock: 5, order: 1 }, { id: 'pr-huile', categoryId: 'home-rituals', name: 'Huile du banc', priceXof: 9000, stock: 3, order: 2 }],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo', 'Virement bancaire', 'Carte'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }, { id: 'cb-momo', branchId: M, name: 'Téléphone MoMo', sub: 'Compte marchand', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [
    RDV('ra', 'cl-a', '08:30', 'honoré', ['sv-reprise', 'sv-souffle'], 33000),
    RDV('rb', 'cl-b', '09:00', 'confirmé', ['sv-souffle', 'sv-soin', 'sv-coiff'], 35000, { note: 'Elle arrive avec sa fille, prévoir deux fauteuils' }),
    RDV('rc', 'cl-c', '15:00', 'confirmé', ['sv-reprise'], 25000, { master: 'Team' }),
    RDV('rd', 'cl-d', '09:30', 'honoré', ['sv-souffle'], 8000, { paidXof: 8000, invoiceId: 'inv-d', payments: [{ id: 'pd1', amountXof: 8000, method: 'Espèces', date: AUJ, invoiceId: 'inv-d' }] }),
    RDV('re', 'cl-e', '10:00', 'honoré', ['sv-souffle'], 8000, { date: '2026-11-10' }),
    RDV('rf', 'cl-a', '11:00', 'confirmé', ['sv-soin'], 15000, { date: '2026-12-02' }),
    RDV('rg', 'cl-b', '14:00', 'confirmé', ['sv-coiff'], 12000, { date: '2026-12-03', master: 'Team' }),
  ],
  'trone::mnd_invoices': [
    { id: 'inv-d', branchId: M, kind: 'facture', number: 'F-2026-0301', status: 'payée', date: AUJ, clientId: 'cl-d', clientName: 'Dona du banc', apptId: 'rd',
      lines: [{ id: 'l1', qty: 1, label: 'Le Souffle du banc', unitXof: 8000, discountPct: 0 }], payments: [{ id: 'pd1', amountXof: 8000, method: 'Espèces', date: AUJ, cashbox: 'Caisse du banc' }], globalDiscountPct: 0 },
    { id: 'inv-f', branchId: M, kind: 'facture', number: 'F-2026-0280', status: 'envoyée', date: '2026-11-14', clientId: 'cl-c', clientName: 'Chantal du banc',
      lines: [{ id: 'l1', qty: 1, label: 'Reprise des racines du banc', unitXof: 20000, discountPct: 0 }], payments: [{ id: 'pf1', amountXof: 12000, method: 'Espèces', date: '2026-11-14', cashbox: 'Caisse du banc' }], globalDiscountPct: 0 },
  ],
};
const seme = () => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(${JSON.stringify(DONNEES)})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(2500); };
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => (dit(x) === ${JSON.stringify(libelle)} || dit(x).startsWith(${JSON.stringify(libelle + ' ')})) && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
const cliqueSel = async (sel, rang = 0) => { const ok = await evalue(`(() => { const b = document.querySelectorAll(${JSON.stringify(sel)})[${rang}]; if (b) b.click(); return !!b; })()`); await attend(900); return ok; };

let ko = 0;
const ascii = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`)); };

/* Ce qui sort de l'écran (les plus hauts dans l'arbre), hors le tiroir du menu
   rangé à gauche, et hors les fils qui défilent de côté par choix (le fil des
   semaines). Dans la modale si elle est ouverte. */
const hors = () => evalue(`(() => {
  const W = window.innerWidth;
  const racine = document.querySelector('[role=dialog]') || document.body;
  const vus = [...racine.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > W + 1 || r.left < -1) && !e.closest('.tr-side, .tr-fil__cadre'); });
  const racines = vus.filter((e) => !vus.some((p) => p !== e && p.contains(e)));
  return racines.slice(0, 8).map((e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + ' ' + Math.round(e.getBoundingClientRect().left) + '..' + Math.round(e.getBoundingClientRect().right));
})()`);
const photo = async (nom) => {
  if (!captures) return;
  const info = await evalue(`(() => { const c = document.querySelector('[role=dialog] .mnd-modal__body') || document.querySelector('.tr-content'); return c ? { h: c.scrollHeight, v: c.clientHeight } : null; })()`);
  const n = info ? Math.min(6, Math.ceil(info.h / info.v)) : 1;
  for (let i = 0; i < n; i++) {
    await evalue(`(() => { const c = document.querySelector('[role=dialog] .mnd-modal__body') || document.querySelector('.tr-content'); if (c) c.scrollTop = ${i} * c.clientHeight; return true; })()`);
    await attend(350);
    const img = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(captures, `${nom}-${i + 1}.png`), Buffer.from(img.result.data, 'base64'));
  }
  await evalue(`(() => { const c = document.querySelector('[role=dialog] .mnd-modal__body') || document.querySelector('.tr-content'); if (c) c.scrollTop = 0; return true; })()`);
};
const ecran = async (nom) => { await photo(nom); const h = await hors(); dit(`${nom} : rien ne sort de l'ecran`, h.length === 0, h.length ? h.join(' ; ') : undefined); };
/* Au bout du défilement, le dernier bloc de la vente se lit au-dessus de la barre du pouce. */
const cache = () => evalue(`(() => { const c = document.querySelector('.tr-content'); c.scrollTop = c.scrollHeight; const blocs = [...document.querySelectorAll('.trv-vente__bloc')]; const dernier = blocs[blocs.length - 1]; if (!dernier) { c.scrollTop = 0; return -1; } const bas = dernier.getBoundingClientRect().bottom; const tb = document.querySelector('.trv-totalbar'); const barre = document.querySelector('.tr-barre'); const haut = Math.min(tb ? tb.getBoundingClientRect().top : Infinity, barre ? barre.getBoundingClientRect().top : Infinity, window.innerHeight); c.scrollTop = 0; return Math.max(0, Math.round(bas - haut)); })()`);

await cdp('Page.navigate', { url: `${origine}/${page}` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);

/* ── 1. LE CALENDRIER ── */
await ouvre('#/calendrier');
await attend(1500);
await ecran('cal-jour');
dit('jour : au bout du defilement, le rond + ne couvre pas le dernier Encaisser', await evalue(`(() => { const c = document.querySelector('.tr-content'); c.scrollTop = c.scrollHeight; const p = [...document.querySelectorAll('.trc-agenda__pay')].pop(); const f = document.querySelector('.trc-cal__fab'); if (!p || !f) return false; const a = p.getBoundingClientRect(), b = f.getBoundingClientRect(); c.scrollTop = 0; return !(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top); })()`));
dit('jour : le rond + est au-dessus de la barre du bas', await evalue(`(() => { const f = document.querySelector('.trc-cal__fab'); const b = document.querySelector('.tr-barre'); return !!f && !!b && f.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1; })()`));
await clique('Semaine');
await ecran('cal-semaine');
await clique('Mois');
await ecran('cal-mois');
await clique('Jour');

/* ── 2. LE RENDEZ-VOUS ── */
await cliqueSel('.trc-agenda__row');
dit('le rendez-vous s ouvre depuis une ligne du jour', await evalue(`!!document.querySelector('[role=dialog] .trc-rdv3__barre')`));
await ecran('rdv');
const mesure = await evalue(`(() => { const b = document.querySelector('.mnd-modal__body'); const barre = document.querySelector('.trc-rdv3__barre'); if (!b || !barre) return null; return { corps: b.clientHeight, barre: Math.round(barre.getBoundingClientRect().height), lisible: b.clientHeight - Math.round(barre.getBoundingClientRect().height), cote: b.scrollWidth > b.clientWidth + 1 }; })()`);
dit('rendez-vous : la barre collante laisse au moins 500 px a lire', !!mesure && mesure.lisible >= 500, mesure ? `${mesure.lisible} px lisibles, barre ${mesure.barre} px` : 'absent');
dit('rendez-vous : le corps ne defile pas de cote', !!mesure && !mesure.cote);
const boutons = await evalue(`(() => [...document.querySelectorAll('.trc-rdv3__barre .mnd-btn')].map((x) => { const r = x.getBoundingClientRect(); return { dit: x.textContent.replace(/\\s+/g, ' ').trim().slice(0, 14), milieu: Math.round(r.top + r.height / 2), h: Math.round(r.height) }; }).filter((x) => x.h > 30))()`);
/* Sur la même rangée : leurs milieux se rejoignent (Encaisser tient sur deux lignes, Enregistrer sur une). */
dit('rendez-vous : Encaisser et Enregistrer cote a cote', Array.isArray(boutons) && boutons.length >= 2 && Math.abs(boutons[boutons.length - 1].milieu - boutons[boutons.length - 2].milieu) < 6, Array.isArray(boutons) ? boutons.map((b) => `${b.dit} @${b.milieu}`).join(', ') : 'absent');
await clique('Changer le jour, l’heure ou le maître');
await ecran('rdv-moment');
await clique('Changer la prestation');
await ecran('rdv-prestation');
await evalue(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
await attend(400);
await evalue(`(() => { const b = document.querySelector('[role=dialog] button[aria-label="Fermer"], [role=dialog] .mnd-modal__head button'); if (b) b.click(); return !!b; })()`);
await attend(600);

/* ── 3. LA CAISSE ── */
await ouvre('#/caisse');
await attend(2000);
await ecran('caisse-journee');
dit('la vente d une ligne s ouvre (Encaisser)', await evalue(`(() => { const l = [...document.querySelectorAll('.trv-jour-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === 'Bintou du banc'); const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = l && [...l.querySelectorAll('button')].find((x) => dit(x).startsWith('Encaisser')); if (b) b.click(); return !!b; })()`));
await attend(2500);
await ecran('caisse-vente');
dit('vente : la barre du pouce est la, fixe', await evalue(`(() => { const t = document.querySelector('.trv-totalbar'); return !!t && getComputedStyle(t).position === 'fixed'; })()`));
let c = await cache();
dit('vente : au bout du defilement, le dernier bloc se lit entierement', c === 0, `${c} px caches`);
await clique('MTN MoMo');
await ecran('caisse-paiement');
c = await cache();
dit('paiement : au bout du defilement, le dernier bloc se lit entierement', c === 0, `${c} px caches`);
await clique('Tout le catalogue');
await ecran('caisse-catalogue');
await clique('Revenir à la caisse');
await attend(1200);
await clique('Nouvelle vente');
await attend(1500);
await ecran('caisse-nouvelle-vente');

/* ── 4. ENCAISSEMENTS ── */
await ouvre('#/encaissements');
await attend(2000);
await ecran('encaissements');
dit('encaissements : tous les segments se lisent', await evalue(`(() => { const s = [...document.querySelectorAll('.mnd-segs .mnd-seg')]; return s.length > 3 && s.every((x) => x.getBoundingClientRect().right <= window.innerWidth + 1); })()`));

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? `\nLe Trone tient dans la main a ${LARGEUR} px : le Calendrier, le rendez-vous, la Caisse et Encaissements se lisent en entier.` : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
if (!dejaConstruit) rmSync(construit, { recursive: true, force: true });
process.exit(ko === 0 ? 0 : 1);
