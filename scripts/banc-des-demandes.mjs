import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* LES DEMANDES, À L'ÉCRAN — `node scripts/banc-des-demandes.mjs [capture] [--construit=<dossier>]`.

   1er décembre 2026, « La prochaine action », lot 3. Le harnais
   `verifie-les-dossiers` éprouve la règle ; ce banc construit le Trône comme
   le banc des fiches de procédure (connexion obligatoire, serveur Supabase
   injoignable, une session gardée, le contournement d'esbuild de ce poste) et
   l'ouvre dans un vrai Chrome :
   · la liste : une ligne par dossier (une demande du site, une consultation
     sans ligne, une réservation confirmée), leurs pastilles, « Je m'en occupe » ;
   · « Je m'en occupe » sur une consultation lui écrit sa ligne `demandes`,
     sous l'adresse du dossier, avec la prise ;
   · une demande ouverte : la barre des étapes, « Maintenant », ses réponses,
     son journal ; « Clore » avec la raison « Essai » ;
   · « Sa demande » sous le fil des Conversations, et dans la fenêtre du
     rendez-vous lié ;
   · au téléphone (390 px), la liste et la demande ne glissent pas de côté.
   Les clientes sont des exemples. `--construit=` : un Trône déjà construit
   (sa page `index.html`), pour ne pas reconstruire. */

const racine = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const dejaConstruit = args.find((a) => a.startsWith('--construit='))?.slice('--construit='.length);
const capture = args.find((a) => !a.startsWith('--')) || '';
const construit = dejaConstruit || mkdtempSync(path.join(tmpdir(), 'banc-demandes-'));
/* `--construit=` vers un dossier vide : il se construit une fois, et reste. */
if (!existsSync(path.join(construit, 'index.html'))) {
  console.log('Construction du Trône (serveur injoignable)…');
  /* LE DÉFAUT DE CE POSTE (24 novembre 2026) : voir banc-des-fiches-de-procedure. */
  const prechargement = path.join(tmpdir(), `banc-demandes-sans-fichier-${process.pid}.mjs`);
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
const dbg = 9300 + Math.floor(Math.random() * 500);
const profil = mkdtempSync(path.join(tmpdir(), 'banc-demandes-chrome-'));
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
  /* Ce qu'une limite d'erreur de React attrape se dit dans la console. */
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    const t = (m.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').split('\n')[0];
    if (/Error|TypeError|ReferenceError|Minified React/.test(t)) erreurs.push(t.slice(0, 300));
  }
});
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await cdp('Runtime.enable');
const taille = (width, height, mobile = false) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
await taille(1280, 900);

let ko = 0;
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + JSON.stringify(detail) : ''}`); };
const photo = async (etape) => {
  if (!capture) return;
  const img = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${capture}-${etape}.png`, Buffer.from(img.result.data, 'base64'));
};

