/* LE BANC DES ENTRÉES DE LA VENTE — `node scripts/banc-les-entrees-de-la-vente.mjs [dossier des captures]`.

   15 décembre 2026, les Portes du paiement, V6 (D5, M04, M05, M11).
   `verifie-les-entrees-de-la-vente` éprouve la règle et le câblage ; ce banc
   construit le VRAI Trône (serveur Supabase injoignable, sauf ce qu'il joue
   lui-même), l'ouvre dans un vrai Chrome avec une session de la direction et
   des données inventées, et joue :
     1. Calendrier › « Encaisser » sur une carte : la VENTE s'ouvre (plus la
        fenêtre), « Retour au Calendrier » est offert ; on encaisse en espèces ;
        « Retour au Calendrier » ramène au jour, SANS rouvrir la fiche du
        rendez-vous (risque 1) ;
     2. TPE de poche › « Encaisser 25 000 F » : la vente pose les espèces en
        une part, avec leur note (le téléphone) ; rien n'est marqué avant
        l'écriture ; on encaisse : la pièce porte la part et sa note, puis la
        déclaration passe « reçue » (la fonction tpe-de-poche, jouée par le
        banc), « Retour au TPE de poche » ;
     3. la capture lue (`&capture=`) : la vente se remplit du moyen et du
        montant lus ; la capture reste « à vérifier » jusqu'à l'écriture, puis
        passe « inscrite » sur ce rendez-vous ;
     4. la fiche du rendez-vous : « Encaisser 25 000 F » plein, « Enregistrer »
        en second ; le jour même « Terminer la séance » (décision M08, Portes
        V7 : il honore sans envoyer le lien Régler), un jour passé « Honorer
        sans prévenir » ; « Encaisser » enregistre puis
        ouvre la vente ; un rendez-vous réglé dit « Réglé · voir les
        règlements » et ouvre SA pièce ; « Annuler l'encaissement » pour la
        direction.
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-entrees-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-entrees-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-entrees-chrome-'));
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
const UID = 'u-banc-entrees';
const CLE = 'sb-127-auth-token';
const M = 'maison';
const AUJ = '2026-12-10';
/* Le rôle de la session : le souverain d'abord, puis le gérant (contre-relecture du 15 décembre 2026, constat 15). */
let ROLE = 'souverain';
const session = () => {
  const le = new Date(INSTANT - 86_400_000).toISOString();
  return {
    [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(INSTANT / 1000) - 7200,
      user: { id: UID, email: 'direction@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: le } },
    [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le },
    [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le, tete: { user_id: UID, name: 'Direction du banc', role: ROLE, rubrics: [] } },
  };
};
/* LE TPE DE POCHE, JOUÉ PAR LE BANC : la table des TPE, la déclaration
   d'espèces, et la fonction qui la marque « reçue ». */
const ESPECES = { id: 'esp-r-tpe-1', branch_id: M, membre_id: 'st-b', nom: 'Employee du banc', rdv_id: 'r-tpe', piece_id: '', montant_xof: 25000,
  prenom: 'Berthe', prestations: 'Rituel Signature du banc', declare_le: '2026-12-10T09:30:00+01:00', statut: 'a-remettre', source: 'tpe', moyen: 'especes', pourboire_xof: 0 };
/* Une déclaration qui dépasse ce qui est dû (constat 4) ; une autre dont la pièce porte déjà la part (constat 3). */
const ESPECES_TROP = { ...ESPECES, id: 'esp-r-tpe-2', rdv_id: 'r-tpe2', montant_xof: 30000, prenom: 'Fanny', declare_le: '2026-12-10T09:40:00+01:00' };
const ESPECES_POSEE = { ...ESPECES, id: 'esp-r-tpe-3', rdv_id: 'r-tpe3', prenom: 'Gisele', declare_le: '2026-12-10T09:50:00+01:00' };
const TPE = { membre_id: 'st-b', branch_id: M, nom: 'Employee du banc', autorise: true, especes: true, appareil_nom: 'Telephone du banc', active_le: '2026-12-01T09:00:00Z' };
const gestesDuTpe = [];
const ENTETES = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' }, { name: 'Content-Type', value: 'application/json' }];
const rend = (requestId, code, corps) => cdp('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: ENTETES, body: Buffer.from(JSON.stringify(corps)).toString('base64') });
const veutUnObjet = (request) => /vnd\.pgrst\.object/.test(Object.entries(request.headers ?? {}).find(([k]) => k.toLowerCase() === 'accept')?.[1] ?? '');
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
    const ligne = { user_id: UID, name: 'Direction du banc', role: ROLE, rubrics: [] };
    void rend(requestId, 200, veutUnObjet(request) ? ligne : [ligne]); return;
  }
  if (/\/rest\/v1\/documents/.test(request.url) && /key=eq\.mnd_staff_access/.test(request.url)) {
    const ligne = { data: { [UID]: {} }, updated_at: new Date(INSTANT).toISOString() };
    void rend(requestId, 200, veutUnObjet(request) ? ligne : [ligne]); return;
  }
  if (/\/rest\/v1\/tpe_especes/.test(request.url)) { void rend(requestId, 200, [ESPECES, ESPECES_TROP, ESPECES_POSEE]); return; }
  if (/\/rest\/v1\/tpe_de_poche/.test(request.url)) { void rend(requestId, 200, [TPE]); return; }
  if (/\/functions\/v1\/tpe-de-poche/.test(request.url)) {
    let corps = {};
    try { corps = JSON.parse(request.postData || '{}'); } catch { corps = {}; }
    gestesDuTpe.push(corps);
    if (corps.action === 'especes-traitees') for (const e of [ESPECES, ESPECES_TROP, ESPECES_POSEE]) if (e.id === corps.id) e.statut = corps.statut;
    void rend(requestId, 200, { ok: true, statut: corps.statut }); return;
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
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' },
  { urlPattern: '*/rest/v1/tpe_especes*' }, { urlPattern: '*/rest/v1/tpe_de_poche*' }, { urlPattern: '*/functions/v1/tpe-de-poche*' }] });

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
const SV = (sid, nom, prix, duree) => ({ id: sid, categoryId: '', name: nom, palier: 'Fondation', priceXof: prix, durationMin: duree, hidePrice: false, sessions: 1, order: 1 });
const CL = (cid, nom) => ({ id: cid, branchId: M, name: nom, phone: '', city: '', persona: '', since: '2025-01-10', segments: [] });
const RDV = (rid, cid, heure, statut, x = {}) => ({ id: rid, branchId: M, clientId: cid, serviceIds: ['sv-sig'], date: AUJ, time: heure, status: statut, master: 'Expert', priceXof: 25000, ...x });
const LIGNE = (lid, label, unit) => ({ id: lid, qty: 1, label, unitXof: unit, discountPct: 0 });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }, { id: 'st-b', branchId: M, name: 'Employee du banc', role: 'Accueil', partPourboire: 1 }],
  'trone::mnd_clients': [CL('cl-a', 'Adele du banc'), CL('cl-b', 'Berthe du banc'), CL('cl-c', 'Celine du banc'), CL('cl-d', 'Diane du banc'), CL('cl-e', 'Eva du banc'),
    CL('cl-f', 'Fanny du banc'), CL('cl-g', 'Gisele du banc'), CL('cl-h', 'Hortense du banc'), CL('cl-i', 'Ines du banc'), { ...CL('cl-j', 'Jade du banc (essai)'), essai: true }],
  'trone::mnd_catalog_services': [SV('sv-sig', 'Rituel Signature du banc', 25000, 90)],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo', 'Virement bancaire'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_families': [],
  'trone::mnd_appointments': [
    RDV('r-cal', 'cl-a', '09:00', 'confirmé'),
    RDV('r-tpe', 'cl-b', '08:00', 'honoré'),
    RDV('r-cap', 'cl-c', '10:30', 'honoré', { date: '2026-12-09' }),
    RDV('r-fiche', 'cl-d', '14:00', 'confirmé'),
    /* La contre-relecture : un rendez-vous d'hier, à honorer sans prévenir (constats 2 et 6) ; deux du TPE (3, 4) ;
       un réglé par MTN au serveur (8) ; un rendez-vous d'essai (7). */
    RDV('r-hier', 'cl-h', '11:00', 'confirmé', { date: '2026-12-09' }),
    RDV('r-tpe2', 'cl-f', '08:30', 'honoré'),
    /* 50 000 F, dont 25 000 F déjà posés par la vente sous la part de la déclaration : 25 000 F restent. */
    RDV('r-tpe3', 'cl-g', '09:30', 'honoré', { priceXof: 50000, invoiceId: 'inv-tpe3', paidXof: 25000,
      payments: [{ id: 'esp-esp-r-tpe-3', amountXof: 25000, method: 'Espèces', date: AUJ, cashbox: 'Espèces', invoiceId: 'inv-tpe3' }] }),
    RDV('r-mtn', 'cl-i', '16:00', 'honoré', { date: '2026-12-08', invoiceId: 'inv-mtn', paidXof: 25000,
      payments: [{ id: 'mtn-banc-1', amountXof: 25000, method: 'MTN Collection', date: '2026-12-08', cashbox: 'MTN Collection', invoiceId: 'inv-mtn' }] }),
    RDV('r-essai', 'cl-j', '12:00', 'honoré'),
    /* Réglé le 8 décembre, sa pièce payée. */
    RDV('r-regle', 'cl-e', '15:00', 'honoré', { date: '2026-12-08', invoiceId: 'inv-regle', paidXof: 25000,
      payments: [{ id: 'ip-regle', amountXof: 25000, method: 'Espèces', date: '2026-12-08', cashbox: 'Caisse du banc', invoiceId: 'inv-regle' }] }),
  ],
  'trone::mnd_invoices': [
    { id: 'inv-tpe3', branchId: M, kind: 'facture', number: 'F-2026-1241', status: 'envoyée', date: AUJ, clientId: 'cl-g', apptId: 'r-tpe3',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 50000)], payments: [{ id: 'esp-esp-r-tpe-3', amountXof: 25000, method: 'Espèces', date: AUJ, cashbox: 'Espèces', note: 'Espèces remises par Employee du banc' }], payment: 'Espèces', cashbox: 'Espèces', globalDiscountPct: 0 },
    { id: 'inv-mtn', branchId: M, kind: 'facture', number: 'F-2026-1242', status: 'payée', date: '2026-12-08', clientId: 'cl-i', apptId: 'r-mtn',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 25000)], payments: [{ id: 'mtn-banc-1', amountXof: 25000, method: 'MTN Collection', date: '2026-12-08', cashbox: 'MTN Collection' }], payment: 'MTN Collection', cashbox: 'MTN Collection', globalDiscountPct: 0 },
    { id: 'inv-regle', branchId: M, kind: 'facture', number: 'F-2026-1240', status: 'payée', date: '2026-12-08', clientId: 'cl-e', apptId: 'r-regle',
      lines: [LIGNE('l1', 'Rituel Signature du banc', 25000)], payments: [{ id: 'ip-regle', amountXof: 25000, method: 'Espèces', date: '2026-12-08', cashbox: 'Caisse du banc' }], payment: 'Espèces', cashbox: 'Caisse du banc', globalDiscountPct: 0 },
  ],
  /* La capture lue d'un virement, à vérifier. */
  'trone::mnd_ia_captures': { 'm-cap-1': { id: 'm-cap-1', numero: '22900000001', clientId: 'cl-c', statut: 'a-verifier', luLe: '2026-12-10T08:00:00Z',
    lecture: { estUnPaiement: true, montantXof: 25000, jour: '2026-12-09', moyen: 'virement', reference: 'VIR-BANC-1', confiance: 0.92 } } },
};
const seme = () => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(${JSON.stringify(DONNEES)})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(2200); };
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const dit = (x) => x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(); const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => (dit(x) === ${JSON.stringify(libelle)} || dit(x).startsWith(${JSON.stringify(libelle)})) && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(600); return ok; };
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
const retourOffert = async () => (await textes('[data-caisse="retour"]')).join('|');
const ficheOuverte = () => evalue(`!!document.querySelector('.trc-rdv3__barre')`);
const piecesDe = async (rid) => {
  const rdv = ((await lu('mnd_appointments')) ?? []).find((a) => a.id === rid);
  return ((await lu('mnd_invoices')) ?? []).filter((i) => i.apptId === rid || (!!rdv?.invoiceId && rdv.invoiceId === i.id));
};
const hash = () => evalue('location.hash');
const auxReussite = async (libelle) => { const ok = await clique(libelle, '.trv-reussite__boutons button'); await clique('Terminer sans rendez-vous', '.trv-prochain__lien'); await attend(900); return ok; };

