import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* AUJOURD'HUI ET LA BARRE, À L'ÉCRAN — `node scripts/banc-aujourdhui.mjs [capture]`.

   1er décembre 2026, « La prochaine action », lot 1 (choix C01 à C03). Ce banc
   construit le Trône comme le banc des fiches de procédure (serveur
   injoignable, une session gardée, le préchargement qui contourne le fichier
   temporaire d'esbuild sur ce poste), l'ouvre dans un vrai Chrome et vérifie :
   · l'entrée `#/` est Aujourd'hui ; une adresse inconnue et `#/aujourdhui` y
     mènent ; le Tableau de bord vit à `#/tableau-de-bord` ;
   · la barre : cinq entrées en tête, dans l'ordre ; Rendez-vous à deux onglets ;
   · l'en-tête : Trouver, la cloche, Créer, les initiales ; plus de pastille de
     la salle ni des reçus ; sous les initiales, l'empreinte et la sortie ;
   · Créer : le rendez-vous en tête ;
   · au téléphone (390 px) : la barre du bas, cinq cases, rien ne déborde ;
   · un maître : Aujourd'hui, « Pointer », deux cases en bas.
   Les noms de ce banc sont des exemples. */

const racine = path.resolve(import.meta.dirname, '..');
const capture = process.argv[2] || '';
const construit = mkdtempSync(path.join(tmpdir(), 'banc-auj-'));
console.log('Construction du Trône (serveur injoignable)…');
const prechargement = path.join(tmpdir(), `banc-auj-sans-fichier-${process.pid}.mjs`);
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
  execSync(`npx vite build --outDir "${construit}" --emptyOutDir`, {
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-auj-chrome-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, `--remote-debugging-port=${dbg}`, 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
for (let i = 0; i < 50 && !cible; i++) { await attend(300); try { cible = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t) => t.type === 'page'); } catch { /* pas encore */ } }
if (!cible) { console.error('Chrome ne repond pas.'); chrome.kill(); process.exit(2); }
const ws = new WebSocket(cible.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const enCours = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && enCours.has(m.id)) { enCours.get(m.id)(m); enCours.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
});
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await cdp('Runtime.enable');

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`); };
const photo = async (etape) => {
  if (!capture) return;
  const img = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${capture}-${etape}.png`, Buffer.from(img.result.data, 'base64'));
};
const jusqua = async (expr, ms) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const taille = (l, h, mobile) => cdp('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });

/* La session gardée : le Trône s'ouvre sur ses écrans, hors ligne. */
const UID = 'u-banc-auj';
const CLE = 'sb-127-auth-token';
const le = new Date(Date.now() - 86_400_000).toISOString();
const semence = (role) => ({
  [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) - 7200,
    user: { id: UID, email: 'accueil@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: le } },
  [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le },
  [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le, tete: { user_id: UID, name: 'Awa Exemple', role, rubrics: [] } },
});
const ouvre = async (hash) => { await evalue(`location.hash = ${JSON.stringify(hash)}; true`); await attend(1800); };
const pasDeDebord = () => evalue('document.documentElement.scrollWidth <= window.innerWidth + 1');

try {
  await cdp('Page.navigate', { url: `${origine}/` });
  await attend(2500);
  await evalue(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(semence('souverain'))})) localStorage.setItem(k, JSON.stringify(v)); return true; })()`);
  await taille(1280, 860, false);
  await evalue('location.hash = "#/"; location.reload(); true');
  const vu = await jusqua(`!!document.querySelector('[data-auj="ecran"]')`, 40000);

  /* 1. L'entrée. 3 décembre 2026, en deux colonnes (maquette 1qepoLwBW4…, A01 à A09) :
     la priorité (ou « rien à traiter ») et les cinq chips à gauche, la journée à droite ;
     plus de trois chiffres ni de bascule « Mes actions / Équipe ». */
  const chips = await evalue(`[...document.querySelectorAll('[data-auj="filtres"] button span')].map((s) => s.textContent)`);
  dit('l entree #/ est Aujourd hui : la priorite et les cinq chips', vu && !!(await evalue(`!!document.querySelector('[data-auj="priorite"]')`))
    && JSON.stringify(chips) === JSON.stringify(['Toutes', 'Messages', 'Demandes et devis', 'Paiements', 'Relances']), JSON.stringify(chips));
  dit('... plus de bascule ni de trois chiffres ; la journee a droite', !(await evalue(`!!document.querySelector('.tra-auj__bascule') || !!document.querySelector('[data-auj="chiffres"]')`))
    && await evalue(`(() => { const j = document.querySelector('[data-auj="rendez-vous"]'); const l = document.querySelector('[data-auj="a-traiter"]'); return !!j && !!l && !j.hidden && j.getBoundingClientRect().left > l.getBoundingClientRect().left; })()`));
  await photo('1-aujourdhui');

  /* 2. La barre. */
  const haut = await evalue(`[...document.querySelectorAll('.tr-nav__haut .tr-nav__item')].map((a) => a.querySelector('span')?.textContent ?? '')`);
  /* 3 décembre 2026 : le Devis en direct à côté des Rendez-vous (maquette 943RhFtE…, D1) ; la barre du bas garde ses cinq. */
  dit('la barre : six entrees en tete, dans l ordre', JSON.stringify(haut) === JSON.stringify(['Aujourd’hui', 'Clientes', 'Demandes', 'Rendez-vous', 'Devis en direct', 'Conversations']), JSON.stringify(haut));
  dit('... Aujourd hui allumee', (await evalue(`document.querySelector('.tr-nav__haut .tr-nav__item.active span')?.textContent`)) === 'Aujourd’hui');
  const groupes = await evalue(`[...document.querySelectorAll('.tr-nav__fold > span, .tr-nav__group')].map((e) => e.textContent.trim())`);
  dit('... puis les departements replies, titres pour la barre', ['Atelier', 'Caisse', 'Finances', 'Équipe', 'Direction', 'Marketing', 'Système'].every((g) => (groupes ?? []).includes(g)) && !(groupes ?? []).includes('Clientèle'), JSON.stringify(groupes));
  dit('... « Demander à Perle » reste dans la barre', await evalue(`!!document.querySelector('.tr-nav .tr-nav__perle')`));

  /* 3. L'en-tête. */
  const tete = await evalue(`(() => { const t = document.querySelector('.tr-top'); return { trouver: !!t.querySelector('.trf-trigger'), creer: !!t.querySelector('.trc-creer__bouton'), initiales: !!t.querySelector('.tr-moi__bouton'), salle: !!t.querySelector('.tr-top__salle'), recus: !!t.querySelector('.tr-top__recus'), date: !!t.querySelector('.tr-top__trail'), perle: !!t.querySelector('.tra-agent__bouton') }; })()`);
  dit('l en-tete : Trouver, Creer, les initiales ; ni pastille, ni date, ni Perle a part', tete.trouver && tete.creer && tete.initiales && !tete.salle && !tete.recus && !tete.date && !tete.perle, JSON.stringify(tete));
  await evalue(`document.querySelector('.tr-moi__bouton').click(); true`);
  await attend(400);
  const moi = await evalue(`(() => { const m = document.querySelector('.tr-moi__menu'); return m && !m.hidden ? m.innerText : ''; })()`);
  dit('sous les initiales : l empreinte et la sortie', /L’empreinte/.test(moi ?? '') && /Se déconnecter/.test(moi ?? ''), JSON.stringify(moi));
  await photo('2-initiales');
  await evalue(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); true`);
  await attend(300);
  await evalue(`document.querySelector('.trc-creer__bouton').click(); true`);
  await attend(500);
  const creer = await evalue(`[...document.querySelectorAll('.trc-creer__menu .trc-creer__item b')].map((b) => b.textContent)`);
  dit('Creer : le rendez-vous en tete, les liens et la cliente ensuite', (creer ?? [])[0] === 'Rendez-vous' && (creer ?? []).includes('Lien de réservation') && (creer ?? []).includes('Cliente'), JSON.stringify(creer));
  await evalue(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); true`);
  await attend(300);

  /* 4. Les adresses. */
  await ouvre('#/tableau-de-bord');
  dit('le Tableau de bord a son adresse', await jusqua(`!!document.querySelector('[data-tdb="bandeau"]')`, 15000));
  await ouvre('#/carnet');
  const onglets = await evalue(`[...document.querySelectorAll('.trc-tabs .trc-tab')].map((b) => b.textContent)`);
  /* 2 décembre 2026 : « renomme la liste en Carnet » (Yéman). */
  dit('Rendez-vous : « Le calendrier » et « Carnet », l entree allumee sur le Carnet', JSON.stringify(onglets) === JSON.stringify(['Le calendrier', 'Carnet'])
    && (await evalue(`document.querySelector('.tr-nav__haut .tr-nav__item.active span')?.textContent`)) === 'Rendez-vous', JSON.stringify(onglets));
  await ouvre('#/une-adresse-inconnue');
  dit('une adresse inconnue ramene a Aujourd hui', (await evalue('location.hash')) === '#/' && await jusqua(`!!document.querySelector('[data-auj="ecran"]')`, 8000), await evalue('location.hash'));
  await ouvre('#/aujourdhui');
  dit('#/aujourdhui est Aujourd hui', (await evalue('location.hash')) === '#/', await evalue('location.hash'));

  /* 5. Au téléphone. */
  await taille(390, 844, true);
  await evalue('location.reload(); true');
  await jusqua(`!!document.querySelector('[data-auj="ecran"]')`, 30000);
  await attend(800);
  const bas = await evalue(`(() => { const b = document.querySelector('.tr-barre'); if (!b) return null; const r = b.getBoundingClientRect(); return { cases: b.querySelectorAll('.tr-barre__it').length, visible: getComputedStyle(b).display !== 'none' && r.bottom <= innerHeight + 1, mots: [...b.querySelectorAll('.tr-barre__mot')].map((m) => m.textContent) }; })()`);
  dit('au telephone : la barre du bas, cinq cases', !!bas && bas.cases === 5 && bas.visible, JSON.stringify(bas));
  dit('... rien ne deborde sur Aujourd hui', await pasDeDebord(), String(await evalue('document.documentElement.scrollWidth')));
  const repliee = await evalue(`(() => { const b = document.querySelector('.tra-auj__h--bouton'); const j = document.querySelector('[data-auj="rendez-vous"]'); if (!b || !j || !j.hidden) return false; b.click(); return true; })()`);
  await attend(400);
  dit('... la journee se replie au-dessus de la liste, et s ouvre d un toucher', repliee && await evalue(`(() => { const j = document.querySelector('[data-auj="rendez-vous"]'); return !!j && !j.hidden && j.getBoundingClientRect().top < document.querySelector('[data-auj="filtres"]').getBoundingClientRect().top; })()`));
  await photo('3-telephone');
  for (const h of ['#/calendrier', '#/carnet', '#/tableau-de-bord']) {
    await ouvre(h);
    await attend(1200);
    dit(`... ni sur ${h}`, await pasDeDebord(), String(await evalue('document.documentElement.scrollWidth')));
  }

  /* 6. Un maître. */
  await evalue(`(() => { for (const [k, v] of Object.entries(${JSON.stringify(semence('maitre'))})) localStorage.setItem(k, JSON.stringify(v)); location.hash = '#/'; location.reload(); return true; })()`);
  await jusqua(`!!document.querySelector('[data-auj="ecran"]')`, 30000);
  await attend(800);
  const maitre = await evalue(`(() => ({ pointer: [...document.querySelectorAll('.tra-auj__btn')].some((b) => b.textContent === 'Pointer'), cases: document.querySelectorAll('.tr-barre .tr-barre__it').length }))()`);
  dit('un maitre entre par Aujourd hui : « Pointer » en tete, deux cases en bas', maitre.pointer && maitre.cases === 2, JSON.stringify(maitre));
  await photo('4-maitre');
  dit('aucune erreur dans la page', erreurs.length === 0, erreurs.slice(0, 3).join(' | '));
} finally {
  ws.close(); chrome.kill(); serveur.close();
  await attend(500);
  rmSync(construit, { recursive: true, force: true });
  try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore le profil */ }
}
console.log(ko ? `\n${ko} échec(s).` : '\nAujourd’hui et la barre tiennent à l’écran.');
process.exit(ko ? 1 : 0);
