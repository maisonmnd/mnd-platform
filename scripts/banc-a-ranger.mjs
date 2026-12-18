/* LE BANC DE « À RANGER CE SOIR » — `node scripts/banc-a-ranger.mjs [dossier des captures] [--prouve]`.

   Portes du paiement, vague D, 17 décembre 2026. Le harnais `verifie-a-ranger`
   éprouve la règle et le SQL ; ce banc construit le VRAI Trône (serveur
   Supabase injoignable, sauf la fonction a-ranger, que le banc joue), l'ouvre
   à 390 px dans un Chrome à lui (port 0 + DevToolsActivePort), et regarde la
   carte comme une main :
     - la carte se tient dans La journée, sans déborder à 390 px ;
     - le serveur dit « équipe » : une part de sa cliente porte « Poser sur
       <pièce> », un trop-perçu se dit « Pour la direction » sans geste de
       pose, l'excédent MTN sans « Dire ce qu'il devient » ;
     - « Poser » envoie au serveur `poser`/`ranger` avec la transaction, la
       clé et la pièce, puis la liste relue ne la montre plus ;
     - le serveur dit « direction » : le trop-perçu prend « Ranger ici »,
       « Rendu à la cliente » et « En avoir » ; l'excédent MTN « Rendu à la
       cliente », « En avoir », « Noter seulement » ; « En avoir » envoie
       `trancher`/`excedent` avec `devient: avoir` (contre-relecture, M5) ;
     - une collecte « à rapprocher » dont la vente a posé la part sur une
       pièce du poste se dit « posée sur la pièce …, à marquer » ; la
       direction la marque d'un toucher (collecte-mtn `rapprochee`, la pièce
       en indice), et la liste relue ne la montre plus (contre-relecture, G1) ;
     - un MTN noté sans référence se montre « À pointer », et « Au relevé »
       ouvre le relevé des Encaissements ;
     - (vague C, contre-relecture, M2) la direction seule voit « Références
       en suspens » : la carte cadeau et l'échéance, leur maison, leur âge,
       qui ; la carte réservée il y a deux heures dit « peut-être écrite sur
       un poste pas encore relié » sans « Libérer » ; l'échéance prend
       « Libérer », qui envoie la référence au serveur, et la liste relue ne
       la montre plus ; tout se tient à 390 px.
   Données inventées.
   `BANC_CONSTRUIT=<dossier>` réutilise un Trône déjà construit par ce banc.
   `--prouve` rejoue le banc quatre fois avec une panne (le MTN noté avec sa
   référence ; le serveur qui dit « direction » à l'équipe ; la part MTN
   absente de la pièce du poste ; la carte libérable avant six heures) : il
   doit crier. */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const racine = path.resolve(import.meta.dirname, '..');