await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);

/* ── 1. CALENDRIER › « ENCAISSER » › LA VENTE › « RETOUR AU CALENDRIER » ── */
await ouvre('#/calendrier');
await attend(1200);
dit('le Calendrier montre « Encaisser » sur la carte du rendez-vous', await attendQue(`!!document.querySelector('[data-rdv="r-cal"] button.trc-cal__encaisser, [data-rdv="r-cal"] .trc-cal__encaisser')`),
  JSON.stringify(await textes('[data-rdv="r-cal"]')));
await photo('calendrier');
await evalue(`document.querySelector('[data-rdv="r-cal"] .trc-cal__encaisser')?.click()`);
await attend(1500);
dit('« Encaisser » ouvre la VENTE de la Caisse, pas la fenetre', await attendQue(`location.hash.startsWith('#/caisse') && document.body.innerText.includes('Adele du banc') && !document.body.innerText.includes('Encaisser le rituel')`), await hash());
dit('la vente dit « Retour au Calendrier »', (await retourOffert()) === 'Retour au Calendrier', await retourOffert());
await photo('calendrier-vente');
await touche('Espèces');
dit('on encaisse 25 000 F en especes', /^Encaisser 25 000 F$/.test(await boutonDuPied()) && await encaisse('/^Encaisser 25 000 F$/'), await boutonDuPied());
const pCal = await piecesDe('r-cal');
dit('une piece pour ce rendez-vous, 25 000 F recus', pCal.length === 1 && (pCal[0]?.payments ?? []).reduce((n, p) => n + p.amountXof, 0) === 25000, JSON.stringify(pCal.map((p) => [p.id, p.status, p.payments?.map((v) => v.amountXof)])));
dit('« Retour au Calendrier » ramene au jour, sans rouvrir la fiche du rendez-vous (risque 1)', await auxReussite('Retour au Calendrier')
  && (await attendQue(`location.hash.startsWith('#/calendrier')`, 5000)) && !/rdv=/.test(await hash()) && !(await ficheOuverte()), `${await hash()} fiche=${await ficheOuverte()}`);
