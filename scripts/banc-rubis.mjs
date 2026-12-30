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
     7. SON TÉLÉPHONE (lot 2) : « Ouvrir sur son téléphone » pose une pièce sans
        ligne et son offre ; SA PAGE (devis.html, la fonction jouée par le banc
        avec les règles de shared/devis-en-direct) lit ses propositions, refuse
        un « Valider » sur un devis ajusté entre-temps, écrit son choix ; le
        Trône le suit, rouvre ses choix ; elle choisit encore, accepte, prend sa
        place ; « Remettre le bilan » ne touche pas à ses lignes et la séance se
        pose à SA place ; une nouvelle venue, une cliente sans rendez-vous :
        le devis reste à la Maison ;
     8. LE CARNET (lot 2c) : sa consultation passée se dit dans sa carte et
        préremplit ce qui ne change pas (« Sa fiche ») ; la consultation du
        jour s'écrit au carnet ; menée sur un autre poste, elle reprend où
        elle en était et retouche LE MÊME devis ;
     9. SON PROGRAMME (lot 3a) : la Facturation et sa fiche lisent le devis
        venue par venue ; la séance posée reconnaît l'acompte réglé sur sa
        page, sans le redemander ; puis (lot 3b) « Poser » la semaine 4 :
        la venue va au Carnet avec son devis et sa semaine, sans acompte
        demandé, et « Créer la facture » se retire d'un programme à venues ;
    10. (lot 4a) le menu de son rendez-vous du jour au Carnet, puis sa fiche,
        ouvrent sa consultation, elle déjà assise ;
    11. (lot 4b) le prix des cheveux volumineux, changé pour elle puis gardé
        pour toutes, écrit sa fiche du Catalogue ;
    12. (lot 4c) l'onglet « Les règles » dit les six règles, avec les
        nombres du moteur et le prix lu au Catalogue ;
    17. LE DEVIS D'UNE CRÉATION (30 décembre) : Essentiel, Confort, Signature,
        la remise globale d'un toucher, la pièce écrite ;
     6. au téléphone, rien ne déborde.
   L'horloge est figée au vendredi 18 décembre 2026, 10 h à Cotonou. Toutes les
   données sont inventées. */
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, statSync, renameSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const racine = path.resolve(import.meta.dirname, '..');
const captures = process.argv[2] || '';
if (captures) mkdirSync(captures, { recursive: true });
const dejaConstruit = process.env.BANC_CONSTRUIT || '';
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-rubis-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html')) || !existsSync(path.join(construit, 'devis.html'))) {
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
        ...process.env, VITE_APPS: 'trone,devis', VITE_SUPABASE_URL: 'http://127.0.0.1:9', VITE_SUPABASE_ANON_KEY: 'faux', VITE_ALLOW_OPEN: 'false', VITE_BUILD_ID: 'banc', VITE_BASE: '/',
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
const chrome = spawn(process.env.BANC_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', ...(process.env.BANC_CHROME ? ['--no-sandbox'] : []), '--disable-gpu', '--no-first-run',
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

/* ── LA FONCTION DU DEVIS, JOUÉE PAR LE BANC (lot 2) ──
   `devis-en-direct` n'est pas jointe : le banc rejoue ses quatre gestes (lire,
   valider, accepter, confirmer) avec les MÊMES règles, celles de
   `shared/devis-en-direct.ts`, dont la fonction porte la copie mot pour mot ;
   `verifie-le-devis-en-direct` tient la copie et la fonction à ces règles.
   La pièce vit ici, comme dans la base : le banc la passe du Trône à la
   fonction, et de la fonction au Trône. */
const regles = mkdtempSync(path.join(tmpdir(), 'banc-rubis-regles-'));
await build({ entryPoints: [path.join(racine, 'src/shared/devis-en-direct.ts')], bundle: true, format: 'esm', platform: 'node', outfile: path.join(regles, 'dv.mjs'), logLevel: 'error' });
const DV = await import(pathToFileURL(path.join(regles, 'dv.mjs')).href);
const fonction = { piece: null, versions: [], gestes: [] };
const laPage = () => DV.pageDuDevisEnDirect({ devis: fonction.piece, maintenant: new Date() });
const joue = (b) => {
  fonction.gestes.push(String(b.action ?? ''));
  const d = fonction.piece;
  if (!d || d.lienDuDevis?.jeton !== String(b.jeton ?? '')) return [200, { ok: true, page: { etat: 'introuvable' } }];
  const l = d.lienDuDevis;
  const quand = new Date().toISOString();
  if (b.action === 'lire') {
    if (!l.ouvertLe) fonction.piece = { ...d, lienDuDevis: { ...l, ouvertLe: quand } };
    return [200, { ok: true, page: laPage() }];
  }
  if (b.action === 'valider') {
    fonction.versions.push(b.version ?? null);
    if (l.valideLe) return [200, { ok: true, deja: true, page: laPage() }];
    if (l.accepteLe) return [409, { error: 'deja_accepte' }];
    const choix = { modele: String(b.modele ?? '').trim(), options: Array.isArray(b.options) ? b.options.map(String) : [] };
    if (!DV.choixValable(d.devisDuFauteuil, choix)) return [400, { error: 'choix' }];
    const v = String(d.devisDuFauteuil?.version ?? '');
    if (v && b.version != null && String(b.version) !== v) return [409, { error: 'devis_change', page: laPage() }];
    const { lignes, deductionXof, remiseXof, libelle } = DV.lignesDuChoix(d.devisDuFauteuil, choix, Number(d.devisDuFauteuil?.deductionXof) || 0);
    if (!lignes.length) return [400, { error: 'choix' }];
    fonction.piece = {
      ...d, status: 'envoyée',
      lines: lignes.map((x, i) => ({ ...x, id: `dv-${String(b.jeton).slice(0, 8)}-${i + 1}`, label: x.label, qty: x.qty, unitXof: x.unitXof, discountPct: x.discountPct ?? 0, discountXof: x.discountXof ?? 0 })),
      globalDiscountPct: 0, globalDiscountXof: deductionXof + remiseXof, ...(libelle ? { discountLabel: libelle } : {}),
      choixDeLaCliente: { modele: choix.modele, options: choix.options, valideLe: quand },
      lienDuDevis: { ...l, valideLe: quand },
    };
    return [200, { ok: true, page: laPage() }];
  }
  if (b.action === 'accepter') {
    if (l.accepteLe) return [200, { ok: true, deja: true, page: laPage() }];
    if (!l.valideLe) return [409, { error: 'pas_valide', page: laPage() }];
    fonction.piece = { ...d, status: 'acceptée', lienDuDevis: { ...l, accepteLe: quand } };
    return [200, { ok: true, page: laPage() }];
  }
  if (b.action === 'confirmer') {
    const jour = String(b.jour ?? '').trim();
    const heure = String(b.heure ?? '').trim();
    if (!(d.devisDuFauteuil?.places ?? []).some((x) => x.jour === jour && x.heure === heure)) return [400, { error: 'place' }];
    if (!l.accepteLe) return [409, { error: 'pas_accepte' }];
    fonction.piece = { ...d, status: 'confirmé', lienDuDevis: { ...l, place: { jour, heure }, placeLe: quand } };
    return [200, { ok: true, page: laPage() }];
  }
  return [400, { error: 'action' }];
};
/* Les lignes déposées dans la salle d'attente (la relance du devis, lot 2b). */
const deposees = [];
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
  if (/\/rest\/v1\/envois/.test(request.url) && request.method === 'POST') {
    try { const b = JSON.parse(request.postData ?? '[]'); deposees.push(...(Array.isArray(b) ? b : [b])); } catch { /* rien */ }
    void rend(requestId, 201, []); return;
  }
  if (/\/functions\/v1\/devis-en-direct/.test(request.url)) {
    let corps = {};
    try { corps = JSON.parse(request.postData ?? '{}'); } catch { corps = {}; }
    const [code, reponse] = joue(corps);
    void rend(requestId, code, reponse); return;
  }
  void cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
});
await cdp('Runtime.enable');
await cdp('Page.enable');
/* Les téléchargements tombent dans le dossier des captures quand il y en a un (25 décembre 2026) : le PDF d'une proposition s'y retrouve, preuve qu'il s'écrit et papier à montrer. */
if (captures) await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.resolve(captures) });
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await cdp('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Porto-Novo' });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const Vraie = Date; const fige = ${INSTANT};
  class Figee extends Vraie { constructor(...a) { if (a.length === 0) super(fige); else super(...a); } static now() { return fige; } }
  globalThis.Date = Figee;
})();` });
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' }, { urlPattern: '*/functions/v1/devis-en-direct*' }, { urlPattern: '*/rest/v1/envois*' }] });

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
  /* Le modèle de la relance du devis, approuvé (lot 2b) : sans lui, rien ne se dépose. */
  'trone::mnd_modeles_meta': { notes: { devis_pret: { etat: 'approuve', le: '2026-12-18T08:00:00.000Z', parQui: 'banc' } } },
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

/* ── 3 bis. L'ACOMPTE À SA MAIN (Yéman, 26 décembre 2026) : sous « Sa décision », la ligne de l'acompte se règle ; on revient à 30 % pour la suite du banc. ── */
dit('la ligne de l acompte est la, a 30 % sans rien toucher', (await evalue(`!!document.querySelector('[data-rubis-acompte]')`)) && /Acompte · 30 %/.test(vu3), '');
dit('un toucher sur « 50 % »', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-acompte] button')].find((x) => x.textContent.trim() === '50 %'); if (b) b.click(); return !!b; })()`));
await attend(800);
const vu3b = await ecran();
const brouillon3b = await lu('mnd_rubis_brouillon');
dit('le compte dit « Acompte · 50 % », le brouillon porte le taux', /Acompte · 50 %/.test(vu3b) && brouillon3b?.acomptePct === 50, JSON.stringify([brouillon3b?.acomptePct, (vu3b.match(/Acompte[^F]*F/) || [''])[0]]));
dit('retour a 30 % d un toucher', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-acompte] button')].find((x) => x.textContent.trim() === '30 %'); if (b) b.click(); return !!b; })()`));
await attend(800);
dit('le compte redit « Acompte · 30 % »', /Acompte · 30 %/.test(await ecran()) && (await lu('mnd_rubis_brouillon'))?.acomptePct === 30, '');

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
/* L'ACOMPTE ATTEND SON OUI (24 décembre 2026) : le choix au fauteuil n'est pas son oui, le rendez-vous ne porte aucun acompte tant qu'elle n'a pas accepté le devis. */
dit('aucun acompte sur le rendez-vous tant qu elle n a pas dit oui au devis', !!seance6 && !!devis && !(seance6.depositXof > 0) && !seance6.depositConfirmed, JSON.stringify([seance6?.depositXof, seance6?.depositConfirmed]));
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

/* ── 7. SON TÉLÉPHONE, EN DIRECT (lot 2) ──
   Le Trône ouvre ses propositions ; sa page les lit ; la Maison ajuste son
   devis pendant qu'elle lit ; elle valide, la consultation rouvre ses choix,
   elle valide encore, accepte, prend sa place ; le Trône suit chacun de ses
   gestes, et « Remettre le bilan » ne touche pas à ses lignes. */
