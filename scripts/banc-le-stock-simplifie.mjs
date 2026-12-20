/* LE BANC DU STOCK SIMPLIFIÉ — `node scripts/banc-le-stock-simplifie.mjs [dossier des captures]`.

   1er décembre 2026, maquette P1M8MT7L6FrNnvea6qftET, « construis ».
   `verifie-le-stock-simplifie` éprouve les règles ; ce banc construit le VRAI
   Trône (serveur Supabase injoignable), l'ouvre dans un vrai Chrome avec une
   session gardée et un stock inventé, et joue Stock & Achats :
     1. quatre onglets, Le stock s'ouvre : ses trois chiffres, ses rayons, ses lignes ;
     2. un + sur un produit sans fiche : la fiche naît, le journal reçoit le
        compteur du jour puis le + ;
     3. À regarder : remplir un prix d'achat, mettre en vente une fiche seule ;
     4. la fiche en quatre blocs : changer le prix de vente, corriger le stock
        avec sa raison ;
     5. Compter : un écart, sa raison, la validation écrit une perte au journal ;
     6. Les soins : la prestation la plus faite d'abord, poser sa recette ;
     7. au téléphone (390 px), rien ne déborde ; aucune erreur dans la page ;
     8. les flèches échangent le rang d'un produit, Modifier change son nom au
        catalogue et à sa fiche de stock.
   L'horloge est figée au mardi 1er décembre 2026, 11 h à Cotonou. Toutes les
   données sont inventées. */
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-stock-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-stock-sans-fichier-${process.pid}.mjs`);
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
const dbg = 9300 + Math.floor(Math.random() * 500);
const profil = mkdtempSync(path.join(tmpdir(), 'banc-stock-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, `--remote-debugging-port=${dbg}`, 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 50 && !cible; i++) { await attend(300); try { cible = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t) => t.type === 'page'); } catch { /* pas encore */ } }
if (!cible) { console.error('Chrome ne repond pas.'); chrome.kill(); process.exit(2); }
const ws = new WebSocket(cible.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const enCours = new Map(); const erreurs = [];
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

/* ── L'HORLOGE FIGÉE ET LA SESSION ── */
const INSTANT = Date.UTC(2026, 11, 1, 10, 0, 0);
const UID = 'u-banc-stock';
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

/* ── LE STOCK INVENTÉ ── */
const M = 'maison';
const SV = (sid, nom, prix, duree) => ({ id: sid, categoryId: '', name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const FICHE = (fid, x) => ({ id: fid, branchId: M, code: `PRD-${fid}`, nom: fid, famille: 'revente', unite: 'pièce', prixAchatXof: 0, seuilAlerte: 3, stockCible: 6, actif: true, ...x });
const MVT = (mid, fid, q) => ({ id: mid, branchId: M, date: '2026-11-02', type: 'ajustement', produitId: fid, quantite: q, note: 'Inventaire initial' });
const RDV = (rid, jourIso, ids) => ({ id: rid, branchId: M, clientId: 'cl-ak', serviceIds: ids, date: jourIso, time: '10:00', status: 'honoré', master: 'Expert', priceXof: 8000, paidXof: 8000 });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [{ id: 'cl-ak', branchId: M, name: 'Awa Kossou', phone: '0100000061', city: '', persona: '', since: '2025-01-10', segments: [] }],
  'trone::mnd_catalog_services': [SV('sv-souffle', 'Le Souffle du banc', 8000, 30), SV('sv-reprise', 'Reprise du banc', 20000, 60), SV('sv-soin', 'Soin du banc', 12000, 30)],
  'trone::mnd_appointments': [RDV('r1', '2026-11-05', ['sv-souffle']), RDV('r2', '2026-11-12', ['sv-souffle', 'sv-reprise']), RDV('r3', '2026-11-19', ['sv-souffle'])],
  'trone::mnd_catalog_products': [
    { id: 'pr-brume', categoryId: 'home-rituals', name: 'Brume du banc', priceXof: 6000, stock: 5, order: 1 },
    { id: 'pr-bonnet', categoryId: 'home-rituals', name: 'Bonnet du banc', priceXof: 4000, stock: 4, order: 2 },
    { id: 'pr-gel', categoryId: 'home-rituals', name: 'Gel du banc', priceXof: 0, stock: 1, order: 3 },
  ],
  'trone::mnd_fournisseurs': [{ id: 'frn-a', branchId: M, code: 'FRN-01', nom: 'Grossiste du banc', actif: true }],
  'trone::mnd_stock_produits': [
    FICHE('stk-brume', { nom: 'Brume du banc', catalogProductId: 'pr-brume', prixAchatXof: 2500, seuilAlerte: 3, stockCible: 8, fournisseurId: 'frn-a' }),
    FICHE('stk-gel', { nom: 'Gel du banc', catalogProductId: 'pr-gel' }),
    FICHE('stk-huile', { nom: 'Huile du banc', prixAchatXof: 4000, seuilAlerte: 0, stockCible: 0 }),
    FICHE('stk-shampo', { nom: 'Shampooing du banc', famille: 'consommable', unite: 'flacon', prixAchatXof: 800, seuilAlerte: 2, stockCible: 10, fournisseurId: 'frn-a' }),
    FICHE('stk-gants', { nom: 'Gants du banc', famille: 'jetable', unite: 'boîte', prixAchatXof: 3000, seuilAlerte: 1, stockCible: 2 }),
  ],
  'trone::mnd_stock_mouvements': [MVT('m1', 'stk-brume', 5), MVT('m2', 'stk-gel', 1), MVT('m3', 'stk-huile', 4), MVT('m4', 'stk-shampo', 10), MVT('m5', 'stk-gants', 2)],
  'trone::mnd_consommations': [],
};
const seme = () => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(${JSON.stringify(DONNEES)})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(2200); };
const tape = (sel, valeur) => evalue(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(valeur))}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
/** Le champ sous un libellé (un « Field » de la Maison). */
const tapeSous = (libelle, valeur) => evalue(`(() => { const l = [...document.querySelectorAll('label')].find((x) => x.textContent.trim().startsWith(${JSON.stringify(libelle)})); const i = l && l.querySelector('input'); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(valeur))}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const choisit = (sel, valeur) => evalue(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(i, ${JSON.stringify(valeur)}); i.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(libelle)} && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(450); return ok; };
const cliqueLabel = async (aria) => { const ok = await evalue(`(() => { const b = document.querySelector(${JSON.stringify(`button[aria-label="${aria}"]`)}); if (b) b.click(); return !!b; })()`); await attend(450); return ok; };
/** Un geste dans la ligne d'un produit (les flèches, Modifier), par son aria-label. */
const cliqueDansLaLigne = async (nom, aria) => {
  const ok = await evalue(`(() => {
    const l = [...document.querySelectorAll('.trv-stk-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)});
    const b = [...(l?.querySelectorAll('button') ?? [])].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(aria)} && !x.disabled);
    if (b) b.click();
    return !!b;
  })()`);
  await attend(600);
  return ok;
};
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
const ligneDe = async (nom) => plat(await evalue(`([...document.querySelectorAll('.trv-stk-ligne, .trv-stk-compte')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)})?.textContent) || ''`));
const stockDe = async (fid) => ((await lu('mnd_stock_mouvements')) ?? []).filter((m) => m.produitId === fid).reduce((t, m) => t + m.quantite, 0);

