/* LE BANC DE « C'EST RÉGLÉ » — `node scripts/banc-c-est-regle.mjs [dossier construit] [dossier des captures] [--prouve]`.

   4 novembre 2026, maquette `public/maquette-prochain-rituel-a-l-encaissement.html`
   (v2), tranchée au sélecteur : « quand on finit d'encaisser le paiement,
   j'aimerais voir la date du prochain rendez-vous à l'écran, qu'il soit
   validé, et pouvoir le modifier au besoin » (Yéman). Les harnais
   `verifie-la-carte-du-prochain-rituel` et `verifie-le-prochain-rituel`
   éprouvent les règles ; ce banc ouvre le VRAI Trône, hors ligne, depuis le
   Carnet, et joue le parcours.

   PORTES DU PAIEMENT, V7 (15 décembre 2026) : la fenêtre « Encaisser le
   rituel » et son écran « C'est réglé » en deux étapes sont RETIRÉS.
   « Encaisser » au Carnet ouvre la vente de la Caisse ; son écran
   « Encaissé » porte la MÊME carte du prochain rituel (`SonProchainRituel`),
   en une étape, et son bouton « Retour au Carnet » termine la carte. Le
   parcours se rejoue là :

     - A. une habituée fictive (Awa K., toutes les quatre semaines, le même
       jour, à 10 h chez Expert) : encaisser fait voir « Encaissé » et la
       carte « À valider », la date en grand avec son année ; « Valider ce
       rendez-vous » pose UN rendez-vous confirmé SANS confirmation ; une
       autre puce le déplace, sans en poser un second ; le bouton de la vente
       lève le drapeau : la proposition part une fois ;
     - B. terminer sans valider fait demander ; « Terminer sans rendez-vous »
       ne pose rien ;
     - C. un rendez-vous déjà là (pris dans Ma Couronne) se montre, rien de
       plus n'est créé ni reconfirmé ;
     - D. son heure prise (les deux fauteuils) : l'heure libre la plus proche
       le même jour, et l'écran le dit ; « Le valider et terminer » pose et
       confirme d'un geste ;
     - E. « Pas de prochain rendez-vous » se confirme dans le pied et retire ;
     - G. au Carnet, « Honoré » sans encaisser ouvre la même carte, proposée,
       validée d'un toucher, confirmée à « Terminer » ;
     - F. au téléphone, rien ne déborde.

   15 NOVEMBRE 2026, LE RENDEZ-VOUS SUGGÉRÉ (maquette PeiD4o4yfCY4GajdGJ52Ez) :
   la carte porte les puces 3 à 12 semaines et « Qui a choisi cette date ».
   Le rendez-vous posé « Suggéré par la Maison » porte `suggereLe` ; « Elle
   l'a choisi avec nous » n'en porte pas. H : au Carnet, le badge
   « Suggéré », et « Elle a dit oui ». (Les deux étapes nommées de « C'est
   réglé » sont parties avec la fenêtre, V7 ; le geste plein qui dit sa date
   vit dans « Suggérer un rendez-vous », hors de ce banc.)

   `--prouve` : chaque faute est remise une à une dans le vrai fichier (copie
   gardée, restaurée dans un finally, empreintes comparées), le Trône est
   reconstruit hors ligne (avec le contournement esbuild du poste), et le
   banc doit crier à chacune.

   Il attend le Trône construit sans serveur (sous Bash : sous PowerShell, une
   variable vide est SUPPRIMÉE et Vite reprend le vrai .env ; sur ce poste,
   le contournement esbuild, voir banc-la-piece-reprise) :
     VITE_APPS=trone VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= \
       npx vite build --outDir "$TEMP/banc-trone" --emptyOutDir
   Sous Git Bash, les chemins Windows passent par `cygpath -w`. Toutes les
   données sont inventées : le dépôt est public. */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const racine = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2).filter((a) => a !== '--prouve');
const prouve = process.argv.includes('--prouve');
const construit = args[0] || path.join(tmpdir(), 'banc-trone');
const captures = args[1] || '';

/* ══ LA PREUVE : une faute, une construction, un banc qui crie ══ */
const PANNES = [
  /* V7 : la carte vit dans « Encaissé », l'écran de la vente. */
  ['la vente ne montre plus la carte apres l encaissement', 'src/apps/trone/routes/vente/Caisse.tsx',
    '                {reussite.clientId ? (\n                  <SonProchainRituel', '                {false ? (\n                  <SonProchainRituel'],
  ['la date se pose d office', 'src/shared/carte-du-prochain-rituel-pur.ts',
    'return { depart: o.depart, place: o.depart, rdvId: null, dejaLa: false, valide: false,', 'return { depart: o.depart, place: o.depart, rdvId: null, dejaLa: false, valide: true,'],
  ['la confirmation part des la pose', 'src/apps/trone/routes/vente/SonProchainRituel.tsx',
    '      sansConfirmation: true,\n      ...marqueDeLaPose(', '      ...marqueDeLaPose('],
  ['la carte de la vente ne connait pas son rituel', 'src/apps/trone/routes/vente/Caisse.tsx',
    '                    rituelId={reussite.rituelId}\n', '                    rituelId={undefined}\n'],
  /* Le rendez-vous suggéré (15 novembre 2026). */
  ['la suggestion ne se marque pas', 'src/apps/trone/routes/vente/SonProchainRituel.tsx',
    '      ...marqueDeLaPose(quiRef.current, new Date().toISOString()),\n      remiseFamilleXof:', '      remiseFamilleXof:'],
  ['la puce pose le rendez-vous', 'src/shared/carte-du-prochain-rituel-pur.ts',
    "if (!e.valide) return { etat: { ...e, place: g.place, modif: false, pied: 'rien' }, effets: [] };", "if (!e.valide) return { etat: { ...e, place: g.place, valide: true, rdvId: 'p', modif: false, pied: 'rien' }, effets: [{ genre: 'poser', id: 'p', place: g.place }] };"],
  ['changer de place pose un second rendez-vous', 'src/shared/carte-du-prochain-rituel-pur.ts',
    "return { etat: { ...e, place: g.place, modif: false }, effets: [{ genre: 'deplacer', rdvId: e.rdvId, place: g.place }] };",
    "return { etat: { ...e, place: g.place, modif: false, rdvId: g.id }, effets: [{ genre: 'poser', id: g.id, place: g.place }] };"],
  ['terminer ne leve pas la confirmation', 'src/apps/trone/routes/vente/SonProchainRituel.tsx',
    "    } else if (f.genre === 'confirmer') {\n      leveLaConfirmation(f.rdvId);\n", "    } else if (f.genre === 'confirmer') {\n"],
  ['terminer sans valider ferme sans demander', 'src/shared/carte-du-prochain-rituel-pur.ts',
    "if (!e.valide && e.place && !e.retire) return { etat: { ...e, pied: 'demande-fin' }, effets: [] };", ''],
  ['le rendez-vous deja la ne se montre pas', 'src/apps/trone/routes/vente/SonProchainRituel.tsx',
    '    deja: dejaPose ? { id: dejaPose.id, iso: dejaPose.date, heure: dejaPose.time } : null,\n', '    deja: null,\n'],
  /* La date choisie est celle qui se pose (20 novembre 2026). */
  ['la bande ne fait qu allumer le jour', 'src/apps/trone/routes/vente/SonProchainRituel.tsx',
    'onClick={() => { setJourChoisi(iso); choisitLeJour(iso, { resteOuvert: true }); }}', 'onClick={() => setJourChoisi(iso)}'],
  ['le jour choisi ferme passe au suivant sans le dire', 'src/shared/rendez-vous-suggere-pur.ts',
    "  if (p.ferme) return { iso: o.iso, manque: 'ferme' };\n",
    "  if (p.ferme) { const s = laPlaceDeLaPuce({ vise: o.iso, aujourdhui: o.aujourdhui, placesDe: o.placesDe, heureHabituelle: o.heureHabituelle }); if (s) return s; }\n"],
];

