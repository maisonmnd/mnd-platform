import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LA LISTE ET LA FICHE, À L'ÉCRAN — `node scripts/banc-de-la-fiche.mjs [capture]`.

   1er décembre 2026, La prochaine action, lot 2 (choix C10 et C11). Ce banc
   construit le Trône hors ligne (serveur injoignable, une session gardée de la
   direction), sème une petite Maison, puis, dans un vrai Chrome :
   · la liste : cinq colonnes, ni « + RDV » ni montant pour qui ne les voit pas
     (ici la direction, qui les voit) ; « Filtrer » et « Colonnes » ;
   · la recherche : « houe » trouve Houéfa, rangée « De passage », depuis La
     Maison ; « 4127 » aussi ; le second numéro (« 0612345678 ») ;
   · la fiche est une page à son adresse : la tête, la carte indigo, les
     demandes ouvertes, les quatre gestes, son histoire, les huit sections ;
     « Prendre un rendez-vous » ouvre la fenêtre ;
   · le retour du navigateur ramène la liste, sa recherche et sa position ;
   · une adresse `?id=` ouvre la page directement, « ‹ Clientes » ramène ;
   · au téléphone (390 px), ni la liste ni la fiche ne débordent ;
   · aucune erreur dans la page.
   Le poste : `vite build` passe par le préchargement de
   `banc-des-fiches-de-procedure` (esbuild et son fichier temporaire).
   Les clientes, les numéros et les rituels sont inventés. */

const racine = path.resolve(import.meta.dirname, '..');
const capture = process.argv[2] || '';
const construit = mkdtempSync(path.join(tmpdir(), 'banc-fiche-'));
console.log('Construction du Trône (serveur injoignable)…');
const prechargement = path.join(tmpdir(), `banc-fiche-sans-fichier-${process.pid}.mjs`);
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
const profil = mkdtempSync(path.join(tmpdir(), 'banc-fiche-chrome-'));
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
const taille = (width, height, mobile = false) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
await taille(1440, 900);

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`); };
const photo = async (etape) => {
  if (!capture) return;
  const img = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${capture}-${etape}.png`, Buffer.from(img.result.data, 'base64'));
};

