/* LE BANC DU RESTE D'UNE FACTURE — `node scripts/banc-le-reste-d-une-facture.mjs [dossier des captures]`.

   10 décembre 2026, les Portes du paiement, V4 (P7, écran E de la maquette
   RL9nsdpE…, M09, M12). `verifie-le-reste-d-une-facture` éprouve la règle ; ce
   banc construit le VRAI Trône (serveur Supabase injoignable), l'ouvre dans un
   vrai Chrome avec une session gardée et des données inventées, et joue :
     1. La journée › Restes dus › « Encaisser le reste » d'une facture sans
        rendez-vous : la vente verrouillée sur « Reste de la facture N° », sans
        catalogue ni remise ; elle donne 5 000 F en espèces, le paiement en
        partie « Encaisser 5 000 F · il restera 10 000 F » : la MÊME pièce,
        envoyée, deux versements ; puis le reste, « Encaissé », la pièce payée,
        « Revenir à la caisse » ;
     2. Comptes › Les avoirs › Impayés › « Solder par l'avoir » : la vente sur
        la tuile Avoir, « Encaisser par avoir · 10 000 F » ; le versement
        « Avoir » daté du jour, avoirXof, le mouvement « usage » qui nomme la
        pièce ; « Retour aux comptes » ramène à Comptes ;
     3. Factures › la pièce › « Encaisser le reste » ouvre la vente ; « Retour
        à la facture » ramène à la facture.
   L'horloge est figée au jeudi 10 décembre 2026, 11 h à Cotonou. Toutes les
   données sont inventées. À lancer SEUL (jamais pendant un --prouve). */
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-reste-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-reste-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-reste-chrome-'));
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
const INSTANT = Date.UTC(2026, 11, 10, 10, 0, 0);
const UID = 'u-banc-reste';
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
const photo = async (nom) => {
  if (!captures) return;
  await attend(600);
  const img = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64'));
};