const prouve = process.argv.includes('--prouve');
const captures = process.argv.slice(2).find((a) => !a.startsWith('--')) || '';
if (captures) mkdirSync(captures, { recursive: true });
const dejaConstruit = process.env.BANC_CONSTRUIT || '';
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-a-ranger-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste : esbuild ne peut pas effacer son fichier temporaire. */
  const prechargement = path.join(tmpdir(), `banc-a-ranger-sans-fichier-${process.pid}.mjs`);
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
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
const INSTANT = Date.UTC(2026, 11, 17, 17, 0, 0);
const AUJ = '2026-12-17';
const UID = 'u-banc-ranger';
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
const M = 'maison';
const piece = (id, numero, client, total, payes = []) => ({
  id, branchId: M, kind: 'facture', number: numero, clientId: client, date: AUJ, status: 'envoyée', globalDiscountPct: 0,
  lines: [{ id: `l-${id}`, label: 'Rituel du banc', qty: 1, unitXof: total, discountPct: 0 }], payments: payes,
});
const donnees = (panne) => ({
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_clients': [
    { id: 'cl-1', branchId: M, name: 'Cliente du banc', phone: '', city: '', persona: '', since: '2025-01-10', segments: [] },
    { id: 'cl-2', branchId: M, name: 'Autre du banc', phone: '', city: '', persona: '', since: '2025-01-10', segments: [] },
  ],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [],
  'trone::mnd_invoices': [
    piece('f-banc-1', 'MND-B-1', 'cl-1', 12000, [{ id: 'v-cash', amountXof: 5000, method: 'Espèces', cashbox: 'Caisse du banc', date: AUJ, time: '10:00' }]),
    piece('f-banc-2', 'MND-B-2', 'cl-1', 2000),
    piece('f-banc-3', 'MND-B-3', 'cl-2', 9000),
    { ...piece('f-banc-momo', 'MND-B-4', 'cl-2', 6000, [{ id: 'v-momo', amountXof: 6000, method: 'MTN MoMo', cashbox: 'MTN MoMo', date: AUJ, time: '11:00',
      trace: { momo: panne === 'reference' ? { lue: 'tapee', ref: '1234567890', aPointer: false } : { lue: 'tapee', mot: 'pas de reference', aPointer: true } } }]), status: 'payée' },
    /* G1 : la vente a posé la part MTN (`mtn-<référence>`) ; le serveur ne l'a pas encore lue rapprochée. */
    { ...piece('f-banc-5', 'MND-B-5', 'cl-2', 3000, panne === 'posee' ? [] : [{ id: `mtn-${REF_POSEE}`, amountXof: 3000, method: 'MTN MoMo', cashbox: 'MTN Collection', date: AUJ, time: '14:00' }]), status: 'payée' },
  ],
});
const REF_EXCEDENT = 'aaaaaaaa-1111-4111-8111-111111111111';
const REF_POSEE = 'bbbbbbbb-2222-4222-8222-222222222222';
const LISTE = () => ({
  ok: true, version: '2026-12-17-a', luLe: new Date(INSTANT).toISOString(),
  registre: [
    { genre: 'part', registre: 'tx-banc-1', cle: 'piece_introuvable', xof: 2000, raison: 'piece_introuvable', le: `${AUJ}T09:00:05.000Z`, at: `${AUJ}T09:00:00.000Z`, montantXof: 2000, clientId: 'cl-1' },
    { genre: 'part', registre: 'tx-banc-2', cle: 'trop_percu', xof: 500, raison: 'trop_percu', le: `${AUJ}T12:00:05.000Z`, at: `${AUJ}T12:00:00.000Z`, montantXof: 9500, clientId: 'cl-1' },
  ],
  collectes: [
    { genre: 'mtn-excedent', reference: REF_EXCEDENT, xof: 160, jour: AUJ, le: `${AUJ}T13:00:00.000Z`, pieceId: 'f-banc-3' },
    { genre: 'mtn-a-rapprocher', reference: REF_POSEE, xof: 3000, raison: 'rien_pose', jour: AUJ, le: `${AUJ}T14:00:00.000Z` },
  ],
});
/* LES RÉFÉRENCES EN SUSPENS (vague C, M2) : une carte cadeau réservée il y a
   deux heures (libérable dans quatre), une échéance réservée il y a quarante
   minutes (libérable tout de suite). */
const iso = (ms) => new Date(ms).toISOString();
const EN_SUSPENS = (panne) => [
  { fournisseur: 'kkiapay', ref_normalisee: 'TXBANCCARTE1', versement_id: 'cre-cc-banc', porteur: 'carte', porteur_id: 'cre-cc-banc', branch_id: M, lue: 'recu',
    cree_le: iso(INSTANT - 2 * 3_600_000), qui: 'Équipière du banc', liberable_des: iso(panne === 'six-heures' ? INSTANT - 60_000 : INSTANT + 4 * 3_600_000) },
  { fournisseur: 'mtn', ref_normalisee: '1234500001', versement_id: 'ab-banc-1', porteur: 'contrat', porteur_id: 'sub-banc', branch_id: M, lue: 'tapee',
    cree_le: iso(INSTANT - 40 * 60_000), qui: 'Direction du banc', liberable_des: iso(INSTANT - 40 * 60_000) },
];

