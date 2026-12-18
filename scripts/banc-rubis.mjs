/* LE BANC DE RUBIS — `node scripts/banc-rubis.mjs [dossier des captures]`.

   18 décembre 2026, « construis » : la consultation qui construit son devis.
   `verifie-rubis` éprouve le pont, le moteur et les écrits ; ce banc construit
   le VRAI Trône (serveur Supabase injoignable), l'ouvre dans un vrai Chrome
   avec une session gardée et une journée inventée, et joue la consultation :
     1. la page s'ouvre dans la coquille, la cliente du jour y est ;
     2. un toucher l'assoit, « Commencer » ouvre la consultation ;
     3. au choix : deux à quatre propositions, deux onglets (« Son écran »,
        pas encore branché, n'y est pas) ;
     4. « Remettre le bilan » ÉCRIT : un devis accepté au total de l'écran, ses
        lignes au Catalogue, son bilan au registre, ses réponses sur sa fiche,
        et la fenêtre du rendez-vous pour poser la séance ;
     5. reprise : la même consultation ne crée pas une seconde pièce ;
     6. au téléphone, rien ne déborde.
   L'horloge est figée au vendredi 18 décembre 2026, 10 h à Cotonou. Toutes les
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-rubis-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-rubis-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-rubis-chrome-'));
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
const INSTANT = Date.UTC(2026, 11, 18, 9, 0, 0);
const UID = 'u-banc-rubis';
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
const AUJ = '2026-12-18';
const SV = (sid, code, nom, prix, duree) => ({ id: sid, ...(code ? { code } : {}), categoryId: '', name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const RDV = (rid, jour, heure, statut, sid) => ({ id: rid, branchId: M, clientId: 'cl-k', serviceIds: [sid], date: jour, time: heure, status: statut, master: 'Expert' });
/* Les clés (codes ou identifiants) sont celles par lesquelles Rubis reconnaît une fiche ; les prix sont inventés. */
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [{ id: 'cl-k', branchId: M, name: 'Mme K. du banc', phone: '0100000001', city: '', persona: '', since: '2025-03-10', segments: [], lockCount: 136, longueur: 'mi-long', notes: 'Préfère le matin.' }],
  'trone::mnd_catalog_services': [
    SV('sv-lavage', 'PLT·05·ESS·C', 'Lavage du banc', 8000, 30), SV('sv-lavage-plus', 'PLT·05·SIG·C', 'Lavage approfondi du banc', 12000, 45),
    SV('sv-reprise', 'ATL·II·E', 'Reprise du banc', 25000, 90), SV('sv-reprise-plus', 'ATL·II·L', 'Reprise Signature du banc', 35000, 120),
    SV('sv-hydra', 'PLT·10·M', 'Hydratation du banc', 20000, 60), SV('sv-hydra-leger', 'PLT·10·L', 'Hydratation légère du banc', 18000, 45),
    SV('sv-detox', 'PLT·20·C', 'Détox du banc', 15000, 60), SV('sv-vivifiant', 'PLT·30·C', 'Vivifiant du banc', 12000, 30),
    SV('sv-gbeji-sublimation', '', 'Sublimation du banc', 10000, 30), SV('sv-retouches-post-reprise', '', 'Retouche du banc', 5000, 30),
    SV('sv-koko-bilan', '', 'Consultation du banc', 10000, 30),
  ],
  'trone::mnd_catalog_products': [
    { id: 'pr-vapo-hydra-mist-350-ml', categoryId: 'home-rituals', name: 'Brume du banc', priceXof: 10000, stock: 5, order: 1 },
    { id: 'pr-bonnet-en-soie-l', categoryId: 'home-rituals', name: 'Bonnet du banc', priceXof: 8000, stock: 3, order: 2 },
  ],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [
    RDV('r-avant-1', '2026-08-20', '10:00', 'honoré', 'sv-reprise'), RDV('r-avant-2', '2026-10-02', '10:00', 'honoré', 'sv-reprise'),
    RDV('r-jour', AUJ, '10:00', 'confirmé', 'sv-koko-bilan'),
  ],
  'trone::mnd_invoices': [],
  'trone::mnd_bilans': [],
};
const VIDE = { temps: 0, client: null, recherche: '', bilan: null, bloc: 0, locks: null, longueur: null, recompte: false, rep: {}, dernier: null, horizon: null, env: null, ajuste: false, edits: {}, issue: null, choix: null, motif: null, date: null, onglet: 0, module: 0, exp: null, nomN: '', telN: '', homN: false, loin: 0, rem: '', prixO: {}, prixM: {}, brouillons: {} };
const seme = (plus = {}) => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(${JSON.stringify({ ...DONNEES, ...plus })})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(2200); };
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
const attendQue = async (expr, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
/** Le bouton de l'écran de Rubis dont le texte commence par ce libellé. */
const touche = async (debut) => { const ok = await evalue(`(() => { const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = [...document.querySelectorAll('.rubis button')].find((x) => dit(x).startsWith(${JSON.stringify(debut)}) && !x.disabled && getComputedStyle(x).display !== 'none'); if (b) b.click(); return !!b; })()`); await attend(600); return ok; };
/** Le bouton de l'écran de Rubis dont le texte contient ce mot (les bilans commencent par leur genre). */
const toucheQui = async (mot) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.rubis button')].find((x) => x.textContent.includes(${JSON.stringify(mot)}) && !x.disabled && getComputedStyle(x).display !== 'none'); if (b) b.click(); return !!b; })()`); await attend(600); return ok; };
/** Un bouton de la page (coquille, fenêtre) au libellé exact. */
const clique = async (libelle) => { const ok = await evalue(`(() => { const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = [...document.querySelectorAll('button')].find((x) => dit(x) === ${JSON.stringify(libelle)} && !x.disabled && x.getClientRects().length > 0); if (b) b.click(); return !!b; })()`); await attend(900); return ok; };
const ecran = async () => plat(await evalue(`document.querySelector('.rubis')?.parentElement?.innerText ?? ''`));
const montant = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
const totalDe = (p) => Math.max(0, p.lines.reduce((s, l) => s + l.qty * l.unitXof, 0) - (p.globalDiscountXof ?? 0));

/* ── 1. LA PAGE S'OUVRE DANS LA COQUILLE ── */
await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
dit('la consultation s ouvre dans le Trone', (await evalue(`document.querySelectorAll('.rubis').length`)) >= 1 && /attendues aujourd’hui/i.test(await ecran()), (await ecran()).slice(0, 120));
dit('la cliente du jour y est, a son heure, avec ses venues', /10 h\s*Mme K\. du banc\s*2 venues/.test(await ecran()), (await ecran()).slice(0, 260));
dit('rien de la maquette : ni le mot, ni ses clientes inventees', !/maquette/i.test(await ecran()) && !/Mme T\./.test(await ecran()), '');
const liens = (await evalue(`[...document.querySelectorAll('a, button')].filter((x) => x.getClientRects().length > 0).map((x) => x.textContent.replace(/\\s+/g, ' ').trim())`)) ?? [];
dit('elle entre en onglet de « Demandes » : « Nouvelle consultation », sans rubrique de plus', liens.includes('Nouvelle consultation') && liens.includes('Les demandes') && liens.includes('Les consultations') && !liens.includes('La consultation'), JSON.stringify(liens.filter((t) => /consultation|demande/i.test(t))));
dit('ses prix sont ceux du Catalogue : plus de date de maquette', /Prix du Catalogue/.test(await ecran()) && !/Prix au 17/.test(await ecran()), '');
await photo('rubis-1-la-cliente');

/* ── 2. UN TOUCHER L’ASSOIT, LE BILAN CHOISI OUVRE LA CONSULTATION ── */
dit('un toucher sur sa ligne', await touche('10 h'));
dit('son suivi est suggere : « Quel bilan ? »', /Quel bilan \?/.test(await ecran()), '');
const etat1 = await lu('mnd_rubis_brouillon');
dit('la tete assise : sa fiche, ses 136 locks mi-longues', etat1?.client === 'cl-k' && etat1?.locks === 136 && etat1?.longueur === 1, JSON.stringify([etat1?.client, etat1?.locks, etat1?.longueur, etat1?.bilan]));
/* Choisir le bilan ouvre la consultation : pas de bouton de plus à toucher. */
dit('un toucher sur « Suivi » choisit le bilan', await toucheQui('Suivi'));
dit('la consultation est ouverte', (await lu('mnd_rubis_brouillon'))?.temps === 1, String((await lu('mnd_rubis_brouillon'))?.temps));
dit('deux onglets sur le cote, « Son écran » n y est pas', !/Son écran/.test(await ecran()) && /Devis/.test(await ecran()) && /Bilan/.test(await ecran()), '');
await photo('rubis-2-la-consultation');

/* ── 3. SON CHOIX : LES PROPOSITIONS ── */
const REP = { jauge_cuir: 4, jauge_racines: 3, jauge_hydratation: 2, jauge_densite: 4, lavage_qui: 'La Maison', lavage_maison: 'Essentiel', hydra_chez_elle: ['Rien'], rythme_choisi: '8 semaines', meche_cm: 23 };
await seme({ 'trone::mnd_rubis_brouillon': { ...VIDE, client: 'cl-k', bilan: 4, locks: 136, longueur: 1, rep: REP, temps: 2, issue: 'choisit', choix: 1, date: 0 } });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
const vu3 = await ecran();
const propositions = ['Essentiel', 'Confort', 'Signature', 'Sur mesure'].filter((n) => vu3.includes(n));
dit('deux a quatre propositions, de l Essentiel a la Signature', propositions.length >= 2 && propositions.length <= 4 && propositions[0] === 'Essentiel', JSON.stringify(propositions));
dit('les prix sont ceux du Catalogue du banc, en francs', /\d F/.test(vu3) && !/NaN|undefined/.test(vu3), '');
dit('rien n est encore ecrit', ((await lu('mnd_invoices')) ?? []).length === 0 && ((await lu('mnd_bilans')) ?? []).length === 0, '');
await photo('rubis-3-son-choix');

/* ── 4. « REMETTRE LE BILAN » ÉCRIT ── */
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')).length > 0`, 9000);
await attend(1200);
const pieces = (await lu('mnd_invoices')) ?? [];
const devis = pieces.find((p) => p.kind === 'devis');
dit('un devis, un seul, accepte, a son nom', pieces.length === 1 && devis?.status === 'acceptée' && devis?.clientId === 'cl-k' && /^MND-D/.test(devis?.number ?? ''), JSON.stringify(pieces.map((p) => [p.kind, p.number, p.status, p.clientId])));
dit('ses lignes viennent du Catalogue ou de la Gamme', !!devis && devis.lines.length > 0 && devis.lines.every((l) => l.serviceId || l.produitId || l.evaluation), JSON.stringify(devis?.lines.map((l) => [l.label, l.serviceId ?? l.produitId, l.qty, l.unitXof, l.semaine])));
const vu4 = await ecran();
dit('le total de la piece est celui que l ecran montre', !!devis && totalDe(devis) > 0 && vu4.includes(montant(totalDe(devis))), `${devis ? montant(totalDe(devis)) : ''}`);
dit('elle est au fauteuil (son rendez-vous du jour) : le devis lui est remis', !!devis?.remisLe && !!devis?.auFauteuil, JSON.stringify([devis?.remisLe, devis?.auFauteuil]));
const bilans = (await lu('mnd_bilans')) ?? [];
dit('son bilan est au registre, dans la serie des consultations', bilans.length === 1 && bilans[0].clientId === 'cl-k' && bilans[0].numero === 'MND-BC-2026-0001' && bilans[0].jauges.length === 4 && !/Place tenue|24 h|Votre séance/.test(bilans[0].resume ?? ''), JSON.stringify(bilans.map((b) => [b.numero, b.prestation, b.jauges.length, b.resume])));
const fiche = ((await lu('mnd_clients')) ?? []).find((c) => c.id === 'cl-k');
dit('ses reponses sont sur sa fiche, sa note d avant est gardee', /^Préfère le matin\./.test(fiche?.notes ?? '') && /── Consultation · Suivi · 18 décembre 2026 ──/.test(fiche?.notes ?? '') && fiche?.rythmeSemaines === 8, (fiche?.notes ?? '').slice(0, 160));
dit('la fenetre du rendez-vous s ouvre pour poser la seance', /Planifier la séance/.test(await evalue(`document.body.innerText`)), '');
await photo('rubis-4-la-seance');
/* On referme sans poser : l'écran le dit, et le bouton reste. */
await evalue(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /^(Annuler|Fermer)$/.test(x.textContent.trim()) || x.getAttribute('aria-label') === 'Fermer'); if (b) b.click(); return !!b; })()`);
await attend(900);
const vu5 = await ecran();
dit('sans seance posee, l ecran le dit et garde « Poser la séance »', /Poser la séance/.test(vu5) && /écrit dans le trône/i.test(vu5) && vu5.includes(devis?.number ?? '???'), vu5.slice(0, 200));
dit('ce qui est ecrit se lit a l ecran : fiche, devis, rendez-vous, bilan', /Fiche cliente/.test(vu5) && /MND-BC-2026-0001/.test(vu5), '');
dit('aucune promesse en l air sur son bilan', !/Place tenue/.test(vu5) && !/D’un toucher, sur WhatsApp/.test(vu5), '');
await photo('rubis-5-le-bilan');

/* ── 4 bis. LA SÉANCE SE POSE AU CARNET ── */
dit('« Poser la séance » rouvre la fenêtre', await clique('Poser la séance') && /Planifier la séance/.test(await evalue(`document.body.innerText`)), '');
const pose = await clique('Mettre en attente');
dit('la séance se garde depuis la fenêtre', pose, pose ? '' : JSON.stringify(await evalue(`[...document.querySelectorAll('button')].filter((x) => x.getClientRects().length > 0).map((x) => x.textContent.trim() + (x.disabled ? ' (éteint)' : '')).filter((t) => /Confirmer|attente|Annuler|Fermer/.test(t))`)));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_appointments') || '[]')).some((a) => a.devisId)`, 6000);
await clique('Fermer');
await attend(1200);
const rdvs6 = (await lu('mnd_appointments')) ?? [];
const seance6 = rdvs6.find((a) => a.devisId === devis?.id);
dit('un rendez-vous est au Carnet, relié à son devis, avec ses prestations', !!seance6 && seance6.clientId === 'cl-k' && (seance6.serviceIds ?? []).length > 0, JSON.stringify(seance6 ? [seance6.date, seance6.time, seance6.status, seance6.serviceIds] : rdvs6.map((a) => [a.id, a.devisId])));
const devis6 = ((await lu('mnd_invoices')) ?? []).find((p) => p.id === devis?.id);
dit('le devis passe « confirmé », relié à la séance', devis6?.status === 'confirmé' && devis6?.apptId === seance6?.id, JSON.stringify([devis6?.status, devis6?.apptId]));
dit('l acompte de l écran est demandé sur le rendez-vous : 30 %', !!seance6 && !!devis && seance6.depositXof === Math.round(totalDe(devis) * 0.3), JSON.stringify([seance6?.depositXof, devis ? Math.round(totalDe(devis) * 0.3) : null]));
const bilan6 = ((await lu('mnd_bilans')) ?? [])[0];
dit('son bilan dit enfin sa séance : le jour et l heure du Carnet', /Votre séance : /.test(bilan6?.resume ?? '') && !!seance6 && (bilan6?.resume ?? '').includes(`${+seance6.time.slice(0, 2)} h`), bilan6?.resume ?? '');
const vu6 = await ecran();
dit('l écran le dit : séance posée, au Carnet', /Séance posée au Carnet/.test(await evalue(`document.body.innerText`)) && /au Carnet/.test(vu6), vu6.slice(0, 160));
dit('toujours un devis, un bilan', ((await lu('mnd_invoices')) ?? []).length === 1 && ((await lu('mnd_bilans')) ?? []).length === 1, '');
await photo('rubis-5b-la-seance-posee');