/* ── LES DONNÉES INVENTÉES ── */
const M = 'maison';
const AUJ = '2026-12-10';
const CL = (cid, nom) => ({ id: cid, branchId: M, name: nom, phone: '', city: '', persona: '', since: '2025-01-10', segments: [] });
const LIGNE = (lid, label, unit) => ({ id: lid, qty: 1, label, unitXof: unit, discountPct: 0 });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-s', 'Sabine du banc'), CL('cl-r', 'Rosine du banc'), CL('cl-f', 'Fabienne du banc')],
  'trone::mnd_catalog_services': [{ id: 'sv-sig', categoryId: '', name: 'Rituel Signature du banc', palier: 'Fondation', priceXof: 20000, durationMin: 90, hidePrice: false, sessions: 1, order: 1 }],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [],
  'trone::mnd_families': [],
  /* Rosine porte 40 000 F d'avoir individuel. */
  'trone::mnd_credits': [{ id: 'cm-1', branchId: M, holderType: 'client', holderId: 'cl-r', kind: 'depot', amountXof: 40000, date: '2026-11-15' }],
  'trone::mnd_invoices': [
    /* 1. Sabine : une facture hors rendez-vous de 20 000 F, 5 000 F reçus le 5. */
    { id: 'inv-s', branchId: M, kind: 'facture', number: 'F-2026-1230', status: 'envoyée', date: '2026-12-05', clientId: 'cl-s',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 20000)], payments: [{ id: 'ip-s1', amountXof: 5000, method: 'Espèces', date: '2026-12-05', cashbox: 'Caisse du banc' }], payment: 'Espèces', cashbox: 'Caisse du banc', globalDiscountPct: 0 },
    /* 2. Rosine : 10 000 F restent sur sa facture, et 40 000 F d'avoir. */
    { id: 'inv-r', branchId: M, kind: 'facture', number: 'F-2026-1231', status: 'envoyée', date: '2026-12-01', clientId: 'cl-r',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 20000)], payments: [{ id: 'ip-r1', amountXof: 10000, method: 'MTN MoMo', date: '2026-12-01', cashbox: 'MTN MoMoPay' }], payment: 'MTN MoMo', cashbox: 'MTN MoMoPay', globalDiscountPct: 0 },
    /* 3. Fabienne : une facture entière encore due. */
    { id: 'inv-f', branchId: M, kind: 'facture', number: 'F-2026-1232', status: 'envoyée', date: '2026-12-08', clientId: 'cl-f',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 20000)], payments: [], globalDiscountPct: 0 },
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
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => (dit(x) === ${JSON.stringify(libelle)} || dit(x).startsWith(${JSON.stringify(libelle)})) && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(600); return ok; };
const cliqueSurLaLigne = async (nom, libelle) => { const ok = await evalue(`(() => { const l = [...document.querySelectorAll('.trv-jour-ligne')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === ${JSON.stringify(nom)}); const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = l && [...l.querySelectorAll('button')].find((x) => dit(x) === ${JSON.stringify(libelle)}); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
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
const pieceLue = async (pid) => ((await lu('mnd_invoices')) ?? []).find((i) => i.id === pid);
const hash = () => evalue('location.hash');

await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);

/* ── 1. LA JOURNÉE › RESTES DUS › « ENCAISSER LE RESTE » ── */
await ouvre('#/caisse');
await attend(1500);
dit('la journee s ouvre, les restes dus comptent les trois factures', await clique('Voir', '.trv-ach-tuile button') && (await attendQue(`document.querySelectorAll('.trv-jour-ligne--reste').length === 3`)),
  JSON.stringify(await textes('.trv-jour-ligne--reste .trv-stk-nom')));
const ligneS = plat((await evalue(`[...document.querySelectorAll('.trv-jour-ligne--reste')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === 'Sabine du banc')?.textContent`)) ?? '');
dit('la ligne d une facture dit « Encaisser le reste », puis « La facture » ; plus d « Ouvrir la facture »', /Reste 15 000 FEncaisser le resteLa factureLe point$/.test(ligneS) && !/Ouvrir la facture/.test(ligneS), ligneS);
await photo('restes-dus');
dit('« Encaisser le reste » ouvre la VENTE, verrouillee sur la facture', await cliqueSurLaLigne('Sabine du banc', 'Encaisser le reste')
  && (await attendQue(`!!document.querySelector('[data-caisse="reste-de-la-piece"][data-piece="inv-s"]')`)), await hash());
const reste = plat((await textes('[data-caisse="reste-de-la-piece"]'))[0]);
dit('une ligne « Reste de la facture F-2026-1230 15 000 F », Deja recu 5 000 F, le reste, aucune piece jumelle',
  /Reste de la facture F-2026-123015 000 F/.test(reste) && /Déjà reçu/.test(reste) && /Espèces · Caisse du banc5 000 F/.test(reste) && /Reste15 000 F/.test(reste) && /aucune pièce jumelle/.test(reste), reste);
dit('a payer 15 000 F ; ni catalogue, ni remises, ni Gamme ; la cliente ne change pas ; le bloc dit « la facture »',
  /15 000 F/.test((await textes('.trv-stk-fichetete__n'))[0] ?? '') && !(await evalue(`!!document.querySelector('.trv-pos-offre')`))
  && !(await evalue(`document.body.innerText.includes('Remise globale facture') || document.body.innerText.includes('Toute la Gamme')`))
  && (await evalue(`[...document.querySelectorAll('.trv-stk-bloc__t')].map((x) => x.textContent)`) ?? []).join('|') === 'Elle|Ce qu’elle prend|Le pourboire|Le paiement'
  && (await evalue(`[...document.querySelectorAll('.trv-etape__etat')].some((x) => x.textContent === 'la facture')`))
  && (await evalue(`!![...document.querySelectorAll('fieldset.trv-vente__corps')].find((f) => f.disabled && f.textContent.includes('Sabine du banc'))`)),
  JSON.stringify([await textes('.trv-stk-fichetete__n'), await evalue(`[...document.querySelectorAll('.trv-stk-bloc__t')].map((x) => x.textContent)`), await textes('.trv-etape__etat')]));
dit('les moyens du serveur sont masques (aucun rendez-vous) ; le lien Regler aussi', !(await evalue(`!!document.querySelector('[data-caisse="lien-regler"]')`))
  && !(await evalue(`document.body.innerText.includes('Payer par MTN')`)));
await photo('reste-vente');
await touche('Espèces');
dit('le bouton : Encaisser 15 000 F', /^Encaisser 15 000 F$/.test(await boutonDuPied()), await boutonDuPied());
/* Le paiement en partie : elle donne 5 000 F. */
await tape('#caisse-donne', '5000');
await attend(400);
dit('elle ne donne que 5 000 F : sa part en especes', await clique('Encaisser ses 5 000 F en espèces, le reste par un autre moyen'));
await attend(400);
const partiel = plat((await textes('[data-caisse="paiement-en-partie"] button'))[0]);
dit('le paiement en partie : « Encaisser 5 000 F · il restera 10 000 F »', /^Encaisser 5 000 F · il restera 10 000 F$/.test(partiel), partiel);
await evalue(`document.querySelector('[data-caisse="paiement-en-partie"] button')?.click()`);
await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 9000);
await attend(400);
let s = await pieceLue('inv-s');
/* La caisse du versement est celle du MOYEN (règle du 21 octobre 2026) : « Espèces », née au premier argent. */
dit('la MEME piece, envoyee, deux versements (5 000 le 5, 5 000 aujourd hui a la caisse du moyen), 10 000 F restent ; une seule piece pour Sabine',
  s?.status === 'envoyée' && JSON.stringify(s?.payments?.map((p) => [p.amountXof, p.date, p.method, p.cashbox])) === JSON.stringify([[5000, '2026-12-05', 'Espèces', 'Caisse du banc'], [5000, AUJ, 'Espèces', 'Espèces']])
  && ((await lu('mnd_invoices')) ?? []).filter((i) => i.clientId === 'cl-s').length === 1,
  JSON.stringify([s?.status, s?.payments]));
dit('« Encaisse » dit la facture et ce qui reste', /sur la facture F-2026-1230/.test(plat((await textes('.trv-reussite p'))[0])) && /il reste 10 000 F sur la facture/.test(plat((await textes('.trv-reussite p'))[0])), plat((await textes('.trv-reussite p'))[0]));
dit('« Revenir a la caisse » (aucun ecran de depart)', await clique('Revenir à la caisse', '.trv-reussite__boutons button'));
await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
await attend(700);
/* Le reste, depuis les restes dus. */
await clique('Voir', '.trv-ach-tuile button');
await attendQue(`document.querySelectorAll('.trv-jour-ligne--reste').length === 3`);
dit('les restes dus disent maintenant 10 000 F pour Sabine', /Reste 10 000 F/.test(plat((await evalue(`[...document.querySelectorAll('.trv-jour-ligne--reste')].find((x) => x.querySelector('.trv-stk-nom')?.textContent === 'Sabine du banc')?.textContent`)) ?? '')));
await cliqueSurLaLigne('Sabine du banc', 'Encaisser le reste');
await attendQue(`!!document.querySelector('[data-caisse="reste-de-la-piece"][data-piece="inv-s"]')`);
await touche('Espèces');
dit('le reste : Encaisser 10 000 F, on encaisse', /^Encaisser 10 000 F$/.test(await boutonDuPied()) && await encaisse('/^Encaisser 10 000 F$/'), await boutonDuPied());
s = await pieceLue('inv-s');
dit('la piece est payee, trois versements, soldee ; toujours une seule', s?.status === 'payée' && s?.payments?.length === 3 && (s?.payments ?? []).reduce((n, p) => n + p.amountXof, 0) === 20000
  && ((await lu('mnd_invoices')) ?? []).filter((i) => i.clientId === 'cl-s').length === 1, JSON.stringify([s?.status, s?.payments?.map((p) => p.amountXof)]));
dit('« Encaisse » : la facture est soldee', /la facture est soldée/.test(plat((await textes('.trv-reussite p'))[0])), plat((await textes('.trv-reussite p'))[0]));
await photo('reste-encaisse');
await clique('Revenir à la caisse', '.trv-reussite__boutons button');
await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
await attend(500);

/* ── 2. COMPTES › « SOLDER PAR L'AVOIR » ── */
await ouvre('#/comptes');
await attend(1200);
dit('Comptes › Les avoirs : Rosine et ses 40 000 F', await clique('Les avoirs') && (await attendQue(`document.body.innerText.includes('Rosine du banc')`)));
dit('« Impayes » ouvre la fenetre, la facture F-2026-1231 y est, « Solder par l avoir » offert', await clique('Impayés') && (await attendQue(`document.body.innerText.includes('F-2026-1231')`))
  && (await evalue(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Solder par l’avoir' && !b.disabled)`)));
