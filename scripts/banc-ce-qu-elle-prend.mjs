/* LE BANC DE CE QU'ELLE PREND — `node scripts/banc-ce-qu-elle-prend.mjs [dossier des captures]`.

   14 décembre 2026, les Portes du paiement, V5 (P7, les crédits ; écran E de la
   maquette RL9nsdpE…, variantes « Échéance de formule », « Carte cadeau »,
   « Avoir à verser »). `verifie-ce-qu-elle-prend` éprouve la règle ; ce banc
   construit le VRAI Trône (serveur Supabase injoignable, sauf la RPC
   `verse_sur_l_abonnement`, jouée par le banc), l'ouvre dans un vrai Chrome
   avec une session gardée et des données inventées, et joue :
     1. Abonnements › « Régler » ouvre la vente sur l'échéance : une ligne
        « Échéance de la formule … », le montant proposé (ce qu'on lui réclame),
        la tuile Avoir absente malgré son solde, « Elle l'a déjà envoyé » offert
        sous Mobile money, la référence gardée dite (vague C), le plafond dit ; la direction peut
        taper plus, puis revient à l'échéance ; « Encaisser 25 000 F » : la RPC
        reçoit un identifiant `pay-…`, la date du jour, la caisse du moyen,
        source comptoir ; aucune pièce locale ne naît ; « Retour aux abonnements » ;
        puis, le serveur injoignable, l'échéance ATTEND (la file hors ligne) ;
     2. Cartes cadeaux › « Encaisser » une carte à régler : la vente sur la
        carte, le montant fixe, « Encaisser 25 000 F » : la carte réglée avec son
        code, un crédit « carte » dans la caisse du moyen, aucune pièce ;
        « Vendre une carte » : ses mots, puis la vente, le montant tapé, la carte
        née réglée avec son code ;
     3. Comptes › Les foyers › « Verser un avoir » : la vente au nom du parent
        payeur, le montant tapé, « Encaisser » : un dépôt sur le compte famille,
        la caisse du moyen, la date du jour, qui a encaissé ; « Retour aux comptes » ;
     5. La vague C (17 décembre 2026) : l'échéance par MTN noté, la référence
        exigée (un mot ne suffit pas), réservée au serveur AVANT d'écrire
        (`reserve_la_reference_d_un_credit`, jouée par le banc) : hors ligne,
        puis déjà prise par une carte, rien n'est écrit et c'est dit ; réservée,
        l'échéance s'écrit sous le même identifiant, sa note porte la référence ;
     4. À 390 px : l'échéance, la carte déjà réglée (refusée), l'avoir.
   La contre-relecture du 15 décembre 2026 s'y joue aussi (Mobile money et
   Carte y étaient absentes ; la vague C les rouvre, le terminal et les moyens
   du serveur restent hors de la vente), « Réessayer » après un 500
   sous le même identifiant, la garde qui lit le contrat au serveur, le paquet
   soldé sans « Régler » ni montant, le montant tapé (des chiffres, ramené et
   dit), ni « Voir la pièce » pour une carte ou un avoir, le compte crédité dit,
   le foyer visé refusé à une cliente qui n'en est pas.
   L'horloge est figée au lundi 14 décembre 2026, 11 h à Cotonou. Toutes les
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-prend-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-prend-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-prend-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
/* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL (port 0 + DevToolsActivePort). */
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
const INSTANT = Date.UTC(2026, 11, 14, 10, 0, 0);
const UID = 'u-banc-prend';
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
/* LA RPC DE L'ÉCHÉANCE, JOUÉE PAR LE BANC : ce que la vente lui tend se garde ; `rpcRepond` faux = serveur injoignable. */
let rpcRepond = true;
/* Contre-relecture du 15 décembre 2026 (constat 2) : `rpcRefuse` vrai = un 500 du serveur (il a peut-être écrit quand même). */
let rpcRefuse = false;
/* Constat 6 : le contrat que le serveur rend à la relecture (`subscribers?id=eq.`) ; nul = injoignable. */
let contratDuServeur = null;
const rpcRecu = [];
/* Vague C : la réservation de la référence d'un crédit. `reserveRepond` nul = injoignable (hors ligne). */
let reserveRepond = null;
const reserveRecu = [];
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
  if (/\/rest\/v1\/rpc\/verse_sur_l_abonnement/.test(request.url)) {
    try { rpcRecu.push(JSON.parse(request.postData ?? '{}')); } catch { rpcRecu.push({}); }
    if (rpcRefuse) { void rend(requestId, 500, { message: 'erreur du banc apres ecriture', code: 'XX000' }); return; }
    if (rpcRepond) { void rend(requestId, 200, { ok: true, dejaVerse: false, pieceId: 'inv-serveur-banc', pieceNeuve: true }); return; }
  }
  if (/\/rest\/v1\/rpc\/reserve_la_reference_d_un_credit/.test(request.url)) {
    try { reserveRecu.push(JSON.parse(request.postData ?? '{}')); } catch { reserveRecu.push({}); }
    if (reserveRepond) { void rend(requestId, 200, reserveRepond); return; }
  }
  if (/\/rest\/v1\/subscribers/.test(request.url) && /id=eq\./.test(request.url) && contratDuServeur) {
    const veut = Object.entries(request.headers ?? {}).find(([k]) => k.toLowerCase() === 'accept')?.[1] ?? '';
    void rend(requestId, 200, /vnd\.pgrst\.object/.test(veut) ? contratDuServeur : [contratDuServeur]); return;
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
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' }, { urlPattern: '*/rest/v1/rpc/verse_sur_l_abonnement*' }, { urlPattern: '*/rest/v1/subscribers*' }, { urlPattern: '*/rest/v1/rpc/reserve_la_reference_d_un_credit*' }] });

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
const AUJ = '2026-12-14';
const CL = (cid, nom, x = {}) => ({ id: cid, branchId: M, name: nom, phone: '', city: '', persona: '', since: '2025-01-10', segments: [], ...x });
const ECH = [1, 2, 3, 4, 5, 6].map((n) => ({ numero: n, dueIso: ['2026-11-02', '2026-12-02', '2027-01-02', '2027-02-02', '2027-03-02', '2027-04-02'][n - 1], amountXof: 25000 }));
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-a', 'Abonnee du banc'), CL('cl-r', 'Parente du banc', { familyId: 'fam-1' }), CL('cl-t', 'Tante du banc')],
  'trone::mnd_families': [{ id: 'fam-1', branchId: M, name: 'Famille du banc', payerClientId: 'cl-r' }],
  'trone::mnd_catalog_services': [{ id: 'sv-sig', categoryId: '', name: 'Rituel Signature du banc', palier: 'Fondation', priceXof: 20000, durationMin: 90, hidePrice: false, sessions: 1, order: 1 }],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [],
  'trone::mnd_invoices': [],
  'trone::mnd_cagnottes': [],
  /* L'abonnée porte 10 000 F d'avoir : la tuile Avoir ne doit PAS paraître pour son échéance. */
  'trone::mnd_credits': [{ id: 'cm-a', branchId: M, holderType: 'client', holderId: 'cl-a', kind: 'depot', amountXof: 10000, date: '2026-11-15' }],
  /* Un paquet de six échéances de 25 000 F ; la première réglée le 2 novembre, la deuxième due le 2 décembre. */
  'trone::mnd_abo_plans': [{ id: 'pl-1', name: 'Formule Couronne du banc', tag: 'banc', priceXof: 150000, line: 'six soins', perks: [], popular: false, mode: 'pack', validityDays: 180, included: [{ serviceId: 'sv-sig', qty: 6 }] }],
  'trone::mnd_abo_members': [{ id: 'ab-1', branchId: M, clientId: 'cl-a', name: 'Abonnee du banc', planId: 'pl-1', cycle: 'mensuel', status: 'active', since: '1 mois', sinceIso: '2026-11-02', nextIso: '2026-12-02', startIso: '2026-11-02', expiresIso: '2027-05-01', priceXof: 150000, reference: 'ABO-BANC-1', echeances: ECH, payments: [{ id: 'l1', amountXof: 25000, date: '2026-11-02', method: 'Espèces' }] },
    /* Contre-relecture du 15 décembre 2026 (constat 4) : un paquet SOLDÉ (ses 150 000 F réglés le 2 novembre). */
    { id: 'ab-2', branchId: M, clientId: 'cl-t', name: 'Tante du banc', planId: 'pl-1', cycle: 'mensuel', status: 'active', since: '1 mois', sinceIso: '2026-11-02', nextIso: '2026-12-02', startIso: '2026-11-02', expiresIso: '2027-05-01', priceXof: 150000, reference: 'ABO-BANC-2', echeances: ECH, payments: [{ id: 'l2', amountXof: 150000, date: '2026-11-02', method: 'Espèces' }] }],
  /* Une carte commandée sur le site, à régler à la Maison. */
  'trone::mnd_cartes_cadeaux': [{ id: 'k-1', branchId: M, creeLe: '2026-12-10T10:00:00.000Z', origine: 'maison', objet: 'montant', montantXof: 25000, modele: 'medaillon', pour: 'Sa proche', de: 'Tante du banc', remise: 'numerique', telephone: '', statut: 'a-regler' }],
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
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
const luBrut = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(cle)}) || 'null')`);
const attendQue = async (expr, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
const touche = async (nom) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-paiement__tuiles .trv-pay')].find((x) => x.querySelector('.n')?.textContent === ${JSON.stringify(nom)}); if (b) b.click(); return !!b; })()`); await attend(400); return ok; };
const tuiles = () => evalue(`[...document.querySelectorAll('.trv-paiement__tuiles .trv-pay .n')].map((x) => x.textContent)`);
const options = () => evalue(`[...document.querySelectorAll('[data-caisse="ligne-du-choix"] [data-option]')].map((x) => x.getAttribute('data-option'))`);
const boutonDuPied = () => evalue(`[...document.querySelectorAll('.trv-ticket__pied button')].map((b) => b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim())[0] ?? ''`);
const encaisse = async (motif) => {
  const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-ticket__pied button')].find((x) => ${motif}.test(x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim()) && !x.disabled); if (b) b.click(); return !!b; })()`);
  await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0 || !!document.querySelector('[data-caisse="avis-du-genre"]')`, 12000);
  await attend(500);
  return ok;
};
const hash = () => evalue('location.hash');
const detail = async () => plat((await textes('.trv-reussite p'))[0]);
const genreVu = () => evalue(`document.querySelector('[data-caisse="ce-qu-elle-prend"]')?.getAttribute('data-genre') ?? ''`);

await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);

/* ── 1. ABONNEMENTS › « RÉGLER » : L'ÉCHÉANCE ── */
await ouvre('#/abonnements');
await attendQue(`document.body.innerText.includes('Abonnements') && !!document.querySelector('button')`, 6000);
await attend(800);
/* Les abonnés : le tableau des contrats, « Régler » sur la ligne de l'abonnée. */
await clique('Les abonnés');
await attendQue(`document.body.innerText.includes('Abonnee du banc')`, 6000);
/* Constat 4 : le paquet soldé de la tante n'offre plus « Régler » ; celui de l'abonnée, si. */
dit('[constat 4] Les abonnes : deux contrats, UN seul « Regler » (le paquet solde n en a plus)',
  (await evalue(`document.body.innerText.includes('Tante du banc')`)) && (await evalue(`[...document.querySelectorAll('.tre-link-btn')].filter((b) => b.textContent.trim() === 'Régler').length`)) === 1,
  String(await evalue(`[...document.querySelectorAll('.tre-link-btn')].filter((b) => b.textContent.trim() === 'Régler').length`)));
dit('Abonnements › Les abonnes : « Regler » ouvre la VENTE sur la formule',
  ((await clique('Régler', '.tre-link-btn')) || (await clique('Régler')) || (await clique('Abonnee du banc', '.tre-du')))
  && (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`)), await hash());
