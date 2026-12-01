/* LE BANC DE LA TRÉSORERIE — `node scripts/banc-la-tresorerie.mjs [capture]`.

   1er décembre 2026, audit du Trône B8. Le harnais `verifie-la-tresorerie-
   des-30-jours` éprouve les règles ; ce banc ouvre le VRAI Trône comme le
   souverain (serveur Supabase injoignable, session et tête gardées, comme le
   banc de l'argent des comptes), dans Finances › La trésorerie :

     - la page paraît, la phrase du matin dit le manque sur MTN pour la paie
       (le compte MTN n'est pas lu hors ligne : le livre du tiroir « MTN
       Collection » compte à sa place) ;
     - la position de la Maison fait son total, une ligne par tiroir, chacune
       avec son écran ;
     - la courbe est dessinée (SVG), et une ligne mène à son écran ;
     - la carte sombre est du vrai indigo de la barre latérale, à plat, sans
       opacité une fois le fondu d'entrée fini, et chaque texte tient 4,5:1
       au moins (carte et panneaux clairs), à la préférence claire comme
       sombre du système et au téléphone ;
     - au téléphone (390 px), rien ne déborde ; aucune erreur dans la page.

   Noms et montants inventés. `capture` (facultatif) : un préfixe, chaque
   étape donne <préfixe>-<étape>.png. */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync, statSync, renameSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const racine = path.resolve(import.meta.dirname, '..');
