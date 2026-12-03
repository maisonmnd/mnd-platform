/* LE BANC DE LA PIÈCE REPRISE — `node scripts/banc-la-piece-reprise.mjs [dossier des captures]`.

   3 décembre 2026, les Portes du paiement, V3 (P9 au comptoir, écran F de la
   maquette RL9nsdpE…). `verifie-la-piece-reprise` éprouve la règle ; ce banc
   construit le VRAI Trône (serveur Supabase injoignable), l'ouvre dans un vrai
   Chrome avec une session gardée et une journée inventée, et joue la vente :
     1. un rituel réglé en partie (15 000 F reçus par MTN sur sa pièce) s'ouvre
        depuis la journée dans la VENTE, pas dans la fenêtre : ses lignes
        figées, « Déjà reçu », le reste ; le second versement s'inscrit sur la
        MÊME pièce, qui passe payée, et il reste une seule pièce ;
     2. le tiers d'un Moment : une ligne, sans remise, le plan de ses venues,
        « Encaisser 25 000 F · le tiers » ; sa pièce neuve au jour du rituel ;
     3. l'acompte : la case « reçu et vérifié » le déduit, il s'écrit une fois,
        daté du jour où il a été reconnu ; sur la pièce de « Terminer la
        séance », il monte une fois ;
     4. au téléphone (390 px) : rien ne déborde ; un paiement en partie,
        « Encaisser 10 000 F · il restera 10 000 F », la pièce reste envoyée,
        toujours seule.
   L'horloge est figée au mercredi 2 décembre 2026, 11 h à Cotonou. Toutes les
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-reprise-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-reprise-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-reprise-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
/* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL : un port tiré au hasard
   tombait parfois sur le Chrome d'un autre banc lancé par une autre session. */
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
const UID = 'u-banc-reprise';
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
const AUJ = '2026-12-02';
const SV = (sid, nom, prix, duree) => ({ id: sid, categoryId: '', name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const CL = (cid, nom) => ({ id: cid, branchId: M, name: nom, phone: '', city: '', persona: '', since: '2025-01-10', segments: [] });
const RDV = (rid, cid, heure, statut, sids, prix, x = {}) => ({ id: rid, branchId: M, clientId: cid, serviceIds: sids, date: AUJ, time: heure, status: statut, master: 'Expert', priceXof: prix, ...x });
const LIGNE = (lid, label, unit) => ({ id: lid, qty: 1, label, unitXof: unit, discountPct: 0 });
const MOMENT = (rang) => ({ planId: 'plan-banc', rang, total: 75000, tiers: [25000, 25000, 25000] });
const FORFAIT = (rang) => ({ nom: `Le Moment en trois venues · venue ${rang} sur 3`, totalXof: 25000, baseXof: 25000, poseAt: '2026-11-04' });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-p', 'Pauline du banc'), CL('cl-m', 'Mireille du banc'), CL('cl-h', 'Honorine du banc'), CL('cl-t', 'Thea du banc'), CL('cl-q', 'Quiterie du banc'), CL('cl-n', 'Nadia du banc')],
  'trone::mnd_catalog_services': [SV('sv-sig', 'Rituel Signature du banc', 30000, 90), SV('sv-soin', 'Soin profond du banc', 10000, 30), SV('sv-solo', 'Rituel seul du banc', 35000, 90)],
  'trone::mnd_catalog_products': [{ id: 'pr-brume', categoryId: 'home-rituals', name: 'Brume du banc', priceXof: 6000, stock: 5, order: 1 }],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [
    /* 1. Réglé en partie : 15 000 F reçus par MTN, au carnet comme sur sa pièce. */
    RDV('rp', 'cl-p', '09:00', 'honoré', ['sv-sig', 'sv-soin'], 40000, { invoiceId: 'inv-p', paidXof: 15000,
      payments: [{ id: 'ip-mtn-1', amountXof: 15000, method: 'MTN Collection', date: '2026-12-01', cashbox: 'MTN Collection', invoiceId: 'inv-p' }] }),
    /* 2. Le Moment en trois venues : la première réglée, la deuxième aujourd'hui, la troisième en janvier. */
    RDV('rm1', 'cl-m', '10:00', 'honoré', ['sv-sig'], undefined, { date: '2026-11-04', momentEnTrois: MOMENT(1), forfait: FORFAIT(1), paidXof: 25000,
      payments: [{ id: 'pm1', amountXof: 25000, method: 'Espèces', date: '2026-11-04', invoiceId: 'inv-m1' }], invoiceId: 'inv-m1' }),
    RDV('rm', 'cl-m', '10:00', 'honoré', ['sv-sig'], undefined, { momentEnTrois: MOMENT(2), forfait: FORFAIT(2) }),
    RDV('rm3', 'cl-m', '10:00', 'confirmé', ['sv-sig'], undefined, { date: '2027-01-06', momentEnTrois: MOMENT(3), forfait: FORFAIT(3) }),
    /* 3. L'acompte demandé à la réservation, pas encore vérifié. */
    RDV('rh', 'cl-h', '10:30', 'honoré', ['sv-solo'], 35000, { depositXof: 10000 }),
    /* 3 bis. L'acompte vérifié, et la pièce de « Terminer la séance » qui ne le porte pas. */
    RDV('rt', 'cl-t', '08:30', 'honoré', ['sv-solo'], 35000, { depositXof: 10000, depositConfirmed: true, depositConfirmedAt: '2026-11-28T09:00:00.000Z', invoiceId: 'inv-t' }),
    /* 3 ter. Sans pièce : sa pièce naîtra ailleurs pendant la vente. */
    RDV('rn', 'cl-n', '11:30', 'honoré', ['sv-sig'], 30000),
    /* 4. Au téléphone : réglé en partie, 20 000 F restent. */
    RDV('rq', 'cl-q', '11:00', 'honoré', ['sv-sig'], 30000, { invoiceId: 'inv-q', paidXof: 10000,
      payments: [{ id: 'ip-q1', amountXof: 10000, method: 'Espèces', date: '2026-12-01', cashbox: 'Caisse du banc', invoiceId: 'inv-q' }] }),
  ],
  'trone::mnd_invoices': [
    { id: 'inv-p', branchId: M, kind: 'facture', number: 'F-2026-1210', status: 'envoyée', date: AUJ, clientId: 'cl-p', apptId: 'rp',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 30000), LIGNE('l2', 'Soin profond du banc', 10000)],
      payments: [{ id: 'ip-mtn-1', amountXof: 15000, method: 'MTN Collection', date: '2026-12-01', cashbox: 'MTN Collection', time: '09:12' }], payment: 'MTN Collection', cashbox: 'MTN Collection', globalDiscountPct: 0 },
    { id: 'inv-m1', branchId: M, kind: 'facture', number: 'F-2026-1101', status: 'payée', date: '2026-11-04', clientId: 'cl-m', apptId: 'rm1',
      lines: [LIGNE('l1', 'Le Moment en trois venues · venue 1 sur 3', 25000)], payments: [{ id: 'pm1', amountXof: 25000, method: 'Espèces', date: '2026-11-04' }], globalDiscountPct: 0 },
    { id: 'inv-t', branchId: M, kind: 'facture', number: 'MND-0101', status: 'envoyée', date: AUJ, clientId: 'cl-t', apptId: 'rt',
      lines: [LIGNE('l1', 'Rituel seul du banc', 35000)], payments: [], globalDiscountPct: 0 },
    { id: 'inv-q', branchId: M, kind: 'facture', number: 'F-2026-1220', status: 'envoyée', date: AUJ, clientId: 'cl-q', apptId: 'rq',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 30000)], payments: [{ id: 'ip-q1', amountXof: 10000, method: 'Espèces', date: '2026-12-01', cashbox: 'Caisse du banc' }], globalDiscountPct: 0 },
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
const cliqueSurLaLigne = async (nom, libelle) => { const ok = await evalue(`(() => { const l = [...document.querySelectorAll('.trv-jour-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)}); const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = l && [...l.querySelectorAll('button')].find((x) => dit(x) === ${JSON.stringify(libelle)} || dit(x).startsWith(${JSON.stringify(libelle + ' ')})); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
const attendQue = async (expr, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
const touche = async (nom) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-paiement__tuiles .trv-pay')].find((x) => x.querySelector('.n')?.textContent === ${JSON.stringify(nom)}); if (b) b.click(); return !!b; })()`); await attend(400); return ok; };
const boutonDuPied = () => evalue(`[...document.querySelectorAll('.trv-ticket__pied button')].map((b) => b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim())[0] ?? ''`);
const encaisse = async (motif) => {
  const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-ticket__pied button')].find((x) => ${motif}.test(x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim()) && !x.disabled); if (b) b.click(); return !!b; })()`);
  /* La garde de la vente relit le serveur (cinq secondes au plus) avant d'écrire. */
  await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 9000);
  await attend(500);
  return ok;
};
const fenetreOuverte = () => evalue(`!!document.querySelector('[role="dialog"]') || document.body.innerText.includes('Comment elle paie')`);
const sortDeEncaisse = async () => {
  await clique('Revenir à la caisse', '.trv-reussite__boutons button');
  await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
  await attend(700);
};
const piecesDe = async (rdv) => ((await lu('mnd_invoices')) ?? []).filter((i) => i.apptId === rdv);
const rdvDe = async (rid) => ((await lu('mnd_appointments')) ?? []).find((a) => a.id === rid);