dit('la vente dit « Une echeance de formule », au nom de l abonnee ; le bloc dit « la formule »', (await textes('[data-caisse="genre"]'))[0] === 'Une échéance de formule'
  && (await evalue(`document.body.innerText.includes('Abonnee du banc')`)) && (await evalue(`[...document.querySelectorAll('.trv-etape__etat')].some((x) => x.textContent === 'la formule')`)),
  JSON.stringify([await textes('[data-caisse="genre"]'), await textes('.trv-etape__etat')]));
const ligneE = plat((await textes('[data-caisse="ce-qu-elle-prend"]'))[0]);
dit('une ligne « Echeance de la formule … · 2 sur 6 », 25 000 F proposes (l echue du 2 decembre), « Deja regle » 25 000 F, la suivante dite, le plafond dit (un paquet : coule sur la suivante)',
  /Échéance de la formule Formule Couronne du banc · 2 sur 6/.test(ligneE) && /Déjà réglé sur la formule ABO-BANC-125 000 F/.test(ligneE) && /La suivante, le/.test(ligneE) && /coule sur l’échéance suivante/.test(ligneE)
  && (await evalue(`document.querySelector('#caisse-montant-du-genre')?.value`)) === '25000', ligneE);
dit('ni catalogue, ni remises, ni Gamme, ni pourboire : les blocs sont Elle, Ce qu elle prend, Le paiement',
  (await evalue(`[...document.querySelectorAll('.trv-stk-bloc__t')].map((x) => x.textContent)`) ?? []).join('|') === 'Elle|Ce qu’elle prend|Le paiement' && !(await evalue(`!!document.querySelector('.trv-pos-offre')`)),
  JSON.stringify(await evalue(`[...document.querySelectorAll('.trv-stk-bloc__t')].map((x) => x.textContent)`)));