dit('le jour du retour est celui qu on regardait', /jour=2026-12-10/.test(await hash()) || (await hash()) === '#/calendrier', await hash());

/* ── 2. TPE DE POCHE › « ENCAISSER 25 000 F » › LA VENTE › « REÇUE » ── */
await ouvre('#/tpe-de-poche');
await attend(1500);
dit('le TPE de poche liste les especes a remettre', await attendQue(`!!document.querySelector('[data-tpe-espece="esp-r-tpe-1"]')`, 12000), JSON.stringify(await textes('[data-tpe-especes]')));
await photo('tpe');
dit('« Encaisser 25 000 F » ouvre la vente', await clique('Encaisser 25 000 F', '[data-tpe-espece="esp-r-tpe-1"] button')
  && (await attendQue(`location.hash.startsWith('#/caisse') && !!document.querySelector('[data-caisse="especes-remises"]')`, 15000)), await hash());
const note = plat((await textes('[data-caisse="especes-remises"]'))[0]);
dit('la vente a pose les especes en une part, avec la note du telephone', /Espèces remises par Employee du banc, reçues sur son TPE \(Telephone du banc\) : 25 000 F, posées en espèces/.test(note), note);
dit('« Retour au TPE de poche » est offert', (await retourOffert()) === 'Retour au TPE de poche', await retourOffert());
dit('rien n est marque « recu » avant l ecriture', gestesDuTpe.filter((g) => g.action === 'especes-traitees').length === 0, JSON.stringify(gestesDuTpe));
await photo('tpe-vente');
const pied = await boutonDuPied();
dit('on encaisse', /^Encaisser/.test(pied) && await encaisse('/^Encaisser/'), pied);
const pTpe = await piecesDe('r-tpe');
const versementTpe = (pTpe[0]?.payments ?? []).find((v) => /Espèces remises par Employee du banc/.test(v.note ?? ''));
dit('la piece porte la part en especes, 25 000 F, sa note, sous l identifiant de la declaration (constat 3)', pTpe.length === 1 && versementTpe?.amountXof === 25000 && /^Esp/.test(versementTpe?.method ?? '') && versementTpe?.id === 'esp-esp-r-tpe-1', JSON.stringify(pTpe.map((p) => p.payments)));
await attendQue(`true`, 1500);
const recue = gestesDuTpe.filter((g) => g.action === 'especes-traitees');
dit('APRES l ecriture, la declaration passe « recue », une fois', recue.length === 1 && recue[0].id === 'esp-r-tpe-1' && recue[0].statut === 'recue', JSON.stringify(gestesDuTpe));
dit('« Retour au TPE de poche » y ramene', await auxReussite('Retour au TPE de poche') && (await attendQue(`location.hash.startsWith('#/tpe-de-poche')`, 5000)), await hash());
/* Constat 4 : 30 000 F déclarés pour 25 000 F dus, rien n'est posé, l'écart se dit. */
await attendQue(`!!document.querySelector('[data-tpe-espece="esp-r-tpe-2"]')`, 12000);
dit('C4 une declaration qui depasse le du : la vente ne la pose pas et dit l ecart', await clique('Encaisser 30 000 F', '[data-tpe-espece="esp-r-tpe-2"] button')
  && (await attendQue(`!!document.querySelector('[data-caisse="especes-remises"]')`, 15000))
  && /30 000 F déclarés, 25 000 F dus : réglez l’écart avec la directrice/.test(plat((await textes('[data-caisse="especes-remises"]'))[0]))
  && !(await evalue(`document.body.innerText.includes('posées en espèces')`)), plat((await textes('[data-caisse="especes-remises"]'))[0]));