await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/caisse');
await attend(1500);

/* ── 1. UN RITUEL RÉGLÉ EN PARTIE REÇOIT SON SECOND VERSEMENT, SUR LA MÊME PIÈCE ── */
const ouvertParLaLigne = await cliqueSurLaLigne('Pauline du banc', 'Encaisser');
if (!ouvertParLaLigne) await ouvre('#/caisse?rdv=rp');
await attendQue(`!!document.querySelector('[data-caisse="piece-reprise"]')`);
dit('la ligne du rituel regle en partie ouvre sa VENTE, pas la fenetre', (await evalue(`!!document.querySelector('[data-caisse="piece-reprise"][data-reprise="piece"]')`)) && !(await fenetreOuverte()),
  `par la ligne : ${ouvertParLaLigne}`);
const reprise = plat((await textes('[data-caisse="piece-reprise"]'))[0]);
dit('ses lignes figees sur sa piece, Deja recu en clair, le reste', /Rituel Signature du banc30 000 F/.test(reprise) && /Soin profond du banc10 000 F/.test(reprise)
  && /Figées sur sa pièce F-2026-1210/.test(reprise) && /Déjà reçu/.test(reprise) && /MTN Collection · MTN Collection15 000 F/.test(reprise) && /Reste25 000 F/.test(reprise)
  && /aucune pièce jumelle/.test(reprise), reprise);