/* ── 5. REPRISE : PAS DE SECONDE PIÈCE ── */
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
await attend(1500);
dit('la page rechargee : toujours un devis, un bilan', ((await lu('mnd_invoices')) ?? []).length === 1 && ((await lu('mnd_bilans')) ?? []).length === 1, JSON.stringify([((await lu('mnd_invoices')) ?? []).length, ((await lu('mnd_bilans')) ?? []).length]));
dit('… et une seule note de consultation sur sa fiche', ((((await lu('mnd_clients')) ?? []).find((c) => c.id === 'cl-k')?.notes ?? '').match(/── Consultation ·/g) ?? []).length === 1, '');

/* ── 5 bis. UNE NOUVELLE VENUE DONT LE NUMÉRO EST DÉJÀ AU CARNET ── */
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': { ...VIDE, client: 'nouvelle', nomN: 'Mme N. du banc', telN: '0100000001', bilan: 4, locks: 120, longueur: 1, rep: REP, temps: 2, issue: 'reflechit' } });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
dit('nouvelle venue : « Remettre le bilan »', await touche('Remettre le bilan'));
await attend(1800);
const corps7 = plat(await evalue(`document.body.innerText`));
dit('son numéro est déjà au carnet : l écran le dit, et nomme la fiche', /Ce numéro est déjà au carnet : Mme K\. du banc\./.test(corps7), corps7.slice(0, 200));
dit('… et rien ne s écrit avant le choix : ni fiche, ni devis', ((await lu('mnd_clients')) ?? []).length === 1 && ((await lu('mnd_invoices')) ?? []).length === 0 && ((await lu('mnd_bilans')) ?? []).length === 0, JSON.stringify([((await lu('mnd_clients')) ?? []).length, ((await lu('mnd_invoices')) ?? []).length]));
dit('… et l écran ne dit pas « Tout est écrit » : il dit ce qui retient', !/Tout est écrit/.test(corps7) && /Une fiche porte déjà ce numéro/.test(corps7) && /Rien n’est encore écrit/.test(corps7), '');
await photo('rubis-7-numero-deja-au-carnet');
dit('« Créer une autre fiche »', await clique('Créer une autre fiche'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')).length > 0`, 8000);
await attend(1200);
const clients7 = (await lu('mnd_clients')) ?? [];
const neuve7 = clients7.find((c) => c.id !== 'cl-k');
dit('une fiche de plus, à son nom, et une seule', clients7.length === 2 && neuve7?.name === 'Mme N. du banc' && neuve7?.phone === '0100000001' && neuve7?.civilite === 'madame', JSON.stringify(clients7.map((c) => [c.id === 'cl-k' ? 'cl-k' : 'neuve', c.name, c.civilite])));
const ancienne7 = clients7.find((c) => c.id === 'cl-k');
dit('la fiche déjà au carnet n est pas touchée', ancienne7?.notes === 'Préfère le matin.' && ancienne7?.lockCount === 136 && ancienne7?.name === 'Mme K. du banc', JSON.stringify([ancienne7?.notes, ancienne7?.lockCount]));
const pieces7 = (await lu('mnd_invoices')) ?? [];
dit('elle réfléchit : un devis « envoyée », sur SA fiche', pieces7.length === 1 && pieces7[0].kind === 'devis' && pieces7[0].status === 'envoyée' && pieces7[0].clientId === neuve7?.id, JSON.stringify(pieces7.map((x) => [x.kind, x.status, x.clientId === neuve7?.id])));
dit('sans rendez-vous, rien ne part chez elle : devis non remis, aucun bilan au registre', !pieces7[0]?.remisLe && ((await lu('mnd_bilans')) ?? []).length === 0, JSON.stringify([pieces7[0]?.remisLe ?? null, ((await lu('mnd_bilans')) ?? []).length]));
const vu7 = await ecran();
dit('… et l écran le dit', /rien ne part chez elle sans rendez-vous/.test(vu7) && /gardé à la Maison/.test(vu7), vu7.slice(0, 120));
dit('ses 120 locks sont sur sa fiche', neuve7?.lockCount === 120 || (neuve7?.comptages ?? []).some((x) => x.locks === 120), JSON.stringify([neuve7?.lockCount, neuve7?.comptages]));

/* ── 6. AU TÉLÉPHONE ── */
const deborde = async () => evalue(`(() => { const z = document.querySelector('.rubis'); return z ? [...document.querySelectorAll('.rubis *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0).length : -1; })()`);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(900);
dit('au telephone, rien ne deborde', (await deborde()) === 0, String(await deborde()));
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await photo('rubis-6-telephone', 390, 844, true);
dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nRubis tient : la cliente du jour, la consultation, ses propositions, le bilan remis et ce qu il ecrit.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