/* ── 1. LE STOCK S'OUVRE ── */
await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/home-rituals');
await attend(1500);
const puces = await textes('button[aria-pressed]');
dit('quatre onglets, Le stock ouvert', JSON.stringify(puces.slice(0, 4)) === JSON.stringify(['Achats', 'Le stock', 'Compter', 'Les soins'])
  && (await evalue(`[...document.querySelectorAll('button[aria-pressed="true"]')][0]?.textContent`)) === 'Le stock', JSON.stringify(puces.slice(0, 4)));
dit('le meme bonjour que les Achats', (await textes('.trv-ach-bonjour'))[0] === 'Voici votre stock.', (await textes('.trv-ach-bonjour'))[0]);
const tuiles = await textes('.trv-ach-tuile');
dit('trois chiffres : a vendre en rayon 46 000, a racheter 1, a regarder 4', tuiles.length === 3 && tuiles[0].includes('46 000') && /À racheter1/.test(tuiles[1]) && /À regarder4/.test(tuiles[2]), JSON.stringify(tuiles));
dit('trois rayons, avec leur compte', JSON.stringify(puces.slice(4, 7)) === JSON.stringify(['À vendre · 4', 'Pour les soins · 1', 'Le matériel · 1']), JSON.stringify(puces.slice(4, 7)));
dit('une ligne par produit : son prix, son cout, sa marge, son etat en mots',
  /vendu 6 000.*acheté 2 500.*marge 58 %.*5 sur 8.*Assez/.test(await ligneDe('Brume du banc')) && /vendu 4 000.*prix d’achat inconnu4Assez/.test(await ligneDe('Bonnet du banc'))
  && /pas à la caisse.*acheté 4 000/.test(await ligneDe('Huile du banc')), `${await ligneDe('Brume du banc')} | ${await ligneDe('Bonnet du banc')} | ${await ligneDe('Huile du banc')}`);