const BROUILLON_TEL = { ...VIDE, client: 'cl-k', bilan: 4, locks: 136, longueur: 1, rep: REP, temps: 2 };
const carte = () => evalue(`document.querySelector('[data-rubis="telephone"]')?.innerText ?? ''`).then(plat);
const etapesFaites = () => evalue(`[...document.querySelectorAll('[data-rubis="telephone"] ol li')].filter((x) => getComputedStyle(x).backgroundColor === 'rgb(30, 33, 80)').map((x) => x.textContent.trim())`);
const debordeTel = async () => evalue(`[...document.querySelectorAll('.rubis *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0).length`);
/* Sa page : la carte d'une proposition, par son nom (le premier texte de la carte, pas ce qu'elle contient). */
const prendLaProposition = async (nom) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.dv-carte-choix')].find((x) => (x.children[1]?.childNodes[0]?.textContent ?? '').trim() === ${JSON.stringify(nom)}); if (b) b.click(); return !!b; })()`); await attend(500); return ok; };
const pageDuTelephone = async () => plat(await evalue('document.body.innerText'));
/* La pièce passe de la fonction au Trône : la base la rend, le Trône la relit. */
const rendAuTrone = (piece) => evalue(`(() => { const k = 'trone::mnd_invoices'; const l = JSON.parse(localStorage.getItem(k) || '[]'); localStorage.setItem(k, JSON.stringify(l.map((i) => (i.id === ${JSON.stringify(piece.id)} ? ${JSON.stringify(piece)} : i)))); return true; })()`);
const ouvreLeTrone = async () => {
  await cdp('Page.navigate', { url: `${origine}/` });
  await attend(7000);
  await ouvre('#/la-consultation');
  await attendQue(`!!document.querySelector('[data-rubis="telephone"]')`, 12000);
  await attend(2000);
};
const ouvreSaPage = async (jeton, attendu) => {
  await cdp('Page.navigate', { url: `${origine}/devis.html?d=${jeton}` });
  return attendQue(`${attendu}.test(document.body.innerText)`, 12000);
};

