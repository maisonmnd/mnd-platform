/* LE BANC DE LA CAISSE SIMPLIFIÉE — `node scripts/banc-la-caisse-simplifiee.mjs [dossier des captures]`.

   1er décembre 2026, maquette USxu8CioroPpJoacuzdVRu, « construis ».
   `verifie-la-caisse-simplifiee` éprouve les règles ; ce banc construit le VRAI
   Trône (serveur Supabase injoignable), l'ouvre dans un vrai Chrome avec une
   session gardée et une journée inventée, et joue la Caisse :
     1. elle ouvre sur la journée : trois chiffres, une ligne par cliente, son état ;
     2. une ligne ouvre sa vente, déjà remplie, en quatre blocs ; le catalogue
        complet est fermé, à un toucher ; la monnaie à rendre ;
     3. « Encaissé », puis retour à la journée : la ligne est réglée, les chiffres bougent ;
     4. quitter une vente ne laisse rien à la suivante ;
     5. les restes dus : un rituel jamais encaissé, le reste d'une facture ;
     6. « Plus » : les factures, la journée et la clôture, les pourboires, la dépense ;
     7. au téléphone, rien ne déborde, la barre du pouce garde le bouton.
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-caisse-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-caisse-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-caisse-chrome-'));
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
const INSTANT = Date.UTC(2026, 11, 1, 10, 0, 0);
const UID = 'u-banc-caisse';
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

/* ── LA JOURNÉE INVENTÉE ── */
const M = 'maison';
const AUJ = '2026-12-01';
const SV = (sid, nom, prix, duree) => ({ id: sid, categoryId: '', name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const CL = (cid, nom) => ({ id: cid, branchId: M, name: nom, phone: '', city: '', persona: '', since: '2025-01-10', segments: [] });
const RDV = (rid, cid, heure, statut, sid, prix, x = {}) => ({ id: rid, branchId: M, clientId: cid, serviceIds: [sid], date: AUJ, time: heure, status: statut, master: 'Expert', priceXof: prix, ...x });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-a', 'Awa du banc'), CL('cl-b', 'Bintou du banc'), CL('cl-c', 'Chantal du banc'), CL('cl-d', 'Dona du banc'), CL('cl-e', 'Estelle du banc')],
  'trone::mnd_catalog_services': [SV('sv-reprise', 'Reprise du banc', 25000, 60), SV('sv-souffle', 'Souffle du banc', 8000, 30)],
  'trone::mnd_catalog_products': [{ id: 'pr-brume', categoryId: 'home-rituals', name: 'Brume du banc', priceXof: 6000, stock: 5, order: 1 }],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [
    RDV('ra', 'cl-a', '08:30', 'honoré', 'sv-reprise', 25000),
    RDV('rb', 'cl-b', '09:00', 'confirmé', 'sv-souffle', 8000),
    RDV('rc', 'cl-c', '15:00', 'confirmé', 'sv-reprise', 25000),
    RDV('rd', 'cl-d', '09:30', 'honoré', 'sv-souffle', 8000, { paidXof: 8000, invoiceId: 'inv-d', payments: [{ id: 'pd1', amountXof: 8000, method: 'Espèces', date: AUJ, invoiceId: 'inv-d' }] }),
    RDV('re', 'cl-e', '10:00', 'honoré', 'sv-souffle', 8000, { date: '2026-11-10' }),
  ],
  'trone::mnd_invoices': [
    { id: 'inv-d', branchId: M, kind: 'facture', number: 'F-2026-0301', status: 'payée', date: AUJ, clientId: 'cl-d', clientName: 'Dona du banc', apptId: 'rd',
      lines: [{ id: 'l1', qty: 1, label: 'Souffle du banc', unitXof: 8000, discountPct: 0 }], payments: [{ id: 'pd1', amountXof: 8000, method: 'Espèces', date: AUJ, cashbox: 'Caisse du banc' }], globalDiscountPct: 0 },
    { id: 'inv-f', branchId: M, kind: 'facture', number: 'F-2026-0280', status: 'envoyée', date: '2026-11-14', clientId: 'cl-c', clientName: 'Chantal du banc',
      lines: [{ id: 'l1', qty: 1, label: 'Reprise du banc', unitXof: 20000, discountPct: 0 }], payments: [{ id: 'pf1', amountXof: 12000, method: 'Espèces', date: '2026-11-14', cashbox: 'Caisse du banc' }], globalDiscountPct: 0 },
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
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(libelle)} && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(500); return ok; };
/** Le bouton d'une ligne de la journée ou des restes, trouvée par le nom de la cliente. */
/* « Encaisser » porte son montant depuis le 2 décembre 2026 (Portes du paiement, P2) :
   « Encaisser » trouve « Encaisser 25 000 F », espaces insécables comprises. */
const cliqueSurLaLigne = async (nom, libelle) => { const ok = await evalue(`(() => { const l = [...document.querySelectorAll('.trv-jour-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)}); const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = l && [...l.querySelectorAll('button')].find((x) => dit(x) === ${JSON.stringify(libelle)} || dit(x).startsWith(${JSON.stringify(libelle + ' ')})); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
/** Attend qu'une condition de la page tienne (au plus `ms`) : au premier lancement d'une
    construction fraîche, la page met plus longtemps à dessiner la vente (vu le 1er déc. 2026). */
const attendQue = async (expr, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
const ligneDe = async (nom) => plat(await evalue(`([...document.querySelectorAll('.trv-jour-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)})?.textContent) || ''`));
/** Les noms des clientes sous une étiquette de la journée (« Au comptoir », « Réglés »…). */
const sous = async (etiquette) => (await evalue(`(() => { const e = [...document.querySelectorAll('.trv-ach-etiquette')].find((x) => x.textContent.trim() === ${JSON.stringify(etiquette)}); return e ? [...e.parentElement.querySelectorAll('.trv-jour-ligne .trv-stk-nom')].map((x) => x.textContent) : null; })()`)) ?? [];

/* ── 1. LA CAISSE OUVRE SUR LA JOURNÉE ── */
await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/caisse');
await attend(1500);
dit('la Caisse ouvre sur la journee, sans ticket ni catalogue', (await textes('.trv-ach-bonjour'))[0] === 'Voici la caisse d’aujourd’hui.'
  && (await evalue(`document.querySelectorAll('.trv-pick, .trv-ticket__pied, .trv-pay').length`)) === 0, (await textes('.trv-ach-bonjour'))[0]);
const tuiles = await textes('.trv-ach-tuile');
dit('trois chiffres : a encaisser 33 000, encaisse aujourd hui 8 000, restes dus 16 000', tuiles.length === 3
  && /À encaisser33 000 F2 clientes au comptoir ou au fauteuil/.test(tuiles[0]) && /Encaissé aujourd’hui8 000 F1 ticket, dont 8 000 F en espèces/.test(tuiles[1])
  && /Restes dus16 000 F2 clientes doivent encore/.test(tuiles[2]), JSON.stringify(tuiles));
dit('une ligne par cliente, rangee par son etat', JSON.stringify([await sous('Au comptoir'), await sous('Plus tard aujourd’hui'), await sous('Réglés')])
  === JSON.stringify([['Awa du banc', 'Bintou du banc'], ['Chantal du banc'], ['Dona du banc']]), JSON.stringify([await sous('Au comptoir'), await sous('Plus tard aujourd’hui'), await sous('Réglés')]));
dit('l heure, le rituel, l etat en mots et un bouton', /^8 h 30Awa du bancReprise du banc · Expert25 000 FÀ encaisser · 25 000 FEncaisser 25 000 F$/.test(await ligneDe('Awa du banc'))
  && /Au fauteuilEncaisser 8 000 F$/.test(await ligneDe('Bintou du banc')) && /Pas encore arrivéeOuvrir$/.test(await ligneDe('Chantal du banc')) && /F-2026-03018 000 FRégléVoir$/.test(await ligneDe('Dona du banc')),
  `${await ligneDe('Awa du banc')} | ${await ligneDe('Bintou du banc')} | ${await ligneDe('Chantal du banc')} | ${await ligneDe('Dona du banc')}`);
await photo('caisse-journee');

/* ── 2. UNE LIGNE OUVRE SA VENTE, EN QUATRE BLOCS ── */
dit('« Encaisser » sur la ligne d Awa', await cliqueSurLaLigne('Awa du banc', 'Encaisser'));
await attendQue(`document.querySelectorAll('.trv-vente__bloc').length === 6 && document.querySelectorAll('.trv-line').length > 0`);
dit('la vente d Awa, deja remplie : son rituel, son net', (await textes('.trv-stk-fichetete__nom'))[0] === 'Awa du banc'
  && /25 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? '') && (await textes('.trv-line')).some((t) => t.startsWith('Reprise du banc')), JSON.stringify([await textes('.trv-stk-fichetete__nom'), await textes('.trv-stk-fichetete__n'), await textes('.trv-line')]));
/* La Gamme et le pourboire ont leur bloc, avant le paiement (3 decembre 2026, l ordre de la sortie). */
dit('six blocs visibles ensemble, la Gamme et le pourboire avant le paiement', JSON.stringify(await textes('.trv-vente__blocs .trv-stk-bloc__t')) === JSON.stringify(['Elle', 'Ce qu’elle prend', 'Les remises', 'La Gamme', 'Le pourboire', 'Le paiement'])
  && (await evalue(`[...document.querySelectorAll('.trv-vente__bloc')].every((b) => b.getBoundingClientRect().height > 60)`)), JSON.stringify(await textes('.trv-vente__blocs .trv-stk-bloc__t')));
dit('le catalogue complet est ferme, a un toucher', (await evalue(`document.querySelectorAll('.trv-catgroup').length`)) === 0 && await clique('Tout le catalogue, 3 prestations & produitsOuvrir ▾', '.trv-catall')
  && (await evalue(`document.querySelectorAll('.trv-catgroup').length`)) > 0, String(await evalue(`document.querySelector('.trv-catall')?.textContent`)));
await evalue(`document.querySelector('.trv-catall')?.click()`);
await attend(300);
dit('sans moyen, on n encaisse pas', await evalue(`[...document.querySelectorAll('.trv-ticket__pied button')].every((b) => b.disabled)`));
await attendQue(`document.querySelectorAll('.trv-pay .n').length > 1`);
/* ── 2 bis. LE PAIEMENT (Portes du paiement, P6, 3 décembre 2026) : six
   tuiles (sans avoir : cinq), la ligne du choix, « Autres », les frais. ── */
const touche = async (nom) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-paiement__tuiles .trv-pay')].find((x) => x.querySelector('.n')?.textContent === ${JSON.stringify(nom)}); if (b) b.click(); return !!b; })()`); await attend(400); return ok; };
const option = async (id) => { const ok = await evalue(`(() => { const b = document.querySelector('.trv-paiement__option[data-option=${JSON.stringify(id)}]'); if (b && !b.disabled) b.click(); return !!b && !b.disabled; })()`); await attend(400); return ok; };
dit('le paiement : les tuiles de la regle, en trois colonnes ; ni FedaPay en tete ni Lien WhatsApp', JSON.stringify(await textes('.trv-paiement__tuiles .trv-pay .n')) === JSON.stringify(['Espèces', 'Mobile money', 'Carte', 'Chèque', 'Autres'])
  && (await evalue(`getComputedStyle(document.querySelector('.trv-paiement__tuiles')).gridTemplateColumns.split(' ').length`)) === 3 && !(await evalue(`document.body.innerText.includes('Lien WhatsApp')`)),
  JSON.stringify(await textes('.trv-paiement__tuiles .trv-pay .n')));
/* Les Portes du paiement, V2 (10 décembre 2026) : la vente d un rendez-vous
   sans pièce propose aussi Payer par MTN et KkiaPay au Trône (les moyens du
   serveur, éprouvés par banc-les-moyens-du-serveur) ; sans rendez-vous, ils
   sont masqués. */
dit('Mobile money : rien d office ; Payer par MTN, Elle l a deja envoye, KkiaPay, puis KkiaPay deja recu', await touche('Mobile money')
  && JSON.stringify(await evalue(`[...document.querySelectorAll('.trv-paiement__option')].map((b) => b.dataset.option)`)) === JSON.stringify(['mtn', 'momopay', 'kkiapay', 'kkiapayRecu'])
  && (await evalue(`document.querySelectorAll('.trv-paiement__option.is-active').length`)) === 0 && (await evalue(`[...document.querySelectorAll('.trv-ticket__pied button')].every((b) => b.disabled)`)),
  JSON.stringify(await textes('.trv-paiement__choix')));
dit('Elle l a deja envoye : les deux comptes, rien a taper (27 dec. 2026 : la ligne se pointe ce soir) ; le compte perso va dans MoMo Prive', await option('momopay')
  && JSON.stringify(await textes('[data-trace="momo"] [data-compte-mtn]')) === JSON.stringify(['MoMoPay Maison', 'Compte MTN perso'])
  && (await evalue(`!document.querySelector('[data-trace="momo"] input') && /se pointe ce soir/.test(document.querySelector('[data-trace="momo"] [data-momo-dit="info"]')?.textContent || '')`))
  && (await evalue(`(() => { const b = document.querySelector('[data-compte-mtn="perso"]'); if (b) b.click(); return !!b; })()`)) && (await attend(500), true)
  && (await evalue(`document.querySelector('[data-caisse="caisse-dite"] select')?.value`)) === 'MoMo Privé',
  JSON.stringify([await textes('[data-trace="momo"]'), await evalue(`document.querySelector('[data-caisse="caisse-dite"] select')?.value`)]));
dit('Autres : Wave, virement, les devises, Un autre moyen, et la Reprise pour la direction', await touche('Autres')
  && JSON.stringify((await textes('.trv-paiement__option .trv-paiement__nom')).map((t) => t.replace(' · direction', ''))) === JSON.stringify(['Wave', 'Virement bancaire', 'Zelle', 'Interac', 'Revolut', 'PayPal', 'Un autre moyen', 'Reprise d’une année passée']),
  JSON.stringify(await textes('.trv-paiement__option .trv-paiement__nom')));
dit('Carte : le TPE KkiaPay propose ; le terminal dit ses frais en francs, et le bouton les compte', await touche('Carte')
  && (await evalue(`document.querySelector('.trv-paiement__option.is-active')?.dataset.option`)) === 'tpeKkiapay' && await option('terminal')
  && /\+ 575 F\. À passer au terminal : 25 575 F\./.test(plat((await textes('.trv-paiement__frais'))[0] ?? ''))
  && (await evalue(`[...document.querySelectorAll('.trv-ticket__pied button')].some((b) => /^Encaisser 25.575/.test(b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim()))`)),
  JSON.stringify([await textes('.trv-paiement__frais'), await textes('.trv-ticket__pied button')]));
dit('la date dite en clair, la direction la change', (await evalue(`!!document.querySelector('[data-caisse="date-dite"] input, [data-caisse="date-dite"] button')`)) && /Date/.test((await textes('[data-caisse="date-dite"]'))[0] ?? ''), JSON.stringify(await textes('[data-caisse="date-dite"]')));
dit('Espèces se choisit, la caisse se dit (les especes vont au tiroir « Espèces »)', await touche('Espèces')
  && (await evalue(`document.querySelector('[data-caisse="caisse-dite"] select')?.value`)) === 'Espèces' && /Les espèces vont dans la caisse « Espèces » du comptoir/.test((await textes('[data-caisse="caisse-dite"]'))[0] ?? '')
  && /Espèces : aucun frais\./.test((await textes('.trv-paiement__frais'))[0] ?? ''),
  JSON.stringify([await textes('.trv-pay'), await textes('[data-caisse="caisse-dite"]'), await textes('.trv-paiement__frais')]));
await tape('#caisse-donne', '30000');
await attend(300);
dit('elle donne 30 000 F : rendre 5 000 F', /Rendre 5 000 F/.test((await textes('.trv-rendu__rendre'))[0] ?? ''), (await textes('.trv-rendu__rendre'))[0]);
await photo('caisse-vente');

/* ── 3. ENCAISSÉ, PUIS RETOUR À LA JOURNÉE ── */
const avant = ((await lu('mnd_invoices')) ?? []).length;
dit('le seul bouton de la barre encaisse', await evalue(`(() => { const b = [...document.querySelectorAll('.trv-ticket__pied button')].find((x) => /^Encaisser 25/.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); return !!b; })()`));
/* La garde de la vente (P5, L15) relit le serveur avant d'écrire, cinq
   secondes au plus : serveur injoignable, l'écran « Encaissé » vient après.
   Les 1,5 s d'avant ne suffisaient plus (rouge sur origin/main, 3 décembre 2026). */
await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 9000);
await attend(500);
const pieces = (await lu('mnd_invoices')) ?? [];
const neuve = pieces.find((i) => i.apptId === 'ra' || (i.clientId === 'cl-a' && i.date === AUJ));
dit('l ecran « Encaissé » dit le montant ; la piece est ecrite, en especes, dans sa caisse', /25 000 F/.test((await textes('.trv-reussite__montant'))[0] ?? '') && pieces.length === avant + 1
  && neuve?.payments?.[0]?.method === 'Espèces' && neuve?.payments?.[0]?.amountXof === 25000 && neuve?.payments?.[0]?.cashbox === 'Espèces',
  JSON.stringify([await textes('.trv-reussite__montant'), neuve?.payments]));
await photo('caisse-encaisse');
dit('« Revenir à la caisse »', await clique('Revenir à la caisse', '.trv-reussite__boutons button'));
/* La carte du prochain rituel (4 novembre) demande avant de fermer une place proposée et non validée. */
await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
await attend(900);
dit('la journee a suivi : Awa est reglee, les chiffres bougent', JSON.stringify([await sous('Au comptoir'), await sous('Réglés')]) === JSON.stringify([['Bintou du banc'], ['Awa du banc', 'Dona du banc']])
  && /À encaisser8 000 F1 cliente/.test((await textes('.trv-ach-tuile'))[0]) && /Encaissé aujourd’hui33 000 F2 tickets, dont 33 000 F en espèces/.test((await textes('.trv-ach-tuile'))[1]),
  JSON.stringify([await sous('Au comptoir'), await sous('Réglés'), await textes('.trv-ach-tuile')]));

/* ── 4. QUITTER UNE VENTE NE LAISSE RIEN À LA SUIVANTE ── */
await clique('Nouvelle vente');
await attend(600);
dit('une vente sans rendez-vous s ouvre vide', (await textes('.trv-stk-fichetete__nom'))[0] === 'Nouvelle vente' && (await textes('.trv-line')).length === 0, JSON.stringify([await textes('.trv-stk-fichetete__nom'), await textes('.trv-line')]));
await tape('.trv-recherche', 'brume');
await attend(500);
dit('la case unique trouve un produit', await evalue(`(() => { const b = [...document.querySelectorAll('.trv-choix')].find((x) => x.textContent.includes('Brume du banc')); if (b) b.click(); return !!b; })()`));
await attend(500);
dit('... il entre au ticket', (await textes('.trv-line')).some((t) => t.startsWith('Brume du banc')), JSON.stringify(await textes('.trv-line')));
await clique('Revenir à la caisse', '.trv-ach-lien');
await attend(600);
dit('« Encaisser » sur Bintou', await cliqueSurLaLigne('Bintou du banc', 'Encaisser'));
dit('sa vente ne porte que son rituel, rien de la vente quittee', JSON.stringify((await textes('.trv-line')).map((t) => t.slice(0, 15))) === JSON.stringify(['Souffle du banc'])
  && /8 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''), JSON.stringify([await textes('.trv-line'), await textes('.trv-stk-fichetete__n')]));
await clique('Revenir à la caisse', '.trv-ach-lien');
await attend(600);

/* ── 5. LES RESTES DUS ── */
await clique('Voir');
await attend(700);
dit('les restes dus, le plus ancien d abord : un rituel jamais encaisse, le reste d une facture', JSON.stringify(await textes('.trv-jour-ligne--reste .trv-stk-nom')) === JSON.stringify(['Estelle du banc', 'Chantal du banc'])
  /* Le reste d'une facture s'encaisse d'ici aussi (Portes, V4, M09, 10 décembre 2026) : « Encaisser le reste », puis « La facture ». */
  && /Jamais encaissé · 8 000 FEncaisser 8 000 FLe point$/.test(await ligneDe('Estelle du banc')) && /F-2026-0280.*20 000 FReste 8 000 FEncaisser le resteLa factureLe point$/.test(await ligneDe('Chantal du banc')),
  `${await ligneDe('Estelle du banc')} | ${await ligneDe('Chantal du banc')}`);
await photo('caisse-restes');
dit('« Encaisser » un rituel ancien ouvre sa vente', await cliqueSurLaLigne('Estelle du banc', 'Encaisser') && (await textes('.trv-stk-fichetete__nom'))[0] === 'Estelle du banc'
  && (await textes('.trv-line')).some((t) => t.startsWith('Souffle du banc')), JSON.stringify([await textes('.trv-stk-fichetete__nom'), await textes('.trv-line')]));
await clique('Revenir à la caisse', '.trv-ach-lien');
await attend(600);

/* ── 6. PLUS ── */
await evalue(`[...document.querySelectorAll('.trv-ach-plus .trv-ach-lien')][0]?.click()`);
await attend(600);
const liens = await textes('.trv-lien-journee .trv-linkbtn');
dit('« Plus » : les factures, la journee et la cloture, les pourboires ; la depense en une phrase', liens.length === 3 && /Factures et devis/.test(liens[0]) && /Finances › La journée/.test(liens[1]) && /Les pourboires/.test(liens[2])
  && (await evalue(`document.body.innerText.includes('Revenir à la caisse')`)), JSON.stringify(liens));
await photo('caisse-plus');
await clique('Revenir à la caisse', '.trv-ach-lien');
await attend(500);

/* ── 7. AU TÉLÉPHONE ── */
const deborde = async () => evalue(`(() => { const z = document.querySelector('.trv-ach, .trv-vente'); return z ? [...z.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length : -1; })()`);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(800);
dit('au telephone, rien ne deborde dans la journee', (await deborde()) === 0, String(await deborde()));
await cliqueSurLaLigne('Bintou du banc', 'Encaisser');
await attend(600);
dit('au telephone, les blocs s empilent, la barre du pouce garde le bouton', (await deborde()) === 0
  && (await evalue(`(() => { const b = [...document.querySelectorAll('.trv-vente__bloc')].map((x) => Math.round(x.getBoundingClientRect().left)); return b.length === 6 && b.every((x) => x === b[0]); })()`))
  && (await evalue(`(() => { const t = document.querySelector('.trv-totalbar'); return !!t && getComputedStyle(t).position === 'fixed'; })()`)), String(await deborde()));
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await photo('caisse-telephone', 390, 844, true);

/* ── 8. AU BUREAU, SANS DÉFILEMENT GLOBAL (25 décembre 2026, la caisse compacte) ──
   À 1366 × 768 et à 1920 × 1080, la vente ouverte tient dans l'écran : le
   lecteur de la page n'a rien à faire défiler, le ticket défile dans son
   bloc, la barre du règlement colle au bas, aucun « Suivant », et les
   pourcentages de remise de ligne ne sont pas affichés en permanence. */
const defilementGlobal = () => evalue(`(() => { const c = document.querySelector('.tr-content'); return c ? c.scrollHeight - c.clientHeight : -1; })()`);
/* Ce qui prend la hauteur, pour lire un échec : chaque enfant du lecteur, chaque bloc. */
const mesures = () => evalue(`(() => { const h = (e) => Math.round(e.getBoundingClientRect().height); const inner = document.querySelector('.tr-content__inner'); const cs = inner ? getComputedStyle(inner) : null; return JSON.stringify({ lecteur: document.querySelector('.tr-content')?.clientHeight, inner: inner ? h(inner) : null, marges: cs ? [cs.paddingTop, cs.paddingBottom] : null, enfants: inner ? [...inner.children].map((e) => (e.className || e.tagName).toString().slice(0, 24) + ':' + h(e)) : [], vente: [...(document.querySelector('.trv-vente')?.children ?? [])].map((e) => (e.className || e.tagName).toString().slice(0, 24) + ':' + h(e)), blocs: [...document.querySelectorAll('.trv-vente__bloc')].map((e) => (e.id || e.querySelector('.trv-stk-bloc__t')?.textContent || '?') + ':' + h(e)) }); })()`);
for (const [l, h] of [[1366, 768], [1920, 1080]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: 1, mobile: false });
  await attend(700);
  const trop = await defilementGlobal();
  dit(`a ${l} x ${h}, la vente tient sans defilement global`, trop <= 0 && (await deborde()) === 0, `${trop} px de trop · ${await mesures()}`);
  dit(`a ${l} x ${h}, le reglement colle au bas et un seul Net a payer se lit hors de la barre`,
    (await evalue(`(() => { const p = document.querySelector('.trv-ticket__pied'); if (!p) return false; const r = p.getBoundingClientRect(); return getComputedStyle(p).position === 'sticky' && r.bottom <= window.innerHeight + 1 && r.bottom > window.innerHeight - 120; })()`))
    && (await evalue(`document.querySelectorAll('.trv-net').length`)) === 0 && !(await evalue(`!!document.querySelector('[data-caisse^="vers-le-"]')`)));
  dit(`a ${l} x ${h}, les taux de remise de ligne ne sont pas affiches en permanence`,
    await evalue(`[...document.querySelectorAll('.trv-line__disc')].every((d) => getComputedStyle(d).display === 'none')`));
  await photo(`caisse-bureau-${l}x${h}`, l, h, false);
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLa Caisse simplifiee tient : la journee, une vente en quatre blocs, le retour, les restes dus, Plus.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