await photo('stock-liste');

/* ── 2. UN + SUR UN PRODUIT SANS FICHE ── */
dit('le + du Bonnet se touche', await cliqueLabel('Un de plus : Bonnet du banc'));
const ficheBonnet = ((await lu('mnd_stock_produits')) ?? []).find((p) => p.catalogProductId === 'pr-bonnet');
const mvtsBonnet = ((await lu('mnd_stock_mouvements')) ?? []).filter((m) => m.produitId === 'stk-g-pr-bonnet').map((m) => `${m.quantite}:${m.note}`);
dit('sa fiche nait, a l identifiant du produit ; le journal recoit le compteur du jour puis le +', ficheBonnet?.id === 'stk-g-pr-bonnet'
  && JSON.stringify(mvtsBonnet) === JSON.stringify(['4:Inventaire initial', '1:Un de plus, au comptoir']), JSON.stringify([ficheBonnet?.id, mvtsBonnet]));
dit('... la ligne dit 5, la caisse aussi', /5 sur 6/.test(await ligneDe('Bonnet du banc')) && ((await lu('mnd_catalog_products')) ?? []).find((p) => p.id === 'pr-bonnet')?.stock === 5, await ligneDe('Bonnet du banc'));

/* ── 3. À REGARDER ── */
await clique('Voir');
const points = await textes('.trv-stk-point .trv-stk-nom');
dit('a regarder : les prix d achat, la fiche hors caisse, le prix a zero', points.length === 3 && /2 produits à vendre sans prix d’achat/.test(points[0]) && /1 produit à vendre absent de la caisse/.test(points[1]) && /Gel du banc : vendu à 0/.test(points[2]), JSON.stringify(points));
await photo('stock-a-regarder');
await clique('Les remplir');
await tape('input[aria-label="Prix d’achat : Gel du banc"]', '1 500');
await clique('Enregistrer les prix');
dit('un prix d achat rempli va a sa fiche, l autre reste a faire', ((await lu('mnd_stock_produits')) ?? []).find((p) => p.id === 'stk-gel')?.prixAchatXof === 1500
  && /1 produit à vendre sans prix d’achat/.test((await textes('.trv-stk-point .trv-stk-nom'))[0]), JSON.stringify(await textes('.trv-stk-point .trv-stk-nom')));
await clique('Les mettre en vente');
await tape('input[aria-label="Prix de vente : Huile du banc"]', '9000');
await clique('Mettre en vente');
const huile = ((await lu('mnd_catalog_products')) ?? []).find((p) => p.name === 'Huile du banc');
dit('la fiche seule entre a la caisse : son produit nait, la fiche s y lie', huile?.priceXof === 9000 && huile?.categoryId === 'home-rituals'
  && ((await lu('mnd_stock_produits')) ?? []).find((p) => p.id === 'stk-huile')?.catalogProductId === huile?.id, JSON.stringify(huile));