/* Contre-relecture du 15 décembre 2026, constat 1, puis la VAGUE C (17 décembre 2026) : MTN noté,
   « KkiaPay, déjà reçu » et le TPE KkiaPay reviennent (la référence est gardée au serveur, et c'est dit) ;
   le terminal et les moyens du serveur restent hors de la vente. */
dit('[C] les tuiles : Especes, Mobile money, Carte, Cheque, Autres (jamais Avoir malgre ses 10 000 F) ; la raison de l avoir se lit ; plus de « Mobile money et Carte ne paraissent pas »', JSON.stringify(await tuiles()) === JSON.stringify(['Espèces', 'Mobile money', 'Carte', 'Chèque', 'Autres'])
  && /ne se règle pas par l’avoir du compte/.test(plat((await textes('[data-caisse="sans-la-tuile-avoir"]'))[0]))
  && (await textes('[data-caisse="sans-mobile-ni-carte"]')).length === 0,
  JSON.stringify(await tuiles()));
await touche('Mobile money');
const optionsDuMobile = await options();
/* La référence gardée se dit dès que MTN noté (ou KkiaPay) est choisi pour le crédit. */
await evalue(`(() => { const b = document.querySelector('[data-caisse="ligne-du-choix"] [data-option="momopay"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); return !!b; })()`);
await attend(400);
const gardeeDite = plat((await textes('[data-caisse="reference-gardee"]'))[0]);
await touche('Carte');
const optionsDeLaCarte = await options();
dit('[C] Mobile money offre « Elle l a deja envoye » et « KkiaPay, deja recu », Carte le TPE KkiaPay ; jamais le terminal, Payer par MTN ni KkiaPay au Trone ; la reference gardee se dit',
  optionsDuMobile.includes('momopay') && [...optionsDuMobile, ...optionsDeLaCarte].includes('kkiapayRecu') && optionsDeLaCarte.includes('tpeKkiapay')
  && ![...optionsDuMobile, ...optionsDeLaCarte].some((o) => ['terminal', 'mtn', 'kkiapay', 'qrKkiapay', 'fedapay', 'tapgo', 'lien-regler'].includes(o))
  && !(await evalue(`document.body.innerText.includes('Payer par MTN')`))
  && /MTN et KkiaPay demandent la référence du paiement : le serveur la garde, une seule fois/.test(gardeeDite),
  JSON.stringify([optionsDuMobile, optionsDeLaCarte, gardeeDite]));