dit('a payer : 25 000 F ; aucune prestation reposee au ticket', /25 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? '') && (await textes('.trv-line')).length === 0,
  JSON.stringify([await textes('.trv-stk-fichetete__n'), await textes('.trv-line')]));
dit('les remises sur tout, manuelle et a son nom ne s offrent pas sur un rituel fige (elles seraient sans effet)', (await evalue(`!!document.querySelector('[data-caisse="remises-du-rituel-fige"]')`))
  && !(await evalue(`document.body.innerText.includes('Remise globale facture') || document.body.innerText.includes('Remise manuelle')`)));
await photo('reprise-bureau');
/* Sur un rituel figé, la Gamme seule (relecture du contradicteur) : le catalogue grise les prestations, laisse les produits. */
await evalue(`document.querySelector('.trv-catall')?.click(); true`);
await attend(400);
await evalue(`[...document.querySelectorAll('.trv-catgroup__head')].forEach((h) => { if (!h.parentElement.querySelector('.trv-pick')) h.click(); }); true`);
await attend(500);
const picks = await evalue(`[...document.querySelectorAll('.trv-pick')].map((b) => [b.querySelector('.n')?.firstChild?.textContent ?? '', b.disabled])`) ?? [];
const pick = (n) => picks.find((p) => p[0] === n);
dit('sur la piece reprise, le catalogue grise les prestations et laisse la Gamme ; la raison se lit', pick('Rituel Signature du banc')?.[1] === true && pick('Soin profond du banc')?.[1] === true
  && pick('Brume du banc')?.[1] === false && (await evalue(`!!document.querySelector('[data-caisse="gamme-seule"]')`)), JSON.stringify(picks));