if (prouve) {
  const md5 = (f) => createHash('md5').update(readFileSync(path.join(racine, f))).digest('hex');
  const lance = (dossier) => spawnSync(process.execPath, [path.join(racine, 'scripts', 'banc-c-est-regle.mjs'), dossier], { cwd: racine, encoding: 'utf8', timeout: 600000 });
  /* Le défaut de ce poste (voir banc-la-piece-reprise) : esbuild ne peut pas
     effacer son fichier temporaire ; on le fait passer par son canal. Vite se
     trouve par npx (un worktree n'a pas ses node_modules). */
  const prechargement = path.join(tmpdir(), `banc-c-est-regle-sans-fichier-${process.pid}.mjs`);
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
  process.on('exit', () => { try { rmSync(prechargement, { force: true }); } catch { /* deja parti */ } });
  const construis = (dossier) => {
    const r = spawnSync(`npx vite build --outDir "${dossier}" --emptyOutDir --logLevel error`, {
      cwd: racine, encoding: 'utf8', timeout: 600000, shell: true,
      env: { ...process.env, VITE_APPS: 'trone', VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${pathToFileURL(prechargement).href}`.trim() },
    });
    if (r.status !== 0) throw new Error(`construction ratee : ${(r.stderr || r.stdout || '').slice(0, 400)}`);
    /* Jamais un Trône branché sur la vraie base pendant un banc. */
    const assets = path.join(dossier, 'assets');
    const branche = readdirSync(assets).some((f) => f.endsWith('.js') && /\.supabase\.co/.test(readFileSync(path.join(assets, f), 'utf8')));
    if (branche) throw new Error('la construction porte une adresse Supabase : banc arrete');
  };
  const propre = lance(construit);
  if (propre.status !== 0) { console.log('Le banc ne passe pas sur le code propre :'); console.log(propre.stdout); process.exit(1); }
  console.log('Code propre : le banc passe.');
  const fichiers = [...new Set(PANNES.map((p) => p[1]))];
  const avant = Object.fromEntries(fichiers.map((f) => [f, md5(f)]));
  const gardes = Object.fromEntries(fichiers.map((f) => [f, readFileSync(path.join(racine, f))]));
  const dossier = mkdtempSync(path.join(tmpdir(), 'banc-c-est-regle-panne-'));
  let muettes = 0;
  try {
    for (const [nom, fichier, a, b] of PANNES) {
      const brut = gardes[fichier].toString('utf8');
      const crlf = brut.includes('\r\n');
      const texte = brut.replace(/\r\n/g, '\n');
      if (texte.split(a).length !== 2) { console.log(`INTROUVABLE ${nom}`); muettes++; continue; }
      const casse = texte.replace(a, b);
      writeFileSync(path.join(racine, fichier), crlf ? casse.replace(/\n/g, '\r\n') : casse);
      try {
        construis(dossier);
      } finally {
        writeFileSync(path.join(racine, fichier), gardes[fichier]);
      }
      const r = lance(dossier);
      const cris = (r.stdout || '').split(/\r?\n/).filter((l) => l.startsWith('ECHEC')).length;
      if (r.status === 0) { console.log(`MUETTE ${nom}`); muettes++; } else console.log(`CRIE  ${nom} (${cris} controle${cris > 1 ? 's' : ''} en echec)`);
    }
  } finally {
    for (const f of fichiers) writeFileSync(path.join(racine, f), gardes[f]);
    rmSync(dossier, { recursive: true, force: true });
  }
  const intacts = fichiers.every((f) => md5(f) === avant[f]);
  console.log(intacts ? 'Fichiers rendus a l identique.' : 'ATTENTION : un fichier n est pas revenu a l identique.');
  console.log(muettes === 0 && intacts ? `\nLa preuve tient : ${PANNES.length} fautes, le banc crie a chacune.` : `\n${muettes} faute(s) sans cri.`);
  process.exit(muettes === 0 && intacts ? 0 : 1);
}

/* ══ LE BANC ══ */
if (!existsSync(path.join(construit, 'trone.html'))) {
  console.error(`Pas de Trône construit dans ${construit}. Voir l'en-tete du script.`);
  process.exit(2);
}
if (captures) mkdirSync(captures, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const serveur = createServer((req, res) => {
  let f = path.join(construit, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(path.resolve(construit)) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
const port = serveur.address().port;
/* LE PORT, CHOISI PAR CHROME ET LU DANS SON PROFIL (modèle banc-la-caisse-simplifiee) :
   deux sessions qui tirent un port au hasard pilotaient parfois le Chrome l'une de l'autre. */
const profil = mkdtempSync(path.join(tmpdir(), 'banc-c-est-regle-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--user-data-dir=${profil}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
const attend = (ms) => new Promise((r) => setTimeout(r, ms));
let cible;
let dbg = 0;
for (let i = 0; i < 60 && !cible; i++) {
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
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && enCours.has(m.id)) { enCours.get(m.id)(m); enCours.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') erreurs.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text);
});
const cdp = (method, params = {}) => new Promise((r) => { const n = ++id; enCours.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evalue = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

let ko = 0;
/* La console Windows parle cp1252 : tout ce qui sort est ramené à l'ASCII. */
const ascii = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const dit = (nom, ok, detail) => { if (!ok) ko++; console.log(ascii(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${detail !== undefined ? ' -> ' + detail : ''}`)); };
const modale = `document.querySelector('.mnd-modal')`;
const clique = (selecteur, texte, dans = 'document') => evalue(`(() => {
  const b = [...(${dans})?.querySelectorAll(${JSON.stringify(selecteur)}) ?? []].find((x) => x.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(texte)}) && !x.disabled);
  if (b) b.click();
  return !!b;
})()`);
const lis = (cle) => evalue(`JSON.parse(localStorage.getItem(${JSON.stringify(cle)}) || 'null')`);
const texte = (selecteur) => evalue(`(document.querySelector(${JSON.stringify(selecteur)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
const capture = async (nom, l, h, mobile) => {
  if (!captures) return;
  await cdp('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await attend(600);
  const img = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(captures, `${nom}.png`), Buffer.from(img.result.data, 'base64'));
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await attend(400);
};

/* LA MAISON D'EXEMPLE — fictive : deux fauteuils, Expert et Team, un tiroir,
   deux gestes (28 000 F, 1 h 30). Chaque tête vient toutes les quatre
   semaines, le même jour de la semaine qu'aujourd'hui, à son heure. */
const pad = (n) => String(n).padStart(2, '0');
const isoDe = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/* Le jour du banc se fige au départ : un passage qui franchit minuit ne fait pas glisser ses attendus. */
const DEPART = new Date();
const jourPlus = (n) => { const d = new Date(DEPART); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return isoDe(d); };
const AUJ = jourPlus(0);
/* UN DIMANCHE, LA MAISON EST FERMÉE (heures par défaut) : passé un dimanche
   (15 novembre 2026), quatre semaines tombent un dimanche et la carte propose
   le lundi. Les attendus suivent le premier jour ouvert. */
const ouvertDes = (n) => { const iso = jourPlus(n); return new Date(`${iso}T12:00:00`).getDay() === 0 ? jourPlus(n + 1) : iso; };
const GESTES = ['sv-souffle', 'sv-reprise'];
const tete = (cid, nom, civilite, phone) => ({ id: cid, branchId: 'maison', name: nom, phone, city: '', persona: '', since: '2026-01-10', segments: [], ...(civilite ? { civilite } : {}) });
const sesVenues = (cid, heure) => [84, 56, 28].map((n) => ({ id: `${cid}-h${n}`, branchId: 'maison', clientId: cid, serviceIds: GESTES, date: jourPlus(-n), time: heure, status: 'honoré', master: 'Expert', priceXof: 28000 }));
const duJour = (cid, heure) => ({ id: `rdv-${cid}`, branchId: 'maison', clientId: cid, serviceIds: GESTES, date: AUJ, time: heure, status: 'confirmé', master: 'Expert' });
const TETES = [
  ['cl-ak', 'Awa K.', 'madame', '10:00', '0100000061'],
  ['cl-cf', 'Chloé F.', null, '10:00', '0100000062'],
  ['cl-bd', 'Bénédicte D.', null, '09:00', '0100000063'],
  ['cl-de', 'Danielle E.', null, '15:00', '0100000064'],
  ['cl-eg', 'Eva G.', null, '12:00', '0100000065'],
  ['cl-fh', 'Fanta H.', null, '16:30', '0100000066'],
  ['cl-gi', 'Grâce I.', null, '14:00', '0100000067'],
];
const SEMENCE = {
  'trone::mnd_branches': [{ id: 'maison', name: 'Maison du banc', city: 'Cotonou', country: 'Bénin', dial: '+229', currency: 'XOF', address: '', seats: 2, masters: ['Expert', 'Team'], masterParDefaut: 'Expert', status: 'active', flagship: true }],
  'trone::mnd_current_branch': 'maison',
  'trone::mnd_cashboxes': [
    { id: 'cb-t', branchId: 'maison', name: 'Terrasse · Tiroir espèces', sub: 'Espèces du comptoir', glyph: '◈', openingXof: 0, role: 'terrasse', equipe: true },
  ],
  'trone::mnd_staff': [{ id: 'st-a', branchId: 'maison', name: 'Expert', role: 'Maître', partPourboire: 1, auFauteuil: true }],
  'trone::mnd_catalog_services': [
    { id: 'sv-souffle', categoryId: '', name: 'Souffle du banc', palier: 'Fondation', priceXof: 8000, durationMin: 30, hidePrice: false, sessions: 1, order: 1 },
    { id: 'sv-reprise', categoryId: '', name: 'Reprise du banc', palier: 'Fondation', priceXof: 20000, durationMin: 60, hidePrice: false, sessions: 1, order: 2 },
  ],
  'trone::mnd_clients': TETES.map(([cid, nom, civ, , tel]) => tete(cid, nom, civ, tel)),
  'trone::mnd_appointments': [
    ...TETES.flatMap(([cid, , , h]) => [...sesVenues(cid, h), duJour(cid, h)]),
    /* C. Son prochain rendez-vous, pris dans Ma Couronne le 20 octobre 2026. */
    { id: 'bd-deja', branchId: 'maison', clientId: 'cl-bd', serviceIds: GESTES, date: jourPlus(20), time: '11:00', status: 'confirmé', master: 'Expert', source: 'couronne', creeLe: '2026-10-20T09:00:00.000Z', priceXof: 28000 },
    /* D. Les deux fauteuils pris à son heure, le jour de son rythme. */
    { id: 'pris-1', branchId: 'maison', clientId: 'cl-x1', serviceIds: GESTES, date: ouvertDes(28), time: '15:00', status: 'confirmé', master: 'Expert' },
    { id: 'pris-2', branchId: 'maison', clientId: 'cl-x2', serviceIds: GESTES, date: ouvertDes(28), time: '15:00', status: 'confirmé', master: 'Team' },
  ],
  'trone::mnd_invoices': [],
  'trone::mnd_payment_methods': ['MTN MoMo', 'Espèces', 'Carte', 'Chèque'],
};
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (!sessionStorage.getItem('banc_seme')) { sessionStorage.setItem('banc_seme', '1'); localStorage.setItem('mnd_reset_v5', '1'); for (const [k, v] of Object.entries(${JSON.stringify(SEMENCE)})) localStorage.setItem(k, JSON.stringify(v)); } } catch (e) {}` });

/* ══ LES PARCOURS, DANS LA VENTE (Portes, V7) ══
   « Encaisser » au Carnet ouvre la vente de la Caisse ; on y prend les
   espèces, on encaisse, et « Encaissé » porte la carte du prochain rituel. */
const ICI = '.trv-reussite';
const attendQue = async (expr, ms = 9000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await evalue(expr)) return true; await attend(250); } return false; };
const ouvreLaVente = async (q, heure) => {
  /* La recherche du Carnet se lit à son ouverture : on recharge la page. */
  await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/trone.html#/carnet?q=${encodeURIComponent(q)}` });
  await attend(1500);
  await cdp('Page.reload', { ignoreCache: false });
  await attend(7000);
  /* La pastille du statut ouvre le menu du rendez-vous : celui du jour, à son heure, « confirmé ». */
  const points = await evalue(`(() => { const l = [...document.querySelectorAll('.trc-rdv')].find((r) => r.querySelector('.trc-time')?.textContent.trim() === ${JSON.stringify(heure)} && r.querySelector('.trc-statut')?.textContent.trim().startsWith('confirmé')); const b = l?.querySelector('.trc-statut'); if (b) b.click(); return !!b; })()`);
  await attend(400);
  const enc = await clique('.trc-menu button', 'Encaisser');
  const vente = await attendQue(`location.hash.startsWith('#/caisse') && !!document.querySelector('.trv-ticket__pied')`);
  await attend(1500);
  return points && enc && vente && !(await evalue(`!!${modale}`));
};
const encaisse = async () => {
  const moyen = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-paiement__tuiles .trv-pay')].find((x) => x.querySelector('.n')?.textContent === 'Espèces'); if (b) b.click(); return !!b; })()`);
  await attend(600);
  /* Hors ligne, le poste ne sait pas qui encaisse (P2) : la main le touche. */
  await evalue(`(() => { const b = [...document.querySelectorAll('[data-caisse="qui-encaisse"] button')].find((x) => x.textContent.trim() === 'Expert'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); return true; })()`);
  await attend(500);
  const ok = await evalue(`(() => { const b = [...document.querySelectorAll('.trv-ticket__pied button')].find((x) => /^Encaisser 28/.test(x.textContent.replace(/[\\u00a0\\u202f]/g, ' ').trim()) && !x.disabled); if (b) b.click(); return !!b; })()`);
  /* La garde de la vente relit le serveur avant d'écrire ; hors ligne, elle le dit et écrit. */
  const fait = await attendQue(`!!document.querySelector('.trv-reussite__montant')`, 12000);
  await attend(1200);
  return moyen && ok && fait;
};
const boutonDuPied = () => evalue(`([...document.querySelectorAll('.trv-ticket__pied button')].map((b) => b.textContent.replace(/[\\u00a0\\u202f]/g, ' ').replace(/\\s+/g, ' ').trim())[0] ?? '')`);
const sesRdv = async (cid) => ((await lis('trone::mnd_appointments')) ?? []).filter((a) => a.clientId === cid && a.date > AUJ);
const pastille = () => texte(`${ICI} .trv-prochain__pastille`);
const enGrand = () => texte(`${ICI} .trv-prochain__date`);
const piedDit = () => texte(`${ICI} .trv-prochain__pied`);
const boutonDeLaVente = () => texte(`${ICI} .trv-reussite__boutons button`);
const venteOuverte = () => evalue(`!!document.querySelector(${JSON.stringify(ICI)})`);
const toastDit = () => evalue(`([...document.querySelectorAll('.mnd-toast')].pop()?.textContent || '').replace(/\\s+/g, ' ').trim()`);
const ditLeJour = (iso) => evalue(`(() => { const s = new Date('${iso}T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); })()`);
const ditLong = async (iso) => { const s = await ditLeJour(iso); return s.charAt(0).toLowerCase() + s.slice(1); };
/* Le bouton de la vente (« Retour au Carnet ») termine la carte, comme « Terminer » le faisait. */
const termineLaVente = async () => { const ok = await evalue(`(() => { const b = document.querySelector(${JSON.stringify(`${ICI} .trv-reussite__boutons button`)}); if (b) b.click(); return !!b; })()`); await attend(1200); return ok; };
const auPied = async (libelle) => { const ok = await clique(`${ICI} .trv-prochain__pied button`, libelle); await attend(1000); return ok; };
/* Le champ « Ou choisir une date », rempli comme le calendrier du téléphone le remplit. */
const choisitLaDate = (iso) => evalue(`(() => {
  const i = document.querySelector('${ICI} .trv-prochain__date-libre input[type="date"]');
  if (!i) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '${iso}');
  i.dispatchEvent(new Event('input', { bubbles: true }));
  i.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

/* ── A. ENCAISSER DANS LA VENTE, LA CARTE DANS « ENCAISSÉ » ── */
dit('le Carnet ouvre la VENTE d Awa K., pas une fenetre', await ouvreLaVente('Awa', '10:00'));
dit('le bouton de la vente dit 28 000 F', /^Encaisser 28 000 F$/u.test(await boutonDuPied()), await boutonDuPied());
dit('elle règle ses 28 000 F en espèces', await encaisse());
dit('« Encaissé » : 28 000 F', (await texte(`${ICI} .trv-reussite__coche`)) === 'Encaissé' && /28\s?000\s?F/u.test(await texte(`${ICI} .trv-reussite__montant`)), await texte(`${ICI} .trv-reussite__montant`));
dit('la carte est à valider, rien de posé', (await pastille()) === 'À valider' && (await sesRdv('cl-ak')).length === 0, await pastille());
const saDate = await ditLeJour(ouvertDes(28));
dit('la date en grand, avec son année : quatre semaines, son jour', (await enGrand()) === saDate, `${await enGrand()} / ${saDate}`);
dit('l heure, la durée, son maître', (await texte(`${ICI} .trv-prochain__heure`)) === '10 h · 1 h 30 · avec Expert', await texte(`${ICI} .trv-prochain__heure`));
const puces = await evalue(`[...document.querySelectorAll('${ICI} .trv-prochain__puce')].map((b) => ({ n: b.dataset.semaines, on: b.getAttribute('aria-pressed'), rythme: !!b.querySelector('.est-rythme') }))`);
dit('six puces 3, 4, 5, 6, 8, 12 semaines, la sienne marquée et enfoncée', JSON.stringify(puces.map((x) => x.n)) === '["3","4","5","6","8","12"]' && puces.find((x) => x.n === '4')?.rythme && puces.find((x) => x.n === '4')?.on === 'true', JSON.stringify(puces));
dit('« Ou choisir une date » est là', await evalue(`!!document.querySelector('${ICI} .trv-prochain__date-libre input[type="date"]')`));
const qui = await evalue(`[...document.querySelectorAll('${ICI} .trv-prochain__choix')].map((l) => ({ t: l.querySelector('b')?.textContent, on: l.querySelector('input')?.checked }))`);
dit('« Suggéré par la Maison » d office, « Elle l’a choisi avec nous » à côté', JSON.stringify(qui) === JSON.stringify([{ t: 'Suggéré par la Maison', on: true }, { t: 'Elle l’a choisi avec nous', on: false }]), JSON.stringify(qui));
const bulle0 = await texte(`${ICI} .trv-prochain__bulle`);
dit('ce qu elle reçoit en terminant : la proposition, et ses deux boutons', bulle0.startsWith(`Bonjour Mme Awa, merci pour votre visite. Pour garder le rythme de vos locks, nous vous proposons votre prochain rituel le ${saDate.charAt(0).toLowerCase()}${saDate.slice(1)} à 10 h : Souffle du banc et Reprise du banc.`) && bulle0.includes('Je confirme') && bulle0.includes('Un autre moment'), bulle0.slice(0, 200));
dit('le pied dit que rien n est posé tant qu on ne valide pas', (await piedDit()) === 'Rien n’est posé tant que vous ne le validez pas.', await piedDit());
dit('le bouton de la vente dit le retour au Carnet', (await boutonDeLaVente()).startsWith('Retour'), await boutonDeLaVente());
await capture('encaisse-la-carte', 1280, 900, false);

dit('la puce « 6 sem. » change la date montrée', await clique(`${ICI} .trv-prochain__puce`, '6 sem.'));
await attend(600);
dit('... six semaines, et toujours rien de posé', (await enGrand()) === await ditLeJour(ouvertDes(42)) && (await sesRdv('cl-ak')).length === 0, `${await enGrand()} · ${(await sesRdv('cl-ak')).length}`);
dit('« Valider ce rendez-vous »', await clique(`${ICI} .trv-prochain__valider`, 'Valider ce rendez-vous'));
await attend(800);
let poses = await sesRdv('cl-ak');
let p = poses[0];
dit('un rendez-vous et un seul est posé, à la date montrée', poses.length === 1 && p?.date === ouvertDes(42) && p?.time === '10:00', JSON.stringify(poses.map((a) => `${a.date} ${a.time}`)));
dit('posé confirmé, SUGGÉRÉ, relié à son rituel, sans confirmation tant que l écran est ouvert', p?.status === 'confirmé' && !!p?.suggereLe && p?.repriseDe === 'rdv-cl-ak' && p?.sansConfirmation === true && p?.priceXof === 28000,
  JSON.stringify({ s: p?.status, sug: !!p?.suggereLe, de: p?.repriseDe, sans: p?.sansConfirmation }));
dit('la pastille dit « Suggéré · changé »', (await pastille()) === 'Suggéré · changé', await pastille());
dit('« Elle l’a choisi avec nous » retire la marque', await evalue(`(() => { const i = [...document.querySelectorAll('${ICI} .trv-prochain__choix input')][1]; if (i) i.click(); return !!i; })()`));
await attend(700);
p = (await sesRdv('cl-ak'))[0];
dit('... plus de suggestion, la pastille dit « Confirmé · changé », l aperçu dit la confirmation', !p?.suggereLe && (await pastille()) === 'Confirmé · changé' && (await texte(`${ICI} .trv-prochain__bulle`)).startsWith('Bonjour Mme Awa, c\'est confirmé'), `${!!p?.suggereLe} · ${await pastille()}`);
dit('« Suggéré par la Maison » la remet', await evalue(`(() => { const i = [...document.querySelectorAll('${ICI} .trv-prochain__choix input')][0]; if (i) i.click(); return !!i; })()`));
await attend(700);
dit('... la marque revient', !!(await sesRdv('cl-ak'))[0]?.suggereLe);
dit('la puce « 4 sem. » déplace le même rendez-vous', await clique(`${ICI} .trv-prochain__puce`, '4 sem.'));
await attend(900);
poses = await sesRdv('cl-ak');
p = poses[0];
dit('... un seul, à quatre semaines, toujours sans confirmation', poses.length === 1 && p?.date === ouvertDes(28) && p?.sansConfirmation === true && (await pastille()) === 'Suggéré', JSON.stringify(poses.map((a) => `${a.date} ${a.sansConfirmation}`)));
dit('le bouton de la vente termine la carte', await termineLaVente());
p = (await sesRdv('cl-ak'))[0];
dit('il lève le drapeau : la proposition part une fois, suggérée', !!p && !('sansConfirmation' in p) && !!p.suggereLe && p.date === ouvertDes(28), JSON.stringify({ sans: p?.sansConfirmation, sug: !!p?.suggereLe, date: p?.date }));
dit('la vente revient au Carnet, et dit la proposition', !(await venteOuverte()) && (await evalue('location.hash')).startsWith('#/carnet') && (await toastDit()).startsWith('Fenêtre fermée. La proposition part vers Awa K. :'), await toastDit());

/* ── B. TERMINER SANS VALIDER FAIT DEMANDER ── */
dit('le Carnet ouvre la vente de Chloé F.', await ouvreLaVente('Chloé', '10:00'));
dit('elle règle', await encaisse());
dit('le bouton de la vente, sans rien valider : la carte demande', (await termineLaVente()) && (await venteOuverte()) && (await texte(`${ICI} .trv-prochain__question`)).startsWith('Le rendez-vous du ') && (await texte(`${ICI} .trv-prochain__question`)).includes('n’est pas validé.'), await texte(`${ICI} .trv-prochain__question`));
dit('« Terminer sans rendez-vous »', await auPied('Terminer sans rendez-vous'));
dit('... la vente se ferme, aucun rendez-vous, aucun message', !(await venteOuverte()) && (await sesRdv('cl-cf')).length === 0 && (await toastDit()).startsWith('Fenêtre fermée sans prochain rendez-vous, aucun message.'), await toastDit());

/* ── C. UN RENDEZ-VOUS DÉJÀ LÀ SE MONTRE ── */
dit('le Carnet ouvre la vente de Bénédicte D.', await ouvreLaVente('Bénédicte', '09:00'));
dit('elle règle', await encaisse());
dit('son rendez-vous déjà posé se montre, confirmé, en grand', (await pastille()) === 'Confirmé' && (await enGrand()) === await ditLeJour(jourPlus(20)), `${await pastille()} · ${await enGrand()}`);
dit('... il dit d où il vient', (await texte(`${ICI} .trv-prochain__verifie`)).includes('Posé le 20 octobre 2026 depuis Ma Couronne, confirmé.'), await texte(`${ICI} .trv-prochain__verifie`));
dit('... ni puces, ni « Qui a choisi », ni « Valider »', !(await evalue(`!!document.querySelector('${ICI} .trv-prochain__puce, ${ICI} .trv-prochain__choix, ${ICI} .trv-prochain__valider')`)));
dit('... « Ce qu elle reçoit » : rien de plus', (await texte(`${ICI} .trv-prochain__quand`)).startsWith('Rien de plus'));
dit('le bouton de la vente ferme', await termineLaVente());
const bd = await sesRdv('cl-bd');
dit('... rien de plus créé, rien de reconfirmé', bd.length === 1 && bd[0].id === 'bd-deja' && !('sansConfirmation' in bd[0]) && !bd[0].suggereLe && !(await venteOuverte()), JSON.stringify(bd.map((a) => a.id)));

/* ── D. SON HEURE PRISE ; LA DATE CHOISIE ; « LE VALIDER ET TERMINER » ── */
dit('le Carnet ouvre la vente de Danielle E.', await ouvreLaVente('Danielle', '15:00'));
dit('elle règle', await encaisse());
const heureD = await texte(`${ICI} .trv-prochain__heure`);
dit('son heure prise : le même jour, l heure libre la plus proche', (await enGrand()) === await ditLeJour(ouvertDes(28)) && !heureD.startsWith('15 h ·'), `${await enGrand()} · ${heureD}`);
dit('... et l écran le dit', /^!s?15 h est déjà prise chez Expert ce \S+-là : proposé à \d{1,2} h( \d{2})?, l’heure libre la plus proche\.$/u.test(await texte(`${ICI} .trv-prochain__verifie`)), await texte(`${ICI} .trv-prochain__verifie`));

/* LA DATE CHOISIE EST CELLE QUI SE POSE (20 novembre 2026). */
const dateD = await enGrand();
const heureD0 = await texte(`${ICI} .trv-prochain__heure`);
dit('« Changer la date ou l’heure »', await clique(`${ICI} .trv-prochain__bouton`, 'Changer la date ou l’heure'));
await attend(400);
dit('« Une autre date » ouvre la bande des jours', await clique(`${ICI} .trv-prochain__lien`, 'Une autre date'));
await attend(500);
const autreJour = await evalue(`(() => { const b = [...document.querySelectorAll('${ICI} .trv-prochain__jour')].find((x) => x.getAttribute('aria-pressed') !== 'true'); if (!b) return null; b.click(); return b.dataset.iso; })()`);
await attend(700);
dit('un jour touché dans la bande devient la date en grand, rien de posé', !!autreJour && (await enGrand()) === await ditLeJour(autreJour) && (await sesRdv('cl-de')).length === 0, `${autreJour} -> ${await enGrand()}`);
dit('... le jour touché reste allumé', await evalue(`document.querySelector('${ICI} .trv-prochain__jour[data-iso="${autreJour}"]')?.getAttribute('aria-pressed') === 'true'`));
dit('« Garder ce rendez-vous » referme la bande', await clique(`${ICI} .trv-prochain__bouton`, 'Garder ce rendez-vous'));
await attend(400);
dit('« Revenir à la proposition »', await clique(`${ICI} .trv-prochain__lien`, 'Revenir à la proposition'));
await attend(500);
dit('... la date et l heure d office reviennent', (await enGrand()) === dateD && (await texte(`${ICI} .trv-prochain__heure`)) === heureD0, `${await enGrand()} · ${await texte(`${ICI} .trv-prochain__heure`)}`);
let nDim = 29;
while (new Date(`${jourPlus(nDim)}T12:00:00`).getDay() !== 0) nDim += 1;
const dimanche = jourPlus(nDim);
const mardiApres = jourPlus(nDim + 2);
dit('« Ou choisir une date » : un dimanche, jour fermé', await choisitLaDate(dimanche));
await attend(700);
dit('... la date en grand ne bouge pas, rien de posé', (await enGrand()) === dateD && (await sesRdv('cl-de')).length === 0, await enGrand());
const alerteD = await texte(`${ICI} .trv-prochain__jour-sans-place`);
dit('... l écran dit que ce jour est fermé, et où la carte reste', alerteD.startsWith(`La Maison est fermée le ${await ditLong(dimanche)}`) && alerteD.includes('la date n’a pas changé'), alerteD.slice(0, 160));
dit('... il offre le jour suivant et la pose quand même, sans rien choisir seul', (await evalue(`[...document.querySelectorAll('${ICI} .trv-prochain__jour-sans-place button')].map((b) => b.textContent.trim().split(' ')[0]).join('|')`)) === 'Prendre|Le', await evalue(`[...document.querySelectorAll('${ICI} .trv-prochain__jour-sans-place button')].map((b) => b.textContent.trim()).join(' | ')`));
dit('... et le champ ne montre pas un jour que la carte ne porte pas', (await evalue(`document.querySelector('${ICI} .trv-prochain__date-libre input')?.value`)) === '', await evalue(`document.querySelector('${ICI} .trv-prochain__date-libre input')?.value`));
dit('« Ou choisir une date » : un mardi ouvert', await choisitLaDate(mardiApres));
await attend(700);
dit('... c est ce jour-là, exactement, qui passe en grand', (await enGrand()) === await ditLeJour(mardiApres) && !(await evalue(`!!document.querySelector('${ICI} .trv-prochain__jour-sans-place')`)), await enGrand());
dit('... et le champ le montre', (await evalue(`document.querySelector('${ICI} .trv-prochain__date-libre input')?.value`)) === mardiApres, await evalue(`document.querySelector('${ICI} .trv-prochain__date-libre input')?.value`));
dit('« Revenir à la proposition » encore', await clique(`${ICI} .trv-prochain__lien`, 'Revenir à la proposition'));
await attend(500);
dit('... la date d office revient', (await enGrand()) === dateD, await enGrand());
dit('« Elle l’a choisi avec nous »', await evalue(`(() => { const i = [...document.querySelectorAll('${ICI} .trv-prochain__choix input')][1]; if (i) i.click(); return !!i; })()`));
await attend(500);
dit('... l aperçu dit la confirmation à venir', (await texte(`${ICI} .trv-prochain__quand`)).startsWith('Rien tant que'), await texte(`${ICI} .trv-prochain__quand`));
dit('le bouton de la vente, sans valider : la carte demande', (await termineLaVente()) && (await texte(`${ICI} .trv-prochain__question`)).includes('n’est pas validé.'), await texte(`${ICI} .trv-prochain__question`));
dit('« Le valider et terminer »', await auPied('Le valider et terminer'));
const de = await sesRdv('cl-de');
dit('... posé et confirmé d un geste, sans marque de suggestion, la vente fermée', de.length === 1 && !('sansConfirmation' in de[0]) && !de[0].suggereLe && de[0].date === ouvertDes(28) && !(await venteOuverte()), JSON.stringify(de.map((a) => `${a.date} ${a.time} ${a.sansConfirmation} ${a.suggereLe}`)));
dit('... et dit la confirmation', (await toastDit()).startsWith('Fenêtre fermée. La confirmation part vers Danielle E. :'), await toastDit());

/* ── E. « PAS DE PROCHAIN RENDEZ-VOUS » ── */
dit('le Carnet ouvre la vente d Eva G.', await ouvreLaVente('Eva', '12:00'));
dit('elle règle, et la carte se valide', (await encaisse()) && (await clique(`${ICI} .trv-prochain__valider`, 'Valider ce rendez-vous')));
await attend(700);
dit('... posé, suggéré', (await sesRdv('cl-eg')).length === 1 && !!(await sesRdv('cl-eg'))[0]?.suggereLe);
dit('« Pas de prochain rendez-vous » se demande dans le pied', (await auPied('Pas de prochain rendez-vous')) && (await piedDit()).startsWith('Retirer le rendez-vous du '), await piedDit());
dit('« Retirer »', await auPied('Retirer'));
dit('... le rendez-vous s efface, rien ne part ; la carte le dit', (await sesRdv('cl-eg')).length === 0 && (await enGrand()) === 'Pas de prochain rendez-vous' && (await pastille()) === 'Aucun', `${(await sesRdv('cl-eg')).length} · ${await enGrand()}`);
const eva = ((await lis('trone::mnd_appointments')) ?? []).find((a) => a.id === 'rdv-cl-eg');
dit('... son rituel garde la marque d une suite retirée', eva?.repriseRetiree === true);
dit('le bouton de la vente ferme sans rien poser', (await termineLaVente()) && !(await venteOuverte()) && (await sesRdv('cl-eg')).length === 0);

/* ── G. « HONORÉ » AU CARNET, SANS ENCAISSER (la fenêtre du prochain rituel, inchangée) ── */
const pastilleM = () => texte('.mnd-modal .trv-prochain__pastille');
await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/trone.html#/carnet?q=${encodeURIComponent('Grâce')}` });
await attend(1500);
await cdp('Page.reload', { ignoreCache: false });
await attend(7000);
dit('au Carnet, « Honoré » d un toucher sur son rituel du jour', await evalue(`(() => { const l = [...document.querySelectorAll('.trc-rdv')].find((r) => r.querySelector('.trc-time')?.textContent.trim() === '14:00'); const b = l?.querySelector('.trc-vite--oui'); if (b) b.click(); return !!b; })()`));
await attend(1200);
dit('... la même carte s ouvre, proposée, rien de posé', (await texte('.mnd-modal__title')) === 'Son prochain rituel' && (await pastilleM()) === 'À valider' && (await sesRdv('cl-gi')).length === 0, `${await texte('.mnd-modal__title')} · ${await pastilleM()}`);
dit('... sa date en grand, et les puces', (await texte('.mnd-modal .trv-prochain__date')) === await ditLeJour(ouvertDes(28)) && (await evalue(`document.querySelectorAll('.mnd-modal .trv-prochain__puce').length`)) === 6, await texte('.mnd-modal .trv-prochain__date'));
await capture('carnet-honore-carte', 1280, 900, false);
dit('« Valider ce rendez-vous »', await clique('.mnd-modal .trv-prochain__valider', 'Valider ce rendez-vous'));
await attend(800);
const gi = await sesRdv('cl-gi');
dit('... posé sans confirmation, suggéré, relié à son rituel', gi.length === 1 && gi[0].sansConfirmation === true && !!gi[0].suggereLe && gi[0].repriseDe === 'rdv-cl-gi' && (await pastilleM()) === 'Suggéré', JSON.stringify(gi.map((a) => `${a.date} ${a.sansConfirmation} ${a.repriseDe}`)));
dit('« Terminer » : la proposition une fois, la fenêtre fermée', (await clique('.mnd-modal .trv-regle__terminer', 'Terminer')) && (await attend(900), true) && !('sansConfirmation' in ((await sesRdv('cl-gi'))[0] ?? { sansConfirmation: 1 })) && !(await evalue(`!!${modale}`)));

/* ── H. AU CARNET, LA SUGGESTION SE VOIT ET SE CONFIRME ── */
await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/trone.html#/carnet?q=${encodeURIComponent('Awa')}` });
await attend(1500);
await cdp('Page.reload', { ignoreCache: false });
await attend(7000);
const ligneAwa = `[...document.querySelectorAll('.trc-rdv')].find((r) => r.textContent.includes('Suggéré'))`;
dit('au Carnet, sa suggestion porte le badge « Suggéré »', await evalue(`!!${ligneAwa}`));
/* L'EN-TÊTE EN UNE LIGNE (16 décembre 2026) : la fenêtre du rendez-vous dit
   « Suggéré », l'état en quelques mots et « Elle a dit oui », sans la phrase
   longue (elle reste au survol). */
await evalue(`${ligneAwa}?.querySelector('.trc-rdv__heure')?.click()`);
await attend(1200);
const etatDeLaFenetre = await evalue(`(() => {
  const e = document.querySelector('.mnd-modal .tr-rdv-tete .tr-rdv-etat');
  return e ? { pastille: e.querySelector('.tr-rdv-etat__pastille')?.textContent, dit: e.querySelector('.tr-rdv-etat__dit')?.textContent, geste: e.querySelector('.tr-rdv-etat__geste')?.textContent, longue: /elle ne l.a pas encore confirm|rien ne s.efface seul/.test(document.querySelector('.mnd-modal').textContent), survol: /La place est tenue/.test(e.title) } : null;
})()`);
dit('la fenêtre du rendez-vous : « Suggéré », en bref, « Elle a dit oui », plus de phrase longue (au survol seulement)',
  etatDeLaFenetre?.pastille === 'Suggéré' && /^Sans réponse/.test(etatDeLaFenetre?.dit ?? '') && etatDeLaFenetre?.geste === 'Elle a dit oui' && !etatDeLaFenetre?.longue && etatDeLaFenetre?.survol,
  JSON.stringify(etatDeLaFenetre));
await capture('carnet-fenetre-suggeree', 1280, 900, false);
await evalue(`document.querySelector('.mnd-modal [aria-label="Fermer"]')?.click()`);
await attend(700);
dit('« Elle a dit oui » au menu du statut', await evalue(`(() => { const b = ${ligneAwa}?.querySelector('.trc-statut'); if (b) b.click(); return !!b; })()`) && (await clique('.trc-menu button', 'Elle a dit oui')));
await attend(900);
p = (await sesRdv('cl-ak'))[0];
dit('... son oui est noté par le comptoir, le badge s en va', !!p?.confirmeeParLaClienteLe && p?.ouiNoteParLeComptoir === true && !(await evalue(`!!${ligneAwa}`)), JSON.stringify({ oui: !!p?.confirmeeParLaClienteLe, comptoir: p?.ouiNoteParLeComptoir }));

/* ── F. AU TÉLÉPHONE ── */
dit('le Carnet ouvre la vente de Fanta H.', await ouvreLaVente('Fanta', '16:30'));
dit('elle règle', await encaisse());
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await attend(700);
const deborde = await evalue(`(() => { const m = document.querySelector(${JSON.stringify(ICI)}); return { page: document.documentElement.scrollWidth, carte: m ? m.scrollWidth - m.clientWidth : -1 }; })()`);
dit('à 390 px, « Encaissé » et sa carte ne débordent pas', deborde.page <= 390 && deborde.carte >= 0 && deborde.carte <= 1, JSON.stringify(deborde));
await capture('encaisse-telephone', 390, 844, true);
await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await attend(400);
await termineLaVente();
await auPied('Terminer sans rendez-vous');

dit('aucune erreur dans la page', erreurs.length === 0, erreurs.slice(0, 3).join(' | ') || 'aucune');
ws.close(); chrome.kill(); serveur.close();
setTimeout(() => { try { rmSync(profil, { recursive: true, force: true }); } catch { /* libere apres */ } }, 1500);
console.log(ko === 0 ? '\n« Encaissé » tient : la vente porte la carte du prochain rituel, suggérée, une seule proposition à la fermeture.' : `\n${ko} controle(s) en echec.`);
setTimeout(() => process.exit(ko === 0 ? 0 : 1), 1600);