await photo('echeance-vente');
/* La direction tape plus que l'échéance : permis (le plafond de la RPC), et dit ; puis revient à l'échéance. */
await tape('#caisse-montant-du-genre', '30000');
await attend(400);
await touche('Espèces');
dit('la direction tape 30 000 F : accepte (plafond de la RPC), le bouton suit ; « L echeance · 25 000 F » ramene au propose',
  /^Encaisser 30 000 F$/.test(await boutonDuPied()) && (await clique('L’échéance · 25 000 F', '.trv-minibtn')) && /^Encaisser 25 000 F$/.test(await boutonDuPied()), await boutonDuPied());
/* Constat 7 : des chiffres seulement ; au-dessus du plafond (le reste du paquet, 125 000 F, même pour la direction), ramené ET dit. */
await tape('#caisse-montant-du-genre', '1e5');
await attend(300);
dit('[constat 7] le champ est du texte : « 1e5 » tape se lit 15, a l ecran comme au bouton (plus de 1e5 affiche pour 15 F encaisses)',
  (await evalue(`document.querySelector('#caisse-montant-du-genre')?.type`)) === 'text' && (await evalue(`document.querySelector('#caisse-montant-du-genre')?.value`)) === '15' && /^Encaisser 15 F$/.test(await boutonDuPied()),
  `${await evalue(`document.querySelector('#caisse-montant-du-genre')?.value`)} | ${await boutonDuPied()}`);
await tape('#caisse-montant-du-genre', '200000');
await attend(300);
dit('[constat 4 et 7] 200 000 F tapes : ramenes au reste du paquet (125 000 F), et c est dit', /^Encaisser 125 000 F$/.test(await boutonDuPied())
  && /Ramené au plafond : 125 000 F/.test(plat((await textes('[data-caisse="montant-ramene"]'))[0])), `${await boutonDuPied()} | ${JSON.stringify(await textes('[data-caisse="montant-ramene"]'))}`);
await clique('L’échéance · 25 000 F', '.trv-minibtn');
await attend(300);
/* La session du banc est la direction : la date est un champ (a sa valeur du jour), la caisse un choix (Especes, celle du moyen). */
dit('la date dite est celle du jour (14 decembre), la caisse suit le moyen (Especes)',
  (/^(2026-12-14|14 déc\.? 2026)$/.test(plat(await evalue(`document.querySelector('[data-caisse="date-dite"] input')?.value ?? ''`))) || /14 décembre|Aujourd’hui/.test(plat((await textes('[data-caisse="date-dite"]'))[0])))
  && ((await evalue(`document.querySelector('[data-caisse="caisse-dite"] select')?.value ?? ''`)) === 'Espèces' || /^CaisseEspèces/.test(plat((await textes('[data-caisse="caisse-dite"]'))[0]))),
  JSON.stringify([await evalue(`document.querySelector('[data-caisse="date-dite"] input')?.value`), await evalue(`document.querySelector('[data-caisse="caisse-dite"] select')?.value`)]));
const invAvant = ((await lu('mnd_invoices')) ?? []).length;
dit('on encaisse : la RPC du serveur recoit le versement', await encaisse('/^Encaisser 25 000 F$/') && rpcRecu.length === 1, JSON.stringify(rpcRecu[0] ?? null));
const v = rpcRecu[0]?.p_versement ?? {};
dit('le versement tendu : un identifiant pay-…, la date du jour, 25 000 F, Especes, la caisse du moyen, source comptoir, qui encaisse', rpcRecu[0]?.p_sub_id === 'ab-1'
  && /^pay-/.test(v.id ?? '') && v.date === AUJ && v.montantXof === 25000 && v.moyen === 'Espèces' && v.cashbox === 'Espèces' && v.source === 'comptoir' && v.note === 'Abonnement' && typeof v.encaissePar === 'string' && v.encaissePar.length > 0,
  JSON.stringify(v));
dit('« Encaisse » : inscrits au contrat et sur sa piece, sur la formule ; AUCUNE piece locale n est nee ; le contrat local n est pas reecrit',
  /inscrits au contrat et sur sa pièce, sur la formule Formule Couronne du banc/.test(await detail()) && ((await lu('mnd_invoices')) ?? []).length === invAvant
  && ((await lu('mnd_abo_members')) ?? [])[0]?.payments?.length === 1, await detail());