await touche('Espèces');
dit('le bouton : Encaisser 25 000 F', /^Encaisser 25 000 F$/.test(await boutonDuPied()), await boutonDuPied());
const nbAvant = ((await lu('mnd_invoices')) ?? []).length;
dit('on encaisse', await encaisse('/^Encaisser 25/'));
const piecesP = await piecesDe('rp');
const pieceP = piecesP[0];
dit('une seule piece : la meme, payee, son numero et sa date, l ancien versement puis le nouveau', ((await lu('mnd_invoices')) ?? []).length === nbAvant && piecesP.length === 1
  && pieceP?.id === 'inv-p' && pieceP?.status === 'payée' && pieceP?.number === 'F-2026-1210' && pieceP?.date === AUJ
  && JSON.stringify(pieceP?.payments?.map((p) => [p.method, p.amountXof])) === JSON.stringify([['MTN Collection', 15000], ['Espèces', 25000]]),
  JSON.stringify([((await lu('mnd_invoices')) ?? []).length - nbAvant, piecesP.map((p) => [p.id, p.status, p.payments?.map((v) => [v.method, v.amountXof])])]));
const rdvP = await rdvDe('rp');
dit('le rendez-vous : paidXof 40 000 F, sa ligne de carnet nomme la piece', rdvP?.paidXof === 40000 && rdvP?.invoiceId === 'inv-p'
  && JSON.stringify(rdvP?.payments?.map((p) => [p.amountXof, p.invoiceId])) === JSON.stringify([[15000, 'inv-p'], [25000, 'inv-p']]),
  JSON.stringify([rdvP?.paidXof, rdvP?.payments]));
dit('« Encaisse » dit la piece', /sur la pièce F-2026-1210/.test(plat((await textes('.trv-reussite'))[0])), plat((await textes('.trv-reussite p'))[0]));
await sortDeEncaisse();

/* ── 2. LE TIERS D'UN MOMENT ── */
await ouvre('#/caisse?rdv=rm');
await attendQue(`!!document.querySelector('[data-caisse="piece-reprise"]')`);
const moment = plat((await textes('[data-caisse="piece-reprise"]'))[0]);
dit('le Moment : une ligne, sa part, sans remise, et le plan de ses venues', (await evalue(`!!document.querySelector('[data-caisse="piece-reprise"][data-reprise="moment"]')`))
  && /Le Moment en trois venues · venue 2 sur 3/.test(moment) && !/Remise/.test(moment)
  && (await evalue(`document.querySelectorAll('[data-caisse="plan-du-moment"] .trv-reprise__ligne').length`)) === 3 && /25 000 F · à encaisser/.test(moment) && /25 000 F · réglé/.test(moment),
  moment);
await touche('Espèces');
dit('le bouton : « Encaisser 25 000 F · le tiers » (M06)', /^Encaisser 25 000 F · le tiers$/.test(await boutonDuPied()), await boutonDuPied());
await photo('moment-bureau');
dit('on encaisse le tiers', await encaisse('/^Encaisser 25 000 F · le tiers/'));
const piecesM = await piecesDe('rm');
dit('sa piece : une, neuve, une ligne a 25 000 F, aucune remise, au jour du rituel, payee', piecesM.length === 1 && piecesM[0].lines?.length === 1 && piecesM[0].lines[0].unitXof === 25000
  && !piecesM[0].globalDiscountXof && piecesM[0].date === AUJ && piecesM[0].status === 'payée' && (await rdvDe('rm'))?.invoiceId === piecesM[0].id,
  JSON.stringify(piecesM.map((p) => [p.lines, p.globalDiscountXof, p.date, p.status])));
await sortDeEncaisse();