const capture = process.argv[2] || '';
const construit = mkdtempSync(path.join(tmpdir(), 'banc-tresorerie-'));
console.log('Construction du Trône (serveur injoignable)…');
/* LE DÉFAUT DE CE POSTE (voir banc-des-fiches-de-procedure) : esbuild ne
   peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
const prechargement = path.join(tmpdir(), `banc-tresorerie-sans-fichier-${process.pid}.mjs`);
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
  execSync(`npx vite build --outDir "${construit}" --emptyOutDir`, {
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
const dbg = 9300 + Math.floor(Math.random() * 500);
const profil = mkdtempSync(path.join(tmpdir(), 'banc-tresorerie-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, `--remote-debugging-port=${dbg}`, 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 50 && !cible; i++) { await attend(300); try { cible = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t) => t.type === 'page'); } catch { /* pas encore */ } }
if (!cible) { console.error('Chrome ne repond pas.'); chrome.kill(); process.exit(2); }
const ws = new WebSocket(cible.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const enCours = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && enCours.has(m.id)) { enCours.get(m.id)(m); enCours.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
});
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`); };
/* LA PAGE ENTRE EN FONDU (`mnd-rise`, 420 ms, comme toutes les pages du
   Trône) : une capture prise pendant le fondu montre l'indigo délavé. On
   attend que les animations aient fini avant de mesurer ou de photographier. */
const finDesFondus = () => jusqua(`document.getAnimations().every((a) => a.playState !== 'running')`, 5000);
const photo = async (etape) => {
  if (!capture) return;
  await finDesFondus();
  const img = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(`${capture}-${etape}.png`, Buffer.from(img.result.data, 'base64'));
};
const jusqua = async (expr, ms = 15000) => { for (let t = 0; t < ms; t += 250) { const v = await evalue(expr); if (v) return v; await attend(250); } return null; };

const UID = 'u-banc-souverain';
const CLE = 'sb-127-auth-token';
const le = new Date(Date.now() - 86_400_000).toISOString();
/* Le jour du salon (Cotonou, UTC+1), jamais celui du poste. */
const AUJ = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
const MOIS_AVANT = (() => { const [a, m] = AUJ.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; })();

await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
const B = (await evalue(`(() => { try { return (JSON.parse(localStorage.getItem('trone::mnd_branches') || '[]')[0] || {}).id || 'maison'; } catch { return 'maison'; } })()`)) || 'maison';
const cb = (cid, name, x = {}) => ({ id: cid, branchId: B, name, sub: 'Caisse', glyph: '◈', openingXof: 0, ...x });
const fac = (n, xof, caisse, methode) => ({
  id: `inv-tr-${n}`, branchId: B, kind: 'facture', number: `F-TR-00${n}`, clientName: 'Passage', date: AUJ,
  lines: [{ id: `l-${n}`, label: 'Rituel', qty: 1, unitXof: xof, discountPct: 0 }], globalDiscountPct: 0, theme: 'Rose', status: 'payée', cashbox: caisse,
  payments: [{ id: `ip-tr-${n}`, date: AUJ, amountXof: xof, method: methode, cashbox: caisse }],
});
const ligne = (employeeId, name, net) => ({ employeeId, name, result: { brut: net, cnssSalariale: 0, its: 0, retenues: 0, net, cnssPatronale: 0, coutEmployeur: net } });
const semence = {
  [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) - 7200,
    user: { id: UID, email: 'souverain@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: le } },
  [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le },
  [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le, tete: { user_id: UID, name: 'Souverain', role: 'souverain', rubrics: [] } },
  mnd_reset_v5: '1',
  'trone::mnd_cashboxes': [
    cb(`cb-mtn-collection-${B}`, 'MTN Collection', { sub: 'Payer par MTN', role: 'terrasse' }),
    cb(`cb-especes-${B}`, 'Espèces', { sub: 'Espèces du comptoir', role: 'terrasse' }),
    cb(`cb-kkiapay-${B}`, 'KkiaPay', { sub: 'Paiements en ligne', role: 'terrasse' }),
    cb('cb-banque-tr', 'La Banque', { sub: 'Compte de la société', role: 'banque' }),
    cb('cb-dollars-tr', 'Compte en dollars', { sub: 'USD', currency: 'USD' }),
  ],
  'trone::mnd_invoices': [
    fac('01', 30000, 'MTN Collection', 'MTN Collection'), fac('02', 120000, 'Espèces', 'Espèces'),
    fac('03', 50000, 'KkiaPay', 'KkiaPay'), fac('04', 400000, 'La Banque', 'Virement'),
  ],
  'trone::mnd_expenses': [],
  'trone::mnd_transferts_caisse': [],
  'trone::mnd_staff': [
    { id: 'st-tr-a', branchId: B, name: 'Aïcha Banc', role: 'Maître', mobileMoney: { numero: '2290197000011', operateur: 'MTN', changeLe: '2026-01-01' } },
    { id: 'st-tr-b', branchId: B, name: 'Bénédicte Banc', role: 'Maître', mobileMoney: { numero: '2290195000022', operateur: 'Moov', changeLe: '2026-01-01' } },
  ],
  'trone::mnd_payroll_runs': [{ id: 'run-tr', period: MOIS_AVANT, status: 'valide', branchId: B, createdAt: le,
    lines: [ligne('st-tr-a', 'Aïcha Banc', 100000), ligne('st-tr-b', 'Bénédicte Banc', 40000)] }],
};
await evalue(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(semence)})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; })()`);
await evalue('location.reload()');
await jusqua(`!!document.querySelector('.tr-top__sync, .tr-side, nav')`, 20000);
await evalue(`location.hash = '#/tresorerie'; true`);
const vu = await jusqua(`!!document.querySelector('[data-phrase-de-la-tresorerie]')`, 20000);
dit('Finances › La trésorerie, comme le souverain : la page paraît', !!vu);
/* Ce que l'œil voit pendant le fondu d'entrée (pour le dire, pas pour juger). */
const pendant = await evalue(`(() => { let op = 1; for (let e = document.querySelector('.trs-tete'); e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity); return Math.round(op * 100) / 100; })()`);
console.log(`      (pendant le fondu d'entrée, l'opacité de la carte vaut ${pendant})`);

/* LA CARTE SOMBRE : le vrai indigo de la barre, à plat, sans opacité, et un
   contraste d'au moins 4,5:1 pour chaque texte, sur la carte comme sur les
   panneaux clairs. Mesuré dans la page, fondu fini, aux deux préférences de
   couleur du système (le Trône n'a pas de mode sombre : rien ne doit bouger). */