await photo('echeance-encaissee');
dit('« Retour aux abonnements » ramene a Abonnements', await clique('Retour aux abonnements', '.trv-reussite__boutons button') && (await attendQue(`location.hash.startsWith('#/abonnements')`, 4000)), await hash());
/* Le serveur injoignable : l'échéance ATTEND, une fois, sous son identifiant. */
rpcRepond = false;
await ouvre('#/caisse?formule=ab-1');
await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`);
await touche('Espèces');
dit('serveur injoignable : on encaisse, l echeance ATTEND (gardee sur l appareil, une fois)', await encaisse('/^Encaisser 25 000 F$/') && /gardés sur cet appareil/.test(await detail())
  && ((await luBrut('trone::versements-en-attente')) ?? []).length === 1 && /^pay-/.test(((await luBrut('trone::versements-en-attente')) ?? [])[0]?.versement?.id ?? ''),
  `${await detail()} | ${JSON.stringify(await luBrut('trone::versements-en-attente'))}`);
await clique('Revenir à la caisse', '.trv-reussite__boutons button');
await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
await attend(500);
rpcRepond = true;

/* Constat 2 : un 500 du serveur (il a peut-être écrit). « Réessayer » garde l'identifiant ; le montant ne se retouche plus. */
rpcRefuse = true;
await ouvre('#/caisse?formule=ab-1');
await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`);
await touche('Espèces');
const avantRefus = rpcRecu.length;
await encaisse('/^Encaisser 25 000 F$/');
const idDuPremier = rpcRecu[avantRefus]?.p_versement?.id ?? '';
dit('[constat 2] un 500 du serveur : rien n est dit encaisse ; « Reessayer » (pas « Rouvrir la vente ») ; le montant ne se retouche plus',
  rpcRecu.length === avantRefus + 1 && /^pay-/.test(idDuPremier) && (await evalue(`document.querySelector('[data-caisse="avis-du-genre"]')?.getAttribute('data-geste-apres')`)) === 'reessayer'
  && !(await evalue(`[...document.querySelectorAll('[data-caisse="avis-du-genre"] button')].some((b) => b.textContent.includes('Rouvrir'))`))
  && (await evalue(`document.querySelector('#caisse-montant-du-genre')?.disabled`)) === true && (await evalue(`document.querySelectorAll('.trv-reussite__montant').length`)) === 0,
  plat((await textes('[data-caisse="avis-du-genre"]'))[0]));
rpcRefuse = false;
await clique('Réessayer', '[data-caisse="avis-du-genre"] button');
await attend(300);
await encaisse('/^Encaisser 25 000 F$/');
dit('[constat 2] « Reessayer » : le second envoi porte le MEME identifiant, le meme montant, le meme moyen',
  rpcRecu.length === avantRefus + 2 && rpcRecu[avantRefus + 1]?.p_versement?.id === idDuPremier && rpcRecu[avantRefus + 1]?.p_versement?.montantXof === 25000 && rpcRecu[avantRefus + 1]?.p_versement?.moyen === 'Espèces'
  && /inscrits au contrat/.test(await detail()), JSON.stringify(rpcRecu.slice(avantRefus).map((x) => x?.p_versement?.id)));
await clique('Revenir à la caisse', '.trv-reussite__boutons button');
await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
await attend(500);
/* Constat 6 : la relecture lit le CONTRAT au serveur ; un versement posé ailleurs (sa pièce neuve inconnue du poste) ferme le bouton. */
contratDuServeur = { id: 'ab-1', data: { invoiceId: 'inv-neuve-ailleurs', payments: [{ id: 'l1', amountXof: 25000 }, { id: 'pay-autre-poste', amountXof: 25000 }] } };
await ouvre('#/caisse?formule=ab-1');
await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`);
await touche('Espèces');
const avantGarde = rpcRecu.length;
await encaisse('/^Encaisser 25 000 F$/');
dit('[constat 6] un versement arrive sur le contrat pendant la vente (une piece neuve d un autre poste) : rien n est envoye, et c est dit ; « Rouvrir la vente »',
  rpcRecu.length === avantGarde && /25 000 F sont arrivés sur la formule pendant la vente/.test(plat((await textes('[data-caisse="avis-du-genre"]'))[0]))
  && (await evalue(`document.querySelector('[data-caisse="avis-du-genre"]')?.getAttribute('data-geste-apres')`)) === 'rouvrir',
  plat((await textes('[data-caisse="avis-du-genre"]'))[0]));
contratDuServeur = null;
await clique('Rouvrir la vente', '[data-caisse="avis-du-genre"] button');
await attend(800);

/* ── 2. CARTES CADEAUX › « ENCAISSER », PUIS « VENDRE UNE CARTE » ── */
await ouvre('#/cartes-cadeaux');
await attend(1200);
dit('Cartes cadeaux : la carte a regler est la ; « Encaisser » ouvre la VENTE sur la carte', (await evalue(`document.body.innerText.includes('Sa proche')`))
  && (await clique('Encaisser', '.trcc-geste')) && (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="carte"]')`)), await hash());