await photo('tpe-trop');
await clique('Retour au TPE de poche', '[data-caisse="retour"]');
await attendQue(`location.hash.startsWith('#/tpe-de-poche')`, 5000);
/* Constat 3 : une déclaration dont la pièce porte déjà la part : « Marquer reçue », jamais « Encaisser ». */
await attendQue(`!!document.querySelector('[data-tpe-espece="esp-r-tpe-3"]')`, 12000);
const ligne3 = await textes('[data-tpe-espece="esp-r-tpe-3"] button');
dit('C3 la part deja sur la piece : le TPE offre « Marquer recue », pas « Encaisser »', ligne3.includes('Marquer reçue') && !ligne3.some((t) => /^Encaisser/.test(t)), JSON.stringify(ligne3));
dit('C3 « Marquer recue » marque la declaration, sans rien ecrire', await clique('Marquer reçue', '[data-tpe-espece="esp-r-tpe-3"] button')
  && (await attendQue(`true`, 1500)) && gestesDuTpe.some((g) => g.action === 'especes-traitees' && g.id === 'esp-r-tpe-3' && g.statut === 'recue')
  && ((await piecesDe('r-tpe3'))[0]?.payments ?? []).length === 1, JSON.stringify(gestesDuTpe));
ESPECES_POSEE.statut = 'a-remettre';
await ouvre('#/caisse?rdv=r-tpe3&especes=esp-r-tpe-3');
await attend(1500);
dit('C3 l adresse refuse une declaration deja posee, et le dit', await attendQue(`document.body.innerText.includes('Ces espèces sont déjà inscrites sur la pièce de ce rituel')`, 12000) && ((await piecesDe('r-tpe3'))[0]?.payments ?? []).length === 1);