await photo('comptes-impayes');
dit('« Solder par l avoir » ouvre la VENTE sur la facture, &moyen=avoir', await clique('Solder par l’avoir') && (await attendQue(`!!document.querySelector('[data-caisse="reste-de-la-piece"][data-piece="inv-r"]')`))
  && /^#\/caisse(\?.*)?$/.test(await hash()), await hash());
await attendQue(`[...document.querySelectorAll('.trv-paiement .trv-pay')].some((b) => b.querySelector('.n')?.textContent === 'Avoir' && b.getAttribute('aria-checked') === 'true')`, 3000);
const parts = await textes('[data-caisse="le-paiement"] .trv-paiement__part, [data-caisse="le-paiement"] [data-part]');
dit('la tuile Avoir est prise d office, pour le reste (10 000 F), jamais plus', (await evalue(`[...document.querySelectorAll('.trv-paiement .trv-pay')].some((b) => b.querySelector('.n')?.textContent === 'Avoir' && (b.getAttribute('aria-checked') === 'true' || b.className.includes('is-on')))`))
  && /^Encaisser par avoir · 10 000 F$/.test(await boutonDuPied()), `${await boutonDuPied()} | ${JSON.stringify(parts)}`);
dit('« Retour aux comptes » est offert', (await evalue(`[...document.querySelectorAll('[data-caisse="retour"]')].map((b) => b.textContent)`) ?? []).join('') === 'Retour aux comptes');
await photo('solder-par-l-avoir');
dit('on encaisse par l avoir', await encaisse('/^Encaisser par avoir/'));
const r = await pieceLue('inv-r');
const credits = (await lu('mnd_credits')) ?? [];
const usage = credits.find((m) => m.kind === 'usage');
dit('la piece : payee, le versement « Avoir » date du jour avec sa note, avoirXof 10 000 ; le reflet reste MTN', r?.status === 'payée'
  && JSON.stringify(r?.payments?.map((p) => [p.amountXof, p.method, p.date, p.note])) === JSON.stringify([[10000, 'MTN MoMo', '2026-12-01', undefined], [10000, 'Avoir', AUJ, 'Réglé par avoir, crédit du compte']])
  && r?.avoirXof === 10000 && r?.payment === 'MTN MoMo', JSON.stringify([r?.status, r?.payments, r?.avoirXof, r?.payment]));
dit('le compte : un mouvement « usage » de 10 000 F, date du jour, qui nomme la piece ; le solde passe a 30 000 F', !!usage && usage.amountXof === 10000 && usage.date === AUJ && usage.invoiceId === 'inv-r' && usage.holderType === 'client' && usage.holderId === 'cl-r'
  && credits.filter((m) => m.holderId === 'cl-r').reduce((n, m) => n + (m.kind === 'depot' ? m.amountXof : -m.amountXof), 0) === 30000, JSON.stringify(credits));
dit('« Encaisse » : par avoir, la facture soldee', /par avoir/.test(plat((await textes('.trv-reussite p'))[0])) && /la facture est soldée/.test(plat((await textes('.trv-reussite p'))[0])), plat((await textes('.trv-reussite p'))[0]));
dit('« Retour aux comptes » ramene a Comptes', await clique('Retour aux comptes', '.trv-reussite__boutons button') && (await attendQue(`location.hash.startsWith('#/comptes')`, 4000)), await hash());

/* ── 3. FACTURES › « ENCAISSER LE RESTE » ── */
await ouvre('#/factures?id=inv-f');
await attendQue(`!!document.querySelector('.trv-facn__panneau')`);
dit('la facture de Fabienne : « Encaisser le reste » ouvre la vente', await clique('Encaisser le reste', '.trv-facn__panneau button') && (await attendQue(`!!document.querySelector('[data-caisse="reste-de-la-piece"][data-piece="inv-f"]')`)), await hash());
dit('« Retour a la facture » est offert, et ramene a la facture', (await evalue(`[...document.querySelectorAll('[data-caisse="retour"]')].map((b) => b.textContent)`) ?? []).join('') === 'Retour à la facture'
  && await clique('Retour à la facture', '[data-caisse="retour"]') && (await attendQue(`location.hash.startsWith('#/factures')`, 4000)), await hash());
dit('rien n a ete ecrit sur la facture de Fabienne', (await pieceLue('inv-f'))?.payments?.length === 0 && (await pieceLue('inv-f'))?.status === 'envoyée');

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLe reste d une facture tient : la journee, Comptes par l avoir, Factures, une seule piece a chaque fois.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