/* ── 4. LA FICHE EN QUATRE BLOCS ── */
await clique('Poser son prix');
dit('la fiche du Gel : quatre blocs', (await textes('.trv-stk-fichetete__nom'))[0] === 'Gel du banc'
  && JSON.stringify(await textes('.trv-stk-bloc__t')) === JSON.stringify(['En rayon', 'La vente', 'L’achat', 'L’historique']), JSON.stringify(await textes('.trv-stk-bloc__t')));
await tapeSous('Vendu à', '5000');
await attend(300);
dit('la marge suit les deux prix tapes', /Marge : 3 500.*70 %/.test((await textes('.trv-stk-bloc'))[2] ?? ''), (await textes('.trv-stk-bloc'))[2]);
await clique('Enregistrer');
dit('le prix de vente part a la caisse', ((await lu('mnd_catalog_products')) ?? []).find((p) => p.id === 'pr-gel')?.priceXof === 5000);
await clique('Corriger le stock');
await tape('input[aria-label="Quantité réelle"]', '3');
await clique('Écrire la correction');
dit('sans raison, la correction ne s ecrit pas', (await stockDe('stk-gel')) === 1);
await clique('Reçu sans bon');
await clique('Écrire la correction');
const dernierGel = ((await lu('mnd_stock_mouvements')) ?? []).filter((m) => m.produitId === 'stk-gel').pop();
dit('avec sa raison, l ecart s ecrit au journal', (await stockDe('stk-gel')) === 3 && dernierGel?.quantite === 2 && dernierGel?.note === 'Reçu sans bon' && dernierGel?.type === 'ajustement', JSON.stringify(dernierGel));
dit('... et l historique de la fiche le dit en mots', (await textes('.trv-stk-histo__l'))[0]?.includes('Correction · Reçu sans bon'), (await textes('.trv-stk-histo__l'))[0]);
await photo('stock-fiche');

/* ── 5. COMPTER ── */
await clique('Compter');
await attend(600);
dit('Compter : le meme plan, trois chiffres', (await textes('.trv-ach-bonjour'))[0] === 'Comptez un rayon à la fois.' && (await textes('.trv-ach-tuile')).length === 3, JSON.stringify(await textes('.trv-ach-tuile__nom')));
await tape('input[aria-label="Compté : Brume du banc"]', '4');
await attend(300);
dit('un ecart se dit en mots et en francs', /Il en manque 1.*−2 500/.test(await ligneDe('Brume du banc')), await ligneDe('Brume du banc'));
await clique('Valider le comptage');
dit('sans raison, rien ne s ecrit', (await stockDe('stk-brume')) === 5);
await clique('Abîmé ou perdu');
await photo('stock-compter');
await clique('Valider le comptage');
await clique('Écrire les 1');
await attend(500);
const perte = ((await lu('mnd_stock_mouvements')) ?? []).filter((m) => m.produitId === 'stk-brume').pop();
dit('la validation ecrit une perte, datee, avec sa raison', (await stockDe('stk-brume')) === 4 && perte?.type === 'perte' && perte?.quantite === -1 && perte?.note === 'Comptage du 1 déc. · Abîmé ou perdu', JSON.stringify(perte));
dit('une ligne non comptee n a rien ecrit', (await stockDe('stk-g-pr-bonnet')) === 5 && (await stockDe('stk-gel')) === 3);

/* ── 6. LES SOINS ── */
await clique('Les soins');
await attend(600);
const soins = await textes('.trv-stk-ligne--soin .trv-stk-nom');
dit('Les soins : la plus faite d abord, sans recette', soins[0] === 'Le Souffle du banc' && soins.length === 2 && /3 fois.*coût inconnu.*Sans recette/.test(await ligneDe('Le Souffle du banc')), `${JSON.stringify(soins)} ${await ligneDe('Le Souffle du banc')}`);
await clique('Poser la recette');
await choisit('select[aria-label="Produit consommé"]', 'stk-shampo');
await tape('input[aria-label="Quantité"]', '0,1');
await clique('Ajouter');
const recette = (await lu('mnd_consommations')) ?? [];
dit('la recette se pose : un dixieme de flacon, 80 F, 1 % du prix', recette.length === 1 && recette[0].produitId === 'stk-shampo' && recette[0].quantite === 0.1
  && /Coût en produits · 1 % du prix.*80/.test((await textes('.trv-ach-total'))[0] ?? ''), JSON.stringify([recette, await textes('.trv-ach-total')]));