/* ── 3. LA CAPTURE LUE › LA VENTE › « INSCRITE » ── */
await ouvre('#/caisse?rdv=r-cap&capture=m-cap-1');
await attend(1500);
dit('la vente du rendez-vous s ouvre, la capture posee', await attendQue(`!!document.querySelector('[data-caisse="capture-posee"]') && document.body.innerText.includes('Celine du banc')`, 10000),
  plat((await textes('[data-caisse="capture-posee"]'))[0]));
dit('le moyen lu est pris (Autres › Virement bancaire)', await evalue(`[...document.querySelectorAll('.trv-paiement .trv-pay')].some((b) => /Autres/.test(b.textContent) && (b.getAttribute('aria-checked') === 'true' || b.className.includes('is-on')))`)
  || /Virement/.test(await evalue('document.body.innerText')), await boutonDuPied());
dit('la capture reste « a verifier » tant que rien n est ecrit', (await lu('mnd_ia_captures'))?.['m-cap-1']?.statut === 'a-verifier');
await photo('capture-vente');
const piedCap = await boutonDuPied();
dit('on encaisse', /^Encaisser/.test(piedCap) && await encaisse('/^Encaisser/'), piedCap);
const cap = (await lu('mnd_ia_captures'))?.['m-cap-1'];
const pCap = await piecesDe('r-cap');
dit('la piece porte l argent du virement', pCap.length === 1 && (pCap[0]?.payments ?? []).some((v) => /Virement/.test(v.method) && v.amountXof === 25000), JSON.stringify(pCap.map((p) => p.payments)));
dit('APRES l ecriture, la capture est « inscrite » sur ce rendez-vous', cap?.statut === 'inscrite' && cap?.inscriteSur === 'r-cap', JSON.stringify(cap));
await auxReussite('Revenir à la caisse');

