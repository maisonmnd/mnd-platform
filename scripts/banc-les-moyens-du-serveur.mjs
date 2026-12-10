/* LE BANC DES MOYENS DU SERVEUR DANS LA VENTE — `node scripts/banc-les-moyens-du-serveur.mjs [dossier des captures]`.

   9 décembre 2026, les Portes du paiement, V2 (écrans C et G de la maquette
   RL9nsdpE…). `verifie-les-moyens-du-serveur-dans-la-vente` éprouve la règle ;
   ce banc construit le VRAI Trône (serveur Supabase injoignable), l'ouvre dans
   un vrai Chrome avec une session gardée et une journée inventée, un FAUX
   SERVEUR `collecte-mtn` qui répond comme la fonction (la demande part, puis
   « reçu », et il pose l'argent sur la pièce comme la porte le ferait), et
   joue trois parcours :
     1. Payer par MTN depuis la vente d'un rendez-vous : la tuile Mobile money,
        l'option « Payer par MTN », la phrase des frais en francs, le bouton
        « Encaisser 25 400 F » (M06), puis « + 1 000 F de pourboire » (contre-
        relecture, constat 9) ; la pièce émise « envoyée » et verrouille le
        ticket, au clavier aussi (fieldset, constat 7) ; la demande en vol
        retient « Rouvrir » ; l'argent arrive PAR MTN et solde la pièce, la
        vente se ferme seule sur « Encaissé », une seule pièce, le pourboire
        partagé une fois ;
     2. « Envoyer le lien Régler » : la pièce émise, le jeton posé (« préparé »,
        jamais « envoyé » : la main envoie depuis la conversation, constat 5),
        la conversation ouverte avec le message signé de la devise ; la vente
        reste à régler ; rouverte, elle reprend la pièce et dit le lien préparé ;
     3. le ticket qui n'égale pas le rituel (la Gamme) grise MTN avec sa raison
        et retient le lien ; sans rendez-vous, les moyens du serveur sont
        masqués.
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
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-serveur-'));
if (!dejaConstruit || !existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trone (serveur injoignable)...');
  /* Le défaut de ce poste (voir banc-des-fiches-de-procedure) : esbuild ne
     peut pas effacer son fichier temporaire ; on le fait passer par son canal. */
  const prechargement = path.join(tmpdir(), `banc-serveur-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-serveur-chrome-'));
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
let id = 0; const enCours = new Map(); const erreurs = []; const avertissements = []; const journal = [];
const DEPART = Date.now();
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

/* ── L'HORLOGE FIGÉE ET LA SESSION ── */
const INSTANT = Date.UTC(2026, 11, 2, 10, 0, 0);
const UID = 'u-banc-serveur';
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

/* ══ LE FAUX SERVEUR `collecte-mtn` ══
   Il répond comme la fonction : la demande du Trône part (« attente »), et à
   la seconde relecture, « reçu ». Comme la porte (L07), c'est LUI qui pose
   l'argent sur la pièce : le montant sans les frais, caisse « MTN Collection »,
   le pourboire sur la pièce, la pièce payée. Le Trône n'écrit rien. */
const REFERENCE = 'MTN-BANC-0001';
const faux = { demandes: 0, statuts: 0, pourboireXof: 0, montantXof: 0, rdvId: '' };
const poseLArgentSurLaPiece = () => evalue(`(() => {
  const pieces = JSON.parse(localStorage.getItem('trone::mnd_invoices') || '[]');
  const i = pieces.findIndex((p) => p.apptId === ${JSON.stringify(faux.rdvId)});
  if (i < 0) return 'aucune piece';
  const p = pieces[i];
  const reste = ${faux.montantXof} - ${faux.pourboireXof};
  const neuve = { ...p, status: 'payée', payment: 'MTN Collection', cashbox: 'MTN Collection',
    payments: [...(p.payments ?? []), { id: 'mtn-${REFERENCE}', date: '2026-12-02', time: '11:02', amountXof: reste, method: 'MTN Collection', cashbox: 'MTN Collection', note: 'Payer par MTN · ${REFERENCE}' }],
    ...(${faux.pourboireXof} > 0 ? { tipXof: ${faux.pourboireXof} } : {}) };
  pieces[i] = neuve;
  const v = JSON.stringify(pieces);
  localStorage.setItem('trone::mnd_invoices', v);
  window.dispatchEvent(new StorageEvent('storage', { key: 'trone::mnd_invoices', newValue: v }));
  return p.id;
})()`);
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && enCours.has(m.id)) { enCours.get(m.id)(m); enCours.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled') {
    const t = (m.params.args ?? []).map((a) => String(a?.value ?? a?.description ?? '')).join(' ');
    journal.push(`${Date.now() - DEPART}ms [${m.params.type}] ${t.slice(0, 200)}`);
    if (/mnd-sync|mnd-store/.test(t) && !/CHANNEL_ERROR|nouvel essai/.test(t)) avertissements.push(`${Date.now() - DEPART}ms ${t.slice(0, 140)}`);
  }
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  if (request.method === 'OPTIONS') { void rend(requestId, 200, {}); return; }
  if (/\/auth\/v1\/token/.test(request.url)) { avertissements.push(`${Date.now() - DEPART}ms jeton renouvele`); void rend(requestId, 200, { ...session()[CLE], access_token: 'faux-renouvele', refresh_token: 'faux-renouvele', expires_at: Math.floor(INSTANT / 1000) + 3600 }); return; }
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
  if (/\/functions\/v1\/collecte-mtn/.test(request.url)) {
    faux.appels = (faux.appels ?? 0) + 1;
    if (request.method === 'GET') { void rend(requestId, 200, { pret: true, ouverte: true, version: 'banc' }); return; }
    let corps = {};
    try { corps = JSON.parse(request.postData || '{}'); } catch { corps = {}; }
    if (corps.action === 'demander-trone') {
      faux.demandes++;
      faux.rdvId = String(corps.rdvId ?? '');
      faux.pourboireXof = Math.max(0, Math.round(Number(corps.pourboireXof) || 0));
      /* Le serveur demande le reste de la pièce plus le pourboire, frais ajoutés : ici 25 000 + 1 000 + 1,6 %. */
      faux.montantXof = 25000 + faux.pourboireXof;
      void rend(requestId, 200, { reference: REFERENCE, etat: 'attente', montantXof: faux.montantXof + Math.ceil((faux.montantXof * 1.6) / 100 - 1e-9) });
      return;
    }
    if (corps.action === 'statut') {
      faux.statuts++;
      if (faux.statuts < 2) { void rend(requestId, 200, { reference: REFERENCE, etat: 'attente', montantXof: faux.montantXof }); return; }
      void poseLArgentSurLaPiece().then(() => rend(requestId, 200, { reference: REFERENCE, etat: 'recu', montantXof: faux.montantXof }));
      return;
    }
    void rend(requestId, 200, {});
    return;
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
await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/auth/v1/token*' }, { urlPattern: '*/auth/v1/user*' }, { urlPattern: '*/rest/v1/staff*' }, { urlPattern: '*/rest/v1/documents*key=eq.mnd_staff_access*' }, { urlPattern: '*/functions/v1/collecte-mtn*' }] });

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
const CL = (cid, nom, phone) => ({ id: cid, branchId: M, name: nom, phone, city: '', persona: '', since: '2025-01-10', segments: [] });
const RDV = (rid, cid, heure, statut, sids, prix, x = {}) => ({ id: rid, branchId: M, clientId: cid, serviceIds: sids, date: AUJ, time: heure, status: statut, master: 'Expert', priceXof: prix, ...x });
const DONNEES = {
  'trone::mnd_branches': [{ id: M, name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': M,
  'trone::mnd_staff': [{ id: 'st-a', branchId: M, name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_clients': [CL('cl-a', 'Aline du banc', '01 97 00 00 12'), CL('cl-b', 'Berthe du banc', '01 97 00 00 13'), CL('cl-c', 'Carole du banc', '01 97 00 00 14'), CL('cl-x', 'Xenia du banc', '01 97 00 00 15')],
  'trone::mnd_catalog_services': [SV('sv-rit', 'Rituel du banc', 25000, 90), SV('sv-soin', 'Soin du banc', 10000, 30)],
  'trone::mnd_catalog_products': [{ id: 'pr-brume', categoryId: 'home-rituals', name: 'Brume du banc', priceXof: 6000, stock: 5, order: 1 }],
  'trone::mnd_payment_methods': ['Espèces', 'MTN MoMo'],
  'trone::mnd_cashboxes': [{ id: 'cb-banc', branchId: M, name: 'Caisse du banc', sub: 'Tiroir du comptoir', glyph: '◈', openingXof: 0 }],
  'trone::mnd_appointments': [
    /* 1. Payer par MTN : un rendez-vous confirmé, au fauteuil, sans pièce. */
    RDV('r1', 'cl-a', '09:00', 'confirmé', ['sv-rit'], 25000),
    /* 2. Le lien Régler : honoré, sans pièce. */
    RDV('r2', 'cl-b', '10:00', 'honoré', ['sv-rit', 'sv-soin'], 35000),
    /* 3. La Gamme au ticket : le serveur se grise. */
    RDV('r3', 'cl-c', '10:30', 'honoré', ['sv-rit'], 25000, { gamme: [{ id: 'pr-brume', qty: 1, prixXof: 6000 }] }),
  ],
  'trone::mnd_invoices': [],
  'trone::mnd_tips_v2': [],
  /* LES CORRECTIONS PONCTUELLES DU SHELL, DÉJÀ CONSOMMÉES (comme en production
     depuis juillet 2026) : sans ce drapeau, une Maison neuve retire la première
     facture d'un rendez-vous pas encore honoré dès qu'une facture existe
     (`fix_future_rdv_invoices_2026_07`), et la pièce émise pour MTN sautait. */
  'trone::mnd_house_settings': { fix_future_rdv_invoices_2026_07: true, bills_refreeze_2026_07: true },
};
const seme = () => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(session())})) localStorage.setItem(k, JSON.stringify(v));
  for (const [k, v] of Object.entries(${JSON.stringify(DONNEES)})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(2200); };
const tape = (sel, valeur) => evalue(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(valeur))}); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const cliqueSel = async (sel) => { const ok = await evalue(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b || b.disabled) return false; b.click(); return true; })()`); await attend(500); return ok; };
const clique = async (libelle, sel = 'button') => { const ok = await evalue(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(libelle)} && !x.disabled); if (b) b.click(); return !!b; })()`); await attend(500); return ok; };
const lu = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(`trone::${cle}`)}) || 'null')`);
const attendQue = async (expr, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const textes = async (sel) => (await evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent)`) ?? []).map(plat);
const texte = async (sel) => plat((await textes(sel))[0] ?? '');
const touche = async (tuile) => { const ok = await cliqueSel(`.trv-paiement__tuiles .trv-pay[data-tuile="${tuile}"]`); await attend(300); return ok; };
const option = (o) => evalue(`(() => { const b = document.querySelector('.trv-paiement__option[data-option="${o}"]'); return b ? { la: true, grise: b.disabled, texte: b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim() } : { la: false }; })()`);
const piecesDe = async (rdv) => ((await lu('mnd_invoices')) ?? []).filter((i) => i.apptId === rdv);
const rdvDe = async (rid) => ((await lu('mnd_appointments')) ?? []).find((a) => a.id === rid);
const sortDeEncaisse = async () => {
  await clique('Revenir à la caisse', '.trv-reussite__boutons button');
  await clique('Terminer sans rendez-vous', '.trv-prochain__lien');
  await attend(700);
};

await cdp('Page.navigate', { url: `${origine}/` });
await attend(2500);
await seme();
await evalue('location.reload()');
await attend(9000);
await ouvre('#/caisse');
await attend(1500);

/* ── 1. PAYER PAR MTN DEPUIS LA VENTE ── */
await ouvre('#/caisse?rdv=r1');
await attendQue(`document.querySelectorAll('.trv-line').length > 0`);
dit('la vente du rendez-vous : sa prestation au ticket, 25 000 F', (await textes('.trv-line')).length === 1 && /25 000 F/.test(await texte('.trv-stk-fichetete__n')), JSON.stringify(await textes('.trv-stk-fichetete__n')));
dit('la tuile Mobile money s ouvre', await touche('mobile'));
const oMtn = await option('mtn');
const oNote = await option('momopay');
const oKkia = await option('kkiapay');
dit('sous Mobile money : Payer par MTN (libre, se confirme seul), Elle l a deja envoye, KkiaPay (M02)', oMtn.la && !oMtn.grise && oNote.la && oKkia.la && /se confirme seul/.test(oMtn.texte), JSON.stringify([oMtn, oNote, oKkia]));
dit('rien d office : le Trone attend le toucher', !(await evalue(`!!document.querySelector('.trv-paiement__option.is-active')`)));
dit('on touche Payer par MTN', await cliqueSel('.trv-paiement__option[data-option="mtn"]'));
await attendQue(`!!document.querySelector('[data-caisse="moyens-du-serveur"][data-serveur="mtn"]')`);
const frais = await texte('[data-frais="maison"]');
const boutonMtn = () => texte('[data-caisse="moyens-du-serveur"] button');
dit('la phrase des frais en francs (M06) : + 400 F, la demande part a 25 400 F', /\+ 400 F/.test(frais) && /25 400 F/.test(frais), frais);
dit('le bouton du panneau dit « Encaisser 25 400 F », frais compris', /^Encaisser 25 400 F$/.test(await boutonMtn()), await boutonMtn());
dit('la caisse dite : MTN Collection, elle suit le moyen', /MTN Collection/.test(await texte('[data-caisse="caisse-dite"]')), await texte('[data-caisse="caisse-dite"]'));
dit('le pied du ticket : la demande part depuis « Le paiement », la vente se ferme seule', /se ferme seule/.test(await texte('[data-caisse="pied-du-serveur"]')), await texte('[data-caisse="pied-du-serveur"]'));
dit('le lien Regler s offre aussi, a 25 000 F', /Envoyer le lien Régler · 25 000 F/.test(await texte('[data-caisse="envoyer-le-lien-regler"]')), await texte('[data-caisse="envoyer-le-lien-regler"]'));
await photo('mtn-avant');
/* Le bouton dit ce que la Maison demande pour la PART, frais compris (la règle V1 de `fraisDuMoyen`), ET le pourboire à côté (contre-relecture V2, constat 9) : la demande les réunit. */
dit('un pourboire de 1 000 F : le bouton dit la part frais compris (25 416 F) + 1 000 F de pourboire', (await tape('#caisse-pourboire', '1000')) && (await attendQue(`/^Encaisser 25 416 F \\+ 1 000 F de pourboire$/.test((document.querySelector('[data-caisse="moyens-du-serveur"] button')?.textContent ?? '').replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim())`, 3000)), await boutonMtn());
const nbAvant = ((await lu('mnd_invoices')) ?? []).length;
dit('on touche « Encaisser 25 416 F + 1 000 F de pourboire »', await cliqueSel('[data-caisse="moyens-du-serveur"] button'));
/* La sonde : le nombre de pièces au stockage, toutes les 300 ms, pour voir quand (et si) il bouge. */
const sonde = [];
const depuis = journal.length;
for (let i = 0; i < 30; i++) {
  const n = ((await lu('mnd_invoices')) ?? []).length;
  const file = await evalue(`(localStorage.getItem('trone::file::invoices') || '').length`);
  const verrouLa = await evalue(`!!document.querySelector('[data-caisse="ticket-verrouille"][data-moyen="mtn"]')`);
  sonde.push(`${Date.now() - DEPART}ms:${n}/f${file}${verrouLa ? 'V' : ''}`);
  if (verrouLa && i > 6) break;
  await attend(300);
}
avertissements.push(`sonde ${sonde.join(' ')}`);
avertissements.push(`journal ${journal.slice(depuis).filter((l) => !/serveur injoignable/.test(l)).join(' | ')}`);
/* Où est la pièce ? Dans quelle clé du stockage, dans la vue de la vente (le sélecteur du rituel), dans la file. */
avertissements.push(`ou ${JSON.stringify(await evalue(`(() => {
  const numero = (document.querySelector('[data-caisse="ticket-verrouille"] p')?.textContent.match(/MND-\\d{4}-\\d{4}/) ?? [])[0] ?? '';
  const cles = Object.keys(localStorage).filter((k) => (localStorage.getItem(k) || '').includes(numero || '§§'));
  const option = [...document.querySelectorAll('select option')].map((o) => o.textContent).filter((t) => /reste|sur sa pi/.test(t));
  return { numero, cles, option, file: localStorage.getItem('trone::file::invoices'), main: Object.keys(localStorage).filter((k) => /main|onglet/.test(k)).map((k) => [k, localStorage.getItem(k)]), session: Object.keys(sessionStorage) };
})()`))}`);
dit('la piece s emet et le ticket se verrouille', await attendQue(`!!document.querySelector('[data-caisse="ticket-verrouille"][data-moyen="mtn"]')`, 12000));
await attend(600);
const piecesEmises = await piecesDe('r1');
const emise = piecesEmises[0];
const etatDuStockage = async () => JSON.stringify({
  cles: await evalue(`Object.keys(localStorage).filter((k) => /invoice|appoint|pause/.test(k))`),
  pieces: ((await lu('mnd_invoices')) ?? []).map((p) => [p.id, p.apptId, p.status]),
  pause: await evalue(`sessionStorage.getItem('mnd_onglet_en_pause') ?? sessionStorage.length`),
  avis: avertissements.slice(-8),
});
dit('une seule piece emise : envoyee, le rendez-vous nomme, la prestation, 25 000 F, aucun versement, personne ne l a payee', piecesEmises.length === 1 && emise?.status === 'envoyée' && emise?.apptId === 'r1'
  && emise?.lines?.length === 1 && emise?.lines[0].unitXof === 25000 && (emise?.payments ?? []).length === 0 && ((await lu('mnd_invoices')) ?? []).length === nbAvant + 1 && (await rdvDe('r1'))?.invoiceId === emise?.id,
  `${JSON.stringify(piecesEmises.map((p) => [p.id, p.status, p.apptId, p.lines?.length, p.payments]))} · ${await etatDuStockage()}`);
dit('les blocs du ticket s eteignent (Elle, Ce qu elle prend, Les remises, La Gamme, Le pourboire), le paiement reste', (await evalue(`document.querySelectorAll('.trv-vente__bloc.is-verrou').length`)) === 5
  && !(await evalue(`!!document.querySelector('#caisse-le-paiement.is-verrou')`)), String(await evalue(`document.querySelectorAll('.trv-vente__bloc.is-verrou').length`)));
await evalue(`document.querySelector('.trv-catall')?.click(); true`);
await attend(400);
await evalue(`[...document.querySelectorAll('.trv-catgroup__head')].forEach((h) => { if (!h.parentElement.querySelector('.trv-pick')) h.click(); }); true`);
await attend(300);
await evalue(`[...document.querySelectorAll('.trv-pick')].find((b) => /Soin du banc/.test(b.textContent))?.click(); true`);
await attend(400);
dit('le catalogue n ajoute plus rien au ticket verrouille', (await textes('.trv-line')).length === 1, JSON.stringify(await textes('.trv-line')));
/* Contre-relecture V2, constat 7 : le verrou tient au clavier, pas seulement à la souris (fieldset désactivé). */
dit('le verrou tient au clavier : la saisie du pourboire, la remise en francs et la recherche du catalogue sont desactivees (fieldset)', await evalue(`['#caisse-pourboire', '.trv-recherche'].every((s) => { const e = document.querySelector(s); return !e || e.matches(':disabled'); }) && [...document.querySelectorAll('.trv-vente__bloc.is-verrou input, .trv-vente__bloc.is-verrou button, .trv-vente__bloc.is-verrou select')].every((e) => e.matches(':disabled'))`),
  await evalue(`[...document.querySelectorAll('.trv-vente__bloc.is-verrou input, .trv-vente__bloc.is-verrou button, .trv-vente__bloc.is-verrou select')].filter((e) => !e.matches(':disabled')).map((e) => e.outerHTML.slice(0, 80)).join(' | ')`));
const rouvrir = await evalue(`(() => { const b = document.querySelector('[data-caisse="rouvrir-le-ticket"]'); return b ? b.disabled : null; })()`);
dit('la demande est en vol : « Rouvrir le ticket » attend, la raison se lit', rouvrir === true && /Une demande est en vol/.test(await texte('[data-caisse="ticket-verrouille"]')), `${rouvrir} · ${await texte('[data-caisse="ticket-verrouille"]')}`);
dit('le panneau dit la demande envoyee : 26 416 F', await attendQue(`/Demande envoyée/.test(document.querySelector('[data-caisse="moyens-du-serveur"]')?.textContent ?? '')`, 12000), await texte('[data-caisse="moyens-du-serveur"]'));
dit('le faux serveur a recu UNE demande, pour ce rendez-vous, avec le pourboire', faux.demandes === 1 && faux.rdvId === 'r1' && faux.pourboireXof === 1000, JSON.stringify(faux));
await photo('mtn-attente');
/* L'argent arrive (le faux serveur le pose à la seconde relecture) : la vente se ferme seule. */
dit('l argent arrive : la vente se ferme seule sur « Encaisse »', await attendQue(`document.querySelectorAll('.trv-reussite__montant').length > 0`, 30000),
  `${JSON.stringify(faux)} · panneau : ${await texte('[data-caisse="moyens-du-serveur"]')} · ${await etatDuStockage()}`);
const reussite = await texte('.trv-reussite');
dit('« Encaisse » : 25 000 F, par MTN Collection, caisse MTN Collection, le pourboire pour l equipe', /Encaissé25 000 F/.test(reussite) && /MTN Collection · caisse MTN Collection/.test(reussite) && /pourboire 1 000 F pour l’équipe/.test(reussite), reussite);
const piecesApres = await piecesDe('r1');
const rdvApres = await rdvDe('r1');
const tips = (await lu('mnd_tips_v2')) ?? [];
dit('une seule piece, celle du serveur : payee, son versement MTN de 25 000 F, le pourboire dessus ; le Trone n a rien ecrit de paye lui-meme', piecesApres.length === 1 && piecesApres[0].id === emise?.id && piecesApres[0].status === 'payée'
  && JSON.stringify(piecesApres[0].payments?.map((v) => [v.method, v.amountXof])) === JSON.stringify([['MTN Collection', 25000]]) && piecesApres[0].tipXof === 1000,
  JSON.stringify(piecesApres.map((p) => [p.id, p.status, p.payments, p.tipXof])));
dit('le rendez-vous passe honore, en silence, et garde sa piece', rdvApres?.status === 'honoré' && rdvApres?.invoiceId === emise?.id, JSON.stringify([rdvApres?.status, rdvApres?.invoiceId]));
dit('le pourboire partage UNE fois, a l equipe, sous la piece', tips.length === 1 && tips[0].amountXof === 1000 && tips[0].invoiceId === emise?.id, JSON.stringify(tips));
await photo('mtn-encaisse');
await sortDeEncaisse();
dit('apres la vente, aucun pourboire de plus', ((await lu('mnd_tips_v2')) ?? []).length === 1);

/* ── 2. « ENVOYER LE LIEN RÉGLER » ── */
await ouvre('#/caisse?rdv=r2');
await attendQue(`document.querySelectorAll('.trv-line').length > 0`);
dit('la vente de la seconde : deux prestations, 35 000 F, le lien Regler a 35 000 F, libre', (await textes('.trv-line')).length === 2
  && /Envoyer le lien Régler · 35 000 F/.test(await texte('[data-caisse="envoyer-le-lien-regler"]')) && !(await evalue(`document.querySelector('[data-caisse="envoyer-le-lien-regler"]')?.disabled`)),
  await texte('[data-caisse="lien-regler"]'));
await photo('lien-avant');
dit('on touche « Envoyer le lien Regler »', await cliqueSel('[data-caisse="envoyer-le-lien-regler"]'));
dit('la conversation s ouvre, le message deja ecrit', await attendQue(`location.hash.startsWith('#/conversations?n=')`, 12000), await evalue('location.hash'));
const hash = await evalue('location.hash');
/* Les sommes de `fmtMoney` portent une espace fine (U+202F) : on la lit comme une espace. */
const message = decodeURIComponent((/[?&]t=([^&]*)/.exec(hash) ?? [])[1] ?? '').replace(/\+/g, ' ').replace(/[  ]/g, ' ');
const platFon = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ɖ/g, 'd').replace(/ɛ/g, 'e').replace(/ɔ/g, 'o');
dit('le message : pour regler 35 000 F, touchez « Regler », le lien payer.html, et la devise une seule fois, en derniere ligne',
  /pour régler 35 000 F/.test(message) && /touchez « Régler »/.test(message) && /payer\.html\?tg=/.test(message) && platFon(message).split('dekpe').length - 1 === 1 && /votre beauté est déjà là$/.test(message.trim()),
  message);
const piecesLien = await piecesDe('r2');
const rdvLien = await rdvDe('r2');
dit('la piece du lien : une, envoyee, 35 000 F, aucun versement : la vente reste a regler ; rien de paye, rien d honore de plus', piecesLien.length === 1 && piecesLien[0].status === 'envoyée'
  && (piecesLien[0].payments ?? []).length === 0 && piecesLien[0].lines?.length === 2 && rdvLien?.invoiceId === piecesLien[0].id && rdvLien?.status === 'honoré' && !rdvLien?.paidXof,
  JSON.stringify(piecesLien.map((p) => [p.id, p.status, p.payments, p.lines?.length])));
/* Contre-relecture V2, constat 5 : la vente ouvre la conversation, c'est la main qui envoie ; « envoyé » ne s'écrit pas ici, le lien est « préparé » (creeLe). */
dit('le jeton du lien est pose sur le rendez-vous (prepare), l envoi n est PAS note : la main enverra depuis la conversation', typeof rdvLien?.lienDeReglement?.jeton === 'string' && rdvLien.lienDeReglement.jeton.length >= 10 && !!rdvLien?.lienDeReglement?.creeLe && !rdvLien?.lienDeReglement?.envoyeLe
  && hash.includes(encodeURIComponent(rdvLien?.lienDeReglement?.jeton ?? '§')), JSON.stringify(rdvLien?.lienDeReglement));
dit('aucun pourboire partage pour le lien', ((await lu('mnd_tips_v2')) ?? []).length === 1);
/* Rouverte, la vente REPREND la pièce émise (V3) et dit le lien envoyé. */
await ouvre('#/caisse?rdv=r2');
await attendQue(`!!document.querySelector('[data-caisse="piece-reprise"]')`, 10000);
const reprise = await texte('[data-caisse="piece-reprise"]');
dit('rouverte : la vente reprend la piece emise (pas de jumelle), ses lignes figees, et dit « lien Regler prepare a 11:00, a relire et envoyer depuis sa conversation »', /Figées sur sa pièce/.test(reprise) && /lien Régler préparé à 11:00, à relire et envoyer depuis sa conversation/.test(reprise) && !/envoyé à/.test(reprise)
  && (await textes('.trv-line')).length === 0 && (await piecesDe('r2')).length === 1, reprise);
dit('sur la piece reprise, Payer par MTN et le lien ne s offrent pas (pas dans ce lot)', (await touche('mobile')) && !(await option('mtn')).la && !(await evalue(`!!document.querySelector('[data-caisse="lien-regler"]')`)));
await photo('lien-reprise');

/* ── 3. LE TICKET QUI N'ÉGALE PAS LE RITUEL, ET SANS RENDEZ-VOUS ── */
await ouvre('#/caisse?rdv=r3');
await attendQue(`document.querySelectorAll('.trv-line').length > 1`);
dit('la Gamme du rendez-vous est au ticket : deux lignes, 31 000 F', (await textes('.trv-line')).length === 2 && /31 000 F/.test(await texte('.trv-stk-fichetete__n')), await texte('.trv-stk-fichetete__n'));
await touche('mobile');
const oMtnG = await option('mtn');
const oKkiaG = await option('kkiapay');
dit('Payer par MTN et KkiaPay GRISES, la raison : la Gamme est au ticket, encaissez-la au comptoir ou retirez-la', oMtnG.la && oMtnG.grise && /la Gamme est au ticket/.test(oMtnG.texte) && oKkiaG.la && oKkiaG.grise, JSON.stringify([oMtnG, oKkiaG]));
dit('la phrase du choix le dit une fois, Elle l a deja envoye reste libre', /ne se proposent pas : la Gamme est au ticket/.test(await texte('.trv-paiement__pourquoi')) && !(await option('momopay')).grise, await texte('.trv-paiement__pourquoi'));
dit('le lien Regler est retenu, avec la raison', (await evalue(`document.querySelector('[data-caisse="envoyer-le-lien-regler"]')?.disabled`)) === true && /la Gamme est au ticket/.test(await texte('[data-caisse="lien-regler"]')), await texte('[data-caisse="lien-regler"]'));
await photo('gamme-grise');
/* Sans rendez-vous : une vente au comptoir pour une cliente. */
await ouvre('#/caisse?client=cl-x');
await attend(800);
await evalue(`document.querySelector('.trv-catall')?.click(); true`);
await attend(400);
await evalue(`[...document.querySelectorAll('.trv-catgroup__head')].forEach((h) => { if (!h.parentElement.querySelector('.trv-pick')) h.click(); }); true`);
await attend(300);
await evalue(`[...document.querySelectorAll('.trv-pick')].find((b) => /Rituel du banc/.test(b.textContent))?.click(); true`);
await attendQue(`document.querySelectorAll('.trv-line').length > 0`);
await touche('mobile');
dit('sans rendez-vous : ni Payer par MTN, ni KkiaPay, ni le QR, ni le lien Regler ; Elle l a deja envoye reste', !(await option('mtn')).la && !(await option('kkiapay')).la && (await option('momopay')).la
  && !(await evalue(`!!document.querySelector('[data-caisse="lien-regler"]')`)), JSON.stringify([await option('mtn'), await option('momopay')]));
await touche('carte');
dit('sans rendez-vous, la carte : le TPE KkiaPay et le terminal, pas le QR', !(await option('qrKkiapay')).la && (await option('tpeKkiapay')).la);

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.length ? erreurs.slice(0, 3).join(' | ') : 'aucune');
console.log(ko === 0 ? '\nLes moyens du serveur dans la vente tiennent : MTN depuis la vente, le lien Regler, le ticket qui n egale pas le rituel.' : `\n${ko} controle(s) en echec.`);

ws.close();
chrome.kill();
await new Promise((r) => serveur.close(r));
await attend(500);
try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
if (!dejaConstruit) { try { rmSync(construit, { recursive: true, force: true }); } catch { /* idem */ } }
process.exit(ko === 0 ? 0 : 1);