const UID = 'u-banc-fiche';
const CLE = 'sb-127-auth-token';
const le = new Date(Date.now() - 86_400_000).toISOString();
const pad = (n) => String(n).padStart(2, '0');
const jour = (decale) => { const d = new Date(); d.setDate(d.getDate() + decale); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const session = (role, nom) => ({
  [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) - 7200,
    user: { id: UID, email: 'banc@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: le } },
  [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le },
  [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le, tete: { user_id: UID, name: nom, role, rubrics: [] } },
});
const SV = 'sv-banc-entretien';
const fiche = (idc, name, phone, extra = {}) => ({ id: idc, branchId: 'maison', name, phone, city: 'Cotonou', persona: '', since: '2025-03-10', photo: null, segments: [], priceCoef: 1, loyaltyPoints: 0, diaspora: false, ...extra });
const venue = (idr, clientId, decale, extra = {}) => ({ id: idr, branchId: 'maison', clientId, serviceIds: [SV], date: jour(decale), time: '10:00', status: 'honoré', master: 'Team', priceXof: 20000, payments: [{ amountXof: 20000, method: 'especes', at: jour(decale) }], ...extra });
const AUTRES = Array.from({ length: 36 }, (_, i) => fiche(`cl-n${pad(i)}`, `Cliente ${pad(i)} A.`, `+229 01 51 00 ${pad(i)} ${pad(i)}`));
const MAISON = {
  'trone::mnd_catalog_categories': [{ id: 'cat-banc', code: 'ATL', fon: 'L’ENTRETIEN', label: 'Entretenir', maison: 'atelier', enabled: true, order: 1 }],
  'trone::mnd_catalog_services': [{ id: SV, categoryId: 'cat-banc', name: 'SÍNSIN™ Essentiel', palier: 'Fondation', priceXof: 20000, durationMin: 90, hidePrice: false, priceMode: 'fixe', sessions: 1, order: 1, master: 'Team' }],
  'trone::mnd_clients': [
    fiche('cl-h', 'Houéfa Dansou', '+229 01 97 12 41 27', { dePassage: true, passagePose: true }),
    fiche('cl-k', 'Kossiwa Nonvignon', '+229 01 61 04 04 56', { phone2: '+33 6 12 34 56 78' }),
    fiche('cl-a', 'Ablawa Kpadonou', '+229 01 66 22 22 33'),
    ...AUTRES,
  ],
  'trone::mnd_appointments': [
    venue('r-h1', 'cl-h', -40),
    venue('r-k1', 'cl-k', -70), venue('r-k2', 'cl-k', -40), venue('r-k3', 'cl-k', -12, { note: 'Sommet fragile' }),
    { id: 'r-k4', branchId: 'maison', clientId: 'cl-k', serviceIds: [SV], date: jour(2), time: '14:00', status: 'confirmé', master: 'Expert', priceXof: 20000 },
    venue('r-a1', 'cl-a', -30), venue('r-a2', 'cl-a', -5),
    ...AUTRES.flatMap((c, i) => [venue(`r-n${i}a`, c.id, -60 - i), venue(`r-n${i}b`, c.id, -20 - i)]),
  ],
};
const seme = (objets) => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(objets)})) localStorage.setItem(k, JSON.stringify(v));
  sessionStorage.clear();
  return true;
})()`);
/* Attendre qu'une condition tienne (le Trône se lève, lit sa session et son cache). */
const jusqua = async (expr, ms = 30000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); }
  return false;
};
const va = async (hash) => {
  await evalue(`location.hash = ${JSON.stringify(hash)}; location.reload(); true`);
  await attend(1500);
  await jusqua(`!!document.querySelector('.trv-cl-liste .trv-cl-ligne, .trv-lafiche-ident__h, .trv-lafiche .trc-empty')`, 45000);
  await attend(600);
};
const compte = (sel) => evalue(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
const texte = (sel) => evalue(`(document.querySelector(${JSON.stringify(sel)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
const textes = (sel) => evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent.replace(/\\s+/g, ' ').trim())`);
const clique = (sel, debut) => evalue(`(() => {
  const b = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(debut)}) && !x.disabled && x.offsetParent !== null).pop();
  if (!b) return false; b.click(); return true;
})()`);
/* Taper dans un champ React : la valeur posée par le setter natif, puis l'événement. */
const tape = (sel, valeur) => evalue(`(() => {
  const i = document.querySelector(${JSON.stringify(sel)}); if (!i) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(valeur)});
  i.dispatchEvent(new Event('input', { bubbles: true })); return true;
})()`);
const RECHERCHE = '.trv-cl-barre .trc-searchwrap input';
const noms = () => textes('.trv-cl-ligne .trc-name');
const zone = () => evalue(`document.querySelector('main.tr-content')?.scrollTop ?? -1`);

try {
  await cdp('Page.navigate', { url: `${origine}/` });
  await attend(2500);
  await seme({ ...session('souverain', 'Direction du banc'), ...MAISON });
  await va('#/customers');

  /* ── 1. LA LISTE ── */
  const tetes = await textes('.trv-cl-tete > span');
  dit('cinq colonnes par défaut', JSON.stringify(tetes.filter(Boolean)) === JSON.stringify(['Cliente', 'Ce qui l’attend', 'Dernière visite', 'Au dernier RDV', 'Prochain rendez-vous']), tetes.join(' | '));
  dit('ni « + RDV » ni « Dépensé » sur la ligne', !(await evalue(`[...document.querySelectorAll('.trv-cl-ligne button, .trv-cl-ligne a')].some((b) => /\\+\\s*RDV/.test(b.textContent))`)) && !tetes.includes('Dépensé'));
  const n0 = (await noms()).length;
  dit('La Maison : Houéfa (de passage) n’y est pas, Kossiwa y est', n0 >= 30 && !(await noms()).includes('Houéfa Dansou') && (await noms()).includes('Kossiwa Nonvignon'), n0);
  const kossiwa = await evalue(`(() => { const l = [...document.querySelectorAll('.trv-cl-ligne')].find((x) => x.textContent.includes('Kossiwa Nonvignon')); return l ? { num: l.querySelector('.trv-cl-num .trc-wa__num')?.textContent, prochain: l.querySelector('.trv-cl-dt b')?.textContent } : null; })()`);
  dit('le numéro voilé, le prochain rendez-vous posé avec son heure', kossiwa?.num === '01 •• •• 04 56' && /· 14:00$/.test(kossiwa?.prochain ?? ''), JSON.stringify(kossiwa));
  dit('« Filtrer » ouvre les registres et les indicateurs', (await clique('.trv-cl-barre button', 'Filtrer')) && (await attend(300), (await compte('.trv-cl-panneau .trc-kpis')) === 1));
  await clique('.trv-cl-barre button', 'Filtrer');
  dit('« Colonnes » offre Locks, Points, Dépensé, Persona', (await clique('.trv-cl-barre button', 'Colonnes')) && (await attend(300), JSON.stringify(await textes('.trv-cl-panneau .trc-chip')) === JSON.stringify(['Locks', 'Points', 'Dépensé', 'Persona'])), (await textes('.trv-cl-panneau .trc-chip')).join(' | '));
  await clique('.trv-cl-panneau .trc-chip', 'Locks');
  await attend(300);
  dit('… Locks ajoute sa colonne, et le choix se garde', (await textes('.trv-cl-tete > span')).includes('Locks') && (await evalue(`JSON.parse(localStorage.getItem('mnd_trone_clientes_colonnes') || '{}').locks === true`)));
  await clique('.trv-cl-panneau .trc-chip', 'Locks');
  await clique('.trv-cl-barre button', 'Colonnes');
  await photo('1-la-liste');

  /* ── 2. LA RECHERCHE ── */
  await tape(RECHERCHE, 'houe'); await attend(500);
  dit('« houe » trouve Houéfa, rangée De passage, depuis La Maison', JSON.stringify(await noms()) === JSON.stringify(['Houéfa Dansou']), (await noms()).join(' | '));
  await tape(RECHERCHE, '4127'); await attend(500);
  dit('« 4127 » la trouve aussi', JSON.stringify(await noms()) === JSON.stringify(['Houéfa Dansou']), (await noms()).join(' | '));
  await tape(RECHERCHE, '+229 97 12 41 27'); await attend(500);
  dit('avec l’indicatif et sans le « 01 »', JSON.stringify(await noms()) === JSON.stringify(['Houéfa Dansou']), (await noms()).join(' | '));
  await tape(RECHERCHE, '0612345678'); await attend(500);
  dit('le second numéro, d’ailleurs, sans son 0', JSON.stringify(await noms()) === JSON.stringify(['Kossiwa Nonvignon']), (await noms()).join(' | '));
  await tape(RECHERCHE, 'kossi'); await attend(500);
  await photo('2-la-recherche');

  /* ── 3. LA FICHE EST UNE PAGE ── */
  await evalue(`(() => { const l = [...document.querySelectorAll('.trv-cl-ligne')].find((x) => x.textContent.includes('Kossiwa Nonvignon')); l?.click(); return !!l; })()`);
  await attend(1500);
  dit('un clic écrit ?id= dans l’adresse', /#\/customers\?id=cl-k$/.test(await evalue('location.hash')), await evalue('location.hash'));
  dit('la page : son nom, la carte indigo du prochain rendez-vous', (await texte('.trv-lafiche-ident__h')) === 'Kossiwa Nonvignon' && /Prochain rendez-vous/.test(await texte('.trv-lafiche-haut .trc-next')), await texte('.trv-lafiche-haut .trc-next'));
  /* Le cinquième, « Suggérer un rendez-vous » (2 décembre 2026), suit « Prendre un rendez-vous ». */
  dit('les cinq gestes', JSON.stringify(await textes('.trv-lafiche-gestes button')) === JSON.stringify(['Prendre un rendez-vous', 'Suggérer un rendez-vous', 'Créer une demande', 'Ajouter une note', 'Ouvrir la conversation']), (await textes('.trv-lafiche-gestes button')).join(' | '));
  dit('les demandes ouvertes, vides et propres', (await texte('.trv-dem .trv-sur')) === 'Demandes ouvertes · 0' && (await texte('.trv-dem__rien')) === 'Aucune demande ouverte.', await texte('.trv-dem'));
  const evs = await textes('#fiche-histoire .trv-ev__ouvre');
  dit('son histoire : le rendez-vous à venir d’abord, la note du fauteuil, les séances', evs.length >= 5 && /Rendez-vous/.test(evs[0]) && evs.some((e) => /Au fauteuil/.test(e) && /Sommet fragile/.test(e)), evs.slice(0, 3).join(' | '));
  const sections = await textes('.trv-lafiche-pli__titre');
  dit('les huit sections', JSON.stringify(sections) === JSON.stringify(['Sa couronne', 'Profil', 'Photos', 'Préférences', 'Avantages', 'Foyer', 'Compte', 'Documents']), sections.join(' | '));
  dit('Sa couronne ouverte : la bande et sa tête', (await compte('#fiche-section-couronne .trc-bande')) === 1 && (await compte('#c360-pan-tete')) === 1);
  dit('« Ce qui presse » pour la direction', (await compte('.trv-lafiche .trc-presse')) === 1);
  await clique('.trv-lafiche-pli__tete', 'Compte'); await attend(400);
  dit('Compte s’ouvre sur PanneauCompte', /Ce qu.elle représente/.test(await texte('#fiche-section-compte')), (await texte('#fiche-section-compte')).slice(0, 80));
  await clique('.trv-lafiche-pli__tete', 'Profil'); await attend(400);
  dit('Profil : la joindre, « Nous connaît par », la fusion et le retrait', await evalue(`(() => { const t = document.querySelector('#fiche-section-profil')?.textContent || ''; return t.includes('La joindre') && t.includes('Nous connaît par') && t.includes('Deux fiches pour une même personne') && t.includes('Retirer de la Maison'); })()`));
  await photo('3-la-fiche');
  /* Toutes les sections ouvertes : rien ne sort de la colonne de droite. */
  await evalue(`(() => { document.querySelectorAll('.trv-lafiche-pli__tete[aria-expanded="false"]').forEach((b) => b.click()); return true; })()`);
  await attend(1200);
  const horsColonne = await evalue(`(() => { const p = document.querySelector('.trv-lafiche-plis'); if (!p) return 'pas de colonne'; const bord = p.getBoundingClientRect().right + 1; return [...p.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > bord && e.getBoundingClientRect().width > 0).slice(0, 4).map((e) => (e.className || e.tagName) + '@' + Math.round(e.getBoundingClientRect().right - bord)).join(' | '); })()`);
  dit('les huit sections ouvertes tiennent dans leur colonne', horsColonne === '', horsColonne);
  await photo('3b-les-sections');
  await evalue(`(() => { document.querySelectorAll('.trv-lafiche-pli__tete[aria-expanded="true"]').forEach((b) => { if (!b.textContent.includes('Sa couronne')) b.click(); }); return true; })()`);
  await attend(500);
  dit('« Prendre un rendez-vous » ouvre la fenêtre', (await clique('.trv-lafiche-gestes button', 'Prendre un rendez-vous')) && (await attend(800), (await compte('.mnd-modal')) >= 1));
  await evalue(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
  await attend(500);
  if ((await compte('.mnd-modal')) > 0) await clique('.mnd-modal button', 'Annuler');
  await attend(300);
  dit('« Ajouter une note » ouvre le champ', (await clique('.trv-lafiche-gestes button', 'Ajouter une note')) && (await attend(300), (await compte('#c360-note input')) === 1));

  /* ── 4. LE RETOUR ── */
  await evalue('history.back(); true');
  await attend(1500);
  dit('le retour ramène la liste et sa recherche', (await evalue(`document.querySelector(${JSON.stringify(RECHERCHE)})?.value`)) === 'kossi' && JSON.stringify(await noms()) === JSON.stringify(['Kossiwa Nonvignon']), await evalue(`document.querySelector(${JSON.stringify(RECHERCHE)})?.value`));
  await tape(RECHERCHE, ''); await attend(500);
  await evalue(`(() => { const z = document.querySelector('main.tr-content'); if (z) z.scrollTop = 700; return true; })()`);
  await attend(300);
  const avant = await zone();
  await evalue(`(() => { const ls = [...document.querySelectorAll('.trv-cl-ligne')]; const z = document.querySelector('main.tr-content').getBoundingClientRect(); const l = ls.find((x) => x.getBoundingClientRect().top > z.top + 120); l?.click(); return !!l; })()`);
  await attend(1300);
  dit('… une fiche s’ouvre en haut de page', (await compte('.trv-lafiche')) === 1 && (await zone()) < 50, await zone());
  await evalue('history.back(); true');
  await attend(1500);
  const apres = await zone();
  dit('… et la liste revient à sa place', avant > 300 && Math.abs(apres - avant) < 40, `${avant} → ${apres}`);

  /* ── 5. UNE ADRESSE OUVRE LA PAGE ── */
  await va('#/customers?id=cl-h');
  dit('`?id=` ouvre la page (Trouver, Conversations, la cloche)', (await texte('.trv-lafiche-ident__h')) === 'Houéfa Dansou', await texte('.trv-lafiche-ident__h'));
  dit('« ‹ Clientes » ramène à la liste', (await clique('.trv-lafiche__retour button', '‹ Clientes')) && (await attend(1200), /#\/customers$/.test(await evalue('location.hash')) && (await compte('.trv-cl-liste')) === 1), await evalue('location.hash'));

  /* ── 5 bis. SUGGÉRER UN RENDEZ-VOUS (2 décembre 2026) ── */
  await va('#/customers?id=cl-k');
  const grise = await jusqua(`(() => {
    const p = document.querySelector('.trv-lafiche-gestes__pourquoi');
    const b = [...document.querySelectorAll('.trv-lafiche-gestes button')].find((x) => x.textContent.trim() === 'Suggérer un rendez-vous');
    return !!p && /^Déjà un rendez-vous le /.test(p.textContent) && !!b && b.disabled;
  })()`, 75000);
  /* Hors ligne, les tables se disent lues après les essais de supabase-js (une
     trentaine de secondes) : la ligne attend qu'elles le soient, jamais elle
     ne dit « jamais venue » sur un cache à moitié lu. */
  dit('un rendez-vous à venir : « Suggérer » se grise et dit pourquoi', grise, await texte('.trv-lafiche-gestes__pourquoi'));
  const LES_RDV = `JSON.parse(localStorage.getItem('trone::mnd_appointments') || '[]')`;
  const avantLaPose = await evalue(`${LES_RDV}.length`);
  await va('#/customers?id=cl-a&suggerer=1');
  const FROID = '[data-suggestion="a-froid"]';
  const ouverte = await jusqua(`!!document.querySelector(${JSON.stringify(FROID)})`, 75000);
  dit('`&suggerer=1` ouvre la carte de la suggestion, et l’adresse l’oublie', ouverte && !/suggerer/.test(await evalue('location.hash')), await evalue('location.hash'));
  dit('en tête, sa dernière venue', /Dernière venue : il y a 5 jours/.test(await texte(`${FROID} .trv-regle__qui`)), await texte(`${FROID} .trv-regle__qui`));
  dit('les puces : dans 1, 2 et 3 semaines', JSON.stringify(await textes(`${FROID} .trv-prochain__puce > span`)) === JSON.stringify(['1 sem.', '2 sem.', '3 sem.']), (await textes(`${FROID} .trv-prochain__puce > span`)).join(' | '));
  dit('ni « Qui a choisi cette date », ni « première visite »', (await compte(`${FROID} .trv-prochain__qui`)) === 0 && (await compte(`${FROID} .trv-prochain__premiere`)) === 0);
  const leGeste = (await textes(`${FROID} .trv-regle__pied button`)).find((t) => t.startsWith('Suggérer · ')) ?? '';
  dit('le geste plein dit « Suggérer » et sa date', !!leGeste, leGeste || (await textes(`${FROID} .trv-regle__pied button`)).join(' | '));
  await photo('5b-la-suggestion');
  await clique(`${FROID} .trv-regle__pied button`, 'Suggérer · ');
  const posee = await jusqua(`${LES_RDV}.length > ${avantLaPose}`, 8000);
  const neufs = await evalue(`${LES_RDV}.filter((a) => a.clientId === 'cl-a' && a.status === 'confirmé').map((a) => ({ date: a.date, time: a.time, froid: a.suggereAFroid === true, suggere: !!a.suggereLe, tu: !!a.sansConfirmation, source: a.source, soins: a.serviceIds, maitre: a.master }))`);
  const n = neufs?.[0] ?? {};
  dit('« Suggérer » pose la suggestion à froid : confirmée et suggérée, marquée, au Trône, ses soins et son maître, après aujourd’hui, à 08:30 ou après, la proposition libérée',
    posee && neufs.length === 1 && n.froid && n.suggere && !n.tu && n.source === 'trone' && JSON.stringify(n.soins) === JSON.stringify([SV]) && n.maitre === 'Team' && n.date > jour(0) && n.time >= '08:30', JSON.stringify(neufs));
  const apresLaPose = await jusqua(`!document.querySelector(${JSON.stringify(FROID)}) && /^Déjà une suggestion le /.test(document.querySelector('.trv-lafiche-gestes__pourquoi')?.textContent || '')`, 8000);
  dit('la fenêtre se ferme, et le geste se grise : « Déjà une suggestion le … »', apresLaPose, await texte('.trv-lafiche-gestes__pourquoi'));
  /* La suite (le téléphone) part de la liste, comme avant ce chapitre. */
  await va('#/customers');

  /* ── 6. AU TÉLÉPHONE ── */
  await taille(390, 844, true);
  await attend(800);
  const debordeListe = await evalue(`Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, (() => { const z = document.querySelector('main.tr-content'); return z ? z.scrollWidth - z.clientWidth : 0; })())`);
  dit('au téléphone, la liste en cartes ne déborde pas', debordeListe <= 0 && (await evalue(`getComputedStyle(document.querySelector('.trv-cl-tete')).display`)) === 'none', debordeListe);
  await photo('4-telephone-liste');
  await va('#/customers?id=cl-k');
  await taille(390, 844, true);
  await attend(800);
  const debordeFiche = await evalue(`Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, (() => { const z = document.querySelector('main.tr-content'); return z ? z.scrollWidth - z.clientWidth : 0; })())`);
  /* Qui déborde, s'il y a lieu : les trois premiers éléments qui passent le bord. */
  const fautifs = debordeFiche > 0 ? await evalue(`[...document.querySelectorAll('.trv-lafiche *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 3).map((e) => e.className || e.tagName).join(' | ')`) : '';
  dit('au téléphone, la fiche en une colonne ne déborde pas', debordeFiche <= 0, `${debordeFiche} ${fautifs}`);
  await evalue(`(() => { document.querySelectorAll('.trv-lafiche-pli__tete[aria-expanded="false"]').forEach((b) => b.click()); return true; })()`);
  await attend(1200);
  const debordeTout = await evalue(`Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, (() => { const z = document.querySelector('main.tr-content'); return z ? z.scrollWidth - z.clientWidth : 0; })())`);
  const fautifsTout = debordeTout > 0 ? await evalue(`[...document.querySelectorAll('.trv-lafiche *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 4).map((e) => (e.className || e.tagName) + '@' + Math.round(e.getBoundingClientRect().right)).join(' | ')`) : '';
  dit('… ses huit sections ouvertes non plus', debordeTout <= 0 && (await compte('.trv-lafiche-pli__corps')) === 8, `${debordeTout} ${fautifsTout}`);
  await photo('6-telephone-sections');
  await photo('5-telephone-fiche');

  dit('aucune erreur dans la page', erreurs.length === 0, erreurs.slice(0, 3).join(' | ') || 'aucune');
} finally {
  ws.close();
  chrome.kill();
  serveur.close();
  await attend(400);
  rmSync(construit, { recursive: true, force: true });
  try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore son profil */ }
}
console.log(ko ? `\n${ko} échec(s).` : '\nLa liste et la fiche tiennent à l’écran.');
process.exit(ko ? 1 : 0);