/* ── 4. LA FICHE DU RENDEZ-VOUS ── */
await ouvre(`#/calendrier?rdv=r-fiche`);
await attendQue(`!!document.querySelector('.trc-rdv3__barre')`, 8000);
const boutons = await evalue(`[...document.querySelectorAll('.trc-rdv3__boutons button')].map((b) => [b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim(), b.className])`) ?? [];
const plein = boutons.find(([t]) => /^Encaisser 25 000 F$/.test(t));
const second = boutons.find(([t]) => t === 'Enregistrer');
dit('« Encaisser 25 000 F » plein, « Enregistrer » en second ; plus d « Enregistrer et encaisser »', !!plein && /mnd-btn--copper/.test(plein[1]) && !!second && /mnd-btn--ghost/.test(second[1])
  && !boutons.some(([t]) => /Enregistrer et encaisser/.test(t)), JSON.stringify(boutons));
dit('C6 le jour meme, « Terminer la seance » (M08), pas « Honorer sans prevenir »', await attendQue(`!!document.querySelector('[data-fiche-rdv="terminer-la-seance"]')`, 5000)
  && !(await evalue(`!!document.querySelector('[data-fiche-rdv="honorer-sans-prevenir"]')`))
  && plat((await textes('[data-fiche-rdv="terminer-la-seance"]'))[0]) === 'Terminer la séance', JSON.stringify(await textes('[data-fiche-rdv]')));