await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': BROUILLON_TEL });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('[data-rubis="telephone"]')`, 12000);
const vu8 = await ecran();
dit('la carte « Son téléphone » est avec ses propositions, prête', /Elle lit ses propositions, et dit oui d’un toucher\./.test(await carte()), await carte());
dit('« Ouvrir sur son téléphone »', await clique('Ouvrir sur son téléphone'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')).length > 0`, 6000);
await attend(800);
const piece8 = ((await lu('mnd_invoices')) ?? [])[0];
const offre8 = piece8?.devisDuFauteuil;
dit('une pièce, et sans ligne : ses propositions sont dans l offre', ((await lu('mnd_invoices')) ?? []).length === 1 && piece8?.kind === 'devis' && piece8.status === 'envoyée' && piece8.lines.length === 0 && piece8.clientId === 'cl-k', JSON.stringify([piece8?.kind, piece8?.status, piece8?.lines?.length]));
dit('son lien et son offre : 2 a 4 propositions, ses places, 30 % d acompte, une marque', /^[2-9a-hjkmnp-z]{14}$/.test(piece8?.lienDuDevis?.jeton ?? '') && offre8?.propositions === true && offre8.modeles.length >= 2 && offre8.modeles.length <= 4 && (offre8.places ?? []).length >= 2 && offre8.acomptePct === 30 && /^o[0-9a-z]+$/.test(offre8.version ?? ''), JSON.stringify([offre8?.modeles?.map((m) => [m.id, m.nom, m.xof]), offre8?.places, offre8?.version]));
dit('chaque proposition porte ses lignes, ce qu elle contient, les prestations de sa seance', (offre8?.modeles ?? []).every((m) => (m.lignes ?? []).length > 0 && (m.contenu ?? []).length > 0 && (m.prestations ?? []).length > 0), JSON.stringify(offre8?.modeles?.map((m) => [m.nom, (m.lignes ?? []).length, (m.contenu ?? []).length])));
dit('les propositions de l offre sont celles de l ecran, a leur prix', (offre8?.modeles ?? []).every((m) => vu8.includes(m.nom) && vu8.includes(montant(m.xof))), JSON.stringify(offre8?.modeles?.map((m) => [m.nom, montant(m.xof), vu8.includes(montant(m.xof))])));
dit('elle est au fauteuil : la piece suit son rendez-vous du jour', piece8?.apptId === 'r-jour' && !!piece8?.auFauteuil && !!piece8?.remisLe, JSON.stringify([piece8?.apptId, !!piece8?.auFauteuil, !!piece8?.remisLe]));
for (let i = 0; i < 30 && !deposees.some((d) => d?.data?.type === 'relance-devis'); i++) await attend(200);
const relance8 = deposees.filter((d) => d?.data?.type === 'relance-devis');
const r8 = relance8[0]?.data;
dit('la relance a trois jours est deposee : une ligne, ce devis, son jeton, lundi 21 a 10 h, devis_pret et son bouton',
  relance8.length === 1 && relance8[0].id === `env-relance-devis-${piece8?.id}` && r8.devisId === piece8?.id && r8.jeton === piece8?.lienDuDevis?.jeton
    && r8.partA === '2026-12-21T09:00:00.000Z' && r8.statut === 'en-attente' && r8.clientId === 'cl-k' && r8.colis?.modele === 'devis_pret' && /^229/.test(r8.colis?.numero ?? '')
    && r8.colis?.composants?.[1]?.parameters?.[0]?.text === `d-${piece8?.lienDuDevis?.jeton}` && !!r8.colis?.composants?.[0]?.parameters?.[0]?.text,
  JSON.stringify(relance8.map((d) => [d.id, d.data?.partA, d.data?.devisId, d.data?.colis?.modele])));
dit('son QR est a l ecran, et la carte dit « Prêt »', (await evalue(`!!document.querySelector('[data-rubis="telephone"] svg')`)) && /Prêt · elle ne l’a pas encore ouvert/.test(await carte()), await carte());
dit('rien d autre ne s ecrit : ni bilan, ni seance', ((await lu('mnd_bilans')) ?? []).length === 0 && !((await lu('mnd_appointments')) ?? []).some((a) => a.devisId), '');
dit('« Envoyer sur son WhatsApp », hors reseau : l ecran ne le dit pas parti', (await clique('Envoyer sur son WhatsApp')) && (await attendQue(`/son lien partira dès son retour|Son lien n’est pas parti/.test(document.body.innerText)`, 8000)), plat(await evalue(`document.querySelector('[role=status]')?.textContent ?? ''`)));
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(900);
dit('au telephone, la carte ouverte ne deborde pas', (await debordeTel()) === 0, String(await debordeTel()));
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await evalue(`document.querySelector('[data-rubis="telephone"]')?.scrollIntoView({ block: 'center' }); true`);
await attend(400);
await photo('rubis-8-son-telephone');

/* ── 7 bis. SA PAGE ── */
fonction.piece = piece8;
dit('sa page s ouvre sur ses propositions', await ouvreSaPage(piece8.lienDuDevis.jeton, '/Vos propositions/'), (await pageDuTelephone()).slice(0, 200));
const page9 = await pageDuTelephone();
dit('celle conseillee, et ce que chacune contient', /conseillée/i.test(page9) && offre8.modeles.every((m) => page9.includes(m.nom) && page9.includes(montant(m.xof)) && m.contenu.every((c) => page9.includes(plat(c)))), page9.slice(0, 400));
dit('ses locks, avec leur nombre', !offre8.locks || page9.includes(`${offre8.locks} locks`), String(offre8.locks));
dit('aucun mot interdit sur sa page', !/extension|faux cheveux|salon/i.test(page9), '');
dit('son ouverture revient a la piece', !!fonction.piece.lienDuDevis.ouvertLe && fonction.gestes.includes('lire'), JSON.stringify(fonction.gestes));
await photo('rubis-9-sa-page', 390, 844, true);
/* La Maison ajuste son devis pendant qu'elle lit (une place de moins) : la marque change. */
const marque8 = offre8.version;
fonction.piece = { ...fonction.piece, devisDuFauteuil: { ...fonction.piece.devisDuFauteuil, places: fonction.piece.devisDuFauteuil.places.slice(0, 2), version: `${marque8}x` } };
const deuxieme = offre8.modeles[1];
dit(`elle touche « ${deuxieme.nom} »`, await prendLaProposition(deuxieme.nom));
dit('« Valider »', await clique('Valider'));
dit('le devis a change : rien ne s ecrit, sa page le dit et se relit', (await attendQue(`/La Maison vient d’ajuster votre devis/.test(document.body.innerText)`, 6000)) && fonction.versions[0] === marque8 && !fonction.piece.lienDuDevis.valideLe, JSON.stringify(fonction.versions));
dit('sa proposition reste celle qu elle a touchee', await evalue(`(document.querySelector('.dv-carte-choix.pris')?.children[1]?.childNodes[0]?.textContent ?? '').trim() === ${JSON.stringify(deuxieme.nom)}`));
dit('« Valider », relu', await clique('Valider'));
dit('elle a valide sur l offre qu elle a lue : ses lignes sont sur la piece', (await attendQue(`/Ce que vous avez retenu/.test(document.body.innerText)`, 6000)) && fonction.versions[1] === `${marque8}x` && fonction.piece.choixDeLaCliente?.modele === deuxieme.id && fonction.piece.lines.length > 0, JSON.stringify([fonction.versions, fonction.piece.choixDeLaCliente?.modele, fonction.piece.lines.length]));
const total9 = totalDe(fonction.piece);
dit('le total de sa page est celui de la piece', (await pageDuTelephone()).includes(montant(total9)), montant(total9));

/* ── 7 ter. LE TRÔNE LA SUIT, PUIS ROUVRE SES CHOIX ── */
await rendAuTrone(fonction.piece);
await ouvreLeTrone();
const brouillon10 = await lu('mnd_rubis_brouillon');
dit('le Trone suit son choix : « Elle choisit », sa proposition', brouillon10?.issue === 'choisit' && brouillon10?.choix === 1, JSON.stringify([brouillon10?.issue, brouillon10?.choix]));
dit('la carte : « Choix validé », son choix et son prix', /Choix validé · elle relit/.test(await carte()) && (await carte()).includes(`Son choix ${deuxieme.nom} · ${montant(total9)}`), await carte());
dit('les pas faits : Ouvert, Choisi', JSON.stringify(await etapesFaites()) === JSON.stringify(['Ouvert', 'Choisi']), JSON.stringify(await etapesFaites()));
dit('un toucher sur « Elle réfléchit » ne defait pas son choix', (await touche('Elle réfléchit')) && (await lu('mnd_rubis_brouillon'))?.issue === 'choisit' && /Elle a validé sur son téléphone/.test(await evalue('document.body.innerText')), '');
dit('« Rouvrir ses choix »', await clique('Rouvrir ses choix'));
await attend(800);
const piece10 = ((await lu('mnd_invoices')) ?? [])[0];
dit('la piece redevient son offre : sans ligne, sans choix, a lire', piece10?.lines.length === 0 && !piece10?.choixDeLaCliente && !piece10?.lienDuDevis?.valideLe && piece10?.status === 'envoyée' && piece10?.devisDuFauteuil?.version === marque8, JSON.stringify([piece10?.lines.length, piece10?.choixDeLaCliente, piece10?.lienDuDevis?.valideLe, piece10?.status, piece10?.devisDuFauteuil?.version]));
dit('l ecran aussi : plus de choix', (await lu('mnd_rubis_brouillon'))?.issue == null && /Ses choix sont rouverts/.test(await evalue('document.body.innerText')), '');

/* ── 7 quater. ELLE CHOISIT ENCORE, ACCEPTE, PREND SA PLACE ── */
fonction.piece = piece10;
dit('sa page lui remontre ses propositions', await ouvreSaPage(piece10.lienDuDevis.jeton, '/Vos propositions/'), '');
const premiere = offre8.modeles[0];
dit(`elle touche « ${premiere.nom} », puis « Valider »`, (await prendLaProposition(premiere.nom)) && (await clique('Valider')) && (await attendQue(`/Ce que vous avez retenu/.test(document.body.innerText)`, 6000)), JSON.stringify(fonction.versions));
dit('« Oui, j’accepte le devis »', (await clique('Oui, j’accepte le devis')) && (await attendQue(`/Quand venez-vous/.test(document.body.innerText)`, 6000)), '');
const placeVoulue = offre8.places[1];
const joursOfferts = [...new Set(offre8.places.map((x) => x.jour))];
dit('son jour, son heure', await evalue(`(() => { const j = document.querySelectorAll('.dv-jour')[${joursOfferts.indexOf(placeVoulue.jour)}]; if (!j) return false; j.click(); return true; })()`) && (await attend(400), true) && await evalue(`(() => { const h = [...document.querySelectorAll('.dv-heure')].find((x) => x.textContent.trim() === ${JSON.stringify(placeVoulue.heure)}); if (!h) return false; h.click(); return true; })()`), JSON.stringify(placeVoulue));
await attend(400);
dit('« Oui, je confirme ma place »', (await clique('Oui, je confirme ma place')) && (await attendQue(`/L’acompte la confirme/.test(document.body.innerText)`, 6000)), '');
const acompte11 = laPage().acompteXof;
dit('sa place est tenue, l acompte de 30 % la confirme', /Acompte \(30 %\)/.test(await pageDuTelephone()) && (await pageDuTelephone()).includes(montant(acompte11)) && fonction.piece.status === 'confirmé' && fonction.piece.lienDuDevis.place?.jour === placeVoulue.jour && fonction.piece.lienDuDevis.place?.heure === placeVoulue.heure, JSON.stringify([acompte11, fonction.piece.status, fonction.piece.lienDuDevis.place]));
dit('les moyens et le sceau ont leurs regles : plus de boutons bruts au moment de payer', await evalue(`(() => { const p = document.querySelector('.dv-puce'); const g = document.querySelector('.rg-sceau__geste'); const m = document.querySelector('.dv-moyens'); return !!p && !!g && !!m && getComputedStyle(p).borderRadius === '3px' && getComputedStyle(g).width === '78px' && !/Cormorant/.test(getComputedStyle(m).fontFamily); })()`));
await photo('rubis-10-sa-place', 390, 844, true);

await rendAuTrone(fonction.piece);
await ouvreLeTrone();
const brouillon12 = await lu('mnd_rubis_brouillon');
const total12 = totalDe(fonction.piece);
dit('le Trone suit : sa proposition, sa place', brouillon12?.issue === 'choisit' && brouillon12?.choix === 0 && brouillon12?.date === 1, JSON.stringify([brouillon12?.issue, brouillon12?.choix, brouillon12?.date]));
dit('la carte : « Place choisie », son choix, sa place', /Place choisie · acompte attendu/.test(await carte()) && (await carte()).includes(`Son choix ${premiere.nom} · ${montant(total12)}`) && /Sa place/.test(await carte()), await carte());
dit('les pas faits : Ouvert, Choisi, Accepté, Place', JSON.stringify(await etapesFaites()) === JSON.stringify(['Ouvert', 'Choisi', 'Accepté', 'Place']), JSON.stringify(await etapesFaites()));
const corps12 = plat(await evalue('document.body.innerText'));
dit('le bandeau : « Elle a pris sa place … Posez-la au Carnet. »', /Elle a pris sa place : .+ à .+\. Posez-la au Carnet\./.test(corps12) && /Poser la séance/.test(corps12), corps12.slice(0, 160));
await evalue(`document.querySelector('[data-rubis="telephone"]')?.scrollIntoView({ block: 'center' }); true`);
await attend(400);
await photo('rubis-11-le-trone-suit');

/* ── 7 quinquies. « REMETTRE LE BILAN » NE TOUCHE PAS À SES LIGNES ── */
const lignes12 = JSON.stringify(fonction.piece.lines);
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_bilans') || '[]')).length > 0`, 9000);
await attend(1200);
const piece13 = ((await lu('mnd_invoices')) ?? [])[0];
dit('toujours un devis : ses lignes, sa remise, son statut, tels que sa page les a ecrits', ((await lu('mnd_invoices')) ?? []).length === 1 && JSON.stringify(piece13?.lines) === lignes12 && piece13?.globalDiscountXof === fonction.piece.globalDiscountXof && piece13?.status === 'confirmé' && piece13?.choixDeLaCliente?.modele === premiere.id, JSON.stringify([piece13?.status, piece13?.lines?.length, piece13?.globalDiscountXof]));
dit('son bilan est au registre', ((await lu('mnd_bilans')) ?? []).length === 1, '');
dit('la fenetre de la seance s ouvre', /Planifier la séance/.test(await evalue('document.body.innerText')), '');
dit('la seance se garde depuis la fenetre', await clique('Mettre en attente'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_appointments') || '[]')).some((a) => a.devisId)`, 6000);
await clique('Fermer');
await attend(1200);
const seance13 = ((await lu('mnd_appointments')) ?? []).find((a) => a.devisId === piece8.id);
dit('sa seance est au Carnet a SA place, avec les prestations de son choix', !!seance13 && seance13.date === placeVoulue.jour && seance13.time === placeVoulue.heure && JSON.stringify([...(seance13.serviceIds ?? [])].sort()) === JSON.stringify([...(premiere.prestations ?? [])].sort()), JSON.stringify([seance13?.date, seance13?.time, seance13?.serviceIds, premiere.prestations]));
const piece14 = ((await lu('mnd_invoices')) ?? [])[0];
dit('la piece garde son rendez-vous du fauteuil ; la seance la porte', piece14?.apptId === 'r-jour' && seance13?.devisId === piece14?.id && piece14?.status === 'confirmé', JSON.stringify([piece14?.apptId, piece14?.status]));
dit('l acompte de sa page est demande a son rendez-vous', seance13?.depositXof === acompte11 && !seance13?.depositConfirmed, JSON.stringify([seance13?.depositXof, acompte11]));
const vu14 = await ecran();
dit('ce qui est ecrit le dit : son telephone, son rendez-vous', /Son téléphone Place choisie · acompte attendu\./.test(vu14) && /au Carnet/.test(vu14), vu14.slice(0, 240));
await photo('rubis-12-la-seance-de-sa-place');

/* ── 7 sexies. CE QUI RESTE À LA MAISON ── */
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': { ...BROUILLON_TEL, client: 'nouvelle', nomN: 'Mme N. du banc', telN: '0100000009', locks: 120 } });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('[data-rubis="telephone"]')`, 12000);
dit('une nouvelle venue : la carte dit que le devis reste a la Maison, sans bouton', /Nouvelle venue sans rendez-vous : le devis reste à la Maison\./.test(await carte()) && !/Ouvrir sur son téléphone/.test(await carte()), await carte());
await seme({
  'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': { ...BROUILLON_TEL, client: 'cl-s' },
  'trone::mnd_clients': [...DONNEES['trone::mnd_clients'], { id: 'cl-s', branchId: M, name: 'Mme S. du banc', phone: '0100000002', city: '', persona: '', since: '2026-12-01', segments: [], lockCount: 136, longueur: 'mi-long', notes: '' }],
});
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('[data-rubis="telephone"]')`, 12000);
dit('sans rendez-vous du jour ni venue : le devis reste a la Maison', /Pas de rendez-vous aujourd’hui : le devis reste à la Maison\./.test(await carte()) && !/Ouvrir sur son téléphone/.test(await carte()), await carte());
dit('… et rien ne s est ecrit', ((await lu('mnd_invoices')) ?? []).length === 0, '');

/* ── 8. LE CARNET DES CONSULTATIONS (lot 2c) ──
   Une consultation passée (12 novembre, sur ce poste ou un autre : la base la
   rend), puis une consultation du jour commencée sur un AUTRE poste. */
const LIGNE = (o) => ({ branchId: M, clientId: 'cl-k', commenceeLe: `${o.jour}T08:42:00.000Z`, majLe: `${o.jour}T09:20:00.000Z`, id: `cr-cl-k-${o.jour}`, ...o });
const PASSEE = LIGNE({ jour: '2026-11-12', etat: { temps: 3, client: 'cl-k', bilan: 4, rep: { lavage_qui: 'Elle-même', cuir_nature: 'Sec', f1_budget: 'Moins de 25 000', rythme_choisi: '4 semaines' } }, bilanNom: 'Suivi', ecrit: { devisNumero: 'MND-D-2026-0040' }, poste: 'poste-autre' });
const texteRubis = async () => plat(await evalue(`document.querySelector('.rubis')?.parentElement?.textContent ?? ''`));
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': VIDE, 'trone::mnd_consultations_rubis': [PASSEE] });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
dit('un toucher sur sa ligne', await touche('10 h'));
const vu15 = await texteRubis();
dit('sa carte dit sa derniere consultation', vu15.includes('Dernière consultation') && vu15.includes('12 novembre 2026 · Suivi · devis MND-D-2026-0040'), vu15.slice(vu15.indexOf('Déjà pris'), vu15.indexOf('Déjà pris') + 220));
dit('« Suivi »', await toucheQui('Suivi'));
dit('« Le lavage »', await touche('Le lavage'));
const vu16 = await texteRubis();
const brouillon16 = await lu('mnd_rubis_brouillon');
dit('ce qui ne change pas revient de sa fiche : « Sa fiche », sans etre touche', /Sa fiche(?! ·)/.test(vu16) && !('lavage_qui' in (brouillon16?.rep ?? {})), JSON.stringify([/Sa fiche(?! ·)/.test(vu16), brouillon16?.rep]));
await photo('rubis-13-sa-fiche-sait');
dit('un geste : « La Maison »', await touche('La Maison'));
/* Attendre la ligne ET le geste qu'elle apprend : la ligne peut naître d'un geste d'avant. */
const ecrite16 = await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_consultations_rubis') || '[]')).some((c) => c.id === 'cr-cl-k-${AUJ}' && c.etat?.rep?.lavage_qui === 'La Maison')`, 6000);
const carnet16 = (await lu('mnd_consultations_rubis')) ?? [];
const jour16 = carnet16.find((c) => c.id === `cr-cl-k-${AUJ}`);
const poste16 = await lu('mnd_rubis_poste');
dit('la consultation du jour s ecrit au carnet : sa tete, son jour, son bilan, ce poste, sans les brouillons des autres',
  ecrite16 && jour16?.clientId === 'cl-k' && jour16?.branchId === M && jour16?.jour === AUJ && jour16?.etat?.bilan === 4 && jour16?.etat?.rep?.lavage_qui === 'La Maison'
    && jour16?.poste === poste16 && /^poste-/.test(poste16 ?? '') && !('brouillons' in (jour16?.etat ?? {})) && !('recherche' in (jour16?.etat ?? {})) && jour16?.bilanNom === 'Suivi',
  JSON.stringify([jour16?.id, jour16?.etat?.bilan, jour16?.poste === poste16, Object.keys(jour16?.etat ?? {}).length, jour16?.bilanNom]));
dit('la consultation passee n est pas touchee', JSON.stringify(carnet16.find((c) => c.id === PASSEE.id)) === JSON.stringify(PASSEE), '');

/* Commencée sur un autre poste, à 9 h 42 : son devis y est déjà écrit. */
const DEVIS_AILLEURS = { id: 'inv-ailleurs', branchId: M, clientId: 'cl-k', kind: 'devis', number: 'MND-D-2026-0099', date: AUJ, status: 'envoyée', lines: [], payments: [], globalDiscountPct: 0, globalDiscountXof: 0, discountLabel: '' };
const DU_JOUR = LIGNE({ jour: AUJ, etat: { ...VIDE, brouillons: undefined, recherche: undefined, onglet: undefined, client: 'cl-k', bilan: 4, locks: 136, longueur: 1, rep: REP, temps: 2, issue: 'choisit', choix: 1, date: 0 }, bilanNom: 'Suivi', ecrit: { signature: '', clientId: 'cl-k', devisId: DEVIS_AILLEURS.id, devisNumero: DEVIS_AILLEURS.number }, poste: 'poste-autre' });
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': VIDE, 'trone::mnd_invoices': [DEVIS_AILLEURS], 'trone::mnd_consultations_rubis': [PASSEE, DU_JOUR] });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
dit('un toucher sur sa ligne', await touche('10 h'));
await attend(600);
const corps17 = plat(await evalue('document.body.textContent'));
const brouillon17 = await lu('mnd_rubis_brouillon');
dit('sa consultation reprend ou l autre poste l a laissee, et l ecran le dit',
  brouillon17?.client === 'cl-k' && brouillon17?.temps === 2 && brouillon17?.bilan === 4 && brouillon17?.issue === 'choisit' && /Consultation reprise : commencée à 9 h 42 sur un autre poste\./.test(corps17),
  JSON.stringify([brouillon17?.client, brouillon17?.temps, brouillon17?.bilan, brouillon17?.issue, corps17.match(/Consultation reprise[^.]*\./)?.[0]]));
dit('ce que l autre poste a ecrit est appris : son devis', ((await lu('mnd_rubis_ecrits')) ?? {})[`cl-k|${AUJ}`]?.devisId === DEVIS_AILLEURS.id, JSON.stringify((await lu('mnd_rubis_ecrits')) ?? {}));
await photo('rubis-14-la-reprise');
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_bilans') || '[]')).length > 0`, 9000);
await attend(1200);
const pieces17 = (await lu('mnd_invoices')) ?? [];
dit('LE MEME devis est retouche, jamais un second', pieces17.length === 1 && pieces17[0].id === DEVIS_AILLEURS.id && pieces17[0].status === 'acceptée' && pieces17[0].lines.length > 0,
  JSON.stringify(pieces17.map((x) => [x.id, x.number, x.status, x.lines.length])));
await evalue(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /^(Annuler|Fermer)$/.test(x.textContent.trim()) || x.getAttribute('aria-label') === 'Fermer'); if (b) b.click(); return !!b; })()`);
await attend(2400);
const jour17 = ((await lu('mnd_consultations_rubis')) ?? []).find((c) => c.id === `cr-cl-k-${AUJ}`);
dit('la ligne du jour garde son heure de debut et apprend le bilan remis', jour17?.commenceeLe === DU_JOUR.commenceeLe && !!jour17?.ecrit?.bilanNumero && jour17?.ecrit?.devisId === DEVIS_AILLEURS.id && jour17?.poste === poste16,
  JSON.stringify([jour17?.commenceeLe, jour17?.ecrit, jour17?.poste === poste16]));

/* ── 6. AU TÉLÉPHONE ── */
const deborde = async () => evalue(`(() => { const z = document.querySelector('.rubis'); return z ? [...document.querySelectorAll('.rubis *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0).length : -1; })()`);
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(900);
dit('au telephone, rien ne deborde', (await deborde()) === 0, String(await deborde()));
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await photo('rubis-6-telephone', 390, 844, true);

/* ── 9. SON PROGRAMME (lot 3a) ──
   Un devis à trois venues (la séance, puis un lavage à 4 et à 8 semaines),
   5 000 F de remise, l'acompte de 20 000 F réglé sur sa page (la fonction l'a
   posé), sa place prise, pas encore de séance. La Facturation montre le
   programme ; « Planifier la séance » pose la séance, qui reconnaît l'acompte
   du devis reçu, sans le redemander ; sa fiche montre le même programme. */
const DEVIS_PROG = {
  id: 'inv-prog', branchId: M, clientId: 'cl-k', kind: 'devis', number: 'MND-D-2026-0100', date: AUJ, status: 'confirmé', apptId: 'r-jour',
  lines: [
    { id: 'lp1', label: 'Reprise du banc', serviceId: 'sv-reprise', qty: 1, unitXof: 25000, discountPct: 0 },
    { id: 'lp2', label: 'Hydratation du banc', qty: 1, unitXof: 20000, discountPct: 0 },
    { id: 'lp3', label: 'Lavage du banc', serviceId: 'sv-lavage', qty: 1, unitXof: 8000, discountPct: 0, semaine: 4, enClair: 'dans 4 semaines' },
    { id: 'lp4', label: 'Lavage du banc', serviceId: 'sv-lavage', qty: 1, unitXof: 8000, discountPct: 0, semaine: 8, enClair: 'dans 8 semaines' },
  ],
  payments: [{ id: 'kkia-TXBANCPROG', date: AUJ, time: '09:30', amountXof: 20000, method: 'KkiaPay', cashbox: 'KkiaPay', note: 'Acompte du devis · transaction TXBANCPROG' }],
  globalDiscountPct: 0, globalDiscountXof: 5000, discountLabel: 'Remise', theme: 'Aube',
  remisLe: '2026-12-18T08:15:00.000Z', auFauteuil: { le: '2026-12-18T08:15:00.000Z' },
  lienDuDevis: { jeton: 'jetonprogbanc22', accepteLe: '2026-12-18T08:20:00.000Z', placeLe: '2026-12-18T08:25:00.000Z', place: { jour: '2026-12-22', heure: '10:00' },
    paiement: { le: '2026-12-18T08:30:00.000Z', montantXof: 20000, moyen: 'en-ligne', transactionId: 'TXBANCPROG' } },
};
/* Lu sans les capitales du CSS : les étiquettes s'affichent en capitales, le texte reste le leur. */
const blocDuProgramme = async () => plat(await evalue(`(() => {
  if (!document.getElementById('banc-sans-capitales')) { const s = document.createElement('style'); s.id = 'banc-sans-capitales'; s.textContent = '.trv-prog, .trv-prog * { text-transform: none !important; }'; document.head.appendChild(s); }
  return [...document.querySelectorAll('.trv-prog')].map((x) => x.innerText).join(' | ');
})()`) ?? '');
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_rubis_brouillon': VIDE, 'trone::mnd_consultations_rubis': [], 'trone::mnd_invoices': [DEVIS_PROG] });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/factures?id=inv-prog');
await attendQue(`!!document.querySelector('.trv-prog')`, 12000);
const prog18 = await blocDuProgramme();
dit('la Facturation montre son programme : a payer, regle (l acompte), reste',
  /Son programme/i.test(prog18) && prog18.includes(`À payer ${montant(56000)}`) && prog18.includes(`Réglé ${montant(20000)}`) && prog18.includes(`Reste ${montant(36000)}`) && prog18.includes(`Acompte reçu ${montant(20000)}`), prog18.slice(0, 260));
dit('… venue par venue : la seance a sa place, puis les lavages comptes depuis elle',
  /La séance/.test(prog18) && /22 décembre · 10 h/.test(prog18) && /Semaine 4/.test(prog18) && /Vers le 19 janvier/.test(prog18) && /Semaine 8/.test(prog18) && /Vers le 16 février/.test(prog18) && prog18.includes(montant(20000)) && /À poser/.test(prog18), prog18);
/* Le programme ne pousse pas le panneau : sa largeur, avec et sans lui. Et le
   panneau tient dans son cadre à 1 360 px (le papier de 480 px le faisait
   déborder jusqu'au 18 décembre : le total et le « Reste » étaient coupés). */
const largeurs18 = await evalue(`(() => {
  const p = document.querySelector('.trv-prog'); const pan = p && (p.closest('.trv-facn__panneau') || p.parentElement);
  if (!p || !pan) return null;
  const avec = [pan.scrollWidth, pan.clientWidth, Math.round(p.getBoundingClientRect().right), Math.round(pan.getBoundingClientRect().right)];
  p.style.display = 'none'; const sans = pan.scrollWidth; p.style.display = '';
  return { avec, sans, fenetre: window.innerWidth };
})()`);
dit('le programme n elargit pas son panneau', !!largeurs18 && largeurs18.avec[0] === largeurs18.sans, JSON.stringify(largeurs18));
dit('… et le panneau tient dans son cadre : rien de coupe a droite', !!largeurs18 && largeurs18.avec[0] <= largeurs18.avec[1] + 1 && largeurs18.avec[2] <= largeurs18.avec[3] + 1, JSON.stringify(largeurs18));
await evalue(`document.querySelector('.trv-prog')?.scrollIntoView({ block: 'center', inline: 'nearest' }); true`);
await attend(400);
await photo('rubis-15-son-programme');
/* Celui du panneau (le devis ouvert) : celui de la liste ne fait qu'ouvrir la pièce. */
dit('« Planifier la séance »', await evalue(`(() => { const b = [...document.querySelectorAll('.trv-facn__panneau button')].find((x) => x.textContent.trim() === 'Planifier la séance' && !x.disabled); if (b) b.click(); return !!b; })()`));
await attend(1200);
await photo('rubis-15b-planifier-la-seance');
dit('la seance se garde depuis la fenetre', await clique('Mettre en attente'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_appointments') || '[]')).some((a) => a.devisId === 'inv-prog')`, 6000);
/* Le « Fermer » de la fenêtre (le dernier de la page) : le premier ferme le devis ouvert. */
dit('la fenetre se ferme', await evalue(`(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.textContent.trim() === 'Fermer' && !x.disabled).pop(); if (b) b.click(); return !!b; })()`));
await attend(1500);
const seance18 = ((await lu('mnd_appointments')) ?? []).find((a) => a.devisId === 'inv-prog');
dit('la seance reconnait l acompte regle sur sa page : recu, au jour de l argent, porte par le devis',
  !!seance18 && seance18.depositXof === 20000 && seance18.depositConfirmed === true && seance18.depositConfirmedAt === AUJ && seance18.depositSurLeDevis === 'inv-prog',
  JSON.stringify(seance18 ? [seance18.depositXof, seance18.depositConfirmed, seance18.depositConfirmedAt, seance18.depositSurLeDevis] : null));
dit('… et l ecran le dit, sans le redemander', /avec l’acompte de 20 000 F déjà reçu/.test(plat(await evalue('document.body.innerText'))), '');
const prog19 = await blocDuProgramme();
dit('le programme suit : la seance au Carnet, toujours 20 000 regles (une fois)', /Au Carnet/.test(prog19) && prog19.includes(`Réglé ${montant(20000)}`) && prog19.includes(`Reste ${montant(36000)}`), prog19.slice(0, 260));

/* ── 9b. LES VENUES D'APRÈS (lot 3b) ──
   Un programme en plusieurs venues ne devient pas une seule facture. La
   séance posée, chaque semaine d'après a son « Poser » : la fenêtre s'ouvre
   avec ses soins et son jour (la séance + 4 semaines), la Maison choisit
   l'heure ; le rendez-vous porte le devis et sa semaine, sans acompte
   demandé (ici, l'acompte ne dépasse pas la séance : rien à porter). */
const panneau9b = plat(await evalue(`document.querySelector('.trv-facn__panneau')?.innerText ?? ''`) ?? '');
dit('« Creer la facture » se retire : chaque venue se facture a la fin de sa seance',
  !(await evalue(`[...document.querySelectorAll('.trv-facn__panneau button')].some((x) => x.textContent.trim() === 'Créer la facture')`))
  && /Un programme en plusieurs venues : chacune se facture à la fin de sa séance, au Carnet\./.test(panneau9b), panneau9b.slice(0, 300));
dit('« Poser » pour la semaine 4 et la semaine 8', (await evalue(`document.querySelectorAll('.trv-facn__panneau .trv-prog__poser').length`)) === 2, '');
dit('« Poser » ouvre la fenetre de la semaine 4', await evalue(`(() => { const b = document.querySelector('.trv-facn__panneau .trv-prog__poser'); if (b) b.click(); return !!b; })()`));
await attendQue(`/Poser la semaine 4/.test(document.body.innerText)`, 6000);
dit('… titree, avec son lavage', /Poser la semaine 4/.test(await evalue('document.body.innerText')), '');
/* L'heure : la Maison la choisit (ici 11:00, par « Ou une autre date, une autre heure »). */
dit('l heure se choisit', await evalue(`(() => {
  const s = document.querySelector('select[aria-label="L’heure du rituel"]');
  if (!s) return false;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '11:00');
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`));
await attend(600);
const fenetre9b = plat(await evalue(`(() => { const t = [...document.querySelectorAll('h1, h2, h3, div')].find((x) => /^Poser la semaine 4$/.test(x.textContent.trim())); let m = t; for (let i = 0; m && i < 8 && !/LE PANIER|Le panier/.test(m.innerText); i++) m = m.parentElement; return m ? m.innerText : ''; })()`) ?? '');
dit('… son panier : le lavage de la semaine 4, a son prix, sans remise', /Lavage du banc/.test(fenetre9b) && fenetre9b.includes(montant(8000)) && !/Remise sur tout le rendez-vous/.test(fenetre9b), fenetre9b.slice(0, 300));
await photo('rubis-17-poser-la-semaine-4');
dit('la venue se garde depuis la fenetre', await clique('Mettre en attente'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_appointments') || '[]')).some((a) => a.devisId === 'inv-prog' && a.semaineDuDevis === 4)`, 6000);
dit('la fenetre de la venue se ferme', await evalue(`(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.textContent.trim() === 'Fermer' && !x.disabled).pop(); if (b) b.click(); return !!b; })()`));
await attend(1500);
const rdvs9b = (await lu('mnd_appointments')) ?? [];
const venue9b = rdvs9b.find((a) => a.devisId === 'inv-prog' && a.semaineDuDevis === 4);
dit('la venue : sa cliente, son lavage, la seance + 4 semaines a 11:00, le devis et sa semaine, aucun acompte demande',
  !!venue9b && venue9b.clientId === 'cl-k' && (venue9b.serviceIds ?? []).includes('sv-lavage') && venue9b.date === '2027-01-19' && venue9b.time === '11:00'
  && /Devis MND-D-2026-0100 · semaine 4\./.test(venue9b.note ?? '') && !(venue9b.depositXof > 0) && !venue9b.depositConfirmed,
  JSON.stringify(venue9b ? [venue9b.clientId, venue9b.serviceIds, venue9b.date, venue9b.time, venue9b.note, venue9b.depositXof, venue9b.depositConfirmed] : null));
const seances9b = rdvs9b.filter((a) => a.devisId === 'inv-prog' && !(a.semaineDuDevis > 0));
dit('la seance reste seule et garde son acompte', seances9b.length === 1 && seances9b[0].depositXof === 20000 && seances9b[0].depositSurLeDevis === 'inv-prog',
  JSON.stringify(seances9b.map((a) => [a.id, a.depositXof, a.depositSurLeDevis])));
dit('… et l ecran le dit', /Semaine 4 posée au Carnet/.test(plat(await evalue('document.body.innerText'))), '');
const prog21 = await blocDuProgramme();
dit('le programme lit la venue : la semaine 4 au Carnet, a son jour ; la semaine 8 reste a poser ; l argent ne bouge pas',
  /19 janvier · 11 h Semaine 4 [^|]*?Au Carnet/.test(prog21) && /Vers le 16 février Semaine 8 /.test(prog21) && prog21.includes(`Réglé ${montant(20000)}`) && prog21.includes(`Reste ${montant(36000)}`)
  && (await evalue(`document.querySelectorAll('.trv-facn__panneau .trv-prog__poser').length`)) === 1, prog21.slice(0, 400));
await evalue(`document.querySelector('.trv-prog')?.scrollIntoView({ block: 'center', inline: 'nearest' }); true`);
await attend(400);
await photo('rubis-18-la-semaine-4-au-carnet');
await ouvre('#/customers?id=cl-k');
await attendQue(`!!document.querySelector('.trv-prog--fiche')`, 12000);
const prog20 = await blocDuProgramme();
dit('sa fiche montre le meme programme, avec son devis', /Son programme · MND-D-2026-0100/i.test(prog20) && prog20.includes(`Reste ${montant(36000)}`) && /Ouvrir le devis/.test(prog20), prog20.slice(0, 260));
await evalue(`document.querySelector('.trv-prog--fiche')?.scrollIntoView({ block: 'center' }); true`);
await attend(400);
await photo('rubis-16-son-programme-sur-sa-fiche');

/* ── 10. L'ENTRÉE DEPUIS SON RENDEZ-VOUS DU JOUR (lot 4a) ──
   Au Carnet, le menu de son rendez-vous du jour, puis sa fiche, mènent à sa
   consultation : elle y est assise, comme au toucher de sa carte, et le
   paramètre s'efface. */
const personneAssise = () => evalue(`(() => { localStorage.setItem('trone::mnd_rubis_brouillon', ${JSON.stringify(JSON.stringify(VIDE))}); return true; })()`);
const assiseDansRubis = async () => {
  await attendQue(`location.hash.startsWith('#/la-consultation') && (JSON.parse(localStorage.getItem('trone::mnd_rubis_brouillon') || '{}')).client === 'cl-k'`, 8000);
  await attend(600);
  return { hash: await evalue('location.hash'), client: ((await lu('mnd_rubis_brouillon')) ?? {}).client };
};
await personneAssise();
await evalue('location.reload()');
await attend(6000);
await ouvre('#/carnet');
await attendQue(`document.querySelectorAll('button[aria-haspopup="menu"]').length > 0`, 10000);
const parLeMenu = await evalue(`(async () => {
  const pause = (n) => new Promise((r) => setTimeout(r, n));
  for (const p of [...document.querySelectorAll('.trc-sheet__row button[aria-haspopup="menu"]')]) {
    if (!(p.closest('.trc-sheet__row')?.innerText ?? '').includes('Mme K. du banc')) continue;
    p.click(); await pause(300);
    const b = document.querySelector('button[data-carnet="la-consultation"]');
    if (b) { const t = b.textContent.trim(); b.click(); return t; }
    p.click(); await pause(200);
  }
  return '';
})()`);
dit('au Carnet, le menu de son rendez-vous du jour offre sa consultation', parLeMenu === 'La consultation · son bilan, ses propositions', parLeMenu);
const apresMenu = await assiseDansRubis();
dit('… qui s ouvre, elle deja assise, le parametre efface', apresMenu.client === 'cl-k' && /^#\/la-consultation$/.test(apresMenu.hash), JSON.stringify(apresMenu));
dit('… sa carte est celle qu on a touchee', /Mme K\. du banc/.test(plat(await evalue('document.body.innerText'))), '');
await photo('rubis-19-sa-consultation-depuis-le-carnet');
await personneAssise();
await evalue('location.reload()');
await attend(6000);
await ouvre('#/carnet');
await attendQue(`document.querySelectorAll('.trc-sheet__row').length > 0`, 10000);
const parLaFiche = await evalue(`(async () => {
  const pause = (n) => new Promise((r) => setTimeout(r, n));
  const lignes = [...document.querySelectorAll('.trc-sheet__row')].filter((r) => (r.innerText ?? '').includes('Mme K. du banc')).slice(0, 8);
  for (const r of lignes) {
    (r.querySelector('.trc-time') ?? r).click(); await pause(900);
    const b = document.querySelector('button[data-fiche-rdv="la-consultation"]');
    if (b) { const t = b.textContent.trim(); b.click(); return t; }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await pause(500);
  }
  return '';
})()`);
dit('la fiche de son rendez-vous du jour offre « La consultation »', parLaFiche === 'La consultation', parLaFiche);
const apresFiche = await assiseDansRubis();
dit('… qui s ouvre, la fiche fermee, elle deja assise', apresFiche.client === 'cl-k' && /^#\/la-consultation$/.test(apresFiche.hash)
  && !(await evalue(`!!document.querySelector('button[data-fiche-rdv="la-consultation"]')`)), JSON.stringify(apresFiche));

/* ── 11. LES TROIS PRIX AU CATALOGUE (lot 4b) ──
   Le travail des cheveux volumineux a sa fiche. Son prix, changé pour elle
   puis gardé pour toutes, change la fiche du Catalogue, et l'écran le dit. */
const FICHE_VOL = { ...SV('sv-opt-vol', 'OPT·VOL', 'Cheveux volumineux', 15000, 0), categoryId: 'sup', enClair: 'travail des cheveux volumineux', priceMode: 'fixe', consultationAvant: true };
await evalue(`(() => {
  localStorage.setItem('trone::mnd_catalog_services', ${JSON.stringify(JSON.stringify([...DONNEES['trone::mnd_catalog_services'], FICHE_VOL]))});
  localStorage.setItem('trone::mnd_rubis_prix', '{}');
  localStorage.setItem('trone::mnd_rubis_brouillon', ${JSON.stringify(JSON.stringify({ ...VIDE, temps: 1, client: 'cl-k', bilan: 0, locks: 136, longueur: 1, rep: { f1_volume: 'Volumineux' }, bloc: 2, prixO: { 'OPT·VOL': 17000 } }))});
  return true;
})()`);
await evalue('location.reload()');
await attend(6000);
await ouvre('#/la-consultation');
const offreLaGarde = await attendQue(`[...document.querySelectorAll('.rubis button')].some((b) => b.textContent.trim() === 'Garder pour toutes')`, 10000);
const remettre = (await textes('.rubis button')).find((t) => t.startsWith('Remettre')) ?? '';
dit('son prix change pour elle : « Garder pour toutes », et « Remettre » dit le prix de la fiche', offreLaGarde && remettre === `Remettre ${montant(15000)}`, remettre);
await photo('rubis-20-un-prix-pour-elle');
const garde = await clique('Garder pour toutes');
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_catalog_services') || '[]').find((s) => s.id === 'sv-opt-vol') || {}).priceXof === 17000`, 6000);
const ficheVol = ((await lu('mnd_catalog_services')) ?? []).find((s) => s.id === 'sv-opt-vol');
dit('« Garder pour toutes » ecrit sa fiche du Catalogue : 17 000 F', garde && ficheVol?.priceXof === 17000 && !ficheVol?.prixParLongueur, JSON.stringify(ficheVol?.priceXof));
dit('… le document des prix ne garde rien, son prix pour elle s efface', JSON.stringify((await lu('mnd_rubis_prix')) ?? {}) === '{}'
  && !('OPT·VOL' in (((await lu('mnd_rubis_brouillon')) ?? {}).prixO ?? {})), JSON.stringify([await lu('mnd_rubis_prix'), ((await lu('mnd_rubis_brouillon')) ?? {}).prixO]));
const ditLaGarde = plat(await evalue('document.body.innerText'));
dit('… l ecran le dit, et ne l offre plus', ditLaGarde.includes(`Au Catalogue : Cheveux volumineux à ${montant(17000)}, pour toutes.`)
  && !(await evalue(`[...document.querySelectorAll('.rubis button')].some((b) => b.textContent.trim() === 'Garder pour toutes')`)), ditLaGarde.slice(0, 160));

/* ── 12. LES RÈGLES DU DEVIS (lot 4c) ──
   L'onglet « Les règles » de Demandes : six règles, le prix des cheveux
   volumineux lu sur sa fiche (17 000 F, posé à la section 11). */
await ouvre('#/regles-du-devis');
await attendQue(`document.querySelectorAll('[data-regle]').length >= 6`, 10000);
const sixRegles = await evalue(`[...document.querySelectorAll('[data-regle]')].map((x) => x.getAttribute('data-regle'))`);
dit('la page des regles : six regles, dans l ordre', JSON.stringify(sixRegles) === JSON.stringify(['propositions', 'cheveu', 'remise', 'argent', 'relance', 'gardes']), JSON.stringify(sixRegles));
const prixVus = (await evalue(`[...document.querySelectorAll('[data-prix-du-cheveu]')].map((r) => [r.getAttribute('data-prix-du-cheveu'), r.innerText.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim()])`)) ?? [];
dit('… les cheveux volumineux au prix de leur fiche, le forfait sans fiche a son prix propre', JSON.stringify(prixVus[0]) === JSON.stringify(['fiche', `Cheveux volumineux ${montant(17000)}`])
  && JSON.stringify(prixVus[3]) === JSON.stringify(['propre', `Cheveux naturels, moins d’un paquet ${montant(13500)}`]), JSON.stringify(prixVus));
const pageRegles = plat(await evalue(`document.querySelector('[data-regles-du-devis]')?.innerText ?? ''`));
dit('… la relance, la remise, le rythme, dits avec les nombres du moteur', /Une seule, 3 jours après l’envoi, à 10 h/.test(pageRegles) && /Au-delà de 49 % : la direction\./.test(pageRegles)
  && /Le rythme : de 4 à 12 semaines\./.test(pageRegles) && /Confort \(\+ 40 %\), Signature \(\+ 75 %\)/.test(pageRegles), pageRegles.slice(0, 200));
dit('… l onglet « Les regles » est dans Demandes', (await textes('a, button')).includes('Les règles'), '');
await photo('rubis-21-les-regles-du-devis');

/* ── 13. LA SUR MESURE À LA MAIN (lot 5) ──
   « 4 » montre la quatrième proposition ; en ajustant, on y cherche n'importe
   quelle fiche du Catalogue, même une que Rubis ne connaît pas ; la ligne
   posée entre dans le devis remis, reliée à sa fiche. */
const FICHE_MASSAGE = SV('sv-massage', '', 'Massage du banc', 7000, 20);
await evalue(`(() => {
  localStorage.setItem('trone::mnd_catalog_services', ${JSON.stringify(JSON.stringify([...DONNEES['trone::mnd_catalog_services'], FICHE_MASSAGE]))});
  localStorage.setItem('trone::mnd_invoices', '[]'); localStorage.setItem('trone::mnd_bilans', '[]'); localStorage.setItem('trone::mnd_rubis_ecrits', '{}');
  localStorage.setItem('trone::mnd_rubis_brouillon', ${JSON.stringify(JSON.stringify({ ...VIDE, client: 'cl-k', bilan: 4, locks: 136, longueur: 1, rep: REP, temps: 2 }))});
  return true;
})()`);
await evalue('location.reload()');
await attend(6000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
const toucheExact = async (t) => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.rubis button')].find((x) => x.textContent.trim() === ${JSON.stringify(t)} && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(700); return ok; };
const carteSM = async () => plat(await evalue(`document.querySelector('[data-rubis-marche="Sur mesure"]')?.innerText ?? ''`));
dit('« 4 » se touche : la Sur mesure apparait', await toucheExact('4') && await attendQue(`!!document.querySelector('[data-rubis-marche="Sur mesure"]')`, 4000), '');
dit('« Ajuster » ouvre la recherche au Catalogue sur la Sur mesure, et sur elle seule', await toucheExact('Ajuster') && await attendQue(`!!document.querySelector('[data-rubis-marche="Sur mesure"] [data-rubis-cherche]')`, 4000)
  && !(await evalue(`!!document.querySelector('[data-rubis-marche="Essentiel"] [data-rubis-cherche]')`)), '');
await evalue(`(() => { const i = document.querySelector('[data-rubis-cherche]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'massage'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const trouve13 = await attendQue(`[...document.querySelectorAll('[data-rubis-trouve]')].some((b) => /Massage du banc/.test(b.textContent))`, 4000);
const trouves13 = await textes('[data-rubis-trouve]');
const prixMassage = Number((trouves13.find((t) => t.startsWith('Massage du banc')) ?? '').split('· ')[1]?.replace(/\D/g, '') || 0);
dit('« massage » trouve la fiche que Rubis ne connait pas, a son prix', trouve13 && prixMassage > 0, JSON.stringify(trouves13));
await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-trouve]')].find((x) => /Massage du banc/.test(x.textContent)); if (b) b.click(); return !!b; })()`);
await attendQue(`/Massage du banc/.test(document.querySelector('[data-rubis-marche="Sur mesure"]')?.innerText || '')`, 4000);
const apresPose = await carteSM();
dit('la ligne se pose dans la Sur mesure, « Ajouté par la Maison », la recherche se vide', /Massage du banc/.test(apresPose) && /Ajouté par la Maison/.test(apresPose)
  && (await evalue(`document.querySelector('[data-rubis-cherche]')?.value`)) === '', apresPose.slice(0, 220));
dit('… l ecart se dit « à la main »', /à la main/.test(apresPose), '');
const brouillon13 = await lu('mnd_rubis_brouillon');
dit('… le brouillon la garde dans les libres', JSON.stringify(brouillon13?.edits?.[3]?.libres) === '["sv-massage"]', JSON.stringify(brouillon13?.edits));
await photo('rubis-22-la-sur-mesure-a-la-main');
dit('« Fini »', await toucheExact('Fini'));
dit('elle prend la Sur mesure', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-marche="Sur mesure"] button')].find((x) => /Elle prend celle-ci/.test(x.textContent)); if (b) b.click(); return !!b; })()`));
await attend(800);
dit('sa place : le premier jour', await evalue(`(() => { const b = [...document.querySelectorAll('.rubis button')].find((x) => /\\d{1,2} (déc|janv)\\. · \\d{1,2} h/.test(x.textContent)); if (b) b.click(); return !!b; })()`));
await attend(800);
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')).length > 0`, 9000);
await attend(1200);
const devis13 = ((await lu('mnd_invoices')) ?? []).find((p) => p.kind === 'devis');
const ligneMassage = devis13?.lines.find((l) => l.serviceId === 'sv-massage');
dit('le devis remis porte la ligne du Catalogue, reliee a sa fiche, au prix de l ecran', !!ligneMassage && ligneMassage.unitXof === prixMassage && ligneMassage.qty === 1 && devis13?.status === 'acceptée',
  JSON.stringify(devis13?.lines.map((l) => [l.label, l.serviceId ?? l.produitId, l.unitXof])));

/* ── 14. RÉPARER OU RECOMMENCER (23 décembre 2026) ──
   Des locks nées ailleurs, un tracé à refaire, plus de volume : quatre voies,
   la création comptée sur les locks souhaitées, le bilan de réparation, et
   deux journées : la place est celle du défaisage, la création se pose ensuite. */
const FICHES_VOIES = [
  { ...SV('sv-lavage', 'PLT·05·ESS·C', 'Lavage du banc', 10000, 30) }, { ...SV('sv-reprise-plus', 'ATL·II·L', 'Reprise Signature du banc', 25000, 120) },
  SV('sv-finfin-legere', '', 'Réparation légère du banc', 20000, 60), SV('sv-gbe', 'ATL·IV·GBE·C', 'Reconstruction du banc', 60000, 180),
  SV('sv-gbp', 'ATL·IV·GBP·C', 'Reconstruction intensive du banc', 90000, 240), SV('sv-defaisage', 'PLT·45·STD', 'Défaisage du banc', 30000, 240),
  { ...SV('sv-crea', 'ATL·I·VEK', 'Création du banc', 0, 600), tarifMode: 'lock', tarifLockParLongueur: { court: 1000, 'mi-long': 1000, long: 1000 } },
];
await evalue(`(() => {
  localStorage.setItem('trone::mnd_catalog_services', ${JSON.stringify(JSON.stringify([...DONNEES['trone::mnd_catalog_services'].filter((x) => !['sv-lavage', 'sv-reprise-plus'].includes(x.id)), ...FICHES_VOIES]))});
  localStorage.setItem('trone::mnd_invoices', '[]'); localStorage.setItem('trone::mnd_bilans', '[]'); localStorage.setItem('trone::mnd_rubis_ecrits', '{}');
  localStorage.setItem('trone::mnd_rubis_brouillon', ${JSON.stringify(JSON.stringify({ ...VIDE, client: 'cl-k', bilan: 3, locks: 78, longueur: 1, temps: 2, rep: {
    f4_nees: 'Ailleurs', f4_souhaits: ['Plus de volume', 'Refaire le tracé', 'Des locks de même taille'], f4_cible: 100, f4_trace_actuel: 'Inexistant', f4_trace: 'Écailles',
    f4_tailles: 'Très inégales', f4_rallonges: 'Se défont', f4_lachees: 4, f4_fragiles: ['Tempes'], f4_residus: ['Arrière'],
  } }))});
  return true;
})()`);
await evalue('location.reload()');
await attend(6000);
await ouvre('#/la-consultation');
await attendQue(`document.querySelectorAll('[data-rubis-marche]').length >= 4`, 12000);
const voies14 = await textes('[data-rubis-marche]');
dit('quatre voies, au prix du Catalogue', voies14.length === 4 && ['70 000', '110 000', '140 000', '165 000'].every((x, i) => voies14[i]?.includes(x)), JSON.stringify(voies14.map((x) => x.slice(0, 80))));
dit('… la creation est comptee sur les 100 locks souhaitees', /100 locks/.test(voies14[3] ?? '') && /100 000/.test(voies14[3] ?? ''), (voies14[3] ?? '').slice(0, 300));
await photo('rubis-23-les-quatre-voies');
/* Les propositions en PDF (24 décembre 2026) : chaque carte porte « PDF », et un toucher écrit le papier sans erreur de page. */
dit('chaque voie porte son bouton « PDF »', (await evalue(`[...document.querySelectorAll('[data-rubis-marche] button')].filter((b) => b.textContent.trim() === 'PDF').length`)) === 4, '');
dit('« PDF » sur la reparation complete s ouvre sans erreur', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-marche="Réparation complète"] button')].find((x) => x.textContent.trim() === 'PDF'); if (b) b.click(); return !!b; })()`));
await attend(1500);
if (captures) {
  const pdfEcrit = await (async () => { for (let t = 0; t < 8000; t += 250) { const f = readdirSync(captures).find((n) => /^Proposition-2.*\.pdf$/.test(n)); if (f && readFileSync(path.join(captures, f)).subarray(0, 4).toString() === '%PDF') return f; await attend(250); } return null; })();
  dit('le PDF « Proposition-2 » est ecrit dans le dossier des captures', !!pdfEcrit, pdfEcrit ?? '');
}
await photo('rubis-24-les-quatre-voies-telephone', 390, 844, true);
dit('elle prend le nouveau depart', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-marche="Nouveau départ"] button')].find((x) => /Elle prend celle-ci/.test(x.textContent)); if (b) b.click(); return !!b; })()`));
await attend(800);
dit('trois places pour le defaisage, la creation dite « un autre jour »', (await evalue(`[...document.querySelectorAll('.rubis button')].filter((x) => /\\d{1,2} (déc|janv)\\.? · \\d{1,2} h/.test(x.textContent)).length`)) >= 3
  && /un autre jour/i.test(await ecran()) && !/dans 1 semaines/.test(await ecran()), '');
await evalue(`(() => { const b = [...document.querySelectorAll('.rubis button')].find((x) => /\\d{1,2} (déc|janv)\\.? · \\d{1,2} h/.test(x.textContent)); if (b) b.click(); return !!b; })()`);
await attend(800);
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_bilans') || '[]')).length > 0`, 9000);
await attend(1200);
const bilan14 = JSON.stringify(((await lu('mnd_bilans')) ?? [])[0] ?? {});
dit('son bilan garde les zones, ce qui a ete vu et ce que la Maison propose', /Arrière : des résidus/.test(bilan14) && /4 locks relâchées\. Défaites, puis recréées/.test(bilan14) && /Nouveau tracé en écailles/.test(bilan14), bilan14.slice(0, 500));
const devis14 = ((await lu('mnd_invoices')) ?? []).find((p) => p.kind === 'devis');
dit('son devis : le nouveau depart, 165 000 F moins les 10 000 F de sa consultation, relie au Catalogue', !!devis14 && totalDe(devis14) === 155000 && devis14.lines.some((l) => l.serviceId === 'sv-crea' && l.unitXof === 100000 && l.semaine === 1), JSON.stringify(devis14?.lines.map((l) => [l.label, l.serviceId, l.unitXof])));
dit('a l ecran : « Votre bilan de réparation »', await attendQue(`!!document.querySelector('[data-rubis-reparation]')`, 5000), plat(await evalue(`document.querySelector('[data-rubis-reparation]')?.innerText ?? ''`)).slice(0, 300));
const pdfs14 = await textes('[data-rubis-pdf]');
dit('« Écrit dans le Trône » liste les quatre propositions en PDF', pdfs14.length === 4 && /Proposition 1 · Réparation douce/.test(pdfs14[0] ?? '') && /Proposition 4 · Nouveau départ/.test(pdfs14[3] ?? ''), pdfs14.join(' | '));
const ecrit14 = Object.values((await lu('mnd_rubis_ecrits')) ?? {}).find((e) => e && e.propositions && e.propositions.propositions.some((p) => p.nom === 'Nouveau départ'));
dit('le carnet garde les quatre propositions, la prise et ce que chacune deduit', !!ecrit14 && ecrit14.propositions.propositions.length === 4 && ecrit14.propositions.choix === 3 && ecrit14.propositions.propositions.map((p) => p.consultationDeduite).join() === '0,0,0,10000', JSON.stringify(ecrit14?.propositions ?? null).slice(0, 300));
await photo('rubis-25-le-bilan-de-reparation', 1360, 2400);
await photo('rubis-26-le-bilan-de-reparation-telephone', 390, 844, true);

/* ── 15. ELLE CHANGE D'AVIS (23 décembre 2026) ── venue réparer, elle passe en création, puis revient. */
await evalue(`(() => {
  localStorage.setItem('trone::mnd_invoices', '[]'); localStorage.setItem('trone::mnd_bilans', '[]'); localStorage.setItem('trone::mnd_rubis_ecrits', '{}');
  localStorage.setItem('trone::mnd_rubis_brouillon', ${JSON.stringify(JSON.stringify({ ...VIDE, client: 'cl-k', bilan: 3, locks: 78, longueur: 1, temps: 1, bloc: 1, rep: { f4_souhaits: ['Plus de volume', 'Refaire le tracé'], f4_cible: 100, f4_trace_actuel: 'Inexistant', f4_trace: 'Écailles', f4_residus: ['Arrière'] } }))});
  return true;
})()`);
await evalue('location.reload()');
await attend(6000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
dit('« Le chemin » : Comparer est suggere, avec ses raisons', /Le chemin/.test(await ecran()) && /Tracé à refaire · Plus de volume/.test(await ecran()), '');
await photo('rubis-27-le-chemin');
await photo('rubis-28-le-chemin-telephone', 390, 844, true);
dit('« Recommencer »', await touche('Recommencer'));
const b15 = await lu('mnd_rubis_brouillon');
dit('… la Creation s ouvre a 100 locks, ses 78 a defaire', b15?.bilan === 0 && b15?.locks === 100 && b15?.rep?.f4_passage === 78 && b15?.rep?.f1_deja === 'À défaire' && /Elle venait pour une réparation/.test(await ecran()), JSON.stringify([b15?.bilan, b15?.locks, b15?.rep?.f4_passage]));
await photo('rubis-29-passee-en-creation');
dit('« Revenir a la reparation »', await touche('Revenir à la réparation'));
const c15 = await lu('mnd_rubis_brouillon');
dit('… sa reparation est la, rien n est perdu', c15?.bilan === 3 && c15?.locks === 78 && c15?.rep?.f4_cible === 100 && c15?.rep?.f4_trace === 'Écailles', JSON.stringify(c15?.rep));

/* ── 16. LES EXTENSIONS (23 décembre 2026) : ses tiges, un prix par tige ── */
const FICHE_UNI = { ...SV('sv-opt-uni', 'OPT·UNI', 'Uniformisation des tiges', 0, 0), categoryId: 'sup', enClair: 'uniformisation de vos tiges', priceMode: 'fixe', tarifMode: 'lock', ratePerLock: 0, consultationAvant: true };
await evalue(`(() => {
  localStorage.setItem('trone::mnd_catalog_services', ${JSON.stringify(JSON.stringify([...DONNEES['trone::mnd_catalog_services'], FICHE_UNI]))});
  localStorage.setItem('trone::mnd_rubis_prix', '{}');
  localStorage.setItem('trone::mnd_rubis_brouillon', ${JSON.stringify(JSON.stringify({ ...VIDE, client: 'cl-k', bilan: 0, locks: 100, longueur: 1, temps: 1, bloc: 3, rep: { f1_deja: 'À défaire' } }))});
  return true;
})()`);
await evalue('location.reload()');
await attend(6000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
dit('« Ses extensions » a sa rubrique', /Ses extensions/.test(await ecran()));
dit('« Elle les apporte »', await touche('Elle les apporte'));
/* LE PRIX PAR TIGE EST CELUI DU CATALOGUE (24 décembre 2026) : plus de case libre ; « Poser au Catalogue » ouvre la
   fiche, l'enregistrement ramène à la consultation, où la tige prend le prix de la fiche. */
dit('… 100 tiges, et le prix se pose au Catalogue', /Nombre de tiges/.test(await ecran()) && /Le prix par tige se pose au Catalogue/.test(await ecran()) && /Pas de prix au Catalogue/.test(await ecran()));
dit('… aucune case de prix libre pour la tige', !/Prix · uniformisation/i.test(await ecran()) && !(await evalue(`[...document.querySelectorAll('.rubis input[type=number]')].some((i) => /Prix/.test(i.closest('label')?.textContent ?? ''))`)));
await photo('rubis-30-les-extensions');
dit('« Poser au Catalogue » ouvre sa fiche au Catalogue', (await clique('Poser au Catalogue')) && (await attendQue(`location.hash.startsWith('#/catalogue') && [...document.querySelectorAll('label.mnd-field')].some((x) => /Tarif au lock/.test(x.textContent))`, 15000)));
dit('… la fiche de l uniformisation, ouverte sur « Le prix »', await evalue(`(() => { const r = document.querySelector('nav.trv-fiche__rail'); const actif = r?.querySelector('[aria-selected=true]')?.textContent ?? ''; const fiche = r?.closest('.trv-fiche')?.parentElement?.innerText ?? ''; return /Le prix/.test(actif) && /Uniformisation des tiges/.test(fiche); })()`));
await photo('rubis-30b-la-fiche-au-catalogue');
await evalue(`(() => { const f = [...document.querySelectorAll('label.mnd-field')].find((x) => /Tarif au lock/.test(x.textContent)); const i = f.querySelector('input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '700'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
await attend(400);
dit('… enregistrée, elle ramène à la consultation', (await clique('Enregistrer la prestation')) && (await attendQue(`location.hash.startsWith('#/la-consultation') && !!document.querySelector('.rubis')`, 15000)));
await attendQue(`/Catalogue/.test(document.querySelector('.rubis')?.parentElement?.innerText ?? '')`, 6000);
const ficheUni = ((await lu('mnd_catalog_services')) ?? []).find((s) => s.id === 'sv-opt-uni');
dit('… la fiche porte le prix par tige, au lock', ficheUni?.ratePerLock === 700 && ficheUni?.tarifMode === 'lock', JSON.stringify([ficheUni?.ratePerLock, ficheUni?.tarifMode]));
dit('… la consultation le prend : 100 × 700 F = 70 000 F, fixation offerte', new RegExp(`100 × ${montant(700)} = ${montant(70000)}`).test(plat(await ecran())) && /fixation offerte/.test(await ecran()) && !/Fixation des tiges/.test(await ecran()));
dit('… et le dit : « Catalogue · 700 F la tige », à changer au Catalogue', new RegExp(`Catalogue · ${montant(700)} la tige`).test(plat(await ecran())) && /Changer au Catalogue/.test(await ecran()));
await photo('rubis-31-les-extensions-chiffrees');
await photo('rubis-32-les-extensions-telephone', 390, 844, true);

/* ── 14. ELLE REFUSE : LA DÉCISION FINALE (26 décembre 2026) ──
   « La cliente a refusé le devis : me permettre de clôturer avec une décision
   finale. » « Pas pour l'instant · Le prix » relançait toujours ; « Elle
   refuse » ferme : le devis s'écrit refusé, avec son motif, sans relance. */
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_consultations_rubis': [], 'trone::mnd_invoices': [], 'trone::mnd_rubis_brouillon': { ...VIDE, client: 'cl-k', bilan: 4, locks: 136, longueur: 1, rep: REP, temps: 2, issue: 'plus_tard', motif: 0 } });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`!!document.querySelector('.rubis')`, 12000);
await attend(1500);
dit('« Pas pour l’instant · Le prix » relance : l ecran le dit', /Relance sur l’Essentiel\. Relance le /.test(await ecran()), (await ecran()).slice(0, 120));
dit('« Elle refuse » se touche', await toucheExact('Elle refuse'));
const vuRefus = await ecran();
dit('… l ecran dit : devis refuse, aucune relance, le motif en option', /Devis refusé\. Aucune relance\. Le motif, d’un toucher, si elle l’a dit\./.test(vuRefus) && !/Relance le /.test(vuRefus), vuRefus.slice(0, 160));
const boutonsRefus = await textes('.rubis button');
dit('… quatre motifs : ni « En parler » ni « Plus tard »', ['Le prix', 'La date', 'Un doute', 'Ailleurs'].every((m) => boutonsRefus.includes(m)) && !boutonsRefus.includes('En parler') && !boutonsRefus.includes('Plus tard'), JSON.stringify(boutonsRefus.filter((t) => ['Le prix', 'La date', 'En parler', 'Plus tard', 'Un doute', 'Ailleurs'].includes(t))));
dit('… « Remettre le bilan » est ouvert sans motif', await evalue(`(() => { const b = [...document.querySelectorAll('.rubis button')].find((x) => x.textContent.trim() === 'Remettre le bilan'); return !!b && !b.disabled && getComputedStyle(b).cursor === 'pointer'; })()`));
await evalue(`[...document.querySelectorAll('.rubis button')].find((x) => x.textContent.trim() === 'Elle refuse')?.scrollIntoView({ block: 'center' }); true`);
await photo('rubis-33-elle-refuse');
/* Au téléphone, le bloc lui-même : on y revient après le changement de largeur. */
for (const [l, h, nom] of [[390, 844, 'rubis-34-elle-refuse-telephone'], [360, 800, 'rubis-35-elle-refuse-360']]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: 2, mobile: true });
  await attend(900);
  await evalue(`[...document.querySelectorAll('.rubis button')].find((x) => x.textContent.trim() === 'Elle refuse')?.scrollIntoView({ block: 'center' }); true`);
  await attend(400);
  const depasse = await evalue(`(() => { const L = document.documentElement.clientWidth; const noms = ['Elle choisit', 'Elle réfléchit', 'Pas pour l’instant', 'Elle refuse', 'Le prix', 'La date', 'Un doute', 'Ailleurs']; const b = [...document.querySelectorAll('.rubis button')].filter((x) => noms.includes(x.textContent.trim())); return b.length !== 8 ? ['il en manque : ' + b.length] : b.filter((x) => { const r = x.getBoundingClientRect(); return r.right > L + 1 || r.left < -1 || r.height < 44; }).map((x) => x.textContent.trim()); })()`);
  dit(`a ${l} px, les quatre decisions et les quatre motifs tiennent dans l ecran, 44 px de haut au moins`, Array.isArray(depasse) && depasse.length === 0, JSON.stringify(depasse));
  if (captures) { const img = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64')); }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
  await attend(400);
}
dit('son motif, d un toucher : « Le prix »', await toucheExact('Le prix'));
dit('… toujours sans relance', /Devis refusé\. Aucune relance\./.test(await ecran()) && !/Relance le /.test(await ecran()));
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')).length > 0`, 8000);
await attend(1200);
const piecesRefus = (await lu('mnd_invoices')) ?? [];
dit('un seul devis, « refusée », avec son motif', piecesRefus.length === 1 && piecesRefus[0].kind === 'devis' && piecesRefus[0].status === 'refusée' && piecesRefus[0].refus?.raison === 'Le prix', JSON.stringify(piecesRefus.map((x) => [x.kind, x.status, x.refus?.raison ?? null])));
dit('… et la note de sa fiche le dit', /Elle refuse le devis : Le prix/.test(((await lu('mnd_clients')) ?? []).find((c) => c.id === 'cl-k')?.notes ?? ''), '');
await photo('rubis-36-refuse-ecrit');

/* ── 17. LE DEVIS D'UNE CRÉATION (30 décembre 2026) ──
   Essentiel : VÈKPÈ™ seul. Confort : VÈKPÈ™ × GBÈJÍ™, trois entretiens à − 20 %.
   Signature : six entretiens et un soin offert un entretien sur deux. */
const FICHES_CREATION = [
  { ...SV('sv-atl-i-vek', 'ATL·I·VEK', 'VÈKPÈ du banc', 0, 600), tarifMode: 'lock', tarifLockParLongueur: { court: 1000, 'mi-long': 1200, long: 1400 } },
  { ...SV('sv-atl-i-ext', 'ATL·I·EXT', 'VÈKPÈ Extensions du banc', 0, 600), tarifMode: 'lock', tarifLockParLongueur: { court: 1200, 'mi-long': 1400, long: 1600 } },
  SV('sv-entretien', 'ATL·II·VEN·E', 'Entretien du banc', 26000, 120),
  SV('sv-gbeji-sublimation', '', 'Sublimation du banc', 15000, 30),
];
await seme({ 'trone::mnd_rubis_ecrits': {}, 'trone::mnd_consultations_rubis': [], 'trone::mnd_invoices': [], 'trone::mnd_rubis_prix': {},
  'trone::mnd_catalog_services': [...DONNEES['trone::mnd_catalog_services'].filter((x) => x.id !== 'sv-gbeji-sublimation'), ...FICHES_CREATION],
  'trone::mnd_rubis_brouillon': { ...VIDE, client: 'cl-k', bilan: 0, locks: 150, longueur: 1, temps: 2, rep: { f1_deja: 'Jamais' } } });
await evalue('location.reload()');
await attend(7000);
await ouvre('#/la-consultation');
await attendQue(`document.querySelectorAll('[data-rubis-marche]').length >= 3`, 12000);
const cartes17 = async () => (await textes('[data-rubis-marche]')).map((t) => plat(t));
const c17 = await cartes17();
dit('trois propositions : 180 000, 243 000 et 306 000 F', c17.length === 3 && [180000, 243000, 306000].every((x, i) => c17[i].includes(montant(x))), JSON.stringify(c17.map((t) => t.slice(0, 160))));
dit('… le Confort barre 258 000 F et dit « Économiser 15 000 F »', c17[1]?.includes(montant(258000)) && c17[1]?.includes(`Économiser ${montant(15000)}`) && /− 20 %/.test(c17[1]), (c17[1] ?? '').slice(0, 400));
dit('… la Signature dit « Économiser 75 000 F » et son soin « Offert »', c17[2]?.includes(`Économiser ${montant(75000)}`) && /Offert/.test(c17[2]), (c17[2] ?? '').slice(0, 500));
await photo('rubis-37-une-creation', 1360, 1700);
for (const l of [390, 360]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: l, height: 844, deviceScaleFactor: 2, mobile: true });
  await attend(900);
  const hors = await evalue(`(() => { const L = document.documentElement.clientWidth; return [...document.querySelectorAll('[data-rubis-marche], [data-rubis-marche] *, [data-rubis-remise-globale] *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && (r.right > L + 1 || r.left < -1); }).map((x) => x.textContent.slice(0, 40)).slice(0, 5); })()`);
  dit(`a ${l} px, les cartes et la remise globale tiennent dans l ecran`, Array.isArray(hors) && hors.length === 0, JSON.stringify(hors));
  await evalue(`document.querySelector('[data-rubis-marche="Signature"]')?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); true`);
  await attend(400);
  if (captures) { const img = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(captures, `rubis-${l === 390 ? '38-une-creation-telephone' : '39-une-creation-360'}.png`), Buffer.from(img.result.data, 'base64')); }
}
await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
await attend(500);
dit('« Remise globale », d un toucher : − 10 %', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-remise-globale] button')].find((x) => /^−?\\s*10\\s*%$/.test(x.textContent.replace(/\\u00A0/g, ' ').trim())); if (b) b.click(); return !!b; })()`), JSON.stringify(await textes('[data-rubis-remise-globale] button')));
await attend(700);
const r17 = await cartes17();
dit('… les trois se recalculent, au 500 F superieur', [162000, 219000, 275500].every((x, i) => r17[i]?.includes(montant(x))), JSON.stringify(r17.map((t) => t.slice(0, 200))));
await photo('rubis-40-une-creation-remise-globale', 1360, 1700);
dit('« Retirer »', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-remise-globale] button')].find((x) => x.textContent.trim() === 'Retirer'); if (b) b.click(); return !!b; })()`));
await attend(600);
dit('elle prend la Signature', await evalue(`(() => { const b = [...document.querySelectorAll('[data-rubis-marche="Signature"] button')].find((x) => /Elle prend celle-ci/.test(x.textContent)); if (b) b.click(); return !!b; })()`));
await attend(800);
dit('elle choisit sa place', await evalue(`(() => { const b = [...document.querySelectorAll('.rubis button')].find((x) => /\\d{1,2} (déc|janv)\\.? · \\d{1,2} h/.test(x.textContent)); if (b) b.click(); return !!b; })()`));
await attend(800);
dit('« Remettre le bilan »', await touche('Remettre le bilan'));
await attendQue(`(JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]')).length > 0`, 9000);
await attend(1200);
const devis17 = ((await lu('mnd_invoices')) ?? []).find((p) => p.kind === 'devis');
/* Le total net des remises de ligne, moins la consultation deduite (10 000 F). */
const netDe17 = (p) => p.lines.reduce((s, l) => s + l.qty * l.unitXof * (1 - (l.discountPct ?? 0) / 100) - (l.discountXof ?? 0), 0) - (p.globalDiscountXof ?? 0);
dit('son devis : 306 000 F moins sa consultation, six entretiens a leurs semaines, relies au Catalogue', !!devis17 && netDe17(devis17) === 296000 && devis17.lines.filter((l) => l.serviceId === 'sv-entretien').map((l) => l.semaine).join() === '6,12,18,24,30,36',
  JSON.stringify([devis17 && netDe17(devis17), devis17?.lines.map((l) => [l.label, l.semaine ?? 0, l.unitXof])]));
const panier17 = plat(await evalue(`document.querySelector('.trc-rdv5__panier')?.innerText ?? ''`));
dit('la fenetre du rendez-vous garde le prix du devis : 180 000 F, 170 000 F apres la consultation', panier17.includes(montant(180000)) && panier17.includes(montant(170000)), panier17.slice(0, 300));
await photo('rubis-41-une-creation-remise', 1360, 2400);
await photo('rubis-42-une-creation-remise-telephone', 390, 844, true);

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nRubis tient : la cliente du jour, la consultation, ses propositions, son telephone en direct, le bilan remis et ce qu il ecrit, son carnet, son programme, la Sur mesure a la main.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
try { rmSync(regles, { recursive: true, force: true }); } catch { /* idem */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