await photo('stock-recette');
await clique('Revenir aux soins', 'button');
dit('... et la liste le dit', /Recette posée/.test(await ligneDe('Le Souffle du banc')) && /Avec une recette1 sur 3/.test((await textes('.trv-ach-tuile'))[0]), `${await ligneDe('Le Souffle du banc')} | ${(await textes('.trv-ach-tuile'))[0]}`);
await photo('stock-soins');

/* ── 7. AU TÉLÉPHONE ── */
await clique('Le stock');
await attend(500);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(800);
const deborde = await evalue(`(() => { const z = document.querySelector('.trv-ach'); return z ? [...z.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length : -1; })()`);
dit('au telephone, rien ne deborde dans Le stock', deborde === 0, String(deborde));
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await photo('stock-telephone', 390, 844, true);

/* ── 8. LES FLÈCHES ET MODIFIER LE NOM ── */
const ordres = async () => Object.fromEntries(((await lu('mnd_catalog_products')) ?? []).map((p) => [p.id, p.order]));
const nomsDuStock = () => textes('.trv-stk-groupe .trv-stk-nom');
const ordreAvant = await ordres();
const nomsAvant = await nomsDuStock();
dit('les produits a vendre sont dans l ordre de la Gamme', JSON.stringify(nomsAvant.slice(0, 4)) === JSON.stringify(['Brume du banc', 'Bonnet du banc', 'Gel du banc', 'Huile du banc']), JSON.stringify(nomsAvant.slice(0, 6)));
const aDescendu = await cliqueDansLaLigne('Brume du banc', 'Descendre : Brume du banc');
const ordreApres = await ordres();
dit('la fleche Descendre echange le rang avec le voisin', aDescendu && ordreApres['pr-brume'] === ordreAvant['pr-bonnet'] && ordreApres['pr-bonnet'] === ordreAvant['pr-brume'], JSON.stringify([ordreAvant, ordreApres]));
const nomsApres = await nomsDuStock();
dit('... et la liste montre le bon ordre', nomsApres[0] === 'Bonnet du banc' && nomsApres[1] === 'Brume du banc', JSON.stringify(nomsApres.slice(0, 6)));
await cliqueDansLaLigne('Brume du banc', 'Monter : Brume du banc');
const ordreRetour = await ordres();
dit('la fleche Monter remet l ordre du depart', JSON.stringify(ordreRetour) === JSON.stringify(ordreAvant), JSON.stringify([ordreAvant, ordreRetour]));
const ouvert = await cliqueDansLaLigne('Bonnet du banc', 'Modifier le nom : Bonnet du banc');
dit('Modifier ouvre le nom du produit', ouvert && (await textes('.mnd-modal__title'))[0] === 'Modifier le nom.', JSON.stringify(await textes('.mnd-modal__title')));
await tapeSous('Nom du produit', 'Bonnet du banc renommé');
await clique('Enregistrer');
const produit = ((await lu('mnd_catalog_products')) ?? []).find((p) => p.id === 'pr-bonnet');
const fiche = ((await lu('mnd_stock_produits')) ?? []).find((p) => p.id === 'stk-g-pr-bonnet');
dit('le nom enregistre part au catalogue et a la fiche de stock', produit?.name === 'Bonnet du banc renommé' && fiche?.nom === 'Bonnet du banc renommé', JSON.stringify([produit?.name, fiche?.nom]));
dit('... et la liste le reprend', (await nomsDuStock()).includes('Bonnet du banc renommé'), JSON.stringify((await nomsDuStock()).slice(0, 6)));
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLe stock simplifie tient : quatre onglets, un produit une ligne, la fiche en blocs, le comptage, les soins.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