dit('M08 : rien ne dit plus que « le reste part sur son WhatsApp » en terminant', !(await evalue(`document.body.innerText.includes('le reste part sur son WhatsApp')`)));
await photo('fiche-encaisser');
dit('« Encaisser 25 000 F » enregistre puis ouvre la vente', await clique('Encaisser 25 000 F', '.trc-rdv3__boutons button')
  && (await attendQue(`location.hash.startsWith('#/caisse') && document.body.innerText.includes('Diane du banc')`, 8000)) && (await retourOffert()) === 'Retour au Calendrier', `${await hash()} ${await retourOffert()}`);
dit('le rendez-vous est toujours la, non encaisse', ((await lu('mnd_appointments')) ?? []).some((a) => a.id === 'r-fiche' && !(a.paidXof > 0)));
dit('quitter la vente par « Retour au Calendrier » n ecrit rien et ne rouvre pas la fiche', await clique('Retour au Calendrier', '[data-caisse="retour"]')
  && (await attendQue(`location.hash.startsWith('#/calendrier')`, 5000)) && !(await ficheOuverte()) && (await piecesDe('r-fiche')).length === 0, `${await hash()} fiche=${await ficheOuverte()}`);
await ouvre(`#/calendrier?rdv=r-regle`);
await attendQue(`!!document.querySelector('.trc-rdv3__barre')`, 8000);
dit('un rendez-vous regle dit « Regle · voir les reglements », et la direction a « Annuler l encaissement »', await attendQue(`!!document.querySelector('[data-fiche-rdv="voir-les-reglements"]')`, 4000)
  && plat((await textes('[data-fiche-rdv="voir-les-reglements"]'))[0]) === 'Réglé · voir les règlements'
  && (await attendQue(`!!document.querySelector('[data-fiche-rdv="annuler-l-encaissement"]')`, 4000)), JSON.stringify(await textes('.trc-rdv3__boutons button, [data-fiche-rdv]')));
await photo('fiche-regle');
dit('« Regle · voir les reglements » ouvre SA piece dans Factures', await clique('Réglé · voir les règlements', '[data-fiche-rdv="voir-les-reglements"]')
  && (await attendQue(`location.hash.startsWith('#/factures') && location.hash.includes('inv-regle')`, 5000)), await hash());

/* ── 5. LA CONTRE-RELECTURE DU 15 DÉCEMBRE 2026 ── */
/* Constats 2 et 6 : un rendez-vous d'hier s'honore sans prévenir, et la fiche se ferme. */
await ouvre(`#/calendrier?rdv=r-hier`);
await attendQue(`!!document.querySelector('.trc-rdv3__barre')`, 8000);
dit('C6 un rendez-vous d hier offre « Honorer sans prevenir »', await attendQue(`!!document.querySelector('[data-fiche-rdv="honorer-sans-prevenir"]')`, 5000));
await photo('fiche-hier');
/* Contre-relecture V7 (P2) : « Honorer sans prévenir » ouvre la carte du
   prochain rituel quand elle a lieu d'être ; la fiche se ferme avec elle. */
dit('C2 « Honorer sans prevenir » honore ; la carte du prochain rituel s ouvre (contre-relecture V7, P2)', await clique('Honorer sans prévenir', '[data-fiche-rdv="honorer-sans-prevenir"]')
  && ((await lu('mnd_appointments')) ?? []).some((a) => a.id === 'r-hier' && a.status === 'honoré')
  && (await attendQue(`[...document.querySelectorAll('.mnd-modal__title')].some((t) => t.textContent.trim() === 'Son prochain rituel')`, 5000)),
  JSON.stringify(await textes('.mnd-modal__title')));