async function lanceLeBanc(panne) {
  const serveur = createServer((req, res) => {
    let f = path.join(construit, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(path.resolve(construit)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  const origine = `http://127.0.0.1:${serveur.address().port}`;
  const profil = mkdtempSync(path.join(tmpdir(), 'banc-a-ranger-profil-'));
  const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
    `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  /* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL (port 0 + DevToolsActivePort). */
  let cible; let dbg = 0;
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
  const ENTETES = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' }, { name: 'Content-Type', value: 'application/json' }];
  const rend = (requestId, code, corps) => cdp('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: ENTETES, body: Buffer.from(JSON.stringify(corps)).toString('base64') });

  /* LE SERVEUR DU BANC : le rôle qu'il dit, ce qu'il a reçu, ce qui est rangé. */
  const etat = { role: 'equipe', recus: [], ranges: new Set(), mtn: [], tranchees: new Set(), liberees: new Set(), liberer: [] };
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
    if (/\/functions\/v1\/a-ranger/.test(request.url)) {
      let corps = {}; try { corps = JSON.parse(request.postData ?? '{}'); } catch { /* vide */ }
      etat.recus.push(corps);
      if (corps.action === 'liste') {
        const l = LISTE();
        const role = panne === 'role' ? 'direction' : etat.role;
        void rend(requestId, 200, { ...l, role, registre: l.registre.filter((x) => !etat.ranges.has(`${x.registre}:${x.cle}`)), collectes: l.collectes.filter((c) => !etat.tranchees.has(c.reference)) });
        return;
      }
      if (corps.geste === 'ranger') { etat.ranges.add(`${corps.registre}:${corps.cle}`); void rend(requestId, 200, { ok: true, pieceId: corps.pieceId, versementXof: 2000, resteXof: 0, resteAuRegistreXof: 0 }); return; }
      if (corps.geste === 'excedent') { etat.tranchees.add(corps.reference); void rend(requestId, 200, { ok: true, geste: corps.devient, xof: 160, jour: AUJ }); return; }
      void rend(requestId, 200, { ok: true });
      return;
    }
    /* LES RÉFÉRENCES EN SUSPENS ET LEUR LIBÉRATION (vague C, M2). */
    if (/\/rest\/v1\/rpc\/references_d_un_credit_en_suspens/.test(request.url)) {
      void rend(requestId, 200, EN_SUSPENS(panne).filter((r) => !etat.liberees.has(r.versement_id)));
      return;
    }
    if (/\/rest\/v1\/rpc\/libere_la_reference_d_un_credit/.test(request.url)) {
      let corps = {}; try { corps = JSON.parse(request.postData ?? '{}'); } catch { /* vide */ }
      etat.liberer.push(corps);
      etat.liberees.add(corps.p_versement_id);
      void rend(requestId, 200, { ok: true, ref: '1234500001' });
      return;
    }
    /* LA COLLECTE MTN DU BANC : seule l'action `rapprochee` répond (G1) ; le reste, injoignable comme avant. */
    if (/\/functions\/v1\/collecte-mtn/.test(request.url)) {
      let corps = {}; try { corps = JSON.parse(request.postData ?? '{}'); } catch { /* vide */ }
      if (corps.action !== 'rapprochee') { void cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' }); return; }
      etat.mtn.push(corps);
      etat.tranchees.add(corps.reference);
      void rend(requestId, 200, { ok: true, deja: false, rapprochee: { par: 'Direction du banc', le: new Date(INSTANT).toISOString(), pieceId: corps.pieceId, poseXof: 3000, merciXof: 0, ecartXof: 0 } });
      return;
    }
    void cdp('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
  });
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Porto-Novo' });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const Vraie = Date; const fige = ${INSTANT};
    class Figee extends Vraie { constructor(...a) { if (a.length === 0) super(fige); else super(...a); } static now() { return fige; } }
    globalThis.Date = Figee;
  })();` });
  await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' }, { urlPattern: '*/functions/v1/a-ranger*' }, { urlPattern: '*/functions/v1/collecte-mtn*' }, { urlPattern: '*/rest/v1/rpc/references_d_un_credit_en_suspens*' }, { urlPattern: '*/rest/v1/rpc/libere_la_reference_d_un_credit*' }] });

  let ko = 0;
  const ascii = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const dit = (nom, ok, detail) => { if (!ok) ko++; if (!panne) console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`)); };
  const photo = async (nom) => {
    if (!captures || panne) return;
    await evalue(`document.querySelector('[data-lj="a-ranger"]')?.scrollIntoView({ block: 'start' })`);
    await attend(600);
    const img = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64'));
  };
  const lignes = () => evalue(`[...document.querySelectorAll('[data-lj="a-ranger"] [data-a-ranger-ligne]')].map((l) => ({ genre: l.getAttribute('data-a-ranger-ligne'), raison: l.getAttribute('data-raison'), texte: l.innerText.replace(/\\s+/g, ' '), gestes: [...l.querySelectorAll('button')].map((b) => b.textContent.trim()), champ: !!l.querySelector('input') }))`);
  const ouvre = async () => {
    /* Une navigation vers le même document ne recharge rien : on recharge, la carte relit le serveur. */
    await cdp('Page.navigate', { url: `${origine}/index.html#/la-journee` });
    await attend(1500);
    await cdp('Page.reload', { ignoreCache: false });
    await attend(6000);
    /* Un poste chargé (une preuve qui tourne à côté) rend la carte plus tard :
       on attend qu'elle ait parlé, 15 s de plus au plus. */
    for (let i = 0; i < 30; i++) {
      const parle = await evalue(`(() => { const c = document.querySelector('[data-lj="a-ranger"]'); return !!c && (!!c.querySelector('[data-a-ranger-ligne]') || /Rien à ranger/.test(c.textContent || '')); })()`);
      if (parle) break;
      await attend(500);
    }
  };

  try {
    await cdp('Page.navigate', { url: `${origine}/index.html` });
    await attend(3000);
    await evalue(`(() => {
      localStorage.setItem('mnd_reset_v5', '1');
      for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
      for (const [k, v] of Object.entries(${JSON.stringify(donnees(panne))})) localStorage.setItem(k, JSON.stringify(v));
      return true;
    })()`);
    await ouvre();
    const l1 = await lignes() ?? [];
    await photo('a-ranger-equipe');
    dit('la carte se tient dans La journee, cinq lignes (deux parts, un excedent MTN, une collecte a rapprocher, un MTN a pointer)', l1.length === 5, JSON.stringify(l1.map((x) => x.genre)));
    dit('rien ne deborde a 390 px', await evalue(`document.documentElement.scrollWidth <= 391 && (() => { const c = document.querySelector('[data-lj="a-ranger"]'); return !!c && c.scrollWidth <= c.clientWidth + 1; })()`),
      await evalue('document.documentElement.scrollWidth'));
    dit('equipe : pas de « References en suspens » (la direction seule)', await evalue(`!document.querySelector('[data-a-ranger="references-en-suspens"]')`));
    const p1 = l1.find((x) => x.raison === 'piece_introuvable');
    dit('equipe : la part de sa cliente propose ses pieces, le reste le plus proche d abord', !!p1 && p1.gestes[0]?.startsWith('Poser sur MND-B-2') && p1.gestes.some((g) => g.startsWith('Poser sur MND-B-1')) && !p1.gestes.some((g) => g.includes('MND-B-3')), JSON.stringify(p1?.gestes));
    const p2 = l1.find((x) => x.raison === 'trop_percu');
    dit('equipe : le trop-percu est pour la direction, sans pose ni numero', !!p2 && /Pour la direction/.test(p2.texte) && !p2.gestes.some((g) => g.startsWith('Poser')) && !p2.champ, JSON.stringify(p2));
    const mtn = l1.find((x) => x.genre === 'mtn-excedent');
    dit('equipe : l excedent MTN se dit, sans geste', !!mtn && /trop-per/.test(mtn.texte) && mtn.gestes.length === 0, JSON.stringify(mtn));
    const posee = l1.find((x) => x.genre === 'mtn-a-rapprocher');
    dit('equipe : la collecte posee par la vente se dit « posee sur la piece MND-B-5, a marquer », sans geste (la direction marque)', !!posee && /posée sur la pièce MND-B-5, à marquer/.test(posee.texte) && /À marquer/.test(posee.texte) && posee.gestes.length === 0, JSON.stringify(posee));
    const pointer = l1.find((x) => x.genre === 'mtn-a-pointer');
    dit('le MTN note sans reference se montre a pointer, avec « Au releve »', !!pointer && pointer.gestes.includes('Au relevé'), JSON.stringify(pointer));
    dit('« Poser sur MND-B-2 » se touche', await evalue(`(() => { const b = [...document.querySelectorAll('[data-lj="a-ranger"] [data-raison="piece_introuvable"] button')].find((x) => x.textContent.trim().startsWith('Poser sur MND-B-2')); if (b) b.click(); return !!b; })()`));
    await attend(2500);
    const geste = etat.recus.find((r) => r.geste === 'ranger');
    dit('... le serveur recoit poser, ranger, la transaction, la cle et la piece', !!geste && geste.action === 'poser' && geste.registre === 'tx-banc-1' && geste.cle === 'piece_introuvable' && geste.pieceId === 'f-banc-2', JSON.stringify(geste));
    dit('... et la liste relue ne la montre plus', !((await lignes()) ?? []).some((x) => x.raison === 'piece_introuvable'));

    etat.role = 'direction';
    await ouvre();
    const l2 = await lignes() ?? [];
    await photo('a-ranger-direction');
    const d2 = l2.find((x) => x.raison === 'trop_percu');
    dit('direction : le trop-percu prend « Ranger ici », son numero de piece, « Rendu a la cliente » et « En avoir »', !!d2 && d2.champ && ['Ranger ici', 'Rendu à la cliente', 'En avoir'].every((g) => d2.gestes.includes(g)), JSON.stringify(d2));
    const m2 = l2.find((x) => x.genre === 'mtn-excedent');
    dit('direction : l excedent MTN prend « Rendu a la cliente », « En avoir », « Noter seulement »', !!m2 && ['Rendu à la cliente', 'En avoir', 'Noter seulement'].every((g) => m2.gestes.includes(g)), JSON.stringify(m2?.gestes));
    const dehors = await evalue(`(() => { const c = document.querySelector('[data-lj="a-ranger"]').getBoundingClientRect();
      return [...document.querySelectorAll('[data-lj="a-ranger"] button, [data-lj="a-ranger"] select, [data-lj="a-ranger"] input')]
        .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.right > c.right + 1 || r.left < c.left - 1); })
        .map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30)); })()`) ?? ['?'];
    dit('direction : chaque geste (boutons, caisse d ou rendre, numero) se tient dans la carte a 390 px', dehors.length === 0, JSON.stringify(dehors));

    /* LES RÉFÉRENCES EN SUSPENS (vague C, M2). */
    for (let i = 0; i < 20; i++) {
      if (await evalue(`!!document.querySelector('[data-a-ranger="references-en-suspens"] [data-a-ranger-ligne]')`)) break;
      await attend(250);
    }
    const suspens = () => evalue(`[...document.querySelectorAll('[data-a-ranger="references-en-suspens"] [data-a-ranger-ligne="reference-en-suspens"]')].map((l) => ({ porteur: l.getAttribute('data-porteur'), texte: l.innerText.replace(/\\s+/g, ' '), gestes: [...l.querySelectorAll('button')].map((b) => b.textContent.trim()) }))`);
    const s1 = await suspens() ?? [];
    dit('direction : « References en suspens », deux lignes, dans la carte', s1.length === 2 && /Références en suspens/.test(await evalue(`document.querySelector('[data-lj="a-ranger"] [data-a-ranger="references-en-suspens"]')?.textContent ?? ''`) ?? '')
      && /2 · la direction seule/.test(await evalue(`document.querySelector('[data-a-ranger="references-en-suspens"] .lj-bloc__tete')?.textContent ?? ''`) ?? ''), JSON.stringify(s1));
    const sc = s1.find((x) => x.porteur === 'carte');
    dit('... la carte cadeau : KkiaPay, sa maison, son age, qui ; « peut-etre ecrite », libérable a 22:00, sans « Liberer »', !!sc
      && /Carte cadeau · KkiaPay réf\. TXBANCCARTE1/.test(sc.texte) && /Maison du banc · depuis 2 h 00 · par Équipière du banc/.test(sc.texte)
      && /Peut-être écrite sur un poste pas encore relié : libérable à 22:00/.test(sc.texte) && sc.gestes.length === 0, JSON.stringify(sc));
    const se = s1.find((x) => x.porteur === 'contrat');
    dit('... l echeance : MTN, son age, qui, et « Liberer » tout de suite', !!se
      && /Échéance de formule · MTN réf\. 1234500001/.test(se.texte) && /depuis 40 min · par Direction du banc/.test(se.texte)
      && !/Peut-être écrite/.test(se.texte) && se.gestes.length === 1 && se.gestes[0] === 'Libérer', JSON.stringify(se));
    dit('... rien ne deborde a 390 px, « Liberer » compris', await evalue(`document.documentElement.scrollWidth <= 391 && (() => { const c = document.querySelector('[data-lj="a-ranger"]').getBoundingClientRect(); return [...document.querySelectorAll('[data-a-ranger="references-en-suspens"] *')].every((n) => { const r = n.getBoundingClientRect(); return r.width === 0 || (r.right <= c.right + 1 && r.left >= c.left - 1); }); })()`),
      await evalue('document.documentElement.scrollWidth'));
    await photo('a-ranger-references-en-suspens');
    dit('« Liberer » se touche', await evalue(`(() => { const b = document.querySelector('[data-a-ranger="references-en-suspens"] [data-geste="liberer"]'); if (b) b.click(); return !!b; })()`));
    await attend(2000);
    const lib = etat.liberer[0];
    dit('... le serveur recoit le fournisseur et le versement de l echeance', !!lib && lib.p_fournisseur === 'mtn' && lib.p_versement_id === 'ab-banc-1' && etat.liberer.length === 1, JSON.stringify(etat.liberer));
    const s2 = await suspens() ?? [];
    dit('... et la liste relue ne garde que la carte', s2.length === 1 && s2[0].porteur === 'carte', JSON.stringify(s2));
    const p3 = l2.find((x) => x.genre === 'mtn-a-rapprocher');
    dit('direction : la collecte posee prend « Marquer rapprochee »', !!p3 && p3.gestes.includes('Marquer rapprochée'), JSON.stringify(p3));
    dit('« Marquer rapprochee » se touche', await evalue(`(() => { const b = document.querySelector('[data-lj="a-ranger"] [data-geste="marquer"]'); if (b) b.click(); return !!b; })()`));
    await attend(2500);
    const marque = etat.mtn[0];
    dit('... collecte-mtn recoit `rapprochee`, la reference et la piece en indice', !!marque && marque.reference === REF_POSEE && marque.pieceId === 'f-banc-5', JSON.stringify(marque));
    dit('... et la liste relue ne la montre plus', !((await lignes()) ?? []).some((x) => x.genre === 'mtn-a-rapprocher'));
    dit('« En avoir » de l excedent se touche, et la question s ouvre', await evalue(`(() => { const b = document.querySelector('[data-lj="a-ranger"] [data-geste="excedent-avoir"]'); if (b) b.click(); return !!b; })()`));
    await attend(800);
    dit('... « Mettre en avoir » se touche', await evalue(`(() => { const b = [...document.querySelectorAll('.mnd-dem__b--fait')].find((x) => x.textContent.trim() === 'Mettre en avoir'); if (b) b.click(); return !!b; })()`));
    await attend(2500);
    const avoir = etat.recus.find((r) => r.geste === 'excedent');
    dit('... a-ranger recoit trancher, excedent, devient avoir, la reference', !!avoir && avoir.action === 'trancher' && avoir.devient === 'avoir' && avoir.reference === REF_EXCEDENT, JSON.stringify(avoir));
    dit('... et l excedent ne revient pas', !((await lignes()) ?? []).some((x) => x.genre === 'mtn-excedent'));

    dit('« Au releve » se touche', await evalue(`(() => { const b = [...document.querySelectorAll('[data-a-ranger-ligne="mtn-a-pointer"] button')].find((x) => x.textContent.trim() === 'Au relevé'); if (b) b.click(); return !!b; })()`));
    await attend(2500);
    dit('... et ouvre le releve des Encaissements', /#\/encaissements\?releve=1/.test(await evalue('location.hash') ?? '') && /Pointer le relevé MoMo/.test(await evalue('document.body.textContent') ?? ''), await evalue('location.hash'));
    dit('aucune erreur dans la page', erreurs.length === 0, erreurs.join(' | ') || 'aucune');
  } finally {
    ws.close(); chrome.kill(); serveur.close();
    await attend(500);
    try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore le profil */ }
  }
  return ko;
}

let code = 0;
if (!prouve) {
  const ko = await lanceLeBanc(null);
  console.log(ko ? `\n${ko} echec(s).` : '\nA ranger ce soir : la carte tient a 390 px, l equipe pose, la direction tranche, marque, met en avoir et libere une reference en suspens.');
  code = ko ? 1 : 0;
} else {
  if (await lanceLeBanc(null)) { console.log('Le banc est rouge sans panne : rien a prouver.'); code = 1; }
  for (const p of ['reference', 'role', 'posee', 'six-heures']) {
    const ko = await lanceLeBanc(p);
    console.log(`${ko ? 'VUE    ' : 'MUETTE '} panne ${p} (${ko} echec(s))`);
    if (!ko) code = 1;
  }
}
if (!dejaConstruit) rmSync(construit, { recursive: true, force: true });
process.exit(code);