const ligneK = plat((await textes('[data-caisse="ce-qu-elle-prend"]'))[0]);
dit('la vente dit « Une carte cadeau » ; une ligne « Carte cadeau · pour Sa proche » 25 000 F, le montant fixe, « le code … nait quand l argent est encaisse »',
  (await textes('[data-caisse="genre"]'))[0] === 'Une carte cadeau' && /Carte cadeau · pour Sa proche25 000 F/.test(ligneK) && /ne se retouche pas ici/.test(ligneK) && /code de la carte naît/.test(ligneK), ligneK);
dit('la tuile Avoir est absente ; aucun pourboire', !(await tuiles()).includes('Avoir') && !(await evalue(`[...document.querySelectorAll('.trv-stk-bloc__t')].some((x) => x.textContent === 'Le pourboire')`)), JSON.stringify(await tuiles()));
await touche('Espèces');
await photo('carte-vente');
dit('« Encaisser 25 000 F » : la carte est reglee avec son code, un credit « carte » dans la caisse du moyen, aucune piece',
  /^Encaisser 25 000 F$/.test(await boutonDuPied()) && await encaisse('/^Encaisser 25 000 F$/') && (() => true)(),
  await boutonDuPied());
{
  const k = ((await lu('mnd_cartes_cadeaux')) ?? []).find((c) => c.id === 'k-1');
  const cr = ((await lu('mnd_credits')) ?? []).find((m) => m.holderType === 'carte' && m.holderId === 'k-1');
  dit('… la carte : reglee, un code, Especes, la caisse Especes, le credit cre-k-1 de 25 000 F ; les factures n ont pas bouge',
    k?.statut === 'reglee' && !!k?.code && k?.methode === 'Espèces' && k?.cashbox === 'Espèces' && cr?.id === 'cre-k-1' && cr?.amountXof === 25000 && cr?.cashbox === 'Espèces' && ((await lu('mnd_invoices')) ?? []).length === invAvant,
    JSON.stringify([k?.statut, k?.code, k?.cashbox, cr]));
  dit('« Encaisse » dit son code et « aucune piece »', /son code : /.test(await detail()) && /aucune pièce/.test(await detail()), await detail());
  dit('[constat 5] une carte n a pas de piece : pas de « Voir la piece »', !(await textes('.trv-reussite__boutons button')).some((t) => t === 'Voir la pièce'), JSON.stringify(await textes('.trv-reussite__boutons button')));
}
dit('« Retour aux cartes cadeaux » ramene aux cartes', await clique('Retour aux cartes cadeaux', '.trv-reussite__boutons button') && (await attendQue(`location.hash.startsWith('#/cartes-cadeaux')`, 4000)), await hash());
/* « Vendre une carte » : ses mots, puis la vente. */
await attend(600);
dit('« Vendre une carte » ouvre les mots de la carte (pas de montant, de caisse, de moyen ici)', await clique('Vendre une carte') && (await attendQue(`!!document.querySelector('[data-cartes="vendre"]')`))
  && !(await evalue(`document.querySelector('[data-cartes="vendre"]').innerText.includes('Caisse qui reçoit')`)));
await evalue(`(() => { const [pour, de] = document.querySelectorAll('[data-cartes="vendre"] input'); const set = (i, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); }; set(pour, 'Sa deuxieme proche'); set(de, 'Tante du banc'); return true; })()`);
await attend(300);
dit('« Encaisser a la caisse » ouvre la vente sur une carte NEUVE, ses mots repris ; rien n est ecrit encore', await clique('Encaisser à la caisse', '[data-cartes="vendre"] button')
  && (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="carte"]')`)) && /neuve/.test(plat((await textes('[data-caisse="ce-qu-elle-prend"]'))[0]))
  && /Sa deuxieme proche/.test(plat((await textes('[data-caisse="ce-qu-elle-prend"]'))[0])) && ((await lu('mnd_cartes_cadeaux')) ?? []).length === 1,
  plat((await textes('[data-caisse="ce-qu-elle-prend"]'))[0]));
await tape('#caisse-montant-du-genre', '10000');
await attend(300);
await touche('Espèces');
dit('10 000 F tapes, Especes : « Encaisser 10 000 F » ; la carte nait reglee avec son code et son credit',
  /^Encaisser 10 000 F$/.test(await boutonDuPied()) && await encaisse('/^Encaisser 10 000 F$/')
  && (() => true)(), await boutonDuPied());
{
  const cartes = (await lu('mnd_cartes_cadeaux')) ?? [];
  const neuve = cartes.find((c) => c.id !== 'k-1');
  const cr = neuve ? ((await lu('mnd_credits')) ?? []).find((m) => m.holderType === 'carte' && m.holderId === neuve.id) : undefined;
  dit('… la carte neuve : pour Sa deuxieme proche, de Tante du banc, vendue au comptoir, 10 000 F, reglee, un code, son credit', cartes.length === 2 && neuve?.pour === 'Sa deuxieme proche' && neuve?.de === 'Tante du banc'
    && neuve?.origine === 'trone' && neuve?.montantXof === 10000 && neuve?.statut === 'reglee' && !!neuve?.code && cr?.amountXof === 10000 && cr?.cashbox === 'Espèces', JSON.stringify(neuve));
}
await clique('Retour aux cartes cadeaux', '.trv-reussite__boutons button');
await attend(500);