const CONTRASTE = `(() => {
  const rgb = (s) => (String(s).match(/[\\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const carte = document.querySelector('.trs-tete');
  const fond = getComputedStyle(carte).backgroundColor;
  const panneau = getComputedStyle(document.querySelector('.trs-bloc')).backgroundColor;
  const c = (sel, prop = 'color') => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[prop] : null; };
  const paires = { phrase: [c('.trs-phrase'), fond], titre: [c('.trs-tete__titre'), fond], chiffres: [c('.trs-chiffres small'), fond], montants: [c('.trs-chiffres b'), fond],
    axe: [c('.trs-courbe__axe', 'fill'), fond], legende: [c('.trs-courbe__legende'), fond], jour: [c('.trs-courbe__jour'), fond],
    note: [c('.trs-note'), panneau], entete: [c('.trs-table th'), panneau], detail: [c('.trs-table td small'), panneau], ecran: [c('.trs-ecran'), panneau] };
  const ratios = {};
  for (const [k, [t, f]] of Object.entries(paires)) ratios[k] = t && f ? Math.round(ratio(t, f) * 100) / 100 : null;
  let opacite = 1;
  for (let e = carte; e; e = e.parentElement) opacite *= Number(getComputedStyle(e).opacity);
  return { fond, barre: getComputedStyle(document.querySelector('.tr-side')).backgroundColor, image: getComputedStyle(carte).backgroundImage, opacite, panneau, ratios };
})()`;
const jugeLaCarte = async (quand) => {
  await finDesFondus();
  const m = await evalue(CONTRASTE);
  dit(`${quand} : la carte est du vrai indigo de la barre (#1E2150), à plat, sans opacité`,
    !!m && m.fond === 'rgb(30, 33, 80)' && m.fond === m.barre && m.image === 'none' && m.opacite === 1, m && `${m.fond} · barre ${m.barre} · ${m.image} · opacité ${m.opacite}`);
  const faibles = m ? Object.entries(m.ratios).filter(([, r]) => r === null || r < 4.5) : [['mesure', null]];
  dit(`${quand} : chaque texte tient 4,5:1 au moins, sur la carte et sur les panneaux`, faibles.length === 0,
    m && Object.entries(m.ratios).map(([k, r]) => `${k} ${r}`).join(', '));
};
await jugeLaCarte('en clair');
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await attend(400);
await jugeLaCarte('préférence sombre du système');
await photo('sombre');
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
await attend(400);
const phrase = (await evalue(`document.querySelector('[data-phrase-de-la-tresorerie]')?.textContent || ''`)) ?? '';
dit('la phrase du matin : il manque 70 000 F sur MTN pour la paie (100 000 F par MTN, 30 000 F au livre de MTN Collection, le compte non lu hors ligne)',
  /il manque 70\s?000\sF sur MTN pour la paie\.$/.test(phrase), phrase);
dit('la position de la Maison fait son total : MTN Collection, Espèces, KkiaPay, la banque (le compte en dollars hors du total)',
  (await evalue(`document.querySelector('[data-position-de-la-maison]')?.getAttribute('data-position-de-la-maison')`)) === '600000',
  await evalue(`document.querySelector('[data-position-de-la-maison]')?.getAttribute('data-position-de-la-maison')`));
const texte = (await evalue(`document.querySelector('.trs')?.innerText.replace(/\\s+/g, ' ') || ''`)) ?? '';
dit('chaque ligne nomme son écran ; KkiaPay se dit calculé ; le compte en dollars se dit hors du total',
  /Finances › Les caisses/.test(texte) && /calculé par le Trône/.test(texte) && /En USD : ne s’additionne pas aux francs/.test(texte), texte.slice(0, 200));
dit('la paie à la main (Moov) et la paie par MTN sont deux lignes du jour de paie', /par MTN/.test(texte) && /à la main \(Moov ou sans numéro MTN\)/.test(texte));
dit('la courbe est dessinée à la main (SVG, la ligne de la Maison et celle de MTN)', (await evalue(`document.querySelectorAll('.trs-courbe polyline').length`)) === 2);
await photo('bureau');
await evalue(`(() => { const b = [...document.querySelectorAll('.trs-ecran')].find((x) => x.textContent.startsWith('Finances › Les caisses')); if (b) b.click(); return !!b; })()`);
dit('une ligne mène à son écran (Les caisses)', !!(await jusqua(`location.hash.startsWith('#/caisses')`, 5000)), await evalue('location.hash'));
await evalue(`location.hash = '#/tresorerie'; true`);
await jusqua(`!!document.querySelector('[data-phrase-de-la-tresorerie]')`, 10000);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(1200);
const largeur = await evalue('document.documentElement.scrollWidth');
dit('au téléphone (390 px), la page ne glisse pas de côté', largeur <= 390, `${largeur} px`);
await jugeLaCarte('au téléphone');
await photo('telephone');
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.slice(0, 3).join(' | ') || 'aucune');

ws.close();
chrome.kill();
serveur.close();
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore son dossier */ }
try { rmSync(construit, { recursive: true, force: true }); } catch { /* rien */ }
console.log(ko ? `\n${ko} ECHEC(S).` : '\nLa trésorerie tient, dans le vrai Trône.');
process.exit(ko ? 1 : 0);