await photo('fiche-hier-carte');
dit('... « Terminer », puis « Terminer sans rendez-vous » : rien de pose, et la fiche se FERME avec la carte', (await clique('Terminer', '.mnd-modal .trv-regle__terminer'))
  && (await clique('Terminer sans rendez-vous', '.mnd-modal .trv-prochain__lien'))
  && (await attendQue(`!document.querySelector('.trc-rdv3__barre')`, 5000))
  && !((await lu('mnd_appointments')) ?? []).some((a) => a.clientId === 'cl-h' && a.id !== 'r-hier'),
  `fiche=${await ficheOuverte()} · ${JSON.stringify(await textes('.mnd-modal__title'))}`);
/* Constat 8 : un argent reçu par MTN au serveur ne s'annule pas d'ici. */
await ouvre(`#/calendrier?rdv=r-mtn`);
await attendQue(`!!document.querySelector('.trc-rdv3__barre')`, 8000);
dit('C8 un argent recu en ligne : pas d « Annuler l encaissement », la voie des Encaissements dite', await attendQue(`!!document.querySelector('[data-fiche-rdv="argent-en-ligne"]')`, 5000)
  && !(await evalue(`!!document.querySelector('[data-fiche-rdv="annuler-l-encaissement"]')`))
  && /Encaissements, « Supprimer », avec un motif/.test(plat((await textes('[data-fiche-rdv="argent-en-ligne"]'))[0])), plat((await textes('[data-fiche-rdv="argent-en-ligne"]'))[0]));
await photo('fiche-mtn');
/* Constat 7 : un rendez-vous d'essai s'encaisse depuis son adresse. */
await ouvre(`#/caisse?rdv=r-essai`);
await attend(1500);
dit('C7 la vente d un rendez-vous d essai s ouvre, remplie', await attendQue(`document.body.innerText.includes('Jade du banc') && /^Encaisser/.test([...document.querySelectorAll('.trv-ticket__pied button')].map((b) => b.textContent.trim())[0] ?? '') && document.body.innerText.includes('Rituel Signature du banc')`, 10000), await boutonDuPied());
await clique('Revenir à la caisse');

/* Constat 15 : le GÉRANT. Il encaisse, mais n'efface jamais un encaissement (0156). */
ROLE = 'gerant';
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre(`#/calendrier?rdv=r-regle`);
await attendQue(`!!document.querySelector('.trc-rdv3__barre')`, 8000);
dit('C1 le gerant : « Regle · voir les reglements », mais pas d « Annuler l encaissement »', await attendQue(`!!document.querySelector('[data-fiche-rdv="voir-les-reglements"]')`, 5000)
  && !(await evalue(`!!document.querySelector('[data-fiche-rdv="annuler-l-encaissement"]')`)), JSON.stringify(await textes('[data-fiche-rdv]')));
await photo('gerant-fiche');
const avant = ((await lu('mnd_appointments')) ?? []).length;
dit('C1 le gerant ne supprime pas un rendez-vous encaisse : refuse avant toute question', await clique('Supprimer', '.trc-rdv3 button, .trc-rdv5 button, [role="dialog"] button')
  && (await attendQue(`document.body.innerText.includes('ne s’efface que par la direction')`, 4000))
  && !(await evalue(`document.body.innerText.includes('Supprimer ce rendez-vous ?')`))
  && ((await lu('mnd_appointments')) ?? []).length === avant && ((await lu('mnd_invoices')) ?? []).some((i) => i.id === 'inv-regle'),
  `${avant} ${((await lu('mnd_appointments')) ?? []).length}`);
await evalue(`document.querySelector('.mnd-modal__close, [aria-label="Fermer"]')?.click()`);
await attend(600);
await ouvre(`#/calendrier?rdv=r-fiche`);
await attendQue(`!!document.querySelector('.trc-rdv3__barre')`, 8000);
dit('C1 le gerant encaisse : « Encaisser 25 000 F » dans la fiche', (await evalue(`[...document.querySelectorAll('.trc-rdv3__boutons button')].map((b) => b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim())`) ?? []).includes('Encaisser 25 000 F'));

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLes entrees de la vente tiennent : le Calendrier, le TPE de poche, la capture, la fiche du rendez-vous.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