/* ── 3. COMPTES › LES FOYERS › « VERSER UN AVOIR » ── */
await ouvre('#/comptes');
await attend(1200);
dit('Comptes › Les foyers : la famille du banc est la', await clique('Les foyers') && (await attendQue(`document.body.innerText.includes('Famille du banc')`)));
await evalue(`document.querySelector('[aria-label="Autres gestes"]')?.click()`);
await attend(400);
dit('« Verser un avoir » ouvre la VENTE au nom du parent payeur, genre « Un avoir a verser »', await clique('Verser un avoir') && (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="verser-avoir"]')`))
  && (await textes('[data-caisse="genre"]'))[0] === 'Un avoir à verser' && (await evalue(`document.body.innerText.includes('Parente du banc')`)), await hash());
const ligneA = plat((await textes('[data-caisse="ce-qu-elle-prend"]'))[0]);
dit('une ligne « Avoir a verser », le montant a taper, « Son avoir passera de 0 F a … », aucune piece ; la tuile Avoir absente', /Avoir à verser/.test(ligneA) && /Son avoir passera de/.test(ligneA) && /aucune pièce/.test(ligneA)
  && !(await tuiles()).includes('Avoir'), ligneA);
dit('[constat 9] le compte credite se lit : « Famille du banc (compte famille) »', /Le compte crédité : Famille du banc \(compte famille\)/.test(ligneA), ligneA);
await tape('#caisse-montant-du-genre', '20000');
await attend(300);
await touche('Espèces');
await photo('avoir-vente');
dit('20 000 F en especes : « Encaisser 20 000 F » ; la phrase dit le solde apres (20 000 F)', /^Encaisser 20 000 F$/.test(await boutonDuPied()) && /à 20 000 F/.test(plat((await textes('[data-caisse="sous-la-ligne"]'))[0])), await boutonDuPied());
dit('on encaisse : un depot sur le compte FAMILLE, Especes, la caisse Especes, date du jour, qui a encaisse ; aucune piece',
  await encaisse('/^Encaisser 20 000 F$/') && (() => true)(), await detail());
{
  const d = ((await lu('mnd_credits')) ?? []).find((m) => m.kind === 'depot' && m.holderType === 'family' && m.holderId === 'fam-1');
  dit('… le depot : 20 000 F, Especes, caisse Especes, date du jour, la note dit qui a encaisse, aucune facture n est nee', d?.amountXof === 20000 && d?.method === 'Espèces' && d?.cashbox === 'Espèces' && d?.date === AUJ
    && /encaissé par/.test(d?.note ?? '') && d?.invoiceId === undefined && ((await lu('mnd_invoices')) ?? []).length === invAvant, JSON.stringify(d));
  dit('« Encaisse » : verses sur son avoir, solde 20 000 F, aucune piece', /versés sur son avoir/.test(await detail()) && /solde 20 000 F/.test(await detail()) && /aucune pièce/.test(await detail()), await detail());
  dit('[constat 5] un avoir n a pas de piece : pas de « Voir la piece »', !(await textes('.trv-reussite__boutons button')).some((t) => t === 'Voir la pièce'), JSON.stringify(await textes('.trv-reussite__boutons button')));
}
dit('« Retour aux comptes » ramene a Comptes', await clique('Retour aux comptes', '.trv-reussite__boutons button') && (await attendQue(`location.hash.startsWith('#/comptes')`, 4000)), await hash());