/* ── 3. L'ACOMPTE ── */
await ouvre('#/caisse?rdv=rh');
await attendQue(`!!document.querySelector('[data-caisse="acompte-a-verifier"]')`);
dit('l acompte demande se propose a verifier ; tant qu il ne l est pas, 35 000 F', /35 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''), JSON.stringify(await textes('[data-caisse="acompte-a-verifier"]')));
await evalue(`document.querySelector('[data-caisse="acompte-a-verifier"] input')?.click()`);
await attend(500);
dit('coche « recu et verifie » : il se deduit, 25 000 F', /25 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''), JSON.stringify(await textes('.trv-stk-fichetete__n')));
await touche('Espèces');
await photo('acompte-bureau');
dit('on encaisse', await encaisse('/^Encaisser 25/'));
const pieceH = (await piecesDe('rh'))[0] ?? ((await lu('mnd_invoices')) ?? []).find((i) => i.clientId === 'cl-h');
const rdvH = await rdvDe('rh');
dit('l acompte : une fois sur la piece, date du jour ou il a ete reconnu ; le rendez-vous le dit verifie', pieceH?.status === 'payée'
  && JSON.stringify(pieceH?.payments?.map((p) => [p.method, p.amountXof, p.date])) === JSON.stringify([['Acompte', 10000, AUJ], ['Espèces', 25000, AUJ]])
  && rdvH?.depositConfirmed === true && String(rdvH?.depositConfirmedAt ?? '').slice(0, 10) === AUJ && rdvH?.paidXof === 25000,
  JSON.stringify([pieceH?.payments, rdvH?.depositConfirmed, rdvH?.depositConfirmedAt, rdvH?.paidXof]));
await sortDeEncaisse();
await ouvre('#/caisse?rdv=rt');
await attendQue(`!!document.querySelector('[data-caisse="piece-reprise"]')`);
const fin = plat((await textes('[data-caisse="piece-reprise"]'))[0]);
dit('la piece de « Terminer la seance » : l acompte verifie y monte, une fois ; 25 000 F a payer', /Acompte vérifié, inscrit sur la pièce10 000 F/.test(fin) && /Reste25 000 F/.test(fin)
  && /25 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''), fin);
await touche('Espèces');
dit('on encaisse', await encaisse('/^Encaisser 25/'));
const piecesT = await piecesDe('rt');
dit('... la meme piece, payee : l acompte a sa date (28 nov.), puis les especes', piecesT.length === 1 && piecesT[0].id === 'inv-t' && piecesT[0].status === 'payée'
  && JSON.stringify(piecesT[0].payments?.map((p) => [p.method, p.amountXof, p.date])) === JSON.stringify([['Acompte', 10000, '2026-11-28'], ['Espèces', 25000, AUJ]]),
  JSON.stringify(piecesT.map((p) => [p.id, p.status, p.payments])));
await sortDeEncaisse();

/* ── 3 ter. UNE PIÈCE QUI NAÎT PENDANT LA VENTE (relecture du contradicteur) ──
   Le rituel n'a pas de pièce : ses prestations entrent au ticket. Un autre
   poste écrit sa pièce (« Terminer la séance ») : l'onglet l'apprend par le
   stockage, les prestations quittent le ticket, la vente reprend la pièce,
   et rien n'est payé deux fois. */
await ouvre('#/caisse?rdv=rn');
await attendQue(`document.querySelectorAll('.trv-line').length > 0`);
dit('un rituel sans piece : ses prestations au ticket, 30 000 F', (await textes('.trv-line')).length === 1 && /30 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''),
  JSON.stringify([await textes('.trv-line'), await textes('.trv-stk-fichetete__n')]));
const pieceNee = { id: 'inv-n', branchId: M, kind: 'facture', number: 'MND-0400', status: 'envoyée', date: AUJ, clientId: 'cl-n', apptId: 'rn',
  lines: [LIGNE('l1', 'Rituel Signature du banc', 30000)], payments: [], globalDiscountPct: 0 };
await evalue(`(() => {
  const v = JSON.stringify([${JSON.stringify(pieceNee)}, ...JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')]);
  localStorage.setItem('trone::mnd_invoices', v);
  window.dispatchEvent(new StorageEvent('storage', { key: 'trone::mnd_invoices', newValue: v }));
  return true;
})()`);
await attendQue(`!!document.querySelector('[data-caisse="piece-nee"]')`);
const nee = plat((await textes('[data-caisse="piece-reprise"]'))[0]);
dit('sa piece nait ailleurs : les prestations quittent le ticket, la vente reprend la piece et le dit ; 30 000 F, pas 60 000 F',
  (await textes('.trv-line')).length === 0 && /La pièce MND-0400 de ce rituel vient de naître/.test(nee) && /Figées sur sa pièce MND-0400/.test(nee)
  && /30 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? '') && !/60 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? ''),
  JSON.stringify([nee, await textes('.trv-line'), await textes('.trv-stk-fichetete__n')]));