/* ── LA MAISON D'EXEMPLE ── */
const UID = 'u-banc-demandes';
const CLE = 'sb-127-auth-token';
const maintenant = Date.now();
const il = (h) => new Date(maintenant - h * 3_600_000).toISOString();
const pad = (n) => String(n).padStart(2, '0');
const jourDans = (j) => { const d = new Date(maintenant + 3_600_000 + j * 86_400_000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const session = (role, nom) => ({
  [CLE]: { access_token: 'faux', refresh_token: 'faux', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) - 7200,
    user: { id: UID, email: 'banc@exemple.bj', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: il(24) } },
  [`mnd_hors_ligne::connexion::${CLE}`]: { uid: UID, le: il(24) },
  [`mnd_hors_ligne::tete::${CLE}`]: { uid: UID, le: il(24), tete: { user_id: UID, name: nom, role, rubrics: [] } },
});
const MAISON = {
  'trone::mnd_clients': [
    { id: 'cl-a', branchId: 'maison', name: 'Adjovi Exemple', phone: '0100000081', city: '', persona: '', since: '2026-01-10', segments: [] },
    { id: 'cl-h', branchId: 'maison', name: 'Houéfa Exemple', phone: '0100000082', city: '', persona: '', since: '2026-01-10', segments: [] },
  ],
  'trone::mnd_demandes': [
    { id: 'dem-site-1', genre: 'prospect', createdAt: il(1), branchId: 'maison', prenom: 'Sènami', nom: 'Exemple', telephone: '+2290100000083', besoin: 'creation', source: 'site', page: '/premiere-couronne/', consentementLe: il(1), statut: 'nouvelle', mot: 'Je voudrais mes premières locks.' },
    { id: 'dem-site-2', genre: 'rdv', createdAt: il(30), branchId: 'maison', prenom: 'Houéfa', nom: 'Exemple', telephone: '+2290100000082', besoin: 'entretien', source: 'site', consentementLe: il(30), statut: 'convertie', clientId: 'cl-h', apptId: 'r-h', serviceIds: [], date: jourDans(0), time: '16:00' },
  ],
  'trone::mnd_consultations_queue': [
    { id: 'cg-banc', createdAt: il(3), parcours: 'sos', modalite: 'auto', status: 'nouvelle', paidXof: 0, branchId: 'maison',
      client: { name: 'Fifamè Exemple', phone: '0100000084', city: 'Cotonou', currency: 'XOF' },
      answers: { envies: [{ id: 'volume', nom: 'Volume' }], fiche: [['Ce qui ne va pas', 'Elles s’affinent au sommet']] },
      besoins: [], couronne: { locks: 186, longueur: 'mi-longues', nees: 'maison', pour: 'moi' } },
  ],
  'trone::mnd_appointments': [
    { id: 'r-h', branchId: 'maison', clientId: 'cl-h', serviceIds: [], date: jourDans(0), time: '16:00', status: 'confirmé', master: 'Team', priceXof: 0 },
  ],
  'trone::mnd_messages_wa': [
    { id: 'w-h1', sens: 'entrant', numero: '2290100000082', clientId: 'cl-h', texte: 'Bonjour, je viens bien à 16 h ?', quand: il(2), waId: 'wamid.banc1' },
  ],
};
const seme = (objets) => evalue(`(() => {
  localStorage.setItem('mnd_reset_v5', '1');
  for (const [k, v] of Object.entries(${JSON.stringify(objets)})) localStorage.setItem(k, JSON.stringify(v));
  return true;
})()`);
/* La Maison s'éveille plus ou moins vite (serveur injoignable) : on attend ce que l'écran doit montrer, trente secondes au plus. */
const attendQue = async (sel, ms = 30000) => {
  for (let t = 0; t < ms; t += 500) {
    if (await evalue(`!!document.querySelector(${JSON.stringify(sel)})`)) { await attend(600); return true; }
    await attend(500);
  }
  return false;
};
const va = async (hash, sel = '.tdm') => {
  await evalue(`location.hash = ${JSON.stringify(hash)}; location.reload(); true`);
  await attend(1500);
  return attendQue(sel);
};
const lis = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(cle)}) || 'null')`);
const textes = (sel) => evalue(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x) => x.textContent.replace(/\\s+/g, ' ').trim())`);
const texte = (sel) => evalue(`(document.querySelector(${JSON.stringify(sel)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
const clique = (sel, debut) => evalue(`(() => {
  const b = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(debut)}) && !x.disabled && x.offsetParent !== null).shift();
  if (!b) return false; b.click(); return true;
})()`);
/* Rien ne dépasse à droite, hors des rangées qui glissent exprès. */
const deborde = () => evalue(`(() => {
  const L = document.documentElement.clientWidth;
  const page = document.documentElement.scrollWidth - L;
  const hors = [...document.querySelectorAll('.tdm *')].filter((x) => {
    const r = x.getBoundingClientRect();
    if (r.width === 0 || r.right <= L + 1) return false;
    for (let p = x.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return false; }
    return true;
  }).map((x) => x.className || x.tagName).slice(0, 4);
  return { page, hors };
})()`);

try {
  await cdp('Page.navigate', { url: `${origine}/` });
  await attend(2500);
  await seme({ ...session('gerant', 'Awa Banc'), ...MAISON });

  /* ① La liste. */
  await va('#/demandes', '.tdm-ligne');
  const lignes = await textes('.tdm-ligne .tdm-qui__nom');
  dit('la liste : la demande du site, la consultation sans ligne, la réservation confirmée', ['Sènami Exemple', 'Fifamè Exemple', 'Houéfa Exemple'].every((n) => lignes.includes(n)), lignes);
  const pastilles = await textes('.tdm-ligne .tdm-pastille');
  dit('… leurs étapes : Demande reçue (deux) et Rendez-vous confirmé', pastilles.filter((p) => p === 'Demande reçue').length === 2 && pastilles.includes('Rendez-vous confirmé'), pastilles);
  dit('… la Maison d’abord : la réservation confirmée, qui ne réclame rien, vient en dernier', lignes[lignes.length - 1] === 'Houéfa Exemple', lignes);
  dit('… « Je m’en occupe » sur ce que personne n’a pris', (await textes('.tdm-ligne .tdm-geste button')).filter((t) => t === 'Je m’en occupe').length === 2);
  dit('… l’en-tête compte les ouvertes', /3 ouvertes/.test(await texte('.tdm')), await texte('.tdm'));
  await photo('liste');

  /* ② « Je m'en occupe » sur la consultation : sa ligne naît, sous l'adresse du dossier. */
  const pris = await evalue(`(() => { const l = [...document.querySelectorAll('.tdm-ligne')].find((x) => x.textContent.includes('Fifamè')); const b = l && [...l.querySelectorAll('button')].find((x) => x.textContent.includes('Je m’en occupe')); if (b) b.click(); return !!b; })()`);
  await attend(800);
  const apres = (await lis('trone::mnd_demandes')) ?? [];
  const neeDuDossier = apres.find((d) => d.id === 'dem-cons-cg-banc');
  dit('« Je m’en occupe » sur la consultation lui écrit sa ligne, sous l’adresse du dossier, prise par la personne connectée, née au Trône',
    pris && !!neeDuDossier && neeDuDossier.responsable?.nom === 'Awa Banc' && neeDuDossier.consultationId === 'cg-banc' && neeDuDossier.neeAuTrone?.de === 'consultation' && neeDuDossier.genre === 'prospect',
    neeDuDossier && { responsable: neeDuDossier.responsable, consultationId: neeDuDossier.consultationId, neeAuTrone: neeDuDossier.neeAuTrone, genre: neeDuDossier.genre });

  /* ③ Une demande. */
  await va('#/demandes?d=dem-cons-cg-banc', '.tdm-tete__titre, .tdm-vide');
  dit('une demande : son titre, la barre des étapes, « Maintenant »', /Volume/.test(await texte('.tdm-tete__titre')) && (await textes('.tdm-pas')).length >= 3 && /Lire sa demande/.test(await texte('.tdm-maintenant')),
    { titre: await texte('.tdm-tete__titre'), pas: await textes('.tdm-pas'), maintenant: await texte('.tdm-maintenant') });
  dit('… ses réponses sur le site, en mots', (await textes('.tdm-reponses dt')).includes('Ce qui ne va pas'), await textes('.tdm-reponses dt'));
  dit('… le journal dit la prise', (await textes('.tdm-journal__l')).some((t) => /Prise par Awa Banc/.test(t)), await textes('.tdm-journal__l'));
  const suites = (await textes('.trv-stk-bloc button')).filter((t) => ['Retouche', 'Visio', 'Consultation privée'].includes(t));
  dit('… ce qui manque, et les trois suites', /Il manque/.test(await texte('.tdm-manque')) && suites.length === 3, { manque: await texte('.tdm-manque'), suites });
  await photo('une-demande');
  await clique('.tdm-maintenant button', 'Clore');
  await attend(300);
  await clique('.tdm-maintenant .trv-ach-choix', 'Essai');
  await clique('.tdm-maintenant button', 'Clore la demande');
  await attend(800);
  const close = ((await lis('trone::mnd_demandes')) ?? []).find((d) => d.id === 'dem-cons-cg-banc');
  dit('« Clore » avec la raison « Essai » : la ligne porte sa clôture ; l’écran la dit close', close?.close?.raison === 'essai' && /Close · Essai/.test(await texte('.tdm-maintenant__titre')), close?.close);

  /* ④ « Sa demande » sous le fil des Conversations. */
  await va('#/gerard?vue=conversations&c=cl-h', '.trc-am__corps');
  await attendQue('.tdm-sa-demande', 8000);
  const saDemande = await texte('.tdm-sa-demande');
  dit('« Sa demande » sous le fil : son étape, et « Ouvrir »', /Sa demande/.test(saDemande) && /Rendez-vous confirmé/.test(saDemande) && /Ouvrir/.test(saDemande), saDemande);

  /* ⑤ … et dans la fenêtre du rendez-vous lié. */
  await va('#/calendrier', '.trc-cal__appt, .trc-agenda__row');
  const ouvert = await evalue(`(() => { const r = [...document.querySelectorAll('.trc-cal__appt, .trc-agenda__row')].find((x) => x.textContent.includes('Houéfa')); if (r) r.click(); return !!r; })()`);
  await attendQue('.mnd-modal .tdm-sa-demande', 8000);
  const dansLaFenetre = await evalue(`(() => { const m = [...document.querySelectorAll('.mnd-modal')].pop(); return m ? (m.querySelector('.tdm-sa-demande')?.textContent || '').replace(/\\s+/g, ' ').trim() : null; })()`);
  dit('la fenêtre du rendez-vous lié : « Sa demande »', ouvert && /Sa demande/.test(dansLaFenetre ?? ''), { ouvert, dansLaFenetre });

  /* ⑥ Au téléphone. */
  await taille(390, 844, true);
  await va('#/demandes', '.tdm-ligne');
  /* La consultation est close (« Essai ») : deux lignes ouvertes restent. */
  dit('au téléphone, la liste est bien là', (await textes('.tdm-ligne')).length === 2, (await textes('.tdm-ligne .tdm-qui__nom')));
  const l390 = await deborde();
  dit('au téléphone, la liste ne glisse pas de côté', l390.page <= 1 && l390.hors.length === 0, l390);
  await photo('liste-telephone');
  await va('#/demandes?d=dem-site-1', '.tdm-tete__titre, .tdm-vide');
  dit('au téléphone, la demande est bien là', /premières locks|Créer/.test(await texte('.tdm-tete')), await texte('.tdm-tete'));
  const d390 = await deborde();
  dit('au téléphone, une demande ne glisse pas de côté', d390.page <= 1 && d390.hors.length === 0, d390);
  await photo('demande-telephone');

  dit('aucune exception dans la page', erreurs.length === 0, erreurs.slice(0, 3));
} finally {
  ws.close();
  chrome.kill();
  serveur.close();
  if (!dejaConstruit) rmSync(construit, { recursive: true, force: true });
  try { rmSync(profil, { recursive: true, force: true }); } catch { /* Chrome tient encore son profil */ }
}
console.log(ko === 0 ? '\nLes demandes tiennent à l’écran.' : `\n${ko} échec(s).`);
process.exitCode = ko === 0 ? 0 : 1;