/* ── 5. VAGUE C (17 décembre 2026) : L'ÉCHÉANCE PAR MTN NOTÉ, LA RÉFÉRENCE GARDÉE AU SERVEUR ── */
{
  const boutonEncaisser = () => evalue(`(() => { const b = [...document.querySelectorAll('.trv-ticket__pied button')].find((x) => /^Encaisser/.test(x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim())); return b ? { off: b.disabled, titre: b.title || '' } : null; })()`);
  const alerte = async () => plat((await textes('[role="alert"]')).join(' | '));
  await ouvre('#/caisse?formule=ab-1');
  await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`);
  await touche('Mobile money');
  await evalue(`(() => { const b = document.querySelector('[data-caisse="ligne-du-choix"] [data-option="momopay"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); return !!b; })()`);
  await attend(400);
  await tape('#momo-x-mot', 'Ama du banc');
  await attend(400);
  const sansRef = await boutonEncaisser();
  dit('[C] un mot sans reference : « Encaisser » reste ferme, et dit que la reference MTN est exigee pour une echeance', !!sansRef?.off && /la référence MTN de l’envoi est exigée/.test(sansRef?.titre ?? ''), JSON.stringify(sansRef));
  await tape('#momo-x-ref', '55 66 77 88');
  await attend(400);
  const avantC = rpcRecu.length;
  /* Hors ligne (la réservation sans réponse du réseau) : rien n'est écrit, c'est dit. */
  reserveRepond = null;
  await encaisse('/^Encaisser 25 000 F$/');
  dit('[C] la reservation sans reseau : rien n est ecrit (aucun versement au serveur), la vente le dit', rpcRecu.length === avantC && reserveRecu.length === 1 && /Hors ligne, la référence MTN ne peut pas être gardée|n’a pas pu garder la référence MTN/.test(await alerte()),
    `${await alerte()} | ${JSON.stringify(reserveRecu)}`);
  const premiere = reserveRecu[0] ?? {};
  dit('[C] la reservation tendue : MTN, la reference normalisee, le contrat de la formule, l identifiant du versement, tapee',
    premiere.p_fournisseur === 'mtn' && premiere.p_ref === '55667788' && premiere.p_porteur === 'contrat' && premiere.p_porteur_id === 'ab-1' && /^pay-/.test(premiere.p_versement_id ?? '') && premiere.p_lue === 'tapee',
    JSON.stringify(premiere));
  /* Déjà prise par une carte cadeau : refusée en clair, rien n'est écrit. */
  reserveRepond = { ok: false, raison: 'prise', versementId: 'cre-k-9', porteur: 'carte', porteurId: 'k-9' };
  await encaisse('/^Encaisser 25 000 F$/');
  dit('[C] deja prise par une carte cadeau : refusee, et la vente dit par quoi ; rien n est ecrit', rpcRecu.length === avantC && reserveRecu.length === 2
    && /Cette référence MTN est déjà encaissée \(une carte cadeau\)/.test(await alerte()), await alerte());
  /* Réservée : l'échéance s'écrit, sous l'identifiant réservé, sa note porte la référence et le mot. */
  reserveRepond = { ok: true, deja: false, ref: '55667788' };
  await encaisse('/^Encaisser 25 000 F$/');
  const vC = rpcRecu[avantC]?.p_versement ?? {};
  dit('[C] reservee : l echeance s ecrit une fois, sous l identifiant reserve, en MTN, la note porte « MTN ref. 55667788 · « Ama du banc » »',
    rpcRecu.length === avantC + 1 && reserveRecu.length === 3 && vC.id === reserveRecu[2]?.p_versement_id && vC.id === premiere.p_versement_id
    && /MTN/i.test(vC.moyen ?? '') && vC.note === 'Abonnement · MTN réf. 55667788 · « Ama du banc »' && vC.montantXof === 25000,
    JSON.stringify(vC));
  dit('[C] « Encaisse » : inscrits au contrat, sur la formule', /inscrits au contrat et sur sa pièce, sur la formule Formule Couronne du banc/.test(await detail()), await detail());
  await photo('vague-c-echeance-mtn');
  await clique('Retour aux abonnements', '.trv-reussite__boutons button');
  reserveRepond = null;
}

/* ── 4. À 390 PX ── */
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await ouvre('#/caisse?formule=ab-1');
dit('390 px : l echeance s ouvre, la ligne et la barre du pouce sont la', (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`))
  && (await evalue(`!!document.querySelector('.trv-totalbar')`)), await genreVu());
await photo('390-echeance');
await ouvre('#/caisse?carte=k-1');
dit('390 px : la carte deja reglee est REFUSEE (son code existe), la vente ne s ouvre pas', (await attendQue(`document.body.innerText.includes('Cette carte est déjà réglée')`, 5000)) && !(await evalue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"]')`)));
await photo('390-carte-refusee');
await ouvre('#/caisse?avoir=cl-a');
dit('390 px : l avoir a verser s ouvre au nom de l abonnee', (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="verser-avoir"]')`)) && (await evalue(`document.body.innerText.includes('Abonnee du banc')`)), await genreVu());
await photo('390-avoir');
/* Constat 9 : un foyer visé dont la cliente n'est pas : refusé à l'adresse. */
await ouvre('#/caisse?avoir=cl-a&foyer=fam-1');
dit('[constat 9] 390 px : une cliente qui n est pas du foyer vise est REFUSEE (l avoir irait sur un autre compte)', (await attendQue(`document.body.innerText.includes('pas de ce foyer')`, 5000))
  && !(await evalue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"]')`)));
/* Constat 4 : le paquet soldé ouvert à l'adresse ne propose rien, et le dit. */
await ouvre('#/caisse?formule=ab-2');
dit('[constat 4] 390 px : le paquet solde ne propose rien (« Ce paquet est solde »), aucun bouton d encaissement', (await attendQue(`!!document.querySelector('[data-caisse="ce-qu-elle-prend"][data-genre="echeance"]')`))
  && /Ce paquet est soldé/.test(plat((await textes('[data-caisse="plafond-de-l-echeance"]'))[0])) && (await evalue(`document.querySelector('#caisse-montant-du-genre')?.value`)) === ''
  && !(await evalue(`[...document.querySelectorAll('.trv-ticket__pied button, .trv-totalbar button')].some((b) => /^Encaisser/.test(b.textContent.trim()) && !b.disabled)`)),
  JSON.stringify([await textes('[data-caisse="plafond-de-l-echeance"]'), await evalue(`document.querySelector('#caisse-montant-du-genre')?.value`)]));

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nCe qu elle prend tient : l echeance par le serveur (ou en attente), la carte, l avoir, aucune piece.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