await touche('Espèces');
dit('on encaisse', await encaisse('/^Encaisser 30/'));
const piecesN = await piecesDe('rn');
dit('... une seule piece, celle qui est nee, payee de 30 000 F ; le rendez-vous la nomme', piecesN.length === 1 && piecesN[0].id === 'inv-n' && piecesN[0].status === 'payée'
  && (piecesN[0].payments ?? []).reduce((n, p) => n + p.amountXof, 0) === 30000 && (await rdvDe('rn'))?.invoiceId === 'inv-n' && (await rdvDe('rn'))?.paidXof === 30000,
  JSON.stringify([piecesN.map((p) => [p.id, p.status, p.payments?.map((v) => v.amountXof)]), (await rdvDe('rn'))?.paidXof]));
await sortDeEncaisse();

/* ── 4. AU TÉLÉPHONE : LE PAIEMENT EN PARTIE ── */
const deborde = async () => evalue(`(() => { const z = document.querySelector('.trv-ach, .trv-vente'); return z ? [...z.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > Math.min(window.innerWidth, document.documentElement.clientWidth, 390) + 1).length : -1; })()`);
/** Ce qui déborde, dit : la balise, sa classe, son texte. */
const quiDeborde = async () => JSON.stringify(await evalue(`(() => { const z = document.querySelector('.trv-ach, .trv-vente'); return z ? [...z.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > Math.min(window.innerWidth, document.documentElement.clientWidth, 390) + 1).slice(0, 6).map((e) => e.tagName + '.' + String(e.className).slice(0, 40) + ':' + Math.round(e.getBoundingClientRect().right) + ':' + (e.textContent || '').slice(0, 30)) : []; })()`));
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(800);
await ouvre('#/caisse?rdv=rq');
await attendQue(`!!document.querySelector('[data-caisse="piece-reprise"]')`);
dit('au telephone, la piece reprise se lit, rien ne deborde', (await deborde()) === 0 && /Reste20 000 F/.test(plat((await textes('[data-caisse="piece-reprise"]'))[0])), await quiDeborde());
await touche('Espèces');
await tape('#caisse-donne', '10000');
await attend(400);
dit('elle ne donne que 10 000 F : sa part en especes', await clique('Encaisser ses 10 000 F en espèces, le reste par un autre moyen'));
await attend(400);
const partiel = plat((await textes('[data-caisse="paiement-en-partie"] button'))[0]);
dit('le paiement en partie : « Encaisser 10 000 F · il restera 10 000 F »', /^Encaisser 10 000 F · il restera 10 000 F$/.test(partiel), partiel);
/* Le bouton en partie dit deux montants : il passe à la ligne, il n'élargit pas la vente. */
dit('... au telephone, sa part posee et ce bouton ne debordent pas', (await deborde()) === 0
  && (await evalue('document.documentElement.scrollWidth')) <= 391, `${await quiDeborde()} · ${await evalue('document.documentElement.scrollWidth')}`);
await photo('partiel-telephone', 390, 844, true);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await evalue(`document.querySelector('[data-caisse="paiement-en-partie"] button')?.click()`);
await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 9000);
await attend(500);
const piecesQ = await piecesDe('rq');
dit('... une seule piece, toujours envoyee, 20 000 F recus, 10 000 F restent ; le rendez-vous suit', piecesQ.length === 1 && piecesQ[0].id === 'inv-q' && piecesQ[0].status === 'envoyée'
  && (piecesQ[0].payments ?? []).reduce((n, p) => n + p.amountXof, 0) === 20000 && (await rdvDe('rq'))?.paidXof === 20000
  && /il reste 10 000 F sur la pièce/.test(plat((await textes('.trv-reussite p'))[0])),
  JSON.stringify([piecesQ.map((p) => [p.id, p.status, p.payments?.map((v) => v.amountXof)]), (await rdvDe('rq'))?.paidXof, plat((await textes('.trv-reussite p'))[0])]));
dit('au telephone, « Encaisse » ne deborde pas', (await deborde()) === 0, String(await deborde()));
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });

dit('la fenetre « Encaisser le rituel » ne s est jamais ouverte', !(await fenetreOuverte()));
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLa piece reprise tient : une seule piece, le tiers d un Moment, l acompte, le paiement en partie.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
